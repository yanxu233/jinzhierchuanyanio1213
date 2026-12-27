/* yanio · 跨聊天框投递
   把一条消息 / 雪迹图片投到 6 个聊天框之一：
   聊天（yanio.chat.v1）、短信 / 动态私信（S.sms）、qchat（yanio.qchat.v1）、
   VChat（yanio.vchat.v1）、音乐私信（yanio.music.v1）。
   只做落库，不做权限判断；调用方先查 YanioChatPerm。 */
(function () {
  const H = window.Home;
  const Y = window.Y || {};
  const BOX_LABEL = {
    chat: '聊天', sms: '短信', dm: '动态私信',
    qchat: 'qchat', vchat: 'VChat', music: '音乐私信'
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
    th.msgs.push(m);
    if (th.msgs.length > 240) th.msgs.splice(0, th.msgs.length - 240);
    th.updatedAt = Math.max(Number(th.updatedAt) || 0, at);
    /* 跨页转发会把我说过的话以 TA 名义复制进 qchat（带 fwd 来源）；
       那是自己刚发的内容回显，不算新收到的未读，避免列表出现「自己的话 + 未读」 */
    if (m.from === 'ta' && !item.silent && !item.fwd) th.unread = Math.min(999, (Number(th.unread) || 0) + 1);
    doc.v = doc.v || 1;
    return writeJSON('yanio.qchat.v1', doc);
  }

  function deliverVchat(cid, item) {
    const doc = readJSON('yanio.vchat.v1', null);
    const out = (doc && typeof doc === 'object') ? doc : {};
    if (!out.v) out.v = 1;
    if (!out.chats || typeof out.chats !== 'object') out.chats = {};
    if (!Array.isArray(out.chats[cid])) out.chats[cid] = [];
    if (!out.unread || typeof out.unread !== 'object') out.unread = {};
    const at = Number(item.at) || Date.now();
    let imgSrc = item.img ? resolveImg(item.img) : '';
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
    out.chats[cid].push(m);
    if (out.chats[cid].length > 400) out.chats[cid].splice(0, out.chats[cid].length - 400);
    if (m.from === 'them' && !item.silent && !item.fwd) out.unread[cid] = (Number(out.unread[cid]) || 0) + 1;
    return writeJSON('yanio.vchat.v1', out);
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
    let imgSrc = item.img ? resolveImg(item.img) : '';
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
    th.messages.push(m);
    if (th.messages.length > 200) th.messages = th.messages.slice(-200);
    th.lastAt = Math.max(Number(th.lastAt) || 0, at);
    if (m.from === 'ta' && !item.silent && !item.fwd) th.unread = Math.min(99, (Number(th.unread) || 0) + 1);
    return writeJSON('yanio.music.v1', out);
  }

  /* payload: { text, img, caption, fwd, snow, at }；opts: { from:'ta'|'me', silent } */
  function deliver(box, cid, payload, opts) {
    const id = String(cid || activeCidSafe() || 'ta');
    const p = payload || {};
    opts = opts || {};
    const item = {
      from: opts.from === 'me' ? 'me' : 'ta',
      text: p.text != null ? String(p.text) : '',
      img: p.img != null ? String(p.img) : (p.src != null ? String(p.src) : ''),
      caption: p.caption != null ? String(p.caption) : (p.text != null ? String(p.text) : ''),
      fwd: p.fwd != null ? String(p.fwd) : (opts.fwd != null ? String(opts.fwd) : ''),
      snow: p.snow != null ? !!p.snow : !!opts.snow,
      at: Number(p.at) || Date.now(),
      silent: !!opts.silent,
      extra: p.extra
    };
    if (box === 'chat') return deliverChat(id, item);
    if (box === 'sms' || box === 'dm') return deliverThread(box, id, item);
    if (box === 'qchat') return deliverQchat(id, item);
    if (box === 'vchat') return deliverVchat(id, item);
    if (box === 'music') return deliverMusic(id, item);
    return false;
  }

  function deliverAny(boxes, cid, payload, opts) {
    const sent = [];
    (Array.isArray(boxes) ? boxes : []).forEach(function (b) {
      if (deliver(b, cid, payload, opts)) sent.push(b);
    });
    return sent;
  }

  if (H) {
    H.chatBox = {
      LABEL: clone(BOX_LABEL),
      deliver: deliver,
      deliverAny: deliverAny,
      resolveImg: resolveImg
    };
  }
})();
