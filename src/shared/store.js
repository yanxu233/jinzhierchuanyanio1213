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
          Promise.resolve(window.YanioStorage.flush()).then(resolve, resolve);
          return;
        }
      } catch (e) {}
      resolve();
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

  S.chat = function () {
    const d = chatSeedChecked ? S.load(K.chat, null) : purgeSeedChat(S.load(K.chat, null));
    return fixMeName(d);
  };
  S.saveChat = function (data) {
    return S.save(K.chat, fixMeName(data));
  };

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
          if (await idbWrite(m.id, m.raw)) {
            writeMatMarker(m.id);
            let d = null;
            try { d = JSON.parse(m.raw); } catch (e) {}
            if (d) matMem.set(m.id, d);
          }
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

  /* ---------- 媒体库：Images 存 IndexedDB，JSON 里只留 mref ---------- */
  const DB_NAME = 'yanio-media';
  const DB_STORE = 'blobs';
  const STYLE_KEY = 'yanio.chat.style.v1';
  let dbPromise = null;
  let mediaBootPromise = null;

  function refNameFor(prefix, dataUrl) {
    let h = 2166136261;
    for (let i = 0; i < dataUrl.length; i++) {
      h ^= dataUrl.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (prefix || 'img') + '-' + (h >>> 0).toString(36) + '-' + dataUrl.length.toString(36);
  }

  function idbPutBlob(db, name, data) {
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(data, name);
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
      memRaw.set(name, src);
      memUrl.set(name, src);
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
    if (Array.isArray(st.avaLib)) st.avaLib = await convLib(st.avaLib);
    if (Array.isArray(st.meAvaLib)) st.meAvaLib = await convLib(st.meAvaLib);
    if (st.contactCards && typeof st.contactCards === 'object') {
      for (const cid of Object.keys(st.contactCards)) {
        const card = st.contactCards[cid];
        if (card && typeof card === 'object' && Array.isArray(card.avaLib)) card.avaLib = await convLib(card.avaLib);
      }
    }
    if (st.idViews && typeof st.idViews === 'object') {
      for (const c of Object.keys(st.idViews)) {
        const v = st.idViews[c];
        if (v && typeof v === 'object' && Array.isArray(v.avaLib)) v.avaLib = await convLib(v.avaLib);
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
    if (Array.isArray(cur.avaLib)) applyLib(cur.avaLib);
    if (Array.isArray(cur.meAvaLib)) applyLib(cur.meAvaLib);
    if (cur.contactCards && typeof cur.contactCards === 'object') {
      Object.keys(cur.contactCards).forEach(function (cid) {
        const card = cur.contactCards[cid];
        if (card && typeof card === 'object' && Array.isArray(card.avaLib)) applyLib(card.avaLib);
      });
    }
    if (cur.idViews && typeof cur.idViews === 'object') {
      Object.keys(cur.idViews).forEach(function (c) {
        const v = cur.idViews[c];
        if (v && typeof v === 'object' && Array.isArray(v.avaLib)) applyLib(v.avaLib);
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

  const memUrl = new Map();   // name -> blob url / data url
  const memRaw = new Map();   // name -> original data url (for export)

  S.media = {
    ready: Promise.resolve(),
    boot() {
      if (mediaBootPromise) return mediaBootPromise;
      const p = (async () => {
        try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
        const db = await openDB();
        if (!db) return;
        try {
          const blobs = await new Promise((resolve) => {
            const tx = db.transaction(DB_STORE, 'readonly');
            const st = tx.objectStore(DB_STORE);
            const out = {};
            const keysReq = st.getAllKeys();
            keysReq.onsuccess = () => {
              const keys = keysReq.result || [];
              if (!keys.length) return resolve({});
              let left = keys.length;
              keys.forEach((key) => {
                const r = st.get(key);
                r.onsuccess = () => {
                  out[key] = r.result;
                  if (--left === 0) resolve(out);
                };
                r.onerror = () => { if (--left === 0) resolve(out); };
              });
            };
            keysReq.onerror = () => resolve({});
          });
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
              if (!blobs[name]) {
                const ok = await new Promise((resolve) => {
                  try {
                    const tx = db.transaction(DB_STORE, 'readwrite');
                    tx.objectStore(DB_STORE).put(data, name);
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => resolve(false);
                    tx.onabort = () => resolve(false);
                  } catch (e) { resolve(false); }
                });
                if (!ok) continue;
                blobs[name] = data;
              }
              try { localStorage.removeItem(k); } catch (e) {}
            }
          } catch (e) {}
          /* 旧版梦角手机截图（yanio.phone.shots.v1.*）整份存 localStorage，SVG 带壁纸时
             十几张就能把配额顶满；大图迁进 IDB，localStorage 里只留 mref。 */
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
              for (let i = 0; i < arr.length; i++) {
                const p = arr[i];
                if (!p || typeof p.src !== 'string' || p.src.indexOf('data:') !== 0 || p.src.length < 8000) continue;
                const name = 'phone-shot-' + Date.now().toString(36) + '-' + i + '-' + Math.random().toString(36).slice(2, 6);
                const ok = await new Promise((resolve) => {
                  try {
                    const tx = db.transaction(DB_STORE, 'readwrite');
                    tx.objectStore(DB_STORE).put(p.src, name);
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => resolve(false);
                    tx.onabort = () => resolve(false);
                  } catch (e) { resolve(false); }
                });
                if (!ok) continue;
                memRaw.set(name, p.src);
                memUrl.set(name, p.src);
                p.src = 'mref:' + name;
                changed = true;
              }
              if (changed) { try { localStorage.setItem(k, JSON.stringify(arr)); } catch (e) {} }
            }
          } catch (e) {}
          Object.keys(blobs).forEach((name) => {
            const data = blobs[name];
            if (!data) return;
            memRaw.set(name, data);
            memUrl.set(name, data);
          });
          await migrateStyleMedia(db);
        } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('yanio-media-ready')); } catch (e) {}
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
      memRaw.set(name, dataUrl);
      memUrl.set(name, dataUrl);
      if (!('indexedDB' in window)) {
        try { localStorage.setItem('yanio.media.' + name, dataUrl); return ref; }
        catch (e) { memRaw.delete(name); memUrl.delete(name); return dataUrl; }
      }
      openDB().then(function (db) {
        if (!db) return false;
        return idbPutBlob(db, name, dataUrl);
      }).then(function (ok) {
        if (!ok) throw new Error('idb');
      }).catch(function () {
        try { localStorage.setItem('yanio.media.' + name, dataUrl); } catch (e) {}
      });
      return ref;
    },

    /* force=true：不管多小都进 IndexedDB（字卡库批量导入用）。
       以前 <16000 字符的小图直接内联 dataURL 留在 localStorage，
       几千张表情包/图片字卡会把配额顶满，整次导入 setItem 失败＝「已导入 N 张」却一张不剩。 */
    async put(name, dataUrl, force) {
      if (!dataUrl) return '';
      if (!/^data:/.test(dataUrl)) return dataUrl;
      // 小图直接内联，避免为几 KB 的图建一条记录
      if (!force && dataUrl.length < 16000) return dataUrl;
      memRaw.set(name, dataUrl);
      memUrl.set(name, dataUrl);
      const db = await openDB();
      if (db) {
        try {
          await new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, 'readwrite');
            tx.objectStore(DB_STORE).put(dataUrl, name);
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('abort'));
          });
          return 'mref:' + name;
        } catch (e) {
          /* 字卡库批量导入必须落 IDB：别偷偷塞回 localStorage 顶爆配额 */
          if (force) throw e;
        }
      } else if (force) {
        throw new Error('IndexedDB 不可用');
      }
      try {
        localStorage.setItem('yanio.media.' + name, dataUrl);
        return 'mref:' + name;
      } catch (e) {
        return dataUrl;
      }
    },

    src(ref) {
      if (!ref) return '';
      const s = String(ref);
      if (s.indexOf('mref:') === 0) {
        const n = s.slice(5);
        if (memUrl.has(n)) return memUrl.get(n);
        try {
          const v = localStorage.getItem('yanio.media.' + n);
          if (v) { memUrl.set(n, v); memRaw.set(n, v); return v; }
        } catch (e) {}
        return '';
      }
      return s;
    },

    raw(ref) {
      if (!ref) return '';
      const s = String(ref);
      if (s.indexOf('mref:') === 0) {
        const n = s.slice(5);
        if (memRaw.has(n)) return memRaw.get(n);
        try { return localStorage.getItem('yanio.media.' + n) || ''; } catch (e) { return ''; }
      }
      return s;
    },

    /* 按名字取原始 dataURL：不依赖 boot，桌面上导出也能拿到 IndexedDB 里的图片 */
    async getRaw(name) {
      if (memRaw.has(name)) return memRaw.get(name);
      let v = '';
      try { v = localStorage.getItem('yanio.media.' + name) || ''; } catch (e) {}
      if (v) { memRaw.set(name, v); memUrl.set(name, v); return v; }
      const db = await openDB();
      if (!db) return '';
      try {
        const raw = await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const r = tx.objectStore(DB_STORE).get(name);
          r.onsuccess = () => resolve(r.result || '');
          r.onerror = () => resolve('');
        });
        if (raw) { memRaw.set(name, raw); memUrl.set(name, raw); }
        return raw;
      } catch (e) {
        return '';
      }
    },

    /* 媒体库体积（查看存储用）：值都是 dataURL，按 UTF-16 每字符 2 字节算 */
    async stats() {
      const db = await openDB();
      if (!db) return { ok: false, count: 0, bytes: 0 };
      try {
        return await new Promise((resolve) => {
          const tx = db.transaction(DB_STORE, 'readonly');
          const req = tx.objectStore(DB_STORE).openCursor();
          let count = 0, bytes = 0;
          req.onsuccess = () => {
            const cur = req.result;
            if (!cur) return resolve({ ok: true, count, bytes });
            const v = cur.value;
            bytes += typeof v === 'string' ? v.length * 2 : (v && v.size) || 0;
            count++;
            cur.continue();
          };
          req.onerror = () => resolve({ ok: false, count: 0, bytes: 0 });
        });
      } catch (e) {
        return { ok: false, count: 0, bytes: 0 };
      }
    },

    isRef(v) { return typeof v === 'string' && v.indexOf('mref:') === 0; },

    nameFrom(ref) { return String(ref || '').replace(/^mref:/, ''); },

    /* 渲染后把 <img data-mref> 填上 */
    hydrate(root) {
      U.$$('[data-mref]', root || document).forEach((el) => {
        if (el.dataset.hydrated === '1') return;
        const s = S.media.src(el.dataset.mref);
        if (s) {
          if (el.tagName === 'IMG') el.src = s;
          else el.style.backgroundImage = 'url("' + s.replace(/"/g, '\\"') + '")';
        }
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
      memUrl.delete(name);
      memRaw.delete(name);
      try { localStorage.removeItem('yanio.media.' + name); } catch (e) {}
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
      Array.from(memRaw.keys()).forEach((k) => { if (!keep.has(String(k))) memRaw.delete(k); });
      Array.from(memUrl.keys()).forEach((k) => { if (!keep.has(String(k))) memUrl.delete(k); });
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
    }
  };

  /* ---------- 整体导出 / 导入 ----------
     v2：一次带走全部 yanio.* 键（桌面 / 聊天 / 外观 / 状态 / 手机 / 素材 / 偏好）
     与用到的图片字节，换台机器能原样回来；v1 的旧备份仍可导入。 */
  function walkRefs(node, out) {
    if (!node) return;
    if (typeof node === 'string') {
      if (S.media.isRef(node)) out[S.media.nameFrom(node)] = 1;
      return;
    }
    if (Array.isArray(node)) { node.forEach((v) => walkRefs(v, out)); return; }
    if (typeof node === 'object') Object.keys(node).forEach((k) => walkRefs(node[k], out));
  }

  S.exportAll = async function () {
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    const ls = {};
    const refs = {};
    const takeRaw = function (k, raw) {
      ls[k] = raw;
      /* 图片兜底键本身就是 dataURL，不用再解析引用 */
      if (k.indexOf('yanio.media.') !== 0) {
        try { walkRefs(JSON.parse(raw), refs); } catch (e) {}
      }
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
    const media = {};
    for (const name of Object.keys(refs)) {
      const raw = await S.media.getRaw(name);
      if (raw) media[name] = raw;
    }
    const payload = {
      app: 'yanio',
      version: 2,
      exportedAt: Date.now(),
      ls: ls
    };
    if (Object.keys(media).length) payload.media = media;
    return payload;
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

  S.importAll = async function (payload) {
    if (!payload || payload.app !== 'yanio') throw new Error('不是 yanio 的备份文件');
    try { if (S.materialsReady) await S.materialsReady; } catch (e) {}
    if (payload.media && typeof payload.media === 'object') {
      for (const name of Object.keys(payload.media)) {
        /* 备份里的 mref 按原名还原，小图也要强制落 IDB，否则引用会失效 */
        await S.media.put(name, payload.media[name], true);
      }
    }
    /* v2：整份覆盖，备份里没有的本机 yanio.* 键也一起收掉 */
    if (payload.ls && typeof payload.ls === 'object') {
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
      /* 图片库里备份没有的旧图也清掉；语音缓存跟着清空，别把上一份数据的朗读留下来 */
      try { await S.media.prune(Object.keys(payload.media || {})); } catch (e) {}
      try { await clearVoiceCacheDb(); } catch (e) {}
      await flushStateStorage();
      matPing('');
      return null;
    }
    /* v1：按字段合并 */
    const chat = payload.chat;
    const id = chat && chat.profile ? chat.profile.id : 'ta';
    if (chat) S.saveChat(chat);
    if (payload.phone) S.savePhone(id, payload.phone);
    if (payload.materials) await S.saveMaterialsAsync(id, payload.materials);
    if (payload.prefs) S.savePrefs(payload.prefs);
    await flushStateStorage();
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
    /* 旧版聊天兜底库（yanio-chat）连着一起清，避免残留记录下次迁移复活 */
    try { await chatIdbDel(); } catch (e) {}
    await flushStateStorage();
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
    const LIB_MAX = 12;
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
    function isAvaRef(v) { return typeof v === 'string' && REF_RE.test(v); }
    function resolveAvaSrc(v) {
      if (typeof v !== 'string' || !v) return '';
      if (!isAvaRef(v)) return validImg(v, 1600000) ? v : '';
      try {
        const m = S.media;
        const out = m && m.src ? (m.src(v) || '') : '';
        return out && validImg(out, 1600000) ? out : '';
      } catch (e) { return ''; }
    }
    function holdAva(src) {
      if (typeof src !== 'string' || !src) return '';
      if (isAvaRef(src)) return src;
      if (!validImg(src, 1600000)) return '';
      try {
        const m = S.media;
        if (m && m.hold) return m.hold(src, 'ava');
      } catch (e) {}
      return src;
    }
    function storedAvaFor(src, curLib) {
      if (!src || typeof src !== 'string') return '';
      if (isAvaRef(src)) return src;
      if (!validImg(src, 1600000)) return '';
      let wantRef = '';
      try { if (S.media && S.media.refFor) wantRef = S.media.refFor('ava', src); } catch (e) {}
      if (Array.isArray(curLib)) {
        for (let i = 0; i < curLib.length; i++) {
          const e = curLib[i];
          const es = e && typeof e === 'object' ? e.src : e;
          if (es === src || (wantRef && es === wantRef)) return es;
          if (isAvaRef(es) && resolveAvaSrc(es) === src) return es;
        }
      }
      return holdAva(src);
    }
    function sameAva(a, b) {
      if (a === b) return true;
      if (isAvaRef(a) && resolveAvaSrc(a) === b) return true;
      if (isAvaRef(b) && resolveAvaSrc(b) === a) return true;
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
        if (!validImg(src) && !isAvaRef(src)) return;
        if (!out.some(function (e) { return e.src === src; })) out.push({ src: src, who: w });
      });
      return out.slice(0, LIB_MAX);
    }
    function resolveAvaLib(list) {
      return (list || []).map(function (e) {
        const raw = e && e.src;
        const shown = isAvaRef(raw) ? (resolveAvaSrc(raw) || raw) : raw;
        return { src: shown, who: e.who };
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
      return out.slice(0, LIB_MAX);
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
      return out.slice(0, LIB_MAX);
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
      if (!st.contactCards || typeof st.contactCards !== 'object') { st.contactCards = {}; changed = true; }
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
      /* 全局「我」 */
      if (typeof st.me !== 'string' || !st.me || isDefaultMe(st.me)) {
        const uiName = clean(uiRaw().name);
        const next = uiName && !isDefaultMe(uiName) ? uiName : DEFAULT_ME;
        if (st.me !== next) { st.me = next; changed = true; }
      }
      if (typeof st.meAvatar !== 'string') { st.meAvatar = ''; changed = true; }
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
            card.name = !isDefaultPeer(st.peer) ? clean(st.peer) : (!isDefaultPeer(p.name) ? clean(p.name) : (meta.name || DEFAULT_PEER));
            card.avatar = typeof st.peerAvatar === 'string' && st.peerAvatar ? st.peerAvatar : (meta.avatar || '');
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
              card.avaLib = av.slice(0, LIB_MAX);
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
      const meAvatar = validImg(st.meAvatar, 1600000) ? st.meAvatar : '';
      const peer = clean(card.name) || (cid === 'ta' ? DEFAULT_PEER : (contactMeta(cid).name || DEFAULT_PEER));
      const peerAvatar = validImg(card.avatar, 1600000) ? card.avatar : '';
      const meNickLib = normNickList(st.meNickLib);
      const peerNickLib = normNickList(card.nickLib);
      const meAvaLib = normAvaList(st.meAvaLib, 'me');
      const peerAvaLib = normAvaList(card.avaLib, 'peer');
      return {
        me: me,
        peer: peer,
        meAvatar: meAvatar,
        peerAvatar: peerAvatar,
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
      let val = data ? String(data) : '';
      if (val && isAvaRef(val)) {
        val = resolveAvaSrc(val) || '';
        if (!val) return false;
      }
      if (val && !validImg(val, 1600000)) return false;
      const cid = resolveCid(opts);
      const st = styleRaw();
      ensureModel(st);
      const card = cardFor(st, cid, true);
      if (who === 'me') {
        if (val && !opts.pool) {
          const stored = storedAvaFor(val, st.meAvaLib);
          if (stored && !st.meAvaLib.some(function (e) { return e.src === stored || sameAva(e.src, val); })) {
            st.meAvaLib.unshift({ src: stored, who: 'me' });
            if (st.meAvaLib.length > LIB_MAX) st.meAvaLib.length = LIB_MAX;
          }
        }
        st.meAvatar = val;
      } else {
        if (val && !opts.pool) {
          const stored = storedAvaFor(val, card.avaLib);
          if (stored && !card.avaLib.some(function (e) { return e.src === stored || sameAva(e.src, val); })) {
            card.avaLib.unshift({ src: stored, who: 'peer' });
            if (card.avaLib.length > LIB_MAX) card.avaLib.length = LIB_MAX;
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
      if (who === 'me') st.meAvaLib = nextLib.slice(0, LIB_MAX);
      else card.avaLib = nextLib.slice(0, LIB_MAX);
      syncLegacy(st);
      if (!S.saveRaw(STYLE_KEY, st)) return false;
      if (!opts.silent) emit(ctx, '');
      return true;
    };
    ID.pickAvatar = function (ctx, who, cid) {
      const v = ID.get(ctx, cid);
      if (who === 'me') {
        const cur = v.meAvatar;
        const pool = (v.myAvaLib || []).filter(function (e) { return e.src && !isAvaRef(e.src) && validImg(e.src, 1600000) && e.src !== cur; });
        return pool.length ? pool[Math.floor(Math.random() * pool.length)].src : '';
      }
      const cur = v.peerAvatar;
      const pool = (v.contactAvaLib || []).filter(function (e) { return e.src && !isAvaRef(e.src) && validImg(e.src, 1600000) && e.src !== cur; });
      return pool.length ? pool[Math.floor(Math.random() * pool.length)].src : '';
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

  /* 所有视图（桌面 / 聊天 iframe / 手机 iframe）都引了 store.js：
     一进来就把媒体库读进内存并迁移旧大图，身份库里的 mref 头像才拿得到地址。 */
  try { S.media.boot(); } catch (e) {}
})();
