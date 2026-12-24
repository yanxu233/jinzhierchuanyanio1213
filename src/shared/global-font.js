/* yanio · 全局字体（装修模式上传，作用于界面 UI，不进入阅读器正文）
   - 元数据：yanio.decor.v1 的 font.{id,list}；二进制：IndexedDB `yanio-decor` 的 fonts 仓库
   - 在主文档 / 聊天 iframe / 手机 iframe 各自加载，只覆盖界面字体变量（--sans / --serif / --font / --font-serif）
   - 阅读器在 reading.css 里把界面字体变量重置为默认，正文用自己的 --rd-font，不和全局字体混用 */
(function () {
  "use strict";
  const KEY = 'yanio.decor.v1';
  const DB_NAME = 'yanio-decor';
  const DB_VERSION = 1;
  const STORE = 'fonts';
  const root = document.documentElement;
  const FALLBACK = {
    '--sans': '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC","Yu Gothic",system-ui,-apple-system,sans-serif',
    '--serif': '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC","Yu Mincho","SimSun",serif',
    '--font': '-apple-system,BlinkMacSystemFont,"PingFang SC","HarmonyOS Sans SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif',
    '--font-serif': '"Songti SC","STSong","Noto Serif SC",Georgia,serif'
  };
  const BASE = {};
  let dbPromise = null;
  let face = null;
  let faceId = '';
  let loadingId = '';
  let token = 0;

  function readDefaults() {
    let cs = null;
    try { cs = window.getComputedStyle(root); } catch (e) {}
    Object.keys(FALLBACK).forEach(function (name) {
      let v = '';
      try { v = cs ? String(cs.getPropertyValue(name) || '').trim() : ''; } catch (e) {}
      if (v) BASE[name] = v;
    });
  }
  function readDecor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return {};
      const o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function validId(id) {
    return /^[A-Za-z0-9_-]{1,40}$/.test(String(id || ''));
  }
  function activeId() {
    const d = readDecor();
    const f = d && d.font && typeof d.font === 'object' ? d.font : null;
    if (!f || !validId(f.id)) return '';
    const list = Array.isArray(f.list) ? f.list : [];
    if (list.length && !list.some(function (x) { return x && x.id === f.id; })) return '';
    return String(f.id);
  }
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return dbPromise;
  }
  function dbGet(id) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
          rq.onsuccess = function () { resolve(rq.result || null); };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function dbPut(id, buf) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(buf, id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function dbDel(id) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function dbClear() {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).clear();
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }

  function clearVars() {
    Object.keys(BASE).forEach(function (name) {
      try { root.style.removeProperty(name); } catch (e) {}
    });
  }
  function applyVars(id) {
    const family = 'YanioGlobal_' + id;
    Object.keys(BASE).forEach(function (name) {
      try { root.style.setProperty(name, '"' + family + '",' + BASE[name]); } catch (e) {}
    });
  }
  function releaseFace() {
    if (face) {
      try { document.fonts.delete(face); } catch (e) {}
    }
    face = null;
    faceId = '';
    loadingId = '';
    clearVars();
  }
  function refresh() {
    const mine = ++token;
    const id = activeId();
    if (!id) {
      releaseFace();
      return Promise.resolve(false);
    }
    if (faceId === id && face) {
      applyVars(id);
      return Promise.resolve(true);
    }
    if (loadingId === id) return Promise.resolve(false);
    loadingId = id;
    return dbGet(id).then(function (buf) {
      if (mine !== token) return false;
      if (!buf) { loadingId = ''; releaseFace(); return false; }
      let next = null;
      try { next = new FontFace('YanioGlobal_' + id, buf); } catch (e) { loadingId = ''; return false; }
      return next.load().then(function (loaded) {
        if (mine !== token) {
          try { document.fonts.delete(loaded); } catch (e) {}
          return false;
        }
        if (face) { try { document.fonts.delete(face); } catch (e) {} }
        try { document.fonts.add(loaded); } catch (e) {}
        face = loaded;
        faceId = id;
        loadingId = '';
        applyVars(id);
        try { window.dispatchEvent(new CustomEvent('yanio:global-font-applied', { detail: { id: id } })); } catch (e) {}
        return true;
      }, function () {
        if (mine === token) { loadingId = ''; releaseFace(); }
        return false;
      });
    }, function () {
      if (mine === token) { loadingId = ''; releaseFace(); }
      return false;
    });
  }

  /* ---------- 字体文件预处理：TTC 取第一款字重 ---------- */
  function tagAt(bytes, off) {
    return String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
  }
  function sumBE(u8) {
    let sum = 0;
    const len = u8.length;
    for (let i = 0; i < len; i += 4) {
      const a = u8[i] || 0, b = u8[i + 1] || 0, c = u8[i + 2] || 0, d = u8[i + 3] || 0;
      sum = (sum + ((a << 24) | (b << 16) | (c << 8) | d)) >>> 0;
    }
    return sum >>> 0;
  }
  function extractFirstTtc(ab) {
    const bytes = new Uint8Array(ab);
    const dv = new DataView(ab);
    if (bytes.length < 16 || tagAt(bytes, 0) !== 'ttcf') return null;
    const numFonts = dv.getUint32(8);
    if (!numFonts) return null;
    const fontOff = dv.getUint32(12);
    if (fontOff + 12 > bytes.length) return null;
    const sfnt = dv.getUint32(fontOff);
    const numTables = dv.getUint16(fontOff + 4);
    if (!numTables || fontOff + 12 + numTables * 16 > bytes.length) return null;
    const recs = [];
    let total = 12 + numTables * 16;
    for (let i = 0; i < numTables; i++) {
      const rec = fontOff + 12 + i * 16;
      const tag = tagAt(bytes, rec);
      const checksum = dv.getUint32(rec + 4);
      const off = dv.getUint32(rec + 8);
      const len = dv.getUint32(rec + 12);
      if (off + len > bytes.length) return null;
      total = (total + 3) & ~3;
      recs.push({ tag: tag, checksum: checksum, off: off, len: len, newOff: total });
      total = (total + len + 3) & ~3;
    }
    const out = new Uint8Array(total);
    const odv = new DataView(out.buffer);
    out.set(bytes.subarray(fontOff, fontOff + 12), 0);
    let headOff = -1;
    recs.forEach(function (r, i) {
      const p = 12 + i * 16;
      const rec = fontOff + 12 + i * 16;
      out.set(bytes.subarray(rec, rec + 4), p);
      odv.setUint32(p + 4, r.checksum);
      odv.setUint32(p + 8, r.newOff);
      odv.setUint32(p + 12, r.len);
      out.set(bytes.subarray(r.off, r.off + r.len), r.newOff);
      if (r.tag === 'head') headOff = r.newOff;
    });
    if (headOff >= 0 && headOff + 12 <= out.length) {
      odv.setUint32(headOff + 8, 0);
      const sum = sumBE(out);
      odv.setUint32(headOff + 8, (0xB1B0AFBA - sum) >>> 0);
    }
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  }
  function readFontFile(file, maxBytes) {
    const name = String(file && file.name || '');
    const m = /\.([a-z0-9]+)$/i.exec(name);
    const ext = m ? m[1].toLowerCase() : '';
    if (['ttf', 'otf', 'woff', 'woff2', 'ttc'].indexOf(ext) < 0) {
      return Promise.reject(new Error('请上传 TTF / OTF / WOFF / WOFF2 / TTC 字体文件'));
    }
    const limit = Math.max(1, Number(maxBytes) || 30 * 1024 * 1024);
    if (file.size > limit) return Promise.reject(new Error('字体文件太大（最多 ' + Math.round(limit / 1024 / 1024) + 'MB）'));
    return file.arrayBuffer().then(function (buf) {
      if (ext === 'ttc') {
        const out = extractFirstTtc(buf);
        if (!out) throw new Error('TTC 字体集合里没有可用的字体');
        return out;
      }
      return buf;
    });
  }

  readDefaults();
  window.YanioGlobalFont = {
    refresh: refresh,
    activeId: activeId,
    currentId: function () { return faceId; },
    putFont: dbPut,
    getFont: dbGet,
    removeFont: dbDel,
    clearAll: dbClear,
    readFontFile: readFontFile,
    extractFirstTtc: extractFirstTtc
  };

  window.addEventListener('storage', function (e) {
    if (!e || e.key === KEY || e.key == null) refresh();
  });
  window.addEventListener('yanio:global-font', function () { refresh(); });
  refresh();
})();
