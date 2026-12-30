/* yanio · 聊天顶栏：多联系人切换按钮 */
(function () {
  "use strict";
  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);
  if (POV || window.YANIO_PREVIEW) return;
  var C = window.Y && Y.contacts;
  if (!C) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function list() {
    try {
      var arr = C.list() || [];
      if (C.accountOn) arr = arr.filter(function (c) { return c && c.id && C.accountOn(c.id, 'chat'); });
      return arr;
    } catch (e) { return []; }
  }
  function curId() { try { return C.activeId(); } catch (e) { return ''; } }
  function unreadOf(id) {
    try { return Math.max(0, Math.floor(Number(C.unreadChat && C.unreadChat(id)) || 0)); } catch (e) { return 0; }
  }
  function markSeen(id) {
    try { if (id && C.markRead) C.markRead('chat', id, Date.now()); } catch (e) {}
  }

  function closeMenu() {
    var m = document.getElementById('peerSwitchMenu');
    if (m) m.remove();
  }
  function openMenu(anchor) {
    closeMenu();
    var items = list();
    var cur0 = curId();
    var other = items.filter(function (c) { return c.id !== cur0; }).length;
    if (other === 0) return;
    /* 当前正在看这位联系人的聊天：先把 TA 的未读收掉，菜单里只给其他联系人显示未读条数 */
    markSeen(curId());
    var menu = document.createElement('div');
    menu.id = 'peerSwitchMenu';
    menu.className = 'peer-switch-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = items.map(function (c) {
      var nm = C.name(c.id, 'chat');
      var on = c.id === curId();
      var n = on ? 0 : unreadOf(c.id);
      return '<button type="button" role="menuitem" data-pc-switch="' + esc(c.id) + '"' + (on ? ' class="on"' : '') + '>' +
        '<span class="pc-name">' + esc(nm) + '</span>' +
        '<span class="pc-right">' +
          (n > 0 ? '<b class="pc-unread">' + (n > 99 ? '99+' : String(n)) + '</b>' : '') +
          (on ? '<i>✓</i>' : '') +
        '</span></button>';
    }).join('');
    document.body.appendChild(menu);
    var r = anchor.getBoundingClientRect();
    var w = menu.offsetWidth || 160;
    var h = menu.offsetHeight || 120;
    var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    var top = r.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pc-switch]');
      if (!b) return;
      var id = b.dataset.pcSwitch;
      closeMenu();
      if (id && id !== curId()) {
        try { C.switchTo(id); } catch (err) {}
        markSeen(id);
      }
    });
  }

  function chatOn(cid) {
    try { return typeof C.accountOn !== 'function' ? true : !!C.accountOn(cid, 'chat'); } catch (e) { return true; }
  }
  function curBlocked() {
    var id = curId();
    return !!(id && !chatOn(id));
  }
  /* 当前联系人没有开通聊天账号：盖一层提示并收起输入栏，避免往停用账号发消息 */
  function syncAccountGate() {
    var app = document.getElementById('app') || document.body;
    var gate = document.getElementById('chatAccountGate');
    var blocked = curBlocked();
    document.body.classList.toggle('chat-account-blocked', blocked);
    if (!blocked) { if (gate) gate.remove(); return; }
    var cid = curId();
    var name = '';
    try { name = C.name(cid, 'chat') || C.name(cid, 'sms') || ''; } catch (e) {}
    if (!name) name = '联系人';
    if (!gate) {
      gate = document.createElement('div');
      gate.id = 'chatAccountGate';
      gate.className = 'chat-account-gate';
      gate.setAttribute('role', 'dialog');
      gate.setAttribute('aria-modal', 'true');
      gate.innerHTML = '<div class="cag-card"><b id="cagTitle"></b><span>这个联系人没有开通聊天账号，当前聊天内容已清空，也不会在这里收发消息。</span><button type="button" class="cag-btn">去联系人里开启</button></div>';
      (app || document.body).appendChild(gate);
      gate.querySelector('.cag-btn').addEventListener('click', function () {
        try {
          var top = window.top || window;
          if (top.YanioShell && typeof top.YanioShell.home === 'function') top.YanioShell.home();
          if (top.Home) {
            if (typeof top.Home.openContactsHub === 'function') top.Home.openContactsHub(cid);
            else if (typeof top.Home.openApp === 'function') top.Home.openApp('contacts');
          }
        } catch (e) {}
      });
    }
    var title = document.getElementById('cagTitle');
    if (title) title.textContent = '「' + name + '」没有开通聊天账号';
  }
  function ensureBtn() {
    var btn = document.getElementById('peerSwitchBtn');
    if (!btn) {
      var peer = document.querySelector('.topbar .peer');
      if (!peer) return;
      btn = document.createElement('button');
      btn.id = 'peerSwitchBtn';
      btn.className = 'peer-switch';
      btn.type = 'button';
      btn.setAttribute('aria-label', '切换联系人');
      btn.title = '切换联系人';
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5 15.5 12 9 18.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      peer.appendChild(btn);
    }
    var items = list();
    var cur = curId();
    var otherCount = items.filter(function (c) { return c.id !== cur; }).length;
    btn.hidden = otherCount === 0;
    syncAccountGate();
    if (btn.dataset.bound !== '1') {
      btn.dataset.bound = '1';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (document.getElementById('peerSwitchMenu')) closeMenu();
        else openMenu(btn);
      });
    }
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest && (e.target.closest('#peerSwitchMenu') || e.target.closest('#peerSwitchBtn'))) return;
    closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMenu();
  });
  window.addEventListener('yanio:contacts-changed', ensureBtn);
  window.addEventListener('yanio:contact-switched', function () { closeMenu(); ensureBtn(); });
  window.addEventListener('storage', function (e) { if (!e || e.key === 'yanio.contacts.v1' || e.key === 'yanio.chat.v1') ensureBtn(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) ensureBtn(); });
  setTimeout(ensureBtn, 0);
  setTimeout(ensureBtn, 320);
  setTimeout(ensureBtn, 1200);
})();
