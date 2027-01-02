/* yanio · 七个聊天框的本地模拟通话
   和桌面底栏「通话」不是一套：不扣话费、不占麦、不开摄像头、不拦普通切页；
   参考言字卡 / 序字卡的通话设计：
   - 七个聊天框各用自己的主题铺满当前聊天屏：通话方式居中选卡、全屏呼叫 / 来电 / 接通页，
     语音圆牌呼吸环 + 大字计时 + 双行字幕，视频相纸框 + 我的小相片 + 表情记录；
   - 按设置概率掷四档结局（默认 2~5 秒后接通 60 / 拒绝 15 / 未接 15 / 忙线 10）；
   - 独立挂机小框（可拖动、可跨页挂着、位置持久化）：接通 / 呼叫中显示头像、名字、状态与计时，
     未接来电直接在框上接听 / 拒绝；长按切换卡片 / 胶囊样式与 小 / 中 / 大 尺寸，菜单里可挂断；
   - 结束写回对应会话系统行，同时记入桌面通话记录（S.calls，可回看字幕 / 统计 / 日历）；
   - 刷新续话（接通中的小框恢复）、异常收口、返回键保护、焦点与 aria 提示；
   - 设置存 yanio.chatcall.v1，可在 设置 → 通话 按全局 + 联系人单独覆盖。
   对外：window.YanioChatCall = { start, choose, incoming, end, expand, minimize, active, busy,
     config, setDefaultConfig, setContactConfig, setOverride, resetContactConfig, hasOverride,
     miniPrefs, setMiniPrefs, registerLogger, registerRing } */
