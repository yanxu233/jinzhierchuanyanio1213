/* yanio · 状态设置（梦角换我状态 / 申请我换状态）
   桌面设置写入，聊天页读取。 */
(function () {
  const Y = window.Y;
  const U = (window.Y && window.Y.util) || {};
  const KEY = 'yanio.status.cfg.v1';
  const DEFAULT = {
    v: 1,
    enabled: true,
    directProb: 15,
    requestProb: 25,
    cooldownMin: 30,
    cooldownMinUnit: 'min'
  };

  function clamp(n, min, max, def) {
    n = Number(n);
    if (!isFinite(n)) n = def;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function normalize(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const cu = U.timeUnitOf ? U.timeUnitOf(raw.cooldownMinUnit) : 'min';
    return {
      v: 1,
      enabled: raw.enabled !== false,
      directProb: clamp(raw.directProb, 0, 100, DEFAULT.directProb),
      requestProb: clamp(raw.requestProb, 0, 100, DEFAULT.requestProb),
      cooldownMin: U.timeNorm ? U.timeNorm(raw.cooldownMin, cu, DEFAULT.cooldownMin, DEFAULT.cooldownMinUnit) : clamp(raw.cooldownMin, 1, 720, DEFAULT.cooldownMin),
      cooldownMinUnit: cu
    };
  }

  function activeCid() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    try {
      if (window.Home && window.Home.contacts && window.Home.contacts.activeId) return String(window.Home.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function cidOf(cid) {
    const id = cid == null || cid === '' ? activeCid() : String(cid);
    return id || 'ta';
  }
  function readDoc() {
    try {
      const raw = localStorage.getItem(KEY);
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function writeDoc(raw) {
    try {
      if (window.Y && Y.store && Y.store.saveRaw) return !!Y.store.saveRaw(KEY, raw);
      localStorage.setItem(KEY, JSON.stringify(raw));
      return true;
    } catch (e) { if (window.Y && window.Y.util && window.Y.util.saveFail) window.Y.util.saveFail(); return false; }
  }

  function load(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (!raw) return normalize(DEFAULT);
    if (id === 'ta') return normalize(raw);
    const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
    return normalize(map && map[id] ? map[id] : DEFAULT);
  }

  function save(cfg, cid) {
    const id = cidOf(cid);
    const out = normalize(cfg);
    const raw = readDoc() || {};
    if (id === 'ta') {
      Object.keys(out).forEach(function (k) { raw[k] = out[k]; });
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      raw.byContact[id] = out;
    }
    writeDoc(raw);
    return out;
  }

  function reset(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (raw) {
      if (id === 'ta') {
        Object.keys(raw).forEach(function (k) { if (k !== 'byContact') delete raw[k]; });
        if (raw.byContact && Object.keys(raw.byContact).length) writeDoc(raw);
        else { try { localStorage.removeItem(KEY); } catch (e) {} }
      } else if (raw.byContact && raw.byContact[id]) {
        delete raw.byContact[id];
        writeDoc(raw);
      }
    }
    return normalize(DEFAULT);
  }

  /* ---------- 状态变化通知 ----------
     联系人自己换状态 / 联系人改我的状态：走顶层页面的 Y.system.notify，
     前台看桌面横幅，后台交给系统通知。聊天 / 手机 iframe 里调也会爬到顶层。 */
  function topWindow() {
    let w = window;
    try { while (w.parent && w.parent !== w) w = w.parent; } catch (e) {}
    return w;
  }
  /* 聊天应用被应用中心卸载后：聊天状态属于「聊天」，不再弹状态变更横幅 / 系统通知 */
  function chatOff() {
    try {
      const top = topWindow();
      const H = top && top.Home;
      return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('chat'));
    } catch (e) { return false; }
  }
  function isDefaultPeerName(n) {
    return !n || n === '联系人' || n === 'TA' || n === 'ta' || n === '梦角' || n === '言';
  }
  function peerDisplayName(cid) {
    let name = '';
    if (cid) {
      try {
        const C = window.Y && window.Y.contacts;
        if (C && C.name) name = String(C.name(cid, 'chat') || '').trim();
      } catch (e) {}
      return isDefaultPeerName(name) ? '梦角' : name;
    }
    try {
      const d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      name = String((d && d.profile && d.profile.name) || '').trim();
    } catch (e) {}
    if (!name) {
      try {
        const st = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || 'null');
        name = String((st && st.peer) || '').trim();
      } catch (e) {}
    }
    return isDefaultPeerName(name) ? '梦角' : name;
  }
  function chatPeerAvatar(cid) {
    let useCid = cid ? String(cid) : '';
    if (useCid) {
      try {
        const C = window.Y && window.Y.contacts;
        /* 指定了已删除 / 不存在的联系人：不回落到当前 active 联系人的头像 */
        if (C && C.get && !C.get(useCid)) return '';
      } catch (e) {}
    }
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat', useCid || undefined) : null;
      if (v && v.peerAvatar) return v.peerAvatar;
    } catch (e) {}
    if (!useCid) {
      try {
        const raw = JSON.parse(localStorage.getItem('yanio.chat.style.v1') || 'null');
        if (raw) {
          const view = raw.idPool === 'split' && raw.idViews ? raw.idViews.chat : null;
          if (view && view.peerAvatar) return view.peerAvatar;
          if (raw.peerAvatar) return raw.peerAvatar;
        }
      } catch (e) {}
    }
    return '';
  }
  function notifyChange(title, body, at, cid) {
    body = String(body || '').trim();
    if (!body || chatOff()) return false;
    const top = topWindow();
    let sys = null;
    try { sys = top && top.Y && top.Y.system; } catch (e) {}
    if (!sys || typeof sys.notify !== 'function') return false;
    const cidStr = cid == null || cid === '' ? '' : String(cid);
    const opts = {
      at: Number(at) || Date.now(),
      route: 'chat',
      avatar: chatPeerAvatar(cidStr),
      contactId: cidStr || undefined,
      action: function () {
        try { if (top.YanioShell && typeof top.YanioShell.open === 'function') top.YanioShell.open('chat'); } catch (e) {}
      }
    };
    const name = String(title || '').trim() || peerDisplayName(cidStr);
    const titleText = /^\[[^\]]+\]\s/.test(name) ? name : ('[状态] ' + name);
    try {
      return sys.notify('social', titleText, body, opts) !== false;
    } catch (e) { return false; }
  }

  Y.statusConfig = {
    KEY: KEY, DEFAULT: DEFAULT, load: load, save: save, reset: reset, normalize: normalize,
    peerName: peerDisplayName, notifyChange: notifyChange, chatOff: chatOff
  };
})();
