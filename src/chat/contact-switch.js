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
    if (items.length <= 1) return;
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
    btn.hidden = items.length <= 1;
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
  setTimeout(ensureBtn, 0);
  setTimeout(ensureBtn, 320);
})();
