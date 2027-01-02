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
  /* 流畅模式 · 设备静态档（三档）：low / mid / high。
     三个入口（桌面、聊天、手机）都要在首帧判定，统一放这里避免各写一份漏配：
       · low  旧 iOS（<16）/ 低配 / 省流量 / 减少动效：完整精简（原 perf-lite）；
       · mid  iOS 16+ 与中配安卓：只砍重特效（纸面颗粒 / 雪迹 SVG 滤镜 / 毛玻璃 /
              阴影与滤镜动画 / will-change），保留常规动效与外观；
       · high 其余设备：流畅模式只做离屏页优化与缓存。
     运行期掉帧自适应结果持久化在 yanio.system.v1 的 perf.autoLow，下次启动首帧直接按低档。
     window.__yanioPerfTierOverride（'low'/'mid'/'high'）/ window.__yanioPerfLite（true→low，false→high）可显式覆盖；
     window.__yanioPerfTier 由 control.js / 入口脚本写入当前生效档，给各模块只读。 */
  window.YanioPerfDetect = window.YanioPerfDetect || (function () {
    function isIOS() {
      try {
        var ua = String(navigator.userAgent || '');
        return /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1);
      } catch (e) { return false; }
    }
    function iosMajor() {
      try {
        var ua = String(navigator.userAgent || '');
        var m = /OS (\d+)[_.](\d+)/.exec(ua);
        if (m) return Number(m[1]) || 0;
        /* iPadOS 15+ 桌面版 UA 是 Macintosh，只能从 Version/15 取系统大版本 */
        var vm = /Version\/(\d+)/.exec(ua);
        if (vm) return Number(vm[1]) || 0;
      } catch (e) {}
      return 0;
    }
    function storedAutoLow() {
      try {
        var s = JSON.parse(localStorage.getItem('yanio.system.v1') || 'null');
        return !!(s && s.perf && s.perf.autoLow);
      } catch (e) { return false; }
    }
    function staticTier() {
      try {
        var ua = String(navigator.userAgent || '');
        try {
          if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';
        } catch (e2) {}
        var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (c && (c.saveData || /^(slow-2g|2g)$/.test(String(c.effectiveType || '')))) return 'low';
        if (isIOS()) {
          var maj = iosMajor();
          /* 旧 iOS 的 WebKit 对 SVG 滤镜 / 离屏页合成更吃力；iOS 16+ 也默认中档，避开最贵的合成层 */
          return (maj && maj < 16) ? 'low' : 'mid';
        }
        var hc = Number(navigator.hardwareConcurrency) || 0;
        var dm = Number(navigator.deviceMemory) || 0;
        if ((hc && hc <= 2) || (dm && dm <= 2)) return 'low';
        /* 中配安卓：4 核 / 4GB 级（仅手机 UA，桌面浏览器观感不变） */
        if (/Android|HarmonyOS|Mobile/i.test(ua) && ((hc && hc <= 4) || (dm && dm <= 4))) return 'mid';
      } catch (e) {}
      return 'high';
    }
    function deviceTier() {
      try {
        var ot = window.__yanioPerfTierOverride;
        if (ot === 'low' || ot === 'mid' || ot === 'high') return ot;
        if (window.__yanioPerfLite === true) return 'low';
        if (window.__yanioPerfLite === false) return 'high';
      } catch (e) {}
      if (storedAutoLow()) return 'low';
      return staticTier();
    }
    return {
      isIOS: isIOS,
      staticTier: function () { return staticTier(); },
      deviceTier: deviceTier,
      deviceLow: function () { return deviceTier() === 'low'; },
      deviceMid: function () { return deviceTier() === 'mid'; }
    };
  })();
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
  var WAL_VALUE_PREFIX = '__yanio_walv:';
  var NATIVE_TS_KEY = '__yanio_native_ts';
  var NATIVE_TS_PREFIX = '__yanio_nts:';
  /* 降级会话（IndexedDB 本来可用，但启动超时 / 读失败，退回原生 localStorage）期间写下的键：
     打上标记后绝不让它们参与下次启动的合并去覆盖 IndexedDB 里的真实数据
     （之前空默认数据会被当成「更新的原生副本」盖掉多联系人 / 聊天记录）。 */
  var DEGRADED_PREFIX = '__yanio_deg:';
  /* 大值分块写入中标记：分块先写、manifest 最后提交，跨多个事务；期间别的标签页或
     自动清理跑孤立分块 GC 时，带这个标记的键的新分块不能被当成垃圾删掉。
     值存写入时的毫秒时间戳，超过 PENDING_MAX_AGE_MS 视为失败残留，允许回收。 */
  var PENDING_PREFIX = '__yanio_pending:';
  var PENDING_MAX_AGE_MS = 10 * 60 * 1000;
  /* 单条写前日志上限：聊天存档 / 动态资料 / 雪迹等大值同步写进原生 localStorage 会
     卡主线程并很快顶满同源配额（之前导致后续小键 WAL 也写不进、退出后被回滚）。
     大值平时只走 IndexedDB 事务，切后台 / 关页面时再补一份 WAL 兜底。 */
  var WAL_MAX_CHARS = 120000;
  /* 离开页面时强制补写的 WAL 上限：再大就只依赖 IndexedDB 事务，避免关闭页面时
     JSON 转义 + 同步 localStorage 卡住主线程并必然撞配额 */
  var WAL_FORCE_MAX_CHARS = 400000;
  /* 已删除键的时间戳在 meta.ts 里保留 7 天，用来拦住旧原生副本 / 残留 WAL 把它复活 */
  var META_TS_KEEP_MS = 7 * 24 * 3600 * 1000;
  /* 跨窗口广播内联值的上限：超过它只广播失效信号，其它窗口在事务落盘后按需从
     IndexedDB 回读，避免整份聊天 / 存档每次写入都结构化克隆给所有 iframe。 */
  var SYNC_MAX_CHARS = 65536;
  /* 单次 IndexedDB 事务最多携带的字符数，避免几十 MB 一批导致手机端事务失败 / 卡死 */
  var TX_MAX_CHARS = 1500000;
  /* 大值分块存储：单键字符串超过阈值后按 32K 字符切块，只写内容变过的块，
     避免聊天 / 动态每多一条记录就把整份几 MB 历史重新写一遍。
     manifest 存在原键上 { __yanio_chunks: 1, hashes: [...] }，块存在 __yanio_chunk:<key>:<hash>。 */
  var CHUNK_PREFIX = '__yanio_chunk:';
  var CHUNK_MIN_CHARS = 262144;
  /* 内容定义分块（Gear hash）：切点由内容决定，不按固定偏移切，
     在靠前位置插入 / 删除后后面的块会重新对齐，只重写受影响附近的一两块。
     平均约 32K 字符一块，最小 4K、最大 64K，避免重复内容产生超大块。 */
  var CHUNK_SIZE_MIN = 4096;
  var CHUNK_SIZE_MAX = 65536;
  var CHUNK_MASK = 0x7fff;
  /* IndexedDB 落盘前对文本做大文本无损压缩（deflate-raw，浏览器原生 CompressionStream）：
     内存里仍是原串（同步 API 不改），只压缩真正存进 IndexedDB 的内容，减少本地占用；
     小文本不压（省 CPU），浏览器不支持时自动按原样存，旧数据原样可读。 */
  var STORED_COMPRESS_MIN_CHARS = 2048;
  var STORED_COMPRESS_CONCURRENCY = 2;
  /* 冷数据内存压缩：不常访问的大键（其他联系人归档 / 手机 / 旧历史等）在内存中以
     LZ 字节保存，读取时同步解压到有上限的 LRU 缓存；热键仍保留原串，接口保持同步。 */
  var MEM_LZ_MIN_CHARS = 65536;
  var MEM_DECODE_BUDGET = 2000000;
  var decodedCache = new Map();
  var decodedCacheChars = 0;
  var memLzBusy = false;
  var memLzTimer = 0;
  var COLD_MEM_KEYS = {
    'yanio.snow.v1': 1, 'yanio.touch.v1': 1, 'yanio.wenxin.v1': 1, 'yanio.music.v1': 1,
    'yanio.vchat.v1': 1, 'yanio.qchat.v1': 1, 'yanio.tchat.v1': 1, 'yanio.mailbox.v1': 1,
    'yanio.compass.v1': 1, 'yanio.reading.v1': 1, 'yanio.ddz.v1': 1, 'yanio.monopoly.v1': 1,
    'yanio.flychess.v1': 1, 'yanio.maze.v1': 1, 'yanio.minigames.v1': 1, 'yanio.gift.v1': 1
  };
  var chunkGear = null;
  /* key -> { hashes: [], lens: [] } 已落盘分块清单；chunkLastRaw 存对应已落盘完整字符串，
     便于下次写入只对改动区间重新分块，未变的前后块直接复用哈希。 */
  var chunkIndex = new Map();
  var chunkLastRaw = new Map();
  var TX_TIMEOUT = 15000;
  var nativeLS = null;
  try { nativeLS = window.localStorage; } catch (e) {}
  var mem = new Map();
  var memKeysCache = null;
  var db = null;
  var mode = 'pending';
  var finished = false;
  /* 本次会话是不是「IDB 可用却启动失败」的降级原生会话：写进原生的键都要打 degraded 标记 */
  var degraded = false;
  var tabId = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  var channel = null;
  var pending = new Map();
  var pendingTs = new Map();
  /* key -> { quiet }：这些待落盘的键不内联广播值，事务完成后再发失效信号 */
  var pendingSignal = new Map();
  /* 并发写保护：viewBase 记录本帧调用方最近一次读到 / 写回的值，写回时若 mem 已被
     其它窗口改过，就用「基线 / 本地 / 远端」做三方合并，避免整份覆盖掉对方的改动。
     viewTs 记录读到 / 写回该值时的版本时间戳，随广播带给其它窗口判断是否并发。 */
  var viewBase = new Map();
  var viewTs = new Map();
  var keyTs = new Map();
  var pendingBase = new Map();
  var lastWrite = new Map();
  /* 正在事务里的 key -> { base, ts }：写盘期间收到远端更新时也要合并 */
  var inflightBase = new Map();
  /* 事务失败后的重试队列（不阻塞新的写入）；成功前数据一直留在内存与 WAL */
  var retryMap = new Map();
  var retryTimer = null;
  var retryDelay = 3000;
  var nativeMirrored = new Map();
  /* 顶层页面的子 iframe 共用同一份内存 / IDB 写入；这里记录各子视图的 storage 事件订阅 */
  var clientSubs = new Map();
  var clientSeq = 0;
  var childOps = null;
  var staleInval = new Map();
  var staleInvalTimer = null;
  var staleInvalDelay = 2000;
  var health = { ok: true, failures: 0, retryCount: 0, lastFailAt: 0, lastOkAt: 0, message: '' };
  var meta = { v: 1, ts: {}, lc: 0 };
  var hydrateFailReason = '';
  var hydratePhase = 'open';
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
  function walValueKeyFor(key) { return WAL_VALUE_PREFIX + encodeURIComponent(String(key)); }
  /* 写前日志分两个原生键：值本身原样存（不再整串 JSON 转义一遍，省内存也省主线程），
     元数据只存 "<时间戳>:v" / "<时间戳>:d" 的小字符串；兼容旧版 {"t","v"} 封装。 */
  function writeWal(key, value, ts, force) {
    if (!nativeLS) return false;
    if (!isYanioKey(key)) return false;
    var s = value == null ? null : String(value);
    if (!force && s != null && s.length > WAL_MAX_CHARS) return false;
    if (force && s != null && s.length > WAL_FORCE_MAX_CHARS) return false;
    try {
      var metaRaw = ts + ':' + (s == null ? 'd' : 'v');
      if (s == null) {
        nativeLS.setItem(walKeyFor(key), metaRaw);
        nativeLS.removeItem(walValueKeyFor(key));
      } else {
        nativeLS.setItem(walValueKeyFor(key), s);
        try {
          nativeLS.setItem(walKeyFor(key), metaRaw);
        } catch (eMeta) {
          /* 元数据没写进去时不能留下新值配旧时间戳的错配：清掉值键，按缺失跳过 */
          try { nativeLS.removeItem(walValueKeyFor(key)); } catch (eVal) {}
          return false;
        }
      }
      return true;
    } catch (e) {
      /* 原生 localStorage 配额不足时不阻塞内存 / IDB 写入；IDB 正常时不影响保存 */
      return false;
    }
  }
  /* 解析一条 WAL 元数据；新格式值另存，旧格式把值内联在 JSON 里。 */
  function parseWalRecord(key, rawMeta) {
    if (rawMeta == null) return null;
    var m = String(rawMeta);
    if (m.charAt(0) === '{') {
      try {
        var rec = JSON.parse(m);
        if (rec && typeof rec === 'object') {
          var lt = Number(rec.t) || 0;
          if (lt > 0) return { t: lt, value: rec.v == null ? null : String(rec.v), legacy: true };
        }
      } catch (e) {}
      return null;
    }
    var idx = m.indexOf(':');
    if (idx <= 0) return null;
    var t = Number(m.slice(0, idx));
    if (!(t > 0)) return null;
    var flag = m.slice(idx + 1);
    if (flag === 'd') return { t: t, value: null, legacy: false };
    if (flag !== 'v') return null;
    var rawVal = null;
    try { rawVal = nativeLS ? nativeLS.getItem(walValueKeyFor(key)) : null; } catch (e) {}
    if (rawVal == null) return { t: t, value: undefined, missing: true, legacy: false };
    return { t: t, value: String(rawVal), legacy: false };
  }
  function flushWalForUnflushed() {
    /* 离开页面 / 切后台：把还没落盘的值同步补一份 WAL，尽量降低被系统杀掉时丢数据的概率；
       超过 WAL_FORCE_MAX_CHARS 的大值不硬写，避免关闭页面时卡死并必然撞配额 */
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
      if (retryMap.size) {
        retryMap.forEach(function (rec, k) {
          if (!isYanioKey(k)) return;
          writeWal(k, rec.value, rec.ts || nextStamp(), true);
        });
      }
    } catch (e) {}
  }
  function readNativeTs() {
    var out = {};
    if (!nativeLS) return out;
    try {
      var raw = nativeLS.getItem(NATIVE_TS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(parsed).forEach(function (k) {
            var n = Number(parsed[k]);
            if (isFinite(n) && n > 0) out[String(k)] = n;
          });
        }
      }
    } catch (e) {}
    try {
      for (var i = 0; i < nativeLS.length; i++) {
        var pk = nativeLS.key(i);
        if (!pk || pk.indexOf(NATIVE_TS_PREFIX) !== 0) continue;
        var key = '';
        try { key = decodeURIComponent(pk.slice(NATIVE_TS_PREFIX.length)); } catch (e) { continue; }
        if (!isYanioKey(key)) continue;
        var t = Number(nativeLS.getItem(pk));
        if (isFinite(t) && t > 0 && !(out[key] > t)) out[key] = t;
      }
    } catch (e) {}
    return out;
  }
  function setNativeTs(key, ts) {
    if (!nativeLS) return;
    try { nativeLS.setItem(NATIVE_TS_PREFIX + encodeURIComponent(String(key)), String(ts)); } catch (e) {}
  }
  function markNativeTs(keys, tsMap) {
    if (!nativeLS || !keys || !keys.length) return;
    keys.forEach(function (k) {
      if (!isYanioKey(k)) return;
      var t = tsMap && tsMap[k] ? Number(tsMap[k]) : 0;
      if (!(t > 0)) t = nextStamp();
      setNativeTs(k, t);
    });
  }
  function dropWal(key, ts) {
    if (!nativeLS) return;
    try {
      var k = walKeyFor(key);
      var raw = nativeLS.getItem(k);
      if (!raw) return;
      var rec = parseWalRecord(key, raw);
      /* 只删这次真正落盘的那一条：期间若同一键又更新过（t 更大），保留给下次启动恢复 */
      if (!rec || !ts || rec.t <= ts) {
        nativeLS.removeItem(k);
        try { nativeLS.removeItem(walValueKeyFor(key)); } catch (e1) {}
      }
    } catch (e) {
      try { nativeLS.removeItem(walKeyFor(key)); } catch (e2) {}
      try { nativeLS.removeItem(walValueKeyFor(key)); } catch (e3) {}
    }
  }
  function cleanupOrphanWalValues() {
    if (!nativeLS) return;
    try {
      var list = [];
      for (var i = 0; i < nativeLS.length; i++) {
        var k = nativeLS.key(i);
        if (k && k.indexOf(WAL_VALUE_PREFIX) === 0) list.push(k);
      }
      list.forEach(function (vk) {
        var enc = vk.slice(WAL_VALUE_PREFIX.length);
        var metaK = WAL_PREFIX + enc;
        var metaRaw = null;
        try { metaRaw = nativeLS.getItem(metaK); } catch (e) {}
        if (metaRaw == null) { try { nativeLS.removeItem(vk); } catch (e1) {} return; }
        var key = '';
        try { key = decodeURIComponent(enc); } catch (e) { key = ''; }
        var rec = key ? parseWalRecord(key, metaRaw) : null;
        if (!rec || rec.legacy || rec.value == null) { try { nativeLS.removeItem(vk); } catch (e2) {} }
      });
    } catch (e) {}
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
    __rootHost: window.parent === window,
    __subscribe: function (fn, ownerId) {
      if (typeof fn !== 'function') return null;
      var id = ownerId ? String(ownerId) : (tabId + ':sub' + (++clientSeq));
      clientSubs.set(id, fn);
      return id;
    },
    __unsubscribe: function (id) {
      clientSubs.delete(id);
    },
    __readForChild: function (key) {
      if (!childOps) return { value: null, ts: 0 };
      return childOps.read(key);
    },
    __childSet: function (ownerId, key, value, seen, baseRaw, baseTs, quiet) {
      if (!childOps) return 0;
      return childOps.set(ownerId, key, value, seen, baseRaw, baseTs, quiet);
    },
    __childRemove: function (ownerId, key) {
      if (!childOps) return;
      childOps.remove(ownerId, key);
    },
    __childClear: function (ownerId) {
      if (!childOps) return;
      childOps.clear(ownerId);
    },
    __cas: function (ownerId, key, baseRaw, nextRaw, quiet) {
      if (!childOps) return false;
      return childOps.cas(ownerId, key, baseRaw, nextRaw, quiet);
    },
    cas: function (key, baseRaw, nextRaw, quiet) {
      if (mode === 'idb' && childOps) return childOps.cas(null, key, baseRaw, nextRaw, quiet);
      try {
        var base = baseRaw == null ? null : String(baseRaw);
        if (localStorage.getItem(String(key)) !== base) return false;
        localStorage.setItem(String(key), String(nextRaw));
        return true;
      } catch (e) { return false; }
    },
    version: function (key) {
      if (mode !== 'idb') return 0;
      key = String(key);
      return keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0;
    },
    gcChunks: function () { return gcOrphanChunks(); },
    mode: function () { return mode; },
    compression: function () { return canCompressStored(); },
    /* 只读一次、不进解压缓存：给启动扫描 / 引用收集这类一次性遍历用，避免把冷键又拷进内存 */
    getUncached: function (key) {
      var v = mem.get(String(key));
      if (v == null) return null;
      if (typeof v === 'string') return v;
      var dec = decodeMemValueSync(v);
      return dec == null ? null : dec;
    },
    compressExisting: function (opts) { return compressExistingStored(opts); },
    memoryStats: function () {
      var rawKeys = 0, compressedKeys = 0, approxChars = 0;
      mem.forEach(function (v) {
        if (typeof v === 'string') { rawKeys++; approxChars += v.length; }
        else if (v && (v.__memLz || v.__memDeflate)) {
          compressedKeys++;
          approxChars += (v.data && v.data.length) || 0;
        } else if (v && v.__memChunks) {
          compressedKeys++;
          var parts = v.parts || [];
          for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            approxChars += typeof p === 'string' ? p.length : ((p && p.data && p.data.length) || 0);
          }
        }
      });
      return { rawKeys: rawKeys, compressedKeys: compressedKeys, approxChars: approxChars, decodedChars: decodedCacheChars };
    },
    dbName: DB_NAME,
    /* 纯逻辑测试钩子（tools/test-storage.js 用） */
    __test: {
      mergeRawValues: function (b, l, r) { return mergeRawValues(b, l, r); },
      splitValueChunks: function (s) { return splitValueChunks(s); },
      chunkHash: function (s) { return chunkHash(s); },
      diffValueChunks: function (oldRaw, oldEntry, newStr) { return diffValueChunks(oldRaw, oldEntry, newStr); },
      isRelaxedKey: function (k) { return isRelaxedKey(k); },
      canCompressStored: function () { return canCompressStored(); },
      compressStoredText: function (s) { return compressStoredText(s); },
      decodeStoredValue: function (v) { return decodeStoredValue(v); },
      isCompressedStored: function (v) { return isCompressedStored(v); },
      storedApproxSize: function (v) { return storedApproxSize(v); },
      lzEncodeString: function (s) { return lzEncodeString(s); },
      lzDecodeString: function (b) { return lzDecodeString(b); },
      lzEncodeBytes: function (b) { return lzEncodeBytes(b); },
      lzDecodeBytes: function (b) { return lzDecodeBytes(b); },
      inflateRawBytes: function (b) { return inflateRawBytes(b); },
      inflateToString: function (b) { return inflateToString(b); },
      isColdMemKey: function (k) { return isColdMemKey(k); },
      chunkOwnerKeyFromKey: function (k) { return chunkOwnerKeyFromKey(k); },
      pendingKeyFor: function (k) { return pendingKeyFor(k); },
      writeWal: function (key, value, ts, force) { return writeWal(key, value, ts, force); },
      dropWal: function (key, ts) { return dropWal(key, ts); },
      readWal: function (key) {
        var metaKey = walKeyFor(key);
        var valueKey = walValueKeyFor(key);
        var raw = nativeLS ? nativeLS.getItem(metaKey) : null;
        var valRaw = nativeLS ? nativeLS.getItem(valueKey) : null;
        return { metaKey: metaKey, valueKey: valueKey, raw: raw, valueRaw: valRaw, rec: parseWalRecord(key, raw) };
      },
      parseWalRecord: function (key, raw) { return parseWalRecord(key, raw); }
    },
    /* 仅在 IndexedDB 内存 shim 生效时提供键版本号；退回原生模式返回 null，调用方走字符串指纹。 */
    rev: function (key) {
      if (mode !== 'idb') return null;
      key = String(key);
      return keyRevs.has(key) ? keyRevs.get(key) : 0;
    },
    /* 原生 localStorage 里的写前日志（临时副本）占用：只做诊断展示，不暴露业务键 */
    walStats: function () {
      var count = 0, bytes = 0, metaCount = 0;
      if (nativeLS) {
        try {
          for (var i = 0; i < nativeLS.length; i++) {
            var k = nativeLS.key(i);
            if (!k) continue;
            if (k.indexOf(WAL_PREFIX) === 0) {
              metaCount++;
              bytes += (k.length + (nativeLS.getItem(k) || '').length) * 2;
            } else if (k.indexOf(WAL_VALUE_PREFIX) === 0) {
              bytes += (k.length + (nativeLS.getItem(k) || '').length) * 2;
            }
          }
        } catch (e) {}
      }
      count = metaCount;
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
    /* 存储健康状态：写入失败次数、待重试条数、最近失败/恢复时间 */
    health: function () {
      return {
        mode: mode, ok: health.ok, failures: health.failures,
        retryCount: retryMap.size, pending: pending.size,
        lastFailAt: health.lastFailAt, lastOkAt: health.lastOkAt,
        message: health.message
      };
    },
    retry: function () {
      if (mode !== 'idb') return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      runRetry();
    },
    /* 批量写入（导入备份 / 清空）：期间不逐键同步写 WAL、不逐键广播，
       全部写完后一次性 flush，避免大备份在手机上卡死或把 WAL 配额顶满。 */
    bulkBegin: function () { bulkDepth++; },
    bulkEnd: function () {
      if (bulkDepth > 0) bulkDepth--;
      if (bulkDepth > 0) return;
      function notifyReload() {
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
        if (clientSubs.size) {
          clientSubs.forEach(function (fn) {
            try { fn({ reload: true }); } catch (e) {}
          });
        }
        try { notifyLocalWrite(null); } catch (e) {}
      }
      /* 必须等这批写入真正落盘后再通知其它窗口重载，否则对方可能先读到旧数据；
         IDB 写失败/重试期间也不阻塞通知（flush 会 resolve false） */
      if (mode === 'idb' && (pending.size || flushing)) {
        Promise.resolve(window.YanioStorage.flush()).then(notifyReload, notifyReload);
      } else {
        if (pending.size) Promise.resolve().then(function () { runFlush(); });
        notifyReload();
      }
    }
  };

  function emitStorageState() {
    var detail = {
      mode: mode, ok: health.ok, failures: health.failures,
      retryCount: retryMap.size, pending: pending.size,
      lastFailAt: health.lastFailAt, lastOkAt: health.lastOkAt, message: health.message
    };
    try {
      window.dispatchEvent(new CustomEvent('yanio-storage-state', { detail: detail }));
    } catch (e) {}
    if (clientSubs.size) {
      clientSubs.forEach(function (fn) {
        try { fn({ storageState: detail }); } catch (e) {}
      });
    }
  }

  function notifyFail(msg) {
    health.ok = false;
    health.failures++;
    health.lastFailAt = Date.now();
    health.message = msg || '';
    emitStorageState();
    var now = Date.now();
    if (now - failNotifiedAt < 3000) return;
    failNotifiedAt = now;
    try { console.warn('[yanio-storage] ' + msg); } catch (e) {}
  }

  function scheduleRetry(delay) {
    if (retryTimer || mode !== 'idb') return;
    var wait = delay == null ? retryDelay : delay;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      runRetry();
    }, wait);
  }

  function runRetry() {
    if (mode !== 'idb') return;
    if (!retryMap.size) return;
    if (flushing || pending.size) { scheduleRetry(1500); return; }
    var moved = false;
    retryMap.forEach(function (rec, k) {
      retryMap.delete(k);
      if (pending.has(k)) return; /* 已有更新的待写值 */
      var cur = memGet(k);
      var val = rec.value;
      var nextBase = rec.base;
      if (val != null && cur != null) {
        /* 失败期间其它窗口可能写过新值：合并后再重试，别把远端改动盖掉；
           合并后基线推进到远端最新值，后续冲突才不会总是偏向本地 */
        if (cur !== val) val = mergeRawValues(rec.base, val, cur);
        nextBase = cur;
      }
      /* 多段事务可能在中间失败：已写过的键也要重新补写，保证整批最终一致 */
      pending.set(k, val);
      pendingTs.set(k, nextStamp());
      pendingBase.set(k, nextBase);
      pendingSignal.set(k, { quiet: false, baseTs: Number(rec.baseTs) || 0 });
      if (val != null) {
        if (cur !== val) { memStore(k, val); memKeysCache = null; }
      } else if (cur != null) {
        memDrop(k);
        memKeysCache = null;
      }
      moved = true;
    });
    if (moved) {
      retryDelay = 3000;
      runFlush();
    } else if (retryMap.size) {
      scheduleRetry(retryDelay);
    }
  }

  function clearNativeMirror(key, committedTs) {
    if (!nativeLS) return;
    var mt = nativeMirrored.get(key);
    if (mt == null) return;
    if (committedTs && mt > committedTs) return;
    try { if (nativeLS.getItem(key) != null) nativeLS.removeItem(key); } catch (e) {}
    try {
      var map = readNativeTs();
      if (map[key] != null) {
        delete map[key];
        nativeLS.setItem(NATIVE_TS_KEY, JSON.stringify(map));
      }
    } catch (e) {}
    nativeMirrored.delete(key);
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

  function chunkHash(s) {
    var h1 = 0x811c9dc5, h2 = 0x9e3779b9;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619);
      h2 = Math.imul(h2 ^ c, 2246822519);
    }
    return (h1 >>> 0).toString(36) + '.' + (h2 >>> 0).toString(36) + '.' + s.length.toString(36);
  }
  function chunkKeyFor(key, hash) {
    return CHUNK_PREFIX + encodeURIComponent(String(key)) + ':' + hash;
  }
  function gearTable() {
    if (chunkGear) return chunkGear;
    var t = new Int32Array(65536);
    var x = 0x9e3779b9;
    for (var i = 0; i < 65536; i++) {
      x = (Math.imul(x ^ (i + 0x9e3779b9), 0x85ebca6b) + 0xc2b2ae35) | 0;
      x ^= x >>> 15;
      x = Math.imul(x, 0x2c1b3c6d);
      x ^= x >>> 12;
      t[i] = x;
    }
    chunkGear = t;
    return t;
  }
  function splitValueChunks(s) {
    var len = s.length;
    if (!len) return [''];
    var table = gearTable();
    var out = [];
    var start = 0;
    var h = 0;
    for (var i = 0; i < len; i++) {
      h = ((h << 1) + table[s.charCodeAt(i)]) | 0;
      var clen = i - start + 1;
      if ((clen >= CHUNK_SIZE_MIN && (h & CHUNK_MASK) === 0) ||
          clen >= CHUNK_SIZE_MAX || i === len - 1) {
        out.push(s.slice(start, i + 1));
        start = i + 1;
        h = 0;
      }
    }
    if (start < len) out.push(s.slice(start));
    return out;
  }
  /* 用分块比较 + 二分找最长公共前缀，避免整串逐字符循环 */
  function commonPrefixLen(a, b) {
    var n = Math.min(a.length, b.length);
    var step = 65536, i = 0;
    while (i + step <= n && a.slice(i, i + step) === b.slice(i, i + step)) i += step;
    var end = Math.min(n, i + step);
    var lo = i, hi = end;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (a.slice(i, mid) === b.slice(i, mid)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  function commonSuffixLen(a, b, maxLen) {
    var la = a.length, lb = b.length;
    var max = Math.max(0, Math.min(la, lb, maxLen));
    var step = 65536, s = 0;
    while (s + step <= max && a.slice(la - s - step, la - s) === b.slice(lb - s - step, lb - s)) s += step;
    var end = Math.min(max, s + step);
    var lo = s, hi = end;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (a.slice(la - mid, la - s) === b.slice(lb - mid, lb - s)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  /* 生成新值的分块计划：公共前缀 / 后缀里完整的旧块直接复用（text=null，不重写），
     只对改动中段重新切块。任何索引对不上都返回 null 走全量切块。 */
  function diffValueChunks(oldRaw, oldEntry, newStr) {
    if (!oldEntry || oldRaw == null) return null;
    var oldHashes = oldEntry.hashes, oldLens = oldEntry.lens;
    if (!Array.isArray(oldHashes) || !Array.isArray(oldLens) || oldHashes.length !== oldLens.length) return null;
    var oldLen = oldRaw.length, newLen = newStr.length;
    var sum = 0;
    for (var si = 0; si < oldLens.length; si++) sum += oldLens[si];
    if (sum !== oldLen) return null;
    var P = commonPrefixLen(oldRaw, newStr);
    var S = commonSuffixLen(oldRaw, newStr, Math.min(oldLen, newLen) - P);
    var items = [];
    var off = 0, i = 0;
    while (i < oldLens.length) {
      var end = off + oldLens[i];
      if (end <= P) {
        items.push({ hash: oldHashes[i], len: oldLens[i], text: null });
        off = end;
        i++;
      } else break;
    }
    var suffixItems = [];
    var sufOff = oldLen;
    var j = oldLens.length - 1;
    var suffixStart = oldLen - S;
    while (j >= i) {
      var chunkStart = sufOff - oldLens[j];
      if (chunkStart >= suffixStart) {
        suffixItems.unshift({ hash: oldHashes[j], len: oldLens[j], text: null });
        sufOff = chunkStart;
        j--;
      } else break;
    }
    var delta = newLen - oldLen;
    var midStart = off;
    var midEnd = sufOff + delta;
    if (midEnd < midStart) return null;
    var midStr = newStr.slice(midStart, midEnd);
    if (midStr.length) {
      var midParts = splitValueChunks(midStr);
      for (var mi = 0; mi < midParts.length; mi++) {
        items.push({ hash: chunkHash(midParts[mi]), len: midParts[mi].length, text: midParts[mi] });
      }
    }
    for (var k = 0; k < suffixItems.length; k++) items.push(suffixItems[k]);
    return items;
  }
  function buildChunkItems(oldRaw, oldEntry, str) {
    var diff = diffValueChunks(oldRaw, oldEntry, str);
    if (diff) return diff;
    var parts = splitValueChunks(str);
    var items = [];
    for (var i = 0; i < parts.length; i++) {
      items.push({ hash: chunkHash(parts[i]), len: parts[i].length, text: parts[i] });
    }
    return items;
  }

  /* ---------- 落盘文本无损压缩 ----------
     压缩后的记录是 { __yanio_comp: 1, data: Uint8Array }；普通字符串保持原样，
     两种格式在读取端透明兼容。 */
  function canCompressStored() {
    return typeof CompressionStream === 'function' &&
      typeof DecompressionStream === 'function' &&
      typeof Blob === 'function' &&
      typeof Response === 'function' &&
      typeof TextDecoder === 'function';
  }
  function isCompressedStored(v) {
    return !!(v && typeof v === 'object' && v.__yanio_comp === 1 && v.data);
  }
  function storedApproxSize(v) {
    if (isCompressedStored(v)) {
      return v.data.byteLength != null ? v.data.byteLength : (v.data.length || 0);
    }
    return v == null ? 0 : String(v).length;
  }
  function compressStoredText(text) {
    var s = String(text == null ? '' : text);
    if (!canCompressStored() || s.length < STORED_COMPRESS_MIN_CHARS) return Promise.resolve(s);
    return new Promise(function (resolve) {
      try {
        var blob = new Blob([s], { type: 'text/plain' });
        var stream = blob.stream().pipeThrough(new CompressionStream('deflate-raw'));
        new Response(stream).arrayBuffer().then(function (buf) {
          try {
            var bytes = new Uint8Array(buf);
            /* 只有明确变小时才替换；压缩后和原字符数差不多就不压，避免反增 */
            if (bytes.length + 16 < s.length) resolve({ __yanio_comp: 1, data: bytes });
            else resolve(s);
          } catch (e) { resolve(s); }
        }, function () { resolve(s); });
      } catch (e) { resolve(s); }
    });
  }
  function decodeStoredValue(v) {
    if (!isCompressedStored(v)) return Promise.resolve(v == null ? '' : String(v));
    return new Promise(function (resolve, reject) {
      try {
        if (typeof DecompressionStream !== 'function' || typeof Response !== 'function' || typeof TextDecoder !== 'function') {
          reject(new Error('decompression unavailable'));
          return;
        }
        var blob = new Blob([v.data]);
        var stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        new Response(stream).arrayBuffer().then(function (buf) {
          try { resolve(new TextDecoder().decode(buf)); }
          catch (e) { reject(e); }
        }, function (e) { reject(e); });
      } catch (e) { reject(e); }
    });
  }

  /* ---------- 冷数据内存压缩（同步编解码，仅用于内存缓存） ---------- */
  function lzHash3(a, b, c) {
    var v = (((a << 16) | (b << 8) | c) >>> 0);
    return (Math.imul(v, 2654435761) >>> 16) & 0xffff;
  }
  function lzVarintLen(n) {
    var len = 1;
    while (n >= 128) { n = Math.floor(n / 128); len++; }
    return len;
  }
  function lzWriteVarint(out, pos, n) {
    while (n >= 128) {
      out[pos++] = (n & 127) | 128;
      n = Math.floor(n / 128);
    }
    out[pos++] = n & 127;
    return pos;
  }
  function lzReadVarint(src, state) {
    var n = 0, shift = 0, b;
    while (true) {
      if (state.p >= src.length) return -1;
      b = src[state.p++];
      n += (b & 127) * Math.pow(2, shift);
      if (!(b & 128)) break;
      shift += 7;
      if (shift > 40) return -1;
    }
    return n;
  }
  function lzEncodeBytes(src) {
    var n = src.length;
    if (!n) return new Uint8Array(0);
    var cap = n + (n >> 2) + 64;
    var out = new Uint8Array(cap);
    var pos = lzWriteVarint(out, 0, n);
    var table = new Int32Array(65536);
    for (var ti = 0; ti < 65536; ti++) table[ti] = -1;
    var i = 0, litStart = 0;
    function emit(litEnd, matchLen, offset) {
      var litLen = litEnd - litStart;
      var need = lzVarintLen(litLen) + litLen + lzVarintLen(matchLen) + (matchLen ? 2 : 0);
      if (pos + need > cap) return false;
      pos = lzWriteVarint(out, pos, litLen);
      if (litLen) { out.set(src.subarray(litStart, litEnd), pos); pos += litLen; }
      pos = lzWriteVarint(out, pos, matchLen);
      if (matchLen) {
        out[pos++] = offset & 255;
        out[pos++] = (offset >> 8) & 255;
      }
      return true;
    }
    while (i + 3 < n) {
      var h = lzHash3(src[i], src[i + 1], src[i + 2]);
      var prev = table[h];
      table[h] = i;
      if (prev >= 0 && i - prev <= 65535 && prev < i &&
          src[prev] === src[i] && src[prev + 1] === src[i + 1] && src[prev + 2] === src[i + 2]) {
        var maxLen = Math.min(65535, n - i);
        var len = 3;
        while (len < maxLen && src[prev + len] === src[i + len]) len++;
        if (!emit(i, len, i - prev)) return null;
        var end = i + len;
        for (var j = i + 1; j < end && j + 2 < n; j++) {
          table[lzHash3(src[j], src[j + 1], src[j + 2])] = j;
        }
        i = end;
        litStart = i;
        continue;
      }
      i++;
    }
    if (!emit(n, 0, 0)) return null;
    var res = new Uint8Array(pos);
    res.set(out.subarray(0, pos));
    return res;
  }
  function lzDecodeBytes(src) {
    try {
      var state = { p: 0 };
      var n = lzReadVarint(src, state);
      if (n < 0 || n > 200000000) return null;
      var out = new Uint8Array(n);
      var op = 0;
      while (true) {
        var litLen = lzReadVarint(src, state);
        if (litLen < 0 || op + litLen > n || state.p + litLen > src.length) return null;
        for (var k = 0; k < litLen; k++) out[op++] = src[state.p++];
        var matchLen = lzReadVarint(src, state);
        if (matchLen < 0) return null;
        if (matchLen === 0) break;
        if (state.p + 2 > src.length) return null;
        var offset = src[state.p] | (src[state.p + 1] << 8);
        state.p += 2;
        if (offset <= 0 || offset > op) return null;
        for (var m = 0; m < matchLen; m++) {
          if (op >= n) return null;
          out[op] = out[op - offset];
          op++;
        }
      }
      if (op !== n) return null;
      return out;
    } catch (e) { return null; }
  }
  function lzEncodeString(s) {
    if (typeof TextEncoder !== 'function' || typeof TextDecoder !== 'function') return null;
    try {
      var bytes = new TextEncoder().encode(s);
      var packed = lzEncodeBytes(bytes);
      if (!packed) return null;
      if (packed.length + 16 >= s.length) return null;
      return packed;
    } catch (e) { return null; }
  }
  function lzDecodeString(bytes) {
    if (typeof TextDecoder !== 'function') return null;
    try {
      var raw = lzDecodeBytes(bytes);
      if (!raw) return null;
      return new TextDecoder().decode(raw);
    } catch (e) { return null; }
  }

  /* 同步 inflate（RFC1951 raw deflate）：启动时冷键直接保留磁盘压缩字节，访问时同步解压，
     不用先把所有冷数据解成明文再压回去。 */
  var INFLATE_LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var INFLATE_LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var INFLATE_DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var INFLATE_DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var INFLATE_CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function inflateBuildHuff(lengths) {
    var counts = new Uint16Array(16);
    var i;
    for (i = 0; i < lengths.length; i++) counts[lengths[i]]++;
    counts[0] = 0;
    var offs = new Uint16Array(16);
    var sum = 0;
    for (i = 1; i <= 15; i++) { offs[i] = sum; sum += counts[i]; }
    var symbols = new Uint16Array(sum);
    for (i = 0; i < lengths.length; i++) {
      var len = lengths[i];
      if (len) symbols[offs[len]++] = i;
    }
    return { counts: counts, symbols: symbols };
  }
  function inflateRawBytes(src) {
    if (!src || !src.length) return new Uint8Array(0);
    var pos = 0, bitBuf = 0, bitCnt = 0;
    function bits(n) {
      while (bitCnt < n) {
        if (pos >= src.length) return -1;
        bitBuf |= (src[pos++] << bitCnt);
        bitCnt += 8;
      }
      var v = bitBuf & ((1 << n) - 1);
      bitBuf >>>= n;
      bitCnt -= n;
      return v;
    }
    function decodeHuff(h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len <= 15; len++) {
        var b = bits(1);
        if (b < 0) return -1;
        code |= b;
        var count = h.counts[len];
        if (code - first < count) return h.symbols[index + (code - first)];
        index += count;
        first = (first + count) << 1;
        code <<= 1;
      }
      return -1;
    }
    var out = new Uint8Array(Math.max(256, src.length * 3));
    var op = 0;
    function ensure(extra) {
      if (op + extra <= out.length) return;
      var next = Math.max(out.length * 2, op + extra);
      var nb = new Uint8Array(next);
      nb.set(out.subarray(0, op));
      out = nb;
    }
    try {
      var fixedLit = null, fixedDist = null;
      var bfinal = 0;
      while (!bfinal) {
        bfinal = bits(1);
        var btype = bits(2);
        if (bfinal < 0 || btype < 0) return null;
        if (btype === 0) {
          bitBuf = 0; bitCnt = 0;
          if (pos + 4 > src.length) return null;
          var len = src[pos] | (src[pos + 1] << 8);
          var nlen = src[pos + 2] | (src[pos + 3] << 8);
          pos += 4;
          if ((len ^ 0xffff) !== nlen || pos + len > src.length) return null;
          ensure(len);
          out.set(src.subarray(pos, pos + len), op);
          pos += len; op += len;
          continue;
        }
        var litH, distH;
        if (btype === 1) {
          if (!fixedLit) {
            var fl = new Uint8Array(288);
            var i;
            for (i = 0; i <= 143; i++) fl[i] = 8;
            for (i = 144; i <= 255; i++) fl[i] = 9;
            for (i = 256; i <= 279; i++) fl[i] = 7;
            for (i = 280; i <= 287; i++) fl[i] = 8;
            fixedLit = inflateBuildHuff(fl);
            var fd = new Uint8Array(32);
            for (i = 0; i < 32; i++) fd[i] = 5;
            fixedDist = inflateBuildHuff(fd);
          }
          litH = fixedLit; distH = fixedDist;
        } else if (btype === 2) {
          var hlit = bits(5), hdist = bits(5), hclen = bits(4);
          if (hlit < 0 || hdist < 0 || hclen < 0) return null;
          hlit += 257; hdist += 1; hclen += 4;
          var clLens = new Uint8Array(19);
          for (var ci = 0; ci < hclen; ci++) {
            var c = bits(3);
            if (c < 0) return null;
            clLens[INFLATE_CL_ORDER[ci]] = c;
          }
          var clH = inflateBuildHuff(clLens);
          var lens = [];
          while (lens.length < hlit + hdist) {
            var sym = decodeHuff(clH);
            if (sym < 0) return null;
            if (sym < 16) lens.push(sym);
            else if (sym === 16) {
              if (!lens.length) return null;
              var rep16 = bits(2);
              if (rep16 < 0) return null;
              var prev = lens[lens.length - 1];
              for (var r16 = 0; r16 < rep16 + 3; r16++) lens.push(prev);
            } else if (sym === 17) {
              var rep17 = bits(3);
              if (rep17 < 0) return null;
              for (var r17 = 0; r17 < rep17 + 3; r17++) lens.push(0);
            } else if (sym === 18) {
              var rep18 = bits(7);
              if (rep18 < 0) return null;
              for (var r18 = 0; r18 < rep18 + 11; r18++) lens.push(0);
            } else return null;
          }
          if (lens.length !== hlit + hdist) return null;
          var litLens = new Uint8Array(hlit);
          var distLens = new Uint8Array(hdist);
          for (var li = 0; li < hlit; li++) litLens[li] = lens[li];
          for (var di = 0; di < hdist; di++) distLens[di] = lens[hlit + di];
          litH = inflateBuildHuff(litLens);
          distH = inflateBuildHuff(distLens);
        } else {
          return null;
        }
        while (true) {
          var s = decodeHuff(litH);
          if (s < 0) return null;
          if (s < 256) {
            ensure(1);
            out[op++] = s;
          } else if (s === 256) {
            break;
          } else {
            if (s > 285) return null;
            var lenIdx = s - 257;
            var extraL = bits(INFLATE_LEN_EXTRA[lenIdx]);
            if (extraL < 0) return null;
            var copyLen = INFLATE_LEN_BASE[lenIdx] + extraL;
            var ds = decodeHuff(distH);
            if (ds < 0 || ds > 29) return null;
            var extraD = bits(INFLATE_DIST_EXTRA[ds]);
            if (extraD < 0) return null;
            var dist = INFLATE_DIST_BASE[ds] + extraD;
            if (dist <= 0 || dist > op) return null;
            ensure(copyLen);
            for (var cm = 0; cm < copyLen; cm++) {
              out[op] = out[op - dist];
              op++;
            }
          }
        }
      }
      return out.subarray(0, op);
    } catch (e) { return null; }
  }
  function inflateToString(bytes) {
    try {
      if (typeof TextDecoder !== 'function') return null;
      var raw = inflateRawBytes(bytes);
      if (!raw) return null;
      return new TextDecoder().decode(raw);
    } catch (e) { return null; }
  }
  function isColdMemKey(key) {
    key = String(key);
    if (key.indexOf('yanio.chat.v1.archive.') === 0) return true;
    if (key.indexOf('yanio.phone.v1.') === 0 || key.indexOf('yanio.phone.shots.v1.') === 0) return true;
    if (key.indexOf('yanio.materials.v1.') === 0) return true;
    return !!COLD_MEM_KEYS[key];
  }
  function memEvictDecoded(key) {
    if (!decodedCache.has(key)) return;
    var old = decodedCache.get(key);
    decodedCacheChars = Math.max(0, decodedCacheChars - (old ? old.length : 0));
    decodedCache.delete(key);
  }
  function memGet(key) {
    var v = mem.get(key);
    if (v == null) return null;
    if (typeof v === 'string') return v;
    if (isMemWrapper(v)) {
      if (decodedCache.has(key)) {
        var hit = decodedCache.get(key);
        decodedCache.delete(key);
        decodedCache.set(key, hit);
        return hit;
      }
      var dec = decodeMemValueSync(v);
      if (dec == null) return '';
      decodedCache.set(key, dec);
      decodedCacheChars += dec.length;
      while (decodedCacheChars > MEM_DECODE_BUDGET && decodedCache.size > 1) {
        var first = decodedCache.keys().next();
        if (first.done || first.value === key) break;
        var old = decodedCache.get(first.value);
        decodedCacheChars = Math.max(0, decodedCacheChars - (old ? old.length : 0));
        decodedCache.delete(first.value);
      }
      return dec;
    }
    return null;
  }
  function memStore(key, value) {
    memEvictDecoded(key);
    mem.set(key, value);
  }
  function decodeMemValueSync(v) {
    if (typeof v === 'string') return v;
    if (!v || typeof v !== 'object') return null;
    if (v.__memLz) return lzDecodeString(v.data);
    if (v.__memDeflate) return inflateToString(v.data);
    if (v.__memChunks) {
      var parts = v.parts || [];
      var out = [];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var s = typeof p === 'string' ? p
          : (p && p.__yanio_comp ? inflateToString(p.data) : decodeMemValueSync(p));
        if (s == null) return null;
        out.push(s);
      }
      return out.join('');
    }
    if (v.__yanio_comp) return inflateToString(v.data);
    return null;
  }
  function isMemWrapper(v) {
    return !!(v && typeof v === 'object' && (v.__memLz || v.__memDeflate || v.__memChunks));
  }
  function storedRawString(v) {
    if (isMemWrapper(v) || (v && typeof v === 'object' && v.__yanio_comp)) {
      var dec = decodeMemValueSync(v);
      return dec == null ? null : dec;
    }
    return v == null ? null : String(v);
  }
  function memDrop(key) {
    memEvictDecoded(key);
    mem.delete(key);
  }
  function memClear() {
    mem.clear();
    decodedCache.clear();
    decodedCacheChars = 0;
  }
  function sweepMemColdData() {
    if (memLzBusy) return;
    if (typeof TextEncoder !== 'function' || typeof TextDecoder !== 'function') return;
    var keys = [];
    mem.forEach(function (v, k) {
      if (typeof v === 'string' && v.length >= MEM_LZ_MIN_CHARS && isColdMemKey(k)) keys.push(k);
    });
    if (!keys.length) return;
    memLzBusy = true;
    var idx = 0;
    function next() {
      if (idx >= keys.length) { memLzBusy = false; return; }
      var k = keys[idx++];
      var cur = mem.get(k);
      if (typeof cur === 'string' && cur.length >= MEM_LZ_MIN_CHARS &&
          !pending.has(k) && !inflightBase.has(k) && !retryMap.has(k)) {
        var packed = lzEncodeString(cur);
        if (packed) {
          memEvictDecoded(k);
          /* 分块 diff 用的旧原文引用也要一起放掉，否则内存里还压着同一份大串；
             下次写入改为整份重新切块，结果正确 */
          chunkLastRaw.delete(k);
          var packedObj = { __memLz: 1, data: packed };
          mem.set(k, packedObj);
          /* 基线 / 最后一次写入若还是同一份原串，也改指向共享的压缩对象，别留一份明文副本 */
          if (viewBase.has(k) && viewBase.get(k) === cur) viewBase.set(k, packedObj);
          var lw0 = lastWrite.get(k);
          if (lw0 && lw0.raw === cur) lw0.raw = packedObj;
          if (lw0 && lw0.base === cur) lw0.base = packedObj;
        }
      }
      setTimeout(next, 0);
    }
    next();
  }
  function scheduleMemColdSweep(delay) {
    try { if (window.parent !== window) return; } catch (e) { return; }
    if (memLzTimer || memLzBusy) return;
    memLzTimer = setTimeout(function () {
      memLzTimer = 0;
      sweepMemColdData();
    }, delay == null ? 5000 : delay);
  }
  /* 把已有库里还没压缩的大文本/分块分批改成压缩格式（不改键名、不改内容、无损） */
  var existingCompressDone = false;
  var existingCompressRunning = false;
  var existingCompressSkipped = null;
  function compressExistingStored(opts) {
    opts = opts || {};
    if (mode !== 'idb' || !db || existingCompressRunning) {
      return Promise.resolve({ ok: false, compressed: 0, scanned: 0, savedChars: 0, remaining: -1 });
    }
    if (!canCompressStored()) return Promise.resolve({ ok: true, compressed: 0, scanned: 0, savedChars: 0, remaining: 0, done: true });
    existingCompressRunning = true;
    var maxCount = Math.max(1, Number(opts.maxCount) || 12);
    var maxChars = Math.max(1000000, Number(opts.maxChars) || 4000000);
    var database = db;
    var candidates = [];
    var scanned = 0;
    var collected = 0;
    return new Promise(function (resolve) {
      var done = false;
      function fail() {
        if (done) return;
        done = true;
        existingCompressRunning = false;
        resolve({ ok: false, compressed: 0, scanned: scanned, savedChars: 0, remaining: -1 });
      }
      try {
        var tx = database.transaction(STORE, 'readonly');
        var store = tx.objectStore(STORE);
        var req = store.openCursor();
        req.onsuccess = function () {
          var cur = req.result;
          if (cur) {
            var k = String(cur.key);
            var v = cur.value;
            scanned++;
            if (!existingCompressSkipped) existingCompressSkipped = new Set();
            if (typeof v === 'string' && v.length >= STORED_COMPRESS_MIN_CHARS &&
                !existingCompressSkipped.has(k) &&
                (k.indexOf('yanio.') === 0 || k.indexOf(CHUNK_PREFIX) === 0)) {
              candidates.push({ key: k, raw: v });
              collected += v.length;
            }
            if (candidates.length >= maxCount || collected >= maxChars) {
              done = true;
              resolve({ ok: true, phase: 'scan', candidates: candidates, scanned: scanned });
              return;
            }
            try { cur.continue(); } catch (e) { done = true; resolve({ ok: true, phase: 'scan', candidates: candidates, scanned: scanned }); }
          } else {
            done = true;
            resolve({ ok: true, phase: 'scan', candidates: candidates, scanned: scanned });
          }
        };
        req.onerror = fail;
        tx.onabort = fail;
      } catch (e) { fail(); }
    }).then(function (scan) {
      if (!scan || !scan.ok) return scan;
      var list = scan.candidates || [];
      if (!list.length) {
        existingCompressDone = true;
        existingCompressRunning = false;
        return { ok: true, compressed: 0, scanned: scan.scanned || scanned, savedChars: 0, remaining: 0, done: true };
      }
      var idx = 0;
      function compressNext() {
        if (idx >= list.length) return Promise.resolve();
        var c = list[idx++];
        return compressStoredText(c.raw).then(function (stored) {
          if (isCompressedStored(stored)) c.stored = stored;
          else if (existingCompressSkipped) existingCompressSkipped.add(c.key);
          return compressNext();
        });
      }
      return compressNext().then(function () {
        var todo = list.filter(function (c) { return c.stored; });
        if (!todo.length) {
          existingCompressRunning = false;
          return { ok: true, compressed: 0, scanned: scan.scanned || scanned, savedChars: 0, remaining: 0, done: false };
        }
        return new Promise(function (resolve) {
          try {
            var tx2 = database.transaction(STORE, 'readwrite');
            var st2 = tx2.objectStore(STORE);
            var keep = todo.length;
            var changed = 0;
            var savedChars = 0;
            var failed = false;
            todo.forEach(function (c) {
              var g = st2.get(c.key);
              g.onsuccess = function () {
                if (failed) return;
                if (g.result === c.raw) {
                  st2.put(c.stored, c.key);
                  changed++;
                  savedChars += Math.max(0, c.raw.length - storedApproxSize(c.stored));
                }
                if (--keep === 0) {
                  failed = true;
                  resolve({ ok: true, compressed: changed, scanned: scan.scanned || scanned, savedChars: savedChars, remaining: -1 });
                }
              };
              g.onerror = function () {
                if (failed) return;
                failed = true;
                resolve({ ok: false, compressed: changed, scanned: scan.scanned || scanned, savedChars: savedChars, remaining: -1 });
              };
            });
            tx2.onerror = function () {
              if (failed) return;
              failed = true;
              resolve({ ok: false, compressed: changed, scanned: scan.scanned || scanned, savedChars: savedChars, remaining: -1 });
            };
            tx2.onabort = function () {
              if (!failed) { failed = true; resolve({ ok: false, compressed: 0, scanned: scan.scanned || scanned, savedChars: 0, remaining: -1 }); }
            };
          } catch (e) {
            resolve({ ok: false, compressed: 0, scanned: scan.scanned || scanned, savedChars: 0, remaining: -1 });
          }
        });
      });
    }).then(function (res) {
      existingCompressRunning = false;
      return res;
    }, function () {
      existingCompressRunning = false;
      return { ok: false, compressed: 0, scanned: scanned, savedChars: 0, remaining: -1 };
    });
  }
  function scheduleExistingCompress(delay) {
    try { if (window.parent !== window) return; } catch (e) { return; }
    if (existingCompressDone || existingCompressRunning || !canCompressStored()) return;
    setTimeout(function () {
      if (existingCompressDone || existingCompressRunning) return;
      compressExistingStored({ maxCount: 8, maxChars: 3000000 }).then(function (r) {
        if (!r || !r.ok) return;
        if (r.done) return;
        scheduleExistingCompress(1200);
      }, function () {});
    }, delay == null ? 6000 : delay);
  }

  function encodeStoredPlans(plans) {
    if (!canCompressStored()) return Promise.resolve();
    var jobs = [];
    plans.forEach(function (p) {
      if (p.kind === 'chunk') {
        for (var i = 0; i < p.puts.length; i++) {
          if (p.puts[i].text.length < STORED_COMPRESS_MIN_CHARS) continue;
          (function (item) {
            jobs.push(function () {
              return compressStoredText(item.text).then(function (stored) {
                item.stored = stored;
                item.storedLen = storedApproxSize(stored);
              });
            });
          })(p.puts[i]);
        }
      } else if (p.kind === 'set' && p.value.length >= STORED_COMPRESS_MIN_CHARS) {
        jobs.push(function () {
          return compressStoredText(p.value).then(function (stored) {
            p.stored = stored;
          });
        });
      }
    });
    if (!jobs.length) return Promise.resolve();
    var next = 0;
    function worker() {
      if (next >= jobs.length) return Promise.resolve();
      var job = jobs[next++];
      return job().then(worker, worker);
    }
    var workers = [];
    var n = Math.min(STORED_COMPRESS_CONCURRENCY, jobs.length);
    for (var wi = 0; wi < n; wi++) workers.push(worker());
    return Promise.all(workers).then(function () {}, function () {});
  }

  /* 启动时一次性把所有键与分块在同一个只读事务里读完：
     - 同一事务=同一快照，不会出现「旧 manifest + 已被并发提交删掉的新块」的撕裂；
     - 每块只读一次（旧实现 cursor 扫一遍再逐 manifest 重读一遍）；
     - 任意 manifest 引用的分块缺失 / 读取失败都整体判失败，不再静默丢键后覆盖历史。 */
  function readAll(database) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        resolve(v);
      }
      try {
        var tx = database.transaction(STORE, 'readonly');
        var store = tx.objectStore(STORE);
        var out = new Map();
        chunkIndex.clear();
        chunkLastRaw.clear();
        var outstanding = 0;
        var reading = false;
        function fail() { finish(null); }
        function settleIfDone() {
          if (reading && outstanding <= 0) finish(out);
        }
        var nativeOverlayKeys = null;
        function hasNativeOverlay(key) {
          if (!nativeLS) return false;
          if (!nativeOverlayKeys) {
            nativeOverlayKeys = Object.create(null);
            try {
              for (var ni = 0; ni < nativeLS.length; ni++) {
                var nk = nativeLS.key(ni);
                if (!nk) continue;
                if (nk.indexOf('yanio.') === 0) nativeOverlayKeys[nk] = 1;
                else if (nk.indexOf(WAL_PREFIX) === 0) {
                  try { nativeOverlayKeys[decodeURIComponent(nk.slice(WAL_PREFIX.length))] = 1; } catch (e) {}
                }
              }
            } catch (e) {}
          }
          return !!nativeOverlayKeys[key];
        }
        /* 冷键启动时保留压缩态：非分块保留磁盘 deflate 字节，分块保留块数组；等真正访问再同步解压 */
        function coldKeepFor(key) {
          return isColdMemKey(key) && !hasNativeOverlay(key) && typeof TextDecoder === 'function';
        }
        function readManifest(key, hashes, cold, lensHint) {
          if (!hashes.length) {
            out.set(key, '');
            chunkIndex.set(key, { hashes: [], lens: [] });
            chunkLastRaw.set(key, '');
            return;
          }
          /* 同一文档里重复的分块哈希只取一次 */
          var uniq = [];
          var posByHash = Object.create(null);
          var positions = [];
          for (var i = 0; i < hashes.length; i++) {
            var h = hashes[i];
            if (posByHash[h] == null) {
              posByHash[h] = uniq.length;
              uniq.push(h);
            }
            positions.push(posByHash[h]);
          }
          if (cold) {
            var cparts = new Array(uniq.length);
            var cleft = uniq.length;
            outstanding++;
            uniq.forEach(function (h, idx) {
              var rq;
              try { rq = store.get(chunkKeyFor(key, h)); }
              catch (e) { fail(); return; }
              rq.onsuccess = function () {
                if (done) return;
                if (rq.result == null) { fail(); return; }
                cparts[idx] = rq.result;
                if (--cleft === 0) {
                  var arr = [];
                  for (var pi = 0; pi < positions.length; pi++) arr.push(cparts[positions[pi]]);
                  out.set(key, { __memChunks: 1, parts: arr });
                  var ln = (Array.isArray(lensHint) && lensHint.length === hashes.length) ? lensHint.slice() : null;
                  if (!ln) {
                    ln = [];
                    for (var li = 0; li < hashes.length; li++) ln.push(0);
                  }
                  chunkIndex.set(key, { hashes: hashes, lens: ln });
                  chunkLastRaw.delete(key);
                  outstanding--;
                  settleIfDone();
                }
              };
              rq.onerror = fail;
            });
            return;
          }
          var parts = new Array(uniq.length);
          var left = uniq.length;
          outstanding++;
          uniq.forEach(function (h, idx) {
            var rq;
            try { rq = store.get(chunkKeyFor(key, h)); }
            catch (e) { fail(); return; }
            rq.onsuccess = function () {
              if (done) return;
              var rv = rq.result;
              if (rv == null) { fail(); return; }
              var applyPart = function (text) {
                if (done) return;
                parts[idx] = String(text == null ? '' : text);
                if (--left === 0) {
                  var all = [];
                  for (var pi = 0; pi < positions.length; pi++) all.push(parts[positions[pi]]);
                  var lens = [];
                  for (var li = 0; li < all.length; li++) lens.push(all[li].length);
                  var raw = all.join('');
                  out.set(key, raw);
                  chunkIndex.set(key, { hashes: hashes, lens: lens });
                  chunkLastRaw.set(key, raw);
                  outstanding--;
                  settleIfDone();
                }
              };
              if (isCompressedStored(rv)) {
                decodeStoredValue(rv).then(applyPart, fail);
              } else {
                applyPart(String(rv));
              }
            };
            rq.onerror = fail;
          });
        }
        function handleValue(key, value, cold, lensHint) {
          if (value && typeof value === 'object' && value.__yanio_chunks) {
            var hashes = Array.isArray(value.hashes) ? value.hashes.slice() : [];
            var ln = Array.isArray(lensHint) ? lensHint : (Array.isArray(value.lens) ? value.lens : null);
            readManifest(key, hashes, !!cold, ln);
          } else if (cold && isCompressedStored(value)) {
            out.set(key, { __memDeflate: 1, data: value.data });
          } else if (cold && typeof value === 'string' && value.length >= MEM_LZ_MIN_CHARS) {
            var packed = lzEncodeString(value);
            if (packed) out.set(key, { __memLz: 1, data: packed });
            else out.set(key, value);
          } else {
            out.set(key, value == null ? '' : String(value));
          }
        }
        function startWithKeys(keys) {
          if (done) return;
          var dataKeys = [];
          for (var i = 0; i < keys.length; i++) {
            var k = String(keys[i]);
            if (k.indexOf(CHUNK_PREFIX) === 0 || k.indexOf(PENDING_PREFIX) === 0) continue;
            dataKeys.push(k);
          }
          reading = true;
          if (!dataKeys.length) { settleIfDone(); return; }
          dataKeys.forEach(function (key) {
            outstanding++;
            var rq;
            try { rq = store.get(key); }
            catch (e) { outstanding--; fail(); return; }
            rq.onsuccess = function () {
              if (done) return;
              var rv = rq.result;
              var cold = coldKeepFor(key);
              if (cold) {
                if (isCompressedStored(rv)) {
                  out.set(key, { __memDeflate: 1, data: rv.data });
                  outstanding--;
                  settleIfDone();
                  return;
                }
                if (rv && typeof rv === 'object' && rv.__yanio_chunks) {
                  var hs = Array.isArray(rv.hashes) ? rv.hashes.slice() : [];
                  var ln = Array.isArray(rv.lens) ? rv.lens : null;
                  readManifest(key, hs, true, ln);
                  outstanding--;
                  settleIfDone();
                  return;
                }
                handleValue(key, rv, true, null);
                outstanding--;
                settleIfDone();
                return;
              }
              if (isCompressedStored(rv)) {
                decodeStoredValue(rv).then(function (text) {
                  if (done) return;
                  handleValue(key, text, false, null);
                  outstanding--;
                  settleIfDone();
                }, fail);
              } else {
                handleValue(key, rv, false, null);
                outstanding--;
                settleIfDone();
              }
            };
            rq.onerror = fail;
          });
        }
        tx.onabort = fail;
        tx.onerror = fail;
        /* 异步解压进行中时事务会先完成：只有没有未完成读取/解压时才收口 */
        tx.oncomplete = function () { if (!done && reading && outstanding <= 0) finish(out); };
        if (typeof store.getAllKeys === 'function') {
          var keysReq = store.getAllKeys();
          keysReq.onsuccess = function () { startWithKeys(keysReq.result || []); };
          keysReq.onerror = fail;
        } else {
          var keys = [];
          var curReq = store.openKeyCursor();
          curReq.onsuccess = function () {
            var cur = curReq.result;
            if (cur) {
              keys.push(cur.key);
              try { cur.continue(); } catch (e) { fail(); }
            } else {
              startWithKeys(keys);
            }
          };
          curReq.onerror = fail;
        }
      } catch (e) { finish(null); }
    });
  }

  /* 非关键偏好类键不需要严格刷盘：事务统一放宽为 relaxed，移动端连续写更顺滑 */
  var RELAXED_KEY_PREFIXES = [
    'yanio.prefs.v1', 'yanio.stk.v1', 'yanio.usage.v1',
    'yanio.watch.ui', 'yanio.backup.v1', 'yanio.beta.v1'
  ];
  function isRelaxedKey(key) {
    key = String(key);
    if (key.indexOf('__') === 0) return false;
    for (var i = 0; i < RELAXED_KEY_PREFIXES.length; i++) {
      if (key === RELAXED_KEY_PREFIXES[i] || key.indexOf(RELAXED_KEY_PREFIXES[i] + '.') === 0) return true;
    }
    return false;
  }

  function makeTx(database, modeName, relaxed) {
    if (modeName === 'readwrite' && relaxed) {
      try { return database.transaction(STORE, modeName, { durability: 'relaxed' }); }
      catch (e) {}
    }
    try { return database.transaction(STORE, modeName, { durability: 'strict' }); }
    catch (e) { return database.transaction(STORE, modeName); }
  }

  /* 探测旧 yanio-chat 库：返回 { ok, db }。
     ok=true 表示确认了库存在或不存在；ok=false 表示超时/报错，不能据此认定“没有旧数据”。 */
  function openLegacyChat() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve({ ok: true, db: null });
      var req;
      try { req = indexedDB.open(LEGACY_CHAT_DB); } catch (e) { return resolve({ ok: false, db: null }); }
      var settled = false;
      var timer = setTimeout(function () {
        /* iOS 存储繁忙时旧库探测不能把整次启动拖到 8 秒超时（会退回空的原生存储） */
        try { if (req.result && req.result.close) req.result.close(); } catch (e) {}
        done({ ok: false, db: null });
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
        done({ ok: true, db: null });
      };
      req.onsuccess = function () { done({ ok: true, db: req.result }); };
      req.onerror = function () { done({ ok: false, db: null }); };
      req.onblocked = function () { done({ ok: false, db: null }); };
    });
  }

  function readLegacyChat() {
    return openLegacyChat().then(function (res) {
      if (!res || !res.ok) return { ok: false, raw: null };
      var database = res.db;
      if (!database) return { ok: true, raw: null };
      return new Promise(function (resolve) {
        var closed = false;
        var timer = setTimeout(function () { done({ ok: false, raw: null }); }, 1800);
        function done(out) {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          try { database.close(); } catch (e) {}
          resolve(out);
        }
        try {
          if (!database.objectStoreNames.contains(LEGACY_CHAT_STORE)) return done({ ok: true, raw: null });
          var tx = database.transaction(LEGACY_CHAT_STORE, 'readonly');
          var req = tx.objectStore(LEGACY_CHAT_STORE).get(LEGACY_CHAT_REC);
          req.onsuccess = function () {
            done({ ok: true, raw: typeof req.result === 'string' && req.result ? req.result : null });
          };
          req.onerror = function () { done({ ok: false, raw: null }); };
          tx.onabort = function () { done({ ok: false, raw: null }); };
        } catch (e) { done({ ok: false, raw: null }); }
      });
    });
  }

  function clearLegacyChat() {
    return openLegacyChat().then(function (res) {
      var database = res && res.db;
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

  /* 跑一个写事务：带超时与完成/错误兜底 */
  function runWriteTx(database, relaxed, work) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = null;
      var tx = null;
      function finish(ok) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(ok);
      }
      try {
        tx = makeTx(database, 'readwrite', relaxed);
        var store = tx.objectStore(STORE);
        work(store);
        tx.oncomplete = function () { finish(true); };
        tx.onerror = function () { finish(false); };
        tx.onabort = function () { finish(false); };
        /* 手机切后台 / 连接异常时事务可能既不完成也不报错，卡住会让之后所有写入一直排队 */
        timer = setTimeout(function () {
          try { if (tx) tx.abort(); } catch (e) {}
          finish(false);
        }, TX_TIMEOUT);
      } catch (e) {
        try { if (tx) tx.abort(); } catch (e2) {}
        finish(false);
      }
    });
  }

  /* 提交一批写入。大值分块拆成两阶段：
     1) 先把新增分块按体积上限分批写入（此时旧 manifest 仍指向旧块，可读）；
     2) 最后一个/几个事务再原子地切换 manifest、写入普通值、删除旧块。
     任一阶段失败都返回 false，旧 manifest 与旧块保持完整，重试可幂等覆盖。 */
  function applyBatch(database, batch) {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(ok) {
        if (settled) return;
        settled = true;
        resolve(ok);
      }
      var plans = [];
      /* 同一 key 重复出现时只保留最后一条，避免基于旧 chunkIndex 生成多余分块 */
      if (batch.length > 1) {
        var dedup = new Map();
        batch.forEach(function (entry) { dedup.set(String(entry[0]), entry); });
        if (dedup.size !== batch.length) batch = Array.from(dedup.values());
      }
      var allRelaxed = batch.length > 0;
      for (var ri = 0; ri < batch.length; ri++) {
        if (!isRelaxedKey(batch[ri][0])) { allRelaxed = false; break; }
      }
      batch.forEach(function (entry) {
        var key = String(entry[0]);
        var value = entry[1];
        var oldEntry = chunkIndex.get(key) || null;
        var oldHashes = oldEntry ? oldEntry.hashes : null;
        if (value == null) {
          var delHashes = [];
          if (oldHashes) {
            var seenDel = Object.create(null);
            oldHashes.forEach(function (h) { if (!seenDel[h]) { seenDel[h] = 1; delHashes.push(h); } });
          }
          plans.push({ kind: 'del', key: key, dels: delHashes });
          return;
        }
        var str = typeof value === 'string' ? value : String(value);
        if (str.length >= CHUNK_MIN_CHARS) {
          var oldRaw = chunkLastRaw.get(key);
          var items = buildChunkItems(oldRaw, oldEntry, str);
          var hashes = [];
          var lens = [];
          var newSet = Object.create(null);
          var oldSet2 = Object.create(null);
          if (oldHashes) oldHashes.forEach(function (h) { oldSet2[h] = 1; });
          var puts = [];
          for (var i = 0; i < items.length; i++) {
            var it = items[i];
            hashes.push(it.hash);
            lens.push(it.len);
            if (newSet[it.hash]) continue;
            newSet[it.hash] = 1;
            if (!oldSet2[it.hash] && it.text != null) puts.push({ key: key, hash: it.hash, text: it.text });
          }
          var dels = [];
          if (oldHashes) {
            var seenDel2 = Object.create(null);
            oldHashes.forEach(function (oh) {
              if (!newSet[oh] && !seenDel2[oh]) { seenDel2[oh] = 1; dels.push(oh); }
            });
          }
          plans.push({ kind: 'chunk', key: key, raw: str, hashes: hashes, lens: lens, puts: puts, dels: dels });
        } else {
          var delHashes2 = [];
          if (oldHashes) {
            var seenDel3 = Object.create(null);
            oldHashes.forEach(function (oh) { if (!seenDel3[oh]) { seenDel3[oh] = 1; delHashes2.push(oh); } });
          }
          plans.push({ kind: 'set', key: key, value: str, dels: delHashes2 });
        }
      });
      function markPlansDone() {
        plans.forEach(function (p) {
          if (p.kind === 'chunk') {
            chunkIndex.set(p.key, { hashes: p.hashes, lens: p.lens });
            chunkLastRaw.set(p.key, p.raw);
          } else {
            chunkIndex.delete(p.key);
            chunkLastRaw.delete(p.key);
          }
        });
      }
      /* 分块写入前先落「写入中」标记：分块与 manifest 跨多个事务提交，
         中间若有别的标签页 / 自动清理跑孤立分块 GC，它们能看到标记、不误删新分块 */
      function writePendingMarkers() {
        var keys = [];
        plans.forEach(function (p) {
          if (p.kind === 'chunk' && p.puts.length) keys.push(p.key);
        });
        if (!keys.length) return Promise.resolve(true);
        var now = Date.now();
        return runWriteTx(database, allRelaxed, function (store) {
          for (var i = 0; i < keys.length; i++) store.put(now, pendingKeyFor(keys[i]));
        });
      }
      function writeChunkGroups() {
        var allPuts = [];
        plans.forEach(function (p) {
          if (p.kind === 'chunk') {
            for (var pi = 0; pi < p.puts.length; pi++) allPuts.push(p.puts[pi]);
          }
        });
        if (!allPuts.length) return Promise.resolve(true);
        var groups = [];
        var cur = [];
        var chars = 0;
        allPuts.forEach(function (item) {
          var len = (item.storedLen != null ? item.storedLen : item.text.length) + item.key.length + 48;
          if (cur.length && (chars + len > TX_MAX_CHARS || cur.length >= 120)) {
            groups.push(cur);
            cur = [];
            chars = 0;
          }
          cur.push(item);
          chars += len;
        });
        if (cur.length) groups.push(cur);
        var idx = 0;
        function step() {
          if (idx >= groups.length) return Promise.resolve(true);
          var group = groups[idx++];
          return runWriteTx(database, allRelaxed, function (store) {
            for (var gi = 0; gi < group.length; gi++) {
              var item = group[gi];
              store.put(item.stored !== undefined ? item.stored : item.text, chunkKeyFor(item.key, item.hash));
            }
          }).then(function (ok) {
            if (!ok) return false;
            return step();
          });
        }
        return step();
      }
      function writeMetaGroups() {
        var groups = [];
        var cur = [];
        var ops = 0;
        plans.forEach(function (p) {
          var count = 1 + (p.dels ? p.dels.length : 0);
          if (cur.length && (ops + count > 800 || cur.length >= 120)) {
            groups.push(cur);
            cur = [];
            ops = 0;
          }
          cur.push(p);
          ops += count;
        });
        if (cur.length) groups.push(cur);
        var idx = 0;
        function step() {
          if (idx >= groups.length) return Promise.resolve(true);
          var group = groups[idx++];
          return runWriteTx(database, allRelaxed, function (store) {
            group.forEach(function (p) {
              for (var di = 0; di < p.dels.length; di++) store.delete(chunkKeyFor(p.key, p.dels[di]));
              if (p.kind === 'del') {
                store.delete(p.key);
              } else if (p.kind === 'set') {
                store.put(p.stored !== undefined ? p.stored : p.value, p.key);
              } else {
                store.put({ __yanio_chunks: 1, hashes: p.hashes, lens: p.lens }, p.key);
                /* 与 manifest 同事务清掉写入中标记 */
                if (p.puts.length) store.delete(pendingKeyFor(p.key));
              }
            });
          }).then(function (ok) {
            if (!ok) return false;
            return step();
          });
        }
        return step();
      }
      encodeStoredPlans(plans).then(function () {
        return writePendingMarkers();
      }).then(function (ok) {
        if (!ok) return finish(false);
        return writeChunkGroups();
      }).then(function (ok) {
        if (!ok) return finish(false);
        return writeMetaGroups().then(function (ok2) {
          if (!ok2) return finish(false);
          markPlansDone();
          finish(true);
        }, function () { finish(false); });
      }, function () { finish(false); });
    });
  }

  function pendingKeyFor(key) { return PENDING_PREFIX + encodeURIComponent(String(key)); }
  function chunkOwnerKeyFromKey(chunkKey) {
    try {
      var s = String(chunkKey);
      if (s.indexOf(CHUNK_PREFIX) !== 0) return '';
      var body = s.slice(CHUNK_PREFIX.length);
      var ci = body.lastIndexOf(':');
      if (ci <= 0) return '';
      return decodeURIComponent(body.slice(0, ci));
    } catch (e) { return ''; }
  }

  /* 回收没有任何 manifest 引用的孤立分块。
     注意：分块与 manifest 分多个事务提交（applyBatch），另一个标签页 / 自动清理可能插在中间；
     所以带「写入中」标记（PENDING_PREFIX）的键的新分块一律不当垃圾，等 manifest 提交事务清掉标记。 */
  function gcOrphanChunks() {
    return new Promise(function (resolve) {
      if (mode !== 'idb' || !db) return resolve({ ok: false, removed: 0, bytes: 0 });
      var done = false;
      var timer = setTimeout(function () { finish({ ok: false, removed: 0, bytes: 0 }); }, 15000);
      function finish(res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      }
      try {
        var tx = db.transaction(STORE, 'readwrite');
        var store = tx.objectStore(STORE);
        var chunkRecs = [];
        var referenced = Object.create(null);
        var pendingKeys = Object.create(null);
        var nowTs = Date.now();
        var result = { ok: true, removed: 0, bytes: 0 };
        var req = store.openCursor();
        req.onsuccess = function () {
          var cur = req.result;
          if (cur) {
            var k = String(cur.key);
            if (k.indexOf(PENDING_PREFIX) === 0) {
              var pts = Number(cur.value) || 0;
              if (!pts || nowTs - pts > PENDING_MAX_AGE_MS) {
                /* 上次写入中途失败留下的过期标记，顺手清掉 */
                store.delete(k);
              } else {
                try { pendingKeys[decodeURIComponent(k.slice(PENDING_PREFIX.length))] = 1; } catch (e) {}
              }
            } else if (k.indexOf(CHUNK_PREFIX) === 0) {
              var cv = cur.value;
              var cbytes = isCompressedStored(cv)
                ? (k.length * 2 + (cv.data.byteLength || cv.data.length || 0))
                : (k.length + (cv == null ? '' : String(cv)).length) * 2;
              chunkRecs.push({ k: k, bytes: cbytes });
            } else {
              var v = cur.value;
              if (v && typeof v === 'object' && v.__yanio_chunks && Array.isArray(v.hashes)) {
                var prefix = CHUNK_PREFIX + encodeURIComponent(k) + ':';
                for (var i = 0; i < v.hashes.length; i++) referenced[prefix + v.hashes[i]] = 1;
              }
            }
            try { cur.continue(); } catch (e) {}
          } else {
            for (var j = 0; j < chunkRecs.length; j++) {
              var rec = chunkRecs[j];
              if (!referenced[rec.k]) {
                var owner = chunkOwnerKeyFromKey(rec.k);
                if (owner && pendingKeys[owner]) continue;
                store.delete(rec.k);
                result.removed++;
                result.bytes += rec.bytes;
              }
            }
          }
        };
        tx.oncomplete = function () { finish(result); };
        tx.onerror = function () { finish({ ok: false, removed: 0, bytes: 0 }); };
        tx.onabort = function () { finish({ ok: false, removed: 0, bytes: 0 }); };
      } catch (e) { finish({ ok: false, removed: 0, bytes: 0 }); }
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
    cleanupOrphanWalValues();
    clearNativeTsKeys();
  }

  function clearNativeTsKeys() {
    if (!nativeLS) return;
    try { nativeLS.removeItem(NATIVE_TS_KEY); } catch (e) {}
    try {
      var list = [];
      for (var i = 0; i < nativeLS.length; i++) {
        var k = nativeLS.key(i);
        if (k && (k.indexOf(NATIVE_TS_PREFIX) === 0 || k.indexOf(DEGRADED_PREFIX) === 0)) list.push(k);
      }
      list.forEach(function (k) { try { nativeLS.removeItem(k); } catch (e1) {} });
    } catch (e) {}
  }

  function fallbackNative(batch, tsMap) {
    if (!nativeLS) {
      notifyFail('本地存储不可用，这次改动没保存上，正在重试');
      return false;
    }
    var failed = false;
    var written = [];
    var wmap = {};
    batch.forEach(function (entry) {
      try {
        if (entry[1] == null) {
          nativeLS.removeItem(entry[0]);
          nativeMirrored.delete(entry[0]);
        } else {
          nativeLS.setItem(entry[0], entry[1]);
          nativeMirrored.set(entry[0], (tsMap && tsMap[entry[0]]) || nextStamp());
        }
        written.push(entry[0]);
        if (tsMap && tsMap[entry[0]]) wmap[entry[0]] = tsMap[entry[0]];
      } catch (e) { failed = true; }
    });
    /* 记下原生这份的时间戳：下次启动 hydrate 时才能确定它比 IDB 里的旧值新 */
    if (written.length) markNativeTs(written, wmap);
    if (failed) notifyFail('IndexedDB 和本地缓冲都没写完整，数据还在内存里，正在自动重试');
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
    var batchBases = {};
    var deferred = [];
    batch.forEach(function (entry) {
      var k = entry[0];
      if (pendingTs.has(k)) tsMap[k] = pendingTs.get(k);
      var pb = pendingBase.has(k) ? pendingBase.get(k) : null;
      batchBases[k] = pb;
      pendingBase.delete(k);
      inflightBase.set(k, { base: pb, ts: tsMap[k] || 0, value: entry[1] });
      var sig = pendingSignal.get(k);
      if (sig) {
        pendingSignal.delete(k);
        deferred.push({ key: k, ts: tsMap[k] || 0, quiet: !!sig.quiet, value: entry[1], baseTs: Number(sig.baseTs) || 0 });
      }
    });
    pending.clear();
    batch.forEach(function (entry) { pendingTs.delete(entry[0]); });
    var nextTs = {};
    var curTs = (meta && meta.ts && typeof meta.ts === 'object') ? meta.ts : {};
    var nowMeta = Date.now();
    Object.keys(curTs).forEach(function (k) {
      var t = Number(curTs[k]) || 0;
      if (!(t > 0)) return;
      /* 只保留还存在的键、本批刚写/删的键，以及 7 天内的删除墓碑（防旧原生副本复活） */
      if (mem.has(k) || hasOwn(tsMap, k) || (nowMeta - t) < META_TS_KEEP_MS) nextTs[k] = curTs[k];
    });
    Object.keys(tsMap).forEach(function (k) { nextTs[k] = tsMap[k]; });
    inflightBatch = batch;
    inflightTs = tsMap;
    var chunks = splitBatchForTx(batch);
    if (!chunks.length) chunks.push([]);
    chunks[chunks.length - 1].push([META_KEY, JSON.stringify({ v: 1, ts: nextTs, lc: meta.lc ? 1 : 0 })]);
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
        var nowMerge = Date.now();
        Object.keys(merged).forEach(function (k) {
          var t = Number(merged[k]) || 0;
          if (!(t > 0)) { delete merged[k]; return; }
          if (!mem.has(k) && !pending.has(k) && (nowMerge - t) >= META_TS_KEEP_MS) delete merged[k];
        });
        meta = { v: 1, ts: merged, lc: meta.lc ? 1 : 0 };
        batch.forEach(function (entry) {
          var k = entry[0];
          dropWal(k, tsMap[k] || 0);
          /* 之前失败时写过原生兜底副本，IDB 这边已经补上了：清掉原生副本释放配额 */
          clearNativeMirror(k, tsMap[k] || 0);
        });
        if (!health.ok || retryMap.size) {
          health.ok = true;
          health.message = '';
          health.lastOkAt = Date.now();
          emitStorageState();
        }
      } else {
        cycleFailed = true;
        /* 写前日志留在原生 localStorage，下次启动按时间戳合并回 yanio-state */
        var natOk = fallbackNative(batch, tsMap);
        if (natOk) notifyFail('IndexedDB 写入失败，已先写入本地缓冲，正在自动重试');
        /* 数据不丢：放进重试队列，等 IDB 恢复后补写（新写入的 pending 优先） */
        var deferredInfo = {};
        deferred.forEach(function (it) {
          deferredInfo[it.key] = { quiet: it.quiet, baseTs: it.baseTs };
        });
        batch.forEach(function (entry) {
          var k = entry[0];
          if (pending.has(k)) return;
          var ts = tsMap[k] || nextStamp();
          var info = deferredInfo[k] || {};
          retryMap.set(k, {
            value: entry[1], ts: ts, base: hasOwn(batchBases, k) ? batchBases[k] : null,
            quiet: !!info.quiet, baseTs: Number(info.baseTs) || 0
          });
        });
        scheduleRetry(retryDelay);
        retryDelay = Math.min(retryDelay * 2, 60000);
        emitStorageState();
      }
      /* 大值 / 安静写入：成功落盘后才发失效信号，让其它窗口能安全地回读最新值；
         落盘失败（退回原生）时仍把值内联广播出去，保持与旧行为一致 */
      deferred.forEach(function (it) {
        if (ok) broadcast(it.key, null, false, it.ts, it.quiet, true, it.baseTs);
        else broadcast(it.key, it.value, false, it.ts, it.quiet, false, it.baseTs);
      });
      batch.forEach(function (entry) { inflightBase.delete(entry[0]); });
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

  function broadcast(key, newValue, isClear, ts, quiet, invalidate, baseTs) {
    if (!channel) return;
    try {
      var msg = { id: tabId + ':' + (++syncSeq), tab: tabId, key: key, clear: !!isClear, ts: ts || 0, quiet: !!quiet };
      /* 旧值由接收方从自己的内存里取，不再随广播传一份 */
      if (invalidate) msg.invalidate = true;
      else msg.newValue = newValue == null ? null : newValue;
      if (typeof baseTs === 'number' && baseTs >= 0) msg.baseTs = baseTs;
      channel.postMessage(msg);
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

  /* 统一通知：root 自己、共享同一存储的顶层/子 iframe、以及远端标签页。
     谁写的谁不收到自己的 storage 事件（和原生 localStorage 一致）；
     quiet 写入只更新内存 / DB，不派发事件。 */
  function notifyClients(srcOwner, key, oldValue, newValue, quiet, isClear) {
    if (quiet) return;
    if (srcOwner !== 'root') {
      dispatchStorage(isClear ? null : key, isClear ? null : oldValue, isClear ? null : newValue);
    }
    if (!clientSubs.size) return;
    clientSubs.forEach(function (fn, id) {
      if (id === srcOwner) return;
      try {
        fn({
          key: isClear ? null : key,
          oldValue: isClear ? null : oldValue,
          newValue: isClear ? null : newValue,
          clear: !!isClear,
          quiet: false
        });
      } catch (e) {}
    });
  }

  /* ---------- 三方合并（并发写保护） ----------
     基线 = 本帧调用方上次读到的值，本地 = 本帧刚算出的新值，远端 = mem 里已被其它窗口改过的值。
     对象按字段合并、带 id 的数组按 id 合并（聊天消息 / 动态 / 字卡都能保留双方新增），
     只有同一个标量被两边同时改成不同值才由本地覆盖。 */
  function isPlainObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function hasOwn(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }
  function deepEq(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return a === b;
    if (typeof a !== typeof b) return false;
    if (typeof a !== 'object') return false;
    var aArr = Array.isArray(a), bArr = Array.isArray(b);
    if (aArr !== bArr) return false;
    if (aArr) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!deepEq(a[i], b[i])) return false;
      }
      return true;
    }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var j = 0; j < ka.length; j++) {
      if (!hasOwn(b, ka[j]) || !deepEq(a[ka[j]], b[ka[j]])) return false;
    }
    return true;
  }
  function arrayHasIds(arr) {
    if (!Array.isArray(arr)) return false;
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (!isPlainObj(it) || it.id == null) return false;
    }
    return true;
  }
  function indexDeep(arr, v) {
    for (var i = 0; i < arr.length; i++) {
      if (deepEq(arr[i], v)) return i;
    }
    return -1;
  }
  function idMap(arr) {
    var out = Object.create(null);
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (isPlainObj(it) && it.id != null) out[String(it.id)] = it;
    }
    return out;
  }
  function mergeArrayById(b, l, r) {
    var bm = idMap(b), lm = idMap(l), rm = idMap(r);
    var order = [], seen = Object.create(null);
    function addIds(arr) {
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!isPlainObj(it) || it.id == null) continue;
        var id = String(it.id);
        if (seen[id]) continue;
        seen[id] = 1;
        order.push(id);
      }
    }
    addIds(l); addIds(r); addIds(b);
    var out = [];
    order.forEach(function (id) {
      var hasB = hasOwn(bm, id), hasL = hasOwn(lm, id), hasR = hasOwn(rm, id);
      var bv = hasB ? bm[id] : undefined;
      var lv = hasL ? lm[id] : undefined;
      var rv = hasR ? rm[id] : undefined;
      var val;
      var keep = true;
      if (hasL && hasR) {
        val = hasB ? mergeNode(bv, lv, rv) : mergeNode(undefined, lv, rv);
      } else if (hasL) {
        if (hasB && deepEq(lv, bv)) keep = false; /* 远端删了、本地没动 → 跟随删除 */
        else val = lv;                              /* 本地新增 / 本地改过 → 保留本地 */
      } else if (hasR) {
        if (hasB && deepEq(rv, bv)) keep = false; /* 本地删了、远端没动 → 跟随删除 */
        else val = rv;                              /* 远端新增 / 远端改过 → 保留远端 */
      } else keep = false;
      if (keep && val !== undefined) out.push(val);
    });
    /* 消息类数组都带 at：按时间排序，保证合并后顺序稳定 */
    if (out.length > 1) {
      var allAt = true;
      for (var i = 0; i < out.length; i++) {
        if (!isPlainObj(out[i]) || typeof out[i].at !== 'number') { allAt = false; break; }
      }
      if (allAt) {
        out.sort(function (x, y) {
          if (x.at !== y.at) return x.at - y.at;
          return String(x.id) < String(y.id) ? -1 : (String(x.id) > String(y.id) ? 1 : 0);
        });
      }
    }
    return out;
  }
  function mergeArray(b, l, r) {
    if (arrayHasIds(b) && arrayHasIds(l) && arrayHasIds(r) &&
        (b.length || l.length || r.length)) {
      return mergeArrayById(b, l, r);
    }
    var out = l.slice();
    for (var i = out.length - 1; i >= 0; i--) {
      var v = out[i];
      if (indexDeep(b, v) >= 0 && indexDeep(r, v) < 0) out.splice(i, 1);
    }
    for (var j = 0; j < r.length; j++) {
      var rv = r[j];
      if (indexDeep(out, rv) >= 0) continue;
      if (indexDeep(b, rv) >= 0) continue;
      out.push(rv);
    }
    return out;
  }
  function mergeObject(b, l, r) {
    if (!isPlainObj(b)) b = {};
    var out = {};
    var keys = [], seen = Object.create(null);
    function addKeys(o) {
      if (!isPlainObj(o)) return;
      var ks = Object.keys(o);
      for (var i = 0; i < ks.length; i++) {
        if (seen[ks[i]]) continue;
        seen[ks[i]] = 1;
        keys.push(ks[i]);
      }
    }
    addKeys(l); addKeys(r); addKeys(b);
    keys.forEach(function (k) {
      var hasB = hasOwn(b, k), hasL = hasOwn(l, k), hasR = hasOwn(r, k);
      if (hasL && hasR) {
        out[k] = mergeNode(hasB ? b[k] : undefined, l[k], r[k]);
      } else if (hasL) {
        if (hasB && deepEq(b[k], l[k])) return;
        out[k] = l[k];
      } else if (hasR) {
        if (hasB && deepEq(b[k], r[k])) return;
        out[k] = r[k];
      }
    });
    return out;
  }
  function mergeNode(b, l, r) {
    if (deepEq(l, r)) return l;
    if (deepEq(b, l)) return r;
    if (deepEq(b, r)) return l;
    if (Array.isArray(l) && Array.isArray(r)) {
      return mergeArray(Array.isArray(b) ? b : [], l, r);
    }
    if (isPlainObj(l) && isPlainObj(r)) return mergeObject(b, l, r);
    return l;
  }
  function mergeRawValues(baseRaw, localRaw, remoteRaw) {
    if (localRaw === remoteRaw) return localRaw;
    if (remoteRaw === baseRaw) return localRaw;
    if (localRaw === baseRaw) return remoteRaw;
    if (localRaw == null || remoteRaw == null) return localRaw;
    var b = null, l = null, r = null;
    try {
      l = JSON.parse(localRaw);
      r = JSON.parse(remoteRaw);
      b = baseRaw == null ? null : JSON.parse(baseRaw);
    } catch (e) {
      return localRaw;
    }
    if ((l === null || typeof l !== 'object') || (r === null || typeof r !== 'object')) return localRaw;
    try {
      return JSON.stringify(mergeNode(b, l, r));
    } catch (e) { return localRaw; }
  }

  /* 大值 / 安静写入的失效信号：回读 IndexedDB 里的最新值（发送方在事务落盘后才发信号）。
     manifest 与分块必须在同一个只读事务里读，避免跨事务读到撕裂的版本。 */
  function readKeyFromDb(key) {
    return new Promise(function (resolve) {
      if (!db) return resolve({ ok: false });
      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        resolve(v);
      }
      try {
        var tx = db.transaction(STORE, 'readonly');
        var store = tx.objectStore(STORE);
        var req = store.get(key);
        req.onsuccess = function () {
          if (done) return;
          var v = req.result;
          if (v && typeof v === 'object' && v.__yanio_chunks) {
            var hashes = Array.isArray(v.hashes) ? v.hashes : [];
            if (!hashes.length) {
              chunkIndex.set(key, { hashes: [], lens: [] });
              chunkLastRaw.set(key, '');
              return finish({ ok: true, value: '' });
            }
            var uniq = [];
            var posByHash = Object.create(null);
            var positions = [];
            for (var i = 0; i < hashes.length; i++) {
              var h = hashes[i];
              if (posByHash[h] == null) {
                posByHash[h] = uniq.length;
                uniq.push(h);
              }
              positions.push(posByHash[h]);
            }
            var parts = new Array(uniq.length);
            var left = uniq.length;
            uniq.forEach(function (h, idx) {
              var rq;
              try { rq = store.get(chunkKeyFor(key, h)); }
              catch (e) { finish({ ok: false }); return; }
              rq.onsuccess = function () {
                if (done) return;
                var rv = rq.result;
                if (rv == null) { finish({ ok: false }); return; }
                var applyPart = function (text) {
                  if (done) return;
                  parts[idx] = String(text == null ? '' : text);
                  if (--left === 0) {
                    var all = [];
                    for (var pi = 0; pi < positions.length; pi++) all.push(parts[positions[pi]]);
                    var raw = all.join('');
                    var lens = [];
                    for (var li = 0; li < all.length; li++) lens.push(all[li].length);
                    chunkIndex.set(key, { hashes: hashes, lens: lens });
                    chunkLastRaw.set(key, raw);
                    finish({ ok: true, value: raw });
                  }
                };
                if (isCompressedStored(rv)) {
                  decodeStoredValue(rv).then(applyPart, function () { finish({ ok: false }); });
                } else {
                  applyPart(String(rv));
                }
              };
              rq.onerror = function () { finish({ ok: false }); };
            });
            return;
          }
          /* 远端把它从大值改回了普通字符串：本地旧分块清单作废 */
          chunkIndex.delete(key);
          chunkLastRaw.delete(key);
          if (isCompressedStored(v)) {
            decodeStoredValue(v).then(function (text) {
              finish({ ok: true, value: text });
            }, function () { finish({ ok: false }); });
            return;
          }
          finish({ ok: true, value: v == null ? null : String(v) });
        };
        req.onerror = function () { finish({ ok: false }); };
        tx.onabort = function () { finish({ ok: false }); };
        tx.onerror = function () { finish({ ok: false }); };
      } catch (e) { finish({ ok: false }); }
    });
  }

  function reopenDbForRead() {
    var old = db;
    try { if (old && typeof old.close === 'function') old.close(); } catch (e) {}
    db = null;
    return openDB().then(function (ndb) {
      if (!ndb) return false;
      db = ndb;
      return true;
    }, function () { return false; });
  }

  function readKeyFromDbRetry(key, attempts) {
    var left = attempts == null ? 2 : attempts;
    return readKeyFromDb(key).then(function (res) {
      if (res && res.ok) return res;
      /* 连接可能被 iOS 挂起后失效：重开一次再读 */
      return reopenDbForRead().then(function (ok) {
        if (!ok) return { ok: false };
        return readKeyFromDb(key);
      }).then(function (res2) {
        if ((res2 && res2.ok) || left <= 0) return res2 || { ok: false };
        return new Promise(function (resolve) {
          setTimeout(function () {
            resolve(readKeyFromDbRetry(key, left - 1));
          }, 1200);
        });
      });
    });
  }

  function flushStaleInval() {
    if (!staleInval.size || mode !== 'idb') return;
    var items = Array.from(staleInval.entries());
    staleInval.clear();
    Promise.all(items.map(function (it) {
      var key = it[0];
      var rec = it[1];
      return readKeyFromDbRetry(key, 1).then(function (res) {
        if (!res || !res.ok) {
          if (!staleInval.has(key)) staleInval.set(key, rec);
          return;
        }
        applyRemoteResolved(rec.d, key, rec.rts, res.value);
      }, function () {
        if (!staleInval.has(key)) staleInval.set(key, rec);
      });
    })).then(function () {
      if (staleInval.size) {
        scheduleStaleInval(staleInvalDelay);
        staleInvalDelay = Math.min(staleInvalDelay * 2, 30000);
      } else {
        staleInvalDelay = 2000;
      }
    });
  }

  function scheduleStaleInval(delay) {
    if (staleInvalTimer) return;
    staleInvalTimer = setTimeout(function () {
      staleInvalTimer = null;
      flushStaleInval();
    }, delay == null ? staleInvalDelay : delay);
  }

  function applyRemoteValue(d, rawValue) {
    var key = String(d.key);
    var old = memGet(key);
    var next = rawValue == null ? null : String(rawValue);
    /* quiet（聊天草稿）只同步内存，不推进版本号，避免其它页面缓存失效后重解析整份聊天 */
    if (old !== next && !d.quiet) bumpKeyRev(key);
    if (next == null) {
      if (mem.has(key)) { memDrop(key); memKeysCache = null; }
    } else {
      if (old == null) memKeysCache = null;
      memStore(key, next);
    }
    /* quiet 写入（例如聊天草稿）只同步内存，不触发其它窗口的 storage 监听大解析 */
    if (!d.quiet) notifyClients('remote', key, old, next, false, false);
  }

  function scheduleFlushSoon() {
    if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
  }

  /* 把本地待写值（含刚合并进来的远端改动）重新排进待落盘队列 */
  function queueMergedPending(key, merged, baseRaw, rts) {
    var newTs = nextStamp();
    pending.set(key, merged);
    pendingTs.set(key, newTs);
    pendingBase.set(key, baseRaw);
    keyTs.set(key, newTs);
    pendingSignal.set(key, { quiet: false, baseTs: rts || 0 });
    var oldMem = memGet(key);
    memStore(key, merged);
    if (oldMem !== merged) {
      bumpKeyRev(key);
      notifyClients('remote', key, oldMem, merged, false, false);
    }
    if (rts && rts >= (Number(meta && meta.ts && meta.ts[key]) || 0)) {
      if (!meta.ts) meta.ts = {};
      meta.ts[key] = rts;
    }
    scheduleFlushSoon();
  }

  function applyRemoteResolved(d, key, rts, remoteRaw) {
    var quiet = !!d.quiet;
    var baseTsValid = typeof d.baseTs === 'number';
    var baseTs = baseTsValid ? d.baseTs : 0;
    var localPendingTs = pending.has(key) ? (Number(pendingTs.get(key)) || 0) : 0;
    if (localPendingTs) {
      /* 本地还有没落盘的更新：比远端新就保留本地；远端更新则先合并再落盘，别直接丢弃本地 */
      if (!rts || localPendingTs >= rts) return;
      var pRaw = pending.get(key);
      if (pRaw == null) return; /* 本地待删：保留删除意图 */
      if (remoteRaw == null) return; /* 远端删除：不吞掉本地新写的数据 */
      var pBase = pendingBase.has(key) ? pendingBase.get(key) : null;
      var merged = mergeRawValues(pBase, pRaw, remoteRaw);
      var newTs = nextStamp();
      pending.set(key, merged);
      pendingTs.set(key, newTs);
      pendingBase.set(key, remoteRaw);
      keyTs.set(key, newTs);
      if (!pendingSignal.has(key)) {
        pendingSignal.set(key, { quiet: quiet, baseTs: rts });
      }
      var oldMem1 = memGet(key);
      memStore(key, merged);
      if (oldMem1 !== merged) {
        if (!quiet) bumpKeyRev(key);
        if (!quiet) notifyClients('remote', key, oldMem1, merged, false, false);
      }
      if (rts >= (Number(meta && meta.ts && meta.ts[key]) || 0)) {
        if (!meta.ts) meta.ts = {};
        meta.ts[key] = rts;
      }
      scheduleFlushSoon();
      return;
    }
    var inf = inflightBase.get(key);
    if (inf) {
      /* 本帧的写入正在事务里：先合并到内存，等这次事务结束后再补写合并后的值 */
      if (!rts || inf.ts >= rts) return;
      if (remoteRaw == null) return;
      var merged2 = mergeRawValues(inf.base, inf.value, remoteRaw);
      if (merged2 !== inf.value || remoteRaw !== inf.value) {
        queueMergedPending(key, merged2, remoteRaw, rts);
      } else if (rts >= (Number(meta && meta.ts && meta.ts[key]) || 0)) {
        if (!meta.ts) meta.ts = {};
        meta.ts[key] = rts;
      }
      return;
    }
    var lw = lastWrite.get(key);
    var lwRaw = lw ? storedRawString(lw.raw) : null;
    if (lw && remoteRaw != null && mem.has(key) && memGet(key) === lwRaw &&
        baseTsValid && baseTs < lw.ts) {
      /* 远端写入的基线早于本帧刚落盘的那次写 → 两边是并发写的，合并后回写保证双方改动都在 */
      var merged3 = mergeRawValues(storedRawString(lw.base), lwRaw, remoteRaw);
      if (merged3 !== lwRaw || remoteRaw !== lwRaw) {
        queueMergedPending(key, merged3, remoteRaw, rts);
        return;
      }
      return;
    }
    var knownTs = Number(meta && meta.ts && meta.ts[key]) || 0;
    /* 不按 meta.ts 拒绝远端更新：系统时钟被回拨时旧时间戳会让之后的同步全部被吞；
       只保留「本地有更新的待落盘写入」这一层保护。 */
    if (rts && rts >= knownTs) {
      if (!meta.ts) meta.ts = {};
      meta.ts[key] = rts;
    }
    if (rts) keyTs.set(key, Math.max(Number(keyTs.get(key)) || 0, rts));
    if (lw && (!baseTsValid || baseTs >= lw.ts || rts >= lw.ts)) lastWrite.delete(key);
    /* 内联广播的远端更新不会带回 manifest；本地旧分块索引可能已过期，先作废 */
    if (!d.invalidate && chunkIndex.has(key)) {
      chunkIndex.delete(key);
      chunkLastRaw.delete(key);
    }
    applyRemoteValue(d, remoteRaw);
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
      memClear();
      memKeysCache = null;
      pending.clear();
      pendingTs.clear();
      pendingSignal.clear();
      pendingBase.clear();
      viewBase.clear();
      viewTs.clear();
      keyTs.clear();
      lastWrite.clear();
      inflightBase.clear();
      retryMap.clear();
      staleInval.clear();
      chunkIndex.clear();
      chunkLastRaw.clear();
      notifyClients('remote', null, null, null, false, true);
      return;
    }
    if (d.key == null) return;
    var key = String(d.key);
    var rts = Number(d.ts) || 0;
    if (d.invalidate) {
      var invPendingTs = pending.has(key) ? (Number(pendingTs.get(key)) || 0) : 0;
      if (invPendingTs && (!rts || invPendingTs >= rts)) return;
      readKeyFromDbRetry(key, 1).then(function (res) {
        if (!res || !res.ok) {
          /* 回读失败不能静默停在旧内存：放进补读队列后台重试，恢复后追上最新值 */
          staleInval.set(key, { d: d, rts: rts });
          scheduleStaleInval();
          return;
        }
        staleInval.delete(key);
        applyRemoteResolved(d, key, rts, res.value);
      });
      return;
    }
    applyRemoteResolved(d, key, rts, d.newValue == null ? null : String(d.newValue));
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

  function defineLocalStorage(obj) {
    try {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        enumerable: true,
        get: function () { return obj; }
      });
    } catch (e) {
      try {
        Object.defineProperty(Window.prototype, 'localStorage', {
          configurable: true,
          get: function () { return obj; }
        });
      } catch (e2) { return false; }
    }
    try { return window.localStorage === obj; } catch (e) { return false; }
  }

  /* 同源子 iframe 复用顶层页面的存储实例：不再各自读一整份 yanio-state 进内存，
     读 / 写经顶层统一走合并与落盘，storage 事件由顶层转发过来。 */
  function installProxy(rootYS) {
    if (!rootYS || typeof rootYS.__subscribe !== 'function' || typeof rootYS.__readForChild !== 'function' || !rootYS.shim) return false;
    var owner = tabId + ':px';
    var pViewBase = new Map();
    var pViewTs = new Map();
    var subId = null;
    function childLocalEvent(key) {
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: key } })); } catch (e) {}
    }
    function writeProxy(key, value, quiet) {
      key = String(key);
      value = String(value);
      var seen = pViewBase.has(key);
      var baseRaw = seen ? pViewBase.get(key) : null;
      var baseTs = seen ? (Number(pViewTs.get(key)) || 0) : 0;
      var ts = rootYS.__childSet(owner, key, value, seen, baseRaw, baseTs, !!quiet);
      pViewBase.set(key, value);
      pViewTs.set(key, Number(ts) || 0);
      if (!quiet) childLocalEvent(key);
    }
    var proxy = {
      get length() { return rootYS.shim.length; },
      key: function (index) { return rootYS.shim.key(index); },
      getItem: function (key) {
        key = String(key);
        var r = rootYS.__readForChild(key);
        pViewBase.set(key, r && r.value != null ? r.value : null);
        pViewTs.set(key, r && r.ts ? Number(r.ts) || 0 : 0);
        return r && r.value != null ? r.value : null;
      },
      setItem: function (key, value) { writeProxy(key, value, false); },
      removeItem: function (key) {
        key = String(key);
        rootYS.__childRemove(owner, key);
        pViewBase.set(key, null);
        var after = rootYS.__readForChild(key);
        pViewTs.set(key, after && after.ts ? Number(after.ts) || 0 : 0);
        childLocalEvent(key);
      },
      clear: function () {
        rootYS.__childClear(owner);
        pViewBase.clear();
        pViewTs.clear();
        childLocalEvent(null);
      }
    };
    if (!defineLocalStorage(proxy)) return false;
    subId = rootYS.__subscribe(function (ev) {
      if (!ev) return;
      if (ev.reload) { try { location.reload(); } catch (e) {} return; }
      if (ev.storageState) {
        try { window.dispatchEvent(new CustomEvent('yanio-storage-state', { detail: ev.storageState })); } catch (e) {}
        return;
      }
      if (ev.quiet) return;
      if (ev.clear) {
        pViewBase.clear();
        pViewTs.clear();
        dispatchStorage(null, null, null);
        return;
      }
      if (ev.key == null) return;
      var key = String(ev.key);
      var oldValue = ev.oldValue == null ? null : String(ev.oldValue);
      var newValue = ev.newValue == null ? null : String(ev.newValue);
      try { dispatchStorage(key, oldValue, newValue); } catch (e) {}
    }, owner);
    try {
      window.addEventListener('pagehide', function (e) {
        if (e && e.persisted) return;
        try { rootYS.__unsubscribe(subId); } catch (err) {}
      });
    } catch (e) {}
    window.YanioStorage.shim = proxy;
    window.YanioStorage.peek = function (key) {
      return typeof rootYS.peek === 'function' ? rootYS.peek(key) : null;
    };
    window.YanioStorage.setItemQuiet = function (key, value) {
      try { writeProxy(key, value, true); } catch (e) {}
    };
    window.YanioStorage.mode = function () { return 'idb'; };
    window.YanioStorage.compression = function () { return typeof rootYS.compression === 'function' ? rootYS.compression() : false; };
    window.YanioStorage.getUncached = function (key) { return typeof rootYS.getUncached === 'function' ? rootYS.getUncached(key) : null; };
    window.YanioStorage.compressExisting = function (opts) { return typeof rootYS.compressExisting === 'function' ? rootYS.compressExisting(opts) : Promise.resolve({ ok: false, compressed: 0, scanned: 0, savedChars: 0, remaining: -1 }); };
    window.YanioStorage.memoryStats = function () { return typeof rootYS.memoryStats === 'function' ? rootYS.memoryStats() : { rawKeys: 0, compressedKeys: 0, approxChars: 0, decodedChars: 0 }; };
    window.YanioStorage.rev = function (key) { return typeof rootYS.rev === 'function' ? rootYS.rev(key) : 0; };
    window.YanioStorage.walStats = function () { return typeof rootYS.walStats === 'function' ? rootYS.walStats() : { count: 0, bytes: 0 }; };
    window.YanioStorage.flush = function () { return rootYS.flush(); };
    window.YanioStorage.health = function () { return typeof rootYS.health === 'function' ? rootYS.health() : null; };
    window.YanioStorage.retry = function () { try { if (typeof rootYS.retry === 'function') rootYS.retry(); } catch (e) {} };
    window.YanioStorage.bulkBegin = function () { try { rootYS.bulkBegin(); } catch (e) {} };
    window.YanioStorage.bulkEnd = function () { try { rootYS.bulkEnd(); } catch (e) {} };
    window.YanioStorage.cas = function (key, baseRaw, nextRaw, quiet) {
      return rootYS.__cas(owner, key, baseRaw, nextRaw, quiet);
    };
    window.YanioStorage.version = function (key) {
      return typeof rootYS.version === 'function' ? rootYS.version(key) : 0;
    };
    window.YanioStorage.gcChunks = function () {
      return typeof rootYS.gcChunks === 'function' ? rootYS.gcChunks() : Promise.resolve({ ok: false, removed: 0, bytes: 0 });
    };
    return true;
  }

  function installShim(initial) {
    mem = initial;
    memKeysCache = null;
    decodedCache.clear();
    decodedCacheChars = 0;
    const keysList = function () {
      if (!memKeysCache) memKeysCache = Array.from(mem.keys());
      return memKeysCache;
    };
    function writeKey(key, value, quiet, baseOverride, srcOwner) {
      /* baseRawStored 若被内存冷压缩包成 {__memLz}，会解成明文再用 */
      key = String(key);
      value = String(value);
      const old = memGet(key);
      const baseSeen = baseOverride ? !!baseOverride.seen : viewBase.has(key);
      const baseRawStored = baseOverride ? (baseOverride.raw == null ? null : String(baseOverride.raw))
        : (baseSeen ? viewBase.get(key) : null);
      const baseRaw = baseRawStored && typeof baseRawStored === 'object' ? storedRawString(baseRawStored) : baseRawStored;
      const baseTs = baseOverride ? (Number(baseOverride.ts) || 0)
        : (viewTs.has(key) ? (Number(viewTs.get(key)) || 0)
          : (keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0));
      const intended = value;
      /* 调用方基于旧基线写回，但 mem 已经被别的窗口改过：先做三方合并再落盘 */
      if (baseSeen && old !== baseRaw && !bulkDepth) {
        value = mergeRawValues(baseRaw, intended, old);
      }
      if (old === value) {
        if (!baseOverride) {
          viewBase.set(key, intended);
          viewTs.set(key, keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0);
        }
        return keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0;
      }
      if (!quiet) bumpKeyRev(key);
      const ts = nextStamp();
      retryMap.delete(key);
      if (old == null) memKeysCache = null;
      memStore(key, value);
      if (key.indexOf('yanio.') === 0 && value.length >= MEM_LZ_MIN_CHARS && isColdMemKey(key) && !bulkDepth) {
        scheduleMemColdSweep(3500);
      }
      pending.set(key, value);
      pendingTs.set(key, ts);
      pendingBase.set(key, baseSeen ? baseRaw : null);
      /* 注意：baseRaw 上面已解成明文字符串，供合并与重试使用 */
      keyTs.set(key, ts);
      if (!baseOverride) {
        viewBase.set(key, intended);
        viewTs.set(key, ts);
      }
      lastWrite.set(key, { base: baseSeen ? baseRaw : null, ts: ts, raw: value });
      if (!bulkDepth) {
        /* 安静写入（草稿）不写同步 WAL；离开页面时 flushWalForUnflushed 会补一份 */
        if (!quiet) writeWal(key, value, ts);
        if (quiet || value.length > SYNC_MAX_CHARS) {
          pendingSignal.set(key, { quiet: !!quiet, baseTs: baseTs });
        } else {
          pendingSignal.delete(key);
          broadcast(key, value, false, ts, false, false, baseTs);
        }
        if (!quiet) {
          notifyClients(srcOwner || 'root', key, old, value, false, false);
          if (!srcOwner) notifyLocalWrite(key);
        }
      }
      if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
      return ts;
    }
    function removeKey(key, srcOwner) {
      key = String(key);
      if (!mem.has(key) && !retryMap.has(key)) return 0;
      retryMap.delete(key);
      const old = memGet(key);
      const ts = nextStamp();
      const baseTs = viewTs.has(key) ? (Number(viewTs.get(key)) || 0)
        : (keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0);
      const baseRawStored = viewBase.has(key) ? viewBase.get(key) : null;
      const baseRaw = baseRawStored && typeof baseRawStored === 'object' ? storedRawString(baseRawStored) : baseRawStored;
      bumpKeyRev(key);
      memDrop(key);
      memKeysCache = null;
      pending.set(key, null);
      pendingTs.set(key, ts);
      pendingBase.set(key, baseRaw);
      pendingSignal.delete(key);
      keyTs.set(key, ts);
      if (!srcOwner) {
        viewBase.set(key, null);
        viewTs.set(key, ts);
      }
      lastWrite.delete(key);
      if (!bulkDepth) {
        writeWal(key, null, ts);
        broadcast(key, null, false, ts, false, false, baseTs);
        notifyClients(srcOwner || 'root', key, old, null, false, false);
        if (!srcOwner) notifyLocalWrite(key);
      }
      if (!flushing && !bulkDepth) Promise.resolve().then(function () { runFlush(); });
      return ts;
    }
    function clearAll(srcOwner) {
      if (!mem.size && !retryMap.size) return;
      const keys = Array.from(mem.keys());
      const ts = nextStamp();
      keys.forEach(function (k) { bumpKeyRev(k); });
      memClear();
      memKeysCache = null;
      pendingSignal.clear();
      pendingBase.clear();
      retryMap.clear();
      viewBase.clear();
      viewTs.clear();
      keyTs.clear();
      lastWrite.clear();
      keys.forEach(function (k) {
        pending.set(k, null);
        pendingTs.set(k, ts);
        if (!bulkDepth) writeWal(k, null, ts);
      });
      if (!bulkDepth) {
        broadcast(null, null, true, ts);
        notifyClients(srcOwner || 'root', null, null, null, false, true);
        if (!srcOwner) notifyLocalWrite(null);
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
        const mv = mem.get(key);
        let v;
        if (isMemWrapper(mv)) {
          /* 冷数据基线直接存共享的压缩对象，避免 viewBase 又留一份明文大串 */
          v = memGet(key);
          viewBase.set(key, mv);
        } else {
          v = mv == null ? null : String(mv);
          viewBase.set(key, v);
        }
        viewTs.set(key, keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0);
        lastWrite.delete(key);
        return v;
      },
      setItem: function (key, value) { writeKey(key, value, false); },
      removeItem: function (key) { removeKey(key, null); },
      clear: function () { clearAll(null); }
    };
    childOps = {
      read: function (key) {
        key = String(key);
        return {
          value: memGet(key),
          ts: keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0
        };
      },
      set: function (ownerId, key, value, seen, baseRaw, baseTs, quiet) {
        return writeKey(String(key), String(value), !!quiet,
          { seen: !!seen, raw: baseRaw == null ? null : String(baseRaw), ts: Number(baseTs) || 0 },
          ownerId);
      },
      remove: function (ownerId, key) { removeKey(String(key), ownerId); },
      clear: function (ownerId) { clearAll(ownerId); },
      cas: function (ownerId, key, baseRaw, nextRaw, quiet) {
        key = String(key);
        var base = baseRaw == null ? null : String(baseRaw);
        var cur = memGet(key);
        if (cur !== base) return false;
        var baseTsVal = keyTs.has(key) ? (Number(keyTs.get(key)) || 0) : 0;
        writeKey(key, nextRaw == null ? '' : String(nextRaw), !!quiet,
          { seen: true, raw: base, ts: baseTsVal }, ownerId || null);
        return true;
      }
    };
    if (!defineLocalStorage(shim)) return false;
    window.YanioStorage.shim = shim;
    /* 只读内存、不更新“调用方基线”：给保存提示之类的内部包装用，避免每次写前
       顺手 getItem 把并发写的三方合并基线冲掉 */
    window.YanioStorage.peek = function (key) {
      key = String(key);
      return memGet(key);
    };
    /* 安静写入：同步内存 / 落 IDB / 同步其它窗口内存，但不派发 storage 事件，
       用于聊天草稿这类高频、其它页面无需重解析整份聊天记录的小改动。 */
    window.YanioStorage.setItemQuiet = function (key, value) {
      try { writeKey(key, value, true); } catch (e) {}
    };
    return true;
  }

  function hydrate() {
    hydrateFailReason = '';
    hydratePhase = 'open';
    return openDB().then(function (database) {
      if (finished) return false;
      if (!database) { hydrateFailReason = 'open'; return false; }
      db = database;
      hydratePhase = 'read';
      return readAll(database).then(function (stored) {
        if (finished) return false;
        if (!stored) {
          /* 分块缺失 / 读取失败：宁可整次判失败重试，也不能带着缺键的“空库”继续启动 */
          hydrateFailReason = 'read';
          return false;
        }
        hydratePhase = 'write';
        /* 取出上次成功落盘的键时间戳（不暴露给应用） */
        var loadMeta = { v: 1, ts: {}, lc: 0 };
        if (stored.has(META_KEY)) {
          try {
            var parsedMeta = JSON.parse(String(stored.get(META_KEY) || '{}'));
            if (parsedMeta && typeof parsedMeta === 'object' && parsedMeta.ts && typeof parsedMeta.ts === 'object') {
              Object.keys(parsedMeta.ts).forEach(function (k) {
                var n = Number(parsedMeta.ts[k]);
                if (isFinite(n) && n > 0) loadMeta.ts[String(k)] = n;
              });
            }
            if (parsedMeta && parsedMeta.lc) loadMeta.lc = 1;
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
        /* 旧 yanio-chat 探测只做一次：完成后在 meta 记 lc 标记，之后启动直接跳过 */
        var legacyCheck = loadMeta.lc ? Promise.resolve({ ok: true, raw: null, skipped: true }) : readLegacyChat();
        return legacyCheck.then(function (legacyInfo) {
          if (finished) return false;
          var nativeEntries = collectNative();
          var nativeChat = null;
          nativeEntries.forEach(function (entry) {
            if (entry[0] === CHAT_KEY) nativeChat = entry[1];
          });
          var writes = foreignDeletes.slice();
          var metaDirty = metaHadForeign;
          if (legacyInfo && legacyInfo.ok && !loadMeta.lc) { loadMeta.lc = 1; metaDirty = true; }
          var legacyChat = legacyInfo ? legacyInfo.raw : null;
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
              var rawMeta = null;
              try { rawMeta = nativeLS.getItem(wk); } catch (e) {}
              var rec = parseWalRecord(key, rawMeta);
              if (!rec || rec.missing || !(rec.t > 0)) {
                try { nativeLS.removeItem(wk); } catch (e) {}
                try { nativeLS.removeItem(walValueKeyFor(key)); } catch (e) {}
                return;
              }
              var t = rec.t;
              var curT = Number(loadMeta.ts[key]) || 0;
              if (t >= curT) {
                var val = rec.value == null ? null : String(rec.value);
                if (val == null) stored.delete(key);
                else stored.set(key, val);
                loadMeta.ts[key] = t;
                metaDirty = true;
                writes.push([key, val]);
              }
              walApplied.push({ key: key, ts: t });
            });
            cleanupOrphanWalValues();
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
          /* 原生模式 / 写入失败兜底时记录的键时间戳（兼容旧的整份 map 与新的按 key 分存） */
          var nativeTs = readNativeTs();
          /* 2) 合并原生 localStorage 里的本站键：按时间戳取新；旧版没时间戳时用内容里的
                最新毫秒时间辅助判断，仍判断不出时优先保留原生（更可能是上次退回原生模式
                或写入失败兜底的新数据）。这样旧版留在原生里的较新记录也能救回来。 */
          nativeEntries.forEach(function (entry) {
            /* 只接管本站键；别的 GitHub Pages 项目或更早版本留下的非 yanio.* 键留在原生
               localStorage，不要吸进 yanio-state（否则会在诊断里变成几千项、几十 MB）。 */
            if (String(entry[0]).indexOf('yanio.') !== 0) return;
            var k = entry[0];
            var nv = entry[1];
            /* 降级会话（IDB 启动失败退回原生）写下的键：可能只是空默认种子，
               绝不参与合并去覆盖 IndexedDB 里的真实多联系人 / 聊天数据 */
            try {
              if (nativeLS && nativeLS.getItem(DEGRADED_PREFIX + encodeURIComponent(k)) != null) return;
            } catch (e) {}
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
            records.push([META_KEY, JSON.stringify({ v: 1, ts: loadMeta.ts, lc: loadMeta.lc ? 1 : 0 })]);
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
            if (!ok || finished) {
              if (!ok) hydrateFailReason = 'write';
              return false;
            }
            meta = { v: 1, ts: loadMeta.ts, lc: loadMeta.lc ? 1 : 0 };
            keyTs.clear();
            Object.keys(loadMeta.ts).forEach(function (k) { keyTs.set(k, Number(loadMeta.ts[k]) || 0); });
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
            if (!installShim(stored)) { hydrateFailReason = 'write'; return false; }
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
    var rawSet = proto.setItem;
    var rawRemove = proto.removeItem;
    function isNativeLS(self) {
      try { return self === nativeLS; } catch (e) { return false; }
    }
    function markKey(k) {
      k = String(k);
      if (k.indexOf('yanio.') !== 0) return;
      /* 每个键的时间戳单独存一个小项，写入是 O(1)，不再整份 map 读改写 */
      try {
        rawSet.call(nativeLS, NATIVE_TS_PREFIX + encodeURIComponent(k), String(nextStamp()));
      } catch (e) {}
      /* 降级原生会话：给写下的键先打标，下次正常启动合并时直接忽略，避免空默认值盖掉 IDB 真数据 */
      if (degraded) {
        try { rawSet.call(nativeLS, DEGRADED_PREFIX + encodeURIComponent(k), String(Date.now())); } catch (e2) {}
      }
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
    var map = readNativeTs();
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
      if (!key || !isYanioKey(key)) return;
      var rawMeta = null;
      try { rawMeta = nativeLS.getItem(wk); } catch (e) {}
      var rec = parseWalRecord(key, rawMeta);
      if (!rec || rec.missing || !(rec.t > 0)) return;
      var t = rec.t;
      if ((Number(map[key]) || 0) > t) return;
      try {
        if (rec.value == null) nativeLS.removeItem(key);
        else nativeLS.setItem(key, String(rec.value));
        setNativeTs(key, t);
      } catch (e) {}
    });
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
          } else {
            try {
              if (retryMap.size) {
                if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
                runRetry();
              }
              if (staleInval.size) {
                if (staleInvalTimer) { clearTimeout(staleInvalTimer); staleInvalTimer = null; }
                flushStaleInval();
              }
            } catch (e) {}
          }
        });
        window.addEventListener('online', function () {
          if (retryMap.size) {
            try {
              if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
              runRetry();
            } catch (e) {}
          }
        });
        scheduleExistingCompress();
        scheduleMemColdSweep(5000);
      } catch (e) {}
    } else {
      mode = 'native';
      /* 浏览器支持 IndexedDB 却启动失败 / 超时（不是「不支持 IDB」的降级路径）：
         本次会话里模块可能按空数据种出一堆默认值，必须打标，避免下次正常启动时
         这些默认值被合并进 IndexedDB 覆盖掉真实的联系人 / 聊天记录 */
      degraded = !!window.indexedDB;
      try { replayWalToNative(); } catch (e) {}
      try { hookNativeTimestamps(); } catch (e) {}
    }
    try { resolveReady(!!ok); } catch (e) {}
  }

  function findRootStorage() {
    if (window.parent === window) return null;
    try {
      var w = window;
      while (w.parent && w.parent !== w) w = w.parent;
      if (!w || w === window) return null;
      var ys = w.YanioStorage;
      if (ys && ys.__rootHost && ys.ready) return ys;
    } catch (e) {}
    return null;
  }

  function bootNormal() {
    var attempt = 0;
    var timeoutExtended = false;
    readyTimer = setTimeout(function () {
      if (finished) return;
      /* 已经打开库正在读/写说明不是卡死：给慢设备一次延展，避免中途超时退回空的原生存储 */
      if ((hydratePhase === 'read' || hydratePhase === 'write') && !timeoutExtended) {
        timeoutExtended = true;
        readyTimer = setTimeout(function () { if (!finished) finish(false); }, 7000);
        return;
      }
      finish(false);
    }, READY_TIMEOUT);
    if (!window.indexedDB) {
      finish(false);
      return;
    }
    function attemptHydrate() {
      hydrateFailReason = '';
      hydrate().then(function (ok) {
        if (finished) return;
        if (ok) { finish(true); return; }
        /* 读完但读失败 / 写回失败多为瞬时（连接被挂起、事务被打断）：关库重开再试两次 */
        if ((hydrateFailReason === 'read' || hydrateFailReason === 'write') && attempt < 2) {
          attempt++;
          try { if (db && typeof db.close === 'function') db.close(); } catch (e) {}
          db = null;
          setTimeout(function () { if (!finished) attemptHydrate(); }, 200 * attempt);
          return;
        }
        finish(false);
      }, function () {
        if (!finished) finish(false);
      });
    }
    attemptHydrate();
  }

  function finishProxy() {
    if (finished) return;
    finished = true;
    if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
    mode = 'idb';
    try { resolveReady(true); } catch (e) {}
  }

  var rootStorage = findRootStorage();
  if (rootStorage) {
    readyTimer = setTimeout(function () { if (!finished) finish(false); }, READY_TIMEOUT + 7000);
    Promise.resolve(rootStorage.ready).then(function (ok) {
      if (finished) return;
      if (ok && rootStorage.mode() === 'idb' && rootStorage.shim && installProxy(rootStorage)) {
        finishProxy();
        return;
      }
      if (!ok || rootStorage.mode() !== 'idb') {
        /* 顶层已退回原生模式：子页也直接走原生 localStorage，别自己启动 IDB 造成双写分裂 */
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        finish(false);
        return;
      }
      if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
      bootNormal();
    }, function () {
      if (finished) return;
      if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
      bootNormal();
    });
  } else {
    bootNormal();
  }
})();
