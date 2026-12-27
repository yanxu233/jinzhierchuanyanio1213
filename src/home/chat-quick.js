/* yanio · 聊天页快捷入口（音乐 / 雪迹 / 问心 / 触碰 / 礼物）
   - 从聊天 / qchat / VChat 的加号面板点开：直接进入对应应用的完整功能页（所有功能照常可用）
   - 记住来源聊天框与联系人；退出应用后自动回到原来的聊天窗口（联系人保持一致）
   - 桌面入口仍按原方式全屏打开，不受影响
   - 聊天 iframe 通过 postMessage 调起：{ type:'yanio:chat-quick', tool, cid } / { type:'yanio:open-gift', cid } */
(function () {
  'use strict';
  var H = window.Home;
  if (!H) return;
  var Y = window.Y || {};

  /* 加号里的入口 → 桌面应用 id */
  var APP_OF = { music: 'music', snow: 'xueji', xueji: 'xueji', wenxin: 'wenxin', touch: 'touch', gift: 'gift' };
  var APP_NAME = { music: '音乐', xueji: '雪迹', wenxin: '问心', touch: '触碰', gift: '礼物' };

  /* 当前从聊天框打开的上下文：{ box:'chat'|'qchat'|'vchat', cid, app } */
  var ctx = null;
  var observer = null;

  function activeCid() {
    try {
      if (Y.contacts && typeof Y.contacts.activeId === 'function') return String(Y.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function toast(msg) {
    try { if (typeof H.toast === 'function') H.toast(msg); } catch (e) {}
  }
  function appAvailable(app) {
    try {
      if (H.appInstalled && !H.appInstalled(app)) {
        toast('「' + (APP_NAME[app] || app) + '」已卸载，请到应用中心重新下载');
        return false;
      }
    } catch (e) {}
    return true;
  }
  function switchContact(cid) {
    cid = String(cid || '');
    if (!cid) return;
    try {
      if (Y.contacts && typeof Y.contacts.switchTo === 'function' && String(Y.contacts.activeId() || '') !== cid) {
        Y.contacts.switchTo(cid);
      }
    } catch (e) {}
  }
  function stopWatch() {
    if (observer) {
      try { observer.disconnect(); } catch (e) {}
      observer = null;
    }
  }
  function watchPanel() {
    stopWatch();
    var panel = H.panel || document.getElementById('panel');
    if (!panel || !window.MutationObserver) return;
    observer = new MutationObserver(function () {
      if (!ctx) return;
      var nowApp = panel.hidden ? '' : String(panel.dataset && panel.dataset.app || '');
      if (nowApp && nowApp !== ctx.app) {
        /* 面板切到了别的应用（例如礼物送完后回到 VChat/qchat）：不再接管返回 */
        ctx = null;
        stopWatch();
      }
    });
    try { observer.observe(panel, { attributes: true, attributeFilter: ['data-app'] }); } catch (e) { observer = null; }
  }

  function returnToChat(c) {
    if (!c) return;
    switchContact(c.cid);
    if (c.box === 'chat') {
      try {
        if (window.YanioShell && typeof window.YanioShell.open === 'function') window.YanioShell.open('chat');
        else if (typeof H.openApp === 'function') H.openApp('chat');
      } catch (e) {}
      return;
    }
    H._hubAccountTarget = { app: c.box, cid: c.cid, at: Date.now() };
    setTimeout(function () {
      try { H.openApp(c.box); } catch (e) {}
    }, 30);
  }

  function openFullApp(app, opts) {
    opts = opts || {};
    app = APP_OF[app] || app;
    if (app !== 'music' && app !== 'xueji' && app !== 'wenxin' && app !== 'touch' && app !== 'gift') return;
    if (!appAvailable(app)) return;
    var vc = null, vp = null;
    try { vc = document.getElementById('view-chat'); vp = document.getElementById('view-phone'); } catch (e) {}
    var box = String(opts.box || '');
    if (box !== 'chat' && box !== 'qchat' && box !== 'vchat') {
      if (vc && !vc.hidden) box = 'chat';
      else if (H.current === 'vchat' || H.current === 'qchat') box = H.current;
      else box = 'vchat';
    }
    var cid = String(opts.cid || activeCid());
    switchContact(cid);
    ctx = { box: box, cid: cid, app: app };
    if (app === 'gift') {
      H._giftShopTarget = { cid: cid, from: box, at: Date.now() };
    } else if (app === 'music') {
      H._hubAccountTarget = { app: 'music', cid: cid, at: Date.now() };
    }
    /* 聊天视图盖在面板之上：先回桌面让面板可见；qchat / VChat 本身就在面板里，直接切换 */
    if (box === 'chat') {
      try {
        if (window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home();
      } catch (e) {}
    }
    try { H.openApp(app); } catch (e) {}
    watchPanel();
  }

  window.addEventListener('yanio:panel-close', function () {
    var c = ctx;
    if (!c) return;
    ctx = null;
    stopWatch();
    /* 等关闭清理完成后回到刚才的聊天框 */
    setTimeout(function () { returnToChat(c); }, 0);
  });

  window.addEventListener('message', function (e) {
    var d = e && e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'yanio:chat-quick') {
      openFullApp(d.tool, { box: 'chat', cid: d.cid });
    } else if (d.type === 'yanio:open-gift') {
      openFullApp('gift', { box: 'chat', cid: d.cid });
    }
  });

  window.YanioChatQuick = {
    open: openFullApp,
    openGift: function (opts) { openFullApp('gift', opts || {}); }
  };
})();
