/* yanio · 桌面：问心（独立问答互动 · 纯代码随机抽取，不接 AI）
   - 十种题型：单选 / 多选 / 文字 / 连线 / 排序 / 反问 / 填空 / 判断 / 投票 / 接龙
   - 答案只来自题目选项、预设规则、内置字卡与自行添加字卡；不分析语义、不生成内容
   - 数据存 localStorage `yanio.wenxin.v1`，刷新可恢复未完成问答；不发送到普通聊天 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc, uid = H.uid;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  const MAT = Y.materials || null;
  const KEY = 'yanio.wenxin.v1';
  const MAX_Q_IMGS = 4;
  const MAX_A_IMGS = 4;
  const IMG_KEYS = { options: 'optionImages', items: 'itemImages', left: 'leftImages', right: 'rightImages' };

  /* ---------------- 图片（压缩后存 IndexedDB yanio-media，数据里只留 mref） ---------------- */
  function imgStore() {
    try { return (window.Y && window.Y.store && window.Y.store.media) || null; } catch (e) { return null; }
  }
  function cleanImgRefs(v, max) {
    const out = [];
    (Array.isArray(v) ? v : []).forEach(function (x) {
      if (typeof x !== 'string') return;
      const s = x.trim();
      if (!s || out.indexOf(s) >= 0) return;
      out.push(s);
    });
    return out.slice(0, max || MAX_Q_IMGS);
  }
  function normImgArr(v, n) {
    const arr = Array.isArray(v) ? v : [];
    const out = [];
    for (let i = 0; i < n; i++) out.push(typeof arr[i] === 'string' ? arr[i] : '');
    return out;
  }
  function cfgImgArr(cfg, key) {
    if (!cfg || typeof cfg !== 'object') return [];
    const ik = IMG_KEYS[key] || 'optionImages';
    if (!Array.isArray(cfg[ik])) cfg[ik] = [];
    return cfg[ik];
  }
  function imgSrc(ref) {
    if (!ref || typeof ref !== 'string') return '';
    if (ref.indexOf('mref:') !== 0) return ref;
    const M = imgStore();
    return (M && M.src) ? (M.src(ref) || '') : '';
  }
  function imgTag(ref, cls, alt) {
    if (!ref) return '';
    const src = imgSrc(ref);
    const isRef = typeof ref === 'string' && ref.indexOf('mref:') === 0;
    return '<img class="wx-img' + (cls ? ' ' + cls : '') + '" ' +
      (src ? 'src="' + esc(src) + '" ' : '') +
      (isRef ? 'data-wx-mref="' + esc(ref) + '" ' : '') +
      'alt="' + esc(alt || '图片') + '" loading="lazy">';
  }
  /* 图片用媒体库的 Blob URL 按需填充，不再把大图从 IndexedDB 转 base64 dataURL：
     前者只建一个对象地址，后者每次都要 FileReader 整图重编码，手机上一多就卡。 */
  const pendingImgs = new Map();
  function applyPendingImgs(ref) {
    const M = imgStore();
    if (!M || !M.src) return;
    const keys = ref ? [ref] : Array.from(pendingImgs.keys());
    keys.forEach(function (r) {
      const set = pendingImgs.get(r);
      if (!set) return;
      const src = M.src(r);
      if (src) {
        set.forEach(function (im) {
          if (im && im.isConnected) {
            im.src = src;
            im.removeAttribute('data-wx-mref');
          }
        });
        pendingImgs.delete(r);
      } else {
        set.forEach(function (im) { if (!im || !im.isConnected) set.delete(im); });
        if (!set.size) pendingImgs.delete(r);
      }
    });
  }
  function hydrateImgs(root) {
    const M = imgStore();
    if (!M || !root || !root.querySelectorAll) return;
    root.querySelectorAll('img[data-wx-mref]').forEach(function (im) {
      if (im.getAttribute('data-wx-hyd') === '1') return;
      const ref = im.getAttribute('data-wx-mref') || '';
      if (!ref) return;
      const direct = M.src ? M.src(ref) : '';
      if (direct) { im.src = direct; im.removeAttribute('data-wx-mref'); im.setAttribute('data-wx-hyd', '1'); return; }
      if (!M.src) return;
      im.setAttribute('data-wx-hyd', '1');
      let set = pendingImgs.get(ref);
      if (!set) { set = new Set(); pendingImgs.set(ref, set); }
      set.add(im);
      if (set.size > 24) set.forEach(function (x) { if (!x || !x.isConnected) set.delete(x); });
    });
  }
  window.addEventListener('yanio-media-loaded', function (e) { applyPendingImgs(e && e.detail && e.detail.ref); });
  window.addEventListener('yanio-media-updated', function (e) { applyPendingImgs(e && e.detail && e.detail.ref); });
  window.addEventListener('yanio-media-ready', function () { applyPendingImgs(); });
  async function storeImageFile(file, prefix) {
    if (!file) return '';
    const YI = window.YanioImgSource;
    if (YI && YI.fixMime) file = YI.fixMime(file);
    const U = window.Y && window.Y.util;
    let data = '';
    try {
      data = (U && U.compressImage) ? await U.compressImage(file, 1280, 0.82) : await U.readDataUrl(file);
    } catch (e) { return ''; }
    if (!data || !/^data:image\//i.test(data)) return '';
    const M = imgStore();
    if (M && M.put) {
      try {
        const name = (prefix || 'wx') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        const ref = await M.put(name, data, true);
        if (ref) return ref;
      } catch (e) {}
      if (M.hold) { try { return M.hold(data, prefix || 'wx') || data; } catch (e2) {} }
    }
    return data;
  }
  async function readImageFiles(files, max, prefix) {
    const out = [];
    const list = Array.prototype.slice.call(files || []);
    for (let i = 0; i < list.length && out.length < max; i++) {
      let f = list[i];
      if (!f) continue;
      const YI = window.YanioImgSource;
      if (YI && YI.fixMime) f = YI.fixMime(f);
      if (String(f.type || '').toLowerCase().indexOf('image/') !== 0 &&
          !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|apng|svg|tiff?)$/i.test(String(f.name || ''))) continue;
      const ref = await storeImageFile(f, prefix);
      if (ref && out.indexOf(ref) < 0) out.push(ref);
    }
    return out;
  }
  function imgListHtml(refs, cls, alt) {
    const list = cleanImgRefs(refs, 12);
    if (!list.length) return '';
    return '<div class="wx-imgs' + (cls ? ' ' + cls : '') + '">' + list.map(function (ref) {
      return '<span class="wx-imgs-item">' + imgTag(ref, '', alt) + '</span>';
    }).join('') + '</div>';
  }
  function questionImgsHtml(q) {
    return imgListHtml(q && q.images, 'wx-qimgs', '题目图片');
  }
  function questionImgsEditorHtml(q, qi) {
    const imgs = cleanImgRefs(q && q.images, MAX_Q_IMGS);
    const thumbs = imgs.map(function (ref, i) {
      return '<span class="wx-imgthumb">' + imgTag(ref, '', '题目图片') +
        '<button type="button" class="wx-imgx" data-wx-imgdel="q" data-wx-q="' + qi + '" data-wx-idx="' + i + '" aria-label="移除题目图片">×</button></span>';
    }).join('');
    const add = imgs.length < MAX_Q_IMGS
      ? '<label class="wx-imgadd"><input type="file" accept="image/*" multiple class="x-file-off" data-wx-imgfile="q" data-wx-q="' + qi + '"><span>＋ 图片</span></label>'
      : '';
    return '<div class="wx-imgrow">' + thumbs + add + '</div>' +
      '<p class="wx-mini-hint">可选，最多 ' + MAX_Q_IMGS + ' 张；图片只保存在本机，随题卡一起显示。</p>';
  }
  function rowImgEditorHtml(q, qi, key, oi) {
    const arr = Array.isArray(q && q.config && q.config[IMG_KEYS[key] || 'optionImages']) ? q.config[IMG_KEYS[key] || 'optionImages'] : [];
    const ref = arr[oi] || '';
    return '<span class="wx-optimgwrap">' +
      (ref ? '<span class="wx-optimgthumb">' + imgTag(ref, '', '选项图片') +
        '<button type="button" class="wx-imgx" data-wx-imgdel="option" data-wx-q="' + qi + '" data-wx-key="' + esc(key) + '" data-wx-idx="' + oi + '" aria-label="移除选项图片">×</button></span>' : '') +
      '<label class="wx-optimgadd" title="' + (ref ? '更换图片' : '添加图片') + '">' +
        '<input type="file" accept="image/*" class="x-file-off" data-wx-imgfile="option" data-wx-q="' + qi + '" data-wx-key="' + esc(key) + '" data-wx-idx="' + oi + '">' +
        '<span>' + (ref ? '换图' : '图') + '</span></label></span>';
  }
  function activeCid() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function contactList() {
    try { return (window.Y && window.Y.contacts && window.Y.contacts.list) ? (window.Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactBarHtml(attr) {
    const list = contactList();
    if (list.length < 2) return '';
    const cur = activeCid();
    const chips = list.map(function (c) {
      let nm = c.name || c.id || '联系人';
      try { if (window.Y && window.Y.contacts && window.Y.contacts.name) nm = window.Y.contacts.name(c.id, 'sms') || nm; } catch (e) {}
      return '<button type="button" class="contact-switch-chip' + (c.id === cur ? ' on' : '') + '" data-' + attr + '="' + esc(c.id) + '">' + esc(nm) + '</button>';
    }).join('');
    return '<div class="contact-switch-bar" role="group" aria-label="切换联系人"><span class="contact-switch-k">联系人</span>' + chips + '</div>';
  }
  function switchContact(id) {
    if (!id) return false;
    try {
      if (!(window.Y && window.Y.contacts && window.Y.contacts.switchTo)) return false;
      if (String(window.Y.contacts.activeId() || '') === String(id)) return false;
      return !!window.Y.contacts.switchTo(String(id));
    } catch (e) { return false; }
  }

  /* 文字 / 填空类题型从字卡库抽：自行添加的主字卡 / 颜文字 / emoji；
     接龙是直接设计的内置功能，固定用内置接龙词库，不依赖字卡库分类，也不让用户自己加接龙字卡 */
  const FALLBACK_POOL = 'import.主字卡';
  const QUESTION_CARD_PATHS = { 'import.主字卡': 1, 'import.颜文字': 1, 'import.emoji': 1 };
  const DEFAULT_CARD_POOLS = ['import.主字卡', 'import.颜文字', 'import.emoji'];
  const INVITE_ACCEPT_PCT = 60;
  let lastInvite = null;

  function reduceMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  /* ---------------- 题型与回答行为元数据 ---------------- */
  const TYPE_LIST = ['single', 'multi', 'text', 'match', 'order', 'blank', 'judge', 'vote'];
  const TYPE_GROUPS = [
    { key: 'pick', name: '选择与投票', sub: '联系人从你写下的选项里选', types: ['single', 'multi', 'judge', 'vote'] },
    { key: 'word', name: '文字与接话', sub: '答案从字卡库里抽出来', types: ['text', 'blank'] },
    { key: 'pair', name: '配对与顺序', sub: '连线、排序，可以预设标准答案', types: ['match', 'order'] }
  ];
  const TYPE_INFO = {
    single: { name: '单选题', short: '单选', desc: '从你给的选项里随机选一个' },
    multi: { name: '多选题', short: '多选', desc: '按最少 / 最多数量选择选项' },
    text: { name: '文字题', short: '文字', desc: '从字卡库抽取文字回答' },
    match: { name: '连线题', short: '连线', desc: '把左右两组内容配对（可预设或不设标准）' },
    order: { name: '排序题', short: '排序', desc: '把项目重新排列（可预设标准顺序或纯随机）' },
    rquestion: { name: '反问', short: '反问', desc: '从问心历史记录里抽题反问，由我在结果页写回答' },
    blank: { name: '填空题', short: '填空', desc: '为句子里的每个空格抽取字卡填入' },
    judge: { name: '判断题', short: '判断', desc: '从判断选项里选择，可再设标准答案' },
    vote: { name: '投票题', short: '投票', desc: '多位联系人各自独立投票，再统计票数与占比' },
    relay: { name: '接龙题', short: '接龙', desc: '下一张词卡首字接上一棒尾字，轮流接下去' }
  };
  const TYPE_ICON = {
    single: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/>',
    multi: '<rect x="4" y="4.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4.5" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13" width="6.5" height="6.5" rx="1.6"/><path d="M14 16.3l2 2 3-4"/>',
    text: '<rect x="4" y="4.5" width="16" height="15" rx="2.5"/><path d="M8 9.5h8M8 13h8M8 16.5h5"/>',
    match: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.5 12h9"/>',
    order: '<path d="M5 7h9M5 12h13M5 17h7"/><path d="M17 5.5l2 1.5-2 1.5M14 15.5l2 1.5-2 1.5"/>',
    rquestion: '<path d="M4.5 5.5h15v10h-7l-4 3v-3h-4z"/><path d="M10.4 9.7a1.7 1.7 0 1 1 2.4 1.5c-.5.3-.8.6-.8 1.2"/><circle cx="12" cy="13.6" r=".5" fill="currentColor" stroke="none"/>',
    blank: '<path d="M4 8h16M4 16h16" opacity=".25"/><path d="M6 12h6"/><path d="M15.5 6.5l3 3L13 15l-3.5.5.5-3.5z"/>',
    judge: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5v15"/><path d="M7 9.2l2.2 2.2 3-3.3"/><path d="M14 13.5l3 3M17 13.5l-3 3"/>',
    vote: '<rect x="4.5" y="9.5" width="15" height="10" rx="2"/><path d="M8.5 9.5V6.2l7-1.8 1 5.1"/><path d="M9 14.5l2 2 4-4"/>',
    relay: '<path d="M9.5 14.5l5-5"/><path d="M11 7.5l1.6-1.6a3.2 3.2 0 0 1 4.5 4.5L15.5 12M13 16.5l-1.6 1.6a3.2 3.2 0 0 1-4.5-4.5L8.5 12"/>'
  };
  function typeIcon(type) {
    return '<svg class="wx-ticon" viewBox="0 0 24 24" aria-hidden="true">' + (TYPE_ICON[type] || TYPE_ICON.single) + '</svg>';
  }
  const BEHAVIOR_LABEL = {
    single: { normal: '正常回答', naughty: '调皮回答', random: '随机发挥', hesitate: '犹豫回答', earnest: '认真回答', reverse: '反向选择' },
    multi: { normal: '正常回答', naughty: '调皮回答', random: '随机发挥', all: '全选回答', hesitate: '犹豫回答', earnest: '认真回答', reverse: '反向选择' },
    text: { normal: '正常抽取', naughty: '调皮抽取', random: '随机抽取', hesitate: '犹豫回答', earnest: '认真回答' },
    match: { normal: '正常配对', naughty: '调皮配对', random: '随机配对', hesitate: '犹豫展示', earnest: '认真展示' },
    order: { normal: '正常排序', naughty: '调皮排序', random: '随机排序', reverse: '反向排序', hesitate: '犹豫展示', earnest: '认真展示' },
    rquestion: { normal: '正常抽取', naughty: '调皮抽取', random: '随机抽取', hesitate: '犹豫展示', earnest: '认真展示' },
    blank: { normal: '正常填空', naughty: '调皮填空', random: '随机填空', hesitate: '犹豫展示', earnest: '认真展示' },
    judge: { normal: '正常选择', naughty: '调皮选择', random: '随机选择', reverse: '反向选择', hesitate: '犹豫回答', earnest: '认真回答' },
    vote: { normal: '正常投票', naughty: '调皮投票', random: '随机投票', reverse: '反向选择' },
    relay: { normal: '正常接龙', naughty: '调皮抽取', random: '随机抽取', hesitate: '犹豫展示', earnest: '认真展示' }
  };
  const ALLOWED = {
    single: ['normal', 'naughty', 'random', 'hesitate', 'earnest', 'reverse'],
    multi: ['normal', 'naughty', 'random', 'all', 'hesitate', 'earnest', 'reverse'],
    text: ['normal', 'naughty', 'random', 'hesitate', 'earnest'],
    match: ['normal', 'naughty', 'random', 'hesitate', 'earnest'],
    order: ['normal', 'naughty', 'random', 'reverse', 'hesitate', 'earnest'],
    rquestion: ['normal', 'naughty', 'random', 'hesitate', 'earnest'],
    blank: ['normal', 'naughty', 'random', 'hesitate', 'earnest'],
    judge: ['normal', 'naughty', 'random', 'reverse', 'hesitate', 'earnest'],
    vote: ['normal', 'naughty', 'random', 'reverse'],
    relay: ['normal', 'naughty', 'random', 'hesitate', 'earnest']
  };
  const SUPP_TYPES = { single: 1, multi: 1, text: 1, blank: 1, judge: 1 };
  const SUPPLEMENT_LABEL = '补充回答';
  /* 回答行为的概率权重集中在这里：每次作答先抽一种主要行为，
     补充回答是结束后独立再判一次概率，不放进这个池子。 */
  const DEFAULT_WEIGHTS = { normal: 56, naughty: 9, random: 12, all: 4, hesitate: 8, earnest: 7, reverse: 8 };
  const DEFAULT_SUPP_PCT = 12;
  const DEFAULT_REPLY = { mode: 'random', unit: 's', min: 1, max: 2, fixed: 2 };
  /* 反问（对齐序字卡提问）：TA 答完你的题 / 你发出题卡时，有概率从历史题卡里挑一道反问回来。 */
  const DEFAULT_BACK = { on: true, afterPct: 8, echoPct: 8, gapOn: false, gapMin: 60, lastAt: 0 };
  const RECENT_N = 3;
  const RECENT_FACTOR = 0.35;

  /* ---------------- 配置默认值与归一化 ---------------- */
  function blankCount(tpl) {
    return (String(tpl == null ? '' : tpl).match(/[_＿]{2,}/g) || []).length;
  }
  function isPerm(arr, n) {
    if (!Array.isArray(arr) || arr.length !== n) return false;
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (!Number.isInteger(v) || v < 0 || v >= n || seen[v]) return false;
      seen[v] = 1;
    }
    return true;
  }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function normTextPools(v) {
    const out = [];
    (Array.isArray(v) ? v : []).forEach(function (p) {
      p = String(p || '');
      if (QUESTION_CARD_PATHS[p] && out.indexOf(p) < 0) out.push(p);
    });
    return out;
  }
  /* 字卡分类记忆：按互动室 + 题型分开存，勾选变化即写盘；
     多选类（文字 / 接龙）默认三项全选，取消全部勾选会把该题型记忆清空，下次默认不勾；
     单选类（填空 / 补充）记住上次选的分类 */
  function sanitizePoolMemo(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (rid) {
      const src = raw[rid];
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      const m = {};
      ['text', 'relay'].forEach(function (t) {
        if (Array.isArray(src[t])) m[t] = normTextPools(src[t]);
      });
      ['blank', 'supp'].forEach(function (t) {
        if (QUESTION_CARD_PATHS[src[t]]) m[t] = src[t];
      });
      out[String(rid)] = m;
    });
    return out;
  }
  function poolMemoKey(roomId) {
    const id = String(roomId == null ? '' : roomId);
    if (id) return id;
    return (DATA && DATA.roomId) ? String(DATA.roomId) : 'main';
  }
  function poolMemoFor(roomId) {
    if (!DATA.lastPools || typeof DATA.lastPools !== 'object' || Array.isArray(DATA.lastPools)) DATA.lastPools = {};
    const k = poolMemoKey(roomId);
    let m = DATA.lastPools[k];
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = DATA.lastPools[k] = {};
    return m;
  }
  function defaultMultiPoolsFor(type) {
    return DEFAULT_CARD_POOLS.slice();
  }
  function savedMultiPools(type, roomId) {
    const m = poolMemoFor(roomId);
    return Array.isArray(m[type]) ? normTextPools(m[type]) : defaultMultiPoolsFor(type);
  }
  function savedSinglePool(type, roomId) {
    const m = poolMemoFor(roomId);
    if (QUESTION_CARD_PATHS[m[type]]) return m[type];
    for (let i = 0; i < DEFAULT_CARD_POOLS.length; i++) {
      if (poolAvailable(DEFAULT_CARD_POOLS[i]).length) return DEFAULT_CARD_POOLS[i];
    }
    return DEFAULT_CARD_POOLS[0] || FALLBACK_POOL;
  }
  function rememberMultiPools(type, roomId, pools) {
    const m = poolMemoFor(roomId);
    m[type] = normTextPools(pools);
    return m[type];
  }
  function rememberSinglePool(type, roomId, pool) {
    if (!QUESTION_CARD_PATHS[pool]) return;
    const m = poolMemoFor(roomId);
    m[type] = pool;
  }
  function applySavedPools(type, cfg, roomId) {
    if (!cfg || typeof cfg !== 'object') return cfg;
    if (type === 'text') {
      cfg.pools = savedMultiPools(type, roomId);
    } else if (type === 'blank') {
      const bp = savedSinglePool('blank', roomId);
      if (!Array.isArray(cfg.blanks) || !cfg.blanks.length) cfg.blanks = [{ pool: bp, count: 1 }];
      else cfg.blanks.forEach(function (b) { if (b && typeof b === 'object') b.pool = bp; });
      if ('suppPool' in cfg) cfg.suppPool = savedSinglePool('supp', roomId);
    } else if ('suppPool' in cfg) {
      cfg.suppPool = savedSinglePool('supp', roomId);
    }
    return cfg;
  }
  function defaultConfig(type) {
    switch (type) {
      case 'single': return { options: ['', ''], optionImages: ['', ''], allowOther: false, otherText: '其他', suppOn: false, suppPool: defaultSinglePool() };
      case 'multi': return { options: ['', '', ''], optionImages: ['', '', ''], min: 1, max: 2, allowAll: false, suppOn: false, suppPool: defaultSinglePool() };
      case 'text': return { pools: DEFAULT_CARD_POOLS.slice(), count: 1, suppOn: false };
      case 'match': return { left: ['', ''], right: ['', ''], leftImages: ['', ''], rightImages: ['', ''], hasKey: false, key: [0, 1], allowWrong: true };
      case 'order': return { items: ['', ''], itemImages: ['', ''], hasKey: false, keyOrder: [0, 1], ruleText: '' };
      case 'rquestion': return { count: 1 };
      case 'blank': return { template: '今天我最想和你一起____。', blanks: [{ pool: defaultSinglePool(), count: 1 }], suppOn: false, suppPool: defaultSinglePool() };
      case 'judge': return { options: ['是', '不是', '不好说'], optionImages: ['', '', ''], keyOn: false, keyIdx: 0, fixedKey: false, suppOn: false, suppPool: defaultSinglePool() };
      case 'vote': return { options: ['', '', ''], optionImages: ['', '', ''], votesPerPerson: 1, allowRepeat: false, userJoins: false, showPct: true, revealStep: true };
      case 'relay': return { roundsPerPerson: 2, allowRepeat: false, fixedOrder: true, userJoins: true };
      default: return {};
    }
  }
  function normalizeConfig(type, raw) {
    const d = defaultConfig(type);
    const c = raw && typeof raw === 'object' ? raw : {};
    function clampInt(v, min, max, def) {
      const n = parseInt(v, 10);
      return isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
    }
    function strArr(v, fb) {
      if (Array.isArray(v)) return v.map(function (x) { return String(x == null ? '' : x); });
      return (fb || []).slice();
    }
    if (type === 'single') {
      d.options = strArr(c.options, d.options);
      if (d.options.length < 2) d.options = ['', ''];
      d.optionImages = normImgArr(c.optionImages, d.options.length);
      d.allowOther = !!c.allowOther;
      d.otherText = String(c.otherText == null ? '其他' : c.otherText).slice(0, 20) || '其他';
      d.suppOn = !!c.suppOn;
      d.suppPool = String(c.suppPool || defaultSinglePool());
    } else if (type === 'multi') {
      d.options = strArr(c.options, d.options);
      if (d.options.length < 2) d.options = ['', '', ''];
      d.optionImages = normImgArr(c.optionImages, d.options.length);
      const n = Math.max(1, d.options.filter(function (x) { return String(x).trim(); }).length || d.options.length);
      d.min = clampInt(c.min, 1, Math.max(1, n), 1);
      d.max = clampInt(c.max, d.min, Math.max(d.min, n), Math.min(n, Math.max(d.min, 2)));
      d.allowAll = !!c.allowAll;
      d.suppOn = !!c.suppOn;
      d.suppPool = String(c.suppPool || defaultSinglePool());
    } else if (type === 'text') {
      d.pools = (Array.isArray(c.pools) && c.pools.length) ? c.pools.map(String) : d.pools;
      d.count = clampInt(c.count, 1, 3, 1);
      d.suppOn = !!c.suppOn;
    } else if (type === 'match') {
      d.left = strArr(c.left, d.left);
      d.right = strArr(c.right, d.right);
      if (!d.left.length) d.left = ['', ''];
      if (!d.right.length) d.right = ['', ''];
      if (d.left.length !== d.right.length) {
        const n = Math.max(2, Math.min(d.left.length, d.right.length));
        while (d.left.length < n) d.left.push('');
        while (d.right.length < n) d.right.push('');
        d.left = d.left.slice(0, n);
        d.right = d.right.slice(0, n);
      }
      const n = d.left.length;
      d.leftImages = normImgArr(c.leftImages, n);
      d.rightImages = normImgArr(c.rightImages, n);
      d.hasKey = !!c.hasKey;
      d.allowWrong = c.allowWrong !== false;
      let key = Array.isArray(c.key) ? c.key.map(function (x) { return parseInt(x, 10); }) : [];
      if (key.length !== n) key = d.left.map(function (_, i) { return i; });
      const used = {};
      const fixed = key.map(function (x) {
        if (Number.isInteger(x) && x >= 0 && x < n && !used[x]) { used[x] = 1; return x; }
        return -1;
      });
      for (let i = 0; i < n; i++) {
        if (fixed[i] < 0) {
          for (let j = 0; j < n; j++) if (!used[j]) { used[j] = 1; fixed[i] = j; break; }
        }
      }
      d.key = fixed;
    } else if (type === 'order') {
      d.items = strArr(c.items, d.items);
      if (d.items.length < 2) d.items = ['', ''];
      const n = d.items.length;
      d.itemImages = normImgArr(c.itemImages, n);
      d.hasKey = !!c.hasKey;
      d.ruleText = String(c.ruleText || '').slice(0, 120);
      let ko = Array.isArray(c.keyOrder) ? c.keyOrder.map(function (x) { return parseInt(x, 10); }) : [];
      if (!isPerm(ko, n)) ko = d.items.map(function (_, i) { return i; });
      d.keyOrder = ko;
    } else if (type === 'rquestion') {
      /* 反问现在从问心历史记录抽；旧题卡保留的 pools 只作历史兜底，不再在界面里选 */
      if (Array.isArray(c.pools) && c.pools.length) d.pools = c.pools.map(String);
      d.count = clampInt(c.count, 1, 3, 1);
    } else if (type === 'blank') {
      d.template = typeof c.template === 'string' ? c.template : d.template;
      const n = blankCount(d.template);
      const bl = Array.isArray(c.blanks) ? c.blanks : [];
      d.blanks = [];
      for (let i = 0; i < Math.max(1, n); i++) {
        const b = bl[i] && typeof bl[i] === 'object' ? bl[i] : {};
        d.blanks.push({ pool: String(b.pool || defaultSinglePool()), count: clampInt(b.count, 1, 3, 1) });
      }
      d.suppOn = !!c.suppOn;
      d.suppPool = String(c.suppPool || defaultSinglePool());
    } else if (type === 'judge') {
      d.options = strArr(c.options, d.options);
      if (d.options.length < 2) d.options = d.options.concat(['是', '不是']).slice(0, 2);
      d.optionImages = normImgArr(c.optionImages, d.options.length);
      d.keyOn = !!c.keyOn;
      d.keyIdx = clampInt(c.keyIdx, 0, Math.max(0, d.options.length - 1), 0);
      d.fixedKey = !!c.fixedKey && d.keyOn;
      d.suppOn = !!c.suppOn;
      d.suppPool = String(c.suppPool || defaultSinglePool());
    } else if (type === 'vote') {
      d.options = strArr(c.options, d.options);
      if (d.options.length < 2) d.options = ['', '', ''];
      d.optionImages = normImgArr(c.optionImages, d.options.length);
      d.votesPerPerson = clampInt(c.votesPerPerson, 1, 3, 1);
      d.allowRepeat = !!c.allowRepeat;
      d.userJoins = !!c.userJoins;
      d.showPct = c.showPct !== false;
      d.revealStep = c.revealStep !== false;
    } else if (type === 'relay') {
      d.roundsPerPerson = clampInt(c.roundsPerPerson, 1, 5, d.roundsPerPerson);
      d.allowRepeat = !!c.allowRepeat;
      d.fixedOrder = c.fixedOrder !== false;
      d.userJoins = c.userJoins === undefined ? d.userJoins : !!c.userJoins;
    }
    return d;
  }
  /* 切换题型时尽量带走上一题型里同义/通用的填写内容，不把选项文字清空 */
  const OPTION_TYPES = { single: 1, multi: 1, judge: 1, vote: 1 };
  function convertConfig(prevType, nextType, prev) {
    const next = defaultConfig(nextType);
    const old = prev && typeof prev === 'object' ? prev : {};
    function hasOptions(arr) {
      return Array.isArray(arr) && arr.some(function (x) { return String(x == null ? '' : x).trim(); });
    }
    if (OPTION_TYPES[prevType] && OPTION_TYPES[nextType] && hasOptions(old.options)) {
      const opts = old.options.map(function (x) { return String(x == null ? '' : x); });
      while (opts.length < 2) opts.push('');
      next.options = opts.slice(0, 50);
      next.optionImages = normImgArr(old.optionImages, next.options.length);
      if (nextType === 'single') {
        if (typeof old.allowOther === 'boolean') next.allowOther = old.allowOther;
        if (typeof old.otherText === 'string' && old.otherText.trim()) next.otherText = old.otherText;
      }
      if (nextType === 'multi') {
        const filled = opts.filter(function (x) { return x.trim(); }).length || opts.length;
        next.max = Math.max(1, Math.min(filled, 2));
      }
    }
    if (('suppOn' in next) && ('suppOn' in old)) {
      next.suppOn = !!old.suppOn;
      if (('suppPool' in next) && old.suppPool) next.suppPool = String(old.suppPool);
    }
    if (Array.isArray(next.pools) && Array.isArray(old.pools) && old.pools.length) {
      next.pools = old.pools.map(String);
    }
    if (nextType === 'blank') {
      if (typeof old.template === 'string' && old.template.trim()) next.template = old.template;
      if (Array.isArray(old.blanks) && old.blanks.length) next.blanks = clone(old.blanks);
    }
    return normalizeConfig(nextType, next);
  }

  /* ---------------- 本地数据 ---------------- */
  function normWeights(w) {
    const out = {};
    Object.keys(DEFAULT_WEIGHTS).forEach(function (k) {
      const n = Number(w && w[k]);
      out[k] = isFinite(n) && n >= 0 ? n : DEFAULT_WEIGHTS[k];
    });
    return out;
  }
  function normReply(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const mode = r.mode === 'fixed' ? 'fixed' : 'random';
    const unit = r.unit === 'min' ? 'min' : 's';
    const maxAllowed = unit === 'min' ? 1440 : 3600;
    function clampV(v, fb) {
      const n = Number(v);
      if (!isFinite(n)) return fb;
      return Math.max(0, Math.min(maxAllowed, Math.round(n * 100) / 100));
    }
    const fixed = clampV(r.fixed, DEFAULT_REPLY.fixed);
    let min = clampV(r.min, DEFAULT_REPLY.min);
    let max = clampV(r.max, DEFAULT_REPLY.max);
    if (max < min) max = min;
    return { mode: mode, unit: unit, min: min, max: max, fixed: fixed };
  }
  function normBackCfg(raw) {
    const b = raw && typeof raw === 'object' ? raw : {};
    function pct(v, fb) {
      const n = Number(v);
      if (!isFinite(n)) return fb;
      return Math.max(0, Math.min(100, Math.round(n)));
    }
    const gapMin = Math.max(1, Math.min(1440, Math.round(Number(b.gapMin)) || DEFAULT_BACK.gapMin));
    return {
      on: b.on !== false,
      afterPct: pct(b.afterPct, DEFAULT_BACK.afterPct),
      echoPct: pct(b.echoPct, DEFAULT_BACK.echoPct),
      gapOn: !!b.gapOn,
      gapMin: gapMin,
      lastAt: Math.max(0, Number(b.lastAt) || 0)
    };
  }
  function replySummary(r) {
    const u = r.unit === 'min' ? '分钟' : '秒';
    return r.mode === 'fixed'
      ? ('固定 ' + r.fixed + ' ' + u)
      : ('随机 ' + r.min + ' ~ ' + r.max + ' ' + u);
  }
  function replyDelayMs() {
    const r = normReply(DATA.reply);
    const mult = r.unit === 'min' ? 60000 : 1000;
    if (r.mode === 'fixed') return Math.max(0, Math.round(r.fixed * mult));
    const lo = Math.min(r.min, r.max);
    const hi = Math.max(r.min, r.max);
    const v = lo + Math.random() * (hi - lo);
    return Math.max(0, Math.round(v * mult));
  }
  function syncParticipants(s) {
    const out = [];
    (s.invites || []).forEach(function (it) {
      if (it && it.status === 'accepted' && it.name) out.push({ id: it.id, name: it.name });
    });
    s.participants = out;
  }
  function normInvite(it, fallbackAt) {
    const status = (it && (it.status === 'accepted' || it.status === 'rejected' || it.status === 'idle')) ? it.status : 'idle';
    return {
      id: (it && it.id) || uid('c'),
      name: String((it && it.name) || '联系人').trim().slice(0, 16) || '联系人',
      status: status,
      builtin: !!(it && it.builtin),
      at: Number(it && it.at) || fallbackAt,
      decidedAt: Number(it && it.decidedAt) || 0
    };
  }
  const normedSessions = new WeakSet();
  function ensureSession(s) {
    if (!s || typeof s !== 'object') return;
    if (normedSessions.has(s)) return;
    if (!Array.isArray(s.questions)) s.questions = [];
    if (!Array.isArray(s.participants)) s.participants = [];
    const baseAt = Number(s.createdAt) || Date.now();
    if (Array.isArray(s.invites)) {
      const seen = {};
      s.invites = s.invites.filter(function (it) {
        if (!it || typeof it !== 'object' || !it.name) return false;
        const nm = String(it.name).trim().slice(0, 16);
        if (!nm || seen[nm]) return false;
        seen[nm] = 1;
        return true;
      }).map(function (it) { return normInvite(it, baseAt); });
    } else {
      /* 旧房间没有邀请名单：原本的 participants 直接视为已同意入座 */
      s.invites = (s.participants || []).map(function (p) {
        return normInvite({ id: p.id, name: p.name, status: 'accepted', builtin: p.id === 'peer', at: baseAt, decidedAt: baseAt }, baseAt);
      });
    }
    syncParticipants(s);
    s.answers = (s.answers && typeof s.answers === 'object') ? s.answers : {};
    s.userAnswers = (s.userAnswers && typeof s.userAnswers === 'object') ? s.userAnswers : {};
    s.relay = (s.relay && typeof s.relay === 'object') ? s.relay : {};
    s.recent = (s.recent && typeof s.recent === 'object') ? s.recent : {};
    s.relayOrder = (s.relayOrder && typeof s.relayOrder === 'object') ? s.relayOrder : {};
    if (s.mode !== 'together') s.mode = 'oneByOne';
    if (s.status !== 'done') s.status = 'active';
    s.createdAt = Number(s.createdAt) || Date.now();
    s.completedAt = Number(s.completedAt) || 0;
    s.savedAt = Number(s.savedAt) || 0;
    s.questions.forEach(function (q) {
      if (!q || typeof q !== 'object') return;
      if (!q.id) q.id = uid('q');
      if (!TYPE_INFO[q.type]) q.type = 'single';
      q.text = String(q.text == null ? '' : q.text);
      if (q.images !== undefined) q.images = cleanImgRefs(q.images, MAX_Q_IMGS);
      q.config = normalizeConfig(q.type, q.config);
      if (!q.createdAt) q.createdAt = inferQuestionTime(s, q);
    });
    normedSessions.add(s);
  }
  function loadDataFor(cid) {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object' && cid !== 'ta') {
      const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
      raw = map && map[cid] ? map[cid] : null;
    }
    const base = { v: 1, sessions: [], roomId: '', weights: normWeights(null), suppPct: DEFAULT_SUPP_PCT, reply: normReply(null), back: normBackCfg(null), lastPools: {} };
    if (!raw || typeof raw !== 'object') return base;
    if (Array.isArray(raw.sessions)) {
      raw.sessions.forEach(function (s) { if (s && typeof s === 'object' && s.id) { ensureSession(s); base.sessions.push(s); } });
    }
    base.roomId = typeof raw.roomId === 'string' ? raw.roomId : '';
    base.weights = normWeights(raw.weights);
    const sp = Number(raw.suppPct);
    base.suppPct = isFinite(sp) && sp >= 0 && sp <= 100 ? sp : DEFAULT_SUPP_PCT;
    base.reply = normReply(raw.reply);
    base.back = normBackCfg(raw.back);
    base.lastPools = sanitizePoolMemo(raw.lastPools);
    if (Array.isArray(raw.lastTextPools)) {
      const rk = base.roomId || 'main';
      if (!base.lastPools[rk]) base.lastPools[rk] = {};
      if (!Array.isArray(base.lastPools[rk].text)) base.lastPools[rk].text = normTextPools(raw.lastTextPools);
    }
    return base;
  }
  let dataRev = 0;
  let roomOrderCache = { rev: -1, arr: [], idx: {} };
  let rqCache = { rev: -1, val: false };
  let dataCid = activeCid();
  let DATA = loadDataFor(dataCid);
  dataRev++;
  function saveData() {
    dataRev++;
    try {
      /* 写回 DATA 所加载的那位联系人，不在切联系人过程中被 activeCid 带偏 */
      const cid = dataCid;
      let doc = {};
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (raw && typeof raw === 'object') doc = raw;
      } catch (e) {}
      const out = JSON.parse(JSON.stringify(DATA));
      delete out.byContact;
      if (cid === 'ta') {
        Object.keys(doc).forEach(function (k) { if (k !== 'byContact') delete doc[k]; });
        Object.keys(out).forEach(function (k) { doc[k] = out[k]; });
      } else {
        if (!doc.byContact || typeof doc.byContact !== 'object') doc.byContact = {};
        doc.byContact[cid] = out;
      }
      localStorage.setItem(KEY, JSON.stringify(doc));
      return true;
    } catch (e) { H.toast('没有保存上，请稍后再试', 3000); return false; }
  }
  function findSession(id) {
    return (DATA.sessions || []).filter(function (s) { return s && s.id === id; })[0] || null;
  }

  /* ---------------- 身份 / 头像 ---------------- */
  /* 一次渲染里会画很多头像 / 取很多次名字：identity.get 每次都会 parse 整套外观并整理头像库，
     全列表逐条调用会直接把页面拖慢；这里缓存一份，身份 / 联系人变化时再失效。 */
  let identCache = null;
  function invalidateIdent() { identCache = null; }
  function identGet() {
    if (identCache) return identCache;
    try { identCache = H.identity ? H.identity.get('sms') : null; } catch (e) { identCache = null; }
    return identCache;
  }
  function meName() { const v = identGet(); return (v && String(v.me || '').trim()) || '用户'; }
  function peerName() { const v = identGet(); return (v && String(v.peer || '').trim()) || '联系人'; }
  function avaFor(p) {
    if (!p) return '';
    const v = identGet();
    if (!v) return '';
    if (p.id === 'me') return v.meAvatar || '';
    if (p.id === 'peer') return v.peerAvatar || '';
    return '';
  }
  function avaHtml(p, size) {
    const src = avaFor(p);
    const cls = 'wx-ava' + (size ? ' ' + size : '');
    if (src) return '<span class="' + cls + '" style="background-image:url(\'' + esc(src) + '\')" aria-hidden="true"></span>';
    const ch = esc(String((p && p.name) || '·').trim().slice(0, 1) || '·');
    return '<span class="' + cls + ' wx-ava-let" aria-hidden="true">' + ch + '</span>';
  }
  function meAvaHtml() { return avaHtml({ id: 'me', name: meName() }, 'sm'); }
  function avatarsStack(s, max) {
    const ps = (s && s.participants) || [];
    const lim = max || 4;
    const shown = ps.slice(0, lim).map(function (p) { return avaHtml(p, 'xs'); }).join('');
    const more = ps.length > lim ? '<i class="wx-ava-more">+' + (ps.length - lim) + '</i>' : '';
    return '<span class="wx-ava-stack">' + shown + more + '</span>';
  }
  function tableSceneHtml(room) {
    const me = { id: 'me', name: meName() };
    const ps = (room && Array.isArray(room.participants)) ? room.participants : [];
    const seats = ps.length
      ? '<span class="wx-table-seat seat-peer">' + avaHtml(ps[0], 'md') + (ps.length > 1 ? '<span class="wx-table-more">+' + (ps.length - 1) + '</span>' : '') + '</span>'
      : '<span class="wx-table-seat seat-peer wx-table-ghost"><i>＋</i><em>等入座</em></span>';
    return '<div class="wx-table-scene" aria-hidden="true">' +
      '<span class="wx-room-spark sp1"></span><span class="wx-room-spark sp2"></span><span class="wx-room-spark sp3"></span>' +
      '<div class="wx-table-glow"></div>' +
      '<span class="wx-table-seat seat-me">' + avaHtml(me, 'md') + '</span>' +
      seats +
      '<span class="wx-table-card"><i>?</i><b></b></span>' +
      '<span class="wx-table-top"></span>' +
      '<span class="wx-table-leg"></span>' +
    '</div>';
  }
  function dateBadgeHtml(ts) {
    const d = new Date(ts || Date.now());
    return '<span class="wx-datebadge"><b>' + d.getDate() + '</b><em>' + (d.getMonth() + 1) + '月</em></span>';
  }

  /* ---------------- 字卡库读取 ---------------- */
  function chatMaterialId() {
    try {
      const c = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return (c && c.profile && c.profile.id) || 'ta';
    } catch (e) { return 'ta'; }
  }
  function textPools() {
    if (!MAT) return [];
    const out = [], seen = {};
    function add(p, group) {
      if (!p || seen[p.path]) return;
      const kind = p.kind || 'text';
      if (kind !== 'text') return;
      const label = String(MAT.pathLabel ? MAT.pathLabel(p.path) : p.path);
      const short = label.indexOf(' · ') >= 0 ? label.split(' · ').pop() : label;
      seen[p.path] = 1;
      out.push({ path: p.path, label: short, full: label, group: group });
    }
    /* 只列问心可用的聊天文字卡：自行添加的主字卡 / 颜文字 / emoji 归「自行添加字卡」；
       表情包 / 图片 / 语音 / 拍一拍 / 触碰类不是文字回答，不列进来 */
    try {
      (MAT.categories('cards') || []).forEach(function (p) {
        if (!QUESTION_CARD_PATHS[p.path]) return;
        add(p, '自行添加字卡');
      });
    } catch (e) {}
    return out;
  }
  function poolLabel(path) {
    const p = textPools().filter(function (x) { return x.path === path; })[0];
    if (p) return p.group + ' · ' + p.label;
    if (MAT && MAT.pathLabel) return MAT.pathLabel(path);
    return String(path || '');
  }
  function poolAvailable(path) {
    if (!path || !MAT || !MAT.pool) return [];
    let list = [];
    try { list = MAT.pool(chatMaterialId(), path) || []; } catch (e) { list = []; }
    const out = [], seen = {};
    list.forEach(function (it) {
      const t = String(it && (typeof it === 'string' ? it : (it.text || it.title || '')) || '').trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      out.push(t);
    });
    return out;
  }
  function collectCards(paths, fallback) {
    const out = [], seen = {};
    (Array.isArray(paths) ? paths : [paths]).forEach(function (p) {
      poolAvailable(p).forEach(function (t) { if (!seen[t]) { seen[t] = 1; out.push(t); } });
    });
    if (fallback && !out.length) {
      poolAvailable(FALLBACK_POOL).forEach(function (t) { if (!seen[t]) { seen[t] = 1; out.push(t); } });
    }
    return out;
  }

  /* ---------------- 反问：从问心历史记录里抽题 ----------------
     和序字卡「提问」的反问同一口径：历史记录里你写过的题卡默认都可以被联系人抽来反问，
     每道题可取消勾选「可反问」（q.backOn=false）。抽中时把题面里配置过的联系人名换成
     「你」、我的名字换成「我」（和序字卡 backSay 相同思路，只换 2 字以上的真名）。 */
  function swapBackNames(text) {
    let s = String(text == null ? '' : text);
    const v = identGet();
    if (!v) return s;
    const peer = String(v.peer || '').trim();
    const me = String(v.me || '').trim();
    const pairs = [];
    if (peer.length >= 2 && peer !== '你' && peer !== '我' && peer !== '联系人') pairs.push({ from: peer, to: '你' });
    if (me.length >= 2 && me !== '你' && me !== '我' && me !== '用户' && me !== peer) pairs.push({ from: me, to: '我' });
    pairs.sort(function (a, b) { return b.from.length - a.from.length; });
    pairs.forEach(function (p) { s = s.split(p.from).join(p.to); });
    return s;
  }
  const BACK_TYPES = { single: 1, multi: 1, text: 1, blank: 1, judge: 1 };
  function canBeBacked(q) {
    if (!q || q.backQuestion || q.askedBy === 'peer') return false;
    if (!BACK_TYPES[q.type]) return false;
    return !!String(q.text == null ? '' : q.text).trim();
  }
  function historyQuestionPool(excludeQid) {
    const out = [], seen = {};
    (DATA.sessions || []).forEach(function (s) {
      if (!s || s.deleted || !Array.isArray(s.questions)) return;
      s.questions.forEach(function (q) {
        if (!q || q.id === excludeQid || !canBeBacked(q)) return;
        if (q.backOn === false) return;
        const t = swapBackNames(String(q.text).replace(/\s+/g, ' ').trim());
        if (!t || seen[t]) return;
        seen[t] = 1;
        out.push(t);
      });
    });
    return out;
  }
  function backPoolQuestions(excludeQid) {
    const out = [];
    (DATA.sessions || []).forEach(function (s) {
      if (!s || s.deleted || !Array.isArray(s.questions)) return;
      s.questions.forEach(function (q) {
        if (!q || q.id === excludeQid || !canBeBacked(q)) return;
        if (q.backOn === false) return;
        out.push(q);
      });
    });
    return out;
  }
  function makeBackQuestion(srcQ) {
    if (!srcQ || !canBeBacked(srcQ)) return null;
    const type = srcQ.type;
    if (!TYPE_INFO[type]) return null;
    const text = swapBackNames(String(srcQ.text || '').replace(/\s+/g, ' ').trim()).slice(0, 120);
    if (!text) return null;
    let cfg = {};
    try { cfg = clone(normalizeConfig(type, srcQ.config || {})); } catch (e) { cfg = {}; }
    return {
      id: uid('q'),
      text: text,
      images: cleanImgRefs(srcQ.images, MAX_Q_IMGS),
      type: type,
      config: cfg,
      createdAt: Date.now(),
      backQuestion: true,
      askedBy: 'peer',
      sourceQid: String(srcQ.id || ''),
      userFirst: true
    };
  }
  function pendingBackQuestion(s) {
    if (!s || !Array.isArray(s.questions)) return null;
    for (let i = 0; i < s.questions.length; i++) {
      const q = s.questions[i];
      if (!q || !q.backQuestion) continue;
      const ua = s.userAnswers && s.userAnswers[q.id];
      if (!(ua && ua.done)) return q;
    }
    return null;
  }
  function backGapOk(cfg) {
    if (!cfg || !cfg.gapOn) return true;
    const last = Number(cfg.lastAt) || 0;
    if (!last) return true;
    return Date.now() - last >= cfg.gapMin * 60000;
  }
  function spawnBackQuestion(s, srcQ) {
    const q = makeBackQuestion(srcQ);
    if (!q) return null;
    s.questions.push(q);
    const cfg = normBackCfg(DATA.back);
    cfg.lastAt = Date.now();
    DATA.back = cfg;
    saveData();
    try { if (H && H.toast) H.toast((peerName() || '联系人') + ' 反问你：' + trunc(q.text, 24), 2400); } catch (e) {}
    return q;
  }
  function maybeEchoBackQuestion(s, currentQ) {
    const cfg = normBackCfg(DATA.back);
    if (!cfg.on || cfg.echoPct <= 0) return null;
    if (!currentQ || currentQ.backQuestion) return null;
    if (pendingBackQuestion(s)) return null;
    if (!backGapOk(cfg)) return null;
    if (Math.random() * 100 >= cfg.echoPct) return null;
    let src = null;
    if (Math.random() * 100 < 50) src = currentQ;
    else {
      const pool = backPoolQuestions(currentQ.id);
      if (pool.length) src = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!src) src = currentQ;
    return spawnBackQuestion(s, src);
  }
  function maybeBackAfterAnswer(s, currentQ) {
    const cfg = normBackCfg(DATA.back);
    if (!cfg.on || cfg.afterPct <= 0) return null;
    if (!currentQ || currentQ.backQuestion) return null;
    if (pendingBackQuestion(s)) return null;
    if (!backGapOk(cfg)) return null;
    if (Math.random() * 100 >= cfg.afterPct) return null;
    const pool = backPoolQuestions(currentQ.id);
    if (!pool.length) return null;
    return spawnBackQuestion(s, pool[Math.floor(Math.random() * pool.length)]);
  }
  function questionFullyAnswered(s, q) {
    const ps = (s && s.participants) || [];
    if (!ps.length) return false;
    const map = (s.answers && s.answers[q.id]) || {};
    return ps.every(function (p) { return !!map[p.id]; });
  }
  function hasRquestionCard() {
    if (rqCache.rev !== dataRev) {
      rqCache = {
        rev: dataRev,
        val: (DATA.sessions || []).some(function (s) {
          return s && Array.isArray(s.questions) && s.questions.some(function (q) { return q && q.type === 'rquestion'; });
        })
      };
    }
    return rqCache.val;
  }
  function findQuestionAnywhere(qid) {
    let hit = null;
    (DATA.sessions || []).forEach(function (s) {
      if (hit || !s || !Array.isArray(s.questions)) return;
      s.questions.forEach(function (q) { if (!hit && q && q.id === qid) hit = q; });
    });
    return hit;
  }
  function backPickHtml(q) {
    if (!canBeBacked(q)) return '';
    const on = q.backOn !== false;
    return '<label class="wx-backpick' + (on ? ' on' : '') + '" title="允许联系人在反问时抽到这道题">' +
      '<input type="checkbox" data-wx-backon="' + esc(q.id) + '"' + (on ? ' checked' : '') + '>' +
      '<span>可反问</span></label>';
  }
  /* 单个字卡分类的默认值（填空 / 补充回答）：挑第一本有卡的，新用户也能直接抽；按互动室的记忆在 applySavedPools 里覆盖 */
  function defaultSinglePool() {
    for (let i = 0; i < DEFAULT_CARD_POOLS.length; i++) {
      if (poolAvailable(DEFAULT_CARD_POOLS[i]).length) return DEFAULT_CARD_POOLS[i];
    }
    return DEFAULT_CARD_POOLS[0] || FALLBACK_POOL;
  }

  /* ---------------- 随机小工具 ---------------- */
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function sampleDistinct(arr, k) { return shuffle(arr).slice(0, Math.min(Math.max(0, k), arr.length)); }
  function sampleWithRep(arr, k) {
    const out = [];
    for (let i = 0; i < k; i++) out.push(pickOne(arr));
    return out;
  }
  function weightedPickIndex(weights) {
    let total = 0;
    weights.forEach(function (w) { total += Math.max(0, w); });
    if (total <= 0) return 0;
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= Math.max(0, weights[i]);
      if (r < 0) return i;
    }
    return weights.length - 1;
  }
  /* 「有趣」完全走代码规则：标点 / emoji / 短词 / 特殊词加权，不读语义 */
  function funWeight(text) {
    const s = String(text == null ? '' : text);
    let w = 1;
    if (/[？！?!…~～]/.test(s)) w += 1.4;
    if (/[\uD83C-\uDBFF][\uDC00-\uDFFF]/.test(s)) w += 1.2;
    if (/其他|随便|都行|不知道|看心情|算了/.test(s)) w += 0.8;
    if (s.length <= 2) w += 0.7;
    if (s.length >= 10) w += 0.5;
    return w;
  }
  function trunc(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n) + '…' : s;
  }
  function qBrief(q, n) {
    const t = String(q && q.text || '').trim();
    if (t) return trunc(t, n || 34);
    return (q && Array.isArray(q.images) && q.images.length) ? '图片题卡' : '';
  }

  /* ---------------- 题型选项 / 内容取值 ---------------- */
  function effectiveOptionEntries(q) {
    const cfg = q.config || {};
    const raw = Array.isArray(cfg.options) ? cfg.options : [];
    const imgs = Array.isArray(cfg.optionImages) ? cfg.optionImages : [];
    const out = [], seen = {};
    raw.forEach(function (x, ri) {
      const t = String(x == null ? '' : x).trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      out.push({ text: t, img: imgs[ri] || '' });
    });
    if (q.type === 'single' && cfg.allowOther) {
      const other = String(cfg.otherText == null ? '其他' : cfg.otherText).trim() || '其他';
      if (!seen[other]) { seen[other] = 1; out.push({ text: other, img: '' }); }
    }
    return out;
  }
  function effectiveOptions(q) {
    return effectiveOptionEntries(q).map(function (e) { return e.text; });
  }
  function pairEntries(q) {
    const c = q.config || {};
    const mapSide = function (textKey, imgKey) {
      const arr = Array.isArray(c[textKey]) ? c[textKey] : [];
      const imgs = Array.isArray(c[imgKey]) ? c[imgKey] : [];
      const out = [];
      arr.forEach(function (x, i) {
        const t = String(x == null ? '' : x).trim();
        if (t) out.push({ text: t, img: imgs[i] || '' });
      });
      return out;
    };
    return { left: mapSide('left', 'leftImages'), right: mapSide('right', 'rightImages') };
  }
  function pairConfig(q) {
    const pe = pairEntries(q);
    return { left: pe.left.map(function (e) { return e.text; }), right: pe.right.map(function (e) { return e.text; }) };
  }
  function orderEntries(q) {
    const c = q.config || {};
    const arr = Array.isArray(c.items) ? c.items : [];
    const imgs = Array.isArray(c.itemImages) ? c.itemImages : [];
    const out = [];
    arr.forEach(function (x, i) {
      const t = String(x == null ? '' : x).trim();
      if (t) out.push({ text: t, img: imgs[i] || '' });
    });
    return out;
  }
  function orderItems(q) {
    return orderEntries(q).map(function (e) { return e.text; });
  }

  /* ---------------- 回答行为抽取 ---------------- */
  function recentArr(s, pid) {
    if (!s.recent || typeof s.recent !== 'object') s.recent = {};
    if (!Array.isArray(s.recent[pid])) s.recent[pid] = [];
    return s.recent[pid];
  }
  function allowedBehaviors(s, q) {
    let keys = (ALLOWED[q.type] || ['normal']).slice();
    const cfg = q.config || {};
    if (q.type === 'multi') {
      const opts = effectiveOptions(q);
      if (!cfg.allowAll || !opts.length || (Number(cfg.max) || 0) < opts.length) {
        keys = keys.filter(function (k) { return k !== 'all'; });
      }
    }
    if (q.type === 'match') {
      if (cfg.hasKey && !cfg.allowWrong) {
        keys = keys.filter(function (k) { return k === 'normal' || k === 'hesitate' || k === 'earnest'; });
      }
    }
    if (q.type === 'judge') {
      const opts = effectiveOptions(q);
      if (cfg.fixedKey && cfg.keyOn) keys = keys.filter(function (k) { return k === 'normal' || k === 'hesitate' || k === 'earnest'; });
      if (opts.length < 2) keys = keys.filter(function (k) { return k !== 'reverse'; });
    }
    if (q.type === 'single') {
      if (effectiveOptions(q).length < 2) keys = keys.filter(function (k) { return k !== 'reverse' && k !== 'naughty'; });
    }
    if (q.type === 'vote') {
      const opts = effectiveOptions(q);
      if (opts.length < 2) keys = keys.filter(function (k) { return k !== 'reverse'; });
    }
    return keys.length ? keys : ['normal'];
  }
  function chooseBehavior(s, q, pid) {
    const keys = allowedBehaviors(s, q);
    const weights = Object.assign({}, DEFAULT_WEIGHTS, DATA.weights || {});
    const recent = recentArr(s, pid);
    const ws = keys.map(function (k) {
      let w = Math.max(0, Number(weights[k] == null ? DEFAULT_WEIGHTS[k] : weights[k]) || 0);
      const used = recent.filter(function (x) { return x === k; }).length;
      if (used > 0) w *= Math.pow(RECENT_FACTOR, used);
      return w;
    });
    const behavior = keys[weightedPickIndex(ws)] || 'normal';
    recent.push(behavior);
    while (recent.length > RECENT_N) recent.shift();
    return behavior;
  }

  /* ---------------- 答案生成（只从既有内容里抽） ---------------- */
  function pickCounts(s, qid, optionCount) {
    const counts = new Array(optionCount).fill(0);
    const map = s.answers[qid] || {};
    Object.keys(map).forEach(function (pid) {
      const a = map[pid];
      if (!a || !Array.isArray(a.picks)) return;
      a.picks.forEach(function (i) { if (i >= 0 && i < optionCount) counts[i]++; });
    });
    return counts;
  }
  function suppPoolsFor(q) {
    if (q.type === 'text') return (Array.isArray(q.config.pools) && q.config.pools.length) ? q.config.pools : [FALLBACK_POOL];
    return [q.config.suppPool || FALLBACK_POOL];
  }
  function maybeSupplement(s, q) {
    if (!SUPP_TYPES[q.type] || !q.config.suppOn) return null;
    const pct = Number(DATA.suppPct == null ? DEFAULT_SUPP_PCT : DATA.suppPct) || 0;
    if (pct <= 0) return null;
    if (Math.random() * 100 >= pct) return null;
    const cards = collectCards(suppPoolsFor(q), false);
    if (!cards.length) return null;
    return pickOne(cards);
  }
  function makeAnswer(s, q, behavior) {
    const cfg = q.config || {};
    const type = q.type;
    const ans = { behavior: behavior, at: Date.now() };
    if (type === 'single') {
      const opts = effectiveOptions(q);
      let idx = randInt(0, Math.max(0, opts.length - 1));
      if (behavior === 'naughty') {
        idx = weightedPickIndex(opts.map(funWeight));
      } else if (behavior === 'reverse') {
        const counts = pickCounts(s, q.id, opts.length);
        let best = -1, bestScore = Infinity;
        for (let i = 0; i < opts.length; i++) {
          if (opts.length > 1 && i === idx) continue;
          const score = counts[i] + Math.random() * 0.4;
          if (score < bestScore) { bestScore = score; best = i; }
        }
        if (best >= 0) idx = best;
      }
      ans.picks = [idx];
    } else if (type === 'multi') {
      const opts = effectiveOptions(q);
      const n = opts.length;
      const min = Math.max(1, Math.min(parseInt(cfg.min, 10) || 1, n));
      const max = Math.max(min, Math.min(parseInt(cfg.max, 10) || min, n));
      const k0 = randInt(min, max);
      const idxAll = opts.map(function (_, i) { return i; });
      let picks;
      if (behavior === 'all' && cfg.allowAll && max >= n) {
        picks = idxAll.slice();
      } else if (behavior === 'reverse') {
        const base = sampleDistinct(idxAll, k0);
        const others = idxAll.filter(function (i) { return base.indexOf(i) < 0; });
        const same = base.slice();
        const k = Math.max(min, Math.min(max, k0));
        picks = sampleDistinct(others, Math.min(k, others.length));
        if (picks.length < k) picks = picks.concat(sampleDistinct(same, k - picks.length));
        if (picks.length === base.length && picks.every(function (x, i) { return x === base[i]; }) && n > k) {
          picks = sampleDistinct(idxAll, k);
        }
      } else if (behavior === 'random' && min < max) {
        let k = k0, tries = 0;
        while (k === k0 && tries++ < 8) k = randInt(min, max);
        picks = sampleDistinct(idxAll, k);
      } else if (behavior === 'naughty') {
        const avail = idxAll.slice();
        picks = [];
        while (picks.length < k0 && avail.length) {
          const ws = avail.map(function (i) { return funWeight(opts[i]); });
          const pos = weightedPickIndex(ws);
          picks.push(avail.splice(pos, 1)[0]);
        }
      } else {
        picks = sampleDistinct(idxAll, k0);
      }
      ans.picks = picks.slice().sort(function (a, b) { return a - b; });
    } else if (type === 'text' || type === 'rquestion') {
      const pools = (Array.isArray(cfg.pools) && cfg.pools.length) ? cfg.pools : [FALLBACK_POOL];
      let cards;
      if (type === 'rquestion') {
        cards = historyQuestionPool(q.id);
        /* 旧版反问题卡曾用 pools 存「反问字卡」：历史为空时仍可兜底，老数据不至于抽空 */
        if (!cards.length && Array.isArray(cfg.pools) && cfg.pools.length) cards = collectCards(cfg.pools, true);
      } else {
        cards = collectCards(pools, true);
      }
      if (!cards.length) {
        ans.cards = [type === 'rquestion' ? '（问心历史记录里还没有可反问的题卡）' : '（所选字卡分类里没有可用字卡）'];
        return ans;
      }
      const maxCount = Math.max(1, Math.min(3, parseInt(cfg.count, 10) || 1));
      let count = maxCount;
      if (behavior === 'random' && maxCount > 1) count = randInt(1, maxCount);
      let picked;
      if (behavior === 'naughty') {
        const avail = cards.slice();
        picked = [];
        while (picked.length < count && avail.length) {
          const idx = weightedPickIndex(avail.map(funWeight));
          picked.push(avail.splice(idx, 1)[0]);
        }
        if (!picked.length && cards.length) picked = [pickOne(cards)];
      } else {
        picked = sampleDistinct(cards, count);
        if (!picked.length && cards.length) picked = [cards[0]];
      }
      ans.cards = picked || [];
    } else if (type === 'match') {
      const pc = pairConfig(q);
      const n = Math.max(1, pc.left.length);
      const identity = pc.left.map(function (_, i) { return i; });
      const key = (Array.isArray(cfg.key) && cfg.key.length === n) ? cfg.key.slice() : identity;
      let pairs;
      if (behavior === 'random') {
        pairs = shuffle(identity);
        if (n > 1 && cfg.hasKey && pairs.every(function (x, i) { return x === key[i]; })) pairs = shuffle(identity);
      } else if (behavior === 'naughty') {
        if (cfg.hasKey && !cfg.allowWrong) {
          pairs = key.slice();
        } else {
          pairs = shuffle(identity);
          if (n > 1 && cfg.hasKey && pairs.every(function (x, i) { return x === key[i]; })) {
            pairs = identity.map(function (_, i) { return (i + 1) % n; });
          }
          if (n > 1 && cfg.hasKey && !cfg.allowWrong) pairs = key.slice();
        }
      } else if (cfg.hasKey) {
        pairs = key.slice();
      } else {
        pairs = shuffle(identity);
        if (n > 1 && pairs.every(function (x, i) { return x === identity[i]; })) pairs = identity.map(function (_, i) { return (i + 1) % n; });
      }
      ans.pairs = pairs;
    } else if (type === 'order') {
      const items = orderItems(q);
      const n = Math.max(1, items.length);
      const idxAll = items.map(function (_, i) { return i; });
      const key = (Array.isArray(cfg.keyOrder) && isPerm(cfg.keyOrder, n)) ? cfg.keyOrder.slice() : idxAll.slice();
      let order;
      if (behavior === 'reverse') {
        order = (cfg.hasKey ? key.slice() : shuffle(idxAll)).reverse();
      } else if (behavior === 'random') {
        order = shuffle(idxAll);
        if (n > 1 && order.every(function (x, i) { return x === key[i]; })) order = shuffle(idxAll);
      } else if (behavior === 'naughty') {
        if (cfg.hasKey) {
          order = key.slice();
          if (n > 1) { const t = order[0]; order[0] = order[1]; order[1] = t; }
        } else {
          order = shuffle(idxAll);
          if (n > 1 && order.every(function (x, i) { return x === idxAll[i]; })) {
            const t = order[0]; order[0] = order[1]; order[1] = t;
          }
        }
      } else {
        order = cfg.hasKey ? key.slice() : shuffle(idxAll);
      }
      ans.order = order;
    } else if (type === 'blank') {
      const n = Math.max(1, blankCount(cfg.template || ''));
      const blanksCfg = Array.isArray(cfg.blanks) ? cfg.blanks : [];
      const blanks = [];
      for (let i = 0; i < n; i++) {
        const bc = blanksCfg[i] || {};
        const cards = collectCards([bc.pool || FALLBACK_POOL], true);
        let count = Math.max(1, Math.min(3, parseInt(bc.count, 10) || 1));
        if (behavior === 'random' && count > 1) count = randInt(1, count);
        let picked;
        if (behavior === 'naughty') {
          const avail = cards.slice();
          picked = [];
          while (picked.length < count && avail.length) {
            const idx = weightedPickIndex(avail.map(funWeight));
            picked.push(avail.splice(idx, 1)[0]);
          }
          if (!picked.length && cards.length) picked = [cards[0]];
        } else {
          picked = sampleDistinct(cards, count);
          if (!picked.length && cards.length) picked = [cards[0]];
        }
        blanks.push(picked || []);
      }
      ans.blanks = blanks;
    } else if (type === 'judge') {
      const opts = effectiveOptions(q);
      const n = Math.max(1, opts.length);
      const keyIdx = cfg.keyOn ? Math.max(0, Math.min(n - 1, parseInt(cfg.keyIdx, 10) || 0)) : -1;
      let idx = randInt(0, n - 1);
      if (behavior === 'reverse') {
        const forbidden = cfg.keyOn ? keyIdx : idx;
        const cand = [];
        for (let i = 0; i < n; i++) if (n <= 1 || i !== forbidden) cand.push(i);
        idx = cand.length ? pickOne(cand) : idx;
      } else if (behavior === 'naughty') {
        idx = weightedPickIndex(opts.map(funWeight));
      } else if (behavior === 'random') {
        idx = randInt(0, n - 1);
      } else if (cfg.fixedKey && cfg.keyOn) {
        idx = keyIdx;
      }
      ans.picks = [idx];
    } else if (type === 'vote') {
      const opts = effectiveOptions(q);
      const n = Math.max(1, opts.length);
      const idxAll = opts.map(function (_, i) { return i; });
      let k = Math.max(1, Math.min(3, parseInt(cfg.votesPerPerson, 10) || 1));
      if (!cfg.allowRepeat) k = Math.min(k, n);
      let picks;
      if (behavior === 'naughty') {
        if (cfg.allowRepeat) {
          picks = [];
          for (let i = 0; i < k; i++) picks.push(weightedPickIndex(opts.map(funWeight)));
        } else {
          const avail = idxAll.slice();
          picks = [];
          while (picks.length < k && avail.length) {
            const pos = weightedPickIndex(avail.map(function (i) { return funWeight(opts[i]); }));
            picks.push(avail.splice(pos, 1)[0]);
          }
        }
      } else if (behavior === 'reverse') {
        const base = cfg.allowRepeat ? sampleWithRep(idxAll, k) : sampleDistinct(idxAll, k);
        if (k === 1) {
          const cand = idxAll.filter(function (i) { return n <= 1 || i !== base[0]; });
          picks = [cand.length ? pickOne(cand) : base[0]];
        } else {
          const baseSet = {};
          base.forEach(function (i) { baseSet[i] = 1; });
          const others = idxAll.filter(function (i) { return !baseSet[i]; });
          picks = others.length >= k ? sampleDistinct(others, k) : sampleDistinct(idxAll, k);
        }
      } else {
        picks = cfg.allowRepeat ? sampleWithRep(idxAll, k) : sampleDistinct(idxAll, k);
      }
      ans.picks = picks;
    }
    if (SUPP_TYPES[type]) {
      const supp = maybeSupplement(s, q);
      if (supp) ans.supplement = supp;
    }
    return ans;
  }

  /* ---------------- 接龙 ---------------- */
  function relayState(s, q) {
    if (!s.relay[q.id] || typeof s.relay[q.id] !== 'object') s.relay[q.id] = { entries: [], wrapped: false };
    if (!Array.isArray(s.relay[q.id].entries)) s.relay[q.id].entries = [];
    return s.relay[q.id];
  }
  function relayOrderFor(s, q) {
    const ids = (s.participants || []).map(function (p) { return p.id; });
    if (q.config.fixedOrder) return ids;
    if (!Array.isArray(s.relayOrder[q.id])) s.relayOrder[q.id] = shuffle(ids);
    const stored = s.relayOrder[q.id].filter(function (id) { return ids.indexOf(id) >= 0; });
    const extra = ids.filter(function (id) { return stored.indexOf(id) < 0; });
    return stored.concat(extra);
  }
  function relayTotal(s, q) {
    const slots = (s.participants || []).length + (q.config.userJoins ? 1 : 0);
    return slots * Math.max(1, parseInt(q.config.roundsPerPerson, 10) || 1);
  }
  /* 字词接龙：只比较首尾字（忽略标点、空格与大小写），不需要理解语义 */
  function chainCore(raw) {
    return String(raw == null ? '' : raw).replace(/[^0-9A-Za-z\u4e00-\u9fff]/g, '').toLowerCase();
  }
  function chainFirst(raw) {
    const t = chainCore(raw);
    return t ? t.charAt(0) : '';
  }
  function chainLast(raw) {
    const t = chainCore(raw);
    return t ? t.charAt(t.length - 1) : '';
  }
  function relayLastText(s, q) {
    const st = relayState(s, q);
    return st.entries.length ? String(st.entries[st.entries.length - 1].text || '') : String(q.text || '');
  }
  function relayNeedChar(s, q) {
    return chainLast(relayLastText(s, q));
  }
  /* 接龙内置词库：直接读系统预设词卡（首尾相接），不受字卡库开关 / 自行添加影响 */
  function relayCards() {
    let list = [];
    try {
      if (MAT && MAT.relayWords) list = MAT.relayWords() || [];
      else if (MAT && MAT.builtin) list = MAT.builtin('import.接龙') || [];
    } catch (e) { list = []; }
    const out = [], seen = {};
    list.forEach(function (x) {
      const t = String(typeof x === 'string' ? x : (x && (x.text || x.title || x.name)) || '').trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      out.push(t);
    });
    return out;
  }
  function drawRelayCard(s, q, behavior, forceAny) {
    const st = relayState(s, q);
    const cards = relayCards();
    if (!cards.length) return { ok: false, empty: true, need: '' };
    const need = relayNeedChar(s, q);
    const used = {};
    if (!q.config.allowRepeat) {
      st.entries.forEach(function (e) { if (e && !e.isUser && e.text) used[e.text] = 1; });
    }
    let avail = cards.filter(function (c) { return !used[c]; });
    if (!avail.length) { avail = cards.slice(); st.wrapped = true; }
    function pickFrom(list) {
      if (!list.length) return '';
      if (behavior === 'naughty') return list[weightedPickIndex(list.map(funWeight))];
      return pickOne(list);
    }
    if (forceAny || !need) {
      return { ok: true, text: pickFrom(avail), need: need, broken: false };
    }
    let matched = avail.filter(function (c) { return chainFirst(c) === need; });
    if (!matched.length && !q.config.allowRepeat) {
      const reuse = cards.filter(function (c) { return chainFirst(c) === need; });
      if (reuse.length) { matched = reuse; st.wrapped = true; }
    }
    if (!matched.length) return { ok: false, need: need };
    return { ok: true, text: pickFrom(matched), need: need, broken: false };
  }

  /* ---------------- 流程推导 ---------------- */
  function findParticipant(s, pid) {
    return (s.participants || []).filter(function (p) { return p.id === pid; })[0] || { id: pid, name: pid };
  }
  function questionNeedsUserFirst(s, q) {
    if (q && (q.backQuestion || q.askedBy === 'peer')) return true;
    if (q.userFirst === true) return true;
    if (q.userFirst === false) return false;
    if (!s.allowUserFirst) return false;
    const map = s.answers[q.id] || {};
    return !(s.participants || []).some(function (p) { return map[p.id]; });
  }
  const nextStepCache = new WeakMap();
  function nextStep(s) {
    const hit = s && typeof s === 'object' ? nextStepCache.get(s) : null;
    if (hit && hit.rev === dataRev) return hit.val;
    const val = computeNextStep(s);
    if (s && typeof s === 'object') nextStepCache.set(s, { rev: dataRev, val: val });
    return val;
  }
  function computeNextStep(s) {
    for (let qi = 0; qi < s.questions.length; qi++) {
      const q = s.questions[qi];
      if (q && (q.backQuestion || q.askedBy === 'peer')) {
        const ua = s.userAnswers[q.id];
        if (!(ua && ua.done)) return { kind: 'user', qi: qi, qid: q.id, back: true };
        continue;
      }
      if (q.type === 'relay') {
        const st = relayState(s, q);
        const total = relayTotal(s, q);
        if (st.entries.length < total) {
          const order = relayOrderFor(s, q);
          const slots = order.length + (q.config.userJoins ? 1 : 0);
          const idx = st.entries.length;
          const pos = idx % slots;
          const round = Math.floor(idx / slots) + 1;
          if (q.config.userJoins && pos === 0) return { kind: 'relayUser', qi: qi, qid: q.id, round: round };
          const pid = order[pos - (q.config.userJoins ? 1 : 0)] || order[0];
          return { kind: 'relayContact', qi: qi, qid: q.id, pid: pid, round: round };
        }
        continue;
      }
      const needUser = (q.type === 'vote' && q.config.userJoins) || questionNeedsUserFirst(s, q);
      const ua = s.userAnswers[q.id];
      if (needUser && !(ua && ua.done)) return { kind: 'user', qi: qi, qid: q.id };
      const map = s.answers[q.id] || {};
      const missing = (s.participants || []).filter(function (p) { return !map[p.id]; });
      if (missing.length) {
        if (s.mode === 'together') return { kind: 'batch', qi: qi, qid: q.id, pids: missing.map(function (p) { return p.id; }) };
        return { kind: 'contact', qi: qi, qid: q.id, pid: missing[0].id };
      }
    }
    return null;
  }
  function progressOf(s) {
    let done = 0, total = 0;
    (s.questions || []).forEach(function (q) {
      if (q && (q.backQuestion || q.askedBy === 'peer')) {
        total += 1;
        const ub = s.userAnswers && s.userAnswers[q.id];
        if (ub && ub.done) done++;
        return;
      }
      if (q.type === 'relay') {
        const t = relayTotal(s, q);
        total += t;
        done += Math.min(t, relayState(s, q).entries.length);
        return;
      }
      total += (s.participants || []).length;
      const map = s.answers[q.id] || {};
      (s.participants || []).forEach(function (p) { if (map[p.id]) done++; });
      if ((q.type === 'vote' && q.config.userJoins) || questionNeedsUserFirst(s, q)) total += 1;
      const ua = s.userAnswers[q.id];
      if (ua && ua.done) done++;
    });
    return { done: done, total: total };
  }
  function finishSession(s) {
    if (s.status === 'done') return;
    s.status = 'done';
    s.completedAt = Date.now();
    if (!s.savedAt) s.savedAt = s.completedAt;
    saveData();
  }
  function resetSession(s) {
    s.status = 'active';
    s.completedAt = 0;
    s.savedAt = 0;
    s.answers = {};
    s.userAnswers = {};
    s.relay = {};
    s.recent = {};
    s.relayOrder = {};
  }

  /* ---------------- 结果展示文字 ---------------- */
  function supplementHtml(ans) {
    return ans && ans.supplement ? '<div class="wx-supp"><span>' + SUPPLEMENT_LABEL + '</span>' + esc(ans.supplement) + '</div>' : '';
  }
  function fillTemplateHtml(template, blanks) {
    const parts = String(template || '').split(/([_＿]{2,})/);
    let bi = 0;
    return parts.map(function (part) {
      if (/^[_＿]{2,}$/.test(part)) {
        const arr = blanks[bi];
        bi++;
        return '<span class="wx-fill">' + esc((Array.isArray(arr) ? arr : []).join('，') || '____') + '</span>';
      }
      return esc(part);
    }).join('');
  }
  function fillPlain(q, ans) {
    const blanks = Array.isArray(ans.blanks) ? ans.blanks : [];
    return blanks.map(function (arr) { return (Array.isArray(arr) ? arr : []).join('，'); }).join(' / ');
  }
  function behaviorTag(q, ans) {
    if (!ans) return '';
    const map = BEHAVIOR_LABEL[q.type] || {};
    let txt = map[ans.behavior] || '';
    if (ans.supplement) txt = txt ? txt + ' · 补充回答' : '补充回答';
    return txt ? '<span class="wx-btag">' + esc(txt) + '</span>' : '';
  }
  function pickedChipHtml(entry) {
    const e = entry || { text: '—', img: '' };
    return '<span class="wx-chip picked' + (e.img ? ' has-img' : '') + '">' +
      (e.img ? imgTag(e.img, 'wx-chip-img', '选项图片') : '') +
      '<span>' + esc(e.text) + '</span></span>';
  }
  function cueHtml(q, ans) {
    const type = q.type;
    const cfg = q.config || {};
    if (type === 'single' || type === 'multi' || type === 'judge' || type === 'vote') {
      const entries = effectiveOptionEntries(q);
      const picks = Array.isArray(ans.picks) ? ans.picks : [];
      const entryAt = function (i) { return entries[i] || { text: '—', img: '' }; };
      const chips = (type === 'single' || type === 'judge')
        ? pickedChipHtml(entryAt(picks[0]))
        : picks.map(function (i) { return pickedChipHtml(entryAt(i)); }).join('');
      let extra = '';
      if (type === 'judge' && cfg.keyOn) {
        const keyIdx = Math.max(0, Math.min(entries.length - 1, parseInt(cfg.keyIdx, 10) || 0));
        const hit = picks.length === 1 && picks[0] === keyIdx;
        extra = '<span class="wx-mark ' + (hit ? 'ok' : 'no') + '">' + (hit ? '✓ 与标准答案一致' : '✗ 与标准答案不一致') + '</span>';
      }
      return '<div class="wx-cue"><div class="wx-chips">' + chips + '</div>' + extra + supplementHtml(ans) + '</div>';
    }
    if (type === 'text' || type === 'rquestion') {
      const cards = Array.isArray(ans.cards) ? ans.cards : [];
      return '<div class="wx-cue">' + cards.map(function (t) { return '<div class="wx-cardline">' + esc(t) + '</div>'; }).join('') + supplementHtml(ans) +
        (type === 'rquestion' ? '<p class="wx-cue-note">从问心历史记录里抽出的问题</p>' : '') + '</div>';
    }
    if (type === 'blank') {
      return '<div class="wx-cue"><div class="wx-filled">' + fillTemplateHtml(cfg.template || '', Array.isArray(ans.blanks) ? ans.blanks : []) + '</div>' + supplementHtml(ans) + '</div>';
    }
    if (type === 'match') {
      const pe = pairEntries(q);
      const pairs = Array.isArray(ans.pairs) ? ans.pairs : [];
      const key = Array.isArray(cfg.key) ? cfg.key : [];
      const hasKey = !!cfg.hasKey;
      const cellHtml = function (e, cls) {
        const item = e || { text: '', img: '' };
        return '<span class="' + cls + (item.img ? ' has-img' : '') + '">' +
          (item.img ? imgTag(item.img, 'wx-pairimg', '选项图片') : '') +
          '<span>' + esc(item.text || '') + '</span></span>';
      };
      const rows = pairs.map(function (r, i) {
        const hit = hasKey && key[i] === r;
        return '<div class="wx-pairrow">' + cellHtml(pe.left[i], 'wx-pairl') + '<i class="wx-pairline"></i>' + cellHtml(pe.right[r], 'wx-pairr') +
          (hasKey ? '<em class="wx-mark ' + (hit ? 'ok' : 'no') + '">' + (hit ? '✓' : '✗') + '</em>' : '') + '</div>';
      }).join('');
      return '<div class="wx-cue"><div class="wx-pairs">' + rows + '</div>' +
        (hasKey ? '<p class="wx-cue-note">' + (pairs.length && pairs.every(function (r, i) { return key[i] === r; }) ? '与预设配对一致' : '与预设配对有差异') + '</p>'
          : '<p class="wx-cue-note">随机配对，不设对错</p>') + '</div>';
    }
    if (type === 'order') {
      const entries = orderEntries(q);
      const order = Array.isArray(ans.order) ? ans.order : [];
      const key = Array.isArray(cfg.keyOrder) ? cfg.keyOrder : [];
      const hasKey = !!cfg.hasKey;
      const rows = order.map(function (it, pos) {
        const hit = hasKey && key[pos] === it;
        const e = entries[it] || { text: '', img: '' };
        return '<div class="wx-orderrow"><span class="wx-orderno">' + (pos + 1) + '</span><span class="wx-ordertext">' +
          (e.img ? imgTag(e.img, 'wx-orderimg', '选项图片') : '') + '<span>' + esc(e.text) + '</span></span>' +
          (hasKey ? '<em class="wx-mark ' + (hit ? 'ok' : 'no') + '">' + (hit ? '✓' : '✗') + '</em>' : '') + '</div>';
      }).join('');
      const allHit = hasKey && order.length === key.length && order.every(function (x, i) { return x === key[i]; });
      return '<div class="wx-cue"><div class="wx-orderlist">' + rows + '</div>' +
        (hasKey ? '<p class="wx-cue-note">' + (allHit ? '与标准顺序一致' : '与标准顺序不一致') + '</p>' : '<p class="wx-cue-note">随机排列，不设对错</p>') + '</div>';
    }
    if (type === 'vote') {
      const entries = effectiveOptionEntries(q);
      const picks = Array.isArray(ans.picks) ? ans.picks : [];
      return '<div class="wx-cue"><div class="wx-chips">' + picks.map(function (i) { return pickedChipHtml(entries[i] || { text: '', img: '' }); }).join('') + '</div></div>';
    }
    return '<div class="wx-cue"></div>';
  }
  function userAnswerCueHtml(q, ua) {
    if (q.type === 'single' || q.type === 'multi' || q.type === 'judge' || q.type === 'vote') {
      const entries = effectiveOptionEntries(q);
      const picks = Array.isArray(ua.picks) ? ua.picks : [];
      return '<div class="wx-cue"><div class="wx-chips">' + picks.map(function (i) { return pickedChipHtml(entries[i] || { text: '', img: '' }); }).join('') + '</div></div>';
    }
    const text = String(ua.text || '');
    return '<div class="wx-cue">' +
      (text ? '<div class="wx-cardline">' + esc(text) + '</div>' : '') +
      imgListHtml(ua.images, 'wx-ansimgs', '回答图片') + '</div>';
  }
  function userAnswerPlain(q, ua) {
    if (q.type === 'single' || q.type === 'multi' || q.type === 'judge' || q.type === 'vote') {
      const opts = effectiveOptions(q);
      return (ua.picks || []).map(function (i) { return opts[i] || ''; }).filter(Boolean).join('、');
    }
    const txt = String(ua.text || '').trim();
    const n = Array.isArray(ua.images) ? ua.images.length : 0;
    return txt + (n ? (txt ? ' ' : '') + '[图片×' + n + ']' : '');
  }
  function tallyVote(s, q) {
    const options = effectiveOptions(q);
    const counts = options.map(function () { return 0; });
    const map = s.answers[q.id] || {};
    (s.participants || []).forEach(function (p) {
      const a = map[p.id];
      if (!a || !Array.isArray(a.picks)) return;
      a.picks.forEach(function (i) { if (i >= 0 && i < counts.length) counts[i]++; });
    });
    const ua = s.userAnswers[q.id];
    if (ua && ua.done && !ua.skipped && Array.isArray(ua.picks)) {
      ua.picks.forEach(function (i) { if (i >= 0 && i < counts.length) counts[i]++; });
    }
    let total = 0;
    counts.forEach(function (c) { total += c; });
    let max = 0;
    counts.forEach(function (c) { if (c > max) max = c; });
    const winners = [];
    if (max > 0) counts.forEach(function (c, i) { if (c === max) winners.push(i); });
    return { options: options, counts: counts, total: total, winners: winners, tie: winners.length > 1 };
  }
  function tallyHtml(q, t) {
    function pct(i) { return t.total ? Math.round(t.counts[i] / t.total * 100) : 0; }
    const entries = effectiveOptionEntries(q);
    const rows = t.options.map(function (label, i) {
      const win = t.winners.indexOf(i) >= 0 && t.total > 0;
      const p = pct(i);
      const e = entries[i] || { text: label, img: '' };
      return '<div class="wx-tallyrow' + (win ? ' win' : '') + '">' +
        '<span class="wx-tallylabel">' + (e.img ? imgTag(e.img, 'wx-tallyimg', '选项图片') : '') +
          '<span>' + esc(e.text) + (win ? '<em>' + (t.tie ? '并列' : '最高') + '</em>' : '') + '</span></span>' +
        '<span class="wx-tallybar"><i' + (q.config.revealStep ? ' data-wx-pct="' + p + '" style="width:0%"' : ' style="width:' + p + '%"') + '></i></span>' +
        '<span class="wx-tallynum">' + t.counts[i] + ' 票' + (q.config.showPct ? ' · ' + p + '%' : '') + '</span>' +
      '</div>';
    }).join('');
    let res;
    if (!t.total) res = '还没有票数';
    else if (t.tie) res = '平票：' + t.winners.map(function (i) { return t.options[i]; }).join('、') + '（并列，不强行决定胜者）';
    else res = '票数最高：' + t.options[t.winners[0]] + '（' + t.counts[t.winners[0]] + ' 票）';
    return '<div class="wx-tally"><div class="wx-tally-head"><b>投票结果</b><span>共 ' + t.total + ' 票</span></div>' + rows +
      '<p class="wx-tally-res">' + esc(res) + '</p></div>';
  }
  function animateTally(root) {
    if (!root) return;
    const fills = root.querySelectorAll('[data-wx-pct]');
    if (!fills.length) return;
    if (reduceMotion()) {
      Array.prototype.forEach.call(fills, function (el) { el.style.width = el.getAttribute('data-wx-pct') + '%'; });
      return;
    }
    const apply = function () {
      Array.prototype.forEach.call(fills, function (el, i) {
        el.style.transitionDelay = (i * 90) + 'ms';
        el.style.width = el.getAttribute('data-wx-pct') + '%';
      });
    };
    requestAnimationFrame(function () { requestAnimationFrame(apply); });
  }
  function summaryOf(s) {
    if (!s || !Array.isArray(s.questions) || !s.questions.length) return '';
    const q = s.questions[0];
    try {
      if (q.type === 'relay') {
        const st = relayState(s, q);
        if (!st.entries.length) return '接龙尚未开始';
        return '接龙 ' + st.entries.length + '/' + relayTotal(s, q) + ' 条：' + trunc(st.entries.map(function (e) { return e.text; }).join(' → '), 46);
      }
      if (q.type === 'vote') {
        const t = tallyVote(s, q);
        if (!t.total) return '还没有投票';
        if (t.tie && t.winners.length > 1) return '平票：' + t.winners.map(function (i) { return t.options[i]; }).join('、');
        return '最高票：' + t.options[t.winners[0]] + '（' + t.counts[t.winners[0]] + ' 票）';
      }
      const opts = effectiveOptions(q);
      const map = s.answers[q.id] || {};
      const parts = [];
      (s.participants || []).forEach(function (p) {
        const a = map[p.id];
        if (!a) return;
        let txt = '';
        if (q.type === 'single' || q.type === 'multi' || q.type === 'judge') {
          txt = (a.picks || []).map(function (i) { return opts[i] == null ? '' : opts[i]; }).filter(Boolean).join('、');
        } else if (q.type === 'text' || q.type === 'rquestion') {
          txt = (a.cards || []).join(' / ');
        } else if (q.type === 'blank') {
          txt = fillPlain(q, a);
        } else if (q.type === 'match') {
          const pc = pairConfig(q);
          txt = (a.pairs || []).map(function (r, i) { return (pc.left[i] || '') + '—' + (pc.right[r] || ''); }).join('，');
        } else if (q.type === 'order') {
          const items = orderItems(q);
          txt = (a.order || []).map(function (i) { return items[i]; }).filter(Boolean).join(' → ');
        }
        if (txt) parts.push((p.name || '联系人') + '：' + txt);
      });
      const ua = s.userAnswers[q.id];
      if (ua && ua.done && !ua.skipped && q.type !== 'vote') parts.push('我：' + userAnswerPlain(q, ua));
      if (parts.length) return trunc(parts.join('；'), 60);
      if (s.questions.length > 1) return '共 ' + s.questions.length + ' 道题';
      return '尚未作答';
    } catch (e) { return ''; }
  }

  /* ---------------- 视图切换 / 清理 ---------------- */
  let draft = null;
  let optBulk = {};
  let feedAsc = false;
  let composeMode = false;
  let runToken = 0;
  let activeRoot = null;
  let activeTab = 'home';
  let recordFilter = 'all';
  let recordState = RK.createState();
  let archiveReturn = 'rooms';
  /* 长列表一次只画一页，避免几百条记录 / 题卡一次性塞进 DOM 把手机拖卡 */
  const REC_PAGE = 40;
  const ROOM_FEED_PAGE = 40;
  const ARCHIVE_PAGE = 40;
  let recordLimit = REC_PAGE;
  let recordSig = '';
  let feedLimit = ROOM_FEED_PAGE;
  let archiveLimit = ARCHIVE_PAGE;
  let archiveSid = '';
  function cancelRun() { runToken++; }
  function alive(token, root) {
    return token === runToken && !!root && root.isConnected && root === activeRoot;
  }
  function navHtml(tab) {
    return '<nav class="wx-nav" aria-label="问心导航">' +
      '<button type="button" data-wx-tab="home"' + (tab === 'home' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-wenxin"/></svg><span>互动室</span></button>' +
      '<button type="button" data-wx-tab="records"' + (tab === 'records' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-history"/></svg><span>记录</span></button>' +
      '<button type="button" data-wx-tab="settings"' + (tab === 'settings' ? ' class="on"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-settings"/></svg><span>设置</span></button>' +
    '</nav>';
  }
  let lastWenxinEl = null;
  function swap(el, html, keepScroll, opts) {
    const oldScroll = el.querySelector('.wx-scroll');
    const top = keepScroll && oldScroll ? oldScroll.scrollTop : 0;
    const showNav = !(opts && opts.nav === false);
    const tab = (opts && opts.tab) || activeTab;
    lastWenxinEl = el;
    el.innerHTML = '<div class="pg-wenxin wx-root wx-app">' +
      '<div class="wx-scroll">' + contactBarHtml('wx-cid') + html + '</div>' +
      (showNav ? navHtml(tab) : '') +
    '</div>';
    const root = el.firstElementChild;
    activeRoot = root;
    hydrateImgs(root);
    const sc = root.querySelector('.wx-scroll');
    if (sc) sc.scrollTop = top;
    root.addEventListener('click', function (e) {
      const cb = e.target && e.target.closest ? e.target.closest('[data-wx-cid]') : null;
      if (cb) {
        if (switchContact(cb.dataset.wxCid)) {
          dataCid = activeCid();
          DATA = loadDataFor(dataCid);
          dataRev++;
          invalidateIdent();
          ensureSessions();
          showHome(el);
        }
        return;
      }
      if (!showNav) return;
      const b = e.target && e.target.closest ? e.target.closest('[data-wx-tab]') : null;
      if (!b) return;
      e.preventDefault();
      const t = b.dataset.wxTab;
      if (t === 'home') showHome(el);
      else if (t === 'records') showRecords(el);
      else if (t === 'settings') showSettings(el);
    });
    return root;
  }
  function sleepAlive(ms, token, root) {
    return new Promise(function (res) {
      setTimeout(function () { res(alive(token, root)); }, ms);
    });
  }

  /* ---------------- 固定互动室（主界面） ---------------- */
  function qTime(q) {
    return (q && (q.createdAt || q.answeredAt)) || 0;
  }
  function inferQuestionTime(s, q) {
    if (q && q.createdAt) return q.createdAt;
    let min = 0;
    const map = s && s.answers && s.answers[q.id];
    if (map) Object.keys(map).forEach(function (pid) {
      const a = map[pid];
      if (a && a.at && (!min || a.at < min)) min = a.at;
    });
    const ua = s && s.userAnswers && s.userAnswers[q.id];
    if (ua && ua.at && (!min || ua.at < min)) min = ua.at;
    const rel = s && s.relay && s.relay[q.id];
    if (rel && Array.isArray(rel.entries)) rel.entries.forEach(function (en) {
      if (en && en.at && (!min || en.at < min)) min = en.at;
    });
    return min || Number(s && (s.completedAt || s.createdAt)) || Date.now();
  }
  function fmtWhen(ts) {
    if (!ts) return '';
    const d = new Date(ts), now = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) return '今天 ' + hm;
    if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) return '昨天 ' + hm;
    if (d.getFullYear() !== now.getFullYear()) return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function makeRoom(src) {
    const now = Date.now();
    const pn = peerName() || '联系人';
    const participants = [{ id: 'peer', name: pn }];
    const seen = { peer: 1 };
    ((src && Array.isArray(src.participants)) ? src.participants : []).forEach(function (p) {
      if (!p || !p.id || !p.name || p.id === 'peer' || seen[p.id]) return;
      seen[p.id] = 1;
      participants.push({ id: p.id, name: String(p.name).trim().slice(0, 16) || '联系人' });
    });
    return {
      id: uid('wx'), title: '', desc: '',
      createdAt: now, completedAt: 0, status: 'active', savedAt: 0,
      mode: (src && src.mode === 'together') ? 'together' : 'oneByOne',
      allowUserFirst: false, allowRetry: true,
      invites: participants.map(function (p) {
        return { id: p.id, name: p.name, status: 'accepted', builtin: p.id === 'peer', at: now, decidedAt: now };
      }),
      participants: participants,
      questions: [], answers: {}, userAnswers: {}, relay: {}, recent: {}, relayOrder: {}
    };
  }
  function createRoom(src) {
    const next = makeRoom(src || null);
    DATA.sessions.unshift(next);
    DATA.roomId = next.id;
    saveData();
    return next;
  }
  function syncMain(room) {
    const pn = peerName() || '联系人';
    room.participants = Array.isArray(room.participants) ? room.participants : [];
    let peer = null;
    room.participants.forEach(function (p) { if (p && p.id === 'peer') peer = p; });
    if (!peer) { peer = { id: 'peer', name: pn }; room.participants.unshift(peer); }
    peer.name = pn;
    const seen = {};
    room.participants = room.participants.filter(function (p) {
      if (!p || !p.id || !p.name) return false;
      const key = p.id === 'peer' ? 'peer' : String(p.name);
      if (seen[key]) return false;
      seen[key] = 1;
      return true;
    }).map(function (p) {
      return { id: p.id, name: p.id === 'peer' ? pn : String(p.name).trim().slice(0, 16) || '联系人' };
    });
    const baseAt = Number(room.createdAt) || Date.now();
    room.invites = room.participants.map(function (p) {
      return { id: p.id, name: p.name, status: 'accepted', builtin: p.id === 'peer', at: baseAt, decidedAt: baseAt };
    });
  }
  function ensureSessions() {
    if (!Array.isArray(DATA.sessions)) DATA.sessions = [];
    DATA.sessions = DATA.sessions.filter(function (s) { return s && typeof s === 'object' && s.id; });
    let changed = false;
    DATA.sessions.forEach(function (s) { ensureSession(s); });
    let cur = DATA.roomId ? DATA.sessions.filter(function (s) { return s.id === DATA.roomId; })[0] : null;
    if (!cur || cur.deleted || cur.status === 'done') {
      const actives = DATA.sessions.filter(function (s) { return !s.deleted && s.status !== 'done'; }).sort(function (a, b) {
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      cur = actives[0] || null;
      if (!cur) { cur = makeRoom(null); DATA.sessions.unshift(cur); }
      DATA.roomId = cur.id;
      changed = true;
    }
    if (changed) saveData();
    return cur;
  }
  function ensureRoomOrderCache() {
    if (roomOrderCache.rev === dataRev) return;
    const arr = DATA.sessions.slice().sort(function (a, b) {
      return (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id));
    });
    const idx = {};
    arr.forEach(function (s, i) { if (s && s.id) idx[s.id] = i + 1; });
    roomOrderCache = { rev: dataRev, arr: arr, idx: idx };
  }
  function roomOrder() {
    ensureRoomOrderCache();
    return roomOrderCache.arr.slice();
  }
  function roomIndex(s) {
    ensureRoomOrderCache();
    const i = s && s.id ? roomOrderCache.idx[s.id] : 0;
    return i || (roomOrderCache.arr.length + 1);
  }
  function roomLabel(s) {
    return '互动室 ' + roomIndex(s);
  }
  function ensureMain() {
    const main = ensureSessions();
    syncMain(main);
    ensureSession(main);
    syncMain(main);
    /* 多数时候题卡本来就有序：先线性扫一遍，只有真的乱序才排序 / 落盘 */
    const qs = main.questions;
    let ordered = true;
    for (let i = 1; i < qs.length; i++) {
      if (qTime(qs[i - 1]) > qTime(qs[i])) { ordered = false; break; }
    }
    if (!ordered) {
      const sorted = qs.map(function (q, i) { return { q: q, i: i }; }).sort(function (a, b) {
        return (qTime(a.q) - qTime(b.q)) || (a.i - b.i);
      }).map(function (x) { return x.q; });
      main.questions = sorted;
      saveData();
    }
    return main;
  }
  function roomPreviewHtml(room) {
    const n = (room.questions || []).length;
    return '<span class="wx-room-preview" aria-hidden="true">' +
      '<span class="wx-rp-card">?</span><span class="wx-rp-count">' + n + ' 条</span>' +
    '</span>';
  }
  function roomMiniPreviewHtml(room) {
    const n = (room.questions || []).length;
    return '<span class="wx-rvprev" aria-hidden="true">' +
      '<span class="wx-rvnum">' + roomIndex(room) + '</span>' +
      '<span class="wx-rvcnt">' + n + ' 条</span>' +
    '</span>';
  }
  function endAndNewRoom(el, room) {
    cancelRun();
    draft = null;
    composeMode = false;
    const qn = (room.questions || []).length;
    const msg = qn
      ? '当前互动室里的 ' + qn + ' 条记录会收进互动室列表，然后新开一间空的互动室。'
      : '当前互动室会收进互动室列表，然后新开一间空的互动室。';
    const startCid = dataCid;
    return Promise.resolve(H.confirm ? H.confirm('结束并新开互动室', msg, '结束并新开') : true).then(function (ok) {
      if (!ok) return;
      if (dataCid !== startCid) return; /* 弹窗期间切了联系人：别把新互动室建到另一位身上 */
      room.status = 'done';
      room.completedAt = Date.now();
      room.savedAt = room.completedAt;
      createRoom(room);
      H.toast('已结束当前互动室，并新开了一间');
      showRoom(el);
    });
  }

  /* ---------------- 问心首页（多互动室） ---------------- */
  function showHome(el) {
    cancelRun();
    composeMode = false;
    draft = null;
    activeTab = 'home';
    const room = ensureMain();
    const list = DATA.sessions.filter(function (s) { return !s.deleted; });
    const visibleSorted = roomOrder().filter(function (s) { return !s.deleted; });
    const curIdx = Math.max(1, visibleSorted.findIndex(function (s) { return s.id === room.id; }) + 1);
    const qn = (room.questions || []).length;
    const doneCount = list.filter(function (s) { return s.status === 'done'; }).length;
    const totalRecords = DATA.sessions.reduce(function (n, s) { return n + ((s.questions || []).length); }, 0);
    const pending = nextStep(room);
    const latestQ = (room.questions || []).slice().sort(function (a, b) { return qTime(b) - qTime(a); })[0];
    const latestTime = latestQ ? qTime(latestQ) : room.createdAt;
    const peopleText = (room.participants || []).map(function (p) { return p.name; }).join('、') || '还没有人入座';
    const html = '<div class="rp-sec rp-page wx-screen wx-home">' +
      '<div class="wx-head">' +
        '<span class="wx-room-kicker"><i></i>WENXIN · 问心</span>' +
        '<h1 class="wx-home-title">问心</h1>' +
        '<p class="wx-home-desc">一间互动室就是一张独立的桌子：写题卡、抽卡回答、留下互动记录。可以同时开多间，也可以结束当前这间、另开新的一桌。</p>' +
      '</div>' +
      '<button type="button" class="wx-current" data-wx-enter-room>' +
        roomPreviewHtml(room) +
        '<span class="wx-current-info">' +
          '<span class="wx-current-k">当前互动室 · 第 ' + curIdx + ' / ' + list.length + ' 间' + (pending ? ' · 有一张题卡没答完' : '') + '</span>' +
          '<b>' + esc(roomLabel(room)) + '</b>' +
          '<span class="wx-current-people">' + avatarsStack(room, 4) + '<span>' + esc(peopleText) + '</span></span>' +
          '<span class="wx-current-sub">' + qn + ' 条互动记录 · ' + esc(H.dayLabel(latestTime)) + '</span>' +
        '</span>' +
      '</button>' +
      '<div class="wx-create">' +
        '<button type="button" class="wx-create-btn" data-wx-enter-room><span>进入互动室</span><em>看记录 / 写一张题卡</em></button>' +
        '<button type="button" class="wx-create-btn" data-wx-quick-endnew><span>结束并新开</span><em>收好当前记录，另开一间</em></button>' +
      '</div>' +
      '<div class="wx-new-pair">' +
        '<button type="button" class="wx-home-new" data-wx-new-room><span>＋ 新开互动室</span><em>保留当前这间</em></button>' +
        '<button type="button" class="wx-home-new" data-wx-open-rooms><span>互动室列表</span><em>共 ' + list.length + ' 间 · 切换 / 回看</em></button>' +
      '</div>' +
      '<div class="wx-home-group"><h4><span>01</span>互动室记录</h4>' +
        '<div class="wx-links">' +
          '<button type="button" data-wx-enter-room><b>当前互动室</b><em>' + qn + ' 条</em></button>' +
          '<button type="button" data-wx-open-rooms><b>全部互动室</b><em>' + list.length + ' 间</em></button>' +
          '<button type="button" data-wx-tab="records"><b>历史记录</b><em>' + totalRecords + ' 条</em></button>' +
        '</div>' +
      '</div>' +
      '<p class="wx-footnote">所有互动室与记录只保存在这台设备的浏览器里，不会发送到普通聊天。回答来自题目选项、预设规则、字卡库或问心历史记录，不接 AI。</p>' +
    '</div>';
    const root = swap(el, html, false);
    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-enter-room]')) { showRoom(el); return; }
      if (t.closest('[data-wx-open-rooms]')) { showRooms(el); return; }
      if (t.closest('[data-wx-new-room]')) {
        cancelRun(); draft = null; composeMode = false;
        createRoom(room);
        H.toast('新开了一间互动室');
        showRoom(el);
        return;
      }
      if (t.closest('[data-wx-quick-endnew]')) { await endAndNewRoom(el, room); return; }
    });
  }

  /* ---------------- 互动室列表 ---------------- */
  function showRooms(el, keepScroll) {
    cancelRun();
    composeMode = false;
    draft = null;
    activeTab = 'home';
    if (!DATA.sessions.length) ensureSessions();
    const list = DATA.sessions.filter(function (s) { return !s.deleted; }).sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0) || String(b.id).localeCompare(String(a.id));
    });
    const rows = list.map(function (s) {
      const cur = s.id === DATA.roomId && s.status !== 'done';
      const done = s.status === 'done';
      const qn = (s.questions || []).length;
      const people = (s.participants || []).map(function (p) { return p.name; }).join('、') || '还没人入座';
      const latest = (s.questions || []).slice().sort(function (a, b) { return qTime(b) - qTime(a); })[0];
      const summary = latest ? qBrief(latest, 34) : (done ? '这间互动室没有留下题卡。' : '桌上还空着，点开写第一张题卡。');
      const when = done ? ('结束于 ' + H.dayLabel(s.completedAt || s.createdAt)) : ('创建于 ' + H.dayLabel(s.createdAt));
      return '<div class="wx-rvitem' + (cur ? ' current' : '') + '">' +
        '<button type="button" class="wx-rvopen" data-wx-room-open="' + esc(s.id) + '">' +
          roomMiniPreviewHtml(s) +
          '<span class="wx-rvinfo">' +
            '<span class="wx-rvrow"><b>' + esc(roomLabel(s)) + '</b>' +
              (cur ? '<em class="wx-rvtag">当前</em>' : '') +
              (done ? '<em class="wx-rvtag done">已结束</em>' : (cur ? '' : '<em class="wx-rvtag live">进行中</em>')) +
            '</span>' +
            '<span class="wx-rvsub">' + esc(people) + '</span>' +
            '<span class="wx-rvsub">' + qn + ' 条互动记录 · ' + esc(when) + '</span>' +
            '<span class="wx-rvsub wx-rvsum">' + esc(summary) + '</span>' +
          '</span>' +
        '</button>' +
        '<button type="button" class="wx-rvdel" data-wx-room-del="' + esc(s.id) + '">删除互动室</button>' +
      '</div>';
    }).join('');
    const html = '<div class="rp-sec rp-page wx-screen wx-rooms">' +
      '<button type="button" class="wx-back" data-wx-home>‹ 问心</button>' +
      '<div class="wx-head">' +
        '<span class="wx-room-kicker"><i></i>WENXIN · ROOMS</span>' +
        '<h2 class="wx-page-title">互动室列表</h2>' +
        '<p class="wx-home-desc">每间互动室独立保存题卡与记录；进行中的可切换为当前互动室，已结束的可点开回看或重新打开。</p>' +
      '</div>' +
      '<div class="wx-rvlist">' + (rows || '<div class="wx-empty">还没有互动室。回问心新开一间吧。</div>') + '</div>' +
    '</div>';
    const root = swap(el, html, !!keepScroll);
    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-home]')) { showHome(el); return; }
      const open = t.closest('[data-wx-room-open]');
      if (open) {
        const s = findSession(open.dataset.wxRoomOpen);
        if (!s || s.deleted) return;
        if (s.status === 'done') { archiveReturn = 'rooms'; showArchive(el, s); return; }
        cancelRun(); draft = null; composeMode = false;
        DATA.roomId = s.id;
        saveData();
        showRoom(el);
        return;
      }
      const del = t.closest('[data-wx-room-del]');
      if (del) {
        const s = findSession(del.dataset.wxRoomDel);
        if (!s) return;
        const qn = (s.questions || []).length;
        const msg = qn
          ? ('这间互动室会从互动室列表移除，但里面的 ' + qn + ' 条互动记录会保留在「记录」里，不会丢失。')
          : ('删除 ' + roomLabel(s) + '。');
        const delCid = dataCid;
        const ok = H.confirm ? await H.confirm('删除互动室', msg, '删除') : true;
        if (!ok) return;
        if (dataCid !== delCid) return;
        if (qn > 0) {
          s.deleted = true;
          s.deletedAt = Date.now();
          if (s.status !== 'done') { s.status = 'done'; s.completedAt = s.deletedAt; }
        } else {
          DATA.sessions = DATA.sessions.filter(function (x) { return x.id !== s.id; });
        }
        if (DATA.roomId === s.id) DATA.roomId = '';
        const visible = DATA.sessions.filter(function (x) { return !x.deleted; });
        const cur = DATA.roomId ? findSession(DATA.roomId) : null;
        if (!cur || cur.deleted || cur.status === 'done') {
          const act = visible.filter(function (x) { return x.status !== 'done'; }).sort(function (a, b) {
            return (b.createdAt || 0) - (a.createdAt || 0);
          })[0];
          if (act) DATA.roomId = act.id;
          else {
            const next = makeRoom(visible[0] || null);
            DATA.sessions.unshift(next);
            DATA.roomId = next.id;
          }
        }
        saveData();
        H.toast(qn > 0 ? '已删除互动室，历史记录已保留' : '已删除互动室');
        showRooms(el, true);
        return;
      }
    });
  }

  /* ---------------- 已结束互动室回看 ---------------- */
  function showArchive(el, s, keepScroll) {
    cancelRun();
    composeMode = false;
    draft = null;
    if (!s) { showRooms(el); return; }
    activeTab = archiveReturn === 'records' ? 'records' : 'home';
    if (!keepScroll || archiveSid !== s.id) { archiveSid = s.id; archiveLimit = ARCHIVE_PAGE; }
    ensureSession(s);
    const deleted = !!s.deleted;
    const questions = s.questions || [];
    const order = questions.map(function (q, i) { return { q: q, i: i }; }).sort(function (a, b) {
      return feedAsc
        ? ((qTime(a.q) - qTime(b.q)) || (a.i - b.i))
        : ((qTime(b.q) - qTime(a.q)) || (b.i - a.i));
    });
    const people = (s.participants || []).map(function (p) {
      return '<span class="wx-people-tag">' + avaHtml(p, 'sm') + '<span>' + esc(p.name) + '</span></span>';
    }).join('');
    const shownOrder = order.slice(0, Math.max(1, archiveLimit));
    const feed = shownOrder.length
      ? shownOrder.map(function (it) {
          return '<article class="wx-feed-item" data-wx-feed="' + esc(it.q.id) + '">' +
            renderResultQuestion(s, it.q, it.i) +
            '<div class="wx-feed-foot"><span class="wx-feed-when">' + esc(fmtWhen(qTime(it.q) || s.createdAt)) + '</span>' +
              '<span class="wx-feed-acts"><em class="wx-rv-readonly">' + (deleted ? '已删除互动室 · 只读' : '已结束 · 只读') + '</em></span></div>' +
          '</article>';
        }).join('') +
        (shownOrder.length < order.length
          ? '<button type="button" class="wx-feed-more" data-wx-archive-more>显示更多记录（还有 ' + (order.length - shownOrder.length) + ' 条）</button>'
          : '')
      : '<div class="wx-empty wx-feed-empty">这间互动室没有留下互动记录。</div>';
    const html = '<div class="rp-sec rp-page wx-screen wx-archive">' +
      '<div class="wx-room-topbar"><button type="button" class="wx-back" data-wx-rooms-back>‹ ' + (archiveReturn === 'records' ? '互动记录' : '互动室列表') + '</button>' +
        '<div class="wx-room-tools">' + (deleted ? '' : '<button type="button" class="wx-room-tool" data-wx-archive-reopen>重新打开</button>') + '</div></div>' +
      '<section class="wx-main-head wx-archive-head">' +
        '<div class="wx-main-top"><span class="wx-room-kicker"><i></i>WENXIN · ' + (deleted ? '已删除' : '已结束') + '</span></div>' +
        '<h1 class="wx-room-title">' + esc(roomLabel(s)) + '</h1>' +
        '<p class="wx-room-sub">' + (deleted
          ? ('这间互动室已被删除，但历史记录完整保留在这里，共 ' + questions.length + ' 条。')
          : ('这间互动室已于 ' + esc(H.dayLabel(s.completedAt || s.createdAt)) + ' 结束，共 ' + questions.length + ' 条互动记录。')) + '</p>' +
        '<div class="wx-people-row"><span class="wx-people-k">桌边的人</span>' + (people || '<span class="wx-people-tag">还没人入座</span>') + '</div>' +
      '</section>' +
      '<section class="wx-shelf wx-feed-shelf">' +
        '<div class="wx-shelf-head"><span class="wx-shelf-k">互动记录</span>' +
          '<span class="wx-shelf-tools"><em>' + questions.length + ' 条</em>' +
            (questions.length > 1 ? '<button type="button" class="wx-sort-btn" data-wx-sort aria-label="切换互动记录排序">' +
              '<i aria-hidden="true">' + (feedAsc ? '↑' : '↓') + '</i>' + (feedAsc ? '最早在前' : '最新在前') + '</button>' : '') +
          '</span></div>' +
        feed +
      '</section>' +
      '<div class="wx-new-pair' + (deleted ? ' single' : '') + '">' +
        (deleted ? '' : '<button type="button" class="wx-home-new" data-wx-archive-reopen><span>重新打开</span><em>回到这间继续写题卡</em></button>') +
        '<button type="button" class="wx-home-new" data-wx-archive-new><span>＋ 新开互动室</span><em>复制桌边的人，空白开始</em></button>' +
      '</div>' +
      '<p class="wx-footnote">' + (deleted
        ? '互动室已删除，但它的历史记录仍保存在「记录」里；需要新开一间时点上面的按钮。'
        : '已结束的互动室只读保存在本机；重新打开后会恢复为当前互动室。') + '</p>' +
    '</div>';
    const root = swap(el, html, !!keepScroll);
    root.addEventListener('click', function (e) {
      const t = e.target;
      if (t.closest('[data-wx-rooms-back]')) {
        if (archiveReturn === 'records') showRecords(el); else showRooms(el);
        return;
      }
      if (t.closest('[data-wx-sort]')) { archiveLimit = ARCHIVE_PAGE; feedAsc = !feedAsc; showArchive(el, s, true); return; }
      if (t.closest('[data-wx-archive-more]')) { archiveLimit += ARCHIVE_PAGE; showArchive(el, s, true); return; }
      if (t.closest('[data-wx-archive-reopen]')) {
        if (s.deleted) return;
        s.status = 'active'; s.completedAt = 0; s.savedAt = 0;
        DATA.roomId = s.id;
        saveData();
        H.toast('已重新打开 ' + roomLabel(s));
        showRoom(el);
        return;
      }
      if (t.closest('[data-wx-archive-new]')) {
        createRoom(s);
        H.toast('新开了一间互动室');
        showRoom(el);
      }
    });
  }

  /* ---------------- 全部互动记录（含已删除互动室） ---------------- */
  let allEntriesCache = { rev: -1, asc: null, list: null };
  function allRecordEntries() {
    if (allEntriesCache.rev === dataRev && allEntriesCache.asc === feedAsc && allEntriesCache.list) {
      return allEntriesCache.list;
    }
    const out = [];
    DATA.sessions.forEach(function (s) {
      if (!s || !Array.isArray(s.questions)) return;
      ensureSession(s);
      s.questions.forEach(function (q, i) {
        out.push({ s: s, q: q, i: i, t: qTime(q) || s.createdAt || s.completedAt || 0 });
      });
    });
    out.sort(function (a, b) {
      const d = feedAsc ? (a.t - b.t) : (b.t - a.t);
      return d || (feedAsc ? (a.i - b.i) : (b.i - a.i));
    });
    allEntriesCache = { rev: dataRev, asc: feedAsc, list: out };
    return out;
  }
  const recordFieldsCache = new WeakMap();
  function wxRecordFields(e) {
    const s = e.s, q = e.q;
    const hit = q ? recordFieldsCache.get(q) : null;
    if (hit && hit.rev === dataRev && hit.s === s) return hit.fields;
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const names = (s.participants || []).map(function (p) { return p && p.name || ''; }).join(' ');
    let answers = '';
    try { answers = JSON.stringify(s.answers && s.answers[q.id] || {}) + ' ' + JSON.stringify(s.userAnswers && s.userAnswers[q.id] || {}); } catch (err) {}
    const pics = (Array.isArray(q.images) && q.images.length ? '图片 ' : '');
    const fields = [
      roomLabel(s), fmtWhen(e.t), RK.dayLabel ? RK.dayLabel(e.t) : '', (q.text || '') + (pics ? ' ' + pics : ''),
      info.name || '', names, answers,
      s.deleted ? '已删除' : ((s.status === 'done') ? '已结束' : '进行中')
    ];
    if (q) recordFieldsCache.set(q, { rev: dataRev, s: s, fields: fields });
    return fields;
  }
  function wxRecordSig() {
    return [recordFilter, recordState.query || '', recordState.from || '', recordState.to || '', feedAsc ? '1' : '0'].join('|');
  }
  function wxRecordList(all) {
    let list = all;
    if (recordFilter === 'active') list = all.filter(function (e) { return !e.s.deleted && e.s.status !== 'done'; });
    else if (recordFilter === 'done') list = all.filter(function (e) { return e.s.deleted || e.s.status === 'done'; });
    return RK.filter(list, {
      state: recordState,
      ts: function (e) { return e.t; },
      fields: wxRecordFields
    }).list;
  }
  function wxRecordItemHtml(e, parsed) {
    const s = e.s;
    const deleted = !!s.deleted;
    const done = deleted || s.status === 'done';
    const tag = deleted
      ? '<em class="wx-rec-tag del">已删除</em>'
      : (done ? '<em class="wx-rec-tag done">已结束</em>' : '<em class="wx-rec-tag live">进行中</em>');
    return '<article class="wx-rec-item">' +
      '<div class="wx-rec-top">' +
        '<button type="button" class="wx-rec-src" data-wx-rec-room="' + esc(s.id) + '">' + RK.highlight(roomLabel(s), parsed) + '</button>' +
        tag +
        '<span class="wx-rec-time">' + esc(fmtWhen(e.t)) + '</span>' +
        backPickHtml(e.q) +
      '</div>' +
      renderResultQuestion(s, e.q, e.i, parsed) +
    '</article>';
  }
  function wxRecordsListHtml(all, list) {
    if (!list.length) {
      return '<div class="wx-empty wx-feed-empty">' + (all.length ? (RK.stateHasFilter(recordState) || recordFilter !== 'all' ? '没有找到匹配的互动记录。' : '这个分类下还没有互动记录。') : '还没有任何互动记录。去互动室写一张题卡吧。') + '</div>';
    }
    const total = list.length;
    const shown = list.slice(0, Math.max(1, recordLimit));
    const parsed = RK.parseQuery(recordState.query);
    const groups = RK.groups(shown, { ts: function (e) { return e.t; }, state: recordState, sort: false });
    let html = RK.groupsHtml(groups, {
      state: recordState,
      dayItemsClass: 'wx-reclist',
      renderItem: function (e) { return wxRecordItemHtml(e, parsed); }
    });
    if (shown.length < total) {
      html += '<button type="button" class="wx-rec-more" data-wx-rec-more>显示更多记录（还有 ' + (total - shown.length) + ' 条）</button>';
    }
    return html;
  }
  function bindBackPick(root) {
    root.addEventListener('change', function (e) {
      const cb = e.target && e.target.closest ? e.target.closest('[data-wx-backon]') : null;
      if (!cb) return;
      const q = findQuestionAnywhere(cb.dataset.wxBackon);
      if (!q) return;
      if (cb.checked) delete q.backOn; else q.backOn = false;
      saveData();
      const lab = cb.closest('.wx-backpick');
      if (lab) lab.classList.toggle('on', cb.checked);
      H.toast(cb.checked ? '允许联系人在反问时抽到这道题' : '已取消这道题的可反问');
    });
  }
  function refreshWenxinRecords(el) {
    if (!el || !el.isConnected) return;
    const sig = wxRecordSig();
    if (sig !== recordSig) { recordSig = sig; recordLimit = REC_PAGE; }
    const all = allRecordEntries();
    const list = wxRecordList(all);
    const box = el.querySelector('#wx-rec-list');
    if (box) { box.innerHTML = wxRecordsListHtml(all, list); hydrateImgs(box); }
    const cnt = el.querySelector('.wx-records [data-rk-count]');
    if (cnt) cnt.textContent = RK.countText(list.length, all.length, RK.stateHasFilter(recordState) || recordFilter !== 'all');
  }
  function showRecords(el, keepScroll) {
    cancelRun();
    composeMode = false;
    draft = null;
    activeTab = 'records';
    ensureSessions();
    recordSig = wxRecordSig();
    recordLimit = REC_PAGE;
    const all = allRecordEntries();
    const activeCount = all.filter(function (e) { return !e.s.deleted && e.s.status !== 'done'; }).length;
    const doneCount = all.filter(function (e) { return e.s.deleted || e.s.status === 'done'; }).length;
    const list = wxRecordList(all);
    const tabs = [['all', '全部', all.length], ['active', '进行中', activeCount], ['done', '已结束', doneCount]];
    const seg = '<div class="wx-seg wx-filter" role="group" aria-label="记录筛选">' +
      tabs.map(function (t) {
        return '<button type="button" data-wx-rec-filter="' + t[0] + '"' + (recordFilter === t[0] ? ' class="on"' : '') + '>' + t[1] + ' <em>' + t[2] + '</em></button>';
      }).join('') + '</div>';
    const html = '<div class="rp-sec rp-page wx-screen wx-records">' +
      '<div class="wx-head">' +
        '<span class="wx-room-kicker"><i></i>WENXIN · RECORDS</span>' +
        '<h2 class="wx-page-title">互动记录</h2>' +
        '<p class="wx-home-desc">所有互动室的题卡与回答都留在这里，包括已结束和已删除互动室的历史记录。</p>' +
      '</div>' +
      seg +
      RK.barHtml({
        id: 'wx-rec-q',
        state: recordState,
        total: all.length,
        shown: list.length,
        extraActive: recordFilter !== 'all',
        placeholder: '搜题卡、选项、回答、互动室或日期… 多词/“短语”/-排除'
      }) +
      '<div class="wx-shelf wx-feed-shelf">' +
        '<div class="wx-shelf-head"><span class="wx-shelf-k">全部记录</span>' +
          '<span class="wx-shelf-tools">' +
            (all.length > 1 ? '<button type="button" class="wx-sort-btn" data-wx-sort aria-label="切换互动记录排序">' +
              '<i aria-hidden="true">' + (feedAsc ? '↑' : '↓') + '</i>' + (feedAsc ? '最早在前' : '最新在前') + '</button>' : '') +
          '</span></div>' +
        '<div id="wx-rec-list" class="wx-reclist-wrap">' + wxRecordsListHtml(all, list) + '</div>' +
      '</div>' +
      '<p class="wx-footnote">记录只保存在这台设备的浏览器里；删除互动室不会删除这里的互动记录。</p>' +
    '</div>';
    const root = swap(el, html, !!keepScroll, { tab: 'records' });
    bindBackPick(root);
    if (RK.bind) {
      RK.bind(root, {
        state: recordState,
        onChange: function () { refreshWenxinRecords(root); }
      });
    }
    root.addEventListener('click', function (e) {
      const t = e.target;
      if (t.closest('[data-wx-sort]')) { feedAsc = !feedAsc; showRecords(el, true); return; }
      if (t.closest('[data-wx-rec-more]')) { recordLimit += REC_PAGE; refreshWenxinRecords(root); return; }
      const f = t.closest('[data-wx-rec-filter]');
      if (f) { recordFilter = f.dataset.wxRecFilter || 'all'; showRecords(el, true); return; }
      const roomBtn = t.closest('[data-wx-rec-room]');
      if (roomBtn) {
        const s = findSession(roomBtn.dataset.wxRecRoom);
        if (!s) return;
        if (s.deleted || s.status === 'done') { archiveReturn = 'records'; showArchive(el, s); return; }
        cancelRun(); draft = null; composeMode = false;
        DATA.roomId = s.id;
        saveData();
        showRoom(el);
      }
    });
  }

  function feedItemHtml(room, q, qi) {
    const when = fmtWhen(qTime(q) || room.createdAt);
    return '<article class="wx-feed-item" data-wx-feed="' + esc(q.id) + '">' +
      renderResultQuestion(room, q, qi) +
      '<div class="wx-feed-foot">' +
        '<span class="wx-feed-when">' + esc(when) + '</span>' +
        '<span class="wx-feed-acts">' +
          backPickHtml(q) +
          '<button type="button" class="wx-textlink" data-wx-redo="' + esc(q.id) + '">再抽一次</button>' +
          '<button type="button" class="wx-del" data-wx-delq="' + esc(q.id) + '">删除</button>' +
        '</span>' +
      '</div>' +
    '</article>';
  }
  function showRoom(el, keepScroll) {
    cancelRun();
    composeMode = false;
    activeTab = 'home';
    if (!keepScroll) feedLimit = ROOM_FEED_PAGE;
    const room = ensureMain();
    const questions = room.questions || [];
    const pending = nextStep(room);
    const order = questions.map(function (q, i) { return { q: q, i: i }; }).sort(function (a, b) {
      return feedAsc
        ? ((qTime(a.q) - qTime(b.q)) || (a.i - b.i))
        : ((qTime(b.q) - qTime(a.q)) || (b.i - a.i));
    });
    const shownOrder = order.slice(0, Math.max(1, feedLimit));
    const people = (room.participants || []).map(function (p) {
      return '<span class="wx-people-tag">' + avaHtml(p, 'sm') + '<span>' + esc(p.name) + '</span></span>';
    }).join('');
    const feed = shownOrder.length
      ? shownOrder.map(function (it) { return feedItemHtml(room, it.q, it.i); }).join('') +
        (shownOrder.length < order.length
          ? '<button type="button" class="wx-feed-more" data-wx-feed-more>显示更多记录（还有 ' + (order.length - shownOrder.length) + ' 条）</button>'
          : '')
      : '<div class="wx-empty wx-feed-empty">还没有互动记录。点上面的「写一张题卡」，开始第一次互动。</div>';
    const html = '<div class="rp-sec rp-page wx-screen wx-main">' +
      '<div class="wx-room-topbar">' +
        '<button type="button" class="wx-back" data-wx-home>‹ 问心</button>' +
        '<div class="wx-room-tools">' +
          '<button type="button" class="wx-room-tool" data-wx-settings>设置</button>' +
          '<button type="button" class="wx-room-tool wx-room-tool-end" data-wx-endnew>结束并新开</button>' +
        '</div>' +
      '</div>' +
      '<section class="wx-main-head">' +
        '<div class="wx-main-top">' +
          '<span class="wx-room-kicker"><i></i>WENXIN · ' + esc(roomLabel(room)) + '</span>' +
        '</div>' +
        '<h1 class="wx-room-title">' + esc(roomLabel(room)) + '</h1>' +
        '<p class="wx-room-sub">写一张题卡放到桌上，联系人当场抽卡回答。每次记录都会自动保存在这间互动室。</p>' +
        '<div class="wx-people-row"><span class="wx-people-k">桌边的人</span>' + people + '</div>' +
        '<button type="button" class="wx-enter-btn wx-newcard-btn" data-wx-compose><span class="wx-enter-plus">＋</span>写一张题卡</button>' +
      '</section>' +
      (pending ? '<section class="rp-card wx-resume">' +
        '<div class="wx-resume-txt"><b>桌上还有一张题卡没答完</b><span>继续把这次的回答收完，记录会自动补上。</span></div>' +
        '<button type="button" class="wx-btn-main wx-btn-sm" data-wx-resume>继续回答</button>' +
      '</section>' : '') +
      '<section class="wx-shelf wx-feed-shelf">' +
        '<div class="wx-shelf-head"><span class="wx-shelf-k">互动记录</span>' +
          '<span class="wx-shelf-tools"><em>' + questions.length + ' 条</em>' +
            (questions.length > 1 ? '<button type="button" class="wx-sort-btn" data-wx-sort aria-label="切换互动记录排序">' +
              '<i aria-hidden="true">' + (feedAsc ? '↑' : '↓') + '</i>' + (feedAsc ? '最早在前' : '最新在前') + '</button>' : '') +
          '</span></div>' +
        feed +
      '</section>' +
      '<p class="wx-footnote">所有记录只保存在这台设备的浏览器里，不会发送到普通聊天。回答来自题目选项、预设规则、字卡库或问心历史记录，不接 AI。</p>' +
    '</div>';
    const root = swap(el, html, !!keepScroll);
    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-home]')) { showHome(el); return; }
      if (t.closest('[data-wx-endnew]')) { await endAndNewRoom(el, room); return; }
      if (t.closest('[data-wx-settings]')) { showSettings(el); return; }
      if (t.closest('[data-wx-sort]')) { feedLimit = ROOM_FEED_PAGE; feedAsc = !feedAsc; showRoom(el, true); return; }
      if (t.closest('[data-wx-feed-more]')) { feedLimit += ROOM_FEED_PAGE; showRoom(el, true); return; }
      if (t.closest('[data-wx-compose]')) {
        if (nextStep(room)) { H.toast('先点「继续回答」把桌上那张题卡答完', 2200); return; }
        startCompose(el, room);
        return;
      }
      if (t.closest('[data-wx-resume]')) { startAnswer(el, room); return; }
      const redo = t.closest('[data-wx-redo]');
      if (redo) {
        const src = questions.filter(function (x) { return x.id === redo.dataset.wxRedo; })[0];
        if (!src) return;
        if (nextStep(room)) { H.toast('先把桌上没答完的题卡答完', 2200); return; }
        const nq = { id: uid('q'), text: src.text, images: cleanImgRefs(src.images, MAX_Q_IMGS), type: src.type, config: clone(src.config), userFirst: src.userFirst === true, createdAt: Date.now() };
        room.questions.push(nq);
        saveData();
        startAnswer(el, room);
        return;
      }
      const del = t.closest('[data-wx-delq]');
      if (del) {
        const qid = del.dataset.wxDelq;
        const q = questions.filter(function (x) { return x.id === qid; })[0];
        if (!q) return;
        const delRecCid = dataCid;
        const ok = H.confirm ? await H.confirm('删除这条记录', '这道题卡的问答记录会一起删除，无法恢复。', '删除') : true;
        if (dataCid !== delRecCid) return;
        if (!ok) return;
        room.questions = room.questions.filter(function (x) { return x.id !== qid; });
        if (room.answers) delete room.answers[qid];
        if (room.userAnswers) delete room.userAnswers[qid];
        if (room.relay) delete room.relay[qid];
        if (room.relayOrder) delete room.relayOrder[qid];
        saveData();
        H.toast('已删除这条记录');
        showRoom(el, true);
        return;
      }
      const mdel = t.closest('[data-wx-myimgdel]');
      if (mdel) {
        const qid = mdel.dataset.wxMyimgdel;
        const idx = parseInt(mdel.dataset.wxIdx, 10);
        const prev = room.userAnswers[qid] || {};
        const imgs = Array.isArray(prev.images) ? prev.images.slice() : [];
        if (isFinite(idx) && idx >= 0 && idx < imgs.length) imgs.splice(idx, 1);
        const ta = root.querySelector('[data-wx-myans="' + qid + '"]');
        room.userAnswers[qid] = Object.assign({}, prev, {
          text: ta ? ta.value.slice(0, 400) : (prev.text || ''),
          images: imgs, done: true, at: Date.now()
        });
        saveData();
        showRoom(el, true);
        return;
      }
      const savmy = t.closest('[data-wx-savemyans]');
      if (savmy) {
        const qid = savmy.dataset.wxSavemyans;
        const ta = root.querySelector('[data-wx-myans="' + qid + '"]');
        if (ta) {
          const prev = room.userAnswers[qid] || {};
          room.userAnswers[qid] = Object.assign({}, prev, { text: ta.value.slice(0, 400), done: true, at: Date.now() });
          saveData();
          H.toast('已保存我的回答');
        }
        return;
      }
    });
    root.addEventListener('change', async function (e) {
      const fileInp = e.target && e.target.closest ? e.target.closest('[data-wx-myimgfile]') : null;
      if (fileInp) {
        const qid = fileInp.dataset.wxMyimgfile;
        const q = questions.filter(function (x) { return x.id === qid; })[0];
        if (!q || !fileInp.files || !fileInp.files.length) return;
        const prev = room.userAnswers[qid] || {};
        const cur = Array.isArray(prev.images) ? prev.images.slice() : [];
        const remain = MAX_A_IMGS - cur.length;
        if (remain <= 0) { H.toast('最多添加 ' + MAX_A_IMGS + ' 张图片'); return; }
        if (fileInp.files.length > remain) H.toast('最多 ' + MAX_A_IMGS + ' 张，只保留前 ' + remain + ' 张', 2200);
        const added = await readImageFiles(fileInp.files, remain, 'wx-a');
        if (!added.length) { H.toast('图片读取失败，请换一张试试'); return; }
        const ta = root.querySelector('[data-wx-myans="' + qid + '"]');
        room.userAnswers[qid] = Object.assign({}, prev, {
          text: ta ? ta.value.slice(0, 400) : (prev.text || ''),
          images: cur.concat(added).slice(0, MAX_A_IMGS), done: true, at: Date.now()
        });
        saveData();
        if (!root.isConnected) return;
        showRoom(el, true);
        return;
      }
      const ta = e.target && e.target.closest ? e.target.closest('[data-wx-myans]') : null;
      if (!ta) return;
      const qid = ta.dataset.wxMyans;
      const prev = room.userAnswers[qid] || {};
      room.userAnswers[qid] = Object.assign({}, prev, { text: ta.value.slice(0, 400), done: true, at: Date.now() });
      saveData();
    });
    bindBackPick(root);
    animateTally(root);
  }

  function replySettingsHtml() {
    const r = normReply(DATA.reply);
    const unitTxt = r.unit === 'min' ? '分钟' : '秒';
    const numHtml = r.mode === 'fixed'
      ? '<div class="wx-reply-row"><span class="wx-reply-k">固定等待</span>' +
          '<input type="search" inputmode="decimal" class="wx-in" data-wx-reply-num="fixed" value="' + esc(String(r.fixed)) + '" aria-label="固定等待时间">' +
          '<em>' + unitTxt + '</em></div>'
      : '<div class="wx-reply-row"><span class="wx-reply-k">最短等待</span>' +
          '<input type="search" inputmode="decimal" class="wx-in" data-wx-reply-num="min" value="' + esc(String(r.min)) + '" aria-label="最短等待时间">' +
          '<em>' + unitTxt + '</em></div>' +
        '<div class="wx-reply-row"><span class="wx-reply-k">最长等待</span>' +
          '<input type="search" inputmode="decimal" class="wx-in" data-wx-reply-num="max" value="' + esc(String(r.max)) + '" aria-label="最长等待时间">' +
          '<em>' + unitTxt + '</em></div>';
    return '<section class="rp-card wx-set-card wx-set-reply">' +
      '<div class="wx-set-head"><span class="wx-shelf-k">联系人回复时间</span><em>作答前等待</em></div>' +
      '<p class="wx-invite-hint">联系人抽卡作答前要等多久：可以每次在区间里随机，也可以固定一个时间；单位支持秒或分钟（秒 0–3600，分钟 0–1440）。</p>' +
      '<div class="wx-reply-modes">' +
        '<div class="wx-seg wx-reply-mode">' +
          '<button type="button" data-wx-reply-mode="random"' + (r.mode === 'random' ? ' class="on"' : '') + '>随机区间</button>' +
          '<button type="button" data-wx-reply-mode="fixed"' + (r.mode === 'fixed' ? ' class="on"' : '') + '>固定时间</button>' +
        '</div>' +
        '<div class="wx-seg wx-reply-unit">' +
          '<button type="button" data-wx-reply-unit="s"' + (r.unit === 's' ? ' class="on"' : '') + '>秒</button>' +
          '<button type="button" data-wx-reply-unit="min"' + (r.unit === 'min' ? ' class="on"' : '') + '>分钟</button>' +
        '</div>' +
      '</div>' +
      numHtml +
      '<p class="wx-reply-now" data-wx-reply-now>当前：' + esc(replySummary(r)) + '</p>' +
    '</section>';
  }

  function backSettingsHtml() {
    const b = normBackCfg(DATA.back);
    return '<section class="rp-card wx-set-card wx-set-back">' +
      '<div class="wx-set-head"><span class="wx-shelf-k">反问</span><em>联系人问回你</em></div>' +
      '<p class="wx-invite-hint">联系人答完你的题、或你发出题卡时，有概率从互动记录里挑一道你写过的题反问回来（与历史记录里每道题的「可反问」开关配合；默认全部可反问）。</p>' +
      '<div class="wx-reply-modes">' +
        '<div class="wx-seg wx-reply-mode">' +
          '<button type="button" data-wx-back-toggle="1" class="' + (b.on ? 'on' : '') + '">' + (b.on ? '已开启' : '已关闭') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="wx-reply-row"><span class="wx-reply-k">答完题反问</span>' +
        '<input type="search" inputmode="numeric" class="wx-in" data-wx-back-num="afterPct" value="' + esc(String(b.afterPct)) + '" aria-label="答完题后反问概率"><em>%</em></div>' +
      '<div class="wx-reply-row"><span class="wx-reply-k">发出时反问</span>' +
        '<input type="search" inputmode="numeric" class="wx-in" data-wx-back-num="echoPct" value="' + esc(String(b.echoPct)) + '" aria-label="发出题卡时反问概率"><em>%</em></div>' +
      '<div class="wx-reply-row"><span class="wx-reply-k">最短间隔</span>' +
        '<button type="button" class="rp-switch' + (b.gapOn ? ' on' : '') + '" data-wx-back-gap="1" aria-pressed="' + (b.gapOn ? 'true' : 'false') + '"><i></i></button>' +
        '<input type="search" inputmode="numeric" class="wx-in" data-wx-back-num="gapMin" value="' + esc(String(b.gapMin)) + '" aria-label="两次自动反问最短间隔分钟"><em>分钟</em></div>' +
      '<p class="wx-reply-now">当前：' + (b.on ? ('答完题 ' + b.afterPct + '% · 发出时 ' + b.echoPct + '%') : '已关闭') + (b.gapOn ? (' · 至少间隔 ' + b.gapMin + ' 分钟') : '') + '</p>' +
    '</section>';
  }
  /* ---------------- 互动室设置 ---------------- */
  function showSettings(el, keepScroll) {
    cancelRun();
    composeMode = false;
    activeTab = 'settings';
    const room = ensureMain();
    const multi = (room.participants || []).length > 1;
    const rows = (room.participants || []).map(function (p) {
      return '<div class="wx-set-person">' + avaHtml(p, 'md') +
        '<span class="wx-set-name">' + esc(p.name) + (p.id === 'peer' ? '<em>默认联系人</em>' : '') + '</span>' +
        (p.id === 'peer' ? '' : '<button type="button" class="wx-set-x" data-wx-pdel="' + esc(p.id) + '" aria-label="移除 ' + esc(p.name) + '">×</button>') +
      '</div>';
    }).join('');
    const html = '<div class="rp-sec rp-page wx-screen wx-settings">' +
      '<button type="button" class="wx-back" data-wx-settings-back>‹ 回互动室</button>' +
      '<div class="wx-make-head">' +
        '<span class="wx-room-kicker"><i></i>ROOM SETTINGS</span>' +
        '<h2 class="wx-make-title">问心设置</h2>' +
        '<p class="wx-room-sub">这间互动室固定保存在本机。默认联系人一直在座，也可以再加联系人；有 2 位及以上联系人时可设置轮流 / 一起作答，还能设置联系人回复时间或清空记录。</p>' +
      '</div>' +
      '<section class="rp-card wx-set-card">' +
        '<div class="wx-set-head"><span class="wx-shelf-k">桌边的人</span><em>不用邀请，直接入座</em></div>' +
        '<div class="wx-set-people">' + rows + '</div>' +
        '<button type="button" class="wx-invite-add" data-wx-padd><i>＋</i>添加联系人</button>' +
      '</section>' +
      (multi ? '<section class="rp-card wx-set-card">' +
        '<div class="wx-set-head"><span class="wx-shelf-k">多人答题方式</span><em>回答顺序</em></div>' +
        '<div class="wx-mode-pick wx-mode-horizontal">' +
          '<button type="button" data-wx-setmode="oneByOne" class="' + (room.mode !== 'together' ? 'on' : '') + '"><b>轮流</b><small>一位答完再下一位</small></button>' +
          '<button type="button" data-wx-setmode="together" class="' + (room.mode === 'together' ? 'on' : '') + '"><b>一起作答</b><small>同时抽卡回答</small></button>' +
        '</div>' +
        '<p class="wx-invite-hint wx-mode-hint">仅当桌边有 2 位及以上联系人时生效：轮流＝按顺序逐个抽卡作答；一起作答＝所有联系人同时抽卡、各自翻牌出结果。联系人只在问心里抽卡答题，不会在普通聊天里发言。</p>' +
      '</section>' : '') +
      replySettingsHtml() +
      backSettingsHtml() +
      '<section class="rp-card wx-set-card wx-set-danger">' +
        '<div class="wx-set-head"><span class="wx-shelf-k">清空当前互动室记录</span><em>无法恢复</em></div>' +
        '<p class="wx-invite-hint">会删除当前互动室里的全部题卡和回答（互动室保留，历史记录里也会一起移除），联系人与设置保留。</p>' +
        '<button type="button" class="wx-ghost-btn" data-wx-clear>清空当前互动室记录</button>' +
      '</section>' +
      '<div class="wx-startbar"><button type="button" class="wx-btn-main" data-wx-settings-back>完成</button></div>' +
    '</div>';
    const root = swap(el, html, !!keepScroll);
    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-settings-back]')) { showRoom(el); return; }
      if (t.closest('[data-wx-padd]')) {
        const name = await H.ask('添加联系人', { placeholder: '联系人名字', maxLen: 12, okLabel: '添加' });
        if (!name || !name.trim()) return;
        const nm = name.trim().slice(0, 12);
        if ((room.participants || []).some(function (x) { return x.name === nm; })) { H.toast('已经有这位联系人了'); return; }
        room.participants.push({ id: uid('c'), name: nm });
        syncMain(room);
        saveData();
        showSettings(el, true);
        return;
      }
      const pdel = t.closest('[data-wx-pdel]');
      if (pdel) {
        room.participants = (room.participants || []).filter(function (x) { return x.id !== pdel.dataset.wxPdel; });
        syncMain(room);
        saveData();
        showSettings(el, true);
        return;
      }
      const mode = t.closest('[data-wx-setmode]');
      if (mode) {
        room.mode = mode.dataset.wxSetmode === 'together' ? 'together' : 'oneByOne';
        saveData();
        showSettings(el, true);
        return;
      }
      const btoggle = t.closest('[data-wx-back-toggle]');
      if (btoggle) {
        const cur = normBackCfg(DATA.back);
        cur.on = !cur.on;
        DATA.back = normBackCfg(cur);
        saveData();
        showSettings(el, true);
        return;
      }
      const bgap = t.closest('[data-wx-back-gap]');
      if (bgap) {
        const cur = normBackCfg(DATA.back);
        cur.gapOn = !cur.gapOn;
        DATA.back = normBackCfg(cur);
        saveData();
        showSettings(el, true);
        return;
      }
      const rmode = t.closest('[data-wx-reply-mode]');
      if (rmode) {
        DATA.reply = normReply(Object.assign({}, DATA.reply, { mode: rmode.dataset.wxReplyMode }));
        saveData();
        showSettings(el, true);
        return;
      }
      const runit = t.closest('[data-wx-reply-unit]');
      if (runit) {
        const cur = normReply(DATA.reply);
        const next = runit.dataset.wxReplyUnit === 'min' ? 'min' : 's';
        if (next !== cur.unit) {
          const factor = next === 'min' ? 1 / 60 : 60;
          ['min', 'max', 'fixed'].forEach(function (k) { cur[k] = Math.round(Number(cur[k]) * factor * 100) / 100; });
        }
        cur.unit = next;
        DATA.reply = normReply(cur);
        saveData();
        showSettings(el, true);
        return;
      }
      if (t.closest('[data-wx-clear]')) {
        const clearCid = dataCid;
        const yes = H.confirm ? await H.confirm('清空当前互动室记录', '当前互动室里的全部题卡和回答会一起删除（历史记录里也会移除），无法恢复。', '清空') : false;
        if (!yes || dataCid !== clearCid) return;
        room.questions = [];
        room.answers = {};
        room.userAnswers = {};
        room.relay = {};
        room.recent = {};
        room.relayOrder = {};
        saveData();
        H.toast('已清空互动记录');
        showRoom(el);
      }
    });
    root.addEventListener('change', function (e) {
      const binp = e.target && e.target.closest ? e.target.closest('[data-wx-back-num]') : null;
      if (binp) {
        const cur = normBackCfg(DATA.back);
        const key = binp.dataset.wxBackNum;
        const n = Number(binp.value);
        if (isFinite(n)) cur[key] = n;
        DATA.back = normBackCfg(cur);
        saveData();
        binp.value = String(DATA.back[key]);
        const nowEl = root.querySelector('.wx-set-back .wx-reply-now');
        if (nowEl) nowEl.textContent = '当前：' + (DATA.back.on ? ('答完题 ' + DATA.back.afterPct + '% · 发出时 ' + DATA.back.echoPct + '%') : '已关闭') + (DATA.back.gapOn ? (' · 至少间隔 ' + DATA.back.gapMin + ' 分钟') : '');
        H.toast('已保存反问设置');
        return;
      }
      const inp = e.target && e.target.closest ? e.target.closest('[data-wx-reply-num]') : null;
      if (!inp) return;
      const key = inp.dataset.wxReplyNum;
      const r = normReply(DATA.reply);
      const n = Number(inp.value);
      if (isFinite(n)) r[key] = n;
      if (key === 'min' && r.min > r.max) r.max = r.min;
      if (key === 'max' && r.max < r.min) r.min = r.max;
      if (key === 'fixed') r.fixed = n;
      DATA.reply = normReply(r);
      saveData();
      root.querySelectorAll('[data-wx-reply-num]').forEach(function (x) {
        x.value = String(DATA.reply[x.dataset.wxReplyNum]);
      });
      const now = root.querySelector('[data-wx-reply-now]');
      if (now) now.textContent = '当前：' + replySummary(DATA.reply);
      H.toast('已保存回复时间');
    });
  }

  /* ---------------- 写题卡 ---------------- */
  function makeComposerDraft(room, type) {
    const t = TYPE_INFO[type] ? type : 'single';
    const roomId = (room && room.id) || DATA.roomId || '';
    return {
      roomId: roomId,
      title: roomLabel(room), desc: room.desc || '',
      contacts: (room.participants || []).map(function (p) { return { id: p.id, name: p.name, builtin: p.id === 'peer', on: true }; }),
      mode: room.mode === 'together' ? 'together' : 'oneByOne',
      allowUserFirst: false,
      allowRetry: true,
      questions: [{ id: uid('q'), text: '', images: [], type: t, config: applySavedPools(t, defaultConfig(t), roomId) }]
    };
  }
  function startCompose(el, room, type) {
    cancelRun();
    optBulk = {};
    draft = makeComposerDraft(room, type || 'single');
    composeMode = true;
    showComposer(el);
  }
  function rerenderDraftView(el) {
    showComposer(el, true);
  }
  function showComposer(el, keepScroll) {
    cancelRun();
    if (!draft || !draft.questions || !draft.questions[0]) { showRoom(el); return; }
    const q = draft.questions[0];
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const canUserFirst = q.type !== 'vote' && q.type !== 'relay';
    const html = '<div class="rp-sec rp-page wx-screen wx-compose">' +
      '<button type="button" class="wx-back" data-wx-compose-cancel>‹ 回互动室</button>' +
      '<div class="wx-make-head">' +
        '<span class="wx-room-kicker"><i></i>NEW CARD</span>' +
        '<h2 class="wx-make-title">写一张 <em class="wx-compose-type">' + esc(info.name) + '</em></h2>' +
        '<p class="wx-room-sub">选一种玩法，写好题卡放到桌上；联系人会当场抽卡回答，记录自动保存。</p>' +
      '</div>' +
      questionEditorHtml(q, 0) +
      (canUserFirst ? '<div class="rp-card wx-compose-extra">' +
        '<button type="button" class="wx-rule-chip' + (draft.allowUserFirst ? ' on' : '') + '" data-wx-toggle="allowUserFirst" aria-pressed="' + (draft.allowUserFirst ? 'true' : 'false') + '"><i></i>我先回答（可跳过）</button>' +
        '<span class="wx-mini-hint">' + (draft.allowUserFirst ? '放到桌上后你先写 / 选，再轮到联系人。' : '默认联系人先抽卡回答。') + '</span>' +
      '</div>' : '') +
      '<div class="wx-startbar">' +
        '<button type="button" class="wx-btn-main" data-wx-start>把这张卡放到桌上</button>' +
        '<button type="button" class="wx-ghost-btn" data-wx-compose-cancel>取消</button>' +
      '</div>' +
      '<p class="wx-footnote">题卡内容只来自你写下的选项、字卡库与问心历史记录，不会调用 AI 生成，也不会自动发送到普通聊天。</p>' +
    '</div>';
    const root = swap(el, html, !!keepScroll, { nav: false });
    bindCreate(root, el);
  }
  function validateQuestionDraft(dq) {
    const type = TYPE_INFO[dq.type] ? dq.type : 'single';
    const text = String(dq.text || '').trim();
    const images = cleanImgRefs(dq.images, MAX_Q_IMGS);
    if (!text && (type === 'relay' || !images.length)) return { error: type === 'relay' ? '（接龙）需要填写起始词' : '题卡还没填写题目或添加图片' };
    const cfg = normalizeConfig(type, dq.config);
    function cleanArrWithImgs(key, imgKey) {
      const raw = Array.isArray(cfg[key]) ? cfg[key] : [];
      const imgs = Array.isArray(cfg[imgKey]) ? cfg[imgKey] : [];
      const texts = [], pics = [];
      raw.forEach(function (x, i) {
        const t = String(x == null ? '' : x).trim();
        if (!t) return;
        texts.push(t);
        pics.push(typeof imgs[i] === 'string' ? imgs[i] : '');
      });
      cfg[key] = texts;
      cfg[imgKey] = pics;
      return texts;
    }
    if (type === 'single') {
      const opts = cleanArrWithImgs('options', 'optionImages');
      if (opts.length < 2) return { error: '（单选）至少需要两个选项' };
      cfg.otherText = String(cfg.otherText || '').trim() || '其他';
      if (cfg.allowOther && cfg.options.indexOf(cfg.otherText) < 0) {
        cfg.options.push(cfg.otherText);
        cfg.optionImages.push('');
      }
    } else if (type === 'multi') {
      const opts = cleanArrWithImgs('options', 'optionImages');
      if (opts.length < 2) return { error: '（多选）至少需要两个选项' };
      cfg.min = Math.max(1, parseInt(cfg.min, 10) || 1);
      cfg.max = Math.max(1, parseInt(cfg.max, 10) || 1);
      if (cfg.min > cfg.options.length) return { error: '（多选）最少选择不能超过选项数量（' + cfg.options.length + '）' };
      if (cfg.max > cfg.options.length) cfg.max = cfg.options.length;
      if (cfg.max < cfg.min) return { error: '（多选）最多选择不能小于最少选择' };
    } else if (type === 'text') {
      if (!cfg.pools.length) return { error: '（文字题）至少选择一个字卡分类' };
      if (!collectCards(cfg.pools, false).length) return { error: '（文字题）所选字卡分类里没有可用字卡，请到桌面「字卡库 → 自行添加字卡 → 主字卡 / 颜文字 / emoji」添加或改选分类' };
      cfg.count = Math.max(1, Math.min(3, parseInt(cfg.count, 10) || 1));
    } else if (type === 'match') {
      const left = cleanArrWithImgs('left', 'leftImages');
      const right = cleanArrWithImgs('right', 'rightImages');
      if (left.length !== right.length) return { error: '（连线）左右两组数量需要相同' };
      if (left.length < 2) return { error: '（连线）至少需要两组内容' };
      if (left.some(function (x) { return !x; }) || right.some(function (x) { return !x; })) return { error: '（连线）每一项都要填写内容' };
      if (cfg.hasKey && !isPerm(cfg.key, left.length)) return { error: '（连线）预设配对不完整' };
    } else if (type === 'order') {
      const items = cleanArrWithImgs('items', 'itemImages');
      if (items.length < 2) return { error: '（排序）至少需要两个项目' };
      if (items.some(function (x) { return !x; })) return { error: '（排序）每个项目都要填写内容' };
      if (cfg.hasKey && !isPerm(cfg.keyOrder, items.length)) return { error: '（排序）标准顺序不完整' };
    } else if (type === 'rquestion') {
      if (!historyQuestionPool(dq.id).length) return { error: '（反问）历史记录里还没有可反问的题卡，先写一张别的题卡吧' };
      cfg.count = Math.max(1, Math.min(3, parseInt(cfg.count, 10) || 1));
    } else if (type === 'blank') {
      cfg.template = String(cfg.template || '');
      const bc = blankCount(cfg.template);
      if (bc < 1) return { error: '（填空）句子里至少需要一个 ____ 空格' };
      if (!Array.isArray(cfg.blanks)) cfg.blanks = [];
      while (cfg.blanks.length < bc) cfg.blanks.push({ pool: FALLBACK_POOL, count: 1 });
      cfg.blanks = cfg.blanks.slice(0, bc);
      for (let bi = 0; bi < cfg.blanks.length; bi++) {
        const b = cfg.blanks[bi] || {};
        b.pool = b.pool || FALLBACK_POOL;
        b.count = Math.max(1, Math.min(3, parseInt(b.count, 10) || 1));
        cfg.blanks[bi] = b;
        if (!collectCards([b.pool], false).length) return { error: '（填空）空格 ' + (bi + 1) + ' 的字卡分类里没有可用字卡，请到桌面「字卡库 → 自行添加字卡 → 主字卡 / 颜文字 / emoji」添加或改选分类' };
      }
    } else if (type === 'judge') {
      const opts = cleanArrWithImgs('options', 'optionImages');
      if (opts.length < 2) return { error: '（判断）至少需要两个判断选项' };
      if (cfg.keyOn) cfg.keyIdx = Math.max(0, Math.min(cfg.options.length - 1, parseInt(cfg.keyIdx, 10) || 0));
      else cfg.fixedKey = false;
    } else if (type === 'vote') {
      const opts = cleanArrWithImgs('options', 'optionImages');
      if (opts.length < 2) return { error: '（投票）至少需要两个投票选项' };
      cfg.votesPerPerson = Math.max(1, Math.min(3, parseInt(cfg.votesPerPerson, 10) || 1));
      if (!cfg.allowRepeat) cfg.votesPerPerson = Math.min(cfg.votesPerPerson, cfg.options.length);
    } else if (type === 'relay') {
      /* 接龙固定用内置词库，不需要选择 / 添加字卡 */
      cfg.roundsPerPerson = Math.max(1, Math.min(5, parseInt(cfg.roundsPerPerson, 10) || 1));
    }
    return { question: { id: uid('q'), text: text.slice(0, 120), images: images, type: type, config: cfg } };
  }
  function commitComposer(el) {
    if (!draft || !draft.questions || !draft.questions[0]) { showRoom(el); return; }
    const res = validateQuestionDraft(draft.questions[0]);
    if (res.error) { H.toast(res.error, 2800); return; }
    const room = ensureMain();
    if (nextStep(room)) { H.toast('先把桌上没答完的题卡答完', 2200); showRoom(el); return; }
    const q = res.question;
    q.createdAt = Date.now();
    q.userFirst = (q.type === 'vote' || q.type === 'relay') ? false : !!draft.allowUserFirst;
    if (q.type === 'text') rememberMultiPools(q.type, draft.roomId, q.config.pools);
    room.questions.push(q);
    room.status = 'active';
    room.completedAt = 0;
    saveData();
    maybeEchoBackQuestion(room, q);
    draft = null;
    composeMode = false;
    startAnswer(el, room);
  }

  /* ---------------- 新建问答 ---------------- */
  function syncBlanks(q) {
    const cfg = q.config;
    const n = Math.max(1, blankCount(cfg.template || ''));
    const fb = savedSinglePool('blank', draft && draft.roomId);
    if (!Array.isArray(cfg.blanks)) cfg.blanks = [];
    while (cfg.blanks.length < n) cfg.blanks.push({ pool: fb, count: 1 });
    if (cfg.blanks.length > n) cfg.blanks = cfg.blanks.slice(0, n);
  }
  function swLine(label, sub, act, qi, on) {
    return '<div class="rp-line wx-switchline"><span class="rp-k">' + esc(label) +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
      '<button type="button" class="rp-switch' + (on ? ' on' : '') + '" data-wx-cact="' + act + '" data-wx-q="' + qi + '" aria-pressed="' + (on ? 'true' : 'false') + '"><i></i></button></div>';
  }
  function optionsEditorHtml(q, qi, key, placeholder) {
    const arr = Array.isArray(q.config[key]) ? q.config[key] : [];
    const isItems = key === 'items';
    const noun = isItems ? '项目' : (key === 'options' && q.type === 'vote' ? '投票选项' : '选项');
    const btnLabel = isItems ? '项目' : (key === 'options' && q.type === 'vote' ? '答案选项' : '选项');
    const bulkDefault = key === 'options' && (q.type === 'single' || q.type === 'multi');
    const bulkKey = q.id + '|' + q.type + '|' + key;
    const bulkMode = optBulk[bulkKey] == null ? bulkDefault : optBulk[bulkKey] === 'bulk';
    const bulkVal = arr.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).join('\n');
    const rowsHtml = arr.map(function (v, oi) {
      const mark = isItems ? String(oi + 1) : ('ABCDEFGHIJ'[oi] || String(oi + 1));
      return '<div class="wx-optrow"><span class="wx-optletter" aria-hidden="true">' + mark + '</span>' +
        '<input type="search" class="wx-in" data-wx-q="' + qi + '" data-wx-qf="' + key + '" data-wx-idx="' + oi + '" maxlength="30" placeholder="' + esc(placeholder || '选项') + ' ' + (oi + 1) + '" value="' + esc(v) + '">' +
        rowImgEditorHtml(q, qi, key, oi) +
        (arr.length > 2 ? '<button type="button" class="wx-rowx" data-wx-optdel="' + qi + '" data-wx-key="' + key + '" data-wx-idx="' + oi + '" aria-label="删除这一项">×</button>' : '') +
      '</div>';
    }).join('');
    /* 单选 / 多选写题卡：选项默认就是批量输入（一行一个），可切回逐项输入 */
    if (bulkDefault && bulkMode) {
      return '<div class="wx-opts">' +
        '<div class="wx-optbulk wx-optbulk-main" data-wx-bulkbox="' + qi + '-' + key + '">' +
          '<textarea class="id-input wx-ta" data-wx-bulktext="' + qi + '" data-wx-bulkk="' + key + '" rows="5" maxlength="3000" placeholder="每行一个选项（至少两个），粘贴或输入后可直接开始">' + esc(bulkVal) + '</textarea>' +
          '<div class="wx-optbulk-acts"><button type="button" class="wx-btn-main wx-btn-sm" data-wx-bulkapply="' + qi + '" data-wx-key="' + key + '">导入为选项</button>' +
            '<button type="button" class="wx-ghost-btn wx-ghost-sm" data-wx-bulkcancel="' + qi + '" data-wx-key="' + key + '">逐项输入</button></div>' +
          '<p class="wx-mini-hint">要给选项配图，点「逐项输入」后每个选项旁会出现图片按钮。</p>' +
        '</div></div>';
    }
    return '<div class="wx-opts">' + rowsHtml +
      '<div class="wx-optacts">' +
        '<button type="button" class="wx-optadd" data-wx-optadd="' + qi + '" data-wx-key="' + key + '"><span>＋</span>写下一个' + (isItems ? '项目' : '选项') + '</button>' +
        '<button type="button" class="wx-optbulk-btn" data-wx-optbulk="' + qi + '" data-wx-key="' + key + '">批量输入（一行一个' + esc(btnLabel) + '）</button>' +
      '</div>' +
      (bulkDefault ? '' :
      '<div class="wx-optbulk" data-wx-bulkbox="' + qi + '-' + key + '" hidden>' +
        '<textarea class="id-input wx-ta" data-wx-bulktext="' + qi + '" data-wx-bulkk="' + key + '" rows="4" maxlength="3000" placeholder="每行一个' + esc(noun) + '，粘贴或输入后点导入"></textarea>' +
        '<div class="wx-optbulk-acts"><button type="button" class="wx-btn-main wx-btn-sm" data-wx-bulkapply="' + qi + '" data-wx-key="' + key + '">导入为' + (isItems ? '项目' : '选项') + '</button>' +
          '<button type="button" class="wx-ghost-btn wx-ghost-sm" data-wx-bulkcancel="' + qi + '" data-wx-key="' + key + '">取消</button></div>' +
      '</div>') +
    '</div>';
  }
  function poolChipsHtml(qi, selected, field) {
    const pools = textPools();
    if (!pools.length) return '<div class="wx-empty">字卡库还没加载出来。</div>';
    const groups = {}, order = [];
    pools.forEach(function (p) {
      if (!groups[p.group]) { groups[p.group] = []; order.push(p.group); }
      groups[p.group].push(p);
    });
    const sel = Array.isArray(selected) ? selected : [];
    return '<div class="wx-pools">' + order.map(function (g) {
      return '<div class="wx-poolgrp"><span class="wx-poolgt">' + esc(g) + '</span><div class="wx-poolchips">' +
        groups[g].map(function (p) {
          return '<button type="button" class="wx-poolchip' + (sel.indexOf(p.path) >= 0 ? ' on' : '') + '" data-wx-pool="' + qi + '" data-wx-poolfield="' + field + '" data-wx-path="' + esc(p.path) + '" aria-pressed="' + (sel.indexOf(p.path) >= 0 ? 'true' : 'false') + '">' + esc(p.label) + '</button>';
        }).join('') + '</div></div>';
    }).join('') + '</div>';
  }
  function poolSelectBtn(qi, target, path) {
    return '<button type="button" class="id-input wx-poolbtn" data-wx-pickpool="' + qi + '" data-wx-pooltarget="' + esc(target) + '">' + esc(poolLabel(path || FALLBACK_POOL)) + '</button>';
  }
  function suppBlock(q, qi, textType) {
    let html = swLine('允许补充回答', '主要回答结束后单独再判一次概率（约 ' + (DATA.suppPct == null ? DEFAULT_SUPP_PCT : DATA.suppPct) + '%），不是在主要行为里二选一', 'supp-on', qi, q.config.suppOn);
    if (q.config.suppOn && !textType) {
      html += '<div class="wx-field wx-indent"><span class="wx-label">补充字卡分类</span>' + poolSelectBtn(qi, 'supp', q.config.suppPool || FALLBACK_POOL) + '</div>';
    }
    return html;
  }
  function blankConfigHtmlForQi(q, qi) {
    const n = blankCount(q.config.template || '');
    if (!n) return '<p class="wx-hint">还没有空格：在句子里写 ____（至少两个下划线）就会出现在这里设置字卡分类。</p>';
    const arr = Array.isArray(q.config.blanks) ? q.config.blanks : [];
    let html = '';
    for (let i = 0; i < n; i++) {
      const b = arr[i] || { pool: FALLBACK_POOL, count: 1 };
      html += '<div class="wx-blankrow"><span class="wx-blankno">空格 ' + (i + 1) + '</span>' +
        '<div class="wx-blankpool">' + poolSelectBtn(qi, 'blank:' + i, b.pool) + '</div>' +
        '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="blankcount" data-wx-idx="' + i + '" maxlength="1" aria-label="空格 ' + (i + 1) + ' 抽取张数" value="' + esc(String(b.count || 1)) + '"></div>';
    }
    return html;
  }
  function configEditorHtml(q, qi) {
    const c = q.config;
    if (q.type === 'single') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">选项（至少两个，联系人只从这些选项里选）</span>' +
        optionsEditorHtml(q, qi, 'options', '选项') +
        swLine('允许选择「其他」', '「其他」会作为固定选项加入，联系人也只能选它，不能自由填写', 'single-other', qi, c.allowOther) +
        (c.allowOther ? '<div class="wx-field wx-indent"><span class="wx-label">「其他」显示为</span>' +
          '<input type="search" class="id-input wx-in" data-wx-q="' + qi + '" data-wx-qf="otherText" maxlength="12" value="' + esc(c.otherText || '其他') + '"></div>' : '') +
        suppBlock(q, qi, false) + '</div>';
    }
    if (q.type === 'multi') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">选项（至少两个）</span>' +
        optionsEditorHtml(q, qi, 'options', '选项') +
        '<div class="wx-grid2"><div class="wx-field"><span class="wx-label">最少选择</span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="min" maxlength="2" value="' + esc(String(c.min == null ? 1 : c.min)) + '"></div>' +
          '<div class="wx-field"><span class="wx-label">最多选择</span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="max" maxlength="2" value="' + esc(String(c.max == null ? 2 : c.max)) + '"></div></div>' +
        swLine('允许全选', '开启后会把最多选择数调到选项数；全选回答只在允许时低概率触发', 'multi-all', qi, c.allowAll) +
        suppBlock(q, qi, false) + '</div>';
    }
    if (q.type === 'text') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">联系人可使用的字卡分类（可多选，默认「主字卡 / 颜文字 / emoji」）</span>' +
        poolChipsHtml(qi, c.pools, 'pools') +
        '<div class="wx-field"><span class="wx-label">抽取张数<small>1–3 张，按抽取顺序展示</small></span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="count" maxlength="1" value="' + esc(String(c.count || 1)) + '"></div>' +
        suppBlock(q, qi, true) +
        '<p class="wx-hint">只从字卡库已有内容里抽，不分析题目语义、不生成句子；自定义字卡可在桌面「字卡库」里添加。</p></div>';
    }
    if (q.type === 'match') {
      const left = Array.isArray(c.left) ? c.left : [];
      const right = Array.isArray(c.right) ? c.right : [];
      const key = Array.isArray(c.key) ? c.key : [];
      return '<div class="wx-cfgblock"><span class="wx-sublabel">左右两组内容（数量相同，至少两组）</span>' +
        '<div class="wx-match-cols"><div class="wx-match-col"><span class="wx-collabel">左侧</span>' +
          left.map(function (v, i) {
            return '<div class="wx-optrow"><input type="search" class="id-input wx-in" data-wx-q="' + qi + '" data-wx-qf="left" data-wx-idx="' + i + '" maxlength="24" placeholder="左 ' + (i + 1) + '" value="' + esc(v) + '">' + rowImgEditorHtml(q, qi, 'left', i) + '</div>';
          }).join('') + '</div>' +
          '<div class="wx-match-col"><span class="wx-collabel">右侧</span>' +
          right.map(function (v, i) {
            return '<div class="wx-optrow"><input type="search" class="id-input wx-in" data-wx-q="' + qi + '" data-wx-qf="right" data-wx-idx="' + i + '" maxlength="24" placeholder="右 ' + (i + 1) + '" value="' + esc(v) + '">' + rowImgEditorHtml(q, qi, 'right', i) + '</div>';
          }).join('') + '</div></div>' +
        '<div class="wx-addrow"><button type="button" class="id-btn wx-mini" data-wx-pair-add="' + qi + '">＋ 添加一组</button>' +
          (left.length > 2 ? '<button type="button" class="id-btn wx-mini ghost" data-wx-pair-del="' + qi + '">－ 删除最后一组</button>' : '') + '</div>' +
        swLine('预设正确配对关系', '开启后可为每个左侧项目指定对应的右侧项目；关闭时只做纯随机配对、不标记对错', 'match-key', qi, c.hasKey) +
        (c.hasKey ? '<div class="wx-keys">' + left.map(function (l, i) {
          const ki = Number.isInteger(key[i]) && key[i] >= 0 && key[i] < right.length ? key[i] : i;
          return '<div class="wx-keyrow"><span class="wx-keyl">' + esc(String(l || '').trim() || ('左 ' + (i + 1))) + '</span><span class="wx-keyar">→</span>' +
            '<button type="button" class="id-input wx-poolbtn" data-wx-pickright="' + qi + '" data-wx-idx="' + i + '">' + esc(String(right[ki] || '').trim() || ('右 ' + (ki + 1))) + '</button></div>';
        }).join('') + '</div>' +
          swLine('允许随机错配', '关闭后联系人只按预设对应关系配对；开启后可能出现调皮 / 随机错配', 'match-wrong', qi, c.allowWrong) +
          '<p class="wx-hint">有预设配对时结果页会标出是否一致；不预设时不显示对错。</p>'
          : '<p class="wx-hint">未预设配对关系时采用随机配对，不显示为语义正确答案。</p>') +
      '</div>';
    }
    if (q.type === 'order') {
      const items = Array.isArray(c.items) ? c.items : [];
      const ko = (Array.isArray(c.keyOrder) && isPerm(c.keyOrder, items.length)) ? c.keyOrder : items.map(function (_, i) { return i; });
      return '<div class="wx-cfgblock"><span class="wx-sublabel">排序项目（至少两个）</span>' +
        optionsEditorHtml(q, qi, 'items', '项目') +
        '<div class="wx-field"><span class="wx-label">排序依据 / 规则说明<small>可选，写给参与的人看</small></span>' +
          '<input type="search" class="id-input wx-in" data-wx-q="' + qi + '" data-wx-qf="ruleText" maxlength="80" placeholder="例如：按喜欢的程度从高到低" value="' + esc(c.ruleText || '') + '"></div>' +
        swLine('提供标准顺序', '关闭时只进行随机排列、不标记对错；开启后可调整标准顺序', 'order-key', qi, c.hasKey) +
        (c.hasKey ? '<div class="wx-orderkey">' + ko.map(function (itemIdx, pos) {
          return '<div class="wx-keyrow"><span class="wx-orderno">' + (pos + 1) + '</span><span class="wx-keyl">' + esc(String(items[itemIdx] || '').trim() || ('项目 ' + (itemIdx + 1))) + '</span>' +
            '<button type="button" class="wx-ordmove" data-wx-keyup="' + qi + '" data-wx-pos="' + pos + '"' + (pos === 0 ? ' disabled' : '') + ' aria-label="上移">↑</button>' +
            '<button type="button" class="wx-ordmove" data-wx-keydown="' + qi + '" data-wx-pos="' + pos + '"' + (pos === ko.length - 1 ? ' disabled' : '') + ' aria-label="下移">↓</button></div>';
        }).join('') + '</div><p class="wx-hint">结果页会对照标准顺序标出是否一致。</p>'
          : '<p class="wx-hint">没有可执行的标准时，系统只进行随机排列。</p>') +
      '</div>';
    }
    if (q.type === 'rquestion') {
      const histN = historyQuestionPool(q.id).length;
      return '<div class="wx-cfgblock"><span class="wx-sublabel">反问来源 · 问心历史记录</span>' +
        '<div class="wx-field"><span class="wx-label">连续提出几个问题</span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="count" maxlength="1" value="' + esc(String(c.count || 1)) + '"></div>' +
        '<p class="wx-hint">' + (histN
          ? '联系人会从「互动记录」里你写过的题卡中随机抽取问题来反问（当前有 ' + histN + ' 道可反问）；可在互动记录或「记录」页取消某道题的「可反问」。'
          : '历史记录里还没有可反问的题卡，先写一张别的题卡再来出反问题。') + '</p>' +
        '<p class="wx-hint">只从问心历史题卡里抽，不根据当前聊天内容临时生成问题；结果页你可以写下自己的回答。</p></div>';
    }
    if (q.type === 'blank') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">句子模板（用 ____ 表示空格，至少一个）</span>' +
        '<textarea class="id-input wx-ta" data-wx-q="' + qi + '" data-wx-qf="template" maxlength="200" placeholder="例如：今天我最想和你一起____。">' + esc(c.template || '') + '</textarea>' +
        '<div class="wx-blankcfg" data-wx-blankcfg="' + qi + '">' + blankConfigHtmlForQi(q, qi) + '</div>' +
        suppBlock(q, qi, false) +
        '<p class="wx-hint">多个空格可以分别指定不同字卡分类；只把抽到的字卡填进空格，不判断句子是否通顺。</p></div>';
    }
    if (q.type === 'judge') {
      const opts = effectiveOptions(q);
      return '<div class="wx-cfgblock"><span class="wx-sublabel">判断选项（可增删，至少两个）</span>' +
        optionsEditorHtml(q, qi, 'options', '判断选项') +
        swLine('设置标准答案', '开启后结果页显示是否与标准答案一致；关闭时只展示选择结果，不标对错', 'judge-key', qi, c.keyOn) +
        (c.keyOn ? '<div class="wx-field wx-indent"><span class="wx-label">标准答案</span><div class="wx-pickchips">' +
          opts.map(function (o, i) {
            return '<button type="button" class="wx-pickchip' + ((parseInt(c.keyIdx, 10) || 0) === i ? ' on' : '') + '" data-wx-judgekey="' + qi + '" data-wx-idx="' + i + '">' + esc(o || ('选项 ' + (i + 1))) + '</button>';
          }).join('') + '</div></div>' +
          swLine('固定按标准答案判断', '关闭时仍随机判断，只是完成后对照标准答案', 'judge-fixed', qi, c.fixedKey) : '') +
        suppBlock(q, qi, false) + '</div>';
    }
    if (q.type === 'vote') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">投票选项（至少两个）</span>' +
        optionsEditorHtml(q, qi, 'options', '投票选项') +
        '<div class="wx-field"><span class="wx-label">每位联系人可投几票<small>1–3 票；首版建议每人 1 票</small></span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="votesPerPerson" maxlength="1" value="' + esc(String(c.votesPerPerson || 1)) + '"></div>' +
        swLine('允许重复选同一项', '关闭时每人不能重复投给同一项（默认关闭）', 'vote-repeat', qi, c.allowRepeat) +
        swLine('让用户也参与投票', '开始后你先投，再让每位联系人独立随机投票', 'vote-user', qi, c.userJoins) +
        swLine('显示占比', '结果页显示各选项百分比', 'vote-pct', qi, c.showPct) +
        swLine('逐票揭晓动画', '结果页的票数条逐项增长；关闭则直接显示最终票数', 'vote-reveal', qi, c.revealStep) +
        '<p class="wx-hint">每位联系人独立抽取，不共用同一个结果；完成后统一统计，平票会显示并列。</p></div>';
    }
    if (q.type === 'relay') {
      return '<div class="wx-cfgblock"><span class="wx-sublabel">内置接龙词库</span>' +
        '<div class="wx-field"><span class="wx-label">每位联系人接龙次数<small>1–5 次</small></span>' +
          '<input type="search" inputmode="numeric" class="id-input wx-in wx-num" data-wx-q="' + qi + '" data-wx-qf="roundsPerPerson" maxlength="1" value="' + esc(String(c.roundsPerPerson || 1)) + '"></div>' +
        swLine('允许重复抽取', '关闭时同一张字卡不重复；字卡不够时会自动允许重复并提示', 'relay-repeat', qi, c.allowRepeat) +
        swLine('固定接龙顺序', '按上面参与联系人的顺序轮流；关闭则随机打乱顺序', 'relay-order', qi, c.fixedOrder) +
        swLine('用户也参与接龙', '每轮你先写一句，再由联系人依次抽取接龙', 'relay-user', qi, c.userJoins) +
        '<p class="wx-hint">规则：接龙直接使用内置词库，无需在字卡库添加；下一张词的首字必须接上一棒的尾字（忽略标点和空格），接不上会提示断链，可以换一张并标记断链。</p></div>';
    }
    return '';
  }
  function questionEditorHtml(q, qi) {
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const titleLabel = q.type === 'judge' ? '判断句' : q.type === 'relay' ? '接龙起始词 / 开头' : '题卡上写什么';
    const ph = q.type === 'judge' ? '写一句可以判断对错或态度的话' : q.type === 'relay' ? '例如：月亮（下一张字卡首字要接「亮」）' : '写一句想放到桌上的问题…';
    return '<article class="rp-card wx-qcard" data-wx-qcard="' + qi + '">' +
      '<span class="wx-qcard-tape" aria-hidden="true"></span>' +
      '<div class="wx-qcard-head">' +
        '<span class="wx-qcard-index">题卡 ' + String(qi + 1).padStart(2, '0') + '</span>' +
        '<span class="wx-typebadge">' + typeIcon(q.type) + esc(info.short) + '</span>' +
        (draft.questions.length > 1 ? '<button type="button" class="wx-qdel" data-wx-qdel="' + qi + '" aria-label="删除这张题卡">×</button>' : '') +
      '</div>' +
      '<div class="wx-q-textfield">' +
        '<span class="wx-mini-k">' + esc(titleLabel) + '</span>' +
        '<textarea class="wx-q-input" data-wx-q="' + qi + '" data-wx-qf="text" rows="2" maxlength="120" placeholder="' + esc(ph) + '">' + esc(q.text) + '</textarea>' +
      '</div>' +
      '<div class="wx-field wx-qimgfield">' +
        '<span class="wx-mini-k">题目图片<small>可选，也可以只放图片不写文字</small></span>' +
        questionImgsEditorHtml(q, qi) +
      '</div>' +
      '<div class="wx-type-picker-wrap">' +
        '<span class="wx-mini-k">选一种玩法</span>' +
        '<div class="wx-types">' +
          TYPE_LIST.map(function (k) {
            return '<button type="button" class="wx-type' + (q.type === k ? ' on' : '') + '" data-wx-qtype="' + qi + '" data-wx-type="' + k + '" aria-pressed="' + (q.type === k ? 'true' : 'false') + '">' +
              typeIcon(k) + '<span>' + esc(TYPE_INFO[k].short) + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="wx-qdesc"><em>' + esc(info.name) + '</em>' + esc(info.desc) + '</div>' +
      '</div>' +
      '<div class="wx-qcfg" data-wx-qcfg="' + qi + '">' + configEditorHtml(q, qi) + '</div>' +
    '</article>';
  }
  function bindCreate(root, el) {
    function syncQuestionInputs(qi) {
      const q = draft && draft.questions && draft.questions[qi];
      if (!q) return;
      root.querySelectorAll('[data-wx-q="' + qi + '"][data-wx-qf]').forEach(function (inp) {
        const field = inp.dataset.wxQf;
        const val = inp.value;
        if (field === 'text') { q.text = val; return; }
        if (field === 'options' || field === 'left' || field === 'right' || field === 'items') {
          const idx = parseInt(inp.dataset.wxIdx, 10);
          if (Array.isArray(q.config[field]) && isFinite(idx)) q.config[field][idx] = val;
          return;
        }
        if (field === 'template') { q.config.template = val; return; }
        if (field === 'ruleText' || field === 'otherText') { q.config[field] = val; return; }
      });
      const bulk = root.querySelector('[data-wx-bulktext="' + qi + '"]');
      if (bulk && (q.type === 'single' || q.type === 'multi')) {
        const seen = {};
        const lines = [];
        String(bulk.value || '').split(/\r?\n/).forEach(function (line) {
          const v = String(line == null ? '' : line).trim().slice(0, 30);
          if (!v || seen[v] || lines.length >= 50) return;
          seen[v] = 1;
          lines.push(v);
        });
        if (lines.length || !Array.isArray(q.config.options) || !q.config.options.length) {
          q.config.options = lines;
          const oldImgs = Array.isArray(q.config.optionImages) ? q.config.optionImages : [];
          q.config.optionImages = lines.map(function (_, i) { return oldImgs[i] || ''; });
        }
      }
    }
    root.addEventListener('input', function (e) {
      const t = e.target;
      if (!t || !t.dataset) return;
      if (t.dataset.wxBasic) { draft[t.dataset.wxBasic] = t.value; return; }
      if (t.dataset.wxBulktext != null) {
        /* 单选 / 多选默认批量输入：边敲边同步到选项数组，不点导入也能直接开始 */
        const bqi = parseInt(t.dataset.wxBulktext, 10);
        const bkey = t.dataset.wxBulkk || 'options';
        const bq = draft && draft.questions[bqi];
        if (!bq || bkey !== 'options') return;
        if (bq.type !== 'single' && bq.type !== 'multi') return;
        const seen = {};
        const lines = [];
        String(t.value || '').split(/\r?\n/).forEach(function (line) {
          const v = String(line == null ? '' : line).trim().slice(0, 30);
          if (!v || seen[v] || lines.length >= 50) return;
          seen[v] = 1;
          lines.push(v);
        });
        bq.config.options = lines;
        const oldImgs = Array.isArray(bq.config.optionImages) ? bq.config.optionImages : [];
        bq.config.optionImages = lines.map(function (_, i) { return oldImgs[i] || ''; });
        return;
      }
      const qi = parseInt(t.dataset.wxQ, 10);
      if (!isFinite(qi)) return;
      const q = draft.questions[qi];
      if (!q) return;
      const field = t.dataset.wxQf;
      if (!field) return;
      const idx = parseInt(t.dataset.wxIdx, 10);
      if (field === 'text') { q.text = t.value; return; }
      if (field === 'options' || field === 'left' || field === 'right' || field === 'items') {
        if (!Array.isArray(q.config[field])) q.config[field] = [];
        q.config[field][idx] = t.value;
        return;
      }
      if (field === 'template') {
        q.config.template = t.value;
        syncBlanks(q);
        const holder = root.querySelector('[data-wx-blankcfg="' + qi + '"]');
        if (holder) holder.innerHTML = blankConfigHtmlForQi(q, qi);
        return;
      }
      if (field === 'count') {
        const n = parseInt(t.value, 10);
        if (isFinite(n)) q.config.count = Math.max(1, Math.min(3, n));
        return;
      }
      if (field === 'blankcount') {
        const arr = q.config.blanks || [];
        if (arr[idx]) {
          const n = parseInt(t.value, 10);
          if (isFinite(n)) arr[idx].count = Math.max(1, Math.min(3, n));
        }
        return;
      }
      if (field === 'min' || field === 'max' || field === 'votesPerPerson' || field === 'roundsPerPerson') {
        const n = parseInt(t.value, 10);
        if (isFinite(n)) q.config[field] = Math.max(0, Math.min(9, n));
        return;
      }
      if (field === 'ruleText' || field === 'otherText') { q.config[field] = t.value; return; }
    });

    root.addEventListener('change', async function (e) {
      const inp = e.target && e.target.closest ? e.target.closest('[data-wx-imgfile]') : null;
      if (!inp) return;
      const kind = inp.dataset.wxImgfile;
      const files = inp.files;
      if (!files || !files.length) return;
      const qi = parseInt(inp.dataset.wxQ, 10);
      const q = draft && draft.questions && draft.questions[qi];
      if (!q) return;
      if (kind === 'q') {
        const cur = Array.isArray(q.images) ? q.images.slice() : [];
        const room = MAX_Q_IMGS - cur.length;
        if (room <= 0) { H.toast('题目最多添加 ' + MAX_Q_IMGS + ' 张图片'); return; }
        if (files.length > room) H.toast('题目最多 ' + MAX_Q_IMGS + ' 张，只保留前 ' + room + ' 张', 2200);
        const added = await readImageFiles(files, room, 'wx-q');
        if (!added.length) { H.toast('图片读取失败，请换一张试试'); return; }
        q.images = cur.concat(added).slice(0, MAX_Q_IMGS);
        if (!root.isConnected) return;
        rerenderDraftView(el);
        return;
      }
      if (kind === 'option') {
        const key = inp.dataset.wxKey || 'options';
        const idx = parseInt(inp.dataset.wxIdx, 10);
        if (!isFinite(idx)) return;
        const added = await readImageFiles(files, 1, 'wx-opt');
        if (!added.length) { H.toast('图片读取失败，请换一张试试'); return; }
        const arr = cfgImgArr(q.config, key);
        while (arr.length <= idx) arr.push('');
        arr[idx] = added[0];
        if (!root.isConnected) return;
        rerenderDraftView(el);
      }
    });

    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-compose-cancel]')) { draft = null; composeMode = false; cancelRun(); showRoom(el); return; }
      if (t.closest('[data-wx-home]')) { cancelRun(); showRoom(el); return; }
      if (t.closest('[data-wx-start]')) { commitComposer(el); return; }
      const imgDel = t.closest('[data-wx-imgdel]');
      if (imgDel) {
        const kind = imgDel.dataset.wxImgdel;
        const qi = parseInt(imgDel.dataset.wxQ, 10);
        const q = draft && draft.questions && draft.questions[qi];
        if (!q) return;
        const idx = parseInt(imgDel.dataset.wxIdx, 10);
        if (kind === 'q') {
          if (Array.isArray(q.images) && isFinite(idx)) q.images.splice(idx, 1);
          rerenderDraftView(el);
          return;
        }
        if (kind === 'option') {
          const arr = cfgImgArr(q.config, imgDel.dataset.wxKey || 'options');
          if (isFinite(idx)) arr[idx] = '';
          rerenderDraftView(el);
          return;
        }
        return;
      }
      if (t.closest('[data-wx-addq]')) {
        draft.questions.push({ id: uid('q'), text: '', images: [], type: 'single', config: applySavedPools('single', defaultConfig('single'), draft.roomId) });
        rerenderDraftView(el);
        return;
      }
      const qdel = t.closest('[data-wx-qdel]');
      if (qdel) {
        if (draft.questions.length <= 1) return;
        draft.questions.splice(parseInt(qdel.dataset.wxQdel, 10), 1);
        rerenderDraftView(el);
        return;
      }
      const contactDel = t.closest('[data-wx-contact-del]');
      if (contactDel) {
        const i = parseInt(contactDel.dataset.wxContactDel, 10);
        if (draft.contacts[i] && !draft.contacts[i].builtin) {
          draft.contacts.splice(i, 1);
          rerenderDraftView(el);
        }
        return;
      }
      const contact = t.closest('[data-wx-contact]');
      if (contact) {
        const i = parseInt(contact.dataset.wxContact, 10);
        if (draft.contacts[i]) {
          draft.contacts[i].on = !draft.contacts[i].on;
          rerenderDraftView(el);
        }
        return;
      }
      if (t.closest('[data-wx-contact-add]')) {
        const name = await H.ask('添加联系人', { placeholder: '联系人名字', maxLen: 12, okLabel: '添加' });
        if (!name || !name.trim()) return;
        const nm = name.trim().slice(0, 12);
        if (draft.contacts.some(function (c) { return c.name === nm; })) { H.toast('已经有同名联系人了'); return; }
        draft.contacts.push({ id: uid('c'), name: nm, builtin: false, on: true });
        if (!root.isConnected) return;
        rerenderDraftView(el);
        return;
      }
      const mode = t.closest('[data-wx-mode]');
      if (mode) { draft.mode = mode.dataset.wxMode === 'together' ? 'together' : 'oneByOne'; rerenderDraftView(el); return; }
      const toggle = t.closest('[data-wx-toggle]');
      if (toggle) {
        const k = toggle.dataset.wxToggle;
        if (k === 'allowUserFirst' || k === 'allowRetry') draft[k] = !draft[k];
        rerenderDraftView(el);
        return;
      }
      const typeBtn = t.closest('[data-wx-qtype]');
      if (typeBtn) {
        const qi = parseInt(typeBtn.dataset.wxQtype, 10);
        const nt = typeBtn.dataset.wxType;
        const q = draft.questions[qi];
        if (q && TYPE_INFO[nt] && q.type !== nt) {
          syncQuestionInputs(qi);
          const oldType = q.type;
          const oldCfg = q.config || {};
          const cache = q.configCache && typeof q.configCache === 'object' ? q.configCache : {};
          cache[oldType] = clone(oldCfg);
          let cfg = convertConfig(oldType, nt, oldCfg);
          const saved = cache[nt];
          if (saved && typeof saved === 'object') {
            const keep = {};
            if (OPTION_TYPES[oldType] && OPTION_TYPES[nt] && Array.isArray(oldCfg.options) && oldCfg.options.some(function (x) { return String(x == null ? '' : x).trim(); })) keep.options = 1;
            if (Array.isArray(cfg.pools) && Array.isArray(oldCfg.pools) && oldCfg.pools.length) keep.pools = 1;
            if ('suppOn' in cfg && 'suppOn' in oldCfg) { keep.suppOn = 1; if (oldCfg.suppPool) keep.suppPool = 1; }
            Object.keys(cfg).forEach(function (k) {
              if (keep[k]) return;
              if (saved[k] !== undefined) cfg[k] = clone(saved[k]);
            });
            cfg = normalizeConfig(nt, cfg);
          }
          if (!saved && cfg && typeof cfg === 'object') {
            const oldHadPools = Array.isArray(oldCfg.pools) && oldCfg.pools.length > 0;
            if (nt === 'text' || nt === 'relay') {
              if (!oldHadPools) applySavedPools(nt, cfg, draft.roomId);
            } else if (nt === 'blank' || !(oldCfg.suppOn && oldCfg.suppPool)) {
              applySavedPools(nt, cfg, draft.roomId);
            }
            cfg = normalizeConfig(nt, cfg);
          }
          q.type = nt;
          q.config = cfg;
          q.configCache = cache;
          rerenderDraftView(el);
        }
        return;
      }
      const optadd = t.closest('[data-wx-optadd]');
      if (optadd) {
        const qi = parseInt(optadd.dataset.wxOptadd, 10);
        const key = optadd.dataset.wxKey;
        const q = draft.questions[qi];
        if (!q || !key) return;
        if (!Array.isArray(q.config[key])) q.config[key] = [];
        if (q.config[key].length >= 50) { H.toast('最多添加 50 项'); return; }
        q.config[key].push('');
        cfgImgArr(q.config, key).push('');
        if (key === 'items') {
          q.config.keyOrder = q.config.items.map(function (_, i) { return i; });
        }
        rerenderDraftView(el);
        return;
      }
      const bulkBtn = t.closest('[data-wx-optbulk]');
      if (bulkBtn) {
        const qi = parseInt(bulkBtn.dataset.wxOptbulk, 10);
        const key = bulkBtn.dataset.wxKey || 'options';
        const q = draft.questions[qi];
        if (!q) return;
        if (key === 'options' && (q.type === 'single' || q.type === 'multi')) {
          optBulk[q.id + '|' + q.type + '|' + key] = 'bulk';
          rerenderDraftView(el);
          return;
        }
        const box = root.querySelector('[data-wx-bulkbox="' + qi + '-' + key + '"]');
        if (!box) return;
        const ta = box.querySelector('[data-wx-bulktext]');
        if (box.hidden) {
          if (ta) {
            const cur = Array.isArray(q.config[key]) ? q.config[key] : [];
            ta.value = cur.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).join('\n');
          }
          box.hidden = false;
          if (ta) {
            try { ta.focus(); } catch (e) {}
            if (ta.scrollIntoView) { try { ta.scrollIntoView({ block: 'center' }); } catch (e2) {} }
          }
        } else {
          box.hidden = true;
        }
        return;
      }
      const bulkCancel = t.closest('[data-wx-bulkcancel]');
      if (bulkCancel) {
        const qi = parseInt(bulkCancel.dataset.wxBulkcancel, 10);
        const key = bulkCancel.dataset.wxKey || 'options';
        const q = draft.questions[qi];
        if (q && key === 'options' && (q.type === 'single' || q.type === 'multi')) {
          optBulk[q.id + '|' + q.type + '|' + key] = 'list';
          rerenderDraftView(el);
          return;
        }
        const box = root.querySelector('[data-wx-bulkbox="' + qi + '-' + key + '"]');
        if (box) box.hidden = true;
        return;
      }
      const bulkApply = t.closest('[data-wx-bulkapply]');
      if (bulkApply) {
        const qi = parseInt(bulkApply.dataset.wxBulkapply, 10);
        const key = bulkApply.dataset.wxKey || 'options';
        const q = draft.questions[qi];
        if (!q) return;
        const box = root.querySelector('[data-wx-bulkbox="' + qi + '-' + key + '"]');
        const ta = box ? box.querySelector('[data-wx-bulktext]') : null;
        const rawLines = String(ta ? ta.value : '').split(/\r?\n/);
        const lines = [];
        const seen = {};
        let cut = false;
        rawLines.forEach(function (line) {
          const v = String(line == null ? '' : line).trim().slice(0, 30);
          if (!v || seen[v]) return;
          if (lines.length >= 50) { cut = true; return; }
          seen[v] = 1;
          lines.push(v);
        });
        if (!lines.length) { H.toast('还没有填写内容，每行写一个'); return; }
        while (lines.length < 2) lines.push('');
        q.config[key] = lines;
        const bulkImgs = Array.isArray(q.config[IMG_KEYS[key] || 'optionImages']) ? q.config[IMG_KEYS[key] || 'optionImages'] : [];
        q.config[IMG_KEYS[key] || 'optionImages'] = lines.map(function (_, i) { return bulkImgs[i] || ''; });
        if (key === 'items') {
          q.config.keyOrder = lines.map(function (_, i) { return i; });
        } else if (key === 'options') {
          if (q.type === 'multi') {
            const n = lines.filter(function (x) { return String(x || '').trim(); }).length || lines.length;
            q.config.min = Math.max(1, Math.min(parseInt(q.config.min, 10) || 1, n));
            q.config.max = Math.max(q.config.min, Math.min(parseInt(q.config.max, 10) || 1, n));
          } else if (q.type === 'judge' && q.config.keyIdx >= lines.length) {
            q.config.keyIdx = 0;
          }
        }
        if (cut) H.toast('最多导入 50 项，多出的已忽略');
        else H.toast('已导入 ' + lines.filter(function (x) { return x; }).length + ' 项');
        rerenderDraftView(el);
        return;
      }
      const optdel = t.closest('[data-wx-optdel]');
      if (optdel) {
        const qi = parseInt(optdel.dataset.wxOptdel, 10);
        const key = optdel.dataset.wxKey;
        const idx = parseInt(optdel.dataset.wxIdx, 10);
        const q = draft.questions[qi];
        if (!q || !key) return;
        const arr = q.config[key];
        if (!Array.isArray(arr) || arr.length <= 2) return;
        arr.splice(idx, 1);
        const imgArr = cfgImgArr(q.config, key);
        if (idx >= 0 && idx < imgArr.length) imgArr.splice(idx, 1);
        if (key === 'items') {
          q.config.keyOrder = q.config.items.map(function (_, i) { return i; });
        }
        if (key === 'options') {
          if (q.type === 'multi') {
            const n = q.config.options.filter(function (x) { return String(x || '').trim(); }).length || q.config.options.length;
            q.config.min = Math.max(1, Math.min(q.config.min || 1, n));
            q.config.max = Math.max(q.config.min, Math.min(q.config.max || 1, n));
          }
          if (q.type === 'judge' && q.config.keyIdx >= arr.length) q.config.keyIdx = Math.max(0, arr.length - 1);
        }
        rerenderDraftView(el);
        return;
      }
      const pairAdd = t.closest('[data-wx-pair-add]');
      if (pairAdd) {
        const qi = parseInt(pairAdd.dataset.wxPairAdd, 10);
        const q = draft.questions[qi];
        if (!q) return;
        if ((q.config.left || []).length >= 10) { H.toast('最多 10 组'); return; }
        q.config.left = (q.config.left || []); q.config.right = (q.config.right || []);
        q.config.left.push(''); q.config.right.push('');
        cfgImgArr(q.config, 'left').push(''); cfgImgArr(q.config, 'right').push('');
        q.config.key = q.config.left.map(function (_, i) { return i; });
        rerenderDraftView(el);
        return;
      }
      const pairDel = t.closest('[data-wx-pair-del]');
      if (pairDel) {
        const qi = parseInt(pairDel.dataset.wxPairDel, 10);
        const q = draft.questions[qi];
        if (!q || (q.config.left || []).length <= 2) return;
        q.config.left.pop(); q.config.right.pop();
        cfgImgArr(q.config, 'left').pop(); cfgImgArr(q.config, 'right').pop();
        q.config.key = q.config.left.map(function (_, i) { return i; });
        rerenderDraftView(el);
        return;
      }
      const cact = t.closest('[data-wx-cact]');
      if (cact) {
        const qi = parseInt(cact.dataset.wxQ, 10);
        const act = cact.dataset.wxCact;
        const q = draft.questions[qi];
        if (!q) return;
        const c = q.config;
        if (act === 'single-other') c.allowOther = !c.allowOther;
        else if (act === 'supp-on') c.suppOn = !c.suppOn;
        else if (act === 'multi-all') {
          c.allowAll = !c.allowAll;
          if (c.allowAll) {
            const n = (c.options || []).filter(function (x) { return String(x || '').trim(); }).length || (c.options || []).length;
            if (n) c.max = n;
            if (!c.min || c.min < 1) c.min = 1;
          }
        } else if (act === 'match-key') {
          c.hasKey = !c.hasKey;
          if (c.hasKey) {
            const n = Math.max((c.left || []).length, 2);
            c.key = []; for (let i = 0; i < n; i++) c.key.push(i);
          }
        } else if (act === 'match-wrong') c.allowWrong = !c.allowWrong;
        else if (act === 'order-key') {
          c.hasKey = !c.hasKey;
          if (c.hasKey) c.keyOrder = (c.items || []).map(function (_, i) { return i; });
        } else if (act === 'judge-key') {
          c.keyOn = !c.keyOn;
          if (!c.keyOn) c.fixedKey = false;
          const n = (c.options || []).filter(function (x) { return String(x || '').trim(); }).length || 1;
          if (c.keyIdx >= n) c.keyIdx = 0;
        } else if (act === 'judge-fixed') { if (c.keyOn) c.fixedKey = !c.fixedKey; }
        else if (act === 'vote-repeat') c.allowRepeat = !c.allowRepeat;
        else if (act === 'vote-user') c.userJoins = !c.userJoins;
        else if (act === 'vote-pct') c.showPct = !c.showPct;
        else if (act === 'vote-reveal') c.revealStep = !c.revealStep;
        else if (act === 'relay-repeat') c.allowRepeat = !c.allowRepeat;
        else if (act === 'relay-order') c.fixedOrder = !c.fixedOrder;
        else if (act === 'relay-user') c.userJoins = !c.userJoins;
        rerenderDraftView(el);
        return;
      }
      const poolChip = t.closest('[data-wx-pool]');
      if (poolChip) {
        const qi = parseInt(poolChip.dataset.wxPool, 10);
        const field = poolChip.dataset.wxPoolfield || 'pools';
        const path = poolChip.dataset.wxPath;
        const q = draft.questions[qi];
        if (!q) return;
        if (!Array.isArray(q.config[field])) q.config[field] = [];
        const arr = q.config[field];
        const at = arr.indexOf(path);
        let on;
        if (at >= 0) { arr.splice(at, 1); on = false; } else { arr.push(path); on = true; }
        if (field === 'pools' && q.type === 'text') {
          rememberMultiPools(q.type, draft.roomId, arr);
          saveData();
        }
        poolChip.classList.toggle('on', on);
        poolChip.setAttribute('aria-pressed', on ? 'true' : 'false');
        return;
      }
      const pickPool = t.closest('[data-wx-pickpool]');
      if (pickPool) {
        const qi = parseInt(pickPool.dataset.wxPickpool, 10);
        const q = draft.questions[qi];
        if (!q || !H.dropPick) return;
        const target = pickPool.dataset.wxPooltarget || '';
        const cur = target === 'supp' ? (q.config.suppPool || FALLBACK_POOL) : (function () {
          const m = /^blank:(\d+)$/.exec(target);
          if (m) { const b = (q.config.blanks || [])[parseInt(m[1], 10)]; return b ? b.pool : FALLBACK_POOL; }
          return FALLBACK_POOL;
        })();
        const items = textPools().map(function (p) { return { value: p.path, label: p.group + ' · ' + p.label }; });
        const v = await H.dropPick({ anchor: pickPool, items: items, current: cur });
        if (!v || !root.isConnected) return;
        if (target === 'supp') {
          q.config.suppPool = v;
          rememberSinglePool('supp', draft.roomId, v);
        } else {
          const m = /^blank:(\d+)$/.exec(target);
          if (m) {
            const bi = parseInt(m[1], 10);
            if (!Array.isArray(q.config.blanks)) q.config.blanks = [];
            const bp = savedSinglePool('blank', draft.roomId);
            while (q.config.blanks.length <= bi) q.config.blanks.push({ pool: bp, count: 1 });
            q.config.blanks[bi].pool = v;
            rememberSinglePool('blank', draft.roomId, v);
          }
        }
        saveData();
        rerenderDraftView(el);
        return;
      }
      const pickRight = t.closest('[data-wx-pickright]');
      if (pickRight) {
        const qi = parseInt(pickRight.dataset.wxPickright, 10);
        const idx = parseInt(pickRight.dataset.wxIdx, 10);
        const q = draft.questions[qi];
        if (!q || !H.dropPick) return;
        const right = q.config.right || [];
        const items = right.map(function (r, i) { return { value: String(i), label: String(r || '').trim() || ('右 ' + (i + 1)) }; });
        const v = await H.dropPick({ anchor: pickRight, items: items, current: String(q.config.key && q.config.key[idx] != null ? q.config.key[idx] : idx) });
        if (v == null || !root.isConnected) return;
        const rIdx = parseInt(v, 10);
        if (!isFinite(rIdx)) return;
        const key = Array.isArray(q.config.key) ? q.config.key.slice() : [];
        while (key.length < right.length) key.push(key.length);
        for (let i = 0; i < key.length; i++) if (i !== idx && key[i] === rIdx) key[i] = key[idx] != null ? key[idx] : i;
        key[idx] = rIdx;
        q.config.key = key;
        rerenderDraftView(el);
        return;
      }
      const judgeKey = t.closest('[data-wx-judgekey]');
      if (judgeKey) {
        const qi = parseInt(judgeKey.dataset.wxJudgekey, 10);
        const q = draft.questions[qi];
        if (q) { q.config.keyIdx = parseInt(judgeKey.dataset.wxIdx, 10) || 0; rerenderDraftView(el); }
        return;
      }
      const keyMove = t.closest('[data-wx-keyup],[data-wx-keydown]');
      if (keyMove) {
        const up = keyMove.hasAttribute('data-wx-keyup');
        const qi = parseInt(up ? keyMove.dataset.wxKeyup : keyMove.dataset.wxKeydown, 10);
        const pos = parseInt(keyMove.dataset.wxPos, 10);
        const q = draft.questions[qi];
        if (!q) return;
        const ko = q.config.keyOrder || [];
        const to = up ? pos - 1 : pos + 1;
        if (to < 0 || to >= ko.length) return;
        const tmp = ko[pos]; ko[pos] = ko[to]; ko[to] = tmp;
        q.config.keyOrder = ko;
        rerenderDraftView(el);
        return;
      }
    });
  }

  /* ---------------- 校验并开始 ---------------- */
  /* ---------------- 作答过程 ---------------- */
  function startAnswer(el, s) {
    cancelRun();
    if (!s || !el) return;
    const token = runToken; // cancelRun() 已经 ++
    runAnswer(el, s, token);
  }
  function questionMissingCards(q) {
    if (!q) return false;
    const cfg = q.config || {};
    if (q.type === 'rquestion') {
      if (historyQuestionPool(q.id).length) return false;
      if (Array.isArray(cfg.pools) && cfg.pools.length && collectCards(cfg.pools, true).length) return false;
      return true;
    }
    if (q.type === 'text') {
      const pools = (Array.isArray(cfg.pools) && cfg.pools.length) ? cfg.pools : [FALLBACK_POOL];
      return !collectCards(pools, true).length;
    }
    if (q.type === 'relay') return !relayCards().length;
    if (q.type === 'blank') {
      const n = Math.max(1, blankCount(cfg.template || ''));
      const arr = Array.isArray(cfg.blanks) ? cfg.blanks : [];
      for (let i = 0; i < n; i++) {
        const b = arr[i] || {};
        if (!collectCards([b.pool || FALLBACK_POOL], true).length) return true;
      }
    }
    return false;
  }
  function showPoolBlocked(el, s, q) {
    cancelRun();
    const isRq = q && q.type === 'rquestion';
    const html = '<div class="rp-sec rp-page wx-screen wx-answer">' +
      '<button type="button" class="wx-back" data-wx-poolback>‹ 回互动室</button>' +
      '<div class="wx-question-card"><span class="wx-qtape" aria-hidden="true"></span><p class="wx-question">' + esc(q.text || '') + '</p></div>' +
      '<div class="wx-empty"><b>' + (isRq ? '历史记录里没有可反问的题卡' : '所选字卡分类里没有可用字卡') + '</b><span>' +
        (isRq
          ? '联系人反问只从问心历史记录里的题卡中抽取；之前的题卡可能已被删除或取消了「可反问」。到互动记录里勾选「可反问」，或先写一张别的题卡后再回来点「继续回答」。'
          : '这张题卡用到的字卡可能已被停用或删除。请到桌面「字卡库 → 自行添加字卡 → 主字卡 / 颜文字 / emoji」启用或添加字卡后，再回来点「继续回答」。') +
      '</span></div>' +
      '<div class="wx-startbar"><button type="button" class="wx-btn-main" data-wx-poolback>回互动室</button></div>' +
    '</div>';
    const root = swap(el, html, false, { nav: false });
    root.querySelectorAll('[data-wx-poolback]').forEach(function (b) {
      b.addEventListener('click', function () { cancelRun(); showRoom(el); });
    });
  }
  async function runAnswer(el, s, token) {
    for (;;) {
      if (token !== runToken || !el.isConnected) return;
      const step = nextStep(s);
      if (!step) { saveData(); showRoom(el); return; }
      const curQ = s.questions && s.questions[step.qi];
      if (curQ && questionMissingCards(curQ)) { showPoolBlocked(el, s, curQ); return; }
      if (step.kind === 'user') { drawUserStep(el, s, step, token); return; }
      if (step.kind === 'relayUser') { drawRelayUserStep(el, s, step, token); return; }
      const root = drawAnswerFrame(el, s, step);
      if (step.kind === 'contact') await playContact(root, el, s, step, token);
      else if (step.kind === 'batch') await playBatch(root, el, s, step, token);
      else if (step.kind === 'relayContact') {
        /* 接龙断链时停在原地等用户点「换一张 / 回互动室」，不能原地重绘死循环 */
        const done = await playRelayContact(root, el, s, step, token);
        if (done === false) return;
      }
      if (token !== runToken) return;
      if (!root.isConnected || root !== activeRoot) return;
    }
  }
  function statusStripHtml(s, q, step, donePids) {
    return '<div class="wx-people">' + (s.participants || []).map(function (p) {
      let st = 'wait', label = '待作答';
      if (donePids[p.id]) { st = 'done'; label = '已完成'; }
      else if ((step.kind === 'contact' && step.pid === p.id) || (step.kind === 'batch' && step.pids.indexOf(p.id) >= 0)) { st = 'active'; label = '作答中'; }
      return '<span class="wx-person ' + st + '">' +
        '<span class="wx-person-av">' + avaHtml(p, 'md') + '<i class="wx-presence" aria-hidden="true"></i></span>' +
        '<span class="wx-person-name">' + esc(p.name) + '</span>' +
        '<em>' + label + '</em></span>';
    }).join('') + '</div>';
  }
  function stageHeadHtml(p, label) {
    return '<div class="wx-stage-head">' +
      '<span class="wx-stage-spot">' + avaHtml(p, 'lg') + '<i class="wx-spot-ring" aria-hidden="true"></i></span>' +
      '<div class="wx-stage-who"><b>' + esc(p.name) + '</b><span>' + esc(label || '正在作答…') + '</span></div></div>';
  }
  function singleBodyHtml(s, q, step, donePids) {
    const done = (s.participants || []).filter(function (p) { return donePids[p.id]; });
    const p = findParticipant(s, step.pid);
    return statusStripHtml(s, q, step, donePids) +
      (done.length ? '<div class="wx-done-list">' + done.map(function (dp) {
        const a = (s.answers[q.id] || {})[dp.id];
        return '<div class="wx-done-card"><div class="wx-dhead">' + avaHtml(dp, 'sm') + '<b>' + esc(dp.name) + '</b>' + behaviorTag(q, a) + '</div>' + cueHtml(q, a) + '</div>';
      }).join('') + '</div>' : '') +
      '<div class="wx-stage rp-card" id="wx-stage">' +
        stageHeadHtml(p, q.type === 'rquestion' ? '正在翻历史记录…' : '正在抽卡作答…') +
        '<div class="wx-stage-body" data-wx-stagebody></div>' +
      '</div>';
  }
  function batchBodyHtml(s, q, step, donePids) {
    return statusStripHtml(s, q, step, donePids) +
      '<div class="wx-batch">' + (s.participants || []).map(function (p) {
        const done = !!donePids[p.id];
        const a = done ? (s.answers[q.id] || {})[p.id] : null;
        return '<div class="wx-pcard rp-card">' +
          '<div class="wx-dhead"><span class="wx-pcard-av">' + avaHtml(p, 'sm') + '</span><b>' + esc(p.name) + '</b>' +
            (done ? behaviorTag(q, a) : '<em class="wx-wait">抽卡中…</em>') + '</div>' +
          (done ? cueHtml(q, a) : '<div class="wx-stage-body" data-wx-pstage="' + esc(p.id) + '"></div>') +
        '</div>';
      }).join('') + '</div>';
  }
  function relayChainHtml(st, q) {
    if (!st.entries.length) return '<div class="wx-chain-empty">还没有人接龙，从「' + esc(q.text || '起始内容') + '」开始。</div>';
    return '<ol class="wx-chain">' + st.entries.map(function (en, i) {
      return '<li class="wx-chain-item' + (en.isUser ? ' me' : '') + '">' +
        '<span class="wx-chain-no">' + (i + 1) + '</span>' +
        '<span class="wx-chain-who">' + esc(en.name) + (en.isUser ? '（我）' : '') + '</span>' +
        '<span class="wx-chain-text">' + esc(en.text) + '</span>' +
        (en.broken ? '<em class="wx-btag">断链</em>' : '') +
      '</li>';
    }).join('') + '</ol>';
  }
  function relayNeedHintHtml(s, q) {
    const need = relayNeedChar(s, q);
    if (!need) return '<p class="wx-relay-need">下一棒可以抽任意一张字卡。</p>';
    return '<p class="wx-relay-need">下一棒首字要接上一棒尾字：<b>' + esc(need) + '</b></p>';
  }
  function relayBodyHtml(s, q, st, step) {
    const total = relayTotal(s, q);
    const p = step.kind === 'relayContact' ? findParticipant(s, step.pid) : null;
    const need = relayNeedChar(s, q);
    return '<div class="wx-relay-theme"><span>起始</span>' + esc(q.text || '') + '</div>' +
      '<div class="wx-progress-slim"><span>第 ' + Math.min(total, st.entries.length + 1) + ' / ' + total + ' 棒</span>' +
        (q.config.userJoins ? '<em>你也参与</em>' : '') + '</div>' +
      relayNeedHintHtml(s, q) +
      relayChainHtml(st, q) +
      (p ? '<div class="wx-stage rp-card" id="wx-stage">' + stageHeadHtml(p, need ? '正在抽以「' + need + '」开头的字卡…' : '正在抽一张接龙卡…') +
        '<div class="wx-stage-body" data-wx-stagebody></div></div>' : '') +
      (st.wrapped ? '<p class="wx-hint wx-wrapped">字卡已经用完一轮，后续会自动允许重复抽取。</p>' : '');
  }
  function drawAnswerFrame(el, s, step) {
    const q = s.questions[step.qi];
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const total = s.questions.length;
    const donePids = {};
    if (q.type !== 'relay') {
      const map = s.answers[q.id] || {};
      Object.keys(map).forEach(function (pid) { donePids[pid] = 1; });
    }
    let body;
    if (q.type === 'relay') {
      body = relayBodyHtml(s, q, relayState(s, q), step);
    } else if (step.kind === 'batch') {
      body = batchBodyHtml(s, q, step, donePids);
    } else {
      body = singleBodyHtml(s, q, step, donePids);
    }
    const pct = Math.round((step.qi / Math.max(1, total)) * 100);
    const html = '<div class="rp-sec rp-page wx-screen wx-answer">' +
      '<div class="wx-abar wx-live-head"><button type="button" class="wx-back" data-wx-leave>‹ 离开</button><span class="wx-abar-room"><i aria-hidden="true"></i>' + esc(roomLabel(s)) + '</span>' +
        '<span class="wx-step-pill">' + (step.qi + 1) + ' / ' + total + '</span></div>' +
      '<div class="wx-progress"><span>第 ' + (step.qi + 1) + ' / ' + total + ' 张题卡 · ' + esc(info.name) + '</span><i><b style="width:' + pct + '%"></b></i></div>' +
      '<div class="wx-question-card">' +
        '<span class="wx-qtape" aria-hidden="true"></span>' +
        '<span class="wx-qquote" aria-hidden="true">“</span>' +
        (q.text ? '<p class="wx-question">' + esc(q.text || '') + '</p>' : '') +
        questionImgsHtml(q) +
        (q.type === 'order' && q.config.ruleText ? '<p class="wx-qmeta">排序依据：' + esc(q.config.ruleText) + '</p>' : '') +
        (q.type === 'multi' ? '<p class="wx-qmeta">最少选 ' + esc(String(q.config.min)) + ' 项 · 最多选 ' + esc(String(q.config.max)) + ' 项' + (q.config.allowAll ? ' · 可全选' : '') + '</p>' : '') +
        (q.type === 'vote' ? '<p class="wx-qmeta">每人 ' + esc(String(q.config.votesPerPerson || 1)) + ' 票' + (q.config.allowRepeat ? ' · 可重复选同一项' : '') + '</p>' : '') +
        (q.type === 'relay' ? '<p class="wx-qmeta">共 ' + relayTotal(s, q) + ' 棒 · 首字接尾字' + (q.config.userJoins ? ' · 你也参与' : '') + '</p>' : '') +
      '</div>' + body +
    '</div>';
    const root = swap(el, html, false, { nav: false });
    const back = root.querySelector('[data-wx-leave]');
    if (back) back.addEventListener('click', function () { cancelRun(); showRoom(el); });
    return root;
  }

  /* ---------------- 思考 / 选择动画 ---------------- */
  function thinkDuration(behavior) {
    return replyDelayMs();
  }
  function thinkingLabel(q, behavior) {
    if (behavior === 'hesitate') return '犹豫了一下…';
    if (behavior === 'earnest') return '认真想一想…';
    if (behavior === 'naughty') return '调皮一下…';
    if (behavior === 'all') return '全选看看…';
    if (q.type === 'vote') return '正在投票…';
    if (q.type === 'relay') return '正在抽字卡…';
    if (q.type === 'match') return '正在配对…';
    if (q.type === 'order') return '正在排列…';
    if (q.type === 'blank') return '正在填字卡…';
    if (q.type === 'rquestion') return '正在翻历史记录…';
    if (q.type === 'text') return '正在抽字卡…';
    return '思考中…';
  }
  async function animateReveal(container, q, ans, behavior, token, root) {
    if (!container) return false;
    const dur = thinkDuration(behavior);
    const choice = q.type === 'single' || q.type === 'multi' || q.type === 'judge' || q.type === 'vote';
    if (choice) {
      const entries = effectiveOptionEntries(q);
      const picks = Array.isArray(ans.picks) ? ans.picks : [];
      container.innerHTML = '<div class="wx-anim-opts">' + entries.map(function (e, i) {
        return '<span class="wx-anim-opt" data-wx-aopt="' + i + '"><i class="wx-optletter" aria-hidden="true">' + ('ABCDEFGHIJ'[i] || (i + 1)) + '</i>' +
          (e.img ? imgTag(e.img, 'wx-chip-img', '选项图片') : '') + '<b>' + esc(e.text) + '</b></span>';
      }).join('') + '</div>';
      hydrateImgs(container);
      const nodes = Array.prototype.slice.call(container.querySelectorAll('[data-wx-aopt]'));
      if (!reduceMotion() && nodes.length) {
        const t0 = Date.now();
        const animMs = Math.min(dur, 2200);
        let stepI = 0;
        while (Date.now() - t0 < animMs) {
          if (!alive(token, root)) return false;
          nodes.forEach(function (n) { n.classList.remove('hot'); });
          let idx;
          if (behavior === 'naughty') idx = (stepI * 3 + Math.floor(Math.random() * nodes.length)) % nodes.length;
          else if (behavior === 'hesitate') idx = Math.floor((Date.now() - t0) / 160) % nodes.length;
          else idx = stepI % nodes.length;
          nodes[idx].classList.add('hot');
          stepI++;
          const left = animMs - (Date.now() - t0);
          const waitMs = behavior === 'hesitate' ? 150 : behavior === 'earnest' ? 170 : 105;
          const ok = await sleepAlive(Math.min(waitMs, Math.max(1, left)), token, root);
          if (!ok) return false;
        }
        const rest = dur - (Date.now() - t0);
        if (rest > 0) {
          const ok = await sleepAlive(rest, token, root);
          if (!ok) return false;
        }
      } else {
        const ok = await sleepAlive(dur, token, root);
        if (!ok) return false;
      }
      nodes.forEach(function (n, i) {
        n.classList.remove('hot');
        n.classList.toggle('picked', picks.indexOf(i) >= 0);
      });
      container.classList.add('settled');
      await sleepAlive(reduceMotion() ? 40 : 190, token, root);
      if (!alive(token, root)) return false;
      container.innerHTML = '<div class="wx-reveal">' + cueHtml(q, ans) + '</div>';
      hydrateImgs(container);
      return true;
    }
    container.innerHTML = '<div class="wx-thinking wx-th-' + q.type + '">' +
      '<div class="wx-deck" aria-hidden="true"><i></i><i></i><i class="wx-deck-top"></i></div>' +
      '<em>' + esc(thinkingLabel(q, behavior)) + '</em></div>';
    const ok = await sleepAlive(dur, token, root);
    if (!ok) return false;
    container.innerHTML = '<div class="wx-reveal">' + cueHtml(q, ans) + '</div>';
    hydrateImgs(container);
    return true;
  }
  async function playContact(root, el, s, step, token) {
    const q = s.questions[step.qi];
    const behavior = chooseBehavior(s, q, step.pid);
    const ans = makeAnswer(s, q, behavior);
    const body = root.querySelector('[data-wx-stagebody]');
    const ok = await animateReveal(body, q, ans, behavior, token, root);
    if (!ok) return;
    if (!s.answers[q.id]) s.answers[q.id] = {};
    s.answers[q.id][step.pid] = ans;
    saveData();
    if (questionFullyAnswered(s, q)) maybeBackAfterAnswer(s, q);
    await sleepAlive(reduceMotion() ? 80 : 520, token, root);
  }
  async function playBatch(root, el, s, step, token) {
    const q = s.questions[step.qi];
    if (!s.answers[q.id]) s.answers[q.id] = {};
    const jobs = step.pids.map(function (pid) {
      const behavior = chooseBehavior(s, q, pid);
      const ans = makeAnswer(s, q, behavior);
      return { pid: pid, behavior: behavior, ans: ans };
    });
    await Promise.all(jobs.map(async function (job) {
      const body = root.querySelector('[data-wx-pstage="' + job.pid + '"]');
      const ok = await animateReveal(body, q, job.ans, job.behavior, token, root);
      if (!ok) return;
      s.answers[q.id][job.pid] = job.ans;
      saveData();
    }));
    if (!alive(token, root)) return;
    if (questionFullyAnswered(s, q)) maybeBackAfterAnswer(s, q);
    await sleepAlive(reduceMotion() ? 80 : 560, token, root);
  }
  function pushRelayEntry(s, q, pid, name, text, behavior, broken) {
    const st = relayState(s, q);
    st.entries.push({ pid: pid, name: name, text: text, behavior: behavior, at: Date.now(), isUser: false, broken: !!broken });
    saveData();
  }
  async function playRelayContact(root, el, s, step, token) {
    const q = s.questions[step.qi];
    const pid = step.pid;
    const behavior = chooseBehavior(s, q, pid);
    const res = drawRelayCard(s, q, behavior, false);
    const body = root.querySelector('[data-wx-stagebody]');
    if (!body) return true;
    if (!res || !res.ok) {
      const need = res && res.need ? res.need : '';
      body.innerHTML = '<div class="wx-relay-broken">' +
        '<b>断链了</b>' +
        '<p>' + (need ? '上一棒尾字是「' + esc(need) + '」，当前所选字卡里没有以「' + esc(need) + '」开头的卡。' : '当前所选字卡里没有可用的卡。') + '</p>' +
        '<div class="wx-useracts"><button type="button" class="wx-btn-main wx-btn-sm" data-wx-relay-break>换一张（标记断链）</button>' +
        '<button type="button" class="wx-ghost-btn wx-ghost-sm" data-wx-relay-back>回互动室</button></div>' +
        '<p class="wx-hint">换一张会从内置接龙词库里随机抽一张接上，并在记录里标「断链」。</p>' +
      '</div>';
      const breakBtn = body.querySelector('[data-wx-relay-break]');
      if (breakBtn) breakBtn.addEventListener('click', async function () {
        if (token !== runToken || !alive(token, root)) return;
        breakBtn.disabled = true;
        const forced = drawRelayCard(s, q, behavior, true);
        if (!forced || !forced.ok) { H.toast('没有可用的字卡'); breakBtn.disabled = false; return; }
        body.innerHTML = '<div class="wx-reveal"><span class="wx-btag">断链</span><div class="wx-cardline">' + esc(forced.text) + '</div></div>';
        const p = findParticipant(s, pid);
        pushRelayEntry(s, q, pid, p.name, forced.text, behavior, true);
        const ok2 = await sleepAlive(reduceMotion() ? 80 : 520, token, root);
        if (!ok2) return;
        startAnswer(el, s);
      });
      const backBtn = body.querySelector('[data-wx-relay-back]');
      if (backBtn) backBtn.addEventListener('click', function () { cancelRun(); showRoom(el); });
      /* 交回控制权：等用户点「换一张」后再由 startAnswer 继续，避免 runAnswer 立即重入 */
      return false;
    }
    body.innerHTML = '<div class="wx-thinking wx-th-relay"><div class="wx-deck" aria-hidden="true"><i></i><i></i><i class="wx-deck-top"></i></div><em>' + esc(thinkingLabel(q, behavior)) + '</em></div>';
    const ok = await sleepAlive(thinkDuration(behavior), token, root);
    if (!ok) return;
    body.innerHTML = '<div class="wx-reveal"><div class="wx-cardline">' + esc(res.text) + '</div></div>';
    const p = findParticipant(s, pid);
    pushRelayEntry(s, q, pid, p.name, res.text, behavior, false);
    await sleepAlive(reduceMotion() ? 80 : 520, token, root);
    return true;
  }

  /* ---------------- 用户先作答 / 用户投票 / 用户接龙 ---------------- */
  function drawUserStep(el, s, step, token) {
    cancelRun();
    const q = s.questions[step.qi];
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const total = s.questions.length;
    const isVote = q.type === 'vote';
    const choice = q.type === 'single' || q.type === 'multi' || q.type === 'judge' || q.type === 'vote';
    const entries = choice ? effectiveOptionEntries(q) : [];
    const opts = entries.map(function (e) { return e.text; });
    const allowRepeatVote = isVote && !!q.config.allowRepeat;
    const isBack = !!(q.backQuestion || q.askedBy === 'peer');
    const userFirstOn = isBack ? false : (q.userFirst === true || (q.userFirst === undefined && !!s.allowUserFirst));
    const k = isVote ? Math.max(1, Math.min(3, parseInt(q.config.votesPerPerson, 10) || 1)) : 1;
    const minPick = isVote ? k : (q.type === 'multi' ? Math.max(1, parseInt(q.config.min, 10) || 1) : 1);
    const maxPick = isVote ? k : (q.type === 'multi' ? Math.max(minPick, parseInt(q.config.max, 10) || 1) : 1);
    const titleText = isBack ? '回答 TA 的反问'
      : (isVote ? (allowRepeatVote ? '我的投票（可重复选，共 ' + k + ' 票）' : '我的投票（选 ' + k + ' 项）')
        : '我的回答' + (userFirstOn ? '（可跳过）' : ''));
    let pickerHtml = '';
    if (choice) {
      if (allowRepeatVote) {
        pickerHtml = '<div class="wx-vote-pick">' + entries.map(function (e, i) {
          return '<div class="wx-vprow"><span class="wx-vplabel' + (e.img ? ' has-img' : '') + '">' +
            (e.img ? imgTag(e.img, 'wx-vplabel-img', '选项图片') : '') + '<span>' + esc(e.text) + '</span></span>' +
            '<span class="wx-vpctl"><button type="button" data-wx-udec="' + i + '" aria-label="减一票">−</button>' +
            '<b data-wx-ucount="' + i + '">0</b>' +
            '<button type="button" data-wx-uinc="' + i + '" aria-label="加一票">＋</button></span></div>';
        }).join('') + '</div>';
      } else {
        pickerHtml = '<div class="wx-pickchips">' + entries.map(function (e, i) {
          return '<button type="button" class="wx-pickchip' + (e.img ? ' has-img' : '') + '" data-wx-upick="' + i + '" aria-pressed="false">' +
            (e.img ? imgTag(e.img, 'wx-chip-img', '选项图片') : '') + '<span>' + esc(e.text) + '</span></button>';
        }).join('') + '</div>';
      }
    } else {
      pickerHtml = '<textarea class="id-input wx-ta" data-wx-utext maxlength="400" placeholder="写下你的回答…"></textarea>' +
        '<div class="wx-uimgfield"><span class="wx-mini-k">回答图片<small>可选，最多 ' + MAX_A_IMGS + ' 张</small></span>' +
        '<div class="wx-imgrow" data-wx-uimgrow></div></div>';
    }
    const html = '<div class="rp-sec rp-page wx-screen wx-answer">' +
      '<div class="wx-abar wx-live-head"><button type="button" class="wx-back" data-wx-leave>‹ 离开</button><span class="wx-abar-room"><i aria-hidden="true"></i>' + esc(roomLabel(s)) + '</span>' +
        '<span class="wx-step-pill">' + (isBack ? 'TA 的反问' : (isVote ? '我的投票' : '我先说')) + '</span></div>' +
      '<div class="wx-progress"><span>第 ' + (step.qi + 1) + ' / ' + total + ' 张题卡 · ' + esc(info.name) + '</span><i><b style="width:' + Math.round((step.qi / Math.max(1, total)) * 100) + '%"></b></i></div>' +
      '<div class="wx-question-card"><span class="wx-qtape" aria-hidden="true"></span><span class="wx-qquote" aria-hidden="true">“</span>' +
        (q.text ? '<p class="wx-question">' + esc(q.text || '') + '</p>' : '') + questionImgsHtml(q) + '</div>' +
      '<div class="rp-card wx-userstep">' +
        '<span class="wx-userstep-tape" aria-hidden="true"></span>' +
        '<div class="wx-dhead">' + meAvaHtml() + '<b>' + esc(titleText) + '</b></div>' +
        '<p class="wx-userhint">' + (isBack
          ? '这道题是联系人反问你的，写下你的回答。'
          : (isVote
            ? (allowRepeatVote ? '一共 ' + k + ' 票，可以重复投给同一项。' : '请选择 ' + k + ' 项，再多投就超票了。')
            : (userFirstOn ? '先写下你的回答或添加图片；也可以跳过，让联系人先答。' : '你的回答只保存在本次问心里。'))) + '</p>' +
        pickerHtml +
        '<div class="wx-usum" data-wx-usum>' + (allowRepeatVote ? '已投 0 / ' + k + ' 票' : (choice ? '已选 0 项' : '')) + '</div>' +
        '<div class="wx-useracts">' +
          '<button type="button" class="wx-btn-main wx-btn-sm" data-wx-uconfirm disabled>' + (isBack ? '回答' : (isVote ? '投进票箱' : '放到桌上')) + '</button>' +
          (userFirstOn ? '<button type="button" class="wx-ghost-btn wx-ghost-sm" data-wx-uskip>跳过</button>' : '') +
        '</div>' +
      '</div>' +
      '<p class="wx-footnote">' + (choice ? '你的选择只影响自己这部分记录，不会改变联系人按代码随机抽取的结果。' : '你的文字和图片只保存在问心记录里，不会触发联系人理解或生成后续内容。') + '</p>' +
    '</div>';
    const root = swap(el, html, false, { nav: false });
    const picked = [];
    const counts = opts.map(function () { return 0; });
    let uImgs = [];
    const confirmBtn = root.querySelector('[data-wx-uconfirm]');
    const sumEl = root.querySelector('[data-wx-usum]');
    const textarea = root.querySelector('[data-wx-utext]');
    function totalVotes() { let n = 0; counts.forEach(function (c) { n += c; }); return n; }
    function renderUImgs() {
      const box = root.querySelector('[data-wx-uimgrow]');
      if (!box) return;
      box.innerHTML = uImgs.map(function (ref, i) {
        return '<span class="wx-imgthumb">' + imgTag(ref, '', '回答图片') +
          '<button type="button" class="wx-imgx" data-wx-uimgdel="' + i + '" aria-label="移除回答图片">×</button></span>';
      }).join('') + (uImgs.length < MAX_A_IMGS
        ? '<label class="wx-imgadd"><input type="file" accept="image/*" multiple class="x-file-off" data-wx-uimgfile><span>＋ 图片</span></label>' : '');
      hydrateImgs(box);
    }
    function refresh() {
      let ok = false;
      if (choice) {
        if (allowRepeatVote) {
          const tv = totalVotes();
          root.querySelectorAll('[data-wx-ucount]').forEach(function (b) { b.textContent = String(counts[parseInt(b.dataset.wxUcount, 10)] || 0); });
          root.querySelectorAll('[data-wx-uinc]').forEach(function (b) {
            const i = parseInt(b.dataset.wxUinc, 10);
            b.disabled = tv >= k || counts[i] >= k;
            b.classList.toggle('on', counts[i] > 0);
          });
          root.querySelectorAll('[data-wx-udec]').forEach(function (b) {
            const i = parseInt(b.dataset.wxUdec, 10);
            b.disabled = counts[i] <= 0;
          });
          if (sumEl) sumEl.textContent = '已投 ' + tv + ' / ' + k + ' 票';
          ok = tv === k;
        } else {
          root.querySelectorAll('[data-wx-upick]').forEach(function (b) {
            const i = parseInt(b.dataset.wxUpick, 10);
            const on = picked.indexOf(i) >= 0;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          if (sumEl) sumEl.textContent = '已选 ' + picked.length + ' 项' + (isVote ? ' / ' + k : (q.type === 'multi' ? '（' + minPick + '–' + maxPick + '）' : ''));
          ok = isVote ? picked.length === k : (picked.length >= minPick && picked.length <= maxPick);
        }
      } else {
        const txt = textarea ? textarea.value.trim() : '';
        ok = !!txt || uImgs.length > 0;
        if (sumEl) sumEl.textContent = (txt ? txt.length + ' 字' : '') + (txt && uImgs.length ? ' · ' : '') + (uImgs.length ? uImgs.length + ' 张图' : '');
      }
      if (confirmBtn) confirmBtn.disabled = !ok;
    }
    root.addEventListener('change', async function (e) {
      const inp = e.target && e.target.closest ? e.target.closest('[data-wx-uimgfile]') : null;
      if (!inp || !inp.files || !inp.files.length) return;
      const remain = MAX_A_IMGS - uImgs.length;
      if (remain <= 0) { H.toast('最多添加 ' + MAX_A_IMGS + ' 张图片'); return; }
      if (inp.files.length > remain) H.toast('最多 ' + MAX_A_IMGS + ' 张，只保留前 ' + remain + ' 张', 2200);
      const added = await readImageFiles(inp.files, remain, 'wx-a');
      if (!added.length) { H.toast('图片读取失败，请换一张试试'); return; }
      if (!root.isConnected) return;
      uImgs = uImgs.concat(added).slice(0, MAX_A_IMGS);
      renderUImgs();
      refresh();
    });
    root.addEventListener('click', async function (e) {
      const t = e.target;
      if (t.closest('[data-wx-leave]')) { cancelRun(); showRoom(el); return; }
      const uimgDel = t.closest('[data-wx-uimgdel]');
      if (uimgDel) {
        const idx = parseInt(uimgDel.dataset.wxUimgdel, 10);
        if (isFinite(idx) && idx >= 0 && idx < uImgs.length) uImgs.splice(idx, 1);
        renderUImgs();
        refresh();
        return;
      }
      if (t.closest('[data-wx-uskip]')) {
        s.userAnswers[q.id] = { done: true, skipped: true, at: Date.now() };
        saveData();
        startAnswer(el, s);
        return;
      }
      if (t.closest('[data-wx-uconfirm]')) {
        if (confirmBtn && confirmBtn.disabled) return;
        let ua;
        if (choice) {
          let picks;
          if (allowRepeatVote) {
            picks = [];
            counts.forEach(function (c, i) { for (let j = 0; j < c; j++) picks.push(i); });
          } else picks = picked.slice();
          ua = { done: true, skipped: false, at: Date.now(), picks: picks };
        } else {
          const text = textarea ? textarea.value.trim() : '';
          if (!text && !uImgs.length) { H.toast('先写一点内容或添加图片'); return; }
          ua = { done: true, skipped: false, at: Date.now(), text: text.slice(0, 400), images: uImgs.slice(0, MAX_A_IMGS) };
        }
        s.userAnswers[q.id] = ua;
        saveData();
        startAnswer(el, s);
        return;
      }
      const upick = t.closest('[data-wx-upick]');
      if (upick) {
        const i = parseInt(upick.dataset.wxUpick, 10);
        if (isVote || q.type === 'single' || q.type === 'judge') {
          if (maxPick === 1) { picked.length = 0; picked.push(i); }
          else {
            const at = picked.indexOf(i);
            if (at >= 0) picked.splice(at, 1);
            else if (picked.length < maxPick) picked.push(i);
            else { H.toast('最多选 ' + maxPick + ' 项'); }
          }
        } else {
          const at = picked.indexOf(i);
          if (at >= 0) picked.splice(at, 1);
          else if (picked.length < maxPick) picked.push(i);
          else H.toast('最多选 ' + maxPick + ' 项');
        }
        refresh();
        return;
      }
      const uinc = t.closest('[data-wx-uinc]');
      if (uinc) {
        const i = parseInt(uinc.dataset.wxUinc, 10);
        if (totalVotes() < k && counts[i] < k) { counts[i]++; refresh(); }
        return;
      }
      const udec = t.closest('[data-wx-udec]');
      if (udec) {
        const i = parseInt(udec.dataset.wxUdec, 10);
        if (counts[i] > 0) { counts[i]--; refresh(); }
        return;
      }
    });
    if (textarea) textarea.addEventListener('input', refresh);
    renderUImgs();
    refresh();
  }
  function drawRelayUserStep(el, s, step, token) {
    cancelRun();
    const q = s.questions[step.qi];
    const info = TYPE_INFO[q.type] || TYPE_INFO.relay;
    const total = s.questions.length;
    const st = relayState(s, q);
    const html = '<div class="rp-sec rp-page wx-screen wx-answer">' +
      '<div class="wx-abar wx-live-head"><button type="button" class="wx-back" data-wx-leave>‹ 离开</button><span class="wx-abar-room"><i aria-hidden="true"></i>' + esc(roomLabel(s)) + '</span>' +
        '<span class="wx-step-pill">轮到我</span></div>' +
      '<div class="wx-progress"><span>第 ' + (step.qi + 1) + ' / ' + total + ' 张题卡 · ' + esc(info.name) + '</span><i><b style="width:' + Math.round((step.qi / Math.max(1, total)) * 100) + '%"></b></i></div>' +
      '<div class="wx-question-card"><span class="wx-qtape" aria-hidden="true"></span><span class="wx-qquote" aria-hidden="true">“</span>' +
        (q.text ? '<p class="wx-question">' + esc(q.text || '') + '</p>' : '') + questionImgsHtml(q) +
        '<p class="wx-qmeta">第 ' + Math.min(relayTotal(s, q), st.entries.length + 1) + ' / ' + relayTotal(s, q) + ' 棒 · 轮到你</p></div>' +
      '<div class="wx-relay-theme"><span>起始</span>' + esc(q.text || '') + '</div>' +
      relayNeedHintHtml(s, q) +
      relayChainHtml(st, q) +
      '<div class="rp-card wx-userstep">' +
        '<span class="wx-userstep-tape" aria-hidden="true"></span>' +
        '<div class="wx-dhead">' + meAvaHtml() + '<b>轮到你接龙</b></div>' +
        '<p class="wx-userhint">' + (chainLast(relayLastText(s, q)) ? '下一句首字要接上一棒尾字「' + esc(chainLast(relayLastText(s, q))) + '」；写一个以这个字开头的词或短句（只写一个字也可以），结尾尽量用常见字方便下一棒接上。' : '写一句接在后面的内容；写好后会存进本次接龙，并轮到联系人抽字卡。') + '</p>' +
        '<textarea class="id-input wx-ta" data-wx-utext maxlength="120" placeholder="' + (chainLast(relayLastText(s, q)) ? '以「' + esc(chainLast(relayLastText(s, q))) + '」开头写一句…' : '写下你这一棒…') + '"></textarea>' +
        '<div class="wx-useracts"><button type="button" class="wx-btn-main wx-btn-sm" data-wx-uconfirm disabled>接上</button></div>' +
      '</div>' +
    '</div>';
    const root = swap(el, html, false, { nav: false });
    const ta = root.querySelector('[data-wx-utext]');
    const okBtn = root.querySelector('[data-wx-uconfirm]');
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-wx-leave]')) { cancelRun(); showRoom(el); return; }
      if (e.target.closest('[data-wx-uconfirm]')) {
        const text = ta ? ta.value.trim() : '';
        if (!text) { H.toast('先写一句再接上'); return; }
        const needNow = relayNeedChar(s, q);
        if (needNow && chainFirst(text) !== needNow) {
          H.toast('要接在尾字「' + needNow + '」后面，首字请用「' + needNow + '」', 2800);
          return;
        }
        st.entries.push({ pid: 'me', name: meName(), text: text.slice(0, 200), isUser: true, at: Date.now() });
        saveData();
        startAnswer(el, s);
      }
    });
    if (ta) ta.addEventListener('input', function () {
      if (okBtn) okBtn.disabled = !ta.value.trim();
    });
  }

  /* ---------------- 结果页 ---------------- */
  function origOptionsHtml(s, q) {
    if (q.type !== 'single' && q.type !== 'multi' && q.type !== 'judge') return '';
    const entries = effectiveOptionEntries(q);
    if (!entries.length) return '';
    const picked = {};
    const map = s.answers[q.id] || {};
    Object.keys(map).forEach(function (pid) {
      const a = map[pid];
      if (a && Array.isArray(a.picks)) a.picks.forEach(function (i) { picked[i] = 1; });
    });
    const ua = s.userAnswers[q.id];
    if (ua && ua.done && !ua.skipped && Array.isArray(ua.picks)) ua.picks.forEach(function (i) { picked[i] = 1; });
    return '<div class="wx-origopts" aria-label="题卡全部选项"><span class="wx-origopts-k">全部选项</span>' +
      entries.map(function (e, i) {
        return '<span class="wx-origopt' + (picked[i] ? ' picked' : '') + (e.img ? ' has-img' : '') + '"><i aria-hidden="true">' + ('ABCDEFGHIJ'[i] || (i + 1)) + '</i>' +
          (e.img ? imgTag(e.img, 'wx-origimg', '选项图片') : '') + '<span>' + esc(e.text) + '</span></span>';
      }).join('') + '</div>';
  }
  function renderResultQuestion(s, q, qi, parsed) {
    const info = TYPE_INFO[q.type] || TYPE_INFO.single;
    const isBack = !!(q && (q.backQuestion || q.askedBy === 'peer'));
    let meta = '';
    if (q.type === 'multi') meta = '最少选 ' + q.config.min + ' 项 · 最多选 ' + q.config.max + ' 项' + (q.config.allowAll ? ' · 允许全选' : '');
    else if (q.type === 'order' && q.config.ruleText) meta = '排序依据：' + q.config.ruleText;
    else if (q.type === 'judge' && q.config.keyOn) meta = '标准答案：' + (effectiveOptions(q)[q.config.keyIdx] || '');
    else if (q.type === 'vote') meta = '每人 ' + (q.config.votesPerPerson || 1) + ' 票' + (q.config.allowRepeat ? ' · 可重复' : '') + (q.config.userJoins ? ' · 我也参与' : '');
    else if (q.type === 'relay') meta = '共 ' + relayTotal(s, q) + ' 棒' + (q.config.userJoins ? ' · 我也参与' : '');
    const showText = function (v) { return parsed ? RK.highlight(v || '', parsed) : esc(v || ''); };
    let inner = '<div class="wx-qsec-head"><span class="wx-qsec-no">' + (isBack ? '反问' : ('题卡 ' + (qi + 1))) + '</span><span class="wx-typebadge">' + typeIcon(q.type) + (isBack ? '反问 · ' : '') + esc(info.name) + '</span></div>' +
      (q.text ? '<p class="wx-question">' + showText(q.text) + '</p>' : '') +
      questionImgsHtml(q) +
      (meta ? '<p class="wx-qmeta">' + showText(meta) + '</p>' : '') +
      origOptionsHtml(s, q);
    if (q.type === 'relay') {
      const st = relayState(s, q);
      inner += '<div class="wx-relay-theme"><span>起始</span>' + showText(q.text) + '</div>' +
        (st.entries.length ? '<ol class="wx-chain">' + st.entries.map(function (en, i) {
          const bmap = BEHAVIOR_LABEL.relay || {};
          return '<li class="wx-chain-item' + (en.isUser ? ' me' : '') + '">' +
            '<span class="wx-chain-no">' + (i + 1) + '</span>' +
            '<span class="wx-chain-who">' + esc(en.name) + (en.isUser ? '（我）' : '') + '</span>' +
            '<span class="wx-chain-text">' + esc(en.text) + '</span>' +
            (en.broken ? '<em class="wx-btag">断链</em>' : '') +
            (en.behavior && bmap[en.behavior] ? '<em class="wx-btag">' + esc(bmap[en.behavior]) + '</em>' : '') + '</li>';
        }).join('') + '</ol>' : '<div class="wx-empty">还没有接龙内容。</div>') +
        (st.wrapped ? '<p class="wx-cue-note">字卡不足时已自动允许重复抽取。</p>' : '');
      return '<div class="rp-card wx-qsec">' + inner + '</div>';
    }
    const ua = s.userAnswers[q.id];
    if (isBack) {
      inner += '<div class="wx-resp wx-resp-me"><div class="wx-dhead">' + meAvaHtml() + '<b>我的回答</b>' + (ua && ua.done ? '' : '<span class="wx-btag">待回答</span>') + '</div>' +
        (ua && ua.done ? userAnswerCueHtml(q, ua) : '<p class="wx-cue-note">这道反问还没有回答。</p>') + '</div>';
      return '<div class="rp-card wx-qsec">' + inner + '</div>';
    }
    if (q.type !== 'rquestion' && q.type !== 'vote' && q.type !== 'relay' && ua && ua.done && !ua.skipped) {
      inner += '<div class="wx-resp wx-resp-me"><div class="wx-dhead">' + meAvaHtml() + '<b>我的回答</b><span class="wx-btag">先作答</span></div>' + userAnswerCueHtml(q, ua) + '</div>';
    }
    const map = s.answers[q.id] || {};
    (s.participants || []).forEach(function (p) {
      const a = map[p.id];
      inner += '<div class="wx-resp"><div class="wx-dhead">' + avaHtml(p, 'sm') + '<b>' + esc(p.name) + '</b>' + (a ? behaviorTag(q, a) : '') + '</div>' +
        (a ? cueHtml(q, a) : '<p class="wx-cue-note">没有作答记录。</p>') + '</div>';
    });
    if (q.type === 'vote') {
      const t = tallyVote(s, q);
      inner += '<div class="wx-resp wx-resp-tally"><div class="wx-dhead"><b>' + (q.config.showPct ? '票数与占比' : '票数结果') + '</b></div>' + tallyHtml(q, t) + '</div>';
      if (ua && ua.done && !ua.skipped && Array.isArray(ua.picks) && ua.picks.length) {
        const entries = effectiveOptionEntries(q);
        inner += '<div class="wx-resp wx-resp-me"><div class="wx-dhead">' + meAvaHtml() + '<b>我的投票</b></div>' +
          '<div class="wx-cue"><div class="wx-chips">' + ua.picks.map(function (i) { return pickedChipHtml(entries[i] || { text: '', img: '' }); }).join('') + '</div></div></div>';
      }
    }
    if (q.type === 'rquestion') {
      const txt = ua && typeof ua.text === 'string' ? ua.text : '';
      const myImgs = cleanImgRefs(ua && ua.images, MAX_A_IMGS);
      inner += '<div class="wx-myanswer"><div class="wx-dhead">' + meAvaHtml() + '<b>我的回答</b><span class="wx-btag">只保存在问心</span></div>' +
        '<textarea class="id-input wx-ta" data-wx-myans="' + esc(q.id) + '" maxlength="400" placeholder="写下你想回答的话…">' + esc(txt) + '</textarea>' +
        '<div class="wx-myimgfield"><span class="wx-mini-k">回答图片<small>可选，最多 ' + MAX_A_IMGS + ' 张</small></span>' +
        '<div class="wx-imgrow">' +
          myImgs.map(function (ref, i) {
            return '<span class="wx-imgthumb">' + imgTag(ref, '', '回答图片') +
              '<button type="button" class="wx-imgx" data-wx-myimgdel="' + esc(q.id) + '" data-wx-idx="' + i + '" aria-label="移除回答图片">×</button></span>';
          }).join('') +
          (myImgs.length < MAX_A_IMGS
            ? '<label class="wx-imgadd"><input type="file" accept="image/*" multiple class="x-file-off" data-wx-myimgfile="' + esc(q.id) + '"><span>＋ 图片</span></label>'
            : '') +
        '</div></div>' +
        '<div class="wx-useracts"><button type="button" class="id-btn wx-mini" data-wx-savemyans="' + esc(q.id) + '">保存我的回答</button></div>' +
        '<p class="wx-hint">你的回答不会触发联系人继续生成或回应。</p></div>';
    }
    return '<div class="rp-card wx-qsec">' + inner + '</div>';
  }
  /* ---------------- 注册桌面应用 ---------------- */
  H.register('wenxin', {
    title: '问心',
    build: function (el) {
      dataCid = activeCid();
      DATA = loadDataFor(dataCid);
      dataRev++;
      try { ensureSessions(); } catch (e) {}
      draft = null; composeMode = false; showHome(el);
    }
  });

  window.addEventListener('yanio:panel-close', function () {
    cancelRun();
    draft = null;
    composeMode = false;
    lastWenxinEl = null;
    activeRoot = null;
  });
  window.addEventListener('yanio:quick-app-close', function (e) {
    if (!e || !e.detail || e.detail.app !== 'wenxin') return;
    cancelRun();
    draft = null;
    composeMode = false;
    lastWenxinEl = null;
    activeRoot = null;
  });
  let wenxinCid = activeCid();
  function wenxinVisible() {
    /* #panel-body 会被所有桌面应用复用：只看 isConnected 会把别的应用误认成问心，
       切换联系人时把雪迹 / 触碰顶成问心页。必须同时确认当前打开的是问心且根节点还在。 */
    return !!(H.current === 'wenxin' && H.panel && !H.panel.hidden &&
      lastWenxinEl && lastWenxinEl.isConnected &&
      activeRoot && activeRoot.isConnected &&
      (!lastWenxinEl.contains || lastWenxinEl.contains(activeRoot)));
  }
  function reloadWenxinForContact() {
    const cid = activeCid();
    if (cid === wenxinCid) return;
    wenxinCid = cid;
    dataCid = cid;
    DATA = loadDataFor(cid);
    dataRev++;
    invalidateIdent();
    if (wenxinVisible()) {
      cancelRun();
      draft = null;
      composeMode = false;
      showHome(lastWenxinEl);
    }
  }
  window.addEventListener('yanio:contact-switched', reloadWenxinForContact);
  window.addEventListener('yanio:contacts-changed', function (e) {
    if (e && e.detail && e.detail.reason === 'switch') reloadWenxinForContact();
    else if (e && e.detail && e.detail.reason === 'sync') reloadWenxinForContact();
  });
  ['yanio:identity', 'yanio:contact-switched', 'yanio:contacts-changed'].forEach(function (name) {
    window.addEventListener(name, invalidateIdent);
  });
  window.addEventListener('storage', function (e) {
    if (!e || !e.key || e.key === 'yanio.chat.style.v1' || e.key === 'yanio.contacts.v1') invalidateIdent();
  });

  /* 供调试 / 测试查看数据结构（不暴露写入口） */
  H.wenxin = {
    get data() { return DATA; },
    get draft() { return draft; },
    /* 只暴露纯读辅助给单测（node tools/test-core.js） */
    chainFirst: chainFirst,
    chainLast: chainLast,
    relayCards: relayCards
  };
})();
