/* yanio · 多联系人共享层（注册表 / 每联系人聊天存档 / 身份覆盖）
   设计目标：
   - 旧数据零迁移成本：当前联系人（默认 id=ta）的聊天记录仍在 yanio.chat.v1；
   - 新增联系人各自一份聊天记录，切到谁就把谁的那份放到 yanio.chat.v1，
     其余联系人存 yanio.chat.v1.archive.<id>，所有直读 yanio.chat.v1 的旧模块自动跟随当前联系人；
   - 通讯录列表、每个联系人的昵称 / 头像 / 号码存在 yanio.contacts.v1；
   - 对外暴露 Y.contacts（Home.contacts 也可用）：list/get/add/remove/switch/rename/
     setName/setAvatar/name/contactName/chatDoc/saveChatDoc/patchChatDoc/weightedPick。 */
(function () {
  const Y = window.Y;
  if (!Y) return;
  const KEY = 'yanio.contacts.v1';
  const CHAT_KEY = 'yanio.chat.v1';
  const ARCHIVE_PREFIX = 'yanio.chat.v1.archive.';
  const STYLE_KEY = 'yanio.chat.style.v1';
  const UI_KEY = 'yanio.x.ui.v1';
  const HOME_KEY = 'yanio.glass.home.v1';
  const NAME_MAX = 16;
  const CTXS = ['chat', 'sms', 'moments'];
  /* 其他页面（除通讯录 / 短信外）的账号昵称：只作账号资料，不能覆盖固定的通讯录昵称 */
  const ACCOUNT_NICK_KEYS = ['chat', 'music', 'moments', 'vchat', 'qchat'];
  /* 一位联系人在各应用里的账号开关；旧数据没有 accounts 字段时默认全部开启，保持原行为 */
  const ACCOUNT_KEYS = ['chat', 'sms', 'music', 'moments', 'vchat', 'qchat', 'tchat'];
  const ACCOUNT_ALIAS = { dm: 'moments' };
  function accountKey(key) {
    const k = String(key || '');
    return ACCOUNT_ALIAS[k] || k;
  }
  function normAccounts(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    ACCOUNT_KEYS.forEach(function (k) {
      out[k] = Object.prototype.hasOwnProperty.call(raw, k) ? !!raw[k] : true;
    });
    return out;
  }
  function accountsOfEntry(c) {
    const out = {};
    const stored = c && c.accounts ? normAccounts(c.accounts) : null;
    ACCOUNT_KEYS.forEach(function (k) { out[k] = stored ? !!stored[k] : true; });
    return out;
  }

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  /* IndexedDB 内存 shim 生效时提供每键版本号；退回原生模式返回 null，改用轻量指纹。 */
  function storageRev(key) {
    try {
      const S = window.YanioStorage;
      if (S && typeof S.rev === 'function') {
        const r = S.rev(key);
        if (r != null) return r;
      }
    } catch (e) {}
    return null;
  }
  function countSorted(times, since) {
    let lo = 0, hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= since) lo = mid + 1;
      else hi = mid;
    }
    return times.length - lo;
  }
  function writeJSONRaw(key, val) {
    let raw;
    try {
      raw = JSON.stringify(val);
      localStorage.setItem(key, raw);
      return raw;
    } catch (e) {
      try { if (Y.util && Y.util.saveFail) Y.util.saveFail(); } catch (e2) {}
      return null;
    }
  }
  function writeJSON(key, val) {
    return writeJSONRaw(key, val) != null;
  }
  function clean(v, max) {
    return String(v == null ? '' : v).trim().slice(0, max || NAME_MAX);
  }
  function defaultPeer(v) {
    v = clean(v);
    return !v || v === '联系人' || v === 'TA' || v === 'ta' || v === '梦角' || v === '言';
  }
  function uid() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); } catch (e) {}
  }
  function fireStorage(key, newValue) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', {
          key: key, newValue: newValue == null ? null : String(newValue),
          oldValue: null, storageArea: localStorage, url: location.href
        });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = key;
        ev.newValue = newValue == null ? null : String(newValue);
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }

  function collectMrefsFromString(str, out) {
    if (!str || typeof str !== 'string' || str.indexOf('mref:') < 0) return;
    const re = /mref:([A-Za-z0-9._-]+)/g;
    let m;
    while ((m = re.exec(str))) { if (m[1]) out[m[1]] = 1; }
  }
  function collectMrefs(node, out) {
    if (!node) return;
    if (typeof node === 'string') { collectMrefsFromString(node, out); return; }
    if (Array.isArray(node)) { node.forEach(function (x) { collectMrefs(x, out); }); return; }
    if (typeof node === 'object') {
      Object.keys(node).forEach(function (k) { collectMrefs(node[k], out); });
    }
  }
  function archiveKey(id) { return ARCHIVE_PREFIX + id; }
  function rawChatDoc() {
    const d = readJSON(CHAT_KEY, null);
    return d && typeof d === 'object' ? d : null;
  }
  function styleRaw() {
    const o = readJSON(STYLE_KEY, null);
    return o && typeof o === 'object' ? o : {};
  }
  function currentMe() {
    const d = rawChatDoc();
    let me = String((d && d.profile && d.profile.me) || '').trim();
    if (!me || me === '我' || me === '序') me = '用户';
    return me;
  }
  function seedDoc(c) {
    return {
      v: 1,
      profile: {
        id: c.id,
        name: nameOf(c, 'chat'),
        me: currentMe(),
        status: 'yanio · 在线',
        avatarImg: '',
        signature: ''
      },
      messages: [],
      meta: { seededAt: Date.now(), cardSeeded: true, taFavSeeded: true, used: {}, lastReplyAt: 0, statusAt: Date.now() }
    };
  }
  function normEntry(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const id = clean(raw.id, 64);
    if (!id) return null;
    const nicks = {};
    if (raw.nicks && typeof raw.nicks === 'object' && !Array.isArray(raw.nicks)) {
      ACCOUNT_NICK_KEYS.forEach(function (k) {
        const v = clean(raw.nicks[k], NAME_MAX);
        if (v) nicks[k] = v;
      });
    }
    const e = {
      id: id,
      name: clean(raw.name) || '联系人',
      number: clean(raw.number, 8) || String(520 + idx),
      createdAt: Number(raw.createdAt) || Date.now(),
      names: raw.names && typeof raw.names === 'object' ? {
        sms: clean(raw.names.sms) || '',
        moments: clean(raw.names.moments) || ''
      } : {},
      nicks: nicks
    };
    if (typeof raw.avatar === 'string' && raw.avatar) e.avatar = raw.avatar;
    const acc = normAccounts(raw.accounts);
    if (acc) e.accounts = acc;
    return e;
  }
  function normCtx(raw, list, activeId) {
    const seen = {};
    (list || []).forEach(function (c) { if (c && c.id) seen[c.id] = 1; });
    const src = raw && typeof raw === 'object' ? raw : {};
    let sms = clean(src.sms, 64);
    let dm = clean(src.dm, 64);
    if (!sms || !seen[sms]) sms = activeId;
    if (!dm || !seen[dm]) dm = activeId;
    return { sms: sms, dm: dm };
  }
  function normReg(raw) {
    const o = raw && typeof raw === 'object' ? raw : {};
    const list = [];
    const seen = {};
    (Array.isArray(o.list) ? o.list : []).forEach(function (x, i) {
      const e = normEntry(x, i);
      if (!e || seen[e.id]) return;
      seen[e.id] = 1;
      list.push(e);
    });
    let activeId = clean(o.activeId, 64);
    if (!list.length) return null;
    if (!activeId || !seen[activeId]) activeId = list[0].id;
    return {
      v: 1,
      activeId: activeId,
      list: list,
      nextNumber: Math.max(521, Number(o.nextNumber) || (520 + list.length + 1)),
      stealTimerAt: Number(o.stealTimerAt) || 0,
      activeByCtx: normCtx(o.activeByCtx, list, activeId)
    };
  }

  /* ---------------- 初始化 / 迁移 ---------------- */
  let reg = null;
  function ensure() {
    if (reg) return reg;
    const raw = readJSON(KEY, null);
    reg = normReg(raw);
    if (reg) {
      const ac = raw && raw.activeByCtx && typeof raw.activeByCtx === 'object' ? raw.activeByCtx : null;
      if (!ac || ac.sms !== reg.activeByCtx.sms || ac.dm !== reg.activeByCtx.dm) saveReg();
      return reg;
    }
    /* 第一次启用多联系人：把当前聊天档案收编成默认联系人 */
    const doc = rawChatDoc();
    const p = (doc && doc.profile) || {};
    const st = styleRaw();
    const id = clean(p.id, 64) || 'ta';
    let name = clean(p.name);
    if (defaultPeer(name)) {
      const sms = clean(st.smsName);
      const peer = clean(st.peer);
      name = !defaultPeer(sms) ? sms : (!defaultPeer(peer) ? peer : (name || '联系人'));
    }
    const entry = {
      id: id,
      name: name || '联系人',
      number: '520',
      createdAt: Date.now(),
      names: {}
    };
    if (typeof st.peerAvatar === 'string' && st.peerAvatar) entry.avatar = st.peerAvatar;
    reg = { v: 1, activeId: id, list: [entry], nextNumber: 521, stealTimerAt: 0, activeByCtx: { sms: id, dm: id } };
    writeJSON(KEY, reg);
    /* 聊天档案补上 id / name；全新空白站也先建一份空档案，旧代码读 profile 不再拿到 null */
    const base = doc || { v: 1, profile: {}, messages: [], meta: {} };
    if (!base.profile) base.profile = {};
    if (!base.profile.id) base.profile.id = id;
    if (!base.profile.name) base.profile.name = entry.name;
    if (!base.profile.me) base.profile.me = '用户';
    if (!base.profile.status) base.profile.status = 'yanio · 在线';
    if (!Array.isArray(base.messages)) base.messages = [];
    if (!base.meta) base.meta = {};
    if (!base.v) base.v = 1;
    writeJSON(CHAT_KEY, base);
    return reg;
  }
  function saveReg() {
    if (!reg) return false;
    return writeJSON(KEY, reg);
  }
  function mode() {
    /* 多联系人统一名片：一位联系人只有一个昵称/头像，不再按场景拆 */
    return 'shared';
  }
  function nameOf(c, ctx) {
    if (!c) return '联系人';
    return clean(c.name) || '联系人';
  }
  function getEntry(id) {
    const r = ensure();
    id = String(id || r.activeId);
    for (let i = 0; i < r.list.length; i++) {
      if (r.list[i].id === id) return r.list[i];
    }
    return null;
  }

  /* ---------------- 聊天存档 ---------------- */
  function ensureDocShape(doc, c) {
    if (!doc || typeof doc !== 'object') doc = seedDoc(c);
    if (!doc.profile || typeof doc.profile !== 'object') doc.profile = {};
    if (!doc.profile.id) doc.profile.id = c.id;
    if (!doc.profile.name) doc.profile.name = nameOf(c, 'chat');
    if (!doc.profile.me) doc.profile.me = currentMe();
    if (!Array.isArray(doc.messages)) doc.messages = [];
    if (!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
    if (!doc.v) doc.v = 1;
    return doc;
  }
  function chatDoc(id) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return null;
    let doc = null;
    if (id === r.activeId) doc = rawChatDoc();
    else doc = readJSON(archiveKey(id), null);
    if (!doc || typeof doc !== 'object') doc = seedDoc(c);
    return ensureDocShape(doc, c);
  }
  function saveChatDoc(id, doc) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    doc = ensureDocShape(doc, c);
    let ok = false;
    if (id === r.activeId) {
      const raw = writeJSONRaw(CHAT_KEY, doc);
      ok = raw != null;
      if (ok) fireStorage(CHAT_KEY, raw);
    } else {
      const raw = writeJSONRaw(archiveKey(id), doc);
      ok = raw != null;
      if (ok) fireStorage(archiveKey(id), raw);
    }
    emit('yanio:contacts-changed', { id: id, reason: 'chat' });
    return ok;
  }
  function patchChatDoc(id, fn) {
    const doc = chatDoc(id);
    if (!doc) return null;
    const out = fn(doc);
    saveChatDoc(id, doc);
    return out == null ? doc : out;
  }

  /* ---------------- 联系人增删改切 ---------------- */
  function setName(id, name, ctx, fromIdentity) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
    let v = clean(name);
    if (!v) v = '联系人';
    const oldName = c.name;
    c.name = v;
    c.names = {};
    saveReg();
    /* 通讯录 / 其他入口直接改名时，同步写回该联系人的身份桶（昵称） */
    if (!fromIdentity && rawSetName && ID) {
      try {
        rawSetName.call(ID, ctx, 'peer', v, { remember: false, silent: true, contactId: id });
      } catch (e) {}
    }
    /* 同步该联系人聊天档案里的显示名（聊天 / 共用池场景） */
    if (ctx === 'chat' || mode() === 'shared') {
      const doc = chatDoc(id);
      if (doc && doc.profile) {
        const next = nameOf(c, 'chat');
        if (doc.profile.name !== next) {
          doc.profile.name = next;
          saveChatDoc(id, doc);
        }
      }
    }
    /* 动态 / 评论 / 点赞里的旧作者名也一起换，旧数据没带 byId 时也不会停在旧名字 */
    if (oldName && oldName !== v) {
      try { if (window.Home && typeof window.Home.momentsRenamePeer === 'function') window.Home.momentsRenamePeer(oldName, v, id); } catch (e) {}
    }
    emit('yanio:contacts-changed', { id: id, reason: 'name' });
    emit('yanio:identity', { ctx: ctx, who: 'peer', contactId: id });
    return true;
  }
  /* ---------------- 账号昵称（其他页面用，不影响通讯录固定昵称） ---------------- */
  function accountNick(id, account) {
    const c = getEntry(id);
    if (!c || !c.nicks || typeof c.nicks !== 'object') return '';
    account = String(account || '');
    if (ACCOUNT_NICK_KEYS.indexOf(account) < 0) return '';
    return clean(c.nicks[account], NAME_MAX);
  }
  function setAccountNick(id, account, name) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    account = String(account || '');
    if (ACCOUNT_NICK_KEYS.indexOf(account) < 0) return false;
    if (!c.nicks || typeof c.nicks !== 'object') c.nicks = {};
    const v = clean(name, NAME_MAX);
    const nv = v && v !== c.name ? v : '';
    if (nv) c.nicks[account] = nv;
    else delete c.nicks[account];
    saveReg();
    emit('yanio:contacts-changed', { id: id, reason: 'account-nick', account: account });
    emit('yanio:identity', { ctx: account === 'moments' ? 'moments' : (account === 'sms' ? 'sms' : 'chat'), who: 'peer', contactId: id });
    return true;
  }
  /* 清空某位联系人的全部账号昵称（通讯录固定昵称不动） */
  function clearAccountNicks(id) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    if (!c.nicks || typeof c.nicks !== 'object' || !Object.keys(c.nicks).length) return true;
    c.nicks = {};
    saveReg();
    emit('yanio:contacts-changed', { id: id, reason: 'account-nick', account: 'all' });
    emit('yanio:identity', { ctx: 'chat', who: 'peer', contactId: id });
    return true;
  }
  /* 联系人头像统一存媒体库 mref：dataURL 进媒体库，blob: 反查回 mref */
  function toAvaRef(data) {
    let v = typeof data === 'string' ? data : '';
    if (!v || v.indexOf('mref:') === 0) return v;
    const M = window.Y && Y.store && Y.store.media;
    if (M) {
      try { if (M.refFromSrc) { const r = M.refFromSrc(v); if (r) return r; } } catch (e) {}
      if (v.indexOf('data:') === 0) {
        try { const r = M.hold ? M.hold(v, 'ava') : ''; if (r && r.indexOf('mref:') === 0) return r; } catch (e) {}
      }
    }
    return v;
  }
  /* 对外展示用：把 mref 换成 blob:/data: 地址，旧 dataURL / 外链原样返回 */
  function resolveAva(v) {
    const s = typeof v === 'string' ? v : '';
    if (!s) return '';
    if (s.indexOf('mref:') === 0) {
      const M = window.Y && Y.store && Y.store.media;
      if (M) {
        try {
          const u = M.src ? (M.src(s) || '') : '';
          if (u) return u;
          const raw = M.raw ? (M.raw(s) || '') : '';
          if (raw && /^data:image\//i.test(raw)) return raw;
        } catch (e) {}
      }
      return '';
    }
    return /^(?:data:image\/|blob:|https?:\/\/|\/|\.\/|assets\/)/i.test(s) ? s : '';
  }
  function setAvatar(id, data, fromIdentity, ctx) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    const v = toAvaRef(data);
    if (v) c.avatar = v; else delete c.avatar;
    saveReg();
    /* 通讯录 / 联系人资料页直接换头像时，同步写回该联系人的身份桶（默认通讯录场景） */
    if (!fromIdentity && rawSetAvatar && ID) {
      try {
        rawSetAvatar.call(ID, ctx || 'sms', 'peer', v, { silent: true, contactId: id });
      } catch (e) {}
    }
    emit('yanio:contacts-changed', { id: id, reason: 'avatar' });
    emit('yanio:identity', { ctx: ctx || 'chat', who: 'peer', contactId: id });
    return true;
  }
  /* ---------------- 联系人的账号开关（每个应用独立） ---------------- */
  function accountsOf(id) {
    const c = getEntry(id);
    return accountsOfEntry(c);
  }
  function accountOn(id, key) {
    const c = getEntry(id);
    if (!c) return false;
    key = accountKey(key);
    if (ACCOUNT_KEYS.indexOf(key) < 0) return true;
    const map = accountsOfEntry(c);
    return !!map[key];
  }
  function otherAccountContact(skipId, key) {
    const r = ensure();
    for (let i = 0; i < r.list.length; i++) {
      const c = r.list[i];
      if (!c || c.id === skipId) continue;
      if (accountOn(c.id, key)) return c.id;
    }
    return '';
  }
  function setAccounts(id, patch, opts) {
    const r = ensure();
    id = String(id || r.activeId);
    const c = getEntry(id);
    if (!c) return false;
    const map = accountsOfEntry(c);
    let changed = false;
    const touched = [];
    if (patch && typeof patch === 'object') {
      ACCOUNT_KEYS.forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(patch, k)) return;
        const val = !!patch[k];
        if (map[k] !== val) { map[k] = val; changed = true; }
        touched.push(k);
      });
    }
    if (!changed && c.accounts) return true;
    c.accounts = map;
    saveReg();
    touched.forEach(function (k) {
      emit('yanio:contacts-changed', { id: id, reason: 'accounts', account: k, on: !!map[k] });
    });
    if (!(opts && opts.quiet)) {
      const offs = touched.filter(function (k) { return !map[k]; });
      if (offs.indexOf('sms') >= 0 && r.activeByCtx && String(r.activeByCtx.sms) === id) {
        const next = otherAccountContact(id, 'sms');
        if (next) {
          r.activeByCtx.sms = next;
          saveReg();
          emit('yanio:context-switched', { ctx: 'sms', id: next, from: id });
        }
      }
      if (offs.indexOf('moments') >= 0 && r.activeByCtx && String(r.activeByCtx.dm) === id) {
        const next = otherAccountContact(id, 'moments');
        if (next) {
          r.activeByCtx.dm = next;
          saveReg();
          emit('yanio:context-switched', { ctx: 'dm', id: next, from: id });
        }
      }
      if (offs.indexOf('chat') >= 0 && String(r.activeId) === id) {
        const next = otherAccountContact(id, 'chat');
        if (next) switchTo(next);
      }
    }
    emit('yanio:identity', { ctx: 'chat', who: 'peer', contactId: id });
    return true;
  }
  function setAccount(id, key, on) {
    key = accountKey(key);
    if (ACCOUNT_KEYS.indexOf(key) < 0) return false;
    const patch = {};
    patch[key] = !!on;
    return setAccounts(id, patch);
  }

  function add(opts) {
    opts = opts || {};
    const r = ensure();
    let id = uid();
    while (getEntry(id)) id = uid();
    const name = clean(opts.name) || '联系人';
    const number = clean(opts.number, 8) || String(r.nextNumber || 521);
    r.nextNumber = Math.max(Number(r.nextNumber) || 521, Number(number) || 0) + 1;
    const c = { id: id, name: name, number: number, createdAt: Date.now(), names: {}, nicks: {} };
    if (opts.accounts && typeof opts.accounts === 'object' && !Array.isArray(opts.accounts)) {
      const acc = {};
      ACCOUNT_KEYS.forEach(function (k) { acc[k] = !!opts.accounts[k]; });
      c.accounts = acc;
    } else {
      const acc = {};
      ACCOUNT_KEYS.forEach(function (k) { acc[k] = true; });
      c.accounts = acc;
    }
    const ava = toAvaRef(opts.avatar);
    if (ava) c.avatar = ava;
    r.list.push(c);
    saveReg();
    /* 预建一份空白聊天档案 */
    const doc = seedDoc(c);
    writeJSON(archiveKey(id), doc);
    emit('yanio:contacts-changed', { id: id, reason: 'add' });
    return c;
  }
  function remove(id) {
    const r = ensure();
    id = String(id || '');
    if (!id || r.list.length <= 1) return false;
    const hit = getEntry(id);
    if (!hit) return false;
    /* 旧单联系人数据没有 byId：只归最初默认联系人（列表第一位），删别人不能按同名误删 */
    const legacyOwner = r.list[0] && r.list[0].id ? String(r.list[0].id) : '';
    if (r.activeId === id) {
      const other = r.list.filter(function (x) { return x.id !== id; })[0];
      if (other) switchTo(other.id);
    }
    /* 删除前收集这位联系人的图片引用，清完数据后若没有别处引用，再从媒体库删掉，避免孤儿图 */
    const removedRefs = {};
    try {
      collectMrefs(hit, removedRefs);
      collectMrefs(readJSON(archiveKey(id), null), removedRefs);
      collectMrefs(readJSON('yanio.phone.v1.' + id, null), removedRefs);
      collectMrefs(readJSON('yanio.phone.shots.v1.' + id, null), removedRefs);
      const st0 = window.Y && window.Y.store;
      if (st0 && st0.materials) collectMrefs(st0.materials(id), removedRefs);
      const sty0 = readJSON(STYLE_KEY, null);
      if (sty0 && sty0.contactCards && sty0.contactCards[id]) collectMrefs(sty0.contactCards[id], removedRefs);
      const home0 = readJSON('yanio.glass.home.v1', null);
      if (home0 && Array.isArray(home0.sms)) {
        home0.sms.forEach(function (t) {
          if (t && (t.id === 'sms-' + id || t.id === 'dm-' + id)) collectMrefs(t, removedRefs);
        });
      }
    } catch (e) {}
    const prevSmsCtx = r.activeByCtx && r.activeByCtx.sms ? String(r.activeByCtx.sms) : '';
    const prevDmCtx = r.activeByCtx && r.activeByCtx.dm ? String(r.activeByCtx.dm) : '';
    r.list = r.list.filter(function (x) { return x.id !== id; });
    if (r.activeId === id) r.activeId = r.list[0].id;
    if (!r.activeByCtx) r.activeByCtx = normCtx(null, r.list, r.activeId);
    if (r.activeByCtx.sms === id || !getEntry(r.activeByCtx.sms)) r.activeByCtx.sms = r.activeId;
    if (r.activeByCtx.dm === id || !getEntry(r.activeByCtx.dm)) r.activeByCtx.dm = r.activeId;
    saveReg();
    /* 删掉的是短信 / 私信页当前选中的联系人：补发 context-switched，让页面立刻换到新联系人 */
    if (prevSmsCtx === id && r.activeByCtx.sms !== prevSmsCtx) {
      emit('yanio:context-switched', { ctx: 'sms', id: String(r.activeByCtx.sms), from: id });
    }
    if (prevDmCtx === id && r.activeByCtx.dm !== prevDmCtx) {
      emit('yanio:context-switched', { ctx: 'dm', id: String(r.activeByCtx.dm), from: id });
    }
    try { localStorage.removeItem(archiveKey(id)); } catch (e) {}
    /* 素材库可能整份在 IndexedDB（localStorage 只剩标记），统一走 store 的清理入口 */
    try {
      const st = window.Y && window.Y.store;
      if (st && st.wipeMaterials) st.wipeMaterials(id);
      if (st && st.wipePhone) st.wipePhone(id);
    } catch (e) {}
    ['yanio.phone.v1.' + id, 'yanio.phone.shots.v1.' + id, 'yanio.materials.v1.' + id].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    try { localStorage.removeItem('yanio.status.chat.cards.v1.' + id); } catch (e) {}
    try { localStorage.removeItem('yanio.status.mood.cards.v1.' + id); } catch (e) {}
    /* 按联系人保存的配置 / 话费 / 社交队列 / 查岗记录一起清掉，避免删了人还留一份设置 */
    ['yanio.reply.v1', 'yanio.x.social.cfg.v1', 'yanio.relay.v1', 'yanio.status.cfg.v1',
      'yanio.call.credit.v1', 'yanio.call.prefs.v1', 'yanio.touch.v1', 'yanio.snow.v1', 'yanio.wenxin.v1',
      'yanio.mailbox.v1', 'yanio.compass.v1'].forEach(function (k) {
      const doc = readJSON(k, null);
      if (!doc || typeof doc !== 'object') return;
      let dirty = false;
      if (doc.byContact && typeof doc.byContact === 'object' && Object.prototype.hasOwnProperty.call(doc.byContact, id)) {
        delete doc.byContact[id];
        dirty = true;
      }
      if (k === 'yanio.relay.v1' && Array.isArray(doc.checks)) {
        const before = doc.checks.length;
        doc.checks = doc.checks.filter(function (r) { return !(r && String(r.contactId || '') === id); });
        if (doc.checks.length !== before) dirty = true;
      }
      if (dirty) {
        writeJSON(k, doc);
        fireStorage(k, JSON.stringify(doc));
      }
    });
    try {
      const ddz = readJSON('yanio.ddz.v1', null);
      if (ddz && typeof ddz === 'object') {
        let dirty = false;
        let seatsDirty = false;
        if (ddz.room && Array.isArray(ddz.room.seats)) {
          ddz.room.seats = ddz.room.seats.map(function (s) {
            if (s && s.kind === 'contact' && String(s.contactId || '') === id) { seatsDirty = true; dirty = true; return null; }
            return s;
          });
        }
        if (seatsDirty && ddz.room && Array.isArray(ddz.room.log)) {
          ddz.room.log.push({ at: Date.now(), text: '联系人已删除，座位已空出。' });
        }
        if (ddz.favor && typeof ddz.favor === 'object' && Object.prototype.hasOwnProperty.call(ddz.favor, id)) {
          delete ddz.favor[id];
          dirty = true;
        }
        if (dirty) {
          writeJSON('yanio.ddz.v1', ddz);
          fireStorage('yanio.ddz.v1', JSON.stringify(ddz));
        }
      }
    } catch (e) {}
    try {
      const soc = readJSON('yanio.x.social.v1', null);
      if (soc && typeof soc === 'object') {
        let dirty = false;
        if (Array.isArray(soc.pending)) {
          const before = soc.pending.length;
          soc.pending = soc.pending.filter(function (ev) { return !(ev && String(ev.byId || '') === id); });
          if (soc.pending.length !== before) dirty = true;
        }
        if (soc.next && typeof soc.next === 'object' && Object.prototype.hasOwnProperty.call(soc.next, id)) {
          delete soc.next[id]; dirty = true;
        }
        if (soc.lastShotAtBy && typeof soc.lastShotAtBy === 'object' && Object.prototype.hasOwnProperty.call(soc.lastShotAtBy, id)) {
          delete soc.lastShotAtBy[id]; dirty = true;
        }
        if (dirty) {
          writeJSON('yanio.x.social.v1', soc);
          fireStorage('yanio.x.social.v1', JSON.stringify(soc));
        }
      }
    } catch (e) {}
    /* 清掉该联系人的短信 / 私信会话、发过的动态与互动、动态资料、状态分桶 */
    try {
      const names = [hit.name, hit.names && hit.names.sms, hit.names && hit.names.moments].filter(Boolean);
      const isMine = function (x) {
        if (!x || typeof x !== 'object') return false;
        if (x.byId) return String(x.byId) === id;
        if (x.viaSenderId) return String(x.viaSenderId) === id;
        if (x.me) return false;
        /* 无 byId 的旧记录只归默认联系人，同名联系人不能互相误删 */
        if (id !== legacyOwner) return false;
        return !!x.by && names.indexOf(String(x.by)) >= 0;
      };
      const home = readJSON('yanio.glass.home.v1', null);
      if (home && typeof home === 'object') {
        let changed = false;
        if (Array.isArray(home.sms)) {
          const before = home.sms.length;
          home.sms = home.sms.filter(function (t) {
            return !(t && (t.id === 'sms-' + id || t.id === 'dm-' + id));
          });
          if (home.sms.length !== before) changed = true;
        }
        if (Array.isArray(home.moments)) {
          const before = home.moments.length;
          home.moments = home.moments.filter(function (m) {
            if (!m || typeof m !== 'object') return false;
            if (m.by && isMine(m)) return false;
            return true;
          });
          if (home.moments.length !== before) changed = true;
          home.moments.forEach(function (m) {
            if (!m || typeof m !== 'object') return;
            ['likes', 'reposts', 'comments'].forEach(function (key) {
              if (!Array.isArray(m[key])) return;
              const b = m[key].length;
              m[key] = m[key].filter(function (x) { return !isMine(x); });
              if (m[key].length !== b) changed = true;
            });
          });
        }
        if (Array.isArray(home.calls)) {
          const before = home.calls.length;
          home.calls = home.calls.filter(function (c) {
            if (!c) return false;
            if (c.contactId) return String(c.contactId) !== id;
            return !(id === legacyOwner && names.indexOf(String(c.name || '')) >= 0);
          });
          if (home.calls.length !== before) changed = true;
        }
        /* 桌面小组件里按联系人存的字段（桌面头像 / 今日留言指定 / 重抽计数）一起清掉，
           否则引用到的 mref 图会被判定仍在使用、一直留在媒体库 */
        const wdg = home.widgets;
        if (wdg && typeof wdg === 'object') {
          if (wdg.wall && wdg.wall.peerBy && typeof wdg.wall.peerBy === 'object' && Object.prototype.hasOwnProperty.call(wdg.wall.peerBy, id)) {
            collectMrefs(wdg.wall.peerBy[id], removedRefs);
            delete wdg.wall.peerBy[id];
            changed = true;
          }
          if (wdg.noteReroll && wdg.noteReroll.by && typeof wdg.noteReroll.by === 'object' && Object.prototype.hasOwnProperty.call(wdg.noteReroll.by, id)) {
            delete wdg.noteReroll.by[id];
            changed = true;
          }
          if (wdg.anniv && typeof wdg.anniv === 'object' && wdg.anniv.by && typeof wdg.anniv.by === 'object' && Object.prototype.hasOwnProperty.call(wdg.anniv.by, id)) {
            delete wdg.anniv.by[id];
            changed = true;
          }
          if (wdg.noteBy === id) { wdg.noteBy = ''; changed = true; }
          if (wdg.noteRandom && typeof wdg.noteRandom === 'object' && wdg.noteRandom.id === id) {
            wdg.noteRandom.id = '';
            wdg.noteRandom.date = '';
            changed = true;
          }
        }
        if (changed) {
          writeJSON('yanio.glass.home.v1', home);
          /* 同窗口的 Home.S 是内存快照：同步替换并派发 storage，避免下一次保存把旧会话 / 动态写回来 */
          try { if (window.Home && window.Home.S) window.Home.S = home; } catch (e) {}
          fireStorage('yanio.glass.home.v1', JSON.stringify(home));
        }
      }
      const ui = readJSON('yanio.x.ui.v1', null);
      if (ui && typeof ui === 'object') {
        let uiDirty = false;
        if (ui.peerProfiles && typeof ui.peerProfiles === 'object' && Object.prototype.hasOwnProperty.call(ui.peerProfiles, id)) {
          delete ui.peerProfiles[id]; uiDirty = true;
        }
        if (ui.povByContact && typeof ui.povByContact === 'object' && Object.prototype.hasOwnProperty.call(ui.povByContact, id)) {
          delete ui.povByContact[id]; uiDirty = true;
        }
        if (ui.chatReadBy && typeof ui.chatReadBy === 'object' && Object.prototype.hasOwnProperty.call(ui.chatReadBy, id)) {
          delete ui.chatReadBy[id]; uiDirty = true;
        }
        if (ui.smsReadBy && typeof ui.smsReadBy === 'object' && Object.prototype.hasOwnProperty.call(ui.smsReadBy, id)) {
          delete ui.smsReadBy[id]; uiDirty = true;
        }
        if (ui.dmRead && typeof ui.dmRead === 'object' && Object.prototype.hasOwnProperty.call(ui.dmRead, 'dm-' + id)) {
          delete ui.dmRead['dm-' + id]; uiDirty = true;
        }
        if (Array.isArray(ui.readThreads) && ui.readThreads.indexOf('dm-' + id) >= 0) {
          ui.readThreads = ui.readThreads.filter(function (x) { return x !== 'dm-' + id; }); uiDirty = true;
        }
        if (ui.pov && typeof ui.pov === 'object') {
          if (ui.pov.dmRead && typeof ui.pov.dmRead === 'object' && Object.prototype.hasOwnProperty.call(ui.pov.dmRead, 'dm-' + id)) {
            delete ui.pov.dmRead['dm-' + id]; uiDirty = true;
          }
          if (Array.isArray(ui.pov.readThreads) && ui.pov.readThreads.indexOf('dm-' + id) >= 0) {
            ui.pov.readThreads = ui.pov.readThreads.filter(function (x) { return x !== 'dm-' + id; }); uiDirty = true;
          }
        }
        if (uiDirty) {
          writeJSON('yanio.x.ui.v1', ui);
          fireStorage('yanio.x.ui.v1', JSON.stringify(ui));
        }
      }
      const sty = readJSON(STYLE_KEY, null);
      if (sty && typeof sty === 'object') {
        let sDirty = false;
        if (sty.contactIdentities && typeof sty.contactIdentities === 'object' && Object.prototype.hasOwnProperty.call(sty.contactIdentities, id)) {
          delete sty.contactIdentities[id];
          sDirty = true;
        }
        if (sty.contactCards && typeof sty.contactCards === 'object' && Object.prototype.hasOwnProperty.call(sty.contactCards, id)) {
          delete sty.contactCards[id];
          sDirty = true;
        }
        if (sty.byContact && typeof sty.byContact === 'object' && Object.prototype.hasOwnProperty.call(sty.byContact, id)) {
          delete sty.byContact[id];
          sDirty = true;
        }
        if (sty.swapPeerNext && typeof sty.swapPeerNext === 'object' && Object.prototype.hasOwnProperty.call(sty.swapPeerNext, id)) {
          delete sty.swapPeerNext[id];
          sDirty = true;
        }
        if (sDirty) {
          writeJSON(STYLE_KEY, sty);
          fireStorage(STYLE_KEY, JSON.stringify(sty));
        }
      }
      const stt = readJSON('yanio.status.state.v1', null);
      if (stt && typeof stt === 'object') {
        let sChanged = false;
        ['contacts', 'histories', 'notes', 'autoAts'].forEach(function (k) {
          if (stt[k] && typeof stt[k] === 'object' && Object.prototype.hasOwnProperty.call(stt[k], id)) {
            delete stt[k][id];
            sChanged = true;
          }
        });
        if (sChanged) {
          writeJSON('yanio.status.state.v1', stt);
          fireStorage('yanio.status.state.v1', JSON.stringify(stt));
        }
      }
    } catch (e) {}
    /* 独立应用里跟着联系人走的私信 / 会话 / 阅读读者记录：一起清掉，避免删了人残留幽灵未读 */
    try {
      const tc = readJSON('yanio.tchat.v1', null);
      if (tc && typeof tc === 'object' && tc.chats && typeof tc.chats === 'object' && Object.prototype.hasOwnProperty.call(tc.chats, id)) {
        delete tc.chats[id];
        if (tc.active === id) tc.active = '';
        writeJSON('yanio.tchat.v1', tc);
        fireStorage('yanio.tchat.v1', JSON.stringify(tc));
      }
      const vc = readJSON('yanio.vchat.v1', null);
      if (vc && typeof vc === 'object') {
        let vDirty = false;
        ['chats', 'unread', 'cards', 'pending'].forEach(function (k) {
          if (vc[k] && typeof vc[k] === 'object' && Object.prototype.hasOwnProperty.call(vc[k], id)) {
            delete vc[k][id];
            vDirty = true;
          }
        });
        if (Array.isArray(vc.posts)) {
          const before = vc.posts.length;
          vc.posts = vc.posts.filter(function (p) {
            if (!p || typeof p !== 'object') return false;
            if (String(p.cid || '') === String(id)) return false;
            ['likes', 'comments'].forEach(function (k) {
              if (!Array.isArray(p[k])) return;
              p[k] = p[k].filter(function (x) { return !(x && (String(x.cid || '') === String(id) || String(x.byId || '') === String(id))); });
            });
            if (p.liked === id) p.liked = '';
            return true;
          });
          if (vc.posts.length !== before) vDirty = true;
        }
        if (Array.isArray(vc.statusLog)) {
          const before = vc.statusLog.length;
          vc.statusLog = vc.statusLog.filter(function (x) { return !(x && String(x.cid || '') === String(id)); });
          if (vc.statusLog.length !== before) vDirty = true;
        }
        if (vDirty) { writeJSON('yanio.vchat.v1', vc); fireStorage('yanio.vchat.v1', JSON.stringify(vc)); }
      }
      const qc = readJSON('yanio.qchat.v1', null);
      if (qc && typeof qc === 'object') {
        let qDirty = false;
        ['threads', 'contacts'].forEach(function (k) {
          if (qc[k] && typeof qc[k] === 'object' && Object.prototype.hasOwnProperty.call(qc[k], id)) {
            delete qc[k][id];
            qDirty = true;
          }
        });
        if (Array.isArray(qc.zoneFeedPosts)) {
          const before = qc.zoneFeedPosts.length;
          qc.zoneFeedPosts = qc.zoneFeedPosts.filter(function (p) { return !(p && String(p.cid || '') === String(id)); });
          if (qc.zoneFeedPosts.length !== before) qDirty = true;
        }
        if (Array.isArray(qc.zonePosts)) {
          qc.zonePosts.forEach(function (p) {
            if (!p || typeof p !== 'object') return;
            if (Array.isArray(p.likers)) {
              const before = p.likers.length;
              p.likers = p.likers.filter(function (x) { return !(x && (String(x.cid || '') === String(id) || String(x.byId || '') === String(id))); });
              if (p.likers.length !== before) qDirty = true;
            }
          });
        }
        if (qc.zoneComments && typeof qc.zoneComments === 'object') {
          Object.keys(qc.zoneComments).forEach(function (pid) {
            const arr = qc.zoneComments[pid];
            if (!Array.isArray(arr)) return;
            const before = arr.length;
            qc.zoneComments[pid] = arr.filter(function (x) { return !(x && String(x.cid || '') === String(id)); });
            if (qc.zoneComments[pid].length !== before) qDirty = true;
          });
        }
        if (qDirty) { writeJSON('yanio.qchat.v1', qc); fireStorage('yanio.qchat.v1', JSON.stringify(qc)); }
      }
      const mu = readJSON('yanio.music.v1', null);
      if (mu && typeof mu === 'object') {
        let mDirty = false;
        ['dms', 'byContact', 'taFavs', 'lastInviteAt'].forEach(function (k) {
          if (mu[k] && typeof mu[k] === 'object' && Object.prototype.hasOwnProperty.call(mu[k], id)) {
            delete mu[k][id];
            mDirty = true;
          }
        });
        if (Array.isArray(mu.invites)) {
          const before = mu.invites.length;
          mu.invites = mu.invites.filter(function (inv) { return !(inv && String(inv.cid || '') === String(id)); });
          if (mu.invites.length !== before) mDirty = true;
        }
        if (Array.isArray(mu.actions)) {
          const before = mu.actions.length;
          mu.actions = mu.actions.filter(function (a) { return !(a && String(a.cid || '') === String(id)); });
          if (mu.actions.length !== before) mDirty = true;
        }
        if (Array.isArray(mu.excerpts)) {
          const before = mu.excerpts.length;
          mu.excerpts = mu.excerpts.filter(function (x) { return !(x && String(x.cid || '') === String(id)); });
          if (mu.excerpts.length !== before) mDirty = true;
        }
        if (mu.together && String(mu.together.cid || '') === String(id)) { mu.together = null; mDirty = true; }
        if (mDirty) { writeJSON('yanio.music.v1', mu); fireStorage('yanio.music.v1', JSON.stringify(mu)); }
      }
      const rd = readJSON('yanio.reading.v1', null);
      if (rd && typeof rd === 'object') {
        let rDirty = false;
        (Array.isArray(rd.books) ? rd.books : []).forEach(function (b) {
          if (!b || typeof b !== 'object') return;
          if (Array.isArray(b.readers)) {
            const before = b.readers.length;
            b.readers = b.readers.filter(function (r) { return !(r && String(r.contactId || '') === String(id)); });
            if (b.readers.length !== before) rDirty = true;
          }
        });
        if (rd.messages && typeof rd.messages === 'object') {
          Object.keys(rd.messages).forEach(function (bid) {
            const arr = rd.messages[bid];
            if (!Array.isArray(arr)) return;
            const before = arr.length;
            rd.messages[bid] = arr.filter(function (m) { return !(m && String(m.contactId || '') === String(id)); });
            if (rd.messages[bid].length !== before) rDirty = true;
          });
        }
        if (rDirty) {
          writeJSON('yanio.reading.v1', rd);
          fireStorage('yanio.reading.v1', JSON.stringify(rd));
        }
      }
    } catch (e) {}
    /* 媒体库孤儿图片 GC：只删被删联系人用过、且剩余数据 / 素材库里没人再引用的 mref */
    try {
      const remainRefs = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf('yanio.') !== 0) continue;
          const raw = localStorage.getItem(k);
          if (raw) collectMrefsFromString(raw, remainRefs);
        }
      } catch (e) {}
      const st = window.Y && window.Y.store;
      if (st && st.materials) {
        const ids = ['public'].concat(r.list.map(function (c) { return c && c.id; }).filter(Boolean));
        ids.forEach(function (cid) {
          try { const d = st.materials(cid); if (d) collectMrefs(d, remainRefs); } catch (e) {}
        });
      }
      const media = st && st.media;
      if (media && typeof media.remove === 'function') {
        Object.keys(removedRefs).forEach(function (name) {
          if (!remainRefs[name]) { try { media.remove(name); } catch (e) {} }
        });
      }
    } catch (e) {}
    emit('yanio:contacts-changed', { id: id, reason: 'remove' });
    return true;
  }
  function switchTo(id) {
    const r = ensure();
    id = String(id || '');
    if (!id || id === r.activeId) return false;
    const target = getEntry(id);
    if (!target) return false;
    /* 没开聊天账号的联系人不能设为当前聊天联系人（仍可在联系人详情单独开关后再切） */
    if (!accountOn(id, 'chat')) return false;
    const from = r.activeId;
    /* 1) 当前聊天档案归档 */
    const cur = rawChatDoc();
    if (cur) {
      const fromEntry = getEntry(from);
      if (fromEntry) ensureDocShape(cur, fromEntry);
      writeJSON(archiveKey(from), cur);
    }
    /* 2) 目标档案放到 yanio.chat.v1 */
    let next = readJSON(archiveKey(id), null);
    if (!next || typeof next !== 'object') next = seedDoc(target);
    next = ensureDocShape(next, target);
    if (!next.profile.name || defaultPeer(next.profile.name)) next.profile.name = nameOf(target, 'chat');
    /* 3) 先切换当前联系人并落盘，再写聊天档案：
       其它窗口 / 聊天 iframe 会依次收到 KEY、CHAT_KEY 的同步广播；
       若反过来先写 CHAT_KEY，子页面会先按旧 activeId 解析身份再渲染，
       出现「聊天记录已是新联系人、顶栏昵称和头像仍是上一位」的中间态。 */
    r.activeId = id;
    saveReg();
    const raw = writeJSONRaw(CHAT_KEY, next);
    /* 同文档的 storage 监听不需要补（会重复触发 contacts-changed）；
       其它标签页 / iframe 由 idb-storage 的写入广播同步。
       样式按 profile.id 分联系人读取，内存里同一份 STYLE_KEY 不需要重播。 */
    fireStorage(CHAT_KEY, raw || JSON.stringify(next));
    emit('yanio:contact-switched', { id: id, from: from });
    emit('yanio:contacts-changed', { id: id, reason: 'switch', from: from });
    return true;
  }

  /* 三个页面各自选联系人：
     chat  = 全局 activeId（yanio.chat.v1 放在谁身上，沿用旧逻辑）
     sms   = 桌面短信页自己选的那位
     dm    = 动态私信自己选的那位
     切换短信 / 私信联系人只改自己的选择，不换聊天档案、不动其它页面。 */
  function ctxKey(ctx) {
    ctx = String(ctx || '');
    return (ctx === 'dm' || ctx === 'moments') ? 'dm' : 'sms';
  }
  function contextId(ctx) {
    const r = ensure();
    if (String(ctx || '') === 'chat') return r.activeId;
    const k = ctxKey(ctx);
    if (!r.activeByCtx) r.activeByCtx = normCtx(null, r.list, r.activeId);
    let id = String(r.activeByCtx[k] || '');
    if (!id || !getEntry(id)) id = r.activeId;
    /* 选中的联系人没开这个账号时，自动退到当前有该账号的联系人 */
    const need = k === 'sms' ? 'sms' : 'moments';
    if (id && !accountOn(id, need)) {
      let alt = '';
      for (let i = 0; i < r.list.length; i++) {
        const c = r.list[i];
        if (c && c.id && c.id !== id && accountOn(c.id, need)) { alt = c.id; break; }
      }
      if (alt) id = alt;
    }
    return id;
  }
  function setContextId(ctx, id) {
    const r = ensure();
    if (String(ctx || '') === 'chat') return switchTo(id);
    const k = ctxKey(ctx);
    id = String(id || '');
    if (!id || !getEntry(id)) return false;
    if (!r.activeByCtx) r.activeByCtx = normCtx(null, r.list, r.activeId);
    const from = String(r.activeByCtx[k] || r.activeId || '');
    if (from === id) return false;
    r.activeByCtx[k] = id;
    saveReg();
    emit('yanio:context-switched', { ctx: k, id: id, from: from });
    return true;
  }

  /* ---------------- 线程 / 权重辅助 ---------------- */
  function contactFromThreadId(tid) {
    const m = /^(?:sms|dm)-(.+)$/.exec(String(tid || ''));
    if (!m) return null;
    return getEntry(m[1]) || null;
  }
  function weightOf(weights, id) {
    if (!weights || typeof weights !== 'object') return 100;
    if (!Object.prototype.hasOwnProperty.call(weights, id)) return 100;
    const n = Number(weights[id]);
    if (!isFinite(n)) return 100;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function weightedPick(weights, fallbackId) {
    const r = ensure();
    const list = r.list;
    const pool = [];
    let total = 0;
    list.forEach(function (c) {
      const w = weightOf(weights, c.id);
      if (w > 0) { pool.push({ id: c.id, w: w }); total += w; }
    });
    if (!pool.length) return getEntry(fallbackId) ? String(fallbackId) : r.activeId;
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].w;
      if (roll < 0) return pool[i].id;
    }
    return pool[pool.length - 1].id;
  }

  /* ---------------- 未读与按联系人已读水位 ----------------
     旧版 chatReadAt / smsReadAt 是全联系人共用一个水位：打开一位联系人的聊天 / 短信，
     会把其他联系人的未读一起清掉。这里把已读水位按联系人存到 yanio.x.ui.v1 的
     chatReadBy.<id> / smsReadBy.<id>（旧全局值只作首次迁移兜底），并统一算每个联系人的未读条数，
     供聊天 / 短信 / 私信切换菜单和桌面角标共用。 */
  let uiCache = { rev: null, sig: '', val: null };
  function uiRead() {
    const rev = storageRev(UI_KEY);
    if (uiCache.val && rev != null && uiCache.rev === rev) return Object.assign({}, uiCache.val);
    let raw = '';
    try { raw = localStorage.getItem(UI_KEY) || ''; } catch (e) {}
    const sig = rev == null ? rawSig(raw) : '';
    if (uiCache.val && rev == null && uiCache.sig === sig) return Object.assign({}, uiCache.val);
    let o = null;
    if (raw) { try { o = JSON.parse(raw); } catch (e) {} }
    if (!o || typeof o !== 'object') o = {};
    uiCache = { rev: rev != null ? rev : null, sig: rev == null ? rawSig(raw) : '', val: o };
    return Object.assign({}, o);
  }
  function uiWrite(ui) {
    const raw = writeJSONRaw(UI_KEY, ui);
    if (raw == null) return false;
    const rev = storageRev(UI_KEY);
    uiCache = { rev: rev != null ? rev : null, sig: rev == null ? rawSig(raw) : '', val: ui };
    return true;
  }
  function numAt(v) { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function bareCid(id) {
    const s = String(id == null ? '' : id);
    if (s.indexOf('sms-') === 0) return s.slice(4);
    if (s.indexOf('dm-') === 0) return s.slice(3);
    return s;
  }
  function readMapKey(kind) { return kind === 'sms' ? 'smsReadBy' : 'chatReadBy'; }
  function readLegacyKey(kind) { return kind === 'sms' ? 'smsReadAt' : 'chatReadAt'; }
  function readAt(kind, id) {
    kind = kind === 'sms' ? 'sms' : 'chat';
    const r = ensure();
    let cid = bareCid(id);
    if (!cid) cid = kind === 'sms' ? contextId('sms') : r.activeId;
    const ui = uiRead();
    const map = ui[readMapKey(kind)];
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      if (Object.prototype.hasOwnProperty.call(map, cid)) return numAt(map[cid]);
      /* 已有按联系人的水位表却缺这一位（多为后新增的联系人）：
         不能回落旧全局水位，否则会拿上一位联系人的已读时间把新联系人的未读抹掉 */
      if (Object.keys(map).length) return 0;
    }
    return numAt(ui[readLegacyKey(kind)]);
  }
  function markRead(kind, id, at) {
    kind = kind === 'sms' ? 'sms' : 'chat';
    const ts = numAt(at) || Date.now();
    const r = ensure();
    let cid = bareCid(id);
    if (!cid) cid = kind === 'sms' ? contextId('sms') : r.activeId;
    if (!cid) return false;
    const ui = uiRead();
    let changed = false;
    const mk = readMapKey(kind), lk = readLegacyKey(kind);
    let map = ui[mk];
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      map = ui[mk] = {};
      changed = true;
    } else {
      /* uiRead 命中缓存时只做浅拷贝，写前复制水位表，避免未落盘就改到缓存 */
      map = ui[mk] = Object.assign({}, map);
    }
    const legacy = numAt(ui[lk]);
    /* 第一次写独立水位时，先把其余联系人按旧全局水位落一份，
       免得接下来全局水位前进把别人的未读一起抹掉 */
    r.list.forEach(function (c) {
      if (!c || !c.id) return;
      if (!Object.prototype.hasOwnProperty.call(map, c.id)) { map[c.id] = legacy; changed = true; }
    });
    if (!Object.prototype.hasOwnProperty.call(map, cid)) { map[cid] = legacy; changed = true; }
    if (numAt(map[cid]) < ts) { map[cid] = ts; changed = true; }
    if (legacy < ts) { ui[lk] = ts; changed = true; }
    if (changed) uiWrite(ui);
    return changed;
  }

  const unreadChatTimes = new Map();
  /* 只记长度 + 头尾指纹，不保留整份聊天原文（多联系人各自 1~2MB，旧串会占额外内存） */
  function rawSig(raw) {
    const s = String(raw || '');
    if (!s) return '';
    return s.length + ':' + s.slice(0, 48) + '|' + s.slice(-160);
  }
  function chatTimesOf(id) {
    const r = ensure();
    const cid = bareCid(id) || r.activeId;
    const key = cid === r.activeId ? CHAT_KEY : archiveKey(cid);
    const rev = storageRev(key);
    const hit = unreadChatTimes.get(cid);
    if (hit && hit.key === key && rev != null && hit.rev === rev) return hit.times;
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) {}
    const sig = rev == null ? rawSig(raw) : '';
    if (hit && hit.key === key && rev == null && hit.sig === sig) return hit.times;
    const times = [];
    if (raw) {
      try {
        const d = JSON.parse(raw);
        const msgs = d && Array.isArray(d.messages) ? d.messages : [];
        for (let i = 0; i < msgs.length; i++) {
          const m = msgs[i];
          if (!m || m.from !== 'ta' || m.viaPhone || m.fwd) continue;
          const at = numAt(m.at);
          if (at) times.push(at);
        }
      } catch (e) {}
    }
    times.sort(function (a, b) { return a - b; });
    const revNow = storageRev(key);
    unreadChatTimes.set(cid, {
      key: key,
      rev: revNow != null ? revNow : null,
      sig: revNow == null ? rawSig(raw) : '',
      times: times
    });
    return times;
  }
  function lastChatAt(id) {
    const times = chatTimesOf(id);
    return times.length ? times[times.length - 1] : 0;
  }
  function unreadChat(id) {
    const r = ensure();
    const cid = bareCid(id) || r.activeId;
    if (!cid) return 0;
    const since = readAt('chat', cid);
    return countSorted(chatTimesOf(cid), since);
  }
  function unreadChatAll() {
    let n = 0;
    ensure().list.forEach(function (c) { if (c && c.id && accountOn(c.id, 'chat')) n += unreadChat(c.id); });
    return n;
  }

  let homeIncoming = { rev: null, sig: '', map: null };
  function incomingByThread() {
    const rev = storageRev(HOME_KEY);
    if (homeIncoming.map && rev != null && homeIncoming.rev === rev) return homeIncoming.map;
    let raw = '';
    try { raw = localStorage.getItem(HOME_KEY) || ''; } catch (e) {}
    const sig = rev == null ? rawSig(raw) : '';
    if (homeIncoming.map && rev == null && homeIncoming.sig === sig) return homeIncoming.map;
    const map = Object.create(null);
    if (raw) {
      try {
        const d = JSON.parse(raw);
        const threads = d && Array.isArray(d.sms) ? d.sms : [];
        threads.forEach(function (t) {
          if (!t || !t.id) return;
          const arr = [];
          let last = null;
          const msgs = Array.isArray(t.msgs) ? t.msgs : [];
          for (let i = 0; i < msgs.length; i++) {
            const m = msgs[i];
            if (!m) continue;
            last = m;
            if (m.from !== 'them' || m.viaPhone) continue;
            const at = numAt(m.at);
            if (!at) continue;
            arr.push({ at: at, fwd: !!m.fwd });
          }
          arr.sort(function (a, b) { return a.at - b.at; });
          const dmTimes = [];
          const smsTimes = [];
          for (let j = 0; j < arr.length; j++) {
            if (arr[j].fwd) continue;
            dmTimes.push(arr[j].at);
            smsTimes.push(arr[j].at);
          }
          map[String(t.id)] = {
            list: arr,
            dmTimes: dmTimes,
            smsTimes: smsTimes,
            lastFrom: last && last.from ? String(last.from) : '',
            lastViaPhone: !!(last && last.viaPhone)
          };
        });
      } catch (e) {}
    }
    const revNow = storageRev(HOME_KEY);
    homeIncoming = {
      rev: revNow != null ? revNow : null,
      sig: revNow == null ? rawSig(raw) : '',
      map: map
    };
    return map;
  }
  function lastSmsAt(id) {
    const cid = bareCid(id) || contextId('sms');
    if (!cid) return 0;
    const rec = incomingByThread()['sms-' + cid];
    if (!rec || !rec.smsTimes.length) return 0;
    return rec.smsTimes[rec.smsTimes.length - 1];
  }
  function unreadSms(id) {
    const cid = bareCid(id) || contextId('sms');
    if (!cid) return 0;
    const rec = incomingByThread()['sms-' + cid];
    if (!rec) return 0;
    const since = readAt('sms', cid);
    return countSorted(rec.smsTimes, since);
  }
  function unreadSmsAll() {
    let n = 0;
    ensure().list.forEach(function (c) { if (c && c.id && accountOn(c.id, 'sms')) n += unreadSms(c.id); });
    return n;
  }
  function unreadDm(id) {
    const cid = bareCid(id);
    if (!cid) return 0;
    const tid = 'dm-' + cid;
    const rec = incomingByThread()[tid];
    if (!rec || !rec.list.length) return 0;
    if (rec.lastFrom !== 'them' || rec.lastViaPhone) return 0;
    const ui = uiRead();
    const readThreads = Array.isArray(ui.readThreads) ? ui.readThreads : [];
    if (readThreads.indexOf(tid) >= 0) return 0;
    const dmRead = ui.dmRead && typeof ui.dmRead === 'object' ? ui.dmRead : {};
    const since = numAt(dmRead[tid]);
    return countSorted(rec.dmTimes || [], since);
  }
  function unreadDmAll() {
    let n = 0;
    ensure().list.forEach(function (c) { if (c && c.id && accountOn(c.id, 'moments')) n += unreadDm(c.id); });
    return n;
  }

  /* ---------------- 对外 API ---------------- */
  const C = {
    KEY: KEY,
    ARCHIVE_PREFIX: ARCHIVE_PREFIX,
    ensure: ensure,
    list: function () { return ensure().list.map(function (c) { return Object.assign({}, c, { names: Object.assign({}, c.names || {}), nicks: Object.assign({}, c.nicks || {}) }); }); },
    get: function (id) {
      const c = getEntry(id);
      return c ? Object.assign({}, c, { names: Object.assign({}, c.names || {}), nicks: Object.assign({}, c.nicks || {}) }) : null;
    },
    activeId: function () { return ensure().activeId; },
    active: function () { return C.get(ensure().activeId); },
    contextId: contextId,
    setContextId: setContextId,
    name: function (id, ctx) { return nameOf(getEntry(id || ensure().activeId), ctx || 'chat'); },
    contactName: function (id) { return nameOf(getEntry(id || ensure().activeId), 'sms'); },
    avatarSrc: function (id) {
      const c = getEntry(id || ensure().activeId);
      return c ? resolveAva(c.avatar) : '';
    },
    add: add,
    remove: remove,
    switchTo: switchTo,
    setName: setName,
    accountKeys: function () { return ACCOUNT_KEYS.slice(); },
    accountsOf: accountsOf,
    accountOn: accountOn,
    hasAccount: accountOn,
    setAccount: setAccount,
    setAccounts: setAccounts,
    accountNick: accountNick,
    accountNicks: function (id) { const c = getEntry(id); return Object.assign({}, (c && c.nicks && typeof c.nicks === 'object') ? c.nicks : {}); },
    setAccountNick: setAccountNick,
    clearAccountNicks: clearAccountNicks,
    setAvatar: setAvatar,
    rename: function (id, name) { return setName(id, name, 'chat'); },
    chatDoc: chatDoc,
    saveChatDoc: saveChatDoc,
    patchChatDoc: patchChatDoc,
    contactFromThreadId: contactFromThreadId,
    weightOf: weightOf,
    weightedPick: weightedPick,
    stealTimerAt: function () { return Number(ensure().stealTimerAt) || 0; },
    markStealTimerAt: function (ts) {
      ensure().stealTimerAt = Number(ts) || Date.now();
      saveReg();
    },
    readAt: readAt,
    markRead: markRead,
    lastChatAt: lastChatAt,
    lastSmsAt: lastSmsAt,
    unreadChat: unreadChat,
    unreadChatAll: unreadChatAll,
    unreadSms: unreadSms,
    unreadSmsAll: unreadSmsAll,
    unreadDm: unreadDm,
    unreadDmAll: unreadDmAll
  };

  /* ---------------- 身份联动：每个联系人独立身份 / 头像 / 昵称库 ----------------
     store.identity 已按联系人分桶保存；这里负责把 peer 昵称 / 头像同步到联系人注册表，
     以及通讯录改名 / 换头像时回写该联系人的身份桶。 */
  let rawSetName = null;
  let rawSetAvatar = null;
  const ID = Y.store && Y.store.identity;
  if (ID) {
    const origSetName = ID.setName;
    const origSetAvatar = ID.setAvatar;
    const origReset = ID.resetAll;
    rawSetName = origSetName;
    rawSetAvatar = origSetAvatar;
    ID.setName = function (ctx, who, value, opts) {
      opts = opts || {};
      const cid = String(opts.contactId || ensure().activeId);
      const out = origSetName.call(ID, ctx, who, value, opts);
      if (out && who === 'peer') {
        try { setName(cid, value, ctx || 'chat', true); } catch (e) {}
      }
      return out;
    };
    ID.setAvatar = function (ctx, who, data, opts) {
      opts = opts || {};
      const cid = String(opts.contactId || ensure().activeId);
      const val = toAvaRef(data);
      const out = origSetAvatar.call(ID, ctx, who, val, opts);
      if (out && who === 'peer') {
        try { setAvatar(cid, val, true); } catch (e) {}
      }
      return out;
    };
    if (typeof origReset === 'function') {
      ID.resetAll = function (opts) {
        opts = opts || {};
        const cid = String(opts.contactId || ensure().activeId);
        const ok = origReset.call(ID, opts);
        if (ok) {
          try {
            const c = getEntry(cid);
            if (c) { c.name = '联系人'; c.names = {}; delete c.avatar; saveReg(); }
          } catch (e) {}
        }
        return ok;
      };
    }
  }

  /* 启动时确保注册表存在 */
  try { ensure(); } catch (e) {}
  /* 别的窗口 / iframe 切换、改名、增删联系人：刷新本窗口缓存，并通知本地监听者 */
  try {
    window.addEventListener('storage', function (e) {
      if (!e || e.key !== KEY) return;
      const next = normReg(readJSON(KEY, null));
      if (!next) return;
      const prevActive = reg && reg.activeId ? String(reg.activeId) : '';
      const prevCtx = reg && reg.activeByCtx ? Object.assign({}, reg.activeByCtx) : { sms: '', dm: '' };
      reg = next;
      emit('yanio:contacts-changed', { reason: 'sync' });
      emit('yanio:identity', { ctx: 'chat', who: 'peer' });
      /* 别的窗口 / iframe 切换了当前联系人或短信 / 私信页联系人：
         补发本地事件，让只监听 contact-switched / context-switched 的模块也立刻跟上 */
      if (prevActive && next.activeId && String(next.activeId) !== prevActive) {
        emit('yanio:contact-switched', { id: String(next.activeId), from: prevActive });
      }
      const nextCtx = next.activeByCtx || {};
      ['sms', 'dm'].forEach(function (k) {
        const a = prevCtx[k] ? String(prevCtx[k]) : '';
        const b = nextCtx[k] ? String(nextCtx[k]) : '';
        if (a && b && a !== b) emit('yanio:context-switched', { ctx: k, id: b, from: a });
      });
    });
  } catch (e) {}

  Y.contacts = C;
  if (window.Home) {
    window.Home.contacts = C;
  }
})();
