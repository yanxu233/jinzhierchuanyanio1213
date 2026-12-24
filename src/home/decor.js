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

  const DEF = {
    wall: { src: '', preset: '', op: 100, blur: 0, dim: 0, scale: 100, y: 50 },
    glass: { tint: '', op: '', blur: '' },
    /* ops 是上传图标图片各自的不透明度（0~100，缺省 100）；op 仍是默认图标底色的不透明度 */
    icon: { tint: '', op: '', fg: '', ops: {} },
    text: { color: '' },
    /* post＝情侣头像 / 留言卡的背景图，postOp＝背景图本身的不透明度（1 原图、0 看不见）。
       op 是旧的全局卡片不透明度（保留兼容），ops 是每张卡各自的整卡不透明度；空串表示沿用 op。 */
    card: { weather: '', cal: '', post: '', xprof: '', sun: '', favs: '', postOp: 100, scrim: 44, op: '', ops: { post: '', weather: '', cal: '', xprof: '', sun: '', favs: '' } },
    /* 底栏三件套：外框长条 / 白方块 / 图标名字，各自能单独关；外框默认打开（长圆角玻璃条，把四枚图标框成一个导航栏）。
       size 为空＝与上方宫格同款 58px，有值＝按百分比缩放（走 --dock-scale）。 */
    dock: { label: false, frame: true, tile: true, size: '', v2: false, v3: false },
    icons: {},
    /* 全局字体：font.id 为当前选中的上传字体（空＝系统默认），font.list 存元数据；二进制在 IndexedDB `yanio-decor`。
       全局字体只作用于界面 UI，阅读器正文完全隔离。 */
    font: { id: '', list: [] },
    /* 图标排列：p1 / p2 为两页宫格顺序，dock 为底栏四枚；旧档为空时沿用 HTML 默认顺序。
       只存 app key（data-app），图标图片与桌面数据不动。 */
    layout: { p1: [], p2: [], dock: [] }
  };

  /* ---------------- 布局：应用清单与默认排列 ----------------
     启动时从原有 HTML 记下每个 App 的名字 / 矢量图标 / 默认所在栏；
     重排只改 DOM 顺序，跨宫格与底栏时按这份清单重建对应结构的按钮（两处按钮结构不同）。 */
  const LAYOUT_APPS = {};
  const DEFAULT_LAYOUT = { p1: [], p2: [], dock: [] };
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
    read('.p3-apps [data-app]', []);
    read('#dock [data-app]', DEFAULT_LAYOUT.dock);
  })();

  function cloneLayout(L) {
    return {
      p1: (L && Array.isArray(L.p1) ? L.p1 : []).slice(),
      p2: (L && Array.isArray(L.p2) ? L.p2 : []).slice(),
      dock: (L && Array.isArray(L.dock) ? L.dock : []).slice()
    };
  }
  function defaultLayout() { return cloneLayout(DEFAULT_LAYOUT); }
  function normalizeLayout(raw) {
    const out = { p1: [], p2: [], dock: [] };
    if (!raw || typeof raw !== 'object') return defaultLayout();
    const seen = {};
    const take = function (dst, arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (k) {
        if (typeof k !== 'string' || !LAYOUT_APPS[k] || seen[k]) return;
        seen[k] = 1;
        dst.push(k);
      });
    };
    take(out.p1, raw.p1);
    take(out.p2, raw.p2);
    take(out.dock, raw.dock);
    /* 没存过布局时按 HTML 默认排列；存过则把后来新增的 App 补回它默认的那一栏 */
    if (!out.p1.length && !out.p2.length && !out.dock.length) return defaultLayout();
    ['p1', 'p2', 'dock'].forEach(function (c) {
      DEFAULT_LAYOUT[c].forEach(function (k) {
        if (seen[k]) return;
        seen[k] = 1;
        out[c].push(k);
      });
    });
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
  function dropMedia(ref) {
    if (!ref || String(ref).indexOf('mref:decor-') !== 0) return;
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
    const c = src.card || {};
    d.card.weather = typeof c.weather === 'string' ? c.weather : '';
    d.card.cal = typeof c.cal === 'string' ? c.cal : '';
    d.card.post = typeof c.post === 'string' ? c.post : '';
    d.card.xprof = typeof c.xprof === 'string' ? c.xprof : '';
    d.card.sun = typeof c.sun === 'string' ? c.sun : '';
    d.card.favs = typeof c.favs === 'string' ? c.favs : '';
    d.card.postOp = num(c.postOp, 100, 0, 100);
    d.card.scrim = num(c.scrim, 44, 0, 90);
    d.card.op = (c.op === '' || c.op == null) ? '' : num(c.op, 100, 0, 100);
    const legacyOp = d.card.op;
    const co = (c.ops && typeof c.ops === 'object') ? c.ops : {};
    d.card.ops = { post: '', weather: '', cal: '', xprof: '', sun: '', favs: '' };
    ['post', 'weather', 'cal', 'xprof', 'sun', 'favs'].forEach(function (k) {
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
    d.layout = normalizeLayout(src.layout && typeof src.layout === 'object' ? src.layout : null);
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
  /* 滑杆 / 取色器是连续事件：攒一下再写，避免每帧都序列化整份装修数据 */
  function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(writeNow, 160);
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

  function applyText() {
    if (D.text.color) {
      home.style.setProperty('--dc-ink', rgbaOf(D.text.color, 86));
      home.style.setProperty('--dc-ink-mid', rgbaOf(D.text.color, 70));
      home.style.setProperty('--dc-ink-dim', rgbaOf(D.text.color, 46));
    } else {
      ['--dc-ink', '--dc-ink-mid', '--dc-ink-dim'].forEach(function (k) { home.style.removeProperty(k); });
    }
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
    [['post', '#home-wall'], ['weather', '#w-weather'], ['cal', '#w-cal'], ['xprof', '#p2-xprof'], ['sun', '#p2-sun'], ['favs', '#p2-favs']].forEach(function (row) {
      const key = row[0];
      const ratio = String(cardOpacityOf(key));
      const varName = '--dc-op-' + key;
      if (home.style.getPropertyValue(varName) !== ratio) home.style.setProperty(varName, ratio);
      const el = $(row[1]);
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
  function layoutSigOf(L) { return L.p1.join(',') + '|' + L.p2.join(',') + '|' + L.dock.join(','); }
  function findLayoutBtn(key) {
    let found = null;
    document.querySelectorAll('#apps [data-app],#dock [data-app]').forEach(function (b) {
      if (!found && b.dataset.app === key) found = b;
    });
    return found;
  }
  function isDockBtn(btn) { return btn.classList.contains('dock-app'); }
  function makeAppBtn(meta, dock) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.app = meta.key;
    if (dock) {
      b.className = 'dock-app';
      b.setAttribute('aria-label', meta.name);
      b.innerHTML = meta.svg + '<span>' + esc(meta.name) + '</span>';
    } else {
      b.className = 'app';
      b.innerHTML = '<span class="app-ic">' + meta.svg + '</span><span class="app-name">' + esc(meta.name) + '</span>';
    }
    return b;
  }
  function renderLayout(L) {
    const c1 = document.querySelector('.p1-apps');
    const c2 = document.querySelector('.p2-apps');
    const cd = document.getElementById('dock');
    if (!c1 || !c2 || !cd) return;
    const map = {};
    document.querySelectorAll('#apps [data-app],#dock [data-app]').forEach(function (b) {
      if (b.dataset.app) map[b.dataset.app] = b;
    });
    let rebuilt = false;
    const place = function (keys, container, dock) {
      keys.forEach(function (key) {
        const meta = LAYOUT_APPS[key];
        if (!meta) return;
        let btn = map[key];
        if (btn && isDockBtn(btn) !== dock) {
          if (btn.parentNode) btn.parentNode.removeChild(btn);
          btn = null;
        }
        if (!btn) {
          btn = makeAppBtn(meta, dock);
          rebuilt = true;
        }
        map[key] = btn;
        container.appendChild(btn);
      });
    };
    place(L.p1, c1, false);
    place(L.p2, c2, false);
    place(L.dock, cd, true);
    c1.classList.toggle('layout-empty', !L.p1.length);
    c2.classList.toggle('layout-empty', !L.p2.length);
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
  const TABS = [['wall', '壁纸'], ['widgets', '小组件'], ['icons', '图标'], ['layout', '布局'], ['style', '风格']];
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
      setPath(path, c);
      save();
      applyAll();
      paintPane();
      close();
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

  /* 桌面小组件：卡片 key ↔ 桌面上的真实元素 / 中文名 */
  const CARD_INFO = {
    post: { sel: '#home-wall', name: '情侣头像卡' },
    weather: { sel: '#w-weather', name: '天气卡' },
    cal: { sel: '#w-cal', name: '日历卡' },
    xprof: { sel: '#p2-xprof', name: '动态主页卡' },
    sun: { sel: '#p2-sun', name: '向日葵卡' },
    favs: { sel: '#p2-favs', name: '联系人收藏卡' }
  };
  const CARD_BY_ID = {
    'home-wall': 'post', 'w-weather': 'weather', 'w-cal': 'cal',
    'p2-xprof': 'xprof', 'p2-sun': 'sun', 'p2-favs': 'favs'
  };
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
        '<span class="dc-txt">' + label + '<em>点一下：上传 / 相册 / 用聊天头像</em></span>' +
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
    return '<div class="dc-kicker">留言卡照片</div>' +
      '<div class="dc-group">' +
        photoRow('me', '我的照片', info.me) +
        photoRow('peer', 'TA 的照片', info.peer) +
      '</div>' +
      '<div class="dc-kicker">卡片预览与背景</div>' +
      '<div class="dc-group">' +
        cardBlock('post', '情侣头像卡') +
        cardBlock('weather', '天气卡') +
        cardBlock('cal', '日历卡') +
        cardBlock('xprof', '动态主页卡') +
        cardBlock('sun', '向日葵卡') +
        cardBlock('favs', '联系人收藏卡') +
      '</div>' +
      '<div class="dc-kicker">透明度与蒙版</div>' +
      '<div class="dc-group">' +
        slider('card.ops.post', '情侣头像卡不透明度', 0, 100, '%', 100) +
        slider('card.ops.weather', '天气卡不透明度', 0, 100, '%', 100) +
        slider('card.ops.cal', '日历卡不透明度', 0, 100, '%', 100) +
        slider('card.ops.xprof', '动态主页卡不透明度', 0, 100, '%', 100) +
        slider('card.ops.sun', '向日葵卡不透明度', 0, 100, '%', 100) +
        slider('card.ops.favs', '联系人收藏卡不透明度', 0, 100, '%', 100) +
        slider('card.postOp', '留言卡背景图不透明度', 0, 100, '%', 100) +
        slider('card.scrim', '白色蒙版', 0, 90, '%', 44) +
      '</div>' +
      '<p class="dc-note">上面是两页桌面卡片的真实预览，拖滑杆、换图、桌面内容更新都会实时同步；点桌面上的任意小组件（第二页的动态主页卡、向日葵卡、收藏卡也一样）都能直接设背景图、调不透明度。不透明度调低后整张卡（含背景图）都会透出壁纸，字一直不受影响。「白色蒙版」越大图越洗白；留言卡还能单独用「背景图不透明度」控制图片浓度。</p>';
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
      return '<span class="dc-lay-chip">' + esc(meta ? meta.name : key) + '</span>';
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
        row('第一页', '宫格 4 列', L.p1) +
        row('第二页', '2 列', L.p2) +
        row('底栏', '固定四枚', L.dock) +
      '</div>' +
      '<div class="dc-acts">' +
        '<button class="dc-btn ghost" type="button" data-dc-layout-reset>恢复默认排列</button>' +
      '</div>' +
      '<p class="dc-note">排列存在 yanio.decor.v1 的布局字段里，只改图标顺序与所在栏；图标图片、透明度、桌面小组件与聊天数据都不受影响。</p>';
  };

  PANES.style = function () {
    const curFid = D.font.id || '';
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
          '<span class="dc-txt">图标名字与状态<em>深色壁纸建议换成纸白</em></span>' +
          '<span class="dc-inline">' +
            swatch('text.color', '#26241f', 'sw-text-ink', '深墨', D.text.color) +
            swatch('text.color', '#fbfaf6', 'sw-text-paper', '纸白', D.text.color) +
            colorInput('text.color', '自选文字颜色') +
            '<button class="dc-btn mini ghost" type="button" data-dc-set="text.color" data-dc-value="">默认</button>' +
          '</span>' +
        '</div>' +
      '</div>' +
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
    pane.innerHTML = PANES[tab]();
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
  function openMini(html) {
    closeMini();
    const el = document.createElement('div');
    el.className = 'dc-mini-layer';
    el.innerHTML = '<div class="dc-mini-mask" data-dc-mini-close></div>' + html;
    home.appendChild(el);
    mini = el;
    hydratePreviews(el);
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
        H.confirm('恢复默认排列', '所有图标回到最初所在的页和位置？\n\n底栏会恢复为通话 / 短信 / 浏览器 / 相机，图标图片和装修颜色不受影响。', '恢复').then(function (ok) {
          if (!ok) return;
          D.layout = defaultLayout();
          save();
          applyLayout(true);
          paintPane();
          H.toast('已恢复默认排列');
        });
        return;
      }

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

  /* 重置：装饰图片一起回收；桌面数据（字卡 / 相册 / 短信）不动 */
  function resetDecor(quiet) {
    const run = function () {
      const refs = [];
      if (D.wall.src) refs.push(D.wall.src);
      if (D.card.weather) refs.push(D.card.weather);
      if (D.card.cal) refs.push(D.card.cal);
      if (D.card.post) refs.push(D.card.post);
      if (D.card.xprof) refs.push(D.card.xprof);
      if (D.card.sun) refs.push(D.card.sun);
      if (D.card.favs) refs.push(D.card.favs);
      Object.keys(D.icons).forEach(function (k) { refs.push(D.icons[k]); });
      refs.forEach(dropMedia);
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      if (window.YanioGlobalFont) { try { window.YanioGlobalFont.clearAll(); } catch (e) {} }
      try { localStorage.removeItem(HOME_KEY); } catch (e) {}
      D = normalize(null);
      refreshGlobalFont();
      applyAll();
      closeMini();
      if (sheet) { paintAllPanes(); setTab('wall', ''); }
      if (quiet !== true) H.toast('已恢复默认装修');
    };
    if (quiet !== true) {
      H.confirm('恢复默认装修', '壁纸、小组件背景、自定义图标和颜色都会回到初始。\n\n桌面数据与聊天记录不受影响。', '恢复').then(function (ok) {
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
    for (let i = 0; i < 2; i++) {
      const c = i === 0 ? 'p1' : 'p2';
      const idx = L[c].indexOf(key);
      if (idx >= 0) return { kind: 'page', container: c, idx: idx };
    }
    const di = L.dock.indexOf(key);
    if (di >= 0) return { kind: 'dock', container: 'dock', idx: di };
    return null;
  }
  function appContainerOf(el) {
    if (!el) return '';
    if (el.closest('#dock')) return 'dock';
    if (el.closest('.p1-apps')) return 'p1';
    if (el.closest('.p2-apps')) return 'p2';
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
    const grid = el.closest && el.closest('.p1-apps,.p2-apps,#dock');
    if (grid) {
      const c = grid.id === 'dock' ? 'dock' : (grid.classList.contains('p1-apps') ? 'p1' : 'p2');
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
    const removeSrc = function () {
      const arr = L[src.container];
      const i = arr.indexOf(dragKey);
      if (i >= 0) arr.splice(i, 1);
    };
    if (target.container === 'dot') {
      const pageKey = 'p' + ((target.page || 0) + 1);
      if (src.kind === 'dock') {
        const partner = L[pageKey][L[pageKey].length - 1] || '';
        if (partner) {
          const pSrc = locateLayoutKey(L, partner);
          if (pSrc) {
            L[src.container][src.idx] = partner;
            L[pSrc.container][pSrc.idx] = dragKey;
            return L;
          }
        }
      }
      removeSrc();
      L[pageKey].push(dragKey);
      return L;
    }
    const c = target.container;
    if (!L[c]) return L;
    /* 宫格 ↔ 底栏：底栏始终保留四格，直接对调两枚的位置 */
    if ((src.kind === 'dock') !== (c === 'dock')) {
      let partnerKey = target.key && target.key !== dragKey ? target.key : '';
      if (c === 'dock') {
        if (!partnerKey || L.dock.indexOf(partnerKey) < 0) partnerKey = L.dock[L.dock.length - 1] || '';
      } else if (!partnerKey || L[c].indexOf(partnerKey) < 0) {
        partnerKey = L[c][L[c].length - 1] || '';
      }
      if (!partnerKey || partnerKey === dragKey) {
        removeSrc();
        L[c].push(dragKey);
        return L;
      }
      const pSrc = locateLayoutKey(L, partnerKey);
      if (!pSrc) return L;
      L[src.container][src.idx] = partnerKey;
      L[pSrc.container][pSrc.idx] = dragKey;
      return L;
    }
    /* 同一栏排序，或宫格两页之间移动 */
    removeSrc();
    const list = L[c];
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
      else if (x >= r.right - 26 && currentPage < 1) dir = 1;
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
      currentPage = Math.max(0, Math.min(1, targetPage));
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
    const next = target ? modelForLayoutTarget(s.startModel, s.key, target) : cloneLayout(s.startModel);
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
    const btn = e.target.closest && e.target.closest('.p1-apps [data-app],.p2-apps [data-app],#dock [data-app]');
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
    return !!(t && t.closest && t.closest('.panel,.view-frame,.w-sheet,.dc-layer,.dc-mini-layer,.dc-color-sheet,.decor-bar,.call-layer,.beta-gate,.toast,input,textarea,select,.post-note'));
  }
  /* 只有桌面上的应用入口才算装修目标；#panel 自身也带 data-app（当前应用 id），
     不能让它被当成桌面图标，否则装修模式下打开任意面板后每点一下都会弹出图标菜单、无法返回。 */
  function desktopIconTarget(t) {
    if (!t || !t.closest) return null;
    if (t.closest('.panel,.view-frame,.w-sheet,.dc-layer,.dc-mini-layer,.dc-color-sheet,.decor-bar,.call-layer,.beta-gate,.toast')) return null;
    const app = t.closest('.p1-apps [data-app],.p2-apps [data-app],.p3-apps [data-app],#dock [data-app]');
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
    const widgetBtn = e.target.closest ? e.target.closest('[data-wall],#w-weather,#w-cal,#home-wall,#home-widgets,.p2-card') : null;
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
    const card = e.target.closest('#w-weather,#w-cal,#home-wall,#p2-xprof,#p2-sun,#p2-favs');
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
      const card = e.target && e.target.closest ? e.target.closest('#w-weather,#w-cal,#home-wall,#p2-xprof,#p2-sun,#p2-favs') : null;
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

  /* 组件面板里换完照片 / 从别处改了昵称：面板预览跟着更新 */
  window.addEventListener('yanio:widgets', function () {
    if (decorOn && tab === 'widgets') paintPane();
  });
  window.addEventListener('storage', function (e) {
    if (e.key !== HOME_KEY) return;
    D = load();
    applyAll();
    if (decorOn) paintAllPanes();
  });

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
  /* 盯住三张桌面卡片的 DOM 变化，让打开中的预览跟着真实内容走 */
  try {
    if (typeof MutationObserver === 'function') {
      const pvMo = new MutationObserver(schedulePreviewRefresh);
      ['home-wall', 'w-weather', 'w-cal', 'p2-xprof', 'p2-sun', 'p2-favs'].forEach(function (id) {
        const el = document.getElementById(id);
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
        if (decorOn) paintAllPanes();
      });
    }
  } catch (e) {}
})();
