/* yanio · 桌面：未读角标
   聊天 / 动态 / 短信 在桌面图标右上角显示未读数字（0 时收起）。
   - 聊天读 yanio.chat.v1：TA 发来（from:ta）且不是手机代发（viaPhone）的算未读；
   - 短信读桌面同源 S.sms 的 sms-<id> 会话：from:them 且非 viaPhone / fwd；
   - 动态的未读交给 moments.js（通知 + 私信 + 联系人新发动态）。
   已读位置只记 UI：yanio.x.ui.v1 的 chatReadAt / smsReadAt / postsReadAt（不动业务数据）。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;

  const UI_KEY = 'yanio.x.ui.v1';

  function readUI() {
    try {
      const o = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function writeUI(o) {
    try { localStorage.setItem(UI_KEY, JSON.stringify(o)); } catch (e) {}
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

  /* ---------------- 聊天 ----------------
     多联系人时每个聊天档案可能有 1~2MB：按联系人缓存「解析后的来信时间」，
     只有该联系人的原始串真的变了才重新 JSON.parse，避免每次消息 / 草稿保存把全部档案重解析一遍。 */
  const chatTimesCache = new Map();
  function activeChatId() {
    try { const C = window.Y && Y.contacts; if (C && C.activeId) return String(C.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function chatRawFor(id) {
    const key = String(id || 'ta') === activeChatId() ? 'yanio.chat.v1' : 'yanio.chat.v1.archive.' + id;
    try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function chatTimesFor(id, raw) {
    const cid = String(id || 'ta');
    const hit = chatTimesCache.get(cid);
    if (hit && hit.raw === raw) return hit.times;
    const times = [];
    if (raw) {
      try {
        const d = JSON.parse(raw);
        const msgs = d && Array.isArray(d.messages) ? d.messages : [];
        for (let i = 0; i < msgs.length; i++) {
          const m = msgs[i];
          if (!m || m.from !== 'ta' || m.viaPhone) continue;
          const at = Number(m.at) || 0;
          if (at) times.push(at);
        }
      } catch (e) {}
    }
    chatTimesCache.set(cid, { raw: raw, times: times });
    return times;
  }
  function allChatTimes() {
    const out = [];
    let hadList = false;
    try {
      const C = window.Y && Y.contacts;
      if (C && C.list) {
        const list = C.list() || [];
        if (list.length) {
          hadList = true;
          list.forEach(function (c) {
            if (!c || !c.id) return;
            const t = chatTimesFor(c.id, chatRawFor(c.id));
            for (let i = 0; i < t.length; i++) out.push(t[i]);
          });
        }
      }
    } catch (e) {}
    if (!hadList) {
      const id = activeChatId();
      const t = chatTimesFor(id, chatRawFor(id));
      for (let i = 0; i < t.length; i++) out.push(t[i]);
    }
    return out;
  }
  function maxTime(times) {
    let max = 0;
    for (let i = 0; i < times.length; i++) if (times[i] > max) max = times[i];
    return max;
  }
  function countAfter(times, since) {
    let n = 0;
    for (let i = 0; i < times.length; i++) if (times[i] > since) n++;
    return n;
  }
  function chatLastAt() {
    return maxTime(allChatTimes());
  }
  function chatUnread(since) {
    return countAfter(allChatTimes(), since);
  }

  /* ---------------- 短信 ---------------- */
  function smsThreads() {
    return Array.isArray(H.S && H.S.sms) ? H.S.sms : [];
  }
  function eachSmsIncoming(fn) {
    smsThreads().forEach(function (t) {
      if (!t || String(t.id || '').indexOf('sms-') !== 0 || !Array.isArray(t.msgs)) return;
      t.msgs.forEach(function (m) {
        if (!m || m.from !== 'them' || m.viaPhone || m.fwd) return;
        fn(m, Number(m.at) || 0);
      });
    });
  }
  function smsLastAt() {
    let max = 0;
    eachSmsIncoming(function (m, at) { if (at > max) max = at; });
    return max;
  }
  function smsUnread(since) {
    let n = 0;
    eachSmsIncoming(function (m, at) { if (at > since) n++; });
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
    rec.el.hidden = n === 0;
    rec.el.textContent = n === 0 ? '' : (n > 99 ? '99+' : String(n));
  }

  function refresh() {
    const ui = readUI();
    let dirty = false;
    if (!stamp(ui.chatReadAt)) { ui.chatReadAt = Date.now(); dirty = true; }
    if (!stamp(ui.smsReadAt)) { ui.smsReadAt = Date.now(); dirty = true; }
    if (!stamp(ui.postsReadAt)) { ui.postsReadAt = Date.now(); dirty = true; }

    const chatTimes = allChatTimes();
    /* 正在看就把已读位置推进到最新一条；不整页读 localStorage 也不影响数据 */
    if (chatOnScreen()) {
      const at = maxTime(chatTimes);
      if (at > stamp(ui.chatReadAt)) { ui.chatReadAt = at; dirty = true; }
    }
    if (panelOnScreen('sms')) {
      const at = smsLastAt();
      if (at > stamp(ui.smsReadAt)) { ui.smsReadAt = at; dirty = true; }
    }
    if (dirty) writeUI(ui);

    const chatN = countAfter(chatTimes, stamp(ui.chatReadAt));
    const smsN = smsUnread(stamp(ui.smsReadAt));
    /* 动态的已读由 moments.js 在页面里记；这里只取总数 */
    const momN = Math.max(0, Math.floor(Number(H.momentsUnreadCount && H.momentsUnreadCount()) || 0));
    paint('chat', chatN);
    paint('sms', smsN);
    paint('moments', momN);
    /* 安装为 PWA 时同步系统应用图标角标；浏览器不支持时静默失败 */
    syncAppBadge(chatN + smsN + momN);
  }

  /* 切到后台 / 离开页面的一瞬，把当前正打开的会话水位同步推进：
     否则用户刚读完就切后台，下一轮刷新因 document.hidden 不再推进，
     延迟到达的 storage /  hydrated 事件会把已读消息当成新消息再弹一次通知。 */
  function markOpenRead() {
    const ui = readUI();
    let dirty = false;
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    if (vc && !vc.hidden) {
      const at = chatLastAt();
      if (at > stamp(ui.chatReadAt)) { ui.chatReadAt = at; dirty = true; }
    }
    if (H.current === 'sms' && !((vc && !vc.hidden) || (vp && !vp.hidden))) {
      const at = smsLastAt();
      if (at > stamp(ui.smsReadAt)) { ui.smsReadAt = at; dirty = true; }
    }
    if (dirty) writeUI(ui);
  }

  /* 事件即时刷新：storage 收 iframe 的聊天写入；同名事件收短信 / 私信 / 发圈 / 已读 */
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    if (e.key === 'yanio.chat.v1' || e.key === 'yanio.x.ui.v1' || e.key === 'yanio.glass.home.v1' || e.key === 'yanio.contacts.v1') refresh();
  });
  ['yanio:contact-message', 'yanio:social', 'yanio:contacts-changed', 'yanio:identity', 'yanio:badges']
    .forEach(function (name) {
      window.addEventListener(name, function () { setTimeout(refresh, 30); });
    });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) markOpenRead();
    setTimeout(refresh, 60);
  });
  window.addEventListener('pagehide', markOpenRead);
  window.addEventListener('focus', refresh);

  /* 点图标就先把已读位置推上去：不用等下一轮刷新，进聊天 / 短信时角标立刻消失 */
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
      const ui = readUI();
      ui.chatReadAt = Date.now();
      writeUI(ui);
      refresh();
    },
    markSmsRead: function () {
      const ui = readUI();
      ui.smsReadAt = Date.now();
      writeUI(ui);
      refresh();
    }
  };

  refresh();
  setInterval(refresh, 1200);
})();
