/* yanio · 桌面第三页：阅读
   - 本地上传 TXT / MD / HTML / EPUB / PDF，书内容存 IndexedDB `yanio-reading`
   - 书架 / 分页阅读 / 目录 / 书签 / 字号 / 行距 / 字体 / 四种主题
   - 邀请联系人一起看（同意 / 拒绝），联系人按概率在书里发来消息
   - 元数据 / 进度 / 邀请 / 消息存 `yanio.reading.v1`，不引第三方依赖 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const R = window.ReadingCore;
  if (!R) throw new Error('ReadingCore 未加载');

  const KEY = 'yanio.reading.v1';
  const IDB_NAME = 'yanio-reading';
  const IDB_VERSION = 2;
  const IDB_STORE = 'books';
  const FONT_STORE = 'fonts';
  const MAX_FILE = 50 * 1024 * 1024;
  const MAX_FONT = 30 * 1024 * 1024;
  const MAX_MSG = 160;
  const DEFAULT_FONT_STACK = "\"Songti SC\",\"STSong\",\"Noto Serif SC\",\"Source Han Serif SC\",\"Yu Mincho\",\"SimSun\",Georgia,'Times New Roman',serif";
  const esc = H.esc;
  const pad2 = function (n) { return String(n).padStart(2, '0'); };

  let DB = null;
  let tickTimer = 0;
  let msgTimer = 0;
  let saveTimer = 0;
  let resizeTimer = 0;
  let replyTimers = [];
  let idbPromise = null;
  let ro = null;
  let keyHandler = null;

  const UI = {
    root: null,
    view: 'shelf',
    bookId: '',
    chapter: 0,
    page: 0,
    pageCount: 1,
    chapterPct: 0,
    pageW: 0,
    pageGap: 0,
    content: null,
    contentEl: null,
    viewport: null,
    drawer: '',
    draft: '',
    importBusy: false,
    pdfUrl: '',
    nextMsgAt: 0,
    token: 0,
    shelfScroll: 0,
    fontFace: null,
    fontFaceId: '',
    fontBusy: false,
    importText: '',
    tocQuery: '',
    plainCache: null,
    toolsOpen: false,
    settingsTab: 'read',
    tocTab: 'chapters',
    readStartAt: 0,
    shelfFilter: 'all',
    toolsTimer: 0,
    coverFor: '',
    savedTimer: 0,
    readerEntered: false
  };

  function toast(msg, ms) {
    try { if (typeof H.toast === 'function') H.toast(msg, ms || 2200); } catch (e) {}
  }
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function uid(p) { return (p || 'rd') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return {}; } }
  function alive() { return !!(UI.root && UI.root.isConnected && H.current === 'reading' && (!H.panel || !H.panel.hidden)); }
  function readingAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('reading')); } catch (e) { return false; } }

  /* ---------------- IndexedDB 书内容 ---------------- */
  function openIdb() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      let req;
      try { req = indexedDB.open(IDB_NAME, IDB_VERSION); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
          if (!db.objectStoreNames.contains(FONT_STORE)) db.createObjectStore(FONT_STORE);
        } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return idbPromise;
  }
  function idbGet(id) {
    return openIdb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const rq = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(id);
          rq.onsuccess = function () { resolve(rq.result || null); };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function idbPut(id, rec) {
    return openIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(rec, id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function idbDel(id) {
    return openIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }

  function idbFontGet(id) {
    return openIdb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const rq = db.transaction(FONT_STORE, 'readonly').objectStore(FONT_STORE).get(id);
          rq.onsuccess = function () { resolve(rq.result || null); };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function idbFontPut(id, buf) {
    return openIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(FONT_STORE, 'readwrite');
          tx.objectStore(FONT_STORE).put(buf, id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function idbFontDel(id) {
    return openIdb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(FONT_STORE, 'readwrite');
          tx.objectStore(FONT_STORE).delete(id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }

  /* ---------------- 状态 ---------------- */
  function defaultState() {
    return {
      v: 1,
      books: [],
      fonts: [],
      settings: clone(R.DEFAULT_SETTINGS),
      messages: {},
      pending: {},
      currentId: '',
      lastOpenAt: 0,
      readSec: 0,
      readWeekSec: 0,
      readWeekKey: ''
    };
  }
  function normProgress(raw) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return {
      chapter: Math.max(0, Math.trunc(Number(p.chapter) || 0)),
      page: Math.max(0, Math.trunc(Number(p.page) || 0)),
      chapterPct: R.clamp(Number(p.chapterPct) || 0, 0, 1),
      pct: R.clamp(Number(p.pct) || 0, 0, 1),
      at: Number(p.at) || 0
    };
  }
  function normReader(raw) {
    if (!raw || typeof raw !== 'object' || !raw.contactId) return null;
    const st = ['pending', 'accepted', 'rejected'].indexOf(raw.state) >= 0 ? raw.state : 'pending';
    return {
      contactId: String(raw.contactId),
      state: st,
      invitedAt: Number(raw.invitedAt) || Date.now(),
      due: Number(raw.due) || 0,
      decidedAt: Number(raw.decidedAt) || 0
    };
  }
  function normBookmark(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      id: String(raw.id || uid('bm')),
      chapter: Math.max(0, Math.trunc(Number(raw.chapter) || 0)),
      chapterPct: R.clamp(Number(raw.chapterPct) || 0, 0, 1),
      label: String(raw.label || '').slice(0, 60),
      note: String(raw.note || '').slice(0, 300),
      at: Number(raw.at) || Date.now()
    };
  }
  function normBook(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    let fmt = String(raw.format || 'txt').toLowerCase();
    if (fmt === 'markdown') fmt = 'md';
    if (fmt === 'htm') fmt = 'html';
    if (['txt', 'md', 'html', 'epub', 'pdf'].indexOf(fmt) < 0) fmt = 'txt';
    const readers = [];
    const seen = {};
    (Array.isArray(raw.readers) ? raw.readers : []).forEach(function (x) {
      const r = normReader(x);
      if (!r || seen[r.contactId]) return;
      seen[r.contactId] = 1;
      readers.push(r);
    });
    const bookmarks = [];
    (Array.isArray(raw.bookmarks) ? raw.bookmarks : []).forEach(function (x) {
      const bm = normBookmark(x);
      if (bm) bookmarks.push(bm);
    });
    return {
      id: String(raw.id),
      title: String(raw.title || '未命名').slice(0, 80) || '未命名',
      author: String(raw.author || '').slice(0, 60),
      format: fmt,
      size: Math.max(0, Number(raw.size) || 0),
      addedAt: Number(raw.addedAt) || Date.now(),
      lastReadAt: Number(raw.lastReadAt) || 0,
      nextMsgAt: Number(raw.nextMsgAt) || 0,
      totalChapters: Math.max(1, Math.trunc(Number(raw.totalChapters) || 1)),
      progress: normProgress(raw.progress),
      readers: readers,
      bookmarks: bookmarks.slice(-40),
      unread: Math.max(0, Math.trunc(Number(raw.unread) || 0)),
      cover: typeof raw.cover === 'string' ? raw.cover : ''
    };
  }
  function normMessage(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let from = raw.from === 'me' ? 'me' : (raw.from === 'sys' ? 'sys' : 'contact');
    const text = String(raw.text == null ? '' : raw.text).trim().slice(0, 400);
    if (!text) return null;
    return {
      id: String(raw.id || uid('rm')),
      from: from,
      contactId: String(raw.contactId || ''),
      text: text,
      at: Number(raw.at) || Date.now(),
      read: from !== 'contact' ? true : !!raw.read
    };
  }
  function normFont(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const id = String(raw.id);
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return null;
    return {
      id: id,
      name: String(raw.name || '自定义字体').slice(0, 30) || '自定义字体',
      size: Math.max(0, Number(raw.size) || 0),
      addedAt: Number(raw.addedAt) || Date.now()
    };
  }
  function normState(raw) {
    const out = defaultState();
    if (!raw || typeof raw !== 'object') return out;
    out.settings = R.normSettings(raw.settings);
    const seenFont = {};
    (Array.isArray(raw.fonts) ? raw.fonts : []).forEach(function (x) {
      const f = normFont(x);
      if (!f || seenFont[f.id]) return;
      seenFont[f.id] = 1;
      out.fonts.push(f);
    });
    if (out.settings.fontId && !seenFont[out.settings.fontId]) out.settings.fontId = '';
    const seen = {};
    (Array.isArray(raw.books) ? raw.books : []).forEach(function (x) {
      const b = normBook(x);
      if (!b || seen[b.id]) return;
      seen[b.id] = 1;
      out.books.push(b);
    });
    if (raw.messages && typeof raw.messages === 'object') {
      Object.keys(raw.messages).forEach(function (bid) {
        if (!seen[bid] || !Array.isArray(raw.messages[bid])) return;
        const list = [];
        raw.messages[bid].slice(-MAX_MSG).forEach(function (m) {
          const nm = normMessage(m);
          if (nm) list.push(nm);
        });
        out.messages[bid] = list;
      });
    }
    if (raw.pending && typeof raw.pending === 'object') {
      Object.keys(raw.pending).forEach(function (bid) {
        if (!seen[bid] || !Array.isArray(raw.pending[bid])) return;
        const arr = [];
        raw.pending[bid].forEach(function (p) {
          if (!p || typeof p !== 'object') return;
          const due = Number(p.due) || 0;
          const cid = String(p.cid || '');
          const text = String(p.text == null ? '' : p.text).slice(0, 300);
          if (!(due > 0) || !cid || !text) return;
          arr.push({
            id: String(p.id || uid('rp')),
            cid: cid,
            due: due,
            text: text,
            chTitle: String(p.chTitle || '').slice(0, 80)
          });
        });
        arr.sort(function (a, b) { return a.due - b.due; });
        if (arr.length) out.pending[bid] = arr.slice(0, 20);
      });
    }
    out.currentId = seen[raw.currentId] ? String(raw.currentId) : '';
    out.lastOpenAt = Number(raw.lastOpenAt) || 0;
    out.readSec = Math.max(0, Math.round(Number(raw.readSec) || 0));
    out.readWeekSec = Math.max(0, Math.round(Number(raw.readWeekSec) || 0));
    out.readWeekKey = String(raw.readWeekKey || '');
    const wk = weekKeyNow();
    if (out.readWeekKey !== wk) { out.readWeekKey = wk; out.readWeekSec = 0; }
    return out;
  }
  function load() {
    if (DB) return DB;
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) { DB = defaultState(); return DB; }
    try { DB = normState(JSON.parse(raw)); } catch (e) { DB = defaultState(); }
    return DB;
  }
  function save() {
    if (!DB) return false;
    let ok = false;
    try {
      if (Y.store && typeof Y.store.saveRaw === 'function') ok = Y.store.saveRaw(KEY, DB) !== false;
      else { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; }
    } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; } catch (e2) { ok = false; }
    }
    return ok;
  }
  function bookById(id) {
    if (!DB || !id) return null;
    for (let i = 0; i < DB.books.length; i++) {
      if (DB.books[i].id === id) return DB.books[i];
    }
    return null;
  }
  function curBook() { return bookById(UI.bookId); }
  function messagesOf(bookId) {
    if (!DB) return [];
    if (!Array.isArray(DB.messages[bookId])) DB.messages[bookId] = [];
    return DB.messages[bookId];
  }

  /* ---------------- 联系人 ---------------- */
  function contactList() {
    try { return (Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactName(id) {
    try { if (Y.contacts && Y.contacts.name) { const n = Y.contacts.name(id, 'chat'); if (n) return n; } } catch (e) {}
    try {
      const C = Y.contacts;
      const c = (C && C.get) ? C.get(id) : null;
      if (c && c.name) return c.name;
    } catch (e) {}
    return '联系人';
  }
  function resolveImg(v) {
    const s = String(v || '');
    if (!s) return '';
    if (s.indexOf('mref:') === 0) {
      try {
        const M = Y.store && Y.store.media;
        if (M && M.src) return M.src(s) || '';
      } catch (e) {}
      return '';
    }
    return s;
  }
  function contactAvatar(id) {
    try {
      const C = Y.contacts;
      if (C && C.avatarSrc) {
        const u = C.avatarSrc(id);
        if (u) return u;
      }
      const c = (C && C.get) ? C.get(id) : null;
      if (c && c.avatar) return resolveImg(c.avatar);
    } catch (e) {}
    return '';
  }
  function myName() {
    try { if (H.identity && typeof H.identity.name === 'function') { const n = H.identity.name('me', 'chat'); if (n) return n; } } catch (e) {}
    try {
      const ID = Y.store && Y.store.identity;
      const v = (ID && typeof ID.get === 'function') ? ID.get('chat') : null;
      if (v && v.me) return String(v.me);
    } catch (e) {}
    return '我';
  }
  function myAvatar() {
    try { if (H.identity && typeof H.identity.avatar === 'function') { const a = H.identity.avatar('me', 'chat'); if (a) return a; } } catch (e) {}
    try {
      const ID = Y.store && Y.store.identity;
      const v = (ID && typeof ID.get === 'function') ? ID.get('chat') : null;
      if (v && v.meAvatar) return resolveImg(v.meAvatar);
    } catch (e) {}
    return '';
  }
  const AVA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.2"/><path d="M5.6 20c.8-3.9 3.3-5.9 6.4-5.9s5.6 2 6.4 5.9"/></svg>';
  function avatarHtml(name, ava, cls) {
    const c = 'rd-ava' + (cls ? ' ' + cls : '') + (ava ? ' has-img' : '');
    if (ava) return '<span class="' + c + '" style="background-image:url(\'' + esc(ava) + '\')" role="img" aria-label="' + esc(name || '头像') + '"></span>';
    return '<span class="' + c + '" aria-hidden="true">' + AVA_SVG + '</span>';
  }
  function readerOf(book, cid) {
    if (!book || !Array.isArray(book.readers)) return null;
    for (let i = 0; i < book.readers.length; i++) {
      if (book.readers[i].contactId === String(cid)) return book.readers[i];
    }
    return null;
  }
  function acceptedReaders(book) {
    return (book && Array.isArray(book.readers) ? book.readers : []).filter(function (r) { return r.state === 'accepted'; });
  }
  function pendingReaders(book) {
    return (book && Array.isArray(book.readers) ? book.readers : []).filter(function (r) { return r.state === 'pending'; });
  }
  function rejectedReaders(book) {
    return (book && Array.isArray(book.readers) ? book.readers : []).filter(function (r) { return r.state === 'rejected'; });
  }

  /* ---------------- 小工具 ---------------- */
  function hhmm(ts) {
    const d = new Date(Number(ts) || Date.now());
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function dayTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function shortTitle(t) {
    const s = String(t || '这本书').trim() || '这本书';
    return s.length > 16 ? s.slice(0, 16) + '…' : s;
  }
  function chapterTitleAt(idx) {
    if (!UI.content) return '';
    if (UI.content.kind === 'pdf') return 'PDF';
    const ch = (UI.content.chapters || [])[idx];
    return ch ? String(ch.title || '') : '';
  }
  const COVER_COLORS = [
    ['#e6dcc8', '#b49a70', '#57452c'],
    ['#d6dee5', '#8a9fb0', '#314354'],
    ['#e3d4ce', '#a97f73', '#57342c'],
    ['#d7e1d4', '#87a083', '#32482f'],
    ['#dfd7e1', '#9e8aa8', '#40334e'],
    ['#e8dbc2', '#bd965b', '#59411d'],
    ['#d4e1e0', '#789c9b', '#294746'],
    ['#e7d7cd', '#b8876f', '#563326']
  ];
  function coverStyle(book) {
    const h = R.hashString(String(book.id || '') + '|' + String(book.title || ''));
    const p = COVER_COLORS[h % COVER_COLORS.length];
    return '--cv-a:' + p[0] + ';--cv-b:' + p[1] + ';--cv-ink:' + p[2];
  }
  function bookPct(book) {
    if (!book) return 0;
    const p = book.progress || {};
    if (book.totalChapters <= 1) return R.clamp(Number(p.chapterPct) || Number(p.pct) || 0, 0, 1);
    return R.progressPct(p.chapter, book.totalChapters, p.chapterPct);
  }
  function readerSummary(book) {
    const acc = acceptedReaders(book);
    const pen = pendingReaders(book);
    if (acc.length) return { cls: 'on', text: '一起读 · ' + acc.map(function (r) { return contactName(r.contactId); }).join('、') };
    if (pen.length) return { cls: 'wait', text: '等待 ' + pen.map(function (r) { return contactName(r.contactId); }).join('、') + ' 回应…' };
    if ((book.readers || []).some(function (r) { return r.state === 'rejected'; })) return { cls: 'off', text: '邀请被婉拒，可再邀一次' };
    return { cls: '', text: '还没邀请人一起看' };
  }

  function coverVariant(book) {
    return R.hashString(String(book && book.id || '') + '|' + String(book && book.title || '')) % 4;
  }
  function coverCls(book) { return 'rd-cv-' + coverVariant(book); }
  function coverSrc(book) {
    const v = String(book && book.cover || '');
    if (!v) return '';
    if (v.indexOf('mref:') === 0) {
      try {
        const M = Y.store && Y.store.media;
        return (M && M.src && M.src(v)) || '';
      } catch (e) { return ''; }
    }
    return /^(?:data:image\/|blob:|https?:\/\/|\/|\.\/|assets\/)/i.test(v) ? v : '';
  }
  function ringSvg(pct) {
    const c = 2 * Math.PI * 17;
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const off = c * (1 - p / 100);
    return '<svg class="rd-ring" viewBox="0 0 42 42" aria-hidden="true"><circle class="rd-ring-bg" cx="21" cy="21" r="17"/><circle class="rd-ring-fg" cx="21" cy="21" r="17" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>';
  }
  function readerAvatars(book, max, cls) {
    return acceptedReaders(book).slice(0, max || 3).map(function (r) {
      return avatarHtml(contactName(r.contactId), contactAvatar(r.contactId), cls || 'xs');
    }).join('');
  }
  function companionStackHtml(book) {
    const acc = acceptedReaders(book);
    const pen = pendingReaders(book);
    const un = Number(book && book.unread) || 0;
    if (!acc.length && !pen.length && !un) return '';
    let h = '<button type="button" class="rd-comp-stack" data-rd="chat" aria-label="一起看">';
    if (acc.length) {
      h += readerAvatars(book, 3, 'sm');
      if (acc.length > 3) h += '<i class="rd-comp-more">+' + (acc.length - 3) + '</i>';
    } else if (pen.length) {
      h += '<i class="rd-comp-wait">…</i><em>等待</em>';
    }
    if (un > 0) h += '<b class="rd-comp-dot">' + (un > 9 ? '9+' : un) + '</b>';
    return h + '</button>';
  }
  function weekKeyNow() {
    const d = new Date();
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay() || 7;
    x.setDate(x.getDate() - day + 1);
    return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate());
  }
  function readTimeText(sec) {
    const m = Math.max(0, Math.round((Number(sec) || 0) / 60));
    if (m < 1) return '不到 1 分钟';
    if (m < 60) return m + ' 分钟';
    return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分钟';
  }
  function flushReadTime() {
    if (UI.view !== 'reader' || !UI.readStartAt) return;
    const now = Date.now();
    let sec = Math.round((now - UI.readStartAt) / 1000);
    UI.readStartAt = now;
    if (sec <= 0 || sec > 4 * 3600) return;
    DB.readSec = Math.max(0, Number(DB.readSec) || 0) + sec;
    DB.readWeekKey = weekKeyNow();
    DB.readWeekSec = Math.max(0, Number(DB.readWeekSec) || 0) + sec;
    save();
  }
  function setPanelReading(on) {
    try {
      const p = document.getElementById('panel');
      if (p) p.classList.toggle('rd-reading', !!on);
    } catch (e) {}
  }

  /* ---------------- 书架 ---------------- */
  function renderShelf() {
    if (!UI.root) return;
    setPanelReading(false);
    const oldShelf = UI.root.querySelector('.rd-shelf');
    const oldScroll = oldShelf ? oldShelf.scrollTop : UI.shelfScroll;
    UI.view = 'shelf';
    UI.bookId = '';
    UI.content = null;
    UI.contentEl = null;
    UI.viewport = null;
    UI.drawer = '';
    UI.draft = '';
    UI.toolsOpen = false;
    UI.chapter = 0;
    UI.page = 0;
    UI.pageCount = 1;
    UI.chapterPct = 0;
    UI.readStartAt = 0;
    disconnectRO();
    revokePdf();
    releaseFontFace();
    scrollChat = false;
    const d = load();
    const allBooks = d.books.slice().sort(function (a, b) {
      return (b.lastReadAt || b.addedAt || 0) - (a.lastReadAt || a.addedAt || 0);
    });
    const isDone = function (b) { const p = bookPct(b); return p >= 0.995 && (b.format !== 'pdf' || b.lastReadAt > 0); };
    const isReading = function (b) { const p = bookPct(b); return p > 0 && p < 0.995; };
    const readingCount = allBooks.filter(isReading).length;
    const doneCount = allBooks.filter(isDone).length;
    let together = 0;
    let unread = 0;
    allBooks.forEach(function (b) {
      together += acceptedReaders(b).length;
      unread += Number(b.unread) || 0;
    });
    const filter = UI.shelfFilter || 'all';
    const books = allBooks.filter(function (b) {
      if (filter === 'reading') return isReading(b);
      if (filter === 'done') return isDone(b);
      if (filter === 'together') return acceptedReaders(b).length > 0;
      return true;
    });
    const current = bookById(d.currentId) || allBooks.filter(function (b) { return b.lastReadAt > 0; })[0] || null;
    const busy = UI.importBusy;
    let html = '<div class="rd-shelf">' +
      '<header class="rd-shelf-top">' +
        '<div class="rd-shelf-headrow">' +
          '<button type="button" class="rd-shelf-back" data-rd="desktop-back" aria-label="返回桌面"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
          '<div class="rd-shelf-title"><span class="rd-kicker">DESKTOP · PAGE 3 · READING</span><h2>阅读</h2></div>' +
        '</div>' +
        '<button type="button" class="rd-import-btn" data-rd="import"' + (busy ? ' disabled' : '') + '>' + (busy ? (UI.importText || '导入中…') : '＋ 导入') + '</button>' +
        '<input id="rd-file" type="file" hidden multiple accept=".txt,.md,.markdown,.html,.htm,.epub,.pdf,text/plain,text/markdown,text/html,application/epub+zip,application/pdf">' +
        '<input id="rd-cover-file" type="file" hidden accept="image/*">' +
      '</header>' +
      '<div class="rd-filter-pills" role="group" aria-label="书架筛选">' +
        [['all', '全部', allBooks.length], ['reading', '在读', readingCount], ['done', '读完', doneCount], ['together', '一起读', together]].map(function (it) {
          return '<button type="button" class="rd-filter-pill' + (filter === it[0] ? ' on' : '') + '" data-rd="shelf-filter" data-v="' + it[0] + '" aria-pressed="' + (filter === it[0] ? 'true' : 'false') + '">' + it[1] + '<b>' + it[2] + '</b></button>';
        }).join('') +
      '</div>';
    if (current) {
      const pct = Math.max(0, Math.min(100, Math.round(bookPct(current) * 100)));
      const ch = (current.progress && current.progress.chapter) || 0;
      const totalCh = Math.max(1, Number(current.totalChapters) || 1);
      const chName = current.format === 'pdf' ? 'PDF 文档' : ('第 ' + Math.min(totalCh, ch + 1) + ' / ' + totalCh + ' 章');
      const un = Number(current.unread) || 0;
      const rs = readerSummary(current);
      const avatars = readerAvatars(current, 3, 'xs');
      const curCv = coverSrc(current);
      html += '<button type="button" class="rd-now" data-rd="open" data-id="' + esc(current.id) + '">' +
        '<span class="rd-now-cover rd-cover ' + coverCls(current) + (curCv ? ' has-cover' : '') + '" style="' + coverStyle(current) + '">' +
          (curCv ? '<span class="rd-cover-img" style="background-image:url(\'' + esc(curCv) + '\')"></span>' : '') +
          '<span class="rd-cover-fmt">' + esc(R.formatLabel(current.format)) + '</span>' +
          '<b>' + esc(shortTitle(current.title)) + '</b>' +
        '</span>' +
        '<span class="rd-now-main">' +
          '<i class="rd-now-kicker">正在读</i>' +
          '<b>' + esc(current.title) + '</b>' +
          '<em>' + esc(chName) + (current.lastReadAt ? ' · ' + esc(dayTime(current.lastReadAt)) : '') + '</em>' +
          '<span class="rd-now-foot">' +
            (avatars ? '<span class="rd-ava-row">' + avatars + '</span>' : '') +
            '<small class="rd-reader-state ' + rs.cls + '">' + esc(rs.text) + '</small>' +
          '</span>' +
        '</span>' +
        '<span class="rd-now-side">' +
          '<span class="rd-now-ring">' + ringSvg(pct) + '<i>' + pct + '%</i></span>' +
          '<em>继续 ›</em>' +
        '</span>' +
        (un > 0 ? '<b class="rd-unread-dot rd-now-unread">' + (un > 9 ? '9+' : un) + '</b>' : '') +
      '</button>';
    }
    if (!allBooks.length) {
      html += '<section class="rd-empty rd-drop">' +
        '<span class="rd-empty-art" aria-hidden="true"><i>书</i><i>页</i></span>' +
        '<b>把第一本书放进来</b>' +
        '<p>支持 TXT / Markdown / HTML / EPUB / PDF，文件只存在这台设备。</p>' +
        '<button type="button" class="rd-empty-btn" data-rd="import">＋ 选择本地文件</button>' +
      '</section>';
    } else {
      const headLabel = filter === 'reading' ? '在读' : filter === 'done' ? '已读完' : filter === 'together' ? '一起读' : '我的书架';
      html += '<div class="rd-shelf-head"><b>' + headLabel + '</b><em>' + books.length + ' 本</em></div>';
      if (!books.length) {
        html += '<p class="rd-toc-empty rd-filter-empty">这个筛选下暂时没有书。</p>';
      } else {
        html += '<div class="rd-books">' + books.map(function (b) {
          const pct = Math.round(bookPct(b) * 100);
          const rs = readerSummary(b);
          const un = Number(b.unread) || 0;
          const done = isDone(b);
          const reading = isReading(b);
          const avatars = readerAvatars(b, 2, 'xs');
          const cvUrl = coverSrc(b);
          return '<article class="rd-book" data-id="' + esc(b.id) + '">' +
            '<div class="rd-cover-wrap">' +
              '<button type="button" class="rd-cover ' + coverCls(b) + (cvUrl ? ' has-cover' : '') + '" data-rd="open" data-id="' + esc(b.id) + '" style="' + coverStyle(b) + '" aria-label="阅读《' + esc(b.title) + '》">' +
                (cvUrl ? '<span class="rd-cover-img" style="background-image:url(\'' + esc(cvUrl) + '\')"></span>' : '') +
                '<span class="rd-cover-fmt">' + esc(R.formatLabel(b.format)) + '</span>' +
                '<span class="rd-cover-in">' + esc(shortTitle(b.title).slice(0, 2) || '读') + '</span>' +
                '<b>' + esc(b.title) + '</b>' +
                '<em>' + (b.author ? esc(b.author) : esc(R.formatSize(b.size))) + '</em>' +
                '<span class="rd-cover-bar"><i style="width:' + (pct > 0 ? Math.max(4, Math.min(100, pct)) : 0) + '%"></i></span>' +
                (un > 0 ? '<span class="rd-cover-unread">' + (un > 9 ? '9+' : un) + '</span>' : '') +
                (done ? '<span class="rd-cover-done">读完</span>' : '') +
                (reading ? '<span class="rd-cover-now">在读</span>' : '') +
              '</button>' +
              '<button type="button" class="rd-cover-more" data-rd="book-menu" data-id="' + esc(b.id) + '" aria-label="《' + esc(b.title) + '》更多操作">⋯</button>' +
            '</div>' +
            '<div class="rd-book-info">' +
              '<b title="' + esc(b.title) + '">' + esc(b.title) + '</b>' +
              '<em>' + (pct > 0 ? ('已读 ' + pct + '% · ') : '') + esc(R.formatLabel(b.format)) + '</em>' +
              '<div class="rd-book-meta">' +
                (avatars ? '<span class="rd-ava-row">' + avatars + '</span>' : '') +
                '<small class="rd-reader-state ' + rs.cls + '">' + esc(rs.text) + '</small>' +
              '</div>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>';
      }
    }
    html += '<footer class="rd-shelf-foot">' +
      '<span>本周阅读 <b>' + esc(readTimeText(d.readWeekSec)) + '</b></span>' +
      '<span>累计 <b>' + esc(readTimeText(d.readSec)) + '</b></span>' +
      '<small>进度与书里消息只存在本机；删除书会同时移走导入的文件和书里消息。</small>' +
    '</footer>';
    html += '</div>';
    UI.root.innerHTML = html;
    UI.shelfScroll = oldScroll;
    const shelf = UI.root.querySelector('.rd-shelf');
    if (shelf) shelf.scrollTop = oldScroll;
    updateRootDragClass();
  }

  /* ---------------- 阅读器 ---------------- */
  function readerStyleVars(s) {
    return '--rd-fs:' + s.fontSize + 'px;--rd-lh:' + s.lineHeight + ';--rd-pad-x:' + (s.width === 'wide' ? 'clamp(12px,3vw,22px)' : 'clamp(20px,7vw,46px)');
  }
  function renderReader() {
    if (!UI.root) return;
    const book = curBook();
    if (!book) { renderShelf(); return; }
    setPanelReading(true);
    const s = DB.settings;
    const rec = UI.content;
    const isPdf = rec && rec.kind === 'pdf';
    const total = rec && rec.kind !== 'pdf' && rec.chapters ? rec.chapters.length : book.totalChapters;
    const chName = rec ? (isPdf ? 'PDF 文档' : chapterTitleAt(UI.chapter)) : '正在打开…';
    const topSub = rec
      ? (isPdf ? ('PDF · ' + R.formatSize(book.size)) : ('第 ' + (UI.chapter + 1) + ' / ' + total + ' 章' + (chName && chName !== '正文' ? ' · ' + chName : '')))
      : '正在打开…';
    const un = Number(book.unread) || 0;
    const bmOn = isBookmarked(book);
    const toolsOpen = isPdf || UI.toolsOpen;
    let stage = '';
    let foot = '';
    if (!rec) {
      stage = '<div class="rd-skeleton"><i></i><i></i><i></i><i></i><i></i><em>正在打开《' + esc(book.title) + '》…</em></div>';
      foot = '<footer class="rd-foot"><button class="rd-turn" type="button" disabled>‹</button>' +
        '<div class="rd-progress"><span class="rd-pct">—</span><em class="rd-pageinfo">加载中</em></div>' +
        '<button class="rd-turn" type="button" disabled>›</button></footer>';
    } else if (isPdf) {
      stage = '<div class="rd-pdf-wrap"><iframe id="rd-pdf-frame" title="' + esc(book.title) + '"></iframe>' +
        '<div class="rd-pdf-bar"><span>PDF 使用浏览器内置阅读器打开</span>' +
        '<a id="rd-pdf-open" hidden target="_blank" rel="noopener">新标签打开</a></div></div>';
      foot = '<footer class="rd-foot rd-foot-pdf"><button class="rd-turn" type="button" disabled>‹</button>' +
        '<div class="rd-progress"><span class="rd-pct">PDF</span><em class="rd-pageinfo">' + esc(R.formatSize(book.size)) + '</em></div>' +
        '<button class="rd-turn" type="button" disabled>›</button></footer>';
    } else {
      stage = '<div class="rd-viewport" id="rd-viewport"><div class="rd-content" id="rd-content"></div>' +
        '<div class="rd-page-edge left" aria-hidden="true"></div><div class="rd-page-edge right" aria-hidden="true"></div></div>';
      foot = '<footer class="rd-foot">' +
        '<button class="rd-turn" type="button" data-rd="prev" id="rd-prev" aria-label="上一页">‹</button>' +
        '<div class="rd-progress"><span class="rd-pct" id="rd-pct">0%</span>' +
          '<input id="rd-progress" class="rd-progress-range" type="range" min="0" max="1000" step="1" value="0" aria-label="阅读进度">' +
          '<em class="rd-pageinfo" id="rd-pageinfo">第 1 / 1 页</em></div>' +
        '<button class="rd-turn" type="button" data-rd="next" id="rd-next" aria-label="下一页">›</button>' +
      '</footer>';
    }
    const entering = !UI.readerEntered;
    UI.readerEntered = true;
    const html = '<div class="rd-reader' + (entering ? ' rd-enter' : '') + (s.width === 'wide' ? ' rd-wide' : '') + (toolsOpen ? ' rd-tools-open' : '') + '" data-theme="' + s.theme + '" style="' + readerStyleVars(s) + '">' +
      '<header class="rd-top">' +
        '<button type="button" class="rd-top-ico" data-rd="back" aria-label="返回书架"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
        '<div class="rd-top-main"><b>' + esc(book.title) + '</b><em id="rd-top-ch">' + esc(topSub) + '</em></div>' +
        '<span class="rd-comp-wrap" id="rd-comp-stack">' + companionStackHtml(book) + '</span>' +
        '<button type="button" class="rd-top-ico rd-more-btn" data-rd="tools-toggle" aria-label="显示阅读工具">···</button>' +
      '</header>' +
      '<div class="rd-tools" id="rd-tools">' +
        '<button type="button" class="rd-tool-btn rd-bm-btn' + (bmOn ? ' on' : '') + '" id="rd-bm-btn" data-rd="bookmark" aria-label="书签" aria-pressed="' + (bmOn ? 'true' : 'false') + '">' + (bmOn ? '★' : '☆') + '</button>' +
        '<button type="button" class="rd-tool-btn" data-rd="toc">目录</button>' +
        '<button type="button" class="rd-tool-btn" data-rd="settings">Aa</button>' +
        '<button type="button" class="rd-tool-btn rd-chat-btn" data-rd="chat" aria-label="一起看">一起看<i id="rd-chat-dot"' + (un > 0 ? '' : ' hidden') + '>' + (un > 9 ? '9+' : (un || '')) + '</i></button>' +
      '</div>' +
      '<div class="rd-stage">' + stage + '</div>' +
      foot +
      '<span class="rd-saved" id="rd-saved" aria-live="polite">已保存</span>' +
      '<button type="button" class="rd-edge-note" id="rd-edge-note" data-rd="chat" hidden><span>纸条</span><b></b></button>' +
      '<div class="rd-mask" data-rd="drawer-close" hidden></div>' +
      '<aside class="rd-drawer" aria-hidden="true"></aside>' +
    '</div>';
    UI.root.innerHTML = html;
    UI.toolsOpen = toolsOpen;
    const drawer = UI.root.querySelector('.rd-drawer');
    if (UI.drawer) {
      if (drawer) drawer.classList.add('is-open');
      const mask = UI.root.querySelector('.rd-mask');
      if (mask) mask.hidden = false;
      renderDrawer();
    }
    if (rec && !isPdf) {
      UI.viewport = UI.root.querySelector('#rd-viewport');
      UI.contentEl = UI.root.querySelector('#rd-content');
      bindViewport();
      bindResize();
      openChapter(UI.chapter, { ratio: UI.chapterPct, initial: true });
    } else if (rec && isPdf) {
      setupPdf(rec);
      updateReaderChrome();
    }
    updateReaderChrome();
    refreshFont();
  }
  function clearToolsTimer() {
    if (UI.toolsTimer) { clearTimeout(UI.toolsTimer); UI.toolsTimer = 0; }
  }
  function setToolsOpen(open, noAuto) {
    clearToolsTimer();
    UI.toolsOpen = !!open;
    if (!UI.root) return;
    const r = UI.root.querySelector('.rd-reader');
    if (r) r.classList.toggle('rd-tools-open', UI.toolsOpen);
    const btn = UI.root.querySelector('.rd-more-btn');
    if (btn) btn.setAttribute('aria-label', UI.toolsOpen ? '收起阅读工具' : '显示阅读工具');
    if (UI.toolsOpen && !noAuto) {
      UI.toolsTimer = setTimeout(function () {
        UI.toolsTimer = 0;
        if (UI.toolsOpen && !UI.drawer && UI.view === 'reader') setToolsOpen(false);
      }, 3500);
    }
  }
  function toggleTools() { setToolsOpen(!UI.toolsOpen); }
  function releaseFontFace() {
    if (UI.fontFace) {
      try { document.fonts.delete(UI.fontFace); } catch (e) {}
    }
    UI.fontFace = null;
    UI.fontFaceId = '';
  }
  function loadReaderFont(id) {
    return idbFontGet(id).then(function (buf) {
      if (!buf) return false;
      let face = null;
      try { face = new FontFace('YanioRead_' + id, buf); } catch (e) { return false; }
      return face.load().then(function (loaded) {
        const old = UI.fontFace;
        if (old) { try { document.fonts.delete(old); } catch (e) {} }
        document.fonts.add(loaded);
        UI.fontFace = loaded;
        UI.fontFaceId = id;
        return true;
      }, function () { return false; });
    }).catch(function () { return false; });
  }
  function readerRatio() {
    if (UI.contentEl && UI.pageCount > 1) return R.chapterPctFromPage(UI.page, UI.pageCount);
    return UI.chapterPct;
  }
  function refreshFont(ratio) {
    if (!DB) return Promise.resolve(false);
    const want = DB.settings.fontId || '';
    const r = ratio != null ? ratio : readerRatio();
    if (!want) {
      releaseFontFace();
      applyReaderStyle();
      if (UI.contentEl && UI.view === 'reader') repaginate(false, r);
      return Promise.resolve(true);
    }
    if (UI.fontFaceId === want && UI.fontFace) {
      applyReaderStyle();
      if (UI.contentEl && UI.view === 'reader') repaginate(false, r);
      return Promise.resolve(true);
    }
    return loadReaderFont(want).then(function (ok) {
      if (!ok) {
        releaseFontFace();
        if (DB.settings.fontId === want) { DB.settings.fontId = ''; save(); }
      }
      if (!alive() || UI.view !== 'reader') return ok;
      applyReaderStyle();
      if (UI.contentEl) repaginate(false, r);
      if (UI.drawer === 'settings') renderDrawer();
      if (!ok) toast('字体读取失败，已切回系统默认字体');
      return ok;
    });
  }
  function applyReaderStyle() {
    if (!UI.root) return;
    const el = UI.root.querySelector('.rd-reader');
    if (!el) return;
    const s = DB.settings;
    el.dataset.theme = s.theme;
    el.classList.toggle('rd-wide', s.width === 'wide');
    el.style.setProperty('--rd-fs', s.fontSize + 'px');
    el.style.setProperty('--rd-lh', String(s.lineHeight));
    el.style.setProperty('--rd-pad-x', s.width === 'wide' ? 'clamp(12px,3vw,22px)' : 'clamp(20px,7vw,46px)');
    const stack = (s.fontId && UI.fontFaceId === s.fontId && UI.fontFace)
      ? '"YanioRead_' + s.fontId + '",' + DEFAULT_FONT_STACK
      : DEFAULT_FONT_STACK;
    el.style.setProperty('--rd-font', stack);
  }
  function setupPdf(rec) {
    revokePdf();
    const frame = UI.root && UI.root.querySelector('#rd-pdf-frame');
    if (!frame) return;
    try {
      const blob = new Blob([rec.buffer], { type: 'application/pdf' });
      UI.pdfUrl = URL.createObjectURL(blob);
    } catch (e) { UI.pdfUrl = ''; }
    const link = UI.root && UI.root.querySelector('#rd-pdf-open');
    if (link) {
      if (UI.pdfUrl) { link.href = UI.pdfUrl; link.hidden = false; }
      else link.hidden = true;
    }
    if (UI.pdfUrl) frame.src = UI.pdfUrl;
    else frame.outerHTML = '<div class="rd-loading"><b>PDF 预览不可用</b><em>当前浏览器不支持内嵌 PDF 阅读</em></div>';
  }
  function revokePdf() {
    if (UI.pdfUrl) {
      try { URL.revokeObjectURL(UI.pdfUrl); } catch (e) {}
      UI.pdfUrl = '';
    }
  }
  function disconnectRO() {
    if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
  }
  function bindResize() {
    disconnectRO();
    if (!UI.viewport || !window.ResizeObserver) return;
    ro = new ResizeObserver(function () {
      if (resizeTimer) return;
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        if (!UI.contentEl || UI.pdfUrl) return;
        const ratio = UI.pageCount > 1 ? R.chapterPctFromPage(UI.page, UI.pageCount) : UI.chapterPct;
        repaginate(false, ratio);
      }, 120);
    });
    try { ro.observe(UI.viewport); } catch (e) {}
  }
  function flashEdge(dir) {
    if (!UI.root) return;
    const r = UI.root.querySelector('.rd-reader');
    if (!r) return;
    r.classList.remove('rd-flash-left', 'rd-flash-right');
    void r.offsetWidth;
    r.classList.add(dir < 0 ? 'rd-flash-left' : 'rd-flash-right');
    setTimeout(function () { try { r.classList.remove('rd-flash-left', 'rd-flash-right'); } catch (e) {} }, 220);
  }
  function bindViewport() {
    if (!UI.viewport || !UI.viewport.addEventListener) return;
    let sx = 0, sy = 0, tracking = false, lastTouch = 0, moved = false;
    const tapAt = function (x, y) {
      if (!UI.viewport) return;
      const rect = UI.viewport.getBoundingClientRect();
      const rx = (x - rect.left) / Math.max(1, rect.width);
      if (rx < 0.3) { flashEdge(-1); turn(-1); }
      else if (rx > 0.7) { flashEdge(1); turn(1); }
      else setToolsOpen(!UI.toolsOpen);
    };
    UI.viewport.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) { tracking = false; return; }
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; tracking = true; moved = false;
    }, { passive: true });
    UI.viewport.addEventListener('touchmove', function (e) {
      if (!tracking || !e.touches || !e.touches[0]) return;
      if (Math.abs(e.touches[0].clientX - sx) > 12 || Math.abs(e.touches[0].clientY - sy) > 12) moved = true;
    }, { passive: true });
    UI.viewport.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      lastTouch = Date.now();
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) { turn(dx < 0 ? 1 : -1); return; }
      if (dy > 86 && Math.abs(dy) > Math.abs(dx) * 1.35) { goShelf(); return; }
      if (!moved && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        if (e.target && e.target.closest && e.target.closest('a')) return;
        tapAt(t.clientX, t.clientY);
      }
    }, { passive: true });
    UI.viewport.addEventListener('click', function (e) {
      if (Date.now() - lastTouch < 600) return;
      if (e.target && e.target.closest && e.target.closest('a')) return;
      try { if (window.getSelection && String(window.getSelection()).trim()) return; } catch (err) {}
      tapAt(e.clientX, e.clientY);
    });
  }
  function seekGlobalPct(p) {
    if (!UI.content || UI.content.kind === 'pdf' || !UI.contentEl) return;
    const total = (UI.content.chapters || []).length;
    if (!total) return;
    const g = R.clamp(Number(p) || 0, 0, 1);
    let ch = Math.floor(g * total);
    let ratio = g * total - ch;
    if (ch >= total) { ch = total - 1; ratio = 1; }
    if (ch === UI.chapter) {
      UI.page = R.pageFromChapterPct(ratio, UI.pageCount);
      UI.chapterPct = R.chapterPctFromPage(UI.page, UI.pageCount);
      applyPage(true);
      updateReaderChrome();
      scheduleSaveProgress();
    } else {
      openChapter(ch, { ratio: ratio });
      updateReaderChrome();
    }
  }
  function openChapter(idx, opts) {
    opts = opts || {};
    if (!UI.contentEl || !UI.content || UI.content.kind === 'pdf') return;
    const chapters = UI.content.chapters || [];
    if (!chapters.length) return;
    idx = R.clamp(Math.trunc(Number(idx) || 0), 0, chapters.length - 1);
    UI.chapter = idx;
    UI.chapterPct = opts.ratio != null ? R.clamp(Number(opts.ratio) || 0, 0, 1) : 0;
    UI.page = 0;
    UI.pageCount = 1;
    const ch = chapters[idx] || { title: '正文', html: '<p></p>' };
    const html = ch.html || '<p></p>';
    let showHead = ch.title && ch.title !== '正文';
    if (showHead && UI.content.format === 'epub' && /<h[12][\s>]/i.test(html)) showHead = false;
    const headHtml = showHead
      ? '<header class="rd-ch-head"><span class="rd-ch-kicker">CHAPTER ' + pad2(idx + 1) + '</span>' +
        '<h2 class="rd-ch-title">' + esc(ch.title) + '</h2><i class="rd-ch-orn" aria-hidden="true">· · ·</i></header>'
      : '';
    UI.contentEl.innerHTML = headHtml + html;
    const imgs = UI.contentEl.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      img.draggable = false;
      img.loading = 'eager';
      try { img.decoding = 'async'; } catch (e) {}
      if (!img._rdBound) {
        img._rdBound = 1;
        img.addEventListener('load', onImageLoad);
        img.addEventListener('error', onImageLoad);
      }
    }
    const token = UI.token;
    requestAnimationFrame(function () {
      if (token !== UI.token || !UI.contentEl) return;
      repaginate(false, UI.chapterPct);
    });
  }
  function onImageLoad() {
    if (!UI.contentEl || UI.content.kind === 'pdf') return;
    const ratio = UI.pageCount > 1 ? R.chapterPctFromPage(UI.page, UI.pageCount) : UI.chapterPct;
    repaginate(false, ratio);
  }
  function repaginate(preserveRatio, ratioOverride) {
    if (!UI.contentEl || !UI.viewport) return;
    const vp = UI.viewport, content = UI.contentEl;
    const cs = window.getComputedStyle(vp);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const w = Math.floor(vp.clientWidth - padL - padR);
    const h = Math.floor(vp.clientHeight - padT - padB);
    if (w < 80 || h < 80) return;
    /* 列间距必须大于左右页边距，否则下一列文字会从右侧页边漏出 */
    const gap = Math.max(52, Math.round(w * 0.12));
    const ratio = ratioOverride != null
      ? R.clamp(Number(ratioOverride) || 0, 0, 1)
      : (UI.pageCount > 1 ? R.chapterPctFromPage(UI.page, UI.pageCount) : UI.chapterPct);
    content.style.transition = 'none';
    content.style.width = w + 'px';
    content.style.height = h + 'px';
    content.style.columnWidth = w + 'px';
    content.style.columnGap = gap + 'px';
    content.style.transform = 'translate3d(0,0,0)';
    void content.offsetWidth;
    const sw = Math.max(w, content.scrollWidth || w);
    const pages = Math.max(1, Math.round((sw + gap) / (w + gap)));
    UI.pageW = w;
    UI.pageGap = gap;
    UI.pageCount = pages;
    UI.page = R.pageFromChapterPct(ratio, pages);
    UI.chapterPct = R.chapterPctFromPage(UI.page, pages);
    applyPage(false);
    updateReaderChrome();
    scheduleSaveProgress();
  }
  function applyPage(animate) {
    const content = UI.contentEl;
    if (!content) return;
    const offset = -UI.page * (UI.pageW + UI.pageGap);
    if (!animate) {
      content.style.transition = 'none';
      content.style.transform = 'translate3d(' + offset + 'px,0,0)';
      const el = content;
      requestAnimationFrame(function () { if (el && UI.contentEl === el) el.style.transition = ''; });
    } else {
      content.style.transition = '';
      content.style.transform = 'translate3d(' + offset + 'px,0,0)';
    }
  }
  function turn(dir) {
    if (!UI.content || UI.content.kind === 'pdf' || !UI.contentEl) return;
    const chapters = UI.content.chapters || [];
    if (dir > 0) {
      if (UI.page < UI.pageCount - 1) {
        UI.page++;
        UI.chapterPct = R.chapterPctFromPage(UI.page, UI.pageCount);
        applyPage(true);
        updateReaderChrome();
        scheduleSaveProgress();
      } else if (UI.chapter < chapters.length - 1) {
        openChapter(UI.chapter + 1, { ratio: 0 });
        updateReaderChrome();
      } else {
        toast('已经读到最后一页了');
      }
    } else {
      if (UI.page > 0) {
        UI.page--;
        UI.chapterPct = R.chapterPctFromPage(UI.page, UI.pageCount);
        applyPage(true);
        updateReaderChrome();
        scheduleSaveProgress();
      } else if (UI.chapter > 0) {
        openChapter(UI.chapter - 1, { ratio: 1 });
        updateReaderChrome();
      } else {
        toast('已经是第一页了');
      }
    }
  }
  function scheduleSaveProgress() {
    if (saveTimer) clearTimeout(saveTimer);
    const token = UI.token;
    saveTimer = setTimeout(function () {
      saveTimer = 0;
      if (token !== UI.token) return;
      saveProgressNow();
    }, 320);
  }
  function showSaved() {
    if (!UI.root || UI.view !== 'reader') return;
    const el = UI.root.querySelector('#rd-saved');
    if (!el) return;
    el.classList.add('show');
    if (UI.savedTimer) clearTimeout(UI.savedTimer);
    UI.savedTimer = setTimeout(function () {
      UI.savedTimer = 0;
      try { if (el) el.classList.remove('show'); } catch (e) {}
    }, 1100);
  }
  function saveProgressNow() {
    const book = curBook();
    if (!book || UI.view !== 'reader') return;
    if (UI.content && UI.content.kind === 'pdf') {
      book.lastReadAt = Date.now();
      DB.currentId = book.id;
      DB.lastOpenAt = Date.now();
      save();
      showSaved();
      return;
    }
    if (!UI.content) return;
    const total = (UI.content.chapters || []).length || book.totalChapters || 1;
    book.totalChapters = total;
    book.progress = {
      chapter: UI.chapter,
      page: UI.page,
      chapterPct: UI.chapterPct,
      pct: R.progressPct(UI.chapter, total, UI.chapterPct),
      at: Date.now()
    };
    book.lastReadAt = Date.now();
    if (book.unread) book.unread = 0;
    DB.currentId = book.id;
    DB.lastOpenAt = book.lastReadAt;
    save();
    showSaved();
  }
  function updateReaderChrome() {
    if (!UI.root || UI.view !== 'reader') return;
    const book = curBook();
    if (!book) return;
    const rec = UI.content;
    const isPdf = rec && rec.kind === 'pdf';
    const topCh = UI.root.querySelector('#rd-top-ch');
    if (topCh) {
      if (!rec) topCh.textContent = '正在打开…';
      else if (isPdf) topCh.textContent = 'PDF · ' + R.formatSize(book.size);
      else {
        const chapters = rec.chapters || [];
        const chName = chapterTitleAt(UI.chapter);
        topCh.textContent = '第 ' + (UI.chapter + 1) + ' / ' + chapters.length + ' 章' + (chName && chName !== '正文' ? ' · ' + chName : '');
      }
    }
    const bmBtn = UI.root.querySelector('#rd-bm-btn');
    if (bmBtn) {
      const on = isBookmarked(book);
      bmBtn.classList.toggle('on', on);
      bmBtn.textContent = on ? '★' : '☆';
      bmBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const dot = UI.root.querySelector('#rd-chat-dot');
    if (dot) {
      const n = Number(book.unread) || 0;
      dot.hidden = !(n > 0);
      dot.textContent = n > 9 ? '9+' : String(n || '');
    }
    const stack = UI.root.querySelector('#rd-comp-stack');
    if (stack) stack.innerHTML = companionStackHtml(book);
    const edge = UI.root.querySelector('#rd-edge-note');
    if (edge) {
      const n = Number(book.unread) || 0;
      edge.hidden = !(n > 0);
      const b = edge.querySelector('b');
      if (b) b.textContent = n > 9 ? '9+' : String(n || '');
    }
    const prevBtn = UI.root.querySelector('#rd-prev');
    const nextBtn = UI.root.querySelector('#rd-next');
    if (prevBtn && rec && !isPdf) prevBtn.disabled = (UI.chapter <= 0 && UI.page <= 0);
    if (nextBtn && rec && !isPdf) {
      const lastCh = ((rec.chapters || []).length || 1) - 1;
      nextBtn.disabled = (UI.chapter >= lastCh && UI.page >= UI.pageCount - 1);
    }
    if (rec && !isPdf) {
      const total = (rec.chapters || []).length || 1;
      const pct = Math.round(R.progressPct(UI.chapter, total, UI.chapterPct) * 100);
      const pctEl = UI.root.querySelector('#rd-pct');
      const barEl = UI.root.querySelector('#rd-progress');
      const pageEl = UI.root.querySelector('#rd-pageinfo');
      if (pctEl) pctEl.textContent = pct + '%';
      if (barEl) {
        barEl.value = String(Math.max(0, Math.min(1000, Math.round(pct * 10))));
        barEl.style.setProperty('--rd-p', pct + '%');
      }
      if (pageEl) pageEl.textContent = '第 ' + (UI.page + 1) + ' / ' + UI.pageCount + ' 页';
    }
  }

  /* ---------------- 书签 ---------------- */
  function sameSpot(bm, chapter, ratio) {
    return !!bm && bm.chapter === chapter && Math.abs((Number(bm.chapterPct) || 0) - ratio) < 0.025;
  }
  function currentBookmark(book) {
    if (!book || !Array.isArray(book.bookmarks)) return null;
    for (let i = 0; i < book.bookmarks.length; i++) {
      if (sameSpot(book.bookmarks[i], UI.chapter, UI.chapterPct)) return book.bookmarks[i];
    }
    return null;
  }
  function isBookmarked(book) { return !!currentBookmark(book); }
  function toggleBookmark() {
    const book = curBook();
    if (!book) return;
    if (UI.content && UI.content.kind === 'pdf') { toast('PDF 阅读暂不支持书签'); return; }
    if (!UI.content) return;
    const hit = currentBookmark(book);
    if (hit) {
      book.bookmarks = book.bookmarks.filter(function (x) { return x.id !== hit.id; });
      save();
      toast('已取消书签');
    } else {
      const title = chapterTitleAt(UI.chapter) || ('第 ' + (UI.chapter + 1) + ' 章');
      book.bookmarks.push({
        id: uid('bm'),
        chapter: UI.chapter,
        chapterPct: UI.chapterPct,
        label: title,
        note: '',
        at: Date.now()
      });
      book.bookmarks = book.bookmarks.slice(-40);
      save();
      toast('已加书签');
      const bt = UI.root && UI.root.querySelector('#rd-bm-btn');
      if (bt) {
        bt.classList.remove('rd-pop');
        void bt.offsetWidth;
        bt.classList.add('rd-pop');
        setTimeout(function () { try { bt.classList.remove('rd-pop'); } catch (e) {} }, 500);
      }
    }
    updateReaderChrome();
    if (UI.drawer === 'toc') renderDrawer();
  }
  function jumpBookmark(id) {
    const book = curBook();
    if (!book) return;
    let bm = null;
    (book.bookmarks || []).forEach(function (x) { if (x.id === id) bm = x; });
    if (!bm) return;
    if (UI.drawer) closeDrawer();
    if (bm.chapter === UI.chapter && UI.contentEl) {
      UI.page = R.pageFromChapterPct(bm.chapterPct, UI.pageCount);
      UI.chapterPct = R.chapterPctFromPage(UI.page, UI.pageCount);
      applyPage(true);
      updateReaderChrome();
      scheduleSaveProgress();
    } else {
      openChapter(bm.chapter, { ratio: bm.chapterPct });
    }
  }
  function addNoteHere() {
    const book = curBook();
    if (!book) return;
    if (UI.content && UI.content.kind === 'pdf') { toast('PDF 阅读暂不支持笔记'); return; }
    if (!UI.content) return;
    const hit = currentBookmark(book);
    const ask = H.ask ? H.ask('写一句笔记', { placeholder: '这一页想到的话（可留空）', maxLen: 160, value: hit ? (hit.note || '') : '', okLabel: '保存' }) : null;
    const done = function (note) {
      if (note == null) return;
      const val = String(note).trim().slice(0, 300);
      if (hit) {
        hit.note = val;
        hit.at = Date.now();
      } else {
        const title = chapterTitleAt(UI.chapter) || ('第 ' + (UI.chapter + 1) + ' 章');
        book.bookmarks.push({
          id: uid('bm'), chapter: UI.chapter, chapterPct: UI.chapterPct,
          label: title, note: val, at: Date.now()
        });
        book.bookmarks = book.bookmarks.slice(-40);
      }
      save();
      if (UI.drawer === 'toc') renderDrawer();
      updateReaderChrome();
      toast(val ? '笔记已保存' : '已加书签');
    };
    if (ask && typeof ask.then === 'function') ask.then(done);
    else done('');
  }
  function exportNotes() {
    const book = curBook();
    if (!book) return;
    const bms = (book.bookmarks || []).slice().reverse();
    if (!bms.length) { toast('还没有书签或笔记可导出'); return; }
    const lines = ['《' + book.title + '》阅读笔记', '导出时间：' + new Date().toLocaleString(), ''];
    bms.forEach(function (bm, i) {
      lines.push((i + 1) + '. ' + (bm.label || ('第 ' + (bm.chapter + 1) + ' 章')) + ' · ' + dayTime(bm.at));
      if (bm.note) lines.push('   ' + bm.note);
    });
    try {
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = book.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) + '-笔记.txt';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} if (a.parentNode) a.parentNode.removeChild(a); }, 1000);
      toast('笔记已导出');
    } catch (e) { toast('导出失败'); }
  }
  function updateTocDyn() {
    if (!UI.root) return;
    const box = UI.root.querySelector('#rd-toc-dyn');
    if (box) box.innerHTML = tocDynHtml();
    const inp = UI.root.querySelector('#rd-toc-q');
    const qx = UI.root.querySelector('.rd-toc-qx');
    if (qx) qx.hidden = !String(UI.tocQuery || '').trim();
    if (inp && inp.value !== String(UI.tocQuery || '')) inp.value = String(UI.tocQuery || '');
    UI.root.querySelectorAll('.rd-toc-tab').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-v') === UI.tocTab);
    });
  }

  /* ---------------- 抽屉：目录 / 设置 / 一起看 ---------------- */
  let scrollChat = false;
  function captureDraft() {
    if (!UI.root || UI.drawer !== 'chat') return;
    const input = UI.root.querySelector('#rd-chat-in');
    if (input) UI.draft = input.value;
  }
  function openDrawer(name) {
    if (name !== 'toc' && name !== 'settings' && name !== 'chat') return;
    if (name === 'chat') {
      const b = curBook();
      if (b && b.unread) {
        b.unread = 0;
        save();
        updateReaderChrome();
      }
      scrollChat = true;
    }
    UI.drawer = name;
    renderDrawer();
  }
  function closeDrawer() {
    captureDraft();
    UI.drawer = '';
    renderDrawer();
  }
  function toggleDrawer(name) {
    if (UI.drawer === name) closeDrawer();
    else openDrawer(name);
  }
  function renderDrawer() {
    if (!UI.root) return;
    const mask = UI.root.querySelector('.rd-mask');
    const drawer = UI.root.querySelector('.rd-drawer');
    if (!drawer) return;
    drawer.dataset.kind = UI.drawer || '';
    if (!UI.drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      if (mask) mask.hidden = true;
      return;
    }
    if (mask) mask.hidden = false;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    let html = '';
    if (UI.drawer === 'toc') html = tocHtml();
    else if (UI.drawer === 'settings') html = settingsHtml();
    else html = chatHtml();
    const oldMsgs = UI.drawer === 'chat' ? drawer.querySelector('.rd-msgs') : null;
    const oldMsgScroll = oldMsgs ? oldMsgs.scrollTop : 0;
    drawer.innerHTML = html;
    const input = drawer.querySelector('#rd-chat-in');
    if (input) input.value = UI.draft || '';
    if (UI.drawer === 'chat') {
      const msgs = drawer.querySelector('.rd-msgs');
      if (msgs) {
        if (scrollChat) msgs.scrollTop = msgs.scrollHeight;
        else msgs.scrollTop = oldMsgScroll;
      }
      scrollChat = false;
    }
  }
  function drawerHead(title, sub) {
    return '<div class="rd-drawer-head"><div><b>' + esc(title) + '</b><em>' + esc(sub || '') + '</em></div>' +
      '<button type="button" class="rd-drawer-x" data-rd="drawer-close" aria-label="关闭">×</button></div>';
  }
  function chapterPlain(idx) {
    if (!UI.content || !UI.content.chapters) return '';
    if (!UI.plainCache || UI.plainCache.bookId !== UI.bookId) UI.plainCache = { bookId: UI.bookId, list: [] };
    if (UI.plainCache.list[idx] != null) return UI.plainCache.list[idx];
    const ch = UI.content.chapters[idx];
    const html = ch && ch.html ? String(ch.html) : '';
    let txt = '';
    try {
      const d = document.createElement('div');
      d.innerHTML = html;
      txt = d.textContent || '';
    } catch (e) {
      txt = html.replace(/<[^>]+>/g, ' ');
    }
    txt = txt.replace(/\s+/g, ' ').trim();
    UI.plainCache.list[idx] = txt;
    return txt;
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function highlightText(raw, query) {
    let out = '', last = 0;
    const re = new RegExp(escRe(query), 'gi');
    let m;
    while ((m = re.exec(raw))) {
      out += esc(raw.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
      if (!m[0].length) break;
    }
    return out + esc(raw.slice(last));
  }
  function searchBook(query) {
    const q = String(query || '').trim();
    if (!q || !UI.content || !UI.content.chapters) return { q: q, items: [] };
    const items = [];
    const chapters = UI.content.chapters;
    for (let ci = 0; ci < chapters.length && items.length < 60; ci++) {
      const plain = chapterPlain(ci);
      if (!plain) continue;
      const re = new RegExp(escRe(q), 'gi');
      let m, hits = 0;
      while ((m = re.exec(plain)) && hits < 5 && items.length < 60) {
        hits++;
        const idx = m.index, len = m[0].length;
        const start = Math.max(0, idx - 24);
        const end = Math.min(plain.length, idx + len + 36);
        const raw = (start > 0 ? '…' : '') + plain.slice(start, end) + (end < plain.length ? '…' : '');
        items.push({
          ch: ci,
          ratio: plain.length ? Math.min(1, idx / plain.length) : 0,
          title: chapters[ci].title || ('第 ' + (ci + 1) + ' 章'),
          snip: highlightText(raw, q)
        });
      }
    }
    return { q: q, items: items };
  }
  function bookmarkToolbar(bms) {
    return '<span class="rd-bm-tools">' +
      '<button type="button" class="rd-bm-tool" data-rd="bm-note">＋ 写笔记</button>' +
      '<button type="button" class="rd-bm-tool" data-rd="bm-export"' + (bms.length ? '' : ' disabled') + '>导出</button>' +
    '</span>';
  }
  function tocDynHtml() {
    const book = curBook();
    const rec = UI.content;
    if (!book) return '';
    const chapters = rec && rec.chapters ? rec.chapters : [];
    const bms = (book.bookmarks || []).slice().reverse();
    const notes = bms.filter(function (bm) { return bm.note; });
    const q = String(UI.tocQuery || '').trim();
    let html = '';
    if (q) {
      const res = searchBook(q);
      html += '<section class="rd-toc-search-res"><div class="rd-sec-head"><b>搜索结果</b><em>' + res.items.length + ' 条</em></div>';
      if (!res.items.length) html += '<p class="rd-toc-empty">没有找到「' + esc(q) + '」。</p>';
      else {
        html += '<div class="rd-search-list">' + res.items.map(function (it) {
          return '<button type="button" class="rd-search-item" data-rd="search-jump" data-ch="' + it.ch + '" data-ratio="' + it.ratio + '">' +
            '<b>' + esc(it.title) + '</b><span>' + it.snip + '</span>' +
          '</button>';
        }).join('') + '</div>';
      }
      html += '</section>';
      return html;
    }
    if (UI.tocTab === 'bookmarks') {
      html += '<section class="rd-toc-bm"><div class="rd-sec-head"><b>全部书签</b>' + bookmarkToolbar(bms) + '</div>';
      if (!bms.length) html += '<p class="rd-toc-empty">还没有书签。点右上角 ☆ 或「写笔记」，就能把这一页记下来。</p>';
      else {
        html += '<div class="rd-bm-list">' + bms.map(function (bm) {
          return '<div class="rd-bm-row">' +
            '<button type="button" class="rd-bm-go" data-rd="bm-jump" data-id="' + esc(bm.id) + '">' +
              '<b>' + esc(bm.label || ('第 ' + (bm.chapter + 1) + ' 章')) + '</b>' +
              (bm.note ? '<span class="rd-bm-note">' + esc(bm.note) + '</span>' : '') +
              '<em>第 ' + (bm.chapter + 1) + ' 章 · ' + hhmm(bm.at) + '</em>' +
            '</button>' +
            '<button type="button" class="rd-bm-del" data-rd="bm-del" data-id="' + esc(bm.id) + '" aria-label="删除书签">×</button>' +
          '</div>';
        }).join('') + '</div>';
      }
      html += '</section>';
      return html;
    }
    if (UI.tocTab === 'notes') {
      html += '<section class="rd-toc-notes"><div class="rd-sec-head"><b>阅读笔记</b>' + bookmarkToolbar(bms) + '</div>';
      if (!notes.length) html += '<p class="rd-toc-empty">还没有笔记。点「＋ 写笔记」给这一页留一句话，之后可以导出成 TXT。</p>';
      else {
        html += '<div class="rd-note-list">' + notes.map(function (bm) {
          return '<div class="rd-note-card">' +
            '<button type="button" class="rd-note-go" data-rd="bm-jump" data-id="' + esc(bm.id) + '">' +
              '<span class="rd-note-ch">' + esc(bm.label || ('第 ' + (bm.chapter + 1) + ' 章')) + ' · 第 ' + (bm.chapter + 1) + ' 章</span>' +
              '<p>' + esc(bm.note) + '</p>' +
              '<em>' + hhmm(bm.at) + ' · 点击回到这一页</em>' +
            '</button>' +
            '<button type="button" class="rd-bm-del" data-rd="bm-del" data-id="' + esc(bm.id) + '" aria-label="删除笔记">×</button>' +
          '</div>';
        }).join('') + '</div>';
      }
      html += '</section>';
      return html;
    }
    html += '<section class="rd-toc-list"><div class="rd-sec-head"><b>章节</b><em>' + chapters.length + ' 章</em></div>';
    if (rec && rec.kind === 'pdf') {
      html += '<p class="rd-toc-empty">PDF 使用浏览器内置目录，暂不提供章节列表。</p>';
    } else if (!chapters.length) {
      html += '<p class="rd-toc-empty">还在读取目录…</p>';
    } else {
      html += chapters.map(function (ch, i) {
        return '<button type="button" class="rd-toc-item' + (i === UI.chapter ? ' on' : '') + '" data-rd="jump" data-ch="' + i + '">' +
          '<span>' + (i + 1) + '</span><b>' + esc(ch.title || ('第 ' + (i + 1) + ' 章')) + '</b>' +
          (i === UI.chapter ? '<em>在读</em>' : '') +
        '</button>';
      }).join('');
    }
    html += '</section>';
    return html;
  }
  function tocHtml() {
    const book = curBook();
    if (!book) return '';
    const q = String(UI.tocQuery || '');
    const tabs = [['chapters', '目录'], ['bookmarks', '书签'], ['notes', '笔记']];
    return drawerHead('阅读目录', book.title) +
      '<div class="rd-drawer-body">' +
        '<div class="rd-toc-search">' +
          '<input id="rd-toc-q" type="search" value="' + esc(q) + '" placeholder="全书搜索…" autocomplete="off" spellcheck="false" aria-label="全书搜索">' +
          '<button type="button" class="rd-toc-qx" data-rd="toc-q-clear" aria-label="清空搜索"' + (q ? '' : ' hidden') + '>×</button>' +
        '</div>' +
        '<div class="rd-toc-tabs">' + tabs.map(function (t) {
          return '<button type="button" class="rd-toc-tab' + (UI.tocTab === t[0] ? ' on' : '') + '" data-rd="toc-tab" data-v="' + t[0] + '">' + t[1] + '</button>';
        }).join('') + '</div>' +
        '<div id="rd-toc-dyn">' + tocDynHtml() + '</div>' +
      '</div>';
  }
  function fontLabel(id) {
    if (!id) return '系统默认';
    const hit = (DB.fonts || []).filter(function (f) { return f.id === id; })[0];
    return hit ? hit.name : '系统默认';
  }
  function useFont(id) {
    const fid = String(id || '');
    if (fid && !(DB.fonts || []).some(function (f) { return f.id === fid; })) return;
    const ratio = readerRatio();
    DB.settings.fontId = fid;
    DB.settings = R.normSettings(DB.settings);
    save();
    if (!fid) releaseFontFace();
    refreshFont(ratio).then(function () {
      if (alive() && UI.root && UI.drawer === 'settings') renderDrawer();
    });
    renderDrawer();
  }
  function deleteFont(id) {
    const fid = String(id || '');
    if (!fid) return;
    DB.fonts = (DB.fonts || []).filter(function (f) { return f.id !== fid; });
    if (DB.settings.fontId === fid) DB.settings.fontId = '';
    save();
    idbFontDel(fid).catch(function () {});
    if (UI.fontFaceId === fid) releaseFontFace();
    const ratio = readerRatio();
    applyReaderStyle();
    if (UI.contentEl && UI.view === 'reader') repaginate(false, ratio);
    renderDrawer();
    toast('已移除字体');
  }
  function uploadFonts(fileList) {
    const files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    if (UI.fontBusy) { toast('正在读取字体，稍等一下'); return; }
    UI.fontBusy = true;
    const added = [];
    const failed = [];
    let chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return importFontOne(file).then(function (meta) {
          added.push(meta);
        }, function (err) {
          failed.push((file.name || '字体') + '：' + ((err && err.message) || '字体无法读取'));
        });
      });
    });
    chain.then(function () {
      UI.fontBusy = false;
      if (!alive() || !UI.root) return;
      if (added.length) {
        const last = added[added.length - 1];
        DB.settings.fontId = last.id;
        DB.settings = R.normSettings(DB.settings);
        save();
        refreshFont(readerRatio()).then(function () {
          if (alive() && UI.root && UI.drawer === 'settings') renderDrawer();
        });
        toast('已上传字体「' + last.name + '」，仅用于阅读');
      } else {
        renderDrawer();
      }
      if (failed.length) toast('字体上传失败：' + failed[0], 3200);
    });
  }
  function importFontOne(file) {
    const name = String(file && file.name || '');
    const m = /\.([a-z0-9]+)$/i.exec(name);
    const ext = m ? m[1].toLowerCase() : '';
    if (['ttf', 'otf', 'woff', 'woff2', 'ttc'].indexOf(ext) < 0) {
      return Promise.reject(new Error('请上传 TTF / OTF / WOFF / WOFF2 / TTC 字体文件'));
    }
    if (file.size > MAX_FONT) return Promise.reject(new Error('字体文件太大（最多 30MB）'));
    const readBuf = (window.YanioGlobalFont && typeof window.YanioGlobalFont.readFontFile === 'function')
      ? window.YanioGlobalFont.readFontFile(file, MAX_FONT)
      : file.arrayBuffer();
    return readBuf.then(function (buf) {
      const id = uid('ft');
      const family = 'YanioRead_' + id;
      let face = null;
      try { face = new FontFace(family, buf); } catch (e) { throw new Error('字体文件无法解析'); }
      return face.load().then(function (loaded) {
        return idbFontPut(id, buf).then(function (ok) {
          if (!ok) {
            try { document.fonts.delete(loaded); } catch (e) {}
            throw new Error('字体保存失败（浏览器存储不可用或空间不足）');
          }
          const baseName = R.titleFromFilename(name).slice(0, 26) || '自定义字体';
          let label = baseName, seq = 2;
          while ((DB.fonts || []).some(function (f) { return f.name === label; })) {
            label = baseName + ' (' + (seq++) + ')';
          }
          const meta = {
            id: id,
            name: label,
            size: Math.max(0, Number(file.size) || 0),
            addedAt: Date.now()
          };
          DB.fonts.push(meta);
          save();
          const old = UI.fontFace;
          if (old) { try { document.fonts.delete(old); } catch (e) {} }
          document.fonts.add(loaded);
          UI.fontFace = loaded;
          UI.fontFaceId = id;
          return meta;
        });
      }, function () { throw new Error('字体文件无法解析'); });
    });
  }
  function rangeRow(label, desc, key, min, max, step, unit) {
    const v = Number(DB.settings[key]);
    const val = isFinite(v) ? v : 0;
    return '<div class="rd-set-row"><div><b>' + esc(label) + '</b><em>' + esc(desc) + '</em></div>' +
      '<div class="rd-range-wrap"><input class="rd-range" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-rd-range="' + key + '" data-rd-unit="' + esc(unit) + '" aria-label="' + esc(label) + '"><output class="rd-range-val">' + val + esc(unit) + '</output></div></div>';
  }
  function settingsReadHtml() {
    const s = DB.settings;
    const themes = [
      { id: 'paper', name: '纸白', c: '#f7f4ec' },
      { id: 'sepia', name: '米黄', c: '#efe3ca' },
      { id: 'green', name: '护眼', c: '#dde9da' },
      { id: 'parchment', name: '羊皮', c: '#e8dcc2' },
      { id: 'dark', name: '墨黑', c: '#1a1c21' }
    ];
    const lines = [
      { v: 1.6, name: '紧凑' }, { v: 1.9, name: '标准' }, { v: 2.2, name: '宽松' }
    ];
    const book = curBook();
    const fontsHtml = '<div class="rd-font-grid">' +
      '<button type="button" class="rd-font-card' + (!s.fontId ? ' on' : '') + '" data-rd="font-use" data-id="">' +
        '<i>永</i><b>系统默认</b><em>不加载字体</em>' +
      '</button>' +
      (DB.fonts || []).map(function (f) {
        return '<span class="rd-font-cardwrap">' +
          '<button type="button" class="rd-font-card' + (s.fontId === f.id ? ' on' : '') + '" data-rd="font-use" data-id="' + esc(f.id) + '">' +
            '<i>永</i><b>' + esc(f.name) + '</b><em>' + esc(R.formatSize(f.size)) + '</em>' +
          '</button>' +
          '<button type="button" class="rd-font-del" data-rd="font-del" data-id="' + esc(f.id) + '" aria-label="移除字体">×</button>' +
        '</span>';
      }).join('') +
    '</div>';
    return '<div class="rd-set-preview" style="font-size:' + s.fontSize + 'px;line-height:' + s.lineHeight + '">' +
        '<i>正文预览 · ' + esc(fontLabel(s.fontId)) + '</i>' +
        '<b>' + esc(book ? shortTitle(book.title) : '阅读') + '</b>' +
        '<p>风吹过书页的时候，故事才真正开始。这一行用来看字号、行距和字体是否舒服。</p>' +
      '</div>' +
      '<div class="rd-set-row"><div><b>字号</b><em>正文大小</em></div>' +
        '<div class="rd-stepper"><button type="button" data-rd="font-dec" aria-label="减小字号">−</button><span>' + s.fontSize + '</span><button type="button" data-rd="font-inc" aria-label="增大字号">＋</button></div></div>' +
      '<div class="rd-set-row"><div><b>行距</b><em>段落呼吸感</em></div>' +
        '<div class="rd-seg">' + lines.map(function (l) {
          return '<button type="button" class="' + (Math.abs(s.lineHeight - l.v) < 0.06 ? 'on' : '') + '" data-rd="set-line" data-v="' + l.v + '">' + l.name + '</button>';
        }).join('') + '</div></div>' +
      '<div class="rd-set-sec-head"><b>字体</b><button type="button" class="rd-font-upload" data-rd="font-upload">上传字体</button></div>' +
      '<input id="rd-font-file" type="file" hidden accept=".ttf,.otf,.woff,.woff2,.ttc,font/ttf,font/otf,font/woff,font/woff2,font/collection">' +
      fontsHtml +
      '<div class="rd-set-sec-head"><b>主题</b><em>纸张颜色</em></div>' +
      '<div class="rd-theme-cards">' + themes.map(function (t) {
        return '<button type="button" class="rd-theme-card' + (s.theme === t.id ? ' on' : '') + '" data-rd="set-theme" data-v="' + t.id + '">' +
          '<i class="rd-theme-thumb" style="--tc:' + t.c + '"></i><span>' + t.name + '</span></button>';
      }).join('') + '</div>' +
      '<div class="rd-set-row"><div><b>页边距</b><em>每行容纳的字数</em></div>' +
        '<div class="rd-seg"><button type="button" class="' + (s.width !== 'wide' ? 'on' : '') + '" data-rd="set-width" data-v="normal">标准</button><button type="button" class="' + (s.width === 'wide' ? 'on' : '') + '" data-rd="set-width" data-v="wide">宽页</button></div></div>' +
      '<button type="button" class="rd-reset" data-rd="settings-reset">恢复默认阅读设置</button>' +
      '<p class="rd-set-hint">上传的字体只存在本机阅读书库，只应用到阅读正文，不会影响聊天 / 桌面等其它页面。</p>';
  }
  function settingsTogetherHtml() {
    const s = DB.settings;
    return rangeRow('同意邀请', '联系人同意一起读的概率', 'acceptPct', 0, 100, 5, '%') +
      rangeRow('主动消息概率', '同意后到点主动发消息的概率', 'activePct', 0, 100, 5, '%') +
      rangeRow('回复概率', '你在书里发消息后 TA 回复的概率', 'replyPct', 0, 100, 5, '%') +
      rangeRow('主动消息间隔', 'TA 主动发消息的大致间隔', 'msgGap', 8, 180, 2, ' 秒') +
      '<div class="rd-set-row"><div><b>同步到聊天</b><em>书里消息也写进对方聊天（默认关，带 📖 书名）</em></div>' +
        '<button type="button" class="rd-toggle' + (s.syncChat ? ' on' : '') + '" data-rd="toggle-syncchat" role="switch" aria-checked="' + (s.syncChat ? 'true' : 'false') + '"><i></i></button></div>' +
      '<button type="button" class="rd-reset" data-rd="settings-reset">恢复默认一起看设置</button>' +
      '<p class="rd-set-hint">书里消息最多保留最近 160 条；关闭阅读面板后不会后台继续发消息，待回应的邀请在下次打开阅读时结算。</p>';
  }
  function settingsHtml() {
    const tab = UI.settingsTab === 'together' ? 'together' : 'read';
    return drawerHead('阅读设置', tab === 'together' ? '邀请与书里消息规则' : '字体 · 排版 · 主题') +
      '<div class="rd-drawer-body rd-settings-body">' +
        '<div class="rd-set-tabs">' +
          '<button type="button" class="' + (tab === 'read' ? 'on' : '') + '" data-rd="settings-tab" data-v="read">阅读</button>' +
          '<button type="button" class="' + (tab === 'together' ? 'on' : '') + '" data-rd="settings-tab" data-v="together">一起看</button>' +
        '</div>' +
        (tab === 'together' ? settingsTogetherHtml() : settingsReadHtml()) +
      '</div>';
  }
  function readerStateText(r) {
    const st = r && r.state;
    if (st === 'accepted') return '一起看';
    if (st === 'pending') return '等待回应…';
    if (st === 'rejected') return '婉拒了';
    return '未邀请';
  }
  function chatHtml() {
    const book = curBook();
    if (!book) return '';
    const contacts = contactList();
    const acc = acceptedReaders(book);
    const list = messagesOf(book.id);
    let contactsHtml = '';
    if (!contacts.length) {
      contactsHtml = '<p class="rd-toc-empty">通讯录里还没有联系人，先去通讯录添加一位吧。</p>';
    } else {
      contactsHtml = '<div class="rd-contact-cards">' + contacts.map(function (c) {
        const r = readerOf(book, c.id);
        const state = r ? r.state : '';
        let act = '';
        if (state === 'accepted') act = '<span class="rd-c-state ok">一起看</span>';
        else if (state === 'pending') act = '<span class="rd-c-state wait">等待…</span>';
        else if (state === 'rejected') act = '<button type="button" class="rd-c-invite" data-rd="invite" data-cid="' + esc(c.id) + '">再邀一次</button>';
        else act = '<button type="button" class="rd-c-invite" data-rd="invite" data-cid="' + esc(c.id) + '">邀请</button>';
        const cls = state === 'accepted' ? 'ok' : state === 'pending' ? 'wait' : state === 'rejected' ? 'off' : 'none';
        const pg = book.progress || {};
        const chNow = Math.min(Math.max(1, Number(book.totalChapters) || 1), (Number(pg.chapter) || 0) + 1);
        const line = state === 'pending' ? '等待回应…' : state === 'accepted' ? ('正在读 · 第 ' + chNow + ' 章') : state === 'rejected' ? '婉拒 · 可以再邀' : '还没邀请';
        return '<div class="rd-contact-card ' + cls + '">' +
          avatarHtml(contactName(c.id), contactAvatar(c.id), 'md') +
          '<div class="rd-contact-main"><b>' + esc(contactName(c.id)) + '</b><span class="rd-c-line"><i></i>' + esc(line) + '</span></div>' +
          act +
        '</div>';
      }).join('') + '</div>';
    }
    let msgsHtml = '';
    const recent = list.slice(-120);
    if (!recent.length) {
      msgsHtml = '<div class="rd-chat-empty">还没有消息。' +
        (acc.length ? '读到哪里想到什么，就在下面和 TA 说吧；TA 也可能主动发消息给你。' : '邀请一位联系人一起看，同意后就能在书里聊天，TA 也可能主动发消息给你。') +
      '</div>';
    } else {
      msgsHtml = recent.map(function (m) { return messageHtml(m); }).join('');
    }
    const canSend = acc.length > 0;
    return drawerHead('一起看', book.title) +
      '<div class="rd-drawer-body rd-chat-body">' +
        '<section class="rd-companions">' +
          '<div class="rd-sec-head"><b>一起读的人</b><em>' + (acc.length ? (acc.length + ' 位已同意') : '邀请联系人') + '</em></div>' +
          contactsHtml +
          '<p class="rd-chat-hint">联系人会按自己的心情同意或婉拒；同意后，TA 在阅读时有概率主动发消息给你。消息最多保留最近 160 条。</p>' +
        '</section>' +
        '<section class="rd-chat-sec">' +
          '<div class="rd-sec-head"><b>书里消息</b>' +
            (acc.length ? '<button type="button" class="rd-nudge" data-rd="nudge">轻戳一下</button>' : '<em>等待一起读的人</em>') +
          '</div>' +
          '<div class="rd-msgs">' + msgsHtml + '</div>' +
          (canSend
            ? '<form class="rd-chat-form" data-rd-form="chat"><input id="rd-chat-in" type="text" maxlength="300" autocomplete="off" placeholder="和 TA 说点什么…"><button type="submit">发送</button></form>'
            : '<div class="rd-chat-form off"><input id="rd-chat-in" type="text" maxlength="300" autocomplete="off" placeholder="先邀请一位联系人一起看" disabled><button type="button" disabled>发送</button></div>') +
        '</section>' +
      '</div>';
  }
  function messageHtml(m) {
    if (m.from === 'sys') {
      return '<div class="rd-msg-sys">' + esc(m.text) + '</div>';
    }
    const t = hhmm(m.at);
    if (m.from === 'me') {
      return '<div class="rd-msg me"><div class="rd-msg-bub">' + esc(m.text) + '<em>' + t + '</em></div></div>';
    }
    const name = contactName(m.contactId);
    const ava = contactAvatar(m.contactId);
    return '<div class="rd-msg them">' + avatarHtml(name, ava, 'sm') +
      '<div class="rd-msg-main"><span class="rd-msg-who">' + esc(name) + '</span>' +
      '<div class="rd-msg-bub">' + esc(m.text) + '<em>' + t + '</em></div></div></div>';
  }

  /* ---------------- 打开 / 关闭书 ---------------- */
  function openBook(id) {
    const book = bookById(id);
    if (!book) { toast('这本书不见了'); return; }
    captureDraft();
    const token = ++UI.token;
    disconnectRO();
    revokePdf();
    clearReplyTimers();
    UI.view = 'reader';
    UI.bookId = book.id;
    UI.content = null;
    UI.readerEntered = false;
    UI.contentEl = null;
    UI.viewport = null;
    UI.chapter = Math.max(0, Number(book.progress && book.progress.chapter) || 0);
    UI.page = 0;
    UI.pageCount = 1;
    UI.chapterPct = R.clamp(Number(book.progress && book.progress.chapterPct) || 0, 0, 1);
    UI.drawer = '';
    UI.draft = '';
    UI.toolsOpen = false;
    UI.settingsTab = 'read';
    UI.tocTab = 'chapters';
    UI.tocQuery = '';
    UI.plainCache = null;
    UI.nextMsgAt = Number(book.nextMsgAt) || 0;
    UI.readStartAt = Date.now();
    clearToolsTimer();
    if (UI.savedTimer) { clearTimeout(UI.savedTimer); UI.savedTimer = 0; }
    scrollChat = false;
    book.lastReadAt = Date.now();
    DB.currentId = book.id;
    DB.lastOpenAt = book.lastReadAt;
    save();
    renderReader();
    idbGet(book.id).then(function (rec) {
      if (token !== UI.token || UI.view !== 'reader' || UI.bookId !== book.id) return;
      if (!rec) {
        toast('这本书的本地内容找不到了，请重新导入');
        goShelf();
        return;
      }
      UI.content = rec;
      if (rec.kind === 'pdf') {
        book.totalChapters = 1;
        save();
        renderReader();
        return;
      }
      const chapters = Array.isArray(rec.chapters) ? rec.chapters : [];
      if (!chapters.length) {
        toast('这本书没有可读章节');
        goShelf();
        return;
      }
      book.totalChapters = chapters.length;
      UI.chapter = R.clamp(UI.chapter, 0, chapters.length - 1);
      UI.chapterPct = R.clamp(UI.chapterPct, 0, 1);
      save();
      renderReader();
      if (acceptedReaders(book).length) {
        book.nextMsgAt = Date.now() + randInt(7000, 15000);
        UI.nextMsgAt = book.nextMsgAt;
        save();
        scheduleReadingBg();
      }
    }, function () {
      if (token !== UI.token) return;
      toast('打开失败，请再试一次');
      goShelf();
    });
  }
  function goShelf() {
    captureDraft();
    saveProgressNow();
    flushReadTime();
    UI.readStartAt = 0;
    clearToolsTimer();
    clearReplyTimers();
    setPanelReading(false);
    UI.token++;
    disconnectRO();
    revokePdf();
    releaseFontFace();
    UI.view = 'shelf';
    UI.bookId = '';
    UI.content = null;
    UI.contentEl = null;
    UI.viewport = null;
    UI.drawer = '';
    UI.draft = '';
    UI.tocQuery = '';
    UI.plainCache = null;
    UI.chapter = 0;
    UI.page = 0;
    UI.pageCount = 1;
    UI.chapterPct = 0;
    scrollChat = false;
    renderShelf();
  }
  async function uploadCover(id, file) {
    if (!file || !id) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(file.name || '')) {
      toast('请选择一张图片');
      return;
    }
    if (file.size > 10 * 1024 * 1024) { toast('封面图太大，最多 10MB'); return; }
    toast('正在处理封面…');
    try {
      let data = file;
      if (Y.util && typeof Y.util.compressImage === 'function') data = await Y.util.compressImage(file, 900, .82);
      const M = Y.store && Y.store.media;
      let ref = '';
      if (M && typeof M.put === 'function') ref = await M.put('read-cover-' + id + '-' + Date.now(), data);
      if (!ref) ref = (typeof data === 'string' ? data : '');
      const b = bookById(id);
      if (!b || !ref) { toast('封面处理失败'); return; }
      const old = b.cover;
      b.cover = ref;
      save();
      if (old && old.indexOf('mref:') === 0 && old !== ref) {
        try { if (M && M.remove) M.remove(M.nameFrom(old)); } catch (e) {}
      }
      renderShelf();
      toast('封面已更新');
    } catch (e) { toast('封面处理失败，换一张图片再试'); }
  }
  function clearCover(id) {
    const b = bookById(id);
    if (!b) return;
    const old = b.cover;
    b.cover = '';
    save();
    if (old && old.indexOf('mref:') === 0) {
      try {
        const M = Y.store && Y.store.media;
        if (M && M.remove) M.remove(M.nameFrom(old));
      } catch (e) {}
    }
    renderShelf();
    toast('已恢复默认封面');
  }
  function deleteBook(id) {
    const book = bookById(id);
    if (!book) return;
    const doDel = function () {
      if (book.cover && book.cover.indexOf('mref:') === 0) {
        try {
          const M = Y.store && Y.store.media;
          if (M && M.remove) M.remove(M.nameFrom(book.cover));
        } catch (e) {}
      }
      DB.books = DB.books.filter(function (b) { return b.id !== id; });
      delete DB.messages[id];
      if (DB.pending) delete DB.pending[id];
      if (DB.currentId === id) DB.currentId = DB.books.length ? DB.books[0].id : '';
      save();
      idbDel(id).catch(function () {});
      if (UI.view === 'reader' && UI.bookId === id) {
        UI.content = null;
        goShelf();
      } else renderShelf();
      toast('已删除《' + shortTitle(book.title) + '》');
    };
    if (typeof H.confirm === 'function') {
      H.confirm('删除这本书', '《' + book.title + '》和它的阅读进度、书签、书里消息会一起删掉。', '删除').then(function (ok) {
        if (ok) doDel();
      });
    } else doDel();
  }

  /* ---------------- 邀请 / 消息 ---------------- */
  function inviteContact(cid) {
    const book = curBook();
    if (!book || !cid) return;
    const now = Date.now();
    let r = readerOf(book, cid);
    if (r && (r.state === 'pending' || r.state === 'accepted')) {
      toast(contactName(cid) + (r.state === 'accepted' ? ' 已经在和你一起读了' : ' 正在等待回应'));
      return;
    }
    if (r) {
      r.state = 'pending';
      r.invitedAt = now;
      r.due = now + randInt(1400, 2800);
      r.decidedAt = 0;
    } else {
      book.readers.push({
        contactId: String(cid), state: 'pending',
        invitedAt: now, due: now + randInt(1400, 2800), decidedAt: 0
      });
    }
    save();
    scheduleReadingBg();
    toast('已邀请 ' + contactName(cid) + ' 一起读《' + shortTitle(book.title) + '》');
    captureDraft();
    if (UI.drawer === 'chat') renderDrawer();
    updateReaderChrome();
  }
  function tickInvites() {
    if (!DB) return;
    const now = Date.now();
    let changed = false;
    let acceptedAny = false;
    DB.books.forEach(function (book) {
      (book.readers || []).forEach(function (r) {
        if (r.state !== 'pending' || !r.due || r.due > now) return;
        const acceptRate = R.clamp(Number(DB.settings.acceptPct), 0, 100) / 100;
        const outcome = R.resolveInvite(Math.random(), acceptRate);
        r.state = outcome;
        r.decidedAt = now;
        changed = true;
        const name = contactName(r.contactId);
        if (outcome === 'accepted') {
          addSystemMessage(book, name + ' 接受了邀请，和你一起读《' + shortTitle(book.title) + '》。');
          if (!book.nextMsgAt) book.nextMsgAt = now + randInt(6000, 14000);
          acceptedAny = true;
          if (alive() && UI.bookId === book.id) toast(name + ' 同意和你一起读了');
        } else {
          addSystemMessage(book, name + ' 婉拒了邀请：今天想自己安静看一会儿。');
          if (alive() && (UI.bookId === book.id || UI.view === 'shelf')) toast(name + ' 婉拒了，可以以后再问一次');
        }
      });
    });
    if (!changed) return;
    save();
    if (acceptedAny && UI.view === 'reader' && UI.content) {
      const cb = curBook();
      if (cb && acceptedReaders(cb).length) {
        if (!cb.nextMsgAt) cb.nextMsgAt = now + randInt(6000, 14000);
        UI.nextMsgAt = cb.nextMsgAt;
        save();
      }
    }
    if (!alive()) return;
    if (UI.view === 'shelf') renderShelf();
    else {
      if (UI.drawer === 'chat') { captureDraft(); renderDrawer(); }
      updateReaderChrome();
    }
  }
  function addSystemMessage(book, text) {
    if (!book || !text) return;
    const list = messagesOf(book.id);
    const m = normMessage({ id: uid('rs-'), from: 'sys', text: text, at: Date.now(), read: true });
    if (!m) return;
    list.push(m);
    if (list.length > MAX_MSG) DB.messages[book.id] = list.slice(-MAX_MSG);
  }
  function pushMessage(book, msg) {
    if (!book) return null;
    const m = normMessage(msg);
    if (!m) return null;
    const list = messagesOf(book.id);
    list.push(m);
    if (list.length > MAX_MSG) DB.messages[book.id] = list.slice(-MAX_MSG);
    return m;
  }
  function syncReaderToChat(book, cid, from, text, at) {
    if (!DB.settings.syncChat) return;
    const C = Y.contacts;
    if (!book || !cid || !C || typeof C.chatDoc !== 'function' || typeof C.saveChatDoc !== 'function') return;
    try {
      const doc = C.chatDoc(cid);
      if (!doc) return;
      if (!Array.isArray(doc.messages)) doc.messages = [];
      doc.messages.push({
        id: uid('rdc-'), from: from === 'me' ? 'me' : 'ta', kind: 'text',
        text: '📖《' + shortTitle(book.title) + '》' + String(text || '').slice(0, 280),
        at: Number(at) || Date.now(), fav: false, taFav: 0, readingBook: book.id
      });
      C.saveChatDoc(cid, doc);
    } catch (e) {}
  }
  function sendContactMessage(book, cid, text, opts) {
    opts = opts || {};
    if (!book) return;
    const name = contactName(cid);
    const chatOpen = alive() && UI.view === 'reader' && UI.bookId === book.id && UI.drawer === 'chat';
    const msgAt = Number(opts.at) || Date.now();
    const m = pushMessage(book, {
      id: uid('rm-'), from: 'contact', contactId: cid,
      text: text, at: msgAt, read: chatOpen
    });
    if (!m) return;
    if (!chatOpen) {
      book.unread = (Number(book.unread) || 0) + 1;
      const inReader = alive() && UI.view === 'reader' && UI.bookId === book.id;
      let dnd = false;
      try { dnd = !!(window.Y && Y.system && typeof Y.system.isDnd === 'function' && Y.system.isDnd()); } catch (e) {}
      if (inReader && !dnd) {
        toast(name + '：' + String(text).slice(0, 80), 2800);
      }
      /* 正在读这本书时用页内 toast；其余情况（包括在桌面 / 别的应用里）统一走通知层，
         桌面横幅与后台系统通知由 control.js 自己判断，不能只在 document.hidden 时才发 */
      if (!inReader || document.hidden) {
        try {
          const sys = Y.system;
          if (sys && typeof sys.notify === 'function') {
            sys.notify('msg', name, '《' + shortTitle(book.title) + '》' + String(text).slice(0, 100), {
              route: 'reading', contactId: cid, dmId: book.id, avatar: contactAvatar(cid), at: m.at
            });
          }
        } catch (e) {}
      }
    }
    try { syncReaderToChat(book, cid, 'contact', m.text, m.at); } catch (e) {}
    save();
    try { window.dispatchEvent(new CustomEvent('yanio:reading-message', { detail: { bookId: book.id, contactId: cid, text: m.text, at: m.at, open: chatOpen } })); } catch (e) {}
    if (!alive()) return;
    if (UI.view === 'shelf') { renderShelf(); return; }
    if (UI.bookId !== book.id) return;
    if (UI.drawer === 'chat') {
      captureDraft();
      scrollChat = true;
      renderDrawer();
      const b = curBook();
      if (b && b.unread) { b.unread = 0; save(); }
    }
    updateReaderChrome();
  }
  function sendUserMessage() {
    const book = curBook();
    if (!book) return;
    const acc = acceptedReaders(book);
    if (!acc.length) { toast('先邀请一位联系人一起看'); return; }
    const input = UI.root && UI.root.querySelector('#rd-chat-in');
    const text = String(input ? input.value : UI.draft).trim().slice(0, 300);
    if (!text) return;
    const who = acc[Math.floor(Math.random() * acc.length)];
    const sentAt = Date.now();
    pushMessage(book, { id: uid('rm-'), from: 'me', contactId: '', text: text, at: sentAt, read: true });
    try { syncReaderToChat(book, who.contactId, 'me', text, sentAt); } catch (e) {}
    UI.draft = '';
    const delay = randInt(1100, 3200);
    const bookId = book.id;
    const replyCid = who.contactId;
    const chTitle = chapterTitleAt(UI.chapter);
    const replyPct = R.clamp(Number(DB.settings.replyPct), 0, 100);
    if (Math.random() * 100 < replyPct) {
      if (!DB.pending || typeof DB.pending !== 'object') DB.pending = {};
      const arr = Array.isArray(DB.pending[bookId]) ? DB.pending[bookId] : [];
      arr.push({ id: uid('rp'), cid: replyCid, due: Date.now() + delay, text: String(text).slice(0, 300), chTitle: chTitle });
      arr.sort(function (a, b) { return a.due - b.due; });
      DB.pending[bookId] = arr.slice(0, 20);
    }
    save();
    scrollChat = true;
    renderDrawer();
    scheduleReadingBg();
  }
  function nudgeContact() {
    const book = curBook();
    if (!book) return;
    const acc = acceptedReaders(book);
    if (!acc.length) { toast('先邀请一位联系人一起看'); return; }
    const who = acc[Math.floor(Math.random() * acc.length)];
    const line = R.proactiveLine(book, chapterTitleAt(UI.chapter), UI.page + 1, Math.random());
    sendContactMessage(book, who.contactId, line);
    book.nextMsgAt = Date.now() + nextMsgGap();
    UI.nextMsgAt = book.nextMsgAt;
    save();
    scheduleReadingBg();
  }
  function nextMsgGap() {
    const g = Math.max(8, Math.min(180, Number(DB.settings.msgGap) || 38)) * 1000;
    return Math.round(g * (0.7 + Math.random() * 0.6));
  }
  /* 联系人主动发书里消息：时间存在书的 nextMsgAt 上，阅读面板关掉也由后台调度继续到点触发 */
  function tickBookMessages(book, now, uiMode) {
    if (!book || !DB) return false;
    const acc = acceptedReaders(book);
    if (!acc.length) {
      if (book.nextMsgAt) { book.nextMsgAt = 0; return true; }
      return false;
    }
    const pct = R.clamp(Number(DB.settings.activePct), 0, 100);
    if (pct <= 0) {
      if (book.nextMsgAt) { book.nextMsgAt = 0; return true; }
      return false;
    }
    if (!book.nextMsgAt) {
      book.nextMsgAt = now + randInt(6000, 14000);
      if (uiMode) UI.nextMsgAt = book.nextMsgAt;
      return true;
    }
    if (now < book.nextMsgAt) {
      if (uiMode) UI.nextMsgAt = book.nextMsgAt;
      return false;
    }
    if (Math.random() * 100 < pct) {
      const who = acc[Math.floor(Math.random() * acc.length)];
      const chTitle = uiMode ? chapterTitleAt(UI.chapter) : '';
      const pageNo = uiMode ? (UI.page + 1) : (Math.max(0, Math.round(Number(book.progress && book.progress.page) || 0)) + 1);
      const line = R.proactiveLine(book, chTitle, pageNo, Math.random());
      sendContactMessage(book, who.contactId, line);
      book.nextMsgAt = now + nextMsgGap();
    } else {
      book.nextMsgAt = now + randInt(5000, 10000);
    }
    if (uiMode) UI.nextMsgAt = book.nextMsgAt;
    return true;
  }
  function tickMessages() {
    if (!alive() || UI.view !== 'reader' || !UI.content) return;
    const book = curBook();
    if (!book) return;
    if (tickBookMessages(book, Date.now(), true)) save();
  }
  function clearReplyTimers() {
    replyTimers.forEach(function (id) { try { clearTimeout(id); } catch (e) {} });
    replyTimers = [];
  }

  /* ---------------- EPUB 解析 ---------------- */
  function le16(dv, o) { return dv.getUint16(o, true); }
  function le32(dv, o) { return dv.getUint32(o, true); }
  function normPath(p) {
    const parts = [];
    String(p || '').replace(/\\/g, '/').split('/').forEach(function (x) {
      if (!x || x === '.') return;
      if (x === '..') parts.pop();
      else parts.push(x);
    });
    return parts.join('/');
  }
  function dirname(p) {
    const s = String(p || '');
    const i = s.lastIndexOf('/');
    return i >= 0 ? s.slice(0, i) : '';
  }
  function joinPath(base, href) {
    let h = String(href || '').split('#')[0].split('?')[0];
    try { h = decodeURIComponent(h); } catch (e) {}
    return normPath(base ? base + '/' + h : h);
  }
  function parseZipEntries(buffer) {
    const bytes = new Uint8Array(buffer);
    const dv = new DataView(buffer);
    let eocd = -1;
    const min = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= min; i--) {
      if (le32(dv, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 EPUB / ZIP 文件');
    const count = le16(dv, eocd + 10);
    const cdOff = le32(dv, eocd + 16);
    if (count === 0xFFFF || cdOff === 0xFFFFFFFF) throw new Error('暂不支持 ZIP64 EPUB');
    const map = {};
    const lower = {};
    let p = cdOff;
    for (let n = 0; n < count; n++) {
      if (p + 46 > bytes.length || le32(dv, p) !== 0x02014b50) break;
      const method = le16(dv, p + 10);
      const csize = le32(dv, p + 20);
      const usize = le32(dv, p + 24);
      const nlen = le16(dv, p + 28);
      const elen = le16(dv, p + 30);
      const clen = le16(dv, p + 32);
      const lho = le32(dv, p + 42);
      if (nlen > 2048 || p + 46 + nlen > bytes.length) break;
      const name = new TextDecoder('utf-8').decode(bytes.subarray(p + 46, p + 46 + nlen));
      const key = normPath(name);
      const meta = { name: key, method: method, csize: csize, usize: usize, lho: lho };
      map[key] = meta;
      lower[key.toLowerCase()] = meta;
      try { map[normPath(decodeURIComponent(name))] = meta; } catch (e) {}
      p += 46 + nlen + elen + clen;
    }
    return { bytes: bytes, dv: dv, map: map, lower: lower };
  }
  function findZipEntry(zip, path) {
    const key = normPath(path);
    return zip.map[key] || zip.lower[key.toLowerCase()] || null;
  }
  function inflateRaw(u8) {
    if (typeof DecompressionStream !== 'function') {
      return Promise.reject(new Error('当前浏览器不支持解压 EPUB，请改用 TXT / HTML 或换新版浏览器'));
    }
    try {
      const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).arrayBuffer();
    } catch (e) { return Promise.reject(e); }
  }
  function zipEntryBytes(zip, entry) {
    const p = entry.lho;
    if (p + 30 > zip.bytes.length || le32(zip.dv, p) !== 0x04034b50) return Promise.reject(new Error('EPUB 文件头损坏'));
    const nlen = le16(zip.dv, p + 26);
    const elen = le16(zip.dv, p + 28);
    const start = p + 30 + nlen + elen;
    const data = zip.bytes.subarray(start, start + entry.csize);
    if (entry.method === 0) {
      return Promise.resolve(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    }
    if (entry.method === 8) return inflateRaw(data);
    return Promise.reject(new Error('EPUB 使用了不支持的压缩方式'));
  }
  function zipText(zip, path) {
    const entry = findZipEntry(zip, path);
    if (!entry) return Promise.reject(new Error('EPUB 缺少 ' + path));
    return zipEntryBytes(zip, entry).then(function (buf) {
      try { return new TextDecoder('utf-8').decode(buf); } catch (e) { return R.decodeBuffer(buf); }
    });
  }
  function els(doc, local) {
    const out = [];
    const all = doc.getElementsByTagName('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.localName === local || el.nodeName === local) out.push(el);
    }
    return out;
  }
  function parseXmlDoc(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc && doc.getElementsByTagName('parsererror').length) {
      return new DOMParser().parseFromString(text, 'text/html');
    }
    return doc;
  }
  function mimeOf(path) {
    const m = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(String(path || ''));
    const ext = m ? m[1].toLowerCase() : '';
    if (ext === 'png') return 'image/png';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    return 'image/jpeg';
  }
  function bytesToBase64(u8) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function localizeImages(doc, itemPath, zip, budget) {
    const imgs = Array.prototype.slice.call(doc.querySelectorAll('img'));
    let chain = Promise.resolve();
    imgs.forEach(function (img) {
      chain = chain.then(function () {
        const src = img.getAttribute('src') || '';
        if (!src) { img.remove(); return; }
        if (/^data:image\//i.test(src)) return;
        if (/^https?:|^\/\//i.test(src)) { img.remove(); return; }
        const target = joinPath(dirname(itemPath), src);
        const entry = findZipEntry(zip, target);
        if (!entry || budget.left <= 0 || entry.usize > 8 * 1024 * 1024) { img.remove(); return; }
        return zipEntryBytes(zip, entry).then(function (buf) {
          if (buf.byteLength > budget.left) { img.remove(); return; }
          budget.left -= buf.byteLength;
          const dataUrl = 'data:' + mimeOf(target) + ';base64,' + bytesToBase64(new Uint8Array(buf));
          img.setAttribute('src', dataUrl);
          img.removeAttribute('srcset');
        }, function () { img.remove(); });
      });
    });
    return chain;
  }
  const DROP_TAGS = 'script,style,noscript,iframe,object,embed,form,input,button,select,textarea,link,meta,base,audio,video,canvas,svg,math';
  const SAFE_STYLE_PROPS = {
    'color': 1, 'background-color': 1, 'font-weight': 1, 'font-style': 1,
    'text-decoration': 1, 'text-align': 1, 'text-indent': 1, 'line-height': 1,
    'margin': 1, 'margin-top': 1, 'margin-bottom': 1, 'margin-left': 1, 'margin-right': 1,
    'padding-left': 1, 'padding-right': 1, 'white-space': 1
  };
  function sanitizeStyleText(raw) {
    const out = [];
    String(raw || '').split(';').forEach(function (part) {
      const i = part.indexOf(':');
      if (i < 0) return;
      const k = part.slice(0, i).trim().toLowerCase();
      const v = part.slice(i + 1).trim();
      if (!SAFE_STYLE_PROPS[k] || !v || v.length > 80) return;
      if (/url\s*\(|expression\s*\(|javascript:|@import|[<>]/i.test(v)) return;
      out.push(k + ':' + v);
    });
    return out.join(';');
  }
  function sanitizeDom(doc, opts) {
    opts = opts || {};
    Array.prototype.slice.call(doc.querySelectorAll(DROP_TAGS)).forEach(function (el) {
      try { el.remove(); } catch (e) {}
    });
    Array.prototype.slice.call(doc.querySelectorAll('*')).forEach(function (el) {
      const attrs = Array.prototype.slice.call(el.attributes || []);
      attrs.forEach(function (a) {
        const n = String(a.name || '').toLowerCase();
        if (n === 'style') {
          const safe = sanitizeStyleText(a.value);
          try {
            if (safe) el.setAttribute('style', safe);
            else el.removeAttribute(a.name);
          } catch (e) {}
          return;
        }
        if (n.indexOf('on') === 0 || n === 'srcdoc' || n === 'srcset' || n === 'href' || n === 'xlink:href') {
          try { el.removeAttribute(a.name); } catch (e) {}
        }
      });
    });
    Array.prototype.slice.call(doc.querySelectorAll('a')).forEach(function (a) {
      const span = doc.createElement('span');
      while (a.firstChild) span.appendChild(a.firstChild);
      if (a.parentNode) a.parentNode.replaceChild(span, a);
    });
    Array.prototype.slice.call(doc.querySelectorAll('img')).forEach(function (img) {
      const s = img.getAttribute('src') || '';
      if (opts.onlyDataImages) {
        if (!/^data:image\//i.test(s)) { try { img.remove(); } catch (e) {} }
      }
    });
  }
  /* HTML / EPUB 单章过大时按块级子节点切成约 6200 字的若干节：
     超大单章一次塞进正文容器同样会在手机浏览器上卡死（和 TXT 超长单行一个道理）。 */
  function splitHtmlBody(body, limit) {
    const lim = Math.max(1200, Number(limit) || 6200);
    const out = [];
    let cur = [];
    let len = 0;
    function flush() {
      if (!cur.length) return;
      const frag = [];
      cur.forEach(function (n) { frag.push(n.html || n.outerHTML || ''); });
      const h = frag.join('').trim();
      if (h) out.push(h);
      cur = [];
      len = 0;
    }
    function sizeOf(n) {
      return n.nodeType === 1 ? (n.outerHTML || '').length : String(n.textContent || '').length;
    }
    function take(node, depth) {
      if (node.nodeType === 3) {
        const tx = String(node.textContent || '');
        if (!tx.trim()) return;
        if (len + tx.length > lim && cur.length) flush();
        if (tx.length > lim) {
          for (let i = 0; i < tx.length; i += lim) {
            if (cur.length) flush();
            const chunk = tx.slice(i, i + lim).trim();
            if (chunk) out.push('<p>' + escHtmlText(chunk) + '</p>');
          }
          return;
        }
        const piece = '<p>' + escHtmlText(tx.trim()) + '</p>';
        if (len + piece.length > lim && cur.length) flush();
        cur.push({ html: piece });
        len += piece.length;
        return;
      }
      if (node.nodeType !== 1) return;
      const s = sizeOf(node);
      /* 空图片占位节点很小也保留；大容器拆到子节点，避免一节超出上限 */
      if (s > lim && depth < 8 && node.childNodes && node.childNodes.length > 1) {
        Array.prototype.slice.call(node.childNodes).forEach(function (ch) { take(ch, depth + 1); });
        return;
      }
      if (len + s > lim && cur.length) flush();
      cur.push(node);
      len += s;
    }
    function escHtmlText(t) {
      return String(t).replace(/[&<>]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]; });
    }
    Array.prototype.slice.call(body.childNodes || []).forEach(function (n) { take(n, 0); });
    flush();
    return out;
  }
  function parseHtmlContent(text, fallbackTitle) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const title = String(doc.title || '').trim().slice(0, 80) || fallbackTitle;
    sanitizeDom(doc, { onlyDataImages: true });
    const body = doc.body;
    const html = body ? String(body.innerHTML || '').trim() : '';
    if (!html || (!body.textContent.trim() && !body.querySelector('img'))) throw new Error('HTML 里没有可读内容');
    if (html.length > 12000) {
      const parts = splitHtmlBody(body, 6200);
      if (parts.length > 1) {
        return {
          title: title, author: '',
          chapters: parts.map(function (h, i) { return { title: i ? ('正文（' + (i + 1) + '）') : '正文', html: h }; })
        };
      }
    }
    return { title: title, author: '', chapters: [{ title: '正文', html: html }] };
  }
  function parseEpubContent(buffer, filename) {
    const zip = parseZipEntries(buffer);
    let opfPath = '';
    return zipText(zip, 'META-INF/container.xml').then(function (containerText) {
      const cdoc = parseXmlDoc(containerText);
      const rf = els(cdoc, 'rootfile')[0];
      opfPath = rf ? String(rf.getAttribute('full-path') || '') : '';
      if (!opfPath) throw new Error('EPUB 缺少 OPF 清单');
      opfPath = normPath(opfPath);
      return zipText(zip, opfPath);
    }).then(function (opfText) {
      const opfDoc = parseXmlDoc(opfText);
      const titleEl = els(opfDoc, 'title')[0];
      const creatorEl = els(opfDoc, 'creator')[0];
      const title = String((titleEl && titleEl.textContent) || '').trim().slice(0, 80) || R.titleFromFilename(filename);
      const author = String((creatorEl && creatorEl.textContent) || '').trim().slice(0, 60);
      const opfDir = dirname(opfPath);
      const manifest = {};
      els(opfDoc, 'item').forEach(function (it) {
        const id = it.getAttribute('id');
        const href = it.getAttribute('href');
        if (!id || !href) return;
        manifest[id] = {
          id: id,
          path: joinPath(opfDir, href),
          mediaType: String(it.getAttribute('media-type') || '').toLowerCase(),
          properties: String(it.getAttribute('properties') || '')
        };
      });
      const items = Object.keys(manifest).map(function (k) { return manifest[k]; });
      const tocMap = {};
      const navIt = items.filter(function (it) { return /(^|\s)nav(\s|$)/.test(it.properties); })[0] ||
        items.filter(function (it) { return it.mediaType === 'application/xhtml+xml' && /toc|nav/i.test(it.id); })[0];
      const ncxIt = items.filter(function (it) { return it.mediaType === 'application/x-dtbncx+xml' || /\.ncx$/i.test(it.path); })[0];
      let tocChain = Promise.resolve();
      if (navIt && findZipEntry(zip, navIt.path)) {
        tocChain = zipText(zip, navIt.path).then(function (navText) {
          try {
            const nd = new DOMParser().parseFromString(navText, 'text/html');
            const nav = nd.querySelector('nav') || nd;
            Array.prototype.slice.call(nav.querySelectorAll('a[href]')).forEach(function (a) {
              const tx = String(a.textContent || '').trim().slice(0, 60);
              const hr = a.getAttribute('href');
              if (!tx || !hr) return;
              const p = joinPath(dirname(navIt.path), hr);
              if (!tocMap[p]) tocMap[p] = tx;
            });
          } catch (e) {}
        }, function () {});
      }
      return tocChain.then(function () {
        if (ncxIt && !Object.keys(tocMap).length && findZipEntry(zip, ncxIt.path)) {
          return zipText(zip, ncxIt.path).then(function (ncxText) {
            try {
              const xd = parseXmlDoc(ncxText);
              const base = dirname(ncxIt.path);
              els(xd, 'navPoint').forEach(function (np) {
                const c = els(np, 'content')[0];
                const label = els(np, 'text')[0];
                if (!c || !label) return;
                const src = c.getAttribute('src');
                const tx = String(label.textContent || '').trim().slice(0, 60);
                if (!src || !tx) return;
                const p = joinPath(base, src);
                if (!tocMap[p]) tocMap[p] = tx;
              });
            } catch (e) {}
          }, function () {});
        }
      }).then(function () {
        const spine = els(opfDoc, 'spine')[0];
        const refs = spine ? els(spine, 'itemref') : els(opfDoc, 'itemref');
        const chapters = [];
        const budget = { left: 32 * 1024 * 1024 };
        let chain = Promise.resolve();
        refs.forEach(function (ref) {
          chain = chain.then(function () {
            const idref = ref.getAttribute('idref');
            const item = manifest[idref];
            if (!item) return;
            if (!/html/.test(item.mediaType) && !/\.x?html?$/i.test(item.path)) return;
            if (!findZipEntry(zip, item.path)) return;
            return zipText(zip, item.path).then(function (text) {
              if (!text || !text.trim()) return;
              const doc = new DOMParser().parseFromString(text, 'text/html');
              return localizeImages(doc, item.path, zip, budget).then(function () {
                sanitizeDom(doc, {});
                const body = doc.body || doc.documentElement;
                if (!body) return;
                const html = String(body.innerHTML || '').trim();
                const plain = String(body.textContent || '').replace(/\s+/g, ' ').trim();
                if (!html || (!plain && !body.querySelector('img'))) return;
                let chTitle = tocMap[item.path] || '';
                if (!chTitle) {
                  const h = body.querySelector('h1,h2,h3');
                  if (h) chTitle = String(h.textContent || '').trim().slice(0, 50);
                }
                if (!chTitle) chTitle = '第 ' + (chapters.length + 1) + ' 章';
                chapters.push({ title: chTitle, html: html });
              });
            }, function () {});
          });
        });
        return chain.then(function () {
          if (!chapters.length) throw new Error('EPUB 里没有找到可读章节（可能带 DRM / 加密，或格式不受支持）');
          return { title: title, author: author, chapters: chapters };
        });
      });
    });
  }

  /* ---------------- 导入 ---------------- */
  function fileFormat(name) {
    const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    let ext = m ? m[1].toLowerCase() : '';
    if (ext === 'markdown') ext = 'md';
    if (ext === 'htm') ext = 'html';
    return ext;
  }
  function importOne(file) {
    const fmt = fileFormat(file.name);
    if (['txt', 'md', 'html', 'epub', 'pdf'].indexOf(fmt) < 0) {
      return Promise.reject(new Error('不支持这个文件格式，请选 TXT / MD / HTML / EPUB / PDF'));
    }
    if (file.size > MAX_FILE) return Promise.reject(new Error('文件太大（最多 50MB）'));
    const fallbackTitle = R.titleFromFilename(file.name);
    const finish = function (rec, meta) {
      const dup = DB.books.some(function (b) {
        return b.title === meta.title && b.format === meta.format && Number(b.size) === Number(file.size);
      });
      if (dup) throw new Error('书架上已经有《' + shortTitle(meta.title) + '》了');
      const id = uid('bk');
      rec.id = id;
      rec.format = fmt;
      rec.size = file.size;
      return idbPut(id, rec).then(function (ok) {
        if (!ok) throw new Error('本地书库写入失败（浏览器存储不可用或空间不足）');
        const total = rec.kind === 'pdf' ? 1 : (rec.chapters || []).length;
        if (!total) {
          idbDel(id);
          throw new Error('文件里没有可读内容');
        }
        return {
          id: id, title: meta.title || fallbackTitle, author: meta.author || '', format: fmt,
          size: file.size, addedAt: Date.now(), lastReadAt: 0, totalChapters: total,
          progress: { chapter: 0, page: 0, chapterPct: 0, pct: 0, at: 0 },
          readers: [], bookmarks: [], unread: 0
        };
      });
    };
    if (fmt === 'pdf') {
      return file.arrayBuffer().then(function (buf) {
        const head = new TextDecoder('latin1').decode(new Uint8Array(buf).subarray(0, 8));
        if (head.indexOf('%PDF-') !== 0) throw new Error('不是有效的 PDF 文件');
        return finish(
          { kind: 'pdf', title: fallbackTitle, author: '', buffer: buf },
          { title: fallbackTitle, author: '' }
        );
      });
    }
    if (fmt === 'epub') {
      return file.arrayBuffer().then(function (buf) {
        return parseEpubContent(buf, file.name);
      }).then(function (parsed) {
        return finish(
          { kind: 'chapters', title: parsed.title, author: parsed.author, chapters: parsed.chapters },
          { title: parsed.title, author: parsed.author }
        );
      });
    }
    return file.arrayBuffer().then(function (buf) {
      const text = R.decodeBuffer(buf);
      if (!text || !text.trim()) throw new Error('文件内容为空或编码无法识别');
      if (fmt === 'html') {
        const parsed = parseHtmlContent(text, fallbackTitle);
        return finish(
          { kind: 'chapters', title: parsed.title, author: '', chapters: parsed.chapters },
          { title: parsed.title, author: '' }
        );
      }
      if (fmt === 'md') {
        const chapters = R.splitMarkdownChapters(text);
        return finish(
          { kind: 'chapters', title: fallbackTitle, author: '', chapters: chapters },
          { title: fallbackTitle, author: '' }
        );
      }
      const chapters = R.buildTxtChapters(text);
      return finish(
        { kind: 'chapters', title: fallbackTitle, author: '', chapters: chapters },
        { title: fallbackTitle, author: '' }
      );
    });
  }
  function importFiles(fileList) {
    const files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    if (UI.importBusy) { toast('正在导入，稍等一下'); return; }
    UI.importBusy = true;
    const token = UI.token;
    renderShelf();
    const imported = [];
    const failed = [];
    let chain = Promise.resolve();
    files.forEach(function (file, idx) {
      chain = chain.then(function () {
        const label = '正在导入 ' + (idx + 1) + ' / ' + files.length + '…';
        UI.importText = label;
        try {
          const btn = UI.root && UI.root.querySelector('[data-rd="import"]');
          if (btn) btn.textContent = label;
        } catch (e) {}
        return importOne(file).then(function (book) {
          DB.books.unshift(book);
          imported.push(book);
          save();
        }, function (err) {
          failed.push((file.name || '文件') + '：' + ((err && err.message) || '导入失败'));
        });
      });
    });
    chain.then(function () {
      UI.importBusy = false;
      UI.importText = '';
      if (token !== UI.token || !UI.root) return;
      if (!imported.length) {
        renderShelf();
        if (failed.length) toast('导入失败：' + failed[0], 3200);
        return;
      }
      if (imported.length === 1 && !failed.length) {
        const one = imported[0];
        toast('已导入《' + shortTitle(one.title) + '》');
        openBook(one.id);
      } else {
        renderShelf();
        toast('已导入 ' + imported.length + ' 本到书架' + (failed.length ? '，' + failed.length + ' 个失败' : ''));
        if (failed.length) setTimeout(function () { if (alive()) toast(failed[0], 3200); }, 900);
      }
    });
  }

  /* ---------------- 设置变更 ---------------- */
  function changeSetting(fn) {
    const ratio = readerRatio();
    const s = DB.settings;
    fn(s);
    DB.settings = R.normSettings(s);
    save();
    applyReaderStyle();
    renderDrawer();
    const want = DB.settings.fontId || '';
    if (want !== UI.fontFaceId) {
      refreshFont(ratio).then(function () {
        if (alive() && UI.root && UI.drawer === 'settings') renderDrawer();
      });
      return;
    }
    if (UI.contentEl && UI.view === 'reader') {
      requestAnimationFrame(function () {
        if (!UI.contentEl) return;
        repaginate(false, ratio);
      });
    }
  }

  /* ---------------- 事件 ---------------- */
  function updateRootDragClass() {
    if (!UI.root) return;
    UI.root.classList.toggle('rd-dragging', !!(UI.root && UI.root._rdDrag));
  }
  function onRootClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const b = t.closest('[data-rd]');
    if (!b) return;
    const act = b.getAttribute('data-rd');
    const ds = b.dataset || {};
    if (act === 'drawer-close') {
      if (b.classList && b.classList.contains('rd-mask') && e.target !== b) return;
      closeDrawer();
      return;
    }
    if (act === 'import') {
      const f = UI.root.querySelector('#rd-file');
      if (f && !UI.importBusy) { try { f.click(); } catch (err) {} }
      return;
    }
    if (act === 'open') {
      const id = ds.id;
      if (id) openBook(id);
      return;
    }
    if (act === 'del') {
      if (ds.id) deleteBook(ds.id);
      return;
    }
    if (act === 'book-menu') {
      const id = ds.id;
      const bk = bookById(id);
      if (!bk) return;
      const items = [{ value: 'cover', label: bk.cover ? '更换封面' : '上传封面' }];
      if (bk.cover) items.push({ value: 'cover-clear', label: '恢复默认封面' });
      items.push({ value: 'del', label: '删除这本书' });
      if (typeof H.dropPick === 'function') {
        H.dropPick({ anchor: b, items: items, current: '' }).then(function (v) {
          if (v === 'cover') {
            UI.coverFor = id;
            const inp = UI.root && UI.root.querySelector('#rd-cover-file');
            if (inp) { inp.value = ''; inp.click(); }
          } else if (v === 'cover-clear') clearCover(id);
          else if (v === 'del') deleteBook(id);
        });
      }
      return;
    }
    if (act === 'desktop-back') { flushReadTime(); if (H.closePanel) H.closePanel(); return; }
    if (act === 'shelf-filter') {
      UI.shelfFilter = ds.v || 'all';
      UI.shelfScroll = 0;
      renderShelf();
      return;
    }
    if (act === 'back') { goShelf(); return; }
    if (act === 'prev') { turn(-1); return; }
    if (act === 'next') { turn(1); return; }
    if (act === 'toc') { toggleDrawer('toc'); return; }
    if (act === 'settings') { toggleDrawer('settings'); return; }
    if (act === 'chat') { toggleDrawer('chat'); return; }
    if (act === 'tools-toggle') { toggleTools(); return; }
    if (act === 'bookmark') { toggleBookmark(); return; }
    if (act === 'settings-tab') {
      UI.settingsTab = ds.v === 'together' ? 'together' : 'read';
      renderDrawer();
      return;
    }
    if (act === 'toc-tab') {
      UI.tocTab = (ds.v === 'bookmarks' || ds.v === 'notes') ? ds.v : 'chapters';
      updateTocDyn();
      return;
    }
    if (act === 'jump') {
      const ch = Number(ds.ch);
      if (!isNaN(ch)) {
        closeDrawer();
        openChapter(ch, { ratio: 0 });
        updateReaderChrome();
      }
      return;
    }
    if (act === 'bm-jump') { jumpBookmark(ds.id); return; }
    if (act === 'bm-note') { addNoteHere(); return; }
    if (act === 'bm-export') { exportNotes(); return; }
    if (act === 'search-jump') {
      const ch = Number(ds.ch), ratio = Number(ds.ratio);
      if (!isNaN(ch)) {
        closeDrawer();
        openChapter(ch, { ratio: isNaN(ratio) ? 0 : ratio });
        updateReaderChrome();
      }
      return;
    }
    if (act === 'toc-q-clear') {
      UI.tocQuery = '';
      updateTocDyn();
      const inp = UI.root.querySelector('#rd-toc-q');
      if (inp) { try { inp.value = ''; inp.focus(); } catch (e) {} }
      return;
    }
    if (act === 'toggle-syncchat') {
      changeSetting(function (s) { s.syncChat = !s.syncChat; });
      return;
    }
    if (act === 'bm-del') {
      const book = curBook();
      if (book) {
        book.bookmarks = (book.bookmarks || []).filter(function (x) { return x.id !== ds.id; });
        save();
        renderDrawer();
        updateReaderChrome();
      }
      return;
    }
    if (act === 'invite') {
      if (ds.cid) inviteContact(ds.cid);
      return;
    }
    if (act === 'nudge') { nudgeContact(); return; }
    if (act === 'font-dec') { changeSetting(function (s) { s.fontSize -= 1; }); return; }
    if (act === 'font-inc') { changeSetting(function (s) { s.fontSize += 1; }); return; }
    if (act === 'font-upload') {
      const f = UI.root.querySelector('#rd-font-file');
      if (f) { try { f.click(); } catch (err) {} }
      return;
    }
    if (act === 'font-use') { useFont(ds.id || ''); return; }
    if (act === 'font-del') { deleteFont(ds.id || ''); return; }
    if (act === 'set-line') { changeSetting(function (s) { s.lineHeight = Number(ds.v) || 1.9; }); return; }
    if (act === 'set-theme') { changeSetting(function (s) { s.theme = ds.v || 'paper'; }); return; }
    if (act === 'set-width') { changeSetting(function (s) { s.width = ds.v === 'wide' ? 'wide' : 'normal'; }); return; }
    if (act === 'settings-reset') { changeSetting(function (s) { Object.assign(s, clone(R.DEFAULT_SETTINGS)); }); toast('已恢复默认阅读设置'); return; }
  }
  function onRootInput(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'rd-chat-in') { UI.draft = t.value; return; }
    if (t.id === 'rd-toc-q') {
      UI.tocQuery = t.value;
      updateTocDyn();
      return;
    }
    const rg = t.closest ? t.closest('[data-rd-range]') : null;
    if (rg) {
      const key = rg.getAttribute('data-rd-range');
      if (key === 'acceptPct' || key === 'activePct' || key === 'replyPct' || key === 'msgGap') {
        DB.settings[key] = Number(rg.value);
        DB.settings = R.normSettings(DB.settings);
        save();
        const out = rg.parentNode && rg.parentNode.querySelector('.rd-range-val');
        if (out) out.textContent = String(DB.settings[key]) + (rg.getAttribute('data-rd-unit') || '');
      }
    }
  }
  function onRootChange(e) {
    if (e.target && e.target.id === 'rd-progress') {
      seekGlobalPct(Number(e.target.value) / 1000);
      return;
    }
    if (e.target && e.target.id === 'rd-file') {
      const files = Array.prototype.slice.call(e.target.files || []);
      try { e.target.value = ''; } catch (err) {}
      importFiles(files);
    } else if (e.target && e.target.id === 'rd-cover-file') {
      const file = (e.target.files || [])[0];
      const id = UI.coverFor;
      try { e.target.value = ''; } catch (err) {}
      if (file && id) uploadCover(id, file);
    } else if (e.target && e.target.id === 'rd-font-file') {
      const files = Array.prototype.slice.call(e.target.files || []);
      try { e.target.value = ''; } catch (err) {}
      uploadFonts(files);
    }
  }
  function onRootSubmit(e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-rd-form') === 'chat') {
      e.preventDefault();
      sendUserMessage();
    }
  }
  function onKeyDown(e) {
    if (!alive() || UI.view !== 'reader') return;
    if (e.key === 'Escape') {
      if (UI.drawer) { e.preventDefault(); closeDrawer(); }
      return;
    }
    const t = e.target;
    const tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || (t && t.isContentEditable)) return;
    if (UI.drawer) return;
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); turn(-1); }
    else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); turn(1); }
  }
  function onDragOver(e) {
    if (!alive() || UI.view !== 'shelf') return;
    if (!e.dataTransfer) return;
    e.preventDefault();
    try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
    UI.root._rdDrag = true;
    updateRootDragClass();
  }
  function onDragLeave(e) {
    if (!UI.root) return;
    if (e.relatedTarget && UI.root.contains && UI.root.contains(e.relatedTarget)) return;
    UI.root._rdDrag = false;
    updateRootDragClass();
  }
  function onDrop(e) {
    if (!UI.root) return;
    if (UI.view !== 'shelf') return;
    e.preventDefault();
    UI.root._rdDrag = false;
    updateRootDragClass();
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) importFiles(files);
  }

  /* ---------------- 后台到点处理：不打开阅读也处理邀请 / 书里回信 ----------------
     以前 tickInvites 只挂在面板内的 500ms 定时器里，回复用面板内存 setTimeout；
     一关阅读就停、刷新就丢。这里按到期时间挂常驻调度器，回前台 / 切回来立即补算。 */
  let rdBgTimer = 0;
  function readingNextDue() {
    if (!DB || readingAppOff()) return 0;
    let due = 0;
    const take = function (t) {
      t = Number(t) || 0;
      if (t > 0 && (!due || t < due)) due = t;
    };
    (DB.books || []).forEach(function (book) {
      (book.readers || []).forEach(function (r) {
        if (r && r.state === 'pending' && r.due) take(r.due);
      });
    });
    Object.keys(DB.pending || {}).forEach(function (bid) {
      const arr = DB.pending[bid];
      if (Array.isArray(arr)) arr.forEach(function (p) { if (p && p.due) take(p.due); });
    });
    /* 当前在读书的主动消息也按 nextMsgAt 排期；关掉阅读面板也继续 */
    const cur = bookById(DB.currentId);
    if (cur && acceptedReaders(cur).length && R.clamp(Number(DB.settings.activePct), 0, 100) > 0 && cur.nextMsgAt > 0) {
      take(cur.nextMsgAt);
    }
    return due;
  }
  function scheduleReadingBg(soon) {
    if (rdBgTimer) { clearTimeout(rdBgTimer); rdBgTimer = 0; }
    if (!DB && !alive()) { try { load(); } catch (e) {} }
    if (!DB) return;
    const due = readingNextDue();
    if (!due) return;
    const now = Date.now();
    let wait = Math.max(120, due - now);
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 120);
    rdBgTimer = setTimeout(function () {
      rdBgTimer = 0;
      readingBgRun();
    }, wait);
  }
  function readingBgRun() {
    if (!H || readingAppOff()) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('reading', readingBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleReadingBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    readingBgRunLocked();
  }
  function readingBgRunLocked() {
    if (!alive()) { DB = null; load(); }
    if (!DB) return;
    const now = Date.now();
    let changed = false;
    /* 先处理邀请（可能新同意一起看），再落到期回信 */
    try { tickInvites(); } catch (e) {}
    const map = DB.pending || {};
    Object.keys(map).forEach(function (bid) {
      const book = bookById(bid);
      if (!book) { delete map[bid]; changed = true; return; }
      const arr = Array.isArray(map[bid]) ? map[bid] : [];
      const due = [];
      const rest = [];
      arr.forEach(function (p) {
        if (!p) return;
        if ((Number(p.due) || 0) <= now) due.push(p);
        else rest.push(p);
      });
      if (!due.length) return;
      due.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      due.forEach(function (p) {
        /* 回信必须来自刚才收到我消息的那位联系人，且对方仍在一同看书 */
        const target = acceptedReaders(book).filter(function (r) { return r.contactId === p.cid; })[0];
        if (!target) return;
        const line = R.replyLine(p.text || '', book, p.chTitle || '', Math.random());
        sendContactMessage(book, p.cid, line, { reply: true, at: Math.max(0, Math.min(now, Number(p.due) || now)) });
      });
      if (rest.length) map[bid] = rest; else delete map[bid];
      changed = true;
    });
    const cur = bookById(DB.currentId);
    if (cur) {
      const uiMode = !!(alive() && UI.view === 'reader' && UI.bookId === cur.id);
      if (tickBookMessages(cur, now, uiMode)) changed = true;
    }
    if (changed) save();
    scheduleReadingBg();
  }
  function readingBgKick() {
    if (typeof window === 'undefined' || !H) return;
    try {
      if (!alive()) { DB = null; load(); }
      readingBgRun();
    } catch (e) { try { scheduleReadingBg(); } catch (e2) {} }
  }

  /* ---------------- 面板生命周期 ---------------- */
  function startTimers() {
    if (tickTimer) clearInterval(tickTimer);
    if (msgTimer) clearInterval(msgTimer);
    tickTimer = setInterval(function () { if (alive()) tickInvites(); }, 500);
    msgTimer = setInterval(function () { if (alive()) tickMessages(); }, 4000);
  }
  function stopTimers() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; }
    if (msgTimer) { clearInterval(msgTimer); msgTimer = 0; }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
    clearReplyTimers();
  }
  function teardown() {
    if (UI.root) {
      try { captureDraft(); } catch (e) {}
      try { saveProgressNow(); } catch (e) {}
      try { flushReadTime(); } catch (e) {}
    }
    setPanelReading(false);
    UI.readStartAt = 0;
    UI.token++;
    clearToolsTimer();
    if (UI.savedTimer) { clearTimeout(UI.savedTimer); UI.savedTimer = 0; }
    stopTimers();
    disconnectRO();
    revokePdf();
    releaseFontFace();
    UI.fontBusy = false;
    if (UI.root) {
      UI.root.classList.remove('rd-dragging');
      UI.root.onclick = null;
      UI.root.oninput = null;
      UI.root.onchange = null;
      UI.root.onsubmit = null;
      UI.root.ondragover = null;
      UI.root.ondragleave = null;
      UI.root.ondrop = null;
    }
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
    UI.root = null;
    UI.view = 'shelf';
    UI.bookId = '';
    UI.content = null;
    UI.contentEl = null;
    UI.viewport = null;
    UI.drawer = '';
    UI.draft = '';
    UI.nextMsgAt = 0;
    UI.shelfScroll = 0;
    try { scheduleReadingBg(); } catch (e) {}
  }
  function build(root) {
    load();
    teardown();
    UI.root = root;
    UI.token++;
    UI.view = 'shelf';
    UI.importBusy = false;
    UI.drawer = '';
    UI.draft = '';
    UI.nextMsgAt = 0;
    UI.shelfScroll = 0;
    root.onclick = onRootClick;
    root.oninput = onRootInput;
    root.onchange = onRootChange;
    root.onsubmit = onRootSubmit;
    root.ondragover = onDragOver;
    root.ondragleave = onDragLeave;
    root.ondrop = onDrop;
    keyHandler = onKeyDown;
    document.addEventListener('keydown', keyHandler);
    tickInvites();
    startTimers();
    try { scheduleReadingBg(true); } catch (e) {}
    renderShelf();
    try {
      const want = H && H._readingTarget ? String(H._readingTarget) : '';
      if (H) H._readingTarget = '';
      if (want && bookById(want)) openBook(want);
    } catch (e) {}
  }

  window.addEventListener('yanio:panel-close', teardown);
  window.addEventListener('pagehide', function () {
    try { if (UI.root) { saveProgressNow(); flushReadTime(); } } catch (e) {}
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      try { if (UI.root) { saveProgressNow(); flushReadTime(); UI.readStartAt = 0; } } catch (e) {}
    } else if (UI.view === 'reader' && !UI.readStartAt) {
      UI.readStartAt = Date.now();
    }
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    DB = null;
    load();
    if (!alive()) return;
    if (UI.view === 'shelf') renderShelf();
    else { updateReaderChrome(); if (UI.drawer === 'chat') renderDrawer(); }
  });
  window.addEventListener('yanio:contacts-changed', function () {
    if (!alive()) return;
    if (UI.view === 'shelf') renderShelf();
    else if (UI.drawer === 'chat') { captureDraft(); renderDrawer(); }
  });

  H.openReadingBook = function (bookId) {
    try {
      if (!DB) load();
      const id = String(bookId || '');
      if (!id) { if (H.current !== 'reading' && typeof H.openApp === 'function') H.openApp('reading'); return; }
      if (H.current === 'reading' && UI.root && bookById(id)) { openBook(id); return; }
      H._readingTarget = id;
      if (H.current !== 'reading' && typeof H.openApp === 'function') H.openApp('reading');
    } catch (e) {}
  };
  H.markReadingRead = function (bookId) {
    try {
      if (!DB) load();
      const b = bookId ? bookById(String(bookId)) : null;
      if (b && b.unread) { b.unread = 0; save(); }
    } catch (e) {}
  };

  /* 后台调度：脚本预热后就开始跑，不依赖面板打开；回前台 / 切页面立即补算 */
  try { load(); scheduleReadingBg(); } catch (e) {}
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) readingBgKick();
  });
  window.addEventListener('focus', function () { readingBgKick(); });
  window.addEventListener('pageshow', function () { readingBgKick(); });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    try { scheduleReadingBg(true); } catch (err) {}
  });
  window.addEventListener('yanio-state-write', function (e) {
    if (!e || !e.detail || e.detail.key !== KEY) return;
    try { scheduleReadingBg(); } catch (err) {}
  });
  window.addEventListener('yanio:panel-close', function () {
    try { scheduleReadingBg(); } catch (err) {}
  });
  setTimeout(function () { try { readingBgRun(); } catch (e) {} }, 1200);

  H.register('reading', { title: '阅读', build: build });
})();
