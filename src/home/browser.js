/* yanio · 桌面：浏览器
   站内搜索：直接嵌手机版搜索结果（神马），全部在站内打开，不做跳转、不走代理。
   搜到的东西可以「发给 TA」，写进聊天记录（yanio.chat.v1）。 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  /* 联系人手机里直接跑桌面同一份原生浏览器页（H.pov==='ta'）：只读联系人手机本地搜索记录，不联网 */
  const POV = !!(H && H.pov === 'ta');

  const SEARCH = 'https://m.sm.cn/s?q=';
  const BILI_SEARCH = 'https://m.bilibili.com/search?keyword=';
  const BILI_VIDEO = 'https://www.bilibili.com/video/';
  const BILI_OPEN = 'https://m.bilibili.com/video/';
  /* 旧版 html5 移动播放器：支持 quality/qn 参数，能按请求切清晰度；
     新版 player.bilibili.com 嵌入页会忽略 quality 且把站外嵌入锁在 360P */
  const BILI_H5_PLAYER = 'https://www.bilibili.com/blackboard/html5mobileplayer.html?';
  /* html5 播放器实际可用的档位只有 360P / 720P（最高由 B 站按视频/登录回落），不再放无效的 1080P/480P 假档位 */
  const WATCH_QUALITY = [127, 64, 16];
  const WATCH_QUALITY_LABEL = { 127: '最高', 64: '720P', 16: '360P' };
  function watchCanAutoplay() {
    try {
      if (navigator.userActivation && typeof navigator.userActivation.isActive === 'boolean') return navigator.userActivation.isActive;
    } catch (e) {}
    return true;
  }
  function biliPlayerSrc(idObj, qn, opts) {
    opts = opts || {};
    const bvid = idObj && idObj.bvid ? String(idObj.bvid) : '';
    const aid = idObj && idObj.aid ? String(idObj.aid) : '';
    const page = Math.max(1, Number(idObj && idObj.page) || 1);
    const q = WATCH_QUALITY.indexOf(Number(qn)) >= 0 ? Number(qn) : 127;
    const params = [
      bvid ? ('bvid=' + encodeURIComponent(bvid)) : ('aid=' + encodeURIComponent(aid)),
      'page=' + encodeURIComponent(page),
      'p=' + encodeURIComponent(page),
      'quality=' + encodeURIComponent(q),
      'high_quality=1',
      'danmaku=0',
      'hideCoverInfo=1',
      'hideDanmakuButton=1',
      'noFullScreenButton=1'
    ];
    if (opts.autoplay) params.push('autoplay=1');
    return BILI_H5_PLAYER + params.join('&');
  }
  const IS_MOBILE = /Mobile|Android|iPhone|iPad|HarmonyOS/i.test(navigator.userAgent || '');
  /* B 站 m 站按 UA 强跳 www：浏览器若开了「桌面版网站」，手机框里会变成电脑版用不了 */
  function isMobileBrowser() {
    try {
      if (navigator.userAgentData && navigator.userAgentData.mobile === true) return true;
    } catch (e) {}
    return /Mobile|Android|iPhone|iPad|iPod|HarmonyOS|Windows Phone/i.test(navigator.userAgent || '');
  }
  function biliMobileUaHelp(targetUrl) {
    const url = String(targetUrl || 'https://m.bilibili.com/');
    const openTab = function () {
      try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) {}
    };
    const msg = '检测到当前浏览器正在用「桌面版网站 / 电脑 UA」访问，B 站会把 m.bilibili.com 强制跳成电脑版，在手机框里几乎无法使用。请点浏览器菜单（右上角 ⋮）取消勾选「桌面版网站」后回来重试；也可以直接用新标签打开手机版 B 站。';
    if (window.Home && window.Home.confirm) {
      window.Home.confirm('B 站需要手机版 UA', msg, '新标签打开手机版').then(function (ok) {
        if (ok) openTab();
      });
    } else openTab();
  }

  const ICON = {
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    reload: '<path d="M19.2 12a7.2 7.2 0 1 1-2.1-5.1"/><path d="M19.4 4.4v4.4H15"/>',
    open: '<path d="M9 15 15.4 8.6"/><path d="M10.2 8.6h5.2v5.2"/>',
    share: '<path d="M12 15.2V4.4"/><path d="M8.5 7.6 12 4.1l3.5 3.5"/><path d="M5.6 13.4v5.4h12.8v-5.4"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.9"/>',
    search: '<circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/>',
    play: '<path d="M8 5.5v13l11-6.5-11-6.5Z"/>',
    star: '<path d="m12 4.2 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.6l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 4.2Z"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
  }

  /* ---------------- 地址 ---------------- */
  function looksLikeUrl(v) {
    if (/^https?:\/\//i.test(v)) return true;
    return /^[\w-]+(\.[a-z]{2,})(:\d+)?([/?#]|$)/i.test(v);
  }
  function targetOf(v) {
    if (/^https?:\/\//i.test(v)) return v;
    if (looksLikeUrl(v)) return 'https://' + v;
    return SEARCH + encodeURIComponent(v);
  }
  function isSearchUrl(url) {
    return String(url).indexOf(SEARCH) === 0;
  }
  function hostOf(url) {
    let h = url;
    try { h = new URL(url).host; } catch (e) {}
    return String(h || '').replace(/^www\./i, '');
  }
  function shortUrl(url) {
    return String(url).replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }
  function contactName() {
    try {
      if (POV && H.identity && typeof H.identity.get === 'function') {
        const v = H.identity.get('chat');
        if (v && v.peer) return String(v.peer);
      }
      const c = H.contact && H.contact('chat');
      if (c && c.name) return c.name;
    } catch (e) {}
    return POV ? '你' : 'TA';
  }

  /* ---------------- B 站（官方链接 / 官方播放器） ---------------- */
  function biliId(v) {
    const s = String(v || '');
    const pm = s.match(/[?&]p=(\d+)/i) || s.match(/(?:^|\s)p(\d+)\s*$/i);
    const page = pm ? Math.max(1, parseInt(pm[1], 10) || 1) : 1;
    const bv = s.match(/BV[0-9A-Za-z]{10}/);
    if (bv) return { bvid: bv[0], page: page };
    const av = s.match(/\bav(\d+)\b/i);
    if (av) return { aid: av[1], page: page };
    return null;
  }
  function fmtNum(n) {
    n = Number(n) || 0;
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + ' 亿';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
    return String(n);
  }
  function durText(sec) {
    sec = Number(sec) || 0;
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  let biliSeq = 0;
  let biliReq = 0;
  const biliInfoCache = {};
  function biliKeyOf(idObj) {
    if (!idObj) return '';
    if (idObj.bvid) return 'b:' + idObj.bvid;
    if (idObj.aid) return 'a:' + idObj.aid;
    return '';
  }
  function biliFetch(idObj, cb) {
    const name = '__ybili' + (++biliSeq);
    const q = idObj.bvid ? 'bvid=' + encodeURIComponent(idObj.bvid) : 'aid=' + encodeURIComponent(idObj.aid);
    const s = document.createElement('script');
    let done = false;
    function finish(data) {
      if (done) return;
      done = true;
      try { delete window[name]; } catch (e) { window[name] = undefined; }
      if (s.parentNode) s.parentNode.removeChild(s);
      if (data) {
        const at = Date.now();
        if (idObj.bvid) biliInfoCache['b:' + idObj.bvid] = { data: data, at: at };
        if (idObj.aid) biliInfoCache['a:' + idObj.aid] = { data: data, at: at };
        if (data.bvid) biliInfoCache['b:' + data.bvid] = { data: data, at: at };
        if (data.aid) biliInfoCache['a:' + data.aid] = { data: data, at: at };
      }
      cb(data);
    }
    window[name] = function (res) { finish(res && res.code === 0 ? res.data : null); };
    s.onerror = function () { finish(null); };
    s.src = 'https://api.bilibili.com/x/web-interface/view?' + q + '&jsonp=jsonp&callback=' + name;
    document.head.appendChild(s);
    setTimeout(function () { finish(null); }, 8000);
  }
  function biliFetchCached(idObj, cb) {
    const k = biliKeyOf(idObj);
    const c = k ? biliInfoCache[k] : null;
    if (c && Date.now() - c.at < 6 * 3600 * 1000) { cb(c.data); return; }
    biliFetch(idObj, cb);
  }

  /* ---------------- 一起看：联系人的弹幕 / 聊天 ---------------- */
  /* 内置兜底只在字卡库彻底没有可用卡时用；正常回话和其他聊天一样从
     字卡库「聊天 / 主字卡」抽，系统预设 + 自行添加都走同一套停用开关。 */
  const WATCH_LINES = [
    '这段我循环了好几遍', '你也在看吗', '别快进这一段', '画面好好看',
    '声音开小一点', '这里有点想哭', '一起看到结尾吧', '这个镜头我喜欢',
    '刚刚卡了一下', '记得喝水'
  ];
  const WATCH_REPLIES = [
    '嗯，我在看', '这一段我也喜欢', '你看得比我快', '刚刚走神了一下',
    '别跳，等下这段', '好，看到最后', '和你一起看感觉不一样', '记得眨眼', '我在'
  ];
  /* 与聊天页 cardSource / bankFor 同一套分类口径 */
  const WATCH_RULES = [
    { k: ['晚安', '睡了', '困', '睡觉', '好梦'], b: 'night' },
    { k: ['累', '忙', '加班', '辛苦', '烦'], b: 'work' },
    { k: ['想', '喜欢', '爱', '心动', '贴贴'], b: 'miss' },
    { k: ['冷', '降温', '下雨', '天气', '风', '雪'], b: 'snow' },
    { k: ['吃', '饿', '饭', '咖啡', '奶茶'], b: 'food' },
    { k: ['照片', '图', '拍', '好看'], b: 'photo' },
    { k: ['难受', '不开心', '生气', '难过', '哭'], b: 'mood' },
    { k: ['谢谢', '感谢', '在吗', '在干嘛', '干嘛'], b: 'idle' }
  ];
  const WATCH_BANK_PATHS = {
    night: ['reply.晚安'],
    work: ['reply.工作', 'reply.累了'],
    miss: ['reply.想你'],
    snow: ['reply.天气'],
    food: ['reply.吃饭'],
    photo: ['reply.照片'],
    mood: ['reply.难过'],
    idle: ['reply.疑问', 'reply.闲聊', 'reply.通用'],
    poetic: ['reply.通用'],
    warm: ['reply.通用']
  };
  const STK_CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];
  let watchStops = [];
  function watchStop() {
    var pn = document.querySelector('#panel');
    if (pn) pn.classList.remove('watch-fs');
    if (document.fullscreenElement) {
      try { document.exitFullscreen().catch(function () {}); } catch (e) {}
    }
    var bw = document.querySelector('#watch');
    if (bw && bw.parentNode === document.body) bw.parentNode.removeChild(bw);
    try { if (H.closePoke) H.closePoke(); } catch (e) {}
    for (let i = 0; i < watchStops.length; i++) {
      try { watchStops[i](); } catch (e) {}
    }
    watchStops = [];
  }
  function watchLater(fn, ms) {
    const id = setTimeout(fn, ms);
    watchStops.push(function () { clearTimeout(id); });
  }
  function pickLine(list) {
    return list[Math.floor(Math.random() * list.length)];
  }
  function watchHms(ts) {
    const d = new Date(Number(ts) || Date.now());
    const p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function watchDayText(ts) {
    const d = new Date(Number(ts) || Date.now());
    const n = new Date();
    const day0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    const diff = Math.round((today - day0) / 86400000);
    if (diff === 0) return '今天';
    if (diff === 1) return '昨天';
    if (diff === 2) return '前天';
    const y = d.getFullYear() === n.getFullYear() ? '' : d.getFullYear() + '年';
    return y + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  const WATCH_UI_KEY = 'yanio.watch.ui';
  function readWatchUi() {
    let d = null;
    try {
      const raw = localStorage.getItem(WATCH_UI_KEY);
      if (raw) d = JSON.parse(raw);
    } catch (e) {}
    if (!d || typeof d !== 'object') {
      try {
        const raw = sessionStorage.getItem(WATCH_UI_KEY);
        if (raw) d = JSON.parse(raw);
      } catch (e) {}
    }
    return d && typeof d === 'object' ? d : {};
  }
  function saveWatchUi(patch) {
    const cur = readWatchUi();
    const next = Object.assign({}, cur, patch || {});
    try { localStorage.setItem(WATCH_UI_KEY, JSON.stringify(next)); } catch (e) {}
    try { sessionStorage.removeItem(WATCH_UI_KEY); } catch (e) {}
    return next;
  }
  function pageSnapshot(page) {
    const url = String((page && page.url) || '').trim();
    if (!/^https?:\/\//i.test(url)) return null;
    const tag = pageShareTag(page);
    return {
      url: url,
      title: pageTitleOf(page) || hostOf(url),
      host: hostOf(url),
      kind: tag.tag,
      pic: String((page && page.pic) || '').replace(/^http:/i, 'https:'),
      by: String((page && page.by) || '').trim().slice(0, 40),
      desc: String((page && page.desc) || '').trim().slice(0, 200),
      at: Date.now()
    };
  }
  function webHistoryList() {
    const ui = readWatchUi();
    return Array.isArray(ui.webHist)
      ? ui.webHist.filter(function (x) { return x && /^https?:\/\//i.test(String(x.url || '')); })
      : [];
  }
  function webSavedList() {
    const ui = readWatchUi();
    return Array.isArray(ui.webSaved)
      ? ui.webSaved.filter(function (x) { return x && /^https?:\/\//i.test(String(x.url || '')); })
      : [];
  }
  function recordWebVisit(page) {
    if (POV) return;
    const snap = pageSnapshot(page);
    if (!snap || isSearchUrl(snap.url)) return;
    const list = webHistoryList().filter(function (x) { return x.url !== snap.url; });
    list.unshift(snap);
    saveWatchUi({ webHist: list.slice(0, 30) });
  }
  function isWebSaved(url) {
    const u = String(url || '');
    return webSavedList().some(function (x) { return x.url === u; });
  }
  function toggleWebSaved(page) {
    const snap = pageSnapshot(page);
    if (!snap) return false;
    const list = webSavedList().slice();
    const idx = list.findIndex(function (x) { return x.url === snap.url; });
    if (idx >= 0) {
      list.splice(idx, 1);
      saveWatchUi({ webSaved: list });
      return false;
    }
    list.unshift(snap);
    saveWatchUi({ webSaved: list.slice(0, 50) });
    return true;
  }
  const WATCH_REPLY_FALLBACK = {
    pace: { min: 1, max: 40, bubbles: 2 },
    rn: { on: true, pct: 20, tipOn: true, tipPct: 35 },
    poke: { on: true, pct: 10, fmt: 'std', tpl: '' },
    multi: { on: true, pct: 38, min: 2, max: 5, rand: true, syms: ['，', '。', '！', '？', '……', '——'] },
    media: { on: true, sticker: 10, image: 5, voice: 5, emoji: 8, bigEmoji: 30 },
    kao: { on: true, pct: 5 },
    quote: { on: true, pct: 30, selfPct: 15 }
  };
  const WATCH_QUIET = ['对方未读', '那头安静了下来', '对方正在想怎么回复 · 等一下', '这一轮字卡还没抽出来'];
  function watchReplyCfg() {
    try {
      if (window.Y && window.Y.reply) {
        const cfg = window.Y.reply.load();
        if (window.Y.reply.cfgFor) return window.Y.reply.cfgFor('chat', cfg);
        return cfg;
      }
    } catch (e) {}
    return WATCH_REPLY_FALLBACK;
  }
  function watchRoll(p) { return Number(p) > 0 && Math.random() * 100 < Number(p); }
  function watchSpan(a, b) {
    a = Number(a) || 0;
    b = Number(b);
    if (!isFinite(b) || b < a) b = a;
    return a + Math.random() * (b - a);
  }
  function watchMatId() {
    try {
      const d = readChat();
      return (d && d.profile && d.profile.id) || 'ta';
    } catch (e) { return 'ta'; }
  }
  /* 按聊天同一口径从字卡库取卡（含系统预设 + 自行添加，已关的不取） */
  function watchPool(paths) {
    const M = window.Y && window.Y.materials;
    if (!M || !M.pool) return [];
    const id = watchMatId();
    const out = [];
    const seen = {};
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    (Array.isArray(paths) ? paths : [paths]).forEach(function (path) {
      let list = [];
      try { list = M.pool(id, path) || []; } catch (e) { list = []; }
      list.forEach(function (card) {
        if (!card) return;
        const text = String(card.text || card.title || card.name || '').replace(/\s+/g, ' ').trim();
        const src = String(card.src || '').trim();
        const audio = String(card.audio || (card.media === '语音' ? card.src : '') || card.url || '').trim();
        if (!text && !src && !audio) return;
        const key = text + '\u0000' + src + '\u0000' + audio;
        if (seen[key]) return;
        seen[key] = 1;
        out.push({ text: text, src: src, audio: audio, dur: Number(card.dur) || 4, path: path, raw: card });
      });
    });
    return out;
  }
  function watchBankFor(text) {
    const s = String(text || '');
    for (let i = 0; i < WATCH_RULES.length; i++) {
      if (WATCH_RULES[i].k.some(function (k) { return s.indexOf(k) >= 0; })) return WATCH_RULES[i].b;
    }
    return Math.random() < .35 ? 'poetic' : 'idle';
  }
  function watchCardPool(userText) {
    /* 和聊天一样：先看「字卡库 → 聊天 → 主字卡」，没有就按最近一句选回复分类 */
    let pool = watchPool(['import.主字卡']);
    if (pool.length) return pool;
    const bank = watchBankFor(userText);
    pool = watchPool(WATCH_BANK_PATHS[bank] || WATCH_BANK_PATHS.idle);
    if (pool.length) return pool;
    /* 该分类全部被关掉时，再看其它聊天回复分类里有没有可用卡 */
    const M = window.Y && window.Y.materials;
    const paths = [];
    if (M && Array.isArray(M.PATHS)) {
      M.PATHS.forEach(function (p) {
        if (p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0) paths.push(p.path);
      });
    }
    return paths.length ? watchPool(paths) : [];
  }
  /* 字卡库里的卡在公用池 / 专属池全部被停用时返回 true：
     一起看的回话和 emoji 兜底跟聊天页同一口径，不再拿内置数组硬发。 */
  function watchCardMuted(paths) {
    const M = window.Y && window.Y.materials;
    if (!M || !M.pool) return false;
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    const id = watchMatId();
    const pubId = M.PUBLIC_ID || 'public';
    const list = Array.isArray(paths) ? paths : [paths];
    const rawOf = function (sid, path) {
      if (typeof M.importedRaw === 'function') return M.importedRaw(sid, path) || [];
      try {
        const d = typeof M.load === 'function' ? M.load(sid) : null;
        return d && d.text && Array.isArray(d.text[path]) ? d.text[path] : [];
      } catch (e) { return []; }
    };
    const anyEnabled = function (sid, path, arr) {
      if (!arr || !arr.length) return false;
      if (typeof M.isCardDisabled !== 'function') return true;
      for (let i = 0; i < arr.length; i++) {
        if (!M.isCardDisabled(sid, path, arr[i])) return true;
      }
      return false;
    };
    let anyRaw = false;
    for (let i = 0; i < list.length; i++) {
      const path = list[i];
      if (!path) continue;
      const built = typeof M.builtin === 'function' ? (M.builtin(path) || []) : [];
      const pubImp = rawOf(pubId, path);
      const ownImp = (id && id !== pubId) ? rawOf(id, path) : [];
      if (built.length || pubImp.length || ownImp.length) anyRaw = true;
      if (anyEnabled(pubId, path, built)) return false;
      if (anyEnabled(pubId, path, pubImp)) return false;
      if (id && id !== pubId && anyEnabled(id, path, ownImp)) return false;
    }
    return anyRaw;
  }
  function watchChatTextPaths() {
    const M = window.Y && window.Y.materials;
    const paths = ['import.主字卡'];
    if (M && Array.isArray(M.PATHS)) {
      M.PATHS.forEach(function (p) {
        if (p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0) paths.push(p.path);
      });
    }
    return paths;
  }
  function watchPickCards(userText, n) {
    let pool = watchCardPool(userText).filter(function (c) { return c && c.text; });
    let texts = pool.map(function (c) { return c.text; });
    if (!texts.length) {
      const M = window.Y && window.Y.materials;
      if (M && M.pool && watchCardMuted(watchChatTextPaths())) return [];
      texts = WATCH_REPLIES.slice();
    }
    const out = [];
    let bag = texts.slice();
    while (out.length < n) {
      if (!bag.length) bag = texts.slice();
      const i = Math.floor(Math.random() * bag.length);
      out.push(bag.splice(i, 1)[0]);
    }
    return out;
  }
  function watchJoinCards(parts, cfg) {
    const list = parts.filter(function (x) { return x !== '' && x != null; });
    if (list.length <= 1) return list.join('');
    const ends = '，。！？…—、；：';
    const multi = (cfg && cfg.multi) || WATCH_REPLY_FALLBACK.multi;
    let out = String(list[0]);
    for (let i = 1; i < list.length; i++) {
      let sym = ' ';
      if (multi.rand && multi.syms && multi.syms.length) sym = pickLine(multi.syms);
      const prev = out.slice(-1);
      if (sym !== ' ' && sym !== '\n' && ends.indexOf(prev) >= 0) sym = ' ';
      out += sym + String(list[i]);
    }
    return out;
  }
  function watchPickMatItem(path, needSrc) {
    let list = watchPool([path]);
    if (needSrc) list = list.filter(function (c) { return !!c.src; });
    return list.length ? pickLine(list) : null;
  }
  function watchPickVoice() {
    const list = watchPool(['import.语音']).filter(function (c) { return !!c.audio; });
    if (!list.length) return null;
    const c = pickLine(list);
    return { kind: 'voice', dur: Math.max(1, Math.round(Number(c.dur) || 4)), audio: c.audio, text: c.text || '语音' };
  }
  function watchRollMedia(cfg) {
    const m = cfg && cfg.media;
    if (!m || m.on === false) return null;
    if (watchRoll(m.sticker)) {
      const card = watchPickMatItem('import.表情包');
      if (card && card.src) return { kind: 'image', img: card.src, text: card.text || '表情', sticker: 1 };
      if (card && card.text) return { kind: 'sticker', text: card.text };
    }
    if (watchRoll(m.image)) {
      const card = watchPickMatItem('import.图片', true);
      if (card) return { kind: 'image', img: card.src, text: card.text || '' };
    }
    if (watchRoll(m.voice)) {
      const v = watchPickVoice();
      if (v) return v;
    }
    if (watchRoll(m.emoji)) {
      const card = watchPickMatItem('import.emoji');
      if (card && card.text) {
        const out = { kind: 'emoji', text: card.text };
        if (watchRoll(m.bigEmoji)) out.big = 1;
        return out;
      }
      if (watchCardMuted('import.emoji')) return null;
      const emo = pickLine(['🌙', '☕️', '❄️', '🐈', '🫧', '🌿', '🍂', '💭']);
      return { kind: 'emoji', text: emo, big: watchRoll(m.bigEmoji) ? 1 : 0 };
    }
    return null;
  }
  function watchPickQuote(cfg, mine, ta) {
    if (!cfg || !cfg.quote || !cfg.quote.on || !watchRoll(cfg.quote.pct)) return null;
    if (ta && watchRoll(cfg.quote.selfPct)) return { from: 'ta', text: String(ta).slice(0, 60) };
    if (mine) return { from: 'me', text: String(mine).slice(0, 60) };
    return null;
  }
  function watchComposeOne(cfg, userText, quote) {
    const med = watchRollMedia(cfg);
    if (med) return med;
    const multi = (cfg && cfg.multi) || WATCH_REPLY_FALLBACK.multi;
    const n = (multi.on && watchRoll(multi.pct))
      ? Math.max(2, Number(multi.min) || 2) + Math.floor(Math.random() * Math.max(1, (Number(multi.max) || 5) - Math.max(2, Number(multi.min) || 2) + 1))
      : 1;
    const cards = watchPickCards(userText, n);
    if (!cards.length) return null;
    const item = { kind: 'text', text: watchJoinCards(cards, cfg) };
    if (quote) item.quote = quote;
    if (cfg && cfg.kao && cfg.kao.on && watchRoll(cfg.kao.pct)) {
      const kao = watchPickMatItem('import.颜文字');
      if (kao && kao.text) item.kao = kao.text;
    }
    return item;
  }
  function watchPickPokeForTa() {
    const list = watchPool(['import.拍一拍']);
    const card = list.length ? pickLine(list) : null;
    const action = card ? card.text : '';
    let key = '';
    if (card && card.raw) {
      const system = !!card.raw.system;
      const group = card.raw.group ? String(card.raw.group).trim() : (system ? '常用' : '未分组');
      key = (system ? 'preset' : 'added') + '::' + group;
    }
    let pf = { fmt: 'std', tpl: '' };
    try {
      const R = window.Y && window.Y.reply;
      if (R && R.pokeCfgFor) pf = R.pokeCfgFor(key, R.load());
    } catch (e) {}
    const out = { kind: 'poke', text: action, pokeFmt: pf.fmt || 'std' };
    if (out.pokeFmt === 'tpl' && pf.tpl) out.pokeTpl = String(pf.tpl).slice(0, 120);
    return out;
  }
  const WATCH_QUIET_EVENTS = [
    { id: 'unread', me: '对方未读', ta: '消息已读 · 暂未回复' },
    { id: 'quiet', me: '那头安静了下来', ta: '聊天安静了一会儿' },
    { id: 'think', me: '对方正在想怎么回复 · 等一下', ta: '正在想怎么回复这条消息…' },
    { id: 'draft', me: '对方打了几个字又删掉了', ta: '打了几个字 · 又删掉了' },
    { id: 'alone', me: '字卡没抽到合适的 · 稍后再看', ta: '这一轮字卡没抽到合适的回复' },
    { id: 'blocked', me: '消息被阻挡 · 需要静心等待', ta: '信号被阻挡 · 一条消息暂未送达', block: true }
  ];
  function watchParseQuiet(card) {
    if (!card) return null;
    const raw = card.raw || {};
    let me = String(card.text || '').trim();
    let ta = String(raw.ta || raw.taText || '').trim();
    let block = !!(raw.block || raw.quietBlock);
    const id = String(raw.ev || raw.event || '').trim();
    const blk = /\s*(?:[\[【(（]\s*阻挡\s*[\]】)）]|[|｜]\s*阻挡)\s*$/;
    if (blk.test(me)) { block = true; me = me.replace(blk, '').trim(); }
    const sp = me.match(/^(.*?)\s*(?:→|->|｜|\|)\s*(.*)$/);
    if (sp) { me = sp[1].trim(); if (!ta) ta = sp[2].trim(); }
    if (!me) return null;
    if (!ta) ta = me;
    return { id: id, me: me, ta: ta, block: block };
  }
  function watchQuietList() {
    const out = [];
    watchPool(['readno.已读不回原因']).forEach(function (c) {
      const ev = watchParseQuiet(c);
      if (ev) out.push(ev);
    });
    if (out.length) return out;
    if (watchCardMuted('readno.已读不回原因')) return [];
    return WATCH_QUIET_EVENTS.slice();
  }
  function watchPickQuietEvent(cfg) {
    const pool = watchQuietList();
    if (!pool.length) return null;
    const rn = (cfg && cfg.rn) || {};
    if (rn.tipOn !== false && watchRoll(rn.tipPct == null ? 35 : rn.tipPct)) return pickLine(pool);
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].block) return pool[i];
    }
    return pool[0];
  }
  function watchQuietLine() {
    const ev = watchPickQuietEvent({ rn: { tipOn: false } });
    if (ev) return ev.me;
    if (watchCardMuted('readno.已读不回原因')) return '';
    return pickLine(WATCH_QUIET);
  }
  function watchPickDm() {
    const pool = watchCardPool('').filter(function (c) { return c && c.text && !c.src; });
    if (pool.length) return String(pickLine(pool).text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const M = window.Y && window.Y.materials;
    if (M && M.pool && watchCardMuted(watchChatTextPaths())) return '';
    return String(pickLine(WATCH_LINES) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  }
  function watchChatNames() {
    let me = '用户';
    try {
      const d = readChat();
      const p = (d && d.profile) || {};
      me = String(p.me || '').trim() || '用户';
    } catch (e) {}
    if (!me || me === '序' || me === '我') me = '用户';
    return { me: me, peer: contactName() };
  }
  function watchMediaSrc(ref) {
    if (!ref) return '';
    if (String(ref).indexOf('mref:') !== 0) return String(ref);
    const m = window.Y && window.Y.store && window.Y.store.media;
    try { if (m && m.src) return m.src(ref) || ''; } catch (e) {}
    return '';
  }
  function hydrateWatchImgs(root) {
    const m = window.Y && window.Y.store && window.Y.store.media;
    if (!m || !root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-wref]'), function (img) {
      const ref = img.getAttribute('data-wref');
      if (!ref || img.dataset.wloading === '1') return;
      img.dataset.wloading = '1';
      let name = ref;
      try { name = m.nameFrom ? m.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
      if (m.getRaw) {
        m.getRaw(name).then(function (v) {
          if (v && img.isConnected) {
            img.src = v;
            img.removeAttribute('data-wref');
          }
        }, function () {});
      }
    });
  }
  function watchPokeLine(m, who, names) {
    const R = window.Y && window.Y.reply;
    if (R && R.pokeSay) {
      return R.pokeSay(m.from, m.text || '', names, m.pokeFmt || 'std', m.pokeTpl || '');
    }
    const n = names || { me: '用户', peer: who || '联系人' };
    const a = String(m.text || '').trim();
    const from = m.from === 'me' ? n.me : n.peer;
    const other = m.from === 'me' ? n.peer : n.me;
    if (!a) return from + ' 拍了拍 ' + other;
    if (m.pokeFmt === 'raw') return a;
    const act = a.replace(/^我/, '');
    if (m.pokeFmt === 'subj') return from + ' ' + act;
    if (m.pokeFmt === 'tpl') {
      const t = String(m.pokeTpl || '').trim() || '{拍} {动作}';
      return t.replace(/\{我\}/g, n.me).replace(/\{TA\}/g, n.peer)
        .replace(/\{拍\}/g, from).replace(/\{被拍\}/g, other).replace(/\{动作\}/g, act);
    }
    return from + ' ' + act.replace(/你(?!们)/g, other);
  }

  /* ---------------- 分享 ---------------- */
  /* 聊天 / 短信 / 私信里的链接卡点过来：先记下网址，面板一打开就直接开它 */
  let pendingUrl = '';
  let browserNav = null;
  let shareLastChannel = 'chat';
  let shareLastCid = '';
  function readChat() {
    let d = null;
    try { d = window.Y.store.chat(); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.messages)) d.messages = [];
    if (!d.profile) {
      d.profile = { id: 'ta', name: '联系人', me: '用户', status: 'yanio · 在线', avatarImg: '', signature: '' };
    }
    if (!d.meta) d.meta = { used: {}, lastReplyAt: 0, statusAt: Date.now() };
    if (!d.v) d.v = 1;
    return d;
  }
  function contactsApi() {
    try { return window.Y && window.Y.contacts ? window.Y.contacts : null; } catch (e) { return null; }
  }
  function activeContactId() {
    const C = contactsApi();
    if (C && typeof C.activeId === 'function') {
      try { const id = C.activeId(); if (id) return String(id); } catch (e) {}
    }
    try {
      const d = window.Y && Y.store ? Y.store.chat() : null;
      if (d && d.profile && d.profile.id) return String(d.profile.id);
    } catch (e) {}
    return 'ta';
  }
  function shareContactList() {
    if (POV) return [{ id: activeContactId(), name: contactName() }];
    const C = contactsApi();
    if (C && typeof C.list === 'function') {
      try {
        const raw = C.list() || [];
        if (raw.length) return raw.map(function (c) {
          return { id: String(c.id), name: String(c.name || '联系人') };
        });
      } catch (e) {}
    }
    return [{ id: activeContactId(), name: contactName() }];
  }
  function shareContactName(cid, channel) {
    if (POV) return contactName();
    const C = contactsApi();
    const ctx = channel === 'sms' ? 'sms' : channel === 'dm' ? 'moments' : 'chat';
    if (C && typeof C.name === 'function') {
      try { const n = C.name(cid, ctx); if (n) return String(n); } catch (e) {}
    }
    const list = shareContactList();
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === String(cid)) return list[i].name;
    }
    return contactName();
  }
  function pageTitleOf(page) {
    if (!page) return '';
    const raw = String(page.title || page.q || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    if (looksLikeUrl(raw)) {
      const u = targetOf(raw);
      if (!isSearchUrl(u)) {
        const L = window.Y && window.Y.links;
        try {
          if (L && L.meta) {
            const m = L.meta(u);
            if (m && m.title) return m.title;
          }
        } catch (e) {}
      }
    }
    return raw;
  }
  function pageShareTag(page) {
    const url = String((page && page.url) || '');
    const bili = (page && page.kind === 'bili') ||
      (/(^|\.)bilibili\.com$/i.test(hostOf(url)) && /\/video\//i.test(url));
    if (bili) return { tag: 'B站视频', label: '浏览器 · B站视频', seal: '视' };
    if (page && page.kind === 'pov') return { tag: '搜索记录', label: 'TA 的浏览器 · 搜索记录', seal: '搜' };
    if (page && page.search) return { tag: '搜索结果', label: '浏览器 · 搜索结果', seal: '网' };
    return { tag: '网页', label: '浏览器 · 网页', seal: '网' };
  }
  function shareThreadText(title, note, url) {
    const bits = [];
    if (title) bits.push(title);
    if (note) bits.push(note);
    bits.push(url);
    return bits.filter(Boolean).join(' ').slice(0, 900);
  }
  function ensureShareThread(cid, channel) {
    if (channel === 'dm') {
      if (typeof H.ensureDmThread === 'function') return H.ensureDmThread(cid);
    } else if (typeof H.ensureContactThread === 'function') {
      return H.ensureContactThread(cid);
    }
    return null;
  }
  function replyTextOfMsgs(list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (!m) continue;
      if (m.kind === 'image') return m.text || '[图片]';
      if (m.kind === 'voice') return '[语音]';
      if (m.kind === 'emoji') return m.text || '[表情]';
      if (m.text) return String(m.text);
    }
    return '[消息]';
  }
  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      const ok = !!(document.execCommand && document.execCommand('copy'));
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function copyLinkText(text) {
    const s = String(text || '');
    if (!s) return;
    const done = function (ok) { if (H.toast) H.toast(ok ? '已复制链接' : '复制失败，请手动复制'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).then(function () { done(true); }, function () { done(fallbackCopy(s)); });
        return;
      }
    } catch (e) {}
    done(fallbackCopy(s));
  }
  function compressShareImage(file, cb) {
    const fname = String((file && file.name) || '');
    const ftype = String((file && file.type) || '').toLowerCase();
    const isGif = ftype === 'image/gif' || /\.gif$/i.test(fname);
    const keepAlpha = /^image\/(png|webp|svg\+xml)$/.test(ftype) || /\.(png|webp|svg)$/i.test(fname);
    const reader = new FileReader();
    reader.onload = function () {
      const raw = String(reader.result || '');
      /* GIF 原样保留动画，不经过 canvas 压成静态图 */
      if (isGif) { cb(raw); return; }
      const img = new Image();
      img.onload = function () {
        try {
          const iw = img.width || 1, ih = img.height || 1;
          const max = 1280;
          const scale = Math.min(1, max / Math.max(iw, ih));
          const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const ctx = cv.getContext('2d');
          if (!ctx) { cb(raw); return; }
          ctx.drawImage(img, 0, 0, w, h);
          let out = '';
          try { out = keepAlpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.82); } catch (e) { out = raw; }
          cb(out || raw);
        } catch (e) { cb(raw); }
      };
      img.onerror = function () { if (H.toast) H.toast('这张图片打不开，换一张 JPG / PNG 试试'); cb(''); };
      img.src = raw;
    };
    reader.onerror = function () { if (H.toast) H.toast('读取图片失败'); cb(''); };
    reader.readAsDataURL(file);
  }
  function storeShareImage(dataUrl, cb) {
    const id = 'share-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try {
      const media = window.Y && Y.store && Y.store.media;
      if (media && media.put) {
        Promise.resolve(media.ready).then(function () { return media.put(id, dataUrl); })
          .then(function (ref) { cb(ref || dataUrl); }, function () { cb(dataUrl); });
        return;
      }
    } catch (e) {}
    cb(dataUrl);
  }
  /* 短信 / 私信落库：保存后按正常发消息的链路触发回复与社交/转发钩子 */
  function deliverToThread(channel, cid, msgs, opts) {
    opts = opts || {};
    const t = ensureShareThread(cid, channel);
    if (!t) return { ok: false, reason: 'no-thread' };
    if (!Array.isArray(t.msgs)) t.msgs = [];
    const list = (Array.isArray(msgs) ? msgs : [msgs]).filter(Boolean);
    list.forEach(function (m) { t.msgs.push(m); });
    let ok = false;
    try { ok = (typeof H.save === 'function') ? (H.save() !== false) : true; } catch (e) { ok = false; }
    if (!ok) return { ok: false, reason: 'save' };
    try { window.dispatchEvent(new CustomEvent('yanio:contacts-changed', { detail: { id: t.id, name: t.name } })); } catch (e) {}
    if (!POV && opts.reply !== false) {
      const text = String(opts.replyText || replyTextOfMsgs(list));
      const cid2 = cid || activeContactId();
      try { if (H.social && H.social.onUserMessage) H.social.onUserMessage(channel, list[list.length - 1], t.msgs, cid2); } catch (e) {}
      try { if (H.relay && H.relay.autoSms) H.relay.autoSms(channel === 'dm' ? '私信' : '短信', text, cid2); } catch (e) {}
      if (channel === 'dm') {
        if (typeof H.contactReply === 'function') { try { H.contactReply(t, text, {}); } catch (e) {} }
      } else if (typeof H.smsReplyTo === 'function') {
        try { H.smsReplyTo(t, text); } catch (e) {}
      }
    }
    return { ok: true, thread: t };
  }
  function sendShare(page, opts) {
    if (typeof opts === 'string') opts = { note: opts };
    opts = opts || {};
    const channel = (opts.channel === 'sms' || opts.channel === 'dm') ? opts.channel : 'chat';
    const list = shareContactList();
    let cid = String(opts.cid || activeContactId() || 'ta');
    if (list.length && !list.some(function (c) { return c.id === cid; })) cid = list[0].id;
    const url = String((page && page.url) || '').trim();
    if (!url) { H.toast('这个页面没有可发送的链接'); return false; }
    const title = String(opts.title || pageTitleOf(page)).replace(/\s+/g, ' ').trim().slice(0, 120) || hostOf(url) || '网页';
    const note = String(opts.note || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const at = Date.now();
    const tag = pageShareTag(page);
    const who = shareContactName(cid, channel);
    const extraImg = String(opts.image || '').trim();
    if (channel === 'chat') {
      const C = contactsApi();
      const active = activeContactId();
      let d = null;
      if (cid === active) {
        try { d = window.Y && Y.store ? Y.store.chat() : null; } catch (e) {}
        if (!d || typeof d !== 'object') d = null;
      }
      if (!d && C && typeof C.chatDoc === 'function') {
        try { d = C.chatDoc(cid); } catch (e) {}
      }
      if (!d) d = readChat();
      if (!Array.isArray(d.messages)) d.messages = [];
      if (!d.profile) d.profile = { id: cid, name: who, me: '用户', status: 'yanio · 在线', avatarImg: '', signature: '' };
      if (!d.meta) d.meta = { used: {}, lastReplyAt: 0, statusAt: Date.now() };
      const from = POV ? 'ta' : 'me';
      if (extraImg) {
        d.messages.push({
          id: 'webimg-' + at.toString(36) + Math.random().toString(36).slice(2, 6),
          from: from,
          viaPhone: POV ? 1 : undefined,
          kind: 'image',
          img: extraImg,
          text: '图片',
          at: at - 1,
          fav: false,
          taFav: 0
        });
      }
      const card = {
        label: tag.label,
        no: '',
        quote: title,
        foot: hostOf(url),
        seal: tag.seal,
        note: note || ''
      };
      if (page.by) card.by = String(page.by).slice(0, 40);
      if (page.desc) card.desc = String(page.desc).slice(0, 200);
      const cover = String(page.pic || '').trim();
      if (cover && page.kind !== 'pov') card.pic = cover;
      d.messages.push({
        id: 'web-' + at.toString(36) + Math.random().toString(36).slice(2, 6),
        from: from,
        viaPhone: POV ? 1 : undefined,
        kind: 'card',
        text: title + (note ? ' · ' + note : ''),
        card: card,
        url: url,
        at: at,
        fav: false,
        taFav: 0
      });
      let ok = false;
      try {
        if (cid !== active && C && typeof C.saveChatDoc === 'function') ok = C.saveChatDoc(cid, d) !== false;
        else if (window.Y && Y.store && typeof Y.store.saveChat === 'function') ok = Y.store.saveChat(d) !== false;
        else if (C && typeof C.saveChatDoc === 'function') ok = C.saveChatDoc(cid, d) !== false;
      } catch (e) { ok = false; }
      if (!ok) { H.toast('聊天记录这次没发出去，请稍后再试'); return false; }
      if (extraImg && !POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
        try { H.msgActions.autoSaveToAlbum(extraImg, title || '图片'); } catch (e) {}
      }
      H.toast('已发给 ' + who + ' · 在聊天里能看到');
      return true;
    }
    /* 短信 / 动态私信：和手动转发同一份会话结构，网址交给链接卡渲染 */
    const from = POV ? 'them' : 'me';
    const msgs = [];
    const attach = extraImg || ((page.kind === 'bili' && page.pic) ? String(page.pic) : '');
    if (attach) {
      const im = { from: from, kind: 'image', img: attach, text: title || '图片', at: at - 1 };
      if (POV) im.viaPhone = 1;
      msgs.push(im);
    }
    const msg = {
      from: from,
      kind: 'text',
      text: note ? (note + ' ' + url) : url,
      linkTitle: title,
      at: at
    };
    if (page.desc) msg.linkDesc = String(page.desc).slice(0, 80);
    if (POV) msg.viaPhone = 1;
    msgs.push(msg);
    const res = deliverToThread(channel, cid, msgs, { replyText: shareThreadText(title, note, url) });
    if (!res.ok) {
      H.toast(res.reason === 'no-thread'
        ? ('还没建立和 ' + who + ' 的' + (channel === 'dm' ? '私信' : '短信') + '会话')
        : '这次没发出去，请稍后再试');
      return false;
    }
    if (extraImg && !POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(extraImg, title || '图片'); } catch (e) {}
    }
    H.toast('已发给 ' + who + ' · 发到' + (channel === 'dm' ? '私信' : '短信'));
    return true;
  }

  function closeShare() {
    const old = document.querySelector('.share-layer');
    if (!old) return;
    if (typeof old._yanioClose === 'function') { try { old._yanioClose(); } catch (e) {} }
    if (old.parentNode) old.remove();
  }
  function mountSheet(layer, onClose) {
    const shell = H.overlayRoot || document.querySelector('.home') || document.body;
    let closed = false;
    let panelWatch = 0;
    shell.appendChild(layer);
    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
    function cleanup() {
      closed = true;
      clearInterval(panelWatch);
      document.removeEventListener('keydown', onKey, true);
      layer._yanioClose = null;
      if (layer.parentNode) layer.remove();
    }
    function close() {
      if (closed) return;
      cleanup();
      if (typeof onClose === 'function') onClose();
    }
    layer._yanioClose = cleanup;
    if (H.panel) {
      panelWatch = setInterval(function () {
        if (!layer.isConnected || (H.panel && H.panel.hidden)) close();
      }, 500);
    }
    document.addEventListener('keydown', onKey, true);
    layer.addEventListener('click', function (e) {
      if (e.target === layer || (e.target && e.target.classList && e.target.classList.contains('share-backdrop'))) close();
    });
    return close;
  }
  function shareSheet(page) {
    closeShare();
    const list = shareContactList();
    let cid = activeContactId() || shareLastCid || (list[0] && list[0].id) || 'ta';
    if (shareLastCid && list.some(function (c) { return c.id === shareLastCid; })) cid = shareLastCid;
    if (list.length && !list.some(function (c) { return c.id === cid; })) cid = list[0].id;
    let channel = (shareLastChannel === 'sms' || shareLastChannel === 'dm') ? shareLastChannel : 'chat';
    const tag = pageShareTag(page);
    const titleDefault = pageTitleOf(page) || hostOf(page.url) || '网页';
    const url = String(page.url || '');
    const multi = list.length > 1;
    const cover = (page.kind !== 'pov' && page.pic) ? String(page.pic) : '';
    const by = String(page.by || '').trim();
    const desc = String(page.desc || '').trim();
    let attach = null;
    let attachBusy = false;

    const layer = document.createElement('div');
    layer.className = 'share-layer';
    layer.innerHTML =
      '<div class="share-backdrop" data-share-cancel></div>' +
      '<section class="share-sheet" role="dialog" aria-modal="true" aria-label="分享给联系人">' +
        '<div class="share-grab"></div>' +
        '<div class="share-head"><b id="share-who"></b><span>' + esc(tag.label) + '</span></div>' +
        '<div class="share-channels" role="group" aria-label="发送到">' +
          '<button type="button" data-share-ch="chat">聊天</button>' +
          '<button type="button" data-share-ch="sms">短信</button>' +
          '<button type="button" data-share-ch="dm">动态私信</button>' +
        '</div>' +
        '<div id="share-contacts"></div>' +
        '<div class="share-card">' +
          '<span class="share-card-tag">' + esc(tag.tag) + '</span>' +
          (cover ? '<span class="share-card-cover"><img src="' + esc(cover) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.display=\'none\'"></span>' : '') +
          '<input class="share-card-title" id="share-title" type="search" maxlength="120" value="' + esc(titleDefault) + '" placeholder="标题（可修改）" autocomplete="off" enterkeyhint="next">' +
          '<span class="share-card-url">' + esc(shortUrl(url)) + '</span>' +
          (by ? '<span class="share-card-by">' + esc(by) + '</span>' : '') +
          (desc ? '<span class="share-card-desc">' + esc(desc) + '</span>' : '') +
        '</div>' +
        '<label class="share-note"><input id="share-note" type="search" maxlength="160" placeholder="加一句话（可选）" autocomplete="off" enterkeyhint="send"></label>' +
        '<div class="share-attach">' +
          '<label class="share-attach-btn">＋ 配图（可选）<input id="share-file" type="file" accept="image/*" hidden aria-label="选择配图"></label>' +
          '<span class="share-attach-prev" id="share-prev"></span>' +
        '</div>' +
        '<div class="share-actions">' +
          '<button type="button" class="ghost" data-share-cancel>取消</button>' +
          '<button type="button" class="primary" data-share-send>发送</button>' +
        '</div>' +
      '</section>';
    const close = mountSheet(layer);
    const whoEl = layer.querySelector('#share-who');
    const contactsEl = layer.querySelector('#share-contacts');
    const titleInput = layer.querySelector('#share-title');
    const noteInput = layer.querySelector('#share-note');
    const fileInput = layer.querySelector('#share-file');
    const prevEl = layer.querySelector('#share-prev');

    function paintAttach() {
      if (!prevEl) return;
      if (attachBusy) {
        prevEl.innerHTML = '<span class="share-attach-tip">正在处理图片…</span>';
        return;
      }
      if (!attach) { prevEl.innerHTML = ''; return; }
      prevEl.innerHTML = '<span class="share-attach-chip">' +
        '<img src="' + esc(attach.preview) + '" alt="">' +
        '<span>' + esc(attach.name || '配图') + '</span>' +
        '<button type="button" class="share-attach-rm" data-share-rmimg aria-label="移除配图">×</button>' +
      '</span>';
    }
    function paint() {
      if (whoEl) whoEl.textContent = '发给 ' + shareContactName(cid, channel);
      layer.querySelectorAll('[data-share-ch]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-share-ch') === channel);
      });
      if (contactsEl) {
        contactsEl.innerHTML = multi ? '<div class="share-contacts" role="group" aria-label="选择联系人">' +
          list.map(function (c) {
            return '<button type="button" class="share-contact' + (c.id === cid ? ' on' : '') + '" data-share-cid="' + esc(c.id) + '">' +
              esc(shareContactName(c.id, channel)) + '</button>';
          }).join('') + '</div>' : '';
      }
    }
    paint();
    paintAttach();

    function doSend() {
      if (attachBusy) { H.toast('图片还在处理中，稍等一下'); return; }
      const title = titleInput.value.replace(/\s+/g, ' ').trim().slice(0, 120) || titleDefault;
      const note = noteInput.value.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (sendShare(page, { title: title, note: note, channel: channel, cid: cid, image: attach ? attach.ref : '' })) {
        shareLastChannel = channel;
        shareLastCid = cid;
        close();
      }
    }
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        const f = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!f) return;
        attachBusy = true;
        paintAttach();
        compressShareImage(f, function (dataUrl) {
          if (!dataUrl) { attachBusy = false; paintAttach(); return; }
          storeShareImage(dataUrl, function (ref) {
            attach = { ref: ref, preview: dataUrl, name: f.name || '配图' };
            attachBusy = false;
            paintAttach();
          });
        });
      });
    }
    layer.addEventListener('click', function (e) {
      const cbtn = e.target && e.target.closest ? e.target.closest('[data-share-cid]') : null;
      if (cbtn) { cid = cbtn.getAttribute('data-share-cid') || cid; paint(); return; }
      const chbtn = e.target && e.target.closest ? e.target.closest('[data-share-ch]') : null;
      if (chbtn) {
        const ch = chbtn.getAttribute('data-share-ch');
        channel = (ch === 'sms' || ch === 'dm') ? ch : 'chat';
        paint();
        return;
      }
      if (e.target && e.target.closest && e.target.closest('[data-share-rmimg]')) {
        e.preventDefault();
        attach = null;
        paintAttach();
        return;
      }
      if (e.target && e.target.closest && e.target.closest('[data-share-cancel]')) { close(); return; }
      if (e.target && e.target.closest && e.target.closest('[data-share-send]')) { doSend(); return; }
    });
    noteInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
    titleInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); noteInput.focus(); } });
    if (!IS_MOBILE) {
      setTimeout(function () { try { if (noteInput.isConnected) noteInput.focus(); } catch (e) {} }, 80);
    }
  }
  /* 一起看消息转发：先选联系人与渠道（聊天 / 短信 / 动态私信） */
  function openTargetSheet(opts) {
    closeShare();
    opts = opts || {};
    const list = shareContactList();
    let cid = activeContactId() || shareLastCid || (list[0] && list[0].id) || 'ta';
    if (shareLastCid && list.some(function (c) { return c.id === shareLastCid; })) cid = shareLastCid;
    if (list.length && !list.some(function (c) { return c.id === cid; })) cid = list[0].id;
    const multi = list.length > 1;
    const layer = document.createElement('div');
    layer.className = 'share-layer';
    layer.innerHTML =
      '<div class="share-backdrop" data-share-cancel></div>' +
      '<section class="share-sheet" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || '发送给联系人') + '">' +
        '<div class="share-grab"></div>' +
        '<div class="share-head"><b id="share-who"></b><span>' + esc(opts.sub || '') + '</span></div>' +
        '<div class="share-channels" role="group" aria-label="发送到">' +
          '<button type="button" data-share-ch="chat">聊天</button>' +
          '<button type="button" data-share-ch="sms">短信</button>' +
          '<button type="button" data-share-ch="dm">动态私信</button>' +
        '</div>' +
        '<div id="share-contacts"></div>' +
        '<p class="share-tip">先选联系人，再点渠道即可发送。</p>' +
        '<div class="share-actions">' +
          '<button type="button" class="ghost" data-share-cancel>取消</button>' +
        '</div>' +
      '</section>';
    let picked = false;
    const close = mountSheet(layer, function () { if (!picked && typeof opts.onCancel === 'function') opts.onCancel(); });
    const whoEl = layer.querySelector('#share-who');
    const contactsEl = layer.querySelector('#share-contacts');
    function paint() {
      if (whoEl) whoEl.textContent = (opts.head || '发给 ') + shareContactName(cid, 'chat');
      if (contactsEl) {
        contactsEl.innerHTML = multi ? '<div class="share-contacts" role="group" aria-label="选择联系人">' +
          list.map(function (c) {
            return '<button type="button" class="share-contact' + (c.id === cid ? ' on' : '') + '" data-share-cid="' + esc(c.id) + '">' +
              esc(shareContactName(c.id, 'chat')) + '</button>';
          }).join('') + '</div>' : '';
      }
    }
    paint();
    layer.addEventListener('click', function (e) {
      const cbtn = e.target && e.target.closest ? e.target.closest('[data-share-cid]') : null;
      if (cbtn) { cid = cbtn.getAttribute('data-share-cid') || cid; paint(); return; }
      const chbtn = e.target && e.target.closest ? e.target.closest('[data-share-ch]') : null;
      if (chbtn) {
        const ch = chbtn.getAttribute('data-share-ch');
        const channel = (ch === 'sms' || ch === 'dm') ? ch : 'chat';
        picked = true;
        shareLastChannel = channel;
        shareLastCid = cid;
        close();
        if (typeof opts.onPick === 'function') opts.onPick({ channel: channel, cid: cid });
        return;
      }
      if (e.target && e.target.closest && e.target.closest('[data-share-cancel]')) close();
    });
  }

  /* ---------------- 浏览器 ---------------- */
  function buildBrowser(el) {
    el.innerHTML =
      '<div class="rp-sec rp-page pg-browser">' +
        '<div id="b-hero">' + (POV
          ? H.hero('BROWSER', 'TA 的浏览器',
              '联系人手机里搜过的东西和当时看到的页面摘要；只读本机记录，不联网。')
          : H.hero('BROWSER', '站内搜一搜',
              '搜点什么，或者粘贴链接 / BV 号。结果在站内打开，顺手也能发给 TA。')) + '</div>' +
        '<div class="rp-card browser-bar">' +
          '<input class="id-input" id="b-q" type="search" placeholder="搜索、粘贴链接或 BV 号…" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
          '<button class="id-btn" id="b-go" type="button">搜索</button>' +
          '<button class="id-btn bili-go" id="b-bili" type="button" aria-label="打开哔哩哔哩">B 站</button>' +
        '</div>' +
        '<div id="b-out"></div>' +
      '</div>';
    const out = $('#b-out', el), q = $('#b-q', el), heroEl = $('#b-hero', el);
    const browserState = RK.createState();
    function showHero(on) { if (heroEl) heroEl.hidden = !on; }
    if (!browserNav) browserNav = { stack: [], view: null };
    function backLabel() { return browserNav.stack.length ? '返回' : '搜索记录'; }
    function pushNav(view) {
      if (browserNav.view) browserNav.stack.push(browserNav.view);
      if (browserNav.stack.length > 24) browserNav.stack = browserNav.stack.slice(-24);
      browserNav.view = view;
    }
    function renderView(view) {
      if (!view || view.kind === 'history') { renderHistoryRoot(); return; }
      if (view.kind === 'page') { renderPage(view.st); return; }
      if (view.kind === 'bili') { renderBiliPage(view.idObj); return; }
      if (view.kind === 'watch') { renderWatch(view.info || null, view.idObj); return; }
      if (view.kind === 'povRecord') { renderPovRecord(view.rec); return; }
      renderHistoryRoot();
    }
    function goBack() {
      watchStop();
      const prev = browserNav.stack.pop();
      if (prev) { browserNav.view = prev; renderView(prev); }
      else { browserNav.view = { kind: 'history' }; renderHistoryRoot(); }
    }
    function goHistoryRoot() {
      watchStop();
      browserNav.stack = [];
      browserNav.view = { kind: 'history' };
      renderHistoryRoot();
    }
    function openPovRecord(rec) { pushNav({ kind: 'povRecord', rec: rec }); renderPovRecord(rec); }
    function openBili(idObj) { pushNav({ kind: 'bili', idObj: idObj }); renderBiliPage(idObj); }
    function watch(info, idObj) { pushNav({ kind: 'watch', info: info || null, idObj: idObj }); renderWatch(info, idObj); }
    function page(st) { pushNav({ kind: 'page', st: st }); renderPage(st); }

    function userHistRows(list, parsed) {
      if (!list.length) {
        return '<div class="id-empty">' + (RK.stateHasFilter(browserState) ? '没有匹配的搜索记录。' : '还没有搜索记录。搜点什么，或者直接输入网址。') + '</div>';
      }
      return '<div class="hist-list">' + list.map(function (s) {
        const hi = parsed ? RK.highlight(s, parsed) : esc(s);
        return '<div class="rp-card hist-row">' +
          '<button class="hist-main" type="button" data-q="' + esc(s) + '">' + icon('clock') + '<span>' + hi + '</span></button>' +
          '<button class="hist-share" type="button" data-share-q="' + esc(s) + '" aria-label="把这条发给 TA" title="发给 TA">' + icon('share') + '</button>' +
          '<button class="hist-del" type="button" data-del-q="' + esc(s) + '" aria-label="删除这条搜索记录" title="删除">×</button>' +
        '</div>';
      }).join('') + '</div>';
    }
    function bindUserHistRows() {
      out.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => {
        q.value = b.dataset.q;
        search(b.dataset.q);
      }));
      out.querySelectorAll('[data-share-q]').forEach(b => b.addEventListener('click', () => {
        const v = b.dataset.shareQ;
        const url = targetOf(v);
        shareSheet({ q: v, url: url, search: isSearchUrl(url) });
      }));
      out.querySelectorAll('[data-del-q]').forEach(b => b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const v = b.dataset.delQ;
        H.S.searches = (H.S.searches || []).filter(function (x) { return x !== v; });
        H.save();
        renderUserHist();
        if (H.toast) H.toast('已删除这条搜索记录');
      }));
    }
    function renderUserHist() {
      const list = H.S.searches;
      const filtered = RK.filter(list, {
        state: browserState,
        ts: function () { return Date.now(); },
        fields: function (s) { return [s, '搜索记录']; }
      }).list;
      const box = out.querySelector('#b-hist-list');
      if (box) {
        box.innerHTML = userHistRows(filtered, RK.parseQuery(browserState.query));
        bindUserHistRows();
      }
      const cnt = out.querySelector('.pg-browser [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(filtered.length, list.length, RK.stateHasFilter(browserState));
      const gt = out.querySelector('#b-search-gt');
      if (gt) gt.innerHTML = '<span>01</span>搜索记录' + (list.length ? ' · ' + list.length : '');
    }
    function bindSaveButton(btn, page) {
      if (!btn) return;
      const sync = function () {
        const on = isWebSaved(page && page.url);
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.title = on ? '已加入稍后再看' : '加入稍后再看';
        btn.setAttribute('aria-label', btn.title);
      };
      sync();
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const on = toggleWebSaved(page);
        sync();
        if (H.toast) H.toast(on ? '已加入稍后再看' : '已移出稍后再看');
      });
    }
    function webItemFind(url) {
      const all = webHistoryList().concat(webSavedList());
      for (let i = 0; i < all.length; i++) if (all[i].url === url) return all[i];
      return null;
    }
    function webRowItemHtml(e, saved) {
      const key = String(e.url || '');
      const pic = String(e.pic || '').replace(/^http:/i, 'https:');
      const when = e.at ? (watchDayText(e.at) + ' ' + watchHms(e.at).slice(0, 5)) : '';
      const meta = [e.by || '', hostOf(key), saved ? '' : when].filter(Boolean).join(' · ');
      return '<div class="web-hist-row' + (saved ? ' saved' : '') + '">' +
        '<button class="web-hist-main" type="button" data-web-open="' + esc(key) + '">' +
          (pic ? '<span class="web-hist-thumb"><img src="' + esc(pic) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>' : '') +
          '<span class="web-hist-info"><b>' + esc(e.title || hostOf(key)) + '</b>' +
            '<em>' + esc(meta) + '</em></span>' +
        '</button>' +
        '<button class="watch-hist-share" type="button" data-web-share="' + esc(key) + '" aria-label="发给联系人" title="发给联系人">' + icon('share') + '</button>' +
        '<button class="watch-hist-share' + (saved ? ' on' : '') + '" type="button" data-web-save="' + esc(key) + '" aria-label="' + (saved ? '移出稍后再看' : '加入稍后再看') + '" title="' + (saved ? '移出稍后再看' : '稍后再看') + '">' + icon('star') + '</button>' +
        '<button class="watch-hist-x" type="button" data-web-del="' + esc(key) + '" data-web-saved="' + (saved ? '1' : '') + '" aria-label="删除" title="删除">×</button>' +
      '</div>';
    }
    function bindWebRows(box) {
      if (!box) return;
      box.querySelectorAll('[data-web-open]').forEach(function (b) {
        b.addEventListener('click', function () {
          const url = b.getAttribute('data-web-open') || '';
          const item = webItemFind(url);
          const title = item && item.title ? item.title : (hostOf(url) || '网页');
          if (item && item.kind === 'B站视频') {
            const bid = biliId(url);
            if (bid) { openBili(bid); return; }
          }
          page({
            q: title, title: title, url: url, search: false,
            kind: (item && item.kind === 'B站视频') ? 'bili' : '',
            pic: (item && item.pic) || '', by: (item && item.by) || '', desc: (item && item.desc) || ''
          });
        });
      });
      box.querySelectorAll('[data-web-share]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const url = b.getAttribute('data-web-share') || '';
          const item = webItemFind(url);
          if (!item) return;
          shareSheet({
            q: item.title, title: item.title, url: item.url, search: false,
            kind: item.kind === 'B站视频' ? 'bili' : '',
            pic: item.pic || '', by: item.by || '', desc: item.desc || ''
          });
        });
      });
      box.querySelectorAll('[data-web-save]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const url = b.getAttribute('data-web-save') || '';
          const item = webItemFind(url);
          if (!item) return;
          const on = toggleWebSaved(item);
          renderWebSections();
          if (H.toast) H.toast(on ? '已加入稍后再看' : '已移出稍后再看');
        });
      });
      box.querySelectorAll('[data-web-del]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const url = b.getAttribute('data-web-del') || '';
          const fromSaved = b.getAttribute('data-web-saved') === '1';
          if (fromSaved) {
            saveWatchUi({ webSaved: webSavedList().filter(function (x) { return x.url !== url; }) });
          } else {
            saveWatchUi({ webHist: webHistoryList().filter(function (x) { return x.url !== url; }) });
          }
          renderWebSections();
          if (H.toast) H.toast(fromSaved ? '已移出稍后再看' : '已删除这条浏览记录');
        });
      });
      box.querySelectorAll('[data-web-clear]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const which = b.getAttribute('data-web-clear') || '';
          const run = function () {
            if (which === 'saved') saveWatchUi({ webSaved: [] });
            else saveWatchUi({ webHist: [] });
            renderWebSections();
            if (H.toast) H.toast(which === 'saved' ? '已清空稍后再看' : '已清空最近浏览');
          };
          if (H.confirm) {
            H.confirm(which === 'saved' ? '清空稍后再看' : '清空最近浏览',
              which === 'saved' ? '会清空全部稍后再看网页，不影响聊天记录。继续？' : '会清空全部最近浏览网页，不影响搜索记录。继续？',
              '清空').then(function (ok) { if (ok) run(); });
          } else run();
        });
      });
    }
    function renderWebSections() {
      const box = out.querySelector('#b-web-sections');
      if (!box) return;
      if (POV) { box.innerHTML = ''; return; }
      const hist = webHistoryList();
      const saved = webSavedList();
      let html = '';
      if (saved.length) {
        html += '<div class="rp-group web-saved-group">' +
          '<h4 class="rp-gt"><span>书签</span>稍后再看' + ' · ' + saved.length +
            '<button type="button" class="web-clear" data-web-clear="saved">清空</button></h4>' +
          '<div class="web-hist-list">' + saved.map(function (e) { return webRowItemHtml(e, true); }).join('') + '</div>' +
        '</div>';
      }
      if (hist.length) {
        html += '<div class="rp-group web-recent-group">' +
          '<h4 class="rp-gt"><span>最近</span>最近浏览' + ' · ' + hist.length +
            '<button type="button" class="web-clear" data-web-clear="hist">清空</button></h4>' +
          '<div class="web-hist-list">' + hist.map(function (e) { return webRowItemHtml(e, false); }).join('') + '</div>' +
        '</div>';
      }
      box.innerHTML = html;
      bindWebRows(box);
    }
    function renderHistoryRoot() {
      watchStop();
      showHero(true);
      if (POV && H.povBrowserList) { renderPovHistory(); return; }
      const list = H.S.searches;
      const filtered = RK.filter(list, {
        state: browserState,
        ts: function () { return Date.now(); },
        fields: function (s) { return [s, '搜索记录']; }
      }).list;
      const wui = POV ? null : readWatchUi();
      let watchHist = (wui && Array.isArray(wui.history)) ? wui.history.slice() : [];
      if (!watchHist.length && wui && (wui.bvid || wui.aid)) {
        watchHist = [{
          key: wui.key || (wui.bvid || ('av' + wui.aid)),
          bvid: wui.bvid || '',
          aid: wui.aid || '',
          title: wui.title || 'B 站视频',
          pic: wui.pic || '',
          page: wui.page || 1,
          at: wui.at || wui.startAt || Date.now()
        }];
      }
      watchHist = watchHist.filter(function (x) { return x && (x.bvid || x.aid); }).slice(0, 8);
      const histRows = watchHist.map(function (e) {
        const key = e.key || e.bvid || ('av' + e.aid);
        const when = (e.at ? (watchDayText(e.at) + ' ' + watchHms(e.at).slice(0, 5)) : '');
        const pg = Number(e.page) > 1 ? (' · P' + Number(e.page)) : '';
        const pic = String(e.pic || '').replace(/^http:/i, 'https:');
        return '<div class="watch-hist-row">' +
          '<button class="watch-hist-main" type="button" data-wh-open="' + esc(key) + '">' +
            '<span class="wh-thumb">' + (pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : icon('play')) + '</span>' +
            '<span class="wh-info"><b>' + esc(String(e.title || 'B 站视频')) + '</b>' +
              '<em>' + esc([when, pg.replace(/^ · /, '')].filter(Boolean).join(' · ')) + '</em></span>' +
            '<span class="wh-go">继续 →</span>' +
          '</button>' +
          '<button class="watch-hist-share" type="button" data-wh-share="' + esc(key) + '" aria-label="发给联系人" title="发给联系人">' + icon('share') + '</button>' +
          '<button class="watch-hist-x" type="button" data-wh-del="' + esc(key) + '" aria-label="移除这条观看记录" title="移除">×</button>' +
        '</div>';
      }).join('');
      const watchHistHtml = watchHist.length
        ? '<div class="watch-hist" id="b-watch-hist">' +
            '<div class="watch-hist-head"><b>最近一起看</b><span>' + watchHist.length + ' 个</span>' +
              '<button type="button" class="watch-hist-clear" id="b-watch-hist-clear">清空</button></div>' +
            '<div class="watch-hist-list">' + histRows + '</div>' +
          '</div>'
        : '';
      const biliChipsHtml = POV ? '' :
        '<div class="bili-chips" aria-label="哔哩哔哩快捷入口">' +
          '<button type="button" class="bili-chip" data-bili-url="https://m.bilibili.com/">B 站首页</button>' +
          '<button type="button" class="bili-chip" data-bili-url="https://m.bilibili.com/ranking">B 站排行</button>' +
          '<button type="button" class="bili-chip" data-bili-search="1">搜 B 站</button>' +
        '</div>';
      out.innerHTML =
        biliChipsHtml +
        watchHistHtml +
        '<div id="b-web-sections"></div>' +
        '<div class="rp-group">' +
          '<h4 class="rp-gt" id="b-search-gt"><span>01</span>搜索记录' + (list.length ? ' · ' + list.length : '') + '</h4>' +
          RK.barHtml({
            id: 'b-hist-q',
            state: browserState,
            total: list.length,
            shown: filtered.length,
            placeholder: '筛选搜索记录… 多词/“短语”/-排除',
            dateRange: false
          }) +
          '<div id="b-hist-list">' + userHistRows(filtered, RK.parseQuery(browserState.query)) + '</div>' +
        '</div>' +
        '<p class="rp-hint lib-tiny">搜索会真的联网，结果直接开在站内 · 记录只保存在这台设备上。</p>';
      const whOpen = function (key) {
        const cur = readWatchUi();
        const arr = Array.isArray(cur.history) ? cur.history : [];
        let hit = null;
        for (let i = 0; i < arr.length; i++) {
          const e = arr[i];
          if (e && (e.key || e.bvid || ('av' + e.aid)) === key) { hit = e; break; }
        }
        if (!hit && cur && (cur.bvid || cur.aid) &&
            (cur.key || cur.bvid || ('av' + cur.aid)) === key) {
          hit = { bvid: cur.bvid, aid: cur.aid, page: cur.page };
        }
        if (!hit) return;
        if (hit.bvid) watch(null, { bvid: hit.bvid, page: Number(hit.page) || 1 });
        else if (hit.aid) watch(null, { aid: hit.aid, page: Number(hit.page) || 1 });
      };
      const whDel = function (key) {
        const cur = readWatchUi();
        const arr = (Array.isArray(cur.history) ? cur.history : []).filter(function (e) {
          return e && (e.key || e.bvid || ('av' + e.aid)) !== key;
        });
        const topHit = (cur.key || cur.bvid || ('av' + cur.aid)) === key;
        const patch = { history: arr };
        if (topHit) {
          patch.key = ''; patch.bvid = ''; patch.aid = ''; patch.title = ''; patch.pic = ''; patch.at = 0; patch.startAt = 0;
        }
        saveWatchUi(patch);
        renderHistoryRoot();
      };
      out.querySelectorAll('[data-wh-open]').forEach(function (b) {
        b.addEventListener('click', function () { whOpen(b.dataset.whOpen || ''); });
      });
      out.querySelectorAll('[data-wh-del]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          whDel(b.dataset.whDel || '');
          if (H.toast) H.toast('已移除这条观看记录');
        });
      });
      out.querySelectorAll('[data-wh-share]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const key = b.dataset.whShare || '';
          let hit = null;
          for (let i = 0; i < watchHist.length; i++) {
            const x = watchHist[i];
            if ((x.key || x.bvid || ('av' + x.aid)) === key) { hit = x; break; }
          }
          if (!hit) return;
          const u = hit.bvid ? (BILI_VIDEO + hit.bvid) : (BILI_VIDEO + 'av' + hit.aid);
          shareSheet({ q: hit.title || 'B 站视频', title: hit.title || 'B 站视频', url: u, search: false, kind: 'bili', pic: hit.pic || '' });
        });
      });
      const whClear = $('#b-watch-hist-clear', out);
      if (whClear) whClear.addEventListener('click', function () {
        const run = function () {
          saveWatchUi({ history: [], key: '', bvid: '', aid: '', title: '', pic: '', at: 0, startAt: 0 });
          renderHistoryRoot();
          if (H.toast) H.toast('已清空观看记录');
        };
        if (H.confirm) H.confirm('清空观看记录', '只清空「最近一起看」列表和续看入口，不影响聊天记录与搜索记录。继续？', '清空').then(function (ok) { if (ok) run(); });
        else run();
      });
      out.querySelectorAll('[data-bili-url]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (POV) return;
          const u = b.dataset.biliUrl || '';
          if (!u) return;
          if (!isMobileBrowser()) { biliMobileUaHelp(u); return; }
          page({ q: '哔哩哔哩', url: u, search: false, note: 'B 站手机网页版直接在站内打开；登录 / 播放权限由 B 站页面决定' });
        });
      });
      const biliSearchChip = out.querySelector('[data-bili-search]');
      if (biliSearchChip) biliSearchChip.addEventListener('click', function () {
        if (POV) return;
        const kw = q.value.replace(/\s+/g, ' ').trim();
        if (!kw) { q.focus(); if (H.toast) H.toast('输入关键词后点「搜 B 站」'); return; }
        biliSearch(kw);
      });
      renderWebSections();
      bindUserHistRows();
      if (RK.bind) RK.bind(out, { state: browserState, onChange: renderUserHist });
    }

    function povSharePage(rec) {
      const q = String((rec && rec.q) || '').trim();
      return {
        q: q,
        title: q || '搜索记录',
        url: targetOf(q || '搜索记录'),
        search: true,
        kind: 'pov'
      };
    }
    function povHistRows(list, parsed) {
      if (!list.length) {
        return '<div class="id-empty">' + (RK.stateHasFilter(browserState) ? '没有匹配的搜索记录。' : '还没有搜索记录。搜点什么，或者直接输入网址。') + '</div>';
      }
      const groups = RK.groups(list, { ts: function (s) { return s.at; }, state: browserState });
      return RK.groupsHtml(groups, {
        state: browserState,
        dayItemsClass: 'hist-list',
        renderItem: function (s) {
          const hi = parsed ? RK.highlight(s.q || '', parsed) : esc(s.q);
          return '<div class="rp-card hist-row">' +
            '<button class="hist-main" type="button" data-povrec="' + esc(s.id) + '">' + icon('clock') + '<span>' + hi + '</span></button>' +
            '<button class="hist-share" type="button" data-pov-share="' + esc(s.id) + '" aria-label="分享这条记录" title="分享这条记录">' + icon('share') + '</button>' +
            '<button class="hist-del" type="button" data-pov-del="' + esc(s.id) + '" aria-label="删除这条搜索记录" title="删除">×</button>' +
          '</div>';
        }
      });
    }
    function bindPovHistRows() {
      out.querySelectorAll('[data-povrec]').forEach(function (b) {
        b.addEventListener('click', function () {
          const rec = H.povBrowserList().filter(function (x) { return x.id === b.dataset.povrec; })[0];
          if (rec) openPovRecord(rec);
        });
      });
      out.querySelectorAll('[data-pov-share]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const rec = H.povBrowserList().filter(function (x) { return x.id === b.dataset.povShare; })[0];
          if (rec) shareSheet(povSharePage(rec));
        });
      });
      out.querySelectorAll('[data-pov-del]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          const rec = H.povBrowserList().filter(function (x) { return x.id === b.dataset.povDel; })[0];
          if (!rec || typeof H.povSearchRemove !== 'function') return;
          H.povSearchRemove(rec.q);
          renderHistoryRoot();
          if (H.toast) H.toast('已删除这条搜索记录');
        });
      });
    }
    function renderPovHist() {
      const list = H.povBrowserList();
      const filtered = RK.filter(list, {
        state: browserState,
        ts: function (s) { return s.at; },
        fields: function (s) { return [s.q || '', s.cat || '', s.note || '', s.at || '']; }
      }).list;
      const box = out.querySelector('#b-hist-list');
      if (box) {
        box.innerHTML = povHistRows(filtered, RK.parseQuery(browserState.query));
        bindPovHistRows();
      }
      const cnt = out.querySelector('.pg-browser [data-rk-count]');
      if (cnt) cnt.textContent = RK.countText(filtered.length, list.length, RK.stateHasFilter(browserState));
    }
    function renderPovHistory() {
      const list = H.povBrowserList();
      const filtered = RK.filter(list, {
        state: browserState,
        ts: function (s) { return s.at; },
        fields: function (s) { return [s.q || '', s.cat || '', s.note || '', s.at || '']; }
      }).list;
      out.innerHTML =
        '<div class="rp-group">' +
          '<h4 class="rp-gt"><span>01</span>搜索记录' + (list.length ? ' · ' + list.length : '') + '</h4>' +
          RK.barHtml({
            id: 'b-hist-q',
            state: browserState,
            total: list.length,
            shown: filtered.length,
            placeholder: '搜搜索词、分类或日期… 多词/“短语”/-排除'
          }) +
          '<div id="b-hist-list">' + povHistRows(filtered, RK.parseQuery(browserState.query)) + '</div>' +
        '</div>' +
        '<p class="rp-hint lib-tiny">这是联系人手机浏览器里留下的搜索记录 · 只看本机，不联网。</p>';
      bindPovHistRows();
      if (RK.bind) RK.bind(out, { state: browserState, onChange: renderPovHist });
    }

    function povResults(qText) {
      const M = window.Y && window.Y.materials;
      const rows = (M && M.DEF && M.DEF.results) || [];
      if (!rows.length) return [];
      const U = window.Y && window.Y.util;
      const start = (U && U.hash ? U.hash(qText) : 0) % rows.length;
      return [rows[start], rows[(start + 2) % rows.length], rows[(start + 4) % rows.length]].filter(Boolean);
    }

    function renderPovRecord(rec) {
      watchStop();
      showHero(false);
      const U = window.Y && window.Y.util;
      const when = U && U.dateLabel ? U.dateLabel(rec.at, true) : (U && U.hm ? U.hm(rec.at) : '');
      const picked = povResults(rec.q || '');
      out.innerHTML =
        '<div class="web-top">' +
          '<button class="web-back" id="b-back" type="button">' + icon('back') + '<span>' + esc(backLabel()) + '</span></button>' +
          '<span class="web-host">' + esc(rec.cat || '网页') + '</span>' +
          '<div class="web-tools">' +
            '<button class="web-share" id="b-share" type="button">' + icon('share') + '<span>分享</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="web-stage">' +
          '<div class="web-screen b-local"><div class="b-local-scroll">' +
            '<div class="b-local-head"><span>' + esc((rec.cat || '网页') + ' · ' + when) + '</span>' +
              '<b>' + esc(rec.q || '') + '</b>' +
              (rec.note ? '<small>' + esc(rec.note) + '</small>' : '') + '</div>' +
            picked.map(function (r) {
              return '<div class="b-local-res"><h4>' + esc(r.title || '') + '</h4><p>' + esc(r.text || '') + '</p><span>' + esc(rec.q || '') + ' · 搜索记录</span></div>';
            }).join('') +
          '</div></div>' +
          '<p class="web-note">这是联系人当时看到的页面摘要，留在手机浏览器记录里 · 不联网</p>' +
        '</div>';
      const back = $('#b-back', out);
      if (back) back.addEventListener('click', goBack);
      const sh = $('#b-share', out);
      if (sh) sh.addEventListener('click', function () { shareSheet(povSharePage(rec)); });
    }

    function search(text) {
      const v = (text != null ? text : q.value).trim();
      if (!v) { q.focus(); return; }
      if (POV && H.povBrowserAdd) {
        const rec = H.povBrowserAdd(v);
        q.value = '';
        if (rec) openPovRecord(rec);
        return;
      }
      H.S.searches = [v].concat(H.S.searches.filter(x => x !== v)).slice(0, 20);
      H.save();
      /* B 站：链接 / BV 号直接看官方播放器；「b站 关键词」走 B 站搜索页 */
      const bili = biliId(v);
      if (bili) return openBili(bili);
      const kw = v.match(/^(?:b站|bilibili|哔哩哔哩)[\s:：]*(.+)$/i);
      if (kw) return biliSearch(kw[1].trim());
      const url = targetOf(v);
      page({ q: v, url: url, search: isSearchUrl(url) });
    }

    function biliSearch(keyword) {
      if (!keyword) { q.focus(); return; }
      const u = BILI_SEARCH + encodeURIComponent(keyword);
      if (!isMobileBrowser()) { biliMobileUaHelp(u); return; }
      page({
        q: keyword,
        url: u,
        search: true,
        note: 'B 站手机网页版直接在站内打开；登录 / 播放权限由 B 站页面决定'
      });
    }

    function renderBiliPage(idObj) {
      const req = ++biliReq;
      showHero(false);
      out.innerHTML =
        '<div class="web-top">' +
          '<button class="web-back" id="b-back" type="button">' + icon('back') + '<span>' + esc(backLabel()) + '</span></button>' +
          '<span class="web-host">bilibili.com</span><span></span>' +
        '</div>' +
        '<div class="bili"><p class="bili-wait">正在读取视频信息…</p></div>';
      $('#b-back', out).addEventListener('click', goBack);
      biliFetchCached(idObj, function (info) {
        /* 用户已经离开这个等待页 / 开了另一个视频：迟到的回调不能盖回当前页面 */
        if (req !== biliReq || !out.isConnected || !out.querySelector('.bili-wait')) return;
        paintBili(info, idObj);
      });
    }

    function paintBili(info, idObj) {
      watchStop();
      showHero(false);
      const bvid = (info && info.bvid) || idObj.bvid || '';
      const title = (info && info.title) || 'B 站视频';
      const url = bvid ? (BILI_VIDEO + bvid) : (BILI_VIDEO + 'av' + idObj.aid);
      const openUrl = bvid ? (BILI_OPEN + bvid) : (BILI_OPEN + 'av' + idObj.aid);
      const cover = info && info.pic ? String(info.pic).replace(/^http:/i, 'https:') : '';
      const owner = info && info.owner ? info.owner.name : '';
      const desc = info && info.desc ? String(info.desc).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      const stat = (info && info.stat) || {};
      current = { q: title, title: title, url: url, search: false, kind: 'bili', pic: cover, by: owner, desc: desc };
      recordWebVisit(current);

      const meta = [owner,
        stat.view != null ? fmtNum(stat.view) + ' 播放' : '',
        stat.danmaku != null ? fmtNum(stat.danmaku) + ' 弹幕' : ''
      ].filter(Boolean).join(' · ');
      let biliQn = 127;
      const biliSrc = biliPlayerSrc({ bvid: bvid, aid: idObj.aid, page: 1 }, biliQn, { autoplay: false });

      out.innerHTML =
        '<div class="web-top">' +
          '<button class="web-back" id="b-back" type="button">' + icon('back') + '<span>' + esc(backLabel()) + '</span></button>' +
          '<span class="web-host" title="' + esc(url) + '">bilibili.com</span>' +
          '<div class="web-tools">' +
            '<button class="web-icon web-save" id="b-save" type="button" aria-label="加入稍后再看" title="加入稍后再看">' + icon('star') + '</button>' +
            '<a class="web-icon" href="' + esc(openUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="在 B 站打开" title="新标签">' + icon('open') + '</a>' +
            '<button class="web-share" id="b-share" type="button">' + icon('share') + '<span>发给 TA</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="bili">' +
          (cover ? '<figure class="bili-cover"><img src="' + esc(cover) + '" alt="" referrerpolicy="no-referrer" onerror="this.closest(\'figure\').style.display=\'none\'"><span>' + esc(durText(info && info.duration)) + '</span></figure>' : '') +
          '<h1 class="bili-title">' + esc(title) + '</h1>' +
          (meta ? '<div class="bili-meta">' + esc(meta) + '</div>' : '') +
          ((bvid || idObj.aid)
            ? '<div class="bili-player"><iframe id="bili-frame" src="' + esc(biliSrc) +
              '" title="' + esc(title) + '" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe></div>'
            : '<p class="bili-wait">没取到视频信息，<a href="' + esc(openUrl) + '" target="_blank" rel="noopener noreferrer">在 B 站打开</a></p>') +
          '<div class="bili-actions">' +
            '<button id="bili-qn" type="button">画质·最高</button>' +
            '<button id="bili-watch" type="button">' + icon('play') + '<span>一起看</span></button>' +
            '<button id="bili-share" type="button">' + icon('share') + '<span>发给 TA</span></button>' +
            '<a href="' + esc(openUrl) + '" target="_blank" rel="noopener noreferrer">在 B 站打开</a>' +
          '</div>' +
          '<p class="bili-note">官方播放器嵌入 · 默认请求最高画质（实际档位由 B 站按视频/登录决定）· 内容版权归 UP 主与 B 站</p>' +
        '</div>';

      $('#b-back', out).addEventListener('click', goBack);
      bindSaveButton($('#b-save', out), current);
      $('#b-share', out).addEventListener('click', () => shareSheet(current));
      $('#bili-share', out).addEventListener('click', () => shareSheet(current));
      $('#bili-watch', out).addEventListener('click', () => watch(info, idObj));
      const biliQnBtn = $('#bili-qn', out);
      if (biliQnBtn) biliQnBtn.addEventListener('click', function () {
        const idx = WATCH_QUALITY.indexOf(biliQn);
        biliQn = WATCH_QUALITY[(idx + 1) % WATCH_QUALITY.length];
        biliQnBtn.textContent = '画质·' + (WATCH_QUALITY_LABEL[biliQn] || '最高');
        const f = $('#bili-frame', out);
        if (f) f.src = biliPlayerSrc({ bvid: bvid, aid: idObj.aid, page: 1 }, biliQn, { autoplay: true });
        if (H.toast) H.toast('已切到画质·' + (WATCH_QUALITY_LABEL[biliQn] || '最高') + '（实际档位由 B 站决定）');
      });
    }

    /* ---- 一起看：站内播放 + 联系人弹幕 + 聊天 ---- */
    function renderWatch(info, idObj) {
      watchStop();
      showHero(false);
      const bvid = (info && info.bvid) || idObj.bvid || '';
      const aid = !bvid ? (idObj.aid || '') : '';
      const videoKey = bvid || ('av' + aid);
      const savedUi = readWatchUi();
      const histList = Array.isArray(savedUi.history) ? savedUi.history : [];
      let histEntry = null;
      for (let hi = 0; hi < histList.length; hi++) {
        if (histList[hi] && histList[hi].key === videoKey) { histEntry = histList[hi]; break; }
      }
      let cachedInfo = null;
      if (!info) {
        const ck = biliKeyOf(idObj);
        const cc = ck ? biliInfoCache[ck] : null;
        if (cc && Date.now() - cc.at < 6 * 3600 * 1000) cachedInfo = cc.data;
      }
      let watchInfo = info || cachedInfo || null;
      const histStartAt = Number((histEntry && histEntry.startAt) || ((savedUi.key === videoKey ? savedUi.startAt : 0))) || 0;
      const savedSame = !!(histStartAt && Date.now() - histStartAt < 6 * 3600 * 1000);
      let sessionStart = savedSame ? histStartAt : Date.now();
      let watchPage = Math.max(1, Number(idObj && idObj.page) || Number(histEntry && histEntry.page) || 1);
      let title = (watchInfo && watchInfo.title) || (histEntry && histEntry.title) ||
        ((savedUi.key === videoKey && savedUi.title) || '') || 'B 站视频';
      const url = bvid ? (BILI_VIDEO + bvid) : (BILI_VIDEO + 'av' + aid);
      const openUrl = bvid ? (BILI_OPEN + bvid) : (BILI_OPEN + 'av' + aid);
      const who = contactName();
      let coverPic = String((watchInfo && watchInfo.pic) || (histEntry && histEntry.pic) ||
        (savedUi.key === videoKey ? savedUi.pic : '') || '').replace(/^http:/i, 'https:');
      let duration = (watchInfo && Number(watchInfo.duration)) || (histEntry && Number(histEntry.dur)) || 0;
      let watchPages = (watchInfo && Array.isArray(watchInfo.pages) && watchInfo.pages.length)
        ? watchInfo.pages.slice()
        : (histEntry && Array.isArray(histEntry.pages) ? histEntry.pages.slice() : []);
      const DM_DEFAULT = { speed: 1, fs: 11, opacity: 0.9, density: 6, area: 70 };
      function clampNum(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
      function normDmCfg(v) {
        v = v && typeof v === 'object' ? v : {};
        return {
          speed: clampNum(Number(v.speed) || 1, 0.4, 2.5),
          fs: clampNum(Number(v.fs) || 11, 9, 20),
          opacity: clampNum(v.opacity == null ? 0.9 : Number(v.opacity), 0.25, 1),
          density: clampNum(Number(v.density) || 6, 1, 12),
          area: clampNum(Number(v.area) || 70, 20, 100)
        };
      }
      /* 旧版嵌入播放器忽略 quality 参数，旧档里存的 qn 没有实际意义：首次升级统一回到最高 */
      let watchQn = 127;
      if (savedUi && savedUi.qnV2) {
        if (WATCH_QUALITY.indexOf(Number(histEntry && histEntry.qn)) >= 0) watchQn = Number(histEntry.qn);
        else if (WATCH_QUALITY.indexOf(Number(savedUi.qn)) >= 0) watchQn = Number(savedUi.qn);
      }
      let scope = (histEntry && histEntry.scope) ? (histEntry.scope === 'all' ? 'all' : 'session')
        : ((savedUi && savedUi.scope === 'all') ? 'all' : 'session');
      let dmOn = (histEntry && histEntry.dm != null) ? histEntry.dm !== false : (!savedUi || savedUi.dm !== false);
      let msgDmOn = (histEntry && histEntry.msgDm != null) ? histEntry.msgDm !== false : (!savedUi || savedUi.msgDm !== false);
      let dmCfg = normDmCfg(savedUi && savedUi.dmCfg);
      let dataSaver = !!(savedUi && savedUi.dataSaver);
      let dmOnly = !!(savedUi && savedUi.dmOnly);
      let landBarOpen = !(savedUi && savedUi.landBar === false);
      let sendChannel = (savedUi && (savedUi.sendChannel === 'sms' || savedUi.sendChannel === 'dm')) ? savedUi.sendChannel : 'chat';
      let watchEpoch = 0;
      const watchOwner = (watchInfo && watchInfo.owner && watchInfo.owner.name) || '';
      const watchDesc = (watchInfo && watchInfo.desc) ? String(watchInfo.desc).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      current = { q: title, title: title, url: url, search: false, kind: 'bili', pic: coverPic, by: watchOwner, desc: watchDesc };
      recordWebVisit(current);
      function effectiveWatchQn() {
        let qn = watchQn;
        if (dataSaver && qn > 64) {
          let cellular = false;
          try {
            const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if (c) {
              const t = String(c.type || '');
              if (/cellular/i.test(t)) cellular = true;
              else if (/wifi|ethernet/i.test(t)) cellular = false;
              else if (c.saveData || /^(slow-2g|2g|3g)$/.test(String(c.effectiveType || ''))) cellular = true;
            }
          } catch (e) {}
          if (cellular) qn = 64;
        }
        return qn;
      }
      function saveUi() {
        const cur = readWatchUi();
        const hist = Array.isArray(cur.history) ? cur.history.slice() : [];
        const entry = {
          key: videoKey,
          bvid: bvid,
          aid: bvid ? '' : String(aid || ''),
          title: title,
          dur: duration || 0,
          pic: coverPic || '',
          page: watchPage,
          pages: watchPages.length ? watchPages.slice(0, 80).map(function (p) {
            return { page: Number(p.page) || 1, part: String(p.part || '') };
          }) : [],
          at: Date.now(),
          startAt: sessionStart,
          scope: scope,
          dm: dmOn,
          msgDm: msgDmOn,
          qn: watchQn
        };
        const idx = hist.findIndex(function (x) { return x && x.key === videoKey; });
        if (idx >= 0) hist.splice(idx, 1);
        hist.unshift(entry);
        saveWatchUi({
          key: videoKey,
          bvid: bvid,
          aid: bvid ? '' : String(aid || ''),
          title: title,
          pic: coverPic || '',
          page: watchPage,
          startAt: sessionStart,
          scope: scope,
          dm: dmOn,
          msgDm: msgDmOn,
          qn: watchQn,
          qnV2: true,
          dur: duration || 0,
          dmCfg: dmCfg,
          dataSaver: dataSaver,
          dmOnly: dmOnly,
          sendChannel: sendChannel,
          landBar: landBarOpen,
          history: hist.slice(0, 15),
          at: Date.now()
        });
      }
      saveUi();
      function buildWatchSrc() {
        const qn = effectiveWatchQn();
        return biliPlayerSrc({ bvid: bvid, aid: aid, page: watchPage }, qn, { autoplay: watchCanAutoplay() });
      }
      let src = buildWatchSrc();

      out.innerHTML =
        '<div class="web-top watch-top">' +
          '<button class="web-back" id="b-back" type="button">' + icon('back') + '<span>' + esc(backLabel()) + '</span></button>' +
          '<span class="web-host" title="' + esc(url) + '">' + esc(title) + '</span>' +
          '<div class="web-tools">' +
            '<button class="web-icon web-save" id="b-save" type="button" aria-label="加入稍后再看" title="加入稍后再看">' + icon('star') + '</button>' +
            '<button class="web-icon" id="b-watch-search" type="button" aria-label="搜索 B 站视频" title="搜 B 站视频">' + icon('search') + '</button>' +
            '<button class="web-icon" id="b-share" type="button" aria-label="把这条发给 TA">' + icon('share') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="watch" id="watch">' +
          '<div class="watch-stage">' +
            ((bvid || aid)
              ? '<iframe id="watch-frame" src="' + esc(src) + '" title="' + esc(title) + '" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen loading="eager" referrerpolicy="no-referrer"></iframe>'
              : '<p class="watch-noplay">没拿到视频编号，点「在 B 站」打开或返回搜索记录重试。</p>') +
            '<div class="dm-layer" id="dm-layer"></div>' +
          '</div>' +
          '<div class="watch-btns">' +
            '<button class="dm-toggle on" id="dm-msg-toggle" type="button">消息弹</button>' +
            '<button class="dm-toggle on" id="dm-toggle" type="button">弹幕</button>' +
            '<button class="dm-toggle watch-chat-btn" id="watch-chat-btn" type="button">聊天</button>' +
            '<button class="dm-toggle watch-orient-btn" id="watch-orient" type="button">横屏</button>' +
            '<button class="dm-toggle" id="watch-pages" type="button" hidden>选集</button>' +
            '<button class="dm-toggle" id="watch-nextp" type="button" hidden>下一P</button>' +
            '<button class="dm-toggle" id="watch-qn" type="button">最高</button>' +
            '<button class="dm-toggle" id="watch-settings" type="button">设置</button>' +
            '<button class="dm-toggle" id="watch-reload" type="button">重播</button>' +
            '<button class="dm-toggle watch-fs-enter" id="watch-fs-port" type="button">竖屏全屏</button>' +
            '<button class="dm-toggle watch-fs-enter" id="watch-fs-land" type="button">横屏全屏</button>' +
            '<button class="dm-toggle watch-fs-exit" id="watch-fs" type="button">退出</button>' +
          '</div>' +
          '<div class="watch-rotate-tip">把手机横过来看</div>' +
          '<div class="watch-head">' +
            '<div><b>' + esc(title) + '</b><span>和 ' + esc(who) + ' 一起看 · 后台听声请用播放器小窗或在 B 站打开</span></div>' +
            '<a class="watch-open" href="' + esc(openUrl) + '" target="_blank" rel="noopener noreferrer">在 B 站</a>' +
          '</div>' +
          '<div class="watch-chat">' +
            '<div class="wc-head"><b class="wc-peer" id="wc-peer">' + esc(who) + '</b><span id="wc-sub">边看边聊 · 发的话也会进聊天记录</span>' +
              '<button class="wc-new wc-channel" id="wc-channel" type="button" title="切换发送渠道：聊天 / 短信 / 动态私信">发到聊天</button>' +
              '<button class="wc-new wc-dmonly" id="wc-dmonly" type="button" title="只发飘屏弹幕，不进聊天记录也不触发回复">仅弹幕</button>' +
              '<button class="wc-new" id="wc-new" type="button" title="开始新的一场一起看" aria-label="开始新的一场一起看">新一场</button>' +
              '<button class="wc-scope" id="wc-scope" type="button">本次</button></div>' +
            '<div class="wc-list" id="wc-list"></div>' +
            '<div class="wc-typing" id="wc-typing" hidden><span class="who">' + esc(who) + '</span><span class="wc-typing-dots" aria-label="正在输入"><i></i><i></i><i></i></span></div>' +
            '<div class="wc-multi-bar" id="wc-multi-bar" hidden>' +
              '<span class="wc-multi-count" id="wc-multi-count">已选 0 条</span>' +
              '<button type="button" data-wmultiact="all">全选</button>' +
              '<button type="button" data-wmultiact="fwd">转发</button>' +
              '<button type="button" data-wmultiact="fav">收藏</button>' +
              '<button type="button" class="danger" data-wmultiact="del">删除</button>' +
              '<button type="button" data-wmultiact="cancel">取消</button>' +
            '</div>' +
            '<div class="wc-quote-bar" id="wc-quote-bar" hidden><img class="wc-quote-pic" id="wc-quote-img" alt="" hidden><span class="wc-quote-txt"></span><button type="button" id="wc-quote-x" aria-label="取消引用">×</button></div>' +
            '<div class="wc-input">' +
              '<button class="wc-tool" id="wc-stk" type="button" aria-label="表情包" title="表情包">表情</button>' +
              '<button class="wc-tool" id="wc-poke" type="button" aria-label="拍一拍" title="拍一拍">拍</button>' +
              '<button class="wc-tool" id="wc-voice-rec" type="button" aria-label="录语音" title="点一下开始录音">语音</button>' +
              '<input id="wc-text" type="search" maxlength="60" placeholder="说点什么…" autocomplete="off">' +
              '<button id="wc-send" type="button">发送</button>' +
            '</div>' +
          '</div>' +
          '<div class="watch-land-bar" id="watch-land-bar" role="group" aria-label="一起看快捷聊天">' +
            '<button class="wl-btn" id="wl-chat" type="button" aria-label="打开聊天记录">聊天</button>' +
            '<button class="wl-btn" id="wl-stk" type="button" aria-label="表情包">表情</button>' +
            '<button class="wl-btn" id="wl-poke" type="button" aria-label="拍一拍">拍</button>' +
            '<button class="wl-btn" id="wl-voice" type="button" aria-label="录语音">语音</button>' +
            '<button class="wl-btn wl-quote" id="wl-quote" type="button" hidden aria-label="取消引用"></button>' +
            '<input class="wl-input" id="wl-text" type="search" maxlength="60" placeholder="和 ' + esc(who) + ' 说句话…" autocomplete="off" enterkeyhint="send">' +
            '<button class="wl-send" id="wl-send" type="button">发送</button>' +
            '<button class="wl-btn wl-collapse" id="wl-collapse" type="button" aria-label="收起快捷条" title="收起快捷条">▾</button>' +
          '</div>' +
          '<button class="watch-land-handle" id="watch-land-handle" type="button" aria-label="展开快捷聊天条">聊天</button>' +
          '<div class="wc-rec-preview" id="wc-rec-preview" hidden>' +
            '<span class="wc-rec-info" id="wc-rec-info">录音</span>' +
            '<button type="button" data-wrec="play">试听</button>' +
            '<button type="button" data-wrec="send">发送</button>' +
            '<button type="button" data-wrec="again">重录</button>' +
            '<button type="button" data-wrec="cancel">取消</button>' +
          '</div>' +
        '</div>';

      const listEl = $('#wc-list', out);
      const wcInput = $('#wc-text', out);
      const wlInput = $('#wl-text', out);
      const typingEl = $('#wc-typing', out);
      const scopeBtn = $('#wc-scope', out);
      const newBtn = $('#wc-new', out);
      const quoteBar = $('#wc-quote-bar', out);
      const multiBar = $('#wc-multi-bar', out);
      const wlQuoteBtn = $('#wl-quote', out);
      const voiceRecBtn = $('#wc-voice-rec', out);
      const wlVoiceBtn = $('#wl-voice', out);
      const peerNameEl = $('#wc-peer', out);
      const quoteImgEl = $('#wc-quote-img', out);
      const pagesBtn = $('#watch-pages', out);
      const nextPageBtn = $('#watch-nextp', out);
      const settingsBtn = $('#watch-settings', out);
      const chanBtn = $('#wc-channel', out);
      const wcSubEl = $('#wc-sub', out);
      const dmOnlyBtn = $('#wc-dmonly', out);
      const collapseBtn = $('#wl-collapse', out);
      const landHandleBtn = $('#watch-land-handle', out);
      const recPreview = $('#wc-rec-preview', out);
      const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      let wcLimit = 30;
      let lastMineText = '';
      let lastTaText = '';
      let replyQueue = [];
      let replyDraining = false;
      let watchAudio = null;
      let watchAudioBtn = null;
      let dmLaneAt = [0, 0, 0, 0, 0, 0, 0, 0];
      let pendingRec = null;
      let recPreviewAudio = null;
      let dmSettingsLayer = null;
      let openRecall = {};
      let pendingQuote = null;
      let watchBarrierHeld = false;
      let watchBarrierTimer = 0;
      let watchMenu = null;
      let watchMenuAt = 0;
      let multiOn = false;
      const multiSel = {};
      let lastRenderedMsgs = [];
      let watchStatusTimer = 0;
      let watchStatusRetry = 0;
      let watchLastStatusId = '';
      let recState = null;
      let silentRun = 0;
      let chatReloadTimer = 0;
      let stickerRefsCache = {};
      let stickerRefsAt = 0;
      const audioWarmed = {};
      const knownMsgIds = {};
      try {
        readChat().messages.forEach(function (m) { if (m && m.id) knownMsgIds[m.id] = 1; });
      } catch (e) {}

      function watchMsgSummary(m) {
        if (!m) return '';
        const k = m.kind || 'text';
        if (k === 'text' || k === 'emoji') return String(m.text || '');
        if (k === 'sticker') return m.text ? ('[表情] ' + m.text) : '[表情]';
        if (k === 'image' || k === 'pic' || k === 'gif') {
          return (m.text && m.text !== '表情包' && m.text !== '表情')
            ? String(m.text) : (m.sticker ? '[表情包]' : '[图片]');
        }
        if (k === 'card') return String((m.card && m.card.quote) || m.text || '[字卡]');
        if (k === 'voice') return '[语音 ' + Math.max(1, Math.round(Number(m.dur) || 4)) + '″]';
        if (k === 'poke') return watchPokeLine(m, contactName(), watchChatNames());
        if (k === 'quiet') return String(m.text || '');
        return String(m.text || '');
      }
      function paintQuoteBar() {
        const qtxt = pendingQuote ? String(pendingQuote.text || (pendingQuote.img ? '[图片]' : '')) : '';
        if (quoteBar) {
          const txt = quoteBar.querySelector('.wc-quote-txt');
          if (pendingQuote) {
            quoteBar.hidden = false;
            if (txt) txt.textContent = '引用：' + qtxt;
            if (quoteImgEl) {
              const iref = pendingQuote.img ? String(pendingQuote.img) : '';
              if (iref) {
                const fast = watchMediaSrc(iref);
                quoteImgEl.hidden = false;
                if (fast) quoteImgEl.src = fast;
                else {
                  quoteImgEl.removeAttribute('src');
                  quoteImgEl.dataset.wref = iref;
                }
              } else {
                quoteImgEl.hidden = true;
                quoteImgEl.removeAttribute('src');
                delete quoteImgEl.dataset.wref;
              }
            }
          } else {
            quoteBar.hidden = true;
            if (txt) txt.textContent = '';
            if (quoteImgEl) {
              quoteImgEl.hidden = true;
              quoteImgEl.removeAttribute('src');
              delete quoteImgEl.dataset.wref;
            }
          }
        }
        if (wlQuoteBtn) {
          if (pendingQuote) {
            wlQuoteBtn.hidden = false;
            wlQuoteBtn.textContent = '「' + (qtxt.length > 8 ? qtxt.slice(0, 8) + '…' : qtxt) + '」';
            wlQuoteBtn.title = '取消引用：' + qtxt;
          } else {
            wlQuoteBtn.hidden = true;
            wlQuoteBtn.textContent = '';
          }
        }
        if (quoteBar && pendingQuote) hydrateWatchImgs(quoteBar);
      }
      function clearPendingQuote() {
        pendingQuote = null;
        paintQuoteBar();
      }

      function showTyping(on) {
        if (wlInput) wlInput.placeholder = on ? (who + ' 正在输入…') : watchInputPh(true);
        if (!typingEl) return;
        typingEl.hidden = !on;
        if (on) {
          const w = typingEl.querySelector('.who');
          if (w) w.textContent = who;
        }
      }
      function stopWatchAudio() {
        if (watchAudio) {
          try { watchAudio.pause(); } catch (e) {}
          watchAudio = null;
        }
        if (watchAudioBtn) {
          watchAudioBtn.classList.remove('playing');
          const ic = watchAudioBtn.querySelector('.wc-voice-ic');
          if (ic) ic.textContent = '▶';
          watchAudioBtn = null;
        }
      }
      function audioSrcAsync(ref, cb) {
        if (!ref) { cb(''); return; }
        if (String(ref).indexOf('mref:') !== 0) { cb(String(ref)); return; }
        const m = window.Y && window.Y.store && window.Y.store.media;
        try { if (m && m.src) { const s = m.src(ref); if (s) { cb(s); return; } } } catch (e) {}
        if (m && m.getRaw) {
          let name = ref;
          try { name = m.nameFrom ? m.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
          m.getRaw(name).then(function (v) { cb(v || ''); }, function () { cb(''); });
          return;
        }
        cb('');
      }
      function playWatchAudio(btn, ref) {
        const same = !!(watchAudio && watchAudioBtn === btn);
        stopWatchAudio();
        if (same) return;
        audioSrcAsync(ref, function (srcUrl) {
          if (!srcUrl) {
            if (H.toast) H.toast('这条语音没有可播放的音频');
            return;
          }
          if (!document.querySelector('#watch')) return;
          const a = new Audio(srcUrl);
          watchAudio = a;
          watchAudioBtn = btn;
          btn.classList.add('playing');
          const ic = btn.querySelector('.wc-voice-ic');
          if (ic) ic.textContent = '■';
          a.onended = function () { if (watchAudio === a) stopWatchAudio(); };
          try {
            const p = a.play();
            if (p && p.catch) p.catch(function () {
              if (watchAudio === a) {
                stopWatchAudio();
                watchToast('请再点一次播放语音');
              }
            });
          } catch (e) { stopWatchAudio(); watchToast('请再点一次播放语音'); }
        });
      }

      /* ---------- 一起看录语音 ---------- */
      function paintRecBtn() {
        [voiceRecBtn, wlVoiceBtn].forEach(function (btn) {
          if (!btn) return;
          if (recState) {
            const sec = Math.max(0, Math.round((Date.now() - recState.start) / 1000));
            btn.classList.add('recording');
            btn.textContent = btn === wlVoiceBtn ? ('停 ' + sec + 's') : '停';
            btn.title = '录音中 ' + sec + 's · 点一下停止并发送（Esc 取消）';
            btn.setAttribute('aria-label', '停止录音并发送');
          } else {
            btn.classList.remove('recording');
            btn.textContent = '语音';
            btn.title = '点一下开始录音';
            btn.setAttribute('aria-label', '录语音');
          }
        });
      }
      function stopWatchRec(cancel) {
        if (!recState) return;
        const st = recState;
        if (st.timer) { clearInterval(st.timer); st.timer = 0; }
        if (cancel) {
          st.cancelled = true;
          st.stopping = true;
          recState = null;
          try { st.rec.stop(); } catch (e) {}
          try { st.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
          paintRecBtn();
          return;
        }
        if (st.stopping) return;
        st.stopping = true;
        try { st.rec.stop(); } catch (e) {
          recState = null;
          try { st.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (err) {}
          paintRecBtn();
        }
      }
      function stopPreviewAudio() {
        if (recPreviewAudio) {
          try { recPreviewAudio.pause(); } catch (e) {}
          recPreviewAudio = null;
        }
        if (recPreview && recPreview.querySelector('[data-wrec="play"]')) {
          recPreview.querySelector('[data-wrec="play"]').textContent = '试听';
        }
      }
      function paintPendingRec() {
        if (!recPreview) return;
        if (!pendingRec) {
          recPreview.hidden = true;
          stopPreviewAudio();
          return;
        }
        recPreview.hidden = false;
        const info = $('#wc-rec-info', out);
        if (info) info.textContent = '录音 0:' + String(Math.min(59, pendingRec.dur)).padStart(2, '0');
        paintRecBtn();
      }
      function cancelPendingRec() {
        pendingRec = null;
        paintPendingRec();
      }
      function playPendingRec() {
        if (!pendingRec) return;
        stopPreviewAudio();
        try {
          const a = new Audio(pendingRec.dataUrl);
          recPreviewAudio = a;
          const btn = recPreview && recPreview.querySelector('[data-wrec="play"]');
          if (btn) btn.textContent = '停止';
          a.onended = function () { if (recPreviewAudio === a) stopPreviewAudio(); };
          const pr = a.play();
          if (pr && pr.catch) pr.catch(function () { if (recPreviewAudio === a) stopPreviewAudio(); });
        } catch (e) { stopPreviewAudio(); }
      }
      function sendPendingRec() {
        if (!pendingRec) return;
        const p = pendingRec;
        pendingRec = null;
        paintPendingRec();
        storeWatchVoice(p.dataUrl, p.dur, p.epoch);
      }
      function againPendingRec() {
        pendingRec = null;
        paintPendingRec();
        startWatchRec();
      }
      function storeWatchVoice(dataUrl, dur, epoch) {
        const media = window.Y && window.Y.store && window.Y.store.media;
        const finish = function (ref) {
          if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
          lastMineText = '语音';
          const payload = { kind: 'voice', dur: dur, audio: ref, text: '语音' };
          if (sendChannel !== 'chat') { sendViaChannel(payload); return; }
          const m = pushMsg('me', payload);
          scheduleTaReply('语音', m && m.id);
          watchToast('语音已发送');
        };
        if (media && media.put) {
          try {
            Promise.resolve(media.ready).then(function () {
              return media.put('watch-voice-' + Date.now().toString(36) + '-' +
                Math.random().toString(36).slice(2, 6), dataUrl);
            }).then(function (ref) { finish(ref || dataUrl); }, function () { finish(dataUrl); });
            return;
          } catch (e) {}
        }
        finish(dataUrl);
      }
      function startWatchRec() {
        if (recState) { stopWatchRec(false); return; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
          watchToast('这个浏览器不支持录音');
          return;
        }
        const epoch = watchEpoch;
        let req;
        try { req = navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { watchToast('麦克风不可用'); return; }
        req.then(function (stream) {
          if (epoch !== watchEpoch || !document.querySelector('#watch')) {
            try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
            return;
          }
          let rec = null;
          const mimeTry = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
          try {
            let mime = '';
            for (let mi = 0; mi < mimeTry.length; mi++) {
              try {
                if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(mimeTry[mi])) {
                  mime = mimeTry[mi];
                  break;
                }
              } catch (err) {}
            }
            rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
          } catch (e) {
            try {
              try { rec = new MediaRecorder(stream); } catch (err2) { rec = null; }
            } catch (err3) { rec = null; }
            if (!rec) {
              try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (err) {}
              watchToast('录音没启动成功');
              return;
            }
          }
          recState = { rec: rec, stream: stream, chunks: [], start: Date.now(), epoch: epoch, cancelled: false, timer: 0 };
          rec.ondataavailable = function (e) {
            if (e.data && e.data.size && recState && recState.rec === rec) recState.chunks.push(e.data);
          };
          rec.onstop = function () {
            const st = recState && recState.rec === rec ? recState : null;
            if (st) {
              if (st.timer) clearInterval(st.timer);
              recState = null;
            }
            try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
            paintRecBtn();
            if (!st || st.cancelled || st.epoch !== watchEpoch) return;
            const dur = Math.max(1, Math.round((Date.now() - st.start) / 1000));
            if (!st.chunks.length) { watchToast('没录到声音'); return; }
            const blob = new Blob(st.chunks, { type: rec.mimeType || 'audio/webm' });
            const fr = new FileReader();
            fr.onload = function () {
              if (st.epoch !== watchEpoch || !document.querySelector('#watch')) return;
              pendingRec = { dataUrl: String(fr.result || ''), dur: dur, epoch: st.epoch };
              paintPendingRec();
              watchToast('录音完成，可试听 / 发送 / 重录');
            };
            fr.onerror = function () { watchToast('语音保存失败'); };
            fr.readAsDataURL(blob);
          };
          try { rec.start(); } catch (e) {
            recState = null;
            try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (err) {}
            paintRecBtn();
            watchToast('录音没启动成功');
            return;
          }
          recState.timer = setInterval(paintRecBtn, 500);
          paintRecBtn();
          watchToast('开始录音，再点一下发送');
          setTimeout(function () {
            if (recState && recState.rec === rec) stopWatchRec(false);
          }, 60000);
        }, function () { watchToast('麦克风权限被拒绝或不可用'); });
      }
      paintRecBtn();

      /* ---------- 信号阻挡 / 已读不回事件 ---------- */
      function watchBarrierUntil(b) {
        if (!b) return 0;
        const at = Number(b.at) || 0;
        const until = Number(b.until) || 0;
        return at ? Math.min(until, at + 10000) : until;
      }
      function watchBarrierActive() {
        const d = readChat();
        const b = d.meta && d.meta.block;
        return !!(b && watchBarrierUntil(b) > Date.now());
      }
      function markLastMineBlocked(mid) {
        const d = readChat();
        let hit = null;
        if (mid) {
          for (let i = 0; i < d.messages.length; i++) {
            const x = d.messages[i];
            if (x && x.id === mid) { hit = x; break; }
          }
        }
        if (!hit) {
          for (let i = d.messages.length - 1; i >= 0; i--) {
            const m = d.messages[i];
            if (m && m.from === 'me' && !m.viaPhone) { hit = m; break; }
          }
        }
        let changed = false;
        let done = false;
        if (hit && !hit.blocked) {
          hit.blocked = 1;
          changed = true;
          const b = d.meta && d.meta.block;
          if (b) {
            const left = Math.max(0, Number(b.left == null ? 1 : b.left) - 1);
            b.left = left;
            done = left <= 0;
          }
        }
        if (changed) {
          try { window.Y.store.saveChat(d); } catch (e) {}
          renderMsgs(true);
        }
        return done;
      }
      function scheduleWatchBarrier() {
        if (watchBarrierTimer) { clearTimeout(watchBarrierTimer); watchBarrierTimer = 0; }
        const d = readChat();
        const b = d.meta && d.meta.block;
        if (!b) return;
        if (b.left == null) b.left = 1;
        const until = watchBarrierUntil(b);
        if (Number(b.until) !== until) b.until = until;
        try { window.Y.store.saveChat(d); } catch (e) {}
        const wait = until - Date.now();
        if (wait <= 0) { releaseWatchBarrier(); return; }
        watchBarrierTimer = setTimeout(function () {
          watchBarrierTimer = 0;
          releaseWatchBarrier();
        }, Math.max(50, wait));
      }
      function releaseWatchBarrier() {
        if (watchBarrierTimer) { clearTimeout(watchBarrierTimer); watchBarrierTimer = 0; }
        const d = readChat();
        let changed = false;
        if (d.meta && d.meta.block) { delete d.meta.block; changed = true; }
        d.messages.forEach(function (m) {
          if (m && m.blocked) { delete m.blocked; changed = true; }
        });
        if (changed) {
          try { window.Y.store.saveChat(d); } catch (e) {}
        }
        const held = watchBarrierHeld;
        watchBarrierHeld = false;
        if (held && !watchBarrierActive()) {
          renderMsgs(true);
          let text = lastMineText;
          for (let i = d.messages.length - 1; i >= 0; i--) {
            const m = d.messages[i];
            if (!m || m.from !== 'me' || m.viaPhone) continue;
            if ((!m.kind || m.kind === 'text' || m.kind === 'emoji') && m.text) text = String(m.text);
            break;
          }
          scheduleTaReply(text);
        } else if (changed) {
          renderMsgs(true);
        }
      }
      function recordWatchQuiet(ev) {
        if (!ev) return;
        const at = Date.now();
        pushMsg('sys', {
          kind: 'quiet',
          text: ev.me || '',
          taText: ev.ta || ev.me || '',
          event: ev.id || '',
          quietBlock: ev.block ? 1 : 0
        });
        if (ev.block) {
          const d = readChat();
          if (!d.meta) d.meta = {};
          const total = 2 + Math.floor(Math.random() * 2);
          const auto = 6000 + Math.floor(Math.random() * 4001);
          d.meta.block = { at: at, until: at + auto, event: ev.id || '', left: Math.max(0, total - 1) };
          try { window.Y.store.saveChat(d); } catch (e) {}
          scheduleWatchBarrier();
          renderMsgs();
        }
      }

      /* ---------- 撤回 ---------- */
      function watchRecallMsg(id, byMe) {
        if (!id) return false;
        const d = readChat();
        let hit = null;
        for (let i = 0; i < d.messages.length; i++) {
          const m = d.messages[i];
          if (m && m.id === id) { hit = m; break; }
        }
        if (!hit || hit.recalled) return false;
        hit.recalled = 1;
        hit.recalledAt = Date.now();
        if (byMe) {
          ['text', 'img', 'src', 'audio', 'card', 'quote', 'kao', 'url', 'big', 'sticker', 'dur'].forEach(function (k) {
            delete hit[k];
          });
        }
        try { window.Y.store.saveChat(d); } catch (e) {}
        renderMsgs(true);
        return true;
      }
      function maybeWatchRecall(cfg, pushed, userText, epoch) {
        if (!pushed || !pushed.length) return;
        if (!cfg.recall || !cfg.recall.on || !watchRoll(cfg.recall.pct)) return;
        const target = pushed[pushed.length - 1];
        watchLater(function () {
          if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
          if (!watchRecallMsg(target.id, false)) return;
          if (watchRoll(cfg.recall.refixPct)) {
            watchLater(function () {
              if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
              const one = watchComposeOne(cfg, userText, null);
              if (!one) return;
              const m = pushMsg('ta', one);
              if (m && one.kind === 'text' && one.text) lastTaText = one.text;
            }, 600 + Math.random() * 1200);
          }
        }, 1500 + Math.random() * 2000);
      }

      /* ---------- 偷拿手机 ---------- */
      function watchDndOn() {
        try { return !!(window.Y && window.Y.system && window.Y.system.isDnd && window.Y.system.isDnd()); } catch (e) { return false; }
      }
      function watchStealCoolMs(s) {
        try {
          if (window.Y && window.Y.util && window.Y.util.timeMs) {
            return window.Y.util.timeMs(s && s.cool, s && s.coolUnit, 20, 'min');
          }
        } catch (e) {}
        return Math.max(1, Number(s && s.cool) || 20) * 60e3;
      }
      function maybeWatchSteal(cfg) {
        if (POV) return;
        const s = cfg && cfg.steal;
        if (!s || !s.on || watchDndOn()) return;
        const doc = readChat();
        const last = Number(doc.meta && doc.meta.lastStealAt) || 0;
        if (last && Date.now() - last < watchStealCoolMs(s)) return;
        if (!watchRoll(s.pct)) return;
        let picked = null;
        try {
          picked = window.Y && window.Y.reply && window.Y.reply.pickSteal
            ? window.Y.reply.pickSteal(doc, cfg) : null;
        } catch (e) { picked = null; }
        const canMsg = !!(picked && picked.item);
        const cid = String((doc.profile && doc.profile.id) || '');
        const canMoment = !!(H.stealMomentReady && H.stealMomentReady(cid));
        if (canMoment && (!canMsg || Math.random() < .5)) {
          watchLater(function () {
            if (!document.querySelector('#watch')) return;
            try {
              if (H.stealMomentFromPhone) H.stealMomentFromPhone({ contactId: cid });
              else if (H.stealLikeFromPhone) H.stealLikeFromPhone({ contactId: cid });
            } catch (e) {}
          }, 1200 + Math.random() * 2400);
          return;
        }
        if (!canMsg) return;
        watchLater(function () {
          if (!document.querySelector('#watch')) return;
          const now = readChat();
          if (!s.on || watchDndOn()) return;
          const lastAt = Number(now.meta && now.meta.lastStealAt) || 0;
          if (lastAt && Date.now() - lastAt < watchStealCoolMs(s)) return;
          let rec = null;
          try {
            rec = window.Y.reply && window.Y.reply.makeStealRecord
              ? window.Y.reply.makeStealRecord(picked.item)
              : Object.assign({}, picked.item || {}, { from: 'me', viaPhone: 1 });
          } catch (e) { rec = null; }
          if (!rec) return;
          rec.at = Date.now();
          rec.viaPhone = 1;
          rec.viaSender = 'contact';
          rec.viaSenderId = cid;
          try { rec.viaSenderName = (window.Y && Y.contacts && cid && Y.contacts.contactName(cid)) || (doc && doc.profile && doc.profile.name) || '联系人'; } catch (e) { rec.viaSenderName = '联系人'; }
          pushMsg('me', rec);
          const d2 = readChat();
          if (!d2.meta) d2.meta = {};
          d2.meta.lastStealAt = rec.at;
          try { window.Y.store.saveChat(d2); } catch (e) {}
          renderMsgs(true);
        }, 1200 + Math.random() * 2400);
      }

      /* ---------- 联系人状态/心情自动变化（一起看里也按期触发） ---------- */
      function watchStatusCoolMs(cfg) {
        try {
          if (window.Y && window.Y.util && window.Y.util.timeMs) {
            return window.Y.util.timeMs(cfg.cooldownMin, cfg.cooldownMinUnit, 30, 'min');
          }
        } catch (e) {}
        return Math.max(1, Number(cfg.cooldownMin) || 30) * 60000;
      }
      function watchChatStatusApi() {
        try {
          const cf = document.getElementById('chat-frame');
          const w = cf && cf.contentWindow;
          return (w && w.YanioStatus) || null;
        } catch (e) { return null; }
      }
      function maybeWatchStatusAuto() {
        if (POV) return;
        const doc = readChat();
        const list = doc.messages || [];
        let last = null;
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i]) { last = list[i]; break; }
        }
        if (!last || last.from !== 'ta' || last.viaPhone || last.recalled) return;
        const cfg = (window.Y && Y.statusConfig && Y.statusConfig.load)
          ? Y.statusConfig.load()
          : { enabled: true, directProb: 15, requestProb: 25, cooldownMin: 30, cooldownMinUnit: 'min' };
        if (!cfg.enabled) return;
        const lastId = last.id || ('at:' + last.at);
        if (lastId === watchLastStatusId) return;
        const api = watchChatStatusApi();
        if (!api) {
          if (watchStatusRetry < 6) {
            watchStatusRetry++;
            if (watchStatusTimer) clearTimeout(watchStatusTimer);
            watchStatusTimer = setTimeout(function () {
              watchStatusTimer = 0;
              maybeWatchStatusAuto();
            }, 650);
          }
          return;
        }
        watchStatusRetry = 0;
        let all = {};
        try { all = JSON.parse(localStorage.getItem('yanio.status.state.v1') || '{}') || {}; } catch (e) {}
        const now = Date.now();
        const SS = window.Y && window.Y.statusState;
        const cid = SS ? SS.activeId() : 'ta';
        const autoAt = SS ? SS.getAutoAt(all, cid) : Number(all.autoAt) || 0;
        if (autoAt && now - autoAt < watchStatusCoolMs(cfg)) return;
        watchLastStatusId = lastId;
        if (SS) SS.setAutoAt(all, cid, now); else all.autoAt = now;
        try { localStorage.setItem('yanio.status.state.v1', JSON.stringify(all)); } catch (e) {}
        const direct = Math.max(0, Number(cfg.directProb) || 0);
        const request = Math.max(0, Number(cfg.requestProb) || 0);
        const r = Math.random() * 100;
        if (r < direct) {
          try { if (api.direct) api.direct(); } catch (e) {}
        } else if (r < direct + request) {
          if (H.confirm) {
            const ask = function () {
              H.confirm('换个状态？', '联系人想让你换个状态：“换一个嘛，我想知道你现在怎么样。”', '好啊，我来换').then(function (ok) {
                if (!ok) return;
                try {
                  if (window.YanioShell && YanioShell.open) YanioShell.open('chat');
                  setTimeout(function () {
                    const a = watchChatStatusApi();
                    if (a && a.openMe) a.openMe();
                  }, 280);
                } catch (e) {}
              });
            };
            if (document.fullscreenElement) {
              try {
                const p = document.exitFullscreen();
                if (p && p.catch) p.catch(function () {});
              } catch (e) {}
              setTimeout(ask, 360);
            } else ask();
          }
        }
      }
      function scheduleWatchStatusAuto() {
        watchStatusRetry = 0;
        if (watchStatusTimer) clearTimeout(watchStatusTimer);
        watchStatusTimer = setTimeout(function () {
          watchStatusTimer = 0;
          maybeWatchStatusAuto();
        }, 260);
      }

      /* ---------- 外部写入同步（聊天页 / 联系人手机 / 主动消息等） ---------- */
      let watchDocSig = '';
      function syncExternal() {
        const d = readChat();
        let unseen = [];
        d.messages.forEach(function (m) {
          if (!m || !m.id) return;
          if (!knownMsgIds[m.id]) {
            knownMsgIds[m.id] = 1;
            unseen.push(m);
          }
        });
        const sig = d.messages.map(function (m) {
          return (m && m.id || '') + (m && m.recalled ? 'r' : '') + (m && m.blocked ? 'b' : '') +
            (m && m.fav ? 'f' : '') + ':' + String((m && m.text) || '').length;
        }).join(',') + '|' + (d.meta && d.meta.block ? 'B' : '');
        unseen.forEach(function (m) {
          if (m.from === 'ta' && msgDmOn) spawnMsgDm(m);
        });
        if (watchBarrierHeld && !watchBarrierActive()) releaseWatchBarrier();
        if (unseen.some(function (m) { return m && m.from === 'ta' && !m.viaPhone; })) scheduleWatchStatusAuto();
        if (unseen.length || sig !== watchDocSig) {
          watchDocSig = sig;
          const near = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 140;
          renderMsgs(!near);
        }
      }

      /* ---------- 消息操作菜单（长按 / 右键） ---------- */
      function watchToast(msg) { try { if (H.toast) H.toast(msg); } catch (e) {} }
      function copyWatchText(text) {
        text = String(text == null ? '' : text);
        if (!text) { watchToast('这条没有可复制的文字'); return; }
        const fallback = function () {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          let ok = false;
          try { ok = document.execCommand('copy'); } catch (e) {}
          ta.remove();
          watchToast(ok ? '已复制' : '复制失败');
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { watchToast('已复制'); }, fallback);
        } else fallback();
      }
      function closeWatchMenu() {
        if (!watchMenu) return;
        watchMenu.remove();
        watchMenu = null;
        document.removeEventListener('pointerdown', onWatchMenuOut, true);
        document.removeEventListener('keydown', onWatchMenuKey, true);
      }
      function onWatchMenuKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWatchMenu(); }
      }
      function onWatchMenuOut(e) {
        if (watchMenu && !watchMenu.contains(e.target)) closeWatchMenu();
      }
      function findWatchMsg(id) {
        const d = readChat();
        for (let i = 0; i < d.messages.length; i++) {
          if (d.messages[i] && d.messages[i].id === id) return d.messages[i];
        }
        return null;
      }
      function updateWatchMsg(id, fn) {
        const d = readChat();
        let hit = false;
        d.messages.forEach(function (m) {
          if (m && m.id === id) { fn(m, d); hit = true; }
        });
        if (!hit) return false;
        try { window.Y.store.saveChat(d); } catch (e) {}
        renderMsgs(true);
        return true;
      }
      function refreshChatFrameSoon() {
        if (chatReloadTimer) clearTimeout(chatReloadTimer);
        chatReloadTimer = setTimeout(function () {
          chatReloadTimer = 0;
          try {
            const cf = document.getElementById('chat-frame');
            if (cf && cf.contentWindow && cf.contentWindow.location) {
              cf.contentWindow.location.reload();
            }
          } catch (e) {}
        }, 160);
      }
      function saveWatchAlbum(m, id) {
        const ref = String((m && (m.img || m.src)) || '');
        if (!ref) { watchToast('这张图片还没准备好'); return; }
        try {
          const S = H.S;
          if (!S) { watchToast('相册还没准备好'); return; }
          if (!Array.isArray(S.photos)) S.photos = [];
          const pid = 'from-watch-' + (id || Date.now());
          if (S.photos.some(function (p) { return p && p.id === pid; })) {
            watchToast('已经在相册里了');
            return;
          }
          const cap = (m.text && m.text !== '表情包' && m.text !== '图片') ? String(m.text) : '一起看照片';
          S.photos.unshift({ id: pid, src: ref, cap: cap, cat: '', at: Date.now() });
          if (H.save) H.save();
          watchToast('已存入相册');
        } catch (e) { watchToast('这次没存进去，请稍后再试'); }
      }
      function paintMultiBar() {
        if (!multiBar) return;
        multiBar.hidden = !multiOn;
        if (!multiOn) return;
        const n = Object.keys(multiSel).filter(function (k) { return multiSel[k]; }).length;
        const cnt = multiBar.querySelector('#wc-multi-count');
        if (cnt) cnt.textContent = '已选 ' + n + ' 条';
        const visible = lastRenderedMsgs.filter(function (m) { return m && m.id; });
        const allSel = visible.length > 0 && visible.every(function (m) { return !!multiSel[m.id]; });
        Array.prototype.forEach.call(multiBar.querySelectorAll('[data-wmultiact]'), function (b) {
          const act = b.dataset.wmultiact;
          if (act === 'all') { b.textContent = allSel ? '取消全选' : '全选'; b.disabled = !visible.length; }
          else if (act === 'fwd') { b.disabled = !n || (!H.forwardToThread && !H.forwardToChat); }
          else if (act === 'fav' || act === 'del') { b.disabled = !n; }
        });
      }
      function enterMulti(id) {
        closeWatchMenu();
        multiOn = true;
        Object.keys(multiSel).forEach(function (k) { delete multiSel[k]; });
        if (id) multiSel[id] = 1;
        renderMsgs(true);
        paintMultiBar();
      }
      function exitMulti() {
        multiOn = false;
        Object.keys(multiSel).forEach(function (k) { delete multiSel[k]; });
        renderMsgs(true);
        paintMultiBar();
      }
      function toggleMulti(id) {
        if (!id) return;
        if (multiSel[id]) delete multiSel[id];
        else multiSel[id] = 1;
        renderMsgs(true);
        paintMultiBar();
      }
      function toggleMultiAll() {
        const visible = lastRenderedMsgs.filter(function (m) { return m && m.id; });
        if (!visible.length) return;
        const allSel = visible.every(function (m) { return !!multiSel[m.id]; });
        visible.forEach(function (m) {
          if (allSel) delete multiSel[m.id];
          else multiSel[m.id] = 1;
        });
        renderMsgs(true);
        paintMultiBar();
      }
      function forwardItemsToTarget(items, res) {
        if (!res || !items || !items.length) return;
        const channel = (res.channel === 'sms' || res.channel === 'dm') ? res.channel : 'chat';
        const cid = res.cid || '';
        let okN = 0;
        items.forEach(function (item) {
          if (!item) return;
          try {
            const ok = channel === 'chat'
              ? (H.forwardToChat ? H.forwardToChat(item, '一起看', { cid: cid }) : false)
              : (H.forwardToThread ? H.forwardToThread(item, '一起看', { channel: channel, cid: cid }) : false);
            if (ok) okN++;
          } catch (e) {}
        });
        const chName = channel === 'dm' ? '私信' : (channel === 'sms' ? '短信' : '聊天');
        const who = shareContactName(cid, channel);
        watchToast(okN ? ('已转发 ' + okN + ' 条到 ' + who + ' 的' + chName) : '这些内容转发不了');
      }
      function openForwardSheet(items) {
        const list = (items || []).filter(function (x) { return x && !x.recalled; });
        if (!list.length) { watchToast('这些内容转发不了'); return; }
        if (H.msgActions && typeof H.msgActions.pickForward === 'function') {
          H.msgActions.pickForward(list, '一起看');
          return;
        }
        if (!H.forwardToThread && !H.forwardToChat) { watchToast('转发功能还没准备好'); return; }
        openTargetSheet({
          title: '转发消息',
          sub: list.length > 1 ? ('已选 ' + list.length + ' 条') : '1 条消息',
          head: '转发给 ',
          onPick: function (res) { forwardItemsToTarget(list, res); }
        });
      }
      function applyMulti(act) {
        const ids = Object.keys(multiSel).filter(function (k) { return multiSel[k]; });
        if (!ids.length) return;
        const set = {};
        ids.forEach(function (id) { set[id] = 1; });
        const d = readChat();
        if (act === 'fav') {
          d.messages.forEach(function (m) { if (m && set[m.id]) m.fav = Date.now(); });
          try { window.Y.store.saveChat(d); } catch (e) {}
          watchToast('已收藏 ' + ids.length + ' 条');
        } else if (act === 'del') {
          d.messages = d.messages.filter(function (m) { return !(m && set[m.id]); });
          try { window.Y.store.saveChat(d); } catch (e) {}
          refreshChatFrameSoon();
          watchToast('已删除 ' + ids.length + ' 条');
        } else if (act === 'fwd') {
          if (!H.forwardToThread && !H.forwardToChat) { watchToast('转发功能还没准备好'); return; }
          const picked = [];
          d.messages.forEach(function (m) { if (m && set[m.id]) picked.push(m); });
          multiOn = false;
          Object.keys(multiSel).forEach(function (k) { delete multiSel[k]; });
          paintMultiBar();
          renderMsgs(true);
          openForwardSheet(picked);
          return;
        }
        multiOn = false;
        Object.keys(multiSel).forEach(function (k) { delete multiSel[k]; });
        paintMultiBar();
        renderMsgs(true);
      }
      function openWatchMenu(id) {
        if (watchMenu && watchMenu.__mid === id && Date.now() - watchMenuAt < 700) return;
        closeWatchMenu();
        const m = findWatchMsg(id);
        if (!m) return;
        const k = m.kind || 'text';
        const summary = watchMsgSummary(m);
        const canCopy = k === 'text' || k === 'emoji' || k === 'card';
        const canQuote = !m.recalled && !!(summary || m.img || m.src);
        let canSpeak = false;
        try {
          const V = window.YanioVoiceUI;
          if ((k === 'text' || k === 'emoji') && (m.from !== 'me' || (V && V.allowMine && V.allowMine())) &&
              V && V.enabled && V.enabled() &&
              summary && V.speakable && V.speakable(summary)) canSpeak = true;
        } catch (e) {}
        const isImage = k === 'image' || k === 'pic' || k === 'gif';
        let html = '';
        if (canCopy) html += '<button type="button" data-wmact="copy">复制</button>';
        if (canQuote) html += '<button type="button" data-wmact="quote">引用</button>';
        if (canSpeak) html += '<button type="button" data-wmact="speak">朗读</button>';
        if (isImage && !m.recalled && (m.img || m.src)) html += '<button type="button" data-wmact="album">存相册</button>';
        html += '<button type="button" data-wmact="multi">多选</button>';
        if (m.from === 'me' && !m.recalled) html += '<button type="button" class="danger" data-wmact="recall">撤回</button>';
        html += '<button type="button" class="danger" data-wmact="del">删除</button>';
        html += '<button type="button" class="wc-act-cancel" data-wmact="cancel">取消</button>';
        watchMenu = document.createElement('div');
        watchMenu.__mid = id;
        watchMenuAt = Date.now();
        watchMenu.className = 'wc-act-layer';
        watchMenu.innerHTML = '<div class="wc-act-back" data-wmact="cancel"></div>' +
          '<div class="wc-act-card" role="dialog" aria-label="消息操作">' + html + '</div>';
        document.body.appendChild(watchMenu);
        document.addEventListener('pointerdown', onWatchMenuOut, true);
        document.addEventListener('keydown', onWatchMenuKey, true);
        watchMenu.addEventListener('click', function (e) {
          if (e.target.closest('[data-wmact]')) {
            const act = e.target.closest('[data-wmact]').dataset.wmact;
            closeWatchMenu();
            if (act === 'copy') copyWatchText(summary);
            else if (act === 'quote') {
              pendingQuote = { from: m.from === 'me' ? 'me' : 'ta', text: summary.slice(0, 60) };
              if (m.img || m.src) pendingQuote.img = String(m.img || m.src);
              if (!pendingQuote.text) pendingQuote.text = pendingQuote.img ? '[图片]' : '';
              paintQuoteBar();
              watchToast('已引用，发送下一条时带上');
            } else if (act === 'speak') {
              try { if (window.YanioVoiceUI && YanioVoiceUI.speak) YanioVoiceUI.speak(summary); } catch (err) {}
            } else if (act === 'fwd') {
              openForwardSheet([findWatchMsg(id) || m]);
            } else if (act === 'fav') {
              updateWatchMsg(id, function (mm) {
                if (faved) mm.fav = false;
                else mm.fav = Date.now();
              });
              watchToast(faved ? '已取消收藏' : '已收藏');
            } else if (act === 'album') {
              saveWatchAlbum(m, id);
            } else if (act === 'multi') {
              enterMulti(id);
            } else if (act === 'recall') {
              if (watchRecallMsg(id, true)) watchToast('已撤回');
            } else if (act === 'del') {
              const doDel = function () {
                const d = readChat();
                d.messages = d.messages.filter(function (x) { return !x || x.id !== id; });
                try { window.Y.store.saveChat(d); } catch (err) {}
                refreshChatFrameSoon();
                renderMsgs(true);
                watchToast('已删除');
              };
              if (window.Y.util && Y.util.confirm) {
                Y.util.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) doDel(); });
              } else doDel();
            }
            return;
          }
          if (e.target.closest('.wc-act-back')) closeWatchMenu();
        });
      }

      function currentChannelThread() {
        if (sendChannel === 'chat') return null;
        const cid = activeContactId();
        const id = (sendChannel === 'dm' ? 'dm-' : 'sms-') + cid;
        const list = (H.S && Array.isArray(H.S.sms)) ? H.S.sms : [];
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].id === id) return list[i];
        }
        return null;
      }
      function renderChannelMsgs(keepPos) {
        const t = currentChannelThread();
        const msgs = (t && Array.isArray(t.msgs) ? t.msgs : []).slice(-60);
        lastRenderedMsgs = [];
        const oldH = listEl.scrollHeight, oldTop = listEl.scrollTop;
        const chName = sendChannelName(sendChannel);
        const names = watchChatNames();
        const head = '<div class="wc-channel-tip">当前在「' + esc(chName) + '」会话里和 ' + esc(who) + ' 聊天 · 发送和回复都会进' + esc(chName) + '</div>';
        function rowHtml(m) {
          const k = m.kind || 'text';
          const mine = m.from === 'me';
          const rowCls = 'wc-row ' + (mine ? 'me' : '');
          const whoHtml = '<span class="who">' + (mine ? '我' : esc(who)) + '</span>';
          const timeHtml = '<time>' + watchHms(m.at) + '</time>';
          if (k === 'poke') {
            return '<div class="wc-row sys"><span class="txt">' + esc(watchPokeLine(m, who, names)) + '</span>' + timeHtml + '</div>';
          }
          if (k === 'image' || k === 'pic' || k === 'gif' || (k === 'sticker' && (m.img || m.src))) {
            const ref = String(m.img || m.src || '');
            const fast = watchMediaSrc(ref);
            if (!ref) return '<div class="' + rowCls + '">' + whoHtml + '<span class="txt">' + esc(m.text || '图片') + '</span>' + timeHtml + '</div>';
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt wc-media"><span class="wc-pic-wrap' + (m.sticker ? ' sticker' : '') + '">' +
                '<img' + (fast ? ' src="' + esc(fast) + '"' : ' data-wref="' + esc(ref) + '"') +
                ' alt="图片" loading="lazy" decoding="async">' +
              '</span></span>' + timeHtml + '</div>';
          }
          if (k === 'voice') {
            const dur = Math.max(1, Math.round(Number(m.dur) || 4));
            const durText = '0:' + String(Math.min(59, dur)).padStart(2, '0');
            const audio = String(m.audio || '');
            if (audio) {
              return '<div class="' + rowCls + '">' + whoHtml +
                '<span class="txt"><button type="button" class="wc-voice" data-waudio="' + esc(audio) + '">' +
                  '<span class="wc-voice-ic">▶</span><span class="wc-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>' + durText + '</span>' +
                '</button></span>' + timeHtml + '</div>';
            }
            return '<div class="' + rowCls + '">' + whoHtml + '<span class="txt wc-voice-off">语音 ' + durText + '</span>' + timeHtml + '</div>';
          }
          if (k === 'emoji') {
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt' + (m.big ? ' wc-bigemoji' : '') + '">' + esc(m.text) + '</span>' + timeHtml + '</div>';
          }
          if (k === 'sticker') {
            return '<div class="' + rowCls + '">' + whoHtml + '<span class="txt wc-sticker">' + esc(m.text || '表情') + '</span>' + timeHtml + '</div>';
          }
          const text = String(m.text || '');
          return '<div class="' + rowCls + '">' + whoHtml + '<span class="txt">' + esc(text) + '</span>' + timeHtml + '</div>';
        }
        const bodyHtml = msgs.map(rowHtml).join('');
        listEl.innerHTML = head + (bodyHtml || '<p class="wc-empty">还没有' + esc(chName) + '消息，发一句试试。</p>');
        hydrateWatchImgs(listEl);
        if (keepPos) {
          requestAnimationFrame(function () {
            if (!listEl.isConnected) return;
            listEl.scrollTop = oldTop + (listEl.scrollHeight - oldH);
          });
        } else {
          listEl.scrollTop = listEl.scrollHeight;
        }
      }
      function renderMsgs(keepPos) {
        if (sendChannel !== 'chat') { renderChannelMsgs(keepPos); return; }
        const d = readChat();
        const names = watchChatNames();
        const oldH = listEl.scrollHeight;
        const oldTop = listEl.scrollTop;
        if (!stickerRefsAt || Date.now() - stickerRefsAt > 20000) {
          const nextRefs = {};
          try {
            watchPool(['import.表情包']).forEach(function (c) {
              if (!c.src) return;
              nextRefs[c.src] = 1;
              if (c.src.indexOf('mref:') === 0) nextRefs[c.src.slice(5)] = 1;
            });
          } catch (e) {}
          stickerRefsCache = nextRefs;
          stickerRefsAt = Date.now();
        }
        const stickerRefs = stickerRefsCache;
        function stickerOf(m, ref) {
          if (!m) return false;
          if (m.sticker || m.kind === 'sticker') return true;
          if (!ref || m.kind !== 'image') return false;
          if (stickerRefs[ref]) return true;
          if (ref.indexOf('mref:') === 0 && stickerRefs[ref.slice(5)]) return true;
          return false;
        }
        function quoteHtml(m) {
          const q = m && m.quote;
          if (!q) return '';
          let pic = '';
          if (q.img) {
            const qref = String(q.img);
            const qsrc = watchMediaSrc(qref);
            pic = '<span class="wc-quote-pic"><img' +
              (qsrc ? ' src="' + esc(qsrc) + '"' : ' data-wref="' + esc(qref) + '"') +
              ' alt=""></span>';
          }
          const qwho = q.from === 'me' ? '我' : esc(who);
          return '<div class="wc-quote"><b>' + qwho + '</b>' + pic +
            (q.text ? '<span>' + esc(String(q.text)) + '</span>' : '') + '</div>';
        }
        function linkOf(m, text) {
          const L = window.Y && window.Y.links;
          let lu = (m && m.url) ? String(m.url) : '';
          if (!lu && L && L.first) {
            try { lu = L.first(text || '') || ''; } catch (e) { lu = ''; }
          }
          if (!lu || !/^https?:\/\//i.test(lu)) return '';
          return '<button type="button" class="wc-link" data-wlink="' + esc(lu) + '">' + esc(shortUrl(lu)) + '</button>';
        }
        const kinds = ['text', 'emoji', 'sticker', 'image', 'pic', 'gif', 'poke', 'card', 'voice', 'quiet'];
        function keepMsg(m) {
          if (!m) return false;
          const k = m.kind || (m.from === 'sys' ? 'quiet' : 'text');
          if (kinds.indexOf(k) < 0) return false;
          if (scope === 'session' && (Number(m.at) || 0) < sessionStart) return false;
          if (m.recalled) return true;
          if (k === 'text' && !m.text && !m.quote) return false;
          if ((k === 'image' || k === 'pic' || k === 'gif' || k === 'sticker') && !(m.img || m.src) && !m.text) return false;
          if (k === 'quiet' && !m.text) return false;
          return true;
        }
        let total = 0;
        const msgs = [];
        for (let di = d.messages.length - 1; di >= 0; di--) {
          const dm = d.messages[di];
          if (!keepMsg(dm)) continue;
          total++;
          if (msgs.length < wcLimit) msgs.push(dm);
        }
        msgs.reverse();
        const hasMore = total > wcLimit;
        lastRenderedMsgs = msgs;
        const moreHtml = hasMore
          ? (wcLimit < 300
              ? '<button class="wc-more" type="button" data-wc-more>加载更早的 ' + Math.min(30, total - wcLimit) + ' 条</button>'
              : '<p class="wc-more-note">只展示最近 300 条，更早消息请打开聊天页查看</p>')
          : '';
        const bodyHtml = msgs.map(function (m) {
          const k = m.kind || (m.from === 'sys' ? 'quiet' : 'text');
          const mine = m.from === 'me';
          const rowCls = 'wc-row ' + (mine ? 'me' : '');
          const whoHtml = '<span class="who">' + (mine ? '我' : esc(who)) + '</span>';
          const timeHtml = '<time>' + watchHms(m.at) + '</time>';
          if (m.recalled) {
            const mineR = m.from === 'me';
            const open = !!(m.id && openRecall[m.id]);
            const canOpen = !mineR && watchMsgSummary(m);
            if (open && canOpen) {
              return '<div class="wc-row sys recall-open">' +
                '<span class="txt">原消息：' + esc(watchMsgSummary(m)) + '</span>' + timeHtml +
              '</div>';
            }
            return '<button type="button" class="wc-row sys recall" data-wrecall="' + esc(m.id || '') + '">' +
              '<span class="txt">' + (mineR ? '你撤回了一条消息' : '对方撤回了一条消息') +
                (canOpen ? ' · 点击看原文' : '') + '</span>' + timeHtml +
            '</button>';
          }
          if (k === 'quiet' || m.from === 'sys') {
            return '<div class="wc-row sys quiet">' +
              '<span class="txt">' + esc(m.text || '') + '</span>' + timeHtml +
            '</div>';
          }
          if (k === 'poke') {
            return '<div class="wc-row sys">' +
              '<span class="txt">' + esc(watchPokeLine(m, who, names)) + '</span>' +
              timeHtml +
            '</div>';
          }
          if (m.fwdCard) {
            const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(m.fwdCard, m.fwd) : '';
            return '<div class="wc-row ' + (mine ? 'me ' : '') + 'wc-fwd-row">' + whoHtml +
              '<div class="wc-fwd-card">' + fcHtml + '</div>' + timeHtml + '</div>';
          }
          if (k === 'image' || k === 'pic' || k === 'gif' || (k === 'sticker' && (m.img || m.src))) {
            const ref = String(m.img || m.src || '');
            const fast = watchMediaSrc(ref);
            let art = '';
            if (!ref && m.art) {
              try {
                const A = window.Y && window.Y.art;
                if (A && A.photo) art = A.photo(m.art) || '';
              } catch (e) {}
            }
            const srcUrl = fast || art;
            if (ref || srcUrl) {
              const isSticker = stickerOf(m, ref);
              return '<div class="' + rowCls + '">' + whoHtml +
                '<span class="txt wc-media"><span class="wc-pic-wrap' + (isSticker ? ' sticker' : '') + '">' +
                  '<img' + (srcUrl ? ' src="' + esc(srcUrl) + '"' : ' data-wref="' + esc(ref) + '"') +
                  ' alt="' + (isSticker ? '表情包' : '图片') + '" loading="lazy" decoding="async">' +
                '</span></span>' + timeHtml +
              '</div>';
            }
            if (!m.text) return '';
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt wc-sticker">' + esc(m.text) + '</span>' + timeHtml +
            '</div>';
          }
          if (k === 'sticker') {
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt wc-sticker">' + esc(m.text || '表情') + '</span>' + timeHtml +
            '</div>';
          }
          if (k === 'emoji') {
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt' + (m.big ? ' wc-bigemoji' : '') + '">' + esc(m.text) + '</span>' + timeHtml +
            '</div>';
          }
          if (k === 'voice') {
            const dur = Math.max(1, Math.round(Number(m.dur) || 4));
            const durText = '0:' + String(Math.min(59, dur)).padStart(2, '0');
            const audio = String(m.audio || '');
            if (audio) {
              return '<div class="' + rowCls + '">' + whoHtml +
                '<span class="txt"><button type="button" class="wc-voice" data-waudio="' + esc(audio) + '">' +
                  '<span class="wc-voice-ic">▶</span>' +
                  '<span class="wc-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
                  '<span>' + durText + '</span>' +
                '</button></span>' + timeHtml +
              '</div>';
            }
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt wc-voice-off"><span class="wc-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>语音 ' + durText + '</span>' + timeHtml +
            '</div>';
          }
          if (k === 'card') {
            const c = m.card || {};
            const cardText = String(c.quote || m.text || '[字卡]');
            return '<div class="' + rowCls + '">' + whoHtml +
              '<span class="txt">' + quoteHtml(m) +
                '<span class="wc-card-txt">' + esc(cardText) + '</span>' +
                (c.note ? '<span class="wc-card-note">' + esc(c.note) + '</span>' : '') +
                linkOf(m, cardText) +
              '</span>' + timeHtml +
            '</div>';
          }
          return '<div class="' + rowCls + '">' + whoHtml +
            '<span class="txt">' + quoteHtml(m) + esc(m.text || '') +
              (m.kao ? '<span class="wc-kao">' + esc(m.kao) + '</span>' : '') +
              linkOf(m, m.text) +
            '</span>' + timeHtml +
          '</div>';
        }).join('');
        const empty = (scope === 'session' && d.messages.length)
          ? '本次一起看还没有聊天，说一句吧。'
          : '还没有聊过，说一句一起看吧。';
        listEl.innerHTML = bodyHtml ? (moreHtml + bodyHtml) : ('<p class="wc-empty">' + empty + '</p>');
        if (bodyHtml) {
          /* 给每一行补消息 id / 日期分割 / 代发标记 / 回执 / 未送达提示；日期只有在跨天时插一条 */
          let rowIdx = 0;
          let lastDay = '';
          let lastTaAt = 0;
          d.messages.forEach(function (m) {
            if (m && m.from === 'ta' && !m.recalled && Number(m.at) > lastTaAt) lastTaAt = Number(m.at);
          });
          const children = Array.prototype.slice.call(listEl.children);
          children.forEach(function (el) {
            if (el.classList.contains('wc-more') || el.classList.contains('wc-empty')) return;
            const m = msgs[rowIdx++];
            if (!m) return;
            if (m.id) el.dataset.mid = m.id;
            const day = watchDayText(m.at);
            if (day !== lastDay) {
              lastDay = day;
              const dd = document.createElement('div');
              dd.className = 'wc-date';
              dd.textContent = day;
              listEl.insertBefore(dd, el);
            }
            if (m.viaPhone && !el.querySelector('.wc-via')) {
              const real = m.from === 'me' ? who : '我';
              const tag = document.createElement('span');
              tag.className = 'wc-via';
              tag.textContent = '由 ' + real + ' 发送';
              const whoEl = el.querySelector('.who');
              if (whoEl && whoEl.parentNode === el) whoEl.insertAdjacentElement('afterend', tag);
              else el.insertBefore(tag, el.querySelector('.txt') || el.firstChild);
            }
            if (m.blocked && !el.querySelector('.wc-fail')) {
              const f = document.createElement('span');
              f.className = 'wc-fail';
              f.textContent = '未送达';
              const t = el.querySelector('time');
              if (t) el.insertBefore(f, t); else el.appendChild(f);
              el.classList.add('is-blocked');
            }
            if (m.from === 'me' && !m.viaPhone && !m.recalled && m.kind !== 'quiet' && !m.blocked) {
              const k = m.kind || 'text';
              if (k !== 'poke' && !el.querySelector('.wc-receipt')) {
                const r = document.createElement('span');
                r.className = 'wc-receipt';
                r.textContent = lastTaAt && Number(m.at) < lastTaAt ? '已读' : '已送达';
                const t = el.querySelector('time');
                if (t) el.insertBefore(r, t); else el.appendChild(r);
              }
            }
            if (m.kind === 'voice' && m.audio && String(m.audio).indexOf('mref:') === 0 && !audioWarmed[m.audio]) {
              audioWarmed[m.audio] = 1;
              audioSrcAsync(m.audio, function () {});
            }
            if (m.id && multiOn) {
              el.classList.add('ms-selectable');
              el.classList.toggle('ms-sel', !!multiSel[m.id]);
            }
          });
        }
        hydrateWatchImgs(listEl);
        if (keepPos) {
          requestAnimationFrame(function () {
            if (!listEl.isConnected) return;
            listEl.scrollTop = oldTop + (listEl.scrollHeight - oldH);
          });
        } else {
          listEl.scrollTop = listEl.scrollHeight;
        }
      }

      function spawnDm(text, mine) {
        if (REDUCED || document.hidden) return;
        const layer = document.querySelector('#dm-layer');
        if (!layer || !text) return;
        const maxActive = Math.max(1, Math.min(12, Math.round(dmCfg.density || 6)));
        if (layer.children.length >= maxActive) return;
        let s = String(text).replace(/\s+/g, ' ').trim();
        if (!s) return;
        if (s.length > 36) s = s.slice(0, 35) + '…';
        const area = clampNum(Number(dmCfg.area) || 70, 20, 100);
        const lanes = Math.max(2, Math.min(8, Math.round(area / 14)));
        const now = Date.now();
        let lane = 0;
        for (let i = 1; i < lanes; i++) {
          if (dmLaneAt[i] < dmLaneAt[lane]) lane = i;
        }
        const gap = Math.max(220, 900 * (6 / Math.max(1, Number(dmCfg.density) || 6)));
        if (now - (dmLaneAt[lane] || 0) < gap) return;
        dmLaneAt[lane] = now;
        const dm = document.createElement('span');
        dm.className = 'dm' + (mine ? ' me' : '');
        dm.textContent = s;
        dm.style.top = (8 + lane * ((area - 8) / Math.max(1, lanes - 1))).toFixed(1) + '%';
        const speed = Math.max(0.4, Number(dmCfg.speed) || 1);
        dm.style.animationDuration = ((7 + Math.random() * 4) / speed).toFixed(1) + 's';
        layer.appendChild(dm);
        dm.addEventListener('animationend', function () { dm.remove(); });
      }
      function spawnMsgDm(m) {
        if (!m || m.from !== 'ta' || m.recalled) return;
        const text = watchMsgSummary(m);
        if (text) spawnDm(text);
      }

      function pushMsg(from, payload) {
        const item = (typeof payload === 'string')
          ? { kind: 'text', text: payload }
          : Object.assign({ kind: 'text', text: '' }, payload || {});
        const d = readChat();
        const at = Date.now();
        const m = {
          id: 'watch-' + at.toString(36) + Math.random().toString(36).slice(2, 5),
          from: from,
          kind: item.kind || (from === 'sys' ? 'quiet' : 'text'),
          text: String(item.text == null ? '' : item.text),
          at: at
        };
        const ref = String(item.img || item.src || '').trim();
        if (ref) m.img = ref;
        if (item.sticker) m.sticker = 1;
        if (item.big) m.big = 1;
        if (item.kao) m.kao = item.kao;
        if (item.quote) m.quote = item.quote;
        if (item.pokeFmt) m.pokeFmt = item.pokeFmt;
        if (item.pokeTpl) m.pokeTpl = item.pokeTpl;
        if (item.audio) m.audio = item.audio;
        if (item.dur) m.dur = item.dur;
        if (item.card) m.card = item.card;
        if (item.url) m.url = item.url;
        if (item.event) m.event = item.event;
        if (item.taText) m.taText = item.taText;
        if (item.quietBlock) m.quietBlock = 1;
        if (item.viaPhone) m.viaPhone = 1;
        if (item.fwdVia) m.fwdVia = item.fwdVia;
        if (from === 'me' && !m.viaPhone && (m.kind === 'image' || m.kind === 'pic' || m.kind === 'gif') && m.img &&
            H.msgActions && H.msgActions.autoSaveToAlbum) {
          try { H.msgActions.autoSaveToAlbum(m.img, m.text || '聊天图片'); } catch (e) {}
        }
        knownMsgIds[m.id] = 1;
        d.messages.push(m);
        if (!d.meta) d.meta = {};
        d.meta.lastReplyAt = at;
        try { window.Y.store.saveChat(d); } catch (e) {}
        renderMsgs();
        if (from === 'ta' && msgDmOn) spawnMsgDm(m);
        if (from === 'ta' && !m.viaPhone && !m.recalled) scheduleWatchStatusAuto();
        return m;
      }

      function watchDelay(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
      }
      async function respondWatch(job, epoch) {
        if (watchBarrierActive()) {
          watchBarrierHeld = true;
          const done = markLastMineBlocked(job.mid);
          if (done) releaseWatchBarrier();
          else scheduleWatchBarrier();
          return;
        }
        const preDoc = readChat();
        if (preDoc && preDoc.meta && preDoc.meta.block) releaseWatchBarrier();
        const cfg = watchReplyCfg();
        const isName = job.type === 'name';
        if (isName && !(cfg.name && cfg.name.on)) return;
        const fast = isName && cfg.name && cfg.name.mode === 'fast';
        let pace = (window.Y && window.Y.reply && window.Y.reply.paceFor)
          ? window.Y.reply.paceFor('chat', cfg)
          : (cfg && cfg.pace);
        if (!pace) pace = WATCH_REPLY_FALLBACK.pace;
        let waitMs = fast ? (260 + Math.random() * 520) : (watchSpan(pace.min, pace.max) * 1000);
        if (waitMs < 220) waitMs = 220;
        const silent = !isName && !fast && silentRun === 0 && !!(cfg.rn && cfg.rn.on && watchRoll(cfg.rn.pct));
        const poke = !isName && !fast && !silent && !!(cfg.poke && cfg.poke.on && watchRoll(cfg.poke.pct));
        if (silent || poke) waitMs = Math.min(waitMs, 4200);
        if (!silent) showTyping(true);
        await watchDelay(Math.max(220, waitMs));
        if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
        if (isName && !(watchReplyCfg().name && watchReplyCfg().name.on)) {
          showTyping(false);
          return;
        }
        if (silent) {
          showTyping(false);
          await watchDelay(760 + Math.random() * 620);
          if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
          const ev = watchPickQuietEvent(cfg);
          if (ev) recordWatchQuiet(ev);
          else if (!watchCardMuted('readno.已读不回原因')) {
            const ql = pickLine(WATCH_QUIET);
            pushMsg('sys', { kind: 'quiet', text: ql, taText: ql });
          }
          silentRun = 1;
          return;
        }
        if (poke) {
          await watchDelay(420 + Math.random() * 420);
          if (epoch !== watchEpoch || !document.querySelector('#watch')) return;
          showTyping(false);
          pushMsg('ta', watchPickPokeForTa());
          silentRun = 0;
          return;
        }
        silentRun = 0;
        const quote = watchPickQuote(cfg, job.text || lastMineText, lastTaText);
        const bubbles = Math.max(1, Math.min(5, Number(pace.bubbles) || 2));
        let count = 1 + Math.floor(Math.random() * bubbles);
        if (fast) count = 1;
        const pushed = [];
        for (let i = 0; i < count; i++) {
          showTyping(true);
          await watchDelay((i === 0 ? 480 : 420) + Math.random() * 620);
          if (epoch !== watchEpoch || !document.querySelector('#watch')) { showTyping(false); return; }
          showTyping(false);
          const item = watchComposeOne(cfg, job.text || lastMineText, i === 0 ? quote : null);
          if (!item) continue;
          const m = pushMsg('ta', item);
          if (m) pushed.push(m);
          if (item.kind === 'text' && item.text) lastTaText = item.text;
        }
        if (pushed.length && !fast) {
          maybeWatchRecall(cfg, pushed, job.text || lastMineText, epoch);
          maybeWatchSteal(cfg);
        }
      }
      function drainReplies() {
        if (replyDraining) return;
        replyDraining = true;
        const epoch = watchEpoch;
        (async function () {
          while (replyQueue.length) {
            if (epoch !== watchEpoch || !document.querySelector('#watch')) break;
            const job = replyQueue.shift();
            try { await respondWatch(job, epoch); }
            catch (e) { showTyping(false); }
          }
          replyDraining = false;
          if (replyQueue.length && epoch === watchEpoch) drainReplies();
        })();
      }
      function scheduleTaReply(text, mid, type) {
        replyQueue.push({ text: text || '', mid: mid || '', type: type || 'text' });
        drainReplies();
      }

      function sendChannelName(ch) {
        return ch === 'dm' ? '动态私信' : ch === 'sms' ? '短信' : '聊天';
      }
      function watchInputPh(land) {
        if (sendChannel === 'chat') {
          if (dmOnly) return land ? '发弹幕，不进聊天…' : '发一条弹幕（不进聊天）…';
          return land ? ('和 ' + who + ' 说句话…') : '说点什么…';
        }
        if (dmOnly) return land ? '发弹幕…' : '发一条弹幕…';
        return '发到' + sendChannelName(sendChannel) + '…';
      }
      function paintSendChannel() {
        if (chanBtn) {
          chanBtn.textContent = '发到' + (sendChannel === 'dm' ? '私信' : sendChannel === 'sms' ? '短信' : '聊天');
          chanBtn.classList.toggle('on', sendChannel !== 'chat');
          chanBtn.title = '当前发送到' + sendChannelName(sendChannel) + '，点一下切换';
        }
        if (wcSubEl) {
          wcSubEl.textContent = sendChannel === 'chat'
            ? '边看边聊 · 发的话也会进聊天记录'
            : '边看边聊 · 现在发到' + sendChannelName(sendChannel) + '（' + who + '）';
        }
        if (wcInput) wcInput.placeholder = watchInputPh(false);
        if (wlInput && (!typingEl || typingEl.hidden)) wlInput.placeholder = watchInputPh(true);
      }
      function cycleSendChannel() {
        sendChannel = sendChannel === 'chat' ? 'sms' : sendChannel === 'sms' ? 'dm' : 'chat';
        saveUi();
        paintSendChannel();
        renderMsgs();
        watchToast(sendChannel === 'chat' ? '发到聊天' : ('发到' + sendChannelName(sendChannel)));
      }
      function channelItemToThreadMsg(item) {
        const m = {
          from: 'me',
          kind: item.kind || 'text',
          text: String(item.text == null ? '' : item.text),
          at: Date.now()
        };
        const ref = String(item.img || item.src || '').trim();
        if (ref) m.img = ref;
        if (item.sticker) m.sticker = 1;
        if (item.big) m.big = 1;
        if (item.dur) m.dur = item.dur;
        if (item.audio) m.audio = item.audio;
        if (item.pokeFmt) m.pokeFmt = item.pokeFmt;
        if (item.pokeTpl) m.pokeTpl = item.pokeTpl;
        if (item.quote) {
          const q = item.quote;
          m.quote = { from: q.from === 'me' ? 'me' : 'them', text: String(q.text || '') };
          if (q.img) m.quote.img = q.img;
          if (q.kind) m.quote.kind = q.kind;
          if (q.sticker) m.quote.sticker = 1;
        }
        return m;
      }
      function sendViaChannel(item) {
        if (sendChannel === 'chat') return null;
        const msg = channelItemToThreadMsg(item);
        const cid = activeContactId();
        const res = deliverToThread(sendChannel, cid, [msg], {
          replyText: item.text || (item.kind === 'image' ? '[图片]' : item.kind === 'voice' ? '[语音]' : item.kind === 'emoji' ? '[表情]' : '[消息]')
        });
        if (!res.ok) {
          watchToast(res.reason === 'no-thread'
            ? ('还没建立和 ' + who + ' 的' + (sendChannel === 'dm' ? '私信' : '短信') + '会话')
            : '这次没发出去，请稍后再试');
          return false;
        }
        if (msg.from === 'me' && msg.img && H.msgActions && H.msgActions.autoSaveToAlbum) {
          try { H.msgActions.autoSaveToAlbum(msg.img, msg.text || '图片'); } catch (e) {}
        }
        watchToast('已发到' + sendChannelName(sendChannel) + '（' + who + '）');
        try { renderMsgs(); } catch (e) {}
        return true;
      }
      function submitMyText(raw) {
        const text = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
        if (!text) return false;
        if (dmOnly) {
          spawnDm(text, true);
          watchToast('已发弹幕');
          return true;
        }
        lastMineText = text;
        const payload = { kind: 'text', text: text };
        if (pendingQuote) {
          payload.quote = pendingQuote;
          clearPendingQuote();
        }
        if (sendChannel !== 'chat') return sendViaChannel(payload);
        const m = pushMsg('me', payload);
        scheduleTaReply(text, m && m.id);
        return true;
      }
      function send() {
        const inp = wcInput;
        if (!inp || !submitMyText(inp.value)) { if (inp) inp.focus(); return; }
        inp.value = '';
      }
      function sendLand() {
        const inp = wlInput;
        if (!inp || !submitMyText(inp.value)) { if (inp) inp.focus(); return; }
        inp.value = '';
        if (!dmOnly && sendChannel === 'chat') watchToast('已发送');
      }

      /* ---- 表情包：和聊天 / 短信共用字卡库的颜文字 / emoji / 表情包 / 图片 ---- */
      let stkLayer = null;
      let stkFlat = [];
      let stkPosCats = {};
      let stkItemCache = {};
      let stkPosTimer = 0;
      function stkSig(it) { return String((it && it.src) || '') + '|' + String((it && it.text) || ''); }
      function closeStk() {
        if (stkPosTimer) { clearTimeout(stkPosTimer); stkPosTimer = 0; }
        if (stkLayer) saveStkPosNow();
        if (stkLayer) { stkLayer.remove(); stkLayer = null; }
        stkFlat = [];
        stkItemCache = {};
      }
      function readStkPos() {
        try {
          const d = JSON.parse(localStorage.getItem('yanio.stk.v1') || 'null');
          if (d && typeof d === 'object') return d;
        } catch (e) {}
        return {};
      }
      function stkItemsOf(path, book) {
        const key = book + '|' + path;
        if (stkItemCache[key]) return stkItemCache[key].slice();
        const M = window.Y && window.Y.materials;
        const id = watchMatId();
        const out = [];
        if (!M || !M.pool) return out;
        let cards = [];
        try { cards = M.pool(id, path, book) || []; } catch (e) { cards = []; }
        cards.forEach(function (card) {
          if (!card) return;
          const text = String(card.text || card.title || card.name || '').trim();
          const src = String(card.src || '').trim();
          if (!text && !src) return;
          out.push({
            kind: src ? 'image' : (card.kind || ''),
            src: src,
            text: text || '表情包',
            group: String(card.group || '').trim() || '未分组'
          });
        });
        stkItemCache[key] = out;
        return out.slice();
      }
      function stkGroupKeys(items, group) {
        if (!items || !group || group === 'all') return [];
        const out = [];
        items.forEach(function (it) {
          if (it && it.group === group) out.push(stkSig(it));
        });
        return out.slice(0, 20);
      }
      function resolveStkGroup(items, entry) {
        const groups = {};
        (items || []).forEach(function (it) {
          const g = it.group || '未分组';
          if (!groups[g]) groups[g] = [];
          groups[g].push(it);
        });
        const want = entry && entry.group ? String(entry.group) : 'all';
        if (want === 'all') return 'all';
        if (groups[want] && groups[want].length) return want;
        const sig = entry && Array.isArray(entry.groupKeys) ? entry.groupKeys : [];
        if (sig.length) {
          let best = '';
          let bestHit = 0;
          Object.keys(groups).forEach(function (g) {
            const set = {};
            groups[g].forEach(function (it) { set[stkSig(it)] = 1; });
            let hit = 0;
            sig.forEach(function (k) { if (set[k]) hit++; });
            if (hit > bestHit) { bestHit = hit; best = g; }
          });
          if (best && bestHit > 0) return best;
        }
        return 'all';
      }
      function readStkBig() {
        try {
          const st = window.Y && window.Y.store;
          const p = st && st.prefs ? (st.prefs() || {}) : {};
          return !!p.emojiBig;
        } catch (e) { return false; }
      }
      function saveStkBig(on) {
        try {
          const st = window.Y && window.Y.store;
          if (!st || !st.savePrefs) return;
          const p = st.prefs() || {};
          if (on) p.emojiBig = 1;
          else delete p.emojiBig;
          st.savePrefs(p);
        } catch (e) {}
      }
      function readStkAutoClose() {
        try {
          const st = window.Y && window.Y.store;
          const p = st && st.prefs ? (st.prefs() || {}) : {};
          return p.stkAutoClose !== false && p.stkAutoClose !== 0;
        } catch (e) { return true; }
      }
      function saveStkAutoClose(on) {
        try {
          const st = window.Y && window.Y.store;
          if (!st || !st.savePrefs) return;
          const p = st.prefs() || {};
          p.stkAutoClose = on ? 1 : 0;
          st.savePrefs(p);
        } catch (e) {}
      }
      function saveStkPosNow() {
        if (!stkLayer) return;
        const grid = stkLayer.querySelector('.wcstk-grid');
        const catBtn = stkLayer.querySelector('.wcstk-cat.on');
        const bookBtn = stkLayer.querySelector('.wcstk-book.on');
        const groupBtn = stkLayer.querySelector('.wcstk-gchip.on');
        const curBook = bookBtn && bookBtn.dataset.wstkBook === 'added' ? 'added' : 'preset';
        const curCat = catBtn ? catBtn.dataset.wstkCat : '';
        const curGroup = groupBtn ? groupBtn.dataset.wstkGroup : 'all';
        const curScroll = grid ? Math.max(0, Math.round(grid.scrollTop || 0)) : 0;
        if (curCat) {
          const c = STK_CATS.filter(function (x) { return x.key === curCat; })[0];
          const items = c ? stkItemsOf(c.path, curBook) : [];
          stkPosCats[curBook + ':' + curCat] = {
            group: curGroup,
            groupKeys: stkGroupKeys(items, curGroup),
            scroll: curScroll
          };
        }
        const state = {
          book: curBook,
          cat: curCat,
          group: curGroup,
          scroll: curScroll,
          cats: stkPosCats
        };
        try {
          const cur = readStkPos();
          if (cur && typeof cur === 'object') {
            Object.keys(cur).forEach(function (k) {
              if (k !== 'book' && k !== 'cat' && k !== 'group' && k !== 'scroll' && k !== 'cats' && state[k] == null) state[k] = cur[k];
            });
          }
          localStorage.setItem('yanio.stk.v1', JSON.stringify(state));
        } catch (e) {}
      }
      function scheduleStkPos() {
        if (stkPosTimer) clearTimeout(stkPosTimer);
        stkPosTimer = setTimeout(function () { stkPosTimer = 0; saveStkPosNow(); }, 160);
      }
      function openStk() {
        if (stkLayer) { closeStk(); return; }
        const w = document.querySelector('#watch');
        if (!w) return;
        stkItemCache = {};
        try {
          const mat = window.Y && window.Y.materials;
          if (mat && mat.invalidate) mat.invalidate();
        } catch (e) {}
        const saved = readStkPos();
        stkPosCats = (saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
        let book = saved.book === 'added' ? 'added' : 'preset';
        let catKey = String(saved.cat || '');
        let cat = null;
        for (let i = 0; i < STK_CATS.length; i++) {
          if (STK_CATS[i].key === catKey) { cat = STK_CATS[i]; break; }
        }
        const savedCat = cat;
        function firstNonEmpty() {
          for (let i = 0; i < STK_CATS.length; i++) {
            if (STK_CATS[i].key === 'emoji' && stkItemsOf(STK_CATS[i].path, book).length) return STK_CATS[i];
          }
          for (let i = 0; i < STK_CATS.length; i++) {
            if (stkItemsOf(STK_CATS[i].path, book).length) return STK_CATS[i];
          }
          return null;
        }
        if (cat && !stkItemsOf(cat.path, book).length) {
          const alt = firstNonEmpty();
          if (alt) cat = alt;
        }
        if (!cat) cat = firstNonEmpty() || savedCat || STK_CATS[1] || STK_CATS[0];
        let group = 'all';
        const posKey = book + ':' + cat.key;
        let posEntry = stkPosCats[posKey];
        if (!posEntry && (!catKey || (savedCat && savedCat.key === cat.key) || (saved.cat === cat.key))) {
          posEntry = { group: savedCat && savedCat.key === cat.key ? saved.group : (saved.cat === cat.key ? saved.group : 'all'), groupKeys: saved.groupKeys };
        }
        group = resolveStkGroup(stkItemsOf(cat.path, book), posEntry);
        let stkBig = readStkBig();
        let stkAutoClose = readStkAutoClose();
        const layer = document.createElement('div');
        layer.className = 'wcstk-layer';
        layer.innerHTML =
          '<div class="wcstk-back" data-wstk-close></div>' +
          '<section class="wcstk-sheet" role="dialog" aria-modal="true" aria-label="表情包">' +
            '<header class="wcstk-head">' +
              '<b>表情</b>' +
              '<div class="wcstk-books" role="tablist" aria-label="字卡来源">' +
                '<button type="button" class="wcstk-book" data-wstk-book="preset">系统预设字卡</button>' +
                '<button type="button" class="wcstk-book" data-wstk-book="added">自行添加字卡</button>' +
              '</div>' +
              '<button type="button" class="wcstk-x" data-wstk-close aria-label="关闭表情">×</button>' +
            '</header>' +
            '<nav class="wcstk-cats" aria-label="表情分类"></nav>' +
            '<div class="wcstk-groups" hidden></div>' +
            '<div class="wcstk-grid"></div>' +
            '<div class="wcstk-gpick" hidden>' +
              '<header class="wcstk-gpick-head"><b>选择分组</b><button type="button" class="wcstk-gpick-x" data-wstk-gpickclose aria-label="关闭分组选择">×</button></header>' +
              '<input type="search" class="wcstk-gpick-q" placeholder="搜索分组名…" autocomplete="off">' +
              '<div class="wcstk-gpick-list"></div>' +
            '</div>' +
            '<div class="wcstk-foot">' +
              '<button type="button" class="wcstk-mode" data-wstk-mode>发送后关闭</button>' +
              '<button type="button" class="wcstk-mode" data-wstk-big>小气泡</button>' +
              '<span>点一下直接发送 · 和聊天共用字卡库</span>' +
            '</div>' +
          '</section>';
        w.appendChild(layer);
        stkLayer = layer;

        function stkGroupsOf(items) {
          const groups = [], map = {};
          items.forEach(function (it) {
            if (!map[it.group]) { map[it.group] = []; groups.push(it.group); }
            map[it.group].push(it);
          });
          return { names: groups, map: map };
        }
        function paintMode() {
          const b = stkLayer && stkLayer.querySelector('[data-wstk-mode]');
          if (!b) return;
          b.textContent = stkAutoClose ? '发送后关闭' : '发送后保持';
          b.classList.toggle('on', stkAutoClose);
          b.setAttribute('aria-pressed', stkAutoClose ? 'true' : 'false');
        }
        function paintBig() {
          const b = stkLayer && stkLayer.querySelector('[data-wstk-big]');
          if (!b) return;
          b.textContent = stkBig ? '大表情' : '小气泡';
          b.classList.toggle('on', stkBig);
          b.setAttribute('aria-pressed', stkBig ? 'true' : 'false');
        }
        /* 大表情库分块挂载 + 图片进视口才取（上千张时不再一次读爆 IndexedDB） */
        const STK_CHUNK = 72;
        let entries = [];
        let renderPos = 0;
        let gridIO = null;
        function stkImgLoad(img) {
          if (!img || img.dataset.loading === '1') return;
          img.dataset.loading = '1';
          const ref = img.getAttribute('data-wref');
          if (!ref) return;
          const fast = watchMediaSrc(ref);
          if (fast) { img.src = fast; img.removeAttribute('data-wref'); return; }
          const m = window.Y && window.Y.store && window.Y.store.media;
          if (!m || !m.getRaw) return;
          let name = ref;
          try { name = m.nameFrom ? m.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
          m.getRaw(name).then(function (v) {
            if (v && img.isConnected) { img.src = v; img.removeAttribute('data-wref'); }
          }, function () {});
        }
        function watchStkImgs(grid, imgs) {
          if (!imgs || !imgs.length) return;
          if (typeof IntersectionObserver === 'undefined') {
            Array.prototype.forEach.call(imgs, stkImgLoad);
            return;
          }
          if (!gridIO) {
            gridIO = new IntersectionObserver(function (list) {
              list.forEach(function (en) {
                if (!en.isIntersecting) return;
                gridIO.unobserve(en.target);
                stkImgLoad(en.target);
              });
            }, { root: grid, rootMargin: '240px 0px' });
          }
          Array.prototype.forEach.call(imgs, function (img) {
            if (img && img.getAttribute('data-wref')) gridIO.observe(img);
          });
        }
        function resetStkIO() {
          if (gridIO) { try { gridIO.disconnect(); } catch (e) {} gridIO = null; }
        }
        function appendStkChunk() {
          const grid = stkLayer && stkLayer.querySelector('.wcstk-grid');
          if (!grid || renderPos >= entries.length) return;
          const end = Math.min(entries.length, renderPos + STK_CHUNK);
          let html = '';
          for (let k = renderPos; k < end; k++) {
            const e = entries[k];
            if (e.title) {
              html += '<div class="wcstk-gtitle"><b>' + esc(e.name) + '</b></div>';
              continue;
            }
            const it = e.it, idx = e.i;
            let inner = '';
            if (it.src) {
              const ref = String(it.src);
              inner = /^mref:/.test(ref)
                ? '<img data-wref="' + esc(ref) + '" alt="" loading="lazy" decoding="async">'
                : '<img src="' + esc(ref) + '" alt="" loading="lazy" decoding="async">';
            } else {
              const txt = String(it.text || '');
              let cls = '';
              if (e.kind === 'text') cls = ' kao';
              else if (txt.length > 2 && !/\p{Extended_Pictographic}/u.test(txt)) cls = ' small';
              inner = '<span class="wcstk-txt' + cls + '">' + esc(txt) + '</span>';
            }
            html += '<button type="button" class="wcstk-item" data-wstk-i="' + idx + '" aria-label="发送表情">' + inner + '</button>';
          }
          renderPos = end;
          const tmp = document.createElement('div');
          tmp.innerHTML = html;
          const imgs = tmp.querySelectorAll('img[data-wref]');
          while (tmp.firstChild) grid.appendChild(tmp.firstChild);
          watchStkImgs(grid, imgs);
          if (grid.clientHeight > 0 && grid.scrollHeight <= grid.clientHeight + 40 && renderPos < entries.length) appendStkChunk();
        }
        function maybeStkMore() {
          const grid = stkLayer && stkLayer.querySelector('.wcstk-grid');
          if (!grid || !grid.clientHeight || renderPos >= entries.length) return;
          if (grid.scrollHeight - grid.scrollTop - grid.clientHeight < 520) appendStkChunk();
        }
        function ensureStkRenderedTo(y) {
          const grid = stkLayer && stkLayer.querySelector('.wcstk-grid');
          if (!grid || !grid.clientHeight) return;
          let guard = 0;
          while (grid.scrollHeight < y + grid.clientHeight && renderPos < entries.length && guard++ < 80) appendStkChunk();
        }
        function restorePosScroll() {
          const pos = stkPosCats[book + ':' + cat.key];
          const y = pos ? Number(pos.scroll) || 0 : 0;
          const g = stkLayer && stkLayer.querySelector('.wcstk-grid');
          if (!g || !(y > 0)) return;
          ensureStkRenderedTo(y);
          g.scrollTop = y;
          requestAnimationFrame(function () {
            if (!g || !g.isConnected) return;
            ensureStkRenderedTo(y);
            g.scrollTop = y;
          });
        }
        function paintGpick(q) {
          const list = stkLayer && stkLayer.querySelector('.wcstk-gpick-list');
          if (!list) return;
          const items = stkItemsOf(cat.path, book);
          const gm = stkGroupsOf(items);
          const norm = String(q || '').trim().toLowerCase();
          const rows = [{ name: 'all', label: '全部', count: items.length }].concat(gm.names.map(function (g) {
            return { name: g, label: g, count: gm.map[g].length };
          })).filter(function (x) {
            return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
          });
          if (!rows.length) { list.innerHTML = '<div class="wcstk-gempty">没有匹配的分组</div>'; return; }
          list.innerHTML = rows.map(function (x) {
            return '<button type="button" class="wcstk-grow' + (group === x.name ? ' on' : '') +
              '" data-wstk-gset="' + esc(x.name) + '"><span>' + esc(x.label) + '</span><em>' + x.count + ' 张</em></button>';
          }).join('');
        }
        function closeGpick() {
          const g = stkLayer && stkLayer.querySelector('.wcstk-gpick');
          if (g) g.hidden = true;
        }
        function saveCatPos() {
          const grid = stkLayer && stkLayer.querySelector('.wcstk-grid');
          const its = stkItemsOf(cat.path, book);
          stkPosCats[book + ':' + cat.key] = {
            group: group,
            groupKeys: stkGroupKeys(its, group),
            scroll: grid ? Math.max(0, Math.round(grid.scrollTop || 0)) : 0
          };
        }
        function paint() {
          if (!stkLayer) return;
          const items = stkItemsOf(cat.path, book);
          const gm = stkGroupsOf(items);
          const groups = gm.names;
          if (group !== 'all' && !gm.map[group]) group = 'all';
          if (group !== 'all' && !(gm.map[group] && gm.map[group].length)) group = 'all';
          const catsEl = stkLayer.querySelector('.wcstk-cats');
          if (catsEl) {
            catsEl.innerHTML = STK_CATS.map(function (c) {
              const n = stkItemsOf(c.path, book).length;
              return '<button type="button" class="wcstk-cat' + (c.key === cat.key ? ' on' : '') +
                '" data-wstk-cat="' + esc(c.key) + '">' + esc(c.name) + '<i>' + n + '</i></button>';
            }).join('');
          }
          const booksEl = stkLayer.querySelector('.wcstk-books');
          if (booksEl) {
            Array.prototype.forEach.call(booksEl.querySelectorAll('[data-wstk-book]'), function (b) {
              const on = b.dataset.wstkBook === book;
              b.classList.toggle('on', on);
              b.setAttribute('aria-selected', on ? 'true' : 'false');
            });
          }
          const groupsEl = stkLayer.querySelector('.wcstk-groups');
          if (groupsEl) {
            if (groups.length > 1) {
              groupsEl.hidden = false;
              let ghtml = '<button type="button" class="wcstk-gchip' + (group === 'all' ? ' on' : '') +
                '" data-wstk-group="all">全部 · ' + items.length + '</button>';
              if (groups.length > 8) {
                if (group !== 'all') {
                  ghtml += '<button type="button" class="wcstk-gchip on" data-wstk-group="' + esc(group) + '">' +
                    esc(group) + ' · ' + gm.map[group].length + '</button>';
                }
                ghtml += '<button type="button" class="wcstk-gchip wcstk-gmore" data-wstk-gpickopen="1">选分组 · ' + groups.length + '</button>';
              } else {
                ghtml += groups.map(function (g) {
                  return '<button type="button" class="wcstk-gchip' + (group === g ? ' on' : '') +
                    '" data-wstk-group="' + esc(g) + '">' + esc(g) + ' · ' + gm.map[g].length + '</button>';
                }).join('');
              }
              groupsEl.innerHTML = ghtml;
            } else {
              groupsEl.hidden = true;
              groupsEl.innerHTML = '';
            }
          }
          const gridEl = stkLayer.querySelector('.wcstk-grid');
          if (!gridEl) return;
          stkFlat = [];
          entries = [];
          renderPos = 0;
          resetStkIO();
          if (!items.length) {
            const empty = cat.key === 'sticker'
              ? '还没有表情包 · 去字卡库「表情包」上传图片'
              : cat.key === 'image'
                ? '还没有图片 · 去字卡库「图片」加字卡'
                : cat.key === 'kao'
                  ? '还没有颜文字 · 去字卡库「颜文字」加一张'
                  : '还没有 emoji · 去字卡库「emoji」加一个';
            gridEl.innerHTML = '<div class="wcstk-empty">' + esc(empty) + '</div>';
            return;
          }
          const shown = group === 'all' ? items : (gm.map[group] || []);
          let lastGroup = '';
          shown.forEach(function (it) {
            if (group === 'all' && groups.length > 1 && it.group !== lastGroup) {
              lastGroup = it.group;
              entries.push({ title: true, name: it.group });
            }
            const idx = stkFlat.length;
            const obj = Object.assign({ catKind: cat.kind }, it);
            stkFlat.push(obj);
            entries.push({ it: obj, i: idx, kind: cat.kind });
          });
          gridEl.innerHTML = '';
          appendStkChunk();
          gridEl.scrollTop = 0;
        }

        layer.addEventListener('scroll', function (e) {
          if (e.target && e.target.classList && e.target.classList.contains('wcstk-grid')) {
            saveCatPos();
            scheduleStkPos();
            maybeStkMore();
          }
        }, true);
        layer.addEventListener('click', function (e) {
          if (e.target.closest('[data-wstk-close]')) { closeStk(); return; }
          if (e.target.closest('[data-wstk-gpickclose]')) { closeGpick(); return; }
          if (e.target.closest('[data-wstk-gpickopen]')) {
            const g = stkLayer.querySelector('.wcstk-gpick');
            if (g) {
              g.hidden = false;
              const q = g.querySelector('.wcstk-gpick-q');
              if (q) q.value = '';
              paintGpick('');
            }
            return;
          }
          const gset = e.target.closest('[data-wstk-gset]');
          if (gset) {
            group = gset.dataset.wstkGset || 'all';
            closeGpick();
            paint();
            saveCatPos();
            scheduleStkPos();
            return;
          }
          if (e.target.closest('[data-wstk-mode]')) {
            stkAutoClose = !stkAutoClose;
            saveStkAutoClose(stkAutoClose);
            paintMode();
            return;
          }
          if (e.target.closest('[data-wstk-big]')) {
            stkBig = !stkBig;
            saveStkBig(stkBig);
            paintBig();
            return;
          }
          const bk = e.target.closest('[data-wstk-book]');
          if (bk) {
            const next = bk.dataset.wstkBook === 'added' ? 'added' : 'preset';
            if (next !== book) {
              saveCatPos();
              book = next;
              group = 'all';
              const alt = firstNonEmpty();
              if (alt) cat = alt;
              const pk = book + ':' + cat.key;
              group = resolveStkGroup(stkItemsOf(cat.path, book), stkPosCats[pk] || null);
              paint();
              restorePosScroll();
              scheduleStkPos();
            }
            return;
          }
          const cb = e.target.closest('[data-wstk-cat]');
          if (cb) {
            const key = cb.dataset.wstkCat;
            const next = STK_CATS.filter(function (c) { return c.key === key; })[0];
            if (next && next !== cat) {
              saveCatPos();
              cat = next;
              group = 'all';
              const pk = book + ':' + cat.key;
              group = resolveStkGroup(stkItemsOf(cat.path, book), stkPosCats[pk] || null);
              paint();
              restorePosScroll();
              scheduleStkPos();
            }
            return;
          }
          const gb = e.target.closest('[data-wstk-group]');
          if (gb) {
            group = gb.dataset.wstkGroup || 'all';
            paint();
            saveCatPos();
            scheduleStkPos();
            return;
          }
          const itemBtn = e.target.closest('[data-wstk-i]');
          if (itemBtn) {
            const it = stkFlat[Number(itemBtn.dataset.wstkI)];
            if (it) sendStkItem(it);
          }
        });
        layer.addEventListener('input', function (e) {
          if (e.target && e.target.classList && e.target.classList.contains('wcstk-gpick-q')) {
            paintGpick(e.target.value);
          }
        });
        paintMode();
        paintBig();
        paint();
        restorePosScroll();
        requestAnimationFrame(function () { if (stkLayer) stkLayer.classList.add('show'); });
      }
      function sendStkItem(it) {
        if (!it) return;
        let payload = null;
        if (it.src) {
          const isSticker = it.catKind === 'sticker' || it.kind === 'sticker';
          lastMineText = '表情';
          payload = { kind: 'image', img: it.src, text: it.text || '表情包', sticker: isSticker ? 1 : 0 };
        } else {
          const txt = String(it.text || '').trim();
          if (!txt) return;
          const isEmoji = it.catKind === 'emoji' || it.catKind === 'sticker' || it.kind === 'emoji' || it.kind === 'sticker';
          let big = readStkBig();
          lastMineText = isEmoji ? '表情' : txt;
          if (isEmoji) payload = big ? { kind: 'emoji', text: txt, big: 1 } : { kind: 'emoji', text: txt };
          else payload = { kind: 'text', text: txt };
        }
        if (!readStkAutoClose()) {
          saveCatPos();
          scheduleStkPos();
        } else {
          closeStk();
        }
        if (sendChannel !== 'chat') { sendViaChannel(payload); return; }
        const m = pushMsg('me', payload);
        scheduleTaReply(lastMineText, m && m.id);
      }
      function sendPoke(action, fmt, tpl) {
        const f = fmt || 'std';
        const item = { kind: 'poke', text: String(action || '').trim(), pokeFmt: f };
        if (f === 'tpl' && tpl) item.pokeTpl = String(tpl).slice(0, 120);
        lastMineText = item.text || '拍了拍你';
        if (sendChannel !== 'chat') { sendViaChannel(item); return; }
        const m = pushMsg('me', item);
        scheduleTaReply(lastMineText, m && m.id);
      }

      function ambient() {
        if (!document.querySelector('#dm-layer')) { watchStop(); return; }
        if (dmOn && !document.hidden) spawnDm(watchPickDm());
        watchLater(ambient, 7500 + Math.random() * 6000);
      }

      function paintDmToggle() {
        const b = document.querySelector('#dm-toggle');
        if (b) {
          b.classList.toggle('on', dmOn);
          b.textContent = dmOn ? '弹幕' : '弹幕关';
        }
        const mb = document.querySelector('#dm-msg-toggle');
        if (mb) {
          mb.classList.toggle('on', msgDmOn);
          mb.textContent = msgDmOn ? '消息弹' : '消息弹关';
        }
        if (!dmOn && !msgDmOn) {
          const l = document.querySelector('#dm-layer');
          if (l) l.innerHTML = '';
        }
        setTimeout(syncFsBarVar, 0);
      }
      function paintScopeBtn() {
        if (!scopeBtn) return;
        scopeBtn.textContent = scope === 'all' ? '全部' : '本次';
        scopeBtn.classList.toggle('all', scope === 'all');
        scopeBtn.title = scope === 'all'
          ? '当前显示全部聊天记录，点击只看本次一起看'
          : '当前只看本次一起看，点击显示全部聊天记录';
      }

      listEl.addEventListener('click', function (e) {
        if (multiOn) {
          const row = e.target.closest('.wc-row[data-mid]');
          if (row) { toggleMulti(row.dataset.mid); return; }
        }
        const rc = e.target.closest('[data-wrecall]');
        if (rc) {
          const id = rc.dataset.wrecall || '';
          if (id) {
            openRecall[id] = !openRecall[id];
            renderMsgs(true);
          }
          return;
        }
        const more = e.target.closest('[data-wc-more]');
        if (more) { wcLimit = Math.min(300, wcLimit + 30); renderMsgs(true); return; }
        const ln = e.target.closest('[data-wlink]');
        if (ln) {
          const u = ln.dataset.wlink || '';
          if (u && /^https?:\/\//i.test(u)) {
            let opened = null;
            try { opened = window.open(u, '_blank', 'noopener,noreferrer'); } catch (err) { opened = null; }
            if (!opened && H.openUrl) H.openUrl(u);
          }
          return;
        }
        const vb = e.target.closest('[data-waudio]');
        if (vb) playWatchAudio(vb, vb.dataset.waudio || '');
      });
      let lpTimer = 0;
      let lpStart = null;
      function clearLp() {
        if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; }
        lpStart = null;
      }
      listEl.addEventListener('pointerdown', function (e) {
        if (multiOn) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest('[data-waudio],[data-wrecall],[data-wlink],[data-wc-more]')) return;
        const row = e.target.closest('.wc-row[data-mid]');
        if (!row || row.classList.contains('sys')) return;
        lpStart = { x: e.clientX, y: e.clientY, id: row.dataset.mid };
        if (lpTimer) clearTimeout(lpTimer);
        lpTimer = setTimeout(function () {
          const id = lpStart && lpStart.id;
          clearLp();
          if (id) openWatchMenu(id);
        }, 480);
      });
      listEl.addEventListener('pointermove', function (e) {
        if (lpTimer && lpStart && (Math.abs(e.clientX - lpStart.x) > 9 || Math.abs(e.clientY - lpStart.y) > 9)) clearLp();
      }, { passive: true });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
        listEl.addEventListener(ev, clearLp, { passive: true });
      });
      listEl.addEventListener('contextmenu', function (e) {
        const row = e.target.closest('.wc-row[data-mid]');
        if (!row || row.classList.contains('sys')) return;
        e.preventDefault();
        clearLp();
        if (watchMenu && watchMenu.__mid === row.dataset.mid && Date.now() - watchMenuAt < 700) return;
        openWatchMenu(row.dataset.mid);
      });
      if (multiBar) multiBar.addEventListener('click', function (e) {
        const b = e.target.closest('[data-wmultiact]');
        if (!b) return;
        const act = b.dataset.wmultiact || '';
        if (act === 'cancel') exitMulti();
        else if (act === 'all') toggleMultiAll();
        else if (act === 'del') {
          const n = Object.keys(multiSel).filter(function (k) { return multiSel[k]; }).length;
          if (!n) return;
          if (window.Y.util && Y.util.confirm) {
            Y.util.confirm('删除消息', '删除选中的 ' + n + ' 条消息？', '删除').then(function (ok) { if (ok) applyMulti('del'); });
          } else applyMulti('del');
        } else applyMulti(act);
      });
      const onWatchStorage = function (e) {
        if (e && e.key === 'yanio.reply.v1') { paintNameState(); return; }
        if (e && e.key && e.key !== 'yanio.chat.v1') return;
        syncExternal();
      };
      const onWatchVisible = function () {
        if (!document.hidden) syncExternal();
      };
      window.addEventListener('storage', onWatchStorage);
      document.addEventListener('visibilitychange', onWatchVisible);
      if (scopeBtn) scopeBtn.addEventListener('click', function () {
        scope = scope === 'all' ? 'session' : 'all';
        wcLimit = 30;
        saveUi();
        paintScopeBtn();
        renderMsgs();
      });
      if (newBtn) newBtn.addEventListener('click', function () {
        sessionStart = Date.now();
        scope = 'session';
        wcLimit = 30;
        saveUi();
        paintScopeBtn();
        renderMsgs();
        watchToast('已开始新的一场一起看');
      });
      const quoteX = document.querySelector('#wc-quote-x');
      if (quoteX) quoteX.addEventListener('click', clearPendingQuote);
      function paintNameState() {
        if (!peerNameEl) return;
        const cfg = watchReplyCfg();
        const on = !!(cfg.name && cfg.name.on);
        peerNameEl.classList.toggle('name-on', on);
        peerNameEl.setAttribute('role', 'button');
        peerNameEl.setAttribute('tabindex', '0');
        peerNameEl.title = on ? '点一下，让 ' + who + ' 接着说' : '';
        if (!on) peerNameEl.classList.remove('pulse');
      }
      paintNameState();
      if (peerNameEl) {
        peerNameEl.addEventListener('click', function () {
          const cfg = watchReplyCfg();
          if (!(cfg.name && cfg.name.on)) return;
          peerNameEl.classList.remove('pulse');
          void peerNameEl.offsetWidth;
          peerNameEl.classList.add('pulse');
          scheduleTaReply(lastMineText || '', '', 'name');
        });
        peerNameEl.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            peerNameEl.click();
          }
        });
      }
      document.querySelector('#dm-toggle').addEventListener('click', function () {
        dmOn = !dmOn;
        saveUi();
        paintDmToggle();
      });
      document.querySelector('#dm-msg-toggle').addEventListener('click', function () {
        msgDmOn = !msgDmOn;
        saveUi();
        paintDmToggle();
      });
      paintDmToggle();
      paintScopeBtn();
      paintQuoteBar();
      paintMultiBar();
      applyDmCfg();
      paintDmOnlyBtn();
      paintSendChannel();
      paintPagesButtons();
      paintLandBar();
      renderMsgs();
      $('#b-back', out).addEventListener('click', goBack);
      bindSaveButton($('#b-save', out), current);
      $('#b-share', out).addEventListener('click', function () { shareSheet(current); });
      const wSearchBtn = $('#b-watch-search', out);
      if (wSearchBtn) wSearchBtn.addEventListener('click', function () {
        if (!H.ask) return;
        H.ask('搜 B 站视频', {
          placeholder: '关键词 / BV / av 号 / B 站链接',
          maxLen: 80,
          okLabel: '去搜索'
        }).then(function (v) {
          const kw = String(v || '').trim();
          if (!kw) return;
          const b = biliId(kw);
          if (b) openBili(b);
          else biliSearch(kw);
        });
      });
      function openWatchPoke() {
        closeStk();
        if (!H.openPoke) { if (H.toast) H.toast('拍一拍还没准备好'); return; }
        const n = watchChatNames();
        H.openPoke({
          skin: 'sms',
          me: n.me,
          peer: n.peer,
          send: function (action, fmt, tpl) { sendPoke(action, fmt, tpl); }
        });
        /* 原生全屏只显示 #watch 内部，把拍一拍浮层挪进全屏元素里才看得见 */
        const fse = document.fullscreenElement;
        if (fse) {
          const pk = document.querySelector('.desk-poke-sheet');
          if (pk && pk.parentNode !== fse) fse.appendChild(pk);
        }
      }
      $('#wc-stk', out).addEventListener('click', function (e) { e.preventDefault(); openStk(); });
      $('#wc-poke', out).addEventListener('click', function (e) { e.preventDefault(); openWatchPoke(); });
      const wlStkBtn = $('#wl-stk', out);
      if (wlStkBtn) wlStkBtn.addEventListener('click', function (e) { e.preventDefault(); openStk(); });
      const wlPokeBtn = $('#wl-poke', out);
      if (wlPokeBtn) wlPokeBtn.addEventListener('click', function (e) { e.preventDefault(); openWatchPoke(); });
      if (pagesBtn) pagesBtn.addEventListener('click', function () {
        const n = watchPages.length;
        if (n <= 1) return;
        const items = watchPages.map(function (pg, i) {
          const num = Number(pg && pg.page) || (i + 1);
          return { value: String(num), label: 'P' + num + ' · ' + String((pg && pg.part) || '') };
        });
        if (H.dropPick) {
          H.dropPick({ anchor: pagesBtn, items: items, current: String(watchPage) }).then(function (v) {
            if (v && Number(v) !== watchPage) switchWatchPage(Number(v));
          });
        } else {
          let next = 0;
          for (let i = 0; i < watchPages.length; i++) {
            const num = Number(watchPages[i] && watchPages[i].page) || (i + 1);
            if (num > watchPage) { next = num; break; }
          }
          switchWatchPage(next || (watchPages[0] && watchPages[0].page) || 1);
        }
      });
      if (nextPageBtn) nextPageBtn.addEventListener('click', function () {
        const nxt = Number(nextPageBtn.dataset.nextPage) || 0;
        if (nxt) switchWatchPage(nxt);
      });
      if (settingsBtn) settingsBtn.addEventListener('click', function () {
        closeStk();
        closeWatchMenu();
        openWatchSettings();
      });
      if (dmOnlyBtn) dmOnlyBtn.addEventListener('click', function () {
        dmOnly = !dmOnly;
        saveUi();
        paintDmOnlyBtn();
        syncWatchSettingsUI();
        watchToast(dmOnly ? '现在只发弹幕，不进聊天也不触发回复' : '恢复正常发送');
      });
      if (chanBtn) chanBtn.addEventListener('click', cycleSendChannel);
      if (collapseBtn) collapseBtn.addEventListener('click', function () {
        if (recState || pendingRec) { watchToast('先处理录音再收起'); return; }
        landBarOpen = false;
        saveUi();
        paintLandBar();
      });
      if (landHandleBtn) landHandleBtn.addEventListener('click', function () {
        landBarOpen = true;
        saveUi();
        paintLandBar();
      });
      if (wlQuoteBtn) wlQuoteBtn.addEventListener('click', clearPendingQuote);
      if (voiceRecBtn) voiceRecBtn.addEventListener('click', startWatchRec);
      if (wlVoiceBtn) wlVoiceBtn.addEventListener('click', startWatchRec);
      if (recPreview) recPreview.addEventListener('click', function (e) {
        const b = e.target.closest('[data-wrec]');
        if (!b) return;
        const act = b.dataset.wrec;
        if (act === 'play') {
          if (recPreviewAudio) stopPreviewAudio();
          else playPendingRec();
        } else if (act === 'send') sendPendingRec();
        else if (act === 'again') againPendingRec();
        else if (act === 'cancel') { cancelPendingRec(); watchToast('已取消本次录音'); }
      });
      const onWatchKey = function (e) {
        if (e.key === 'Escape' && pendingRec) {
          e.preventDefault();
          cancelPendingRec();
          watchToast('已取消本次录音');
          return;
        }
        if (e.key === 'Escape' && recState) {
          e.preventDefault();
          stopWatchRec(true);
          watchToast('已取消录音');
          return;
        }
        if (e.key === 'Escape' && watchMenu) { e.preventDefault(); closeWatchMenu(); return; }
        if (e.key === 'Escape' && stkLayer) {
          const gp = stkLayer.querySelector('.wcstk-gpick');
          if (gp && !gp.hidden) { gp.hidden = true; e.preventDefault(); return; }
          e.preventDefault();
          closeStk();
        }
      };
      document.addEventListener('keydown', onWatchKey);
      watchStops.push(function () {
        document.removeEventListener('keydown', onWatchKey);
        window.removeEventListener('storage', onWatchStorage);
        document.removeEventListener('visibilitychange', onWatchVisible);
        watchEpoch++;
        if (watchBarrierTimer) { clearTimeout(watchBarrierTimer); watchBarrierTimer = 0; }
        if (watchStatusTimer) { clearTimeout(watchStatusTimer); watchStatusTimer = 0; }
        if (chatReloadTimer) { clearTimeout(chatReloadTimer); chatReloadTimer = 0; }
        clearLp();
        closeWatchMenu();
        stopWatchRec(true);
        cancelPendingRec();
        closeWatchSettings();
        try { if (window.YanioVoiceUI && YanioVoiceUI.stop) YanioVoiceUI.stop(); } catch (e) {}
        stopWatchAudio();
        showTyping(false);
        closeStk();
        clearPendingQuote();
        multiOn = false;
        Object.keys(multiSel).forEach(function (k) { delete multiSel[k]; });
        paintMultiBar();
      });
      function syncFsBarVar() {
        const w = document.querySelector('#watch');
        if (!w) return;
        const bar = w.querySelector('.watch-btns');
        const h = bar && bar.offsetHeight ? bar.offsetHeight : 44;
        w.style.setProperty('--fs-bar-h', Math.max(44, h) + 'px');
      }
      const onWatchResize = function () { syncFsBarVar(); };
      window.addEventListener('resize', onWatchResize);
      document.addEventListener('fullscreenchange', onWatchResize);
      watchStops.push(function () {
        window.removeEventListener('resize', onWatchResize);
        document.removeEventListener('fullscreenchange', onWatchResize);
      });
      function setWatchFs(on, land) {
        const w = document.querySelector('#watch');
        if (!w) return;
        w.classList.toggle('fs', on);
        w.classList.toggle('landscape', !!on && !!land);
        const panel = document.querySelector('#panel');
        if (panel) panel.classList.toggle('watch-fs', on);
        const ob = document.querySelector('#watch-orient');
        if (ob) ob.textContent = (on && land) ? '竖屏' : '横屏';
        if (!on) w.classList.remove('chat-open');
        syncFsBarVar();
      }
      function unlockOrient() {
        try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
      }
      function lockOrient(mode) {
        try {
          if (screen.orientation && screen.orientation.lock) {
            const p = screen.orientation.lock(mode);
            if (p && p.catch) p.catch(function () {});
          }
        } catch (e) {}
      }
      function backFromFs() {
        const w2 = document.querySelector('#watch');
        setWatchFs(false, false);
        if (w2 && w2.dataset.bodyMounted) {
          delete w2.dataset.bodyMounted;
          if (w2.parentNode !== out) out.appendChild(w2);
        }
        unlockOrient();
      }
      function onFsChange() {
        const w = document.querySelector('#watch');
        if (w && w.classList.contains('fs') && !document.fullscreenElement) backFromFs();
      }
      document.addEventListener('fullscreenchange', onFsChange);
      watchStops.push(function () { document.removeEventListener('fullscreenchange', onFsChange); });

      function openWatchFs(land) {
        const w = document.querySelector('#watch');
        if (!w) return;
        setWatchFs(true, !!land);
        try {
          if (w.requestFullscreen) {
            const p = w.requestFullscreen();
            if (p && p.catch) p.catch(function () {});
          }
        } catch (e) {}
        setTimeout(function () { lockOrient(land ? 'landscape' : 'portrait'); }, 120);
        /* 原生全屏被拒时退回到 body，保证铺满窗口；成功则不动，免得视频重载 */
        setTimeout(function () {
          const w2 = document.querySelector('#watch');
          if (!w2 || !w2.classList.contains('fs')) return;
          if (!document.fullscreenElement && w2.parentNode !== document.body) {
            document.body.appendChild(w2);
            w2.dataset.bodyMounted = '1';
          }
        }, 400);
        H.toast(land ? '横屏全屏了 · 自动播放中' : '竖屏全屏了 · 自动播放中');
        setTimeout(function () { syncFsBarVar(); renderMsgs(); }, 60);
      }
      function closeWatchFs() {
        if (document.fullscreenElement) {
          try { document.exitFullscreen().catch(function () {}); } catch (e) {}
        }
        backFromFs();
      }
      document.querySelector('#watch-fs-port').addEventListener('click', function () { openWatchFs(false); });
      document.querySelector('#watch-fs-land').addEventListener('click', function () { openWatchFs(true); });
      document.querySelector('#watch-fs').addEventListener('click', closeWatchFs);
      document.querySelector('#watch-orient').addEventListener('click', function () {
        const w = document.querySelector('#watch');
        if (!w || !w.classList.contains('fs')) return;
        const land = !w.classList.contains('landscape');
        w.classList.toggle('landscape', land);
        this.textContent = land ? '竖屏' : '横屏';
        lockOrient(land ? 'landscape' : 'portrait');
        setTimeout(syncFsBarVar, 0);
      });
      function paintDmOnlyBtn() {
        if (dmOnlyBtn) {
          dmOnlyBtn.classList.toggle('on', dmOnly);
          dmOnlyBtn.textContent = dmOnly ? '仅弹幕开' : '仅弹幕';
          dmOnlyBtn.setAttribute('aria-pressed', dmOnly ? 'true' : 'false');
          dmOnlyBtn.title = dmOnly ? '当前发送只飘屏，不进聊天、不触发回复' : '点一下切换为只发弹幕';
        }
        if (wcInput) wcInput.placeholder = watchInputPh(false);
        if (wlInput && typingEl && typingEl.hidden) {
          wlInput.placeholder = watchInputPh(true);
        }
      }
      function paintLandBar() {
        const w = document.querySelector('#watch');
        if (!w) return;
        w.classList.toggle('land-bar-off', !landBarOpen);
        if (collapseBtn) collapseBtn.disabled = !!recState;
        syncFsBarVar();
      }
      function paintPagesButtons() {
        const n = watchPages.length;
        if (pagesBtn) {
          pagesBtn.hidden = n <= 1;
          pagesBtn.textContent = n > 1 ? ('P' + watchPage + '/' + n) : '选集';
          pagesBtn.title = n > 1 ? '切换分P / 选集' : '';
        }
        let nextP = 0;
        if (n > 1) {
          for (let i = 0; i < n; i++) {
            const pg = Number(watchPages[i] && watchPages[i].page) || (i + 1);
            if (pg > watchPage && (!nextP || pg < nextP)) nextP = pg;
          }
        }
        if (nextPageBtn) {
          nextPageBtn.hidden = !nextP;
          nextPageBtn.dataset.nextPage = nextP ? String(nextP) : '';
          nextPageBtn.textContent = nextP ? '下一P' : '';
        }
      }
      function switchWatchPage(p) {
        p = Math.max(1, Number(p) || 1);
        if (p === watchPage) return;
        if (pendingRec || recState) { watchToast('先处理录音再换集'); return; }
        const nextId = { bvid: bvid, aid: aid, page: p };
        browserNav.view = { kind: 'watch', info: watchInfo, idObj: nextId };
        renderWatch(watchInfo, nextId);
      }
      function applyDmCfg() {
        const w = document.querySelector('#watch');
        if (!w) return;
        w.style.setProperty('--dm-fs', dmCfg.fs + 'px');
        w.style.setProperty('--dm-op', String(dmCfg.opacity));
      }
      function watchCfgReloadIfNeeded(oldEff) {
        const nowEff = effectiveWatchQn();
        if (oldEff === nowEff) return;
        src = buildWatchSrc();
        const f = document.querySelector('#watch-frame');
        if (f) f.src = src + '&_=' + Date.now();
        watchToast('已按省流策略切到 ' + (WATCH_QUALITY_LABEL[nowEff] || '最高') + '（重播）');
      }
      function closeWatchSettings() {
        if (!dmSettingsLayer) return;
        dmSettingsLayer.remove();
        dmSettingsLayer = null;
        document.removeEventListener('keydown', onSettingsKey, true);
      }
      function onSettingsKey(e) {
        if (e.key === 'Escape' && dmSettingsLayer) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeWatchSettings();
        }
      }
      function syncWatchSettingsUI() {
        if (!dmSettingsLayer) return;
        Array.prototype.forEach.call(dmSettingsLayer.querySelectorAll('[data-wset-toggle]'), function (b) {
          const k = b.dataset.wsetToggle;
          const on = k === 'dm' ? dmOn : k === 'msg' ? msgDmOn : k === 'saver' ? dataSaver : dmOnly;
          b.textContent = on ? '开' : '关';
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        Array.prototype.forEach.call(dmSettingsLayer.querySelectorAll('[data-wset-key]'), function (inp) {
          const k = inp.dataset.wsetKey;
          if (document.activeElement === inp) return;
          inp.value = String(dmCfg[k]);
        });
        Array.prototype.forEach.call(dmSettingsLayer.querySelectorAll('[data-wset-val]'), function (o) {
          const k = o.dataset.wsetVal;
          o.textContent = k === 'speed' ? (Number(dmCfg.speed).toFixed(1) + '×')
            : k === 'fs' ? (dmCfg.fs + 'px')
              : k === 'opacity' ? (Math.round(dmCfg.opacity * 100) + '%')
                : k === 'density' ? (dmCfg.density + ' 条')
                  : (dmCfg.area + '%');
        });
        const ql = dmSettingsLayer.querySelector('.wcset-qn');
        if (ql) {
          const eff = effectiveWatchQn();
          ql.textContent = '当前请求：' + (WATCH_QUALITY_LABEL[eff] || '最高') +
            (dataSaver && eff < watchQn ? ('（省流；原设 ' + (WATCH_QUALITY_LABEL[watchQn] || '最高') + '）') : '');
        }
      }
      function openWatchSettings() {
        closeWatchSettings();
        const w = document.querySelector('#watch');
        if (!w) return;
        const row = function (label, inner) {
          return '<div class="wcset-row"><span>' + label + '</span>' + inner + '</div>';
        };
        const range = function (key, label, min, max, step) {
          return '<div class="wcset-row wcset-range"><span>' + label + '</span>' +
            '<output data-wset-val="' + key + '"></output>' +
            '<input type="range" data-wset-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '"></div>';
        };
        const layer = document.createElement('div');
        layer.className = 'wcset-layer';
        layer.innerHTML =
          '<div class="wcset-back" data-wset-close></div>' +
          '<section class="wcset-sheet" role="dialog" aria-modal="true" aria-label="一起看设置">' +
            '<header class="wcset-head"><b>一起看设置</b><button type="button" class="wcset-x" data-wset-close aria-label="关闭设置">×</button></header>' +
            '<div class="wcset-scroll">' +
              '<h4>弹幕</h4>' +
              row('环境弹幕', '<button type="button" class="wcset-tog" data-wset-toggle="dm">开</button>') +
              row('联系人消息转弹幕', '<button type="button" class="wcset-tog" data-wset-toggle="msg">开</button>') +
              range('speed', '速度', '0.4', '2.5', '0.1') +
              range('fs', '字号', '9', '20', '1') +
              range('opacity', '不透明度', '0.25', '1', '0.05') +
              range('density', '同屏密度', '1', '12', '1') +
              range('area', '显示区域', '20', '100', '5') +
              '<h4>播放与发送</h4>' +
              row('省流模式（流量自动 720P）', '<button type="button" class="wcset-tog" data-wset-toggle="saver">关</button>') +
              row('仅发弹幕（不进聊天 / 不触发回复）', '<button type="button" class="wcset-tog" data-wset-toggle="dmonly">关</button>') +
              '<p class="wcset-qn"></p>' +
              '<h4>本地记录</h4>' +
              '<button type="button" class="wcset-btn danger" data-wset-clear>清除一起看本地记录</button>' +
              '<p class="wcset-note">只清除观看历史、画质/弹幕偏好和会话起点，不影响聊天记录；完整备份仍会带上这些偏好。</p>' +
            '</div>' +
            '<footer class="wcset-foot">' +
              '<button type="button" class="wcset-btn" data-wset-reset>恢复默认弹幕</button>' +
              '<button type="button" class="wcset-btn primary" data-wset-close>完成</button>' +
            '</footer>' +
          '</section>';
        w.appendChild(layer);
        dmSettingsLayer = layer;
        document.addEventListener('keydown', onSettingsKey, true);
        syncWatchSettingsUI();
        layer.addEventListener('click', function (e) {
          if (e.target.closest('[data-wset-close]')) { closeWatchSettings(); return; }
          const tg = e.target.closest('[data-wset-toggle]');
          if (tg) {
            const k = tg.dataset.wsetToggle;
            const oldEff = effectiveWatchQn();
            if (k === 'dm') { dmOn = !dmOn; paintDmToggle(); }
            else if (k === 'msg') { msgDmOn = !msgDmOn; paintDmToggle(); }
            else if (k === 'saver') { dataSaver = !dataSaver; paintQnBtn(); }
            else if (k === 'dmonly') { dmOnly = !dmOnly; paintDmOnlyBtn(); }
            saveUi();
            syncWatchSettingsUI();
            if (k === 'saver') watchCfgReloadIfNeeded(oldEff);
            return;
          }
          if (e.target.closest('[data-wset-reset]')) {
            dmCfg = normDmCfg(DM_DEFAULT);
            saveWatchUi({ dmCfg: dmCfg });
            applyDmCfg();
            syncWatchSettingsUI();
            watchToast('弹幕设置已恢复默认');
            return;
          }
          if (e.target.closest('[data-wset-clear]')) {
            const doClear = function () {
              try { localStorage.removeItem('yanio.watch.ui'); } catch (err) {}
              watchToast('已清除一起看本地记录（不影响聊天）');
              closeWatchSettings();
            };
            if (H.confirm) {
              H.confirm('清除一起看本地记录', '会清掉观看历史、画质与弹幕偏好、本次会话起点，不会删除聊天记录。继续？', '清除').then(function (ok) { if (ok) doClear(); });
            } else doClear();
          }
        });
        layer.addEventListener('input', function (e) {
          const inp = e.target.closest('[data-wset-key]');
          if (!inp) return;
          const k = inp.dataset.wsetKey;
          dmCfg[k] = clampNum(Number(inp.value), 0, 9999);
          dmCfg = normDmCfg(dmCfg);
          saveWatchUi({ dmCfg: dmCfg });
          applyDmCfg();
          syncWatchSettingsUI();
        });
      }
      function paintQnBtn() {
        const b = document.querySelector('#watch-qn');
        if (!b) return;
        const label = WATCH_QUALITY_LABEL[watchQn] || '最高';
        const eff = effectiveWatchQn();
        b.textContent = '画质·' + label + (dataSaver ? '·省' : '');
        b.title = (watchQn === 127
          ? '默认请求最高可用画质（实际档位由 B 站按视频/登录决定）'
          : '当前请求 ' + label) +
          (dataSaver ? '；省流：移动网络会降到 ' + (WATCH_QUALITY_LABEL[eff] || '720P') : '') +
          '；点击切换下一档';
      }
      paintQnBtn();
      document.querySelector('#watch-qn').addEventListener('click', function () {
        const idx = WATCH_QUALITY.indexOf(watchQn);
        watchQn = WATCH_QUALITY[(idx + 1) % WATCH_QUALITY.length];
        saveUi();
        paintQnBtn();
        src = buildWatchSrc();
        const f = document.querySelector('#watch-frame');
        if (f) f.src = src + '&_=' + Date.now();
        watchToast('已切到画质·' + (WATCH_QUALITY_LABEL[watchQn] || '最高') + '（重播，实际档位由 B 站按视频/登录决定）');
      });
      document.querySelector('#watch-reload').addEventListener('click', function () {
        const f = document.querySelector('#watch-frame');
        if (f) f.src = src + '&_=' + Date.now();
      });
      function toggleWatchChat() {
        document.querySelector('#watch').classList.toggle('chat-open');
        setTimeout(function () { renderMsgs(); syncFsBarVar(); }, 60);
      }
      document.querySelector('#watch-chat-btn').addEventListener('click', toggleWatchChat);
      const wlChatBtn = $('#wl-chat', out);
      if (wlChatBtn) wlChatBtn.addEventListener('click', toggleWatchChat);
      $('#wc-send', out).addEventListener('click', send);
      $('#wc-text', out).addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); send(); }
      });
      $('#wl-send', out).addEventListener('click', sendLand);
      $('#wl-text', out).addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); sendLand(); }
      });

      /* 样式卡还没回来就点了「一起看」：补一次标题 */
      if (!info) {
        biliFetchCached(idObj, function (got) {
          if (!got || !document.querySelector('.watch-head')) return;
          watchInfo = got;
          const t = got.title || title;
          current.title = t;
          current.q = t;
          title = t;
          if (got.pic) { coverPic = String(got.pic).replace(/^http:/i, 'https:'); current.pic = coverPic; }
          if (got.owner && got.owner.name) current.by = String(got.owner.name);
          if (got.desc) current.desc = String(got.desc).replace(/\s+/g, ' ').trim().slice(0, 200);
          recordWebVisit(current);
          if (Number(got.duration)) duration = Number(got.duration);
          if (Array.isArray(got.pages) && got.pages.length) watchPages = got.pages.slice();
          paintPagesButtons();
          saveUi();
          const h = document.querySelector('.web-host');
          if (h) h.textContent = t;
          const b = document.querySelector('.watch-head b');
          if (b) b.textContent = t;
        });
      }

      function onWatchChannelMsg(e) {
        if (sendChannel === 'chat') return;
        const t = currentChannelThread();
        const d = e && e.detail;
        if (!t || !d || d.id !== t.id) return;
        renderMsgs();
      }
      window.addEventListener('yanio:contact-message', onWatchChannelMsg);
      watchStops.push(function () { window.removeEventListener('yanio:contact-message', onWatchChannelMsg); });
      if (!REDUCED) watchLater(ambient, 2600);
      const wd = setInterval(function () {
        if (!document.querySelector('#dm-layer') || (H.panel && H.panel.hidden)) { clearInterval(wd); watchStop(); }
      }, 1200);
      watchStops.push(function () { clearInterval(wd); });
    }

    function renderPage(st) {
      watchStop();
      showHero(false);
      recordWebVisit(st);
      const biliHost = /(^|\.)bilibili\.com$/i.test(hostOf(st.url)) || /(^|\.)b23\.tv$/i.test(hostOf(st.url));
      const biliDesktopWarn = biliHost && !isMobileBrowser() && !st.forceMobile;
      out.innerHTML =
        '<div class="web-top">' +
          '<button class="web-back" id="b-back" type="button">' + icon('back') + '<span>' + esc(backLabel()) + '</span></button>' +
          '<span class="web-host" title="' + esc(st.url) + '">' + esc(hostOf(st.url)) + '</span>' +
          '<div class="web-tools">' +
            (biliHost ? '<button class="web-share bili-home-btn" id="b-bili-home" type="button" aria-label="回到 B 站首页">B 站首页</button>' : '') +
            '<button class="web-icon web-save" id="b-save" type="button" aria-label="加入稍后再看" title="加入稍后再看">' + icon('star') + '</button>' +
            '<button class="web-icon" id="b-reload" type="button" aria-label="重新载入" title="重新载入">' + icon('reload') + '</button>' +
            '<a class="web-icon" href="' + esc(st.url) + '" target="_blank" rel="noopener noreferrer" aria-label="在新标签打开" title="新标签">' + icon('open') + '</a>' +
            '<button class="web-share" id="b-share" type="button" aria-label="把这条发给 TA">' + icon('share') + '<span>发给 TA</span></button>' +
          '</div>' +
        '</div>' +
        (biliDesktopWarn
          ? '<div class="bili-ua-warn"><span>检测到桌面版 UA，B 站页面会显示电脑版，手机框里可能不好用。</span>' +
            '<button type="button" id="b-bili-uatab">新标签手机版</button></div>'
          : '') +
        '<div class="web-stage">' +
          '<div class="web-screen">' +
            '<div class="web-load" id="b-load"><i class="web-spin"></i><b>正在打开网页…</b></div>' +
            /* 不给 allow-downloads：不少分享页（如 xhslink.com）在移动端会直接拉 APK，沙箱里下载会被浏览器拦掉，只留页面本身 */
            '<iframe class="web-frame" id="b-frame" src="' + esc(st.url) + '" title="' + esc(st.q || st.title || hostOf(st.url)) + '" loading="eager" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-presentation"></iframe>' +
            '<div class="web-fail" id="b-fail" hidden>' +
              '<button type="button" class="web-fail-x" id="b-fail-x" aria-label="关闭提示">×</button>' +
              '<b>这个页面没能嵌进站内</b>' +
              '<p>网站可能禁止被嵌套，或者网络太慢。</p>' +
              '<div class="web-fail-acts">' +
                '<button type="button" id="b-fail-tab">新标签打开</button>' +
                '<button type="button" id="b-fail-copy">复制链接</button>' +
                '<button type="button" id="b-fail-retry">重试</button>' +
              '</div>' +
            '</div>' +
            '<button class="web-help" id="b-help" type="button" hidden>打不开？</button>' +
            '<button class="web-float-close" id="b-float-close" type="button" aria-label="关闭网页" title="关闭网页，回到搜索记录">×</button>' +
          '</div>' +
          '<p class="web-note">' + esc(st.note || '结果直接开在站内 · 个别网站不允许被嵌进来，打不开时点右上角「新标签」') + '</p>' +
        '</div>';

      const frame = $('#b-frame', out), load = $('#b-load', out), fail = $('#b-fail', out), help = $('#b-help', out);
      let hidden = false;
      let failTimer = 0;
      let helpTimer = 0;
      function showHelpSoon(ms) {
        clearTimeout(helpTimer);
        helpTimer = setTimeout(function () {
          if (!frame.isConnected || !help) return;
          if (fail && !fail.hidden) return;
          help.hidden = false;
        }, ms);
      }
      function loaded() {
        if (hidden) return;
        hidden = true;
        clearTimeout(failTimer);
        if (load) load.classList.add('gone');
        if (fail) fail.hidden = true;
        showHelpSoon(700);
      }
      function showFail() {
        if (hidden || !frame.isConnected) return;
        if (load) load.classList.add('gone');
        if (fail) fail.hidden = false;
        if (help) help.hidden = true;
      }
      frame.addEventListener('load', () => setTimeout(loaded, 200));
      failTimer = setTimeout(showFail, 9000);
      showHelpSoon(1800);

      $('#b-back', out).addEventListener('click', goBack);
      bindSaveButton($('#b-save', out), st);
      const biliHomeBtn = $('#b-bili-home', out);
      if (biliHomeBtn) biliHomeBtn.addEventListener('click', function () {
        if (!isMobileBrowser()) { biliMobileUaHelp('https://m.bilibili.com/'); return; }
        page({ q: '哔哩哔哩', url: 'https://m.bilibili.com/', search: false, note: 'B 站手机网页版直接在站内打开；登录 / 播放权限由 B 站页面决定' });
      });
      const biliUaTab = $('#b-bili-uatab', out);
      if (biliUaTab) biliUaTab.addEventListener('click', function () {
        try { window.open(biliHost ? 'https://m.bilibili.com/' : 'https://m.bilibili.com/', '_blank', 'noopener,noreferrer'); } catch (e) {}
      });
      function reloadPage() {
        hidden = false;
        clearTimeout(failTimer);
        clearTimeout(helpTimer);
        if (load) load.classList.remove('gone');
        if (fail) fail.hidden = true;
        if (help) help.hidden = true;
        failTimer = setTimeout(showFail, 9000);
        showHelpSoon(1800);
        frame.src = st.url;
      }
      $('#b-reload', out).addEventListener('click', reloadPage);
      const failTab = $('#b-fail-tab', out);
      if (failTab) failTab.addEventListener('click', function () {
        try { window.open(st.url, '_blank', 'noopener,noreferrer'); } catch (e) {}
      });
      const failCopy = $('#b-fail-copy', out);
      if (failCopy) failCopy.addEventListener('click', function () { copyLinkText(st.url); });
      const failRetry = $('#b-fail-retry', out);
      if (failRetry) failRetry.addEventListener('click', reloadPage);
      const failX = $('#b-fail-x', out);
      if (failX) failX.addEventListener('click', function () {
        if (fail) fail.hidden = true;
        if (help) help.hidden = false;
      });
      if (help) help.addEventListener('click', function () {
        if (fail) fail.hidden = false;
        help.hidden = true;
      });
      $('#b-share', out).addEventListener('click', () => shareSheet(st));
      const floatClose = $('#b-float-close', out);
      if (floatClose) floatClose.addEventListener('click', goBack);
    }

    $('#b-go', el).addEventListener('click', () => search());
    const biliGo = $('#b-bili', el);
    if (biliGo) biliGo.addEventListener('click', function () {
      if (POV) { if (H.toast) H.toast('联系人手机浏览器里只看本机搜索记录'); return; }
      if (!isMobileBrowser()) { biliMobileUaHelp('https://m.bilibili.com/'); return; }
      page({
        q: '哔哩哔哩',
        url: 'https://m.bilibili.com/',
        search: false,
        note: 'B 站手机网页版直接在站内打开；登录 / 播放权限由 B 站页面决定'
      });
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
    if (pendingUrl) {
      const u = pendingUrl;
      pendingUrl = '';
      browserNav = { stack: [], view: { kind: 'history' } };
      q.value = u;
      search(u);
    } else if (browserNav.view && browserNav.view.kind !== 'history') {
      renderView(browserNav.view);
    } else {
      goHistoryRoot();
    }
  }

  /* 站内别处要「打开这个网址」时走这里（链接卡是第一个用户） */
  H.openUrl = function (url) {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return;
    browserNav = null;
    pendingUrl = u;
    H.openApp('browser');
  };

  H.register('browser', { title: '浏览器', build: buildBrowser });
})();
