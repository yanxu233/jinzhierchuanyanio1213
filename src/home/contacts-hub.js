/* yanio · 桌面第二页：联系人中心
   - 一个联系人可自由配置七个账号：聊天 / 短信 / 音乐私信 / 动态私信 / vchat / qchat / tchat
   - 列表卡片直接看到每位联系人的账号开启状态与总未读
   - 详情页逐个账号展示开关、账号标识、最近消息、未读，并可一键打开对应聊天
   - 新建联系人时可只勾选需要的账号，也可在详情里随时开关；关闭后从对应应用隐藏、记录保留
   只读写既有存储键（yanio.contacts.v1 / yanio.chat.v1(.archive.*) / yanio.glass.home.v1 /
   yanio.music.v1 / yanio.vchat.v1 / yanio.qchat.v1 / yanio.x.ui.v1），不新增数据键。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const esc = H.esc || function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  const ACCOUNTS = [
    { key: 'chat', label: '聊天', glyph: '聊' },
    { key: 'sms', label: '短信', glyph: '短' },
    { key: 'music', label: '音乐私信', glyph: '乐' },
    { key: 'moments', label: '动态私信', glyph: '动' },
    { key: 'vchat', label: 'vchat', glyph: 'V' },
    { key: 'qchat', label: 'qchat', glyph: 'Q' },
    { key: 'tchat', label: 'tchat', glyph: 'T' }
  ];
  const ACCOUNT_KEYS = ACCOUNTS.map(function (a) { return a.key; });
  const ACCOUNT_BY_KEY = {};
  ACCOUNTS.forEach(function (a) { ACCOUNT_BY_KEY[a.key] = a; });

  const ICO = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5C4 5.1 5.1 4 6.5 4h11C18.9 4 20 5.1 20 6.5v7c0 1.4-1.1 2.5-2.5 2.5H11l-4.4 3.3V16H6.5C5.1 16 4 14.9 4 13.5z"/></svg>',
    sms: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15v9.5h-8l-4 3v-3h-3z"/><path d="M8 10h8M8 12.6h5"/></svg>',
    voice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 4.8 4.8 7.4c.8 4.9 4.1 8.2 9 9l2.6-2.6-3.2-2.2-1.8 1.2a12 12 0 0 1-3-3L9.6 8z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6.5" width="12.5" height="11" rx="2.4"/><path d="m15.5 11 5-2.8v7.6l-5-2.8z"/></svg>',
    person: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.2" r="3.6"/><path d="M5 19.4c.7-3.5 3.2-5.5 7-5.5s6.3 2 7 5.5"/></svg>'
  };

  function contactsApi() { try { return (window.Y && Y.contacts) || null; } catch (e) { return null; } }
  function chatPermApi() { try { return window.YanioChatPerm || (window.Y && Y.chatPerm) || null; } catch (e) { return null; } }
  function boxShort(id) {
    return { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', music: '音乐' }[id] || id;
  }
  function readDoc(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeDoc(key, val) {
    try {
      if (window.Y && Y.store && typeof Y.store.saveRaw === 'function') return Y.store.saveRaw(key, val) !== false;
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) { return false; }
  }
  function num(v) { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function safeCall(fn, cid) {
    try { if (typeof fn === 'function') return Math.max(0, Math.floor(Number(fn(cid)) || 0)); } catch (e) {}
    return 0;
  }
  function personIcon() {
    try { if (Y.util && typeof Y.util.personIcon === 'function') return Y.util.personIcon(); } catch (e) {}
    return ICO.person;
  }
  function identityStore() {
    try { return (window.Y && Y.store && Y.store.identity) || null; } catch (e) { return null; }
  }
  function ident() {
    try { if (H.identity && typeof H.identity.get === 'function') return H.identity.get('sms'); } catch (e) {}
    try { const ID = identityStore(); if (ID && typeof ID.get === 'function') return ID.get('sms'); } catch (e) {}
    return null;
  }
  function myName() {
    const v = ident();
    if (v && v.me) return String(v.me);
    try { const c = H.contact ? H.contact('sms') : null; if (c && c.me) return String(c.me); } catch (e) {}
    return '用户';
  }
  function myAvatar() {
    const v = ident();
    return v && v.meAvatar ? String(v.meAvatar) : '';
  }
  function homeThread(id) {
    try {
      const list = (H.S && Array.isArray(H.S.sms)) ? H.S.sms : [];
      for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    } catch (e) {}
    return null;
  }
  function chatStorageKey(cid) {
    const C = contactsApi();
    const active = C ? C.activeId() : 'ta';
    return String(cid) === String(active) ? 'yanio.chat.v1' : 'yanio.chat.v1.archive.' + cid;
  }
  function chatDocStored(cid) {
    try { if (localStorage.getItem(chatStorageKey(cid))) return true; } catch (e) {}
    return false;
  }
  function momentsHandle(cid) {
    const ui = readDoc('yanio.x.ui.v1') || {};
    const map = ui.peerProfiles && typeof ui.peerProfiles === 'object' ? ui.peerProfiles : {};
    const raw = map[cid] && typeof map[cid] === 'object' ? map[cid] : null;
    let h = raw && typeof raw.handle === 'string' ? raw.handle.replace(/^@+/, '').trim().slice(0, 24) : '';
    if (!h && cid === 'ta' && typeof ui.peerHandle === 'string') h = ui.peerHandle.replace(/^@+/, '').trim().slice(0, 24);
    if (!h) h = String(cid || '').replace(/^(?:sms|dm)-/, '').replace(/[^\w\u4e00-\u9fa5-]/g, '').slice(0, 20);
    return '@' + (h || 'dm');
  }
  /* 与 qchat-rules.js 的 qqOf 保持同一确定性算法；qchat 未加载时也能显示 QQ 号 */
  function qchatQq(cid) {
    try {
      if (window.QChatCore && typeof window.QChatCore.qqOf === 'function') return window.QChatCore.qqOf(cid);
    } catch (e) {}
    const s = 'qchat-qq:' + String(cid || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h >>>= 0;
    let out = String(1 + (h % 9));
    for (let i = 1; i < 9; i++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      out += String((h >>> 8) % 10);
    }
    return out;
  }
  function uid(prefix) {
    return (prefix || 'ch') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------------- 消息预览 ---------------- */
  function oneLine(v, max) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 80);
  }
  function previewChat(m) {
    if (!m) return '还没有消息 · 开始聊天吧';
    const who = m.from === 'me' ? '我：' : '';
    if (m.kind === 'voice') return who + '[语音]';
    if (m.kind === 'poke') return '[拍一拍] ' + (oneLine(m.text) || '拍了拍');
    if (m.kind === 'packet') return who + '[红包]';
    if (m.img || m.kind === 'image') return who + '[图片]';
    return who + (oneLine(m.text) || '[消息]');
  }
  function previewSmsLike(m, emptyText) {
    if (!m) return emptyText || '还没有消息 · 打个招呼吧';
    const who = m.from === 'me' ? '我：' : '';
    if (m.kind === 'poke') return '[拍一拍] ' + (oneLine(m.text) || '拍了拍');
    if (m.kind === 'sticker' || m.sticker) return who + '[贴纸]';
    if (m.kind === 'image' || m.img) return who + '[图片]';
    if (m.kind === 'voice') return who + '[语音]';
    return who + (oneLine(m.text) || '[消息]');
  }
  function previewMusic(m) {
    if (!m) return '还没有消息 · 分享一首歌吧';
    const who = m.from === 'me' ? '我：' : '';
    if (m.type === 'img') return who + '[图片]';
    if (m.type === 'invite') return (m.from === 'me' ? '我邀请一起听' : '邀请你一起听') + (m.trackTitle ? '《' + oneLine(m.trackTitle, 24) + '》' : '');
    if (m.type === 'track') return (m.from === 'me' ? '我分享了《' : '分享了《') + oneLine(m.trackTitle || '一首歌', 24) + '》';
    if (m.type === 'sys' || m.from === 'sys') return oneLine(m.text) || '系统消息';
    return who + (oneLine(m.text) || '[消息]');
  }
  function previewVchat(m) {
    if (!m) return '还没有消息';
    if (m.kind === 'sys') return oneLine(m.text) || '系统消息';
    const who = m.from === 'me' ? '我：' : '';
    if (m.kind === 'img') return who + '[图片]';
    if (m.kind === 'packet') return who + '[微信红包]' + (m.packet && m.packet.bless ? ' ' + oneLine(m.packet.bless, 16) : '');
    if (m.kind === 'transfer') return who + '[转账] ¥' + (Math.round((Number(m.transfer && m.transfer.amount) || 0) * 100) / 100).toFixed(2);
    if (m.kind === 'family') return who + '[亲属卡]';
    if (m.kind === 'gift') return who + '[礼物]';
    if (m.kind === 'file') return who + '[文件]' + ((m.file && m.file.name) ? ' ' + oneLine(m.file.name, 20) : '');
    if (m.kind === 'voice') return who + '[语音]';
    return who + (oneLine(m.text) || '[消息]');
  }
  function previewQchat(m) {
    if (!m) return '还没有消息';
    if (m.recalled) return '消息已撤回';
    if (m.from === 'sys') return oneLine(m.text) || '系统消息';
    const who = m.from === 'me' ? '我：' : '';
    if (m.kind === 'poke') return '[戳一戳] ' + (oneLine(m.text) || '戳了戳你');
    if (m.kind === 'packet') return who + '[QQ红包]';
    if (m.kind === 'transfer') return who + '[转账] ¥' + ((Number(m.transfer && m.transfer.amount) || 0) / 100).toFixed(2);
    if (m.kind === 'image') return who + (m.sticker ? '[表情]' : '[图片]');
    if (m.kind === 'voice') return who + '[语音]';
    return who + (oneLine(m.text) || '[消息]');
  }

  /* ---------------- 账号读取 ---------------- */
  let docCache = null;
  function cachedDoc(key) {
    if (docCache && Object.prototype.hasOwnProperty.call(docCache, key)) return docCache[key];
    const v = readDoc(key);
    if (docCache) docCache[key] = v;
    return v;
  }
  function accountInfo(cid, key, withPreview) {
    const C = contactsApi();
    const entry = (C && C.get(cid)) || {};
    let exists = false, unread = 0, preview = '', time = 0, idText = '';
    const enabled = C && typeof C.accountOn === 'function' ? !!C.accountOn(cid, key) : true;
    const nick = (entry.nicks && typeof entry.nicks === 'object') ? String(entry.nicks[key] || '') : '';
    if (key === 'chat') {
      exists = chatDocStored(cid);
      unread = exists && C ? safeCall(C.unreadChat, cid) : 0;
      idText = '站内聊天';
      if (withPreview && C) {
        const d = exists ? C.chatDoc(cid) : null;
        const msgs = d && Array.isArray(d.messages) ? d.messages : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        preview = previewChat(last);
        time = last ? num(last.at) : 0;
      }
    } else if (key === 'sms') {
      const t = homeThread('sms-' + cid);
      exists = !!t;
      unread = C ? safeCall(C.unreadSms, cid) : 0;
      idText = '手机 ' + (entry.number || '520');
      if (withPreview) {
        const msgs = t && Array.isArray(t.msgs) ? t.msgs : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        preview = exists ? previewSmsLike(last, '还没有消息 · 发条短信打个招呼吧') : '未开通 · 点一下立即创建';
        time = last ? num(last.at) : 0;
      }
    } else if (key === 'moments') {
      const t = homeThread('dm-' + cid);
      exists = !!t;
      unread = C ? safeCall(C.unreadDm, cid) : 0;
      idText = momentsHandle(cid);
      if (withPreview) {
        const msgs = t && Array.isArray(t.msgs) ? t.msgs : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        preview = exists ? previewSmsLike(last, '还没有消息 · 发条私信打个招呼吧') : '未开通 · 点一下立即创建';
        time = last ? num(last.at) : 0;
      }
    } else if (key === 'music') {
      const doc = cachedDoc('yanio.music.v1') || {};
      const th = doc.dms && typeof doc.dms === 'object' ? doc.dms[cid] : null;
      exists = !!(th && typeof th === 'object');
      unread = th ? Math.max(0, Math.floor(Number(th.unread) || 0)) : 0;
      idText = '共享耳机私信';
      if (withPreview) {
        const msgs = th && Array.isArray(th.messages) ? th.messages : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        preview = exists ? previewMusic(last) : '未开通 · 点一下立即创建';
        time = th ? num(th.lastAt) || (last ? num(last.at) : 0) : 0;
      }
    } else if (key === 'vchat') {
      const doc = cachedDoc('yanio.vchat.v1') || {};
      const msgs = doc.chats && Array.isArray(doc.chats[cid]) ? doc.chats[cid] : null;
      exists = !!msgs;
      unread = doc.unread && typeof doc.unread === 'object' ? Math.max(0, Math.floor(Number(doc.unread[cid]) || 0)) : 0;
      idText = 'vchat 好友';
      if (withPreview) {
        const last = msgs && msgs.length ? msgs[msgs.length - 1] : null;
        preview = exists ? previewVchat(last) : '未开通 · 点一下立即创建';
        time = last ? num(last.at) : 0;
      }
    } else if (key === 'qchat') {
      const doc = cachedDoc('yanio.qchat.v1') || {};
      const th = doc.threads && typeof doc.threads === 'object' ? doc.threads[cid] : null;
      exists = !!(th && typeof th === 'object');
      unread = th ? Math.max(0, Math.floor(Number(th.unread) || 0)) : 0;
      idText = 'QQ ' + qchatQq(cid);
      if (withPreview) {
        const msgs = th && Array.isArray(th.msgs) ? th.msgs : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        const draft = th && th.draft ? oneLine(th.draft, 40) : '';
        preview = exists ? (draft ? '[草稿] ' + draft : previewQchat(last)) : '未开通 · 点一下立即创建';
        time = th ? (num(th.updatedAt) || (last ? num(last.at) : 0)) : 0;
      }
    } else if (key === 'tchat') {
      const doc = cachedDoc('yanio.tchat.v1') || {};
      const ch = doc.chats && typeof doc.chats === 'object' ? doc.chats[cid] : null;
      exists = !!(ch && typeof ch === 'object');
      unread = 0;
      idText = 'tchat 聊天';
      if (withPreview) {
        const msgs = ch && Array.isArray(ch.messages) ? ch.messages : [];
        const last = msgs.length ? msgs[msgs.length - 1] : null;
        preview = exists ? previewSmsLike(last, '还没有消息 · 发条消息打个招呼吧') : '未开通 · 点一下立即创建';
        time = last ? num(last.at) : 0;
      }
    }
    return { key: key, enabled: enabled, exists: exists, unread: unread, preview: preview, time: time, idText: idText, nick: nick };
  }
  function accountInfos(cid, withPreview) {
    const out = {};
    ACCOUNT_KEYS.forEach(function (k) { out[k] = accountInfo(cid, k, withPreview); });
    return out;
  }
  function accountCount(infos) {
    let n = 0;
    ACCOUNT_KEYS.forEach(function (k) { if (infos[k] && infos[k].enabled !== false) n++; });
    return n;
  }
  function totalUnread(infos) {
    let n = 0;
    ACCOUNT_KEYS.forEach(function (k) { if (infos[k] && infos[k].enabled !== false) n += infos[k].unread || 0; });
    return n;
  }

  /* ---------------- 开通 / 补全七个账号 ---------------- */
  function seedTchatDoc(cid) {
    const raw = readDoc('yanio.tchat.v1');
    const out = (raw && typeof raw === 'object') ? raw : { v: 1, chats: {}, active: '' };
    out.v = out.v || 1;
    if (!out.chats || typeof out.chats !== 'object' || Array.isArray(out.chats)) out.chats = {};
    if (typeof out.active !== 'string') out.active = '';
    if (out.chats[cid] && typeof out.chats[cid] === 'object' && !Array.isArray(out.chats[cid])) return false;
    out.chats[cid] = { messages: [] };
    return writeDoc('yanio.tchat.v1', out);
  }
  function seedVchatDoc(cid) {
    const doc = readDoc('yanio.vchat.v1');
    const out = (doc && typeof doc === 'object') ? doc : {
      v: 3,
      profile: { name: '我', handle: 'vchat_me', sign: '', status: '', statusId: '', cover: '' },
      chats: {}, unread: {}, posts: [], cards: {}, paySlips: [], payUnread: 0,
      settings: { enterSend: true, days3: true }, seededAt: Date.now()
    };
    out.v = 3;
    if (!out.chats || typeof out.chats !== 'object') out.chats = {};
    if (!out.unread || typeof out.unread !== 'object') out.unread = {};
    if (Array.isArray(out.chats[cid])) return false;
    out.chats[cid] = [];
    return writeDoc('yanio.vchat.v1', out);
  }
  function seedQchatDoc(cid) {
    const doc = readDoc('yanio.qchat.v1');
    const out = (doc && typeof doc === 'object') ? doc : { v: 1 };
    out.v = 1;
    if (!out.threads || typeof out.threads !== 'object' || Array.isArray(out.threads)) out.threads = {};
    if (out.threads[cid] && typeof out.threads[cid] === 'object') return false;
    const now = Date.now();
    out.threads[cid] = {
      msgs: [],
      pending: [],
      unread: 0,
      draft: '',
      updatedAt: now,
      lastReadAt: now
    };
    return writeDoc('yanio.qchat.v1', out);
  }
  function seedMusicDoc(cid) {
    const raw = readDoc('yanio.music.v1');
    const doc = (raw && typeof raw === 'object') ? raw : { v: 1 };
    if (!doc.dms || typeof doc.dms !== 'object' || Array.isArray(doc.dms)) doc.dms = {};
    if (doc.dms[cid] && typeof doc.dms[cid] === 'object') return false;
    doc.dms[cid] = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
    return writeDoc('yanio.music.v1', doc);
  }
  function contactName(cid) {
    const C = contactsApi();
    if (C) {
      try { const n = C.name(cid, 'chat'); if (n) return String(n); } catch (e) {}
      try { const c = C.get(cid); if (c && c.name) return String(c.name); } catch (e) {}
    }
    return '联系人';
  }
  function ensureAccount(cid, key) {
    const C = contactsApi();
    if (!cid || !C) return false;
    if (!C.get(cid)) return false;
    try {
      if (key === 'chat') {
        if (chatDocStored(cid)) return false;
        const doc = C.chatDoc(cid);
        if (!doc) return false;
        C.saveChatDoc(cid, doc);
        return chatDocStored(cid);
      }
      if (key === 'sms') {
        if (homeThread('sms-' + cid)) return false;
        if (typeof H.ensureContactThread === 'function') H.ensureContactThread(cid);
        return !!homeThread('sms-' + cid);
      }
      if (key === 'moments') {
        if (homeThread('dm-' + cid)) return false;
        if (typeof H.ensureDmThread === 'function') H.ensureDmThread(cid);
        return !!homeThread('dm-' + cid);
      }
      if (key === 'music') return seedMusicDoc(cid);
      if (key === 'vchat') return seedVchatDoc(cid);
      if (key === 'qchat') return seedQchatDoc(cid);
      if (key === 'tchat') return seedTchatDoc(cid);
    } catch (e) {}
    return false;
  }
  function ensureAccounts(cid, keys) {
    const created = [];
    (Array.isArray(keys) ? keys : []).forEach(function (k) {
      if (ACCOUNT_KEYS.indexOf(k) < 0) return;
      try {
        if (contactsApi() && typeof contactsApi().accountOn === 'function' && !contactsApi().accountOn(cid, k)) return;
        const before = accountInfo(cid, k, false).exists;
        ensureAccount(cid, k);
        if (!before && accountInfo(cid, k, false).exists) created.push(k);
      } catch (e) {}
    });
    return created;
  }
  function ensureAllAccounts(cid) {
    const C = contactsApi();
    if (C && typeof C.setAccounts === 'function') {
      const map = {};
      ACCOUNT_KEYS.forEach(function (k) { map[k] = true; });
      C.setAccounts(cid, map, { quiet: true });
    }
    return ensureAccounts(cid, ACCOUNT_KEYS);
  }
  function cleanupAccounts(cid) {
    if (!cid) return;
    try {
      const mus = readDoc('yanio.music.v1');
      if (mus && typeof mus === 'object') {
        let dirty = false;
        ['dms', 'byContact', 'taFavs', 'lastInviteAt'].forEach(function (k) {
          if (mus[k] && typeof mus[k] === 'object' && Object.prototype.hasOwnProperty.call(mus[k], cid)) {
            delete mus[k][cid]; dirty = true;
          }
        });
        if (dirty) writeDoc('yanio.music.v1', mus);
      }
    } catch (e) {}
    try {
      const vc = readDoc('yanio.vchat.v1');
      if (vc && typeof vc === 'object') {
        let dirty = false;
        ['chats', 'unread', 'cards'].forEach(function (k) {
          if (vc[k] && typeof vc[k] === 'object' && Object.prototype.hasOwnProperty.call(vc[k], cid)) {
            delete vc[k][cid]; dirty = true;
          }
        });
        if (dirty) writeDoc('yanio.vchat.v1', vc);
      }
    } catch (e) {}
    try {
      const qc = readDoc('yanio.qchat.v1');
      if (qc && typeof qc === 'object') {
        let dirty = false;
        ['threads', 'contacts'].forEach(function (k) {
          if (qc[k] && typeof qc[k] === 'object' && Object.prototype.hasOwnProperty.call(qc[k], cid)) {
            delete qc[k][cid]; dirty = true;
          }
        });
        if (dirty) writeDoc('yanio.qchat.v1', qc);
      }
    } catch (e) {}
  }

  /* ---------------- 单独删除某个联系人的某个账号 ----------------
     与「关闭账号」不同：关闭只是隐藏并保留记录；删除会清空这个联系人在该应用里的数据，
     联系人和其他账号不受影响。删除后随时可以重新开启（会生成空白账号）。 */
  function saveHomeStore(home) {
    const ok = writeDoc('yanio.glass.home.v1', home);
    try { if (window.Home) window.Home.S = home; } catch (e) {}
    return ok;
  }
  function removeUiMarks(cid, kind) {
    const ui = readDoc('yanio.x.ui.v1');
    if (!ui || typeof ui !== 'object') return;
    let dirty = false;
    const tid = 'dm-' + cid;
    if (kind === 'chat' && ui.chatReadBy && typeof ui.chatReadBy === 'object' && Object.prototype.hasOwnProperty.call(ui.chatReadBy, cid)) {
      delete ui.chatReadBy[cid]; dirty = true;
    }
    if (kind === 'sms' && ui.smsReadBy && typeof ui.smsReadBy === 'object' && Object.prototype.hasOwnProperty.call(ui.smsReadBy, cid)) {
      delete ui.smsReadBy[cid]; dirty = true;
    }
    if (kind === 'moments') {
      if (ui.dmRead && typeof ui.dmRead === 'object' && Object.prototype.hasOwnProperty.call(ui.dmRead, tid)) {
        delete ui.dmRead[tid]; dirty = true;
      }
      if (Array.isArray(ui.readThreads) && ui.readThreads.indexOf(tid) >= 0) {
        ui.readThreads = ui.readThreads.filter(function (x) { return x !== tid; }); dirty = true;
      }
      if (ui.pov && typeof ui.pov === 'object') {
        if (ui.pov.dmRead && typeof ui.pov.dmRead === 'object' && Object.prototype.hasOwnProperty.call(ui.pov.dmRead, tid)) {
          delete ui.pov.dmRead[tid]; dirty = true;
        }
        if (Array.isArray(ui.pov.readThreads) && ui.pov.readThreads.indexOf(tid) >= 0) {
          ui.pov.readThreads = ui.pov.readThreads.filter(function (x) { return x !== tid; }); dirty = true;
        }
      }
    }
    if (dirty) writeDoc('yanio.x.ui.v1', ui);
  }
  function cleanupChatAccount(cid) {
    try { localStorage.removeItem('yanio.chat.v1.archive.' + cid); } catch (e) {}
    removeUiMarks(cid, 'chat');
  }
  function cleanupSmsAccount(cid) {
    const home = readDoc('yanio.glass.home.v1');
    if (home && typeof home === 'object' && Array.isArray(home.sms)) {
      const before = home.sms.length;
      home.sms = home.sms.filter(function (t) { return !(t && t.id === 'sms-' + cid); });
      if (home.sms.length !== before) saveHomeStore(home);
    }
    removeUiMarks(cid, 'sms');
  }
  function cleanupMomentsAccount(cid) {
    const home = readDoc('yanio.glass.home.v1');
    if (home && typeof home === 'object' && Array.isArray(home.sms)) {
      const before = home.sms.length;
      home.sms = home.sms.filter(function (t) { return !(t && t.id === 'dm-' + cid); });
      if (home.sms.length !== before) saveHomeStore(home);
    }
    removeUiMarks(cid, 'moments');
  }
  function cleanupMusicAccount(cid) {
    const mus = readDoc('yanio.music.v1');
    if (!mus || typeof mus !== 'object') return;
    let dirty = false;
    ['dms', 'byContact', 'taFavs', 'lastInviteAt'].forEach(function (k) {
      if (mus[k] && typeof mus[k] === 'object' && Object.prototype.hasOwnProperty.call(mus[k], cid)) {
        delete mus[k][cid]; dirty = true;
      }
    });
    if (Array.isArray(mus.invites)) {
      const before = mus.invites.length;
      mus.invites = mus.invites.filter(function (inv) { return !(inv && String(inv.cid || '') === String(cid)); });
      if (mus.invites.length !== before) dirty = true;
    }
    if (Array.isArray(mus.actions)) {
      const before = mus.actions.length;
      mus.actions = mus.actions.filter(function (a) { return !(a && String(a.cid || '') === String(cid)); });
      if (mus.actions.length !== before) dirty = true;
    }
    if (Array.isArray(mus.excerpts)) {
      const before = mus.excerpts.length;
      mus.excerpts = mus.excerpts.filter(function (x) { return !(x && String(x.cid || '') === String(cid)); });
      if (mus.excerpts.length !== before) dirty = true;
    }
    if (mus.together && String(mus.together.cid || '') === String(cid)) { mus.together = null; dirty = true; }
    if (dirty) writeDoc('yanio.music.v1', mus);
  }
  function cleanupVchatAccount(cid) {
    const vc = readDoc('yanio.vchat.v1');
    if (!vc || typeof vc !== 'object') return;
    let dirty = false;
    ['chats', 'unread', 'cards', 'pending'].forEach(function (k) {
      if (vc[k] && typeof vc[k] === 'object' && Object.prototype.hasOwnProperty.call(vc[k], cid)) {
        delete vc[k][cid]; dirty = true;
      }
    });
    if (vc.look && vc.look.chatBgBy && typeof vc.look.chatBgBy === 'object' && Object.prototype.hasOwnProperty.call(vc.look.chatBgBy, cid)) {
      delete vc.look.chatBgBy[cid]; dirty = true;
    }
    if (Array.isArray(vc.posts)) {
      const before = vc.posts.length;
      vc.posts = vc.posts.filter(function (p) {
        if (!p || typeof p !== 'object') return false;
        if (String(p.cid || '') === String(cid)) return false;
        ['likes', 'comments'].forEach(function (k) {
          if (!Array.isArray(p[k])) return;
          p[k] = p[k].filter(function (x) { return !(x && (String(x.cid || '') === String(cid) || String(x.byId || '') === String(cid))); });
        });
        if (p.liked === cid) p.liked = '';
        return true;
      });
      if (vc.posts.length !== before) dirty = true;
    }
    if (Array.isArray(vc.statusLog)) {
      const before = vc.statusLog.length;
      vc.statusLog = vc.statusLog.filter(function (x) { return !(x && String(x.cid || '') === String(cid)); });
      if (vc.statusLog.length !== before) dirty = true;
    }
    if (Array.isArray(vc.paySlips)) {
      const before = vc.paySlips.length;
      vc.paySlips = vc.paySlips.filter(function (s) { return !(s && String(s.cid || '') === String(cid)); });
      if (vc.paySlips.length !== before) {
        vc.payUnread = Math.min(Number(vc.payUnread) || 0, vc.paySlips.length);
        dirty = true;
      }
    }
    if (dirty) writeDoc('yanio.vchat.v1', vc);
  }
  function cleanupQchatAccount(cid) {
    const qc = readDoc('yanio.qchat.v1');
    if (!qc || typeof qc !== 'object') return;
    let dirty = false;
    ['threads', 'contacts'].forEach(function (k) {
      if (qc[k] && typeof qc[k] === 'object' && Object.prototype.hasOwnProperty.call(qc[k], cid)) {
        delete qc[k][cid]; dirty = true;
      }
    });
    if (Array.isArray(qc.zoneFeedPosts)) {
      const before = qc.zoneFeedPosts.length;
      qc.zoneFeedPosts = qc.zoneFeedPosts.filter(function (p) { return !(p && String(p.cid || '') === String(cid)); });
      if (qc.zoneFeedPosts.length !== before) dirty = true;
    }
    if (Array.isArray(qc.zonePosts)) {
      qc.zonePosts.forEach(function (p) {
        if (!p || typeof p !== 'object') return;
        if (Array.isArray(p.likers)) {
          const before = p.likers.length;
          p.likers = p.likers.filter(function (x) { return !(x && (String(x.cid || '') === String(cid) || String(x.byId || '') === String(cid) || String(x) === String(cid))); });
          if (p.likers.length !== before) dirty = true;
        }
      });
    }
    if (qc.zoneComments && typeof qc.zoneComments === 'object') {
      Object.keys(qc.zoneComments).forEach(function (pid) {
        const arr = qc.zoneComments[pid];
        if (!Array.isArray(arr)) return;
        const before = arr.length;
        qc.zoneComments[pid] = arr.filter(function (x) { return !(x && String(x.cid || '') === String(cid)); });
        if (qc.zoneComments[pid].length !== before) dirty = true;
      });
    }
    if (qc.prefs && typeof qc.prefs === 'object') {
      ['special', 'pinned', 'muted'].forEach(function (k) {
        if (!Array.isArray(qc.prefs[k])) return;
        const before = qc.prefs[k].length;
        qc.prefs[k] = qc.prefs[k].filter(function (x) { return String(x) !== String(cid); });
        if (qc.prefs[k].length !== before) dirty = true;
      });
    }
    if (dirty) writeDoc('yanio.qchat.v1', qc);
  }
  function cleanupTchatAccount(cid) {
    const tc = readDoc('yanio.tchat.v1');
    if (!tc || typeof tc !== 'object') return;
    let dirty = false;
    if (tc.chats && typeof tc.chats === 'object' && Object.prototype.hasOwnProperty.call(tc.chats, cid)) {
      delete tc.chats[cid]; dirty = true;
    }
    if (tc.active === cid) { tc.active = ''; dirty = true; }
    if (dirty) writeDoc('yanio.tchat.v1', tc);
  }
  function cleanupAccountData(cid, key) {
    if (key === 'chat') cleanupChatAccount(cid);
    else if (key === 'sms') cleanupSmsAccount(cid);
    else if (key === 'moments') cleanupMomentsAccount(cid);
    else if (key === 'music') cleanupMusicAccount(cid);
    else if (key === 'vchat') cleanupVchatAccount(cid);
    else if (key === 'qchat') cleanupQchatAccount(cid);
    else if (key === 'tchat') cleanupTchatAccount(cid);
  }
  function deleteAccount(cid, key) {
    const C = contactsApi();
    if (!C || !cid || !C.get(cid) || ACCOUNT_KEYS.indexOf(key) < 0) return false;
    if (key === 'chat' && String(C.activeId()) === String(cid)) {
      const list = C.list() || [];
      const hasOther = list.some(function (c) { return c && c.id !== cid && (typeof C.accountOn !== 'function' || C.accountOn(c.id, 'chat')); });
      if (!hasOther) {
        H.toast && H.toast('至少保留一位联系人的聊天账号；可以先给别的联系人开启聊天');
        return false;
      }
    }
    /* 先关掉账号（关闭聊天 / 短信 / 私信当前联系人时会自动切到别的联系人），再清空该账号数据 */
    C.setAccount(cid, key, false);
    if (key === 'chat' && String(C.activeId()) === String(cid)) return false;
    cleanupAccountData(cid, key);
    return true;
  }

  /* ---------------- 打开某个账号 ---------------- */
  function openAccount(cid, key) {
    const C = contactsApi();
    if (!C || !cid || !C.get(cid)) return;
    if (ACCOUNT_KEYS.indexOf(key) < 0) return;
    if (C.accountOn && !C.accountOn(cid, key)) C.setAccount(cid, key, true);
    ensureAccount(cid, key);
    if (key === 'chat') {
      if (String(C.activeId()) !== String(cid)) C.switchTo(cid);
      H.openApp('chat');
      return;
    }
    if (key === 'sms') {
      if (C.setContextId) C.setContextId('sms', cid);
      H.openApp('sms');
      return;
    }
    if (key === 'moments') {
      if (typeof H.openMomentsDm === 'function') H.openMomentsDm('dm-' + cid);
      else H.openApp('moments');
      return;
    }
    /* music / vchat / qchat / tchat 可能是懒加载脚本：把目标交给自己在 build 时消费 */
    H._hubAccountTarget = { app: key, cid: String(cid), at: Date.now() };
    H.openApp(key);
  }

  /* ---------------- 时间文案 ---------------- */
  function timeLabel(ts) {
    ts = num(ts);
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const t0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((day0 - t0) / 86400000);
    if (diff <= 0) return hm;
    if (diff === 1) return '昨天';
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate();
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }

  /* ---------------- 图片头像缩放（与通话通讯录一致） ---------------- */
  function resizeAvaFile(file, cb) {
    if (!file) return cb('');
    const reader = new FileReader();
    reader.onerror = function () { cb(''); };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () { cb(''); };
      img.onload = function () {
        try {
          const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
          const side = Math.min(iw, ih), w = Math.max(1, Math.min(160, side));
          const cv = document.createElement('canvas'); cv.width = cv.height = w;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
          cb(cv.toDataURL('image/jpeg', 0.84));
        } catch (e) { cb(String(reader.result || '')); }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- 面板渲染 ---------------- */
  let live = null;

  function paintChips(cid, infos) {
    return ACCOUNTS.map(function (a) {
      const on = !!(infos[a.key] && infos[a.key].enabled !== false);
      return '<span class="ch-chip ch-chip-' + a.key + (on ? ' on' : '') + '" title="' + esc(a.label + (on ? ' · 已开启' : ' · 未开启')) + '" aria-label="' + esc(a.label + (on ? ' 已开启' : ' 未开启')) + '">' + esc(a.glyph) + '</span>';
    }).join('');
  }

  function buildHub(el) {
    const root = el;
    const C = contactsApi();
    let view = 'list';
    let selId = '';
    let adding = false;
    let avaTarget = null;
    let timer = 0;
    let batch = false;
    let picked = {};
    let batchCap = 'proact';
    let batchSheet = '';
    let newAccounts = { chat: true };
    root.innerHTML = '';
    const appEl = document.createElement('div');
    appEl.className = 'ch-app';
    root.appendChild(appEl);

    if (H._contactsHubTarget) {
      const tid = String(H._contactsHubTarget);
      H._contactsHubTarget = '';
      if (C && C.get(tid)) { view = 'detail'; selId = tid; }
    }

    function isOpen() {
      try {
        return !!(root && root.isConnected && H.current === 'contacts' && (!H.panel || !H.panel.hidden));
      } catch (e) { return false; }
    }
    function schedule(ms) {
      if (timer) return;
      timer = setTimeout(function () {
        timer = 0;
        if (!isOpen()) return;
        const a = document.activeElement;
        if (a && root.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
        paint(true);
      }, ms == null ? 80 : ms);
    }

    function myCardHtml() {
      const av = myAvatar();
      return '<div class="ch-me">' +
          '<span class="ch-me-ava' + (av ? ' has-img' : '') + '"' + (av ? ' style="background-image:url(\'' + esc(av) + '\')"' : '') + ' data-ch-ava="me" role="button" tabindex="0" title="点击更换我的头像" aria-label="更换我的头像">' + (av ? '' : personIcon()) + '</span>' +
          '<div class="ch-me-main">' +
            '<span class="ch-me-k">我的名片</span>' +
            '<input class="ch-me-input" id="ch-me-name" type="search" maxlength="16" value="' + esc(myName()) + '" placeholder="用户" aria-label="我的昵称" enterkeyhint="done">' +
            '<small class="ch-me-hint">点左侧头像可更换 · 七个账号共用这张名片</small>' +
          '</div>' +
        '</div>';
    }

    function newAccChipsHtml() {
      return ACCOUNTS.map(function (a) {
        const on = !!newAccounts[a.key];
        return '<button type="button" class="ch-pick-acc ch-chip-' + a.key + (on ? ' on' : '') + '" data-ch-new-acc="' + esc(a.key) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<span class="ch-pick-glyph">' + esc(a.glyph) + '</span><span>' + esc(a.label) + '</span></button>';
      }).join('');
    }

    function addFormHtml() {
      if (!adding) return '';
      return '<div class="ch-add-card">' +
          '<div class="ch-add-head"><b>新建联系人</b><span>按需选择要开通的账号</span></div>' +
          '<label class="ch-field"><span>昵称</span><input id="ch-new-name" type="search" maxlength="16" placeholder="联系人昵称" aria-label="新联系人昵称" enterkeyhint="next"></label>' +
          '<label class="ch-field"><span>手机号</span><input id="ch-new-number" type="text" inputmode="numeric" maxlength="8" placeholder="留空自动分配" aria-label="新联系人手机号（可选）" enterkeyhint="done"></label>' +
          '<div class="ch-field ch-field-acc"><span>开通账号</span><div class="ch-pick-accs" role="group" aria-label="选择要开通的账号">' + newAccChipsHtml() + '</div></div>' +
          '<p class="ch-add-note">只勾选需要的账号即可，不勾选的账号不会自动创建；创建后也能在详情里随时开关，关闭后记录保留。</p>' +
          '<div class="ch-add-acts"><button class="ch-btn primary" type="button" data-ch-add-save>创建联系人</button><button class="ch-btn ghost" type="button" data-ch-add-cancel>取消</button></div>' +
        '</div>';
    }

    function pickedIds() {
      const list = C ? (C.list() || []) : [];
      const out = [];
      list.forEach(function (c) { if (c && picked[c.id]) out.push(c.id); });
      return out;
    }
    function batchPermHtml(ids) {
      const P = chatPermApi();
      if (!P) return '<div class="ch-b-card"><div class="ch-b-title"><span>批量权限</span><em>未加载</em></div><p class="ch-b-hint">聊天框权限模块还没加载，刷新后再试。</p></div>';
      if (!P.CAP_NAME[batchCap]) batchCap = 'proact';
      const cap = batchCap;
      const capName = P.CAP_NAME[cap] || cap;
      const info = ids.length ? P.view(cap, ids) : null;
      const tabs = '<div class="ch-b-caps">' + P.CAPS.map(function (c) {
        return '<button type="button" class="ch-b-cap' + (c.id === cap ? ' on' : '') + '" data-ch-b-cap="' + esc(c.id) + '">' + esc(c.name) + '</button>';
      }).join('') + '</div>';
      const boxes = P.BOXES.map(function (b) {
        const total = ids.length;
        let onN = 0;
        if (info) ids.forEach(function (id) {
          const st = info.contacts[id];
          if (st && st.map[b.id]) onN++;
        });
        const cls = (total && onN === total) ? ' on' : (onN ? ' mix' : '');
        return '<button type="button" class="ch-b-box' + cls + '" data-ch-b-box="' + esc(b.id) + '"' +
          (total ? '' : ' disabled') + ' aria-pressed="' + (total && onN === total ? 'true' : 'false') + '" title="' +
          esc(b.name + (total ? '：所选 ' + onN + '/' + total + ' 位开启' : '：先勾选联系人')) + '">' +
          '<b>' + esc(boxShort(b.id)) + '</b><em>' + (total ? onN + '/' + total : '—') + '</em></button>';
      }).join('');
      const dis = ids.length ? '' : ' disabled';
      return '<div class="ch-b-card">' +
        '<div class="ch-b-title"><span>批量权限 · ' + esc(capName) + '</span><em>' + (ids.length ? '已选 ' + ids.length + ' 位' : '先勾选联系人') + '</em></div>' +
        tabs +
        '<div class="ch-b-boxes">' + boxes + '</div>' +
        '<div class="ch-b-quick">' +
          '<button type="button" data-ch-b-perm="1"' + dis + '>七框全开</button>' +
          '<button type="button" data-ch-b-perm="0"' + dis + '>七框全关</button>' +
          '<button type="button" data-ch-b-perm-follow"' + dis + '>跟随全局</button>' +
        '</div>' +
        '<p class="ch-b-hint">' + esc(P.CAP_HINT[cap] || '') + '。作用于已选联系人：点聊天框方块把所选联系人的这个框全开 / 全关；未单独覆盖的联系人跟随全局。</p>' +
      '</div>';
    }
    function batchNickHtml(ids) {
      if (!ids.length) return '';
      const rows = ids.map(function (id) {
        const nm = C.name(id, 'sms') || '联系人';
        return '<div class="ch-b-nick-row" data-ch-b-nick-row="' + esc(id) + '">' +
          '<span class="ch-b-nick-who" title="' + esc(nm) + '">' + esc(nm) + '</span>' +
          '<input class="ch-b-nick-inp" data-ch-b-nick="' + esc(id) + '" type="search" maxlength="16" value="' + esc(nm) +
            '" placeholder="联系人" aria-label="' + esc(nm + ' 的通讯录昵称') + '" enterkeyhint="done">' +
          '<button type="button" class="ch-clear" data-ch-b-nick-clear="' + esc(id) + '">清除</button>' +
        '</div>';
      }).join('');
      let hasNicks = false;
      ids.forEach(function (id) {
        if (hasNicks) return;
        try { hasNicks = Object.keys(C.accountNicks ? C.accountNicks(id) : {}).length > 0; } catch (e) {}
      });
      return '<div class="ch-b-card">' +
        '<div class="ch-b-title"><span>逐个修改通讯录昵称</span><em>' + ids.length + ' 位 · 不是统一改名</em></div>' +
        '<div class="ch-b-nicks">' + rows + '</div>' +
        '<div class="ch-b-quick">' +
          '<button type="button" data-ch-b-nick-reset>清除所选昵称</button>' +
          '<button type="button" data-ch-b-anick-reset' + (hasNicks ? '' : ' disabled') + '>清除所选账号昵称</button>' +
        '</div>' +
        '<p class="ch-b-hint">每行对应一位联系人，可分别修改或清除通讯录昵称；清除恢复为「联系人」，所有页面都显示通讯录昵称。账号昵称只作 vchat / qchat / 音乐 / 动态的账号资料，清除后不影响通讯录昵称。</p>' +
      '</div>';
    }
    function batchSheetHtml() {
      const ids = pickedIds();
      if (!ids.length || !batchSheet) return '';
      const isNick = batchSheet === 'nick';
      const title = isNick ? '批量修改通讯录昵称' : '批量权限';
      return '<div class="ch-sheet-mask" data-ch-sheet-close aria-hidden="true"></div>' +
        '<div class="ch-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
          '<div class="ch-sheet-bar">' +
            '<b>' + esc(title) + '</b>' +
            '<span>已选 ' + ids.length + ' 位</span>' +
            '<button type="button" class="ch-sheet-done" data-ch-sheet-close>完成</button>' +
          '</div>' +
          '<div class="ch-sheet-body">' + (isNick ? batchNickHtml(ids) : batchPermHtml(ids)) + '</div>' +
        '</div>';
    }

    function listHtml() {
      const contacts = C ? (C.list() || []) : [];
      const activeId = C ? C.activeId() : '';
      let totalAcc = 0, totalU = 0;
      const rows = contacts.map(function (entry) {
        const info = { id: entry.id, name: C.name(entry.id, 'sms') || entry.name || '联系人', number: entry.number || '520', avatar: C.avatarSrc ? C.avatarSrc(entry.id) : '', active: entry.id === activeId };
        const infos = accountInfos(entry.id, false);
        const cnt = accountCount(infos);
        const un = totalUnread(infos);
        totalAcc += cnt;
        totalU += un;
        const on = !!picked[entry.id];
        return '<button class="ch-card' + (info.active ? ' on' : '') + (batch ? ' pickable' + (on ? ' picked' : '') : '') + '" type="button" ' +
            (batch ? 'data-ch-pick="' + esc(entry.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' : 'data-ch-open="' + esc(entry.id) + '"') + '>' +
            '<span class="ch-ava' + (info.avatar ? ' has-img' : '') + '"' + (info.avatar ? ' style="background-image:url(\'' + esc(info.avatar) + '\')"' : '') + '>' + (info.avatar ? '' : personIcon()) + '</span>' +
            '<span class="ch-card-main">' +
              '<span class="ch-card-head"><b class="ch-card-name">' + esc(info.name) + '</b>' + (info.active ? '<em class="ch-tag-cur">当前</em>' : '') + (un ? '<em class="ch-unread" aria-label="' + un + ' 条未读">' + (un > 99 ? '99+' : un) + '</em>' : '') + '</span>' +
              '<span class="ch-card-sub">手机 ' + esc(info.number) + ' · 已开启 ' + cnt + '/' + ACCOUNTS.length + '</span>' +
              '<span class="ch-chips">' + paintChips(entry.id, infos) + '</span>' +
            '</span>' +
            (batch
              ? '<span class="ch-pick' + (on ? ' on' : '') + '" aria-hidden="true"></span>'
              : '<span class="ch-chev" aria-hidden="true">›</span>') +
          '</button>';
      }).join('');
      const headActs = '<div class="ch-head-acts">' +
          (contacts.length > 1
            ? '<button class="ch-batch-btn' + (batch ? ' on' : '') + '" type="button" data-ch-batch>' + (batch ? '完成' : '批量管理') + '</button>'
            : '') +
          (batch ? '' : '<button class="ch-add-btn" type="button" data-ch-add aria-label="新建联系人">' + ICO.plus + '<span>新建</span></button>') +
        '</div>';
      const ids = pickedIds();
      const allOn = ids.length > 0 && ids.length === contacts.length;
      const dock = batch
        ? '<div class="ch-b-dock">' +
            '<span class="ch-b-dock-k">已选 <b>' + ids.length + '</b> 位</span>' +
            '<button type="button" data-ch-b-allsel' + (allOn ? ' disabled' : '') + '>全选</button>' +
            '<button type="button" data-ch-b-nonesel' + (ids.length ? '' : ' disabled') + '>清空</button>' +
            '<span class="ch-b-dock-grow"></span>' +
            '<button type="button" class="ch-b-act' + (batchSheet === 'perm' ? ' on' : '') + '" data-ch-b-sheet="perm"' + (ids.length ? '' : ' disabled') + '>权限</button>' +
            '<button type="button" class="ch-b-act' + (batchSheet === 'nick' ? ' on' : '') + '" data-ch-b-sheet="nick"' + (ids.length ? '' : ' disabled') + '>昵称</button>' +
          '</div>'
        : '';
      const body = batch
        ? ''
        : '<section class="ch-hero">' +
            '<span class="ch-hero-kicker">ONE CONTACT · SEVEN ACCOUNTS</span>' +
            '<b class="ch-hero-title">一个联系人，七个账号</b>' +
            '<span class="ch-hero-sub">每个账号都能单独开关：新建联系人时只勾选需要的账号，把不同联系人分在不同的软件里。</span>' +
            '<div class="ch-hero-stats">' +
              '<span><b>' + contacts.length + '</b><em>位联系人</em></span>' +
              '<span><b>' + totalAcc + '</b><em>个已开账号</em></span>' +
              '<span><b>' + totalU + '</b><em>条未读</em></span>' +
            '</div>' +
          '</section>' +
          addFormHtml() +
          myCardHtml();
      const secLabel = batch
        ? '勾选联系人 · 已选 ' + pickedIds().length + ' / ' + contacts.length
        : '联系人' + (contacts.length > 1 ? ' · ' + contacts.length + ' 位' : '');
      return '<div class="ch-scroll' + (batch ? ' has-dock' : '') + '">' +
          '<header class="ch-head">' +
            '<div><span class="ch-kicker">CONTACTS · SEVEN ACCOUNTS</span><h1 class="ch-title">联系人</h1></div>' +
            headActs +
          '</header>' +
          body +
          '<div class="ch-sec">' + esc(secLabel) + '</div>' +
          '<div class="ch-list' + (batch ? ' is-batch' : '') + '">' +
            (rows || '<div class="ch-empty"><b>还没有联系人</b><span>点右上角「新建」添加第一位吧。</span></div>') +
          '</div>' +
          '<p class="ch-foot">' + (batch
            ? '勾选联系人后，用底部「权限 / 昵称」批量操作；点右上角「完成」退出。'
            : '每位联系人的七个账号可单独开关；关闭后从对应应用隐藏、记录保留；点卡片查看 TA 的账号与最近消息。') + '</p>' +
          dock +
          '<input type="file" accept="image/*" id="ch-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>';
    }

    function accountRowHtml(cid, a, inf) {
      const on = inf.enabled !== false;
      const hasData = !!inf.exists;
      const un = inf.unread || 0;
      const tl = timeLabel(inf.time);
      const prev = !on
        ? (hasData ? '已关闭 · 记录保留，点右侧开关或左侧「开启」恢复' : '未开通 · 可随时开启')
        : (!hasData ? '已开启 · 点一下创建这个账号' : (inf.preview || '还没有消息'));
      return '<div class="ch-acc ch-acc-' + a.key + (on ? ' on' : ' off') + '">' +
          '<button class="ch-acc-open" type="button" data-ch-acc="' + esc(a.key) + '" aria-label="' + esc((on ? '打开' : '开启') + a.label + '账号') + '">' +
            '<span class="ch-acc-badge ch-chip-' + a.key + '">' + esc(a.glyph) + '</span>' +
            '<span class="ch-acc-main">' +
              '<span class="ch-acc-top"><b>' + esc(a.label) + '</b><em class="ch-acc-id">' + esc(inf.idText || '') + '</em>' +
                (inf.nick ? '<em class="ch-acc-nick" title="账号昵称（仅账号资料显示）">昵称 ' + esc(inf.nick) + '</em>' : '') +
              '</span>' +
              '<span class="ch-acc-prev">' + esc(prev) + '</span>' +
            '</span>' +
            '<span class="ch-acc-end">' +
              ((tl || un) && on ? '<span class="ch-acc-meta">' +
                (tl ? '<span class="ch-acc-time">' + esc(tl) + '</span>' : '') +
                (un ? '<em class="ch-unread" aria-label="' + un + ' 条未读">' + (un > 99 ? '99+' : un) + '</em>' : '') +
              '</span>' : '') +
              '<span class="ch-acc-go">' + (on ? '打开' : '开启') + '</span>' +
            '</span>' +
          '</button>' +
          '<button class="ch-acc-sw" type="button" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-ch-acc-toggle="' + esc(a.key) + '" aria-label="' + esc(a.label + '账号开关：' + (on ? '已开启' : '已关闭')) + '" title="' + esc(on ? '关闭' : '开启') + a.label + '账号"><span></span></button>' +
          '<button class="ch-acc-del" type="button" data-ch-acc-del="' + esc(a.key) + '"' + ((on || hasData) ? '' : ' disabled') + ' aria-label="' + esc('删除' + a.label + '账号') + '" title="' + esc('删除' + a.label + '账号并清空聊天记录') + '">删除</button>' +
        '</div>';
    }

    function detailHtml(cid) {
      const entry = C ? C.get(cid) : null;
      if (!entry) return listHtml();
      const info = {
        id: entry.id,
        name: C.name(cid, 'sms') || entry.name || '联系人',
        number: entry.number || '520',
        avatar: C.avatarSrc ? C.avatarSrc(cid) : (entry.avatar || ''),
        active: C.activeId() === cid
      };
      const infos = accountInfos(cid, true);
      const have = accountCount(infos);
      const missing = ACCOUNTS.length - have;
      const listCount = (C.list() || []).length;
      const accRows = ACCOUNTS.map(function (a) { return accountRowHtml(cid, a, infos[a.key]); }).join('');
      return '<div class="ch-scroll ch-detail">' +
          '<button class="ch-back" type="button" data-ch-back>' + ICO.back + '<span>联系人</span></button>' +
          '<section class="ch-profile">' +
            '<span class="ch-profile-ava' + (info.avatar ? ' has-img' : '') + '"' + (info.avatar ? ' style="background-image:url(\'' + esc(info.avatar) + '\')"' : '') + ' data-ch-ava="peer" role="button" tabindex="0" title="点击更换头像" aria-label="更换联系人头像">' + (info.avatar ? '' : personIcon()) + '</span>' +
            '<h2 class="ch-profile-name">' + esc(info.name) + '</h2>' +
            '<span class="ch-profile-sub">手机 ' + esc(info.number) + ' · 已开启 ' + have + '/' + ACCOUNTS.length + ' 账号' + (info.active ? ' · 当前联系人' : '') + '</span>' +
            '<div class="ch-quick">' +
              '<button type="button" data-ch-quick="chat"><span class="ch-qbtn">' + ICO.chat + '</span><span>聊天</span></button>' +
              '<button type="button" data-ch-quick="sms"><span class="ch-qbtn">' + ICO.sms + '</span><span>短信</span></button>' +
              '<button type="button" data-ch-quick="voice"><span class="ch-qbtn">' + ICO.voice + '</span><span>语音</span></button>' +
              '<button type="button" data-ch-quick="video"><span class="ch-qbtn">' + ICO.video + '</span><span>视频</span></button>' +
            '</div>' +
          '</section>' +
          '<div class="ch-sec ch-sec-acc"><span>TA 的账号</span><em>' + have + '/' + ACCOUNTS.length + ' 已开启</em></div>' +
          '<p class="ch-acc-tip">开关：关闭后保留记录并隐藏；删除：清空该账号的聊天记录，可随时重新开通。</p>' +
          (missing > 0
            ? '<div class="ch-missing"><span><b>还有 ' + missing + ' 个账号未开启</b><em>按需开启；开启后对应应用里才会出现 TA，关闭记录保留。</em></span><button type="button" data-ch-fill>全部开启</button></div>'
            : '') +
          '<div class="ch-acc-list">' + accRows + '</div>' +
          '<div class="ch-sec">联系人资料</div>' +
          '<div class="ch-edit">' +
            '<div class="ch-edit-row"><span>通讯录昵称<small>固定 · 所有页面都显示这个名字</small></span>' +
              '<span class="ch-edit-inline">' +
                '<input id="ch-name-input" type="search" maxlength="16" value="' + esc(info.name) + '" placeholder="联系人" aria-label="通讯录昵称" enterkeyhint="done">' +
                '<button type="button" class="ch-clear" data-ch-name-clear>清除</button>' +
              '</span>' +
            '</div>' +
            '<div class="ch-edit-row"><span>手机号</span><b>' + esc(info.number) + '</b></div>' +
            '<div class="ch-edit-row"><span>账号开关<small>关闭后从对应应用隐藏，记录保留</small></span>' +
              '<span class="ch-edit-inline ch-acc-bulk">' +
                '<button type="button" class="ch-clear" data-ch-fill>全部开启</button>' +
                '<button type="button" class="ch-clear" data-ch-acc-off-all' + (have ? '' : ' disabled') + '>全部关闭</button>' +
              '</span>' +
            '</div>' +
          '</div>' +
          '<div class="ch-sec">账号昵称<em>仅账号资料显示 · 页面仍显示通讯录昵称</em></div>' +
          '<div class="ch-edit ch-nicks">' +
            ACCOUNTS.filter(function (a) { return a.key !== 'sms' && a.key !== 'tchat'; }).map(function (a) {
              const nv = (entry.nicks && entry.nicks[a.key]) ? entry.nicks[a.key] : '';
              return '<label class="ch-edit-row"><span>' + esc(a.label) + '账号</span><input data-ch-nick="' + esc(a.key) + '" type="search" maxlength="16" value="' + esc(nv) + '" placeholder="' + esc(info.name) + '" aria-label="' + esc(a.label) + '账号昵称" enterkeyhint="done"></label>';
            }).join('') +
          '</div>' +
          '<div class="ch-acts">' +
            (info.active
              ? '<span class="ch-cur-note">当前联系人 · 聊天与查手机跟随 TA</span>'
              : '<button class="ch-btn primary" type="button" data-ch-use>设为当前联系人</button>') +
            (listCount > 1 ? '<button class="ch-btn danger" type="button" data-ch-del>删除联系人</button>' : '') +
          '</div>' +
          '<p class="ch-foot">通讯录昵称固定，聊天、短信、音乐私信、动态私信、VChat、qchat、tchat 都显示这个名字；账号昵称只作 TA 的账号资料，留空恢复默认。</p>' +
          '<input type="file" accept="image/*" id="ch-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>';
    }

    function paint(keepScroll) {
      const prev = root.querySelector('.ch-scroll');
      const top = keepScroll && prev ? prev.scrollTop : 0;
      const allNow = C ? (C.list() || []) : [];
      if (batch && allNow.length < 2) { batch = false; picked = {}; batchSheet = ''; }
      if (batch) {
        /* 掉线的联系人从勾选里剔除 */
        const alive = {};
        allNow.forEach(function (c) { if (c && c.id && picked[c.id]) alive[c.id] = 1; });
        picked = alive;
        if (!Object.keys(picked).length) batchSheet = '';
      }
      docCache = {};
      try {
        const mainHtml = (view === 'detail' && selId ? detailHtml(selId) : listHtml());
        const sheetHtml = (batch && view !== 'detail' && batchSheet) ? batchSheetHtml() : '';
        appEl.innerHTML = mainHtml + sheetHtml;
      } finally {
        docCache = null;
      }
      const sc = root.querySelector('.ch-scroll');
      if (sc && keepScroll) sc.scrollTop = top;
    }

    function saveMyName(input) {
      if (!input) return;
      const v = String(input.value || '').trim().slice(0, 16) || '用户';
      let ok = false;
      if (H.identity && H.identity.setName) ok = !!H.identity.setName('sms', 'me', v);
      else { const ID = identityStore(); ok = !!(ID && typeof ID.setName === 'function' && ID.setName('sms', 'me', v, { remember: true })); }
      if (!ok) { H.toast && H.toast('昵称这次没保存上，请稍后再试'); paint(true); return; }
      input.value = v;
      H.toast && H.toast('我的昵称已设为「' + v + '」');
    }
    function saveContactName(input) {
      if (!input || !C) return;
      const id = selId || C.activeId();
      const v = String(input.value || '').trim().slice(0, 16);
      const ok = C.setName(id, v || '联系人', 'chat');
      if (!ok) { H.toast && H.toast('昵称这次没保存上，请稍后再试'); paint(true); return; }
      paint(true);
      H.toast && H.toast(v ? '通讯录昵称已改为「' + v + '」，所有页面同步显示' : '通讯录昵称已恢复为「联系人」');
    }
    function saveAccountNick(input) {
      if (!input || !C) return;
      const id = selId || C.activeId();
      const account = input.getAttribute('data-ch-nick') || '';
      const v = String(input.value || '').trim().slice(0, 16);
      const canonical = C.name(id, 'sms') || '联系人';
      const ok = C.setAccountNick(id, account, v === canonical ? '' : v);
      if (!ok) { H.toast && H.toast('账号昵称这次没保存上，请稍后再试'); paint(true); return; }
      paint(true);
      H.toast && H.toast(v && v !== canonical ? '账号昵称已保存；页面仍显示通讯录昵称「' + canonical + '」' : '已恢复默认，页面显示通讯录昵称「' + canonical + '」');
    }
    function applyNickDom(id, v) {
      root.querySelectorAll('[data-ch-b-nick-row]').forEach(function (row) {
        if (row.getAttribute('data-ch-b-nick-row') !== id) return;
        const who = row.querySelector('.ch-b-nick-who');
        if (who) who.textContent = v;
        const inp = row.querySelector('[data-ch-b-nick]');
        if (inp) { inp.value = v; inp.setAttribute('aria-label', v + ' 的通讯录昵称'); }
      });
      root.querySelectorAll('[data-ch-pick]').forEach(function (card) {
        if (card.getAttribute('data-ch-pick') !== id) return;
        const nm = card.querySelector('.ch-card-name');
        if (nm) nm.textContent = v;
      });
    }
    function saveBatchNick(input, id) {
      if (!C || !id) return;
      const raw = String((input && input.value) || '').trim().slice(0, 16);
      const v = raw || '联系人';
      const ok = C.setName(id, v, 'chat');
      if (!ok) { H.toast && H.toast('昵称这次没保存上，请稍后再试'); paint(true); return; }
      if (input) input.value = v;
      applyNickDom(id, v);
      H.toast && H.toast(raw ? '通讯录昵称已改为「' + v + '」' : '已清除通讯录昵称，恢复为「联系人」');
    }
    function createContact() {
      if (!C) return;
      const nameInp = root.querySelector('#ch-new-name');
      const numInp = root.querySelector('#ch-new-number');
      const name = String((nameInp && nameInp.value) || '').trim().slice(0, 16);
      if (!name) {
        H.toast && H.toast('先写一个联系人昵称');
        if (nameInp) { try { nameInp.focus(); } catch (e) {} }
        return;
      }
      const rawNum = String((numInp && numInp.value) || '').trim();
      let number = '';
      if (rawNum) {
        if (!/^\d{2,8}$/.test(rawNum)) {
          H.toast && H.toast('手机号填 2~8 位数字，或留空自动分配');
          if (numInp) { try { numInp.focus(); } catch (e) {} }
          return;
        }
        const dup = (C.list() || []).some(function (x) { return x && String(x.number || '') === rawNum; });
        if (dup) {
          H.toast && H.toast('这个手机号已经绑定给其他联系人了');
          if (numInp) { try { numInp.focus(); } catch (e) {} }
          return;
        }
        number = rawNum;
      }
      const pickedAccts = {};
      ACCOUNT_KEYS.forEach(function (k) { if (newAccounts[k]) pickedAccts[k] = true; });
      const created = C.add(number ? { name: name, number: number, accounts: pickedAccts } : { name: name, accounts: pickedAccts });
      if (!created || !created.id) { H.toast && H.toast('添加失败，请稍后再试'); return; }
      const chosenKeys = ACCOUNT_KEYS.filter(function (k) { return !!pickedAccts[k]; });
      ensureAccounts(created.id, chosenKeys);
      adding = false;
      newAccounts = { chat: true };
      selId = created.id;
      view = 'detail';
      paint();
      if (chosenKeys.length) {
        const labels = chosenKeys.map(function (k) { return ACCOUNT_BY_KEY[k] ? ACCOUNT_BY_KEY[k].label : k; });
        H.toast && H.toast('已创建「' + name + '」，开启 ' + labels.length + ' 个账号：' + labels.join(' / '));
      } else {
        H.toast && H.toast('已创建「' + name + '」，未开启账号，可在详情里随时开启');
      }
    }
    function switchActive(id) {
      if (!C) return;
      if (String(C.activeId()) === String(id)) return;
      if (typeof C.accountOn === 'function' && !C.accountOn(id, 'chat')) {
        H.toast && H.toast('先在账号里开启「聊天」，再设为当前联系人');
        return;
      }
      if (C.switchTo(id)) {
        paint(true);
        H.toast && H.toast('已切换到「' + contactName(id) + '」');
      }
    }
    function deleteContact(id) {
      if (!C) return;
      if ((C.list() || []).length <= 1) { H.toast && H.toast('至少保留一位联系人'); return; }
      const name = contactName(id);
      const ask = H.confirm
        ? H.confirm('删除联系人', '删除联系人「' + name + '」？\n\nTA 的聊天记录、短信、音乐私信、动态私信、vchat、qchat、tchat 以及手机数据与专属字卡会一起移除，不能恢复。', '删除')
        : Promise.resolve(true);
      ask.then(function (ok) {
        if (!ok) return;
        if (C.remove(id)) {
          cleanupAccounts(id);
          if (selId === id) { selId = ''; view = 'list'; }
          paint();
          H.toast && H.toast('已删除联系人');
        }
      });
    }

    function onClick(e) {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      if (t.closest('[data-ch-batch]')) {
        batch = !batch;
        picked = {};
        batchSheet = '';
        adding = false;
        if (!batch && view === 'detail') view = 'list';
        paint();
        return;
      }
      if (t.closest('[data-ch-sheet-close]')) {
        batchSheet = '';
        paint(true);
        return;
      }
      const bSheet = t.closest('[data-ch-b-sheet]');
      if (bSheet) {
        const want = bSheet.getAttribute('data-ch-b-sheet') || '';
        batchSheet = batchSheet === want ? '' : want;
        paint(true);
        return;
      }
      const pickCard = t.closest('[data-ch-pick]');
      if (pickCard) {
        const id = pickCard.getAttribute('data-ch-pick') || '';
        if (id) {
          if (picked[id]) delete picked[id]; else picked[id] = 1;
          paint(true);
        }
        return;
      }
      if (t.closest('[data-ch-b-allsel]')) {
        if (C) (C.list() || []).forEach(function (c) { if (c && c.id) picked[c.id] = 1; });
        paint(true);
        return;
      }
      if (t.closest('[data-ch-b-nonesel]')) {
        picked = {};
        paint(true);
        return;
      }
      const bCap = t.closest('[data-ch-b-cap]');
      if (bCap) {
        batchCap = bCap.getAttribute('data-ch-b-cap') || 'proact';
        paint(true);
        return;
      }
      const bBox = t.closest('[data-ch-b-box]');
      if (bBox) {
        const P = chatPermApi();
        const ids = pickedIds();
        if (!P || !ids.length) return;
        const box = bBox.getAttribute('data-ch-b-box') || '';
        const info = P.view(batchCap, ids);
        const allOn = !!info && ids.every(function (id) {
          const st = info.contacts[id];
          return st && st.map[box];
        });
        P.setMany(batchCap, box, !allOn, ids);
        paint(true);
        H.toast && H.toast((allOn ? '已关闭' : '已开启') + '所选 ' + ids.length + ' 位联系人的「' +
          (P.BOX_NAME[box] || box) + '」' + (P.CAP_NAME[batchCap] || batchCap));
        return;
      }
      const bPerm = t.closest('[data-ch-b-perm]');
      if (bPerm) {
        const P = chatPermApi();
        const ids = pickedIds();
        if (!P || !ids.length) return;
        const on = bPerm.getAttribute('data-ch-b-perm') === '1';
        const map = {};
        P.BOX_IDS.forEach(function (b) { map[b] = on; });
        P.setManyMap(batchCap, map, ids);
        paint(true);
        H.toast && H.toast('已' + (on ? '开启' : '关闭') + '所选 ' + ids.length + ' 位联系人的「' +
          (P.CAP_NAME[batchCap] || batchCap) + '」全部聊天框');
        return;
      }
      if (t.closest('[data-ch-b-perm-follow]')) {
        const P = chatPermApi();
        const ids = pickedIds();
        if (!P || !ids.length) return;
        P.resetMany(ids);
        paint(true);
        H.toast && H.toast('已让所选 ' + ids.length + ' 位联系人恢复跟随全局权限');
        return;
      }
      const bNickClear = t.closest('[data-ch-b-nick-clear]');
      if (bNickClear) {
        const id = bNickClear.getAttribute('data-ch-b-nick-clear') || '';
        if (id && C) {
          if (C.setName(id, '联系人', 'chat')) {
            paint(true);
            H.toast && H.toast('已清除该联系人的通讯录昵称，恢复为「联系人」');
          } else {
            H.toast && H.toast('昵称这次没保存上，请稍后再试');
          }
        }
        return;
      }
      if (t.closest('[data-ch-b-nick-reset]')) {
        const ids = pickedIds();
        if (!C || !ids.length) return;
        ids.forEach(function (id) { C.setName(id, '联系人', 'chat'); });
        paint(true);
        H.toast && H.toast('已清除所选 ' + ids.length + ' 位联系人的通讯录昵称');
        return;
      }
      if (t.closest('[data-ch-b-anick-reset]')) {
        const ids = pickedIds();
        if (!C || !ids.length) return;
        ids.forEach(function (id) {
          if (typeof C.clearAccountNicks === 'function') C.clearAccountNicks(id);
          else {
            Object.keys(C.accountNicks ? C.accountNicks(id) : {}).forEach(function (k) {
              if (typeof C.setAccountNick === 'function') C.setAccountNick(id, k, '');
            });
          }
        });
        paint(true);
        H.toast && H.toast('已清除所选 ' + ids.length + ' 位联系人的账号昵称');
        return;
      }
      if (t.closest('[data-ch-name-clear]')) {
        const id = selId || (C ? C.activeId() : '');
        if (C && id && C.setName(id, '联系人', 'chat')) {
          paint(true);
          H.toast && H.toast('已清除通讯录昵称，恢复为「联系人」');
        }
        return;
      }
      if (t.closest('[data-ch-add]')) {
        adding = true; view = 'list'; newAccounts = { chat: true }; paint();
        const inp = root.querySelector('#ch-new-name');
        if (inp) { try { inp.focus(); } catch (err) {} }
        return;
      }
      if (t.closest('[data-ch-add-cancel]')) { adding = false; newAccounts = { chat: true }; paint(true); return; }
      if (t.closest('[data-ch-add-save]')) { createContact(); return; }
      if (t.closest('[data-ch-back]')) { view = 'list'; adding = false; paint(); return; }
      const pickAcc = t.closest('[data-ch-new-acc]');
      if (pickAcc) {
        const k = pickAcc.getAttribute('data-ch-new-acc') || '';
        if (ACCOUNT_BY_KEY[k]) {
          newAccounts[k] = !newAccounts[k];
          pickAcc.classList.toggle('on', !!newAccounts[k]);
          pickAcc.setAttribute('aria-pressed', newAccounts[k] ? 'true' : 'false');
        }
        return;
      }
      if (t.closest('[data-ch-fill]')) {
        const id = selId || (C ? C.activeId() : '');
        const created = ensureAllAccounts(id);
        paint(true);
        H.toast && H.toast(created.length ? '已开启全部账号（新建 ' + created.length + ' 个）' : '七个账号都已开启');
        return;
      }
      if (t.closest('[data-ch-acc-off-all]')) {
        const id = selId || (C ? C.activeId() : '');
        if (!C || !id) return;
        const map = {};
        ACCOUNT_KEYS.forEach(function (k) { map[k] = false; });
        let keepChat = false;
        if (String(C.activeId()) === String(id)) {
          const hasOther = (C.list() || []).some(function (c) { return c && c.id !== id && C.accountOn(c.id, 'chat'); });
          if (!hasOther) { map.chat = true; keepChat = true; }
        }
        C.setAccounts(id, map);
        paint(true);
        H.toast && H.toast(keepChat ? '已关闭其他账号；聊天至少保留一位联系人，可随时再开关' : '已关闭全部账号；记录保留，可随时再开启');
        return;
      }
      const accDel = t.closest('[data-ch-acc-del]');
      if (accDel) {
        const id = selId || (C ? C.activeId() : '');
        const key = accDel.getAttribute('data-ch-acc-del') || '';
        if (!C || !id || !ACCOUNT_BY_KEY[key]) return;
        const label = ACCOUNT_BY_KEY[key].label;
        const nm = contactName(id);
        const ask = H.confirm
          ? H.confirm('删除账号', '删除「' + nm + '」的「' + label + '」账号？\n\n这个账号的聊天记录 / 会话会一起清空，不能恢复；联系人资料和其他账号不受影响。', '删除')
          : Promise.resolve(window.confirm('删除「' + nm + '」的「' + label + '」账号？'));
        ask.then(function (ok) {
          if (!ok) return;
          if (!deleteAccount(id, key)) return;
          paint(true);
          H.toast && H.toast('已删除「' + nm + '」的「' + label + '」账号，可随时重新开启');
        });
        return;
      }
      const accToggle = t.closest('[data-ch-acc-toggle]');
      if (accToggle) {
        const id = selId || (C ? C.activeId() : '');
        const key = accToggle.getAttribute('data-ch-acc-toggle') || '';
        if (!C || !id || !ACCOUNT_BY_KEY[key]) return;
        const on = !(C.accountOn ? C.accountOn(id, key) : accountInfo(id, key, false).enabled !== false);
        if (!on && key === 'chat' && String(C.activeId()) === String(id)) {
          const hasOther = (C.list() || []).some(function (c) { return c && c.id !== id && C.accountOn(c.id, 'chat'); });
          if (!hasOther) {
            H.toast && H.toast('至少保留一位联系人的聊天账号；要先给别的联系人开启聊天');
            return;
          }
        }
        C.setAccount(id, key, on);
        if (on) ensureAccounts(id, [key]);
        paint(true);
        H.toast && H.toast((on ? '已开启' : '已关闭') + '「' + ACCOUNT_BY_KEY[key].label + '」账号' + (on ? '' : '，记录保留，可随时再开启'));
        return;
      }
      const openCard = t.closest('[data-ch-open]');
      if (openCard) {
        selId = openCard.getAttribute('data-ch-open') || '';
        view = 'detail';
        adding = false;
        paint();
        return;
      }
      const accBtn = t.closest('[data-ch-acc]');
      if (accBtn) {
        const id = selId || (C ? C.activeId() : '');
        const key = accBtn.getAttribute('data-ch-acc') || '';
        const wasOff = !!(C && id && C.accountOn && !C.accountOn(id, key));
        openAccount(id, key);
        if (wasOff && ACCOUNT_BY_KEY[key]) H.toast && H.toast('已开启「' + ACCOUNT_BY_KEY[key].label + '」账号并打开');
        return;
      }
      const quick = t.closest('[data-ch-quick]');
      if (quick) {
        const act = quick.getAttribute('data-ch-quick') || '';
        const id = selId || (C ? C.activeId() : '');
        if (act === 'chat' || act === 'sms') { openAccount(id, act); return; }
        if (typeof H.startCall === 'function') H.startCall(act === 'video' ? 'video' : 'voice', id);
        else H.toast && H.toast('通话功能还没准备好');
        return;
      }
      const useBtn = t.closest('[data-ch-use]');
      if (useBtn) { switchActive(selId || (C ? C.activeId() : '')); return; }
      const delBtn = t.closest('[data-ch-del]');
      if (delBtn) { deleteContact(selId || (C ? C.activeId() : '')); return; }
      const avaBtn = t.closest('[data-ch-ava]');
      if (avaBtn) {
        avaTarget = avaBtn.getAttribute('data-ch-ava') === 'me' ? 'me' : 'peer';
        const inp = root.querySelector('#ch-ava-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
    }

    function onChange(e) {
      const target = e.target && e.target.closest ? e.target : null;
      if (!target) return;
      if (target.id === 'ch-me-name') { saveMyName(target); return; }
      if (target.id === 'ch-name-input') { saveContactName(target); return; }
      if (target.getAttribute && target.getAttribute('data-ch-b-nick')) {
        saveBatchNick(target, target.getAttribute('data-ch-b-nick'));
        return;
      }
      if (target.getAttribute && target.getAttribute('data-ch-nick')) { saveAccountNick(target); return; }
      if (target.id === 'ch-ava-file') {
        const f = target.files && target.files[0];
        target.value = '';
        const who = avaTarget;
        avaTarget = null;
        if (!f || !who) return;
        if (who === 'me') {
          if (H.identity && H.identity.uploadFile) {
            H.identity.uploadFile('sms', 'me', f, function () { paint(true); H.toast && H.toast('我的头像已更新'); });
            return;
          }
          resizeAvaFile(f, function (data) {
            const ID = identityStore();
            if (data && ID && typeof ID.setAvatar === 'function' && ID.setAvatar('sms', 'me', data, {})) {
              paint(true);
              H.toast && H.toast('我的头像已更新');
            } else {
              H.toast && H.toast('头像没保存上，请稍后再试');
            }
          });
          return;
        }
        const id = selId || (C ? C.activeId() : '');
        resizeAvaFile(f, function (data) {
          if (data && C && C.setAvatar(id, data)) {
            paint(true);
            H.toast && H.toast('联系人头像已更新');
          }
        });
      }
    }

    function onKeyDown(e) {
      if (!e.target) return;
      if (e.target.id === 'ch-new-name' && e.key === 'Enter') {
        e.preventDefault();
        const numInp = root.querySelector('#ch-new-number');
        if (numInp && !numInp.value) { try { numInp.focus(); } catch (err) {} return; }
        const btn = root.querySelector('[data-ch-add-save]');
        if (btn) btn.click();
        return;
      }
      if (e.target.id === 'ch-new-number' && e.key === 'Enter') {
        e.preventDefault();
        const btn = root.querySelector('[data-ch-add-save]');
        if (btn) btn.click();
        return;
      }
      if ((e.target.id === 'ch-me-name' || e.target.id === 'ch-name-input' || (e.target.getAttribute && (e.target.getAttribute('data-ch-nick') || e.target.getAttribute('data-ch-b-nick')))) && e.key === 'Enter') {
        e.preventDefault();
        e.target.blur();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-ch-ava]')) {
        e.preventDefault();
        e.target.click();
      }
    }

    appEl.addEventListener('click', onClick);
    appEl.addEventListener('change', onChange);
    appEl.addEventListener('keydown', onKeyDown);

    live = { root: root, schedule: schedule, stop: function () { if (timer) { clearTimeout(timer); timer = 0; } } };
    paint();
  }

  /* ---------------- 跨面板 / 存储同步 ---------------- */
  function hubIsOpen() {
    try { return !!(live && live.root && live.root.isConnected && H.current === 'contacts' && (!H.panel || !H.panel.hidden)); } catch (e) { return false; }
  }
  function hubSchedule(ms) {
    if (!live || !hubIsOpen()) return;
    const a = document.activeElement;
    if (a && live.root.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    live.schedule(ms);
  }
  window.addEventListener('yanio:contacts-changed', function (e) {
    hubSchedule(60);
  });
  window.addEventListener('yanio:identity', function () { hubSchedule(60); });
  window.addEventListener('yanio-state-write', function (e) {
    const k = e && e.detail ? String(e.detail.key || '') : '';
    if (!k || k.indexOf('yanio.') === 0) hubSchedule(80);
  });
  window.addEventListener('storage', function (e) {
    if (!e || !e.key || String(e.key).indexOf('yanio.') === 0) hubSchedule(80);
  });
  window.addEventListener('yanio:panel-close', function () {
    if (live && live.stop) { try { live.stop(); } catch (e) {} }
    live = null;
  });

  H.buildContactsHub = buildHub;
  H._ensureContactAccounts = ensureAllAccounts;
  H.openContactsHub = function (cid) {
    if (cid) H._contactsHubTarget = String(cid);
    H.openApp('contacts');
  };
})();
