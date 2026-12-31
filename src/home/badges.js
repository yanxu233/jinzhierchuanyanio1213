/* yanio · 桌面：未读角标
   聊天 / 动态 / 短信 在桌面图标右上角显示未读数字（0 时收起）。
   - 聊天按联系人读各自聊天档案：TA 发来（from:ta）且不是手机代发（viaPhone）的算未读；
   - 短信按联系人读 S.sms 的 sms-<id> 会话：from:them 且非 viaPhone / fwd；
   - 动态的未读交给 moments.js（通知 + 私信 + 联系人新发动态）。
   已读位置只记 UI：yanio.x.ui.v1 的 chatReadBy / smsReadBy（按联系人）、
   chatReadAt / smsReadAt（旧全局水位兼容）/ postsReadAt（不动业务数据）。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;

  const UI_KEY = 'yanio.x.ui.v1';
  const HOME_KEY = 'yanio.glass.home.v1';
  const CONTACTS_KEY = 'yanio.contacts.v1';

  function contactsApi() {
    try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; }
  }
  function accountOn(cid, key) {
    const C = contactsApi();
    if (C && typeof C.accountOn === 'function') return !!C.accountOn(cid, key);
    return true;
  }
  /* IndexedDB 内存 shim 提供每键版本号；退回原生模式时用轻量指纹比较原始串。 */
  function storageRev(key) {
    try {
      const S = window.YanioStorage;
      if (S && typeof S.rev === 'function') {
        const r = S.rev(key);
        if (r != null) return r;
      }
    } catch (e) {}
    return null;
  }
  function rawSig(raw) {
    const s = String(raw || '');
    if (!s) return '';
    return s.length + ':' + s.slice(0, 48) + '|' + s.slice(-160);
  }
  function relevantKey(key) {
    if (key == null) return true;
    key = String(key);
    return key === 'yanio.chat.v1' || key.indexOf('yanio.chat.v1.archive.') === 0 ||
      key === UI_KEY || key === HOME_KEY || key === CONTACTS_KEY || key === 'yanio.chat.style.v1' ||
      key === 'yanio.mailbox.v1' || key === 'yanio.vchat.v1' || key === 'yanio.qchat.v1' ||
      key === 'yanio.tchat.v1' || key === 'yanio.music.v1' || key === 'yanio.reading.v1' ||
      key === 'yanio.phone.v1' || key.indexOf('yanio.phone.v1.') === 0 ||
      key.indexOf('yanio.phone.shots.v1.') === 0;
  }
  let writingUI = false;
  let uiCache = { rev: null, sig: '', val: null };
  function readUI() {
    const rev = storageRev(UI_KEY);
    if (uiCache.val && rev != null && uiCache.rev === rev) return Object.assign({}, uiCache.val);
    let raw = '{}';
    try { raw = localStorage.getItem(UI_KEY) || '{}'; } catch (e) { raw = '{}'; }
    const sig = rev == null ? rawSig(raw) : '';
    if (uiCache.val && rev == null && uiCache.sig === sig) return Object.assign({}, uiCache.val);
    let o = null;
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') o = {};
    uiCache = { rev: rev != null ? rev : null, sig: rev == null ? rawSig(raw) : '', val: o };
    return Object.assign({}, o);
  }
  function writeUI(o) {
    let raw;
    try { raw = JSON.stringify(o); } catch (e) { return; }
    writingUI = true;
    try { localStorage.setItem(UI_KEY, raw); } catch (e) { writingUI = false; return; }
    writingUI = false;
    const rev = storageRev(UI_KEY);
    uiCache = { rev: rev != null ? rev : null, sig: rev == null ? rawSig(raw) : '', val: o };
  }
  function stamp(v) {
    const n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /* 聊天 / 查手机是盖在桌面上的 iframe；它们在前面时，面板虽还开着也不算「正在看」 */
  function overlayOpen() {
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    return !!((vc && !vc.hidden) || (vp && !vp.hidden));
  }
  function panelOnScreen(id) {
    if (H.current !== id || document.hidden || overlayOpen()) return false;
    return !!(H.panel && !H.panel.hidden);
  }
  function chatOnScreen() {
    if (document.hidden) return false;
    const v = document.getElementById('view-chat');
    return !!(v && !v.hidden);
  }
  function activeChatId() {
    const C = contactsApi();
    try { if (C && C.activeId) return String(C.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function activeSmsId() {
    const C = contactsApi();
    try {
      if (C && C.contextId) return String(C.contextId('sms') || C.activeId() || 'ta');
      if (C && C.activeId) return String(C.activeId() || 'ta');
    } catch (e) {}
    if (typeof H.contact === 'function') {
      try { const c = H.contact('sms'); if (c && c.id) return String(c.id); } catch (e) {}
    }
    return 'ta';
  }

  /* 正看着哪位联系人的会话，就把那一位的已读水位推到最新来信；不碰其他联系人的未读 */
  function markChatSeen() {
    const C = contactsApi();
    if (!C || typeof C.markRead !== 'function') return;
    try {
      const id = activeChatId();
      const at = C.lastChatAt ? Number(C.lastChatAt(id)) || 0 : 0;
      if (at > (C.readAt ? Number(C.readAt('chat', id)) || 0 : 0)) C.markRead('chat', id, at);
    } catch (e) {}
  }
  function markSmsSeen() {
    const C = contactsApi();
    if (!C || typeof C.markRead !== 'function') return;
    try {
      const id = activeSmsId();
      const at = C.lastSmsAt ? Number(C.lastSmsAt(id)) || 0 : 0;
      if (at > (C.readAt ? Number(C.readAt('sms', id)) || 0 : 0)) C.markRead('sms', id, at);
    } catch (e) {}
  }
  function chatUnread() {
    const C = contactsApi();
    try { if (C && typeof C.unreadChatAll === 'function') return Number(C.unreadChatAll()) || 0; } catch (e) {}
    return 0;
  }
  function smsUnread() {
    const C = contactsApi();
    try { if (C && typeof C.unreadSmsAll === 'function') return Number(C.unreadSmsAll()) || 0; } catch (e) {}
    return 0;
  }
  /* 角标刷新很频繁（每条消息 / 每次已读）：按存储版本号缓存解析结果，内容没变不重复 JSON.parse */
  const docCache = Object.create(null);
  function readDoc(key) {
    const rev = storageRev(key);
    const hit = docCache[key];
    if (hit && rev != null && hit.rev === rev) return hit.val;
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) { raw = ''; }
    if (hit && rev == null && hit.sig === rawSig(raw)) return hit.val;
    let val = null;
    try { val = raw ? JSON.parse(raw) : null; } catch (e) { val = null; }
    docCache[key] = { rev: rev != null ? rev : null, sig: rev == null ? rawSig(raw) : '', val: val };
    return val;
  }
  /* 信箱未读：按联系人分开存，但桌面图标显示所有联系人的未读总和 */
  function mailboxUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.mailbox.v1');
      const by = doc && doc.byContact;
      if (by && typeof by === 'object') {
        Object.keys(by).forEach(function (cid) {
          const b = by[cid];
          (b && Array.isArray(b.letters) ? b.letters : []).forEach(function (l) {
            if (l && l.from === 'contact' && !l.read) n++;
          });
        });
      }
    } catch (e) {}
    return n;
  }

  /* 独立聊天应用未读：读各自数据键，和它们应用内底栏角标保持同一口径 */
  function vchatUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.vchat.v1');
      const un = doc && doc.unread;
      if (un && typeof un === 'object') {
        Object.keys(un).forEach(function (cid) { if (accountOn(cid, 'vchat')) n += Math.max(0, Math.floor(Number(un[cid]) || 0)); });
      }
      if (doc) n += Math.max(0, Math.floor(Number(doc.payUnread) || 0));
    } catch (e) {}
    return n;
  }
  function qchatUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.qchat.v1');
      const th = doc && doc.threads;
      if (th && typeof th === 'object') {
        const C = contactsApi();
        let known = null;
        try {
          if (C && typeof C.list === 'function') {
            known = Object.create(null);
            (C.list() || []).forEach(function (c) { if (c && c.id && accountOn(c.id, 'qchat')) known[String(c.id)] = 1; });
          }
        } catch (e) { known = null; }
        Object.keys(th).forEach(function (cid) {
          if (known && !known[cid]) return;
          const t = th[cid];
          if (t) n += Math.max(0, Math.floor(Number(t.unread) || 0));
        });
      }
    } catch (e) {}
    return n;
  }

  function tchatUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.tchat.v1');
      const chats = doc && doc.chats;
      if (chats && typeof chats === 'object') {
        const C = contactsApi();
        let known = null;
        try {
          if (C && typeof C.list === 'function') {
            known = Object.create(null);
            (C.list() || []).forEach(function (c) { if (c && c.id && accountOn(c.id, 'tchat')) known[String(c.id)] = 1; });
          }
        } catch (e) { known = null; }
        Object.keys(chats).forEach(function (cid) {
          if (known && !known[cid]) return;
          const d = chats[cid];
          if (d) n += Math.max(0, Math.floor(Number(d.unread) || 0));
        });
      }
    } catch (e) {}
    return n;
  }

  function readingUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.reading.v1');
      const books = doc && doc.books;
      if (Array.isArray(books)) {
        books.forEach(function (b) { if (b) n += Math.max(0, Math.floor(Number(b.unread) || 0)); });
      }
    } catch (e) {}
    return n;
  }

  function musicUnread() {
    let n = 0;
    try {
      const doc = readDoc('yanio.music.v1');
      const dms = doc && doc.dms;
      if (dms && typeof dms === 'object') {
        Object.keys(dms).forEach(function (cid) {
          if (!accountOn(cid, 'music')) return;
          const th = dms[cid];
          if (th) n += Math.max(0, Math.floor(Number(th.unread) || 0));
        });
      }
    } catch (e) {}
    return n;
  }

  /* 查手机新内容：当前所有联系人手机里 lastOpen 之后新生成的照片 / 搜索 / 草稿 / 截图 */
  function phoneNewCount() {
    let n = 0;
    const ids = [];
    const C = contactsApi();
    try {
      if (C && typeof C.list === 'function') {
        (C.list() || []).forEach(function (c) { if (c && c.id) ids.push(String(c.id)); });
      }
    } catch (e) {}
    if (!ids.length) ids.push('ta');
    ids.forEach(function (cid) {
      const d = readDoc('yanio.phone.v1.' + cid);
      if (!d) return;
      const lastOpen = Number(d.lastOpen) || 0;
      function isNew(x) { return x && (Number(x.genAt || x.at) || 0) > lastOpen; }
      (Array.isArray(d.photos) ? d.photos : []).forEach(function (x) { if (isNew(x)) n++; });
      (Array.isArray(d.search) ? d.search : []).forEach(function (x) { if (x && x.src !== 'caught' && isNew(x)) n++; });
      (Array.isArray(d.whispers) ? d.whispers : []).forEach(function (x) { if (isNew(x)) n++; });
      const shots = readDoc('yanio.phone.shots.v1.' + cid);
      if (Array.isArray(shots)) shots.forEach(function (x) { if (isNew(x)) n++; });
    });
    return n;
  }

  /* ---------------- 角标 ---------------- */
  const boxes = Object.create(null);
  function badgeBox(app) {
    const old = boxes[app];
    if (old && old.el && old.el.isConnected) return old;
    let el = null, host = null;
    const appEl = document.querySelector('.app[data-app="' + app + '"]');
    if (appEl) {
      host = appEl.querySelector('.app-ic') || appEl;
      el = host.querySelector('.app-badge');
      if (!el) {
        el = document.createElement('b');
        el.className = 'app-badge';
        el.hidden = true;
        host.appendChild(el);
      }
    } else {
      const dockEl = document.querySelector('.dock-app[data-app="' + app + '"]');
      if (dockEl) {
        host = dockEl;
        el = dockEl.querySelector('.app-badge');
        if (!el) {
          el = document.createElement('b');
          el.className = 'app-badge';
          el.hidden = true;
          dockEl.appendChild(el);
        }
      }
    }
    if (!el) return null;
    const rec = { el: el, host: host };
    boxes[app] = rec;
    return rec;
  }
  let lastAppBadge = -1;
  function syncAppBadge(total) {
    total = Math.max(0, Math.floor(Number(total) || 0));
    if (total === lastAppBadge) return;
    lastAppBadge = total;
    try {
      let p = null;
      if (total > 0 && typeof navigator.setAppBadge === 'function') {
        p = navigator.setAppBadge(Math.min(total, 9999));
      } else if (total === 0 && typeof navigator.clearAppBadge === 'function') {
        p = navigator.clearAppBadge();
      }
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }
  function paint(app, n) {
    const rec = badgeBox(app);
    if (!rec) return;
    n = Math.max(0, Math.floor(Number(n) || 0));
    const text = n === 0 ? '' : (n > 99 ? '99+' : String(n));
    if (rec.el.hidden === (n === 0) && rec.el.textContent === text) return;
    rec.el.hidden = n === 0;
    rec.el.textContent = text;
  }

  function refresh() {
    const ui = readUI();
    let dirty = false;
    if (!stamp(ui.chatReadAt)) { ui.chatReadAt = Date.now(); dirty = true; }
    if (!stamp(ui.smsReadAt)) { ui.smsReadAt = Date.now(); dirty = true; }
    if (!stamp(ui.postsReadAt)) { ui.postsReadAt = Date.now(); dirty = true; }
    if (dirty) writeUI(ui);

    /* 正在看就把当前联系人的已读位置推进到最新一条；其他联系人的未读保留 */
    if (chatOnScreen()) markChatSeen();
    if (panelOnScreen('sms')) markSmsSeen();

    const chatN = chatUnread();
    const smsN = smsUnread();
    /* 动态的已读由 moments.js 在页面里记；这里只取总数 */
    const momN = Math.max(0, Math.floor(Number(H.momentsUnreadCount && H.momentsUnreadCount()) || 0));
    const mailN = mailboxUnread();
    const vchatN = vchatUnread();
    const qchatN = qchatUnread();
    const tchatN = tchatUnread();
    const musicN = musicUnread();
    const readingN = readingUnread();
    const phoneN = phoneNewCount();
    paint('chat', chatN);
    paint('sms', smsN);
    paint('moments', momN);
    paint('mailbox', mailN);
    paint('vchat', vchatN);
    paint('qchat', qchatN);
    paint('tchat', tchatN);
    paint('music', musicN);
    paint('reading', readingN);
    paint('phone', phoneN);
    /* 安装为 PWA 时同步系统应用图标角标；浏览器不支持时静默失败 */
    syncAppBadge(chatN + smsN + momN + mailN + vchatN + qchatN + tchatN + musicN + readingN);
  }

  /* 切到后台 / 离开页面的一瞬，把当前正打开的会话水位同步推进：
     否则用户刚读完就切后台，下一轮刷新因 document.hidden 不再推进，
     延迟到达的 storage / hydrated 事件会把已读消息当成新消息再弹一次通知。 */
  function markOpenRead() {
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if (vc && !vc.hidden) markChatSeen();
    if (H.current === 'sms' && !((vc && !vc.hidden) || (vp && !vp.hidden))) markSmsSeen();
  }

  /* 事件即时刷新：本地写入收 yanio-state-write，跨帧收 storage；同名事件收短信 / 私信 / 发圈 / 已读 */
  let refreshTimer = 0;
  function scheduleRefresh(ms) {
    if (refreshTimer) return;
    refreshTimer = setTimeout(function () { refreshTimer = 0; refresh(); }, ms == null ? 30 : ms);
  }
  window.addEventListener('yanio-state-write', function (e) {
    if (writingUI) return;
    const k = e && e.detail ? e.detail.key : null;
    if (relevantKey(k)) scheduleRefresh(20);
  });
  window.addEventListener('storage', function (e) {
    if (!e) return;
    if (relevantKey(e.key)) scheduleRefresh(20);
  });
  ['yanio:contact-message', 'yanio:chatbox-message', 'yanio:social', 'yanio:reading-message', 'yanio:contacts-changed', 'yanio:identity', 'yanio:badges']
    .forEach(function (name) {
      window.addEventListener(name, function () { scheduleRefresh(30); });
    });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) markOpenRead();
    scheduleRefresh(30);
    schedulePoll();
  });
  window.addEventListener('pagehide', markOpenRead);
  window.addEventListener('focus', function () { scheduleRefresh(20); });

  /* 点图标就先把当前联系人的已读位置推上去：不用等下一轮刷新，进聊天 / 短信时角标立刻消失 */
  document.addEventListener('click', function (e) {
    const btn = e.target && e.target.closest && e.target.closest('[data-app]');
    if (!btn) return;
    if (btn.dataset.app === 'chat') setTimeout(function () { H.badges.markChatRead(); }, 30);
    else if (btn.dataset.app === 'sms') setTimeout(function () { H.badges.markSmsRead(); }, 30);
  }, true);

  H.badges = {
    refresh: refresh,
    markOpenRead: markOpenRead,
    markChatRead: function () {
      markChatSeen();
      refresh();
    },
    markSmsRead: function () {
      markSmsSeen();
      refresh();
    }
  };

  let pollTimer = 0;
  function schedulePoll() {
    if (pollTimer) clearTimeout(pollTimer);
    /* 写入 / storage 事件已即时刷新；轮询只兜底，页面隐藏时大幅降频。 */
    const delay = document.hidden ? 30000 : 4000;
    pollTimer = setTimeout(function () {
      pollTimer = 0;
      refresh();
      schedulePoll();
    }, delay);
  }
  refresh();
  schedulePoll();
})();
