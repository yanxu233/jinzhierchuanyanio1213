/* yanio · 全站 IndexedDB 存储层
   把原先分散在 localStorage 的 yanio.* 数据迁到 IndexedDB `yanio-state`（kv 仓库），
   然后用内存缓存 + 同步 Storage 外观接管 window.localStorage：
   - 启动时先把 IndexedDB 全量读进内存；旧 localStorage 的数据首次启动自动迁入并清理；
   - 读全部走内存仍然同步；写先改内存，再按批次原子写入 IndexedDB（durability: strict）；
   - 多标签页 / iframe 用 BroadcastChannel 同步并派发 storage 事件，保持原有监听器有效；
   - IndexedDB 不可用、打开超时或迁移失败时原样退回 localStorage，不丢数据。
   入口 HTML 里的其它脚本统一延迟到 window.YanioStorage.ready 后再按原顺序执行。 */
(function () {
  'use strict';
  var DB_NAME = 'yanio-state';
  var STORE = 'kv';
  var CHANNEL = 'yanio-state-sync';
  var READY_TIMEOUT = 8000;
  /* 旧版聊天记录写不下 localStorage 时会整份落到 yanio-chat，并删掉 localStorage 那份。
     迁到 yanio-state 时要把它一起收编，否则升级后聊天会显示成空。 */
  var CHAT_KEY = 'yanio.chat.v1';
  var LEGACY_CHAT_DB = 'yanio-chat';
  var LEGACY_CHAT_STORE = 'kv';
  var LEGACY_CHAT_REC = 'doc';
  /* 内部元数据 / 原生写前日志：不以 yanio. 开头，不会出现在应用可见的 localStorage 里。
     - META_KEY 存在 yanio-state 中：记录每个业务键最近一次成功落 IndexedDB 的时间戳；
     - WAL_PREFIX 存在原生 localStorage：每次写入先同步记一条待落盘快照，IDB 落盘成功后删除；
       iOS 把 PWA 挂起 / 杀掉导致异步事务没写完时，下次启动能用它恢复最新数据；
     - NATIVE_TS_KEY 存在原生 localStorage：IDB 不可用退回原生模式时记录每个键的写入时间。 */
  var META_KEY = '__yanio_store_meta';
  var WAL_PREFIX = '__yanio_wal:';
  var NATIVE_TS_KEY = '__yanio_native_ts';
  /* 单条写前日志上限：聊天存档 / 动态资料 / 雪迹等大值同步写进原生 localStorage 会
     卡主线程并很快顶满同源配额（之前导致后续小键 WAL 也写不进、退出后被回滚）。
     大值平时只走 IndexedDB 事务，切后台 / 关页面时再补一份 WAL 兜底。 */
  var WAL_MAX_CHARS = 120000;
  /* 单次 IndexedDB 事务最多携带的字符数，避免几十 MB 一批导致手机端事务失败 / 卡死 */
  var TX_MAX_CHARS = 1500000;
  var TX_TIMEOUT = 15000;
  var nativeLS = null;
  try { nativeLS = window.localStorage; } catch (e) {}
  var mem = new Map();
  var memKeysCache = null;
  var db = null;
  var mode = 'pending';
  var finished = false;
  var tabId = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  var channel = null;
  var pending = new Map();
  var pendingTs = new Map();
  var meta = { v: 1, ts: {} };
  var lastStamp = 0;
  var nativeTsHooked = false;
  var flushing = false;
  var inflightBatch = null;
  var inflightTs = null;
  var flushWaiters = [];
  var cycleFailed = false;
  var bulkDepth = 0;
  var failNotifiedAt = 0;
  var readyTimer = null;
  /* 每个键的本地变更版本号：写入 / 删除 / 跨页同步改值时递增，
     供页面缓存判断「原始串有没有变」，避免反复 JSON.parse 整份大存档。 */
  var keyRevs = new Map();
  var revSeq = 0;
  function bumpKeyRev(key) {
    revSeq++;
    if (key == null) { keyRevs.clear(); return; }
    keyRevs.set(String(key), revSeq);
  }

  function nextStamp() {
    var t = Date.now();
    if (t <= lastStamp) t = lastStamp + 1;
    lastStamp = t;
    return t;
  }
  function isYanioKey(key) {
    return typeof key === 'string' && key.indexOf('yanio.') === 0;
  }
  function walKeyFor(key) { return WAL_PREFIX + encodeURIComponent(String(key)); }
  function writeWal(key, value, ts, force) {
    if (!nativeLS) return false;
    if (!isYanioKey(key)) return false;
    var s = value == null ? null : String(value);
    if (!force && s != null && s.length > WAL_MAX_CHARS) return false;
    try {
      nativeLS.setItem(walKeyFor(key), JSON.stringify({ t: ts, v: s }));
      return true;
    } catch (e) {
      /* 原生 localStorage 配额不足时不阻塞内存 / IDB 写入；IDB 正常时不影响保存 */
      return false;
    }
  }
  function flushWalForUnflushed() {
    /* 离开页面 / 切后台：把还没落盘的大值也同步补一份 WAL，尽量降低被系统杀掉时丢数据的概率 */
    try {
      if (inflightBatch && inflightBatch.length) {
        inflightBatch.forEach(function (entry) {
          var k = entry[0];
          if (!isYanioKey(k)) return;
          var t = inflightTs && inflightTs[k] ? inflightTs[k] : nextStamp();
          writeWal(k, entry[1], t, true);
        });
      }
      if (pending.size) {
        pending.forEach(function (v, k) {
          if (!isYanioKey(k)) return;
          writeWal(k, v, pendingTs.get(k) || nextStamp(), true);
        });
      }
    } catch (e) {}
  }
  function readNativeTs() {
    var out = {};
    if (!nativeLS) return out;
    try {
      var raw = nativeLS.getItem(NATIVE_TS_KEY);
      if (!raw) return out;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (k) {
          var n = Number(parsed[k]);
          if (isFinite(n) && n > 0) out[String(k)] = n;
        });
      }
    } catch (e) {}
    return out;
  }
  function markNativeTs(keys, tsMap) {
    if (!nativeLS || !keys || !keys.length) return;
    try {
      var map = readNativeTs();
      keys.forEach(function (k) {
        if (!isYanioKey(k)) return;
        var t = tsMap && tsMap[k] ? Number(tsMap[k]) : 0;
        if (!(t > 0)) t = nextStamp();
        if (!(map[k] > t)) map[k] = t;
      });
      nativeLS.setItem(NATIVE_TS_KEY, JSON.stringify(map));
    } catch (e) {}
  }
  function dropWal(key, ts) {
    if (!nativeLS) return;
    try {
      var k = walKeyFor(key);
      var raw = nativeLS.getItem(k);
      if (!raw) return;
      var rec = null;
      try { rec = JSON.parse(raw); } catch (e) { rec = null; }
      /* 只删这次真正落盘的那一条：期间若同一键又更新过（t 更大），保留给下次启动恢复 */
      if (!rec || !ts || Number(rec.t || 0) <= ts) nativeLS.removeItem(k);
    } catch (e) {
      try { nativeLS.removeItem(walKeyFor(key)); } catch (e2) {}
    }
  }
  /* 粗略取一份 JSON 里最大的毫秒级时间戳（用于旧版没有元数据时判断 IDB / 原生哪份更新） */
  function freshnessOf(raw) {
    if (typeof raw !== 'string' || raw.length < 4) return 0;
    var max = 0;
    try {
      var obj = JSON.parse(raw);
      (function walk(node, depth) {
        if (node == null || depth > 8) return;
        var t = typeof node;
        if (t === 'number') {
          if (isFinite(node) && node > 1e12 && node < 1e14 && node > max) max = node;
          return;
        }
        if (t !== 'object') return;
        if (Array.isArray(node)) {
          for (var i = 0; i < node.length; i++) walk(node[i], depth + 1);
          return;
        }
        var ks = Object.keys(node);
        for (var j = 0; j < ks.length; j++) walk(node[ks[j]], depth + 1);
      })(obj, 0);
    } catch (e) {}
    return max;
  }

  window.YanioStorage = {
    ready: null,
    mode: function () { return mode; },
    dbName: DB_NAME,
    /* 仅在 IndexedDB 内存 shim 生效时提供键版本号；退回原生模式返回 null，调用方走字符串指纹。 */
    rev: function (key) {
      if (mode !== 'idb') return null;
      key = String(key);
      return keyRevs.has(key) ? keyRevs.get(key) : 0;
    },
    /* 原生 localStorage 里的写前日志（临时副本）占用：只做诊断展示，不暴露业务键 */
    walStats: function () {
      var count = 0, bytes = 0;
      if (nativeLS) {
        try {
          for (var i = 0; i < nativeLS.length; i++) {
            var k = nativeLS.key(i);
            if (k && k.indexOf(WAL_PREFIX) === 0) {
              count++;
              bytes += (k.length + (nativeLS.getItem(k) || '').length) * 2;
            }
          }
        } catch (e) {}
      }
      return { count: count, bytes: bytes };
    },
    flush: function () {
      if (mode !== 'idb') return Promise.resolve(mode === 'native');
      return new Promise(function (resolve) {
        flushWaiters.push(resolve);
        if (!flushing && !pending.size) resolveWaiters();
        else if (!flushing) runFlush();
      });
    },
    /* 批量写入（导入备份 / 清空）：期间不逐键同步写 WAL、不逐键广播，
       全部写完后一次性 flush，避免大备份在手机上卡死或把 WAL 配额顶满。 */
    bulkBegin: function () { bulkDepth++; },
    bulkEnd: function () {
      if (bulkDepth > 0) bulkDepth--;
      if (bulkDepth > 0) return;
      if (pending.size && !flushing) Promise.resolve().then(function () { runFlush(); });
      /* 让其它 iframe / 标签页重新加载，避免它们拿旧内存快照覆盖刚导入的数据 */
      try {
        var reloadMsg = { id: tabId + ':' + (++syncSeq), tab: tabId, reload: true };
        if (channel) {
          channel.postMessage(reloadMsg);
        } else {
          if (window.parent && window.parent !== window) window.parent.postMessage({ __yanioSync: 1, d: reloadMsg }, '*');
          var frames = document.querySelectorAll('iframe');
          for (var i = 0; i < frames.length; i++) {
            try { frames[i].contentWindow.postMessage({ __yanioSync: 1, d: reloadMsg }, '*'); } catch (e2) {}
          }
        }
      } catch (e) {}
      try { notifyLocalWrite(null); } catch (e) {}
    }
  };

  function notifyFail(msg) {
    var now = Date.now();
    if (now - failNotifiedAt < 3000) return;
    failNotifiedAt = now;
    try {
      if (window.Y && Y.util && typeof Y.util.saveFail === 'function') Y.util.saveFail(msg);
    } catch (e) {}
    try { console.warn('[yanio-storage] ' + msg); } catch (e) {}
  }

  function resolveWaiters() {
    if (flushing || pending.size) return;
    var list = flushWaiters;
    flushWaiters = [];
    var ok = !cycleFailed;
    cycleFailed = false;
    list.forEach(function (fn) { try { fn(ok); } catch (e) {} });
  }

  function openDB() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { return resolve(null); }
      var done = false;
      var timer = setTimeout(function () { finish(null); }, 7000);
      function finish(v) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(v);
      }
      req.onupgradeneeded = function () {
        try {
          var d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
        } catch (e) {}
      };
      req.onsuccess = function () { finish(req.result); };
      req.onerror = function () { finish(null); };
      req.onblocked = function () { finish(null); };
    });
  }

  function readAll(database) {
    return new Promise(function (resolve) {
      try {
        var tx = database.transaction(STORE, 'readonly');
        var store = tx.objectStore(STORE);
        var out = new Map();
        var req = store.openCursor();
        req.onsuccess = function () {
          var cur = req.result;
          if (cur) {
            out.set(String(cur.key), String(cur.value));
            try { cur.continue(); } catch (e) { resolve(out); }
          } else resolve(out);
        };
        req.onerror = function () { resolve(null); };
        tx.onabort = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  function makeTx(database, modeName) {
    try { return database.transaction(STORE, modeName, { durability: 'strict' }); }
    catch (e) { return database.transaction(STORE, modeName); }
  }

  function openLegacyChat() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      var req;
      try { req = indexedDB.open(LEGACY_CHAT_DB); } catch (e) { return resolve(null); }
      var settled = false;
      var timer = setTimeout(function () {
        /* iOS 存储繁忙时旧库探测不能把整次启动拖到 8 秒超时（会退回空的原生存储） */
        try { if (req.result && req.result.close) req.result.close(); } catch (e) {}
        done(null);
      }, 1800);
      function done(v) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(v);
      }
      req.onupgradeneeded = function () {
        /* 旧库不存在：不新建，中止这次建库并视为没有旧数据 */
        try { if (req.result && req.result.close) req.result.close(); } catch (e) {}
        try { if (req.transaction) req.transaction.abort(); } catch (e) {}
        done(null);
      };
      req.onsuccess = function () { done(req.result); };
      req.onerror = function () { done(null); };
      req.onblocked = function () { done(null); };
    });
  }

  function readLegacyChat() {
    return openLegacyChat().then(function (database) {
      if (!database) return null;
      return new Promise(function (resolve) {
        var closed = false;
        var timer = setTimeout(function () { done(null); }, 1800);
        function done(v) {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          try { database.close(); } catch (e) {}
          resolve(v);
        }
        try {
          if (!database.objectStoreNames.contains(LEGACY_CHAT_STORE)) return done(null);
          var tx = database.transaction(LEGACY_CHAT_STORE, 'readonly');
          var req = tx.objectStore(LEGACY_CHAT_STORE).get(LEGACY_CHAT_REC);
          req.onsuccess = function () {
            done(typeof req.result === 'string' && req.result ? req.result : null);
          };
          req.onerror = function () { done(null); };
          tx.onabort = function () { done(null); };
        } catch (e) { done(null); }
      });
    });
  }

  function clearLegacyChat() {
    return openLegacyChat().then(function (database) {
      if (!database) return false;
      return new Promise(function (resolve) {
        try {
          if (!database.objectStoreNames.contains(LEGACY_CHAT_STORE)) {
            try { database.close(); } catch (e) {}
            return resolve(false);
          }
          var tx = database.transaction(LEGACY_CHAT_STORE, 'readwrite');
          tx.objectStore(LEGACY_CHAT_STORE).delete(LEGACY_CHAT_REC);
          tx.oncomplete = function () { try { database.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { database.close(); } catch (e) {} resolve(false); };
          tx.onabort = function () { try { database.close(); } catch (e) {} resolve(false); };
        } catch (e) { try { database.close(); } catch (e2) {} resolve(false); }
      });
    });
  }

  function parseChatDoc(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    try {
      var d = JSON.parse(raw);
      return d && typeof d === 'object' && Array.isArray(d.messages) ? d : null;
    } catch (e) { return null; }
  }

  function chatDocTime(d) {
    var max = 0;
    if (!d || !Array.isArray(d.messages)) return max;
    for (var i = 0; i < d.messages.length; i++) {
      var t = Number(d.messages[i] && d.messages[i].at);
      if (isFinite(t) && t > max) max = t;
    }
    return max;
  }

  function chatMsgKey(m) {
    if (!m || typeof m !== 'object') return '';
    if (m.id != null) return 'id:' + String(m.id);
    return 'm:' + String(m.from || '') + '|' + String(m.kind || '') + '|' +
      String(m.text || '') + '|' + String(m.at || '');
  }

  /* 合并两份聊天文档：以时间较新的为骨架，消息按 id 合并去重，
     旧消息保留在前、新消息接在后，profile / meta 两边的字段互补。 */
  function mergeChatRaw(prevRaw, legacyRaw) {
    var legacy = parseChatDoc(legacyRaw);
    if (!legacy) return null;
    var prev = parseChatDoc(prevRaw);
    if (!prev) return legacyRaw;
    var base = chatDocTime(prev) > chatDocTime(legacy) ? prev : legacy;
    var other = base === prev ? legacy : prev;
    var first = base === prev ? legacy : prev;
    var second = base === prev ? prev : legacy;
    var seen = {};
    var out = [];
    function push(list, prefer) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        var k = chatMsgKey(m);
        if (!k) continue;
        if (seen[k] != null) {
          if (prefer) out[seen[k]] = m;
          continue;
        }
        seen[k] = out.length;
        out.push(m);
      }
    }
    push(first.messages, false);
    push(second.messages, true);
    var merged = {};
    var k;
    for (k in other) {
      if (!Object.prototype.hasOwnProperty.call(other, k) || k === 'messages') continue;
      if (k === 'profile' || k === 'meta') continue;
      merged[k] = other[k];
    }
    for (k in base) {
      if (!Object.prototype.hasOwnProperty.call(base, k) || k === 'messages') continue;
      if (k === 'profile' || k === 'meta') continue;
      merged[k] = base[k];
    }
    ['profile', 'meta'].forEach(function (name) {
      var o = other[name] && typeof other[name] === 'object' && !Array.isArray(other[name]) ? other[name] : {};
      var b = base[name] && typeof base[name] === 'object' && !Array.isArray(base[name]) ? base[name] : {};
      var m = {};
      var p;
      for (p in o) {
        if (Object.prototype.hasOwnProperty.call(o, p) && o[p] !== undefined && o[p] !== null) m[p] = o[p];
      }
      for (p in b) {
        if (Object.prototype.hasOwnProperty.call(b, p) && b[p] !== undefined && b[p] !== null) m[p] = b[p];
      }
      merged[name] = m;
    });
    merged.messages = out;
    return JSON.stringify(merged);
  }

  function applyBatch(database, batch) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = null;
      var tx = null;
      function finish(ok) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        resolve(ok);
      }
      try {
        tx = makeTx(database, 'readwrite');
        var store = tx.objectStore(STORE);
        batch.forEach(function (entry) {
          if (entry[1] == null) store.delete(entry[0]);
          else store.put(entry[1], entry[0]);
        });
        tx.oncomplete = function () { finish(true); };
        tx.onerror = function () { finish(false); };
        tx.onabort = function () { finish(false); };
        /* 手机切后台 / 连接异常时事务可能既不完成也不报错，卡住会让之后所有写入一直排队 */
        timer = setTimeout(function () {
          try { if (tx) tx.abort(); } catch (e) {}
          finish(false);
        }, TX_TIMEOUT);
      } catch (e) { finish(false); }
    });
  }

  function collectNative() {
    var out = [];
    if (!nativeLS) return out;
    try {
      for (var i = 0; i < nativeLS.length; i++) {
        var k = nativeLS.key(i);
        if (k == null) continue;
        var v = nativeLS.getItem(k);
        if (v != null) out.push([String(k), String(v)]);
      }
    } catch (e) {}
    return out;
  }

  function cleanupNative(stored, entries, walApplied) {
    if (!nativeLS) return;
    entries.forEach(function (entry) {
      /* 只清本站 yanio.* 键：GitHub Pages 同一个用户名下的所有站点共用同源
         localStorage，旧逻辑把别站 / 旧版的键也吞进 yanio-state 再删原生，既撑大
         存储又可能弄丢别的页面数据。
         本站键已经按最新版本合并进 yanio-state（包括旧版留在原生里的较新副本），
         这里统一清掉原生副本，避免下次启动再拿旧值来比较。 */
      if (String(entry[0]).indexOf('yanio.') !== 0) return;
      try { nativeLS.removeItem(entry[0]); } catch (e) {}
    });
    if (walApplied && walApplied.length) {
      walApplied.forEach(function (it) {
        if (it && it.key) dropWal(it.key, it.ts);
      });
    }
    try { nativeLS.removeItem(NATIVE_TS_KEY); } catch (e) {}
  }

  function fallbackNative(batch, tsMap) {
    if (!nativeLS) {
      notifyFail('本地存储不可用，这次改动没保存上');
      return false;
    }
    var failed = false;
    var written = [];
    var wmap = {};
    batch.forEach(function (entry) {
      try {
        if (entry[1] == null) nativeLS.removeItem(entry[0]);
        else nativeLS.setItem(entry[0], entry[1]);
        written.push(entry[0]);
        if (tsMap && tsMap[entry[0]]) wmap[entry[0]] = tsMap[entry[0]];
      } catch (e) { failed = true; }
    });
    /* 记下原生这份的时间戳：下次启动 hydrate 时才能确定它比 IDB 里的旧值新 */
    if (written.length) markNativeTs(written, wmap);
    if (failed) notifyFail('IndexedDB 写入失败，数据没能完整保存；请检查浏览器存储空间');
    return !failed;
  }

  function splitBatchForTx(batch) {
    var chunks = [];
    var cur = [];
    var chars = 0;
    batch.forEach(function (entry) {
      var v = entry[1];
      var len = (v == null ? 64 : String(v).length) + 64;
      if (cur.length && (chars + len > TX_MAX_CHARS || cur.length >= 120)) {
        chunks.push(cur);
        cur = [];
        chars = 0;
      }
      cur.push(entry);
      chars += len;
    });
    if (cur.length) chunks.push(cur);
    return chunks;
  }

  function runFlush() {
    if (mode !== 'idb' || !db || flushing) return;
    if (!pending.size) { resolveWaiters(); return; }
    flushing = true;
    var batch = Array.from(pending.entries());
    var tsMap = {};
    batch.forEach(function (entry) {
      var k = entry[0];
      if (pendingTs.has(k)) tsMap[k] = pendingTs.get(k);
    });
    pending.clear();
    batch.forEach(function (entry) { pendingTs.delete(entry[0]); });
    var nextTs = {};
    var curTs = (meta && meta.ts && typeof meta.ts === 'object') ? meta.ts : {};
    Object.keys(curTs).forEach(function (k) { nextTs[k] = curTs[k]; });
    Object.keys(tsMap).forEach(function (k) { nextTs[k] = tsMap[k]; });
    inflightBatch = batch;
    inflightTs = tsMap;
    var chunks = splitBatchForTx(batch);
    if (!chunks.length) chunks.push([]);
    chunks[chunks.length - 1].push([META_KEY, JSON.stringify({ v: 1, ts: nextTs })]);
    function applyChunkWithRetry(records) {
      return applyBatch(db, records).then(function (ok) {
        if (ok) return true;
        /* iOS / 安卓挂起后 IDB 连接可能已经失效：关掉重开再试一次 */
        var old = db;
        try { if (old && typeof old.close === 'function') old.close(); } catch (e) {}
        db = null;
        return openDB().then(function (ndb) {
          if (!ndb) return false;
          db = ndb;
          return applyBatch(db, records);
        }, function () { return false; });
      });
    }
    function applyAllChunks() {
      var idx = 0;
      function step() {
        if (idx >= chunks.length) return Promise.resolve(true);
        return applyChunkWithRetry(chunks[idx]).then(function (ok) {
          if (!ok) return false;
          idx++;
          return step();
        });
      }
      return step();
    }
    function settle(ok) {
      if (ok) {
        /* 合并期间其它帧广播来的时间戳，别把 meta.ts 覆盖回旧快照 */
        var merged = {};
        var latest = (meta && meta.ts && typeof meta.ts === 'object') ? meta.ts : {};
        Object.keys(nextTs).forEach(function (k) { merged[k] = nextTs[k]; });
        Object.keys(latest).forEach(function (k) {
          if (!(merged[k] > latest[k])) merged[k] = latest[k];
        });
        meta = { v: 1, ts: merged };
        batch.forEach(function (entry) {
          var k = entry[0];
          dropWal(k, tsMap[k] || 0);
        });
      } else {
        cycleFailed = true;
        /* 写前日志留在原生 localStorage，下次启动按时间戳合并回 yanio-state */
        fallbackNative(batch, tsMap);
      }
      inflightBatch = null;
      inflightTs = null;
      flushing = false;
      if (pending.size) runFlush();
      else resolveWaiters();
    }
    applyAllChunks().then(settle, function () { settle(false); });
  }

  function enqueue(key, value) {
    pending.set(key, value);
    if (!flushing) Promise.resolve().then(function () { runFlush(); });
  }

  var syncSeq = 0;
  var seenSync = Object.create(null);
  var seenCount = 0;

  /* 同一个窗口里写 localStorage 不会触发原生 storage 事件；补一个本地事件，
     给媒体库空闲回收之类的本站逻辑用（只广播本站事件，不冒充 storage）。 */
  function notifyLocalWrite(key) {
    try {
      window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: key } }));
    } catch (e) {}
  }

  function broadcast(key, oldValue, newValue, isClear, ts, quiet) {
    if (!channel) return;
    try {
      channel.postMessage({ id: tabId + ':' + (++syncSeq), tab: tabId, key: key, oldValue: oldValue, newValue: newValue, clear: !!isClear, ts: ts || 0, quiet: !!quiet });
    } catch (e) {}
  }

  function dispatchStorage(key, oldValue, newValue) {
    var ev;
    try {
      ev = new StorageEvent('storage', { key: key, oldValue: oldValue, newValue: newValue, url: location.href });
    } catch (e) {
      try {
        ev = document.createEvent('StorageEvent');
        ev.initStorageEvent('storage', false, false, key, oldValue, newValue, location.href, null);
      } catch (e2) { return; }
    }
    try { window.dispatchEvent(ev); } catch (e) {}
  }

  function applyRemote(d) {
    if (!d || d.tab === tabId) return;
    /* 转发可能让同一条变更经父 / 子两条路径到达；按消息 id 去重，避免重复派发 storage 事件 */
    if (d.id) {
      if (seenSync[d.id]) return;
      seenSync[d.id] = 1;
      if (++seenCount > 240) { seenSync = Object.create(null); seenCount = 1; seenSync[d.id] = 1; }
    }
    if (d.reload) {
      try { location.reload(); } catch (e) {}
      return;
    }
    if (d.clear) {
      pending.forEach(function (v, k) {
        try { dropWal(k, pendingTs.get(k) || 0); } catch (e) {}
      });
      mem.forEach(function (v, k) { bumpKeyRev(k); });
      mem.clear();
      memKeysCache = null;
      pending.clear();
      pendingTs.clear();
      dispatchStorage(null, null, null);
      return;
    }
    if (d.key == null) return;
    var key = String(d.key);
    var rts = Number(d.ts) || 0;
    var localPendingTs = pending.has(key) ? (Number(pendingTs.get(key)) || 0) : 0;
    /* 本地还有没落盘的更新：比远端新就保留本地（稍后广播 / 落盘），比远端旧就丢弃本地旧值 */
    if (localPendingTs) {
      if (!rts || localPendingTs >= rts) return;
      pending.delete(key);
      pendingTs.delete(key);
      dropWal(key, localPendingTs);
    }
    var knownTs = Number(meta && meta.ts && meta.ts[key]) || 0;
    /* 不按 meta.ts 拒绝远端更新：系统时钟被回拨时旧时间戳会让之后的同步全部被吞；
       只保留「本地有更新的待落盘写入」这一层保护。 */
    if (rts && rts >= knownTs) {
      meta.ts[key] = rts;
    }
    var old = mem.has(key) ? mem.get(key) : null;
    var next = d.newValue == null ? null : String(d.newValue);
    /* quiet（聊天草稿）只同步内存，不推进版本号，避免其它页面缓存失效后重解析整份聊天 */
    if (old !== next && !d.quiet) bumpKeyRev(key);
    if (next == null) { mem.delete(key); memKeysCache = null; }
    else { if (old == null) memKeysCache = null; mem.set(key, next); }
    /* quiet 写入（例如聊天草稿）只同步内存，不触发其它窗口的 storage 监听大解析 */
    if (!d.quiet) dispatchStorage(key, old, next);
  }

  /* 老 Safari（iOS 15 及更早）/ 旧 WebView 没有 BroadcastChannel：
     改用 postMessage 在父子 iframe 之间转发同一份变更，
     保证桌面 ↔ 聊天 ↔ 查手机（及其里嵌的聊天）仍能即时同步。 */
  function setupFrameBridge() {
    channel = {
      postMessage: function (msg) {
        var pack = { __yanioSync: 1, d: msg };
        try { if (window.parent && window.parent !== window) window.parent.postMessage(pack, '*'); } catch (e) {}
        var frames = document.querySelectorAll('iframe');
        for (var i = 0; i < frames.length; i++) {
          try { frames[i].contentWindow.postMessage(pack, '*'); } catch (e2) {}
        }
      }
    };
    window.addEventListener('message', function (e) {
      var pack = e && e.data;
      if (!pack || pack.__yanioSync !== 1 || !pack.d) return;
      applyRemote(pack.d);
      /* 继续转发给其它帧（父 / 子），但不发回来源，避免来回弹 */
      if (window.parent && window.parent !== window && window.parent !== e.source) {
        try { window.parent.postMessage(pack, '*'); } catch (err) {}
      }
      var frames = document.querySelectorAll('iframe');
      for (var i = 0; i < frames.length; i++) {
        try {
          if (frames[i].contentWindow !== e.source) frames[i].contentWindow.postMessage(pack, '*');
        } catch (err) {}
      }
    });
  }

  function setupChannel() {
    try {
      if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(CHANNEL);
    } catch (e) { channel = null; }
    if (channel) {
      channel.onmessage = function (ev) { applyRemote(ev && ev.data); };
      return;
    }
    setupFrameBridge();
  }

  function installShim(initial) {
    mem = initial;
    memKeysCache = null;
    const keysList = function () {
      if (!memKeysCache) memKeysCache = Array.from(mem.keys());
      return memKeysCache;
    };
    function writeKey(key, value, quiet) {
      key = String(key);
      value = String(value);
      const old = mem.has(key) ? mem.get(key) : null;
      if (old === value) return;
      if (!quiet) bumpKeyRev(key);
      const ts = nextStamp();
      if (old == null) memKeysCache = null;
      mem.set(key, value);
      pending.set(key, value);
      pendingTs.set(key, ts);
      if (!bulkDepth) {
        writeWal(key, value, ts);
        broadcast(key, old, value, false, ts, !!quiet);
        if (!quiet) notifyLocalWrite(key);
      }
      if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
    }
    const shim = {
      get length() { return mem.size; },
      key: function (index) {
        const i = Number(index);
        if (!isFinite(i) || i < 0) return null;
        const list = keysList();
        return i < list.length ? list[i] : null;
      },
      getItem: function (key) {
        key = String(key);
        return mem.has(key) ? mem.get(key) : null;
      },
      setItem: function (key, value) { writeKey(key, value, false); },
      removeItem: function (key) {
        key = String(key);
        if (!mem.has(key)) return;
        const old = mem.get(key);
        const ts = nextStamp();
        bumpKeyRev(key);
        mem.delete(key);
        memKeysCache = null;
        pending.set(key, null);
        pendingTs.set(key, ts);
        if (!bulkDepth) {
          writeWal(key, null, ts);
          broadcast(key, old, null, false, ts);
          notifyLocalWrite(key);
        }
        if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
      },
      clear: function () {
        if (!mem.size) return;
        const keys = Array.from(mem.keys());
        const ts = nextStamp();
        keys.forEach(function (k) { bumpKeyRev(k); });
        mem.clear();
        memKeysCache = null;
        keys.forEach(function (k) {
          pending.set(k, null);
          pendingTs.set(k, ts);
          if (!bulkDepth) writeWal(k, null, ts);
        });
        if (!bulkDepth) {
          broadcast(null, null, null, true);
          notifyLocalWrite(null);
        }
        if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
      }
    };
    try {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        enumerable: true,
        get: function () { return shim; }
      });
    } catch (e) {
      try {
        Object.defineProperty(Window.prototype, 'localStorage', {
          configurable: true,
          get: function () { return shim; }
        });
      } catch (e2) { return false; }
    }
    try { if (window.localStorage !== shim) return false; } catch (e) { return false; }
    window.YanioStorage.shim = shim;
    /* 安静写入：同步内存 / 落 IDB / 同步其它窗口内存，但不派发 storage 事件，
       用于聊天草稿这类高频、其它页面无需重解析整份聊天记录的小改动。 */
    window.YanioStorage.setItemQuiet = function (key, value) {
      try { writeKey(key, value, true); } catch (e) {}
    };
    return true;
  }

  function hydrate() {
    return openDB().then(function (database) {
      if (!database || finished) return false;
      db = database;
      return readAll(database).then(function (stored) {
        if (!stored || finished) return false;
        /* 取出上次成功落盘的键时间戳（不暴露给应用） */
        var loadMeta = { v: 1, ts: {} };
        if (stored.has(META_KEY)) {
          try {
            var parsedMeta = JSON.parse(String(stored.get(META_KEY) || '{}'));
            if (parsedMeta && typeof parsedMeta === 'object' && parsedMeta.ts && typeof parsedMeta.ts === 'object') {
              Object.keys(parsedMeta.ts).forEach(function (k) {
                var n = Number(parsedMeta.ts[k]);
                if (isFinite(n) && n > 0) loadMeta.ts[String(k)] = n;
              });
            }
          } catch (e) {}
          stored.delete(META_KEY);
        }
        /* 旧版本把同源其它页面的非 yanio.* 键也迁进了 yanio-state（诊断里变成几千项 / 十几 MB）：
           启动时清出本站内存与 yanio-state；能放回原生 localStorage 的尽量放回，别的页面还能接着用 */
        var foreignDeletes = [];
        var foreignKeys = [];
        stored.forEach(function (v, k) {
          if (k.indexOf('yanio.') === 0 || k.indexOf('__') === 0) return;
          foreignKeys.push(k);
        });
        var metaHadForeign = false;
        if (foreignKeys.length) {
          /* 按体积从小到大尝试放回原生 localStorage；总量限 40 万字符（约 0.8MB），
             给本站 WAL / 写入失败兜底留足原生配额，别把同源 localStorage 又塞满 */
          var restoreBudget = 400000;
          foreignKeys.sort(function (a, b) {
            return String(stored.get(a) || '').length - String(stored.get(b) || '').length;
          });
          foreignKeys.forEach(function (k) {
            var v = stored.get(k);
            stored.delete(k);
            foreignDeletes.push([k, null]);
            if (loadMeta.ts[k] != null) { delete loadMeta.ts[k]; metaHadForeign = true; }
            if (nativeLS && v != null) {
              try {
                if (nativeLS.getItem(k) == null && v.length <= restoreBudget) {
                  nativeLS.setItem(k, v);
                  restoreBudget -= v.length;
                }
              } catch (e) {}
            }
          });
        }
        return readLegacyChat().then(function (legacyChat) {
          if (finished) return false;
          var nativeEntries = collectNative();
          var nativeChat = null;
          nativeEntries.forEach(function (entry) {
            if (entry[0] === CHAT_KEY) nativeChat = entry[1];
          });
          var writes = foreignDeletes.slice();
          var metaDirty = metaHadForeign;
          var walApplied = [];
          /* 1) 先回放上次会话留下的写前日志：它们是同步记下的最新值，
                即使 iOS 把页面杀掉时 IndexedDB 事务还没提交，也能在这里补回来。 */
          if (nativeLS) {
            var walKeys = [];
            try {
              for (var wi = 0; wi < nativeLS.length; wi++) {
                var wk = nativeLS.key(wi);
                if (wk && wk.indexOf(WAL_PREFIX) === 0) walKeys.push(wk);
              }
            } catch (e) {}
            walKeys.forEach(function (wk) {
              var key = '';
              try { key = decodeURIComponent(wk.slice(WAL_PREFIX.length)); }
              catch (e) { key = wk.slice(WAL_PREFIX.length); }
              if (!key) { try { nativeLS.removeItem(wk); } catch (e) {} return; }
              /* 只回放本站键；别的页面 / 旧版残留的 WAL 直接清掉 */
              if (!isYanioKey(key)) { try { nativeLS.removeItem(wk); } catch (e) {} return; }
              var rec = null;
              try { rec = JSON.parse(nativeLS.getItem(wk) || 'null'); } catch (e) { rec = null; }
              if (!rec || typeof rec !== 'object') {
                try { nativeLS.removeItem(wk); } catch (e) {}
                return;
              }
              var t = Number(rec.t) || 0;
              var curT = Number(loadMeta.ts[key]) || 0;
              if (t > 0 && t >= curT) {
                var val = rec.v == null ? null : String(rec.v);
                if (val == null) stored.delete(key);
                else stored.set(key, val);
                loadMeta.ts[key] = t;
                metaDirty = true;
                writes.push([key, val]);
              }
              walApplied.push({ key: key, ts: t });
            });
          }
          var legacyMerged = false;
          if (legacyChat) {
            var prevChat = stored.has(CHAT_KEY) ? stored.get(CHAT_KEY) : nativeChat;
            var mergedChat = mergeChatRaw(prevChat, legacyChat);
            if (mergedChat) {
              stored.set(CHAT_KEY, mergedChat);
              writes.push([CHAT_KEY, mergedChat]);
              legacyMerged = true;
              if (!loadMeta.ts[CHAT_KEY]) { loadMeta.ts[CHAT_KEY] = Date.now(); metaDirty = true; }
            }
          }
          /* 原生模式 / 写入失败兜底时记录的键时间戳 */
          var nativeTs = {};
          if (nativeLS) {
            try {
              var ntsRaw = nativeLS.getItem(NATIVE_TS_KEY);
              if (ntsRaw) {
                var nts = JSON.parse(ntsRaw);
                if (nts && typeof nts === 'object') {
                  Object.keys(nts).forEach(function (k) {
                    var n = Number(nts[k]);
                    if (isFinite(n) && n > 0) nativeTs[String(k)] = n;
                  });
                }
              }
            } catch (e) {}
          }
          /* 2) 合并原生 localStorage 里的本站键：按时间戳取新；旧版没时间戳时用内容里的
                最新毫秒时间辅助判断，仍判断不出时优先保留原生（更可能是上次退回原生模式
                或写入失败兜底的新数据）。这样旧版留在原生里的较新记录也能救回来。 */
          nativeEntries.forEach(function (entry) {
            /* 只接管本站键；别的 GitHub Pages 项目或更早版本留下的非 yanio.* 键留在原生
               localStorage，不要吸进 yanio-state（否则会在诊断里变成几千项、几十 MB）。 */
            if (String(entry[0]).indexOf('yanio.') !== 0) return;
            var k = entry[0];
            var nv = entry[1];
            var nt = Number(nativeTs[k]) || 0;
            var it = Number(loadMeta.ts[k]) || 0;
            if (!stored.has(k)) {
              /* 这个键被写前日志删除过（或在 IDB 里已删）：只有比删除时间更新的原生写入才恢复，
                 旧的原生副本不能把它又写回来。 */
              var deletedAt = Number(loadMeta.ts[k]) || 0;
              if (deletedAt > 0 && (!nt || nt < deletedAt)) return;
              stored.set(k, nv);
              writes.push([k, nv]);
              loadMeta.ts[k] = nt || Date.now();
              metaDirty = true;
              return;
            }
            var iv = stored.get(k);
            if (iv === nv) return;
            var nativeWins = false;
            if (nt > 0 || it > 0) {
              if (nt > it) nativeWins = true;
              else if (nt === 0 && it > 0) {
                /* 原生这份来自还没记录时间戳的旧版：内容时间明显更新才算它赢 */
                var nfOld = freshnessOf(nv);
                var infOld = freshnessOf(iv);
                if (nfOld > infOld) nativeWins = true;
              }
            } else {
              /* 两边都没有时间戳（首次升级到带合并逻辑的版本）：内容时间新的胜出；
                 都读不出时间时优先原生（旧版退回原生模式 / 写入失败兜底留下的新数据）。 */
              var nf = freshnessOf(nv);
              var inf = freshnessOf(iv);
              nativeWins = nf >= inf;
            }
            if (nativeWins) {
              stored.set(k, nv);
              writes.push([k, nv]);
              loadMeta.ts[k] = nt || Date.now();
              metaDirty = true;
            } else if (!it) {
              loadMeta.ts[k] = Date.now();
              metaDirty = true;
            }
          });
          var prepare;
          if (writes.length || metaDirty) {
            var records = writes.slice();
            records.push([META_KEY, JSON.stringify({ v: 1, ts: loadMeta.ts })]);
            var hchunks = splitBatchForTx(records);
            prepare = (function () {
              var ci = 0;
              function nextChunk() {
                if (ci >= hchunks.length) return Promise.resolve(true);
                return applyBatch(database, hchunks[ci++]).then(function (ok) {
                  if (!ok) return false;
                  return nextChunk();
                });
              }
              return nextChunk();
            })();
          } else {
            prepare = Promise.resolve(true);
          }
          return prepare.then(function (ok) {
            if (!ok || finished) return false;
            meta = { v: 1, ts: loadMeta.ts };
            /* 时钟回拨 / 旧存档时间戳超前时，新写入仍从已知最大时间戳往后递增 */
            try {
              Object.keys(loadMeta.ts).forEach(function (k) {
                var n = Number(loadMeta.ts[k]) || 0;
                if (n > lastStamp && n < 1e14) lastStamp = n;
              });
            } catch (e) {}
            /* 即将装好 shim：从这里起不再允许超时回退成 native，否则会
               「shim 已生效但 mode=native」，后续写入不再落 IndexedDB。 */
            if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
            if (!installShim(stored)) return false;
            cleanupNative(stored, nativeEntries, walApplied);
            if (!legacyMerged) return true;
            /* 旧聊天已并进 yanio-state：清掉原生副本与旧库，留存更早的旧数据 */
            try { if (nativeLS) nativeLS.removeItem(CHAT_KEY); } catch (e) {}
            /* 旧库清理放后台，不阻塞 ready（store.js 在 shim 模式下不再读它） */
            try { clearLegacyChat().then(function () {}, function () {}); } catch (e) {}
            return true;
          });
        });
      });
    });
  }

  var resolveReady;
  window.YanioStorage.ready = new Promise(function (resolve) { resolveReady = resolve; });

  /* 退回原生 localStorage 时也能记录每个键最后一次写入时间：
     下次若 IndexedDB 恢复，hydrate 可以按时间戳把这次会话的新改动合并进去。 */
  function hookNativeTimestamps() {
    if (nativeTsHooked || !nativeLS) return;
    var proto = window.Storage && window.Storage.prototype;
    if (!proto || typeof proto.setItem !== 'function' || typeof proto.removeItem !== 'function') return;
    var rawGet = proto.getItem;
    var rawSet = proto.setItem;
    var rawRemove = proto.removeItem;
    function isNativeLS(self) {
      try { return self === nativeLS; } catch (e) { return false; }
    }
    function markKey(k) {
      k = String(k);
      if (k.indexOf('yanio.') !== 0) return;
      try {
        var raw = rawGet.call(nativeLS, NATIVE_TS_KEY);
        var map = {};
        if (raw) { try { map = JSON.parse(raw) || {}; } catch (e) { map = {}; } }
        if (!map || typeof map !== 'object') map = {};
        map[k] = nextStamp();
        rawSet.call(nativeLS, NATIVE_TS_KEY, JSON.stringify(map));
      } catch (e) {}
    }
    proto.setItem = function (k, v) {
      var r = rawSet.call(this, k, v);
      if (isNativeLS(this)) markKey(k);
      return r;
    };
    proto.removeItem = function (k) {
      var r = rawRemove.call(this, k);
      if (isNativeLS(this)) markKey(k);
      return r;
    };
    nativeTsHooked = true;
  }

  /* IDB 打不开 / 超时退回原生时，把还没落到 yanio-state 的写前日志同步回原生，
     避免这次会话看到旧值或空值；时间戳一并记下，下次正常启动再合并进 IDB。 */
  function replayWalToNative() {
    if (!nativeLS) return;
    var map = {};
    try {
      var rawTs = nativeLS.getItem(NATIVE_TS_KEY);
      if (rawTs) {
        var parsed = JSON.parse(rawTs);
        if (parsed && typeof parsed === 'object') map = parsed;
      }
    } catch (e) { map = {}; }
    var keys = [];
    try {
      for (var i = 0; i < nativeLS.length; i++) {
        var wk = nativeLS.key(i);
        if (wk && wk.indexOf(WAL_PREFIX) === 0) keys.push(wk);
      }
    } catch (e) { return; }
    keys.forEach(function (wk) {
      var key = '';
      try { key = decodeURIComponent(wk.slice(WAL_PREFIX.length)); }
      catch (e) { key = wk.slice(WAL_PREFIX.length); }
      if (!key) return;
      var rec = null;
      try { rec = JSON.parse(nativeLS.getItem(wk) || 'null'); } catch (e) { rec = null; }
      if (!rec || typeof rec !== 'object' || !(Number(rec.t) > 0)) return;
      var t = Number(rec.t);
      if ((Number(map[key]) || 0) > t) return;
      try {
        if (rec.v == null) nativeLS.removeItem(key);
        else nativeLS.setItem(key, String(rec.v));
        map[key] = t;
      } catch (e) {}
    });
    try { nativeLS.setItem(NATIVE_TS_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function finish(ok) {
    if (finished) return;
    finished = true;
    if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
    if (ok) {
      mode = 'idb';
      setupChannel();
      try {
        window.addEventListener('pagehide', function () {
          try { flushWalForUnflushed(); } catch (e) {}
          try { window.YanioStorage.flush(); } catch (e) {}
        });
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'hidden') {
            try { flushWalForUnflushed(); } catch (e) {}
            try { window.YanioStorage.flush(); } catch (e) {}
          }
        });
      } catch (e) {}
    } else {
      mode = 'native';
      try { replayWalToNative(); } catch (e) {}
      try { hookNativeTimestamps(); } catch (e) {}
    }
    try { resolveReady(!!ok); } catch (e) {}
  }

  readyTimer = setTimeout(function () { if (!finished) finish(false); }, READY_TIMEOUT);
  if (!window.indexedDB) {
    finish(false);
  } else {
    hydrate().then(function (ok) { finish(!!ok); }, function () { finish(false); });
  }
})();
