/* yanio · 收藏（共享配置 + 短信 / 私信 / 动态自动标星）
   配置读 yanio.reply.v1 的 fav 段（桌面设置 → 查岗 → 收藏）：
     on           总开关
     msgMinePct   联系人收藏我发的消息（聊天 / 短信 / 私信）
     msgSelfPct   联系人收藏自己发的消息
     postMinePct  联系人收藏我发的动态
     postSelfPct  联系人收藏自己发的动态
   聊天消息的定时标星在 src/chat/favorites.js（同一套概率）；
   短信 / 私信 / 动态由这里定时扫描 yanio.glass.home.v1：
     taFav     联系人收藏我发的（用户发出）
     taSelfFav 联系人收藏自己发的（联系人发出）
     动态按 m.by 区分：有 by 是联系人发的，没有 by 是用户发的
   是否收藏、多久后收藏由消息内容算出（同一份数据每次刷新结果一致）。 */
(function () {
  "use strict";

  const HOME_KEY = 'yanio.glass.home.v1';
  const DEFAULTS = { on: true, msgMinePct: 55, msgSelfPct: 12, postMinePct: 40, postSelfPct: 10 };
  const MIN_MSG = 20 * 1000;
  const MAX_MSG = 4 * 60 * 1000;
  const MIN_POST = 30 * 1000;
  const MAX_POST = 6 * 60 * 1000;

  function num(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }
  /* 收藏定时扫描会按消息 / 动态反复问配置（一次扫描可能几百次），不能每次都走
     Y.reply.load（整份 JSON.parse + 全字段归一化）；直接按原始串缓存 fav 段，写入后自动失效。 */
  const REPLY_KEY = 'yanio.reply.v1';
  let favCfgCache = null;
  function activeContactId() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    try {
      if (window.Home && window.Home.contacts && window.Home.contacts.activeId) return String(window.Home.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function cfg(cid) {
    try {
      const id = String(cid || activeContactId() || 'ta');
      let raw = '';
      try { raw = localStorage.getItem(REPLY_KEY) || ''; } catch (e) { raw = ''; }
      if (!favCfgCache || favCfgCache.raw !== raw) favCfgCache = { raw: raw, byCid: Object.create(null) };
      if (Object.prototype.hasOwnProperty.call(favCfgCache.byCid, id)) return favCfgCache.byCid[id];
      let doc = null;
      if (raw) { try { doc = JSON.parse(raw); } catch (e) { doc = null; } }
      let src = doc;
      if (id !== 'ta') {
        const map = doc && doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : null;
        src = map && map[id] ? map[id] : null;
      }
      const rawFav = (src && src.fav && typeof src.fav === 'object') ? src.fav : {};
      const out = {
        on: rawFav.on == null ? DEFAULTS.on : !!rawFav.on,
        msgMinePct: num(rawFav.msgMinePct, DEFAULTS.msgMinePct, 0, 100),
        msgSelfPct: num(rawFav.msgSelfPct, DEFAULTS.msgSelfPct, 0, 100),
        postMinePct: num(rawFav.postMinePct, DEFAULTS.postMinePct, 0, 100),
        postSelfPct: num(rawFav.postSelfPct, DEFAULTS.postSelfPct, 0, 100)
      };
      favCfgCache.byCid[id] = out;
      return out;
    } catch (e) {
      return {
        on: DEFAULTS.on, msgMinePct: DEFAULTS.msgMinePct, msgSelfPct: DEFAULTS.msgSelfPct,
        postMinePct: DEFAULTS.postMinePct, postSelfPct: DEFAULTS.postSelfPct
      };
    }
  }

  function hash32(str) {
    const s = String(str || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function delayOf(key, min, max) {
    const j = hash32(key + '|when') % 1000;
    return min + Math.floor(j / 1000 * (max - min));
  }
  function textMsg(m) {
    if (!m) return '';
    const k = m.kind || 'text';
    if (k !== 'text' && k !== 'emoji' && k !== 'card') return '';
    return String(m.text == null ? '' : m.text).trim();
  }
  function msgKey(threadId, m, idx) {
    if (m && m.id) return 'id:' + String(m.id);
    return String(threadId || '') + '|' + (m && m.from) + '|' + (Number(m && m.at) || 0) + '|' + textMsg(m) + '|' + idx;
  }

  function homeRef() {
    try {
      if (window.Home && window.Home.S && typeof window.Home.save === 'function') return window.Home;
      if (window.YanioPhoneHome && window.YanioPhoneHome.S && typeof window.YanioPhoneHome.save === 'function') return window.YanioPhoneHome;
    } catch (e) {}
    return null;
  }
  function readHomeRaw() {
    try {
      const d = JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
      return (d && typeof d === 'object') ? d : null;
    } catch (e) { return null; }
  }

  /* 扫一遍 home 数据：只补还没标星的，到点才写；返回改了没有 */
  function scan() {
    const ref = homeRef();
    const doc = ref ? ref.S : readHomeRaw();
    if (!doc || typeof doc !== 'object') return false;
    const now = Date.now();
    let changed = false;

    /* 短信 + 私信：from:'me' 是用户发出，from:'them' 是联系人发出 */
    if (Array.isArray(doc.sms)) {
      doc.sms.forEach(function (t) {
        if (!t || !Array.isArray(t.msgs)) return;
        /* 只看和联系人的会话（sms-<id> / dm-<id>），别把旧示例短信也算进来 */
        const tm = /^(sms|dm)-(.+)$/.exec(String(t.id || ''));
        if (!tm) return;
        const c = cfg(tm[1] || undefined);
        if (!c.on) return;
        t.msgs.forEach(function (m, idx) {
          if (!m || !textMsg(m)) return;
          const at = Number(m.at) || 0;
          if (!at) return;
          /* 只给最近一天的对话补标星，避免一打开就把旧短信全部刷满 */
          if (now - at > 24 * 3600e3) return;
          const contactOwn = m.from !== 'me';
          const field = contactOwn ? 'taSelfFav' : 'taFav';
          if (m[field]) return;
          /* 旧版只写 taFav：联系人自己发的旧收藏算「收藏自己」，不再重复补一颗 */
          if (contactOwn && m.taFav) return;
          const pct = contactOwn ? c.msgSelfPct : c.msgMinePct;
          const key = msgKey(t.id, m, idx);
          const seed = hash32(key + '|fav');
          if (seed % 100 >= pct) return;
          const due = at + delayOf(key, MIN_MSG, MAX_MSG);
          if (due > now) return;
          m[field] = due;
          changed = true;
        });
      });
    }

    /* 动态：有 by 是联系人自己发的，没有 by 是用户发的。
       联系人自己的动态只由本人收藏；我的动态由每位联系人各自按自己的配置独立掷概率，
       存 taFavByContact.<charId>（默认联系人兼容旧 taFav）。 */
    if (Array.isArray(doc.moments)) {
      const C = window.Y && window.Y.contacts;
      let contactIds = [];
      try { contactIds = (C && C.list) ? C.list().map(function (x) { return x && x.id; }).filter(Boolean) : []; } catch (e) { contactIds = []; }
      if (!contactIds.length) contactIds = ['ta'];
      doc.moments.forEach(function (m) {
        if (!m) return;
        if (!String(m.text || '').trim() && !m.photo && !m.shot) return;
        const at = Number(m.at) || 0;
        if (!at) return;
        /* 只给最近一周的动态补标星 */
        if (now - at > 7 * 86400e3) return;
        const contactOwn = !!m.by;
        if (contactOwn) {
          let cid = m.byId ? String(m.byId) : '';
          if (!cid) {
            /* 旧动态没有 byId：名字唯一才认；同名多联系人归默认（列表首位），不能拿当前 active 联系人顶替 */
            const nm = String(m.by || '').trim();
            let hits = [];
            if (nm && C && typeof C.list === 'function') {
              try {
                hits = (C.list() || []).filter(function (x) {
                  return x && x.id && (String(x.name || '') === nm || (C.name && String(C.name(x.id, 'sms') || '') === nm));
                });
              } catch (e) { hits = []; }
            }
            const defId = contactIds[0] || 'ta';
            if (hits.length === 1) cid = String(hits[0].id);
            else if (hits.length > 1) cid = hits.some(function (x) { return String(x.id) === defId; }) ? defId : defId;
            else cid = defId;
          }
          const c = cfg(cid);
          if (!c.on) return;
          if (m.taSelfFav || m.taFav) return;
          const key = 'post|' + (m.id ? String(m.id) : (at + '|' + String(m.text || ''))) + '|self';
          if (hash32(key + '|fav') % 100 >= c.postSelfPct) return;
          const due = at + delayOf(key, MIN_POST, MAX_POST);
          if (due > now) return;
          m.taSelfFav = due;
          changed = true;
          return;
        }
        contactIds.forEach(function (cid) {
          const c = cfg(cid);
          if (!c.on) return;
          const map = m.taFavByContact && typeof m.taFavByContact === 'object' ? m.taFavByContact : null;
          if (map && map[cid]) return;
          if (cid === 'ta' && m.taFav) return;
          const key = 'post|' + (m.id ? String(m.id) : (at + '|' + String(m.text || ''))) + '|' + cid;
          if (hash32(key + '|fav') % 100 >= c.postMinePct) return;
          const due = at + delayOf(key, MIN_POST, MAX_POST);
          if (due > now) return;
          if (!m.taFavByContact || typeof m.taFavByContact !== 'object') m.taFavByContact = {};
          m.taFavByContact[cid] = due;
          if (cid === 'ta') m.taFav = due;
          changed = true;
        });
      });
    }

    if (!changed) return false;
    try {
      if (ref && ref.save) ref.save();
      else localStorage.setItem(HOME_KEY, JSON.stringify(doc));
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:fav-updated', { detail: { at: now } })); } catch (e) {}
    return true;
  }

  let handle = 0;
  function start() {
    if (handle) return;
    setTimeout(function () { try { scan(); } catch (e) {} }, 1400);
    handle = setInterval(function () { try { scan(); } catch (e) {} }, 15000);
    window.addEventListener('focus', function () { try { scan(); } catch (e) {} });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { try { scan(); } catch (e) {} }
    });
  }

  window.Y = window.Y || {};
  window.Y.fav = {
    HOME_KEY: HOME_KEY,
    DEFAULTS: JSON.parse(JSON.stringify(DEFAULTS)),
    cfg: cfg,
    hash32: hash32,
    textMsg: textMsg,
    scan: scan,
    start: start
  };
  start();
})();
