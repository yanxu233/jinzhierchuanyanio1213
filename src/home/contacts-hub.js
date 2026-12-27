/* yanio · 桌面第二页：联系人中心
   - 一个联系人对应六个账号：聊天 / 短信 / 音乐私信 / 动态私信 / vchat / qchat
   - 列表卡片直接看到每位联系人的六个账号是否开通与总未读
   - 详情页逐个账号展示账号标识、最近消息、未读，并可一键打开对应聊天
   - 在这里新建联系人会同时开通六个账号；旧联系人缺账号时可一键补全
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
    { key: 'qchat', label: 'qchat', glyph: 'Q' }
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
    }
    return { key: key, exists: exists, unread: unread, preview: preview, time: time, idText: idText, nick: nick };
  }
  function accountInfos(cid, withPreview) {
    const out = {};
    ACCOUNT_KEYS.forEach(function (k) { out[k] = accountInfo(cid, k, withPreview); });
    return out;
  }
  function accountCount(infos) {
    let n = 0;
    ACCOUNT_KEYS.forEach(function (k) { if (infos[k] && infos[k].exists) n++; });
    return n;
  }
  function totalUnread(infos) {
    let n = 0;
    ACCOUNT_KEYS.forEach(function (k) { if (infos[k]) n += infos[k].unread || 0; });
    return n;
  }

  /* ---------------- 开通 / 补全六个账号 ---------------- */
  function seedVchatDoc(cid) {
    const name = contactName(cid);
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
    out.chats[cid] = [{
      id: uid('vs'),
      from: 'them',
      kind: 'sys',
      text: '你已添加了' + name + '，现在可以开始聊天了。',
      img: '',
      at: Date.now()
    }];
    return writeDoc('yanio.vchat.v1', out);
  }
  function seedQchatDoc(cid) {
    const name = contactName(cid);
    const doc = readDoc('yanio.qchat.v1');
    const out = (doc && typeof doc === 'object') ? doc : { v: 1 };
    out.v = 1;
    if (!out.threads || typeof out.threads !== 'object' || Array.isArray(out.threads)) out.threads = {};
    if (out.threads[cid] && typeof out.threads[cid] === 'object') return false;
    const now = Date.now();
    out.threads[cid] = {
      msgs: [{
        id: uid('qm'),
        from: 'sys',
        kind: 'text',
        text: name + ' 已添加为好友，现在可以开始聊天了。',
        at: now,
        read: true,
        recalled: false
      }],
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
    } catch (e) {}
    return false;
  }
  function ensureAllAccounts(cid) {
    const created = [];
    ACCOUNT_KEYS.forEach(function (k) {
      try {
        /* 只有原本不存在、这次真的写进去了才算新建 */
        const before = accountInfo(cid, k, false).exists;
        ensureAccount(cid, k);
        if (!before && accountInfo(cid, k, false).exists) created.push(k);
      } catch (e) {}
    });
    return created;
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

  /* ---------------- 打开某个账号 ---------------- */
  function openAccount(cid, key) {
    const C = contactsApi();
    if (!C || !cid || !C.get(cid)) return;
    if (ACCOUNT_KEYS.indexOf(key) < 0) return;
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
    /* music / vchat / qchat 可能是懒加载脚本：把目标交给自己在 build 时消费 */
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
      const on = !!(infos[a.key] && infos[a.key].exists);
      return '<span class="ch-chip ch-chip-' + a.key + (on ? ' on' : '') + '" title="' + esc(a.label + (on ? ' · 已开通' : ' · 未开通')) + '" aria-label="' + esc(a.label + (on ? ' 已开通' : ' 未开通')) + '">' + esc(a.glyph) + '</span>';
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
            '<small class="ch-me-hint">点左侧头像可更换 · 六个账号共用这张名片</small>' +
          '</div>' +
        '</div>';
    }

    function addFormHtml() {
      if (!adding) return '';
      return '<div class="ch-add-card">' +
          '<div class="ch-add-head"><b>新建联系人</b><span>同步开通六个账号</span></div>' +
          '<label class="ch-field"><span>昵称</span><input id="ch-new-name" type="search" maxlength="16" placeholder="联系人昵称" aria-label="新联系人昵称" enterkeyhint="next"></label>' +
          '<label class="ch-field"><span>手机号</span><input id="ch-new-number" type="text" inputmode="numeric" maxlength="8" placeholder="留空自动分配" aria-label="新联系人手机号（可选）" enterkeyhint="done"></label>' +
          '<p class="ch-add-note">创建后会同时开通：聊天、短信、音乐私信、动态私信、vchat、qchat。</p>' +
          '<div class="ch-add-acts"><button class="ch-btn primary" type="button" data-ch-add-save>创建联系人</button><button class="ch-btn ghost" type="button" data-ch-add-cancel>取消</button></div>' +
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
        return '<button class="ch-card' + (info.active ? ' on' : '') + '" type="button" data-ch-open="' + esc(entry.id) + '">' +
            '<span class="ch-ava' + (info.avatar ? ' has-img' : '') + '"' + (info.avatar ? ' style="background-image:url(\'' + esc(info.avatar) + '\')"' : '') + '>' + (info.avatar ? '' : personIcon()) + '</span>' +
            '<span class="ch-card-main">' +
              '<span class="ch-card-head"><b class="ch-card-name">' + esc(info.name) + '</b>' + (info.active ? '<em class="ch-tag-cur">当前</em>' : '') + (un ? '<em class="ch-unread" aria-label="' + un + ' 条未读">' + (un > 99 ? '99+' : un) + '</em>' : '') + '</span>' +
              '<span class="ch-card-sub">手机 ' + esc(info.number) + ' · 已开通 ' + cnt + '/6</span>' +
              '<span class="ch-chips">' + paintChips(entry.id, infos) + '</span>' +
            '</span>' +
            '<span class="ch-chev" aria-hidden="true">›</span>' +
          '</button>';
      }).join('');
      return '<div class="ch-scroll">' +
          '<header class="ch-head">' +
            '<div><span class="ch-kicker">CONTACTS · SIX ACCOUNTS</span><h1 class="ch-title">联系人</h1></div>' +
            '<button class="ch-add-btn" type="button" data-ch-add aria-label="新建联系人">' + ICO.plus + '<span>新建</span></button>' +
          '</header>' +
          '<section class="ch-hero">' +
            '<span class="ch-hero-kicker">ONE CONTACT · SIX ACCOUNTS</span>' +
            '<b class="ch-hero-title">一个联系人，六个账号</b>' +
            '<span class="ch-hero-sub">在这里新建联系人，会同时开通 TA 的聊天、短信、音乐私信、动态私信、vchat 和 qchat 账号。</span>' +
            '<div class="ch-hero-stats">' +
              '<span><b>' + contacts.length + '</b><em>位联系人</em></span>' +
              '<span><b>' + totalAcc + '</b><em>个已开账号</em></span>' +
              '<span><b>' + totalU + '</b><em>条未读</em></span>' +
            '</div>' +
          '</section>' +
          addFormHtml() +
          myCardHtml() +
          '<div class="ch-sec">联系人' + (contacts.length > 1 ? ' · ' + contacts.length + ' 位' : '') + '</div>' +
          '<div class="ch-list">' +
            (rows || '<div class="ch-empty"><b>还没有联系人</b><span>点右上角「新建」添加第一位吧。</span></div>') +
          '</div>' +
          '<p class="ch-foot">每位联系人的六个账号互相独立；点卡片查看 TA 的全部账号与最近消息。</p>' +
          '<input type="file" accept="image/*" id="ch-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>';
    }

    function accountRowHtml(cid, a, inf) {
      const on = !!inf.exists;
      const un = inf.unread || 0;
      const tl = timeLabel(inf.time);
      return '<button class="ch-acc ch-acc-' + a.key + (on ? ' on' : ' off') + '" type="button" data-ch-acc="' + esc(a.key) + '">' +
          '<span class="ch-acc-badge ch-chip-' + a.key + '">' + esc(a.glyph) + '</span>' +
          '<span class="ch-acc-main">' +
            '<span class="ch-acc-top"><b>' + esc(a.label) + '</b><em class="ch-acc-id">' + esc(inf.idText || '') + '</em>' +
              (inf.nick ? '<em class="ch-acc-nick" title="账号昵称（仅账号资料显示）">昵称 ' + esc(inf.nick) + '</em>' : '') +
            '</span>' +
            '<span class="ch-acc-prev">' + esc(on ? (inf.preview || '还没有消息') : '未开通 · 点一下立即创建') + '</span>' +
          '</span>' +
          '<span class="ch-acc-end">' +
            ((tl || un) ? '<span class="ch-acc-meta">' +
              (tl ? '<span class="ch-acc-time">' + esc(tl) + '</span>' : '') +
              (un ? '<em class="ch-unread" aria-label="' + un + ' 条未读">' + (un > 99 ? '99+' : un) + '</em>' : '') +
            '</span>' : '') +
            '<span class="ch-acc-go">' + (on ? '打开' : '开通') + '</span>' +
          '</span>' +
        '</button>';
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
      const missing = 6 - have;
      const listCount = (C.list() || []).length;
      const accRows = ACCOUNTS.map(function (a) { return accountRowHtml(cid, a, infos[a.key]); }).join('');
      return '<div class="ch-scroll ch-detail">' +
          '<button class="ch-back" type="button" data-ch-back>' + ICO.back + '<span>联系人</span></button>' +
          '<section class="ch-profile">' +
            '<span class="ch-profile-ava' + (info.avatar ? ' has-img' : '') + '"' + (info.avatar ? ' style="background-image:url(\'' + esc(info.avatar) + '\')"' : '') + ' data-ch-ava="peer" role="button" tabindex="0" title="点击更换头像" aria-label="更换联系人头像">' + (info.avatar ? '' : personIcon()) + '</span>' +
            '<h2 class="ch-profile-name">' + esc(info.name) + '</h2>' +
            '<span class="ch-profile-sub">手机 ' + esc(info.number) + ' · 已开通 ' + have + '/6 账号' + (info.active ? ' · 当前联系人' : '') + '</span>' +
            '<div class="ch-quick">' +
              '<button type="button" data-ch-quick="chat"><span class="ch-qbtn">' + ICO.chat + '</span><span>聊天</span></button>' +
              '<button type="button" data-ch-quick="sms"><span class="ch-qbtn">' + ICO.sms + '</span><span>短信</span></button>' +
              '<button type="button" data-ch-quick="voice"><span class="ch-qbtn">' + ICO.voice + '</span><span>语音</span></button>' +
              '<button type="button" data-ch-quick="video"><span class="ch-qbtn">' + ICO.video + '</span><span>视频</span></button>' +
            '</div>' +
          '</section>' +
          '<div class="ch-sec ch-sec-acc"><span>TA 的账号</span><em>' + have + '/6 已开通</em></div>' +
          (missing > 0
            ? '<div class="ch-missing"><span><b>还有 ' + missing + ' 个账号未开通</b><em>一键为 TA 补全六个账号，旧聊天记录不受影响。</em></span><button type="button" data-ch-fill>一键补全</button></div>'
            : '') +
          '<div class="ch-acc-list">' + accRows + '</div>' +
          '<div class="ch-sec">联系人资料</div>' +
          '<div class="ch-edit">' +
            '<label class="ch-edit-row"><span>通讯录昵称<small>固定 · 所有页面都显示这个名字</small></span><input id="ch-name-input" type="search" maxlength="16" value="' + esc(info.name) + '" placeholder="联系人" aria-label="通讯录昵称" enterkeyhint="done"></label>' +
            '<div class="ch-edit-row"><span>手机号</span><b>' + esc(info.number) + '</b></div>' +
            '<div class="ch-edit-row"><span>账号数量</span><b>' + have + ' / 6</b></div>' +
          '</div>' +
          '<div class="ch-sec">账号昵称<em>仅账号资料显示 · 页面仍显示通讯录昵称</em></div>' +
          '<div class="ch-edit ch-nicks">' +
            ACCOUNTS.filter(function (a) { return a.key !== 'sms'; }).map(function (a) {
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
          '<p class="ch-foot">通讯录昵称固定，聊天、短信、音乐私信、动态私信、VChat、qchat 都显示这个名字；账号昵称只作 TA 的账号资料，留空恢复默认。</p>' +
          '<input type="file" accept="image/*" id="ch-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>';
    }

    function paint(keepScroll) {
      const prev = root.querySelector('.ch-scroll');
      const top = keepScroll && prev ? prev.scrollTop : 0;
      docCache = {};
      try {
        appEl.innerHTML = (view === 'detail' && selId ? detailHtml(selId) : listHtml());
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
      const created = C.add(number ? { name: name, number: number } : { name: name });
      if (!created || !created.id) { H.toast && H.toast('添加失败，请稍后再试'); return; }
      ensureAllAccounts(created.id);
      adding = false;
      selId = created.id;
      view = 'detail';
      paint();
      H.toast && H.toast('已创建「' + name + '」，六个账号同步开通');
    }
    function switchActive(id) {
      if (!C) return;
      if (String(C.activeId()) === String(id)) return;
      ensureAllAccounts(id);
      if (C.switchTo(id)) {
        try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (e) {}
        paint(true);
        H.toast && H.toast('已切换到「' + contactName(id) + '」');
      }
    }
    function deleteContact(id) {
      if (!C) return;
      if ((C.list() || []).length <= 1) { H.toast && H.toast('至少保留一位联系人'); return; }
      const name = contactName(id);
      const ask = H.confirm
        ? H.confirm('删除联系人', '删除联系人「' + name + '」？\n\nTA 的聊天记录、短信、音乐私信、动态私信、vchat、qchat 以及手机数据与专属字卡会一起移除，不能恢复。', '删除')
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
      if (t.closest('[data-ch-add]')) {
        adding = true; view = 'list'; paint();
        const inp = root.querySelector('#ch-new-name');
        if (inp) { try { inp.focus(); } catch (err) {} }
        return;
      }
      if (t.closest('[data-ch-add-cancel]')) { adding = false; paint(true); return; }
      if (t.closest('[data-ch-add-save]')) { createContact(); return; }
      if (t.closest('[data-ch-back]')) { view = 'list'; adding = false; paint(); return; }
      if (t.closest('[data-ch-fill]')) {
        const id = selId || (C ? C.activeId() : '');
        const created = ensureAllAccounts(id);
        paint(true);
        H.toast && H.toast(created.length ? '已补全 ' + created.length + ' 个账号' : '六个账号都已开通');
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
        openAccount(id, accBtn.getAttribute('data-ch-acc') || '');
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
      if ((e.target.id === 'ch-me-name' || e.target.id === 'ch-name-input' || (e.target.getAttribute && e.target.getAttribute('data-ch-nick'))) && e.key === 'Enter') {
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
    if (e && e.detail && e.detail.reason === 'add' && e.detail.id) {
      try { ensureAllAccounts(e.detail.id); } catch (err) {}
    }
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
