/* yanio · 七个聊天框的统一权限（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）
   桌面设置「聊天框」页签读写；各聊天模块只读判断。
   存储键 yanio.chatperm.v1：
   - global：所有联系人共用的默认权限
   - byContact.<cid>.override：某位联系人单独覆盖（打开时复制全局，之后各改各的）
   权限块：
   - proact  允许 TA 在该框主动发消息
   - reply   允许 TA 在该框自动回复
   - fwdIn   允许 TA 把消息转发到这个框
   - fwdOut  允许把这些框里我说的话转发出去
   - snow    允许联系人留下的雪迹作品发到这个框（默认只发桌面「聊天」）
   另外记录每位联系人最近在哪个框说过话（active.<cid>.{box,at}），
   供回复设置「跟随当前聊天框」在设定时间内把 TA 的主动消息落回同一个框。
   批量管理：view 读全部联系人生效权限；setMany / setManyMap 按联系人批量开关；
   applyAll 连同全局默认一起切全部联系人；resetMany 批量恢复跟随全局。 */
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
    { id: 'tchat', name: 'tchat', hint: 'yoo 聊天' },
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
    { id: 'snow', name: '雪迹发送（聊天框）', hint: '联系人留下的雪迹作品可以发到这些聊天框；发到站内动态 / vchat 朋友圈 / qchat 动态不在这里，在回复设置 → 动态 → 雪迹图片发到动态平台' },
    { id: 'heart', name: '心跳显示（聊天框）', hint: 'TA 发来的消息旁可以按概率带心率 / 心跳；只在勾选的聊天框触发，关掉对应框或全部清空就完全不显示' }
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
      return { chat: true, sms: false, dm: false, qchat: false, vchat: false, tchat: false, music: false };
    }
    if (cap === 'fwdIn' || cap === 'fwdOut') {
      return { chat: true, sms: true, dm: true, qchat: false, vchat: false, tchat: false, music: false };
    }
    /* heart 与主动 / 自动回复一样默认七框全开 */
    return mapAll(true);
  }
  function defaults() {
    const g = {};
    CAP_IDS.forEach(function (c) { g[c] = defaultCap(c); });
    return { v: 1, global: g, byContact: {}, active: {} };
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  const ACTIVE_KEEP_MS = 7 * 24 * 3600e3;
  function normActive(raw) {
    const out = {};
    const src = (raw && typeof raw === 'object') ? raw : {};
    const now = Date.now();
    Object.keys(src).forEach(function (cid) {
      if (!cid || cid.length > 64) return;
      const it = src[cid];
      if (!it || typeof it !== 'object') return;
      if (BOX_IDS.indexOf(it.box) < 0) return;
      const at = Number(it.at);
      if (!isFinite(at) || at <= 0) return;
      if (now - at > ACTIVE_KEEP_MS) return;
      out[cid] = { box: it.box, at: Math.round(at) };
    });
    return out;
  }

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
    out.active = normActive(src.active);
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

  function cidOf(cid) { return String(cid == null || cid === '' ? (activeContactId() || 'ta') : cid); }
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
  function activeContactId() {
    try {
      if (root && root.Y && root.Y.contacts && root.Y.contacts.activeId) {
        const v = String(root.Y.contacts.activeId() || '');
        if (v) return v;
      }
    } catch (e) {}
    return 'ta';
  }
  /* 用户在某个聊天框里发消息 / 打开会话时记一下：只保留最近一次，同一框 2 秒内不重复写 */
  function markActive(box, cid) {
    if (BOX_IDS.indexOf(box) < 0) return false;
    const id = String(cid || activeContactId() || 'ta');
    if (!id || id.length > 64) return false;
    const doc = load();
    const now = Date.now();
    const cur = doc.active[id];
    if (cur && cur.box === box && now - cur.at < 2000) return false;
    if (!doc.active || typeof doc.active !== 'object') doc.active = {};
    doc.active[id] = { box: box, at: now };
    save(doc);
    return true;
  }
  function lastActive(cid) {
    const doc = load();
    const it = doc.active[cidOf(cid)];
    return it ? { box: it.box, at: it.at } : null;
  }
  /* 多联系人批量管理：一次读出全部联系人在某项权限下的实际映射，避免界面逐格反复读盘 */
  function view(cap, cids) {
    if (CAP_IDS.indexOf(cap) < 0) return null;
    const doc = load();
    const globalMap = doc.global[cap] || defaultCap(cap);
    const out = { cap: cap, global: clone(globalMap), contacts: {} };
    const list = Array.isArray(cids) ? cids : (cids == null ? [] : [cids]);
    list.forEach(function (raw) {
      const id = cidOf(raw);
      if (!id) return;
      const c = doc.byContact[id];
      const ov = !!(c && c.override === true);
      out.contacts[id] = {
        override: ov,
        map: clone((ov && c[cap]) ? c[cap] : globalMap)
      };
    });
    return out;
  }
  function ensureOverride(doc, id) {
    if (!doc.byContact[id] || doc.byContact[id].override !== true) {
      doc.byContact[id] = { override: true };
      CAP_IDS.forEach(function (c) { doc.byContact[id][c] = clone(doc.global[c] || defaultCap(c)); });
    }
    return doc.byContact[id];
  }
  /* 批量给多位联系人套用同一份 box 映射；跟随全局且结果与全局一致时不制造多余覆盖 */
  function setManyMap(cap, map, cids) {
    if (CAP_IDS.indexOf(cap) < 0 || !map || typeof map !== 'object') return load();
    const list = Array.isArray(cids) ? cids : (cids == null ? [] : [cids]);
    const doc = load();
    const g = doc.global[cap] || defaultCap(cap);
    const keys = BOX_IDS.filter(function (b) { return Object.prototype.hasOwnProperty.call(map, b); });
    if (!keys.length) return doc;
    let changed = false;
    const seen = {};
    list.forEach(function (raw) {
      const id = cidOf(raw);
      if (!id || seen[id]) return;
      seen[id] = true;
      const cur = doc.byContact[id];
      const ov = !!(cur && cur.override === true);
      if (!ov) {
        const same = keys.every(function (b) { return !!g[b] === !!map[b]; });
        if (same) return;
      }
      const c = ensureOverride(doc, id);
      if (!c[cap]) c[cap] = clone(g);
      keys.forEach(function (b) {
        const want = !!map[b];
        if (!!c[cap][b] !== want) { c[cap][b] = want; changed = true; }
      });
    });
    return changed ? save(doc) : doc;
  }
  function setMany(cap, box, on, cids) {
    if (BOX_IDS.indexOf(box) < 0) return load();
    const map = {};
    map[box] = !!on;
    return setManyMap(cap, map, cids);
  }
  /* 全部联系人一起切换：直接改全局默认，并同步已有单独覆盖，避免为未覆盖的联系人制造冗余覆盖 */
  function applyAll(cap, map) {
    if (CAP_IDS.indexOf(cap) < 0 || !map || typeof map !== 'object') return load();
    const keys = BOX_IDS.filter(function (b) { return Object.prototype.hasOwnProperty.call(map, b); });
    if (!keys.length) return load();
    const doc = load();
    if (!doc.global[cap]) doc.global[cap] = defaultCap(cap);
    keys.forEach(function (b) { doc.global[cap][b] = !!map[b]; });
    Object.keys(doc.byContact).forEach(function (id) {
      const c = doc.byContact[id];
      if (!c || c.override !== true) return;
      if (!c[cap]) c[cap] = clone(doc.global[cap]);
      keys.forEach(function (b) { c[cap][b] = !!map[b]; });
    });
    return save(doc);
  }
  function resetMany(cids) {
    const list = Array.isArray(cids) ? cids : (cids == null ? [] : [cids]);
    const doc = load();
    let changed = false;
    list.forEach(function (raw) {
      const id = cidOf(raw);
      if (id && doc.byContact[id]) { delete doc.byContact[id]; changed = true; }
    });
    return changed ? save(doc) : doc;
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
    view: view,
    setMany: setMany,
    setManyMap: setManyMap,
    applyAll: applyAll,
    resetMany: resetMany,
    summary: summary,
    markActive: markActive,
    lastActive: lastActive
  };
});
