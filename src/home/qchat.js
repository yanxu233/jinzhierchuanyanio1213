  /* yanio · 桌面第三页：qchat（QQ 布局 + 全站纸白墨色美化）
     - 底栏：消息 / 联系人 / 动态 / 我的；QQ 空间动态流 + 聊天气泡/红包转账/语音/表情面板
   - 独立 QQ 会话数据存 yanio.qchat.v1；好友来自现有联系人，自动回复与表情/字卡读字卡库
   - 支持文字 / emoji / 颜文字 / 字卡 / 表情包 / 本地图片 / 按住说话语音条 / 戳一戳 / QQ 红包 / 转账 / 引用 / 撤回 / 删除
   - 纯前端，无网络请求 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const Q = window.QChatCore;
  if (!Q) throw new Error('QChatCore 未加载');
  const KEY = Q.KEY;
  const esc = H.esc;
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }

  function toast(msg, ms) {
    try { if (typeof H.toast === 'function') H.toast(msg, ms || 1800); } catch (e) {}
  }
  function confirmBox(title, text, okLabel) {
    if (typeof H.confirm === 'function') return H.confirm(title, text, okLabel || '确定');
    return Promise.resolve(window.confirm(title + '\n' + text));
  }
  function uid(p) { return (p || 'qc') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------------- QQ 贴表情（消息表情回应） ---------------- */
  const REACT_DEFAULTS = [
    '❤️', '👍', '👌', '🐶', '😏', '😭',
    '😘', '💢', '😓', '🤦', '🌹', '😂',
    '🥰', '😡', '😱', '🎉', '🙏', '👏',
    '💔', '😎', '🤔', '🥹', '😅', '💪',
    '😍', '😜', '🫡', '🤣', '😴', '💯'
  ];
  function reactKey(r) { return !r ? '' : (r.img ? 'i:' + r.img : (r.emoji ? 'e:' + r.emoji : '')); }
  function reactRecentRaw() {
    const a = (DB && DB.prefs && DB.prefs.reactRecent) || [];
    return Array.isArray(a) ? a.filter(function (k) { return typeof k === 'string' && k && (k.indexOf('e:') === 0 || k.indexOf('i:') === 0); }) : [];
  }
  function reactRecentKeys(n) {
    const out = reactRecentRaw().slice();
    REACT_DEFAULTS.forEach(function (em) {
      const k = 'e:' + em;
      if (out.indexOf(k) < 0) out.push(k);
    });
    return out.slice(0, n || 24);
  }
  function pushReactRecent(key) {
    if (!key || !DB || !DB.prefs) return;
    const arr = reactRecentRaw().filter(function (k) { return k !== key; });
    arr.unshift(key);
    DB.prefs.reactRecent = arr.slice(0, 24);
    /* 立刻落盘，别等 260ms 防抖：紧接着关闭面板 / 刷新时最近使用也要是最新的 */
    saveNow();
  }
  function reactButtonHtml(key, on, cls) {
    if (!key) return '';
    const isImg = key.indexOf('i:') === 0;
    const val = key.slice(2);
    if (!val) return '';
    const label = isImg ? '贴纸' : val;
    return '<button type="button" class="qc-react-cell' + (on ? ' on' : '') + (cls ? ' ' + cls : '') +
      '" data-qc="msg-react-pick" data-key="' + esc(key) + '" aria-label="贴 ' + esc(label) + '" title="' + esc(label) + '">' +
      (isImg ? imgTag(val, 'qc-react-cell-img', label) : '<span class="qc-react-cell-em">' + esc(val) + '</span>') +
      '</button>';
  }
  function reactSingleEmoji(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    let parts = null;
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        parts = [];
        const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s);
        for (const it of seg) parts.push(it.segment);
      }
    } catch (e) { parts = null; }
    if (!parts) {
      parts = s.match(/(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D(?:\p{Extended_Pictographic}|\p{Regional_Indicator})|[\u{E0020}-\u{E007F}])*/gu) || [];
      if (parts.join('') !== s) return '';
    }
    if (parts.length !== 1) return '';
    return /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(parts[0]) ? parts[0] : '';
  }
  function reactStickerLibrary() {
    const M = Y.materials;
    const out = [];
    const seen = {};
    const seenEm = {};
    if (!M || typeof M.pool !== 'function') return out;
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    const addEm = function (raw) {
      const em = reactSingleEmoji(raw);
      if (!em || seenEm[em] || out.length >= 60) return;
      seenEm[em] = 1;
      out.push({ key: 'e:' + em, name: em });
    };
    ['import.短信贴纸', 'import.表情包', 'import.emoji'].forEach(function (path) {
      try {
        (M.pool(UI.activeCid || 'ta', path) || []).forEach(function (x) {
          if (!x) return;
          const ref = String(x.src || '').trim();
          if (ref) {
            const nm = String(x.text || x.title || '贴纸');
            if (!seen[ref] && out.length < 60) {
              seen[ref] = 1;
              out.push({ key: 'i:' + ref, name: nm });
            }
            return;
          }
          addEm(x.text || x.title || x.name || '');
        });
      } catch (e) {}
    });
    return out;
  }
  const QMM_ACTIONS = {
    copy:   { label: '复制',     ic: 'qmCopy',   qc: 'msg-copy' },
    forward:{ label: '转发',     ic: 'qmForward',qc: 'msg-forward' },
    quote:  { label: '引用',     ic: 'qmQuote',  qc: 'msg-quote' },
    fav:    { label: '收藏',     ic: 'qmStar',   qc: 'msg-fav' },
    select: { label: '多选',     ic: 'qmMulti',  qc: 'msg-select' },
    speak:  { label: '朗读',     ic: 'speaker',  qc: 'msg-speak' },
    album:  { label: '存相册',   ic: 'plusImg',  qc: 'msg-album' },
    info:   { label: '查看详情', ic: 'qmInfo',   qc: 'msg-info' },
    recall: { label: '撤回',     ic: 'qmRecall', qc: 'msg-recall' },
    delete: { label: '删除',     ic: 'qmDelete', qc: 'msg-delete' }
  };

  const UI = {
    root: null, app: null,
    tab: 'msg',
    msgFilter: 'all',
    view: 'tabs',
    activeCid: '',
    chatCid: '',
    chatEl: null,
    search: '',
    searchOpen: false,
    drawer: false,
    sheet: null,
    panel: '',            /* '' | 'emoji' | 'plus' */
    emojiTab: 'emoji',
    emojiGroup: '',
    emojiSrc: '',
    emojiItems: [],
    emojiGroups: [],
    voiceMode: false,
    quote: null,
    recording: null,
    press: null,
    suppressClickUntil: 0,
    voicePlay: null,
    audioCtx: null,
    tickTimer: 0,
    ringTimer: 0,
    ringAudio: null,
    saveTimer: 0,
    recTimer: 0,
    fileMode: 'chat-img',
    fileCid: '',
    fileTab: '',
    camOpen: false,
    camShot: '',
    camFacing: 'environment',
    camError: '',
    postText: '',
    postImgs: [],
    postPickerOpen: false,
    postPickerTab: 'sticker',
    commentText: '',
    commentPickerOpen: false,
    commentPickerTab: 'emoji',
    sheetStkFlat: {},
    statusPick: '',
    statusPage: 0,
    statusBattery: null,
    batteryInit: false,
    customEmoji: '',
    lastMeAvatarKey: '',
    selectCtl: null,
    saveWarned: false,
    chatSeenCid: '',
    chatSeenIds: null,
    msgFromCid: '', msgFrom: null, loadingOlder: false,
    msgMenuMore: false
  };
  let DB = null;

  /* 联系人手机视角（src/phone/home-host.js 声明 H.pov='ta'）：
     读写同一份 yanio.qchat.v1，只在读写边界把「手机机主（联系人）」摆成 me、
     「对面（用户）」摆成 ta；私信草稿 / 联系人手机收藏存进 TA 手机数据，不覆盖桌面用户那份。 */
  const POV = !!(H && H.pov === 'ta');
  function povSwap(from) {
    if (from === 'me') return 'ta';
    if (from === 'ta') return 'me';
    return from;
  }
  function povCid() {
    try {
      const C = Y.contacts;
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
      const C = Y.contacts;
      const n = C && typeof C.name === 'function' ? C.name(cid || povCid(), 'chat') : '';
      if (n) return String(n);
    } catch (e) {}
    return '联系人';
  }
  function povOwnerAvatar(cid) {
    const id = cid || povCid();
    try {
      const C = Y.contacts;
      if (C && typeof C.avatarSrc === 'function') { const u = C.avatarSrc(id); if (u) return String(u); }
    } catch (e) {}
    try {
      const ID = identityApi();
      const v = ID && typeof ID.get === 'function' ? ID.get('chat', id) : null;
      if (v && v.peerAvatar) return String(v.peerAvatar);
    } catch (e) {}
    return '';
  }
  function povPhoneDoc() {
    try { return window.Y && window.Y.phoneData && typeof window.Y.phoneData.get === 'function' ? window.Y.phoneData.get() : null; } catch (e) { return null; }
  }
  function povFavKey(cid, id) { return 'qchat:' + String(cid) + ':' + String(id); }
  function povFavs() {
    const d = povPhoneDoc();
    if (!d) return null;
    if (!d.boxFavs || typeof d.boxFavs !== 'object' || Array.isArray(d.boxFavs)) d.boxFavs = {};
    return d.boxFavs;
  }
  function povReadDraft(cid) {
    const d = povPhoneDoc();
    if (!d || !d.boxDrafts || typeof d.boxDrafts !== 'object') return '';
    return String(d.boxDrafts['qchat:' + cid] || '');
  }
  function povWriteDraft(cid, val) {
    const d = povPhoneDoc();
    if (!d) return;
    if (!d.boxDrafts || typeof d.boxDrafts !== 'object' || Array.isArray(d.boxDrafts)) d.boxDrafts = {};
    const key = 'qchat:' + cid;
    const next = String(val || '').slice(0, 600);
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
    const th = DB.threads && DB.threads[cid];
    const favs = povFavs() || {};
    if (th) {
      th.msgs = (Array.isArray(th.msgs) ? th.msgs : []).map(function (m) {
        if (!m || typeof m !== 'object') return m;
        const o = Object.assign({}, m);
        o.from = povSwap(o.from);
        if (o.quote && o.quote.from) o.quote = Object.assign({}, o.quote, { from: povSwap(o.quote.from) });
        if (o.react && o.react.from) o.react = Object.assign({}, o.react, { from: povSwap(o.react.from) });
        if (o.music && o.music.inviteBy) o.music = Object.assign({}, o.music, { inviteBy: povSwap(o.music.inviteBy) });
        const fe = o.id ? favs[povFavKey(cid, o.id)] : null;
        if (fe && fe.at) o.fav = fe.at; else delete o.fav;
        return o;
      });
      th.draft = povReadDraft(cid);
      th.unread = 0;
      th.pending = [];
    }
  }
  function povBuildOut() {
    if (!POV || !DB) return DB;
    const cid = povCid();
    let raw = null;
    try { const r = localStorage.getItem(KEY); raw = r ? JSON.parse(r) : null; } catch (e) { raw = null; }
    const rawTh = raw && raw.threads && raw.threads[cid] ? raw.threads[cid] : null;
    const origMsgs = {};
    if (rawTh && Array.isArray(rawTh.msgs)) rawTh.msgs.forEach(function (m) { if (m && m.id) origMsgs[String(m.id)] = m; });
    const out = Object.assign({}, DB);
    const outThreads = Object.assign({}, DB.threads || {});
    const th = DB.threads && DB.threads[cid];
    if (th) {
      const thOut = Object.assign({}, th);
      povWriteDraft(cid, th.draft);
      thOut.draft = rawTh && rawTh.draft ? String(rawTh.draft) : '';
      thOut.pending = rawTh && Array.isArray(rawTh.pending) ? rawTh.pending.slice() : [];
      thOut.unread = rawTh && Number(rawTh.unread) ? Number(rawTh.unread) : 0;
      const favs = povFavs();
      let favChanged = false;
      thOut.msgs = (Array.isArray(th.msgs) ? th.msgs : []).map(function (v) {
        if (!v || typeof v !== 'object') return v;
        const o = Object.assign({}, v);
        const orig = v.id ? origMsgs[String(v.id)] : null;
        const storedFrom = povSwap(v.from);
        o.from = storedFrom;
        if (v.quote && v.quote.from) o.quote = Object.assign({}, v.quote, { from: povSwap(v.quote.from) });
        if (v.react && v.react.from) o.react = Object.assign({}, v.react, { from: povSwap(v.react.from) });
        if (v.music && v.music.inviteBy) o.music = Object.assign({}, v.music, { inviteBy: povSwap(v.music.inviteBy) });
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
            let pv = '';
            try { pv = Q.previewOf(Object.assign({}, v), { peerName: povUserName() }) || ''; } catch (e) { pv = v.text || ''; }
            favs[key] = {
              box: 'qchat', cid: String(cid), id: String(v.id), at: viewFav,
              msgAt: Number(v.at) || Date.now(), mine: storedFrom === 'ta',
              viaPhone: !!o.viaPhone,
              text: String(pv || v.text || '[消息]').slice(0, 160)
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
      outThreads[cid] = thOut;
    }
    out.threads = outThreads;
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
  function markQchatActive(cid) {
    if (POV) return;
    try {
      if (!cid) return;
      const R = window.Y && window.Y.reply;
      if (R && typeof R.markActiveBox === 'function') R.markActiveBox('qchat', cid);
    } catch (e) {}
  }
  function relayOutgoing(cid, m) {
    if (POV) return;
    if (!m || m.from !== 'me' || m.kind === 'poke') return;
    try {
      if (H && H.relay && typeof H.relay.outgoing === 'function') {
        H.relay.outgoing('qchat', cid, {
          kind: m.kind === 'image' ? 'image' : 'text',
          text: m.text || (m.kind === 'image' ? '[图片]' : (m.kind === 'video' ? '[视频]' : '')),
          img: m.src || ''
        });
      }
    } catch (e) {}
  }

  /* ---------------- 图标 ---------------- */
  const IC = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 4.5 7.5 12 15 19.5"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4 4"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
    more2: '<svg viewBox="0 0 24 24"><circle cx="8.6" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="15.4" cy="12" r="1.8" fill="currentColor" stroke="none"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/></svg>',
    smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M8.5 14.2c.9 1.5 2.1 2.2 3.5 2.2s2.6-.7 3.5-2.2"/></svg>',
    sticker: '<svg viewBox="0 0 24 24"><circle cx="11.5" cy="12.5" r="8"/><path d="M7.8 11.2h2M13 11.2h1.2"/><path d="M8.6 15c.9 1.2 1.9 1.8 3 1.8s2.1-.6 3-1.8"/><path d="m19 3.4.6 1.5 1.5.6-1.5.6L19 7.6l-.6-1.5-1.5-.6 1.5-.6L19 3.4Z" fill="currentColor" stroke="none"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M4 6.5c0-1.4 1.1-2.5 2.5-2.5h11C18.9 4 20 5.1 20 6.5v7c0 1.4-1.1 2.5-2.5 2.5H11l-4.4 3.3V16H6.5C5.1 16 4 14.9 4 13.5v-7Z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/></svg>',
    heartFill: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z" fill="currentColor" stroke="none"/></svg>',
    loveHeart: '<svg viewBox="0 0 24 24"><path d="M12 13.4s-4.5-2.6-4.5-5.5a2.65 2.65 0 0 1 4.5-1.85 2.65 2.65 0 0 1 4.5 1.85c0 2.9-4.5 5.5-4.5 5.5Z"/><path d="M4.4 16.2c1.5 2.35 4.25 3.7 7.6 3.7s6.1-1.35 7.6-3.7"/><path d="M18.8 4.5v2.2M17.7 5.6h2.2"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M18.35 16.1c-.82-.9-1.24-2.22-1.24-3.9V10a5.1 5.1 0 0 0-9.18-3.15A5.1 5.1 0 0 0 6.5 10.2v2c0 1.68-.42 3-1.24 3.9-.36.4-.08.98.46.98h11.71c.54 0 .82-.58.46-.98Z"/><path d="M9.6 19.1a2.55 2.55 0 0 0 4.8 0"/><path d="M12 3.15v1.5"/></svg>',
    thumb: '<svg viewBox="0 0 24 24"><path d="M7 20V10l4.5-6 1.2.6a1.6 1.6 0 0 1 .8 1.9L12.6 10H18a1.8 1.8 0 0 1 1.8 2.1l-1 5.5A2 2 0 0 1 16.8 19H7Z"/><path d="M7 10H4v10h3"/></svg>',
    thumbFill: '<svg viewBox="0 0 24 24"><path d="M7 20V10l4.5-6 1.2.6a1.6 1.6 0 0 1 .8 1.9L12.6 10H18a1.8 1.8 0 0 1 1.8 2.1l-1 5.5A2 2 0 0 1 16.8 19H7Z" fill="currentColor" stroke="none"/><path d="M7 10H4v10h3" fill="currentColor" stroke="none"/></svg>',
    comment: '<svg viewBox="0 0 24 24"><path d="M4 6.5c0-1.4 1.1-2.5 2.5-2.5h11C18.9 4 20 5.1 20 6.5v7c0 1.4-1.1 2.5-2.5 2.5H11l-4.4 3.3V16H6.5C5.1 16 4 14.9 4 13.5v-7Z"/></svg>',
    log: '<svg viewBox="0 0 24 24"><path d="M6 4.5h12a1 1 0 0 1 1 1V20l-7-4-7 4V5.5a1 1 0 0 1 1-1Z"/><path d="M9 8.5h6"/></svg>',
    board: '<svg viewBox="0 0 24 24"><rect x="4" y="4.5" width="16" height="15" rx="2.4"/><path d="M8 9.2h8M8 12.6h8M8 16h5"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M14 4.5h5.5V10"/><path d="m19.5 4.5-8 8"/><path d="M19 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18V7a1.5 1.5 0 0 1 1.5-1.5H11"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.4 4.4L19 6.6"/></svg>',
    quoteUp: '<svg viewBox="0 0 24 24"><path d="M6.5 5h11"/><path d="M12 19V8.4"/><path d="m7.8 12.4 4.2-4 4.2 4"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg>',
    navMsgLine: '<svg viewBox="0 0 24 24"><path d="M12 4.2c-4.5 0-8.2 3-8.2 6.8 0 2.2 1.2 4.1 3.2 5.4l-.7 3 3.8-1.9c.6.1 1.2.2 1.9.2 4.5 0 8.2-3 8.2-6.7S16.5 4.2 12 4.2Z"/><circle cx="9" cy="11" r=".95" fill="currentColor" stroke="none"/><circle cx="12.1" cy="11" r=".95" fill="currentColor" stroke="none"/><circle cx="15.2" cy="11" r=".95" fill="currentColor" stroke="none"/></svg>',
    navMsgFill: '<svg viewBox="0 0 24 24"><path d="M9.4 4.2C5.7 4.2 2.8 6.5 2.8 9.5c0 1.3.6 2.6 1.5 3.5l-.8 2.6 2.9-1.1c.9.3 1.9.5 3 .5 3.7 0 6.6-2.3 6.6-5.5S13.1 4.2 9.4 4.2Z"/><circle class="qc-nav-cut" cx="7.6" cy="8.3" r=".95"/><circle class="qc-nav-cut" cx="11.2" cy="8.3" r=".95"/><path d="M16.2 9.1c2.5.5 4.3 2.3 4.3 4.5 0 1-.5 1.9-1.2 2.6l.7 2.1-2.4-.8c-.6.2-1.2.3-1.8.3-1.8 0-3.4-.7-4.4-1.9 2-.1 3.8-.9 5-2.2.8-.8 1.3-1.7 1.6-2.7.1-.6-.1-1.3-.4-1.9-.5-.1-1-.1-1.4 0Z"/></svg>',
    navContactsLine: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.1"/><path d="M3.6 19.4c.5-3.4 2.6-5.5 5.4-5.5s4.9 2.1 5.4 5.5"/><circle cx="16.4" cy="9.4" r="2.4"/><path d="M15.7 14.3c2.2.2 3.8 1.9 4.2 4.5"/></svg>',
    navContactsFill: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.2" r="3.4"/><path d="M2.8 20c.4-4 3-6.5 6.2-6.5s5.8 2.5 6.2 6.5Z"/><rect x="16" y="7.8" width="5" height="1.7" rx=".85"/><rect x="16" y="11.7" width="5" height="1.7" rx=".85"/><rect x="16" y="15.6" width="5" height="1.7" rx=".85"/></svg>',
    navZoneLine: '<svg viewBox="0 0 24 24"><path d="M12 4.2l2.35 4.85 5.25.78-3.8 3.72.9 5.25L12 16.3l-4.7 2.5.9-5.25-3.8-3.72 5.25-.78L12 4.2Z"/></svg>',
    navZoneFill: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.8"/><path class="qc-nav-cut" d="m15.8 8.2-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3Z"/></svg>',
    navMeLine: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M4.6 19.8c.6-4 3.3-6.3 7.4-6.3s6.8 2.3 7.4 6.3"/></svg>',
    navMeFill: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.8"/><path d="M4 20.2c.4-4.4 3.6-7 8-7s7.6 2.6 8 7Z"/></svg>',
    plusCircle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/></svg>',
    keyboard: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2.8"/><path d="M7 9.5h.01M10 9.5h.01M13 9.5h.01M16 9.5h.01M7.6 13h.01M10.6 13h.01M13.6 13h.01M16.6 13h.01M8.5 16h7"/></svg>',
    emptyArt: '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="#f0eee8"/><rect x="30" y="38" width="48" height="32" rx="12" fill="#5f5c54"/><path d="M42 68l-3 10 12-8Z" fill="#5f5c54"/><circle cx="45" cy="54" r="3.2" fill="#fff"/><circle cx="54" cy="54" r="3.2" fill="#fff"/><circle cx="63" cy="54" r="3.2" fill="#fff"/><rect x="64" y="62" width="34" height="24" rx="10" fill="#fff" stroke="#c9c4b9" stroke-width="2"/><path d="M88 84l6 8v-9Z" fill="#fff" stroke="#c9c4b9" stroke-width="2"/><path d="M73 74h16" stroke="#c9c4b9" stroke-width="2.4" stroke-linecap="round"/></svg>',
    plusImg: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="m5.5 17 4.3-4.2 3 2.7 2.7-2.3 3 3.8"/></svg>',
    plusPacket: '<svg viewBox="0 0 24 24"><rect x="4.5" y="5" width="15" height="15" rx="2.6"/><path d="M4.5 8.5c2.3 2 4.8 3 7.5 3s5.2-1 7.5-3"/><circle cx="12" cy="12.5" r="2.4"/></svg>',
    plusTransfer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.4"/><path d="M8.7 9.2 12 6.6l3.3 2.6M12 6.8v10M8.6 12.6h6.8M8.6 15.2h6.8"/></svg>',
    plusPoke: '<svg viewBox="0 0 24 24"><path d="M9.5 12.5V6.2a1.5 1.5 0 0 1 3 0v5"/><path d="M12.5 11.2V8.8a1.4 1.4 0 0 1 2.8 0v3.4"/><path d="M15.3 12.2v-1.4a1.4 1.4 0 0 1 2.8 0v4.4c0 3.2-2 5.8-5.2 5.8-2.7 0-4.3-1.3-5.7-3.3l-2.4-3.6a1.4 1.4 0 0 1 2.2-1.7l1.7 1.9"/></svg>',
    plusSticker: '<svg viewBox="0 0 24 24"><path d="M5 5h14v9l-5 5H5V5Z"/><path d="M14 19v-5h5"/><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="14" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M9 13.6c.9.8 1.9 1.2 3 1.2s2.1-.4 3-1.2"/></svg>',
    plusGift: '<svg viewBox="0 0 24 24"><rect x="4.2" y="9.2" width="15.6" height="10.6" rx="1.8"/><path d="M3.4 9.2h17.2M12 9.2v10.6"/><path d="M12 9.2C10.2 6 8.8 4.8 7.5 5.5 6.2 6.2 7.4 8.4 12 9.2zM12 9.2c1.8-3.2 3.2-4.4 4.5-3.7 1.3.7.1 2.9-4.5 3.7z"/></svg>',
    plusMusic: '<svg viewBox="0 0 24 24"><path d="M9.2 17.4V6.8l8.2-2v10.6"/><ellipse cx="7.4" cy="17.6" rx="2.4" ry="1.9"/><ellipse cx="15.6" cy="15.4" rx="2.4" ry="1.9"/></svg>',
    plusSnow: '<svg viewBox="0 0 24 24"><path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/><path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>',
    plusWenxin: '<svg viewBox="0 0 24 24"><path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/><path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/><circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>',
    plusTouch: '<svg viewBox="0 0 24 24"><path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/><path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/><path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-2 0-3.5-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z" fill="currentColor" stroke="none"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4.5 19.5h4l10-10a2.1 2.1 0 0 0-3-3l-10 10v3Z"/><path d="m13.8 8.2 3 3"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M4 8.2h3.2l1.3-2h7l1.3 2H20a1.5 1.5 0 0 1 1.5 1.5v8.8A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V9.7A1.5 1.5 0 0 1 4 8.2Z"/><circle cx="12" cy="13.8" r="3.2"/></svg>',
    video: '<svg class="x-ic" viewBox="0 0 24 24"><rect x="3" y="5.5" width="13" height="13" rx="3"/><path d="M16 10.4 20.6 8v8l-4.6-2.4z"/></svg>',
    album: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3.2"/><circle cx="9" cy="10" r="1.6"/><path d="m5.6 16.6 4.2-4.1 3 2.6 2.7-2.2 2.9 3.7"/></svg>',
    bellOff: '<svg viewBox="0 0 24 24"><path d="M6.5 10a5.5 5.5 0 0 1 10.7-1.8M18 10.5v3l1.5 2.5H8.2M5 16l1.5-2.5V11"/><path d="M4 4l16 16M10 19a2 2 0 0 0 4 0"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9.4 4.8h5.2l-.8 5.2 3.2 3.1H7l3.2-3.1-.8-5.2Z"/><path d="M12 13.1v6.2"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="13" rx="2.6"/><path d="M15.5 11h5v4h-5a2 2 0 0 1 0-4Z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.05"/><path d="M19.35 14.85a1.55 1.55 0 0 0 .31 1.71l.06.06a1.88 1.88 0 0 1-2.66 2.66l-.06-.06a1.55 1.55 0 0 0-1.71-.31 1.55 1.55 0 0 0-.94 1.42v.17a1.88 1.88 0 0 1-3.76 0v-.09a1.55 1.55 0 0 0-1.01-1.42 1.55 1.55 0 0 0-1.71.31l-.06.06a1.88 1.88 0 0 1-2.66-2.66l.06-.06a1.55 1.55 0 0 0 .31-1.71 1.55 1.55 0 0 0-1.42-.94h-.17a1.88 1.88 0 0 1 0-3.76h.09A1.55 1.55 0 0 0 4.73 9a1.55 1.55 0 0 0-.31-1.71l-.06-.06a1.88 1.88 0 0 1 2.66-2.66l.06.06a1.55 1.55 0 0 0 1.71.31H9a1.55 1.55 0 0 0 .94-1.42v-.17a1.88 1.88 0 0 1 3.76 0v.09a1.55 1.55 0 0 0 .94 1.42 1.55 1.55 0 0 0 1.71-.31l.06-.06a1.88 1.88 0 0 1 2.66 2.66l-.06.06a1.55 1.55 0 0 0-.31 1.71V9c.24.61.82 1.01 1.47 1.02h.17a1.88 1.88 0 0 1 0 3.76h-.09a1.55 1.55 0 0 0-1.42.94Z"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8.2 8.2 0 1 0 10 10Z"/></svg>',
    shirt: '<svg viewBox="0 0 24 24"><path d="M8.5 4.5 4 7.5l2 4 2.5-1.2V20h7v-9.7L18 11.5l2-4-4.5-3a3.5 3.5 0 0 1-7 0Z"/></svg>', 
    speaker: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4V9.5Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11"/></svg>',
    hang: '<svg viewBox="0 0 24 24"><path d="M12 9.2c-1.7 0-3.3.27-4.8.78v2.87c0 .37-.23.7-.57.83l-2.34.94a1.05 1.05 0 0 1-1.4-.54L1.6 11.8a1.05 1.05 0 0 1 .3-1.2C4.9 8.2 8.3 7 12 7s7.1 1.2 10.1 3.6a1.05 1.05 0 0 1 .3 1.2l-1.29 2.28a1.05 1.05 0 0 1-1.4.54l-2.34-.94a.88.88 0 0 1-.57-.83V9.98A16.7 16.7 0 0 0 12 9.2Z" fill="currentColor" stroke="none"/></svg>',
    qmCopy: '<svg viewBox="0 0 24 24"><rect x="8.5" y="7.5" width="11" height="12.5" rx="2"/><path d="M16 7.5V5.8A1.8 1.8 0 0 0 14.2 4H6.3A1.8 1.8 0 0 0 4.5 5.8v9A1.8 1.8 0 0 0 6.3 16.6H8.5"/></svg>',
    qmForward: '<svg viewBox="0 0 24 24"><path d="M4 12h13"/><path d="m12.5 7 5 5-5 5"/><path d="M4 6v12"/></svg>',
    qmSelect: '<svg viewBox="0 0 24 24"><path d="M7 4.5h10a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5Z" stroke-dasharray="3 2.6"/><circle cx="9" cy="9.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="14.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
    qmQuote: '<svg viewBox="0 0 24 24"><path d="M4.5 5.5h15v10H11l-4.5 3.2V15.5h-2v-10Z"/><path d="M8.5 9h7M8.5 12h4"/></svg>',
    qmDelete: '<svg viewBox="0 0 24 24"><path d="M4.5 7h15M9.2 7V5.2h5.6V7M7 7l1 12h8l1-12M10.2 10.5v5.2M13.8 10.5v5.2"/></svg>',
    qmMulti: '<svg viewBox="0 0 24 24"><rect x="3.8" y="3.8" width="12" height="12" rx="2"/><path d="M9 19.8h8.4a2.8 2.8 0 0 0 2.8-2.8V9"/><path d="m7.2 9.8 2 2 3.6-3.8"/></svg>',
    qmStar: '<svg viewBox="0 0 24 24"><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8L12 4Z"/></svg>',
    qmDown: '<svg viewBox="0 0 24 24"><path d="m6 9.5 6 6 6-6"/></svg>',
    qmUp: '<svg viewBox="0 0 24 24"><path d="m6 14.5 6-6 6 6"/></svg>',
    qmInfo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/></svg>',
    qmRecall: '<svg viewBox="0 0 24 24"><path d="M4.5 9.5A7.8 7.8 0 1 1 6 16.2"/><path d="M4.5 5v4.5H9"/><path d="M12 8.5V12l2.5 1.8"/></svg>'
  };

  /* ---------------- 数据 ---------------- */
  function loadDb() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) DB = Q.normDb(null);
    else { try { DB = Q.normDb(JSON.parse(raw)); } catch (e) { DB = Q.normDb(null); } }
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
      if (Y.store && typeof Y.store.saveRaw === 'function') {
        const ok = Y.store.saveRaw(KEY, data) !== false;
        if (!ok) warnSave();
        return ok;
      }
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      warnSave();
      return false;
    }
  }
  function warnSave() {
    if (UI.saveWarned) return;
    UI.saveWarned = true;
    toast('存储空间不足，最近改动可能没有保存', 2400);
  }
  function saveSoon() {
    scheduleTick();
    if (UI.saveTimer) return;
    UI.saveTimer = setTimeout(function () { UI.saveTimer = 0; saveDb(); }, 260);
  }
  function saveNow() {
    if (UI.saveTimer) { clearTimeout(UI.saveTimer); UI.saveTimer = 0; }
    return saveDb();
  }

  /* ---------------- 联系人 ---------------- */
  function contactsRaw() {
    if (POV) return [{ id: povCid(), name: povUserName() }];
    try {
      const C = Y.contacts;
      if (C && typeof C.list === 'function') {
        const list = C.list();
        if (Array.isArray(list)) {
          const ok = list.filter(function (c) {
            return c && c.id && (typeof C.accountOn !== 'function' || C.accountOn(c.id, 'qchat'));
          });
          if (typeof C.accountOn === 'function') return ok;
          if (ok.length) return ok;
        }
      }
    } catch (e) {}
    return [{ id: 'ta', name: '联系人' }];
  }
  function contactIds() { return contactsRaw().map(function (c) { return c.id; }); }
  function contactExists(cid) { return !!cid && contactIds().indexOf(cid) >= 0; }
  function contactName(cid) {
    if (POV) return povUserName();
    try {
      const C = Y.contacts;
      if (C && typeof C.name === 'function') {
        const n = C.name(cid, 'chat');
        if (n) return n;
      }
    } catch (e) {}
    const hit = contactsRaw().filter(function (c) { return c.id === cid; })[0];
    return (hit && hit.name) || '联系人';
  }
  function contactAvatar(cid) {
    if (POV) return povUserAvatar();
    try {
      const C = Y.contacts;
      if (C && typeof C.avatarSrc === 'function') {
        const u = C.avatarSrc(cid);
        if (u) return u;
      }
    } catch (e) {}
    try {
      const ID = identityApi();
      const v = ID && typeof ID.get === 'function' ? ID.get('chat', cid) : null;
      if (v && v.peerAvatar) return String(v.peerAvatar);
    } catch (e) {}
    return '';
  }
  function identityApi() {
    try { return (window.Y && Y.store && Y.store.identity) || null; } catch (e) { return null; }
  }
  function identityMe() {
    const ID = identityApi();
    if (!ID || typeof ID.get !== 'function') return null;
    try { return ID.get('chat') || null; } catch (e) { return null; }
  }
  function identityMeName() {
    if (POV) return povOwnerName();
    const v = identityMe();
    const n = v && v.me ? String(v.me).trim() : '';
    return (n && n !== '用户' && n !== '我' && n !== '序') ? n : '';
  }
  function identityMeAvatar() {
    if (POV) return povOwnerAvatar();
    const v = identityMe();
    return v ? String(v.meAvatar || v.meAvatarRef || '') : '';
  }
  function syncIdentityProfile() {
    if (POV) return false;
    const ID = identityApi();
    if (!ID || typeof ID.get !== 'function' || !DB) return false;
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
    const pn = String(DB.profile.nick || '').trim();
    const vName = String(v.me || '').trim();
    const isDef = function (n) { return !n || n === '用户' || n === '我' || n === '序'; };
    if (!isDef(pn)) {
      /* 旧版 qchat 自己的昵称只迁一次到全局名片；清掉本地副本，之后在设置里恢复默认不会再被顶回来 */
      if (isDef(vName) && typeof ID.setName === 'function') {
        try { ID.setName('chat', 'me', pn, { remember: true, silent: true }); } catch (e) {}
      }
      DB.profile.nick = '我';
      dirty = true;
    }
    return dirty;
  }
  function metaOf(cid) {
    const base = Q.contactMeta(cid);
    const stored = (DB && DB.contacts && DB.contacts[cid]) || {};
    base.presence = stored.presence || base.presence;
    return base;
  }
  function setPresence(cid, presence) {
    if (!cid) return;
    if (!DB.contacts[cid]) DB.contacts[cid] = { presence: presence, remark: '' };
    DB.contacts[cid].presence = presence;
  }
  function meName() { return identityMeName() || (DB && DB.profile && DB.profile.nick) || '我'; }
  function specialOn(cid) { return DB.prefs.special.indexOf(cid) >= 0; }
  function pinnedOn(cid) { return DB.prefs.pinned.indexOf(cid) >= 0; }
  function mutedOn(cid) { return (DB.prefs.muted || []).indexOf(cid) >= 0; }
  function toggleArr(arr, id) {
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1); else arr.push(id);
  }

  /* ---------------- 媒体 ---------------- */
  function mediaStore() {
    try { return (Y.store && Y.store.media) || null; } catch (e) { return null; }
  }
  function resolveRef(ref) {
    if (!ref) return '';
    const s = String(ref);
    if (s.indexOf('mref:') !== 0) return s;
    const m = mediaStore();
    try { return m && m.src ? (m.src(s) || '') : ''; } catch (e) { return ''; }
  }
  function imgTag(ref, cls, alt) {
    const r = String(ref || '');
    if (!r) return '';
    const direct = resolveRef(r);
    if (direct) return '<img class="' + cls + '" src="' + esc(direct) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
    if (r.indexOf('mref:') === 0) return '<img class="' + cls + '" data-mref="' + esc(r) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
    return '';
  }
  function hydrateMedia(root) {
    if (!root) return;
    const m = mediaStore();
    if (!m) return;
    const nodes = root.querySelectorAll ? root.querySelectorAll('img[data-mref], video[data-mref]') : [];
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.dataset.hydrated === '1') return;
      const ref = el.getAttribute('data-mref') || '';
      let s = '';
      try { s = m.src ? (m.src(ref) || '') : ''; } catch (e) {}
      if (s) { el.src = s; el.dataset.hydrated = '1'; return; }
      if (m.getRaw && m.nameFrom) {
        m.getRaw(m.nameFrom(ref)).then(function (v) {
          if (!v || !el.isConnected) return;
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          if (url) { el.src = url; el.dataset.hydrated = '1'; }
        }).catch(function () {});
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll ? root.querySelectorAll('video[data-qc-poster]') : [], function (vid) {
      if (vid.dataset.qcPosterDone === '1') return;
      const ref = vid.getAttribute('data-qc-poster') || '';
      mediaSrcAsync(ref).then(function (url) {
        if (!url || !vid.isConnected) return;
        vid.setAttribute('poster', url);
        vid.dataset.qcPosterDone = '1';
      });
    });
  }
  function mediaSrcAsync(ref) {
    ref = String(ref || '');
    if (!ref) return Promise.resolve('');
    if (ref.indexOf('mref:') !== 0) return Promise.resolve(ref);
    const m = mediaStore();
    if (!m) return Promise.resolve('');
    let direct = '';
    try { direct = m.src ? (m.src(ref) || '') : ''; } catch (e) {}
    if (direct) return Promise.resolve(direct);
    if (m.getRaw && m.nameFrom) {
      return m.getRaw(m.nameFrom(ref)).then(function (v) {
        if (!v) return '';
        if (typeof v === 'string') return v;
        if (window.URL && v instanceof Blob) return URL.createObjectURL(v);
        return '';
      }).catch(function () { return ''; });
    }
    return Promise.resolve('');
  }
  function holdMedia(dataUrl, prefix) {
    try {
      const m = mediaStore();
      if (m && typeof m.hold === 'function') {
        const r = m.hold(dataUrl, prefix || 'qchat');
        if (r) return r;
      }
      if (m && typeof m.put === 'function') {
        const p = m.put(uid(prefix || 'qchat'), dataUrl, false);
        if (p && typeof p.then === 'function') p.catch(function () {});
      }
    } catch (e) {}
    return dataUrl;
  }
  function processAlphaImage(file, maxSide) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//i.test(file.type || '')) return reject(new Error('not image'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('too big'));
      const fr = new FileReader();
      fr.onerror = function () { reject(new Error('read fail')); };
      fr.onload = function () {
        const src = String(fr.result || '');
        if (!src) return reject(new Error('empty'));
        if (/^data:image\/(gif|svg)/i.test(src)) return resolve(src);
        const img = new Image();
        img.onerror = function () { reject(new Error('decode fail')); };
        img.onload = function () {
          try {
            let w = img.naturalWidth || img.width || 1;
            let h = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, (maxSide || 160) / Math.max(w, h));
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) return resolve(src);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(cv.toDataURL('image/png'));
          } catch (e) { resolve(src); }
        };
        img.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  function compressFile(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('no file'));
      if (!/^image\//i.test(file.type || '')) return reject(new Error('not image'));
      if (file.size > 24 * 1024 * 1024) return reject(new Error('too big'));
      const fr = new FileReader();
      fr.onerror = function () { reject(new Error('read fail')); };
      fr.onload = function () {
        const src = String(fr.result || '');
        if (!src) return reject(new Error('empty'));
        if (/^data:image\/gif/i.test(src) || /^data:image\/svg/i.test(src)) return resolve(src);
        const img = new Image();
        img.onerror = function () { reject(new Error('decode fail')); };
        img.onload = function () {
          try {
            let w = img.naturalWidth || img.width || 1;
            let h = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, maxSide / Math.max(w, h));
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) return resolve(src);
            ctx.drawImage(img, 0, 0, w, h);
            const out = cv.toDataURL('image/jpeg', quality || 0.82);
            resolve(out && out.length < src.length ? out : src);
          } catch (e) { resolve(src); }
        };
        img.src = src;
      };
      fr.readAsDataURL(file);
    });
  }

  /* ---------------- 头像 / 图标渲染 ---------------- */
  function defaultAvatarHtml() {
    return '<svg class="qc-ava-def" viewBox="0 0 48 48" aria-hidden="true">' +
      '<rect width="48" height="48" fill="#D4D4D4"></rect>' +
      '<circle cx="24" cy="18" r="8" fill="#F7F7F7"></circle>' +
      '<path d="M5 48c1-10.5 8-16 19-16s18 5.5 19 16z" fill="#F7F7F7"></path>' +
    '</svg>';
  }
  function frameHtml() {
    const ref = DB && DB.look && DB.look.avatarFrame;
    if (!ref) return '';
    const src = resolveRef(ref);
    if (src) return '<img class="qc-ava-frame" src="' + esc(src) + '" alt="">';
    if (String(ref).indexOf('mref:') === 0) return '<img class="qc-ava-frame" data-mref="' + esc(ref) + '" alt="">';
    return '';
  }
  function avatarHtml(kind, cid, cls) {
    const extra = ' ' + (cls || '');
    const wrap = function (inner, frame) {
      return '<span class="qc-ava' + (kind === 'me' ? ' qc-ava-me' : '') + extra + '">' +
        '<span class="qc-ava-clip">' + inner + '</span>' + (frame ? frameHtml() : '') + '</span>';
    };
    if (kind === 'me') {
      const ref = identityMeAvatar() || (DB && DB.profile && DB.profile.avatar) || '';
      if (ref) {
        const src = resolveRef(ref);
        if (src) return wrap('<img src="' + esc(src) + '" alt="">', true);
        if (String(ref).indexOf('mref:') === 0) return wrap('<img data-mref="' + esc(ref) + '" alt="">', true);
      }
      return wrap(defaultAvatarHtml(), true);
    }
    const ava = contactAvatar(cid);
    if (ava) return wrap('<img src="' + esc(ava) + '" alt="">', false);
    return wrap(defaultAvatarHtml(), false);
  }
  function hexShade(hex, amt) {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v + amt)));
    });
    return '#' + ch.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function updateNavIcons() {
    if (!UI.app) return;
    const icons = (DB && DB.look && DB.look.navIcons) || {};
    ['msg', 'contacts', 'zone', 'me'].forEach(function (tab) {
      const btn = UI.app.querySelector('.qc-nav-btn[data-tab="' + tab + '"]');
      if (!btn) return;
      const ic = btn.querySelector('.qc-nav-ic');
      if (!ic) return;
      const ref = icons[tab] || '';
      const svg = ic.querySelector('svg');
      const img = ic.querySelector('.qc-nav-custom');
      if (ref) {
        let el = img;
        if (!el) {
          el = document.createElement('img');
          el.className = 'qc-nav-custom';
          el.alt = '';
          ic.insertBefore(el, ic.firstChild);
        }
        const src = resolveRef(ref);
        if (src) { el.src = src; el.removeAttribute('data-mref'); }
        else { el.removeAttribute('src'); el.setAttribute('data-mref', ref); }
        if (svg) svg.style.display = 'none';
      } else {
        if (img) img.remove();
        if (svg) svg.style.display = '';
      }
    });
    hydrateMedia(UI.app);
  }
  const LOOK_THEMES = {
    blue: { label: 'QQ蓝', accent: '#2b6cf6', bg: '#f2f3f5', card: '#ffffff' },
    mono: { label: '黑白', accent: '#1f1f1f', bg: '#f3f3f3', card: '#ffffff' },
    brown: { label: '暖棕', accent: '#8a5f3c', bg: '#f5f1ea', card: '#fffdf9' },
    sakura: { label: '樱花粉', accent: '#e46a96', bg: '#fbf2f5', card: '#fffdfe' },
    violet: { label: '雾紫', accent: '#7566e8', bg: '#f4f2fb', card: '#fffefe' },
    teal: { label: '青绿', accent: '#1e9e93', bg: '#f1f8f7', card: '#ffffff' }
  };
  function hexToRgba(hex, a) {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
    if (!m) return 'rgba(43,108,246,' + a + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function nightAccent(hex) {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    if (lum >= 0.56) return hex;
    const boost = Math.min(120, Math.round((0.62 - lum) * 190));
    return hexShade(hex, boost);
  }
  function themePalette() {
    const look = (DB && DB.look) || {};
    const base = LOOK_THEMES[look.theme] || LOOK_THEMES.blue;
    const c = look.colors || {};
    return {
      accent: c.accent || base.accent,
      bg: c.bg || base.bg,
      card: c.card || base.card
    };
  }
  function applyHomeBg() {
    if (!UI.app) return;
    const pane = UI.app.querySelector('#qc-pane-msg');
    if (!pane) return;
    const ref = DB && DB.look && DB.look.homeBg;
    if (!ref) {
      pane.style.backgroundImage = '';
      UI.app.classList.remove('has-home-bg');
      return;
    }
    UI.app.classList.add('has-home-bg');
    const direct = resolveRef(ref);
    if (direct) { pane.style.backgroundImage = 'url("' + direct.replace(/"/g, '%22') + '")'; return; }
    pane.style.backgroundImage = '';
    mediaSrcAsync(ref).then(function (src) {
      if (!src || !alive()) return;
      const p2 = UI.app.querySelector('#qc-pane-msg');
      if (p2) p2.style.backgroundImage = 'url("' + String(src).replace(/"/g, '%22') + '")';
    });
  }
  function applyZoneBg() {
    if (!UI.app) return;
    const zone = UI.app.querySelector('#qc-pane-zone .qc-zone');
    if (!zone) return;
    const ref = DB && DB.look && DB.look.zoneBg;
    if (!ref) {
      zone.style.backgroundImage = '';
      zone.classList.remove('has-zone-bg');
      return;
    }
    zone.classList.add('has-zone-bg');
    const direct = resolveRef(ref);
    if (direct) { zone.style.backgroundImage = 'url("' + direct.replace(/"/g, '%22') + '")'; return; }
    zone.style.backgroundImage = '';
    mediaSrcAsync(ref).then(function (src) {
      if (!src || !alive()) return;
      const z2 = UI.app.querySelector('#qc-pane-zone .qc-zone');
      if (z2) z2.style.backgroundImage = 'url("' + String(src).replace(/"/g, '%22') + '")';
    });
  }
  function applyLookTheme() {
    if (!UI.app) return;
    const look = (DB && DB.look) || {};
    const pal = themePalette();
    UI.app.style.setProperty('--t-accent', pal.accent);
    UI.app.style.setProperty('--t-accent-deep', hexShade(pal.accent, -18));
    UI.app.style.setProperty('--t-accent-night', nightAccent(pal.accent));
    UI.app.style.setProperty('--t-soft', hexToRgba(pal.accent, 0.12));
    UI.app.style.setProperty('--t-bg', pal.bg);
    UI.app.style.setProperty('--t-chat-bg', pal.bg);
    UI.app.style.setProperty('--t-bar', hexShade(pal.bg, -3));
    UI.app.style.setProperty('--t-card', pal.card);
    if (look.navColor === 'off') {
      UI.app.classList.add('nav-plain');
      UI.app.style.removeProperty('--qc-nav-active');
    } else if (look.navColor) {
      UI.app.classList.remove('nav-plain');
      UI.app.style.setProperty('--qc-nav-active', look.navColor);
    } else {
      UI.app.classList.remove('nav-plain');
      UI.app.style.removeProperty('--qc-nav-active');
    }
    if (look.bubbleColor) {
      UI.app.style.setProperty('--qc-bubble-me', look.bubbleColor);
      UI.app.style.setProperty('--qc-me-bubble-top', hexShade(look.bubbleColor, 8));
      UI.app.style.setProperty('--qc-me-bubble-bot', hexShade(look.bubbleColor, -10));
    } else {
      UI.app.style.removeProperty('--qc-bubble-me');
      UI.app.style.removeProperty('--qc-me-bubble-top');
      UI.app.style.removeProperty('--qc-me-bubble-bot');
    }
    updateNavIcons();
    applyHomeBg();
    applyZoneBg();
    UI.lastMeAvatarKey = '';
  }
  function chatBgRefFor(cid) {
    const look = (DB && DB.look) || {};
    if (cid && look.chatBgBy && look.chatBgBy[cid]) return look.chatBgBy[cid];
    return look.chatBg || '';
  }
  function applyChatBg() {
    if (!UI.chatEl || !UI.activeCid) return;
    const box = UI.chatEl.querySelector('#qc-msgs');
    if (!box) return;
    const cid = UI.activeCid;
    const ref = chatBgRefFor(cid);
    if (!ref) {
      box.style.backgroundImage = '';
      box.classList.remove('has-bg');
      return;
    }
    box.classList.add('has-bg');
    const direct = resolveRef(ref);
    if (direct) {
      box.style.backgroundImage = 'url("' + direct.replace(/"/g, '%22') + '")';
      return;
    }
    box.style.backgroundImage = '';
    mediaSrcAsync(ref).then(function (src) {
      if (!src || !UI.chatEl || UI.activeCid !== cid) return;
      const b = UI.chatEl.querySelector('#qc-msgs');
      if (b) b.style.backgroundImage = 'url("' + String(src).replace(/"/g, '%22') + '")';
    });
  }
  function presenceText(p) { return statusLabel(p); }
  function presenceOnline(p) { return p === 'online' || p === 'away' || p === 'busy' || p === 'dnd'; }
  function statusLabel(v) {
    return ({ online: '在线', offline: '隐身', away: '离开', dnd: '请勿打扰', busy: '忙碌' })[v] || '在线';
  }
  function statusOptIcon(kind) {
    const map = {
      online: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#22C55E"/><circle cx="12" cy="12" r="4" fill="#FFFFFF"/></svg>',
      offline: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#F59E0B"/><path d="M7.5 12h9" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>',
      away: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#9CA3AF"/><path d="M12 7v5l3 2" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>',
      dnd: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#EF4444"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="#FFFFFF" stroke-width="2"/><path d="M5.5 5.5l13 13" stroke="#EF4444" stroke-width="3.4"/><path d="M6 6l12 12" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>',
      busy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#F472B6"/><path d="M7.5 12h9" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>'
    };
    return map[kind] || map.online;
  }
  /* ---------------- QQ 状态页（在线状态 + 心情状态） ---------------- */
  function moodPages() { return (Q && Q.MOOD_PAGES) || []; }
  function moodIds() { return (Q && Q.MOOD_IDS) || []; }
  function findMood(id) {
    const pages = moodPages();
    for (let i = 0; i < pages.length; i++) {
      for (let j = 0; j < pages[i].length; j++) {
        if (pages[i][j].id === id) return pages[i][j];
      }
    }
    return null;
  }
  function myPresence() {
    const p = DB && DB.profile && DB.profile.presence;
    return ['online', 'away', 'busy', 'offline', 'dnd'].indexOf(p) >= 0 ? p : 'online';
  }
  function myMood() {
    const raw = DB && DB.profile && DB.profile.mood;
    if (!raw || typeof raw !== 'object') return null;
    if (Q && typeof Q.normMood === 'function') return Q.normMood(raw);
    return null;
  }
  function setMyPresence(v) {
    if (!DB.profile) DB.profile = Q.normProfile({}, 'me');
    DB.profile.presence = ['online', 'away', 'busy', 'offline', 'dnd'].indexOf(v) >= 0 ? v : 'online';
  }
  function setMyMood(m) {
    if (!DB.profile) DB.profile = Q.normProfile({}, 'me');
    DB.profile.mood = (Q && typeof Q.normMood === 'function') ? Q.normMood(m) : null;
  }
  function presenceHint(v, peer) {
    if (peer) return '仅在本机修改 TA 的在线状态';
    return ({
      online: '好友可以看到你的在线和心情状态',
      offline: '好友不会看到你的在线和心情状态',
      away: '好友会看到你暂时离开',
      dnd: '好友会看到你请勿打扰',
      busy: '好友会看到你正在忙碌'
    })[v] || '好友可以看到你的在线和心情状态';
  }
  function moodLabel(m) {
    if (!m) return '';
    if (m.id === 'custom') return m.text || '自定义';
    const hit = findMood(m.id);
    return hit ? hit.label : '';
  }
  function moodItemIcon(it) {
    if (!it) return '<span class="qc-mood-emoji">✨</span>';
    if (it.id === 'custom') return '<span class="qc-mood-plus">+</span>';
    if (it.id === 'battery') return '<span class="qc-mood-emoji">🔋</span>';
    if (it.badge) return '<span class="qc-mood-badge">' + esc(it.badge) + '</span>';
    return '<span class="qc-mood-emoji">' + esc(it.emoji || '✨') + '</span>';
  }
  function moodIconHtml(m) {
    if (!m) return '<span class="qc-mood-emoji">✨</span>';
    if (m.id === 'custom') return '<span class="qc-mood-emoji">' + esc(m.emoji || '✨') + '</span>';
    const hit = findMood(m.id);
    return moodItemIcon(hit || { emoji: '✨' });
  }
  function batteryPct() {
    if (UI.statusBattery == null) return 67;
    return Math.max(1, Math.min(100, Math.round(Number(UI.statusBattery) || 67)));
  }
  function syncBattery() {
    if (UI.batteryInit) return;
    UI.batteryInit = true;
    try {
      if (navigator.getBattery) {
        navigator.getBattery().then(function (b) {
          if (!b) return;
          UI.statusBattery = Math.round((Number(b.level) || 0.67) * 100);
          try {
            b.addEventListener('levelchange', function () {
              UI.statusBattery = Math.round((Number(b.level) || 0) * 100);
              if (!alive()) return;
              if (UI.sheet && UI.sheet.type === 'my-status') renderLayer();
              renderTop();
            });
          } catch (e) {}
          if (alive() && UI.sheet && UI.sheet.type === 'my-status') renderLayer();
        }, function () {});
      }
    } catch (e) {}
  }
  function myStatusSummary() {
    const m = myMood();
    return statusLabel(myPresence()) + (m ? ' · ' + moodLabel(m) : '');
  }
  function updateMyStatusUI() {
    if (!alive()) return;
    renderTop();
    if (UI.tab === 'me') renderMePage();
  }
  function statusPageHtml() {
    const p = myPresence();
    const m = myMood();
    const pages = moodPages();
    const pi = Math.max(0, Math.min(Math.max(0, pages.length - 1), Number(UI.statusPage) || 0));
    const page = pages[pi] || [];
    const cells = page.map(function (it) {
      const on = !!m && m.id === it.id;
      let label = it.label;
      let ic = moodItemIcon(it);
      if (it.id === 'custom' && m && m.id === 'custom') {
        label = m.text || '自定义';
        ic = moodIconHtml(m);
      }
      return '<button type="button" class="qc-sp-mood' + (on ? ' on' : '') + '" data-qc="mood-pick" data-mood="' + esc(it.id) + '">' +
        '<span class="qc-sp-mood-ic">' + ic + '</span>' +
        '<span class="qc-sp-mood-tx">' + esc(label) + '</span>' +
      '</button>';
    }).join('');
    const dots = pages.map(function (_, i) {
      return '<button type="button" class="qc-sp-dot' + (i === pi ? ' on' : '') + '" data-qc="status-page-dot" data-page="' + i + '" aria-label="第 ' + (i + 1) + ' 页"></button>';
    }).join('');
    const pillTxt = m ? (meName() + ' 正在“' + moodLabel(m) + '”') : (meName() + ' 还没有设置状态');
    let hero;
    if (!m) hero = '<div class="qc-sp-hero is-empty">还没有设置心情状态</div>';
    else if (m.id === 'battery') hero = '<div class="qc-sp-hero"><span class="qc-sp-hero-ic"><span class="qc-mood-emoji">🔋</span></span><b>' + batteryPct() + '% 电量</b></div>';
    else hero = '<div class="qc-sp-hero"><span class="qc-sp-hero-ic">' + moodIconHtml(m) + '</span><b>' + esc(moodLabel(m)) + '</b></div>';
    return '<div class="qc-status-page" role="dialog" aria-label="我的状态">' +
      '<div class="qc-sp-head">' +
        '<button type="button" class="qc-sp-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
        '<button type="button" class="qc-sp-pill' + (m ? ' has-dot' : '') + '" data-qc="status-pill" aria-label="' + esc(pillTxt) + '">' +
          '<span class="qc-sp-pill-ava">' + avatarHtml('me') + '</span>' +
          '<span class="qc-sp-pill-tx">' + esc(pillTxt) + '</span>' +
        '</button>' +
        '<button type="button" class="qc-sp-more" data-qc="status-menu" aria-label="更多">' + IC.more + '</button>' +
      '</div>' +
      hero +
      '<div class="qc-sp-body">' +
        '<button type="button" class="qc-sp-card qc-sp-presence" data-qc="status-open-sheet">' +
          '<span class="qc-sp-pres-ic">' + statusOptIcon(p) + '</span>' +
          '<span class="qc-sp-pres-tx"><b>' + esc(statusLabel(p)) + '</b><em>' + esc(presenceHint(p, false)) + '</em></span>' +
          '<i class="qc-sp-chev">' + IC.chevron + '</i>' +
        '</button>' +
        '<section class="qc-sp-moods">' +
          '<h3>心情状态</h3>' +
          '<div class="qc-sp-grid">' + cells + '</div>' +
          '<div class="qc-sp-dots">' + dots + '</div>' +
        '</section>' +
      '</div>' +
    '</div>';
  }
  function openCustomStatus() {
    const cur = myMood();
    UI.customEmoji = (cur && cur.id === 'custom' && cur.emoji) || '✨';
    openSheet('status-custom', { back: { type: 'my-status' } });
  }
  function statusPageForMood(m) {
    if (!m) return 0;
    const pages = moodPages();
    for (let i = 0; i < pages.length; i++) {
      for (let j = 0; j < pages[i].length; j++) {
        if (pages[i][j].id === m.id) return i;
      }
    }
    return 0;
  }
  function fmtChatDivider(at, now) {
    at = Number(at) || 0;
    if (!at) return '';
    now = Number(now) || Date.now();
    const d = new Date(at);
    const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    const a = new Date(at); a.setHours(0, 0, 0, 0);
    const b = new Date(now); b.setHours(0, 0, 0, 0);
    const diff = Math.round((b.getTime() - a.getTime()) / 86400000);
    if (diff <= 0) return hm;
    if (diff === 1) return '昨天 ' + hm;
    if (d.getFullYear() === new Date(now).getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
    return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + hm;
  }

  /* ---------------- 会话 ---------------- */
  function threadOf(cid, create) {
    if (!cid) return null;
    let th = DB.threads[cid];
    if (!th) {
      if (!create) return null;
      th = Q.normThread({});
      DB.threads[cid] = th;
    }
    return th;
  }
  function appendMsg(cid, payload, opts) {
    const silent = !!(opts && opts.silent);
    const th = threadOf(cid, true);
    const m = Q.normMsg(Object.assign({}, payload, { at: payload.at || Date.now() }));
    if (!m) return null;
    if (!POV && !silent && m.from === 'me' && m.kind === 'video' && m.src && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(m.src, 'qchat 视频', { kind: 'video', thumb: String(m.poster || '') }); } catch (e) {}
    }
    if (!POV && !silent && m.from === 'me' && m.kind === 'image' && m.src && H.msgActions && H.msgActions.autoSaveToAlbum) {
      try { H.msgActions.autoSaveToAlbum(m.src, m.text || '图片'); } catch (e) {}
    }
    th.msgs.push(m);
    if (th.msgs.length > Q.MAX_MSGS) th.msgs.splice(0, th.msgs.length - Q.MAX_MSGS);
    th.updatedAt = Math.max(th.updatedAt || 0, m.at);
    if (POV) {
      if (m.from === 'me' && m.kind !== 'sys') povMaybeCaught();
      return m;
    }
    if (m.from === 'me' && !silent) {
      markQchatActive(cid);
      relayOutgoing(cid, m);
    } else if (m.from === 'ta' && m.kind !== 'sys' && !m.recalled) {
      try {
        window.dispatchEvent(new CustomEvent('yanio:chatbox-message', { detail: {
          box: 'qchat', cid: cid, contactId: cid, at: m.at,
          kind: m.kind || 'text', text: m.text || '', img: m.src || '', sticker: m.sticker ? 1 : 0,
          trackTitle: (m.music && m.music.title) || '', mute: mutedOn(cid), localApp: true
        } }));
      } catch (e) {}
    }
    return m;
  }
  function findMsg(th, mid) {
    if (!th || !mid) return null;
    for (let i = th.msgs.length - 1; i >= 0; i--) if (th.msgs[i].id === mid) return th.msgs[i];
    return null;
  }
  function markMyRead(cid, th) {
    if (!th) th = threadOf(cid, false);
    if (!th) return;
    const own = POV ? 'ta' : 'me';
    th.msgs.forEach(function (m) { if (m.from === own && !m.recalled) m.read = true; });
  }
  function sortPending(th) {
    if (!th || !Array.isArray(th.pending)) return;
    th.pending.sort(function (a, b) { return a.due - b.due; });
  }
  function hasTyping(th) {
    return !!(th && Array.isArray(th.pending) && th.pending.some(function (p) { return p.kind === 'reply'; }));
  }
  function totalUnread() {
    let n = 0;
    Object.keys(DB.threads).forEach(function (cid) {
      const th = DB.threads[cid];
      if (th && contactExists(cid)) n += Math.max(0, th.unread || 0);
    });
    return n;
  }
  function threadEntries() {
    const list = contactsRaw();
    const map = {};
    list.forEach(function (c) { map[c.id] = c; });
    const arr = [];
    Object.keys(DB.threads).forEach(function (cid) {
      if (!map[cid]) return;
      const th = DB.threads[cid];
      if (!th) return;
      if (!th.msgs.length && !th.pending.length && !th.draft && !th.unread) return;
      arr.push({ cid: cid, th: th });
    });
    arr.sort(function (a, b) {
      const pa = pinnedOn(a.cid) ? 1 : 0;
      const pb = pinnedOn(b.cid) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (b.th.updatedAt || 0) - (a.th.updatedAt || 0);
    });
    return arr;
  }
  function previewForThread(cid, th) {
    if (!th) return '';
    if (hasTyping(th)) return '对方正在输入…';
    const last = th.msgs.length ? th.msgs[th.msgs.length - 1] : null;
    if (last) return Q.previewOf(last, { peerName: contactName(cid) });
    return th.draft ? th.draft : '开始聊天吧';
  }

  /* ---------------- 自动回复 ---------------- */
  function cardTexts(cid, paths) {
    const M = Y.materials;
    const out = [];
    const seen = {};
    if (!M || !M.pool) return out;
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    (Array.isArray(paths) ? paths : [paths]).forEach(function (path) {
      if (!path) return;
      try {
        (M.pool(cid, path) || []).forEach(function (x) {
          const t = x && (x.text || x.title || x.name);
          if (!t) return;
          const s = String(t).replace(/\s+/g, ' ').trim();
          if (!s || seen[s]) return;
          if (/^(data:|mref:|https?:)/i.test(s)) return;
          seen[s] = 1;
          out.push(s);
        });
      } catch (e) {}
    });
    return out;
  }
  function mediaCards(cid, path, kind) {
    const M = Y.materials;
    const out = [];
    if (!M || !M.pool) return out;
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    try {
      (M.pool(cid, path) || []).forEach(function (x) {
        if (!x) return;
        if (kind === 'sticker') {
          if (x.src) out.push({ src: String(x.src), text: String(x.text || '表情包') });
        } else {
          const a = String(x.audio || x.src || '');
          if (a) out.push({ audio: a, src: a, dur: Number(x.dur) || 3, text: String(x.text || '语音') });
        }
      });
    } catch (e) {}
    return out;
  }
  function buildPools(cid, text, forcePath) {
    const path = forcePath || Q.keywordPath(text);
    return {
      main: cardTexts(cid, ['import.主字卡', 'reply.通用']),
      focus: path ? cardTexts(cid, path) : [],
      kao: cardTexts(cid, 'import.颜文字'),
      emoji: cardTexts(cid, 'import.emoji'),
      sticker: mediaCards(cid, 'import.表情包', 'sticker'),
      voice: mediaCards(cid, 'import.语音', 'voice')
    };
  }
  /* 桌面设置 → 回复节奏：qchat 渠道的等待区间与一轮条数 */
  function replyPace(cid) {
    try {
      const R = window.Y && window.Y.reply;
      if (R && R.paceFor) {
        const all = R.load ? R.load(cid) : null;
        return R.paceFor('qchat', all);
      }
    } catch (e) {}
    return null;
  }
  function replyPaceLabel() {
    const p = replyPace(UI.activeCid || undefined);
    return p ? (p.min + '~' + p.max + ' 秒·' + p.bubbles + '条') : '桌面设置';
  }
  function scheduleReply(cid, text, opts) {
    opts = opts || {};
    if (POV) return;
    if (appOff('qchat')) return;
    if (!DB.prefs.autoReply) return;
    if (!chatPermCan('reply', 'qchat', cid)) return;
    if (!cid || !contactExists(cid)) return;
    const pools = buildPools(cid, text, opts.path);
    const plan = Q.planReply({
      text: text,
      pools: pools,
      prefs: DB.prefs,
      pace: replyPace(cid),
      quoteText: opts.quoteText || '',
      rng: Math.random
    });
    if (!plan.items || !plan.items.length) return;
    const th = threadOf(cid, true);
    const now = Date.now();
    const baseDue = now + plan.delayMs + (opts.delayExtra || 0);
    plan.items.forEach(function (it, i) {
      th.pending.push({
        id: uid('qp'),
        kind: 'reply',
        due: Math.round(baseDue + i * plan.gapMs),
        items: [it]
      });
    });
    sortPending(th);
    saveSoon();
    if (alive()) {
      if (UI.activeCid === cid && UI.chatEl) renderChatHeader();
      renderChatMessages({});
      renderPane();
      updateNavBadge();
    }
  }
  function scheduleQchatWenxinAnswer(cid, th, wq) {
    if (POV) return;
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return;
    if (!chatPermCan('reply', 'qchat', cid)) return;
    const ans = W.pick(wq, cid, 'qchat');
    if (!ans) return;
    th.pending.push({
      id: uid('qp'), kind: 'wenxin', due: Math.round(W.dueOf(wq)),
      items: [{ kind: 'text', text: ans.text || '' }],
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    });
    sortPending(th);
    saveSoon();
    if (alive()) {
      if (UI.activeCid === cid && UI.chatEl) renderChatHeader();
      renderChatMessages({});
      renderPane();
      updateNavBadge();
    }
  }
  window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
  window.YanioWenxinReschedule.qchat = {
    get: function (cid, qid) {
      const th = DB && DB.threads && DB.threads[cid];
      if (!th || !Array.isArray(th.pending)) return null;
      for (let i = 0; i < th.pending.length; i++) {
        const p = th.pending[i];
        if (p && p.kind === 'wenxin' && String(p.wxqid || '') === String(qid)) return Number(p.due) || 0;
      }
      return null;
    },
    set: function (cid, qid, due) {
      const th = DB && DB.threads && DB.threads[cid];
      if (!th || !Array.isArray(th.pending)) return false;
      for (let i = 0; i < th.pending.length; i++) {
        const p = th.pending[i];
        if (p && p.kind === 'wenxin' && String(p.wxqid || '') === String(qid)) {
          p.due = Math.round(due);
          sortPending(th);
          saveSoon();
          try { scheduleTick(true); } catch (e) {}
          return true;
        }
      }
      return false;
    }
  };
  function schedulePokeBack(cid) {
    if (POV) return;
    if (appOff('qchat')) return;
    if (!DB.prefs.autoReply) return;
    if (!chatPermCan('reply', 'qchat', cid)) return;
    const th = threadOf(cid, true);
    const due = Date.now() + 700 + Math.round(Math.random() * 1100);
    th.pending.push({ id: uid('qp'), kind: 'poke', due: due });
    sortPending(th);
    saveSoon();
    if (alive()) { renderChatMessages({}); renderPane(); }
  }
  function schedulePacketOpen(cid, mid) {
    if (POV) return;
    if (appOff('qchat')) return;
    if (!DB.prefs.autoReply) return;
    if (!chatPermCan('reply', 'qchat', cid)) return;
    const th = threadOf(cid, true);
    th.pending.push({ id: uid('qp'), kind: 'packet', mid: mid, due: Date.now() + Q.packetOpenDelay(Math.random) });
    sortPending(th);
    saveSoon();
  }
  function scheduleTransferAccept(cid, mid) {
    if (POV) return;
    if (appOff('qchat')) return;
    if (!DB.prefs.autoReply) return;
    if (!chatPermCan('reply', 'qchat', cid)) return;
    const th = threadOf(cid, true);
    th.pending.push({ id: uid('qp'), kind: 'transfer', mid: mid, due: Date.now() + Q.transferAcceptDelay(Math.random) });
    sortPending(th);
    saveSoon();
  }
  function pickPokeAction(cid) {
    const list = cardTexts(cid, 'import.拍一拍');
    const pool = list.length ? list : Q.POKE_FALLBACK;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function pokeLineText(m, cid) {
    const me = meName();
    const peer = contactName(cid);
    const raw = String(m.text || '').trim().replace(/^我/, '');
    const fromMe = m.from === 'me';
    if (!raw) return fromMe ? (me + ' 戳了戳 ' + peer) : (peer + ' 戳了戳 ' + me);
    return fromMe ? (me + ' ' + raw.replace(/你(?!们)/g, peer)) : (peer + ' ' + raw.replace(/你(?!们)/g, me));
  }

  function activeChatVisible(cid) {
    return !!(cid && UI.activeCid === cid && UI.chatEl && UI.chatEl.classList.contains('open') && !document.hidden);
  }
  function applyPending(cid, th, ev, now, visible) {
    const name = contactName(cid);
    let incoming = false;
    let fresh = false;
    /* 后台补算 / 重开时按原定到点时间落消息，不把补到的回复都标成点开那一刻 */
    const due = Number(ev.due) || now;
    const at = Math.max(0, Math.min(now, due));
    if (ev.kind === 'reply' || ev.kind === 'wenxin') {
      if (ev.kind === 'wenxin' && ev.wxqid && ev.wxans) {
        if (!DB.prefs.autoReply) return { incoming: false, fresh: false };
        if (!chatPermCan('reply', 'qchat', cid)) return { incoming: false, fresh: false };
        let target = null;
        for (let xi = (th.msgs || []).length - 1; xi >= 0; xi--) {
          const mm = th.msgs[xi];
          if (mm && mm.kind === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(ev.wxqid)) { target = mm; break; }
        }
        if (target) {
          target.wenxin.answer = Object.assign({ at: at }, ev.wxans);
          target.wenxin.answeredAt = at;
          markMyRead(cid, th);
          try {
            const W = window.YanioWenxinAnswer;
            if (W && typeof W.record === 'function') W.record(cid, ev.wxwq || target.wenxin || {}, ev.wxans);
          } catch (e) {}
          try {
            window.dispatchEvent(new CustomEvent('yanio:contact-message', {
              detail: { id: cid, name: name, text: String(ev.wxans.text || ''), at: at, from: 'ta', kind: 'wenxin', sticker: 0, pokeFmt: '', pokeTpl: '', img: '' }
            }));
          } catch (e) {}
          if (!visible) th.unread = Math.min(999, (th.unread || 0) + 1);
          return { incoming: true, fresh: now - due < 5000 };
        }
      }
      (ev.items || []).forEach(function (it, idx) {
        appendMsg(cid, {
          from: 'ta', kind: it.kind, text: it.text, src: it.src, audio: it.audio,
          dur: it.dur, big: it.big, sticker: it.sticker, quote: it.quote,
          at: at + idx
        });
        if (!visible) th.unread = Math.min(999, (th.unread || 0) + 1);
        incoming = true;
      });
      markMyRead(cid, th);
      const meta = metaOf(cid);
      if (meta.presence === 'offline') setPresence(cid, 'online');
      fresh = now - ev.due < 5000;
    } else if (ev.kind === 'poke') {
      const act = pickPokeAction(cid);
      appendMsg(cid, { from: 'ta', kind: 'poke', text: act, at: at });
      if (!visible) th.unread = Math.min(999, (th.unread || 0) + 1);
      markMyRead(cid, th);
      incoming = true;
      fresh = now - ev.due < 5000;
    } else if (ev.kind === 'packet') {
      const m = findMsg(th, ev.mid);
      if (m && m.kind === 'packet' && m.packet && !m.packet.opened && !m.recalled) {
        m.packet.opened = true;
        m.packet.openedAt = at;
        appendMsg(cid, { from: 'sys', kind: 'text', text: name + ' 领取了你的红包', at: at + 1 });
        markMyRead(cid, th);
        incoming = true;
        fresh = now - ev.due < 5000;
        if (DB.prefs.autoReply && Math.random() * 100 < 78) {
          scheduleReply(cid, '谢谢', { path: 'reply.感谢', delayExtra: 280 + Math.round(Math.random() * 500) });
        }
      }
    } else if (ev.kind === 'transfer') {
      const m = findMsg(th, ev.mid);
      if (m && m.kind === 'transfer' && m.transfer && !m.transfer.accepted && !m.recalled) {
        m.transfer.accepted = true;
        m.transfer.acceptedAt = at;
        appendMsg(cid, { from: 'sys', kind: 'text', text: name + ' 已收款', at: at + 1 });
        markMyRead(cid, th);
        incoming = true;
        fresh = now - ev.due < 5000;
        if (DB.prefs.autoReply && Math.random() * 100 < 55) {
          scheduleReply(cid, '谢谢', { path: 'reply.感谢', delayExtra: 260 + Math.round(Math.random() * 500) });
        }
      }
    }
    if (visible) th.unread = 0;
    return { incoming: incoming, fresh: fresh };
  }

  /* ---------------- 提示音 ---------------- */
  function ensureAudio() {
    if (!DB.prefs.sound) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!UI.audioCtx) UI.audioCtx = new AC();
      if (UI.audioCtx.state === 'suspended') UI.audioCtx.resume().catch(function () {});
      return UI.audioCtx;
    } catch (e) { return null; }
  }
  function playBlipTone() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!UI.audioCtx) UI.audioCtx = new AC();
      const ctx = UI.audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      const t = ctx.currentTime + 0.01;
      const notes = [{ f: 987, t: 0, d: 0.09 }, { f: 1318, t: 0.1, d: 0.13 }];
      notes.forEach(function (n) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(n.f, t + n.t);
        g.gain.setValueAtTime(0.0001, t + n.t);
        g.gain.exponentialRampToValueAtTime(0.055, t + n.t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n.t + n.d);
        o.connect(g); g.connect(ctx.destination);
        o.start(t + n.t); o.stop(t + n.t + n.d + 0.02);
      });
    } catch (e) {}
  }
  function playRingSrc(ref) {
    return mediaSrcAsync(ref).then(function (src) {
      if (!src) return false;
      try {
        const a = new Audio(src);
        const pr = a.play();
        if (pr && pr.catch) pr.catch(function () {});
        return true;
      } catch (e) { return false; }
    });
  }
  function playBlip() {
    if (!DB || !DB.prefs.sound) return;
    try { if (window.Y && Y.system && typeof Y.system.isDnd === 'function' && Y.system.isDnd()) return; } catch (e) {}
    playBlipTone();
  }
  function callRingItem(list, id) {
    if (!id) return null;
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  let qcRingOn = false;
  function stopCallRing() {
    qcRingOn = false;
    if (UI.ringTimer) { clearInterval(UI.ringTimer); UI.ringTimer = 0; }
    if (UI.ringAudio) {
      try { UI.ringAudio.pause(); UI.ringAudio.currentTime = 0; } catch (e) {}
      UI.ringAudio = null;
    }
  }
  function startCallRing() {
    stopCallRing();
    qcRingOn = true;
    if (!DB) { try { loadDb(); } catch (e) {} }
    const cr = (DB && DB.look && DB.look.callRing) || {};
    if (cr.on === false) return;
    const item = callRingItem(cr.list || [], cr.activeId || '');
    if (item && item.ref) {
      mediaSrcAsync(item.ref).then(function (src) {
        if (!src || !qcRingOn) return;
        try {
          const a = new Audio(src);
          a.loop = true;
          UI.ringAudio = a;
          const pr = a.play();
          if (pr && pr.catch) pr.catch(function () {});
        } catch (e) {}
      });
      return;
    }
    playBlipTone();
    UI.ringTimer = setInterval(function () {
      if (!qcRingOn) { stopCallRing(); return; }
      playBlipTone();
    }, 1300);
  }
  function previewCallRing() {
    if (!DB) return;
    const cr = (DB.look && DB.look.callRing) || {};
    const item = callRingItem(cr.list || [], cr.activeId || '');
    if (item && item.ref) {
      playRingSrc(item.ref).then(function (ok) { if (!ok) toast('铃声还没加载好，稍后再试'); });
      return;
    }
    playBlipTone();
  }
  function startCall(cid, mode, hang) {
    if (!cid || !contactExists(cid)) return;
    closeSheet(); closePanels();
    if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
      window.YanioChatCall.start({ app: 'qchat', cid: cid, name: contactName(cid), mode: mode === 'video' ? 'video' : 'voice', hang: !!hang });
      return;
    }
    toast('通话功能还没准备好');
  }

  /* ---------------- 壳 ---------------- */
  function navBtn(tab, label, icon) {
    return '<button type="button" class="qc-nav-btn" data-qc="tab" data-tab="' + tab + '" aria-label="' + label + '">' +
      '<span class="qc-nav-ic">' + icon +
        (tab === 'msg' ? '<i class="qc-nav-badge" id="qc-nav-badge" hidden></i>' : '') +
      '</span>' +
      '<span class="qc-nav-tx">' + label + '</span>' +
      '</button>';
  }
  function shellHtml() {
    return '<div class="qc-app" data-tab="msg">' +
      '<section class="qc-tabs-page">' +
        '<div class="qc-top-zone">' +
          '<header class="qc-msg-head" id="qc-msg-head">' +
            '<button type="button" class="qc-top-me" data-qc="open-my-status" aria-label="我的状态">' +
              '<span class="qc-top-ava"></span>' +
              '<span class="qc-top-me-tx"><b id="qc-me-name">我</b><em><i class="online"></i>在线</em></span>' +
            '</button>' +
            '<button type="button" class="qc-top-plus" data-qc="open-top-menu" aria-label="更多">' + IC.plus + '</button>' +
          '</header>' +
          '<header class="qc-titlebar" id="qc-titlebar">' +
            '<h1 class="qc-title" id="qc-title">联系人</h1>' +
            '<button type="button" class="qc-top-plus" data-qc="open-top-menu" aria-label="更多">' + IC.plus + '</button>' +
          '</header>' +
          '<div class="qc-search-row" id="qc-search-row">' +
            '<label class="qc-search">' + IC.search +
              '<input id="qc-search" type="search" autocomplete="off" placeholder="搜索" enterkeyhint="search">' +
              '<button type="button" class="qc-search-x" id="qc-search-x" data-qc="search-clear" aria-label="清空搜索" hidden>' + IC.close + '</button>' +
            '</label>' +
          '</div>' +
        '</div>' +
        '<div class="qc-tab-panes">' +
          '<div class="qc-tab-pane" id="qc-pane-msg"></div>' +
          '<div class="qc-tab-pane" id="qc-pane-contacts" hidden></div>' +
          '<div class="qc-tab-pane" id="qc-pane-zone" hidden></div>' +
          '<div class="qc-tab-pane" id="qc-pane-me" hidden></div>' +
        '</div>' +
        '<nav class="qc-bottom-nav" aria-label="底部导航">' +
          navBtn('msg', '消息', IC.navMsgLine) +
          navBtn('contacts', '联系人', IC.navContactsLine) +
          navBtn('zone', '动态', IC.navZoneLine) +
          navBtn('me', '我的', IC.navMeLine) +
        '</nav>' +
        '<button type="button" class="qc-homebar" data-qc="exit" aria-label="返回桌面" title="返回桌面"><i aria-hidden="true"></i></button>' +
      '</section>' +
      '<section class="qc-chat-page" id="qc-chat-page" aria-hidden="true"></section>' +
      '<div class="qc-drawer-layer" id="qc-drawer-layer" hidden></div>' +
      '<div class="qc-layer" id="qc-layer" hidden></div>' +
      '<input type="file" id="qc-file" accept="image/*,audio/*" hidden>' +
      '<input type="file" id="qc-cam" accept="image/*" capture="environment" hidden>' +
      '</div>';
  }

  function alive() {
    return !!(UI.root && UI.root.isConnected && H.current === 'qchat' && UI.app && UI.app.isConnected);
  }

  /* ---------------- 顶栏 / 导航 ---------------- */
  function renderTop() {
    if (!UI.app) return;
    UI.app.dataset.tab = UI.tab;
    const ava = UI.app.querySelector('.qc-top-ava');
    if (ava) {
      const meRef = identityMeAvatar() || String(DB.profile.avatar || '');
      const key = meRef + '|' + meName() + '|' + (resolveRef(meRef) || '');
      if (UI.lastMeAvatarKey !== key) {
        UI.lastMeAvatarKey = key;
        ava.innerHTML = avatarHtml('me');
      }
    }
    const nm = UI.app.querySelector('#qc-me-name');
    if (nm && nm.textContent !== meName()) nm.textContent = meName();
    const stEm = UI.app.querySelector('.qc-top-me-tx em');
    if (stEm) {
      const p = myPresence();
      const txt = myStatusSummary();
      const key = p + '|' + txt;
      if (stEm.getAttribute('data-k') !== key) {
        stEm.setAttribute('data-k', key);
        stEm.innerHTML = '<i class="' + esc(p) + '"></i>' + esc(txt);
      }
    }
    const title = UI.app.querySelector('#qc-title');
    if (title) title.textContent = '联系人';
    const input = UI.app.querySelector('#qc-search');
    if (input) {
      const ph = '搜索';
      if (input.placeholder !== ph) input.placeholder = ph;
      if (document.activeElement !== input && input.value !== UI.search) input.value = UI.search;
    }
    const row = UI.app.querySelector('#qc-search-row');
    if (row) row.hidden = !(UI.tab === 'msg' || UI.tab === 'contacts');
    const wrap = UI.app.querySelector('.qc-search');
    if (wrap) wrap.classList.toggle('has', !!UI.search || !!(input && input.value));
    const x = UI.app.querySelector('#qc-search-x');
    if (x) x.hidden = !UI.search;
  }
  function updateNavBadge() {
    if (!UI.app) return;
    const badge = UI.app.querySelector('#qc-nav-badge');
    if (badge) {
      const n = totalUnread();
      if (n > 0) {
        badge.hidden = false;
        badge.textContent = n > 99 ? '99+' : String(n);
      } else {
        badge.hidden = true;
        badge.textContent = '';
      }
    }
  }
  function renderTabs() {
    if (!UI.app) return;
    const navs = UI.app.querySelectorAll('.qc-nav-btn');
    Array.prototype.forEach.call(navs, function (btn) {
      const on = btn.getAttribute('data-tab') === UI.tab;
      btn.classList.toggle('on', on);
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
    ['msg', 'contacts', 'zone', 'me'].forEach(function (t) {
      const el = UI.app.querySelector('#qc-pane-' + t);
      if (el) el.hidden = UI.tab !== t;
    });
    updateNavBadge();
  }
  function switchTab(tab) {
    if (['msg', 'contacts', 'zone', 'me'].indexOf(tab) < 0) tab = 'msg';
    UI.tab = tab;
    UI.search = '';
    UI.searchOpen = false;
    renderTop();
    renderTabs();
    renderPane();
    const inp = UI.app.querySelector('#qc-search');
    if (inp) inp.value = '';
    const x = UI.app.querySelector('#qc-search-x');
    if (x) x.hidden = true;
  }

  /* ---------------- 列表页 ---------------- */
  function renderPane() {
    if (!alive()) return;
    if (UI.tab === 'msg') renderMsgPane();
    else if (UI.tab === 'contacts') renderContactsPane();
    else if (UI.tab === 'me') renderMePage();
    else renderZonePane();
    hydrateMedia(UI.app);
    renderTop();
    updateNavBadge();
  }
  function msgRowHtml(cid, th, now) {
    const pvRaw = previewForThread(cid, th);
    const prevTxt = (th.draft && th.draft.trim() && !hasTyping(th))
      ? '<i class="qc-row-draft">[草稿]</i> ' + esc(th.draft.trim().slice(0, 60))
      : esc(pvRaw);
    const unread = Math.max(0, th.unread || 0);
    return '<div class="qc-row" data-long="thread" data-cid="' + esc(cid) + '">' +
      '<button type="button" class="qc-row-hit" data-qc="open-chat" data-cid="' + esc(cid) + '" aria-label="打开与' + esc(contactName(cid)) + '的聊天">' +
        '<span class="qc-row-ava">' + avatarHtml('peer', cid, 'lg sq') + '</span>' +
        '<span class="qc-row-main">' +
          '<span class="qc-row-top"><b>' + esc(contactName(cid)) + '</b></span>' +
          '<span class="qc-row-sub-row"><span class="qc-row-sub">' + prevTxt + '</span></span>' +
        '</span>' +
        '<span class="qc-row-end">' +
          '<span class="qc-row-time">' + esc(Q.fmtListTime(th.updatedAt, now)) + '</span>' +
          (unread > 0 ? '<i class="qc-unread" aria-label="' + unread + ' 条未读">' + (unread > 99 ? '99+' : unread) + '</i>' : '') +
          (mutedOn(cid) ? '<i class="qc-row-mute">' + IC.bellOff + '</i>' : '') +
        '</span>' +
      '</button>' +
    '</div>';
  }
  function renderMsgPane() {
    const box = UI.app.querySelector('#qc-pane-msg');
    if (!box) return;
    const prev = box.scrollTop;
    const kw = UI.search.trim().toLowerCase();
    const all = threadEntries();
    const entries = all.filter(function (it) {
      if (!kw) return true;
      const name = contactName(it.cid).toLowerCase();
      const pv = previewForThread(it.cid, it.th).toLowerCase();
      return name.indexOf(kw) >= 0 || pv.indexOf(kw) >= 0;
    });
    const now = Date.now();
    let html = '';
    if (!entries.length) {
      if (kw) {
        html += '<div class="qc-empty qc-empty-slim"><b>没有找到相关聊天</b><em>换个关键词试试</em></div>';
      } else {
        const top = contactsRaw().slice(0, 4);
        html += '<div class="qc-empty">' +
          '<b>暂无会话</b><em>去联系人里找好友聊聊吧</em>' +
          (top.length ? '<div class="qc-empty-quick">' + top.map(function (c) {
            return '<button type="button" class="qc-eq-chip" data-qc="open-chat" data-cid="' + esc(c.id) + '">' + avatarHtml('peer', c.id, 'xs') + '<span>' + esc(contactName(c.id)) + '</span></button>';
          }).join('') + '</div>' : '') +
          '<button type="button" class="qc-empty-btn" data-qc="tab" data-tab="contacts">去联系人</button>' +
          '</div>';
      }
    } else {
      const pinned = entries.filter(function (it) { return pinnedOn(it.cid); });
      const normal = entries.filter(function (it) { return !pinnedOn(it.cid); });
      const dayStart = function (ts) {
        const d = new Date(Number(ts) || 0); d.setHours(0, 0, 0, 0); return d.getTime();
      };
      const todayStart = dayStart(now);
      const nowD = new Date(now);
      const yestStart = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - 1).getTime();
      const buckets = { today: [], yesterday: [], earlier: [] };
      normal.forEach(function (it) {
        const t = dayStart(it.th.updatedAt || 0);
        if (t >= todayStart) buckets.today.push(it);
        else if (t >= yestStart) buckets.yesterday.push(it);
        else buckets.earlier.push(it);
      });
      html += '<div class="qc-msg-list">';
      if (pinned.length) {
        html += '<div class="qc-group-strip qc-group-pin"><span>' + IC.pin + '置顶</span></div>' + pinned.map(function (it) { return msgRowHtml(it.cid, it.th, now); }).join('');
      }
      [['today', '今天'], ['yesterday', '昨天'], ['earlier', '更早']].forEach(function (g) {
        if (!buckets[g[0]].length) return;
        html += '<div class="qc-group-strip"><span>' + g[1] + '</span></div>' + buckets[g[0]].map(function (it) { return msgRowHtml(it.cid, it.th, now); }).join('');
      });
      html += '</div>';
    }
    box.innerHTML = html;
    box.scrollTop = prev;
  }
  function renderContactsPane() {
    const box = UI.app.querySelector('#qc-pane-contacts');
    if (!box) return;
    const prev = box.scrollTop;
    const kw = UI.search.trim().toLowerCase();
    const list = contactsRaw();
    const filtered = list.filter(function (c) {
      if (!kw) return true;
      const n = contactName(c.id).toLowerCase();
      const meta = metaOf(c.id);
      return n.indexOf(kw) >= 0 || meta.qq.indexOf(kw) >= 0 || meta.sign.toLowerCase().indexOf(kw) >= 0;
    });
    const special = [];
    const normal = [];
    filtered.forEach(function (c) { (specialOn(c.id) ? special : normal).push(c); });
    function rowHtml(c) {
      const meta = metaOf(c.id);
      return '<div class="qc-crow" data-qc="open-chat" data-cid="' + esc(c.id) + '" data-long="contact">' +
        '<span class="qc-crow-ava">' + avatarHtml('peer', c.id, 'md sq') + '</span>' +
        '<span class="qc-crow-main">' +
          '<span class="qc-crow-name"><b>' + esc(contactName(c.id)) + '</b>' +
            (specialOn(c.id) ? '<i class="qc-sp-heart">' + IC.heartFill + '</i>' : '') +
          '</span>' +
          '<em>' + esc(meta.sign) + '</em>' +
        '</span>' +
      '</div>';
    }
    let html = '';
    if (!filtered.length) {
      html = '<div class="qc-empty qc-empty-slim"><b>' + (kw ? '没有找到相关好友' : '还没有好友') + '</b><em>' + (kw ? '换个关键词试试' : '去桌面联系人里添加好友吧') + '</em></div>';
    } else {
      if (special.length) {
        html += '<div class="qc-group-strip"><span>特别关心</span><em>' + special.length + '</em></div>' + special.map(rowHtml).join('');
      }
      if (normal.length) {
        html += '<div class="qc-group-strip"><span>我的好友</span><em>' + normal.length + '</em></div>' + normal.map(rowHtml).join('');
      }
      html += '<div class="qc-contact-foot">好友 ' + list.length + ' 位</div>';
    }
    box.innerHTML = html;
    box.scrollTop = prev;
  }
  function renderMePage() {
    if (!UI.app) return;
    const box = UI.app.querySelector('#qc-pane-me');
    if (!box) return;
    const prev = box.scrollTop;
    const pr = Q.normProfile(DB.profile, 'me');
    const presence = myPresence();
    const mood = myMood();
    const rows = [
      { qc: 'me-album', ic: IC.album, label: '相册' },
      { qc: 'me-favs', ic: IC.star, label: '收藏' },
      { qc: 'me-files', ic: IC.folder, label: '文件' },
      { qc: 'me-wallet', ic: IC.wallet, label: '钱包' },
      { qc: 'me-look', ic: IC.shirt, label: '装扮' }
    ];
    const html =
      '<div class="qc-me-scroll">' +
        '<div class="qc-me-top">' +
          '<span class="qc-me-title">我的</span>' +
          '<button type="button" class="qc-me-x" data-qc="me-settings" aria-label="设置">' + IC.gear + '</button>' +
        '</div>' +
        '<button type="button" class="qc-me-card qc-me-card-btn" data-qc="me-profile" aria-label="编辑我的资料">' +
          '<span class="qc-me-head-row">' +
            '<span class="qc-me-ava-big" data-qc="me-avatar" role="button" aria-label="更换头像">' + avatarHtml('me', '', 'xxl') +
            '</span>' +
            '<span class="qc-me-name-wrap">' +
              '<b>' + esc(meName()) + '</b>' +
              '<em>' + esc(pr.sign || '这个人很懒，什么都没写') + '</em>' +
            '</span>' +
            '<i class="qc-me-farrow">' + IC.chevron + '</i>' +
          '</span>' +
        '</button>' +
        '<button type="button" class="qc-me-status" data-qc="open-my-status" aria-label="我的状态">' +
          '<span class="qc-me-st-ic">' + statusOptIcon(presence) + '</span>' +
          '<span class="qc-me-st-tx"><b>' + esc(statusLabel(presence)) + '</b>' +
            '<em>' + esc(mood ? '正在“' + moodLabel(mood) + '”' : presenceHint(presence, false)) + '</em></span>' +
          '<i class="qc-me-farrow">' + IC.chevron + '</i>' +
        '</button>' +
        '<div class="qc-me-list">' +
          rows.map(function (r) {
            return '<button type="button" class="qc-me-frow" data-qc="' + r.qc + '">' +
              '<span class="qc-me-fic">' + r.ic + '</span><span class="qc-me-flabel">' + r.label + '</span>' +
              '<i class="qc-me-farrow">' + IC.chevron + '</i></button>';
          }).join('') +
        '</div>' +
        '<div class="qc-me-list">' +
          '<button type="button" class="qc-me-frow qc-me-exit" data-qc="exit">退出 qchat</button>' +
        '</div>' +
        '<div class="qc-me-about">qchat · 聊天与设置仅保存在本机</div>' +
      '</div>';
    box.innerHTML = html;
    hydrateMedia(box);
    box.scrollTop = prev;
  }
  function openMe() {
    if (!UI.app) return;
    closePanels();
    switchTab('me');
  }
  function closeMe() {
    if (!UI.app) return;
    if (UI.tab === 'me') switchTab('msg');
  }
  function zoneCommentsOf(pid) {
    const arr = DB.zoneComments && DB.zoneComments[pid];
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (c) { return c && (c.cid === 'me' || contactExists(c.cid)); });
  }
  function addZoneComment(pid, raw) {
    const text = String(raw || '').trim().slice(0, 120);
    if (!pid) return false;
    if (!text) { toast('先写点评论内容'); return false; }
    if (!DB.zoneComments) DB.zoneComments = {};
    if (!Array.isArray(DB.zoneComments[pid])) DB.zoneComments[pid] = [];
    const cmt = { id: uid('zc'), cid: 'me', text: text, at: Date.now() };
    DB.zoneComments[pid].push(cmt);
    if (DB.zoneComments[pid].length > 50) DB.zoneComments[pid].splice(0, DB.zoneComments[pid].length - 50);
    saveNow();
    try {
      const post = zonePostById(pid);
      if (post && H.social && typeof H.social.onMyQchatComment === 'function') H.social.onMyQchatComment(post, cmt);
    } catch (e) {}
    renderZonePane();
    return true;
  }
  function zoneLikerNames(p, liked, count) {
    const names = [];
    const addName = function (n) {
      if (n && names.indexOf(n) < 0) names.push(n);
    };
    const exact = Array.isArray(p && p.likers);
    if (exact) {
      p.likers.forEach(function (id) {
        if (names.length >= 6) return;
        if (id === 'me') { addName(meName()); return; }
        if (contactExists(id)) addName(contactName(id));
      });
    }
    if (liked) addName(meName());
    const ids = contactIds();
    if (ids.length && names.length < Math.min(count, 2)) {
      const others = ids.filter(function (id) { return id !== p.cid; });
      const pool = others.length ? others : ids;
      const h = Q.hashStr('qchat-likers:' + String(p.id || ''));
      const start = h % pool.length;
      for (let i = 0; i < pool.length && names.length < Math.min(count, 2); i++) {
        addName(contactName(pool[(start + i) % pool.length]));
      }
    }
    if (!names.length && count > 0) {
      const fb = p.mine ? meName() : contactName(p.cid);
      if (fb) addName(fb);
    }
    return names;
  }
  function zoneAllPosts(now) {
    const allIds = contactIds();
    const mine = (DB.zonePosts || []).map(function (p) {
      const imgs = Array.isArray(p.imgs) && p.imgs.length ? p.imgs : (p.img ? [p.img] : []);
      const out = {
        id: p.id, cid: 'me', mine: true, text: p.text || '', img: imgs[0] || '', imgs: imgs, at: p.at || 0,
        likes: Number(p.likes) || 0, likers: Array.isArray(p.likers) ? p.likers.slice() : []
      };
      if (p.viaPhone) {
        out.viaPhone = 1;
        out.viaSender = p.viaSender || '';
        out.viaSenderId = p.viaSenderId || '';
        out.viaSenderName = p.viaSenderName || '';
      }
      if (p.shots && Array.isArray(p.shots) && p.shots.length) out.shots = p.shots;
      else if (p.shot && typeof p.shot === 'object') out.shot = p.shot;
      return out;
    });
    const explicit = (DB.zoneFeedPosts || []).filter(function (p) {
      return p && p.cid && allIds.indexOf(p.cid) >= 0;
    }).map(function (p) {
      const imgs = Array.isArray(p.imgs) && p.imgs.length ? p.imgs : (p.img ? [p.img] : []);
      const out = {
        id: p.id, cid: p.cid, mine: false, text: p.text || '', img: imgs[0] || '', imgs: imgs, at: p.at || 0,
        likes: Number(p.likes) || 0, likers: Array.isArray(p.likers) ? p.likers.slice() : [], explicit: true
      };
      if (p.viaPhone) {
        out.viaPhone = 1;
        out.viaSender = p.viaSender || '';
        out.viaSenderId = p.viaSenderId || '';
        out.viaSenderName = p.viaSenderName || '';
      }
      if (p.shots && Array.isArray(p.shots) && p.shots.length) out.shots = p.shots;
      else if (p.shot && typeof p.shot === 'object') out.shot = p.shot;
      return out;
    });
    /* 不再生成任何预设 / 历史说说：只显示真实存下来的我的说说与联系人说说 */
    return mine.concat(explicit).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function zonePostById(pid) {
    if (!pid) return null;
    const list = zoneAllPosts(Date.now());
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === pid) return list[i];
    const mine = (DB.zonePosts || []).filter(function (x) { return x && x.id === pid; })[0];
    if (mine) return { id: mine.id, cid: 'me', mine: true, text: mine.text || '', at: mine.at || 0 };
    const own = (DB.zoneFeedPosts || []).filter(function (x) { return x && x.id === pid; })[0];
    return own ? { id: own.id, cid: own.cid, mine: false, text: own.text || '', at: own.at || 0 } : null;
  }
  function zoneNoticesList() {
    try { return Q && typeof Q.zoneNotices === 'function' ? Q.zoneNotices(DB) : []; } catch (e) { return []; }
  }
  function zoneNoticeUnread() {
    const list = zoneNoticesList();
    return Q && typeof Q.zoneNoticeUnread === 'function' ? Q.zoneNoticeUnread(list, DB && DB.zoneReadAt) : 0;
  }
  function zoneSetReadAt(at) {
    if (!DB) return false;
    const v = Math.max(0, Math.min(Number(at) || 0, Date.now()));
    if (v <= (Number(DB.zoneReadAt) || 0)) return false;
    DB.zoneReadAt = v;
    saveNow();
    return true;
  }
  function zoneScrollToPost(pid) {
    if (!pid || !UI.app) return;
    const pane = UI.app.querySelector('#qc-pane-zone');
    if (!pane) return;
    const cards = pane.querySelectorAll('.qc-zpost');
    let hit = null;
    for (let i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute('data-pid') === pid) { hit = cards[i]; break; }
    }
    if (!hit) return;
    try { hit.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { if (pane.scrollTop != null) pane.scrollTop = Math.max(0, hit.offsetTop - 80); }
    hit.classList.remove('qc-zpost-flash');
    void hit.offsetWidth;
    hit.classList.add('qc-zpost-flash');
    setTimeout(function () { hit.classList.remove('qc-zpost-flash'); }, 1600);
  }
  function zoneNoticeRowHtml(n, now, readAt) {
    const who = n.cid ? contactName(n.cid) : '好友';
    const isComment = n.type === 'comment';
    const fresh = (Number(n.at) || 0) > (Number(readAt) || 0);
    return '<button type="button" class="qc-zn-row' + (fresh ? ' unread' : '') + '" data-qc="zone-notice-jump" data-pid="' + esc(n.pid || '') + '" data-at="' + (Number(n.at) || 0) + '">' +
      '<span class="qc-zn-ava">' + avatarHtml('peer', n.cid || '', 'md') + (fresh ? '<i class="qc-zn-dot" aria-hidden="true"></i>' : '') + '</span>' +
      '<span class="qc-zn-main">' +
        '<span class="qc-zn-line"><b>' + esc(who) + '</b><span>' + (isComment ? '评论了你的说说' : '赞了你的说说') + '</span></span>' +
        (isComment ? '<em class="qc-zn-quote">“' + esc(n.text || '') + '”</em>' : '') +
        '<span class="qc-zn-post">' + esc(n.excerpt || '') + '</span>' +
        '<span class="qc-zn-time">' + esc(Q.fmtZoneTime(n.at, now)) + '</span>' +
      '</span>' +
      '<i class="qc-zn-kind ' + (isComment ? 'c' : 'l') + '">' + (isComment ? IC.comment : IC.thumbFill) + '</i>' +
    '</button>';
  }
  function zonePostHtml(p, now) {
    const isMine = !!p.mine;
    const liked = DB.zoneLikes.indexOf(p.id) >= 0;
    const likeCount = (Number(p.likes) || 0) + (liked ? 1 : 0);
    const cmts = zoneCommentsOf(p.id);
    const name = isMine ? meName() : contactName(p.cid);
    const ava = isMine
      ? '<span class="qc-zp-ava">' + avatarHtml('me', '', 'md') + '</span>'
      : '<button type="button" class="qc-zp-ava" data-qc="contact-row" data-cid="' + esc(p.cid) + '" aria-label="' + esc(name) + '">' + avatarHtml('peer', p.cid, 'md') + '</button>';
    const imgs = Array.isArray(p.imgs) && p.imgs.length ? p.imgs : (p.img ? [p.img] : []);
    const shotList = (Array.isArray(p.shots) && p.shots.length ? p.shots : (p.shot && typeof p.shot === 'object' ? [p.shot] : [])).filter(function (x) { return x && Array.isArray(x.msgs) && x.msgs.length; });
    const shotsHtml = shotList.length && H && typeof H.shotCardHtml === 'function'
      ? '<div class="qc-zp-shots">' + shotList.map(function (sh, i) {
          return H.shotCardHtml(sh, shotList[0].look || null, 'qc-' + p.id + '|' + i, p.cid);
        }).join('') + '</div>'
      : '';
    const img = shotsHtml + (imgs.length
      ? '<div class="qc-zp-imgs ' + (imgs.length === 1 ? 'one' : (imgs.length === 2 ? 'two' : 'many')) + '">' +
          imgs.map(function (ref, i) {
            return '<button type="button" class="qc-zp-imgcell" data-qc="zone-view-img" data-pid="' + esc(p.id) + '" data-i="' + i + '" aria-label="查看图片">' +
              imgTag(ref, 'qc-zp-img', '动态图片') + '</button>';
          }).join('') +
        '</div>'
      : '');
    const names = likeCount > 0 ? zoneLikerNames(p, liked, likeCount) : [];
    const likeTail = likeCount > names.length ? '等 ' + likeCount + ' 人赞了' : likeCount + ' 人赞了';
    const likeVia = DB.zoneLikeVia && DB.zoneLikeVia[p.id];
    const likeViaHtml = (likeVia && likeVia.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(likeVia, contactName(p.cid), 'qc-via') : '';
    const likeLine = likeCount > 0
      ? '<div class="qc-zlike-line">' +
          '<span class="qc-zlike-ic">' + IC.thumb + '</span>' +
          '<span class="qc-zlike-tx"><span class="qc-zlike-names">' + esc(names.join('、')) + '</span> ' +
          '<span class="qc-zlike-tail">' + likeTail + '</span>' + likeViaHtml + '</span></div>'
      : '';
    const cmtList = cmts.length ? '<div class="qc-zc-list">' + cmts.map(function (c) {
      const who = c.cid && c.cid !== 'me' ? contactName(c.cid) : meName();
      const cVia = (c.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(c, contactName(p.cid), 'qc-via') : '';
      return '<div class="qc-zc-item"><b>' + esc(who) + '：</b>' + cVia + '<span>' + esc(c.text) + '</span></div>';
    }).join('') + '</div>' : '';
    const acts =
      '<div class="qc-zp-meta">' +
        '<span class="qc-zp-time">' + esc(Q.fmtZoneTime(p.at, now)) + '</span>' +
        '<div class="qc-zp-acts">' +
          '<button type="button" class="qc-zp-act qc-zp-like' + (liked ? ' on' : '') + '" data-qc="zone-like" data-pid="' + esc(p.id) + '" data-base="' + (Number(p.likes) || 0) + '" aria-label="赞">' + (liked ? IC.thumbFill : IC.thumb) + '</button>' +
          '<button type="button" class="qc-zp-act" data-qc="zone-comment-focus" data-pid="' + esc(p.id) + '" aria-label="评论">' + IC.comment + '</button>' +
          '<button type="button" class="qc-zp-act" data-qc="zone-share" data-pid="' + esc(p.id) + '" aria-label="转发">' + IC.share + '</button>' +
        '</div>' +
      '</div>';
    return '<article class="qc-zpost" data-pid="' + esc(p.id) + '">' +
      ava +
      '<div class="qc-zp-main">' +
        '<div class="qc-zp-name-row">' +
          '<span class="qc-zp-name">' + esc(name) + '</span>' +
          ((p.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(p, contactName(p.cid), 'qc-via') : '') +
          '<button type="button" class="qc-zp-more" data-qc="zone-menu" data-pid="' + esc(p.id) + '" aria-label="更多">' + IC.more + '</button>' +
        '</div>' +
        (p.text ? '<p class="qc-zp-text">' + esc(p.text).replace(/\n/g, '<br>') + '</p>' : '') +
        img +
        acts +
        (likeLine || cmtList ? '<div class="qc-zp-inter">' + likeLine + cmtList + '</div>' : '') +
      '</div>' +
    '</article>';
  }
  function renderZonePane() {
    if (!UI.app) return;
    const box = UI.app.querySelector('#qc-pane-zone');
    if (!box) return;
    const prev = box.scrollTop;
    const now = Date.now();
    const posts = zoneAllPosts(now);
    const unread = zoneNoticeUnread();
    const myPosts = posts.filter(function (p) { return p && p.mine; });
    const likeTotal = myPosts.reduce(function (sum, p) { return sum + (Number(p && p.likes) || 0) + (DB.zoneLikes.indexOf(p.id) >= 0 ? 1 : 0); }, 0);
    const cmtTotal = myPosts.reduce(function (sum, p) {
      return sum + zoneCommentsOf(p.id).filter(function (c) { return c && c.cid !== 'me'; }).length;
    }, 0);
    let html = '<div class="qc-zone">' +
      '<div class="qc-zone-cover">' +
        '<div class="qc-zone-top">' +
          '<button type="button" class="qc-zone-back" data-qc="zone-back" aria-label="返回">' + IC.back + '</button>' +
          '<div class="qc-zone-tools">' +
            '<button type="button" class="qc-zone-love" data-qc="zone-love" aria-label="空友爱看">' +
              '<span class="qc-zone-love-ic">' + IC.loveHeart + '</span><span>空友爱看</span>' +
            '</button>' +
            '<button type="button" class="qc-zone-bell" data-qc="zone-notice" aria-label="消息提醒">' + IC.bell +
              (unread > 0 ? '<i class="qc-zone-badge" aria-label="' + unread + ' 条未读消息提醒">' + (unread > 99 ? '99+' : unread) + '</i>' : '') +
            '</button>' +
            '<button type="button" class="qc-zone-gear" data-qc="zone-settings" aria-label="空间设置">' + IC.gear + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="qc-zone-me-row">' +
          '<span class="qc-zone-me-ava">' + avatarHtml('me', '', 'xl') + '</span>' +
          '<div class="qc-zone-me-tx">' +
            '<b>' + esc(meName()) + '<span class="qc-zone-name-tag">空间</span></b>' +
            '<div class="qc-zone-stats">' +
              '<span class="qc-zone-stat">' + IC.eye + '动态 <b>' + posts.length + '</b></span>' +
              '<span class="qc-zone-stat">' + IC.thumb + '获赞 <b>' + likeTotal + '</b></span>' +
              '<span class="qc-zone-stat">' + IC.comment + '评论 <b>' + cmtTotal + '</b></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="qc-zone-acts">' +
        '<button type="button" class="qc-zact on" data-qc="zone-feed"><i class="qc-zact-ic z1">' + IC.chat + '</i><span>说说</span></button>' +
        '<button type="button" class="qc-zact" data-qc="zone-posts"><i class="qc-zact-ic z2">' + IC.log + '</i><span>日志</span></button>' +
        '<button type="button" class="qc-zact" data-qc="zone-album"><i class="qc-zact-ic z3">' + IC.album + '</i><span>相册</span></button>' +
        '<button type="button" class="qc-zact" data-qc="zone-comments"><i class="qc-zact-ic z4">' + IC.board + '</i><span>留言</span></button>' +
        '<button type="button" class="qc-zact" data-qc="zone-more"><i class="qc-zact-ic z5">' + IC.more + '</i><span>更多</span></button>' +
      '</div>' +
      '<div class="qc-zone-compose">' +
        '<span class="qc-zone-compose-ava">' + avatarHtml('me', '', 'sm') + '</span>' +
        '<button type="button" class="qc-zone-pub" data-qc="zone-compose">写条说说...</button>' +
        '<button type="button" class="qc-zone-pubimg" data-qc="zone-photo" aria-label="配图">' + IC.album + '</button>' +
      '</div>';
    if (posts.length) {
      html += '<div class="qc-zone-feed">' + posts.map(function (p) { return zonePostHtml(p, now); }).join('') + '</div>';
    } else {
      html += '<div class="qc-empty"><b>还没有动态</b><em>点上面发第一条说说吧</em></div>';
    }
    html += '</div>';
    box.innerHTML = html;
    applyZoneBg();
    hydrateMedia(box);
    try { if (H && typeof H.hydrateShotCards === 'function') H.hydrateShotCards(box); } catch (e) {}
    box.scrollTop = prev;
  }

  /* ---------------- 聊天页 ---------------- */
  function chatHtml(cid) {
    return '<header class="qc-chat-top">' +
        '<button type="button" class="qc-chat-back" data-qc="chat-back" aria-label="返回">' + IC.back + '</button>' +
        '<div class="qc-peer">' +
          '<button type="button" class="qc-peer-main" data-qc="peer-info">' +
            '<span class="qc-peer-name">' + esc(contactName(cid)) + '</span>' +
          '</button>' +
          '<button type="button" class="qc-peer-status" data-qc="peer-status"></button>' +
        '</div>' +
        '<button type="button" class="qc-chat-menu-btn" data-qc="chat-menu" aria-label="更多">' + IC.menu + '</button>' +
      '</header>' +
      '<div class="qc-msgs" id="qc-msgs"></div>' +
      '<div class="qc-quote-bar" id="qc-quote-bar" hidden>' +
        '<span class="qc-quote-tx"></span>' +
        '<button type="button" class="qc-quote-x" data-qc="quote-cancel" aria-label="取消引用">' + IC.close + '</button>' +
      '</div>' +
      '<footer class="qc-compose">' +
        '<div class="qc-compose-row">' +
          '<div class="qc-input-wrap">' +
            '<textarea id="qc-input" rows="1" maxlength="1000" placeholder="输入消息" enterkeyhint="send"></textarea>' +
          '</div>' +
          '<button type="button" class="qc-hold-btn" data-qc="voice-hold">按住 说话</button>' +
          '<button type="button" class="qc-send-btn" data-qc="send">发送</button>' +
        '</div>' +
        '<div class="qc-tool-row">' +
          '<button type="button" class="qc-tool qc-mic-btn" data-qc="voice-toggle" aria-label="语音输入">' + IC.mic + '</button>' +
          '<button type="button" class="qc-tool" data-qc="tool-image" aria-label="相册">' + IC.album + '</button>' +
          '<button type="button" class="qc-tool" data-qc="tool-video" aria-label="视频">' + IC.video + '</button>' +
          '<button type="button" class="qc-tool" data-qc="tool-camera" aria-label="拍摄">' + IC.camera + '</button>' +
          '<button type="button" class="qc-tool qc-packet-btn" data-qc="tool-packet" aria-label="红包">' + IC.plusPacket + '</button>' +
          '<button type="button" class="qc-tool" data-qc="emoji-toggle" aria-label="表情">' + IC.smile + '</button>' +
          '<button type="button" class="qc-plus-btn" data-qc="plus-toggle" aria-label="更多功能">' + IC.plusCircle + '</button>' +
        '</div>' +
        '<div class="qc-panel-emoji" id="qc-panel-emoji" hidden></div>' +
        '<div class="qc-panel-plus" id="qc-panel-plus" hidden></div>' +
        '<div class="qc-record-mask" id="qc-record-mask" hidden>' +
          '<div class="qc-rec-box"><span class="qc-rec-wave"><i></i><i></i><i></i><i></i><i></i></span>' +
            '<b class="qc-rec-txt">松开发送</b><em class="qc-rec-time">0.0s</em></div>' +
        '</div>' +
      '</footer>';
  }
  function findThreadMsg(cid, mid) {
    const th = threadOf(cid, false);
    return findMsg(th, mid);
  }
  function openChat(cid) {
    if (!contactExists(cid)) return;
    closeMe();
    closeSheet();
    UI.tabBeforeChat = UI.tab;
    UI.activeCid = cid;
    UI.msgFromCid = cid;
    UI.msgFrom = null;
    UI.view = 'chat';
    UI.search = '';
    markQchatActive(cid);
    try {
      if (window.YanioControl && typeof window.YanioControl.clearNotify === 'function') {
        window.YanioControl.clearNotify('qchat-chat', '', Date.now(), cid);
      }
    } catch (e) {}
    const th = threadOf(cid, true);
    th.unread = 0;
    const meta = metaOf(cid);
    if (DB.prefs.readReceipt && meta.presence !== 'offline' && th.msgs.some(function (m) { return m.from === (POV ? 'ta' : 'me') && !m.read && !m.recalled; })) {
      markMyRead(cid, th);
    }
    th.lastReadAt = Date.now();
    buildChat(cid);
    const page = UI.app.querySelector('#qc-chat-page');
    if (page) {
      page.classList.add('open');
      page.setAttribute('aria-hidden', 'false');
    }
    saveSoon();
    if (alive()) {
      renderChatHeader();
      renderChatMessages({ force: true });
      updateQuoteBar();
      renderPane();
      updateNavBadge();
    }
  }
  function buildChat(cid) {
    const page = UI.app.querySelector('#qc-chat-page');
    if (!page) return;
    UI.chatCid = cid;
    UI.chatEl = page;
    page.innerHTML = chatHtml(cid);
    UI.panel = '';
    UI.voiceMode = false;
    UI.quote = null;
    UI.emojiTab = 'emoji';
    UI.emojiGroup = '';
    UI.emojiSrc = '';
    UI.emojiItems = [];
    UI.emojiGroups = [];
    stopVoicePlay();
    const th = threadOf(cid, true);
    const ta = page.querySelector('#qc-input');
    if (ta) { ta.value = th.draft || ''; autoGrow(ta); }
    updateComposerState();
    updateToolIcons();
    renderChatHeader();
    hydrateMedia(page);
    applyChatBg();
  }
  function closeChat() {
    const page = UI.app.querySelector('#qc-chat-page');
    if (page) {
      page.classList.remove('open');
      page.setAttribute('aria-hidden', 'true');
    }
    saveDraftNow();
    stopVoicePlay();
    endRec(false);
    UI.activeCid = '';
    UI.view = 'tabs';
    UI.quote = null;
    UI.panel = '';
    UI.voiceMode = false;
    saveSoon();
    if (alive()) { renderTabs(); renderPane(); renderTop(); }
  }
  function renderChatHeader() {
    if (!UI.chatEl || !UI.activeCid) return;
    const cid = UI.activeCid;
    const meta = metaOf(cid);
    const th = threadOf(cid, false);
    const nameEl = UI.chatEl.querySelector('.qc-peer-name');
    if (nameEl) nameEl.textContent = contactName(cid);
    const st = UI.chatEl.querySelector('.qc-peer-status');
    if (st) {
      const typing = hasTyping(th);
      let label = presenceText(meta.presence);
      if (typing) label = '对方正在输入…';
      st.textContent = label;
      const pcls = meta.presence === 'online' ? ' on' : meta.presence === 'away' ? ' away' : meta.presence === 'busy' ? ' busy' : meta.presence === 'dnd' ? ' dnd' : ' off';
      st.className = 'qc-peer-status' + (typing ? ' typing' : pcls);
    }
  }
  function escTextWithLinks(text) {
    const raw = String(text || '');
    const parts = raw.split(/(https?:\/\/[^\s]+)/g);
    return parts.map(function (p) {
      if (/^https?:\/\//.test(p)) {
        return '<a href="#" class="qc-link" data-qc="open-url" data-url="' + esc(p) + '">' + esc(p) + '</a>';
      }
      return esc(p).replace(/\n/g, '<br>');
    }).join('');
  }
  function quoteHtml(q, peerName) {
    if (!q || !q.text) return '';
    const who = q.from === 'me' ? '我' : peerName;
    return '<div class="qc-quote-blk">' +
      '<div class="qc-qi-head"><span>' + esc(who) + '</span><i class="qc-qi-arrow">' + IC.quoteUp + '</i></div>' +
      '<div class="qc-qi-text">' + esc(q.text) + '</div>' +
    '</div>';
  }
  function msgInnerHtml(m, cid) {
    const name = contactName(cid);
    if (m.fwdCard) {
      const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(m.fwdCard, m.fwd) : '';
      return '<div class="qc-bubble qc-fwd-card">' + fcHtml + '</div>';
    }
    if (m.kind === 'text') {
      return '<div class="qc-bubble">' + quoteHtml(m.quote, name) + '<span class="qc-bubble-tx">' + escTextWithLinks(m.text) + '</span></div>';
    }
    if (m.kind === 'emoji') {
      if (m.big) return '<div class="qc-bigemoji">' + esc(m.text) + '</div>';
      return '<div class="qc-bubble qc-bubble-emoji">' + quoteHtml(m.quote, name) + '<span class="qc-emoji-tx">' + esc(m.text) + '</span></div>';
    }
    if (m.kind === 'video') {
      const vdur = Number(m.dur) || 0;
      const vdurTxt = vdur > 0 ? Math.floor(vdur / 60) + ':' + ('0' + Math.round(vdur % 60)).slice(-2) : '';
      const vsrc = resolveRef(m.src);
      const vpos = resolveRef(m.poster || '');
      return '<div class="qc-video-box">' +
        '<video controls playsinline preload="metadata"' +
          (vsrc ? ' src="' + esc(vsrc) + '"' : ' data-mref="' + esc(m.src || '') + '"') +
          (vpos ? ' poster="' + esc(vpos) + '"' : (m.poster ? ' data-qc-poster="' + esc(m.poster) + '"' : '')) +
        '></video>' +
        (vdurTxt ? '<span class="qc-video-dur">' + esc(vdurTxt) + '</span>' : '') +
      '</div>';
    }
    if (m.kind === 'image') {
      return '<button type="button" class="qc-img-btn' + (m.sticker ? ' sticker' : '') + '" data-qc="view-img" data-mid="' + esc(m.id) + '" aria-label="查看图片">' +
        imgTag(m.src, 'qc-img', m.text || '图片') + '</button>';
    }
    if (m.kind === 'voice') {
      const w = Math.min(210, 90 + (Number(m.dur) || 1) * 8);
      return '<button type="button" class="qc-bubble qc-voice' + (UI.voicePlay && UI.voicePlay.mid === m.id ? ' playing' : '') + '" data-qc="play-voice" data-mid="' + esc(m.id) + '" style="--vw:' + w + 'px" aria-label="播放语音">' +
        '<span class="qc-vplay"></span>' +
        '<span class="qc-wave"><i></i><i></i><i></i><i></i><i></i></span><b>' + (Number(m.dur) || 1) + '″</b>' +
      '</button>';
    }
    if (m.kind === 'packet') {
      const p = m.packet || {};
      return '<div class="qc-card-wrap">' +
        '<button type="button" class="qc-packet-card' + (p.opened ? ' opened' : '') + '" data-qc="view-card" data-mid="' + esc(m.id) + '">' +
          '<span class="qc-packet-ic">福</span>' +
          '<span class="qc-packet-bless">' + esc(p.bless || '恭喜发财，大吉大利') + '</span>' +
          '<span class="qc-packet-open">' + (p.opened ? '已领' : '開') + '</span>' +
        '</button>' +
        '<span class="qc-card-tag">' + (p.opened ? '已领取' : 'QQ红包') + '</span>' +
      '</div>';
    }
    if (m.kind === 'transfer') {
      const t = m.transfer || {};
      return '<button type="button" class="qc-transfer-card' + (t.accepted ? ' accepted' : '') + '" data-qc="view-card" data-mid="' + esc(m.id) + '">' +
        '<span class="qc-transfer-ic">' + IC.check + '</span>' +
        '<span class="qc-transfer-main"><b>¥' + Q.formatAmount(t.amount) + '</b><em>' + (t.note ? esc(t.note) : '转账') + '</em></span>' +
        '<span class="qc-transfer-foot"><span>转账</span><i>' + (t.accepted ? '已收款' : '待收款') + '</i></span>' +
      '</button>';
    }
    if (m.kind === 'gift') {
      const g = m.gift && typeof m.gift === 'object' ? m.gift : {};
      const name = String(g.name || '').trim() || String(m.text || '').replace(/^\[礼物\]\s*/, '').trim() || '一份礼物';
      const note = String(g.note || g.wish || '').trim();
      const img = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
      const art = img ? imgTag(img, 'qc-qk-gift-img', name) : esc(String(g.emoji || '🎁').trim() || '🎁');
      const fen = Math.max(0, Math.round(Number(g.fen) || 0));
      const tag = '礼物' + (fen > 0 ? ' · ¥' + (fen / 100).toFixed(2) : '');
      const ga = window.YanioGiftCard && typeof window.YanioGiftCard.attr === 'function' ? window.YanioGiftCard.attr(g) : '';
      return '<div class="qc-qk-card qc-qk-gift"' + (ga ? ' data-ygift="' + esc(ga) + '" role="button" tabindex="0"' : '') + '>' +
        '<span class="qc-qk-ic qc-qk-gift-art' + (img ? ' has-img' : '') + '">' + art + '</span>' +
        '<span class="qc-qk-main"><b>' + esc(name) + '</b>' + (note ? '<em>' + esc(note) + '</em>' : '') + '</span>' +
        '<span class="qc-qk-tag">' + esc(tag) + '</span>' +
      '</div>';
    }
    if (m.kind === 'music') {
      if (H && H.chatBox && H.chatBox.music && typeof H.chatBox.music.cardHtml === 'function') {
        return H.chatBox.music.cardHtml(m);
      }
      const mu = m.music && typeof m.music === 'object' ? m.music : {};
      return '<div class="qc-qk-card qc-qk-music">' +
        '<span class="qc-qk-ic">♪</span>' +
        '<span class="qc-qk-main"><b>' + esc(String(mu.title || '').trim() || '分享音乐') + '</b>' +
          (mu.artist ? '<em>' + esc(String(mu.artist)) + '</em>' : '') + '</span>' +
        '<span class="qc-qk-tag">音乐</span>' +
      '</div>';
    }
    if (m.kind === 'wenxin') {
      const wq = m.wenxin && typeof m.wenxin === 'object' ? m.wenxin : {};
      const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      return '<div class="qc-qk-card qc-qk-wenxin" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="qchat" data-wxcid="' + esc(String(cid || '')) + '">' +
        '<span class="qc-qk-top"><span class="qc-qk-ic">?</span><b>问心 · ' + esc(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
        '<span class="qc-qk-q">' + esc(qtext) + '</span>' +
        (opts.length ? '<span class="qc-qk-opts">' + opts.map(function (o, oi) { return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
      '</div>';
    }
    if (m.kind === 'touch') {
      const tc = m.touch && typeof m.touch === 'object' ? m.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      return '<div class="qc-qk-card qc-qk-touch">' +
        '<span class="qc-qk-top"><span class="qc-qk-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></span><b>触碰</b></span>' +
        (acts.length ? '<span class="qc-qk-acts">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</span>' : '') +
        (note ? '<span class="qc-qk-note">「' + esc(note) + '」</span>' : '') +
      '</div>';
    }
    return '';
  }
  /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
  function qcHeartHtml(cid, m) {
    if (POV || !m || m.from !== 'ta' || m.viaPhone || m.recalled) return '';
    const Hrt = window.Y && window.Y.heart;
    if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
    const hr = Hrt.forMessage('qchat', cid, {
      id: m.id, at: m.at, from: m.from, kind: m.kind || 'text',
      text: m.text || m.src || ''
    });
    return hr ? Hrt.html(hr, 'qc-hr') : '';
  }
  const QC_MSG_PAGE = 40;
  function qcMsgStart(msgs) {
    const cid = UI.activeCid;
    if (UI.msgFromCid !== cid) { UI.msgFromCid = cid; UI.msgFrom = null; }
    let s = Math.max(0, msgs.length - QC_MSG_PAGE);
    if (UI.msgFrom != null) s = Math.max(0, Math.min(msgs.length, UI.msgFrom));
    if (msgs.length && s >= msgs.length) s = Math.max(0, msgs.length - QC_MSG_PAGE);
    return s;
  }
  function qcLoadOlder() {
    if (!UI.activeCid || !UI.chatEl || UI.loadingOlder) return;
    const th = threadOf(UI.activeCid, false);
    const msgs = th ? th.msgs : [];
    const cur = qcMsgStart(msgs);
    if (cur <= 0) return;
    UI.loadingOlder = true;
    UI.msgFrom = Math.max(0, cur - QC_MSG_PAGE);
    try { renderChatMessages({ keepMsgScroll: true }); } finally { UI.loadingOlder = false; }
  }
  function qcBindMsgsScroll(box) {
    if (!box || box.getAttribute('data-qc-scroll-bind') === '1') return;
    box.setAttribute('data-qc-scroll-bind', '1');
    box.addEventListener('scroll', function () {
      if (!box.isConnected || !UI.chatEl || !UI.activeCid) return;
      if (box.scrollTop > 72) return;
      const th = threadOf(UI.activeCid, false);
      if (!th || qcMsgStart(th.msgs || []) <= 0) return;
      qcLoadOlder();
    }, { passive: true });
  }
  function renderChatMessages(opts) {
    opts = opts || {};
    if (!UI.chatEl || !UI.activeCid) return;
    const cid = UI.activeCid;
    const box = UI.chatEl.querySelector('#qc-msgs');
    if (!box) return;
    if (UI.selectCtl) { const c = UI.selectCtl; UI.selectCtl = null; c.stop(); }
    const th = threadOf(cid, false);
    const msgs = th ? th.msgs : [];
    const msgStart = qcMsgStart(msgs);
    const prevTop = box.scrollTop;
    const prevH = box.scrollHeight;
    const now = Date.now();
    const seenIds = UI.chatSeenCid === cid && UI.chatSeenIds ? UI.chatSeenIds : null;
    const nextSeen = {};
    const wasNear = box.scrollHeight - box.scrollTop - box.clientHeight < 180;
    const force = !opts.keepMsgScroll && (!!opts.force || wasNear || box.scrollHeight <= box.clientHeight + 4);
    let html = '';
    if (msgStart > 0) html += '<button type="button" class="qc-msgs-more" data-qc="load-more-msgs">上滑加载更早消息</button>';
    let lastAt = 0;
    let lastOwnId = '';
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (!m.recalled && m.from === 'me') { lastOwnId = m.id; break; }
    }
    msgs.forEach(function (m) {
      if (m && m.id) nextSeen[m.id] = 1;
    });
    msgs.slice(msgStart).forEach(function (m) {
      const isNew = !opts.keepMsgScroll && !!(seenIds && m.id && !seenIds[m.id]);
      if (m.id) nextSeen[m.id] = 1;
      if (Q.timeGapNeeded(lastAt, m.at, 5 * 60 * 1000) && m.at) {
        html += '<div class="qc-time">' + esc(fmtChatDivider(m.at, now)) + '</div>';
        lastAt = m.at;
      } else if (m.at > lastAt) {
        lastAt = m.at;
      }
      if (m.recalled) {
        html += '<div class="qc-sys">' + (m.from === 'me' ? '你' : esc(contactName(cid))) + '撤回了一条消息</div>';
        return;
      }
      if (m.from === 'sys') {
        html += '<div class="qc-sys">' + esc(m.text || '') + '</div>';
        return;
      }
      if (m.kind === 'poke') {
        html += '<div class="qc-sys qc-poke-line">' + esc(pokeLineText(m, cid)) + '</div>';
        return;
      }
      const mine = m.from === 'me';
      const ava = mine ? avatarHtml('me', '', 'xs') : avatarHtml('peer', cid, 'xs');
      const avaHit = mine ? ava : '<button type="button" class="qc-ava-hit" data-qc="poke-ava" title="双击戳一戳">' + ava + '</button>';
      const readMark = (mine && DB.prefs.readReceipt && m.read && m.id === lastOwnId) ? '<span class="qc-read">已读</span>' : '';
      const fwdMark = window.Y && Y.util && Y.util.fwdBadgeHtml ? Y.util.fwdBadgeHtml(m) : '';
      const favMark = m.fav ? '<span class="qc-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '';
      const reactBadge = m.react
        ? '<button type="button" class="qc-react-badge' + (m.react.from === 'ta' ? ' from-ta' : '') + '" data-qc="msg-react" data-mid="' + esc(m.id) + '" aria-label="表情回应，点击更换">' +
            (m.react.img ? imgTag(m.react.img, 'qc-react-badge-img', '贴纸') : '<span class="qc-react-badge-em">' + esc(m.react.emoji) + '</span>') +
          '</button>'
        : '';
      const viaMark = (m.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(m, mine ? contactName(cid) : meName(), 'qc-via') : '';
      html += '<div class="qc-msg ' + (mine ? 'me' : 'ta') + ' k-' + esc(m.kind) + (isNew ? ' qc-msg-new' : '') + (m.react ? ' qc-has-react' : '') + '" data-mid="' + esc(m.id) + '">' +
        avaHit +
        '<div class="qc-mcol">' + msgInnerHtml(m, cid) + viaMark + reactBadge + fwdMark + favMark + readMark + qcHeartHtml(cid, m) + '</div>' +
      '</div>';
    });
    if (hasTyping(th)) {
      html += '<div class="qc-msg ta qc-typing-row">' + avatarHtml('peer', cid, 'xs') +
        '<div class="qc-mcol"><div class="qc-bubble qc-typing"><i></i><i></i><i></i></div></div></div>';
    }
    if (!msgs.length && !hasTyping(th)) {
      html += '<div class="qc-chat-empty">' +
        '<span class="qc-chat-empty-ava">' + avatarHtml('peer', cid, 'lg') + '</span>' +
        '<b>还没有消息</b><em>和 ' + esc(contactName(cid)) + ' 打个招呼吧</em></div>';
    }
    box.innerHTML = html;
    UI.chatSeenCid = cid;
    UI.chatSeenIds = nextSeen;
    hydrateMedia(box);
    renderChatHeader();
    if (opts.keepMsgScroll) {
      box.scrollTop = Math.max(0, prevTop + (box.scrollHeight - prevH));
    } else if (force) box.scrollTop = box.scrollHeight;
    qcBindMsgsScroll(box);
  }
  function updateQuoteBar() {
    if (!UI.chatEl) return;
    const bar = UI.chatEl.querySelector('#qc-quote-bar');
    if (!bar) return;
    if (!UI.quote) { bar.hidden = true; bar.querySelector('.qc-quote-tx').textContent = ''; return; }
    bar.hidden = false;
    const who = UI.quote.from === 'me' ? '我' : contactName(UI.activeCid);
    bar.querySelector('.qc-quote-tx').textContent = '回复 ' + who + '：' + UI.quote.text;
  }
  function autoGrow(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    const h = Math.min(96, Math.max(24, ta.scrollHeight));
    ta.style.height = h + 'px';
  }
  function updateComposerState() {
    if (!UI.chatEl) return;
    const ta = UI.chatEl.querySelector('#qc-input');
    const row = UI.chatEl.querySelector('.qc-compose-row');
    const send = UI.chatEl.querySelector('.qc-send-btn');
    const mic = UI.chatEl.querySelector('.qc-mic-btn');
    if (!row || !send) return;
    row.classList.toggle('voice-mode', !!UI.voiceMode);
    if (mic) mic.classList.toggle('on', !!UI.voiceMode);
    const has = !!(ta && ta.value.trim());
    send.hidden = !!UI.voiceMode;
    send.classList.toggle('empty', !has);
  }
  function updateToolIcons() {
    if (!UI.chatEl) return;
    const emojiOpen = UI.panel === 'emoji';
    const em = UI.chatEl.querySelector('[data-qc="emoji-toggle"]');
    if (em) {
      em.innerHTML = emojiOpen ? IC.keyboard : IC.smile;
      em.classList.toggle('active', emojiOpen);
    }
    const pl = UI.chatEl.querySelector('.qc-plus-btn');
    if (pl) {
      pl.innerHTML = UI.panel === 'plus' ? IC.keyboard : IC.plusCircle;
      pl.classList.toggle('active', UI.panel === 'plus');
    }
  }
  const EMOJI_TABS = [
    { k: 'emoji', label: 'emoji' },
    { k: 'kao', label: '颜文字' },
    { k: 'sticker', label: '表情包' }
  ];
  const EMOJI_SRCS = [
    { k: 'preset', label: '系统预设' },
    { k: 'public', label: '公用字卡' },
    { k: 'exclusive', label: '专属字卡' }
  ];
  function renderEmojiPanel() {
    if (!UI.chatEl) return;
    const panel = UI.chatEl.querySelector('#qc-panel-emoji');
    if (!panel) return;
    if (UI.panel !== 'emoji') { panel.hidden = true; panel.innerHTML = ''; return; }
    panel.hidden = false;
    const cid = UI.activeCid || 'ta';
    const tab = (UI.emojiTab === 'kao' || UI.emojiTab === 'sticker' || UI.emojiTab === 'image') ? (UI.emojiTab === 'image' ? 'sticker' : UI.emojiTab) : 'emoji';
    UI.emojiTab = tab;
    const src = (UI.emojiSrc === 'preset' || UI.emojiSrc === 'public' || UI.emojiSrc === 'exclusive') ? UI.emojiSrc : '';
    UI.emojiSrc = src;
    const M = Y.materials;
    function rawPool(path, book) {
      if (!M || !M.pool) return [];
      try { if (M.invalidate) M.invalidate(); return (M.pool(cid, path, book) || []).slice(); } catch (e) { return []; }
    }
    const path = tab === 'emoji' ? 'import.emoji' : tab === 'kao' ? 'import.颜文字' : 'import.表情包';
    const isImg = tab === 'sticker';
    const seen = {};
    const allItems = [];
    function addCard(x, scope) {
      if (!x) return;
      let item;
      if (isImg) {
        const sp = String(x.src || '').trim();
        if (!sp) return;
        const key = 's:' + sp;
        if (seen[key]) return;
        seen[key] = 1;
        item = { kind: 'image', src: sp, text: String(x.text || '表情包'), group: String(x.group || '').trim() || '未分组', scope: scope };
      } else {
        const t = String(x.text || x.title || x.name || '').trim();
        if (!t || /^(data:|mref:|https?:)/i.test(t)) return;
        const key = 't:' + t;
        if (seen[key]) return;
        seen[key] = 1;
        item = { kind: tab === 'emoji' ? 'emoji' : 'text', text: t, group: String(x.group || '').trim() || '未分组', scope: scope };
      }
      allItems.push(item);
    }
    rawPool(path, 'preset').forEach(function (x) { addCard(x, 'preset'); });
    rawPool(path, 'added').forEach(function (x) {
      addCard(x, x && x._scope === 'exclusive' ? 'exclusive' : 'public');
    });
    if (isImg) {
      rawPool('import.图片', 'preset').forEach(function (x) { addCard(x, 'preset'); });
      rawPool('import.图片', 'added').forEach(function (x) {
        addCard(x, x && x._scope === 'exclusive' ? 'exclusive' : 'public');
      });
    }
    const sourceItems = src ? allItems.filter(function (x) { return x.scope === src; }) : allItems.slice();
    const groups = [];
    const gmap = {};
    sourceItems.forEach(function (it) {
      if (!gmap[it.group]) { gmap[it.group] = { name: it.group, count: 0 }; groups.push(gmap[it.group]); }
      gmap[it.group].count++;
    });
    let group = UI.emojiGroup || '';
    if (group && !gmap[group]) group = '';
    UI.emojiGroup = group;
    const items = group ? sourceItems.filter(function (it) { return it.group === group; }) : sourceItems.slice();
    const ordered = [];
    const cls = isImg ? 'sticker' : tab;
    let body = '';
    if (!items.length) {
      const hadAny = src !== '' && allItems.length;
      body = '<div class="qc-panel-empty">' + (hadAny ? '当前来源还没有字卡' : '这一类字卡还没有内容') +
        '<span>' + (hadAny ? '再点一次已选来源可看全部，或去桌面「字卡库」添加' : '去桌面「字卡库」添加后这里会出现') + '</span></div>';
    } else {
      let html = '';
      let idx = 0;
      function cell(it, i) {
        ordered.push(it);
        if (isImg) {
          return '<button type="button" class="qc-eitem qc-eitem-sticker" data-qc="pick-card" data-i="' + i + '" aria-label="' + esc(it.text) + '">' + imgTag(it.src, 'qc-stk-img', it.text) + '</button>';
        }
        if (tab === 'emoji') {
          return '<button type="button" class="qc-eitem qc-eitem-emoji" data-qc="pick-card" data-i="' + i + '">' + esc(it.text) + '</button>';
        }
        return '<button type="button" class="qc-eitem qc-eitem-txt" data-qc="pick-card" data-i="' + i + '">' + esc(it.text) + '</button>';
      }
      if (!group && groups.length > 1) {
        groups.forEach(function (g) {
          html += '<div class="qc-egroup-hd"><b>' + esc(g.name) + '</b><span>' + g.count + '</span></div>';
          items.forEach(function (it) {
            if (it.group !== g.name) return;
            html += cell(it, idx++);
          });
        });
      } else {
        items.forEach(function (it) { html += cell(it, idx++); });
      }
      body = '<div class="qc-emoji-grid ' + cls + '">' + html + '</div>';
    }
    UI.emojiItems = ordered;
    const srcHtml = EMOJI_SRCS.map(function (s) {
      const on = src === s.k;
      return '<button type="button" class="qc-emoji-chip' + (on ? ' on' : '') + '" data-qc="emoji-src" data-src="' + s.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + s.label + '</button>';
    }).join('');
    const groupHtml = groups.map(function (g) {
      return '<button type="button" class="qc-emoji-gchip' + (group === g.name ? ' on' : '') + '" data-qc="emoji-group" data-g="' + esc(g.name) + '">' + esc(g.name) + ' · ' + g.count + '</button>';
    }).join('');
    panel.innerHTML = '<div class="qc-emoji-head">' +
        '<div class="qc-emoji-srcs" role="tablist" aria-label="字卡来源">' + srcHtml + '</div>' +
        '<div class="qc-emoji-groups" role="tablist" aria-label="字卡分组">' + groupHtml + '</div>' +
      '</div>' +
      '<div class="qc-emoji-body">' + body + '</div>' +
      '<div class="qc-emoji-bar"><div class="qc-emoji-tabs">' + EMOJI_TABS.map(function (t) {
        return '<button type="button" class="qc-etab' + (tab === t.k ? ' on' : '') + '" data-qc="emoji-tab" data-tab="' + t.k + '">' + t.label + '</button>';
      }).join('') + '</div>' +
      '<button type="button" class="qc-panel-done" data-qc="panel-close">完成</button></div>';
    hydrateMedia(panel);
  }
  function renderPlusPanel() {
    if (!UI.chatEl) return;
    const panel = UI.chatEl.querySelector('#qc-panel-plus');
    if (!panel) return;
    if (UI.panel !== 'plus') { panel.hidden = true; panel.innerHTML = ''; return; }
    panel.hidden = false;
    const allItems = [
      { act: 'transfer', label: '转账', ic: IC.plusTransfer },
      { act: 'poke', label: '拍一拍', ic: IC.plusPoke },
      { act: 'gift', label: '礼物', ic: IC.plusGift },
      { act: 'music', label: '音乐', ic: IC.plusMusic },
      { act: 'fav', label: '收藏', ic: IC.star },
      { act: 'snow', label: '雪迹', ic: IC.plusSnow },
      { act: 'wenxin', label: '问心', ic: IC.plusWenxin },
      { act: 'touch', label: '触碰', ic: IC.plusTouch }
    ];
    const items = POV ? allItems.filter(function (it) { return it.act === 'transfer' || it.act === 'poke'; }) : allItems;
    panel.innerHTML = '<div class="qc-plus-grid">' + items.map(function (it) {
      return '<button type="button" class="qc-plus-item" data-qc="plus-item" data-act="' + it.act + '">' +
        '<span class="qc-plus-ic">' + it.ic + '</span><em>' + it.label + '</em></button>';
    }).join('') + '</div>';
  }
  function syncPanels() {
    renderEmojiPanel();
    renderPlusPanel();
    updateToolIcons();
    if (UI.chatEl) {
      const comp = UI.chatEl.querySelector('.qc-compose');
      if (comp) comp.classList.toggle('panel-open', !!UI.panel);
    }
  }
  function closePanels() {
    if (!UI.panel) return;
    UI.panel = '';
    syncPanels();
  }
  function setPanel(name) {
    UI.panel = name;
    if (UI.chatEl) {
      const ta = UI.chatEl.querySelector('#qc-input');
      if (ta) { try { ta.blur(); } catch (e) {} }
    }
    syncPanels();
  }

  /* ---------------- 发送 ---------------- */
  function sendPayload(payload, replyText, opts) {
    const cid = UI.activeCid;
    if (!cid || !contactExists(cid)) return null;
    const th = threadOf(cid, true);
    const msg = appendMsg(cid, Object.assign({ from: 'me', at: Date.now() }, payload));
    if (!msg) return null;
    th.draft = '';
    th.updatedAt = msg.at;
    if (UI.quote && (msg.kind === 'text' || msg.kind === 'emoji')) msg.quote = { from: UI.quote.from, text: UI.quote.text };
    UI.quote = null;
    updateQuoteBar();
    saveSoon();
    if (!POV && msg.from === 'me') {
      try {
        if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('qchat', msg, th.msgs.slice(), cid);
      } catch (e) {}
    }
    ensureAudio();
    renderChatMessages({ force: true });
    renderPane();
    updateNavBadge();
    if (replyText !== null && replyText !== undefined && DB.prefs.autoReply) {
      scheduleReply(cid, replyText, opts || {});
    }
    return msg;
  }
  function sendText() {
    if (!UI.activeCid || !UI.chatEl) return;
    if (UI.voiceMode) return;
    const ta = UI.chatEl.querySelector('#qc-input');
    const text = String(ta ? ta.value : '').trim();
    if (!text) return;
    if (ta) { ta.value = ''; autoGrow(ta); }
    sendPayload({ kind: 'text', text: text }, text, { quoteText: text });
    updateComposerState();
    saveNow();
  }
  function sendEmoji(text) {
    text = String(text || '').trim();
    if (!text) return;
    sendPayload({ kind: 'emoji', text: text, big: Q.isEmojiOnly(text) ? 1 : 0 }, '', {});
    saveSoon();
  }
  function sendSticker(src, text) {
    if (!src) return;
    sendPayload({ kind: 'image', src: src, text: text || '表情包', sticker: 1 }, '', {});
    saveSoon();
  }
  function sendVoice(sec, audio) {
    const cid = UI.activeCid;
    if (!cid) return false;
    audio = String(audio || '').trim();
    if (!audio) return false;
    sendPayload({ kind: 'voice', dur: Math.max(1, Math.min(60, Math.round(sec))), audio: audio, text: '语音' }, '', {});
    saveSoon();
    return true;
  }
  function sendCardText(text) {
    text = String(text || '').trim();
    if (!text) return;
    sendPayload({ kind: 'text', text: text }, text, { quoteText: text });
    saveSoon();
  }
  function sendPoke(cid, from) {
    if (!cid || !contactExists(cid)) return;
    const th = threadOf(cid, true);
    const act = pickPokeAction(cid);
    const now = Date.now();
    if (from === 'me') {
      appendMsg(cid, { from: 'me', kind: 'poke', text: act, at: now });
      saveSoon();
      if (UI.activeCid === cid) { renderChatMessages({ force: true }); }
      renderPane();
      if (DB.prefs.autoReply && chatPermCan('reply', 'qchat', cid) && Q.planPokeBack(Math.random, 58)) schedulePokeBack(cid);
    } else {
      appendMsg(cid, { from: 'ta', kind: 'poke', text: act, at: now });
      markMyRead(cid, th);
      if (!activeChatVisible(cid)) th.unread = Math.min(999, (th.unread || 0) + 1);
      saveSoon();
      if (UI.activeCid === cid) renderChatMessages({});
      renderPane();
      updateNavBadge();
      playBlip();
    }
  }
  function sendPacket(amountCents, bless) {
    const cid = UI.activeCid;
    if (!cid) return;
    const amount = Math.max(1, Math.min(20000000, Math.round(Number(amountCents) || 0)));
    const msg = sendPayload({ kind: 'packet', packet: { amount: amount, bless: bless || '恭喜发财，大吉大利', opened: false, openedAt: 0 } }, null, {});
    if (msg && DB.prefs.autoReply) schedulePacketOpen(cid, msg.id);
    saveNow();
  }
  function sendTransfer(amountCents, note) {
    const cid = UI.activeCid;
    if (!cid) return;
    const amount = Math.max(1, Math.min(20000000, Math.round(Number(amountCents) || 0)));
    const msg = sendPayload({ kind: 'transfer', transfer: { amount: amount, note: String(note || '').slice(0, 40), accepted: false, acceptedAt: 0 } }, null, {});
    if (msg && DB.prefs.autoReply) scheduleTransferAccept(cid, msg.id);
    saveNow();
  }

  /* ---------------- 语音播放 ---------------- */
  function stopVoicePlay() {
    const st = UI.voicePlay;
    UI.voicePlay = null;
    if (st) {
      if (st.timer) clearTimeout(st.timer);
      if (st.audio) { try { st.audio.pause(); } catch (e) {} }
    }
    if (UI.chatEl) {
      Array.prototype.forEach.call(UI.chatEl.querySelectorAll('.qc-voice.playing'), function (el) { el.classList.remove('playing'); });
    }
  }
  function toggleVoicePlay(mid) {
    if (!UI.activeCid || !mid) return;
    if (UI.voicePlay && UI.voicePlay.mid === mid) { stopVoicePlay(); return; }
    const th = threadOf(UI.activeCid, false);
    const m = findMsg(th, mid);
    if (!m || m.kind !== 'voice') return;
    stopVoicePlay();
    const sec = Math.max(1, Number(m.dur) || 1);
    const state = { mid: mid, timer: 0, audio: null };
    UI.voicePlay = state;
    if (UI.chatEl) {
      const btn = UI.chatEl.querySelector('.qc-voice[data-mid="' + cssEsc(mid) + '"]');
      if (btn) btn.classList.add('playing');
    }
    const finish = function () { if (UI.voicePlay === state) stopVoicePlay(); };
    const simulate = function () {
      state.timer = setTimeout(finish, Math.min(60, sec) * 1000);
    };
    if (m.audio) {
      mediaSrcAsync(m.audio).then(function (src) {
        if (UI.voicePlay !== state) return;
        if (!src) { simulate(); return; }
        try {
          const audio = new Audio(src);
          state.audio = audio;
          audio.onended = finish;
          audio.onerror = function () { if (UI.voicePlay === state) { state.audio = null; simulate(); } };
          const pr = audio.play();
          if (pr && pr.catch) pr.catch(function () { if (UI.voicePlay === state) { state.audio = null; simulate(); } });
        } catch (e) { simulate(); }
      });
    } else {
      simulate();
    }
  }
  function cssEsc(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  /* ---------------- 按住说话：真实录音（MediaRecorder） ---------------- */
  function recBlobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function recPickAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function recStopStream(stream) {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
  }
  function recMicErrorText(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
      return '麦克风权限被拒绝，请在浏览器允许麦克风后重试';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return '没有找到可用的麦克风';
    if (name === 'NotReadableError' || name === 'TrackStartError')
      return '麦克风被其它应用占用，请稍后再试';
    return '无法打开麦克风，请检查浏览器权限';
  }
  function recSupportError() {
    if (window.isSecureContext === false) return '当前页面不是安全连接，无法录音（请用 HTTPS 或 localhost 打开）';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined')
      return '这个浏览器不支持录音';
    return '';
  }
  function updateRecTime() {
    const rec = UI.recording;
    if (!rec || !UI.chatEl) return;
    const sec = rec.recStartAt ? Math.min(60, Math.max(0, (Date.now() - rec.recStartAt) / 1000)) : 0;
    const t = UI.chatEl.querySelector('.qc-rec-time');
    if (t) t.textContent = sec.toFixed(1) + 's';
    if (sec >= 60) endRec(true);
  }
  function startRec(e) {
    if (!UI.activeCid || !UI.chatEl || UI.recording) return;
    if (e && e.button != null && e.button !== 0) return;
    try { e.preventDefault(); } catch (err) {}
    const bad = recSupportError();
    if (bad) { toast(bad); return; }
    const mask = UI.chatEl.querySelector('#qc-record-mask');
    const hold = UI.chatEl.querySelector('.qc-hold-btn');
    if (mask) { mask.hidden = false; mask.classList.remove('cancel'); }
    if (hold) hold.classList.add('holding');
    const txt = mask && mask.querySelector('.qc-rec-txt');
    if (txt) txt.textContent = '正在准备…';
    const rec = {
      cid: UI.activeCid,
      startedAt: Date.now(), recStartAt: 0,
      startY: e ? Number(e.clientY) || 0 : 0, cancel: false,
      stream: null, recorder: null, chunks: [], txt: txt
    };
    UI.recording = rec;
    updateRecTime();
    if (UI.recTimer) clearInterval(UI.recTimer);
    UI.recTimer = setInterval(updateRecTime, 100);
    ensureAudio();
    UI.suppressClickUntil = Date.now() + 400;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (UI.recording !== rec) { recStopStream(stream); return; }
      rec.stream = stream;
      if (rec.cancel) { endRec(false); return; }
      try {
        const mime = recPickAudioMime();
        const recorder = mime
          ? new window.MediaRecorder(stream, { mimeType: mime })
          : new window.MediaRecorder(stream);
        recorder.ondataavailable = function (ev) {
          if (ev.data && ev.data.size) rec.chunks.push(ev.data);
        };
        recorder.start();
        rec.recorder = recorder;
        rec.recStartAt = Date.now();
        if (rec.txt) rec.txt.textContent = rec.cancel ? '松开取消' : '松开发送';
      } catch (err) {
        endRec(false);
        toast('录音没有启动成功，请重试');
      }
    }, function (err) {
      if (UI.recording !== rec) return;
      endRec(false);
      toast(recMicErrorText(err));
    });
  }
  function endRec(commit) {
    const rec = UI.recording;
    if (!rec) return;
    UI.recording = null;
    if (UI.recTimer) { clearInterval(UI.recTimer); UI.recTimer = 0; }
    const mask = UI.chatEl && UI.chatEl.querySelector('#qc-record-mask');
    const hold = UI.chatEl && UI.chatEl.querySelector('.qc-hold-btn');
    if (mask) mask.hidden = true;
    if (hold) hold.classList.remove('holding');
    const dur = rec.recStartAt ? (Date.now() - rec.recStartAt) / 1000 : 0;
    const active = rec.recorder && rec.recorder.state !== 'inactive' ? rec.recorder : null;
    const cancel = !commit || rec.cancel;
    if (cancel || dur < 0.35 || !active) {
      if (active) { try { active.onstop = null; active.stop(); } catch (e) {} }
      recStopStream(rec.stream);
      if (!cancel && !active) toast('正在打开麦克风，请按住说话再松开');
      else if (!cancel && dur < 0.35) toast('按住说话，松开发送');
      return;
    }
    const sec = Math.max(1, Math.min(60, Math.round(dur)));
    const cid = rec.cid;
    UI.suppressClickUntil = Date.now() + 350;
    const stopped = new Promise(function (resolve) {
      active.onstop = function () {
        const chunks = rec.chunks.slice();
        const mime = active.mimeType || 'audio/webm';
        recStopStream(rec.stream);
        resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      };
      try { active.stop(); } catch (e) { recStopStream(rec.stream); resolve(null); }
    });
    stopped.then(function (blob) {
      if (!blob || !blob.size) { toast('没录到声音，请重试'); return; }
      return recBlobToDataURL(blob).then(function (data) {
        if (!data) { toast('语音保存失败，请重试'); return; }
        const ref = holdMedia(data, 'chat');
        if (!ref) { toast('语音保存失败，请重试'); return; }
        if (!alive() || UI.activeCid !== cid) return;
        sendVoice(sec, ref);
      });
    });
  }

  /* ---------------- 抽屉 ---------------- */
  function renderDrawer() {
    if (!UI.app) return;
    const layer = UI.app.querySelector('#qc-drawer-layer');
    if (!layer) return;
    if (!UI.drawer) {
      layer.hidden = true;
      layer.innerHTML = '';
      return;
    }
    const prevBody = layer.querySelector('.qc-dr-body');
    const prevScroll = prevBody ? prevBody.scrollTop : 0;
    const wasOpen = !layer.hidden;
    layer.hidden = false;
    const meta = metaOf('__me__');
    const meProfile = Q.normProfile(DB.profile, 'me');
    const p = DB.prefs;
    function switchRow(key, label, desc, on) {
      return '<button type="button" class="qc-dr-row qc-dr-set" data-qc="set-toggle" data-key="' + key + '">' +
        '<span class="qc-dr-lab"><b>' + label + '</b><em>' + desc + '</em></span>' +
        '<i class="qc-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"></i>' +
      '</button>';
    }
    const html = '<div class="qc-drawer-mask" data-qc="drawer-close"></div>' +
      '<aside class="qc-drawer" role="dialog" aria-label="我的资料与设置">' +
        '<div class="qc-dr-head">' +
          '<div class="qc-dr-topbar"><span>我的资料</span><button type="button" class="qc-dr-x" data-qc="drawer-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-dr-profile">' + avatarHtml('me', '', 'xl') +
            '<div class="qc-dr-info">' +
              '<b>' + esc(meName()) + '</b>' +
              '<span class="qc-dr-qq">QQ号 ' + esc(meProfile.qq) + '</span>' +
            '</div>' +
          '</div>' +
          '<em class="qc-dr-sign">' + esc(meProfile.sign || '') + '</em>' +
        '</div>' +
        '<div class="qc-dr-body">' +
          '<div class="qc-dr-menu">' +
            '<button type="button" class="qc-dr-row" data-qc="drawer-edit"><span class="qc-dr-dot blue">' + IC.edit + '</span><span>编辑资料</span><i class="qc-dr-arrow">' + IC.chevron + '</i></button>' +
            '<button type="button" class="qc-dr-row" data-qc="drawer-look"><span class="qc-dr-dot">' + IC.shirt + '</span><span>装扮</span><i class="qc-dr-arrow">' + IC.chevron + '</i></button>' +
          '</div>' +
          '<div class="qc-dr-sec">聊天设置</div>' +
          '<div class="qc-dr-menu">' +
            switchRow('autoReply', '自动回复', '好友收到消息后按字卡库回你', p.autoReply) +
            '<button type="button" class="qc-dr-row qc-dr-set" data-qc="pace-tip"><span class="qc-dr-lab"><b>回复节奏</b><em>等待与一轮条数在桌面「回复设置 → 回复」里调</em></span><span class="qc-dr-val">' + esc(replyPaceLabel()) + ' ›</span></button>' +
            switchRow('readReceipt', '显示已读', '对方看过消息后显示「已读」', p.readReceipt) +
            switchRow('enterSend', '回车发送', '按 Enter 直接发送，Shift+Enter 换行', p.enterSend) +
            switchRow('sound', '消息提示音', '收到新消息时播放 QQ 提示音', p.sound) +
          '</div>' +
          '<div class="qc-dr-sec">数据</div>' +
          '<div class="qc-dr-menu">' +
            '<button type="button" class="qc-dr-row danger" data-qc="clear-all"><span>清空聊天记录</span></button>' +
            '<button type="button" class="qc-dr-row" data-qc="reset-prefs"><span>恢复默认设置</span></button>' +
          '</div>' +
          '<div class="qc-dr-about">qchat · 原生 QQ 风格聊天<br>好友来自联系人，聊天与设置仅保存在本机</div>' +
        '</div>' +
      '</aside>';
    layer.innerHTML = html;
    hydrateMedia(layer);
    const body = layer.querySelector('.qc-dr-body');
    if (body) body.scrollTop = wasOpen ? prevScroll : 0;
  }
  function openDrawer() {
    UI.drawer = true;
    renderDrawer();
  }
  function closeDrawer() {
    if (!UI.drawer) return;
    UI.drawer = false;
    renderDrawer();
  }

  /* ---------------- 弹层 / 对话框 ---------------- */
  function closeSheet() {
    if (!UI.sheet) return;
    const back = UI.sheet.back && UI.sheet.back.type ? UI.sheet.back : null;
    UI.sheet = back;
    UI.suppressClickUntil = 0;
    renderLayer();
  }
  function openSheet(type, data) {
    if (type === 'msg-menu') UI.msgMenuMore = false;
    UI.sheet = Object.assign({ type: type }, data || {});
    renderLayer();
  }
  function sheetAction(label, qc, attrs, cls) {
    return '<button type="button" class="qc-sheet-item' + (cls ? ' ' + cls : '') + '" data-qc="' + qc + '"' + (attrs || '') + '>' + label + '</button>';
  }
  function sheetWrap(title, items) {
    return '<div class="qc-mask" data-qc="sheet-close"></div>' +
      '<div class="qc-sheet" role="dialog">' +
        (title ? '<div class="qc-sheet-title">' + esc(title) + '</div>' : '') +
        '<div class="qc-sheet-list">' + items + '</div>' +
        '<div class="qc-sheet-gap"></div>' +
        '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">取消</button>' +
      '</div>';
  }
  function applyReact(mid, key) {
    if (!key || (key.indexOf('e:') !== 0 && key.indexOf('i:') !== 0)) return;
    const th = threadOf(UI.activeCid, false);
    const m = findMsg(th, mid);
    if (!m) return;
    const cur = reactKey(m.react);
    if (cur === key) {
      delete m.react;
      toast('已取消贴表情');
    } else {
      const r = { from: 'me', at: Date.now() };
      if (key.indexOf('i:') === 0) r.img = key.slice(2);
      else r.emoji = key.slice(2);
      if (!r.img && !r.emoji) return;
      m.react = r;
      pushReactRecent(key);
      toast('已贴上表情');
    }
    saveNow();
    closeSheet();
    renderChatMessages({});
    renderPane();
  }
  function sheetStkCats() {
    const cid = UI.activeCid || 'ta';
    const M = window.Y && window.Y.materials;
    const out = { sticker: [], image: [], emoji: [], kao: [] };
    if (!M || typeof M.pool !== 'function') return out;
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    const pool = function (path) {
      try { return M.pool(cid, path) || []; } catch (e) { return []; }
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
  function sheetStkPickerHtml(mode) {
    const isComment = mode === 'comment';
    const tabs = isComment
      ? [{ k: 'emoji', label: 'emoji' }, { k: 'kao', label: '颜文字' }]
      : [{ k: 'sticker', label: '表情包' }, { k: 'emoji', label: 'emoji' }, { k: 'kao', label: '颜文字' }, { k: 'image', label: '图片' }];
    let tab = isComment ? UI.commentPickerTab : UI.postPickerTab;
    if (!tabs.some(function (t) { return t.k === tab; })) tab = isComment ? 'emoji' : 'sticker';
    if (isComment) UI.commentPickerTab = tab; else UI.postPickerTab = tab;
    const cats = sheetStkCats();
    const items = cats[tab] || [];
    if (!UI.sheetStkFlat || typeof UI.sheetStkFlat !== 'object') UI.sheetStkFlat = {};
    UI.sheetStkFlat[mode] = items;
    const tabHtml = tabs.map(function (t) {
      const on = t.k === tab;
      const n = (cats[t.k] || []).length;
      return '<button type="button" class="qc-sheet-stk-tab' + (on ? ' on' : '') + '" data-qc="sheet-stk-tab" data-mode="' + mode + '" data-tab="' + t.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        esc(t.label) + (n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('');
    let body = '';
    if (!items.length) {
      const name = tab === 'sticker' ? '表情包' : (tab === 'image' ? '图片' : (tab === 'emoji' ? 'emoji' : '颜文字'));
      body = '<div class="qc-sheet-stk-empty"><b>还没有' + name + '</b><span>去桌面「字卡库 → 自行添加字卡」选「' + name + '」添加，这里就会出现。</span></div>';
    } else {
      body = '<div class="qc-sheet-stk-grid' + (tab === 'sticker' || tab === 'image' ? ' is-img' : (tab === 'kao' ? ' is-kao' : ' is-text')) + '">' +
        items.map(function (it, i) {
          if (it.src) {
            return '<button type="button" class="qc-sheet-stk-cell is-img" data-qc="sheet-stk-pick" data-mode="' + mode + '" data-i="' + i + '" aria-label="插入' + esc(it.text || '表情包') + '">' +
              (imgTag(it.src, 'qc-sheet-stk-img', it.text || '表情包') || '') + '</button>';
          }
          const txt = String(it.text || '');
          const cls = tab === 'kao' ? ' is-kao' : (txt.length > 2 ? ' is-small' : '');
          return '<button type="button" class="qc-sheet-stk-cell is-text' + cls + '" data-qc="sheet-stk-pick" data-mode="' + mode + '" data-i="' + i + '" aria-label="插入' + esc(txt.slice(0, 24)) + '">' + esc(txt) + '</button>';
        }).join('') + '</div>';
    }
    return '<div class="qc-sheet-stk" data-mode="' + mode + '">' +
      '<div class="qc-sheet-stk-tabs" role="tablist" aria-label="表情分类">' + tabHtml + '</div>' +
      '<div class="qc-sheet-stk-body">' + body + '</div>' +
    '</div>';
  }
  function renderLayer() {
    if (!UI.app) return;
    const layer = UI.app.querySelector('#qc-layer');
    if (!layer) return;
    const sh = UI.sheet;
    if (!sh) {
      layer.hidden = true;
      layer.innerHTML = '';
      layer.className = 'qc-layer';
      return;
    }
    layer.hidden = false;
    let mode = 'sheet-mode';
    let html = '';
    const cid = sh.cid || UI.activeCid;
    if (sh.type === 'top-menu') {
      mode = 'sheet-mode';
      html = sheetWrap('', [
        sheetAction('发起聊天', 'menu-go-contacts'),
        sheetAction('编辑我的资料', 'menu-edit-profile'),
        sheetAction('个人装扮', 'menu-look'),
        sheetAction('个人设置', 'menu-open-drawer')
      ].join(''));
    } else if (sh.type === 'thread-menu') {
      mode = 'sheet-mode';
      const c = cid;
      html = sheetWrap(contactName(c), [
        sheetAction(pinnedOn(c) ? '取消置顶' : '置顶聊天', 'thread-pin', ' data-cid="' + esc(c) + '"'),
        sheetAction(mutedOn(c) ? '取消消息免打扰' : '消息免打扰', 'thread-mute', ' data-cid="' + esc(c) + '"'),
        sheetAction('标为已读', 'thread-read', ' data-cid="' + esc(c) + '"'),
        sheetAction('删除会话', 'thread-delete', ' data-cid="' + esc(c) + '"', 'danger')
      ].join(''));
    } else if (sh.type === 'chat-menu') {
      mode = 'sheet-mode';
      const c = UI.activeCid;
      html = sheetWrap(contactName(c), [
        sheetAction('视频通话', 'chat-call-video'),
        sheetAction('语音通话', 'chat-call'),
        sheetAction('挂机通话（只挂小框）', 'chat-call-hang'),
        sheetAction('查看资料', 'chat-info'),
        sheetAction('修改账号昵称和头像', 'chat-edit-peer'),
        sheetAction(specialOn(c) ? '取消特别关心' : '设为特别关心', 'chat-special'),
        sheetAction(pinnedOn(c) ? '取消置顶' : '置顶会话', 'chat-pin'),
        sheetAction(mutedOn(c) ? '取消消息免打扰' : '消息免打扰', 'chat-mute'),
        sheetAction('聊天背景', 'chat-bg-open'),
        sheetAction('清空聊天记录', 'chat-clear', '', 'danger')
      ].join(''));
    } else if (sh.type === 'zone-look') {
      mode = 'sheet-mode';
      const look = DB.look;
      const myPosts = DB.zonePosts || [];
      const likeTotal = myPosts.reduce(function (sum, p) { return sum + (Number(p && p.likes) || 0); }, 0);
      const noticeList = zoneNoticesList();
      const noticeUnread = Q && typeof Q.zoneNoticeUnread === 'function' ? Q.zoneNoticeUnread(noticeList, DB.zoneReadAt) : 0;
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-look-sheet qc-zsheet" role="dialog" aria-label="空间设置">' +
          '<div class="qc-look-head qc-zs-head">' +
            '<div class="qc-zs-title"><span class="qc-zs-titleic">' + IC.gear + '</span><div class="qc-zs-titletx"><b>空间设置</b><em>' + esc(meName()) + '的空间</em></div></div>' +
            '<button type="button" class="qc-look-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
          '</div>' +
          '<div class="qc-look-body">' +
            '<div class="qc-zset-card">' +
              '<span class="qc-zset-ava">' + avatarHtml('me', '', 'lg') + '</span>' +
              '<div class="qc-zset-tx"><b>' + esc(meName()) + '</b>' +
                '<em>' + myPosts.length + ' 条说说 · ' + likeTotal + ' 个赞 · ' + noticeList.length + ' 条互动</em></div>' +
            '</div>' +
            '<section class="qc-look-sec">' +
              '<h4>消息提醒</h4>' +
              '<button type="button" class="qc-zset-row" data-qc="zone-notice">' +
                '<span class="qc-zset-rowic">' + IC.bell + '</span>' +
                '<span class="qc-zset-rowmain"><b>赞与评论提醒</b><em>' +
                  (noticeUnread ? '有 ' + noticeUnread + ' 条新互动等你查看' : '好友赞了或评论了你的说说会提醒你') +
                '</em></span>' +
                (noticeUnread ? '<i class="qc-zset-badge">' + (noticeUnread > 99 ? '99+' : noticeUnread) + '</i>' : '<i class="qc-zset-farrow">' + IC.chevron + '</i>') +
              '</button>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>空间背景</h4>' +
              '<div class="qc-look-bgprev">' + (look.zoneBg ? imgTag(look.zoneBg, 'qc-look-bgimg', '空间背景') : '<em>默认纯色浅灰</em>') + '</div>' +
              '<p class="qc-look-hint">默认是纯色浅灰背景；也可以上传任意图片作为「我的空间」的背景。</p>' +
              '<div class="qc-look-rowbtns">' +
                '<button type="button" class="qc-look-btn" data-qc="zone-bg-upload">上传背景图片</button>' +
                (look.zoneBg ? '<button type="button" class="qc-look-btn ghost" data-qc="zone-bg-clear">恢复默认背景</button>' : '') +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>更多装扮</h4>' +
              '<p class="qc-look-hint">底部栏图标、气泡、聊天背景与主题配色在个人装扮里设置。</p>' +
              '<button type="button" class="qc-look-btn" data-qc="zone-open-look">打开个人装扮</button>' +
            '</section>' +
          '</div>' +
        '</div>';
    } else if (sh.type === 'zone-notice') {
      mode = 'sheet-mode';
      const now = Date.now();
      const readAt = Number(DB.zoneReadAt) || 0;
      const list = zoneNoticesList().slice(0, 80);
      const unread = Q && typeof Q.zoneNoticeUnread === 'function' ? Q.zoneNoticeUnread(list, readAt) : 0;
      const rows = list.length
        ? list.map(function (n) { return zoneNoticeRowHtml(n, now, readAt); }).join('')
        : '<div class="qc-zn-empty"><span class="qc-zn-empty-ic">' + IC.bell + '</span><b>还没有消息提醒</b><em>好友赞了或评论了你的说说，会出现在这里</em></div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-look-sheet qc-zsheet qc-zn-sheet" role="dialog" aria-label="消息提醒">' +
          '<div class="qc-look-head qc-zs-head">' +
            '<div class="qc-zs-title"><span class="qc-zs-titleic">' + IC.bell + '</span><div class="qc-zs-titletx"><b>消息提醒</b><em>' +
              (unread ? unread + ' 条未读互动' : (list.length ? '共 ' + list.length + ' 条互动 · 已全部读完' : '空间里的赞与评论')) +
            '</em></div></div>' +
            '<div class="qc-zs-headacts">' +
              (unread ? '<button type="button" class="qc-zs-readall" data-qc="zone-notice-read">' + IC.check + '全部已读</button>' : '') +
              '<button type="button" class="qc-look-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="qc-look-body qc-zs-body">' + rows + '</div>' +
        '</div>';
    } else if (sh.type === 'zone-love') {
      mode = 'sheet-mode';
      const now = Date.now();
      const all = zoneNoticesList();
      const byCid = {};
      all.forEach(function (n) {
        if (!n || !n.cid) return;
        const r = byCid[n.cid] || (byCid[n.cid] = { cid: n.cid, likes: 0, comments: 0, last: null });
        if (n.type === 'comment') r.comments++; else r.likes++;
        if (!r.last || (Number(n.at) || 0) > (Number(r.last.at) || 0)) r.last = n;
      });
      const friends = Object.keys(byCid).map(function (k) { return byCid[k]; }).sort(function (a, b) {
        return ((b.last && Number(b.last.at)) || 0) - ((a.last && Number(a.last.at)) || 0);
      });
      const likesTotal = (DB.zonePosts || []).reduce(function (sum, p) { return sum + (Number(p && p.likes) || 0); }, 0);
      let cmtTotal = 0;
      const postSet = {};
      (DB.zonePosts || []).forEach(function (p) { if (p && p.id) postSet[p.id] = 1; });
      Object.keys(DB.zoneComments || {}).forEach(function (pid) {
        if (!postSet[pid]) return;
        (DB.zoneComments[pid] || []).forEach(function (c) { if (c && c.cid !== 'me' && contactExists(c.cid)) cmtTotal++; });
      });
      const rows = friends.length ? friends.map(function (r) {
        const n = r.last || {};
        const desc = r.comments && r.likes
          ? '赞了 ' + r.likes + ' 次 · 评论 ' + r.comments + ' 条'
          : (r.comments ? '评论了 ' + r.comments + ' 条说说' : '赞了 ' + r.likes + ' 条说说');
        return '<button type="button" class="qc-zl-row" data-qc="zone-notice-jump" data-pid="' + esc(n.pid || '') + '" data-at="' + (Number(n.at) || 0) + '">' +
          '<span class="qc-zl-ava">' + avatarHtml('peer', r.cid, 'md') + '</span>' +
          '<span class="qc-zl-main">' +
            '<span class="qc-zl-top"><b>' + esc(contactName(r.cid)) + '</b>' +
              (specialOn(r.cid) ? '<i class="qc-zl-tag">特别关心</i>' : '') +
              '<em>' + esc(Q.fmtZoneTime(n.at, now)) + '</em></span>' +
            '<span class="qc-zl-desc">' + esc(desc) + (n.type === 'comment' && n.text ? ' · “' + esc(n.text) + '”' : '') + '</span>' +
            '<span class="qc-zl-post">' + esc(n.excerpt || '') + '</span>' +
          '</span>' +
          '<i class="qc-zl-farrow">' + IC.chevron + '</i>' +
        '</button>';
      }).join('') : '<div class="qc-zl-empty"><span class="qc-zl-empty-ic">' + IC.loveHeart + '</span><b>还没有好友来互动</b><em>多发几条说说，让关心你的人看见</em></div>';
      const unreadCount = zoneNoticeUnread();
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-look-sheet qc-zsheet qc-zl-sheet" role="dialog" aria-label="空友爱看">' +
          '<div class="qc-look-head qc-zs-head">' +
            '<div class="qc-zs-title"><span class="qc-zs-titleic love">' + IC.loveHeart + '</span><div class="qc-zs-titletx"><b>空友爱看</b><em>看看谁在关注你的空间</em></div></div>' +
            '<button type="button" class="qc-look-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
          '</div>' +
          '<div class="qc-look-body qc-zs-body">' +
            '<div class="qc-zl-stats">' +
              '<div><b>' + (DB.zonePosts || []).length + '</b><em>说说</em></div><i></i>' +
              '<div><b>' + likesTotal + '</b><em>获赞</em></div><i></i>' +
              '<div><b>' + cmtTotal + '</b><em>评论</em></div><i></i>' +
              '<div><b>' + friends.length + '</b><em>好友来过</em></div>' +
            '</div>' +
            '<div class="qc-zl-list">' + rows + '</div>' +
            (all.length ? '<button type="button" class="qc-zl-more" data-qc="zone-notice">查看全部消息提醒' +
              (unreadCount ? ' · ' + unreadCount + ' 条未读' : '') + IC.chevron + '</button>' : '') +
          '</div>' +
        '</div>';
    } else if (sh.type === 'settings') {    } else if (sh.type === 'settings') {
      mode = 'dialog-mode';
      const p = DB.prefs;
      function srow(key, label, desc) {
        const on = !!p[key];
        return '<button type="button" class="qc-me-row" data-qc="set-toggle" data-key="' + key + '">' +
          '<span class="qc-me-lab"><b>' + label + '</b><em>' + desc + '</em></span>' +
          '<i class="qc-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"></i>' +
        '</button>';
      }
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-settings-dlg" role="dialog" aria-label="聊天设置">' +
          '<div class="qc-dlg-head"><b>聊天设置</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-settings-list">' +
            srow('autoReply', '自动回复', '好友收到消息后按字卡库回你') +
            '<button type="button" class="qc-me-row" data-qc="pace-tip"><span class="qc-me-lab"><b>回复节奏</b><em>等待与一轮条数在桌面「回复设置 → 回复」里调</em></span><span class="qc-me-val">' + esc(replyPaceLabel()) + ' ›</span></button>' +
            srow('readReceipt', '显示已读', '对方看过消息后显示「已读」') +
            srow('enterSend', '回车发送', '按 Enter 直接发送，Shift+Enter 换行') +
            srow('sound', '消息提示音', '收到新消息时播放提示音') +
            '<button type="button" class="qc-me-row danger" data-qc="clear-all"><span>清空聊天记录</span></button>' +
            '<button type="button" class="qc-me-row" data-qc="reset-prefs"><span>恢复默认设置</span></button>' +
          '</div>' +
          '<button type="button" class="qc-dlg-primary" data-qc="sheet-close">完成</button>' +
        '</div>';
    } else if (sh.type === 'look') {
      mode = 'sheet-mode';
      const look = DB.look;
      const navDefs = [
        ['msg', '消息', IC.navMsgLine], ['contacts', '联系人', IC.navContactsLine],
        ['zone', '动态', IC.navZoneLine], ['me', '我的', IC.navMeLine]
      ];
      const navPresets = ['#2b6cf6', '#111111', '#8a5f3c', '#7b6fd0', '#1ea8a0', '#f06b9e'];
      const bubblePresets = ['#2b6cf6', '#2b2b2e', '#8a5f3c', '#7b6fd0', '#1ea8a0', '#f06b9e'];
      const cr = look.callRing || { on: true, activeId: '', list: [] };
      const pal = themePalette();
      const swatch = function (kind, list, cur) {
        return list.map(function (c) {
          return '<button type="button" class="qc-swatch' + (cur === c ? ' on' : '') + '" data-qc="look-' + kind + '-color" data-val="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
        }).join('') +
        '<label class="qc-swatch-custom" aria-label="自定义颜色"><input type="color" data-look-color="' + (kind === 'nav' ? 'navColor' : 'bubbleColor') + '" value="' + ((kind === 'nav' ? (look.navColor && look.navColor !== 'off' ? look.navColor : '') : look.bubbleColor) || '#2b6cf6') + '"></label>';
      };
      const themeBtns = Object.keys(LOOK_THEMES).map(function (k) {
        const t = LOOK_THEMES[k];
        return '<button type="button" class="qc-theme-btn' + (look.theme === k ? ' on' : '') + '" data-qc="look-theme" data-theme="' + k + '">' +
          '<span class="qc-theme-dots"><i style="background:' + t.accent + '"></i><i style="background:' + t.bg + '"></i><i style="background:' + t.card + '"></i></span>' +
          '<em>' + t.label + '</em></button>';
      }).join('');
      const ringRows = '<div class="qc-ring-list">' +
        '<div class="qc-ring-item' + (!cr.activeId ? ' on' : '') + '">' +
          '<button type="button" class="qc-ring-pick" data-qc="look-ring-pick" data-id="">' +
            '<span class="qc-ring-radio"></span><span class="qc-ring-name">默认铃声</span></button>' +
        '</div>' +
        cr.list.map(function (r) {
          return '<div class="qc-ring-item' + (cr.activeId === r.id ? ' on' : '') + '">' +
            '<button type="button" class="qc-ring-pick" data-qc="look-ring-pick" data-id="' + esc(r.id) + '">' +
              '<span class="qc-ring-radio"></span><span class="qc-ring-name">' + esc(r.name) + '</span></button>' +
            '<button type="button" class="qc-ring-del" data-qc="look-ring-del" data-id="' + esc(r.id) + '">删除</button>' +
          '</div>';
        }).join('') + '</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-look-sheet" role="dialog" aria-label="装扮">' +
          '<div class="qc-look-head"><b>装扮</b><button type="button" class="qc-look-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-look-body">' +
            '<section class="qc-look-sec"><h4>主题配色</h4>' +
              '<div class="qc-theme-grid">' + themeBtns + '</div>' +
              '<div class="qc-look-colors">' +
                '<label class="qc-look-colorrow"><span>主色</span><input type="color" data-look-color="accent" value="' + pal.accent + '"><em>' + esc(pal.accent) + '</em></label>' +
                '<label class="qc-look-colorrow"><span>页面背景</span><input type="color" data-look-color="bg" value="' + pal.bg + '"><em>' + esc(pal.bg) + '</em></label>' +
                '<label class="qc-look-colorrow"><span>卡片背景</span><input type="color" data-look-color="card" value="' + pal.card + '"><em>' + esc(pal.card) + '</em></label>' +
              '</div>' +
              '<p class="qc-look-hint">可选预设或自定义颜色；会立即应用到 qchat 全部页面，夜间模式自动使用深色底。</p>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>底部栏图标</h4>' +
              '<div class="qc-look-navrow">' + navDefs.map(function (d) {
                const ref = look.navIcons[d[0]];
                return '<div class="qc-look-navitem">' +
                  '<span class="qc-look-navic">' + (ref ? imgTag(ref, 'qc-look-navimg', d[1]) : d[2]) + '</span>' +
                  '<em>' + d[1] + '</em>' +
                  '<div class="qc-look-navbtns">' +
                    '<button type="button" data-qc="look-nav-upload" data-tab="' + d[0] + '">上传</button>' +
                    (ref ? '<button type="button" data-qc="look-nav-reset" data-tab="' + d[0] + '">恢复</button>' : '') +
                  '</div>' +
                '</div>';
              }).join('') + '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>底部栏选中颜色</h4>' +
              '<div class="qc-look-swatches">' + swatch('nav', navPresets, look.navColor) + '</div>' +
              '<div class="qc-look-opts">' +
                '<button type="button" class="qc-look-opt' + (!look.navColor ? ' on' : '') + '" data-qc="look-nav-color" data-val="">跟随默认</button>' +
                '<button type="button" class="qc-look-opt' + (look.navColor === 'off' ? ' on' : '') + '" data-qc="look-nav-color" data-val="off">取消选中颜色</button>' +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>消息主页图片</h4>' +
              '<div class="qc-look-bgprev">' + (look.homeBg ? imgTag(look.homeBg, 'qc-look-bgimg', '消息主页图片') : '<em>未设置</em>') + '</div>' +
              '<p class="qc-look-hint">只改消息主页背景，不影响单个聊天的聊天背景。</p>' +
              '<div class="qc-look-rowbtns">' +
                '<button type="button" class="qc-look-btn" data-qc="look-homebg-upload">上传主页图片</button>' +
                (look.homeBg ? '<button type="button" class="qc-look-btn ghost" data-qc="look-homebg-clear">恢复默认</button>' : '') +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>空间背景</h4>' +
              '<div class="qc-look-bgprev">' + (look.zoneBg ? imgTag(look.zoneBg, 'qc-look-bgimg', '空间背景') : '<em>默认纯白</em>') + '</div>' +
              '<p class="qc-look-hint">只改「我的空间」的动态页背景，默认纯白，可自由上传图片。</p>' +
              '<div class="qc-look-rowbtns">' +
                '<button type="button" class="qc-look-btn" data-qc="zone-bg-upload">上传空间背景</button>' +
                (look.zoneBg ? '<button type="button" class="qc-look-btn ghost" data-qc="zone-bg-clear">恢复默认纯白</button>' : '') +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>我的头像</h4>' +
              '<div class="qc-look-avarow">' +
                '<span class="qc-look-avaprev">' + avatarHtml('me', '', 'xxl') + '</span>' +
                '<div class="qc-look-avabtns">' +
                  '<button type="button" class="qc-look-btn" data-qc="look-avatar-upload">更换头像</button>' +
                  '<button type="button" class="qc-look-btn" data-qc="look-frame-upload">' + (look.avatarFrame ? '更换挂件' : '上传头像挂件') + '</button>' +
                  (look.avatarFrame ? '<button type="button" class="qc-look-btn ghost" data-qc="look-frame-clear">移除挂件</button>' : '') +
                '</div>' +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>聊天气泡</h4>' +
              '<div class="qc-look-bubble-preview"><span class="qc-look-bubble-demo">气泡预览</span></div>' +
              '<div class="qc-look-swatches">' + swatch('bubble', bubblePresets, look.bubbleColor) + '</div>' +
              '<div class="qc-look-opts">' +
                '<button type="button" class="qc-look-opt' + (!look.bubbleColor ? ' on' : '') + '" data-qc="look-bubble-color" data-val="">跟随默认</button>' +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>聊天背景（应用到全部）</h4>' +
              '<div class="qc-look-bgprev">' + (look.chatBg ? imgTag(look.chatBg, 'qc-look-bgimg', '聊天背景') : '<em>未设置</em>') + '</div>' +
              '<p class="qc-look-hint">这里会应用到全部会话；每个单独会话可在聊天页右上角菜单里单独设置背景覆盖。</p>' +
              '<div class="qc-look-rowbtns">' +
                '<button type="button" class="qc-look-btn" data-qc="look-chatbg-upload">上传背景</button>' +
                (look.chatBg ? '<button type="button" class="qc-look-btn ghost" data-qc="look-chatbg-clear">恢复默认</button>' : '') +
              '</div>' +
            '</section>' +
            '<section class="qc-look-sec"><h4>来电铃声</h4>' +
              '<div class="qc-look-switchrow">' +
                '<span><b>开启来电铃声</b><em>独立于消息提示音，语音通话响铃时播放</em></span>' +
                '<button type="button" class="qc-switch' + (cr.on ? ' on' : '') + '" data-qc="look-callring-toggle" aria-label="来电铃声开关"></button>' +
              '</div>' +
              ringRows +
              '<p class="qc-look-hint">可上传多首铃声并选择其中一首；消息提示音仍由聊天设置里的「消息提示音」单独控制。</p>' +
              '<div class="qc-look-ringrow">' +
                '<button type="button" class="qc-look-opt" data-qc="look-ring-upload">上传铃声</button>' +
                '<button type="button" class="qc-look-opt" data-qc="look-ring-test">试听</button>' +
              '</div>' +
            '</section>' +
            '<button type="button" class="qc-look-reset" data-qc="look-reset">恢复默认装扮</button>' +
          '</div>' +
        '</div>';
    } else if (sh.type === 'chat-bg') {
      mode = 'sheet-mode';
      const c = cid;
      const own = DB.look.chatBgBy && DB.look.chatBgBy[c];
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-look-sheet qc-chatbg-sheet" role="dialog" aria-label="聊天背景">' +
          '<div class="qc-look-head"><b>聊天背景 · ' + esc(contactName(c)) + '</b><button type="button" class="qc-look-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-look-body">' +
            '<div class="qc-look-bgprev">' + (own ? imgTag(own, 'qc-look-bgimg', '会话背景') : (DB.look.chatBg ? imgTag(DB.look.chatBg, 'qc-look-bgimg', '全局背景') : '<em>' + (own === '' ? '跟随全局' : '默认背景') + '</em>')) + '</div>' +
            '<p class="qc-look-hint">' + (own ? '当前会话使用单独背景。' : '当前会话跟随全局/默认背景。') + ' 这里只修改当前会话，不影响其他会话。</p>' +
            '<div class="qc-look-rowbtns">' +
              '<button type="button" class="qc-look-btn" data-qc="chat-bg-upload" data-cid="' + esc(c) + '">上传本会话背景</button>' +
              (own ? '<button type="button" class="qc-look-btn ghost" data-qc="chat-bg-clear" data-cid="' + esc(c) + '">跟随全局</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
    } else if (sh.type === 'zone-menu') {
      mode = 'sheet-mode';
      const pid = sh.pid || '';
      const liked = DB.zoneLikes.indexOf(pid) >= 0;
      const minePost = (DB.zonePosts || []).some(function (x) { return x.id === pid; });
      const items = [
        sheetAction(liked ? '取消赞' : '赞', 'zone-like', ' data-pid="' + esc(pid) + '"'),
        sheetAction('评论', 'zone-comment-focus', ' data-pid="' + esc(pid) + '"')
      ];
      if (minePost) items.push(sheetAction('删除', 'zone-post-delete', ' data-pid="' + esc(pid) + '"', 'danger'));
      html = sheetWrap('', items.join(''));
    } else if (sh.type === 'zone-posts') {
      mode = 'sheet-mode';
      const posts = (DB.zonePosts || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      const items = posts.length ? posts.map(function (p) {
        return '<div class="qc-cmt-row"><b>' + esc(String(p.text || '[图片]').slice(0, 60)) + '</b>' +
          '<span>' + esc(Q.fmtZoneTime(p.at, Date.now())) + '</span></div>';
      }).join('') : '<div class="qc-sheet-empty">还没有发表过说说</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-pick-sheet">' +
          '<div class="qc-sheet-title">日志</div>' +
          '<div class="qc-pick-card">' + items + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'zone-comments') {
      mode = 'sheet-mode';
      const posts = zoneAllPosts(Date.now());
      const map = {};
      posts.forEach(function (p) { map[p.id] = p; });
      const rows = [];
      Object.keys(DB.zoneComments || {}).forEach(function (pid) {
        const p = map[pid];
        if (!p) return;
        (DB.zoneComments[pid] || []).forEach(function (c) {
          if (!c || (c.cid && c.cid !== 'me' && !contactExists(c.cid))) return;
          const cwho = c.cid && c.cid !== 'me' ? contactName(c.cid) : meName();
          rows.push({ text: c.text, at: c.at, who: cwho, excerpt: p.text || '[图片]' });
        });
      });
      rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      const items = rows.length ? rows.slice(0, 60).map(function (r) {
        return '<div class="qc-cmt-row"><b>' + esc(r.who) + '：' + esc(r.text) + '</b><span>' + esc(r.excerpt).slice(0, 40) + '</span></div>';
      }).join('') : '<div class="qc-sheet-empty">还没有评论</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-pick-sheet">' +
          '<div class="qc-sheet-title">评论</div>' +
          '<div class="qc-pick-card">' + items + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'share-zone') {
      mode = 'sheet-mode';
      const pid = sh.pid || '';
      const list = contactsRaw();
      const items = list.length ? list.map(function (c) {
        return '<button type="button" class="qc-pick-row" data-qc="zone-share-send" data-cid="' + esc(c.id) + '" data-pid="' + esc(pid) + '">' +
          avatarHtml('peer', c.id, 'md') + '<span class="qc-pick-main"><b>' + esc(contactName(c.id)) + '</b></span>' + IC.chevron +
        '</button>';
      }).join('') : '<div class="qc-sheet-empty">还没有联系人</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-pick-sheet">' +
          '<div class="qc-sheet-title">转发给</div>' +
          '<div class="qc-pick-card">' + items + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">取消</button>' +
        '</div>';
    } else if (sh.type === 'my-status') {
      mode = 'page-mode';
      html = statusPageHtml();
    } else if (sh.type === 'status') {
      mode = 'sheet-mode';
      const c = cid;
      const isMe = c === '__me__';
      const cur = UI.statusPick || (isMe ? myPresence() : (metaOf(c).presence || 'online'));
      const whoName = isMe ? meName() : contactName(c);
      const whoAva = isMe ? avatarHtml('me', '', 'xl') : avatarHtml('peer', c, 'xl');
      function stOpt(val, label) {
        return '<button type="button" class="qc-status-opt' + (cur === val ? ' on' : '') + '" data-qc="status-pick" data-val="' + val + '">' +
          '<span class="qc-status-opt-ic">' + statusOptIcon(val) + '</span><span>' + label + '</span></button>';
      }
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-status-sheet" role="dialog" aria-label="选择在线状态">' +
          '<button type="button" class="qc-status-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
          '<div class="qc-status-card">' + whoAva +
            '<div class="qc-status-who"><b>' + esc(whoName) + '</b>' +
              '<em><span class="qc-status-who-ic">' + statusOptIcon(cur) + '</span><span class="qc-status-who-tx">' + esc(statusLabel(cur)) + '</span></em></div>' +
          '</div>' +
          '<div class="qc-status-title">选择在线状态</div>' +
          '<div class="qc-status-opts">' +
            stOpt('online', '在线') + stOpt('offline', '隐身') + stOpt('away', '离开') + stOpt('dnd', '请勿打扰') + stOpt('busy', '忙碌') +
          '</div>' +
          '<div class="qc-status-hint">' + esc(presenceHint(cur, !isMe)) + '</div>' +
        '</div>';
    } else if (sh.type === 'status-menu') {
      mode = 'sheet-mode';
      const m = myMood();
      const items = [
        sheetAction('在线状态', 'status-open-sheet'),
        sheetAction('自定义心情状态', 'status-custom-open')
      ];
      if (m) items.push(sheetAction('清除心情状态', 'status-clear', '', 'danger'));
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet" role="dialog">' +
          '<div class="qc-sheet-title">我的状态</div>' +
          '<div class="qc-sheet-list">' + items.join('') + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">取消</button>' +
        '</div>';
    } else if (sh.type === 'status-custom') {
      mode = 'dialog-mode';
      const cur = myMood();
      const emoji = UI.customEmoji || (cur && cur.id === 'custom' && cur.emoji) || '✨';
      const text = (cur && cur.id === 'custom' && cur.text) || '';
      const emos = (Q.MOOD_CUSTOM_EMOJIS || []).map(function (em) {
        return '<button type="button" class="qc-sc-emo' + (em === emoji ? ' on' : '') + '" data-qc="status-custom-emo" data-emoji="' + esc(em) + '">' + esc(em) + '</button>';
      }).join('');
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-status-custom-dlg" role="dialog" aria-label="自定义心情状态">' +
          '<div class="qc-dlg-head"><b>自定义状态</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-sc-emos">' + emos + '</div>' +
          '<label class="qc-field"><span>状态文字</span><input id="qc-status-custom-input" type="text" maxlength="12" value="' + esc(text) + '" placeholder="例如：想吃火锅" autocomplete="off"></label>' +
          '<button type="button" class="qc-dlg-primary qc-status-custom-save" data-qc="status-custom-save">保存状态</button>' +
        '</div>';
    } else if (sh.type === 'gallery') {
      mode = 'sheet-mode';
      const imgs = [];
      Object.keys(DB.threads).forEach(function (c) {
        if (!contactExists(c)) return;
        const th = DB.threads[c];
        if (!th || !th.msgs) return;
        th.msgs.forEach(function (m) {
          if (!m.recalled && m.kind === 'image' && m.src) imgs.push({ src: m.src, text: m.text || '图片', at: m.at });
        });
      });
      (DB.zonePosts || []).concat(DB.zoneFeedPosts || []).forEach(function (p) {
        const list = Array.isArray(p.imgs) && p.imgs.length ? p.imgs : (p.img ? [p.img] : []);
        list.forEach(function (src) { imgs.push({ src: src, text: '动态图片', at: p.at || 0 }); });
      });
      imgs.sort(function (a, b) { return b.at - a.at; });
      const grid = imgs.length
        ? '<div class="qc-media-grid">' + imgs.slice(0, 60).map(function (it) {
          return '<button type="button" class="qc-media-cell" data-qc="view-media" data-src="' + esc(it.src) + '" data-text="' + esc(it.text) + '">' + imgTag(it.src, 'qc-media-img', it.text) + '</button>';
        }).join('') + '</div>'
        : '<div class="qc-media-empty">还没有聊天图片</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-media-sheet">' +
          '<div class="qc-sheet-title">相册</div>' +
          '<div class="qc-media-card">' + grid + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'favorites') {
      mode = 'sheet-mode';
      const sp = contactsRaw().filter(function (c) { return specialOn(c.id); });
      const items = sp.length ? sp.map(function (c) {
        return '<button type="button" class="qc-pick-row" data-qc="open-chat" data-cid="' + esc(c.id) + '">' +
          avatarHtml('peer', c.id, 'md sq') + '<span class="qc-pick-main"><b>' + esc(contactName(c.id)) + '</b><em>' + esc(metaOf(c.id).sign) + '</em></span>' + IC.chevron +
        '</button>';
      }).join('') : '<div class="qc-sheet-empty">还没有特别关心的人<br><span>在好友资料卡里点「特别关心」</span></div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-pick-sheet">' +
          '<div class="qc-sheet-title">收藏 · 特别关心</div>' +
          '<div class="qc-pick-card">' + items + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'files') {
      mode = 'sheet-mode';
      const entries = threadEntries();
      const items = entries.length ? entries.map(function (it) {
        const n = it.th.msgs.length;
        return '<button type="button" class="qc-pick-row" data-qc="open-chat" data-cid="' + esc(it.cid) + '">' +
          avatarHtml('peer', it.cid, 'md sq') + '<span class="qc-pick-main"><b>' + esc(contactName(it.cid)) + '</b><em>' + n + ' 条消息 · ' + esc(Q.fmtListTime(it.th.updatedAt, Date.now())) + '</em></span>' + IC.chevron +
        '</button>';
      }).join('') : '<div class="qc-sheet-empty">还没有聊天记录</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-pick-sheet">' +
          '<div class="qc-sheet-title">聊天记录</div>' +
          '<div class="qc-pick-card">' + items + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'wallet') {
      mode = 'sheet-mode';
      const rows = [];
      Object.keys(DB.threads).forEach(function (c) {
        if (!contactExists(c)) return;
        const th = DB.threads[c];
        if (!th || !th.msgs) return;
        th.msgs.forEach(function (m) {
          if (m.recalled) return;
          if (m.kind === 'packet' && m.packet) rows.push({ cid: c, kind: '红包', amount: m.packet.amount, ok: m.packet.opened, at: m.at });
          else if (m.kind === 'transfer' && m.transfer) rows.push({ cid: c, kind: '转账', amount: m.transfer.amount, ok: m.transfer.accepted, at: m.at });
        });
      });
      rows.sort(function (a, b) { return b.at - a.at; });
      const body = rows.length ? rows.slice(0, 40).map(function (r) {
        return '<div class="qc-wallet-row">' +
          '<span class="qc-wallet-ic ' + (r.kind === '红包' ? 'packet' : 'transfer') + '">' + (r.kind === '红包' ? '福' : '¥') + '</span>' +
          '<span class="qc-wallet-main"><b>' + esc(contactName(r.cid)) + ' · ' + r.kind + '</b><em>' + esc(Q.fmtChatTime(r.at, Date.now())) + ' · ' + (r.ok ? '已领取/已收款' : '待领取/待收款') + '</em></span>' +
          '<span class="qc-wallet-amt">¥' + Q.formatAmount(r.amount) + '</span>' +
        '</div>';
      }).join('') : '<div class="qc-sheet-empty">还没有红包或转账记录</div>';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-sheet qc-media-sheet">' +
          '<div class="qc-sheet-title">钱包（模拟）</div>' +
          '<div class="qc-pick-card">' + body + '</div>' +
          '<div class="qc-sheet-gap"></div>' +
          '<button type="button" class="qc-sheet-cancel" data-qc="sheet-close">关闭</button>' +
        '</div>';
    } else if (sh.type === 'msg-menu') {
      mode = 'sheet-mode';
      const th = threadOf(UI.activeCid, false);
      const m = findMsg(th, sh.mid);
      if (!m) { UI.sheet = null; layer.hidden = true; layer.innerHTML = ''; return; }
      const canQuote = m.kind === 'text' || m.kind === 'emoji' || m.kind === 'voice' || m.kind === 'image' || m.kind === 'gift';
      const canCopy = m.kind === 'text' || m.kind === 'emoji' || m.kind === 'gift';
      const speakTxt = (m.kind === 'text' || m.kind === 'emoji') ? String(m.text || '') : '';
      const md = H.msgActions || {};
      const keys = [];
      if (canCopy) keys.push('copy');
      if (m.kind !== 'poke') keys.push('forward');
      if (canQuote) keys.push('quote');
      keys.push('fav');
      keys.push('select');
      if (speakTxt && md.voiceAvailable && md.voiceAvailable(m.from === 'me', speakTxt)) keys.push('speak');
      if (m.kind === 'image' && m.src) keys.push('album');
      if (m.kind === 'packet' || m.kind === 'transfer') keys.push('info');
      if (m.from === 'me') keys.push('recall');
      keys.push('delete');
      const more = !!UI.msgMenuMore;
      const shown = more ? keys : keys.slice(0, 9);
      const hasMore = keys.length > 9;
      const rows = [];
      for (let i = 0; i < shown.length; i += 5) rows.push(shown.slice(i, i + 5));
      if (hasMore) {
        const lastRow = rows.length ? rows[rows.length - 1] : [];
        if (lastRow.length < 5) lastRow.push('__more');
        else rows.push(['__more']);
      }
      const gridHtml = rows.map(function (row, ri) {
        const cells = row.map(function (k) {
          if (k === '__more') {
            return '<button type="button" class="qc-qmm-act qc-qmm-toggle" data-qc="msg-menu-more" aria-label="' + (more ? '收起' : '更多操作') + '">' +
              '<span class="qc-qmm-ic">' + (more ? IC.qmUp : IC.qmDown) + '</span><span class="qc-qmm-tx">' + (more ? '收起' : '更多') + '</span></button>';
          }
          const a = QMM_ACTIONS[k];
          return '<button type="button" class="qc-qmm-act' + (k === 'delete' ? ' danger' : '') + '" data-qc="' + a.qc + '" data-mid="' + esc(sh.mid) + '">' +
            '<span class="qc-qmm-ic">' + IC[a.ic] + '</span><span class="qc-qmm-tx">' + a.label + '</span></button>';
        }).join('');
        return (ri > 0 ? '<div class="qc-qmm-line"></div>' : '') + '<div class="qc-qmm-row">' + cells + '</div>';
      }).join('');
      const curKey = reactKey(m.react);
      const barKeys = reactRecentKeys(6);
      if (curKey && barKeys.indexOf(curKey) < 0) barKeys[barKeys.length - 1] = curKey;
      const emoBar = barKeys.map(function (k) { return reactButtonHtml(k, curKey === k, 'qc-qmm-emo'); }).join('');
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-qmm" role="dialog" aria-label="消息操作">' +
          '<div class="qc-qmm-bar">' +
            '<div class="qc-qmm-emos">' + emoBar + '</div>' +
            '<button type="button" class="qc-qmm-emo-all" data-qc="msg-react-all" data-mid="' + esc(sh.mid) + '" aria-label="更多表情">' + IC.qmDown + '</button>' +
          '</div>' +
          '<div class="qc-qmm-grid">' + gridHtml + '</div>' +
        '</div>';
    } else if (sh.type === 'msg-react') {
      mode = 'sheet-mode';
      const th = threadOf(UI.activeCid, false);
      const m = findMsg(th, sh.mid);
      if (!m) { UI.sheet = null; layer.hidden = true; layer.innerHTML = ''; return; }
      const curKey = reactKey(m.react);
      const recent = reactRecentKeys(24);
      const stickers = reactStickerLibrary();
      const recentHtml = recent.map(function (k) { return reactButtonHtml(k, curKey === k); }).join('');
      const stickerHtml = stickers.map(function (st) { return reactButtonHtml(st.key, curKey === st.key); }).join('');
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-react-sheet" role="dialog" aria-label="贴表情">' +
          '<div class="qc-rs-head"><b>贴表情</b>' +
            (curKey ? '<button type="button" class="qc-rs-del" data-qc="msg-react-clear">取消贴表情</button>' : '<button type="button" class="qc-rs-close" data-qc="sheet-close">' + IC.close + '</button>') +
          '</div>' +
          '<div class="qc-rs-scroll">' +
            '<div class="qc-rs-title">最近使用</div>' +
            '<div class="qc-rs-grid">' + recentHtml + '</div>' +
            (stickerHtml ? '<div class="qc-rs-title">我的贴纸</div><div class="qc-rs-grid qc-rs-stk">' + stickerHtml + '</div>' : '') +
          '</div>' +
        '</div>';
    } else if (sh.type === 'packet') {
      mode = 'dialog-mode';
      const bless = Q.pickBlessing(Math.random);
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-packet-dlg" role="dialog" aria-label="发红包">' +
          '<div class="qc-dlg-head"><b>发红包</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-dlg-to">发给 ' + esc(contactName(UI.activeCid)) + '</div>' +
          '<label class="qc-amt-field"><span>¥</span><input id="qc-packet-amount" type="text" inputmode="decimal" autocomplete="off" value="5.20" placeholder="0.00"></label>' +
          '<div class="qc-amt-presets">' +
            ['5.20', '6.66', '8.88', '13.14', '52.00'].map(function (v) { return '<button type="button" class="qc-amt-chip" data-qc="amt-preset" data-v="' + v + '">' + v + '</button>'; }).join('') +
          '</div>' +
          '<label class="qc-bless-field"><input id="qc-packet-bless" type="text" maxlength="30" value="' + esc(bless) + '" placeholder="恭喜发财，大吉大利"></label>' +
          '<div class="qc-dlg-hint">红包金额仅作界面模拟，不会产生真实交易</div>' +
          '<button type="button" class="qc-dlg-primary" data-qc="packet-submit">塞钱进红包</button>' +
        '</div>';
    } else if (sh.type === 'transfer') {
      mode = 'dialog-mode';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-transfer-dlg" role="dialog" aria-label="转账">' +
          '<div class="qc-dlg-head"><b>转账给 ' + esc(contactName(UI.activeCid)) + '</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<label class="qc-amt-field"><span>¥</span><input id="qc-transfer-amount" type="text" inputmode="decimal" autocomplete="off" value="52.00" placeholder="0.00"></label>' +
          '<div class="qc-amt-presets">' +
            ['5.20', '13.14', '52.00', '100.00', '520.00'].map(function (v) { return '<button type="button" class="qc-amt-chip" data-qc="amt-preset" data-v="' + v + '">' + v + '</button>'; }).join('') +
          '</div>' +
          '<label class="qc-bless-field"><input id="qc-transfer-note" type="text" maxlength="30" placeholder="添加转账说明（选填）"></label>' +
          '<div class="qc-dlg-hint">转账金额仅作界面模拟，不会产生真实交易</div>' +
          '<button type="button" class="qc-dlg-primary" data-qc="transfer-submit">转账</button>' +
        '</div>';
    } else if (sh.type === 'post') {
      mode = 'dialog-mode';
      const postImgs = (UI.postImgs || []).map(function (ref, i) {
        return '<div class="qc-post-img">' + imgTag(ref, 'qc-post-preview', '动态图片') +
          '<button type="button" class="qc-post-imgx" data-qc="post-img-remove" data-i="' + i + '" aria-label="移除图片">' + IC.close + '</button></div>';
      }).join('');
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-post-dlg" role="dialog" aria-label="发说说">' +
          '<div class="qc-dlg-head"><b>发说说</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<textarea id="qc-post-text" class="qc-post-text" rows="4" maxlength="500" placeholder="写点此刻的内容...">' + esc(UI.postText || '') + '</textarea>' +
          (postImgs ? '<div class="qc-post-imgs">' + postImgs + '</div>' : '') +
          '<div class="qc-post-tools">' +
            ((UI.postImgs || []).length < 9
              ? '<button type="button" class="qc-pe-btn" data-qc="post-img">' + ((UI.postImgs || []).length ? '添加图片（' + UI.postImgs.length + '/9）' : '添加图片') + '</button>'
              : '<span class="qc-post-full">已选 9 张</span>') +
            '<button type="button" class="qc-pe-btn' + (UI.postPickerOpen ? ' on' : '') + '" data-qc="sheet-stk-toggle" data-mode="post" aria-expanded="' + (UI.postPickerOpen ? 'true' : 'false') + '">' + (UI.postPickerOpen ? '收起表情' : '表情包') + '</button>' +
          '</div>' +
          (UI.postPickerOpen ? sheetStkPickerHtml('post') : '') +
          '<button type="button" class="qc-dlg-primary" data-qc="post-submit">发表</button>' +
        '</div>';
    } else if (sh.type === 'zone-comment') {
      mode = 'dialog-mode';
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-post-dlg" role="dialog" aria-label="评论">' +
          '<div class="qc-dlg-head"><b>评论</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<textarea id="qc-comment-text" class="qc-post-text" rows="3" maxlength="120" placeholder="写评论...">' + esc(UI.commentText || '') + '</textarea>' +
          '<div class="qc-post-tools">' +
            '<button type="button" class="qc-pe-btn' + (UI.commentPickerOpen ? ' on' : '') + '" data-qc="sheet-stk-toggle" data-mode="comment" aria-expanded="' + (UI.commentPickerOpen ? 'true' : 'false') + '">' + (UI.commentPickerOpen ? '收起表情' : '表情包') + '</button>' +
          '</div>' +
          (UI.commentPickerOpen ? sheetStkPickerHtml('comment') : '') +
          '<button type="button" class="qc-dlg-primary" data-qc="zone-comment-submit">发送</button>' +
        '</div>';
    } else if (sh.type === 'profile-edit') {
      mode = 'dialog-mode';
      const pr = DB.profile;
      const meAva = identityMeAvatar() || pr.avatar;
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-profile-dlg" role="dialog" aria-label="编辑资料">' +
          '<div class="qc-dlg-head"><b>编辑资料</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-pe-ava">' + avatarHtml('me', '', 'xl') +
            '<div class="qc-pe-ava-btns">' +
              '<button type="button" class="qc-pe-btn" data-qc="edit-avatar">更换头像</button>' +
              (meAva ? '<button type="button" class="qc-pe-btn" data-qc="avatar-reset">恢复默认</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="qc-dlg-hint" style="margin-top:0;margin-bottom:9px">头像与昵称和回复设置 → 形象同步，七个聊天框共用。</div>' +
          '<label class="qc-field"><span>昵称</span><input id="qc-prof-nick" type="text" maxlength="16" value="' + esc(meName()) + '" placeholder="我的昵称"></label>' +
          '<label class="qc-field"><span>个性签名</span><input id="qc-prof-sign" type="text" maxlength="40" value="' + esc(pr.sign) + '" placeholder="这个人很懒，什么都没写"></label>' +
          '<div class="qc-field-read"><span>QQ号</span><b>' + esc(pr.qq) + '</b></div>' +
          '<button type="button" class="qc-dlg-primary" data-qc="profile-save">保存</button>' +
        '</div>';
    } else if (sh.type === 'peer-edit') {
      mode = 'dialog-mode';
      const c = cid;
      const ava = contactAvatar(c);
      let savedNick = '';
      try { const C = Y && Y.contacts; if (C && C.accountNick) savedNick = C.accountNick(c, 'qchat') || ''; } catch (e) {}
      const canon = contactName(c);
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-profile-dlg" role="dialog" aria-label="修改账号资料">' +
          '<div class="qc-dlg-head"><b>修改账号资料</b><button type="button" class="qc-dlg-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button></div>' +
          '<div class="qc-pe-ava">' + avatarHtml('peer', c, 'xl') +
            '<div class="qc-pe-ava-btns">' +
              '<button type="button" class="qc-pe-btn" data-qc="peer-avatar">更换头像</button>' +
              (ava ? '<button type="button" class="qc-pe-btn" data-qc="peer-avatar-reset">恢复默认</button>' : '') +
            '</div>' +
          '</div>' +
          '<label class="qc-field"><span>账号昵称</span><input id="qc-peer-name" type="text" maxlength="16" value="' + esc(savedNick || canon) + '" placeholder="' + esc(canon) + '" autocomplete="off"></label>' +
          '<div class="qc-dlg-hint" style="margin-top:9px">账号昵称只作 qchat 账号资料，好友列表与聊天仍显示通讯录固定昵称「' + esc(canon) + '」；头像修改会同步桌面通讯录。</div>' +
          '<button type="button" class="qc-dlg-primary" data-qc="peer-save">保存</button>' +
        '</div>';
    } else if (sh.type === 'contact-info') {
      mode = 'dialog-mode';
      const meta = metaOf(cid);
      const special = specialOn(cid);
      const pin = pinnedOn(cid);
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-card-dlg" role="dialog" aria-label="好友资料卡">' +
          '<button type="button" class="qc-dlg-x qc-card-x" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>' +
          '<div class="qc-card-cover"><i></i><i></i></div>' +
          '<div class="qc-card-body">' +
            '<div class="qc-card-ava">' + avatarHtml('peer', cid, 'xxl') + '</div>' +
            '<div class="qc-card-name"><b>' + esc(contactName(cid)) + '</b>' +
              (special ? '<i class="qc-sp-heart">' + IC.heartFill + '</i>' : '') + '</div>' +
            '<div class="qc-card-qq">QQ号 ' + esc(meta.qq) + '</div>' +
            '<button type="button" class="qc-card-lv" data-qc="contact-status" data-cid="' + esc(cid) + '"><span class="qc-card-on ' + esc(meta.presence) + '">' + presenceText(meta.presence) + '</span></button>' +
            '<p class="qc-card-sign">' + esc(meta.sign) + '</p>' +
            '<div class="qc-card-acts">' +
              '<button type="button" class="qc-card-btn primary" data-qc="contact-chat" data-cid="' + esc(cid) + '">发消息</button>' +
              '<button type="button" class="qc-card-btn" data-qc="contact-poke" data-cid="' + esc(cid) + '">戳一戳</button>' +
            '</div>' +
            '<div class="qc-card-mini">' +
              '<button type="button" class="qc-card-mini-btn' + (special ? ' on' : '') + '" data-qc="contact-special" data-cid="' + esc(cid) + '">' + (special ? '已特别关心' : '特别关心') + '</button>' +
              '<button type="button" class="qc-card-mini-btn' + (pin ? ' on' : '') + '" data-qc="contact-pin" data-cid="' + esc(cid) + '">' + (pin ? '已置顶' : '置顶聊天') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else if (sh.type === 'packet-info') {
      mode = 'dialog-mode';
      const th = threadOf(UI.activeCid, false);
      const m = findMsg(th, sh.mid);
      if (!m) { UI.sheet = null; layer.hidden = true; layer.innerHTML = ''; return; }
      let body = '';
      if (m.kind === 'packet') {
        const p = m.packet || {};
        body = '<div class="qc-info-ico packet">福</div>' +
          '<div class="qc-info-title">' + esc(p.bless || '恭喜发财，大吉大利') + '</div>' +
          '<div class="qc-info-amt">¥' + Q.formatAmount(p.amount) + '</div>' +
          '<div class="qc-info-sub">' + (p.opened ? esc(contactName(UI.activeCid)) + ' 已领取' : '等待对方领取') + '</div>';
      } else {
        const t = m.transfer || {};
        body = '<div class="qc-info-ico transfer">¥</div>' +
          '<div class="qc-info-title">' + esc(t.note || '转账') + '</div>' +
          '<div class="qc-info-amt">¥' + Q.formatAmount(t.amount) + '</div>' +
          '<div class="qc-info-sub">' + (t.accepted ? esc(contactName(UI.activeCid)) + ' 已收款' : '等待对方收款') + '</div>';
      }
      html = '<div class="qc-mask" data-qc="sheet-close"></div>' +
        '<div class="qc-dialog qc-info-dlg" role="dialog">' + body +
          '<button type="button" class="qc-dlg-primary" data-qc="sheet-close">知道了</button>' +
        '</div>';
    } else if (sh.type === 'image') {
      mode = 'lb-mode';
      const src = resolveRef(sh.src);
      const img = src
        ? '<img src="' + esc(src) + '" alt="' + esc(sh.text || '图片') + '">'
        : '<img data-mref="' + esc(sh.src || '') + '" alt="' + esc(sh.text || '图片') + '">';
      html = '<div class="qc-lightbox" data-qc="sheet-close">' + img + '</div>' +
        '<button type="button" class="qc-lb-close" data-qc="sheet-close" aria-label="关闭">' + IC.close + '</button>';
    }
    if (sh.back && sh.back.type === 'my-status') html = '<div class="qc-status-under" aria-hidden="true"></div>' + html;
    layer.className = 'qc-layer ' + mode;
    layer.innerHTML = html;
    hydrateMedia(layer);
    const focusEl = layer.querySelector('#qc-packet-amount, #qc-transfer-amount, #qc-prof-nick, #qc-peer-name, #qc-post-text, #qc-comment-text, #qc-status-custom-input');
    if (focusEl) {
      setTimeout(function () {
        if (!alive() || !UI.sheet) return;
        try { focusEl.focus(); focusEl.select && focusEl.select(); } catch (e) {}
      }, 40);
    }
  }

  /* ---------------- Tick ---------------- */
  function clearTick() {
    if (UI.tickTimer) { clearTimeout(UI.tickTimer); UI.tickTimer = 0; }
  }
  /* 只在有到期待办时才挂一次性定时器；面板没打开也照常跑（后台收回复 / 领红包） */
  function scheduleTick() {
    if (POV) return;
    clearTick();
    if (!DB && !alive()) { try { loadDb(); } catch (e) {} }
    if (!DB) return;
    const now = Date.now();
    let due = 0;
    if (DB.threads) {
      Object.keys(DB.threads).forEach(function (cid) {
        const th = DB.threads[cid];
        const ev = th && th.pending && th.pending[0];
        if (!ev) return;
        const t = Number(ev.due);
        const at = isFinite(t) && t > 0 ? t : now;
        if (!due || at < due) due = at;
      });
    }
    if (!due) return;
    /* 最长 30 秒回一次表：页面隐藏 / 手机浏览器冻结定时器后也能尽快补算 */
    let delay = Math.max(40, due - now);
    if (delay > 30000) delay = 30000;
    UI.tickTimer = setTimeout(function () {
      UI.tickTimer = 0;
      tick();
    }, delay);
  }
  function tick() {
    if (POV) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('qchat', tickLocked).then(function (ran) { if (ran === false) scheduleTick(); }, function () { scheduleTick(); });
      return;
    }
    tickLocked();
  }
  function tickLocked() {
    if (POV) return;
    const uiAlive = alive();
    if (!uiAlive && !DB) { try { loadDb(); } catch (e) {} }
    if (!DB) { scheduleTick(); return; }
    if (appOff('qchat')) {
      let stale = false;
      Object.keys(DB.threads || {}).forEach(function (cid) {
        const th = DB.threads[cid];
        if (th && Array.isArray(th.pending) && th.pending.length) { th.pending = []; stale = true; }
      });
      if (stale) { if (uiAlive) saveSoon(); else saveNow(); }
      scheduleTick();
      return;
    }
    let changed = false;
    let anyIncoming = false;
    let anyFresh = false;
    const now = Date.now();
    const cids = Object.keys(DB.threads);
    cids.forEach(function (cid) {
      const th = DB.threads[cid];
      if (!th || !th.pending || !th.pending.length) return;
      if (!contactExists(cid)) {
        /* qchat 账号关闭时保留待发队列（暂停），联系人被删除才清掉 */
        const rec = (Y.contacts && typeof Y.contacts.get === 'function') ? Y.contacts.get(cid) : null;
        if (rec) return;
        th.pending = []; changed = true; return;
      }
      if (!chatPermCan('reply', 'qchat', cid)) { th.pending = []; changed = true; return; }
      const visible = activeChatVisible(cid);
      let guard = 0;
      while (th.pending.length && th.pending[0].due <= now && guard++ < 30) {
        const ev = th.pending.shift();
        const res = applyPending(cid, th, ev, now, visible);
        changed = true;
        if (res.incoming) anyIncoming = true;
        if (res.fresh && !mutedOn(cid)) anyFresh = true;
      }
    });
    if (changed) {
      if (uiAlive) saveSoon(); else saveNow();
      if (uiAlive) {
        if (UI.activeCid && UI.chatEl && UI.chatEl.classList.contains('open')) {
          renderChatMessages({});
        }
        renderPane();
        updateNavBadge();
        if (UI.sheet && UI.sheet.type === 'packet-info') renderLayer();
      }
      if (uiAlive && anyIncoming && anyFresh) playBlip();
    }
    scheduleTick();
  }

  /* ---------------- 语音 / 图片 文件 ---------------- */
  let qcCamStream = null;
  function stopQcCam() {
    if (qcCamStream) {
      try { qcCamStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      qcCamStream = null;
    }
  }
  function qcCamGum(constraints, ms) {
    return new Promise(function (resolve, reject) {
      let done = false;
      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error('camera-timeout'));
      }, ms || 8000);
      try {
        navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
          if (done) {
            try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
            return;
          }
          done = true;
          clearTimeout(timer);
          resolve(stream);
        }, function (err) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(err);
        });
      } catch (e) {
        if (!done) { done = true; clearTimeout(timer); reject(e); }
      }
    });
  }
  function qcCamFallback() {
    if (!UI.camOpen) return;
    stopQcCam();
    UI.camError = '无法打开相机';
    renderQcCam();
  }
  function renderQcCam() {
    if (!UI.app) return;
    let el = UI.app.querySelector('#qc-cam-layer');
    if (!UI.camOpen) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'qc-cam-layer';
      el.className = 'qc-cam';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', '拍摄');
      UI.app.appendChild(el);
    }
    const shot = UI.camShot || '';
    const err = UI.camError || '';
    const topRight = shot || err
      ? '<span class="qc-cam-sp" aria-hidden="true"></span>'
      : '<button type="button" class="qc-cam-btn" data-qc="cam-flip" aria-label="切换镜头">' + IC.camera + '</button>';
    let body;
    if (shot) {
      body = '<div class="qc-cam-preview"><img src="' + esc(shot) + '" alt="拍摄预览"></div>' +
        '<div class="qc-cam-actions"><button type="button" class="qc-cam-act" data-qc="cam-retake">重拍</button><button type="button" class="qc-cam-act primary" data-qc="cam-send">发送</button></div>';
    } else if (err) {
      body = '<div class="qc-cam-view qc-cam-error">' +
          '<span class="qc-cam-err-ic" aria-hidden="true">' + IC.camera + '</span>' +
          '<b>' + esc(err) + '</b>' +
          '<p>可以重新尝试打开相机，或改用系统相机 / 从相册选一张图片发送。</p>' +
        '</div>' +
        '<div class="qc-cam-actions">' +
          '<button type="button" class="qc-cam-act" data-qc="cam-retry">重试</button>' +
          '<button type="button" class="qc-cam-act" data-qc="cam-pick-file">相册</button>' +
          '<button type="button" class="qc-cam-act primary" data-qc="cam-fallback">系统相机</button>' +
        '</div>';
    } else {
      body = '<div class="qc-cam-view"><video class="qc-cam-video' + (UI.camFacing === 'user' ? ' is-front' : '') + '" autoplay playsinline muted></video></div>' +
        '<div class="qc-cam-actions"><button type="button" class="qc-cam-shutter" data-qc="cam-shot" aria-label="拍照"><i></i></button></div>';
    }
    el.innerHTML = '<div class="qc-cam-top">' +
        '<button type="button" class="qc-cam-btn" data-qc="cam-close" aria-label="关闭相机">' + IC.close + '</button>' +
        '<b>拍摄</b>' + topRight +
      '</div>' + body;
  }
  function startQcCam() {
    stopQcCam();
    if (!UI.camOpen || UI.camShot || UI.camError || !UI.app) return;
    const video = UI.app.querySelector('.qc-cam-video');
    if (!video) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') { qcCamFallback(); return; }
    const want = UI.camFacing === 'user' ? 'user' : 'environment';
    const onOk = function (stream) {
      if (!UI.app || !UI.camOpen || UI.camShot || UI.camError) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return;
      }
      qcCamStream = stream;
      const v = UI.app.querySelector('.qc-cam-video');
      if (!v) return;
      try { v.srcObject = stream; } catch (e) {}
      try { const pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    };
    const onErr = function () {
      if (!UI.camOpen) return;
      if (want !== 'user') {
        qcCamGum({ video: true, audio: false }, 8000).then(onOk).catch(qcCamFallback);
        return;
      }
      qcCamFallback();
    };
    qcCamGum({ video: { facingMode: want }, audio: false }, 8000).then(onOk).catch(onErr);
  }
  function openQcCam() {
    closePanels();
    if (!UI.app) return;
    /* 浏览器完全不给 getUserMedia（例如非安全上下文）时，直接退回 capture 文件框 */
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      const ti = UI.app.querySelector('#qc-cam');
      if (ti) { ti.value = ''; ti.click(); }
      return;
    }
    stopQcCam();
    UI.camOpen = true;
    UI.camShot = '';
    UI.camError = '';
    UI.camFacing = 'environment';
    renderQcCam();
    startQcCam();
  }
  function closeQcCam() {
    stopQcCam();
    UI.camOpen = false;
    UI.camShot = '';
    UI.camError = '';
    UI.camFacing = 'environment';
    renderQcCam();
  }
  function qcCamTakeShot() {
    const video = UI.app && UI.app.querySelector('.qc-cam-video');
    if (!video || !video.videoWidth) { toast('相机还没准备好'); return; }
    const vw = video.videoWidth, vh = video.videoHeight;
    const max = 1280;
    const k = Math.min(1, max / Math.max(vw, vh));
    const w = Math.max(1, Math.round(vw * k));
    const h = Math.max(1, Math.round(vh * k));
    let data = '';
    try {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(video, 0, 0, w, h);
      data = cv.toDataURL('image/jpeg', 0.82);
    } catch (e) { data = ''; }
    if (!data || data.indexOf('data:image/') !== 0) { toast('拍照失败，请重试'); return; }
    stopQcCam();
    UI.camShot = data;
    renderQcCam();
  }
  function qcCamSendShot() {
    if (!UI.camShot || !alive() || !UI.activeCid) return;
    const data = UI.camShot;
    const targetCid = UI.activeCid;
    stopQcCam();
    UI.camOpen = false;
    UI.camShot = '';
    UI.camError = '';
    UI.camFacing = 'environment';
    renderQcCam();
    if (UI.activeCid !== targetCid) return;
    const ref = holdMedia(data, 'qchat-img');
    if (!ref) { toast('图片保存失败，请重试'); return; }
    closeSheet();
    closePanels();
    sendPayload({ kind: 'image', src: ref, text: '图片', sticker: 0 }, '', {});
    saveSoon();
  }
  function uiFileAccept(v) {
    if (!UI.app) return;
    const inp = UI.app.querySelector('#qc-file');
    if (inp) { inp.accept = v; inp.multiple = false; }
  }
  function uiFilePick(v, multiple) {
    if (!UI.app) return;
    const inp = UI.app.querySelector('#qc-file');
    if (inp) { inp.accept = v; inp.multiple = !!multiple; inp.value = ''; inp.click(); }
  }
  function onFileChange(e) {
    const inp = e.target;
    if (!inp || (inp.id !== 'qc-file' && inp.id !== 'qc-cam')) return;
    if (inp.id === 'qc-cam') UI.fileMode = 'chat-img';
    const files = Array.prototype.slice.call(inp.files || []);
    const file = files[0];
    inp.value = '';
    if (!file) return;
    if (UI.fileMode === 'chat-video') {
      const V = window.Y && window.Y.video;
      if (!V || !V.mimeOk(file)) { toast('请选择视频文件'); return; }
      toast('正在处理视频…', 1200);
      V.roomNote(file.size).then(function (note) {
        if (note) { toast(note); return null; }
        return V.peek(file).then(function (meta) {
          return V.save(file, meta && meta.poster, 'qchat-video').then(function (saved) {
            if (!alive()) return;
            closePanels();
            sendPayload({ kind: 'video', src: saved.video, poster: saved.poster, dur: meta ? (Number(meta.dur) || 0) : 0, text: '视频' }, '', {});
            saveSoon();
          });
        });
      }).catch(function () { toast('这段视频没发出去，可能太大或格式不支持'); });
      return;
    }
    if (UI.fileMode === 'look-nav') {
      if (!/^image\//i.test(file.type || '')) { toast('请选择图片文件'); return; }
      processAlphaImage(file, 160).then(function (dataUrl) {
        if (!alive()) return;
        const ref = holdMedia(dataUrl, 'qchat-nav');
        DB.look.navIcons[UI.fileTab || 'msg'] = ref;
        saveNow();
        applyLookTheme();
        renderTabs();
        renderLayer();
        toast('底部栏图标已更新');
      }, function () { toast('图片读取失败，换一张试试'); });
      return;
    }
    if (UI.fileMode === 'look-frame') {
      if (!/^image\//i.test(file.type || '')) { toast('请选择图片文件'); return; }
      processAlphaImage(file, 320).then(function (dataUrl) {
        if (!alive()) return;
        const ref = holdMedia(dataUrl, 'qchat-frame');
        DB.look.avatarFrame = ref;
        saveNow();
        UI.lastMeAvatarKey = '';
        applyLookTheme();
        renderTop();
        renderTabs();
        renderPane();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        renderLayer();
        toast('头像挂件已更新');
      }, function () { toast('图片读取失败，换一张试试'); });
      return;
    }
    if (UI.fileMode === 'look-chat-bg' || UI.fileMode === 'chat-bg') {
      if (!/^image\//i.test(file.type || '')) { toast('请选择图片文件'); return; }
      const isGlobal = UI.fileMode === 'look-chat-bg';
      const cid = UI.fileCid || UI.activeCid || '';
      compressFile(file, 1600, 0.86).then(function (dataUrl) {
        if (!alive()) return;
        const ref = holdMedia(dataUrl, 'qchat-bg');
        if (isGlobal) DB.look.chatBg = ref;
        else if (cid) { if (!DB.look.chatBgBy) DB.look.chatBgBy = {}; DB.look.chatBgBy[cid] = ref; }
        saveNow();
        applyChatBg();
        renderLayer();
        toast(isGlobal ? '聊天背景已应用到全部会话' : '当前会话背景已更新');
      }, function (err) {
        toast(err && err.message === 'too big' ? '图片太大了，换一张小一点的' : '图片读取失败，换一张试试');
      });
      return;
    }
    if (UI.fileMode === 'look-ring') {
      if (!/^audio\//i.test(file.type || '')) { toast('请选择音频文件'); return; }
      if (file.size > 4 * 1024 * 1024) { toast('音频太大了，请选 4MB 以内的文件'); return; }
      const fr = new FileReader();
      fr.onerror = function () { toast('音频读取失败'); };
      fr.onload = function () {
        if (!alive()) return;
        const dataUrl = String(fr.result || '');
        if (!dataUrl) { toast('音频读取失败'); return; }
        const cr = DB.look.callRing;
        if (cr.list.length >= 12) { toast('最多添加 12 首铃声'); return; }
        const ref = holdMedia(dataUrl, 'qchat-ring');
        const id = 'rt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        cr.list.push({ id: id, name: String(file.name || '自定义铃声').slice(0, 40), ref: ref, at: Date.now() });
        cr.activeId = id;
        cr.on = true;
        saveNow();
        renderLayer();
        toast('来电铃声已添加');
      };
      fr.readAsDataURL(file);
      return;
    }
    if (UI.fileMode === 'peer-avatar') {
      const pcid = UI.fileCid || UI.activeCid;
      const C = window.Y && window.Y.contacts;
      if (!pcid || !C || typeof C.setAvatar !== 'function') { toast('联系人信息不可用'); return; }
      compressFile(file, 320, 0.86).then(function (dataUrl) {
        if (!alive()) return;
        const nickEl = UI.app.querySelector('#qc-peer-name');
        const tmpNick = nickEl ? nickEl.value : null;
        if (!C.setAvatar(pcid, dataUrl)) { toast('头像没保存上，请稍后再试'); return; }
        if (UI.sheet && UI.sheet.type === 'peer-edit') {
          renderLayer();
          const n2 = UI.app.querySelector('#qc-peer-name');
          if (n2 && tmpNick != null) n2.value = tmpNick;
        }
        toast('联系人头像已更新');
      }, function () { toast('图片读取失败，换一张试试'); });
      return;
    }
    if (UI.fileMode === 'avatar') {
      compressFile(file, 320, 0.86).then(function (dataUrl) {
        if (!alive()) return;
        const ID = identityApi();
        if (ID && typeof ID.setAvatar === 'function') {
          if (!ID.setAvatar('chat', 'me', dataUrl, {})) { toast('头像没保存上，请稍后再试'); return; }
          DB.profile.avatar = '';
        } else {
          DB.profile.avatar = holdMedia(dataUrl, 'qchat-ava');
        }
        saveNow();
        UI.lastMeAvatarKey = '';
        renderTop();
        renderDrawer();
        if (UI.sheet && UI.sheet.type === 'look') renderLayer();
        if (UI.sheet && UI.sheet.type === 'profile-edit') {
          const nickEl = UI.app.querySelector('#qc-prof-nick');
          const signEl = UI.app.querySelector('#qc-prof-sign');
          const tmpNick = nickEl ? nickEl.value : null;
          const tmpSign = signEl ? signEl.value : null;
          renderLayer();
          const n2 = UI.app.querySelector('#qc-prof-nick');
          const s2 = UI.app.querySelector('#qc-prof-sign');
          if (n2 && tmpNick != null) n2.value = tmpNick;
          if (s2 && tmpSign != null) s2.value = tmpSign;
        }
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        if (UI.tab === 'me') renderMePage();
        hydrateMedia(UI.app);
        toast('头像已更新');
      }, function () { toast('图片读取失败，换一张试试'); });
      return;
    }
    if (UI.fileMode === 'zone-img') {
      if (!UI.postImgs) UI.postImgs = [];
      const remain = Math.max(0, 9 - UI.postImgs.length);
      const picked = files.filter(function (f) { return /^image\//i.test(f.type || ''); }).slice(0, remain);
      if (!picked.length) { toast(remain ? '请选择图片文件' : '最多选 9 张图片'); return; }
      if (files.length > remain) toast('最多 9 张图片，多出的已忽略');
      Promise.all(picked.map(function (f) {
        return compressFile(f, 1280, 0.82).catch(function () { return ''; });
      })).then(function (list) {
        if (!alive()) return;
        let failed = 0;
        list.forEach(function (dataUrl) {
          if (dataUrl && UI.postImgs.length < 9) UI.postImgs.push(holdMedia(dataUrl, 'qchat-zone'));
          else if (!dataUrl) failed++;
        });
        if (failed) toast('有图片读取失败，已跳过');
        if (UI.sheet && UI.sheet.type === 'post') renderLayer();
        else openSheet('post');
      });
      return;
    }
    if (UI.fileMode === 'look-home-bg') {
      if (!/^image\//i.test(file.type || '')) { toast('请选择图片文件'); return; }
      compressFile(file, 1600, 0.86).then(function (dataUrl) {
        if (!alive()) return;
        DB.look.homeBg = holdMedia(dataUrl, 'qchat-home');
        saveNow();
        applyLookTheme();
        renderLayer();
        toast('主页图片已更新');
      }, function (err) {
        toast(err && err.message === 'too big' ? '图片太大了，换一张小一点的' : '图片读取失败，换一张试试');
      });
      return;
    }
    if (UI.fileMode === 'zone-bg') {
      if (!/^image\//i.test(file.type || '')) { toast('请选择图片文件'); return; }
      compressFile(file, 1600, 0.86).then(function (dataUrl) {
        if (!alive()) return;
        DB.look.zoneBg = holdMedia(dataUrl, 'qchat-zone-bg');
        saveNow();
        applyZoneBg();
        renderLayer();
        toast('空间背景已更新');
      }, function (err) {
        toast(err && err.message === 'too big' ? '图片太大了，换一张小一点的' : '图片读取失败，换一张试试');
      });
      return;
    }
    if (!UI.activeCid) return;
    const targetCid = UI.activeCid;
    compressFile(file, 1280, 0.82).then(function (dataUrl) {
      if (!alive()) return;
      /* 压缩期间切了聊天：别把这张图写进新联系人的会话 */
      if (UI.activeCid !== targetCid) return;
      const ref = holdMedia(dataUrl, 'qchat-img');
      closeSheet();
      sendPayload({ kind: 'image', src: ref, text: '图片', sticker: 0 }, '', {});
      closePanels();
      saveSoon();
    }, function (err) {
      toast(err && err.message === 'too big' ? '图片太大了，换一张小一点的' : '图片读取失败，换一张试试');
    });
  }

  /* ---------------- 点击 / 输入事件 ---------------- */
  /* 消息多选：底部批量转发 / 收藏 / 删除（复用共用底栏） */
  function qchatStartSelect(startMid) {
    const md = H.msgActions;
    if (!md || !md.startSelect || !UI.chatEl) return;
    if (UI.selectCtl) { UI.selectCtl.stop(); UI.selectCtl = null; }
    const box = UI.chatEl.querySelector('#qc-msgs');
    const th = threadOf(UI.activeCid, false);
    if (!box || !th) return;
    const ctl = md.startSelect(box, {
      itemSelector: '.qc-msg[data-mid]',
      onForward: function (els) {
        const picked = [];
        els.forEach(function (el) {
          const m = findMsg(th, el.getAttribute('data-mid'));
          if (m && m.kind !== 'poke') picked.push(m);
        });
        if (!picked.length) return;
        if (md.pickForward) md.pickForward(picked, 'qchat');
        else {
          let ok = 0;
          picked.forEach(function (p) { if (H.forwardToChat && H.forwardToChat(p, 'qchat')) ok++; });
          toast(ok ? '已转发到聊天' : '这些内容转发不了');
        }
      },
      onFav: function (els) {
        const now = Date.now();
        els.forEach(function (el) {
          const m = findMsg(th, el.getAttribute('data-mid'));
          if (m) m.fav = now;
        });
        saveNow();
        renderChatMessages({});
        renderPane();
        toast('已收藏');
      },
      onDelete: function (els) {
        const ids = {};
        els.forEach(function (el) {
          const id = el.getAttribute('data-mid');
          if (id) ids[id] = 1;
        });
        th.msgs = th.msgs.filter(function (m) { return !m || !ids[m.id]; });
        saveNow();
        renderChatMessages({});
        renderPane();
        toast('已删除');
      },
      onExit: function () { if (UI.selectCtl === ctl) UI.selectCtl = null; }
    });
    if (!ctl) return;
    UI.selectCtl = ctl;
    let startEl = null;
    if (startMid) {
      const safe = window.CSS && CSS.escape ? CSS.escape(String(startMid)) : String(startMid).replace(/"/g, '');
      startEl = box.querySelector('.qc-msg[data-mid="' + safe + '"]');
    }
    ctl.start(startEl);
  }

  function onClick(e) {
    const inLayer = e.target && e.target.closest && e.target.closest('#qc-layer');
    if (!inLayer && Date.now() < UI.suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const tapTarget = e.target;
    if (UI.panel && tapTarget && tapTarget.closest && !tapTarget.closest('.qc-compose')) {
      closePanels();
    }
    /* 动态里的聊天截图卡：点开放大（复用动态的独立 lightbox，多张可切换） */
    if (tapTarget && tapTarget.closest && tapTarget.closest('[data-shotview]')) {
      const svCard = tapTarget.closest('[data-shotview]');
      const svHost = svCard.closest('[data-pid]');
      const svPid = svHost ? svHost.getAttribute('data-pid') : '';
      const svPost = svPid ? zonePostById(svPid) : null;
      const svList = svPost ? (Array.isArray(svPost.shots) && svPost.shots.length ? svPost.shots : (svPost.shot && typeof svPost.shot === 'object' ? [svPost.shot] : [])).filter(function (x) { return x && Array.isArray(x.msgs) && x.msgs.length; }) : [];
      const svIdx = Number(String(svCard.getAttribute('data-shotview') || '').split('|')[1]) || 0;
      if (svList.length && H && typeof H.openShotViewer === 'function' && H.openShotViewer(svList, svIdx, svPost ? svPost.cid : '')) return;
    }
    const el = e.target.closest('[data-qc]');
    if (!el) return;
    const qc = el.getAttribute('data-qc');
    const cidAttr = el.getAttribute('data-cid') || '';
    switch (qc) {
      case 'load-more-msgs':
        qcLoadOlder();
        break;
      case 'exit':
        if (typeof H.closePanel === 'function') H.closePanel();
        break;
      case 'tab':
        closePanels();
        switchTab(el.getAttribute('data-tab'));
        break;
      case 'search-toggle': {
        UI.searchOpen = !UI.searchOpen;
        if (!UI.searchOpen) {
          UI.search = '';
          const inp0 = UI.app.querySelector('#qc-search');
          if (inp0) inp0.value = '';
          renderPane();
        }
        renderTop();
        if (UI.searchOpen) {
          const inp1 = UI.app.querySelector('#qc-search');
          if (inp1) { try { inp1.focus(); } catch (err) {} }
        }
        break;
      }
      case 'open-my-status': {
        closePanels();
        closeDrawer();
        syncBattery();
        const mm = myMood();
        UI.statusPage = statusPageForMood(mm);
        openSheet('my-status');
        break;
      }
      case 'open-drawer':
      case 'drawer-open':
      case 'open-me':
        openMe();
        break;
      case 'close-me':
        closeMe();
        break;
      case 'zone-settings':
        openSheet('zone-look');
        break;
      case 'zone-love':
        openSheet('zone-love');
        break;
      case 'zone-notice':
        openSheet('zone-notice');
        break;
      case 'zone-notice-read':
        if (zoneSetReadAt(Date.now())) {
          renderZonePane();
          renderLayer();
          toast('已全部已读');
        }
        break;
      case 'zone-notice-jump': {
        const pid = el.getAttribute('data-pid') || '';
        const at = Number(el.getAttribute('data-at')) || 0;
        if (at && zoneSetReadAt(at)) renderZonePane();
        closeSheet();
        if (UI.tab !== 'zone') switchTab('zone');
        setTimeout(function () { zoneScrollToPost(pid); }, 60);
        break;
      }
      case 'zone-open-look':
        openSheet('look');
        break;
      case 'zone-bg-upload':
        UI.fileMode = 'zone-bg';
        uiFilePick('image/*', false);
        break;
      case 'zone-bg-clear':
        DB.look.zoneBg = '';
        saveNow();
        applyZoneBg();
        renderLayer();
        toast('已恢复默认纯白背景');
        break;
      case 'zone-more':
        openSheet('top-menu');
        break;
      case 'zone-album':
        openSheet('gallery');
        break;
      case 'zone-favs':
        openSheet('favorites');
        break;
      case 'zone-feed': {
        const pane = UI.app.querySelector('#qc-pane-zone');
        const acts = UI.app.querySelector('.qc-zone-acts');
        if (pane && acts && acts.scrollIntoView) {
          try { acts.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (err) { pane.scrollTop = Math.max(0, acts.offsetTop - 8); }
        }
        break;
      }
      case 'zone-compose':
        UI.postText = '';
        UI.postImgs = [];
        UI.postPickerOpen = false;
        UI.postPickerTab = 'sticker';
        openSheet('post');
        break;
      case 'zone-photo':
        UI.postText = '';
        UI.postImgs = [];
        UI.postPickerOpen = false;
        UI.postPickerTab = 'sticker';
        UI.fileMode = 'zone-img';
        uiFilePick('image/*', true);
        break;
      case 'zone-view-img': {
        const pid = el.getAttribute('data-pid') || '';
        const idx = Number(el.getAttribute('data-i')) || 0;
        const post = zonePostById(pid);
        const list = post ? (Array.isArray(post.imgs) && post.imgs.length ? post.imgs : (post.img ? [post.img] : [])) : [];
        if (list[idx]) openSheet('image', { src: list[idx], text: '动态图片' });
        break;
      }
      case 'zone-comment-focus': {
        const pid = el.getAttribute('data-pid') || '';
        UI.commentText = '';
        UI.commentPickerOpen = false;
        UI.commentPickerTab = 'emoji';
        if (UI.sheet) closeSheet();
        openSheet('zone-comment', { pid: pid });
        break;
      }
      case 'zone-comment-submit': {
        const pid = (UI.sheet && UI.sheet.pid) || '';
        const inp = UI.app.querySelector('#qc-comment-text');
        if (addZoneComment(pid, inp ? inp.value : '')) {
          UI.commentText = '';
          UI.commentPickerOpen = false;
          closeSheet();
        }
        break;
      }
      case 'zone-menu':
        openSheet('zone-menu', { pid: el.getAttribute('data-pid') || '' });
        break;
      case 'zone-post-delete': {
        const pid = el.getAttribute('data-pid') || '';
        closeSheet();
        confirmBox('删除说说', '删除这条说说？', '删除').then(function (ok) {
          if (!ok || !alive()) return;
          DB.zonePosts = (DB.zonePosts || []).filter(function (x) { return x.id !== pid; });
          if (DB.zoneLikes.indexOf(pid) >= 0) toggleArr(DB.zoneLikes, pid);
          if (DB.zoneLikeVia) delete DB.zoneLikeVia[pid];
          if (DB.zoneComments) delete DB.zoneComments[pid];
          saveNow();
          renderZonePane();
          toast('已删除');
        });
        break;
      }
      case 'sheet-stk-toggle': {
        const mode = el.getAttribute('data-mode') === 'comment' ? 'comment' : 'post';
        const layer = UI.app.querySelector('#qc-layer');
        const cur = layer ? layer.querySelector(mode === 'comment' ? '#qc-comment-text' : '#qc-post-text') : null;
        if (cur) {
          if (mode === 'comment') UI.commentText = String(cur.value || '').slice(0, 120);
          else UI.postText = String(cur.value || '').slice(0, 500);
        }
        if (mode === 'comment') UI.commentPickerOpen = !UI.commentPickerOpen;
        else UI.postPickerOpen = !UI.postPickerOpen;
        renderLayer();
        break;
      }
      case 'sheet-stk-tab': {
        const mode = el.getAttribute('data-mode') === 'comment' ? 'comment' : 'post';
        const tab = el.getAttribute('data-tab') || '';
        if (mode === 'comment') UI.commentPickerTab = tab;
        else UI.postPickerTab = tab;
        const box = UI.app.querySelector('.qc-sheet-stk[data-mode="' + mode + '"]');
        if (box) box.outerHTML = sheetStkPickerHtml(mode);
        break;
      }
      case 'sheet-stk-pick': {
        const mode = el.getAttribute('data-mode') === 'comment' ? 'comment' : 'post';
        const list = (UI.sheetStkFlat && UI.sheetStkFlat[mode]) || [];
        const it = list[Number(el.getAttribute('data-i'))];
        if (!it) break;
        if (it.src) {
          if (mode !== 'post') break;
          if (!Array.isArray(UI.postImgs)) UI.postImgs = [];
          if (UI.postImgs.length >= 9) { toast('最多 9 张图片'); break; }
          UI.postImgs.push(it.src);
          renderLayer();
          break;
        }
        const txt = String(it.text || '').slice(0, 120);
        if (!txt) break;
        const ta = UI.app.querySelector(mode === 'comment' ? '#qc-comment-text' : '#qc-post-text');
        if (!ta) break;
        const max = mode === 'comment' ? 120 : 500;
        const focused = document.activeElement === ta;
        const st = focused && typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
        const en = focused && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
        const next = (String(ta.value || '').slice(0, st) + txt + String(ta.value || '').slice(en)).slice(0, max);
        ta.value = next;
        if (mode === 'comment') UI.commentText = next; else UI.postText = next;
        const pos = Math.min(next.length, st + txt.length);
        try { ta.focus(); ta.setSelectionRange(pos, pos); } catch (e) {}
        break;
      }
      case 'post-img': {
        UI.fileMode = 'zone-img';
        uiFilePick('image/*', true);
        break;
      }
      case 'post-img-remove': {
        const ri = Number(el.getAttribute('data-i'));
        if (Array.isArray(UI.postImgs) && ri >= 0 && ri < UI.postImgs.length) {
          UI.postImgs.splice(ri, 1);
        }
        renderLayer();
        break;
      }
      case 'post-submit': {
        const ta = UI.app.querySelector('#qc-post-text');
        const text = String(ta ? ta.value : UI.postText || '').trim().slice(0, 500);
        const imgs = (UI.postImgs || []).slice(0, 9);
        if (!text && !imgs.length) {
          toast('写点什么再发表吧');
          if (ta) { try { ta.focus(); } catch (err) {} }
          break;
        }
        if (!Array.isArray(DB.zonePosts)) DB.zonePosts = [];
        const post = { id: uid('zp'), text: text, img: imgs[0] || '', imgs: imgs, at: Date.now() };
        DB.zonePosts.push(post);
        if (DB.zonePosts.length > 50) DB.zonePosts.splice(0, DB.zonePosts.length - 50);
        UI.postText = '';
        UI.postImgs = [];
        UI.postPickerOpen = false;
        saveNow();
        try {
          if (H.social && typeof H.social.onMyQchatPost === 'function') H.social.onMyQchatPost(post);
        } catch (e) {}
        closeSheet();
        if (UI.tab !== 'zone') switchTab('zone'); else renderPane();
        if (UI.tab === 'zone') {
          const pane = UI.app.querySelector('#qc-pane-zone');
          if (pane) pane.scrollTop = 0;
        }
        toast('已发布');
        break;
      }
      case 'me-album':
        openSheet('gallery');
        break;
      case 'me-favs':
        openSheet('favorites');
        break;
      case 'me-files':
        openSheet('files');
        break;
      case 'me-wallet':
        openSheet('wallet');
        break;
      case 'me-look':
        openSheet('look');
        break;
      case 'me-profile':
        openSheet('profile-edit');
        break;
      case 'me-avatar':
        UI.fileMode = 'avatar';
        uiFilePick('image/*', false);
        break;
      case 'me-settings':
        openSheet('settings');
        break;
      case 'toggle-search':
        break;
      case 'drawer-close':
        closeDrawer();
        break;
      case 'drawer-edit':
        closeDrawer();
        openSheet('profile-edit');
        break;
      case 'drawer-look':
        closeDrawer();
        openSheet('look');
        break;
      case 'menu-look':
        closeSheet();
        openSheet('look');
        break;
      case 'chat-bg-open':
        closeSheet();
        if (UI.activeCid) openSheet('chat-bg', { cid: UI.activeCid });
        break;
      case 'look-nav-upload': {
        UI.fileMode = 'look-nav';
        UI.fileTab = el.getAttribute('data-tab') || 'msg';
        const fi = UI.app.querySelector('#qc-file');
        if (fi) { fi.accept = 'image/*'; fi.value = ''; fi.click(); }
        break;
      }
      case 'look-nav-reset': {
        const tab = el.getAttribute('data-tab') || 'msg';
        if (DB.look.navIcons[tab]) { DB.look.navIcons[tab] = ''; saveNow(); applyLookTheme(); renderTabs(); renderLayer(); toast('已恢复默认图标'); }
        break;
      }
      case 'look-nav-color': {
        const v = el.getAttribute('data-val') || '';
        DB.look.navColor = v;
        saveNow();
        applyLookTheme();
        renderTabs();
        renderLayer();
        break;
      }
      case 'look-avatar-upload': {
        UI.fileMode = 'avatar';
        const fa = UI.app.querySelector('#qc-file');
        if (fa) { fa.accept = 'image/*'; fa.value = ''; fa.click(); }
        break;
      }
      case 'look-frame-upload': {
        UI.fileMode = 'look-frame';
        const ff = UI.app.querySelector('#qc-file');
        if (ff) { ff.accept = 'image/*'; ff.value = ''; ff.click(); }
        break;
      }
      case 'look-frame-clear':
        DB.look.avatarFrame = '';
        saveNow();
        UI.lastMeAvatarKey = '';
        applyLookTheme();
        renderTop(); renderTabs(); renderPane();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        renderLayer();
        toast('已移除头像挂件');
        break;
      case 'look-bubble-color': {
        const v = el.getAttribute('data-val') || '';
        DB.look.bubbleColor = v;
        saveNow();
        applyLookTheme();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        renderLayer();
        break;
      }
      case 'look-chatbg-upload': {
        UI.fileMode = 'look-chat-bg';
        UI.fileCid = '';
        const fb = UI.app.querySelector('#qc-file');
        if (fb) { fb.accept = 'image/*'; fb.value = ''; fb.click(); }
        break;
      }
      case 'look-chatbg-clear':
        DB.look.chatBg = '';
        saveNow();
        applyChatBg();
        renderLayer();
        toast('已恢复默认聊天背景');
        break;
      case 'chat-call': {
        const c = UI.activeCid;
        if (c) startCall(c, 'voice');
        break;
      }
      case 'chat-call-video': {
        const c = UI.activeCid;
        if (c) startCall(c, 'video');
        break;
      }
      case 'chat-call-hang': {
        const c = UI.activeCid;
        if (c) startCall(c, 'voice', true);
        break;
      }
      case 'look-theme': {
        const th = el.getAttribute('data-theme') || 'blue';
        const pal = LOOK_THEMES[th];
        if (pal) {
          DB.look.theme = th;
          DB.look.colors = { accent: pal.accent, bg: pal.bg, card: pal.card };
        }
        saveNow();
        applyLookTheme();
        renderLayer();
        renderTop();
        toast('主题已切换');
        break;
      }
      case 'look-homebg-upload':
        UI.fileMode = 'look-home-bg';
        uiFilePick('image/*', false);
        break;
      case 'look-homebg-clear':
        DB.look.homeBg = '';
        saveNow();
        applyLookTheme();
        renderLayer();
        toast('已恢复默认主页背景');
        break;
      case 'look-callring-toggle': {
        DB.look.callRing.on = !DB.look.callRing.on;
        if (!DB.look.callRing.on) stopCallRing();
        saveNow();
        renderLayer();
        toast(DB.look.callRing.on ? '来电铃声已开启' : '来电铃声已关闭');
        break;
      }
      case 'look-ring-pick': {
        DB.look.callRing.activeId = el.getAttribute('data-id') || '';
        saveNow();
        renderLayer();
        break;
      }
      case 'look-ring-upload': {
        UI.fileMode = 'look-ring';
        uiFilePick('audio/*', false);
        break;
      }
      case 'look-ring-del': {
        const id = el.getAttribute('data-id') || '';
        const cr = DB.look.callRing;
        cr.list = cr.list.filter(function (x) { return x.id !== id; });
        if (cr.activeId === id) cr.activeId = '';
        saveNow();
        renderLayer();
        toast('已删除铃声');
        break;
      }
      case 'look-ring-test':
        previewCallRing();
        break;
      case 'look-reset': {
        stopCallRing();
        DB.look = Q.normDb({}).look;
        saveNow();
        applyLookTheme();
        applyChatBg();
        renderTop(); renderTabs(); renderPane();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        renderLayer();
        toast('已恢复默认装扮');
        break;
      }
      case 'chat-bg-upload': {
        UI.fileMode = 'chat-bg';
        UI.fileCid = el.getAttribute('data-cid') || UI.activeCid || '';
        const fc = UI.app.querySelector('#qc-file');
        if (fc) { fc.accept = 'image/*'; fc.value = ''; fc.click(); }
        break;
      }
      case 'chat-bg-clear': {
        const c = el.getAttribute('data-cid') || UI.activeCid || '';
        if (c && DB.look.chatBgBy) delete DB.look.chatBgBy[c];
        saveNow();
        applyChatBg();
        renderLayer();
        toast('已跟随全局背景');
        break;
      }
      case 'open-top-menu':
        openSheet('top-menu');
        break;
      case 'menu-go-contacts':
        closeSheet(); switchTab('contacts');
        break;
      case 'menu-edit-profile':
        closeSheet(); openSheet('profile-edit');
        break;
      case 'menu-open-drawer':
        closeSheet(); openMe();
        break;
      case 'search-clear': {
        UI.search = '';
        const inp = UI.app.querySelector('#qc-search');
        if (inp) { inp.value = ''; try { inp.focus(); } catch (err) {} }
        const sw = UI.app.querySelector('.qc-search');
        if (sw) sw.classList.remove('has');
        const x = UI.app.querySelector('#qc-search-x');
        if (x) x.hidden = true;
        renderPane();
        break;
      }
      case 'msg-filter':
        UI.msgFilter = el.getAttribute('data-f') || 'all';
        renderMsgPane();
        break;
      case 'open-chat':
        e.stopPropagation();
        closePanels();
        closeMe();
        closeSheet();
        openChat(cidAttr || el.getAttribute('data-cid'));
        break;
      case 'contact-row': {
        const c = el.getAttribute('data-cid') || '';
        if (!c || !contactExists(c)) break;
        openSheet('contact-info', { cid: c });
        break;
      }
      case 'contact-chat':
        closeSheet();
        openChat(el.getAttribute('data-cid') || '');
        break;
      case 'contact-poke': {
        const c = el.getAttribute('data-cid') || '';
        closeSheet();
        if (UI.activeCid && UI.activeCid !== c) {} /* 仍允许戳非当前联系人 */
        if (c && contactExists(c)) {
          if (UI.activeCid === c) sendPoke(c, 'me');
          else {
            const th = threadOf(c, true);
            appendMsg(c, { from: 'me', kind: 'poke', text: pickPokeAction(c), at: Date.now() });
            if (DB.prefs.autoReply && chatPermCan('reply', 'qchat', c) && Q.planPokeBack(Math.random, 58)) schedulePokeBack(c);
            saveSoon();
            toast('已戳了戳 ' + contactName(c));
            renderPane();
          }
        }
        break;
      }
      case 'contact-special': {
        const c = el.getAttribute('data-cid') || '';
        if (c) { toggleArr(DB.prefs.special, c); saveNow(); renderLayer(); renderPane(); toast(specialOn(c) ? '已设为特别关心' : '已取消特别关心'); }
        break;
      }
      case 'contact-pin': {
        const c = el.getAttribute('data-cid') || '';
        if (c) { toggleArr(DB.prefs.pinned, c); saveNow(); renderLayer(); renderPane(); }
        break;
      }
      case 'zone-like': {
        const pid = el.getAttribute('data-pid') || '';
        if (!pid) break;
        const liked = DB.zoneLikes.indexOf(pid) >= 0;
        toggleArr(DB.zoneLikes, pid);
        if (DB.zoneLikeVia) delete DB.zoneLikeVia[pid];
        saveSoon();
        closeSheet();
        renderZonePane();
        toast(liked ? '已取消赞' : '已赞');
        break;
      }
      case 'thread-pin': {
        const c = el.getAttribute('data-cid') || '';
        if (c) { toggleArr(DB.prefs.pinned, c); saveNow(); }
        closeSheet(); renderPane();
        break;
      }
      case 'thread-read': {
        const c = el.getAttribute('data-cid') || '';
        const th = threadOf(c, false);
        if (th) { th.unread = 0; saveNow(); }
        closeSheet(); renderPane();
        break;
      }
      case 'thread-mute': {
        const c = el.getAttribute('data-cid') || '';
        if (c) {
          if (!Array.isArray(DB.prefs.muted)) DB.prefs.muted = [];
          toggleArr(DB.prefs.muted, c);
          saveNow();
          toast(mutedOn(c) ? '已开启消息免打扰' : '已取消消息免打扰');
        }
        closeSheet(); renderPane();
        break;
      }
      case 'chat-mute': {
        const c = UI.activeCid;
        if (c) {
          if (!Array.isArray(DB.prefs.muted)) DB.prefs.muted = [];
          toggleArr(DB.prefs.muted, c);
          saveNow();
          toast(mutedOn(c) ? '已开启消息免打扰' : '已取消消息免打扰');
        }
        closeSheet(); renderPane();
        break;
      }
      case 'view-media': {
        const src = el.getAttribute('data-src') || '';
        const text = el.getAttribute('data-text') || '图片';
        if (src) openSheet('image', { src: src, text: text });
        break;
      }
      case 'thread-delete': {
        const c = el.getAttribute('data-cid') || '';
        closeSheet();
        confirmBox('删除会话', '删除与 ' + contactName(c) + ' 的聊天记录？', '删除').then(function (ok) {
          if (!ok || !alive()) return;
          delete DB.threads[c];
          if (UI.activeCid === c) closeChat();
          saveNow(); renderPane(); updateNavBadge();
          toast('已删除会话');
        });
        break;
      }
      case 'chat-back':
        closeChat();
        break;
      case 'peer-info':
      case 'chat-info': {
        closeSheet();
        if (UI.activeCid) openSheet('contact-info', { cid: UI.activeCid });
        break;
      }
      case 'peer-status': {
        const c = UI.activeCid;
        if (!c) break;
        UI.statusPick = metaOf(c).presence || 'online';
        openSheet('status', { cid: c });
        break;
      }
      case 'contact-status': {
        const c = el.getAttribute('data-cid') || cidAttr;
        if (!c) break;
        UI.statusPick = metaOf(c).presence || 'online';
        const prevSheet = UI.sheet && UI.sheet.type === 'contact-info' ? { type: 'contact-info', cid: c } : null;
        openSheet('status', { cid: c, back: prevSheet });
        break;
      }
      case 'status-open-sheet': {
        UI.statusPick = myPresence();
        openSheet('status', { cid: '__me__', back: { type: 'my-status' } });
        break;
      }
      case 'status-menu':
        openSheet('status-menu', { back: { type: 'my-status' } });
        break;
      case 'status-page-dot':
        UI.statusPage = Math.max(0, Number(el.getAttribute('data-page')) || 0);
        renderLayer();
        break;
      case 'status-pill': {
        const mm = myMood();
        if (!mm) { openCustomStatus(); break; }
        UI.statusPage = statusPageForMood(mm);
        renderLayer();
        break;
      }
      case 'status-custom-open':
        openCustomStatus();
        break;
      case 'status-custom-emo': {
        const em = el.getAttribute('data-emoji') || '';
        if (!em) break;
        UI.customEmoji = em;
        const wrap = el.parentNode;
        if (wrap) Array.prototype.forEach.call(wrap.querySelectorAll('.qc-sc-emo'), function (b) { b.classList.toggle('on', b === el); });
        break;
      }
      case 'status-custom-save': {
        const inp = UI.app.querySelector('#qc-status-custom-input');
        const text = String(inp ? inp.value : '').trim().slice(0, 12);
        if (!text) { toast('先写一个状态'); if (inp) { try { inp.focus(); } catch (err) {} } break; }
        setMyMood({ id: 'custom', text: text, emoji: UI.customEmoji || '✨' });
        saveNow();
        UI.customEmoji = '';
        updateMyStatusUI();
        closeSheet();
        toast('自定义状态已保存');
        break;
      }
      case 'status-clear': {
        setMyMood(null);
        saveNow();
        updateMyStatusUI();
        closeSheet();
        toast('已清除心情状态');
        break;
      }
      case 'mood-pick': {
        const id = el.getAttribute('data-mood') || '';
        if (id === 'custom') { openCustomStatus(); break; }
        if (moodIds().indexOf(id) < 0) break;
        if (id === 'battery') syncBattery();
        setMyMood({ id: id });
        saveNow();
        renderLayer();
        updateMyStatusUI();
        break;
      }
      case 'status-pick': {
        const val = el.getAttribute('data-val') || 'online';
        const sh = UI.sheet || {};
        const c = sh.cid || UI.activeCid;
        UI.statusPick = val;
        if (c === '__me__') {
          setMyPresence(val);
          saveNow();
          updateMyStatusUI();
        } else if (c) {
          setPresence(c, val);
          saveNow();
          if (UI.activeCid === c && UI.chatEl) { renderChatHeader(); renderChatMessages({}); }
          renderPane();
        }
        renderLayer();
        break;
      }
      case 'zone-posts':
        openSheet('zone-posts');
        break;
      case 'zone-comments':
        openSheet('zone-comments');
        break;
      case 'zone-share': {
        const pid = el.getAttribute('data-pid') || '';
        if (pid) openSheet('share-zone', { pid: pid });
        break;
      }
      case 'zone-share-send': {
        const c = el.getAttribute('data-cid') || '';
        const pid = el.getAttribute('data-pid') || '';
        if (!c || !pid || !contactExists(c)) break;
        const post = zoneAllPosts(Date.now()).filter(function (x) { return x.id === pid; })[0];
        if (!post) { closeSheet(); break; }
        const shareText = '转发动态：' + (post.text || '[图片]');
        appendMsg(c, { from: 'me', kind: 'text', text: shareText, at: Date.now() });
        if (DB.prefs.autoReply && chatPermCan('reply', 'qchat', c)) scheduleReply(c, shareText, {});
        saveNow();
        closeSheet();
        openChat(c);
        toast('已转发');
        break;
      }
      case 'zone-back':
        switchTab('msg');
        break;
      case 'chat-menu':
        closePanels();
        openSheet('chat-menu');
        break;
      case 'chat-edit-peer':
        if (POV) { closeSheet(); toast('请到桌面 qchat 里修改账号资料'); break; }
        if (UI.activeCid) openSheet('peer-edit', { cid: UI.activeCid });
        break;
      case 'peer-avatar': {
        const pc = (UI.sheet && UI.sheet.cid) || UI.activeCid;
        if (!pc) break;
        UI.fileMode = 'peer-avatar';
        UI.fileCid = pc;
        uiFileAccept('image/*');
        const pai = UI.app.querySelector('#qc-file');
        if (pai) { pai.value = ''; pai.click(); }
        break;
      }
      case 'peer-avatar-reset': {
        const pc = (UI.sheet && UI.sheet.cid) || UI.activeCid;
        const C = window.Y && window.Y.contacts;
        if (!pc || !C || typeof C.setAvatar !== 'function') { toast('联系人信息不可用'); break; }
        const nickEl = UI.app.querySelector('#qc-peer-name');
        const tmpNick = nickEl ? nickEl.value : null;
        if (!C.setAvatar(pc, '')) { toast('头像没恢复上，请稍后再试'); break; }
        if (UI.sheet && UI.sheet.type === 'peer-edit') {
          renderLayer();
          const n2 = UI.app.querySelector('#qc-peer-name');
          if (n2 && tmpNick != null) n2.value = tmpNick;
        }
        toast('已恢复默认头像');
        break;
      }
      case 'peer-save': {
        const pc = (UI.sheet && UI.sheet.cid) || UI.activeCid;
        const C = window.Y && window.Y.contacts;
        if (!pc || !C || typeof C.setAccountNick !== 'function') { toast('联系人信息不可用'); break; }
        const inp = UI.app.querySelector('#qc-peer-name');
        const name = String(inp ? inp.value : '').trim().slice(0, 16);
        const canon = contactName(pc);
        closeSheet();
        if (!C.setAccountNick(pc, 'qchat', name === canon ? '' : name)) { toast('账号昵称没保存上，请稍后再试'); break; }
        toast(name && name !== canon ? 'qchat 账号昵称已更新；仍显示通讯录昵称「' + canon + '」' : '已恢复默认，仍显示通讯录昵称「' + canon + '」');
        break;
      }
      case 'chat-special': {
        const c = UI.activeCid;
        if (c) { toggleArr(DB.prefs.special, c); saveNow(); }
        closeSheet(); renderPane();
        break;
      }
      case 'chat-pin': {
        const c = UI.activeCid;
        if (c) { toggleArr(DB.prefs.pinned, c); saveNow(); }
        closeSheet(); renderPane();
        break;
      }
      case 'chat-clear': {
        const c = UI.activeCid;
        closeSheet();
        confirmBox('清空聊天记录', '清空与 ' + contactName(c) + ' 的全部聊天记录？', '清空').then(function (ok) {
          if (!ok || !alive()) return;
          const th = threadOf(c, true);
          th.msgs = []; th.pending = []; th.unread = 0; th.draft = ''; th.updatedAt = 0;
          saveNow();
          if (UI.chatEl && UI.activeCid === c) {
            const ta = UI.chatEl.querySelector('#qc-input');
            if (ta) { ta.value = ''; autoGrow(ta); }
            updateComposerState();
            renderChatMessages({ force: true });
          }
          renderPane(); updateNavBadge();
          toast('已清空聊天记录');
        });
        break;
      }
      case 'msg-react-pick': {
        const midR = el.getAttribute('data-mid') || (UI.sheet && UI.sheet.mid);
        applyReact(midR, el.getAttribute('data-key') || '');
        break;
      }
      case 'msg-react-all': {
        const midA = el.getAttribute('data-mid') || (UI.sheet && UI.sheet.mid);
        openSheet('msg-react', { mid: midA });
        break;
      }
      case 'msg-react': {
        openSheet('msg-react', { mid: el.getAttribute('data-mid') });
        break;
      }
      case 'msg-react-clear': {
        const thC = threadOf(UI.activeCid, false);
        const mC = findMsg(thC, UI.sheet && UI.sheet.mid);
        if (mC && mC.react) {
          delete mC.react;
          saveNow();
          toast('已取消贴表情');
        }
        closeSheet();
        renderChatMessages({});
        renderPane();
        break;
      }
      case 'msg-menu-more': {
        UI.msgMenuMore = !UI.msgMenuMore;
        renderLayer();
        break;
      }
      case 'msg-quote': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        if (m) {
          let text = m.kind === 'text' || m.kind === 'emoji' ? m.text : Q.previewOf(m, { peerName: contactName(UI.activeCid) });
          text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
          UI.quote = { from: m.from === 'me' ? 'me' : 'ta', text: text };
        }
        closeSheet();
        UI.panel = '';
        syncPanels();
        UI.voiceMode = false;
        updateComposerState();
        updateQuoteBar();
        const ta = UI.chatEl && UI.chatEl.querySelector('#qc-input');
        if (ta) { try { ta.focus(); } catch (err) {} }
        break;
      }
      case 'msg-copy': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        if (m) copyText(m.text || '');
        closeSheet();
        break;
      }
      case 'msg-speak': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        closeSheet();
        if (m && H.msgActions) H.msgActions.speak(m.text || '', UI.activeCid || '');
        break;
      }
      case 'msg-forward': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        const cidF = UI.activeCid;
        closeSheet();
        if (!m) break;
        let payload = null;
        if (m.kind === 'video' && m.src) payload = { kind: 'video', img: m.src, poster: m.poster || '', dur: m.dur || 0, text: '视频' };
        else if (m.kind === 'image' && m.src) payload = { kind: 'image', img: m.src, text: m.text || '图片' };
        else if (m.kind === 'voice') payload = { kind: 'voice', dur: m.dur || 3, audio: m.audio || '', text: '[语音]' };
        else payload = { kind: 'text', text: Q.previewOf(m, { peerName: contactName(cidF) }) };
        if (H.msgActions) H.msgActions.forwardToChat(payload, 'qchat');
        break;
      }
      case 'msg-fav': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        if (m) {
          if (m.fav) delete m.fav; else m.fav = Date.now();
          saveNow();
          toast(m.fav ? '已收藏' : '已取消收藏');
        }
        closeSheet();
        renderChatMessages({});
        renderPane();
        break;
      }
      case 'msg-album': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        closeSheet();
        if (m && m.src && H.msgActions) H.msgActions.saveToAlbum(m.src, m.text || '表情包');
        break;
      }
      case 'msg-select': {
        const midSel = UI.sheet && UI.sheet.mid;
        closeSheet();
        qchatStartSelect(midSel);
        break;
      }
      case 'msg-recall': {
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, UI.sheet && UI.sheet.mid);
        if (m && m.from === 'me') {
          m.recalled = true;
          saveNow();
          closeSheet();
          renderChatMessages({});
          renderPane();
          toast('已撤回');
        }
        break;
      }
      case 'msg-delete': {
        const th = threadOf(UI.activeCid, false);
        if (th && UI.sheet && UI.sheet.mid) {
          th.msgs = th.msgs.filter(function (x) { return x.id !== UI.sheet.mid; });
          saveNow();
        }
        closeSheet();
        renderChatMessages({});
        renderPane();
        break;
      }
      case 'msg-info': {
        const mid = UI.sheet && UI.sheet.mid;
        closeSheet();
        if (mid) openSheet('packet-info', { mid: mid });
        break;
      }
      case 'quote-cancel':
        UI.quote = null;
        updateQuoteBar();
        break;
      case 'emoji-toggle':
        if (UI.voiceMode) { UI.voiceMode = false; updateComposerState(); }
        if (UI.panel === 'emoji') {
          setPanel('');
        } else {
          UI.emojiTab = 'emoji';
          UI.emojiGroup = '';
          UI.emojiSrc = '';
          setPanel('emoji');
        }
        break;
      case 'cam-close':
        closeQcCam();
        break;
      case 'cam-flip':
        if (UI.camOpen && !UI.camShot && !UI.camError) {
          UI.camFacing = UI.camFacing === 'user' ? 'environment' : 'user';
          stopQcCam();
          renderQcCam();
          startQcCam();
        }
        break;
      case 'cam-shot':
        qcCamTakeShot();
        break;
      case 'cam-retake':
        if (UI.camOpen) { UI.camShot = ''; UI.camError = ''; renderQcCam(); startQcCam(); }
        break;
      case 'cam-retry':
        if (UI.camOpen) { UI.camShot = ''; UI.camError = ''; renderQcCam(); startQcCam(); }
        break;
      case 'cam-send':
        qcCamSendShot();
        break;
      case 'cam-fallback': {
        closeQcCam();
        const ci = UI.app && UI.app.querySelector('#qc-cam');
        if (ci) { UI.fileMode = 'chat-img'; ci.value = ''; ci.click(); }
        break;
      }
      case 'cam-pick-file': {
        closeQcCam();
        UI.fileMode = 'chat-img';
        uiFileAccept('image/*');
        const cf = UI.app && UI.app.querySelector('#qc-file');
        if (cf) { cf.value = ''; cf.click(); }
        break;
      }
      case 'tool-image': {
        UI.fileMode = 'chat-img';
        uiFileAccept('image/*');
        closePanels();
        const ti = UI.app.querySelector('#qc-file');
        if (ti) { ti.value = ''; ti.click(); }
        break;
      }
      case 'tool-video': {
        UI.fileMode = 'chat-video';
        uiFileAccept('video/*');
        closePanels();
        const tv = UI.app.querySelector('#qc-file');
        if (tv) { tv.value = ''; tv.click(); }
        break;
      }
      case 'tool-camera':
        openQcCam();
        break;
      case 'tool-packet':
        closePanels();
        openSheet('packet');
        break;
      case 'plus-toggle':
        setPanel(UI.panel === 'plus' ? '' : 'plus');
        break;
      case 'panel-close':
        closePanels();
        break;
      case 'emoji-tab':
        UI.emojiTab = el.getAttribute('data-tab') || 'emoji';
        UI.emojiGroup = '';
        renderEmojiPanel();
        updateToolIcons();
        break;
      case 'emoji-src': {
        const nextSrc = el.getAttribute('data-src') || '';
        UI.emojiSrc = UI.emojiSrc === nextSrc ? '' : nextSrc;
        UI.emojiGroup = '';
        renderEmojiPanel();
        break;
      }
      case 'emoji-group': {
        const nextGroup = el.getAttribute('data-g') || '';
        UI.emojiGroup = UI.emojiGroup === nextGroup ? '' : nextGroup;
        renderEmojiPanel();
        break;
      }
      case 'pick-card': {
        const idx = Number(el.getAttribute('data-i'));
        const it = UI.emojiItems[idx];
        if (!it) break;
        if (it.kind === 'emoji') sendEmoji(it.text);
        else if (it.kind === 'image') sendSticker(it.src, it.text);
        else sendCardText(it.text);
        break;
      }
      case 'voice-toggle':
        UI.voiceMode = !UI.voiceMode;
        closePanels();
        updateComposerState();
        break;
      case 'voice-hold':
        /* 按住由 pointer 事件处理，这里只兜底提示 */
        if (!UI.recording) toast('按住说话，松开发送');
        break;
      case 'send':
        sendText();
        break;
      case 'plus-item': {
        const act = el.getAttribute('data-act') || '';
        if (act === 'transfer') {
          closePanels(); openSheet('transfer');
        } else if (act === 'poke') {
          closePanels();
          if (UI.activeCid) {
            sendPoke(UI.activeCid, 'me');
            toast('你戳了戳 ' + contactName(UI.activeCid));
          }
        } else if (POV && ['gift', 'fav', 'music', 'snow', 'wenxin', 'touch'].indexOf(act) >= 0) {
          closePanels();
          const names = { gift: '礼物', fav: '收藏', music: '音乐', snow: '雪迹', wenxin: '问心', touch: '触碰' };
          toast('请到桌面 qchat 里使用' + (names[act] || ''));
        } else if (act === 'gift') {
          const cid = UI.activeCid;
          closePanels();
          if (window.YanioChatQuick) window.YanioChatQuick.open('gift', { box: 'qchat', cid: cid });
        } else if (act === 'fav') {
          const cid = UI.activeCid;
          closePanels();
          if (typeof H.openFavPicker === 'function') H.openFavPicker({ box: 'qchat', cid: cid, name: contactName(cid) });
          else toast('收藏功能还没准备好');
        } else if (act === 'music' || act === 'snow' || act === 'wenxin' || act === 'touch') {
          const cid = UI.activeCid;
          closePanels();
          if (window.YanioChatQuick) window.YanioChatQuick.open(act, { box: 'qchat', cid: cid, name: contactName(cid) });
        }
        break;
      }
      case 'amt-preset': {
        const v = el.getAttribute('data-v') || '';
        const sh = UI.sheet;
        const inp = UI.app.querySelector(sh && sh.type === 'packet' ? '#qc-packet-amount' : '#qc-transfer-amount');
        if (inp) { inp.value = v; }
        const parent = el.parentNode;
        if (parent) Array.prototype.forEach.call(parent.querySelectorAll('.qc-amt-chip'), function (b) { b.classList.toggle('on', b === el); });
        break;
      }
      case 'packet-submit': {
        const amtEl = UI.app.querySelector('#qc-packet-amount');
        const bEl = UI.app.querySelector('#qc-packet-bless');
        const yuan = parseYuan(amtEl ? amtEl.value : '');
        if (!yuan) { toast('请输入正确的红包金额'); if (amtEl) { try { amtEl.focus(); } catch (err) {} } break; }
        const bless = String(bEl ? bEl.value : '').trim().slice(0, 30) || '恭喜发财，大吉大利';
        closeSheet();
        sendPacket(yuan, bless);
        break;
      }
      case 'transfer-submit': {
        const amtEl = UI.app.querySelector('#qc-transfer-amount');
        const nEl = UI.app.querySelector('#qc-transfer-note');
        const yuan = parseYuan(amtEl ? amtEl.value : '');
        if (!yuan) { toast('请输入正确的转账金额'); if (amtEl) { try { amtEl.focus(); } catch (err) {} } break; }
        const note = String(nEl ? nEl.value : '').trim().slice(0, 30);
        closeSheet();
        sendTransfer(yuan, note);
        break;
      }
      case 'profile-save': {
        const nickEl = UI.app.querySelector('#qc-prof-nick');
        const signEl = UI.app.querySelector('#qc-prof-sign');
        const nick = String(nickEl ? nickEl.value : '').trim().slice(0, 16);
        const sign = String(signEl ? signEl.value : '').trim().slice(0, 40);
        if (!nick) { toast('昵称不能为空'); if (nickEl) { try { nickEl.focus(); } catch (err) {} } break; }
        const ID = identityApi();
        if (ID && typeof ID.setName === 'function') {
          if (!ID.setName('chat', 'me', nick, { remember: true })) { toast('昵称没保存上，请稍后再试'); break; }
          DB.profile.nick = '我';
        } else {
          DB.profile.nick = nick;
        }
        DB.profile.sign = sign || '这个人很懒，什么都没写';
        saveNow();
        UI.lastMeAvatarKey = '';
        closeSheet();
        renderTop();
        if (UI.drawer) renderDrawer();
        if (UI.tab === 'me') renderMePage();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        renderPane();
        toast('资料已保存');
        break;
      }
      case 'edit-avatar':
        UI.fileMode = 'avatar';
        uiFileAccept('image/*');
        const avInp = UI.app.querySelector('#qc-file');
        if (avInp) { avInp.value = ''; avInp.click(); }
        break;
      case 'avatar-reset': {
        const pn = UI.app.querySelector('#qc-prof-nick');
        const ps = UI.app.querySelector('#qc-prof-sign');
        const tmpN = pn ? pn.value : null;
        const tmpS = ps ? ps.value : null;
        const ID = identityApi();
        if (ID && typeof ID.setAvatar === 'function') {
          try { ID.setAvatar('chat', 'me', '', {}); } catch (e) {}
        }
        DB.profile.avatar = '';
        saveNow();
        UI.lastMeAvatarKey = '';
        renderTop(); if (UI.drawer) renderDrawer(); renderLayer(); renderPane();
        if (UI.tab === 'me') renderMePage();
        const n2 = UI.app.querySelector('#qc-prof-nick');
        const s2 = UI.app.querySelector('#qc-prof-sign');
        if (n2 && tmpN != null) n2.value = tmpN;
        if (s2 && tmpS != null) s2.value = tmpS;
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        toast('已恢复默认头像');
        break;
      }
      case 'set-toggle': {
        const key = el.getAttribute('data-key') || '';
        if (['autoReply', 'readReceipt', 'enterSend', 'sound'].indexOf(key) < 0) break;
        DB.prefs[key] = !DB.prefs[key];
        saveNow();
        if (UI.drawer) renderDrawer();
        if (UI.sheet && UI.sheet.type === 'settings') renderLayer();
        if (UI.activeCid && UI.chatEl) renderChatMessages({});
        if (key === 'sound' && DB.prefs.sound) playBlip();
        toast((DB.prefs[key] ? '已开启' : '已关闭') + ({ autoReply: '自动回复', readReceipt: '已读显示', enterSend: '回车发送', sound: '消息提示音' })[key]);
        break;
      }
      case 'pace-tip':
        toast('在桌面「回复设置 → 回复」里调 qchat 的回复节奏');
        break;
      case 'set-speed':
        DB.prefs.speed = Q.cycleSpeed(DB.prefs.speed);
        saveNow();
        if (UI.drawer) renderDrawer();
        if (UI.sheet && UI.sheet.type === 'settings') renderLayer();
        toast('回复速度：' + Q.speedLabel(DB.prefs.speed));
        break;
      case 'clear-all':
        closeDrawer();
        confirmBox('清空聊天记录', '会清空所有好友的聊天记录和待回复消息，好友与资料保留。', '清空').then(function (ok) {
          if (!ok || !alive()) return;
          DB.threads = {};
          closeChat();
          closeSheet();
          closeMe();
          saveNow(); renderPane(); updateNavBadge();
          toast('已清空全部聊天记录');
        });
        break;
      case 'reset-prefs':
        confirmBox('恢复默认设置', '自动回复、回复速度、提示音等会恢复默认，聊天记录不受影响。', '恢复').then(function (ok) {
          if (!ok || !alive()) return;
          DB.prefs = Q.normPrefs({});
          saveNow();
          if (UI.drawer) renderDrawer();
          if (UI.sheet && UI.sheet.type === 'settings') renderLayer();
          if (UI.activeCid && UI.chatEl) renderChatMessages({});
          toast('已恢复默认设置');
        });
        break;
      case 'sheet-close':
        closeSheet();
        break;
      case 'view-img': {
        const mid = el.getAttribute('data-mid') || '';
        const th = threadOf(UI.activeCid, false);
        const m = findMsg(th, mid);
        if (m && m.src) openSheet('image', { src: m.src, text: m.text });
        break;
      }
      case 'play-voice':
        toggleVoicePlay(el.getAttribute('data-mid') || '');
        break;
      case 'view-card': {
        const mid = el.getAttribute('data-mid') || '';
        if (mid) { closePanels(); openSheet('packet-info', { mid: mid }); }
        break;
      }
      case 'open-url': {
        const url = el.getAttribute('data-url') || '';
        if (!/^https?:\/\//i.test(url)) break;
        e.preventDefault();
        try {
          if (typeof H.openUrl === 'function') H.openUrl(url);
          else if (typeof H.openApp === 'function') { H.openApp('browser'); }
        } catch (err) {}
        break;
      }
      case 'poke-ava': {
        if (!UI.activeCid) break;
        const now = Date.now();
        if (el.__qcTapAt && now - el.__qcTapAt < 340) {
          el.__qcTapAt = 0;
          sendPoke(UI.activeCid, 'me');
          toast('你戳了戳 ' + contactName(UI.activeCid));
        } else {
          el.__qcTapAt = now;
        }
        break;
      }
      default:
        break;
    }
  }
  function parseYuan(raw) {
    const s = String(raw == null ? '' : raw).replace(/[^\d.]/g, '');
    if (!s) return 0;
    const n = Number(s);
    if (!isFinite(n) || n <= 0) return 0;
    const cents = Math.round(n * 100);
    if (cents < 1 || cents > 20000000) return 0;
    return cents;
  }
  function copyText(text) {
    text = String(text || '');
    if (!text) return;
    const done = function () { toast('已复制'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        return;
      }
    } catch (e) {}
    fallbackCopy(text);
    done();
  }
  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.left = '-999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
    } catch (e) {}
  }

  function onInput(e) {
    const t = e.target;
    if (!t) return;
    const lookColor = t.getAttribute && t.getAttribute('data-look-color');
    if (lookColor) {
      const v = /^#[0-9a-fA-F]{6}$/.test(String(t.value || '')) ? String(t.value).toLowerCase() : '';
      if (lookColor === 'navColor') DB.look.navColor = v;
      else if (lookColor === 'bubbleColor') DB.look.bubbleColor = v;
      else if (lookColor === 'accent' || lookColor === 'bg' || lookColor === 'card') {
        DB.look.theme = 'custom';
        DB.look.colors[lookColor] = v;
      }
      applyLookTheme();
      saveSoon();
      if (lookColor === 'bubbleColor' && UI.activeCid && UI.chatEl) renderChatMessages({});
      return;
    }
    if (t.id === 'qc-search') {
      UI.search = String(t.value || '').slice(0, 40);
      const wrap = UI.app.querySelector('.qc-search');
      if (wrap) wrap.classList.toggle('has', !!UI.search);
      const x = UI.app.querySelector('#qc-search-x');
      if (x) x.hidden = !UI.search;
      renderPane();
      return;
    }
    if (t.id === 'qc-post-text') {
      UI.postText = String(t.value || '').slice(0, 500);
      return;
    }
    if (t.id === 'qc-comment-text') {
      UI.commentText = String(t.value || '').slice(0, 120);
      return;
    }
    if (t.id === 'qc-input') {
      autoGrow(t);
      updateComposerState();
      saveDraftSoon();
    }
  }
  function saveDraftSoon() {
    if (!UI.activeCid || !UI.chatEl) return;
    const ta = UI.chatEl.querySelector('#qc-input');
    const th = threadOf(UI.activeCid, false);
    if (!ta || !th) return;
    th.draft = String(ta.value || '').slice(0, Q.MAX_DRAFT);
    saveSoon();
  }
  function saveDraftNow() {
    if (!UI.activeCid || !UI.chatEl) return;
    const ta = UI.chatEl.querySelector('#qc-input');
    const th = threadOf(UI.activeCid, false);
    if (!ta || !th) return;
    th.draft = String(ta.value || '').slice(0, Q.MAX_DRAFT);
    saveNow();
  }
  function onKeyDown(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'qc-input' && e.key === 'Enter' && !e.isComposing) {
      const sendNow = e.ctrlKey || e.metaKey || (DB.prefs.enterSend && !e.shiftKey);
      if (sendNow) {
        e.preventDefault();
        sendText();
      }
      return;
    }
    if (t.id === 'qc-status-custom-input' && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const btn = UI.app && UI.app.querySelector('[data-qc="status-custom-save"]');
      if (btn) btn.click();
      return;
    }
  }
  function onFocusIn(e) {
    const t = e.target;
    if (t && t.id === 'qc-input' && UI.panel) closePanels();
  }
  function onContextMenu(e) {
    /* 长按计时器和 contextmenu 会先后触发：先取消计时器，同一目标弹层已开就不重开 */
    clearPress();
    const row = e.target.closest && e.target.closest('.qc-row[data-cid]');
    if (row && UI.tab === 'msg') {
      e.preventDefault();
      const cid = row.getAttribute('data-cid');
      UI.suppressClickUntil = Date.now() + 300;
      if (UI.sheet && UI.sheet.type === 'thread-menu' && UI.sheet.cid === cid) return;
      openSheet('thread-menu', { cid: cid });
      return;
    }
    const crow = e.target.closest && e.target.closest('.qc-crow[data-cid]');
    if (crow && UI.tab === 'contacts') {
      e.preventDefault();
      const cid = crow.getAttribute('data-cid');
      UI.suppressClickUntil = Date.now() + 300;
      if (UI.sheet && UI.sheet.type === 'contact-info' && UI.sheet.cid === cid) return;
      openSheet('contact-info', { cid: cid });
      return;
    }
    const msg = e.target.closest && e.target.closest('.qc-msg[data-mid]');
    if (msg && UI.activeCid) {
      e.preventDefault();
      const mid = msg.getAttribute('data-mid');
      UI.suppressClickUntil = Date.now() + 300;
      if (UI.sheet && UI.sheet.type === 'msg-menu' && UI.sheet.mid === mid) return;
      openSheet('msg-menu', { mid: mid });
    }
  }
  function onPointerDown(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const hold = t.closest('[data-qc="voice-hold"]');
    if (hold && UI.activeCid && UI.chatEl) {
      startRec(e);
      return;
    }
    if (Date.now() < UI.suppressClickUntil) return;
    if (UI.selectCtl && UI.selectCtl.active()) return;
    const row = t.closest('.qc-row[data-cid]');
    if (row && UI.tab === 'msg') {
      const cid = row.getAttribute('data-cid');
      UI.press = {
        timer: setTimeout(function () {
          const p = UI.press;
          UI.press = null;
          if (!alive() || !p) return;
          UI.suppressClickUntil = Date.now() + 420;
          if (UI.sheet && UI.sheet.type === 'thread-menu' && UI.sheet.cid === p.cid) return;
          openSheet('thread-menu', { cid: p.cid });
        }, 520),
        x: Number(e.clientX) || 0,
        y: Number(e.clientY) || 0,
        cid: cid
      };
      return;
    }
    const crow = t.closest('.qc-crow[data-cid]');
    if (crow && UI.tab === 'contacts') {
      const cid = crow.getAttribute('data-cid');
      UI.press = {
        timer: setTimeout(function () {
          const p = UI.press;
          UI.press = null;
          if (!alive() || !p) return;
          UI.suppressClickUntil = Date.now() + 420;
          if (UI.sheet && UI.sheet.type === 'contact-info' && UI.sheet.cid === p.cid) return;
          openSheet('contact-info', { cid: p.cid });
        }, 520),
        x: Number(e.clientX) || 0,
        y: Number(e.clientY) || 0,
        cid: cid
      };
      return;
    }
    const msg = t.closest('.qc-msg[data-mid]');
    if (msg && UI.activeCid && !t.closest('a')) {
      const mid = msg.getAttribute('data-mid');
      UI.press = {
        timer: setTimeout(function () {
          const p = UI.press;
          UI.press = null;
          if (!alive() || !p) return;
          UI.suppressClickUntil = Date.now() + 420;
          if (UI.sheet && UI.sheet.type === 'msg-menu' && UI.sheet.mid === p.mid) return;
          openSheet('msg-menu', { mid: p.mid });
        }, 480),
        x: Number(e.clientX) || 0,
        y: Number(e.clientY) || 0,
        mid: mid
      };
    }
  }
  function clearPress() {
    if (!UI.press) return;
    if (UI.press.timer) clearTimeout(UI.press.timer);
    UI.press = null;
  }
  function onWinPointerMove(e) {
    if (UI.press) {
      const dx = Math.abs((Number(e.clientX) || 0) - UI.press.x);
      const dy = Math.abs((Number(e.clientY) || 0) - UI.press.y);
      if (dx > 10 || dy > 10) clearPress();
    }
    if (UI.recording && UI.chatEl) {
      const dy = (Number(e.clientY) || 0) - UI.recording.startY;
      const cancel = dy < -56;
      if (cancel !== UI.recording.cancel) {
        UI.recording.cancel = cancel;
        const mask = UI.chatEl.querySelector('#qc-record-mask');
        const txt = mask && mask.querySelector('.qc-rec-txt');
        if (mask) mask.classList.toggle('cancel', cancel);
        if (txt) txt.textContent = cancel ? '松开取消' : '松开发送';
      }
    }
  }
  function onWinPointerUp() {
    clearPress();
    if (UI.recording) endRec(true);
  }
  function onWinPointerCancel() {
    clearPress();
    if (UI.recording) endRec(false);
  }
  function onWinKeyDown(e) {
    if (e.key !== 'Escape' || !alive()) return;
    if (UI.camOpen) {
      e.preventDefault(); e.stopPropagation();
      closeQcCam();
      return;
    }
    if (UI.sheet) {
      e.preventDefault(); e.stopPropagation();
      closeSheet();
      return;
    }
    if (UI.drawer) {
      e.preventDefault(); e.stopPropagation();
      closeDrawer();
      return;
    }
    if (UI.panel) {
      e.preventDefault(); e.stopPropagation();
      closePanels();
      return;
    }
  }

  /* ---------------- 生命周期 ---------------- */
  let spSwipe = null;
  function onStatusSwipeStart(e) {
    if (!alive() || !UI.sheet || UI.sheet.type !== 'my-status') { spSwipe = null; return; }
    const t = e.touches && e.touches[0];
    if (!t) { spSwipe = null; return; }
    if (e.target && e.target.closest && e.target.closest('.qc-sp-grid')) spSwipe = { x: t.clientX, y: t.clientY };
    else spSwipe = null;
  }
  function onStatusSwipeEnd(e) {
    if (!spSwipe) return;
    const t = e.changedTouches && e.changedTouches[0];
    const s = spSwipe;
    spSwipe = null;
    if (!t || !alive() || !UI.sheet || UI.sheet.type !== 'my-status') return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 44 || Math.abs(dy) > 40) return;
    const pages = moodPages();
    const next = (Number(UI.statusPage) || 0) + (dx < 0 ? 1 : -1);
    if (next < 0 || next >= pages.length) return;
    UI.statusPage = next;
    renderLayer();
  }
  function bindApp(app) {
    app.addEventListener('click', onClick);
    app.addEventListener('input', onInput);
    app.addEventListener('change', onFileChange);
    app.addEventListener('keydown', onKeyDown);
    app.addEventListener('focusin', onFocusIn);
    app.addEventListener('contextmenu', onContextMenu);
    app.addEventListener('pointerdown', onPointerDown);
    app.addEventListener('touchstart', onStatusSwipeStart, { passive: true });
    app.addEventListener('touchend', onStatusSwipeEnd, { passive: true });
  }
  function teardown() {
    clearTick();
    if (UI.selectCtl) { const c = UI.selectCtl; UI.selectCtl = null; c.stop(); }
    if (UI.saveTimer) { clearTimeout(UI.saveTimer); UI.saveTimer = 0; }
    if (UI.recTimer) { clearInterval(UI.recTimer); UI.recTimer = 0; }
    clearPress();
    stopVoicePlay();
    stopCallRing();
    stopQcCam();
    if (UI.app) {
      const camEl = UI.app.querySelector('#qc-cam-layer');
      if (camEl) camEl.remove();
    }
    UI.camOpen = false;
    UI.camShot = '';
    UI.camError = '';
    UI.camFacing = 'environment';
    if (UI.recording) endRec(false);
    if (DB) saveDb();
    if (UI.audioCtx) { try { UI.audioCtx.close(); } catch (e) {} UI.audioCtx = null; }
    UI.root = null;
    UI.app = null;
    UI.chatEl = null;
    UI.chatCid = '';
    UI.activeCid = '';
    UI.sheet = null;
    UI.drawer = false;
    UI.suppressClickUntil = 0;
    UI.postText = '';
    UI.postImgs = [];
    UI.lastMeAvatarKey = '';
    /* 面板关掉后把到点队列交给后台继续跑，不要停在「下次点开才补」 */
    scheduleTick();
  }
  function build(root) {
    teardown();
    loadDb();
    UI.root = root;
    UI.tab = 'msg';
    UI.view = 'tabs';
    UI.activeCid = '';
    UI.chatCid = '';
    UI.chatEl = null;
    UI.search = '';
    UI.searchOpen = false;
    UI.postText = '';
    UI.postImgs = [];
    UI.drawer = false;
    UI.sheet = null;
    UI.panel = '';
    UI.voiceMode = false;
    UI.quote = null;
    UI.recording = null;
    UI.voicePlay = null;
    root.innerHTML = shellHtml();
    UI.app = root.querySelector('.qc-app');
    if (!UI.app) return;
    bindApp(UI.app);
    applyLookTheme();
    syncBattery();
    renderTop();
    renderTabs();
    renderPane();
    scheduleTick();
    if (POV) {
      if (UI.app) UI.app.classList.add('qc-pov');
      return;
    }
    const hubT = H && H._hubAccountTarget;
    if (hubT && hubT.app === 'qchat') {
      H._hubAccountTarget = null;
      const wantCid = String(hubT.cid || '');
      if (Date.now() - (Number(hubT.at) || 0) < 30000 && wantCid && contactExists(wantCid)) openChat(wantCid);
    }
    const cbT = H && H._chatboxTarget;
    if (cbT && cbT.box === 'qchat') {
      H._chatboxTarget = null;
      if (!Number(cbT.at) || Date.now() - Number(cbT.at) <= 60000) {
        if (String(cbT.view || '') === 'zone') switchTab('zone');
        else {
          const wantCid = String(cbT.cid || '');
          if (wantCid && contactExists(wantCid)) openChat(wantCid);
        }
      }
    }
  }

  window.addEventListener('yanio:panel-close', function () { if (UI.root) teardown(); });
  window.addEventListener('yanio:contacts-changed', function () {
    if (!alive()) return;
    if (UI.activeCid && !contactExists(UI.activeCid)) {
      closeChat();
    } else if (UI.activeCid) {
      buildChat(UI.activeCid);
      renderChatMessages({ force: true });
      updateQuoteBar();
    }
    UI.lastMeAvatarKey = '';
    renderTop();
    renderPane();
    if (UI.drawer) renderDrawer();
    if (UI.sheet && (UI.sheet.type === 'contact-info' || UI.sheet.type === 'chat-menu' || UI.sheet.type === 'msg-menu' || UI.sheet.type === 'peer-edit')) renderLayer();
  });
  function onIdentityChanged() {
    if (!alive()) return;
    UI.lastMeAvatarKey = '';
    renderTop();
    renderPane();
    if (UI.activeCid && UI.chatEl) renderChatMessages({ force: true });
    if (UI.drawer) renderDrawer();
    if (UI.sheet && (UI.sheet.type === 'profile-edit' || UI.sheet.type === 'look')) renderLayer();
  }
  window.addEventListener('yanio:identity', onIdentityChanged);
  window.addEventListener('yanio-media-updated', function () {
    if (!alive()) return;
    hydrateMedia(UI.app);
    try { if (H && typeof H.hydrateShotCards === 'function') H.hydrateShotCards(UI.app); } catch (e) {}
    applyChatBg();
    applyHomeBg();
    if (UI.sheet && UI.sheet.type === 'look') renderLayer();
  });
  window.addEventListener('yanio-media-loaded', function () {
    if (!alive()) return;
    hydrateMedia(UI.app);
    try { if (H && typeof H.hydrateShotCards === 'function') H.hydrateShotCards(UI.app); } catch (e) {}
    applyChatBg();
    applyHomeBg();
    if (UI.sheet && UI.sheet.type === 'look') renderLayer();
  });
  window.addEventListener('yanio:qchat-changed', function () {
    if (!alive()) return;
    const ta = (UI.activeCid && UI.chatEl) ? UI.chatEl.querySelector('#qc-input') : null;
    const curDraft = ta ? String(ta.value || '') : null;
    loadDb();
    if (ta && curDraft != null && UI.activeCid) {
      const th = threadOf(UI.activeCid, false);
      if (th) th.draft = curDraft;
      if (th && !String(th.draft || '').trim()) th.draft = curDraft;
    }
    hydrateMedia(UI.app);
    renderTop();
    renderPane();
    if (UI.activeCid && UI.chatEl) renderChatMessages({});
    if (UI.drawer) renderDrawer();
    if (UI.sheet && (UI.sheet.type === 'post' || UI.sheet.type === 'zone-notice' || UI.sheet.type === 'zone-love' || UI.sheet.type === 'zone-look')) renderLayer();
    scheduleTick();
  });
  window.addEventListener('keydown', onWinKeyDown);
  window.addEventListener('pointermove', onWinPointerMove, { passive: true });
  window.addEventListener('pointerup', onWinPointerUp);
  window.addEventListener('pointercancel', onWinPointerCancel);
  window.addEventListener('storage', function (e) {
    if (!alive() || !e || e.key !== KEY) return;
    if (UI.activeCid && UI.chatEl) {
      const ta = UI.chatEl.querySelector('#qc-input');
      const curDraft = String(ta ? ta.value : '');
      loadDb();
      if (UI.activeCid) {
        const th = threadOf(UI.activeCid, false);
        if (ta && th && !curDraft && th.draft) { ta.value = th.draft; autoGrow(ta); }
      }
      renderChatMessages({});
    } else {
      loadDb();
    }
    renderTop();
    renderPane();
    if (UI.drawer) renderDrawer();
  });
  /* 回复设置改了心跳显示权限：开着的 qchat 会话立即重画（增删心标） */
  let qcHeartRepaint = 0;
  function onQcHeartPerm() {
    if (POV || !alive() || !UI.activeCid || !UI.chatEl) return;
    const now = Date.now();
    if (now - qcHeartRepaint < 80) return;
    qcHeartRepaint = now;
    try { renderChatMessages({ keepMsgScroll: true }); } catch (e) {}
  }
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chatperm.v1') onQcHeartPerm();
  });
  document.addEventListener('yanio:chatperm', onQcHeartPerm);

  /* 聊天页快捷功能（音乐 / 雪迹 / 问心 / 触碰）投递消息 */
  window.addEventListener('yanio:chatbox-route', function (e) {
    if (!alive()) return;
    const d = e && e.detail;
    if (!d || d.box !== 'qchat') return;
    if (H && H._chatboxTarget && Number(H._chatboxTarget.at) === Number(d.at)) H._chatboxTarget = null;
    if (String(d.view || '') === 'zone') { switchTab('zone'); return; }
    const cid = String(d.cid || '');
    if (cid && contactExists(cid)) openChat(cid);
  });
  window.addEventListener('yanio:qchat-quick-send', function (e) {
    if (!alive()) return;
    const d = e && e.detail;
    if (!d || !d.payload) return;
    const cid = String(d.cid || UI.activeCid || '');
    if (!cid || !contactExists(cid)) return;
    const from = d.from === 'ta' ? 'ta' : 'me';
    const wq = (d.payload && d.payload.wenxin) || null;
    const payload = Object.assign({}, d.payload, { from: from });
    const m = appendMsg(cid, payload);
    if (!m) return;
    d.handled = true;
    const th = threadOf(cid, true);
    th.updatedAt = Math.max(Number(th.updatedAt) || 0, m.at);
    if (from === 'me') {
      th.draft = '';
      saveNow();
      if (UI.activeCid === cid) {
        ensureAudio();
        renderChatMessages({ force: true });
        renderPane();
        updateNavBadge();
        if (payload.kind === 'wenxin' && wq && DB.prefs.autoReply) scheduleQchatWenxinAnswer(cid, th, wq);
        else if (payload.kind === 'music' && payload.music && (payload.music.invite || payload.music.inviteId)) { /* 一起听邀请由音乐模块答复 */ }
        else if (payload.kind !== 'touch' && DB.prefs.autoReply) scheduleReply(cid, '', {});
      } else {
        saveSoon();
        renderPane();
        updateNavBadge();
      }
    } else {
      th.lastReadAt = m.at;
      if (!activeChatVisible(cid)) th.unread = Math.min(999, (Number(th.unread) || 0) + 1);
      saveSoon();
      if (UI.activeCid === cid) renderChatMessages({});
      renderPane();
      updateNavBadge();
    }
  });

  /* 偷拿手机桥接：把 qchat 会话 / 空间转成通用口径，供桌面偷拿调度写入并标真实按键人 */
  function qcStealMsgs(cid) {
    try { if (!DB) loadDb(); } catch (e) {}
    const th = DB && DB.threads && DB.threads[cid];
    if (!th || !Array.isArray(th.msgs)) return [];
    const out = [];
    th.msgs.forEach(function (m) {
      if (!m || m.recalled || m.from === 'sys') return;
      const g = { from: m.from === 'me' ? 'me' : 'ta', kind: 'text', text: String(m.text || '') };
      if (m.viaPhone) g.viaPhone = 1;
      if (m.kind === 'text') {
        if (!g.text.trim()) return;
      } else if (m.kind === 'emoji') {
        g.kind = 'emoji';
        if (!g.text.trim()) return;
        if (m.big) g.big = 1;
      } else if (m.kind === 'image') {
        const src = String(m.src || '');
        if (!src) return;
        g.kind = m.sticker ? 'sticker' : 'image';
        g.src = src; g.img = src;
        if (m.sticker) g.sticker = 1;
        g.text = m.text || '';
      } else if (m.kind === 'voice') {
        g.kind = 'voice'; g.dur = Number(m.dur) || 3; g.audio = m.audio || ''; g.text = m.text || '语音';
      } else return;
      out.push(g);
    });
    return out;
  }
  function qcStealInject(cid, item, via) {
    try { if (!DB) loadDb(); } catch (e) {}
    if (!cid || !item) return null;
    const k = item.kind || 'text';
    let payload = null;
    if (k === 'text' || k === 'card') {
      const t = String(item.text || '').trim();
      if (!t) return null;
      payload = { kind: 'text', text: t.slice(0, 1000) };
    } else if (k === 'emoji') {
      const t = String(item.text || '').trim();
      if (!t) return null;
      payload = { kind: 'emoji', text: t.slice(0, 60) };
      if (item.big) payload.big = 1;
    } else if (k === 'sticker' || k === 'image' || k === 'gif') {
      const src = String(item.src || item.img || '').trim();
      if (src) {
        payload = { kind: 'image', src: src, text: String(item.text || '图片').slice(0, 60) };
        if (item.sticker || k === 'sticker') payload.sticker = 1;
      } else if (item.text) payload = { kind: 'text', text: String(item.text).slice(0, 1000) };
      else return null;
    } else if (k === 'voice') {
      payload = { kind: 'voice', dur: Math.max(1, Math.min(60, Number(item.dur) || 3)), audio: String(item.audio || '').slice(0, 300000), text: '语音' };
    } else return null;
    const at = Date.now();
    const m = appendMsg(cid, Object.assign({
      from: 'me', at: at, viaPhone: 1, viaSender: 'contact',
      viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
    }, payload), { silent: true });
    if (!m) return null;
    saveNow();
    try {
      if (alive()) {
        if (UI.activeCid === String(cid)) renderChatMessages({});
        renderPane();
        updateNavBadge();
      }
      window.dispatchEvent(new CustomEvent('yanio:qchat-changed', { detail: { cid: cid, steal: true } }));
    } catch (e) {}
    return m;
  }
  function qcStealMomentPosts(cid) {
    try { if (!DB) loadDb(); } catch (e) {}
    const out = [];
    (DB && DB.zoneFeedPosts || []).forEach(function (p) {
      if (!p || String(p.cid) !== String(cid)) return;
      const cmts = DB.zoneComments && Array.isArray(DB.zoneComments[p.id]) ? DB.zoneComments[p.id] : [];
      out.push({
        id: p.id, text: p.text || '', at: Number(p.at) || 0,
        liked: DB.zoneLikes.indexOf(p.id) >= 0,
        stolenComment: cmts.some(function (c) { return c && c.viaPhone && c.viaSender === 'contact'; })
      });
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out;
  }
  function qcStealZoneRefresh() {
    try { if (alive()) { renderZonePane(); renderPane(); } } catch (e) {}
  }
  H.stealBox = H.stealBox || {};
  H.stealBox.qchat = { list: qcStealMsgs, inject: qcStealInject };
  H.stealMomentBox = H.stealMomentBox || {};
  H.stealMomentBox.qchat = {
    posts: qcStealMomentPosts,
    like: function (cid, pid, via, force) {
      try { if (!DB) loadDb(); } catch (e) {}
      if (!DB) return false;
      const p = (DB.zoneFeedPosts || []).filter(function (x) { return x && x.id === pid && String(x.cid) === String(cid); })[0];
      if (!p) return false;
      if (!Array.isArray(DB.zoneLikes)) DB.zoneLikes = [];
      const has = DB.zoneLikes.indexOf(pid) >= 0;
      if (has && !force) return false;
      if (!has) DB.zoneLikes.push(pid);
      if (!DB.zoneLikeVia) DB.zoneLikeVia = {};
      DB.zoneLikeVia[pid] = {
        at: Date.now(), viaPhone: 1, viaSender: 'contact',
        viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
      };
      saveNow();
      qcStealZoneRefresh();
      return true;
    },
    comment: function (cid, pid, text, via) {
      try { if (!DB) loadDb(); } catch (e) {}
      if (!DB) return false;
      const p = (DB.zoneFeedPosts || []).filter(function (x) { return x && x.id === pid && String(x.cid) === String(cid); })[0];
      if (!p) return false;
      const t = String(text || '').trim().slice(0, 200);
      if (!t) return false;
      if (!DB.zoneComments) DB.zoneComments = {};
      if (!Array.isArray(DB.zoneComments[pid])) DB.zoneComments[pid] = [];
      DB.zoneComments[pid].push({
        id: uid('zc'), cid: 'me', text: t, at: Date.now(),
        viaPhone: 1, viaSender: 'contact',
        viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
      });
      if (DB.zoneComments[pid].length > 50) DB.zoneComments[pid].splice(0, DB.zoneComments[pid].length - 50);
      saveNow();
      qcStealZoneRefresh();
      return true;
    },
    post: function (cid, text, via) {
      try { if (!DB) loadDb(); } catch (e) {}
      if (!DB) return null;
      const t = String(text || '').trim().slice(0, 500);
      if (!t) return null;
      if (!Array.isArray(DB.zonePosts)) DB.zonePosts = [];
      const at = Date.now();
      const post = {
        id: uid('zp'), text: t, img: '', imgs: [], at: at, likes: 0, likers: [],
        viaPhone: 1, viaSender: 'contact',
        viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
      };
      DB.zonePosts.push(post);
      if (DB.zonePosts.length > 50) DB.zonePosts.splice(0, DB.zonePosts.length - 50);
      saveNow();
      qcStealZoneRefresh();
      return post;
    },
    refresh: qcStealZoneRefresh
  };

  if (H) {
    H.chatboxView = H.chatboxView || {};
    H.chatboxView.qchat = function (cid) {
      return !!(alive() && UI.activeCid && String(UI.activeCid) === String(cid) &&
        UI.chatEl && UI.chatEl.classList.contains('open'));
    };
    H.chatboxMarkRead = H.chatboxMarkRead || {};
    H.chatboxMarkRead.qchat = function (cid, at) {
      if (!DB) return;
      const th = threadOf(cid, false);
      if (!th) return;
      th.unread = 0;
      th.lastReadAt = Math.max(Number(th.lastReadAt) || 0, Number(at) || Date.now());
      saveSoon();
      if (alive() && UI.activeCid === cid) renderChatMessages({});
      if (alive()) { renderPane(); updateNavBadge(); }
    };
  }
  /* 后台收消息：脚本预热加载后就开始跑，不依赖面板打开；回前台 / 切回来立即补算 */
  if (typeof window !== 'undefined') {
    try { if (!DB) loadDb(); } catch (e) {}
    try { scheduleTick(); } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      try { if (!alive()) loadDb(); tick(); } catch (e) {}
    });
    window.addEventListener('focus', function () {
      try { if (!alive()) loadDb(); tick(); } catch (e) {}
    });
    window.addEventListener('pageshow', function () {
      try { if (!alive()) loadDb(); tick(); } catch (e) {}
    });
    window.addEventListener('storage', function (e) {
      if (alive() || !e || e.key !== KEY) return;
      try { loadDb(); tick(); } catch (err) {}
    });
    window.addEventListener('yanio:qchat-changed', function () {
      if (alive()) return;
      try { loadDb(); tick(); } catch (e) {}
    });
  }
  /* 七聊天框通话结束：往对应 QQ 会话补一条居中系统行 */
  function appendCallLine(cid, text, at) {
    if (!cid) return;
    const ts = Number(at) || Date.now();
    const m = appendMsg(cid, { from: 'sys', kind: 'text', text: String(text || ''), at: ts });
    if (!m) return;
    saveSoon();
    if (UI.activeCid === cid && UI.chatEl) renderChatMessages({});
    renderPane();
  }
  if (window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function' && !H.pov) {
    window.YanioChatCall.registerLogger('qchat', function (info) {
      if (info && info.cid) appendCallLine(info.cid, info.text, info.at);
    });
    if (typeof window.YanioChatCall.registerRing === 'function') {
      window.YanioChatCall.registerRing('qchat', {
        start: function () { startCallRing(); return true; },
        stop: function () { stopCallRing(); }
      });
    }
  }
  H.register('qchat', { title: 'qchat', build: build });
})();
