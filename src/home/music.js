/* yanio · 桌面第三页：音乐（网易云）
   - 搜索网易云歌曲、粘贴歌曲 ID / 链接 / 歌单链接导入、热歌榜等榜单
   - 第三方公开接口（非官方）仅用于搜索 / 歌单 / 歌词等元数据与会员歌字节探测；播放：未登录 / 未填自建接口走网易云官方免费外链，填了 NeteaseCloudMusicApi 与 MUSIC_U 后先按账号权益取播放地址（无权益 / 接口失败自动回退外链，不绕过会员付费）；导入链接可勾选移除会员音乐，曲库可一键检测移除
   - 曲库 / 歌单 / 收藏 / 播放队列 / 同步歌词 / 一起听（按联系人存概率与冷却）/ 本机音频导入
   - 元数据与记录存 yanio.music.v1，本机音频存 IndexedDB yanio-music */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const M = window.MusicCore;
  if (!M) throw new Error('MusicCore 未加载');

  const KEY = 'yanio.music.v1';
  const DB_NAME = 'yanio-music';
  const DB_VER = 1;
  const STORE_AUDIO = 'audio';
  const STORE_COVERS = 'covers';
  const COVER_REF = 'idb:';
  const coverMem = Object.create(null);
  let coversLoaded = false;
  const MAX_AUDIO = 48 * 1024 * 1024;
  const MAX_HISTORY = 120;
  const MAX_INVITES = 24;
  const MAX_ACTIONS = 60;
  const MAX_EXCERPTS = 24;
  const MAX_DM_MSGS = 200;
  const MAX_DM_PENDING = 4;
  const PROFILE_THEMES = ['mono', 'ocean', 'forest', 'violet', 'peach', 'sunset'];
  /* 音乐美化：默认黑白灰；主色 / 页面背景 / 私信底色 / 气泡色都走取色器（空串＝默认） */
  const LOOK_HEX_RE = /^#[0-9a-f]{6}$/i;
  const SEARCH_MS = 7500;
  const LRC_MS = 9000;
  const esc = H.esc;
  const pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };

  function uid(p) { return (p || 'mu') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function toast(msg, ms) {
    try { if (typeof H.toast === 'function') H.toast(msg, ms || 1800); } catch (e) {}
  }
  function confirmBox(title, text, okLabel) {
    if (typeof H.confirm === 'function') return H.confirm(title, text, okLabel);
    return Promise.resolve(true);
  }
  function askBox(title, opts) {
    if (typeof H.ask === 'function') return H.ask(title, opts || {});
    return Promise.resolve('');
  }
  function pad(n) { return pad2(Math.round(Number(n) || 0)); }
  function hm(ts) { const d = new Date(Number(ts) || Date.now()); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayTime(ts) {
    const d = new Date(Number(ts) || 0);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function durText(sec) { const n = Number(sec) || 0; return n > 0 ? M.formatTime(n) : '--:--'; }

  /* ---------------- UI 状态 ---------------- */
  const UI = {
    root: null,
    app: null,
    tab: 'find',
    prevTab: 'find',
    libSeg: 'tracks',
    openGroup: '',
    ncmOpen: false,
    aboutOpen: false,
    modal: null,
    search: '',
    searchInput: '',
    searchRows: [],
    searchBusy: false,
    searchDone: false,
    searchSay: '',
    searchToken: 0,
    libFilter: 'all',
    libKw: '',
    libShow: 80,
    plId: '',
    selCid: '',
    dmCid: '',
    dmSeenCid: '',
    dmSeenIds: null,
    dmFocus: false,
    dmScroll: false,
    dmPickKw: '',
    dmEmojiTab: 'sticker',
    dmStkFlat: [],
    dmQuote: null,
    dmSelectCtl: null,
    lpDetach: null,
    profileDraft: null,
    addText: '',
    addDropVip: true,
    vipScanning: false,
    lyricCache: {},
    lyricPromises: {},
    lyricState: {},
    lyricSeq: {},
    trackUrls: {},
    token: 0,
    playing: false,
    loading: false,
    seeking: false,
    importing: false,
    importState: null,
    plImporting: false,
    ncmImporting: false,
    ncmBusy: '',
    ncmSay: '',
    ncmSyncedAt: 0,
    modalCoverId: '',
    lastLrcIdx: -2,
    lastLrcText: '',
    progressRaf: 0,
    progressLast: 0,
    bgSaveAt: 0,
    lastMsPosAt: 0,
    inviteTimer: 0,
    saveTimer: 0,
    pauseTimer: 0,
    pendingSeek: 0,
    playSeq: 0,
    excerptPending: null,
    srcList: [],
    srcIdx: 0,
    srcTid: '',
    fallbackBusy: false,
    apiRetried: false,
    playOpts: null
  };

  let DB = null;

  /* 联系人手机视角（src/phone/home-host.js 声明 H.pov='ta'）：
     读写同一份 yanio.music.v1，只在读写边界把「手机机主（联系人）」摆成 me、
     「对面（用户）」摆成 ta；私信草稿 / 联系人手机收藏存进 TA 手机数据，不覆盖桌面用户那份。 */
  const POV = !!(H && H.pov === 'ta');
  function povSwap(from) {
    if (from === 'me') return 'ta';
    if (from === 'ta') return 'me';
    return from;
  }
  function povCid() {
    try {
      const C = contactsApi();
      if (C && typeof C.activeId === 'function') {
        const id = String(C.activeId() || '');
        if (id) return id;
      }
    } catch (e) {}
    return 'ta';
  }
  function povUserName() {
    try {
      const ID = window.Y && Y.store && Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      let n = v && v.me ? String(v.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    try {
      const p = Y.chat && typeof Y.chat.profile === 'function' ? Y.chat.profile() : null;
      let n = p && p.me ? String(p.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    return '用户';
  }
  function povUserAvatar() {
    try {
      const ID = window.Y && Y.store && Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      if (v) return String(v.meAvatar || v.meAvatarRef || '');
    } catch (e) {}
    return '';
  }
  function povOwnerName(cid) {
    try {
      const C = contactsApi();
      const n = C && typeof C.name === 'function' ? C.name(cid || povCid(), 'chat') : '';
      if (n) return String(n);
    } catch (e) {}
    return '联系人';
  }
  function povOwnerAvatar(cid) {
    const id = cid || povCid();
    try {
      const C = contactsApi();
      if (C && typeof C.avatarSrc === 'function') { const u = C.avatarSrc(id); if (u) return String(u); }
    } catch (e) {}
    try {
      const ID = identityRawApi();
      const v = ID && typeof ID.get === 'function' ? ID.get('chat', id) : null;
      if (v && v.peerAvatar) return String(v.peerAvatar);
    } catch (e) {}
    return '';
  }
  function povPhoneDoc() {
    try { return window.Y && Y.phoneData && typeof Y.phoneData.get === 'function' ? Y.phoneData.get() : null; } catch (e) { return null; }
  }
  function povFavKey(cid, id) { return 'music:' + String(cid) + ':' + String(id); }
  function povFavs() {
    const d = povPhoneDoc();
    if (!d) return null;
    if (!d.boxFavs || typeof d.boxFavs !== 'object' || Array.isArray(d.boxFavs)) d.boxFavs = {};
    return d.boxFavs;
  }
  function povReadDraft(cid) {
    const d = povPhoneDoc();
    if (!d || !d.boxDrafts || typeof d.boxDrafts !== 'object') return '';
    return String(d.boxDrafts['music:' + cid] || '');
  }
  function povWriteDraft(cid, val) {
    const d = povPhoneDoc();
    if (!d) return;
    if (!d.boxDrafts || typeof d.boxDrafts !== 'object' || Array.isArray(d.boxDrafts)) d.boxDrafts = {};
    const key = 'music:' + cid;
    const next = String(val || '').slice(0, 500);
    const cur = String(d.boxDrafts[key] || '');
    if (cur === next) return;
    if (next) d.boxDrafts[key] = next; else delete d.boxDrafts[key];
    try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
  }
  function povMaybeCaught() {
    if (!POV) return;
    if (Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    try { toast(lines[Math.floor(Math.random() * lines.length)]); } catch (e) {}
    try { if (window.Y && Y.phoneData && typeof Y.phoneData.catchUsingPhone === 'function') Y.phoneData.catchUsingPhone('有人用你的手机发了消息'); } catch (e) {}
  }
  function povApplyView() {
    if (!POV || !DB) return;
    const cid = povCid();
    const th = DB.dms && DB.dms[cid];
    const favs = povFavs() || {};
    if (th) {
      th.messages = (Array.isArray(th.messages) ? th.messages : []).map(function (m) {
        if (!m || typeof m !== 'object') return m;
        const o = Object.assign({}, m);
        o.from = povSwap(o.from);
        if (o.quote && o.quote.from) o.quote = Object.assign({}, o.quote, { from: povSwap(o.quote.from) });
        const fe = o.id ? favs[povFavKey(cid, o.id)] : null;
        if (fe && fe.at) o.fav = fe.at; else delete o.fav;
        return o;
      });
      th.draft = povReadDraft(cid);
      th.unread = 0;
      th.pending = [];
    }
    (DB.invites || []).forEach(function (inv) {
      if (inv && String(inv.cid) === String(cid)) inv.by = povSwap(inv.by);
    });
  }
  function povBuildOut() {
    if (!POV || !DB) return DB;
    const cid = povCid();
    let raw = null;
    try { const r = localStorage.getItem(KEY); raw = r ? JSON.parse(r) : null; } catch (e) { raw = null; }
    const rawTh = raw && raw.dms && raw.dms[cid] ? raw.dms[cid] : null;
    const origMsgs = {};
    if (rawTh && Array.isArray(rawTh.messages)) rawTh.messages.forEach(function (m) { if (m && m.id) origMsgs[String(m.id)] = m; });
    const out = Object.assign({}, DB);
    const outDms = Object.assign({}, DB.dms || {});
    const th = DB.dms && DB.dms[cid];
    if (th) {
      const thOut = Object.assign({}, th);
      povWriteDraft(cid, th.draft);
      thOut.draft = rawTh && rawTh.draft ? String(rawTh.draft) : '';
      thOut.pending = rawTh && Array.isArray(rawTh.pending) ? rawTh.pending.slice() : [];
      thOut.unread = rawTh && Number(rawTh.unread) ? Number(rawTh.unread) : 0;
      const favs = povFavs();
      let favChanged = false;
      thOut.messages = (Array.isArray(th.messages) ? th.messages : []).map(function (v) {
        if (!v || typeof v !== 'object') return v;
        const o = Object.assign({}, v);
        const orig = v.id ? origMsgs[String(v.id)] : null;
        const storedFrom = povSwap(v.from);
        o.from = storedFrom;
        if (v.quote && v.quote.from) o.quote = Object.assign({}, v.quote, { from: povSwap(v.quote.from) });
        if (orig && orig.fav) o.fav = orig.fav; else delete o.fav;
        if (storedFrom === 'ta') {
          if (orig) { if (orig.viaPhone) o.viaPhone = 1; else delete o.viaPhone; }
          else o.viaPhone = 1;
        } else if (orig && orig.viaPhone) o.viaPhone = 1;
        else if (!orig) delete o.viaPhone;
        if (favs && v.id) {
          const key = povFavKey(cid, v.id);
          const cur = favs[key];
          const viewFav = v.fav ? (Number(v.fav) || Date.now()) : 0;
          if (viewFav && (!cur || Number(cur.at) !== viewFav)) {
            favs[key] = {
              box: 'music', cid: String(cid), id: String(v.id), at: viewFav,
              msgAt: Number(v.at) || Date.now(), mine: storedFrom === 'ta',
              viaPhone: !!o.viaPhone,
              text: String(dmMsgPreview(Object.assign({}, v, { from: 'me' })) || '').slice(0, 160)
            };
            favChanged = true;
          } else if (!viewFav && cur) {
            delete favs[key];
            favChanged = true;
          }
        }
        return o;
      });
      if (favChanged) {
        try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
      }
      outDms[cid] = thOut;
    }
    out.dms = outDms;
    out.invites = (Array.isArray(DB.invites) ? DB.invites : []).map(function (inv) {
      if (inv && String(inv.cid) === String(cid)) return Object.assign({}, inv, { by: povSwap(inv.by) });
      return inv;
    });
    return out;
  }

  /* 桌面设置 → 聊天框：统一权限（缺省放行，老数据不变） */
  function chatPermCan(cap, box, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
      if (!P || typeof P.can !== 'function') return true;
      return !!P.can(cap, box, cid || undefined);
    } catch (e) { return true; }
  }
  function relayOutgoing(cid, nm) {
    if (POV) return;
    if (!nm || nm.from !== 'me') return;
    if (nm.type === 'sys' || nm.type === 'invite' || nm.type === 'img') return;
    try {
      if (H && H.relay && typeof H.relay.outgoing === 'function') {
        H.relay.outgoing('music', cid, { kind: 'text', text: nm.text || '' });
      }
    } catch (e) {}
  }
  let audioEl = null;

  /* ---------------- 联系人 ---------------- */
  function contactsApi() {
    try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; }
  }
  function contactList() {
    const C = contactsApi();
    if (!C || typeof C.list !== 'function') return [];
    try {
      const list = C.list() || [];
      if (typeof C.accountOn !== 'function') return list;
      return list.filter(function (c) { return c && c.id && C.accountOn(c.id, 'music'); });
    } catch (e) { return []; }
  }
  function allContacts() {
    const l = contactList();
    return l.length ? l : [{ id: 'ta', name: 'TA' }];
  }
  function activeCid() {
    const C = contactsApi();
    if (C && typeof C.activeId === 'function') {
      try { const id = String(C.activeId() || 'ta'); if (id) return id; } catch (e) {}
    }
    return 'ta';
  }
  function contactExists(id) {
    id = String(id || '');
    if (!id) return false;
    const C = contactsApi();
    if (C && typeof C.list === 'function' && typeof C.accountOn === 'function') {
      return contactList().some(function (c) { return c && c.id === id; });
    }
    return allContacts().some(function (c) { return c && c.id === id; });
  }
  function validCid(id) {
    const l = contactList();
    if (id && l.some(function (c) { return c && c.id === String(id); })) return String(id);
    if (l[0]) return l[0].id;
    const C = contactsApi();
    if (C && typeof C.accountOn === 'function') return '';
    return 'ta';
  }
  function contactName(id) {
    if (POV) return povUserName();
    const C = contactsApi();
    if (C) {
      try { if (typeof C.contactName === 'function') { const n = C.contactName(id); if (n) return String(n); } } catch (e) {}
      try { if (typeof C.name === 'function') { const n = C.name(id, 'chat'); if (n) return String(n); } } catch (e) {}
    }
    const c = allContacts().filter(function (x) { return x.id === id; })[0];
    return (c && c.name) || 'TA';
  }
  function contactAvatar(id) {
    if (POV) return povUserAvatar();
    const C = contactsApi();
    if (C && typeof C.avatarSrc === 'function') {
      try { const u = C.avatarSrc(id); if (u) return String(u); } catch (e) {}
    }
    try {
      const ID = identityRawApi();
      if (ID && typeof ID.get === 'function') {
        const v = ID.get('chat', id);
        if (v && v.peerAvatar) return String(v.peerAvatar);
      }
    } catch (e) {}
    const c = allContacts().filter(function (x) { return x.id === id; })[0];
    return (c && c.avatar) || '';
  }
  function avatarHtml(id, cls) {
    const ava = contactAvatar(id);
    if (ava) return '<span class="' + (cls || 'mu-ava') + ' has-img" style="background-image:url(\'' + esc(ava) + '\')" role="img" aria-label="' + esc(contactName(id)) + '"></span>';
    return '<span class="' + (cls || 'mu-ava') + '" aria-hidden="true">' + esc(contactName(id).slice(0, 1) || 'T') + '</span>';
  }
  function activeMusicCid() {
    if (DB && DB.together && DB.together.cid && contactExists(DB.together.cid)) return DB.together.cid;
    return validCid(UI.selCid || activeCid());
  }
  function selectedCid() { return validCid(UI.selCid || activeMusicCid()); }

  /* ---------------- 我的名片 / 私信基础 ---------------- */
  function identityRawApi() {
    try { return (window.Y && Y.store && Y.store.identity) || null; } catch (e) { return null; }
  }
  function identityMe() {
    const ID = identityRawApi();
    if (!ID || typeof ID.get !== 'function') return null;
    try { return ID.get('chat') || null; } catch (e) { return null; }
  }
  function mediaDisplay(v) {
    const raw = String(v || '');
    if (!raw) return '';
    if (raw.indexOf('mref:') !== 0) return raw;
    try {
      const med = window.Y && Y.store && Y.store.media;
      if (med) {
        const u = med.src ? med.src(raw) : '';
        if (u) return String(u);
        const d = med.raw ? med.raw(raw) : '';
        if (d && /^data:image\//i.test(d)) return String(d);
      }
    } catch (e) {}
    return '';
  }
  function identityMeName() {
    const v = identityMe();
    const n = v && v.me ? String(v.me).trim() : '';
    return (n && n !== '用户' && n !== '我' && n !== '序') ? n : '';
  }
  function identityMeAvatar() {
    const v = identityMe();
    if (!v) return '';
    return mediaDisplay(v.meAvatar) || mediaDisplay(v.meAvatarRef) || String(v.meAvatar || '');
  }
  function syncIdentityProfile() {
    if (POV) return false;
    const ID = identityRawApi();
    if (!ID || !DB || !DB.profile) return false;
    const v = identityMe() || {};
    let dirty = false;
    if (DB.profile.avatar) {
      if (!v.meAvatarRef && typeof ID.setAvatar === 'function') {
        try { if (ID.setAvatar('chat', 'me', DB.profile.avatar, { silent: true })) { DB.profile.avatar = ''; dirty = true; } } catch (e) {}
      } else {
        DB.profile.avatar = '';
        dirty = true;
      }
    }
    const pn = String(DB.profile.name || '').trim();
    const vName = String(v.me || '').trim();
    const isDef = function (n) { return !n || n === '用户' || n === '我' || n === '序'; };
    if (pn) {
      /* 旧版音乐主页昵称只迁一次到全局名片；清掉本地副本，设置里恢复默认不会再被顶回来 */
      if (isDef(vName) && typeof ID.setName === 'function') {
        try { ID.setName('chat', 'me', pn, { remember: true, silent: true }); } catch (e) {}
      }
      DB.profile.name = '';
      dirty = true;
    }
    return dirty;
  }
  function profileOf() {
    if (!DB) return defaultProfile();
    if (!DB.profile) DB.profile = defaultProfile();
    return DB.profile;
  }
  function myDisplayName() {
    if (POV) return povOwnerName();
    const p = profileOf();
    return identityMeName() || p.name || '我';
  }
  function myHandle() {
    const h = profileOf().handle;
    return '@' + (h || 'yanio');
  }
  function myAvatarSrc() {
    if (POV) return povOwnerAvatar();
    const p = profileOf();
    return identityMeAvatar() || p.avatar || '';
  }
  function myAvatarHtml(cls) {
    const src = myAvatarSrc();
    if (src) return '<span class="' + (cls || 'mu-ava') + ' has-img" style="background-image:url(\'' + esc(src) + '\')" role="img" aria-label="' + esc(myDisplayName()) + '"></span>';
    return '<span class="' + (cls || 'mu-ava') + '" aria-hidden="true">' + esc(myDisplayName().slice(0, 1) || '我') + '</span>';
  }
  function dmOf(cid, create) {
    if (!DB || !cid) return null;
    cid = String(cid);
    if (!DB.dms || typeof DB.dms !== 'object') DB.dms = {};
    let th = DB.dms[cid];
    if (!th && create) th = DB.dms[cid] = normDmThread({});
    return th || null;
  }
  function dmUnreadTotal() {
    if (!DB || !DB.dms) return 0;
    let n = 0;
    Object.keys(DB.dms).forEach(function (cid) {
      const th = DB.dms[cid];
      if (th && contactExists(cid)) n += Math.max(0, Number(th.unread) || 0);
    });
    return Math.min(99, n);
  }
  function isDmOpen(cid) {
    return !!(alive() && UI.tab === 'dm' && UI.dmCid && String(UI.dmCid) === String(cid));
  }
  function markMusicActive(cid) {
    if (POV) return;
    try {
      if (!cid) return;
      const R = window.Y && window.Y.reply;
      if (R && typeof R.markActiveBox === 'function') R.markActiveBox('music', cid);
    } catch (e) {}
  }
  function dmPush(cid, msg, opts) {
    if (!DB || !cid) return null;
    cid = String(cid);
    if (!contactExists(cid)) return null;
    const th = dmOf(cid, true);
    const m = Object.assign({
      id: uid('md'), from: 'me', type: 'text', text: '', trackId: '',
      trackTitle: '', trackArtist: '', inviteId: '', at: Date.now(), read: true
    }, msg || {});
    const nm = normDmMsg(m);
    if (!nm) return null;
    const noOut = !!(opts && opts.noOutgoing);
    if (!noOut && nm.from === 'me' && nm.type === 'video' && nm.img && H && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(nm.img, '音乐私信视频', { kind: 'video', thumb: String(nm.poster || '') }); } catch (e) {}
    }
    if (!noOut && nm.from === 'me' && nm.type === 'img' && nm.img && H && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(nm.img, nm.text || '私信图片'); } catch (e) {}
    }
    th.messages.push(nm);
    if (th.messages.length > MAX_DM_MSGS) th.messages = th.messages.slice(-MAX_DM_MSGS);
    th.lastAt = nm.at;
    if (POV && nm.from === 'me' && !(opts && opts.silent)) povMaybeCaught();
    if (POV) {
      if (!(opts && opts.noSave)) saveSoon();
      return nm;
    }
    if (nm.from === 'ta' && !(opts && opts.silent) && !isDmOpen(cid)) {
      nm.read = false;
      th.unread = Math.min(99, (Number(th.unread) || 0) + 1);
    }
    if (!(opts && opts.noSave)) saveSoon();
    if (nm.from === 'me' && !noOut) {
      markMusicActive(cid);
      relayOutgoing(cid, nm);
      if (nm.type === 'text' && H.social && typeof H.social.onUserMessage === 'function') {
        try { H.social.onUserMessage('music', { kind: 'text', text: nm.text || '', at: nm.at, from: 'me' }, th.messages, cid); } catch (e) {}
      }
    } else if (nm.from === 'ta' && !(opts && opts.silent) && nm.type !== 'sys' && !nm.recalled) {
      const kind = nm.type === 'img' ? 'image' : nm.type;
      const preview = nm.type === 'track'
        ? ('分享了《' + (nm.trackTitle || '一首歌') + '》')
        : (nm.type === 'invite' ? ('邀请你一起听' + (nm.trackTitle ? '《' + nm.trackTitle + '》' : '')) : (nm.text || ''));
      try {
        window.dispatchEvent(new CustomEvent('yanio:chatbox-message', { detail: {
          box: 'music', cid: cid, contactId: cid, at: nm.at, kind: kind, text: preview,
          img: nm.img || '', trackTitle: nm.trackTitle || '', localApp: true
        } }));
      } catch (e) {}
    }
    return nm;
  }
  function dmPreview(th) {
    if (!th || !th.messages || !th.messages.length) return '还没聊过 · 打个招呼吧';
    const m = th.messages[th.messages.length - 1];
    if (m.type === 'img') return (m.from === 'me' ? '我：' : '') + '[图片]';
    if (m.type === 'video') return (m.from === 'me' ? '我：' : '') + '[视频]';
    if (m.type === 'gift') return (m.from === 'me' ? '我：' : '') + '[礼物] ' + ((m.gift && m.gift.name) || '一份礼物');
    if (m.type === 'invite') return (m.from === 'me' ? '我邀请一起听' : '邀请你一起听') + (m.trackTitle ? '《' + m.trackTitle + '》' : '');
    if (m.type === 'track') return (m.from === 'me' ? '我分享了《' : '分享了《') + (m.trackTitle || '一首歌') + '》';
    if (m.type === 'sys' || m.from === 'sys') return m.text || '';
    return (m.from === 'me' ? '我：' : '') + (m.text || '');
  }
  function dmTime(ts) {
    const d = new Date(Number(ts) || 0);
    if (!Number(ts)) return '';
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (sameDay) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) return '昨天';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  /* ---------------- 状态归一 / 读写 ---------------- */
  function defaultState() {
    return {
      v: 1,
      tracks: [],
      playlists: [],
      queue: [],
      qi: 0,
      mode: 'order',
      currentId: '',
      currentTime: 0,
      volume: 85,
      history: [],
      together: null,
      invites: [],
      actions: [],
      excerpts: [],
      taFavs: {},
      byContact: {},
      lastInviteAt: {},
      lastOpenAt: 0,
      ncmCookie: '',
      ncmApi: '',
      ncmProfile: null,
      ncmDaily: [],
      ncmDailyAt: 0,
      ncmLists: [],
      ncmListsAt: 0,
      searchHist: [],
      profile: defaultProfile(),
      look: defaultLook(),
      dms: {}
    };
  }
  function defaultLook() {
    return { accent: '', bg: '', dmBg: '', dmBgImg: '', dmBubble: '' };
  }
  function normHex(v) {
    const s = String(v || '').trim();
    return LOOK_HEX_RE.test(s) ? s.toLowerCase() : '';
  }
  function normLook(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const img = String(src.dmBgImg || '');
    return {
      accent: normHex(src.accent),
      bg: normHex(src.bg),
      dmBg: normHex(src.dmBg),
      dmBgImg: (img.indexOf('idb:') === 0 || img.indexOf('data:image/') === 0) ? img : '',
      dmBubble: normHex(src.dmBubble)
    };
  }
  function lookOf() {
    return DB ? normLook(DB.look) : defaultLook();
  }
  /* 颜色工具：文案 / 气泡文字按底色亮度自动切黑或白 */
  function hexLum(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return 1;
    const n = parseInt(m[1], 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  function inkOn(hex) { return hexLum(hex) > 0.52 ? '#111214' : '#ffffff'; }
  function rgbaHex(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return 'rgba(0,0,0,' + a + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function shadeHex(hex, amt) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const f = function (v) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt))); };
    const hx = function (v) { return (v < 16 ? '0' : '') + v.toString(16); };
    return '#' + hx(f((n >> 16) & 255)) + hx(f((n >> 8) & 255)) + hx(f(n & 255));
  }
  function dmBgImgSrc(l) {
    const raw = String(l && l.dmBgImg || '');
    if (!raw) return '';
    if (raw.indexOf(COVER_REF) === 0) return coverMem[raw.slice(COVER_REF.length)] || '';
    return raw.indexOf('data:image/') === 0 ? raw : '';
  }
  function applyLook() {
    if (!UI.app || !DB) return;
    const l = lookOf();
    const st = UI.app.style;
    const setP = function (k, v) { if (v) st.setProperty(k, v); else st.removeProperty(k); };
    /* 主色：浅色档直接用；夜间档自动提亮成能在深底上读的颜色 */
    if (l.accent) {
      const a = l.accent;
      const onA = inkOn(a);
      setP('--mu-l-accent', a);
      setP('--mu-l-accent-deep', shadeHex(a, -0.22));
      setP('--mu-l-accent-bg', rgbaHex(a, 0.1));
      setP('--mu-l-on-accent', onA);
      setP('--mu-l-accent-ink', hexLum(a) > 0.42 ? '#1c1c1e' : a);
      setP('--mu-l-dark', a);
      setP('--mu-l-on-dark', onA);
      const na = hexLum(a) < 0.4 ? shadeHex(a, 0.6) : a;
      const onN = inkOn(na);
      setP('--mu-n-accent', na);
      setP('--mu-n-accent-deep', shadeHex(na, -0.16));
      setP('--mu-n-accent-bg', rgbaHex(na, 0.16));
      setP('--mu-n-on-accent', onN);
      setP('--mu-n-dark', na);
      setP('--mu-n-on-dark', onN);
    } else {
      ['--mu-l-accent', '--mu-l-accent-deep', '--mu-l-accent-bg', '--mu-l-on-accent', '--mu-l-accent-ink', '--mu-l-dark', '--mu-l-on-dark',
        '--mu-n-accent', '--mu-n-accent-deep', '--mu-n-accent-bg', '--mu-n-on-accent', '--mu-n-dark', '--mu-n-on-dark']
        .forEach(function (k) { st.removeProperty(k); });
    }
    /* 页面背景（浅色档；深色背景自动切深色卡片 + 浅文字） */
    const panelEl = H.panel || document.getElementById('panel');
    if (panelEl) {
      if (l.bg) panelEl.style.setProperty('--mu-l-page-bg', l.bg);
      else panelEl.style.removeProperty('--mu-l-page-bg');
    }
    if (l.bg && hexLum(l.bg) < 0.4) {
      setP('--mu-l-ink', '#f2f2f4');
      setP('--mu-l-sub', 'rgba(242,242,244,.64)');
      setP('--mu-l-faint', 'rgba(242,242,244,.42)');
      setP('--mu-l-line', 'rgba(255,255,255,.1)');
      setP('--mu-l-soft', 'rgba(255,255,255,.08)');
      setP('--mu-l-card', '#1d1e22');
      setP('--mu-l-card2', '#232429');
      setP('--mu-l-card-border', 'rgba(255,255,255,.1)');
      setP('--mu-l-hero-a', '#27282d');
      setP('--mu-l-hero-b', '#1f2025');
      setP('--mu-l-hero-c', '#18191d');
    } else {
      ['--mu-l-ink', '--mu-l-sub', '--mu-l-faint', '--mu-l-line', '--mu-l-soft', '--mu-l-card', '--mu-l-card2',
        '--mu-l-card-border', '--mu-l-hero-a', '--mu-l-hero-b', '--mu-l-hero-c']
        .forEach(function (k) { st.removeProperty(k); });
    }
    /* 我的气泡 */
    if (l.dmBubble) {
      setP('--mu-dm-me-bg', l.dmBubble);
      setP('--mu-dm-me-ink', inkOn(l.dmBubble));
    } else {
      st.removeProperty('--mu-dm-me-bg');
      st.removeProperty('--mu-dm-me-ink');
    }
    /* 私信背景：纯色 / 图片（图片优先） */
    setP('--mu-dm-bg', l.dmBg || '');
    const img = dmBgImgSrc(l);
    setP('--mu-dm-img', img ? 'url("' + img.replace(/"/g, '%22') + '")' : '');
    UI.app.setAttribute('data-dm-bg', img ? 'img' : (l.dmBg ? 'color' : 'default'));
    UI.app.setAttribute('data-dm-bubble', l.dmBubble ? 'custom' : 'theme');
    UI.app.setAttribute('data-look-bg', l.bg ? 'custom' : 'default');
    UI.app.setAttribute('data-look-dark', (l.bg && hexLum(l.bg) < 0.4) ? '1' : '0');
  }
  function defaultProfile() {
    return {
      name: '', handle: '', bio: '', avatar: '', banner: '',
      theme: 'mono', favLine: '', updatedAt: 0
    };
  }
  function normProfile(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    let pTheme = PROFILE_THEMES.indexOf(src.theme) >= 0 ? src.theme : 'mono';
    if (pTheme === 'sunset' && !(Number(src.updatedAt) > 0)) pTheme = 'mono';
    return {
      name: String(src.name || '').trim().slice(0, 24),
      handle: String(src.handle || '').trim().replace(/^@+/, '').slice(0, 24),
      bio: String(src.bio || '').trim().slice(0, 120),
      avatar: String(src.avatar || '').slice(0, 420000),
      banner: String(src.banner || '').slice(0, 480000),
      theme: pTheme,
      favLine: String(src.favLine || '').trim().slice(0, 120),
      updatedAt: Number(src.updatedAt) || 0
    };
  }
  function normDmMsgBase(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const from = raw.from === 'ta' ? 'ta' : (raw.from === 'sys' ? 'sys' : 'me');
    const types = ['text', 'invite', 'track', 'sys', 'img', 'video', 'wenxin', 'gift'];
    let type = types.indexOf(raw.type) >= 0 ? raw.type : 'text';
    const isTouch = from !== 'sys' && (raw.kind === 'touch' || raw.type === 'touch');
    if (isTouch) type = 'touch';
    if (from === 'sys') type = 'sys';
    const msg = {
      id: String(raw.id || uid('md')), from: from, type: type,
      text: String(raw.text || '').slice(0, 600),
      img: String(raw.img || '').slice(0, 300000),
      trackId: String(raw.trackId || '').slice(0, 120),
      trackTitle: String(raw.trackTitle || '').slice(0, 120),
      trackArtist: String(raw.trackArtist || '').slice(0, 120),
      inviteId: String(raw.inviteId || '').slice(0, 60),
      at: Number(raw.at) || Date.now(),
      read: raw.read !== false
    };
    if (type === 'img') {
      if (!msg.img) return null;
      msg.text = msg.text || '图片';
      return msg;
    }
    if (type === 'video') {
      if (!msg.img) return null;
      msg.text = msg.text || '视频';
      const vposter = String(raw.poster || '').slice(0, 300000);
      if (vposter) msg.poster = vposter;
      const vdur = Number(raw.dur) || 0;
      if (vdur) msg.dur = vdur;
      return msg;
    }
    if (type === 'wenxin') {
      const wq = (raw.wenxin && typeof raw.wenxin === 'object') ? raw.wenxin : {};
      const qtext = String(wq.qtext || '').trim().slice(0, 200);
      if (!msg.text && !qtext) return null;
      msg.text = msg.text || ('[问心] ' + qtext);
      msg.wenxin = {
        id: String(wq.id || '').slice(0, 60),
        qtype: String(wq.qtype || '').slice(0, 20),
        qtext: qtext,
        options: (Array.isArray(wq.options) ? wq.options : []).slice(0, 12).map(function (x) { return String(x == null ? '' : x).trim().slice(0, 60); }).filter(Boolean)
      };
      if (wq.config && typeof wq.config === 'object') msg.wenxin.config = wq.config;
      if (wq.answer && typeof wq.answer === 'object') msg.wenxin.answer = wq.answer;
      if (wq.sentAt) msg.wenxin.sentAt = Number(wq.sentAt) || 0;
      return msg;
    }
    if (type === 'gift') {
      const gf = (raw.gift && typeof raw.gift === 'object') ? raw.gift : {};
      const name = String(gf.name || '').trim().slice(0, 20);
      const note = String(gf.note || gf.wish || '').trim().slice(0, 120);
      if (!msg.text && !name) return null;
      msg.text = msg.text || ('[礼物] ' + (name || '一份礼物'));
      msg.gift = {
        gid: String(gf.gid || '').slice(0, 40),
        name: name,
        emoji: String(gf.emoji || '🎁').slice(0, 8) || '🎁',
        fen: Math.max(0, Math.round(Number(gf.fen) || 0)),
        cat: String(gf.cat || '').slice(0, 12),
        wish: String(gf.wish || '').slice(0, 60),
        note: note,
        recordId: String(gf.recordId || '').slice(0, 40)
      };
      const gi = String(gf.img || '');
      if (/^(?:data:image\/|mref:)/i.test(gi) && (gi.indexOf('mref:') === 0 || gi.length <= 400000)) msg.gift.img = gi;
      return msg;
    }
    if (type === 'touch') {
      const tc = (raw.touch && typeof raw.touch === 'object') ? raw.touch : {};
      const acts = (Array.isArray(tc.actions) ? tc.actions : []).filter(function (x) { return String(x || '').trim(); }).slice(0, 5).map(function (x) { return String(x).trim().slice(0, 40); });
      const note = String(tc.note || '').trim().slice(0, 120);
      if (!msg.text && !acts.length) return null;
      msg.type = 'text';
      msg.text = msg.text || ('[触碰] ' + acts.join('、') + (note ? '：' + note : ''));
      msg.kind = 'touch';
      msg.touch = { actions: acts, note: note };
      return msg;
    }
    if (!msg.text && type !== 'track' && type !== 'invite') return null;
    return msg;
  }
  /* 音乐私信消息附加字段：引用 / 收藏 / 撤回（旧数据缺省不影响） */
  function normDmMsg(m) {
    const o = normDmMsgBase(m);
    if (!o) return null;
    if (m && m.quote && typeof m.quote === 'object' && (m.quote.text || m.quote.img)) {
      const q = { from: m.quote.from === 'me' ? 'me' : 'ta', text: String(m.quote.text || '').slice(0, 200) };
      if (m.quote.img) q.img = String(m.quote.img);
      o.quote = q;
    }
    if (m && m.fav) o.fav = Number(m.fav) || 1;
    if (m && m.snow) o.snow = 1;
    if (m && m.recalled) {
      o.recalled = 1;
      if (m.recalledAt) o.recalledAt = Number(m.recalledAt) || 0;
    }
    if (m && m.fwd) o.fwd = String(m.fwd).slice(0, 20);
    if (m && m.viaPhone) o.viaPhone = 1;
    if (m && m.viaSender) o.viaSender = String(m.viaSender).slice(0, 20);
    if (m && m.viaSenderId) o.viaSenderId = String(m.viaSenderId).slice(0, 64);
    if (m && m.viaSenderName) o.viaSenderName = String(m.viaSenderName).slice(0, 80);
    if (m && m.fwdVia) o.fwdVia = String(m.fwdVia).slice(0, 12);
    if (m && m.fwdCard && typeof m.fwdCard === 'object') {
      const ft = String(m.fwdCard.title || '').slice(0, 40);
      if (ft) o.fwdCard = { kind: String(m.fwdCard.kind || '').slice(0, 20), title: ft, sub: String(m.fwdCard.sub || '').slice(0, 160) };
    }
    return o;
  }
  function normDmThread(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
    const seen = {};
    (Array.isArray(src.messages) ? src.messages : []).forEach(function (m) {
      const nm = normDmMsg(m);
      if (!nm || seen[nm.id]) return;
      seen[nm.id] = 1;
      out.messages.push(nm);
    });
    out.messages.sort(function (a, b) { return a.at - b.at; });
    if (out.messages.length > MAX_DM_MSGS) out.messages = out.messages.slice(-MAX_DM_MSGS);
    out.unread = Math.max(0, Math.min(99, Math.trunc(Number(src.unread) || 0)));
    out.draft = String(src.draft || '').slice(0, 500);
    (Array.isArray(src.pending) ? src.pending : []).slice(0, MAX_DM_PENDING).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      const text = String(p.text || '').trim().slice(0, 300);
      const img = p.img ? String(p.img).slice(0, 300000) : '';
      if (!text && !img) return;
      const item = { text: text || '图片', at: Number(p.at) || Date.now() };
      if (img) item.img = img;
      if (p.wxqid) item.wxqid = String(p.wxqid).slice(0, 80);
      if (p.wxans && typeof p.wxans === 'object') item.wxans = p.wxans;
      if (p.wxwq && typeof p.wxwq === 'object') item.wxwq = p.wxwq;
      out.pending.push(item);
    });
    out.lastAt = Number(src.lastAt) || 0;
    if (!out.lastAt) {
      out.messages.forEach(function (m) { if (m.at > out.lastAt) out.lastAt = m.at; });
    }
    return out;
  }
  function normResultRow(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const nid = String(raw.nid || raw.id || '').trim();
    if (!/^\d+$/.test(nid)) return null;
    return {
      nid: nid,
      name: String(raw.name || raw.song || raw.title || '').trim().slice(0, 120) || ('网易云音乐-' + nid),
      artist: String(raw.artist || raw.singer || raw.author || '').trim().slice(0, 120),
      album: String(raw.album || '').trim().slice(0, 120),
      pic: M.fixPic(raw.pic || raw.cover || ''),
      dur: Math.max(0, Number(raw.dur) || 0)
    };
  }
  function normTrack(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let src = raw.source;
    if (raw.builtin) return null;
    if (['ncm', 'local', 'url'].indexOf(src) < 0) {
      if (raw.nid) src = 'ncm';
      else if (raw.mime && raw.size !== undefined) src = 'local';
      else if (raw.url) src = 'url';
      else return null;
    }
    const nid = /^\d+$/.test(String(raw.nid || '')) ? String(raw.nid) : '';
    const id = src === 'ncm' && nid ? ('nc_' + nid) : String(raw.id || uid('mu'));
    let title = String(raw.title || raw.name || '').trim().slice(0, 120);
    if (!title) title = (src === 'ncm' && nid) ? ('网易云音乐-' + nid) : '未命名';
    return {
      id: id,
      source: src,
      nid: nid,
      title: title,
      artist: String(raw.artist || (src === 'local' ? '本机导入' : '')).trim().slice(0, 120),
      album: String(raw.album || '').trim().slice(0, 120),
      cover: String(raw.cover || '').slice(0, 600000),
      origCover: String(raw.origCover || '').slice(0, 200000),
      dur: Math.max(0, Math.min(36000, Number(raw.dur) || 0)),
      lrc: String(raw.lrc || '').slice(0, 20000),
      url: String(raw.url || '').slice(0, 2000),
      kind: raw.kind === 'podcast' ? 'podcast' : '',
      programId: String(raw.programId || '').slice(0, 40),
      fav: !!raw.fav,
      addedAt: Number(raw.addedAt) || Date.now(),
      plays: Math.max(0, Math.trunc(Number(raw.plays) || 0)),
      lastPlayAt: Number(raw.lastPlayAt) || 0,
      size: Math.max(0, Math.trunc(Number(raw.size) || 0)),
      mime: String(raw.mime || '').slice(0, 80)
    };
  }
  function normInvite(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const states = ['pending', 'accepted', 'later', 'rejected'];
    return {
      id: String(raw.id),
      cid: String(raw.cid || ''),
      by: raw.by === 'ta' ? 'ta' : 'me',
      trackId: String(raw.trackId || ''),
      trackTitle: String(raw.trackTitle || '').slice(0, 120),
      trackArtist: String(raw.trackArtist || '').slice(0, 120),
      at: Number(raw.at) || Date.now(),
      due: Number(raw.due) || 0,
      state: states.indexOf(raw.state) >= 0 ? raw.state : 'pending',
      decidedAt: Number(raw.decidedAt) || 0
    };
  }
  function normState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = defaultState();
    const tracks = [];
    const seen = {};
    const seenNid = {};
    (Array.isArray(src.tracks) ? src.tracks : []).forEach(function (t) {
      const nt = normTrack(t);
      if (!nt || seen[nt.id]) return;
      if (nt.source === 'ncm' && nt.nid) {
        if (seenNid[nt.nid]) return;
        seenNid[nt.nid] = 1;
      }
      seen[nt.id] = 1;
      tracks.push(nt);
    });
    out.tracks = tracks;
    const trackIds = {};
    tracks.forEach(function (t) { trackIds[t.id] = 1; });
    const pSeen = {};
    (Array.isArray(src.playlists) ? src.playlists : []).forEach(function (p) {
      if (!p || !p.id) return;
      const id = String(p.id);
      if (pSeen[id]) return;
      pSeen[id] = 1;
      const ids = [];
      const s2 = {};
      (Array.isArray(p.trackIds) ? p.trackIds : []).forEach(function (tid) {
        tid = String(tid || '');
        if (!trackIds[tid] || s2[tid]) return;
        s2[tid] = 1;
        ids.push(tid);
      });
      out.playlists.push({
        id: id, name: String(p.name || '未命名歌单').trim().slice(0, 24) || '未命名歌单',
        trackIds: ids, createdAt: Number(p.createdAt) || Date.now()
      });
    });
    const q = [];
    const qSeen = {};
    (Array.isArray(src.queue) ? src.queue : []).forEach(function (id) {
      id = String(id || '');
      if (!trackIds[id] || qSeen[id]) return;
      qSeen[id] = 1;
      q.push(id);
    });
    out.queue = q;
    out.mode = M.MODES.indexOf(src.mode) >= 0 ? src.mode : 'order';
    out.currentId = trackIds[String(src.currentId || '')] ? String(src.currentId) : '';
    if (out.currentId && !qSeen[out.currentId]) { out.queue.push(out.currentId); qSeen[out.currentId] = 1; }
    out.qi = q.length ? Math.max(0, Math.min(q.length - 1, Math.trunc(Number(src.qi) || 0))) : 0;
    out.currentTime = Math.max(0, Number(src.currentTime) || 0);
    let vol = Number(src.volume);
    if (!isFinite(vol)) vol = 85;
    out.volume = Math.round(M.clamp(vol, 0, 100));
    (Array.isArray(src.history) ? src.history : []).forEach(function (h) {
      if (!h || typeof h !== 'object' || !h.trackId) return;
      out.history.push({
        id: String(h.id || uid('mh')), trackId: String(h.trackId),
        title: String(h.title || '').slice(0, 120), at: Number(h.at) || Date.now(),
        source: h.source === 'together' ? 'together' : 'play'
      });
    });
    out.history = out.history.slice(0, MAX_HISTORY);
    if (src.together && typeof src.together === 'object' && src.together.cid) {
      out.together = { cid: String(src.together.cid), at: Number(src.together.at) || Date.now(), inviteId: String(src.together.inviteId || '') };
    }
    const invSeen = {};
    (Array.isArray(src.invites) ? src.invites : []).forEach(function (i) {
      const ni = normInvite(i);
      if (!ni || invSeen[ni.id]) return;
      invSeen[ni.id] = 1;
      out.invites.push(ni);
    });
    out.invites = out.invites.slice(0, MAX_INVITES);
    (Array.isArray(src.excerpts) ? src.excerpts : []).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      const text = String(x.text || '').trim();
      if (!text) return;
      if (M.isBadLyricPayload && M.isBadLyricPayload(text)) return;
      out.excerpts.push({
        id: String(x.id || uid('mx')), cid: String(x.cid || ''), trackId: String(x.trackId || ''),
        text: text.slice(0, 500), at: Number(x.at) || Date.now()
      });
    });
    out.excerpts = out.excerpts.slice(0, MAX_EXCERPTS);
    if (src.taFavs && typeof src.taFavs === 'object') {
      Object.keys(src.taFavs).forEach(function (cid) {
        const arr = Array.isArray(src.taFavs[cid]) ? src.taFavs[cid] : [];
        const list = [];
        const s3 = {};
        arr.forEach(function (tid) { tid = String(tid || ''); if (trackIds[tid] && !s3[tid]) { s3[tid] = 1; list.push(tid); } });
        if (list.length) out.taFavs[cid] = list.slice(-80);
      });
    }
    if (src.byContact && typeof src.byContact === 'object') {
      Object.keys(src.byContact).forEach(function (cid) {
        if (src.byContact[cid] && typeof src.byContact[cid] === 'object') out.byContact[cid] = M.normSettings(src.byContact[cid]);
      });
    }
    if (src.lastInviteAt && typeof src.lastInviteAt === 'object') {
      Object.keys(src.lastInviteAt).forEach(function (cid) {
        const ts = Number(src.lastInviteAt[cid]);
        if (ts > 0) out.lastInviteAt[cid] = ts;
      });
    }
    out.lastOpenAt = Number(src.lastOpenAt) || 0;
    out.ncmCookie = String(src.ncmCookie || '').slice(0, 4000);
    out.ncmApi = String(src.ncmApi || '').slice(0, 300);
    if (src.ncmProfile && typeof src.ncmProfile === 'object' && src.ncmProfile.uid) {
      out.ncmProfile = {
        uid: String(src.ncmProfile.uid).slice(0, 40),
        nickname: String(src.ncmProfile.nickname || '').slice(0, 60),
        avatar: M.fixPic(src.ncmProfile.avatar || '')
      };
    }
    const dSeen = {};
    (Array.isArray(src.ncmDaily) ? src.ncmDaily : []).forEach(function (r) {
      const nr = normResultRow(r);
      if (!nr || dSeen[nr.nid]) return;
      dSeen[nr.nid] = 1;
      out.ncmDaily.push(nr);
    });
    out.ncmDaily = out.ncmDaily.slice(0, 60);
    out.ncmDailyAt = Number(src.ncmDailyAt) || 0;
    const lSeen = {};
    (Array.isArray(src.ncmLists) ? src.ncmLists : []).forEach(function (p) {
      if (!p || !p.id) return;
      const id = String(p.id);
      if (lSeen[id]) return;
      lSeen[id] = 1;
      out.ncmLists.push({
        id: id, name: String(p.name || '歌单').slice(0, 40),
        cover: M.fixPic(p.cover || p.coverImgUrl || ''), count: Math.max(0, Number(p.count) || 0)
      });
    });
    out.ncmLists = out.ncmLists.slice(0, 40);
    out.ncmListsAt = Number(src.ncmListsAt) || 0;
    (Array.isArray(src.searchHist) ? src.searchHist : []).forEach(function (q) {
      q = String(q || '').trim().slice(0, 60);
      if (q && out.searchHist.indexOf(q) < 0 && out.searchHist.length < 10) out.searchHist.push(q);
    });
    out.profile = normProfile(src.profile);
    out.look = normLook(src.look);
    if (src.dms && typeof src.dms === 'object') {
      Object.keys(src.dms).forEach(function (cid) {
        if (!cid || !src.dms[cid] || typeof src.dms[cid] !== 'object') return;
        out.dms[String(cid)] = normDmThread(src.dms[cid]);
      });
    }
    return out;
  }
  function loadDb() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) DB = normState(defaultState());
    else { try { DB = normState(JSON.parse(raw)); } catch (e) { DB = normState(defaultState()); } }
    if (POV) { povApplyView(); return; }
    /* 旧版资料迁到全局名片属于打开应用时的后台整理，静音写盘，别误弹「已保存」 */
    (function () {
      const run = function () { if (syncIdentityProfile()) saveDb(); };
      if (window.Y && Y.util && Y.util.quiet) Y.util.quiet(run);
      else run();
    })();
  }
  function saveDb() {
    if (!DB) return false;
    const data = POV ? povBuildOut() : DB;
    try {
      if (Y.store && typeof Y.store.saveRaw === 'function') return Y.store.saveRaw(KEY, data) !== false;
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e2) { return false; }
    }
  }
  function saveSoon() {
    if (UI.saveTimer) return;
    UI.saveTimer = setTimeout(function () {
      UI.saveTimer = 0;
      saveDb();
    }, 260);
  }
  function saveNow() {
    if (UI.saveTimer) { clearTimeout(UI.saveTimer); UI.saveTimer = 0; }
    return saveDb();
  }
  /* 播放中后台只更新进度时不要整份 JSON.stringify 曲库（含歌词/歌单）；
     用顶层字段局部改写只替换 currentTime 这一小段 */
  function saveTimeOnly() {
    if (!DB) return false;
    if (POV) { saveSoon(); return false; }
    try {
      if (Y.store && typeof Y.store.patchJsonFields === 'function') {
        return !!Y.store.patchJsonFields(KEY, { currentTime: DB.currentTime });
      }
    } catch (e) {}
    saveSoon();
    return false;
  }
  function trackById(id) {
    if (!DB || !id) return null;
    const s = String(id);
    for (let i = 0; i < DB.tracks.length; i++) if (DB.tracks[i].id === s) return DB.tracks[i];
    return null;
  }
  function trackByNid(nid) {
    if (!DB || !nid) return null;
    const s = String(nid);
    for (let i = 0; i < DB.tracks.length; i++) if (DB.tracks[i].source === 'ncm' && DB.tracks[i].nid === s) return DB.tracks[i];
    return null;
  }
  function currentTrack() { return DB ? trackById(DB.currentId) : null; }
  function cfgOf(cid) {
    if (!DB) return M.normSettings({});
    return M.normSettings(DB.byContact[String(cid || 'ta')] || {});
  }
  function setCfg(cid, patch) {
    const id = String(cid || 'ta');
    DB.byContact[id] = M.normSettings(Object.assign({}, cfgOf(id), patch || {}));
    saveSoon();
    return DB.byContact[id];
  }

  /* ---------------- IndexedDB（本机音频） ---------------- */
  let idbPromise = null;
  function openIdb() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VER); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_AUDIO)) db.createObjectStore(STORE_AUDIO);
          if (!db.objectStoreNames.contains(STORE_COVERS)) db.createObjectStore(STORE_COVERS);
        } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return idbPromise;
  }
  function idbOp(store, mode, fn) {
    return openIdb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(store, mode);
          const os = tx.objectStore(store);
          let req;
          try { req = fn(os); } catch (e) { try { tx.abort(); } catch (e2) {} return resolve(null); }
          tx.oncomplete = function () { resolve(req ? req.result : true); };
          tx.onerror = function () { resolve(null); };
          tx.onabort = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function idbGet(store, key) { return openIdb().then(function (db) { if (!db) return null; return idbOp(store, 'readonly', function (os) { return os.get(key); }); }).catch(function () { return null; }); }
  function idbPut(store, key, val) { return idbOp(store, 'readwrite', function (os) { return os.put(val, key); }); }
  function idbDel(store, key) { return idbOp(store, 'readwrite', function (os) { return os.delete(key); }); }
  function idbClear(store) { return idbOp(store, 'readwrite', function (os) { return os.clear(); }); }
  async function wipeMusicStorage() {
    try { await idbClear(STORE_AUDIO); await idbClear(STORE_COVERS); } catch (e) {}
  }
  function coverStorageKey(track, field) {
    return String(track && track.id || '') + (field === 'origCover' ? ':o' : '');
  }
  function loadCoverStore() {
    return openIdb().then(function (db) {
      if (!db) return {};
      return new Promise(function (resolve) {
        const out = {};
        try {
          const rq = db.transaction(STORE_COVERS, 'readonly').objectStore(STORE_COVERS).openCursor();
          rq.onsuccess = function () {
            const cur = rq.result;
            if (!cur) return resolve(out);
            const v = cur.value;
            if (typeof v === 'string' && v) out[String(cur.key)] = v;
            cur.continue();
          };
          rq.onerror = function () { resolve(out); };
        } catch (e) { resolve(out); }
      });
    }).catch(function () { return {}; });
  }
  /* 自定义封面 / 旧版内联 dataURL 封面搬进 IndexedDB（yanio-music/covers），
     曲库 JSON 只保留 idb:<key> 引用；旧数据在第一次打开时自动迁移。 */
  function hydrateCovers() {
    if (!DB) return Promise.resolve(false);
    const dbAtStart = DB;
    const hadMarker = DB.tracks.some(function (t) {
      return String(t.cover || '').indexOf(COVER_REF) === 0 || String(t.origCover || '').indexOf(COVER_REF) === 0;
    });
    const paintNeeded = !coversLoaded && hadMarker;
    const ready = coversLoaded ? Promise.resolve() : loadCoverStore().then(function (all) {
      Object.keys(all).forEach(function (k) { if (typeof all[k] === 'string' && all[k]) coverMem[k] = all[k]; });
      coversLoaded = true;
    });
    return ready.then(function () {
      if (!DB || DB !== dbAtStart) return false;
      const jobs = [];
      let migrated = false;
      DB.tracks.forEach(function (t) {
        ['cover', 'origCover'].forEach(function (field) {
          const raw = String(t[field] || '').trim();
          if (!/^data:image\//i.test(raw)) return;
          const key = coverStorageKey(t, field);
          jobs.push(idbPut(STORE_COVERS, key, raw).then(function (res) {
            if (res == null) return false;
            if (DB !== dbAtStart) { idbDel(STORE_COVERS, key).catch(function () {}); return false; }
            coverMem[key] = raw;
            if (String(t[field] || '') === raw) t[field] = COVER_REF + key;
            migrated = true;
            return true;
          }).catch(function () { return false; }));
        });
      });
      return Promise.all(jobs).then(function () {
        if (DB !== dbAtStart) return false;
        if (migrated) saveDb();
        if (!paintNeeded) return false;
        return DB.tracks.some(function (t) {
          const c = String(t.cover || '');
          const o = String(t.origCover || '');
          return (c.indexOf(COVER_REF) === 0 && !!coverMem[c.slice(COVER_REF.length)]) ||
            (o.indexOf(COVER_REF) === 0 && !!coverMem[o.slice(COVER_REF.length)]);
        });
      });
    }).catch(function () { return false; });
  }
  function refreshCovers() {
    hydrateCovers().then(function (needPaint) {
      if (UI.app) applyLook();
      if (needPaint && alive()) render();
    });
  }

  /* ---------------- 封面 ---------------- */
  const PROC_COVER = {};
  function proceduralCover(track) {
    const key = (track ? track.id : 'x') + '|' + (track ? track.title : '') + '|' + (track ? track.artist : '');
    if (PROC_COVER[key]) return PROC_COVER[key];
    const p = M.paletteFor((track && track.id) || 'mu');
    const initial = String((track && track.title) || '音').trim().slice(0, 1) || '音';
    const kind = p.seed % 4;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + p.a + '"/><stop offset="1" stop-color="' + p.b + '"/></linearGradient>' +
      '<radialGradient id="r" cx="78%" cy="18%" r="70%"><stop offset="0" stop-color="' + p.ink + '" stop-opacity=".45"/><stop offset="1" stop-color="' + p.ink + '" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="300" height="300" fill="url(#g)"/><rect width="300" height="300" fill="url(#r)"/>' +
      (kind === 0
        ? '<circle cx="150" cy="150" r="86" fill="none" stroke="' + p.ink + '" stroke-opacity=".34" stroke-width="1.5"/><circle cx="150" cy="150" r="62" fill="none" stroke="' + p.ink + '" stroke-opacity=".2" stroke-width="1"/><circle cx="150" cy="150" r="16" fill="' + p.ink + '" fill-opacity=".32"/>'
        : kind === 1
        ? '<path d="M0 196 C 60 150 110 176 158 144 S 250 118 300 154 V300 H0Z" fill="' + p.ink + '" fill-opacity=".18"/><path d="M0 230 C 70 196 138 220 196 194 S 268 176 300 192 V300 H0Z" fill="' + p.ink + '" fill-opacity=".26"/>'
        : kind === 2
        ? '<g fill="' + p.ink + '" fill-opacity=".18"><circle cx="70" cy="70" r="26"/><circle cx="230" cy="90" r="40"/><circle cx="92" cy="232" r="48"/><circle cx="226" cy="220" r="22"/></g>'
        : '<path d="M40 210 L110 90 L150 160 L196 76 L262 210Z" fill="' + p.ink + '" fill-opacity=".16"/><path d="M60 240 H240" stroke="' + p.ink + '" stroke-opacity=".3" stroke-width="1.5"/>') +
      '<text x="26" y="268" font-family="Georgia,serif" font-size="76" font-weight="700" fill="' + p.ink + '" fill-opacity=".82">' + esc(initial) + '</text>' +
      '<text x="274" y="42" text-anchor="end" font-family="Georgia,serif" font-size="13" letter-spacing="3" fill="' + p.ink + '" fill-opacity=".7">YANIO</text>' +
      '</svg>';
    const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
    PROC_COVER[key] = url;
    return url;
  }
  function compressImageFile(file, max, quality, limit) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      try {
        const fr = new FileReader();
        fr.onload = function () {
          const img = new Image();
          img.onload = function () {
            try {
              let w = img.naturalWidth || img.width || 1;
              let h = img.naturalHeight || img.height || 1;
              const sc = Math.min(1, max / Math.max(w, h));
              w = Math.max(1, Math.round(w * sc));
              h = Math.max(1, Math.round(h * sc));
              const cv = document.createElement('canvas');
              cv.width = w; cv.height = h;
              const cx = cv.getContext('2d');
              cx.drawImage(img, 0, 0, w, h);
              let out = '';
              try { out = cv.toDataURL('image/jpeg', quality || 0.84); } catch (e) { out = ''; }
              cv.width = cv.height = 0;
              resolve(out && out.length <= (limit || 300000) ? out : '');
            } catch (e) { resolve(''); }
          };
          img.onerror = function () { resolve(''); };
          img.src = String(fr.result || '');
        };
        fr.onerror = function () { resolve(''); };
        fr.readAsDataURL(file);
      } catch (e) { resolve(''); }
    });
  }
  function compressCover(file) {
    return compressImageFile(file, 512, 0.84, 300000);
  }

  /* ---------------- 网易云接口 ---------------- */
  function fetchText(url, ms) {
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} }, ms || 8000);
    return fetch(url, { method: 'GET', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(timer);
        if (!r || !r.ok) return '';
        return r.text();
      })
      .catch(function () { clearTimeout(timer); return ''; });
  }
  function ncmBase() {
    if (!DB) return '';
    let api = String(DB.ncmApi || '').trim();
    if (!api) return '';
    if (!/^https?:\/\//i.test(api)) api = 'https://' + api;
    return api.replace(/\/+$/, '');
  }
  function normCookie(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    const m = s.match(/MUSIC_U=([^;\s]+)/i);
    if (m) return m[1];
    s = s.replace(/^cookie\s*:\s*/i, '').replace(/^MUSIC_U=/i, '').trim();
    return s.replace(/[;\s].*$/, '');
  }
  function ncmAsk(path, ms) {
    const base = ncmBase();
    if (!base) return Promise.resolve('');
    const ck = String(DB.ncmCookie || '').trim();
    const sep = path.indexOf('?') >= 0 ? '&' : '?';
    const url = base + path + sep + 'timestamp=' + Date.now() + (ck ? '&cookie=' + encodeURIComponent('MUSIC_U=' + ck) : '');
    return fetchText(url, ms || 9000);
  }
  /* 自建接口解析的播放地址只放内存缓存（按回包 expi，最长 20 分钟）：不写库、过期或播放报错立即清零重取。
     旧接口没有 /song/url/v1 时退回 /song/url（320k），两者都拿不到完整地址就交给官方免费外链兜底。 */
  const ncmStreamCache = Object.create(null);
  function ncmHasApi() {
    return !!(DB && ncmBase());
  }
  function ncmCacheTtlMs(row) {
    const expi = row && row.expi > 0 ? row.expi : 600;
    return Math.max(60 * 1000, Math.min(20 * 60 * 1000, expi * 1000 - 60 * 1000));
  }
  function ncmCacheGet(nid) {
    const hit = ncmStreamCache[String(nid)];
    if (!hit) return '';
    if (Date.now() >= hit.at + hit.ttl) { delete ncmStreamCache[String(nid)]; return ''; }
    return hit.url;
  }
  function ncmCachePut(nid, row) {
    if (!row || !row.url) return;
    ncmStreamCache[String(nid)] = { url: row.url, at: Date.now(), ttl: ncmCacheTtlMs(row) };
  }
  function ncmCacheClear(nid) {
    if (nid != null) delete ncmStreamCache[String(nid)];
  }
  function ncmCacheReset() {
    Object.keys(ncmStreamCache).forEach(function (k) { delete ncmStreamCache[k]; });
  }
  async function fetchNcmStreamUrl(track) {
    if (!track || !track.nid || !ncmHasApi()) return '';
    const nid = String(track.nid);
    const hit = ncmCacheGet(nid);
    if (hit) return hit;
    const paths = [M.ncmSongUrlPath(nid, 'exhigh'), M.ncmSongUrlLegacyPath(nid)].filter(Boolean);
    if (!paths.length) return '';
    /* 两条接口路径并行竞速（不再串行排队）：谁先给出可用地址用谁；
       整体只等一轮超时，接口慢 / 不通时快速落到官方免费外链，
       避免起播 / 切歌被串行超时拖到十几秒（iOS / 弱网设备上曾表现为约 20 秒延迟） */
    return await new Promise(function (resolve) {
      let left = paths.length;
      const done = new Array(paths.length);
      paths.forEach(function (path, i) {
        ncmAsk(path, 7000).then(function (txt) {
          const row = txt ? M.parseNcmSongUrl(txt) : null;
          done[i] = row;
          if (row && row.url) { ncmCachePut(nid, row); resolve(row.url); return; }
          left--;
          if (left <= 0) resolve('');
        }, function () {
          left--;
          if (left <= 0) resolve('');
        });
      });
    });
  }
  function syncProfile(force) {
    if (!DB.ncmCookie) { DB.ncmProfile = null; saveSoon(); return Promise.resolve(null); }
    if (!ncmBase()) return Promise.resolve(null);
    if (!force && DB.ncmProfile && DB.ncmProfile.uid && UI.ncmSyncedAt && Date.now() - UI.ncmSyncedAt < 60000) return Promise.resolve(DB.ncmProfile);
    UI.ncmSay = '正在验证账号…';
    return ncmAsk('/login/status', 9000).then(function (txt) {
      let j = null;
      try { j = JSON.parse(txt || 'null'); } catch (e) { j = null; }
      const p = j && ((j.data && j.data.profile) || j.profile);
      if (p && p.userId) {
        DB.ncmProfile = {
          uid: String(p.userId), nickname: String(p.nickname || '网易云用户').slice(0, 60),
          avatar: M.fixPic(p.avatarUrl || '')
        };
        UI.ncmSyncedAt = Date.now();
        UI.ncmSay = '';
        saveSoon();
        return DB.ncmProfile;
      }
      UI.ncmSay = txt ? 'Cookie 已失效或接口未返回用户资料' : '接口没答上（检查接口地址 / 网络 / 混合内容）';
      return null;
    });
  }
  function refreshDaily(silent) {
    if (!DB.ncmCookie || !ncmBase()) {
      if (!silent) toast('先在设置里填 MUSIC_U 和网易云接口地址');
      return Promise.resolve(false);
    }
    UI.ncmBusy = 'daily';
    if (alive()) render();
    return ncmAsk('/recommend/songs', 14000).then(function (txt) {
      UI.ncmBusy = '';
      const rows = M.parseOwnSongs(txt);
      if (!rows.length) {
        if (!silent) toast('没取到每日推荐（Cookie 或接口地址可能不可用）', 2400);
        if (alive()) render();
        return false;
      }
      DB.ncmDaily = rows.slice(0, 60);
      DB.ncmDailyAt = Date.now();
      saveSoon();
      if (!silent) toast('已更新每日推荐 · ' + rows.length + ' 首', 2000);
      if (alive()) render();
      return true;
    });
  }
  function refreshMyLists(silent) {
    if (!DB.ncmCookie || !ncmBase() || !DB.ncmProfile || !DB.ncmProfile.uid) {
      if (!silent) toast('先保存 Cookie 与接口地址并连接成功');
      return Promise.resolve(false);
    }
    UI.ncmBusy = 'lists';
    if (alive()) render();
    return ncmAsk('/user/playlist?uid=' + encodeURIComponent(DB.ncmProfile.uid) + '&limit=30&offset=0', 14000).then(function (txt) {
      UI.ncmBusy = '';
      const lists = M.parseOwnPlaylists(txt);
      if (!lists.length) {
        if (!silent) toast('没取到我的歌单（接口未答或 Cookie 失效）', 2400);
        if (alive()) render();
        return false;
      }
      DB.ncmLists = lists.slice(0, 40);
      DB.ncmListsAt = Date.now();
      saveSoon();
      if (!silent) toast('已更新我的歌单 · ' + lists.length + ' 本', 2000);
      if (alive()) render();
      return true;
    });
  }
  function addNcmRow(row, silent) {
    if (!row || !/^\d+$/.test(String(row.nid || ''))) return null;
    let t = trackByNid(row.nid);
    if (t) {
      const pic = M.fixPic(row.pic || row.cover || '');
      if (pic && !t.cover) { t.cover = pic; t.origCover = pic; }
      if (row.name && (!t.title || /^网易云音乐-\d+$/.test(t.title))) t.title = row.name;
      if (row.artist && !t.artist) t.artist = row.artist;
      if (row.album && !t.album) t.album = row.album;
      if (row.dur && !t.dur) t.dur = row.dur;
      if (row.kind === 'podcast') { t.kind = 'podcast'; if (row.programId) t.programId = String(row.programId); }
      return t;
    }
    const pic = M.fixPic(row.pic || row.cover || '');
    const nt = normTrack({
      id: 'nc_' + row.nid, source: 'ncm', nid: String(row.nid),
      title: row.name, artist: row.artist || '', album: row.album || '',
      cover: pic, origCover: pic, dur: row.dur || 0, kind: row.kind === 'podcast' ? 'podcast' : '',
      programId: row.programId || '', addedAt: Date.now(), fav: false
    });
    if (!nt) return null;
    DB.tracks.push(nt);
    if (!silent) saveSoon();
    return nt;
  }
  function addUrlTrack(url, title) {
    url = String(url || '').trim();
    if (!/^https?:\/\//i.test(url)) return null;
    const exist = DB.tracks.filter(function (t) { return t.source === 'url' && t.url === url; })[0];
    if (exist) return exist;
    let nm = String(title || '').trim();
    if (!nm) {
      try { nm = decodeURIComponent((url.split('?')[0].split('/').pop() || '').replace(/\.[A-Za-z0-9]{2,6}$/, '')); } catch (e) { nm = ''; }
    }
    const nt = normTrack({
      id: uid('mu'), source: 'url', title: nm || '直链音频', artist: '直链', album: '',
      cover: '', dur: 0, url: url, addedAt: Date.now(), fav: false
    });
    if (!nt) return null;
    DB.tracks.push(nt);
    return nt;
  }
  async function fetchSongRow(id) {
    for (let i = 0; i < M.METING_BASES.length; i++) {
      const txt = await fetchText(M.metingUrl(M.METING_BASES[i], 'song', id), 8000);
      const rows = M.parseMetingList(txt);
      if (rows.length) return rows[0];
    }
    return null;
  }
  async function fetchPlaylistRows(pid) {
    for (let i = 0; i < M.METING_BASES.length; i++) {
      const txt = await fetchText(M.metingUrl(M.METING_BASES[i], 'playlist', pid), 12000);
      const rows = M.parseMetingList(txt);
      if (rows.length) return rows;
    }
    if (DB.ncmCookie && ncmBase()) {
      const txt = await ncmAsk('/playlist/track/all?id=' + encodeURIComponent(pid) + '&limit=1000', 15000);
      const rows = M.parseOwnSongs(txt);
      if (rows.length) return rows;
    }
    return [];
  }
  async function fetchProgramDetail(pid) {
    pid = String(pid || '').trim();
    if (!/^\d+$/.test(pid)) return null;
    if (ncmBase()) {
      const txt = await ncmAsk('/dj/program/detail?id=' + encodeURIComponent(pid), 12000);
      return M.parseProgramDetail(txt);
    }
    /* 未填自建接口时尽力尝试公开 CORS 代理（可能慢或被网络屏蔽） */
    const target = 'https://music.163.com/api/dj/program/detail?id=' + encodeURIComponent(pid);
    const proxies = [
      'https://api.allorigins.win/raw?url=' + encodeURIComponent(target),
      'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(target)
    ];
    return new Promise(function (resolve) {
      let left = proxies.length;
      let done = false;
      proxies.forEach(function (u) {
        fetchText(u, 7000).then(function (txt) {
          if (done) return;
          const row = M.parseProgramDetail(txt);
          if (row) { done = true; resolve(row); return; }
          if (--left === 0) { done = true; resolve(null); }
        }).catch(function () {
          if (done) return;
          if (--left === 0) { done = true; resolve(null); }
        });
      });
    });
  }
  async function fetchRadioPrograms(rid) {
    rid = String(rid || '').trim();
    if (!/^\d+$/.test(rid) || !ncmBase()) return [];
    /* NeteaseCloudMusicApi 这个接口参数名是 rid（不是 radioId）；最多翻几页拿全节目 */
    const out = [];
    const seen = {};
    let offset = 0;
    for (let page = 0; page < 6; page++) {
      const txt = await ncmAsk('/dj/program/byradio?rid=' + encodeURIComponent(rid) + '&limit=100&offset=' + offset, 15000);
      const rows = M.parseRadioPrograms(txt);
      if (!rows.length) break;
      rows.forEach(function (r) { if (!seen[r.nid]) { seen[r.nid] = 1; out.push(r); } });
      if (rows.length < 100 || out.length >= 500) break;
      offset += 100;
    }
    return out;
  }
  /* ---------------- 会员歌曲探测（和 mochi 一样按公开源给的字节数判断） ----------------
     只用 injahow：它对会员 / 付费歌只回 30/45 秒试听（约 480~721KB），整曲 ≥ 800KB；
     qijieya 会给部分会员歌完整版，不能用来判断。HEAD 跟完 302 可跨源读 content-length（CDN 带 ACAO:*）。
     一首一首探太慢，同批 4 发并发；判不出（超时 / 非 2xx / 无长度）回 unknown，不乱删。 */
  const NCM_VIP_MS = 6000;
  const NCM_VIP_RUNS = 4;
  const NCM_OUTER_MS = 5000;
  /* 公开源回 200 但不是音频（会员 / 下架曲常见：直接回 HTML 页且没有 content-length）时，
     再用官方免费外链当 <audio preload=metadata> 试一下：能读到时长为 free；解码失败(code 4)为 vip；
     网络错 / 超时判 unknown（不乱删）。 */
  function probeNcmOuterVip(nid) {
    const url = M.ncmOuterUrl(nid);
    if (!url || typeof Audio === 'undefined') return Promise.resolve('unknown');
    return new Promise(function (resolve) {
      let done = false;
      const a = new Audio();
      const finish = function (res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) {}
        resolve(res);
      };
      const timer = setTimeout(function () { finish('unknown'); }, NCM_OUTER_MS);
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', function () { finish('free'); });
      a.addEventListener('error', function () {
        finish(a.error && a.error.code === 4 ? 'vip' : 'unknown');
      });
      a.src = url;
    });
  }
  function probeNcmVip(nid) {
    const url = M.ncmProbeUrl(nid);
    if (!url) return Promise.resolve('unknown');
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} }, NCM_VIP_MS);
    return fetch(url, { method: 'HEAD', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(timer);
        const st = r ? r.status : 0;
        const ct = (r && r.headers && typeof r.headers.get === 'function') ? String(r.headers.get('content-type') || '') : '';
        const cl = (r && r.headers && typeof r.headers.get === 'function') ? r.headers.get('content-length') : null;
        const res = M.classifyNcmHead(st, cl == null ? null : Number(cl));
        if (res === 'unknown' && (st === 200 || st === 206) && ct && !/audio/i.test(ct)) return probeNcmOuterVip(nid);
        return res;
      })
      .catch(function () { clearTimeout(timer); return 'unknown'; });
  }
  function scanNcmVip(nids, onProgress) {
    const uniq = [], seen = {};
    (nids || []).forEach(function (id) {
      id = String(id == null ? '' : id).trim();
      if (!/^\d+$/.test(id) || seen[id]) return;
      seen[id] = 1; uniq.push(id);
    });
    const map = {};
    if (!uniq.length) return Promise.resolve(map);
    return new Promise(function (resolve) {
      let next = 0, live = 0, done = 0;
      const finish = function (nid, res) {
        map[nid] = res || 'unknown';
        live--; done++;
        if (typeof onProgress === 'function') { try { onProgress(done, uniq.length); } catch (e) {} }
        step();
      };
      const step = function () {
        if (next < uniq.length) {
          const nid = uniq[next++];
          live++;
          probeNcmVip(nid).then(function (r) { finish(nid, r); }, function () { finish(nid, 'unknown'); });
          return;
        }
        if (!live) resolve(map);
      };
      for (let i = 0; i < Math.min(NCM_VIP_RUNS, uniq.length); i++) step();
    });
  }
  async function filterVipRows(rows, dropVip, label) {
    if (!dropVip || !rows.length) return { keep: rows.slice(), dropped: 0, unknown: 0, vipMap: {} };
    let lastSay = 0;
    const map = await scanNcmVip(rows.map(function (r) { return r && r.nid; }), function (done, total) {
      if (total < 5) return;
      const now = Date.now();
      if (done < total && now - lastSay < 450) return;
      lastSay = now;
      toast((label || '正在检测会员歌曲') + ' · ' + done + '/' + total, 1400);
    });
    const keep = [], vipMap = {};
    let dropped = 0, unknown = 0;
    rows.forEach(function (r) {
      const nid = String(r && r.nid || '');
      if (map[nid] === 'vip') { vipMap[nid] = 1; dropped++; }
      else {
        if (map[nid] === 'unknown') unknown++;
        keep.push(r);
      }
    });
    return { keep: keep, dropped: dropped, unknown: unknown, vipMap: vipMap };
  }
  async function importSongsByIds(ids, opts) {
    const dropVip = !!(opts && opts.dropVip);
    const need = [];
    const seen = {};
    (ids || []).forEach(function (id) {
      id = String(id || '');
      if (!/^\d+$/.test(id) || seen[id]) return;
      seen[id] = 1;
      if (!trackByNid(id)) need.push(id);
    });
    if (!need.length) { toast('这些歌已经在曲库里了'); return 0; }
    if (UI.ncmImporting) { toast('正在导入，稍等一下'); return 0; }
    UI.ncmImporting = true;
    let done = 0, dropped = 0, target = need;
    try {
      if (dropVip) {
        const res = await filterVipRows(need.map(function (id) { return { nid: id }; }), true, '正在检测会员歌曲');
        target = res.keep.map(function (r) { return r.nid; });
        dropped = res.dropped;
        if (!target.length) {
          toast('这 ' + dropped + ' 首是会员 / 无法免费播放的歌曲，已移除', 2600);
          return 0;
        }
      }
      if (target.length > 4) toast('正在导入 ' + target.length + ' 首网易云歌曲…', 2600);
      for (let i = 0; i < target.length; i += 4) {
        const chunk = target.slice(i, i + 4);
        await Promise.all(chunk.map(async function (id) {
          let row = await fetchSongRow(id);
          if (!row) row = { nid: id, name: '网易云音乐-' + id, artist: '', album: '', pic: '' };
          addNcmRow(row, true);
        }));
        done += chunk.length;
        if (target.length > 4 && alive() && UI.modal && UI.modal.type === 'add') {
          const st = UI.root.querySelector('#mu-add-progress');
          if (st) st.textContent = '正在导入 ' + done + ' / ' + target.length + ' 首…';
        }
      }
      saveDb();
      toast('已导入 ' + done + ' 首网易云歌曲' + (dropped ? ' · 已移除 ' + dropped + ' 首会员音乐' : ''), dropped ? 2800 : 2200);
      return done;
    } finally {
      UI.ncmImporting = false;
      if (alive()) render();
    }
  }
  async function importPlaylistById(pid, name, opts) {
    pid = String(pid || '').trim();
    if (!/^\d+$/.test(pid)) { toast('歌单 ID 不正确'); return; }
    if (UI.plImporting) { toast('正在导入歌单，稍等一下'); return; }
    const dropVip = !!(opts && opts.dropVip);
    UI.plImporting = true;
    toast('正在导入歌单…', 1800);
    if (alive()) render();
    try {
      const rowsAll = await fetchPlaylistRows(pid);
      if (!rowsAll.length) { toast('没取到歌单：可能不公开、接口繁忙或网络受限', 2600); return; }
      const pname = (String(name || '').trim() || ('网易云歌单 ' + pid)).slice(0, 24);
      let dropped = 0, unknown = 0, vipMap = {};
      if (dropVip) {
        const fresh = rowsAll.filter(function (r) { return r && r.nid && !trackByNid(r.nid); });
        const res = await filterVipRows(fresh, true, '正在检测会员歌曲');
        dropped = res.dropped;
        unknown = res.unknown;
        vipMap = res.vipMap;
      }
      const rows = rowsAll.filter(function (r) { return !(r && vipMap[String(r.nid)]); });
      if (!rows.length && dropped) {
        toast('《' + pname + '》里的歌都是会员 / 无法免费播放，已移除 ' + dropped + ' 首', 3000);
        return;
      }
      const ids = [];
      const seen = {};
      rows.forEach(function (row) {
        const t = addNcmRow(row, true);
        if (t && !seen[t.id]) { seen[t.id] = 1; ids.push(t.id); }
      });
      let pl = DB.playlists.filter(function (p) { return p.name === pname; })[0];
      if (!pl) {
        pl = { id: uid('mp'), name: pname, trackIds: [], createdAt: Date.now() };
        DB.playlists.push(pl);
      }
      ids.forEach(function (tid) { if (pl.trackIds.indexOf(tid) < 0) pl.trackIds.push(tid); });
      saveDb();
      toast('已导入《' + pname + '》· ' + ids.length + ' 首' + (dropped ? ' · 已移除 ' + dropped + ' 首会员音乐' : '') + (unknown ? ' · ' + unknown + ' 首未能确认' : ''), (dropped || unknown) ? 3000 : 2400);
      if (alive()) { UI.tab = 'lib'; UI.libSeg = 'pl'; UI.plId = pl.id; render({ scroll: 0 }); }
    } finally {
      UI.plImporting = false;
      if (alive()) render();
    }
  }
  async function importInputText(text, opts) {
    opts = opts || {};
    const dropVip = !!opts.dropVip;
    const raw = String(text == null ? '' : text).trim();
    if (!raw) { toast('先粘贴歌曲 ID、链接或歌单链接'); return; }
    const info = M.extractNcmInput(raw);
    if (info.shorts.length && !info.songs.length && !info.playlists.length && !info.urls.length) {
      toast('短链请先在浏览器打开，复制完整 music.163.com 链接再粘贴', 3200);
      return;
    }
    let doneAny = false;
    for (let i = 0; i < info.playlists.length; i++) {
      doneAny = true;
      await importPlaylistById(info.playlists[i], '', { dropVip: dropVip });
    }
    if (info.songs.length) { doneAny = true; await importSongsByIds(info.songs, { dropVip: dropVip }); }
    if (info.programs && info.programs.length) {
      doneAny = true;
      let okP = 0, failP = 0, dropP = 0, lastName = '';
      const progRows = [];
      for (let i = 0; i < info.programs.length; i++) {
        const row = await fetchProgramDetail(info.programs[i]);
        if (row) progRows.push(row);
        else failP++;
      }
      const pf = await filterVipRows(progRows, dropVip, '正在检测会员歌曲');
      dropP = pf.dropped;
      pf.keep.forEach(function (row) { addNcmRow(row, true); okP++; lastName = row.name || ''; });
      saveDb();
      if (okP) toast('已导入 ' + okP + ' 个播客节目' + (lastName ? '：《' + lastName + '》' : '') + (dropP ? ' · 已移除 ' + dropP + ' 首会员音乐' : ''), 2600);
      else if (dropP) toast('这 ' + dropP + ' 个播客节目是会员 / 无法免费播放，已移除', 2600);
      if (failP) {
        if (!ncmBase()) toast('播客详情需要先在【设置】里填 NeteaseCloudMusicApi 接口地址与 MUSIC_U', 4200);
        else if (!DB.ncmCookie) toast('播客详情接口需要登录：先在【设置】里填 MUSIC_U Cookie', 4200);
        else toast('有 ' + failP + ' 个播客没取到节目详情：检查接口地址 / Cookie 是否有效', 3600);
      }
      if (alive()) render();
    }
    if (info.radios && info.radios.length) {
      doneAny = true;
      let rOk = 0, rFail = 0, rDrop = 0;
      for (let i = 0; i < info.radios.length; i++) {
        const rid = info.radios[i];
        const rowsAll = await fetchRadioPrograms(rid);
        if (!rowsAll.length) { rFail++; continue; }
        const rf = await filterVipRows(rowsAll, dropVip, '正在检测会员歌曲');
        rDrop += rf.dropped;
        const rows = rf.keep;
        if (!rows.length) continue;
        const ids = [];
        const seenIds = {};
        rows.forEach(function (row) {
          const t = addNcmRow(row, true);
          if (t && !seenIds[t.id]) { seenIds[t.id] = 1; ids.push(t.id); }
        });
        if (!ids.length) { rFail++; continue; }
        const pname = (String(rows[0].album || '').trim() || ('网易云播客 ' + rid)).slice(0, 24);
        let pl = DB.playlists.filter(function (x) { return x.name === pname; })[0];
        if (!pl) { pl = { id: uid('mp'), name: pname, trackIds: [], createdAt: Date.now() }; DB.playlists.push(pl); }
        ids.forEach(function (tid) { if (pl.trackIds.indexOf(tid) < 0) pl.trackIds.push(tid); });
        rOk++;
      }
      saveDb();
      const rBits = [];
      if (rOk) rBits.push('已导入 ' + rOk + ' 个网易云电台 / 播客歌单');
      if (rDrop) rBits.push('已移除 ' + rDrop + ' 首会员音乐');
      if (rBits.length) toast(rBits.join(' · '), 2600);
      if (rFail) {
        if (!ncmBase()) toast('电台节目列表需要先在【设置】里填 NeteaseCloudMusicApi 接口地址与 MUSIC_U（官方接口不允许网页跨域直接读取）', 4600);
        else if (!DB.ncmCookie) toast('电台节目列表需要登录：先在【设置】里填 MUSIC_U Cookie', 4200);
        else toast('有 ' + rFail + ' 个电台没取到节目列表：检查接口地址是否可用 / Cookie 是否有效 / 电台是否私密', 4000);
      }
      if (alive()) render();
    }
    if (info.urls.length) {
      doneAny = true;
      info.urls.forEach(function (u) { addUrlTrack(u, ''); });
      saveDb();
      toast('已添加 ' + info.urls.length + ' 条音频直链', 2000);
      if (alive()) render();
    }
    if (!doneAny) toast('没认出网易云歌曲 ID / 链接 / 播客链接，检查一下再试', 2400);
  }
  function launchSearch(q) {
    q = String(q || '').trim();
    if (!q) { toast('输入歌名或歌手'); return; }
    UI.searchInput = q;
    UI.search = q;
    UI.searchRows = [];
    UI.searchBusy = true;
    UI.searchDone = false;
    UI.searchSay = '正在搜索…';
    UI.searchToken++;
    const token = UI.searchToken;
    if (DB.searchHist[0] !== q) {
      DB.searchHist = [q].concat(DB.searchHist.filter(function (x) { return x !== q; })).slice(0, 10);
      saveSoon();
    }
    if (alive()) render();
    const tasks = [];
    if (ncmBase() && DB.ncmCookie) {
      tasks.push(ncmAsk('/search?keywords=' + encodeURIComponent(q) + '&limit=50&type=1', 9000).then(function (txt) { return M.parseOwnSongs(txt); }));
    }
    tasks.push(fetchText(M.SEARCH_VKEYS + '?word=' + encodeURIComponent(q) + '&num=50', SEARCH_MS).then(function (txt) { return M.parseVkeysSearch(txt); }));
    tasks.push(fetchText(M.SEARCH_METO + '?server=netease&type=search&id=' + encodeURIComponent(q), SEARCH_MS).then(function (txt) { return M.parseMetoSearch(txt); }));
    tasks.push(fetchText(M.metingUrl(M.METING_BASES[0], 'search', q), SEARCH_MS).then(function (txt) { return M.parseMetingList(txt); }));
    let pending = tasks.length;
    let got = false;
    tasks.forEach(function (p) {
      p.then(function (rows) {
        if (token !== UI.searchToken) return;
        if (rows && rows.length) {
          got = true;
          UI.searchBusy = false;
          const seen = {};
          UI.searchRows.forEach(function (r) { seen[r.nid] = 1; });
          rows.forEach(function (r) {
            if (!r || !r.nid || seen[r.nid]) return;
            seen[r.nid] = 1;
            UI.searchRows.push(r);
          });
          UI.searchSay = '共找到 ' + UI.searchRows.length + ' 首';
          renderFindResults();
        }
        if (--pending === 0) {
          UI.searchBusy = false;
          UI.searchDone = true;
          UI.searchSay = got ? ('共找到 ' + UI.searchRows.length + ' 首') : '没搜到相关歌曲（接口可能繁忙，换个关键词试试）';
          renderFindResults();
        }
      }).catch(function () {
        if (token !== UI.searchToken) return;
        if (--pending === 0) {
          UI.searchBusy = false;
          UI.searchDone = true;
          UI.searchSay = got ? ('共找到 ' + UI.searchRows.length + ' 首') : '搜索失败，过一会儿再试';
          renderFindResults();
        }
      });
    });
  }
  function findRowByNid(nid) {
    const id = String(nid || '');
    let r = UI.searchRows.filter(function (x) { return x.nid === id; })[0];
    if (r) return r;
    r = DB.ncmDaily.filter(function (x) { return x.nid === id; })[0];
    return r || null;
  }

  /* ---------------- 歌词 ---------------- */
  function lyricOverride(track) {
    if (!track || !track.lrc || !String(track.lrc).trim()) return null;
    if (M.isBadLyricPayload && M.isBadLyricPayload(track.lrc)) return null;
    return M.parseLrc(track.lrc);
  }
  function lyricInfo(track) {
    if (!track) return { state: 'none', lines: [], synced: false };
    if (track.kind === 'podcast') return { state: 'podcast', lines: [], synced: false };
    const ov = lyricOverride(track);
    if (ov) return { state: 'ready', lines: ov.lines, synced: ov.synced };
    const cached = UI.lyricCache[track.id];
    if (cached) return { state: 'ready', lines: cached.lines, synced: cached.synced };
    if (track.source !== 'ncm') return { state: 'none', lines: [], synced: false };
    return { state: UI.lyricState[track.id] || 'idle', lines: [], synced: false };
  }
  /* 私信顶部「一起听」卡片用的当前歌词行 / 下一行 */
  function dmTogetherLyrics(track, cur) {
    if (!track) return { cur: '共享一副耳机，从一首歌开始', next: '' };
    if (track.kind === 'podcast') return { cur: '播客节目 · 一起听就好', next: '' };
    const info = lyricInfo(track);
    if (info.state === 'ready' && info.lines && info.lines.length) {
      let idx = -1;
      if (info.synced) idx = M.lyricAt(info.lines, cur);
      else {
        const dur = effectiveDur(track);
        idx = dur > 0 ? Math.min(info.lines.length - 1, Math.max(0, Math.floor(cur / dur * info.lines.length))) : 0;
      }
      const curLine = idx >= 0 ? info.lines[idx] : null;
      const nextLine = idx >= 0 ? info.lines[idx + 1] : info.lines[0];
      return {
        cur: (curLine && curLine.text) || '♪',
        next: (nextLine && nextLine.text) || ''
      };
    }
    if (info.state === 'loading' || info.state === 'idle') return { cur: '歌词加载中…', next: '' };
    if (info.state === 'none') return { cur: '这首歌没有歌词 · 一起听就好', next: '' };
    return { cur: '暂无歌词 · 一起听就好', next: '' };
  }
  function ensureLyrics(track, force) {
    if (!track || track.kind === 'podcast' || track.source !== 'ncm' || !track.nid) return Promise.resolve(lyricInfo(track));
    const key = track.id;
    if (!force) {
      if (lyricOverride(track)) return Promise.resolve(lyricInfo(track));
      if (UI.lyricCache[key]) return Promise.resolve(UI.lyricCache[key]);
      if (UI.lyricPromises[key]) return UI.lyricPromises[key];
    } else {
      delete UI.lyricState[key];
      delete UI.lyricPromises[key];
    }
    UI.lyricState[key] = 'loading';
    const seq = (UI.lyricSeq[key] = (UI.lyricSeq[key] || 0) + 1);
    const urls = M.METING_BASES.map(function (b) { return M.metingUrl(b, 'lrc', track.nid); });
    const p = new Promise(function (resolve) {
      let settled = false;
      let left = urls.length;
      const finish = function (parsed) {
        if (settled) return;
        settled = true;
        if (UI.lyricSeq[key] !== seq) { resolve(parsed || { synced: false, lines: [] }); return; }
        delete UI.lyricPromises[key];
        if (parsed && parsed.lines && parsed.lines.length) {
          UI.lyricCache[key] = parsed;
          delete UI.lyricState[key];
          const keys = Object.keys(UI.lyricCache);
          if (keys.length > 16) delete UI.lyricCache[keys[0]];
        } else {
          UI.lyricState[key] = 'fail';
        }
        if (DB && DB.currentId === key && alive()) render();
        resolve(parsed && parsed.lines && parsed.lines.length ? parsed : { synced: false, lines: [] });
      };
      const tryOwnApi = function () {
        if (!ncmHasApi()) { finish(null); return; }
        ncmAsk('/lyric?id=' + encodeURIComponent(track.nid), 9000).then(function (txt) {
          if (settled) return;
          const parsed = M.parseLyricResponse ? M.parseLyricResponse(txt || '') : null;
          if (parsed && parsed.lines && parsed.lines.length) finish(parsed);
          else finish(null);
        }).catch(function () { finish(null); });
      };
      if (!left) { tryOwnApi(); return; }
      urls.forEach(function (u) {
        fetchText(u, LRC_MS).then(function (txt) {
          if (settled) return;
          /* 限流 JSON / 错误页 / 乱码直接判失败，继续等另一个源，不缓存脏数据 */
          const parsed = M.parseLyricResponse ? M.parseLyricResponse(txt || '') : M.parseLrc(txt || '');
          const ok = parsed && parsed.lines && parsed.lines.length > 0;
          if (ok) finish(parsed);
          else if (--left === 0) tryOwnApi();
        });
      });
    });
    UI.lyricPromises[key] = p;
    return p;
  }

  /* ---------------- 后台播放 / 系统媒体控制 ---------------- */
  let msBound = false;
  function msApi() {
    try { return (typeof navigator !== 'undefined' && 'mediaSession' in navigator) ? navigator.mediaSession : null; } catch (e) { return null; }
  }
  function msArtwork(track) {
    const cover = coverSrcOf(track) || '';
    if (!cover) return [];
    if (/^data:image\/svg/i.test(cover)) {
      try {
        const svg = decodeURIComponent(cover.split(',')[1] || '');
        return [{ src: 'data:image/svg+xml,' + encodeURIComponent(svg), sizes: '300x300', type: 'image/svg+xml' }];
      } catch (e) { return []; }
    }
    let type = 'image/jpeg';
    const m = /^data:image\/([a-z0-9.+-]+)/i.exec(cover);
    if (m) type = 'image/' + m[1].replace(/^jpg$/i, 'jpeg').toLowerCase();
    else if (/\.png(?:$|\?)/i.test(cover)) type = 'image/png';
    else if (/\.webp(?:$|\?)/i.test(cover)) type = 'image/webp';
    return [{ src: cover, sizes: '512x512', type: type }];
  }
  function syncMediaSession(track) {
    const ms = msApi();
    if (!ms) return;
    try {
      if (!track) {
        ms.metadata = null;
        ms.playbackState = 'none';
        return;
      }
      const meta = {
        title: String(track.title || '未命名'),
        artist: String(track.artist || 'yanio 音乐'),
        album: String(track.album || 'yanio 音乐')
      };
      const art = msArtwork(track);
      if (art.length) meta.artwork = art;
      const MM = (typeof window !== 'undefined' && window.MediaMetadata) || null;
      ms.metadata = MM ? new MM(meta) : meta;
      ms.playbackState = isPlaying() ? 'playing' : 'paused';
      updateMediaPosition(true);
    } catch (e) {}
  }
  function syncMediaSessionState() {
    const ms = msApi();
    if (!ms) return;
    try { ms.playbackState = isPlaying() ? 'playing' : 'paused'; } catch (e) {}
    updateMediaPosition(true);
  }
  function updateMediaPosition(force) {
    const ms = msApi();
    if (!ms || typeof ms.setPositionState !== 'function') return;
    const now = Date.now();
    if (!force && now - (UI.lastMsPosAt || 0) < 900) return;
    const t = currentTrack();
    const dur = effectiveDur(t);
    if (!t || !(dur > 0)) return;
    let pos = waveformTime();
    if (!isFinite(pos) || pos < 0) pos = 0;
    if (pos > dur - 0.1) pos = Math.max(0, dur - 0.1);
    UI.lastMsPosAt = now;
    try { ms.setPositionState({ duration: dur, playbackRate: 1, position: pos }); } catch (e) {}
  }
  function initMediaSession() {
    if (msBound) return;
    const ms = msApi();
    if (!ms || typeof ms.setActionHandler !== 'function') { msBound = true; return; }
    msBound = true;
    const set = function (act, fn) { try { ms.setActionHandler(act, fn); } catch (e) {} };
    set('play', function () { if (!isPlaying()) togglePlay(); });
    set('pause', function () { if (isPlaying()) togglePlay(); });
    set('previoustrack', function () { playPrev(); });
    set('nexttrack', function () { clearPauseTimer(); playNext(true); });
    set('seekto', function (d) { if (d && typeof d.seekTime === 'number') seekTo(d.seekTime); });
    set('seekbackward', function (d) { seekTo(waveformTime() - ((d && d.seekOffset) || 10)); });
    set('seekforward', function (d) { seekTo(waveformTime() + ((d && d.seekOffset) || 10)); });
    set('stop', function () { if (isPlaying()) togglePlay(); });
  }
  function clearMediaSession() {
    const ms = msApi();
    if (!ms) return;
    try { ms.metadata = null; ms.playbackState = 'none'; } catch (e) {}
  }

  /* 桌面音乐小组件（第二页）通过这里读取播放状态 / 控制播放；
     不打开音乐面板也能工作，播放事件用 throttled 自定义事件通知桌面刷新。 */
  let widgetTimer = 0;
  function notifyWidget(now) {
    if (now) {
      if (widgetTimer) { clearTimeout(widgetTimer); widgetTimer = 0; }
      try { window.dispatchEvent(new CustomEvent('yanio:music')); } catch (e) {}
      return;
    }
    if (widgetTimer) return;
    widgetTimer = setTimeout(function () {
      widgetTimer = 0;
      try { window.dispatchEvent(new CustomEvent('yanio:music')); } catch (e) {}
    }, 250);
  }

  /* ---------------- 音频引擎 ---------------- */
  function ensureAudio() {
    if (audioEl) return audioEl;
    audioEl = new Audio();
    audioEl.preload = 'auto';
    audioEl.setAttribute('playsinline', '');
    initMediaSession();
    audioEl.addEventListener('loadedmetadata', function () {
      const t = currentTrack();
      const d = Number(audioEl.duration);
      if (t && isFinite(d) && d > 0 && Math.abs((Number(t.dur) || 0) - d) > 0.8) {
        t.dur = Math.round(d * 10) / 10;
        saveSoon();
      }
      if (UI.pendingSeek > 0) {
        try { audioEl.currentTime = Math.min(UI.pendingSeek, isFinite(d) ? Math.max(0, d - 0.2) : UI.pendingSeek); } catch (e) {}
        UI.pendingSeek = 0;
      }
      updateMediaPosition(true);
      paintProgress();
      notifyWidget(true);
    });
    audioEl.addEventListener('timeupdate', function () {
      if (!DB) return;
      const t = audioEl.currentTime;
      if (isFinite(t)) DB.currentTime = t;
      if (alive() && !UI.progressRaf) paintProgress();
      updateMediaPosition(false);
      notifyWidget(false);
      if (!alive() && Date.now() - (UI.bgSaveAt || 0) > 5000) {
        UI.bgSaveAt = Date.now();
        if (!saveTimeOnly()) saveSoon();
      }
    });
    audioEl.addEventListener('play', function () {
      if (DB && audioEl.dataset.tid === DB.currentId) UI.playing = true;
      startProgressLoop();
      syncMediaSessionState();
      paintPlayState();
      notifyWidget(true);
    });
    audioEl.addEventListener('pause', function () {
      if (DB && audioEl.dataset.tid === DB.currentId) UI.playing = false;
      if (DB && audioEl.currentTime && isFinite(audioEl.currentTime)) DB.currentTime = audioEl.currentTime;
      stopProgressLoop();
      saveSoon();
      syncMediaSessionState();
      paintPlayState();
      paintProgress();
      notifyWidget(true);
    });
    audioEl.addEventListener('ended', function () {
      if (DB && audioEl.dataset.tid === DB.currentId) UI.playing = false;
      stopProgressLoop();
      syncMediaSessionState();
      paintPlayState();
      notifyWidget(true);
      onTrackEnded();
    });
    audioEl.addEventListener('error', function () {
      if (!DB || !audioEl.dataset.tid || audioEl.dataset.tid !== DB.currentId) return;
      const t = currentTrack();
      if (t) tryNextSource(t, UI.token);
    });
    return audioEl;
  }
  function isPlaying() {
    return !!(audioEl && !audioEl.paused && !audioEl.ended && DB && audioEl.dataset.tid === DB.currentId && audioEl.getAttribute('src'));
  }
  async function resolveStreamList(track) {
    if (!track) return [];
    if (track.source === 'ncm' && track.nid) {
      /* 填了自己的接口与 Cookie：先取账号权益内的完整地址（VIP 完整音频，非 VIP 试听被过滤），
         接口失败 / 未登录自动回退官方免费外链；外链同时留作下一兜底 */
      const outer = M.ncmOuterUrl(track.nid);
      let apiUrl = '';
      if (ncmHasApi()) {
        try { apiUrl = await fetchNcmStreamUrl(track); } catch (e) { apiUrl = ''; }
      }
      const list = [];
      if (apiUrl) list.push(apiUrl);
      if (outer && list.indexOf(outer) < 0) list.push(outer);
      return list;
    }
    if (track.source === 'url' && track.url) return [track.url];
    if (track.source === 'local') {
      if (UI.trackUrls[track.id]) return [UI.trackUrls[track.id]];
      const blob = await idbGet(STORE_AUDIO, track.id);
      if (!blob) return [];
      const url = URL.createObjectURL(blob);
      UI.trackUrls[track.id] = url;
      return [url];
    }
    return [];
  }
  function clearPauseTimer() {
    if (UI.pauseTimer) { clearTimeout(UI.pauseTimer); UI.pauseTimer = 0; }
  }
  function recordHistory(track, source) {
    if (!track || !DB) return;
    DB.history.unshift({ id: uid('mh'), trackId: track.id, title: track.title, at: Date.now(), source: source || 'play' });
    if (DB.history.length > MAX_HISTORY) DB.history = DB.history.slice(0, MAX_HISTORY);
    track.plays = Math.max(0, Math.trunc(Number(track.plays) || 0)) + 1;
    track.lastPlayAt = Date.now();
  }
  function ensureQueueFor(track, opts) {
    if (!DB || !track) return;
    if (opts && opts.keepQueue) {
      if (DB.queue.indexOf(track.id) < 0) DB.queue.push(track.id);
      if (typeof opts.queueIndex === 'number' && opts.queueIndex >= 0 && opts.queueIndex < DB.queue.length) DB.qi = opts.queueIndex;
      if (DB.queue[DB.qi] !== track.id) DB.qi = Math.max(0, DB.queue.indexOf(track.id));
      return;
    }
    if (!DB.queue.length) { DB.queue = [track.id]; DB.qi = 0; return; }
    if (DB.queue.indexOf(track.id) < 0) DB.queue.splice(Math.min(DB.qi + 1, DB.queue.length), 0, track.id);
    DB.qi = DB.queue.indexOf(track.id);
    if (DB.qi < 0) DB.qi = 0;
  }
  function audioFailToast(track) {
    if (track && track.source === 'ncm') {
      if (ncmHasApi()) toast('这首歌没取到完整播放地址（检查接口地址、MUSIC_U 与网易云会员是否有效）', 3600);
      else toast('这首歌暂无免费播放源（会员曲可先在设置里填网易云接口与 MUSIC_U 再用自己账号播放）', 3600);
    } else toast('播放失败，换一首试试', 2600);
  }
  function loadAndPlay(token, track, startAt) {
    const audio = ensureAudio();
    if (UI.srcIdx < 0 || UI.srcIdx >= UI.srcList.length) {
      UI.loading = false; UI.playing = false;
      if (alive()) { render(); paintPlayState(); }
      audioFailToast(track);
      notifyWidget(true);
      return;
    }
    const url = UI.srcList[UI.srcIdx];
    audio.dataset.tid = track.id;
    audio.src = url;
    audio.volume = M.clamp(Number(DB.volume) / 100, 0, 1);
    syncMediaSession(track);
    UI.pendingSeek = startAt || 0;
    if (!startAt) { try { audio.currentTime = 0; } catch (e) {} }
    try { audio.load(); } catch (e) {}
    let pr;
    try { pr = audio.play(); } catch (e) { pr = null; handlePlayFail(e, track, token); return; }
    if (pr && typeof pr.then === 'function') {
      pr.then(function () {
        if (token !== UI.token) return;
        UI.loading = false;
        UI.playing = true;
        UI.fallbackBusy = false;
        const opts = UI.playOpts || {};
        if (!opts.resume) {
          recordHistory(track, DB.together ? 'together' : 'play');
          saveSoon();
          onTrackStarted(track);
        }
        if (alive()) { paintPlayState(); paintProgress(); if (UI.tab === 'play') render(); }
        notifyWidget(true);
      }, function (err) {
        if (token !== UI.token) return;
        handlePlayFail(err, track, token);
      });
    } else if (token === UI.token) {
      UI.loading = false; UI.playing = true;
      const opts = UI.playOpts || {};
      if (!opts.resume) { recordHistory(track, DB.together ? 'together' : 'play'); onTrackStarted(track); }
      startProgressLoop();
      if (alive()) { paintPlayState(); paintProgress(); }
      notifyWidget(true);
    }
  }
  function handlePlayFail(err, track, token) {
    if (token !== UI.token || !DB) return;
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError') {
      UI.loading = false; UI.playing = false;
      UI.fallbackBusy = false;
      if (alive()) { paintPlayState(); render(); }
      toast('点一下播放键继续');
      notifyWidget(true);
      return;
    }
    if (name === 'AbortError') return;
    tryNextSource(track, token);
  }
  async function tryNextSource(track, token) {
    if (token !== UI.token || UI.fallbackBusy || !DB) return;
    UI.fallbackBusy = true;
    try {
      const failedUrl = UI.srcList[UI.srcIdx] || '';
      const outer = track && track.source === 'ncm' ? M.ncmOuterUrl(track.nid) : '';
      const failedFromApi = !!failedUrl && failedUrl !== outer;
      if (track && track.source === 'ncm' && track.nid) ncmCacheClear(track.nid);
      /* 接口给的地址过期 / CDN 报错：先清缓存重取一次新地址，再退官方外链 */
      if (failedFromApi && !UI.apiRetried && ncmHasApi()) {
        UI.apiRetried = true;
        const fresh = await fetchNcmStreamUrl(track);
        if (token !== UI.token) return;
        if (fresh && fresh !== failedUrl) {
          UI.srcList = [fresh];
          UI.srcTid = track.id;
          if (outer && outer !== fresh) UI.srcList.push(outer);
          UI.srcIdx = 0;
          UI.fallbackBusy = false;
          loadAndPlay(token, track, UI.pendingSeek || 0);
          return;
        }
      }
      if (UI.srcIdx + 1 < UI.srcList.length) {
        UI.srcIdx++;
        UI.fallbackBusy = false;
        loadAndPlay(token, track, UI.pendingSeek || 0);
        return;
      }
      UI.loading = false;
      UI.playing = false;
      if (alive()) { render(); paintPlayState(); }
      audioFailToast(track);
      notifyWidget(true);
    } finally {
      UI.fallbackBusy = false;
    }
  }
  async function playTrack(id, opts) {
    const track = trackById(id);
    if (!track) { toast('找不到这首歌'); return; }
    opts = opts || {};
    clearPauseTimer();
    const audio = ensureAudio();
    /* 切歌同一拍内立刻停旧音频：标题切过去声音必须跟上，不给「歌名是新歌、耳朵还是旧歌」的窗口
       （此前只在 await 接口后才换 src，接口慢 / 不通的设备上旧歌会一直响到超时） */
    if (!audio.paused) { try { audio.pause(); } catch (e) {} }
    UI.token++;
    const token = UI.token;
    UI.loading = true;
    UI.fallbackBusy = false;
    UI.apiRetried = false;
    UI.srcList = [];
    UI.srcTid = '';
    UI.srcIdx = 0;
    UI.playOpts = opts;
    if (opts.queueIds && opts.queueIds.length) {
      const q = [], seen = {};
      opts.queueIds.forEach(function (tid) { if (tid && trackById(tid) && !seen[tid]) { seen[tid] = 1; q.push(tid); } });
      if (!seen[track.id]) q.unshift(track.id);
      DB.queue = q;
      DB.qi = Math.max(0, q.indexOf(track.id));
    } else {
      ensureQueueFor(track, opts);
    }
    DB.currentId = track.id;
    const startAt = Math.max(0, Number(opts.at) || 0);
    if (!opts.resume && !opts.keepTime) DB.currentTime = startAt;
    saveSoon();
    if (alive()) render();
    notifyWidget(true);
    /* 直链 / 未填接口的网易云外链：在点击手势的同一拍里直接起播，避免异步后丢失自动播放权限 */
    const fastUrl = (track.source === 'url' && track.url)
      ? track.url
      : ((track.source === 'ncm' && track.nid && !ncmHasApi()) ? M.ncmOuterUrl(track.nid) : '');
    if (fastUrl) {
      UI.srcList = [fastUrl];
      UI.srcTid = track.id;
      UI.srcIdx = 0;
      loadAndPlay(token, track, startAt);
      if (track.source === 'ncm') ensureLyrics(track).then(function () { if (token !== UI.token) return; });
      return;
    }
    try {
      const urls = await resolveStreamList(track);
      if (token !== UI.token) return;
      if (!urls.length) {
        UI.loading = false; UI.playing = false;
        if (alive()) { render(); paintPlayState(); }
        toast(track.source === 'local' ? '找不到本机音频文件，可能已被清理' : '没有可用的播放地址');
        notifyWidget(true);
        return;
      }
      UI.srcList = urls;
      UI.srcTid = track.id;
      UI.srcIdx = 0;
      loadAndPlay(token, track, startAt);
      if (track.source === 'ncm') ensureLyrics(track).then(function () { if (token !== UI.token) return; });
    } catch (e) {
      if (token !== UI.token) return;
      UI.loading = false; UI.playing = false;
      if (alive()) { render(); paintPlayState(); }
      toast('播放失败，换一首试试');
      notifyWidget(true);
    }
  }
  function togglePlay() {
    if (!DB) return;
    clearPauseTimer();
    const t = currentTrack();
    if (!t) {
      if (DB.tracks.length) {
        const first = DB.tracks[0];
        playTrack(first.id, { queueIds: DB.tracks.map(function (x) { return x.id; }) });
      } else { UI.tab = 'find'; render({ scroll: 0 }); toast('先搜一首歌吧'); }
      return;
    }
    const audio = ensureAudio();
    if (audio.dataset.tid === t.id && audio.getAttribute('src')) {
      if (audio.paused) {
        if (audio.ended) { try { audio.currentTime = 0; } catch (e) {} }
        audio.play().then(function () { UI.playing = true; UI.loading = false; paintPlayState(); notifyWidget(true); }, function (err) {
          if (err && err.name === 'NotAllowedError') toast('点一下播放键继续');
          else { UI.fallbackBusy = false; /* 只复用仍属于当前这首歌的地址列表，旧歌的列表不能配新歌标题 */ if (UI.srcTid === t.id && UI.srcIdx < UI.srcList.length) { UI.srcIdx = 0; loadAndPlay(UI.token, t, Number(DB.currentTime) || 0); } else playTrack(t.id, { at: Number(DB.currentTime) || 0, resume: true, keepTime: true, keepQueue: true }); }
          notifyWidget(true);
        });
      } else {
        audio.pause();
      }
    } else {
      playTrack(t.id, { at: Number(DB.currentTime) || 0, resume: true, keepTime: true, keepQueue: true });
    }
  }
  function playNext(manual) {
    if (!DB) return;
    clearPauseTimer();
    const q = DB.queue.filter(function (id) { return trackById(id); });
    if (!q.length) {
      if (DB.tracks.length) playTrack(DB.tracks[0].id, { queueIds: DB.tracks.map(function (x) { return x.id; }) });
      return;
    }
    DB.queue = q;
    let cur = q.indexOf(DB.currentId);
    if (cur < 0) cur = Math.max(0, Math.min(q.length - 1, DB.qi));
    const idx = M.nextIndex(DB.mode, q.length, cur, false, Math.random);
    if (idx < 0) return;
    DB.qi = idx;
    playTrack(q[idx], { keepQueue: true, queueIndex: idx });
  }
  function playPrev() {
    if (!DB) return;
    clearPauseTimer();
    const audio = audioEl;
    if (audio && audio.dataset.tid === DB.currentId && audio.currentTime > 4) {
      try { audio.currentTime = 0; } catch (e) {}
      DB.currentTime = 0;
      paintProgress();
      return;
    }
    const q = DB.queue.filter(function (id) { return trackById(id); });
    if (!q.length) return;
    DB.queue = q;
    let cur = q.indexOf(DB.currentId);
    if (cur < 0) cur = 0;
    const idx = M.prevIndex(DB.mode, q.length, cur, Math.random);
    if (idx < 0) return;
    DB.qi = idx;
    playTrack(q[idx], { keepQueue: true, queueIndex: idx });
  }
  function effectiveDur(track) {
    if (audioEl && audioEl.dataset.tid === (track && track.id) && audioEl.getAttribute('src') && isFinite(audioEl.duration) && audioEl.duration > 0) return audioEl.duration;
    return track ? Math.max(0, Number(track.dur) || 0) : 0;
  }
  function seekTo(sec) {
    const audio = audioEl;
    const t = currentTrack();
    const dur = effectiveDur(t);
    const to = M.clamp(Number(sec) || 0, 0, dur > 0 ? dur : 0);
    DB.currentTime = to;
    if (audio && audio.dataset.tid === DB.currentId && audio.getAttribute('src')) {
      try { audio.currentTime = to; } catch (e) {}
    }
    updateMediaPosition(true);
    paintProgress();
    saveSoon();
  }
  function cycleMode() {
    if (!DB) return;
    DB.mode = M.cycleMode(DB.mode);
    saveSoon();
    if (alive()) render();
    toast('播放模式：' + M.modeLabel(DB.mode));
  }
  function toggleFav(track) {
    if (!track || !DB) return;
    track.fav = !track.fav;
    saveSoon();
    if (alive()) render();
    toast(track.fav ? '已收藏《' + track.title + '》' : '已取消收藏');
  }
  function queueNext(track) {
    if (!track || !DB) return;
    let q = DB.queue.filter(function (id) { return trackById(id); });
    if (!DB.currentId) {
      DB.queue = [track.id]; DB.qi = 0;
      saveSoon();
      if (alive()) render();
      toast('已加入播放队列');
      return;
    }
    const cur = q.indexOf(DB.currentId);
    q = q.filter(function (id) { return id !== track.id; });
    const at = cur >= 0 ? (q.indexOf(DB.currentId) + 1) : Math.min(q.length, Math.max(0, DB.qi + 1));
    q.splice(at, 0, track.id);
    DB.queue = q;
    DB.qi = Math.max(0, q.indexOf(DB.currentId));
    saveSoon();
    if (alive()) render();
    toast('下一首播放：《' + track.title + '》');
  }

  /* ---------------- 一起听 / 互动 ---------------- */
  function postChat(cid, from, text, meta) {
    if (!cid || !text) return;
    if (from !== 'me' && !chatPermCan('proact', 'chat', cid)) return;
    const C = contactsApi();
    if (!C || typeof C.chatDoc !== 'function' || typeof C.saveChatDoc !== 'function') return;
    try {
      const doc = C.chatDoc(cid);
      if (!doc) return;
      if (!Array.isArray(doc.messages)) doc.messages = [];
      const msg = {
        id: uid('mu-'), from: from === 'me' ? 'me' : 'ta', kind: 'text',
        text: String(text).slice(0, 320), at: Date.now(), music: 1
      };
      if (meta && typeof meta === 'object') Object.assign(msg, meta);
      doc.messages.push(msg);
      if (!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
      doc.meta.lastReplyAt = msg.at;
      const ok = C.saveChatDoc(cid, doc);
      if (ok !== false && msg.from === 'ta') {
        let active = '';
        try { if (typeof C.activeId === 'function') active = String(C.activeId() || ''); } catch (e) {}
        if (String(cid) !== active) {
          try {
            window.dispatchEvent(new CustomEvent('yanio:chatbox-message', { detail: {
              box: 'chat', cid: String(cid), contactId: String(cid), at: msg.at,
              kind: 'text', text: msg.text || '', localApp: false
            } }));
          } catch (e) {}
        }
      }
    } catch (e) {}
  }
  function pushAction(cid, kind, text, track, opts) {
    if (!DB || !text) return null;
    opts = opts || {};
    const a = { id: uid('ma'), cid: String(cid || ''), kind: kind || 'note', text: String(text).slice(0, 200), trackId: track ? track.id : '', title: track ? track.title : '', at: Date.now() };
    DB.actions.unshift(a);
    if (DB.actions.length > MAX_ACTIONS) DB.actions = DB.actions.slice(0, MAX_ACTIONS);
    if (opts.chat !== false) {
      try {
        const cfg = cfgOf(cid || selectedCid());
        if (cfg.autoChat) postChat(cid, 'ta', text, { musicAction: a.kind });
      } catch (e) {}
    }
    saveSoon();
    if (opts.toast !== false) toast(text, 2200);
    return a;
  }
  function pushExcerpt(cid, track, lines, opts) {
    if (!DB || !track || !lines || !lines.length) return null;
    opts = opts || {};
    const text = lines.join(' / ').slice(0, 500);
    if (M.isBadLyricPayload && M.isBadLyricPayload(text)) return null;
    const x = { id: uid('mx'), cid: String(cid || ''), trackId: track.id, text: text, at: Date.now() };
    DB.excerpts.unshift(x);
    if (DB.excerpts.length > MAX_EXCERPTS) DB.excerpts = DB.excerpts.slice(0, MAX_EXCERPTS);
    const cfg = cfgOf(cid || selectedCid());
    if (cfg.autoChat) postChat(cid, 'ta', '听到《' + track.title + '》里的这一句：「' + text + '」', { musicExcerpt: 1 });
    saveSoon();
    if (opts.toast !== false) toast('摘了一句歌词给你', 1900);
    return x;
  }
  function latestExcerpt(trackId, cid) {
    if (!DB) return null;
    for (let i = 0; i < DB.excerpts.length; i++) {
      const x = DB.excerpts[i];
      if (trackId && x.trackId !== trackId) continue;
      if (cid && x.cid && x.cid !== cid) continue;
      if (M.isBadLyricPayload && M.isBadLyricPayload(x.text)) continue;
      return x;
    }
    return null;
  }
  function latestInvite(cid) {
    if (!DB) return null;
    for (let i = 0; i < DB.invites.length; i++) {
      const inv = DB.invites[i];
      if (inv.cid !== cid) continue;
      if (inv.state === 'pending' || inv.state === 'later') return inv;
      if ((inv.state === 'accepted' || inv.state === 'rejected') && Date.now() - (inv.decidedAt || 0) < 12000) return inv;
    }
    return null;
  }
  function notifyMusicInviteChanged() {
    try { if (DB) saveDb(); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('yanio:music-invite')); } catch (e) {}
    try {
      const f = document.getElementById('chat-frame');
      if (f && f.contentWindow) f.contentWindow.postMessage({ type: 'yanio:music-invite' }, '*');
    } catch (e) {}
  }
  function pushInvite(cid, by, track, opts) {
    opts = opts || {};
    const inv = {
      id: uid('mi'), cid: String(cid), by: by === 'ta' ? 'ta' : 'me',
      trackId: track ? track.id : '', trackTitle: track ? track.title : '',
      trackArtist: track ? (track.artist || '') : '',
      at: Date.now(), due: 0, state: 'pending', decidedAt: 0
    };
    DB.invites.unshift(inv);
    if (DB.invites.length > MAX_INVITES) DB.invites = DB.invites.slice(0, MAX_INVITES);
    if (!opts.noDm) {
      dmPush(cid, {
        from: by === 'ta' ? 'ta' : 'me', type: 'invite', inviteId: inv.id,
        trackId: track ? track.id : '', trackTitle: track ? track.title : '',
        trackArtist: track ? (track.artist || '') : '', at: inv.at
      }, { silent: by !== 'ta' });
    }
    notifyMusicInviteChanged();
    return inv;
  }
  function startTogether(cid, inviteId, silent) {
    if (!DB) return;
    const inv = (DB.invites || []).filter(function (x) { return x && x.id === inviteId; })[0] || null;
    DB.together = { cid: String(cid), at: Date.now(), inviteId: inviteId || '' };
    let t = currentTrack();
    if (inv && inv.trackId) {
      const t0 = trackById(inv.trackId);
      if (t0) {
        t = t0;
        if (DB.currentId !== t0.id) {
          const ids = Array.isArray(DB.queue) && DB.queue.length ? DB.queue.slice() : DB.tracks.map(function (x) { return x.id; });
          if (ids.indexOf(t0.id) < 0) ids.push(t0.id);
          try { playTrack(t0.id, { queueIds: ids }); } catch (e) {
            DB.currentId = t0.id;
            DB.queue = ids;
            DB.qi = Math.max(0, ids.indexOf(t0.id));
          }
        } else if (!isPlaying()) {
          /* 已经是当前曲但暂停 / 未加载：一起听开始后也要真的响起来（从暂停位置续播） */
          const ids2 = Array.isArray(DB.queue) && DB.queue.length ? DB.queue.slice() : DB.tracks.map(function (x) { return x.id; });
          if (ids2.indexOf(t0.id) < 0) ids2.push(t0.id);
          try { playTrack(t0.id, { queueIds: ids2, at: Number(DB.currentTime) || 0 }); } catch (e) {}
        }
      }
    }
    dmPush(cid, { from: 'sys', type: 'sys', text: '你们开始一起听' + (t ? '《' + t.title + '》' : '了'), at: Date.now() }, { silent: true });
    saveSoon();
    if (!silent) {
      toast(contactName(cid) + ' 开始陪你听歌了', 2400);
      if (t) pushAction(cid, 'together', '开始一起听《' + t.title + '》', t, { chat: false, toast: false });
    }
    notifyMusicInviteChanged();
    if (alive()) render();
  }
  function endTogether(silent) {
    if (!DB || !DB.together) return;
    const cid = DB.together.cid;
    DB.together = null;
    DB.invites.forEach(function (inv) {
      if (inv.cid === cid && (inv.state === 'pending' || inv.state === 'later')) { inv.state = 'rejected'; inv.decidedAt = Date.now(); }
    });
    dmPush(cid, { from: 'sys', type: 'sys', text: '这次一起听到这里', at: Date.now() }, { silent: true });
    saveSoon();
    if (!silent) toast('已结束一起听', 1600);
    notifyMusicInviteChanged();
    if (alive()) render();
  }
  function userInviteContact(cidArg) {
    const cid = cidArg && contactExists(String(cidArg)) ? String(cidArg) : selectedCid();
    const t = currentTrack();
    if (!t) {
      /* 没在放歌时也能邀请：打开选歌面板挑一首再邀 */
      const Q = window.YanioChatQuick;
      if (Q && typeof Q.open === 'function') {
        Q.open('music', { box: 'music', cid: cid, name: contactName(cid), mode: 'invite' });
        return;
      }
      toast('先点一首歌再邀请 TA'); return;
    }
    if (DB.together && DB.together.cid === cid) { toast(contactName(cid) + ' 已经在陪你听歌'); return; }
    if (DB.together && DB.together.cid !== cid) { toast('先结束和 ' + contactName(DB.together.cid) + ' 的一起听'); return; }
    const cur = latestInvite(cid);
    if (cur && cur.cid === cid && (cur.state === 'pending' || cur.state === 'later')) {
      toast(cur.by === 'me' ? '已经问过 ' + contactName(cid) + ' 了' : contactName(cid) + ' 正在等你回答');
      return;
    }
    const inv = pushInvite(cid, 'me', t);
    inv.due = Date.now() + randInt(1400, 2800);
    DB.lastInviteAt[cid] = Date.now();
    saveSoon();
    if (alive()) render();
    toast('已邀请 ' + contactName(cid) + ' 一起听《' + t.title + '》');
    const cfg = cfgOf(cid);
    if (cfg.autoChat) postChat(cid, 'me', '要不要一起听《' + t.title + '》？', { musicInvite: 1 });
  }
  function respondInvite(invId, answer) {
    if (!DB) return;
    const inv = DB.invites.filter(function (x) { return x.id === invId; })[0];
    if (!inv || inv.state !== 'pending') return;
    const cid = inv.cid;
    if (answer === 'accepted') {
      inv.state = 'accepted'; inv.decidedAt = Date.now();
      startTogether(cid, inv.id, true);
      toast('好呀，' + contactName(cid) + ' 开始陪你听', 2200);
      const cfg = cfgOf(cid);
      if (cfg.autoChat) postChat(cid, 'me', '好呀，一起听。', { musicInviteAnswer: 1 });
      saveSoon();
      if (alive()) render();
    } else if (answer === 'later') {
      inv.state = 'later'; inv.decidedAt = Date.now();
      if (inv.by === 'ta') inv.due = Date.now() + randInt(45000, 110000);
      else inv.due = 0;
      saveSoon();
      if (alive()) render();
      toast(inv.by === 'ta' ? '好，等一会儿 TA 再问' : 'TA 说等一会儿再听', 2000);
    } else {
      inv.state = 'rejected'; inv.decidedAt = Date.now();
      saveSoon();
      if (alive()) render();
      toast('这次先不一起听了', 1800);
    }
    notifyMusicInviteChanged();
  }
  function resolveMeInvite(inv, now) {
    const cid = inv.cid;
    const cfg = cfgOf(cid);
    if (now < inv.due) return;
    if (inv.state === 'later') {
      inv.state = 'accepted'; inv.decidedAt = now;
      if (DB.together && DB.together.cid && DB.together.cid !== cid) {
        inv.state = 'rejected';
        saveSoon();
        notifyMusicInviteChanged();
        return;
      }
      startTogether(cid, inv.id, true);
      const t = currentTrack();
      toast(contactName(cid) + ' 想好了，一起听吧', 2200);
      if (t) pushAction(cid, 'together', '开始一起听《' + t.title + '》', t, { chat: false, toast: false });
      notifyMusicInviteChanged();
      if (alive()) render();
      return;
    }
    const outcome = M.resolveInvite(Math.random, cfg.acceptPct, cfg.laterPct);
    if (outcome === 'accepted') {
      inv.state = 'accepted'; inv.decidedAt = now;
      if (DB.together && DB.together.cid && DB.together.cid !== cid) {
        /* 已经在和别的联系人一起听：这条邀请不能再把一起听对象顶掉 */
        inv.state = 'rejected';
        saveSoon();
        notifyMusicInviteChanged();
        return;
      }
      startTogether(cid, inv.id, true);
      toast(contactName(cid) + ' 答应了，一起听《' + (inv.trackTitle || (currentTrack() && currentTrack().title) || '') + '》', 2400);
      if (cfg.autoChat) postChat(cid, 'ta', '好呀，一起听。', { musicInviteAnswer: 1 });
      notifyMusicInviteChanged();
      if (alive()) render();
    } else if (outcome === 'later') {
      inv.state = 'later'; inv.decidedAt = now; inv.due = now + randInt(14000, 26000);
      toast(contactName(cid) + ' 说等一会儿再听', 2000);
      notifyMusicInviteChanged();
      if (alive()) render();
    } else {
      inv.state = 'rejected'; inv.decidedAt = now;
      toast(contactName(cid) + ' 这次婉拒了，过会儿再问', 2000);
      if (cfg.autoChat) postChat(cid, 'ta', '现在不太方便，等会儿再一起听吧。', { musicInviteAnswer: 1 });
      notifyMusicInviteChanged();
      if (alive()) render();
    }
  }
  function tickInvites() {
    if (POV) return;
    if (!DB) return;
    const now = Date.now();
    let changed = false;
    DB.invites.forEach(function (inv) {
      if (inv.cid && !contactExists(inv.cid)) return;
      if (inv.by === 'me' && (inv.state === 'pending' || inv.state === 'later')) {
        if (inv.due && now >= inv.due) {
          const before = inv.state;
          resolveMeInvite(inv, now);
          if (inv.state !== before || inv.state === 'accepted') changed = true;
        }
      } else if (inv.by === 'ta' && inv.state === 'later') {
        if (inv.due && now >= inv.due && !DB.together) {
          inv.state = 'pending'; inv.decidedAt = 0; inv.due = 0;
          changed = true;
          toast(contactName(inv.cid) + ' 又来问：要不要一起听《' + (inv.trackTitle || '') + '》？', 2400);
        }
      }
    });
    if (changed) {
      saveSoon();
      notifyMusicInviteChanged();
      if (alive()) render();
    }
  }
  /* 从任意聊天框发起：只建一起听邀请记录（不往音乐私信重复写消息，消息由对应聊天框投递） */
  function quickInvite(cidArg, trackIdArg) {
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return { ok: false, error: '音乐还没准备好' };
    const cid = String(cidArg || '');
    if (!cid || !contactExists(cid)) return { ok: false, error: '联系人不存在' };
    const track = trackById(String(trackIdArg || '')) || currentTrack();
    if (!track) return { ok: false, error: '曲库里还没有这首歌' };
    if (DB.together && DB.together.cid === cid) return { ok: false, error: contactName(cid) + ' 已经在陪你听歌' };
    if (DB.together && DB.together.cid !== cid) return { ok: false, error: '先结束和 ' + contactName(DB.together.cid) + ' 的一起听' };
    const cur = latestInvite(cid);
    if (cur && cur.cid === cid && (cur.state === 'pending' || cur.state === 'later')) {
      return { ok: false, error: cur.by === 'me' ? '已经邀请过 ' + contactName(cid) + ' 了' : contactName(cid) + ' 正在等你回答' };
    }
    const inv = pushInvite(cid, 'me', track, { noDm: true });
    inv.due = Date.now() + randInt(1400, 2800);
    DB.lastInviteAt[cid] = Date.now();
    saveNow();
    try { if (!alive()) scheduleMusicBg(true); } catch (e) {}
    return { ok: true, invite: inv };
  }
  function answerInvite(inviteId, answer) {
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return { ok: false, error: '音乐还没准备好' };
    const inv = (DB.invites || []).filter(function (x) { return x && x.id === inviteId; })[0];
    if (!inv) return { ok: false, error: '这条邀请已经结束了' };
    if (inv.state !== 'pending') return { ok: false, error: '这条邀请已经处理过了' };
    if (inv.by !== 'ta') return { ok: false, error: '等 TA 回答吧' };
    respondInvite(inviteId, answer === 'accepted' ? 'accepted' : (answer === 'later' ? 'later' : 'rejected'));
    return { ok: true };
  }
  function playById(id) {
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return false;
    const t = trackById(String(id || ''));
    if (!t) return false;
    const ids = DB.tracks.map(function (x) { return x.id; });
    if (ids.indexOf(t.id) < 0) ids.unshift(t.id);
    try { playTrack(t.id, { queueIds: ids }); } catch (e) { return false; }
    toast('正在播放《' + t.title + '》', 1800);
    return true;
  }
  /* 聊天卡片点击：留在当前聊天里起播，由聊天页悬浮小播放器接管控制 */
  function playFromChat(id) {
    return playById(id);
  }
  /* 悬浮小播放器点开时进入音乐页播放页（不重新起播） */
  function openPlayer() {
    if (!DB) { try { loadDb(); } catch (e) {} }
    const appVisible = !!(UI.root && UI.root.isConnected && UI.root.getBoundingClientRect && UI.root.getBoundingClientRect().width > 10);
    if (!appVisible && H && typeof H.openApp === 'function') {
      try {
        var vc = document.getElementById('view-chat');
        if (vc && !vc.hidden && window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home();
      } catch (e) {}
      UI.pendingPlayTab = true;
      try { H.openApp('music'); } catch (e) { UI.pendingPlayTab = false; }
    } else {
      UI.tab = 'play';
      if (alive()) render({ scroll: 0 });
    }
    return true;
  }
  function maybeInvite(cid, silent) {
    if (POV) return;
    if (!DB) return;
    if (!cid || !contactExists(cid)) return;
    if (!chatPermCan('proact', 'music', cid)) return;
    if (DB.together) return;
    const inv = latestInvite(cid);
    if (inv && (inv.state === 'pending' || inv.state === 'later')) return;
    const cfg = cfgOf(cid);
    if (!M.canInvite(cfg, Date.now(), DB.lastInviteAt[cid] || 0)) return;
    if (!M.rollInvite(cfg, Math.random)) return;
    const t = currentTrack();
    if (!t) return;
    DB.lastInviteAt[cid] = Date.now();
    const ni = pushInvite(cid, 'ta', t);
    ni.due = 0;
    saveSoon();
    if (cfg.autoChat) postChat(cid, 'ta', '要不要一起听《' + t.title + '》？', { musicInvite: 1 });
    if (!silent) toast(contactName(cid) + ' 想和你一起听《' + t.title + '》', 2400);
    if (alive()) render();
  }

  /* ---------------- 音乐私信 ---------------- */
  function dmReplyFor(text, kind) {
    const s = String(text || '');
    if (kind === 'track') {
      return ['这首好好听，再循环一遍', '刚点开就喜欢上了，谢谢你分享', '副歌一出来就被抓住了', '已经加进我今晚的歌单了'][randInt(0, 3)];
    }
    if (/一起听|陪你听/.test(s)) return '好呀，我们一起听。';
    if (/晚安|睡了|好梦/.test(s)) return '晚安，耳机分你一半。';
    if (/早安|早上好|早呀/.test(s)) return '早呀，今天想听什么歌？';
    if (/在吗|在不在|干嘛|忙吗/.test(s)) return '在听歌呢，你呢？';
    if (/好听|喜欢|推荐|分享|歌|音乐/.test(s)) return ['那首歌我也循环了好久', '你是懂我想听什么的', '下次换我一首一首放给你听', '好，我把它放进今晚的歌单'][randInt(0, 3)];
    if (/想你|想我|抱抱/.test(s)) return '那就多听一会儿，我陪着你。';
    if (/哈哈|笑死|嘿嘿|hhh/i.test(s)) return '哈哈，你怎么这么可爱。';
    if (/难过|不开心|累|烦/.test(s)) return '先别想那么多，听首慢歌缓缓。';
    if (/谢谢|感谢/.test(s)) return '跟我还客气呀。';
    const pool = ['嗯嗯，我在听', '刚看到消息，怎么啦', '好呀，都听你的', '然后呢，我想继续听', '我正戴着耳机呢', '这首歌很适合现在的气氛', '你说，我听着'];
    return pool[randInt(0, pool.length - 1)];
  }
  /* 音乐私信回话取字卡库：与短信 / 动态私信同一套卡（文字 / 颜文字 / emoji / 表情包 / 图片），
     一轮抽多张时尽量不重复；语音卡不走音乐私信（没语音气泡），自动跳过重抽。 */
  function dmPickCard(cid, text, kind, lastKey) {
    const fn = H && typeof H.smsCardFor === 'function' ? H.smsCardFor : null;
    if (fn) {
      let first = null;
      for (let tries = 0; tries < 8; tries++) {
        let card = null;
        try { card = fn('music', cid); } catch (e) { card = null; }
        let out = null;
        if (typeof card === 'string' && card.trim()) out = { text: card.trim() };
        else if (card && typeof card === 'object') {
          const t = String(card.text || '').trim();
          if (card.kind === 'image' && card.src) out = { text: t || '图片', img: String(card.src) };
          else if (card.kind === 'voice') out = null;
          else if (t) out = { text: t };
        }
        if (!out) continue;
        if (!first) first = out;
        const key = out.text + '\u0000' + (out.img || '');
        if (key !== lastKey) return out;
      }
      if (first) return first;
    }
    const fb = dmReplyFor(text, kind);
    return { text: String(fb || '嗯，我在听') };
  }
  /* 桌面设置 → 回复节奏：音乐私信渠道的等待区间与一轮条数 */
  function dmReplyPace(cid) {
    try {
      const R = window.Y && window.Y.reply;
      if (R && R.paceFor) {
        const all = R.load ? R.load(cid) : null;
        return R.paceFor('music', all);
      }
    } catch (e) {}
    return null;
  }
  function dmQueueReply(cid, text, kind) {
    if (POV) return;
    if (!chatPermCan('reply', 'music', cid)) return;
    const th = dmOf(cid, true);
    if (!th) return;
    if (!Array.isArray(th.pending)) th.pending = [];
    const pace = dmReplyPace(cid);
    let wait = randInt(950, 2300);
    let maxB = 1;
    if (pace) {
      const mn = Math.max(1, Number(pace.min) || 1);
      const mx = Math.max(mn, Number(pace.max) || mn);
      wait = Math.max(300, Math.round((mn + Math.random() * (mx - mn)) * 1000));
      maxB = Math.max(1, Math.min(5, Number(pace.bubbles) || 1));
    }
    const total = 1 + Math.floor(Math.random() * maxB);
    const now = Date.now();
    let lastKey = '';
    for (let i = 0; i < total; i++) {
      const reply = dmPickCard(cid, text, kind, lastKey);
      lastKey = reply.text + '\u0000' + (reply.img || '');
      if (th.pending.length >= MAX_DM_PENDING) th.pending.shift();
      const item = { text: reply.text, at: now + wait + i * randInt(400, 900) };
      if (reply.img) item.img = reply.img;
      th.pending.push(item);
    }
    saveSoon();
  }
  function dmQueueWenxinAnswer(cid, wq) {
    if (!chatPermCan('reply', 'music', cid)) return;
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return;
    const ans = W.pick(wq, cid, 'music');
    if (!ans) return;
    const th = dmOf(cid, true);
    if (!th) return;
    if (!Array.isArray(th.pending)) th.pending = [];
    if (th.pending.length >= MAX_DM_PENDING) th.pending.shift();
    th.pending.push({
      text: ans.text || '', at: Math.round(W.dueOf(wq)),
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    });
    saveSoon();
  }
  window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
  window.YanioWenxinReschedule.music = {
    get: function (cid, qid) {
      const th = DB && DB.dms && DB.dms[cid];
      const arr = th && Array.isArray(th.pending) ? th.pending : [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].wxqid || '') === String(qid)) return Number(arr[i].at) || 0;
      }
      return null;
    },
    set: function (cid, qid, due) {
      const th = DB && DB.dms && DB.dms[cid];
      const arr = th && Array.isArray(th.pending) ? th.pending : [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].wxqid || '') === String(qid)) {
          arr[i].at = Math.round(due);
          arr.sort(function (a, b) { return (Number(a.at) || 0) - (Number(b.at) || 0); });
          try { saveNow(); } catch (e) { saveSoon(); }
          try { scheduleMusicBg(true); } catch (e) {}
          return true;
        }
      }
      return false;
    }
  };
  function dmMarkRead(cid) {
    if (POV) return;
    const th = dmOf(cid, false);
    if (!th) return;
    th.unread = 0;
    th.messages.forEach(function (m) { m.read = true; });
    try {
      if (window.YanioControl && typeof window.YanioControl.clearNotify === 'function') {
        window.YanioControl.clearNotify('music-dm', '', Date.now(), cid);
      }
    } catch (e) {}
  }
  function setMusicDm(cid) {
    if (!cid || !contactExists(cid)) return false;
    UI.tab = 'dm';
    UI.dmCid = cid;
    UI.selCid = cid;
    UI.dmQuote = null;
    markMusicActive(cid);
    if (dmOf(cid, true)) dmMarkRead(cid);
    saveSoon();
    return true;
  }
  function sendDmImageFile(file) {
    if (!file || !UI.dmCid) return;
    const okType = /^image\//i.test(String(file.type || '')) ||
      /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i.test(String(file.name || ''));
    if (!okType) { toast('请选择图片文件'); return; }
    const cid = UI.dmCid;
    compressImageFile(file, 960, 0.78, 280000).then(function (url) {
      if (!url) { toast('图片没处理成功，换一张小一点的试试'); return; }
      if (!alive() || UI.dmCid !== cid) return;
      let ref = url;
      try {
        const M = window.Y && Y.store && Y.store.media;
        if (M && typeof M.hold === 'function') ref = M.hold(url, 'music-dm') || url;
      } catch (e) {}
      dmPush(cid, { from: 'me', type: 'img', img: ref, text: '图片' });
      dmQueueReply(cid, '图片', 'img');
      saveSoon();
      if (UI.tab === 'dm' && UI.dmCid === cid) render();
    });
  }
  function sendDmVideoFile(file) {
    if (!file || !UI.dmCid) return;
    const V = window.Y && window.Y.video;
    if (!V || !V.mimeOk(file)) { toast('请选择视频文件'); return; }
    const cid = UI.dmCid;
    toast('正在处理视频…', 1200);
    V.roomNote(file.size).then(function (note) {
      if (note) { toast(note); return null; }
      return V.peek(file).then(function (meta) {
        return V.save(file, meta && meta.poster, 'music-dm-video').then(function (saved) {
          if (!alive() || UI.dmCid !== cid) return;
          dmPush(cid, { from: 'me', type: 'video', img: saved.video, poster: saved.poster, dur: meta ? (Number(meta.dur) || 0) : 0, text: '视频' });
          dmQueueReply(cid, '视频', 'img');
          saveSoon();
          if (UI.tab === 'dm' && UI.dmCid === cid) render();
        });
      });
    }).catch(function () { toast('这段视频没发出去，可能太大或格式不支持'); });
  }
  function sendDmText() {
    if (!DB || !UI.dmCid) return;
    const cid = UI.dmCid;
    const th = dmOf(cid, true);
    const inp = UI.root && UI.root.querySelector('#mu-dm-input');
    const text = String(inp ? inp.value : (th ? th.draft : '') || '').trim().slice(0, 500);
    if (!text) return;
    th.draft = '';
    const q = UI.dmQuote;
    const msg = { from: 'me', type: 'text', text: text };
    if (q && q.from) msg.quote = { from: q.from, text: q.text || '' };
    UI.dmQuote = null;
    dmPush(cid, msg);
    dmQueueReply(cid, text, 'text');
    saveSoon();
    UI.dmFocus = true;
    render();
  }
  function shareTrackToDm(track) {
    if (!DB || !UI.dmCid) return;
    const t = track && track.id ? (trackById(track.id) || track) : currentTrack();
    if (!t) { toast('曲库还没有歌，先去发现页加一首吧'); return; }
    const cid = UI.dmCid;
    if (UI.modal && UI.modal.type === 'dm-track') { UI.modal = null; renderModal(); }
    dmPush(cid, {
      from: 'me', type: 'track', trackId: t.id, trackTitle: t.title,
      trackArtist: t.artist || '', text: '分享给你一首歌'
    });
    dmQueueReply(cid, '', 'track');
    saveSoon();
    UI.dmFocus = true;
    render();
    toast('已分享《' + t.title + '》');
  }
  function tickDm() {
    if (POV) return;
    if (!DB || !DB.dms) return;
    const now = Date.now();
    let any = false;
    let openPainted = false;
    Object.keys(DB.dms).forEach(function (cid) {
      const th = DB.dms[cid];
      if (!th || !Array.isArray(th.pending) || !th.pending.length) return;
      if (!contactExists(cid)) {
        /* 音乐私信账号关闭时暂停待发回复，联系人被删除才清掉 */
        const CR = contactsApi();
        const rec = (CR && typeof CR.get === 'function') ? CR.get(cid) : null;
        if (rec) return;
        th.pending = []; return;
      }
      if (!chatPermCan('reply', 'music', cid)) { th.pending = []; return; }
      const due = th.pending.filter(function (p) { return p && now >= (Number(p.at) || 0); });
      if (!due.length) return;
      th.pending = th.pending.filter(function (p) { return p && now < (Number(p.at) || 0); });
      due.forEach(function (p) {
        const at = Number(p.at) || now;
        if (p.wxqid && p.wxans) {
          let target = null;
          for (let xi = (th.messages || []).length - 1; xi >= 0; xi--) {
            const mm = th.messages[xi];
            if (mm && mm.type === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(p.wxqid)) { target = mm; break; }
          }
          if (target) {
            target.wenxin.answer = Object.assign({ at: at }, p.wxans);
            target.wenxin.answeredAt = at;
            try {
              const W = window.YanioWenxinAnswer;
              if (W && typeof W.record === 'function') W.record(cid, p.wxwq || target.wenxin || {}, p.wxans);
            } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('yanio:contact-message', { detail: { id: 'music-' + cid, name: contactName(cid), text: String(p.wxans.text || ''), at: at, from: 'ta', kind: 'wenxin', sticker: 0, pokeFmt: '', pokeTpl: '', img: '' } })); } catch (e) {}
            any = true;
            return;
          }
        }
        if (p.img) dmPush(cid, { from: 'ta', type: 'img', img: p.img, text: p.text || '图片', at: at }, { noSave: true });
        else dmPush(cid, { from: 'ta', type: 'text', text: p.text, at: at }, { noSave: true });
        any = true;
      });
      if (isDmOpen(cid) && !openPainted) {
        openPainted = true;
        paintDmThread();
      }
    });
    if (any) {
      saveSoon();
      if (alive()) {
        if (UI.tab === 'dm' && !UI.dmCid) render();
        else paintNavBadge();
      }
    }
  }
  /* ---------------- 后台接收：音乐私信与一起听邀请 ----------------
     以前 tickInvites / tickDm 只在面板打开时的 1 秒 interval 里跑；面板一关就停，
     回复和邀请全堆到点开那一刻才出现。这里常驻一个按到期时间挂的调度器，
     面板关闭也跑；回前台 / 切回页面 / 别的窗口写入时立刻补算。 */
  let bgTimer = 0;
  function musicAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('music')); } catch (e) { return false; } }
  function bgNextDue() {
    if (!DB) return 0;
    let due = 0;
    const take = function (t) { if (t && (!due || t < due)) due = t; };
    Object.keys(DB.dms || {}).forEach(function (cid) {
      const th = DB.dms[cid];
      if (!th || !Array.isArray(th.pending)) return;
      th.pending.forEach(function (p) { if (p && p.at) take(Number(p.at)); });
    });
    (DB.invites || []).forEach(function (inv) {
      if (!inv || !inv.due) return;
      if (inv.by === 'me' && (inv.state === 'pending' || inv.state === 'later')) take(Number(inv.due));
      else if (inv.by === 'ta' && inv.state === 'later' && !DB.together) take(Number(inv.due));
    });
    return due;
  }
  function scheduleMusicBg(soon) {
    if (POV) return;
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = 0; }
    if (musicAppOff() || alive()) return;
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const now = Date.now();
    const due = bgNextDue();
    let wait = due ? Math.max(60, due - now) : 30000;
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 80);
    bgTimer = setTimeout(function () {
      bgTimer = 0;
      musicBgRun();
    }, wait);
  }
  function musicBgRun() {
    if (POV || musicAppOff()) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('music', musicBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleMusicBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    musicBgRunLocked();
  }
  function musicBgRunLocked() {
    if (POV) return;
    if (alive()) { scheduleMusicBg(); return; }
    if (!DB) { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const due = bgNextDue();
    if (!due || due > Date.now()) { scheduleMusicBg(); return; }
    try { tickInvites(); } catch (e) {}
    try { tickDm(); } catch (e) {}
    try { saveNow(); } catch (e) {}
    scheduleMusicBg();
  }
  function musicBgKick() {
    if (POV || alive()) return;
    try { loadDb(); } catch (e) {}
    try { musicBgRun(); } catch (err) {}
  }

  function onTrackStarted(track) {
    if (!DB || !track) return;
    const cid = activeMusicCid();
    if (!cid || !contactExists(cid)) return;
    const cfg = cfgOf(cid);
    const list = DB.taFavs[cid] || (DB.taFavs[cid] = []);
    if (list.indexOf(track.id) < 0 && M.rollChance(cfg, 'favPct', Math.random)) {
      list.push(track.id);
      if (list.length > 80) DB.taFavs[cid] = list.slice(-80);
      pushAction(cid, 'fav', contactName(cid) + ' 把《' + track.title + '》收进了 TA 的收藏', track, { chat: true, toast: true });
      saveSoon();
    }
    maybeInvite(cid, false);
    const seq = ++UI.playSeq;
    UI.excerptPending = { seq: seq, trackId: track.id };
    ensureLyrics(track).then(function (parsed) {
      if (!parsed || !parsed.lines || !parsed.lines.length) {
        if (UI.excerptPending && UI.excerptPending.seq === seq) UI.excerptPending = null;
        return;
      }
      if (!UI.excerptPending || UI.excerptPending.seq !== seq || UI.excerptPending.trackId !== track.id) return;
      UI.excerptPending = null;
      if (!M.rollChance(cfg, 'lyricPct', Math.random)) return;
      const arr = M.pickExcerpt(parsed.lines, -1, cfg.lyricMax, Math.random);
      if (!arr.length) return;
      pushExcerpt(cid, track, arr, { toast: true });
      saveSoon();
      if (alive()) render();
    });
  }
  function onTrackEnded() {
    if (!DB) return;
    const t = currentTrack();
    if (!t) return;
    if (DB.mode === 'one') {
      const audio = ensureAudio();
      try { audio.currentTime = 0; } catch (e) {}
      audio.play().then(function () { UI.playing = true; paintPlayState(); }, function () {});
      return;
    }
    const q = DB.queue.filter(function (id) { return trackById(id); });
    DB.queue = q.length ? q : DB.tracks.map(function (x) { return x.id; });
    let cur = DB.queue.indexOf(DB.currentId);
    if (cur < 0) cur = 0;
    let action = '';
    const together = DB.together && contactExists(DB.together.cid) ? DB.together.cid : '';
    if (together) action = M.rollTrackEnd(cfgOf(together), Math.random);
    if (action === 'pause') {
      pushAction(together, 'pause', contactName(together) + ' 按下了暂停，过一会儿再放开', t, { chat: true, toast: true });
      saveSoon();
      if (alive()) render();
      clearPauseTimer();
      UI.pauseTimer = setTimeout(function () { UI.pauseTimer = 0; advanceAfterEnd(); }, randInt(5000, 8500));
      return;
    }
    if (action === 'random' && DB.queue.length > 1) {
      let n = Math.floor(Math.random() * (DB.queue.length - 1));
      if (n >= cur) n += 1;
      DB.qi = n;
      const nt = trackById(DB.queue[n]);
      if (nt) pushAction(together, 'random', contactName(together) + ' 随机挑了《' + nt.title + '》', nt, { chat: true, toast: true });
      playTrack(DB.queue[n], { keepQueue: true, queueIndex: n });
      return;
    }
    if (action === 'mode') {
      DB.mode = M.cycleMode(DB.mode);
      pushAction(together, 'mode', contactName(together) + ' 把播放模式换成了「' + M.modeLabel(DB.mode) + '」', t, { chat: true, toast: true });
      saveSoon();
      advanceAfterEnd();
      return;
    }
    if (action === 'reserve') {
      const pool = DB.tracks.filter(function (x) { return x.id !== DB.currentId && DB.queue.indexOf(x.id) >= 0; });
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : (DB.tracks.length > 1 ? DB.tracks[Math.floor(Math.random() * DB.tracks.length)] : null);
      if (pick) {
        DB.queue = DB.queue.filter(function (id) { return id !== pick.id; });
        const pos = Math.min(DB.queue.indexOf(DB.currentId) + 1, DB.queue.length);
        DB.queue.splice(pos, 0, pick.id);
        DB.qi = Math.max(0, DB.queue.indexOf(DB.currentId));
        pushAction(together, 'reserve', contactName(together) + ' 预订了下一首《' + pick.title + '》', pick, { chat: true, toast: true });
        saveSoon();
        advanceAfterEnd();
        return;
      }
    }
    if (action === 'next') {
      pushAction(together, 'next', contactName(together) + ' 替你切了下一首', t, { chat: true, toast: true });
      saveSoon();
    }
    advanceAfterEnd();
  }
  function advanceAfterEnd() {
    if (!DB) return;
    const q = DB.queue.filter(function (id) { return trackById(id); });
    if (!q.length) { UI.playing = false; paintPlayState(); return; }
    DB.queue = q;
    let cur = q.indexOf(DB.currentId);
    if (cur < 0) cur = Math.max(0, Math.min(q.length - 1, DB.qi));
    const idx = M.nextIndex(DB.mode === 'one' ? 'order' : DB.mode, q.length, cur, true, Math.random);
    if (idx < 0) return;
    DB.qi = idx;
    playTrack(q[idx], { keepQueue: true, queueIndex: idx });
  }
  function manualExcerpt() {
    const t = currentTrack();
    if (!t) { toast('先播放一首歌'); return; }
    if (t.kind === 'podcast') { toast('播客节目没有歌词可摘'); return; }
    const info = lyricInfo(t);
    if (info.state !== 'ready' || !info.lines.length) {
      if (t.source === 'ncm' && info.state !== 'loading') { ensureLyrics(t, true).then(function () { manualExcerpt(); }); return; }
      toast(info.state === 'loading' ? '歌词还在取，稍等一下' : '这首歌还没有歌词');
      return;
    }
    const idx = M.lyricAt(info.lines, waveformTime());
    const cfg = cfgOf(activeMusicCid());
    const arr = M.pickExcerpt(info.lines, idx >= 0 ? idx : -1, cfg.lyricMax, Math.random);
    if (!arr.length) { toast('没摘到合适的句子'); return; }
    pushExcerpt(activeMusicCid(), t, arr, { toast: true });
    if (alive()) render();
  }
  function waveformTime() {
    if (audioEl && audioEl.dataset.tid === DB.currentId && audioEl.getAttribute('src') && isFinite(audioEl.currentTime)) return audioEl.currentTime;
    return Number(DB.currentTime) || 0;
  }

  /* ---------------- 本机音频导入 / 删除 / 歌单 ---------------- */
  function probeDuration(blob) {
    return new Promise(function (resolve) {
      let url = '';
      try { url = URL.createObjectURL(blob); } catch (e) { return resolve(0); }
      const a = new Audio();
      let done = false;
      const fin = function (v) {
        if (done) return;
        done = true;
        try { a.removeAttribute('src'); a.load(); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve(isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : 0);
      };
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', function () { fin(a.duration); });
      a.addEventListener('error', function () { fin(0); });
      setTimeout(function () { fin(a.duration); }, 4000);
      try { a.src = url; } catch (e) { fin(0); }
    });
  }
  const AUDIO_EXT_RE = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|weba|webm|wma|aiff|aif|amr|mka|m4b|mp4)$/i;
  function isAudioFile(f) {
    if (!f) return false;
    const name = String(f.name || '');
    return /^audio\//i.test(f.type || '') || AUDIO_EXT_RE.test(name);
  }
  function paintImportBar() {
    if (!UI.root) return;
    const bar = UI.root.querySelector('#mu-importbar');
    if (!bar) return;
    const st = UI.importState;
    if (!st) { bar.hidden = true; return; }
    bar.hidden = false;
    const txt = UI.root.querySelector('#mu-imp-text');
    const fill = UI.root.querySelector('#mu-imp-fill');
    const cur = Math.min((st.completed || 0) + 1, st.total || 1);
    const name = String(st.name || '');
    if (txt) {
      txt.textContent = (st.total > 1 ? '正在批量导入 ' + cur + '/' + st.total : '正在导入') +
        (name ? ' · ' + name : '') + (st.fail ? '（' + st.fail + ' 首失败）' : '');
    }
    if (fill) fill.style.width = Math.max(0, Math.min(100, Math.round(((st.completed || 0) / Math.max(1, st.total || 1)) * 100))) + '%';
  }
  function collectEntryFiles(entry, out, limit) {
    return new Promise(function (resolve) {
      if (!entry || out.length >= limit) return resolve();
      if (entry.isFile) {
        entry.file(function (f) { if (out.length < limit) out.push(f); resolve(); }, function () { resolve(); });
        return;
      }
      if (!entry.isDirectory || typeof entry.createReader !== 'function') return resolve();
      const reader = entry.createReader();
      const readBatch = function () {
        if (out.length >= limit) return resolve();
        reader.readEntries(function (ents) {
          if (!ents || !ents.length) return resolve();
          let idx = 0;
          const next = function () {
            if (idx >= ents.length || out.length >= limit) return readBatch();
            collectEntryFiles(ents[idx++], out, limit).then(next, next);
          };
          next();
        }, function () { resolve(); });
      };
      readBatch();
    });
  }
  /* 拖入的可能是多个文件或整个文件夹；在事件回调里同步取 entry，之后异步递归读取 */
  function filesFromDrop(dt) {
    const out = [];
    const entries = [];
    const items = dt && dt.items ? Array.prototype.slice.call(dt.items) : [];
    items.forEach(function (it) {
      if (!it || it.kind !== 'file') return;
      const get = it.webkitGetAsEntry || it.getAsEntry;
      if (typeof get === 'function') {
        try { const en = get.call(it); if (en) { entries.push(en); return; } } catch (e) {}
      }
      try { const f = it.getAsFile(); if (f) out.push(f); } catch (e) {}
    });
    if (!entries.length) {
      if (out.length) return Promise.resolve(out);
      return Promise.resolve(dt && dt.files ? Array.prototype.slice.call(dt.files) : []);
    }
    return entries.reduce(function (p, en) {
      return p.then(function () { return collectEntryFiles(en, out, 600); });
    }, Promise.resolve()).then(function () { return out; });
  }
  function addLocalTracks(files) {
    const all = Array.prototype.slice.call(files || []).filter(Boolean);
    const list = all.filter(isAudioFile);
    if (!list.length) {
      toast(all.length ? '没有找到可导入的音频文件（已忽略 ' + all.length + ' 个非音频文件）' : '没有找到可导入的音频文件');
      return;
    }
    if (UI.importing) { toast('正在导入，稍等一下'); return; }
    const skipped = all.length - list.length;
    UI.importing = true;
    UI.importState = { total: list.length, completed: 0, ok: 0, fail: 0, name: '' };
    paintImportBar();
    let done = 0, okCount = 0, failCount = 0;
    const finish = function () {
      UI.importing = false;
      UI.importState = null;
      saveNow();
      paintImportBar();
      try { if (alive()) render(); } catch (e) {}
      if (okCount) {
        let msg = '已批量导入 ' + okCount + ' 首本机音频';
        if (failCount) msg += '，' + failCount + ' 首失败';
        if (skipped) msg += '，忽略 ' + skipped + ' 个非音频文件';
        toast(msg, 2600);
      } else if (failCount) {
        toast('导入失败，音频可能太大或浏览器存储不可用' + (skipped ? '（另忽略 ' + skipped + ' 个非音频文件）' : ''), 2800);
      } else if (skipped) {
        toast('没有找到可导入的音频文件（已忽略 ' + skipped + ' 个非音频文件）');
      }
    };
    const nextFile = function () {
      if (done >= list.length) { finish(); return; }
      const file = list[done++];
      if (!file) { nextFile(); return; }
      if (UI.importState) UI.importState.name = String(file.name || '');
      paintImportBar();
      if (file.size > MAX_AUDIO) {
        failCount++;
        if (UI.importState) { UI.importState.fail = failCount; UI.importState.completed = done; }
        paintImportBar();
        toast('《' + file.name + '》超过 48MB，已跳过');
        nextFile();
        return;
      }
      const id = uid('ml');
      const title = String(file.name || '未命名').replace(/\.[A-Za-z0-9]{1,8}$/, '').replace(/_/g, ' ').trim().slice(0, 120) || '未命名';
      Promise.resolve().then(function () {
        return probeDuration(file).then(function (dur) {
          return idbPut(STORE_AUDIO, id, file).then(function (res) {
            if (res == null) throw new Error('idb');
            const tr = normTrack({
              id: id, source: 'local', title: title, artist: '本机导入', album: '本机曲库',
              dur: dur || 0, size: file.size || 0, mime: file.type || 'audio/mpeg',
              addedAt: Date.now(), fav: false, cover: ''
            });
            DB.tracks.push(tr);
            okCount++;
            if (UI.importState) UI.importState.ok = okCount;
            saveSoon();
          });
        });
      }).catch(function () {
        failCount++;
        if (UI.importState) UI.importState.fail = failCount;
      }).then(function () {
        if (UI.importState) UI.importState.completed = done;
        paintImportBar();
        try { if (alive()) render(); } catch (e) {}
        nextFile();
      });
    };
    nextFile();
  }
  function removeTracks(ids) {
    const set = {};
    (ids || []).forEach(function (id) { if (id) set[id] = 1; });
    const doomed = DB.tracks.filter(function (t) { return set[t.id]; });
    if (!doomed.length) return 0;
    if (set[DB.currentId]) {
      try { if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); audioEl.dataset.tid = ''; } } catch (e) {}
      UI.playing = false; UI.loading = false; UI.token++;
      DB.currentId = ''; DB.currentTime = 0;
    }
    DB.tracks = DB.tracks.filter(function (x) { return !set[x.id]; });
    DB.playlists.forEach(function (p) { p.trackIds = p.trackIds.filter(function (x) { return !set[x]; }); });
    DB.queue = DB.queue.filter(function (x) { return !set[x]; });
    if (DB.queue.length) DB.qi = Math.max(0, Math.min(DB.queue.length - 1, DB.qi));
    else DB.qi = 0;
    Object.keys(DB.taFavs).forEach(function (cid) { DB.taFavs[cid] = (DB.taFavs[cid] || []).filter(function (x) { return !set[x]; }); });
    DB.excerpts = DB.excerpts.filter(function (x) { return !set[x.trackId]; });
    DB.actions = DB.actions.filter(function (x) { return !set[x.trackId]; });
    doomed.forEach(function (t) {
      if (UI.trackUrls[t.id]) { try { URL.revokeObjectURL(UI.trackUrls[t.id]); } catch (e) {} delete UI.trackUrls[t.id]; }
      if (t.source === 'local') idbDel(STORE_AUDIO, t.id).catch(function () {});
      idbDel(STORE_COVERS, t.id).catch(function () {});
      idbDel(STORE_COVERS, t.id + ':o').catch(function () {});
      delete coverMem[t.id];
      delete coverMem[t.id + ':o'];
      delete UI.lyricCache[t.id]; delete UI.lyricState[t.id]; delete UI.lyricPromises[t.id];
    });
    saveDb();
    return doomed.length;
  }
  function deleteTrack(id) {
    const t = trackById(id);
    if (!t) return;
    const doDel = function () {
      removeTracks([id]);
      UI.modal = null;
      if (alive()) render();
      toast('已从曲库移除《' + t.title + '》');
    };
    if (H.confirm) {
      H.confirm('删除歌曲', t.source === 'local'
        ? '《' + t.title + '》会从曲库、歌单和队列里移除，本机音频也会删掉。'
        : '《' + t.title + '》会从曲库、歌单和队列里移除（不会影响网易云上的歌曲）。', '删除').then(function (ok) { if (ok) doDel(); });
    } else doDel();
  }
  /* 曲库栏「移除会员音乐」：和 mochi 的「去掉会员歌」一样，先量一遍库里的网易云歌，
     量出会员 / 无法免费播放的，列出来让用户确认后再一起删（曲库 / 歌单 / 收藏 / 队列同摘）。 */
  async function dropLibraryVip() {
    if (UI.vipScanning) { toast('正在检测会员音乐 · 稍等一下'); return; }
    const pool = DB.tracks.filter(function (t) { return t && t.source === 'ncm' && t.nid; });
    if (!pool.length) { toast('曲库里没有网易云歌曲'); return; }
    UI.vipScanning = true;
    let lastSay = 0;
    toast('正在检测会员音乐 · 0/' + pool.length, 1600);
    try {
      const map = await scanNcmVip(pool.map(function (t) { return t.nid; }), function (done, total) {
        const now = Date.now();
        if (done < total && now - lastSay < 450) return;
        lastSay = now;
        toast('正在检测会员音乐 · ' + done + '/' + total, 1600);
      });
      const ids = pool.filter(function (t) { return map[String(t.nid)] === 'vip'; }).map(function (t) { return t.id; });
      const unknownCount = pool.filter(function (t) { return map[String(t.nid)] === 'unknown'; }).length;
      if (!ids.length) {
        toast(unknownCount ? '有 ' + unknownCount + ' 首没测出来（接口没答上），稍后再试' : '查过了 · 曲库里没有会员 / 无法免费播放的歌曲', 2600);
        return;
      }
      const ok = await confirmBox('移除会员音乐', '检测到 ' + ids.length + ' 首会员 / 无法免费播放的歌曲。\n\n移除后会从曲库、歌单、收藏和播放队列里一起删掉，这一步找不回；想再听可以重新搜索导入。' + (unknownCount ? '\n\n另有 ' + unknownCount + ' 首接口没答上，未计入。' : ''), '移除 ' + ids.length + ' 首');
      if (!ok) return;
      const n = removeTracks(ids);
      toast('已移除 ' + n + ' 首会员音乐', 2400);
    } finally {
      UI.vipScanning = false;
      if (alive()) render();
    }
  }
  function createPlaylist(name, track) {
    const nm = String(name || '').trim().slice(0, 24);
    if (!nm) return null;
    const p = { id: uid('mp'), name: nm, trackIds: track ? [track.id] : [], createdAt: Date.now() };
    DB.playlists.push(p);
    saveDb();
    if (alive()) render();
    toast('已新建歌单「' + nm + '」' + (track ? ' 并加入《' + track.title + '》' : ''));
    return p;
  }
  function addToPlaylist(pid, track) {
    if (!track) return;
    const p = DB.playlists.filter(function (x) { return x.id === pid; })[0];
    if (!p) return;
    if (p.trackIds.indexOf(track.id) >= 0) { toast('《' + track.title + '》已经在这本歌单里'); return; }
    p.trackIds.push(track.id);
    saveDb();
    UI.modal = null;
    if (alive()) render();
    toast('已加入歌单「' + p.name + '」');
  }
  function removeFromPlaylist(pid, tid) {
    const p = DB.playlists.filter(function (x) { return x.id === pid; })[0];
    if (!p) return;
    p.trackIds = p.trackIds.filter(function (x) { return x !== tid; });
    saveDb();
    UI.modal = null;
    if (alive()) render();
    toast('已从歌单移除');
  }
  async function renamePlaylist(p) {
    if (!p) return;
    const val = await askBox('歌单改名', { placeholder: '歌单名', maxLen: 24, value: p.name, okLabel: '保存' });
    if (val == null) return;
    const nm = String(val).trim().slice(0, 24);
    if (!nm) { toast('歌单名不能为空'); return; }
    p.name = nm;
    saveDb();
    if (alive()) render();
  }
  function deletePlaylist(p) {
    if (!p) return;
    confirmBox('删除歌单', '只删除歌单「' + p.name + '」，歌单里的歌曲仍在曲库里。', '删除').then(function (ok) {
      if (!ok) return;
      DB.playlists = DB.playlists.filter(function (x) { return x.id !== p.id; });
      if (UI.plId === p.id) UI.plId = '';
      if (UI.modal && UI.modal.plId === p.id) UI.modal = null;
      saveDb();
      if (alive()) render();
      toast('已删除歌单「' + p.name + '」');
    });
  }
  async function newPlaylistFlow(track) {
    const val = await askBox('新建歌单', { placeholder: '歌单名', maxLen: 24, okLabel: '创建' });
    if (val == null) return;
    createPlaylist(val, track);
  }
  function openEditModal(track) {
    if (!track) return;
    UI.modal = { type: 'edit', trackId: track.id };
    if (alive()) renderModal();
  }
  function saveEditModal() {
    if (!UI.modal || UI.modal.type !== 'edit' || !UI.root) return;
    const t = trackById(UI.modal.trackId);
    if (!t) return;
    const ti = UI.root.querySelector('#mu-edit-title');
    const ar = UI.root.querySelector('#mu-edit-artist');
    const al = UI.root.querySelector('#mu-edit-album');
    const lr = UI.root.querySelector('#mu-edit-lrc');
    const title = String(ti ? ti.value : '').trim().slice(0, 120);
    const artist = String(ar ? ar.value : '').trim().slice(0, 120);
    const album = String(al ? al.value : '').trim().slice(0, 120);
    const lrc = String(lr ? lr.value : '').slice(0, 20000);
    if (!title) { toast('歌名不能为空'); return; }
    const lrcChanged = (t.lrc || '') !== lrc;
    t.title = title;
    t.artist = artist;
    t.album = album;
    t.lrc = lrc;
    if (lrcChanged) {
      delete UI.lyricCache[t.id];
      delete UI.lyricState[t.id];
      delete UI.lyricPromises[t.id];
    }
    UI.modal = null;
    saveDb();
    if (alive()) render();
    toast('已保存');
  }
  function toggleCoverUpload(track) {
    if (!track) return;
    UI.modalCoverId = track.id;
    const inp = UI.root && UI.root.querySelector('#mu-cover-file');
    if (inp) { inp.value = ''; inp.click(); }
  }
  async function applyCoverFile(file) {
    const id = UI.modalCoverId || (UI.modal && UI.modal.trackId) || '';
    UI.modalCoverId = '';
    if (!id || !file) return;
    const t = trackById(id);
    if (!t) return;
    toast('正在处理封面…', 1000);
    const data = await compressCover(file);
    if (!data) { toast('封面读取失败，换一张小一点的图片试试'); return; }
    const key = coverStorageKey(t, 'cover');
    if (!t.origCover && t.cover && t.cover !== COVER_REF + key) t.origCover = t.cover;
    const res = await idbPut(STORE_COVERS, key, data);
    if (res == null) {
      /* IndexedDB 不可用：退回旧版把封面直接放曲库 */
      t.cover = data;
    } else {
      coverMem[key] = data;
      t.cover = COVER_REF + key;
    }
    saveDb();
    if (alive()) { renderModal(); toast('封面已更新'); }
  }
  function resetCover(track) {
    if (!track) return;
    const key = coverStorageKey(track, 'cover');
    track.cover = track.origCover || '';
    delete coverMem[key];
    idbDel(STORE_COVERS, key).catch(function () {});
    saveDb();
    if (alive()) { renderModal(); toast('已恢复默认封面'); }
  }
  async function applyDmBgFile(file) {
    if (!file) return;
    toast('正在处理背景图…', 1000);
    const data = await compressImageFile(file, 1280, 0.82, 900000);
    if (!data) { toast('图片读取失败，换一张小一点的图片试试'); return; }
    const key = 'dm-bg';
    const res = await idbPut(STORE_COVERS, key, data);
    if (res == null) { toast('背景图保存失败，换一张小一点的试试'); return; }
    coverMem[key] = data;
    DB.look = Object.assign(lookOf(), { dmBgImg: COVER_REF + key });
    saveDb();
    applyLook();
    if (alive()) render();
    toast('私信背景已更新');
  }
  function clearAllMusic() {
    confirmBox('清空音乐数据', '会删除本机音频、曲库（含网易云收藏 / 歌单 / 记录）、一起听设置、私信、我的主页资料和账号 Cookie。\n\n不会影响聊天、字卡和其它应用。', '清空').then(function (ok) {
      if (!ok) return;
      try {
        UI.token++;
        clearMediaSession();
        if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); audioEl.dataset.tid = ''; }
      } catch (e) {}
      UI.playing = false; UI.loading = false;
      Object.keys(UI.trackUrls).forEach(function (id) { try { URL.revokeObjectURL(UI.trackUrls[id]); } catch (e) {} });
      UI.trackUrls = {};
      UI.lyricCache = {}; UI.lyricPromises = {}; UI.lyricState = {};
      UI.modal = null; UI.plId = ''; UI.modalCoverId = '';
      UI.dmCid = ''; UI.profileDraft = null; UI.dmFocus = false; UI.dmPickKw = ''; UI.dmQuote = null;
      UI.searchRows = []; UI.search = ''; UI.searchInput = ''; UI.searchSay = ''; UI.searchDone = false;
      DB = normState(defaultState());
      Object.keys(coverMem).forEach(function (k) { delete coverMem[k]; });
      coversLoaded = false;
      try { localStorage.removeItem(KEY); } catch (e) {}
      saveDb();
      wipeMusicStorage().then(function () {
        if (alive()) render();
        toast('音乐数据已清空');
      });
    });
  }

  /* ---------------- 渲染辅助 ---------------- */
  function ico(name) {
    const map = {
      back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
      plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
      check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.3 4.3L19 7"/></svg>',
      play: '<svg viewBox="0 0 24 24" class="mu-i-play"><path d="M8 5.2v13.6L19 12z"/></svg>',
      pause: '<svg viewBox="0 0 24 24" class="mu-i-pause"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>',
      prev: '<svg viewBox="0 0 24 24"><path d="M6 6v12M19 6l-10 6 10 6z"/></svg>',
      next: '<svg viewBox="0 0 24 24"><path d="M18 6v12M5 6l10 6-10 6z"/></svg>',
      heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.4-7.5-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3.5C19.5 15.6 12 20 12 20z"/></svg>',
      more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/></svg>',
      list: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
      edit: '<svg viewBox="0 0 24 24"><path d="M5 19l1-4L16.5 4.5a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L9 18z"/><path d="M14.5 6.5l3 3"/></svg>',
      trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12"/></svg>',
      note: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
      gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-1.8-3.1-2.3.9a7 7 0 0 0-2-1.2L14.4 3h-3.6l-.4 2.4a7 7 0 0 0-2 1.2l-2.3-.9L4.3 8.8l2 1.5a7 7 0 0 0 0 2.4l-2 1.5 1.8 3.1 2.3-.9a7 7 0 0 0 2 1.2l.4 2.4h3.6l.4-2.4a7 7 0 0 0 2-1.2l2.3.9 1.8-3.1-2-1.5c.1-.4.1-.8.1-1.2z"/></svg>',
      search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
      close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.6 7"/><path d="M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.2-1.2"/></svg>',
      compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M15.4 8.6l-2 4.8-4.8 2 2-4.8z"/></svg>',
      library: '<svg viewBox="0 0 24 24"><path d="M5 5.5v13M9 5.5v13M13 5.5v13"/><rect x="16.2" y="5.5" width="3" height="13" rx="1.2" transform="rotate(10 17.7 12)"/></svg>',
      chat: '<svg viewBox="0 0 24 24"><path d="M5 6.5h14a2 2 0 0 1 2 2v6.2a2 2 0 0 1-2 2h-6.4l-4.3 3v-3H5a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2z"/><path d="M8 11h8M8 14h5"/></svg>',
      headphones: '<svg viewBox="0 0 24 24"><path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2"/><rect x="3.5" y="13.2" width="4" height="6.3" rx="2"/><rect x="16.5" y="13.2" width="4" height="6.3" rx="2"/></svg>',
      user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 19.2c.7-3.5 3.4-5.5 7.2-5.5s6.5 2 7.2 5.5"/></svg>',
      send: '<svg viewBox="0 0 24 24"><path d="M20 4.5L3.8 10.8l6.1 2.3 2.3 6.1z"/><path d="M9.9 13.1L20 4.5"/></svg>',
      spark: '<svg viewBox="0 0 24 24"><path d="M12 3.5l1.5 5.1 5.1 1.5-5.1 1.5L12 16.7l-1.5-5.1L5.4 10.1l5.1-1.5z"/><path d="M18.5 15.5l.7 2.2 2.2.7-2.2.7-.7 2.2-.7-2.2-2.2-.7 2.2-.7z"/></svg>',
      share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5.5" r="2.3"/><circle cx="6" cy="12" r="2.3"/><circle cx="18" cy="18.5" r="2.3"/><path d="M8 10.9l7.8-4.2M8 13.1l7.8 4.2"/></svg>',
      camera: '<svg viewBox="0 0 24 24"><path d="M4 8.2h3l1.3-2h7.4l1.3 2h3a1 1 0 0 1 1 1v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.2a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.4" r="3.2"/></svg>',
      image: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="8.5" cy="9.8" r="1.3"/><path d="M5 16.5l4.5-4.4 3 3 2.3-2.2 4 3.8"/></svg>',
      gift: '<svg viewBox="0 0 24 24"><rect x="4.2" y="9.2" width="15.6" height="10.6" rx="1.8"/><path d="M3.4 9.2h17.2M12 9.2v10.6"/><path d="M12 9.2C10.2 6 8.8 4.8 7.5 5.5 6.2 6.2 7.4 8.4 12 9.2zM12 9.2c1.8-3.2 3.2-4.4 4.5-3.7 1.3.7.1 2.9-4.5 3.7z"/></svg>',
      smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.4"/><path d="M8.4 14.2c.9 1.4 2.1 2.1 3.6 2.1s2.7-.7 3.6-2.1"/><circle cx="9.2" cy="9.8" r=".9" fill="currentColor" stroke="none"/><circle cx="14.8" cy="9.8" r=".9" fill="currentColor" stroke="none"/></svg>',
      snow: '<svg viewBox="0 0 24 24"><path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/><path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>',
      wenxin: '<svg viewBox="0 0 24 24"><path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/><path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/><circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>',
      touch: '<svg viewBox="0 0 24 24"><path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/><path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/><path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-2 0-3.5-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>',
      phone: '<svg viewBox="0 0 24 24"><path d="M6.8 4.1 9.3 6.6c.3.3.4.8.1 1.2L8.1 9.3c1.1 2 2.6 3.5 4.6 4.6l1.5-1.3c.4-.3.9-.2 1.2.1l2.5 2.5c.4.4.4 1 0 1.4l-1.2 1.1c-.5.4-1.1.5-1.7.4-5.2-.8-9-4.6-9.8-9.8-.1-.6 0-1.2.4-1.7l1.1-1.2c.4-.4 1-.4 1.4-.1Z"/></svg>',
      star: '<svg viewBox="0 0 24 24"><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z"/></svg>',
      quote: '<svg viewBox="0 0 24 24"><path d="M9.5 7.5c-2.7.8-4.3 2.6-4.3 5.1v3.9h4.6v-4.6H7.3c.1-1.1.8-2 2.2-2.6zM18.8 7.5c-2.7.8-4.3 2.6-4.3 5.1v3.9h4.6v-4.6h-2.5c.1-1.1.8-2 2.2-2.6z"/></svg>'
    };
    return map[name] || '';
  }
  function modeIco(mode) {
    if (mode === 'one') return '<svg viewBox="0 0 24 24"><path d="M18 7H7a3 3 0 0 0-3 3v1M6 17h11a3 3 0 0 0 3-3v-1"/><path d="M15 4l3 3-3 3M9 20l-3-3 3-3"/><text x="12" y="15" text-anchor="middle" font-size="8" fill="currentColor" stroke="none">1</text></svg>';
    if (mode === 'shuffle') return '<svg viewBox="0 0 24 24"><path d="M4 7h3c4 0 6 10 10 10h3M4 17h3c1.4 0 2.5-1.2 3.4-2.8M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/></svg>';
    return '<svg viewBox="0 0 24 24"><path d="M4 7h13M4 12h10M4 17h13"/><path d="M17 5l3 2-3 2M17 15l3 2-3 2"/></svg>';
  }
  function coverSrcOf(track) {
    if (!track) return '';
    const c = String(track.cover || '').trim();
    if (c.indexOf(COVER_REF) === 0) return coverMem[c.slice(COVER_REF.length)] || '';
    return c;
  }
  function coverImg(track, cls) {
    cls = cls || 'mu-cov';
    if (!track) return '<span class="' + cls + ' mu-cov-wrap mu-cov-empty">' + ico('note') + '</span>';
    const fallback = proceduralCover(track);
    const c = coverSrcOf(track);
    if (!c) return '<span class="' + cls + ' mu-cov-wrap" style="background-image:url(\'' + esc(fallback) + '\')"></span>';
    return '<span class="' + cls + ' mu-cov-wrap" style="background-image:url(\'' + esc(fallback) + '\')"><img src="' + esc(c) + '" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false"></span>';
  }
  function fakeTrackForRow(row) {
    return { id: 'nc_' + String(row.nid || ''), title: row.name || '', artist: row.artist || '', cover: M.fixPic(row.pic || '') };
  }
  function trackCoverSrc(track) {
    if (!track) return '';
    const c = coverSrcOf(track);
    return c || proceduralCover(track);
  }
  function dmTrackForMsg(msg) {
    const id = msg ? msg.trackId : '';
    const t = trackById(id);
    if (t) return t;
    const title = (msg && msg.trackTitle) || '已移除的歌曲';
    const artist = (msg && msg.trackArtist) || '';
    return { id: id || ('dm_' + title), title: title, artist: artist, cover: '' };
  }
  function inviteById(id) {
    if (!DB || !id) return null;
    for (let i = 0; i < DB.invites.length; i++) if (DB.invites[i].id === id) return DB.invites[i];
    return null;
  }
  function inviteStateText(inv) {
    if (!inv) return '';
    if (inv.state === 'pending') return inv.by === 'me' ? '等 TA 回复…' : '等你的回答';
    if (inv.state === 'accepted') return '已答应，一起听中';
    if (inv.state === 'later') return inv.by === 'me' ? 'TA 说等一会儿' : '你说等一会儿';
    return inv.by === 'me' ? 'TA 这次婉拒了' : '这次先不听了';
  }
  function trackRowHtml(track, ctx) {
    if (!track) return '';
    const on = DB.currentId === track.id;
    let sub = track.artist || '未知歌手';
    if (track.source === 'local') sub += ' · 本机';
    else if (track.source === 'ncm') sub += (track.kind === 'podcast' ? ' · 播客' : ' · 网易云');
    else if (track.source === 'url') sub += ' · 直链';
    return '<div class="mu-row' + (on ? ' on' : '') + '" data-mu="track" data-id="' + esc(track.id) + '" data-ctx="' + esc(ctx || '') + '" role="button" tabindex="0" aria-label="播放 ' + esc(track.title) + '">' +
      coverImg(track, 'mu-row-cov') +
      '<span class="mu-row-main"><b>' + esc(track.title) + '</b><em>' + esc(sub) + '</em></span>' +
      (on ? '<span class="mu-row-eq" aria-hidden="true"><i></i><i></i><i></i></span>' : '') +
      '<span class="mu-row-dur">' + esc(durText(track.dur)) + '</span>' +
      '<button type="button" class="mu-row-more" data-mu="track-menu" data-id="' + esc(track.id) + '" data-ctx="' + esc(ctx || '') + '" aria-label="更多操作">' + ico('more') + '</button>' +
      '</div>';
  }
  function resultRowHtml(row, ctx) {
    if (!row) return '';
    const exists = !!trackByNid(row.nid);
    return '<div class="mu-row mu-result" data-mu="search-play" data-nid="' + esc(row.nid) + '" data-ctx="' + esc(ctx || 'search') + '" role="button" tabindex="0" aria-label="播放 ' + esc(row.name) + '">' +
      coverImg(fakeTrackForRow(row), 'mu-row-cov') +
      '<span class="mu-row-main"><b>' + esc(row.name) + '</b><em>' + esc((row.artist || '未知歌手') + (row.album ? ' · ' + row.album : '')) + '</em></span>' +
      (row.dur > 0 ? '<span class="mu-row-dur">' + esc(M.formatTime(row.dur)) + '</span>' : '') +
      '<button type="button" class="mu-row-add' + (exists ? ' on' : '') + '" data-mu="search-add" data-nid="' + esc(row.nid) + '" aria-label="' + (exists ? '已在曲库' : '加入曲库') + '">' + ico(exists ? 'check' : 'plus') + '</button>' +
      '</div>';
  }
  function libFiltered() {
    let list = DB.tracks.slice();
    if (UI.libFilter === 'fav') list = list.filter(function (t) { return t.fav; });
    else if (UI.libFilter === 'recent') {
      const seen = {};
      const out = [];
      DB.history.forEach(function (h) {
        if (seen[h.trackId]) return;
        const t = trackById(h.trackId);
        if (t) { seen[t.id] = 1; out.push(t); }
      });
      list = out.length ? out : list;
    } else if (UI.libFilter === 'ncm') list = list.filter(function (t) { return t.source === 'ncm'; });
    else if (UI.libFilter === 'local') list = list.filter(function (t) { return t.source === 'local' || t.source === 'url'; });
    const q = String(UI.libKw || '').trim().toLowerCase();
    if (q) list = list.filter(function (t) { return (t.title + ' ' + t.artist + ' ' + t.album).toLowerCase().indexOf(q) >= 0; });
    return list;
  }
  function libListHtml() {
    const list = libFiltered();
    const kw = String(UI.libKw || '').trim();
    if (!list.length) {
      if (kw) return '<div class="mu-empty mu-empty-slim"><span class="mu-empty-ic">' + ico('search') + '</span><b>没搜到相关歌曲</b><em>换个关键词试试</em></div>';
      if (UI.libFilter === 'fav') return '<div class="mu-empty"><span class="mu-empty-ic">' + ico('heart') + '</span><b>还没有收藏</b><em>在播放页点「收藏」，或从歌曲菜单里收藏</em></div>';
      if (UI.libFilter === 'recent') return '<div class="mu-empty"><span class="mu-empty-ic">' + ico('note') + '</span><b>还没有最近播放</b><em>去「发现」搜一首网易云歌曲吧</em></div>';
      if (UI.libFilter === 'ncm') return '<div class="mu-empty"><span class="mu-empty-ic">' + ico('compass') + '</span><b>还没有网易云歌曲</b><em>在「发现」搜索或粘贴歌曲 ID / 歌单链接导入</em></div>';
      return '<div class="mu-empty"><span class="mu-empty-ic">' + ico('library') + '</span><b>曲库还是空的</b><em>去「发现」搜歌，或添加网易云歌曲 ID / 歌单链接；本机音频也能直接导入</em>' +
        '<div class="mu-empty-acts"><button type="button" class="mu-btn primary sm" data-mu-tab="find">去发现搜歌</button>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="open-add">添加歌曲</button>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="pick-local">批量导入本机</button>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="pick-local-dir">导入文件夹</button></div></div>';
    }
    const page = Math.max(40, Number(UI.libShow) || 80);
    const shown = list.length > page ? list.slice(0, page) : list;
    let html = shown.map(function (t) { return trackRowHtml(t, UI.libFilter === 'recent' ? 'recent' : 'lib'); }).join('');
    if (list.length > page) {
      const left = list.length - page;
      html += '<button type="button" class="mu-lib-more" data-mu="lib-more">再看 ' + Math.min(80, left) + ' 首 · 还有 ' + left + ' 首</button>';
    }
    return html;
  }
  function greetWord() {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }
  function todayLabel() {
    const d = new Date();
    const wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 · 周' + wd;
  }
  function renderTop() {
    const tab = UI.tab;
    const titles = {
      find: '发现', lib: (UI.libSeg === 'pl' ? '歌单' : '曲库'), play: '正在播放',
      dm: '私信', together: '一起听', me: '我的主页', set: '设置'
    };
    const inDmThread = tab === 'dm' && !!UI.dmCid;
    const backAct = tab === 'play' ? 'play-back' : (inDmThread ? 'dm-back' : 'desktop-back');
    const backLabel = tab === 'play' ? '返回' : (inDmThread ? '返回私信列表' : '返回桌面');
    const left = '<button type="button" class="mu-back" data-mu="' + backAct + '" aria-label="' + backLabel + '">' + ico('back') + '</button>';
    if (inDmThread) {
      const cid = UI.dmCid;
      const listening = !!(DB.together && DB.together.cid === cid) || !!currentTrack();
      return '<header class="mu-top" id="mu-top">' + left +
        '<div class="mu-head mu-dm-tophead">' +
          '<span class="mu-dm-thread-ava">' + avatarHtml(cid, 'mu-ava') + '<i class="mu-dm-online" aria-hidden="true"></i></span>' +
          '<div class="mu-dm-thread-main"><b class="mu-dm-topname">' + esc(contactName(cid)) + '</b><em>' +
            (listening ? '<span class="mu-dm-eq" aria-hidden="true"><i></i><i></i><i></i></span>' : '') +
            '<span class="mu-dm-topstatus">' + esc(dmStatusLine(cid)) + '</span></em></div>' +
        '</div></header>';
    }
    let right = '';
    if (tab === 'set') right = '<button type="button" class="mu-import mu-done" data-mu="leave-set">完成</button>';
    else if (tab === 'find' || tab === 'lib') right = '<button type="button" class="mu-import" data-mu="open-add" aria-label="添加网易云音乐">' + ico('plus') + '<span>添加</span></button>';
    else if (tab === 'me') right = '';
    else right = '<button type="button" class="mu-back mu-gear" data-mu="go-set" aria-label="设置">' + ico('gear') + '</button>';
    return '<header class="mu-top" id="mu-top">' + left +
      '<div class="mu-head"><h2>' + titles[tab] + '</h2></div>' + right + '</header>';
  }

  /* ---------------- 发现页 ---------------- */
  function findSearchActive() {
    return !!(UI.search || UI.searchBusy || UI.searchDone || UI.searchRows.length);
  }
  function findResHtml() {
    if (UI.searchRows.length) return UI.searchRows.map(function (r) { return resultRowHtml(r, 'search'); }).join('');
    if (UI.searchBusy) return '<div class="mu-empty mu-empty-slim"><b>正在搜索…</b><em>公开接口有点慢，稍等一下</em></div>';
    if (UI.searchDone) return '<div class="mu-empty mu-empty-slim"><b>没搜到</b><em>换个关键词，或点右上角「添加」粘贴链接导入</em></div>';
    return '';
  }
  function dailyCardHtml() {
    const hasCk = !!DB.ncmCookie;
    const hasBase = !!ncmBase();
    const rows = DB.ncmDaily.slice(0, 30);
    if (!hasCk && !rows.length) return '';
    return '<section class="mu-card mu-daily-card">' +
      '<div class="mu-card-head"><b>每日推荐</b><span class="mu-card-side">' +
        '<button type="button" class="mu-mini-link" data-mu="ncm-daily"' + (DB.ncmCookie && hasBase ? '' : ' disabled') + '>' + (UI.ncmBusy === 'daily' ? '正在取…' : '刷新') + '</button>' +
      '</span></div>' +
      (rows.length
        ? '<div class="mu-list">' + rows.map(function (r) { return resultRowHtml(r, 'daily'); }).join('') + '</div>'
        : '<p class="mu-card-note">' + (!hasBase
          ? '已填 Cookie，还需要在设置里填一个可用的 NeteaseCloudMusicApi 地址。'
          : '点「刷新」获取今天的每日推荐（接口没答上时可能需要多试一次）。') + '</p>') +
      '</section>';
  }
  function shelfTracksHtml(list, ctx) {
    if (!list || !list.length) return '';
    return '<div class="mu-shelf">' + list.map(function (t) {
      return '<button type="button" class="mu-shelf-card" data-mu="track" data-id="' + esc(t.id) + '" data-ctx="' + esc(ctx || '') + '" aria-label="播放 ' + esc(t.title) + '">' +
        '<span class="mu-shelf-art">' + coverImg(t, 'mu-shelf-cov') + '<span class="mu-shelf-play">' + ico('play') + '</span></span>' +
        '<b>' + esc(t.title) + '</b><em>' + esc(t.artist || '未知歌手') + '</em></button>';
    }).join('') + '</div>';
  }
  function renderFind() {
    const hist = DB.searchHist.slice(0, 6);
    const hot = M.HOT_PLAYLISTS.map(function (p, i) {
      return '<button type="button" class="mu-chart-item" data-mu="hot-pl" data-id="' + esc(p.id) + '" data-name="' + esc(p.name) + '">' +
        '<span class="mu-chart-no">0' + (i + 1) + '</span>' +
        '<span class="mu-chart-name">' + esc(p.name) + '</span>' +
        '<i>›</i></button>';
    }).join('');
    const active = findSearchActive();
    const daily = dailyCardHtml();
    const nowT = currentTrack();
    const moods = [
      { t: '深夜 emo', q: '深夜 治愈' },
      { t: '通勤路上', q: '通勤 轻快' },
      { t: '慢下来', q: '安静 民谣' },
      { t: '想见你', q: '想念 情歌' },
      { t: '元气满格', q: '元气 流行' },
      { t: '下雨天', q: '下雨天 氛围' }
    ];
    const quick = DB.tracks.slice().sort(function (a, b) { return (b.plays || 0) - (a.plays || 0) || (b.addedAt || 0) - (a.addedAt || 0); }).slice(0, 8);
    return '<div class="mu-find">' +
      '<section class="mu-find-hero">' +
        '<span class="mu-find-disc" aria-hidden="true"><i></i></span>' +
        '<div class="mu-find-hero-top"><span>' + esc(todayLabel()) + '</span></div>' +
        '<h3>' + esc(greetWord()) + '，<br><em>今天想听什么？</em></h3>' +
        '<div class="mu-find-search">' +
          '<label class="mu-search mu-search-hero">' + ico('search') +
            '<input id="mu-find-kw" type="search" value="' + esc(UI.searchInput || UI.search) + '" placeholder="搜歌名 / 歌手 / 专辑" maxlength="60" autocomplete="off" enterkeyhint="search">' +
            '<button type="button" class="mu-search-clear" data-mu="clear-find" aria-label="清空搜索"' + ((UI.searchInput || UI.search) ? '' : ' hidden') + '>' + ico('close') + '</button>' +
          '</label>' +
          '<button type="button" class="mu-btn primary" data-mu="do-search">搜索</button>' +
        '</div>' +
      '</section>' +
      '<div class="mu-find-status" id="mu-find-status">' + esc(UI.searchSay || '') + (UI.searchBusy ? '<i class="mu-spin" aria-hidden="true"></i>' : '') + '</div>' +
      '<div class="mu-list mu-find-res" id="mu-find-res">' + findResHtml() + '</div>' +
      '<div class="mu-find-discovery" id="mu-find-discovery"' + (active ? ' hidden' : '') + '>' +
        '<div class="mu-mood-bar"><span class="mu-mood-label">按心情听</span>' +
          '<div class="mu-mood-scroll">' + moods.map(function (m) {
            return '<button type="button" class="mu-mood-chip" data-mu="mood-q" data-q="' + esc(m.q) + '">' + esc(m.t) + '</button>';
          }).join('') + '</div></div>' +
        (hist.length ? '<div class="mu-hist-row"><span class="mu-mood-label">最近搜过</span><div class="mu-hist">' + hist.map(function (q) { return '<button type="button" class="mu-hist-chip" data-mu="hist-q" data-q="' + esc(q) + '">' + ico('search') + esc(q) + '</button>'; }).join('') + '</div></div>' : '') +
        (nowT ? '<button type="button" class="mu-now-slim" data-mu-tab="play">' +
          coverImg(nowT, 'mu-now-slim-cov') +
          '<span class="mu-now-slim-main"><em>继续收听</em><b>' + esc(nowT.title) + '</b><span>' + esc(nowT.artist || '未知歌手') + '</span></span>' +
          '<span class="mu-now-slim-eq" aria-hidden="true"><i></i><i></i><i></i></span></button>' : '') +
        '<section class="mu-chart-card">' +
          '<div class="mu-section-head"><h3>热门榜单</h3><span>一键导入曲库</span></div>' +
          '<div class="mu-chart-grid">' + hot + '</div>' +
        '</section>' +
        (quick.length ? '<section class="mu-find-sec">' +
          '<div class="mu-section-head"><h3>曲库速听</h3><button type="button" class="mu-mini-link" data-mu-tab="lib">全部 ' + DB.tracks.length + ' 首 ›</button></div>' +
          shelfTracksHtml(quick, 'find') + '</section>' : '') +
        (!quick.length && !DB.tracks.length && !daily ? '<section class="mu-find-sec">' +
          '<div class="mu-empty mu-empty-h"><span class="mu-empty-ic">' + ico('note') + '</span>' +
          '<div class="mu-empty-body"><b>曲库还是空的</b><em>搜一首歌，或者从上面的榜单开始；也可以粘贴网易云链接、导入本机音频。</em>' +
          '<div class="mu-empty-acts"><button type="button" class="mu-btn primary sm" data-mu="open-add">' + ico('plus') + '添加歌曲</button>' +
          '<button type="button" class="mu-btn ghost sm" data-mu="pick-local">批量导入本机音频</button>' +
          '<button type="button" class="mu-btn ghost sm" data-mu="pick-local-dir">导入文件夹</button></div></div></div></section>' : '') +
        daily +
        (active ? '' : '<p class="mu-disclaimer">非官方 · 第三方公开接口，仅供个人学习试听 · 音乐版权归网易云及版权方所有</p>') +
      '</div>' +
      '</div>';
  }
  function renderFindResults() {
    if (!alive() || UI.tab !== 'find') return;
    const box = UI.root.querySelector('#mu-find-res');
    if (box) box.innerHTML = findResHtml();
    const st = UI.root.querySelector('#mu-find-status');
    if (st) st.innerHTML = esc(UI.searchSay || '') + (UI.searchBusy ? '<i class="mu-spin" aria-hidden="true"></i>' : '');
    const disc = UI.root.querySelector('#mu-find-discovery');
    if (disc) disc.hidden = findSearchActive();
  }

  /* ---------------- 播放页 ---------------- */
  function companionHtml(cid) {
    const name = contactName(cid);
    const inv = latestInvite(cid);
    const together = DB.together && DB.together.cid === cid;
    let body = '';
    if (together) {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>' + esc(name) + ' 在陪你听</b><em>从 ' + esc(hm(DB.together.at)) + ' 开始 · 曲终会按概率接管</em></div></div>' +
        '<div class="mu-comp-acts"><button type="button" class="mu-btn ghost sm" data-mu="together-dm" data-id="' + esc(cid) + '">' + ico('chat') + ' 私信</button>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="end-together">结束一起听</button></div>';
    } else if (inv && inv.state === 'pending' && inv.by === 'ta') {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>' + esc(name) + ' 邀你一起听' + (inv.trackTitle ? '《' + esc(inv.trackTitle) + '》' : '') + '</b><em>要不要放下手里的事，一起听一会儿？</em></div></div>' +
        '<div class="mu-comp-acts"><button type="button" class="mu-btn primary" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="accepted">答应</button>' +
        '<button type="button" class="mu-btn ghost" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="later">等一会儿</button>' +
        '<button type="button" class="mu-btn ghost" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="rejected">婉拒</button></div>';
    } else if (inv && inv.state === 'pending' && inv.by === 'me') {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>已邀请 ' + esc(name) + ' 一起听</b><em>等 TA 回答…</em></div></div>';
    } else if (inv && inv.state === 'later') {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>' + (inv.by === 'ta' ? '你说等一会儿' : esc(name) + ' 说等一会儿') + '</b><em>' + (inv.by === 'ta' ? '过一阵 TA 会再问你要不要一起听' : 'TA 想好了会回来一起听') + '</em></div></div>';
    } else if (inv && inv.state === 'rejected' && inv.by === 'me') {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>' + esc(name) + ' 这次婉拒了</b><em>过一会儿可以再问问 TA</em></div></div>';
    } else {
      body = '<div class="mu-comp-main">' + avatarHtml(cid, 'mu-ava') +
        '<div class="mu-comp-text"><b>' + esc(name) + ' 现在没在陪你听</b><em>邀 TA 一起听，或等 TA 按概率主动开口</em></div></div>' +
        '<div class="mu-comp-acts"><button type="button" class="mu-btn primary" data-mu="invite">' + ico('headphones') + '邀 TA 一起听</button></div>';
    }
    return '<section class="mu-card mu-companion" id="mu-companion" data-cid="' + esc(cid) + '">' +
      '<div class="mu-card-head"><b>当前状态</b><span class="mu-card-side">' + esc(name) + '</span></div>' +
      body + '</section>';
  }
  function lyricsHtml(track) {
    const info = lyricInfo(track);
    if (info.state === 'podcast') {
      return '<div class="mu-lrc-empty">这是播客节目，没有歌词，直接听就好。</div>';
    }
    if (info.state === 'loading' || info.state === 'idle') {
      if (info.state === 'idle' && track.source === 'ncm') ensureLyrics(track);
      return '<div class="mu-lrc-empty"><i class="mu-spin sm" aria-hidden="true"></i> 正在取歌词…</div>';
    }
    if (info.state === 'fail') {
      return '<div class="mu-lrc-empty">没取到歌词（可能接口繁忙或纯音乐）<br><button type="button" class="mu-link" data-mu="lyric-retry">重新取一次</button></div>';
    }
    if (info.state === 'none' || !info.lines.length || (info.lines.length === 1 && /^\s*暂无歌词\s*$/.test(info.lines[0].text || ''))) {
      return '<div class="mu-lrc-empty"><span class="mu-lrc-empty-ic">' + ico('quote') + '</span><b>这首歌还没有歌词</b><em>可以粘贴 LRC 歌词，跟着歌词一起听</em><button type="button" class="mu-btn ghost sm" data-mu="edit">粘贴歌词</button></div>';
    }
    if (!info.synced) {
      return info.lines.map(function (line, i) {
        return '<div class="mu-lrc-line" data-i="' + i + '">' + esc(line.text) + '</div>';
      }).join('');
    }
    return info.lines.map(function (line, i) {
      return '<button type="button" class="mu-lrc-line" data-mu="lrc-seek" data-i="' + i + '" data-t="' + line.time + '">' + esc(line.text) + '</button>';
    }).join('');
  }
  function companionStripHtml(cid) {
    const name = contactName(cid);
    const inv = latestInvite(cid);
    const together = DB.together && DB.together.cid === cid;
    let txt = name + ' 没在陪你听 · 点这里邀请';
    if (together) txt = name + ' 在陪你听';
    else if (inv && inv.state === 'pending' && inv.by === 'ta') txt = name + ' 邀你一起听';
    else if (inv && inv.state === 'pending' && inv.by === 'me') txt = '已邀请 ' + name + ' 一起听';
    else if (inv && inv.state === 'later') txt = name + ' 说等一会儿';
    else if (inv && inv.state === 'rejected' && inv.by === 'me') txt = name + ' 这次婉拒了';
    if (together) {
      return '<div class="mu-comp-strip-row">' +
        '<button type="button" class="mu-comp-strip" data-mu-tab="together">' +
          avatarHtml(cid, 'mu-ava sm') + '<span>' + esc(txt) + '</span><em>›</em></button>' +
        '<button type="button" class="mu-comp-strip mu-comp-strip-dm" data-mu="together-dm" data-id="' + esc(cid) + '">' + ico('chat') + '<span>私信</span></button>' +
        '</div>';
    }
    return '<button type="button" class="mu-comp-strip" data-mu-tab="together">' +
      avatarHtml(cid, 'mu-ava sm') + '<span>' + esc(txt) + '</span><em>›</em></button>';
  }
  function renderPlay() {
    const t = currentTrack();
    const cid = activeMusicCid();
    if (!t) {
      return '<div class="mu-play">' +
        '<section class="mu-now-hero mu-now-empty">' +
          '<div class="mu-art-empty">' + ico('note') + '</div>' +
          '<h3>还没有正在播放的歌</h3><p>去「发现」搜一首网易云歌曲，或导入一张歌单，让今晚有点声音。</p>' +
          '<button type="button" class="mu-btn primary" data-mu-tab="find">去发现搜歌</button>' +
        '</section>' +
        '</div>';
    }
    const ex = latestExcerpt(t.id, cid) || latestExcerpt('', cid);
    const srcLabel = t.kind === 'podcast' ? '播客' : (t.source === 'ncm' ? '网易云' : (t.source === 'local' ? '本机文件' : '直链'));
    const together = DB.together && DB.together.cid === cid;
    const lrcInfo = lyricInfo(t);
    const noLrc = lrcInfo.state === 'podcast' || lrcInfo.state === 'loading' || lrcInfo.state === 'idle' || lrcInfo.state === 'fail' || lrcInfo.state === 'none' || !lrcInfo.lines || !lrcInfo.lines.length || (lrcInfo.lines.length === 1 && /^\s*暂无歌词\s*$/.test(lrcInfo.lines[0].text || ''));
    return '<div class="mu-play">' +
      '<section class="mu-now-hero" style="--mu-art:url(\'' + esc(trackCoverSrc(t)) + '\')">' +
        '<div class="mu-now-glow" aria-hidden="true"></div>' +
        '<div class="mu-now-art">' +
          '<span class="mu-now-vinyl" aria-hidden="true"></span>' +
          coverImg(t, 'mu-now-cov') +
          '<span class="mu-hero-tag">' + esc(srcLabel) + '</span>' +
        '</div>' +
        '<div class="mu-now-meta">' +
          '<h3>' + esc(t.title) + '</h3>' +
          '<p>' + esc((t.artist || '未知歌手') + (t.album ? ' · ' + t.album : '')) + '</p>' +
          '<div class="mu-now-chips">' +
            '<span class="mu-chip hot">' + esc(srcLabel) + '</span>' +
            '<span class="mu-chip">' + esc(M.modeLabel(DB.mode)) + '</span>' +
            (together ? '<button type="button" class="mu-chip hot mu-chip-link" data-mu="together-dm" data-id="' + esc(cid) + '">' + esc(contactName(cid)) + ' 一起听中 ›</button>' : '') +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="mu-card mu-lyrics-card">' +
        '<div class="mu-lrc-tools"><span>' + ico('quote') + '歌词</span><button type="button" class="mu-mini-link" data-mu="excerpt">摘一句</button></div>' +
        (ex ? '<div class="mu-excerpt"><span>' + esc(contactName(ex.cid || cid)) + ' 摘的</span><p>' + esc(ex.text) + '</p></div>' : '') +
        '<div class="mu-lyrics' + (noLrc ? ' is-empty' : '') + '" id="mu-lyrics" aria-label="歌词">' + lyricsHtml(t) + '</div>' +
      '</section>' +
      '<section class="mu-card mu-controls mu-controls-v2">' +
        '<div class="mu-progress"><div class="mu-time"><span id="mu-tc">0:00</span><span id="mu-td">' + esc(durText(t.dur)) + '</span></div>' +
        '<input type="range" class="mu-range" id="mu-seek" min="0" max="1000" value="0" step="1" aria-label="播放进度"></div>' +
        '<div class="mu-transport">' +
          '<button type="button" class="mu-ctl" data-mu="mode" aria-label="切换播放模式" title="' + esc(M.modeLabel(DB.mode)) + '">' + modeIco(DB.mode) + '</button>' +
          '<button type="button" class="mu-ctl" data-mu="prev" aria-label="上一首">' + ico('prev') + '</button>' +
          '<button type="button" class="mu-play-btn" data-mu="play" id="mu-play-main" aria-label="播放 / 暂停">' + ico('play') + ico('pause') + '</button>' +
          '<button type="button" class="mu-ctl" data-mu="next" aria-label="下一首">' + ico('next') + '</button>' +
          '<button type="button" class="mu-ctl" data-mu="queue" aria-label="播放队列">' + ico('list') + '</button>' +
        '</div>' +
        '<div class="mu-secondary">' +
          '<button type="button" class="mu-sec-btn' + (t.fav ? ' on' : '') + '" data-mu="fav" aria-pressed="' + (t.fav ? 'true' : 'false') + '">' + ico('heart') + '<span>' + (t.fav ? '已收藏' : '收藏') + '</span></button>' +
          '<button type="button" class="mu-sec-btn" data-mu="add-pl">' + ico('plus') + '<span>歌单</span></button>' +
          '<button type="button" class="mu-sec-btn" data-mu="queue-next">' + ico('list') + '<span>下一首播</span></button>' +
          '<button type="button" class="mu-sec-btn" data-mu="track-menu" data-id="' + esc(t.id) + '" data-ctx="play">' + ico('more') + '<span>更多</span></button>' +
        '</div>' +
        '<div class="mu-volume"><span>音量</span><input type="range" class="mu-range" id="mu-vol" min="0" max="100" value="' + esc(String(DB.volume)) + '" step="1" aria-label="音量"><em id="mu-vol-text">' + esc(String(DB.volume)) + '</em></div>' +
      '</section>' +
      companionStripHtml(cid) +
      '</div>';
  }

  /* ---------------- 曲库 ---------------- */
  function libCounts() {
    const total = DB.tracks.length;
    const local = DB.tracks.filter(function (t) { return t.source === 'local'; }).length;
    const fav = DB.tracks.filter(function (t) { return t.fav; }).length;
    return { total: total, local: local, fav: fav };
  }
  function libSegHtml() {
    return '<div class="mu-seg" role="tablist" aria-label="曲库分类">' +
      '<button type="button" class="' + (UI.libSeg === 'tracks' ? 'on' : '') + '" data-mu="lib-seg" data-v="tracks" aria-selected="' + (UI.libSeg === 'tracks' ? 'true' : 'false') + '">歌曲</button>' +
      '<button type="button" class="' + (UI.libSeg === 'pl' ? 'on' : '') + '" data-mu="lib-seg" data-v="pl" aria-selected="' + (UI.libSeg === 'pl' ? 'true' : 'false') + '">歌单</button>' +
      '</div>';
  }
  function renderLib() {
    const c = libCounts();
    const defs = [['all', '全部'], ['fav', '我喜欢'], ['recent', '最近播放'], ['ncm', '网易云'], ['local', '本机导入']];
    const hasAny = c.total > 0 || !!String(UI.libKw || '').trim();
    const hasNcm = DB.tracks.some(function (t) { return t && t.source === 'ncm' && t.nid; });
    return '<div class="mu-lib">' +
      (hasAny ? '<label class="mu-search">' + ico('search') +
        '<input id="mu-lib-kw" type="search" value="' + esc(UI.libKw || '') + '" placeholder="搜曲库里的歌名 / 歌手" maxlength="40" autocomplete="off"></label>' : '') +
      '<div class="mu-lib-row">' + libSegHtml() +
        (hasAny ? '<span class="mu-stat">' + c.total + ' 首 · 本机 ' + c.local + ' · 喜欢 ' + c.fav + '</span>' : '') +
      '</div>' +
      (hasAny ? '<div class="mu-filter" role="tablist">' +
        defs.map(function (d) { return '<button type="button" class="mu-chip-btn' + (UI.libFilter === d[0] ? ' on' : '') + '" data-mu="lib-filter" data-v="' + d[0] + '">' + d[1] + '</button>'; }).join('') +
        (hasNcm ? '<button type="button" class="mu-chip-btn mu-vip-drop" data-mu="vip-drop" title="检测并移除曲库里的会员 / 无法免费播放的歌曲">' + (UI.vipScanning ? '检测中…' : '移除会员音乐') + '</button>' : '') +
      '</div>' : '') +
      (hasAny ? '<div class="mu-lib-import">' +
        '<button type="button" class="mu-btn ghost sm" data-mu="pick-local">' + ico('plus') + '批量导入本机音频</button>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="pick-local-dir">导入文件夹</button>' +
      '</div>' : '') +
      '<div class="mu-drop" id="mu-drop" hidden><b>把本机音频 / 文件夹拖到这里</b><em>可多选或拖入整个文件夹 · 只存在这台设备</em></div>' +
      '<div class="mu-list" id="mu-lib-list">' + libListHtml() + '</div>' +
      '</div>';
  }
  function renderLibListOnly() {
    if (!alive() || UI.tab !== 'lib') return;
    const box = UI.root.querySelector('#mu-lib-list');
    if (box) box.innerHTML = libListHtml();
    const c = libCounts();
    const stat = UI.root.querySelector('.mu-stat');
    if (stat) stat.textContent = c.total + ' 首 · 本机 ' + c.local + ' · 喜欢 ' + c.fav;
  }

  /* ---------------- 歌单 ---------------- */
  function ncmListsHtml() {
    let html = '<section class="mu-card mu-ncm-pl"><div class="mu-card-head"><b>网易云歌单</b><span class="mu-card-side">' +
      (DB.ncmCookie && ncmBase() ? '<button type="button" class="mu-mini-link" data-mu="ncm-lists">' + (UI.ncmBusy === 'lists' ? '正在取…' : '刷新我的歌单') + '</button>' : '') +
      '</span></div>';
    if (DB.ncmLists.length) {
      html += DB.ncmLists.map(function (p) {
        return '<button type="button" class="mu-ncm-pl-row" data-mu="import-own-pl" data-id="' + esc(p.id) + '" data-name="' + esc(p.name) + '">' +
          coverImg({ id: 'npl_' + p.id, title: p.name, cover: p.cover }, 'mu-row-cov') +
          '<span class="mu-row-main"><b>' + esc(p.name) + '</b><em>' + (p.count ? p.count + ' 首' : '歌单') + ' · 点右侧导入曲库</em></span>' +
          '<span class="mu-mini-link">导入</span></button>';
      }).join('');
    } else {
      html += '<p class="mu-card-note">' + (DB.ncmCookie && ncmBase()
        ? '还没有我的歌单，点「刷新我的歌单」获取。'
        : '在设置里填 MUSIC_U 与接口地址后，可以在这里刷新并导入你的网易云歌单。') + '</p>';
    }
    html += '</section>';
    return html;
  }
  function renderPl() {
    if (UI.plId) {
      const p = DB.playlists.filter(function (x) { return x.id === UI.plId; })[0];
      if (!p) { UI.plId = ''; return renderPl(); }
      const tracks = p.trackIds.map(trackById).filter(Boolean);
      const covers = tracks.slice(0, 4);
      const totalSec = tracks.reduce(function (s, t) { return s + Math.max(0, Number(t.dur) || 0); }, 0);
      const durTextAll = totalSec > 0
        ? (totalSec >= 3600 ? Math.floor(totalSec / 3600) + ' 小时 ' + Math.round((totalSec % 3600) / 60) + ' 分钟' : Math.max(1, Math.round(totalSec / 60)) + ' 分钟')
        : '';
      const meta = [tracks.length + ' 首'].concat(durTextAll ? [durTextAll] : []).concat(['创建于 ' + dayTime(p.createdAt).split(' ')[0]]).join(' · ');
      const coverCollage = '<span class="mu-pl-covs mu-pl-hero-covs">' +
        (covers.length ? covers.map(function (t) { return '<span class="mu-pl-cv">' + coverImg(t, 'mu-cv-fill') + '</span>'; }).join('') : '<span class="mu-pl-cv empty">' + ico('note') + '</span>') + '</span>';
      return '<div class="mu-pl-detail">' +
        '<button type="button" class="mu-pl-crumb" data-mu="pl-back">' + ico('back') + '全部歌单</button>' +
        '<section class="mu-pl-hero">' +
          '<div class="mu-pl-hero-glow" aria-hidden="true"></div>' +
          coverCollage +
          '<div class="mu-pl-hero-info">' +
            '<h3>' + esc(p.name) + '</h3>' +
            '<p>' + esc(meta) + '</p>' +
            '<div class="mu-pl-hero-tools">' +
              '<button type="button" class="mu-mini-link" data-mu="pl-rename">改名</button>' +
              '<button type="button" class="mu-mini-link danger" data-mu="pl-del">删除</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<div class="mu-pl-acts">' +
          '<button type="button" class="mu-btn primary" data-mu="pl-play"' + (tracks.length ? '' : ' disabled') + '>' + ico('play') + '播放全部</button>' +
          '<button type="button" class="mu-btn ghost" data-mu="pl-shuffle"' + (tracks.length ? '' : ' disabled') + '>' + modeIco('shuffle') + '随机播放</button>' +
        '</div>' +
        (tracks.length ? '<div class="mu-list mu-pl-tracks">' + tracks.map(function (t) { return trackRowHtml(t, 'pl:' + p.id); }).join('') + '</div>'
          : '<div class="mu-empty"><span class="mu-empty-ic">' + ico('note') + '</span><b>这本歌单还是空的</b><em>去曲库点歌曲右边的「⋯」→「加入歌单」，或在「发现」里导入网易云歌单</em><div class="mu-empty-acts"><button type="button" class="mu-btn ghost sm" data-mu="pl-back">回歌单列表</button></div></div>') +
        '</div>';
    }
    let html = '<div class="mu-lib mu-pl">' +
      '<div class="mu-lib-bar">' + libSegHtml() +
        '<button type="button" class="mu-btn ghost sm" data-mu="new-pl">' + ico('plus') + '新建歌单</button>' +
      '</div>';
    if (!DB.playlists.length) {
      html += '<div class="mu-empty"><span class="mu-empty-ic">' + ico('list') + '</span><b>还没有歌单</b><em>把常听的歌整理成一张自己的唱片，或在「发现」导入网易云榜单 / 歌单链接</em><div class="mu-empty-acts"><button type="button" class="mu-btn primary sm" data-mu="new-pl">' + ico('plus') + '新建歌单</button></div></div>';
    } else {
      html += '<div class="mu-pl-grid">' + DB.playlists.map(function (p) {
        const tr = p.trackIds.map(trackById).filter(Boolean);
        const covers = tr.slice(0, 4);
        return '<button type="button" class="mu-pl-card" data-mu="open-pl" data-id="' + esc(p.id) + '">' +
          '<span class="mu-pl-covs">' + (covers.length ? covers.map(function (t) { return '<span class="mu-pl-cv">' + coverImg(t, 'mu-cv-fill') + '</span>'; }).join('') : '<span class="mu-pl-cv empty">' + ico('note') + '</span>') + '</span>' +
          '<b>' + esc(p.name) + '</b><em>' + tr.length + ' 首 · ' + esc(dayTime(p.createdAt).split(' ')[0]) + '</em></button>';
      }).join('') + '</div>';
    }
    html += ncmListsHtml();
    html += '</div>';
    return html;
  }

  /* ---------------- 设置 ---------------- */
  function settingRow(label, key, unit, hint, min, max, step) {
    const s = cfgOf(selectedCid());
    return '<label class="mu-set-row"><span class="mu-set-k"><b>' + esc(label) + '</b><em>' + esc(hint || '') + '</em></span>' +
      '<span class="mu-set-ctrl"><input type="number" inputmode="decimal" class="mu-set-num" data-mu-set="' + esc(key) + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + esc(String(s[key])) + '"><i>' + esc(unit) + '</i></span></label>';
  }
  function ncmAccountHtml() {
    const prof = DB.ncmProfile;
    const status = prof ? ('已连接 · ' + esc(prof.nickname || '网易云用户')) : (DB.ncmCookie ? '已填 Cookie' : '未登录');
    let html = '<section class="mu-card mu-acc mu-ncm-card' + (UI.ncmOpen ? ' open' : '') + '">' +
      '<button type="button" class="mu-acc-head" data-mu="toggle-ncm" aria-expanded="' + (UI.ncmOpen ? 'true' : 'false') + '">' +
      '<b>网易云账号（可选）</b><span class="mu-card-side">' + status + '</span><i class="mu-chev">›</i></button>';
    if (UI.ncmOpen) {
      html += '<div class="mu-acc-body mu-ncm-body">' +
        '<label class="mu-field"><span>MUSIC_U Cookie<em>只保存在本机，用于日推 / 我的歌单 / 播客节目详情与会员曲播放地址</em></span>' +
          '<input id="mu-ncm-cookie" type="password" maxlength="4000" autocomplete="off" placeholder="粘贴 MUSIC_U=... 或只粘值" value="' + esc(DB.ncmCookie) + '"></label>' +
        '<label class="mu-field"><span>网易云接口地址<em>你自己的 NeteaseCloudMusicApi 地址（用于登录 / 日推 / 我的歌单 / 播客电台解析 / 会员曲播放地址）</em></span>' +
          '<input id="mu-ncm-api" type="text" maxlength="300" autocomplete="off" placeholder="https://你的接口地址" value="' + esc(DB.ncmApi) + '"></label>' +
        '<div class="mu-ncm-acts">' +
          '<button type="button" class="mu-btn primary sm" data-mu="ncm-save">保存并测试</button>' +
          '<button type="button" class="mu-btn ghost sm" data-mu="ncm-logout">清除账号</button>' +
        '</div>' +
        (UI.ncmSay ? '<p class="mu-card-note mu-ncm-say">' + esc(UI.ncmSay) + '</p>' : '') +
        '<p class="mu-card-note">不登录也能搜索和播放网易云免费歌曲（走官方免费外链）。填了 Cookie 与接口地址后可以看每日推荐、导入自己的歌单、解析并导入网易云播客 / 电台节目，也会通过你的接口按账号权益获取播放地址：账号本身有 VIP 权益时可听会员曲，非会员只拿到试听 / 空地址，不绕过会员付费；接口不可用或未登录自动回退官方免费外链。</p>' +
        '</div>';
    }
    html += '</section>';
    return html;
  }
  function aboutHtml() {
    let html = '<section class="mu-card mu-acc mu-about-card' + (UI.aboutOpen ? ' open' : '') + '">' +
      '<button type="button" class="mu-acc-head" data-mu="toggle-about" aria-expanded="' + (UI.aboutOpen ? 'true' : 'false') + '">' +
      '<b>关于音乐</b><span class="mu-card-side">网易云 · 本地存储</span><i class="mu-chev">›</i></button>';
    if (UI.aboutOpen) {
      html += '<div class="mu-acc-body">' +
        '<p><b>非官方声明</b>：非官方，第三方公开接口，仅供个人学习 / 试听；音乐版权归网易云及版权方所有。</p>' +
        '<p><b>搜索与播放</b>：搜索与歌词走第三方公开接口（vkeys / i-meto / 公开 meting 等）；未登录时播放走网易云官方免费外链，填了自己的 NeteaseCloudMusicApi 与 MUSIC_U 后按账号权益通过接口取播放地址，取不到完整地址自动回退免费外链。</p>' +
        '<p><b>不绕过付费</b>：不保存网易云音频文件、不提供下载、不收费、不挂广告、不冒充官方；会员曲能不能听由网易云按你自己的账号权益决定，不破解、不绕过会员付费。</p>' +
        '<p><b>链接导入</b>：粘贴网易云歌曲 ID、歌曲 / 歌单 / 播客节目 / 电台主页链接即可识别导入，也可以直接导入热歌榜等公开榜单。</p>' +
        '<p><b>本地数据</b>：曲库、歌单、收藏、一起听记录保存在本机；本机导入的音频只存在本机 IndexedDB，不上传。</p>' +
        '</div>';
    }
    html += '</section>';
    return html;
  }
  function accGroupHtml(g, title, side, rows) {
    const open = UI.openGroup === g;
    return '<section class="mu-card mu-acc' + (open ? ' open' : '') + '">' +
      '<button type="button" class="mu-acc-head" data-mu="set-group" data-g="' + g + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<b>' + esc(title) + '</b><span class="mu-card-side">' + esc(side) + '</span><i class="mu-chev">›</i></button>' +
      (open ? '<div class="mu-acc-body">' + rows + '</div>' : '') +
      '</section>';
  }
  function renderTogether() {
    const cid = selectedCid();
    const contacts = contactList();
    const actions = DB.actions.filter(function (a) { return a.cid === cid; }).slice(0, 8);
    const taFavIds = (DB.taFavs[cid] || []).map(trackById).filter(Boolean);
    const name = contactName(cid);
    const nowT = currentTrack();
    const together = !!(DB.together && DB.together.cid === cid);
    const inv = latestInvite(cid);
    let cur = 0;
    try { cur = waveformTime(); } catch (e) { cur = Number(DB && DB.currentTime) || 0; }
    const dur = nowT ? effectiveDur(nowT) : 0;
    if (dur > 0) cur = M.clamp(cur, 0, dur);
    if (nowT && nowT.source === 'ncm' && nowT.kind !== 'podcast') {
      const li = lyricInfo(nowT);
      if (li.state === 'idle') ensureLyrics(nowT);
    }
    const lyr = dmTogetherLyrics(nowT, cur);
    if (!nowT) { lyr.cur = '共享一副耳机，从一首歌开始'; lyr.next = ''; }
    const pct = dur > 0 ? Math.min(100, Math.max(0, cur / dur * 100)) : 0;
    const cover = nowT ? trackCoverSrc(nowT) : '';
    let chip = '<span class="mu-tg-state"><i></i>未开始</span>';
    let note = esc(name) + ' 现在没在陪你听';
    let acts = '<button type="button" class="mu-tg-btn primary" data-mu="invite">' + ico('headphones') + '<span>邀 TA 一起听</span></button>';
    if (together) {
      chip = '<span class="mu-tg-state on"><i></i>一起听中</span>';
      note = '从 ' + hm(DB.together.at) + ' 开始 · 曲终会按概率接管';
      acts = '<button type="button" class="mu-tg-btn" data-mu="together-dm" data-id="' + esc(cid) + '">' + ico('chat') + '<span>聊一聊</span></button>' +
        '<button type="button" class="mu-tg-btn danger" data-mu="end-together">' + ico('close') + '<span>结束一起听</span></button>';
    } else if (inv && inv.state === 'pending' && inv.by === 'ta') {
      chip = '<span class="mu-tg-state on"><i></i>等你回答</span>';
      note = esc(name) + ' 邀你一起听' + (inv.trackTitle ? '《' + esc(inv.trackTitle) + '》' : '') + '，要不要一起听一会儿？';
      acts = '<button type="button" class="mu-tg-btn primary" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="accepted">答应</button>' +
        '<button type="button" class="mu-tg-btn" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="later">等一会儿</button>' +
        '<button type="button" class="mu-tg-btn" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="rejected">婉拒</button>';
    } else if (inv && inv.state === 'pending' && inv.by === 'me') {
      chip = '<span class="mu-tg-state"><i></i>等待回应</span>';
      note = '已邀请 ' + esc(name) + ' 一起听，等 TA 回答…';
      acts = '';
    } else if (inv && inv.state === 'later') {
      chip = '<span class="mu-tg-state"><i></i>等一会儿</span>';
      note = inv.by === 'ta' ? '你说等一会儿，过一阵 TA 会再问你要不要一起听' : esc(name) + ' 说等一会儿，想好了会回来一起听';
      acts = inv.by === 'ta' ? '' : '<button type="button" class="mu-tg-btn primary" data-mu="invite">' + ico('headphones') + '<span>再问一次</span></button>';
    } else if (inv && inv.state === 'rejected' && inv.by === 'me') {
      chip = '<span class="mu-tg-state"><i></i>这次婉拒了</span>';
      note = esc(name) + ' 这次婉拒了，过一会儿可以再问问 TA';
    }
    const sub = nowT ? ((nowT.artist || '未知歌手') + (nowT.album ? ' · ' + nowT.album : '')) : '挑一首歌，和 ' + name + ' 一起听';
    const artStyle = cover ? ' style="--mu-tg-art:url(\'' + esc(cover) + '\')"' : '';
    return '<div class="mu-together">' +
      '<section class="mu-tg-stage' + (together ? ' is-on' : '') + '" id="mu-tg-stage"' + artStyle + '>' +
        '<span class="mu-tg-bg" aria-hidden="true"></span>' +
        '<div class="mu-tg-top">' +
          '<span class="mu-tg-brand"><span class="mu-dt-eq" aria-hidden="true"><i></i><i></i><i></i></span>和 ' + esc(name) + ' 一起听</span>' +
          chip +
        '</div>' +
        '<div class="mu-tg-pair" aria-hidden="true">' +
          '<span class="mu-tg-face">' + myAvatarHtml('mu-ava') + '</span>' +
          '<span class="mu-tg-link">' + ico('heart') + '</span>' +
          '<span class="mu-tg-face ta">' + avatarHtml(cid, 'mu-ava') + '</span>' +
        '</div>' +
        '<div class="mu-tg-deck">' +
          '<span class="mu-tg-halo" aria-hidden="true"></span>' +
          '<button type="button" class="mu-tg-disc' + (nowT ? '' : ' is-empty') + '" data-mu-tab="play" aria-label="打开播放页">' +
            (nowT ? coverImg(nowT, 'mu-tg-cov') : ico('headphones')) +
          '</button>' +
          (nowT ? '<button type="button" class="mu-tg-play" data-mu="play" aria-label="播放 / 暂停">' + ico('play') + ico('pause') + '</button>' : '') +
        '</div>' +
        '<div class="mu-tg-song">' +
          '<h3>' + esc(nowT ? nowT.title : '选一首歌，和 TA 一起听') + '</h3>' +
          '<p>' + esc(sub) + '</p>' +
        '</div>' +
        '<div class="mu-tg-lyricbox">' +
          '<b class="mu-dt-lyric" id="mu-dt-lyric">' + esc(lyr.cur) + '</b>' +
          '<span class="mu-dt-next" id="mu-dt-next"' + (lyr.next ? '' : ' hidden') + '>' + esc(lyr.next) + '</span>' +
        '</div>' +
        '<div class="mu-dt-prog mu-tg-prog">' +
          '<span class="mu-dt-time" id="mu-dt-time">' + esc(nowT ? (M.formatTime(cur) + ' / ' + durText(dur)) : '') + '</span>' +
          '<span class="mu-dt-bar"><i id="mu-dt-fill" style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '</div>' +
        (note ? '<div class="mu-tg-note">' + note + '</div>' : '') +
        (acts ? '<div class="mu-tg-acts">' + acts + '</div>' : '') +
      '</section>' +
      '<section class="mu-card mu-set-contact mu-tg-contact">' +
        '<div class="mu-card-head"><b>和谁一起听</b><span class="mu-card-side">按联系人各自保存</span></div>' +
        '<div class="mu-contact-chips">' + contacts.map(function (ct) {
          return '<button type="button" class="mu-contact-chip' + (ct.id === cid ? ' on' : '') + '" data-mu="sel-cid" data-id="' + esc(ct.id) + '">' + avatarHtml(ct.id, 'mu-ava sm') + '<span>' + esc(contactName(ct.id)) + '</span></button>';
        }).join('') + '</div>' +
      '</section>' +
      '<section class="mu-card mu-tafav"><div class="mu-card-head"><b>' + esc(name) + ' 的收藏</b><span class="mu-card-side">' + taFavIds.length + ' 首</span></div>' +
        (taFavIds.length ? '<div class="mu-list">' + taFavIds.slice().reverse().map(function (t) { return trackRowHtml(t, 'tafav:' + cid); }).join('') + '</div>' : '<p class="mu-card-note">TA 听到喜欢的歌、按概率会收进来。</p>') +
      '</section>' +
      (actions.length ? '<section class="mu-card mu-actions-card"><div class="mu-card-head"><b>陪伴记录</b><span class="mu-card-side">' + esc(name) + '</span></div>' +
        actions.map(function (a) { return '<div class="mu-act-row"><i></i><span>' + esc(a.text) + '</span><em>' + esc(hm(a.at)) + '</em></div>'; }).join('') + '</section>' : '') +
      accGroupHtml('invite', '邀请概率', name,
        settingRow('主动邀你概率', 'invitePct', '%', '正在听歌时按这个概率开口', 0, 100) +
        settingRow('邀请冷却', 'coolMin', '分钟', '两次邀请之间至少隔这么久', 1, 720, 0.5) +
        settingRow('你邀 TA · 答应', 'acceptPct', '%', '问 TA 要不要一起听', 0, 100) +
        settingRow('你邀 TA · 等一会儿', 'laterPct', '%', '剩下的是婉拒', 0, 100)) +
      accGroupHtml('end', '曲终接管', '每首放完掷一次',
        settingRow('替你切下一首', 'nextPct', '%', '', 0, 100) +
        settingRow('随机挑一首', 'randomPct', '%', '', 0, 100) +
        settingRow('换播放模式', 'modePct', '%', '', 0, 100) +
        settingRow('暂停再恢复', 'pausePct', '%', '停几秒再继续放', 0, 100) +
        settingRow('预订下一首', 'reservePct', '%', '把某一首排到下一首', 0, 100)) +
      accGroupHtml('listen', '听歌时', name,
        settingRow('把歌收进 TA 的收藏', 'favPct', '%', '', 0, 100) +
        settingRow('摘一句歌词', 'lyricPct', '%', '每首开始掷一次', 0, 100) +
        settingRow('最多摘几句', 'lyricMax', '句', '1~4 句随机取', 1, 4) +
        '<label class="mu-set-row"><span class="mu-set-k"><b>互动同步到聊天</b><em>邀请、摘句、收藏和接管都发到与 TA 的聊天</em></span>' +
        '<button type="button" class="mu-toggle' + (cfgOf(cid).autoChat ? ' on' : '') + '" data-mu="set-toggle" data-k="autoChat" role="switch" aria-checked="' + (cfgOf(cid).autoChat ? 'true' : 'false') + '"><i></i></button></label>' +
        '<button type="button" class="mu-btn ghost sm" data-mu="set-reset">恢复这位联系人的默认设置</button>') +
      '</div>';
  }
  function setProfileCardHtml() {
    const p = profileOf();
    const ava = myAvatarSrc();
    const stats = profileStats();
    const c = libCounts();
    const avaHtml = '<span class="mu-set-me-ava' + (ava ? ' has-img' : '') + '"' + (ava ? ' style="background-image:url(\'' + esc(ava) + '\')"' : '') + '>' + (ava ? '' : esc(myDisplayName().slice(0, 1) || '我')) + '</span>';
    return '<button type="button" class="mu-set-me theme-' + esc(p.theme || 'mono') + '" data-mu="edit-profile">' +
      (p.banner ? '<span class="mu-set-me-banner" style="background-image:url(\'' + esc(p.banner) + '\')"></span>' : '') +
      '<span class="mu-set-me-in">' + avaHtml +
        '<span class="mu-set-me-txt"><b>' + esc(myDisplayName()) + '</b>' +
          '<span>' + esc(myHandle() + ' · ' + stats.plays + ' 次播放 · ' + c.fav + ' 首收藏') + '</span></span>' +
        '<span class="mu-set-me-go">编辑主页 ›</span>' +
      '</span></button>';
  }
  function colorRow(label, hint, key, defVal) {
    const l = lookOf();
    const val = l[key] || defVal;
    return '<div class="mu-color-row">' +
      '<span class="mu-color-k"><b>' + label + '</b><em>' + hint + '</em></span>' +
      '<span class="mu-color-ctl">' +
        '<input type="color" data-mu="look-color" data-k="' + key + '" value="' + esc(val) + '" aria-label="' + esc(label) + '">' +
        '<button type="button" class="mu-color-reset" data-mu="look-reset" data-k="' + key + '"' + (l[key] ? '' : ' disabled') + '>默认</button>' +
      '</span>' +
    '</div>';
  }
  function lookHtml() {
    const l = lookOf();
    const img = dmBgImgSrc(l);
    const previewStyle = (l.dmBg || img) ? '' : '';
    return '<section class="mu-card mu-look">' +
      '<div class="mu-card-head"><b>美化</b><span class="mu-card-side">自由调色 · 私信背景</span></div>' +
      '<div class="mu-look-block">' +
        '<span class="mu-look-k">应用主色<em>按钮 / 选中态 / 链接 / 我的气泡都跟着走；不选就是黑白灰</em></span>' +
        colorRow('主色', '默认 #1c1c1e', 'accent', '#1c1c1e') +
      '</div>' +
      '<div class="mu-look-block">' +
        '<span class="mu-look-k">页面背景<em>浅色模式下生效；选深色会自动换成深色卡片与浅色文字</em></span>' +
        colorRow('背景色', '默认 #f6f6f8', 'bg', '#f6f6f8') +
      '</div>' +
      '<div class="mu-look-block">' +
        '<span class="mu-look-k">私信背景<em>颜色和图片都设置时优先显示图片</em></span>' +
        colorRow('私信底色', '默认透明', 'dmBg', '#f6f6f8') +
        '<div class="mu-look-imgrow">' +
          '<button type="button" class="mu-look-chip" data-mu="look-dm-img">' + ico('camera') + (l.dmBgImg ? '更换图片' : '上传图片') + '</button>' +
          (l.dmBgImg ? '<button type="button" class="mu-look-chip" data-mu="look-dm-img-clear">清除图片</button>' : '') +
          (img ? '<span class="mu-look-thumb" style="background-image:url(\'' + esc(img) + '\')" aria-hidden="true"></span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="mu-look-block">' +
        '<span class="mu-look-k">我的气泡<em>不选就跟着主色走；文字颜色自动按深浅切换</em></span>' +
        colorRow('气泡色', '默认跟随主色', 'dmBubble', '#1c1c1e') +
      '</div>' +
      '<div class="mu-look-preview' + (l.dmBg || img ? ' has-bg' : '') + '"' + previewStyle + ' aria-hidden="true">' +
        '<span class="mu-look-bub ta">今晚一起听歌吗？</span>' +
        '<span class="mu-look-bub me">好呀，把你最近喜欢的那首分享给我。</span>' +
      '</div>' +
      '<div class="mu-look-foot"><button type="button" class="mu-btn ghost sm" data-mu="look-reset-all">恢复默认黑白</button></div>' +
    '</section>';
  }
  function renderSet() {
    const c = libCounts();
    return '<div class="mu-set">' +
      setProfileCardHtml() +
      lookHtml() +
      ncmAccountHtml() +
      '<section class="mu-card mu-acc">' +
        '<button type="button" class="mu-acc-head" data-mu-tab="together">' +
          '<b>一起听 · 概率设置</b><span class="mu-card-side">邀请 / 曲终接管 / 听歌时</span><i class="mu-chev">›</i></button>' +
      '</section>' +
      aboutHtml() +
      '<section class="mu-card">' +
        '<div class="mu-card-head"><b>本机音乐数据</b><span class="mu-card-side">' + c.total + ' 首 · 本机 ' + c.local + ' 首</span></div>' +
        '<p class="mu-card-note">清空会删除本机音频、曲库、歌单、播放记录、一起听记录、私信、我的主页资料、设置和账号 Cookie，不影响聊天与其它应用。</p>' +
        '<button type="button" class="mu-btn danger sm" data-mu="clear-all">' + ico('trash') + '清空音乐数据</button>' +
      '</section>' +
      '</div>';
  }

  /* ---------------- 私信页 ---------------- */
  function dmMsgPreview(m) {
    if (!m || m.from === 'sys' || m.type === 'sys') return '';
    if (m.type === 'track') return '[分享歌曲] ' + (m.trackTitle || m.text || '');
    if (m.type === 'invite') return '[一起听] ' + (m.trackTitle || m.text || '');
    if (m.type === 'img') return m.text || '[图片]';
    if (m.type === 'video') return m.text || '[视频]';
    return String(m.text || '').trim();
  }
  /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
  function dmMusicHeartHtml(cid, m) {
    if (POV || !m || m.from !== 'ta' || m.viaPhone) return '';
    const Hrt = window.Y && window.Y.heart;
    if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
    const hr = Hrt.forMessage('music', cid, {
      id: m.id, at: m.at, from: m.from, kind: m.type || m.kind || 'text',
      text: m.text || m.trackTitle || m.img || ''
    });
    return hr ? Hrt.html(hr, 'mu-dm-hr') : '';
  }
  function renderDmMsgHtml(cid, m, mi, isNew) {
    if (m.recalled) return '<div class="mu-dm-sys">' + (m.from === 'me' ? '你' : esc(contactName(cid))) + '撤回了一条消息</div>';
    if (m.from === 'sys' || m.type === 'sys') return '<div class="mu-dm-sys">' + esc(m.text || '') + '</div>';
    const mine = m.from === 'me';
    let inner = '';
    const qHtml = (m.quote && (m.quote.text || m.quote.img))
      ? '<div class="mu-dm-quote"><b>' + esc(m.quote.from === 'me' ? '我' : contactName(cid)) + '</b><span>' + esc(String(m.quote.text || '').slice(0, 120)) + '</span></div>'
      : '';
    if (m.fwdCard) {
      const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(m.fwdCard, m.fwd) : '';
      inner = '<div class="mu-dm-bubble mu-dm-fwd-card">' + fcHtml + '</div>';
    } else if (m.type === 'track') {
      const tr = dmTrackForMsg(m);
      inner = '<div class="mu-dm-card mu-dm-track">' +
        '<div class="mu-dm-card-main" data-mu="dm-play" data-id="' + esc(tr.id) + '" role="button" tabindex="0">' +
          coverImg(tr, 'mu-row-cov') +
          '<span class="mu-dm-card-txt"><em class="mu-dm-card-tag">分享歌曲</em><b>' + esc(tr.title) + '</b><span>' + esc(tr.artist || '未知歌手') + '</span></span>' +
          '<span class="mu-dm-card-play">' + ico('play') + '</span>' +
        '</div></div>';
    } else if (m.type === 'invite') {
      const inv = inviteById(m.inviteId);
      const tr = dmTrackForMsg(m);
      const stateTxt = inv ? inviteStateText(inv) : '邀请已结束';
      const canAnswer = !!(inv && inv.state === 'pending' && inv.by === 'ta');
      const live = !!(inv && (inv.state === 'pending' || inv.state === 'later' || inv.state === 'accepted'));
      const acts = canAnswer
        ? '<div class="mu-dm-card-acts">' +
            '<button type="button" class="mu-btn primary" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="accepted">答应</button>' +
            '<button type="button" class="mu-btn ghost" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="later">等会儿</button>' +
            '<button type="button" class="mu-btn ghost" data-mu="inv-answer" data-id="' + esc(inv.id) + '" data-v="rejected">婉拒</button>' +
          '</div>'
        : '';
      inner = '<div class="mu-dm-card mu-dm-invite">' +
        '<div class="mu-dm-card-main" data-mu="dm-play" data-id="' + esc(tr.id) + '" role="button" tabindex="0">' +
          coverImg(tr, 'mu-row-cov') +
          '<span class="mu-dm-card-txt"><em class="mu-dm-card-tag">' + (mine ? '我邀请一起听' : '邀请你一起听') + '</em><b>' + esc(tr.title) + '</b><span>' + esc(tr.artist || '未知歌手') + '</span></span>' +
          '<span class="mu-dm-card-play">' + ico('headphones') + '</span>' +
        '</div>' +
        '<div class="mu-dm-card-state' + (live ? ' live' : '') + '"><i></i><span>' + esc(stateTxt) + '</span></div>' +
        acts +
      '</div>';
    } else if (m.type === 'gift') {
      const g = (m.gift && typeof m.gift === 'object') ? m.gift : {};
      const name = String(g.name || '').trim() || String(m.text || '').replace(/^\[礼物\]\s*/, '').trim() || '一份礼物';
      const note = String(g.note || g.wish || '').trim();
      const graw = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
      let gi = graw;
      if (gi.indexOf('mref:') === 0) {
        try { const M = window.Y && Y.store && Y.store.media; gi = M ? (M.src(gi) || M.raw(gi) || '') : ''; } catch (e) { gi = ''; }
      }
      const hasImg = !!(gi || graw.indexOf('mref:') === 0);
      const art = (graw && gi) ? '<img src="' + esc(gi) + '" alt="">' : esc(String(g.emoji || '🎁').trim() || '🎁');
      const fen = Math.max(0, Math.round(Number(g.fen) || 0));
      const tag = '礼物' + (fen > 0 ? ' · ¥' + (fen / 100).toFixed(2) : '');
      const ga = window.YanioGiftCard && typeof window.YanioGiftCard.attr === 'function' ? window.YanioGiftCard.attr(g) : '';
      inner = '<div class="mu-dm-card mu-dm-gift"' + (ga ? ' data-ygift="' + esc(ga) + '" role="button" tabindex="0"' : '') + '>' +
        '<span class="mu-dm-gift-art' + (hasImg ? ' has-img' : '') + '" aria-hidden="true">' + art + '</span>' +
        '<span class="mu-dm-gift-main"><em class="mu-dm-card-tag">' + esc(tag) + '</em><b>' + esc(name) + '</b>' +
          (note ? '<span>' + esc(note) + '</span>' : '') + '</span>' +
      '</div>';
    } else if (m.type === 'wenxin') {
      const wq = (m.wenxin && typeof m.wenxin === 'object') ? m.wenxin : {};
      const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      inner = '<div class="mu-dm-bubble mu-dm-wenxin" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="music" data-wxcid="' + esc(String(cid || '')) + '">' +
        '<span class="mu-dm-wx-top"><i>?</i><b>问心 · ' + esc(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
        '<span class="mu-dm-wx-q">' + esc(qtext) + '</span>' +
        (opts.length ? '<span class="mu-dm-wx-opts">' + opts.map(function (o, oi) { return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
      '</div>';
    } else if (m.kind === 'touch' || m.type === 'touch') {
      const tc = (m.touch && typeof m.touch === 'object') ? m.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      inner = '<div class="mu-dm-card mu-dm-touch">' +
        '<span class="mu-dm-touch-top"><i class="mu-dm-touch-ic" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></i><b>触碰</b></span>' +
        (acts.length ? '<span class="mu-dm-touch-acts">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</span>' : '') +
        (note ? '<span class="mu-dm-touch-note">「' + esc(note) + '」</span>' : '') +
      '</div>';
    } else if (m.type === 'video') {
      let vRef = String(m.img || '');
      let pRef = String(m.poster || '');
      try {
        const med = window.Y && window.Y.store && window.Y.store.media;
        if (med && typeof med.src === 'function') {
          if (/^mref:/i.test(vRef)) vRef = med.src(vRef) || '';
          if (/^mref:/i.test(pRef)) pRef = med.src(pRef) || '';
        }
      } catch (e) {}
      const vdur = Number(m.dur) || 0;
      const vdurTxt = vdur > 0 ? Math.floor(vdur / 60) + ':' + ('0' + Math.round(vdur % 60)).slice(-2) : '';
      inner = '<div class="mu-dm-bubble mu-dm-videowrap">' +
        '<video class="mu-dm-video" controls playsinline preload="metadata"' +
          (vRef ? ' src="' + esc(vRef) + '"' : ' data-mu-video="' + esc(String(m.img || '')) + '"') +
          (pRef ? ' poster="' + esc(pRef) + '"' : (m.poster ? ' data-mu-vposter="' + esc(String(m.poster)) + '"' : '')) +
        '></video>' +
        (vdurTxt ? '<span class="mu-dm-video-dur">' + esc(vdurTxt) + '</span>' : '') +
      '</div>';
    } else if (m.type === 'img') {
      let imgRef = String(m.img || '');
      if (/^mref:/i.test(imgRef)) {
        try {
          const med = window.Y && window.Y.store && window.Y.store.media;
          imgRef = (med && typeof med.src === 'function' && med.src(imgRef)) || '';
        } catch (e) { imgRef = ''; }
      }
      inner = '<div class="mu-dm-bubble mu-dm-imgwrap' + (m.snow ? ' mu-dm-snow' : '') + '"><img class="mu-dm-img" src="' + esc(imgRef) + '" alt="' + esc(m.text || '图片') + '" loading="lazy"></div>';
    } else {
      const V = window.YanioVoiceUI;
      const speak = (V && typeof V.btnHTML === 'function' && !mine) || (V && typeof V.btnHTML === 'function' && V.allowMine && V.allowMine() && mine)
        ? V.btnHTML(m.text || '', mine, cid) : '';
      inner = '<div class="mu-dm-bubble">' + qHtml + esc(m.text || '').replace(/\n/g, '<br>') + speak + '</div>';
    }
    const fwdMark = window.Y && Y.util && Y.util.fwdBadgeHtml ? Y.util.fwdBadgeHtml(m) : '';
    const viaMark = (m.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(m, mine ? contactName(cid) : myDisplayName(), 'mu-dm-via') : '';
    const favMark = m.fav ? '<span class="mu-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '';
    const heartHtml = dmMusicHeartHtml(cid, m);
    return '<div class="mu-dm-msg' + (isNew ? ' mu-dm-new' : '') + ' ' + (mine ? 'from-me' : 'from-ta') + '" data-mi="' + mi + '">' +
      (!mine ? avatarHtml(cid, 'mu-ava sm') : '') +
      '<div class="mu-dm-col' + (heartHtml ? ' has-hr' : '') + '">' + inner + viaMark + heartHtml + '</div>' +
      fwdMark + favMark +
      (mine ? myAvatarHtml('mu-ava sm') : '') + '</div>';
  }
  function renderDmMessages(cid) {
    const th = dmOf(cid, false);
    const msgs = th && th.messages ? th.messages : [];
    const pending = th && th.pending ? th.pending : [];
    if (!msgs.length && !pending.length) {
      UI.dmSeenCid = String(cid);
      UI.dmSeenIds = {};
      const t = currentTrack();
      const hasLib = DB.tracks.length > 0;
      return '<div class="mu-dm-empty">' +
        '<span class="mu-dm-empty-ic">' + ico('chat') + '</span>' +
        '<b>和 ' + esc(contactName(cid)) + ' 说点什么吧</b>' +
        '<em>' + (t ? '你正在听《' + esc(t.title) + '》，可以从左下角 + 分享给 TA。' : '直接从输入框聊两句，或者点左下角 + 挑首歌分享。') + '</em>' +
        '<div class="mu-dm-empty-acts">' +
          (hasLib
            ? '<button type="button" class="mu-btn primary sm" data-mu="dm-pick-track">' + ico('library') + '挑首歌分享</button>'
            : '<button type="button" class="mu-btn primary sm" data-mu="dm-share-track">' + ico('note') + '分享当前歌曲</button>') +
        '</div></div>';
    }
    const seenIds = UI.dmSeenCid === String(cid) && UI.dmSeenIds ? UI.dmSeenIds : null;
    const nextSeen = {};
    let html = '';
    let prevAt = 0;
    msgs.forEach(function (m, mi) {
      const isNew = !!(seenIds && m.id && !seenIds[m.id]);
      if (m.id) nextSeen[m.id] = 1;
      if (!prevAt || m.at - prevAt > 8 * 60 * 1000) {
        html += '<div class="mu-dm-day">' + esc(dayTime(m.at)) + '</div>';
      }
      prevAt = m.at;
      html += renderDmMsgHtml(cid, m, mi, isNew);
    });
    UI.dmSeenCid = String(cid);
    UI.dmSeenIds = nextSeen;
    if (pending.length) {
      html += '<div class="mu-dm-msg from-ta">' + avatarHtml(cid, 'mu-ava sm') +
        '<div class="mu-dm-bubble mu-dm-typing" aria-label="对方正在输入"><i></i><i></i><i></i></div></div>';
    }
    return html;
  }
  function renderDmPickList() {
    const kw = String(UI.dmPickKw || '').trim().toLowerCase();
    let list = DB.tracks.slice().sort(function (a, b) {
      return (b.lastPlayAt || 0) - (a.lastPlayAt || 0) || (b.addedAt || 0) - (a.addedAt || 0);
    });
    if (kw) list = list.filter(function (t) { return (t.title + ' ' + t.artist + ' ' + t.album).toLowerCase().indexOf(kw) >= 0; });
    list = list.slice(0, 80);
    if (!list.length) {
      return '<div class="mu-empty mu-empty-slim"><b>' + (kw ? '没找到相关歌曲' : '曲库还是空的') + '</b><em>' + (kw ? '换个关键词试试' : '去发现页搜一首歌，再回来分享给 TA') + '</em></div>';
    }
    return list.map(function (t) {
      return '<button type="button" class="mu-dm-pick-row" data-mu="dm-pick-send" data-id="' + esc(t.id) + '">' +
        coverImg(t, 'mu-row-cov') +
        '<span class="mu-row-main"><b>' + esc(t.title) + '</b><em>' + esc((t.artist || '未知歌手') + (t.album ? ' · ' + t.album : '')) + '</em></span>' +
        '<span class="mu-dm-pick-go">发送</span></button>';
    }).join('');
  }
  function dmStatusLine(cid) {
    const together = !!(DB.together && DB.together.cid === cid);
    const curT = currentTrack();
    if (together) return '一起听中';
    return curT ? '正在听《' + curT.title + '》' : '在线';
  }
  function togetherCardHtml(cid) {
    const t = currentTrack();
    const name = contactName(cid);
    const dur = t ? effectiveDur(t) : 0;
    let cur = 0;
    try { cur = waveformTime(); } catch (e) { cur = Number(DB && DB.currentTime) || 0; }
    if (dur > 0) cur = M.clamp(cur, 0, dur);
    const lyr = dmTogetherLyrics(t, cur);
    if (!t) { lyr.cur = '共享一副耳机，从一首歌开始'; lyr.next = ''; }
    const pct = dur > 0 ? Math.min(100, Math.max(0, cur / dur * 100)) : 0;
    const sub = t ? (t.artist || '未知歌手') : '挑一首歌，和 ' + name + ' 一起听';
    const cover = t ? trackCoverSrc(t) : '';
    const artStyle = cover ? ' style="--mu-dt-art:url(\'' + esc(cover) + '\')"' : '';
    return '<section class="mu-dm-together mu-dt-immersive" id="mu-dm-together" aria-label="一起听状态"' + artStyle + '>' +
      '<span class="mu-dt-bg" aria-hidden="true"></span>' +
      '<div class="mu-dt-top">' +
        '<span class="mu-dt-kicker"><span class="mu-dt-eq" aria-hidden="true"><i></i><i></i><i></i></span>和 ' + esc(name) + ' 一起听</span>' +
        '<span class="mu-dt-pair" aria-hidden="true">' + myAvatarHtml('mu-ava sm') + avatarHtml(cid, 'mu-ava sm') + '</span>' +
      '</div>' +
      '<div class="mu-dt-row">' +
        '<button type="button" class="mu-dt-art' + (t ? '' : ' is-empty') + '" data-mu-tab="play" aria-label="打开播放页">' +
          (t ? coverImg(t, 'mu-dt-cov') : ico('headphones')) +
        '</button>' +
        '<button type="button" class="mu-dt-main" data-mu-tab="play" aria-label="打开播放页">' +
          '<b class="mu-dt-title">' + esc(t ? t.title : '一起听') + '</b>' +
          '<span class="mu-dt-artist">' + esc(sub) + '</span>' +
        '</button>' +
        '<div class="mu-dt-ops">' +
          (t ? '<button type="button" class="mu-dt-play" data-mu="play" aria-label="播放 / 暂停">' + ico('play') + ico('pause') + '</button>' : '') +
          '<button type="button" class="mu-dt-end" data-mu="end-together">结束</button>' +
        '</div>' +
      '</div>' +
      '<div class="mu-dt-lyricbox">' +
        '<b class="mu-dt-lyric" id="mu-dt-lyric">' + esc(lyr.cur) + '</b>' +
        '<span class="mu-dt-next" id="mu-dt-next"' + (lyr.next ? '' : ' hidden') + '>' + esc(lyr.next) + '</span>' +
      '</div>' +
      '<div class="mu-dt-prog">' +
        '<span class="mu-dt-time" id="mu-dt-time">' + esc(t ? (M.formatTime(cur) + ' / ' + durText(dur)) : '') + '</span>' +
        '<span class="mu-dt-bar"><i id="mu-dt-fill" style="width:' + pct.toFixed(1) + '%"></i></span>' +
      '</div>' +
    '</section>';
  }
  function renderDmThread(cid) {
    const th = dmOf(cid, false) || { messages: [], pending: [], draft: '', unread: 0 };
    const together = !!(DB.together && DB.together.cid === cid);
    const curT = currentTrack();
    if (together && curT && curT.source === 'ncm' && curT.kind !== 'podcast') {
      const li = lyricInfo(curT);
      if (li.state === 'idle') ensureLyrics(curT);
    }
    const tgBar = together ? togetherCardHtml(cid) : '';
    const q = UI.dmQuote;
    const qbar = (q && q.from)
      ? '<div class="mu-dm-quote-bar"><span class="mu-dm-quote-k">引用 ' + esc(q.from === 'me' ? '我' : contactName(cid)) + '</span>' +
        '<span class="mu-dm-quote-t">' + esc(String(q.text || '').slice(0, 90)) + '</span>' +
        '<button type="button" class="mu-dm-quote-x" data-mu="dm-quote-cancel" aria-label="取消引用">×</button></div>'
      : '';
    return '<div class="mu-dm-thread" data-cid="' + esc(cid) + '">' +
      tgBar +
      '<div class="mu-dm-msgs" id="mu-dm-msgs">' + renderDmMessages(cid) + '</div>' +
      qbar +
      '<div class="mu-dm-compose">' +
        '<button type="button" class="mu-dm-plus" data-mu="dm-more" aria-label="更多">' + ico('plus') + '</button>' +
        '<button type="button" class="mu-dm-plus mu-dm-emoji-btn" data-mu="dm-emoji" aria-label="表情包">' + ico('smile') + '</button>' +
        '<input id="mu-dm-input" type="text" maxlength="500" value="' + esc(th.draft || '') + '" placeholder="给 ' + esc(contactName(cid)) + ' 发消息…" autocomplete="off" enterkeyhint="send" aria-label="私信输入框">' +
        '<button type="button" class="mu-dm-send" data-mu="dm-send" aria-label="发送">' + ico('send') + '</button>' +
      '</div>' +
      '</div>';
  }
  function renderDm() {
    if (UI.dmCid) {
      if (!contactExists(UI.dmCid)) { UI.dmCid = ''; }
      else return renderDmThread(UI.dmCid);
    }
    const contacts = contactList();
    const threads = contacts.map(function (c, i) {
      const th = dmOf(c.id, false);
      return {
        c: c, i: i, th: th,
        lastAt: th ? Number(th.lastAt) || 0 : 0,
        unread: th ? Number(th.unread) || 0 : 0,
        together: !!(DB.together && DB.together.cid === c.id)
      };
    });
    threads.sort(function (a, b) {
      return (b.together ? 1 : 0) - (a.together ? 1 : 0) || b.lastAt - a.lastAt || a.i - b.i;
    });
    const totalUnread = dmUnreadTotal();
    return '<div class="mu-dm">' +
      '<div class="mu-section-head"><h3>' + (totalUnread ? totalUnread + ' 条未读私信' : '最近私信') + '</h3><span>' + contacts.length + ' 位联系人</span></div>' +
      '<div class="mu-dm-list">' + (contacts.length ? threads.map(function (x) {
        const name = contactName(x.c.id);
        const preview = dmPreview(x.th);
        return '<button type="button" class="mu-dm-item' + (x.together ? ' together' : '') + '" data-mu="dm-open" data-id="' + esc(x.c.id) + '">' +
          avatarHtml(x.c.id, 'mu-ava') +
          '<span class="mu-dm-main">' +
            '<span class="mu-dm-top"><b>' + esc(name) + '</b><em>' + esc(dmTime(x.lastAt)) + '</em></span>' +
            '<span class="mu-dm-bottom"><span class="mu-dm-prev">' + esc(preview) + '</span>' +
              (x.together ? '<span class="mu-dm-pill">' + ico('headphones') + '一起听</span>' : '') +
              (x.unread ? '<span class="mu-dm-badge">' + (x.unread > 99 ? '99+' : x.unread) + '</span>' : '') +
            '</span>' +
          '</span>' +
        '</button>';
      }).join('') : '<div class="mu-empty mu-empty-slim"><b>还没有开通音乐私信的联系人</b><em>去桌面「联系人 → 详情」里开启音乐私信账号</em></div>') + '</div>' +
      '</div>';
  }

  /* ---------------- 我的主页 ---------------- */
  function profileStats() {
    let plays = 0;
    DB.tracks.forEach(function (t) { plays += Math.max(0, Number(t.plays) || 0); });
    if (!plays) plays = DB.history.length;
    const favs = DB.tracks.filter(function (t) { return t.fav; }).length;
    let together = 0;
    DB.actions.forEach(function (a) { if (a && a.kind === 'together') together += 1; });
    if (DB.together) together += 1;
    return { plays: plays, favs: favs, lists: DB.playlists.length, together: together };
  }
  function profileTopTracks(limit) {
    const score = {};
    DB.tracks.forEach(function (t) { score[t.id] = (Number(t.plays) || 0) * 2 + (t.fav ? 0.6 : 0); });
    DB.history.forEach(function (h) { if (trackById(h.trackId)) score[h.trackId] = (score[h.trackId] || 0) + 0.8; });
    return DB.tracks.slice().sort(function (a, b) {
      return (score[b.id] || 0) - (score[a.id] || 0) || (b.lastPlayAt || 0) - (a.lastPlayAt || 0) || (b.addedAt || 0) - (a.addedAt || 0);
    }).slice(0, limit || 6);
  }
  function profileTopArtist() {
    const m = {};
    DB.tracks.forEach(function (t) {
      const a = String(t.artist || '').trim() || '未知歌手';
      m[a] = (m[a] || 0) + Math.max(0, Number(t.plays) || 0) + (t.fav ? 0.5 : 0);
    });
    let best = '', bestN = -1;
    Object.keys(m).forEach(function (a) { if (m[a] > bestN) { bestN = m[a]; best = a; } });
    return best;
  }
  function profileRecent(limit) {
    const out = [];
    const seen = {};
    DB.history.forEach(function (h) {
      const t = trackById(h.trackId);
      if (!t || seen[t.id]) return;
      seen[t.id] = 1;
      out.push({ track: t, at: h.at });
    });
    return out.slice(0, limit || 5);
  }
  function profileThemeLabel(th) {
    const map = { sunset: '陶土', forest: '苔绿', ocean: '雾蓝', violet: '暮紫', peach: '杏色', mono: '墨灰' };
    return map[th] || map.sunset;
  }
  function profileWeekPulse() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const days = [];
    const map = {};
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      const item = { label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()], isToday: d.toDateString() === now.toDateString(), count: 0 };
      days.push(item);
      map[key] = item;
    }
    DB.history.forEach(function (h) {
      const d = new Date(Number(h.at) || 0);
      const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      if (map[key]) map[key].count += 1;
    });
    const max = Math.max.apply(null, days.map(function (d) { return d.count; }).concat([1]));
    const total = days.reduce(function (s, d) { return s + d.count; }, 0);
    return {
      total: total,
      days: days.map(function (d) {
        return {
          label: d.label, isToday: d.isToday, count: d.count,
          h: d.count ? Math.max(12, Math.round(10 + Math.pow(d.count / max, 0.65) * 38)) : 5
        };
      })
    };
  }
  function renderMe() {
    const p = profileOf();
    const name = myDisplayName();
    const ava = myAvatarSrc();
    const bio = p.bio || '把今天的心情，调成喜欢的频率。';
    let quote = p.favLine;
    if (!quote) {
      const ex0 = latestExcerpt('', '');
      quote = ex0 ? ex0.text : '耳机里循环着同一首歌，也想把这一首放给你听。';
    }
    const st = profileStats();
    const pulse = profileWeekPulse();
    const top = profileTopTracks(6);
    const recents = profileRecent(5);
    const pls = DB.playlists.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }).slice(0, 4);
    const topArtist = profileTopArtist();
    const tags = [];
    if (topArtist) tags.push('常听歌手 · ' + topArtist);
    tags.push('循环模式 · ' + M.modeLabel(DB.mode));
    tags.push('曲库 · ' + DB.tracks.length + ' 首');
    const avaHtml = '<span class="mu-me-ava' + (ava ? ' has-img' : '') + '"' + (ava ? ' style="background-image:url(\'' + esc(ava) + '\')"' : '') + ' aria-hidden="true">' + (ava ? '' : esc(name.slice(0, 1) || '我')) + '</span>';
    const plHtml = pls.length
      ? '<div class="mu-pl-grid">' + pls.map(function (pl) {
          const tr = pl.trackIds.map(trackById).filter(Boolean);
          const covers = tr.slice(0, 4);
          return '<button type="button" class="mu-pl-card" data-mu="open-pl" data-id="' + esc(pl.id) + '">' +
            '<span class="mu-pl-covs">' + (covers.length ? covers.map(function (t) { return '<span class="mu-pl-cv">' + coverImg(t, 'mu-cv-fill') + '</span>'; }).join('') : '<span class="mu-pl-cv empty">' + ico('note') + '</span>') + '</span>' +
            '<b>' + esc(pl.name) + '</b><em>' + tr.length + ' 首 · ' + esc(dayTime(pl.createdAt).split(' ')[0]) + '</em></button>';
        }).join('') + '</div>'
      : '<div class="mu-empty mu-empty-slim"><span class="mu-empty-ic">' + ico('list') + '</span><b>还没有歌单</b><em>把常听的歌整理成一张自己的唱片</em><div class="mu-empty-acts"><button type="button" class="mu-btn sm" data-mu="new-pl">' + ico('plus') + '新建歌单</button></div></div>';
    const recentHtml = recents.length
      ? '<div class="mu-me-recent">' + recents.map(function (x) {
          const t = x.track;
          return '<button type="button" class="mu-me-recent-row" data-mu="track" data-id="' + esc(t.id) + '" data-ctx="me">' +
            coverImg(t, 'mu-row-cov') +
            '<span class="mu-row-main"><b>' + esc(t.title) + '</b><em>' + esc((t.artist || '未知歌手') + ' · ' + dayTime(x.at)) + '</em></span>' +
            '<span class="mu-row-dur">' + esc(durText(t.dur)) + '</span></button>';
        }).join('') + '</div>'
      : '<div class="mu-empty mu-empty-slim"><span class="mu-empty-ic">' + ico('note') + '</span><b>还没有播放记录</b><em>去「发现」点开一首喜欢的歌吧</em></div>';
    const emptyAll = !DB.tracks.length && !DB.history.length && !DB.playlists.length;
    return '<div class="mu-me">' +
      '<section class="mu-me-hero theme-' + esc(p.theme || 'mono') + '">' +
        (p.banner ? '<span class="mu-me-banner" style="background-image:url(\'' + esc(p.banner) + '\')"></span>' : '') +
        '<div class="mu-me-hero-in">' +
          '<div class="mu-me-row">' + avaHtml +
            '<div class="mu-me-name"><h3>' + esc(name) + '</h3><span>' + esc(myHandle()) + '</span><p>' + esc(bio) + '</p></div>' +
          '</div>' +
          '<div class="mu-me-quote">' + ico('quote') + '<span>' + esc(quote) + '</span></div>' +
        '</div>' +
        '<button type="button" class="mu-me-edit" data-mu="edit-profile">' + ico('edit') + '编辑主页</button>' +
      '</section>' +
      '<div class="mu-me-stats">' +
        '<div class="mu-me-stat"><b>' + st.plays + '</b><em>播放</em></div>' +
        '<div class="mu-me-stat"><b>' + st.favs + '</b><em>收藏</em></div>' +
        '<div class="mu-me-stat"><b>' + st.lists + '</b><em>歌单</em></div>' +
        '<div class="mu-me-stat"><b>' + st.together + '</b><em>一起听</em></div>' +
      '</div>' +
      '<div class="mu-me-tags">' + tags.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' +
      (emptyAll
        ? '<section class="mu-card mu-me-onboard">' +
            '<span class="mu-empty-ic">' + ico('headphones') + '</span>' +
            '<b>还没有开始听歌</b>' +
            '<em>去「发现」搜一首歌，或者导入本机音频；播放、收藏、歌单和收听节奏都会记录在这里。</em>' +
            '<div class="mu-empty-acts">' +
              '<button type="button" class="mu-btn primary sm" data-mu-tab="find">去发现搜歌</button>' +
              '<button type="button" class="mu-btn ghost sm" data-mu="open-add">添加歌曲</button>' +
              '<button type="button" class="mu-btn ghost sm" data-mu="pick-local">批量导入本机</button>' +
              '<button type="button" class="mu-btn ghost sm" data-mu="pick-local-dir">导入文件夹</button>' +
            '</div>' +
          '</section>'
        : '<section class="mu-card mu-me-pulse">' +
            '<div class="mu-section-head"><h3>近 7 天收听</h3><span>' + (pulse.total ? pulse.total + ' 次播放' : '这周还没开始听') + '</span></div>' +
            (pulse.total
              ? '<div class="mu-pulse-bars">' + pulse.days.map(function (d) {
                  return '<div class="mu-pulse-col' + (d.isToday ? ' on' : '') + '" title="' + d.label + ' · ' + d.count + ' 次">' +
                    '<span>' + (d.count || '') + '</span><i style="height:' + d.h + 'px"></i><em>' + d.label + '</em></div>';
                }).join('') + '</div>'
              : '<div class="mu-pulse-empty"><span class="mu-empty-ic">' + ico('spark') + '</span><b>这周还没开始听</b><em>播放一首歌，这里会记下你的 7 天收听节奏</em></div>') +
          '</section>' +
          '<section class="mu-me-sec">' +
            '<div class="mu-section-head"><h3>最近常听</h3><button type="button" class="mu-mini-link" data-mu="me-play-top">播放全部 ›</button></div>' +
            (top.length ? shelfTracksHtml(top, 'me') : '<div class="mu-empty mu-empty-slim"><span class="mu-empty-ic">' + ico('note') + '</span><b>曲库还是空的</b><em>去发现页搜一首歌，这里会记住你常听的旋律</em><div class="mu-empty-acts"><button type="button" class="mu-btn primary sm" data-mu-tab="find">去发现搜歌</button></div></div>') +
          '</section>' +
          '<section class="mu-me-sec">' +
            '<div class="mu-section-head"><h3>我的歌单</h3><button type="button" class="mu-mini-link" data-mu="me-open-pl">查看全部 ›</button></div>' +
            plHtml +
          '</section>' +
          '<section class="mu-card mu-me-sec-card">' +
            '<div class="mu-section-head"><h3>最近足迹</h3><span>' + DB.history.length + ' 条记录</span></div>' + recentHtml +
          '</section>') +
      '<button type="button" class="mu-me-set-link" data-mu="go-set">' + ico('gear') + '<span><b>音乐设置与美化</b><em>自由调色 · 私信背景 · 一起听概率 · 账号与数据</em></span><i>›</i></button>' +
      '</div>';
  }

  /* ---------------- 迷你条 / 弹层 ---------------- */
  function renderMini() {
    const t = currentTrack();
    if (!t) return '';
    return '<button type="button" class="mu-mini-main" data-mu-tab="play" aria-label="打开播放页">' +
      coverImg(t, 'mu-mini-cov') +
      '<span class="mu-mini-text"><b>' + esc(t.title) + '</b><em>' + esc((t.artist || '未知歌手') + ' · ' + durText(t.dur)) + '</em></span></button>' +
      '<button type="button" class="mu-mini-btn" data-mu="prev" aria-label="上一首">' + ico('prev') + '</button>' +
      '<button type="button" class="mu-mini-play" data-mu="play" aria-label="播放 / 暂停">' + ico('play') + ico('pause') + '</button>' +
      '<button type="button" class="mu-mini-btn" data-mu="next" aria-label="下一首">' + ico('next') + '</button>' +
      '<span class="mu-mini-prog"><i id="mu-mini-fill"></i></span>';
  }
  function dmEmojiCats() {
    const cid = UI.dmCid || selectedCid() || 'ta';
    const YM = window.Y && window.Y.materials;
    const out = { sticker: [], image: [], emoji: [], kao: [] };
    if (!YM || typeof YM.pool !== 'function') return out;
    try { if (YM.invalidate) YM.invalidate(); } catch (e) {}
    const pool = function (path) {
      try { return YM.pool(cid, path) || []; } catch (e) { return []; }
    };
    const addImgs = function (path, kind) {
      const seen = {};
      pool(path).forEach(function (x) {
        const src = String((x && x.src) || '').trim();
        if (!src || seen[src] || (!/^mref:/i.test(src) && !/^data:image/i.test(src))) return;
        seen[src] = 1;
        out[kind].push({ src: src, text: String((x && x.text) || (kind === 'sticker' ? '表情包' : '图片')) });
      });
    };
    const addTexts = function (path, kind) {
      const seen = {};
      pool(path).forEach(function (x) {
        if (x && x.src) return;
        const t = String((x && (x.text || x.title || x.name)) || '').trim();
        if (!t || seen[t]) return;
        seen[t] = 1;
        out[kind].push({ src: '', text: t.slice(0, 120) });
      });
    };
    addImgs('import.表情包', 'sticker');
    addImgs('import.图片', 'image');
    addTexts('import.emoji', 'emoji');
    addTexts('import.颜文字', 'kao');
    return out;
  }
  function dmEmojiSheetHtml() {
    const tabs = [{ k: 'sticker', label: '表情包' }, { k: 'emoji', label: 'emoji' }, { k: 'kao', label: '颜文字' }, { k: 'image', label: '图片' }];
    let tab = UI.dmEmojiTab;
    if (!tabs.some(function (t) { return t.k === tab; })) tab = 'sticker';
    UI.dmEmojiTab = tab;
    const cats = dmEmojiCats();
    const items = cats[tab] || [];
    UI.dmStkFlat = items;
    const cid = UI.dmCid || selectedCid();
    const tabHtml = tabs.map(function (t) {
      const on = t.k === tab;
      const n = (cats[t.k] || []).length;
      return '<button type="button" class="mu-dm-stk-tab' + (on ? ' on' : '') + '" data-mu="dm-emj-tab" data-tab="' + t.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        esc(t.label) + (n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('');
    let body = '';
    if (!items.length) {
      const name = tab === 'sticker' ? '表情包' : (tab === 'image' ? '图片' : (tab === 'emoji' ? 'emoji' : '颜文字'));
      body = '<div class="mu-dm-stk-empty"><b>还没有' + name + '</b><span>去桌面「字卡库 → 自行添加字卡」选「' + name + '」添加，这里就会出现。</span></div>';
    } else {
      body = '<div class="mu-dm-stk-grid' + (tab === 'sticker' || tab === 'image' ? ' is-img' : (tab === 'kao' ? ' is-kao' : ' is-text')) + '">' +
        items.map(function (it, i) {
          if (it.src) {
            const direct = (window.Y && Y.store && Y.store.media && typeof Y.store.media.src === 'function') ? (Y.store.media.src(it.src) || '') : '';
            const pic = direct
              ? '<img src="' + esc(direct) + '" alt="' + esc(it.text || '表情包') + '" loading="lazy">'
              : (String(it.src).indexOf('mref:') === 0 ? '<img data-mu-mref="' + esc(it.src) + '" alt="' + esc(it.text || '表情包') + '" loading="lazy">' : '<img src="' + esc(it.src) + '" alt="' + esc(it.text || '表情包') + '" loading="lazy">');
            return '<button type="button" class="mu-dm-stk-cell is-img" data-mu="dm-emj-pick" data-i="' + i + '" aria-label="' + esc(it.text || '表情包') + '">' + pic + '</button>';
          }
          const txt = String(it.text || '');
          const cls = tab === 'kao' ? ' is-kao' : (txt.length > 2 ? ' is-small' : '');
          return '<button type="button" class="mu-dm-stk-cell is-text' + cls + '" data-mu="dm-emj-pick" data-i="' + i + '" aria-label="插入' + esc(txt.slice(0, 24)) + '">' + esc(txt) + '</button>';
        }).join('') + '</div>';
    }
    return '<div class="mu-sheet mu-dm-stk-sheet" role="dialog" aria-modal="true" aria-label="表情包">' +
      '<div class="mu-sheet-head"><div><b>表情包</b><em>发给 ' + esc(contactName(cid)) + '</em></div>' +
      '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="mu-dm-stk-tabs" role="tablist" aria-label="表情分类">' + tabHtml + '</div>' +
      '<div class="mu-dm-stk-body">' + body + '</div>' +
    '</div>';
  }
  function hydrateMusicMrefs(root) {
    if (!root || !root.querySelectorAll) return;
    const med = window.Y && Y.store && Y.store.media;
    if (!med) return;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-mu-mref]'), function (img) {
      if (img.dataset.muHydrated === '1') return;
      const ref = img.getAttribute('data-mu-mref') || '';
      let s = '';
      try { s = med.src ? (med.src(ref) || '') : ''; } catch (e) {}
      if (s) { img.src = s; img.dataset.muHydrated = '1'; return; }
      if (med.getRaw && med.nameFrom) {
        med.getRaw(med.nameFrom(ref)).then(function (v) {
          if (!v || !img.isConnected) return;
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          if (url) { img.src = url; img.dataset.muHydrated = '1'; }
        }).catch(function () {});
      }
    });
  }

  function renderModal() {
    if (!UI.root) return;
    const box = UI.root.querySelector('#mu-modal');
    if (!box) return;
    if (!UI.modal) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const m = UI.modal;
    let html = '';
    if (m.type === 'add') {
      html = '<div class="mu-sheet mu-add-sheet" role="dialog" aria-modal="true" aria-label="添加网易云音乐">' +
        '<div class="mu-sheet-head"><div><b>添加网易云音乐</b><em>歌曲 / 歌单 / 播客 / 电台链接，一行一个</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-edit-body">' +
          '<label class="mu-field"><span>粘贴内容</span><textarea id="mu-add-text" rows="8" maxlength="8000" placeholder="歌曲 ID：2064961530&#10;歌曲链接：https://music.163.com/song?id=186016&#10;歌单链接：https://music.163.com/playlist?id=3778678&#10;播客节目：https://music.163.com/#/program?id=1367665101&#10;电台主页：https://music.163.com/#/djradio?id=336355127">' + esc(UI.addText || '') + '</textarea></label>' +
          '<label class="mu-vip-opt"><input type="checkbox" id="mu-add-dropvip"' + (UI.addDropVip ? ' checked' : '') + '><span><b>移除会员音乐</b><em>导入时检测并跳过免费源不能播的歌曲（逐首检测稍慢；已填自己账号时可取消勾选保留会员曲）</em></span></label>' +
          '<div class="mu-edit-lrc-tools mu-local-tools"><button type="button" class="mu-btn ghost sm" data-mu="pick-local">批量选择本机音频…</button><button type="button" class="mu-btn ghost sm" data-mu="pick-local-dir">导入文件夹…</button><span>可一次选多首，支持 MP3 / WAV / FLAC / M4A 等</span></div>' +
          '<p class="mu-card-note" id="mu-add-progress">非官方，第三方公开接口，仅供个人学习 / 试听；音乐版权归网易云及版权方所有。未登录时播放走网易云官方免费外链；在设置里填自己的 NeteaseCloudMusicApi 地址与 MUSIC_U 后，可按账号自身权益播放会员曲（不绕过会员付费，接口失败自动回退外链）。</p>' +
          '<div class="mu-edit-acts"><button type="button" class="mu-btn ghost" data-mu="modal-close">取消</button><button type="button" class="mu-btn primary" data-mu="add-submit">导入</button></div>' +
        '</div></div>';
    } else if (m.type === 'dm-track') {
      html = '<div class="mu-sheet mu-dm-pick-sheet" role="dialog" aria-modal="true" aria-label="点歌分享">' +
        '<div class="mu-sheet-head"><div><b>点歌分享</b><em>选一首歌发给 ' + esc(contactName(UI.dmCid || selectedCid())) + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-dm-pick-search"><label class="mu-search">' + ico('search') +
          '<input id="mu-dm-pick-kw" type="search" value="' + esc(UI.dmPickKw || '') + '" placeholder="搜曲库歌名 / 歌手" maxlength="40" autocomplete="off"></label></div>' +
        '<div class="mu-dm-pick-list" id="mu-dm-pick-list">' + renderDmPickList() + '</div>' +
        '</div>';
    } else if (m.type === 'dm-emoji') {
      html = dmEmojiSheetHtml();
    } else if (m.type === 'dm-more') {
      const cid = UI.dmCid || selectedCid();
      const curT = currentTrack();
      html = '<div class="mu-sheet mu-dm-more-sheet" role="dialog" aria-modal="true" aria-label="更多">' +
        '<div class="mu-sheet-head"><div><b>分享音乐</b><em>发给 ' + esc(contactName(cid)) + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-dm-more-grid">' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-emoji">' +
            '<span class="mu-dm-more-ic">' + ico('smile') + '</span><b>表情包</b><em>emoji / 颜文字 / 图片</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-share-track">' +
            '<span class="mu-dm-more-ic">' + ico('note') + '</span><b>分享当前</b><em>' + (curT ? esc(curT.title) : '暂无播放') + '</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-pick-track">' +
            '<span class="mu-dm-more-ic">' + ico('library') + '</span><b>曲库选歌</b><em>' + DB.tracks.length + ' 首</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-invite">' +
            '<span class="mu-dm-more-ic">' + ico('headphones') + '</span><b>一起听</b><em>' + esc(contactName(cid)) + '</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-send-img">' +
            '<span class="mu-dm-more-ic">' + ico('image') + '</span><b>发送图片</b><em>从本机选一张</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-send-video">' +
            '<span class="mu-dm-more-ic">' + ico('image') + '</span><b>发送视频</b><em>从本机选一段</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-quick" data-tool="gift">' +
            '<span class="mu-dm-more-ic">' + ico('gift') + '</span><b>礼物</b><em>送 TA 一份</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-fav">' +
            '<span class="mu-dm-more-ic">' + ico('star') + '</span><b>收藏</b><em>发一条收藏内容</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-quick" data-tool="snow">' +
            '<span class="mu-dm-more-ic">' + ico('snow') + '</span><b>雪迹</b><em>写一句发过去</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-quick" data-tool="wenxin">' +
            '<span class="mu-dm-more-ic">' + ico('wenxin') + '</span><b>问心</b><em>发一张题卡</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-quick" data-tool="touch">' +
            '<span class="mu-dm-more-ic">' + ico('touch') + '</span><b>触碰</b><em>轻轻碰一下</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-call" data-mode="voice">' +
            '<span class="mu-dm-more-ic">' + ico('phone') + '</span><b>语音通话</b><em>直接打给 TA</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-call" data-mode="video">' +
            '<span class="mu-dm-more-ic">' + ico('camera') + '</span><b>视频通话</b><em>面对面聊</em></button>' +
          '<button type="button" class="mu-dm-more-item" data-mu="dm-call" data-mode="hang">' +
            '<span class="mu-dm-more-ic">' + ico('phone') + '</span><b>挂机通话</b><em>只挂小框</em></button>' +
        '</div></div>';
    } else if (m.type === 'profile') {
      const d = UI.profileDraft || { theme: 'mono' };
      const ava = d.avatarCleared ? '' : (d.avatar || identityMeAvatar());
      const bnr = d.banner || '';
      const themeLabels = { mono: '黑白', ocean: '海蓝', forest: '森林', violet: '暮紫', peach: '蜜桃', sunset: '暖阳' };
      const swatches = PROFILE_THEMES.map(function (th) {
        return '<button type="button" class="mu-prof-swatch theme-' + th + (d.theme === th ? ' on' : '') + '" data-mu="prof-theme" data-v="' + th + '" aria-label="' + themeLabels[th] + '"><span>' + themeLabels[th] + '</span></button>';
      }).join('');
      const avaPreview = '<span class="mu-me-ava' + (ava ? ' has-img' : '') + '"' + (ava ? ' style="background-image:url(\'' + esc(ava) + '\')"' : '') + '>' + (ava ? '' : esc(String(d.name || '我').slice(0, 1))) + '</span>';
      html = '<div class="mu-sheet mu-edit-sheet mu-prof-sheet" role="dialog" aria-modal="true" aria-label="编辑我的主页">' +
        '<div class="mu-sheet-head"><div><b>编辑我的主页</b><em>头像、横幅、签名与主页配色</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-edit-body mu-prof-body">' +
          '<div class="mu-prof-cover-preview theme-' + esc(d.theme || 'mono') + '"' + (bnr ? ' style="background-image:url(\'' + esc(bnr) + '\')"' : '') + '>' +
            '<span class="mu-prof-cover-badge">主页预览</span>' +
            '<div class="mu-prof-cover-row">' + avaPreview +
              '<div><b>' + esc(d.name || myDisplayName()) + '</b><em>@' + esc(d.handle || 'yanio') + '</em></div></div>' +
            '<p>' + esc(d.bio || '把今天的心情，调成喜欢的频率。') + '</p>' +
          '</div>' +
          '<div class="mu-prof-media">' +
            '<button type="button" class="mu-btn ghost sm" data-mu="prof-avatar-pick">' + ico('camera') + '更换头像</button>' +
            ((d.avatar || (!d.avatarCleared && identityMeAvatar())) ? '<button type="button" class="mu-btn ghost sm" data-mu="prof-avatar-clear">移除头像</button>' : '') +
            '<button type="button" class="mu-btn ghost sm" data-mu="prof-banner-pick">' + ico('camera') + (bnr ? '更换横幅' : '上传横幅') + '</button>' +
            (bnr ? '<button type="button" class="mu-btn ghost sm" data-mu="prof-banner-clear">移除横幅</button>' : '') +
          '</div>' +
          '<div class="mu-field"><span>主页配色</span><div class="mu-prof-themes">' + swatches + '</div></div>' +
          '<label class="mu-field"><span>昵称 <em>与回复设置 → 形象同步，七个聊天框共用</em></span><input id="mu-prof-name" type="text" maxlength="24" value="' + esc(d.name || '') + '" placeholder="你的名字"></label>' +
          '<label class="mu-field"><span>账号 <em>显示在昵称下方</em></span><input id="mu-prof-handle" type="text" maxlength="24" value="' + esc(d.handle || '') + '" placeholder="yanio"></label>' +
          '<label class="mu-field"><span>简介</span><textarea id="mu-prof-bio" rows="2" maxlength="120" placeholder="写一句介绍自己的话">' + esc(d.bio || '') + '</textarea></label>' +
          '<label class="mu-field"><span>主页签名 <em>显示在主页封面的那句话</em></span><input id="mu-prof-line" type="text" maxlength="120" value="' + esc(d.favLine || '') + '" placeholder="留空则显示最近摘的一句歌词"></label>' +
          '<div class="mu-edit-acts">' +
            '<button type="button" class="mu-btn ghost" data-mu="modal-close">取消</button>' +
            '<button type="button" class="mu-btn primary" data-mu="prof-save">保存主页</button>' +
          '</div>' +
        '</div></div>';
    } else if (m.type === 'track') {
      const t = trackById(m.trackId);
      if (!t) { UI.modal = null; box.hidden = true; box.innerHTML = ''; return; }
      const inPl = m.plId && (DB.playlists.filter(function (p) { return p.id === m.plId; })[0] || {}).trackIds;
      html = '<div class="mu-sheet" role="dialog" aria-modal="true" aria-label="歌曲操作">' +
        '<div class="mu-sheet-head">' + coverImg(t, 'mu-sheet-cov') + '<div><b>' + esc(t.title) + '</b><em>' + esc(t.artist || '') + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-sheet-list">' +
          '<button type="button" data-mu="modal-play">' + ico('play') + '<span>播放</span></button>' +
          '<button type="button" data-mu="modal-next">' + ico('list') + '<span>下一首播放</span></button>' +
          '<button type="button" data-mu="modal-addpl">' + ico('plus') + '<span>加入歌单</span></button>' +
          '<button type="button" data-mu="modal-fav">' + ico('heart') + '<span>' + (t.fav ? '取消收藏' : '收藏') + '</span></button>' +
          '<button type="button" data-mu="modal-edit">' + ico('edit') + '<span>编辑信息 / 歌词</span></button>' +
          '<button type="button" data-mu="modal-cover">' + ico('note') + '<span>更换封面</span></button>' +
          (t.cover && t.cover !== t.origCover ? '<button type="button" data-mu="modal-cover-reset">' + ico('note') + '<span>恢复默认封面</span></button>' : '') +
          (inPl && inPl.indexOf(t.id) >= 0 ? '<button type="button" data-mu="modal-rmpl">' + ico('trash') + '<span>从这本歌单移除</span></button>' : '') +
          '<button type="button" class="danger" data-mu="modal-delete">' + ico('trash') + '<span>从曲库删除</span></button>' +
        '</div></div>';
    } else if (m.type === 'playlists') {
      const t = trackById(m.trackId);
      html = '<div class="mu-sheet" role="dialog" aria-modal="true" aria-label="加入歌单">' +
        '<div class="mu-sheet-head"><div><b>加入歌单</b><em>' + esc(t ? '《' + t.title + '》' : '') + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-sheet-list">' +
        '<button type="button" data-mu="modal-newpl">' + ico('plus') + '<span>新建歌单并加入</span></button>' +
        DB.playlists.map(function (p) {
          const has = t && p.trackIds.indexOf(t.id) >= 0;
          return '<button type="button" data-mu="modal-addpl" data-pid="' + esc(p.id) + '">' + (has ? '<span class="mu-check">✓</span>' : '<span class="mu-check"></span>') + '<span>' + esc(p.name) + '</span><em>' + p.trackIds.length + ' 首</em></button>';
        }).join('') +
        '</div></div>';
    } else if (m.type === 'edit') {
      const t = trackById(m.trackId);
      if (!t) { UI.modal = null; box.hidden = true; box.innerHTML = ''; return; }
      html = '<div class="mu-sheet mu-edit-sheet" role="dialog" aria-modal="true" aria-label="编辑歌曲">' +
        '<div class="mu-sheet-head"><div><b>编辑歌曲</b><em>' + (t.source === 'ncm' ? (t.kind === 'podcast' ? '网易云播客' : '网易云歌曲') : (t.source === 'local' ? '本机音频' : '音频直链')) + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-edit-body">' +
          '<div class="mu-edit-cover">' + coverImg(t, 'mu-edit-cov') + '<div><button type="button" class="mu-btn ghost sm" data-mu="modal-cover">换封面</button>' +
            (t.cover && t.cover !== t.origCover ? '<button type="button" class="mu-btn ghost sm" data-mu="modal-cover-reset">恢复默认</button>' : '') + '</div></div>' +
          '<label class="mu-field"><span>歌名</span><input id="mu-edit-title" type="text" maxlength="120" value="' + esc(t.title) + '"></label>' +
          '<label class="mu-field"><span>歌手</span><input id="mu-edit-artist" type="text" maxlength="120" value="' + esc(t.artist) + '"></label>' +
          '<label class="mu-field"><span>专辑</span><input id="mu-edit-album" type="text" maxlength="120" value="' + esc(t.album) + '"></label>' +
          '<label class="mu-field"><span>歌词 <em>' + (t.source === 'ncm' ? '留空＝自动从网易云获取；粘贴 LRC 可覆盖' : '粘贴 LRC 时间轴或分行歌词') + '</em></span>' +
            '<textarea id="mu-edit-lrc" rows="9" maxlength="20000" placeholder="[00:04.00]第一句&#10;[00:12.00]第二句">' + esc(t.lrc || '') + '</textarea></label>' +
          '<div class="mu-edit-acts">' +
            '<button type="button" class="mu-btn ghost" data-mu="modal-close">取消</button>' +
            '<button type="button" class="mu-btn primary" data-mu="edit-save">保存</button>' +
          '</div>' +
        '</div></div>';
    } else if (m.type === 'queue') {
      const q = DB.queue.map(trackById).filter(Boolean);
      html = '<div class="mu-sheet" role="dialog" aria-modal="true" aria-label="播放队列">' +
        '<div class="mu-sheet-head"><div><b>播放队列</b><em>' + q.length + ' 首 · ' + esc(M.modeLabel(DB.mode)) + '</em></div>' +
        '<button type="button" class="mu-icon-btn" data-mu="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
        '<div class="mu-q-list">' + (q.length ? q.map(function (t, i) {
          const on = t.id === DB.currentId;
          return '<div class="mu-q-row' + (on ? ' on' : '') + '" data-mu="q-play" data-i="' + i + '">' +
            '<span class="mu-q-n">' + (on ? '▶' : (i + 1)) + '</span>' + coverImg(t, 'mu-row-cov') +
            '<span class="mu-row-main"><b>' + esc(t.title) + '</b><em>' + esc(t.artist || '') + '</em></span>' +
            '<button type="button" class="mu-row-more" data-mu="q-rm" data-i="' + i + '" aria-label="从队列移除">' + ico('close') + '</button></div>';
        }).join('') : '<div class="mu-empty"><b>队列还是空的</b><em>去「发现」搜一首歌吧</em></div>') + '</div></div>';
    }
    box.innerHTML = '<div class="mu-mask" data-mu="mask-close"></div>' + html;
    hydrateMusicMrefs(box);
  }
  function paintPlayState() {
    if (!UI.root) return;
    const playing = isPlaying();
    const app = UI.root.querySelector('.mu-app');
    if (app) app.classList.toggle('is-playing', playing);
    UI.root.querySelectorAll('[data-mu="play"]').forEach(function (b) {
      b.setAttribute('aria-label', playing ? '暂停' : '播放');
      b.classList.toggle('playing', playing);
    });
    const main = UI.root.querySelector('#mu-play-main');
    if (main) main.classList.toggle('loading', !!UI.loading);
  }
  function setRangeFill(el, pct) {
    if (!el) return;
    el.style.setProperty('--mu-fill', Math.max(0, Math.min(100, Number(pct) || 0)) + '%');
  }
  function paintProgress() {
    if (!alive() || !DB) return;
    const t = currentTrack();
    const dur = effectiveDur(t);
    let cur = waveformTime();
    if (dur > 0) cur = M.clamp(cur, 0, dur);
    const tc = UI.root.querySelector('#mu-tc');
    const td = UI.root.querySelector('#mu-td');
    const tcText = M.formatTime(cur);
    const tdText = durText(dur);
    if (tc && tc.textContent !== tcText) tc.textContent = tcText;
    if (td && td.textContent !== tdText) td.textContent = tdText;
    const seek = UI.root.querySelector('#mu-seek');
    if (seek && !UI.seeking) {
      const v = dur > 0 ? Math.round((cur / dur) * 1000) : 0;
      if (Number(seek.value) !== v) seek.value = String(v);
      const sf = (v / 10) + '%';
      if (seek.style.getPropertyValue('--mu-fill') !== sf) setRangeFill(seek, v / 10);
    }
    const vol = UI.root.querySelector('#mu-vol');
    if (vol) {
      const vf = (Number(vol.value) || 0) + '%';
      if (vol.style.getPropertyValue('--mu-fill') !== vf) setRangeFill(vol, Number(vol.value) || 0);
    }
    const fill = UI.root.querySelector('#mu-mini-fill');
    if (fill) {
      const w = (dur > 0 ? Math.round((cur / dur) * 100) : 0) + '%';
      if (fill.style.width !== w) fill.style.width = w;
    }
    syncLyrics(cur);
    syncDmTogether(cur, dur);
  }
  function syncDmTogether(cur, dur) {
    if (!alive() || !DB) return;
    const card = UI.root.querySelector('#mu-dm-together') || UI.root.querySelector('#mu-tg-stage');
    if (!card) return;
    const t = currentTrack();
    if (t) {
      const tm = card.querySelector('#mu-dt-time');
      const txt = M.formatTime(cur) + ' / ' + durText(dur);
      if (tm && tm.textContent !== txt) tm.textContent = txt;
      const fill = card.querySelector('#mu-dt-fill');
      if (fill && dur > 0) {
        const w = Math.max(0, Math.min(100, cur / dur * 100)).toFixed(1) + '%';
        if (fill.style.width !== w) fill.style.width = w;
      }
    }
    const lyr = dmTogetherLyrics(t, cur);
    const curEl = card.querySelector('#mu-dt-lyric');
    if (curEl && curEl.textContent !== lyr.cur) {
      curEl.textContent = lyr.cur;
      curEl.classList.remove('swap');
      try { void curEl.offsetWidth; } catch (e) {}
      curEl.classList.add('swap');
    }
    const nextEl = card.querySelector('#mu-dt-next');
    if (nextEl) {
      if (nextEl.textContent !== lyr.next) nextEl.textContent = lyr.next;
      nextEl.hidden = !lyr.next;
    }
  }
  function syncLyrics(cur) {
    if (!alive() || UI.tab !== 'play') return;
    const t = currentTrack();
    const box = UI.root.querySelector('#mu-lyrics');
    if (!t || !box) return;
    const info = lyricInfo(t);
    if (info.state !== 'ready' || !info.synced || !info.lines.length) return;
    const idx = M.lyricAt(info.lines, cur);
    const key = t.id + ':' + info.lines.length + ':' + (t.lrc || '').length;
    if (key !== UI.lastLrcText) {
      UI.lastLrcText = key;
      UI.lastLrcIdx = -2;
      box.scrollTop = 0;
    }
    if (idx === UI.lastLrcIdx) return;
    UI.lastLrcIdx = idx;
    const nodes = box.querySelectorAll('.mu-lrc-line');
    nodes.forEach(function (n, i) {
      n.classList.toggle('on', i === idx);
      n.classList.toggle('past', idx >= 0 && i < idx);
    });
    if (idx >= 0 && nodes[idx]) {
      const el = nodes[idx];
      const top = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
      try { box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } catch (e) { box.scrollTop = Math.max(0, top); }
    }
  }
  function alive() {
    return !!(UI.root && UI.root.isConnected && H.current === 'music' && (!H.panel || !H.panel.hidden));
  }
  function paintNavBadge() {
    if (!UI.root) return;
    const n = dmUnreadTotal();
    const badge = UI.root.querySelector('#mu-dm-badge');
    if (badge) {
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.hidden = !n;
    }
    const btn = UI.root.querySelector('.mu-nav-btn[data-mu-tab="dm"]');
    if (btn) btn.setAttribute('aria-label', n ? '私信，' + n + ' 条未读' : '私信');
  }
  function paintDmThread() {
    if (!alive() || UI.tab !== 'dm' || !UI.dmCid) return;
    const box = UI.root.querySelector('#mu-dm-msgs');
    if (!box) return;
    if (UI.dmSelectCtl) { const c = UI.dmSelectCtl; UI.dmSelectCtl = null; c.stop(); }
    box.innerHTML = renderDmMessages(UI.dmCid);
    box.scrollTop = box.scrollHeight;
    paintNavBadge();
  }
  function render(opts) {
    if (!alive()) return;
    opts = opts || {};
    if (UI.dmSelectCtl) { const c = UI.dmSelectCtl; UI.dmSelectCtl = null; c.stop(); }
    applyLook();
    const body = UI.root.querySelector('#mu-body');
    if (!body) return;
    const inDmThread = UI.tab === 'dm' && !!UI.dmCid;
    const keepDmFocus = !!(inDmThread && document.activeElement && document.activeElement.id === 'mu-dm-input');
    const scroll = typeof opts.scroll === 'number' ? opts.scroll : body.scrollTop;
    let html = '';
    if (UI.tab === 'find') html = renderFind();
    else if (UI.tab === 'play') html = renderPlay();
    else if (UI.tab === 'lib') html = UI.libSeg === 'pl' ? renderPl() : renderLib();
    else if (UI.tab === 'dm') html = renderDm();
    else if (UI.tab === 'together') html = renderTogether();
    else if (UI.tab === 'me') html = renderMe();
    else html = renderSet();
    body.classList.toggle('mu-dm-body', inDmThread);
    body.innerHTML = html;
    body.scrollTop = inDmThread ? 0 : scroll;
    if (inDmThread) {
      const msgs = body.querySelector('#mu-dm-msgs');
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
    }
    if (UI.app) {
      UI.app.setAttribute('data-tab', UI.tab);
      UI.app.setAttribute('data-dm-thread', inDmThread ? '1' : '0');
    }
    const amb = UI.root.querySelector('#mu-amb');
    if (amb) {
      const ct = currentTrack();
      const src = ct ? trackCoverSrc(ct) : '';
      amb.style.backgroundImage = src ? 'url("' + String(src).replace(/"/g, '%22') + '")' : '';
    }
    const top = UI.root.querySelector('#mu-top');
    if (top) top.outerHTML = renderTop();
    const mini = UI.root.querySelector('#mu-mini');
    const showMini = UI.tab !== 'play' && !inDmThread && !!currentTrack();
    if (UI.app) UI.app.classList.toggle('has-mini', showMini);
    if (mini) {
      mini.hidden = !showMini;
      mini.innerHTML = showMini ? renderMini() : '';
    }
    UI.root.querySelectorAll('.mu-nav-btn').forEach(function (b) {
      const on = b.getAttribute('data-mu-tab') === UI.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (inDmThread) {
      const thNow = dmOf(UI.dmCid, false);
      if (thNow && (thNow.unread || thNow.messages.some(function (m) { return m.from === 'ta' && !m.read; }))) {
        dmMarkRead(UI.dmCid);
        saveSoon();
      }
    }
    paintNavBadge();
    UI.lastLrcIdx = -2;
    UI.lastLrcText = '';
    renderModal();
    paintPlayState();
    paintProgress();
    if ((UI.dmFocus || keepDmFocus) && inDmThread) {
      UI.dmFocus = false;
      const inp = UI.root.querySelector('#mu-dm-input');
      if (inp) {
        try {
          inp.focus({ preventScroll: true });
          const len = inp.value.length;
          inp.setSelectionRange(len, len);
        } catch (e) {}
      }
    }
  }

  /* ---------------- 事件 ---------------- */
  function playFromContext(id, ctx) {
    const t = trackById(id);
    if (!t) return;
    let ids = null;
    if (ctx && ctx.indexOf('pl:') === 0) {
      const p = DB.playlists.filter(function (x) { return x.id === ctx.slice(3); })[0];
      if (p) ids = p.trackIds.slice();
    } else if (ctx && ctx.indexOf('tafav:') === 0) {
      ids = (DB.taFavs[ctx.slice(6)] || []).slice();
    } else if (ctx === 'recent') {
      ids = libFiltered().map(function (x) { return x.id; });
    } else if (ctx === 'lib') {
      ids = libFiltered().map(function (x) { return x.id; });
    }
    if (!ids || !ids.length) ids = DB.tracks.map(function (x) { return x.id; });
    if (ids.indexOf(t.id) < 0) ids.unshift(t.id);
    playTrack(t.id, { queueIds: ids });
  }
  function playSearchRow(nid, ctx) {
    let row = findRowByNid(nid);
    if (!row && ctx === 'search') row = UI.searchRows.filter(function (x) { return x.nid === nid; })[0];
    if (!row) { toast('没找到这首搜索结果'); return; }
    const t = addNcmRow(row, false);
    if (!t) { toast('歌曲信息不完整'); return; }
    saveSoon();
    const rest = DB.tracks.filter(function (x) { return x.id !== t.id; }).map(function (x) { return x.id; });
    playTrack(t.id, { queueIds: [t.id].concat(rest) });
    toast('正在播放《' + t.title + '》', 1500);
  }
  /* 音乐私信长按菜单 / 多选 / 删除 / 撤回 */
  function dmDeleteMessage(cid, m) {
    if (!DB || !cid || !m) return;
    const th = dmOf(cid, false);
    if (!th) return;
    const go = function () {
      const cur = dmOf(cid, false);
      if (!cur) return;
      cur.messages = cur.messages.filter(function (x) { return x !== m && (!x || x.id !== m.id); });
      saveNow();
      render();
      toast('已删除');
    };
    if (typeof confirmBox === 'function') {
      confirmBox('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); }, function () {});
    } else if (typeof H.util !== 'undefined' && H.util && typeof H.util.confirm === 'function') {
      H.util.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
    } else if (window.confirm && window.confirm('删除这条消息？')) {
      go();
    }
  }
  function musicStartDmSelect(startEl) {
    const md = H.msgActions;
    if (!md || !md.startSelect || !UI.root || !UI.dmCid) return;
    if (UI.dmSelectCtl) { const c = UI.dmSelectCtl; UI.dmSelectCtl = null; c.stop(); }
    const box = UI.root.querySelector('#mu-dm-msgs');
    const cid = UI.dmCid;
    if (!box) return;
    const ctl = md.startSelect(box, {
      itemSelector: '.mu-dm-msg[data-mi]',
      onForward: function (els) {
        const th = dmOf(cid, false);
        if (!th) return;
        const picked = [];
        els.forEach(function (el) {
          const m = th.messages[Number(el.getAttribute('data-mi'))];
          if (m && m.from !== 'sys' && m.type !== 'sys' && !m.recalled) picked.push(m);
        });
        if (!picked.length) return;
        if (md.pickForward) md.pickForward(picked, '音乐私信');
        else {
          let ok = 0;
          picked.forEach(function (p) { if (H.forwardToChat && H.forwardToChat(p, '音乐私信')) ok++; });
          toast(ok ? '已转发到聊天' : '这些内容转发不了');
        }
      },
      onFav: function (els) {
        const th = dmOf(cid, false);
        if (!th) return;
        const now = Date.now();
        els.forEach(function (el) {
          const m = th.messages[Number(el.getAttribute('data-mi'))];
          if (m) m.fav = now;
        });
        saveNow();
        render();
        toast('已收藏');
      },
      onDelete: function (els) {
        const th = dmOf(cid, false);
        if (!th) return;
        const ids = {};
        els.forEach(function (el) {
          const m = th.messages[Number(el.getAttribute('data-mi'))];
          if (m) ids[m.id] = 1;
        });
        th.messages = th.messages.filter(function (m) { return !m || !ids[m.id]; });
        saveNow();
        render();
        toast('已删除');
      },
      onExit: function () { if (UI.dmSelectCtl === ctl) UI.dmSelectCtl = null; }
    });
    if (!ctl) return;
    UI.dmSelectCtl = ctl;
    ctl.start(startEl);
  }
  function musicOpenDmMenu(el, x, y) {
    const md = H.msgActions;
    if (!md || !md.open || !UI.dmCid) return;
    const cid = UI.dmCid;
    const th = dmOf(cid, false);
    const m = th && th.messages ? th.messages[Number(el.getAttribute('data-mi'))] : null;
    if (!m || m.from === 'sys' || m.type === 'sys' || m.recalled) return;
    const mine = m.from === 'me';
    const prev = dmMsgPreview(m);
    const items = [];
    if (prev && (m.type === 'text' || m.type === 'img' || m.type === 'track' || m.type === 'invite' || m.type === 'gift')) {
      items.push({
        key: 'quote', icon: '❝', label: '引用',
        onClick: function () {
          UI.dmQuote = { from: mine ? 'me' : 'ta', text: prev.slice(0, 90) };
          UI.dmFocus = true;
          render();
        }
      });
    }
    if (prev) items.push({ key: 'copy', icon: '⧉', label: '复制', onClick: function () { md.copy(prev); } });
    if (m.type === 'text' && md.voiceAvailable && md.voiceAvailable(mine, m.text || '')) {
      items.push({ key: 'speak', icon: '♪', label: '朗读', onClick: function () { md.speak(m.text || '', cid); } });
    }
    if (m.type === 'img' && m.img) {
      items.push({ key: 'album', icon: '▣', label: '存相册', onClick: function () { md.saveToAlbum(m.img, m.text || '私信图片'); } });
    }
    items.push({ key: 'select', icon: '☰', label: '多选', onClick: function () { musicStartDmSelect(el); } });
    if (mine) {
      items.push({
        key: 'recall', icon: '↺', label: '撤回', danger: true,
        onClick: function () {
          m.recalled = 1;
          m.recalledAt = Date.now();
          saveNow();
          render();
          toast('已撤回');
        }
      });
    }
    items.push({ key: 'del', icon: '⌫', label: '删除', danger: true, onClick: function () { dmDeleteMessage(cid, m); } });
    md.open(el, items, { x: x, y: y });
  }

  function onAppClick(e) {
    const tabBtn = e.target.closest('[data-mu-tab]');
    if (tabBtn) {
      let id = tabBtn.getAttribute('data-mu-tab');
      if (id === 'pl') { id = 'lib'; UI.libSeg = 'pl'; UI.plId = ''; }
      if (id === 'lib' && UI.tab === 'lib' && (UI.libSeg === 'pl' || UI.plId)) {
        UI.libSeg = 'tracks';
        UI.plId = '';
        render({ scroll: 0 });
        return;
      }
      if (id === 'dm' && UI.tab === 'dm' && UI.dmCid) {
        UI.dmCid = '';
        render({ scroll: 0 });
        return;
      }
      if (id && ['find', 'lib', 'play', 'dm', 'together', 'me', 'set'].indexOf(id) >= 0) {
        if (UI.tab !== id) {
          if ((id === 'play' || id === 'set') && UI.tab !== 'play' && UI.tab !== 'set') UI.prevTab = UI.tab;
          if (id === 'dm') UI.dmCid = '';
          UI.tab = id;
          if (id === 'play') {
            const t = currentTrack();
            if (t && t.source === 'ncm' && lyricInfo(t).state === 'idle') ensureLyrics(t);
          }
          render({ scroll: 0 });
        }
      }
      return;
    }
    const row = e.target.closest('[data-mu="track"]');
    if (row && !e.target.closest('[data-mu="track-menu"]')) {
      playFromContext(row.getAttribute('data-id'), row.getAttribute('data-ctx'));
      return;
    }
    const el = e.target.closest('[data-mu]');
    if (!el) return;
    const act = el.getAttribute('data-mu');
    switch (act) {
      case 'desktop-back':
        if (typeof H.closePanel === 'function') H.closePanel();
        return;
      case 'play-back':
        UI.tab = (UI.prevTab && UI.prevTab !== 'play' && UI.prevTab !== 'set') ? UI.prevTab : 'find';
        render({ scroll: 0 });
        return;
      case 'dm-back':
        if (POV) {
          if (typeof H.closePanel === 'function') H.closePanel();
          return;
        }
        UI.dmCid = '';
        UI.dmQuote = null;
        render({ scroll: 0 });
        return;
      case 'dm-open': {
        const cid = validCid(el.getAttribute('data-id'));
        UI.tab = 'dm';
        UI.dmCid = cid;
        UI.dmQuote = null;
        UI.selCid = cid;
        markMusicActive(cid);
        dmMarkRead(cid);
        saveSoon();
        render({ scroll: 0 });
        return;
      }
      case 'together-dm': {
        const cid = validCid(el.getAttribute('data-id') || activeMusicCid());
        if (UI.modal) { UI.modal = null; renderModal(); }
        if (setMusicDm(cid)) render({ scroll: 0 });
        return;
      }
      case 'clear-find':
        UI.searchInput = '';
        UI.search = '';
        UI.searchRows = [];
        UI.searchDone = false;
        UI.searchBusy = false;
        UI.searchSay = '';
        UI.searchToken++;
        render({ scroll: 0 });
        setTimeout(function () {
          const inp = UI.root && UI.root.querySelector('#mu-find-kw');
          if (inp) { try { inp.focus(); } catch (e) {} }
        }, 30);
        return;
      case 'dm-send':
        sendDmText();
        return;
      case 'dm-quote-cancel':
        UI.dmQuote = null;
        render();
        return;
      case 'dm-more':
        UI.modal = { type: 'dm-more' };
        renderModal();
        return;
      case 'dm-emoji':
        UI.modal = { type: 'dm-emoji' };
        UI.dmEmojiTab = 'sticker';
        renderModal();
        return;
      case 'dm-emj-tab':
        UI.dmEmojiTab = el.getAttribute('data-tab') || 'sticker';
        renderModal();
        return;
      case 'dm-emj-pick': {
        const it = (UI.dmStkFlat || [])[Number(el.getAttribute('data-i'))];
        if (!it) return;
        const cid = UI.dmCid || selectedCid();
        if (!cid) return;
        if (it.src) {
          dmPush(cid, { from: 'me', type: 'img', img: it.src, text: '表情包' });
          dmQueueReply(cid, '表情包', 'img');
          UI.modal = null;
          renderModal();
          saveSoon();
          if (UI.tab === 'dm' && UI.dmCid === cid) render();
          return;
        }
        const txt = String(it.text || '').slice(0, 120);
        if (!txt) return;
        const inp = UI.root && UI.root.querySelector('#mu-dm-input');
        let pos = 0;
        if (inp) {
          const focused = document.activeElement === inp;
          const st = focused && typeof inp.selectionStart === 'number' ? inp.selectionStart : inp.value.length;
          const en = focused && typeof inp.selectionEnd === 'number' ? inp.selectionEnd : inp.value.length;
          const next = (String(inp.value || '').slice(0, st) + txt + String(inp.value || '').slice(en)).slice(0, 500);
          inp.value = next;
          pos = Math.min(next.length, st + txt.length);
          try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        }
        UI.modal = null;
        renderModal();
        const after = UI.root && UI.root.querySelector('#mu-dm-input');
        if (after) {
          try { after.focus(); after.setSelectionRange(pos, pos); } catch (e) {}
        }
        return;
      }
      case 'dm-invite':
        if (UI.modal && UI.modal.type === 'dm-more') { UI.modal = null; renderModal(); }
        userInviteContact(UI.dmCid || selectedCid());
        return;
      case 'dm-send-img': {
        if (UI.modal) { UI.modal = null; renderModal(); }
        const inp = UI.root && UI.root.querySelector('#mu-dm-img-file');
        if (inp) { try { inp.value = ''; } catch (e) {} inp.click(); }
        return;
      }
      case 'dm-send-video': {
        if (UI.modal) { UI.modal = null; renderModal(); }
        const vinp = UI.root && UI.root.querySelector('#mu-dm-video-file');
        if (vinp) { try { vinp.value = ''; } catch (e) {} vinp.click(); }
        return;
      }
      case 'dm-quick': {
        const tool = el.getAttribute('data-tool') || '';
        if (UI.modal) { UI.modal = null; renderModal(); }
        const cid = UI.dmCid || selectedCid();
        if (POV) {
          const names = { gift: '礼物', music: '音乐', snow: '雪迹', wenxin: '问心', touch: '触碰' };
          toast('请到桌面「音乐私信」里使用' + (names[tool] || ''));
          return;
        }
        const Q = window.YanioChatQuick;
        if (Q && typeof Q.open === 'function') Q.open(tool, { box: 'music', cid: cid, name: contactName(cid) });
        else toast('快捷功能还没准备好');
        return;
      }
      case 'dm-fav': {
        if (UI.modal) { UI.modal = null; renderModal(); }
        const cid = UI.dmCid || selectedCid();
        if (POV) { toast('请到桌面「音乐私信」里使用收藏'); return; }
        if (H && typeof H.openFavPicker === 'function') H.openFavPicker({ box: 'music', cid: cid, name: contactName(cid) });
        else toast('收藏功能还没准备好');
        return;
      }
      case 'dm-call': {
        const modeAttr = el.getAttribute('data-mode') || 'voice';
        const mode = modeAttr === 'video' ? 'video' : 'voice';
        const cid = UI.dmCid || selectedCid();
        if (UI.modal) { UI.modal = null; renderModal(); }
        if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
          window.YanioChatCall.start({ app: 'music', cid: cid, name: contactName(cid), mode: mode, hang: modeAttr === 'hang' });
        } else toast('通话功能还没准备好');
        return;
      }
      case 'dm-share-track':
        if (UI.modal && UI.modal.type === 'dm-more') { UI.modal = null; renderModal(); }
        shareTrackToDm();
        return;
      case 'dm-pick-track':
        UI.modal = { type: 'dm-track' };
        UI.dmPickKw = '';
        renderModal();
        setTimeout(function () {
          const inp = UI.root && UI.root.querySelector('#mu-dm-pick-kw');
          if (inp) { try { inp.focus(); } catch (e) {} }
        }, 30);
        return;
      case 'dm-pick-send': {
        const t = trackById(el.getAttribute('data-id'));
        if (t) shareTrackToDm(t);
        return;
      }
      case 'dm-play': {
        const t = trackById(el.getAttribute('data-id'));
        if (!t) { toast('这首歌已经不在曲库了'); return; }
        if (DB.currentId === t.id) { togglePlay(); return; }
        playFromContext(t.id, 'me');
        return;
      }
      case 'dm-scroll-bottom': {
        const box = UI.root.querySelector('#mu-dm-msgs');
        if (box) box.scrollTop = box.scrollHeight;
        return;
      }
      case 'edit-profile': {
        const p = profileOf();
        UI.profileDraft = {
          name: identityMeName() || p.name || myDisplayName(), handle: p.handle || 'yanio',
          bio: p.bio || '把今天的心情，调成喜欢的频率。',
          favLine: p.favLine || '', avatar: '', avatarCleared: false, banner: p.banner || '',
          theme: p.theme || 'mono', updatedAt: p.updatedAt || 0
        };
        UI.modal = { type: 'profile' };
        renderModal();
        return;
      }
      case 'prof-theme': {
        if (UI.profileDraft) UI.profileDraft.theme = el.getAttribute('data-v') || 'mono';
        renderModal();
        return;
      }
      case 'prof-avatar-pick': {
        const inp = UI.root.querySelector('#mu-profile-avatar-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      case 'prof-banner-pick': {
        const inp = UI.root.querySelector('#mu-profile-banner-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      case 'prof-avatar-clear':
        if (UI.profileDraft) { UI.profileDraft.avatar = ''; UI.profileDraft.avatarCleared = true; }
        renderModal();
        return;
      case 'prof-banner-clear':
        if (UI.profileDraft) UI.profileDraft.banner = '';
        renderModal();
        return;
      case 'prof-save': {
        if (!UI.profileDraft) return;
        const draft = UI.profileDraft;
        const p = normProfile(draft);
        const ID = identityRawApi();
        if (ID) {
          const cur = identityMe() || {};
          const nm = String(p.name || '').trim();
          if (nm && nm !== '我' && nm !== '用户' && nm !== String(cur.me || '') && typeof ID.setName === 'function') {
            if (!ID.setName('chat', 'me', nm, { remember: true })) { toast('昵称没保存上，请稍后再试'); return; }
          } else if ((nm === '我' || !nm) && cur.me && cur.me !== '用户' && cur.me !== '我' && typeof ID.setName === 'function') {
            try { ID.setName('chat', 'me', '用户', { remember: false }); } catch (e) {}
          }
          if (typeof ID.setAvatar === 'function') {
            if (draft.avatar) {
              if (!ID.setAvatar('chat', 'me', draft.avatar, {})) { toast('头像没保存上，请稍后再试'); return; }
            } else if (draft.avatarCleared) {
              try { ID.setAvatar('chat', 'me', '', {}); } catch (e) {}
            }
          }
          p.name = '';
          p.avatar = '';
        } else {
          p.avatar = '';
        }
        p.updatedAt = Date.now();
        DB.profile = p;
        saveDb();
        UI.profileDraft = null;
        UI.modal = null;
        renderModal();
        render();
        toast('主页已更新');
        return;
      }
      case 'me-open-pl':
        UI.tab = 'lib';
        UI.libSeg = 'pl';
        UI.plId = '';
        render({ scroll: 0 });
        return;
      case 'me-play-top': {
        const list = profileTopTracks(8);
        if (!list.length) { toast('曲库还没有歌'); return; }
        playTrack(list[0].id, { queueIds: list.map(function (t) { return t.id; }) });
        return;
      }
      case 'go-set':
        if (UI.tab !== 'set') UI.prevTab = UI.tab;
        UI.tab = 'set';
        render({ scroll: 0 });
        return;
      case 'leave-set':
        UI.tab = (UI.prevTab && UI.prevTab !== 'set') ? UI.prevTab : 'find';
        render({ scroll: 0 });
        return;
      case 'set-group':
        UI.openGroup = UI.openGroup === el.getAttribute('data-g') ? '' : el.getAttribute('data-g');
        render();
        return;
      case 'toggle-ncm':
        UI.ncmOpen = !UI.ncmOpen;
        render();
        return;
      case 'toggle-about':
        UI.aboutOpen = !UI.aboutOpen;
        render();
        return;
      case 'look-reset': {
        const k = el.getAttribute('data-k');
        if (k && k in defaultLook()) {
          DB.look = Object.assign(lookOf(), {});
          DB.look[k] = '';
          applyLook(); saveSoon(); render();
        }
        return;
      }
      case 'look-reset-all': {
        const oldImg = lookOf().dmBgImg;
        DB.look = defaultLook();
        if (oldImg && oldImg.indexOf(COVER_REF) === 0) {
          const key = oldImg.slice(COVER_REF.length);
          delete coverMem[key];
          idbDel(STORE_COVERS, key).catch(function () {});
        }
        applyLook(); saveSoon(); render();
        toast('已恢复默认黑白');
        return;
      }
      case 'look-dm-img': {
        const inp = UI.root && UI.root.querySelector('#mu-dm-bg-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      case 'look-dm-img-clear': {
        const old = lookOf().dmBgImg;
        DB.look = Object.assign(lookOf(), { dmBgImg: '' });
        if (old && old.indexOf(COVER_REF) === 0) {
          const key = old.slice(COVER_REF.length);
          delete coverMem[key];
          idbDel(STORE_COVERS, key).catch(function () {});
        }
        applyLook(); saveSoon(); render();
        return;
      }
      case 'lib-seg':
        UI.libSeg = el.getAttribute('data-v') === 'pl' ? 'pl' : 'tracks';
        UI.plId = '';
        render({ scroll: 0 });
        return;
      case 'open-add':
        UI.modal = { type: 'add' };
        UI.addText = '';
        renderModal();
        setTimeout(function () {
          const ta = UI.root && UI.root.querySelector('#mu-add-text');
          if (ta) { try { ta.focus(); } catch (e) {} }
        }, 30);
        return;
      case 'pick-local': {
        UI.modal = null;
        renderModal();
        const inp = UI.root.querySelector('#mu-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      case 'pick-local-dir': {
        UI.modal = null;
        renderModal();
        const inp = UI.root.querySelector('#mu-dir');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      case 'add-submit': {
        const ta = UI.root.querySelector('#mu-add-text');
        const txt = ta ? String(ta.value || '') : '';
        const dropEl = UI.root.querySelector('#mu-add-dropvip');
        if (dropEl) UI.addDropVip = !!dropEl.checked;
        UI.addText = txt;
        UI.modal = null;
        renderModal();
        importInputText(txt, { dropVip: UI.addDropVip });
        return;
      }
      case 'do-search': {
        const inp = UI.root.querySelector('#mu-find-kw');
        launchSearch(inp ? inp.value : UI.searchInput);
        return;
      }
      case 'hist-q':
      case 'mood-q': {
        const q = el.getAttribute('data-q') || '';
        UI.searchInput = q;
        launchSearch(q);
        return;
      }
      case 'search-play':
        playSearchRow(el.getAttribute('data-nid'), el.getAttribute('data-ctx'));
        return;
      case 'search-add': {
        const row = findRowByNid(el.getAttribute('data-nid'));
        if (!row) return;
        const existed = !!trackByNid(row.nid);
        addNcmRow(row, false);
        saveSoon();
        toast(existed ? '《' + row.name + '》已在曲库' : '已加入曲库：《' + row.name + '》', 1600);
        if (UI.tab === 'find') renderFindResults();
        else if (alive()) render();
        return;
      }
      case 'hot-pl': {
        const pid = el.getAttribute('data-id') || '';
        const nm = el.getAttribute('data-name') || '';
        importPlaylistById(pid, nm, { dropVip: UI.addDropVip });
        return;
      }
      case 'ncm-daily':
        refreshDaily(false);
        return;
      case 'ncm-lists':
        refreshMyLists(false);
        return;
      case 'ncm-save': {
        const ckEl = UI.root.querySelector('#mu-ncm-cookie');
        const apiEl = UI.root.querySelector('#mu-ncm-api');
        DB.ncmCookie = normCookie(ckEl ? ckEl.value : '');
        DB.ncmApi = String(apiEl ? apiEl.value : '').trim().slice(0, 300);
        ncmCacheReset();
        UI.ncmSay = '';
        saveDb();
        if (!DB.ncmCookie) { toast('还没填 MUSIC_U'); render(); return; }
        toast('正在验证网易云账号…', 1800);
        syncProfile(true).then(function (p) {
          if (p) {
            /* 已连接自己的账号：默认保留导入歌单里的会员曲，需要仍可手动勾「移除会员音乐」 */
            UI.addDropVip = false;
            toast('已连接：' + (p.nickname || '网易云用户'), 2000);
            refreshDaily(true).then(function () { refreshMyLists(true); });
          } else {
            toast(UI.ncmSay || '没连上：检查 Cookie 与接口地址', 2800);
            if (alive()) render();
          }
        });
        return;
      }
      case 'ncm-logout':
        DB.ncmCookie = '';
        ncmCacheReset();
        DB.ncmProfile = null;
        DB.ncmDaily = [];
        DB.ncmDailyAt = 0;
        DB.ncmLists = [];
        DB.ncmListsAt = 0;
        UI.ncmSay = '';
        saveDb();
        if (alive()) render();
        toast('已清除网易云账号信息');
        return;
      case 'import-own-pl':
        importPlaylistById(el.getAttribute('data-id'), el.getAttribute('data-name') || '', { dropVip: UI.addDropVip });
        return;
      case 'play': togglePlay(); return;
      case 'prev': playPrev(); return;
      case 'next': clearPauseTimer(); playNext(true); return;
      case 'mode': cycleMode(); return;
      case 'queue':
        UI.modal = { type: 'queue' };
        renderModal();
        return;
      case 'fav': toggleFav(currentTrack()); return;
      case 'add-pl': {
        const t = currentTrack();
        if (!t) { toast('先播放一首歌'); return; }
        UI.modal = { type: 'playlists', trackId: t.id };
        renderModal();
        return;
      }
      case 'queue-next': queueNext(currentTrack()); return;
      case 'edit': {
        const t = currentTrack();
        if (!t) return;
        openEditModal(t);
        return;
      }
      case 'excerpt': manualExcerpt(); return;
      case 'lyric-retry': {
        const t = currentTrack();
        if (!t) return;
        delete UI.lyricCache[t.id];
        delete UI.lyricPromises[t.id];
        delete UI.lyricState[t.id];
        render();
        ensureLyrics(t, true);
        return;
      }
      case 'invite': userInviteContact(); return;
      case 'end-together': endTogether(false); return;
      case 'inv-answer': respondInvite(el.getAttribute('data-id'), el.getAttribute('data-v')); return;
      case 'track-menu': {
        e.stopPropagation();
        const t = trackById(el.getAttribute('data-id'));
        if (!t) return;
        const ctx = el.getAttribute('data-ctx') || '';
        UI.modal = { type: 'track', trackId: t.id, plId: ctx.indexOf('pl:') === 0 ? ctx.slice(3) : '' };
        renderModal();
        return;
      }
      case 'lrc-seek': {
        const tt = el.getAttribute('data-t');
        if (tt != null) seekTo(Number(tt));
        return;
      }
      case 'lib-filter':
        UI.libFilter = el.getAttribute('data-v') || 'all';
        UI.libShow = 80;
        UI.libSeg = 'tracks';
        render();
        return;
      case 'lib-more':
        UI.libShow = Math.max(40, Number(UI.libShow) || 80) + 80;
        renderLibListOnly();
        return;
      case 'vip-drop':
        dropLibraryVip();
        return;
      case 'new-pl': newPlaylistFlow(null); return;
      case 'open-pl':
        UI.tab = 'lib';
        UI.libSeg = 'pl';
        UI.plId = el.getAttribute('data-id') || '';
        UI.modal = null;
        render({ scroll: 0 });
        return;
      case 'pl-back':
        UI.libSeg = 'pl';
        UI.plId = '';
        render({ scroll: 0 });
        return;
      case 'pl-play': {
        const p = DB.playlists.filter(function (x) { return x.id === UI.plId; })[0];
        if (!p || !p.trackIds.length) return;
        const first = p.trackIds.map(trackById).filter(Boolean)[0];
        if (first) playTrack(first.id, { queueIds: p.trackIds.slice() });
        return;
      }
      case 'pl-shuffle': {
        const p = DB.playlists.filter(function (x) { return x.id === UI.plId; })[0];
        if (!p || !p.trackIds.length) return;
        const list = p.trackIds.map(trackById).filter(Boolean);
        if (!list.length) return;
        DB.mode = 'shuffle';
        saveSoon();
        const pick = list[randInt(0, list.length - 1)];
        playTrack(pick.id, { queueIds: p.trackIds.slice() });
        toast('已切换随机播放');
        return;
      }
      case 'pl-rename': {
        const p = DB.playlists.filter(function (x) { return x.id === UI.plId; })[0];
        if (p) renamePlaylist(p);
        return;
      }
      case 'pl-del': {
        const p = DB.playlists.filter(function (x) { return x.id === UI.plId; })[0];
        if (p) deletePlaylist(p);
        return;
      }
      case 'set-reset': {
        const cid = selectedCid();
        delete DB.byContact[cid];
        saveDb();
        render();
        toast('已恢复 ' + contactName(cid) + ' 的默认设置');
        return;
      }
      case 'set-toggle': {
        const cid = selectedCid();
        const k = el.getAttribute('data-k');
        if (k) { setCfg(cid, { [k]: !cfgOf(cid)[k] }); render(); }
        return;
      }
      case 'sel-cid':
        UI.selCid = validCid(el.getAttribute('data-id'));
        render();
        return;
      case 'clear-all': clearAllMusic(); return;
      case 'modal-close':
      case 'mask-close':
        if (UI.modal && UI.modal.type === 'profile') UI.profileDraft = null;
        UI.modal = null;
        renderModal();
        return;
      case 'modal-play': {
        const t = UI.modal && trackById(UI.modal.trackId);
        UI.modal = null;
        if (t) playFromContext(t.id, 'lib');
        return;
      }
      case 'modal-next': {
        const t = UI.modal && trackById(UI.modal.trackId);
        UI.modal = null;
        if (t) queueNext(t);
        return;
      }
      case 'modal-addpl': {
        const pickPid = el.getAttribute('data-pid');
        if (pickPid) {
          const pickT = UI.modal && trackById(UI.modal.trackId);
          if (pickT) addToPlaylist(pickPid, pickT);
          return;
        }
        if (UI.modal && UI.modal.trackId) {
          UI.modal = { type: 'playlists', trackId: UI.modal.trackId };
          renderModal();
        }
        return;
      }
      case 'modal-newpl': {
        const t = UI.modal && trackById(UI.modal.trackId);
        UI.modal = null;
        renderModal();
        newPlaylistFlow(t);
        return;
      }
      case 'modal-fav': {
        const t = UI.modal && trackById(UI.modal.trackId);
        UI.modal = null;
        renderModal();
        if (t) toggleFav(t);
        return;
      }
      case 'modal-edit': {
        const id = UI.modal && UI.modal.trackId;
        if (id) openEditModal(trackById(id));
        return;
      }
      case 'modal-cover': {
        const t = UI.modal && trackById(UI.modal.trackId);
        if (t) toggleCoverUpload(t);
        return;
      }
      case 'modal-cover-reset': {
        const t = UI.modal && trackById(UI.modal.trackId);
        if (t) resetCover(t);
        return;
      }
      case 'modal-rmpl': {
        if (UI.modal && UI.modal.plId && UI.modal.trackId) removeFromPlaylist(UI.modal.plId, UI.modal.trackId);
        return;
      }
      case 'modal-delete': {
        const t = UI.modal && trackById(UI.modal.trackId);
        if (t) deleteTrack(t.id);
        return;
      }
      case 'edit-save': saveEditModal(); return;
      case 'q-play': {
        const i = Number(el.getAttribute('data-i'));
        if (isFinite(i) && DB.queue[i]) {
          const id = DB.queue[i];
          UI.modal = null;
          playTrack(id, { keepQueue: true, queueIndex: i });
        }
        return;
      }
      case 'q-rm': {
        e.stopPropagation();
        const i = Number(el.getAttribute('data-i'));
        if (isFinite(i) && i >= 0 && i < DB.queue.length) {
          const wasCurrent = DB.queue[i] === DB.currentId;
          DB.queue.splice(i, 1);
          if (wasCurrent) {
            UI.modal = null;
            UI.token++;
            try { if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); audioEl.dataset.tid = ''; } } catch (e2) {}
            UI.playing = false; UI.loading = false;
            if (DB.queue.length) {
              const ni = Math.max(0, Math.min(DB.queue.length - 1, i));
              DB.qi = ni;
              DB.currentId = '';
              render();
              playTrack(DB.queue[ni], { keepQueue: true, queueIndex: ni });
            } else {
              DB.currentId = ''; DB.currentTime = 0; DB.qi = 0;
              saveDb();
              render();
            }
          } else {
            DB.qi = Math.max(0, DB.queue.indexOf(DB.currentId));
            saveSoon();
            renderModal();
          }
        }
        return;
      }
      default:
        break;
    }
  }
  function applyProfileImageFile(kind, file) {
    if (!UI.profileDraft) return;
    const isBanner = kind === 'banner';
    compressImageFile(file, isBanner ? 1100 : 360, isBanner ? 0.8 : 0.86, isBanner ? 480000 : 260000).then(function (url) {
      if (!url) { toast('图片没处理成功，换一张小一点的试试'); return; }
      if (!UI.profileDraft) return;
      if (isBanner) UI.profileDraft.banner = url;
      else { UI.profileDraft.avatar = url; UI.profileDraft.avatarCleared = false; }
      if (UI.modal && UI.modal.type === 'profile') renderModal();
      toast(isBanner ? '横幅已更新' : '头像已更新');
    });
  }
  function onAppInput(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'mu-dm-pick-kw') {
      UI.dmPickKw = String(t.value || '').slice(0, 40);
      const box = UI.root && UI.root.querySelector('#mu-dm-pick-list');
      if (box) box.innerHTML = renderDmPickList();
    } else if (t.id === 'mu-dm-input') {
      if (UI.dmCid) {
        const th = dmOf(UI.dmCid, true);
        if (th) th.draft = String(t.value || '').slice(0, 500);
        saveSoon();
      }
    } else if (t.id === 'mu-prof-name' || t.id === 'mu-prof-handle' || t.id === 'mu-prof-bio' || t.id === 'mu-prof-line') {
      if (UI.profileDraft) {
        const key = t.id === 'mu-prof-name' ? 'name' : (t.id === 'mu-prof-handle' ? 'handle' : (t.id === 'mu-prof-bio' ? 'bio' : 'favLine'));
        UI.profileDraft[key] = String(t.value || '');
      }
    } else if (t.id === 'mu-find-kw') {
      UI.searchInput = String(t.value || '').slice(0, 60);
      const clr = UI.root && UI.root.querySelector('.mu-search-clear');
      if (clr) clr.hidden = !UI.searchInput;
      if (!UI.searchInput && UI.search) {
        UI.search = '';
        UI.searchRows = [];
        UI.searchDone = false;
        UI.searchBusy = false;
        UI.searchSay = '';
        UI.searchToken++;
        render({ scroll: 0 });
        const inp = UI.root && UI.root.querySelector('#mu-find-kw');
        if (inp) { try { inp.focus(); } catch (x) {} }
      }
    } else if (t.id === 'mu-lib-kw') {
      UI.libKw = String(t.value || '').slice(0, 40);
      UI.libShow = 80;
      renderLibListOnly();
    } else if (t.id === 'mu-add-text') {
      UI.addText = String(t.value || '').slice(0, 8000);
    } else if (t.id === 'mu-seek') {
      UI.seeking = true;
      const tr = currentTrack();
      const dur = effectiveDur(tr);
      const cur = dur * (Number(t.value) / 1000);
      const tc = UI.root.querySelector('#mu-tc');
      if (tc) tc.textContent = M.formatTime(cur);
      setRangeFill(t, Number(t.value) / 10);
    } else if (t.getAttribute && t.getAttribute('data-mu') === 'look-color') {
      const k = t.getAttribute('data-k');
      if (k && k in defaultLook()) {
        DB.look = Object.assign(lookOf(), {});
        DB.look[k] = normHex(t.value);
        applyLook();
        saveSoon();
        const row = t.closest && t.closest('.mu-color-row');
        const reset = row && row.querySelector('.mu-color-reset');
        if (reset) reset.disabled = !DB.look[k];
      }
    } else if (t.id === 'mu-vol') {
      const v = Math.round(M.clamp(Number(t.value) || 0, 0, 100));
      DB.volume = v;
      if (audioEl) audioEl.volume = v / 100;
      const vt = UI.root.querySelector('#mu-vol-text');
      if (vt) vt.textContent = String(v);
      setRangeFill(t, v);
      saveSoon();
    }
  }
  function onAppChange(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'mu-file' || t.id === 'mu-dir') { addLocalTracks(t.files); return; }
    if (t.id === 'mu-add-dropvip') { UI.addDropVip = !!t.checked; return; }
    if (t.id === 'mu-cover-file') { applyCoverFile(t.files && t.files[0]); return; }
    if (t.id === 'mu-profile-avatar-file') { applyProfileImageFile('avatar', t.files && t.files[0]); return; }
    if (t.id === 'mu-profile-banner-file') { applyProfileImageFile('banner', t.files && t.files[0]); return; }
    if (t.id === 'mu-dm-bg-file') { applyDmBgFile(t.files && t.files[0]); return; }
    if (t.id === 'mu-dm-img-file') {
      const f = t.files && t.files[0];
      try { t.value = ''; } catch (e) {}
      if (f) sendDmImageFile(f);
      return;
    }
    if (t.id === 'mu-dm-video-file') {
      const f = t.files && t.files[0];
      try { t.value = ''; } catch (e) {}
      if (f) sendDmVideoFile(f);
      return;
    }
    if (t.getAttribute && t.getAttribute('data-mu') === 'look-color') { saveNow(); return; }
    if (t.id === 'mu-seek') {
      UI.seeking = false;
      const tr = currentTrack();
      seekTo(effectiveDur(tr) * (Number(t.value) / 1000));
      return;
    }
    if (t.id === 'mu-vol') {
      DB.volume = Math.round(M.clamp(Number(t.value) || 0, 0, 100));
      if (audioEl) audioEl.volume = DB.volume / 100;
      setRangeFill(t, DB.volume);
      saveDb();
      return;
    }
    const setKey = t.getAttribute && t.getAttribute('data-mu-set');
    if (setKey) {
      const cid = selectedCid();
      let v = Number(t.value);
      if (!isFinite(v)) v = cfgOf(cid)[setKey];
      const patch = {};
      patch[setKey] = v;
      const next = setCfg(cid, patch);
      t.value = String(next[setKey]);
    }
  }
  function bindAppEvents(app) {
    app.addEventListener('click', onAppClick);
    app.addEventListener('input', onAppInput);
    app.addEventListener('change', onAppChange);
    app.addEventListener('keydown', function (e) {
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('.mu-result[data-mu="search-play"]') && tag !== 'button') {
        e.preventDefault();
        playSearchRow(e.target.getAttribute('data-nid'), e.target.getAttribute('data-ctx'));
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('.mu-row[data-mu="track"]') && tag !== 'button') {
        e.preventDefault();
        playFromContext(e.target.getAttribute('data-id'), e.target.getAttribute('data-ctx'));
      } else if (e.key === 'Enter' && e.target && e.target.id === 'mu-find-kw') {
        e.preventDefault();
        launchSearch(e.target.value);
      } else if (e.key === 'Enter' && e.target && e.target.id === 'mu-dm-input') {
        e.preventDefault();
        sendDmText();
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('.mu-dm-card-main') && tag !== 'button') {
        e.preventDefault();
        const t = trackById(e.target.getAttribute('data-id'));
        if (t) playFromContext(t.id, 'me');
      }
    });
    app.addEventListener('error', function (e) {
      if (e.target && e.target.tagName === 'IMG') { try { e.target.style.display = 'none'; } catch (x) {} }
    }, true);
    app.addEventListener('dragenter', function (e) {
      if (!e.dataTransfer || !e.dataTransfer.types) return;
      if (Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') < 0) return;
      e.preventDefault();
      UI.dragDepth++;
      const d = app.querySelector('#mu-drop');
      if (d) { d.hidden = false; d.classList.add('over'); }
    });
    app.addEventListener('dragover', function (e) {
      if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) e.preventDefault();
    });
    app.addEventListener('dragleave', function () {
      UI.dragDepth = Math.max(0, UI.dragDepth - 1);
      if (!UI.dragDepth) {
        const d = app.querySelector('#mu-drop');
        if (d) { d.classList.remove('over'); d.hidden = true; }
      }
    });
    app.addEventListener('drop', function (e) {
      if (!e.dataTransfer) return;
      const hasFiles = (e.dataTransfer.files && e.dataTransfer.files.length) || (e.dataTransfer.items && e.dataTransfer.items.length);
      if (!hasFiles) return;
      e.preventDefault();
      UI.dragDepth = 0;
      const d = app.querySelector('#mu-drop');
      if (d) { d.classList.remove('over'); d.hidden = true; }
      filesFromDrop(e.dataTransfer).then(function (files) { addLocalTracks(files); });
    });
  }
  function onKeyDown(e) {
    if (!alive()) return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (e.key === 'Escape' && UI.modal) { UI.modal = null; renderModal(); }
    else if (e.key === ' ' && UI.tab === 'play') { e.preventDefault(); togglePlay(); }
  }

  /* ---------------- 计时 / 生命周期 ---------------- */
  /* 进度条 / 歌词只在真正播放时用 rAF 驱动（约 8Hz），暂停、加载、隐藏时完全停下 */
  function startProgressLoop() {
    if (UI.progressRaf || typeof requestAnimationFrame !== 'function') return;
    UI.progressLast = 0;
    const step = function (ts) {
      UI.progressRaf = 0;
      if (!alive() || !isPlaying()) return;
      if (!UI.progressLast || ts - UI.progressLast >= 120) {
        UI.progressLast = ts;
        paintProgress();
      }
      UI.progressRaf = requestAnimationFrame(step);
    };
    UI.progressRaf = requestAnimationFrame(step);
  }
  function stopProgressLoop() {
    if (UI.progressRaf) { try { cancelAnimationFrame(UI.progressRaf); } catch (e) {} UI.progressRaf = 0; }
    UI.progressLast = 0;
  }
  function startTimers() {
    stopTimers(true);
    UI.inviteTimer = setInterval(function () {
      if (!alive()) return;
      tickInvites();
      tickDm();
    }, 1000);
  }
  function stopTimers(keepPause) {
    stopProgressLoop();
    if (UI.inviteTimer) { clearInterval(UI.inviteTimer); UI.inviteTimer = 0; }
    if (!keepPause) clearPauseTimer();
    if (UI.saveTimer) { clearTimeout(UI.saveTimer); UI.saveTimer = 0; }
  }
  function savePlaybackNow() {
    if (!DB) return;
    if (audioEl && audioEl.dataset.tid === DB.currentId && audioEl.getAttribute('src')) {
      const t = audioEl.currentTime;
      if (isFinite(t)) DB.currentTime = t;
    }
    saveDb();
  }
  /* 只退出界面，不打断正在播放的音频：音频元素、本地 Blob URL 与播放进度都保留 */
  function detachUI() {
    if (!UI.root) return;
    if (UI.dmSelectCtl) { const c = UI.dmSelectCtl; UI.dmSelectCtl = null; c.stop(); }
    if (UI.lpDetach) { try { UI.lpDetach(); } catch (e) {} UI.lpDetach = null; }
    if (H.msgActions && H.msgActions.close) { try { H.msgActions.close(); } catch (e) {} }
    savePlaybackNow();
    stopTimers(true);
    UI.root = null;
    UI.app = null;
    try { scheduleMusicBg(); } catch (e) {}
    UI.modal = null;
    UI.profileDraft = null;
    UI.dmFocus = false;
    UI.seeking = false;
    UI.loading = false;
  }
  function destroyPlayback() {
    stopTimers();
    clearMediaSession();
    try { if (audioEl) audioEl.pause(); } catch (e) {}
    try { if (audioEl) { audioEl.removeAttribute('src'); audioEl.load(); audioEl.dataset.tid = ''; } } catch (e) {}
    UI.playing = false; UI.loading = false;
    Object.keys(UI.trackUrls).forEach(function (id) { try { URL.revokeObjectURL(UI.trackUrls[id]); } catch (e) {} });
    UI.trackUrls = {};
  }
  function shellTemplate() {
    const nav = [
      ['find', '发现', 'compass'], ['lib', '曲库', 'library'], ['dm', '私信', 'chat'],
      ['together', '一起听', 'headphones'], ['me', '我的', 'user']
    ];
    return '<div class="mu-app" data-mu-app data-tab="find">' +
      '<div class="mu-ambient" aria-hidden="true"><span id="mu-amb"></span></div>' +
      renderTop() +
      '<div class="mu-body" id="mu-body"></div>' +
      '<div class="mu-dock" id="mu-dock">' +
        '<div class="mu-mini" id="mu-mini" hidden></div>' +
        '<nav class="mu-nav" aria-label="音乐导航">' +
          nav.map(function (x) {
            return '<button type="button" class="mu-nav-btn' + (x[0] === 'find' ? ' on' : '') + '" data-mu-tab="' + x[0] + '" aria-selected="' + (x[0] === 'find' ? 'true' : 'false') + '">' +
              ico(x[2]) + '<span>' + x[1] + '</span>' +
              (x[0] === 'dm' ? '<i class="mu-nav-badge" id="mu-dm-badge" hidden>0</i>' : '') +
              '</button>';
          }).join('') +
        '</nav>' +
      '</div>' +
      '<div class="mu-modal" id="mu-modal" hidden></div>' +
      '<div class="mu-importbar" id="mu-importbar" role="status" aria-live="polite" hidden>' +
        '<span id="mu-imp-text"></span><i aria-hidden="true"><b id="mu-imp-fill"></b></i>' +
      '</div>' +
      '<input type="file" id="mu-file" accept="audio/*,.mp3,.m4a,.wav,.flac,.aac,.ogg,.oga,.opus,.weba,.webm,.wma,.aiff,.aif,.amr,.mka,.m4b,.mp4" multiple hidden>' +
      '<input type="file" id="mu-dir" webkitdirectory multiple hidden>' +
      '<input type="file" id="mu-cover-file" accept="image/*" hidden>' +
      '<input type="file" id="mu-profile-avatar-file" accept="image/*" hidden>' +
      '<input type="file" id="mu-profile-banner-file" accept="image/*" hidden>' +
      '<input type="file" id="mu-dm-bg-file" accept="image/*" hidden>' +
      '<input type="file" id="mu-dm-img-file" accept="image/*" hidden>' +
      '<input type="file" id="mu-dm-video-file" accept="video/*" hidden>' +
      '</div>';
  }
  function build(root) {
    if (UI.root) detachUI();
    const keepAudio = !!(audioEl && DB && audioEl.dataset.tid && audioEl.getAttribute('src') && audioEl.dataset.tid === DB.currentId);
    if (!keepAudio) loadDb();
    const wantPlay = !!UI.pendingPlayTab;
    UI.pendingPlayTab = false;
    UI.root = root;
    UI.tab = POV ? 'dm' : (wantPlay ? 'play' : 'find');
    UI.prevTab = 'find';
    UI.libSeg = 'tracks';
    UI.openGroup = '';
    UI.ncmOpen = false;
    UI.aboutOpen = false;
    UI.modal = null;
    UI.dmCid = POV ? povCid() : '';
    UI.dmFocus = false;
    UI.dmScroll = false;
    UI.dmPickKw = '';
    UI.dmQuote = null;
    UI.dmSelectCtl = null;
    UI.profileDraft = null;
    UI.plId = '';
    UI.libFilter = 'all';
    UI.libKw = '';
    UI.search = '';
    UI.searchInput = '';
    UI.searchRows = [];
    UI.searchBusy = false;
    UI.searchDone = false;
    UI.searchSay = '';
    UI.addText = '';
    UI.lastLrcIdx = -2;
    UI.lastLrcText = '';
    UI.dragDepth = 0;
    UI.loading = false;
    UI.seeking = false;
    UI.selCid = activeCid();
    if (POV) UI.selCid = povCid();
    if (!contactExists(UI.selCid)) UI.selCid = validCid('');
    if (DB.together && DB.together.cid && contactExists(DB.together.cid)) UI.selCid = DB.together.cid;
    const hubT = !POV && H && H._hubAccountTarget;
    if (hubT && hubT.app === 'music') {
      H._hubAccountTarget = null;
      const wantCid = String(hubT.cid || '');
      if (Date.now() - (Number(hubT.at) || 0) < 30000 && wantCid && contactExists(wantCid)) {
        setMusicDm(wantCid);
      }
    }
    const cbT = !POV && H && H._chatboxTarget;
    if (cbT && cbT.box === 'music') {
      H._chatboxTarget = null;
      if (!Number(cbT.at) || Date.now() - Number(cbT.at) <= 60000) setMusicDm(String(cbT.cid || ''));
    }
    root.innerHTML = shellTemplate();
    UI.app = root.querySelector('.mu-app');
    if (UI.app && POV) UI.app.classList.add('mu-pov');
    applyLook();
    bindAppEvents(UI.app);
    if (UI.lpDetach) { try { UI.lpDetach(); } catch (e) {} UI.lpDetach = null; }
    if (H.msgActions && H.msgActions.bindLongPress) {
      UI.lpDetach = H.msgActions.bindLongPress(UI.app, {
        itemSelector: '.mu-dm-msg[data-mi]',
        ignoreSelector: '.mu-dm-card-acts button, .mu-dm-chip, .mu-dm-head-btn, .sms-voice-btn, #mu-dm-input, .mu-dm-send',
        skip: function (el) {
          if (!alive() || UI.tab !== 'dm' || !UI.dmCid) return true;
          if (UI.dmSelectCtl && UI.dmSelectCtl.active()) return true;
          const th = dmOf(UI.dmCid, false);
          const m = th && th.messages ? th.messages[Number(el.getAttribute('data-mi'))] : null;
          return !m || m.from === 'sys' || m.type === 'sys' || !!m.recalled;
        },
        onOpen: function (el, x, y) { musicOpenDmMenu(el, x, y); }
      });
    }
    if (DB.currentId && !trackById(DB.currentId)) {
      DB.currentId = ''; DB.currentTime = 0;
      try { if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); audioEl.dataset.tid = ''; } } catch (e) {}
    }
    render();
    refreshCovers();
    startTimers();
    if (isPlaying()) startProgressLoop();
    syncMediaSession(currentTrack());
    DB.lastOpenAt = Date.now();
    saveNow();
  }

  window.addEventListener('yanio:panel-close', function () { if (UI.root) detachUI(); });
  window.addEventListener('yanio:quick-app-close', function (e) {
    if (e && e.detail && e.detail.app === 'music' && UI.root) detachUI();
  });
  window.addEventListener('yanio:music-quick-send', function (e) {
    const d = e && e.detail;
    if (!d || !d.payload) return;
    if (!DB) { try { loadDb(); } catch (err) {} }
    const cid = String(d.cid || UI.dmCid || selectedCid() || '');
    if (!cid || !contactExists(cid)) return;
    const p = d.payload || {};
    let msg = null;
    if (p.kind === 'image') {
      let src = String(p.src || p.img || '');
      if (!src) return;
      msg = { from: 'me', type: 'img', img: src, text: String(p.text || '图片').slice(0, 80) };
      if (p.snow) msg.snow = 1;
    } else if (p.kind === 'wenxin') {
      msg = { from: 'me', type: 'wenxin', text: String(p.text || '[问心]').slice(0, 300), wenxin: p.wenxin };
    } else if (p.kind === 'gift') {
      const gf = (p.gift && typeof p.gift === 'object') ? p.gift : {};
      const gift = {
        gid: String(gf.gid || '').slice(0, 40),
        name: String(gf.name || '').slice(0, 20),
        emoji: String(gf.emoji || '🎁').slice(0, 8) || '🎁',
        fen: Math.max(0, Math.round(Number(gf.fen) || 0)),
        cat: String(gf.cat || '').slice(0, 12),
        wish: String(gf.wish || '').slice(0, 60),
        note: String(gf.note || '').slice(0, 120),
        recordId: String(gf.recordId || '').slice(0, 40)
      };
      if (typeof gf.img === 'string' && /^(?:data:image\/|mref:)/i.test(gf.img) && (gf.img.indexOf('mref:') === 0 || gf.img.length <= 400000)) gift.img = gf.img;
      msg = { from: 'me', type: 'gift', text: String(p.text || ('[礼物] ' + (gift.name || '礼物'))).slice(0, 300), gift: gift };
    } else if (p.kind === 'touch') {
      const tc = (p.touch && typeof p.touch === 'object') ? p.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim().slice(0, 120);
      msg = {
        from: 'me', type: 'text', kind: 'touch',
        text: String(p.text || ('[触碰] ' + acts.join('、') + (note ? '：' + note : ''))).slice(0, 500),
        touch: { actions: acts, note: note }
      };
    } else if (p.kind === 'voice') {
      msg = { from: 'me', type: 'text', text: String(p.text || '[语音]').slice(0, 500) };
    } else if (p.kind === 'music' && p.music && typeof p.music === 'object') {
      const mu = p.music;
      const title = String(mu.title || '').slice(0, 120);
      if (mu.invite || mu.inviteId) {
        let inv = (DB.invites || []).filter(function (x) { return x && x.id === mu.inviteId; })[0];
        if (!inv) {
          const tr = trackById(String(mu.id || '')) || { id: String(mu.id || ''), title: title, artist: String(mu.artist || '') };
          inv = pushInvite(cid, 'me', tr, { noDm: true });
          inv.due = Date.now() + randInt(1400, 2800);
          DB.lastInviteAt[cid] = Date.now();
          try { if (!alive()) scheduleMusicBg(true); } catch (err) {}
        }
        msg = {
          from: 'me', type: 'invite', inviteId: inv.id,
          trackId: String(inv.trackId || mu.id || ''), trackTitle: String(inv.trackTitle || title),
          trackArtist: String(inv.trackArtist || mu.artist || ''), at: Date.now()
        };
      } else {
        msg = {
          from: 'me', type: 'track', trackId: String(mu.id || ''), trackTitle: title,
          trackArtist: String(mu.artist || ''), text: '分享给你一首歌', at: Date.now()
        };
      }
    } else {
      msg = { from: 'me', type: 'text', text: String(p.text || '').trim().slice(0, 500) };
    }
    if (!msg || (!msg.text && !msg.img && msg.type !== 'track' && msg.type !== 'invite')) return;
    if (dmPush(cid, msg) && d) d.handled = true;
    if (alive() && UI.tab === 'dm' && UI.dmCid === cid) render();
    else if (alive()) render();
    if (msg.type === 'wenxin' && p.wenxin) dmQueueWenxinAnswer(cid, p.wenxin);
    else if (msg.type === 'invite') { try { if (!alive()) scheduleMusicBg(true); } catch (err) {} }
    else if (p.kind !== 'touch' && p.kind !== 'gift') dmQueueReply(cid, msg.text || '[图片]', msg.type || 'text');
    saveNow();
  });

  window.addEventListener('yanio:chatbox-route', function (e) {
    if (!alive()) return;
    const d = e && e.detail;
    if (!d || d.box !== 'music') return;
    if (H && H._chatboxTarget && Number(H._chatboxTarget.at) === Number(d.at)) H._chatboxTarget = null;
    if (setMusicDm(String(d.cid || ''))) render({ scroll: 0 });
  });
  window.addEventListener('pagehide', function () { savePlaybackNow(); });
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('yanio:contacts-changed', function () {
    if (!alive()) return;
    if (UI.selCid && !contactExists(UI.selCid)) UI.selCid = validCid('');
    if (UI.dmCid && !contactExists(UI.dmCid)) UI.dmCid = '';
    if (DB.together && !contactExists(DB.together.cid)) DB.together = null;
    render();
  });
  function onIdentitySync() {
    if (!alive()) return;
    /* 同步旧资料也是后台整理，静音写盘 */
    const run = function () { if (syncIdentityProfile()) saveDb(); };
    if (window.Y && Y.util && Y.util.quiet) Y.util.quiet(run);
    else run();
    render();
  }
  window.addEventListener('yanio:identity', onIdentitySync);
  window.addEventListener('yanio-media-loaded', function () { if (alive()) render(); });
  window.addEventListener('yanio-media-updated', function () { if (alive()) render(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && alive()) {
      paintPlayState();
      paintProgress();
      if (isPlaying()) startProgressLoop();
    }
    if (document.hidden) {
      stopProgressLoop();
      if (DB) saveSoon();
    }
  });
  window.addEventListener('storage', function (e) {
    /* idb-storage 合成 / 跨 iframe 的 storage 事件 storageArea 可能是 null，不能按它过滤 */
    if (!e || e.key !== KEY) return;
    if (!alive()) {
      try { loadDb(); } catch (err) {}
      try { scheduleMusicBg(true); } catch (err) {}
      return;
    }
    if (isPlaying()) {
      /* 正在播放时只同步私信 / 徽标，不重建整个播放界面 */
      loadDb();
      paintNavBadge();
      if (UI.tab === 'dm') {
        if (UI.dmCid) paintDmThread();
        else render();
      }
      return;
    }
    loadDb();
    render();
    refreshCovers();
  });
  /* 回复设置改了心跳显示权限：开着的音乐私信会话立即重画（增删心标） */
  let muHeartRepaint = 0;
  function onMuHeartPerm() {
    if (POV || !alive() || UI.tab !== 'dm' || !UI.dmCid) return;
    const now = Date.now();
    if (now - muHeartRepaint < 80) return;
    muHeartRepaint = now;
    try { paintDmThread(); } catch (e) {}
  }
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chatperm.v1') onMuHeartPerm();
  });
  document.addEventListener('yanio:chatperm', onMuHeartPerm);

  /* ---------------- 桌面音乐小组件 API ---------------- */
  function widgetEnsureDb() {
    if (!DB) { try { loadDb(); } catch (e) {} }
    return DB;
  }
  function widgetState() {
    const db = widgetEnsureDb();
    if (!db) {
      return { ready: false, hasTrack: false, count: 0, playing: false, loading: false, cur: 0, dur: 0, mode: 'order' };
    }
    const t = currentTrack();
    const dur = t ? effectiveDur(t) : 0;
    let cur = 0;
    try { cur = waveformTime(); } catch (e) { cur = Number(db.currentTime) || 0; }
    if (!isFinite(cur) || cur < 0) cur = 0;
    return {
      ready: true,
      hasTrack: !!t,
      id: t ? t.id : '',
      title: t ? t.title : '',
      artist: t ? (t.artist || '') : '',
      cover: t ? (coverSrcOf(t) || String(t.cover || '')) : '',
      source: t ? t.source : '',
      dur: dur,
      cur: cur,
      playing: isPlaying(),
      loading: !!UI.loading,
      mode: db.mode || 'order',
      count: db.tracks.length,
      currentId: db.currentId || ''
    };
  }
  window.YanioMusic = {
    state: widgetState,
    toggle: function () {
      widgetEnsureDb();
      if (!DB) return;
      togglePlay();
      notifyWidget(true);
    },
    next: function () {
      widgetEnsureDb();
      if (!DB) return;
      if (!currentTrack() && DB.tracks.length) { togglePlay(); notifyWidget(true); return; }
      playNext(true);
      notifyWidget(true);
    },
    prev: function () {
      widgetEnsureDb();
      if (!DB) return;
      if (!currentTrack() && DB.tracks.length) { togglePlay(); notifyWidget(true); return; }
      playPrev();
      notifyWidget(true);
    },
    playById: playById,
    playFromChat: playFromChat,
    openPlayer: openPlayer,
    quickInvite: quickInvite,
    answerInvite: answerInvite
  };

  /* 后台收私信 / 邀请：脚本预热后就开始跑，面板关掉也继续；回前台 / 切页面立即补算
     联系人手机视角（POV）不跑自动回复 / 主动邀请队列，由桌面那边负责 */
  if (typeof window !== 'undefined' && !POV) {
    try { setTimeout(function () { try { if (!DB) loadDb(); scheduleMusicBg(); } catch (e) {} }, 600); } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (alive()) {
        try { tickInvites(); tickDm(); } catch (e) {}
        return;
      }
      try { loadDb(); musicBgRun(); } catch (e) {}
    });
    window.addEventListener('focus', function () {
      if (alive()) { try { tickInvites(); tickDm(); } catch (e) {} return; }
      musicBgKick();
    });
    window.addEventListener('pageshow', function () {
      if (alive()) { try { tickInvites(); tickDm(); } catch (e) {} return; }
      musicBgKick();
    });
  }
  /* 偷拿手机桥接：音乐私信转给桌面偷拿调度写入，不触发自动回复 / 转发 / 社交 */
  function muStealMsgs(cid) {
    try { if (!DB) loadDb(); } catch (e) {}
    const th = DB && DB.dms && DB.dms[cid];
    if (!th || !Array.isArray(th.messages)) return [];
    const out = [];
    th.messages.forEach(function (m) {
      if (!m || m.recalled || m.from === 'sys' || m.type === 'sys') return;
      const g = { from: m.from === 'me' ? 'me' : 'ta', kind: 'text', text: String(m.text || '') };
      if (m.viaPhone) g.viaPhone = 1;
      if (m.type === 'img') {
        const src = String(m.img || '');
        if (!src) return;
        g.kind = 'image'; g.img = src; g.src = src; g.text = m.text || '图片';
      } else if (!m.type || m.type === 'text') {
        if (!g.text.trim()) return;
      } else return;
      out.push(g);
    });
    return out;
  }
  function muStealInject(cid, item, via) {
    try { if (!DB) loadDb(); } catch (e) {}
    if (!cid || !item) return null;
    const k = item.kind || 'text';
    let payload = null;
    if (k === 'text' || k === 'card' || k === 'emoji') {
      const t = String(item.text || '').trim();
      if (!t) return null;
      payload = { from: 'me', type: 'text', text: t.slice(0, 600) };
    } else if (k === 'sticker' || k === 'image' || k === 'gif') {
      const ref = String(item.img || item.src || '').trim();
      if (ref) payload = { from: 'me', type: 'img', img: ref, text: String(item.text || '图片').slice(0, 80) };
      else if (item.text) payload = { from: 'me', type: 'text', text: String(item.text).slice(0, 600) };
      else return null;
    } else if (k === 'voice') {
      payload = { from: 'me', type: 'text', text: '[语音]' };
    } else return null;
    const at = Date.now();
    const m = dmPush(cid, Object.assign({
      at: at, viaPhone: 1, viaSender: 'contact',
      viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
    }, payload), { silent: true, noOutgoing: true });
    if (!m) return null;
    saveNow();
    try {
      if (alive() && UI.tab === 'dm' && String(UI.dmCid) === String(cid)) paintDmThread();
    } catch (e) {}
    return m;
  }
  H.stealBox = H.stealBox || {};
  H.stealBox.music = { list: muStealMsgs, inject: muStealInject };

  if (H) {
    H.chatboxView = H.chatboxView || {};
    H.chatboxView.music = function (cid) {
      return !!(alive() && UI.tab === 'dm' && UI.dmCid && String(UI.dmCid) === String(cid));
    };
    H.chatboxMarkRead = H.chatboxMarkRead || {};
    H.chatboxMarkRead.music = function (cid) {
      if (!DB) return;
      const th = dmOf(cid, false);
      if (!th) return;
      dmMarkRead(cid);
      saveSoon();
      if (alive() && UI.tab === 'dm' && String(UI.dmCid) === String(cid)) paintDmThread();
    };
  }
  /* 七聊天框通话结束：往对应音乐私信补一条居中系统行 */
  function appendCallSysLine(cid, text, at) {
    if (!cid || !DB) return;
    const ts = Number(at) || Date.now();
    const m = dmPush(cid, { from: 'sys', type: 'sys', text: String(text || ''), at: ts }, { silent: true });
    if (!m) return;
    saveSoon();
    if (alive() && UI.tab === 'dm' && String(UI.dmCid) === String(cid)) {
      try { paintDmThread(); } catch (e) {}
    }
  }
  if (H && !H.pov && window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function') {
    window.YanioChatCall.registerLogger('music', function (info) {
      if (info && info.cid) appendCallSysLine(info.cid, info.text, info.at);
    });
  }
  H.register('music', { title: '音乐', build: build });
})();
