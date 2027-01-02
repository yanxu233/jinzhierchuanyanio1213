/* yanio · 桌面：动态（黑X / X 风格完整时间线）
   底栏五页：主页 / 搜索 / 通知 / 私信 / 我
   外观：浅色 + 暗黑，偏好存在 yanio.x.ui.v1（仅 UI，不动既有数据键） */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, uid = H.uid, dayLabel = H.dayLabel;
  const RK = (window.Y && window.Y.recordkit) || {};

  const UI_KEY = 'yanio.x.ui.v1';
  /* 联系人手机里直接跑同一份动态页（宿主 src/phone/home-host.js 会标 pov='ta'）：
     当前查看者＝联系人、对面＝用户；只影响视角与读状态，数据字段口径不变。 */
  const POV = !!(H && H.pov === 'ta');

  /* ---------------- 身份 ----------------
     动态及私信这一套由 Y.store.identity 统一解析：
     独立库时读 idViews.moments（含昵称库 / 头像库），共用池时读三处共用的 root；
     yanio.x.ui.v1.name 仍保留同步，老数据（没有 idViews）也会沿用旧动态昵称。
     身份变了（设置面板、聊天设置或 iframe 里的聊天页）就重读一次再渲染。 */
  function readStore(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function identApi() {
    try { return window.Y && window.Y.store && window.Y.store.identity; } catch (e) { return null; }
  }
  function dynamicName() {
    const ui = readStore(UI_KEY) || {};
    const n = typeof ui.name === 'string' ? ui.name.trim() : '';
    return n ? n.slice(0, 16) : 'yanio';
  }
  /* 资料里可改的几项（都存 yanio.x.ui.v1，缺省自动补空）：
     name 昵称 / handle @用户名 / banner 背景图 / bio 简介 */
  function uiDoc() { return readStore(UI_KEY) || {}; }
  function uiStr(key, max) {
    const v = uiDoc()[key];
    return typeof v === 'string' ? v.slice(0, max) : '';
  }
  function customHandle() {
    return uiStr('handle', 24).replace(/^@+/, '').trim();
  }
  /* ---------------- 多联系人：每位联系人的动态资料（@用户名 / 背景图 / 简介） ----------------
     存在 yanio.x.ui.v1.peerProfiles.<联系人id>；旧单联系人数据（peerHandle/peerBio/peerBanner）
     继续作为默认联系人 ta 的兜底。 */
  function activeContactId() {
    try {
      const C = window.Y && Y.contacts;
      if (C) {
        /* 动态私信页有自己的联系人选择，不跟随聊天页全局 activeId */
        if (!POV && C.contextId) { const id = C.contextId('dm'); if (id) return id; }
        if (C.activeId) return C.activeId() || 'ta';
      }
    } catch (e) {}
    return 'ta';
  }
  function contactIdByNameOrId(name, id) {
    try {
      const C = window.Y && Y.contacts;
      if (!C || !C.list) return '';
      const list = C.list() || [];
      const nm = String(name || '').trim();
      const rawId = String(id || '').trim().replace(/^(?:sms|dm)-/, '');
      if (rawId) {
        const hit = list.filter(function (x) { return x && x.id === rawId; })[0];
        if (hit) return hit.id;
      }
      if (nm) {
        const hits = list.filter(function (x) {
          if (!x) return false;
          return x.name === nm || C.name(x.id, 'moments') === nm || C.name(x.id, 'sms') === nm || C.name(x.id, 'chat') === nm;
        });
        /* 同名多联系人时默认归属默认联系人（列表首位），否则无法确定就返回空，别随手拿第一位 */
        if (hits.length === 1) return hits[0].id;
        if (hits.length > 1) {
          const def = list[0] && list[0].id;
          if (def && hits.some(function (x) { return x.id === def; })) return def;
          return '';
        }
      }
    } catch (e) {}
    return '';
  }
  function validBannerValue(v) {
    if (typeof v !== 'string' || !v) return '';
    if (v.indexOf('mref:') === 0) return v;
    return /^data:image\//i.test(v) ? v : '';
  }
  /* 媒体地址统一换显示地址：mref 走媒体库（blob:/data:），dataURL / blob: 直接用 */
  function mediaDisplaySrc(v) {
    if (typeof v !== 'string' || !v) return '';
    if (v.indexOf('mref:') === 0) {
      try {
        const m = window.Y && window.Y.store && window.Y.store.media;
        if (m) {
          const s = m.src(v) || '';
          if (s) return s;
          const raw = m.raw ? (m.raw(v) || '') : '';
          if (raw && /^data:image\//i.test(raw)) return raw;
          if (m.getRaw) {
            try { m.getRaw(m.nameFrom ? m.nameFrom(v) : v.slice(5)).catch(function () {}); } catch (e) {}
          }
        }
      } catch (e) {}
      return '';
    }
    if (/^blob:/i.test(v)) return v;
    return /^data:image\//i.test(v) ? v : '';
  }
  function bannerMediaSrc(v) { return mediaDisplaySrc(v); }
  function storeBannerValue(dataUrl) {
    if (typeof dataUrl !== 'string' || !dataUrl) return '';
    if (dataUrl.indexOf('mref:') === 0) return dataUrl;
    try {
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (m) {
        if (/^blob:/i.test(dataUrl) && m.refFromSrc) {
          const back = m.refFromSrc(dataUrl);
          if (back) return back;
          return '';
        }
        if (dataUrl.indexOf('data:') === 0 && typeof m.hold === 'function') {
          const ref = m.hold(dataUrl, 'x-banner');
          if (ref && ref.indexOf('mref:') === 0) return ref;
        }
      }
    } catch (e) {}
    return dataUrl;
  }
  function peerProfile(cid) {
    cid = String(cid || activeContactId());
    const ui = uiDoc();
    const map = ui.peerProfiles && typeof ui.peerProfiles === 'object' ? ui.peerProfiles : {};
    const raw = map[cid] && typeof map[cid] === 'object' ? map[cid] : null;
    const legacy = cid === 'ta' && !raw;
    const bannerVal = legacy ? uiStr('peerBanner', 4000000) : String((raw && raw.banner) || '').slice(0, 4000000);
    return {
      handle: (legacy ? uiStr('peerHandle', 24) : String((raw && raw.handle) || '')).replace(/^@+/, '').trim().slice(0, 24),
      bio: (legacy ? uiStr('peerBio', 120) : String((raw && raw.bio) || '')).trim().slice(0, 120),
      banner: validBannerValue(bannerVal)
    };
  }
  function setPeerProfile(cid, patch) {
    cid = String(cid || activeContactId());
    const ui = uiDoc();
    const map = ui.peerProfiles && typeof ui.peerProfiles === 'object' ? Object.assign({}, ui.peerProfiles) : {};
    const cur = Object.assign({ handle: '', bio: '', banner: '' }, map[cid] && typeof map[cid] === 'object' ? map[cid] : {});
    Object.keys(patch || {}).forEach(function (k) {
      if (k === 'handle') cur.handle = String(patch.handle || '').replace(/^@+/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 20).trim();
      else if (k === 'bio') cur.bio = String(patch.bio || '').trim().slice(0, 120);
      else if (k === 'banner') cur.banner = storeBannerValue(String(patch.banner || ''));
    });
    map[cid] = cur;
    ui.peerProfiles = map;
    if (cid === 'ta') {
      if (cur.handle) ui.peerHandle = cur.handle; else delete ui.peerHandle;
      if (cur.bio) ui.peerBio = cur.bio; else delete ui.peerBio;
      if (cur.banner) ui.peerBanner = cur.banner; else delete ui.peerBanner;
    }
    try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); return true; } catch (e) { return false; }
  }
  function meBanner() {
    if (POV) return peerBanner(activeContactId());
    const v = uiStr('banner', 4000000);
    const raw = validBannerValue(v);
    return raw ? bannerMediaSrc(raw) : '';
  }
  function meBio() { return POV ? peerBio(activeContactId()) : uiStr('bio', 120).trim(); }
  /* 当前查看者自己的 @用户名：用户视角＝ui.handle，联系人视角＝该联系人的资料 */
  function viewerHandle() { return POV ? peerHandle(activeContactId()) : customHandle(); }
  /* 联系人资料：可按联系人 id 取，不传＝当前联系人 */
  function peerBio(cid) { return peerProfile(cid || activeContactId()).bio; }
  function peerHandle(cid) { return peerProfile(cid || activeContactId()).handle; }
  function peerBanner(cid) {
    const raw = peerProfile(cid || activeContactId()).banner;
    return raw ? bannerMediaSrc(raw) : '';
  }
  function loadIdentity() {
    const ID = identApi();
    if (ID) {
      const curCid = contactId() || undefined;
      const v = ID.get('moments', curCid);
      const sms = ID.get('sms', curCid), chat = ID.get('chat', curCid);
      const aliases = [v.peer, sms.peer, chat.peer].filter(function (x, i, arr) {
        return x && arr.indexOf(x) === i;
      });
      const raw = {
        me: String(v.me || 'yanio').trim() || 'yanio',
        peer: String(v.peer || '联系人').trim() || '联系人',
        peerAlias: aliases,
        meAva: v.meAvatar || '',
        peerAva: v.peerAvatar || '',
        mode: v.mode
      };
      if (!POV) return raw;
      const otherAlias = [raw.me, sms.me, chat.me].filter(function (x, i, arr) {
        return x && arr.indexOf(x) === i;
      });
      return {
        me: raw.peer,
        peer: raw.me,
        peerAlias: otherAlias,
        meAva: raw.peerAva,
        peerAva: raw.meAva,
        mode: raw.mode
      };
    }
    const st = readStore('yanio.chat.style.v1') || {};
    const d = readStore('yanio.chat.v1');
    const p = (d && d.profile) || {};
    const me = dynamicName();
    const peer = String(p.name || st.peer || '联系人').trim() || '联系人';
    const sms = String(st.smsName || '').trim();
    const img = v => mediaDisplaySrc(v);
    if (POV) {
      const userAlias = [me, String(p.me || '').trim(), sms].filter(function (x, i, arr) {
        return x && arr.indexOf(x) === i;
      });
      return {
        me: peer,
        peer: me,
        peerAlias: userAlias,
        meAva: img(st.peerAvatar),
        peerAva: img(st.meAvatar),
        mode: 'split'
      };
    }
    return {
      me: me,
      peer: peer,
      peerAlias: [peer, sms].filter(Boolean),
      meAva: img(st.meAvatar),
      peerAva: img(st.peerAvatar),
      mode: 'split'
    };
  }
  let IDENT = loadIdentity();
  function meName() { return IDENT.me; }
  function meHandle() { return '@' + (viewerHandle() || meName()); }
  /* 当前设备视角下，这条帖子 / 评论 / 私信属于谁：存储字段口径不变 */
  function contactId() {
    try { return String((typeof H.contact === 'function' && H.contact('moments') || {}).id || ''); }
    catch (e) { return ''; }
  }
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  /* 回复设置「跟随当前聊天框」：我在动态私信里说话 / 打开会话时记一下 */
  function markDmActive(tid) {
    if (POV) return;
    try {
      const C = contactsApi();
      let cid = (C && C.contactFromThreadId && tid ? (C.contactFromThreadId(tid) || {}).id : '') || contactId();
      if (!cid && tid) cid = String(tid).replace(/^(?:sms|dm)-/, '');
      const R = window.Y && window.Y.reply;
      if (R && typeof R.markActiveBox === 'function') R.markActiveBox('dm', cid);
    } catch (e) {}
  }
  /* 私信切联系人只改「私信页自己的选择」，不动聊天档案，也不带动聊天 / 短信 */
  function setDmContactByThread(tid) {
    if (POV) return false;
    const C = contactsApi();
    if (!C || !C.setContextId) return false;
    const m = /^(?:sms|dm)-(.+)$/.exec(String(tid || ''));
    if (!m || !m[1]) return false;
    if (C.get && !C.get(m[1])) return false;
    return !!C.setContextId('dm', m[1]);
  }
  /* 动态收藏：联系人自己的动态仍用 taSelfFav / taFav；我的动态被不同联系人收藏时
     按联系人存 taFavByContact.<charId>，默认联系人兼容旧 taFav 单字段 */
  function postTaFavOn(m, cid) {
    if (!m) return false;
    if (m.byId) return !!(m.taSelfFav || m.taFav);
    const id = cid || contactId() || 'ta';
    if (m.taFavByContact && typeof m.taFavByContact === 'object' && m.taFavByContact[id]) return true;
    return id === 'ta' && !!m.taFav;
  }
  function setPostTaFav(m, cid, on) {
    if (!m) return false;
    if (m.byId) {
      if (on) { m.taFav = Date.now(); m.taFavBy = 'me'; }
      else { delete m.taFav; delete m.taFavBy; delete m.taSelfFav; delete m.taSelfFavBy; }
      return !!on;
    }
    const id = cid || contactId() || 'ta';
    if (!m.taFavByContact || typeof m.taFavByContact !== 'object') m.taFavByContact = {};
    if (on) {
      m.taFavByContact[id] = Date.now();
      if (id === 'ta') m.taFav = m.taFavByContact[id];
    } else {
      delete m.taFavByContact[id];
      if (id === 'ta') { delete m.taFav; delete m.taFavBy; }
    }
    return !!on;
  }
  function contactNameById(id, fallback) {
    if (id) {
      const C = contactsApi();
      if (C) {
        try {
          if (!C.get || C.get(id)) {
            const n = C.name(id, 'sms');
            if (n) return n;
          }
        } catch (e) {}
      }
    }
    return fallback;
  }
  /* 旧记录没带联系人 id 时的归属兜底：默认联系人仍是列表第一位，不能拿当前选中的联系人顶替 */
  function legacyContactName() {
    try {
      const C = contactsApi();
      if (C && C.list) {
        const list = C.list() || [];
        const hit = list.filter(function (x) { return x && x.id === 'ta'; })[0] || list[0];
        if (hit && hit.name) return String(hit.name);
      }
    } catch (e) {}
    return '联系人';
  }
  function viaNameFor(m, t, fallback) {
    if (m && m.viaSenderId) {
      const n = contactNameById(m.viaSenderId, '');
      if (n) return n;
    }
    if (m && m.viaSenderName) return m.viaSenderName;
    return fallback;
  }
  /* 真实关注数＝通讯录里联系人的数量（当前是聊天里那一位；按会话前缀去重） */
  function followingCount() {
    const ids = new Set();
    (H.S.sms || []).forEach(function (t) {
      const m = t && String(t.id || '').match(/^(?:sms|dm)-(.+)$/);
      if (m && m[1]) ids.add(m[1]);
    });
    const cid = contactId();
    if (cid) ids.add(cid);
    return ids.size;
  }
  function isMyPost(m) { return !!m && (POV ? !!m.by : !m.by); }
  function postAuthorName(m) {
    if (isMyPost(m)) return meName();
    if (POV) return IDENT.peer;
    const byId = String((m && m.byId) || '');
    if (byId) {
      const nm = contactNameById(byId, '');
      if (nm) return nm;
    }
    return String((m && m.by) || '联系人');
  }
  function postAuthorId(m) {
    if (isMyPost(m)) return '';
    return POV ? '' : String((m && m.byId) || '');
  }
  /* 私信里对面显示谁：用户视角＝联系人、联系人视角＝用户；优先通讯录固定昵称 */
  function dmPeerName(t) {
    if (POV) return IDENT.peer;
    return String(contactNameById(threadCid(t), '') || (t && t.name) || '联系人');
  }
  function dataUserName() { return POV ? IDENT.peer : meName(); }
  function dataContactName(t) {
    if (POV) return IDENT.me;
    return String(contactNameById(threadCid(t), '') || (t && t.name) || IDENT.peer || '联系人');
  }
  /* 跨手机操作的真实操作人：动态里的 viaPhone 内容一律写清是谁按的 */
  function viaRealName(item, fallback) {
    if (!item || !item.viaPhone) return '';
    if (item.viaSender === 'user') return dataUserName();
    const own = item.byId ? contactNameById(item.byId, '') : '';
    const senderFallback = item.viaSenderName || own || legacyContactName();
    if (item.viaSender === 'contact') {
      return contactNameById(item.viaSenderId, senderFallback);
    }
    return fallback === 'user' ? dataUserName() : contactNameById(item.viaSenderId, senderFallback);
  }
  function viaTagHtml(item, fallback) {
    if (!item || !item.viaPhone) return '';
    return '<i class="x-via-tag">由 ' + esc(viaRealName(item, fallback)) + ' 发送</i>';
  }
  /* 动态互动归属：账号＝内容挂在谁名下（me / 用户名），viaPhone + viaSender 标真实按键人。
     偷拿手机的动作落在我（用户）的账号上；旧版误记到联系人名下的记录读到时自动归位。 */
  function itemAccountIsUser(x) {
    if (!x) return false;
    if (x.me) return true;
    if (x.viaPhone && x.viaSender === 'contact') return true;
    if (x.viaPhone && x.viaSender === 'user') return false;
    const cid = contactId();
    if (cid && String(x.byId || '') === cid) return false;
    if (!x.byId) {
      if (String(x.by || '') === dataContactName()) return false;
      if (String(x.by || '') === dataUserName()) return true;
    }
    return false;
  }
  function normalizeMomentsData() {
    const moments = Array.isArray(H.S && H.S.moments) ? H.S.moments : [];
    if (!moments.length) return false;
    const cid = contactId();
    const userN = dataUserName();
    const contactN = dataContactName();
    const legacyAuthor = function (item) {
      if (!item) return false;
      if (cid) return String(item.byId || '') === cid;
      return String(item.by || '') === contactN;
    };
    let dirty = false;
    moments.forEach(function (m) {
      if (!m) return;
      const comments = Array.isArray(m.comments) ? m.comments : [];
      comments.forEach(function (c) {
        if (!c || c.me) return;
        if (c.viaPhone && c.viaSender === 'contact' && legacyAuthor(c)) {
          c.me = true;
          c.by = userN;
          delete c.byId;
          dirty = true;
        }
      });
      /* 旧回复只存了「回复 某人」没存原评论：往前找最近一条同一账号的评论补上摘录 */
      comments.forEach(function (c, idx) {
        if (!c || !c.to || c.toId || c.toText) return;
        const target = String(c.to || '').trim();
        for (let j = idx - 1; j >= 0; j--) {
          const prev = comments[j];
          if (!prev) continue;
          const prevUser = itemAccountIsUser(prev);
          const prevName = String(prev.by || '').trim() || (prevUser ? userN : contactN);
          const match = target === prevName || (prevUser ? target === userN : target === contactN);
          if (!match) continue;
          if (!prev.id) prev.id = uid('c');
          c.toId = prev.id;
          c.toText = String(prev.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
          dirty = true;
          break;
        }
      });
      (Array.isArray(m.likes) ? m.likes : []).forEach(function (l) {
        if (!l) return;
        if (l.viaPhone && l.viaSender === 'contact' && legacyAuthor(l)) {
          l.by = userN;
          delete l.byId;
          dirty = true;
        }
      });
      (Array.isArray(m.reposts) ? m.reposts : []).forEach(function (r) {
        if (!r) return;
        if (r.viaPhone && r.viaSender === 'contact' && legacyAuthor(r)) {
          r.by = userN;
          delete r.byId;
          dirty = true;
        }
      });
    });
    if (dirty) H.save();
    return dirty;
  }
  function posterOf(name, id) {
    const nm = String(name == null ? '' : name).trim();
    if (POV) {
      if (nm === IDENT.me) return peerHandle(activeContactId());
      if (IDENT.peerAlias.indexOf(nm) >= 0 || nm === IDENT.peer) return customHandle();
      return '';
    }
    /* 有明确联系人 id 时先按 id 找：同名或改过昵称时不会拿错另一位联系人的资料 */
    let cid = '';
    if (id) {
      const raw = String(id).replace(/^(?:sms|dm)-/, '');
      if (raw && raw.indexOf('xreq-') !== 0) {
        let valid = true;
        try {
          const C = contactsApi();
          if (C && C.get) valid = !!C.get(raw);
        } catch (e) {}
        if (valid) cid = raw;
      }
    }
    if (!cid) cid = contactIdByNameOrId(nm, '');
    if (cid) return peerHandle(cid);
    if (IDENT.peerAlias.indexOf(nm) >= 0) return peerHandle(activeContactId());
    return '';
  }

  /* 动态设置：私密账号 / 默认可见范围 / TA 截图，都存在 yanio.x.social.cfg.v1。
     联系人手机里是联系人视角：不套用用户自己的私密账号设置，也不改用户配置。 */
  function mconf() {
    if (POV) return { privateAccount: false, defaultVisibility: 'all' };
    try { if (window.Y && window.Y.momentsConfig) return window.Y.momentsConfig.load(contactId()); } catch (e) {}
    return { privateAccount: false, defaultVisibility: 'all' };
  }
  function profilePhotos() {
    if (POV && H.povPhotos) { try { return H.povPhotos() || []; } catch (e) {} }
    return H.S.photos || [];
  }
  function bioFallback() {
    return POV ? '' : String((H.S.profile && H.S.profile.status) || '');
  }
  /* 搜索记录：联系人视角读写 TA 手机里的搜索记录，不动用户桌面的 H.S.searches */
  function searchHistoryStrings() {
    if (POV && H.povSearchStrings) { try { return H.povSearchStrings() || []; } catch (e) {} }
    return (H.S.searches || []).slice();
  }
  function searchHistoryAdd(q) {
    const v = String(q || '').trim();
    if (!v) return;
    if (POV && H.povSearchAdd) { try { H.povSearchAdd(v); return; } catch (e) {} }
    const arr = (H.S.searches || []).filter(x => x !== v);
    arr.unshift(v);
    H.S.searches = arr.slice(0, 12);
    H.save();
  }
  function searchHistoryRemoveAt(i) {
    const list = searchHistoryStrings();
    const q = list[Number(i)];
    if (q == null) return;
    if (POV && H.povSearchRemove) { try { H.povSearchRemove(q); return; } catch (e) {} }
    const idx = (H.S.searches || []).indexOf(q);
    if (idx >= 0) { H.S.searches.splice(idx, 1); H.save(); }
  }
  function searchHistoryClear() {
    if (POV && H.povSearchClear) { try { H.povSearchClear(); return; } catch (e) {} }
    H.S.searches = [];
    H.save();
  }
  /* 联系人手机里「未发布的草稿」 */
  function povDraftsList() {
    try {
      if (window.Y && Y.phoneData && Y.phoneData.drafts) return Y.phoneData.drafts('moments') || [];
    } catch (e) {}
    return [];
  }
  function isPrivate() { return !!mconf().privateAccount; }
  function defaultVis() {
    return isPrivate() || mconf().defaultVisibility === 'contacts' ? 'contacts' : 'all';
  }

  /* ---------------- 小工具 ---------------- */
  function hashStr(s) {
    let h = 2166136261;
    s = String(s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function fmt(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return String(n);
  }
  function ago(ts) {
    const s = Math.max(0, (Date.now() - (Number(ts) || Date.now())) / 1000);
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + '分钟';
    if (s < 86400) return Math.floor(s / 3600) + '小时';
    const d = new Date(ts), n = new Date();
    if (d.getFullYear() === n.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function dayOnly(ts) {
    const d = new Date(ts), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (d.toDateString() === n.toDateString()) return '今天';
    if (d.toDateString() === y.toDateString()) return '昨天';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function stats(m) {
    const r = rng(hashStr(String(m.id || '') + '|' + String(m.text || '')));
    const hrs = Math.max(0, (Date.now() - (Number(m.at) || Date.now())) / 36e5);
    const grow = k => Math.min(1, hrs / k);
    const visibleCount = function (arr) {
      if (!Array.isArray(arr)) return 0;
      return arr.filter(function (x) {
        if (!x || itemAccountIsUser(x)) return true;
        const aid = String(x.byId || '').replace(/^(?:sms|dm)-/, '');
        return !aid || momentsAccountOn(aid);
      }).length;
    };
    const cm = visibleCount(m.comments);
    const lk = visibleCount(m.likes);
    const rp = visibleCount(m.reposts);
    return {
      reply: cm,
      repost: Math.floor((3 + r() * 160) * grow(7)) + rp,
      like: Math.floor((9 + r() * 720) * grow(4)) + lk,
      view: Math.floor((320 + r() * 21000) * grow(3))
    };
  }
  /* 当前视角账号的记录：账号是我的就算（偷拿手机用我的号留下的也算我账号里的） */
  function recordMatchesViewer(x) {
    if (!x || (!x.by && !x.me)) return false;
    return itemAccountIsUser(x) === !POV;
  }
  function viewerLikeRecords(m) {
    const arr = Array.isArray(m && m.likes) ? m.likes : [];
    return arr.filter(function (l) { return recordMatchesViewer(l); });
  }
  function viewerRepostRecords(m) {
    const arr = Array.isArray(m && m.reposts) ? m.reposts : [];
    return arr.filter(function (r) { return recordMatchesViewer(r); });
  }
  function viewerLikeRecorded(m) { return viewerLikeRecords(m).length > 0; }
  function viewerRepostRecorded(m) { return viewerRepostRecords(m).length > 0; }
  function viewerLiked(m) {
    return !!(m && (liked.has(m.id) || viewerLikeRecorded(m)));
  }
  function viewerReposted(m) {
    return !!(m && (reposted.has(m.id) || viewerRepostRecorded(m)));
  }
  function likeDisplay(m, onLike) {
    const st = stats(m);
    return st.like + ((onLike && !viewerLikeRecorded(m)) ? 1 : 0);
  }
  function repostDisplay(m, onRep) {
    const st = stats(m);
    return st.repost + ((onRep && !viewerRepostRecorded(m)) ? 1 : 0);
  }
  /* 某个账号在某条动态下最近一次转推记录（用于主页「转推了」小标与真实操作人 via 小标） */
  function accountRepostRecord(m, accountIsUser) {
    const arr = Array.isArray(m && m.reposts) ? m.reposts : [];
    let best = null;
    arr.forEach(function (r) {
      if (!r || (!r.by && !r.me)) return;
      if (itemAccountIsUser(r) !== !!accountIsUser) return;
      if (!best || (Number(r.at) || 0) > (Number(best.at) || 0)) best = r;
    });
    return best;
  }
  /* 统一的主页动态列表：自己发的 + 账号转推的（转推的别人动态带「转推了」小标）。 */
  function buildProfileItems(authoredList, accountIsUser, includeReposts) {
    const authored = {};
    (authoredList || []).forEach(function (m) { if (m && m.id) authored[m.id] = 1; });
    const out = [];
    momentsSorted().forEach(function (m) {
      if (!m) return;
      const isAuthored = !!authored[m.id];
      const rpRec = includeReposts ? accountRepostRecord(m, accountIsUser) : null;
      if (!isAuthored && !rpRec) return;
      const baseAt = Number(m.at) || 0;
      const rpAt = rpRec ? (Number(rpRec.at) || 0) : 0;
      out.push({
        m: m,
        repostRec: isAuthored ? null : rpRec,
        sortAt: Math.max(baseAt, rpAt)
      });
    });
    out.sort(function (a, b) { return b.sortAt - a.sortAt; });
    return out;
  }
  function viewerProfileItems() {
    const mine = momentsSorted().filter(function (m) { return isMyPost(m); });
    return buildProfileItems(mine, !POV, true);
  }
  function profileItemsHtml(items, key, accountName) {
    const shown = shownOf(key);
    return items.slice(0, shown).map(function (it) {
      const rec = it.repostRec;
      if (!rec) return postHtml(it.m);
      return '<section class="x-rp-item">' +
        '<div class="x-rp-head">' + IC.repost +
          '<b>' + esc(accountName) + '</b>' +
          viaTagHtml(rec, 'user') +
          '<span>转推了</span></div>' +
        postHtml(it.m) +
      '</section>';
    }).join('') + moreListHtml(key, items.length);
  }
  function topicOf(text) {
    /* 热门话题取最长的一小句：保留整句，不再按 10 个字硬截断（会截掉句子尾巴） */
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '生活';
    const seg = raw.split(/[，。！？、,.!?…]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    seg.sort((a, b) => b.length - a.length);
    return (seg[0] || raw).replace(/^[\s"'“”‘’【】\[\]]+|[\s"'“”‘’【】\[\]]+$/g, '') || '生活';
  }
  const HANDLES = { '妈妈': '@mama', '小林': '@xiaolin', 'TA': '@ta' };
  function handleFor(name, id) {
    /* 联系人可以在动态里自己起一个 @用户名（只影响动态）；
       联系人视角下两边互换：当前查看者用 peerHandle，对面（用户）用 ui.handle */
    const custom = posterOf(name, id);
    if (custom) return '@' + custom;
    if (id) {
      const raw = String(id);
      if (raw.indexOf('xreq-') !== 0) {
        /* dm- / sms- 只是会话前缀，@用户名不跟着变 */
        const s = raw.replace(/^(?:sms|dm)-/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 20);
        if (s) return '@' + s;
      }
    }
    return HANDLES[name] || '@' + hashStr(name).toString(36).slice(0, 6);
  }

  /* ---------------- 头像 ---------------- */
  /* 默认头像＝中性人形矢量占位（口径同通讯录 / 设置头像库的 Y.util.personIcon），不写昵称首字 */
  const DEFAULT_AVA = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<path fill="#8b98a5" transform="translate(8 8) scale(2)" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>' +
    '</svg>'
  );
  function avatarFor(name, id) {
    const key = String(name == null ? '?' : name).trim() || '?';
    /* 多联系人：先按联系人 id / 昵称找各自头像；自己用当前身份头像；其他账号用默认占位 */
    try {
      const C = window.Y && Y.contacts;
      if (C && C.list) {
        const list = C.list() || [];
        let hit = null;
        /* dm-<id> / sms-<id> 只是会话前缀，按裸联系人 id 查头像 */
        const bareId = id ? String(id).replace(/^(?:sms|dm)-/, '') : '';
        if (bareId) hit = list.filter(function (x) { return x && x.id === bareId; })[0] || null;
        if (!hit) {
          hit = list.filter(function (x) {
            if (!x) return false;
            return x.name === key || C.name(x.id, 'moments') === key || C.name(x.id, 'sms') === key || C.name(x.id, 'chat') === key;
          })[0] || null;
        }
        if (hit && hit.avatar) {
          const u = mediaDisplaySrc(hit.avatar);
          if (u) return u;
        }
      }
    } catch (e) {}
    if (key === IDENT.me && IDENT.meAva) return IDENT.meAva;
    if (IDENT.peerAlias.indexOf(key) >= 0 && IDENT.peerAva) return IDENT.peerAva;
    return DEFAULT_AVA;
  }
  function meAvatar() { return avatarFor(meName()); }

  /* ---------------- 图标 ---------------- */
  const IC = {
    chev: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
    close: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    sun: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg>',
    moon: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/></svg>',
    gear: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h8M16 17h4"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="14" cy="17" r="2"/></svg>',
    home: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M4 10.2 12 3l8 7.2V21h-5.5v-6h-5v6H4z"/></svg>',
    search: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7"/><path d="M16 16l4.6 4.6"/></svg>',
    bell: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M18 8.5a6 6 0 1 0-12 0c0 6.5-2.6 8-2.6 8h17.2s-2.6-1.5-2.6-8"/><path d="M10 20.2a2.2 2.2 0 0 0 4 0"/></svg>',
    mail: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.6 7 8.4 6 8.4-6"/></svg>',
    person: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.6-3.6 3.5-5.6 7.2-5.6s6.6 2 7.2 5.6"/></svg>',
    personFill: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><path d="M12 12.2a4.3 4.3 0 1 0 0-8.6 4.3 4.3 0 0 0 0 8.6zm0 1.8c-4.2 0-7.5 2.4-7.5 5.3V21h15v-1.7c0-2.9-3.3-5.3-7.5-5.3z"/></svg>',
    clock: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    verified: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81C14.67 2.63 13.43 1.75 12 1.75s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36-6.2 6.77z"/></svg>',
    more: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    reply: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    repost: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M17 1.5 21 5.5l-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22.5 3 18.5l4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    like: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    views: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M6 20V10M12 20V4M18 20v-7"/></svg>',
    bookmark: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    star: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1L3.2 9.6l6.1-.9z"/></svg>',
    share: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>',
    image: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M4 17l5-5 3 3 2-2 5 5"/></svg>',
    gif: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8.2 10.2H6.8a1.3 1.3 0 0 0-1.3 1.3v1.3a1.3 1.3 0 0 0 1.3 1.3h1.4v-1.6H7.4"/><path d="M11 10v4M13.5 14v-4h2.2M13.5 12h1.8"/></svg>',
    poll: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M6 20V10M12 20V4M18 20v-7"/></svg>',
    video: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3" y="5.5" width="13" height="13" rx="3"/><path d="M16 10.4 20.6 8v8l-4.6-2.4z"/></svg>',
    emoji: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>',
    voice: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3M8.5 21h7"/></svg>',
    poke: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M9 12.5V6.2a1.15 1.15 0 0 1 2.3 0v4.6M11.3 10.8V4.6a1.15 1.15 0 0 1 2.3 0v6.2M13.6 11V6.4a1.15 1.15 0 0 1 2.3 0v5.4"/><path d="M15.9 10.5a1.15 1.15 0 0 1 2.3 0v4.9c0 3.2-2.1 5.4-5.3 5.4h-1.2c-1.9 0-3-.8-4-2.4l-2.4-3.8a1.2 1.2 0 0 1 2-1.3L9 16"/></svg>',
    schedule: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17"/><path d="M12 13v3l2 1.2"/></svg>',
    plus: '<svg class="x-ic" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><path d="M3.2 20.4 21.4 12 3.2 3.6 6.1 12z"/></svg>',
    sparkle: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><path d="M12 2.6l1.9 5.6 5.7 1.9-5.7 1.9L12 17.6l-1.9-5.6L4.4 10l5.7-1.9z"/><path d="M18.6 16.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8 2.2-.8z"/></svg>',
    cal: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17"/></svg>',
    globe: '<svg class="x-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.5 2.4 2.5 14.8 0 17.2M12 3.4c-2.5 2.4-2.5 14.8 0 17.2"/></svg>',
    lock: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/></svg>',
    call: '<svg class="x-ic x-fill" viewBox="0 0 24 24"><path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z"/></svg>'
  };

  /* ---------------- 内置 GIF（动画 SVG，真发送不联网） ---------------- */
  function svgData(svg) { return 'data:image/svg+xml,' + encodeURIComponent(svg); }
  const GIFS = [
    {
      id: 'snow', label: '雪',
      src: svgData('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0f1720"/><g fill="#e7e9ea"><circle cx="20" cy="-6" r="2.2"><animate attributeName="cy" values="-6;126" dur="3.1s" begin="0s" repeatCount="indefinite"/></circle><circle cx="46" cy="-6" r="1.7"><animate attributeName="cy" values="-6;126" dur="2.4s" begin=".7s" repeatCount="indefinite"/></circle><circle cx="72" cy="-6" r="2.6"><animate attributeName="cy" values="-6;126" dur="3.6s" begin=".3s" repeatCount="indefinite"/></circle><circle cx="96" cy="-6" r="1.9"><animate attributeName="cy" values="-6;126" dur="2.8s" begin="1.1s" repeatCount="indefinite"/></circle></g><path d="M0 98 Q30 84 60 98 T120 98 V120 H0Z" fill="#1d2b3a"/></svg>')
    },
    {
      id: 'heart', label: '心',
      src: svgData('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#1a0f16"/><g transform="translate(60 60)"><path d="M0 28 C-34 3 -34 -25 -14 -25 C-4 -25 0 -18 0 -14 C0 -18 4 -25 14 -25 C34 -25 34 3 0 28Z" fill="#f91880"><animateTransform attributeName="transform" type="scale" values="1;1.14;1" dur="1.3s" repeatCount="indefinite"/></path></g></svg>')
    },
    {
      id: 'star', label: '星',
      src: svgData('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#10131a"/><g transform="translate(60 60)"><path d="M0 -34 10 -10 36 -10 15 6 23 32 0 17 -23 32 -15 6 -36 -10 -10 -10Z" fill="#ffd400"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="7s" repeatCount="indefinite"/></path></g></svg>')
    },
    {
      id: 'cat', label: '猫',
      src: svgData('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#101418"/><text x="60" y="80" font-size="56" text-anchor="middle"><animate attributeName="opacity" values="1;1;.15;1" keyTimes="0;.84;.9;1" dur="3.4s" repeatCount="indefinite"/>🐱</text></svg>')
    }
  ];

  /* 自己添加的 GIF：图片进媒体库，只在 yanio.x.ui.v1.customGifs 记 id + mref */
  const CUSTOM_GIF_MAX = 40;
  function customGifs() {
    const ui = uiDoc();
    const arr = Array.isArray(ui.customGifs) ? ui.customGifs : [];
    return arr.filter(function (g) {
      return g && typeof g.id === 'string' && typeof g.ref === 'string' && g.ref;
    }).slice(0, CUSTOM_GIF_MAX);
  }
  function saveCustomGifs(list) {
    const cur = readStore(UI_KEY) || {};
    list = Array.isArray(list) ? list.slice(0, CUSTOM_GIF_MAX) : [];
    if (list.length) cur.customGifs = list; else delete cur.customGifs;
    try { localStorage.setItem(UI_KEY, JSON.stringify(cur)); return true; } catch (e) { return false; }
  }
  function allDmGifs() {
    return GIFS.concat(customGifs().map(function (g) {
      return { id: g.id, label: '自定义 GIF', src: g.ref, custom: true };
    }));
  }
  function gifPanelCardsHtml() {
    const builtin = GIFS.map(function (g) {
      return '<button type="button" class="x-gif-cell" data-xgif="' + esc(g.id) + '" aria-label="发送 ' + esc(g.label) + '">' +
        '<img src="' + g.src + '" alt="' + esc(g.label) + '"></button>';
    }).join('');
    const mine = customGifs().map(function (g) {
      const src = mediaDisplaySrc(g.ref) || '';
      return '<span class="x-gif-item">' +
        '<button type="button" class="x-gif-cell" data-xgif="' + esc(g.id) + '" aria-label="发送自定义 GIF">' +
          (src ? '<img src="' + esc(src) + '" alt="自定义 GIF">' : '<img data-mref="' + esc(g.ref) + '" alt="自定义 GIF">') +
        '</button>' +
        (POV ? '' : '<button type="button" class="x-gif-del" data-xgif-del="' + esc(g.id) + '" aria-label="删除这个 GIF">×</button>') +
      '</span>';
    }).join('');
    const add = POV ? '' : '<button type="button" class="x-gif-add" data-xgif-add aria-label="添加自己的 GIF">' +
      '<span>＋</span><em>添加 GIF</em></button>' +
      '<input type="file" id="x-gif-file" accept="image/gif,image/webp,image/*" class="x-file-off" tabindex="-1" aria-hidden="true">';
    return builtin + mine + add;
  }
  function refreshGifPanelDom() {
    const panel = bodyEl && bodyEl.querySelector('.x-gif-panel');
    if (!panel) return;
    const left = panel.scrollLeft;
    panel.innerHTML = gifPanelCardsHtml();
    panel.scrollLeft = left;
    try { const M = window.Y && window.Y.store && window.Y.store.media; if (M && M.hydrate) M.hydrate(panel); } catch (e) {}
    bindGifFileInput();
  }
  function bindGifFileInput() {
    const inp = bodyEl && $('#x-gif-file', bodyEl);
    if (!inp || inp.__yanioGifBound) return;
    inp.__yanioGifBound = 1;
    inp.addEventListener('change', function () {
      const f = inp.files && inp.files[0];
      try { inp.value = ''; } catch (e) {}
      if (!f) return;
      if (f.size > 3 * 1024 * 1024) { if (H.toast) H.toast('GIF 太大了，请选 3MB 以内的'); return; }
      if (customGifs().length >= CUSTOM_GIF_MAX) { if (H.toast) H.toast('最多添加 ' + CUSTOM_GIF_MAX + ' 个 GIF'); return; }
      const reader = new FileReader();
      reader.onload = function () {
        const buf = reader.result;
        if (!buf || typeof buf.byteLength !== 'number' || buf.byteLength < 6) {
          if (H.toast) H.toast('这个 GIF 打不开，换一张试试');
          return;
        }
        const b = new Uint8Array(buf);
        const ascii = function (at, n) {
          let out = '';
          for (let i = 0; i < n && at + i < b.length; i++) out += String.fromCharCode(b[at + i]);
          return out;
        };
        /* 有些安卓机型选 GIF 时 file.type 为空：直接按文件头认格式，跨浏览器判断一致 */
        let mime = '';
        const head6 = ascii(0, 6);
        if (head6 === 'GIF87a' || head6 === 'GIF89a') mime = 'image/gif';
        else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') mime = 'image/webp';
        if (!mime) { if (H.toast) H.toast('请选择 GIF 动图'); return; }
        const r2 = new FileReader();
        r2.onload = function () {
          const dataUrl = String(r2.result || '');
          if (dataUrl.indexOf('data:' + mime + ';base64,') !== 0) { if (H.toast) H.toast('这个 GIF 打不开，换一张试试'); return; }
          let ref = '';
          const M = window.Y && window.Y.store && window.Y.store.media;
          try { if (M && typeof M.hold === 'function') ref = M.hold(dataUrl, 'xgif') || ''; } catch (e) { ref = ''; }
          if (!ref) {
            if (dataUrl.length > 200000) { if (H.toast) H.toast('GIF 太大了，当前浏览器存不下'); return; }
            ref = dataUrl;
          }
          const list = customGifs();
          list.push({ id: 'cg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ref: ref, at: Date.now() });
          if (!saveCustomGifs(list)) { if (H.toast) H.toast('GIF 没存上，换一张小一点的试试'); return; }
          refreshGifPanelDom();
          if (H.toast) H.toast('GIF 已添加');
        };
        r2.onerror = function () { if (H.toast) H.toast('读取 GIF 失败'); };
        r2.readAsDataURL(new Blob([buf], { type: mime }));
      };
      reader.onerror = function () { if (H.toast) H.toast('读取 GIF 失败'); };
      reader.readAsArrayBuffer(f);
    });
  }

  /* ---------------- 表情面板：和聊天 / 短信同一套分类与字卡来源 ----------------
     私信的表情按钮打开完整表情页，不再是只插入一颗 🙂 */
  const STK_CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];
  /* 系统预设 emoji / 颜文字统一走字卡库 import.* 内置卡（shared/materials.js） */

  /* ---------------- 会话状态 ---------------- */
  let page = 'home', homeTab = 'foryou', meTab = 'posts', notifFilter = 'all';
  let dmId = null, searchQ = '', sheetOpen = false, lightbox = null, dmQuote = null;
  let dmQuickEl = null, dmDraftTimer = 0;
  let settingsFrom = 'home', confirmClear = false;
  /* 联系人主页：userName / userId / 来处（返回时回到这一页） */
  let userName = '', userId = '', userFrom = 'home';
  /* 从时间线点自己的头像进来时，「我」页的返回回到原页而不是关面板 */
  let meBack = '';
  /* replyCtx：正在回复谁。{postId, toName?, quote?}，null＝普通发帖 */
  let draft = '', replyCtx = null;
  let sheetStkOpen = false, sheetStkTab = 'sticker', sheetStkFlat = [];
  /* 「正在输入」按私信会话保存：切页 / 关掉动态面板时 DOM 会重建，状态和动画相位不能跟着丢 */
  const dmTyping = Object.create(null);
  let composeVis = null, composePhoto = '';
  let composeVideo = '', composeVposter = '', composeVdur = 0;
  let dmFwdMenu = null, dmFwdPress = null, dmBubbleBound = false, dmVoiceAudio = null, dmSelectCtl = null;
  let dmVoiceOn = false, dmRec = null;
  let povDraftsOpen = false;
  let dmQuery = '', gifOpen = false;
  let dmListState = RK.createState();
  let dmThreadState = RK.createState();
  let dmSearchThreadId = '';
  let searchRKState = RK.createState();
  let dmThreadScope = 'all';
  let xRecordOverlay = null;
  let xOverlayCtx = null;
  const cmtOpen = new Set();
  let stkOpen = false, stkCats = [], stkFlat = [], stkActive = 0, stkGroup = 'all', stkBook = 'preset', stkAutoClose = true, stkBig = false, stkOutsideBound = false;
  /* 大表情库分块挂载 + 图片进视口才取（上千张时不再一次读爆 IndexedDB） */
  const STK_CHUNK = 72;
  let stkEntries = [], stkRenderPos = 0, stkGridIO = null;
  /* 私信分页：一次只铺最近 DM_PAGE 条，滚到顶再往前补 */
  const DM_PAGE = 40;
  let dmShown = DM_PAGE, renderedDmId = null, dmRenderedAt = 0;
  /* 私信贴底：打开会话 / 发新消息后，图片与字卡表情是异步载入的，载入后高度会变；
     这段时间里每次图片载入都重新贴到底部，用户自己上滑就立刻放手。 */
  let dmHoldBottom = false, dmPinRaf = 0, suppressDmHold = false;
  /* 时间线分页：一次只铺最近 LIST_PAGE 条，按上下文分别记已经铺到哪。
     老数据几百条时整块 innerHTML 会生成 6 万+ 节点、6MB HTML，联系人每发
     一条动态又整页重画一次（600 条实测 800ms）；分页后首屏只画 30 条，
     点「显示更多」一页一页补。换页 / 换标签回到首屏。 */
  const LIST_PAGE = 30;
  /* 首屏只同步铺前 10 条，其余 20 条分帧补上；配合 .x-item 的 content-visibility，
     打开动态 / 切页不再一次解析+布局整页 30 条。 */
  const FEED_FIRST = 10;
  const FEED_CHUNK = 10;
  let renderGen = 0;
  const feedJobs = Object.create(null);
  const listShown = Object.create(null);
  function shownOf(key) { return listShown[key] || LIST_PAGE; }
  function resetLists() { Object.keys(listShown).forEach(k => { delete listShown[k]; }); }
  function cancelFeedJobs() {
    Object.keys(feedJobs).forEach(function (k) { clearTimeout(feedJobs[k]); delete feedJobs[k]; });
  }
  function feedListFor(key) {
    if (key === 'likes') return momentsSorted().filter(m => viewerLiked(m));
    if (key === 'bookmarks') return momentsSorted().filter(m => saved.has(m.id));
    if (key === 'home') return homeList();
    return null;
  }
  function feedDrawnIn(sc) {
    const drawn = Object.create(null);
    let n = 0;
    sc.querySelectorAll('article.x-item[data-post], article.x-item[data-recall-item]').forEach(function (el) {
      const id = el.dataset.post || el.dataset.recallItem || '';
      if (id) { drawn[id] = 1; n++; }
    });
    return { map: drawn, n: n };
  }
  function hydrateFeedNew() {
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M && M.hydrate) M.hydrate(bodyEl);
    } catch (e) {}
    paintShotAssets();
    paintDmStickers();
    hydrateDmQuoteImgs(bodyEl);
  }
  function scheduleFeedFill(key, target, gen) {
    if (feedJobs[key]) { clearTimeout(feedJobs[key]); delete feedJobs[key]; }
    const run = function () {
      delete feedJobs[key];
      if (gen !== renderGen || !bodyEl || !bodyEl.isConnected || H.current !== 'moments' || (H.panel && H.panel.hidden)) return;
      const sc = $('#x-scroll', bodyEl);
      const tail = sc && sc.querySelector('[data-xfeed-tail="' + key + '"]');
      const list = sc ? feedListFor(key) : null;
      if (!sc || !tail || !list) return;
      const got = feedDrawnIn(sc);
      const pending = list.filter(function (m) { return m && !got.map[m.id]; });
      const want = Math.max(0, Math.min(target, list.length) - got.n);
      const take = pending.slice(0, Math.min(FEED_CHUNK, want));
      let drawnN = got.n;
      if (take.length) {
        tail.insertAdjacentHTML('beforebegin', take.map(postHtml).join(''));
        drawnN += take.length;
        listShown[key] = Math.max(shownOf(key), drawnN);
        hydrateFeedNew();
      }
      const more = sc.querySelector('[data-xmorelist="' + key + '"]');
      if (more) {
        if (list.length <= drawnN) more.remove();
        else more.textContent = '显示更多（还有 ' + Math.max(0, list.length - Math.max(shownOf(key), drawnN)) + ' 条）';
      }
      if (drawnN < Math.min(target, list.length)) feedJobs[key] = setTimeout(run, 0);
    };
    feedJobs[key] = setTimeout(run, 0);
  }
  function moreListHtml(key, total) {
    const shown = shownOf(key);
    if (total <= shown) return '';
    return '<button class="x-more-list" type="button" data-xmorelist="' + esc(key) + '">' +
      '显示更多（还有 ' + (total - shown) + ' 条）</button>';
  }
  function pagedPosts(list, key) {
    const shown = shownOf(key);
    const first = Math.min(shown, FEED_FIRST);
    const html = list.slice(0, first).map(postHtml).join('') +
      '<i class="x-feed-tail" data-xfeed-tail="' + esc(key) + '" hidden></i>' +
      moreListHtml(key, list.length);
    if (shown > first) scheduleFeedFill(key, shown, renderGen);
    return html;
  }
  const dmRead = Object.create(null);
  const liked = new Set(), reposted = new Set(), saved = new Set();
  const readThreads = new Set(), seenNotif = new Set(), following = new Set();
  /* 联系人隐藏 / 删除的动态：用户端保留成「撤回」占位，点「查看原文」临时展开 */
  const recallOpen = new Set();
  /* 联系人发的新动态看到哪儿了：桌面角标用它算「动态」未读 */
  let postsReadAt = 0;
  const EMOJI = ['🌙', '❄️', '☕️', '🐈', '✨', '🫧'];
  let emojiAt = 0;
  let bodyEl = null;

  let theme = 'light';
  let uiContactId = POV ? (contactId() || 'ta') : '';
  loadUI();

  /* 只存 UI 状态：主题、点过的心/转推/书签、已读通知与私信 */
  function loadUI() {
    try {
      liked.clear(); reposted.clear(); saved.clear();
      seenNotif.clear(); readThreads.clear(); following.clear();
      Object.keys(dmRead).forEach(k => { delete dmRead[k]; });
      postsReadAt = 0; notifFilter = 'all';
      const all = JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {};
      const cid = POV ? (contactId() || 'ta') : '';
      const povMap = (all.povByContact && typeof all.povByContact === 'object') ? all.povByContact : null;
      const ui = POV
        ? ((povMap && povMap[cid]) || (cid === 'ta' && all.pov && typeof all.pov === 'object' ? all.pov : {}))
        : all;
      if (all.theme === 'dark') theme = 'dark';
      if (typeof ui.notifFilter === 'string') notifFilter = ui.notifFilter;
      const add = (set, arr) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(id => { if (typeof id === 'string') set.add(id); });
      };
      add(liked, ui.liked);
      add(reposted, ui.reposted);
      add(saved, ui.saved);
      add(seenNotif, ui.seenNotif);
      add(readThreads, ui.readThreads);
      add(following, ui.following);
      if (ui.dmRead && typeof ui.dmRead === 'object') {
        Object.keys(ui.dmRead).forEach(k => {
          const v = Number(ui.dmRead[k]);
          if (isFinite(v)) dmRead[k] = v;
        });
      }
      /* 第一次没有已读位置时按「现在」起算：老动态不补成未读 */
      const pr = Number(ui.postsReadAt);
      postsReadAt = isFinite(pr) && pr > 0 ? pr : Date.now();
      /* 旧版「消息请求」：删掉陌生人会话与残留状态，只留聊天联系人 */
      let dirty = !(isFinite(pr) && pr > 0);
      if (!POV && Array.isArray(H.S.sms)) {
        const keep = H.S.sms.filter(t => !(t && String(t.id || '').indexOf('xreq-') === 0));
        if (keep.length !== H.S.sms.length) { H.S.sms = keep; H.save(); dirty = true; }
      }
      if (!POV) {
        Object.keys(dmRead).forEach(k => {
          if (String(k).indexOf('xreq-') === 0) { delete dmRead[k]; dirty = true; }
        });
        Array.from(readThreads).forEach(id => {
          if (String(id).indexOf('xreq-') === 0) { readThreads.delete(id); dirty = true; }
        });
        if ('requests' in all || 'reqSeeded' in all || 'dmAllowed' in all) dirty = true;
      }
      if (dirty) saveUI();
    } catch (e) {}
  }
  function saveUI() {
    try {
      /* 资料（昵称 / @用户名 / 背景图 / 简介）由同一页的编辑器和情侣卡写入，
         重存 UI 时整份带回去，别覆盖掉 */
      const cur = readStore(UI_KEY) || {};
      const out = {};
      Object.keys(cur).forEach(k => { out[k] = cur[k]; });
      out.name = typeof cur.name === 'string' ? cur.name.slice(0, 16) : '';
      out.theme = theme;
      if (POV) {
        /* 联系人手机里的点赞 / 书签 / 已读按联系人各自一份（存 ui.povByContact.<charId>），
           默认联系人同步旧 ui.pov 兼容旧读法，别覆盖用户自己的状态 */
        const cid = contactId() || 'ta';
        const pov = {
          liked: Array.from(liked).slice(-300),
          reposted: Array.from(reposted).slice(-300),
          saved: Array.from(saved).slice(-300),
          seenNotif: Array.from(seenNotif).slice(-300),
          readThreads: Array.from(readThreads).slice(-100),
          following: Array.from(following).slice(-100),
          dmRead: dmRead,
          postsReadAt: postsReadAt || Date.now(),
          notifFilter: notifFilter || 'all'
        };
        out.povByContact = Object.assign({}, cur.povByContact && typeof cur.povByContact === 'object' ? cur.povByContact : {});
        out.povByContact[cid] = pov;
        if (cid === 'ta') out.pov = pov;
      } else {
        out.liked = Array.from(liked).slice(-300);
        out.reposted = Array.from(reposted).slice(-300);
        out.saved = Array.from(saved).slice(-300);
        out.seenNotif = Array.from(seenNotif).slice(-300);
        out.readThreads = Array.from(readThreads).slice(-100);
        out.following = Array.from(following).slice(-100);
        out.dmRead = dmRead;
        out.postsReadAt = postsReadAt || Date.now();
        out.notifFilter = notifFilter || 'all';
      }
      localStorage.setItem(UI_KEY, JSON.stringify(out));
      try { window.dispatchEvent(new CustomEvent('yanio:badges')); } catch (e) {}
    } catch (e) {}
  }

  function applyTheme() {
    if (!H.panel || H.panel.hidden || H.current !== 'moments') return;
    H.panel.classList.toggle('x-dark', theme === 'dark');
    H.panel.classList.toggle('x-light', theme !== 'dark');
  }
  function setTheme(t) {
    theme = t === 'dark' ? 'dark' : 'light';
    saveUI();
    applyTheme();
    /* 手机夜间模式下，用户在动态页里手动切回浅色时允许临时覆盖全局夜间 */
    if (POV && H.panel) {
      try {
        const night = document.documentElement.classList.contains('night');
        H.panel.classList.toggle('x-force-light', night && theme !== 'dark');
      } catch (e) {}
    }
    const sc = bodyEl && $('#x-scroll', bodyEl);
    const top = sc ? sc.scrollTop : 0;
    render();
    const next = bodyEl && $('#x-scroll', bodyEl);
    if (next) next.scrollTop = top;
  }

  /* ---------------- 数据派生 ---------------- */
  function defaultContactId() {
    try {
      const C = contactsApi();
      if (C && C.list) {
        const list = C.list() || [];
        const hit = list.filter(function (x) { return x && x.id === 'ta'; })[0] || list[0];
        if (hit && hit.id) return String(hit.id);
      }
    } catch (e) {}
    return 'ta';
  }
  function momentsAccountOn(cid) {
    const C = contactsApi();
    if (!C || typeof C.accountOn !== 'function' || !cid) return true;
    try { return !!C.accountOn(cid, 'moments'); } catch (e) { return true; }
  }
  function authorMomentCid(m) {
    if (!m || !m.by) return '';
    if (m.byId) return String(m.byId);
    const nm = String(m.by || '').trim();
    try {
      const C = contactsApi();
      if (C && typeof C.list === 'function') {
        const list = C.list() || [];
        const hits = list.filter(function (x) {
          return x && (x.name === nm || (C.name && (C.name(x.id, 'moments') === nm || C.name(x.id, 'sms') === nm || C.name(x.id, 'chat') === nm)));
        });
        if (hits.length === 1) return String(hits[0].id);
      }
    } catch (e) {}
    return String(defaultContactId() || '');
  }
  function visiblePost(m) {
    if (!m) return false;
    /* 联系人手机视角只看这位联系人自己发的 + 用户发的动态：
       其他联系人发的帖子不能混进当前联系人的时间线和通知里。
       旧数据没有 byId 的帖子属于默认联系人。 */
    if (POV && m.by) {
      const cid = contactId() || '';
      if (!cid) return true;
      if (m.byId) return String(m.byId) === cid;
      return cid === defaultContactId();
    }
    /* 没开「动态私信」账号的联系人不出现在动态时间线里（关闭隐藏，删除会清数据） */
    if (!POV && m.by) {
      const aid = authorMomentCid(m);
      if (aid && !momentsAccountOn(aid)) return false;
    }
    /* 联系人自己发的动态被隐藏 / 删除后，用户端不再无声消失：
       保留「撤回了一条动态」占位，可点开查看原文；联系人手机里照旧带已隐藏 / 已删除标记 */
    return true;
  }
  function momentsSorted() {
    return H.S.moments.filter(visiblePost).sort((a, b) => (b.at || 0) - (a.at || 0));
  }
  /* 私信里的表情包：kind:'sticker'，以及回话字卡 / 跨页转发遗留的 kind:'image'。
     这类图都按小表情显示，不能再套图片气泡撑成大图。 */
  function dmIsSticker(m){
    if(!m) return false;
    if(m.kind === 'sticker') return true;
    if(m.kind !== 'image') return false;
    if(m.sticker) return true;
    return !!(m.from === 'them' && m.src && !m.img);
  }
  /* 私信消息的文字预览（引用 / 复制 / 收藏都用它） */
  function dmMsgText(m){
    if(!m) return '';
    const k = m.kind || 'text';
    if(k === 'image') {
      if(dmIsSticker(m)) return '[表情] ' + (m.text || '');
      return (m.text && m.text !== '[图片]') ? String(m.text) : '[图片]';
    }
    if(k === 'gif') return '[GIF]';
    if(k === 'sticker') return '[表情] ' + (m.text || '');
    if(k === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if(k === 'poke') return m.text || '[拍一拍]';
    if(k === 'gift') {
      const g = m.gift && typeof m.gift === 'object' ? m.gift : {};
      return '[礼物] ' + (g.name || String(m.text || '').replace(/^\[礼物\]\s*/, '') || '一份礼物');
    }
    if(k === 'music') {
      const mu = m.music && typeof m.music === 'object' ? m.music : {};
      return (mu.invite || mu.inviteId ? '[一起听] ' : '[音乐] ') + (mu.title || String(m.text || '').trim() || '分享音乐');
    }
    return String(m.text || '').trim();
  }
  /* 引用里的图片 / 表情包：保留原图引用，引用条与气泡都显示缩略图 */
  function dmQuoteMedia(m){
    if(!m) return null;
    const k = m.kind || 'text';
    if(k === 'image' || k === 'gif'){
      const ref = String(m.img || m.src || '');
      if(!ref) return null;
      return { img: ref, sticker: k === 'image' && dmIsSticker(m) };
    }
    if(k === 'sticker'){
      const ref = String(m.src || m.img || '');
      if(ref) return { img: ref, sticker: true };
    }
    return null;
  }
  function dmQuoteRefSrc(ref){
    if(!ref) return '';
    if(String(ref).indexOf('mref:') !== 0) return String(ref);
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(M){
        if(M.src){ const s = M.src(ref); if(s) return s; }
        if(M.raw){ const r = M.raw(ref); if(r) return r; }
      }
    } catch(e) {}
    return '';
  }
  function dmResolveQuoteRef(ref, cb){
    if(!ref){ cb(''); return; }
    if(String(ref).indexOf('mref:') !== 0){ cb(String(ref)); return; }
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M || !M.getRaw){ cb(''); return; }
    let name = String(ref);
    try { name = M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch(e) {}
    try { M.getRaw(name).then(function(v){ cb(v || ''); }, function(){ cb(''); }); } catch(e){ cb(''); }
  }
  function dmQuoteImgHtml(q, inBar){
    if(!q || !q.img) return '';
    const ref = String(q.img || '');
    if(!ref) return '';
    const src = dmQuoteRefSrc(ref);
    const tag = inBar ? 'span' : 'div';
    const cls = (inBar ? 'x-dm-quote-pic' : 'x-dm-qpic') + (q.sticker ? ' sticker' : '');
    return '<' + tag + ' class="' + cls + '"><img' +
      (src ? ' src="' + esc(src) + '"' : ' data-dm-qref="' + esc(ref) + '"') +
      ' alt="' + (q.sticker ? '表情包' : '图片') + '" decoding="async"></' + tag + '>';
  }
  function hydrateDmQuoteImgs(root){
    if(!root || !root.querySelectorAll) return;
    root.querySelectorAll('img[data-dm-qref]').forEach(function(img){
      const ref = img.getAttribute('data-dm-qref');
      if(!ref || img.dataset.qrefLoading === '1') return;
      img.dataset.qrefLoading = '1';
      dmResolveQuoteRef(ref, function(src){
        if(!src) return;
        img.src = src;
        img.removeAttribute('data-dm-qref');
      });
    });
  }
  /* 收藏状态：普通视角 m.fav 是我收藏；联系人手机视角按发送人分 taFav / taSelfFav */
  function dmFavOn(m){
    if(!m) return false;
    if(POV){
      if(m.from === 'me') return !!m.taFav;
      return !!(m.taSelfFav || m.taFav);
    }
    return !!m.fav;
  }
  function dmToggleFav(m){
    if(!m) return false;
    if(POV){
      if(m.from === 'me'){
        if(m.taFav){ delete m.taFav; delete m.taFavBy; }
        else { m.taFav = Date.now(); m.taFavBy = 'me'; }
      } else {
        if(m.taSelfFav || m.taFav){ delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
        else { m.taSelfFav = Date.now(); m.taSelfFavBy = 'me'; }
      }
      return dmFavOn(m);
    }
    if(m.fav){ delete m.fav; }
    else { m.fav = Date.now(); }
    return dmFavOn(m);
  }
  function dmFavMark(m){
    const badge = window.Y && Y.util && Y.util.fwdBadgeHtml ? Y.util.fwdBadgeHtml(m) : '';
    return badge + (dmFavOn(m) ? '<span class="x-dm-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '');
  }
  function dmQuoteHtml(m, t){
    if(!m || !m.quote || !(m.quote.text || m.quote.img)) return '';
    const q = m.quote;
    const qMine = POV ? q.from === 'them' : q.from === 'me';
    const who = qMine ? '你' : (POV ? dataUserName() : dmPeerName(t));
    let via = '';
    if(q.viaPhone || q.fwdVia){
      const real = q.viaPhone
        ? viaNameFor(q, t, q.from === 'me' ? dataContactName(t) : dataUserName())
        : (q.fwdVia === 'contact' ? dataContactName(t) : dataUserName());
      via = '<i class="via-mark quote-via">由 <b>' + esc(real) + '</b> 发送</i>';
    }
    return '<div class="x-dm-quote"><div class="mq-head"><b>' + esc(who) + '</b>' + via + '</div>' +
      dmQuoteImgHtml(q, false) +
      (q.text ? '<span class="mq-text">' + esc(String(q.text).slice(0, 90)) + '</span>' : '') + '</div>';
  }
  function setDmQuote(m, t){
    if(!m) return;
    const txt = dmMsgText(m);
    const media = dmQuoteMedia(m);
    if(!txt && !media){ H.toast('这条没有可引用的文字'); return; }
    dmQuote = {
      from: m.from, viaPhone: !!m.viaPhone, fwdVia: m.fwdVia || '',
      viaSenderId: m.viaSenderId || '', viaSenderName: m.viaSenderName || '',
      text: txt.slice(0, 90), threadId: t ? t.id : dmId
    };
    if(media){
      dmQuote.kind = 'image';
      dmQuote.img = media.img;
      if(media.sticker) dmQuote.sticker = 1;
    }
    renderKeepScroll();
    const inp = bodyEl && $('#x-dm-input', bodyEl);
    if(inp) inp.focus();
  }

  /* 私信自 2026-12-14 起独立：只读 dm-<联系人id>，不再和短信共用一条会话 */
  function dmThreads() {
    const C = contactsApi();
    const ids = [];
    if (!POV && C && C.list) {
      C.list().forEach(function (x) {
        if (!x || !x.id) return;
        if (typeof C.accountOn === 'function' && !C.accountOn(x.id, 'moments')) return;
        ids.push(x.id);
      });
    } else {
      const c = typeof H.contact === 'function' ? H.contact('moments') : null;
      if (c && c.id) ids.push(c.id);
    }
    if (!ids.length) return [];
    ids.forEach(function (cid) {
      if (typeof H.ensureDmThread === 'function') {
        try { H.ensureDmThread(cid); } catch (e) {}
      }
    });
    const want = {};
    ids.forEach(function (cid) { want['dm-' + cid] = 1; });
    return (H.S.sms || []).filter(t => t && Array.isArray(t.msgs) && want[t.id]).sort((a, b) => {
      const la = a.msgs[a.msgs.length - 1], lb = b.msgs[b.msgs.length - 1];
      return ((lb && lb.at) || 0) - ((la && la.at) || 0);
    });
  }
  function lastOf(t) { return t && t.msgs && t.msgs.length ? t.msgs[t.msgs.length - 1] : null; }
  /* 未读只看「真实发言」：系统行（通话记录）不把对方的未读挤掉 */
  function lastTalkOf(t) {
    const arr = t && Array.isArray(t.msgs) ? t.msgs : [];
    for (let i = arr.length - 1; i >= 0; i--) {
      const m = arr[i];
      if (m && (m.from === 'me' || m.from === 'them')) return m;
    }
    return null;
  }
  function threadOf(id) { return dmThreads().filter(t => t.id === id)[0] || null; }
  function msgPreview(m) {
    if (!m) return '还没有消息';
    if (m.kind === 'image') return dmIsSticker(m) ? ('[表情] ' + (m.text || '')) : '[图片]';
    if (m.kind === 'gif') return '[GIF]';
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'voice') return '[语音]';
    if (m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    return m.text || '';
  }
  function primaryThreadId() {
    const c = typeof H.contact === 'function' ? H.contact('moments') : null;
    return c ? 'dm-' + c.id : '';
  }
  function isPrimaryThread(t) {
    if (!t) return false;
    const C = contactsApi();
    return !!(C && C.contactFromThreadId && C.contactFromThreadId(t.id));
  }
  function markDmRead(id, at) {
    if (!id) return;
    const ts = Number(at) || Date.now();
    if ((dmRead[id] || 0) < ts) { dmRead[id] = ts; saveUI(); }
  }
  function scheduleDmRead(t, at) {
    if (!t) return;
    /* 定时器绑定当前联系人：若期间切换了手机视角联系人，别把 A 的已读写进 B 的桶 */
    const ownerCid = POV ? (contactId() || '') : '';
    const tid = t.id;
    setTimeout(function () {
      if (ownerCid && (contactId() || '') !== ownerCid) return;
      markDmRead(tid, at);
      if (page === 'dm' && dmId === tid) refreshDmBody(t);
    }, 1200 + Math.random() * 1300);
  }
  /* 切到后台 / 离开页面时把当前打开的私信水位推到最新，避免已读消息稍后被当成新消息弹通知 */
  function markOpenDmReadOnHide() {
    if (H.current !== 'moments') return;
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if ((vc && !vc.hidden) || (vp && !vp.hidden)) return;
    if (page !== 'dm' || !dmId) return;
    const t = threadOf(dmId);
    const lm = lastOf(t);
    if (lm) markDmRead(dmId, lm.at || Date.now());
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) markOpenDmReadOnHide();
  });
  window.addEventListener('pagehide', markOpenDmReadOnHide);

  function trends() {
    return momentsSorted().slice(0, 4).map((m, i) => {
      const r = rng(hashStr('tr|' + m.id));
      return {
        topic: topicOf(m.text),
        posts: 800 + Math.floor(r() * 42000),
        cat: ['生活', '日常', '文字', '心情'][i % 4]
      };
    });
  }

  function notifList() {
    /* 通知只来自真实的互动；账号名按内容归属显示（偷拿手机落在我的账号上），
       viaPhone 的再由小标写出真实按键人。 */
    const out = [];
    const userN = dataUserName();
    const contactN = dataContactName();
    const viewerName = meName();
    const viewerIsUser = !POV;
    const acctNameOf = function (isUser) { return isUser ? userN : contactN; };
    const acctIdOf = function (isUser, item) {
      if (isUser) return '';
      const raw = String((item && (item.byId || item.viaSenderId)) || '');
      if (raw) return contactIdByNameOrId('', raw) || raw;
      const by = String((item && (item.by || item.viaSenderName)) || '').trim();
      if (by) return contactIdByNameOrId(by, '') || '';
      return '';
    };
    const viaNameOf = function (item, acctUser) {
      if (!item || !item.viaPhone) return '';
      const realUser = item.viaSender ? item.viaSender === 'user' : !acctUser;
      if (realUser) return userN;
      const own = item.byId ? contactNameById(item.byId, '') : '';
      return contactNameById(item.viaSenderId, item.viaSenderName || own || legacyContactName());
    };
    const actorOf = function (item, acctUser) {
      if (acctUser) return userN;
      const byId = item && item.byId ? String(item.byId) : '';
      const resolved = byId ? contactNameById(byId, '') : '';
      if (resolved) return resolved;
      return String((item && item.by) || '').trim() || legacyContactName();
    };
    const toViewer = function (c) {
      return !!(c && c.to && String(c.to) === viewerName);
    };
    const labelFor = function (kind, acctUser, postAcctUser, c, m) {
      const postIsViewerOwn = postAcctUser === viewerIsUser;
      const acctIsViewer = acctUser === viewerIsUser;
      const sameAcct = acctUser === postAcctUser;
      const postOwnerName = postAcctUser ? userN
        : (contactNameById(m && m.byId, '') || String((m && m.by) || '').trim() || legacyContactName());
      if (kind === 'like' || kind === 'repost') {
        const verb = kind === 'like' ? '喜欢' : '转推';
        if (sameAcct) return verb + '了自己的帖子';
        if (postIsViewerOwn) return verb + '了你的帖子';
        return verb + '了' + postOwnerName + '的帖子';
      }
      if (c && c.to) {
        const target = String(c.to);
        if (target === viewerName) return acctIsViewer ? '回复了自己的评论' : '回复了你的评论';
        if (acctIsViewer) return '回复了 ' + target + ' 的评论';
        return '回复了自己的评论';
      }
      if (sameAcct) return '评论了自己的帖子';
      if (postIsViewerOwn) return '回复了你的帖子';
      return '评论了' + postOwnerName + '的帖子';
    };
    const pushLike = function (m, l) {
      const acctUser = itemAccountIsUser(l);
      out.push({
        id: 'nl-' + m.id + '-' + (l.at || 0) + '-' + hashStr(String(l.by)),
        kind: 'like', toMe: false,
        actor: actorOf(l, acctUser), byId: acctIdOf(acctUser, l),
        at: Number(l.at) || Date.now(), snippet: m.text, quote: '', postId: m.id,
        label: labelFor('like', acctUser, !m.by, null, m),
        viaPhone: l.viaPhone ? 1 : 0, viaName: viaNameOf(l, acctUser)
      });
    };
    const pushRepost = function (m, r) {
      const acctUser = itemAccountIsUser(r);
      out.push({
        id: 'nr-' + m.id + '-' + (r.at || 0) + '-' + hashStr(String(r.by)),
        kind: 'repost', toMe: false,
        actor: actorOf(r, acctUser), byId: acctIdOf(acctUser, r),
        at: Number(r.at) || Date.now(), snippet: m.text, quote: '', postId: m.id,
        label: labelFor('repost', acctUser, !m.by, null, m),
        viaPhone: r.viaPhone ? 1 : 0, viaName: viaNameOf(r, acctUser)
      });
    };
    const pushComment = function (m, c) {
      const acctUser = itemAccountIsUser(c);
      out.push({
        id: 'nc-' + m.id + '-' + (c.at || 0) + '-' + hashStr(String(c.by || '') + '|' + String(c.text || '')),
        kind: 'reply', toMe: toViewer(c),
        actor: actorOf(c, acctUser), byId: acctIdOf(acctUser, c),
        at: Number(c.at) || Date.now(), snippet: m.text, quote: c.text || '', postId: m.id,
        label: labelFor('reply', acctUser, !m.by, c, m),
        viaPhone: c.viaPhone ? 1 : 0, viaName: viaNameOf(c, acctUser)
      });
    };

    if (POV) {
      /* 联系人手机视角：只推联系人自己动态下面来自用户账号的互动 */
      momentsSorted().forEach((m) => {
        if (!m || !m.by) return;
        if (m.viaPhone && m.viaSender === 'user') {
          out.push({
            id: 'np-' + m.id, kind: 'post', toMe: false,
            actor: contactN, byId: contactId(), at: Number(m.at) || Date.now(),
            snippet: m.text, quote: '', postId: m.id,
            label: '用手机发了一条动态', viaPhone: 1, viaName: userN
          });
        }
        (Array.isArray(m.likes) ? m.likes : []).forEach((l) => {
          if (!l || !l.by) return;
          const acctUser = itemAccountIsUser(l);
          if (!acctUser && !(l.viaPhone && l.viaSender === 'user')) return;
          pushLike(m, l);
        });
        (Array.isArray(m.comments) ? m.comments : []).forEach((c) => {
          if (!c) return;
          if (!itemAccountIsUser(c)) return;
          pushComment(m, c);
        });
        (Array.isArray(m.reposts) ? m.reposts : []).forEach((r) => {
          if (!r || !r.by) return;
          const acctUser = itemAccountIsUser(r);
          if (!acctUser && !(r.viaPhone && r.viaSender === 'user')) return;
          pushRepost(m, r);
        });
      });
      out.sort((a, b) => b.at - a.at);
      return out.slice(0, 60);
    }

    momentsSorted().forEach((m) => {
      if (!m) return;
      if (m.viaPhone && !m.by && m.viaSender === 'contact') {
        const senderCid = String(m.viaSenderId || '');
        out.push({
          id: 'np-' + m.id, kind: 'post', toMe: false,
          actor: userN, byId: '', at: Number(m.at) || Date.now(),
          snippet: m.text, quote: '', postId: m.id,
          label: '用手机发了一条动态', viaPhone: 1,
          viaName: contactNameById(senderCid, m.viaSenderName || legacyContactName())
        });
      }
      (Array.isArray(m.likes) ? m.likes : []).forEach((l) => {
        if (!l || !l.by) return;
        const acctUser = itemAccountIsUser(l);
        if (m.by) {
          /* 联系人自己的动态：只推跨手机偷点的赞；我自己正常点的赞不推 */
          if (!l.viaPhone) return;
          pushLike(m, l);
          return;
        }
        if (!l.viaPhone && acctUser && !l.byId) return;
        pushLike(m, l);
      });
      (Array.isArray(m.comments) ? m.comments : []).forEach((c) => {
        if (!c) return;
        const acctUser = itemAccountIsUser(c);
        const via = !!c.viaPhone;
        const senderContact = via && c.viaSender === 'contact';
        const senderUser = via && c.viaSender === 'user';
        if (m.by) {
          /* 联系人自己的动态：回我的评论、自己追加的评论、偷拿我手机用我账号留的评论 */
          if (acctUser) {
            if (!senderContact) return;
          } else if (senderUser) {
            return;
          }
          pushComment(m, c);
          return;
        }
        /* 我的动态：联系人的评论 / 偷拿我手机用我账号留的评论；我自己正常评论不推 */
        if (acctUser && !senderContact) return;
        pushComment(m, c);
      });
      (Array.isArray(m.reposts) ? m.reposts : []).forEach((r) => {
        if (!r || !r.by) return;
        const acctUser = itemAccountIsUser(r);
        if (m.by) {
          if (!r.viaPhone) return;
          pushRepost(m, r);
          return;
        }
        if (!r.viaPhone && acctUser) return;
        pushRepost(m, r);
      });
    });
    out.sort((a, b) => b.at - a.at);
    return out.slice(0, 60);
  }
  function unreadNotifs() { return notifList().filter(n => !seenNotif.has(n.id)).length; }
  function unreadDms() {
    /* 用户视角按联系人未读消息条数求和（与切换菜单、聊天 / 短信口径一致）；联系人手机视角保持原逻辑 */
    if (!POV) {
      const C = contactsApi();
      if (C && typeof C.unreadDm === 'function') {
        let n = 0;
        dmThreads().forEach(function (t) {
          const c = C.contactFromThreadId ? C.contactFromThreadId(t.id) : null;
          if (c && c.id) n += Math.max(0, Math.floor(Number(C.unreadDm(c.id)) || 0));
        });
        return n;
      }
    }
    return dmThreads().filter(t => {
      const l = lastTalkOf(t);
      const fromOther = POV ? l && l.from === 'me' : l && l.from === 'them';
      return fromOther && !l.viaPhone && !readThreads.has(t.id);
    }).length;
  }
  /* 对方发的新动态：用户视角看 by 的；联系人视角看用户发的（!by） */
  function unreadPosts() {
    const since = Number(postsReadAt) || 0;
    return momentsSorted().filter(m => {
      if (!m) return false;
      const fromOther = POV ? !m.by : !!m.by;
      return fromOther && (Number(m.at) || 0) > since;
    }).length;
  }
  /* 打开时间线 / 通知页时把对应未读收掉；没有未读就不写盘 */
  function markPostsReadIfNeeded() {
    if (!unreadPosts()) return;
    postsReadAt = Date.now();
    saveUI();
  }
  function markAllNotifsSeen() {
    let changed = false;
    notifList().forEach(n => {
      if (!seenNotif.has(n.id)) { seenNotif.add(n.id); changed = true; }
    });
    if (changed) saveUI();
  }
  /* ---------------- 复制 / 菜单 ---------------- */
  let curMenu = null, curWrap = null, curMenuId = null;
  function copyText(text) {
    const done = () => H.toast('已复制');
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      H.toast(ok ? '已复制' : '复制失败');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  function onDocDown(e) {
    if (curMenu && curWrap && !curWrap.contains(e.target)) closeMenu();
  }
  function closeMenu() {
    if (curMenu) { curMenu.remove(); curMenu = null; curWrap = null; curMenuId = null; }
    document.removeEventListener('pointerdown', onDocDown, true);
  }
  function toggleMenu(btn) {
    const id = btn.dataset.xmore;
    if (curMenu && curMenuId === id) { closeMenu(); return; }
    closeMenu();
    curMenuId = id;
    curWrap = btn.closest('.x-more-wrap');
    curMenu = document.createElement('div');
    curMenu.className = 'x-menu';
    curMenu.innerHTML = '<button type="button" data-xcopy="' + esc(id) + '">复制文字</button>' +
      /* 只有自己发的帖子能删：TA 的帖子没有删除入口 */
      ((H.S.moments.filter(p => p && String(p.id) === String(id) && isMyPost(p))[0])
        ? '<button type="button" class="danger" data-xdel="' + esc(id) + '">删除</button>'
        : '');
    curWrap.appendChild(curMenu);
    const sc = $('#x-scroll', bodyEl);
    if (sc) {
      const mb = curMenu.getBoundingClientRect().bottom;
      const sb = sc.getBoundingClientRect().bottom;
      if (mb > sb - 6) curMenu.classList.add('up');
    }
    document.addEventListener('pointerdown', onDocDown, true);
  }

  /* ---------------- 帖子 ---------------- */
  function commentMine(c) {
    if (!c) return false;
    const isUser = itemAccountIsUser(c);
    if (!POV) return isUser;
    if (isUser) return false;
    /* 联系人手机视角：只有当前机主的评论算「我」，
       其他联系人的评论要按 byId 区分，不能全归到当前联系人 */
    const cid = contactId() || '';
    const rawId = String(c.byId || '').replace(/^(?:sms|dm)-/, '');
    if (rawId) return rawId === cid;
    return String(c.by || '').trim() === meName();
  }
  function commentName(c) {
    if (!c) return '联系人';
    if (itemAccountIsUser(c)) return dataUserName();
    const byId = String(c.byId || '').replace(/^(?:sms|dm)-/, '');
    if (byId) {
      const nm = contactNameById(byId, '');
      if (nm) return nm;
    }
    const by = String(c.by || '').trim();
    if (POV) {
      if (by) {
        if (by === IDENT.peer || IDENT.peerAlias.indexOf(by) >= 0) return dataUserName();
        if (by === meName()) return dataContactName();
        const hit = contactIdByNameOrId(by, '');
        if (hit) return contactNameById(hit, by);
        return by;
      }
      return dataContactName();
    }
    return by || dataContactName();
  }
  function commentTargetText(c, all) {
    if (!c) return '';
    if (c.toText) return String(c.toText).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (c.toId) {
      const t = (all || []).filter(function (x) { return x && String(x.id || '') === String(c.toId); })[0];
      if (t && t.text) return String(t.text).replace(/\s+/g, ' ').trim().slice(0, 40);
    }
    return '';
  }
  function commentsHtml(m) {
    const all = (Array.isArray(m.comments) ? m.comments : []).filter(function (c) {
      if (!c) return false;
      if (itemAccountIsUser(c)) return true;
      const aid = String(c.byId || '').replace(/^(?:sms|dm)-/, '');
      return !aid || momentsAccountOn(aid);
    });
    if (!all.length) return '';
    const opened = cmtOpen.has(m.id);
    const from = opened ? 0 : Math.max(0, all.length - 6);
    const more = all.length > 6
      ? '<button type="button" class="x-cmt-more" data-xcmt-more="' + esc(m.id) + '">' +
          (opened ? '收起评论' : '展开全部 ' + all.length + ' 条评论') + '</button>'
      : '';
    return (from > 0 ? more : '') + '<div class="x-cmts">' + all.slice(from).map((raw, i) => {
      const c = raw || {};
      const who = commentName(c);
      const mineC = commentMine(c);
      const refTxt = commentTargetText(c, all);
      const refHtml = (c.to || refTxt)
        ? '<i class="x-cmt-to">回复' + (c.to ? ' ' + esc(c.to) : '') + (refTxt ? '：「' + esc(refTxt) + '」' : '') + '</i>'
        : '';
      return '<div class="x-cmt">' +
        '<span class="x-cmt-ava x-userlink" data-xuser="' + esc(who) + '" data-xuid="' + esc(mineC ? '' : (c.byId || '')) + '"><img src="' + (mineC ? meAvatar() : avatarFor(who, c.byId)) + '" alt=""></span>' +
        '<div class="x-cmt-body"><b class="x-userlink" data-xuser="' + esc(who) + '" data-xuid="' + esc(mineC ? '' : (c.byId || '')) + '">' + esc(who) + '</b>' +
          viaTagHtml(c, 'user') +
          refHtml +
          '<span>' + esc(c.text || '') + '</span>' +
          '<time>' + esc(ago(c.at)) + '</time></div>' +
        '<button class="x-cmt-reply" type="button" data-xcmt="' + esc(m.id) + '" data-cidx="' + (from + i) + '" aria-label="回复 ' + esc(who) + '">' + IC.reply + '</button>' +
      '</div>';
    }).join('') + '</div>' + (from === 0 && all.length > 6 ? more : '');
  }
  /* ---------------- TA 截图：原生聊天页样式 ----------------
     截图来自 TA 手机里的聊天页（views/chat?pov=ta），所以按原生聊天 UI 画：
     顶栏 / 壁纸 / 气泡 / 头像 / 字号都读截图时存下的美化快照。 */
  const SHOT_PERSON = '<svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="translate(5 5) scale(1.25)" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></g></svg>';
  let shotSeq = 0;
  /* 截图里的 mref 资源按引用名缓存：同一张图 / 壁纸在多次重绘里不再反复查 IndexedDB */
  const shotAssetMem = new Map();
  const shotAssetPending = new Map();
  function shotLoadRef(ref) {
    const s = String(ref || '');
    if (!s || s.indexOf('mref:') !== 0) return Promise.resolve(s);
    if (shotAssetMem.has(s)) return Promise.resolve(shotAssetMem.get(s));
    if (shotAssetPending.has(s)) return shotAssetPending.get(s);
    let M = null;
    try { M = window.Y && window.Y.store && window.Y.store.media; } catch (e) {}
    if (!M || !M.getRaw) return Promise.resolve('');
    let sync = '';
    try { sync = M.src(s) || ''; } catch (e) {}
    if (sync) { shotAssetMem.set(s, sync); return Promise.resolve(sync); }
    let p = null;
    try {
      p = M.getRaw(M.nameFrom ? M.nameFrom(s) : s.slice(5));
    } catch (e) { p = null; }
    if (!p || typeof p.then !== 'function') return Promise.resolve('');
    p = p.then(function (v) {
      shotAssetPending.delete(s);
      if (v) shotAssetMem.set(s, v);
      return v || '';
    }, function () { shotAssetPending.delete(s); return ''; });
    shotAssetPending.set(s, p);
    return p;
  }

  /* 老截图没存状态快照时，退回这位联系人对应的「我」的状态 / 心情 */
  function liveMeStatus(cid) {
    const all = readStore('yanio.status.state.v1') || {};
    const SS = window.Y && window.Y.statusState;
    const me = SS ? SS.state(all, cid || SS.activeId(), 'me', false) : (all && all.me && typeof all.me === 'object' ? all.me : {});
    const chat = me.chat && String(me.chat.text || '').trim() ? me.chat : null;
    const mood = me.mood && String(me.mood.text || '').trim() ? me.mood : null;
    return {
      meChatText: chat ? String(chat.text).slice(0, 12) : '在线',
      meChatTone: chat && chat.tone ? String(chat.tone).slice(0, 12) : 'online',
      meMoodEmoji: mood ? Array.from(String(mood.emoji || '')).slice(0, 4).join('') : '',
      meMoodText: mood ? String(mood.text).slice(0, 8) : ''
    };
  }
  /* 某条截图属于哪位联系人：新数据带 contactId / look.contactId；旧数据看所属动态 byId */
  function shotCidOf(shot, fallbackCid) {
    return String((shot && (shot.contactId || (shot.look && shot.look.contactId))) || fallbackCid || '');
  }
  /* 截图快照是否可信：新截图带 contactId；旧截图没有 contactId，当时是按当前主联系人取的，
     身份字段不可信，要按所属动态的联系人现场解析。 */
  function shotLookOwned(look, cid) {
    if (!look || typeof look !== 'object') return false;
    const lc = look.contactId ? String(look.contactId) : '';
    if (lc) return !cid || lc === String(cid);
    return false;
  }
  /* 一次渲染内的身份 / 现场外观缓存：时间线里多张截图卡共用，别反复解析外观与聊天档案 */
  let shotRenderCache = null;
  function resetShotRenderCache() {
    shotRenderCache = { ident: Object.create(null), live: Object.create(null) };
  }
  function liveShotLook(how, cidArg) {
    const cid = String(cidArg || '');
    const cacheKey = (how || 'chat') + '|' + cid;
    if (shotRenderCache && shotRenderCache.live[cacheKey]) return shotRenderCache.live[cacheKey];
    /* 每位联系人的聊天外观独立存 byContact.<cid>，不能都读顶层（默认联系人 ta 的） */
    const stAll = readStore('yanio.chat.style.v1') || {};
    let st = stAll;
    if (cid && cid !== 'ta') {
      const b = stAll.byContact && typeof stAll.byContact === 'object' ? stAll.byContact[cid] : null;
      st = (b && typeof b === 'object') ? b : {};
    }
    let p = {};
    try {
      const C = contactsApi();
      let d = cid && C && typeof C.chatDoc === 'function' ? C.chatDoc(cid) : null;
      if (!d) d = readStore('yanio.chat.v1') || {};
      p = d.profile || {};
    } catch (e) { p = {}; }
    const list = Array.isArray(st.bgList) ? st.bgList : [];
    const i = Number(st.bgIdx);
    const sys = readStore('yanio.system.v1') || {};
    /* 旧截图没留 look 时，卡片顶栏仍是「用户」（按来源场景取原始身份，POV 下不能拿联系人名） */
    const sv = shotIdentView(how || 'chat', cid);
    const meName = (sv && sv.me) || (POV ? IDENT.peer : IDENT.me) || pickMeName(p.me, st.me);
    const out = Object.assign(liveMeStatus(cid), {
      bgRef: i >= 0 && i < list.length ? String(list[i] || '') : '',
      bgX: st.bgX, bgY: st.bgY, bgScale: st.bgScale, fit: st.fit,
      bubbleOn: !!st.bubbleOn,
      inBg: st.inBg || 'rgba(255,255,255,.9)', inInk: st.inInk || '#26241f',
      outBg: st.outBg || 'rgba(240,236,226,.94)', outInk: st.outInk || '#26241f',
      radius: st.radius, fontSize: st.fontSize, bubbleAlpha: st.bubbleAlpha, bubblePad: st.bubblePad,
      avatarShape: st.avatarShape,
      fontFamily: st.fontFamily, fontFile: st.fontFile, fontCss: st.fontCss, bubbleCss: st.bubbleCss,
      meName: String(meName || '').slice(0, 16),
      peerName: String((sv && sv.peer) || '').slice(0, 16),
      meAvatar: String((sv && sv.meAvatar) || ''),
      peerAvatar: String((sv && sv.peerAvatar) || ''),
      night: !!(sys && sys.night && sys.night.on),
      meHandle: customHandle()
    });
    if (shotRenderCache) shotRenderCache.live[cacheKey] = out;
    return out;
  }
  /* 我的昵称：默认的「用户」不算改过，优先用形象页 / 通讯录里的名字 */
  function pickMeName(a, b) {
    a = String(a || '').trim();
    b = String(b || '').trim();
    const custom = function (v) { return v && v !== '用户' && v !== '我' && v !== '序' && v !== 'yanio'; };
    if (custom(a)) return a.slice(0, 16);
    if (custom(b)) return b.slice(0, 16);
    /* 默认昵称就是「用户」：旧版写死的「序 / 我」不当作名字显示 */
    const def = function (v) { return (v === '我' || v === '序') ? '' : v; };
    return (def(a) || def(b) || '用户').slice(0, 16);
  }
  function shotNum(v, def, lo, hi) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  }
  function shotHex(c) {
    if (!c) return '#ffffff';
    c = String(c).trim();
    if (c.charAt(0) === '#') {
      if (c.length === 4) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      return c.slice(0, 7);
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return '#ffffff';
    const p = m[1].split(',').map(function (x) { return Math.max(0, Math.min(255, parseInt(x, 10) || 0)); });
    return '#' + p.slice(0, 3).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function shotAlpha(c, a) {
    if (a >= .999) return c;
    let r = 255, g = 255, b = 255;
    const m = String(c || '').match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const p = m[1].split(',').map(Number);
      r = p[0] || 0; g = p[1] || 0; b = p[2] || 0;
    } else {
      const h = shotHex(c);
      r = parseInt(h.slice(1, 3), 16) || 0;
      g = parseInt(h.slice(3, 5), 16) || 0;
      b = parseInt(h.slice(5, 7), 16) || 0;
    }
    return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, a)) + ')';
  }
  function shotBgSrc(ref) {
    if (!ref) return '';
    if (String(ref).indexOf('mref:') !== 0) return String(ref);
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      return M ? (M.src(ref) || '') : '';
    } catch (e) { return ''; }
  }
  function shotBgSize(look) {
    const scale = shotNum(look.bgScale, 100, 100, 300);
    if (look.fit === 'contain') return 'contain';
    if (look.fit === 'tile') return 'auto';
    if (look.fit === 'stretch') return '100% 100%';
    return scale === 100 ? 'cover' : scale + '% auto';
  }
  function shotBgPos(look) {
    return shotNum(look.bgX, 50, 0, 100) + '% ' + shotNum(look.bgY, 50, 0, 100) + '%';
  }
  function shotBgStyle(look) {
    const src = shotBgSrc(look.bgRef);
    if (!src) return '';
    return 'background-image:url("' + String(src).replace(/"/g, '%22') + '");background-size:' + shotBgSize(look) +
      ';background-repeat:' + (look.fit === 'tile' ? 'repeat' : 'no-repeat') + ';background-position:' + shotBgPos(look);
  }
  /* 截图卡片画的是 TA 手机里的聊天页：顶栏和左侧（from:'me'）永远是「用户」。
     所以头像按原始身份库取（用户=me / 联系人=peer），不跟 POV 视角左右互换；
     并按截图来源场景取对应身份（聊天 / 通讯录 / 动态及私信），独立库下各用各的。
     每张卡片只读一次身份库。 */
  function shotSceneCtx(how) {
    return how === 'sms' ? 'sms' : how === 'dm' ? 'moments' : 'chat';
  }
  function shotIdentView(how, cid) {
    const key = shotSceneCtx(how) + '|' + String(cid || '');
    if (shotRenderCache && key in shotRenderCache.ident) return shotRenderCache.ident[key];
    let v = null;
    try {
      const ID = identApi();
      v = ID && ID.get ? ID.get(shotSceneCtx(how), cid || undefined) : null;
    } catch (e) { v = null; }
    if (shotRenderCache) shotRenderCache.ident[key] = v;
    return v;
  }
  function shotAvaPair(how, look, cid) {
    const v = shotIdentView(how, cid);
    const live = v
      ? { me: String(v.meAvatar || ''), peer: String(v.peerAvatar || '') }
      /* 身份库暂不可用：退回首屏缓存的 IDENT（POV 下已对调，翻回来） */
      : {
        me: String((POV ? IDENT.peerAva : IDENT.meAva) || ''),
        peer: String((POV ? IDENT.meAva : IDENT.peerAva) || '')
      };
    if (!look || typeof look !== 'object' || !shotLookOwned(look, cid)) return live;
    const own = function (k) { return Object.prototype.hasOwnProperty.call(look, k); };
    /* 新截图存了头像快照；旧截图没有这两个字段才退回当前身份 */
    return {
      me: own('meAvatar') ? String(look.meAvatar || '') : live.me,
      peer: own('peerAvatar') ? String(look.peerAvatar || '') : live.peer
    };
  }
  function shotAvaHtml(which, look, cls, ava) {
    const img = ava ? (which === 'me' ? ava.me : ava.peer) : '';
    const shape = look.avatarShape === 'circle' ? ' circle' : '';
    const c = cls || 'x-shot-ava';
    if (img) {
      const raw = String(img);
      const sync = shotBgSrc(raw);
      if (sync || raw.indexOf('mref:') !== 0) {
        return '<span class="' + c + shape + '" style="background-image:url(\'' + esc(sync || raw).replace(/'/g, '%27') + '\')"></span>';
      }
      return '<span class="' + c + shape + '" data-shot-ava="' + esc(raw) + '"></span>';
    }
    return '<span class="' + c + ' ' + (which === 'me' ? 'xu' : 'yan') + shape + '">' + SHOT_PERSON + '</span>';
  }
  function shotBubbleStyle(mine, look, how) {
    if (how && how !== 'chat') return '';
    if (!look.bubbleOn) return '';
    const r = shotNum(look.radius, 18, 6, 28);
    const fs = shotNum(look.fontSize, 15, 12, 22);
    const pad = shotNum(look.bubblePad, 18, 8, 26);
    const py = Math.max(4, Math.round(pad * 0.66));
    if (look.night) {
      return 'background:' + (mine ? 'rgba(38,40,48,.96)' : 'rgba(58,61,70,.95)') +
        ';color:' + (mine ? '#ece9e1' : '#f3f0e8') +
        ';border-color:rgba(255,255,255,.06)' +
        ';border-radius:' + r + 'px' +
        ';border-bottom-' + (mine ? 'left' : 'right') + '-radius:' + Math.min(6, r) + 'px' +
        ';font-size:' + fs + 'px;padding:' + py + 'px ' + pad + 'px';
    }
    const alpha = shotNum(look.bubbleAlpha, 100, 0, 100) / 100;
    return 'background:' + shotAlpha(mine ? look.inBg : look.outBg, alpha) +
      ';color:' + (mine ? look.inInk : look.outInk) +
      ';border-color:rgba(255,255,255,.3)' +
      ';border-radius:' + r + 'px' +
      ';border-bottom-' + (mine ? 'left' : 'right') + '-radius:' + Math.min(6, r) + 'px' +
      ';font-size:' + fs + 'px;padding:' + py + 'px ' + pad + 'px';
  }
  function shotQuoteHtml(m, look, names) {
    const q = m && m.quote;
    if (!q || typeof q !== 'object' || !(q.text || q.img)) return '';
    const meN = (names && names.me) || '用户';
    const peerN = (names && names.peer) || '联系人';
    const qMine = q.from === 'me';
    const who = qMine ? meN : peerN;
    let via = '';
    if (q.viaPhone || q.fwdVia) {
      const real = q.viaPhone
        ? who
        : (q.fwdVia === 'contact' ? peerN : meN);
      via = '<i class="via-mark quote-via">由 <b>' + esc(real) + '</b> 发送</i>';
    }
    const img = q.img
      ? '<div class="x-shot-qimg' + (q.sticker ? ' sticker' : '') + '">' + shotMsgImgHtml(q.img, q.sticker ? '表情包' : '图片') + '</div>'
      : '';
    const txt = q.text ? '<span class="x-shot-qtext">' + esc(String(q.text).slice(0, 200)) + '</span>' : '';
    return '<div class="x-shot-quote"><div class="x-shot-qhead"><b>' + esc(who) + '</b>' + via + '</div>' + img + txt + '</div>';
  }
  function shotMsgImgHtml(ref, alt) {
    const src = shotBgSrc(ref);
    if (src) return '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
    return '<img data-shot-img="' + esc(ref) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
  }
  function shotLinkOf(m) {
    if (m && m.link && typeof m.link === 'object' && m.link.url) return m.link;
    const text = String((m && m.text) || '');
    if (!text) return null;
    try {
      const L = window.Y && window.Y.links;
      if (!L || !L.first || !L.meta) return null;
      const url = L.first(text);
      if (!url) return null;
      const meta = L.meta(url);
      if (!meta || !meta.url) return null;
      const split = L.split ? L.split(text) : { rest: text };
      return {
        url: meta.url, site: meta.site, title: meta.title, desc: meta.desc,
        mark: meta.mark, tone: meta.tone, kind: meta.kind,
        only: !String((split && split.rest) || '').trim()
      };
    } catch (e) { return null; }
  }
  function shotLinkHtml(l) {
    if (!l || !l.url) return '';
    const tone = String(l.tone || '#9aa0a6').replace(/[<>"'&]/g, '');
    return '<div class="x-shot-lcard">' +
      '<div class="x-shot-lcard-main">' +
        '<b>' + esc(l.title || l.site || l.url) + '</b>' +
        (l.desc ? '<em>' + esc(l.desc) + '</em>' : '') +
        '<span class="x-shot-lcard-site"><i style="background:' + esc(tone) + '"></i>' + esc(l.site || '') + '</span>' +
      '</div>' +
      '<div class="x-shot-lcard-thumb" style="background:' + esc(tone) + '">' + esc(l.mark || '?') + '</div>' +
    '</div>';
  }
  function shotPokeText(m, names) {
    const R = window.Y && window.Y.reply;
    if (R && R.pokeSay) {
      try {
        return R.pokeSay(m && m.from, (m && m.text) || '', { me: names.me, peer: names.peer },
          (m && m.pokeFmt) || 'std', (m && m.pokeTpl) || '');
      } catch (e) {}
    }
    const a = String((m && m.text) || '').trim();
    if (!a) return (m && m.from) === 'me' ? (names.me + ' 拍了拍 ' + names.peer) : (names.peer + ' 拍了拍 ' + names.me);
    if (m && m.pokeFmt === 'raw') return a;
    return ((m && m.from) === 'me' ? names.me : names.peer) + ' ' + a.replace(/^我/, '');
  }
  function shotCardHtml(m, quote) {
    const c = (m && m.card && typeof m.card === 'object') ? m.card : {};
    const quoteText = String(c.quote || (m && m.text) || '');
    const note = c.note ? '<div class="x-shot-card-note">' + esc(String(c.note)) + '</div>' : '';
    return '<div class="x-shot-bubble x-shot-card">' + quote +
      '<div class="x-shot-card-top"><span>' + esc(String(c.label || '随机字卡 · 抽取')) + '</span>' +
        '<span>' + esc(String(c.no || '')) + '</span></div>' +
      '<div class="x-shot-card-quote">' + esc(quoteText).replace(/\n/g, '<br>') + '</div>' + note +
      '<div class="x-shot-card-foot"><span>' + esc(String(c.foot || '')) + '</span>' +
        '<span class="x-shot-card-seal">' + esc(String(c.seal || '言')) + '</span></div>' +
    '</div>';
  }
  function shotMsgHtml(m, look, ava, names, how) {
    if (m && m.kind === 'poke') {
      return '<div class="x-shot-poke"><span>' + esc(shotPokeText(m, names)) + '</span></div>';
    }
    const mine = m && m.from === 'me';
    const ts = Number(m && m.at) || Date.now();
    const imgRef = m && m.img ? String(m.img) : '';
    const quote = shotQuoteHtml(m, look, names);
    const bst = (how === 'chat' && look.bubbleOn) ? ' style="' + shotBubbleStyle(mine, look, how) + '"' : '';
    let body = '';
    if (m && m.kind === 'sticker') {
      if (imgRef) body = quote + '<div class="x-shot-bubble sticker">' + shotMsgImgHtml(imgRef, m.text || '表情') + '</div>';
      else body = quote + '<div class="x-shot-bubble sticker">' + esc(m.text || '表情') + '</div>';
    } else if (m && m.kind === 'voice') {
      const dur = String(Math.max(1, Number(m.dur) || 4)).padStart(2, '0');
      body = quote + '<div class="x-shot-bubble voice"' + bst + '>' +
        '<span class="x-shot-voice-ic">▶</span><em>0:' + dur + '</em></div>';
    } else if (m && m.kind === 'image') {
      body = quote + '<div class="x-shot-bubble image">' +
        (imgRef ? shotMsgImgHtml(imgRef, '图片') : '<span>图片</span>') + '</div>';
    } else if (m && m.kind === 'card') {
      body = shotCardHtml(m, quote);
    } else {
      const link = shotLinkOf(m);
      const onlyLink = !!(link && link.only && !(m && m.quote));
      if (!onlyLink) body = '<div class="x-shot-bubble"' + bst + '>' + quote + esc((m && m.text) || '') + '</div>';
      if (link) body += shotLinkHtml(link);
    }
    return '<div class="x-shot-msg ' + (mine ? 'left' : 'right') + '">' +
      shotAvaHtml(mine ? 'me' : 'peer', look, 'x-shot-msgava', ava) +
      '<div class="x-shot-msgbody">' + body +
        '<div class="x-shot-meta"><span>' + esc(H.hm(ts)) + '</span><span>' + (mine ? '已读' : '已送达') + '</span></div>' +
      '</div></div>';
  }
  function shotCustomCss(cls, look) {
    let out = '';
    const safe = function (s) { return String(s).replace(/<\/style/gi, '<\\/style'); };
    const f = String(look.fontCss || '').trim();
    const b = String(look.bubbleCss || '').trim();
    if (f) {
      out += '.' + cls + ' .x-shot-bubble,.' + cls + ' .x-shot-meta,.' + cls + ' .x-shot-peer-name,.' +
        cls + ' .x-shot-date{' + safe(f) + '}';
    }
    if (b) out += '.' + cls + ' .x-shot-bubble{' + safe(b) + '}';
    return out;
  }
  /* 聊天截图的顶栏状态：跟聊天页一样，是「我」当下的在线状态 + 心情 */
  function shotStatusHtml(look) {
    const tone = String(look.meChatTone || 'online');
    const chat = String(look.meChatText || '在线');
    const mood = String(look.meMoodText || '');
    return '<span class="x-shot-peer-status">' +
      '<i class="tone-' + esc(tone) + '"></i>' +
      '<span class="x-shot-st-chat">' + esc(chat) + '</span>' +
      (mood ? '<span class="x-shot-st-mood">' + esc((look.meMoodEmoji || '') + ' ' + mood) + '</span>' : '') +
    '</span>';
  }
  function shotHtml(shot, fallbackLook, viewId, postCid) {
    if (!shot || !Array.isArray(shot.msgs) || !shot.msgs.length) return '';
    const how = shot.source === 'sms' ? 'sms' : shot.source === 'dm' ? 'dm' : shot.source === 'vchat' ? 'vchat' : shot.source === 'qchat' ? 'qchat' : 'chat';
    const cid = shotCidOf(shot, postCid);
    const baseLook = (shot.look && typeof shot.look === 'object') ? shot.look
      : (fallbackLook && typeof fallbackLook === 'object' ? fallbackLook : null);
    /* 新截图（带 contactId）直接用当时快照；旧截图没有 contactId，名字 / 头像 / 状态
       可能取了主联系人，改按这条动态所属联系人现场解析。live 只在需要时读，
       避免每张卡都解析一遍聊天档案与外观。 */
    const trusted = !!(baseLook && shotLookOwned(baseLook, cid));
    let live = null;
    function getLive() { return live || (live = liveShotLook(how, cid)); }
    /* 旧截图保留原有壁纸 / 气泡风格（默认联系人），但身份字段用现场身份；
       旧的多联系人截图连外观也可能是主联系人的，整块用该联系人的现场外观。 */
    const styleLook = trusted ? baseLook
      : (baseLook && cid && cid !== 'ta' ? getLive() : (baseLook || getLive()));
    const idLook = trusted ? baseLook : getLive();
    const cls = 'xshot-' + (++shotSeq);
    const bgSrc = how === 'chat' ? shotBgSrc(styleLook.bgRef) : '';
    const sv = shotIdentView(how, cid);
    const rawMe = (sv && sv.me) || (POV ? IDENT.peer : IDENT.me) || '用户';
    const meName = String((trusted ? baseLook.meName : '') || idLook.meName || rawMe);
    const fam = String(styleLook.fontFamily || '').replace(/["\\<>]/g, '');
    const screenStyle = how === 'chat' && fam ? 'font-family:"' + fam + '",var(--sans);' : '';
    const ts = Number(shot.at) || Date.now();
    const dateLabel = dayOnly(ts) + ' ' + H.hm(ts);
    const ava = trusted ? shotAvaPair(how, idLook, cid)
      : { me: String(idLook.meAvatar || ''), peer: String(idLook.peerAvatar || '') };
    const peerName = String((trusted ? baseLook.peerName : '') || idLook.peerName || (sv && sv.peer) || (POV ? IDENT.me : IDENT.peer) || '联系人');
    const names = { me: meName, peer: peerName };
    const rows = shot.msgs.map(function (m) { return shotMsgHtml(m, styleLook, ava, names, how); }).join('');
    const custom = how === 'chat' ? shotCustomCss(cls, styleLook) : '';
    const qchatAccent = /^#[0-9a-f]{6}$/i.test(String(styleLook.qchatAccent || '')) ? String(styleLook.qchatAccent) : '#2b6cf6';
    const platformCss = how === 'qchat'
      ? '.' + cls + ' .x-shot-msg.right .x-shot-bubble{background:' + qchatAccent + ';color:#fff;border-color:transparent}'
      : '';
    const head = how === 'chat' ? shotStatusHtml(idLook)
      : how === 'dm' ? '<span class="x-shot-peer-status"><span class="x-shot-handle">' + esc('@' + (String(idLook.meHandle || '').trim() || meName)) + '</span></span>'
      : how === 'vchat' ? '<span class="x-shot-peer-status"><span class="x-shot-st-chat">vchat</span></span>'
      : how === 'qchat' ? '<span class="x-shot-peer-status"><span class="x-shot-st-chat">QQ</span></span>'
      : '';
    return '<div class="x-shot src-' + how + (styleLook.night ? ' night' : '') + ' ' + cls + '"' + (viewId ? ' data-shotview="' + esc(viewId) + '"' : '') + '>' +
      '<div class="x-shot-screen' + (bgSrc ? ' has-bg' : '') + '"' +
        (screenStyle ? ' style="' + esc(screenStyle) + '"' : '') +
        ' data-shot-bg="' + esc(styleLook.bgRef || '') + '"' +
        (styleLook.fontFile && how === 'chat' ? ' data-shot-font="' + esc(styleLook.fontFile) + '" data-shot-cls="' + cls + '"' : '') + '>' +
        (custom ? '<style>' + custom + '</style>' : '') +
        (platformCss ? '<style>' + platformCss + '</style>' : '') +
        '<div class="x-shot-wall" style="' + esc(shotBgStyle(styleLook)) + '"></div>' +
        '<div class="x-shot-topbar">' +
          '<span></span>' +
          '<span class="x-shot-peer">' + (how === 'sms' ? '' : shotAvaHtml('me', styleLook, null, ava)) +
            '<span class="x-shot-peerwrap"><b class="x-shot-peer-name">' + esc(meName) + '</b>' +
            head + '</span>' +
          '</span>' +
          '<span></span>' +
        '</div>' +
        '<div class="x-shot-chat">' +
          (how === 'dm' ? '' : '<div class="x-shot-date">' + esc(dateLabel) + '</div>') + rows +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function applyShotBg(el, src) {
    if (!el || !src) return;
    el.classList.add('has-bg');
    const wall = el.querySelector('.x-shot-wall');
    if (wall) wall.style.backgroundImage = 'url("' + String(src).replace(/"/g, '%22') + '")';
  }
  /* 壁纸 / 上传字体存在 IndexedDB：先同步取，取不到再异步补（结果按引用缓存） */
  function paintShotAssets(root) {
    const scope = root || bodyEl;
    if (!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll('.x-shot-screen[data-shot-bg]').forEach(function (el) {
      const ref = el.dataset.shotBg;
      if (!ref || String(ref).indexOf('mref:') !== 0) return;
      let sync = '';
      try { sync = shotBgSrc(ref); } catch (e) {}
      if (sync) { applyShotBg(el, sync); return; }
      shotLoadRef(ref).then(function (v) { if (v && el.isConnected) applyShotBg(el, v); });
    });
    scope.querySelectorAll('.x-shot-screen[data-shot-font]').forEach(function (el) {
      const ref = el.dataset.shotFont, cls = el.dataset.shotCls;
      if (!ref || !cls) return;
      const done = function (data) {
        if (!data || !el.isConnected || el.querySelector('.x-shot-font-face')) return;
        const fam = 'yanio-shot-' + cls;
        const st = document.createElement('style');
        st.className = 'x-shot-font-face';
        st.textContent = '@font-face{font-family:"' + fam + '";src:url("' +
          String(data).replace(/"/g, '%22') + '");font-display:swap;}' +
          '.' + cls + ' .x-shot-screen{font-family:"' + fam + '",var(--sans);}';
        el.appendChild(st);
      };
      let sync = '';
      try { sync = shotBgSrc(ref); } catch (e) {}
      if (sync) { done(sync); return; }
      shotLoadRef(ref).then(done);
    });
    /* 截图里的聊天图片 / 表情包 / 引用图 / 头像：引用在媒体库 IndexedDB 时异步补地址 */
    scope.querySelectorAll('img[data-shot-img]').forEach(function (img) {
      const ref = img.dataset.shotImg;
      if (!ref || String(ref).indexOf('mref:') !== 0) return;
      let sync = '';
      try { sync = shotBgSrc(ref); } catch (e) {}
      if (sync) { img.src = sync; img.removeAttribute('data-shot-img'); return; }
      shotLoadRef(ref).then(function (v) {
        if (v && img.isConnected) { img.src = v; img.removeAttribute('data-shot-img'); }
      });
    });
    scope.querySelectorAll('[data-shot-ava]').forEach(function (el) {
      const ref = el.dataset.shotAva;
      if (!ref || String(ref).indexOf('mref:') !== 0) return;
      const apply = function (src) {
        if (!src || !el.isConnected) return;
        el.style.backgroundImage = 'url(\'' + String(src).replace(/'/g, '%27') + '\')';
        el.removeAttribute('data-shot-ava');
      };
      let sync = '';
      try { sync = shotBgSrc(ref); } catch (e) {}
      if (sync) { apply(sync); return; }
      shotLoadRef(ref).then(apply);
    });
  }
  /* 私信里从字卡库发来的表情包：mref 先同步取，取不到异步补上 */
  function paintDmStickers() {
    if (!bodyEl) return;
    bodyEl.querySelectorAll('img[data-dm-sticker]').forEach(function (img) {
      const ref = img.dataset.dmSticker;
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (!M || !ref) return;
      let name = ref;
      try { name = M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
      if (M.getRaw) {
        M.getRaw(name).then(function (v) {
          if (v && img.isConnected) { img.src = v; img.classList.remove('x-dm-sticker-pending'); }
        }, function () {});
      }
    });
  }
  function postShotsHtml(m) {
    if (!m) return '';
    const list = Array.isArray(m.shots) && m.shots.length ? m.shots : (m.shot ? [m.shot] : []);
    if (!list.length) return '';
    const firstLook = list[0] && list[0].look && typeof list[0].look === 'object' ? list[0].look : null;
    const pid = String(m.id || '');
    const cid = String(m.byId || '');
    if (list.length === 1) return shotHtml(list[0], firstLook, pid + '|0', cid);
    return '<div class="x-shots">' + list.map(function (s, i) {
      return shotHtml(s, firstLook, pid + '|' + i, cid);
    }).join('') + '</div>';
  }
  function postPhotoList(m) {
    if (!m || !H.photoSrc) return [];
    const raw = [];
    if (Array.isArray(m.photos)) m.photos.forEach(function (s) { if (s) raw.push(String(s)); });
    if (m.photo) raw.push(String(m.photo));
    const seen = {}, urls = [];
    raw.forEach(function (s) {
      if (seen[s]) return;
      seen[s] = 1;
      const u = H.photoSrc({ src: s });
      if (u) { if (!urls.some(function (x) { return x.u === u; })) urls.push({ ref: s, u: u }); return; }
      /* 媒体库还没加载到的 mref：留 data-mref 给媒体库就绪后原地补上，不用整页重画 */
      if (s.indexOf('mref:') === 0) urls.push({ ref: s });
    });
    return urls;
  }
  function postVideoHtml(m) {
    const v = String((m && m.video) || '');
    if (!v || !/^(data:video\/|mref:)/i.test(v)) return '';
    const vp = String((m && m.vposter) || '');
    const dur = Number((m && m.vdur) || 0);
    const durTxt = dur > 0 ? (Math.floor(dur / 60) + ':' + ('0' + Math.round(dur % 60)).slice(-2)) : '';
    const srcAttr = /^mref:/i.test(v) ? ' data-xvideo="' + esc(v) + '"' : ' src="' + esc(v) + '"';
    const posAttr = !vp ? '' : (/^mref:/i.test(vp) ? ' data-xvposter="' + esc(vp) + '"' : ' poster="' + esc(vp) + '"');
    return '<div class="x-post-video">' +
      '<video controls playsinline preload="metadata"' + srcAttr + posAttr + '></video>' +
      (durTxt ? '<span class="x-post-video-dur">' + esc(durTxt) + '</span>' : '') +
    '</div>';
  }
  function paintPostVideos(root) {
    const scope = root || bodyEl;
    if (!scope || !scope.querySelectorAll) return;
    const M = window.Y && window.Y.store && window.Y.store.media;
    Array.prototype.forEach.call(scope.querySelectorAll('video[data-xvideo]'), function (vid) {
      if (vid.dataset.xvideoDone === '1') return;
      const ref = vid.getAttribute('data-xvideo') || '';
      if (!(ref && /^mref:/.test(ref))) { vid.dataset.xvideoDone = '1'; return; }
      const done = function (src) {
        if (!src || !vid.isConnected) return;
        vid.src = src;
        vid.dataset.xvideoDone = '1';
        try { vid.load(); } catch (e) {}
      };
      let s = '';
      try { s = M && M.src ? (M.src(ref) || '') : ''; } catch (e) {}
      if (s) { done(s); return; }
      if (M && M.getRaw && M.nameFrom) {
        M.getRaw(M.nameFrom(ref)).then(function (v) {
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          done(url);
        }, function () {});
      }
    });
    Array.prototype.forEach.call(scope.querySelectorAll('video[data-xvposter]'), function (vid) {
      if (vid.dataset.xvposterDone === '1') return;
      const ref = vid.getAttribute('data-xvposter') || '';
      if (!(ref && /^mref:/.test(ref))) { vid.dataset.xvposterDone = '1'; return; }
      const done = function (src) {
        if (!src || !vid.isConnected) return;
        vid.setAttribute('poster', src);
        vid.dataset.xvposterDone = '1';
      };
      let s = '';
      try { s = M && M.src ? (M.src(ref) || '') : ''; } catch (e) {}
      if (s) { done(s); return; }
      if (M && M.getRaw && M.nameFrom) {
        M.getRaw(M.nameFrom(ref)).then(function (v) {
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          done(url);
        }, function () {});
      }
    });
  }
  function sheetVideoTag() {
    const srcAttr = /^mref:/i.test(composeVideo) ? ' data-xvideo="' + esc(composeVideo) + '"' : ' src="' + esc(composeVideo) + '"';
    const posAttr = !composeVposter ? '' : (/^mref:/i.test(composeVposter) ? ' data-xvposter="' + esc(composeVposter) + '"' : ' poster="' + esc(composeVposter) + '"');
    return '<video controls muted playsinline preload="metadata"' + srcAttr + posAttr + '></video>';
  }
  function postPhotosHtml(m) {
    const vHtml = postVideoHtml(m);
    if (vHtml) return vHtml;
    const urls = postPhotoList(m);
    if (!urls.length) return '';
    const pid = String(m.id || '');
    const imgTag = function (x, i) {
      const ref = ' data-xpostphoto="' + esc(pid + '|' + i) + '"';
      if (x.u) return '<img src="' + esc(x.u) + '"' + ref + ' alt="" loading="lazy" decoding="async" draggable="false">';
      return '<img data-mref="' + esc(x.ref) + '"' + ref + ' alt="" loading="lazy" decoding="async" draggable="false">';
    };
    if (urls.length === 1) {
      return '<div class="x-post-photo' + (m.snow ? ' snow' : '') + '">' + imgTag(urls[0], 0) + '</div>';
    }
    const cols = urls.length >= 3 ? ' cols3' : '';
    return '<div class="x-post-photos' + cols + '">' + urls.map(imgTag).join('') + '</div>';
  }
  /* 联系人撤回（隐藏 / 删除）的动态占位：点「查看原文」展开仍留在本机的原帖 */
  function recallPostHtml(m) {
    const author = postAuthorName(m);
    const aid = postAuthorId(m);
    const ava = avatarFor(author, aid);
    const what = m.hiddenMode === 'delete' ? '删除' : '隐藏';
    const at = Number(m.hiddenAt) || Number(m.at) || Date.now();
    return '<article class="x-item x-recall-item" data-recall-item="' + esc(m.id) + '">' +
      '<span class="x-ava x-userlink" data-xuser="' + esc(author) + '" data-xuid="' + esc(aid) + '"><img src="' + ava + '" alt=""></span>' +
      '<div class="x-main"><div class="x-recall-card">' +
        '<span class="x-recall-ic" aria-hidden="true">↺</span>' +
        '<div class="x-recall-tx">' +
          '<b>' + esc(author) + ' 撤回了一条动态</b>' +
          '<span>' + esc('联系人在 ' + ago(at) + ' ' + what + '了这条动态') + '</span>' +
        '</div>' +
        '<button class="x-recall-btn" type="button" data-xrecall="' + esc(m.id) + '">查看原文</button>' +
      '</div></div>' +
    '</article>';
  }
  function postHtml(m) {
    const st = stats(m);
    const isMe = isMyPost(m);
    const priv = m.vis === 'contacts';
    const author = postAuthorName(m);
    const aid = postAuthorId(m);
    const handle = isMe ? meHandle() : handleFor(author, aid);
    const ava = isMe ? meAvatar() : avatarFor(author, aid);
    const onLike = viewerLiked(m), onRep = viewerReposted(m), onSave = saved.has(m.id);
    const onFav = POV ? postTaFavOn(m, contactId() || 'ta') : !!m.fav;
    const recalled = !POV && !!m.by && !!m.hidden;
    if (recalled && !recallOpen.has(m.id)) return recallPostHtml(m);
    const hiddenTag = (POV || recalled) && m.hidden
      ? '<span class="x-vis">' + IC.lock + (m.hiddenMode === 'delete' ? '已删除' : '已隐藏') + '</span>' : '';
    const recallBar = recalled
      ? '<div class="x-recall-banner"><span>' +
          esc('这条动态已被联系人' + (m.hiddenMode === 'delete' ? '删除' : '隐藏') + '（撤回）；下面是你本机仍保留的原文。') +
        '</span><button type="button" data-xrecall="' + esc(m.id) + '">收起</button></div>'
      : '';
    return '<article class="x-item' + (recalled ? ' x-recalled' : '') + '" data-post="' + esc(m.id) + '">' +
      '<span class="x-ava x-userlink" data-xuser="' + esc(author) + '" data-xuid="' + esc(aid) + '"><img src="' + ava + '" alt=""></span>' +
      '<div class="x-main">' +
        '<div class="x-head">' +
          '<b class="x-name x-userlink" data-xuser="' + esc(author) + '" data-xuid="' + esc(aid) + '">' + esc(author) + '</b>' +
          viaTagHtml(m, 'user') +
          (isMe ? '<span class="x-badge">' + IC.verified + '</span>' : '') +
          (priv ? '<span class="x-vis">' + IC.lock + '仅联系人</span>' : '') +
          hiddenTag +
          '<span class="x-meta">' + esc(handle) + ' · ' + esc(ago(m.at)) + '</span>' +
          '<span class="x-more-wrap"><button class="x-more" type="button" data-xmore="' + esc(m.id) + '" aria-label="更多">' + IC.more + '</button></span>' +
        '</div>' +
        recallBar +
        '<div class="x-text">' + esc(m.text) + '</div>' +
        postShotsHtml(m) +
        postPhotosHtml(m) +
        '<div class="x-acts">' +
          '<button class="x-act reply" type="button" data-xact="reply" data-id="' + esc(m.id) + '" aria-label="回复">' +
            '<span class="x-act-ic">' + IC.reply + '</span><span class="x-act-n">' + fmt(st.reply) + '</span></button>' +
          '<button class="x-act repost' + (onRep ? ' on' : '') + '" type="button" data-xact="repost" data-id="' + esc(m.id) + '" data-base="' + st.repost + '" aria-label="转推">' +
            '<span class="x-act-ic">' + IC.repost + '</span><span class="x-act-n">' + fmt(st.repost + ((onRep && !viewerRepostRecorded(m)) ? 1 : 0)) + '</span></button>' +
          '<button class="x-act like' + (onLike ? ' on' : '') + '" type="button" data-xact="like" data-id="' + esc(m.id) + '" data-base="' + st.like + '" aria-label="喜欢">' +
            '<span class="x-act-ic">' + IC.like + '</span><span class="x-act-n">' + fmt(st.like + ((onLike && !viewerLikeRecorded(m)) ? 1 : 0)) + '</span></button>' +
          '<span class="x-act views" aria-label="查看次数">' +
            '<span class="x-act-ic">' + IC.views + '</span><span class="x-act-n">' + fmt(st.view) + '</span></span>' +
          (!isMe
            ? '<button class="x-act fav' + (onFav ? ' on' : '') + '" type="button" data-xact="fav" data-id="' + esc(m.id) + '" aria-label="收藏">' +
                '<span class="x-act-ic">' + IC.star + '</span></button>'
            : '') +
          '<button class="x-act save' + (onSave ? ' on' : '') + '" type="button" data-xact="save" data-id="' + esc(m.id) + '" aria-label="书签">' +
            '<span class="x-act-ic">' + IC.bookmark + '</span></button>' +
          '<button class="x-act share" type="button" data-xact="share" data-id="' + esc(m.id) + '" aria-label="分享">' +
            '<span class="x-act-ic">' + IC.share + '</span></button>' +
        '</div>' +
        commentsHtml(m) +
      '</div>' +
    '</article>';
  }
  function emptyHtml(title, sub, compose) {
    return '<div class="x-empty"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span>' +
      (compose ? '<button class="x-empty-btn" type="button" data-xfab>写一条</button>' : '') + '</div>';
  }

  /* ---------------- 各页面 ---------------- */
  function homeList() {
    const all = momentsSorted();
    return homeTab === 'following' ? all.filter(m => Date.now() - (m.at || 0) < 864e5) : all;
  }
  function homeHtml() {
    const list = homeList();
    if (!list.length) {
      return homeTab === 'following'
        ? emptyHtml('关注的人还没有新动态', '切换到「为你推荐」看看。', false)
        : emptyHtml('这里还没有动态', '发布第一条，让时间线活起来。', true);
    }
    return pagedPosts(list, 'home');
  }

  function momentSearchFields(m) {
    const author = postAuthorName(m);
    const aid = postAuthorId(m);
    const cmts = (Array.isArray(m.comments) ? m.comments : []).map(function (c) {
      c = c || {};
      return [c.text || '', commentName(c), c.to || '', c.toText || ''].join(' ');
    }).join(' ');
    const at = Number(m.at) || 0;
    return [
      m.text || '', author, handleFor(author, aid), cmts,
      dayLabel(at), RK.dayLabel ? RK.dayLabel(at) : '', H.hm ? H.hm(at) : '',
      (m.photo || (Array.isArray(m.photos) && m.photos.length)) ? '图片' : '',
      (m.shot || (Array.isArray(m.shots) && m.shots.length)) ? '截图' : '',
      isMyPost(m) ? '我 我的动态 我发的' : 'TA 联系人 对方 发的', m.vis === 'contacts' ? '仅联系人可见' : ''
    ];
  }
  function momentSearchList() {
    searchRKState.query = searchQ || '';
    const base = H.S.moments.filter(m => visiblePost(m));
    return RK.filter(base, {
      state: searchRKState,
      ts: m => Number(m.at) || 0,
      fields: momentSearchFields
    }).list.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  }
  function searchResultsHtml() {
    const list = momentSearchList();
    if (!list.length) return '';
    const groups = RK.groups(list, { ts: m => Number(m.at) || 0, state: searchRKState });
    return RK.groupsHtml(groups, {
      state: searchRKState,
      dayItemsClass: 'x-rk-items',
      renderItem: function (m) { return postHtml(m); }
    });
  }
  function paintHighlightDom(root, query) {
    if (!root || !query) return;
    const parsed = RK.parseQuery(query);
    if (!parsed.positives.length) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        let p = node.parentNode;
        while (p && p !== root) {
          if (p.nodeType === 1) {
            const tag = p.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'MARK' || tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'CODE') return NodeFilter.FILTER_REJECT;
          }
          p = p.parentNode;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      const html = RK.highlight(node.nodeValue, parsed);
      if (html.indexOf('rk-mark') < 0) return;
      const span = document.createElement('span');
      span.innerHTML = html;
      if (node.parentNode) node.parentNode.replaceChild(span, node);
    });
  }
  function searchHtml() {
    if (searchQ) {
      const list = momentSearchList();
      return '<div class="x-found" id="x-search-found">' + (list.length ? '找到 ' + list.length + ' 条帖子' : '') + '</div>' +
        (list.length ? '<div id="x-search-rk">' + searchResultsHtml() + '</div>' : emptyHtml('没有找到相关帖子', '换个词试试，或者发一条。', false));
    }
    const recent = searchHistoryStrings().slice(0, 6);
    const tr = trends();
    return (recent.length
      ? '<div class="x-sec-head"><b>最近</b><button type="button" data-xclear-search>清除</button></div>' +
        '<div class="x-recent">' + recent.map((q, i) =>
          '<div class="x-recent-row">' +
            '<button class="x-recent-go" type="button" data-xhist="' + esc(q) + '">' + IC.clock + '<span class="x-recent-q">' + esc(q) + '</span></button>' +
            '<button class="x-recent-del" type="button" data-xhist-del="' + i + '" aria-label="删除">×</button>' +
          '</div>').join('') + '</div>'
      : '') +
      '<div class="x-sec-head"><b>今天的热门</b></div>' +
      (tr.length
        ? tr.map(t => '<button class="x-trend" type="button" data-xtrend="' + esc(t.topic) + '">' +
            '<small>趋势 · ' + t.cat + '</small><b>' + esc(t.topic) + '</b><span>' + fmt(t.posts) + ' 帖子</span></button>').join('')
        : emptyHtml('还没有热门话题', '先发几条动态吧。', false));
  }

  function notifHtml() {
    const all = notifList();
    const FILTERS = [
      ['all', '全部'], ['like', '赞'], ['reply', '评论'], ['repost', '转推'], ['post', '偷发动态']
    ];
    const active = FILTERS.some(function (f) { return f[0] === notifFilter; }) ? notifFilter : 'all';
    const counts = {};
    all.forEach(function (n) { counts[n.kind] = (counts[n.kind] || 0) + 1; });
    const chips = '<div class="x-nfilter" role="tablist" aria-label="通知来源筛选">' +
      FILTERS.map(function (f) {
        const key = f[0];
        const cnt = key === 'all' ? all.length : (counts[key] || 0);
        return '<button class="x-nfchip' + (key === active ? ' on' : '') + '" type="button" role="tab" aria-selected="' +
          (key === active ? 'true' : 'false') + '" data-xnotif-filter="' + key + '">' + f[1] +
          '<i>' + cnt + '</i></button>';
      }).join('') + '</div>';
    if (!all.length) return chips + emptyHtml('暂时没有通知', '有新动静会出现在这里。', false);
    const list = active === 'all' ? all : all.filter(function (n) { return n.kind === active; });
    if (!list.length) return chips + emptyHtml('这个来源还没有通知', '换个来源看看。', false);
    const labels = { like: '喜欢了你的帖子', repost: '转推了你的帖子', reply: '回复了你的帖子', post: '用手机发了一条动态', follow: '关注了你' };
    const selfLabels = { like: '喜欢了自己的帖子', reply: '评论了自己的帖子', repost: '转推了自己的帖子' };
    return chips + list.map(n => {
      const glyph = n.kind === 'follow' ? IC.personFill
        : n.kind === 'like' ? IC.like
        : n.kind === 'reply' ? IC.reply
        : n.kind === 'post' ? IC.plus : IC.repost;
      const label = n.label || (n.toMe ? '回复了你的评论' : (n.self ? (selfLabels[n.kind] || labels[n.kind]) : labels[n.kind]));
      return '<button class="x-notif" type="button" data-xnotif="' + esc(n.id) + '">' +
        '<span class="x-notif-ava x-userlink" data-xuser="' + esc(n.actor) + '" data-xuid="' + esc(n.byId || '') + '"><img src="' + avatarFor(n.actor, n.byId || '') + '" alt=""><i class="' + n.kind + '">' + glyph + '</i></span>' +
        '<span class="x-notif-main">' +
          '<span class="x-notif-text"><b class="x-userlink" data-xuser="' + esc(n.actor) + '" data-xuid="' + esc(n.byId || '') + '">' + esc(n.actor) + '</b> ' + label +
            (n.kind === 'reply' ? '「' + esc(n.quote) + '」' : '') +
            (n.viaPhone ? '<i class="x-notif-via">由 ' + esc(n.viaName || n.actor) + ' 发送</i>' : '') + '</span>' +
          (n.snippet ? '<span class="x-notif-snip">' + esc(n.snippet) + '</span>' : '') +
          '<span class="x-notif-time">' + esc(ago(n.at)) + '</span>' +
        '</span>' +
        (!seenNotif.has(n.id) ? '<i class="x-unread"></i>' : '') +
      '</button>';
    }).join('');
  }

  function dmLastAt(t) {
    const last = lastOf(t);
    return Number(last && last.at) || Number(t && t.at) || 0;
  }
  function dmListFields(t) {
    const last = lastOf(t);
    const nm = dmPeerName(t);
    const lc = last && last.kind !== 'image' && last.kind !== 'gif' && window.Y && window.Y.links ? window.Y.links.first(last.text || '') : '';
    const preview = last && last.kind === 'video' ? '[视频]' : last && last.kind === 'image' ? '[图片]' : last && last.kind === 'gif' ? '[GIF]' : lc ? window.Y.links.meta(lc).title : (last ? (last.text || msgPreview(last)) : '');
    const at = dmLastAt(t);
    return [
      nm || '', handleFor(nm || '', POV ? '' : threadCid(t)), preview || '',
      dayLabel(at), RK.dayLabel ? RK.dayLabel(at) : '',
      (POV ? '' : (t.id || ''))
    ];
  }
  function dmListFiltered() {
    const ts = dmThreads().slice().sort((a, b) => dmLastAt(b) - dmLastAt(a));
    return RK.filter(ts, { state: dmListState, ts: dmLastAt, fields: dmListFields }).list;
  }
  function dmUnreadCount(t) {
    if (!t) return 0;
    const last = lastTalkOf(t);
    const fromOther = POV ? last && last.from === 'me' : last && last.from === 'them';
    if (!fromOther || last.viaPhone || readThreads.has(t.id)) return 0;
    if (!POV) {
      const C = contactsApi();
      const cid = threadCid(t);
      if (C && typeof C.unreadDm === 'function' && cid) {
        try {
          const n = Math.floor(Number(C.unreadDm(cid)) || 0);
          if (n > 0) return n;
        } catch (e) {}
      }
    }
    const since = Number(dmRead[t.id]) || 0;
    let n = 0;
    (t.msgs || []).forEach(function (m) {
      if (!m) return;
      const fromThem = POV ? m.from === 'me' : m.from === 'them';
      if (!fromThem || m.viaPhone) return;
      if ((Number(m.at) || 0) > since) n++;
    });
    return n;
  }
  function dmRowHtml(t, parsed) {
    const last = lastOf(t);
    const unread = dmUnreadCount(t);
    const nm = dmPeerName(t);
    const lc = last && last.kind !== 'image' && last.kind !== 'gif' && window.Y && window.Y.links ? window.Y.links.first(last.text || '') : '';
    const preview = last && last.kind === 'image'
      ? '[图片]'
      : last && last.kind === 'gif'
        ? '[GIF]'
        : last && last.kind === 'poke'
          ? msgPreview(last)
          : lc ? window.Y.links.meta(lc).title : (last ? (last.text || msgPreview(last)) : '还没有消息');
    const hi = v => parsed ? RK.highlight(v || '', parsed) : esc(v || '');
    const cid = POV ? '' : threadCid(t);
    return '<button class="x-dm-row" type="button" data-xdm="' + esc(t.id) + '">' +
      '<span class="x-ava x-userlink" data-xuser="' + esc(nm) + '" data-xuid="' + esc(cid) + '"><img src="' + avatarFor(nm || '?', cid) + '" alt=""></span>' +
      '<span class="x-dm-main">' +
        '<span class="x-dm-top"><b>' + hi(nm || '联系人') + '</b><span class="x-badge">' + IC.verified + '</span><span>' + hi(handleFor(nm || '', cid)) + '</span>' +
          '<time>' + esc(last ? ago(last.at) : '') + '</time></span>' +
        '<span class="x-dm-last">' + hi(preview) + '</span>' +
      '</span>' +
      (unread ? '<b class="x-dm-unread" title="未读 ' + unread + ' 条">' + (unread > 99 ? '99+' : unread) + '</b>' : '') +
    '</button>';
  }
  function dmRowsHtml() {
    const all = dmThreads().slice().sort((a, b) => dmLastAt(b) - dmLastAt(a));
    const ts = dmListFiltered();
    if (!all.length) return '<div class="x-empty"><b>还没有私信</b><span>这里会显示你和联系人的对话。</span></div>';
    if (!ts.length) return '<div class="rk-empty">没有找到相关私信。<br>换个名字、关键词或日期试试。</div>';
    const parsed = RK.parseQuery(dmListState.query);
    const groups = RK.groups(ts, { ts: dmLastAt, state: dmListState });
    return RK.groupsHtml(groups, {
      state: dmListState,
      dayItemsClass: 'x-dm-items',
      renderItem: function (t) { return dmRowHtml(t, parsed); }
    });
  }
  function dmListHtml() {
    const all = dmThreads().slice().sort((a, b) => dmLastAt(b) - dmLastAt(a));
    const filtered = dmListFiltered();
    const has = RK.stateHasFilter(dmListState);
    return '<div class="x-dm-rk" id="x-dm-rk">' +
      '<div class="x-dm-searchrow">' +
        '<label class="x-dm-searchbox">' +
          '<svg class="x-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="7"/><path d="M16 16l4.6 4.6"/></svg>' +
          '<input id="x-dm-q" data-rk-q type="search" autocomplete="off" spellcheck="false" maxlength="60" placeholder="搜索私信" aria-label="搜索私信" value="' + esc(dmListState.query || '') + '">' +
          '<button type="button" class="x-dm-qclear" data-rk-clear aria-label="清除搜索"' + (String(dmListState.query || '') ? '' : ' hidden') + '>' + IC.close + '</button>' +
        '</label>' +
        '<span class="x-dm-rkcount" data-rk-count>' + esc(RK.countText(filtered.length, all.length, has)) + '</span>' +
      '</div>' +
      '<div class="x-dm-rkfold">' +
        '<span class="x-dm-rkhint">名字 / 消息 / 日期 · 空格并列 · -排除</span>' +
        '<span class="x-dm-rktools">' +
          '<button type="button" data-rk-openall>展开全部</button>' +
          '<button type="button" data-rk-closeall>收起全部</button>' +
        '</span>' +
      '</div>' +
      '<div id="x-dm-list">' + dmRowsHtml() + '</div>' +
    '</div>';
  }

  /* ---------- 私信会话内搜索（RecordKit 时间段折叠 + 精确搜索 + 跳转） ---------- */
  const X_DM_AVA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5c-4.4 0-8 2.9-8 6.5 0 1.9 1 3.6 2.6 4.8-.2 1.1-.74 2.1-1.58 2.95 1.64-.14 3.12-.7 4.3-1.6.86.24 1.77.35 2.68.35 4.4 0 8-2.9 8-6.5s-3.6-6.5-8-6.5z"/></svg>';
  function dmMsgsOf(t) { return (t && Array.isArray(t.msgs)) ? t.msgs : []; }
  function dmMsgPreview(m) {
    const k = String(m && m.kind || '');
    if (k === 'gift') {
      const g = m && m.gift && typeof m.gift === 'object' ? m.gift : {};
      return '[礼物] ' + (g.name || String(m.text || '').replace(/^\[礼物\]\s*/, '') || '一份礼物');
    }
    if (k === 'music') {
      const mu = m && m.music && typeof m.music === 'object' ? m.music : {};
      return (mu.invite || mu.inviteId ? '[一起听] ' : '[音乐] ') + (mu.title || String(m.text || '').trim() || '分享音乐');
    }
    const pre = k === 'poke' ? '[拍一拍] ' : /^(image|pic|gif)$/.test(k) ? '[图片] ' : k === 'sticker' ? '[表情] ' : k === 'voice' ? '[语音] ' : k === 'card' ? '[字卡] ' : k === 'link' ? '[网页] ' : '';
    let txt = String(m && m.text || '');
    if (m && m.quote && m.quote.text) txt += ' 引用：' + String(m.quote.text);
    return (pre + txt).trim() || '[私信]';
  }
  function dmSearchFields(m) {
    const t = Number(m && m.at) || 0;
    const mine = POV ? m.from === 'them' : m.from === 'me';
    const k = String(m && m.kind || 'text');
    const kw = k === 'poke' ? '拍一拍' : /^(image|pic|gif|sticker)$/.test(k) ? '图片 表情' : k === 'voice' ? '语音' : k === 'gift' ? '礼物 礼物卡' : '文字';
    return [dmMsgPreview(m), mine ? '我 我发的 发送' : 'TA 联系人 对方 收到', kw,
      (m && (m.fav || m.taFav || m.taSelfFav || (m.taFavByContact && Object.keys(m.taFavByContact).length))) ? '收藏 星标' : '',
      dayLabel(t), H.hm ? H.hm(t) : '', RK.dayLabel ? RK.dayLabel(t) : ''];
  }
  function dmSearchBase() {
    const arr = dmMsgsOf(threadOf(dmId)).slice();
    if (dmThreadScope === 'mine') return arr.filter(m => m && (POV ? m.from === 'them' : m.from === 'me'));
    if (dmThreadScope === 'ta') return arr.filter(m => m && !(POV ? m.from === 'them' : m.from === 'me'));
    if (dmThreadScope === 'pic') return arr.filter(m => m && /^(image|pic|gif|sticker|voice)$/.test(String(m.kind || '')));
    if (dmThreadScope === 'fav') return arr.filter(m => m && (m.fav || m.taFav || m.taSelfFav || (m.taFavByContact && Object.keys(m.taFavByContact).length)));
    return arr;
  }
  function dmSearchFiltered() {
    return RK.filter(dmSearchBase(), { state: dmThreadState, ts: m => Number(m && m.at) || 0, fields: dmSearchFields }).list;
  }
  function dmSearchListHtml() {
    const all = dmMsgsOf(threadOf(dmId));
    if (!all.length) return '<div class="x-dms-empty">还没有消息。</div>';
    const list = dmSearchFiltered().slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    if (!list.length) return '<div class="x-dms-empty">没有找到匹配的消息。</div>';
    const parsed = RK.parseQuery(dmThreadState.query);
    const shown = list.slice(0, 200);
    const groups = RK.groups(shown, { ts: m => Number(m && m.at) || 0, state: dmThreadState, sort: false });
    let html = RK.groupsHtml(groups, {
      state: dmThreadState,
      dayItemsClass: 'x-dms-items',
      renderItem: function (m) {
        const idx = all.indexOf(m);
        const t = Number(m.at) || 0;
        const mine = POV ? m.from === 'them' : m.from === 'me';
        const when = (RK.dayLabel ? RK.dayLabel(t) : dayLabel(t)) + (H.hm ? ' ' + H.hm(t) : '');
        let snip = dmMsgPreview(m);
        if (snip.length > 180) snip = snip.slice(0, 180) + '…';
        return '<button type="button" class="x-dms-hit" data-xdm-hit="' + idx + '">' +
          '<span class="x-dms-ava ' + (mine ? 'me' : 'them') + '" aria-hidden="true">' + X_DM_AVA + '</span>' +
          '<span class="x-dms-main">' +
            '<span class="x-dms-hit-top"><b>' + (mine ? '我' : 'TA') + '</b><time>' + esc(when) + '</time></span>' +
            '<span class="x-dms-text">' + (parsed ? RK.highlight(snip, parsed) : esc(snip)) + '</span>' +
          '</span>' +
        '</button>';
      }
    });
    if (list.length > 200) html += '<p class="x-dms-note">只显示前 200 条，共 ' + list.length + ' 条匹配。</p>';
    return html;
  }
  function dmSearchRefresh() {
    if (!xRecordOverlay) return;
    const box = xRecordOverlay.querySelector('#xdmSearchList');
    if (box) box.innerHTML = dmSearchListHtml();
    const cnt = xRecordOverlay.querySelector('[data-rk-count]');
    if (cnt) cnt.textContent = RK.countText(dmSearchFiltered().length, dmMsgsOf(threadOf(dmId)).length, RK.stateHasFilter(dmThreadState) || dmThreadScope !== 'all');
    xRecordOverlay.querySelectorAll('[data-xdm-scope]').forEach(b => b.classList.toggle('on', b.dataset.xdmScope === dmThreadScope));
  }
  function closeXOverlay() {
    if (!xRecordOverlay) return;
    xRecordOverlay.hidden = true;
  }
  function dmJumpTo(idx) {
    closeXOverlay();
    const t = threadOf(dmId);
    if (!t) return;
    const total = dmMsgsOf(t).length;
    const need = total - idx;
    if (need > dmShown) {
      dmShown = Math.min(total, need);
      refreshDmBody(t, true);
    }
    requestAnimationFrame(function () {
      const body = bodyEl && bodyEl.querySelector('.x-dm-body');
      const el = body && body.querySelector('[data-mi="' + Number(idx) + '"]');
      if (!el) return;
      try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
      el.classList.add('rk-jump-hit');
      setTimeout(function () { try { el.classList.remove('rk-jump-hit'); } catch (e) {} }, 1600);
    });
  }
  function ensureXOverlay() {
    const host = bodyEl && bodyEl.querySelector('.x-shell');
    if (!host) return;
    if (xRecordOverlay && xRecordOverlay.isConnected && host.contains(xRecordOverlay)) return;
    xRecordOverlay = document.createElement('section');
    xRecordOverlay.className = 'x-dms';
    xRecordOverlay.id = 'xRecordOverlay';
    xRecordOverlay.setAttribute('role', 'dialog');
    xRecordOverlay.setAttribute('aria-modal', 'true');
    xRecordOverlay.setAttribute('aria-label', '搜索私信记录');
    xRecordOverlay.hidden = true;
    const SCOPES = [['all', '全部'], ['mine', '我发的'], ['ta', 'TA 发的'], ['pic', '图片/表情'], ['fav', '收藏']];
    xRecordOverlay.innerHTML =
      '<header class="x-dms-top">' +
        '<button type="button" class="x-hbtn x-dms-back" data-xdm-search-close aria-label="返回私信">' + IC.chev + '</button>' +
        '<label class="x-dms-field">' +
          '<span class="x-dms-ico" aria-hidden="true">' + IC.search + '</span>' +
          '<input id="xdm-q" data-rk-q type="search" autocomplete="off" spellcheck="false" maxlength="60" placeholder="搜索私信记录" aria-label="搜索私信记录" value="' + esc(dmThreadState.query || '') + '">' +
          '<button type="button" class="x-dms-clear" data-rk-clear aria-label="清除搜索"' + (String(dmThreadState.query || '') ? '' : ' hidden') + '>' + IC.close + '</button>' +
        '</label>' +
      '</header>' +
      '<div class="x-dms-scopes" role="group" aria-label="搜索范围">' +
        SCOPES.map(s => '<button type="button" data-xdm-scope="' + s[0] + '">' + s[1] + '</button>').join('') +
      '</div>' +
      '<div class="x-dms-tools">' +
        '<span class="x-dms-count" data-rk-count></span>' +
        '<span class="x-dms-fold">' +
          '<button type="button" data-rk-openall>展开全部</button>' +
          '<button type="button" data-rk-closeall>收起全部</button>' +
        '</span>' +
        '<span class="x-dms-dates">' +
          '<label>从<input type="date" data-rk-from aria-label="开始日期" value="' + esc(dmThreadState.from || '') + '"></label>' +
          '<label>到<input type="date" data-rk-to aria-label="结束日期" value="' + esc(dmThreadState.to || '') + '"></label>' +
          '<button type="button" data-rk-reset>重置筛选</button>' +
        '</span>' +
      '</div>' +
      '<div id="xdmSearchList" class="x-dms-list"></div>';
    host.appendChild(xRecordOverlay);
    RK.bind(xRecordOverlay, { state: dmThreadState, onChange: dmSearchRefresh });
    xRecordOverlay.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target.closest('[data-xdm-search-close]')) { closeXOverlay(); return; }
      const sc = e.target.closest('[data-xdm-scope]');
      if (sc) { dmThreadScope = sc.dataset.xdmScope || 'all'; dmSearchRefresh(); return; }
      const hit = e.target.closest('[data-xdm-hit]');
      if (hit) dmJumpTo(Number(hit.dataset.xdmHit));
    });
  }
  function openDmThreadSearch() {
    if (!dmId) return;
    if (dmSearchThreadId !== dmId) {
      dmSearchThreadId = dmId;
      dmThreadState.query = '';
      dmThreadState.from = '';
      dmThreadState.to = '';
      dmThreadState.open = {};
      dmThreadScope = 'all';
    }
    ensureXOverlay();
    if (!xRecordOverlay) return;
    xRecordOverlay.hidden = false;
    dmSearchRefresh();
    setTimeout(function () {
      const i = xRecordOverlay && xRecordOverlay.querySelector('[data-rk-q]');
      if (i) { try { i.focus(); } catch (e) {} }
    }, 30);
  }
  function dmDayFoldToggle(head) {
    if (!head) return;
    const folded = !head.classList.contains('is-folded');
    if (folded) { if (!head.dataset.orig) head.dataset.orig = head.textContent; }
    let n = head.nextElementSibling, count = 0;
    while (n) {
      if (n.classList && n.classList.contains('x-dm-day')) break;
      if (folded) { n.hidden = true; count++; }
      else n.hidden = false;
      n = n.nextElementSibling;
    }
    head.classList.toggle('is-folded', folded);
    if (folded) head.textContent = (head.dataset.orig || '') + ' · 已折叠 ' + count + ' 条';
    else head.textContent = head.dataset.orig || head.textContent;
  }

  function dmBodyInner(t) {
    const all = t.msgs || [];
    const total = all.length;
    const start = Math.max(0, total - dmShown);
    const msgs = all.slice(start);
    let html = '';
    if (!total) html += '<div class="x-dm-empty">还没有消息，发一条开始吧</div>';
    if (start > 0) {
      html += '<button class="x-dm-more" type="button" data-xdm-more>上滑加载更早消息</button>';
    }
    let day = '';
    const L = window.Y && window.Y.links;
    /* 小标写真实按键人：from:them 是我用梦角手机发的→标我的昵称；
       from:me 是梦角偷用我手机发的→标梦角昵称 */
    const viaMark = (m, center) => {
      if (!m.viaPhone && !m.fwdVia) return '';
      const realName = m.viaPhone
        ? viaNameFor(m, t, m.from === 'me' ? dataContactName(t) : dataUserName())
        : (m.fwdVia === 'contact' ? dataContactName(t) : dataUserName());
      return '<div class="x-dm-via ' + ((POV ? m.from === 'them' : m.from === 'me') ? 'me' : 'them') +
        (center ? ' center' : '') + '">由 ' + esc(realName) + ' 发送</div>';
    };
    let legacyPokeMap = null;
    let renderConf = null;
    let dmCid = '';
    try {
      dmCid = (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : '') || contactId();
      if (typeof H.smsLegacyPokeMap === 'function') legacyPokeMap = H.smsLegacyPokeMap(dmCid);
      const R = window.Y && window.Y.reply;
      if (R && R.load) {
        const allCfg = R.load(dmCid);
        renderConf = R.cfgFor ? R.cfgFor('dm', allCfg) : allCfg;
      }
    } catch (e) {}
    /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
    const dmHeartHtml = function (m) {
      if (POV || !m || m.from !== 'them' || m.viaPhone) return '';
      const Hrt = window.Y && window.Y.heart;
      if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
      const hr = Hrt.forMessage('dm', dmCid, {
        id: m.id, at: m.at, from: m.from, kind: m.kind || 'text',
        text: m.text || m.img || m.src || ''
      });
      return hr ? Hrt.html(hr, 'x-dm-hr') : '';
    };
    const lineOpen = function (side, m, mi) {
      return '<div class="x-dm-line ' + side + (dmHeartHtml(m) ? ' has-hr' : '') + '" data-mi="' + mi + '">';
    };
    msgs.forEach((m, idx) => {
      const mi = start + idx;
      const d = dayOnly(m.at);
      if (d !== day) { day = d; html += '<div class="x-dm-day">' + esc(d) + '</div>'; }
      const me = POV ? m.from === 'them' : m.from === 'me';
      const side = me ? 'me' : 'them';
      if (m.kind === 'call') {
        html += '<div class="x-dm-line"><div class="x-dm-poke-line x-dm-call-line" data-mi="' + mi + '">' + esc(m.text || '') + '</div></div>';
        return;
      }
      if (m.recalled) {
        const who = me ? '你' : (POV ? dataUserName() : dataContactName(t));
        html += '<div class="x-dm-line"><div class="x-dm-poke-line x-dm-recalled" data-mi="' + mi + '">' + esc(who + '撤回了一条消息') + '</div></div>';
        return;
      }
      if (m.fwdCard) {
        const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(m.fwdCard, m.fwd) : '';
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble x-dm-fwd-card ' + side + '">' + fcHtml + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'gift') {
        const g = m.gift && typeof m.gift === 'object' ? m.gift : {};
        const name = String(g.name || '').trim() || String(m.text || '').replace(/^\[礼物\]\s*/, '').trim() || '一份礼物';
        const note = String(g.note || g.wish || '').trim();
        const graw = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
        const gsync = graw ? shotBgSrc(graw) : '';
        const art = gsync ? '<img src="' + esc(gsync) + '" alt="">'
          : (graw.indexOf('mref:') === 0 ? '<img data-dm-sticker="' + esc(graw) + '" alt="" class="x-dm-gift-img x-dm-sticker-pending">' : esc(String(g.emoji || '🎁').trim() || '🎁'));
        const hasImg = !!(gsync || graw);
        const fen = Math.max(0, Math.round(Number(g.fen) || 0));
        const tag = '礼物' + (fen > 0 ? ' · ¥' + (fen / 100).toFixed(2) : '');
        const ga = window.YanioGiftCard && typeof window.YanioGiftCard.attr === 'function' ? window.YanioGiftCard.attr(g) : '';
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble x-dm-gift ' + side + '"' + (ga ? ' data-ygift="' + esc(ga) + '" role="button" tabindex="0"' : '') + '>' +
            '<span class="x-dm-gift-art' + (hasImg ? ' has-img' : '') + '" aria-hidden="true">' + art + '</span>' +
            '<span class="x-dm-gift-main"><b>' + esc(name) + '</b>' + (note ? '<em>' + esc(note) + '</em>' : '') + '</span>' +
            '<span class="x-dm-gift-tag">' + esc(tag) + '</span>' +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'music') {
        if (H && H.chatBox && H.chatBox.music && typeof H.chatBox.music.cardHtml === 'function') {
          html += lineOpen(side, m, mi) +
            '<div class="x-dm-bubble x-dm-music ' + side + '">' + H.chatBox.music.cardHtml(m) + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
          html += viaMark(m);
          return;
        }
        const mu = m.music && typeof m.music === 'object' ? m.music : {};
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble ' + side + '">' + esc((mu.invite || mu.inviteId ? '[一起听] ' : '[音乐] ') + (mu.title || m.text || '')) + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'wenxin') {
        const wq = (m.wenxin && typeof m.wenxin === 'object') ? m.wenxin : {};
        const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
        const qtype = String(wq.qtype || '');
        const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
        const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
        const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
        const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble x-dm-wenxin ' + side + '" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="dm" data-wxcid="' + esc(String(m.wxcid || dmCid || '')) + '">' +
            '<span class="x-dm-wx-top"><i>?</i><b>问心 · ' + esc(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
            '<span class="x-dm-wx-q">' + esc(qtext) + '</span>' +
            (opts.length ? '<span class="x-dm-wx-opts">' + opts.map(function (o, oi) { return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</span>' : '') +
            (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'touch' || m.type === 'touch') {
        const tc = (m.touch && typeof m.touch === 'object') ? m.touch : {};
        const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
        const note = String(tc.note || '').trim();
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble x-dm-touch ' + side + '">' +
            '<span class="x-dm-touch-top"><i class="x-dm-touch-ic" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></i><b>触碰</b></span>' +
            (acts.length ? '<span class="x-dm-touch-acts">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</span>' : '') +
            (note ? '<span class="x-dm-touch-note">「' + esc(note) + '」</span>' : '') +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'video') {
        const vref = m.img || '';
        const vp = m.poster || '';
        const vdur = Number(m.dur) || 0;
        const vdurTxt = vdur > 0 ? Math.floor(vdur / 60) + ':' + ('0' + Math.round(vdur % 60)).slice(-2) : '';
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble media x-dm-video ' + side + '">' +
            '<video controls playsinline preload="metadata"' +
              (vref ? ' data-xvideo="' + esc(vref) + '"' : '') +
              (vp ? ' data-xvposter="' + esc(vp) + '"' : '') +
            '></video>' +
            (vdurTxt ? '<span class="x-post-video-dur">' + esc(vdurTxt) + '</span>' : '') +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      /* 回话字卡 / 跨页转发会把带图表情包存成 kind='image'（可能带 src 或 img + sticker）；
         这类图要按表情包尺寸渲染，跟用户自己发的 kind:'sticker' 一致 */
      const cardSticker = dmIsSticker(m);
      if ((m.kind === 'image' || m.kind === 'gif') && !cardSticker) {
        const ref = m.img || m.src || '';
        let src = mediaDisplaySrc(ref);
        if (!src) src = H.photoSrc ? H.photoSrc({ src: ref }) : ref;
        if (!src && ref && window.Y && window.Y.store && window.Y.store.media) {
          src = window.Y.store.media.raw(ref) || '';
        }
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble media ' + side + (m.kind === 'gif' ? ' gif' : '') + (m.snow ? ' snow' : '') + '" data-xdm-img="' + esc(src || '') + '">' +
            (src ? '<img src="' + esc(src) + '" alt="" decoding="async" draggable="false">' : '<span class="x-dm-media-ph">图片</span>') +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      /* 从聊天转过来的表情包 / 语音：保留原生样式，不再只剩一串文字 */
      if (m.kind === 'sticker' || cardSticker) {
        const ref = m.src || m.img || '';
        /* 字卡库的表情包存在 IndexedDB，先同步取；取不到再异步补 */
        const src = shotBgSrc(ref);
        const body = src
          ? '<img src="' + esc(src) + '" alt="' + esc(m.alt || m.text || '表情') + '">'
          : ref
            ? '<img data-dm-sticker="' + esc(ref) + '" alt="' + esc(m.alt || m.text || '表情') + '" class="x-dm-sticker-pending">'
            : '<span>' + esc(m.text || '') + '</span>';
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble sticker ' + side + '">' + body + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      if (m.kind === 'voice') {
        const dur = String(Math.max(0, Number(m.dur) || 4)).padStart(2, '0');
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble voice ' + side + '"' + (m.audio ? ' data-dm-voice="' + mi + '" role="button" tabindex="0"' : '') + '>' +
            '<span class="x-dm-voice-ic" aria-hidden="true">▶</span>' +
            '<em>0:' + dur + '</em>' +
          '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      /* 大透明 emoji：不套气泡，整条就是一颗大表情（小气泡 emoji 就是普通文字消息） */
      if (m.kind === 'emoji' && m.big) {
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bigemoji">' + esc(m.text || '') + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
        html += viaMark(m);
        return;
      }
      /* 拍一拍：居中一行系统话，动作原文按发送时的格式现拼；不套气泡 */
      const legacyPoke = (m.kind === 'poke' || !legacyPokeMap || typeof H.smsLegacyPoke !== 'function')
        ? null : H.smsLegacyPoke(m, legacyPokeMap, 'dm', renderConf);
      if (m.kind === 'poke' || legacyPoke) {
        const pm = m.kind === 'poke' ? m : legacyPoke;
        const R = window.Y && window.Y.reply;
        let pline;
        if (R && R.pokeSay) {
          pline = R.pokeSay(pm.from, pm.text || '', { me: dataUserName(), peer: dataContactName(t) }, pm.pokeFmt || 'std', pm.pokeTpl || '');
        } else {
          const who = pm.from === 'me' ? dataUserName() : dataContactName(t);
          pline = who + (pm.text ? (' ' + pm.text) : ' 拍了拍你');
        }
        html += '<div class="x-dm-line"><div class="x-dm-poke-line" data-mi="' + mi + '">' + esc(pline) + '</div></div>';
        html += viaMark(m, true);
        return;
      }
      /* 文字里认出网址：气泡只留文字（去掉重复的原始网址），下面补一张可点的链接卡；整条只发了网址就只留卡片 */
      const url = L ? L.first(m.text || '') : '';
      const split = (url && L && L.split) ? L.split(m.text || '') : { rest: m.text || '' };
      const rest = split.rest;
      const onlyLink = !!(url && !rest);
      if (!onlyLink) {
        const shown = rest || m.text || '';
        const V = window.YanioVoiceUI;
        const speak = (V && typeof V.btnHTML === 'function' && (side === 'them' || (V.allowMine && V.allowMine())))
          ? V.btnHTML(shown, side !== 'them', dmCid) : '';
        html += lineOpen(side, m, mi) +
          '<div class="x-dm-bubble ' + side + '">' + dmQuoteHtml(m, t) + esc(shown) + speak + '</div>' + dmFavMark(m) + dmHeartHtml(m) + '</div>';
      }
      if (url) {
        html += (onlyLink ? lineOpen(side, m, mi) : '<div class="x-dm-line ' + side + '" data-mi="' + mi + '">') +
          '<div class="x-dm-bubble ' + side + ' x-dm-lcard" data-fwd="' + esc(url) + '">' + L.html(url, { title: m.linkTitle || '', desc: m.linkDesc || '' }) + '</div>' +
        '</div>';
      }
      html += viaMark(m);
    });
    const lastMsg = msgs[msgs.length - 1];
    const lastMine = lastMsg && (POV ? lastMsg.from === 'them' : lastMsg.from === 'me');
    if (lastMine && (dmRead[t.id] || 0) >= (Number(lastMsg.at) || 0)) {
      html += '<div class="x-dm-seen">已读</div>';
    }
    if (dmTyping[t.id]) {
      /* 重建 DOM 时按已等待时间偏移，三个点接着原相位跳动 */
      const elapsed = Math.max(0, (Date.now() - dmTyping[t.id]) / 1000);
      const delays = [0, .15, .3].map(function (d) {
        return ' style="animation-delay:' + (d - elapsed).toFixed(3) + 's"';
      });
      html += '<div class="x-dm-line them x-dm-typing-line"><div class="x-dm-bubble them x-dm-typing">' +
        '<i' + delays[0] + '></i><i' + delays[1] + '></i><i' + delays[2] + '></i></div></div>';
    }
    return html;
  }
  function dmThreadHtml() {
    const t = threadOf(dmId);
    if (!t) return emptyHtml('会话不存在', '返回私信列表看看。', false);
    return '<div class="x-dm-body">' + dmBodyInner(t) + '</div>';
  }
  function dmScrollEl() { return bodyEl ? $('#x-scroll', bodyEl) : null; }
  function dmPinBottomNow() {
    if (!dmHoldBottom || page !== 'dm' || !dmId) return;
    const sc = dmScrollEl();
    if (sc) sc.scrollTop = sc.scrollHeight;
  }
  function dmPinBottomSoon() {
    dmPinBottomNow();
    if (dmPinRaf) cancelAnimationFrame(dmPinRaf);
    dmPinRaf = requestAnimationFrame(function () {
      dmPinRaf = 0;
      dmPinBottomNow();
    });
  }
  /* 私信里的图片（含异步补上的字卡表情）：载入后高度才撑开，贴底状态下跟着再贴一次 */
  function dmWatchImages() {
    if (!bodyEl) return;
    bodyEl.querySelectorAll('.x-dm-body img').forEach(function (img) {
      if (img.dataset.dmPinBound) return;
      img.dataset.dmPinBound = '1';
      const settle = function () {
        if (dmHoldBottom && page === 'dm' && dmId) dmPinBottomSoon();
      };
      img.addEventListener('load', settle);
      img.addEventListener('error', settle);
      if (img.complete && img.naturalWidth) settle();
    });
  }
  function refreshDmBody(t, keepScroll, forceBottom) {
    if (!t || !t.id) return;
    const cur = threadOf(t.id);
    if (cur) t = cur;
    if (page !== 'dm' || dmId !== t.id) return;
    const body = bodyEl && bodyEl.querySelector('.x-dm-body');
    if (!body) return;
    if (dmSelectCtl) { const c = dmSelectCtl; dmSelectCtl = null; c.stop(); }
    const sc = dmScrollEl();
    const prevTop = sc ? sc.scrollTop : 0;
    const prevH = sc ? sc.scrollHeight : 0;
    const nearBottom = sc ? sc.scrollHeight - sc.scrollTop - sc.clientHeight < 280 : true;
    body.innerHTML = dmBodyInner(t);
    hydrateDmQuoteImgs(body);
    if (keepScroll) dmHoldBottom = false;
    else dmHoldBottom = !!(forceBottom || nearBottom);
    dmWatchImages();
    paintDmStickers();
    paintPostVideos(body);
    if (!sc) return;
    if (keepScroll) {
      /* 往前补了更早的消息：把新增高度补进 scrollTop，视野不跳 */
      sc.scrollTop = prevTop + (sc.scrollHeight - prevH);
    } else if (dmHoldBottom) {
      dmPinBottomSoon();
    } else {
      /* 正在往上翻旧消息：新消息只进数据，不把阅读位置拽走 */
      sc.scrollTop = Math.min(prevTop, sc.scrollHeight);
    }
  }
  function loadOlderDm() {
    const t = threadOf(dmId);
    if (!t) return;
    const total = t.msgs ? t.msgs.length : 0;
    if (dmShown >= total) return;
    dmShown = Math.min(total, dmShown + DM_PAGE);
    refreshDmBody(t, true);
  }
  /* 「正在输入」只增量补 / 收底部那行气泡，不整段重建消息流：
     避免重建时打断滚动位置、闪掉中间的拍一拍 / 图片等消息。 */
  function dmPaintTyping(t) {
    if (!bodyEl || !t || page !== 'dm' || dmId !== t.id) return;
    const body = bodyEl.querySelector('.x-dm-body');
    if (!body) return;
    body.querySelectorAll('.x-dm-typing-line').forEach(function (el) { el.remove(); });
    const since = dmTyping[t.id];
    if (!since) return;
    const sc = dmScrollEl();
    const near = sc ? (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 160) : true;
    const elapsed = Math.max(0, (Date.now() - since) / 1000);
    const delays = [0, .15, .3].map(function (d) {
      return ' style="animation-delay:' + (d - elapsed).toFixed(3) + 's"';
    });
    const wrap = document.createElement('div');
    wrap.className = 'x-dm-line them x-dm-typing-line';
    wrap.innerHTML = '<div class="x-dm-bubble them x-dm-typing">' +
      '<i' + delays[0] + '></i><i' + delays[1] + '></i><i' + delays[2] + '></i></div>';
    body.appendChild(wrap);
    if (sc && near) { dmHoldBottom = true; dmPinBottomSoon(); }
  }
  function setDmTyping(id, on) {
    if (!id) return;
    if (on) {
      if (!dmTyping[id]) dmTyping[id] = Date.now();
    } else {
      delete dmTyping[id];
    }
    if (page === 'dm' && dmId === id) {
      const t = threadOf(id);
      if (t) dmPaintTyping(t);
    }
  }
  function updateDmBadge() {
    if (!bodyEl) return;
    const btn = bodyEl.querySelector('[data-xnav="dm"]');
    if (!btn) return;
    let b = btn.querySelector('.x-nav-badge');
    const n = unreadDms();
    if (!n) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('b');
      b.className = 'x-nav-badge';
      btn.appendChild(b);
    }
    b.textContent = n > 9 ? '9+' : n;
  }

  /* 长按 / 右键私信气泡：引用 / 复制 / 朗读 / 存相册 / 多选 / 撤回 / 删除（收藏、转发走多选底栏） */
  function closeDmFwd() {
    if (dmFwdMenu) { dmFwdMenu.remove(); dmFwdMenu = null; }
    document.removeEventListener('pointerdown', onDmFwdDown, true);
  }
  function onDmFwdDown(e) {
    if (dmFwdMenu && !dmFwdMenu.contains(e.target)) closeDmFwd();
  }
  function dmRecallMsg(m) {
    if (!m) return;
    m.recalled = 1;
    m.recalledAt = Date.now();
    H.save();
    const t = threadOf(dmId);
    if (t) refreshDmBody(t, true);
    H.toast('已撤回');
  }
  function dmDeleteMsg(m) {
    if (!m) return;
    const t = threadOf(dmId);
    if (!t || !Array.isArray(t.msgs)) return;
    const ctxCid = contactId();
    const go = function () {
      if (contactId() !== ctxCid) return;
      let idx = t.msgs.indexOf(m);
      if (idx < 0) {
        idx = t.msgs.findIndex(function (x) {
          return x && x.at === m.at && String(x.text || '') === String(m.text || '') && x.from === m.from;
        });
      }
      if (idx >= 0) {
        t.msgs.splice(idx, 1);
        H.save();
        refreshDmBody(t);
        H.toast('已删除');
      }
    };
    if (typeof H.confirm === 'function') {
      H.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
    } else if (H.util && typeof H.util.confirm === 'function') {
      H.util.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
    } else if (window.confirm && window.confirm('删除这条消息？')) go();
  }
  function dmStartSelect(startMi) {
    const md = H.msgActions;
    const t = threadOf(dmId);
    const body = bodyEl && bodyEl.querySelector('.x-dm-body');
    if (!md || !md.startSelect || !t || !body) return;
    if (dmSelectCtl) { const old = dmSelectCtl; dmSelectCtl = null; old.stop(); }
    const ctl = md.startSelect(body, {
      itemSelector: '.x-dm-line[data-mi]',
      onForward: function (els) {
        const picked = [];
        els.forEach(function (el) {
          const m = t.msgs[Number(el.dataset.mi)];
          if (m) picked.push(m);
        });
        if (!picked.length) return;
        if (md.pickForward) md.pickForward(picked, '私信');
        else {
          let ok = 0;
          picked.forEach(function (m) { if (H.forwardToChat && H.forwardToChat(m, '私信')) ok++; });
          H.toast(ok ? '已转发到聊天' : '这些内容转发不了');
        }
      },
      onFav: function (els) {
        els.forEach(function (el) {
          const m = t.msgs[Number(el.dataset.mi)];
          if (m && !dmFavOn(m)) dmToggleFav(m);
        });
        H.save();
        refreshDmBody(t, true);
        H.toast('已收藏');
      },
      onDelete: function (els) {
        const kill = [];
        els.forEach(function (el) {
          const m = t.msgs[Number(el.dataset.mi)];
          if (m) kill.push(m);
        });
        kill.forEach(function (m) {
          const idx = t.msgs.indexOf(m);
          if (idx >= 0) t.msgs.splice(idx, 1);
        });
        H.save();
        refreshDmBody(t);
        H.toast('已删除');
      },
      onExit: function () { if (dmSelectCtl === ctl) dmSelectCtl = null; }
    });
    if (!ctl) return;
    dmSelectCtl = ctl;
    let startEl = null;
    if (startMi != null && startMi !== '') startEl = body.querySelector('.x-dm-line[data-mi="' + startMi + '"]');
    ctl.start(startEl);
  }
  function openDmFwd(bub, x, y) {
    if (!bub) return;
    const line = bub.closest('[data-mi]');
    const t = threadOf(dmId);
    const m = line && t && t.msgs ? t.msgs[Number(line.dataset.mi)] : null;
    const text = String(bub.textContent || '').trim();
    if (!m && !text) return;
    /* 长按计时器与浏览器 contextmenu 可能先后各触发一次：同一气泡已弹出就不重开 */
    if (dmFwdMenu && dmFwdMenu.__bub === bub) return;
    /* 长按菜单弹出来了：松手别顺手把链接卡点开 */
    if (window.Y && window.Y.links) window.Y.links.mute(600);
    closeDmFwd();
    dmFwdMenu = document.createElement('div');
    dmFwdMenu.className = 'x-dm-menu';
    dmFwdMenu.__bub = bub;
    const addBtn = function (label, fn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closeDmFwd();
        fn();
      });
      dmFwdMenu.appendChild(btn);
      return btn;
    };
    const bodyText = m ? dmMsgText(m) : text;
    if ((bub.classList.contains('them') || (window.YanioVoiceUI && YanioVoiceUI.allowMine && YanioVoiceUI.allowMine())) &&
        window.YanioVoiceUI && YanioVoiceUI.enabled() &&
        YanioVoiceUI.speakable((m && m.text) || '') &&
        !(YanioVoiceUI.btnOn && YanioVoiceUI.btnOn())) {
      addBtn('朗读', function () { YanioVoiceUI.speak((m && m.text) || '', threadCid(t)); });
    }
    addBtn('引用', function () {
      if (m && t) setDmQuote(m, t);
    });
    addBtn('复制', function () {
      if (bodyText) copyText(bodyText);
      else H.toast('这条没有可复制的文字');
    });
    const mediaRef = (m && (m.kind === 'image' || m.kind === 'gif' || m.kind === 'sticker'))
      ? String(m.img || m.src || '') : '';
    if (mediaRef && H.msgActions) {
      addBtn('存相册', function () { H.msgActions.saveToAlbum(mediaRef, (m && m.text) || '私信图片'); });
    }
    addBtn('多选', function () {
      if (m && line) dmStartSelect(line.dataset.mi);
    });
    const ownVisual = !!(line && line.classList.contains('me')) || bub.classList.contains('me');
    if (m && ownVisual) {
      addBtn('撤回', function () { dmRecallMsg(m); });
    }
    addBtn('删除', function () { if (m) dmDeleteMsg(m); });
    bodyEl.appendChild(dmFwdMenu);
    const box = bodyEl.getBoundingClientRect();
    const w = dmFwdMenu.offsetWidth, h = dmFwdMenu.offsetHeight;
    const left = Math.max(8, Math.min(box.width - w - 8, x - box.left - w / 2));
    let top = y - box.top - h - 8;
    if (top < 8) top = y - box.top + 12;
    top = Math.max(8, Math.min(top, box.height - h - 8));
    dmFwdMenu.style.left = left + 'px';
    dmFwdMenu.style.top = top + 'px';
    setTimeout(function () { document.addEventListener('pointerdown', onDmFwdDown, true); }, 0);
  }
  function playDmVoice(raw) {
    let src = String(raw || '');
    if (!src) return;
    try {
      if (src.indexOf('mref:') === 0) src = (H.photoSrc && H.photoSrc({ src: src })) || src;
      if (dmVoiceAudio && dmVoiceAudio.src === src && !dmVoiceAudio.paused) { dmVoiceAudio.pause(); return; }
      if (dmVoiceAudio) { try { dmVoiceAudio.pause(); } catch (e) {} }
      dmVoiceAudio = new Audio(src);
      const p = dmVoiceAudio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  /* 按住说话：真实录音（MediaRecorder），音频写进媒体库（mref） */
  function dmHoldMedia(dataUrl, prefix) {
    const s = String(dataUrl || '');
    if (!s || s.indexOf('data:') !== 0) return s;
    try {
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (m && typeof m.hold === 'function') {
        const r = String(m.hold(s, prefix || 'dm-voice') || '');
        if (r) return r;
      }
    } catch (e) {}
    return s;
  }
  function dmBlobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function dmPickAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function dmStopStream(stream) {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
  }
  function dmMicErrorText(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
      return '麦克风权限被拒绝，请在浏览器允许麦克风后重试';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return '没有找到可用的麦克风';
    if (name === 'NotReadableError' || name === 'TrackStartError')
      return '麦克风被其它应用占用，请稍后再试';
    return '无法打开麦克风，请检查浏览器权限';
  }
  function dmRecSupportError() {
    if (window.isSecureContext === false) return '当前页面不是安全连接，无法录音（请用 HTTPS 或 localhost 打开）';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined')
      return '这个浏览器不支持录音';
    return '';
  }
  function dmStartRec(e, hold) {
    if (dmRec) return;
    const bad = dmRecSupportError();
    if (bad) { if (H.toast) H.toast(bad); return; }
    const t = threadOf(dmId);
    if (!t) return;
    const st = {
      tid: t.id, hold: hold, y: e ? Number(e.clientY) || 0 : 0,
      recStartAt: 0, stream: null, recorder: null, chunks: [], timer: 0,
      cancelSlide: false, onMove: null, onUp: null, onCancel: null
    };
    dmRec = st;
    if (hold) { hold.classList.add('rec'); hold.textContent = '正在准备…'; }
    const onMove = function (ev) {
      if (dmRec !== st) return;
      const dy = (Number(ev.clientY) || 0) - st.y;
      const cancel = dy < -56;
      if (cancel !== st.cancelSlide) {
        st.cancelSlide = cancel;
        if (hold) hold.textContent = cancel ? '松开 取消' : '松开 发送';
      }
    };
    const onUp = function (ev) {
      if (dmRec !== st) return;
      if (ev && ev.preventDefault) ev.preventDefault();
      dmFinishRec(true);
    };
    const onCancel = function () { if (dmRec === st) dmFinishRec(false); };
    st.onMove = onMove; st.onUp = onUp; st.onCancel = onCancel;
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    st.timer = setInterval(function () {
      if (dmRec !== st) return;
      if (st.recStartAt && (Date.now() - st.recStartAt) / 1000 >= 60) dmFinishRec(false);
    }, 120);
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (dmRec !== st) { dmStopStream(stream); return; }
      st.stream = stream;
      if (st.cancelSlide) { dmFinishRec(false); return; }
      try {
        const mime = dmPickAudioMime();
        const rec = mime
          ? new window.MediaRecorder(stream, { mimeType: mime })
          : new window.MediaRecorder(stream);
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) st.chunks.push(ev.data); };
        rec.start();
        st.recorder = rec;
        st.recStartAt = Date.now();
        if (hold) hold.textContent = st.cancelSlide ? '松开 取消' : '松开 发送';
      } catch (err) {
        dmFinishRec(false);
        if (H.toast) H.toast('录音没有启动成功，请重试');
      }
    }, function (err) {
      if (dmRec !== st) return;
      dmFinishRec(false);
      if (H.toast) H.toast(dmMicErrorText(err));
    });
  }
  function dmFinishRec(commit) {
    const st = dmRec;
    if (!st) return;
    dmRec = null;
    if (st.timer) { clearInterval(st.timer); st.timer = 0; }
    window.removeEventListener('pointermove', st.onMove);
    window.removeEventListener('pointerup', st.onUp);
    window.removeEventListener('pointercancel', st.onCancel);
    if (st.hold) { st.hold.classList.remove('rec'); st.hold.textContent = '按住 说话'; }
    const dur = st.recStartAt ? (Date.now() - st.recStartAt) / 1000 : 0;
    const activeRec = st.recorder && st.recorder.state !== 'inactive' ? st.recorder : null;
    const cancel = !commit || st.cancelSlide;
    if (cancel || dur < 0.6 || !activeRec) {
      if (activeRec) { try { activeRec.onstop = null; activeRec.stop(); } catch (e) {} }
      dmStopStream(st.stream);
      if (!cancel && !activeRec) { if (H.toast) H.toast('正在打开麦克风，请按住说话再松开'); }
      else if (!cancel && dur < 0.6) { if (H.toast) H.toast('按住说话，松开发送'); }
      return;
    }
    const sec = Math.min(60, Math.max(1, Math.round(dur)));
    const tid = st.tid;
    const stopped = new Promise(function (resolve) {
      activeRec.onstop = function () {
        const chunks = st.chunks.slice();
        const mime = activeRec.mimeType || 'audio/webm';
        dmStopStream(st.stream);
        resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      };
      try { activeRec.stop(); } catch (e) { dmStopStream(st.stream); resolve(null); }
    });
    stopped.then(function (blob) {
      if (!blob || !blob.size) { if (H.toast) H.toast('没录到声音，请重试'); return; }
      return dmBlobToDataURL(blob).then(function (data) {
        if (!data) { if (H.toast) H.toast('语音保存失败，请重试'); return; }
        const ref = dmHoldMedia(data, 'dm-voice');
        if (!ref) { if (H.toast) H.toast('语音保存失败，请重试'); return; }
        const t = threadOf(tid);
        if (!t) return;
        sendDmVoice(t, sec, ref);
      });
    });
  }
  function bindDmBubbles() {
    if (dmBubbleBound || !bodyEl) return;
    dmBubbleBound = true;
    function cancel() {
      if (dmFwdPress) { clearTimeout(dmFwdPress.timer); dmFwdPress = null; }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', cancel);
      window.removeEventListener('pointercancel', cancel);
    }
    bodyEl.addEventListener('click', function (e) {
      const vb = e.target.closest('[data-dm-voice]');
      if (!vb) return;
      const t = threadOf(dmId);
      const m = t && t.msgs ? t.msgs[Number(vb.getAttribute('data-dm-voice'))] : null;
      if (m && m.kind === 'voice' && m.audio) {
        e.preventDefault();
        e.stopPropagation();
        playDmVoice(m.audio);
      }
    });
    function move(e) {
      if (!dmFwdPress) return;
      if (Math.abs(e.clientX - dmFwdPress.x) > 8 || Math.abs(e.clientY - dmFwdPress.y) > 8) cancel();
    }
    bodyEl.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      if (dmSelectCtl && dmSelectCtl.active()) return;
      if (H.current !== 'moments' || page !== 'dm' || !dmId) return;
      const hold = e.target.closest && e.target.closest('[data-xdm-hold]');
      if (hold) {
        e.preventDefault();
        try { if (hold.setPointerCapture && e.pointerId != null) hold.setPointerCapture(e.pointerId); } catch (err) {}
        dmStartRec(e, hold);
        return;
      }
      const bub = e.target.closest('.x-dm-bubble, .x-dm-bigemoji');
      if (!bub || bub.classList.contains('x-dm-typing')) return;
      cancel();
      dmFwdPress = {
        x: e.clientX, y: e.clientY,
        timer: setTimeout(function () {
          const p = dmFwdPress;
          dmFwdPress = null;
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', cancel);
          window.removeEventListener('pointercancel', cancel);
          if (p) openDmFwd(bub, p.x, p.y);
        }, 480)
      };
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerup', cancel, { once: true });
      window.addEventListener('pointercancel', cancel);
    });
    bodyEl.addEventListener('contextmenu', function (e) {
      if (dmSelectCtl && dmSelectCtl.active()) return;
      if (H.current !== 'moments' || page !== 'dm' || !dmId) return;
      const bub = e.target.closest('.x-dm-bubble, .x-dm-bigemoji');
      if (!bub || bub.classList.contains('x-dm-typing')) return;
      e.preventDefault();
      /* contextmenu 先到就取消长按计时器；同一气泡已开菜单不重开 */
      cancel();
      if (dmFwdMenu && dmFwdMenu.__bub === bub) return;
      openDmFwd(bub, e.clientX, e.clientY);
    });
    bodyEl.addEventListener('scroll', closeDmFwd, true);
    /* 贴底期间用户自己上滑：让开，不再跟图片载入抢视野 */
    bodyEl.addEventListener('wheel', function (e) {
      if (dmHoldBottom && page === 'dm' && dmId && e.deltaY < 0) dmHoldBottom = false;
    }, { passive: true });
    let dmTouchY = 0;
    bodyEl.addEventListener('touchstart', function (e) {
      if (page === 'dm' && dmId && e.touches && e.touches[0]) dmTouchY = e.touches[0].clientY;
    }, { passive: true });
    bodyEl.addEventListener('touchmove', function (e) {
      if (!dmHoldBottom || page !== 'dm' || !dmId || !e.touches || !e.touches[0]) return;
      if (e.touches[0].clientY > dmTouchY + 8) dmHoldBottom = false;
    }, { passive: true });
    /* 私信滚到顶：下一帧补一页更早的消息 */
    let dmMoreTimer = 0;
    bodyEl.addEventListener('scroll', function (e) {
      if (H.current !== 'moments' || page !== 'dm' || !dmId) return;
      const sc = e.target;
      if (!sc || sc.id !== 'x-scroll') return;
      if (dmMoreTimer || Date.now() - dmRenderedAt < 500) return;
      if (sc.scrollTop > 150) return;
      dmMoreTimer = setTimeout(function () {
        dmMoreTimer = 0;
        if (sc.isConnected && sc.scrollTop < 180) loadOlderDm();
      }, 40);
    }, true);
  }

  function meHtml() {
    const mine = viewerProfileItems();
    const posts = mine.length;
    const photos = profilePhotos().length;
    const following = followingCount();
    const followers = 36 + (hashStr(meName() + '|f') % 260);
    let body;
    if (meTab === 'media') {
      body = photos
        ? '<div class="x-media">' + profilePhotos().map(p =>
            '<button type="button" data-xphoto="' + esc(p.id) + '" aria-label="查看照片">' +
            (p.kind === 'video'
              ? '<video src="' + esc(H.photoSrc(p)) + '" muted playsinline preload="metadata"></video>'
              : '<img src="' + esc(H.photoSrc(p)) + '" alt="" loading="lazy" decoding="async">') +
            '</button>').join('') + '</div>'
        : emptyHtml('还没有照片', '相册里的照片会出现在这里。', false);
    } else if (meTab === 'likes') {
      const list = momentsSorted().filter(m => viewerLiked(m));
      body = list.length ? pagedPosts(list, 'likes') : emptyHtml('还没有喜欢的帖子', '在时间线上点心，喜欢的帖子会留在这里。', false);
    } else {
      body = mine.length ? profileItemsHtml(mine, 'me', meName()) : emptyHtml('还没有帖子', '你的动态会出现在这里。', true);
    }
    return '<div class="x-prof-banner">' +
        (meBanner() ? '<img src="' + esc(meBanner()) + '" alt="">' : '') +
      '</div>' +
      '<div class="x-prof">' +
        '<span class="x-prof-ava"><img src="' + meAvatar() + '" alt=""></span>' +
        '<button class="x-prof-edit" type="button" data-xeditprofile>编辑资料</button>' +
        '<div class="x-prof-name">' + esc(meName()) + '<span class="x-badge">' + IC.verified + '</span>' +
          (isPrivate() ? '<span class="x-lock-tag">' + IC.lock + '私密账号</span>' : '') + '</div>' +
        '<div class="x-prof-handle">' + esc(meHandle()) + '</div>' +
        (isPrivate() ? '<div class="x-prof-note">' + IC.lock + '<span>只有联系人能看到你的动态</span></div>' : '') +
        '<div class="x-prof-bio">' + esc(meBio() || bioFallback() || '还没有简介。') + '</div>' +
        '<div class="x-prof-meta"><span>' + IC.cal + '加入于 2026年12月</span></div>' +
        '<div class="x-prof-stats"><span><b>' + posts + '</b> 帖子</span><span><b>' + following + '</b> 正在关注</span><span><b>' + followers + '</b> 关注者</span></div>' +
      '</div>' +
      '<div class="x-seg x-prof-tabs">' +
        '<button class="x-seg-btn' + (meTab === 'posts' ? ' on' : '') + '" type="button" data-xme="posts">帖子</button>' +
        '<button class="x-seg-btn' + (meTab === 'media' ? ' on' : '') + '" type="button" data-xme="media">媒体</button>' +
        '<button class="x-seg-btn' + (meTab === 'likes' ? ' on' : '') + '" type="button" data-xme="likes">喜欢</button>' +
      '</div>' + body;
  }

  /* ---------------- 联系人主页 ----------------
     从帖子头像 / 昵称、评论、通知、私信头像点进来；
     资料由联系人昵称和头像推出来，帖子按 byId / by 过滤。 */
  const USER_BIOS = [
    '把日子过成喜欢的样子。',
    '慢一点，也没关系。',
    '记得吃饭，记得早睡。',
    '路过人间，顺便记录。',
    '今天也在认真生活。',
    '喜欢安静，也喜欢热闹。'
  ];
  function legacyOwnerCid() {
    try {
      const C = contactsApi();
      const list = C && C.list ? (C.list() || []) : [];
      if (list[0] && list[0].id) return String(list[0].id);
    } catch (e) {}
    return 'ta';
  }
  function userPosts(name, id) {
    if (POV) {
      const nm = String(name || '').trim();
      if (nm === IDENT.peer || IDENT.peerAlias.indexOf(nm) >= 0) {
        return momentsSorted().filter(m => m && !m.by);
      }
      return [];
    }
    return momentsSorted().filter(m => {
      if (!m || !m.by) return false;
      if (m.byId) return !id || String(m.byId) === String(id);
      /* 无 byId 的旧动态只属默认联系人；按名字匹配也仅限默认联系人 */
      if (id) return String(id) === legacyOwnerCid() && String(m.by) === String(name);
      return String(m.by) === String(name);
    });
  }
  function threadForUser(name, id) {
    const nm = String(name || '');
    if (POV && (nm === IDENT.peer || IDENT.peerAlias.indexOf(nm) >= 0)) {
      return threadOf(primaryThreadId()) || null;
    }
    if (!POV) {
      /* 有联系人 id 时优先按 id 对会话：同名联系人不会串到别人的私信 */
      const bareId = id ? String(id).replace(/^(?:sms|dm)-/, '') : '';
      if (bareId) {
        const byId = threadOf('dm-' + bareId);
        if (byId) return byId;
      }
      /* 没有 id 时仅在名字唯一确定联系人（或默认联系人）后再按名字找会话 */
      const resolved = contactIdByNameOrId(nm, '');
      if (resolved) {
        const byCid = threadOf('dm-' + resolved);
        if (byCid) return byCid;
      }
      const hits = dmThreads().filter(t => String(t.name || '') === nm);
      if (hits.length === 1) {
        const tc = threadCid(hits[0]);
        let known = false;
        try { const C = contactsApi(); known = !!(tc && C && C.get && C.get(tc)); } catch (e) {}
        if (!known || tc === legacyOwnerCid()) return hits[0];
      }
    }
    /* 通讯录昵称和联系人昵称可能不同，指向同一个人 */
    if (IDENT.peerAlias.indexOf(String(name)) >= 0) return threadOf(primaryThreadId()) || null;
    return null;
  }
  /* 私信会话对应的裸联系人 id（dm-<id>） */
  function threadCid(t) {
    const s = String((t && t.id) || '');
    const m = /^(?:sms|dm)-(.+)$/.exec(s);
    return m ? m[1] : String((t && t.contactId) || '');
  }
  function openUser(name, id, from) {
    const nm = String(name || '').trim();
    if (!nm) return;
    if (nm === meName()) {
      if (from) userFrom = from;
      meBack = from && from !== 'me' && from !== 'settings' ? from : '';
      page = 'me';
      dmId = null;
      sheetOpen = false;
      lightbox = null;
      resetLists();
      render();
      return;
    }
    userName = nm;
    userId = id ? String(id).replace(/^(?:sms|dm)-/, '') : '';
    userFrom = from && from !== 'user' && from !== 'me' && from !== 'settings' ? from : 'home';
    page = 'user';
    dmId = null;
    sheetOpen = false;
    lightbox = null;
    resetLists();
    render();
  }
  function userHtml() {
    const nm = userName || '联系人';
    const authored = userPosts(nm, userId);
    /* 对面账号的转推也要出现在 TA 主页（按账号归属，不按谁按的键） */
    const otherIsUser = POV; // 联系人视角下对面是用户账号，否则对面是联系人账号
    const knownOther = POV
      ? (nm === IDENT.peer || IDENT.peerAlias.indexOf(nm) >= 0)
      : (IDENT.peerAlias.indexOf(nm) >= 0 || (!!userId && !!contactId() && String(userId) === contactId()) || authored.length > 0);
    const list = buildProfileItems(authored, otherIsUser, knownOther);
    const posts = list.length;
    const followers = 20 + (hashStr(nm + '|f') % 240);
    const follows = 6 + (hashStr(nm + '|g') % 19);
    const onFollow = following.has(nm);
    const thread = threadForUser(nm, userId);
    const bio = USER_BIOS[hashStr('bio|' + nm) % USER_BIOS.length];
    /* 通讯录里的任一联系人都能在这里改资料（联系人视角下对面是用户，不改） */
    const targetCid = POV ? '' : (contactIdByNameOrId(nm, userId) || '');
    const isContact = !POV && !!targetCid;
    const peerBannerImg = isContact ? peerBanner(targetCid) : '';
    return '<div class="x-prof-banner">' +
        (peerBannerImg ? '<img src="' + esc(peerBannerImg) + '" alt="">' : '') +
      '</div>' +
      '<div class="x-prof">' +
        '<span class="x-prof-ava"><img src="' + avatarFor(nm, targetCid) + '" alt=""></span>' +
        '<div class="x-prof-actions">' +
          (isContact ? '<button class="x-prof-btn" type="button" data-xedituser>编辑资料</button>' : '') +
          (thread ? '<button class="x-prof-btn" type="button" data-xusermsg="' + esc(nm) + '" data-xuid="' + esc(userId) + '">发私信</button>' : '') +
          '<button class="x-prof-btn' + (onFollow ? ' on' : '') + '" type="button" data-xuserfollow="' + esc(nm) + '">' + (onFollow ? '已关注' : '关注') + '</button>' +
        '</div>' +
        '<div class="x-prof-name">' + esc(nm) + '<span class="x-badge">' + IC.verified + '</span></div>' +
        '<div class="x-prof-handle">' + esc(handleFor(nm, userId)) + '</div>' +
        '<div class="x-prof-bio">' + esc((isContact && peerBio(targetCid)) || bio) + '</div>' +
        '<div class="x-prof-meta"><span>' + IC.cal + '加入于 2026年12月</span></div>' +
        '<div class="x-prof-stats"><span><b>' + posts + '</b> 帖子</span><span><b>' + follows + '</b> 正在关注</span><span><b>' + followers + '</b> 关注者</span></div>' +
      '</div>' +
      (list.length ? profileItemsHtml(list, 'user', nm) : emptyHtml('还没有帖子', '对方发过的动态会出现在这里。', false));
  }

  /* ---------------- 编辑资料 ----------------
     头像写进 yanio.chat.style.v1（和桌面设置 → 形象共用）；
     昵称同时写 UI 昵称 / style.me / chat.profile.me；
     @用户名 与背景图只存在 yanio.x.ui.v1，聊天不受影响。 */
  function editProfileHtml() {
    const banner = meBanner();
    return '<div class="x-edit">' +
      '<div class="x-edit-banner"' + (banner ? ' style="background-image:url(\'' + esc(banner) + '\')"' : '') + '>' +
        '<button class="x-edit-imgbtn" type="button" data-xeditbanner>更换背景</button>' +
        (banner ? '<button class="x-edit-imgdel" type="button" data-xeditbannerdel aria-label="移除背景">' + IC.close + '</button>' : '') +
      '</div>' +
      '<div class="x-edit-ava">' +
        '<span class="x-edit-avaimg"><img src="' + meAvatar() + '" alt=""></span>' +
        '<button class="x-edit-imgbtn" type="button" data-xeditava>更换头像</button>' +
      '</div>' +
      '<label class="x-edit-field"><span>昵称</span>' +
        '<input id="x-edit-name" type="search" maxlength="16" value="' + esc(meName()) + '" placeholder="yanio"></label>' +
      '<label class="x-edit-field"><span>@用户名</span>' +
        '<div class="x-edit-at"><i>@</i><input id="x-edit-handle" type="search" maxlength="20" value="' + esc(viewerHandle()) + '" placeholder="' + esc(meName()) + '"></div></label>' +
      '<label class="x-edit-field"><span>简介</span>' +
        '<textarea id="x-edit-bio" maxlength="120" rows="3" placeholder="介绍一下自己…">' + esc(meBio() || bioFallback() || '') + '</textarea></label>' +
      '<p class="x-edit-hint">' + (IDENT.mode === 'shared' ? '头像和昵称与聊天、通讯录共用；' : '头像和昵称只用于「动态及私信」这一套；') + '@用户名和背景图只在动态里显示。</p>' +
      '<button class="x-edit-save" type="button" data-xeditsave>保存</button>' +
      '<input type="file" id="x-edit-ava-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
      '<input type="file" id="x-edit-banner-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
    '</div>';
  }

  /* ---------------- 编辑联系人资料 ----------------
     头像、昵称写进 yanio.chat.style.v1 + yanio.chat.v1（和聊天 / 桌面设置共用）；
     @用户名、背景图、简介只存在 yanio.x.ui.v1 的 peer 字段，不改聊天。 */
  function editCid() {
    return contactIdByNameOrId(userName, userId) || contactId() || activeContactId();
  }
  function editUserHtml() {
    const nm = userName || IDENT.peer || '联系人';
    const cid = editCid();
    const C = contactsApi();
    let acctNick = '';
    try { if (C && C.accountNick) acctNick = C.accountNick(cid, 'moments') || ''; } catch (e) {}
    const banner = peerBanner(cid);
    const fallbackBio = USER_BIOS[hashStr('bio|' + nm) % USER_BIOS.length];
    return '<div class="x-edit">' +
      '<div class="x-edit-banner"' + (banner ? ' style="background-image:url(\'' + esc(banner) + '\')"' : '') + '>' +
        '<button class="x-edit-imgbtn" type="button" data-xeditpeerbanner>更换背景</button>' +
        (banner ? '<button class="x-edit-imgdel" type="button" data-xeditpeerbannerdel aria-label="移除背景">' + IC.close + '</button>' : '') +
      '</div>' +
      '<div class="x-edit-ava">' +
        '<span class="x-edit-avaimg"><img src="' + avatarFor(nm, cid) + '" alt=""></span>' +
        '<button class="x-edit-imgbtn" type="button" data-xeditpeerava>更换头像</button>' +
      '</div>' +
      '<label class="x-edit-field"><span>账号昵称</span>' +
        '<input id="x-edit-peer-name" type="search" maxlength="16" value="' + esc(acctNick || nm) + '" placeholder="' + esc(nm) + '"></label>' +
      '<label class="x-edit-field"><span>@用户名</span>' +
        '<div class="x-edit-at"><i>@</i><input id="x-edit-peer-handle" type="search" maxlength="20" value="' + esc(peerHandle(cid)) + '" placeholder="' + esc(handleFor(nm, userId).replace(/^@/, '')) + '"></div></label>' +
      '<label class="x-edit-field"><span>简介</span>' +
        '<textarea id="x-edit-peer-bio" maxlength="120" rows="3" placeholder="' + esc(fallbackBio) + '">' + esc(peerBio(cid)) + '</textarea></label>' +
      '<p class="x-edit-hint">头像与通讯录共用；账号昵称只作 TA 的动态账号资料，动态、私信与所有页面仍显示通讯录固定昵称「' + esc(nm) + '」；@用户名、背景图和简介只在动态里显示。</p>' +
      '<button class="x-edit-save" type="button" data-xeditusersave>保存</button>' +
      '<input type="file" id="x-edit-peer-ava-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
      '<input type="file" id="x-edit-peer-banner-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
    '</div>';
  }

  /* 头像方图居中裁切（和桌面设置同一套做法） */
  function shrinkAvatar(file, cb) {
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const iw = img.width || 1, ih = img.height || 1;
        const side = Math.min(iw, ih);
        const w = Math.min(240, side);
        const cv = document.createElement('canvas');
        cv.width = cv.height = w;
        const ctx = cv.getContext('2d');
        if (!ctx) { cb(reader.result); return; }
        ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
        let out = '';
        try { out = cv.toDataURL('image/jpeg', 0.82); } catch (e) { out = reader.result; }
        cb(out);
      };
      img.onerror = function () { H.toast('这张图片打不开，换一张 JPG / PNG 试试'); cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { H.toast('读取图片失败'); cb(''); };
    reader.readAsDataURL(file);
  }

  /* 改昵称 / 头像：我的昵称写「动态及私信」这一套；联系人视角只改账号昵称，不动通讯录固定昵称 */
  function applyMyName(raw) {
    const val = String(raw || '').trim().slice(0, 16) || (POV ? '联系人' : 'yanio');
    if (POV) {
      const C = contactsApi();
      const cid = activeContactId();
      if (C && typeof C.setAccountNick === 'function') {
        const canon = (C.name && (C.name(cid, 'moments') || C.name(cid, 'chat'))) || '';
        if (!C.setAccountNick(cid, 'moments', val === canon ? '' : val)) return false;
        return true;
      }
    }
    const ID = identApi();
    if (ID) {
      if (!ID.setName('moments', 'me', val, { remember: true, silent: true })) return false;
    } else {
      const ui = uiDoc();
      ui.name = val;
      try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) {}
    }
    return true;
  }
  function applyMyAvatar(src) {
    const ID = identApi();
    if (ID) {
      if (!ID.setAvatar('moments', POV ? 'peer' : 'me', src || '', Object.assign({ silent: true }, POV ? { contactId: contactId() } : {}))) {
        H.toast('图片没保存上，换一张小一点的试试');
        return false;
      }
      return true;
    }
    const st = readStore('yanio.chat.style.v1') || {};
    if (POV) st.peerAvatar = src || ''; else st.meAvatar = src || '';
    try { localStorage.setItem('yanio.chat.style.v1', JSON.stringify(st)); } catch (e) {
      H.toast('图片没保存上，换一张小一点的试试');
      return false;
    }
    return true;
  }
  function saveViewerBanner(val) {
    if (POV) return setPeerProfile(activeContactId(), { banner: val || '' });
    const ui = uiDoc();
    const stored = storeBannerValue(val || '');
    if (stored) ui.banner = stored; else delete ui.banner;
    try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); return true; } catch (e) { return false; }
  }
  /* 改联系人账号昵称：只写该联系人的动态账号昵称，不覆盖通讯录固定昵称 */
  function applyPeerName(raw, cid) {
    cid = String(cid || editCid());
    const val = String(raw || '').trim().slice(0, 16);
    const C = contactsApi();
    if (!C || typeof C.setAccountNick !== 'function') return false;
    const canon = (C.name ? (C.name(cid, 'moments') || C.name(cid, 'chat') || '') : '') || '';
    return C.setAccountNick(cid, 'moments', val === canon ? '' : val);
  }
  function renameContactPosts(oldName, newName, contactId) {
    if (!oldName || !newName || oldName === newName) return;
    const legacyOwner = legacyOwnerCid();
    let sameNameCount = 0;
    try {
      const C = contactsApi();
      (C && C.list ? C.list() : []).forEach(function (c) {
        if (!c) return;
        if (String(c.name || '') === oldName || (C.name && String(C.name(c.id, 'sms') || '') === oldName)) sameNameCount++;
      });
    } catch (e) {}
    const legacyRename = String(contactId || '') === legacyOwner || sameNameCount <= 1;
    const same = function (item) {
      if (!item) return false;
      if (item.byId) return String(item.byId) === String(contactId);
      /* 无 byId 的旧记录：只有默认联系人 / 名字唯一时才跟着改名，避免同名互改 */
      return legacyRename && String(item.by || '') === oldName;
    };
    let dirty = false;
    H.S.moments.forEach(function (m) {
      if (!m) return;
      if (m.by && same(m)) { m.by = newName; dirty = true; }
      (Array.isArray(m.likes) ? m.likes : []).forEach(function (l) {
        if (l && l.by && same(l)) { l.by = newName; dirty = true; }
      });
      (Array.isArray(m.comments) ? m.comments : []).forEach(function (c) {
        if (!c || c.me) return;
        if (c.by && same(c)) { c.by = newName; dirty = true; }
        if (c.to === oldName && legacyRename) { c.to = newName; dirty = true; }
      });
    });
    if (dirty) H.save();
  }
  /* 给桌面设置「形象」共用：联系人昵称从别处改掉时，旧动态 / 评论 / 点赞里的作者名也一起改 */
  H.momentsRenamePeer = function (oldName, newName, cid) {
    if (!oldName || !newName || oldName === newName) return;
    const targetCid = cid || (typeof H.contact === 'function' && H.contact('moments') || {}).id || activeContactId();
    renameContactPosts(oldName, newName, targetCid);
    if (following.has(oldName)) { following.delete(oldName); following.add(newName); saveUI(); }
  };
  function applyPeerAvatar(src, cid) {
    cid = String(cid || editCid());
    const ID = identApi();
    if (ID && ID.setAvatar) {
      if (!ID.setAvatar('moments', 'peer', src || '', { silent: true, contactId: cid })) {
        H.toast('图片没保存上，换一张小一点的试试');
        return false;
      }
      return true;
    }
    const C = contactsApi();
    if (C && C.setAvatar) {
      if (!C.setAvatar(cid, src || '')) {
        H.toast('图片没保存上，换一张小一点的试试');
        return false;
      }
      return true;
    }
    const st = readStore('yanio.chat.style.v1') || {};
    st.peerAvatar = src || '';
    try { localStorage.setItem('yanio.chat.style.v1', JSON.stringify(st)); } catch (e) {
      H.toast('图片没保存上，换一张小一点的试试');
      return false;
    }
    return true;
  }
  function commitPeerProfile() {
    const cid = editCid();
    const nameEl = $('#x-edit-peer-name', bodyEl);
    const handleEl = $('#x-edit-peer-handle', bodyEl);
    const bioEl = $('#x-edit-peer-bio', bodyEl);
    const prevUiRaw = localStorage.getItem(UI_KEY);
    const h = (handleEl ? handleEl.value : '').replace(/^@+/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 20).trim();
    const bio = (bioEl ? bioEl.value : '').trim().slice(0, 120);
    if (!setPeerProfile(cid, { handle: h, bio: bio })) { H.toast('这次没保存上，请稍后再试'); return; }
    if (!applyPeerName(nameEl ? nameEl.value : '', cid)) {
      try { if (prevUiRaw == null) localStorage.removeItem(UI_KEY); else localStorage.setItem(UI_KEY, prevUiRaw); } catch (e) {}
      IDENT = loadIdentity();
      H.toast('昵称这次没保存上，请稍后再试');
      return;
    }
    const C = contactsApi();
    userName = (C && C.name) ? (C.name(cid, 'moments') || (nameEl ? nameEl.value : '')) : IDENT.peer;
    if (cid === activeContactId()) IDENT = loadIdentity();
    page = 'user';
    try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (e) {}
    render();
    H.toast('资料已保存');
  }

  function commitProfile() {
    const nameEl = $('#x-edit-name', bodyEl);
    const handleEl = $('#x-edit-handle', bodyEl);
    const bioEl = $('#x-edit-bio', bodyEl);
    const prevUiRaw = localStorage.getItem(UI_KEY);
    const ui = uiDoc();
    const nameVal = (nameEl ? nameEl.value : '').trim().slice(0, 16) || (POV ? '联系人' : 'yanio');
    if (!POV) ui.name = nameVal;
    const h = (handleEl ? handleEl.value : '').replace(/^@+/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 20).trim();
    const bio = (bioEl ? bioEl.value : '').trim().slice(0, 120);
    if (POV) {
      if (!setPeerProfile(activeContactId(), { handle: h, bio: bio })) { H.toast('这次没保存上，请稍后再试'); return; }
    } else {
      if (h) ui.handle = h; else delete ui.handle;
      if (bio) ui.bio = bio; else delete ui.bio;
      try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { H.toast('这次没保存上，请稍后再试'); return; }
    }
    if (!applyMyName(nameVal)) {
      try { if (prevUiRaw == null) localStorage.removeItem(UI_KEY); else localStorage.setItem(UI_KEY, prevUiRaw); } catch (e) {}
      IDENT = loadIdentity();
      H.toast('昵称这次没保存上，请稍后再试');
      return;
    }
    IDENT = loadIdentity();
    try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (e) {}
    page = 'settings';
    render();
    H.toast('资料已保存');
  }

  function settingsHtml() {
    const light = theme !== 'dark';
    const c = mconf();
    const bm = momentsSorted().filter(m => saved.has(m.id)).length;
    return '<div class="x-set-group"><h4>资料</h4>' +
        '<button class="x-set-row x-set-profile" type="button" data-xeditprofile>' +
          '<span class="x-set-pava"><img src="' + meAvatar() + '" alt=""></span>' +
          '<span><b>' + esc(meName()) + '</b><small>' + esc(meHandle()) + ' · 头像、昵称、背景图</small></span>' +
          '<span class="x-set-arrow">›</span>' +
        '</button>' +
      '</div>' +
      (POV ? '' : '<div class="x-set-group"><h4>账号</h4>' +
        '<button class="x-set-row" type="button" data-xprivate><span>私密账号<small>' +
          (c.privateAccount ? '开 · 新动态默认只有联系人能看到' : '关 · 动态对所有人可见') +
        '</small></span><span class="x-toggle' + (c.privateAccount ? ' on' : '') + '"><i></i></span></button>' +
        '<button class="x-set-row" type="button" data-xdefvis><span>默认仅联系人可见<small>' +
          (c.privateAccount ? '私密账号下固定仅联系人' : (c.defaultVisibility === 'contacts' ? '开 · 发帖默认选仅联系人' : '关 · 发帖默认公开')) +
        '</small></span><span class="x-toggle' + (c.defaultVisibility === 'contacts' || c.privateAccount ? ' on' : '') + '"><i></i></span></button>' +
      '</div>') +
      '<div class="x-set-group"><h4>显示</h4>' +
        '<button class="x-set-row" type="button" data-xsettheme="light"><span>浅色<small>白底黑字，适合白天</small></span><span class="x-radio' + (light ? ' on' : '') + '"></span></button>' +
        '<button class="x-set-row" type="button" data-xsettheme="dark"><span>暗黑<small>黑底浅字，夜里更省眼</small></span><span class="x-radio' + (!light ? ' on' : '') + '"></span></button>' +
      '</div>' +
      '<div class="x-set-group"><h4>内容</h4>' +
        '<button class="x-set-row" type="button" data-xbookmarks><span>书签<small>' + (bm ? bm + ' 条帖子' : '还没有书签') + '</small></span><span class="x-set-arrow">›</span></button>' +
        '<button class="x-set-row danger" type="button" data-xclear-hist>' + (confirmClear ? '再点一次确认清除' : '清除搜索记录') + '</button>' +
      '</div>' +
      '<div class="x-about"><b>yanio · 动态</b><span>黑X 风格时间线 · 纯本地、无联网</span><span>版本 1.0</span></div>';
  }

  function bookmarksHtml() {
    const list = momentsSorted().filter(m => saved.has(m.id));
    if (!list.length) return emptyHtml('还没有书签', '在帖子下面点书签，想再看的内容会留在这里。', false);
    return pagedPosts(list, 'bookmarks');
  }

  /* ---------------- 头栏 / 底栏 ---------------- */
  function exitBtn() {
    return '<button class="x-hbtn x-back" type="button" data-xexit aria-label="返回桌面">' + IC.chev + '</button>';
  }
  function titleHead(title, leftAttr, rightHtml) {
    return '<header class="x-top">' +
      '<button class="x-hbtn x-back" type="button" ' + leftAttr + ' aria-label="返回">' + IC.chev + '</button>' +
      '<b class="x-top-title">' + esc(title) + '</b>' + (rightHtml || '') + '</header>';
  }
  function gearBtn() {
    return '<button class="x-hbtn" type="button" data-xsettings aria-label="设置">' + IC.gear + '</button>';
  }
  function headerHtml() {
    if (page === 'search') {
      return '<header class="x-top">' + exitBtn() +
        '<form class="x-searchbox" id="x-search-form" autocomplete="off">' +
          '<button class="x-search-ic" type="submit" aria-label="搜索">' + IC.search + '</button>' +
          '<input id="x-q" type="search" maxlength="60" placeholder="搜索" value="' + esc(searchQ) + '">' +
          '<button class="x-search-clear" type="button" data-xq-clear aria-label="清除"' + (searchQ ? '' : ' hidden') + '>' + IC.close + '</button>' +
        '</form></header>';
    }
    if (page === 'notif') return titleHead('通知', 'data-xexit', gearBtn());
    if (page === 'dm' && dmId) {
      const t = threadOf(dmId);
      const nm = t ? dmPeerName(t) : '私信';
      const dmCid = t && !POV ? threadCid(t) : '';
      const hd = t ? handleFor(nm, dmCid) : '';
      return '<header class="x-top x-top-dm">' +
        '<button class="x-hbtn x-back" type="button" data-xdm-back aria-label="返回私信">' + IC.chev + '</button>' +
        '<span class="x-dm-head-ava x-userlink" data-xuser="' + esc(nm) + '" data-xuid="' + esc(dmCid) + '"><img src="' + esc(avatarFor(nm, dmCid)) + '" alt=""></span>' +
        '<span class="x-dm-head-main"><b class="x-userlink" data-xuser="' + esc(nm) + '" data-xuid="' + esc(dmCid) + '">' + esc(nm) + '<span class="x-badge">' + IC.verified + '</span></b>' +
          '<small>' + esc(hd) + '</small></span>' +
        (!POV && contactsApi() && contactsApi().list && contactsApi().list().length > 1
          ? '<button class="x-hbtn x-dm-switch" type="button" data-xdm-switch aria-label="切换联系人" title="切换联系人">' + (IC.swap || IC.chev) + '</button>'
          : '') +
        (POV ? '' : '<button class="x-hbtn x-dm-call" type="button" data-xdm-call aria-label="语音通话" title="语音通话">' + IC.call + '</button>') +
        '<button class="x-hbtn" type="button" data-xdm-search aria-label="搜索私信记录" title="搜索私信记录">' + IC.search + '</button>' +
        (POV ? '' : '<button class="x-hbtn" type="button" data-xpoke aria-label="让 TA 主动发一条" title="让 TA 主动发一条">' + IC.sparkle + '</button>') +
      '</header>';
    }
    if (page === 'dm') return titleHead('私信', 'data-xexit', '');
    if (page === 'me') return meBack ? titleHead('个人主页', 'data-xmeback', gearBtn()) : titleHead('个人主页', 'data-xexit', gearBtn());
    if (page === 'user') return titleHead(userName || '主页', 'data-xuserback', '');
    if (page === 'editprofile') return titleHead('编辑资料', 'data-xeditback', '');
    if (page === 'edituser') return titleHead('编辑资料', 'data-xedituserback', '');
    if (page === 'settings') return titleHead('设置', 'data-xset-back', '');
    if (page === 'bookmarks') return titleHead('书签', 'data-xbm-back', '');
    return '<header class="x-top">' + exitBtn() +
      '<div class="x-seg">' +
        '<button class="x-seg-btn' + (homeTab === 'foryou' ? ' on' : '') + '" type="button" data-xhome="foryou">为你推荐</button>' +
        '<button class="x-seg-btn' + (homeTab === 'following' ? ' on' : '') + '" type="button" data-xhome="following">关注</button>' +
      '</div>' +
      '<button class="x-hbtn" type="button" data-xtheme aria-label="切换浅色/暗黑">' + (theme === 'dark' ? IC.sun : IC.moon) + '</button>' +
      (POV ? povDraftsBtn() : '') +
      gearBtn() + '</header>';
  }
  function povDraftsBtn() {
    const n = povDraftsList().length;
    return '<button class="x-hbtn x-pov-drafts" type="button" data-xdrafts aria-label="未发布的草稿">' + IC.mail +
      (n ? '<i class="x-pov-draft-n">' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>';
  }
  function povDraftsHtml() {
    const list = povDraftsList();
    const when = function (ts) {
      try { if (window.Y && Y.util && Y.util.dateLabel) return Y.util.dateLabel(ts); } catch (e) {}
      return H.hm(ts);
    };
    return '<div class="x-pov-draft-layer">' +
      '<div class="x-pov-draft-backdrop" data-xdraft-close></div>' +
      '<section class="x-pov-draft-card" role="dialog" aria-label="未发布的草稿">' +
        '<header class="x-pov-draft-head"><b>未发布的草稿</b><span>' + list.length + ' 条</span>' +
          '<button type="button" data-xdraft-close aria-label="关闭">×</button></header>' +
        '<div class="x-pov-draft-list">' + (list.length
          ? list.slice(0, 10).map(function (w) {
              return '<div class="x-pov-draft-item">' +
                '<div class="x-pov-draft-meta"><span>' + esc(w.cat || '草稿') + '</span><time>' + esc(when(w.at)) + '</time></div>' +
                '<p>' + esc(w.text || '') + '</p></div>';
            }).join('')
          : '<p class="x-pov-draft-empty">写了又删掉的话，会留在这里。</p>') + '</div>' +
      '</section></div>';
  }

  function navHtml() {
    const items = [['home', '主页', IC.home], ['search', '搜索', IC.search], ['notif', '通知', IC.bell], ['dm', '私信', IC.mail], ['me', '我', IC.person]];
    return '<nav class="x-nav">' + items.map(it => {
      const k = it[0];
      const n = k === 'notif' ? unreadNotifs() : k === 'dm' ? unreadDms() : 0;
      return '<button class="x-nav-btn' + (page === k ? ' on' : '') + '" type="button" data-xnav="' + k + '" aria-label="' + it[1] + '">' +
        it[2] + (n ? '<b class="x-nav-badge">' + (n > 9 ? '9+' : n) + '</b>' : '') + '</button>';
    }).join('') + '</nav>';
  }

  function gifPanelHtml() {
    return '<div class="x-gif-panel">' + gifPanelCardsHtml() + '</div>';
  }

  /* ---- 私信表情页：同源四类 + 字卡库分组，点一下真发出 ---- */
  function stkMaterialId() {
    try {
      /* 私信表情页用私信当前联系人的字卡库，不跟聊天页全局联系人走 */
      const cid = contactId();
      if (cid) return cid;
    } catch (e) {}
    try {
      const d = readStore('yanio.chat.v1');
      return (d && d.profile && d.profile.id) || 'ta';
    } catch (e) { return 'ta'; }
  }
  function buildStkCats() {
    const cats = STK_CATS.map(function (c) {
      return { key: c.key, name: c.name, kind: c.kind, groups: [], count: 0 };
    });
    const byKey = {};
    cats.forEach(function (c) { byKey[c.key] = c; });
    const seenGroups = {};
    function add(cat, group, item) {
      if (!cat || !item || (!item.text && !item.src)) return;
      const name = String(group || '').trim() || '未分组';
      let bag = null;
      for (let i = 0; i < cat.groups.length; i++) {
        if (cat.groups[i].name === name) { bag = cat.groups[i]; break; }
      }
      if (!bag) { bag = { name: name, items: [] }; cat.groups.push(bag); }
      const key = (item.src || '') + '|' + (item.text || '');
      const sk = cat.key + '\n' + name;
      const seen = seenGroups[sk] || (seenGroups[sk] = new Set());
      if (seen.has(key)) return;
      seen.add(key);
      bag.items.push(item);
      cat.count++;
    }
    const M = window.Y && window.Y.materials;
    if (M && M.pool) {
      try { if (M.invalidate) M.invalidate(); } catch (e) {}
      STK_CATS.forEach(function (cat) {
        let cards = [];
        try { cards = M.pool(stkMaterialId(), cat.path, stkBook) || []; } catch (e) { cards = []; }
        cards.forEach(function (card) {
          if (!card) return;
          const text = String(card.text || card.title || card.name || '').trim();
          const src = String(card.src || '').trim();
          if (!text && !src) return;
          add(byKey[cat.key], card.group, {
            kind: src ? 'image' : cat.kind,
            src: src,
            text: text || (src ? '表情包' : '')
          });
        });
      });
    }
    return cats;
  }
  function stkEmpty(key) {
    if (key === 'sticker') {
      return '<div class="x-stk-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」，选「表情包」上传图片，这里就会出现。</span></div>';
    }
    if (key === 'image') {
      return '<div class="x-stk-empty"><b>还没有图片</b><span>在字卡库「图片」分类里加的字卡，会出现在这里。</span></div>';
    }
    if (key === 'kao') {
      return '<div class="x-stk-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里加一张，就会出现在这里。</span></div>';
    }
    return '<div class="x-stk-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里加一个 emoji，就会出现在这里。</span></div>';
  }
  function stkSrc(ref) {
    if (!ref) return '';
    if (!/^mref:/.test(ref)) return ref;
    const M = window.Y && window.Y.store && window.Y.store.media;
    try { if (M && M.src) return M.src(ref) || ''; } catch (e) {}
    return '';
  }
  function stkImgLoad(img) {
    if (!img || img.dataset.loading === '1') return;
    img.dataset.loading = '1';
    const ref = img.dataset.ref;
    if (!ref) return;
    const fast = stkSrc(ref);
    if (fast) { img.src = fast; img.removeAttribute('data-ref'); return; }
    const M = window.Y && window.Y.store && window.Y.store.media;
    if (!M || !M.getRaw) return;
    let name = ref;
    try { name = M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
    M.getRaw(name).then(function (v) {
      if (v && img.isConnected) { img.src = v; img.removeAttribute('data-ref'); }
    }, function () {});
  }
  function watchStkImgs(grid, imgs) {
    if (!imgs || !imgs.length) return;
    if (typeof IntersectionObserver === 'undefined') {
      Array.prototype.forEach.call(imgs, stkImgLoad);
      return;
    }
    if (!stkGridIO) {
      stkGridIO = new IntersectionObserver(function (list) {
        list.forEach(function (en) {
          if (!en.isIntersecting) return;
          stkGridIO.unobserve(en.target);
          stkImgLoad(en.target);
        });
      }, { root: grid, rootMargin: '240px 0px' });
    }
    Array.prototype.forEach.call(imgs, function (img) {
      if (img && img.getAttribute('data-ref')) stkGridIO.observe(img);
    });
  }
  function resetStkGridIO() {
    if (stkGridIO) { try { stkGridIO.disconnect(); } catch (e) {} stkGridIO = null; }
  }
  function appendStkChunk() {
    const grid = bodyEl && bodyEl.querySelector('.x-stk-grid');
    if (!grid || stkRenderPos >= stkEntries.length) return;
    const end = Math.min(stkEntries.length, stkRenderPos + STK_CHUNK);
    let html = '';
    for (let k = stkRenderPos; k < end; k++) {
      const e = stkEntries[k];
      if (e.title) {
        html += '<div class="x-stk-gtitle"><b>' + esc(e.name) + '</b><span>' + e.count + '</span></div>';
        continue;
      }
      const it = e.it, i = e.i;
      let inner = '';
      if (it.src) {
        const ref = String(it.src);
        inner = /^mref:/.test(ref)
          ? '<img data-ref="' + esc(ref) + '" alt="" loading="lazy">'
          : '<img src="' + esc(ref) + '" alt="" loading="lazy">';
      } else {
        const txt = String(it.text || '');
        const cls = it.kind === 'text' ? ' kao' : (txt.length > 2 && !/^\p{Extended_Pictographic}/u.test(txt) ? ' small' : '');
        inner = '<span class="x-stk-txt' + cls + '">' + esc(txt) + '</span>';
      }
      html += '<button type="button" class="x-stk-item" data-xstk-item="' + i + '" aria-label="发送表情">' + inner + '</button>';
    }
    stkRenderPos = end;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const imgs = tmp.querySelectorAll('img[data-ref]');
    while (tmp.firstChild) grid.appendChild(tmp.firstChild);
    watchStkImgs(grid, imgs);
    if (grid.clientHeight > 0 && grid.scrollHeight <= grid.clientHeight + 40 && stkRenderPos < stkEntries.length) appendStkChunk();
  }
  function maybeStkMore() {
    const grid = bodyEl && bodyEl.querySelector('.x-stk-grid');
    if (!grid || !grid.clientHeight || stkRenderPos >= stkEntries.length) return;
    if (grid.scrollHeight - grid.scrollTop - grid.clientHeight < 520) appendStkChunk();
  }
  function ensureStkRenderedTo(y) {
    const grid = bodyEl && bodyEl.querySelector('.x-stk-grid');
    if (!grid || !grid.clientHeight) return;
    let guard = 0;
    while (grid.scrollHeight < y + grid.clientHeight && stkRenderPos < stkEntries.length && guard++ < 80) appendStkChunk();
  }
  function readStkAutoClose() {
    try {
      const st = window.Y && window.Y.store;
      const p = st && st.prefs ? (st.prefs() || {}) : {};
      return p.stkAutoClose !== false && p.stkAutoClose !== 0;
    } catch (e) { return true; }
  }
  function saveStkAutoClose(on) {
    try {
      const st = window.Y && window.Y.store;
      if (!st || !st.savePrefs) return;
      const p = st.prefs() || {};
      p.stkAutoClose = on ? 1 : 0;
      st.savePrefs(p);
    } catch (e) {}
  }
  /* 发送样式偏好（小气泡 / 大透明 emoji）：和聊天页共用 yanio.prefs.v1 的 emojiBig */
  function readStkBig() {
    try {
      const st = window.Y && window.Y.store;
      const p = st && st.prefs ? (st.prefs() || {}) : {};
      return !!p.emojiBig;
    } catch (e) { return false; }
  }
  function saveStkBig(on) {
    try {
      const st = window.Y && window.Y.store;
      if (!st || !st.savePrefs) return;
      const p = st.prefs() || {};
      if (on) p.emojiBig = 1;
      else delete p.emojiBig;
      st.savePrefs(p);
    } catch (e) {}
  }
  /* 表情面板上次停留的位置：三端共用 yanio.stk.v1（不挤占 prefs，互不覆盖）
     字段：字卡来源 book / 分类 cat / 分组 group / 分组卡片指纹 groupKeys / 网格滚动 scroll */
  const STK_POS_KEY = 'yanio.stk.v1';
  let stkPosTimer = 0;
  /* 每个「字卡来源 + 分类」各自记住上次的分组与滚动，切回来仍在原 tag */
  let stkPosCats = {};
  function stkCatPosKey(book, catKey) {
    return (book === 'added' ? 'added' : 'preset') + ':' + String(catKey || '');
  }
  function readStkSaveCats(saved) {
    return (saved && saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
  }
  /* 本地存储不可用时（禁用 / 无痕 / 配额满）用本次会话内存兜底，至少面板重开不丢位置 */
  let stkPosMem = null, stkPosMemDirty = false, stkPosWarned = false;
  function warnStkPosFail() {
    if (stkPosWarned) return;
    stkPosWarned = true;
    try {
      if (window.Y && Y.util && Y.util.saveFail) Y.util.saveFail('本地存储不可用，表情面板位置只在本次打开内记住');
      else console.warn('[yanio] 本地存储不可用，表情面板位置只在本次打开内记住');
    } catch (e) {}
  }
  function readStkPos() {
    if (!stkPosMemDirty || !stkPosMem) {
      try {
        const raw = localStorage.getItem(STK_POS_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          if (d && typeof d === 'object') { stkPosMem = d; stkPosMemDirty = false; return d; }
        }
      } catch (e) {}
    }
    if (stkPosMem) return stkPosMem;
    /* 旧版曾记在 prefs.stkPos，读到就顺手沿用 */
    try {
      const st = window.Y && window.Y.store;
      const legacy = st && st.prefs ? ((st.prefs() || {}).stkPos) : null;
      if (legacy && typeof legacy === 'object') {
        if (legacy.book || legacy.cat || legacy.group) return legacy;
        const pick = legacy.dm || legacy.chat || legacy.sms;
        if (pick && typeof pick === 'object') return pick;
      }
    } catch (e) {}
    return {};
  }
  function stkItemSig(it) {
    return String((it && it.src) || '') + '|' + String((it && it.text) || '');
  }
  function stkCurrentGroupKeys() {
    const cat = stkCats[stkActive];
    const groups = stkGroupsOf(cat);
    if (!cat || stkGroup === 'all') return [];
    const g = groups.filter(function (x) { return x.name === stkGroup; })[0];
    return g ? g.items.slice(0, 20).map(stkItemSig) : [];
  }
  /* 分组改名后按组内卡片指纹找回；真删掉了才回退「全部」 */
  function resolveStkGroup(groups, saved) {
    const want = saved && saved.group ? String(saved.group) : 'all';
    if (want === 'all') return { name: 'all', ok: true };
    if (groups.some(function (g) { return g.name === want; })) return { name: want, ok: true };
    const sig = saved && Array.isArray(saved.groupKeys) ? saved.groupKeys : [];
    if (sig.length) {
      let best = '', bestHit = 0;
      groups.forEach(function (g) {
        const keys = {};
        g.items.forEach(function (it) { keys[stkItemSig(it)] = 1; });
        let hit = 0;
        sig.forEach(function (k) { if (keys[k]) hit++; });
        if (hit > bestHit) { bestHit = hit; best = g.name; }
      });
      if (best && bestHit > 0) return { name: best, ok: true };
    }
    return { name: 'all', ok: false };
  }
  function saveStkPos() {
    const grid = bodyEl && bodyEl.querySelector('.x-stk-grid');
    const cat = stkCats[stkActive];
    const cur = {
      group: stkGroup,
      groupKeys: stkCurrentGroupKeys(),
      scroll: grid ? Math.max(0, Math.round(grid.scrollTop || 0)) : 0
    };
    if (cat) stkPosCats[stkCatPosKey(stkBook, cat.key)] = cur;
    const state = {
      book: stkBook,
      cat: (cat && cat.key) || '',
      group: cur.group,
      groupKeys: cur.groupKeys,
      scroll: cur.scroll,
      cats: stkPosCats
    };
    stkPosMem = state;
    try {
      localStorage.setItem(STK_POS_KEY, JSON.stringify(state));
      stkPosMemDirty = false;
    } catch (e) {
      stkPosMemDirty = true;
      warnStkPosFail();
    }
  }
  function scheduleSaveStkPos() {
    clearTimeout(stkPosTimer);
    stkPosTimer = setTimeout(function () { stkPosTimer = 0; saveStkPos(); }, 140);
  }
  function restoreStkScroll(v) {
    const grid = bodyEl && bodyEl.querySelector('.x-stk-grid');
    if (!grid || !(v > 0)) return;
    ensureStkRenderedTo(v);
    grid.scrollTop = v;
    requestAnimationFrame(function () {
      const g = bodyEl && bodyEl.querySelector('.x-stk-grid');
      if (!g) return;
      ensureStkRenderedTo(v);
      g.scrollTop = v;
    });
  }
  /* 切到某分类后，按该分类上次记住的 tag 恢复分组；没有记录就回「全部」 */
  function restoreStkCatPos(cat) {
    if (!cat) { stkGroup = 'all'; return null; }
    const entry = stkPosCats[stkCatPosKey(stkBook, cat.key)];
    if (!entry || typeof entry !== 'object') { stkGroup = 'all'; return null; }
    const gr = resolveStkGroup(stkGroupsOf(cat), entry);
    stkGroup = gr.name;
    return gr.ok ? entry : null;
  }
  function paintStkStyleBtn(sheet) {
    const b = sheet && sheet.querySelector('[data-xstk-style]');
    if (!b) return;
    b.textContent = stkBig ? '大表情' : '小气泡';
    b.classList.toggle('on', stkBig);
    b.setAttribute('aria-pressed', stkBig ? 'true' : 'false');
    b.setAttribute('aria-label', stkBig
      ? '发送样式：大透明表情，点击切换为小气泡'
      : '发送样式：小气泡，点击切换为大透明表情');
    b.title = stkBig ? '当前：大透明表情（点击切回小气泡）' : '当前：小气泡（点击切换大透明表情）';
  }
  function paintStkModeBtn(sheet) {
    const b = sheet && sheet.querySelector('[data-xstk-mode]');
    if (!b) return;
    b.textContent = stkAutoClose ? '发送后关闭' : '发送后保持';
    b.classList.toggle('on', stkAutoClose);
    b.setAttribute('aria-pressed', stkAutoClose ? 'true' : 'false');
    b.setAttribute('aria-label', stkAutoClose
      ? '发送后自动关闭面板，点击切换为保持打开'
      : '发送后保持面板打开手动关闭，点击切换为自动关闭');
    b.title = stkAutoClose ? '发送后关闭面板（点击切换为保持打开）' : '发送后保持面板打开（点击切换为自动关闭）';
  }
  function stkPanelHtml() {
    return '<section class="x-stk-sheet" role="dialog" aria-modal="true" aria-label="表情包">' +
      '<header class="x-stk-head">' +
        '<button class="x-stk-mode" type="button" data-xstk-mode aria-pressed="true">发送后关闭</button>' +
        '<b>表情</b>' +
        '<button class="x-stk-x" type="button" data-xstk-close aria-label="关闭表情">×</button></header>' +
      '<div class="x-stk-body">' +
        '<nav class="x-stk-packs" aria-label="表情分组"></nav>' +
        '<div class="x-stk-main">' +
          '<div class="x-stk-books" role="tablist" aria-label="字卡来源">' +
            '<button class="x-stk-book" type="button" data-xstk-book="preset" role="tab">系统预设字卡</button>' +
            '<button class="x-stk-book" type="button" data-xstk-book="added" role="tab">自行添加字卡</button>' +
          '</div>' +
          '<div class="x-stk-title">' +
            '<div class="x-stk-title-row"><b></b><span class="x-stk-count"></span>' +
              '<button class="x-stk-style" type="button" data-xstk-style aria-pressed="false">小气泡</button></div>' +
            '<div class="x-stk-groups" hidden></div>' +
          '</div>' +
          '<div class="x-stk-grid"></div>' +
          '<div class="x-stk-gpick" hidden>' +
            '<header class="x-stk-gpick-head">' +
              '<b>选择分组</b>' +
              '<button type="button" class="x-stk-gpick-x" data-xstk-gpickclose aria-label="关闭分组选择">×</button>' +
            '</header>' +
            '<div class="x-stk-gpick-search">' +
              '<input type="search" class="x-stk-gpick-q" id="x-stk-gpick-q" placeholder="搜索分组名…" autocomplete="off">' +
            '</div>' +
            '<div class="x-stk-gpick-list"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<p class="x-stk-foot">点一下直接发送</p>' +
    '</section>';
  }
  function defaultStkCat() {
    for (let i = 0; i < stkCats.length; i++) {
      if (stkCats[i].key === 'emoji' && stkCats[i].count) return i;
    }
    for (let i = 0; i < stkCats.length; i++) {
      if (stkCats[i].count) return i;
    }
    return 0;
  }
  function stkGroupsOf(cat) {
    return cat ? cat.groups.filter(function (g) { return g.items.length; }) : [];
  }
  function renderStkGroups(sheet, cat, groups) {
    const groupsEl = sheet && sheet.querySelector('.x-stk-groups');
    if (!groupsEl) return;
    if (!groups.length) {
      groupsEl.hidden = true;
      groupsEl.innerHTML = '';
      return;
    }
    groupsEl.hidden = false;
    function chip(name, label, count) {
      return '<button type="button" class="x-stk-gchip' + (stkGroup === name ? ' on' : '') +
        '" data-xstk-gname="' + esc(name) + '">' + esc(label) + ' · ' + count + '</button>';
    }
    let html;
    if (groups.length > 8) {
      html = chip('all', '全部', cat.count);
      if (stkGroup !== 'all') {
        const cur = groups.filter(function (g) { return g.name === stkGroup; })[0];
        if (cur) html += chip(cur.name, cur.name, cur.items.length);
      }
      html += '<button type="button" class="x-stk-gchip x-stk-gmore" data-xstk-gpickopen="1">选分组 · ' + groups.length + '</button>';
    } else {
      html = chip('all', '全部', cat.count) + groups.map(function (g) {
        return chip(g.name, g.name, g.items.length);
      }).join('');
    }
    groupsEl.innerHTML = html;
  }
  function stkGpickRows(q) {
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    if (!sheet) return '';
    const cat = stkCats[stkActive];
    if (!cat) return '';
    const groups = stkGroupsOf(cat);
    const norm = String(q || '').trim().toLowerCase();
    const rows = [{ name: 'all', label: '全部', count: cat.count }].concat(groups.map(function (g) {
      return { name: g.name, label: g.name, count: g.items.length };
    })).filter(function (x) {
      return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
    });
    if (!rows.length) return '<div class="x-stk-gempty">没有匹配的分组</div>';
    return rows.map(function (x) {
      return '<button type="button" class="x-stk-grow' + (stkGroup === x.name ? ' on' : '') +
        '" data-xstk-gpickset="' + esc(x.name) + '">' +
        '<span class="x-stk-grow-nm">' + esc(x.label) + '</span>' +
        '<span class="x-stk-grow-ct">' + x.count + ' 张</span></button>';
    }).join('');
  }
  function paintStkGpick(q) {
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    const list = sheet && sheet.querySelector('.x-stk-gpick-list');
    if (list) list.innerHTML = stkGpickRows(q);
  }
  function openStkGpick() {
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    if (!sheet) return;
    const gp = sheet.querySelector('.x-stk-gpick');
    const q = sheet.querySelector('#x-stk-gpick-q');
    if (!gp) return;
    if (q) q.value = '';
    paintStkGpick('');
    gp.hidden = false;
  }
  function closeStkGpick() {
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    const gp = sheet && sheet.querySelector('.x-stk-gpick');
    if (!gp) return;
    gp.hidden = true;
    const q = sheet.querySelector('#x-stk-gpick-q');
    if (q) q.value = '';
  }
  function drawStk() {
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    if (!sheet) return;
    paintStkModeBtn(sheet);
    paintStkStyleBtn(sheet);
    const booksEl = sheet.querySelector('.x-stk-books');
    if (booksEl) {
      Array.prototype.forEach.call(booksEl.querySelectorAll('[data-xstk-book]'), function (b) {
        const on = b.dataset.xstkBook === stkBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const packsEl = sheet.querySelector('.x-stk-packs');
    const gridEl = sheet.querySelector('.x-stk-grid');
    if (gridEl && !gridEl.dataset.stkScrollBound) {
      gridEl.dataset.stkScrollBound = '1';
      gridEl.addEventListener('scroll', function () {
        scheduleSaveStkPos();
        maybeStkMore();
      }, { passive: true });
    }
    const titleEl = sheet.querySelector('.x-stk-title b');
    const countEl = sheet.querySelector('.x-stk-count');
    const groupsEl = sheet.querySelector('.x-stk-groups');
    const cat = stkCats[stkActive];
    packsEl.innerHTML = stkCats.map(function (c, i) {
      return '<button type="button" class="x-stk-pack' + (i === stkActive ? ' on' : '') +
        '" data-xstk-pack="' + i + '"><b>' + esc(c.name) + '</b><span>' + c.count + '</span></button>';
    }).join('');
    stkFlat = [];
    stkEntries = [];
    stkRenderPos = 0;
    resetStkGridIO();
    const styleBtn = sheet.querySelector('[data-xstk-style]');
    if (styleBtn) styleBtn.hidden = true;
    if (!cat) {
      titleEl.textContent = '表情';
      countEl.textContent = '';
      if (groupsEl) { groupsEl.hidden = true; groupsEl.innerHTML = ''; }
      gridEl.innerHTML = '<div class="x-stk-empty"><b>还没有表情</b><span>去桌面「字卡库」上传表情包，这里就会显示。</span></div>';
      return;
    }
    const groups = stkGroupsOf(cat);
    if (stkGroup !== 'all' && !groups.some(function (g) { return g.name === stkGroup; })) stkGroup = 'all';
    titleEl.textContent = cat.name;
    countEl.textContent = cat.count + ' 张';
    renderStkGroups(sheet, cat, groups);
    /* 只有当前分类里真的有 emoji 才显示「小气泡 / 大表情」切换（和聊天页同一口径） */
    if (styleBtn) {
      const hasEmoji = cat.groups.some(function (g) {
        return g.items.some(function (it) {
          return !it.src && (it.kind === 'emoji' || it.kind === 'sticker');
        });
      });
      styleBtn.hidden = !(hasEmoji && cat.count > 0);
    }
    paintStkStyleBtn(sheet);
    if (!cat.count) { gridEl.innerHTML = stkEmpty(cat.key); return; }

    const shown = stkGroup === 'all' ? groups : groups.filter(function (g) { return g.name === stkGroup; });
    const showGroup = stkGroup === 'all' && groups.length > 1;
    shown.forEach(function (g) {
      if (showGroup) stkEntries.push({ title: true, name: g.name, count: g.items.length });
      g.items.forEach(function (it) {
        const i = stkFlat.length;
        stkFlat.push(it);
        stkEntries.push({ it: it, i: i });
      });
    });
    gridEl.innerHTML = '';
    appendStkChunk();
    gridEl.scrollTop = 0;
  }
  function openStk() {
    const inp = $('#x-dm-input', bodyEl);
    const keep = inp ? inp.value : '';
    gifOpen = false;
    stkOpen = true;
    const saved = readStkPos();
    stkBook = saved.book === 'added' ? 'added' : 'preset';
    stkPosCats = readStkSaveCats(saved);
    stkCats = buildStkCats();
    const catKey = String(saved.cat || '');
    let ci = -1;
    if (catKey) {
      for (let i = 0; i < stkCats.length; i++) {
        if (stkCats[i].key === catKey) { ci = i; break; }
      }
    }
    /* 空分类（字卡被删光）不再停在空页，回退到第一个有内容的分类 */
    const catMatched = ci >= 0 && stkCats[ci].count > 0;
    stkActive = catMatched ? ci : defaultStkCat();
    const curCat = stkCats[stkActive];
    const savedEntry = curCat ? stkPosCats[stkCatPosKey(stkBook, curCat.key)] : null;
    const posSrc = savedEntry || (catMatched ? saved : null);
    const gr = resolveStkGroup(stkGroupsOf(curCat), posSrc || {});
    stkGroup = gr.name;
    stkAutoClose = readStkAutoClose();
    stkBig = readStkBig();
    render();
    if (posSrc && gr.ok) restoreStkScroll(Number(posSrc.scroll) || 0);
    saveStkPos();
    const next = $('#x-dm-input', bodyEl);
    if (next && keep) next.value = keep;
  }
  function closeStk() {
    clearTimeout(stkPosTimer);
    stkPosTimer = 0;
    if (stkOpen) saveStkPos();
    stkOpen = false;
    const sheet = bodyEl && bodyEl.querySelector('.x-stk-sheet');
    if (sheet) sheet.remove();
    const btn = bodyEl && bodyEl.querySelector('[data-xdm-emoji]');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function sendStkItem(item) {
    const t = threadOf(dmId);
    if (!t || !item) return;
    markDmActive(t.id);
    const at = Date.now();
    let m, context;
    if (item.src) {
      m = { from: POV ? 'them' : 'me', kind: 'sticker', src: item.src, img: item.src, text: item.text || '表情包', alt: item.text || '表情', at: at };
      if (POV) m.viaPhone = 1;
      context = '[表情]';
    } else {
      const text = String(item.text || '').trim();
      if (!text) return;
      /* 小气泡＝普通文字消息（和以前一样）；大表情＝kind:'emoji' + big，渲染成不带气泡的大表情 */
      m = { from: POV ? 'them' : 'me', text: text, at: at };
      if (POV) m.viaPhone = 1;
      if (stkBig && !item.src && (item.kind === 'emoji' || item.kind === 'sticker')) {
        m.kind = 'emoji';
        m.big = 1;
      }
      context = text;
    }
    t.msgs.push(m);
    H.saveFields(['sms']);
    if (!POV && item.src && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(item.src, m.text || '私信图片'); } catch (e) {}
    }
    if (!POV && H.social && H.social.onUserMessage) {
      try { H.social.onUserMessage('dm', m, t.msgs, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId())); } catch (e) {}
    }
    refreshDmBody(t, false, true);
    scheduleDmRead(t, at);
    if (!POV) {
      if (H.relay && H.relay.autoSms) {
        try {
          H.relay.autoSms('私信', item.src
            ? { kind: 'sticker', img: item.src, text: item.text || '[表情]' }
            : { kind: m.kind === 'emoji' ? 'emoji' : 'text', text: m.text, big: m.big },
            (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId()));
        } catch (e) {}
      }
      if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
        H.contactReply(t, context, { onTyping: function (on) { setDmTyping(t.id, on); } });
      }
    }
  }
  /* 私信拍一拍跟随动态页当前 X 主题（桌面 x-dark；手机夜间除非强制浅色） */
  function pokeDark() {
    try {
      const cs = window.getComputedStyle(H.panel || document.body);
      const bg = String(cs.getPropertyValue('--x-bg') || '').trim().toLowerCase();
      if (bg === '#000000' || bg === '#000' || bg === 'black' || bg === 'rgb(0, 0, 0)') return true;
      if (bg === '#ffffff' || bg === '#fff' || bg === 'white' || bg === 'rgb(255, 255, 255)') return false;
    } catch (e) {}
    return theme === 'dark';
  }
  /* 落一条拍一拍：动作原文 + 发送时的格式/模板入库，TA 按私信节奏回话 */
  function sendDmPoke(action, fmt, tpl, t){
    t = t && t.id ? (threadOf(t.id) || t) : (threadOf(dmId) || t);
    if (!t) return;
    markDmActive(t.id);
    const at = Date.now();
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const f = fmts.indexOf(fmt) >= 0 ? fmt : 'std';
    const m = { from: POV ? 'them' : 'me', kind: 'poke', text: String(action || '').trim(), pokeFmt: f, at: at };
    if (POV) m.viaPhone = 1;
    if (f === 'tpl' && tpl) m.pokeTpl = String(tpl).slice(0, 120);
    t.msgs.push(m);
    H.saveFields(['sms']);
    if (!POV && H.social && H.social.onUserMessage) {
      try { H.social.onUserMessage('dm', m, t.msgs, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId())); } catch (e) {}
    }
    refreshDmBody(t, false, true);
    scheduleDmRead(t, at);
    if (!POV && isPrimaryThread(t) && typeof H.contactReply === 'function') {
      H.contactReply(t, '拍了拍你', { onTyping: function (on) { setDmTyping(t.id, on); } });
    }
  }
  function bindStkOutside() {
    if (stkOutsideBound) return;
    stkOutsideBound = true;
    document.addEventListener('pointerdown', function (e) {
      if (!stkOpen || H.current !== 'moments' || !bodyEl) return;
      const sheet = bodyEl.querySelector('.x-stk-sheet');
      if (!sheet) return;
      const btn = bodyEl.querySelector('[data-xdm-emoji]');
      if (sheet.contains(e.target) || (btn && btn.contains(e.target))) return;
      closeStk();
    }, true);
  }

  function shrinkImage(file, cb) {
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || max) * scale));
        const h = Math.max(1, Math.round((img.height || max) * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        if (!ctx) { cb(reader.result); return; }
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let out = '';
        try { out = cv.toDataURL('image/jpeg', 0.82); } catch (e) { out = reader.result; }
        cb(out);
      };
      img.onerror = function () { H.toast('这张图片打不开，换一张 JPG / PNG 试试'); cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { H.toast('读取图片失败'); cb(''); };
    reader.readAsDataURL(file);
  }

  function sendDmMedia(t, kind, img, context, extra) {
    if (t && t.id) { const cur = threadOf(t.id); if (cur) t = cur; }
    if (!t || !img) return;
    markDmActive(t.id);
    const at = Date.now();
    const mm = {
      from: POV ? 'them' : 'me',
      kind: kind,
      img: img,
      text: kind === 'gif' ? '[GIF]' : '[图片]',
      at: at
    };
    if (extra && extra.snow) mm.snow = 1;
    if (POV) mm.viaPhone = 1;
    t.msgs.push(mm);
    H.saveFields(['sms']);
    if (!POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(img, kind === 'gif' ? 'GIF' : '私信图片'); } catch (e) {}
    }
    if (page === 'dm' && dmId === t.id) {
      gifOpen = false;
      if (stkOpen) closeStk();
      const panel = bodyEl && bodyEl.querySelector('.x-gif-panel');
      if (panel) panel.remove();
      refreshDmBody(t, false, true);
    }
    scheduleDmRead(t, at);
    if (!POV) {
      if (H.relay && H.relay.autoSms) {
        H.relay.autoSms('私信', { kind: kind, img: img, text: kind === 'gif' ? '[GIF]' : '[图片]' }, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId()));
      }
      if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
        H.contactReply(t, context || '[图片]', {
          onTyping: function (on) { setDmTyping(t.id, on); }
        });
      }
    }
  }

  function sendDmVideo(t, videoRef, poster, dur) {
    if (t && t.id) { const cur = threadOf(t.id); if (cur) t = cur; }
    videoRef = String(videoRef || '');
    if (!t || !videoRef) return;
    markDmActive(t.id);
    const at = Date.now();
    const mm = {
      from: POV ? 'them' : 'me',
      kind: 'video',
      img: videoRef,
      poster: String(poster || ''),
      dur: Number(dur) || 0,
      text: '[视频]',
      at: at
    };
    if (POV) mm.viaPhone = 1;
    t.msgs.push(mm);
    H.saveFields(['sms']);
    if (page === 'dm' && dmId === t.id) {
      gifOpen = false;
      if (stkOpen) closeStk();
      refreshDmBody(t, false, true);
    }
    scheduleDmRead(t, at);
    if (!POV) {
      if (H.relay && H.relay.autoSms) {
        H.relay.autoSms('私信', { kind: 'video', img: videoRef, text: '[视频]' }, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId()));
      }
      if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
        H.contactReply(t, '[视频]', {
          onTyping: function (on) { setDmTyping(t.id, on); }
        });
      }
    }
  }

  function sendDmVoice(t, sec, audio) {
    if (t && t.id) { const cur = threadOf(t.id); if (cur) t = cur; }
    audio = String(audio || '').trim();
    if (!t || !audio) return;
    markDmActive(t.id);
    const at = Date.now();
    const m = {
      from: POV ? 'them' : 'me',
      kind: 'voice',
      dur: Math.max(1, Math.min(60, Math.round(Number(sec) || 1))),
      audio: audio,
      text: '语音',
      at: at
    };
    if (POV) m.viaPhone = 1;
    t.msgs.push(m);
    H.saveFields(['sms']);
    if (page === 'dm' && dmId === t.id) {
      if (stkOpen) closeStk();
      gifOpen = false;
      refreshDmBody(t, false, true);
    }
    scheduleDmRead(t, at);
    if (!POV) {
      const cid = contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId();
      if (H.relay && H.relay.autoSms) {
        try { H.relay.autoSms('私信', { kind: 'voice', dur: m.dur, audio: m.audio, text: '语音' }, cid); } catch (e) {}
      }
      if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
        H.contactReply(t, '语音', {
          onTyping: function (on) { setDmTyping(t.id, on); }
        });
      }
    }
  }

  function dmQuickIsOpen() { return !!(dmQuickEl && dmQuickEl.parentNode); }
  function closeDmQuick() {
    if (dmQuickEl && dmQuickEl.parentNode) dmQuickEl.parentNode.removeChild(dmQuickEl);
    dmQuickEl = null;
    document.removeEventListener('pointerdown', onDmQuickDown, true);
  }
  function toggleDmQuick(anchor) {
    if (dmQuickIsOpen()) { closeDmQuick(); return; }
    openDmQuick(anchor);
  }
  function onDmQuickDown(e) {
    if (!dmQuickEl) return;
    /* 点在「+」按钮上交给 click 去切换开关：pointerdown 先关、click 再开会导致永远关不掉、一直闪 */
    const t = e.target;
    if (t && t.closest && t.closest('[data-xdm-quick]')) return;
    if (!dmQuickEl.contains(t)) closeDmQuick();
  }
  function toggleDmVoice() {
    if (dmRec) dmFinishRec(false);
    if (stkOpen) closeStk();
    if (gifOpen) gifOpen = false;
    const oldInp = $('#x-dm-input', bodyEl);
    const keep = oldInp ? oldInp.value : '';
    dmVoiceOn = !dmVoiceOn;
    render();
    const nextInp = $('#x-dm-input', bodyEl);
    if (nextInp) {
      nextInp.value = keep;
      if (!dmVoiceOn) { try { nextInp.focus(); } catch (err) {} }
    }
  }
  function openDmPoke() {
    if (H.openPoke) {
      if (stkOpen) closeStk();
      const t = threadOf(dmId);
      let myLabel = '';
      try {
        const cd = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
        myLabel = (cd && cd.profile && cd.profile.me) || '';
      } catch (e) {}
      if (!myLabel || myLabel === '序' || myLabel === '我') myLabel = '用户';
      H.openPoke({
        skin: 'dm',
        dark: pokeDark(),
        cid: t ? String(t.id || '').replace(/^dm-/, '') : '',
        me: POV ? meName() : myLabel,
        peer: t ? dmPeerName(t) : '联系人',
        send: function (action, fmt, tpl) { sendDmPoke(action, fmt, tpl, t); }
      });
    } else if (H.toast) H.toast('拍一拍还没准备好');
  }
  function openDmQuick(anchor) {
    if (!bodyEl) return;
    closeDmQuick();
    const t = threadOf(dmId);
    if (!t) return;
    const cid = threadCid(t) || contactId() || 'ta';
    const name = dmPeerName(t) || '联系人';
    const items = POV ? [] : [
      ['gift', '礼物'], ['music', '音乐'], ['fav', '收藏'], ['snow', '雪迹'], ['wenxin', '问心'], ['touch', '触碰']
    ];
    const menu = document.createElement('div');
    menu.className = 'x-dm-quick-menu';
    menu.innerHTML = items.map(function (x) {
      return '<button type="button" data-dm-quick="' + x[0] + '">' + x[1] + '</button>';
    }).join('') +
      '<button type="button" data-dm-quick="poke">拍一拍</button>' +
      '<button type="button" data-dm-quick="voice">' + (dmVoiceOn ? '切换到键盘' : '语音') + '</button>' +
      (POV ? '' : '<button type="button" data-dm-call="voice">语音通话</button>' +
        '<button type="button" data-dm-call="video">视频通话</button>');
    menu.addEventListener('click', function (ev) {
      const b = ev.target.closest('button');
      if (!b) return;
      ev.stopPropagation();
      const tool = b.getAttribute('data-dm-quick');
      const mode = b.getAttribute('data-dm-call');
      closeDmQuick();
      if (tool === 'poke') { openDmPoke(); return; }
      if (tool === 'voice') { toggleDmVoice(); return; }
      if (tool === 'fav') {
        if (H && typeof H.openFavPicker === 'function') H.openFavPicker({ box: 'dm', cid: cid, name: name });
        else if (H.toast) H.toast('收藏功能还没准备好');
        return;
      }
      if (tool) {
        const Q = window.YanioChatQuick;
        if (Q && typeof Q.open === 'function') Q.open(tool, { box: 'dm', cid: cid, name: name });
        else if (H.toast) H.toast('快捷功能还没准备好');
        return;
      }
      if (mode) {
        if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
          window.YanioChatCall.start({ app: 'dm', cid: cid, name: name, mode: mode === 'video' ? 'video' : 'voice' });
        } else if (H.toast) H.toast('通话功能还没准备好');
      }
    });
    bodyEl.appendChild(menu);
    dmQuickEl = menu;
    const ar = anchor.getBoundingClientRect();
    const br = bodyEl.getBoundingClientRect();
    const w = menu.offsetWidth || 150, h = menu.offsetHeight || 240;
    let left = ar.left - br.left + ar.width / 2 - w / 2;
    left = Math.max(8, Math.min(br.width - w - 8, left));
    let top = ar.top - br.top - h - 8;
    if (top < 8) top = ar.bottom - br.top + 8;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    document.addEventListener('pointerdown', onDmQuickDown, true);
  }
  function dmFormHtml() {
    const t = threadOf(dmId);
    const ph = t ? '发消息给 ' + dmPeerName(t) : '开始一条新消息';
    let qbar = '';
    if (dmQuote && dmQuote.threadId === dmId) {
      const qMine = POV ? dmQuote.from === 'them' : dmQuote.from === 'me';
      let who = qMine ? '你' : (POV ? dataUserName() : dmPeerName(t));
      let qVia = '';
      if(dmQuote.viaPhone || dmQuote.fwdVia){
        const real = dmQuote.viaPhone
          ? viaNameFor(dmQuote, t, dmQuote.from === 'me' ? dataContactName(t) : dataUserName())
          : (dmQuote.fwdVia === 'contact' ? dataContactName(t) : dataUserName());
        who = real;
        qVia = '<i class="via-mark quote-via qb-via">由 ' + esc(real) + ' 发送</i>';
      }
      qbar = '<div class="x-dm-quote-bar"><span class="x-dm-quote-k">引用 ' + esc(who) + '</span>' + qVia +
        dmQuoteImgHtml(dmQuote, true) +
        '<span class="x-dm-quote-t">' + esc(dmQuote.text || '') + '</span>' +
        '<button type="button" class="x-dm-quote-x" data-xdm-qclear aria-label="取消引用">' + IC.close + '</button></div>';
    }
    return qbar + '<form class="x-dm-form' + (dmVoiceOn ? ' voice-on' : '') + '" id="x-dm-form" autocomplete="off">' +
      '<span class="x-dm-tools">' +
        '<button class="x-dm-tool" type="button" data-xdm-image aria-label="发送图片">' + IC.image + '</button>' +
        '<button class="x-dm-tool" type="button" data-xdm-gif aria-label="发送 GIF">' + IC.gif + '</button>' +
        '<button class="x-dm-tool" type="button" data-xdm-video aria-label="发送视频">' + IC.video + '</button>' +
        '<button class="x-dm-tool" type="button" data-xdm-emoji aria-label="表情" aria-haspopup="dialog" aria-expanded="' + (stkOpen ? 'true' : 'false') + '">' + IC.emoji + '</button>' +
        '<button class="x-dm-tool' + (dmVoiceOn ? ' on' : '') + '" type="button" data-xdm-quick aria-label="更多功能" title="更多功能">' + IC.plus + '</button>' +
      '</span>' +
      '<input id="x-dm-input" type="search" maxlength="300" value="' + esc((t && t.xDraft) || '') + '" placeholder="' + esc(ph) + '">' +
      '<button class="x-dm-hold" type="button" data-xdm-hold aria-label="按住说话">按住 说话</button>' +
      '<input type="file" id="x-dm-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
      '<input type="file" id="x-dm-video" accept="video/*" class="x-file-off" tabindex="-1" aria-hidden="true">' +
      '<button class="x-dm-send" type="submit" aria-label="发送">' + IC.send + '</button></form>';
  }

  /* ---------------- 发帖弹层 / 图片查看 ---------------- */
  function replyHintHtml() {
    if (!replyCtx) return '';
    const to = replyCtx.toName ? '回复 ' + replyCtx.toName : (replyCtx.toId ? '回复这条评论' : '回复这条动态');
    return '<div class="x-reply-hint"><span>' + esc(to) + '</span>' +
      (replyCtx.quote ? '<small>「' + esc(String(replyCtx.quote).slice(0, 48)) + '」</small>' : '') +
      '<button type="button" data-xreply-cancel aria-label="取消回复">' + IC.close + '</button></div>';
  }
  function visBarHtml() {
    if (POV) return '';
    const c = mconf();
    const vis = composeVis || defaultVis();
    const locked = !!c.privateAccount;
    return '<div class="x-visbar">' +
      (locked ? '' : '<button class="x-vis-opt' + (vis !== 'contacts' ? ' on' : '') + '" type="button" data-xvis="all">' + IC.globe + '公开</button>') +
      '<button class="x-vis-opt' + (vis === 'contacts' ? ' on' : '') + '" type="button" data-xvis="contacts">' + IC.lock + '仅联系人</button>' +
      (locked ? '<span class="x-vis-note">私密账号</span>' : '') +
    '</div>';
  }
  function sheetStkCats() {
    const cid = activeContactId() || 'ta';
    const YM = window.Y && window.Y.materials;
    const out = { sticker: [], image: [], emoji: [], kao: [] };
    const seenE = {};
    const addEmoji = function (t) {
      const v = String(t || '').trim();
      if (!v || seenE[v]) return;
      seenE[v] = 1;
      out.emoji.push({ src: '', text: v });
    };
    EMOJI.forEach(addEmoji);
    if (!YM || typeof YM.pool !== 'function') return out;
    try { if (YM.invalidate) YM.invalidate(); } catch (e) {}
    const pool = function (path) {
      try { return YM.pool(cid, path) || []; } catch (e) { return []; }
    };
    const seenS = {};
    pool('import.表情包').forEach(function (x) {
      const src = String((x && x.src) || '').trim();
      if (!src || seenS[src]) return;
      seenS[src] = 1;
      out.sticker.push({ src: src, text: String((x && x.text) || '表情包') });
    });
    pool('import.图片').forEach(function (x) {
      const src = String((x && x.src) || '').trim();
      if (!src || seenS[src]) return;
      seenS[src] = 1;
      out.image.push({ src: src, text: String((x && x.text) || '图片') });
    });
    const seenT = {};
    const addTexts = function (path, kind) {
      pool(path).forEach(function (x) {
        if (x && x.src) return;
        const t = String((x && (x.text || x.title || x.name)) || '').trim();
        if (!t || seenT[kind + t]) return;
        seenT[kind + t] = 1;
        out[kind].push({ src: '', text: t.slice(0, 120) });
      });
    };
    pool('import.emoji').forEach(function (x) {
      if (x && x.src) return;
      const t = String((x && (x.text || x.title || x.name)) || '').trim();
      if (!t || seenE[t]) return;
      seenE[t] = 1;
      out.emoji.push({ src: '', text: t });
    });
    addTexts('import.颜文字', 'kao');
    return out;
  }
  function sheetStkPickerHtml() {
    const isReply = !!replyCtx;
    const tabs = isReply
      ? [{ k: 'emoji', label: 'emoji' }, { k: 'kao', label: '颜文字' }]
      : [{ k: 'sticker', label: '表情包' }, { k: 'emoji', label: 'emoji' }, { k: 'kao', label: '颜文字' }, { k: 'image', label: '图片' }];
    let tab = sheetStkTab;
    if (!tabs.some(function (t) { return t.k === tab; })) tab = isReply ? 'emoji' : 'sticker';
    sheetStkTab = tab;
    const cats = sheetStkCats();
    const items = cats[tab] || [];
    sheetStkFlat = items;
    const tabHtml = tabs.map(function (t) {
      const on = t.k === tab;
      const n = (cats[t.k] || []).length;
      return '<button type="button" class="x-sheet-stk-tab' + (on ? ' on' : '') + '" data-xstk-sheet-tab="' + t.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        esc(t.label) + (n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('');
    let body = '';
    if (!items.length) {
      const name = tab === 'sticker' ? '表情包' : (tab === 'image' ? '图片' : (tab === 'emoji' ? 'emoji' : '颜文字'));
      body = '<div class="x-sheet-stk-empty"><b>还没有' + name + '</b><span>去桌面「字卡库 → 自行添加字卡」选「' + name + '」添加，这里就会出现。</span></div>';
    } else {
      body = '<div class="x-sheet-stk-grid' + (tab === 'sticker' || tab === 'image' ? ' is-img' : (tab === 'kao' ? ' is-kao' : ' is-text')) + '">' +
        items.map(function (it, i) {
          if (it.src) {
            const direct = stkSrc(it.src);
            const pic = direct
              ? '<img src="' + esc(direct) + '" alt="' + esc(it.text || '表情包') + '" loading="lazy">'
              : '<img data-mref="' + esc(it.src) + '" alt="' + esc(it.text || '表情包') + '" loading="lazy">';
            return '<button type="button" class="x-sheet-stk-cell is-img" data-xstk-sheet-pick="' + i + '" aria-label="' + esc(it.text || '表情包') + '">' + pic + '</button>';
          }
          const txt = String(it.text || '');
          const cls = tab === 'kao' ? ' is-kao' : (txt.length > 2 ? ' is-small' : '');
          return '<button type="button" class="x-sheet-stk-cell is-text' + cls + '" data-xstk-sheet-pick="' + i + '" aria-label="插入' + esc(txt.slice(0, 24)) + '">' + esc(txt) + '</button>';
        }).join('') + '</div>';
    }
    return '<div class="x-sheet-stk">' +
      '<div class="x-sheet-stk-tabs" role="tablist" aria-label="表情分类">' + tabHtml +
        '<button type="button" class="x-sheet-stk-close" data-xstk-sheet-close aria-label="收起表情">收起</button>' +
      '</div>' +
      '<div class="x-sheet-stk-body">' + body + '</div>' +
    '</div>';
  }
  function sheetHtml() {
    return '<div class="x-sheet">' +
      '<div class="x-sheet-card" role="dialog" aria-label="发帖">' +
        '<div class="x-sheet-top">' +
          '<button class="x-hbtn" type="button" data-xsheet-close aria-label="关闭">' + IC.close + '</button>' +
          '<button class="x-post" id="x-sheet-post" type="button" data-xsheet-post disabled>' + (replyCtx ? '回复' : '发帖') + '</button>' +
        '</div>' +
        '<div class="x-sheet-body">' +
          '<span class="x-ava"><img src="' + meAvatar() + '" alt=""></span>' +
          '<div class="x-sheet-main">' +
            replyHintHtml() +
            '<textarea id="x-sheet-ta" maxlength="220" rows="1" placeholder="' + (replyCtx ? '写下你的回复…' : '有什么新鲜事？') + '">' + esc(draft) + '</textarea>' +
            (replyCtx ? '' : (composeVideo
              ? '<div class="x-sheet-photo x-sheet-video">' + sheetVideoTag() +
                '<button type="button" data-xsheet-vdel aria-label="移除视频">' + IC.close + '</button></div>'
              : (composePhoto
                ? '<div class="x-sheet-photo"><img src="' + esc(H.photoSrc({ src: composePhoto })) + '" alt="待发布的图片">' +
                  '<button type="button" data-xsheet-imgdel aria-label="移除图片">' + IC.close + '</button></div>'
                : ''))) +
            (replyCtx ? '' : visBarHtml()) +
            '<div class="x-tools">' +
              (replyCtx ? '<span class="x-tool x-tool-img" aria-hidden="true">' + IC.image + '</span>'
                : '<label class="x-tool x-tool-img' + (composeVideo ? ' is-off' : '') + '" for="x-sheet-file" aria-label="添加图片">' + IC.image + '</label>') +
              (replyCtx ? '' : '<label class="x-tool x-tool-video" for="x-sheet-video" aria-label="添加视频">' + IC.video + '</label>') +
              '<span class="x-tool x-tool-gif" aria-hidden="true">' + IC.gif + '</span>' +
              '<span class="x-tool x-tool-poll" aria-hidden="true">' + IC.poll + '</span>' +
              '<button class="x-tool x-tool-emoji' + (sheetStkOpen ? ' on' : '') + '" type="button" data-xemoji aria-label="表情" aria-expanded="' + (sheetStkOpen ? 'true' : 'false') + '">' + IC.emoji + '</button>' +
              '<span class="x-tool x-tool-sched" aria-hidden="true">' + IC.schedule + '</span>' +
              '<span class="x-count" id="x-sheet-count"></span>' +
            '</div>' +
            (sheetStkOpen ? sheetStkPickerHtml() : '') +
            (replyCtx ? '' : '<input type="file" id="x-sheet-file" accept="image/*" class="x-file-off" tabindex="-1" aria-hidden="true"' + (composeVideo ? ' disabled' : '') + '>') +
            (replyCtx ? '' : '<input type="file" id="x-sheet-video" accept="video/*" class="x-file-off" tabindex="-1" aria-hidden="true">') +
          '</div>' +
        '</div>' +
      '</div></div>';
  }
  function lightboxHtml() {
    /* 私信图片：点开看大图 */
    if (typeof lightbox === 'string' && lightbox.indexOf('dmimg:') === 0) {
      const src = lightbox.slice(6);
      return '<div class="x-lightbox x-photoview">' +
        '<div class="x-lightbox-top"><button class="x-lightbox-x" type="button" data-xlb-close aria-label="关闭">' + IC.close + '</button></div>' +
        '<img src="' + esc(src) + '" alt="">' +
      '</div>';
    }
    /* 动态配图：点开看大图，多张可左右翻 */
    if (typeof lightbox === 'string' && lightbox.indexOf('postphoto:') === 0) {
      const rest = lightbox.slice(10);
      const cut = rest.lastIndexOf('|');
      const pid = cut >= 0 ? rest.slice(0, cut) : rest;
      const idx = Number(cut >= 0 ? rest.slice(cut + 1) : 0) || 0;
      const post = (H.S.moments || []).filter(function (x) { return x && String(x.id || '') === pid; })[0];
      const list = post ? postPhotoList(post) : [];
      if (!list.length) return '';
      const cur = Math.max(0, Math.min(idx, list.length - 1));
      const item = list[cur];
      const src = item.u || (H.photoSrc ? H.photoSrc({ src: item.ref }) : '');
      const img = src
        ? '<img src="' + esc(src) + '" alt="">'
        : '<img data-mref="' + esc(item.ref) + '" alt="">';
      const nav = list.length > 1
        ? '<div class="x-shotview-nav">' +
            '<button type="button" data-xphotostep="-1"' + (cur <= 0 ? ' disabled' : '') + ' aria-label="上一张">‹</button>' +
            '<span>' + (cur + 1) + ' / ' + list.length + '</span>' +
            '<button type="button" data-xphotostep="1"' + (cur >= list.length - 1 ? ' disabled' : '') + ' aria-label="下一张">›</button>' +
          '</div>'
        : '';
      const cap = String(post && post.text || '').trim();
      return '<div class="x-lightbox x-photoview">' +
        '<div class="x-lightbox-top"><button class="x-lightbox-x" type="button" data-xlb-close aria-label="关闭">' + IC.close + '</button></div>' +
        img + (cap ? '<p>' + esc(cap) + '</p>' : '') + nav + '</div>';
    }
    /* 截图动态：点开大图看，点背景 / × / Esc 关闭 */
    if (typeof lightbox === 'string' && lightbox.indexOf('shot:') === 0) {
      const rest = lightbox.slice(5);
      const cut = rest.lastIndexOf('|');
      const pid = cut >= 0 ? rest.slice(0, cut) : rest;
      const idx = Number(cut >= 0 ? rest.slice(cut + 1) : 0) || 0;
      const post = (H.S.moments || []).filter(function (x) { return x && String(x.id || '') === pid; })[0];
      const ps = post ? (Array.isArray(post.shots) && post.shots.length ? post.shots : (post.shot ? [post.shot] : [])) : [];
      const shot = ps[idx];
      if (!shot) return '';
      const fl = ps[0] && ps[0].look && typeof ps[0].look === 'object' ? ps[0].look : null;
      const nav = ps.length > 1
        ? '<div class="x-shotview-nav">' +
            '<button type="button" data-xshot-step="-1"' + (idx <= 0 ? ' disabled' : '') + ' aria-label="上一张">‹</button>' +
            '<span>' + (idx + 1) + ' / ' + ps.length + '</span>' +
            '<button type="button" data-xshot-step="1"' + (idx >= ps.length - 1 ? ' disabled' : '') + ' aria-label="下一张">›</button>' +
          '</div>'
        : '';
      return '<div class="x-lightbox x-shotview">' +
        '<div class="x-lightbox-top"><button class="x-lightbox-x" type="button" data-xlb-close aria-label="关闭">' + IC.close + '</button></div>' +
        '<div class="x-shotview-box">' + shotHtml(shot, fl, null, post && post.byId) + '</div>' + nav + '</div>';
    }
    const p = profilePhotos().filter(x => x.id === lightbox)[0];
    if (!p) return '';
    return '<div class="x-lightbox">' +
      '<div class="x-lightbox-top"><button class="x-lightbox-x" type="button" data-xlb-close aria-label="关闭">' + IC.close + '</button></div>' +
      (p.kind === 'video'
        ? '<video src="' + esc(H.photoSrc(p)) + '" controls autoplay playsinline></video>'
        : '<img src="' + esc(H.photoSrc(p)) + '" alt="">') +
      '<p>' + esc(p.cap || '') + ' · ' + esc(dayLabel(p.at)) + '</p></div>';
  }

  /* ---------------- 发布 ---------------- */
  function publish(text) {
    const v = String(text || '').trim();
    const ctx = replyCtx;

    /* 回复：写进那条动态的评论里，不再另起一条新帖 */
    if (ctx && ctx.postId) {
      if (!v) return;
      const post = H.S.moments.filter(x => x.id === ctx.postId)[0];
      if (!post) {
        draft = v;
        replyCtx = null;
        render();
        H.toast('这条动态已经不在了');
        return;
      }
      const cmt = POV
        ? { id: uid('c'), by: meName(), byId: contactId(), text: v, at: Date.now(), viaPhone: 1, viaSender: 'user' }
        : { id: uid('c'), by: meName(), me: true, text: v, at: Date.now() };
      if (ctx.toName) cmt.to = ctx.toName;
      if (ctx.toId) cmt.toId = ctx.toId;
      if (ctx.toText) cmt.toText = String(ctx.toText).slice(0, 40);
      post.comments = Array.isArray(post.comments) ? post.comments : [];
      post.comments.push(cmt);
      H.save();
      const sc = $('#x-scroll', bodyEl);
      const top = sc ? sc.scrollTop : 0;
      draft = '';
      replyCtx = null;
      sheetOpen = false;
      render();
      const next = $('#x-scroll', bodyEl);
      if (next) next.scrollTop = top;
      jumpToPost(post.id);
      H.toast(ctx.toName ? '已回复 ' + ctx.toName : '已回复');
      /* 联系人按概率回你的评论（设置 → 动态 → 回你的评论）；联系人视角不触发 */
      if (!POV && H.social && typeof H.social.onMyComment === 'function') {
        try { H.social.onMyComment(post, cmt); } catch (e) {}
      }
      return;
    }

    if (!v && !composePhoto && !composeVideo) return;
    const post = { id: uid('m'), text: v, at: Date.now() };
    if (composeVideo) {
      post.video = composeVideo;
      if (composeVposter) post.vposter = composeVposter;
      if (composeVdur) post.vdur = composeVdur;
    } else if (composePhoto) post.photo = composePhoto;
    if (POV) {
      post.by = meName();
      post.byId = contactId();
      post.viaPhone = 1;
      post.viaSender = 'user';
    } else if (isPrivate() || composeVis === 'contacts' || (!composeVis && defaultVis() === 'contacts')) post.vis = 'contacts';
    H.S.moments.unshift(post);
    H.saveFields(['moments']);
    draft = '';
    composePhoto = '';
    replyCtx = null;
    composeVis = null;
    sheetOpen = false;
    page = 'home';
    homeTab = 'foryou';
    resetLists();
    render();
    H.toast('已发布');
    const sc = $('#x-scroll', bodyEl);
    if (sc) sc.scrollTop = 0;
    /* 联系人稍后点赞 / 评论（概率见 桌面设置 → 动态 / Y.momentsConfig）；联系人视角不触发 */
    if (!POV && H.social && typeof H.social.onMyPost === 'function') {
      try { H.social.onMyPost(post); } catch (e) {}
    }
    /* 发完动态后也可能触发偷拿手机（冷却 / 概率见偷拿手机设置） */
    if (!POV && typeof H.maybeStealPhone === 'function') {
      setTimeout(function () {
        try { H.maybeStealPhone(null, 'moments'); } catch (e) {}
      }, 1500 + Math.random() * 2000);
    }
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    if (!bodyEl || !bodyEl.isConnected || H.current !== 'moments' || (H.panel && H.panel.hidden)) return;
    if (dmQuickEl) closeDmQuick();
    renderGen++;
    cancelFeedJobs();
    resetShotRenderCache();
    if (xRecordOverlay && !xRecordOverlay.hidden) closeXOverlay();
    /* 正看着时间线 / 通知页 / 私信：把对应未读就地收掉（桌面角标随即归零） */
    if (momentsOnScreen()) {
      if (page === 'home') markPostsReadIfNeeded();
      else if (page === 'notif') markAllNotifsSeen();
      else if (page === 'dm' && dmId) {
        if (!readThreads.has(dmId)) { readThreads.add(dmId); saveUI(); }
        const t = threadOf(dmId);
        const lm = lastOf(t);
        if (lm) markDmRead(dmId, lm.at || Date.now());
      }
    }
    applyTheme();
    if (page === 'dm' && dmId && !threadOf(dmId)) dmId = null;
    /* 换了一个会话就回到最后一页；同一会话里打字/已读刷新不丢已翻出来的旧消息 */
    if (dmId !== renderedDmId) { dmShown = DM_PAGE; renderedDmId = dmId; dmQuote = null; }
    const hideNav = page === 'settings' || page === 'bookmarks' || page === 'user' || page === 'editprofile' || page === 'edituser' || (page === 'dm' && !!dmId);
    const showFab = page !== 'settings' && page !== 'bookmarks' && page !== 'user' && page !== 'editprofile' && page !== 'edituser' && !(page === 'dm' && dmId) && !sheetOpen && !lightbox;
    if (dmSelectCtl) { const c = dmSelectCtl; dmSelectCtl = null; c.stop(); }
    bodyEl.innerHTML = '<div class="x-shell">' +
      headerHtml() +
      '<div class="x-scroll" id="x-scroll">' + pageHtml() + '</div>' +
      (!hideNav ? navHtml() : '') +
      (page === 'dm' && dmId && gifOpen ? gifPanelHtml() : '') +
      (page === 'dm' && dmId && stkOpen ? stkPanelHtml() : '') +
      (page === 'dm' && dmId ? dmFormHtml() : '') +
      (showFab ? '<button class="x-fab" type="button" data-xfab aria-label="发帖">' + IC.plus + '</button>' : '') +
      (sheetOpen ? sheetHtml() : '') +
      (lightbox ? lightboxHtml() : '') +
      (povDraftsOpen ? povDraftsHtml() : '') +
    '</div>';
    const dmOpen = page === 'dm' && !!dmId;
    dmHoldBottom = dmOpen && !suppressDmHold;
    bodyEl.onclick = onClick;
    wire();
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M && M.hydrate) M.hydrate(bodyEl);
    } catch (e) {}
    paintShotAssets();
    paintDmStickers();
    paintPostVideos(bodyEl);
    hydrateDmQuoteImgs(bodyEl);
    if (stkOpen) drawStk();
    const sc = dmScrollEl();
    if (dmOpen) dmRenderedAt = Date.now();
    if (sc) sc.scrollTop = dmOpen ? sc.scrollHeight : 0;
    if (dmHoldBottom) dmPinBottomSoon();
    if (sheetOpen) {
      const ta = $('#x-sheet-ta', bodyEl);
      if (ta) setTimeout(function () { ta.focus(); }, 30);
    }
  }

  /* 只是开关弹层 / 看图 / 展开列表时用：保留原页面滚动位置，别把人送回顶部 */
  function renderKeepScroll() {
    if (!bodyEl || !bodyEl.isConnected || H.current !== 'moments' || (H.panel && H.panel.hidden)) return;
    const sc = bodyEl && $('#x-scroll', bodyEl);
    const top = sc ? sc.scrollTop : 0;
    suppressDmHold = true;
    render();
    suppressDmHold = false;
    const next = bodyEl && $('#x-scroll', bodyEl);
    if (next) next.scrollTop = top;
  }

  /* 发帖 / 回复弹层单独挂载：开关弹层、切可见范围、选图只重建弹层，不再重画整条时间线 */
  function sheetShell() {
    return bodyEl ? bodyEl.querySelector('.x-shell') : null;
  }
  function syncSheetFab() {
    const shell = sheetShell();
    if (!shell) return;
    const fab = shell.querySelector('.x-fab');
    if (fab) fab.hidden = !!sheetOpen;
  }
  function refreshSheetDom(focusTa) {
    const shell = sheetShell();
    if (!shell) { if (sheetOpen) render(); return; }
    const old = shell.querySelector('.x-sheet');
    if (old) old.remove();
    if (!sheetOpen) { syncSheetFab(); return; }
    shell.insertAdjacentHTML('beforeend', sheetHtml());
    syncSheetFab();
    paintPostVideos(shell);
    const box = shell.querySelector('.x-sheet');
    if (box) bindSheetEl(box);
    try {
      const MM = window.Y && Y.store && Y.store.media;
      if (MM && MM.hydrate) MM.hydrate(box);
    } catch (e) {}
    const ta = box && box.querySelector('#x-sheet-ta');
    if (focusTa && ta) {
      try {
        ta.focus();
        const n = ta.value.length;
        ta.setSelectionRange(n, n);
      } catch (e) {}
    }
  }

  function pageHtml() {
    if (page === 'search') return searchHtml();
    if (page === 'notif') return notifHtml();
    if (page === 'dm') return dmId ? dmThreadHtml() : dmListHtml();
    if (page === 'me') return meHtml();
    if (page === 'user') return userHtml();
    if (page === 'editprofile') return editProfileHtml();
    if (page === 'edituser') return editUserHtml();
    if (page === 'settings') return settingsHtml();
    if (page === 'bookmarks') return bookmarksHtml();
    return homeHtml();
  }

  function go(p) {
    page = p;
    dmId = null;
    dmVoiceOn = false;
    if (dmRec) dmFinishRec(false);
    if (stkOpen) saveStkPos();
    stkOpen = false;
    gifOpen = false;
    sheetOpen = false;
    lightbox = null;
    confirmClear = false;
    meBack = '';
    resetLists();
    render();
  }

  let pendingPostJumpTimer = 0;
  function postNodeFor(id) {
    if (!bodyEl || !bodyEl.isConnected) return null;
    const pid = String(id || '');
    if (!pid) return null;
    const list = bodyEl.querySelectorAll('article.x-item[data-post], article.x-item[data-recall-item]');
    for (let i = 0; i < list.length; i++) {
      if ((list[i].dataset.post || list[i].dataset.recallItem || '') === pid) return list[i];
    }
    return null;
  }
  function ensureHomePostListed(pid) {
    const list = homeList();
    let idx = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].id || '') === String(pid)) { idx = i; break; }
    }
    if (idx >= 0) {
      const need = idx + 1;
      if (shownOf('home') < need) listShown.home = need;
    }
    return idx;
  }
  function jumpToPost(id) {
    const pid = String(id || '');
    if (!pid || !bodyEl || !bodyEl.isConnected || page !== 'home') return;
    if (pendingPostJumpTimer) { clearTimeout(pendingPostJumpTimer); pendingPostJumpTimer = 0; }
    let jumped = false;
    const alignPost = function () {
      const node = postNodeFor(pid);
      if (!node) return false;
      const sc = $('#x-scroll', bodyEl);
      if (!sc) return false;
      const delta = node.getBoundingClientRect().top - sc.getBoundingClientRect().top - 78;
      if (Math.abs(delta) > 3) {
        const before = sc.scrollTop;
        const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
        sc.scrollTop = Math.max(0, Math.min(max, before + delta));
        if (Math.abs(sc.scrollTop - before) > 0.5) return true;
      }
      return false;
    };
    const doScroll = function () {
      const node = postNodeFor(pid);
      if (!node) return false;
      if (!jumped) {
        jumped = true;
        node.classList.add('x-flash');
        setTimeout(function () { try { node.classList.remove('x-flash'); } catch (e) {} }, 1200);
      }
      /* 屏外帖子有 content-visibility:auto，滚动后上方高度会按真实内容重算一次；
         所以定位做两拍：先滚到目标附近，下一帧 / 稍后再把残余偏移补掉。 */
      const moved = alignPost();
      if (moved) {
        requestAnimationFrame(function () { alignPost(); });
        setTimeout(alignPost, 80);
        setTimeout(alignPost, 240);
      }
      return true;
    };
    if (doScroll()) return;
    /* 时间线只同步画首屏 10 条，后面的按帧补；帖子不在首批 / 老帖子分页没铺到时，
       先把它所在的列表长度补进 listShown 并启动分帧补页，再等节点出现后滚动定位。 */
    const idx = ensureHomePostListed(pid);
    if (idx < 0) return;
    try { scheduleFeedFill('home', shownOf('home'), renderGen); } catch (e) {}
    let tries = 0;
    const wait = function () {
      if (!bodyEl || !bodyEl.isConnected || H.current !== 'moments' || page !== 'home' || tries >= 100) {
        pendingPostJumpTimer = 0;
        return;
      }
      tries++;
      if (doScroll()) { pendingPostJumpTimer = 0; return; }
      pendingPostJumpTimer = setTimeout(wait, 60);
    };
    wait();
  }
  function gotoHomePost(id) {
    const pid = String(id || '');
    if (!pid) return;
    page = 'home';
    homeTab = 'foryou';
    dmId = null;
    dmVoiceOn = false;
    sheetOpen = false;
    lightbox = null;
    closeMenu();
    resetLists();
    ensureHomePostListed(pid);
    render();
    jumpToPost(pid);
  }

  function commitSearch(q) {
    listShown.search = LIST_PAGE;
    searchHistoryAdd(q);
  }

  function clearHistory() {
    if (!confirmClear) { confirmClear = true; render(); return; }
    searchHistoryClear();
    confirmClear = false;
    render();
    H.toast('已清除搜索记录');
  }

  function handleAct(btn) {
    const id = btn.dataset.id;
    const m = H.S.moments.filter(x => x.id === id)[0];
    if (!m) return;
    const kind = btn.dataset.xact;
    const base = Number(btn.dataset.base || 0);
    const nEl = btn.querySelector('.x-act-n');
    if (kind === 'like') {
      const on = !viewerLiked(m);
      on ? liked.add(id) : liked.delete(id);
      btn.classList.toggle('on', on);
      saveUI();
      /* 账号归属：偷拿我的手机用我的号点的赞也算我点过；取消时一并删掉我账号的那条记录 */
      if (m) {
        let dirty = false;
        m.likes = Array.isArray(m.likes) ? m.likes : [];
        if (on) {
          /* 自己的动态仍不落 like 数据（保持原口径）；对方的动态最多一条我账号的记录 */
          if (!isMyPost(m) && !m.likes.some(recordMatchesViewer)) {
            const myName = meName(), myId = POV ? contactId() : '';
            const rec = { by: myName, byId: myId, at: Date.now() };
            if (POV) { rec.viaPhone = 1; rec.viaSender = 'user'; }
            m.likes.push(rec);
            dirty = true;
          }
        } else {
          const before = m.likes.length;
          m.likes = m.likes.filter(function (l) { return !recordMatchesViewer(l); });
          if (m.likes.length !== before) dirty = true;
        }
        if (dirty) H.save();
      }
      /* 写完 m.likes 再按真实计数刷新，避免别人动态点一次赞后重画多算 1 */
      if (nEl && m) nEl.textContent = fmt(likeDisplay(m, on));
      if (page === 'me' && meTab === 'likes') { renderKeepScroll(); return; }
    } else if (kind === 'repost') {
      const on = !viewerReposted(m);
      on ? reposted.add(id) : reposted.delete(id);
      btn.classList.toggle('on', on);
      saveUI();
      if (m) {
        m.reposts = Array.isArray(m.reposts) ? m.reposts : [];
        if (on) {
          if (!m.reposts.some(recordMatchesViewer)) {
            const myName = meName(), myId = POV ? contactId() : '';
            const rec = { by: myName, byId: myId, at: Date.now() };
            if (POV) { rec.viaPhone = 1; rec.viaSender = 'user'; }
            m.reposts.push(rec);
            H.save();
          }
        } else {
          const before = m.reposts.length;
          m.reposts = m.reposts.filter(function (r) { return !recordMatchesViewer(r); });
          if (m.reposts.length !== before) H.save();
        }
      }
      if (nEl && m) nEl.textContent = fmt(repostDisplay(m, on));
      /* 主页列表里的转推项随取消/转推即时增减 */
      if ((page === 'me' && meTab === 'posts') || page === 'user') { renderKeepScroll(); return; }
    } else if (kind === 'fav') {
      const on = POV ? !postTaFavOn(m, contactId() || 'ta') : !m.fav;
      if (POV) {
        setPostTaFav(m, contactId() || 'ta', on);
      } else {
        if (on) m.fav = Date.now();
        else delete m.fav;
      }
      btn.classList.toggle('on', on);
      H.save();
      H.toast(on ? '已收藏' : '已取消收藏');
    } else if (kind === 'save') {
      const on = !saved.has(id);
      on ? saved.add(id) : saved.delete(id);
      btn.classList.toggle('on', on);
      saveUI();
      H.toast(on ? '已加入书签' : '已移除书签');
      if (page === 'bookmarks') { renderKeepScroll(); return; }
    } else if (kind === 'reply') {
      replyCtx = { postId: id };
      sheetOpen = true;
      sheetStkOpen = false;
      sheetStkTab = 'emoji';
      refreshSheetDom(true);
    } else if (kind === 'share') {
      copyText(m.text);
    }
  }

  /* 点某条评论右下的小箭头：回复这一条（记下对象 + 原评论摘录，动态里能看出回的是哪条） */
  function openCommentReply(postId, idx) {
    const m = H.S.moments.filter(x => x.id === postId)[0];
    const c = m && Array.isArray(m.comments) ? m.comments[idx] : null;
    if (!c) return;
    if (!c.id) { c.id = uid('c'); try { H.save(); } catch (e) {} }
    replyCtx = {
      postId: postId,
      toName: commentMine(c) ? '' : commentName(c),
      toId: c.id,
      toText: String(c.text || '').replace(/\s+/g, ' ').trim().slice(0, 40),
      quote: String(c.text || '').slice(0, 48)
    };
    sheetOpen = true;
    sheetStkOpen = false;
    sheetStkTab = 'emoji';
    refreshSheetDom(true);
  }

  function openNotif(id) {
    seenNotif.add(id);
    saveUI();
    const n = notifList().filter(x => x.id === id)[0];
    if (n && n.postId) {
      gotoHomePost(n.postId);
    } else render();
  }

  /* 只重画单条帖子：展开评论 / 展开撤回原文时不再重建整页时间线 */
  function repaintPost(id) {
    if (!bodyEl || id == null) return false;
    const m = (H.S.moments || []).filter(x => x && String(x.id || '') === String(id))[0];
    if (!m) return false;
    const list = bodyEl.querySelectorAll('article.x-item');
    let art = null;
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if ((el.dataset.post || el.dataset.recallItem || '') === String(id)) { art = el; break; }
    }
    if (!art || !art.parentNode) return false;
    const box = document.createElement('div');
    box.innerHTML = postHtml(m);
    const next = box.firstElementChild;
    if (!next) return false;
    art.parentNode.replaceChild(next, art);
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M && M.hydrate) M.hydrate(next);
    } catch (e) {}
    paintShotAssets();
    paintDmStickers();
    hydrateDmQuoteImgs(next);
    return true;
  }

  function onClick(e) {
    const moreCmt = e.target.closest('[data-xcmt-more]');
    if (moreCmt) {
      const mid = moreCmt.dataset.xcmtMore;
      if (cmtOpen.has(mid)) cmtOpen.delete(mid); else cmtOpen.add(mid);
      if (!repaintPost(mid)) renderKeepScroll();
      return;
    }
    const recallBtn = e.target.closest('[data-xrecall]');
    if (recallBtn) {
      const rid = recallBtn.dataset.xrecall;
      if (!rid) return;
      if (recallOpen.has(rid)) recallOpen.delete(rid); else recallOpen.add(rid);
      if (!repaintPost(rid)) renderKeepScroll();
      return;
    }
    if (e.target.closest('[data-xdrafts]')) { povDraftsOpen = !povDraftsOpen; renderKeepScroll(); return; }
    if (e.target.closest('[data-xdraft-close]')) { povDraftsOpen = false; renderKeepScroll(); return; }
    if (e.target.closest('[data-xexit]')) { H.closePanel(); return; }
    /* 时间线「显示更多」：只把下一页插到按钮前，不再整页重建（100 条存档时点一次
       原来要重画整个 x-shell，主线程卡近 1 秒） */
    const moreList = e.target.closest('[data-xmorelist]');
    if (moreList) {
      const key = moreList.dataset.xmorelist;
      const sc = $('#x-scroll', bodyEl);
      const list = sc ? feedListFor(key) : null;
      const tail = sc ? sc.querySelector('[data-xfeed-tail="' + key + '"]') : null;
      if (sc && list && tail) {
        const got = feedDrawnIn(sc);
        const base = Math.max(shownOf(key), got.n);
        const target = base + LIST_PAGE;
        listShown[key] = target;
        if (list.length <= target) moreList.remove();
        else moreList.textContent = '显示更多（还有 ' + (list.length - target) + ' 条）';
        scheduleFeedFill(key, target, renderGen);
        return;
      }
      listShown[key] = shownOf(key) + LIST_PAGE;
      renderKeepScroll();
      return;
    }
    /* 头像 / 昵称 → 某人主页（自己的进「我」） */
    const u = e.target.closest('[data-xuser]');
    if (u) { openUser(u.dataset.xuser, u.dataset.xuid, page); return; }
    if (e.target.closest('[data-xuserback]')) { page = userFrom || 'home'; render(); return; }
    if (e.target.closest('[data-xmeback]')) { const p = meBack || 'home'; meBack = ''; page = p; render(); return; }
    const uMsg = e.target.closest('[data-xusermsg]');
    if (uMsg) {
      const t = threadForUser(uMsg.dataset.xusermsg, uMsg.dataset.xuid || (page === 'user' ? userId : ''));
      if (t) { page = 'dm'; dmId = t.id; markDmActive(t.id); readThreads.add(t.id); saveUI(); setDmContactByThread(t.id); render(); }
      else H.toast('还没有和 TA 的私信');
      return;
    }
    const uFollow = e.target.closest('[data-xuserfollow]');
    if (uFollow) {
      const nm = uFollow.dataset.xuserfollow;
      if (following.has(nm)) following.delete(nm); else following.add(nm);
      saveUI();
      render();
      H.toast(following.has(nm) ? '已关注 ' + nm : '已取消关注');
      return;
    }
    if (e.target.closest('[data-xeditprofile]')) {
      page = 'editprofile';
      render();
      return;
    }
    if (e.target.closest('[data-xeditback]')) { page = 'settings'; render(); return; }
    if (e.target.closest('[data-xedituser]')) { page = 'edituser'; render(); return; }
    if (e.target.closest('[data-xedituserback]')) { page = 'user'; render(); return; }
    if (e.target.closest('[data-xeditpeerava]')) {
      const f = $('#x-edit-peer-ava-file', bodyEl);
      if (f) { f.value = ''; f.click(); }
      return;
    }
    if (e.target.closest('[data-xeditpeerbanner]')) {
      const f = $('#x-edit-peer-banner-file', bodyEl);
      if (f) { f.value = ''; f.click(); }
      return;
    }
    if (e.target.closest('[data-xeditpeerbannerdel]')) {
      setPeerProfile(editCid(), { banner: '' });
      render();
      H.toast('已移除背景图');
      return;
    }
    if (e.target.closest('[data-xeditusersave]')) { commitPeerProfile(); return; }
    if (e.target.closest('[data-xeditava]')) {
      const f = $('#x-edit-ava-file', bodyEl);
      if (f) { f.value = ''; f.click(); }
      return;
    }
    if (e.target.closest('[data-xeditbanner]')) {
      const f = $('#x-edit-banner-file', bodyEl);
      if (f) { f.value = ''; f.click(); }
      return;
    }
    if (e.target.closest('[data-xeditbannerdel]')) {
      saveViewerBanner('');
      renderKeepScroll();
      H.toast('已移除背景图');
      return;
    }
    if (e.target.closest('[data-xeditsave]')) { commitProfile(); return; }
    const nav = e.target.closest('[data-xnav]');
    if (nav) { go(nav.dataset.xnav); return; }
    const homeBtn = e.target.closest('[data-xhome]');
    if (homeBtn) { homeTab = homeBtn.dataset.xhome; resetLists(); render(); return; }
    const meBtn = e.target.closest('[data-xme]');
    if (meBtn) { meTab = meBtn.dataset.xme; resetLists(); render(); return; }
    if (e.target.closest('[data-xtheme]')) { setTheme(theme === 'dark' ? 'light' : 'dark'); return; }
    if (e.target.closest('[data-xsettings]')) {
      if (page !== 'settings') { settingsFrom = page; confirmClear = false; }
      page = 'settings';
      render();
      return;
    }
    if (e.target.closest('[data-xset-back]')) { page = settingsFrom; render(); return; }
    if (e.target.closest('[data-xprivate]') || e.target.closest('[data-xdefvis]')) {
      if (POV) return;
      const mc = window.Y && window.Y.momentsConfig;
      if (!mc) return;
      const confCid = contactId();
      const o = mc.load(confCid);
      if (e.target.closest('[data-xprivate]')) o.privateAccount = !o.privateAccount;
      else {
        if (o.privateAccount) { H.toast('私密账号下固定仅联系人可见'); return; }
        o.defaultVisibility = o.defaultVisibility === 'contacts' ? 'all' : 'contacts';
      }
      mc.save(o, confCid);
      renderKeepScroll();
      return;
    }
    if (e.target.closest('[data-xbookmarks]')) { page = 'bookmarks'; render(); return; }
    if (e.target.closest('[data-xbm-back]')) { page = 'settings'; render(); return; }
    const dm = e.target.closest('[data-xdm]');
    if (dm) { dmId = dm.dataset.xdm; markDmActive(dmId); dmQuote = null; readThreads.add(dmId); saveUI(); setDmContactByThread(dmId); render(); return; }
    if (e.target.closest('[data-xdm-call]')) {
      if (POV) return;
      const dt = threadOf(dmId);
      if (!dt) return;
      const btn = e.target.closest('[data-xdm-call]');
      const dcid = threadCid(dt) || contactId() || 'ta';
      if (window.YanioChatCall && typeof window.YanioChatCall.choose === 'function') {
        window.YanioChatCall.choose(btn, { app: 'dm', cid: dcid, name: dmPeerName(dt) });
      } else if (H.toast) H.toast('通话功能还没准备好');
      return;
    }
    if (e.target.closest('[data-xdm-quick]')) {
      toggleDmQuick(e.target.closest('[data-xdm-quick]'));
      return;
    }
    if (e.target.closest('[data-xdm-back]')) { if (dmRec) dmFinishRec(false); dmVoiceOn = false; if (stkOpen) saveStkPos(); dmId = null; dmQuote = null; stkOpen = false; gifOpen = false; render(); return; }
    if (e.target.closest('[data-xdm-switch]')) {
      const C = contactsApi();
      if (!C) return;
      const t0 = threadOf(dmId);
      const cur = (t0 && C.contactFromThreadId ? (C.contactFromThreadId(t0.id) || {}).id : '') || contactId() || C.contextId && C.contextId('dm') || C.activeId();
      const items = C.list().filter(function (x) {
        return x && x.id && (typeof C.accountOn !== 'function' || C.accountOn(x.id, 'moments'));
      }).map(function (x) {
        let n = 0;
        try { n = C.unreadDm ? Math.max(0, Math.floor(Number(C.unreadDm(x.id)) || 0)) : 0; } catch (err) {}
        return { value: x.id, label: C.name(x.id, 'moments') || x.name || '联系人', badge: n };
      });
      if (items.length <= 1) return;
      const anchor = e.target.closest('[data-xdm-switch]');
      const pick = H.dropPick ? H.dropPick({ anchor: anchor, items: items, current: cur || '', className: 'x-ddp ' + (theme === 'dark' ? 'x-dark' : 'x-light') }) : Promise.resolve(null);
      pick.then(function (id) {
        if (!id || id === cur) return;
        const ok = C.setContextId ? C.setContextId('dm', id) : C.switchTo(id);
        if (!ok) return;
        try { if (typeof H.ensureDmThread === 'function') H.ensureDmThread(id); } catch (err) {}
        IDENT = loadIdentity();
        if (dmRec) dmFinishRec(false); dmVoiceOn = false;
        page = 'dm'; dmId = 'dm-' + id; markDmActive(dmId); dmQuote = null; stkOpen = false; gifOpen = false;
        readThreads.add(dmId); saveUI(); render();
      });
      return;
    }
    if (e.target.closest('[data-xdm-search]')) { if (page === 'dm' && dmId) openDmThreadSearch(); return; }
    const dmDay = e.target.closest('.x-dm-day');
    if (dmDay && bodyEl && bodyEl.contains(dmDay)) { dmDayFoldToggle(dmDay); return; }
    if (e.target.closest('[data-xdm-more]')) { loadOlderDm(); return; }
    if (e.target.closest('[data-xpoke]')) {
      if (page === 'dm' && dmId && typeof H.contactPoke === 'function') {
        H.contactPoke(dmId, { onTyping: function (on) { setDmTyping(dmId, on); } });
      }
      return;
    }
    if (e.target.closest('[data-xstk-close]')) { closeStk(); return; }
    if (e.target.closest('[data-xstk-mode]')) {
      stkAutoClose = !stkAutoClose;
      saveStkAutoClose(stkAutoClose);
      paintStkModeBtn(bodyEl && bodyEl.querySelector('.x-stk-sheet'));
      return;
    }
    if (e.target.closest('[data-xstk-style]')) {
      stkBig = !stkBig;
      saveStkBig(stkBig);
      paintStkStyleBtn(bodyEl && bodyEl.querySelector('.x-stk-sheet'));
      return;
    }
    const stkBookBtn = e.target.closest('[data-xstk-book]');
    if (stkBookBtn) {
      const book = stkBookBtn.dataset.xstkBook === 'added' ? 'added' : 'preset';
      if (book !== stkBook) {
        saveStkPos();
        stkBook = book;
        stkActive = 0;
        stkCats = buildStkCats();
        stkActive = defaultStkCat();
        const entry = restoreStkCatPos(stkCats[stkActive]);
        drawStk();
        if (entry) restoreStkScroll(Number(entry.scroll) || 0);
        saveStkPos();
      }
      return;
    }
    if (e.target.closest('[data-xstk-gpickclose]')) { closeStkGpick(); return; }
    const stkGpickOpen = e.target.closest('[data-xstk-gpickopen]');
    if (stkGpickOpen) { openStkGpick(); return; }
    const stkGchip = e.target.closest('[data-xstk-gname]');
    if (stkGchip) {
      const name = stkGchip.dataset.xstkGname || 'all';
      if (name !== stkGroup) { stkGroup = name; drawStk(); saveStkPos(); }
      return;
    }
    const stkGpickSet = e.target.closest('[data-xstk-gpickset]');
    if (stkGpickSet) {
      stkGroup = stkGpickSet.dataset.xstkGpickset || 'all';
      closeStkGpick();
      drawStk();
      saveStkPos();
      return;
    }
    const stkPack = e.target.closest('[data-xstk-pack]');
    if (stkPack) {
      const i = Number(stkPack.dataset.xstkPack);
      if (i >= 0 && i !== stkActive) {
        saveStkPos();
        stkActive = i;
        closeStkGpick();
        const entry = restoreStkCatPos(stkCats[stkActive]);
        drawStk();
        if (entry) restoreStkScroll(Number(entry.scroll) || 0);
        saveStkPos();
      }
      return;
    }
    const stkItem = e.target.closest('[data-xstk-item]');
    if (stkItem) {
      const item = stkFlat[Number(stkItem.dataset.xstkItem)];
      if (item) sendStkItem(item);
      stkItem.classList.remove('pop');
      void stkItem.offsetWidth;
      stkItem.classList.add('pop');
      if (stkAutoClose) closeStk();
      return;
    }
    if (e.target.closest('[data-xdm-qclear]')) { dmQuote = null; renderKeepScroll(); return; }
    if (e.target.closest('[data-xdm-voice]')) {
      toggleDmVoice();
      return;
    }
    if (e.target.closest('[data-xdm-emoji]')) {
      if (stkOpen) closeStk();
      else openStk();
      return;
    }
    if (e.target.closest('[data-xdm-poke]')) {
      openDmPoke();
      return;
    }
    if (e.target.closest('[data-xdm-image]')) {
      const f = $('#x-dm-file', bodyEl);
      if (f) f.click();
      return;
    }
    if (e.target.closest('[data-xdm-video]')) {
      const f = $('#x-dm-video', bodyEl);
      if (f) f.click();
      return;
    }
    if (e.target.closest('[data-xdm-gif]')) {
      if (stkOpen) closeStk();
      gifOpen = !gifOpen;
      render();
      return;
    }
    if (e.target.closest('[data-xgif-add]')) {
      const f = $('#x-gif-file', bodyEl);
      if (f) { try { f.value = ''; } catch (err) {} f.click(); }
      return;
    }
    const gifDel = e.target.closest('[data-xgif-del]');
    if (gifDel) {
      const id = gifDel.dataset.xgifDel;
      if (saveCustomGifs(customGifs().filter(function (x) { return x.id !== id; }))) {
        refreshGifPanelDom();
        if (H.toast) H.toast('已删除 GIF');
      }
      return;
    }
    const gif = e.target.closest('[data-xgif]');
    if (gif) {
      const t = threadOf(dmId);
      const g = allDmGifs().filter(x => x.id === gif.dataset.xgif)[0];
      if (t && g) sendDmMedia(t, 'gif', g.src, '[GIF]');
      return;
    }
    const shotStep = e.target.closest('[data-xshot-step]');
    if (shotStep && typeof lightbox === 'string' && lightbox.indexOf('shot:') === 0) {
      const rest = lightbox.slice(5);
      const cut = rest.lastIndexOf('|');
      const pid = cut >= 0 ? rest.slice(0, cut) : rest;
      const cur = Number(cut >= 0 ? rest.slice(cut + 1) : 0) || 0;
      const post = (H.S.moments || []).filter(function (x) { return x && String(x.id || '') === pid; })[0];
      const ps = post ? (Array.isArray(post.shots) && post.shots.length ? post.shots : (post.shot ? [post.shot] : [])) : [];
      const next = cur + (Number(shotStep.dataset.xshotStep) || 0);
      if (ps[next]) { lightbox = 'shot:' + pid + '|' + next; renderKeepScroll(); }
      return;
    }
    const photoStep = e.target.closest('[data-xphotostep]');
    if (photoStep && typeof lightbox === 'string' && lightbox.indexOf('postphoto:') === 0) {
      const rest = lightbox.slice(10);
      const cut = rest.lastIndexOf('|');
      const pid = cut >= 0 ? rest.slice(0, cut) : rest;
      const cur = Number(cut >= 0 ? rest.slice(cut + 1) : 0) || 0;
      const post = (H.S.moments || []).filter(function (x) { return x && String(x.id || '') === pid; })[0];
      const list = post ? postPhotoList(post) : [];
      const next = cur + (Number(photoStep.dataset.xphotostep) || 0);
      if (list[next]) { lightbox = 'postphoto:' + pid + '|' + next; renderKeepScroll(); }
      return;
    }
    const dmImg = e.target.closest('[data-xdm-img]');
    if (dmImg) {
      const src = dmImg.dataset.xdmImg || (dmImg.querySelector('img') && (dmImg.querySelector('img').currentSrc || dmImg.querySelector('img').src)) || '';
      if (src) { lightbox = 'dmimg:' + src; renderKeepScroll(); }
      return;
    }
    const postPhoto = e.target.closest('[data-xpostphoto]');
    if (postPhoto) { lightbox = 'postphoto:' + postPhoto.dataset.xpostphoto; renderKeepScroll(); return; }
    const shotCard = e.target.closest('[data-shotview]');
    if (shotCard) { lightbox = 'shot:' + shotCard.dataset.shotview; renderKeepScroll(); return; }
    const photo = e.target.closest('[data-xphoto]');
    if (photo) { lightbox = photo.dataset.xphoto; renderKeepScroll(); return; }
    if (e.target.closest('[data-xlb-close]')) { lightbox = null; renderKeepScroll(); return; }
    if (e.target.classList && e.target.classList.contains('x-lightbox')) { lightbox = null; renderKeepScroll(); return; }
    const hist = e.target.closest('[data-xhist]');
    if (hist) { searchQ = hist.dataset.xhist; commitSearch(searchQ); render(); return; }
    const histDel = e.target.closest('[data-xhist-del]');
    if (histDel) { searchHistoryRemoveAt(Number(histDel.dataset.xhistDel)); render(); return; }
    const trend = e.target.closest('[data-xtrend]');
    if (trend) { searchQ = trend.dataset.xtrend; commitSearch(searchQ); render(); return; }
    if (e.target.closest('[data-xclear-search]')) {
      searchHistoryClear();
      render();
      H.toast('已清除搜索记录');
      return;
    }
    if (e.target.closest('[data-xq-clear]')) {
      searchQ = '';
      render();
      setTimeout(function () { const q = $('#x-q', bodyEl); if (q) q.focus(); }, 0);
      return;
    }
    if (e.target.closest('[data-xsettheme]')) {
      setTheme(e.target.closest('[data-xsettheme]').dataset.xsettheme);
      return;
    }
    if (e.target.closest('[data-xclear-hist]')) { clearHistory(); return; }
    const visBtn = e.target.closest('[data-xvis]');
    if (visBtn) {
      composeVis = visBtn.dataset.xvis === 'contacts' ? 'contacts' : 'all';
      refreshSheetDom(true);
      return;
    }
    if (e.target.closest('[data-xfab]')) { sheetOpen = true; replyCtx = null; composeVis = null; composePhoto = ''; sheetStkOpen = false; sheetStkTab = 'sticker'; refreshSheetDom(true); return; }
    if (e.target.closest('[data-xreply-cancel]')) {
      replyCtx = null;
      refreshSheetDom(true);
      return;
    }
    if (e.target.closest('[data-xsheet-imgdel]')) {
      composePhoto = '';
      refreshSheetDom(true);
      return;
    }
    if (e.target.closest('[data-xsheet-vdel]')) {
      composeVideo = ''; composeVposter = ''; composeVdur = 0;
      refreshSheetDom(true);
      return;
    }
    if (e.target.closest('[data-xsheet-close]')) { sheetOpen = false; replyCtx = null; composePhoto = ''; sheetStkOpen = false; refreshSheetDom(false); return; }
    if (e.target.classList && e.target.classList.contains('x-sheet')) { sheetOpen = false; replyCtx = null; composePhoto = ''; sheetStkOpen = false; refreshSheetDom(false); return; }
    if (e.target.closest('[data-xsheet-post]')) {
      const ta = $('#x-sheet-ta', bodyEl);
      publish(ta ? ta.value : '');
      return;
    }
    if (e.target.closest('[data-xemoji]')) {
      const ta = $('#x-sheet-ta', bodyEl);
      if (ta) draft = ta.value;
      sheetStkOpen = !sheetStkOpen;
      if (sheetStkOpen) sheetStkTab = replyCtx ? 'emoji' : 'sticker';
      refreshSheetDom(false);
      return;
    }
    if (e.target.closest('[data-xstk-sheet-close]')) {
      const ta = $('#x-sheet-ta', bodyEl);
      if (ta) draft = ta.value;
      sheetStkOpen = false;
      refreshSheetDom(false);
      return;
    }
    const xstkSheetTab = e.target.closest('[data-xstk-sheet-tab]');
    if (xstkSheetTab) {
      const ta = $('#x-sheet-ta', bodyEl);
      if (ta) draft = ta.value;
      sheetStkTab = xstkSheetTab.getAttribute('data-xstk-sheet-tab') || 'emoji';
      refreshSheetDom(false);
      return;
    }
    const xstkSheetPick = e.target.closest('[data-xstk-sheet-pick]');
    if (xstkSheetPick) {
      const it = sheetStkFlat[Number(xstkSheetPick.getAttribute('data-xstk-sheet-pick'))];
      if (!it) return;
      if (it.src) {
        if (replyCtx) return;
        let ref = String(it.src || '');
        try {
          const MM = window.Y && Y.store && Y.store.media;
          if (ref.indexOf('data:') === 0 && MM && typeof MM.hold === 'function') ref = MM.hold(ref, 'moment') || ref;
        } catch (err) {}
        composePhoto = ref;
        sheetStkOpen = false;
        refreshSheetDom(true);
        return;
      }
      const txt = String(it.text || '').slice(0, 120);
      if (!txt) return;
      const ta = $('#x-sheet-ta', bodyEl);
      if (!ta) return;
      ta.value = (String(ta.value || '') + txt).slice(0, 220);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      draft = ta.value;
      return;
    }
    const notif = e.target.closest('[data-xnotif]');
    if (notif) { openNotif(notif.dataset.xnotif); return; }
    const nf = e.target.closest('[data-xnotif-filter]');
    if (nf) {
      notifFilter = nf.dataset.xnotifFilter || 'all';
      saveUI();
      renderKeepScroll();
      return;
    }
    const copyBtn = e.target.closest('[data-xcopy]');
    if (copyBtn) {
      const m = H.S.moments.filter(x => x.id === copyBtn.dataset.xcopy)[0];
      closeMenu();
      if (m) copyText(m.text);
      return;
    }
    const delBtn = e.target.closest('[data-xdel]');
    if (delBtn) {
      const pid = delBtn.dataset.xdel;
      const i = H.S.moments.findIndex(x => x && String(x.id) === String(pid) && isMyPost(x));
      closeMenu();
      if (i >= 0) {
        H.S.moments.splice(i, 1);
        H.save();
        liked.delete(pid); reposted.delete(pid); saved.delete(pid);
        saveUI();
        H.toast('已删除');
        render();
      }
      return;
    }
    const cmtReply = e.target.closest('[data-xcmt]');
    if (cmtReply) { closeMenu(); openCommentReply(cmtReply.dataset.xcmt, Number(cmtReply.dataset.cidx)); return; }
    const more = e.target.closest('[data-xmore]');
    if (more) { toggleMenu(more); return; }
    const act = e.target.closest('[data-xact]');
    if (act) { closeMenu(); handleAct(act); }
  }

  function bindSheetEl(scope) {
    if (!scope || scope.__yanioSheetWired) return;
    scope.__yanioSheetWired = 1;
    const sfile = scope.querySelector('#x-sheet-file');
    if (sfile) {
      sfile.addEventListener('change', function () {
        const f = sfile.files && sfile.files[0];
        sfile.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        const draftNow = scope.querySelector('#x-sheet-ta');
        if (draftNow) draft = draftNow.value;
        composeVideo = ''; composeVposter = ''; composeVdur = 0;
        shrinkImage(f, function (dataUrl) {
          if (!dataUrl) return;
          const M = window.Y && window.Y.store && window.Y.store.media;
          const apply = function (ref) {
            composePhoto = ref || dataUrl;
            refreshSheetDom(true);
          };
          if (M && M.put && M.isRef) {
            const name = 'moment-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
            M.put(name, dataUrl, true).then(function (ref) { apply(M.isRef(ref) ? ref : dataUrl); }, function () { apply(dataUrl); });
          } else apply(dataUrl);
        });
      });
    }
    const vfile = scope.querySelector('#x-sheet-video');
    if (vfile) {
      vfile.addEventListener('change', function () {
        const f = vfile.files && vfile.files[0];
        vfile.value = '';
        if (!f) return;
        const V = window.Y && window.Y.video;
        if (!V || !V.mimeOk(f)) { H.toast('请选择视频文件'); return; }
        H.toast('正在处理视频…', 1200);
        const draftNow = scope.querySelector('#x-sheet-ta');
        if (draftNow) draft = draftNow.value;
        V.roomNote(f.size).then(function (note) {
          if (note) { H.toast(note); return null; }
          return V.peek(f).then(function (meta) {
            return V.save(f, meta && meta.poster, 'moment-video').then(function (saved) {
              composeVideo = saved.video;
              composeVposter = saved.poster;
              composeVdur = meta ? (Number(meta.dur) || 0) : 0;
              composePhoto = '';
              refreshSheetDom(true);
              H.toast('视频已加上');
            });
          });
        }).catch(function () { H.toast('这段视频没读出来，换一段试试'); });
      });
    }
    const ta = scope.querySelector('#x-sheet-ta');
    if (ta) {
      const btn = scope.querySelector('#x-sheet-post');
      const cnt = scope.querySelector('#x-sheet-count');
      function sync() {
        const n = ta.value.length;
        draft = ta.value;
        if (btn) btn.disabled = !(ta.value.trim() || composePhoto || composeVideo);
        if (cnt) {
          cnt.textContent = n > 180 ? n + '/220' : '';
          cnt.classList.toggle('near', n > 180);
        }
      }
      ta.addEventListener('input', sync);
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); publish(ta.value); }
      });
      sync();
    }
  }

  function wire() {
    const sf = $('#x-search-form', bodyEl);
    if (sf) {
      sf.addEventListener('submit', function (e) {
        e.preventDefault();
        const inp = $('#x-q', bodyEl);
        const v = inp ? inp.value.trim() : '';
        if (!v) return;
        searchQ = v;
        commitSearch(v);
        render();
      });
      const q = $('#x-q', bodyEl);
      const clr = $('[data-xq-clear]', bodyEl);
      if (q && clr) {
        q.addEventListener('input', function () { clr.hidden = !q.value; });
      }
    }
    const dmInpEl = $('#x-dm-input', bodyEl);
    if (dmInpEl) {
      dmInpEl.addEventListener('input', function () {
        const t0 = threadOf(dmId);
        if (!t0) return;
        t0.xDraft = dmInpEl.value;
        if (dmDraftTimer) clearTimeout(dmDraftTimer);
        dmDraftTimer = setTimeout(function () { dmDraftTimer = 0; try { H.saveFields(['sms']); } catch (e) {} }, 500);
      });
    }
    const df = $('#x-dm-form', bodyEl);
    if (df) {
      df.addEventListener('submit', function (e) {
        e.preventDefault();
        const inp = $('#x-dm-input', bodyEl);
        const v = inp ? inp.value.trim() : '';
        if (!v) return;
        const t = threadOf(dmId);
        if (!t) return;
        markDmActive(t.id);
        const nm = POV ? { from: 'them', text: v, at: Date.now(), viaPhone: 1 } : { from: 'me', text: v, at: Date.now() };
        if (dmQuote && dmQuote.threadId === dmId) {
          nm.quote = { from: dmQuote.from, text: dmQuote.text };
          if (dmQuote.kind === 'image' && dmQuote.img) {
            nm.quote.kind = 'image';
            nm.quote.img = dmQuote.img;
            if (dmQuote.sticker) nm.quote.sticker = 1;
          }
          if (dmQuote.viaPhone) nm.quote.viaPhone = 1;
          if (dmQuote.fwdVia) nm.quote.fwdVia = dmQuote.fwdVia;
        }
        t.msgs.push(nm);
        t.xDraft = '';
        dmQuote = null;
        const at = t.msgs[t.msgs.length - 1].at;
        H.save();
        if (!POV && H.social && H.social.onUserMessage) {
          try { H.social.onUserMessage('dm', t.msgs[t.msgs.length - 1], t.msgs, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId())); } catch (err) {}
        }
        if (inp) inp.value = '';
        refreshDmBody(t, false, true);
        if (inp) inp.focus();
        scheduleDmRead(t, at);
        if (!POV) {
          if (H.relay && H.relay.autoSms) H.relay.autoSms('私信', v, (contactsApi() && contactsApi().contactFromThreadId ? (contactsApi().contactFromThreadId(t.id) || {}).id : contactId()));
          if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
            H.contactReply(t, v, {
              onTyping: function (on) { setDmTyping(t.id, on); }
            });
          }
        }
      });
    }
    const dmRk = $('#x-dm-rk', bodyEl);
    if (dmRk && RK.bind) {
      RK.bind(dmRk, {
        state: dmListState,
        onChange: function () {
          const list = $('#x-dm-list', bodyEl);
          if (list) list.innerHTML = dmRowsHtml();
          const cnt = dmRk.querySelector('[data-rk-count]');
          if (cnt) cnt.textContent = RK.countText(dmListFiltered().length, dmThreads().length, RK.stateHasFilter(dmListState));
        }
      });
    }
    const stkq = $('#x-stk-gpick-q', bodyEl);
    if (stkq) stkq.addEventListener('input', function () { paintStkGpick(stkq.value); });
    const searchRk = $('#x-search-rk', bodyEl);
    if (searchRk && RK.bind && searchQ) {
      RK.bind(searchRk, {
        state: searchRKState,
        onChange: function () {
          searchRKState.query = searchQ;
          searchRk.innerHTML = searchResultsHtml();
          paintHighlightDom(searchRk, searchQ);
        }
      });
      paintHighlightDom(searchRk, searchQ);
    }
    dmWatchImages();
    bindGifFileInput();
    const dvfile = $('#x-dm-video', bodyEl);
    if (dvfile) {
      dvfile.addEventListener('change', function () {
        const f = dvfile.files && dvfile.files[0];
        dvfile.value = '';
        if (!f) return;
        const V = window.Y && window.Y.video;
        if (!V || !V.mimeOk(f)) { H.toast('请选择视频文件'); return; }
        const tid = dmId;
        H.toast('正在处理视频…', 1200);
        V.roomNote(f.size).then(function (note) {
          if (note) { H.toast(note); return null; }
          return V.peek(f).then(function (meta) {
            return V.save(f, meta && meta.poster, 'dm-video').then(function (saved) {
              const t = threadOf(tid);
              if (!t) return;
              sendDmVideo(t, saved.video, saved.poster, meta ? (Number(meta.dur) || 0) : 0);
            });
          });
        }).catch(function () { H.toast('这段视频没发出去，可能太大或格式不支持'); });
      });
    }
    const dfile = $('#x-dm-file', bodyEl);
    if (dfile) {
      dfile.addEventListener('change', function () {
        const f = dfile.files && dfile.files[0];
        dfile.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        const tid = dmId;
        shrinkImage(f, function (dataUrl) {
          if (!dataUrl) return;
          const t = threadOf(tid);
          if (!t) return;
          const M = window.Y && window.Y.store && window.Y.store.media;
          const name = 'dm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
          if (M && M.put) {
            M.put(name, dataUrl).then(function (ref) {
              sendDmMedia(t, 'image', ref || dataUrl, '[图片]');
            }, function () { sendDmMedia(t, 'image', dataUrl, '[图片]'); });
          } else sendDmMedia(t, 'image', dataUrl, '[图片]');
        });
      });
    }
    const sheetNode = bodyEl.querySelector('.x-sheet');
    if (sheetNode) bindSheetEl(sheetNode);
    /* 编辑资料：换头像 / 换背景图 */
    const af = $('#x-edit-ava-file', bodyEl);
    if (af) {
      af.addEventListener('change', function () {
        const f = af.files && af.files[0];
        af.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        shrinkAvatar(f, function (dataUrl) {
          if (!dataUrl || !applyMyAvatar(dataUrl)) return;
          IDENT = loadIdentity();
          try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (err) {}
          try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (err) {}
          renderKeepScroll();
          H.toast('头像已更新');
        });
      });
    }
    const bf = $('#x-edit-banner-file', bodyEl);
    if (bf) {
      bf.addEventListener('change', function () {
        const f = bf.files && bf.files[0];
        bf.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        shrinkImage(f, function (dataUrl) {
          if (!dataUrl) return;
          if (!saveViewerBanner(dataUrl)) {
            H.toast('图片没保存上，换一张小一点的试试');
            return;
          }
          renderKeepScroll();
          H.toast('背景图已更新');
        });
      });
    }
    /* 编辑联系人资料：换头像 / 换背景图 */
    const paf = $('#x-edit-peer-ava-file', bodyEl);
    if (paf) {
      paf.addEventListener('change', function () {
        const f = paf.files && paf.files[0];
        paf.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        shrinkAvatar(f, function (dataUrl) {
          const cid = editCid();
          if (!dataUrl || !applyPeerAvatar(dataUrl, cid)) return;
          if (cid === activeContactId()) IDENT = loadIdentity();
          try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (err) {}
          try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (err) {}
          renderKeepScroll();
          H.toast('头像已更新');
        });
      });
    }
    const pbf = $('#x-edit-peer-banner-file', bodyEl);
    if (pbf) {
      pbf.addEventListener('change', function () {
        const f = pbf.files && pbf.files[0];
        pbf.value = '';
        if (!f) return;
        if (f.size > 25e6) { H.toast('图片太大了，请选 25MB 以内的'); return; }
        shrinkImage(f, function (dataUrl) {
          if (!dataUrl) return;
          if (!setPeerProfile(editCid(), { banner: dataUrl })) {
            H.toast('图片没保存上，换一张小一点的试试');
            return;
          }
          renderKeepScroll();
          H.toast('背景图已更新');
        });
      });
    }
  }

  /* ---------------- 打开面板 ---------------- */
  function buildMoments(el) {
    bodyEl = el;
    IDENT = loadIdentity();
    /* 联系人没有开启动态 / 私信账号：在联系人手机里盖一层未开通引导，不读写动态数据 */
    if (POV) {
      const gateCid = contactId();
      if (gateCid && !momentsAccountOn(gateCid)) {
        const gateName = contactNameById(gateCid, 'moments') || IDENT.me || '联系人';
        el.innerHTML = '<div class="x-shell"><div class="x-empty" style="padding:84px 22px 30px">' +
          '<b>「' + esc(gateName) + '」没有开启动态</b>' +
          '<span>去桌面「联系人 → 详情」里可以随时开启动态与私信账号，开启后这里就能看了。</span>' +
        '</div></div>';
        return;
      }
    }
    page = 'home';
    homeTab = 'foryou';
    meTab = 'posts';
    userName = '';
    userId = '';
    userFrom = 'home';
    meBack = '';
    dmId = null;
    dmVoiceOn = false;
    searchQ = '';
    stkOpen = false;
    gifOpen = false;
    sheetOpen = false;
    lightbox = null;
    replyCtx = null;
    povDraftsOpen = false;
    composeVis = null;
    composePhoto = '';
    settingsFrom = 'home';
    confirmClear = false;
    resetLists();
    closeMenu();
    bindDmBubbles();
    bindStkOutside();
    try { normalizeMomentsData(); } catch (e) {}
    /* 先补齐联系人已经到时间的动态 / 互动，再画页面 */
    if (H.social) {
      try { H.social.flush(); } catch (e) {}
      try { H.social.ensureFeed(); } catch (e) {}
      try { H.social.flush(); } catch (e) {}
    }
    render();
    if (H._momentsPost) {
      const jumpPid = String(H._momentsPost);
      H._momentsPost = '';
      if (jumpPid) setTimeout(function () {
        if (H.current === 'moments' && bodyEl && bodyEl.isConnected) gotoHomePost(jumpPid);
      }, 0);
    }
    if (!POV && typeof H.maybeStealPhone === 'function') {
      setTimeout(function () {
        try { H.maybeStealPhone(null, 'moments'); } catch (e) {}
      }, 1200 + Math.random() * 1800);
    }
  }

  /* Esc：先关弹层/看图，再让 back.js 关面板 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || H.current !== 'moments') return;
    if (xRecordOverlay && !xRecordOverlay.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeXOverlay();
    } else if (sheetOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      sheetOpen = false;
      replyCtx = null;
      composePhoto = '';
      refreshSheetDom(false);
    } else if (lightbox) {
      e.preventDefault();
      e.stopImmediatePropagation();
      lightbox = null;
      renderKeepScroll();
    } else if (stkOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeStk();
    } else if (page === 'editprofile') {
      e.preventDefault();
      e.stopImmediatePropagation();
      page = 'settings';
      render();
    } else if (page === 'edituser') {
      e.preventDefault();
      e.stopImmediatePropagation();
      page = 'user';
      render();
    } else if (page === 'user') {
      e.preventDefault();
      e.stopImmediatePropagation();
      page = userFrom || 'home';
      render();
    }
  }, true);

  /* 加号快捷功能（礼物 / 音乐 / 雪迹 / 问心 / 触碰）发到动态私信 */
  window.addEventListener('yanio:dm-quick-send', function (e) {
    const d = e && e.detail;
    if (!d || !d.payload) return;
    const cid = String(d.cid || '');
    if (!cid) return;
    const t = threadOf('dm-' + cid);
    if (!t) return;
    const p = d.payload || {};
    if (p.kind === 'image') {
      const img = String(p.src || p.img || '');
      if (!img) return;
      sendDmMedia(t, 'image', img, p.text || '[图片]', { snow: p.snow ? 1 : 0 });
      if (d) d.handled = true;
      return;
    }
    const text = String(p.text || '').trim().slice(0, 300);
    if (p.kind === 'touch') {
      const tc = (p.touch && typeof p.touch === 'object') ? p.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim().slice(0, 120);
      const tm = {
        from: 'me', kind: 'touch',
        text: text || ('[触碰] ' + acts.join('、') + (note ? '：' + note : '')),
        touch: { actions: acts, note: note },
        at: Date.now()
      };
      markDmActive(t.id);
      t.msgs.push(tm);
      t.xDraft = '';
      H.saveFields(['sms']);
      if (H.social && typeof H.social.onUserMessage === 'function') {
        try { H.social.onUserMessage('dm', tm, t.msgs, cid); } catch (err) {}
      }
      if (page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
      scheduleDmRead(t, tm.at);
      if (H.relay && H.relay.autoSms) {
        try { H.relay.autoSms('私信', tm.text, cid); } catch (err) {}
      }
      if (d) d.handled = true;
      return;
    }
    if (p.kind === 'gift') {
      const gf = p.gift && typeof p.gift === 'object' ? p.gift : {};
      markDmActive(t.id);
      const wm = {
        from: 'me', kind: 'gift',
        text: text || ('[礼物] ' + String(gf.name || '')),
        gift: {
          gid: String(gf.gid || '').slice(0, 40),
          name: String(gf.name || '').slice(0, 20),
          emoji: String(gf.emoji || '🎁').slice(0, 8) || '🎁',
          fen: Math.max(0, Math.round(Number(gf.fen) || 0)),
          cat: String(gf.cat || '').slice(0, 12),
          wish: String(gf.wish || '').slice(0, 60),
          note: String(gf.note || '').slice(0, 120),
          recordId: String(gf.recordId || '').slice(0, 40)
        },
        at: Date.now()
      };
      if (typeof gf.img === 'string' && /^(?:data:image\/|mref:)/i.test(gf.img) && (gf.img.indexOf('mref:') === 0 || gf.img.length <= 400000)) wm.gift.img = gf.img;
      t.msgs.push(wm);
      t.xDraft = '';
      H.saveFields(['sms']);
      if (H.social && typeof H.social.onUserMessage === 'function') {
        try { H.social.onUserMessage('dm', wm, t.msgs, cid); } catch (err) {}
      }
      if (page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
      scheduleDmRead(t, wm.at);
      if (H.relay && H.relay.autoSms) {
        try { H.relay.autoSms('私信', wm.text, cid); } catch (err) {}
      }
      /* 礼物不立刻回话：由开礼到点统一投递感谢 */
      if (d) d.handled = true;
      return;
    }
    if (p.kind === 'music' && p.music && typeof p.music === 'object') {
      const mu = p.music;
      const isInv = !!(mu.invite || mu.inviteId);
      const title = String(mu.title || '').trim().slice(0, 120);
      const mm = {
        from: 'me', kind: 'music',
        text: text || ((isInv ? '邀请你一起听《' : '分享音乐：《') + (title || '一首歌') + '》'),
        music: {
          id: String(mu.id || '').slice(0, 60),
          title: title,
          artist: String(mu.artist || '').trim().slice(0, 80),
          dur: Math.max(0, Math.round(Number(mu.dur) || 0))
        },
        at: Date.now()
      };
      if (isInv) {
        mm.music.invite = 1;
        mm.music.inviteId = String(mu.inviteId || '').slice(0, 60);
        mm.music.inviteState = String(mu.inviteState || 'pending').slice(0, 20);
        mm.music.inviteBy = mu.inviteBy === 'ta' ? 'ta' : 'me';
      }
      markDmActive(t.id);
      t.msgs.push(mm);
      t.xDraft = '';
      H.saveFields(['sms']);
      if (H.social && typeof H.social.onUserMessage === 'function') {
        try { H.social.onUserMessage('dm', mm, t.msgs, cid); } catch (err) {}
      }
      if (page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
      scheduleDmRead(t, mm.at);
      if (H.relay && H.relay.autoSms) {
        try { H.relay.autoSms('私信', mm.text, cid); } catch (err) {}
      }
      if (!isInv && isPrimaryThread(t) && typeof H.contactReply === 'function') {
        H.contactReply(t, mm.text, { onTyping: function (on) { setDmTyping(t.id, on); } });
      }
      if (d) d.handled = true;
      return;
    }
    if (p.kind === 'wenxin') {
      const wq = (p.wenxin && typeof p.wenxin === 'object') ? p.wenxin : {};
      if (!text && !wq.qtext) return;
      markDmActive(t.id);
      const wm = {
        from: 'me', kind: 'wenxin', wxcid: cid,
        text: text || ('[问心] ' + String(wq.qtext || '')),
        wenxin: (function () {
          var wx = {
            id: String(wq.id || '').slice(0, 60),
            qtype: String(wq.qtype || '').slice(0, 20),
            qtext: String(wq.qtext || '').trim().slice(0, 200),
            options: (Array.isArray(wq.options) ? wq.options : []).slice(0, 12).map(function (x) { return String(x == null ? '' : x).trim().slice(0, 60); }).filter(Boolean)
          };
          if (wq.config && typeof wq.config === 'object') wx.config = wq.config;
          if (wq.sentAt) wx.sentAt = Number(wq.sentAt) || Date.now();
          return wx;
        })(),
        at: Date.now()
      };
      t.msgs.push(wm);
      t.xDraft = '';
      H.saveFields(['sms']);
      if (H.social && typeof H.social.onUserMessage === 'function') {
        try { H.social.onUserMessage('dm', wm, t.msgs, cid); } catch (err) {}
      }
      if (page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
      scheduleDmRead(t, wm.at);
      if (H.relay && H.relay.autoSms) {
        try { H.relay.autoSms('私信', wm.text, cid); } catch (err) {}
      }
      if (isPrimaryThread(t)) {
        if (typeof H.dmWenxinAnswer === 'function') H.dmWenxinAnswer(t, wm.wenxin, cid);
        else if (typeof H.contactReply === 'function') H.contactReply(t, wm.text, { onTyping: function (on) { setDmTyping(t.id, on); } });
      }
      if (d) d.handled = true;
      return;
    }
    if (!text) return;
    markDmActive(t.id);
    const m = { from: 'me', kind: 'text', text: text, at: Date.now() };
    t.msgs.push(m);
    t.xDraft = '';
    H.saveFields(['sms']);
    if (H.social && typeof H.social.onUserMessage === 'function') {
      try { H.social.onUserMessage('dm', m, t.msgs, cid); } catch (err) {}
    }
    if (page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
    scheduleDmRead(t, m.at);
    if (H.relay && H.relay.autoSms) {
      try { H.relay.autoSms('私信', text, cid); } catch (err) {}
    }
    if (isPrimaryThread(t) && typeof H.contactReply === 'function') {
      H.contactReply(t, text, { onTyping: function (on) { setDmTyping(t.id, on); } });
    }
    if (d) d.handled = true;
  });

  /* 联系人账号 / 新消息：动态开着就实时更新；没在看这条会话就重新标成未读 */
  window.addEventListener('yanio:contact-message', function (e) {
    const id = e.detail && e.detail.id;
    if (!id) return;
    const t = threadOf(id);
    /* 短信的消息不再惊动私信页（两条会话已独立） */
    if (!t) return;
    const looking = momentsOnScreen() && page === 'dm' && dmId === id;
    /* 私信「已读」是打开会话这件事；新消息进来时只要没盯着它，就重新挂回未读 */
    if (!looking && readThreads.has(id)) {
      readThreads.delete(id);
      saveUI();
    }
    if (H.current !== 'moments' || !bodyEl) return;
    const lm = t.msgs && t.msgs.length ? t.msgs[t.msgs.length - 1] : null;
    if (looking && lm) markDmRead(id, lm.at || Date.now());
    if (page === 'dm' && dmId === id) {
      refreshDmBody(t);
    } else if (page === 'dm' && !dmId) {
      render();
    } else {
      updateDmBadge();
    }
  });
  function reloadPovUiForContact() {
    if (!POV) return;
    const cid = contactId() || 'ta';
    if (cid === uiContactId) return;
    uiContactId = cid;
    loadUI();
    resetLists();
    page = 'home';
    dmId = null;
    if (H.current === 'moments' && bodyEl) render();
  }
  window.addEventListener('yanio:contact-switched', function () {
    if (POV) setTimeout(reloadPovUiForContact, 0);
  });
  window.addEventListener('yanio:context-switched', function (e) {
    if (!e || !e.detail) return;
    if (e.detail.ctx !== 'dm' && e.detail.ctx !== 'moments') return;
    IDENT = loadIdentity();
  });
  window.addEventListener('yanio:contacts-changed', function () {
    if (POV) reloadPovUiForContact();
    if (H.current !== 'moments' || !bodyEl) return;
    if (page === 'dm') render();
    else updateDmBadge();
  });

  /* 动态面板真的在屏幕上吗：聊天 / 手机 iframe 盖在上面或面板已收起时别重画隐藏页 */
  function momentsOnScreen() {
    if (H.current !== 'moments' || !bodyEl) return false;
    if (H.panel && H.panel.hidden) return false;
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if ((vc && !vc.hidden) || (vp && !vp.hidden)) return false;
    return true;
  }

  /* 联系人发动态 / 点赞 / 评论：动态开着就就地刷新，保留滚动位置；
     短时间连续事件（发帖 + 自评 + 点赞…）合并成一次重画 */
  let socialRenderTimer = 0;
  window.addEventListener('yanio:social', function () {
    if (!momentsOnScreen()) return;
    if (sheetOpen || lightbox) { updateDmBadge(); return; }
    if (page === 'dm') { updateDmBadge(); return; }
    if (socialRenderTimer) return;
    socialRenderTimer = setTimeout(function () {
      socialRenderTimer = 0;
      if (!momentsOnScreen()) return;
      if (sheetOpen || lightbox) { updateDmBadge(); return; }
      if (page === 'dm') { updateDmBadge(); return; }
      closeMenu();
      const sc = $('#x-scroll', bodyEl);
      const top = sc ? sc.scrollTop : 0;
      render();
      const next = $('#x-scroll', bodyEl);
      if (next) next.scrollTop = top;
    }, 120);
  });

  /* 设置里换头像 / 昵称：动态开着就原地重画，保留滚动位置。
     聊天消息写入 / 已读水位等也会触发 storage，但身份没变时不要整页重画（手机端会明显卡顿）。 */
  function identitySig() {
    if (!IDENT) return '';
    return [IDENT.me, IDENT.peer, (IDENT.peerAlias || []).join(','), IDENT.meAva, IDENT.peerAva].join('\u0001');
  }
  function identityChanged(force) {
    const prev = identitySig();
    IDENT = loadIdentity();
    if (!force && identitySig() === prev) return;
    if (!momentsOnScreen() || sheetOpen || lightbox) return;
    closeMenu();
    const sc = $('#x-scroll', bodyEl);
    const top = sc ? sc.scrollTop : 0;
    render();
    const next = $('#x-scroll', bodyEl);
    if (next) next.scrollTop = top;
  }
  window.addEventListener('yanio:identity', function () { identityChanged(false); });
  window.addEventListener('storage', function (e) {
    if (e && (e.key === 'yanio.chat.style.v1' || e.key === 'yanio.chat.v1' || e.key === UI_KEY)) identityChanged(false);
  });
  /* 回复设置改了心跳显示权限：开着的私信会话立即重画（增删心标） */
  let dmHeartRepaint = 0;
  function onDmHeartPerm() {
    if (POV || page !== 'dm' || !dmId) return;
    const now = Date.now();
    if (now - dmHeartRepaint < 80) return;
    dmHeartRepaint = now;
    const t = threadOf(dmId);
    if (t) { try { refreshDmBody(t, false, false); } catch (e) {} }
  }
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chatperm.v1') onDmHeartPerm();
  });
  document.addEventListener('yanio:chatperm', onDmHeartPerm);
  let mediaRefreshTimer = 0;
  window.addEventListener('yanio-media-loaded', function () {
    if (!momentsOnScreen() || sheetOpen) return;
    if (mediaRefreshTimer) return;
    mediaRefreshTimer = setTimeout(function () {
      mediaRefreshTimer = 0;
      if (!momentsOnScreen() || sheetOpen) return;
      /* 先把已加载的媒体补进现有 DOM，只有确实需要换头像 / 封面时才整页重画；
         正开着看图时也补一下，大图里的 data-mref 才能显示出来 */
      let needsRender = false;
      try {
        const imgs = bodyEl ? bodyEl.querySelectorAll('img') : [];
        for (let i = 0; i < imgs.length; i++) {
          if (!imgs[i].getAttribute('src') && !imgs[i].hasAttribute('data-mref') && !imgs[i].hasAttribute('data-shot-img')) { needsRender = true; break; }
        }
      } catch (e) {}
      try {
        const M = window.Y && window.Y.store && window.Y.store.media;
        if (M && M.hydrate && bodyEl) M.hydrate(bodyEl);
      } catch (e) {}
      paintShotAssets();
      paintDmStickers();
      if (needsRender && !lightbox) identityChanged(true);
    }, 120);
  });

  /* vchat / qchat 等桌面应用复用同一套原生截图卡渲染：传入 shot 数据与 root 后补媒体 */
  H.shotCardHtml = function (shot, fallbackLook, viewId, postCid) {
    try { return shotHtml(shot, fallbackLook, viewId, postCid); } catch (e) { return ''; }
  };
  H.hydrateShotCards = function (root) {
    try { paintShotAssets(root || document); } catch (e) {}
  };

  /* vchat 朋友圈 / qchat 动态里的截图卡点开放大：独立 lightbox（不依赖动态页挂载）。
     样式复用 .x-shotview，点 × / 背景或 Esc 关闭，多张可左右切换，媒体 mref 异步补。 */
  let shotViewer = null;
  function shotViewerClose() {
    if (!shotViewer) return;
    try { shotViewer.host.remove(); } catch (e) {}
    shotViewer = null;
  }
  function shotViewerPaint() {
    if (!shotViewer) return;
    const list = shotViewer.list, idx = shotViewer.idx;
    const shot = list[idx];
    if (!shot) { shotViewerClose(); return; }
    const fl = (list[0] && list[0].look && typeof list[0].look === 'object') ? list[0].look : null;
    const nav = list.length > 1
      ? '<div class="x-shotview-nav">' +
          '<button type="button" data-sv-step="-1"' + (idx <= 0 ? ' disabled' : '') + ' aria-label="上一张">‹</button>' +
          '<span>' + (idx + 1) + ' / ' + list.length + '</span>' +
          '<button type="button" data-sv-step="1"' + (idx >= list.length - 1 ? ' disabled' : '') + ' aria-label="下一张">›</button>' +
        '</div>'
      : '';
    shotViewer.el.innerHTML =
      '<div class="x-lightbox-top"><button class="x-lightbox-x" type="button" data-sv-close aria-label="关闭">' + IC.close + '</button></div>' +
      '<div class="x-shotview-box">' + shotHtml(shot, fl, null, shotViewer.cid) + '</div>' + nav;
    try { paintShotAssets(shotViewer.el); } catch (e) {}
  }
  H.openShotViewer = function (list, idx, cid) {
    const shots = (Array.isArray(list) ? list : []).filter(function (x) { return x && Array.isArray(x.msgs) && x.msgs.length; });
    if (!shots.length) return false;
    shotViewerClose();
    const host = document.createElement('div');
    host.className = 'x-shotview-host';
    host.innerHTML = '<div class="x-lightbox x-shotview"></div>';
    document.body.appendChild(host);
    shotViewer = {
      list: shots,
      idx: Math.max(0, Math.min(shots.length - 1, Number(idx) || 0)),
      cid: String(cid || ''),
      host: host,
      el: host.firstChild
    };
    shotViewerPaint();
    return true;
  };
  document.addEventListener('click', function (e) {
    if (!shotViewer) return;
    if (!shotViewer.el || !shotViewer.el.isConnected) { shotViewerClose(); return; }
    const t = e.target;
    if (!t || !shotViewer.el.contains(t)) return;
    const step = t.closest ? t.closest('[data-sv-step]') : null;
    if (step) {
      shotViewer.idx = Math.max(0, Math.min(shotViewer.list.length - 1, shotViewer.idx + (Number(step.getAttribute('data-sv-step')) || 0)));
      shotViewerPaint();
      return;
    }
    if ((t.closest && t.closest('[data-sv-close]')) || t.classList.contains('x-lightbox')) shotViewerClose();
  });
  document.addEventListener('keydown', function (e) {
    if (!shotViewer) return;
    if (e.key === 'Escape') { shotViewerClose(); return; }
    if (e.key === 'ArrowLeft' && shotViewer.idx > 0) { shotViewer.idx--; shotViewerPaint(); }
    else if (e.key === 'ArrowRight' && shotViewer.idx < shotViewer.list.length - 1) { shotViewer.idx++; shotViewerPaint(); }
  });
  window.addEventListener('yanio:panel-close', function () { if (shotViewer) shotViewerClose(); });

  /* 通知层用：你是不是正好盯着这条私信（是就不弹横幅） */
  H.momentsDmOpen = function (id) {
    return H.current === 'moments' && page === 'dm' && !!dmId && String(dmId) === String(id);
  };
  /* 偷拿手机往这条私信里补了一条自己的消息：正在看就刷新，不重画整页 */
  H.refreshDmThread = function (t) {
    if (!t || !t.id) return;
    if (H.current === 'moments' && page === 'dm' && dmId === t.id) refreshDmBody(t, false, true);
  };

  /* 老版本偷拿手机互动被误记到联系人名下：启动时归位到我的账号（只改旧记录字段） */
  try { normalizeMomentsData(); } catch (e) {}

  /* 桌面角标用：动态的总未读 = 新动态 + 通知 + 私信 */
  H.momentsUnreadCount = function () {
    return unreadPosts() + unreadNotifs() + unreadDms();
  };
  H.momentsUnreadPosts = unreadPosts;
  H.momentsMarkPostsRead = function () {
    postsReadAt = Date.now();
    saveUI();
  };
  H.momentsView = function () { return { page: page, dmId: dmId }; };
  /* 桌面第二页「动态主页」小组件用：当前用户的动态主页资料与数字 */
  H.momentsProfileSummary = function () {
    const mine = viewerProfileItems();
    return {
      name: meName(),
      handle: meHandle(),
      avatar: meAvatar(),
      bio: meBio() || (H.S.profile && H.S.profile.status) || '还没有简介。',
      posts: mine.length,
      following: followingCount(),
      followers: 36 + (hashStr(meName() + '|f') % 260),
      dmUnread: unreadDms()
    };
  };
  /* 桌面第二页主页卡点开：直接落到动态的「我」主页 */
  H.openMomentsMe = function () {
    if (H.current !== 'moments') H.openApp('moments');
    page = 'me';
    meTab = 'posts';
    dmId = null;
    sheetOpen = false;
    lightbox = null;
    meBack = '';
    closeMenu();
    resetLists();
    render();
  };
  /* 桌面第二页主页卡的信封按钮：打开动态私信列表 */
  H.openMomentsDms = function () {
    if (H.current !== 'moments') H.openApp('moments');
    page = 'dm';
    dmId = null;
    dmQuery = '';
    sheetOpen = false;
    lightbox = null;
    closeMenu();
    resetLists();
    render();
  };
  /* 横幅 / 系统通知点进来：直接落到这条私信（没开过动态面板也能开） */
  H.openMomentsDm = function (id) {
    if (!id) return;
    if (H.current !== 'moments') H.openApp('moments');
    let key = String(id);
    let t = threadOf(key);
    if (!t && key.indexOf('dm-') !== 0) {
      key = 'dm-' + key;
      t = threadOf(key);
    }
    page = 'dm';
    dmVoiceOn = false;
    if (t) {
      dmId = t.id;
      markDmActive(t.id);
      readThreads.add(t.id);
      setDmContactByThread(t.id);
    } else {
      /* 会话不在（被删 / id 异常）也至少打开私信列表，别让通知点进去什么都没发生 */
      dmId = null;
    }
    closeMenu();
    saveUI();
    render();
  };

  /* 通知点进来：直达对应动态并滚动定位（分页没铺到的帖子会自动补页后再定位） */
  H.openMomentsPost = function (id) {
    const pid = String(id || '');
    if (!pid) return;
    if (H.current !== 'moments' || !bodyEl || !bodyEl.isConnected) {
      H._momentsPost = pid;
      if (H.current !== 'moments' && typeof H.openApp === 'function') H.openApp('moments');
      return;
    }
    gotoHomePost(pid);
  };
  /* 动态互动通知点进来：直接落到「通知」页，而不是停在默认时间线看不到刚提示的内容 */
  H.openMomentsNotifs = function () {
    if (H.current !== 'moments') H.openApp('moments');
    page = 'notif';
    dmId = null;
    sheetOpen = false;
    lightbox = null;
    closeMenu();
    resetLists();
    render();
  };

  /* 七聊天框通话结束：往对应私信会话补一条居中系统行（当前开着就顺手重画） */
  function appendDmCallLine(cid, text, at) {
    if (!cid || !H.S) return;
    const ts = Number(at) || Date.now();
    let t = typeof H.ensureDmThread === 'function' ? H.ensureDmThread(cid) : null;
    if (!t) {
      if (!Array.isArray(H.S.sms)) H.S.sms = [];
      const id = 'dm-' + String(cid);
      t = H.S.sms.find(function (x) { return x && x.id === id; });
      if (!t) {
        const C = contactsApi();
        const nm = (C && typeof C.name === 'function' && C.name(cid, 'moments')) || '联系人';
        t = { id: id, ch: 'dm', name: nm, msgs: [] };
        H.S.sms.unshift(t);
      }
    }
    if (!Array.isArray(t.msgs)) t.msgs = [];
    t.msgs.push({
      id: 'call-' + ts.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      from: 'sys', kind: 'call', text: String(text || ''), at: ts
    });
    H.saveFields(['sms']);
    if (typeof H.refreshDmThread === 'function') { try { H.refreshDmThread(t); } catch (e) {} }
  }
  if (!POV && window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function') {
    window.YanioChatCall.registerLogger('dm', function (info) {
      if (info && info.cid) appendDmCallLine(info.cid, info.text, info.at);
    });
  }

  H.register('moments', { title: 'xchat', theme: 'x', build: buildMoments });
  window.addEventListener('yanio:panel-close', function () { if (dmRec) dmFinishRec(false); dmVoiceOn = false; try { closeXOverlay(); } catch (e) {} });
})();
