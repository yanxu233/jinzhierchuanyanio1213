/* yanio · 六个聊天框的统一权限（聊天 / 短信 / 动态私信 / qchat / vchat / 音乐私信）
   桌面设置「聊天框」页签读写；各聊天模块只读判断。
   存储键 yanio.chatperm.v1：
   - global：所有联系人共用的默认权限
   - byContact.<cid>.override：某位联系人单独覆盖（打开时复制全局，之后各改各的）
   权限块：
   - proact  允许 TA 在该框主动发消息
   - reply   允许 TA 在该框自动回复
   - fwdIn   允许 TA 把消息转发到这个框
   - fwdOut  允许把这些框里我说的话转发出去
   - snow    允许联系人留下的雪迹作品发到这个框（默认只发桌面「聊天」） */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.YanioChatPerm = api;
    try { if (root.Y) root.Y.chatPerm = api; } catch (e) {}
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  const KEY = 'yanio.chatperm.v1';
  const RELAY_KEY = 'yanio.relay.v1';

  const BOXES = [
    { id: 'chat', name: '聊天', hint: '桌面第一页聊天' },
    { id: 'sms', name: '短信', hint: '桌面短信' },
    { id: 'dm', name: '动态私信', hint: '黑X 私信' },
    { id: 'qchat', name: 'qchat', hint: 'QQ 聊天' },
    { id: 'vchat', name: 'vchat', hint: '微信聊天' },
    { id: 'music', name: '音乐私信', hint: '一起听私信' }
  ];
  const BOX_IDS = BOXES.map(function (b) { return b.id; });
  const BOX_NAME = {};
  const BOX_HINT = {};
  BOXES.forEach(function (b) { BOX_NAME[b.id] = b.name; BOX_HINT[b.id] = b.hint; });

  const CAPS = [
    { id: 'proact', name: '主动发消息', hint: 'TA 可以自己先开口的聊天框（主动消息 / 查岗 / 音乐邀请）' },
    { id: 'reply', name: '自动回复', hint: '你发消息后 TA 可以自动回话的聊天框' },
    { id: 'fwdIn', name: '转发进入', hint: 'TA 转发消息时可以落到这些聊天框' },
    { id: 'fwdOut', name: '允许转发来源', hint: '只把这些聊天框里你说的话转给 TA' },
    { id: 'snow', name: '雪迹发送（聊天框）', hint: '联系人留下的雪迹作品可以发到这些聊天框；发到站内动态 / vchat 朋友圈 / qchat 动态不在这里，在回复设置 → 动态 → 雪迹图片发到动态平台' }
  ];
  const CAP_IDS = CAPS.map(function (c) { return c.id; });
  const CAP_NAME = {};
  const CAP_HINT = {};
  CAPS.forEach(function (c) { CAP_NAME[c.id] = c.name; CAP_HINT[c.id] = c.hint; });

  function mapAll(val) {
    const out = {};
    BOX_IDS.forEach(function (id) { out[id] = val; });
    return out;
  }
  function defaultCap(cap) {
    if (cap === 'snow') {
      return { chat: true, sms: false, dm: false, qchat: false, vchat: false, music: false };
    }
    if (cap === 'fwdIn' || cap === 'fwdOut') {
      return { chat: true, sms: true, dm: true, qchat: false, vchat: false, music: false };
    }
    return mapAll(true);
  }
  function defaults() {
    const g = {};
    CAP_IDS.forEach(function (c) { g[c] = defaultCap(c); });
    return { v: 1, global: g, byContact: {} };
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function storage() {
    try { return root && root.localStorage ? root.localStorage : null; } catch (e) { return null; }
  }
  function readRaw() {
    try {
      const st = storage();
      const raw = st ? st.getItem(KEY) : null;
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function readRelay() {
    try {
      const st = storage();
      const raw = st ? st.getItem(RELAY_KEY) : null;
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function normMap(raw, def) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const out = {};
    BOX_IDS.forEach(function (id) {
      out[id] = Object.prototype.hasOwnProperty.call(src, id) ? !!src[id] : !!def[id];
    });
    return out;
  }
  function normCaps(raw, defGlobal) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const out = {};
    CAP_IDS.forEach(function (c) {
      const def = (defGlobal && defGlobal[c]) ? defGlobal[c] : defaultCap(c);
      out[c] = normMap(src[c], def);
    });
    return out;
  }
  /* 首次升级：把旧的跨页转发两个方向开关迁进新的转发来源权限，老用户行为不变 */
  function migrateFromRelay(doc) {
    const relay = readRelay();
    if (!relay || typeof relay !== 'object') return doc;
    const f = relay.fwd;
    if (!f || typeof f !== 'object') return doc;
    if (f.chat === false) doc.global.fwdOut.chat = false;
    if (f.sms === false) {
      doc.global.fwdOut.sms = false;
      doc.global.fwdOut.dm = false;
    }
    return doc;
  }
  function normalize(raw) {
    const out = defaults();
    const src = (raw && typeof raw === 'object') ? raw : null;
    if (!src) return migrateFromRelay(out);
    out.global = normCaps(src.global, out.global);
    const bc = (src.byContact && typeof src.byContact === 'object') ? src.byContact : {};
    Object.keys(bc).forEach(function (cid) {
      if (!cid || cid.length > 64) return;
      const c = bc[cid];
      if (!c || typeof c !== 'object' || c.override !== true) return;
      out.byContact[cid] = Object.assign({ override: true }, normCaps(c, out.global));
    });
    return out;
  }

  function load() {
    return normalize(readRaw());
  }
  function save(doc) {
    const out = normalize(doc);
    let text = '';
    try {
      const st = storage();
      text = JSON.stringify(out);
      if (st) st.setItem(KEY, text);
    } catch (e) {
      try { if (root && root.Y && root.Y.util && root.Y.util.saveFail) root.Y.util.saveFail(); } catch (e2) {}
      return out;
    }
    emit(text);
    return out;
  }
  function emit(text) {
    try {
      const detail = { key: KEY };
      if (root && typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('yanio:chatperm', { detail: detail }));
      }
    } catch (e) {}
    try {
      if (!root || !root.dispatchEvent || typeof root.StorageEvent !== 'function') return;
      let ev = null;
      try {
        ev = new root.StorageEvent('storage', {
          key: KEY, newValue: text == null ? null : String(text), oldValue: null,
          storageArea: storage(), url: location.href
        });
      } catch (e) { ev = null; }
      if (ev) root.dispatchEvent(ev);
    } catch (e) {}
  }

  function cidOf(cid) { return String(cid == null || cid === '' ? 'ta' : cid); }
  function hasOverride(cid) {
    const doc = load();
    const c = doc.byContact[cidOf(cid)];
    return !!(c && c.override === true);
  }
  function effectiveMap(cap, cid, doc) {
    if (CAP_IDS.indexOf(cap) < 0) return mapAll(false);
    const d = doc || load();
    const id = cidOf(cid);
    const c = d.byContact[id];
    if (c && c.override === true && c[cap]) return c[cap];
    return d.global[cap] || defaultCap(cap);
  }
  function can(cap, box, cid) {
    if (BOX_IDS.indexOf(box) < 0) return false;
    const m = effectiveMap(cap, cid);
    return !!m[box];
  }
  function allowed(cap, cid) {
    const m = effectiveMap(cap, cid);
    return BOX_IDS.filter(function (b) { return !!m[b]; });
  }
  function globalMap(cap) {
    return clone(load().global[cap] || defaultCap(cap));
  }
  function setGlobal(cap, box, on) {
    if (CAP_IDS.indexOf(cap) < 0 || BOX_IDS.indexOf(box) < 0) return load();
    const doc = load();
    if (!doc.global[cap]) doc.global[cap] = defaultCap(cap);
    doc.global[cap][box] = !!on;
    return save(doc);
  }
  function setGlobalAll(cap, on) {
    if (CAP_IDS.indexOf(cap) < 0) return load();
    const doc = load();
    doc.global[cap] = mapAll(!!on);
    return save(doc);
  }
  function setContactOverride(cid, on) {
    const id = cidOf(cid);
    const doc = load();
    if (!on) {
      delete doc.byContact[id];
      return save(doc);
    }
    if (!doc.byContact[id] || doc.byContact[id].override !== true) {
      const c = { override: true };
      CAP_IDS.forEach(function (cap) { c[cap] = clone(doc.global[cap] || defaultCap(cap)); });
      doc.byContact[id] = c;
      return save(doc);
    }
    return doc;
  }
  function setContact(cap, box, on, cid) {
    if (CAP_IDS.indexOf(cap) < 0 || BOX_IDS.indexOf(box) < 0) return load();
    const id = cidOf(cid);
    const doc = load();
    if (!doc.byContact[id] || doc.byContact[id].override !== true) {
      doc.byContact[id] = { override: true };
      CAP_IDS.forEach(function (c) { doc.byContact[id][c] = clone(doc.global[c] || defaultCap(c)); });
    }
    if (!doc.byContact[id][cap]) doc.byContact[id][cap] = clone(doc.global[cap] || defaultCap(cap));
    doc.byContact[id][cap][box] = !!on;
    return save(doc);
  }
  function resetContact(cid) {
    const id = cidOf(cid);
    const doc = load();
    if (doc.byContact[id]) {
      delete doc.byContact[id];
      return save(doc);
    }
    return doc;
  }
  function resetAll() {
    return save(defaults());
  }
  /* 按聊天框汇总一行摘要，给设置 / 查岗页面展示 */
  function summary(cap, cid, sep) {
    const arr = allowed(cap, cid).map(function (b) { return BOX_NAME[b] || b; });
    return arr.length ? arr.join(sep || ' / ') : '全部关闭';
  }

  return {
    KEY: KEY,
    BOXES: clone(BOXES),
    BOX_IDS: BOX_IDS.slice(),
    BOX_NAME: clone(BOX_NAME),
    BOX_HINT: clone(BOX_HINT),
    CAPS: clone(CAPS),
    CAP_IDS: CAP_IDS.slice(),
    CAP_NAME: clone(CAP_NAME),
    CAP_HINT: clone(CAP_HINT),
    DEFAULTS: defaults(),
    defaultCap: function (cap) { return clone(defaultCap(cap)); },
    normalize: normalize,
    load: load,
    save: save,
    can: can,
    allowed: allowed,
    effective: function (cap, cid) { return clone(effectiveMap(cap, cid)); },
    globalMap: globalMap,
    setGlobal: setGlobal,
    setGlobalAll: setGlobalAll,
    hasOverride: hasOverride,
    setContactOverride: setContactOverride,
    setContact: setContact,
    resetContact: resetContact,
    resetAll: resetAll,
    summary: summary
  };
});
