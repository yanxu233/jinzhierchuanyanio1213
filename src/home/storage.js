/* yanio · 桌面：存储与数据
   从桌面「数据」搬进控制中心：查看存储占用、完整备份导入导出、清空。
   只写本机文件 / localStorage / IndexedDB，所有内容不会上传。 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc;
  const S = window.Y.store;
  let storageHealthSync = null;
  let repairPaintSync = null;

  /* ---------------- 存储 ---------------- */
  const LABELS = {
    'yanio.glass.home.v1': '桌面（字卡 / 动态 / 相册 / 短信 / 通话）',
    'yanio.chat.v1': '聊天记录与收藏',
    'yanio.chat.style.v1': '聊天外观',
    'yanio.chat.cleared.v1': '聊天清空标记',
    'yanio.chat.names.v2': '昵称迁移标记',
    'yanio.contacts.v1': '多联系人通讯录',
    'yanio.materials.migrated.v1': '字卡迁移标记',
    'yanio.camera.v1': '相机合照贴纸',
    'yanio.decor.v1': '桌面装修（含全局字体列表）',
    'yanio.reading.v1': '阅读（书架 / 进度 / 书签 / 书里消息）',
    'yanio.prefs.v1': '偏好',
    'yanio.system.v1': '控制中心设置',
    'yanio.reply.v1': '回复设置',
    'yanio.sms.look.v1': '短信装修（背景 / 气泡颜色 / 引用 / 时间轴）',
    'yanio.relay.v1': '主动消息 / 转发 / 查岗设置',
    'yanio.chatperm.v1': '聊天框权限（主动 / 自动回复 / 转发 / 雪迹发送）',
    'yanio.call.credit.v1': '通话话费',
    'yanio.call.prefs.v1': '通话偏好（表情最近 / 充值记住）',
    'yanio.status.chat.cards.v1': '在线状态字卡',
    'yanio.status.mood.cards.v1': '心情字卡',
    'yanio.status.disabled.v1': '停用的状态 / 心情字卡',
    'yanio.status.state.v1': '双方当前状态',
    'yanio.status.cfg.v1': '状态监视设置',
    'yanio.x.ui.v1': '动态页外观 / 资料 / 喜欢 / 书签 / 已读',
    'yanio.x.social.v1': '动态社交队列',
    'yanio.x.social.cfg.v1': '动态设置',
    'yanio.stk.v1': '表情面板位置',
    'yanio.beta.v1': '内测资格 / 公告已读',
    'yanio.wenxin.v1': '问心互动室记录',
    'yanio.snow.v1': '雪迹记录',
    'yanio.touch.v1': '触碰记录',
    'yanio.compass.v1': '指南针 · TA 方位',
    'yanio.music.v1': '音乐（网易云曲库 / 歌单 / 一起听记录 / 账号）',
    'yanio.vchat.v1': 'vchat（会话 / 动态 / 资料，联系人读桌面通讯录）',
    'yanio.qchat.v1': 'qchat（会话 / 资料 / 动态，联系人读桌面通讯录）',
    'yanio.tchat.v1': 'tchat（会话，联系人读桌面通讯录）',
    'yanio.mailbox.v1': '信箱（往来信件 / 草稿 / 星标）',
    'yanio.ddz.v1': '斗地主（战绩 / 房间 / 设置）',
    'yanio.monopoly.v1': '大富翁（战绩 / 房间 / 设置）',
    'yanio.flychess.v1': '飞行棋（战绩 / 房间 / 对局）',
    'yanio.maze.v1': '迷宫（战绩 / 房间 / 对局）',
    'yanio.gift.v1': '商城（余额 / 手作 / 礼物册）',
    'yanio.usage.v1': '今日桌面使用时长',
    'yanio.minigames.v1': '小游戏（合成 / 2048 / 消灭星星 / 连连看战绩、皮肤、音效音量与背景音乐）',
    'yanio.appcenter.v1': '应用中心（已卸载应用）',
    'yanio.backup.v1': '备份记录'
  };

  /* ---------------- 定期备份提醒 ----------------
     数据只存在这台设备的浏览器里，存储空间紧张时可能被浏览器自动清理，
     清缓存 / 换浏览器 / 重装也会丢。每次成功导出写一次时间戳；
     启动时有用户数据且超过 7 天没导出（或从没导出过）就在桌面底部
     停一张存档便签：列出本机现有内容，主按钮当场导出，不走居中弹窗。 */
  const BACKUP_KEY = 'yanio.backup.v1';
  const REMIND_DAYS = 7;
  const SNOOZE_DAYS = 3;

  function downloadBlob(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} a.remove(); }, 1500);
  }

  async function runExport(onProgress) {
    /* 新版走 ZIP：媒体以二进制进包，不再把整库拼成一个巨型 JSON 字符串 */
    if (typeof S.exportBackupZip === 'function') {
      try {
        const blob = await S.exportBackupZip({ onProgress: onProgress });
        downloadBlob('yanio-backup-' + window.Y.util.todayKey() + '.zip', blob);
        return stampBackup();
      } catch (e) {}
    }
    const payload = await S.exportAll();
    window.Y.util.download('yanio-backup-' + window.Y.util.todayKey() + '.json', JSON.stringify(payload));
    return stampBackup();
  }

  function backupState() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); } catch (e) {}
    return {
      at: o && +o.at > 0 ? +o.at : 0,
      snoozeUntil: o && +o.snoozeUntil > 0 ? +o.snoozeUntil : 0
    };
  }

  function backupAt() { return backupState().at; }

  function stampBackup() {
    const at = Date.now();
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: at })); } catch (e) {}
    return at;
  }

  /* 稍后再说：记一个 snoozeUntil（默认 3 天），期间进站不再停出便签 */
  function snoozeRemind() {
    const st = backupState();
    const until = Date.now() + SNOOZE_DAYS * 86400000;
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: st.at, snoozeUntil: until }));
    } catch (e) {}
  }
  /* 配额提醒单独用 sessionStorage 冷却，不占用备份提醒的 3 天 snoozeUntil */
  function quotaSnoozeUntil() {
    try { return Number(sessionStorage.getItem('__yanio_quota_snooze')) || 0; } catch (e) { return 0; }
  }
  function snoozeQuota() {
    try { sessionStorage.setItem('__yanio_quota_snooze', String(Date.now() + SNOOZE_DAYS * 86400000)); } catch (e) {}
  }

  function backupDayText(ts) {
    const d = new Date(ts), now = new Date();
    const y = d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '年';
    const hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return y + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }

  function backupWhenText(ts) {
    if (!ts) return '还没有存过档';
    const days = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
    const day = backupDayText(ts).replace(/ \d\d:\d\d$/, '');
    return days === 0 ? '今天存过档 · ' + day : '距离上次存档 ' + days + ' 天 · ' + day;
  }

  /* 便签上列出本机现有的东西，让「要存的是什么」一眼可见 */
  function dataSummary() {
    const s = H.S || {};
    const chat = chatInfo();
    const parts = [];
    const add = function (n, unit) { if (n > 0) parts.push(n + unit); };
    /* 默认种子（相册 p3/p4、短信 s1/s2）不算用户内容，别让便签虚报 */
    const realPhotos = (s.photos || []).filter(function (p) { return p && p.id !== 'p3' && p.id !== 'p4'; }).length;
    const realSms = (s.sms || []).filter(function (t) {
      if (!t) return false;
      if (t.id !== 's1' && t.id !== 's2') return true;
      return Array.isArray(t.msgs) && t.msgs.length > 2;
    }).length;
    add((s.cards || []).length, ' 张字卡');
    add(chat.n, ' 条聊天');
    add(realPhotos, ' 张照片');
    add((s.favs || []).length, ' 条收藏');
    add((s.moments || []).length, ' 条动态');
    add((s.calls || []).length, ' 条通话');
    add(realSms, ' 个会话');
    add(materialCount(chat.id), ' 项素材');
    return parts.join(' · ');
  }

  function labelOf(k) {
    if (LABELS[k]) return LABELS[k];
    if (k.indexOf('yanio.phone.v1.') === 0) return 'TA 的手机';
    if (k.indexOf('yanio.phone.shots.v1.') === 0) return 'TA 手机里的截图';
    if (k.indexOf('yanio.materials.v1.') === 0) return '素材库';
    if (k.indexOf('yanio.media.') === 0) return '图片兜底（localStorage）';
    if (k.indexOf('yanio.status.') === 0) return '字卡状态';
    return k.replace(/^yanio\./, '');
  }

  function fmt(n) {
    if (n == null) return '读不到';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  /* ---------- 阅读书库 / 全局字体 占用统计与清理 ---------- */
  function openStatsDb(name, version, stores) {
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
  function extraValueBytes(v) {
    if (typeof Blob !== 'undefined' && v instanceof Blob) return v.size || 0;
    if (v instanceof ArrayBuffer) return v.byteLength;
    if (ArrayBuffer.isView(v)) return v.byteLength;
    if (typeof v === 'string') return v.length * 2;
    try { return JSON.stringify(v).length * 2; } catch (e) { return 0; }
  }
  function countStore(db, storeName) {
    return new Promise(function (resolve) {
      if (!db || !db.objectStoreNames.contains(storeName)) return resolve({ count: 0, bytes: 0 });
      let count = 0, bytes = 0;
      try {
        const rq = db.transaction(storeName, 'readonly').objectStore(storeName).openCursor();
        rq.onsuccess = function () {
          const cur = rq.result;
          if (!cur) { resolve({ count: count, bytes: bytes }); return; }
          count++;
          bytes += extraValueBytes(cur.key) + extraValueBytes(cur.value);
          cur.continue();
        };
        rq.onerror = function () { resolve({ count: count, bytes: bytes }); };
      } catch (e) { resolve({ count: count, bytes: bytes }); }
    });
  }
  async function readingStorageStats() {
    const db = await openStatsDb('yanio-reading', 2, ['books', 'fonts']);
    if (!db) return { ok: false, books: 0, fonts: 0, bytes: 0 };
    try {
      const b = await countStore(db, 'books');
      const f = await countStore(db, 'fonts');
      return { ok: true, books: b.count, fonts: f.count, bytes: b.bytes + f.bytes };
    } finally { try { db.close(); } catch (e) {} }
  }
  async function decorFontStorageStats() {
    const db = await openStatsDb('yanio-decor', 1, ['fonts']);
    if (!db) return { ok: false, count: 0, bytes: 0 };
    try {
      const r = await countStore(db, 'fonts');
      return { ok: true, count: r.count, bytes: r.bytes };
    } finally { try { db.close(); } catch (e) {} }
  }
  async function musicStorageStats() {
    const db = await openStatsDb('yanio-music', 1, ['audio', 'covers']);
    if (!db) return { ok: false, audio: 0, covers: 0, bytes: 0 };
    try {
      const a = await countStore(db, 'audio');
      const c = await countStore(db, 'covers');
      return { ok: true, audio: a.count, covers: c.count, bytes: a.bytes + c.bytes };
    } finally { try { db.close(); } catch (e) {} }
  }
  function pruneMusicLocalData() {
    let raw = null;
    try { raw = localStorage.getItem('yanio.music.v1'); } catch (e) {}
    if (!raw) return false;
    let doc = null;
    try { doc = JSON.parse(raw); } catch (e) { doc = null; }
    if (!doc || typeof doc !== 'object' || !Array.isArray(doc.tracks)) return false;
    const tracks = doc.tracks.filter(function (t) { return !(t && t.source === 'local'); });
    const keep = {};
    tracks.forEach(function (t) {
      if (!t || !t.id) return;
      keep[String(t.id)] = 1;
      if (String(t.cover || '').indexOf('idb:') === 0) {
        const o = String(t.origCover || '');
        t.cover = o && o.indexOf('idb:') !== 0 ? o : '';
      }
      if (String(t.origCover || '').indexOf('idb:') === 0) t.origCover = '';
    });
    const keepId = function (id) { return !!keep[String(id || '')]; };
    doc.tracks = tracks;
    if (Array.isArray(doc.playlists)) {
      doc.playlists.forEach(function (p) {
        if (p && Array.isArray(p.trackIds)) p.trackIds = p.trackIds.filter(keepId);
      });
    }
    if (Array.isArray(doc.queue)) {
      doc.queue = doc.queue.filter(keepId);
      doc.qi = doc.queue.length ? Math.max(0, Math.min(doc.queue.length - 1, Number(doc.qi) || 0)) : 0;
    }
    if (doc.currentId && !keepId(doc.currentId)) { doc.currentId = ''; doc.currentTime = 0; }
    if (Array.isArray(doc.history)) doc.history = doc.history.filter(function (h) { return h && keepId(h.trackId); });
    if (Array.isArray(doc.excerpts)) doc.excerpts = doc.excerpts.filter(function (x) { return x && keepId(x.trackId); });
    if (Array.isArray(doc.actions)) doc.actions = doc.actions.filter(function (x) { return x && (!x.trackId || keepId(x.trackId)); });
    if (Array.isArray(doc.invites)) doc.invites = doc.invites.filter(function (i) { return !i || !i.trackId || keepId(i.trackId); });
    if (doc.taFavs && typeof doc.taFavs === 'object') {
      Object.keys(doc.taFavs).forEach(function (cid) {
        if (Array.isArray(doc.taFavs[cid])) doc.taFavs[cid] = doc.taFavs[cid].filter(keepId);
      });
    }
    try {
      const out = JSON.stringify(doc);
      localStorage.setItem('yanio.music.v1', out);
      fireStorageKey('yanio.music.v1', out);
      return true;
    } catch (e) { return false; }
  }
  function clearExtraDb(name, version, stores) {
    return openStatsDb(name, version, stores).then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const names = (stores || []).filter(function (st) { return db.objectStoreNames.contains(st); });
          if (!names.length) { try { db.close(); } catch (e) {} resolve(true); return; }
          const tx = db.transaction(names, 'readwrite');
          names.forEach(function (st) { tx.objectStore(st).clear(); });
          tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { db.close(); } catch (e) {} resolve(false); };
          tx.onabort = function () { try { db.close(); } catch (e) {} resolve(false); };
        } catch (e) { try { db.close(); } catch (e2) {} resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function fireStorageKey(key, newValue) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: key, newValue: newValue == null ? null : String(newValue), oldValue: null, storageArea: localStorage, url: location.href });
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

  function localStats() {
    const rows = [];
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('yanio.') !== 0) continue;
        const v = localStorage.getItem(k) || '';
        const bytes = (k.length + v.length) * 2;
        total += bytes;
        rows.push({ k: k, bytes: bytes });
      }
    } catch (e) {}
    rows.sort(function (a, b) { return b.bytes - a.bytes; });
    return { total: total, rows: rows };
  }

  function chatInfo() {
    let d = null;
    try { d = S.chat(); } catch (e) {}
    return {
      id: d && d.profile && d.profile.id ? d.profile.id : 'ta',
      n: d && Array.isArray(d.messages) ? d.messages.length : 0
    };
  }

  function materialCount(id) {
    try {
      const c = window.Y.materials.counts(id);
      return (c.text || 0) + (c.images || 0);
    } catch (e) { return 0; }
  }

  /* MiniMax 语音缓存（IndexedDB yanio-voice）：优先走控制中心同一套 API，读不到时直接开库 */
  function voiceCacheInfo() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.mmCacheInfo === 'function') {
        return window.YanioSystem.mmCacheInfo().catch(function () { return { n: 0, bytes: 0, played: 0 }; });
      }
    } catch (e) {}
    return new Promise(function (resolve) {
      const empty = { n: 0, bytes: 0, played: 0 };
      try {
        const rq = indexedDB.open('yanio-voice', 1);
        rq.onupgradeneeded = function () {
          try {
            const d = rq.result;
            if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache');
          } catch (e) {}
        };
        rq.onsuccess = function () {
          try {
            const db = rq.result;
            if (!db.objectStoreNames.contains('cache')) { try { db.close(); } catch (e) {} resolve(empty); return; }
            const tx = db.transaction('cache', 'readonly');
            const rq2 = tx.objectStore('cache').get('__index');
            rq2.onsuccess = function () {
              const idx = Array.isArray(rq2.result) ? rq2.result : [];
              const bytes = idx.reduce(function (a, x) { return a + (Number(x && x.n) || 0); }, 0);
              const played = idx.filter(function (x) { return x && x.played !== false; }).length;
              try { db.close(); } catch (e) {}
              resolve({ n: idx.length, bytes: bytes, played: played });
            };
            rq2.onerror = function () { try { db.close(); } catch (e) {} resolve(empty); };
          } catch (e) { resolve(empty); }
        };
        rq.onerror = function () { resolve(empty); };
        rq.onblocked = function () { resolve(empty); };
      } catch (e) { resolve(empty); }
    });
  }

  function clearVoiceCache() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.clearVoiceCache === 'function') {
        return window.YanioSystem.clearVoiceCache();
      }
    } catch (e) {}
    return new Promise(function (resolve) {
      try {
        const rq = indexedDB.open('yanio-voice', 1);
        rq.onupgradeneeded = function () {
          try {
            const d = rq.result;
            if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache');
          } catch (e) {}
        };
        rq.onsuccess = function () {
          try {
            const db = rq.result;
            if (!db.objectStoreNames.contains('cache')) { try { db.close(); } catch (e) {} resolve(true); return; }
            const tx = db.transaction('cache', 'readwrite');
            tx.objectStore('cache').clear();
            tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
            tx.onerror = function () { try { db.close(); } catch (e) {} resolve(false); };
            tx.onabort = function () { try { db.close(); } catch (e) {} resolve(false); };
          } catch (e) { resolve(false); }
        };
        rq.onerror = function () { resolve(false); };
        rq.onblocked = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }

  /* 只清「预取但没播放」的语音缓存：优先走控制中心 API，读不到时直接开库 */
  function clearUnplayedVoiceCache() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.clearUnplayedVoiceCache === 'function') {
        return window.YanioSystem.clearUnplayedVoiceCache();
      }
    } catch (e) {}
    return new Promise(function (resolve) {
      let removed = 0, bytes = 0;
      try {
        const rq = indexedDB.open('yanio-voice', 1);
        rq.onupgradeneeded = function () {
          try {
            const d = rq.result;
            if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache');
          } catch (e) {}
        };
        rq.onsuccess = function () {
          try {
            const db = rq.result;
            if (!db.objectStoreNames.contains('cache')) { try { db.close(); } catch (e) {} resolve({ ok: false, removed: 0, bytes: 0 }); return; }
            const tx = db.transaction('cache', 'readwrite');
            const st = tx.objectStore('cache');
            const getIdx = st.get('__index');
            getIdx.onsuccess = function () {
              const idx = Array.isArray(getIdx.result) ? getIdx.result : [];
              const keep = [];
              idx.forEach(function (x) {
                if (!x || !x.k) return;
                if (x.played === false) {
                  removed++;
                  bytes += Number(x.n) || 0;
                  try { st.delete(x.k); } catch (e) {}
                } else keep.push(x);
              });
              if (removed) { try { st.put(keep, '__index'); } catch (e) {} }
            };
            tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve({ ok: true, removed: removed, bytes: bytes }); };
            tx.onerror = function () { try { db.close(); } catch (e) {} resolve({ ok: false, removed: 0, bytes: 0 }); };
            tx.onabort = function () { try { db.close(); } catch (e) {} resolve({ ok: false, removed: 0, bytes: 0 }); };
          } catch (e) { resolve({ ok: false, removed: 0, bytes: 0 }); }
        };
        rq.onerror = function () { resolve({ ok: false, removed: 0, bytes: 0 }); };
        rq.onblocked = function () { resolve({ ok: false, removed: 0, bytes: 0 }); };
      } catch (e) { resolve({ ok: false, removed: 0, bytes: 0 }); }
    });
  }

  /* 离线缓存（Service Worker 的 Cache Storage）：GitHub Pages 弱网兜底会按路径留版本 */
  async function responseSize(cache, req) {
    try {
      const res = await cache.match(req);
      if (!res) return 0;
      const cl = Number(res.headers && res.headers.get ? (res.headers.get('content-length') || 0) : 0);
      if (cl > 0) return cl;
      try {
        const b = await res.clone().blob();
        return (b && b.size) || 0;
      } catch (e) { return 0; }
    } catch (e) { return 0; }
  }
  function offlineCacheNames() {
    if (!window.caches || typeof caches.keys !== 'function') return Promise.resolve([]);
    return caches.keys().then(function (names) {
      return (names || []).filter(function (n) { return /^yanio-offline/.test(String(n)); });
    }).catch(function () { return []; });
  }
  async function offlineCacheStats() {
    if (!window.caches || typeof caches.keys !== 'function') return { ok: false, count: 0, bytes: 0, names: [] };
    try {
      const names = await offlineCacheNames();
      let count = 0, bytes = 0;
      for (let ni = 0; ni < names.length; ni++) {
        const cache = await caches.open(names[ni]);
        const reqs = await cache.keys();
        count += reqs.length;
        for (let i = 0; i < reqs.length; i++) bytes += await responseSize(cache, reqs[i]);
      }
      return { ok: true, count: count, bytes: bytes, names: names };
    } catch (e) { return { ok: false, count: 0, bytes: 0, names: [] }; }
  }
  /* 只删每个路径的旧版本变体；文档保留当前构建版本（拿不到 build 时保留最后一个） */
  async function pruneOfflineCache() {
    if (!window.caches || typeof caches.keys !== 'function') return { ok: false, removed: 0, bytes: 0 };
    let removed = 0, bytes = 0;
    try {
      const names = await offlineCacheNames();
      const meta = document.querySelector('meta[name="yanio-build"]');
      const curBuild = meta ? String(meta.getAttribute('content') || '') : '';
      for (let ni = 0; ni < names.length; ni++) {
        const cache = await caches.open(names[ni]);
        let reqs = [];
        try { reqs = await cache.keys(); } catch (e) { continue; }
        const groups = new Map();
        reqs.forEach(function (req) {
          let u;
          try { u = new URL(req.url); } catch (e) { return; }
          if (u.origin !== location.origin) return;
          const path = u.pathname;
          if (!groups.has(path)) groups.set(path, []);
          groups.get(path).push({ req: req, v: u.searchParams.get('v') || '' });
        });
        for (const entry of groups) {
          const path = entry[0], arr = entry[1];
          if (arr.length <= 1) continue;
          let keepIdx = arr.length - 1;
          const isDoc = /\/$/.test(path) || /\/index\.html$/.test(path);
          if (isDoc && curBuild) {
            for (let i = 0; i < arr.length; i++) {
              if (arr[i].v === curBuild) { keepIdx = i; break; }
            }
          }
          for (let i = 0; i < arr.length; i++) {
            if (i === keepIdx) continue;
            const x = arr[i];
            try {
              bytes += await responseSize(cache, x.req);
              await cache.delete(x.req);
              removed++;
            } catch (e) {}
          }
        }
      }
      return { ok: true, removed: removed, bytes: bytes };
    } catch (e) { return { ok: false, removed: removed, bytes: bytes }; }
  }
  /* 旧版聊天兜底库 yanio-chat：新版已并入 yanio-state，残留只做只读统计（不新建库） */
  function legacyChatStats() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve({ ok: false, count: 0, bytes: 0 });
      let req;
      try { req = indexedDB.open('yanio-chat'); } catch (e) { return resolve({ ok: false, count: 0, bytes: 0 }); }
      let settled = false;
      const done = function (v) { if (settled) return; settled = true; clearTimeout(timer); resolve(v); };
      const timer = setTimeout(function () { done({ ok: false, count: 0, bytes: 0 }); }, 1500);
      req.onupgradeneeded = function () {
        try { if (req.result && req.result.close) req.result.close(); } catch (e) {}
        try { if (req.transaction) req.transaction.abort(); } catch (e) {}
        done({ ok: true, count: 0, bytes: 0 });
      };
      req.onsuccess = function () {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('kv')) { try { db.close(); } catch (e) {} return done({ ok: true, count: 0, bytes: 0 }); }
          const g = db.transaction('kv', 'readonly').objectStore('kv').get('doc');
          g.onsuccess = function () {
            const v = g.result;
            try { db.close(); } catch (e) {}
            done({ ok: true, count: typeof v === 'string' && v ? 1 : 0, bytes: typeof v === 'string' ? v.length * 2 : 0 });
          };
          g.onerror = function () { try { db.close(); } catch (e) {} done({ ok: true, count: 0, bytes: 0 }); };
        } catch (e) { try { db.close(); } catch (e2) {} done({ ok: false, count: 0, bytes: 0 }); }
      };
      req.onerror = function () { done({ ok: false, count: 0, bytes: 0 }); };
      req.onblocked = function () { done({ ok: false, count: 0, bytes: 0 }); };
    });
  }
  function walStats() {
    try {
      if (window.YanioStorage && typeof window.YanioStorage.walStats === 'function') return window.YanioStorage.walStats();
    } catch (e) {}
    return { count: 0, bytes: 0 };
  }
  function sessionStats() {
    let count = 0, bytes = 0;
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (!k || k.indexOf('yanio.') !== 0) continue;
        const v = sessionStorage.getItem(k) || '';
        count++; bytes += (k.length + v.length) * 2;
      }
    } catch (e) {}
    return { count: count, bytes: bytes };
  }

  let storageTab = 'store';
  function buildStorage(el) {
    if (!el || !el.isConnected || H.current !== 'storage') return;
    const chat = chatInfo();
    const tabs = [
      ['fix', '修复', '一键修复'],
      ['overview', '概览', '概览'],
      ['store', '占用', '存储占用'],
      ['backup', '备份', '备份与导入'],
      ['clear', '清空', '清空']
    ];
    const stat = function (n, label) {
      return '<div class="rp-tile stat"><b>' + n + '</b><span>' + label + '</span></div>';
    };
    el.innerHTML =
      '<div class="rp-sec rp-page pg-storage">' +
        H.hero('STORAGE', '存在本机的所有东西',
          '存了多少、占多少、备份与清空都在这里。导出只写到本机文件，所有内容不会上传。') +
        Y.util.tabBarHtml(tabs, storageTab) +

        '<div class="rp-group" data-utab-sec="fix">' +
          '<h4 class="rp-gt"><span>00</span>一键修复</h4>' +
          '<div class="rp-card fx-card">' +
            '<div class="rp-top">' +
              '<span class="rp-name">存储异常 / 页面卡顿</span>' +
              '<span class="rp-badge" data-fx-badge>检查中…</span>' +
            '</div>' +
            '<div class="rp-fields">' +
              '<div class="fx-issues" data-fx-issues><span class="fx-ok">正在检查存储与缓存…</span></div>' +
              '<div class="id-acts">' +
                '<button class="id-btn dark" id="d-repair" type="button">一键修复</button>' +
                '<button class="id-btn ghost" id="d-repair-check" type="button">重新检查</button>' +
              '</div>' +
              '<div class="rp-hint" id="d-repair-note" hidden></div>' +
              '<p class="rp-hint">手机网页保存失败、空间不足或明显卡顿时点一下：只做不丢数据的安全动作——重试并写盘还没保存的改动 → 清掉旧版离线缓存、孤立分块、没有引用的图片 → 释放图片显示缓存与聊天解析缓存 → 开启流畅模式 → 自动刷新页面。不会删除聊天记录、字卡、照片、动态或设置。</p>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="rp-group" data-utab-sec="overview">' +
          '<h4 class="rp-gt"><span>01</span>概览</h4>' +
          '<div class="rp-card"><div class="rp-grid stat-grid">' +
            stat(H.S.cards.length, '字卡') + stat(H.S.favs.length, '收藏') +
            stat(H.S.moments.length, '动态') + stat(H.S.photos.length, '照片') +
            stat(H.S.sms.length, '短信 / 私信会话') + stat(H.S.calls.length, '通话记录') +
            stat(chat.n, '聊天消息') + stat(materialCount(chat.id), '素材') +
          '</div></div>' +
        '</div>' +

        '<div class="rp-group" data-utab-sec="store">' +
          '<h4 class="rp-gt"><span>02</span>存储占用</h4>' +
          '<div class="rp-card store-card">' +
            '<div class="rp-line"><span class="rp-k">浏览器数据（文字）</span><b id="d-ls">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">字卡库兜底（IndexedDB）</span><b id="d-matidb">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">导入的图片（IndexedDB）</span><b id="d-idb">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">MiniMax 语音缓存（IndexedDB）</span><b id="d-voice">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">阅读书库（IndexedDB）</span><b id="d-reading">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">全局字体（IndexedDB）</span><b id="d-decorfont">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">音乐本机音频 / 封面（IndexedDB）</span><b id="d-music">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">离线缓存（Service Worker）</span><b id="d-cache">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">旧版聊天库（IndexedDB）</span><b id="d-legacy">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">写入保护日志（临时）</span><b id="d-wal">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">会话临时数据</span><b id="d-session">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">整站已用 / 配额</span><b id="d-quota">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">大文本压缩</span><b id="d-comp">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">冷数据内存</span><b id="d-mem">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">持久存储</span><b id="d-persist">…</b></div>' +
            '<div class="rp-line"><span class="rp-k">写入状态</span><b id="d-health">…</b></div>' +
            '<div class="store-sub">业务键占用排行（从大到小，前 10 项）</div>' +
            '<div class="store-list" id="d-list"></div>' +
            '<div class="store-sub" id="d-media-title" hidden>图片 / 文件库分布</div>' +
            '<div class="store-list" id="d-media-groups" hidden></div>' +
            '<div class="store-foot">' +
              '<button class="id-btn" id="d-refresh" type="button">刷新</button>' +
              '<button class="id-btn" id="d-slim" type="button">存储瘦身</button>' +
              '<button class="id-btn" id="d-retry" type="button" hidden>重试保存</button>' +
            '</div>' +
            '<div class="rp-hint" id="d-slim-note">手动瘦身：清旧版本遗留键、迁出旧内联图片、删除没有引用的图片、压缩仍在使用的大图、清掉旧版离线缓存；不会删聊天记录、字卡文字和设置。</div>' +
            '<div class="store-sub">自动清理 / 显示缓存优化（默认关闭）</div>' +
            '<div class="rp-seg" id="d-ac-seg" role="group" aria-label="自动清理与图片显示缓存模式">' +
              '<button type="button" data-ac="off">关闭</button>' +
              '<button type="button" data-ac="light">轻度清理</button>' +
              '<button type="button" data-ac="deep">深度整理</button>' +
            '</div>' +
            '<div class="rp-hint" id="d-ac-note"></div>' +
          '</div>' +
        '</div>' +

        '<div class="rp-group" data-utab-sec="backup">' +
          '<h4 class="rp-gt"><span>03</span>备份与导入</h4>' +
          '<div class="rp-card">' +
            '<div class="rp-line"><span class="rp-k">最近一次备份</span><b id="d-lastbackup">…</b></div>' +
            '<div class="rp-fields data-actions bk-acts-row">' +
              '<button class="id-btn" id="d-backup" type="button">导出完整备份</button>' +
              '<label class="id-btn" id="d-import"><span id="d-import-label">导入备份</span>' +
                '<input type="file" id="d-file" accept=".zip,.json,application/zip,application/json,application/octet-stream" class="x-file-off" tabindex="-1" aria-hidden="true">' +
              '</label>' +
            '</div>' +
            '<div class="rp-hint" id="d-import-note" hidden></div>' +
          '<p class="rp-hint">备份包含桌面、聊天、外观、控制中心设置、TA 的手机、素材、导入的图片、阅读书库与字体、装修全局字体、音乐曲库与本机音频 / 封面；新版导出为 ZIP（文字 JSON 自动压缩、媒体和字体按二进制打包，更省空间和内存），也兼容导入旧版 JSON 备份（旧备份不含书库与字体）。导入会覆盖本机现有数据。超过 7 天没导出会在进入首页时提醒一次。</p></div>' +
        '</div>' +

        '<div class="rp-group" data-utab-sec="clear">' +
          '<h4 class="rp-gt"><span>04</span>清空</h4>' +
          '<div class="rp-card"><div class="rp-fields data-danger">' +
            '<button class="id-btn" id="d-voice-clear-unplayed" type="button">清除未播放语音</button>' +
            '<button class="id-btn" id="d-voice-clear" type="button">清除语音缓存</button>' +
            '<button class="id-btn" id="d-cache-clear" type="button">清理旧版离线缓存</button>' +
            '<button class="id-btn" id="d-reading-clear" type="button">清除阅读书库</button>' +
            '<button class="id-btn" id="d-decorfont-clear" type="button">清除全局字体</button>' +
            '<button class="id-btn" id="d-music-clear" type="button">清除音乐本机音频与封面</button>' +
            '<button class="id-btn" id="d-reset" type="button">清空主页数据</button>' +
            '<button class="id-btn danger" id="d-wipe" type="button">清空所有数据</button>' +
          '</div>' +
          '<p class="rp-hint">「清除未播放语音」只删自动预取但没点播过的缓存，已播放的保留；「清除语音缓存」删掉全部 MiniMax 朗读语音，下次朗读重新合成，不影响字卡库里的语音字卡和聊天记录；「清理旧版离线缓存」只删每个路径的旧版本，保留当前版本；「清除阅读书库」删掉书架、阅读进度、书签、书里消息和阅读字体；「清除全局字体」只删装修上传的全局字体并回系统默认，不动壁纸 / 图标 / 颜色；「清除音乐本机音频与封面」只删本机导入的音频、自定义封面和对应本机曲目，保留网易云曲库与设置；「清空主页数据」只恢复字卡 / 动态 / 相册 / 短信 / 通话与装修，聊天和 TA 的手机不受影响。</p></div>' +
        '</div>' +
      '</div>';
    window.Y.util.bindTabs(el.querySelector('.pg-storage'), tabs, storageTab, function (k) { storageTab = k; });

    /* ---------- 存储读数 ---------- */
    async function paintStorage() {
      const lsEl = $('#d-ls', el);
      const list = $('#d-list', el);
      const idb = $('#d-idb', el);
      const voice = $('#d-voice', el);
      const readingEl = $('#d-reading', el);
      const decorFontEl = $('#d-decorfont', el);
      const musicEl = $('#d-music', el);
      const cacheEl = $('#d-cache', el);
      const legacyEl = $('#d-legacy', el);
      const walEl = $('#d-wal', el);
      const sessionEl = $('#d-session', el);
      const matidb = $('#d-matidb', el);
      const quota = $('#d-quota', el);
      const compEl = $('#d-comp', el);
      const memEl = $('#d-mem', el);
      const persist = $('#d-persist', el);
      const healthEl = $('#d-health', el);
      const lastEl = $('#d-lastbackup', el);
      /* 面板可能在 await 期间被换掉：元素先取齐，取不到就说明这一页已经关了 */
      if (!lsEl || !list || !idb || !quota || !persist) return;

      if (lastEl) {
        const at = backupAt();
        lastEl.textContent = at ? backupDayText(at) : '还没有备份过';
      }
      if (compEl) {
        let on = false;
        try { on = !!(window.YanioStorage && typeof window.YanioStorage.compression === 'function' && window.YanioStorage.compression()); } catch (e) {}
        compEl.textContent = on ? '已开启（无损，自动压缩 IndexedDB 大文本）' : '浏览器不支持（按原文保存）';
      }
      if (memEl) {
        try {
          const ms = window.YanioStorage && typeof window.YanioStorage.memoryStats === 'function' ? window.YanioStorage.memoryStats() : null;
          if (!ms) memEl.textContent = '未知';
          else if (!ms.compressedKeys) memEl.textContent = '暂未压缩（热键保持明文）';
          else memEl.textContent = ms.compressedKeys + ' 项已压缩 · 估算 ' + fmt(ms.approxChars * 2) + ' · 按需解压缓存 ' + fmt(ms.decodedChars * 2);
        } catch (e) { memEl.textContent = '读不到'; }
      }

      const ls = localStats();
      lsEl.textContent = fmt(ls.total) + ' · ' + ls.rows.length + ' 项';
      const topRows = ls.rows.slice(0, 10);
      const restRows = ls.rows.slice(10);
      const restBytes = restRows.reduce(function (sum, r) { return sum + r.bytes; }, 0);
      list.innerHTML = topRows.length
        ? topRows.map(function (r, idx) {
            return '<div class="store-item"><span>' + (idx + 1) + '. ' + esc(labelOf(r.k)) + '</span><i>' + fmt(r.bytes) + '</i></div>';
          }).join('') + (restRows.length
            ? '<div class="store-item"><span>其余 ' + restRows.length + ' 项合计</span><i>' + fmt(restBytes) + '</i></div>'
            : '')
        : '<div class="store-item"><span>还没有数据</span><i>0 B</i></div>';

      if (matidb) {
        try {
          const r2 = await S.materialsStats();
          matidb.textContent = !r2.ok ? '读不到' : (r2.count ? fmt(r2.bytes) + ' · ' + r2.count + ' 项' : '未使用（小库在文字数据里）');
        } catch (e) { matidb.textContent = '读不到'; }
      }

      try {
        const r = await S.media.stats();
        idb.textContent = !r.ok ? '读不到' : (r.count ? fmt(r.bytes) + ' · ' + r.count + ' 项' : '还没有图片');
        const mt = $('#d-media-title', el);
        const mg = $('#d-media-groups', el);
        if (mt && mg) {
          const gs = (r.ok && Array.isArray(r.groups)) ? r.groups.slice(0, 8) : [];
          mg.innerHTML = gs.map(function (g) {
            return '<div class="store-item"><span>' + esc(g.name) + '</span><i>' +
              g.count + ' 项 · ' + fmt(g.bytes) + '</i></div>';
          }).join('');
          mg.hidden = !gs.length;
          mt.hidden = !gs.length;
        }
      } catch (e) { idb.textContent = '读不到'; }

      if (voice) {
        try {
          const v = await voiceCacheInfo();
          const unplayed = Math.max(0, (v.n || 0) - (v.played || 0));
          voice.textContent = v.n
            ? (fmt(v.bytes) + ' · ' + v.n + ' 条（已播放 ' + (v.played || 0) + ' · 未播放 ' + unplayed + '）')
            : '还没有语音缓存';
        } catch (e) { voice.textContent = '读不到'; }
      }

      if (readingEl) {
        try {
          const rs = await readingStorageStats();
          readingEl.textContent = !rs.ok ? '读不到' : (!rs.books && !rs.fonts ? '还没有书或字体' : (fmt(rs.bytes) + ' · ' + rs.books + ' 本书 · ' + rs.fonts + ' 个字体'));
        } catch (e) { readingEl.textContent = '读不到'; }
      }
      if (decorFontEl) {
        try {
          const ds = await decorFontStorageStats();
          decorFontEl.textContent = !ds.ok ? '读不到' : (ds.count ? (fmt(ds.bytes) + ' · ' + ds.count + ' 个字体') : '还没有全局字体');
        } catch (e) { decorFontEl.textContent = '读不到'; }
      }
      if (musicEl) {
        try {
          const ms = await musicStorageStats();
          musicEl.textContent = !ms.ok ? '读不到' : (!ms.audio && !ms.covers
            ? '还没有本机音频或封面'
            : (fmt(ms.bytes) + ' · ' + ms.audio + ' 首本机音频 · ' + ms.covers + ' 张封面'));
        } catch (e) { musicEl.textContent = '读不到'; }
      }
      if (cacheEl) {
        try {
          const oc = await offlineCacheStats();
          cacheEl.textContent = !oc.ok ? '读不到' : (oc.count ? fmt(oc.bytes) + ' · ' + oc.count + ' 项' : '暂无');
        } catch (e) { cacheEl.textContent = '读不到'; }
      }
      if (legacyEl) {
        try {
          const lg = await legacyChatStats();
          legacyEl.textContent = !lg.ok ? '读不到' : (lg.count ? fmt(lg.bytes) + ' · 待清旧记录' : '无');
        } catch (e) { legacyEl.textContent = '读不到'; }
      }
      if (walEl) {
        const wl = walStats();
        walEl.textContent = wl.count ? (fmt(wl.bytes) + ' · ' + wl.count + ' 项') : '0 B';
      }
      if (sessionEl) {
        const ss = sessionStats();
        sessionEl.textContent = ss.count ? (fmt(ss.bytes) + ' · ' + ss.count + ' 项') : '0 B';
      }

      if (navigator.storage && navigator.storage.estimate) {
        try {
          const q = await navigator.storage.estimate();
          const near = q && q.quota > 0 && q.usage / q.quota > 0.85;
          quota.textContent = fmt(q.usage) + ' / ' + (q.quota != null ? fmt(q.quota) : '不限') + (near ? ' · 接近上限' : '');
        } catch (e) { quota.textContent = '读不到'; }
      } else {
        quota.textContent = '这台浏览器不提供';
      }

      if (navigator.storage && navigator.storage.persisted) {
        try {
          persist.textContent = (await navigator.storage.persisted()) ? '已授予' : '未授予';
        } catch (e) { persist.textContent = '未授予'; }
      } else {
        persist.textContent = '这台浏览器不提供';
      }

      if (healthEl) healthEl.textContent = healthText();
      syncHealthUI();
      paintRepair();
    }

    function healthText() {
      try {
        const YS = window.YanioStorage;
        if (!YS || typeof YS.health !== 'function') return '未知';
        const hs = YS.health();
        if (!hs) return '未知';
        if (hs.mode === 'native') return '退回本地缓存';
        if (hs.retryCount > 0) return '待重试 ' + hs.retryCount + ' 项（失败 ' + (hs.failures || 0) + ' 次，数据仍在内存）';
        if (!hs.ok) return '异常（失败 ' + (hs.failures || 0) + ' 次）';
        return '正常';
      } catch (e) { return '未知'; }
    }
    function syncHealthUI() {
      if (!el || !el.isConnected) return;
      const hEl = $('#d-health', el);
      const retryEl = $('#d-retry', el);
      if (hEl) hEl.textContent = healthText();
      if (retryEl) {
        let show = false;
        try {
          const YS = window.YanioStorage;
          const hs = YS && typeof YS.health === 'function' ? YS.health() : null;
          show = !!(hs && (hs.retryCount > 0 || !hs.ok));
        } catch (e) {}
        retryEl.hidden = !show;
      }
    }
    storageHealthSync = syncHealthUI;
    try {
      const retryBtn = $('#d-retry', el);
      if (retryBtn) retryBtn.addEventListener('click', function () {
        try {
          if (window.YanioStorage && typeof window.YanioStorage.retry === 'function') {
            window.YanioStorage.retry();
            H.toast('正在重试保存…');
          }
        } catch (e) {}
        setTimeout(function () { try { paintStorage(); } catch (e) {} }, 900);
      });
    } catch (e) {}

    $('#d-refresh', el).addEventListener('click', function () {
      paintStorage();
      H.toast('已刷新');
    });

    /* ---------- 自动清理模式（默认关闭，所有数据原样保留） ---------- */
    const acSeg = $('#d-ac-seg', el);
    if (acSeg) {
      acSeg.addEventListener('click', function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-ac]') : null;
        if (!btn) return;
        const mode = btn.getAttribute('data-ac');
        S.setAutoCleanMode(mode);
        syncAutoCleanUI(el);
        if (mode === 'off') {
          if (autoCleanTimer) { clearTimeout(autoCleanTimer); autoCleanTimer = 0; }
          H.toast('已关闭自动清理，所有数据与图片显示缓存完整保留');
        } else {
          H.toast('已开启' + (mode === 'deep' ? '深度整理' : '轻度清理') + '：会释放图片显示缓存，但不会删除本地图片');
          scheduleAutoClean(1200, 'manual');
        }
      });
    }
    syncAutoCleanUI(el);

    /* ---------- 存储瘦身：清旧键 → 迁旧内联图 → 清孤儿图片 → 压缩大图 → 清旧版离线缓存 ---------- */
    $('#d-slim', el).addEventListener('click', async function () {
      if (!(await H.confirm('存储瘦身',
        '会做五件事：\n\n1. 清掉旧版本 / 同账号其它页面遗留的非 yanio.* 键\n2. 把旧版本留在文字数据 / 字卡库里的 base64 图片与语音搬进媒体库（改成 mref）\n3. 删除没有任何聊天、动态、字卡、相册引用的图片和截图\n4. 把仍在使用的大图重新压缩为 WebP（最长边 1080，清晰度略降）；超过 3MB 的 GIF 只保留第一帧\n5. 删掉离线缓存里每个路径的旧版本（当前版本保留）\n\n聊天记录正文、字卡文字和设置不会被删。第一次在大存储上可能要十几秒，期间别关页面。',
        '开始瘦身'))) return;
      const btn = $('#d-slim', el);
      const note = $('#d-slim-note', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清理旧键…';
      if (note) note.textContent = '正在清理旧版本遗留键…';
      let foreignCount = 0, foreignBytes = 0;
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          /* 跳过 yanio.* 与存储层内部元数据 __yanio_*（WAL / 时间戳） */
          if (k && k.indexOf('yanio.') !== 0 && k.indexOf('__') !== 0) keys.push(k);
        }
        keys.forEach(function (k) {
          const v = localStorage.getItem(k) || '';
          foreignBytes += (k.length + v.length) * 2;
          foreignCount++;
          try { localStorage.removeItem(k); } catch (e) {}
        });
      } catch (e) {}
      let leg = { ok: false, migrated: 0, savedBytes: 0 };
      try {
        btn.textContent = '正在迁移旧内联图片…';
        if (note) note.textContent = '正在迁移旧版留在文字数据 / 字卡库里的图片与语音…';
        if (S.media && typeof S.media.migrateLegacyInline === 'function') {
          leg = await S.media.migrateLegacyInline({
            onProgress: function (done, total) {
              if (note && (done === 1 || done === total || done % 5 === 0)) {
                note.textContent = '正在检查旧数据 ' + done + ' / ' + total + ' 个键…';
              }
            }
          });
        }
      } catch (e) {}
      let orph = { ok: false, removed: 0, removedBytes: 0 };
      if (note) note.textContent = '正在扫描没有被引用的图片…';
      try { orph = await S.media.cleanOrphans(); } catch (e) {}
      let cmp = { ok: false, candidates: 0, compressed: 0, savedBytes: 0 };
      try {
        btn.textContent = '正在压缩大图…';
        cmp = await S.media.compress({
          minChars: 48000, maxSide: 1080, quality: 0.78,
          onProgress: function (done, total) {
            btn.textContent = '压缩大图 ' + done + '/' + total + '…';
            if (note && (done === 1 || done === total || done % 5 === 0)) {
              note.textContent = '正在压缩大图 ' + done + ' / ' + total + '…';
            }
          }
        });
      } catch (e) {}
      let oc = { ok: false, removed: 0, bytes: 0 };
      try {
        btn.textContent = '正在清理旧版离线缓存…';
        if (note) note.textContent = '正在清理旧版离线缓存…';
        oc = await pruneOfflineCache();
      } catch (e) {}
      let cgc = { ok: false, removed: 0, bytes: 0 };
      try {
        if (window.YanioStorage && typeof window.YanioStorage.gcChunks === 'function') {
          btn.textContent = '正在清理孤立分块…';
          if (note) note.textContent = '正在检查大文档分块引用…';
          if (typeof window.YanioStorage.flush === 'function') { try { await window.YanioStorage.flush(); } catch (e) {} }
          cgc = await window.YanioStorage.gcChunks();
        }
      } catch (e) {}
      const freed = foreignBytes + (leg.savedBytes || 0) + (orph.removedBytes || 0) + (cmp.savedBytes || 0) + (oc.bytes || 0) + (cgc.bytes || 0);
      const report = '已释放约 ' + fmt(freed) +
        '：旧键 ' + foreignCount + ' 项（' + fmt(foreignBytes) + '）' +
        ' · 旧内联图 / 语音 ' + (leg.migrated || 0) + ' 处（' + fmt(leg.savedBytes || 0) + '）' +
        ' · 无用图片 ' + (orph.removed || 0) + ' 张（' + fmt(orph.removedBytes || 0) + '）' +
        ' · 压缩 ' + (cmp.compressed || 0) + '/' + (cmp.candidates || 0) + ' 张（' + fmt(cmp.savedBytes || 0) + '）' +
        ' · 旧版离线缓存 ' + (oc.removed || 0) + ' 项（' + fmt(oc.bytes || 0) + '）' +
        ' · 孤立分块 ' + (cgc.removed || 0) + ' 块（' + fmt(cgc.bytes || 0) + '）';
      if (note) note.textContent = report + '。刷新页面后生效。';
      H.toast(freed > 0 ? '已释放约 ' + fmt(freed) : '已经很干净了');
      try { if (window.YanioStorage && window.YanioStorage.flush) await window.YanioStorage.flush(); } catch (e) {}
      btn.disabled = false;
      btn.textContent = old;
      paintStorage();
    });

    /* ---------- 导出 ---------- */
    $('#d-backup', el).addEventListener('click', async function () {
      const btn = $('#d-backup', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在打包…';
      try {
        const at = await runExport(function (done, total) {
          if (done === 1 || done === total || done % 5 === 0) btn.textContent = '正在打包 ' + done + '/' + total + '…';
        });
        const lastEl = $('#d-lastbackup', el);
        if (lastEl) lastEl.textContent = backupDayText(at);
        H.toast('备份已导出');
      } catch (e) {
        H.toast('导出失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 导入 ---------- */
    let importBusy = false;
    const setImportNote = function (t) {
      const note = $('#d-import-note', el);
      if (!note) return;
      note.hidden = !t;
      note.textContent = t || '';
    };
    const setImportLabel = function (t) {
      const lab = $('#d-import-label', el);
      if (lab) lab.textContent = t;
    };
    const sniffFileKind = async function (f) {
      try {
        const part = f.slice(0, 64);
        let ab = null;
        if (typeof part.arrayBuffer === 'function') ab = await part.arrayBuffer();
        else if (typeof FileReader === 'function') {
          ab = await new Promise(function (res, rej) {
            const rd = new FileReader();
            rd.onload = function () { res(rd.result); };
            rd.onerror = function () { rej(rd.error); };
            rd.readAsArrayBuffer(part);
          });
        }
        const buf = ab ? new Uint8Array(ab) : new Uint8Array(0);
        if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b &&
            (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07) &&
            (buf[3] === 0x04 || buf[3] === 0x06 || buf[3] === 0x08)) return 'zip';
        for (let i = 0; i < buf.length; i++) {
          const c = buf[i];
          if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) continue;
          if (c === 0x7b || c === 0x5b) return 'json';
          break;
        }
      } catch (e) {}
      if (/\.zip$/i.test(f.name || '') || /zip/i.test(f.type || '')) return 'zip';
      if (/\.json$/i.test(f.name || '') || /json/i.test(f.type || '')) return 'json';
      return '';
    };
    $('#d-file', el).addEventListener('change', async function (e) {
      const f = (e.target.files || [])[0];
      e.target.value = '';
      if (!f || importBusy) return;
      importBusy = true;
      const fileInput = $('#d-file', el);
      if (fileInput) fileInput.disabled = true;
      const readProgress = function (done, total) {
        setImportLabel('读取中…');
        setImportNote('正在校验备份 ' + done + ' / ' + total + '…');
      };
      let payload;
      try {
        setImportLabel('读取中…');
        setImportNote('正在读取备份文件（' + fmt(f.size || 0) + '）…');
        const kind = await sniffFileKind(f);
        if (kind === 'zip') {
          payload = await S.readBackupZip(f, { onProgress: readProgress, deferMedia: true });
        } else if (kind === 'json') {
          let text = '';
          try { text = await window.Y.util.readTextFile(f); }
          catch (e1) { text = ''; }
          if (text) {
            try { payload = JSON.parse(text); }
            catch (e2) { payload = await S.readBackupZip(f, { onProgress: readProgress, deferMedia: true }); }
          } else {
            payload = await S.readBackupZip(f, { onProgress: readProgress, deferMedia: true });
          }
        } else {
          payload = await S.readBackupZip(f, { onProgress: readProgress, deferMedia: true });
        }
      } catch (err) {
        setImportLabel('导入备份');
        setImportNote('');
        importBusy = false;
        if (fileInput) fileInput.disabled = false;
        H.toast(err && err.message ? err.message : '这个文件读不出来');
        return;
      }
      setImportLabel('导入备份');
      setImportNote('');
      if (!payload || payload.app !== 'yanio') {
        importBusy = false;
        if (fileInput) fileInput.disabled = false;
        H.toast('不是 yanio 的备份文件');
        return;
      }
      if (!(await H.confirm('导入备份', '导入会覆盖这台设备上的桌面、聊天、控制中心设置、TA 的手机、素材与图片。\n\n建议先导出一份当前数据。继续导入？', '导入'))) {
        importBusy = false;
        if (fileInput) fileInput.disabled = false;
        return;
      }
      try {
        setImportLabel('正在导入…');
        setImportNote('正在导入图片…');
        await S.importAll(payload, {
          onProgress: function (phase, done, total) {
            if (phase === 'media') {
              setImportLabel('导入图片 ' + done + '/' + total);
              setImportNote('正在导入图片 ' + done + ' / ' + total + '…');
            } else if (phase === 'state') {
              setImportLabel('写入数据…');
              setImportNote('正在写入数据，请稍候…');
            }
          }
        });
        stampBackup();
        if (window.YanioStorage && typeof window.YanioStorage.flush === 'function') {
          try {
            const ok = await window.YanioStorage.flush();
            if (ok === false) throw new Error('导入没有完成：浏览器存储写入失败或空间不足，请稍后重试');
          } catch (e) {
            if (e && e.message && e.message.indexOf('导入没有完成') === 0) throw e;
          }
        }
        setImportLabel('导入完成');
        setImportNote('已导入，正在刷新…');
        H.toast('已导入，正在刷新…');
        setTimeout(function () { location.reload(); }, 700);
      } catch (err) {
        setImportLabel('导入备份');
        setImportNote('');
        importBusy = false;
        if (fileInput) fileInput.disabled = false;
        H.toast(err && err.message ? err.message : '导入失败');
      }
    });

    /* ---------- 清除未播放语音缓存 ---------- */
    $('#d-voice-clear-unplayed', el).addEventListener('click', async function () {
      const btn = $('#d-voice-clear-unplayed', el);
      const old = btn.textContent;
      btn.disabled = true;
      try {
        const v = await voiceCacheInfo();
        const un = Math.max(0, (v.n || 0) - (v.played || 0));
        if (!un) { H.toast('没有未播放的语音缓存'); return; }
        if (!(await H.confirm('清除未播放语音', '会删掉 ' + un + ' 条自动预取但没点播过的缓存，已播放的语音会保留。\n\n下次点播这些句子会重新合成。继续？', '清除'))) return;
        btn.textContent = '正在清除…';
        const r = await clearUnplayedVoiceCache();
        if (!r || !r.ok) throw new Error('clear failed');
        H.toast(r.removed ? ('已清除 ' + r.removed + ' 条，释放约 ' + fmt(r.bytes || 0)) : '没有未播放的语音缓存');
        paintStorage();
      } catch (e) {
        H.toast('清除失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清理旧版离线缓存 ---------- */
    $('#d-cache-clear', el).addEventListener('click', async function () {
      if (!(await H.confirm('清理旧版离线缓存', '会删掉 Service Worker 离线缓存里每个路径的旧版本，只保留当前版本；不影响聊天、字卡和其它数据。下次断网需要的资源会自动重新缓存。继续？', '清理'))) return;
      const btn = $('#d-cache-clear', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清理…';
      try {
        const r = await pruneOfflineCache();
        if (!r || !r.ok) throw new Error('prune failed');
        H.toast(r.removed ? ('已清理 ' + r.removed + ' 项，释放约 ' + fmt(r.bytes || 0)) : '没有旧版离线缓存');
        paintStorage();
      } catch (e) {
        H.toast('清理失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清除语音缓存 ---------- */
    $('#d-voice-clear', el).addEventListener('click', async function () {
      if (!(await H.confirm('清除语音缓存', '已缓存的所有 MiniMax 语音都会删掉，下次朗读需要重新合成。\n\n字卡库里的语音字卡、聊天记录和设置不受影响。继续？', '清除'))) return;
      const btn = $('#d-voice-clear', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清除…';
      try {
        const ok = await clearVoiceCache();
        if (!ok) throw new Error('clear failed');
        H.toast('语音缓存已清除');
        paintStorage();
      } catch (e) {
        H.toast('清除失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清除阅读书库 ---------- */
    $('#d-reading-clear', el).addEventListener('click', async function () {
      if (!(await H.confirm('清除阅读书库', '会删除书架上的所有书、阅读进度、书签、书里消息、一起看邀请和阅读里上传的字体。\n\n不影响聊天、桌面和其它数据。', '清除'))) return;
      const btn = $('#d-reading-clear', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清除…';
      try {
        const ok = await clearExtraDb('yanio-reading', 2, ['books', 'fonts']);
        if (!ok) throw new Error('clear failed');
        try { localStorage.removeItem('yanio.reading.v1'); } catch (e) {}
        H.toast('阅读书库已清除');
        await paintStorage();
      } catch (e) {
        H.toast('清除失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清除全局字体 ---------- */
    $('#d-decorfont-clear', el).addEventListener('click', async function () {
      if (!(await H.confirm('清除全局字体', '会删除装修里上传的全局字体并恢复系统默认，不影响壁纸、图标、文字颜色等其它装修。', '清除'))) return;
      const btn = $('#d-decorfont-clear', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清除…';
      try {
        const ok = await clearExtraDb('yanio-decor', 1, ['fonts']);
        if (!ok) throw new Error('clear failed');
        let raw = null;
        try {
          const cur = JSON.parse(localStorage.getItem('yanio.decor.v1') || 'null');
          if (cur && typeof cur === 'object') {
            cur.font = { id: '', list: [] };
            raw = JSON.stringify(cur);
            localStorage.setItem('yanio.decor.v1', raw);
          }
        } catch (e) {}
        fireStorageKey('yanio.decor.v1', raw);
        try { if (window.YanioGlobalFont && window.YanioGlobalFont.refresh) window.YanioGlobalFont.refresh(); } catch (e) {}
        H.toast('全局字体已清除');
        await paintStorage();
      } catch (e) {
        H.toast('清除失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清除音乐本机音频与封面 ---------- */
    $('#d-music-clear', el).addEventListener('click', async function () {
      if (!(await H.confirm('清除音乐本机音频与封面', '会删除本机导入的音频、自定义封面和对应的本机曲目；音乐曲库里的网易云歌曲、歌单与设置会保留。\n\n不影响聊天、桌面和其它应用。', '清除'))) return;
      const btn = $('#d-music-clear', el);
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = '正在清除…';
      try {
        const ok = await clearExtraDb('yanio-music', 1, ['audio', 'covers']);
        if (!ok) throw new Error('clear failed');
        pruneMusicLocalData();
        H.toast('音乐本机音频与封面已清除');
        await paintStorage();
      } catch (e) {
        H.toast('清除失败，再试一次');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    });

    /* ---------- 清空主页数据 ---------- */
    $('#d-reset', el).addEventListener('click', function () {
      H.confirm('清空主页数据', '字卡、动态、照片、短信、通话、桌面小组件与装修都会回到初始。\n\n聊天与 TA 的手机不受影响。', '清空').then(function (ok) {
        if (!ok) return;
        H.S = JSON.parse(JSON.stringify(H.SEED));
        if (H.social && H.social.reset) H.social.reset();
        if (window.Y && window.Y.momentsConfig) window.Y.momentsConfig.reset();
        try { localStorage.removeItem('yanio.x.ui.v1'); } catch (e) {}
        H.save(); H.tick();
        if (H.decor && H.decor.reset) H.decor.reset(true);
        if (H.widgets) H.widgets.refresh();
        buildStorage(el);
        H.toast('已恢复初始');
      });
    });

    /* ---------- 清空所有数据 ---------- */
    $('#d-wipe', el).addEventListener('click', async function () {
      if (!(await H.confirm('清空所有数据', '聊天记录、TA 的手机、素材、桌面数据、导入的图片和语音缓存都会删掉，刷新后回到初始状态。\n\n这个操作不能撤销，建议先导出完整备份。', '全部清空'))) return;
      const btn = $('#d-wipe', el);
      btn.disabled = true;
      btn.textContent = '正在清空…';
      try {
        await S.wipeAll();
        try {
          const ss = [];
          for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k && k.indexOf('yanio.') === 0) ss.push(k);
          }
          ss.forEach(function (k) { try { sessionStorage.removeItem(k); } catch (e) {} });
        } catch (e) {}
        location.reload();
      } catch (e) {
        H.toast('清空失败，正在刷新恢复…');
        btn.disabled = false;
        btn.textContent = '清空所有数据';
        setTimeout(function () { location.reload(); }, 900);
      }
    });

    /* ---------- 一键修复（存储异常 / 页面卡顿） ---------- */
    function paintRepair() {
      if (!el || !el.isConnected) return;
      const badge = el.querySelector('[data-fx-badge]');
      const box = el.querySelector('[data-fx-issues]');
      if (!badge || !box) return;
      detectRepair().then(function (r) {
        if (!document.contains(el) || !document.contains(box)) return;
        const n = r.issues.length;
        badge.textContent = n ? ('发现 ' + n + ' 项') : '状态正常';
        badge.classList.toggle('warn', n > 0);
        if (!n) {
          box.innerHTML = '<span class="fx-ok">存储写入、缓存与内存都正常；页面卡顿或数据异常时，点「一键修复」会清理缓存并刷新。</span>';
          return;
        }
        box.innerHTML = r.issues.map(function (it) {
          return '<div class="fx-issue ' + (it.level === 'bad' ? 'bad' : 'warn') + '">' + esc(it.text) + '</div>';
        }).join('');
      }, function () {});
    }
    repairPaintSync = paintRepair;
    let repairBusy = false;
    const repairBtn = $('#d-repair', el);
    const repairNote = $('#d-repair-note', el);
    if (repairBtn) repairBtn.addEventListener('click', async function () {
      if (repairBusy || repairRunning) return;
      repairBusy = true;
      repairBtn.disabled = true;
      const oldLabel = repairBtn.textContent;
      repairBtn.textContent = '正在修复…';
      if (repairNote) { repairNote.hidden = false; repairNote.textContent = '正在检查存储与缓存…'; }
      const res = await runRepair({
        trigger: 'storage-page',
        reload: true,
        onStep: function (text) {
          if (repairBtn) repairBtn.textContent = text;
          if (repairNote) repairNote.textContent = text;
        },
        beforeReload: function (report) {
          if (repairNote) repairNote.textContent = (report.summary || '修复完成') + '；正在刷新页面…';
        }
      });
      repairBusy = false;
      if (res && res.ok && res.reload) return;
      if (repairBtn) { repairBtn.disabled = false; repairBtn.textContent = oldLabel; }
      if (repairNote) {
        repairNote.hidden = false;
        repairNote.textContent = (res && res.warn) ? res.warn : ((res && res.summary) ? res.summary : '修复没有完成，请稍后再试');
      }
      try { paintStorage(); } catch (e) {}
      paintRepair();
    });
    const repairCheckBtn = $('#d-repair-check', el);
    if (repairCheckBtn) repairCheckBtn.addEventListener('click', function () {
      const note = $('#d-repair-note', el);
      if (note) note.hidden = true;
      paintRepair();
      H.toast('已重新检查');
    });

    paintStorage();
  }

  /* ---------------- 启动时的备份提醒弹窗 ---------------- */
  function hasUserData() {
    try {
      const chat = S.chat();
      if (chat && Array.isArray(chat.messages) && chat.messages.length > 0) return true;
    } catch (e) {}
    try {
      const s = H.S || {};
      if ((s.cards || []).length || (s.favs || []).length || (s.moments || []).length || (s.calls || []).length) return true;
      if (s.profile && (String(s.profile.name || '').trim() || (String(s.profile.status || '').trim() && String(s.profile.status || '').trim() !== '像一条没有发出的消息。'))) return true;
      /* 默认种子（相册 p3/p4、短信 s1/s2）不算用户数据；在种子会话里继续聊过也算 */
      if ((s.photos || []).some(function (p) { return p && p.id !== 'p3' && p.id !== 'p4'; })) return true;
      if ((s.sms || []).some(function (t) {
        if (!t) return false;
        if (t.id !== 's1' && t.id !== 's2') return true;
        return Array.isArray(t.msgs) && t.msgs.length > 2;
      })) return true;
    } catch (e) {}
    /* 其它入口的用户内容：雪迹 / 触碰 / 问心 / 相机 / 装修 / TA 的手机与截图 */
    try {
      const extra = ['yanio.snow.v1', 'yanio.touch.v1', 'yanio.wenxin.v1', 'yanio.camera.v1', 'yanio.decor.v1', 'yanio.music.v1', 'yanio.mailbox.v1', 'yanio.vchat.v1', 'yanio.qchat.v1', 'yanio.tchat.v1', 'yanio.reading.v1', 'yanio.compass.v1', 'yanio.ddz.v1', 'yanio.monopoly.v1', 'yanio.flychess.v1', 'yanio.maze.v1', 'yanio.gift.v1'];
      for (let i = 0; i < extra.length; i++) {
        if (localStorage.getItem(extra[i])) return true;
      }
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (k.indexOf('yanio.phone.v1.') === 0 || k.indexOf('yanio.phone.shots.v1.') === 0) return true;
      }
    } catch (e) {}
    try {
      const c = window.Y.materials.counts(chatInfo().id);
      if ((c.text || 0) + (c.images || 0) > 0) return true;
    } catch (e) {}
    return false;
  }

  function remindBusy() {
    if (document.hidden) return true;
    const boot = document.getElementById('boot-layer');
    if (boot && !boot.classList.contains('done')) return true;
    const gate = document.getElementById('beta-gate');
    if (gate && !gate.hidden) return true;
    const panel = document.getElementById('panel');
    if (panel && !panel.hidden) return true;
    return !!document.querySelector(
      '.ctrl-layer.on,.ctrl-ask,.w-sheet,.dc-layer,.dc-mini-layer,.decor-bar,.u-cf,.ask-mask,' +
      '.view-frame:not([hidden]),.notice-layer:not([hidden]),.nv-layer:not([hidden]),.nh-layer:not([hidden]),' +
      '.call-layer:not([hidden]),.upgp:not([hidden])'
    );
  }

  let remindLayer = null;
  let remindReturnFocus = null;
  let remindQuotaMode = false;

  /* 便签只拦自己这张纸：点到外面的桌面按钮时收起便签，
     但不吞掉这次点击，下面的应用照常打开 */
  function onRemindOutside(e) {
    if (!remindLayer || remindLayer.hidden) return;
    const note = remindLayer.querySelector('.br-note');
    if (note && note.contains(e.target)) return;
    closeRemind();
  }

  function closeRemind(skipSnooze) {
    if (!remindLayer || remindLayer.hidden) return;
    remindLayer.hidden = true;
    if (!skipSnooze) {
      if (remindQuotaMode) snoozeQuota();
      else snoozeRemind();
    }
    document.removeEventListener('keydown', onRemindKey);
    document.removeEventListener('click', onRemindOutside, true);
    const back = remindReturnFocus;
    remindReturnFocus = null;
    if (back && back !== document.body && document.contains(back) && typeof back.focus === 'function') {
      try { back.focus({ preventScroll: true }); } catch (e) {}
    } else {
      const active = document.activeElement;
      if (active && remindLayer.contains(active) && typeof active.blur === 'function') {
        try { active.blur(); } catch (e) {}
      }
    }
  }

  function onRemindKey(e) {
    if (!remindLayer || remindLayer.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeRemind(); return; }
    if (e.key !== 'Tab') return;
    const note = remindLayer.querySelector('.br-note');
    if (!note) return;
    const nodes = Array.prototype.slice.call(
      note.querySelectorAll('button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')
    ).filter(function (n) { return n.offsetParent !== null; });
    if (!nodes.length) { e.preventDefault(); note.focus(); return; }
    const first = nodes[0], last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !note.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last || !note.contains(active)) {
      e.preventDefault(); first.focus();
    }
  }

  function ensureRemindLayer() {
    if (remindLayer && remindLayer.parentNode) return remindLayer;
    const host = document.getElementById('home') || document.body;
    const el = document.createElement('div');
    el.className = 'br-mask';
    el.id = 'backupRemind';
    el.hidden = true;
    el.innerHTML =
      '<div class="br-note" role="dialog" aria-modal="true" aria-labelledby="br-title" tabindex="-1">' +
        '<button type="button" class="br-x" id="br-close" aria-label="关闭">' +
          '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
        '</button>' +
        '<div class="br-head">' +
          '<div class="br-head-txt">' +
            '<div class="br-kicker">SAVE NOTE · 存档便签</div>' +
            '<div class="br-title" id="br-title">给这段日子留个底</div>' +
          '</div>' +
        '</div>' +
        '<div class="br-when" id="br-when"></div>' +
        '<p class="br-body" id="br-body">聊天、短信、私信等内容只保存在本地设备，也只留在当前浏览器里；清理缓存、换设备或重装后会跟着消失。手机浏览器在长期未访问或存储空间不足时，也可能会自动清除本地数据。导出一份 JSON 收好，回来时还能原样接着用。</p>' +
        '<div class="br-have" id="br-have" hidden></div>' +
        '<div class="br-acts">' +
          '<button type="button" class="br-go" id="br-go">现在导出备份</button>' +
        '</div>' +
        '<div class="br-foot">' +
          '<button type="button" class="br-link" id="br-later">3 天后再提醒</button>' +
          '<button type="button" class="br-link" id="br-open">打开数据页</button>' +
        '</div>' +
      '</div>';
    el.addEventListener('click', async function (e) {
      if (e.target === el || e.target.closest('#br-close') || e.target.closest('#br-later')) {
        closeRemind();
        return;
      }
      if (e.target.closest('#br-open')) {
        closeRemind(true);
        if (H && typeof H.openApp === 'function') H.openApp('storage');
        return;
      }
      const go = e.target.closest('#br-go');
      if (go) {
        if (go.disabled) return;
        go.disabled = true;
        go.textContent = '正在打包…';
        try {
          const at = await runExport();
          const title = el.querySelector('#br-title');
          const when = el.querySelector('#br-when');
          const body = el.querySelector('#br-body');
          const later = el.querySelector('#br-later');
          if (title) title.textContent = '存档已经收好';
          if (when) when.textContent = '刚刚导出 · ' + backupDayText(at);
          if (body) body.textContent = '文件已下载到这台设备。建议再复制一份到网盘或电脑，换设备时导入它就能回来。';
          if (later) later.textContent = '知道了';
          go.textContent = '已导出 ✓';
          go.classList.add('done');
          if (later) { try { later.focus({ preventScroll: true }); } catch (e) {} }
          H.toast('备份已导出');
        } catch (err) {
          go.disabled = false;
          go.textContent = '现在导出备份';
          H.toast('导出失败，再试一次');
        }
      }
    });
    host.appendChild(el);
    remindLayer = el;
    return el;
  }

  function showRemind(at, quota) {
    remindQuotaMode = !!quota;
    const el = ensureRemindLayer();
    const title = el.querySelector('#br-title');
    const when = el.querySelector('#br-when');
    const body = el.querySelector('#br-body');
    const go = el.querySelector('#br-go');
    const later = el.querySelector('#br-later');
    if (quota) {
      if (title) title.textContent = '存储空间快满了';
      if (when) when.textContent = '已用 ' + fmt(quota.usage) + ' / ' + fmt(quota.quota) + '（' + quota.pct + '%）';
      if (body) body.textContent = '浏览器给这个站点的存储空间快用完了；空间不足时，浏览器可能会清理本地数据。建议先导出完整备份，再到「存储与数据」做一次存储瘦身（不会删聊天记录和字卡文字）。';
    } else {
      if (title) title.textContent = '给这段日子留个底';
      if (when) when.textContent = backupWhenText(at);
      if (body) body.textContent = '聊天、短信、私信等内容只保存在本地设备，也只留在当前浏览器里；清理缓存、换设备或重装后会跟着消失。手机浏览器在长期未访问或存储空间不足时，也可能会自动清除本地数据。导出一份 JSON 收好，回来时还能原样接着用。';
    }
    if (go) { go.disabled = false; go.textContent = '现在导出备份'; go.classList.remove('done'); }
    if (later) later.textContent = '3 天后再提醒';
    const have = el.querySelector('#br-have');
    if (have) {
      const sum = dataSummary();
      have.hidden = !sum;
      have.textContent = sum ? '本机现有：' + sum : '';
    }
    remindReturnFocus = document.activeElement;
    el.hidden = false;
    const note = el.querySelector('.br-note');
    if (note) { try { note.focus({ preventScroll: true }); } catch (e) { note.focus(); } }
    document.addEventListener('keydown', onRemindKey);
    document.addEventListener('click', onRemindOutside, true);
  }

  /* ---------------- 自动清理（可选模式；默认关闭 = 所有数据原样保留） ---------------- */
  const AUTO_CLEAN_WEEK = 7 * 86400000;
  let autoCleanTimer = 0;
  let autoCleanBusy = false;

  function syncAutoCleanUI(root) {
    const scope = root && root.querySelector ? root : document;
    const seg = scope.querySelector('#d-ac-seg');
    const note = scope.querySelector('#d-ac-note');
    const st = S.autoCleanState();
    if (seg) {
      const btns = seg.querySelectorAll('button[data-ac]');
      for (let i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('on', btns[i].getAttribute('data-ac') === st.mode);
      }
    }
    if (note) {
      let desc;
      if (st.mode === 'off') {
        desc = '关闭（默认）：所有本地图片、聊天、字卡和图片显示缓存都完整保留；不自动删除任何数据，也不压缩图片。';
      } else if (st.mode === 'light') {
        desc = '轻度清理（有什么用）：每周空闲时只清临时与无引用数据（旧内联图迁入媒体库、无引用图片/截图、旧版离线缓存、孤立分块），同时释放不常用图片的页面显示缓存来降低内存占用；图片本体仍保存在本地、不会删除，下次看图会重新读取。适合图片很多、旧手机容易卡顿或内存不足的用户，不会动聊天 / 字卡 / 动态 / 相册 / 书 / 设置，也不压缩图片。';
      } else {
        desc = '深度整理（有什么用）：包含轻度清理的全部内容，并把仍在用的大图转成更小的 WebP（最长边 1080，清晰度略降，会改写本地图片版本）；同样释放不常用图片的页面显示缓存来降低内存占用，图片本体不会删除。适合存储空间也紧张、愿意用一点画质换取更小体积的用户。';
      }
      const last = st.lastAt
        ? ('上次自动清理：' + backupDayText(st.lastAt) + (st.lastFreed ? '，释放约 ' + fmt(st.lastFreed) : ''))
        : '还没有自动清理记录';
      note.textContent = desc + ' ' + last + '。';
    }
  }

  async function runAutoCleanNow(trigger) {
    const st = S.autoCleanState();
    if (st.mode === 'off' || autoCleanBusy) return { ok: false, skipped: true };
    autoCleanBusy = true;
    const deep = st.mode === 'deep';
    let leg = { migrated: 0, savedBytes: 0 };
    let orph = { removed: 0, removedBytes: 0 };
    let oc = { removed: 0, bytes: 0 };
    let cgc = { removed: 0, bytes: 0 };
    let cmp = { compressed: 0, savedBytes: 0 };
    try {
      try { if (S.media && typeof S.media.migrateLegacyInline === 'function') leg = await S.media.migrateLegacyInline(); } catch (e) {}
      try { if (S.media && typeof S.media.cleanOrphans === 'function') orph = await S.media.cleanOrphans(); } catch (e) {}
      try { oc = await pruneOfflineCache(); } catch (e) {}
      try {
        if (window.YanioStorage && typeof window.YanioStorage.gcChunks === 'function') {
          if (typeof window.YanioStorage.flush === 'function') await window.YanioStorage.flush();
          cgc = await window.YanioStorage.gcChunks();
        }
      } catch (e) {}
      if (deep) {
        try {
          if (S.media && typeof S.media.compress === 'function') {
            cmp = await S.media.compress({ minChars: 48000, maxSide: 1080, quality: 0.78 });
          }
        } catch (e) {}
      }
    } finally {
      autoCleanBusy = false;
    }
    const freed = (leg.savedBytes || 0) + (orph.removedBytes || 0) + (oc.bytes || 0) +
      (cgc.bytes || 0) + (cmp.savedBytes || 0);
    const extra = { lastAt: Date.now(), lastFreed: freed };
    const cur = S.autoCleanState();
    S.setAutoCleanMode(cur.mode || st.mode, extra);
    try { syncAutoCleanUI(document); } catch (e) {}
    return { ok: true, freed: freed, mode: st.mode, deep: deep };
  }

  function scheduleAutoClean(delay, trigger) {
    if (autoCleanTimer) return;
    if (S.autoCleanState().mode === 'off') return;
    const trig = trigger || 'auto';
    autoCleanTimer = setTimeout(function () {
      autoCleanTimer = 0;
      try {
        if (document.visibilityState === 'hidden') { scheduleAutoClean(20000, trig); return; }
      } catch (e) {}
      if (S.autoCleanState().mode === 'off') return;
      runAutoCleanNow(trig).catch(function () {});
    }, delay == null ? 8000 : delay);
  }

  function checkAutoClean() {
    try {
      const st = S.autoCleanState();
      if (st.mode === 'off' || autoCleanBusy || autoCleanTimer) return;
      const now = Date.now();
      /* 只按每周节奏触发，不看存储配额百分比（本地存储按需扩容，不该因比例触发清理） */
      if (!st.lastAt || now - st.lastAt >= AUTO_CLEAN_WEEK) {
        scheduleAutoClean(6000, 'auto');
      }
    } catch (e) {}
  }

  function checkBackupRemind(tries) {
    tries = tries || 0;
    if (remindLayer && !remindLayer.hidden) return;
    const now = Date.now();
    const st = backupState();
    const backupSnoozed = !!(st.snoozeUntil && now < st.snoozeUntil);
    const last = st.at;
    const due = !backupSnoozed && (!last || now - last > REMIND_DAYS * 86400000);
    const quotaAllowed = !(quotaSnoozeUntil() > now);
    if (!due && !(quotaAllowed && navigator.storage && navigator.storage.estimate)) return;
    const show = function (near) {
      const quota = quotaAllowed ? near : null;
      if ((!due && !quota) || !hasUserData()) return;
      if (remindBusy()) {
        /* 开屏 / 公告 / 口令门 / 面板还开着：等它让开再停出便签，本轮最多等 6 分钟 */
        if (tries < 240) setTimeout(function () { checkBackupRemind(tries + 1); }, 1500);
        return;
      }
      showRemind(last, quota);
    };
    if (quotaAllowed && navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (q) {
        let near = null;
        if (q && q.quota > 0 && q.usage / q.quota >= 0.85) {
          near = { usage: q.usage, quota: q.quota, pct: Math.round(q.usage / q.quota * 100) };
        }
        show(near);
      }, function () { show(null); });
    } else {
      show(null);
    }
  }

  /* ---------------- 一键修复（存储异常 / 页面卡顿） ----------------
     手机网页上常见两类问题：
       1. 写入失败 / 退回原生小缓存 / 配额将满 / 旧缓存与孤立分块越积越多；
       2. 长时间使用后图片显示缓存、聊天解析缓存堆在内存里，页面发闷掉帧。
     修复只做「不丢数据」的安全动作，不删除聊天记录、字卡、照片、动态与设置；
     清理完会刷新页面，把内存和运行状态一次性还原干净。 */
  const REPAIR_KEY = 'yanio.repair.v1';
  let repairRunning = false;
  let lastSaveFail = null;

  function repairStore() {
    try { return JSON.parse(sessionStorage.getItem(REPAIR_KEY) || 'null') || {}; } catch (e) { return {}; }
  }
  function repairStoreSave(o) {
    try { sessionStorage.setItem(REPAIR_KEY, JSON.stringify(o || {})); } catch (e) {}
  }
  function storageHealth() {
    try {
      const ys = window.YanioStorage;
      return ys && typeof ys.health === 'function' ? ys.health() : null;
    } catch (e) { return null; }
  }
  function repairPerfOn() {
    try {
      if (window.YanioControl && typeof window.YanioControl.perfOn === 'function') return !!window.YanioControl.perfOn();
      const sys = JSON.parse(localStorage.getItem('yanio.system.v1') || '{}');
      return !(sys && sys.perf && sys.perf.on === false);
    } catch (e) { return true; }
  }
  function probeIdb() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) return resolve({ ok: false, reason: '这台浏览器不支持' });
      let settled = false;
      const done = function (v) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(v);
      };
      const timer = setTimeout(function () { done({ ok: false, reason: '打开超时' }); }, 3500);
      let req;
      try { req = indexedDB.open('yanio-state', 1); }
      catch (e) { return done({ ok: false, reason: '被浏览器拦截' }); }
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (db && !db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        } catch (e) {}
      };
      req.onsuccess = function () {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('kv')) throw new Error('no-store');
          const tx = db.transaction('kv', 'readonly');
          const r = tx.objectStore('kv').get('yanio.chat.v1');
          r.onsuccess = function () { try { db.close(); } catch (e) {} done({ ok: true }); };
          r.onerror = function () { try { db.close(); } catch (e) {} done({ ok: false, reason: '读取失败' }); };
        } catch (e) {
          try { db.close(); } catch (e2) {}
          done({ ok: false, reason: '读取失败' });
        }
      };
      req.onerror = function () {
        done({ ok: false, reason: (req.error && req.error.name === 'QuotaExceededError') ? '空间不足' : '打开失败' });
      };
      req.onblocked = function () { done({ ok: false, reason: '被其它页面占用' }); };
    });
  }
  function flushWithTimeout(ms) {
    return new Promise(function (resolve) {
      let done = false;
      const timer = setTimeout(function () { if (!done) { done = true; resolve(false); } }, ms || 5000);
      let p;
      try {
        p = window.YanioStorage && typeof window.YanioStorage.flush === 'function' ? window.YanioStorage.flush() : true;
      } catch (e) { p = false; }
      Promise.resolve(p).then(function (v) {
        if (done) return;
        done = true; clearTimeout(timer);
        resolve(v !== false);
      }, function () {
        if (done) return;
        done = true; clearTimeout(timer);
        resolve(false);
      });
    });
  }

  async function detectRepair() {
    const health = storageHealth();
    const issues = [];
    let quota = null;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const q = await navigator.storage.estimate();
        if (q && q.quota > 0) {
          quota = { usage: q.usage || 0, quota: q.quota, pct: Math.round((q.usage || 0) / q.quota * 100) };
        }
      }
    } catch (e) {}
    if (health) {
      if (health.mode === 'native') {
        issues.push({ level: 'bad', text: '大容量存储暂时打不开，已退回浏览器小缓存（容易满、也更容易卡）' });
      } else if (!health.ok || health.retryCount > 0) {
        issues.push({
          level: 'bad',
          text: '有保存还没写进去' + (health.retryCount ? '（' + health.retryCount + ' 项待重试，数据还在内存里）' : '')
        });
      }
    }
    const wl = walStats();
    if (wl && wl.count > 0) {
      issues.push({ level: 'warn', text: '遗留 ' + wl.count + ' 项临时写盘日志（约 ' + fmt(wl.bytes || 0) + '），修复时会校验并清理' });
    }
    let saveFail = lastSaveFail;
    try {
      const ssAt = Number(window.__yanioSaveFailAt) || 0;
      if (ssAt && (!saveFail || ssAt > saveFail.at)) saveFail = { at: ssAt, msg: String(window.__yanioSaveFailMsg || '') };
    } catch (e) {}
    if (saveFail && Date.now() - (Number(saveFail.at) || 0) < 15 * 60 * 1000) {
      issues.push({ level: 'bad', text: '最近有改动没保存上' + (saveFail.msg ? '：' + saveFail.msg : '') });
    }
    if (quota && quota.pct >= 80) {
      issues.push({
        level: quota.pct >= 92 ? 'bad' : 'warn',
        text: '浏览器存储空间已用 ' + quota.pct + '%（' + fmt(quota.usage) + ' / ' + fmt(quota.quota) + '）'
      });
    }
    let perfOff = false;
    try { perfOff = !repairPerfOn(); } catch (e) {}
    if (perfOff) issues.push({ level: 'warn', text: '流畅模式已关闭，旧手机 / 低配更容易卡顿' });
    let lagAt = 0;
    try { lagAt = Number(window.__yanioLagAt) || 0; } catch (e) {}
    if (lagAt && Date.now() - lagAt < 10 * 60 * 1000) {
      issues.push({ level: 'warn', text: '刚才检测到明显掉帧，刷新一次可以释放内存与缓存' });
    }
    return { issues: issues, health: health, quota: quota, perfOn: !perfOff, wal: wl, lagAt: lagAt };
  }

  async function runRepair(opts) {
    opts = opts || {};
    if (repairRunning) return { ok: false, busy: true, warn: '正在修复中，请稍候' };
    repairRunning = true;
    const step = typeof opts.onStep === 'function' ? opts.onStep : function () {};
    const report = { at: Date.now(), ok: true, actions: [], freed: 0, warn: '', mode: '', reload: false, summary: '' };
    try {
      const ys = window.YanioStorage;
      step('正在重试保存…');
      try { if (ys && typeof ys.retry === 'function') ys.retry(); } catch (e) {}
      let flushed = await flushWithTimeout(5000);
      const beforeH = storageHealth();
      const beforeBad = !!(beforeH && (beforeH.mode === 'native' || !beforeH.ok || beforeH.retryCount > 0));
      if (flushed && !beforeBad) report.actions.push('保存已写盘');

      step('正在清理旧缓存与无用图片…');
      try {
        const oc = await pruneOfflineCache();
        if (oc && oc.removed) {
          report.freed += oc.bytes || 0;
          report.actions.push('旧版离线缓存 ' + oc.removed + ' 项');
        }
      } catch (e) {}
      try {
        if (ys && typeof ys.gcChunks === 'function') {
          await flushWithTimeout(2000);
          const cg = await ys.gcChunks();
          if (cg && cg.removed) {
            report.freed += cg.bytes || 0;
            report.actions.push('孤立分块 ' + cg.removed + ' 块');
          }
        }
      } catch (e) {}
      try {
        if (S.media && typeof S.media.cleanOrphans === 'function') {
          const or = await S.media.cleanOrphans();
          if (or && or.removed) {
            report.freed += or.removedBytes || 0;
            report.actions.push('无引用图片 ' + or.removed + ' 张');
          }
        }
      } catch (e) {}

      step('正在释放内存缓存…');
      try { if (S.media && typeof S.media.releaseMemory === 'function') S.media.releaseMemory({ hard: true }); } catch (e) {}
      try { if (typeof S.dropChatCache === 'function') S.dropChatCache(); } catch (e) {}
      report.actions.push('已释放内存缓存');

      let perfWasOff = false;
      try { perfWasOff = !repairPerfOn(); } catch (e) {}
      if (perfWasOff) {
        try {
          const sys = window.YanioSystem;
          if (sys && typeof sys.get === 'function' && typeof sys.update === 'function') {
            const cur = sys.get() || {};
            const perf = Object.assign({}, cur.perf || {}, { on: true });
            sys.update('perf', perf);
            if (window.YanioControl && typeof window.YanioControl.applyPerfMode === 'function') {
              window.YanioControl.applyPerfMode();
            }
            report.actions.push('已开启流畅模式');
          }
        } catch (e) {}
      }

      step('正在确认保存状态…');
      try { if (ys && typeof ys.retry === 'function') ys.retry(); } catch (e) {}
      flushed = await flushWithTimeout(6000);
      const afterH = storageHealth();
      const stillBad = !!(afterH && afterH.mode !== 'native' && (!afterH.ok || afterH.retryCount > 0));
      let localOk = true;
      try {
        localStorage.setItem('yanio.diag.probe', '1');
        localStorage.removeItem('yanio.diag.probe');
      } catch (e) { localOk = false; }
      report.mode = afterH ? afterH.mode : '';
      report.ok = !!(flushed && !stillBad && localOk);
      if (!report.ok) {
        report.warn = !localOk
          ? '浏览器存储写入失败：可能空间不足或处于无痕模式，请先导出完整备份'
          : (afterH && afterH.mode === 'native'
            ? '大容量存储暂时打不开，已退回小缓存；先导出完整备份，稍后再试'
            : '还有保存没写进去（数据仍在内存里），先别关页面，请导出完整备份后重试');
        step('保存还遇到问题');
        return report;
      }
      lastSaveFail = null;
      try { window.__yanioSaveFailAt = 0; window.__yanioSaveFailMsg = ''; } catch (e) {}
      if (afterH && afterH.mode === 'native') {
        const probe = await probeIdb();
        if (probe.ok) {
          report.actions.push('大容量存储已恢复可用');
        } else {
          report.warn = '大容量存储暂时仍不可用（' + (probe.reason || '原因未知') + '）；刷新后会自动再试，建议先到下方导出备份';
          report.actions.push('刷新后会重试大容量存储');
        }
      }
      const summary = (report.actions.length ? report.actions.join(' · ') : '检查完成，没有需要清理的') +
        (report.freed > 0 ? ' · 释放约 ' + fmt(report.freed) : '');
      report.summary = summary;
      report.reload = opts.reload !== false;
      if (report.reload) {
        const prev = repairStore();
        prev.last = { at: Date.now(), text: '一键修复完成：' + summary + '，页面已刷新', warn: report.warn || '' };
        prev.barSnoozeUntil = Date.now() + 30 * 60 * 1000;
        repairStoreSave(prev);
        step('修复完成，正在刷新…');
        if (typeof opts.beforeReload === 'function') {
          try { opts.beforeReload(report); } catch (e) {}
        }
        setTimeout(function () { try { location.reload(); } catch (e) {} }, 650);
      }
      return report;
    } catch (e) {
      report.ok = false;
      report.warn = '修复过程中出错：' + (e && e.message ? e.message : '未知错误');
      return report;
    } finally {
      repairRunning = false;
    }
  }

  /* ---------------- 自动提示条（存储异常 / 掉帧） ---------------- */
  let fixBarEl = null;
  let fixBarTimer = 0;
  let fixBarPending = null;
  let fixBarKind = '';
  let barStateTimer = 0;
  function canAutoBar() {
    try {
      if (document.hidden) return false;
      const boot = document.getElementById('boot-layer');
      if (boot && !boot.classList.contains('done')) return false;
      const gate = document.getElementById('beta-gate');
      if (gate && !gate.hidden) return false;
      const panel = document.getElementById('panel');
      if (panel && !panel.hidden) return false;
      if (document.querySelector('.ctrl-layer.on,.notice-layer:not([hidden]),.nv-layer:not([hidden]),.br-mask:not([hidden])')) return false;
      return true;
    } catch (e) { return false; }
  }
  function placeFixBar(el) {
    if (!el) return;
    try {
      const home = document.getElementById('home');
      const r = home ? home.getBoundingClientRect() : null;
      if (!r || r.width <= 0) return;
      const vw = window.innerWidth || 0;
      const pad = 12;
      let safeB = 0;
      try { safeB = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-b')) || 0; } catch (e) {}
      el.style.left = Math.round(Math.max(0, r.left + pad)) + 'px';
      el.style.right = 'auto';
      el.style.width = Math.max(120, Math.round(Math.min(r.width - pad * 2, vw - pad * 2))) + 'px';
      el.style.bottom = Math.round(Math.max(0, window.innerHeight - r.bottom) + 86 + safeB) + 'px';
    } catch (e) {}
  }
  function ensureFixBar() {
    if (fixBarEl && fixBarEl.parentNode) return fixBarEl;
    /* 挂到 body 而不是 #home：.home 自带 isolation:isolate 会把它关在层叠上下文里，
       压不过 z-index:300 的聊天 / 手机 iframe 视图（与控制中心通知横幅同一处理） */
    const host = document.body || document.getElementById('home');
    const el = document.createElement('div');
    el.className = 'fx-bar';
    el.id = 'fxBar';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<div class="fx-bar-tx"><b data-fx-bar-t>遇到一点问题</b><span data-fx-bar-s></span></div>' +
      '<div class="fx-bar-acts">' +
        '<button type="button" class="fx-bar-run" data-fx-bar-run>一键修复</button>' +
        '<button type="button" class="fx-bar-x" data-fx-bar-x>稍后</button>' +
      '</div>';
    el.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-fx-bar-x]')) {
        const st = repairStore();
        st.barSnoozeUntil = Date.now() + 30 * 60 * 1000;
        repairStoreSave(st);
        fixBarPending = null;
        if (fixBarEl) fixBarEl.hidden = true;
        fixBarKind = '';
        return;
      }
      if (ev.target.closest('[data-fx-bar-run]')) {
        const btn = el.querySelector('[data-fx-bar-run]');
        if (!btn || btn.disabled || repairRunning) return;
        btn.disabled = true;
        btn.textContent = '修复中…';
        const sub = el.querySelector('[data-fx-bar-s]');
        runRepair({
          trigger: 'fix-bar',
          reload: true,
          onStep: function (text) {
            if (sub) sub.textContent = text;
            btn.textContent = /刷新/.test(text) ? '正在刷新…' : '修复中…';
          }
        }).then(function (res) {
          if (res && res.ok && res.reload) return;
          btn.disabled = false;
          btn.textContent = '稍后再试';
          if (sub) sub.textContent = (res && res.warn) || '修复没有完成，可到 控制中心 → 数据 导出备份后再试';
        }, function () {
          btn.disabled = false;
          btn.textContent = '稍后再试';
          if (sub) sub.textContent = '修复没有完成，可到 控制中心 → 数据 导出备份后再试';
        });
      }
    });
    host.appendChild(el);
    fixBarEl = el;
    return el;
  }
  function scheduleFixBar() {
    if (fixBarTimer) return;
    let left = 80;
    const tick = function () {
      fixBarTimer = 0;
      if (!fixBarPending) return;
      if (canAutoBar()) {
        const p = fixBarPending;
        fixBarPending = null;
        showFixBar(p.kind, p.title, p.sub);
        return;
      }
      if (--left <= 0) { fixBarPending = null; return; }
      fixBarTimer = setTimeout(tick, 1500);
    };
    fixBarTimer = setTimeout(tick, 1500);
  }
  function showFixBar(kind, title, sub) {
    const st = repairStore();
    if (st.barSnoozeUntil && Date.now() < Number(st.barSnoozeUntil)) return;
    fixBarPending = { kind: kind, title: title || '遇到一点问题', sub: sub || '' };
    if (!canAutoBar()) { scheduleFixBar(); return; }
    const el = ensureFixBar();
    fixBarPending = null;
    fixBarKind = kind;
    const t = el.querySelector('[data-fx-bar-t]');
    const s = el.querySelector('[data-fx-bar-s]');
    const btn = el.querySelector('[data-fx-bar-run]');
    if (t) t.textContent = title || '遇到一点问题';
    if (s) s.textContent = sub || '';
    if (btn) { btn.disabled = false; btn.textContent = '一键修复'; }
    placeFixBar(el);
    el.hidden = false;
  }
  function checkStorageBar() {
    try {
      const h = storageHealth();
      if (!h) return;
      if (h.mode === 'native') {
        showFixBar('storage-native', '大容量存储暂时不可用', '已退回浏览器小缓存，点一下重试并刷新恢复');
      } else if (!h.ok || h.retryCount > 0) {
        showFixBar('storage-fail', '保存遇到问题',
          (h.retryCount ? '还有 ' + h.retryCount + ' 项没写进去，' : '') + '数据还在内存里，点一下重试并清理缓存');
      }
    } catch (e) {}
  }
  function showRepairResultToast(tries) {
    tries = tries || 0;
    if (!(H && typeof H.toast === 'function') && tries < 20) {
      setTimeout(function () { showRepairResultToast(tries + 1); }, 400);
      return;
    }
    try {
      const st = repairStore();
      if (!st.last) return;
      const at = Number(st.last.at) || 0;
      const text = String(st.last.text || '');
      const warn = String(st.last.warn || '');
      delete st.last;
      if (st.barSnoozeUntil && st.barSnoozeUntil < Date.now()) delete st.barSnoozeUntil;
      if (Object.keys(st).length) repairStoreSave(st);
      else { try { sessionStorage.removeItem(REPAIR_KEY); } catch (e) {} }
      if (!text || Date.now() - at > 90000) return;
      if (H && typeof H.toast === 'function') H.toast(text + (warn ? '（' + warn + '）' : ''), 5200);
    } catch (e) {}
  }

  window.YanioRepair = {
    status: detectRepair,
    run: runRepair,
    health: storageHealth,
    busy: function () { return repairRunning; }
  };

  function handleSaveFail(d) {
    if (!d) return;
    const at = Number(d.at) || Date.now();
    const msg = String(d.msg || '');
    if (!lastSaveFail || at >= lastSaveFail.at) lastSaveFail = { at: at, msg: msg };
    try { window.__yanioSaveFailAt = at; window.__yanioSaveFailMsg = msg; } catch (e) {}
    if (repairPaintSync) { try { repairPaintSync(); } catch (e) {} }
    if (repairRunning) return;
    showFixBar('save-fail', '有改动没保存上', '数据还在内存里，点一下重试并清理缓存');
  }

  try {
    window.addEventListener('yanio-storage-state', function () {
      if (storageHealthSync) { try { storageHealthSync(); } catch (e) {} }
      if (repairPaintSync) { try { repairPaintSync(); } catch (e) {} }
      if (barStateTimer) clearTimeout(barStateTimer);
      barStateTimer = setTimeout(checkStorageBar, 700);
    });
    window.addEventListener('yanio-save-fail', function (e) { handleSaveFail(e && e.detail); });
    window.addEventListener('message', function (e) {
      try {
        if (!e || e.origin !== location.origin) return;
        const d = e.data;
        if (!d || d.type !== 'yanio:save-fail') return;
        handleSaveFail({ at: d.at, msg: d.msg });
      } catch (err) {}
    });
    window.addEventListener('yanio-lag', function () {
      if (repairRunning) return;
      showFixBar('lag', '页面有点卡', '点一下释放缓存、开启流畅模式并刷新');
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) setTimeout(checkStorageBar, 800);
    });
    window.addEventListener('resize', function () {
      if (fixBarEl && !fixBarEl.hidden) placeFixBar(fixBarEl);
    });
  } catch (e) {}

  H.register('storage', { title: '存储与数据', build: buildStorage });

  /* 进站 3 秒后检查一次；在开屏 / 公告 / 面板让路后，再从桌面底部停出便签。
     之后每 15 分钟（页面可见时）复查一次配额与备份提醒。 */
  showRepairResultToast();
  setTimeout(function () { checkBackupRemind(0); }, 3000);
  setTimeout(function () { checkStorageBar(); }, 3800);
  setTimeout(function () { checkAutoClean(); }, 7000);
  setInterval(function () {
    try {
      if (document.visibilityState !== 'hidden') {
        checkBackupRemind(0);
        checkAutoClean();
        checkStorageBar();
      }
    } catch (e) {}
  }, 15 * 60 * 1000);
})();
