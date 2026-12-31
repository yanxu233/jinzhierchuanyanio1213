/* yanio · store + media */
(function () {
  const Y = window.Y;
  const U = Y.util;

  const K = {
    chat: 'yanio.chat.v1',
    prefs: 'yanio.prefs.v1',
    phone: (id) => 'yanio.phone.v1.' + (id || 'ta'),
    materials: (id) => 'yanio.materials.v1.' + (id || 'ta')
  };

  const S = {};

  S.load = function (key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  };

  function flushStateStorage() {
    return new Promise(function (resolve) {
      try {
        if (window.YanioStorage && typeof window.YanioStorage.flush === 'function') {
          Promise.resolve(window.YanioStorage.flush()).then(function (v) { resolve(v !== false); }, function () { resolve(false); });
          return;
        }
      } catch (e) {}
      resolve(true);
    });
  }

  S.saveRaw = function (key, val) {
    let raw;
    try { raw = typeof val === 'string' ? val : JSON.stringify(val); }
    catch (e) { U.saveFail('数据太大，这次没保存上'); return false; }
    try { localStorage.setItem(key, raw); return true; }
    catch (e) {
      const name = (e && e.name) || '';
      const code = e && e.code;
      const quota = name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
      U.saveFail(quota
        ? '本地存储满了，这次设置没保存上；请先清理相册 / 备份后重试'
        : '本地存储不可用（浏览器禁用了存储或处于无痕模式），这次没保存上');
      return false;
    }
  };

  S.save = function (key, val) {
    return S.saveRaw(key, val);
  };

  /* ---------- 顶层字段局部改写 ----------
     给大文档（桌面 home / 雪迹等）用：只把变更的顶层字段 JSON.stringify 后替换进原串，
     其余字段原样保留，不解析 / 不重序列化整份大对象。 */
  const jsonFieldLayouts = new Map();
  function jsonStrEnd(s, i) {
    i++;
    while (i < s.length) {
      const c = s.charCodeAt(i);
      if (c === 92) { i += 2; continue; }
      if (c === 34) return i + 1;
      i++;
    }
    return -1;
  }
  function jsonValEnd(s, i) {
    while (i < s.length) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) { i++; continue; }
      break;
    }
    if (i >= s.length) return -1;
    const first = s[i];
    if (first === '"') return jsonStrEnd(s, i);
    if (first === '{' || first === '[') {
      let depth = 0;
      while (i < s.length) {
        const ch = s[i];
        if (ch === '"') {
          i = jsonStrEnd(s, i);
          if (i < 0) return -1;
          continue;
        }
        if (ch === '{' || ch === '[') depth++;
        else if (ch === '}' || ch === ']') {
          depth--;
          if (depth === 0) return i + 1;
        }
        i++;
      }
      return -1;
    }
    while (i < s.length && s[i] !== ',' && s[i] !== '}' && s[i] !== ']' &&
           s[i] !== ' ' && s[i] !== '\n' && s[i] !== '\r' && s[i] !== '\t') i++;
    return i;
  }
  function scanJsonFields(raw) {
    if (typeof raw !== 'string' || !raw.length) return null;
    let i = 0;
    function skipWs() {
      while (i < raw.length) {
        const c = raw[i];
        if (c === ' ' || c === '\n' || c === '\r' || c === '\t') i++;
        else break;
      }
    }
    skipWs();
    if (raw[i] !== '{') return null;
    i++;
    const layout = { raw: raw, fields: [], map: Object.create(null), closeIndex: -1 };
    while (i < raw.length) {
      skipWs();
      if (raw[i] === '}') { layout.closeIndex = i; break; }
      if (raw[i] === ',') { i++; skipWs(); }
      if (raw[i] !== '"') return null;
      const kEnd = jsonStrEnd(raw, i);
      if (kEnd < 0) return null;
      let key;
      try { key = JSON.parse(raw.slice(i, kEnd)); } catch (e) { return null; }
      i = kEnd;
      skipWs();
      if (raw[i] !== ':') return null;
      i++;
      skipWs();
      const vStart = i;
      const vEnd = jsonValEnd(raw, i);
      if (vEnd < 0) return null;
      const f = { key: key, start: vStart, end: vEnd };
      layout.fields.push(f);
      layout.map[key] = f;
      i = vEnd;
    }
    if (layout.closeIndex < 0) return null;
    return layout;
  }
  S.patchJsonFields = function (key, changes) {
    if (!changes || typeof changes !== 'object') return false;
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return false;
      let layout = jsonFieldLayouts.get(key);
      if (!layout || layout.raw !== raw) {
        layout = scanJsonFields(raw);
        if (!layout) return false;
      }
      const fields = [];
      const map = Object.create(null);
      const parts = [];
      let outLen = 0;
      const push = function (str) { parts.push(str); outLen += str.length; };
      const changedKeys = Object.keys(changes);
      const existingSet = Object.create(null);
      layout.fields.forEach(function (f) { existingSet[f.key] = 1; });
      let pos = 0;
      for (let i = 0; i < layout.fields.length; i++) {
        const f = layout.fields[i];
        push(raw.slice(pos, f.start));
        const start = outLen;
        let v;
        if (Object.prototype.hasOwnProperty.call(changes, f.key)) {
          const j = JSON.stringify(changes[f.key]);
          v = j === undefined ? 'null' : j;
        } else {
          v = raw.slice(f.start, f.end);
        }
        push(v);
        const nf = { key: f.key, start: start, end: outLen };
        fields.push(nf);
        map[f.key] = nf;
        pos = f.end;
      }
      push(raw.slice(pos, layout.closeIndex));
      let insertPending = [];
      for (let ci = 0; ci < changedKeys.length; ci++) {
        const k = changedKeys[ci];
        if (map[k]) continue;
        const j = JSON.stringify(changes[k]);
        insertPending.push({ key: k, json: j === undefined ? 'null' : j });
      }
      if (insertPending.length) {
        const needComma = layout.fields.length > 0;
        for (let ni = 0; ni < insertPending.length; ni++) {
          const item = insertPending[ni];
          if (ni > 0 || needComma) push(',');
          push(JSON.stringify(item.key) + ':');
          const start = outLen;
          push(item.json);
          const nf = { key: item.key, start: start, end: outLen };
          fields.push(nf);
          map[item.key] = nf;
        }
      }
      const closeIndex = outLen;
      push(raw.slice(layout.closeIndex));
      const out = parts.join('');
      localStorage.setItem(key, out);
      jsonFieldLayouts.set(key, { raw: out, fields: fields, map: map, closeIndex: closeIndex });
      return true;
    } catch (e) {
      return false;
    }
  };

  /* 全局存储失败 / 恢复提示：每个视图（桌面、聊天 iframe、手机 iframe）各自弹一次，
     避免失败 toast 只出现在被全屏 iframe 遮住的桌面里。 */
  let storageFailShown = false;
  try {
    window.addEventListener('yanio-storage-state', function (e) {
      const d = e && e.detail;
      if (!d) return;
      if (d.ok) {
        if (storageFailShown) {
          storageFailShown = false;
          try { U.toast('保存已恢复'); } catch (er) {}
        }
        return;
      }
      if (d.mode === 'native') return;
      if (d.retryCount > 0 || d.lastFailAt) {
        if (storageFailShown) return;
        storageFailShown = true;
        try { U.toast('保存遇到问题，正在自动重试；数据仍在内存中'); } catch (er) {}
      }
    });
  } catch (e) {}

  S.remove = function (key) {
    try { localStorage.removeItem(key); } catch (e) {}
  };

  S.keys = K;

  /* ---------- 聊天 ----------
     附带一次性清理：历史版本会在首次访问时预置「示例对话」并写进存储
     （旧聊天页 DOM 采集的消息 id 以 seed- 开头；TA 手机种子是完整一段示例文本）。
     读取时顺手清掉，保证没聊过的会话一定是空白的；只跑一次（meta.seedPurged 记账）。 */
  let chatSeedChecked = false;
  const SEED_CORPUS = new Set([
    /* 旧聊天页静态示例 */
    'ta|text|今天好忙，总算坐下来了', 'me|text|辛苦啦，晚饭吃了吗？',
    'ta|card|把今天记下来，一天一页。', 'me|text|这句刚好配今天。',
    'ta|text|收进收藏里了。', 'ta|text|下午出门一趟，要带什么吗？',
    'me|text|一盒牛奶就好，谢谢～', 'ta|text|记下了，出门前叫你。',
    'me|text|周五的电影票订好了 座位在倒数第三排', 'ta|voice|[语音] 0:23',
    'me|text|听完了，讲得挺清楚。',
    /* TA 手机种子对话 */
    'ta|text|今天过得怎么样？', 'me|text|还行，就是有点累',
    'ta|text|吃饭了吗', 'me|text|还没，随便对付一下',
    'ta|text|那不行。楼下那家还开着吗', 'me|text|应该开着',
    'ta|text|去吃点热的，别又只喝咖啡', 'me|text|知道啦',
    'ta|sticker|🐈', 'ta|pic|路过一家店，看到这个', 'me|text|好看',
    'ta|text|猜你会喜欢', 'me|text|你怎么知道', 'ta|text|你上次说过类似的话',
    'me|text|今天有点累', 'ta|text|那就早点休息，别硬撑', 'me|text|你也是',
    'ta|voice|晚安，明天见', 'me|sticker|🌙', 'ta|text|我把手机放远一点了',
    'ta|text|醒了没', 'me|text|刚醒', 'ta|text|今天降温，出门加件衣服',
    'me|text|你那边呢', 'ta|text|我这边还好，就是风有点大',
    'ta|pic|刚看到的天', 'ta|text|发给你看看'
  ]);

  function purgeSeedChat(d) {
    chatSeedChecked = true;
    if (!d || !Array.isArray(d.messages) || !d.messages.length) return d;
    if (d.meta && d.meta.seedPurged) return d;
    const kept = d.messages.filter((m) => m && m.id && !/^seed-/.test(String(m.id)));
    /* 剩余消息全部命中示例语料（TA 手机种子）也整段清掉；
       只要有一条不像示例（用户真聊过 / 带图带语音）就保守保留 */
    const corpusOnly = kept.length > 0 && kept.every((m) =>
      SEED_CORPUS.has((m.from || 'ta') + '|' + (m.kind || 'text') + '|' + String(m.text || '')));
    if (kept.length !== d.messages.length || corpusOnly) {
      if (corpusOnly) kept.length = 0;
      d.messages = kept;
      d.meta = d.meta || {};
      d.meta.seedPurged = true;
      S.save(K.chat, d);
    }
    return d;
  }

  /* 默认昵称就是「用户」。旧版把「我」的默认昵称写死成「序」并存进了档案，
     导致不同设备读到的旧值不一样（有的显示「用户」、有的还显示「序」）。
     这里在唯一入口统一归位，所有读档案的地方拿到的都是「用户」。 */
  function fixMeName(d) {
    if (!d || !d.profile) return d;
    const me = String(d.profile.me == null ? '' : d.profile.me).trim();
    if (!me || me === '我' || me === '序') d.profile.me = '用户';
    return d;
  }

  /* 当前聊天档案解析缓存：按 YanioStorage 的键版本号判断原始串有没有变，
     原生兜底模式退回轻量指纹。定时任务 / 手机与聊天视图反复读同一份 1~2MB 档案时不再重复 parse；
     saveChat 成功后顺手换缓存，避免自己刚写完又重解析一遍。 */
  let chatParseCache = null;
  function chatRev() {
    try {
      const S0 = window.YanioStorage;
      if (S0 && typeof S0.rev === 'function') {
        const r = S0.rev(K.chat);
        if (r != null) return r;
      }
    } catch (e) {}
    return null;
  }
  function chatRawSig(raw) {
    const t = String(raw == null ? '' : raw);
    if (!t) return '';
    return t.length + ':' + t.slice(0, 48) + '|' + t.slice(-160);
  }
  function chatRawNow() {
    try { return localStorage.getItem(K.chat); } catch (e) { return null; }
  }
  S.chat = function () {
    const rev = chatRev();
    if (chatParseCache && rev != null && chatParseCache.rev === rev) return chatParseCache.doc;
    const raw = chatRawNow();
    if (chatParseCache && rev == null && chatParseCache.sig === chatRawSig(raw)) return chatParseCache.doc;
    let d = null;
    if (raw != null) { try { d = JSON.parse(raw); } catch (e) { d = null; } }
    if (!chatSeedChecked) { d = purgeSeedChat(d); chatSeedChecked = true; }
    d = fixMeName(d);
    const revAfter = chatRev();
    const rawAfter = revAfter == null ? chatRawNow() : null;
    chatParseCache = {
      rev: revAfter != null ? revAfter : null,
      sig: revAfter == null ? chatRawSig(rawAfter) : '',
      doc: d
    };
    return d;
  };
  S.saveChat = function (data) {
    const out = fixMeName(data);
    const ok = S.save(K.chat, out);
    if (ok) {
      const rev = chatRev();
      const raw = rev == null ? chatRawNow() : null;
      chatParseCache = {
        rev: rev != null ? rev : null,
        sig: rev == null ? chatRawSig(raw) : '',
        doc: out
      };
    }
    return ok;
  };
  /* 离开聊天视图 / 页面切后台时放掉解析后的聊天对象副本，下次用到再按需解析 */
  S.dropChatCache = function () { chatParseCache = null; };

  /* ---------- 聊天记录的 IndexedDB 兜底 ----------
     localStorage 每个源只有约 10MB，同域其它站点 / 旧应用把配额占满时，
     localStorage.setItem('yanio.chat.v1', ...) 会直接 QuotaExceeded。
     聊天页以前把写入异常吞掉：消息在页面上看着发出去了，刷新只剩旧存档。
     这里给 yanio.chat.v1 加一层透明兜底（键名 / 数据结构完全不变）：
     · 能写 localStorage 就仍写 localStorage；
     · 写不下时把整份聊天记录存进 IndexedDB `yanio-chat`，并在当前页
       覆盖 Storage 对 yanio.chat.v1 的同步读写，所有模块不用改；
     · 开机优先读回 IndexedDB 里的最新记录，再通过 BroadcastChannel
       同步给父页 / 聊天 / 手机 iframe。 */
  const CHAT_LS_KEY = K.chat;
  const CHAT_DB = 'yanio-chat';
  const CHAT_STORE = 'kv';
  const CHAT_REC = 'doc';
  /* 入口已切到 IndexedDB 值层（idb-storage shim）时，聊天直接走 yanio-state，
     旧版 yanio-chat 兜底与 Storage.prototype 拦截都停用：
     shim 是普通对象，读写不经过 Storage.prototype，再拦截反而会让页面读不到旧记录。 */
  const chatOnShim = !!(window.YanioStorage && typeof window.YanioStorage.mode === 'function' && window.YanioStorage.mode() === 'idb');
  let chatDBPromise = null;
  let chatOverflow = false;
  let chatOverflowRaw = null;
  let chatHydrated = false;
  let chatPendingRaw = null;
  let chatReadyResolved = false;
  let chatReadyResolve = null;
  const chatReady = new Promise(function (res) { chatReadyResolve = res; });
  let chatBC = null;
  try { if (typeof BroadcastChannel === 'function') chatBC = new BroadcastChannel('yanio-chat-sync'); } catch (e) { chatBC = null; }
  let chatOverflowToastAt = 0;

  function chatDB() {
    if (chatDBPromise) return chatDBPromise;
    chatDBPromise = new Promise(function (resolve) {
      if (!('indexedDB' in window)) return resolve(null);
      let req;
      try { req = indexedDB.open(CHAT_DB, 1); }
      catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(CHAT_STORE)) db.createObjectStore(CHAT_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return chatDBPromise;
  }
  function chatIdbGet() {
    return chatDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const r = db.transaction(CHAT_STORE, 'readonly').objectStore(CHAT_STORE).get(CHAT_REC);
          r.onsuccess = function () { resolve(typeof r.result === 'string' ? r.result : null); };
          r.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function chatIdbPut(raw) {
    return chatDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(CHAT_STORE, 'readwrite');
          tx.objectStore(CHAT_STORE).put(String(raw), CHAT_REC);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function chatIdbDel() {
    return chatDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(CHAT_STORE, 'readwrite');
          tx.objectStore(CHAT_STORE).delete(CHAT_REC);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function chatFireStorage(raw) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: CHAT_LS_KEY, newValue: raw, oldValue: null, storageArea: localStorage, url: location.href });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = CHAT_LS_KEY;
        ev.newValue = raw;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  let chatRawRemove = null;
  /* 聊天记录已经改存 IndexedDB 后，把 localStorage 里那份旧大 JSON 清掉腾配额，
     否则整个源一直满着，设置 / 头像 / 外观全都写不进去。 */
  function chatDropLocalCopy() {
    if (!chatRawRemove) return;
    try { chatRawRemove.call(window.localStorage, CHAT_LS_KEY); } catch (e) {}
  }
  function chatNotifyOverflow() {
    /* 聊天记录已透明改存 IndexedDB，别再弹「本地存储已满」打扰用户 */
    try { console.warn('[yanio] chat overflow -> IndexedDB'); } catch (e) {}
  }
  function chatBroadcast(raw) {
    if (!chatBC) return;
    try { chatBC.postMessage({ type: 'chat-doc', raw: raw }); } catch (e) {}
  }
  function chatPersist(raw, broadcast) {
    chatIdbPut(raw).then(function (ok) {
      if (!ok) {
        try { U.saveFail('聊天记录没能保存：浏览器大容量存储也不可用'); } catch (e) {}
      }
    });
    if (broadcast) chatBroadcast(raw);
  }
  function chatFinishHydrate(stored) {
    if (chatHydrated) return;
    if (chatPendingRaw != null) {
      const pend = chatPendingRaw;
      chatPendingRaw = null;
      if (!chatOverflow && typeof stored === 'string') {
        chatOverflowRaw = pend;
        chatOverflow = true;
        chatPersist(pend, false);
      }
    }
    if (!chatOverflow && typeof stored === 'string') {
      chatOverflowRaw = stored;
      chatOverflow = true;
    }
    if (chatOverflow) chatDropLocalCopy();
    chatHydrated = true;
    if (!chatReadyResolved) { chatReadyResolved = true; chatReadyResolve(); }
    const wasOverflow = chatOverflow;
    setTimeout(function () {
      try { window.dispatchEvent(new CustomEvent('yanio-chat-hydrated')); } catch (e) {}
      if (wasOverflow) chatFireStorage(chatOverflowRaw);
    }, 0);
  }
  (function hydrateChatOverflow() {
    if (chatOnShim) { chatFinishHydrate(null); return; }
    let settled = false;
    const timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      chatFinishHydrate(null);
    }, 1500);
    chatIdbGet().then(function (stored) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chatFinishHydrate(stored);
    }, function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chatFinishHydrate(null);
    });
  })();

  (function patchChatStorage() {
    if (chatOnShim) return;
    const proto = window.Storage && window.Storage.prototype;
    if (!proto || typeof proto.setItem !== 'function' || proto.__yanioChatPatch) return;
    try {
      Object.defineProperty(proto, '__yanioChatPatch', { value: true, configurable: true });
    } catch (e) { proto.__yanioChatPatch = true; }
    const rawGet = proto.getItem;
    const rawSet = proto.setItem;
    const rawRemove = proto.removeItem;
    chatRawRemove = rawRemove;
    function isChatStorage(self) {
      try { return self === window.localStorage; } catch (e) { return false; }
    }
    proto.getItem = function (k) {
      if (isChatStorage(this) && k === CHAT_LS_KEY) {
        if (chatPendingRaw != null) return chatPendingRaw;
        if (chatOverflow) return chatOverflowRaw;
      }
      return rawGet.call(this, k);
    };
    proto.setItem = function (k, v) {
      if (!isChatStorage(this) || k !== CHAT_LS_KEY) return rawSet.call(this, k, v);
      const s = String(v);
      if (!chatHydrated) chatPendingRaw = s;
      if (chatOverflow) {
        chatOverflowRaw = s;
        chatDropLocalCopy();
        chatPersist(s, true);
        return;
      }
      try {
        rawSet.call(this, k, s);
        if (!chatHydrated) chatPendingRaw = s;
        return;
      } catch (e) {
        if (!('indexedDB' in window)) {
          chatOverflow = false;
          chatOverflowRaw = null;
          chatPendingRaw = null;
          throw e;
        }
        chatOverflow = true;
        chatOverflowRaw = s;
        chatPendingRaw = null;
        chatDropLocalCopy();
        chatPersist(s, true);
        chatNotifyOverflow();
      }
    };
    proto.removeItem = function (k) {
      if (isChatStorage(this) && k === CHAT_LS_KEY) {
        chatOverflow = false;
        chatOverflowRaw = null;
        chatPendingRaw = null;
        try { rawRemove.call(this, k); } catch (e) {}
        chatIdbDel();
        chatBroadcast(null);
        return;
      }
      rawRemove.call(this, k);
    };
  })();

  if (chatBC) {
    try {
      chatBC.addEventListener('message', function (ev) {
        const d = ev && ev.data;
        if (!d || d.type !== 'chat-doc') return;
        if (d.raw === null || d.raw === undefined) {
          chatOverflow = false;
          chatOverflowRaw = null;
          chatPendingRaw = null;
          chatFireStorage(null);
          return;
        }
        if (typeof d.raw !== 'string') return;
        chatOverflow = true;
        chatOverflowRaw = d.raw;
        chatPendingRaw = null;
        chatDropLocalCopy();
        chatFireStorage(d.raw);
      });
    } catch (e) {}
  }

  Y.chatStore = {
    ready: chatReady,
    key: CHAT_LS_KEY,
    get done() { return chatHydrated; },
    get overflow() { return chatOverflow; },
    read: function () {
      try { return JSON.parse(localStorage.getItem(CHAT_LS_KEY) || 'null'); } catch (e) { return null; }
    },
    write: function (doc) {
      try { localStorage.setItem(CHAT_LS_KEY, JSON.stringify(doc)); return true; }
      catch (e) { return false; }
    }
  };

  /* ---------- 手机 ---------- */
  S.phone = function (id) {
    return S.load(K.phone(id), null);
  };
  S.savePhone = function (id, data) {
    return S.save(K.phone(id), data);
  };

  /* ---------- 素材 ----------
     localStorage 每个源只有约 5MB，整站聊天 / 手机 / 桌面都挤在里面；
     字卡库一多（几千张字卡或旧版内联图片）setItem 就会 QuotaExceeded，
     用户看到「存储空间不足」其实不是手机本地空间不足。
     这里改成 IndexedDB 兜底：
     · 小的素材库仍然照旧同步写 localStorage（兼容旧数据与旧备份）；
     · 超过阈值或 localStorage 写不下时写 IndexedDB，原键里只留 ~30B 标记；
     · 启动时把 IDB 里的素材读进内存，M.load 保持同步可用；
     · 旧版本残留在 localStorage 的大素材会在启动时迁去 IDB 释放配额。 */
  const MAT_LS_MAX = 500000; // 字符数；约 1MB UTF-16，超过就只走 IndexedDB
  const MDB_NAME = 'yanio-materials';
  const MDB_STORE = 'materials';
  const matMem = new Map();
  const matDirty = new Set();
  let mdbPromise = null;
  let matHydrated = false;
  let matReady = null;

  function openMDB() {
    if (mdbPromise) return mdbPromise;
    mdbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      let req;
      try { req = indexedDB.open(MDB_NAME, 1); }
      catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MDB_STORE)) db.createObjectStore(MDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return mdbPromise;
  }

  function isMatMarker(v) {
    return !!(v && typeof v === 'object' && v.__yanio_idb);
  }

  function readLocalMaterials(id) {
    try {
      const raw = localStorage.getItem(K.materials(id));
      if (raw == null) return { state: 'none' };
      const d = JSON.parse(raw);
      if (isMatMarker(d)) return { state: 'marker' };
      return { state: 'local', data: d };
    } catch (e) {
      return { state: 'none' };
    }
  }

  function matMarker() {
    return '{"__yanio_idb":1,"at":' + Date.now() + '}';
  }

  function writeMatMarker(id) {
    try {
      localStorage.setItem(K.materials(id), matMarker());
      return true;
    } catch (e) {
      try {
        localStorage.removeItem(K.materials(id));
        localStorage.setItem(K.materials(id), matMarker());
        return true;
      } catch (e2) { return false; }
    }
  }

  function matPing(id) {
    try { window.dispatchEvent(new CustomEvent('yanio-materials-updated', { detail: { id: id } })); } catch (e) {}
  }

  function idbReadAll() {
    return openMDB().then(function (db) {
      if (!db) return [];
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MDB_STORE, 'readonly');
          const st = tx.objectStore(MDB_STORE);
          const out = [];
          const req = st.openCursor();
          req.onsuccess = function () {
            const cur = req.result;
            if (!cur) return resolve(out);
            out.push({ id: String(cur.key), val: cur.value });
            cur.continue();
          };
          req.onerror = function () { resolve(out); };
        } catch (e) { resolve([]); }
      });
    });
  }

  function idbReadOne(id) {
    return openMDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MDB_STORE, 'readonly');
          const r = tx.objectStore(MDB_STORE).get(id);
          r.onsuccess = function () { resolve(r.result == null ? null : r.result); };
          r.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  function idbWrite(id, json) {
    return openMDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MDB_STORE, 'readwrite');
          tx.objectStore(MDB_STORE).put(json, id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    });
  }

  function idbDelete(id) {
    return openMDB().then(function (db) {
      if (!db) return;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(MDB_STORE, 'readwrite');
          tx.objectStore(MDB_STORE).delete(id);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
          tx.onabort = function () { resolve(); };
        } catch (e) { resolve(); }
      });
    });
  }

  function hydrateMaterials() {
    if (matReady) return matReady;
    matReady = (async function () {
      try {
        /* 1) 旧版本留在 localStorage 的素材库（不论大小）都搬进 IDB 腾配额：
              localStorage 只有 ~5MB，整站设置 / 聊天 / 头像都挤在里面；
             只要素材库还占着一大块，后面任何一个设置键都可能写不进去。 */
        const migrate = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || k.indexOf('yanio.materials.v1.') !== 0) continue;
            const raw = localStorage.getItem(k) || '';
            let okJson = false;
            try {
              const d = JSON.parse(raw);
              okJson = !!d && typeof d === 'object' && !isMatMarker(d);
            } catch (e) {}
            if (okJson) migrate.push({ id: k.slice('yanio.materials.v1.'.length) || 'ta', raw: raw, key: k });
          }
        } catch (e) {}
        for (const m of migrate) {
          if (matDirty.has(m.id)) continue;
          const wrote = await idbWrite(m.id, m.raw);
          /* 等写盘期间用户可能已经保存了更新的字卡：不能再写标记 / 覆盖内存副本 */
          if (!wrote || matDirty.has(m.id)) continue;
          writeMatMarker(m.id);
          let d = null;
          try { d = JSON.parse(m.raw); } catch (e) {}
          if (d) matMem.set(m.id, d);
        }
        /* 2) 把 IDB 里的素材读进内存（localStorage 里仍是完整 JSON 的以它为准） */
        const rows = await idbReadAll();
        for (const row of rows) {
          const id = row.id;
          const loc = readLocalMaterials(id);
          if (loc.state === 'local') {
            if (!matDirty.has(id)) {
              matMem.set(id, loc.data);
              await idbDelete(id);
            }
            continue;
          }
          if (matDirty.has(id)) continue;
          let data = null;
          try { data = typeof row.val === 'string' ? JSON.parse(row.val) : row.val; } catch (e) {}
          if (data && typeof data === 'object') {
            matMem.set(id, data);
            if (loc.state === 'none') {
              try { localStorage.setItem(K.materials(id), matMarker()); } catch (e) {}
            }
          }
        }
      } catch (e) {}
      matHydrated = true;
      matDirty.clear();
      try { window.dispatchEvent(new CustomEvent('yanio-material-ready')); } catch (e) {}
    })();
    return matReady;
  }
  S.materialsReady = hydrateMaterials();

  S.materials = function (id) {
    id = id || 'ta';
    const loc = readLocalMaterials(id);
    if (loc.state === 'local') {
      matMem.set(id, loc.data);
      return loc.data;
    }
    if (matMem.has(id)) return matMem.get(id);
    return null;
  };

  S.materialsStats = async function () {
    try { await S.materialsReady; } catch (e) {}
    const db = await openMDB();
    if (!db) return { ok: false, count: 0, bytes: 0 };
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(MDB_STORE, 'readonly');
        const req = tx.objectStore(MDB_STORE).openCursor();
        let count = 0, bytes = 0;
        req.onsuccess = function () {
          const cur = req.result;
          if (!cur) return resolve({ ok: true, count: count, bytes: bytes });
          const v = cur.value;
          bytes += typeof v === 'string' ? v.length * 2 : (v && v.size) || 0;
          count++;
          cur.continue();
        };
        req.onerror = function () { resolve({ ok: false, count: 0, bytes: 0 }); };
      } catch (e) { resolve({ ok: false, count: 0, bytes: 0 }); }
    });
  };

  async function saveMaterialsToIdb(id, json, prev, ref) {
    try {
      const ready = matReady || hydrateMaterials();
      try { await ready; } catch (e) {}
      const ok = await idbWrite(id, json);
      if (!ok) throw new Error('idb');
      /* 释放 localStorage：把旧的大 JSON 换成几十字节标记 */
      writeMatMarker(id);
      return true;
    } catch (e) {
      /* 只有当前内存副本仍是这次失败回滚的那一份时才回滚；
         并发写时旧的一次失败不能把后面已保存的新数据盖回旧副本 */
      if (ref === undefined || matMem.get(id) === ref) {
        if (prev !== undefined) matMem.set(id, prev);
        else matMem.delete(id);
      }
      return false;
    }
  }

  S.saveMaterials = function (id, data) {
    id = id || 'ta';
    if (!data || typeof data !== 'object') data = {};
    matDirty.add(id);
    const prev = matMem.has(id) ? matMem.get(id) : undefined;
    matMem.set(id, data);
    let json;
    try { json = JSON.stringify(data); }
    catch (e) { try { console.warn('[yanio] materials stringify failed'); } catch (e2) {} return false; }
    if (json.length <= MAT_LS_MAX) {
      try {
        localStorage.setItem(K.materials(id), json);
        idbDelete(id);
        matPing(id);
        return true;
      } catch (e) {}
    }
    /* 超过 localStorage 阈值、改落 IndexedDB 时立刻把旧的大 JSON 换成标记：
       否则异步写盘完成前的下一次读取会从 localStorage 拿到旧的完整 JSON，
       批量导入/上传逐条保存时前面刚加的字卡会被旧副本覆盖丢失。 */
    writeMatMarker(id);
    saveMaterialsToIdb(id, json, prev, data).then(function (ok) {
      if (ok) matPing(id);
      else { try { console.warn('[yanio] materials save failed'); } catch (e) {} }
    });
    return true;
  };

  S.saveMaterialsAsync = async function (id, data) {
    id = id || 'ta';
    if (!data || typeof data !== 'object') data = {};
    matDirty.add(id);
    const prev = matMem.has(id) ? matMem.get(id) : undefined;
    matMem.set(id, data);
    let json;
    try { json = JSON.stringify(data); }
    catch (e) { return false; }
    if (json.length <= MAT_LS_MAX) {
      try {
        localStorage.setItem(K.materials(id), json);
        await idbDelete(id);
        matPing(id);
        return true;
      } catch (e) {}
    }
    writeMatMarker(id);
    let ok = await saveMaterialsToIdb(id, json, prev, data);
    if (!ok) {
      /* 最终兜底：IDB 被禁用时再试一次直接写 localStorage */
      try {
        localStorage.setItem(K.materials(id), json);
        matMem.set(id, data);
        matPing(id);
        ok = true;
      } catch (e) {}
    }
    return ok;
  };

  /* 其它视图 / iframe 改了素材库：同步内存并从 IDB 取最新副本 */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key.indexOf('yanio.materials.v1.') !== 0) return;
      const id = e.key.slice('yanio.materials.v1.'.length) || 'ta';
      if (e.newValue == null) {
        matMem.delete(id);
        matPing(id);
        return;
      }
      let d = null;
      try { d = JSON.parse(e.newValue); } catch (err) {}
      if (isMatMarker(d)) {
        const ready = matReady || hydrateMaterials();
        ready.catch(function () {}).then(function () { return idbReadOne(id); }).then(function (val) {
          let data = null;
          try { data = typeof val === 'string' ? JSON.parse(val) : val; } catch (err) {}
          if (data && typeof data === 'object') matMem.set(id, data);
          else matMem.delete(id);
          matPing(id);
        });
        return;
      }
      if (d && typeof d === 'object') matMem.set(id, d);
      matPing(id);
    });
  }

  /* ---------- 偏好 ---------- */
  S.prefs = function () {
    return S.load(K.prefs, {});
  };
  S.savePrefs = function (p) {
    return S.save(K.prefs, p);
  };

  /* ---------- 自动清理模式（存 yanio.prefs.v1.autoClean） ----------
     off   默认：全部保留，不自动删无引用媒体、不自动压缩大图（无损迁移照常）
     light 轻度：自动清无引用媒体 / 旧离线缓存 / 孤立分块，无损、不压缩仍在使用的内容
     deep  深度：轻度清理 + 仍在使用的大图自动转 WebP（有损、略降清晰度） */
  const AUTO_CLEAN_MODES = { off: 1, light: 1, deep: 1 };
  function autoCleanState() {
    let ac = null;
    try {
      const p = S.load(K.prefs, {}) || {};
      ac = p.autoClean;
    } catch (e) {}
    const mode = ac && typeof ac === 'object' && AUTO_CLEAN_MODES[ac.mode] ? ac.mode : 'off';
    return {
      mode: mode,
      lastAt: Number(ac && ac.lastAt) || 0,
      lastFreed: Number(ac && ac.lastFreed) || 0
    };
  }
  function autoCleanMode() {
    return autoCleanState().mode;
  }
  function setAutoCleanMode(mode, extra) {
    const norm = AUTO_CLEAN_MODES[mode] ? mode : 'off';
    try {
      const p = S.load(K.prefs, {}) || {};
      const old = p.autoClean && typeof p.autoClean === 'object' ? p.autoClean : {};
      const next = {
        mode: norm,
        lastAt: Number(old.lastAt) || 0,
        lastFreed: Number(old.lastFreed) || 0
      };
      if (extra && typeof extra === 'object') {
        if (extra.lastAt != null) next.lastAt = Number(extra.lastAt) || 0;
        if (extra.lastFreed != null) next.lastFreed = Number(extra.lastFreed) || 0;
      }
      p.autoClean = next;
      S.savePrefs(p);
      return next;
    } catch (e) { return null; }
  }
  S.autoCleanState = autoCleanState;
  S.autoCleanMode = autoCleanMode;
  S.setAutoCleanMode = setAutoCleanMode;

  /* ---------- 媒体库：Images 存 IndexedDB，JSON 里只留 mref ---------- */
  const DB_NAME = 'yanio-media';
  const DB_STORE = 'blobs';
  /* 小于这个长度的 dataURL 才留在文字数据里；其余一律进媒体库按内容哈希去重。
     以前阈值 16000（约 12KB），反复发的小图会在每条消息 / 动态里各存一份 base64。 */
  const INLINE_MEDIA_MAX = 2000;
  /* GIF 动图不压缩：单张超过 3MB 只保留第一帧转静态图，避免一张图就把配额吃掉一大块 */
  const GIF_MAX_BYTES = 3 * 1024 * 1024;
  /* 自动后台压缩 / 摸鱼瘦身的默认门槛（约 28KB 二进制起的图尝试转 WebP，没变小就不替换） */
  const AUTO_COMPRESS_MIN_CHARS = 48000;
  const STYLE_KEY = 'yanio.chat.style.v1';
  const X_UI_KEY = 'yanio.x.ui.v1';
  let dbPromise = null;
  let mediaBootPromise = null;

  function refNameFor(prefix, dataUrl) {
    /* 双 32 位混洗（约 64 位强度），同一张图重复导入仍稳定得到同一个名字 */
    let h1 = 2166136261;
    let h2 = (0x9e3779b9 ^ dataUrl.length) >>> 0;
    for (let i = 0; i < dataUrl.length; i++) {
      const c = dataUrl.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619);
      h2 = Math.imul(h2 ^ c, 2246822519);
    }
    const hash = (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
    return (prefix || 'img') + '-' + hash + '-' + dataUrl.length.toString(36);
  }

  function idbPutBlob(db, name, data) {
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(typeof data === 'string' && data.indexOf('data:') === 0 ? (dataUrlToBlob(data) || data) : data, name);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }

  /* 旧版把头像库 / 聊天壁纸整段 base64 放在 yanio.chat.style.v1 里，
     配额一满所有设置保存都会失败。启动加载媒体库时顺手把它们搬进 IndexedDB，
     同一张图只存一份（文件名按内容哈希），style 里只留 mref 引用。 */
  async function migrateStyleMedia(db) {
    if (!db) return false;
    let raw = null;
    try { raw = localStorage.getItem(STYLE_KEY); } catch (e) { return false; }
    if (!raw) return false;
    let st = null;
    try { st = JSON.parse(raw); } catch (e) { return false; }
    if (!st || typeof st !== 'object') return false;
    const map = new Map();
    let changed = false;
    async function toRef(src, prefix) {
      if (typeof src !== 'string' || src.indexOf('data:image/') !== 0) return src;
      if (map.has(src)) { changed = true; return map.get(src); }
      const name = refNameFor(prefix, src);
      const ok = await idbPutBlob(db, name, src);
      if (!ok) return src;
      const ref = 'mref:' + name;
      map.set(src, ref);
      cacheRawValue(name, src);
      setDisplayFromValue(name, src);
      changed = true;
      return ref;
    }
    async function convLib(lib) {
      if (!Array.isArray(lib)) return lib;
      const out = [];
      for (let i = 0; i < lib.length; i++) {
        const it = lib[i];
        if (typeof it === 'string') out.push(await toRef(it, 'ava'));
        else if (it && typeof it === 'object' && typeof it.src === 'string') {
          const src = await toRef(it.src, 'ava');
          out.push(src === it.src ? it : Object.assign({}, it, { src: src }));
        } else out.push(it);
      }
      return out;
    }
    async function convField(obj, key, prefix) {
      if (obj && typeof obj === 'object' && typeof obj[key] === 'string') {
        obj[key] = await toRef(obj[key], prefix || 'ava');
      }
    }
    async function convViews(views) {
      if (!views || typeof views !== 'object') return;
      for (const c of Object.keys(views)) {
        const v = views[c];
        if (!v || typeof v !== 'object') continue;
        if (Array.isArray(v.avaLib)) v.avaLib = await convLib(v.avaLib);
        await convField(v, 'meAvatar');
        await convField(v, 'peerAvatar');
      }
    }
    if (Array.isArray(st.avaLib)) st.avaLib = await convLib(st.avaLib);
    if (Array.isArray(st.meAvaLib)) st.meAvaLib = await convLib(st.meAvaLib);
    await convField(st, 'meAvatar');
    await convField(st, 'peerAvatar');
    if (st.contactCards && typeof st.contactCards === 'object') {
      for (const cid of Object.keys(st.contactCards)) {
        const card = st.contactCards[cid];
        if (!card || typeof card !== 'object') continue;
        if (Array.isArray(card.avaLib)) card.avaLib = await convLib(card.avaLib);
        await convField(card, 'avatar');
      }
    }
    await convViews(st.idViews);
    if (st.contactIdentities && typeof st.contactIdentities === 'object') {
      for (const cid of Object.keys(st.contactIdentities)) {
        const b = st.contactIdentities[cid];
        if (!b || typeof b !== 'object') continue;
        if (Array.isArray(b.avaLib)) b.avaLib = await convLib(b.avaLib);
        await convField(b, 'meAvatar');
        await convField(b, 'peerAvatar');
        await convViews(b.idViews);
      }
    }
    if (st.byContact && typeof st.byContact === 'object') {
      for (const cid of Object.keys(st.byContact)) {
        const b = st.byContact[cid];
        if (!b || typeof b !== 'object') continue;
        await convField(b, 'meAvatar');
        await convField(b, 'peerAvatar');
      }
    }
    if (Array.isArray(st.bgList)) {
      const out = [];
      for (let i = 0; i < st.bgList.length; i++) out.push(await toRef(st.bgList[i], 'chat-bg'));
      st.bgList = out;
    }
    if (typeof st.bg === 'string' && st.bg) st.bg = await toRef(st.bg, 'chat-bg');
    if (!changed || !map.size) return false;
    /* 写回前重新读一遍最新 style，只替换映射里的旧 dataURL，别覆盖这期间刚改的字段 */
    let cur = null;
    try { cur = JSON.parse(localStorage.getItem(STYLE_KEY) || 'null'); } catch (e) { cur = null; }
    if (!cur || typeof cur !== 'object') cur = st;
    const repl = function (s) { return (typeof s === 'string' && map.has(s)) ? map.get(s) : s; };
    const applyLib = function (lib) {
      if (!Array.isArray(lib)) return;
      for (let i = 0; i < lib.length; i++) {
        const it = lib[i];
        if (typeof it === 'string') lib[i] = repl(it);
        else if (it && typeof it === 'object' && typeof it.src === 'string') it.src = repl(it.src);
      }
    };
    const applyField = function (obj, key) {
      if (obj && typeof obj === 'object' && typeof obj[key] === 'string') obj[key] = repl(obj[key]);
    };
    const applyViews = function (views) {
      if (!views || typeof views !== 'object') return;
      Object.keys(views).forEach(function (c) {
        const v = views[c];
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v.avaLib)) applyLib(v.avaLib);
        applyField(v, 'meAvatar');
        applyField(v, 'peerAvatar');
      });
    };
    if (Array.isArray(cur.avaLib)) applyLib(cur.avaLib);
    if (Array.isArray(cur.meAvaLib)) applyLib(cur.meAvaLib);
    applyField(cur, 'meAvatar');
    applyField(cur, 'peerAvatar');
    if (cur.contactCards && typeof cur.contactCards === 'object') {
      Object.keys(cur.contactCards).forEach(function (cid) {
        const card = cur.contactCards[cid];
        if (!card || typeof card !== 'object') return;
        if (Array.isArray(card.avaLib)) applyLib(card.avaLib);
        applyField(card, 'avatar');
      });
    }
    applyViews(cur.idViews);
    if (cur.contactIdentities && typeof cur.contactIdentities === 'object') {
      Object.keys(cur.contactIdentities).forEach(function (cid) {
        const b = cur.contactIdentities[cid];
        if (!b || typeof b !== 'object') return;
        if (Array.isArray(b.avaLib)) applyLib(b.avaLib);
        applyField(b, 'meAvatar');
        applyField(b, 'peerAvatar');
        applyViews(b.idViews);
      });
    }
    if (cur.byContact && typeof cur.byContact === 'object') {
      Object.keys(cur.byContact).forEach(function (cid) {
        const b = cur.byContact[cid];
        if (!b || typeof b !== 'object') return;
        applyField(b, 'meAvatar');
        applyField(b, 'peerAvatar');
      });
    }
    if (Array.isArray(cur.bgList)) {
      for (let i = 0; i < cur.bgList.length; i++) cur.bgList[i] = repl(cur.bgList[i]);
    }
    if (typeof cur.bg === 'string') cur.bg = repl(cur.bg);
    /* 旧图迁移也是启动后的后台整理，不是用户改设置，不触发「已保存」 */
    const writeMigrated = function () {
      try { localStorage.setItem(STYLE_KEY, JSON.stringify(cur)); return true; }
      catch (e) { return false; }
    };
    const migrated = (U && U.quiet) ? U.quiet(writeMigrated) : writeMigrated();
    if (!migrated) return false;
    try { window.dispatchEvent(new CustomEvent('yanio-media-updated')); } catch (e) {}
    return true;
  }

  /* 通讯录注册表里的头像旧版也可能是整段 dataURL：启动时一并搬进媒体库。
     写完同步派发 storage，让 contacts.js 的内存缓存立刻换成新 mref，避免下次保存写回旧串。 */
  async function migrateContactsMedia(db) {
    if (!db) return false;
    const KEY = 'yanio.contacts.v1';
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return false; }
    if (!raw) return false;
    let doc = null;
    try { doc = JSON.parse(raw); } catch (e) { return false; }
    if (!doc || !Array.isArray(doc.list)) return false;
    const map = new Map();
    let changed = false;
    async function toRef(src) {
      if (typeof src !== 'string' || src.indexOf('data:image/') !== 0) return src;
      if (map.has(src)) { changed = true; return map.get(src); }
      const name = refNameFor('ava', src);
      const ok = await idbPutBlob(db, name, src);
      if (!ok) return src;
      const ref = 'mref:' + name;
      map.set(src, ref);
      cacheRawValue(name, src);
      setDisplayFromValue(name, src);
      changed = true;
      return ref;
    }
    for (const c of doc.list) {
      if (c && typeof c === 'object' && typeof c.avatar === 'string') {
        c.avatar = await toRef(c.avatar);
      }
    }
    if (!changed || !map.size) return false;
    let cur = null;
    try { cur = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { cur = null; }
    if (!cur || !Array.isArray(cur.list)) cur = doc;
    cur.list.forEach(function (c) {
      if (c && typeof c.avatar === 'string' && map.has(c.avatar)) c.avatar = map.get(c.avatar);
    });
    const outRaw = JSON.stringify(cur);
    try { localStorage.setItem(KEY, outRaw); } catch (e) { return false; }
    try {
      let ev = null;
      try { ev = new StorageEvent('storage', { key: KEY, newValue: outRaw, oldValue: raw, url: location.href }); } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = KEY;
        ev.newValue = outRaw;
        ev.oldValue = raw;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
    return true;
  }

  /* 旧版动态资料把背景图整段 base64 存在 yanio.x.ui.v1（单张 1MB+，多联系人后整键更大），
     每次点赞 / 已读写 UI 都要整份序列化、写 WAL、广播，直接卡主线程并拖垮持久化。
     启动时把背景图搬进媒体库，x.ui 里只留 mref；渲染时再换回可用地址。 */
  async function migrateUiMedia(db) {
    if (!db) return false;
    let raw = null;
    try { raw = localStorage.getItem(X_UI_KEY); } catch (e) { return false; }
    if (!raw) return false;
    let ui = null;
    try { ui = JSON.parse(raw); } catch (e) { return false; }
    if (!ui || typeof ui !== 'object') return false;
    const map = new Map();
    let changed = false;
    async function toRef(src, prefix) {
      if (typeof src !== 'string' || src.indexOf('data:image/') !== 0) return src;
      if (map.has(src)) { changed = true; return map.get(src); }
      const name = refNameFor(prefix || 'x-banner', src);
      const ok = await idbPutBlob(db, name, src);
      if (!ok) return src;
      const ref = 'mref:' + name;
      map.set(src, ref);
      cacheRawValue(name, src);
      setDisplayFromValue(name, src);
      changed = true;
      return ref;
    }
    if (typeof ui.banner === 'string') ui.banner = await toRef(ui.banner, 'x-banner');
    if (typeof ui.peerBanner === 'string') ui.peerBanner = await toRef(ui.peerBanner, 'x-banner');
    if (ui.peerProfiles && typeof ui.peerProfiles === 'object') {
      for (const cid of Object.keys(ui.peerProfiles)) {
        const p = ui.peerProfiles[cid];
        if (p && typeof p === 'object' && typeof p.banner === 'string') p.banner = await toRef(p.banner, 'x-banner');
      }
    }
    if (!changed || !map.size) return false;
    /* 写回前重新读最新 x.ui，只替换映射里的旧 dataURL，避免覆盖期间改过的其它字段 */
    let cur = null;
    try { cur = JSON.parse(localStorage.getItem(X_UI_KEY) || 'null'); } catch (e) { cur = null; }
    if (!cur || typeof cur !== 'object') cur = ui;
    const repl = function (s) { return (typeof s === 'string' && map.has(s)) ? map.get(s) : s; };
    if (typeof cur.banner === 'string') cur.banner = repl(cur.banner);
    if (typeof cur.peerBanner === 'string') cur.peerBanner = repl(cur.peerBanner);
    if (cur.peerProfiles && typeof cur.peerProfiles === 'object') {
      Object.keys(cur.peerProfiles).forEach(function (cid) {
        const p = cur.peerProfiles[cid];
        if (p && typeof p === 'object' && typeof p.banner === 'string') p.banner = repl(p.banner);
      });
    }
    const writeMigrated = function () {
      try { localStorage.setItem(X_UI_KEY, JSON.stringify(cur)); return true; }
      catch (e) { return false; }
    };
    const migrated = (U && U.quiet) ? U.quiet(writeMigrated) : writeMigrated();
    if (!migrated) return false;
    try { window.dispatchEvent(new CustomEvent('yanio-media-updated')); } catch (e) {}
    return true;
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, 1); }
      catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  const memUrl = new Map();   // name -> object URL（显示用）/ data URL
  const memRaw = new Map();   // 小图 raw 缓存（LRU 限总量；大图不进同步缓存）
  const recentPuts = new Map(); // name -> 最近写入时间，避免自动回收误删刚写入还没落进数据的图
  const pendingMediaLoads = new Set();
  const pendingRawLoads = new Set();
  const pendingDisplay = new Map(); // name -> 正在从 IndexedDB 取显示地址的 Promise
  const pendingMediaWrites = new Map(); // name -> hold() 还没落盘的写入 Promise
  function trackMediaWrite(name, p) {
    pendingMediaWrites.set(name, p);
    const done = function () { if (pendingMediaWrites.get(name) === p) pendingMediaWrites.delete(name); };
    p.then(done, done);
    return p;
  }
  let rawCacheChars = 0;
  let gcTimer = 0;
  let lastGcAt = 0;
  let mediaChannel = null;
  let blobMigKeys = null; // 旧版 dataURL 字符串记录待转 Blob 的队列（跨批次复用，避免反复扫全库）
  try { if (typeof BroadcastChannel === 'function') mediaChannel = new BroadcastChannel('yanio-media-sync'); } catch (e) {}
  function notifyMediaChange(type, names) {
    if (!mediaChannel || !names || !names.length) return;
    try { mediaChannel.postMessage({ v: 1, type: type, names: names }); } catch (e) {}
  }
  const MEM_RAW_MAX_CHARS = 800000;
  const MEM_URL_MAX = 200;
  /* 超过上限时一次淘汰到低水位，减少频繁扫描 DOM 与反复撤销地址 */
  const MEM_URL_LOW = 180;
  /* 头像 / 桌面头像（小图、首屏常驻）不参与 LRU 回收：
     以前按数量回收时，启动加载一多就先撤掉按名称排在最前的 ava-* 地址，
     桌面留言卡和通讯录头像就出现破图 / 空白。其余大图仍按需回收，避免占太多内存。 */
  function isHotMediaName(name) {
    const s = String(name || '');
    return s.indexOf('ava-') === 0 || s.indexOf('wall-') === 0;
  }
  /* 正在页面 DOM 里显示的 blob 地址绝不能撤销：撤销后 <img> / 背景图会直接变破图。
     只在需要淘汰缓存时才扫一次，开销很小。 */
  function collectDomMediaUrls() {
    const used = new Set();
    try {
      if (typeof document === 'undefined' || !document.querySelectorAll) return used;
      const nodes = document.querySelectorAll('img[src^="blob:"], video[src^="blob:"], audio[src^="blob:"], [style*="blob:"]');
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (!el) continue;
        if (el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'AUDIO') {
          const src = el.getAttribute('src') || '';
          if (src.indexOf('blob:') === 0) used.add(src);
          const poster = el.getAttribute('poster') || '';
          if (poster.indexOf('blob:') === 0) used.add(poster);
        }
        const bg = el.style && el.style.backgroundImage;
        if (bg && bg.indexOf('blob:') >= 0) {
          const re = /blob:[^"')]+/g;
          let m;
          while ((m = re.exec(bg))) used.add(m[0]);
        }
      }
    } catch (e) {}
    return used;
  }
  function revokeMemUrl(name) {
    const u = memUrl.get(name);
    if (u && typeof u === 'string' && u.indexOf('blob:') === 0) {
      try { URL.revokeObjectURL(u); } catch (e) {}
    }
    memUrl.delete(name);
  }
  function touchMemUrl(name) {
    if (!name || !memUrl.has(name)) return;
    const u = memUrl.get(name);
    memUrl.delete(name);
    memUrl.set(name, u);
  }
  function setMemUrl(name, url) {
    if (!name) return;
    if (memUrl.has(name)) {
      const old = memUrl.get(name);
      if (old === url) { touchMemUrl(name); return; }
      revokeMemUrl(name);
    }
    memUrl.set(name, url);
    /* 显示缓存回收只在用户主动开启「自动清理模式」后执行；默认关闭时全部保留，
       不撤销任何 blob 地址，也不删除本地图片本体。 */
    if (autoCleanMode() === 'off') return;
    if (memUrl.size <= MEM_URL_MAX) return;
    const keys = Array.from(memUrl.keys());
    let evictable = 0;
    for (let i = 0; i < keys.length; i++) {
      if (!isHotMediaName(keys[i])) evictable++;
    }
    if (evictable <= MEM_URL_MAX) return;
    let used = null;
    for (let i = 0; i < keys.length && evictable > MEM_URL_LOW; i++) {
      const k = keys[i];
      if (k === name || isHotMediaName(k)) continue;
      const u = memUrl.get(k);
      if (!u) continue;
      if (u.indexOf('blob:') === 0) {
        if (!used) used = collectDomMediaUrls();
        if (used.has(u)) continue;
      }
      revokeMemUrl(k);
      evictable--;
    }
  }
  function dropMediaCache(name) {
    revokeMemUrl(name);
    if (memRaw.has(name)) {
      const old = memRaw.get(name);
      rawCacheChars = Math.max(0, rawCacheChars - ((old && old.length) || 0));
      memRaw.delete(name);
    }
  }
  function touchRawValue(name) {
    if (!memRaw.has(name)) return null;
    const v = memRaw.get(name);
    memRaw.delete(name);
    memRaw.set(name, v);
    return v;
  }
  function cacheRawValue(name, data) {
    if (typeof data !== 'string' || !data || data.length > 400000) return;
    if (memRaw.has(name)) {
      const old = memRaw.get(name);
      rawCacheChars = Math.max(0, rawCacheChars - ((old && old.length) || 0));
    }
    memRaw.set(name, data);
    rawCacheChars += data.length;
    while (rawCacheChars > MEM_RAW_MAX_CHARS && memRaw.size > 1) {
      const it = memRaw.keys().next();
      if (it.done || it.value === name) break;
      const old = memRaw.get(it.value);
      rawCacheChars = Math.max(0, rawCacheChars - ((old && old.length) || 0));
      memRaw.delete(it.value);
    }
  }
  /* 把一条 Blob / dataURL 变成可直接放进 img / CSS 的地址：优先 object URL（不把图片字节留在 JS 堆） */
  function setDisplayFromValue(name, value) {
    if (!name) return;
    if (value && typeof value === 'object' && typeof value.size === 'number' && typeof URL !== 'undefined' && URL.createObjectURL) {
      try { const u = URL.createObjectURL(value); setMemUrl(name, u); return; } catch (e) {}
    }
    if (typeof value === 'string' && value) {
      if (value.indexOf('data:') === 0) {
        const blob = dataUrlToBlob(value);
        if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
          try { const u = URL.createObjectURL(blob); setMemUrl(name, u); return; } catch (e) {}
        }
      }
      setMemUrl(name, value);
    }
  }

  /* ---------- 媒体二进制存储 ----------
     IndexedDB 里保存 Blob（不再整份存 base64 dataURL 字符串），读取时再换回 dataURL
     给现有同步渲染 / 导出逻辑用；兼容旧版直接存字符串的记录。 */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const n = bin.length;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(bytes) {
    let bin = '';
    const chunk = 0x2000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  function dataUrlToBlob(dataUrl) {
    if (typeof dataUrl !== 'string' || dataUrl.indexOf('data:') !== 0) return null;
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return null;
    const head = dataUrl.slice(5, comma);
    const body = dataUrl.slice(comma + 1);
    const semi = head.indexOf(';');
    const mime = (semi >= 0 ? head.slice(0, semi) : head) || 'application/octet-stream';
    try {
      if (/;base64/i.test(head)) return new Blob([b64ToBytes(body)], { type: mime });
      return new Blob([decodeURIComponent(body)], { type: mime });
    } catch (e) {
      try { return new Blob([body], { type: mime }); } catch (e2) { return null; }
    }
  }
  function blobToDataUrl(blob) {
    return new Promise(function (resolve) {
      try {
        const r = new FileReader();
        r.onload = function () { resolve(String(r.result || '')); };
        r.onerror = function () { resolve(''); };
        r.readAsDataURL(blob);
      } catch (e) { resolve(''); }
    });
  }
  function mediaStorageValue(dataUrl) {
    return dataUrlToBlob(dataUrl) || dataUrl;
  }
  function loadImageElement(url, timeout) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      let done = false;
      const timer = setTimeout(function () { finish(new Error('timeout')); }, timeout || 20000);
      function finish(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        if (err) reject(err); else resolve(img);
      }
      img.onload = function () { finish(null); };
      img.onerror = function () { finish(new Error('image load failed')); };
      try { img.src = url; } catch (e) { finish(e); }
    });
  }
  function canvasToBlob(cv, type, quality) {
    return new Promise(function (resolve) {
      try { cv.toBlob(function (b) { resolve(b || null); }, type, quality); } catch (e) { resolve(null); }
    });
  }
  async function encodeCanvasBlob(cv, quality) {
    let b = await canvasToBlob(cv, 'image/webp', quality);
    if (b && /^image\/webp/i.test(b.type || '')) return b;
    const j = await canvasToBlob(cv, 'image/jpeg', quality);
    if (j) return j;
    return b || null;
  }
  async function blobContentName(prefix, blob) {
    let bytes = null;
    try { bytes = new Uint8Array(await blob.arrayBuffer()); } catch (e) {}
    let hash = '';
    if (bytes && typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
      try {
        const d = await crypto.subtle.digest('SHA-256', bytes);
        const u = new Uint8Array(d);
        for (let i = 0; i < 8; i++) hash += u[i].toString(16).padStart(2, '0');
      } catch (e) { hash = ''; }
    }
    if (!hash) {
      let h1 = 2166136261, h2 = (0x9e3779b9 ^ blob.size) >>> 0;
      if (bytes) {
        for (let i = 0; i < bytes.length; i++) {
          h1 = Math.imul(h1 ^ bytes[i], 16777619);
          h2 = Math.imul(h2 ^ bytes[i], 2246822519);
        }
      } else {
        h2 = (Math.floor(Math.random() * 0xffffffff)) >>> 0;
      }
      hash = (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
    }
    return (prefix || 'img') + '-' + hash + '-' + blob.size.toString(36);
  }
  async function makeThumbBlobFromImage(img, maxSide, quality) {
    try {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (!w || !h) return null;
      const s = Math.min(1, maxSide / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * s));
      const th = Math.max(1, Math.round(h * s));
      const cv = document.createElement('canvas');
      cv.width = tw; cv.height = th;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, tw, th);
      const out = await encodeCanvasBlob(cv, quality || 0.72);
      cv.width = cv.height = 0;
      return out;
    } catch (e) { return null; }
  }
  async function makeThumbBlobFromBlob(blob) {
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(url, 20000);
      return await makeThumbBlobFromImage(img, 360, 0.72);
    } catch (e) { return null; }
    finally { try { URL.revokeObjectURL(url); } catch (e) {} }
  }
  function readMediaFromDB(name) {
    return openDB().then(function (db) {
      if (!db) return '';
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(DB_STORE, 'readonly');
          const r = tx.objectStore(DB_STORE).get(name);
          r.onsuccess = function () { resolve(r.result == null ? '' : r.result); };
          r.onerror = function () { resolve(''); };
        } catch (e) { resolve(''); }
      });
    });
  }
  /* 上传的未压缩 WAV（PCM）压成 16kHz 单声道 16-bit：语音够用，体积通常省 5 倍以上。
     MP3 / WebM / Opus 等已压缩格式不动（浏览器端没有无依赖转码器，Blob 存储已省掉 base64 的 1/3）。 */
  function compressWavDataUrl(dataUrl) {
    try {
      const m = /^data:audio\/(?:x-)?wav(?:;[^,]*)?;base64,(.*)$/is.exec(dataUrl);
      if (!m) return '';
      const bytes = b64ToBytes(m[1]);
      if (bytes.length < 44) return '';
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const tag = function (off) { return String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]); };
      if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return '';
      let pos = 12, fmt = null, dataOff = -1, dataLen = 0;
      while (pos + 8 <= bytes.length) {
        const id = tag(pos);
        const size = dv.getUint32(pos + 4, true);
        const start = pos + 8;
        if (id === 'fmt ' && start + 16 <= bytes.length) {
          fmt = {
            format: dv.getUint16(start, true), channels: dv.getUint16(start + 2, true),
            rate: dv.getUint32(start + 4, true), bits: dv.getUint16(start + 14, true)
          };
        } else if (id === 'data') { dataOff = start; dataLen = Math.min(size, bytes.length - start); break; }
        pos = start + size + (size & 1);
      }
      if (!fmt || dataOff < 0 || fmt.format !== 1 || !fmt.channels || !fmt.rate) return '';
      if (fmt.bits !== 16 && fmt.bits !== 8) return '';
      if (fmt.rate <= 16000 && fmt.channels === 1 && fmt.bits === 16) return '';
      const bps = fmt.bits / 8;
      const frameSize = bps * fmt.channels;
      const frames = Math.floor(dataLen / frameSize);
      if (!frames) return '';
      const targetRate = 16000;
      const outFrames = Math.max(1, Math.round(frames * targetRate / fmt.rate));
      const out = new Uint8Array(44 + outFrames * 2);
      const odv = new DataView(out.buffer);
      const putStr = function (off, s) { for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i); };
      putStr(0, 'RIFF'); odv.setUint32(4, 36 + outFrames * 2, true); putStr(8, 'WAVE'); putStr(12, 'fmt ');
      odv.setUint32(16, 16, true); odv.setUint16(20, 1, true); odv.setUint16(22, 1, true);
      odv.setUint32(24, targetRate, true); odv.setUint32(28, targetRate * 2, true);
      odv.setUint16(32, 2, true); odv.setUint16(34, 16, true);
      putStr(36, 'data'); odv.setUint32(40, outFrames * 2, true);
      const sampleAt = function (frame, ch) {
        const idx = frame * frameSize + ch * bps;
        if (idx + bps > dataLen) return 0;
        if (fmt.bits === 16) return dv.getInt16(dataOff + idx, true);
        return (bytes[dataOff + idx] - 128) << 8;
      };
      const ratio = fmt.rate / targetRate;
      for (let i = 0; i < outFrames; i++) {
        const s0 = Math.floor(i * ratio);
        const s1 = Math.min(frames, Math.max(s0 + 1, Math.floor((i + 1) * ratio)));
        const step = Math.max(1, Math.floor((s1 - s0) / 24));
        let sum = 0, cnt = 0;
        for (let j = s0; j < s1 && j < frames; j += step) {
          for (let ch = 0; ch < fmt.channels; ch++) { sum += sampleAt(j, ch); cnt++; }
        }
        const val = cnt ? Math.round(sum / cnt) : 0;
        odv.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, val)), true);
      }
      return 'data:audio/wav;base64,' + bytesToB64(out);
    } catch (e) { return ''; }
  }
  function dataUrlApproxBytes(s) {
    const str = String(s || '');
    const i = str.indexOf(',');
    if (i < 0) return Math.ceil(str.length * 0.75);
    if (/;base64/i.test(str.slice(0, i))) return Math.ceil((str.length - i - 1) * 0.75);
    return str.length - i - 1;
  }
  let gifToastAt = 0;
  function notifySlimGif() {
    const now = Date.now();
    if (now - gifToastAt < 2000) return;
    gifToastAt = now;
    const msg = 'GIF 超过 3MB，已转成静态图保存（只保留第一帧）';
    let w = window;
    for (let d = 0; d < 3 && w; d++) {
      try {
        if (w.Home && typeof w.Home.toast === 'function') { w.Home.toast(msg, 4600); return; }
      } catch (e) {}
      try { w = (w.parent && w.parent !== w) ? w.parent : null; } catch (e) { w = null; }
    }
  }
  /* 写入前统一优化：大图转 WebP、SVG 截图栅格化、未压缩 WAV 降采样、超大 GIF 转静态图。
     WebP / 已压缩音频跳过；普通小动图保持原样，避免丢帧。 */
  async function optimizeMediaData(data) {
    if (typeof data !== 'string') return data;
    if (/^data:audio\/(?:x-)?wav[;,]/.test(data) && data.length >= 40000) {
      try {
        const out = compressWavDataUrl(data);
        if (out && out.length < data.length * 0.85) data = out;
      } catch (e) {}
    }
    if (/^data:image\/gif[;,]/.test(data)) {
      if (dataUrlApproxBytes(data) > GIF_MAX_BYTES) {
        try {
          const out = await encodeSlimImage(data, 1080, 0.8);
          if (out && /^data:image\/(?:webp|png|jpe?g)[;,]/.test(out)) {
            data = out;
            try { notifySlimGif(); } catch (e) {}
          }
        } catch (e) {}
      }
      return data;
    }
    if (/^data:image\/(?:jpeg|jpg|png|svg\+xml)[;,]/.test(data) && !/<animate/i.test(data)) {
      const isSvg = /^data:image\/svg\+xml/i.test(data);
      const isPng = /^data:image\/png/i.test(data);
      const limit = isSvg ? 16000 : (isPng ? 40000 : 60000);
      if (data.length >= limit) {
        try {
          const out = await encodeSlimImage(data, isSvg ? 1080 : 1280, 0.8);
          if (out && out.length < data.length * 0.88) data = out;
        } catch (e) {}
      }
    }
    return data;
  }

  /* 写入时统一归一化媒体名：保留来源前缀（decor-* 归到 decor，媒体分布统计仍能识别） */
  function mediaPrefixOf(name) {
    const s = String(name || '');
    const prefixes = ['card-audio', 'card', 'phone-shot', 'chat-bg', 'lock-wall', 'cam-sticker',
      'watch-voice', 'ta-cam', 'photo', 'chat', 'dm', 'moment', 'call', 'sound', 'keep', 'wall',
      'snow', 'wx', 'ph', 'img'];
    for (let i = 0; i < prefixes.length; i++) {
      const p = prefixes[i];
      if (s === p || s.indexOf(p + '-') === 0) return p;
    }
    if (s.indexOf('decor-') === 0) return 'decor';
    const first = s.split('-')[0];
    return /^[a-z][a-z0-9]{0,9}$/i.test(first) ? first : 'img';
  }
  /* 收集全站所有数据里引用到的 mref 名称（yanio-state 全部键 / session / 素材库 IDB） */
  function collectAllMediaRefs() {
    const refs = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        /* 只认本站 yanio.* 数据：旧版本/其它页面留在同源里的非 yanio 键不算引用，
           它们各自的旧图会被自动回收掉，启动时也不会再占内存。 */
        if (!k || k.indexOf('yanio.') !== 0 || k.indexOf('yanio.media.') === 0) continue;
        let v;
        try {
          if (window.YanioStorage && typeof window.YanioStorage.getUncached === 'function') v = window.YanioStorage.getUncached(k);
          else v = localStorage.getItem(k);
        } catch (e) { v = null; }
        if (v) collectMrefsFromText(v, refs);
      }
    } catch (e) {}
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        const v = k ? sessionStorage.getItem(k) : '';
        if (v) collectMrefsFromText(v, refs);
      }
    } catch (e) {}
    try { matMem.forEach(function (data) { walkMrefs(data, refs, 0); }); } catch (e) {}
    return refs;
  }
  /* 清掉混进 yanio-state 的非 yanio 旧键（旧版本 / 同源其它页面被迁移 bug 吞进来的）；
     跳过内部元数据 __yanio_*，避免误删存储层自己的记录。 */
  function cleanupForeignStateKeys() {
    let count = 0, bytes = 0;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('yanio.') === 0 || k.indexOf('__') === 0) continue;
        keys.push(k);
      }
      keys.forEach(function (k) {
        const v = localStorage.getItem(k) || '';
        bytes += (k.length + v.length) * 2;
        try { localStorage.removeItem(k); count++; } catch (e) {}
      });
    } catch (e) {}
    return { count: count, bytes: bytes };
  }
  function isRecentMedia(name, now) {
    const t = recentPuts.get(name);
    if (!t) return false;
    if ((now || Date.now()) - t < 300000) return true;
    recentPuts.delete(name);
    return false;
  }
  /* 把一个 mref 的显示地址读出来（本地兜底键 / IndexedDB），同名字共享一次读取 */
  function loadDisplayValue(name) {
    if (!name) return Promise.resolve('');
    if (memUrl.has(name)) return Promise.resolve(memUrl.get(name));
    try {
      const v = localStorage.getItem('yanio.media.' + name);
      if (v) { setMemUrl(name, v); return Promise.resolve(v); }
    } catch (e) {}
    if (pendingDisplay.has(name)) return pendingDisplay.get(name);
    const p = readMediaFromDB(name).then(function (v) {
      pendingDisplay.delete(name);
      if (!v) return '';
      setDisplayFromValue(name, v);
      if (!memUrl.has(name)) return '';
      try { window.dispatchEvent(new CustomEvent('yanio-media-loaded', { detail: { name: name, ref: 'mref:' + name } })); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('yanio-media-updated', { detail: { name: name, ref: 'mref:' + name } })); } catch (e) {}
      try { if (S.media && S.media.hydrate) S.media.hydrate(document); } catch (e) {}
      return memUrl.get(name) || '';
    }, function () { pendingDisplay.delete(name); return ''; });
    pendingDisplay.set(name, p);
    return p;
  }
  /* 同步接口遇到还没加载的图：后台从 IDB 读出来，读完广播事件并补一次 hydrate */
  function lazyLoadMedia(name) {
    if (!name || memUrl.has(name) || pendingMediaLoads.has(name)) return;
    pendingMediaLoads.add(name);
    loadDisplayValue(name).then(function () {}, function () {}).then(function () {
      pendingMediaLoads.delete(name);
    });
  }
  function lazyLoadRaw(name) {
    if (!name || memRaw.has(name) || pendingRawLoads.has(name)) return;
    pendingRawLoads.add(name);
    Promise.resolve(S.media && S.media.getRaw ? S.media.getRaw(name) : '').catch(function () {}).then(function () {
      pendingRawLoads.delete(name);
    });
  }
  function scheduleMediaGc(delay) {
    try { if (window.parent !== window) return; } catch (e) {}
    if (autoCleanMode() === 'off') return;
    const wait = typeof delay === 'number' ? delay : 15000;
    const since = Date.now() - lastGcAt;
    const actual = Math.max(wait, since < 30000 ? 30000 - since : 0);
    if (gcTimer) clearTimeout(gcTimer);
    gcTimer = setTimeout(function () {
      gcTimer = 0;
      lastGcAt = Date.now();
      if (autoCleanMode() === 'off') return;
      try {
        if (S.media && typeof S.media.cleanOrphans === 'function') {
          S.media.cleanOrphans().catch(function () {});
        }
      } catch (e) {}
    }, actual);
  }
  /* 后台分批把旧版 dataURL 字符串记录转成二进制 Blob（每次 20 条，做完自动接着下一批） */
  function runBlobMigration() {
    try { if (window.parent !== window) return; } catch (e) {}
    if (!S.media || typeof S.media.migrateToBlobs !== 'function') return;
    S.media.migrateToBlobs(20).then(function (r) {
      if (r && r.remaining > 0) setTimeout(runBlobMigration, 800);
    }).catch(function () {});
  }
  /* 其它 iframe / 标签页改了媒体库时让本地缓存失效（下次用到再按需读），避免旧图/空白 */
  if (mediaChannel) {
    mediaChannel.onmessage = function (ev) {
      const d = ev && ev.data;
      if (!d || d.v !== 1 || !Array.isArray(d.names)) return;
      if (d.type === 'pin') {
        d.names.forEach(function (name) { recentPuts.set(String(name), Date.now()); });
        return;
      }
      d.names.forEach(function (name) {
        const nm = String(name);
        const had = memUrl.has(nm) || memRaw.has(nm);
        dropMediaCache(nm);
        if (d.type === 'refresh' && had) lazyLoadMedia(nm);
      });
    };
  }

  S.media = {
    ready: Promise.resolve(),
    boot() {
      if (mediaBootPromise) return mediaBootPromise;
      const p = (async () => {
        try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
        const db = await openDB();
        if (!db) return;
        try {
          /* 旧版 localStorage 图片兜底键（yanio.media.*）：IDB 可用就搬进 IDB 腾配额 */
          try {
            const fallbackKeys = [];
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.indexOf('yanio.media.') === 0) fallbackKeys.push(k);
            }
            for (const k of fallbackKeys) {
              const name = k.slice('yanio.media.'.length);
              const data = localStorage.getItem(k);
              if (!name || !data) continue;
              const ok = await idbPutBlob(db, name, data);
              /* 写盘期间同键若被更新过就别删，避免把新兜底图删掉 */
              if (ok && localStorage.getItem(k) === data) { try { localStorage.removeItem(k); } catch (e) {} }
            }
          } catch (e) {}
          /* 旧版梦角手机截图（yanio.phone.shots.v1.*）整份存 localStorage，SVG 带壁纸时
             十几张就能把配额顶满；大图迁进 IDB，localStorage 里只留 mref（按内容哈希去重）。 */
          try {
            const shotKeys = [];
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.indexOf('yanio.phone.shots.v1.') === 0) shotKeys.push(k);
            }
            for (const k of shotKeys) {
              let arr = null;
              try { arr = JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { arr = null; }
              if (!Array.isArray(arr)) continue;
              let changed = false;
              const refMap = {};
              for (let i = 0; i < arr.length; i++) {
                const p = arr[i];
                if (!p || typeof p.src !== 'string' || p.src.indexOf('data:') !== 0 || p.src.length < 2000) continue;
                const src = p.src;
                if (!Object.prototype.hasOwnProperty.call(refMap, src)) {
                  const name = refNameFor('phone-shot', src);
                  const ok = await idbPutBlob(db, name, src);
                  refMap[src] = ok ? ('mref:' + name) : '';
                }
                if (!refMap[src]) continue;
                p.src = refMap[src];
                changed = true;
              }
              if (changed) {
                /* 转存图片期间用户可能又截了图 / 改了记录：写回前重读最新一份，
                   只替换确实匹配上的旧 dataURL，避免旧数组把新截图盖掉 */
                let latest = null;
                try { latest = JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { latest = null; }
                if (Array.isArray(latest)) {
                  let latestChanged = false;
                  for (let i = 0; i < latest.length; i++) {
                    const p = latest[i];
                    if (p && typeof p.src === 'string' && refMap[p.src]) {
                      p.src = refMap[p.src];
                      latestChanged = true;
                    }
                  }
                  if (latestChanged) { try { localStorage.setItem(k, JSON.stringify(latest)); } catch (e) {} }
                }
              }
            }
          } catch (e) {}
          await migrateStyleMedia(db);
          await migrateUiMedia(db);
          await migrateContactsMedia(db);
          /* 只把当前数据还引用着的图读进内存：旧版本删字卡/动态留下的几千张孤儿不再
             在启动时全部装进内存，交给后台自动回收清理。 */
          const refs = collectAllMediaRefs();
          let allKeys = [];
          await new Promise((resolve) => {
            try {
              const tx = db.transaction(DB_STORE, 'readonly');
              const keysReq = tx.objectStore(DB_STORE).getAllKeys();
              keysReq.onsuccess = () => {
                allKeys = (keysReq.result || []).map(String).filter(function (name) {
                  /* 缩略图很小、只在相册宫格用到，不随启动全量建 object URL，按需加载即可 */
                  return refs.has(name) && name.indexOf('thumb-') !== 0;
                });
                resolve();
              };
              keysReq.onerror = () => resolve();
              tx.onerror = () => resolve();
              tx.onabort = () => resolve();
            } catch (e) { resolve(); }
          });
          /* 头像 / 桌面头像 / 壁纸优先少量批量读出：先让首屏头像位有图可画，
             其余图片分块读取并让出主线程，避免旧设备一次建几百个 object URL 造成内存尖峰。 */
          const hotKeys = [], otherKeys = [];
          allKeys.forEach(function (name) {
            if (isHotMediaName(name)) hotKeys.push(name); else otherKeys.push(name);
          });
          const loadMediaKeys = async function (list) {
            const BATCH = 24;
            for (let off = 0; off < list.length; off += BATCH) {
              const chunk = list.slice(off, off + BATCH);
              await new Promise((resolve) => {
                let left = chunk.length;
                if (!left) return resolve();
                const done = () => { if (--left === 0) resolve(); };
                try {
                  const tx = db.transaction(DB_STORE, 'readonly');
                  const st = tx.objectStore(DB_STORE);
                  chunk.forEach(function (name) {
                    try {
                      const r = st.get(name);
                      r.onsuccess = () => {
                        const v = r.result;
                        if (v) setDisplayFromValue(String(name), v);
                        done();
                      };
                      r.onerror = done;
                    } catch (e) { done(); }
                  });
                  tx.onerror = resolve;
                  tx.onabort = resolve;
                } catch (e) { resolve(); }
              });
              if (off + BATCH < list.length) await new Promise(function (r) { setTimeout(r, 0); });
            }
          };
          if (hotKeys.length) {
            await loadMediaKeys(hotKeys);
            try { window.dispatchEvent(new CustomEvent('yanio-media-hot-ready')); } catch (e) {}
          }
          if (otherKeys.length) await loadMediaKeys(otherKeys);
        } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('yanio-media-ready')); } catch (e) {}
        try { scheduleMediaGc(6000); } catch (e) {}
        try { if (window.parent === window) setTimeout(function () { runBlobMigration(); }, 9000); } catch (e) {}
        try { if (window.parent === window) scheduleLegacyInlineMigration(); } catch (e) {}
      })();
      mediaBootPromise = p;
      this.ready = p;
      return p;
    },

    /* 同步拿到引用名（按内容哈希，同一张图永远同一个名字）：身份库 / 头像用来去重。 */
    refFor(prefix, dataUrl) {
      if (!dataUrl || typeof dataUrl !== 'string' || dataUrl.indexOf('data:') !== 0) return dataUrl || '';
      if (!('indexedDB' in window)) return dataUrl;
      return 'mref:' + refNameFor(prefix || 'img', dataUrl);
    },

    /* 同步保存图片到 IndexedDB：立刻返回 mref 并把地址放进内存缓存，
       实际写盘异步进行；IDB 不可用 / 写失败时退回 localStorage 兜底键。 */
    hold(dataUrl, prefix) {
      if (!dataUrl || typeof dataUrl !== 'string' || dataUrl.indexOf('data:') !== 0) return dataUrl || '';
      const name = refNameFor(prefix || 'img', dataUrl);
      const ref = 'mref:' + name;
      recentPuts.set(name, Date.now());
      notifyMediaChange('pin', [name]);
      const blob = dataUrlToBlob(dataUrl);
      /* 同内容哈希同名再次写入（重复上传 / 头像库首张又设为当前）：沿用已有地址，
         不要撤销正在显示的 blob: URL，否则页面上的头像会立刻破图。 */
      if (memUrl.has(name)) {
        touchMemUrl(name);
      } else {
        if (memRaw.has(name)) { const old = memRaw.get(name); rawCacheChars = Math.max(0, rawCacheChars - ((old && old.length) || 0)); memRaw.delete(name); }
        setDisplayFromValue(name, blob || dataUrl);
      }
      /* 同步返回 ref 先显示原图；后台和 put() 一样先优化（大图转 WebP / SVG 栅格化 / WAV 降采样）再落盘 */
      const writeP = (async function () {
        const noIdb = !('indexedDB' in window);
        if (noIdb) { try { localStorage.setItem('yanio.media.' + name, dataUrl); } catch (e) {} }
        let data = dataUrl;
        try {
          const slim = await optimizeMediaData(dataUrl);
          if (slim) data = slim;
        } catch (e) {}
        if (noIdb) {
          if (data !== dataUrl) {
            try {
              if (localStorage.getItem('yanio.media.' + name) === dataUrl) localStorage.setItem('yanio.media.' + name, data);
            } catch (e) {}
          }
          return true;
        }
        let db = null;
        try { db = await openDB(); } catch (e) {}
        if (!db) {
          try { localStorage.setItem('yanio.media.' + name, data); return true; } catch (e) { return false; }
        }
        const ok = await idbPutBlob(db, name, mediaStorageValue(data));
        if (!ok) {
          try { localStorage.setItem('yanio.media.' + name, data); } catch (e) {}
          return false;
        }
        notifyMediaChange('refresh', [name]);
        return true;
      })();
      trackMediaWrite(name, writeP);
      return ref;
    },

    /* force=true：不管多小都进 IndexedDB（字卡库批量导入用）。
       opts.keepName=true：按调用方给的名字存（备份导入 / 还原用）。
       普通写入统一做两件事：
       · 大图先压成 WebP（SVG 截图栅格化），极小图保持内联；
       · 文件名按「前缀 + 原始内容哈希 + 长度」归一化，同一张图重复发/重复导入只占一份。 */
    async put(name, dataUrl, force, opts) {
      if (!dataUrl) return '';
      if (!/^data:/.test(dataUrl)) return dataUrl;
      // 只有极小的图（约 1.5KB 以下）内联，其余统一进媒体库按内容哈希去重
      if (!force && dataUrl.length < INLINE_MEDIA_MAX) return dataUrl;
      opts = opts || {};
      let data = await optimizeMediaData(dataUrl);
      let nm = String(name || '');
      if (!opts.keepName) {
        const prefix = mediaPrefixOf(nm);
        /* 哈希用压缩前的原始 dataUrl：和 cards.js 事先算好的 refFor 名字保持一致 */
        nm = refNameFor(prefix, dataUrl);
      }
      recentPuts.set(nm, Date.now());
      notifyMediaChange('pin', [nm]);
      const storedVal = mediaStorageValue(data);
      /* 按内容哈希去重的普通写入：同名即同一张图，保留已在显示的地址；
         keepName（备份还原）可能覆盖不同内容，才重建显示地址。 */
      if (!opts.keepName && memUrl.has(nm)) {
        touchMemUrl(nm);
      } else {
        revokeMemUrl(nm);
        if (memRaw.has(nm)) { const old = memRaw.get(nm); rawCacheChars = Math.max(0, rawCacheChars - ((old && old.length) || 0)); memRaw.delete(nm); }
        setDisplayFromValue(nm, storedVal);
      }
      const db = await openDB();
      if (db) {
        try {
          await new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, 'readwrite');
            tx.objectStore(DB_STORE).put(storedVal, nm);
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('abort'));
          });
          notifyMediaChange('refresh', [nm]);
          return 'mref:' + nm;
        } catch (e) {
          /* 字卡库批量导入必须落 IDB：别偷偷塞回 localStorage 顶爆配额 */
          if (force) throw e;
        }
      } else if (force) {
        throw new Error('IndexedDB 不可用');
      }
      try {
        localStorage.setItem('yanio.media.' + nm, data);
        notifyMediaChange('refresh', [nm]);
        return 'mref:' + nm;
      } catch (e) {
        return data;
      }
    },

    /* 批量写入：先逐条做同样的优化/改名，再用一个 IndexedDB 事务合并落盘。
       大批量备份还原 / 字卡批量导入用，避免几百张图开几百个事务。 */
    async putMany(items, opts) {
      opts = opts || {};
      const list = Array.isArray(items) ? items : [];
      const refs = [];
      const files = [];
      const names = [];
      for (let i = 0; i < list.length; i++) {
        const it = list[i] || {};
        const rawName = String(it.name || '');
        /* ZIP 备份还原：已经是二进制 Blob 的直接落库 */
        if (it.blob && typeof it.blob.size === 'number') {
          if (!rawName) { refs.push(''); continue; }
          recentPuts.set(rawName, Date.now());
          files.push({ nm: rawName, data: null, blob: it.blob, val: it.blob });
          names.push(rawName);
          refs.push('mref:' + rawName);
          if (i % 4 === 0) await new Promise(function (r) { setTimeout(r, 0); });
          continue;
        }
        const rawData = it.dataUrl;
        if (!rawData) { refs.push(''); continue; }
        if (!/^data:/.test(rawData)) { refs.push(rawData); continue; }
        const force = it.force != null ? !!it.force : !!opts.force;
        if (!force && rawData.length < INLINE_MEDIA_MAX) { refs.push(rawData); continue; }
        const data = await optimizeMediaData(rawData);
        let nm = (it.keepName != null ? !!it.keepName : !!opts.keepName) ? rawName : refNameFor(mediaPrefixOf(rawName), rawData);
        if (!nm) nm = refNameFor('img', rawData);
        recentPuts.set(nm, Date.now());
        files.push({ nm: nm, data: data, val: mediaStorageValue(data) });
        names.push(nm);
        refs.push('mref:' + nm);
        /* 每优化几张让出一次主线程，批量还原大备份时界面不会整段卡死 */
        if (i % 4 === 0) await new Promise(function (r) { setTimeout(r, 0); });
      }
      if (!files.length) return refs;
      notifyMediaChange('pin', names);
      const db = await openDB();
      let stored = false;
      if (db) {
        try {
          /* 分块事务：几十张一提交，避免单次超大事务占满内存或中途被浏览器 abort */
          const CHUNK = 40;
          for (let off = 0; off < files.length; off += CHUNK) {
            const chunk = files.slice(off, off + CHUNK);
            await new Promise((resolve, reject) => {
              const tx = db.transaction(DB_STORE, 'readwrite');
              const st = tx.objectStore(DB_STORE);
              chunk.forEach(function (f) { st.put(f.val, f.nm); });
              tx.oncomplete = resolve;
              tx.onerror = () => reject(tx.error);
              tx.onabort = () => reject(tx.error || new Error('abort'));
            });
            if (opts.onProgress) { try { opts.onProgress(Math.min(off + chunk.length, files.length), files.length); } catch (er) {} }
            await new Promise(function (r) { setTimeout(r, 0); });
          }
          stored = true;
        } catch (e) {
          if (opts.force) throw e;
        }
      } else if (opts.force) {
        throw new Error('IndexedDB 不可用');
      }
      if (!stored) {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          let data = f.data;
          if (data == null && f.blob) { try { data = await blobToDataUrl(f.blob); } catch (e) { data = ''; } }
          if (data) { try { localStorage.setItem('yanio.media.' + f.nm, data); } catch (e) {} }
        }
      }
      files.forEach(function (f) {
        dropMediaCache(f.nm);
        setDisplayFromValue(f.nm, f.val);
      });
      notifyMediaChange('refresh', names);
      return refs;
    },

    /* 直接写 Blob（相册上传 / 相机 / 录像走这里，避免大图先转 base64 字符串占内存） */
    async putBlob(name, blob) {
      if (!name || !blob) throw new Error('empty blob');
      const nm = String(name);
      recentPuts.set(nm, Date.now());
      notifyMediaChange('pin', [nm]);
      dropMediaCache(nm);
      setDisplayFromValue(nm, blob);
      const db = await openDB();
      if (!db) { dropMediaCache(nm); throw new Error('IndexedDB 不可用'); }
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(blob, nm);
          tx.oncomplete = resolve;
          tx.onerror = function () { reject(tx.error || new Error('write failed')); };
          tx.onabort = function () { reject(tx.error || new Error('write abort')); };
        });
      } catch (e) {
        dropMediaCache(nm);
        throw e;
      }
      notifyMediaChange('refresh', [nm]);
      return 'mref:' + nm;
    },

    /* 相册 / 相机统一写图入口：输入可以是 File / Blob / dataURL。
       图片按最大边缩放并转 WebP（GIF 小动图保留原片），同时生成 360px 缩略图；
       返回 { ref, thumb }，不把大图 base64 留在文字数据里。 */
    async savePhoto(name, input, opts) {
      opts = opts || {};
      const prefix = mediaPrefixOf(String(name || 'photo'));
      let blob = null;
      if (typeof input === 'string') {
        if (!input) throw new Error('empty input');
        if (input.indexOf('data:') !== 0) return { ref: input, thumb: '' };
        blob = dataUrlToBlob(input);
      } else if (input && typeof input.size === 'number') {
        blob = input;
      } else if (input && input.file && typeof input.file.size === 'number') {
        blob = input.file;
      }
      if (!blob || !blob.size) throw new Error('empty image');
      if (!blob.type) {
        const nm = String((input && input.name) || opts.filename || '');
        const ext = ((/\.(jpe?g|png|gif|webp|bmp|svg)$/i.exec(nm) || [])[1] || '').toLowerCase();
        const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' }[ext] || '';
        if (mime) { try { blob = new Blob([blob], { type: mime }); } catch (e) {} }
      }
      const typ = String(blob.type || '').toLowerCase();
      if (/^video\//.test(typ) || opts.video) {
        const nm = await blobContentName(prefix, blob);
        const ref = await this.putBlob(nm, blob);
        let thumb = '';
        if (opts.poster) {
          try {
            const pb = dataUrlToBlob(String(opts.poster));
            const tb = pb ? await makeThumbBlobFromBlob(pb) : null;
            if (tb && tb.size) {
              const tr = await this.putBlob('thumb-' + nm, tb);
              if (tr) thumb = tr;
            }
          } catch (e) {}
        }
        return { ref: ref, thumb: thumb };
      }
      if (!/^image\//.test(typ) && !/\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(String(opts.filename || ''))) {
        throw new Error('不是图片');
      }
      const srcUrl = URL.createObjectURL(blob);
      try {
        let img = null;
        try { img = await loadImageElement(srcUrl, 20000); }
        catch (e) { throw new Error('图片解析失败'); }
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (!w || !h) throw new Error('图片解析失败');
        const isGif = /^image\/gif/.test(typ);
        const isSvg = /^image\/svg\+xml/.test(typ);
        const maxSide = Math.max(320, Number(opts.maxSide) || 1280);
        const quality = Math.min(0.95, Math.max(0.5, Number(opts.quality) || 0.82));
        const forceSlimGif = isGif && blob.size > GIF_MAX_BYTES;
        let outBlob = blob;
        if (!isGif || forceSlimGif) {
          let scale = Math.min(1, maxSide / Math.max(w, h));
          if (isSvg) scale = Math.min(2, maxSide / Math.max(w, h));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          try {
            const cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            const ctx = cv.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, cw, ch);
              const enc = await encodeCanvasBlob(cv, quality);
              if (enc && enc.size && (forceSlimGif || enc.size < blob.size)) outBlob = enc;
            }
            cv.width = cv.height = 0;
          } catch (e) {}
        }
        const nm = await blobContentName(prefix, outBlob);
        const ref = await this.putBlob(nm, outBlob);
        let thumb = '';
        try {
          const tb = await makeThumbBlobFromImage(img, 360, 0.72);
          if (tb && tb.size) {
            const tr = await this.putBlob('thumb-' + nm, tb);
            if (tr) thumb = tr;
          }
        } catch (e) {}
        if (forceSlimGif) { try { notifySlimGif(); } catch (e) {} }
        return { ref: ref, thumb: thumb };
      } finally {
        try { URL.revokeObjectURL(srcUrl); } catch (e) {}
      }
    },

    /* 按需读显示地址（Blob object URL / 旧 dataURL）；用于缩略图或未在启动预载的图 */
    async ensureDisplay(ref) {
      if (!ref) return '';
      if (!this.isRef(ref)) return String(ref);
      const name = this.nameFrom(ref);
      if (memUrl.has(name)) { touchMemUrl(name); return memUrl.get(name); }
      return await loadDisplayValue(name);
    },

    async getBlob(name) {
      const nm = String(name || '');
      if (!nm) return null;
      const v = await readMediaFromDB(nm);
      if (v && typeof v === 'object' && typeof v.size === 'number') return v;
      if (typeof v === 'string' && v.indexOf('data:') === 0) return dataUrlToBlob(v);
      try {
        const lv = localStorage.getItem('yanio.media.' + nm) || '';
        if (lv) return lv.indexOf('data:') === 0 ? dataUrlToBlob(lv) : new Blob([lv]);
      } catch (e) {}
      return null;
    },

    /* 为已有原图补一张缩略图：优先复用已存的 thumb-<name>，没有就现场压一张存起来 */
    async ensureThumb(ref) {
      const s = String(ref || '');
      if (!this.isRef(s)) return '';
      const mainName = this.nameFrom(s);
      if (!mainName || mainName.indexOf('thumb-') === 0) return '';
      const thumbName = 'thumb-' + mainName;
      if (memUrl.has(thumbName)) { touchMemUrl(thumbName); return 'mref:' + thumbName; }
      const db = await openDB();
      if (!db) return '';
      const existing = await new Promise(function (resolve) {
        try {
          const tx = db.transaction(DB_STORE, 'readonly');
          const r = tx.objectStore(DB_STORE).get(thumbName);
          r.onsuccess = function () { resolve(r.result || null); };
          r.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
      if (existing) {
        setDisplayFromValue(thumbName, existing);
        recentPuts.set(thumbName, Date.now());
        return 'mref:' + thumbName;
      }
      const blob = await this.getBlob(mainName);
      if (!blob) return '';
      const tb = await makeThumbBlobFromBlob(blob);
      if (!tb || !tb.size) return '';
      try {
        const tr = await this.putBlob(thumbName, tb);
        return tr || '';
      } catch (e) { return ''; }
    },

    /* 只在没有任何 yanio.* 数据引用它时才删；相册删图用它，避免误删聊天 / 素材共用的图 */
    async removeIfUnused(ref) {
      if (!ref) return false;
      const name = this.isRef(ref) ? this.nameFrom(ref) : String(ref);
      if (!name) return false;
      let refs = null;
      try { refs = collectAllMediaRefs(); } catch (e) { refs = null; }
      if (!refs || refs.has(name)) return false;
      await this.remove(name);
      return true;
    },

    /* 释放显示地址缓存（对象 URL），下次用会按需重读 */
    release(ref) {
      if (!ref) return;
      const name = this.isRef(ref) ? this.nameFrom(ref) : String(ref);
      if (name) dropMediaCache(name);
    },

    /* 离开页面 / 面板收起时收紧图片内存缓存：清 raw dataURL 同步缓存；
       hard=true 时连对象 URL 一起收回（只用于确认页面已卸载/隐藏到不需要显示的场景） */
    releaseMemory(opts) {
      memRaw.clear();
      rawCacheChars = 0;
      if (opts && opts.hard) {
        /* 页面里仍在显示的 blob 地址保留，避免收回后界面直接变破图 */
        const used = collectDomMediaUrls();
        Array.from(memUrl.keys()).forEach(function (k) {
          const u = memUrl.get(k);
          if (u && u.indexOf('blob:') === 0 && used.has(u)) return;
          revokeMemUrl(k);
        });
      }
    },

    src(ref) {
      if (!ref) return '';
      const s = String(ref);
      if (s.indexOf('mref:') === 0) {
        const n = s.slice(5);
        if (memUrl.has(n)) { touchMemUrl(n); return memUrl.get(n); }
        try {
          const v = localStorage.getItem('yanio.media.' + n);
          if (v) { setMemUrl(n, v); return v; }
        } catch (e) {}
        lazyLoadMedia(n);
        return '';
      }
      return s;
    },

    /* 同步取原始 dataURL：只有小图缓存或旧 dataURL 兜底能同步拿到；大图返回空，
       需要原图的调用方走 getRaw() 异步取（大图不再常驻 JS 内存）。 */
    raw(ref) {
      if (!ref) return '';
      const s = String(ref);
      if (s.indexOf('mref:') === 0) {
        const n = s.slice(5);
        const rv = touchRawValue(n);
        if (rv != null) return rv;
        const u = memUrl.get(n);
        if (u && u.indexOf('data:') === 0) return u;
        try {
          const v = localStorage.getItem('yanio.media.' + n);
          if (v) { cacheRawValue(n, v); return v; }
        } catch (e) {}
        lazyLoadRaw(n);
        return '';
      }
      return s;
    },

    /* 供别的视图/删除入口主动触发空闲回收（只清理没人引用的图） */
    gcSoon(delay) { scheduleMediaGc(delay); },

    /* 按名字取原始 dataURL：不依赖 boot，桌面上导出也能拿到 IndexedDB 里的图片 */
    async getRaw(name) {
      const cachedRaw = touchRawValue(name);
      if (cachedRaw != null) return cachedRaw;
      /* hold() 是同步返回 mref、异步落盘：导出 / 读原图前先等它写完，避免刚换的头像 / 背景图漏进备份 */
      if (pendingMediaWrites.has(name)) {
        try { await pendingMediaWrites.get(name); } catch (e) {}
      }
      let v = '';
      try { v = localStorage.getItem('yanio.media.' + name) || ''; } catch (e) {}
      if (v) {
        cacheRawValue(name, v);
        if (!memUrl.has(name)) setMemUrl(name, v);
        return v;
      }
      const db = await openDB();
      if (!db) return '';
      try {
        let raw = await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const r = tx.objectStore(DB_STORE).get(name);
          r.onsuccess = () => resolve(r.result || '');
          r.onerror = () => resolve('');
        });
        if (raw && typeof raw !== 'string' && typeof raw.size === 'number') raw = await blobToDataUrl(raw);
        if (typeof raw === 'string' && raw) cacheRawValue(name, raw);
        return typeof raw === 'string' ? raw : '';
      } catch (e) {
        return '';
      }
    },

    /* 媒体库体积（查看存储用）：值都是 dataURL，按 UTF-16 每字符 2 字节算；
       同时按文件名前缀汇总来源，方便看清 500 张字卡之外还存了什么。 */
    async stats() {
      const db = await openDB();
      if (!db) return { ok: false, count: 0, bytes: 0, groups: [] };
      try {
        return await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).openCursor();
          let count = 0, bytes = 0;
          const map = {};
          req.onsuccess = () => {
            const cur = req.result;
            if (!cur) {
              const groups = Object.keys(map).map(function (k) { return map[k]; })
                .sort(function (a, b) { return b.bytes - a.bytes; });
              return resolve({ ok: true, count, bytes, groups });
            }
            const v = cur.value;
            const b = typeof v === 'string' ? v.length * 2 : (v && v.size) || 0;
            bytes += b;
            count++;
            const g = mediaKindOf(String(cur.key));
            if (!map[g]) map[g] = { name: g, count: 0, bytes: 0 };
            map[g].count++;
            map[g].bytes += b;
            cur.continue();
          };
          req.onerror = () => resolve({ ok: false, count: 0, bytes: 0, groups: [] });
        });
      } catch (e) {
        return { ok: false, count: 0, bytes: 0, groups: [] };
      }
    },

    isRef(v) { return typeof v === 'string' && v.indexOf('mref:') === 0; },

    nameFrom(ref) { return String(ref || '').replace(/^mref:/, ''); },

    /* 反向查：UI 拿到的是 blob: object URL（例如身份库返回的头像地址），
       保存 / 做截图快照时再换回 mref，别把 blob: 写进存储。 */
    refFromSrc(src) {
      const s = String(src || '');
      if (!s || s.indexOf('blob:') !== 0) return '';
      for (const entry of memUrl) {
        if (entry[1] === s) return 'mref:' + entry[0];
      }
      return '';
    },

    /* 渲染后把 <img data-mref> 填上；还没加载到的先不标记 hydrated，加载完成后会再补一次 */
    hydrate(root) {
      U.$$('[data-mref]', root || document).forEach((el) => {
        if (el.dataset.hydrated === '1') return;
        const s = S.media.src(el.dataset.mref);
        if (!s) return;
        if (el.tagName === 'IMG') el.src = s;
        else el.style.backgroundImage = 'url("' + s.replace(/"/g, '\\"') + '")';
        el.dataset.hydrated = '1';
      });
    },

    async allRaw() {
      await this.ready;
      const out = {};
      memRaw.forEach((v, k) => { out[k] = v; });
      return out;
    },

    /* 删除一张图：相册删照片时顺手清掉，别在 IndexedDB 里留孤儿 */
    async remove(name) {
      if (!name) return;
      dropMediaCache(name);
      recentPuts.delete(name);
      try { localStorage.removeItem('yanio.media.' + name); } catch (e) {}
      notifyMediaChange('delete', [name]);
      const db = await openDB();
      if (!db) return;
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).delete(name);
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        });
      } catch (e) {}
    },

    /* 导入覆盖后清掉备份里没有的旧图，避免 IndexedDB / 兜底键里越积越多 */
    async prune(keepNames) {
      const keep = new Set(Array.isArray(keepNames) ? keepNames.map(String) : []);
      try {
        const dead = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('yanio.media.') === 0 && !keep.has(k.slice('yanio.media.'.length))) dead.push(k);
        }
        dead.forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
      } catch (e) {}
      Array.from(new Set(Array.from(memRaw.keys()).concat(Array.from(memUrl.keys())))).forEach((k) => {
        if (!keep.has(String(k))) dropMediaCache(String(k));
      });
      const db = await openDB();
      if (!db) return;
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readwrite');
          const st = tx.objectStore(DB_STORE);
          const rq = st.getAllKeys();
          rq.onsuccess = () => {
            const keys = rq.result || [];
            keys.forEach((k) => { if (!keep.has(String(k))) st.delete(k); });
          };
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        });
      } catch (e) {}
    },

    /* 删除没有被任何 yanio.* 数据引用的图片 / 语音 / SVG 截图。
       删字卡、删动态、删聊天图片时旧版本没有同步清 yanio-media，时间久了会积成几百 MB 孤儿。
       引用来源：localStorage（含 yanio-state 全量键、手机截图、素材库标记）、sessionStorage、素材库 IDB。 */
    async cleanOrphans() {
      try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
      const foreign = cleanupForeignStateKeys();
      const db = await openDB();
      if (!db) return { ok: false, removed: 0, removedBytes: 0, kept: 0, keptBytes: 0, total: 0, totalBytes: 0, foreignRemoved: foreign.count, foreignBytes: foreign.bytes };
      const refs = collectAllMediaRefs();
      const dead = [];
      let total = 0, totalBytes = 0;
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).openCursor();
          req.onsuccess = () => {
            const cur = req.result;
            if (!cur) return;
            const name = String(cur.key);
            const v = cur.value;
            const bytes = typeof v === 'string' ? v.length * 2 : ((v && v.size) || 0);
            total++; totalBytes += bytes;
            if (!refs.has(name) && !isRecentMedia(name)) dead.push({ name: name, bytes: bytes });
            try { cur.continue(); } catch (e) {}
          };
          req.onerror = () => resolve();
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        });
      } catch (e) {
        return { ok: false, removed: 0, removedBytes: 0, kept: 0, keptBytes: 0, total: 0, totalBytes: 0 };
      }
      if (!dead.length) {
        return { ok: true, removed: 0, removedBytes: 0, kept: total, keptBytes: totalBytes, total: total, totalBytes: totalBytes };
      }
      /* 真正删除前再扫一遍引用：这期间用户可能刚加了图（新图也会被 recentPuts 保护） */
      const fresh = collectAllMediaRefs();
      const list = dead.filter(function (x) { return !fresh.has(x.name) && !isRecentMedia(x.name); });
      if (!list.length) {
        return { ok: true, removed: 0, removedBytes: 0, kept: total, keptBytes: totalBytes, total: total, totalBytes: totalBytes };
      }
      let removedBytes = 0;
      list.forEach(function (x) { removedBytes += x.bytes || 0; });
      let ok = false;
      try {
        ok = await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readwrite');
          const st = tx.objectStore(DB_STORE);
          list.forEach(function (x) { st.delete(x.name); });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        });
      } catch (e) { ok = false; }
      if (!ok) return { ok: false, removed: 0, removedBytes: 0, kept: total, keptBytes: totalBytes, total: total, totalBytes: totalBytes };
      const removed = list.length;
      list.forEach(function (x) {
        dropMediaCache(x.name); recentPuts.delete(x.name);
        try { localStorage.removeItem('yanio.media.' + x.name); } catch (e) {}
      });
      notifyMediaChange('delete', list.map(function (x) { return x.name; }));
      return {
        ok: true, removed: removed, removedBytes: removedBytes,
        kept: total - removed, keptBytes: totalBytes - removedBytes, total: total, totalBytes: totalBytes
      };
    },

    /* 把 yanio-media 里体积较大的图片重新编码成更小的 WebP（原地覆盖同名记录，引用不变）。
       SVG 截图（带壁纸 / 字体时很大）会按 2x 内栅格化成位图；普通 GIF / WebP 跳过，避免动图丢帧或反复有损压缩；
       超过 3MB 的旧 GIF 只保留第一帧转静态图。 */
    async compress(opts) {
      opts = opts || {};
      const minChars = Math.max(1000, Number(opts.minChars) || 48000);
      const maxSide = Math.max(320, Number(opts.maxSide) || 1080);
      const quality = Math.min(0.95, Math.max(0.4, Number(opts.quality) || 0.78));
      const maxCount = Math.max(0, Math.floor(Number(opts.maxCount) || 0));
      const tried = opts.tried instanceof Set ? opts.tried : null;
      const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
      const db = await openDB();
      if (!db) return { ok: false, candidates: 0, totalCandidates: 0, remaining: 0, compressed: 0, savedBytes: 0 };
      const keys = [];
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).openCursor();
          req.onsuccess = () => {
            const cur = req.result;
            if (!cur) return resolve();
            const key = String(cur.key);
            const v = cur.value;
            const seen = tried && tried.has(key);
            if (!seen) {
              if (typeof v === 'string') {
                if (/^data:image\/gif[;,]/.test(v)) {
                  if (dataUrlApproxBytes(v) > GIF_MAX_BYTES) keys.push(key);
                } else if (v.length >= minChars && /^data:image\/(?:jpeg|jpg|png|svg\+xml)[;,]/.test(v) && !/<animate/i.test(v)) {
                  keys.push(key);
                }
              } else if (v && typeof v.size === 'number') {
                const ty = String(v.type || '');
                if (/^image\/gif$/i.test(ty)) {
                  if (v.size > GIF_MAX_BYTES) keys.push(key);
                } else if (/^image\/(?:jpeg|jpg|png|svg\+xml)$/i.test(ty)) {
                  if (v.size >= minChars * 0.6) keys.push(key);
                }
              }
            }
            try { cur.continue(); } catch (e) { resolve(); }
          };
          req.onerror = () => resolve();
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        });
      } catch (e) { return { ok: false, candidates: 0, totalCandidates: 0, remaining: 0, compressed: 0, savedBytes: 0 }; }
      const workKeys = maxCount > 0 ? keys.slice(0, maxCount) : keys;
      let compressed = 0, savedBytes = 0, beforeBytes = 0, afterBytes = 0;
      let slimmedGif = 0;
      async function readKey(key) {
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(DB_STORE, 'readonly');
            const r = tx.objectStore(DB_STORE).get(key);
            r.onsuccess = async () => {
              let v = r.result == null ? '' : r.result;
              if (v && typeof v !== 'string' && typeof v.size === 'number') v = await blobToDataUrl(v);
              resolve(typeof v === 'string' ? v : '');
            };
            r.onerror = () => resolve('');
          } catch (e) { resolve(''); }
        });
      }
      function writeKeyBlob(key, blob) {
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(DB_STORE, 'readwrite');
            tx.objectStore(DB_STORE).put(blob, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
          } catch (e) { resolve(false); }
        });
      }
      const changed = [];
      const commitOut = async function (key, src, out) {
        const blob = mediaStorageValue(out);
        const ok = await writeKeyBlob(key, blob);
        if (!ok) return false;
        compressed++;
        beforeBytes += src.length * 2;
        afterBytes += out.length * 2;
        savedBytes += Math.max(0, (src.length - out.length) * 2);
        dropMediaCache(key);
        setDisplayFromValue(key, blob);
        changed.push(key);
        return true;
      };
      for (let i = 0; i < workKeys.length; i++) {
        const key = workKeys[i];
        if (tried) tried.add(key);
        try {
          const src = await readKey(key);
          if (typeof src === 'string') {
            if (/^data:image\/gif[;,]/.test(src)) {
              if (dataUrlApproxBytes(src) > GIF_MAX_BYTES) {
                const out = await encodeSlimImage(src, maxSide, quality);
                if (out && /^data:image\/(?:webp|png|jpe?g)[;,]/.test(out) && out.length < src.length) {
                  if (await commitOut(key, src, out)) slimmedGif++;
                }
              }
            } else if (src.length >= minChars &&
              /^data:image\/(?:jpeg|jpg|png|svg\+xml)[;,]/.test(src) && !/<animate/i.test(src)) {
              const out = await encodeSlimImage(src, maxSide, quality);
              if (out && out.length < src.length * 0.88) await commitOut(key, src, out);
            }
          }
        } catch (e) {}
        if (onProgress) { try { onProgress(i + 1, workKeys.length, key); } catch (e) {} }
      }
      if (changed.length) notifyMediaChange('refresh', changed);
      if (slimmedGif) { try { notifySlimGif(); } catch (e) {} }
      return {
        ok: true, candidates: workKeys.length, totalCandidates: keys.length,
        remaining: Math.max(0, keys.length - workKeys.length),
        compressed, savedBytes, beforeBytes, afterBytes
      };
    },

    /* 把旧版直接存在 yanio-media 里的 dataURL 字符串分批转成二进制 Blob（不改变引用名）。
       启动后后台自动调用，storage 页也可手动调用；返回 remaining 供继续排下一批。 */
    async migrateToBlobs(maxCount) {
      const db = await openDB();
      if (!db) return { ok: false, migrated: 0, savedBytes: 0, remaining: 0 };
      if (!blobMigKeys) {
        const keys = [];
        try {
          await new Promise((resolve) => {
            const tx = db.transaction(DB_STORE, 'readonly');
            const req = tx.objectStore(DB_STORE).openCursor();
            req.onsuccess = () => {
              const cur = req.result;
              if (!cur) return resolve();
              const v = cur.value;
              if (typeof v === 'string' && v.indexOf('data:') === 0) keys.push(String(cur.key));
              try { cur.continue(); } catch (e) { resolve(); }
            };
            req.onerror = () => resolve();
            tx.oncomplete = resolve;
            tx.onerror = resolve;
            tx.onabort = resolve;
          });
        } catch (e) { return { ok: false, migrated: 0, savedBytes: 0, remaining: 0 }; }
        blobMigKeys = keys;
      }
      const limit = Math.max(1, Number(maxCount) || 12);
      const batch = blobMigKeys.splice(0, limit);
      let migrated = 0, savedBytes = 0;
      for (let i = 0; i < batch.length; i++) {
        const key = batch[i];
        try {
          const src = await new Promise((resolve) => {
            try {
              const tx = db.transaction(DB_STORE, 'readonly');
              const r = tx.objectStore(DB_STORE).get(key);
              r.onsuccess = () => resolve(r.result == null ? '' : r.result);
              r.onerror = () => resolve('');
            } catch (e) { resolve(''); }
          });
          if (typeof src !== 'string' || src.indexOf('data:') !== 0) continue;
          const blob = dataUrlToBlob(src);
          if (!blob || blob.size >= src.length) continue;
          const ok = await new Promise((resolve) => {
            try {
              const tx = db.transaction(DB_STORE, 'readwrite');
              tx.objectStore(DB_STORE).put(blob, key);
              tx.oncomplete = () => resolve(true);
              tx.onerror = () => resolve(false);
              tx.onabort = () => resolve(false);
            } catch (e) { resolve(false); }
          });
          if (ok) { migrated++; savedBytes += Math.max(0, src.length - blob.size); }
        } catch (e) {}
      }
      return { ok: true, migrated, savedBytes, remaining: blobMigKeys.length };
    }
  };

  /* ---------- 旧版内联 dataURL 迁移（存量） ----------
     新写入已把图片 / 语音放进 yanio-media；老版本留在状态 JSON 与素材库里的 base64
     在启动后分批搬出，改成 mref 引用。写入前重读原串，避免覆盖这期间用户的新改动。 */
  const INLINE_MIGRATE_SKIP = {
    'yanio.chat.style.v1': 1,
    'yanio.x.ui.v1': 1,
    'yanio.contacts.v1': 1,
    'yanio.x.social.v1': 1,
    'yanio.system.v1': 1
  };
  function inlineMigrateIsAsset(s) {
    return typeof s === 'string' && s.length > INLINE_MEDIA_MAX &&
      (s.indexOf('data:image/') === 0 || s.indexOf('data:audio/') === 0);
  }
  function inlineMigratePrefix(key, path) {
    const k = String(key || '');
    const parts = Array.isArray(path) ? path.map(String) : [];
    if (k === '__materials__') {
      const ps = parts.join('.');
      if (parts.indexOf('audio') >= 0 || ps.indexOf('语音') >= 0) return 'card-audio';
      return 'card';
    }
    if (k.indexOf('yanio.chat.') === 0) return 'chat';
    if (k.indexOf('yanio.phone.shots.') === 0) return 'phone-shot';
    if (k.indexOf('yanio.phone.') === 0) return 'ph';
    if (k.indexOf('yanio.snow.') === 0) return 'snow';
    if (k.indexOf('yanio.wenxin.') === 0) return 'wx';
    if (k.indexOf('yanio.decor.') === 0) return 'decor';
    if (k.indexOf('yanio.camera.') === 0) return 'cam-sticker';
    if (k.indexOf('yanio.glass.home.') === 0) {
      const s = parts.join('.');
      if (s.indexOf('shot') >= 0) return 'shot';
      if (s.indexOf('moments') >= 0) return 'moment';
      if (s.indexOf('photos') >= 0) return 'photo';
      if (s.indexOf('sms') >= 0) return 'chat';
      if (s.indexOf('calls') >= 0) return 'call';
      if (s.indexOf('widgets') >= 0) return 'wall';
      return 'img';
    }
    return 'img';
  }
  async function convertInlineAsset(str, key, path, map) {
    if (!inlineMigrateIsAsset(str)) return str;
    if (map.has(str)) return map.get(str);
    let ref = '';
    try {
      ref = await S.media.put(inlineMigratePrefix(key, path), str, true);
    } catch (e) { ref = ''; }
    if (!ref || !S.media.isRef(ref)) return str;
    map.set(str, ref);
    return ref;
  }
  async function walkInlineAssets(node, key, path, map) {
    if (typeof node === 'string') return convertInlineAsset(node, key, path, map);
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const v = node[i];
        if (v && typeof v === 'object') node[i] = await walkInlineAssets(v, key, path, map);
        else if (inlineMigrateIsAsset(v)) node[i] = await convertInlineAsset(v, key, path, map);
      }
      return node;
    }
    if (node && typeof node === 'object') {
      const ks = Object.keys(node);
      for (let i = 0; i < ks.length; i++) {
        const k = ks[i];
        const v = node[k];
        if (inlineMigrateIsAsset(v)) node[k] = await convertInlineAsset(v, key, path.concat([k]), map);
        else if (v && typeof v === 'object') node[k] = await walkInlineAssets(v, key, path.concat([k]), map);
      }
      return node;
    }
    return node;
  }
  function dispatchLocalStorageEvent(key, oldValue, newValue) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: key, oldValue: oldValue, newValue: newValue, url: location.href });
      } catch (e) { ev = null; }
      if (!ev) {
        try {
          ev = document.createEvent('StorageEvent');
          ev.initStorageEvent('storage', false, false, key, oldValue, newValue, location.href, null);
        } catch (e2) {
          ev = document.createEvent('Event');
          ev.initEvent('storage', false, false);
          ev.key = key; ev.newValue = newValue; ev.oldValue = oldValue;
        }
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  async function migrateInlineStateKey(key) {
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) { raw = ''; }
    if (!raw || raw.indexOf('data:') < 0) return { changed: false, migrated: 0, savedBytes: 0 };
    for (let attempt = 0; attempt < 2; attempt++) {
      let doc = null;
      try { doc = JSON.parse(raw); } catch (e) { return { changed: false, migrated: 0, savedBytes: 0 }; }
      const map = new Map();
      await walkInlineAssets(doc, key, [], map);
      if (!map.size) return { changed: false, migrated: 0, savedBytes: 0 };
      let curRaw = '';
      try { curRaw = localStorage.getItem(key) || ''; } catch (e) { curRaw = ''; }
      if (curRaw !== raw) { raw = curRaw; continue; }
      let outRaw = '';
      try { outRaw = JSON.stringify(doc); } catch (e) { return { changed: false, migrated: 0, savedBytes: 0 }; }
      if (outRaw === raw) return { changed: false, migrated: 0, savedBytes: 0 };
      const write = function () {
        try { localStorage.setItem(key, outRaw); return true; } catch (e) { return false; }
      };
      const ok = (U && U.quiet) ? U.quiet(write) : write();
      if (!ok) return { changed: false, migrated: 0, savedBytes: 0 };
      if (key === 'yanio.glass.home.v1') {
        try { if (window.Home) window.Home.S = doc; } catch (e) {}
      }
      /* 聊天键不额外派发同窗 storage：聊天 iframe 本身会收到广播，避免重复触发通知类监听 */
      if (key.indexOf('yanio.chat.') !== 0) {
        try { dispatchLocalStorageEvent(key, raw, outRaw); } catch (e) {}
      }
      let mediaBytes = 0;
      map.forEach(function (_ref, original) { mediaBytes += dataUrlApproxBytes(original); });
      const stateDelta = Math.max(0, (raw.length - outRaw.length) * 2);
      return { changed: true, migrated: map.size, savedBytes: Math.max(0, stateDelta - mediaBytes) };
    }
    return { changed: false, migrated: 0, savedBytes: 0 };
  }
  async function migrateInlineMaterials() {
    let migrated = 0, savedBytes = 0;
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    const ids = Array.from(matMem.keys());
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const data = matMem.get(id);
      if (!data || typeof data !== 'object') continue;
      let beforeRaw = '';
      try { beforeRaw = JSON.stringify(data); } catch (e) { continue; }
      if (beforeRaw.indexOf('data:') < 0) continue;
      const map = new Map();
      await walkInlineAssets(data, '__materials__', [], map);
      if (!map.size) continue;
      let afterRaw = '';
      try { afterRaw = JSON.stringify(data); } catch (e) { continue; }
      if (afterRaw === beforeRaw) continue;
      let ok = false;
      try { ok = await S.saveMaterialsAsync(id, data); } catch (e) { ok = false; }
      if (!ok) continue;
      let mediaBytes = 0;
      map.forEach(function (_ref, original) { mediaBytes += dataUrlApproxBytes(original); });
      migrated += map.size;
      savedBytes += Math.max(0, (beforeRaw.length - afterRaw.length) * 2 - mediaBytes);
      try { matPing(id); } catch (e) {}
    }
    return { migrated: migrated, savedBytes: savedBytes };
  }
  let inlineMigrateJob = null;
  function runLegacyInlineMigration(opts) {
    if (inlineMigrateJob) return inlineMigrateJob;
    opts = opts || {};
    const job = (async function () {
      const result = { ok: true, keys: 0, migrated: 0, savedBytes: 0, materials: 0 };
      const keys = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf('yanio.') !== 0) continue;
          if (k.indexOf('yanio.media.') === 0) continue;
          if (k.indexOf('yanio.materials.v1.') === 0) continue;
          if (INLINE_MIGRATE_SKIP[k]) continue;
          keys.push(k);
        }
      } catch (e) {}
      try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
      for (let i = 0; i < keys.length; i++) {
        try {
          const r = await migrateInlineStateKey(keys[i]);
          if (r && r.changed) {
            result.keys++;
            result.migrated += r.migrated || 0;
            result.savedBytes += r.savedBytes || 0;
          }
        } catch (e) {}
        if (opts.onProgress) { try { opts.onProgress(i + 1, keys.length); } catch (e) {} }
        if (i % 3 === 2) await new Promise(function (res) { setTimeout(res, 0); });
      }
      try {
        const mr = await migrateInlineMaterials();
        result.materials = mr.migrated || 0;
        result.migrated += mr.migrated || 0;
        result.savedBytes += mr.savedBytes || 0;
      } catch (e) {}
      return result;
    })();
    inlineMigrateJob = job;
    const clear = function () { if (inlineMigrateJob === job) inlineMigrateJob = null; };
    job.then(clear, clear);
    return job;
  }
  function scheduleLegacyInlineMigration() {
    try { if (window.parent !== window) return; } catch (e) { return; }
    setTimeout(function () {
      runLegacyInlineMigration().then(function () {
        scheduleAutoMediaCompress(4000);
      }, function () {
        scheduleAutoMediaCompress(4000);
      });
    }, 4500);
  }
  const autoCompressTried = new Set();
  let autoCompressScheduled = false;
  let autoCompressBatches = 0;
  function scheduleAutoMediaCompress(delay) {
    try { if (window.parent !== window) return; } catch (e) { return; }
    /* 有损压缩只在用户明确选择「深度清理」时自动跑；默认 / 轻度都不动在用图片 */
    if (autoCleanMode() !== 'deep') return;
    if (autoCompressScheduled) return;
    autoCompressScheduled = true;
    const run = function () {
      try {
        if (document.hidden) { setTimeout(run, 6000); return; }
      } catch (e) {}
      if (autoCleanMode() !== 'deep') { autoCompressScheduled = false; return; }
      if (!S.media || typeof S.media.compress !== 'function') return;
      S.media.compress({
        minChars: AUTO_COMPRESS_MIN_CHARS, maxSide: 1080, quality: 0.78,
        maxCount: 24, tried: autoCompressTried
      }).then(function (r) {
        autoCompressBatches++;
        if (!r || !r.ok) return;
        if (r.remaining > 0 && autoCompressBatches < 4) setTimeout(run, 8000);
      }, function () {});
    };
    setTimeout(run, Math.max(500, Number(delay) || 8000));
  }
  S.media.migrateLegacyInline = runLegacyInlineMigration;
  S.media.scheduleAutoCompress = scheduleAutoMediaCompress;

  /* 按媒体文件名前缀归类，存储页显示分布用（不认识的老数据归到「其它 / 旧版遗留」） */
  function mediaKindOf(name) {
    const s = String(name || '');
    if (s.indexOf('thumb-') === 0) return '相册缩略图';
    if (s.indexOf('card-audio-') === 0) return '语音字卡';
    if (s.indexOf('card-') === 0) return '字卡图片';
    if (s.indexOf('phone-shot-') === 0) return 'TA 手机截图';
    if (s.indexOf('shot-') === 0) return '截图内嵌图';
    if (s.indexOf('chat-') === 0) return '聊天图片 / 语音';
    if (s.indexOf('photo-') === 0) return '桌面相册 / 相机';
    if (s.indexOf('dm-') === 0) return '动态私信图片';
    if (s.indexOf('moment-') === 0) return '动态图片';
    if (s.indexOf('ph-') === 0) return 'TA 手机相册';
    if (s.indexOf('cam-sticker-') === 0 || s.indexOf('ta-cam-') === 0) return '相机拍摄';
    if (s.indexOf('ava-') === 0) return '头像库';
    if (s.indexOf('x-banner-') === 0) return '动态背景';
    if (s.indexOf('chat-bg-') === 0) return '聊天背景';
    if (s.indexOf('decor-') === 0) return '桌面装修';
    if (s.indexOf('lock-wall-') === 0) return '锁屏壁纸';
    if (s.indexOf('wall-') === 0) return '小组件壁纸';
    if (s.indexOf('snow-') === 0) return '雪迹作品';
    if (s.indexOf('call-') === 0) return '通话录音';
    if (s.indexOf('watch-voice-') === 0) return '一起看语音';
    if (s.indexOf('sound-') === 0 || s.indexOf('keep-') === 0) return '控制中心音频';
    if (s.indexOf('img-') === 0) return '素材图片库';
    return '其它 / 旧版遗留';
  }

  /* 收集字符串里所有的 mref:<name> 引用名 */
  function collectMrefsFromText(text, set) {
    if (typeof text !== 'string' || text.indexOf('mref:') < 0) return;
    const re = /mref:([A-Za-z0-9._-]+)/g;
    let m;
    while ((m = re.exec(text))) set.add(m[1]);
  }
  function walkMrefs(node, set, depth) {
    if (node == null || (depth || 0) > 18) return;
    if (typeof node === 'string') { collectMrefsFromText(node, set); return; }
    if (typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) walkMrefs(node[i], set, (depth || 0) + 1);
      return;
    }
    const ks = Object.keys(node);
    for (let i = 0; i < ks.length; i++) walkMrefs(node[ks[i]], set, (depth || 0) + 1);
  }
  /* 把一条大图 dataURL 重编码为 WebP（必要时栅格化 SVG），失败返回空串 */
  function encodeSlimImage(src, maxSide, quality) {
    return new Promise(function (resolve) {
      if (!/^data:image\/(?:jpeg|jpg|png|svg\+xml|gif)[;,]/.test(src)) return resolve('');
      const isSvg = /^data:image\/svg\+xml/i.test(src);
      const isGif = /^data:image\/gif/i.test(src);
      let settled = false;
      const img = new Image();
      const timer = setTimeout(function () { done(''); }, 15000);
      function done(out) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { img.onload = img.onerror = null; img.src = ''; } catch (e) {}
        resolve(out || '');
      }
      img.onload = function () {
        try {
          const w = img.naturalWidth || img.width || 0;
          const h = img.naturalHeight || img.height || 0;
          if (!w || !h) return done('');
          let scale = Math.min(1, maxSide / Math.max(w, h));
          if (isSvg) scale = Math.min(2, maxSide / Math.max(w, h));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          const ctx = cv.getContext('2d');
          if (!ctx) return done('');
          ctx.drawImage(img, 0, 0, cw, ch);
          let out = '';
          try { out = cv.toDataURL('image/webp', quality); } catch (e) {}
          if (!out || out.indexOf('data:image/webp') !== 0) {
            if (isGif) {
              try { out = cv.toDataURL('image/png'); } catch (e) { out = ''; }
            } else if (isSvg || /^data:image\/jpe?g/i.test(src)) {
              try {
                const cv2 = document.createElement('canvas');
                cv2.width = cw; cv2.height = ch;
                const cx = cv2.getContext('2d');
                if (!cx) { cv.width = cv.height = 0; return done(''); }
                cx.fillStyle = '#fff';
                cx.fillRect(0, 0, cw, ch);
                cx.drawImage(img, 0, 0, cw, ch);
                out = cv2.toDataURL('image/jpeg', quality);
                cv2.width = cv2.height = 0;
              } catch (e) { out = ''; }
            } else out = '';
          }
          cv.width = cv.height = 0;
          done(out);
        } catch (e) { done(''); }
      };
      img.onerror = function () { done(''); };
      try { img.src = src; } catch (e) { done(''); }
    });
  }

  /* ---------- 整体导出 / 导入 ----------
     v2 JSON：一次带走全部 yanio.* 键与用到的图片 dataURL（兼容旧备份 / 旧导入）
     v3 ZIP：backup.json + media/<name> 二进制文件，导出不拼巨串、导入不整包读进内存。 */
  function walkRefs(node, out) {
    if (!node) return;
    if (typeof node === 'string') {
      if (S.media.isRef(node)) out[S.media.nameFrom(node)] = 1;
      return;
    }
    if (Array.isArray(node)) { node.forEach((v) => walkRefs(v, out)); return; }
    if (typeof node === 'object') Object.keys(node).forEach((k) => walkRefs(node[k], out));
  }

  async function collectBackupState() {
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    const ls = {};
    const refs = {};
    const takeRaw = function (k, raw) {
        /* 图片兜底键本身就是 dataURL，不用再解析引用；但不要把它们再塞进 backup.json
           （被引用的图已经通过 refs 以二进制 media/ 导出，重复一份会把备份撑大） */
        if (k.indexOf('yanio.media.') === 0) return;
        ls[k] = raw;
        try { walkRefs(JSON.parse(raw), refs); } catch (e) {}
    };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('yanio.') !== 0) continue;
        let raw = localStorage.getItem(k);
        if (raw == null) continue;
        /* 素材库大数据存在 IDB，localStorage 只有标记：导出时还原成完整 JSON，
           这样旧备份导入与新备份导出仍是同一份数据结构。 */
        if (k.indexOf('yanio.materials.v1.') === 0) {
          let marker = false;
          try { marker = isMatMarker(JSON.parse(raw)); } catch (e) {}
          if (marker) {
            const id = k.slice('yanio.materials.v1.'.length) || 'ta';
            if (!matMem.has(id)) continue;
            raw = JSON.stringify(matMem.get(id));
          }
        }
        takeRaw(k, raw);
      }
      /* 标记键可能因 localStorage 满了没写进去：IDB 里有内存副本的也带上 */
      for (const [id, data] of matMem) {
        const k = K.materials(id);
        if (k in ls) continue;
        try { takeRaw(k, JSON.stringify(data)); } catch (e) {}
      }
      /* 聊天记录改存 IndexedDB 兜底、localStorage 里可能没有原键时，也补进备份 */
      if (!(CHAT_LS_KEY in ls)) {
        try {
          const raw = localStorage.getItem(CHAT_LS_KEY);
          if (raw != null) takeRaw(CHAT_LS_KEY, raw);
        } catch (e) {}
      }
    } catch (e) {}
    return { ls: ls, refs: refs };
  }

  /* ---------- 阅读书库 / 装修字体 备份辅助 ---------- */
  function packExtraValue(v) {
    if (typeof ArrayBuffer !== 'undefined') {
      if (v instanceof ArrayBuffer) {
        return { __yanioBuf: bytesToB64(new Uint8Array(v)), __yanioBufType: 'ab' };
      }
      if (ArrayBuffer.isView(v)) {
        return { __yanioBuf: bytesToB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)), __yanioBufType: 'u8' };
      }
    }
    if (Array.isArray(v)) return v.map(packExtraValue);
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).forEach(function (k) { o[k] = packExtraValue(v[k]); });
      return o;
    }
    return v;
  }
  function unpackExtraValue(v) {
    if (Array.isArray(v)) return v.map(unpackExtraValue);
    if (v && typeof v === 'object') {
      if (typeof v.__yanioBuf === 'string') {
        const bytes = b64ToBytes(v.__yanioBuf);
        if (v.__yanioBufType === 'u8') return bytes;
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      }
      const o = {};
      Object.keys(v).forEach(function (k) { o[k] = unpackExtraValue(v[k]); });
      return o;
    }
    return v;
  }
  function openExtraDb(name, version, stores) {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      let req;
      try { req = indexedDB.open(name, version); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          (stores || []).forEach(function (st) {
            if (!db.objectStoreNames.contains(st)) db.createObjectStore(st);
          });
        } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }
  function dumpExtraStore(name, version, stores) {
    return openExtraDb(name, version, stores).then(function (db) {
      if (!db) return {};
      return new Promise(function (resolve) {
        const out = {};
        const names = (stores || []).filter(function (st) { return db.objectStoreNames.contains(st); });
        let left = names.length;
        if (!left) { try { db.close(); } catch (e) {} resolve(out); return; }
        names.forEach(function (st) {
          const map = {};
          out[st] = map;
          try {
            const rq = db.transaction(st, 'readonly').objectStore(st).openCursor();
            rq.onsuccess = function () {
              const cur = rq.result;
              if (cur) { map[String(cur.key)] = cur.value; cur.continue(); return; }
              if (--left <= 0) { try { db.close(); } catch (e) {} resolve(out); }
            };
            rq.onerror = function () {
              if (--left <= 0) { try { db.close(); } catch (e) {} resolve(out); }
            };
          } catch (e) {
            if (--left <= 0) { try { db.close(); } catch (e2) {} resolve(out); }
          }
        });
      });
    }).catch(function () { return {}; });
  }
  async function collectExtraBackup() {
    const r = await dumpExtraStore('yanio-reading', 2, ['books', 'fonts']);
    const d = await dumpExtraStore('yanio-decor', 1, ['fonts']);
    const mu = await dumpExtraStore('yanio-music', 1, ['audio', 'covers']);
    const mAudio = {};
    Object.keys(mu.audio || {}).forEach(function (id) { if (mu.audio[id]) mAudio[id] = mu.audio[id]; });
    const mCovers = {};
    Object.keys(mu.covers || {}).forEach(function (id) { if (typeof mu.covers[id] === 'string' && mu.covers[id]) mCovers[id] = mu.covers[id]; });
    const books = {};
    Object.keys(r.books || {}).forEach(function (id) { books[id] = packExtraValue(r.books[id]); });
    const rf = {};
    Object.keys(r.fonts || {}).forEach(function (id) {
      const v = r.fonts[id];
      if (v instanceof ArrayBuffer) rf[id] = bytesToB64(new Uint8Array(v));
      else if (ArrayBuffer.isView(v)) rf[id] = bytesToB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    });
    const df = {};
    Object.keys(d.fonts || {}).forEach(function (id) {
      const v = d.fonts[id];
      if (v instanceof ArrayBuffer) df[id] = bytesToB64(new Uint8Array(v));
      else if (ArrayBuffer.isView(v)) df[id] = bytesToB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    });
    return { reading: { books: books, fonts: rf }, decor: { fonts: df }, music: { audio: mAudio, covers: mCovers } };
  }
  function writeExtraStore(name, version, stores, map) {
    return openExtraDb(name, version, stores).then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const names = (stores || []).filter(function (st) { return db.objectStoreNames.contains(st); });
          if (!names.length) { try { db.close(); } catch (e) {} resolve(true); return; }
          const tx = db.transaction(names, 'readwrite');
          names.forEach(function (st) {
            const os = tx.objectStore(st);
            os.clear();
            const src = (map && map[st]) || {};
            Object.keys(src).forEach(function (id) { os.put(src[id], id); });
          });
          tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { db.close(); } catch (e) {} resolve(false); };
          tx.onabort = function () { try { db.close(); } catch (e) {} resolve(false); };
        } catch (e) { try { db.close(); } catch (e2) {} resolve(false); }
      });
    }).catch(function () { return false; });
  }
  async function restoreExtraBackup(extra) {
    if (!extra || typeof extra !== 'object') return true;
    const r = extra.reading && typeof extra.reading === 'object' ? extra.reading : {};
    const books = {};
    Object.keys(r.books || {}).forEach(function (id) { books[id] = unpackExtraValue(r.books[id]); });
    const rf = {};
    Object.keys(r.fonts || {}).forEach(function (id) {
      if (typeof r.fonts[id] !== 'string') return;
      const b = b64ToBytes(r.fonts[id]);
      rf[id] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    });
    const d = extra.decor && typeof extra.decor === 'object' ? extra.decor : {};
    const df = {};
    Object.keys(d.fonts || {}).forEach(function (id) {
      if (typeof d.fonts[id] !== 'string') return;
      const b = b64ToBytes(d.fonts[id]);
      df[id] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    });
    const mus = extra.music && typeof extra.music === 'object' ? extra.music : {};
    const mAudio = {};
    const mCovers = {};
    let mimeMap = {};
    try {
      const rawM = JSON.parse(localStorage.getItem('yanio.music.v1') || 'null');
      if (rawM && Array.isArray(rawM.tracks)) rawM.tracks.forEach(function (t) { if (t && t.id) mimeMap[String(t.id)] = String(t.mime || ''); });
    } catch (er) {}
    Object.keys(mus.audio || {}).forEach(function (id) {
      const v = mus.audio[id];
      const mime = mimeMap[id] || 'audio/mpeg';
      try {
        if (typeof Blob !== 'undefined' && v instanceof Blob) {
          mAudio[id] = v.type ? v : v.slice(0, v.size, mime);
        } else if (typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer) {
          mAudio[id] = new Blob([v], { type: mime });
        } else if (ArrayBuffer.isView(v)) {
          mAudio[id] = new Blob([v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)], { type: mime });
        } else if (v && typeof v === 'object' && typeof v.__b64 === 'string') {
          const bytes = b64ToBytes(v.__b64);
          mAudio[id] = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)], { type: v.type || mime });
        }
      } catch (er) {}
    });
    Object.keys(mus.covers || {}).forEach(function (id) {
      if (typeof mus.covers[id] === 'string' && mus.covers[id]) mCovers[id] = mus.covers[id];
    });
    const any = Object.keys(books).length || Object.keys(rf).length || Object.keys(df).length || Object.keys(mAudio).length || Object.keys(mCovers).length;
    if (!window.indexedDB) return !any;
    const ok1 = await writeExtraStore('yanio-reading', 2, ['books', 'fonts'], { books: books, fonts: rf });
    const ok2 = await writeExtraStore('yanio-decor', 1, ['fonts'], { fonts: df });
    const ok3 = await writeExtraStore('yanio-music', 1, ['audio', 'covers'], { audio: mAudio, covers: mCovers });
    return ok1 && ok2 && ok3;
  }

  S.exportAll = async function () {
    const state = await collectBackupState();
    const media = {};
    for (const name of Object.keys(state.refs)) {
      const raw = await S.media.getRaw(name);
      if (raw) media[name] = raw;
    }
    const extra = await collectExtraBackup();
    if (extra && extra.music && extra.music.audio) {
      const ids = Object.keys(extra.music.audio);
      for (let i = 0; i < ids.length; i++) {
        const v = extra.music.audio[ids[i]];
        if (v && typeof Blob !== 'undefined' && v instanceof Blob) {
          const du = await blobToDataUrl(v);
          const comma = du.indexOf(',');
          extra.music.audio[ids[i]] = comma >= 0 ? { __b64: du.slice(comma + 1), type: v.type || '' } : null;
          if (i % 4 === 3) await new Promise(function (r) { setTimeout(r, 0); });
        }
      }
    }
    const payload = {
      app: 'yanio',
      version: 2,
      exportedAt: Date.now(),
      ls: state.ls,
      extras: extra
    };
    if (Object.keys(media).length) payload.media = media;
    return payload;
  };

  /* ---------- v3 ZIP（仅 STORE，不依赖第三方库） ---------- */
  let __crcTable = null;
  function crcTable() {
    if (__crcTable) return __crcTable;
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    __crcTable = table;
    return table;
  }
  function crc32Step(crc, bytes) {
    const t = crcTable();
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ t[(crc ^ bytes[i]) & 0xFF];
    return crc;
  }
  /* Blob.arrayBuffer 在旧 iOS Safari / 老安卓 WebView 没有，统一用 FileReader 兜底 */
  function blobArrayBuffer(blob) {
    if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      try {
        const r = new FileReader();
        r.onload = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error || new Error('read failed')); };
        r.readAsArrayBuffer(blob);
      } catch (e) { reject(e); }
    });
  }
  async function crc32Blob(blob) {
    const table = crcTable();
    let crc = 0xFFFFFFFF;
    const chunk = 1 << 20;
    for (let off = 0; off < blob.size; off += chunk) {
      const buf = new Uint8Array(await blobArrayBuffer(blob.slice(off, Math.min(blob.size, off + chunk))));
      for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xFF];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function dosDateTime(d) {
    const y = Math.max(1980, d.getFullYear());
    return {
      time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31),
      date: (((y - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31)
    };
  }
  function canDeflateZip() {
    return typeof CompressionStream === 'function' && typeof Response === 'function' && typeof Blob === 'function';
  }
  async function deflateRawBytes(u8) {
    try {
      const cs = new CompressionStream('deflate-raw');
      const stream = new Blob([u8]).stream().pipeThrough(cs);
      const buf = await new Response(stream).arrayBuffer();
      return new Uint8Array(buf);
    } catch (e) { return null; }
  }
  async function inflateRawBlob(blob) {
    if (typeof DecompressionStream !== 'function' || typeof Response !== 'function') {
      throw new Error('这个备份包用了压缩格式，当前浏览器暂不支持解压，请换新版浏览器再导入');
    }
    try {
      const stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) {
      throw new Error('备份文件解压失败，压缩包可能损坏');
    }
  }
  function canStreamDeflate() {
    return canDeflateZip() && typeof ReadableStream === 'function';
  }
  /* 流式生成 backup.json：逐个键吐 UTF-8 分片，边生成边算 CRC / 原始大小并直接进压缩流，
     不再先 JSON.stringify 出一整份几十 MB 的字符串。 */
  function makeBackupJsonStream(meta, ls) {
    const enc = new TextEncoder();
    const keys = Object.keys(ls || {});
    let crc = 0xFFFFFFFF;
    let size = 0;
    const head = '{"app":"yanio","version":3,"exportedAt":' + JSON.stringify(meta.exportedAt) + ',"ls":{';
    const tail = '},"mediaTypes":' + JSON.stringify(meta.mediaTypes || {}) + ',"extras":true}';
    function* gen() {
      yield enc.encode(head);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        yield enc.encode((i ? ',' : '') + JSON.stringify(k) + ':');
        yield enc.encode('"');
        const val = ls[k] == null ? '' : String(ls[k]);
        const n = val.length;
        let p = 0;
        while (p < n) {
          let end = Math.min(n, p + 32768);
          if (end < n) {
            const code = val.charCodeAt(end - 1);
            /* 不要把 UTF-16 代理对从中间切开，否则 TextEncoder 会编成替换字符 */
            if (code >= 0xD800 && code <= 0xDBFF) end++;
          }
          const part = JSON.stringify(val.slice(p, end));
          yield enc.encode(part.slice(1, -1));
          p = end;
        }
        yield enc.encode('"');
      }
      yield enc.encode(tail);
    }
    const it = gen();
    const stream = new ReadableStream({
      pull(controller) {
        try {
          const next = it.next();
          if (next.done) { controller.close(); return; }
          const bytes = next.value;
          crc = crc32Step(crc, bytes);
          size += bytes.length;
          controller.enqueue(bytes);
        } catch (e) {
          controller.error(e);
        }
      }
    });
    return {
      stream: stream,
      stats: function () { return { crc: (crc ^ 0xFFFFFFFF) >>> 0, size: size }; }
    };
  }
  async function prepareStreamedJsonZipEntry(meta, ls) {
    const made = makeBackupJsonStream(meta, ls);
    const comp = made.stream.pipeThrough(new CompressionStream('deflate-raw'));
    const blob = await new Response(comp).blob();
    const st = made.stats();
    return { method: 8, blob: blob, crc: st.crc, size: st.size, storedSize: blob.size };
  }
  async function buildZipBlob(entries, onProgress) {
    if (entries.length > 65535) throw new Error('备份文件数量太多，暂不支持超过 65535 个文件');
    const enc = new TextEncoder();
    const dt = dosDateTime(new Date());
    const parts = [];
    const central = [];
    let offset = 0;
    let fileCount = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const nameBytes = enc.encode(String(e.name));
      let data = e.data;
      let size = 0, crc = 0;
      let method = 0;
      let storedData = null;
      let storedSize = 0;
      if (e.prepared) {
        /* 已经流式压好的条目（backup.json）：直接拿结果写头 */
        method = Number(e.prepared.method) || 0;
        storedData = e.prepared.blob;
        storedSize = e.prepared.storedSize != null ? Number(e.prepared.storedSize) : storedData.size;
        size = Number(e.prepared.size) || 0;
        crc = Number(e.prepared.crc) >>> 0;
      } else {
        if (typeof data === 'string') {
          data = enc.encode(data);
          size = data.length;
          crc = (crc32Step(0xFFFFFFFF, data) ^ 0xFFFFFFFF) >>> 0;
        } else if (data instanceof Uint8Array) {
          size = data.length;
          crc = (crc32Step(0xFFFFFFFF, data) ^ 0xFFFFFFFF) >>> 0;
        } else if (data && typeof data.size === 'number') {
          size = data.size;
          crc = await crc32Blob(data);
        } else {
          continue;
        }
        storedData = data;
        storedSize = size;
        /* 文本类条目（书库 / 封面 JSON）用 DEFLATE 压缩；媒体和字体保持原样 */
        if (e.compress && canDeflateZip() && size > 128 && (data instanceof Uint8Array)) {
          const comp = await deflateRawBytes(data);
          if (comp && comp.length < size) {
            method = 8;
            storedData = comp;
            storedSize = comp.length;
          }
        }
      }
      if (storedSize > 0xFFFFFFFF || offset > 0xFFFFFFFF) throw new Error('备份超过 4GB，暂不支持 ZIP64');
      fileCount++;
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, dt.time, true);
      lv.setUint16(12, dt.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, storedSize, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      parts.push(lh, storedData);
      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, dt.time, true);
      cv.setUint16(14, dt.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, storedSize, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += 30 + nameBytes.length + storedSize;
      if (onProgress) { try { onProgress(i + 1, entries.length, e.name); } catch (er) {} }
    }
    let cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, fileCount, true);
    ev.setUint16(10, fileCount, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob(parts.concat(central, [eocd]), { type: 'application/zip' });
  }

  async function collectMediaBlobs(refSet) {
    const out = new Map();
    /* 等正在落盘的 hold() 写入完成，备份里才拿得到刚换上的头像 / 背景图 */
    const waits = [];
    refSet.forEach(function (name) {
      const p = pendingMediaWrites.get(name);
      if (p) waits.push(p);
    });
    if (waits.length) { try { await Promise.all(waits); } catch (e) {} }
    const db = await openDB();
    if (db) {
      try {
        await new Promise(function (resolve) {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).openCursor();
          req.onsuccess = function () {
            const cur = req.result;
            if (!cur) return resolve();
            const name = String(cur.key);
            if (refSet.has(name)) {
              let v = cur.value;
              if (typeof v === 'string') {
                if (v.indexOf('data:') === 0) v = dataUrlToBlob(v) || new Blob([v], { type: 'text/plain' });
                else v = new Blob([v], { type: 'text/plain' });
              }
              if (v && typeof v.size === 'number') out.set(name, { blob: v, type: String(v.type || '') });
            }
            try { cur.continue(); } catch (e) { resolve(); }
          };
          req.onerror = function () { resolve(); };
          tx.oncomplete = resolve;
          tx.onerror = resolve;
          tx.onabort = resolve;
        });
      } catch (e) {}
    }
    refSet.forEach(function (name) {
      if (out.has(name)) return;
      try {
        const raw = localStorage.getItem('yanio.media.' + name);
        if (!raw) return;
        const blob = dataUrlToBlob(raw) || new Blob([raw], { type: 'text/plain' });
        out.set(name, { blob: blob, type: String(blob.type || '') });
      } catch (e) {}
    });
    return out;
  }

  /* 新版备份：ZIP（backup.json + media/<name> 二进制）。不拼整份 JSON 字符串，
     媒体以 Blob 直接进压缩包，导出更省内存、文件也少掉 base64 的 1/3。 */
  S.exportBackupZip = async function (opts) {
    opts = opts || {};
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const state = await collectBackupState();
    const refSet = new Set(Object.keys(state.refs));
    const blobs = await collectMediaBlobs(refSet);
    const mediaTypes = {};
    const entries = [];
    const extra = await collectExtraBackup();
    const doc = {
      app: 'yanio',
      version: 3,
      exportedAt: Date.now(),
      ls: state.ls,
      mediaTypes: mediaTypes,
      extras: true
    };
    const mediaNames = Array.from(blobs.keys());
    mediaNames.forEach(function (name) {
      const item = blobs.get(name);
      if (item && item.type) mediaTypes[name] = item.type;
    });
    if (canStreamDeflate()) {
      try {
        const prepared = await prepareStreamedJsonZipEntry({
          exportedAt: doc.exportedAt,
          mediaTypes: mediaTypes
        }, state.ls);
        entries.push({ name: 'backup.json', prepared: prepared });
      } catch (e) {
        entries.push({ name: 'backup.json', compress: true, data: new TextEncoder().encode(JSON.stringify(doc)) });
      }
    } else {
      entries.push({ name: 'backup.json', compress: true, data: new TextEncoder().encode(JSON.stringify(doc)) });
    }
    mediaNames.forEach(function (name) {
      const item = blobs.get(name);
      entries.push({ name: 'media/' + encodeURIComponent(name), data: item.blob });
    });
    Object.keys(extra.reading.books || {}).forEach(function (id) {
      entries.push({
        name: 'reading/books/' + encodeURIComponent(id) + '.json',
        compress: true,
        data: new TextEncoder().encode(JSON.stringify(extra.reading.books[id]))
      });
    });
    Object.keys(extra.reading.fonts || {}).forEach(function (id) {
      entries.push({
        name: 'reading/fonts/' + encodeURIComponent(id) + '.bin',
        data: b64ToBytes(extra.reading.fonts[id])
      });
    });
    Object.keys(extra.decor.fonts || {}).forEach(function (id) {
      entries.push({
        name: 'decor/fonts/' + encodeURIComponent(id) + '.bin',
        data: b64ToBytes(extra.decor.fonts[id])
      });
    });
    Object.keys((extra.music && extra.music.audio) || {}).forEach(function (id) {
      const b = extra.music.audio[id];
      if (b && typeof Blob !== 'undefined' && b instanceof Blob) {
        entries.push({ name: 'music/audio/' + encodeURIComponent(id) + '.bin', data: b });
      }
    });
    Object.keys((extra.music && extra.music.covers) || {}).forEach(function (id) {
      entries.push({
        name: 'music/covers/' + encodeURIComponent(id) + '.json',
        compress: true,
        data: new TextEncoder().encode(JSON.stringify(String(extra.music.covers[id])))
      });
    });
    return buildZipBlob(entries, onProgress);
  };

  async function readBlobSlice(file, start, end) {
    return blobArrayBuffer(file.slice(start, end));
  }
  async function readZipEntryBlob(file, e) {
    if (e.method !== 0 && e.method !== 8) throw new Error('这个备份包用了不支持的压缩方式');
    const lhBuf = await readBlobSlice(file, e.localOff, e.localOff + 30);
    if (lhBuf.byteLength < 30) throw new Error('备份压缩包损坏');
    const lh = new DataView(lhBuf);
    if (lh.getUint32(0, true) !== 0x04034b50) throw new Error('备份压缩包损坏');
    const nameLen = lh.getUint16(26, true);
    const extraLen = lh.getUint16(28, true);
    const start = e.localOff + 30 + nameLen + extraLen;
    const blob = file.slice(start, start + e.compSize);
    if (blob.size !== e.compSize) throw new Error('备份压缩包不完整');
    if (e.method === 0) {
      const got = await crc32Blob(blob);
      if (got !== e.crc) throw new Error('备份文件校验失败，压缩包可能损坏');
      return blob;
    }
    const bytes = await inflateRawBlob(blob);
    if (bytes.length !== e.uncompSize) throw new Error('备份文件解压后大小不对，压缩包可能损坏');
    const got8 = (crc32Step(0xFFFFFFFF, bytes) ^ 0xFFFFFFFF) >>> 0;
    if (got8 !== e.crc) throw new Error('备份文件校验失败，压缩包可能损坏');
    return new Blob([bytes]);
  }
  S.readBackupZip = async function (file, opts) {
    opts = opts || {};
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    if (!file || typeof file.slice !== 'function' || typeof file.size !== 'number') {
      throw new Error('备份文件读不出来');
    }
    const size = file.size;
    if (size < 22) throw new Error('备份压缩包损坏');
    const tailLen = Math.min(size, 66000);
    const tail = new Uint8Array(await readBlobSlice(file, size - tailLen, size));
    const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('备份压缩包损坏');
    const total = tv.getUint16(eocd + 10, true);
    const cdSize = tv.getUint32(eocd + 12, true);
    const cdOff = tv.getUint32(eocd + 16, true);
    if (total === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) throw new Error('备份包超过 ZIP64 限制，暂不支持');
    if (cdOff + cdSize > size) throw new Error('备份压缩包损坏');
    const cdBuf = await readBlobSlice(file, cdOff, cdOff + cdSize);
    const cd = new Uint8Array(cdBuf);
    const cv = new DataView(cdBuf);
    const decoder = new TextDecoder('utf-8');
    const entries = [];
    let p = 0;
    while (p + 46 <= cd.length && entries.length < total + 1) {
      if ((cd[p] | (cd[p + 1] << 8) | (cd[p + 2] << 16) | (cd[p + 3] << 24)) !== 0x02014b50) break;
      const method = cv.getUint16(p + 10, true);
      const crc = cv.getUint32(p + 16, true);
      const compSize = cv.getUint32(p + 20, true);
      const uncompSize = cv.getUint32(p + 24, true);
      const nameLen = cv.getUint16(p + 28, true);
      const extraLen = cv.getUint16(p + 30, true);
      const commentLen = cv.getUint16(p + 32, true);
      const localOff = cv.getUint32(p + 42, true);
      const name = decoder.decode(cd.subarray(p + 46, p + 46 + nameLen));
      entries.push({ name: name, method: method, crc: crc, compSize: compSize, uncompSize: uncompSize, localOff: localOff });
      p += 46 + nameLen + extraLen + commentLen;
      if (entries.length >= total) break;
    }
    const backupEntry = entries.filter(function (e) { return e.name === 'backup.json'; })[0];
    if (!backupEntry) throw new Error('不是 yanio 的备份压缩包');
    const backupBlob = await readZipEntryBlob(file, backupEntry);
    const backupText = decoder.decode(await blobArrayBuffer(backupBlob));
    let data = null;
    try { data = JSON.parse(backupText); } catch (e) { throw new Error('备份内容读不出来'); }
    if (!data || data.app !== 'yanio') throw new Error('不是 yanio 的备份文件');
    const mediaBlobs = {};
    const mediaTypes = data.mediaTypes && typeof data.mediaTypes === 'object' ? data.mediaTypes : {};
    const mediaEntries = entries.filter(function (e) { return e.name.indexOf('media/') === 0; });
    const deferMedia = !!opts.deferMedia;
    const mediaList = [];
    if (deferMedia) {
      /* 图片先只收集条目派生信息，等用户确认导入后再逐条解包写入，避免整包图片同时占内存 */
      for (let i = 0; i < mediaEntries.length; i++) {
        const e = mediaEntries[i];
        let name = '';
        try { name = decodeURIComponent(e.name.slice(6)); } catch (er) { name = ''; }
        if (!name) continue;
        mediaList.push({ name: name, entry: e, mime: String(mediaTypes[name] || '') });
      }
    } else {
      for (let i = 0; i < mediaEntries.length; i++) {
        const e = mediaEntries[i];
        let name = '';
        try { name = decodeURIComponent(e.name.slice(6)); } catch (er) { name = ''; }
        if (!name) continue;
        const blob = await readZipEntryBlob(file, e);
        const mime = String(mediaTypes[name] || '');
        mediaBlobs[name] = mime ? blob.slice(0, blob.size, mime) : blob;
        if (onProgress) { try { onProgress(i + 1, mediaEntries.length, name); } catch (er) {} }
        if (i % 8 === 7) await new Promise(function (r) { setTimeout(r, 0); });
      }
    }
    let extras = null;
    if (data.extras === true) {
      extras = { reading: { books: {}, fonts: {} }, decor: { fonts: {} }, music: { audio: {}, covers: {} } };
      const extraEntries = entries.filter(function (e) {
        return e.name.indexOf('reading/books/') === 0 || e.name.indexOf('reading/fonts/') === 0 || e.name.indexOf('decor/fonts/') === 0 ||
          e.name.indexOf('music/audio/') === 0 || e.name.indexOf('music/covers/') === 0;
      });
      for (let i = 0; i < extraEntries.length; i++) {
        const e = extraEntries[i];
        if (e.name.indexOf('music/audio/') === 0 && /\.bin$/.test(e.name)) {
          let id = '';
          try { id = decodeURIComponent(e.name.slice('music/audio/'.length, -4)); } catch (er) { id = ''; }
          if (id) {
            try { extras.music.audio[id] = await readZipEntryBlob(file, e); } catch (er) {}
          }
          if (i % 2 === 1) await new Promise(function (r) { setTimeout(r, 0); });
          continue;
        }
        const buf = await blobArrayBuffer(await readZipEntryBlob(file, e));
        if (e.name.indexOf('reading/books/') === 0 && /\.json$/.test(e.name)) {
          let id = '';
          try { id = decodeURIComponent(e.name.slice('reading/books/'.length, -5)); } catch (er) { id = ''; }
          if (!id) continue;
          try { extras.reading.books[id] = JSON.parse(new TextDecoder('utf-8').decode(buf)); } catch (er) {}
        } else if (e.name.indexOf('reading/fonts/') === 0 && /\.bin$/.test(e.name)) {
          let id = '';
          try { id = decodeURIComponent(e.name.slice('reading/fonts/'.length, -4)); } catch (er) { id = ''; }
          if (!id) continue;
          extras.reading.fonts[id] = bytesToB64(new Uint8Array(buf));
        } else if (e.name.indexOf('decor/fonts/') === 0 && /\.bin$/.test(e.name)) {
          let id = '';
          try { id = decodeURIComponent(e.name.slice('decor/fonts/'.length, -4)); } catch (er) { id = ''; }
          if (!id) continue;
          extras.decor.fonts[id] = bytesToB64(new Uint8Array(buf));
        } else if (e.name.indexOf('music/covers/') === 0 && /\.json$/.test(e.name)) {
          let id = '';
          try { id = decodeURIComponent(e.name.slice('music/covers/'.length, -5)); } catch (er) { id = ''; }
          if (!id) continue;
          try {
            const v = JSON.parse(new TextDecoder('utf-8').decode(buf));
            if (typeof v === 'string' && v) extras.music.covers[id] = v;
          } catch (er) {}
        }
        if (i % 8 === 7) await new Promise(function (r) { setTimeout(r, 0); });
      }
    }
    const outPayload = {
      app: 'yanio', version: 3, exportedAt: Number(data.exportedAt) || Date.now(),
      ls: data.ls && typeof data.ls === 'object' ? data.ls : {},
      mediaBlobs: mediaBlobs,
      extras: extras
    };
    if (deferMedia && mediaList.length) {
      outPayload.mediaList = mediaList;
      outPayload._zipFile = file;
    }
    return outPayload;
  };

  /* MiniMax 语音持久缓存（IndexedDB yanio-voice）：清空全部数据 / 导入覆盖时一起抹掉 */
  async function clearVoiceCacheDb() {
    try {
      await new Promise((resolve) => {
        try {
          const rq = indexedDB.open('yanio-voice', 1);
          rq.onupgradeneeded = () => {
            try {
              const d = rq.result;
              if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache');
            } catch (e) {}
          };
          rq.onsuccess = () => {
            try {
              const db = rq.result;
              if (!db.objectStoreNames.contains('cache')) { db.close(); resolve(); return; }
              const tx = db.transaction('cache', 'readwrite');
              tx.objectStore('cache').clear();
              tx.oncomplete = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onerror = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onabort = () => { try { db.close(); } catch (e) {} resolve(); };
            } catch (e) { resolve(); }
          };
          rq.onerror = () => resolve();
          rq.onblocked = () => resolve();
        } catch (e) { resolve(); }
      });
    } catch (e) {}
  }

  /* 阅读书库（IndexedDB yanio-reading）：书内容 + 上传字体，清空全部数据时一起抹掉 */
  async function clearReadingDb() {
    try {
      await new Promise((resolve) => {
        try {
          const rq = indexedDB.open('yanio-reading', 2);
          rq.onupgradeneeded = () => {
            try {
              const d = rq.result;
              if (!d.objectStoreNames.contains('books')) d.createObjectStore('books');
              if (!d.objectStoreNames.contains('fonts')) d.createObjectStore('fonts');
            } catch (e) {}
          };
          rq.onsuccess = () => {
            try {
              const db = rq.result;
              const stores = ['books', 'fonts'].filter((n) => db.objectStoreNames.contains(n));
              if (!stores.length) { db.close(); resolve(); return; }
              const tx = db.transaction(stores, 'readwrite');
              stores.forEach((n) => tx.objectStore(n).clear());
              tx.oncomplete = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onerror = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onabort = () => { try { db.close(); } catch (e) {} resolve(); };
            } catch (e) { resolve(); }
          };
          rq.onerror = () => resolve();
          rq.onblocked = () => resolve();
        } catch (e) { resolve(); }
      });
    } catch (e) {}
  }

  /* 装修全局字体（IndexedDB yanio-decor / fonts）：清空全部数据时一起抹掉 */
  async function clearDecorDb() {
    try {
      await new Promise((resolve) => {
        try {
          const rq = indexedDB.open('yanio-decor', 1);
          rq.onupgradeneeded = () => {
            try {
              const d = rq.result;
              if (!d.objectStoreNames.contains('fonts')) d.createObjectStore('fonts');
            } catch (e) {}
          };
          rq.onsuccess = () => {
            try {
              const db = rq.result;
              if (!db.objectStoreNames.contains('fonts')) { db.close(); resolve(); return; }
              const tx = db.transaction('fonts', 'readwrite');
              tx.objectStore('fonts').clear();
              tx.oncomplete = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onerror = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onabort = () => { try { db.close(); } catch (e) {} resolve(); };
            } catch (e) { resolve(); }
          };
          rq.onerror = () => resolve();
          rq.onblocked = () => resolve();
        } catch (e) { resolve(); }
      });
    } catch (e) {}
  }

  /* 音乐音频与封面（IndexedDB yanio-music）：清空全部数据时一起抹掉 */
  async function clearMusicDb() {
    try {
      await new Promise((resolve) => {
        try {
          const rq = indexedDB.open('yanio-music', 1);
          rq.onupgradeneeded = () => {
            try {
              const d = rq.result;
              if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio');
              if (!d.objectStoreNames.contains('covers')) d.createObjectStore('covers');
            } catch (e) {}
          };
          rq.onsuccess = () => {
            try {
              const db = rq.result;
              const stores = ['audio', 'covers'].filter((n) => db.objectStoreNames.contains(n));
              if (!stores.length) { db.close(); resolve(); return; }
              const tx = db.transaction(stores, 'readwrite');
              stores.forEach((n) => tx.objectStore(n).clear());
              tx.oncomplete = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onerror = () => { try { db.close(); } catch (e) {} resolve(); };
              tx.onabort = () => { try { db.close(); } catch (e) {} resolve(); };
            } catch (e) { resolve(); }
          };
          rq.onerror = () => resolve();
          rq.onblocked = () => resolve();
        } catch (e) { resolve(); }
      });
    } catch (e) {}
  }

  S.importAll = async function (payload, opts) {
    opts = opts || {};
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    if (!payload || payload.app !== 'yanio') throw new Error('不是 yanio 的备份文件');
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    const mediaNames = [];
    const mediaItems = [];
    if (payload.media && typeof payload.media === 'object') {
      Object.keys(payload.media).forEach(function (name) {
        mediaNames.push(name);
        mediaItems.push({ name: name, dataUrl: payload.media[name] });
      });
    }
    if (payload.mediaBlobs && typeof payload.mediaBlobs === 'object') {
      Object.keys(payload.mediaBlobs).forEach(function (name) {
        mediaNames.push(name);
        mediaItems.push({ name: name, blob: payload.mediaBlobs[name] });
      });
    }
    const streamList = Array.isArray(payload.mediaList) ? payload.mediaList : [];
    streamList.forEach(function (it) { if (it && it.name) mediaNames.push(it.name); });
    const totalMedia = mediaItems.length + streamList.length;
    let mediaDone = 0;
    const reportMedia = function () {
      if (onProgress) { try { onProgress('media', mediaDone, totalMedia); } catch (e) {} }
    };
    if (mediaItems.length) {
      /* 批量还原：分块写入媒体库（大备份在手机上不会一次撑爆事务） */
      await S.media.putMany(mediaItems, {
        keepName: true, force: true,
        onProgress: function (done) { mediaDone = done; reportMedia(); }
      });
      mediaDone = mediaItems.length;
      reportMedia();
    }
    if (streamList.length) {
      /* 流式导入图片：确认后才逐条从压缩包解包，每 4 张一批写入后释放，不把整包图片同时装进内存 */
      if (!payload._zipFile) throw new Error('备份文件读不出来');
      let batch = [];
      for (let i = 0; i < streamList.length; i++) {
        const it = streamList[i];
        const blob = await readZipEntryBlob(payload._zipFile, it.entry);
        const typed = it.mime ? blob.slice(0, blob.size, it.mime) : blob;
        batch.push({ name: it.name, blob: typed });
        if (batch.length >= 4 || i === streamList.length - 1) {
          await S.media.putMany(batch, { keepName: true, force: true });
          mediaDone += batch.length;
          batch = [];
          reportMedia();
          await new Promise(function (r) { setTimeout(r, 0); });
        }
      }
    }
    /* v2：整份覆盖，备份里没有的本机 yanio.* 键也一起收掉 */
    if (payload.ls && typeof payload.ls === 'object') {
      const YS = window.YanioStorage;
      const useBulk = !!(YS && typeof YS.bulkBegin === 'function' && typeof YS.bulkEnd === 'function');
      if (useBulk) YS.bulkBegin();
      try {
        const keep = {};
        Object.keys(payload.ls).forEach((k) => {
          const v = payload.ls[k];
          if (typeof k === 'string' && k.indexOf('yanio.') === 0 && typeof v === 'string') keep[k] = v;
        });
        /* 素材库单独走 saveMaterialsAsync：大数据落 IDB，不再撞 localStorage 配额 */
        const matIds = new Set();
        for (const k of Object.keys(keep)) {
          if (k.indexOf('yanio.materials.v1.') !== 0) continue;
          let parsed = null;
          try { parsed = JSON.parse(keep[k]); } catch (e) {}
          if (parsed && typeof parsed === 'object' && !isMatMarker(parsed)) {
            const id = k.slice('yanio.materials.v1.'.length) || 'ta';
            const ok = await S.saveMaterialsAsync(id, parsed);
            if (!ok) throw new Error('导入没有完成，请稍后再试');
            matIds.add(id);
            delete keep[k];
          }
        }
        Object.keys(keep).forEach((k) => {
          try { localStorage.setItem(k, keep[k]); }
          catch (e) { throw new Error('导入没有完成，请稍后再试'); }
        });
        const dead = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || k.indexOf('yanio.') !== 0) continue;
            if (k.indexOf('yanio.materials.v1.') === 0) {
              const id = k.slice('yanio.materials.v1.'.length) || 'ta';
              if (matIds.has(id)) continue;
              dead.push(k);
              continue;
            }
            if (!(k in keep)) dead.push(k);
          }
        } catch (e) {}
        if (!(CHAT_LS_KEY in keep)) {
          try { localStorage.removeItem(CHAT_LS_KEY); } catch (e) {}
        }
        dead.forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
        /* 素材库 IDB 里备份没有的也删掉，避免旧数据复活 */
        for (const id of Array.from(matMem.keys())) {
          if (matIds.has(id)) continue;
          matMem.delete(id);
          try { await idbDelete(id); } catch (e) {}
        }
        /* 先确认状态键已经成功落盘，再清掉旧素材 / 旧图 / 语音缓存；
           否则写盘失败时会出现「旧状态还在、旧图已被删」的破图状态 */
        if (onProgress) { try { onProgress('state', 0, 1); } catch (e) {} }
        const flushed = await flushStateStorage();
        if (flushed === false) throw new Error('导入没有完成：浏览器存储写入失败或空间不足，请稍后重试');
        if (payload.extras && typeof payload.extras === 'object') {
          const okExtra = await restoreExtraBackup(payload.extras);
          if (!okExtra) throw new Error('导入没有完成：阅读书库或字体写入失败，请检查浏览器存储空间');
        }
        /* 状态已经切到备份里的引用：清掉备份没有的旧图，语音缓存也跟着清空 */
        try { await S.media.prune(mediaNames); } catch (e) {}
        try { await clearVoiceCacheDb(); } catch (e) {}
        matPing('');
        return null;
      } finally {
        if (useBulk) { try { YS.bulkEnd(); } catch (e) {} }
      }
    }
    /* v1：按字段合并 */
    const chat = payload.chat;
    const id = chat && chat.profile ? chat.profile.id : 'ta';
    if (chat) S.saveChat(chat);
    if (payload.phone) S.savePhone(id, payload.phone);
    if (payload.materials) await S.saveMaterialsAsync(id, payload.materials);
    if (payload.prefs) S.savePrefs(payload.prefs);
    const flushedV1 = await flushStateStorage();
    if (flushedV1 === false) throw new Error('导入没有完成：浏览器存储写入失败或空间不足，请稍后重试');
    return id;
  };

  /* ---------- 全部清空：本机 yanio.* 键 + 媒体库 + 素材库 IDB ---------- */
  S.wipeAll = async function () {
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    const keys = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('yanio.') === 0) keys.push(k);
      }
    } catch (e) {}
    try { if (!keys.includes(CHAT_LS_KEY)) localStorage.removeItem(CHAT_LS_KEY); } catch (e) {}
    keys.forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
    matMem.clear();
    matDirty.clear();
    /* 先把「清空状态」落盘；失败就保留 IDB 里的旧数据和媒体，刷新即可恢复 */
    const wipedFlush = await flushStateStorage();
    if (wipedFlush === false) throw new Error('清空没有完成：浏览器存储写入失败，请稍后重试');
    try {
      const mdb = await openMDB();
      if (mdb) {
        await new Promise((resolve) => {
          try {
            const tx = mdb.transaction(MDB_STORE, 'readwrite');
            tx.objectStore(MDB_STORE).clear();
            tx.oncomplete = resolve;
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          } catch (e) { resolve(); }
        });
      }
    } catch (e) {}
    try {
      const db = await openDB();
      if (db) {
        await new Promise((resolve) => {
          try {
            const tx = db.transaction(DB_STORE, 'readwrite');
            tx.objectStore(DB_STORE).clear();
            tx.oncomplete = resolve;
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          } catch (e) { resolve(); }
        });
      }
    } catch (e) {}
    memUrl.clear();
    memRaw.clear();
    /* MiniMax 语音持久缓存（IndexedDB yanio-voice）：清空全部数据时一起抹掉 */
    await clearVoiceCacheDb();
    /* 阅读书库（IndexedDB yanio-reading）：清空全部数据时一起抹掉 */
    await clearReadingDb();
    /* 装修全局字体（IndexedDB yanio-decor）：清空全部数据时一起抹掉 */
    await clearDecorDb();
    /* 音乐音频与封面（IndexedDB yanio-music）：清空全部数据时一起抹掉 */
    await clearMusicDb();
    /* 旧版聊天兜底库（yanio-chat）连着一起清，避免残留记录下次迁移复活 */
    try { await chatIdbDel(); } catch (e) {}
    matPing('');
    return keys.length;
  };

  S.wipePhone = function (id) {
    S.remove(K.phone(id));
  };
  S.wipeMaterials = function (id) {
    id = id || 'ta';
    S.remove(K.materials(id));
    matMem.delete(id);
    idbDelete(id);
  };

  /* ---------- 身份：我的名片（全局）+ 每位联系人名片 ----------
     设计（多联系人）：
     · 「我」的昵称 / 头像 / 昵称库 / 头像库全局一份，所有联系人与场景共用；
     · 每位联系人各自一张名片：name / avatar / nickLib / avaLib，彼此独立；
     · 聊天 / 短信 / 私信 / 动态 / 通讯录 / 抢手机显示都用对应联系人的名片，不再按场景拆多套；
     · 默认联系人 ta 同步一份旧字段（peer/peerAvatar/nickLib/avaLib）兼容旧读法；
     · 旧数据（三场景 root/idViews、contactIdentities）首次访问自动收敛成新模型。 */
  (function () {
    const STYLE_KEY = 'yanio.chat.style.v1';
    const UI_KEY = 'yanio.x.ui.v1';
    const CTXS = ['chat', 'sms', 'moments'];
    const NICK_MAX = 12;
    const NAME_MAX = 16;
    const IMG_RE = /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i;
    const REF_RE = /^mref:[a-z0-9._-]+$/i;
    const DEFAULT_PEER = '联系人';
    const DEFAULT_ME = '用户';

    function styleRaw() {
      const o = S.load(STYLE_KEY, null);
      return o && typeof o === 'object' ? o : {};
    }
    function chatRaw() {
      const o = S.load(K.chat, null);
      return o && typeof o === 'object' ? o : null;
    }
    function uiRaw() {
      const o = S.load(UI_KEY, null);
      return o && typeof o === 'object' ? o : {};
    }
    function contactsApi() { try { return (window.Y && Y.contacts) || null; } catch (e) { return null; } }
    function activeCid() {
      const C = contactsApi();
      if (C && typeof C.activeId === 'function') { try { return C.activeId() || 'ta'; } catch (e) {} }
      return 'ta';
    }
    function resolveCid(v) {
      if (typeof v === 'string' && v) return v;
      if (v && typeof v === 'object' && v.contactId) return String(v.contactId);
      return activeCid();
    }
    function contactMeta(cid) {
      const C = contactsApi();
      let name = '', avatar = '';
      if (C) {
        try { name = C.name(cid, 'chat') || ''; } catch (e) {}
        try { const e = C.get(cid); if (e) { if (!name) name = e.name || ''; if (e.avatar) avatar = e.avatar; } } catch (e) {}
      }
      /* 通讯录里旧版可能还存 dataURL：拷进名片前先换 mref，别再写回文字数据 */
      if (avatar && avatar.indexOf('data:') === 0) avatar = holdAva(avatar) || avatar;
      return { name: name, avatar: avatar };
    }
    function chatDocFor(cid) {
      const C = contactsApi();
      if (C && typeof C.chatDoc === 'function') {
        try { const d = C.chatDoc(cid); if (d && typeof d === 'object') return d; } catch (e) {}
      }
      return chatRaw();
    }
    function saveChatDocFor(cid, doc) {
      const C = contactsApi();
      if (C && typeof C.saveChatDoc === 'function') return C.saveChatDoc(cid, doc) !== false;
      try { return S.saveRaw(K.chat, doc) !== false; } catch (e) { return false; }
    }
    function clean(v, max) {
      return String(v == null ? '' : v).trim().slice(0, max || NAME_MAX);
    }
    function validImg(v, maxLen) {
      return typeof v === 'string' && v.length <= (maxLen || 420000) && IMG_RE.test(v);
    }
    function isDisplayImg(v) {
      if (typeof v !== 'string' || !v) return false;
      if (/^blob:/i.test(v)) return true;
      return validImg(v, 1600000);
    }
    function isAvaRef(v) { return typeof v === 'string' && REF_RE.test(v); }
    /* 身份库对外返回「可显示的地址」：mref 换成 blob:/data:，旧的 dataURL 原样返回 */
    function resolveAvaSrc(v) {
      if (typeof v !== 'string' || !v) return '';
      if (!isAvaRef(v)) return isDisplayImg(v) ? v : '';
      try {
        const m = S.media;
        if (!m) return '';
        const out = m.src ? (m.src(v) || '') : '';
        if (out && isDisplayImg(out)) return out;
        /* 小头像有 raw 缓存时先顶上，避免媒体库刚启动 / 懒加载时短暂空白 */
        const raw = m.raw ? (m.raw(v) || '') : '';
        return raw && validImg(raw, 1600000) ? raw : '';
      } catch (e) { return ''; }
    }
    /* 保存前把各种头像输入统一成 mref：dataURL 进媒体库，blob: 反查回 mref */
    function storedAvaInput(v) {
      if (typeof v !== 'string' || !v) return '';
      if (isAvaRef(v)) return v;
      if (/^blob:/i.test(v)) {
        try {
          const m = S.media;
          const r = m && m.refFromSrc ? m.refFromSrc(v) : '';
          if (r && isAvaRef(r)) return r;
        } catch (e) {}
        return '';
      }
      if (!validImg(v, 1600000)) return '';
      return holdAva(v) || v;
    }
    function holdAva(src) {
      if (typeof src !== 'string' || !src) return '';
      if (isAvaRef(src)) return src;
      if (!validImg(src, 1600000)) return '';
      try {
        const m = S.media;
        if (m && m.hold) {
          const ref = m.hold(src, 'ava');
          if (ref && isAvaRef(ref)) return ref;
        }
      } catch (e) {}
      return src;
    }
    function storedAvaFor(src, curLib) {
      if (!src || typeof src !== 'string') return '';
      const stored = storedAvaInput(src);
      if (!stored) return '';
      if (isAvaRef(stored)) return stored;
      let wantRef = '';
      try { if (S.media && S.media.refFor) wantRef = S.media.refFor('ava', stored); } catch (e) {}
      if (wantRef && isAvaRef(wantRef)) return wantRef;
      return stored;
    }
    function sameAva(a, b) {
      if (a === b) return true;
      if (!a || !b) return false;
      try {
        if (isAvaRef(a) && !isAvaRef(b) && validImg(b, 1600000)) {
          if (S.media && S.media.refFor && S.media.refFor('ava', b) === a) return true;
        }
        if (isAvaRef(b) && !isAvaRef(a) && validImg(a, 1600000)) {
          if (S.media && S.media.refFor && S.media.refFor('ava', a) === b) return true;
        }
      } catch (e) {}
      return false;
    }
    function isDefaultMe(v) {
      v = String(v == null ? '' : v).trim();
      return !v || v === '用户' || v === '我' || v === '序';
    }
    function isDefaultPeer(v) {
      v = String(v == null ? '' : v).trim();
      return !v || v === DEFAULT_PEER || v === 'TA' || v === 'ta' || v === '梦角' || v === '言';
    }
    function normNickList(raw) {
      if (!Array.isArray(raw)) return [];
      const out = [];
      raw.forEach(function (x) {
        const s = clean(x, NICK_MAX);
        if (s && out.indexOf(s) < 0) out.push(s);
      });
      return out.slice(-NICK_MAX);
    }
    function rememberNickList(raw, name, isMe) {
      const list = normNickList(raw);
      const s = clean(name, NICK_MAX);
      if (!s) return list;
      if (isMe ? isDefaultMe(s) : isDefaultPeer(s)) return list;
      if (list.indexOf(s) >= 0) return list;
      list.push(s);
      while (list.length > NICK_MAX) list.shift();
      return list;
    }
    function normAvaList(raw, who) {
      if (!Array.isArray(raw)) return [];
      const out = [];
      raw.forEach(function (x) {
        let src = '', w = who || 'both';
        if (typeof x === 'string') src = x;
        else if (x && typeof x === 'object') {
          src = x.src;
          if (!who && (x.who === 'me' || x.who === 'peer' || x.who === 'both')) w = x.who;
        }
        src = storedAvaInput(src);
        if (!src) return;
        if (!out.some(function (e) { return e.src === src; })) out.push({ src: src, who: w });
      });
      return out;
    }
    function resolveAvaLib(list) {
      return (list || []).map(function (e) {
        const raw = e && typeof e === 'object' ? e.src : e;
        return { src: raw, url: resolveAvaSrc(raw), who: e && e.who };
      });
    }
    function gatherPeerAva(st) {
      const out = [];
      function add(lib) {
        (Array.isArray(lib) ? lib : []).forEach(function (e) {
          const src = e && typeof e === 'object' ? e.src : e;
          const who = e && typeof e === 'object' ? e.who : 'both';
          if (!src || (who === 'me')) return;
          if (!out.some(function (x) { return x.src === src; })) out.push({ src: src, who: 'peer' });
        });
      }
      add(st.avaLib);
      if (st.idViews && typeof st.idViews === 'object') {
        Object.keys(st.idViews).forEach(function (c) { const v = st.idViews[c]; if (v) add(v.avaLib); });
      }
      return out;
    }
    function gatherMeAva(st) {
      const out = [];
      function add(lib) {
        (Array.isArray(lib) ? lib : []).forEach(function (e) {
          const src = e && typeof e === 'object' ? e.src : e;
          const who = e && typeof e === 'object' ? e.who : 'both';
          if (!src || who === 'peer') return;
          if (!out.some(function (x) { return x.src === src; })) out.push({ src: src, who: 'me' });
        });
      }
      add(st.avaLib);
      if (st.idViews && typeof st.idViews === 'object') {
        Object.keys(st.idViews).forEach(function (c) { const v = st.idViews[c]; if (v) add(v.avaLib); });
      }
      return out;
    }
    function firstViewAva(st, field) {
      const views = st && st.idViews && typeof st.idViews === 'object' ? st.idViews : null;
      if (!views) return '';
      const order = ['chat', 'sms', 'moments'];
      for (let i = 0; i < order.length; i++) {
        const v = views[order[i]];
        if (v && typeof v[field] === 'string' && v[field]) return v[field];
      }
      return '';
    }
    function firstViewName(st, who) {
      const views = st && st.idViews && typeof st.idViews === 'object' ? st.idViews : null;
      if (!views) return '';
      const order = ['chat', 'sms', 'moments'];
      for (let i = 0; i < order.length; i++) {
        const v = views[order[i]];
        if (!v) continue;
        const n = clean(v[who], NICK_MAX);
        if (!n) continue;
        if (who === 'me' ? !isDefaultMe(n) : !isDefaultPeer(n)) return n;
      }
      return '';
    }
    function gatherPeerNick(st, bucket) {
      const out = [];
      function add(list) {
        (Array.isArray(list) ? list : []).forEach(function (n) {
          const s = clean(n, NICK_MAX);
          if (s && out.indexOf(s) < 0) out.push(s);
        });
      }
      add(st.nickLib && st.nickLib.peer);
      if (st.idViews && typeof st.idViews === 'object') {
        Object.keys(st.idViews).forEach(function (c) { const v = st.idViews[c]; if (v && v.nickLib) add(v.nickLib.peer); });
      }
      if (bucket) {
        add(bucket.nickLib && bucket.nickLib.peer);
        if (bucket.idViews && typeof bucket.idViews === 'object') {
          Object.keys(bucket.idViews).forEach(function (c) { const v = bucket.idViews[c]; if (v && v.nickLib) add(v.nickLib.peer); });
        }
      }
      return out.slice(-NICK_MAX);
    }
    function gatherMeNick(st) {
      const out = [];
      function add(list) {
        (Array.isArray(list) ? list : []).forEach(function (n) {
          const s = clean(n, NICK_MAX);
          if (s && out.indexOf(s) < 0) out.push(s);
        });
      }
      add(st.nickLib && st.nickLib.me);
      if (st.idViews && typeof st.idViews === 'object') {
        Object.keys(st.idViews).forEach(function (c) { const v = st.idViews[c]; if (v && v.nickLib) add(v.nickLib.me); });
      }
      if (st.contactIdentities && typeof st.contactIdentities === 'object') {
        Object.keys(st.contactIdentities).forEach(function (cid) {
          const b = st.contactIdentities[cid];
          if (!b) return;
          add(b.nickLib && b.nickLib.me);
          if (b.idViews && typeof b.idViews === 'object') {
            Object.keys(b.idViews).forEach(function (c) { const v = b.idViews[c]; if (v && v.nickLib) add(v.nickLib.me); });
          }
        });
      }
      return out.slice(-NICK_MAX);
    }
    function ensureModel(st) {
      let changed = false;
      const legacyInit = !st.contactCards || typeof st.contactCards !== 'object';
      if (legacyInit) { st.contactCards = {}; changed = true; }
      if (!Array.isArray(st.meNickLib)) {
        st.meNickLib = gatherMeNick(st);
        changed = true;
      } else {
        const n = normNickList(st.meNickLib);
        if (n.length !== st.meNickLib.length) { st.meNickLib = n; changed = true; }
      }
      if (!Array.isArray(st.meAvaLib)) {
        st.meAvaLib = gatherMeAva(st);
        changed = true;
      } else {
        const n = normAvaList(st.meAvaLib, 'me');
        if (n.length !== st.meAvaLib.length) { st.meAvaLib = n; changed = true; }
      }
      /* 全局「我」：旧版昵称只在首次收敛时从旧 x.ui / 旧场景带过来；
         之后默认名「用户」就是用户选择的默认值，不能再被旧 x.ui.name 顶回旧名字 */
      if (typeof st.me !== 'string' || !st.me || (legacyInit && isDefaultMe(st.me))) {
        let uiName = legacyInit ? clean(uiRaw().name) : '';
        if ((!uiName || isDefaultMe(uiName)) && legacyInit) uiName = firstViewName(st, 'me');
        const next = uiName && !isDefaultMe(uiName) ? uiName : DEFAULT_ME;
        if (st.me !== next) { st.me = next; changed = true; }
      }
      if (typeof st.meAvatar !== 'string') { st.meAvatar = ''; changed = true; }
      if (!st.meAvatar && legacyInit) {
        const legacyMeAva = firstViewAva(st, 'meAvatar');
        if (legacyMeAva) { st.meAvatar = legacyMeAva; changed = true; }
      }
      /* 联系人名片：先按通讯录列表补齐，再迁移旧字段 */
      const C = contactsApi();
      let ids = [];
      if (C && typeof C.list === 'function') {
        try { ids = (C.list() || []).map(function (x) { return x && x.id; }).filter(Boolean); } catch (e) { ids = []; }
      }
      if (!ids.length) ids = ['ta'];
      ids.forEach(function (cid) {
        let card = st.contactCards[cid];
        if (!card || typeof card !== 'object') {
          card = {};
          const meta = contactMeta(cid);
          if (cid === 'ta') {
            const chat = chatRaw();
            const p = (chat && chat.profile) || {};
            let legacyPeerName = legacyInit ? firstViewName(st, 'peer') : '';
            if (!legacyPeerName && legacyInit) {
              const sn = clean(st.smsName);
              if (sn && !isDefaultPeer(sn)) legacyPeerName = sn;
            }
            const legacyPeerAva = legacyInit ? firstViewAva(st, 'peerAvatar') : '';
            card.name = !isDefaultPeer(st.peer) ? clean(st.peer)
              : (legacyPeerName ? legacyPeerName
                : (!isDefaultPeer(p.name) ? clean(p.name) : (meta.name || DEFAULT_PEER)));
            card.avatar = (typeof st.peerAvatar === 'string' && st.peerAvatar) ? st.peerAvatar
              : (legacyPeerAva || (meta.avatar || ''));
            card.nickLib = gatherPeerNick(st, null);
            card.avaLib = gatherPeerAva(st);
          } else {
            const b = st.contactIdentities && st.contactIdentities[cid] && typeof st.contactIdentities[cid] === 'object' ? st.contactIdentities[cid] : null;
            if (b) {
              card.name = !isDefaultPeer(b.peer) ? clean(b.peer) : (meta.name || DEFAULT_PEER);
              card.avatar = typeof b.peerAvatar === 'string' && b.peerAvatar ? b.peerAvatar : (meta.avatar || '');
              card.nickLib = gatherPeerNick({}, b);
              const av = [];
              function addB(lib) {
                (Array.isArray(lib) ? lib : []).forEach(function (e) {
                  const src = e && typeof e === 'object' ? e.src : e;
                  const who = e && typeof e === 'object' ? e.who : 'both';
                  if (!src || who === 'me') return;
                  if (!av.some(function (x) { return x.src === src; })) av.push({ src: src, who: 'peer' });
                });
              }
              addB(b.avaLib);
              if (b.idViews && typeof b.idViews === 'object') Object.keys(b.idViews).forEach(function (c) { if (b.idViews[c]) addB(b.idViews[c].avaLib); });
              card.avaLib = av;
            } else {
              card.name = meta.name || DEFAULT_PEER;
              card.avatar = meta.avatar || '';
              card.nickLib = [];
              card.avaLib = [];
            }
          }
          st.contactCards[cid] = card;
          changed = true;
        } else {
          if (typeof card.name !== 'string' || !card.name) { card.name = contactMeta(cid).name || DEFAULT_PEER; changed = true; }
          if (typeof card.avatar !== 'string') { card.avatar = ''; changed = true; }
          if (!Array.isArray(card.nickLib)) { card.nickLib = []; changed = true; }
          else { const n = normNickList(card.nickLib); if (n.length !== card.nickLib.length) { card.nickLib = n; changed = true; } }
          if (!Array.isArray(card.avaLib)) { card.avaLib = []; changed = true; }
          else { const n = normAvaList(card.avaLib, 'peer'); if (n.length !== card.avaLib.length) { card.avaLib = n; changed = true; } }
        }
      });
      if (changed) syncLegacy(st);
      return changed;
    }
    function syncLegacy(st) {
      const card = st.contactCards && st.contactCards.ta;
      if (!card) return;
      st.peer = card.name || DEFAULT_PEER;
      st.peerAvatar = card.avatar || '';
      st.nickLib = {
        me: (st.meNickLib || []).slice(),
        peer: (card.nickLib || []).slice()
      };
      st.avaLib = (st.meAvaLib || []).map(function (e) { return { src: e.src, who: 'me' }; })
        .concat((card.avaLib || []).map(function (e) { return { src: e.src, who: 'peer' }; }));
    }
    function cardFor(st, cid, create) {
      cid = String(cid || activeCid());
      const cards = st.contactCards || (st.contactCards = {});
      let card = cards[cid];
      if (!card || typeof card !== 'object') {
        if (!create) {
          const meta = contactMeta(cid);
          return { name: meta.name || DEFAULT_PEER, avatar: meta.avatar || '', nickLib: [], avaLib: [] };
        }
        const meta = contactMeta(cid);
        card = { name: meta.name || DEFAULT_PEER, avatar: meta.avatar || '', nickLib: [], avaLib: [] };
        cards[cid] = card;
      }
      if (!Array.isArray(card.nickLib)) card.nickLib = [];
      if (!Array.isArray(card.avaLib)) card.avaLib = [];
      return card;
    }
    function saveUiName(name, ui, wantSave) {
      const v = clean(name, NAME_MAX);
      if (!v) return false;
      const next = ui && typeof ui === 'object' ? Object.assign({}, ui) : {};
      if (next.name === v) return false;
      next.name = v;
      return wantSave ? S.saveRaw(UI_KEY, next) : true;
    }
    function emit(ctx, who) {
      try {
        window.dispatchEvent(new CustomEvent('yanio:identity', { detail: { ctx: ctx, who: who } }));
      } catch (e) {}
    }
    function updateChatProfile(cid, me, peer) {
      const chat = chatDocFor(cid);
      if (!chat || !chat.profile) return true;
      let dirty = false;
      if (me != null && chat.profile.me !== me) { chat.profile.me = me; dirty = true; }
      if (peer != null && chat.profile.name !== peer) { chat.profile.name = peer; dirty = true; }
      if (!dirty) return true;
      return saveChatDocFor(cid, chat);
    }
    function updateAllChatMe(val) {
      const C = contactsApi();
      if (C && typeof C.list === 'function') {
        try {
          const list = C.list() || [];
          list.forEach(function (c) { if (c && c.id) updateChatProfile(c.id, val, null); });
          return;
        } catch (e) {}
      }
      updateChatProfile(activeCid(), val, null);
    }

    const ID = {};
    ID.contexts = CTXS;
    ID.labels = { chat: '聊天', sms: '通讯录（短信）', moments: '动态及私信' };
    ID.mode = function () { return 'shared'; };
    ID.get = function (ctx, cidArg) {
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      const cid = resolveCid(cidArg);
      const st = styleRaw();
      if (ensureModel(st)) S.saveRaw(STYLE_KEY, st);
      const card = cardFor(st, cid, true);
      const me = clean(st.me) || DEFAULT_ME;
      const meAvatar = resolveAvaSrc(st.meAvatar);
      const peer = clean(card.name) || (cid === 'ta' ? DEFAULT_PEER : (contactMeta(cid).name || DEFAULT_PEER));
      const peerAvatar = resolveAvaSrc(card.avatar);
      const meNickLib = normNickList(st.meNickLib);
      const peerNickLib = normNickList(card.nickLib);
      const meAvaLib = normAvaList(st.meAvaLib, 'me');
      const peerAvaLib = normAvaList(card.avaLib, 'peer');
      return {
        me: me,
        peer: peer,
        meAvatar: meAvatar,
        peerAvatar: peerAvatar,
        meAvatarRef: typeof st.meAvatar === 'string' ? st.meAvatar : '',
        peerAvatarRef: typeof card.avatar === 'string' ? card.avatar : '',
        nickLib: { me: meNickLib, peer: peerNickLib },
        avaLib: resolveAvaLib(meAvaLib.map(function (e) { return { src: e.src, who: 'me' }; }).concat(peerAvaLib.map(function (e) { return { src: e.src, who: 'peer' }; }))),
        myAvaLib: resolveAvaLib(meAvaLib),
        contactAvaLib: resolveAvaLib(peerAvaLib),
        mode: 'shared',
        ctx: ctx,
        contactId: cid
      };
    };
    ID.setMode = function () { return true; };
    ID.setName = function (ctx, who, value, opts) {
      opts = opts || {};
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      if (who !== 'me' && who !== 'peer') return false;
      const cid = resolveCid(opts);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      const remember = opts.remember !== false;
      let val = clean(value, NAME_MAX);
      if (who === 'me') {
        if (!val || val === '我' || val === '序') val = DEFAULT_ME;
        if (remember) {
          const lib = rememberNickList(st.meNickLib, st.me, true);
          st.meNickLib = rememberNickList(lib, val, true);
        }
        st.me = val;
      } else {
        if (!val) val = DEFAULT_PEER;
        if (remember) {
          const lib = rememberNickList(card.nickLib, card.name, false);
          card.nickLib = rememberNickList(lib, val, false);
        }
        card.name = val;
      }
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      let profileOk = true;
      try {
        if (who === 'me') {
          updateAllChatMe(val);
          saveUiName(val, uiRaw(), true);
        } else {
          profileOk = updateChatProfile(cid, null, val);
        }
      } catch (e) { profileOk = false; }
      if (!profileOk) return false;
      if (!opts.silent) emit(ctx, who);
      return true;
    };
    ID.setAvatar = function (ctx, who, data, opts) {
      opts = opts || {};
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      if (who !== 'me' && who !== 'peer') return false;
      const rawVal = data ? String(data) : '';
      let val = '';
      if (rawVal) {
        val = storedAvaInput(rawVal);
        if (!val) return false;
      }
      const cid = resolveCid(opts);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      if (who === 'me') {
        if (val && !opts.pool) {
          const stored = storedAvaFor(val, st.meAvaLib);
          if (stored && !st.meAvaLib.some(function (e) { return e.src === stored || sameAva(e.src, val); })) {
            st.meAvaLib.unshift({ src: stored, who: 'me' });
          }
        }
        st.meAvatar = val;
      } else {
        if (val && !opts.pool) {
          const stored = storedAvaFor(val, card.avaLib);
          if (stored && !card.avaLib.some(function (e) { return e.src === stored || sameAva(e.src, val); })) {
            card.avaLib.unshift({ src: stored, who: 'peer' });
          }
        }
        card.avatar = val;
      }
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      if (!opts.silent) emit(ctx, who);
      return true;
    };
    ID.setNickLib = function (ctx, who, list, opts) {
      opts = opts || {};
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      if (who !== 'me' && who !== 'peer') return false;
      const cid = resolveCid(opts);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      if (who === 'me') st.meNickLib = normNickList(list);
      else card.nickLib = normNickList(list);
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      if (!opts.silent) emit(ctx, who);
      return true;
    };
    ID.setAvaLib = function (ctx, list, opts) {
      opts = opts || {};
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      const cid = resolveCid(opts);
      const who = opts.who === 'me' ? 'me' : 'peer';
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      const curLib = who === 'me' ? st.meAvaLib : card.avaLib;
      const seen = [];
      const nextLib = [];
      normAvaList(list, who).forEach(function (e) {
        const stored = storedAvaFor(e.src, curLib);
        if (!stored || seen.indexOf(stored) >= 0) return;
        seen.push(stored);
        nextLib.push({ src: stored, who: who });
      });
      if (who === 'me') st.meAvaLib = nextLib;
      else card.avaLib = nextLib;
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      if (!opts.silent) emit(ctx, '');
      return true;
    };
    ID.pickAvatar = function (ctx, who, cid) {
      cid = resolveCid(cid);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      const curRaw = who === 'me' ? st.meAvatar : card.avatar;
      const lib = who === 'me' ? st.meAvaLib : card.avaLib;
      const pool = [];
      (lib || []).forEach(function (e) {
        const src = e && typeof e === 'object' ? e.src : e;
        const stored = storedAvaInput(src);
        if (!stored) return;
        if (curRaw && sameAva(stored, curRaw)) return;
        if (pool.indexOf(stored) < 0) pool.push(stored);
      });
      return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
    };
    ID.pickNick = function (ctx, who, cid) {
      const v = ID.get(ctx, cid);
      if (who === 'me') {
        const pool = v.nickLib.me.filter(function (n) { return n !== v.me; });
        return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
      }
      const pool = v.nickLib.peer.filter(function (n) { return n !== v.peer; });
      return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
    };
    ID.resetAll = function (opts) {
      opts = opts || {};
      const cid = resolveCid(opts);
      const scope = opts.scope === 'me' || opts.scope === 'contact' ? opts.scope : 'all';
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      if (scope === 'me' || scope === 'all') {
        st.me = DEFAULT_ME;
        st.meAvatar = '';
        try { updateAllChatMe(DEFAULT_ME); saveUiName(DEFAULT_ME, uiRaw(), true); } catch (e) {}
      }
      if (scope === 'contact' || scope === 'all') {
        card.name = DEFAULT_PEER;
        card.avatar = '';
        try { updateChatProfile(cid, null, DEFAULT_PEER); } catch (e) {}
      }
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      if (!opts.silent) emit('all', '');
      return true;
    };
    ID.rememberNick = function (ctx, who, name, opts) {
      ctx = CTXS.indexOf(ctx) >= 0 ? ctx : 'chat';
      if (who !== 'me' && who !== 'peer') return;
      const cid = resolveCid(opts);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      if (who === 'me') {
        st.meNickLib = rememberNickList(st.meNickLib, name, true);
        syncLegacy(st);
        S.saveRaw(STYLE_KEY, st);
      } else {
        card.nickLib = rememberNickList(card.nickLib, name, false);
        syncLegacy(st);
        S.saveRaw(STYLE_KEY, st);
      }
    };
    S.identity = ID;
  })();

  Y.store = S;

  /* 离页 / 收起面板 / 切后台时释放已经不需要的内存缓存：图片 raw dataURL 与解析后的聊天对象 */
  try {
    window.addEventListener('yanio:panel-close', function () {
      try { if (S.media && typeof S.media.releaseMemory === 'function') S.media.releaseMemory(); } catch (e) {}
      try { S.dropChatCache(); } catch (e) {}
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'hidden') return;
      try { if (S.media && typeof S.media.releaseMemory === 'function') S.media.releaseMemory(); } catch (e) {}
      try { S.dropChatCache(); } catch (e) {}
    });
    window.addEventListener('pagehide', function () {
      try { if (S.media && typeof S.media.releaseMemory === 'function') S.media.releaseMemory(); } catch (e) {}
      try { S.dropChatCache(); } catch (e) {}
    });
  } catch (e) {}

  /* 数据一有改动就安排一次空闲回收：删字卡 / 删动态 / 删聊天图之后不用再逐个入口手动清，
     15 秒没新改动后自动删掉没人引用的旧图（刚写入的图由 recentPuts 保护）。 */
  try {
    const onStateWrite = function (k) {
      if (k != null && String(k).indexOf('yanio.') !== 0) return;
      try { if (window.parent !== window) return; } catch (err) { return; }
      if (S.media && S.media.gcSoon) S.media.gcSoon(15000);
    };
    let mrefScanTimer = 0;
    const pendingMrefVals = new Map();
    window.addEventListener('storage', function (e) {
      if (!e || e.key == null) return;
      /* 别的 iframe / 标签页写入了新数据：先把里面新出现的 mref 预加载成 object URL，
         下次同步渲染 src(ref) 时就不会先拿到空地址再等异步补。
         大聊天记录 / 动态资料扫描放到下一个任务，别卡住 storage 事件处理。 */
      if (typeof e.newValue === 'string' && e.newValue.indexOf('mref:') >= 0) {
        pendingMrefVals.set(String(e.key), e.newValue);
        if (!mrefScanTimer) {
          mrefScanTimer = setTimeout(function () {
            mrefScanTimer = 0;
            pendingMrefVals.forEach(function (val) {
              try {
                const names = new Set();
                collectMrefsFromText(val, names);
                names.forEach(function (name) {
                  if (String(name).indexOf('thumb-') === 0) return;
                  if (!memUrl.has(name) && !pendingMediaLoads.has(name)) lazyLoadMedia(name);
                });
              } catch (err) {}
            });
            pendingMrefVals.clear();
          }, 30);
        }
      }
      onStateWrite(e.key);
    });
    window.addEventListener('yanio-state-write', function (e) {
      onStateWrite(e && e.detail ? e.detail.key : null);
    });
  } catch (e) {}

  /* 所有视图（桌面 / 聊天 iframe / 手机 iframe）都引了 store.js：
     一进来只给当前数据引用到的媒体建 object URL（不再把图片字节读进 JS 内存），
     同时迁移旧的大图记录；身份库里的 mref 头像才拿得到地址。 */
  try { S.media.boot(); } catch (e) {}
  /* 统一申请持久存储，降低长期不访问 / 空间紧张时被浏览器自动清理的概率 */
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const check = typeof navigator.storage.persisted === 'function' ? navigator.storage.persisted() : Promise.resolve(false);
      Promise.resolve(check).then(function (p) { if (!p) return navigator.storage.persist(); }).catch(function () {});
    }
  } catch (e) {}
})();
