/* yanio · 桌面 tchat
   聊天页按 yoo（talkmaker 款）重做：浅蓝灰底、白/黄气泡、日期药丸与末条时间。
   联系人读取桌面通讯录、回复读取字卡库，聊天记录独立存 yanio.tchat.v1（按联系人分开），
   不读写站内聊天 yanio.chat.v1；自动回复沿用回复设置节奏与 chat 聊天框权限。 */
(function () {
  'use strict';
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const TC_KEY = 'yanio.tchat.v1';
  const UI = {
    root: null, cid: '', msgFromCid: '', msgFrom: null, loadingOlder: false,
    typing: {}, sheetOpen: false, emojiOpen: false, plusOpen: false,
    searchOpen: false, searchQuery: '', favOpen: false, favQuery: '', favItems: [], favShown: [],
    stkBook: 'preset', stkActive: 0, stkGroup: 'all', stkCats: [], stkPosCats: {}, stkFlat: [], stkEntries: [],
    stkRenderPos: 0, stkBig: false, stkAutoClose: true, stkTimer: 0,
    voiceMode: false, quote: null, selectCtl: null, lpDetach: null, draftTimer: 0, voiceHold: null
  };
  const CHAINS = {};
  /* 原生表情包功能页面：四类字卡 + 两本书 + 分组 + 大小表情 + 位置记忆（与其他聊天同口径） */
  const STK_CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];
  const STK_POS_KEY = 'yanio.stk.v1';
  const STK_CHUNK = 72;
  const REPLY_RULES = [
    [/晚安|睡了|好梦|要睡/, 'reply.晚安'],
    [/早安|早上好|早呀|^早$|刚醒|起床/, 'reply.早安'],
    [/午安|中午好|午饭/, 'reply.中午问候'],
    [/下午好/, 'reply.下午问候'],
    [/晚上好/, 'reply.晚上问候'],
    [/吃|饭|饿|奶茶|宵夜|零食|外卖/, 'reply.吃饭'],
    [/累|困|加班|辛苦|好忙|好烦/, 'reply.累了'],
    [/想你|想我|想见|抱抱|贴贴|亲亲/, 'reply.想你'],
    [/天气|下雨|好冷|好热|刮风|下雪/, 'reply.天气'],
    [/照片|自拍|拍照|相片/, 'reply.照片'],
    [/工作|上班|学习|作业|考试|会议|项目/, 'reply.工作'],
    [/谢谢|感谢|多谢|辛苦了/, 'reply.感谢'],
    [/哈哈|嘿嘿|笑死|好笑|hhh|233/i, 'reply.笑'],
    [/难过|伤心|哭了|不开心|委屈|emo|心累/i, 'reply.难过'],
    [/[?？]|吗$|为什么|怎么|什么|啥/, 'reply.疑问'],
    [/在吗|在不在|人呢/, 'reply.通用']
  ];
  const FALLBACK_REPLY = ['嗯，我在。', '然后呢？', '我在听。', '这样啊。', '慢慢说，不着急。'];

  /* 联系人手机视角（src/phone/home-host.js 声明 H.pov='ta'）：
     读写同一份 yanio.tchat.v1，只在读/写边界把「手机机主（联系人）」摆成 me、
     「对面（用户）」摆成 ta，原生渲染 / 长按 / 表情包 / 语音都原样复用。 */
  const POV = !!(H && H.pov === 'ta');
  function povOwnerCid() {
    try {
      const CC = C();
      if (CC && typeof CC.activeId === 'function') {
        const id = String(CC.activeId() || '');
        if (id) return id;
      }
    } catch (e) {}
    return 'ta';
  }
  function povUserName() {
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      let n = v && v.me ? String(v.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    try {
      const p = window.Y && window.Y.chat && typeof window.Y.chat.profile === 'function' ? window.Y.chat.profile() : null;
      let n = p && p.me ? String(p.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n.slice(0, 24);
    } catch (e) {}
    return '用户';
  }
  function povUserAvatar() {
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      if (v) return String(v.meAvatar || v.meAvatarRef || '');
    } catch (e) {}
    return '';
  }
  function povOwnerName(cid) {
    try {
      const CC = C();
      const n = CC && typeof CC.name === 'function' ? CC.name(cid || povOwnerCid(), 'chat') : '';
      if (n) return String(n);
    } catch (e) {}
    return '联系人';
  }
  function povSwapSide(from) {
    if (from === 'me') return 'ta';
    if (from === 'ta') return 'me';
    if (from === 'them') return 'me';
    return from;
  }
  function povViewDoc(d, cid) {
    if (!d || typeof d !== 'object') return d;
    const favs = povFavs() || {};
    if (Array.isArray(d.messages)) {
      d.messages = d.messages.map(function (m) {
        if (!m || typeof m !== 'object') return m;
        const o = Object.assign({}, m);
        o.from = povSwapSide(o.from);
        if (o.quote && o.quote.from) o.quote = Object.assign({}, o.quote, { from: povSwapSide(o.quote.from) });
        const fe = o.id ? favs[povFavKey(cid, o.id)] : null;
        if (fe && fe.at) o.fav = fe.at; else delete o.fav;
        return o;
      });
    }
    d.unread = 0;
    return d;
  }
  function povRawStore() {
    try {
      const raw = localStorage.getItem(TC_KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function povStoreOut(s) {
    if (!s || typeof s !== 'object') return s;
    const raw = povRawStore();
    const cid = povOwnerCid();
    const och = raw && raw.chats && raw.chats[cid] ? raw.chats[cid] : null;
    const orig = {};
    if (och && Array.isArray(och.messages)) och.messages.forEach(function (m) { if (m && m.id) orig[String(m.id)] = m; });
    const ch = s.chats && s.chats[cid];
    if (ch && typeof ch === 'object') {
      povWriteDraft(cid, ch.draft);
      ch.draft = och && och.draft ? och.draft : '';
      ch.unread = och && Number(och.unread) ? Number(och.unread) : 0;
      if (!Array.isArray(ch.messages)) ch.messages = [];
      const favs = povFavs();
      let favChanged = false;
      ch.messages = ch.messages.map(function (v) {
        if (!v || typeof v !== 'object') return v;
        const out = Object.assign({}, v);
        const o = v.id ? orig[String(v.id)] : null;
        const storedFrom = povSwapSide(v.from);
        out.from = storedFrom;
        if (v.quote && v.quote.from) out.quote = Object.assign({}, v.quote, { from: povSwapSide(v.quote.from) });
        if (o && o.fav) out.fav = o.fav; else delete out.fav;
        if (storedFrom === 'ta') {
          if (o) { if (o.viaPhone) out.viaPhone = 1; else delete out.viaPhone; }
          else out.viaPhone = 1;
        } else if (o && o.viaPhone) out.viaPhone = 1;
        else if (!o) delete out.viaPhone;
        if (favs && v.id) {
          const key = povFavKey(cid, v.id);
          const cur = favs[key];
          const viewFav = v.fav ? (Number(v.fav) || Date.now()) : 0;
          if (viewFav && (!cur || Number(cur.at) !== viewFav)) {
            favs[key] = {
              box: 'tchat', cid: String(cid), id: String(v.id), at: viewFav,
              msgAt: Number(v.at) || Date.now(), mine: storedFrom === 'ta',
              viaPhone: !!out.viaPhone,
              text: String(previewOf(v) || v.text || '[消息]').slice(0, 160)
            };
            favChanged = true;
          } else if (!viewFav && cur) {
            delete favs[key];
            favChanged = true;
          }
        }
        return out;
      });
      if (favChanged) { try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {} }
    }
    if (raw) {
      s.active = raw.active != null ? raw.active : '';
      s.pending = raw.pending && typeof raw.pending === 'object' ? raw.pending : {};
      s.topSearch = raw.topSearch;
    }
    return s;
  }
  function povMaybeCaught() {
    if (!POV) return;
    if (Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    try { toast(lines[Math.floor(Math.random() * lines.length)]); } catch (e) {}
    try { if (window.Y && Y.phoneData && typeof Y.phoneData.catchUsingPhone === 'function') Y.phoneData.catchUsingPhone('有人用你的手机发了消息'); } catch (e) {}
  }
  function povPhoneDoc() {
    try { return window.Y && Y.phoneData && typeof Y.phoneData.get === 'function' ? Y.phoneData.get() : null; } catch (e) { return null; }
  }
  function povReadDraft(cid) {
    const d = povPhoneDoc();
    if (!d || !d.boxDrafts || typeof d.boxDrafts !== 'object') return '';
    return String(d.boxDrafts['tchat:' + cid] || '');
  }
  function povWriteDraft(cid, val) {
    const d = povPhoneDoc();
    if (!d) return;
    if (!d.boxDrafts || typeof d.boxDrafts !== 'object' || Array.isArray(d.boxDrafts)) d.boxDrafts = {};
    const key = 'tchat:' + cid;
    const next = String(val || '').slice(0, 4000);
    const cur = String(d.boxDrafts[key] || '');
    if (cur === next) return;
    if (next) d.boxDrafts[key] = next; else delete d.boxDrafts[key];
    try { if (Y.phoneData && typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
  }
  function povFavKey(cid, id) { return 'tchat:' + String(cid) + ':' + String(id); }
  function povFavs() {
    const d = povPhoneDoc();
    if (!d) return null;
    if (!d.boxFavs || typeof d.boxFavs !== 'object' || Array.isArray(d.boxFavs)) d.boxFavs = {};
    return d.boxFavs;
  }

  function C() {
    try { return (window.Y && window.Y.contacts) || (H && H.contacts) || null; } catch (e) { return null; }
  }
  function chatContacts() {
    if (POV) return [{ id: povOwnerCid(), name: povUserName(), avatarSrc: povUserAvatar() }];
    const CC = C();
    let list = (CC && CC.list && CC.list()) || [];
    if (CC && typeof CC.accountOn === 'function') {
      list = list.filter(function (c) { return c && c.id && CC.accountOn(c.id, 'tchat'); });
    }
    return list;
  }
  function R() { try { return window.Y && window.Y.reply; } catch (e) { return null; } }
  function M() { try { return window.Y && window.Y.materials; } catch (e) { return null; } }
  function toast(msg, ms) {
    try { if (typeof H.toast === 'function') H.toast(msg, ms || 1600); } catch (e) {}
  }
  function alive() {
    return !!(UI.root && document.body.contains(UI.root) && H.current === 'tchat');
  }
  function appInstalled() {
    try { return !(H.appInstalled && !H.appInstalled('tchat')); } catch (e) { return true; }
  }
  function permCan(cap, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (!P || typeof P.can !== 'function') return true;
      return !!P.can(cap, 'tchat', cid || undefined);
    } catch (e) { return true; }
  }
  function markTchatActive(cid) {
    if (POV) return;
    try {
      const R0 = window.Y && window.Y.reply;
      if (R0 && typeof R0.markActiveBox === 'function') R0.markActiveBox('tchat', cid || UI.cid || undefined);
    } catch (e) {}
  }
  function viewingChat(cid) {
    if (!UI.root || H.current !== 'tchat') return false;
    if (document.hidden) return false;
    if (H.panel && H.panel.hidden) return false;
    if (String(UI.cid || '') !== String(cid || '')) return false;
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if ((vc && !vc.hidden) || (vp && !vp.hidden)) return false;
    return true;
  }
  function markTchatRead(cid, at) {
    cid = String(cid || '');
    if (!cid) return;
    const d = docOf(cid);
    let changed = false;
    if (Number(d.unread) || 0) { d.unread = 0; changed = true; }
    if (changed) saveDoc(cid, d);
    try {
      if (window.YanioControl && typeof window.YanioControl.clearNotify === 'function') {
        window.YanioControl.clearNotify('tchat-chat', '', at || Date.now(), cid);
      }
    } catch (e) {}
    if (changed) { try { if (H.badges && typeof H.badges.refresh === 'function') H.badges.refresh(); } catch (e) {} }
  }

  /* ---------------- 时间 / 文本 ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function timeStr(t) {
    const d = new Date(Number(t) || 0);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function dateStr(t) {
    const d = new Date(Number(t) || 0);
    const wk = ['日', '一', '二', '三', '四', '五', '六'];
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日星期' + wk[d.getDay()];
  }
  function uid() { return 'tc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function mediaSrc(ref) {
    if (!ref) return '';
    ref = String(ref);
    if (ref.indexOf('mref:') !== 0) return ref;
    try {
      const st = window.Y && window.Y.store;
      const m = st && st.media;
      if (m) {
        if (typeof m.src === 'function') { const u = m.src(ref); if (u) return u; }
        if (typeof m.raw === 'function') { const r = m.raw(ref); if (r) return r; }
      }
    } catch (e) {}
    return '';
  }
  function avatarUrl(cid) {
    if (POV) return povUserAvatar();
    try { const CC = C(); return CC && CC.avatarSrc ? CC.avatarSrc(cid) : ''; } catch (e) { return ''; }
  }
  function contactName(cid) {
    if (POV) return povUserName();
    try { const CC = C(); return (CC && CC.name && CC.name(cid, 'chat')) || '联系人'; } catch (e) { return '联系人'; }
  }
  /* 当前视角里「我」自己的显示名（桌面＝用户名片；手机视角＝联系人机主） */
  function tcMeName() {
    if (POV) return povOwnerName(UI.cid || povOwnerCid());
    try {
      const ID = window.Y && window.Y.store && window.Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      const n = v && v.me ? String(v.me).trim() : '';
      if (n && n !== '我' && n !== '序') return n;
    } catch (e) {}
    return '用户';
  }
  function personGlyph() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="p-head" cx="12" cy="8.2" r="3.3"/><path class="p-body" d="M6.1 19.8c0-3.7 2.7-5.7 5.9-5.7s5.9 2 5.9 5.7v.3H6.1z"/></svg>';
  }
  function avatarHtml(cid, cls) {
    const url = avatarUrl(cid);
    const inner = url ? '<img src="' + esc(url) + '" alt="">' : personGlyph();
    return '<span class="tc-ava' + (cls ? ' ' + cls : '') + '">' + inner + '</span>';
  }

  /* ---------------- 数据：tchat 独立的聊天记录（按联系人分开） ---------------- */
  function readStore() {
    let o = null;
    try { const raw = localStorage.getItem(TC_KEY); o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    if (!o || typeof o !== 'object') o = { v: 1, chats: {}, active: '' };
    if (!o.chats || typeof o.chats !== 'object' || Array.isArray(o.chats)) o.chats = {};
    if (!o.pending || typeof o.pending !== 'object' || Array.isArray(o.pending)) o.pending = {};
    if (!o.v) o.v = 1;
    if (typeof o.active !== 'string') o.active = '';
    if (POV) {
      const cid = povOwnerCid();
      if (o.chats[cid] && typeof o.chats[cid] === 'object') povViewDoc(o.chats[cid], cid);
      else o.chats[cid] = { messages: [] };
      o.chats[cid].draft = povReadDraft(cid);
    }
    return o;
  }
  function writeStore(s) {
    try {
      if (POV) s = povStoreOut(s);
      if (window.Y && Y.store && typeof Y.store.saveRaw === 'function') return Y.store.saveRaw(TC_KEY, s) !== false;
      localStorage.setItem(TC_KEY, JSON.stringify(s));
      return true;
    } catch (e) { return false; }
  }

  function topSearchOn() { return readStore().topSearch === true; }
  function setTopSearch(on) {
    const s = readStore();
    s.topSearch = !!on;
    return writeStore(s);
  }
  function syncTopSearchUi() {
    if (!UI.root) return;
    const on = topSearchOn();
    const btn = UI.root.querySelector('.tc-top-search');
    if (btn) btn.hidden = !on;
    const tg = UI.root.querySelector('.tc-sheet-toggle');
    if (tg) {
      tg.classList.toggle('on', on);
      tg.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }
  function docOf(cid) {
    cid = String(cid || '');
    const s = readStore();
    let d = cid ? s.chats[cid] : null;
    if (!d || typeof d !== 'object') d = { messages: [] };
    if (!Array.isArray(d.messages)) d.messages = [];
    d.messages.forEach(function (m) { if (m && !m.id) m.id = uid(); });
    return d;
  }
  function saveDoc(cid, d) {
    cid = String(cid || '');
    if (!cid) return false;
    const s = readStore();
    s.chats[cid] = d;
    s.v = 1;
    return writeStore(s);
  }
  function rememberActive(cid) {
    cid = String(cid || '');
    if (!cid) return;
    const s = readStore();
    if (s.active === cid) return;
    s.active = cid;
    writeStore(s);
  }
  function pushMsg(cid, from, fields) {
    const d = docOf(cid);
    const at = Number(fields && fields.at) || Date.now();
    const m = Object.assign({ id: uid(), from: from, kind: 'text', text: '', at: at }, fields || {});
    m.at = at;
    /* 图片一律存可跨刷新存活的引用（mref / dataURL / http），别把临时 blob 地址写进记录 */
    if (m.kind === 'image' || m.kind === 'sticker') {
      if (m.img) m.img = tcHoldMedia(m.img);
      if (m.src) m.src = tcHoldMedia(m.src);
    }
    if (m.kind === 'video') {
      if (m.img) m.img = tcHoldMedia(m.img);
      const pp = String(m.poster || '');
      if (pp) m.poster = tcHoldMedia(pp);
    }
    d.messages.push(m);
    const silent = !!(fields && (fields.silent || fields.fwd));
    if (POV && from === 'me' && !silent) povMaybeCaught();
    const viewing = from === 'ta' && !silent && viewingChat(cid);
    if (from === 'ta' && !silent) {
      if (viewing) d.unread = 0;
      else d.unread = Math.min(999, (Number(d.unread) || 0) + 1);
    }
    saveDoc(cid, d);
    if (from === 'ta' && !silent) {
      if (viewing) markTchatRead(cid, at);
      else {
        try {
          window.dispatchEvent(new CustomEvent('yanio:chatbox-message', { detail: {
            box: 'tchat', cid: cid, contactId: cid, at: at,
            kind: m.kind || 'text', text: m.text || '', img: m.img || '',
            sticker: m.sticker ? 1 : 0, giftName: (m.gift && m.gift.name) || ''
          } }));
        } catch (e) {}
      }
    }
    return m;
  }
  function previewOf(m) {
    if (!m) return '';
    if (m.from === 'sys') return m.text || '';
    if (m.recalled) return m.from === 'me' ? '你撤回了一条消息' : '对方撤回了一条消息';
    const kind = m.kind || 'text';
    if (kind === 'image') return m.text && m.text !== '[图片]' ? m.text : '[图片]';
    if (kind === 'sticker') return m.text && m.text !== '[表情]' ? m.text : '[表情包]';
    if (kind === 'voice') return '[语音] ' + (m.dur || (m.voice && m.voice.dur) || 1) + '″';
    if (kind === 'packet') return '[红包] ' + ((m.packet && m.packet.bless) || '恭喜发财');
    if (kind === 'card') {
      const card = m.card || {};
      return card.quote || card.label || m.text || '[字卡]';
    }
    if (kind === 'gift') return '[礼物] ' + ((m.gift && m.gift.name) || '');
    if (kind === 'music') {
      const mu = m.music && typeof m.music === 'object' ? m.music : {};
      return ((mu.invite || mu.inviteId) ? '[一起听] ' : '[音乐] ') + (mu.title || '');
    }
    if (kind === 'wenxin') return '[问心] ' + ((m.wenxin && m.wenxin.qtext) || m.text || '');
    if (kind === 'touch') return '[触碰] ' + (m.text || '');
    if (kind === 'poke') return m.text || '拍了拍';
    return m.text || m.kao || '';
  }
  function escReg(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function highlight(text, q) {
    const s = String(text == null ? '' : text);
    if (!q) return esc(s);
    let re;
    try { re = new RegExp(escReg(q), 'gi'); } catch (e) { return esc(s); }
    let out = '', last = 0, m;
    while ((m = re.exec(s))) {
      if (!m[0]) { re.lastIndex++; continue; }
      out += esc(s.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    return out + esc(s.slice(last));
  }
  function kindLabel(m) {
    const k = (m && m.kind) || 'text';
    return ({ image: '图片', video: '视频', sticker: '表情包', voice: '语音', packet: '红包', card: '字卡',
      gift: '礼物', music: '音乐', wenxin: '问心', touch: '触碰', poke: '拍一拍', emoji: '表情' })[k] || '';
  }
  function shortDay(ts) {
    const d = new Date(Number(ts) || 0);
    const n = new Date();
    const same = d.getFullYear() === n.getFullYear();
    return (same ? '' : d.getFullYear() + '年') + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function isNormalMsg(m) {
    if (!m || !m.from || m.from === 'sys') return false;
    const k = m.kind || 'text';
    return k !== 'quiet' && k !== 'poke' && k !== 'recall';
  }

  /* ---------------- 回复：同一份回复设置节奏 + 字卡库 ---------------- */
  function replyConfig(cid) {
    const RE = R();
    if (!RE || typeof RE.load !== 'function') return { pace: { min: 1, max: 40, bubbles: 2 }, multi: { on: false } };
    try {
      const all = RE.load(cid);
      const body = typeof RE.cfgFor === 'function' ? RE.cfgFor('tchat', all) : all;
      return body || all || {};
    } catch (e) { return { pace: { min: 1, max: 40, bubbles: 2 }, multi: { on: false } }; }
  }
  function replyPathFor(text) {
    const s = String(text || '');
    for (let i = 0; i < REPLY_RULES.length; i++) {
      if (REPLY_RULES[i][0].test(s)) return REPLY_RULES[i][1];
    }
    return 'reply.通用';
  }
  function poolTexts(cid, path) {
    const MM = M();
    if (!MM || typeof MM.pool !== 'function') return [];
    try {
      if (MM.invalidate) MM.invalidate();
      return (MM.pool(cid, path) || []).map(function (x) {
        return String((x && (x.text || x.title || x.name)) || '').replace(/\s+/g, ' ').trim();
      }).filter(Boolean);
    } catch (e) { return []; }
  }
  function pickReplies(cid, text, count) {
    const main = poolTexts(cid, 'import.主字卡');
    let pool = main.length ? main : poolTexts(cid, replyPathFor(text));
    if (!pool.length) pool = poolTexts(cid, 'reply.通用');
    if (!pool.length) pool = FALLBACK_REPLY.slice();
    const out = [];
    const bag = pool.slice();
    for (let i = 0; i < count && bag.length; i++) {
      const idx = Math.floor(Math.random() * bag.length);
      out.push(bag.splice(idx, 1)[0]);
    }
    return out;
  }
  function materialPool(cid, path, book) {
    const MM = M();
    if (!MM || typeof MM.pool !== 'function') return [];
    try { if (MM.invalidate) MM.invalidate(); return (MM.pool(cid, path, book) || []).slice(); } catch (e) { return []; }
  }
  function pickReplyPayloads(cid, text, count) {
    const texts = pickReplies(cid, text, count).map(function (t) { return { kind: 'text', text: t }; });
    const emojis = materialPool(cid, 'import.emoji').map(function (x) {
      return String((x && (x.text || x.title || x.name)) || '').trim();
    }).filter(Boolean);
    const kaos = poolTexts(cid, 'import.颜文字');
    const pics = [];
    materialPool(cid, 'import.表情包').forEach(function (x) {
      const src = String((x && x.src) || '').trim();
      if (src) pics.push({ kind: 'image', img: src, text: String(x.text || '表情包').trim() || '表情包', sticker: 1 });
    });
    materialPool(cid, 'import.图片').forEach(function (x) {
      const src = String((x && x.src) || '').trim();
      if (src) pics.push({ kind: 'image', img: src, text: String(x.text || '图片').trim() || '图片' });
    });
    const voices = [];
    materialPool(cid, 'import.语音').forEach(function (x) {
      const audio = String((x && (x.audio || x.src)) || '').trim();
      if (audio) voices.push({ kind: 'voice', dur: Math.max(1, Math.min(60, Math.round(Number(x.dur) || 3))), audio: audio, text: String(x.text || '语音').trim() || '语音' });
    });
    const pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
    if (!texts.length) {
      if (pics.length) return [pick(pics)];
      if (voices.length) return [pick(voices)];
      if (emojis.length) return [{ kind: 'text', text: pick(emojis) }];
      return [];
    }
    const roll = Math.random() * 100;
    let media = null;
    if (roll < 10 && emojis.length) media = { kind: 'emoji', text: pick(emojis), big: Math.random() < 0.3 ? 1 : 0 };
    else if (roll < 18 && kaos.length) media = { kind: 'text', text: pick(kaos) };
    else if (roll < 26 && pics.length) media = pick(pics);
    else if (roll < 34 && voices.length) media = pick(voices);
    if (media) texts[texts.length - 1] = media;
    return texts;
  }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function setTyping(cid, on) {
    if (on) UI.typing[cid] = true; else delete UI.typing[cid];
    if (alive() && UI.cid === cid) renderMessages(false);
  }
  async function runReply(cid, text) {
    if (POV) return;
    if (!appInstalled()) return;
    const CC = C();
    if (!CC || !CC.get(cid)) return;
    if (!permCan('reply', cid)) return;
    const cfg = replyConfig(cid);
    const pace = (cfg && cfg.pace && typeof cfg.pace === 'object') ? cfg.pace : { min: 1, max: 40, bubbles: 2 };
    let min = Number(pace.min); if (!isFinite(min) || min < 1) min = 1;
    let max = Number(pace.max); if (!isFinite(max) || max < min) max = min;
    let bubbles = Number(pace.bubbles); if (!isFinite(bubbles) || bubbles < 1) bubbles = 1;
    bubbles = Math.max(1, Math.min(5, Math.round(bubbles)));
    teSet(cid, true);
    await wait((min + Math.random() * (max - min)) * 1000);
    if (!appInstalled()) { teSet(cid, false); return; }
    const count = 1 + Math.floor(Math.random() * bubbles);
    const payloads = pickReplyPayloads(cid, text, count);
    for (let i = 0; i < payloads.length; i++) {
      if (!appInstalled()) break;
      if (i > 0) await wait(420 + Math.random() * 520);
      if (!appInstalled()) break;
      pushMsg(cid, 'ta', Object.assign({ at: Date.now() }, payloads[i]));
      if (alive() && UI.cid === cid) renderMessages(true);
    }
    teSet(cid, false);
  }
  function teSet(cid, on) { setTyping(cid, on); }
  /* 待回复持久队列：面板关掉、刷新、切后台回来都能按原定到点时间落消息 */
  function replyPlan(cid, text) {
    const cfg = replyConfig(cid);
    const pace = (cfg && cfg.pace && typeof cfg.pace === 'object') ? cfg.pace : { min: 1, max: 40, bubbles: 2 };
    let min = Number(pace.min); if (!isFinite(min) || min < 1) min = 1;
    let max = Number(pace.max); if (!isFinite(max) || max < min) max = min;
    let bubbles = Number(pace.bubbles); if (!isFinite(bubbles) || bubbles < 1) bubbles = 1;
    bubbles = Math.max(1, Math.min(5, Math.round(bubbles)));
    const wait = (min + Math.random() * (max - min)) * 1000;
    const count = 1 + Math.floor(Math.random() * bubbles);
    const payloads = pickReplyPayloads(cid, text, count);
    return { wait: wait, payloads: payloads };
  }
  function tchatPendingOf(cid) {
    const s = readStore();
    const arr = cid ? s.pending[String(cid)] : null;
    return Array.isArray(arr) ? arr : [];
  }
  function tchatPendingPut(cid, arr) {
    const s = readStore();
    if (!s.pending || typeof s.pending !== 'object' || Array.isArray(s.pending)) s.pending = {};
    if (arr && arr.length) s.pending[String(cid)] = arr;
    else delete s.pending[String(cid)];
    return writeStore(s);
  }
  function tchatNextDue() {
    const s = readStore();
    let due = 0;
    Object.keys(s.pending || {}).forEach(function (cid) {
      const arr = s.pending[cid];
      if (!Array.isArray(arr)) return;
      arr.forEach(function (p) {
        const t = p && Number(p.due);
        if (t > 0 && (!due || t < due)) due = t;
      });
    });
    return due;
  }
  let tchatBgTimer = 0;
  function scheduleTchatBg(soon) {
    if (tchatBgTimer) { clearTimeout(tchatBgTimer); tchatBgTimer = 0; }
    if (!appInstalled()) return;
    const due = tchatNextDue();
    if (!due) return;
    const now = Date.now();
    let wait = Math.max(200, due - now);
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 120);
    tchatBgTimer = setTimeout(function () {
      tchatBgTimer = 0;
      tchatBgRun();
    }, wait);
  }
  function tchatBgRun() {
    if (!H) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('tchat', tchatBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleTchatBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    tchatBgRunLocked();
  }
  function tchatBgRunLocked() {
    if (POV) return;
    if (!appInstalled()) {
      try { const st = readStore(); st.pending = {}; writeStore(st); } catch (e) {}
      return;
    }
    const now = Date.now();
    const s0 = readStore();
    let changed = false;
    let painted = false;
    Object.keys(s0.pending || {}).forEach(function (cid) {
      const arr = Array.isArray(s0.pending[cid]) ? s0.pending[cid] : [];
      const due = [];
      const rest = [];
      arr.forEach(function (p) {
        if (!p) return;
        if ((Number(p.due) || 0) <= now) due.push(p);
        else rest.push(p);
      });
      if (!due.length) return;
      due.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      try { tchatPendingPut(cid, rest); } catch (e) {}
      changed = true;
      due.forEach(function (p) {
        const CC = C();
        if (!CC || !CC.get(cid)) return;
        if (!permCan('reply', cid)) return;
        const at = Math.max(0, Math.min(now, Number(p.due) || now));
        if (p.wxqid && p.wxans) {
          const d = docOf(cid);
          let target = null;
          for (let xi = (d.messages || []).length - 1; xi >= 0; xi--) {
            const mm = d.messages[xi];
            if (mm && mm.kind === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(p.wxqid)) { target = mm; break; }
          }
          if (target) {
            target.wenxin.answer = Object.assign({ at: at }, p.wxans);
            target.wenxin.answeredAt = at;
            saveDoc(cid, d);
            try {
              const W = window.YanioWenxinAnswer;
              if (W && typeof W.record === 'function') W.record(cid, p.wxwq || target.wenxin || {}, p.wxans);
            } catch (e) {}
            try {
              window.dispatchEvent(new CustomEvent('yanio:contact-message', { detail: { id: 'tchat-' + cid, name: contactName(cid), text: String(p.wxans.text || ''), at: at, from: 'ta', kind: 'wenxin', sticker: 0, pokeFmt: '', pokeTpl: '', img: '' } }));
            } catch (e) {}
            if (alive() && UI.cid === String(cid)) painted = true;
            return;
          }
        }
        const m = Object.assign({}, p.msg || {}, { at: at });
        pushMsg(cid, 'ta', m);
        if (alive() && UI.cid === String(cid)) painted = true;
      });
      if (!rest.length) delete UI.typing[cid];
    });
    if (changed && alive()) {
      if (painted) renderMessages(true);
      else renderAll(false);
    }
    scheduleTchatBg();
  }
  function tchatBgKick() {
    if (POV || typeof window === 'undefined' || !H) return;
    try { tchatBgRun(); } catch (e) { try { scheduleTchatBg(); } catch (e2) {} }
  }
  function scheduleTchatWenxinAnswer(cid, wq) {
    if (POV) return;
    if (!cid || !appInstalled()) return;
    if (!permCan('reply', cid)) return;
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return;
    const ans = W.pick(wq, cid, 'tchat');
    if (!ans) return;
    const st = readStore();
    if (!st.pending || typeof st.pending !== 'object' || Array.isArray(st.pending)) st.pending = {};
    const old = Array.isArray(st.pending[cid]) ? st.pending[cid] : [];
    const items = old.concat([{
      id: uid(), due: Math.round(W.dueOf(wq)),
      msg: { kind: 'text', text: ans.text || '' },
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    }]);
    items.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
    st.pending[cid] = items.slice(0, 30);
    writeStore(st);
    scheduleTchatBg();
  }
  window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
  window.YanioWenxinReschedule.tchat = {
    get: function (cid, qid) {
      const arr = tchatPendingOf(cid);
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].wxqid || '') === String(qid)) return Number(arr[i].due) || 0;
      }
      return null;
    },
    set: function (cid, qid, due) {
      const arr = tchatPendingOf(cid);
      let ok = false;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].wxqid || '') === String(qid)) { arr[i].due = Math.round(due); ok = true; }
      }
      if (!ok) return false;
      arr.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      tchatPendingPut(cid, arr);
      try { scheduleTchatBg(true); } catch (e) {}
      return true;
    }
  };
  function scheduleReply(cid, text) {
    if (POV) return;
    if (!cid) return;
    if (!appInstalled()) return;
    if (!permCan('reply', cid)) return;
    const plan = replyPlan(cid, text);
    const s = readStore();
    const old = Array.isArray(s.pending[cid]) ? s.pending[cid] : [];
    let base = Date.now();
    old.forEach(function (p) { const d = Number(p && p.due) || 0; if (d > base) base = d; });
    let due = base + plan.wait;
    const items = [];
    plan.payloads.forEach(function (payload, i) {
      if (i > 0) due += 420 + Math.random() * 520;
      items.push({ id: uid(), due: Math.round(due), msg: payload });
    });
    if (!items.length) return;
    const combined = old.concat(items);
    combined.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
    s.pending[cid] = combined.slice(0, 30);
    writeStore(s);
    UI.typing[cid] = true;
    if (alive() && UI.cid === cid) renderMessages(false);
    scheduleTchatBg();
  }
  function continueChat() {
    if (!UI.cid) return;
    if (!permCan('reply', UI.cid)) { toast('回复设置里「聊天」自动回复是关着的'); return; }
    const d = docOf(UI.cid);
    let lastMine = '';
    for (let i = d.messages.length - 1; i >= 0; i--) {
      const m = d.messages[i];
      if (m && m.from === 'me' && (m.kind || 'text') === 'text' && m.text) { lastMine = m.text; break; }
    }
    scheduleReply(UI.cid, lastMine);
  }
  function draftOf(cid) {
    if (!cid) return '';
    try { return String(docOf(cid).draft || ''); } catch (e) { return ''; }
  }
  function saveDraftSoon(cid, val) {
    if (!cid) return;
    if (UI.draftTimer) clearTimeout(UI.draftTimer);
    UI.draftTimer = setTimeout(function () {
      UI.draftTimer = 0;
      const d = docOf(cid);
      const v = String(val == null ? '' : val).slice(0, 4000);
      if (String(d.draft || '') === v) return;
      d.draft = v;
      saveDoc(cid, d);
    }, 400);
  }
  function clearDraft(cid) {
    if (UI.draftTimer) { clearTimeout(UI.draftTimer); UI.draftTimer = 0; }
    if (!cid) return;
    const d = docOf(cid);
    if (!d.draft) return;
    d.draft = '';
    saveDoc(cid, d);
  }
  function relayOutgoing(cid, m) {
    if (POV) return;
    try {
      if (!cid || !m || !H.relay || typeof H.relay.outgoing !== 'function') return;
      const kind = m.kind || 'text';
      if (kind === 'voice' || kind === 'sticker' || kind === 'image' || kind === 'video' || kind === 'text' || kind === 'emoji') {
        H.relay.outgoing('tchat', cid, m);
      }
    } catch (e) {}
  }

  /* ---------------- 加号功能面板（相册 / 拍摄 / 视频通话 / 收藏 / 音乐 / 雪迹 / 问心 / 触碰） ---------------- */
  function setPlusOpen(on) {
    on = !!on;
    UI.plusOpen = on;
    const root = UI.root;
    if (!root) return;
    const panel = root.querySelector('.tc-plus-panel');
    if (panel) panel.hidden = !on;
    const btn = root.querySelector('.tc-add');
    if (btn) {
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      btn.setAttribute('aria-label', on ? '收起更多功能' : '更多功能');
      btn.title = on ? '收起更多功能' : '更多功能';
    }
    if (on) {
      if (UI.emojiOpen) stkClose();
      const inp = root.querySelector('.tc-field');
      if (inp) { try { inp.blur(); } catch (e) {} }
      const body = root.querySelector('.tc-body');
      if (body) body.scrollTop = body.scrollHeight;
    }
  }
  function tcHoldMedia(dataUrl) {
    const s = String(dataUrl || '');
    if (!s) return s;
    if (s.indexOf('blob:') === 0) {
      try {
        const m = window.Y && Y.store && Y.store.media;
        const back = m && typeof m.refFromSrc === 'function' ? m.refFromSrc(s) : '';
        if (back) return back;
      } catch (e) {}
      return s;
    }
    if (s.indexOf('data:') !== 0) return s;
    try {
      const m = window.Y && Y.store && Y.store.media;
      if (m && typeof m.hold === 'function') {
        const ref = String(m.hold(s, 'tchat') || '');
        if (ref) return ref;
      }
    } catch (e) {}
    return s;
  }
  function tcReadFileDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(r.error || new Error('read fail')); };
      r.readAsDataURL(file);
    });
  }
  function sendVideoFile(file) {
    if (!file || !UI.cid) return;
    const V = window.Y && window.Y.video;
    if (!V || !V.mimeOk(file)) { toast('请选择视频文件'); return; }
    const cid = UI.cid;
    toast('正在处理视频…', 1200);
    V.roomNote(file.size).then(function (note) {
      if (note) { toast(note); return null; }
      return V.peek(file).then(function (meta) {
        return V.save(file, meta && meta.poster, 'tchat-video').then(function (saved) {
          if (!alive() || UI.cid !== cid) return;
          const sent = pushMsg(cid, 'me', { kind: 'video', img: saved.video, poster: saved.poster, dur: meta ? (Number(meta.dur) || 0) : 0, text: '视频', at: Date.now() });
          markTchatActive(cid);
          if (sent) {
            relayOutgoing(cid, sent);
            if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
          }
          renderMessages(true);
          try { if (H.msgActions && H.msgActions.autoSaveToAlbum) H.msgActions.autoSaveToAlbum(saved.video, '聊天视频', { kind: 'video', thumb: saved.poster }); } catch (e) {}
          scheduleReply(cid, '视频');
        });
      });
    }).catch(function () { toast('这段视频没发出去，可能太大或格式不支持'); });
  }
  function sendImageFile(file) {
    if (!file || !UI.cid) return;
    const kindOk = /^image\//i.test(String(file.type || '')) ||
      /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|svg)$/i.test(String(file.name || ''));
    if (!kindOk) { toast('请选择图片文件'); return; }
    if (file.size > 24 * 1024 * 1024) { toast('图片太大了'); return; }
    const cid = UI.cid;
    const p = (window.Y && Y.util && typeof Y.util.compressImage === 'function')
      ? Y.util.compressImage(file, 1280, 0.82) : tcReadFileDataUrl(file);
    Promise.resolve(p).then(function (src) {
      if (!src || String(src).indexOf('data:image/') !== 0) throw new Error('bad image');
      if (!alive() || UI.cid !== cid) return;
      const ref = tcHoldMedia(String(src));
      const sent = pushMsg(cid, 'me', { kind: 'image', img: ref, text: '图片', at: Date.now() });
      markTchatActive(cid);
      if (sent) {
        relayOutgoing(cid, sent);
        if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
      }
      renderMessages(true);
      try { if (H.msgActions && H.msgActions.autoSaveToAlbum) H.msgActions.autoSaveToAlbum(ref, '聊天图片'); } catch (e) {}
      scheduleReply(cid, '图片');
    }).catch(function () {
      toast('这张图片没读出来，换一张试试');
    });
  }
  function plusPanelHtml() {
    const POV_OK = { 'plus-image': 1, 'plus-camera': 1, 'plus-voice': 1, 'plus-call': 1 };
    const items = [
      { act: 'plus-image', label: '相册',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="8.5" cy="9.8" r="1.3"/><path d="M5 16.5l4.5-4.4 3 3 2.3-2.2 4 3.8"/></svg>' },
      { act: 'plus-camera', label: '拍摄',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3"/></svg>' },
      { act: 'plus-video', label: '视频',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="13" height="13" rx="3"/><path d="M16 10.4 20.6 8v8l-4.6-2.4z"/></svg>' },
      { act: 'plus-voice', label: '语音',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3M8.5 21h7"/></svg>' },
      { act: 'plus-call', label: '视频通话',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="6.5" width="12.2" height="11" rx="3"/><path d="M15.4 10.6 20.8 7.6v8.8l-5.4-3z"/></svg>' },
      { act: 'plus-fav', label: '收藏',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.9l5.4-.8z"/></svg>' },
      { act: 'plus-music', label: '音乐',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 17.4V6.8l8.2-2v10.6"/><ellipse cx="7.4" cy="17.6" rx="2.4" ry="1.9"/><ellipse cx="15.6" cy="15.4" rx="2.4" ry="1.9"/></svg>' },
      { act: 'plus-snow', label: '雪迹',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/><path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>' },
      { act: 'plus-wenxin', label: '问心',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/><path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/><circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>' },
      { act: 'plus-touch', label: '触碰',
        ic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/><path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/><path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-2 0-3.5-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>' }
    ];
    const shown = POV ? items.filter(function (it) { return POV_OK[it.act]; }) : items;
    return '<div class="tc-plus-grid" role="group" aria-label="更多功能">' + shown.map(function (it) {
      return '<button type="button" class="tc-plus-item" data-tc="' + it.act + '" aria-label="' + it.label + '">' +
        '<span class="tc-plus-ic">' + it.ic + '</span><span>' + it.label + '</span></button>';
    }).join('') + '</div>';
  }
  function openCallSheet() {
    if (!UI.cid || !UI.root) return;
    setPlusOpen(false);
    if (window.YanioChatCall && typeof window.YanioChatCall.choose === 'function') {
      window.YanioChatCall.choose(null, { app: 'tchat', cid: UI.cid, name: contactName(UI.cid) });
      return;
    }
    const layer = UI.root.querySelector('.tc-call-layer');
    const nameEl = UI.root.querySelector('.tc-call-name');
    if (nameEl) nameEl.textContent = contactName(UI.cid);
    if (layer) layer.hidden = false;
  }
  function closeCallSheet() {
    const layer = UI.root && UI.root.querySelector('.tc-call-layer');
    if (layer) layer.hidden = true;
  }
  function startTchatCall(mode) {
    const cid = UI.cid;
    closeCallSheet();
    if (!cid) return;
    if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
      window.YanioChatCall.start({ app: 'tchat', cid: cid, name: contactName(cid), mode: mode === 'video' ? 'video' : 'voice', hang: mode === 'hang' });
    } else toast('通话功能还没准备好');
  }
  function openTchatQuick(tool) {
    const cid = UI.cid;
    if (!cid) return;
    setPlusOpen(false);
    if (POV) {
      const names = { gift: '礼物', music: '音乐', snow: '雪迹', wenxin: '问心', touch: '触碰' };
      toast('请到桌面 tchat 里使用' + (names[tool] || ''));
      return;
    }
    const Q = window.YanioChatQuick;
    if (!Q || typeof Q.open !== 'function') { toast('快捷功能还没准备好'); return; }
    Q.open(tool, { box: 'tchat', cid: cid, name: contactName(cid) });
  }
  function renderFavList() {
    const list = UI.root && UI.root.querySelector('.tc-fav-list');
    if (!list) return;
    const q = String(UI.favQuery || '').trim().toLowerCase();
    const all = Array.isArray(UI.favItems) ? UI.favItems : [];
    const shown = all.filter(function (it) {
      if (!q) return true;
      return ((it.preview || '') + ' ' + (it.text || '') + ' ' + (it.who || '') + ' ' + (it.source || '')).toLowerCase().indexOf(q) >= 0;
    });
    UI.favShown = shown;
    if (!shown.length) {
      list.innerHTML = '<div class="tc-fav-empty">' + (all.length && q
        ? '没有匹配的收藏内容'
        : '还没有收藏的内容<br><small>长按消息 → 多选 → 收藏，或给朋友圈点赞后也会出现在这里。</small>') + '</div>';
      return;
    }
    list.innerHTML = shown.map(function (it, i) {
      const src = it.img ? mediaSrc(it.img) : '';
      const thumb = it.img
        ? '<span class="tc-fav-thumb">' + (src ? '<img src="' + esc(src) + '" alt="">' : '图片') + '</span>'
        : '';
      const time = it.at ? (shortDay(it.at) + ' ' + timeStr(it.at)) : '';
      return '<button type="button" class="tc-fav-item" data-tc="fav-send" data-i="' + i + '">' +
        thumb +
        '<span class="tc-fav-main">' +
          '<span class="tc-fav-meta"><em>' + esc(it.source || '') + (it.who ? ' · ' + esc(it.who) : '') + '</em>' +
            (time ? '<time>' + esc(time) + '</time>' : '') + '</span>' +
          '<b class="tc-fav-preview">' + esc(String(it.preview || '').slice(0, 160)) + '</b>' +
        '</span>' +
        '<span class="tc-fav-go">发送</span>' +
      '</button>';
    }).join('');
  }
  function openFavSheet() {
    if (!UI.cid || !UI.root) return;
    setPlusOpen(false);
    UI.favItems = (H && typeof H.favPickItems === 'function') ? (H.favPickItems() || []) : [];
    UI.favQuery = '';
    UI.favShown = [];
    const layer = UI.root.querySelector('.tc-fav-layer');
    const q = UI.root.querySelector('.tc-fav-q');
    if (q) q.value = '';
    renderFavList();
    if (layer) layer.hidden = false;
  }
  function closeFavSheet() {
    const layer = UI.root && UI.root.querySelector('.tc-fav-layer');
    if (layer) layer.hidden = true;
    UI.favQuery = '';
  }
  function sendFavIndex(idx) {
    const it = (UI.favShown || [])[idx];
    const cid = UI.cid;
    if (!it || !cid) return;
    let fields;
    if (it.gift) {
      const gg = it.gift;
      fields = {
        kind: 'gift', text: '[礼物] ' + (gg.name || '一份礼物'), at: Date.now(),
        gift: {
          gid: gg.gid || '', name: gg.name || '', emoji: gg.emoji || '🎁', fen: gg.fen || 0,
          cat: gg.cat || '', wish: gg.wish || '', note: gg.note || '', recordId: gg.recordId || ''
        }
      };
      if (gg.img && /^(?:mref:|data:image\/)/i.test(gg.img)) fields.gift.img = gg.img;
    } else if (it.img) {
      fields = { kind: 'image', img: tcHoldMedia(it.img), sticker: it.sticker ? 1 : 0, text: it.sticker ? '表情包' : '图片', at: Date.now() };
    } else {
      const text = String(it.text || it.preview || '').trim();
      if (!text) { toast('这条收藏没有可发送的内容'); return; }
      fields = { kind: 'text', text: text.slice(0, 500), at: Date.now() };
    }
    const sent = pushMsg(cid, 'me', fields);
    closeFavSheet();
    markTchatActive(cid);
    if (sent) {
      relayOutgoing(cid, sent);
      if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
    }
    renderMessages(true);
    scheduleReply(cid, fields.text || '图片');
    toast('已发送收藏内容');
  }

  /* ---------------- 渲染 ---------------- */
  function bubbleHtml(m, cid) {
    const kind = m.kind || 'text';
    let body = '';
    if (kind === 'video') {
      const vref = String(m.img || m.src || '').trim();
      const vsrc = mediaSrc(vref);
      const vpos = mediaSrc(String(m.poster || ''));
      const vdur = Number(m.dur) || 0;
      const vdurTxt = vdur > 0 ? Math.floor(vdur / 60) + ':' + ('0' + Math.round(vdur % 60)).slice(-2) : '';
      body = '<figure class="tc-video">' +
        '<video controls playsinline preload="metadata"' +
          (vsrc ? ' src="' + esc(vsrc) + '"' : (vref ? ' data-tc-vsrc="' + esc(vref) + '"' : '')) +
          (vpos ? ' poster="' + esc(vpos) + '"' : (m.poster ? ' data-tc-vposter="' + esc(m.poster) + '"' : '')) +
        '></video>' +
        (vdurTxt ? '<span class="tc-video-dur">' + esc(vdurTxt) + '</span>' : '') +
      '</figure>';
    } else if (kind === 'image') {
      const ref = String(m.img || m.src || '').trim();
      const src = mediaSrc(ref);
      const cls = 'tc-pic' + (m.sticker ? ' tc-sticker' : '');
      if (src) {
        body = '<figure class="' + cls + '"><img src="' + esc(src) + '"' + (ref.indexOf('mref:') === 0 ? ' data-tc-mref="' + esc(ref) + '"' : '') + ' alt="图片" loading="lazy" decoding="async"></figure>';
      } else if (ref) {
        body = '<figure class="' + cls + '" data-tc-mref-box="' + esc(ref) + '" data-tc-sticker="' + (m.sticker ? '1' : '0') + '" data-tc-alt="图片"><span class="tc-pic-wait">图片还没取回来…</span></figure>';
      } else {
        body = '<figure class="tc-pic"><span class="tc-pic-wait">图片还没取回来…</span></figure>';
      }
    } else if (kind === 'sticker') {
      const ref = String(m.img || m.src || '').trim();
      const src = mediaSrc(ref);
      if (src) {
        body = '<figure class="tc-pic tc-sticker"><img src="' + esc(src) + '"' + (ref.indexOf('mref:') === 0 ? ' data-tc-mref="' + esc(ref) + '"' : '') + ' alt="表情包" loading="lazy" decoding="async"></figure>';
      } else if (ref) {
        body = '<span class="tc-sticker-text" data-tc-mref-box="' + esc(ref) + '" data-tc-sticker="1" data-tc-alt="表情包">' + esc(m.text || '') + '</span>';
      } else {
        body = '<span class="tc-sticker-text">' + esc(m.text || '') + '</span>';
      }
    } else if (kind === 'voice') {
      const dur = Math.max(1, Math.round(Number(m.dur || (m.voice && m.voice.dur)) || 1));
      const audio = String(m.audio || (m.voice && m.voice.audio) || '').trim();
      body = audio
        ? '<button type="button" class="tc-voice tc-voice-play" data-tc="play-voice" data-mid="' + esc(m.id || '') + '" aria-label="播放语音 ' + dur + ' 秒"><i>▶</i><span>' + esc(dur) + '″</span></button>'
        : '<span class="tc-voice"><i>▶</i><span>' + esc(dur) + '″</span></span>';
    } else if (kind === 'emoji') {
      body = m.big ? '<span class="tc-emoji-big">' + esc(m.text || '') + '</span>' : esc(m.text || '');
    } else if (kind === 'packet') {
      const pk = m.packet || {};
      body = '<span class="tc-packet"><b>🧧 ' + esc(pk.bless || '恭喜发财，大吉大利') + '</b><em>' + (pk.opened ? '已领取' : '红包') + '</em></span>';
    } else if (kind === 'card') {
      const card = m.card || {};
      body = '<span class="tc-card"><em>' + esc(card.label || '随机字卡') + '</em><b>' + esc(card.quote || m.text || '') + '</b></span>';
    } else if (kind === 'gift') {
      const g = m.gift && typeof m.gift === 'object' ? m.gift : {};
      const gname = String(g.name || '').trim() || String(m.text || '').replace(/^\[礼物\]\s*/, '').trim() || '一份礼物';
      const gnote = String(g.note || g.wish || '').trim();
      const graw = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
      const gsync = graw ? mediaSrc(graw) : '';
      const gimg = !!(gsync || graw.indexOf('mref:') === 0);
      const gart = gsync ? '<img src="' + esc(gsync) + '"' + (graw.indexOf('mref:') === 0 ? ' data-tc-mref="' + esc(graw) + '"' : '') + ' alt="">'
        : (graw.indexOf('mref:') === 0 ? '<img data-tc-mref="' + esc(graw) + '" alt="">' : esc(String(g.emoji || '🎁').trim() || '🎁'));
      const gfen = Math.max(0, Math.round(Number(g.fen) || 0));
      const gtag = '礼物' + (gfen > 0 ? ' · ¥' + (gfen / 100).toFixed(2) : '');
      const ga = window.YanioGiftCard && typeof window.YanioGiftCard.attr === 'function' ? window.YanioGiftCard.attr(g) : '';
      body = '<span class="tc-card tc-gift"' + (ga ? ' data-ygift="' + esc(ga) + '" role="button" tabindex="0"' : '') + '>' +
        '<span class="tc-gift-art' + (gimg ? ' has-img' : '') + '" aria-hidden="true">' + gart + '</span>' +
        '<span class="tc-gift-main"><b>' + esc(gname) + '</b>' + (gnote ? '<em>' + esc(gnote) + '</em>' : '') + '</span>' +
        '<span class="tc-gift-tag">' + esc(gtag) + '</span>' +
      '</span>';
    } else if (kind === 'music') {
      if (H && H.chatBox && H.chatBox.music && typeof H.chatBox.music.cardHtml === 'function') {
        body = H.chatBox.music.cardHtml(m);
      } else {
        const mu = m.music && typeof m.music === 'object' ? m.music : {};
        body = '<span class="tc-card"><em>' + esc((mu.invite || mu.inviteId) ? '一起听' : '音乐') + '</em><b>' +
          esc(String(mu.title || m.text || '分享音乐')) + '</b></span>';
      }
    } else if (kind === 'wenxin') {
      const wq = (m.wenxin && typeof m.wenxin === 'object') ? m.wenxin : {};
      const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      body = '<span class="tc-card tc-wenxin" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="tchat" data-wxcid="' + esc(String(cid || '')) + '"><em>问心 · ' + esc(qlabel) + (wans ? ' · 已答' : '') + '</em><b>' + esc(qtext) + '</b>' +
        (opts.length ? '<span class="tc-wx-opts">' + opts.map(function (o, oi) { return '<i' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</i>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
      '</span>';
    } else if (kind === 'touch') {
      const tc = m.touch && typeof m.touch === 'object' ? m.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      body = '<span class="tc-card tc-touch">' +
        '<span class="tc-touch-top"><i class="tc-touch-ic" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></i><em>触碰</em></span>' +
        (acts.length ? '<span class="tc-touch-acts">' + acts.map(function (a) { return '<i>' + esc(a) + '</i>'; }).join('') + '</span>' : '') +
        (note ? '<span class="tc-touch-note">「' + esc(note) + '」</span>' : '') +
      '</span>';
    } else {
      let txt = m.text || m.kao || '';
      if (kind === 'wenxin') txt = '[问心] ' + ((m.wenxin && m.wenxin.qtext) || txt || '');
      else if (kind === 'touch') txt = '[触碰] ' + (txt || '');
      body = esc(txt);
    }
    let quote = '';
    if (m.quote && m.quote.text) {
      const who = m.quote.from === 'me' ? '我' : contactName(cid);
      quote = '<div class="tc-quote">' + esc(who) + '：' + esc(m.quote.text) + '</div>';
    }
    return quote + body;
  }
  function isPicKind(m) {
    const k = m.kind || 'text';
    if (k === 'image' || k === 'sticker') {
      return !!(m.img || m.src) || k === 'sticker';
    }
    return false;
  }

  /* 消息里的表情包 / 图片：mref 还没加载到先前置占位，媒体库就绪后再补成真图 */
  function tcFillMsgMedia() {
    const root = UI.root;
    if (!root) return;
    const body = root.querySelector('.tc-body');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('[data-tc-mref-box]'), function (el) {
      const ref = el.getAttribute('data-tc-mref-box') || '';
      const src = mediaSrc(ref);
      if (!src) return;
      const sticker = el.getAttribute('data-tc-sticker') === '1';
      const alt = el.getAttribute('data-tc-alt') || (sticker ? '表情包' : '图片');
      const fig = document.createElement('figure');
      fig.className = 'tc-pic' + (sticker ? ' tc-sticker' : '');
      const img = document.createElement('img');
      img.setAttribute('src', src);
      if (ref.indexOf('mref:') === 0) img.setAttribute('data-tc-mref', ref);
      img.setAttribute('alt', alt);
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      fig.appendChild(img);
      if (el.parentNode) el.parentNode.replaceChild(fig, el);
    });
    Array.prototype.forEach.call(body.querySelectorAll('img[data-tc-mref]'), function (img) {
      const ref = img.getAttribute('data-tc-mref') || '';
      const src = mediaSrc(ref);
      if (src && src !== img.getAttribute('src')) img.setAttribute('src', src);
    });
    Array.prototype.forEach.call(body.querySelectorAll('video[data-tc-vsrc]'), function (v) {
      const ref = v.getAttribute('data-tc-vsrc') || '';
      let src = mediaSrc(ref);
      if (src) { v.setAttribute('src', src); v.removeAttribute('data-tc-vsrc'); return; }
      const M = window.Y && window.Y.store && window.Y.store.media;
      if (M && M.getRaw && M.nameFrom && ref.indexOf('mref:') === 0 && v._tcVLoading !== 1) {
        v._tcVLoading = 1;
        M.getRaw(M.nameFrom(ref)).then(function (b) {
          let url = '';
          if (typeof b === 'string') url = b;
          else if (window.URL && b instanceof Blob) url = URL.createObjectURL(b);
          if (url && v.isConnected) { v.setAttribute('src', url); v.removeAttribute('data-tc-vsrc'); }
        }, function () {});
      }
    });
    Array.prototype.forEach.call(body.querySelectorAll('video[data-tc-vposter]'), function (v) {
      const ref = v.getAttribute('data-tc-vposter') || '';
      const src = mediaSrc(ref);
      if (src) { v.setAttribute('poster', src); v.removeAttribute('data-tc-vposter'); }
    });
    tcBindMsgImgs(body);
  }
  function tcMarkBrokenImg(img) {
    if (!img || !img.parentNode) return;
    const fig = img.closest ? img.closest('figure.tc-pic') : null;
    const text = img.getAttribute('alt') === '表情包' ? '表情包没能显示' : '图片没能显示';
    if (fig) {
      fig.className = 'tc-pic';
      fig.removeAttribute('data-tc-mref');
      fig.innerHTML = '<span class="tc-pic-wait">' + esc(text) + '</span>';
    }
  }
  function tcBindMsgImgs(body) {
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('figure.tc-pic img'), function (img) {
      if (img.getAttribute('data-tc-bind') === '1') return;
      img.setAttribute('data-tc-bind', '1');
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) { tcMarkBrokenImg(img); return; }
      img.addEventListener('error', function () { tcMarkBrokenImg(img); }, { once: true });
    });
  }

  const TC_MSG_PAGE = 40;
  function tcMsgStart(msgs) {
    if (UI.msgFromCid !== UI.cid) { UI.msgFromCid = UI.cid; UI.msgFrom = null; }
    let s = Math.max(0, msgs.length - TC_MSG_PAGE);
    if (UI.msgFrom != null) s = Math.max(0, Math.min(msgs.length, UI.msgFrom));
    if (msgs.length && s >= msgs.length) s = Math.max(0, msgs.length - TC_MSG_PAGE);
    return s;
  }
  function tcLoadOlder() {
    if (!alive() || !UI.cid || UI.loadingOlder) return;
    const doc = docOf(UI.cid);
    const msgs = doc.messages.filter(function (m) { return m && m.from; });
    const cur = tcMsgStart(msgs);
    if (cur <= 0) return;
    UI.loadingOlder = true;
    UI.msgFrom = Math.max(0, cur - TC_MSG_PAGE);
    try { renderMessages(false, { keepMsgScroll: true }); } finally { UI.loadingOlder = false; }
  }
  function tcBindScroll(body) {
    if (!body || body.getAttribute('data-tc-scroll-bind') === '1') return;
    body.setAttribute('data-tc-scroll-bind', '1');
    body.addEventListener('scroll', function () {
      if (!body.isConnected || !UI.cid) return;
      if (body.scrollTop > 72) return;
      const doc = docOf(UI.cid);
      const msgs = doc.messages.filter(function (m) { return m && m.from; });
      if (tcMsgStart(msgs) <= 0) return;
      tcLoadOlder();
    }, { passive: true });
  }
  /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
  function tcHeartHtml(cid, m, me) {
    if (POV || me || !m || m.from !== 'ta' || m.viaPhone) return '';
    const Hrt = window.Y && window.Y.heart;
    if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
    const hr = Hrt.forMessage('tchat', cid, {
      id: m.id, at: m.at, from: m.from, kind: m.kind || 'text',
      text: m.text || m.img || m.src || ''
    });
    return hr ? Hrt.html(hr, 'tc-hr') : '';
  }
  function renderMessages(forceBottom, opts) {
    opts = opts || {};
    if (!alive()) return;
    const body = UI.root.querySelector('.tc-body');
    if (!body) return;
    const cid = UI.cid;
    if (!cid) { body.innerHTML = '<div class="tc-empty">还没有联系人，先去「联系人」添加一位。</div>'; return; }
    const doc = docOf(cid);
    if (viewingChat(cid)) markTchatRead(cid);
    const msgs = doc.messages.filter(function (m) { return m && m.from; });
    const msgStart = tcMsgStart(msgs);
    const firstOfRunA = msgs.map(function (m, i) {
      if (!isNormalMsg(m)) return false;
      const p = msgs[i - 1];
      return !p || !isNormalMsg(p) || p.from !== m.from;
    });
    const lastOfRunA = msgs.map(function (m, i) {
      if (!isNormalMsg(m)) return false;
      const n = msgs[i + 1];
      return !n || !isNormalMsg(n) || n.from !== m.from;
    });
    let html = '';
    if (msgStart > 0) html += '<button type="button" class="tc-more" data-tc="load-more-msgs">上滑加载更早消息</button>';
    let lastDay = '';
    msgs.slice(msgStart).forEach(function (m, k) {
      const mi = msgStart + k;
      const at = Number(m.at) || Date.now();
      const day = new Date(at).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        html += '<div class="tc-date">🗓 ' + dateStr(at) + '</div>';
      }
      if (!isNormalMsg(m) || m.recalled) {
        const line = m.recalled
          ? (m.from === 'me' ? '你撤回了一条消息' : contactName(cid) + '撤回了一条消息')
          : (m.from === 'sys' || m.kind === 'quiet' || m.kind === 'poke' || m.kind === 'recall'
            ? (m.text || (m.kind === 'recall' ? '消息已撤回' : '')) : '');
        if (line) html += '<div class="tc-msg tc-sys" data-mid="' + esc(m.id || '') + '"><span class="tc-sys-line">' + esc(line) + '</span></div>';
        return;
      }
      const me = m.from === 'me';
      const first = firstOfRunA[mi];
      const last = lastOfRunA[mi];
      const pic = isPicKind(m);
      let bubCls = 'tc-bubble';
      if (pic) bubCls += ' tc-img-bub';
      else if (first) bubCls += me ? ' frun-r' : ' frun-l';
      if (m.kind === 'voice') bubCls += ' tc-voice-bub';
      const av = me ? '' : (first ? avatarHtml(cid) : '<span class="tc-ava ghost">' + personGlyph() + '</span>');
      const name = (!me && first) ? '<div class="tc-name">' + esc(contactName(cid)) + '</div>' : '';
      const time = last ? '<span class="tc-time">' + timeStr(at) + '</span>' : '';
      const viaMark = (m.viaPhone && window.Y && Y.util && Y.util.viaMarkHtml) ? Y.util.viaMarkHtml(m, me ? contactName(cid) : tcMeName(), 'tc-via') : '';
      html += '<div class="tc-msg' + (me ? ' tc-me' : '') + '" data-mid="' + esc(m.id || '') + '">' + av +
        '<div class="tc-col">' + name +
          '<div class="' + bubCls + '">' + bubbleHtml(m, cid) + '</div>' +
          viaMark +
          (m.fav ? '<span class="tc-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '') +
          tcHeartHtml(cid, m, me) +
        '</div>' + time + '</div>';
    });
    if (UI.typing[cid]) {
      html += '<div class="tc-msg">' + avatarHtml(cid) +
        '<div class="tc-col"><div class="tc-bubble tc-typing-bubble"><i></i><i></i><i></i></div></div></div>';
    }
    if (!html) html = '<div class="tc-empty">还没有消息，发一句试试吧。</div>';
    const near = body.scrollHeight - body.scrollTop - body.clientHeight < 90;
    const prevTop = body.scrollTop;
    const prevH = body.scrollHeight;
    body.innerHTML = html;
    tcBindMsgImgs(body);
    try { tcFillMsgMedia(); } catch (e) {}
    tcBindScroll(body);
    if (opts.keepMsgScroll) {
      body.scrollTop = Math.max(0, prevTop + (body.scrollHeight - prevH));
    } else if (forceBottom || near) {
      body.scrollTop = body.scrollHeight;
      requestAnimationFrame(function () {
        if (!alive()) return;
        const b = UI.root && UI.root.querySelector('.tc-body');
        if (b) b.scrollTop = b.scrollHeight;
      });
      Array.prototype.forEach.call(body.querySelectorAll('img'), function (img) {
        if (img.complete) return;
        img.addEventListener('load', function () {
          if (alive() && UI.cid === cid) body.scrollTop = body.scrollHeight;
        }, { once: true });
      });
    }
  }

  function renderTop() {
    if (!alive()) return;
    const title = UI.root.querySelector('.tc-title');
    if (title) title.textContent = UI.cid ? contactName(UI.cid) : 'tchat';
  }

  function renderContactSheet() {
    if (!alive()) return;
    const box = UI.root.querySelector('.tc-sheet-list');
    if (!box) return;
    const CC = C();
    const list = chatContacts();
    box.innerHTML = list.length ? list.map(function (c) {
      const d = docOf(c.id);
      let last = null;
      for (let i = d.messages.length - 1; i >= 0; i--) {
        if (d.messages[i] && d.messages[i].from) { last = d.messages[i]; break; }
      }
      return '<button type="button" class="tc-contact-row' + (c.id === UI.cid ? ' on' : '') + '" data-tc-contact="' + esc(c.id) + '">' +
        avatarHtml(c.id, 'tc-contact-ava') +
        '<span class="tc-contact-main"><b>' + esc(c.name) + '</b><em>' + esc(last ? previewOf(last) : '打个招呼吧') + '</em></span>' +
        (Number(d.unread) ? '<span class="tc-contact-unread">' + (Number(d.unread) > 99 ? '99+' : Number(d.unread)) + '</span>' : '') +
        '<span class="tc-contact-time">' + (last ? timeStr(last.at) : '') + '</span>' +
      '</button>';
    }).join('') : '<div class="tc-empty">还没有联系人</div>';
  }

  function searchHits(q) {
    const ql = String(q || '').toLowerCase();
    if (!ql) return [];
    const doc = docOf(UI.cid);
    const out = [];
    (doc.messages || []).forEach(function (m) {
      if (!m || !m.from) return;
      const me = m.from === 'me';
      const who = m.from === 'sys' ? '系统' : (me ? '我' : contactName(UI.cid));
      const text = previewOf(m) || '';
      const kind = kindLabel(m);
      const at = Number(m.at) || 0;
      const hay = [who, text, kind, dateStr(at), shortDay(at), timeStr(at)].join(' ').toLowerCase();
      if (hay.indexOf(ql) >= 0) out.push({ m: m, me: me, who: who, text: text, kind: kind, at: at });
    });
    return out;
  }
  function renderSearch() {
    if (!alive()) return;
    const layer = UI.root.querySelector('.tc-search-layer');
    if (!layer) return;
    layer.hidden = !UI.searchOpen;
    if (!UI.searchOpen) return;
    const inp = layer.querySelector('.tc-search-q');
    if (inp && inp.value !== UI.searchQuery) inp.value = UI.searchQuery;
    const clear = layer.querySelector('.tc-search-clear');
    if (clear) clear.hidden = !UI.searchQuery;
    const countEl = layer.querySelector('.tc-search-count');
    const listEl = layer.querySelector('.tc-search-list');
    if (!countEl || !listEl) return;
    const q = UI.searchQuery.trim();
    if (!q) {
      countEl.textContent = '搜索当前联系人的消息、发送人或类型';
      listEl.innerHTML = '<div class="tc-search-empty">输入关键词开始搜索</div>';
      return;
    }
    const hits = searchHits(q);
    countEl.textContent = hits.length
      ? ('找到 ' + hits.length + ' 条' + (hits.length > 200 ? '（显示最近 200 条）' : ''))
      : '没有找到匹配的消息';
    if (!hits.length) {
      listEl.innerHTML = '<div class="tc-search-empty">换个关键词试试</div>';
      return;
    }
    listEl.innerHTML = hits.slice(-200).reverse().map(function (h) {
      return '<button type="button" class="tc-hit-item" data-tc-hit="' + esc(h.m.id || '') + '">' +
        '<span class="tc-hit-meta"><b class="' + (h.me ? 'me' : 'ta') + '">' + esc(h.who) + '</b>' +
          (h.kind ? '<i>' + esc(h.kind) + '</i>' : '') +
          '<em>' + esc(shortDay(h.at) + ' ' + timeStr(h.at)) + '</em></span>' +
        '<span class="tc-hit-text">' + highlight(h.text || '（无文字内容）', q) + '</span>' +
      '</button>';
    }).join('');
  }
  function openSearch() {
    if (!UI.root) return;
    if (UI.emojiOpen) stkClose();
    UI.sheetOpen = false;
    const sheet = UI.root.querySelector('.tc-sheet-layer');
    if (sheet) sheet.hidden = true;
    UI.searchOpen = true;
    UI.searchQuery = '';
    renderSearch();
    setTimeout(function () {
      if (!alive() || !UI.searchOpen) return;
      const inp = UI.root.querySelector('.tc-search-q');
      if (inp) { inp.value = ''; inp.focus(); }
    }, 30);
  }
  function closeSearch() {
    UI.searchOpen = false;
    UI.searchQuery = '';
    if (UI.root) {
      const layer = UI.root.querySelector('.tc-search-layer');
      if (layer) layer.hidden = true;
    }
  }
  function jumpToHit(mid) {
    if (!mid) return;
    closeSearch();
    requestAnimationFrame(function () {
      if (!alive()) return;
      const items = UI.root.querySelectorAll('.tc-body [data-mid]');
      let el = null;
      for (let i = 0; i < items.length; i++) {
        if (items[i].getAttribute('data-mid') === mid) { el = items[i]; break; }
      }
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('tc-hit-flash');
      void el.offsetWidth;
      el.classList.add('tc-hit-flash');
      setTimeout(function () { if (el) el.classList.remove('tc-hit-flash'); }, 1800);
    });
  }

  function renderAll(forceBottom) {
    if (!alive()) return;
    renderTop();
    renderMessages(forceBottom);
    renderContactSheet();
    syncTopSearchUi();
    if (UI.searchOpen) renderSearch();
    syncComposerState();
    syncQuoteBar();
    const sheet = UI.root.querySelector('.tc-sheet-layer');
    if (sheet) sheet.hidden = !UI.sheetOpen;
  }
  function syncComposerState() {
    if (!UI.root) return;
    const inp = UI.root.querySelector('.tc-field');
    const bar = UI.root.querySelector('.tc-input');
    const send = UI.root.querySelector('.tc-send');
    const has = !!(inp && String(inp.value || '').trim()) && !UI.voiceMode;
    if (bar) bar.classList.toggle('has-text', has);
    if (send) send.disabled = !has;
    if (bar) bar.classList.toggle('voice-on', !!UI.voiceMode);
  }
  function syncQuoteBar() {
    if (!UI.root) return;
    const bar = UI.root.querySelector('#tc-quote-bar');
    if (!bar) return;
    const q = UI.quote;
    if (!q || !q.text) { bar.hidden = true; return; }
    bar.hidden = false;
    const who = bar.querySelector('.tc-quote-who');
    if (who) who.textContent = '引用 ' + (q.from === 'me' ? '我' : contactName(UI.cid));
    const tx = bar.querySelector('.tc-quote-text');
    if (tx) tx.textContent = String(q.text).slice(0, 90);
  }
  /* ---------------- 表情包功能页面（原生字卡库口径 · tchat 蓝灰主题） ---------------- */
  function stkPrefs() {
    try {
      const st = window.Y && window.Y.store;
      if (st && typeof st.prefs === 'function' && typeof st.savePrefs === 'function') return st;
    } catch (e) {}
    return null;
  }
  function stkReadBigPref() {
    try { const st = stkPrefs(); const p = st ? (st.prefs() || {}) : {}; return !!p.emojiBig; } catch (e) { return false; }
  }
  function stkSaveBigPref(on) {
    try {
      const st = stkPrefs(); if (!st) return;
      const p = st.prefs() || {};
      if (on) p.emojiBig = 1; else delete p.emojiBig;
      st.savePrefs(p);
    } catch (e) {}
  }
  function stkReadAutoClose() {
    try {
      const st = stkPrefs(); const p = st ? (st.prefs() || {}) : {};
      return p.stkAutoClose !== false && p.stkAutoClose !== 0;
    } catch (e) { return true; }
  }
  function stkSaveAutoClose(on) {
    try {
      const st = stkPrefs(); if (!st) return;
      const p = st.prefs() || {};
      p.stkAutoClose = on ? 1 : 0;
      st.savePrefs(p);
    } catch (e) {}
  }
  function stkPosKey(book, catKey) { return (book === 'added' ? 'added' : 'preset') + ':' + String(catKey || ''); }
  function stkItemSig(it) { return String((it && it.src) || '') + '|' + String((it && it.text) || ''); }
  function stkCat() { return UI.stkCats[UI.stkActive] || null; }
  function stkGroupsOf(cat) { return cat ? cat.groups.filter(function (g) { return g.items.length; }) : []; }
  function stkCurrentGroupKeys() {
    const cat = stkCat();
    if (!cat || UI.stkGroup === 'all') return [];
    const g = stkGroupsOf(cat).filter(function (x) { return x.name === UI.stkGroup; })[0];
    return g ? g.items.slice(0, 20).map(stkItemSig) : [];
  }
  function stkResolveGroup(groups, saved) {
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
  function stkReadPos() {
    try {
      const raw = localStorage.getItem(STK_POS_KEY);
      if (raw) { const d = JSON.parse(raw); if (d && typeof d === 'object') return d; }
    } catch (e) {}
    return {};
  }
  function stkSavePosNow() {
    const cat = stkCat();
    const grid = UI.root && UI.root.querySelector('.tc-stk-grid');
    const cur = {
      group: UI.stkGroup,
      groupKeys: stkCurrentGroupKeys(),
      scroll: grid ? Math.max(0, Math.round(grid.scrollTop || 0)) : 0
    };
    if (cat) UI.stkPosCats[stkPosKey(UI.stkBook, cat.key)] = cur;
    const state = {
      book: UI.stkBook,
      cat: cat ? cat.key : '',
      group: cur.group,
      groupKeys: cur.groupKeys,
      scroll: cur.scroll,
      cats: UI.stkPosCats
    };
    try { localStorage.setItem(STK_POS_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function stkScheduleSavePos() {
    if (UI.stkTimer) clearTimeout(UI.stkTimer);
    UI.stkTimer = setTimeout(function () { UI.stkTimer = 0; stkSavePosNow(); }, 140);
  }
  function stkBuildCats(cid) {
    const book = UI.stkBook;
    const list = STK_CATS.map(function (c) {
      return { key: c.key, name: c.name, kind: c.kind, groups: [], count: 0 };
    });
    const byKey = {};
    list.forEach(function (c) { byKey[c.key] = c; });
    const seenGroup = {};
    STK_CATS.forEach(function (def) {
      const cat = byKey[def.key];
      if (!cat) return;
      const cards = materialPool(cid, def.path, book);
      cards.forEach(function (card) {
        if (!card) return;
        const text = String(card.text || card.title || card.name || '').trim();
        const src = String(card.src || '').trim();
        if (!text && !src) return;
        if (!text && def.key !== 'sticker' && def.key !== 'image') return;
        const item = {
          kind: src ? 'image' : def.kind,
          src: src,
          text: text || (src ? (def.key === 'image' ? '图片' : '表情包') : ''),
          group: String(card.group || '').trim() || '未分组',
          catKey: def.key
        };
        const gname = item.group;
        let bag = null;
        for (let i = 0; i < cat.groups.length; i++) {
          if (cat.groups[i].name === gname) { bag = cat.groups[i]; break; }
        }
        if (!bag) { bag = { name: gname, items: [] }; cat.groups.push(bag); }
        const key = (item.src || '') + '|' + (item.text || '');
        const sk = def.key + '\n' + gname;
        const seen = seenGroup[sk] || (seenGroup[sk] = {});
        if (seen[key]) return;
        seen[key] = 1;
        bag.items.push(item);
        cat.count++;
      });
    });
    return list;
  }
  function stkEmptyHtml(key) {
    if (key === 'sticker') return '<div class="tc-stk-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」，选「表情包」上传图片，这里就会出现。</span></div>';
    if (key === 'image') return '<div class="tc-stk-empty"><b>还没有图片</b><span>在字卡库「图片」分类里加的字卡，会出现在这里。</span></div>';
    if (key === 'kao') return '<div class="tc-stk-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里加一张，就会出现在这里。</span></div>';
    return '<div class="tc-stk-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里加一个 emoji，就会出现在这里。</span></div>';
  }
  function stkUpdateStyleBtn() {
    const btn = UI.root && UI.root.querySelector('.tc-stk-style');
    if (!btn) return;
    btn.textContent = UI.stkBig ? '大表情' : '小气泡';
    btn.classList.toggle('on', UI.stkBig);
    btn.setAttribute('aria-pressed', UI.stkBig ? 'true' : 'false');
    btn.setAttribute('aria-label', UI.stkBig ? '发送样式：大透明表情，点击切换为小气泡' : '发送样式：小气泡，点击切换为大透明表情');
    btn.title = UI.stkBig ? '当前：大透明表情（点击切回小气泡）' : '当前：小气泡（点击切换大透明表情）';
  }
  function stkUpdateModeBtn() {
    const btn = UI.root && UI.root.querySelector('.tc-stk-mode');
    if (!btn) return;
    btn.textContent = UI.stkAutoClose ? '发送后关闭' : '发送后保持';
    btn.classList.toggle('on', UI.stkAutoClose);
    btn.setAttribute('aria-pressed', UI.stkAutoClose ? 'true' : 'false');
    btn.setAttribute('aria-label', UI.stkAutoClose ? '发送后自动关闭面板，点击切换为保持打开' : '发送后保持面板打开手动关闭，点击切换为自动关闭');
    btn.title = UI.stkAutoClose ? '发送后关闭面板（点击切换为保持打开）' : '发送后保持面板打开（点击切换为自动关闭）';
  }
  function stkFillPendingImgs() {
    const root = UI.root;
    if (!root) return;
    const imgs = root.querySelectorAll('.tc-stk-grid img[data-stk-ref]');
    Array.prototype.forEach.call(imgs, function (img) {
      const ref = img.getAttribute('data-stk-ref');
      const src = mediaSrc(ref);
      if (src) { img.src = src; img.removeAttribute('data-stk-ref'); }
    });
  }
  function stkAppendChunk(autoMore) {
    const root = UI.root;
    if (!root) return;
    const grid = root.querySelector('.tc-stk-grid');
    if (!grid || UI.stkRenderPos >= UI.stkEntries.length) return;
    const end = Math.min(UI.stkEntries.length, UI.stkRenderPos + STK_CHUNK);
    let html = '';
    for (let k = UI.stkRenderPos; k < end; k++) {
      const e = UI.stkEntries[k];
      if (e.title) {
        html += '<div class="tc-stk-gtitle"><b>' + esc(e.name) + '</b><span>' + e.count + '</span></div>';
        continue;
      }
      const it = e.it, i = e.i;
      let inner = '';
      if (it.src) {
        const ref = String(it.src);
        if (/^mref:/.test(ref)) {
          const fast = mediaSrc(ref);
          inner = fast
            ? '<img src="' + esc(fast) + '" alt="" loading="lazy" decoding="async">'
            : '<img data-stk-ref="' + esc(ref) + '" alt="" loading="lazy" decoding="async">';
        } else {
          inner = '<img src="' + esc(ref) + '" alt="" loading="lazy" decoding="async">';
        }
      } else {
        const txt = String(it.text || '');
        let small = false;
        if (it.kind !== 'text' && txt.length > 2) {
          try { small = !/^\p{Extended_Pictographic}/u.test(txt); } catch (err) { small = false; }
        }
        const cls = it.kind === 'text' ? ' kao' : (small ? ' small' : '');
        inner = '<span class="tc-stk-txt' + cls + '">' + esc(txt) + '</span>';
      }
      html += '<button type="button" class="tc-stk-item" data-tc="stk-item" data-i="' + i + '" aria-label="发送 ' + esc(it.text || (it.catKey === 'image' ? '图片' : '表情包')) + '">' + inner + '</button>';
    }
    UI.stkRenderPos = end;
    grid.insertAdjacentHTML('beforeend', html);
    stkFillPendingImgs();
    if (autoMore && grid.clientHeight > 0 && grid.scrollHeight <= grid.clientHeight + 40 && UI.stkRenderPos < UI.stkEntries.length) stkAppendChunk(true);
  }
  function stkRenderGroups(cat, groups) {
    const el = UI.root && UI.root.querySelector('.tc-stk-groups');
    if (!el) return;
    if (!groups.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const chip = function (name, label, count) {
      return '<button type="button" class="tc-stk-gchip' + (UI.stkGroup === name ? ' on' : '') + '" data-tc="stk-group" data-g="' + esc(name) + '">' + esc(label) + ' · ' + count + '</button>';
    };
    let html;
    if (groups.length > 8) {
      html = chip('all', '全部', cat.count);
      if (UI.stkGroup !== 'all') {
        const cur = groups.filter(function (g) { return g.name === UI.stkGroup; })[0];
        if (cur) html += chip(cur.name, cur.name, cur.items.length);
      }
      html += '<button type="button" class="tc-stk-gchip tc-stk-gmore" data-tc="stk-gpick-open">选分组 · ' + groups.length + '</button>';
    } else {
      html = chip('all', '全部', cat.count) + groups.map(function (g) {
        return chip(g.name, g.name, g.items.length);
      }).join('');
    }
    el.innerHTML = html;
  }
  function stkGpickRows(q) {
    const cat = stkCat();
    if (!cat) return '';
    const groups = stkGroupsOf(cat);
    const norm = String(q || '').trim().toLowerCase();
    const rows = [{ name: 'all', label: '全部', count: cat.count }].concat(groups.map(function (g) {
      return { name: g.name, label: g.name, count: g.items.length };
    })).filter(function (x) {
      return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
    });
    if (!rows.length) return '<div class="tc-stk-gempty">没有匹配的分组</div>';
    return rows.map(function (x) {
      return '<button type="button" class="tc-stk-grow' + (UI.stkGroup === x.name ? ' on' : '') + '" data-tc="stk-gpick-set" data-g="' + esc(x.name) + '">' +
        '<span class="tc-stk-grow-nm">' + esc(x.label) + '</span>' +
        '<span class="tc-stk-grow-ct">' + x.count + ' 张</span></button>';
    }).join('');
  }
  function stkPaintGpick(q) {
    const list = UI.root && UI.root.querySelector('.tc-stk-gpick-list');
    if (list) list.innerHTML = stkGpickRows(q);
  }
  function stkOpenGpick() {
    const el = UI.root && UI.root.querySelector('.tc-stk-gpick');
    const q = UI.root && UI.root.querySelector('.tc-stk-gpick-q');
    if (!el || !stkCat()) return;
    if (q) q.value = '';
    stkPaintGpick('');
    el.hidden = false;
  }
  function stkCloseGpick() {
    const el = UI.root && UI.root.querySelector('.tc-stk-gpick');
    if (!el) return;
    el.hidden = true;
    const q = UI.root.querySelector('.tc-stk-gpick-q');
    if (q) q.value = '';
  }
  function stkDefaultCat() {
    for (let i = 0; i < UI.stkCats.length; i++) {
      if (UI.stkCats[i].key === 'emoji' && UI.stkCats[i].count) return i;
    }
    for (let i = 0; i < UI.stkCats.length; i++) {
      if (UI.stkCats[i].count) return i;
    }
    return 0;
  }
  function stkDraw() {
    const root = UI.root;
    if (!root) return;
    const cat = stkCat();
    const books = root.querySelector('.tc-stk-books');
    if (books) {
      Array.prototype.forEach.call(books.querySelectorAll('[data-book]'), function (b) {
        const on = b.dataset.book === UI.stkBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const packs = root.querySelector('.tc-stk-packs');
    if (packs) {
      packs.innerHTML = UI.stkCats.map(function (c, i) {
        return '<button type="button" class="tc-stk-pack' + (i === UI.stkActive ? ' on' : '') + '" data-tc="stk-pack" data-pack="' + i + '" role="tab" aria-selected="' + (i === UI.stkActive ? 'true' : 'false') + '">' +
          '<b>' + esc(c.name) + '</b><span>' + c.count + '</span></button>';
      }).join('');
    }
    const titleB = root.querySelector('.tc-stk-cat');
    const countEl = root.querySelector('.tc-stk-count');
    const styleBtn = root.querySelector('.tc-stk-style');
    const grid = root.querySelector('.tc-stk-grid');
    const groupsEl = root.querySelector('.tc-stk-groups');
    if (!grid) return;
    UI.stkFlat = [];
    UI.stkEntries = [];
    UI.stkRenderPos = 0;
    stkCloseGpick();
    if (!cat) {
      if (titleB) titleB.textContent = '表情';
      if (countEl) countEl.textContent = '';
      if (groupsEl) { groupsEl.hidden = true; groupsEl.innerHTML = ''; }
      if (styleBtn) styleBtn.hidden = true;
      grid.innerHTML = '<div class="tc-stk-empty"><b>还没有表情</b><span>去桌面「字卡库」上传表情包，这里就会显示。</span></div>';
      return;
    }
    const groups = stkGroupsOf(cat);
    if (UI.stkGroup !== 'all' && !groups.some(function (g) { return g.name === UI.stkGroup; })) UI.stkGroup = 'all';
    if (titleB) titleB.textContent = cat.name;
    if (countEl) countEl.textContent = cat.count + ' 张';
    stkRenderGroups(cat, groups);
    const showStyle = cat.key === 'emoji' && cat.count > 0;
    if (styleBtn) { styleBtn.hidden = !showStyle; stkUpdateStyleBtn(); }
    if (!cat.count) {
      grid.innerHTML = stkEmptyHtml(cat.key);
      return;
    }
    const shown = UI.stkGroup === 'all' ? groups : groups.filter(function (g) { return g.name === UI.stkGroup; });
    const showGroup = UI.stkGroup === 'all' && groups.length > 1;
    shown.forEach(function (g) {
      if (showGroup) UI.stkEntries.push({ title: true, name: g.name, count: g.items.length });
      g.items.forEach(function (it) {
        const i = UI.stkFlat.length;
        UI.stkFlat.push(it);
        UI.stkEntries.push({ it: it, i: i });
      });
    });
    grid.innerHTML = '';
    grid.scrollTop = 0;
    stkAppendChunk(true);
  }
  function stkRestoreScroll(y) {
    const root = UI.root;
    if (!root || !(y > 0)) return;
    const grid = root.querySelector('.tc-stk-grid');
    if (!grid) return;
    let guard = 0;
    while (grid.scrollHeight < y + grid.clientHeight && UI.stkRenderPos < UI.stkEntries.length && guard++ < 80) stkAppendChunk(false);
    grid.scrollTop = y;
    requestAnimationFrame(function () {
      if (!UI.emojiOpen || !UI.root) return;
      const g = UI.root.querySelector('.tc-stk-grid');
      if (!g) return;
      let n = 0;
      while (g.scrollHeight < y + g.clientHeight && UI.stkRenderPos < UI.stkEntries.length && n++ < 80) stkAppendChunk(false);
      g.scrollTop = y;
    });
  }
  function stkSelectPack(i) {
    if (!(i >= 0) || i === UI.stkActive) return;
    stkSavePosNow();
    UI.stkActive = i;
    stkCloseGpick();
    const cat = stkCat();
    const entry = cat ? UI.stkPosCats[stkPosKey(UI.stkBook, cat.key)] : null;
    const gr = stkResolveGroup(stkGroupsOf(cat), entry || {});
    UI.stkGroup = gr.name;
    stkDraw();
    if (entry && gr.ok) stkRestoreScroll(Number(entry.scroll) || 0);
    stkSavePosNow();
  }
  function stkSelectBook(book) {
    book = book === 'added' ? 'added' : 'preset';
    if (book === UI.stkBook) return;
    stkSavePosNow();
    UI.stkBook = book;
    UI.stkActive = 0;
    stkCloseGpick();
    UI.stkCats = stkBuildCats(UI.cid);
    UI.stkActive = stkDefaultCat();
    const cat = stkCat();
    const entry = cat ? UI.stkPosCats[stkPosKey(UI.stkBook, cat.key)] : null;
    const gr = stkResolveGroup(stkGroupsOf(cat), entry || {});
    UI.stkGroup = gr.name;
    stkDraw();
    if (entry && gr.ok) stkRestoreScroll(Number(entry.scroll) || 0);
    stkSavePosNow();
  }
  function stkOpen() {
    if (!UI.cid || !UI.root) return;
    const root = UI.root;
    const sheet = root.querySelector('.tc-stk');
    if (!sheet) return;
    if (UI.plusOpen) setPlusOpen(false);
    if (UI.voiceMode) { UI.voiceMode = false; syncComposerState(); }
    UI.emojiOpen = true;
    UI.stkBig = stkReadBigPref();
    UI.stkAutoClose = stkReadAutoClose();
    const saved = stkReadPos();
    UI.stkBook = saved.book === 'added' ? 'added' : 'preset';
    UI.stkPosCats = (saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
    UI.stkCats = stkBuildCats(UI.cid);
    let ci = -1;
    const savedCat = String(saved.cat || '');
    if (savedCat) {
      for (let i = 0; i < UI.stkCats.length; i++) {
        if (UI.stkCats[i].key === savedCat) { ci = i; break; }
      }
    }
    const catMatched = ci >= 0 && UI.stkCats[ci].count > 0;
    UI.stkActive = catMatched ? ci : stkDefaultCat();
    const curCat = stkCat();
    const savedEntry = curCat ? UI.stkPosCats[stkPosKey(UI.stkBook, curCat.key)] : null;
    const posSrc = savedEntry || (catMatched ? saved : null);
    const gr = stkResolveGroup(stkGroupsOf(curCat), posSrc || {});
    UI.stkGroup = gr.name;
    stkUpdateModeBtn();
    stkUpdateStyleBtn();
    stkDraw();
    sheet.hidden = false;
    void sheet.offsetWidth;
    sheet.classList.add('show');
    const btn = root.querySelector('[data-tc="emoji"]');
    if (btn) { btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); }
    if (posSrc && gr.ok) stkRestoreScroll(Number(posSrc.scroll) || 0);
    stkFillPendingImgs();
    stkSavePosNow();
  }
  function stkClose() {
    const root = UI.root;
    if (!root) return;
    const sheet = root.querySelector('.tc-stk');
    if (UI.stkTimer) { clearTimeout(UI.stkTimer); UI.stkTimer = 0; }
    UI.emojiOpen = false;
    const btn = root.querySelector('[data-tc="emoji"]');
    if (btn) { btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); }
    if (!sheet || sheet.hidden) return;
    if (sheet.classList.contains('show')) stkSavePosNow();
    stkCloseGpick();
    sheet.classList.remove('show');
    setTimeout(function () { if (sheet && !sheet.classList.contains('show')) sheet.hidden = true; }, 240);
  }
  function stkToggle() {
    if (UI.emojiOpen) stkClose();
    else stkOpen();
  }
  function stkSendItem(item) {
    const cid = UI.cid;
    if (!item || !cid) return;
    const at = Date.now();
    let fields;
    if (item.src) {
      const isSticker = item.catKey === 'sticker';
      fields = { kind: isSticker ? 'sticker' : 'image', img: item.src, src: item.src, text: item.text || (isSticker ? '表情包' : '图片'), at: at };
    } else if (item.kind === 'emoji') {
      fields = { kind: 'emoji', text: item.text, at: at };
      if (UI.stkBig) fields.big = 1;
    } else if (item.catKey === 'sticker') {
      fields = { kind: 'sticker', text: item.text || '表情包', img: '', at: at };
    } else {
      fields = { kind: 'text', text: item.text, at: at };
    }
    const sent = pushMsg(cid, 'me', fields);
    markTchatActive(cid);
    if (sent) {
      relayOutgoing(cid, sent);
      if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
    }
    renderMessages(true);
    scheduleReply(cid, item.src ? (item.catKey === 'sticker' ? '表情' : '图片') : (item.kind === 'emoji' ? '表情' : String(item.text || '').slice(0, 200)));
    if (UI.stkAutoClose) stkClose();
  }
  function stkSheetHtml() {
    return '<header class="tc-stk-head">' +
        '<button type="button" class="tc-stk-mode" data-tc="stk-mode" aria-pressed="true">发送后关闭</button>' +
        '<b>表 情</b>' +
        '<button type="button" class="tc-stk-x" data-tc="stk-close" aria-label="关闭表情包">×</button>' +
      '</header>' +
      '<div class="tc-stk-body">' +
        '<nav class="tc-stk-packs" aria-label="表情分类"></nav>' +
        '<div class="tc-stk-main">' +
          '<div class="tc-stk-books" role="tablist" aria-label="字卡来源">' +
            '<button type="button" class="tc-stk-book" data-tc="stk-book" data-book="preset" role="tab">系统预设字卡</button>' +
            '<button type="button" class="tc-stk-book" data-tc="stk-book" data-book="added" role="tab">自行添加字卡</button>' +
          '</div>' +
          '<div class="tc-stk-title">' +
            '<div class="tc-stk-title-row">' +
              '<b class="tc-stk-cat">表情</b><span class="tc-stk-count"></span>' +
              '<button type="button" class="tc-stk-style" data-tc="stk-style" aria-pressed="false">小气泡</button>' +
            '</div>' +
            '<div class="tc-stk-groups" hidden></div>' +
          '</div>' +
          '<div class="tc-stk-grid"></div>' +
          '<div class="tc-stk-gpick" hidden>' +
            '<header class="tc-stk-gpick-head"><b>选择分组</b><button type="button" class="tc-stk-gpick-x" data-tc="stk-gpick-close" aria-label="关闭分组选择">×</button></header>' +
            '<div class="tc-stk-gpick-search"><input type="search" class="tc-stk-gpick-q" placeholder="搜索分组名…" autocomplete="off" aria-label="搜索分组"></div>' +
            '<div class="tc-stk-gpick-list"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<p class="tc-stk-foot">点一下直接发送 · 收起后继续聊天</p>';
  }
  /* 字卡图片延后加载到就绪时补上 */
  ['yanio-media-loaded', 'yanio-media-updated', 'yanio-media-ready'].forEach(function (ev) {
    window.addEventListener(ev, function () {
      stkFillPendingImgs();
      try { tcFillMsgMedia(); } catch (e) {}
    });
  });

  /* ---------------- 动作 ---------------- */
  function openContact(cid) {
    const CC = C();
    if (!CC || !cid) return;
    if (POV) cid = povOwnerCid();
    if (UI.draftTimer) { clearTimeout(UI.draftTimer); UI.draftTimer = 0; }
    if (UI.selectCtl) { const old = UI.selectCtl; UI.selectCtl = null; try { old.stop(); } catch (e) {} }
    if (UI.voiceMode && tcRec) tcFinishHold(false);
    UI.cid = cid;
    UI.msgFromCid = cid;
    UI.msgFrom = null;
    rememberActive(cid);
    markTchatActive(cid);
    UI.sheetOpen = false;
    UI.searchOpen = false;
    UI.quote = null;
    if (UI.emojiOpen) stkClose();
    if (UI.root) { setPlusOpen(false); closeCallSheet(); closeFavSheet(); }
    const inp = UI.root && UI.root.querySelector('.tc-field');
    if (inp) inp.value = draftOf(cid);
    markTchatRead(cid);
    renderAll(true);
  }
  function doSend() {
    if (!UI.cid) return;
    const bar = UI.root.querySelector('.tc-input');
    const inp = UI.root.querySelector('.tc-field');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    const cid = UI.cid;
    inp.value = '';
    if (UI.emojiOpen) stkClose();
    UI.plusOpen = false;
    const q = UI.quote;
    UI.quote = null;
    const fields = { kind: 'text', text: text, at: Date.now() };
    if (q && q.text) fields.quote = { from: q.from === 'me' ? 'me' : 'ta', text: String(q.text).slice(0, 120) };
    const sent = pushMsg(cid, 'me', fields);
    clearDraft(cid);
    markTchatActive(cid);
    if (sent) {
      relayOutgoing(cid, sent);
      if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
    }
    renderMessages(true);
    syncComposerState();
    syncQuoteBar();
    scheduleReply(cid, text);
  }

  /* ---------------- 长按菜单 / 多选 / 引用 / 撤回 / 删除 ---------------- */
  function findInDoc(d, mid) {
    if (!d || !mid || !Array.isArray(d.messages)) return null;
    for (let i = d.messages.length - 1; i >= 0; i--) {
      if (d.messages[i] && d.messages[i].id === mid) return d.messages[i];
    }
    return null;
  }
  function startSelect(startEl, startMid) {
    const md = H.msgActions;
    if (!md || !md.startSelect || !UI.root || !UI.cid) return;
    if (UI.selectCtl) { const old = UI.selectCtl; UI.selectCtl = null; try { old.stop(); } catch (e) {} }
    const box = UI.root.querySelector('.tc-body');
    if (!box) return;
    const cid = UI.cid;
    const ctl = md.startSelect(box, {
      itemSelector: '.tc-msg[data-mid]:not(.tc-sys)',
      onForward: function (els) {
        const d = docOf(cid);
        const picked = [];
        els.forEach(function (el) {
          const m = findInDoc(d, el.getAttribute('data-mid'));
          if (m && !m.recalled && m.from !== 'sys') picked.push(m);
        });
        if (!picked.length) return;
        if (md.pickForward) md.pickForward(picked, 'tchat');
        else {
          let ok = 0;
          picked.forEach(function (p) { if (H.forwardToChat && H.forwardToChat(p, 'tchat', { cid: cid })) ok++; });
          toast(ok ? '已转发到聊天' : '这些内容转发不了');
        }
      },
      onFav: function (els) {
        const d = docOf(cid);
        const now = Date.now();
        let n = 0;
        els.forEach(function (el) {
          const m = findInDoc(d, el.getAttribute('data-mid'));
          if (m && !m.recalled) { m.fav = now; n++; }
        });
        if (!n) return;
        saveDoc(cid, d);
        renderMessages(false);
        toast('已收藏');
      },
      onDelete: function (els) {
        const ids = {};
        els.forEach(function (el) {
          const id = el.getAttribute('data-mid');
          if (id) ids[id] = 1;
        });
        const d = docOf(cid);
        d.messages = (d.messages || []).filter(function (m) { return !m || !ids[m.id]; });
        saveDoc(cid, d);
        renderMessages(false);
        toast('已删除');
      },
      onExit: function () { if (UI.selectCtl === ctl) UI.selectCtl = null; }
    });
    if (!ctl) return;
    UI.selectCtl = ctl;
    let el = startEl || null;
    if (!el && startMid) { try { el = box.querySelector('.tc-msg[data-mid="' + String(startMid).replace(/"/g, '\\"') + '"]'); } catch (e) { el = null; } }
    ctl.start(el);
  }
  function openMsgMenu(el, x, y) {
    const md = H.msgActions;
    if (!md || !md.open || !UI.cid) return;
    const mid = el && el.getAttribute ? el.getAttribute('data-mid') : '';
    const cid = UI.cid;
    const d0 = docOf(cid);
    const m0 = findInDoc(d0, mid);
    if (!m0 || m0.recalled || m0.from === 'sys' || m0.kind === 'sys') return;
    const mine = m0.from === 'me';
    const preview = previewOf(m0) || '';
    const items = [];
    if (preview) {
      items.push({ key: 'copy', icon: '⧉', label: '复制', onClick: function () { md.copy(preview); } });
      items.push({
        key: 'quote', icon: '❝', label: '引用',
        onClick: function () {
          UI.quote = { from: m0.from, text: preview.slice(0, 90) };
          syncQuoteBar();
          const inp = UI.root && UI.root.querySelector('.tc-field');
          if (inp) { try { inp.focus(); } catch (e) {} }
        }
      });
    }
    if (m0.kind === 'text' && md.voiceAvailable && md.voiceAvailable(mine, m0.text || '')) {
      items.push({ key: 'speak', icon: '♪', label: '朗读', onClick: function () { md.speak(m0.text || '', cid); } });
    }
    const imgRef = m0.kind === 'image' || m0.kind === 'sticker' ? String(m0.img || m0.src || '') : '';
    if (imgRef && md.saveToAlbum) {
      items.push({ key: 'album', icon: '▣', label: '存相册', onClick: function () { md.saveToAlbum(imgRef, m0.text || '聊天图片'); } });
    }
    items.push({ key: 'select', icon: '☰', label: '多选', onClick: function () { startSelect(el, mid); } });
    if (mine) {
      items.push({
        key: 'recall', icon: '↺', label: '撤回', danger: true,
        onClick: function () {
          const d = docOf(cid);
          const m = findInDoc(d, mid);
          if (!m) return;
          m.recalled = 1;
          m.recalledAt = Date.now();
          saveDoc(cid, d);
          renderMessages(false);
          toast('已撤回');
        }
      });
    }
    items.push({
      key: 'del', icon: '⌫', label: '删除', danger: true,
      onClick: function () {
        const go = function () {
          const d = docOf(cid);
          d.messages = (d.messages || []).filter(function (x) { return !x || x.id !== mid; });
          saveDoc(cid, d);
          renderMessages(false);
          toast('已删除');
        };
        if (typeof H.confirm === 'function') {
          H.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
        } else if (window.confirm && window.confirm('删除这条消息？')) go();
      }
    });
    const anchor = (el.querySelector && el.querySelector('.tc-bubble, .tc-pic, .tc-voice, .tc-packet, .tc-card, .tc-sticker-text')) || el;
    md.open(anchor, items, { x: x, y: y });
  }

  /* ---------------- 真实录音 / 语音播放 ---------------- */
  let tcRec = null;
  let tcVoiceAudio = null;
  let tcVoiceBtn = null;
  function tcStopStream(stream) {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
  }
  function tcPickAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function tcBlobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function tcBeginVoice(e, hold) {
    if (tcRec || !UI.cid) return;
    if (window.isSecureContext === false) { toast('当前页面不是安全连接，无法录音'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      toast('这个浏览器不支持录音'); return;
    }
    const st = { cid: UI.cid, y: Number(e.clientY) || 0, hold: hold, stream: null, recorder: null, chunks: [], startAt: 0, cancelSlide: false, timer: 0 };
    tcRec = st;
    hold.classList.add('rec');
    hold.textContent = '正在准备…';
    st.timer = setInterval(function () {
      if (tcRec !== st) return;
      if (st.startAt && (Date.now() - st.startAt) / 1000 >= 60) tcFinishHold(false);
    }, 200);
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (tcRec !== st) { tcStopStream(stream); return; }
      st.stream = stream;
      if (st.cancelSlide) { tcFinishHold(false); return; }
      try {
        const mime = tcPickAudioMime();
        const rec = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) st.chunks.push(ev.data); };
        rec.start();
        st.recorder = rec;
        st.startAt = Date.now();
        if (st.hold) st.hold.textContent = st.cancelSlide ? '松开 取消' : '松开 发送';
      } catch (err) {
        tcFinishHold(false);
        toast('录音没有启动成功，请重试');
      }
    }, function () {
      if (tcRec !== st) return;
      tcFinishHold(false);
      toast('无法打开麦克风，请检查浏览器权限');
    });
  }
  function tcFinishHold(commit) {
    const st = tcRec;
    if (!st) return;
    tcRec = null;
    if (st.timer) { clearInterval(st.timer); st.timer = 0; }
    if (st.hold) {
      st.hold.classList.remove('rec');
      st.hold.classList.remove('cancel');
      st.hold.textContent = '按住 说话';
    }
    const dur = st.startAt ? (Date.now() - st.startAt) / 1000 : 0;
    const activeRec = st.recorder && st.recorder.state !== 'inactive' ? st.recorder : null;
    const cancel = !commit || st.cancelSlide;
    if (cancel || dur < 0.6 || !activeRec) {
      if (activeRec) { try { activeRec.onstop = null; activeRec.stop(); } catch (e) {} }
      tcStopStream(st.stream);
      if (!cancel && !activeRec) toast('正在打开麦克风，请按住说话再松开');
      else if (!cancel && dur < 0.6) toast('按住说话，松开发送');
      return;
    }
    const sec = Math.min(60, Math.max(1, Math.round(dur)));
    const cid = st.cid;
    const stopped = new Promise(function (resolve) {
      activeRec.onstop = function () {
        const chunks = st.chunks.slice();
        const mime = activeRec.mimeType || 'audio/webm';
        tcStopStream(st.stream);
        resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      };
      try { activeRec.stop(); } catch (e) { tcStopStream(st.stream); resolve(null); }
    });
    stopped.then(function (blob) {
      if (!blob || !blob.size) { toast('没录到声音，请重试'); return; }
      return tcBlobToDataURL(blob).then(function (data) {
        if (!data) { toast('语音保存失败，请重试'); return; }
        const ref = tcHoldMedia(data, 'tchat-voice');
        if (!ref) { toast('语音保存失败，请重试'); return; }
        if (!UI.root || UI.cid !== cid) return;
        const sent = pushMsg(cid, 'me', { kind: 'voice', dur: sec, audio: ref, text: '语音', at: Date.now() });
        markTchatActive(cid);
        if (sent) relayOutgoing(cid, sent);
        renderMessages(true);
        scheduleReply(cid, '语音');
      });
    });
  }
  function stopTchatVoice() {
    if (tcVoiceAudio) {
      try { tcVoiceAudio.pause(); } catch (e) {}
      tcVoiceAudio = null;
    }
    if (tcVoiceBtn && tcVoiceBtn.classList) tcVoiceBtn.classList.remove('playing');
    tcVoiceBtn = null;
  }
  function playTchatVoice(mid) {
    const d = docOf(UI.cid);
    const m = findInDoc(d, mid);
    if (!m) return;
    const btn = UI.root && UI.root.querySelector('[data-tc="play-voice"][data-mid="' + String(mid).replace(/"/g, '\\"') + '"]');
    if (tcVoiceAudio && tcVoiceBtn === btn) { stopTchatVoice(); return; }
    stopTchatVoice();
    const raw = String(m.audio || (m.voice && m.voice.audio) || '').trim();
    if (!raw) { toast('这条语音没有音频文件'); return; }
    let src = mediaSrc(raw);
    if (!src && raw.indexOf('mref:') === 0) {
      const med = window.Y && Y.store && Y.store.media;
      if (med && typeof med.getRaw === 'function' && typeof med.nameFrom === 'function') {
        med.getRaw(med.nameFrom(raw)).then(function (val) {
          if (!val || !btn || !btn.isConnected) return;
          let url = '';
          if (typeof val === 'string') url = val;
          else if (window.URL && val instanceof Blob) url = URL.createObjectURL(val);
          if (url) startAudio(url);
        }).catch(function () { toast('语音播放失败'); });
        return;
      }
    }
    if (!src) { toast('语音播放失败'); return; }
    startAudio(src);
    function startAudio(url) {
      try {
        const audio = new Audio(url);
        tcVoiceAudio = audio;
        tcVoiceBtn = btn;
        if (btn) btn.classList.add('playing');
        const done = function () { if (tcVoiceAudio === audio) stopTchatVoice(); };
        audio.onended = done;
        audio.onerror = function () { done(); toast('语音播放失败'); };
        const pr = audio.play();
        if (pr && pr.catch) pr.catch(function () { done(); });
      } catch (e) { toast('语音播放失败'); }
    }
  }

  function bind(root) {
    root.innerHTML =
      '<div class="tc-app">' +
        '<header class="tc-top">' +
          '<button class="tc-back" type="button" data-tc="back" aria-label="返回主页">‹</button>' +
          '<button class="tc-title" type="button" data-tc="contacts" aria-label="切换联系人">—</button>' +
          '<div class="tc-top-actions">' +
            '<button class="tc-top-search" type="button" data-tc="open-search" aria-label="搜索聊天记录" title="搜索聊天记录" hidden>' +
              '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="11" cy="11" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.6 15.6 4.3 4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
            '</button>' +
            '<button class="tc-menu" type="button" data-tc="contacts" aria-label="联系人与菜单">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 6h18v2H3zM3 11h18v2H3zM3 16h18v2H3z" fill="currentColor"/></svg>' +
            '</button>' +
          '</div>' +
        '</header>' +
        '<div class="tc-chat-stage">' +
          '<div class="tc-body"></div>' +
          '<section class="tc-stk" hidden role="dialog" aria-modal="true" aria-label="表情包">' + stkSheetHtml() + '</section>' +
        '</div>' +
        '<div class="tc-plus-panel" hidden>' + plusPanelHtml() + '</div>' +
        '<div class="tc-quote-bar" id="tc-quote-bar" hidden>' +
          '<span class="tc-quote-who"></span>' +
          '<span class="tc-quote-text"></span>' +
          '<button type="button" class="tc-quote-x" data-tc="quote-cancel" aria-label="取消引用">×</button>' +
        '</div>' +
        '<div class="tc-input">' +
          '<button class="tc-add" type="button" data-tc="plus" title="更多功能" aria-label="更多功能" aria-expanded="false">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
          '</button>' +
          '<div class="tc-pill">' +
            '<input class="tc-field" type="text" maxlength="500" placeholder="" aria-label="输入消息" autocomplete="off">' +
            '<button class="tc-hold" type="button" data-tc="voice-hold" aria-label="按住说话">按住 说话</button>' +
            '<div class="tc-tools">' +
              '<button class="tc-tool" type="button" data-tc="gift" title="礼物" aria-label="礼物">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5.5 12.5V20h13v-7.5M12 8.5V20"/><path d="M12 8.5S11 4.5 8.5 4.5a2.1 2.1 0 0 0 0 4h3.5zM12 8.5s1-4 3.5-4a2.1 2.1 0 0 1 0 4H12z"/></svg>' +
              '</button>' +
              '<button class="tc-tool" type="button" data-tc="action" title="旁白 / 动作" aria-label="旁白或动作">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="5.5"/><path d="M10.1 9.2c-1.2 1.7-1.2 4 0 5.7M13.9 9.2c1.2 1.7 1.2 4 0 5.7"/></svg>' +
              '</button>' +
              '<button class="tc-tool" type="button" data-tc="emoji" title="表情" aria-label="表情">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.4 14.2c.9 1.5 2.1 2.2 3.6 2.2s2.7-.7 3.6-2.2"/><circle cx="9.1" cy="9.8" r=".9" fill="currentColor" stroke="none"/><circle cx="14.9" cy="9.8" r=".9" fill="currentColor" stroke="none"/></svg>' +
              '</button>' +
            '</div>' +
            '<button class="tc-send" type="button" data-tc="send" disabled title="发送" aria-label="发送">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12h14M12.5 6l6 6-6 6"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="tc-sheet-layer" hidden>' +
          '<div class="tc-sheet-mask" data-tc="close-sheet"></div>' +
          '<section class="tc-sheet" role="dialog" aria-modal="true" aria-label="聊天菜单">' +
            '<div class="tc-sheet-head"><b>聊天菜单</b><button type="button" class="tc-sheet-x" data-tc="close-sheet" aria-label="关闭">×</button></div>' +
            '<button type="button" class="tc-sheet-search" data-tc="open-search">' +
              '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.6 15.6 4.3 4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
              '<span>搜索聊天记录</span>' +
            '</button>' +
            '<button type="button" class="tc-sheet-toggle" data-tc="toggle-top-search" role="switch" aria-checked="false">' +
              '<span class="tc-sheet-toggle-main"><b>顶部搜索按钮</b><em>在顶栏右侧显示搜索图标，方便直接搜聊天记录</em></span>' +
              '<span class="tc-sheet-switch" aria-hidden="true"></span>' +
            '</button>' +
            '<div class="tc-sheet-label">联系人</div>' +
            '<div class="tc-sheet-list"></div>' +
            '<button type="button" class="tc-sheet-manage" data-tc="manage">管理联系人 →</button>' +
            '<button type="button" class="tc-sheet-manage tc-sheet-exit" data-tc="exit">退出 tchat</button>' +
          '</section>' +
        '</div>' +
        '<div class="tc-search-layer" hidden>' +
          '<header class="tc-search-head">' +
            '<button class="tc-back" type="button" data-tc="search-close" aria-label="返回聊天">‹</button>' +
            '<b>搜索聊天记录</b>' +
            '<span class="tc-search-head-pad" aria-hidden="true"></span>' +
          '</header>' +
          '<div class="tc-search-bar">' +
            '<label class="tc-search-field">' +
              '<svg class="tc-search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.6 15.6 4.3 4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
              '<input class="tc-search-q" type="search" autocomplete="off" spellcheck="false" placeholder="搜消息、发送人或类型…" aria-label="搜索聊天记录">' +
              '<button class="tc-search-clear" type="button" data-tc="search-clear" aria-label="清除搜索" hidden>×</button>' +
            '</label>' +
          '</div>' +
          '<div class="tc-search-count"></div>' +
          '<div class="tc-search-list"></div>' +
        '</div>' +
        '<input type="file" accept="image/*" data-tc-file hidden>' +
        '<input type="file" accept="video/*" data-tc-video hidden>' +
        '<input type="file" accept="image/*" capture="environment" data-tc-camera hidden>' +
        '<div class="tc-call-layer" hidden>' +
          '<div class="tc-call-mask" data-tc="call-close"></div>' +
          '<div class="tc-call-sheet" role="dialog" aria-modal="true" aria-label="通话">' +
            '<div class="tc-call-panel">' +
              '<div class="tc-call-head"><b class="tc-call-name"></b><span>选择通话方式</span></div>' +
              '<button type="button" class="tc-call-btn" data-tc="call-start" data-mode="video">视频通话</button>' +
              '<button type="button" class="tc-call-btn" data-tc="call-start" data-mode="voice">语音通话</button>' +
              '<button type="button" class="tc-call-btn" data-tc="call-start" data-mode="hang">挂机通话（只挂小框）</button>' +
            '</div>' +
            '<button type="button" class="tc-call-cancel" data-tc="call-close">取消</button>' +
          '</div>' +
        '</div>' +
        '<div class="tc-fav-layer" hidden>' +
          '<div class="tc-fav-mask" data-tc="fav-close"></div>' +
          '<section class="tc-fav-sheet" role="dialog" aria-modal="true" aria-label="收藏">' +
            '<div class="tc-fav-head">' +
              '<div><b>收藏</b><span>选一条发送到当前聊天</span></div>' +
              '<button class="tc-fav-x" type="button" data-tc="fav-close" aria-label="关闭">×</button>' +
            '</div>' +
            '<label class="tc-fav-search">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m15.6 15.6 4.3 4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
              '<input class="tc-fav-q" type="search" maxlength="60" placeholder="搜索收藏内容" autocomplete="off" aria-label="搜索收藏内容">' +
            '</label>' +
            '<div class="tc-fav-list"></div>' +
          '</section>' +
        '</div>' +
      '</div>';

    UI.root = root;
    const CC = C();
    const list = chatContacts();
    const storedActive = readStore().active;
    let hasStored = storedActive && list.some(function (c) { return c.id === storedActive; });
    UI.cid = POV ? povOwnerCid() : (hasStored ? storedActive
      : ((list.some(function (c) { return c.id === (CC && CC.activeId && CC.activeId()); }) ? CC.activeId() : '') || (list[0] || {}).id || ''));
    const hubT = !POV && H && H._hubAccountTarget;
    if (hubT && hubT.app === 'tchat') {
      H._hubAccountTarget = null;
      const wantCid = String(hubT.cid || '');
      if (Date.now() - (Number(hubT.at) || 0) < 30000 && wantCid && list.some(function (c) { return c.id === wantCid; })) {
        UI.cid = wantCid;
      }
    }
    UI.sheetOpen = false;
    UI.emojiOpen = false;
    UI.plusOpen = false;
    UI.searchOpen = false;
    UI.searchQuery = '';
    UI.favOpen = false;
    UI.favQuery = '';
    UI.favItems = [];
    UI.favShown = [];
    UI.stkBook = 'preset';
    UI.stkActive = 0;
    UI.stkGroup = 'all';
    UI.stkCats = [];
    UI.stkPosCats = {};
    UI.stkFlat = [];
    UI.stkEntries = [];
    UI.stkRenderPos = 0;
    UI.stkBig = false;
    UI.stkAutoClose = true;
    if (UI.stkTimer) { clearTimeout(UI.stkTimer); UI.stkTimer = 0; }
    UI.voiceMode = false;
    UI.quote = null;
    UI.selectCtl = null;
    UI.draftTimer = 0;
    try {
      const rt = !POV && H && H._chatboxTarget;
      if (rt && rt.box === 'tchat' && rt.cid && CC && typeof CC.get === 'function' && CC.get(rt.cid) &&
          (!Number(rt.at) || Date.now() - Number(rt.at) <= 60000)) {
        if (!POV) UI.cid = String(rt.cid);
        H._chatboxTarget = null;
      }
    } catch (e) {}
    if (UI.cid) {
      rememberActive(UI.cid);
      markTchatActive(UI.cid);
      const inp0 = root.querySelector('.tc-field');
      if (inp0) inp0.value = draftOf(UI.cid);
    }
    const stkGrid = root.querySelector('.tc-stk-grid');
    if (stkGrid) {
      stkGrid.addEventListener('scroll', function () {
        if (!UI.emojiOpen) return;
        stkScheduleSavePos();
        if (stkGrid.scrollHeight - stkGrid.scrollTop - stkGrid.clientHeight < 480 && UI.stkRenderPos < UI.stkEntries.length) stkAppendChunk(false);
      }, { passive: true });
    }

    root.onclick = function (e) {
      const t = e.target;
      if (UI.plusOpen && t && t.closest && !t.closest('.tc-plus-panel') && !t.closest('.tc-add')) setPlusOpen(false);
      const act = t.closest && t.closest('[data-tc]');
      if (act) {
        const a = act.dataset.tc;
        if (a === 'load-more-msgs') { tcLoadOlder(); return; }
        if (a === 'back') { try { H.closePanel(); } catch (err) {} return; }
        if (a === 'exit') { try { H.closePanel(); } catch (err) {} return; }
        if (a === 'contacts') { if (UI.emojiOpen) stkClose(); UI.sheetOpen = true; renderContactSheet(); const sl = root.querySelector('.tc-sheet-layer'); if (sl) sl.hidden = false; return; }
        if (a === 'close-sheet') { UI.sheetOpen = false; const sl = root.querySelector('.tc-sheet-layer'); if (sl) sl.hidden = true; return; }
        if (a === 'open-search') { openSearch(); return; }
        if (a === 'toggle-top-search') { setTopSearch(!topSearchOn()); syncTopSearchUi(); return; }
        if (a === 'search-close') { closeSearch(); return; }
        if (a === 'search-clear') {
          UI.searchQuery = '';
          const q = root.querySelector('.tc-search-q');
          if (q) { q.value = ''; q.focus(); }
          renderSearch();
          return;
        }
        if (a === 'manage') { if (POV) { toast('请在桌面通讯录管理联系人'); return; } try { H.openApp('contacts'); } catch (err) {} return; }
        if (a === 'plus') { setPlusOpen(!UI.plusOpen); return; }
        if (a === 'plus-image' || a === 'plus-camera') {
          setPlusOpen(false);
          const inp = root.querySelector(a === 'plus-camera' ? '[data-tc-camera]' : '[data-tc-file]');
          if (inp) { try { inp.value = ''; } catch (err) {} inp.click(); }
          return;
        }
        if (a === 'plus-video') {
          setPlusOpen(false);
          const inp = root.querySelector('[data-tc-video]');
          if (inp) { try { inp.value = ''; } catch (err) {} inp.click(); }
          return;
        }
        if (a === 'plus-voice') {
          setPlusOpen(false);
          if (tcRec) tcFinishHold(false);
          if (UI.emojiOpen) stkClose();
          UI.voiceMode = !UI.voiceMode;
          syncComposerState();
          const vf = root.querySelector('.tc-field');
          if (vf) {
            if (UI.voiceMode) { try { vf.blur(); } catch (err) {} }
            else { try { vf.focus(); } catch (err) {} }
          }
          return;
        }
        if (a === 'plus-call') { openCallSheet(); return; }
        if (a === 'plus-fav') { openFavSheet(); return; }
        if (a === 'plus-music') { openTchatQuick('music'); return; }
        if (a === 'plus-snow') { openTchatQuick('snow'); return; }
        if (a === 'plus-wenxin') { openTchatQuick('wenxin'); return; }
        if (a === 'plus-touch') { openTchatQuick('touch'); return; }
        if (a === 'call-close') { closeCallSheet(); return; }
        if (a === 'call-start') { startTchatCall(act.dataset.mode || 'voice'); return; }
        if (a === 'fav-close') { closeFavSheet(); return; }
        if (a === 'fav-send') { sendFavIndex(Number(act.dataset.i) || 0); return; }
        if (a === 'gift') { openTchatQuick('gift'); return; }
        if (a === 'action') {
          if (UI.emojiOpen) stkClose();
          if (UI.voiceMode) { UI.voiceMode = false; syncComposerState(); }
          const af = root.querySelector('.tc-field');
          if (af) {
            const s0 = typeof af.selectionStart === 'number' ? af.selectionStart : af.value.length;
            const e0 = typeof af.selectionEnd === 'number' ? af.selectionEnd : s0;
            af.value = af.value.slice(0, s0) + '（）' + af.value.slice(e0);
            const pos = s0 + 1;
            if (UI.cid) saveDraftSoon(UI.cid, af.value);
            syncComposerState();
            try { af.focus(); af.setSelectionRange(pos, pos); } catch (err) {}
          }
          return;
        }
        if (a === 'quote-cancel') {
          UI.quote = null;
          syncQuoteBar();
          const qf = root.querySelector('.tc-field');
          if (qf) { try { qf.focus(); } catch (err) {} }
          return;
        }
        if (a === 'play-voice') { playTchatVoice(act.dataset.mid || ''); return; }
        if (a === 'emoji') {
          setPlusOpen(false);
          if (!UI.emojiOpen) UI.voiceMode = false;
          stkToggle();
          syncComposerState();
          return;
        }
        if (a === 'stk-close') { stkClose(); return; }
        if (a === 'stk-mode') {
          UI.stkAutoClose = !UI.stkAutoClose;
          stkSaveAutoClose(UI.stkAutoClose);
          stkUpdateModeBtn();
          return;
        }
        if (a === 'stk-style') {
          UI.stkBig = !UI.stkBig;
          stkSaveBigPref(UI.stkBig);
          stkUpdateStyleBtn();
          return;
        }
        if (a === 'stk-pack') { stkSelectPack(Number(act.dataset.pack)); return; }
        if (a === 'stk-book') { stkSelectBook(act.dataset.book); return; }
        if (a === 'stk-group') {
          const gname = act.dataset.g || 'all';
          if (gname === UI.stkGroup) return;
          UI.stkGroup = gname;
          stkDraw();
          stkSavePosNow();
          return;
        }
        if (a === 'stk-gpick-open') { stkOpenGpick(); return; }
        if (a === 'stk-gpick-close') { stkCloseGpick(); return; }
        if (a === 'stk-gpick-set') {
          UI.stkGroup = act.dataset.g || 'all';
          stkCloseGpick();
          stkDraw();
          stkSavePosNow();
          return;
        }
        if (a === 'stk-item') {
          const item = (UI.stkFlat || [])[Number(act.dataset.i)];
          if (item) {
            act.classList.remove('pop');
            void act.offsetWidth;
            act.classList.add('pop');
            stkSendItem(item);
          }
          return;
        }
        if (a === 'send') { doSend(); return; }
      }
      const hit = t.closest && t.closest('[data-tc-hit]');
      if (hit) { jumpToHit(hit.dataset.tcHit); return; }
      const row = t.closest && t.closest('[data-tc-contact]');
      if (row) { openContact(row.dataset.tcContact); return; }
    };

    root.oninput = function (e) {
      if (!e.target || !e.target.classList) return;
      if (e.target.classList.contains('tc-stk-gpick-q')) {
        stkPaintGpick(e.target.value || '');
        return;
      }
      if (e.target.classList.contains('tc-fav-q')) {
        UI.favQuery = e.target.value || '';
        renderFavList();
        return;
      }
      if (e.target.classList.contains('tc-search-q')) {
        UI.searchQuery = e.target.value || '';
        renderSearch();
        return;
      }
      if (!e.target.classList.contains('tc-field')) return;
      if (UI.cid) saveDraftSoon(UI.cid, e.target.value);
      syncComposerState();
    };

    root.onchange = function (e) {
      const t = e.target;
      if (!t || !t.hasAttribute) return;
      if (t.hasAttribute('data-tc-file') || t.hasAttribute('data-tc-camera')) {
        const file = t.files && t.files[0];
        try { t.value = ''; } catch (err) {}
        if (file) sendImageFile(file);
      }
      if (t.hasAttribute('data-tc-video')) {
        const file = t.files && t.files[0];
        try { t.value = ''; } catch (err) {}
        if (file) sendVideoFile(file);
      }
    };

    root.onfocusin = function (e) {
      if (UI.plusOpen && e.target && e.target.classList && e.target.classList.contains('tc-field')) setPlusOpen(false);
    };

    root.onpointerdown = function (e) {
      const t = e.target;
      if (UI.emojiOpen && t && t.closest && !t.closest('.tc-stk') && !t.closest('[data-tc="emoji"]')) stkClose();
      const hold = t && t.closest ? t.closest('[data-tc="voice-hold"]') : null;
      if (!hold) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { if (hold.setPointerCapture && e.pointerId != null) hold.setPointerCapture(e.pointerId); } catch (err) {}
      tcBeginVoice(e, hold);
    };
    root.onpointermove = function (e) {
      if (!tcRec) return;
      const dy = (Number(e.clientY) || 0) - tcRec.y;
      const cancel = dy < -56;
      if (cancel !== tcRec.cancelSlide) {
        tcRec.cancelSlide = cancel;
        if (tcRec.hold) {
          tcRec.hold.textContent = cancel ? '松开 取消' : '松开 发送';
          tcRec.hold.classList.toggle('cancel', cancel);
        }
      }
    };
    root.onpointerup = function (e) {
      if (!tcRec) return;
      e.preventDefault();
      tcFinishHold(true);
    };
    root.onpointercancel = function () { if (tcRec) tcFinishHold(false); };

    root.onkeydown = function (e) {
      if (!e.target || !e.target.classList) return;
      if (e.key === 'Escape') {
        const fl = root.querySelector('.tc-fav-layer');
        if (fl && !fl.hidden) { e.preventDefault(); closeFavSheet(); return; }
        const cl = root.querySelector('.tc-call-layer');
        if (cl && !cl.hidden) { e.preventDefault(); closeCallSheet(); return; }
        if (UI.plusOpen) { e.preventDefault(); setPlusOpen(false); return; }
        if (UI.emojiOpen) {
          e.preventDefault();
          const gp = root.querySelector('.tc-stk-gpick');
          if (gp && !gp.hidden) stkCloseGpick();
          else stkClose();
          return;
        }
        if (UI.quote) { e.preventDefault(); UI.quote = null; syncQuoteBar(); return; }
      }
      if (e.target.classList.contains('tc-search-q')) {
        if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
        return;
      }
      if (!e.target.classList.contains('tc-field')) return;
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        doSend();
      }
    };

    if (UI.lpDetach) { try { UI.lpDetach(); } catch (e) {} UI.lpDetach = null; }
    if (H.msgActions && typeof H.msgActions.bindLongPress === 'function') {
      UI.lpDetach = H.msgActions.bindLongPress(root, {
        itemSelector: '.tc-msg[data-mid]:not(.tc-sys)',
        skip: function (el) {
          if (!alive() || !UI.cid) return true;
          if (UI.selectCtl && UI.selectCtl.active && UI.selectCtl.active()) return true;
          const m = findInDoc(docOf(UI.cid), el.getAttribute('data-mid'));
          return !m || m.recalled || m.from === 'sys' || m.kind === 'sys';
        },
        onOpen: function (el, x, y) { openMsgMenu(el, x, y); }
      });
    }
    renderAll(true);
    try { scheduleTchatBg(true); } catch (e) {}
  }

  /* 联系人增删改时更新列表；聊天记录只监听 tchat 自己的存储键 */
  window.addEventListener('yanio:contacts-changed', function () {
    if (!alive()) return;
    const CC = C();
    const cur = UI.cid;
    const list = chatContacts();
    const still = !!(cur && list.some(function (c) { return c.id === cur; }));
    if (!still) {
      UI.cid = (list[0] || {}).id || '';
      if (UI.cid) rememberActive(UI.cid);
      UI.searchOpen = false;
    }
    renderAll(false);
  });
  /* 加号里礼物 / 音乐 / 雪迹 / 问心 / 触碰由桌面 chat-quick 投递 */
  window.addEventListener('yanio:tchat-quick-send', function (e) {
    if (!UI.root || !alive()) return;
    const d = e && e.detail;
    if (!d || !d.payload) return;
    const cid = String(d.cid || UI.cid || '');
    const CC = C();
    if (!cid || !CC || !CC.get(cid)) return;
    if (typeof CC.accountOn === 'function' && !CC.accountOn(cid, 'tchat')) return;
    const raw = d.payload || {};
    let fields;
    if (raw.kind === 'image') {
      fields = {
        kind: 'image', img: raw.src || raw.img || '', text: raw.text || '图片',
        sticker: raw.sticker ? 1 : 0, snow: raw.snow ? 1 : 0, at: Date.now()
      };
    } else {
      fields = Object.assign({}, raw, { at: Date.now() });
      if (!fields.kind) fields.kind = 'text';
    }
    delete fields.from;
    const from = d.from === 'ta' ? 'ta' : 'me';
    const sent = pushMsg(cid, from, fields);
    if (sent) d.handled = true;
    if (UI.cid === cid) renderMessages(true);
    if (from === 'me') {
      markTchatActive(cid);
      if (sent) {
        relayOutgoing(cid, sent);
        if (!POV) try { if (H.social && typeof H.social.onUserMessage === 'function') H.social.onUserMessage('tchat', sent, docOf(cid).messages, cid); } catch (e) {}
      }
      if (fields.kind === 'wenxin' && fields.wenxin) scheduleTchatWenxinAnswer(cid, fields.wenxin);
      else if (fields.kind === 'music' && fields.music && (fields.music.invite || fields.music.inviteId)) { /* 一起听邀请由音乐模块答复 */ }
      else if (fields.kind !== 'touch' && fields.kind !== 'gift') scheduleReply(cid, String(fields.text || ''));
    }
  });

  window.addEventListener('yanio:chatbox-route', function (e) {
    const d = e && e.detail;
    if (!d || d.box !== 'tchat' || !d.cid) return;
    if (!UI.root || !alive()) return;
    const CC = C();
    if (!CC || !CC.get(d.cid)) return;
    UI.cid = String(d.cid);
    rememberActive(UI.cid);
    markTchatActive(UI.cid);
    markTchatRead(UI.cid);
    UI.sheetOpen = false;
    UI.searchOpen = false;
    UI.quote = null;
    if (UI.emojiOpen) stkClose();
    if (UI.root) { setPlusOpen(false); closeCallSheet(); closeFavSheet(); }
    const inp = UI.root.querySelector('.tc-field');
    if (inp) inp.value = draftOf(UI.cid);
    renderAll(true);
  });

  window.addEventListener('storage', function (e) {
    if (!alive() || !e || !e.key) return;
    if (e.key === TC_KEY || e.key === 'yanio.contacts.v1') {
      if (UI.cid && e.key === TC_KEY) markTchatRead(UI.cid);
      renderAll(false);
    }
  });
  /* 回复设置改了心跳显示权限：开着的 tchat 会话立即重画（增删心标） */
  let tcHeartRepaint = 0;
  function onTcHeartPerm() {
    if (POV || !alive() || !UI.cid) return;
    const now = Date.now();
    if (now - tcHeartRepaint < 80) return;
    tcHeartRepaint = now;
    try { renderMessages(false, { keepMsgScroll: true }); } catch (e) {}
  }
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chatperm.v1') onTcHeartPerm();
  });
  document.addEventListener('yanio:chatperm', onTcHeartPerm);

  /* 后台收回复：脚本预热后就开始跑，不依赖面板打开；回前台 / 切页面 / 刷新都会补算
     联系人手机视角（POV）不跑自动回复队列，回复由桌面那边负责 */
  if (!POV) {
    try { scheduleTchatBg(); } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tchatBgKick();
    });
    window.addEventListener('focus', function () { tchatBgKick(); });
    window.addEventListener('pageshow', function () { tchatBgKick(); });
    window.addEventListener('yanio:panel-close', function () { try { scheduleTchatBg(true); } catch (e) {} });
    window.addEventListener('storage', function (e) {
      if (!e || e.key !== TC_KEY || alive()) return;
      try { scheduleTchatBg(true); } catch (err) {}
    });
    window.addEventListener('yanio-state-write', function (e) {
      if (!e || !e.detail || e.detail.key !== TC_KEY || alive()) return;
      try { scheduleTchatBg(); } catch (err) {}
    });
    setTimeout(function () { try { tchatBgRun(); } catch (e) {} }, 1200);
  } else {
    try { window.addEventListener('storage', function (e) { if (e && e.key === TC_KEY && alive()) renderAll(false); }); } catch (e) {}
  }

  /* 偷拿手机桥接：tchat 会话转给桌面偷拿调度写入，不触发自动回复 / 转发 */
  function tcStealMsgs(cid) {
    const d = docOf(cid);
    const out = [];
    (d.messages || []).forEach(function (m) {
      if (!m || !m.from || m.recalled) return;
      const kind = m.kind || 'text';
      if (kind === 'quiet' || kind === 'poke' || kind === 'recall' || m.from === 'sys') return;
      const g = { from: m.from === 'me' ? 'me' : 'ta', kind: 'text', text: String(m.text || '') };
      if (m.viaPhone) g.viaPhone = 1;
      if (kind === 'text') {
        if (!g.text.trim()) return;
      } else if (kind === 'emoji') {
        g.kind = 'emoji';
        if (!g.text.trim()) return;
        if (m.big) g.big = 1;
      } else if (kind === 'image' || kind === 'sticker') {
        const ref = String(m.img || m.src || '');
        if (!ref) return;
        g.kind = kind === 'sticker' || m.sticker ? 'sticker' : 'image';
        g.img = ref; g.src = ref;
        if (kind === 'sticker' || m.sticker) g.sticker = 1;
        g.text = m.text || '';
      } else if (kind === 'voice') {
        g.kind = 'voice'; g.dur = Number(m.dur || (m.voice && m.voice.dur)) || 3;
        g.audio = String(m.audio || (m.voice && m.voice.audio) || '');
        g.text = m.text || '语音';
      } else return;
      out.push(g);
    });
    return out;
  }
  function tcStealInject(cid, item, via) {
    if (!cid || !item) return null;
    const k = item.kind || 'text';
    let fields = null;
    if (k === 'text' || k === 'card') {
      const t = String(item.text || '').trim();
      if (!t) return null;
      fields = { kind: 'text', text: t.slice(0, 1000) };
    } else if (k === 'emoji') {
      const t = String(item.text || '').trim();
      if (!t) return null;
      fields = { kind: 'emoji', text: t.slice(0, 60) };
      if (item.big) fields.big = 1;
    } else if (k === 'sticker' || k === 'image' || k === 'gif') {
      const ref = String(item.img || item.src || '').trim();
      if (ref) {
        fields = { kind: k === 'sticker' ? 'sticker' : 'image', img: ref, text: String(item.text || (k === 'sticker' ? '表情包' : '图片')).slice(0, 60) };
        if (item.sticker || k === 'sticker') fields.sticker = 1;
      } else if (item.text) fields = { kind: 'text', text: String(item.text).slice(0, 1000) };
      else return null;
    } else if (k === 'voice') {
      fields = {
        kind: 'voice', dur: Math.max(1, Math.min(60, Number(item.dur) || 3)),
        audio: String(item.audio || '').slice(0, 300000), text: '语音'
      };
    } else return null;
    const at = Date.now();
    const m = pushMsg(cid, 'me', Object.assign({
      at: at, viaPhone: 1, viaSender: 'contact',
      viaSenderId: String(cid), viaSenderName: (via && via.name) || contactName(cid)
    }, fields));
    if (!m) return null;
    try {
      if (alive() && String(UI.cid) === String(cid)) renderMessages(true);
      else if (alive()) renderAll(false);
      window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: TC_KEY } }));
    } catch (e) {}
    return m;
  }
  H.stealBox = H.stealBox || {};
  H.stealBox.tchat = { list: tcStealMsgs, inject: tcStealInject };

  H.chatboxView = H.chatboxView || {};
  H.chatboxView.tchat = function (cid) { return viewingChat(cid); };
  H.chatboxMarkRead = H.chatboxMarkRead || {};
  H.chatboxMarkRead.tchat = function (cid, at) { markTchatRead(cid, at); };

  /* 七聊天框通话结束：往对应 tchat 会话补一条居中系统行 */
  function appendCallSysLine(cid, text, at) {
    if (!cid) return;
    const m = pushMsg(cid, 'sys', { kind: 'text', text: String(text || ''), at: Number(at) || Date.now() });
    if (m && UI.cid === cid && alive()) {
      try { renderMessages(true); } catch (e) {}
    }
  }
  if (!H.pov && window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function') {
    window.YanioChatCall.registerLogger('tchat', function (info) {
      if (info && info.cid) appendCallSysLine(info.cid, info.text, info.at);
    });
  }

  H.register('tchat', { title: 'tchat', build: bind });
})();