(function () {
  "use strict";

  var APPS = { chat: 1, sms: 1, dm: 1, qchat: 1, vchat: 1, tchat: 1, music: 1 };
  var APP_ACCOUNT = { chat: 'chat', sms: 'sms', dm: 'moments', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: 'music' };
  var CFG_KEY = 'yanio.chatcall.v1';
  var LIVE_KEY = 'yanio.chatcall.live';
  var SEEN_KEY = 'yanio.chatcall.seen';
  var CFG_DEFAULT = {
    answerPct: 60, rejectPct: 15, missPct: 15, busyPct: 10,
    ringMin: 2, ringMax: 5,
    incomingOn: true, incomingPct: 30,
    incomingMin: 10, incomingMax: 30,
    incomingRingMin: 8, incomingRingMax: 15
  };
  var RESUME_MAX_MS = 30 * 60 * 1000;
  var SETTLE_MAX_MS = 12 * 3600 * 1000;
  var HEARTBEAT_MS = 5000;
  var BAD_HOLD_MS = 1300;
  var MINI_STYLES = { card: 1, pill: 1 };
  var MINI_SIZES = { s: 1, m: 1, l: 1 };
  var MINI_HOLD_MS = 480;
  var EXPRS = ['😌', '🙂', '😊', '🥰', '😗', '🤭', '😴', '😇', '😏', '🥺'];

  var ICON_PHONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16.9v2.6a2 2 0 0 1-2.2 2 19.4 19.4 0 0 1-8.4-3 19 19 0 0 1-5.9-5.9 19.4 19.4 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.6a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_HANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) rotate(135) scale(.72) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16.9v2.6a2 2 0 0 1-2.2 2 19.4 19.4 0 0 1-8.4-3 19 19 0 0 1-5.9-5.9 19.4 19.4 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.6a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></g></svg>';
  var ICON_MIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 13h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var ICON_VIDEO = '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) scale(1.08) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="1.667" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3"/></g></svg>';

  var loggers = {};
  var pendingLogs = [];
  var ringHooks = {};
  var activeRingApp = '';
  var call = null;
  var layer = null;
  var miniLayer = null;
  var layerBound = false;
  var miniBound = false;
  var syncTimer = 0;
  var exprTimer = 0;
  var subTimer = 0;
  var chooseEl = null;
  var miniPos = null;
  var drag = null;
  var miniHold = 0;
  var miniHoldFired = false;
  var miniMenu = null;
  var suppressClickUntil = 0;
  var lastHeartbeat = 0;
  var historyArmed = false;
  var suppressHistoryBack = false;
  var lastFocus = null;
  var nextIncomingAt = 0;

  function rand(a, b) { return a + Math.random() * Math.max(0, b - a); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  /* 头像可能存媒体库 mref 引用：展示前换成 blob:/data: 地址（口径同 contacts.resolveAva）。
     不解析的话 <img src="mref:..."> 任何机型都加载不出来——小头像还是 dataURL 看不出来，
     大头像（>2KB 自动进媒体库）就「自己这边的头像显示不出来」。 */
  function displaySrc(v) {
    var s = typeof v === 'string' ? v : '';
    if (!s) return '';
    if (s.indexOf('mref:') === 0) {
      try {
        var M = window.Y && window.Y.store && window.Y.store.media;
        if (M) {
          var u = M.src ? (M.src(s) || '') : '';
          if (u) return u;
          var raw = M.raw ? (M.raw(s) || '') : '';
          if (raw && /^data:image\//i.test(raw)) return raw;
        }
      } catch (e) {}
      return '';
    }
    return /^(?:data:image\/|blob:|https?:\/\/|\/|\.\/|assets\/)/i.test(s) ? s : '';
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    if (sec >= 3600) return Math.floor(sec / 3600) + ':' + pad(Math.floor((sec % 3600) / 60)) + ':' + pad(sec % 60);
    return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }
  function safeToast(text) {
    try {
      var HH = hostHome();
      if (HH && typeof HH.toast === 'function') { HH.toast(text); return; }
    } catch (e) {}
    try {
      if (window.Y && window.Y.util && typeof window.Y.util.toast === 'function') { window.Y.util.toast(text); return; }
    } catch (e) {}
  }
  function contacts() {
    try { return (window.Y && window.Y.contacts) || null; } catch (e) { return null; }
  }
  /* 手机 iframe 的 window.Home 后面会被相机宿主覆盖，原生页宿主固定从 YanioPhoneHome 取 */
  function hostHome() {
    try { if (window.YanioPhoneHome && window.YanioPhoneHome.pov === 'ta') return window.YanioPhoneHome; } catch (e) {}
    try { return window.Home || null; } catch (e) { return null; }
  }
  /* 联系人手机视角（phone-host 注入 H.pov='ta'）：对面是用户，机主是联系人 */
  function isPov() {
    try {
      var H = hostHome();
      return !!(H && H.pov === 'ta');
    } catch (e) { return false; }
  }
  function povUser() {
    try {
      var ID = window.Y && window.Y.store && window.Y.store.identity;
      var v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      var n = v && v.me ? String(v.me).trim() : '';
      if (!n || n === '我' || n === '序') n = '用户';
      return { name: n.slice(0, 32), avatar: v ? displaySrc(v.meAvatar || v.meAvatarRef || '') : '' };
    } catch (e) { return { name: '用户', avatar: '' }; }
  }
  function povOwnerAvatar() {
    try {
      var ID = window.Y && window.Y.store && window.Y.store.identity;
      var C = contacts();
      var id = C && typeof C.activeId === 'function' ? String(C.activeId() || '') : 'ta';
      if (C && typeof C.avatarSrc === 'function') { var av = C.avatarSrc(id); if (av) return av; }
      var v = ID && typeof ID.get === 'function' ? ID.get('chat', id) : null;
      if (v && v.peerAvatar) return displaySrc(v.peerAvatar);
    } catch (e) {}
    return '';
  }
  function resolveContact(cid, app, fallbackName) {
    if (isPov()) {
      var u = povUser();
      return { name: String(fallbackName || u.name || '用户').trim().slice(0, 32) || '用户', avatar: u.avatar || '' };
    }
    var C = contacts();
    var name = '', avatar = '';
    try {
      if (C && typeof C.name === 'function') name = C.name(cid, APP_ACCOUNT[app] || app) || '';
      if (!name && fallbackName) name = String(fallbackName);
      if (C && typeof C.avatarSrc === 'function') avatar = C.avatarSrc(cid) || '';
    } catch (e) {}
    name = String(name || fallbackName || '联系人').trim().slice(0, 32) || '联系人';
    return { name: name, avatar: avatar };
  }
  function appDark(app) {
    try {
      if (app === 'dm') {
        var raw = JSON.parse(localStorage.getItem('yanio.x.ui.v1') || '{}');
        if (raw && raw.theme === 'dark') return true;
      }
      if (app === 'vchat') {
        var vc = JSON.parse(localStorage.getItem('yanio.vchat.v1') || '{}');
        var dark = vc && vc.look && vc.look.dark;
        if (dark === 'on') return true;
      }
    } catch (e) {}
    try { return document.body.classList.contains('night') || document.documentElement.classList.contains('night'); } catch (e) { return false; }
  }
  function myAvatar() {
    if (isPov()) return povOwnerAvatar();
    try {
      var st = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || '{}');
      var av = st && typeof st.meAvatar === 'string' ? st.meAvatar : '';
      if (av) return displaySrc(av);
    } catch (e) {}
    return '';
  }
  function avatarHtml(c, cls) {
    var av = c && c.avatar ? displaySrc(c.avatar) : '';
    var initial = esc(String((c && c.name) || '联').slice(0, 1));
    if (av) return '<span class="' + cls + ' has-img"><img src="' + esc(av) + '" alt="" draggable="false"></span>';
    return '<span class="' + cls + '">' + initial + '</span>';
  }
  function readJson(storage, key) {
    try { return JSON.parse(storage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function writeJson(storage, key, obj) {
    try { storage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  /* ---------------- 通话设置（全局默认 + 按联系人覆盖） ---------------- */
  function clampNum(v, def, min, max, digits) {
    var n = Number(v);
    if (!isFinite(n)) n = def;
    n = Math.max(min, Math.min(max, n));
    if (digits === 0) return Math.round(n);
    var p = Math.pow(10, digits == null ? 1 : digits);
    return Math.round(n * p) / p;
  }
  function normCfg(raw, base) {
    var o = Object.assign({}, CFG_DEFAULT, base || {}, (raw && typeof raw === 'object') ? raw : {});
    var out = {
      answerPct: clampNum(o.answerPct, CFG_DEFAULT.answerPct, 0, 100, 0),
      rejectPct: clampNum(o.rejectPct, CFG_DEFAULT.rejectPct, 0, 100, 0),
      missPct: clampNum(o.missPct, CFG_DEFAULT.missPct, 0, 100, 0),
      busyPct: clampNum(o.busyPct, CFG_DEFAULT.busyPct, 0, 100, 0),
      ringMin: clampNum(o.ringMin, CFG_DEFAULT.ringMin, 0.5, 60, 1),
      ringMax: clampNum(o.ringMax, CFG_DEFAULT.ringMax, 0.5, 60, 1),
      incomingOn: o.incomingOn !== false,
      incomingPct: clampNum(o.incomingPct, CFG_DEFAULT.incomingPct, 0, 100, 0),
      incomingMin: clampNum(o.incomingMin, CFG_DEFAULT.incomingMin, 1, 1440, 0),
      incomingMax: clampNum(o.incomingMax, CFG_DEFAULT.incomingMax, 1, 1440, 0),
      incomingRingMin: clampNum(o.incomingRingMin, CFG_DEFAULT.incomingRingMin, 2, 120, 0),
      incomingRingMax: clampNum(o.incomingRingMax, CFG_DEFAULT.incomingRingMax, 2, 120, 0)
    };
    if (out.ringMax < out.ringMin) out.ringMax = out.ringMin;
    if (out.incomingMax < out.incomingMin) out.incomingMax = out.incomingMin;
    if (out.incomingRingMax < out.incomingRingMin) out.incomingRingMax = out.incomingRingMin;
    if (out.answerPct + out.rejectPct + out.missPct + out.busyPct <= 0) {
      out.answerPct = CFG_DEFAULT.answerPct; out.rejectPct = CFG_DEFAULT.rejectPct;
      out.missPct = CFG_DEFAULT.missPct; out.busyPct = CFG_DEFAULT.busyPct;
    }
    return out;
  }
  function readCfgDoc() {
    var raw = readJson(localStorage, CFG_KEY);
    if (!raw || typeof raw !== 'object') raw = {};
    if (!raw.v) raw.v = 1;
    if (!raw.def || typeof raw.def !== 'object') raw.def = {};
    if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
    return raw;
  }
  function writeCfgDoc(doc) {
    return writeJson(localStorage, CFG_KEY, doc);
  }
  function getConfig(cid) {
    var doc = readCfgDoc();
    var d = normCfg(doc.def);
    if (cid && doc.byContact[cid] && typeof doc.byContact[cid] === 'object') return normCfg(doc.byContact[cid], d);
    return d;
  }
  function setDefaultConfig(patch) {
    var doc = readCfgDoc();
    doc.def = normCfg(Object.assign({}, doc.def, patch || {}));
    writeCfgDoc(doc);
    return getConfig('');
  }
  function hasOverride(cid) {
    if (!cid) return false;
    var doc = readCfgDoc();
    return !!(doc.byContact[cid] && typeof doc.byContact[cid] === 'object');
  }
  function setOverride(cid, on) {
    if (!cid) return false;
    var doc = readCfgDoc();
    if (on) {
      if (!doc.byContact[cid]) doc.byContact[cid] = getConfig('');
    } else {
      delete doc.byContact[cid];
    }
    writeCfgDoc(doc);
    return !!doc.byContact[cid];
  }
  function setContactConfig(cid, patch) {
    if (!cid) return setDefaultConfig(patch);
    var doc = readCfgDoc();
    var base = getConfig('');
    var cur = doc.byContact[cid] && typeof doc.byContact[cid] === 'object' ? normCfg(doc.byContact[cid], base) : base;
    doc.byContact[cid] = normCfg(Object.assign({}, cur, patch || {}), base);
    writeCfgDoc(doc);
    return normCfg(doc.byContact[cid], base);
  }
  function resetContactConfig(cid) {
    if (!cid) return;
    var doc = readCfgDoc();
    delete doc.byContact[cid];
    writeCfgDoc(doc);
  }
  function saveMiniPos(pos) {
    if (!pos || !isFinite(pos.x) || !isFinite(pos.y)) return;
    var doc = readCfgDoc();
    doc.miniPos = { x: Math.round(pos.x), y: Math.round(pos.y) };
    writeCfgDoc(doc);
  }
  function loadMiniPos() {
    var doc = readCfgDoc();
    var p = doc.miniPos;
    if (p && isFinite(p.x) && isFinite(p.y)) return { x: Number(p.x), y: Number(p.y) };
    return null;
  }
  function getMiniPrefs() {
    var doc = readCfgDoc();
    return {
      style: MINI_STYLES[doc.miniStyle] ? doc.miniStyle : 'card',
      size: MINI_SIZES[doc.miniSize] ? doc.miniSize : 'm'
    };
  }
  function setMiniPrefs(patch) {
    var doc = readCfgDoc();
    var cur = getMiniPrefs();
    var next = Object.assign({}, cur, patch || {});
    doc.miniStyle = MINI_STYLES[next.style] ? next.style : cur.style;
    doc.miniSize = MINI_SIZES[next.size] ? next.size : cur.size;
    writeCfgDoc(doc);
    return getMiniPrefs();
  }

  /* ---------------- 当前屏幕范围（主聊天 / 手机 iframe / 桌面手机框） ---------------- */
  function activeScreenInfo() {
    try {
      var vc = document.getElementById('view-chat');
      var cf = document.getElementById('chat-frame');
      if (vc && !vc.hidden && cf && cf.contentDocument) {
        var app = cf.contentDocument.querySelector('.app');
        if (app) {
          var ar = app.getBoundingClientRect();
          if (ar && ar.width > 0 && ar.height > 0) return { rect: ar, el: app };
        }
      }
      var vp = document.getElementById('view-phone');
      var pf = document.getElementById('phone-frame');
      if (vp && !vp.hidden && pf && pf.contentDocument) {
        var ps = pf.contentDocument.querySelector('.phone-screen');
        if (ps) {
          var pr = ps.getBoundingClientRect();
          if (pr && pr.width > 0 && pr.height > 0) return { rect: pr, el: ps };
        }
      }
    } catch (e) {}
    var home = document.getElementById('home');
    if (home) {
      var hr = home.getBoundingClientRect();
      if (hr && hr.width > 0 && hr.height > 0) return { rect: hr, el: home };
    }
    return { rect: { left: 0, top: 0, width: window.innerWidth || 390, height: window.innerHeight || 844 }, el: null };
  }
  function rectOf(r) {
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.left + r.width, bottom: r.top + r.height };
  }
  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.getElementById('chatCallLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'chatCallLayer';
      layer.className = 'cc-layer cc-tone';
      layer.hidden = true;
      document.body.appendChild(layer);
    }
    if (!layerBound) {
      layerBound = true;
      layer.addEventListener('click', onLayerClick);
      layer.addEventListener('pointerdown', onLayerPointerDown);
    }
    return layer;
  }
  function ensureMiniLayer() {
    if (miniLayer && miniLayer.isConnected) return miniLayer;
    miniLayer = document.getElementById('chatCallMini');
    if (!miniLayer) {
      miniLayer = document.createElement('div');
      miniLayer.id = 'chatCallMini';
      miniLayer.className = 'cc-mini-layer cc-tone';
      miniLayer.hidden = true;
      document.body.appendChild(miniLayer);
    }
    if (!miniBound) {
      miniBound = true;
      miniLayer.addEventListener('click', onLayerClick);
      miniLayer.addEventListener('pointerdown', onLayerPointerDown);
      if (!window.PointerEvent) {
        miniLayer.addEventListener('touchstart', onMiniTouchStart, { passive: true });
        miniLayer.addEventListener('mousedown', onMiniMouseDown, false);
      }
    }
    return miniLayer;
  }
  function placeBox(el, info) {
    if (!el) return;
    var r = rectOf(info.rect);
    var st = el.style;
    st.left = Math.round(r.left) + 'px';
    st.top = Math.round(r.top) + 'px';
    st.width = Math.round(r.width) + 'px';
    st.height = Math.round(r.height) + 'px';
    var radius = '0px';
    try {
      if (info.el && window.getComputedStyle) radius = window.getComputedStyle(info.el).borderRadius || '0px';
    } catch (e) {}
    st.borderRadius = radius;
    el.dataset.ccApp = call.app;
    el.dataset.ccDark = appDark(call.app) ? '1' : '0';
  }
  function syncBox() {
    if (!call) return;
    var info = activeScreenInfo();
    if (call.minimized) {
      placeBox(ensureMiniLayer(), info);
      clampMini();
    } else {
      placeBox(ensureLayer(), info);
    }
  }
  function clampMini() {
    if (!miniLayer || !call || !call.minimized) return;
    var mini = miniLayer.querySelector('.cc-mini');
    if (!mini) return;
    var W = miniLayer.clientWidth || 390, H = miniLayer.clientHeight || 844;
    var w = mini.offsetWidth || 200, h = mini.offsetHeight || 58;
    if (!miniPos) miniPos = loadMiniPos() || { x: Math.max(8, W - w - 12), y: Math.max(72, H - h - 116) };
    miniPos.x = Math.max(8, Math.min(Math.max(8, W - w - 8), miniPos.x));
    miniPos.y = Math.max(8, Math.min(Math.max(8, H - h - 8), miniPos.y));
    mini.style.left = Math.round(miniPos.x) + 'px';
    mini.style.top = Math.round(miniPos.y) + 'px';
  }

  /* ---------------- 来电 / 呼叫声音 ---------------- */
  function ringSound(video) {
    var app = call && call.app;
    var hook = app && ringHooks[app];
    if (hook && typeof hook.start === 'function') {
      try {
        if (hook.start(!!video) !== false) { activeRingApp = app; return; }
      } catch (e) {}
    }
    activeRingApp = '';
    try {
      if (window.YanioSystem && typeof window.YanioSystem.ringStart === 'function') window.YanioSystem.ringStart(!!video);
    } catch (e) {}
  }
  function stopRingSound() {
    if (activeRingApp && ringHooks[activeRingApp] && typeof ringHooks[activeRingApp].stop === 'function') {
      try { ringHooks[activeRingApp].stop(); } catch (e) {}
    }
    activeRingApp = '';
    try {
      if (window.YanioSystem && typeof window.YanioSystem.ringStop === 'function') window.YanioSystem.ringStop();
    } catch (e) {}
  }

  /* ---------------- 状态文字 / 结局 ---------------- */
  function pickOutcome(cfg) {
    cfg = cfg || CFG_DEFAULT;
    var w = [['answer', cfg.answerPct], ['reject', cfg.rejectPct], ['miss', cfg.missPct], ['busy', cfg.busyPct]];
    var sum = 0;
    w.forEach(function (x) { sum += Math.max(0, Number(x[1]) || 0); });
    if (sum <= 0) { w = [['answer', 60], ['reject', 15], ['miss', 15], ['busy', 10]]; sum = 100; }
    var r = Math.random() * sum;
    for (var i = 0; i < w.length; i++) {
      r -= Math.max(0, Number(w[i][1]) || 0);
      if (r < 0) return w[i][0];
    }
    return 'answer';
  }
  function modeLabel(mode) { return mode === 'video' ? '视频通话' : '语音通话'; }
  function badText(outcome, incoming) {
    if (outcome === 'reject') return incoming ? '已拒绝来电' : '对方已拒绝';
    if (outcome === 'miss') return incoming ? '未接来电' : '对方无应答';
    if (outcome === 'busy') return '对方忙线中';
    if (outcome === 'cancel') return incoming ? '已拒绝来电' : '已取消';
    return '通话结束';
  }
  function statusLine(c) {
    if (!c) return '';
    if (c.state === 'calling') return '正在呼叫…';
    if (c.state === 'ringing') return '邀请你' + (c.mode === 'video' ? '视频' : '语音') + '通话';
    if (c.state === 'connected') return '通话中';
    if (c.state === 'bad') return c.badLabel || badText(c.outcome, c.incoming);
    return '';
  }
  function pickSubLine() {
    var M = window.Y && window.Y.materials;
    if (!M || typeof M.pool !== 'function') return '';
    var cid = (call && call.cid) || 'ta';
    var paths = ['import.主字卡', 'import.颜文字'];
    try {
      (M.PATHS || []).forEach(function (p) {
        if (p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0) paths.push(p.path);
      });
    } catch (e) {}
    var out = [];
    paths.forEach(function (path) {
      try {
        (M.pool(cid, path) || []).forEach(function (x) {
          var t = String((x && (x.text || x.title)) || '').replace(/\s+/g, ' ').trim();
          if (t && t.length <= 48 && !/^\[/.test(t)) out.push(t);
        });
      } catch (e) {}
    });
    if (!out.length) return '';
    var last = call && call.lines && call.lines.length ? call.lines[call.lines.length - 1].text : '';
    for (var i = 0; i < 6; i++) {
      var v = out[Math.floor(Math.random() * out.length)];
      if (v !== last) return v;
    }
    return out[0];
  }
  function subLinesHtml(c) {
    var arr = c && Array.isArray(c.lines) ? c.lines.slice(-2) : [];
    if (!arr.length) return c && c.sub ? '<p class="cc-line">' + esc(c.sub) + '</p>' : '';
    return arr.map(function (x) {
      return '<p class="cc-line' + (x && x.from === 'me' ? ' me' : '') + '">' + esc(x.text || '') + '</p>';
    }).join('');
  }
  function paintSubLines(animate) {
    if (!layer || !call || call.minimized) return;
    var el = layer.querySelector('.cc-sub');
    if (!el) return;
    el.innerHTML = subLinesHtml(call);
    el.classList.toggle('show', !!(call.lines && call.lines.length));
    if (animate) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }
  function showSubLine() {
    if (!call || call.state !== 'connected') return;
    var text = pickSubLine();
    if (!text) return;
    call.sub = text;
    if (!Array.isArray(call.lines)) call.lines = [];
    call.lines.push({ from: 'ta', text: text, at: Date.now() });
    if (call.lines.length > 80) call.lines.shift();
    paintSubLines(true);
  }
  function startSubTimer() {
    stopSubTimer();
    if (!call || call.state !== 'connected') return;
    var loop = function () {
      if (!call || call.state !== 'connected' || call.minimized) return;
      showSubLine();
      subTimer = setTimeout(loop, Math.round(rand(5200, 9000)));
    };
    subTimer = setTimeout(loop, Math.round(rand(700, 1300)));
  }
  function stopSubTimer() {
    if (subTimer) { clearTimeout(subTimer); subTimer = 0; }
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var L = ensureLayer();
    var M = ensureMiniLayer();
    closeMiniMenu();
    clearMiniHold();
    if (!call) {
      L.hidden = true;
      L.innerHTML = '';
      M.hidden = true;
      M.innerHTML = '';
      stopSyncTimer();
      stopExprTimer();
      stopSubTimer();
      return;
    }
    if (call.minimized) {
      L.hidden = true;
      L.innerHTML = '';
      M.hidden = false;
      renderMini(M);
    } else {
      M.hidden = true;
      M.innerHTML = '';
      L.hidden = false;
      renderFull(L);
    }
    syncBox();
    startSyncTimer();
    persistLive();
    if (!call.minimized) focusFull();
  }
  function renderFull(L) {
    var c = call;
    var kind = modeLabel(c.mode);
    var status = statusLine(c);
    var timer = c.connectAt ? fmtDur((Date.now() - c.connectAt) / 1000) : '00:00';
    var actions = '';
    if (c.state === 'ringing' && c.incoming) {
      actions =
        '<button type="button" class="cc-btn cc-btn-reject" data-cc="reject" aria-label="拒绝来电"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>拒绝</em></button>' +
        '<button type="button" class="cc-btn cc-btn-answer" data-cc="answer" aria-label="接听来电"><span class="cc-btn-ic">' + ICON_PHONE + '</span><em>接听</em></button>';
    } else if (c.state === 'connected') {
      actions =
        '<button type="button" class="cc-btn" data-cc="mode" aria-label="切换通话方式"><span class="cc-btn-ic">' + (c.mode === 'video' ? ICON_PHONE : ICON_VIDEO) + '</span><em>' + (c.mode === 'video' ? '语音' : '视频') + '</em></button>' +
        '<button type="button" class="cc-btn" data-cc="min" aria-label="收成挂机小框"><span class="cc-btn-ic">' + ICON_MIN + '</span><em>小框</em></button>' +
        '<button type="button" class="cc-btn cc-btn-hang" data-cc="hang" aria-label="挂断"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>挂断</em></button>';
    } else if (c.state === 'calling') {
      actions =
        '<button type="button" class="cc-btn cc-btn-hang" data-cc="hang" aria-label="取消呼叫"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>取消</em></button>';
    }
    var exprHtml = c.mode === 'video'
      ? '<button type="button" class="cc-expr" data-cc="expr" aria-label="查看这一通的表情记录"><span class="cc-expr-e"></span></button>'
      : '<span class="cc-expr" aria-hidden="true"></span>';
    var selfAv = myAvatar();
    var meHtml = c.mode === 'video'
      ? '<div class="cc-me" aria-hidden="true">' +
          '<span class="cc-me-face">' + (selfAv ? '<img src="' + esc(selfAv) + '" alt="" draggable="false">' : '我') + '</span>' +
          '<em>你</em>' +
        '</div>'
      : '';
    L.innerHTML =
      '<div class="cc-screen' + (c.incoming ? ' is-incoming' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(kind) + ' · ' + esc(c.name) + '" data-state="' + esc(c.state) + '" data-mode="' + esc(c.mode) + '" tabindex="-1">' +
        '<div class="cc-bg" aria-hidden="true"></div>' +
        '<header class="cc-head">' +
          '<span class="cc-kind"><i class="cc-kind-dot" aria-hidden="true"></i>' + esc(kind) + '</span>' +
          (c.state === 'calling' || c.state === 'connected' || c.state === 'ringing'
            ? '<button type="button" class="cc-min" data-cc="min" aria-label="收成挂机小框" title="收成挂机小框">—</button>'
            : '<span class="cc-min-pad" aria-hidden="true"></span>') +
        '</header>' +
        '<div class="cc-stage">' +
          '<div class="cc-avatar-wrap">' +
            '<span class="cc-ring r1" aria-hidden="true"></span>' +
            '<span class="cc-ring r2" aria-hidden="true"></span>' +
            avatarHtml(c, 'cc-avatar') +
            exprHtml +
          '</div>' +
          '<div class="cc-name">' + esc(c.name) + '</div>' +
          '<div class="cc-status" aria-live="polite">' + esc(status) + '</div>' +
          '<div class="cc-timer" role="timer"' + (c.connectAt ? '' : ' hidden') + '>' + timer + '</div>' +
          '<div class="cc-sub' + ((c.lines && c.lines.length) || c.sub ? ' show' : '') + '" aria-live="polite">' + subLinesHtml(c) + '</div>' +
          '<div class="cc-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
        '</div>' +
        meHtml +
        (c.mode === 'video' && c.state === 'connected'
          ? '<div class="cc-inputbar">' +
              '<input class="cc-input" type="text" maxlength="300" placeholder="说点什么…" aria-label="通话中发消息" autocomplete="off" enterkeyhint="send">' +
              '<button type="button" class="cc-send" data-cc="send" aria-label="发送消息">发送</button>' +
            '</div>'
          : '') +
        '<div class="cc-actions">' + actions + '</div>' +
        '<div class="cc-tip">本地模拟通话 · 不采集麦克风与摄像头</div>' +
      '</div>';
    if (c.mode === 'video' && c.expr) paintExpr(c.expr);
  }
  function renderMini(L) {
    var c = call;
    var prefs = getMiniPrefs();
    var status = statusLine(c);
    var timer = c.connectAt ? fmtDur((Date.now() - c.connectAt) / 1000) : '';
    var incomingRing = c.incoming && c.state === 'ringing';
    var sub = c.state === 'connected'
      ? ((c.mode === 'video' ? '视频' : '语音') + ' · <time class="cc-mini-time">' + timer + '</time>')
      : esc(status);
    var acts = incomingRing
      ? '<button type="button" class="cc-mini-btn cc-mini-reject" data-cc="hang" aria-label="拒绝来电" title="拒绝来电">' + ICON_HANG + '</button>' +
        '<button type="button" class="cc-mini-btn cc-mini-answer" data-cc="answer" aria-label="接听来电" title="接听来电">' + ICON_PHONE + '</button>'
      : '<button type="button" class="cc-mini-btn cc-mini-hang" data-cc="hang" aria-label="挂断" title="挂断">' + ICON_HANG + '</button>';
    L.innerHTML =
      '<div class="cc-mini" data-state="' + esc(c.state) + '" data-mode="' + esc(c.mode) + '" data-style="' + esc(prefs.style) + '" data-size="' + esc(prefs.size) + '" role="button" tabindex="0" aria-label="展开通话 · ' + esc(c.name) + '">' +
        avatarHtml(c, 'cc-mini-ava') +
        '<span class="cc-mini-main">' +
          '<span class="cc-mini-top"><b>' + esc(c.name) + '</b><i class="cc-mini-tag">' + (c.mode === 'video' ? '视频' : '语音') + '</i></span>' +
          '<em class="cc-mini-sub"><i class="cc-mini-dot" aria-hidden="true"></i>' + sub + '</em>' +
        '</span>' +
        '<span class="cc-mini-acts">' + acts + '</span>' +
      '</div>';
    var mini = L.querySelector('.cc-mini');
    if (mini) {
      mini.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); expand(); }
      });
    }
  }
  function paintExpr(val) {
    if (!layer) return;
    var el = layer.querySelector('.cc-expr');
    if (!el) return;
    var txt = el.querySelector('.cc-expr-e') || el;
    txt.textContent = val || '';
    el.classList.toggle('on', !!val);
    if (val) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }
  function updateTimers() {
    if (!call) return;
    if (layer && !call.minimized && layer.isConnected) {
      var t = layer.querySelector('.cc-timer');
      if (t && call.connectAt) {
        t.hidden = false;
        t.textContent = fmtDur((Date.now() - call.connectAt) / 1000);
      }
    } else if (miniLayer && call.minimized) {
      var mt = miniLayer.querySelector('.cc-mini-time');
      if (mt && call.connectAt) mt.textContent = fmtDur((Date.now() - call.connectAt) / 1000);
    }
  }
  function startSyncTimer() {
    if (syncTimer) return;
    syncTimer = setInterval(function () {
      updateTimers();
      syncBox();
      if (call && Date.now() - lastHeartbeat >= HEARTBEAT_MS) persistLive();
    }, 400);
  }
  function stopSyncTimer() {
    if (!syncTimer) return;
    clearInterval(syncTimer);
    syncTimer = 0;
  }
  function rollExpr() {
    if (!call || call.mode !== 'video' || call.state !== 'connected') return;
    var idx = Math.floor(Math.random() * EXPRS.length);
    var val = EXPRS[(idx + (EXPRS[idx] === call.expr ? 1 : 0)) % EXPRS.length];
    call.expr = val;
    if (!Array.isArray(call.exprLog)) call.exprLog = [];
    call.exprLog.push({ emoji: val, at: Date.now() - (call.connectAt || Date.now()) });
    if (call.exprLog.length > 80) call.exprLog.shift();
    paintExpr(val);
  }
  function startExprTimer() {
    stopExprTimer();
    if (!call || call.mode !== 'video') return;
    rollExpr();
    exprTimer = setInterval(rollExpr, 7000 + Math.round(Math.random() * 4000));
  }
  function stopExprTimer() {
    if (!exprTimer) return;
    clearInterval(exprTimer);
    exprTimer = 0;
  }
  function openExprSheet() {
    if (!call || call.mode !== 'video' || !layer) return;
    closeExprSheet();
    var log = Array.isArray(call.exprLog) ? call.exprLog.slice().reverse() : [];
    var rows = log.length ? log.map(function (x) {
      var sec = Math.max(0, Math.round((Number(x.at) || 0) / 1000));
      return '<li class="cc-emo-row"><span class="cc-emo-e" aria-hidden="true">' + esc(x.emoji) + '</span><time>' + fmtDur(sec) + '</time></li>';
    }).join('') : '<li class="cc-emo-empty">这一通还没有换过表情。</li>';
    var sheet = document.createElement('div');
    sheet.className = 'cc-emo-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', '这一通的表情');
    sheet.innerHTML =
      '<div class="cc-emo-card">' +
        '<header class="cc-emo-head"><b>这一通的表情</b><button type="button" class="cc-emo-close" aria-label="关闭表情记录">×</button></header>' +
        '<ul class="cc-emo-list">' + rows + '</ul>' +
      '</div>';
    var screen = layer.querySelector('.cc-screen');
    if (!screen) return;
    screen.appendChild(sheet);
    sheet.addEventListener('click', function (e) {
      if (e.target === sheet || (e.target.closest && e.target.closest('.cc-emo-close'))) closeExprSheet();
    });
    var cl = sheet.querySelector('.cc-emo-close');
    if (cl) { try { cl.focus(); } catch (e) {} }
  }
  function closeExprSheet() {
    if (!layer) return;
    var sheet = layer.querySelector('.cc-emo-sheet');
    if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet);
  }

  /* ---------------- 焦点 / 历史保护 ---------------- */
  function focusFull() {
    if (!layer || !call || call.minimized) return;
    var screen = layer.querySelector('.cc-screen');
    if (!screen) return;
    if (!screen.contains(document.activeElement)) {
      try { screen.focus({ preventScroll: true }); } catch (e) { try { screen.focus(); } catch (e2) {} }
    }
  }
  function focusMini() {
    if (!miniLayer || !call || !call.minimized) return;
    var mini = miniLayer.querySelector('.cc-mini');
    if (mini && (document.activeElement === document.body || !miniLayer.contains(document.activeElement))) {
      try { mini.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function rememberFocus() {
    try {
      var a = document.activeElement;
      if (a && a !== document.body && (!layer || !layer.contains(a))) lastFocus = a;
    } catch (e) {}
  }
  function restoreFocus() {
    if (!lastFocus) return;
    try { if (typeof lastFocus.focus === 'function' && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true }); } catch (e) {}
    lastFocus = null;
  }
  function armHistory() {
    if (historyArmed) return;
    try {
      history.pushState({ yanioChatCall: 1 }, '', location.href);
      historyArmed = true;
    } catch (e) {}
  }
  function releaseHistory() {
    if (!historyArmed) return;
    historyArmed = false;
    try {
      if (history.state && history.state.yanioChatCall) {
        suppressHistoryBack = true;
        history.back();
      }
    } catch (e) { suppressHistoryBack = false; }
  }

  /* ---------------- 会话存活 / 刷新恢复 / 异常收口 ---------------- */
  function livePayload(c) {
    return {
      id: c.id, app: c.app, cid: c.cid, name: c.name, mode: c.mode,
      state: c.state, incoming: !!c.incoming, startAt: c.startAt,
      connectAt: c.connectAt || 0, minimized: !!c.minimized,
      miniPos: miniPos ? { x: Math.round(miniPos.x), y: Math.round(miniPos.y) } : null,
      expr: c.expr || '', sub: c.sub || '',
      lines: Array.isArray(c.lines) ? c.lines.slice(-80) : [],
      exprLog: Array.isArray(c.exprLog) ? c.exprLog.slice(-80) : [],
      at: Date.now()
    };
  }
  function persistLive() {
    if (!call) return;
    lastHeartbeat = Date.now();
    var p = livePayload(call);
    writeJson(sessionStorage, LIVE_KEY, p);
    var seen = {
      id: p.id, app: p.app, cid: p.cid, name: p.name, mode: p.mode,
      state: p.state, incoming: p.incoming, startAt: p.startAt,
      connectAt: p.connectAt, minimized: p.minimized, at: p.at
    };
    writeJson(localStorage, SEEN_KEY, seen);
  }
  function clearLiveKeys() {
    try { sessionStorage.removeItem(LIVE_KEY); } catch (e) {}
    try { localStorage.removeItem(SEEN_KEY); } catch (e) {}
  }
  function chatCallLiveRecent() {
    var s = readJson(localStorage, SEEN_KEY);
    if (!s || !s.id) return null;
    if (Date.now() - (Number(s.at) || 0) > 30000) return null;
    return s;
  }

  /* ---------------- 呼叫状态机 ---------------- */
  function clearCallTimers() {
    if (!call) return;
    if (call.ringTimer) { clearTimeout(call.ringTimer); call.ringTimer = 0; }
    if (call.badTimer) { clearTimeout(call.badTimer); call.badTimer = 0; }
    if (call.incomingTimer) { clearTimeout(call.incomingTimer); call.incomingTimer = 0; }
  }
  function connect() {
    if (!call) return;
    clearCallTimers();
    stopRingSound();
    call.state = 'connected';
    call.connectAt = Date.now();
    call.outcome = 'answer';
    call.badLabel = '';
    call.expr = '';
    call.sub = '';
    render();
    persistLive();
    if (call.mode === 'video') startExprTimer();
    startSubTimer();
  }
  function showBad(outcome) {
    if (!call) return;
    clearCallTimers();
    stopRingSound();
    stopExprTimer();
    stopSubTimer();
    call.state = 'bad';
    call.outcome = outcome;
    call.badLabel = badText(outcome, call.incoming);
    render();
    call.badTimer = setTimeout(function () { finish(); }, BAD_HOLD_MS);
  }
  function recordCall(info) {
    try {
      var H = hostHome();
      if (!H || H.pov || !H.S) return;
      var rec = {
        id: 'cc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        name: info.name || '联系人',
        contactId: info.cid || '',
        contactName: info.name || '联系人',
        type: info.durationSec > 0 ? (info.incoming ? 'in' : 'out') : ((info.incoming && (info.outcome === 'miss' || info.outcome === 'reject')) ? 'miss' : 'out'),
        at: info.at || Date.now(),
        sec: Math.max(0, Math.round(Number(info.durationSec) || 0)),
        mode: info.mode === 'video' ? 'video' : 'voice',
        transcript: Array.isArray(info.lines) ? info.lines.slice(-80) : [],
        chatCall: 1,
        outcome: info.outcome || 'answer',
        cost: 0
      };
      if (!Array.isArray(H.S.calls)) H.S.calls = [];
      H.S.calls.unshift(rec);
      if (typeof H.save === 'function') H.save();
    } catch (e) {}
  }
  function finish() {
    if (!call) return;
    var c = call;
    clearCallTimers();
    clearMiniHold();
    closeMiniMenu();
    stopRingSound();
    stopExprTimer();
    stopSubTimer();
    stopSyncTimer();
    closeExprSheet();
    call = null;
    if (layer) {
      layer.hidden = true;
      layer.innerHTML = '';
    }
    if (miniLayer) {
      miniLayer.hidden = true;
      miniLayer.innerHTML = '';
    }
    var dur = c.connectAt ? Math.max(0, Math.round((Date.now() - c.connectAt) / 1000)) : 0;
    var outcome = c.connectAt ? 'answer' : (c.outcome || (c.incoming ? 'miss' : 'cancel'));
    var label = modeLabel(c.mode);
    var text = '';
    if (c.connectAt) text = label + ' · ' + fmtDur(dur);
    else if (outcome === 'cancel') text = '已取消' + label;
    else if (outcome === 'reject') text = label + ' · ' + (c.incoming ? '已拒绝来电' : '已拒绝');
    else if (outcome === 'miss') text = label + ' · ' + (c.incoming ? '未接来电' : '未接听');
    else if (outcome === 'busy') text = label + ' · 忙线中';
    else text = label + ' · 已结束';
    var info = {
      app: c.app, cid: c.cid, name: c.name, text: text, at: Date.now(),
      mode: c.mode, outcome: outcome, durationSec: dur, incoming: !!c.incoming,
      lines: Array.isArray(c.lines) ? c.lines : []
    };
    clearLiveKeys();
    releaseHistory();
    restoreFocus();
    emitLog(info);
    recordCall(info);
  }
  function emitLog(info) {
    var fn = loggers[info.app];
    if (typeof fn === 'function') {
      try { fn(info); } catch (e) { try { console.warn('[yanio] chat-call log failed', e); } catch (_) {} }
    } else {
      pendingLogs.push(info);
      if (pendingLogs.length > 30) pendingLogs.shift();
    }
  }
  function checkBusy() {
    if (call) {
      if (call.minimized) expand();
      return true;
    }
    try {
      var HH = hostHome();
      if (HH && typeof HH.isInCall === 'function' && HH.isInCall()) {
        safeToast('通话中，请先点击挂断');
        return true;
      }
    } catch (e) {}
    return false;
  }
  function start(opts) {
    opts = opts || {};
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    if (appOff('calls') || appOff(APP_ACCOUNT[app] || app)) return false;
    if (checkBusy()) return false;
    closeChoose();
    rememberFocus();
    var cid = String(opts.cid || 'ta').slice(0, 96) || 'ta';
    var info = resolveContact(cid, app, opts.name);
    var mode = opts.mode === 'video' ? 'video' : 'voice';
    var startMin = !!opts.hang;
    var cfg = getConfig(cid);
    call = {
      id: 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      app: app, cid: cid, name: info.name, avatar: info.avatar,
      mode: mode, state: 'calling', incoming: false,
      outcome: '', badLabel: '', expr: '', sub: '', lines: [], exprLog: [],
      startAt: Date.now(), connectAt: 0, cfg: cfg,
      minimized: startMin,
      ringTimer: 0, badTimer: 0, incomingTimer: 0
    };
    miniPos = loadMiniPos();
    if (!startMin) armHistory();
    render();
    ringSound(mode === 'video');
    var wait = Math.round(rand(cfg.ringMin * 1000, cfg.ringMax * 1000));
    call.ringTimer = setTimeout(function () {
      if (!call || call.state !== 'calling') return;
      var out = pickOutcome(call.cfg || getConfig(call.cid));
      if (out === 'answer') connect();
      else showBad(out);
    }, wait);
    return true;
  }
  function incoming(opts) {
    opts = opts || {};
    if (isPov()) return false;
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    if (appOff('calls') || appOff(APP_ACCOUNT[app] || app)) return false;
    if (checkBusy()) return false;
    closeChoose();
    rememberFocus();
    var cid = String(opts.cid || 'ta').slice(0, 96) || 'ta';
    var info = resolveContact(cid, app, opts.name);
    var mode = opts.mode === 'video' ? 'video' : 'voice';
    var cfg = getConfig(cid);
    call = {
      id: 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      app: app, cid: cid, name: info.name, avatar: info.avatar,
      mode: mode, state: 'ringing', incoming: true,
      outcome: '', badLabel: '', expr: '', sub: '', lines: [], exprLog: [],
      startAt: Date.now(), connectAt: 0, cfg: cfg,
      minimized: false,
      ringTimer: 0, badTimer: 0, incomingTimer: 0, bgHidden: false
    };
    miniPos = loadMiniPos();
    armHistory();
    render();
    var bg = false;
    try { bg = !!document.hidden; } catch (e) {}
    call.bgHidden = bg;
    /* 后台来电也照常摇铃：系统通知在部分安卓 / 小米机型上不弹悬浮也不出声，
       铃声和言字卡一样由页面自己播；前台仍然只走整页来电。 */
    ringSound(mode === 'video');
    var wait = bg ? 3 * 60000 : Math.round(rand(cfg.incomingRingMin * 1000, cfg.incomingRingMax * 1000));
    call.incomingTimer = setTimeout(function () {
      if (!call || call.state !== 'ringing') return;
      showBad('miss');
    }, wait);
    if (bg) notifyIncoming(call);
    return true;
  }
  function notifyIncoming(c) {
    if (!c || !c.incoming || appOff('calls')) return;
    try {
      var S = window.Y && window.Y.system;
      if (S && typeof S.notify === 'function') {
        S.notify('call', '语音来电', c.name + ' 邀请你语音通话', {
          call: true, route: 'chat', contactId: c.cid, avatar: c.avatar, kind: 'call',
          action: function () { if (call) expand(); }
        });
      }
    } catch (e) {}
  }
  function syncIncomingVisibility() {
    if (!call || call.state !== 'ringing' || !call.incoming) return;
    var hidden = false;
    try { hidden = !!document.hidden; } catch (e) {}
    if (hidden && !call.bgHidden) {
      call.bgHidden = true;
      if (call.incomingTimer) { clearTimeout(call.incomingTimer); call.incomingTimer = 0; }
      /* 切到后台不掐铃声：页面保活下继续响，同时补一条系统通知 */
      ringSound(call.mode === 'video');
      call.incomingTimer = setTimeout(function () {
        if (!call || call.state !== 'ringing') return;
        showBad('miss');
      }, 3 * 60000);
      notifyIncoming(call);
    } else if (!hidden && call.bgHidden) {
      call.bgHidden = false;
      if (call.incomingTimer) { clearTimeout(call.incomingTimer); call.incomingTimer = 0; }
      ringSound(call.mode === 'video');
      var cfg = call.cfg || getConfig(call.cid);
      var wait = Math.round(rand(cfg.incomingRingMin * 1000, cfg.incomingRingMax * 1000));
      call.incomingTimer = setTimeout(function () {
        if (!call || call.state !== 'ringing') return;
        showBad('miss');
      }, wait);
    }
  }
  function expand() {
    if (!call || !call.minimized) return;
    closeMiniMenu();
    clearMiniHold();
    call.minimized = false;
    armHistory();
    render();
    if (call.mode === 'video' && call.state === 'connected') startExprTimer();
    if (call.state === 'connected') startSubTimer();
  }
  function minimize() {
    if (!call || call.state === 'bad') return;
    call.minimized = true;
    stopExprTimer();
    stopSubTimer();
    render();
  }
  function sendInCallMessage() {
    if (!call || call.state !== 'connected' || call.mode !== 'video' || !layer) return;
    var inp = layer.querySelector('.cc-input');
    var text = String((inp && inp.value) || '').trim().slice(0, 300);
    if (!text) { if (inp) { try { inp.focus(); } catch (e) {} } return; }
    var cid = call.cid, app = call.app;
    var sent = false;
    if (app === 'chat') {
      try {
        var cf = document.getElementById('chat-frame');
        if (cf && cf.contentWindow && cf.contentWindow.YanioChat) {
          cf.contentWindow.postMessage({ type: 'yanio:chat-quick-send', payload: { kind: 'text', text: text }, from: 'me' }, '*');
          sent = true;
        }
      } catch (e) {}
    } else {
      var evName = app === 'dm' ? 'yanio:dm-quick-send' : app === 'sms' ? 'yanio:sms-quick-send' : 'yanio:' + app + '-quick-send';
      try {
        var detail = { cid: cid, payload: { kind: 'text', text: text }, from: 'me' };
        window.dispatchEvent(new CustomEvent(evName, { detail: detail }));
        sent = detail.handled === true;
      } catch (e) {}
    }
    if (!sent) {
      safeToast('消息没发出去，先打开聊天页再试');
      return;
    }
    if (inp) inp.value = '';
    if (!Array.isArray(call.lines)) call.lines = [];
    call.lines.push({ from: 'me', text: text, at: Date.now() });
    if (call.lines.length > 80) call.lines.shift();
    call.sub = '我：' + text;
    paintSubLines(true);
    persistLive();
  }
  function toggleMode() {
    if (!call || call.state !== 'connected') return;
    call.mode = call.mode === 'video' ? 'voice' : 'video';
    call.expr = '';
    if (call.mode === 'video') startExprTimer();
    else stopExprTimer();
    render();
  }
  function answer() {
    if (!call || call.state !== 'ringing' || !call.incoming) return;
    connect();
  }
  function reject() {
    if (!call || call.state !== 'ringing' || !call.incoming) return;
    showBad('reject');
  }
  function hangup() {
    if (!call) return;
    if (call.state === 'bad') { finish(); return; }
    if (call.state === 'ringing' && call.incoming) { showBad('reject'); return; }
    if (call.state === 'connected') { finish(); return; }
    if (call.state === 'calling') { call.outcome = 'cancel'; finish(); }
  }

  /* ---------------- 交互（按钮 / 拖动 / 长按菜单） ---------------- */
  function onLayerClick(e) {
    if (!call) return;
    if (call.minimized && Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.target.closest && e.target.closest('.cc-emo-sheet')) return;
    var t = e.target && e.target.closest ? e.target.closest('[data-cc]') : null;
    if (!t) {
      if (call.minimized && e.target.closest && e.target.closest('.cc-mini')) expand();
      return;
    }
    e.preventDefault();
    var act = t.getAttribute('data-cc');
    if (act === 'min') { minimize(); return; }
    if (act === 'hang') { hangup(); return; }
    if (act === 'answer') { answer(); return; }
    if (act === 'reject') { reject(); return; }
    if (act === 'mode') { toggleMode(); return; }
    if (act === 'expr') { openExprSheet(); return; }
    if (act === 'send') { sendInCallMessage(); return; }
  }
  function clearMiniHold() {
    if (miniHold) { clearTimeout(miniHold); miniHold = 0; }
    if (miniLayer) {
      var m = miniLayer.querySelector('.cc-mini.holding');
      if (m) m.classList.remove('holding');
    }
  }
  function syncMiniMenu() {
    if (!miniMenu) return;
    var prefs = getMiniPrefs();
    var nodes = miniMenu.querySelectorAll('[data-cc-fm-style],[data-cc-fm-size]');
    Array.prototype.forEach.call(nodes, function (b) {
      var on = b.hasAttribute('data-cc-fm-style')
        ? b.getAttribute('data-cc-fm-style') === prefs.style
        : b.getAttribute('data-cc-fm-size') === prefs.size;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyMiniPrefs() {
    var prefs = getMiniPrefs();
    if (miniLayer) {
      var mini = miniLayer.querySelector('.cc-mini');
      if (mini) {
        mini.dataset.style = prefs.style;
        mini.dataset.size = prefs.size;
        clampMini();
      }
    }
    syncMiniMenu();
  }
  function onMiniMenuDown(e) {
    if (!miniMenu) return;
    if (miniMenu.contains(e.target)) return;
    closeMiniMenu();
  }
  function onMiniMenuKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMiniMenu(); }
  }
  function closeMiniMenu() {
    if (miniMenu && miniMenu.parentNode) miniMenu.parentNode.removeChild(miniMenu);
    miniMenu = null;
    document.removeEventListener('pointerdown', onMiniMenuDown, true);
    document.removeEventListener('keydown', onMiniMenuKey, true);
    window.removeEventListener('resize', closeMiniMenu);
  }
  function openMiniMenu(mini) {
    if (!call || !mini) return;
    closeMiniMenu();
    var prefs = getMiniPrefs();
    var el = document.createElement('div');
    el.className = 'cc-mini-menu cc-tone';
    el.dataset.ccApp = call.app;
    el.dataset.ccDark = appDark(call.app) ? '1' : '0';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '通话小框设置');
    function chip(attr, val, label) {
      var on = attr === 'style' ? prefs.style === val : prefs.size === val;
      return '<button type="button" class="cc-fm-b' + (on ? ' on' : '') + '" data-cc-fm-' + attr + '="' + val + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>';
    }
    el.innerHTML =
      '<div class="cc-fm-row"><span class="cc-fm-lb">样式</span>' +
        chip('style', 'card', '卡片') + chip('style', 'pill', '胶囊') +
      '</div>' +
      '<div class="cc-fm-row"><span class="cc-fm-lb">大小</span>' +
        chip('size', 's', '小') + chip('size', 'm', '中') + chip('size', 'l', '大') +
      '</div>' +
      '<div class="cc-fm-row end"><button type="button" class="cc-fm-b cc-fm-end" data-cc-fm-hang="1">挂断</button></div>';
    document.body.appendChild(el);
    miniMenu = el;
    var r = mini.getBoundingClientRect();
    var mw = el.offsetWidth || 220, mh = el.offsetHeight || 132;
    var W = window.innerWidth || 390, H = window.innerHeight || 844;
    var left = Math.max(8, Math.min(W - mw - 8, r.left + r.width / 2 - mw / 2));
    var top = r.top - mh - 10;
    if (top < 8) top = Math.min(H - mh - 8, r.bottom + 10);
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!t) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (t.hasAttribute('data-cc-fm-hang')) { closeMiniMenu(); hangup(); return; }
      var st = t.getAttribute('data-cc-fm-style');
      if (st) { setMiniPrefs({ style: st }); applyMiniPrefs(); return; }
      var sz = t.getAttribute('data-cc-fm-size');
      if (sz) { setMiniPrefs({ size: sz }); applyMiniPrefs(); return; }
    });
    setTimeout(function () {
      if (!miniMenu) return;
      document.addEventListener('pointerdown', onMiniMenuDown, true);
      document.addEventListener('keydown', onMiniMenuKey, true);
      window.addEventListener('resize', closeMiniMenu);
    }, 0);
  }
  function ccTouchById(list, id) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].identifier === id) return list[i];
    }
    return null;
  }
  function onLayerPointerDown(e) {
    if (!call || !call.minimized || !miniLayer) return;
    if (e.isPrimary === false) return;
    if (drag) return;
    var mini = e.target.closest ? e.target.closest('.cc-mini') : null;
    if (!mini) return;
    if (e.target.closest && e.target.closest('button')) return;
    if (e.button != null && e.button !== 0) return;
    beginMiniDrag(mini, e.clientX, e.clientY, e.pointerId, 'pointer', null);
    try { mini.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMiniTouchStart(e) {
    if (!call || !call.minimized || drag) return;
    if (!e.touches || e.touches.length !== 1) return;
    var mini = e.target && e.target.closest ? e.target.closest('.cc-mini') : null;
    if (!mini) return;
    if (e.target.closest && e.target.closest('button')) return;
    var t = e.touches[0];
    if (!t) return;
    beginMiniDrag(mini, t.clientX, t.clientY, null, 'touch', t.identifier);
  }
  function onMiniMouseDown(e) {
    if (!call || !call.minimized || drag) return;
    if (e.button !== 0) return;
    var mini = e.target && e.target.closest ? e.target.closest('.cc-mini') : null;
    if (!mini) return;
    if (e.target.closest && e.target.closest('button')) return;
    beginMiniDrag(mini, e.clientX, e.clientY, null, 'mouse', null);
  }
  function beginMiniDrag(mini, x, y, pointerId, mode, touchId) {
    closeMiniMenu();
    drag = {
      id: pointerId, mode: mode, touchId: touchId,
      sx: x, sy: y,
      ox: miniPos ? miniPos.x : mini.offsetLeft,
      oy: miniPos ? miniPos.y : mini.offsetTop,
      moved: false, mini: mini
    };
    miniHoldFired = false;
    clearMiniHold();
    miniHold = setTimeout(function () {
      miniHold = 0;
      if (!drag || drag.mini !== mini) return;
      miniHoldFired = true;
      mini.classList.add('holding');
      openMiniMenu(mini);
    }, MINI_HOLD_MS);
    if (mode === 'pointer') {
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    } else if (mode === 'touch') {
      window.addEventListener('touchmove', onTouchDragMove, { passive: false });
      window.addEventListener('touchend', onTouchDragEnd);
      window.addEventListener('touchcancel', onTouchDragEnd);
    } else {
      window.addEventListener('mousemove', onMouseDragMove);
      window.addEventListener('mouseup', onMouseDragEnd);
    }
    window.addEventListener('blur', onDragBlur);
  }
  function onTouchDragMove(e) {
    if (!drag || drag.mode !== 'touch') return;
    var t = ccTouchById(e.touches, drag.touchId);
    if (!t) return;
    onDragMove({
      clientX: t.clientX, clientY: t.clientY, pointerId: null,
      preventDefault: function () { if (e.cancelable) e.preventDefault(); }
    });
  }
  function onTouchDragEnd(e) {
    if (!drag || drag.mode !== 'touch') return;
    if (e.type === 'touchend' && e.touches && ccTouchById(e.touches, drag.touchId)) return;
    onDragEnd(e);
  }
  function onMouseDragMove(e) {
    if (!drag || drag.mode !== 'mouse') return;
    onDragMove(e);
  }
  function onMouseDragEnd(e) {
    if (!drag || drag.mode !== 'mouse') return;
    onDragEnd(e);
  }
  function onDragBlur() {
    if (drag) onDragEnd({ type: 'blur' });
  }
  function onDragMove(e) {
    if (!drag || (drag.id != null && e.pointerId !== drag.id)) return;
    if (miniHoldFired) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 8) return;
      drag.moved = true;
      clearMiniHold();
      closeMiniMenu();
    }
    var W = (miniLayer && miniLayer.clientWidth) || window.innerWidth || 390;
    var H = (miniLayer && miniLayer.clientHeight) || window.innerHeight || 844;
    var w = drag.mini.offsetWidth || 200, h = drag.mini.offsetHeight || 58;
    var x = Math.max(8, Math.min(Math.max(8, W - w - 8), drag.ox + dx));
    var y = Math.max(8, Math.min(Math.max(8, H - h - 8), drag.oy + dy));
    miniPos = { x: x, y: y };
    drag.mini.style.left = Math.round(x) + 'px';
    drag.mini.style.top = Math.round(y) + 'px';
    if (e.preventDefault && e.cancelable !== false) e.preventDefault();
  }
  function onDragEnd(e) {
    if (!drag) return;
    var moved = drag.moved;
    var fired = miniHoldFired;
    var miniEl = drag.mini;
    var mode = drag.mode;
    var pid = drag.id;
    var type = e && e.type;
    var cancelled = type === 'pointercancel' || type === 'touchcancel' || type === 'blur';
    clearMiniHold();
    miniHoldFired = false;
    if (miniEl) {
      miniEl.classList.remove('holding');
      if (mode === 'pointer' && pid != null) {
        try { miniEl.releasePointerCapture(pid); } catch (err) {}
      }
    }
    drag = null;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);
    window.removeEventListener('touchmove', onTouchDragMove);
    window.removeEventListener('touchend', onTouchDragEnd);
    window.removeEventListener('touchcancel', onTouchDragEnd);
    window.removeEventListener('mousemove', onMouseDragMove);
    window.removeEventListener('mouseup', onMouseDragEnd);
    window.removeEventListener('blur', onDragBlur);
    if (fired) {
      suppressClickUntil = Date.now() + 420;
      return;
    }
    if (moved) {
      suppressClickUntil = Date.now() + 320;
      saveMiniPos(miniPos);
      if (call) persistLive();
      return;
    }
    if (!cancelled) expand();
  }

  /* ---------------- 通话方式选择卡（居中 · 参考序字卡 call-pick） ---------------- */
  function closeChoose() {
    if (chooseEl && chooseEl.parentNode) chooseEl.parentNode.removeChild(chooseEl);
    chooseEl = null;
    document.removeEventListener('keydown', onChooseKey, true);
    window.removeEventListener('resize', closeChoose);
  }
  function onChooseKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeChoose(); }
  }
  function choose(anchor, opts) {
    opts = opts || {};
    if (checkBusy()) return false;
    closeChoose();
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    var cid = String(opts.cid || 'ta');
    var info = resolveContact(cid, app, opts.name);
    var infoScreen = activeScreenInfo();
    var sr = rectOf(infoScreen.rect);
    var el = document.createElement('div');
    el.className = 'cc-choose cc-tone';
    el.dataset.ccApp = app;
    el.dataset.ccDark = appDark(app) ? '1' : '0';
    el.style.left = Math.round(sr.left) + 'px';
    el.style.top = Math.round(sr.top) + 'px';
    el.style.width = Math.round(sr.width) + 'px';
    el.style.height = Math.round(sr.height) + 'px';
    try {
      if (infoScreen.el && window.getComputedStyle) el.style.borderRadius = window.getComputedStyle(infoScreen.el).borderRadius || '0px';
    } catch (e) {}
    el.innerHTML =
      '<div class="cc-pick-mask" data-cc-pick-close></div>' +
      '<div class="cc-pick-card" role="dialog" aria-modal="true" aria-label="给 ' + esc(info.name) + ' 打电话">' +
        avatarHtml(info, 'cc-pick-ava') +
        '<b class="cc-pick-name">' + esc(info.name) + '</b>' +
        '<span class="cc-pick-hint">选择通话方式 · 本地模拟</span>' +
        '<div class="cc-pick-acts">' +
          '<button type="button" class="cc-pick-opt" data-cc-mode="voice"><span class="cc-pick-ic">' + ICON_PHONE + '</span><b>语音通话</b><em>打个电话给 ' + esc(info.name) + '</em></button>' +
          '<button type="button" class="cc-pick-opt" data-cc-mode="video"><span class="cc-pick-ic">' + ICON_VIDEO + '</span><b>视频通话</b><em>面对面聊一会儿</em></button>' +
        '</div>' +
        '<button type="button" class="cc-pick-hang" data-cc-hang="1"><span class="cc-pick-hang-ic">' + ICON_MIN + '</span><span><b>挂机通话</b><em>小框可拖动 · 长按换样式</em></span></button>' +
        '<button type="button" class="cc-pick-cancel" data-cc-pick-close>取消</button>' +
      '</div>';
    document.body.appendChild(el);
    chooseEl = el;
    el.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-cc-pick-close]')) { closeChoose(); return; }
      if (t.closest('[data-cc-hang]')) {
        closeChoose();
        start({ app: app, cid: cid, name: info.name, mode: 'voice', hang: true });
        return;
      }
      var b = t.closest('[data-cc-mode]');
      if (!b) return;
      var mode = b.getAttribute('data-cc-mode') === 'video' ? 'video' : 'voice';
      closeChoose();
      start({ app: app, cid: cid, name: info.name, mode: mode });
    });
    setTimeout(function () {
      if (!chooseEl) return;
      document.addEventListener('keydown', onChooseKey, true);
      window.addEventListener('resize', closeChoose);
      var first = el.querySelector('.cc-pick-opt');
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
    }, 0);
    return true;
  }

  /* ---------------- TA 主动来电（停在聊天框、未忙线、非免打扰时才有机会） ---------------- */
  function activeBoxCid(app, C) {
    var list = C && typeof C.list === 'function' ? (C.list() || []) : [];
    var view = hostHome() && hostHome().chatboxView;
    if (view && typeof view[app] === 'function') {
      for (var i = 0; i < list.length; i++) {
        var id = list[i] && list[i].id;
        if (!id) continue;
        try { if (view[app](id)) return String(id); } catch (e) {}
      }
    }
    return '';
  }
  function activeChatContext() {
    try {
      var vc = document.getElementById('view-chat');
      if (vc && !vc.hidden) {
        var C = contacts();
        var cid = C && typeof C.activeId === 'function' ? C.activeId() : 'ta';
        if (C && typeof C.accountOn === 'function' && !C.accountOn(cid, 'chat')) return null;
        return { app: 'chat', cid: String(cid || 'ta') };
      }
      var vp = document.getElementById('view-phone');
      if (vp && !vp.hidden) return null;
      var panel = document.getElementById('panel');
      if (!panel || panel.hidden) return null;
      var map = {
        sms: { app: 'sms' }, moments: { app: 'dm' },
        qchat: { app: 'qchat' }, vchat: { app: 'vchat' }, tchat: { app: 'tchat' }, music: { app: 'music' }
      };
      var info = map[panel.dataset.app];
      var CC = contacts();
      if (!CC) return null;
      if (!info) {
        var ca = CC.activeId ? String(CC.activeId() || '') : '';
        if (!ca) return null;
        if (CC.accountOn && !CC.accountOn(ca, 'chat')) return null;
        return { app: 'chat', cid: ca };
      }
      var cid2 = '';
      if (info.app === 'dm') {
        var mv = window.Home && typeof window.Home.momentsView === 'function' ? window.Home.momentsView() : null;
        if (!mv || mv.page !== 'dm' || !mv.dmId) return null;
        cid2 = CC.contactFromThreadId ? ((CC.contactFromThreadId(mv.dmId) || {}).id || '') : (CC.contextId ? CC.contextId('dm') : '');
      } else if (info.app === 'sms') {
        cid2 = CC.contextId ? CC.contextId('sms') : (CC.activeId ? CC.activeId() : '');
      } else {
        cid2 = activeBoxCid(info.app, CC);
      }
      if (!cid2) return null;
      if (CC.accountOn && !CC.accountOn(cid2, APP_ACCOUNT[info.app])) return null;
      return { app: info.app, cid: String(cid2) };
    } catch (e) { return null; }
  }
  function homeChatContext() {
    var C = contacts();
    if (!C) return null;
    var cid = C.activeId ? String(C.activeId() || '') : '';
    if (!cid) return null;
    if (C.accountOn && !C.accountOn(cid, 'chat')) return null;
    return { app: 'chat', cid: cid };
  }
  function scheduleNextIncoming(cfg) {
    cfg = cfg || getConfig('');
    nextIncomingAt = Date.now() + Math.round(rand(cfg.incomingMin * 60000, cfg.incomingMax * 60000));
  }
  /* 应用中心卸载「通话」或某个聊天框后，不再弹全屏来电 / 挂机小框 / 来电通知 */
  function appOff(id) {
    try {
      var top = window.top || window.parent || window;
      var H = top && top.Home;
      return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled(id));
    } catch (e) { return false; }
  }
  function maybeIncoming() {
    if (isPov()) return;
    if (call) return;
    if (appOff('calls')) return;
    try { var HH = hostHome(); if (HH && typeof HH.isInCall === 'function' && HH.isInCall()) return; } catch (e) {}
    try { var vp = document.getElementById('view-phone'); if (vp && !vp.hidden) return; } catch (e) {}
    try { if (window.Y && window.Y.system && typeof window.Y.system.isDnd === 'function' && window.Y.system.isDnd()) return; } catch (e) {}
    var gate = document.getElementById('beta-gate');
    if (gate && !gate.hidden) return;
    var notice = document.getElementById('notice-layer');
    if (notice && !notice.hidden && notice.style.display !== 'none') return;
    var ctx = activeChatContext();
    if (!ctx) ctx = homeChatContext();
    if (!ctx) return;
    if (appOff(APP_ACCOUNT[ctx.app] || ctx.app)) return;
    var cfg = getConfig(ctx.cid);
    if (!cfg.incomingOn || cfg.incomingPct <= 0) return;
    if (Math.random() * 100 > cfg.incomingPct) return;
    incoming({ app: ctx.app, cid: ctx.cid, mode: 'voice' });
  }
  scheduleNextIncoming();
  setInterval(function () {
    if (isPov()) return;
    if (Date.now() < nextIncomingAt) return;
    var ctx = activeChatContext();
    var cfg = ctx ? getConfig(ctx.cid) : getConfig('');
    scheduleNextIncoming(cfg);
    maybeIncoming();
  }, 30000);

  /* ---------------- 落系统行：主聊天由顶层直接写（会话可能在后台 / iframe 未开） ---------------- */
  function logChat(info) {
    var C = contacts();
    if (!C || typeof C.chatDoc !== 'function' || typeof C.saveChatDoc !== 'function') return;
    try {
      var doc = C.chatDoc(info.cid);
      if (!doc) return;
      if (!Array.isArray(doc.messages)) doc.messages = [];
      doc.messages.push({
        id: 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        from: 'sys', kind: 'call', text: info.text, at: info.at
      });
      C.saveChatDoc(info.cid, doc);
    } catch (e) {}
    try {
      var cf = document.getElementById('chat-frame');
      if (cf && cf.contentWindow) cf.contentWindow.postMessage({ type: 'yanio:chat-sync' }, '*');
    } catch (e) {}
  }
  loggers.chat = logChat;

  /* ---------------- 刷新恢复 / 异常收口 ---------------- */
  function restoreOrSettle() {
    var now = Date.now();
    var live = readJson(sessionStorage, LIVE_KEY);
    var seen = readJson(localStorage, SEEN_KEY);
    if (live && live.id && APPS[live.app]) {
      if (live.state === 'connected' && live.connectAt && now - (Number(live.at) || live.connectAt) <= RESUME_MAX_MS) {
        var info = resolveContact(live.cid, live.app, live.name);
        call = {
          id: live.id, app: live.app, cid: String(live.cid || 'ta'), name: live.name || info.name, avatar: info.avatar,
          mode: live.mode === 'video' ? 'video' : 'voice',
          state: 'connected', incoming: !!live.incoming, outcome: 'answer', badLabel: '',
          expr: live.expr || '', sub: live.sub || '',
          lines: Array.isArray(live.lines) ? live.lines.slice(-80) : [],
          exprLog: Array.isArray(live.exprLog) ? live.exprLog.slice(-80) : [],
          startAt: Number(live.startAt) || live.connectAt,
          connectAt: Number(live.connectAt),
          cfg: getConfig(live.cid),
          minimized: true, resumed: true,
          ringTimer: 0, badTimer: 0, incomingTimer: 0
        };
        if (live.miniPos && isFinite(live.miniPos.x) && isFinite(live.miniPos.y)) miniPos = { x: Number(live.miniPos.x), y: Number(live.miniPos.y) };
        else miniPos = loadMiniPos();
        armHistory();
        render();
        safeToast('通话已恢复');
        if (call.mode === 'video') startExprTimer();
        return;
      }
      var label = modeLabel(live.mode);
      var info2 = {
        app: live.app, cid: String(live.cid || 'ta'),
        name: live.name || resolveContact(live.cid, live.app).name,
        mode: live.mode === 'video' ? 'video' : 'voice',
        outcome: live.incoming ? 'miss' : 'cancel',
        durationSec: 0, incoming: !!live.incoming,
        text: live.incoming ? (label + ' · 未接来电') : ('已取消' + label + '（通话中断）'),
        at: now, lines: []
      };
      clearLiveKeys();
      emitLog(info2);
      recordCall(info2);
      return;
    }
    if (seen && seen.id && APPS[seen.app] && now - (Number(seen.at) || now) <= SETTLE_MAX_MS) {
      var info3;
      if (seen.state === 'connected' && seen.connectAt) {
        var dur = Math.max(0, Math.min(Math.round(((Number(seen.at) || now) - seen.connectAt) / 1000), 30 * 60));
        var lb = modeLabel(seen.mode);
        info3 = {
          app: seen.app, cid: String(seen.cid || 'ta'),
          name: seen.name || resolveContact(seen.cid, seen.app).name,
          mode: seen.mode === 'video' ? 'video' : 'voice',
          outcome: 'drop', durationSec: dur, incoming: !!seen.incoming,
          text: lb + ' · ' + fmtDur(dur) + '（通话中断）',
          at: now, lines: []
        };
      } else {
        var l2 = modeLabel(seen.mode);
        info3 = {
          app: seen.app, cid: String(seen.cid || 'ta'),
          name: seen.name || resolveContact(seen.cid, seen.app).name,
          mode: seen.mode === 'video' ? 'video' : 'voice',
          outcome: seen.incoming ? 'miss' : 'cancel',
          durationSec: 0, incoming: !!seen.incoming,
          text: seen.incoming ? (l2 + ' · 未接来电') : ('已取消' + l2 + '（通话中断）'),
          at: now, lines: []
        };
      }
      clearLiveKeys();
      emitLog(info3);
      recordCall(info3);
      return;
    }
    clearLiveKeys();
  }

  /* ---------------- 全局键盘 / 焦点 / 生命周期 ---------------- */
  document.addEventListener('keydown', function (e) {
    if (!call) return;
    if (chooseEl) return;
    if (e.target && e.target.classList && e.target.classList.contains('cc-input') && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      sendInCallMessage();
      return;
    }
    var sheet = layer && layer.querySelector('.cc-emo-sheet');
    if (e.key === 'Escape') {
      if (sheet) { e.preventDefault(); e.stopPropagation(); closeExprSheet(); return; }
      if (call.minimized) return;
      e.preventDefault();
      e.stopPropagation();
      hangup();
      return;
    }
    if (e.key === 'Tab' && !call.minimized && layer) {
      var box = sheet || layer.querySelector('.cc-screen');
      if (!box) return;
      var items = Array.prototype.slice.call(box.querySelectorAll('button:not([disabled]),[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter(function (el) {
        return el.offsetParent !== null || el === document.activeElement;
      });
      if (!items.length) { e.preventDefault(); return; }
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  }, true);
  window.addEventListener('panels-close', function () { closeChoose(); });
  window.addEventListener('yanio:panel-close', function () { closeChoose(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { closeMiniMenu(); if (call) persistLive(); }
    else if (call) syncBox();
    syncIncomingVisibility();
  });
  window.addEventListener('pagehide', function () { if (call) persistLive(); });
  window.addEventListener('popstate', function () {
    if (suppressHistoryBack) { suppressHistoryBack = false; return; }
    if (call && !call.minimized) {
      safeToast('通话中，请先点击挂断');
      try { history.pushState({ yanioChatCall: 1 }, '', location.href); } catch (e) {}
      historyArmed = true;
    } else historyArmed = false;
  });
  window.addEventListener('resize', function () { if (call) syncBox(); });
  window.addEventListener('orientationchange', function () { if (call) syncBox(); });

  restoreOrSettle();

  window.YanioChatCall = {
    start: start,
    choose: choose,
    incoming: incoming,
    end: hangup,
    expand: expand,
    minimize: minimize,
    active: function () {
      return call ? {
        app: call.app, cid: call.cid, name: call.name, mode: call.mode,
        state: call.state, incoming: !!call.incoming, minimized: !!call.minimized,
        connectAt: call.connectAt || 0, resumed: !!call.resumed
      } : null;
    },
    busy: function () { return !!call; },
    liveRecent: chatCallLiveRecent,
    config: function (cid) { return getConfig(cid); },
    defaults: function () { return Object.assign({}, CFG_DEFAULT); },
    miniPrefs: function () { return getMiniPrefs(); },
    setMiniPrefs: setMiniPrefs,
    hasOverride: hasOverride,
    setOverride: setOverride,
    setDefaultConfig: setDefaultConfig,
    setContactConfig: setContactConfig,
    resetContactConfig: resetContactConfig,
    registerLogger: function (app, fn) {
      if (!APPS[app] || typeof fn !== 'function') return;
      loggers[app] = fn;
      var rest = [], hit = [];
      pendingLogs.forEach(function (x) { if (x && x.app === app) hit.push(x); else rest.push(x); });
      pendingLogs = rest;
      hit.forEach(function (x) {
        try { fn(x); } catch (e) {}
      });
    },
    registerRing: function (app, hook) {
      if (APPS[app] && hook && typeof hook === 'object') ringHooks[app] = hook;
    }
  };
})();
