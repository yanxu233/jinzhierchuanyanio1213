/* yanio · 梦角的手机：原生桌面页宿主（动态 / 短信 / 通话 / 相册 / 浏览器 / 收藏 / 拍一拍）
   桌面 src/home/{moments,sms,calls,album,browser,favorites,poke}.js 在这个 iframe 里原样运行，
   由这里注入最小 Home 适配：
   - 读写同一份 yanio.glass.home.v1 / yanio.chat.v1，和桌面互通；
   - pov='ta' 声明「当前看的是联系人视角」，原生页据此把左右 / 身份 / 数据源镜像；
   - 桌面那边写盘后通过 storage 事件同步进来，并转成页面已经在听的本地事件。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PHS = Y.phoneAppsShared;
  const HOME_KEY = PHS.HOME_KEY;

  function readHome() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(HOME_KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    ['sms', 'calls', 'moments', 'photos', 'searches'].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    if (!d.profile || typeof d.profile !== 'object') d.profile = {};
    if (!Array.isArray(d.photoCats)) d.photoCats = [];
    if (!d.widgets || typeof d.widgets !== 'object') d.widgets = {};
    return d;
  }
  let S = readHome();

  function saveHome() {
    try { localStorage.setItem(HOME_KEY, JSON.stringify(S)); return true; } catch (e) { return false; }
  }
  /* 原生页（短信 / 动态）追加消息时会调 H.saveFields；只改变更的顶层字段，失败退回整份保存 */
  function saveHomeFields(fields) {
    try {
      if (Array.isArray(fields) && fields.length && window.Y && window.Y.store &&
          typeof window.Y.store.patchJsonFields === 'function') {
        const changes = {};
        fields.forEach(function (k) { changes[k] = S[k]; });
        if (window.Y.store.patchJsonFields(HOME_KEY, changes)) return true;
      }
    } catch (e) {}
    return saveHome();
  }
  /* 桌面应用中心卸载状态：手机 iframe 没载入 appcenter.js，直接读同一份 yanio.appcenter.v1 */
  function appInstalled(id) {
    if (!id) return true;
    try {
      const raw = localStorage.getItem('yanio.appcenter.v1');
      if (!raw) return true;
      const doc = JSON.parse(raw);
      return !(doc && doc.removed && doc.removed[id]);
    } catch (e) { return true; }
  }

  function phoneData() {
    try {
      const p = PHS.chatProfile();
      const d = Y.phoneData && Y.phoneData.ensure ? Y.phoneData.ensure(p) : (Y.phoneData && Y.phoneData.get ? Y.phoneData.get() : null);
      return d || null;
    } catch (e) {
      try { return Y.phoneData && Y.phoneData.get ? Y.phoneData.get() : null; } catch (e2) { return null; }
    }
  }
  function toast(msg) { try { U.toast(msg); } catch (e) {} }

  function threadSnap(home) {
    const out = {};
    (home.sms || []).forEach(function (t) {
      if (!t || !t.id) return;
      const msgs = Array.isArray(t.msgs) ? t.msgs : [];
      const lm = msgs[msgs.length - 1];
      const kind = lm ? (lm.kind || '') : '';
      const img = lm ? String(lm.img || lm.src || '').trim() : '';
      out[t.id] = {
        name: t.name || '',
        lastKey: lm ? [lm.at || 0, lm.from || '', kind, lm.sticker ? 1 : 0, String(lm.text || '').slice(0, 20), img.slice(0, 48), msgs.length].join('|') : '',
        text: lm ? (lm.text || '') : '',
        at: lm ? (lm.at || 0) : 0,
        from: lm ? (lm.from || '') : '',
        kind: kind,
        sticker: lm && lm.sticker ? 1 : 0,
        img: img
      };
    });
    return out;
  }
  let snap = threadSnap(S);

  /* 手机里切换了要查看的联系人：清掉相册 / 通话缓存，重载当前联系人的手机数据 */
  let hostPhoneCid = '';
  function activePhoneCid() {
    try { const p = PHS.chatProfile() || {}; return String(p.id || 'ta'); } catch (e) { return 'ta'; }
  }
  hostPhoneCid = activePhoneCid();
  function onContactSwitch() {
    albumState = null;
    callsState = null;
    try { if (Y.chat && Y.chat.reload) Y.chat.reload(); } catch (e) {}
    try { if (Y.phoneData && Y.phoneData.reload) Y.phoneData.reload(PHS.chatProfile()); } catch (e) {}
    hostPhoneCid = activePhoneCid();
    try { window.dispatchEvent(new CustomEvent('yanio:social', { detail: { at: Date.now() } })); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:contacts-changed', {})); } catch (e) {}
  }
  window.addEventListener('yanio:contact-switched', onContactSwitch);
  /* 父页 / 聊天 iframe 切换当前联系人时，本 iframe 只收到存储同步事件：
     这里也要识别联系人变了并先清缓存 / 换 phoneData，否则旧相册 / 旧通话会被写进新联系人的手机 */
  function syncHostPhoneOnStorage(e) {
    if (!e || (e.key !== 'yanio.chat.v1' && e.key !== 'yanio.contacts.v1')) return;
    const next = activePhoneCid();
    if (!next) return;
    if (hostPhoneCid && next !== hostPhoneCid) onContactSwitch();
    else hostPhoneCid = next;
  }

  /* 桌面 / 聊天 iframe 改盘：同步 S，并通知动态 / 短信 / 拍一拍就地刷新 */
  window.addEventListener('storage', function (e) {
    syncHostPhoneOnStorage(e);
    if (e && e.key === HOME_KEY) albumState = null;
    if (e && typeof e.key === 'string' && (e.key.indexOf('yanio.phone.v1.') === 0 || e.key.indexOf('yanio.phone.shots.v1.') === 0)) {
      if (e.key.indexOf('yanio.phone.v1.') === 0) {
        try { if (Y.phoneData && Y.phoneData.reload) Y.phoneData.reload(PHS.chatProfile()); } catch (err) {}
      }
      albumState = null;
      callsState = null;
    }
    if (!e || e.key !== HOME_KEY || !e.newValue) return;
    S = readHome();
    const prev = snap;
    snap = threadSnap(S);
    try { window.dispatchEvent(new CustomEvent('yanio:social', { detail: { at: Date.now() } })); } catch (err) {}
    try { window.dispatchEvent(new CustomEvent('yanio:contacts-changed', {})); } catch (err) {}
    Object.keys(snap).forEach(function (id) {
      const cur = snap[id], old = prev[id];
      if (cur && cur.from === 'them' && cur.lastKey !== (old && old.lastKey)) {
        try {
          window.dispatchEvent(new CustomEvent('yanio:contact-message', {
            detail: { id: id, name: cur.name, text: cur.text, at: cur.at, kind: cur.kind, sticker: cur.sticker, img: cur.img }
          }));
        } catch (err) {}
      }
    });
  });

  function mediaSrc(p) {
    if (!p) return '';
    let src = typeof p === 'string' ? p : String(p.src || p.ref || '');
    if (src.indexOf('mref:') === 0) {
      try { src = (Y.store.media && Y.store.media.src(src)) || ''; } catch (e) { src = ''; }
    }
    if (src && !/^(data:|blob:|https?:|\/|#)/i.test(src)) return '../../' + src.replace(/^\.\//, '');
    return src;
  }

  function contact(ctx, cid) {
    const p = PHS.chatProfile() || {};
    const v = (Y.store && Y.store.identity && Y.store.identity.get) ? Y.store.identity.get(ctx || 'sms') : null;
    const C = Y.contacts;
    let id = String((C && (cid || C.activeId())) || p.id || 'ta');
    let entry = C && C.get ? C.get(id) : null;
    if (!entry && C) { entry = C.active(); if (entry) id = entry.id; }
    let name = '';
    if (C && C.name) { try { name = C.name(id, ctx || 'sms'); } catch (e) {} }
    if (!name) name = String((v && v.peer) || p.name || '联系人').trim() || '联系人';
    const me = String((v && v.me) || p.me || '用户').trim() || '用户';
    const num = entry && entry.number ? String(entry.number) : '520';
    return { id: id, name: name, me: me, digits: num, number: num };
  }

  function ensureContactThread(wantId) {
    const c = contact('sms', wantId);
    if (!c || !c.id) return null;
    const id = 'sms-' + c.id;
    let t = S.sms.filter(function (x) { return x && x.id === id && x.ch !== 'dm'; })[0];
    if (!t) {
      t = { id: id, ch: 'sms', name: c.name, msgs: [] };
      S.sms.unshift(t);
      snap = threadSnap(S);
      saveHome();
    }
    return t;
  }

  function ensureDmThread(wantId) {
    const c = contact('moments', wantId);
    if (!c || !c.id) return null;
    const id = 'dm-' + c.id;
    let t = S.sms.filter(function (x) { return x && x.id === id; })[0];
    if (!t) {
      t = { id: id, ch: 'dm', name: c.name, msgs: [] };
      S.sms.unshift(t);
      snap = threadSnap(S);
      saveHome();
    }
    return t;
  }

  /* ---------------- 联系人视角身份（通讯录 / 通话） ----------------
     存储里的 me 是用户、peer 是联系人；在联系人手机里看，当前机主（me）是联系人、对面（peer）是用户。
     原生 calls.js 通过 H.identity 读写，这里在入口处对调一次，存储字段口径保持不变。 */
  function mapWho(who) { return who === 'me' ? 'peer' : (who === 'peer' ? 'me' : who); }
  function swapIdent(v) {
    if (!v || typeof v !== 'object') return v;
    const out = {};
    Object.keys(v).forEach(function (k) { out[k] = v[k]; });
    out.me = v.peer;
    out.peer = v.me;
    out.meAvatar = v.peerAvatar || '';
    out.peerAvatar = v.meAvatar || '';
    if (v.nickLib && typeof v.nickLib === 'object') {
      out.nickLib = { me: (v.nickLib.peer || []).slice(), peer: (v.nickLib.me || []).slice() };
    }
    if (Array.isArray(v.avaLib)) {
      out.avaLib = v.avaLib.map(function (x) {
        return Object.assign({}, x, { who: x.who === 'me' ? 'peer' : (x.who === 'peer' ? 'me' : x.who) });
      });
    }
    return out;
  }
  function resizeAvatar(file, cb) {
    if (!file) return cb('');
    const reader = new FileReader();
    reader.onerror = function () { cb(''); };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () { cb(''); };
      img.onload = function () {
        try {
          const iw = img.naturalWidth || img.width || 1;
          const ih = img.naturalHeight || img.height || 1;
          const side = Math.min(iw, ih);
          const w = Math.max(1, Math.min(240, side));
          const cv = document.createElement('canvas');
          cv.width = cv.height = w;
          const ctx = cv.getContext('2d');
          if (!ctx) { cb(String(reader.result || '')); return; }
          ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
          let out = '';
          try { out = cv.toDataURL('image/jpeg', 0.85); } catch (e) { out = ''; }
          cb(out || String(reader.result || ''));
        } catch (e) { cb(String(reader.result || '')); }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }
  const rawIdent = Y.store && Y.store.identity;
  const identity = {
    get: function (ctx) {
      try {
        const v = rawIdent && rawIdent.get ? rawIdent.get(ctx || 'chat') : null;
        return swapIdent(v) || { me: '联系人', peer: '用户', meAvatar: '', peerAvatar: '', nickLib: { me: [], peer: [] }, avaLib: [] };
      } catch (e) {
        return { me: '联系人', peer: '用户', meAvatar: '', peerAvatar: '', nickLib: { me: [], peer: [] }, avaLib: [] };
      }
    },
    name: function (which, ctx) {
      const v = identity.get(ctx);
      return (which === 'me' ? v.me : v.peer) || (which === 'me' ? '联系人' : '用户');
    },
    avatar: function (which, ctx) {
      const v = identity.get(ctx);
      return (which === 'me' ? v.meAvatar : v.peerAvatar) || '';
    },
    setName: function (ctx, which, value, remember) {
      if (!rawIdent || typeof rawIdent.setName !== 'function') return false;
      return rawIdent.setName(ctx || 'sms', mapWho(which), value, remember);
    },
    setAvatar: function (ctx, which, data, opts) {
      if (!rawIdent || typeof rawIdent.setAvatar !== 'function') return false;
      return rawIdent.setAvatar(ctx || 'sms', mapWho(which), data, opts);
    },
    uploadFile: function (ctx, which, file, done) {
      resizeAvatar(file, function (data) {
        const ok = data ? identity.setAvatar(ctx || 'sms', which, data) : false;
        if (typeof done === 'function') done(ok);
      });
    }
  };

  /* ---------------- 原生纸卡页共用小件（hero / dropPick） ---------------- */
  function hero(kicker, title, desc) {
    return '<div class="rp-hero"><span class="rp-hero-k">' + U.esc(kicker) + '</span>' +
      '<h3 class="rp-hero-t">' + title + '</h3>' +
      (desc ? '<p class="rp-hero-p">' + desc + '</p>' : '') + '</div>';
  }
  let ddpEl = null;
  function closeDropPick() { if (ddpEl) { ddpEl.remove(); ddpEl = null; } }
  function dropPick(opts) {
    return new Promise(function (resolve) {
      closeDropPick();
      const a = opts && opts.anchor;
      const items = (opts && opts.items) || [];
      if (!a || !a.parentNode || !items.length) { resolve(null); return; }
      const el = document.createElement('div');
      el.className = 'ddp';
      const list = document.createElement('div');
      list.className = 'ddp-list';
      list.innerHTML = items.map(function (it) {
        const on = String(it.value) === String(opts.current);
        return '<button type="button" class="ddp-item' + (on ? ' on' : '') + '" data-ddp-v="' + U.esc(String(it.value)) + '">' +
          '<span>' + U.esc(it.label) + '</span>' + (on ? '<i class="ddp-tick">✓</i>' : '') + '</button>';
      }).join('');
      el.appendChild(list);
      const done = function (v) {
        document.removeEventListener('keydown', onKey, true);
        window.removeEventListener('resize', place);
        el.remove(); ddpEl = null;
        resolve(v);
      };
      const onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      const place = function () {
        const r = a.getBoundingClientRect();
        list.style.minWidth = Math.max(Math.round(r.width), 120) + 'px';
        list.style.visibility = 'hidden';
        el.appendChild(list);
        const lw = list.offsetWidth, lh = list.offsetHeight;
        let x = Math.min(r.left, window.innerWidth - lw - 12);
        let y = r.bottom + 6;
        if (y + lh > window.innerHeight - 12) y = Math.max(12, r.top - lh - 6);
        list.style.left = Math.round(Math.max(12, x)) + 'px';
        list.style.top = Math.round(Math.max(12, y)) + 'px';
        list.style.visibility = '';
      };
      el.addEventListener('click', function (e) {
        const item = e.target.closest('[data-ddp-v]');
        if (item) done(item.dataset.ddpV);
        else if (e.target === el) done(null);
      });
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', place);
      document.body.appendChild(el);
      place();
      ddpEl = el;
    });
  }

  /* ---------------- 相册（联系人手机相册 → 原生 album.js） ---------------- */
  const DEFAULT_ALBUM_CATS = ['日常', '风景', '食物', '有趣的东西', '人物', '截图', '收藏', '隐藏'];
  let albumState = null;
  const artCache = new Map();
  function artOf(art) {
    try {
      const key = art || 1;
      if (artCache.has(key)) return artCache.get(key);
      const raw = (Y.art && Y.art.photo) ? String(Y.art.photo(key) || '') : '';
      if (!raw) return '';
      let out = raw;
      if (raw.indexOf('data:') !== 0) {
        let markup = raw;
        if (!/\bxmlns=/.test(markup)) markup = markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
        out = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
      }
      if (artCache.size > 240) artCache.clear();
      artCache.set(key, out);
      return out;
    } catch (e) { return ''; }
  }
  function albumLoad() {
    const d = phoneData();
    if (!d) {
      albumState = { photos: [], cats: DEFAULT_ALBUM_CATS.slice(), d: null, allSource: {}, shots: [], shotSource: {} };
      return albumState;
    }
    const deleted = Array.isArray(d.albumDeleted) ? d.albumDeleted.slice() : [];
    const catMap = (d.albumCats && typeof d.albumCats === 'object') ? d.albumCats : {};
    const contactId = d.id || PHS.chatProfile().id || 'ta';
    const shotsKey = 'yanio.phone.shots.v1.' + contactId;
    let shots = [];
    try { shots = JSON.parse(localStorage.getItem(shotsKey) || '[]'); if (!Array.isArray(shots)) shots = []; } catch (e) { shots = []; }
    const shotMap = {};
    shots.forEach(function (p) { if (p && p.id) shotMap[p.id] = p; });
    const all = PHS.photosAll(d) || [];
    const seen = {};
    const photos = [];
    const allSource = {};
    all.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = 1;
      let source = 'phone';
      if (shotMap[p.id]) source = 'shot';
      else if (String(p.id).indexOf('chatimg-') === 0) source = 'chat';
      else if (p.uploaded) source = 'material';
      allSource[p.id] = source;
      if (source !== 'phone' && deleted.indexOf(p.id) >= 0) return;
      const origCat = typeof p.album === 'string' ? p.album : '';
      const cat = Object.prototype.hasOwnProperty.call(catMap, p.id) ? String(catMap[p.id] || '') : origCat;
      const refSrc = p.ref || '';
      const rawSrc = p.src || '';
      const displaySrc = refSrc || rawSrc || artOf(p.art);
      photos.push({
        id: p.id,
        src: displaySrc,
        ref: refSrc,
        thumb: p.thumb || '',
        cap: p.name || p.cap || '一张照片',
        name: p.name || p.cap || '',
        note: p.note || '',
        cat: cat,
        at: Number(p.at) || 0,
        kind: p.kind || '',
        like: p.like || 0,
        hidden: p.hidden || 0,
        fromCard: p.fromCard || 0,
        art: p.art || 0,
        _source: source,
        _orig: Object.assign({}, p),
        _origCat: origCat
      });
    });
    /* photoCats 一旦写过就以它为准：删掉的默认分类不能每次进相册又被补回来 */
    const cats = Array.isArray(d.photoCats) ? [] : DEFAULT_ALBUM_CATS.slice();
    function addCat(c) { if (c && cats.indexOf(c) < 0 && c !== '最近照片') cats.push(c); }
    if (Array.isArray(d.photoCats)) d.photoCats.forEach(addCat);
    photos.forEach(function (p) { addCat(p.cat); });
    albumState = { photos: photos, cats: cats, d: d, allSource: allSource, shotsKey: shotsKey, shots: shots, shotMap: shotMap };
    return albumState;
  }
  function albumStateEnsure() { return albumState || albumLoad(); }
  function albumPersist() {
    const st = albumStateEnsure();
    const d = phoneData();
    if (!d) return false;
    const alive = {};
    const nextPhone = [];
    const nextCatsMap = {};
    const prevOrig = {};
    if (Array.isArray(d.photos)) d.photos.forEach(function (p) { if (p && p.id) prevOrig[p.id] = p; });
    st.photos.forEach(function (p) {
      if (!p || !p.id) return;
      alive[p.id] = 1;
      const derived = p._source && p._source !== 'phone';
      if (derived) {
        if (p.cat !== p._origCat) nextCatsMap[p.id] = p.cat || '';
        return;
      }
      let o = prevOrig[p.id];
      if (!o) o = { id: p.id, note: p.note || '', at: Number(p.at) || Date.now() };
      o.album = p.cat || '';
      o.name = p.cap || p.name || '一张照片';
      if (!o.note && p.note) o.note = p.note;
      o.at = Number(p.at) || o.at || Date.now();
      if (p.thumb) o.thumb = p.thumb;
      if (!p._orig) {
        // 原生相册里新加 / 滤镜 / 裁切 / 链接导入生成的新照片
        const src = String(p.src || '');
        if (p.thumb) o.thumb = p.thumb;
        if (src.indexOf('mref:') === 0) { o.ref = src; o.src = ''; }
        else if (/^data:image\/svg\+xml/i.test(src) && p.art) { o.art = p.art; o.ref = ''; o.src = ''; }
        else { o.src = src; o.ref = ''; }
      }
      p._orig = o;
      nextPhone.push(o);
    });
    // 派生图（字卡图 / 聊天图 / 截图）删除记录：只保留当前仍存在、且不在相册里的派生图 id
    const nextDeleted = [];
    function markDeleted(id) {
      if (!id || nextDeleted.indexOf(id) >= 0) return;
      if (!st.allSource[id] || st.allSource[id] === 'phone') return; // 源已不存在 / 本身是手机照片：清掉旧记录
      if (!alive[id]) nextDeleted.push(id);
    }
    const prevDeleted = Array.isArray(d.albumDeleted) ? d.albumDeleted : [];
    prevDeleted.forEach(markDeleted);
    Object.keys(st.allSource || {}).forEach(markDeleted);
    // 截图单独存在 yanio.phone.shots.v1.<id>
    if (Array.isArray(st.shots)) {
      let changed = false;
      const nextShots = [];
      st.shots.forEach(function (sp) {
        if (!sp || !sp.id) return;
        if (!alive[sp.id]) { changed = true; return; }
        const hit = st.photos.filter(function (x) { return x && x.id === sp.id; })[0];
        if (hit) {
          const nextAlbum = hit.cat || '截图';
          if ((sp.album || '截图') !== nextAlbum) { sp.album = nextAlbum; changed = true; }
          if (hit.thumb && sp.thumb !== hit.thumb) { sp.thumb = hit.thumb; changed = true; }
        }
        nextShots.push(sp);
      });
      if (changed) {
        try { localStorage.setItem(st.shotsKey, JSON.stringify(nextShots)); } catch (e) {}
      }
    }
    d.photos = nextPhone;
    d.photoCats = st.cats.slice();
    d.albumDeleted = nextDeleted;
    d.albumCats = nextCatsMap;
    let saved = true;
    try { saved = Y.phoneData.save() !== false; } catch (e) { saved = false; }
    st.d = d;
    st.allSource = {};
    st.photos.forEach(function (p) { if (p && p.id) st.allSource[p.id] = p._source || 'phone'; });
    albumState = null;
    return saved;
  }
  const povAlbum = {
    photos: function () { return albumStateEnsure().photos; },
    setPhotos: function (arr) {
      const st = albumStateEnsure();
      st.photos = Array.isArray(arr) ? arr : [];
      st.photos.forEach(function (p) { if (p && !p._source) p._source = 'phone'; });
    },
    cats: function () { return albumStateEnsure().cats; },
    setCats: function (arr) {
      const st = albumStateEnsure();
      st.cats = Array.isArray(arr) ? arr.slice() : [];
    },
    save: function () { return albumPersist(); },
    addCard: function () {
      const st = albumStateEnsure();
      const d = phoneData();
      if (!d) return '';
      const catsPick = ['日常', '风景', '食物', '有趣的东西', '人物'];
      const cat = catsPick[U.randInt(0, catsPick.length - 1)];
      let item = null;
      try {
        const M = Y.materials;
        const pool = M && M.pool ? (M.pool(d.id, 'photos.' + cat) || []) : [];
        if (pool.length) item = pool[U.randInt(0, pool.length - 1)];
      } catch (e) {}
      const name = item ? (item.text || item.title || '一张照片') : '一张照片';
      const raw = item && item.src ? String(item.src) : '';
      const id = U.uid('ph');
      const art = U.hash(name + Date.now()) % 997;
      const ref = raw.indexOf('mref:') === 0 ? raw : '';
      const src = raw && raw.indexOf('mref:') !== 0 ? raw : '';
      st.photos.unshift({
        id: id, src: ref || src || artOf(art), ref: ref, cap: name, name: name,
        note: '从字卡里抽到的', cat: cat, at: Date.now(), kind: '', like: 0, hidden: 0,
        fromCard: 1, art: art, _source: 'phone', _orig: null, _origCat: cat
      });
      albumPersist();
      return cat;
    },
    forward: function (p) {
      if (!p) return;
      const raw = String(p.ref || p.src || '');
      if (!raw) { toast('这张图还没准备好，稍等一下'); return; }
      const push = function (ref) {
        try {
          Y.chat.push({
            from: 'ta', kind: 'pic', img: ref,
            text: p.cap && p.cap !== '一张照片' ? p.cap : '这张发给你', fav: false, taFav: 0,
            viaPhone: 1, viaSender: 'user'
          });
          toast('已发到聊天 · 在聊天里能存进你的相册');
        } catch (e) {}
      };
      const M = Y.store && Y.store.media;
      if (raw.indexOf('mref:') === 0) push(raw);
      else if (/^data:/.test(raw) && M && M.put) {
        M.put('ph-' + U.uid('x'), raw).then(function (ref) { push(ref || raw); }, function () { push(raw); });
      } else push(raw);
    },
    saveToMy: function (p) {
      if (!p) return;
      const raw = String(p.ref || p.src || '');
      if (!raw) { toast('这张图还没准备好，稍等一下'); return; }
      const M = Y.store && Y.store.media;
      const commit = function (stored) {
        const home = readHome();
        if (!Array.isArray(home.photos)) home.photos = [];
        const dup = home.photos.some(function (x) { return x && (x.src === stored || x.ref === stored); });
        if (dup) { toast('你的相册里已经有这张了'); return; }
        const made = {
          id: U.uid('p'), src: stored,
          cap: p.cap && p.cap !== '一张照片' ? p.cap : '从 TA 手机存的',
          cat: '', at: Date.now()
        };
        if (p.thumb && M && M.isRef && M.isRef(p.thumb)) made.thumb = p.thumb;
        home.photos.unshift(made);
        S = home;
        if (!saveHome()) { toast('空间不够，没存成功'); return; }
        toast('已存进你的桌面相册');
      };
      if (raw.indexOf('mref:') === 0) commit(raw);
      else if (/^data:/.test(raw) && M && M.put) {
        M.put('ph-' + U.uid('x'), raw).then(function (ref) { commit(ref || raw); }, function () { commit(raw); });
      } else commit(raw);
    },
    download: function (p) {
      if (!p) return;
      const raw = String(p.ref || p.src || '');
      if (!raw) { toast('这张图还没准备好，稍等一下'); return; }
      const save = function (dataUrl) {
        const name = String(p.cap || p.name || '照片').replace(/[\\/:*?"<>|]/g, '').slice(0, 24) || '照片';
        const ext = dataUrl.slice(0, 30).indexOf('svg') >= 0 ? 'svg' : (dataUrl.slice(0, 22).indexOf('png') >= 0 ? 'png' : 'jpg');
        try {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = name + '.' + ext;
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast('已开始保存图片');
        } catch (e) { toast('这个浏览器不让直接下载'); }
      };
      if (raw.indexOf('mref:') === 0) {
        const M = Y.store && Y.store.media;
        const read = M && M.getRaw ? M.getRaw(M.nameFrom(raw)) : Promise.resolve(M && M.src ? M.src(raw) : '');
        Promise.resolve(read).then(function (v) { if (v) save(v); else toast('这张图还没准备好，稍等一下'); }, function () { toast('这张图还没准备好，稍等一下'); });
      } else save(raw);
    }
  };

  /* ---------------- 联系人的手机相册（给动态「我 → 媒体」等原生页用） ---------------- */
  function povPhotos() {
    return albumStateEnsure().photos.slice();
  }

  /* ---------------- 动态搜索记录：读写联系人手机里的搜索记录 ---------------- */
  function povSearchStrings() {
    const d = phoneData();
    const list = d && Array.isArray(d.search) ? d.search.slice() : [];
    return list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); })
      .map(function (x) { return String((x && x.q) || '').trim(); })
      .filter(Boolean).slice(0, 12);
  }
  function povSearchAdd(q) {
    const v = String(q || '').trim().slice(0, 60);
    if (!v) return;
    const d = phoneData();
    if (!d) return;
    if (!Array.isArray(d.search)) d.search = [];
    d.search.unshift({ id: U.uid('se'), cat: '动态', q: v, note: '在动态里搜了一下', at: Date.now(), src: '' });
    if (d.search.length > Y.config.cap.search) d.search.length = Y.config.cap.search;
    try { Y.phoneData.save(); } catch (e) {}
  }
  function povSearchClear() {
    const d = phoneData();
    if (!d) return;
    d.search = [];
    try { Y.phoneData.save(); } catch (e) {}
  }
  function povSearchRemove(q) {
    const d = phoneData();
    if (!d || !Array.isArray(d.search)) return;
    const v = String(q || '').trim();
    if (!v) return;
    const i = d.search.findIndex(function (x) { return x && String(x.q || '').trim() === v; });
    if (i >= 0) {
      d.search.splice(i, 1);
      try { Y.phoneData.save(); } catch (e) {}
    }
  }

  /* ---------------- 浏览器：联系人手机里的搜索记录 ---------------- */
  function povBrowserList() {
    const d = phoneData();
    const list = d && Array.isArray(d.search) ? d.search.slice() : [];
    return list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (x) {
      return {
        id: x.id || ('se-' + x.at),
        q: String(x.q || '').trim(),
        cat: String(x.cat || '网页'),
        note: String(x.note || ''),
        at: Number(x.at) || 0
      };
    }).filter(function (x) { return x.q; });
  }
  function povBrowserAdd(q) {
    const v = String(q || '').trim().slice(0, 60);
    if (!v) return null;
    const d = phoneData();
    if (!d) return null;
    if (!Array.isArray(d.search)) d.search = [];
    const rec = { id: U.uid('se'), cat: '搜索', q: v, note: '刚搜了一下', at: Date.now(), src: '' };
    d.search.unshift(rec);
    if (d.search.length > Y.config.cap.search) d.search.length = Y.config.cap.search;
    try { Y.phoneData.save(); } catch (e) {}
    return { id: rec.id, q: rec.q, cat: rec.cat, note: rec.note, at: rec.at };
  }

  /* ---------------- 通话：联系人手机的通话记录适配 ----------------
     d.calls 是 TA 手机自己的记录；桌面上用户拨出的电话在 TA 手机里是「用户打来的」。
     原生 calls.js 在联系人视角下通过 H.povCalls() 读写这一份列表。 */
  let callsState = null;
  function normCall(c, source) {
    const id = c.id || ((source === 'home' ? 'hc-' : 'pc-') + (c.at || Date.now()));
    const sec = Math.max(0, Number(c.sec) || 0);
    let type = 'in';
    if (source === 'home') type = sec > 0 ? 'in' : 'miss';
    else type = (c.type === 'miss' || c.type === 'missed') ? 'miss' : (c.type === 'out' ? 'out' : 'in');
    /* 联系人视角：桌面来源的记录里 me=用户、ta=梦角；在 TA 手机里机主是梦角、对面是用户，
       所以把说话人按视角对调（气泡类型由 dur/text 判断，不绑死 from==='me'） */
    const transcript = Array.isArray(c.transcript) ? c.transcript.map(function (x) {
      const y = Object.assign({}, x);
      if (source === 'home') {
        if (y.from === 'me') y.from = 'ta';
        else if (y.from === 'ta') y.from = 'me';
      }
      return y;
    }) : [];
    return {
      id: id,
      name: source === 'home' ? povCallName() : (c.name || PHS.meName()),
      type: type,
      at: Number(c.at) || 0,
      sec: sec,
      mode: c.mode === 'video' ? 'video' : 'voice',
      cost: Math.max(0, Number(c.cost) || 0),
      transcript: transcript
    };
  }
  function povCallsInit() {
    const d = phoneData();
    const hidden = d && Array.isArray(d.callsHidden) ? d.callsHidden.slice() : [];
    const list = [];
    const seen = {};
    const phoneIds = {};
    (d && Array.isArray(d.calls) ? d.calls : []).forEach(function (c) {
      if (!c || !c.at) return;
      const rec = normCall(c, 'phone');
      if (seen[rec.id]) return;
      seen[rec.id] = 1;
      phoneIds[rec.id] = 1;
      list.push(rec);
    });
    const homeIds = {};
    (PHS.homeCalls() || []).forEach(function (c) {
      if (!c || !c.at) return;
      const rec = normCall(c, 'home');
      if (hidden.indexOf(rec.id) >= 0 || seen[rec.id]) return;
      seen[rec.id] = 1;
      homeIds[rec.id] = 1;
      list.push(rec);
    });
    list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    callsState = { list: list, d: d, phoneIds: phoneIds, homeIds: homeIds, hiddenInit: hidden };
    return callsState;
  }
  function povCalls() {
    const st = callsState || povCallsInit();
    return st.list;
  }
  function povCallsRefresh() {
    callsState = null;
  }
  /* 联系人手机视角里的「用户」昵称：优先读通讯录（短信）那套身份，别再回退成聊天旧名 */
  function povCallName() {
    try {
      const c = contact('sms');
      if (c && c.me) return String(c.me).trim() || PHS.meName();
    } catch (e) {}
    return PHS.meName();
  }
  /* 外部改了数据后丢掉合并缓存，下次读取重新并表 */
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    if (e.key === HOME_KEY || String(e.key).indexOf('yanio.phone.v1.') === 0) callsState = null;
  });
  function povAlbumRefresh() {
    albumState = null;
  }
  /* 联系人手机里打给用户的电话：同步写进用户桌面的通话记录（呼入）。
     使用同一个通话 id，联系人手机并表时按 id 去重，不会变成两条。 */
  function povAddHomeCall(rec) {
    if (!rec || !rec.id) return false;
    try {
      S = readHome();
      if (!Array.isArray(S.calls)) S.calls = [];
      if (S.calls.some(function (x) { return x && String(x.id) === String(rec.id); })) return false;
      S.calls.unshift(rec);
      if (S.calls.length > 200) S.calls.length = 200;
      return saveHome();
    } catch (e) { return false; }
  }
  function povSaveCalls() {
    const st = callsState;
    if (!st) return;
    const d = phoneData();
    if (!d) return;
    const alive = {};
    st.list.forEach(function (x) { if (x && x.id) alive[x.id] = 1; });
    const nextHidden = [];
    st.hiddenInit.forEach(function (id) { if (!alive[id] && nextHidden.indexOf(id) < 0) nextHidden.push(id); });
    Object.keys(st.homeIds).forEach(function (id) {
      if (!alive[id] && nextHidden.indexOf(id) < 0) nextHidden.push(id);
    });
    const nextCalls = [];
    st.list.forEach(function (rec) {
      if (!rec || !rec.id) return;
      if (st.homeIds[rec.id]) return; // 桌面那条通话记录保留在桌面，不在 TA 手机上复制
      nextCalls.push({
        id: rec.id, name: rec.name, type: rec.type, at: rec.at, sec: rec.sec,
        mode: rec.mode, cost: rec.cost, transcript: Array.isArray(rec.transcript) ? rec.transcript : []
      });
    });
    d.calls = nextCalls;
    d.callsHidden = nextHidden;
    try { Y.phoneData.save(); } catch (e) {}
    st.d = d;
    st.phoneIds = {};
    nextCalls.forEach(function (c) { st.phoneIds[c.id] = 1; });
  }

  /* ---------------- 转发到聊天（联系人视角：从 TA 手机出发，viaPhone 标记） ---------------- */
  function forwardToChat(item, source) {
    if (!item) return false;
    if (typeof item === 'string') item = { kind: 'text', text: item };
    if (typeof item !== 'object') return false;
    let kind = String(item.kind || 'text');
    const text = String(item.text == null ? '' : item.text).trim();
    const img = String(item.img || item.src || '').trim();
    const url = String(item.url || '').trim();
    if (kind === 'gif' || kind === 'pic') kind = 'image';
    let m = null;
    if (kind === 'image' || kind === 'sticker') {
      if (img) {
        m = { kind: 'image', img: img, text: '' };
        if (item.sticker || kind === 'sticker' || (item.from === 'them' && item.src && !item.img)) m.sticker = 1;
      } else if (kind === 'sticker' && text) m = { kind: 'sticker', text: text };
    } else if (kind === 'voice') {
      m = { kind: 'voice', dur: Math.max(1, Number(item.dur) || 4), audio: String(item.audio || item.src || ''), text: '' };
    } else if (kind === 'card') {
      const t = text || (item.card && item.card.quote) || url;
      if (t) m = { kind: 'text', text: '【转发 · ' + (source || '消息') + '】 ' + t };
    } else if (kind === 'emoji') {
      if (text) { m = { kind: 'emoji', text: text }; if (item.big) m.big = 1; }
    } else if (text) {
      m = { kind: 'text', text: '【转发 · ' + (source || '消息') + '】 ' + text };
    }
    if (!m) return false;
    let d = null;
    try { d = Y.store && Y.store.chat ? Y.store.chat() : null; } catch (e) {}
    if (!d || typeof d !== 'object') d = { v: 1, profile: {}, messages: [], meta: {} };
    if (!Array.isArray(d.messages)) d.messages = [];
    d.messages.push(Object.assign({
      id: U.uid('fwd-'), from: 'ta', at: Date.now(), fwd: source || '消息', viaPhone: 1
    }, m));
    try {
      if (Y.store && Y.store.saveChat) return !!Y.store.saveChat(d);
      localStorage.setItem('yanio.chat.v1', JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }

  /* 手机 TA 视角转发：优先交给桌面层的 forwardNative 落六个聊天框（带 viaPhone / 联系人视角），
     拿不到时退回只转回聊天 */
  function rootForwardHome() {
    try {
      const p = window.parent;
      if (p && p !== window && p.Home && p.Home !== Home && typeof p.Home.forwardNative === 'function') return p.Home;
    } catch (e) {}
    return null;
  }
  function forwardNative(item, source, opts) {
    const root = rootForwardHome();
    if (root) {
      try { return !!root.forwardNative(item, source, Object.assign({}, opts || {}, { who: 'ta', viaPhone: true })); } catch (e) {}
    }
    return forwardToChat(item, source);
  }
  function forwardNativeMany(items, source, opts) {
    const list = Array.isArray(items) ? items : [items];
    const root = rootForwardHome();
    if (root) {
      try { return Number(root.forwardNativeMany(list, source, Object.assign({}, opts || {}, { who: 'ta', viaPhone: true }))) || 0; } catch (e) {}
    }
    let n = 0;
    list.forEach(function (it) { if (forwardToChat(it, source)) n++; });
    return n;
  }

  const apps = {};
  const Home = {
    pov: 'ta',
    current: '',
    panel: null,
    panelBody: null,
    overlayRoot: document.getElementById('phone-body') || document.body,
    $: function (sel, el) { return (el || document).querySelector(sel); },
    esc: U.esc,
    uid: U.uid,
    hm: U.hm,
    pad: function (n) { return String(n).padStart(2, '0'); },
    dayLabel: function (ts) {
      const d = new Date(Number(ts) || Date.now());
      const n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
      if (d.toDateString() === n.toDateString()) return '今天 ' + U.hm(ts);
      if (d.toDateString() === y.toDateString()) return '昨天 ' + U.hm(ts);
      return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    },
    save: saveHome,
    saveFields: saveHomeFields,
    appInstalled: appInstalled,
    util: U,
    photoSrc: mediaSrc,
    contact: contact,
    ensureContactThread: ensureContactThread,
    ensureDmThread: ensureDmThread,
    identity: identity,
    hero: hero,
    dropPick: dropPick,
    closeDropPick: closeDropPick,
    toast: function (msg, ms) { toast(msg); },
    confirm: function (title, text, okLabel) {
      return new Promise(function (resolve) {
        try { U.confirm(title, text, okLabel).then(resolve); } catch (e) { resolve(false); }
      });
    },
    povPhotos: povPhotos,
    povSearchStrings: povSearchStrings,
    povSearchAdd: povSearchAdd,
    povSearchClear: povSearchClear,
    povSearchRemove: povSearchRemove,
    povBrowserList: povBrowserList,
    povBrowserAdd: povBrowserAdd,
    povAlbum: povAlbum,
    povAlbumRefresh: povAlbumRefresh,
    povCalls: povCalls,
    povCallsRefresh: povCallsRefresh,
    povSaveCalls: povSaveCalls,
    povAddHomeCall: povAddHomeCall,
    forwardToChat: forwardToChat,
    forwardNative: forwardNative,
    forwardNativeMany: forwardNativeMany,
    register: function (id, def) { apps[id] = def; },
    openApp: function (id) {
      if (!id) return false;
      if (Y.phoneUI && typeof Y.phoneUI.go === 'function') {
        try { Y.phoneUI.go(id); return true; } catch (e) {}
      }
      return false;
    },
    closePanel: function () {
      try { if (Y.phoneUI && Y.phoneUI.goHome) Y.phoneUI.goHome(); } catch (e) {}
    },
    openPanel: function (id, el) {
      const def = apps[id];
      if (!def || !el) return false;
      if (id === 'album') albumState = null;
      Home.current = id;
      Home.panel = el;
      Home.panelBody = el;
      el.innerHTML = '';
      try { def.build(el); } catch (e) {
        console.error('[yanio] 原生页打开失败', id, e);
        el.innerHTML = '<div class="app-empty"><b>这个页面还没准备好</b></div>';
        return false;
      }
      return true;
    },
    unmount: function () {
      Home.current = '';
      Home.panel = null;
      Home.panelBody = null;
      albumState = null;
      try {
        var par = window.parent && window.parent !== window ? window.parent : null;
        if (par && par.YanioSystem && typeof par.YanioSystem.stopSpeak === 'function') par.YanioSystem.stopSpeak();
      } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('yanio:panel-close')); } catch (e) {}
      try { if (Home.closePoke) Home.closePoke(); } catch (e) {}
      try { if (Home.closeCallLog) Home.closeCallLog(); } catch (e) {}
    }
  };
  Object.defineProperty(Home, 'S', {
    enumerable: true,
    get: function () { return S; },
    set: function (v) { if (v && typeof v === 'object') S = v; }
  });
  /* 相机宿主（cam-host.js）也会用 window.Home 这个名字；
     原生页面在加载时已经闭包住这份对象，这里再留一个明确入口给手机应用。 */
  window.YanioPhoneHome = Home;
  window.Home = Home;
})();
