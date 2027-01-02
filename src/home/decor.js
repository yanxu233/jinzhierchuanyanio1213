/* yanio · 桌面：装修模式
   - 长按桌面（或右键）进入，mochi 式底部分页：壁纸 / 小组件 / 图标 / 布局 / 风格
   - 壁纸、卡片背景、应用图标图片都存 IndexedDB，只在 yanio.decor.v1 里留 mref
   - 透明度与颜色落成 CSS 变量，改完即时预览
   - 布局分页支持在装修模式里直接拖动图标：同页排序、跨页、宫格 ↔ 底栏对调，
     顺序存在 yanio.decor.v1 的 layout 字段（只存 data-app key）
   - 不动桌面原有存储键与 data-app；小组件照片仍走 yanio.glass.home.v1 的 widgets 字段 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const $ = H.$;
  const esc = H.esc;
  const Y = window.Y || {};
  const HOME_KEY = 'yanio.decor.v1';

  const PRESETS = [
    { id: 'paper', name: '纸白' },
    { id: 'mist', name: '雾灰' },
    { id: 'dusk', name: '藕粉' },
    { id: 'moss', name: '苔绿' },
    { id: 'ocean', name: '海蓝' },
    { id: 'night', name: '夜墨' }
  ];
  const PRESET_NAME = {};
  PRESETS.forEach(function (p) { PRESET_NAME[p.id] = p.name; });

  /* 桌面四页所有固定小组件卡片（key 与 CARD_INFO / D.card / CSS --dc-op-<key> 对应）：
     post 留言卡、weather 天气、cal 日历、music 音乐、checkrec 查岗记录、favs 联系人收藏、
     xprof 动态主页、heart TA 心跳、snow 雪迹、sun 向日葵、usage 今日使用、mail 信箱未读。 */
  const CARD_ORDER = ['post', 'weather', 'cal', 'music', 'checkrec', 'favs', 'xprof', 'heart', 'snow', 'sun', 'usage', 'mail'];

  const DEF = {
    wall: { src: '', preset: '', op: 100, blur: 0, dim: 0, scale: 100, y: 50 },
    glass: { tint: '', op: '', blur: '' },
    /* ops 是上传图标图片各自的不透明度（0~100，缺省 100）；op 仍是默认图标底色的不透明度 */
    icon: { tint: '', op: '', fg: '', ops: {} },
    /* 桌面文字颜色 color 只管直接压在壁纸上的字（图标名 / 顶栏 / 分页点）；
       widgetColor 是四页小组件统一的文字色，cards 按固定小组件覆盖（空串跟随全局），
       cw 按自选小组件 id 覆盖。 */
    text: { color: '', widgetColor: '', cards: {}, cw: {} },
    /* 小组件图案色（线描图标 / 进度条 / 水印 / 曲线）：color 为单独取色（空＝默认），
       followText 默认跟随小组件文字色，op 为图案浓度 0~100（选了颜色后生效）。 */
    graphic: { color: '', op: '', followText: true },
    /* post＝情侣头像 / 留言卡的背景图，postOp＝背景图本身的不透明度（1 原图、0 看不见）。
       op 是旧的全局卡片不透明度（保留兼容），ops 是每张卡各自的整卡不透明度；空串表示沿用 op。 */
    card: { post: '', weather: '', cal: '', music: '', checkrec: '', favs: '', xprof: '', heart: '', snow: '', sun: '', usage: '', mail: '', postOp: 100, scrim: 44, op: '', ops: { post: '', weather: '', cal: '', music: '', checkrec: '', favs: '', xprof: '', heart: '', snow: '', sun: '', usage: '', mail: '' } },
    /* 底栏三件套：外框长条 / 白方块 / 图标名字，各自能单独关；外框默认打开（长圆角玻璃条，把四枚图标框成一个导航栏）。
       size 为空＝与上方宫格同款 58px，有值＝按百分比缩放（走 --dock-scale）。 */
    dock: { label: false, frame: true, tile: true, size: '', v2: false, v3: false },
    icons: {},
    /* 全局字体：font.id 为当前选中的上传字体（空＝系统默认），font.list 存元数据；二进制在 IndexedDB `yanio-decor`。
       全局字体只作用于界面 UI，阅读器正文完全隔离。 */
    font: { id: '', list: [] },
    /* 图标排列：p1 / p2 / p3 / p4 为四页宫格顺序，dock 为底栏四枚；旧档为空时沿用 HTML 默认顺序。
       只存 app key（data-app），图标图片与桌面数据不动。
       layoutRev=6 是 2026-12-30 第一页改为 聊天/xchat/qchat/vchat/相机/浏览器/音乐/tchat，
       底栏改为 通话/短信/字卡库/回复设置：旧版（rev≤5）保存的旧顺序一次性回到新默认，之后再拖动才保存。 */
    layoutRev: 6,
    layout: { p1: [], p2: [], p3: [], p4: [], dock: [] },
    /* 自选小组件：用户从装修「小组件」库自己添加，可多个；只存轻量内容，图片走 mref。
       { id, type: clock/countdown/anniv/note/photo/quote/compass/heart/reading/memory, page:1..4, span:1半宽|2通栏,
         title, text, date:'YYYY-MM-DD', src, n:每日一句换句次数, at } */
    widgets: [],
    /* 保存的装修方案：每项 { id, name, at, data:{wall,glass,icon,text,card,dock,icons,layout,widgets,fontId} } */
    presets: []
  };

  /* ---------------- 布局：应用清单与默认排列 ----------------
     启动时从原有 HTML 记下每个 App 的名字 / 矢量图标 / 默认所在栏；
     重排只改 DOM 顺序，跨宫格与底栏时按这份清单重建对应结构的按钮（两处按钮结构不同）。 */
  const LAYOUT_APPS = {};
  const DEFAULT_LAYOUT = { p1: [], p2: [], p3: [], p4: [], dock: [] };
  (function captureLayoutApps() {
    const read = function (sel, list) {
      document.querySelectorAll(sel).forEach(function (btn) {
        const key = btn.dataset.app;
        if (!key) return;
        const label = btn.querySelector('.app-name') || btn.querySelector('span');
        const svg = btn.querySelector('svg');
        if (!LAYOUT_APPS[key]) {
          LAYOUT_APPS[key] = {
            key: key,
            name: label ? String(label.textContent || '').trim() : key,
            svg: svg ? svg.outerHTML : ''
          };
        }
        list.push(key);
      });
    };
    read('.p1-apps [data-app]', DEFAULT_LAYOUT.p1);
    read('.p2-apps [data-app]', DEFAULT_LAYOUT.p2);
    read('.p3-apps [data-app]', DEFAULT_LAYOUT.p3);
    read('.p4-apps [data-app]', DEFAULT_LAYOUT.p4);
    read('#dock [data-app]', DEFAULT_LAYOUT.dock);
  })();

  /* 底栏固定四枚（CSS 四列 + 布局页文案「固定四枚」）。
     旧存档 / 导入数据 / 极端拖拽若多出第五枚，必须归一化回页面宫格，不能掉到第二行。 */
  const DOCK_MAX = 4;
  function defaultPageOf(key) {
    for (let i = 1; i <= 4; i++) {
      const c = 'p' + i;
      if (DEFAULT_LAYOUT[c] && DEFAULT_LAYOUT[c].indexOf(key) >= 0) return c;
    }
    return 'p4';
  }
  function cloneLayout(L) {
    return {
      p1: (L && Array.isArray(L.p1) ? L.p1 : []).slice(),
      p2: (L && Array.isArray(L.p2) ? L.p2 : []).slice(),
      p3: (L && Array.isArray(L.p3) ? L.p3 : []).slice(),
      p4: (L && Array.isArray(L.p4) ? L.p4 : []).slice(),
      dock: (L && Array.isArray(L.dock) ? L.dock : []).slice()
    };
  }
  function defaultLayout() { return cloneLayout(DEFAULT_LAYOUT); }
  function normalizeLayout(raw) {
    const out = { p1: [], p2: [], p3: [], p4: [], dock: [] };
    if (!raw || typeof raw !== 'object') return defaultLayout();
    const seen = {};
    const spill = [];
    const take = function (dst, arr, limit) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (k) {
        if (typeof k !== 'string' || !LAYOUT_APPS[k] || seen[k]) return;
        seen[k] = 1;
        if (limit && dst.length >= limit) { spill.push(k); return; }
        dst.push(k);
      });
    };
    take(out.p1, raw.p1);
    take(out.p2, raw.p2);
    take(out.p3, raw.p3);
    take(out.p4, raw.p4);
    take(out.dock, raw.dock, DOCK_MAX);
    /* 底栏溢出的图标回到它默认所在的宫格页，不丢 App、也不让底栏长到第二行 */
    spill.forEach(function (k) {
      out[defaultPageOf(k)].push(k);
    });
    /* 没存过布局时按 HTML 默认排列；存过则把后来新增的 App 补回它默认的那一栏 */
    if (!out.p1.length && !out.p2.length && !out.p3.length && !out.p4.length && !out.dock.length) return defaultLayout();
    ['p1', 'p2', 'p3', 'p4', 'dock'].forEach(function (c) {
      DEFAULT_LAYOUT[c].forEach(function (k) {
        if (seen[k]) return;
        seen[k] = 1;
        if (c === 'dock' && out.dock.length >= DOCK_MAX) out[defaultPageOf(k)].push(k);
        else out[c].push(k);
      });
    });
    /* 底栏不足四枚（旧存档 / 异常导入）：从宫格页把默认底栏应用按顺序收回，保持固定四枚 */
    if (out.dock.length < DOCK_MAX) {
      DEFAULT_LAYOUT.dock.forEach(function (k) {
        if (out.dock.length >= DOCK_MAX || out.dock.indexOf(k) >= 0) return;
        for (let i = 1; i <= 4; i++) {
          const arr = out['p' + i];
          const idx = arr.indexOf(k);
          if (idx >= 0) { arr.splice(idx, 1); out.dock.push(k); break; }
        }
      });
    }
    return out;
  }

  const CW_DAY = 86400000;
  const CW_MAX = 16;
  const CW_TYPES = {
    clock: '时钟', countdown: '倒计时', anniv: '纪念日', note: '便签', photo: '图片', quote: '每日一句',
    compass: 'TA 方位', heart: 'TA 心跳', reading: '阅读进度', memory: '今日回忆'
  };
  const CW_TYPE_LIST = ['clock', 'countdown', 'anniv', 'note', 'photo', 'quote', 'compass', 'heart', 'reading', 'memory'];
  /* 这几类有必须填的内容，添加后直接打开编辑；只读动态类添加后直接落桌面 */
  const CW_EDITOR_TYPES = { countdown: 1, anniv: 1, note: 1, photo: 1, quote: 1 };
  const CW_READONLY_TIP = {
    compass: '数据来自指南针的最近一次感知，点卡片打开指南针',
    heart: '数据来自心跳模型，同一天稳定，有新互动会更新',
    reading: '数据来自书架正在读的书与本周阅读时长',
    memory: '每天从相册里挑一张照片，随相册更新'
  };
  const CW_DESC = {
    clock: '实时时间与日期',
    countdown: '距目标日还有几天',
    anniv: '在一起第几天',
    note: '自定义便签文字',
    photo: '上传一张图片卡片',
    quote: '每日一句 · 抽自字卡库',
    compass: 'TA 在哪个方向 · 距离与感知',
    heart: '今天的心跳 BPM 与峰值',
    reading: '正在读的书与本周时长',
    memory: '每天从相册挑一张回忆'
  };
  const CW_FALLBACK_QUOTES = [
    '今天也要好好吃饭，别让我担心。',
    '降温了，出门记得多穿一件。',
    '忙完这阵子，我们出去走走吧。',
    '看到这条的时候，记得抬头看看天。',
    '没什么事，就是想和你说一声晚安。',
    '慢一点，也没关系。',
    '把今天过成喜欢的样子。'
  ];
  function cwNewId() {
    return 'cw_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function cwCleanText(v, max, multiline) {
    let s = String(v == null ? '' : v);
    s = multiline ? s.replace(/\r\n?/g, '\n') : s.replace(/\s+/g, ' ');
    return s.trim().slice(0, max);
  }
  function cwDateOk(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); }
  /* 自选小组件的图片引用：正常是 mref:…，极小图会以内联 dataURL 返回
     （媒体库 1.5KB 以下不落库），不能按 400 字符截断，否则内联图会坏掉。 */
  function cwMediaRef(v) {
    const s = typeof v === 'string' ? v : '';
    if (!s) return '';
    if (s.indexOf('data:') === 0) return s.length <= 600000 ? s : '';
    return s.slice(0, 400);
  }
  function normalizeWidgets(raw) {
    const out = [];
    if (!Array.isArray(raw)) return out;
    const seen = {};
    for (let i = 0; i < raw.length && out.length < CW_MAX; i++) {
      const x = raw[i];
      if (!x || typeof x !== 'object') continue;
      const type = CW_TYPES[x.type] ? x.type : '';
      if (!type) continue;
      let id = typeof x.id === 'string' && /^cw_[A-Za-z0-9_-]{4,48}$/.test(x.id) ? x.id : '';
      if (!id || seen[id]) id = cwNewId();
      if (seen[id]) continue;
      seen[id] = 1;
      const page = Number(x.page) === 2 ? 2 : (Number(x.page) === 3 ? 3 : (Number(x.page) === 4 ? 4 : 1));
      const span = (Number(x.span) === 2 || x.span === '2') ? 2
        : ((Number(x.span) === 1 || x.span === '1') ? 1 : (type === 'photo' ? 2 : 1));
      out.push({
        id: id,
        type: type,
        page: page,
        span: span,
        title: cwCleanText(x.title, 20, false),
        text: cwCleanText(x.text, 260, true),
        date: cwDateOk(x.date) ? x.date : '',
        src: cwMediaRef(x.src),
        bg: cwMediaRef(x.bg),
        n: Math.max(0, Math.min(9999, Math.floor(Number(x.n) || 0))),
        at: Number(x.at) || Date.now()
      });
    }
    return out;
  }

  /* ---------------- 小工具 ---------------- */
  function num(v, def, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(min, Math.min(max, n));
  }
  function hexOk(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }
  function rgbOf(hex) {
    const h = String(hex || '#ffffff').replace('#', '');
    const n = h.length === 3 ? h.split('').map(function (c) { return c + c; }).join('') : h;
    const v = parseInt(n, 16) || 0;
    return ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255);
  }
  function rgbaOf(hex, alpha) {
    const v = rgbOf(hex);
    const a = Math.max(0, Math.min(1, Number(alpha) / 100));
    return 'rgba(' + v + ',' + a.toFixed(3) + ')';
  }
  function getPath(path) {
    return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, D);
  }
  function setPath(path, v) {
    const keys = path.split('.');
    let cur = D;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = v;
  }
  function fontSizeText(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }
  function fontLabel(id) {
    if (!id) return '系统默认';
    const hit = (D.font.list || []).filter(function (f) { return f.id === id; })[0];
    return hit ? hit.name : '系统默认';
  }
  function media() {
    return (Y.store && Y.store.media) || null;
  }
  function mediaSrc(ref) {
    if (!ref) return '';
    const M = media();
    return M ? (M.src(ref) || '') : String(ref);
  }
  function mediaPut(name, dataUrl) {
    const M = media();
    if (!M) return Promise.resolve(dataUrl);
    return M.put(name, dataUrl);
  }
  /* 只回收装修自己造的图，相册 / 聊天头像的 mref 是共用的 */
  function collectDecorRefs(src, set) {
    if (!src || typeof src !== 'object') return;
    if (src.wall && src.wall.src) set[src.wall.src] = 1;
    if (src.card && typeof src.card === 'object') {
      CARD_ORDER.forEach(function (k) { if (src.card[k]) set[src.card[k]] = 1; });
    }
    if (src.icons && typeof src.icons === 'object') {
      Object.keys(src.icons).forEach(function (k) { if (src.icons[k]) set[src.icons[k]] = 1; });
    }
    (Array.isArray(src.widgets) ? src.widgets : []).forEach(function (w) {
      if (!w) return;
      if (w.src) set[w.src] = 1;
      if (w.bg) set[w.bg] = 1;
    });
    (Array.isArray(src.presets) ? src.presets : []).forEach(function (p) {
      if (p && p.data) collectDecorRefs(p.data, set);
    });
  }
  function liveDecorRefs() {
    const set = {};
    try { if (typeof D !== 'undefined' && D) collectDecorRefs(D, set); } catch (e) {}
    return set;
  }
  function dropMedia(ref) {
    if (!ref || String(ref).indexOf('mref:decor-') !== 0) return;
    if (liveDecorRefs()[ref]) return;
    const M = media();
    if (M) M.remove(M.nameFrom(ref));
  }

  /* ---------------- 数据 ---------------- */
  function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const d = JSON.parse(JSON.stringify(DEF));
    const w = src.wall || {};
    d.wall.src = typeof w.src === 'string' ? w.src : '';
    d.wall.preset = PRESET_NAME[w.preset] ? w.preset : '';
    d.wall.op = num(w.op, 100, 0, 100);
    d.wall.blur = num(w.blur, 0, 0, 30);
    d.wall.dim = num(w.dim, 0, 0, 80);
    d.wall.scale = num(w.scale, 100, 100, 220);
    d.wall.y = num(w.y, 50, 0, 100);
    const g = src.glass || {};
    d.glass.tint = hexOk(g.tint) ? g.tint : '';
    d.glass.op = (g.op === '' || g.op == null) ? '' : num(g.op, 78, 0, 100);
    d.glass.blur = (g.blur === '' || g.blur == null) ? '' : num(g.blur, 18, 0, 30);
    const i = src.icon || {};
    d.icon.tint = hexOk(i.tint) ? i.tint : '';
    d.icon.op = (i.op === '' || i.op == null) ? '' : num(i.op, 82, 0, 100);
    d.icon.fg = hexOk(i.fg) ? i.fg : '';
    d.icon.ops = {};
    if (i.ops && typeof i.ops === 'object') {
      Object.keys(i.ops).forEach(function (k) {
        if (i.ops[k] === '' || i.ops[k] == null) return;
        d.icon.ops[k] = num(i.ops[k], 100, 0, 100);
      });
    }
    const t = src.text || {};
    d.text.color = hexOk(t.color) ? t.color : '';
    d.text.widgetColor = hexOk(t.widgetColor) ? t.widgetColor : '';
    d.text.cards = {};
    const tc = (t.cards && typeof t.cards === 'object') ? t.cards : {};
    CARD_ORDER.forEach(function (k) {
      d.text.cards[k] = hexOk(tc[k]) ? tc[k] : '';
    });
    d.text.cw = {};
    if (t.cw && typeof t.cw === 'object') {
      Object.keys(t.cw).forEach(function (id) {
        if (hexOk(t.cw[id])) d.text.cw[id] = t.cw[id];
      });
    }
    const gf = src.graphic || {};
    d.graphic.color = hexOk(gf.color) ? gf.color : '';
    d.graphic.op = (gf.op === '' || gf.op == null) ? '' : num(gf.op, 100, 0, 100);
    d.graphic.followText = gf.followText !== false;
    const c = src.card || {};
    CARD_ORDER.forEach(function (k) {
      d.card[k] = typeof c[k] === 'string' ? c[k] : '';
    });
    d.card.postOp = num(c.postOp, 100, 0, 100);
    d.card.scrim = num(c.scrim, 44, 0, 90);
    d.card.op = (c.op === '' || c.op == null) ? '' : num(c.op, 100, 0, 100);
    const legacyOp = d.card.op;
    const co = (c.ops && typeof c.ops === 'object') ? c.ops : {};
    d.card.ops = {};
    CARD_ORDER.forEach(function (k) {
      const v = co[k];
      d.card.ops[k] = (v === '' || v == null) ? legacyOp : num(v, 100, 0, 100);
    });
    /* 底栏：名字默认收起来；外框长条默认打开（2026-12-14 起恢复长条外框为默认）。
       旧档被 v2 一次性洗成收起，分不出是不是主动关的——用 v3 标记再一次性
       洗成打开；标记写回后以存档为准（在美化里关过就保持关）。 */
    const dk = src.dock || {};
    d.dock.label = dk.label === true;
    if (dk.v3 === true) {
      d.dock.frame = dk.frame === true;
    } else {
      d.dock.frame = true;
    }
    d.dock.v2 = true;
    d.dock.v3 = true;
    d.dock.tile = dk.tile !== false;
    d.dock.size = (dk.size === '' || dk.size == null) ? '' : num(dk.size, 100, 60, 150);
    if (src.icons && typeof src.icons === 'object') {
      Object.keys(src.icons).forEach(function (k) {
        if (typeof src.icons[k] === 'string' && src.icons[k]) d.icons[k] = src.icons[k];
      });
    }
    d.font = { id: '', list: [] };
    const sf = src.font && typeof src.font === 'object' ? src.font : {};
    const seenFont = {};
    (Array.isArray(sf.list) ? sf.list : []).forEach(function (x) {
      if (!x || !/^[A-Za-z0-9_-]{1,40}$/.test(String(x.id || ''))) return;
      const id = String(x.id);
      if (seenFont[id]) return;
      seenFont[id] = 1;
      d.font.list.push({
        id: id,
        name: String(x.name || '自定义字体').slice(0, 30) || '自定义字体',
        size: Math.max(0, Number(x.size) || 0),
        addedAt: Number(x.addedAt) || Date.now()
      });
    });
    if (sf.id && seenFont[String(sf.id)]) d.font.id = String(sf.id);
    d.layoutRev = 6;
    d.layout = normalizeLayout(Number(src.layoutRev) >= 6 && src.layout && typeof src.layout === 'object' ? src.layout : null);
    d.widgets = normalizeWidgets(src.widgets);
    d.presets = [];
    if (Array.isArray(src.presets)) {
      const seenP = {};
      src.presets.slice(0, 8).forEach(function (x, i) {
        if (!x || typeof x !== 'object' || !x.data || typeof x.data !== 'object') return;
        let data = x.data;
        try { data = JSON.parse(JSON.stringify(data)); } catch (e) { return; }
        /* 用 normalization 洗一遍，避免坏数据把桌面样式带崩 */
        let snap = null;
        try { snap = normalize({ wall: data.wall, glass: data.glass, icon: data.icon, text: data.text, graphic: data.graphic, card: data.card, dock: data.dock, icons: data.icons, layoutRev: 6, layout: data.layout, widgets: data.widgets }); } catch (e) { snap = null; }
        if (!snap) return;
        let id = String(x.id || ('pr_' + Date.now().toString(36) + i)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
        if (!id || seenP[id]) id = 'pr_' + i + '_' + Date.now().toString(36);
        seenP[id] = 1;
        d.presets.push({
          id: id,
          name: String(x.name || ('方案 ' + (d.presets.length + 1))).slice(0, 20) || ('方案 ' + (d.presets.length + 1)),
          at: Number(x.at) || Date.now(),
          data: {
            wall: snap.wall, glass: snap.glass, icon: snap.icon, text: snap.text, graphic: snap.graphic, card: snap.card,
            dock: snap.dock, icons: snap.icons, layout: snap.layout, widgets: snap.widgets,
            fontId: String(data.fontId || snap.font.id || '').slice(0, 40)
          }
        });
      });
    }
    return d;
  }
  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(HOME_KEY) || 'null')); }
    catch (e) { return normalize(null); }
  }
  let saveTimer = null;
  function writeNow() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { localStorage.setItem(HOME_KEY, JSON.stringify(D)); }
    catch (e) { if (H.toast) H.toast('本地空间放不下这张图，换小一点的试试'); }
  }
  /* 滑杆 / 取色器是连续事件：攒一下再写，避免每帧都序列化整份装修数据；
     静音标记同样要带进定时回调，不能等 160ms 后再读 U.isQuiet()（那时已归零） */
  function save() {
    if (saveTimer) return;
    const quiet = !!(window.Y && Y.util && Y.util.isQuiet && Y.util.isQuiet());
    saveTimer = setTimeout(function () {
      if (quiet && Y.util && Y.util.quiet) Y.util.quiet(writeNow);
      else writeNow();
    }, 160);
  }

  let D = load();
  const home = document.getElementById('home');
  let wallLayer = null;

  /* ---------------- 渲染：壁纸 / 玻璃 / 字色 / 图标 / 卡片 ---------------- */
  function ensureWall() {
    if (wallLayer && wallLayer.parentNode) return wallLayer;
    wallLayer = document.createElement('div');
    wallLayer.className = 'decor-wall';
    home.insertBefore(wallLayer, home.firstChild);
    return wallLayer;
  }

  function applyWall() {
    const w = D.wall;
    const on = !!(w.src || w.preset);
    home.classList.toggle('has-wall', on);
    const layer = ensureWall();
    layer.className = 'decor-wall' + (w.preset ? ' preset-' + w.preset : '');
    const src = w.src ? mediaSrc(w.src) : '';
    layer.style.backgroundImage = src ? 'url("' + src.replace(/"/g, '%22') + '")' : '';
    layer.style.backgroundPosition = '50% ' + w.y + '%';
    const zoom = (w.scale / 100) * (w.blur > 0 ? 1.08 : 1);
    layer.style.transform = 'scale(' + zoom.toFixed(3) + ')';
    layer.style.filter = w.blur > 0 ? 'blur(' + w.blur + 'px)' : 'none';
    layer.style.opacity = String(w.op / 100);
    layer.style.setProperty('--dc-dim', String(w.dim / 100));
  }

  function applyGlass() {
    const g = D.glass;
    const custom = !!(g.tint || g.op !== '');
    /* 控制中心这类「非桌面卡片」的玻璃分两套：没自定义过就用中性白（跟桌面底图
       同色系），自定义过才跟随 --decor-card，免得默认的暖米白跑到白页面上。 */
    home.classList.toggle('has-glass-tint', custom);
    if (custom) {
      const tint = g.tint || '#ffffff';
      const alpha = g.op === '' ? 78 : g.op;
      const col = rgbaOf(tint, alpha);
      home.style.setProperty('--decor-glass', col);
      home.style.setProperty('--decor-card', col);
      home.style.setProperty('--decor-dock', col);
      /* 卡片元素各自用 --dc-glass-rgb / --dc-glass-a 乘局部 --dc-op，每张卡可以独立调透明 */
      home.style.setProperty('--dc-glass-rgb', rgbOf(tint));
      home.style.setProperty('--dc-glass-a', String(alpha / 100));
      /* 不透明同色版：控制中心不做虚化，用它铺满，避免半透看到底下的图标 */
      home.style.setProperty('--decor-solid', rgbaOf(tint, 100));
    } else {
      ['--decor-glass', '--decor-card', '--decor-dock', '--decor-solid', '--dc-glass-rgb', '--dc-glass-a'].forEach(function (k) { home.style.removeProperty(k); });
    }
    if (g.blur !== '') {
      home.style.setProperty('--decor-blur', g.blur + 'px');
      home.style.setProperty('--decor-dock-blur', (g.blur + 4) + 'px');
    } else {
      home.style.removeProperty('--decor-blur');
      home.style.removeProperty('--decor-dock-blur');
    }
  }

  const WINK_VARS = ['--dc-w-ink', '--dc-w-ink-mid', '--dc-w-ink-dim'];
  /* 小组件文字三档墨色（主 / 次 / 浅），能设在 #home（全局）或单张卡片上（覆盖） */
  function setWidgetInk(el, color) {
    if (!el) return;
    if (color) {
      el.style.setProperty(WINK_VARS[0], rgbaOf(color, 92));
      el.style.setProperty(WINK_VARS[1], rgbaOf(color, 72));
      el.style.setProperty(WINK_VARS[2], rgbaOf(color, 48));
    } else {
      WINK_VARS.forEach(function (k) { el.style.removeProperty(k); });
    }
  }
  /* 小组件图案色：只写 RGB 三通道（--dc-w-gfx-rgb），各元素自己保留原本的透明度层级；
     --dc-w-gfx-op 统一乘浓度 0~1，这样调暗 / 调淡都不会把水印调成实心。 */
  function setWidgetGfx(el, color) {
    if (!el) return;
    if (color) el.style.setProperty('--dc-w-gfx-rgb', rgbOf(color));
    else el.style.removeProperty('--dc-w-gfx-rgb');
  }
  function applyText() {
    /* 桌面文字色只落在 .home-ui（顶栏 / 宫格 / 分页点 / 底栏），
       控制中心等覆盖层继续用自己的墨色变量，夜间自定义深色也不会把控制中心字压黑。 */
    const ui = home.querySelector('.home-ui') || home;
    ['--dc-ink', '--dc-ink-mid', '--dc-ink-dim'].forEach(function (k) { home.style.removeProperty(k); });
    if (D.text.color) {
      ui.style.setProperty('--dc-ink', rgbaOf(D.text.color, 86));
      ui.style.setProperty('--dc-ink-mid', rgbaOf(D.text.color, 70));
      ui.style.setProperty('--dc-ink-dim', rgbaOf(D.text.color, 46));
    } else {
      ['--dc-ink', '--dc-ink-mid', '--dc-ink-dim'].forEach(function (k) { ui.style.removeProperty(k); });
    }
    setWidgetInk(home, D.text.widgetColor || '');
    CARD_ORDER.forEach(function (key) {
      const el = CARD_INFO[key] ? $(CARD_INFO[key].sel) : null;
      setWidgetInk(el, (D.text.cards && D.text.cards[key]) || '');
    });
    document.querySelectorAll('.cw-card[data-cw-id]').forEach(function (el) {
      setWidgetInk(el, (D.text.cw && D.text.cw[el.dataset.cwId]) || '');
    });
  }
  /* 图案色：默认跟随「小组件文字」；某张卡单独设了文字色，它的图案也跟着那张卡走 */
  function applyGraphic() {
    const g = D.graphic || {};
    const follow = g.followText !== false;
    const globalColor = follow ? (D.text.widgetColor || '') : (g.color || '');
    setWidgetGfx(home, globalColor);
    const op = (g.op === '' || g.op == null) ? 100 : num(g.op, 100, 0, 100);
    if (op >= 100) home.style.removeProperty('--dc-w-gfx-op');
    else home.style.setProperty('--dc-w-gfx-op', String(op / 100));
    CARD_ORDER.forEach(function (key) {
      const el = CARD_INFO[key] ? $(CARD_INFO[key].sel) : null;
      if (!el) return;
      const own = (D.text.cards && D.text.cards[key]) || '';
      setWidgetGfx(el, (follow && own) ? own : '');
    });
    document.querySelectorAll('.cw-card[data-cw-id]').forEach(function (el) {
      const own = (D.text.cw && D.text.cw[el.dataset.cwId]) || '';
      setWidgetGfx(el, (follow && own) ? own : '');
    });
  }
  /* 自选小组件重绘时把文字 / 图案变量一起写进卡片 style，颜色不会因重画丢 */
  function cwColorStyle(w) {
    const bits = [];
    const own = (w && D.text.cw && D.text.cw[w.id]) || '';
    if (own) {
      bits.push(WINK_VARS[0] + ':' + rgbaOf(own, 92));
      bits.push(WINK_VARS[1] + ':' + rgbaOf(own, 72));
      bits.push(WINK_VARS[2] + ':' + rgbaOf(own, 48));
      const follow = !(D.graphic && D.graphic.followText === false);
      if (follow) bits.push('--dc-w-gfx-rgb:' + rgbOf(own));
    }
    return bits.join(';');
  }

  function applyIconStyle() {
    const i = D.icon;
    if (i.tint || i.op !== '') {
      home.style.setProperty('--decor-ic', rgbaOf(i.tint || '#ffffff', i.op === '' ? 82 : i.op));
    } else {
      home.style.removeProperty('--decor-ic');
    }
    if (i.fg) home.style.setProperty('--decor-ic-fg', i.fg);
    else home.style.removeProperty('--decor-ic-fg');
  }

  /* 上传图标图片自己的不透明度（0~100）；没设过＝100 */
  function iconOpacity(key) {
    const ops = D.icon.ops || {};
    const v = ops[key];
    if (v === '' || v == null) return 100;
    return num(v, 100, 0, 100);
  }

  function applyIcons() {
    document.querySelectorAll('#apps .app').forEach(function (btn) {
      const ic = btn.querySelector('.app-ic');
      if (!ic) return;
      const ref = D.icons[btn.dataset.app];
      const src = ref ? mediaSrc(ref) : '';
      let img = ic.querySelector('img.app-img');
      if (src) {
        if (!img) {
          img = document.createElement('img');
          img.className = 'app-img';
          img.alt = '';
          ic.appendChild(img);
        }
        if (img.getAttribute('src') !== src) img.src = src;
        img.style.opacity = String(iconOpacity(btn.dataset.app) / 100);
        ic.classList.add('has-img');
      } else {
        if (img) img.remove();
        ic.classList.remove('has-img');
      }
    });
    document.querySelectorAll('#dock .dock-app').forEach(function (btn) {
      const ref = D.icons[btn.dataset.app];
      const src = ref ? mediaSrc(ref) : '';
      let img = btn.querySelector('img.dock-img');
      if (src) {
        if (!img) {
          img = document.createElement('img');
          img.className = 'dock-img';
          img.alt = '';
          const label = btn.querySelector('span');
          if (label) btn.insertBefore(img, label); else btn.appendChild(img);
        }
        if (img.getAttribute('src') !== src) img.src = src;
        img.style.opacity = String(iconOpacity(btn.dataset.app) / 100);
        btn.classList.add('has-img');
      } else {
        if (img) img.remove();
        btn.classList.remove('has-img');
      }
    });
  }

  /* 单张卡片的整卡不透明度：优先 ops.<key>，老档沿用全局 card.op；空串＝1 */
  function cardOpacityOf(key) {
    const ops = D.card.ops || {};
    const v = ops[key];
    if (v !== '' && v != null) return num(v, 100, 0, 100) / 100;
    if (D.card.op !== '' && D.card.op != null) return num(D.card.op, 100, 0, 100) / 100;
    return 1;
  }

  function applyCards() {
    home.style.setProperty('--dc-post-op', String(num(D.card.postOp, 100, 0, 100) / 100));
    home.style.setProperty('--dc-scrim', String(D.card.scrim / 100));
    /* 不用全局 --dc-op：每张卡各有 --dc-op-<key>，占位父级变量，克隆预览也会自动跟随 */
    if (home.style.getPropertyValue('--dc-op')) home.style.removeProperty('--dc-op');
    CARD_ORDER.forEach(function (key) {
      const ratio = String(cardOpacityOf(key));
      const varName = '--dc-op-' + key;
      if (home.style.getPropertyValue(varName) !== ratio) home.style.setProperty(varName, ratio);
      const el = CARD_INFO[key] ? $(CARD_INFO[key].sel) : null;
      if (!el) return;
      const ref = D.card[key];
      const src = ref ? mediaSrc(ref) : '';
      const hasImg = !!src;
      if (el.classList.contains('has-img') !== hasImg) el.classList.toggle('has-img', hasImg);
      const want = src ? 'url("' + src.replace(/"/g, '%22') + '")' : '';
      const cur = el.style.getPropertyValue('--dc-img');
      if (want) {
        if (cur !== want) el.style.setProperty('--dc-img', want);
      } else if (cur) {
        el.style.removeProperty('--dc-img');
      }
    });
  }

  /* 底栏：名字 / 外框长条 / 白方块各挂一个 class 让 CSS 收；大小走 --dock-scale 比例 */
  function applyDockFrames() {
    home.classList.toggle('dock-label', !!D.dock.label);
    home.classList.toggle('dock-noframe', D.dock.frame === false);
    home.classList.toggle('dock-notile', D.dock.tile === false);
    if (D.dock.size === '') home.style.removeProperty('--dock-scale');
    else home.style.setProperty('--dock-scale', String(num(D.dock.size, 100, 60, 150) / 100));
  }

  /* ---------------- 布局：把 D.layout 落成 DOM 顺序 ---------------- */
  let layoutSig = '';
  let layoutDragging = false;
  let layoutSrcKey = '';
  function layoutSigOf(L) { return L.p1.join(',') + '|' + L.p2.join(',') + '|' + L.p3.join(',') + '|' + L.p4.join(',') + '|' + L.dock.join(','); }
  function findLayoutBtn(key) {
    let found = null;
    document.querySelectorAll('#apps [data-app],#dock [data-app]').forEach(function (b) {
      if (!found && b.dataset.app === key) found = b;
    });
    return found;
  }
  function isDockBtn(btn) { return btn.classList.contains('dock-app'); }
  /* 应用显示名以桌面正在显示的为准（画板主题可能把「雪迹」动态换成「画板」） */
  function appLabelOf(key) {
    const live = document.querySelector('#apps [data-app="' + key + '"], #dock [data-app="' + key + '"]');
    if (live) {
      const l = live.querySelector('.app-name') || live.querySelector('span');
      const txt = l ? String(l.textContent || '').trim() : '';
      if (txt) return txt;
    }
    const meta = LAYOUT_APPS[key];
    return meta ? meta.name : key;
  }
  function makeAppBtn(meta, dock, label) {
    const nm = label || appLabelOf(meta.key);
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.app = meta.key;
    if (dock) {
      b.className = 'dock-app';
      b.setAttribute('aria-label', nm);
      b.innerHTML = meta.svg + '<span>' + esc(nm) + '</span>';
    } else {
      b.className = 'app';
      b.innerHTML = '<span class="app-ic">' + meta.svg + '</span><span class="app-name">' + esc(nm) + '</span>';
    }
    return b;
  }
  function renderLayout(L) {
    const c1 = document.querySelector('.p1-apps');
    const c2 = document.querySelector('.p2-apps');
    const c3 = document.querySelector('.p3-apps');
    const c4 = document.querySelector('.p4-apps');
    const cd = document.getElementById('dock');
    if (!c1 || !c2 || !c3 || !c4 || !cd) return;
    const map = {};
    document.querySelectorAll('#apps [data-app],#dock [data-app]').forEach(function (b) {
      if (b.dataset.app) map[b.dataset.app] = b;
    });
    let rebuilt = false;
    const place = function (keys, container, dock) {
      keys.forEach(function (key) {
        const meta = LAYOUT_APPS[key];
        if (!meta) return;
        const liveLabel = appLabelOf(key);
        let btn = map[key];
        if (btn && isDockBtn(btn) !== dock) {
          if (btn.parentNode) btn.parentNode.removeChild(btn);
          btn = null;
        }
        if (!btn) {
          btn = makeAppBtn(meta, dock, liveLabel);
          rebuilt = true;
        }
        map[key] = btn;
        container.appendChild(btn);
      });
    };
    place(L.p1, c1, false);
    place(L.p2, c2, false);
    place(L.p3, c3, false);
    place(L.p4, c4, false);
    place(L.dock.slice(0, DOCK_MAX), cd, true);
    c1.classList.toggle('layout-empty', !L.p1.length);
    c2.classList.toggle('layout-empty', !L.p2.length);
    c3.classList.toggle('layout-empty', !L.p3.length);
    c4.classList.toggle('layout-empty', !L.p4.length);
    layoutSig = layoutSigOf(L);
    if (layoutDragging && layoutSrcKey) {
      const cur = findLayoutBtn(layoutSrcKey);
      if (cur) cur.classList.add('layout-src');
    }
    if (rebuilt) {
      try { applyIcons(); } catch (e) {}
      try { if (H.badges && H.badges.refresh) H.badges.refresh(); } catch (e) {}
    }
  }
  function applyLayout(force) {
    const L = normalizeLayout(D.layout);
    D.layout = L;
    const sig = layoutSigOf(L);
    if (!force && sig === layoutSig) return;
    renderLayout(L);
  }

  function applyAll() {
    applyWall();
    applyGlass();
    applyText();
    applyGraphic();
    applyIconStyle();
    applyIcons();
    applyCards();
    applyDockFrames();
    applyLayout();
  }

  /* ---------------- 图片处理 ---------------- */
  let webpOK = null;
  function canWebp() {
    if (webpOK !== null) return webpOK;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      webpOK = c.toDataURL('image/webp', .8).indexOf('data:image/webp') === 0;
    } catch (e) { webpOK = false; }
    return webpOK;
  }
  /* HEIC 等浏览器解不开的图：压图失败会原样返回，这里再确认一次能不能显示 */
  function canDecode(dataUrl) {
    return new Promise(function (resolve) {
      if (!dataUrl) return resolve(false);
      const img = new Image();
      img.onload = function () { resolve((img.naturalWidth || 0) > 4); };
      img.onerror = function () { resolve(false); };
      img.src = String(dataUrl);
    });
  }

  /* 图标按正方形居中裁切；尺寸小，PNG / WebP 都压得住 */
  function squareDataUrl(file, maxSide, quality) {    return Y.util.readDataUrl(file).then(function (src) {
      return new Promise(function (resolve) {
        const img = new Image();
        img.onload = function () {
          try {
            const iw = img.naturalWidth || img.width || 1;
            const ih = img.naturalHeight || img.height || 1;
            const side = Math.min(iw, ih);
            const w = Math.max(1, Math.min(maxSide, side));
            const c = document.createElement('canvas');
            c.width = c.height = w;
            const ctx = c.getContext('2d');
            if (!ctx) return resolve(src);
            ctx.imageSmoothingEnabled = true;
            if (ctx.imageSmoothingQuality !== undefined) ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
            const url = canWebp() ? c.toDataURL('image/webp', quality) : c.toDataURL('image/png');
            resolve(url || src);
          } catch (e) { resolve(src); }
        };
        img.onerror = function () { resolve(src); };
        img.src = String(src || '');
      });
    });
  }

  /* ---------------- 面板 ---------------- */
  const TABS = [['wall', '壁纸'], ['widgets', '小组件'], ['icons', '图标'], ['layout', '布局'], ['style', '风格'], ['plans', '方案']];
  const PANES = {};

  /* 自制取色层：色板 + 色号输入，代替浏览器原生取色面板 */
  const PICK_COLORS = ['#ffffff', '#f6f3ec', '#e9eef2', '#f5e7ea', '#e7efe4', '#f0e6d8', '#dcdcd6', '#8a9a8b', '#d9b24c', '#a8aaa4', '#5c5850', '#2d2c28'];
  function openColorSheet(path) {
    closeColorSheet();
    const host = document.getElementById('home');
    if (!host) return;
    const cur = hexOk(getPath(path)) ? getPath(path) : '';
    const el = document.createElement('div');
    el.className = 'dc-color-sheet';
    el.innerHTML =
      '<div class="dc-color-card" role="dialog" aria-modal="true">' +
        '<div class="dc-color-head"><b>自选颜色</b>' +
          '<button type="button" class="dc-color-x" data-dcclose aria-label="关闭">×</button></div>' +
        '<div class="dc-pick-grid">' +
          PICK_COLORS.map(function (c) {
            return '<button type="button" class="dc-pick-sw' + (cur === c ? ' on' : '') + '" ' +
              'data-dcpick="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
          }).join('') +
        '</div>' +
        '<div class="dc-pick-row">' +
          '<input type="search" class="dc-pick-hex" id="dc-pick-hex" maxlength="7" placeholder="#f6f3ec" value="' + esc(cur) + '" spellcheck="false">' +
          '<button type="button" class="dc-btn" data-dcapply>确定</button>' +
        '</div>' +
      '</div>';
    host.appendChild(el);
    const close = function () { el.remove(); };
    const apply = function (c) {
      const cardKey = path.indexOf('text.cards.') === 0 ? path.slice(11) : '';
      const hadMini = !!mini;
      setPath(path, c);
      save();
      applyAll();
      hydratePreviews(home);
      if (sheet) paintPane();
      close();
      if (cardKey && hadMini && CARD_INFO[cardKey]) openCardMenu(cardKey);
    };
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-dcclose]')) { close(); return; }
      const sw = e.target.closest('[data-dcpick]');
      if (sw) { apply(sw.dataset.dcpick); return; }
      if (e.target.closest('[data-dcapply]')) {
        const inp = el.querySelector('#dc-pick-hex');
        const v = String(inp && inp.value || '').trim();
        if (!hexOk(v)) { H.toast('色号是 # 加六位，例如 #f6f3ec'); return; }
        apply(v.toLowerCase());
      }
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.id === 'dc-pick-hex') {
        e.preventDefault();
        const btn = el.querySelector('[data-dcapply]');
        if (btn) btn.click();
      }
    });
  }
  function closeColorSheet() {
    document.querySelectorAll('.dc-color-sheet').forEach(function (s) { s.remove(); });
  }

  function slider(path, label, min, max, unit, def) {
    const cur = getPath(path);
    const val = (cur === '' || cur == null) ? def : Number(cur);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    return '<div class="dc-slider">' +
      '<span class="dc-slider-k">' + label + '<em>' + val + unit + '</em></span>' +
      '<div class="dc-slider-ctl">' +
        '<button type="button" class="dc-step" data-dc-step="' + path + '" data-dc-delta="-5" aria-label="' + esc(label + '减少') + '">−</button>' +
        '<input type="range" min="' + min + '" max="' + max + '" step="1" value="' + val +
          '" style="--dc-p:' + pct.toFixed(1) + '%" ' +
          'aria-label="' + esc(label) + '" ' +
          'data-dc-range="' + path + '" data-dc-unit="' + unit.replace(/"/g, '') + '">' +
        '<button type="button" class="dc-step" data-dc-step="' + path + '" data-dc-delta="5" aria-label="' + esc(label + '增加') + '">＋</button>' +
      '</div>' +
    '</div>';
  }
  function swatch(path, value, cls, label, cur) {
    return '<button class="dc-sw ' + cls + (cur === value ? ' on' : '') + '" type="button" ' +
      'data-dc-set="' + path + '" data-dc-value="' + value + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"></button>';
  }
  /* 「自选」色块：点击弹自制取色层，代替浏览器原生取色面板 */
  function colorInput(path, label) {
    const cur = getPath(path);
    return '<button class="dc-sw dc-pick' + (hexOk(cur) ? ' on' : '') + '" type="button" ' +
      'data-dc-colorbtn="' + path + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      (hexOk(cur) ? '<i style="background:' + esc(cur) + '"></i>' : '<em>＋</em>') + '</button>';
  }
  /* 药丸开关一行：path 为真＝亮着 */
  function toggleRow(path, title, desc) {
    const on = !!getPath(path);
    return '<div class="dc-row static">' +
      '<span class="dc-txt">' + title + '<em>' + desc + '</em></span>' +
      '<button class="dc-toggle' + (on ? ' on' : '') + '" type="button" role="switch" ' +
        'aria-checked="' + (on ? 'true' : 'false') + '" data-dc-toggle="' + path + '" ' +
        'aria-label="' + esc(title) + '"><i></i></button>' +
    '</div>';
  }
  function thumbHtml(src, ava) {
    return '<span class="dc-thumb' + (ava ? ' ava' : '') + (src ? '' : ' empty') + '">' +
      (src ? '<img src="' + esc(src) + '" alt="">' : '') + '</span>';
  }
  /* 一张卡片一行：深墨 / 纸白 / 自选 / 恢复默认；空串＝跟随全局 */
  function cardTextRow(label, path, cur, hint) {
    return '<div class="dc-row static">' +
      '<span class="dc-txt">' + esc(label) + '<em>' + esc(hint || '不选＝跟随小组件文字色') + '</em></span>' +
      '<span class="dc-inline dc-colorrow">' +
        swatch(path, '#26241f', 'sw-text-ink', '深墨', cur) +
        swatch(path, '#fbfaf6', 'sw-text-paper', '纸白', cur) +
        colorInput(path, '自选文字颜色') +
        '<button class="dc-btn mini ghost" type="button" data-dc-set="' + path + '" data-dc-value="">默认</button>' +
      '</span>' +
    '</div>';
  }

  /* 桌面小组件：卡片 key ↔ 桌面上的真实元素 / 中文名（四页所有固定卡片都走同一套背景与透明度） */
  const CARD_INFO = {
    post: { sel: '#home-wall', name: '情侣头像卡' },
    weather: { sel: '#w-weather', name: '天气卡' },
    cal: { sel: '#w-cal', name: '日历卡' },
    music: { sel: '#p2-music', name: '音乐卡' },
    checkrec: { sel: '#p2-checkrec', name: '查岗记录卡' },
    favs: { sel: '#p2-favs', name: '联系人收藏卡' },
    xprof: { sel: '#p2-xprof', name: '动态主页卡' },
    heart: { sel: '#p3-heart', name: 'TA 心跳卡' },
    snow: { sel: '#p3-snow', name: '雪迹卡' },
    sun: { sel: '#p2-sun', name: '向日葵卡' },
    usage: { sel: '#p4-usage', name: '今日使用卡' },
    mail: { sel: '#p4-mail', name: '信箱未读卡' }
  };
  const CARD_BY_ID = {
    'home-wall': 'post', 'w-weather': 'weather', 'w-cal': 'cal',
    'p2-music': 'music', 'p2-checkrec': 'checkrec', 'p2-favs': 'favs',
    'p2-xprof': 'xprof', 'p3-heart': 'heart', 'p3-snow': 'snow',
    'p2-sun': 'sun', 'p4-usage': 'usage', 'p4-mail': 'mail'
  };
  const CARD_SELECTOR = CARD_ORDER.map(function (k) { return CARD_INFO[k].sel; }).join(',');
  function cardKeyOf(el) {
    return el && el.id ? (CARD_BY_ID[el.id] || '') : '';
  }

  /* 真实预览：把桌面上的卡片克隆一份进面板 / 小菜单。
     克隆保留 has-img、--dc-img 等内容与样式，透明度 / 蒙版变量直接继承 home，
     所以拖滑杆时预览和桌面卡片一起实时变化。 */
  function hydratePreviews(root) {
    if (!root) return;
    root.querySelectorAll('[data-dc-pv]').forEach(function (slot) {
      const key = slot.dataset.dcPv;
      const info = CARD_INFO[key];
      const srcEl = info ? $(info.sel) : null;
      slot.innerHTML = '';
      if (!srcEl) { slot.innerHTML = '<span class="dc-pv-empty">暂无预览</span>'; return; }
      if (srcEl.getAttribute && srcEl.getAttribute('data-uninstalled') === '1') {
        slot.innerHTML = '<span class="dc-pv-empty">应用已卸载，桌面暂不显示</span>';
        return;
      }
      const clone = srcEl.cloneNode(true);
      if (clone.id) clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
      clone.querySelectorAll('button,input,textarea,select,a,[tabindex]').forEach(function (n) {
        n.setAttribute('tabindex', '-1');
      });
      clone.classList.add('dc-pv-clone');
      clone.setAttribute('aria-hidden', 'true');
      if (clone.tagName === 'BUTTON') {
        clone.setAttribute('type', 'button');
        clone.setAttribute('tabindex', '-1');
      }
      slot.appendChild(clone);
    });
  }

  /* 桌面卡片内容变化（天气刷新 / 跨天 / 每日留言或昵称更新）时，同步重画已打开的预览 */
  let pvTimer = null;
  function schedulePreviewRefresh() {
    if (!decorOn || (!sheet && !mini)) return;
    if (pvTimer) clearTimeout(pvTimer);
    pvTimer = setTimeout(function () {
      pvTimer = null;
      if (decorOn && (sheet || mini)) hydratePreviews(home);
    }, 80);
  }
  function appList() {
    const out = [];
    document.querySelectorAll('#apps [data-app],#dock [data-app]').forEach(function (btn) {
      const label = btn.querySelector('.app-name') || btn.querySelector('span');
      const svg = btn.querySelector('.app-ic svg') || btn.querySelector('svg');
      out.push({
        key: btn.dataset.app,
        name: label ? String(label.textContent || '').trim() : btn.dataset.app,
        svg: svg ? svg.outerHTML : ''
      });
    });
    return out;
  }

  /* ---------------- 自选小组件：时钟 / 倒计时 / 纪念日 / 便签 / 图片 / 每日一句 ----------------
     参考 mochi 装修的组件库：用户自己往桌面加组件，节点按页面动态插进桌面；
     实例存 yanio.decor.v1 的 widgets，图片走 IndexedDB 媒体库（mref:decor-cw-…）。 */
  let cwTargetPage = 1;
  let cwDayKey = '';
  let cwMinuteKey = '';
  let cwHasClock = false;
  const cwHostSig = { 1: '', 2: '', 3: '', 4: '' };
  function cwPad2(n) { return n < 10 ? '0' + n : String(n); }
  function cwYmd(d) { return d.getFullYear() + '-' + cwPad2(d.getMonth() + 1) + '-' + cwPad2(d.getDate()); }
  function cwParseYmd(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), day = Number(m[3]);
    const d = new Date(y, mo - 1, day);
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d;
  }
  function cwDateLabel(s) {
    const d = cwParseYmd(s);
    return d ? (d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日') : '';
  }
  function cwDayDiff(s) {
    const target = cwParseYmd(s);
    if (!target) return null;
    const now = new Date();
    const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const b = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    return Math.round((b.getTime() - a.getTime()) / CW_DAY);
  }
  function cwClockTime(d) { return cwPad2(d.getHours()) + ':' + cwPad2(d.getMinutes()); }
  function cwClockDate(d) {
    const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 · 周' + wk;
  }
  function cwActiveContact() {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.activeId === 'function') return String(C.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  /* 每日一句：当天 + 联系人 + 组件 id + 换句次数做种子，从字卡库主字卡里抽一句；
     抽不到（或字卡全关）回落内置句子。字卡 / 联系人 / 换天都换 key，缓存只省重复合并池子。 */
  const cwQuoteCache = { key: '', pool: [] };
  function cwQuoteText(item) {
    const cid = cwActiveContact();
    const dayKey = cwDayKey || cwYmd(new Date());
    const key = dayKey + '|' + cid;
    let pool = cwQuoteCache.key === key ? cwQuoteCache.pool : null;
    if (!pool) {
      pool = [];
      try {
        const M = window.Y && window.Y.materials;
        if (M && typeof M.pool === 'function') {
          if (typeof M.invalidate === 'function') { try { M.invalidate(); } catch (e) {} }
          (M.pool(cid, 'import.主字卡') || []).forEach(function (x) {
            const t = x && (x.text || x.title || x.name);
            if (!t) return;
            const s = String(t).replace(/\s+/g, ' ').trim();
            if (!s || /^https?:\/\//i.test(s)) return;
            pool.push(s);
          });
        }
      } catch (e) {}
      if (!pool.length) pool = CW_FALLBACK_QUOTES.slice();
      const seen = {};
      pool = pool.filter(function (t) {
        if (seen[t]) return false;
        seen[t] = 1;
        return true;
      });
      cwQuoteCache.key = key;
      cwQuoteCache.pool = pool;
    }
    const now = new Date();
    let h = 0;
    const idStr = String(item.id || '') + '|' + cid;
    for (let i = 0; i < idStr.length; i++) h = (h * 31 + idStr.charCodeAt(i)) % 100003;
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate() + h * 131 + (Number(item.n) || 0) * 97;
    const rnd = function (k) {
      const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return pool[Math.floor(rnd(3) * pool.length) % pool.length] || CW_FALLBACK_QUOTES[0];
  }
  function cwFind(id) {
    const key = String(id || '');
    if (!key) return null;
    for (let i = 0; i < (D.widgets || []).length; i++) if (D.widgets[i].id === key) return D.widgets[i];
    return null;
  }
  function cwIcon(type) {
    const paths = {
      clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l3 1.8"/>',
      countdown: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M8 3.5v3M16 3.5v3M4 10h16"/><path d="M12 13v3l2 1"/>',
      anniv: '<path d="M12 20s-7-4.4-7-9.2A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/>',
      note: '<path d="M6 4.5h9l3 3v12H6z"/><path d="M9 11h6M9 14.5h6"/>',
      photo: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="M5.5 16.5l4.2-4 3.2 3 2.4-2.2 3 3"/>',
      quote: '<path d="M7 8.5h4v4H8.5c0 1.8 1 3 2.5 3.5M14.5 8.5h4v4H16c0 1.8 1 3 2.5 3.5"/>',
      compass: '<circle cx="12" cy="12" r="8"/><path d="M15.5 8.5l-2.2 5.2-4.8 1.8 2.2-5.2z"/>',
      heart: '<path d="M12 20s-7-4.4-7-9.2A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/><path d="M5 12.5h4l1.2-2 2 3.6 1.4-1.6H19"/>',
      reading: '<path d="M5 5.5c2.3-.7 4.7-.5 7 .8 2.3-1.3 4.7-1.5 7-.8v12.8c-2.3-.7-4.7-.5-7 .8-2.3-1.3-4.7-1.5-7-.8z"/><path d="M12 6.3v12.8"/>',
      memory: '<rect x="3.5" y="5.2" width="17" height="13.8" rx="3"/><path d="M12 15.4c-2.1-1.4-3.6-2.8-3.6-4.4a1.9 1.9 0 0 1 3.6-.7 1.9 1.9 0 0 1 3.6.7c0 1.6-1.5 3-3.6 4.4Z"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (paths[type] || '') + '</svg>';
  }
  /* ---------------- 只读动态组件的数据来源（不写任何键） ---------------- */
  function cwReadLocal(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  const CW_ARROW_ANGLE = {
    '正前方': 0, '右前方': 45, '右侧': 90, '右后方': 135,
    '后方': 180, '左后方': 225, '左侧': 270, '左前方': 315
  };
  function cwCompassInfo() {
    const root = cwReadLocal('yanio.compass.v1');
    if (!root || typeof root !== 'object') return null;
    const cid = cwActiveContact();
    const s = root.byContact && root.byContact[cid];
    /* 旧版根级 cur 只属于默认联系人；其他联系人没有自己的感知时不能借来显示 */
    let cur = s && s.cur ? s.cur : (cid === 'ta' ? (root.cur || null) : null);
    if (!cur || typeof cur !== 'object') return null;
    return {
      dir: String(cur.dir || '无法判断'),
      dist: String(cur.dist || '无法判断'),
      power: String(cur.power || '若有若无'),
      ts: Number(cur.ts) || 0
    };
  }
  const cwHeartCache = { key: '', data: null };
  function cwHeartData() {
    const HB = window.YanioHeartbeat;
    if (!HB || typeof HB.model !== 'function') return null;
    const key = cwActiveContact() + '|' + Math.floor(Date.now() / 60000);
    if (cwHeartCache.key === key && cwHeartCache.data) return cwHeartCache.data;
    try {
      const m = HB.model();
      cwHeartCache.key = key;
      cwHeartCache.data = m || null;
      return m || null;
    } catch (e) { return null; }
  }
  function cwHeartSpark(m) {
    const pts = Array.isArray(m && m.points) ? m.points : [];
    if (pts.length < 2) return '';
    const step = Math.max(1, Math.ceil(pts.length / 64));
    const arr = [];
    for (let i = 0; i < pts.length; i += step) arr.push(pts[i]);
    const last = pts[pts.length - 1];
    if (arr[arr.length - 1] !== last) arr.push(last);
    const maxMin = Math.max(1, Number(last.min) || 1);
    const line = arr.map(function (p) {
      const x = Math.max(0, Number(p.min) || 0) / maxMin * 100;
      const bpm = Math.max(50, Math.min(170, Number(p.bpm) || 68));
      const y = 22 - (bpm - 50) / 120 * 20;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="cw-heart-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">' +
      '<polyline points="' + line + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function cwWeekKeyNow() {
    const d = new Date();
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay() || 7;
    x.setDate(x.getDate() - day + 1);
    return x.getFullYear() + '-' + cwPad2(x.getMonth() + 1) + '-' + cwPad2(x.getDate());
  }
  function cwReadTimeText(sec) {
    const m = Math.max(0, Math.round((Number(sec) || 0) / 60));
    if (m < 1) return '不到 1 分钟';
    if (m < 60) return m + ' 分钟';
    return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分钟';
  }
  function cwReadingInfo() {
    const raw = cwReadLocal('yanio.reading.v1');
    const books = raw && Array.isArray(raw.books) ? raw.books.filter(function (b) { return b && b.id; }) : [];
    const weekSec = raw && raw.readWeekKey === cwWeekKeyNow() ? Math.max(0, Number(raw.readWeekSec) || 0) : 0;
    let book = null;
    if (raw && raw.currentId) {
      for (let i = 0; i < books.length; i++) if (String(books[i].id) === String(raw.currentId)) { book = books[i]; break; }
    }
    if (!book) {
      book = books.slice().sort(function (a, b) {
        return (Number(b.lastReadAt) || 0) - (Number(a.lastReadAt) || 0);
      })[0] || null;
    }
    if (!book) return { empty: true, weekSec: weekSec, count: books.length };
    const p = book.progress || {};
    const total = Math.max(1, Math.trunc(Number(book.totalChapters) || 1));
    let pct;
    if (total <= 1) pct = Math.max(0, Math.min(1, Number(p.chapterPct) || Number(p.pct) || 0));
    else {
      const ch = Math.max(0, Math.min(total - 1, Math.trunc(Number(p.chapter) || 0)));
      const cp = Math.max(0, Math.min(1, Number(p.chapterPct) || 0));
      pct = (ch + cp) / total;
    }
    return {
      empty: false,
      title: String(book.title || '未命名'),
      pct: Math.max(0, Math.min(1, pct)),
      weekSec: weekSec,
      total: total
    };
  }
  function cwMemoryInfo(w) {
    const photos = (H && H.S && Array.isArray(H.S.photos)) ? H.S.photos : [];
    const valid = photos.filter(function (p) { return p && p.src; });
    if (!valid.length) return null;
    const now = new Date();
    const md = (now.getMonth() + 1) + '-' + now.getDate();
    const same = valid.filter(function (p) {
      const t = Number(p.at) || 0;
      if (!t) return false;
      const d = new Date(t);
      return (d.getMonth() + 1) + '-' + d.getDate() === md;
    });
    const pool = same.length ? same : valid;
    let h = 0;
    const str = String(w.id || '') + '|' + cwYmd(now);
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 9973;
    const rnd = function (k) {
      const x = Math.sin(h * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    const photo = pool[Math.floor(rnd(5) * pool.length) % pool.length];
    if (!photo) return null;
    const src = H && typeof H.photoSrc === 'function' ? H.photoSrc(photo) : mediaSrc(photo.src);
    const at = Number(photo.at) || 0;
    const d = new Date(at || Date.now());
    let dateText = (d.getMonth() + 1) + '月' + d.getDate() + '日';
    if (at && d.getFullYear() !== now.getFullYear()) dateText = d.getFullYear() + '年' + dateText;
    return {
      src: src || '',
      cap: String(photo.cap || photo.name || '').trim(),
      dateText: dateText,
      sameDay: same.length > 0,
      index: photos.indexOf(photo),
      total: valid.length
    };
  }
  function cwSummary(w) {
    if (w.type === 'clock') return '实时时间与日期';
    if (w.type === 'countdown') return w.date ? ('目标 ' + cwDateLabel(w.date)) : '还没设日期';
    if (w.type === 'anniv') return w.date ? ('开始 ' + cwDateLabel(w.date)) : '还没设日期';
    if (w.type === 'quote') return '今日一句 · 自动抽字卡';
    if (w.type === 'note') {
      const t = String(w.text || '').replace(/\s+/g, ' ').trim();
      return t ? (t.slice(0, 14) + (t.length > 14 ? '…' : '')) : '还没写内容';
    }
    if (w.type === 'photo') return w.src ? '已选图片' : '还没选图片';
    if (w.type === 'compass') {
      const c = cwCompassInfo();
      return c ? ('最近感知 · ' + c.dir + ' · ' + c.dist) : '还没感知过 TA 的方位';
    }
    if (w.type === 'heart') {
      const m = cwHeartData();
      return m && m.current ? ('当前 ' + m.current.bpm + ' BPM · 峰值 ' + m.peak) : '等心跳数据';
    }
    if (w.type === 'reading') {
      const r = cwReadingInfo();
      if (!r || r.empty) return '书架还是空的';
      return r.title + ' · 已读 ' + Math.round(r.pct * 100) + '%';
    }
    if (w.type === 'memory') {
      const mem = cwMemoryInfo(w);
      if (!mem || !mem.src) return '相册里还没有照片';
      return '今天：' + (mem.cap || '一张照片') + ' · 共 ' + mem.total + ' 张';
    }
    return '';
  }
  function cwCardHtml(w, now) {
    const bgSrc = w.bg ? mediaSrc(w.bg) : '';
    const cls = 'cw-card cw-type-' + w.type + ' cw-span-' + (w.span === 2 ? 2 : 1) + (bgSrc ? ' has-bg' : '');
    const cssBits = [];
    if (bgSrc) cssBits.push('--dc-img:url("' + bgSrc.replace(/"/g, '%22') + '")');
    const colorCss = cwColorStyle(w);
    if (colorCss) cssBits.push(colorCss);
    const bgStyle = cssBits.length ? ' style="' + esc(cssBits.join(';')) + '"' : '';
    const kicker = esc(w.title || CW_TYPES[w.type]);
    let inner = '';
    if (w.type === 'clock') {
      inner = '<span class="cw-kicker">' + kicker + '</span>' +
        '<span class="cw-big cw-clock-time" data-cw-clock-time>' + cwClockTime(now) + '</span>' +
        '<span class="cw-foot cw-clock-date" data-cw-clock-date>' + esc(cwClockDate(now)) + '</span>';
    } else if (w.type === 'countdown') {
      const diff = cwDayDiff(w.date);
      let big = '—', foot = '点一下设日期';
      if (diff === null) { big = '—'; foot = '还没设日期'; }
      else if (diff > 0) { big = diff + ' 天'; foot = '还有 · ' + cwDateLabel(w.date); }
      else if (diff === 0) { big = '今天'; foot = '就是今天 · ' + cwDateLabel(w.date); }
      else { big = (-diff) + ' 天'; foot = '已过 · ' + cwDateLabel(w.date); }
      inner = '<span class="cw-kicker">' + kicker + '</span><span class="cw-big">' + esc(big) + '</span><span class="cw-foot">' + esc(foot) + '</span>';
    } else if (w.type === 'anniv') {
      const diff = cwDayDiff(w.date);
      let big = '—', foot = '还没设日期';
      if (diff === null) { big = '—'; foot = '点一下设日期'; }
      else if (diff > 0) { big = diff + ' 天后'; foot = '还没开始 · ' + cwDateLabel(w.date); }
      else { big = '第 ' + (1 - diff) + ' 天'; foot = cwDateLabel(w.date) + ' · 已经开始'; }
      inner = '<span class="cw-kicker">' + kicker + '</span><span class="cw-big">' + esc(big) + '</span><span class="cw-foot">' + esc(foot) + '</span>';
    } else if (w.type === 'quote') {
      const q = cwQuoteText(w);
      inner = '<span class="cw-kicker">' + kicker + '</span>' +
        '<span class="cw-quote">“' + esc(q) + '”</span>' +
        '<span class="cw-foot">今日一句 · 点一下换一句</span>';
    } else if (w.type === 'note') {
      const has = !!String(w.text || '').trim();
      inner = '<span class="cw-kicker">' + kicker + '</span>' +
        '<span class="cw-note-text' + (has ? '' : ' cw-placeholder') + '">' + esc(has ? w.text : '点一下写点什么…') + '</span>' +
        '<span class="cw-foot">' + (has ? '便签 · 点一下展开' : '便签') + '</span>';
    } else if (w.type === 'photo') {
      const src = w.src ? mediaSrc(w.src) : '';
      if (src) {
        const cap = w.title || w.text || '';
        inner = '<img class="cw-photo-img" src="' + esc(src) + '" alt="">' +
          (cap ? '<span class="cw-photo-cap">' + esc(cap) + '</span>' : '');
      } else {
        inner = '<span class="cw-photo-empty">' + cwIcon('photo') +
          '<b>' + esc(w.title || '图片') + '</b><em>点一下添加图片</em></span>';
      }
    } else if (w.type === 'compass') {
      const c = cwCompassInfo();
      const angle = c ? CW_ARROW_ANGLE[c.dir] : null;
      let big = '未知', foot = '还没感知过 TA 的方位 · 点一下打开';
      let arrow = '';
      if (c) {
        if (c.dir === '身边') {
          big = '就在身边';
          foot = '距离感 ' + c.dist + ' · 感知 ' + c.power;
          arrow = '<span class="cw-arrow cw-arrow-dot" aria-hidden="true"></span>';
        } else if (c.dir === '无法判断') {
          big = '判断不出';
          foot = '方向不明 · 感知 ' + c.power;
        } else if (c.power === '消失') {
          big = '暂时消失';
          foot = '刚才还在 · 点一下重新感知';
        } else {
          big = c.dir;
          foot = '距离感 ' + c.dist + ' · 感知 ' + c.power;
          if (angle != null) {
            arrow = '<span class="cw-arrow" style="--cw-rot:' + angle + 'deg" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24"><path d="M12 3.2l5.6 15.4L12 15.6 6.4 18.6z"/></svg></span>';
          }
        }
      }
      inner = '<span class="cw-kicker">' + kicker + '</span>' + arrow +
        '<span class="cw-big' + (big.length > 2 ? ' cw-mid' : '') + (c ? '' : ' cw-dim') + '">' + esc(big) + '</span>' +
        '<span class="cw-foot">' + esc(foot) + '</span>';
    } else if (w.type === 'heart') {
      const m = cwHeartData();
      if (!m || !m.current) {
        inner = '<span class="cw-kicker">' + kicker + '</span>' +
          '<span class="cw-big cw-mid cw-dim">--</span>' +
          '<span class="cw-foot">还没测到心跳 · 点一下打开心跳</span>';
      } else {
        const bpm = Math.round(Number(m.current.bpm) || 0) || '--';
        const st = String(m.current.status || '').trim();
        inner = '<span class="cw-kicker">' + kicker + '</span>' +
          '<span class="cw-big cw-heart-bpm"><b>' + esc(String(bpm)) + '</b><i>BPM</i></span>' +
          cwHeartSpark(m) +
          '<span class="cw-foot">' + esc(st + (m.peak ? ' · 峰值 ' + m.peak : '')) + '</span>';
      }
    } else if (w.type === 'reading') {
      const r = cwReadingInfo();
      if (!r || r.empty) {
        inner = '<span class="cw-kicker">' + kicker + '</span>' +
          '<span class="cw-rd-title cw-dim">书架还是空的</span>' +
          '<span class="cw-foot">点一下导入一本书</span>';
      } else {
        const pct = Math.round(r.pct * 100);
        const state = pct >= 100 ? '已读完' : ('已读 ' + pct + '%');
        const foot = state + ' · 本周 ' + cwReadTimeText(r.weekSec);
        inner = '<span class="cw-kicker">' + kicker + '</span>' +
          '<span class="cw-rd-title">' + esc(r.title) + '</span>' +
          '<span class="cw-rd-bar" aria-hidden="true"><i style="width:' + Math.max(pct > 0 ? 4 : 0, Math.min(100, pct)) + '%"></i></span>' +
          '<span class="cw-foot">' + esc(foot) + '</span>';
      }
    } else if (w.type === 'memory') {
      const mem = cwMemoryInfo(w);
      if (mem && mem.src) {
        const sub = (mem.sameDay ? '那年今日' : '今日回忆') +
          (mem.cap ? ' · ' + mem.cap : '') + ' · ' + mem.dateText;
        inner = '<img class="cw-photo-img" src="' + esc(mem.src) + '" alt="">' +
          '<span class="cw-mem-cap"><b>' + esc(w.title || '今日回忆') + '</b><em>' + esc(sub) + '</em></span>';
      } else {
        inner = '<span class="cw-photo-empty">' + cwIcon('memory') +
          '<b>相册里还没有照片</b><em>点一下打开相册</em></span>';
      }
    }
    return '<button type="button" class="' + cls + '"' + bgStyle + ' data-cw-id="' + esc(w.id) + '" aria-label="' +
      esc(CW_TYPES[w.type] + (w.title ? '：' + w.title : '')) + '">' + inner + '</button>';
  }
  function cwEnsureHost(pageNo) {
    const page = document.querySelector('.p' + pageNo + '-page');
    if (!page) return null;
    let host = null;
    for (let i = 0; i < page.children.length; i++) {
      if (page.children[i].classList && page.children[i].classList.contains('cw-host')) { host = page.children[i]; break; }
    }
    if (!host) {
      host = document.createElement('div');
      host.className = 'cw-host';
      host.dataset.cwPage = String(pageNo);
      host.setAttribute('aria-label', '自选桌面小组件');
      const before = pageNo === 1 ? page.querySelector('.p1-apps')
        : pageNo === 2 ? page.querySelector('.p2-lower')
        : pageNo === 3 ? page.querySelector('.p3-apps')
        : page.querySelector('.p4-apps');
      if (before) page.insertBefore(host, before);
      else page.appendChild(host);
    }
    return host;
  }
  function cwMinuteOf(d) {
    return cwYmd(d) + ' ' + cwPad2(d.getHours()) + ':' + cwPad2(d.getMinutes());
  }
  function cwHasLiveWidgets() {
    return (D.widgets || []).some(function (w) {
      return w.type === 'compass' || w.type === 'heart' || w.type === 'reading' || w.type === 'memory';
    });
  }
  let cwRefreshTimer = null;
  function cwScheduleRefresh() {
    if (cwRefreshTimer) return;
    if (!(D.widgets || []).length) return;
    cwRefreshTimer = setTimeout(function () {
      cwRefreshTimer = null;
      cwHeartCache.key = '';
      renderCustomWidgets();
    }, 160);
  }
  function renderCustomWidgets() {
    if (!home) return;
    const now = new Date();
    cwDayKey = cwYmd(now);
    cwMinuteKey = cwMinuteOf(now);
    const list = D.widgets || [];
    cwHasClock = list.some(function (w) { return w && w.type === 'clock'; });
    for (let p = 1; p <= 4; p++) {
      const host = cwEnsureHost(p);
      if (!host) continue;
      const items = list.filter(function (w) { return w.page === p; });
      const page = document.querySelector('.p' + p + '-page');
      if (page) page.classList.toggle('has-cw', items.length > 0);
      host.classList.toggle('on', items.length > 0);
      /* 内容没变就不重写 DOM：跨页写入 / 定时补刷时不再把整组组件反复重建 */
      const html = items.map(function (w) { return cwCardHtml(w, now); }).join('');
      if (cwHostSig[p] !== html) {
        host.innerHTML = html;
        cwHostSig[p] = html;
      }
    }
  }
  function cwTick() {
    if (document.hidden) return;
    const now = new Date();
    const dk = cwYmd(now);
    if (dk !== cwDayKey) {
      const had = !!cwDayKey;
      cwDayKey = dk;
      if (had && (D.widgets || []).some(function (w) {
        return w.type === 'countdown' || w.type === 'anniv' || w.type === 'quote' || w.type === 'memory';
      })) {
        renderCustomWidgets();
        return;
      }
    }
    const mk = cwMinuteOf(now);
    if (cwMinuteKey && mk !== cwMinuteKey) {
      cwMinuteKey = mk;
      if (cwHasLiveWidgets()) { cwHeartCache.key = ''; cwScheduleRefresh(); }
    }
    if (!cwHasClock) return;
    const t = cwClockTime(now);
    const dt = cwClockDate(now);
    document.querySelectorAll('[data-cw-clock-time]').forEach(function (el) { if (el.textContent !== t) el.textContent = t; });
    document.querySelectorAll('[data-cw-clock-date]').forEach(function (el) { if (el.textContent !== dt) el.textContent = dt; });
  }
  function cwSeg(attr, opts, cur) {
    return '<div class="cw-seg">' + opts.map(function (o) {
      return '<button type="button" class="cw-seg-btn' + (Number(o[0]) === Number(cur) ? ' on' : '') +
        '" ' + attr + '="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function cwLibHtml() {
    const target = Math.max(1, Math.min(4, Number(cwTargetPage) || 1));
    const targetBtns = [1, 2, 3, 4].map(function (p) {
      return '<button type="button" class="cw-seg-btn' + (target === p ? ' on' : '') + '" data-cw-target="' + p + '">第 ' + p + ' 页</button>';
    }).join('');
    const items = CW_TYPE_LIST.map(function (t) {
      return '<button type="button" class="dc-cw-add" data-cw-add="' + t + '">' +
        '<span class="dc-cw-ico">' + cwIcon(t) + '</span>' +
        '<span class="dc-cw-add-txt"><b>' + esc(CW_TYPES[t]) + '</b><em>' + esc(CW_DESC[t]) + '</em></span>' +
        '<i aria-hidden="true">＋</i></button>';
    }).join('');
    return '<div class="dc-kicker">自选小组件</div>' +
      '<div class="dc-group">' +
        '<div class="cw-target-row"><span>添加到的页面</span><div class="cw-seg">' + targetBtns + '</div></div>' +
        '<div class="dc-cw-lib">' + items + '</div>' +
        '<div class="dc-cw-tip">点「＋」直接加到所选页；装修模式下点桌面上的小组件可改内容、换宽窄、换页或移除。最多 ' + CW_MAX + ' 个。</div>' +
      '</div>';
  }
  function cwListHtml() {
    const list = D.widgets || [];
    if (!list.length) {
      return '<div class="dc-kicker">已添加的小组件</div>' +
        '<div class="dc-group"><div class="dc-cw-empty">还没有自选小组件，上面挑一个点「＋」加进桌面。</div></div>';
    }
    return '<div class="dc-kicker">已添加的小组件（' + list.length + ' / ' + CW_MAX + '）</div>' +
      '<div class="dc-group">' + list.map(function (w) {
        return '<div class="dc-cw-row">' +
          '<span class="dc-cw-ico">' + cwIcon(w.type) + '</span>' +
          '<span class="dc-txt"><b>' + esc(CW_TYPES[w.type] + (w.title ? ' · ' + w.title : '')) + '</b>' +
            '<em>' + esc(cwSummary(w)) + ' · 第 ' + w.page + ' 页 · ' + (w.span === 2 ? '通栏' : '半宽') + '</em></span>' +
          '<span class="dc-inline">' +
            '<button class="dc-btn mini" type="button" data-cw-edit="' + esc(w.id) + '">编辑</button>' +
            '<button class="dc-btn mini ghost" type="button" data-cw-del="' + esc(w.id) + '">移除</button>' +
          '</span></div>';
      }).join('') + '</div>';
  }
  function addCustomWidget(type) {
    if (!CW_TYPES[type]) return;
    if ((D.widgets || []).length >= CW_MAX) { H.toast('最多添加 ' + CW_MAX + ' 个自选小组件'); return; }
    const now = new Date();
    const item = {
      id: cwNewId(), type: type,
      page: Math.max(1, Math.min(4, Number(cwTargetPage) || 1)),
      span: type === 'photo' ? 2 : 1,
      title: '', text: '', date: '', src: '', n: 0, at: Date.now()
    };
    if (type === 'countdown') {
      item.title = '倒计时';
      item.date = cwYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
    } else if (type === 'anniv') {
      item.title = '纪念日';
      item.date = cwYmd(now);
    } else if (type === 'note') {
      item.title = '便签';
    } else if (type === 'quote') {
      item.title = '每日一句';
    } else if (type === 'compass') {
      item.title = 'TA 方位';
    } else if (type === 'heart') {
      item.title = 'TA 心跳';
    } else if (type === 'reading') {
      item.title = '阅读';
    } else if (type === 'memory') {
      item.title = '今日回忆';
    }
    D.widgets.push(item);
    save();
    renderCustomWidgets();
    if (sheet) paintPane();
    H.toast('已添加到第 ' + item.page + ' 页');
    if (CW_EDITOR_TYPES[type]) openWidgetEditor(item.id);
  }
  function removeCustomWidget(id) {
    const w = cwFind(id);
    if (!w) return;
    const label = w.title || CW_TYPES[w.type];
    H.confirm('移除小组件', '移除「' + label + '」？已上传的图片也会一并清除。', '移除').then(function (ok) {
      if (!ok) return;
      const list = D.widgets || [];
      const i = list.findIndex(function (x) { return x.id === w.id; });
      if (i >= 0) list.splice(i, 1);
      if (D.text && D.text.cw) delete D.text.cw[w.id];
      save();
      dropMedia(w.src);
      if (w.bg && w.bg !== w.src) dropMedia(w.bg);
      renderCustomWidgets();
      closeMini();
      if (sheet) paintPane();
      H.toast('已移除小组件');
    });
  }
  function moveCustomWidget(id, dir) {
    const list = D.widgets || [];
    const i = list.findIndex(function (x) { return x.id === id; });
    if (i < 0) return false;
    const page = list[i].page;
    let j = -1;
    for (let k = i + dir; k >= 0 && k < list.length; k += dir) {
      if (list[k].page === page) { j = k; break; }
    }
    if (j < 0) { H.toast(dir < 0 ? '已在最前' : '已在最后'); return false; }
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    save();
    renderCustomWidgets();
    return true;
  }
  function openWidgetEditor(id) {
    const w = cwFind(id);
    if (!w) return;
    const isDate = w.type === 'countdown' || w.type === 'anniv';
    const isNote = w.type === 'note';
    const isPhoto = w.type === 'photo';
    const name = CW_TYPES[w.type];
    let html = '<div class="dc-mini cw-editor" role="dialog" aria-modal="true" aria-label="编辑' + esc(name) + '">' +
      '<div class="dc-mini-head"><b>' + esc(name) + '</b><em>自选小组件 · 实时生效</em></div>' +
      (CW_READONLY_TIP[w.type] ? '<p class="cw-editor-tip">' + esc(CW_READONLY_TIP[w.type]) + '</p>' : '') +
      '<div class="cw-field"><label>标题</label><input type="text" class="cw-input" data-cw-field="title" maxlength="20" placeholder="' +
        esc(name + '（可不填）') + '" value="' + esc(w.title || '') + '"></div>';
    if (isDate) {
      html += '<div class="cw-field"><label>日期</label><input type="date" class="cw-input" data-cw-field="date" value="' + esc(w.date || '') + '"></div>';
    }
    if (isNote) {
      html += '<div class="cw-field"><label>内容</label><textarea class="cw-input cw-textarea" data-cw-field="text" maxlength="260" placeholder="写一句想放在桌面上提醒自己的话…">' + esc(w.text || '') + '</textarea></div>';
    }
    if (isPhoto) {
      const src = w.src ? mediaSrc(w.src) : '';
      html += '<div class="cw-photo-edit">' + (src ? '<img src="' + esc(src) + '" alt="">' : '<span>还没有图片</span>') + '</div>' +
        '<div class="dc-mini-actrow">' +
          '<button class="dc-mini-btn" type="button" data-cw-photo-up>' + (src ? '更换图片' : '上传图片') + '</button>' +
          (src ? '<button class="dc-mini-btn ghost" type="button" data-cw-photo-clear>清除图片</button>' : '') +
        '</div>';
    } else {
      const bgSrc = w.bg ? mediaSrc(w.bg) : '';
      html += '<div class="cw-field"><label>卡片背景图</label>' +
        '<div class="cw-bg-edit">' + (bgSrc ? '<img src="' + esc(bgSrc) + '" alt="">' : '<span>还没有背景图</span>') + '</div>' +
        '<div class="dc-mini-actrow">' +
          '<button class="dc-mini-btn" type="button" data-cw-bg-up>' + (bgSrc ? '更换背景图' : '上传背景图') + '</button>' +
          (bgSrc ? '<button class="dc-mini-btn ghost" type="button" data-cw-bg-clear>清除背景</button>' : '') +
        '</div></div>';
    }
    html += '<div class="cw-opts">' +
        '<div class="cw-opt"><span>宽度</span>' + cwSeg('data-cw-span', [[1, '半宽'], [2, '通栏']], w.span) + '</div>' +
        '<div class="cw-opt"><span>所在页</span>' + cwSeg('data-cw-page', [[1, '第 1 页'], [2, '第 2 页'], [3, '第 3 页'], [4, '第 4 页']], w.page) + '</div>' +
        '<div class="cw-opt"><span>顺序</span><span class="cw-move">' +
          '<button type="button" class="dc-mini-btn mini" data-cw-move="-1">↑ 上移</button>' +
          '<button type="button" class="dc-mini-btn mini" data-cw-move="1">↓ 下移</button></span></div>' +
      '</div>' +
      '<button class="dc-mini-btn ghost cw-danger" type="button" data-cw-del="' + esc(w.id) + '">移除这个小组件</button>' +
      '<button class="dc-mini-btn cancel" type="button" data-dc-mini-close>完成</button>' +
    '</div>';
    openMini(html, function (el) {
      el.querySelectorAll('[data-cw-field]').forEach(function (inp) {
        const onEdit = function () {
          const cur = cwFind(id);
          if (!cur) return;
          const f = inp.dataset.cwField;
          if (f === 'title') cur.title = cwCleanText(inp.value, 20, false);
          else if (f === 'date') cur.date = cwDateOk(String(inp.value || '')) ? String(inp.value) : '';
          else if (f === 'text') cur.text = cwCleanText(inp.value, 260, true);
          save();
          renderCustomWidgets();
        };
        inp.addEventListener('input', onEdit);
        if (inp.dataset.cwField === 'date') inp.addEventListener('change', onEdit);
      });
      el.querySelectorAll('[data-cw-span]').forEach(function (b) {
        b.addEventListener('click', function () {
          const cur = cwFind(id);
          if (!cur) return;
          cur.span = Number(b.dataset.cwSpan) === 2 ? 2 : 1;
          save();
          renderCustomWidgets();
          if (sheet) paintPane();
          closeMini();
          openWidgetEditor(id);
        });
      });
      el.querySelectorAll('[data-cw-page]').forEach(function (b) {
        b.addEventListener('click', function () {
          const cur = cwFind(id);
          if (!cur) return;
          cur.page = Math.max(1, Math.min(4, Number(b.dataset.cwPage) || 1));
          save();
          renderCustomWidgets();
          if (sheet) paintPane();
          closeMini();
          openWidgetEditor(id);
        });
      });
      el.querySelectorAll('[data-cw-move]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!moveCustomWidget(id, Number(b.dataset.cwMove) < 0 ? -1 : 1)) return;
          if (sheet) paintPane();
          closeMini();
          openWidgetEditor(id);
        });
      });
      const photoUp = el.querySelector('[data-cw-photo-up]');
      if (photoUp) photoUp.addEventListener('click', function () { closeMini(); askFile('cwphoto', id); });
      const photoClear = el.querySelector('[data-cw-photo-clear]');
      if (photoClear) photoClear.addEventListener('click', function () {
        const cur = cwFind(id);
        if (!cur || !cur.src) return;
        const old = cur.src;
        cur.src = '';
        save();
        dropMedia(old);
        renderCustomWidgets();
        if (sheet) paintPane();
        closeMini();
        openWidgetEditor(id);
        H.toast('已清除图片');
      });
      const bgUp = el.querySelector('[data-cw-bg-up]');
      if (bgUp) bgUp.addEventListener('click', function () { closeMini(); askFile('cwbg', id); });
      const bgClear = el.querySelector('[data-cw-bg-clear]');
      if (bgClear) bgClear.addEventListener('click', function () {
        const cur = cwFind(id);
        if (!cur || !cur.bg) return;
        const old = cur.bg;
        cur.bg = '';
        save();
        dropMedia(old);
        renderCustomWidgets();
        if (sheet) paintPane();
        closeMini();
        openWidgetEditor(id);
        H.toast('已清除背景图');
      });
      const del = el.querySelector('[data-cw-del]');
      if (del) del.addEventListener('click', function () { removeCustomWidget(id); });
    });
  }
  function closeCwLightbox() {
    document.querySelectorAll('.cw-lightbox').forEach(function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
  }
  function openCwLightbox(w) {
    closeCwLightbox();
    const el = document.createElement('div');
    el.className = 'cw-lightbox';
    const title = w.title ? '<b class="cw-lb-title">' + esc(w.title) + '</b>' : '';
    let body = '';
    if (w.type === 'photo') {
      const src = w.src ? mediaSrc(w.src) : '';
      if (!src) return;
      body = '<div class="cw-lb-photo"><img src="' + esc(src) + '" alt=""></div>' + title;
    } else if (w.type === 'memory') {
      const info = cwMemoryInfo(w);
      if (!info || !info.src) return;
      const sub = (info.sameDay ? '那年今日' : '今日回忆') +
        (info.cap ? ' · ' + info.cap : '') + ' · ' + info.dateText;
      body = '<div class="cw-lb-photo"><img src="' + esc(info.src) + '" alt=""></div>' +
        '<div class="cw-lb-mem"><b>' + esc(w.title || '今日回忆') + '</b>' +
        '<em>' + esc(sub) + '</em>' +
        '<button type="button" data-cw-lb-album>打开相册</button></div>';
    } else {
      body = '<div class="cw-lb-note">' + title + '<p>' + esc(w.text || '（还没写内容）') + '</p></div>';
    }
    el.innerHTML = '<div class="cw-lb-card" role="dialog" aria-modal="true">' + body +
      '<button type="button" class="cw-lb-x" data-cw-lb-close aria-label="关闭">×</button></div>';
    el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-cw-lb-album]')) {
        closeCwLightbox();
        try { if (H.openApp) H.openApp('album'); } catch (err) {}
        return;
      }
      if (e.target === el || (e.target.closest && e.target.closest('[data-cw-lb-close]'))) closeCwLightbox();
    });
    home.appendChild(el);
  }

  PANES.wall = function () {
    const w = D.wall;
    const name = w.src ? '自定义图片' : (w.preset ? (PRESET_NAME[w.preset] || '预设') : '默认纸面');
    const presets = PRESETS.map(function (p) {
      return '<button class="dc-sw sw-' + p.id + (w.preset === p.id ? ' on' : '') + '" type="button" ' +
        'data-dc-preset="' + p.id + '" aria-label="' + esc(p.name) + '" title="' + esc(p.name) + '"></button>';
    }).join('');
    const photos = (H.S && Array.isArray(H.S.photos)) ? H.S.photos.slice(0, 30) : [];
    const album = photos.length
      ? '<div class="dc-album">' + photos.map(function (p) {
          return '<button type="button" data-dc-pick="' + esc(p.id) + '"' +
            (w.src && w.src === p.src ? ' class="on"' : '') + ' aria-label="使用这张照片">' +
            '<img src="' + esc(H.photoSrc(p)) + '" alt="" loading="lazy"></button>';
        }).join('') + '</div>'
      : '<div class="dc-empty">相册里还没有照片，先上传一张吧。</div>';

    return '<div class="dc-kicker">当前壁纸</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-prev ' + (w.preset ? 'preset-' + w.preset : '') + '" id="dc-wall-prev"></span>' +
          '<span class="dc-txt">手机桌面壁纸<em>照片压成适合竖屏的大小，只存在本机</em></span>' +
          '<span class="dc-val">' + esc(name) + '</span>' +
        '</div>' +
        '<div class="dc-acts">' +
          '<button class="dc-btn" type="button" data-dc-wall-up>上传壁纸</button>' +
          '<button class="dc-btn ghost" type="button" data-dc-wall-reset>恢复默认</button>' +
        '</div>' +
      '</div>' +
      '<div class="dc-kicker">预设颜色</div>' +
      '<div class="dc-group"><div class="dc-swatches">' + presets + '</div></div>' +
      '<div class="dc-kicker">从相册选</div>' +
      '<div class="dc-group">' + album + '</div>' +
      '<div class="dc-kicker">调整</div>' +
      '<div class="dc-group">' +
        slider('wall.op', '不透明度', 0, 100, '%', 100) +
        slider('wall.blur', '虚化', 0, 30, ' px', 0) +
        slider('wall.dim', '暗色蒙版', 0, 80, '%', 0) +
        slider('wall.scale', '缩放', 100, 200, '%', 100) +
        slider('wall.y', '上下位置', 0, 100, '%', 50) +
      '</div>' +
      '<p class="dc-note">换壁纸时旧图会自动从本机媒体库里删掉；从相册选会复制一份，删相册照片不影响壁纸。</p>';
  };

  PANES.widgets = function () {
    const info = (H.widgets && H.widgets.wallInfo) ? H.widgets.wallInfo() : { me: '', peer: '' };
    const photoRow = function (side, label, src) {
      return '<button class="dc-row" type="button" data-dc-photo="' + side + '">' +
        thumbHtml(src, true) +
        '<span class="dc-txt">' + label + '<em>点一下：上传 / 相册 / 头像库</em></span>' +
        '<span class="dc-chev">›</span>' +
      '</button>';
    };
    const cardBlock = function (key, label) {
      const ref = D.card[key];
      const src = ref ? mediaSrc(ref) : '';
      return '<div class="dc-carditem">' +
        '<div class="dc-pv-slot' + (key === 'post' ? ' post' : '') + '" data-dc-pv="' + key + '" aria-hidden="true"></div>' +
        '<div class="dc-cardbar">' +
          '<span class="dc-txt">' + label + '<em>' + (src ? '已加背景图 · 点桌面卡片也能调透明度' : '还没选图片') + '</em></span>' +
          '<span class="dc-inline">' +
            '<button class="dc-btn mini" type="button" data-dc-card-up="' + key + '">' + (src ? '换图' : '上传') + '</button>' +
            (src ? '<button class="dc-btn mini ghost" type="button" data-dc-card-clear="' + key + '">清除</button>' : '') +
          '</span>' +
        '</div>' +
      '</div>';
    };
    return cwLibHtml() + cwListHtml() +
      '<div class="dc-kicker">留言卡照片</div>' +
      '<div class="dc-group">' +
        photoRow('me', '我的照片', info.me) +
        photoRow('peer', 'TA 的照片', info.peer) +
      '</div>' +
      '<div class="dc-kicker">卡片预览与背景</div>' +
      '<div class="dc-group">' +
        CARD_ORDER.map(function (k) { return cardBlock(k, CARD_INFO[k].name); }).join('') +
      '</div>' +
      '<div class="dc-kicker">透明度与蒙版</div>' +
      '<div class="dc-group">' +
        CARD_ORDER.map(function (k) {
          return slider('card.ops.' + k, CARD_INFO[k].name + '不透明度', 0, 100, '%', 100);
        }).join('') +
        slider('card.postOp', '留言卡背景图不透明度', 0, 100, '%', 100) +
        slider('card.scrim', '白色蒙版', 0, 90, '%', 44) +
      '</div>' +
      '<p class="dc-note">上面是四页桌面小组件的真实预览，拖滑杆、换图、桌面内容更新都会实时同步；点桌面上的任意小组件（第二页的音乐卡 / 查岗 / 收藏，第三页的动态主页 / 心跳 / 雪迹，第四页的向日葵 / 今日使用 / 信箱未读）都能直接设背景图、调不透明度。不透明度调低后整张卡（含背景图）都会透出壁纸，字一直不受影响。「白色蒙版」越大图越洗白；留言卡还能单独用「背景图不透明度」控制图片浓度。</p>';
  };

  PANES.icons = function () {
    const apps = appList();
    const grid = apps.map(function (a) {
      const ref = D.icons[a.key];
      const src = ref ? mediaSrc(ref) : '';
      return '<div class="dc-icitem' + (focusApp === a.key ? ' focus' : '') + '" data-dc-icon="' + a.key +
          '" role="button" tabindex="0" aria-label="更换 ' + esc(a.name) + ' 图标">' +
        '<span class="dc-icbox">' + (src ? '<img src="' + esc(src) + '" alt="" style="opacity:' +
          String(iconOpacity(a.key) / 100) + '">' : a.svg) + '</span>' +
        '<i>' + esc(a.name) + '</i>' +
        (src ? '<button class="dc-ic-x" type="button" data-dc-icon-clear="' + a.key +
          '" aria-label="恢复 ' + esc(a.name) + ' 默认图标">×</button>' : '') +
      '</div>';
    }).join('');
    const customApps = apps.filter(function (a) { return !!D.icons[a.key]; });
    const customOps = customApps.length
      ? '<div class="dc-kicker">图标图片透明度</div>' +
        '<div class="dc-group">' + customApps.map(function (a) {
          return slider('icon.ops.' + a.key, a.name + '图片不透明度', 0, 100, '%', 100);
        }).join('') + '</div>' +
        '<p class="dc-note">只调上传图片自己的透明度，调低会透出壁纸；图标名字和底栏白方块不受影响。默认 100%。</p>'
      : '';
    return '<div class="dc-kicker">桌面图标</div>' +
      '<div class="dc-group"><div class="dc-icgrid">' + grid + '</div></div>' +
      '<p class="dc-note">点一个图标换成自己的图片，会自动正方形裁切；上传后可在下面单独调图片透明度；右上角 × 恢复默认。Dock 里的四个应用也能换。</p>' +
      customOps +
      '<div class="dc-kicker">底栏</div>' +
      '<div class="dc-group">' +
        toggleRow('dock.frame', '外框长条', '默认打开，四枚图标坐在长圆角玻璃条里；关掉则直接浮在壁纸上') +
        toggleRow('dock.tile', '白方块', '关掉只留线描图标，没有方块底') +
        toggleRow('dock.label', '图标名字', '方块下面那行「通话 · 短信 …」') +
        slider('dock.size', '图标大小', 60, 150, '%', 100) +
      '</div>' +
      '<p class="dc-note">图标大小 100% 就是上方宫格同款：58px 方块、同一列中心线，默认完全对齐；想更大更小就拖滑杆。</p>' +
      '<div class="dc-kicker">图标玻璃</div>' +
      '<div class="dc-group">' +
        '<div class="dc-swatches">' +
          swatch('icon.tint', '#ffffff', 'sw-white', '白', D.icon.tint) +
          swatch('icon.tint', '#f6f3ec', 'sw-cream', '米', D.icon.tint) +
          swatch('icon.tint', '#f5e7ea', 'sw-blush', '藕粉', D.icon.tint) +
          swatch('icon.tint', '#2d2c28', 'sw-ink', '墨', D.icon.tint) +
          colorInput('icon.tint', '自选图标底色') +
          '<button class="dc-btn mini ghost" type="button" data-dc-set="icon.tint" data-dc-value="">默认</button>' +
        '</div>' +
        slider('icon.op', '默认图标底色不透明度', 0, 100, '%', 82) +
        '<div class="dc-row static">' +
          '<span class="dc-txt">线条颜色<em>没换图标的那些应用</em></span>' +
          '<span class="dc-inline">' +
            swatch('icon.fg', '#2c2a24', 'sw-ink', '墨色', D.icon.fg) +
            swatch('icon.fg', '#fbfaf6', 'sw-cream', '纸白', D.icon.fg) +
            colorInput('icon.fg', '自选线条颜色') +
          '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dc-acts">' +
        '<button class="dc-btn ghost" type="button" data-dc-icons-reset>全部恢复默认图标</button>' +
      '</div>';
  };

  PANES.layout = function () {
    const L = normalizeLayout(D.layout);
    const chip = function (key) {
      const meta = LAYOUT_APPS[key];
      return '<span class="dc-lay-chip">' + esc(meta ? appLabelOf(key) : key) + '</span>';
    };
    const row = function (label, hint, keys) {
      return '<div class="dc-lay-row">' +
        '<span class="dc-lay-k">' + label + '<em>' + hint + '</em></span>' +
        '<span class="dc-lay-list">' + (keys.length ? keys.map(chip).join('') : '<i class="dc-lay-empty">空</i>') + '</span>' +
      '</div>';
    };
    return '<div class="dc-kicker">拖动排序</div>' +
      '<div class="dc-group"><div class="dc-lay-help">' +
        '<b>装修模式里摆位置</b>' +
        '<span>· 按住任意图标拖动，松手就换位置；点一下仍打开换图 / 透明度菜单。</span>' +
        '<span>· 宫格和底栏之间拖动会自动对调，底栏始终保留四枚。</span>' +
        '<span>· 拖到屏幕左 / 右边缘停一下翻到另一页，或把图标拖到下方分页圆点上。</span>' +
      '</div></div>' +
      '<div class="dc-kicker">当前排列</div>' +
      '<div class="dc-group">' +
        row('第一页', '4 列', L.p1) +
        row('第二页', '4 列', L.p2) +
        row('第三页', '4 列', L.p3) +
        row('第四页', '4 列', L.p4) +
        row('底栏', '固定四枚', L.dock) +
      '</div>' +
      '<div class="dc-acts">' +
        '<button class="dc-btn ghost" type="button" data-dc-layout-reset>恢复默认排列</button>' +
      '</div>' +
      '<p class="dc-note">排列存在 yanio.decor.v1 的布局字段里，只改图标顺序与所在栏；图标图片、透明度、桌面小组件与聊天数据都不受影响。</p>';
  };

  PANES.plans = function () {
    const list = Array.isArray(D.presets) ? D.presets : [];
    const rows = list.map(function (p) {
      return '<div class="dc-row static">' +
        '<span class="dc-txt"><b>' + esc(p.name || '方案') + '</b><em>' + esc(presetTimeText(p.at)) + '</em></span>' +
        '<span class="dc-inline">' +
          '<button class="dc-btn mini" type="button" data-dc-preset-use="' + esc(p.id) + '">套用</button>' +
          '<button class="dc-btn mini ghost" type="button" data-dc-preset-del="' + esc(p.id) + '">删除</button>' +
        '</span>' +
      '</div>';
    }).join('');
    return '<div class="dc-kicker">保存方案</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-txt">当前装修存为方案<em>壁纸、卡片背景、透明度、图标、布局、自选小组件和配色一起保存，最多 8 个</em></span>' +
          '<button class="dc-btn mini" type="button" data-dc-preset-save>保存当前</button>' +
        '</div>' +
        (rows || '<div class="dc-row static"><span class="dc-txt">还没有保存的方案<em>先调好装修，再点上面的「保存当前」</em></span></div>') +
      '</div>' +
      '<div class="dc-kicker">恢复默认</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-txt">恢复默认装修<em>清除壁纸、背景图、自定义图标、布局、颜色和自选小组件；聊天 / 字卡 / 相册等数据不受影响</em></span>' +
          '<button class="dc-btn mini ghost" type="button" data-dc-reset>恢复默认</button>' +
        '</div>' +
      '</div>' +
      '<p class="dc-note">方案只存在本机装修数据里；套用方案不会删除当前数据，也不会动桌面聊天记录与相册。</p>';
  };

  PANES.style = function () {
    const curFid = D.font.id || '';
    const followGfx = D.graphic.followText !== false;
    const gfxActive = (followGfx ? !!D.text.widgetColor : !!D.graphic.color) ||
      (D.graphic.op !== '' && D.graphic.op != null);
    const perCardRows = CARD_ORDER.map(function (k) {
      return cardTextRow(CARD_INFO[k].name, 'text.cards.' + k, (D.text.cards && D.text.cards[k]) || '');
    }).join('') + (D.widgets || []).filter(Boolean).map(function (w) {
      const nm = w.title || ((typeof CW_TYPES !== 'undefined' && CW_TYPES[w.type]) || '自选小组件');
      return cardTextRow(nm, 'text.cw.' + w.id, (D.text.cw && D.text.cw[w.id]) || '', '自选小组件 · 不选＝跟随全局');
    }).join('');
    const fontRows = '<div class="dc-font-list">' +
      '<button type="button" class="dc-font-row' + (!curFid ? ' on' : '') + '" data-dc-font-use=""><span class="dc-font-name">系统默认<em>不加载自定义字体</em></span></button>' +
      (D.font.list || []).map(function (f) {
        return '<span class="dc-font-row' + (curFid === f.id ? ' on' : '') + '">' +
          '<button type="button" class="dc-font-name" data-dc-font-use="' + esc(f.id) + '">' + esc(f.name) + '<em>' + esc(fontSizeText(f.size)) + '</em></button>' +
          '<button type="button" class="dc-font-del" data-dc-font-del="' + esc(f.id) + '" aria-label="移除字体">×</button>' +
        '</span>';
      }).join('') +
    '</div>';
    return '<div class="dc-kicker">全局字体</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-txt">界面字体<em>' + esc(fontLabel(curFid)) + ' · 桌面 / 面板 / 聊天 / 手机界面统一使用</em></span>' +
          '<button class="dc-btn mini" type="button" data-dc-font-up>上传字体</button>' +
        '</div>' +
        '<div class="dc-font-box">' + fontRows + '</div>' +
      '</div>' +
      '<p class="dc-note">全局字体只作用于界面 UI（桌面 / 面板 / 聊天 / 手机），不会进入阅读器正文；阅读器仍使用系统默认或阅读里单独上传的字体。字体只存在本机。</p>' +
      '<div class="dc-kicker">桌面文字</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-txt">桌面文字（图标名 / 顶栏 / 状态 / 分页点）<em>深色壁纸建议换成纸白</em></span>' +
          '<span class="dc-inline">' +
            swatch('text.color', '#26241f', 'sw-text-ink', '深墨', D.text.color) +
            swatch('text.color', '#fbfaf6', 'sw-text-paper', '纸白', D.text.color) +
            colorInput('text.color', '自选文字颜色') +
            '<button class="dc-btn mini ghost" type="button" data-dc-set="text.color" data-dc-value="">默认</button>' +
          '</span>' +
        '</div>' +
      '</div>' +
      '<div class="dc-kicker">小组件文字</div>' +
      '<div class="dc-group">' +
        '<div class="dc-row static">' +
          '<span class="dc-txt">全部小组件文字<em>四页卡片与自选小组件的标题 / 数值 / 说明</em></span>' +
          '<span class="dc-inline">' +
            swatch('text.widgetColor', '#26241f', 'sw-text-ink', '深墨', D.text.widgetColor) +
            swatch('text.widgetColor', '#fbfaf6', 'sw-text-paper', '纸白', D.text.widgetColor) +
            colorInput('text.widgetColor', '自选小组件文字颜色') +
            '<button class="dc-btn mini ghost" type="button" data-dc-set="text.widgetColor" data-dc-value="">默认</button>' +
          '</span>' +
        '</div>' +
        '<details class="dc-fold" data-fold="perCard"><summary>按小组件单独设文字颜色<em>固定卡片 · 自选小组件</em></summary>' +
          '<div class="dc-fold-body">' + perCardRows + '</div>' +
        '</details>' +
      '</div>' +
      '<div class="dc-kicker">小组件图案</div>' +
      '<div class="dc-group">' +
        toggleRow('graphic.followText', '跟随小组件文字颜色', '默认打开；某张卡单独设了文字色，它的图案也跟着那张卡') +
        (followGfx
          ? ''
          : '<div class="dc-row static">' +
              '<span class="dc-txt">图案颜色<em>图标 / 曲线 / 进度条 / 水印 / 提示点</em></span>' +
              '<span class="dc-inline">' +
                swatch('graphic.color', '#26241f', 'sw-text-ink', '深墨', D.graphic.color) +
                swatch('graphic.color', '#fbfaf6', 'sw-text-paper', '纸白', D.graphic.color) +
                colorInput('graphic.color', '自选图案颜色') +
                '<button class="dc-btn mini ghost" type="button" data-dc-set="graphic.color" data-dc-value="">默认</button>' +
              '</span>' +
            '</div>') +
        (gfxActive
          ? slider('graphic.op', '图案浓度', 0, 100, '%', 100)
          : '<div class="dc-row static"><span class="dc-txt">图案浓度<em>' +
            (followGfx ? '选过小组件文字颜色后可用' : '选过图案颜色后可用') +
            '</em></span></div>') +
      '</div>' +
      '<p class="dc-note">小组件图案色作用在天气 / 音乐 / 收藏 / 信箱等线描图标、音乐进度、今日使用柱、心跳曲线、水印与提示点；向日葵插画保留原色。夜间模式下自定义文字色与图案色同样生效。</p>' +
      '<div class="dc-kicker">玻璃</div>' +
      '<div class="dc-group">' +
        '<div class="dc-swatches">' +
          swatch('glass.tint', '#ffffff', 'sw-white', '白', D.glass.tint) +
          swatch('glass.tint', '#f6f3ec', 'sw-cream', '米', D.glass.tint) +
          swatch('glass.tint', '#e9eef2', 'sw-mist', '雾蓝', D.glass.tint) +
          swatch('glass.tint', '#f5e7ea', 'sw-blush', '藕粉', D.glass.tint) +
          swatch('glass.tint', '#2d2c28', 'sw-ink', '墨', D.glass.tint) +
          colorInput('glass.tint', '自选玻璃颜色') +
          '<button class="dc-btn mini ghost" type="button" data-dc-set="glass.tint" data-dc-value="">默认</button>' +
        '</div>' +
        slider('glass.op', '不透明度', 0, 100, '%', 78) +
        slider('glass.blur', '模糊', 0, 30, ' px', 18) +
      '</div>' +
      '<p class="dc-note">玻璃颜色作用在留言卡、天气 / 纪念日卡和 Dock 上；文字颜色只改直接压在壁纸上的字。改坏了可以一键恢复。</p>' +
      '<div class="dc-danger"><button type="button" data-dc-reset>恢复默认装修</button></div>';
  };

  /* ---------------- 面板开关 ---------------- */
  let decorOn = false;
  let sheet = null;
  let bar = null;
  let mini = null;
  let tab = 'wall';
  let focusApp = '';
  let press = null;
  let suppressEl = null;
  let suppressUntil = 0;
  let pending = null;

  function syncWallPreview() {
    if (!sheet) return;
    const pv = sheet.querySelector('#dc-wall-prev');
    if (!pv) return;
    const src = D.wall.src ? mediaSrc(D.wall.src) : '';
    pv.style.backgroundImage = src ? 'url("' + src.replace(/"/g, '%22') + '")' : '';
  }

  function paintPane() {
    if (!sheet) return;
    const pane = sheet.querySelector('.dc-pane[data-pane="' + tab + '"]');
    if (!pane || !PANES[tab]) return;
    const body = sheet.querySelector('.dc-body');
    const top = body ? body.scrollTop : 0;
    const openFolds = {};
    pane.querySelectorAll('details.dc-fold[open]').forEach(function (d) { openFolds[d.dataset.fold || ''] = 1; });
    pane.innerHTML = PANES[tab]();
    pane.querySelectorAll('details.dc-fold').forEach(function (d) {
      if (openFolds[d.dataset.fold || '']) d.open = true;
    });
    hydratePreviews(pane);
    if (body) body.scrollTop = top;
    syncWallPreview();
  }

  function paintAllPanes() {
    if (!sheet) return;
    TABS.forEach(function (t) {
      const pane = sheet.querySelector('.dc-pane[data-pane="' + t[0] + '"]');
      if (pane && PANES[t[0]]) {
        pane.innerHTML = PANES[t[0]]();
        hydratePreviews(pane);
      }
    });
    syncWallPreview();
  }

  function setTab(next, focus) {
    if (!sheet) return;
    tab = next || 'wall';
    if (focus != null) focusApp = focus || '';
    sheet.querySelectorAll('[data-dc-tab]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.dcTab === tab);
    });
    sheet.querySelectorAll('.dc-pane').forEach(function (p) {
      p.classList.toggle('on', p.dataset.pane === tab);
    });
    const body = sheet.querySelector('.dc-body');
    if (body) body.scrollTop = 0;
    paintPane();
    if (tab === 'icons' && focusApp) {
      const item = sheet.querySelector('[data-dc-icon="' + focusApp + '"]');
      if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
    }
  }

  /* ---------------- 装修模式：顶部工具条 ---------------- */
  /* 参考 mochi：长按后桌面仍然可见，顶栏提示「点图标换图 · 点卡片设背景」；
     壁纸 / 组件 / 图标 / 风格再按需要展开底部细调面板。 */
  function buildBar() {
    if (bar && bar.parentNode) return bar;
    bar = document.createElement('div');
    bar.className = 'decor-bar';
    bar.innerHTML =
      '<span class="decor-bar-hint">装修模式 · 点图标换图 · 按住拖动排位置 · 点卡片设背景</span>' +
      '<button class="decor-bar-done" type="button" data-decor-done>完成</button>' +
      '<div class="decor-bar-tools">' +
        '<button type="button" data-decor-open="wall">壁纸</button>' +
        '<button type="button" data-decor-open="widgets">小组件</button>' +
        '<button type="button" data-decor-open="icons">图标</button>' +
        '<button type="button" data-decor-open="layout">布局</button>' +
        '<button type="button" data-decor-open="style">风格</button>' +
        '<button type="button" data-decor-restore-icons>恢复图标</button>' +
      '</div>';
    bar.addEventListener('click', function (e) {
      if (e.target.closest('[data-decor-done]')) { exitDecor(); return; }
      const open = e.target.closest('[data-decor-open]');
      if (open) { openSheet(open.dataset.decorOpen, ''); return; }
      if (e.target.closest('[data-decor-restore-icons]')) restoreAllIcons();
    });
    home.appendChild(bar);
    return bar;
  }
  function removeBar() {
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    bar = null;
  }

  function enterDecor() {
    if (decorOn) return;
    decorOn = true;
    cwTargetPage = Math.max(1, Math.min(4, (Number(currentPage) || 0) + 1));
    closeCwLightbox();
    home.classList.add('decor-on');
    buildBar();
  }

  function exitDecor() {
    if (!decorOn) return;
    closeMini();
    removeSheet();
    removeBar();
    decorOn = false;
    home.classList.remove('decor-on');
    press = null;
    suppressEl = null;
    pending = null;
    writeNow();
  }

  /* ---------------- 底部细调面板 ---------------- */
  function openSheet(nextTab, focus) {
    enterDecor();
    tab = nextTab || 'wall';
    focusApp = focus || '';
    if (sheet) { setTab(tab, focusApp); return; }
    const el = document.createElement('div');
    el.className = 'dc-layer';
    el.innerHTML =
      '<div class="dc-mask" data-dc-close></div>' +
      '<div class="dc-panel" role="dialog" aria-modal="true" aria-label="桌面装修">' +
        '<span class="dc-grab" aria-hidden="true"></span>' +
        '<div class="dc-head">' +
          '<div class="dc-title"><b>装修</b><em>改完即时生效 · 收起后还能继续点图标 / 卡片</em></div>' +
          '<button class="dc-done" type="button" data-dc-close>收起</button>' +
        '</div>' +
        '<div class="dc-tabs">' + TABS.map(function (t) {
          return '<button class="dc-tab" type="button" data-dc-tab="' + t[0] + '">' + t[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="dc-body">' + TABS.map(function (t) {
          return '<div class="dc-pane" data-pane="' + t[0] + '"></div>';
        }).join('') + '</div>' +
      '</div>';
    home.appendChild(el);
    sheet = el;
    bindSheet(el);
    paintAllPanes();
    setTab(tab, focusApp);
    /* 后台 / 失焦标签页会把 CSS 动画节流在初始帧，干脆不播，直接呈现终态 */
    try { if (document.hasFocus()) el.classList.add('dc-in'); } catch (e) {}
  }

  function removeSheet() {
    if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet);
    sheet = null;
  }

  function closeSheet() {
    if (!sheet) return;
    removeSheet();
    press = null;
    pending = null;
    writeNow();
  }

  /* ---------------- 点图标 / 点卡片的小菜单 ---------------- */
  function closeMini() {
    if (!mini) return;
    if (mini.parentNode) mini.parentNode.removeChild(mini);
    mini = null;
  }
  function openMini(html, after) {
    closeMini();
    const el = document.createElement('div');
    el.className = 'dc-mini-layer';
    el.innerHTML = '<div class="dc-mini-mask" data-dc-mini-close></div>' + html;
    home.appendChild(el);
    mini = el;
    hydratePreviews(el);
    if (typeof after === 'function') { try { after(el); } catch (e) {} }
    el.addEventListener('input', onRangeInput);
    el.addEventListener('click', function (e) {
      if (onStepClick(e)) return;
      if (e.target.closest('[data-dc-mini-close]')) { closeMini(); return; }
      const up = e.target.closest('[data-dc-mini-up]');
      if (up) { const key = up.dataset.dcMiniUp; closeMini(); askFile('icon', key); return; }
      const clr = e.target.closest('[data-dc-mini-clear]');
      if (clr) { restoreIcon(clr.dataset.dcMiniClear); return; }
      const cup = e.target.closest('[data-dc-mini-card-up]');
      if (cup) { const key = cup.dataset.dcMiniCardUp; closeMini(); askFile('card', key); return; }
      const cclr = e.target.closest('[data-dc-mini-card-clear]');
      if (cclr) { clearCard(cclr.dataset.dcMiniCardClear); return; }
      const colorBtn = e.target.closest('[data-dc-colorbtn]');
      if (colorBtn) { openColorSheet(colorBtn.dataset.dcColorbtn); return; }
      const setBtn = e.target.closest('[data-dc-set]');
      if (setBtn) {
        const path = setBtn.dataset.dcSet;
        const val = setBtn.dataset.dcValue || '';
        setPath(path, val);
        save();
        applyAll();
        hydratePreviews(home);
        const grp = setBtn.closest('.dc-inline');
        if (grp) {
          grp.querySelectorAll('.dc-sw[data-dc-set]').forEach(function (b) {
            b.classList.toggle('on', !!val && b.dataset.dcValue === val);
          });
          const pk = grp.querySelector('.dc-pick');
          if (pk) pk.classList.toggle('on', !!val);
        }
        const colorWrap = setBtn.closest('.dc-mini-color');
        if (colorWrap) {
          const em = colorWrap.querySelector('.dc-slider-k em');
          if (em) em.textContent = val ? '已单独设置' : '跟随全局';
        }
        if (sheet) paintPane();
        return;
      }
      const tg = e.target.closest('[data-dc-toggle]');
      if (tg) {
        const path = tg.dataset.dcToggle;
        setPath(path, !getPath(path));
        save();
        applyAll();
        hydratePreviews(home);
        if (sheet) paintPane();
        return;
      }
    });
    return el;
  }
  function appName(key) {
    const list = appList();
    for (let i = 0; i < list.length; i++) if (list[i].key === key) return list[i].name;
    return key;
  }
  function openIconMenu(key) {
    if (!key) return;
    const custom = !!D.icons[key];
    openMini(
      '<div class="dc-mini" role="dialog" aria-modal="true" aria-label="更换图标">' +
        '<div class="dc-mini-head"><b>' + esc(appName(key)) + '</b><em>桌面图标</em></div>' +
        '<button class="dc-mini-btn" type="button" data-dc-mini-up="' + key + '">' +
          (custom ? '换一张图标' : '上传图标图片') + '</button>' +
        (custom
          ? '<div class="dc-slider-group">' +
              slider('icon.ops.' + key, '图片不透明度', 0, 100, '%', 100) +
            '</div>'
          : '') +
        (custom ? '<button class="dc-mini-btn ghost" type="button" data-dc-mini-clear="' + key + '">恢复默认图标</button>' : '') +
        '<button class="dc-mini-btn cancel" type="button" data-dc-mini-close>取消</button>' +
      '</div>'
    );
  }
  function openCardMenu(key) {
    const info = CARD_INFO[key];
    if (!info) return;
    const custom = !!D.card[key];
    openMini(
      '<div class="dc-mini dc-card-menu" role="dialog" aria-modal="true" aria-label="' + esc(info.name) + '背景与透明度">' +
        '<div class="dc-mini-head"><b>' + esc(info.name) + '</b><em>背景与透明度</em></div>' +
        '<div class="dc-pv-slot' + (key === 'post' ? ' post' : '') + '" data-dc-pv="' + key + '" aria-hidden="true"></div>' +
        '<div class="dc-mini-actrow">' +
          '<button class="dc-mini-btn" type="button" data-dc-mini-card-up="' + key + '">' + (custom ? '更换背景图' : '上传背景图') + '</button>' +
          (custom ? '<button class="dc-mini-btn ghost" type="button" data-dc-mini-card-clear="' + key + '">清除背景</button>' : '') +
        '</div>' +
        '<div class="dc-mini-color">' +
          '<span class="dc-slider-k">文字颜色<em>' + (D.text.cards[key] ? '已单独设置' : '跟随全局') + '</em></span>' +
          '<span class="dc-inline">' +
            swatch('text.cards.' + key, '#26241f', 'sw-text-ink', '深墨', D.text.cards[key] || '') +
            swatch('text.cards.' + key, '#fbfaf6', 'sw-text-paper', '纸白', D.text.cards[key] || '') +
            colorInput('text.cards.' + key, '自选文字颜色') +
            '<button class="dc-btn mini ghost" type="button" data-dc-set="text.cards.' + key + '" data-dc-value="">默认</button>' +
          '</span>' +
        '</div>' +
        '<div class="dc-slider-group">' +
          slider('card.ops.' + key, '卡片不透明度', 0, 100, '%', 100) +
          (key === 'post' ? slider('card.postOp', '背景图不透明度', 0, 100, '%', 100) : '') +
          slider('card.scrim', '白色蒙版（越大图越淡）', 0, 90, '%', 44) +
        '</div>' +
        '<button class="dc-mini-btn cancel" type="button" data-dc-mini-close>关闭</button>' +
      '</div>'
    );
  }
  function restoreIcon(key) {
    const old = D.icons[key];
    if (!old) { closeMini(); return; }
    delete D.icons[key];
    if (D.icon.ops) delete D.icon.ops[key];
    save();
    dropMedia(old);
    applyAll();
    if (sheet) paintPane();
    closeMini();
    H.toast('图标已恢复默认');
  }
  function clearCard(key) {
    const old = D.card[key];
    if (!old) { closeMini(); return; }
    D.card[key] = '';
    save();
    dropMedia(old);
    applyAll();
    if (sheet) paintPane();
    closeMini();
    H.toast('已清除卡片背景');
  }
  function restoreAllIcons() {
    const keys = Object.keys(D.icons);
    if (!keys.length) { H.toast('还没有自定义图标'); return; }
    H.confirm('恢复默认图标', '把所有桌面图标恢复成默认？上传的图标图会从本机媒体库里删掉。', '恢复').then(function (ok) {
      if (!ok) return;
      const refs = keys.map(function (k) { return D.icons[k]; });
      D.icons = {};
      D.icon.ops = {};
      save();
      refs.forEach(dropMedia);
      applyAll();
      if (sheet) paintPane();
      H.toast('图标已全部恢复默认');
    });
  }

  /* ---------------- 文件选择：壁纸 / 卡片背景 / 图标共用一个 input ---------------- */
  let fileInput = null;
  function ensureFileInput() {
    if (fileInput && fileInput.parentNode) return fileInput;
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'x-file-off';
    fileInput.setAttribute('tabindex', '-1');
    fileInput.setAttribute('aria-hidden', 'true');
    fileInput.addEventListener('change', function () {
      const f = (fileInput.files || [])[0];
      fileInput.value = '';
      handleFile(f);
    });
    home.appendChild(fileInput);
    return fileInput;
  }
  function askFile(kind, key) {
    pending = { kind: kind, key: key || '' };
    const input = ensureFileInput();
    input.value = '';
    input.click();
  }

  async function handleFile(file) {
    const job = pending;
    pending = null;
    if (!job || !file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || '')) { H.toast('请选择一张图片'); return; }
    if (file.size > 14 * 1024 * 1024) { H.toast('图片太大，换一张 14MB 以内的'); return; }
    try {
      if (job.kind === 'wall') {
        H.toast('正在处理壁纸…');
        const data = await Y.util.compressImage(file, 1600, .82);
        if (!(await canDecode(data))) { H.toast('这张图读不出来'); return; }
        const ref = await mediaPut('decor-wall-' + Date.now(), data);
        if (!ref) { H.toast('这张图读不出来'); return; }
        const old = D.wall.src;
        D.wall.src = ref;
        D.wall.preset = '';
        D.wall.scale = 100;
        D.wall.y = 50;
        save();
        if (old && old !== ref) dropMedia(old);
        applyAll();
        paintPane();
        H.toast('壁纸已更换');
        return;
      }
      if (job.kind === 'card') {
        H.toast('正在处理图片…');
        const data = await Y.util.compressImage(file, 1100, .8);
        if (!(await canDecode(data))) { H.toast('这张图读不出来'); return; }
        const ref = await mediaPut('decor-card-' + job.key + '-' + Date.now(), data);
        if (!ref) { H.toast('这张图读不出来'); return; }
        const old = D.card[job.key];
        D.card[job.key] = ref;
        save();
        if (old && old !== ref) dropMedia(old);
        applyAll();
        paintPane();
        H.toast('卡片背景已更新');
        return;
      }
      if (job.kind === 'cwphoto') {
        const cur = cwFind(job.key);
        if (!cur) return;
        H.toast('正在处理图片…');
        const data = await Y.util.compressImage(file, 1200, .82);
        if (!(await canDecode(data))) { H.toast('这张图读不出来'); return; }
        const ref = await mediaPut('decor-cw-' + job.key + '-' + Date.now(), data);
        if (!ref) { H.toast('这张图读不出来'); return; }
        const old = cur.src;
        cur.src = ref;
        save();
        if (old && old !== ref) dropMedia(old);
        renderCustomWidgets();
        if (sheet) paintPane();
        if (decorOn) openWidgetEditor(cur.id);
        H.toast('图片小组件已更新');
        return;
      }
      if (job.kind === 'cwbg') {
        const cur = cwFind(job.key);
        if (!cur) return;
        H.toast('正在处理图片…');
        const data = await Y.util.compressImage(file, 1100, .8);
        if (!(await canDecode(data))) { H.toast('这张图读不出来'); return; }
        const ref = await mediaPut('decor-cwb-' + job.key + '-' + Date.now(), data);
        if (!ref) { H.toast('这张图读不出来'); return; }
        const old = cur.bg;
        cur.bg = ref;
        save();
        if (old && old !== ref) dropMedia(old);
        renderCustomWidgets();
        if (sheet) paintPane();
        if (decorOn) openWidgetEditor(cur.id);
        H.toast('小组件背景已更新');
        return;
      }
      if (job.kind === 'icon') {
        H.toast('正在处理图标…');
        const data = await squareDataUrl(file, 256, .9);
        if (!(await canDecode(data))) { H.toast('这张图读不出来'); return; }
        const ref = await mediaPut('decor-icon-' + job.key + '-' + Date.now(), data);
        if (!ref) { H.toast('这张图读不出来'); return; }
        const old = D.icons[job.key];
        D.icons[job.key] = ref;
        save();
        if (old && old !== ref) dropMedia(old);
        applyAll();
        paintPane();
        H.toast('图标已更换，再点图标可调图片透明度');
      }
    } catch (e) {
      H.toast('这张图读不出来');
    }
  }

  /* ---------------- 全局字体：上传 / 选择 / 移除 ---------------- */
  let fontInput = null;
  function ensureFontInput() {
    if (fontInput && fontInput.parentNode) return fontInput;
    fontInput = document.createElement('input');
    fontInput.type = 'file';
    fontInput.accept = '.ttf,.otf,.woff,.woff2,.ttc,font/ttf,font/otf,font/woff,font/woff2,font/collection';
    fontInput.className = 'x-file-off';
    fontInput.setAttribute('tabindex', '-1');
    fontInput.setAttribute('aria-hidden', 'true');
    fontInput.addEventListener('change', function () {
      const f = (fontInput.files || [])[0];
      fontInput.value = '';
      if (f) handleFontFile(f);
    });
    home.appendChild(fontInput);
    return fontInput;
  }
  function refreshGlobalFont() {
    try {
      if (window.YanioGlobalFont && typeof window.YanioGlobalFont.refresh === 'function') window.YanioGlobalFont.refresh();
    } catch (e) {}
  }
  async function handleFontFile(file) {
    const name = String(file && file.name || '');
    const m = /\.([a-z0-9]+)$/i.exec(name);
    const ext = m ? m[1].toLowerCase() : '';
    if (['ttf', 'otf', 'woff', 'woff2', 'ttc'].indexOf(ext) < 0) {
      H.toast('请上传 TTF / OTF / WOFF / WOFF2 / TTC 字体');
      return;
    }
    if (file.size > 30 * 1024 * 1024) { H.toast('字体太大，最多 30MB'); return; }
    if (!window.YanioGlobalFont || typeof FontFace === 'undefined') {
      H.toast('当前浏览器不支持自定义全局字体');
      return;
    }
    H.toast('正在读取字体…');
    try {
      const buf = await window.YanioGlobalFont.readFontFile(file, 30 * 1024 * 1024);
      const id = 'gf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let test = null;
      try { test = new FontFace('YanioGlobalCheck_' + id, buf); } catch (e) { throw new Error('bad font'); }
      await test.load();
      const ok = await window.YanioGlobalFont.putFont(id, buf);
      if (!ok) throw new Error('store failed');
      let baseName = name.replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim().slice(0, 26) || '自定义字体';
      let label = baseName;
      let seq = 2;
      while ((D.font.list || []).some(function (f) { return f.name === label; })) {
        label = baseName + ' (' + (seq++) + ')';
      }
      D.font.list.push({
        id: id,
        name: label,
        size: Math.max(0, Number(file.size) || 0),
        addedAt: Date.now()
      });
      D.font.id = id;
      writeNow();
      refreshGlobalFont();
      if (sheet) paintPane();
      H.toast('已上传并应用全局字体，仅作用于界面');
    } catch (e) {
      H.toast(e && e.message ? e.message : '字体文件读不出来，换一个 TTF / OTF / WOFF 再试', 3000);
    }
  }
  function useGlobalFont(id) {
    const fid = String(id || '');
    if (fid && !(D.font.list || []).some(function (f) { return f.id === fid; })) return;
    D.font.id = fid;
    writeNow();
    refreshGlobalFont();
    if (sheet) paintPane();
    H.toast(fid ? ('已应用全局字体 · ' + fontLabel(fid)) : '已恢复系统默认字体');
  }
  function removeGlobalFont(id) {
    const fid = String(id || '');
    if (!fid) return;
    const wasActive = D.font.id === fid;
    D.font.list = (D.font.list || []).filter(function (f) { return f.id !== fid; });
    if (wasActive) D.font.id = '';
    writeNow();
    if (window.YanioGlobalFont) {
      try { window.YanioGlobalFont.removeFont(fid); } catch (e) {}
      if (wasActive) refreshGlobalFont();
    }
    if (sheet) paintPane();
    H.toast('已移除全局字体');
  }

  function bindSheet(el) {
    el.addEventListener('click', function (e) {
      if (onStepClick(e)) return;
      if (e.target.closest('[data-dc-close]')) { closeSheet(); return; }
      const tabBtn = e.target.closest('[data-dc-tab]');
      if (tabBtn) { setTab(tabBtn.dataset.dcTab, ''); return; }

      const cwTarget = e.target.closest('[data-cw-target]');
      if (cwTarget) {
        cwTargetPage = Math.max(1, Math.min(4, Number(cwTarget.dataset.cwTarget) || 1));
        paintPane();
        return;
      }
      const cwAdd = e.target.closest('[data-cw-add]');
      if (cwAdd) { addCustomWidget(cwAdd.dataset.cwAdd); return; }
      const cwEdit = e.target.closest('[data-cw-edit]');
      if (cwEdit) { openWidgetEditor(cwEdit.dataset.cwEdit); return; }
      const cwDel = e.target.closest('[data-cw-del]');
      if (cwDel) { removeCustomWidget(cwDel.dataset.cwDel); return; }

      const preset = e.target.closest('[data-dc-preset]');
      if (preset) { setPreset(preset.dataset.dcPreset); return; }

      if (e.target.closest('[data-dc-font-up]')) {
        const inp = ensureFontInput();
        inp.value = '';
        inp.click();
        return;
      }
      const fontUse = e.target.closest('[data-dc-font-use]');
      if (fontUse) { useGlobalFont(fontUse.dataset.dcFontUse || ''); return; }
      const fontDel = e.target.closest('[data-dc-font-del]');
      if (fontDel) { removeGlobalFont(fontDel.dataset.dcFontDel || ''); return; }

      if (e.target.closest('[data-dc-wall-up]')) { askFile('wall'); return; }
      if (e.target.closest('[data-dc-wall-reset]')) {
        const old = D.wall.src;
        D.wall.src = '';
        D.wall.preset = '';
        save();
        if (old) dropMedia(old);
        applyAll();
        paintPane();
        H.toast('已恢复默认壁纸');
        return;
      }
      const pick = e.target.closest('[data-dc-pick]');
      if (pick) { useAlbumPhoto(pick.dataset.dcPick); return; }

      const photo = e.target.closest('[data-dc-photo]');
      if (photo) {
        if (H.widgets && H.widgets.openWallSheet) H.widgets.openWallSheet(photo.dataset.dcPhoto);
        return;
      }
      const cardUp = e.target.closest('[data-dc-card-up]');
      if (cardUp) { askFile('card', cardUp.dataset.dcCardUp); return; }
      const cardClear = e.target.closest('[data-dc-card-clear]');
      if (cardClear) { clearCard(cardClear.dataset.dcCardClear); return; }

      const iconClear = e.target.closest('[data-dc-icon-clear]');
      if (iconClear) { restoreIcon(iconClear.dataset.dcIconClear); return; }
      const iconItem = e.target.closest('[data-dc-icon]');
      if (iconItem) {
        focusApp = iconItem.dataset.dcIcon;
        askFile('icon', focusApp);
        return;
      }

      const colorBtn = e.target.closest('[data-dc-colorbtn]');
      if (colorBtn) {
        openColorSheet(colorBtn.dataset.dcColorbtn);
        return;
      }

      const sw = e.target.closest('[data-dc-set]');
      if (sw) {
        setPath(sw.dataset.dcSet, sw.dataset.dcValue || '');
        save();
        applyAll();
        paintPane();
        return;
      }

      const tg = e.target.closest('[data-dc-toggle]');
      if (tg) {
        const path = tg.dataset.dcToggle;
        setPath(path, !getPath(path));
        save();
        applyAll();
        paintPane();
        return;
      }

      if (e.target.closest('[data-dc-icons-reset]')) {
        restoreAllIcons();
        return;
      }

      if (e.target.closest('[data-dc-layout-reset]')) {
        H.confirm('恢复默认排列', '所有图标回到最初所在的页和位置？\n\n底栏会恢复为通话 / 短信 / 浏览器 / 音乐，图标图片和装修颜色不受影响。', '恢复').then(function (ok) {
          if (!ok) return;
          D.layout = defaultLayout();
          save();
          applyLayout(true);
          paintPane();
          H.toast('已恢复默认排列');
        });
        return;
      }

      if (e.target.closest('[data-dc-preset-save]')) { savePreset(); return; }
      const presetUse = e.target.closest('[data-dc-preset-use]');
      if (presetUse) { usePreset(presetUse.dataset.dcPresetUse || ''); return; }
      const presetDel = e.target.closest('[data-dc-preset-del]');
      if (presetDel) { delPreset(presetDel.dataset.dcPresetDel || ''); return; }

      if (e.target.closest('[data-dc-reset]')) {
        resetDecor(false);
      }
    });

    el.addEventListener('input', onRangeInput);
  }

  /* 滑杆与 − / ＋ 步进按钮共用：无论面板还是点卡片的小菜单都用这一套 */
  function fillRange(range) {
    if (!range) return;
    const min = Number(range.min) || 0;
    const max = Number(range.max) || 100;
    const cur = Number(range.value) || 0;
    const pct = max > min ? ((cur - min) / (max - min)) * 100 : 0;
    range.style.setProperty('--dc-p', pct.toFixed(1) + '%');
  }
  function onRangeInput(e) {
    const range = e.target && e.target.closest ? e.target.closest('[data-dc-range]') : null;
    if (!range) return;
    setPath(range.dataset.dcRange, Number(range.value));
    const wrap = range.closest('.dc-slider');
    const em = wrap ? wrap.querySelector('em') : null;
    if (em) em.textContent = range.value + (range.dataset.dcUnit || '');
    fillRange(range);
    applyAll();
    save();
  }
  function onStepClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('[data-dc-step]') : null;
    if (!btn) return false;
    const wrap = btn.closest('.dc-slider');
    const range = wrap ? wrap.querySelector('[data-dc-range]') : null;
    if (!range) return true;
    const min = Number(range.min);
    const max = Number(range.max);
    const next = Math.max(min, Math.min(max, Number(range.value) + Number(btn.dataset.dcDelta || 0)));
    if (next !== Number(range.value)) {
      range.value = String(next);
      onRangeInput({ target: range });
    }
    return true;
  }

  /* ---------------- 滑杆拖动（鼠标 / 触屏 / 旧 iOS 统一） ----------------
     原生 range 设为 pointer-events:none，改由 .dc-slider-ctl 统一接手势：
     - 鼠标：按下即跳到点击位置，按住直接拖；
     - 触屏：先判定「明显横向拖动」才接管调值，纵向滑动完全不拦截，交给面板滚动；
     - 没有 PointerEvent 的旧 iOS / 旧浏览器走 touch 事件回退，避免滑杆完全拖不动；
     - 轻点滑轨也可直接落点，拖出滑轨后仍继续跟手。 */
  let rangeDrag = null;
  function setRangeFromX(range, clientX) {
    if (!range) return;
    const rc = range.getBoundingClientRect();
    if (!rc || rc.width <= 0) return;
    const min = Number(range.min) || 0;
    const max = Number(range.max) || 100;
    const ratio = Math.max(0, Math.min(1, (clientX - rc.left) / rc.width));
    const next = Math.round(min + ratio * (max - min));
    if (String(next) === String(range.value)) return;
    range.value = String(next);
    onRangeInput({ target: range });
  }
  function rangeHit(target) {
    const ctl = target && target.closest ? target.closest('.dc-slider-ctl') : null;
    if (!ctl) return null;
    if (target.closest && target.closest('.dc-step')) return null;
    const range = ctl.querySelector('input[type=range]');
    return range ? { ctl: ctl, range: range } : null;
  }
  function beginRangeDrag(ctl, range, id, x, y, isTouch) {
    rangeDrag = { range: range, ctl: ctl, id: id, x: x, y: y, active: !isTouch };
    if (!isTouch) {
      try { if (ctl.setPointerCapture && id != null) ctl.setPointerCapture(id); } catch (err) {}
      setRangeFromX(range, x);
    }
  }
  function moveRangeDrag(x, y) {
    const s = rangeDrag;
    if (!s) return false;
    if (!s.active) {
      const dx = x - s.x, dy = y - s.y;
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 6) { rangeDrag = null; return false; }
      if (Math.abs(dx) > 6 && Math.abs(dx) >= Math.abs(dy)) {
        s.active = true;
        try { if (s.ctl.setPointerCapture && s.id != null) s.ctl.setPointerCapture(s.id); } catch (err) {}
        setRangeFromX(s.range, x);
        return true;
      }
      return false;
    }
    setRangeFromX(s.range, x);
    return true;
  }
  function endRangeDrag(x, y, cancelled) {
    const s = rangeDrag;
    rangeDrag = null;
    if (!s || cancelled || s.active) return;
    /* 轻点滑轨直接落点（滑动超过阈值时 active 已经接管） */
    if (x != null && Math.abs(x - s.x) <= 6 && Math.abs(y - s.y) <= 6) setRangeFromX(s.range, x);
  }
  if (window.PointerEvent) {
    document.addEventListener('pointerdown', function (e) {
      if (e.isPrimary === false) return;
      if (e.pointerType === 'mouse' && e.button) return;
      const hit = rangeHit(e.target);
      if (!hit) return;
      beginRangeDrag(hit.ctl, hit.range, e.pointerId, e.clientX, e.clientY, e.pointerType !== 'mouse');
    }, { passive: true });
    document.addEventListener('pointermove', function (e) {
      if (!rangeDrag || e.pointerId !== rangeDrag.id) return;
      moveRangeDrag(e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener('pointerup', function (e) {
      if (!rangeDrag || e.pointerId !== rangeDrag.id) return;
      endRangeDrag(e.clientX, e.clientY, false);
    }, { passive: true });
    document.addEventListener('pointercancel', function (e) {
      if (!rangeDrag || e.pointerId !== rangeDrag.id) return;
      endRangeDrag(null, null, true);
    }, { passive: true });
  } else {
    document.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length > 1) { rangeDrag = null; return; }
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const hit = rangeHit(e.target);
      if (!hit) return;
      beginRangeDrag(hit.ctl, hit.range, t.identifier, t.clientX, t.clientY, true);
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!rangeDrag) return;
      const t = e.touches && e.touches[0];
      if (!t || (rangeDrag.id != null && t.identifier !== rangeDrag.id)) return;
      if (moveRangeDrag(t.clientX, t.clientY) && e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }, { passive: false });
    document.addEventListener('touchend', function (e) {
      if (!rangeDrag) return;
      const t = e.changedTouches && e.changedTouches[0];
      if (t && rangeDrag.id != null && t.identifier !== rangeDrag.id) return;
      endRangeDrag(t ? t.clientX : null, t ? t.clientY : null, false);
    }, { passive: true });
    document.addEventListener('touchcancel', function () { endRangeDrag(null, null, true); }, { passive: true });
  }

  function setPreset(id) {
    if (!PRESET_NAME[id]) return;
    const old = D.wall.src;
    D.wall.src = '';
    D.wall.preset = id;
    if (id === 'night' && !D.text.color) D.text.color = '#f4f1ea';
    save();
    if (old) dropMedia(old);
    applyAll();
    paintPane();
    H.toast('壁纸 · ' + PRESET_NAME[id] + (id === 'night' ? '（文字已转纸白）' : ''));
  }

  async function useAlbumPhoto(id) {
    const photo = (H.S.photos || []).filter(function (p) { return p && p.id === id; })[0];
    if (!photo) return;
    const old = D.wall.src;
    let ref = photo.src;
    /* 复制一份到装修自己的名字下，删相册照片不会把壁纸抽空 */
    const M = media();
    let raw = M && M.raw ? (M.raw(photo.src) || '') : '';
    if (!raw && M && M.getRaw && M.isRef && M.isRef(photo.src)) {
      try { raw = await M.getRaw(M.nameFrom(photo.src)) || ''; } catch (e) { raw = ''; }
    }
    if (raw) {
      try { ref = await M.put('decor-wall-' + Date.now(), raw) || photo.src; } catch (e) { ref = photo.src; }
    }
    D.wall.src = ref;
    D.wall.preset = '';
    save();
    if (old && old !== ref) dropMedia(old);
    applyAll();
    paintPane();
    H.toast('壁纸已换成相册照片');
  }

  /* ---------------- 装修方案：保存 / 套用 / 删除 ---------------- */
  function presetSnapshot() {
    let data = null;
    try {
      data = JSON.parse(JSON.stringify({
        wall: D.wall, glass: D.glass, icon: D.icon, text: D.text, graphic: D.graphic, card: D.card, dock: D.dock,
        icons: D.icons, layout: D.layout, widgets: D.widgets, fontId: D.font.id || ''
      }));
    } catch (e) { data = null; }
    return data || {};
  }
  function presetTimeText(ts) {
    const d = new Date(Number(ts) || Date.now());
    const p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function savePreset() {
    if (!Array.isArray(D.presets)) D.presets = [];
    const names = {};
    D.presets.forEach(function (p) { if (p && p.name) names[p.name] = 1; });
    let n = 1;
    while (names['方案 ' + n]) n++;
    const item = {
      id: 'pr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: '方案 ' + n,
      at: Date.now(),
      data: presetSnapshot()
    };
    D.presets.unshift(item);
    while (D.presets.length > 8) {
      const oldP = D.presets.pop();
      if (oldP && oldP.data) {
        const set = {};
        collectDecorRefs(oldP.data, set);
        try { delete oldP.data; } catch (e) {}
        Object.keys(set).forEach(dropMedia);
      }
    }
    save();
    if (sheet) paintPane();
    H.toast('已保存 ' + item.name);
  }
  function usePreset(id) {
    const item = (D.presets || []).filter(function (p) { return p && p.id === id; })[0];
    if (!item || !item.data) { H.toast('这个方案不存在了'); return; }
    let data = {};
    try { data = JSON.parse(JSON.stringify(item.data)); } catch (e) { data = {}; }
    const keepPresets = D.presets;
    const keepFont = D.font && Array.isArray(D.font.list) ? D.font.list : [];
    let snap = null;
    try {
      snap = normalize({ wall: data.wall, glass: data.glass, icon: data.icon, text: data.text, graphic: data.graphic, card: data.card, dock: data.dock, icons: data.icons, layoutRev: 6, layout: data.layout, widgets: data.widgets });
    } catch (e) { snap = null; }
    if (!snap) { H.toast('这个方案读不出来'); return; }
    D.wall = snap.wall;
    D.glass = snap.glass;
    D.icon = snap.icon;
    D.text = snap.text;
    D.graphic = snap.graphic;
    D.card = snap.card;
    D.dock = snap.dock;
    D.icons = snap.icons;
    D.layout = snap.layout;
    D.layoutRev = 6;
    D.widgets = snap.widgets;
    D.font = {
      id: (data.fontId && keepFont.some(function (f) { return f && f.id === data.fontId; })) ? data.fontId : ((D.font && D.font.id) || ''),
      list: keepFont
    };
    D.presets = keepPresets;
    save();
    refreshGlobalFont();
    applyAll();
    applyLayout(true);
    renderCustomWidgets();
    closeMini();
    if (sheet) paintAllPanes();
    H.toast('已套用 ' + item.name);
  }
  function delPreset(id) {
    if (!Array.isArray(D.presets)) return;
    const i = D.presets.findIndex(function (p) { return p && p.id === id; });
    if (i < 0) return;
    const removed = D.presets.splice(i, 1)[0];
    save();
    if (removed && removed.data) {
      const set = {};
      collectDecorRefs(removed.data, set);
      Object.keys(set).forEach(dropMedia);
    }
    if (sheet) paintPane();
    H.toast('已删除方案');
  }

  /* 重置：装饰图片一起回收；桌面数据（字卡 / 相册 / 短信）不动 */
  function resetDecor(quiet) {
    const run = function () {
      const refs = [];
      const set = {};
      collectDecorRefs(D, set);
      Object.keys(set).forEach(function (r) { refs.push(r); });
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      if (window.YanioGlobalFont) { try { window.YanioGlobalFont.clearAll(); } catch (e) {} }
      try { localStorage.removeItem(HOME_KEY); } catch (e) {}
      D = normalize(null);
      /* 方案也一起清掉；重置后再回收旧图，否则 dropMedia 会被旧方案里的引用拦住 */
      refs.forEach(dropMedia);
      refreshGlobalFont();
      applyAll();
      applyLayout(true);
      renderCustomWidgets();
      closeMini();
      if (sheet) { paintAllPanes(); setTab('wall', ''); }
      if (quiet !== true) H.toast('已恢复默认装修');
    };
    if (quiet !== true) {
      H.confirm('恢复默认装修', '壁纸、小组件背景、自选小组件、自定义图标和颜色都会回到初始。\n\n桌面数据与聊天记录不受影响。', '恢复').then(function (ok) {
        if (ok) run();
      });
      return;
    }
    run();
  }

  /* ---------------- 布局拖拽：排序 / 跨页 / 进出底栏 ---------------- */
  let layoutDrag = null;
  let layoutClickBlockUntil = 0;
  let currentPage = 0;

  window.addEventListener('yanio:home-page', function (e) {
    currentPage = Number(e && e.detail && e.detail.page) || 0;
  });

  function locateLayoutKey(L, key) {
    if (!L) return null;
    for (let i = 0; i < 4; i++) {
      const c = 'p' + (i + 1);
      const arr = Array.isArray(L[c]) ? L[c] : null;
      if (!arr) continue;
      const idx = arr.indexOf(key);
      if (idx >= 0) return { kind: 'page', container: c, idx: idx };
    }
    const dock = Array.isArray(L.dock) ? L.dock : [];
    const di = dock.indexOf(key);
    if (di >= 0) return { kind: 'dock', container: 'dock', idx: di };
    return null;
  }
  function appContainerOf(el) {
    if (!el) return '';
    if (el.closest('#dock')) return 'dock';
    if (el.closest('.p1-apps')) return 'p1';
    if (el.closest('.p2-apps')) return 'p2';
    if (el.closest('.p3-apps')) return 'p3';
    if (el.closest('.p4-apps')) return 'p4';
    return '';
  }
  function nearestLayoutApp(containerEl, x, y, skipKey) {
    if (!containerEl) return null;
    let best = null, bd = 1e9;
    containerEl.querySelectorAll('[data-app]').forEach(function (b) {
      if (b.dataset.app === skipKey) return;
      const r = b.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = b; }
    });
    return (best && bd <= 130 * 130) ? best : null;
  }
  /* 根据指针位置算投放目标：某个图标前 / 后，或宫格空白追加，或分页圆点 */
  function computeLayoutTarget(x, y, dragKey) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const dot = el.closest && el.closest('.home-dots [data-home-page]');
    if (dot) return { container: 'dot', page: Number(dot.dataset.homePage) || 0 };
    const appEl = el.closest && el.closest('[data-app]');
    if (appEl && !appEl.closest('.panel,.dc-layer,.dc-mini-layer')) {
      const c = appContainerOf(appEl);
      if (c) {
        if (appEl.dataset.app === dragKey) return null;
        const r = appEl.getBoundingClientRect();
        return {
          container: c,
          key: appEl.dataset.app,
          place: x > r.left + r.width / 2 ? 'after' : 'before'
        };
      }
    }
    const grid = el.closest && el.closest('.p1-apps,.p2-apps,.p3-apps,.p4-apps,#dock');
    if (grid) {
      const c = grid.id === 'dock' ? 'dock'
        : grid.classList.contains('p1-apps') ? 'p1'
        : grid.classList.contains('p2-apps') ? 'p2'
        : grid.classList.contains('p3-apps') ? 'p3' : 'p4';
      const near = nearestLayoutApp(grid, x, y, dragKey);
      if (near) {
        const r = near.getBoundingClientRect();
        return {
          container: c,
          key: near.dataset.app,
          place: x > r.left + r.width / 2 ? 'after' : 'before'
        };
      }
      return { container: c, place: 'append' };
    }
    return null;
  }

  /* 在预览模型上应用一次投放：同栏 / 跨页按位置插入，宫格 ↔ 底栏按两枚对调 */
  function modelForLayoutTarget(L0, dragKey, target) {
    const L = cloneLayout(L0);
    const src = locateLayoutKey(L, dragKey);
    if (!src || !target) return L;
    if (target.key === dragKey) return L;
    const arrOf = function (c) { return c && Array.isArray(L[c]) ? L[c] : null; };
    const removeSrc = function () {
      const arr = arrOf(src.container);
      if (!arr) return;
      const i = arr.indexOf(dragKey);
      if (i >= 0) arr.splice(i, 1);
    };
    if (target.container === 'dot') {
      /* 分页圆点只对应四页；越界 / 旧缓存里的非法 page 直接忽略，别去访问不存在的栏位 */
      const pageNum = Number(target.page);
      if (!isFinite(pageNum) || pageNum < 0 || pageNum > 3) return L;
      const pageKey = 'p' + (Math.floor(pageNum) + 1);
      const pageArr = arrOf(pageKey);
      if (!pageArr) return L;
      if (src.kind === 'dock') {
        const partner = pageArr[pageArr.length - 1] || '';
        if (partner) {
          const pSrc = locateLayoutKey(L, partner);
          const srcArr = arrOf(src.container);
          const pArr = pSrc ? arrOf(pSrc.container) : null;
          if (pSrc && srcArr && pArr) {
            srcArr[src.idx] = partner;
            pArr[pSrc.idx] = dragKey;
            return L;
          }
        }
        /* 底栏固定四枚：目标页为空没有可对调的图标，别把底栏缩成三枚 */
        return L;
      }
      removeSrc();
      pageArr.push(dragKey);
      return L;
    }
    const c = target.container;
    const list0 = arrOf(c);
    if (!list0) return L;
    /* 宫格 ↔ 底栏：底栏始终保留四格，直接对调两枚的位置 */
    if ((src.kind === 'dock') !== (c === 'dock')) {
      let partnerKey = target.key && target.key !== dragKey ? target.key : '';
      if (c === 'dock') {
        const dock = arrOf('dock') || [];
        if (!partnerKey || dock.indexOf(partnerKey) < 0) partnerKey = dock[dock.length - 1] || '';
      } else if (!partnerKey || list0.indexOf(partnerKey) < 0) {
        partnerKey = list0[list0.length - 1] || '';
      }
      if (!partnerKey || partnerKey === dragKey) {
        /* 底栏已满四枚时不追加第五枚；从底栏拖向空页时也不把底栏缩到四枚以下 */
        if (c === 'dock' && list0.length >= DOCK_MAX) return L;
        if (src.kind === 'dock' && !partnerKey) return L;
        removeSrc();
        list0.push(dragKey);
        return L;
      }
      const pSrc = locateLayoutKey(L, partnerKey);
      const srcArr = arrOf(src.container);
      const pArr = pSrc ? arrOf(pSrc.container) : null;
      if (!pSrc || !srcArr || !pArr) return L;
      srcArr[src.idx] = partnerKey;
      pArr[pSrc.idx] = dragKey;
      return L;
    }
    /* 同一栏排序，或宫格两页之间移动 */
    removeSrc();
    const list = arrOf(c);
    if (!list) return L;
    const append = target.place === 'append' || !target.key;
    let idx = append ? list.length : list.indexOf(target.key);
    if (idx < 0) idx = list.length;
    else if (target.place === 'after') idx += 1;
    list.splice(idx, 0, dragKey);
    return L;
  }

  function clearLayoutEdge(s) {
    if (s && s.edgeTimer) { clearTimeout(s.edgeTimer); s.edgeTimer = null; }
    if (s) s.edgeDir = 0;
  }
  /* 拖到左右边缘停一下翻页，方便把图标拖到另一页 */
  function edgeFlipLayout(x, y) {
    const s = layoutDrag;
    const pagerEl = document.getElementById('home-apps');
    if (!s || !s.started || !pagerEl) return;
    const r = pagerEl.getBoundingClientRect();
    let dir = 0;
    if (y >= r.top && y <= r.bottom) {
      if (x <= r.left + 26 && currentPage > 0) dir = -1;
      else if (x >= r.right - 26 && currentPage < 3) dir = 1;
    }
    if (!dir) { clearLayoutEdge(s); return; }
    const want = currentPage + dir;
    if (s.edgeDir === want && s.edgeTimer) return;
    clearLayoutEdge(s);
    s.edgeDir = want;
    s.edgeTimer = setTimeout(function () {
      s.edgeTimer = null;
      if (layoutDrag !== s) return;
      const targetPage = s.edgeDir;
      s.edgeDir = 0;
      if (H.homePage) H.homePage(targetPage);
      currentPage = Math.max(0, Math.min(3, targetPage));
    }, 420);
  }

  function moveLayoutGhost(x, y) {
    const s = layoutDrag;
    if (!s || !s.ghost) return;
    s.ghost.style.transform =
      'translate3d(' + (x - s.offX).toFixed(1) + 'px,' + (y - s.offY).toFixed(1) + 'px,0) scale(1.06)';
  }

  function beginLayoutDrag(e) {
    const s = layoutDrag;
    if (!s || s.started) return;
    const btn = findLayoutBtn(s.key) || s.el;
    if (!btn) return;
    s.started = true;
    s.el = btn;
    layoutDragging = true;
    layoutSrcKey = s.key;
    s.startModel = normalizeLayout(D.layout);
    s.model = cloneLayout(s.startModel);
    s.previewSig = layoutSigOf(s.startModel);
    btn.classList.add('layout-src');
    home.classList.add('layout-dragging');
    const r = btn.getBoundingClientRect();
    s.offX = s.x - r.left;
    s.offY = s.y - r.top;
    const ghost = btn.cloneNode(true);
    ghost.classList.add('layout-ghost');
    ghost.classList.remove('layout-src');
    ghost.removeAttribute('data-app');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    ghost.querySelectorAll('.app-badge').forEach(function (n) { n.remove(); });
    ghost.style.width = r.width + 'px';
    ghost.style.height = r.height + 'px';
    if (btn.classList.contains('dock-app')) {
      const cs = getComputedStyle(btn);
      ['--dock-scale', '--dock-tile', '--dock-ico', '--dock-pad'].forEach(function (v) {
        const val = cs.getPropertyValue(v);
        if (val) ghost.style.setProperty(v, val);
      });
    }
    home.appendChild(ghost);
    s.ghost = ghost;
    moveLayoutGhost(e.clientX, e.clientY);
  }

  function updateLayoutDrag(e) {
    const s = layoutDrag;
    if (!s || !s.started) return;
    const x = e.clientX, y = e.clientY;
    moveLayoutGhost(x, y);
    edgeFlipLayout(x, y);
    /* 指针还在拖拽图标的占位格上：保持当前预览，别因为占位格让出了点击区域
       而把附近图标误判成新目标（会导致指针一抖就换错位置） */
    const curBtn = findLayoutBtn(s.key);
    if (curBtn) {
      const cr = curBtn.getBoundingClientRect();
      if (x >= cr.left - 4 && x <= cr.right + 4 && y >= cr.top - 4 && y <= cr.bottom + 4) return;
    }
    const target = computeLayoutTarget(x, y, s.key);
    const tsig = target
      ? [target.container, target.page == null ? '' : target.page, target.key || '', target.place || ''].join(':')
      : '';
    if (tsig === s.targetSig) return;
    s.targetSig = tsig;
    /* 每一次都从拖动开始时的排列重新算预览：跨宫格 / 底栏的「对调」不会因为
       指针扫过沿途图标而把别的图标一路换乱，指针挪开也能回到原位 */
    const next = normalizeLayout(target ? modelForLayoutTarget(s.startModel, s.key, target) : cloneLayout(s.startModel));
    const nsig = layoutSigOf(next);
    if (nsig === s.previewSig) return;
    s.model = next;
    s.previewSig = nsig;
    renderLayout(s.model);
    const cur = findLayoutBtn(s.key);
    if (cur) {
      cur.classList.add('layout-src');
      s.el = cur;
    }
  }

  function endLayoutDrag(cancelled) {
    const s = layoutDrag;
    if (!s) return;
    clearLayoutEdge(s);
    if (!s.started) { layoutDrag = null; return; }
    layoutDrag = null;
    layoutDragging = false;
    layoutSrcKey = '';
    home.classList.remove('layout-dragging');
    if (s.ghost && s.ghost.parentNode) s.ghost.parentNode.removeChild(s.ghost);
    document.querySelectorAll('.layout-src').forEach(function (n) { n.classList.remove('layout-src'); });
    layoutClickBlockUntil = Date.now() + 320;
    if (cancelled) {
      D.layout = normalizeLayout(s.startModel);
      save();
      applyLayout(true);
      H.toast && H.toast('已取消调整');
    } else {
      D.layout = normalizeLayout(s.model || s.startModel);
      save();
      applyLayout(true);
      H.toast && H.toast('桌面排列已更新');
    }
  }

  /* 装修模式下按住图标拖动；没拖动就松手仍走原来的点击换图菜单 */
  home.addEventListener('pointerdown', function (e) {
    if (!decorOn || layoutDrag) return;
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest && e.target.closest('.decor-bar,.dc-layer,.dc-mini-layer,.dc-color-sheet,.w-sheet,.panel,.view-frame,.call-layer,.beta-gate')) return;
    const btn = e.target.closest && e.target.closest('.p1-apps [data-app],.p2-apps [data-app],.p3-apps [data-app],.p4-apps [data-app],#dock [data-app]');
    if (!btn) return;
    layoutDrag = {
      pointerId: e.pointerId,
      key: btn.dataset.app,
      el: btn,
      x: e.clientX,
      y: e.clientY,
      started: false,
      targetSig: '',
      previewSig: '',
      model: null,
      startModel: null,
      edgeTimer: null,
      edgeDir: 0,
      ghost: null
    };
  });
  window.addEventListener('pointermove', function (e) {
    const s = layoutDrag;
    if (!s || e.pointerId !== s.pointerId) return;
    if (!s.started) {
      if (Math.abs(e.clientX - s.x) < 7 && Math.abs(e.clientY - s.y) < 7) return;
      beginLayoutDrag(e);
      return;
    }
    updateLayoutDrag(e);
  }, true);
  window.addEventListener('pointerup', function (e) {
    const s = layoutDrag;
    if (!s || e.pointerId !== s.pointerId) return;
    endLayoutDrag(false);
  }, true);
  window.addEventListener('pointercancel', function (e) {
    const s = layoutDrag;
    if (!s || e.pointerId !== s.pointerId) return;
    endLayoutDrag(true);
  }, true);
  window.addEventListener('blur', function () {
    if (layoutDrag) endLayoutDrag(true);
  });
  home.addEventListener('dragstart', function (e) {
    if (decorOn && desktopIconTarget(e.target)) e.preventDefault();
  });

  /* ---------------- 长按 / 右键 ---------------- */
  function skipTarget(t) {
    return !!(t && t.closest && t.closest('.panel,.view-frame,.w-sheet,.dc-layer,.dc-mini-layer,.dc-color-sheet,.decor-bar,.call-layer,.beta-gate,.toast,input,textarea,select,.post-note,.cw-lightbox'));
  }
  /* 只有桌面上的应用入口才算装修目标；#panel 自身也带 data-app（当前应用 id），
     不能让它被当成桌面图标，否则装修模式下打开任意面板后每点一下都会弹出图标菜单、无法返回。 */
  function desktopIconTarget(t) {
    if (!t || !t.closest) return null;
    if (t.closest('.panel,.view-frame,.w-sheet,.dc-layer,.dc-mini-layer,.dc-color-sheet,.decor-bar,.call-layer,.beta-gate,.toast')) return null;
    const app = t.closest('.p1-apps [data-app],.p2-apps [data-app],.p3-apps [data-app],.p4-apps [data-app],#dock [data-app]');
    if (app && app.dataset && app.dataset.app) return app;
    const ddz = t.closest('#p3-ddz');
    if (ddz) return ddz;
    return null;
  }

  function onDown(e) {
    /* 新手势开始＝上一发长按补发的 click 已经结束，放宽屏蔽，别吃掉紧接着的点击 */
    if (suppressEl) { suppressEl = null; suppressUntil = 0; }
    if (decorOn || e.button === 2 || e.isPrimary === false) return;
    if (!home || skipTarget(e.target)) return;
    const appBtn = desktopIconTarget(e.target);
    const widgetBtn = e.target.closest ? e.target.closest('[data-wall],#home-widgets,.p2-card,.p3-mini,.cw-card,' + CARD_SELECTOR) : null;
    if (press) clearTimeout(press.timer);
    press = {
      x: e.clientX,
      y: e.clientY,
      el: appBtn || widgetBtn || null,
      timer: setTimeout(firePress, 520)
    };
  }
  function firePress() {
    const p = press;
    press = null;
    if (!p) return;
    /* 只拦长按的那一下补发 click；别的按钮（比如刚点完成）不受影响 */
    if (p.el) {
      suppressEl = p.el;
      suppressUntil = Date.now() + 900;
    }
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    /* 长按只负责进入装修模式，不再直接弹被长按按钮的专属菜单；
       进入后点图标 / 卡片才会打开对应编辑。 */
    enterDecor();
  }
  function onMove(e) {
    if (!press) return;
    if (Math.abs(e.clientX - press.x) > 9 || Math.abs(e.clientY - press.y) > 9) {
      clearTimeout(press.timer);
      press = null;
    }
  }
  function onUp() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
  }

  /* 装修模式里点击：图标开换图菜单，卡片开背景菜单；壁纸/照片沿用原弹层 */
  home.addEventListener('click', function (e) {
    /* 拖完图标松手后浏览器会补发一下 click：吞掉它，别误开换图菜单 */
    if (Date.now() <= layoutClickBlockUntil) {
      layoutClickBlockUntil = 0;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (suppressEl && Date.now() <= suppressUntil && (suppressEl === e.target || suppressEl.contains(e.target))) {
      suppressEl = null;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!decorOn) return;
    if (e.target.closest('.decor-bar,.dc-layer,.dc-mini-layer,.dc-color-sheet,.w-sheet,.panel,.view-frame,.call-layer,.beta-gate,.toast')) return;
    const app = desktopIconTarget(e.target);
    if (app) {
      e.preventDefault();
      e.stopPropagation();
      openIconMenu(app.dataset.app || 'ddz');
      return;
    }
    if (e.target.closest('[data-wall]')) return;   // 交给留言卡自己的换照片弹层
    const cwCard = e.target.closest('.cw-card');
    if (cwCard) {
      e.preventDefault();
      e.stopPropagation();
      openWidgetEditor(cwCard.dataset.cwId || '');
      return;
    }
    const card = e.target.closest(CARD_SELECTOR);
    if (card) {
      e.preventDefault();
      e.stopPropagation();
      openCardMenu(cardKeyOf(card));
    }
  }, true);
  home.addEventListener('pointerdown', onDown);
  home.addEventListener('pointermove', onMove);
  home.addEventListener('pointerup', onUp);
  home.addEventListener('pointercancel', onUp);
  home.addEventListener('contextmenu', function (e) {
    if (decorOn) { e.preventDefault(); return; }
    if (skipTarget(e.target)) return;
    e.preventDefault();
    /* 右键和长按同口径：只进入装修模式，不直接弹某个图标的菜单 */
    enterDecor();
  });
  document.addEventListener('keydown', function (e) {
    if (!decorOn) return;
    if (layoutDrag) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        endLayoutDrag(true);
      }
      return;
    }
    /* 键盘操作时第二页主页卡是 div[role=button]，别让它的 Enter/Space 直接跳动态页 */
    if (e.key === 'Enter' || e.key === ' ') {
      const card = e.target && e.target.closest ? e.target.closest(CARD_SELECTOR) : null;
      if (card && !(e.target.closest('[data-wall],.dc-layer,.dc-mini-layer,.decor-bar'))) {
        e.preventDefault();
        e.stopPropagation();
        openCardMenu(cardKeyOf(card));
        return;
      }
    }
    if (e.key !== 'Escape') return;
    if (document.querySelector('.dc-color-sheet')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeColorSheet();
      return;
    }
    if (mini) { closeMini(); return; }
    if (sheet) { closeSheet(); return; }
    exitDecor();
  }, true);

  /* 非装修模式点自选小组件：每日一句换一句、便签 / 图片展开看；长按仍由 onDown 进装修 */
  home.addEventListener('click', function (e) {
    if (decorOn) return;
    const cw = e.target.closest && e.target.closest('.cw-card');
    if (!cw) return;
    const w = cwFind(cw.dataset.cwId || '');
    if (!w) return;
    if (w.type === 'quote') {
      w.n = (Number(w.n) || 0) + 1;
      save();
      renderCustomWidgets();
      H.toast('换了一句');
      return;
    }
    if (w.type === 'photo') { if (w.src) openCwLightbox(w); return; }
    if (w.type === 'memory') {
      const info = cwMemoryInfo(w);
      if (info && info.src) openCwLightbox(w);
      else { try { if (H.openApp) H.openApp('album'); } catch (err) {} }
      return;
    }
    if (w.type === 'compass' || w.type === 'heart' || w.type === 'reading') {
      try { if (H.openApp) H.openApp(w.type === 'heart' ? 'heartbeat' : w.type); } catch (err) {}
      return;
    }
    if (w.type === 'note') openCwLightbox(w);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.querySelector('.cw-lightbox')) {
      e.preventDefault();
      e.stopPropagation();
      closeCwLightbox();
    }
  }, true);

  /* 组件面板里换完照片 / 从别处改了昵称：面板预览跟着更新 */
  window.addEventListener('yanio:widgets', function () {
    if (decorOn && tab === 'widgets') paintPane();
  });
  window.addEventListener('storage', function (e) {
    if (e.key !== HOME_KEY) return;
    D = load();
    applyAll();
    renderCustomWidgets();
    if (decorOn) paintAllPanes();
  });
  /* 字卡库 / 联系人变化：每日一句跟着换池子；切回标签也补刷一次 */
  ['yanio-material-ready', 'yanio-materials-updated', 'yanio:contacts-changed', 'yanio:contact-switched'].forEach(function (name) {
    window.addEventListener(name, function () {
      cwQuoteCache.key = '';
      cwHeartCache.key = '';
      renderCustomWidgets();
      if (decorOn && tab === 'widgets') paintPane();
    });
  });
  /* 只读动态组件：新消息 / 动态 / 读读写完 / 离开面板 / 媒体就绪时补刷 */
  ['yanio:contact-message', 'yanio:social', 'yanio:identity', 'yanio:panel-close',
    'yanio:reading-message', 'yanio-media-ready', 'yanio-media-updated', 'yanio-media-loaded',
    'yanio-chat-persisted', 'yanio-chat-hydrated'].forEach(function (name) {
    window.addEventListener(name, function () {
      cwQuoteCache.key = '';
      cwScheduleRefresh();
    });
  });
  /* 本地写入只认和自选小组件相关的键（保活计时 / 使用时长等高频写入不再触发重画） */
  window.addEventListener('yanio-state-write', function (e) {
    const k = e && e.detail ? String(e.detail.key || '') : '';
    if (!k) return;
    if (!(k === 'yanio.glass.home.v1' || k === 'yanio.reading.v1' || k === 'yanio.compass.v1' ||
      k === 'yanio.chat.v1' || k.indexOf('yanio.chat.v1.archive.') === 0)) return;
    if (!(D.widgets || []).length) return;
    cwQuoteCache.key = '';
    cwScheduleRefresh();
  });
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (k === 'yanio.compass.v1' || k === 'yanio.reading.v1' || k === 'yanio.glass.home.v1' ||
      k === 'yanio.chat.v1' || k.indexOf('yanio.chat.v1.') === 0 || k.indexOf('yanio.phone.v1.') === 0) {
      cwQuoteCache.key = '';
      cwHeartCache.key = '';
      cwScheduleRefresh();
    }
  });
  window.addEventListener('focus', function () { cwTick(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) cwTick(); });

  H.decor = {
    open: function (tabKey) {
      const ok = TABS.some(function (t) { return t[0] === tabKey; });
      enterDecor();
      openSheet(ok ? tabKey : 'wall', '');
    },
    close: exitDecor,
    reset: resetDecor,
    apply: applyAll
  };

  /* ---------------- 启动 ---------------- */
  window.addEventListener('pagehide', function () {
    const w = window.Y && window.Y.util;
    if (w && w.quiet) w.quiet(writeNow); else writeNow();
  });
  ensureFileInput();
  ensureFontInput();
  applyAll();
  renderCustomWidgets();
  /* 旧 iOS / 低配 + 流畅模式：时钟 / 跨天巡检降到 5 秒一拍，减少后台唤醒 */
  setInterval(cwTick, document.documentElement.classList.contains('perf-lite') ? 5000 : 1000);
  /* 盯住三张桌面卡片的 DOM 变化，让打开中的预览跟着真实内容走 */
  try {
    if (typeof MutationObserver === 'function') {
      const pvMo = new MutationObserver(schedulePreviewRefresh);
      CARD_ORDER.forEach(function (key) {
        const el = CARD_INFO[key] ? $(CARD_INFO[key].sel) : null;
        if (el) pvMo.observe(el, {
          childList: true, subtree: true, characterData: true,
          attributes: true, attributeFilter: ['class', 'style', 'src', 'hidden']
        });
      });
    }
  } catch (e) {}
  /* 图片在 IndexedDB，boot 是异步的：读好后再补一次，避免刷新后壁纸空一帧 */
  try {
    const M = media();
    if (M && M.ready && M.ready.then) {
      M.ready.then(function () {
        applyWall();
        applyIcons();
        applyCards();
        renderCustomWidgets();
        if (decorOn) paintAllPanes();
      });
    }
  } catch (e) {}
})();
