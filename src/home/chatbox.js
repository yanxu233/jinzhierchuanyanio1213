/* yanio · 跨聊天框投递
   把一条消息 / 雪迹图片投到 7 个聊天框之一：
   聊天（yanio.chat.v1）、短信 / 动态私信（S.sms）、qchat（yanio.qchat.v1）、
   vchat（yanio.vchat.v1）、音乐私信（yanio.music.v1）。
   只做落库，不做权限判断；调用方先查 YanioChatPerm。 */
(function () {
  const H = window.Home;
  const Y = window.Y || {};
  const BOX_LABEL = {
    chat: '聊天', sms: '短信', dm: '动态私信',
    qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信'
  };

  function uid(p) { return (H && H.uid) ? H.uid(p) : ((p || 'cb') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    let text = '';
    try {
      text = JSON.stringify(value);
      if (Y.store && typeof Y.store.saveRaw === 'function') {
        const ok = Y.store.saveRaw(key, value) !== false;
        if (!ok) { try { localStorage.setItem(key, text); } catch (e2) { return false; } }
      } else {
        localStorage.setItem(key, text);
      }
    } catch (e) { return false; }
    fireStorage(key, text);
    return true;
  }
  function fireStorage(key, raw) {
    try {
      if (!window.dispatchEvent) return;
      let ev = null;
      try {
        ev = new StorageEvent('storage', {
          key: key, newValue: raw == null ? null : String(raw), oldValue: null,
          storageArea: localStorage, url: location.href
        });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = key;
        ev.newValue = raw == null ? null : String(raw);
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  function activeCidSafe() {
    try {
      if (Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta');
      if (H && H.contacts && H.contacts.activeId) return String(H.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function resolveImg(ref) {
    const s = String(ref || '');
    if (!s) return '';
    if (/^(data:image\/|https?:\/\/|blob:)/i.test(s)) return s;
    try {
      const M = Y.store && Y.store.media;
      if (M) {
        if (typeof M.src === 'function') { const v = M.src(s); if (v) return v; }
        if (typeof M.raw === 'function') { const v = M.raw(s); if (v) return v; }
      }
    } catch (e) {}
    return '';
  }
  /* 落库用：图片引用必须是能跨刷新存活的 mref / dataURL / http(s)。
     以前这里直接写 resolveImg 的结果，会把 mref 换成临时的 blob: 地址存进聊天记录，
     刷新后 blob 失效，联系人发来的表情包 / 图片就变成裂图。 */
  function persistImg(ref, prefix) {
    const s = String(ref || '').trim();
    if (!s) return '';
    if (s.indexOf('mref:') === 0 || /^(https?:\/\/)/i.test(s)) return s;
    if (/^data:image\//i.test(s)) {
      try {
        const M = Y.store && Y.store.media;
        if (M && typeof M.hold === 'function') {
          const held = M.hold(s, prefix || 'cb');
          if (held) return held;
        }
      } catch (e) {}
      return s;
    }
    if (/^blob:/i.test(s)) {
      try {
        const M = Y.store && Y.store.media;
        if (M && typeof M.refFromSrc === 'function') {
          const back = M.refFromSrc(s);
          if (back) return back;
        }
      } catch (e) {}
      return s;
    }
    return s;
  }
  function retryImgWithRaw(ref, deliverFn) {
    try {
      const M = Y.store && Y.store.media;
      if (!M || typeof M.getRaw !== 'function') return false;
      const name = typeof M.nameFrom === 'function' ? M.nameFrom(ref) : String(ref || '').replace(/^mref:/, '');
      if (!name) return false;
      M.getRaw(name).then(function (data) {
        if (data) deliverFn(data);
      }, function () {});
      return true;
    } catch (e) { return false; }
  }
  function emitContact(t, m, fwd) {
    try {
      window.dispatchEvent(new CustomEvent('yanio:contact-message', {
        detail: {
          id: t.id, name: t.name, at: m.at,
          kind: m.kind || '', sticker: 0,
          img: String(m.img || m.src || '').trim(),
          text: m.text || (m.kind === 'image' ? '[图片]' : ''),
          fwd: fwd || undefined
        }
      }));
    } catch (e) {}
  }

  function emitBoxMessage(box, cid, msg, item) {
    try {
      window.dispatchEvent(new CustomEvent('yanio:chatbox-message', {
        detail: Object.assign({
          box: box, cid: String(cid || ''), contactId: String(cid || '')
        }, msg || {}, {
          fwd: (item && item.fwd) || undefined,
          silent: !!(item && item.silent)
        })
      }));
    } catch (e) {}
  }

  function deliverChat(cid, item) {
    const C = Y.contacts;
    let d = null;
    try { if (C && C.chatDoc) d = C.chatDoc(cid); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') {
      try { if (Y.store && Y.store.chat) d = Y.store.chat(); } catch (e) {}
    }
    if (!d || typeof d !== 'object') return false;
    if (!Array.isArray(d.messages)) d.messages = [];
    if (!d.profile) d.profile = { id: cid, name: '联系人', me: '用户', status: 'yanio · 在线' };
    if (!d.profile.id) d.profile.id = cid;
    const at = Number(item.at) || Date.now();
    const m = {
      id: uid(item.fwd ? 'fwd-' : 'cb-'),
      from: item.from === 'me' ? 'me' : 'ta',
      kind: item.img ? 'image' : 'text',
      at: at
    };
    if (item.img) {
      m.img = String(item.img);
      m.text = String(item.caption || '图片');
    } else {
      m.text = String(item.text || '');
    }
    if (!m.text && !m.img) return false;
    if (item.fwd) m.fwd = String(item.fwd);
    if (item.snow) m.snow = 1;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    d.messages.push(m);
    try {
      if (C && C.saveChatDoc) { if (C.saveChatDoc(cid, d) === false) return false; }
      else if (Y.store && Y.store.saveChat) { if (Y.store.saveChat(d) === false) return false; }
      else localStorage.setItem('yanio.chat.v1', JSON.stringify(d));
    } catch (e) { return false; }
    try {
      let cur = null;
      try { cur = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch (e) {}
      const curCid = String((cur && cur.profile && cur.profile.id) || activeCidSafe());
      if (String(cid) === curCid) {
        const C2 = Y.contacts;
        if (!C2 || !C2.chatDoc) fireStorage('yanio.chat.v1', JSON.stringify(d));
      } else if (m.from === 'ta' && !item.silent && !item.fwd) {
        /* 非当前联系人的聊天档案收不到顶层 storage 监听，单独发投递事件给通知层 */
        emitBoxMessage('chat', cid, {
          at: at, kind: m.kind === 'image' ? 'image' : m.kind,
          text: m.text || '', img: m.img || '', sticker: m.sticker ? 1 : 0
        }, item);
      }
    } catch (e) {}
    return true;
  }

  function deliverThread(box, cid, item) {
    const thread = box === 'dm'
      ? (typeof H.ensureDmThread === 'function' ? H.ensureDmThread(cid) : null)
      : (typeof H.ensureContactThread === 'function' ? H.ensureContactThread(cid) : null);
    if (!thread || !Array.isArray(thread.msgs)) return false;
    const at = Number(item.at) || Date.now();
    const m = {
      from: item.from === 'me' ? 'me' : 'them',
      kind: item.img ? 'image' : 'text',
      at: at
    };
    if (item.img) {
      m.img = String(item.img);
      m.text = String(item.caption || '图片');
    } else {
      m.text = String(item.text || '');
    }
    if (!m.text && !m.img) return false;
    if (item.fwd) m.fwd = String(item.fwd);
    if (item.snow) m.snow = 1;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    thread.msgs.push(m);
    H.save();
    if (m.from === 'them') emitContact(thread, m, !!item.fwd);
    return true;
  }

  function deliverQchat(cid, item) {
    const doc = readJSON('yanio.qchat.v1', null) || { v: 1 };
    if (!doc || typeof doc !== 'object') return false;
    if (!doc.threads || typeof doc.threads !== 'object') doc.threads = {};
    let th = doc.threads[cid];
    if (!th || typeof th !== 'object') th = doc.threads[cid] = { msgs: [], pending: [], unread: 0, draft: '', updatedAt: 0, lastReadAt: 0 };
    if (!Array.isArray(th.msgs)) th.msgs = [];
    if (!Array.isArray(th.pending)) th.pending = [];
    const at = Number(item.at) || Date.now();
    const m = {
      id: uid('qm'), from: item.from === 'me' ? 'me' : 'ta',
      kind: item.img ? 'image' : 'text',
      text: item.img ? String(item.caption || '图片') : String(item.text || ''),
      at: at,
      read: item.from === 'me'
    };
    if (item.img) m.src = String(item.img);
    if (!m.text && !m.src) return false;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    th.msgs.push(m);
    if (th.msgs.length > 240) th.msgs.splice(0, th.msgs.length - 240);
    th.updatedAt = Math.max(Number(th.updatedAt) || 0, at);
    /* 跨页转发会把我说过的话以 TA 名义复制进 qchat（带 fwd 来源）；
       那是自己刚发的内容回显，不算新收到的未读，避免列表出现「自己的话 + 未读」 */
    if (m.from === 'ta' && !item.silent && !item.fwd) th.unread = Math.min(999, (Number(th.unread) || 0) + 1);
    doc.v = doc.v || 1;
    const ok = writeJSON('yanio.qchat.v1', doc);
    if (ok && m.from === 'ta' && !item.silent && !item.fwd) {
      emitBoxMessage('qchat', cid, {
        at: at, kind: m.kind || 'text', text: m.text || '', img: m.src || '', sticker: m.sticker ? 1 : 0,
        mute: !!(doc.prefs && Array.isArray(doc.prefs.muted) && doc.prefs.muted.indexOf(cid) >= 0)
      }, item);
    }
    return ok;
  }

  function deliverVchat(cid, item) {
    const doc = readJSON('yanio.vchat.v1', null);
    const out = (doc && typeof doc === 'object') ? doc : {};
    if (!out.v) out.v = 1;
    if (!out.chats || typeof out.chats !== 'object') out.chats = {};
    if (!Array.isArray(out.chats[cid])) out.chats[cid] = [];
    if (!out.unread || typeof out.unread !== 'object') out.unread = {};
    const at = Number(item.at) || Date.now();
    let imgSrc = item.img ? persistImg(item.img, 'box') : '';
    if (item.img && !imgSrc) {
      if (!item._imgRetry) {
        return retryImgWithRaw(item.img, function (data) {
          deliverVchat(cid, Object.assign({}, item, { img: data, _imgRetry: 1 }));
        });
      }
      return false;
    }
    const m = item.img
      ? { id: uid('m'), from: item.from === 'me' ? 'me' : 'them', kind: 'img', text: '', img: imgSrc, at: at }
      : { id: uid('m'), from: item.from === 'me' ? 'me' : 'them', kind: 'text', text: String(item.text || ''), img: '', at: at };
    if (m.kind === 'img' && !m.img) return false;
    if (m.kind === 'text' && !m.text) return false;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    out.chats[cid].push(m);
    if (out.chats[cid].length > 400) out.chats[cid].splice(0, out.chats[cid].length - 400);
    if (m.from === 'them' && !item.silent && !item.fwd) out.unread[cid] = (Number(out.unread[cid]) || 0) + 1;
    const ok = writeJSON('yanio.vchat.v1', out);
    if (ok && m.from === 'them' && !item.silent && !item.fwd) {
      emitBoxMessage('vchat', cid, {
        at: at, kind: m.kind === 'img' ? 'image' : (m.kind || 'text'),
        text: m.text || '', img: m.img || '', sticker: m.sticker ? 1 : 0
      }, item);
    }
    return ok;
  }

  function deliverTchat(cid, item) {
    const doc = readJSON('yanio.tchat.v1', null) || { v: 1 };
    const out = (doc && typeof doc === 'object') ? doc : { v: 1 };
    if (!out.v) out.v = 1;
    if (!out.chats || typeof out.chats !== 'object') out.chats = {};
    if (typeof out.active !== 'string') out.active = '';
    const id = String(cid || '');
    if (!id) return false;
    let d = out.chats[id];
    if (!d || typeof d !== 'object') d = out.chats[id] = { messages: [] };
    if (!Array.isArray(d.messages)) d.messages = [];
    const at = Number(item.at) || Date.now();
    let imgSrc = item.img ? persistImg(item.img, 'box') : '';
    if (item.img && !imgSrc) {
      if (!item._imgRetry) {
        return retryImgWithRaw(item.img, function (data) {
          deliverTchat(id, Object.assign({}, item, { img: data, _imgRetry: 1 }));
        });
      }
      return false;
    }
    const m = {
      id: 'tcm' + Math.random().toString(36).slice(2, 8) + at.toString(36).slice(-3),
      from: item.from === 'me' ? 'me' : 'ta',
      kind: item.img ? 'image' : 'text',
      text: item.img ? String(item.caption || '图片') : String(item.text || ''),
      at: at
    };
    if (item.img) m.img = imgSrc;
    if (item.img && item.sticker) m.sticker = 1;
    if (item.fwd) m.fwd = String(item.fwd);
    if (item.snow) m.snow = 1;
    if (!m.text && !m.img) return false;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    d.messages.push(m);
    if (d.messages.length > 400) d.messages = d.messages.slice(-400);
    if (m.from === 'ta' && !item.silent && !item.fwd) d.unread = Math.min(999, (Number(d.unread) || 0) + 1);
    const ok = writeJSON('yanio.tchat.v1', out);
    if (ok && m.from === 'ta' && !item.silent && !item.fwd) {
      emitBoxMessage('tchat', id, {
        at: at, kind: m.kind || 'text', text: m.text || '', img: m.img || '', sticker: m.sticker ? 1 : 0
      }, item);
    }
    return ok;
  }

  function deliverMusic(cid, item) {
    const doc = readJSON('yanio.music.v1', null);
    const out = (doc && typeof doc === 'object') ? doc : {};
    if (!out.v) out.v = 1;
    if (!out.dms || typeof out.dms !== 'object') out.dms = {};
    let th = out.dms[cid];
    if (!th || typeof th !== 'object') th = out.dms[cid] = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
    if (!Array.isArray(th.messages)) th.messages = [];
    const at = Number(item.at) || Date.now();
    let imgSrc = item.img ? persistImg(item.img, 'box') : '';
    if (item.img && !imgSrc) {
      if (!item._imgRetry) {
        return retryImgWithRaw(item.img, function (data) {
          deliverMusic(cid, Object.assign({}, item, { img: data, _imgRetry: 1 }));
        });
      }
      return false;
    }
    const m = {
      id: uid('md'), from: item.from === 'me' ? 'me' : 'ta',
      type: item.img ? 'img' : 'text',
      text: item.img ? String(item.caption || '图片') : String(item.text || ''),
      at: at, read: item.from === 'me'
    };
    if (item.img) {
      m.img = imgSrc;
      if (!m.img) return false;
    }
    if (!m.text && !m.img) return false;
    if (item.extra && typeof item.extra === 'object') Object.assign(m, item.extra);
    if (m.gift || m.kind === 'gift') m.type = 'gift';
    th.messages.push(m);
    if (th.messages.length > 200) th.messages = th.messages.slice(-200);
    th.lastAt = Math.max(Number(th.lastAt) || 0, at);
    if (m.from === 'ta' && !item.silent && !item.fwd) th.unread = Math.min(99, (Number(th.unread) || 0) + 1);
    const ok = writeJSON('yanio.music.v1', out);
    if (ok && m.from === 'ta' && !item.silent && !item.fwd && m.type !== 'sys') {
      const preview = m.type === 'track'
        ? ('分享了《' + (m.trackTitle || '一首歌') + '》')
        : (m.type === 'invite' ? ('邀请你一起听' + (m.trackTitle ? '《' + m.trackTitle + '》' : '')) : (m.text || ''));
      emitBoxMessage('music', cid, {
        at: at, kind: m.type === 'img' ? 'image' : (m.type || 'text'),
        text: preview, img: m.img || '', trackTitle: m.trackTitle || ''
      }, item);
    }
    return ok;
  }

  /* payload: { text, img, caption, fwd, snow, at }；opts: { from:'ta'|'me', silent } */
  function deliver(box, cid, payload, opts) {
    const id = String(cid || activeCidSafe() || 'ta');
    const p = payload || {};
    opts = opts || {};
    /* 联系人没开启这个应用的账号时，不往那边投递（主动消息 / 转发 / 快捷发送都走这里） */
    try {
      const CR = window.Y && Y.contacts;
      if (CR && typeof CR.accountOn === 'function') {
        const accKey = box === 'dm' ? 'moments' : String(box || '');
        if (['chat', 'sms', 'music', 'moments', 'vchat', 'qchat', 'tchat'].indexOf(accKey) >= 0 && !CR.accountOn(id, accKey)) return false;
      }
    } catch (e) {}
    /* 结构化消息（礼物 / 音乐 / 问心 / 触碰 / 红包等）可直接写在 payload 顶层，也可放 extra 里 */
    const extra = Object.assign({}, (p.extra && typeof p.extra === 'object') ? p.extra : {});
    if (p.kind && p.kind !== 'image' && p.kind !== 'text') extra.kind = String(p.kind);
    if (p.gift && typeof p.gift === 'object') extra.gift = p.gift;
    if (p.music && typeof p.music === 'object') extra.music = p.music;
    if (p.wenxin && typeof p.wenxin === 'object') extra.wenxin = p.wenxin;
    if (p.touch && typeof p.touch === 'object') extra.touch = p.touch;
    const item = {
      from: opts.from === 'me' ? 'me' : 'ta',
      text: p.text != null ? String(p.text) : '',
      img: p.img != null ? String(p.img) : (p.src != null ? String(p.src) : ''),
      caption: p.caption != null ? String(p.caption) : (p.text != null ? String(p.text) : ''),
      fwd: p.fwd != null ? String(p.fwd) : (opts.fwd != null ? String(opts.fwd) : ''),
      snow: p.snow != null ? !!p.snow : !!opts.snow,
      sticker: !!(p.sticker || (p.extra && p.extra.sticker)),
      at: Number(p.at) || Date.now(),
      silent: !!opts.silent,
      extra: Object.keys(extra).length ? extra : null
    };
    let ok = false;
    if (box === 'chat') ok = deliverChat(id, item);
    else if (box === 'sms' || box === 'dm') ok = deliverThread(box, id, item);
    else if (box === 'qchat') ok = deliverQchat(id, item);
    else if (box === 'vchat') ok = deliverVchat(id, item);
    else if (box === 'tchat') ok = deliverTchat(id, item);
    else if (box === 'music') ok = deliverMusic(id, item);
    if (ok && item.from === 'me' && item.img && H && H.msgActions && typeof H.msgActions.autoSaveToAlbum === 'function') {
      try { H.msgActions.autoSaveToAlbum(item.img, item.caption || item.text || '聊天图片'); } catch (e) {}
    }
    return ok;
  }

  function deliverAny(boxes, cid, payload, opts) {
    const sent = [];
    (Array.isArray(boxes) ? boxes : []).forEach(function (b) {
      if (deliver(b, cid, payload, opts)) sent.push(b);
    });
    return sent;
  }

  /* ---------------- 音乐卡片 / 一起听：七个聊天框共用 ---------------- */
  var MUSIC_KEY = 'yanio.music.v1';
  function escMusic(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function readMusicDoc() {
    try {
      var raw = localStorage.getItem(MUSIC_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function findInvite(inviteId) {
    if (!inviteId) return null;
    try {
      var d = readMusicDoc();
      var arr = d && Array.isArray(d.invites) ? d.invites : [];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].id) === String(inviteId)) return arr[i];
      }
    } catch (e) {}
    return null;
  }
  function inviteView(mu) {
    if (!mu || typeof mu !== 'object' || !(mu.invite || mu.inviteId)) return null;
    var inv = findInvite(mu.inviteId);
    var state = inv ? String(inv.state || 'pending') : String(mu.inviteState || 'pending');
    if (['pending', 'accepted', 'later', 'rejected'].indexOf(state) < 0) state = 'pending';
    var by = inv ? (inv.by === 'ta' ? 'ta' : 'me') : (mu.inviteBy === 'ta' ? 'ta' : 'me');
    return {
      id: String(mu.inviteId || (inv && inv.id) || ''),
      state: state,
      by: by,
      trackId: String((inv && inv.trackId) || mu.id || ''),
      trackTitle: String((inv && inv.trackTitle) || mu.title || ''),
      trackArtist: String((inv && inv.trackArtist) || mu.artist || '')
    };
  }
  function inviteStatus(view) {
    if (!view) return '';
    if (view.state === 'accepted') return '已答应，正在一起听';
    if (view.state === 'later') return view.by === 'me' ? 'TA 说等会儿再听' : '你说等会儿';
    if (view.state === 'rejected') return view.by === 'me' ? 'TA 婉拒了' : '已婉拒';
    return view.by === 'me' ? '已邀请 TA 一起听' : 'TA 邀你一起听';
  }
  /* opts: { cls, tag, defaultTitle, canAnswer } —— 各聊天框直接塞进消息气泡即可 */
  function musicCardHtml(m, opts) {
    opts = opts || {};
    var mu = (m && m.music && typeof m.music === 'object') ? m.music : {};
    var title = String(mu.title == null ? '' : mu.title).trim() || (opts.defaultTitle || '分享音乐');
    var artist = String(mu.artist == null ? '' : mu.artist).trim();
    var id = String(mu.id || mu.trackId || '').trim();
    var view = inviteView(mu);
    if (!view) {
      return '<button type="button" class="mc-card mc-song' + (opts.cls ? ' ' + opts.cls : '') + '" data-music-play="' + escMusic(id) + '"' + (id ? '' : ' disabled') + ' aria-label="播放 ' + escMusic(title) + '">' +
        '<span class="mc-ic" aria-hidden="true">♪</span>' +
        '<span class="mc-main"><b>' + escMusic(title) + '</b>' + (artist ? '<em>' + escMusic(artist) + '</em>' : '') + '</span>' +
        '<span class="mc-tag">' + escMusic(opts.tag || '音乐') + '</span>' +
      '</button>';
    }
    var status = inviteStatus(view);
    var canAnswer = view.by === 'ta' && view.state === 'pending' && opts.canAnswer !== false;
    var acts = canAnswer
      ? '<button type="button" data-music-inv-answer="accepted" data-invite-id="' + escMusic(view.id) + '">答应</button>' +
        '<button type="button" data-music-inv-answer="later" data-invite-id="' + escMusic(view.id) + '">等会儿</button>' +
        '<button type="button" data-music-inv-answer="rejected" data-invite-id="' + escMusic(view.id) + '">婉拒</button>'
      : '';
    return '<div class="mc-card mc-invite' + (opts.cls ? ' ' + opts.cls : '') + '" data-invite-id="' + escMusic(view.id) + '" data-invite-state="' + escMusic(view.state) + '">' +
      '<button type="button" class="mc-hit" data-music-play="' + escMusic(id || view.trackId) + '"' + ((id || view.trackId) ? '' : ' disabled') + ' aria-label="播放 ' + escMusic(title) + '">' +
        '<span class="mc-ic mc-ic-inv" aria-hidden="true">♫</span>' +
        '<span class="mc-main"><b>' + escMusic(title) + '</b>' + (artist ? '<em>' + escMusic(artist) + '</em>' : '') + '</span>' +
        '<span class="mc-tag">一起听</span>' +
      '</button>' +
      '<div class="mc-state' + (view.state === 'accepted' ? ' live' : '') + '"><i></i><span data-mc-state>' + escMusic(status) + '</span></div>' +
      '<div class="mc-acts"' + (canAnswer ? '' : ' hidden') + '>' + acts + '</div>' +
    '</div>';
  }
  function refreshMusicCards(root) {
    root = root || document;
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll('.mc-invite[data-invite-id]');
    Array.prototype.forEach.call(nodes, function (el) {
      var id = el.getAttribute('data-invite-id');
      var inv = findInvite(id);
      if (!inv) return;
      var state = ['pending', 'accepted', 'later', 'rejected'].indexOf(inv.state) >= 0 ? inv.state : 'pending';
      var view = { id: id, state: state, by: inv.by === 'ta' ? 'ta' : 'me' };
      el.setAttribute('data-invite-state', state);
      var txt = el.querySelector('[data-mc-state]');
      if (txt) txt.textContent = inviteStatus(view);
      var st = el.querySelector('.mc-state');
      if (st) st.classList.toggle('live', state === 'accepted');
      var acts = el.querySelector('.mc-acts');
      if (acts) {
        var canAnswer = view.by === 'ta' && state === 'pending';
        acts.hidden = !canAnswer;
        acts.innerHTML = canAnswer
          ? '<button type="button" data-music-inv-answer="accepted" data-invite-id="' + escMusic(id) + '">答应</button>' +
            '<button type="button" data-music-inv-answer="later" data-invite-id="' + escMusic(id) + '">等会儿</button>' +
            '<button type="button" data-music-inv-answer="rejected" data-invite-id="' + escMusic(id) + '">婉拒</button>'
          : '';
      }
    });
  }
  function ensureMusicReady() {
    if (window.YanioMusic && typeof window.YanioMusic.quickInvite === 'function') return Promise.resolve(true);
    return new Promise(function (resolve) {
      var L = window.YanioLazy;
      if (!L || typeof L.load !== 'function') { resolve(false); return; }
      try {
        Promise.resolve(L.load('music')).then(function () {
          resolve(!!(window.YanioMusic && typeof window.YanioMusic.quickInvite === 'function'));
        }, function () { resolve(false); });
      } catch (e) { resolve(false); }
    });
  }
  function playMusicById(id) {
    if (!id) return;
    if (H && typeof H.appInstalled === 'function' && !H.appInstalled('music')) {
      if (typeof H.toast === 'function') H.toast('「音乐」已卸载，请到应用中心重新下载');
      return;
    }
    function run() {
      var M = window.YanioMusic;
      var fn = M && (typeof M.playFromChat === 'function' ? M.playFromChat : (typeof M.playById === 'function' ? M.playById : null));
      if (fn) {
        var ok = fn.call(M, id);
        if (ok === false && H && typeof H.toast === 'function') H.toast('这首歌已经不在曲库了');
        else {
          miniShown = true;
          miniDismissId = '';
          setTimeout(miniUpdate, 30);
        }
      } else if (H && typeof H.toast === 'function') H.toast('音乐还没准备好，刷新后再试');
    }
    if (window.YanioMusic && (typeof window.YanioMusic.playFromChat === 'function' || typeof window.YanioMusic.playById === 'function')) { run(); return; }
    ensureMusicReady().then(function (ok) { if (ok) run(); else if (H && typeof H.toast === 'function') H.toast('音乐还没准备好，刷新后再试'); });
  }
  function inviteMusic(cid, trackId, cb) {
    ensureMusicReady().then(function (ok) {
      if (!ok) { if (cb) cb({ ok: false, error: '音乐还没准备好，请刷新后再试' }); return; }
      var res;
      try { res = window.YanioMusic.quickInvite(String(cid || ''), String(trackId || '')); } catch (e) { res = { ok: false, error: '邀请失败，请重试' }; }
      if (cb) cb(res || { ok: false, error: '邀请失败，请重试' });
    });
  }
  function answerInvite(inviteId, answer) {
    if (!inviteId) return;
    function run() {
      var M = window.YanioMusic;
      if (M && typeof M.answerInvite === 'function') {
        var res = M.answerInvite(inviteId, answer);
        if (res && res.ok === false && H && typeof H.toast === 'function' && res.error) H.toast(res.error);
        refreshMusicCards(document);
      }
    }
    if (window.YanioMusic && typeof window.YanioMusic.answerInvite === 'function') { run(); return; }
    ensureMusicReady().then(function (ok) { if (ok) run(); });
  }
  function inviteMusicPayload(track, inv) {
    return {
      kind: 'music',
      text: '邀请你一起听《' + String((track && track.title) || '一首歌') + '》',
      music: {
        id: String((track && track.id) || ''),
        title: String((track && track.title) || ''),
        artist: String((track && track.artist) || ''),
        dur: Math.max(0, Number(track && track.dur) || 0),
        invite: 1,
        inviteId: String((inv && inv.id) || ''),
        inviteState: String((inv && inv.state) || 'pending'),
        inviteBy: 'me'
      }
    };
  }
  function songMusicPayload(track) {
    return {
      kind: 'music',
      text: '分享音乐：《' + String((track && track.title) || '一首歌') + '》',
      music: {
        id: String((track && track.id) || ''),
        title: String((track && track.title) || ''),
        artist: String((track && track.artist) || ''),
        dur: Math.max(0, Number(track && track.dur) || 0)
      }
    };
  }

  try {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var miniAct = t.closest('[data-mini-act]');
      if (miniSuppressClick && Date.now() < miniSuppressClick && (miniAct || t.closest('.mc-mini'))) {
        miniSuppressClick = 0;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (miniAct) {
        e.preventDefault();
        e.stopPropagation();
        miniPlayerAction(miniAct.getAttribute('data-mini-act') || '');
        return;
      }
      /* 多选模式让页面自己勾选消息，别把卡片点击当播放 / 应答 */
      if (t.closest('.ymm-selecting')) return;
      var ans = t.closest('[data-music-inv-answer]');
      if (ans) {
        e.preventDefault();
        e.stopPropagation();
        if (ans.disabled) return;
        var card = ans.closest('[data-invite-id]');
        var id = ans.getAttribute('data-invite-id') || (card && card.getAttribute('data-invite-id')) || '';
        answerInvite(id, ans.getAttribute('data-music-inv-answer') || '');
        return;
      }
      var play = t.closest('[data-music-play]');
      if (play) {
        if (play.disabled) return;
        e.preventDefault();
        e.stopPropagation();
        playMusicById(play.getAttribute('data-music-play') || '');
      }
    }, true);
  } catch (e) {}
  try {
    window.addEventListener('yanio:music-invite', function () {
      refreshMusicCards(document);
      var f = document.getElementById('chat-frame');
      if (f && f.contentWindow) {
        try { f.contentWindow.postMessage({ type: 'yanio:music-invite' }, '*'); } catch (e) {}
      }
    });
    window.addEventListener('message', function (e) {
      var d = e && e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'yanio:music-play') playMusicById(String(d.id || ''));
      else if (d.type === 'yanio:music-inv-answer') answerInvite(String(d.inviteId || d.id || ''), String(d.answer || d.v || ''));
      else if (d.type === 'yanio:music-open') {
        if (H && typeof H.openApp === 'function') H.openApp('music');
      }
    });
  } catch (e) {}

  /* ---------------- 礼物卡片详情 / 媒体补全 ----------------
     7 个聊天框的礼物卡都带 data-ygift（encodeURIComponent(JSON)），点击统一在主页弹详情；
     手作礼物配图在聊天消息里存 mref，这里补上异步加载。 */
  function giftCardAttr(g) {
    g = g || {};
    const out = {
      name: String(g.name || '').trim().slice(0, 40),
      emoji: String(g.emoji || '🎁').trim().slice(0, 8),
      fen: Math.max(0, Math.round(Number(g.fen) || 0)),
      cat: String(g.cat || '').trim().slice(0, 20),
      wish: String(g.wish || '').trim().slice(0, 120),
      note: String(g.note || '').trim().slice(0, 160)
    };
    const img = typeof g.img === 'string' ? g.img : '';
    if (/^mref:/i.test(img)) out.img = img;
    else if (/^data:image\//i.test(img) && img.length <= 20000) out.img = img;
    try { return encodeURIComponent(JSON.stringify(out)); } catch (e) { return ''; }
  }
  function giftCardImgSrc(ref) {
    const s = String(ref || '');
    if (!s) return '';
    if (s.indexOf('mref:') !== 0) return /^data:image\//i.test(s) ? s : '';
    try {
      const M = window.Y && Y.store && Y.store.media;
      return (M && M.src && M.src(s)) || '';
    } catch (e) { return ''; }
  }
  function hydrateGiftImgs(root) {
    const scope = root || document;
    if (!scope || !scope.querySelectorAll) return;
    Array.prototype.forEach.call(scope.querySelectorAll('img[data-gift-mref]'), function (img) {
      const ref = img.getAttribute('data-gift-mref') || '';
      if (!ref) return;
      const direct = giftCardImgSrc(ref);
      if (direct) { if (img.getAttribute('src') !== direct) img.src = direct; return; }
      try {
        const M = window.Y && Y.store && Y.store.media;
        const name = M && M.nameFrom ? M.nameFrom(ref) : ref.slice(5);
        if (M && M.getRaw) M.getRaw(name).then(function (v) {
          if (!v || !img.isConnected) return;
          let url = '';
          if (typeof v === 'string') url = v;
          else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
          if (url) img.src = url;
        }, function () {});
      } catch (e) {}
    });
  }
  let giftDetailEl = null;
  function closeGiftDetail() {
    if (giftDetailEl && giftDetailEl.parentNode) giftDetailEl.parentNode.removeChild(giftDetailEl);
    giftDetailEl = null;
  }
  function openGiftDetail(g) {
    if (!g || typeof g !== 'object') return;
    closeGiftDetail();
    const name = String(g.name || '').trim() || '一份礼物';
    const emoji = String(g.emoji || '🎁').trim() || '🎁';
    const fen = Math.max(0, Math.round(Number(g.fen) || 0));
    const price = fen > 0 ? ('¥' + (fen / 100).toFixed(2)) : '免费';
    const imgRef = typeof g.img === 'string' && /^(?:mref:|data:image\/)/i.test(g.img) ? g.img : '';
    const wrap = document.createElement('div');
    wrap.className = 'ygift-layer';
    wrap.innerHTML =
      '<div class="ygift-mask" data-ygift-close></div>' +
      '<div class="ygift-box" role="dialog" aria-modal="true" aria-label="礼物详情">' +
        '<button type="button" class="ygift-x" data-ygift-close aria-label="关闭">×</button>' +
        '<span class="ygift-art"></span>' +
        '<b class="ygift-name"></b>' +
        '<div class="ygift-meta"><em class="ygift-price"></em><span class="ygift-cat"></span></div>' +
        '<p class="ygift-wish"></p>' +
        '<p class="ygift-note"></p>' +
        '<button type="button" class="ygift-ok" data-ygift-close>了解了</button>' +
      '</div>';
    const art = wrap.querySelector('.ygift-art');
    if (imgRef) {
      const img = document.createElement('img');
      const direct = giftCardImgSrc(imgRef);
      if (direct) img.src = direct;
      if (imgRef.indexOf('mref:') === 0) img.setAttribute('data-gift-mref', imgRef);
      img.alt = '';
      art.appendChild(img);
    } else {
      art.textContent = emoji;
    }
    wrap.querySelector('.ygift-name').textContent = name;
    wrap.querySelector('.ygift-price').textContent = price;
    const cat = wrap.querySelector('.ygift-cat');
    if (g.cat) cat.textContent = '# ' + String(g.cat); else cat.hidden = true;
    const wish = wrap.querySelector('.ygift-wish');
    if (g.wish) wish.textContent = '“' + String(g.wish) + '”'; else wish.hidden = true;
    const note = wrap.querySelector('.ygift-note');
    const nt = String(g.note || '').trim();
    if (nt && nt !== g.wish) { note.textContent = '留言：' + nt; } else note.hidden = true;
    wrap.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ygift-close]')) { e.preventDefault(); closeGiftDetail(); }
    });
    document.body.appendChild(wrap);
    giftDetailEl = wrap;
    hydrateGiftImgs(wrap);
  }
  document.addEventListener('click', function (e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-ygift]') : null;
    if (!el) return;
    let g = null;
    try { g = JSON.parse(decodeURIComponent(el.getAttribute('data-ygift') || '')); } catch (err) { g = null; }
    if (!g) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openGiftDetail(g);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e && e.key === 'Escape' && giftDetailEl) { e.preventDefault(); closeGiftDetail(); }
  });
  window.addEventListener('message', function (e) {
    const d = e && e.data;
    if (!d || typeof d !== 'object' || d.type !== 'yanio:gift-detail') return;
    openGiftDetail(d.gift);
  });
  ['yanio-media-loaded', 'yanio-media-updated', 'yanio-media-ready'].forEach(function (ev) {
    window.addEventListener(ev, function () { hydrateGiftImgs(document); });
  });
  setTimeout(function () { hydrateGiftImgs(document); }, 900);
  if (H) H.hydrateGiftImgs = hydrateGiftImgs;
  window.YanioGiftCard = { attr: giftCardAttr, open: openGiftDetail, hydrate: hydrateGiftImgs, imgSrc: giftCardImgSrc };

  /* ---------------- 聊天页悬浮音乐小框 ----------------
     7 个聊天页 / 主聊天里播放歌曲时不离开聊天，底部浮一个小播放框：
     封面 + 歌名歌手 + 上一首 / 播放暂停 / 下一首 / 收起 + 进度；点主区进音乐页播放页。
     支持整条拖动并记住位置；收起只隐藏小框，不暂停音乐。 */
  var miniEl = null, miniShown = false, miniDismissId = '', miniLastId = '', miniTimer = 0, miniWasPlaying = false;
  var MINI_POS_KEY = 'yanio.mcmini.pos';
  var miniPos = null, miniDrag = null, miniSuppressClick = 0;
  function miniSvg(kind) {
    if (kind === 'prev') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 6v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M17.6 6.4v11.2L9.7 12z"/></svg>';
    if (kind === 'next') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.8 6v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6.4 6.4v11.2L14.3 12z"/></svg>';
    if (kind === 'pause') return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="6" width="3.4" height="12" rx="1.1"/><rect x="13.6" y="6" width="3.4" height="12" rx="1.1"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.8v12.4L18.6 12z"/></svg>';
  }
  function miniLoadPos() {
    if (miniPos) return miniPos;
    var p = null;
    try {
      p = (Y.store && typeof Y.store.load === 'function')
        ? Y.store.load(MINI_POS_KEY, null)
        : JSON.parse(localStorage.getItem(MINI_POS_KEY) || 'null');
    } catch (e) { p = null; }
    if (p && isFinite(Number(p.x)) && isFinite(Number(p.y))) miniPos = { x: Number(p.x), y: Number(p.y) };
    return miniPos;
  }
  function miniSavePos() {
    if (!miniPos) return;
    var v = { x: Math.round(miniPos.x), y: Math.round(miniPos.y) };
    try {
      if (Y.store && typeof Y.store.saveRaw === 'function') Y.store.saveRaw(MINI_POS_KEY, v);
      else localStorage.setItem(MINI_POS_KEY, JSON.stringify(v));
    } catch (e) {}
  }
  function miniClampPos(el, x, y) {
    var vw = Number(window.innerWidth) || (document.documentElement && document.documentElement.clientWidth) || 360;
    var vh = Number(window.innerHeight) || (document.documentElement && document.documentElement.clientHeight) || 640;
    var w = (el && el.offsetWidth) || 320;
    var h = (el && el.offsetHeight) || 56;
    var pad = 8;
    var maxX = Math.max(pad, vw - w - pad);
    var maxY = Math.max(pad, vh - h - pad);
    return {
      x: Math.max(pad, Math.min(maxX, Number(x) || 0)),
      y: Math.max(pad, Math.min(maxY, Number(y) || 0))
    };
  }
  function miniApplyPos(el) {
    if (!el) return;
    var p = miniLoadPos();
    if (!p) {
      el.classList.remove('is-moved');
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.transform = '';
      el.style.animation = '';
      return;
    }
    var c = miniClampPos(el, p.x, p.y);
    el.classList.add('is-moved');
    el.style.left = Math.round(c.x) + 'px';
    el.style.top = Math.round(c.y) + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.transform = 'none';
    el.style.animation = 'none';
  }
  function miniDragBind(el) {
    if (!el || el.__mcDragBound) return;
    el.__mcDragBound = true;
    if (window.PointerEvent) {
      el.addEventListener('pointerdown', function (e) {
        if (e.isPrimary === false) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        miniDragStart(e.clientX, e.clientY, 'pointer', e.pointerId);
        if (miniDrag && miniDrag.pointerId != null) {
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
        }
      }, false);
      return;
    }
    el.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      var t = e.touches[0];
      if (!t) return;
      miniDragStart(t.clientX, t.clientY, 'touch', t.identifier);
    }, { passive: true });
    el.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      miniDragStart(e.clientX, e.clientY, 'mouse', null);
    }, false);
  }
  function miniDragStart(x, y, mode, id) {
    if (!miniEl || miniEl.hidden) return;
    if (miniDrag) { miniDragUnbind(); miniDrag = null; }
    var r = miniEl.getBoundingClientRect();
    miniDrag = {
      sx: x, sy: y, ox: r.left, oy: r.top, moved: false,
      mode: mode, pointerId: mode === 'pointer' ? id : null,
      touchId: mode === 'touch' ? id : null
    };
    if (mode === 'pointer') {
      window.addEventListener('pointermove', miniOnPointerMove, true);
      window.addEventListener('pointerup', miniOnPointerEnd, true);
      window.addEventListener('pointercancel', miniOnPointerEnd, true);
    } else if (mode === 'touch') {
      window.addEventListener('touchmove', miniOnTouchMove, { passive: false, capture: true });
      window.addEventListener('touchend', miniOnTouchEnd, true);
      window.addEventListener('touchcancel', miniOnTouchEnd, true);
    } else {
      window.addEventListener('mousemove', miniOnMouseMove, true);
      window.addEventListener('mouseup', miniOnMouseEnd, true);
    }
    window.addEventListener('blur', miniDragAbort);
  }
  function miniDragUnbind() {
    window.removeEventListener('pointermove', miniOnPointerMove, true);
    window.removeEventListener('pointerup', miniOnPointerEnd, true);
    window.removeEventListener('pointercancel', miniOnPointerEnd, true);
    window.removeEventListener('touchmove', miniOnTouchMove, true);
    window.removeEventListener('touchend', miniOnTouchEnd, true);
    window.removeEventListener('touchcancel', miniOnTouchEnd, true);
    window.removeEventListener('mousemove', miniOnMouseMove, true);
    window.removeEventListener('mouseup', miniOnMouseEnd, true);
    window.removeEventListener('blur', miniDragAbort);
  }
  function miniFindTouch(list, id) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].identifier === id) return list[i];
    }
    return null;
  }
  function miniOnPointerMove(e) {
    if (!miniDrag || miniDrag.mode !== 'pointer') return;
    if (miniDrag.pointerId != null && e.pointerId !== miniDrag.pointerId) return;
    miniDragMove(e.clientX, e.clientY, e);
  }
  function miniOnPointerEnd(e) {
    if (!miniDrag || miniDrag.mode !== 'pointer') return;
    if (miniDrag.pointerId != null && e.pointerId !== miniDrag.pointerId) return;
    miniDragEnd(e);
  }
  function miniOnTouchMove(e) {
    if (!miniDrag || miniDrag.mode !== 'touch') return;
    var t = miniFindTouch(e.touches, miniDrag.touchId);
    if (!t) return;
    miniDragMove(t.clientX, t.clientY, e);
  }
  function miniOnTouchEnd(e) {
    if (!miniDrag || miniDrag.mode !== 'touch') return;
    if (e.type === 'touchend' && e.touches && miniFindTouch(e.touches, miniDrag.touchId)) return;
    miniDragEnd(e);
  }
  function miniOnMouseMove(e) {
    if (!miniDrag || miniDrag.mode !== 'mouse') return;
    miniDragMove(e.clientX, e.clientY, e);
  }
  function miniOnMouseEnd(e) {
    if (!miniDrag || miniDrag.mode !== 'mouse') return;
    miniDragEnd(e);
  }
  function miniDragMove(x, y, e) {
    if (!miniDrag || !miniEl) return;
    var dx = x - miniDrag.sx, dy = y - miniDrag.sy;
    if (!miniDrag.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 6) return;
      miniDrag.moved = true;
      miniEl.classList.add('is-dragging');
      miniEl.classList.add('is-moved');
      miniEl.style.left = Math.round(miniDrag.ox) + 'px';
      miniEl.style.top = Math.round(miniDrag.oy) + 'px';
      miniEl.style.right = 'auto';
      miniEl.style.bottom = 'auto';
      miniEl.style.transform = 'none';
      miniEl.style.animation = 'none';
    }
    if (e && e.cancelable && typeof e.preventDefault === 'function') e.preventDefault();
    var c = miniClampPos(miniEl, miniDrag.ox + dx, miniDrag.oy + dy);
    miniPos = { x: c.x, y: c.y };
    miniEl.style.left = Math.round(c.x) + 'px';
    miniEl.style.top = Math.round(c.y) + 'px';
  }
  function miniDragEnd(e) {
    if (!miniDrag) return;
    var d = miniDrag;
    miniDrag = null;
    miniDragUnbind();
    if (d.pointerId != null && miniEl) {
      try { miniEl.releasePointerCapture(d.pointerId); } catch (err) {}
    }
    if (miniEl) miniEl.classList.remove('is-dragging');
    if (d.moved) {
      miniSavePos();
      miniSuppressClick = Date.now() + 500;
      if (e && e.cancelable && typeof e.preventDefault === 'function') e.preventDefault();
    }
  }
  function miniDragAbort() {
    if (!miniDrag) return;
    miniDragEnd(null);
  }
  function miniReflow() {
    if (miniEl && !miniEl.hidden && miniLoadPos()) miniApplyPos(miniEl);
  }
  function ensureMini() {
    if (miniEl && miniEl.isConnected) return miniEl;
    if (!document.body) return null;
    miniEl = document.createElement('div');
    miniEl.className = 'mc-mini';
    miniEl.hidden = true;
    miniEl.setAttribute('role', 'region');
    miniEl.setAttribute('aria-label', '悬浮音乐播放器');
    miniEl.innerHTML =
      '<button type="button" class="mc-mini-hit" data-mini-act="open" aria-label="打开音乐播放页">' +
        '<span class="mc-mini-cov" data-mini-cov aria-hidden="true">♪</span>' +
        '<span class="mc-mini-txt"><b data-mini-title>—</b><em data-mini-artist></em></span>' +
      '</button>' +
      '<div class="mc-mini-ctrls">' +
        '<button type="button" class="mc-mini-btn" data-mini-act="prev" aria-label="上一首">' + miniSvg('prev') + '</button>' +
        '<button type="button" class="mc-mini-btn mc-mini-toggle" data-mini-act="toggle" aria-label="播放或暂停"><span data-mini-icon>' + miniSvg('play') + '</span></button>' +
        '<button type="button" class="mc-mini-btn" data-mini-act="next" aria-label="下一首">' + miniSvg('next') + '</button>' +
        '<button type="button" class="mc-mini-x" data-mini-act="close" aria-label="收起悬浮框（音乐继续播放）">×</button>' +
      '</div>' +
      '<span class="mc-mini-prog"><i data-mini-fill></i></span>';
    miniEl.addEventListener('click', function (e) {
      if (miniSuppressClick && Date.now() < miniSuppressClick) {
        miniSuppressClick = 0;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    miniDragBind(miniEl);
    document.body.appendChild(miniEl);
    return miniEl;
  }
  function miniChatVisible() {
    try {
      var vc = document.getElementById('view-chat');
      if (vc && !vc.hidden) {
        var vr = vc.getBoundingClientRect();
        if (vr.width > 10 && vr.height > 10) return true;
      }
      var cur = String((H && H.current) || '');
      if (!cur) return false;
      if (cur === 'music') {
        var muApp = document.querySelector('.mu-app[data-tab="dm"]');
        var muInp = muApp && muApp.querySelector('#mu-dm-input');
        if (!muInp) return false;
        var mr = muInp.getBoundingClientRect();
        return mr.width > 10 && mr.height > 10;
      }
      var sel = cur === 'sms' ? '.sms-app'
        : cur === 'qchat' ? '.qc-app'
        : cur === 'vchat' ? '.vc-app'
        : cur === 'tchat' ? '.tc-app'
        : cur === 'moments' ? '.x-dm-form'
        : '';
      if (!sel) return false;
      var el = document.querySelector(sel);
      if (!el) return false;
      var r = el.getBoundingClientRect();
      return r.width > 10 && r.height > 10;
    } catch (e) { return false; }
  }
  function miniUpdate() {
    if (!document.body || document.hidden) return;
    var M = window.YanioMusic;
    var st = null;
    try { st = (M && typeof M.state === 'function') ? M.state() : null; } catch (e) { st = null; }
    if (!st || !st.ready || !st.id) {
      if (miniEl) miniEl.hidden = true;
      return;
    }
    if (st.playing || st.loading) miniShown = true;
    /* 收起只隐藏并记住 dismiss；之后暂停再续播同一首或切换下一首时自动恢复悬浮小框 */
    if (st.playing && !miniWasPlaying && miniDismissId && miniDismissId === st.id) miniDismissId = '';
    miniWasPlaying = !!st.playing;
    if (st.id !== miniLastId) {
      if (miniDismissId && miniDismissId !== st.id) miniDismissId = '';
      miniLastId = st.id;
    }
    if (miniDismissId === st.id || !miniShown || !miniChatVisible()) {
      if (miniEl) miniEl.hidden = true;
      return;
    }
    var el = ensureMini();
    if (!el) return;
    var wasHidden = el.hidden;
    el.hidden = false;
    if (wasHidden) miniApplyPos(el);
    var titleEl = el.querySelector('[data-mini-title]');
    var artistEl = el.querySelector('[data-mini-artist]');
    if (titleEl) titleEl.textContent = st.title || '正在播放';
    if (artistEl) artistEl.textContent = st.artist || '未知歌手';
    var cov = el.querySelector('[data-mini-cov]');
    if (cov) {
      var cover = String(st.cover || '');
      var okCover = /^(data:image\/|https?:\/\/|blob:)/i.test(cover);
      var curSrc = cov.getAttribute('data-cover-src') || '';
      if (okCover) {
        if (curSrc !== cover) {
          cov.innerHTML = '<img src="' + escMusic(cover) + '" alt="" referrerpolicy="no-referrer">';
          cov.setAttribute('data-cover-src', cover);
        }
      } else if (curSrc !== '') {
        cov.textContent = '♪';
        cov.setAttribute('data-cover-src', '');
      }
    }
    var ico = el.querySelector('[data-mini-icon]');
    if (ico) ico.innerHTML = miniSvg(st.playing ? 'pause' : 'play');
    var fill = el.querySelector('[data-mini-fill]');
    if (fill) {
      var dur = Number(st.dur) || 0, cur = Number(st.cur) || 0;
      fill.style.width = (dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0).toFixed(1) + '%';
    }
    el.classList.toggle('is-paused', !st.playing);
    el.setAttribute('data-track-id', st.id || '');
  }
  function miniPlayerAction(act) {
    var M = window.YanioMusic;
    if (!M) return;
    if (act === 'open') {
      if (typeof M.openPlayer === 'function') M.openPlayer();
      else if (H && typeof H.openApp === 'function') H.openApp('music');
      return;
    }
    if (act === 'prev') { if (typeof M.prev === 'function') M.prev(); setTimeout(miniUpdate, 30); return; }
    if (act === 'next') { if (typeof M.next === 'function') M.next(); setTimeout(miniUpdate, 30); return; }
    if (act === 'toggle') { if (typeof M.toggle === 'function') M.toggle(); setTimeout(miniUpdate, 30); return; }
    if (act === 'close') {
      var st = null;
      try { st = (typeof M.state === 'function') ? M.state() : null; } catch (e) {}
      if (st && st.id) miniDismissId = st.id;
      if (miniEl) miniEl.hidden = true;
      /* 收起只隐藏悬浮小框，不暂停音乐 */
    }
  }
  try {
    window.addEventListener('yanio:music', function () { miniUpdate(); });
    window.addEventListener('yanio:panel-close', function () { miniUpdate(); });
    window.addEventListener('resize', function () { miniReflow(); });
    window.addEventListener('orientationchange', function () { setTimeout(miniReflow, 180); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { miniReflow(); miniUpdate(); } });
    if (!miniTimer) miniTimer = setInterval(miniUpdate, 1000);
    setTimeout(miniUpdate, 700);
  } catch (e) {}

  if (H) {
    H.chatBox = {
      LABEL: clone(BOX_LABEL),
      deliver: deliver,
      deliverAny: deliverAny,
      resolveImg: resolveImg,
      music: {
        inviteView: inviteView,
        inviteStatus: inviteStatus,
        cardHtml: musicCardHtml,
        refreshCards: refreshMusicCards,
        playById: playMusicById,
        invite: inviteMusic,
        answerInvite: answerInvite,
        invitePayload: inviteMusicPayload,
        songPayload: songMusicPayload,
        ensureReady: ensureMusicReady
      }
    };
  }
})();
