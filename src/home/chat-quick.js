/* yanio · 聊天加号里的快捷功能（礼物 / 音乐 / 雪迹 / 问心 / 触碰）
   - 从聊天 / qchat / VChat 的加号面板点开：在聊天上方弹出快捷面板，直接挑礼物送出、分享歌曲、
     在雪地上写一句发成雪迹、发一张问心题卡、选触碰动作记录并发出，不用先跳去完整应用
   - 每个快捷面板右上角保留「完整应用」，需要画布 / 商城全页时仍进入完整应用（页内承载，
     原聊天不销毁，退出即回原聊天）
   - 聊天 iframe 通过 postMessage 调起：{ type:'yanio:chat-quick', tool, cid } / { type:'yanio:open-gift', cid } */
(function () {
  'use strict';
  var H = window.Home;
  if (!H) return;
  var Y = window.Y || {};

  /* 加号里的入口 → 桌面应用 id */
  var APP_OF = { music: 'music', snow: 'xueji', xueji: 'xueji', wenxin: 'wenxin', touch: 'touch', gift: 'gift' };
  var APP_NAME = { music: '音乐', xueji: '雪迹', wenxin: '问心', touch: '触碰', gift: '商城' };
  var LAZY_DEPS = { music: [], xueji: [], wenxin: ['settings'], touch: [], gift: [] };

  /* 启动时记下原面板与入口函数（只在没有承载层时改 H 上的指向） */
  var basePanel = H.panel || document.getElementById('panel');
  var baseBody = H.panelBody || document.getElementById('panel-body');
  var baseClosePanel = H.closePanel;
  var baseOpenApp = H.openApp;

  var ov = null;
  var seq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function activeCid() {
    try {
      if (Y.contacts && typeof Y.contacts.activeId === 'function') return String(Y.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function contactName(cid) {
    try {
      if (Y.contacts && typeof Y.contacts.name === 'function') {
        var n = Y.contacts.name(cid, 'chat') || Y.contacts.name(cid, 'sms');
        if (n) return String(n);
      }
    } catch (e) {}
    var el = document.querySelector('.peer-name');
    return (el && String(el.textContent || '').trim()) || '联系人';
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
  function ensureStyle() {
    if (document.getElementById('qp-style')) return;
    var st = document.createElement('style');
    st.id = 'qp-style';
    st.textContent =
      '.qp-panel{position:fixed !important;inset:0;z-index:430 !important;animation:panelIn .2s ease}' +
      'body.qp-open #toast{z-index:520}' +
      'body.qp-open .ddp{z-index:510}' +
      'body.qp-open .gfs-mask{z-index:520}';
    try { (document.head || document.documentElement).appendChild(st); } catch (e) {}
  }
  function ensureApp(app) {
    return new Promise(function (resolve) {
      if (H.apps && H.apps[app]) { resolve(true); return; }
      var L = window.YanioLazy;
      if (!L || typeof L.load !== 'function' || (typeof L.has === 'function' && !L.has(app))) { resolve(false); return; }
      var keys = [app];
      (LAZY_DEPS[app] || []).forEach(function (k) {
        if (typeof L.has !== 'function' || L.has(k)) keys.unshift(k);
      });
      Promise.all(keys.map(function (k) {
        try { if (typeof L.loaded === 'function' && L.loaded(k)) return Promise.resolve(); } catch (e) {}
        return L.load(k);
      })).then(function () {
        resolve(!!(H.apps && H.apps[app]));
      }, function () { resolve(false); });
    });
  }
  function readJSONKey(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function moneyFen(fen) {
    var v = Math.max(0, Number(fen) || 0) / 100;
    return '¥' + v.toFixed(2);
  }
  function fmtDur(sec) {
    var n = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  }
  function normBox(box) {
    box = String(box || '');
    if (box === 'chat' || box === 'qchat' || box === 'vchat' || box === 'sms' || box === 'tchat' || box === 'music' || box === 'dm') return box;
    try {
      var vc = document.getElementById('view-chat');
      if (vc && !vc.hidden) return 'chat';
      if (H.current === 'qchat' || H.current === 'vchat' || H.current === 'sms' || H.current === 'tchat' || H.current === 'music' || H.current === 'moments') return H.current === 'moments' ? 'dm' : H.current;
    } catch (e) {}
    return 'chat';
  }
  function sendToTarget(target, payload) {
    if (!target || !payload) return false;
    var box = target.box;
    var cid = target.cid;
    if (box === 'chat') {
      var msg = { type: 'yanio:chat-quick-send', payload: payload, from: 'me' };
      var w = target.opener;
      if (w && !w.closed) {
        try { w.postMessage(msg, '*'); return true; } catch (e) {}
      }
      var f = document.getElementById('chat-frame');
      if (f && f.contentWindow) {
        try { f.contentWindow.postMessage(msg, '*'); return true; } catch (e) {}
      }
      if (H.chatBox && typeof H.chatBox.deliver === 'function') {
        return !!H.chatBox.deliver('chat', cid, payload, { from: 'me' });
      }
      return false;
    }
    if (box === 'qchat') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:qchat-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    if (box === 'vchat') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:vchat-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    if (box === 'sms') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:sms-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    if (box === 'tchat') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:tchat-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    if (box === 'music') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:music-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    if (box === 'dm') {
      try {
        window.dispatchEvent(new CustomEvent('yanio:dm-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
        return true;
      } catch (e) { return false; }
    }
    return false;
  }

  /* ============================================================
     完整应用承载（「完整应用」按钮进入）
     ============================================================ */
  function closeOverlay() {
    if (!ov) return;
    var o = ov;
    ov = null;
    try {
      window.dispatchEvent(new CustomEvent('yanio:quick-app-close', { detail: { app: o.app, root: o.body } }));
    } catch (e) {}
    try { document.body.classList.remove('qp-open'); } catch (e) {}
    try { if (o.overlay && o.overlay.parentNode) o.overlay.parentNode.removeChild(o.overlay); } catch (e) {}
    try {
      if (o.realPanel) o.realPanel.id = 'panel';
      if (o.realBody) o.realBody.id = 'panel-body';
      if (o.realTitle) o.realTitle.id = 'panel-title';
      if (o.realActs) o.realActs.id = 'panel-acts';
    } catch (e) {}
    try {
      H.panel = o.basePanel;
      H.panelBody = o.baseBody;
      H.current = o.prevCurrent;
      H.closePanel = baseClosePanel;
      H.openApp = baseOpenApp;
      try { delete H._giftShopTarget; } catch (e2) {}
    } catch (e) {}
    /* 底层聊天若在面板里（qchat / VChat），恢复后补一次刷新（期间写入的内容立刻可见） */
    var prev = String(o.prevCurrent || '');
    try {
      if (prev === 'qchat') window.dispatchEvent(new CustomEvent('yanio:qchat-changed'));
      else if (prev === 'vchat') window.dispatchEvent(new CustomEvent('yanio:vchat-changed'));
    } catch (e) {}
  }

  function showOverlay(app, opts) {
    if (ov) closeOverlay();
    ensureStyle();
    if (opts.box !== 'sms') switchContact(opts.cid);
    var def = (H.apps && H.apps[app]) || null;
    if (!def || typeof def.build !== 'function') { toast('这个应用没有加载成功，刷新后再试'); return; }

    var realTitle = document.getElementById('panel-title');
    var realActs = document.getElementById('panel-acts');
    var b = basePanel || document.getElementById('panel');
    var bb = baseBody || document.getElementById('panel-body');
    if (!b || !bb) { toast('面板不见了，刷新后再试'); return; }

    var wrapper = document.createElement('section');
    wrapper.className = 'panel qp-panel' + (def.theme === 'x' ? ' panel-x' : '');
    wrapper.setAttribute('data-qp-app', app);
    wrapper.dataset.app = app;
    wrapper.innerHTML =
      '<header class="panel-bar">' +
        '<button class="panel-back" type="button" aria-label="返回聊天">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg>' +
        '</button>' +
        '<b class="panel-title" id="panel-title">' + esc(def.title || APP_NAME[app] || '') + '</b>' +
        '<div class="panel-acts" id="panel-acts"></div>' +
      '</header>' +
      '<div class="panel-body" id="panel-body"></div>';

    /* 临时把原面板的 id 让给承载层：应用 CSS / JS 里的 #panel / #panel-body / #panel-title 都命中当前承载层 */
    try {
      if (b) b.id = '';
      if (bb) bb.id = '';
      if (realTitle) realTitle.id = '';
      if (realActs) realActs.id = '';
    } catch (e) {}
    wrapper.id = 'panel';
    var body = wrapper.querySelector('#panel-body');
    var prevCurrent = H.current;
    try {
      document.body.appendChild(wrapper);
      document.body.classList.add('qp-open');
    } catch (e) {
      toast('打开失败，请重试');
      return;
    }

    ov = {
      app: app,
      overlay: wrapper,
      body: body,
      prevCurrent: prevCurrent,
      basePanel: b,
      baseBody: bb,
      realPanel: b,
      realBody: bb,
      realTitle: realTitle,
      realActs: realActs
    };
    /* 应用会读 H.panel / H.panelBody / H.current；先切过去再 build */
    try {
      H.panel = wrapper;
      H.panelBody = body;
      H.current = app;
      var targetCid = String(opts.cid || activeCid());
      if (app === 'gift') H._giftShopTarget = { cid: targetCid, from: String(opts.box || 'chat'), at: Date.now() };
      else if (app === 'music') H._hubAccountTarget = { app: 'music', cid: targetCid, at: Date.now() };
      H.closePanel = function () {
        if (ov) { closeOverlay(); return; }
        if (typeof baseClosePanel === 'function') baseClosePanel.apply(H, arguments);
      };
      H.openApp = function (id) {
        if (ov) {
          var o = ov;
          closeOverlay();
          /* 应用内跳到别的桌面应用：从聊天视图打开时先回到桌面让面板可见 */
          try {
            var vc = document.getElementById('view-chat');
            if (vc && !vc.hidden && window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home();
          } catch (e) {}
          if (o.prevCurrent === 'qchat' || o.prevCurrent === 'vchat') { /* 真实面板已经覆盖，无需处理 */ }
        }
        return baseOpenApp.apply(H, arguments);
      };
    } catch (e) {}
    wrapper.querySelector('.panel-back').addEventListener('click', function (e) {
      e.preventDefault();
      closeOverlay();
    });
    try {
      def.build(body);
    } catch (e) {
      console.warn('[yanio] quick app build failed', app, e);
      closeOverlay();
      toast('打开失败，请重试');
    }
  }

  function openAppOverlay(tool, opts) {
    opts = opts || {};
    var app = APP_OF[tool] || tool;
    if (app !== 'music' && app !== 'xueji' && app !== 'wenxin' && app !== 'touch' && app !== 'gift') return;
    if (!appAvailable(app)) return;
    var my = ++seq;
    var box = normBox(opts.box);
    var cid = String(opts.cid || activeCid());
    if (!H.apps || !H.apps[app]) toast('正在打开' + (APP_NAME[app] || '') + '…');
    ensureApp(app).then(function (ok) {
      if (my !== seq) return;
      if (!ok) { toast('「' + (APP_NAME[app] || '') + '」没打开成功，刷新后再试'); return; }
      showOverlay(app, { box: box, cid: cid });
    });
  }

  /* ============================================================
     聊天内快捷面板
     ============================================================ */
  var qsheet = null;
  var SEARCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.6"/><path d="m16 16 4.2 4.2"/></svg>';

  function closeSheet() {
    if (!qsheet) return;
    if (snowDrag) snowEndPtr();
    var s = qsheet;
    qsheet = null;
    document.removeEventListener('keydown', onSheetKey, true);
    try { s.host.classList.remove('show'); } catch (e) {}
    setTimeout(function () {
      try { if (s.host.parentNode) s.host.parentNode.removeChild(s.host); } catch (e) {}
    }, 190);
  }
  function onSheetKey(e) {
    if (!qsheet) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSheet();
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) {
      var t = e.target;
      if (!t || !t.hasAttribute) return;
      if (t.hasAttribute('data-cq-stext')) {
        e.preventDefault();
        snowAddText();
      } else if (t.hasAttribute('data-cq-gnote')) {
        e.preventDefault();
        sendGiftFromSheet(qsheet.host.querySelector('[data-cq-gsend]'));
      } else if (t.hasAttribute('data-cq-wq')) {
        e.preventDefault();
        sendWenxinFromSheet();
      } else if (t.hasAttribute('data-cq-tnote')) {
        e.preventDefault();
        sendTouchFromSheet();
      }
    }
  }
  function sheetHead(title, sub) {
    if (!qsheet) return;
    var t = qsheet.host.querySelector('.cq-title');
    var s = qsheet.host.querySelector('.cq-sub');
    if (t) t.textContent = title;
    if (s) s.textContent = sub || '';
  }
  function sheetBody(html) {
    if (!qsheet) return null;
    var el = qsheet.host.querySelector('.cq-body');
    if (el) { el.innerHTML = html; el.scrollTop = 0; }
    return el;
  }
  function sheetFoot(html) {
    if (!qsheet) return null;
    var el = qsheet.host.querySelector('.cq-foot');
    if (el) el.innerHTML = html;
    return el;
  }

  function openQuickSheet(tool, opts) {
    opts = opts || {};
    var app = APP_OF[tool] || tool;
    if (app !== 'music' && app !== 'xueji' && app !== 'wenxin' && app !== 'touch' && app !== 'gift') return;
    if (!appAvailable(app)) return;
    if (ov) closeOverlay();
    closeSheet();
    var box = normBox(opts.box);
    var cid = String(opts.cid || activeCid());
    var name = String(opts.name || contactName(cid));
    var host = document.createElement('div');
    host.className = 'cq-pop';
    host.setAttribute('data-box', box || 'chat');
    try {
      var darkCtx = false;
      var nightOn = document.documentElement.classList.contains('night') || document.body.classList.contains('night');
      if (box === 'vchat') {
        var vp = H && H.panel;
        darkCtx = !!(vp && vp.classList && (vp.classList.contains('vchat-dark') || (nightOn && !vp.classList.contains('vchat-light'))));
      } else if (box === 'dm') {
        darkCtx = !!document.querySelector('.panel-x.x-dark');
      } else if (box !== 'tchat') {
        darkCtx = nightOn;
      }
      host.setAttribute('data-theme', darkCtx ? 'dark' : 'light');
      /* 跟着当前聊天页的自定义主色走：qchat 主题色 / 短信气泡色 / 音乐外观主色 */
      var csA = null;
      if (box === 'qchat') {
        var qapp = document.querySelector('.qc-app');
        if (qapp) {
          csA = getComputedStyle(qapp);
          var qa = (csA.getPropertyValue(darkCtx ? '--t-accent-night' : '--t-accent') || csA.getPropertyValue('--t-accent') || '').trim();
          if (qa) host.style.setProperty('--cq-accent', qa);
        }
      } else if (box === 'sms') {
        var sapp = document.querySelector('.sms-app');
        if (sapp) {
          csA = getComputedStyle(sapp);
          var sm = (csA.getPropertyValue('--sms-me-bg') || '').trim();
          var sf = (csA.getPropertyValue('--sms-me-fg') || '').trim();
          if (sm) host.style.setProperty('--cq-accent', sm);
          if (sf) host.style.setProperty('--cq-accent-ink', sf);
        }
      } else if (box === 'music') {
        var mapp = document.querySelector('.mu-app');
        if (mapp) {
          csA = getComputedStyle(mapp);
          var ma = (csA.getPropertyValue('--mu-accent') || '').trim();
          var mo = (csA.getPropertyValue('--mu-on-accent') || '').trim();
          if (ma) host.style.setProperty('--cq-accent', ma);
          if (mo) host.style.setProperty('--cq-accent-ink', mo);
        }
      }
    } catch (e) {}
    host.innerHTML =
      '<div class="cq-mask" data-cq-close></div>' +
      '<section class="cq-panel" role="dialog" aria-modal="true" aria-label="' + esc(APP_NAME[app] || '') + '" tabindex="-1">' +
        '<header class="cq-head">' +
          '<button type="button" class="cq-x" data-cq-close aria-label="关闭">×</button>' +
          '<div class="cq-htext"><b class="cq-title"></b><span class="cq-sub"></span></div>' +
          '<button type="button" class="cq-full" data-cq-full>完整应用</button>' +
        '</header>' +
        '<div class="cq-body"></div>' +
        '<footer class="cq-foot"></footer>' +
      '</section>';
    document.body.appendChild(host);
    qsheet = {
      host: host, app: app, tool: tool, box: box, cid: cid, name: name,
      mode: app === 'music' && opts.mode === 'invite' ? 'invite' : 'send',
      opener: opts.opener || null, state: {}
    };
    document.addEventListener('keydown', onSheetKey, true);
    host.addEventListener('click', onSheetClick);
    host.addEventListener('input', onSheetInput);
    host.addEventListener('change', onSheetChange);
    requestAnimationFrame(function () {
      if (qsheet && qsheet.host === host) {
        host.classList.add('show');
        try { host.querySelector('.cq-panel').focus({ preventScroll: true }); } catch (e) {}
      }
    });
    if (app === 'gift') loadGiftSheet();
    else if (app === 'music') renderMusicSheet();
    else if (app === 'xueji') renderSnowSheet();
    else if (app === 'wenxin') renderWenxinSheet();
    else if (app === 'touch') renderTouchSheet();
  }

  function sheetTarget() {
    if (!qsheet) return null;
    return { box: qsheet.box, cid: qsheet.cid, opener: qsheet.opener };
  }

  /* ---------- 礼物 ---------- */
  function loadGiftSheet() {
    var myHost = qsheet.host;
    sheetHead('送一份礼物', '给 ' + qsheet.name + ' 挑一件');
    sheetBody('<div class="cq-loading">正在打开商城…</div>');
    sheetFoot('');
    ensureApp('gift').then(function (ok) {
      if (!qsheet || qsheet.host !== myHost) return;
      var G = window.YanioGift;
      if (!ok || !G || typeof G.quickData !== 'function') {
        sheetBody('<div class="cq-empty"><b>商城没加载成功</b><span>刷新页面后再试一次。</span></div>');
        return;
      }
      var data = G.quickData();
      qsheet.state = { data: data, cat: '全部', q: '', selected: null, note: '', error: '', limit: 60 };
      renderGiftSheet();
    });
  }
  function giftFiltered() {
    var st = qsheet && qsheet.state;
    if (!st || !st.data) return [];
    var q = String(st.q || '').trim().toLowerCase();
    return st.data.catalog.filter(function (g) {
      if (st.cat !== '全部' && g.cat !== st.cat) return false;
      if (!q) return true;
      return (g.name + ' ' + g.cat + ' ' + g.wish).toLowerCase().indexOf(q) >= 0;
    });
  }
  function giftGridHtml() {
    var st = qsheet.state;
    var list = giftFiltered();
    if (!list.length) {
      return '<div class="cq-empty"><b>没有找到合适的礼物</b><span>换个关键词，或切到别的分类看看。</span></div>';
    }
    var limit = Math.max(60, Number(st.limit) || 60);
    var shown = list.slice(0, limit);
    return shown.map(function (g) {
      var img = g.img && /^data:image\//i.test(g.img) ? '<img alt="" src="' + esc(g.img) + '">' : esc(g.emoji || '🎁');
      return '<button type="button" class="cq-gcard" data-cq-gopen="' + esc(g.id) + '" aria-label="' + esc(g.name + ' ' + moneyFen(g.fen)) + '">' +
        '<span class="cq-gart">' + img + '</span>' +
        '<b>' + esc(g.name) + '</b>' +
        '<em>' + esc((g.fen ? moneyFen(g.fen) : '免费')) + '</em>' +
      '</button>';
    }).join('') + (list.length > limit
      ? '<button type="button" class="cq-more-btn" data-cq-gmore>显示更多（还有 ' + (list.length - limit) + ' 件）</button>'
      : '');
  }
  function paintGiftGrid() {
    if (!qsheet) return;
    var grid = qsheet.host.querySelector('#cq-ggrid');
    if (grid) grid.innerHTML = giftGridHtml();
    qsheet.host.querySelectorAll('[data-cq-gcat]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-cq-gcat') === qsheet.state.cat);
    });
  }
  function renderGiftSheet() {
    if (!qsheet) return;
    var st = qsheet.state;
    if (!st || !st.data) return;
    sheetHead('送一份礼物', '给 ' + qsheet.name + ' 挑一件');
    if (st.selected) {
      var g = st.selected;
      var img = g.img && /^data:image\//i.test(g.img) ? '<img alt="" src="' + esc(g.img) + '">' : esc(g.emoji || '🎁');
      sheetBody(
        '<button type="button" class="cq-link" data-cq-gback>‹ 返回礼物列表</button>' +
        '<div class="cq-gdetail">' +
          '<span class="cq-gdetail-art">' + img + '</span>' +
          '<b class="cq-gdetail-name">' + esc(g.name) + '</b>' +
          '<span class="cq-gdetail-meta">' + esc(moneyFen(g.fen)) + ' · ' + esc(g.cat || '手作') + '</span>' +
          (g.wish ? '<p class="cq-gdetail-wish">' + esc(g.wish) + '</p>' : '') +
          '<label class="cq-field"><span>留言</span><input data-cq-gnote type="text" maxlength="120" value="' + esc(st.note || '') + '" placeholder="' + esc(g.wish || '写一句随礼物的话…') + '"></label>' +
          '<p class="cq-err" id="cq-g-err"' + (st.error ? '' : ' hidden') + '>' + esc(st.error || '') + '</p>' +
        '</div>'
      );
      sheetFoot(
        '<span class="cq-foot-meta">礼金 ' + esc(moneyFen(st.data.wallet)) + '</span>' +
        '<button type="button" class="cq-primary" data-cq-gsend>送出礼物</button>'
      );
    } else {
      var cats = ['全部'].concat((st.data.cats || []).filter(function (c) { return st.data.catalog.some(function (g) { return g.cat === c; }); }));
      sheetBody(
        '<label class="cq-search">' + SEARCH_SVG +
          '<input data-cq-gsearch type="search" maxlength="40" placeholder="搜礼物 / 分类 / 心愿…" value="' + esc(st.q || '') + '" autocomplete="off">' +
        '</label>' +
        '<div class="cq-chips cq-scroll">' + cats.map(function (c) {
          return '<button type="button" class="cq-chip' + (c === st.cat ? ' on' : '') + '" data-cq-gcat="' + esc(c) + '">' + esc(c) + '</button>';
        }).join('') + '</div>' +
        '<div class="cq-ggrid" id="cq-ggrid">' + giftGridHtml() + '</div>'
      );
      sheetFoot('<span class="cq-foot-meta">礼金 ' + esc(moneyFen(st.data.wallet)) + '</span><span class="cq-foot-hint">点礼物看详情</span>');
    }
  }
  function sendGiftFromSheet(btn) {
    var s = qsheet;
    if (!s || !s.state.selected) return;
    var gift = s.state.selected;
    var note = String(s.state.note || '').trim();
    var G = window.YanioGift;
    if (!G || typeof G.quickSend !== 'function') { toast('商城还没准备好，请稍后再试'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '送出中…'; }
    var res = G.quickSend(s.cid, gift.id, note, s.box);
    if (!res || !res.ok) {
      if (btn) { btn.disabled = false; btn.textContent = '送出礼物'; }
      s.state.error = (res && res.error) || '送出失败，请重试';
      var err = s.host.querySelector('#cq-g-err');
      if (err) { err.textContent = s.state.error; err.hidden = false; }
      toast(s.state.error);
      return;
    }
    var target = sheetTarget();
    if (s.box === 'vchat') {
      toast('已将「' + gift.name + '」送给 ' + s.name);
      closeSheet();
      return;
    }
    /* 7 个聊天框统一发结构化礼物消息，各自渲染成礼物卡片 */
    var payload = {
      kind: 'gift', text: '[礼物] ' + gift.name,
      gift: {
        gid: gift.id, name: gift.name, emoji: gift.emoji || '🎁', fen: gift.fen || 0,
        cat: gift.cat || '', wish: gift.wish || '', note: res.gift.note,
        recordId: res.rec && res.rec.id
      }
    };
    if (gift.img && /^data:image\//i.test(gift.img) && gift.img.length <= 400000) payload.gift.img = gift.img;
    var ok = sendToTarget(target, payload);
    if (!ok && H.chatBox && typeof H.chatBox.deliver === 'function') {
      ok = !!H.chatBox.deliver(s.box, s.cid, payload, { from: 'me' });
    }
    if (ok) {
      toast('已将「' + gift.name + '」送给 ' + s.name);
      closeSheet();
    } else {
      toast('礼物已记下，但消息没发出去');
      closeSheet();
    }
  }

  /* ---------- 音乐 ---------- */
  function musicData() {
    var d = readJSONKey('yanio.music.v1') || {};
    var arr = Array.isArray(d.tracks) ? d.tracks : [];
    var list = [];
    arr.forEach(function (t) {
      if (!t || !String(t.title || '').trim()) return;
      list.push({
        id: String(t.id || ''), title: String(t.title || '').trim().slice(0, 120),
        artist: String(t.artist || '').trim().slice(0, 80),
        dur: Math.max(0, Number(t.dur) || 0),
        lastPlayAt: Number(t.lastPlayAt) || 0, addedAt: Number(t.addedAt) || 0,
        plays: Number(t.plays) || 0
      });
    });
    list.sort(function (a, b) {
      return (b.lastPlayAt || b.addedAt) - (a.lastPlayAt || a.addedAt) || b.plays - a.plays;
    });
    return { list: list, currentId: String(d.currentId || '') };
  }
  function musicRowsHtml() {
    var st = qsheet.state;
    var q = String(st.q || '').trim().toLowerCase();
    var list = st.data.list.filter(function (t) {
      if (!q) return true;
      return (t.title + ' ' + t.artist).toLowerCase().indexOf(q) >= 0;
    });
    if (!list.length) return '';
    var invite = qsheet.mode === 'invite';
    return list.slice(0, 60).map(function (t) {
      return '<button type="button" class="cq-mrow" data-cq-mshare="' + esc(t.id) + '">' +
        '<span class="cq-mic' + (invite ? ' inv' : '') + '" aria-hidden="true">' + (invite ? '♫' : '♪') + '</span>' +
        '<span class="cq-main"><b>' + esc(t.title) + '</b>' +
          (t.artist ? '<em>' + esc(t.artist) + '</em>' : '') + '</span>' +
        (t.dur ? '<span class="cq-dur">' + esc(fmtDur(t.dur)) + '</span>' : '') +
        '<span class="cq-mtag">' + (invite ? '邀请' : '分享') + '</span>' +
      '</button>';
    }).join('');
  }
  function paintMusicList() {
    if (!qsheet) return;
    var box = qsheet.host.querySelector('#cq-mlist');
    if (box) box.innerHTML = musicRowsHtml() || '<div class="cq-empty"><b>没有找到歌曲</b><span>换个关键词试试。</span></div>';
  }
  function musicModeHtml() {
    var invite = qsheet.mode === 'invite';
    return '<div class="cq-chips cq-mmode" role="group" aria-label="音乐方式">' +
      '<button type="button" class="cq-chip' + (!invite ? ' on' : '') + '" data-cq-mmode="send">发送歌曲</button>' +
      '<button type="button" class="cq-chip' + (invite ? ' on' : '') + '" data-cq-mmode="invite">邀请听歌</button>' +
    '</div>';
  }
  function renderMusicSheet() {
    if (!qsheet) return;
    var data = musicData();
    var prevQ = (qsheet.state && qsheet.state.q) || '';
    var invite = qsheet.mode === 'invite';
    qsheet.state = { data: data, q: prevQ };
    sheetHead(invite ? '邀请一起听' : '发送歌曲', invite
      ? '挑一首歌，邀 ' + qsheet.name + ' 一起听'
      : '挑一首歌发给 ' + qsheet.name);
    var cur = data.list.filter(function (t) { return t.id && t.id === data.currentId; })[0];
    if (!data.list.length) {
      sheetBody(musicModeHtml() +
        '<div class="cq-empty"><b>曲库还是空的</b><span>去音乐搜一首歌或导入本机音频，再回来' + (invite ? '邀请 ' : '分享给 ') + esc(qsheet.name) + '。</span><button type="button" class="cq-btn" data-cq-full>打开音乐</button></div>');
      sheetFoot('<span class="cq-foot-hint">也可以点右上角「完整应用」</span>');
      return;
    }
    sheetBody(
      musicModeHtml() +
      '<label class="cq-search">' + SEARCH_SVG +
        '<input data-cq-msearch type="search" maxlength="60" value="' + esc(prevQ) + '" placeholder="搜歌名 / 歌手…" autocomplete="off">' +
      '</label>' +
      (cur ? '<button type="button" class="cq-now" data-cq-mshare="' + esc(cur.id) + '">' +
        '<span class="cq-mic big' + (invite ? ' inv' : '') + '" aria-hidden="true">' + (invite ? '♫' : '♪') + '</span>' +
        '<span class="cq-main"><em>正在播放</em><b>' + esc(cur.title) + '</b>' +
          (cur.artist ? '<span>' + esc(cur.artist) + '</span>' : '') + '</span>' +
        '<span class="cq-mtag">' + (invite ? '邀 TA 听' : '分享这首') + '</span>' +
      '</button>' : '') +
      '<div class="cq-sec-k">曲库 <span>' + data.list.length + ' 首</span></div>' +
      '<div class="cq-mlist" id="cq-mlist">' + musicRowsHtml() + '</div>'
    );
    sheetFoot('<span class="cq-foot-hint">' + (invite
      ? '点一首歌邀请 ' + esc(qsheet.name) + ' 一起听'
      : '点一首歌直接发给 ' + esc(qsheet.name)) + '</span>');
  }
  function shareMusicFromSheet(id) {
    var s = qsheet;
    if (!s || !s.state.data) return;
    var t = s.state.data.list.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    if (s.mode === 'invite') {
      var CB = H.chatBox && H.chatBox.music;
      if (!CB || typeof CB.invite !== 'function') { toast('音乐还没准备好，请刷新后再试'); return; }
      toast('正在邀请 ' + s.name + ' 一起听…', 1200);
      CB.invite(s.cid, t.id, function (res) {
        if (!qsheet || qsheet.host !== s.host) return;
        if (!res || !res.ok) { toast((res && res.error) || '邀请失败，请重试'); return; }
        var payload = CB.invitePayload(t, res.invite);
        var ok = sendToTarget(sheetTarget(), payload);
        if (ok) {
          toast('已邀请 ' + s.name + ' 一起听《' + t.title + '》');
          closeSheet();
        } else {
          toast('邀请好了，但消息没发出去');
          closeSheet();
        }
      });
      return;
    }
    var payload = {
      kind: 'music', text: '分享音乐：《' + t.title + '》',
      music: { id: t.id, title: t.title, artist: t.artist, dur: t.dur }
    };
    var ok = sendToTarget(sheetTarget(), payload);
    if (ok) {
      toast('已分享《' + t.title + '》');
      closeSheet();
    } else {
      toast('发送失败，请重试');
    }
  }

  /* ---------- 雪迹（聊天里的小画板：写字 / 涂鸦 / 选画板与字号 / 预览后再发送） ---------- */
  var SNOW_MAX = 60;
  var snowDrag = null;

  function snowUid() {
    return 'so' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function snowFallbackInfo() {
    return {
      theme: 'snow', ratio: '9:13', boardSize: 'medium',
      themes: [
        { id: 'snow', name: '雪地', note: '' }, { id: 'paper', name: '白纸', note: '' },
        { id: 'kraft', name: '牛皮纸', note: '' }, { id: 'night', name: '夜墨', note: '' }
      ],
      ratios: [
        { id: '9:13', label: '竖幅', w: 360, h: 520 }, { id: '3:4', label: '3:4', w: 360, h: 480 },
        { id: '1:1', label: '1:1', w: 360, h: 360 }, { id: '4:3', label: '4:3', w: 480, h: 360 },
        { id: '16:9', label: '16:9', w: 480, h: 270 }, { id: '9:16', label: '9:16', w: 360, h: 640 }
      ],
      sizes: [{ id: 'small', label: '小' }, { id: 'medium', label: '中' }, { id: 'large', label: '大' }]
    };
  }
  function snowStateTheme() {
    return (qsheet && qsheet.state && qsheet.state.theme) || 'snow';
  }
  function snowInfo() {
    var st = qsheet && qsheet.state;
    if (st && st.info) return st.info;
    return snowFallbackInfo();
  }
  function snowDims(ratio) {
    var info = snowInfo();
    var list = info.ratios || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === ratio) return { w: list[i].w, h: list[i].h };
    return { w: 360, h: 520 };
  }
  function snowColors(theme) {
    var SN = window.YanioSnow;
    if (SN && typeof SN.quickColors === 'function') {
      try { return SN.quickColors(theme || snowStateTheme()) || []; } catch (e) {}
    }
    return [
      { id: 'snow', label: '压痕', value: '#8298aa', css: '#8298aa' },
      { id: 'ink', label: '暮蓝', value: '#516779', css: '#516779' },
      { id: 'warm', label: '暖棕', value: '#9c7560', css: '#9c7560' },
      { id: 'rose', label: '淡粉', value: '#a87e88', css: '#a87e88' }
    ];
  }
  function snowColorValue(id) {
    var list = snowColors(snowStateTheme());
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].value;
    return list[0] ? list[0].value : '#8298aa';
  }
  function snowColorIdFromValue(value) {
    var list = snowColors(snowStateTheme());
    for (var i = 0; i < list.length; i++) if (String(list[i].value).toLowerCase() === String(value || '').toLowerCase()) return list[i].id;
    return 'snow';
  }
  function snowSelectedText() {
    var st = qsheet && qsheet.state;
    if (!st || !st.selectedId) return null;
    for (var i = 0; i < st.objects.length; i++) {
      if (st.objects[i] && st.objects[i].id === st.selectedId) return st.objects[i];
    }
    return null;
  }
  function snowColorCss(theme, value) {
    var SN = window.YanioSnow;
    if (SN && typeof SN.quickPaintColor === 'function') {
      try { return SN.quickPaintColor(value, theme || snowStateTheme()); } catch (e) {}
    }
    return value || '#8298aa';
  }
  function snowBoardLabel() {
    var st = qsheet && qsheet.state;
    if (!st) return '';
    var info = st.info || snowFallbackInfo();
    var rl = st.ratio, sl = st.boardSize;
    (info.ratios || []).forEach(function (r) { if (r.id === st.ratio) rl = r.label || r.id; });
    (info.sizes || []).forEach(function (sz) { if (sz.id === st.boardSize) sl = sz.label || sz.id; });
    return '画板 · ' + rl + ' · ' + sl;
  }
  function snowSyncBoardLabel() {
    if (!qsheet) return;
    var b = qsheet.host.querySelector('[data-cq-xjboardbtn]');
    if (b) b.textContent = snowBoardLabel();
  }
  function snowColorDotsHtml(attr, selected) {
    return snowColors(snowStateTheme()).map(function (c) {
      return '<button type="button" class="cq-xj-dot' + (c.id === selected ? ' on' : '') + '" data-' + attr + '="' + esc(c.id) +
        '" title="' + esc(c.label) + '" aria-label="' + esc(c.label) + '" style="--dot:' + esc(c.css) + '"></button>';
    }).join('');
  }
  function snowStateInit() {
    var SN = window.YanioSnow;
    var info = null;
    if (SN && typeof SN.quickInfo === 'function') {
      try { info = SN.quickInfo(qsheet && qsheet.cid); } catch (e) { info = null; }
    }
    if (!info) info = snowFallbackInfo();
    return {
      tool: 'text',
      text: '',
      textSize: 'medium',
      textColor: 'snow',
      drawColor: 'snow',
      brush: 4,
      eraser: false,
      theme: info.theme || 'snow',
      ratio: info.ratio || '9:13',
      boardSize: info.boardSize || 'medium',
      objects: [],
      undo: [],
      redo: [],
      boardOpen: false,
      info: info
    };
  }
  function snowSuggestions() {
    var out = [];
    try {
      var pool = window.YanioSnow && typeof window.YanioSnow.pool === 'function' ? (window.YanioSnow.pool() || []) : [];
      pool.forEach(function (x) {
        var t = String(x && x.text != null ? x.text : (typeof x === 'string' ? x : '')).replace(/\s+/g, ' ').trim();
        if (!t || t.length > 30 || out.indexOf(t) >= 0) return;
        out.push(t);
      });
    } catch (e) {}
    if (out.length > 6) {
      var picked = [];
      var bag = out.slice();
      while (picked.length < 6 && bag.length) {
        picked.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
      }
      out = picked;
    }
    return out;
  }
  function snowSnap() {
    try { return JSON.stringify((qsheet && qsheet.state && qsheet.state.objects) || []); } catch (e) { return '[]'; }
  }
  function snowPushSnapshot(snap) {
    if (!qsheet || !qsheet.state) return;
    var st = qsheet.state;
    st.undo.push(snap != null ? snap : snowSnap());
    if (st.undo.length > 40) st.undo.shift();
    st.redo = [];
    syncSnowControls();
  }
  function snowPushUndo() { snowPushSnapshot(snowSnap()); }
  function snowUndo() {
    var st = qsheet && qsheet.state;
    if (!st || !st.undo.length) return;
    st.redo.push(snowSnap());
    try { st.objects = JSON.parse(st.undo.pop() || '[]'); } catch (e) { st.objects = []; }
    st.selectedId = '';
    paintSnowPreview();
  }
  function snowRedo() {
    var st = qsheet && qsheet.state;
    if (!st || !st.redo.length) return;
    st.undo.push(snowSnap());
    try { st.objects = JSON.parse(st.redo.pop() || '[]'); } catch (e) { st.objects = []; }
    st.selectedId = '';
    paintSnowPreview();
  }
  function syncSnowControls() {
    if (!qsheet || !qsheet.state) return;
    var st = qsheet.state;
    var u = qsheet.host.querySelector('[data-cq-xjundo]');
    var r = qsheet.host.querySelector('[data-cq-xjredo]');
    if (u) u.disabled = !st.undo.length;
    if (r) r.disabled = !st.redo.length;
    var h2 = qsheet.host.querySelector('[data-cq-xjhint2]');
    if (h2) h2.textContent = st.eraser ? '点按或划过笔迹把它擦掉' : '直接按住画板拖动就能涂鸦';
  }
  function paintSnowPreview() {
    if (!qsheet || qsheet.app !== 'xueji' || !qsheet.state) return;
    var st = qsheet.state;
    var wrap = qsheet.host.querySelector('[data-cq-xjstage]');
    if (!wrap) return;
    var html = '';
    var SN = window.YanioSnow;
    if (SN && typeof SN.quickPreview === 'function') {
      try { html = SN.quickPreview({ theme: st.theme, ratio: st.ratio, objects: st.objects, selectedId: st.selectedId || '' }) || ''; } catch (e) { html = ''; }
    }
    wrap.innerHTML = html;
    var hint = qsheet.host.querySelector('[data-cq-xjhint]');
    if (hint) {
      var empty = !(st.objects && st.objects.length);
      hint.hidden = !empty;
      hint.textContent = empty ? (st.tool === 'draw' ? '在画板上按住拖动，画一笔吧' : '写一句话，或点画板落笔') : '';
    }
    syncSnowControls();
  }
  function snowAddText(at) {
    if (!qsheet || qsheet.app !== 'xueji' || !qsheet.state) return false;
    var st = qsheet.state;
    var inp = qsheet.host.querySelector('[data-cq-stext]');
    var raw = String(inp ? inp.value : st.text || '').replace(/\s+/g, ' ').trim();
    if (!raw) {
      toast('先写一句话');
      if (inp) { try { inp.focus(); } catch (e) {} }
      return false;
    }
    var text = raw.slice(0, SNOW_MAX);
    var SN = window.YanioSnow;
    var obj = null;
    if (SN && typeof SN.quickAddText === 'function') {
      try {
        obj = SN.quickAddText({ ratio: st.ratio, objects: st.objects }, {
          text: text, size: st.textSize, color: snowColorValue(st.textColor), at: at || null
        });
      } catch (e) { obj = null; }
    }
    if (!obj) {
      var d = snowDims(st.ratio);
      obj = {
        id: snowUid(), kind: 'text', text: text, source: 'user_input', cardId: '',
        x: at ? at.x : d.w / 2, y: at ? at.y : d.h / 2,
        size: st.textSize, scale: 1, rotation: 0, style: 'snow', color: snowColorValue(st.textColor), decorations: []
      };
    }
    snowPushUndo();
    st.objects.push(obj);
    st.selectedId = obj.id;
    st.text = '';
    if (inp) inp.value = '';
    var sc = qsheet.host.querySelector('#cq-scount');
    if (sc) sc.textContent = '0/' + SNOW_MAX;
    qsheet.host.querySelectorAll('[data-cq-schip]').forEach(function (b) { b.classList.remove('on'); });
    paintSnowPreview();
    return true;
  }
  function scaleSnowObjects(list, oldD, newD) {
    var sx = newD.w / Math.max(1, oldD.w), sy = newD.h / Math.max(1, oldD.h);
    (list || []).forEach(function (o) {
      if (!o) return;
      if (o.kind === 'stroke') {
        o.points = (o.points || []).map(function (p) {
          return [Math.max(0, Math.min(newD.w, Number(p[0]) * sx)), Math.max(0, Math.min(newD.h, Number(p[1]) * sy))];
        });
        o.pathData = '';
        o.bbox = null;
      } else if (o.kind === 'text' || o.kind === 'pattern') {
        o.x = Math.max(14, Math.min(newD.w - 14, (Number(o.x) || oldD.w / 2) * sx));
        o.y = Math.max(14, Math.min(newD.h - 14, (Number(o.y) || oldD.h / 2) * sy));
      }
    });
  }
  function snowMapPt(svg, st, e) {
    var d = snowDims(st.ratio);
    var r = svg.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(d.w, (e.clientX - r.left) / Math.max(1, r.width) * d.w)),
      y: Math.max(0, Math.min(d.h, (e.clientY - r.top) / Math.max(1, r.height) * d.h))
    };
  }
  function snowPointNearStroke(o, pt, tol) {
    var pts = o.points || [];
    if (!pts.length) return false;
    var limit = (tol || 9) + (Number(o.strokeWidth) || 4.8) / 2;
    if (pts.length === 1) return Math.hypot(pts[0][0] - pt.x, pts[0][1] - pt.y) <= limit;
    for (var i = 1; i < pts.length; i++) {
      var ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1];
      var dx = bx - ax, dy = by - ay;
      var len2 = dx * dx + dy * dy || 1;
      var t = Math.max(0, Math.min(1, ((pt.x - ax) * dx + (pt.y - ay) * dy) / len2));
      if (Math.hypot(pt.x - (ax + dx * t), pt.y - (ay + dy * t)) <= limit) return true;
    }
    return false;
  }
  function snowEraseAt(pt) {
    var st = qsheet && qsheet.state;
    if (!st) return;
    var removed = false;
    for (var i = st.objects.length - 1; i >= 0; i--) {
      var o = st.objects[i];
      if (!o || o.kind !== 'stroke') continue;
      if (snowPointNearStroke(o, pt, 9)) {
        if (snowDrag && !snowDrag.pushed) { snowPushSnapshot(snowDrag.before); snowDrag.pushed = true; }
        st.objects.splice(i, 1);
        removed = true;
      }
    }
    if (removed) paintSnowPreview();
  }
  function snowEndPtr() {
    window.removeEventListener('pointermove', onSnowPointerMove);
    window.removeEventListener('pointerup', onSnowPointerUp);
    window.removeEventListener('pointercancel', onSnowPointerUp);
    snowDrag = null;
  }
  function snowBindWindowPtr() {
    window.addEventListener('pointermove', onSnowPointerMove, { passive: false });
    window.addEventListener('pointerup', onSnowPointerUp);
    window.addEventListener('pointercancel', onSnowPointerUp);
  }
  function onSnowPointerDown(e) {
    if (!qsheet || qsheet.app !== 'xueji' || !qsheet.state) return;
    var t = e.target;
    var svg = t && t.closest ? t.closest('.cq-xj-svg') : null;
    if (!svg) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var st = qsheet.state;
    var pt = snowMapPt(svg, st, e);
    if (st.tool === 'draw') {
      e.preventDefault();
      if (st.eraser) {
        snowDrag = { mode: 'erase', svg: svg, before: snowSnap(), pushed: false };
        snowEraseAt(pt);
        if (snowDrag) snowBindWindowPtr();
        return;
      }
      snowPushUndo();
      var colorVal = snowColorValue(st.drawColor);
      var sw = st.brush === 2 ? 2.8 : (st.brush === 7 ? 7.5 : 4.8);
      var stroke = {
        id: snowUid(), kind: 'stroke', points: [[pt.x, pt.y]],
        pathData: 'M' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1),
        color: colorVal, strokeWidth: sw, decorations: []
      };
      st.live = stroke;
      var ns = 'http://www.w3.org/2000/svg';
      var g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'xj-obj xj-obj-stroke');
      var path = document.createElementNS(ns, 'path');
      path.setAttribute('class', 'xj-strk');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', snowColorCss(st.theme, colorVal));
      path.setAttribute('stroke-width', String(sw));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('d', stroke.pathData);
      g.appendChild(path);
      svg.appendChild(g);
      snowDrag = { mode: 'draw', svg: svg, g: g, path: path };
      var hint = qsheet.host.querySelector('[data-cq-xjhint]');
      if (hint) hint.hidden = true;
      snowBindWindowPtr();
      return;
    }
    var hit = -1;
    var SN = window.YanioSnow;
    if (SN && typeof SN.quickHitText === 'function') {
      try { hit = SN.quickHitText({ ratio: st.ratio, objects: st.objects }, pt.x, pt.y); } catch (err) { hit = -1; }
    }
    if (hit >= 0) {
      var o = st.objects[hit];
      st.selectedId = o.id;
      if (o.size === 'small' || o.size === 'medium' || o.size === 'large') {
        st.textSize = o.size;
        qsheet.host.querySelectorAll('[data-cq-xjtsize]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-cq-xjtsize') === o.size);
        });
      }
      var pickCid = snowColorIdFromValue(o.color);
      st.textColor = pickCid;
      qsheet.host.querySelectorAll('[data-cq-xjtcolordot]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-xjtcolordot') === pickCid);
      });
      snowDrag = {
        mode: 'move', svg: svg, index: hit, id: o.id, start: pt,
        origX: Number(o.x) || 0, origY: Number(o.y) || 0, before: snowSnap(), pushed: false
      };
      paintSnowPreview();
      e.preventDefault();
      snowBindWindowPtr();
      return;
    }
    var inp = qsheet.host.querySelector('[data-cq-stext]');
    if (inp && String(inp.value || '').trim()) {
      e.preventDefault();
      snowAddText(pt);
    } else if (st.selectedId) {
      st.selectedId = '';
      paintSnowPreview();
    }
  }
  function onSnowPointerMove(e) {
    if (!snowDrag || !qsheet || !qsheet.state) return;
    var st = qsheet.state;
    var svg = snowDrag.svg;
    if (!svg || !svg.isConnected) svg = qsheet.host.querySelector('.cq-xj-svg');
    if (!svg) return;
    snowDrag.svg = svg;
    var pt = snowMapPt(svg, st, e);
    if (snowDrag.mode === 'draw') {
      var s = st.live;
      if (!s) return;
      var last = s.points[s.points.length - 1];
      if (Math.hypot(pt.x - last[0], pt.y - last[1]) < 1.2) return;
      s.points.push([pt.x, pt.y]);
      s.pathData += ' L' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
      if (snowDrag.path) snowDrag.path.setAttribute('d', s.pathData);
      e.preventDefault();
      return;
    }
    if (snowDrag.mode === 'erase') { snowEraseAt(pt); return; }
    if (snowDrag.mode === 'move') {
      var o = st.objects[snowDrag.index];
      if (!o) return;
      var dx = pt.x - snowDrag.start.x, dy = pt.y - snowDrag.start.y;
      if (!snowDrag.pushed) {
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
        snowPushSnapshot(snowDrag.before);
        snowDrag.pushed = true;
      }
      var d = snowDims(st.ratio);
      o.x = Math.max(14, Math.min(d.w - 14, snowDrag.origX + dx));
      o.y = Math.max(14, Math.min(d.h - 14, snowDrag.origY + dy));
      var wrap = svg.querySelector('[data-cq-oid="' + snowDrag.id.replace(/"/g, '\\"') + '"]');
      var tg = wrap && wrap.querySelector('.xj-obj > g');
      if (tg) tg.setAttribute('transform', 'translate(' + Number(o.x).toFixed(1) + ' ' + Number(o.y).toFixed(1) + ') rotate(' + (Number(o.rotation) || 0).toFixed(1) + ')');
      e.preventDefault();
    }
  }
  function onSnowPointerUp() {
    if (!snowDrag || !qsheet || !qsheet.state) { snowEndPtr(); return; }
    var st = qsheet.state;
    var drag = snowDrag;
    snowDrag = null;
    window.removeEventListener('pointermove', onSnowPointerMove);
    window.removeEventListener('pointerup', onSnowPointerUp);
    window.removeEventListener('pointercancel', onSnowPointerUp);
    if (drag.mode === 'draw' && st.live) {
      var s = st.live;
      st.live = null;
      if (s.points && s.points.length) {
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        s.points.forEach(function (p) {
          if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
        });
        var half = (Number(s.strokeWidth) || 4.8) / 2 + 2;
        s.bbox = { x: minX - half, y: minY - half, w: Math.max(4, maxX - minX + half * 2), h: Math.max(4, maxY - minY + half * 2) };
        st.objects.push(s);
      }
      paintSnowPreview();
    } else if (drag.mode === 'move' && drag.pushed) {
      paintSnowPreview();
    }
  }
  function bindSnowPointer() {
    if (!qsheet || qsheet.host._xjPtrBound) return;
    qsheet.host._xjPtrBound = true;
    qsheet.host.addEventListener('pointerdown', onSnowPointerDown);
  }
  function renderSnowComposer() {
    if (!qsheet || qsheet.app !== 'xueji') return;
    var st = qsheet.state;
    if (!st) st = qsheet.state = snowStateInit();
    var info = st.info || snowFallbackInfo();
    var chips = snowSuggestions();
    var bodyHtml =
      '<div class="cq-xj" data-cq-xj data-tool="' + st.tool + '">' +
        '<div class="cq-xj-top">' +
          '<div class="cq-xj-tools" role="group" aria-label="工具">' +
            '<button type="button" class="cq-xj-tool' + (st.tool === 'text' ? ' on' : '') + '" data-cq-xjtool="text">写字</button>' +
            '<button type="button" class="cq-xj-tool' + (st.tool === 'draw' ? ' on' : '') + '" data-cq-xjtool="draw">涂鸦</button>' +
          '</div>' +
          '<button type="button" class="cq-xj-boardbtn" data-cq-xjboardbtn>' + esc(snowBoardLabel()) + '</button>' +
        '</div>' +
        '<div class="cq-xj-stagewrap">' +
          '<div class="cq-xj-stage" data-cq-xjstage></div>' +
          '<div class="cq-xj-hint" data-cq-xjhint hidden></div>' +
        '</div>' +
        '<div class="cq-xj-board" data-cq-xjboard' + (st.boardOpen ? '' : ' hidden') + '>' +
          '<div class="cq-xj-brow"><span>画板主题</span><div class="cq-xj-seg cq-xj-wrap">' +
            info.themes.map(function (th) {
              return '<button type="button" data-cq-xjtheme="' + esc(th.id) + '"' + (th.id === st.theme ? ' class="on"' : '') + '>' + esc(th.name) + '</button>';
            }).join('') +
          '</div></div>' +
          '<div class="cq-xj-brow"><span>比例</span><div class="cq-xj-seg cq-xj-wrap">' +
            info.ratios.map(function (r) {
              return '<button type="button" data-cq-xjratio="' + esc(r.id) + '"' + (r.id === st.ratio ? ' class="on"' : '') + '>' + esc(r.label) + '</button>';
            }).join('') +
          '</div></div>' +
          '<div class="cq-xj-brow"><span>画板大小</span><div class="cq-xj-seg">' +
            info.sizes.map(function (sz) {
              return '<button type="button" data-cq-xjbsize="' + esc(sz.id) + '"' + (sz.id === st.boardSize ? ' class="on"' : '') + '>' + esc(sz.label) + '</button>';
            }).join('') +
          '</div></div>' +
          '<p class="cq-hint">画板大小决定发出去图片的清晰度；换比例会按新画板等比调整已写的内容。</p>' +
        '</div>' +
        '<div class="cq-xj-pane" data-cq-xjpane="text"' + (st.tool === 'text' ? '' : ' hidden') + '>' +
          '<label class="cq-field">' +
            '<span class="cq-field-top"><em>写在画板上的话</em><i id="cq-scount">' + String((st.text || '').length) + '/' + SNOW_MAX + '</i></span>' +
            '<input class="cq-snowinput" data-cq-stext type="text" maxlength="' + SNOW_MAX + '" placeholder="写一句想对 ' + esc(qsheet.name) + ' 说的话…" autocomplete="off" value="' + esc(st.text || '') + '">' +
          '</label>' +
          '<div class="cq-xj-row">' +
            '<span class="cq-xj-k">字号</span>' +
            '<div class="cq-xj-seg">' +
              '<button type="button" data-cq-xjtsize="small"' + (st.textSize === 'small' ? ' class="on"' : '') + '>小</button>' +
              '<button type="button" data-cq-xjtsize="medium"' + (st.textSize === 'medium' ? ' class="on"' : '') + '>中</button>' +
              '<button type="button" data-cq-xjtsize="large"' + (st.textSize === 'large' ? ' class="on"' : '') + '>大</button>' +
            '</div>' +
            '<div class="cq-xj-colors" data-cq-xjtcolor>' + snowColorDotsHtml('cq-xjtcolordot', st.textColor) + '</div>' +
            '<button type="button" class="cq-xj-addbtn" data-cq-xjadd>写到画板</button>' +
          '</div>' +
          '<p class="cq-hint">点「写到画板」或直接在画板上点一下落笔，写好可以拖动文字调整位置。</p>' +
          (chips.length ? '<div class="cq-sec-k">随手挑一句</div><div class="cq-chips">' + chips.map(function (t) {
            return '<button type="button" class="cq-chip cq-schip" data-cq-schip="' + esc(t) + '">' + esc(t) + '</button>';
          }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="cq-xj-pane" data-cq-xjpane="draw"' + (st.tool === 'draw' ? '' : ' hidden') + '>' +
          '<div class="cq-xj-row">' +
            '<span class="cq-xj-k">笔触</span>' +
            '<div class="cq-xj-seg">' +
              '<button type="button" data-cq-xjbrush="2"' + (st.brush === 2 ? ' class="on"' : '') + '>细</button>' +
              '<button type="button" data-cq-xjbrush="4"' + (st.brush === 4 ? ' class="on"' : '') + '>中</button>' +
              '<button type="button" data-cq-xjbrush="7"' + (st.brush === 7 ? ' class="on"' : '') + '>粗</button>' +
            '</div>' +
            '<button type="button" class="cq-xj-tbtn' + (st.eraser ? ' on' : '') + '" data-cq-xjerase>橡皮</button>' +
            '<div class="cq-xj-colors" data-cq-xjdcolor>' + snowColorDotsHtml('cq-xjdcolordot', st.drawColor) + '</div>' +
          '</div>' +
          '<div class="cq-xj-row">' +
            '<button type="button" class="cq-xj-tbtn" data-cq-xjundo>撤销</button>' +
            '<button type="button" class="cq-xj-tbtn" data-cq-xjredo>重做</button>' +
            '<button type="button" class="cq-xj-tbtn" data-cq-xjclear>清空</button>' +
            '<span class="cq-xj-hint2" data-cq-xjhint2>直接按住画板拖动就能涂鸦</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    sheetBody(bodyHtml);
    sheetFoot(
      '<span class="cq-foot-hint">在画板上写好后，点「发送雪迹」才会发出</span>' +
      '<button type="button" class="cq-primary" data-cq-ssend>发送雪迹</button>'
    );
    bindSnowPointer();
    paintSnowPreview();
    syncSnowControls();
  }
  function renderSnowSheet() {
    if (!qsheet) return;
    sheetHead('雪迹', '在画板上写字、涂鸦，发给 ' + qsheet.name);
    var s = qsheet;
    qsheet.state = snowStateInit();
    if (window.YanioSnow && typeof window.YanioSnow.quickPreview === 'function') {
      renderSnowComposer();
      return;
    }
    sheetBody('<div class="cq-loading">正在准备画板…</div>');
    sheetFoot('');
    ensureApp('xueji').then(function (ok) {
      if (qsheet !== s) return;
      if (!ok) {
        sheetBody('<div class="cq-empty"><b>雪迹没打开成功</b><span>刷新页面后再试一次。</span></div>');
        sheetFoot('');
        return;
      }
      qsheet.state = snowStateInit();
      renderSnowComposer();
    });
  }
  function sendSnowFromSheet() {
    var s = qsheet;
    if (!s || !s.state) return;
    var st = s.state;
    if (!st.info) { toast('画板还在准备，请稍候'); return; }
    var inp = s.host.querySelector('[data-cq-stext]');
    var typed = String(inp ? inp.value : st.text || '').replace(/\s+/g, ' ').trim();
    if (typed) {
      if (!snowAddText()) return;
    }
    if (!st.objects.length) {
      toast('先写一句话或画一笔');
      return;
    }
    var btn = s.host.querySelector('[data-cq-ssend]');
    function restore() {
      if (!btn || !btn.isConnected) return;
      btn.disabled = false;
      btn.textContent = '发送雪迹';
    }
    if (btn) { btn.disabled = true; btn.textContent = '正在画雪…'; }
    var target = sheetTarget();
    var draft = {
      theme: st.theme, ratio: st.ratio, boardSize: st.boardSize,
      objects: JSON.parse(JSON.stringify(st.objects))
    };
    function run() {
      var SN = window.YanioSnow;
      if (!SN || typeof SN.quickPayload !== 'function') {
        restore();
        toast('雪迹还没准备好，刷新后再试');
        return;
      }
      SN.quickPayload(draft, target.cid, function (payload) {
        if (!qsheet || qsheet.host !== s.host) return; /* 面板已关掉就取消发送 */
        if (!payload) {
          restore();
          toast('雪迹生成失败，请重试');
          return;
        }
        /* 雪迹 PNG 很大（常 1MB+），各聊天框会截断/拒绝超长 dataURL；先转成共享 mref 再发 */
        try {
          var M = window.Y && window.Y.store && window.Y.store.media;
          if (M && payload.src && String(payload.src).indexOf('data:') === 0) {
            var ref = (typeof M.hold === 'function') ? M.hold(payload.src, 'snow-chat') : '';
            if (ref) payload = Object.assign({}, payload, { src: ref });
          }
        } catch (e) {}
        var ok = sendToTarget(target, payload);
        if (ok) {
          toast('雪迹已发送');
          closeSheet();
        } else {
          restore();
          toast('发送失败，请重试');
        }
      });
    }
    if (window.YanioSnow && typeof window.YanioSnow.quickPayload === 'function') run();
    else ensureApp('xueji').then(function (ok) { if (ok) run(); else { restore(); toast('雪迹没打开成功，请重试'); } });
  }

  /* ---------- 问心 ---------- */
  var WX_TYPES = [
    { k: 'text', label: '文字' },
    { k: 'judge', label: '判断' },
    { k: 'single', label: '单选' },
    { k: 'multi', label: '多选' },
    { k: 'vote', label: '投票' }
  ];
  var WX_TYPE_LABEL = { text: '文字', judge: '判断', single: '单选', multi: '多选', vote: '投票', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' };
  /* 回答时间：与桌面「问心设置 → 联系人回复时间」共用 yanio.wenxin.v1 的 reply（按联系人各存一份）。
     默认随机 1~2 秒；单位秒（0–3600）/ 分钟（0–1440）。 */
  var WX_REPLY_DEFAULT = { mode: 'random', unit: 's', min: 1, max: 2, fixed: 2 };
  function normWenxinReply(raw) {
    var r = raw && typeof raw === 'object' ? raw : {};
    var mode = r.mode === 'fixed' ? 'fixed' : 'random';
    var unit = r.unit === 'min' ? 'min' : 's';
    var maxAllowed = unit === 'min' ? 1440 : 3600;
    function clamp(v, fb) {
      var n = Number(v);
      if (!isFinite(n)) return fb;
      return Math.max(0, Math.min(maxAllowed, Math.round(n * 100) / 100));
    }
    var fixed = clamp(r.fixed, WX_REPLY_DEFAULT.fixed);
    var min = clamp(r.min, WX_REPLY_DEFAULT.min);
    var max = clamp(r.max, WX_REPLY_DEFAULT.max);
    if (max < min) max = min;
    return { mode: mode, unit: unit, min: min, max: max, fixed: fixed };
  }
  function readWenxinReply(cid) {
    var raw = readJSONKey('yanio.wenxin.v1') || {};
    var data = (cid && cid !== 'ta' && raw.byContact && raw.byContact[cid]) ? raw.byContact[cid] : raw;
    return normWenxinReply(data && data.reply);
  }
  function writeWenxinReply(cid, reply) {
    var raw = readJSONKey('yanio.wenxin.v1');
    if (!raw || typeof raw !== 'object') raw = { v: 1, sessions: [], roomId: '', lastPools: {} };
    var out = normWenxinReply(reply);
    if (cid && cid !== 'ta') {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      if (!raw.byContact[cid] || typeof raw.byContact[cid] !== 'object') raw.byContact[cid] = {};
      raw.byContact[cid].reply = out;
    } else {
      raw.reply = out;
    }
    try {
      localStorage.setItem('yanio.wenxin.v1', JSON.stringify(raw));
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: 'yanio.wenxin.v1' } })); } catch (e) {}
    } catch (e) {}
    return out;
  }
  function wenxinDelayMs(reply) {
    var r = normWenxinReply(reply);
    var mult = r.unit === 'min' ? 60000 : 1000;
    if (r.mode === 'fixed') return Math.max(0, Math.round(r.fixed * mult));
    var lo = Math.min(r.min, r.max);
    var hi = Math.max(r.min, r.max);
    var v = lo + Math.random() * (hi - lo);
    return Math.max(0, Math.round(v * mult));
  }
  function wenxinDelaySummary(reply) {
    var r = normWenxinReply(reply);
    var u = r.unit === 'min' ? '分钟' : '秒';
    return r.mode === 'fixed' ? ('固定 ' + r.fixed + ' ' + u) : ('随机 ' + r.min + ' ~ ' + r.max + ' ' + u);
  }
  function wenxinDueOf(wq) {
    wq = wq && typeof wq === 'object' ? wq : {};
    var due = Number(wq.dueAt);
    if (isFinite(due) && due > 0) return due;
    var d = Number(wq.delayMs);
    if (!isFinite(d) || d < 0) d = wenxinDelayMs(readWenxinReply('ta'));
    return Date.now() + Math.max(0, d);
  }
  /* 联系人到点选答案：选择/判断/投票随机选一项；多选抽 2~3 项；文字题从字卡库抽一张（抽不到用白话）。 */
  function pickWenxinAnswer(wq, cid, box) {
    wq = wq && typeof wq === 'object' ? wq : {};
    var type = String(wq.qtype || 'text');
    var opts = (Array.isArray(wq.options) ? wq.options : []).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
    if (type === 'judge' && opts.length < 2) opts = ['是', '不是', '不好说'];
    if (opts.length && type !== 'text' && type !== 'blank' && type !== 'rquestion') {
      if (type === 'multi') {
        var bag = opts.slice();
        var n = Math.min(bag.length, 2 + Math.floor(Math.random() * 2));
        var picked = [];
        for (var i = 0; i < n; i++) picked.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
        return picked.join('、');
      }
      return opts[Math.floor(Math.random() * opts.length)];
    }
    var text = '';
    try {
      if (H && typeof H.smsCardFor === 'function') {
        var card = H.smsCardFor(box || 'sms', cid);
        if (typeof card === 'string') text = card.trim();
        else if (card && typeof card === 'object') text = String(card.text || '').trim();
      }
    } catch (e) {}
    if (!text) {
      var pool = ['嗯……我想了想，是这样。', '让我想想……大概是这样。', '我觉得是这样。', '这个问题我想认真回答你。'];
      text = pool[Math.floor(Math.random() * pool.length)];
    }
    return text.slice(0, 200);
  }
  function wenxinRecentQuestions(cid) {
    var raw = readJSONKey('yanio.wenxin.v1') || {};
    var data = (cid && cid !== 'ta' && raw.byContact && raw.byContact[cid]) ? raw.byContact[cid] : raw;
    var out = [];
    var seen = {};
    (Array.isArray(data.sessions) ? data.sessions : []).forEach(function (s) {
      if (!s || !Array.isArray(s.questions)) return;
      s.questions.forEach(function (q) {
        if (!q || !String(q.text || '').trim()) return;
        var type = String(q.type || 'text');
        if (!WX_TYPE_LABEL[type]) return;
        var cfg = q.config && typeof q.config === 'object' ? q.config : {};
        var opts = [];
        if (type === 'single' || type === 'multi' || type === 'vote' || type === 'judge') {
          opts = (Array.isArray(cfg.options) ? cfg.options : []).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).slice(0, 6);
        }
        var text = String(q.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        var key = type + '|' + text;
        if (seen[key]) return;
        seen[key] = 1;
        out.push({
          id: String(q.id || ''), qtype: type, qtext: text, options: opts,
          at: Number(q.createdAt) || Number(s.createdAt) || 0
        });
      });
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out.slice(0, 10);
  }
  function needsWenxinOptions(type) {
    return type === 'single' || type === 'multi' || type === 'vote';
  }
  function syncWenxinTypes() {
    if (!qsheet) return;
    var st = qsheet.state;
    qsheet.host.querySelectorAll('[data-cq-wtype]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-cq-wtype') === st.wtype);
    });
    var box = qsheet.host.querySelector('#cq-woptsbox');
    if (box) box.hidden = !needsWenxinOptions(st.wtype);
  }
  function wenxinTimeFieldsHtml(r) {
    var maxN = r.unit === 'min' ? 1440 : 3600;
    if (r.mode === 'fixed') {
      return '<div class="cq-wtimerow" data-cq-wfixed>' +
        '<input class="cq-wnum" type="number" inputmode="decimal" min="0" max="' + maxN + '" step="1" data-cq-wnum="fixed" value="' + esc(String(r.fixed)) + '" aria-label="固定回答时间">' +
        '<div class="cq-wunit" role="group" aria-label="回答时间单位">' +
          '<button type="button" data-cq-wunit="s"' + (r.unit === 's' ? ' class="on"' : '') + '>秒</button>' +
          '<button type="button" data-cq-wunit="min"' + (r.unit === 'min' ? ' class="on"' : '') + '>分钟</button>' +
        '</div></div>';
    }
    return '<div class="cq-wtimerow" data-cq-wrandom>' +
      '<input class="cq-wnum" type="number" inputmode="decimal" min="0" max="' + maxN + '" step="1" data-cq-wnum="min" value="' + esc(String(r.min)) + '" aria-label="最短回答时间">' +
      '<span class="cq-wtilde">~</span>' +
      '<input class="cq-wnum" type="number" inputmode="decimal" min="0" max="' + maxN + '" step="1" data-cq-wnum="max" value="' + esc(String(r.max)) + '" aria-label="最长回答时间">' +
      '<div class="cq-wunit" role="group" aria-label="回答时间单位">' +
        '<button type="button" data-cq-wunit="s"' + (r.unit === 's' ? ' class="on"' : '') + '>秒</button>' +
        '<button type="button" data-cq-wunit="min"' + (r.unit === 'min' ? ' class="on"' : '') + '>分钟</button>' +
      '</div></div>';
  }
  function wenxinTimeHtml(r) {
    return '<div class="cq-wtime">' +
      '<div class="cq-wmode" role="group" aria-label="回答时间模式">' +
        '<button type="button" class="cq-chip' + (r.mode === 'random' ? ' on' : '') + '" data-cq-wmode="random">随机</button>' +
        '<button type="button" class="cq-chip' + (r.mode === 'fixed' ? ' on' : '') + '" data-cq-wmode="fixed">自定义</button>' +
      '</div>' +
      wenxinTimeFieldsHtml(r) +
      '<p class="cq-hint" data-cq-wtip>发出去之后，TA 会在 ' + esc(wenxinDelaySummary(r)) + '后选出答案。</p>' +
    '</div>';
  }
  function updateWenxinTimeUi(r) {
    if (!qsheet) return;
    r = normWenxinReply(r);
    var tip = qsheet.host.querySelector('[data-cq-wtip]');
    if (tip) tip.textContent = '发出去之后，TA 会在 ' + wenxinDelaySummary(r) + '后选出答案。';
    var foot = qsheet.host.querySelector('[data-cq-wfoot]');
    if (foot) foot.textContent = '回答时间：' + wenxinDelaySummary(r) + '后作答';
  }
  function syncWenxinTime() {
    if (!qsheet) return;
    var st = qsheet.state;
    var r = normWenxinReply(st.wreply);
    st.wreply = r;
    qsheet.host.querySelectorAll('[data-cq-wmode]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-cq-wmode') === r.mode);
    });
    var row = qsheet.host.querySelector('.cq-wtime');
    if (row) {
      row.querySelectorAll('[data-cq-wunit]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-wunit') === r.unit);
      });
      var oldRow = row.querySelector('.cq-wtimerow');
      var holder = document.createElement('div');
      holder.innerHTML = wenxinTimeFieldsHtml(r);
      var fresh = holder.firstChild;
      if (oldRow && oldRow.parentNode === row && fresh) row.replaceChild(fresh, oldRow);
    }
    updateWenxinTimeUi(r);
  }
  function setWenxinReplyFromInput() {
    if (!qsheet) return;
    var box = qsheet.host.querySelector('.cq-wtime');
    if (!box) return;
    var r = normWenxinReply(qsheet.state.wreply);
    box.querySelectorAll('[data-cq-wnum]').forEach(function (inp) {
      var k = inp.getAttribute('data-cq-wnum');
      var v = Number(inp.value);
      if (isFinite(v)) r[k] = v;
    });
    if (r.min > r.max) r.max = r.min;
    r = normWenxinReply(r);
    qsheet.state.wreply = writeWenxinReply(qsheet.cid, r);
    updateWenxinTimeUi(r);
  }
  function renderWenxinSheet() {
    if (!qsheet) return;
    qsheet.state = {
      wtype: 'text', q: '', opts: '',
      wreply: readWenxinReply(qsheet.cid),
      recent: wenxinRecentQuestions(qsheet.cid)
    };
    sheetHead('问心', '发一张题卡给 ' + qsheet.name);
    var st = qsheet.state;
    sheetBody(
      '<div class="cq-sec-k">回答时间 <span>TA 隔多久答这一题</span></div>' +
      wenxinTimeHtml(st.wreply) +
      '<div class="cq-sep"></div>' +
      '<div class="cq-sec-k">新写一张题卡</div>' +
      '<label class="cq-field"><span>问题</span>' +
        '<input data-cq-wq type="text" maxlength="120" placeholder="写一句想问 ' + esc(qsheet.name) + ' 的问题…" autocomplete="off">' +
      '</label>' +
      '<div class="cq-sec-k">玩法</div>' +
      '<div class="cq-chips">' + WX_TYPES.map(function (t) {
        return '<button type="button" class="cq-chip' + (st.wtype === t.k ? ' on' : '') + '" data-cq-wtype="' + t.k + '">' + t.label + '</button>';
      }).join('') + '</div>' +
      '<div class="cq-woptsbox" id="cq-woptsbox" hidden>' +
        '<label class="cq-field"><span>选项（每行一个，至少 2 个）</span>' +
          '<textarea data-cq-wopts rows="3" maxlength="300" placeholder="例如：&#10;想见你&#10;想抱抱"></textarea>' +
        '</label>' +
      '</div>' +
      (st.recent.length ? '<div class="cq-sep"></div><div class="cq-sec-k">从问心记录里挑一张 <span>点一下填入上面</span></div><div class="cq-wlist">' +
        st.recent.map(function (q, i) {
          return '<button type="button" class="cq-wrow" data-cq-wuse="' + i + '">' +
            '<span class="cq-wtype">' + esc(WX_TYPE_LABEL[q.qtype] || '题卡') + '</span>' +
            '<span class="cq-main"><b>' + esc(q.qtext) + '</b>' +
              (q.options && q.options.length ? '<em>' + esc(q.options.join(' / ')) + '</em>' : '') +
            '</span>' +
            '<span class="cq-mtag">选用</span>' +
          '</button>';
        }).join('') + '</div>' : '')
    );
    syncWenxinTypes();
    sheetFoot(
      '<span class="cq-foot-hint" data-cq-wfoot>回答时间：' + esc(wenxinDelaySummary(st.wreply)) + '后作答</span>' +
      '<button type="button" class="cq-primary" data-cq-wsend>发送题卡</button>'
    );
  }
  function parseWenxinOptions(raw) {
    var out = [];
    String(raw == null ? '' : raw).split(/\r?\n/).forEach(function (line) {
      var v = String(line || '').trim().slice(0, 30);
      if (!v || out.indexOf(v) >= 0) return;
      out.push(v);
    });
    return out.slice(0, 6);
  }
  function sendWenxinPayload(payload) {
    var s = qsheet;
    if (s && payload && payload.wenxin) {
      var reply = normWenxinReply(s.state.wreply || readWenxinReply(s.cid));
      var ms = wenxinDelayMs(reply);
      payload.wenxin.delayMs = ms;
      payload.wenxin.dueAt = Date.now() + ms;
    }
    var ok = sendToTarget(sheetTarget(), payload);
    if (ok) {
      toast('题卡已发送，' + wenxinDelaySummary(s ? s.state.wreply : WX_REPLY_DEFAULT) + '后作答');
      closeSheet();
    } else {
      toast('发送失败，请重试');
    }
  }
  function sendWenxinFromSheet() {
    var s = qsheet;
    if (!s) return;
    var qEl = s.host.querySelector('[data-cq-wq]');
    var optsEl = s.host.querySelector('[data-cq-wopts]');
    var qtext = String(qEl ? qEl.value : s.state.q || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!qtext) {
      toast('先写一个问题');
      if (qEl) { try { qEl.focus(); } catch (e) {} }
      return;
    }
    var qtype = s.state.wtype || 'text';
    var options = [];
    if (qtype === 'judge') options = ['是', '不是', '不好说'];
    else if (needsWenxinOptions(qtype)) {
      options = parseWenxinOptions(optsEl ? optsEl.value : s.state.opts || '');
      if (options.length < 2) {
        toast('至少写两个选项，每行一个');
        if (optsEl) { try { optsEl.focus(); } catch (e) {} }
        return;
      }
    }
    sendWenxinPayload({
      kind: 'wenxin', text: '[问心] ' + qtext,
      wenxin: { id: 'qx' + Date.now().toString(36), qtype: qtype, qtext: qtext, options: options }
    });
  }

  /* ---------- 触碰 ---------- */
  var TOUCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg>';
  function touchSelectedLabels(st) {
    return (st && st.selected ? st.selected : []).map(function (id) {
      return (st.map && st.map[id] && st.map[id].label) || id;
    }).filter(function (x) { return String(x || '').trim(); });
  }
  function renderTouchSheet() {
    if (!qsheet) return;
    var T = window.YanioTouch;
    var actions = [];
    try { if (T && typeof T.quickActions === 'function') actions = T.quickActions(qsheet.cid) || []; } catch (e) { actions = []; }
    var map = {};
    var groups = [];
    actions.forEach(function (a) {
      if (!a || !a.id) return;
      map[a.id] = a;
      var g = a.group || '常用';
      if (groups.indexOf(g) < 0) groups.push(g);
    });
    var order = ['常用', '亲密', '小互动', '亲近', '照顾', '自行添加'];
    groups.sort(function (a, b) {
      var ia = order.indexOf(a), ib = order.indexOf(b);
      if (ia < 0) ia = 99;
      if (ib < 0) ib = 99;
      return ia - ib;
    });
    qsheet.state = {
      actions: actions, map: map, groups: groups,
      group: groups.indexOf('常用') >= 0 ? '常用' : (groups[0] || '常用'),
      selected: [], note: ''
    };
    sheetHead('触碰', '选动作轻轻碰碰 ' + qsheet.name);
    if (!actions.length) {
      sheetBody('<div class="cq-empty"><b>还没有可用的触碰动作</b><span>到触碰完整应用里开启动作字卡后再试。</span><button type="button" class="cq-btn" data-cq-full>打开触碰</button></div>');
      sheetFoot('<span class="cq-foot-hint">也可以在完整应用里设置动作</span>');
      return;
    }
    renderTouchBody();
  }
  function renderTouchBody() {
    if (!qsheet) return;
    var st = qsheet.state;
    var inGroup = st.actions.filter(function (a) { return (a.group || '常用') === st.group; });
    var labels = touchSelectedLabels(st);
    sheetBody(
      '<div class="cq-touch">' +
        '<div class="cq-touch-hero">' +
          '<span class="cq-touch-heart" aria-hidden="true">' + TOUCH_SVG + '</span>' +
          '<span class="cq-touch-hmain">' +
            '<b>轻轻碰碰 ' + esc(qsheet.name) + '</b>' +
            '<em id="cq-tpreview">' + esc(labels.length ? ('已选 ' + labels.join('、')) : '挑一个动作，或混着来') + '</em>' +
          '</span>' +
          '<span class="cq-touch-count"><b id="cq-tcount">' + st.selected.length + '</b>/5</span>' +
        '</div>' +
        '<div class="cq-sec-k">动作分组 <span>可混合多个</span></div>' +
        '<div class="cq-chips cq-tgroups">' + st.groups.map(function (g) {
          return '<button type="button" class="cq-chip' + (g === st.group ? ' on' : '') + '" data-cq-tgroup="' + esc(g) + '">' + esc(g) + '</button>';
        }).join('') + '</div>' +
        '<div class="cq-tgrid">' + inGroup.map(function (a) {
          var on = st.selected.indexOf(a.id) >= 0;
          return '<button type="button" class="cq-tact' + (on ? ' on' : '') + '" data-cq-tact="' + esc(a.id) + '" data-cq-tgrp="' + esc(a.group || '常用') + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            '<i class="cq-tact-ic" aria-hidden="true">' + TOUCH_SVG + '</i>' +
            '<span class="cq-tact-label">' + esc(a.label || a.id) + '</span>' +
            '<em class="cq-tact-check" aria-hidden="true">✓</em>' +
          '</button>';
        }).join('') + '</div>' +
        '<label class="cq-field cq-tnote-field"><span>留言（可选）</span>' +
          '<input data-cq-tnote type="text" maxlength="120" value="' + esc(st.note || '') + '" placeholder="想对 ' + esc(qsheet.name) + ' 说点什么…">' +
        '</label>' +
      '</div>'
    );
    paintTouchFoot();
  }
  function paintTouchFoot() {
    if (!qsheet) return;
    var st = qsheet.state;
    var n = st.selected.length;
    sheetFoot(
      '<span class="cq-foot-hint">' + (n ? '已选 ' + n + ' 个动作 · 最多 5 个' : '先选一个动作') + '</span>' +
      '<button type="button" class="cq-primary" data-cq-tsend' + (n ? '' : ' disabled') + '>触碰 TA</button>'
    );
  }
  function toggleTouchAction(id) {
    var s = qsheet;
    if (!s || !s.state.map[id]) return;
    var list = s.state.selected;
    var i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else {
      if (list.length >= 5) { toast('最多混合 5 个动作'); return; }
      list.push(id);
    }
    var on = list.indexOf(id) >= 0;
    var btns = s.host.querySelectorAll('[data-cq-tact]');
    for (var k = 0; k < btns.length; k++) {
      if (btns[k].getAttribute('data-cq-tact') === String(id)) {
        btns[k].classList.toggle('on', on);
        btns[k].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    var count = s.host.querySelector('#cq-tcount');
    if (count) count.textContent = String(list.length);
    var labels = touchSelectedLabels(s.state);
    var prev = s.host.querySelector('#cq-tpreview');
    if (prev) prev.textContent = labels.length ? ('已选 ' + labels.join('、')) : '挑一个动作，或混着来';
    paintTouchFoot();
  }
  function touchBoxReplyAllowed(box, cid) {
    try {
      var P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (P && typeof P.can === 'function' && !P.can('reply', box, cid)) return false;
    } catch (e) {}
    if (box === 'qchat') {
      try {
        var raw = localStorage.getItem('yanio.qchat.v1');
        var doc = raw ? JSON.parse(raw) : null;
        if (doc && doc.prefs && doc.prefs.autoReply === false) return false;
      } catch (e) {}
    }
    return true;
  }
  function deliverTouchBox(target, cid, payload) {
    if (!target || !target.box || !payload) return false;
    if (!touchBoxReplyAllowed(target.box, cid)) return false;
    if (H.chatBox && typeof H.chatBox.deliver === 'function') {
      try { return !!H.chatBox.deliver(target.box, cid, payload, { from: 'ta' }); } catch (e) { return false; }
    }
    return false;
  }
  /* 聊天页触碰：等触碰申请到点判定，把 TA 的同意 / 婉拒化为当前聊天框里的一条真实回复；
     同意时还会让 TA 从开启的触碰动作里反撩（发回一张触碰卡并记进触碰记录）。 */
  function scheduleTouchOutcome(target, rec) {
    if (!target || !rec || !rec.id) return;
    var cid = String(rec.cid || target.cid || activeCid());
    var due = Number(rec.due) || (Date.now() + 5000);
    var tries = 0;
    function finish(res) {
      if (!res || !res.status || res.status === 'pending') return;
      if (!touchBoxReplyAllowed(target.box, cid)) return;
      var T = window.YanioTouch;
      if (res.status === 'accepted') {
        var back = null;
        try { if (T && typeof T.quickBackTouch === 'function') back = T.quickBackTouch(cid, res.reply || ''); } catch (e) { back = null; }
        var acts = back && Array.isArray(back.labels) ? back.labels.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
        var reply = String(res.reply || '').trim();
        if (acts.length) {
          deliverTouchBox(target, cid, {
            kind: 'touch',
            text: '[触碰] ' + acts.join('、') + (reply ? '：' + reply : ''),
            touch: { actions: acts, note: reply }
          });
        } else {
          deliverTouchBox(target, cid, { kind: 'text', text: reply || '好呀。' });
        }
      } else {
        deliverTouchBox(target, cid, { kind: 'text', text: String(res.reply || '这次先不要啦。').trim() });
      }
    }
    function step() {
      var T = window.YanioTouch;
      if (!T || typeof T.quickResolve !== 'function') return;
      var res = null;
      try { res = T.quickResolve(cid, rec.id); } catch (e) { res = null; }
      if (!res) return;
      if (res.status === 'pending') {
        if (++tries < 80) setTimeout(step, 450);
        return;
      }
      finish(res);
    }
    setTimeout(step, Math.max(200, Math.min(30000, due - Date.now() + 140)));
  }
  function sendTouchFromSheet() {
    var s = qsheet;
    if (!s) return;
    if (!s.state.selected.length) {
      toast('先选一个动作');
      return;
    }
    var ids = s.state.selected.slice();
    var labels = ids.map(function (id) { return (s.state.map[id] && s.state.map[id].label) || id; });
    var note = String(s.state.note || '').trim();
    var target = sheetTarget();
    var T = window.YanioTouch;
    var rec = null;
    try { rec = (T && typeof T.quickRecord === 'function') ? T.quickRecord(s.cid, ids, note) : null; } catch (e) { rec = null; }
    if (!rec) {
      toast('触碰没记下来，请重试');
      return;
    }
    var payload = {
      kind: 'touch',
      text: '[触碰] ' + labels.join('、') + (note ? '：' + note : ''),
      touch: { actions: labels, note: note }
    };
    var ok = sendToTarget(target, payload);
    if (ok) {
      toast('已轻轻碰了碰 ' + s.name);
      closeSheet();
      scheduleTouchOutcome(target, rec);
    } else {
      toast('发送失败，请重试');
    }
  }

  /* ---------- 面板点击 / 输入 ---------- */
  function onSheetClick(e) {
    if (!qsheet) return;
    var t = e.target.closest ? e.target.closest(
      '[data-cq-close],[data-cq-full],[data-cq-gcat],[data-cq-gopen],[data-cq-gback],[data-cq-gsend],[data-cq-gmore],' +
      '[data-cq-mshare],[data-cq-mmode],[data-cq-schip],[data-cq-ssend],[data-cq-wuse],[data-cq-wtype],[data-cq-wmode],[data-cq-wunit],[data-cq-wsend],' +
      '[data-cq-tgroup],[data-cq-tact],[data-cq-tsend],' +
      '[data-cq-xjtool],[data-cq-xjboardbtn],[data-cq-xjtheme],[data-cq-xjratio],[data-cq-xjbsize],[data-cq-xjtsize],' +
      '[data-cq-xjbrush],[data-cq-xjtcolordot],[data-cq-xjdcolordot],[data-cq-xjadd],[data-cq-xjerase],' +
      '[data-cq-xjundo],[data-cq-xjredo],[data-cq-xjclear]'
    ) : null;
    if (!t) return;
    if (t.hasAttribute('data-cq-close')) {
      e.preventDefault();
      closeSheet();
      return;
    }
    if (t.hasAttribute('data-cq-full')) {
      e.preventDefault();
      var s = qsheet;
      closeSheet();
      openAppOverlay(s.app, { box: s.box, cid: s.cid });
      return;
    }
    if (t.hasAttribute('data-cq-gcat')) {
      e.preventDefault();
      qsheet.state.cat = t.getAttribute('data-cq-gcat') || '全部';
      qsheet.state.limit = 60;
      paintGiftGrid();
      return;
    }
    if (t.hasAttribute('data-cq-gmore')) {
      e.preventDefault();
      qsheet.state.limit = Math.max(60, Number(qsheet.state.limit) || 60) + 60;
      paintGiftGrid();
      return;
    }
    if (t.hasAttribute('data-cq-gopen')) {
      e.preventDefault();
      var gid = t.getAttribute('data-cq-gopen');
      var gift = (qsheet.state.data.catalog || []).filter(function (g) { return g.id === gid; })[0];
      if (!gift) return;
      qsheet.state.selected = gift;
      qsheet.state.note = '';
      qsheet.state.error = '';
      renderGiftSheet();
      return;
    }
    if (t.hasAttribute('data-cq-gback')) {
      e.preventDefault();
      qsheet.state.selected = null;
      qsheet.state.error = '';
      renderGiftSheet();
      return;
    }
    if (t.hasAttribute('data-cq-gsend')) {
      e.preventDefault();
      sendGiftFromSheet(t);
      return;
    }
    if (t.hasAttribute('data-cq-mmode')) {
      e.preventDefault();
      var nextMode = t.getAttribute('data-cq-mmode') === 'invite' ? 'invite' : 'send';
      if (qsheet.mode === nextMode) return;
      qsheet.mode = nextMode;
      renderMusicSheet();
      return;
    }
    if (t.hasAttribute('data-cq-mshare')) {
      e.preventDefault();
      shareMusicFromSheet(t.getAttribute('data-cq-mshare') || '');
      return;
    }
    if (t.hasAttribute('data-cq-schip')) {
      e.preventDefault();
      var txt = t.getAttribute('data-cq-schip') || '';
      var inp = qsheet.host.querySelector('[data-cq-stext]');
      if (inp) {
        inp.value = txt.slice(0, SNOW_MAX);
        qsheet.state.text = inp.value;
        var sc2 = qsheet.host.querySelector('#cq-scount');
        if (sc2) sc2.textContent = String(qsheet.state.text.length) + '/' + SNOW_MAX;
        try { inp.focus(); } catch (err) {}
      }
      qsheet.host.querySelectorAll('[data-cq-schip]').forEach(function (b) {
        b.classList.toggle('on', b === t);
      });
      return;
    }
    if (t.hasAttribute('data-cq-xjtool')) {
      e.preventDefault();
      var tool = t.getAttribute('data-cq-xjtool') === 'draw' ? 'draw' : 'text';
      var inpTool = qsheet.host.querySelector('[data-cq-stext]');
      if (inpTool) qsheet.state.text = inpTool.value || '';
      qsheet.state.tool = tool;
      var xj = qsheet.host.querySelector('[data-cq-xj]');
      if (xj) xj.setAttribute('data-tool', tool);
      qsheet.host.querySelectorAll('[data-cq-xjtool]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-xjtool') === tool);
      });
      qsheet.host.querySelectorAll('[data-cq-xjpane]').forEach(function (p) {
        p.hidden = p.getAttribute('data-cq-xjpane') !== tool;
      });
      paintSnowPreview();
      return;
    }
    if (t.hasAttribute('data-cq-xjboardbtn')) {
      e.preventDefault();
      qsheet.state.boardOpen = !qsheet.state.boardOpen;
      var bp = qsheet.host.querySelector('[data-cq-xjboard]');
      if (bp) bp.hidden = !qsheet.state.boardOpen;
      return;
    }
    if (t.hasAttribute('data-cq-xjtheme')) {
      e.preventDefault();
      var thId = t.getAttribute('data-cq-xjtheme') || 'snow';
      if (thId !== qsheet.state.theme) {
        qsheet.state.theme = thId;
        qsheet.host.querySelectorAll('[data-cq-xjtheme]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-cq-xjtheme') === thId);
        });
        var tcBox = qsheet.host.querySelector('[data-cq-xjtcolor]');
        if (tcBox) tcBox.innerHTML = snowColorDotsHtml('cq-xjtcolordot', qsheet.state.textColor);
        var dcBox = qsheet.host.querySelector('[data-cq-xjdcolor]');
        if (dcBox) dcBox.innerHTML = snowColorDotsHtml('cq-xjdcolordot', qsheet.state.drawColor);
        paintSnowPreview();
      }
      return;
    }
    if (t.hasAttribute('data-cq-xjratio')) {
      e.preventDefault();
      var rid = t.getAttribute('data-cq-xjratio') || '9:13';
      if (rid !== qsheet.state.ratio) {
        var oldD = snowDims(qsheet.state.ratio);
        qsheet.state.ratio = rid;
        var newD = snowDims(rid);
        if (qsheet.state.objects.length) scaleSnowObjects(qsheet.state.objects, oldD, newD);
        qsheet.state.undo = []; qsheet.state.redo = [];
        qsheet.host.querySelectorAll('[data-cq-xjratio]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-cq-xjratio') === rid);
        });
        snowSyncBoardLabel();
        paintSnowPreview();
      }
      return;
    }
    if (t.hasAttribute('data-cq-xjbsize')) {
      e.preventDefault();
      var bsid = t.getAttribute('data-cq-xjbsize') || 'medium';
      if (bsid !== qsheet.state.boardSize) {
        qsheet.state.boardSize = bsid;
        qsheet.host.querySelectorAll('[data-cq-xjbsize]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-cq-xjbsize') === bsid);
        });
        snowSyncBoardLabel();
      }
      return;
    }
    if (t.hasAttribute('data-cq-xjtsize')) {
      e.preventDefault();
      var ts = t.getAttribute('data-cq-xjtsize') || 'medium';
      qsheet.state.textSize = ts;
      qsheet.host.querySelectorAll('[data-cq-xjtsize]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-xjtsize') === ts);
      });
      var selT = snowSelectedText();
      if (selT) {
        selT.size = ts;
        selT.scale = 1;
        paintSnowPreview();
      }
      return;
    }
    if (t.hasAttribute('data-cq-xjbrush')) {
      e.preventDefault();
      var br = parseInt(t.getAttribute('data-cq-xjbrush'), 10) || 4;
      qsheet.state.brush = br;
      qsheet.host.querySelectorAll('[data-cq-xjbrush]').forEach(function (b) {
        b.classList.toggle('on', Number(b.getAttribute('data-cq-xjbrush')) === br);
      });
      return;
    }
    if (t.hasAttribute('data-cq-xjtcolordot')) {
      e.preventDefault();
      var tcid = t.getAttribute('data-cq-xjtcolordot') || 'snow';
      qsheet.state.textColor = tcid;
      qsheet.host.querySelectorAll('[data-cq-xjtcolordot]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-xjtcolordot') === tcid);
      });
      var selC = snowSelectedText();
      if (selC) {
        selC.color = snowColorValue(tcid);
        paintSnowPreview();
      }
      return;
    }
    if (t.hasAttribute('data-cq-xjdcolordot')) {
      e.preventDefault();
      var dcid = t.getAttribute('data-cq-xjdcolordot') || 'snow';
      qsheet.state.drawColor = dcid;
      qsheet.host.querySelectorAll('[data-cq-xjdcolordot]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cq-xjdcolordot') === dcid);
      });
      return;
    }
    if (t.hasAttribute('data-cq-xjadd')) {
      e.preventDefault();
      snowAddText();
      return;
    }
    if (t.hasAttribute('data-cq-xjerase')) {
      e.preventDefault();
      qsheet.state.eraser = !qsheet.state.eraser;
      t.classList.toggle('on', qsheet.state.eraser);
      syncSnowControls();
      return;
    }
    if (t.hasAttribute('data-cq-xjundo')) {
      e.preventDefault();
      snowUndo();
      return;
    }
    if (t.hasAttribute('data-cq-xjredo')) {
      e.preventDefault();
      snowRedo();
      return;
    }
    if (t.hasAttribute('data-cq-xjclear')) {
      e.preventDefault();
      if (!qsheet.state.objects.length) return;
      snowPushUndo();
      qsheet.state.objects = [];
      qsheet.state.selectedId = '';
      qsheet.state.live = null;
      paintSnowPreview();
      return;
    }
    if (t.hasAttribute('data-cq-ssend')) {
      e.preventDefault();
      sendSnowFromSheet();
      return;
    }
    if (t.hasAttribute('data-cq-wuse')) {
      e.preventDefault();
      var idx = parseInt(t.getAttribute('data-cq-wuse'), 10);
      var q = qsheet.state.recent && qsheet.state.recent[idx];
      if (!q) return;
      var qInp = qsheet.host.querySelector('[data-cq-wq]');
      var oInp = qsheet.host.querySelector('[data-cq-wopts]');
      var qt = q.qtype || 'text';
      if (qt !== 'text' && qt !== 'judge' && qt !== 'single' && qt !== 'multi' && qt !== 'vote') qt = 'text';
      qsheet.state.wtype = qt;
      qsheet.state.q = q.qtext || '';
      qsheet.state.opts = (q.options || []).join('\n');
      if (qInp) qInp.value = qsheet.state.q;
      if (oInp) oInp.value = qsheet.state.opts;
      syncWenxinTypes();
      if (qsheet.state.wtype === 'judge' && oInp) oInp.value = '是\n不是\n不好说';
      qsheet.state.opts = oInp ? oInp.value : qsheet.state.opts;
      var bodyEl = qsheet.host.querySelector('.cq-body');
      if (bodyEl) bodyEl.scrollTop = 0;
      toast('已填入题卡，可在上方设置回答时间后发送');
      return;
    }
    if (t.hasAttribute('data-cq-wtype')) {
      e.preventDefault();
      qsheet.state.wtype = t.getAttribute('data-cq-wtype') || 'text';
      syncWenxinTypes();
      return;
    }
    if (t.hasAttribute('data-cq-wmode')) {
      e.preventDefault();
      var rmode = normWenxinReply(qsheet.state.wreply);
      rmode.mode = t.getAttribute('data-cq-wmode') === 'fixed' ? 'fixed' : 'random';
      qsheet.state.wreply = writeWenxinReply(qsheet.cid, rmode);
      syncWenxinTime();
      return;
    }
    if (t.hasAttribute('data-cq-wunit')) {
      e.preventDefault();
      var runit = normWenxinReply(qsheet.state.wreply);
      runit.unit = t.getAttribute('data-cq-wunit') === 'min' ? 'min' : 's';
      qsheet.state.wreply = writeWenxinReply(qsheet.cid, runit);
      syncWenxinTime();
      return;
    }
    if (t.hasAttribute('data-cq-wsend')) {
      e.preventDefault();
      sendWenxinFromSheet();
      return;
    }
    if (t.hasAttribute('data-cq-tgroup')) {
      e.preventDefault();
      var noteEl = qsheet.host.querySelector('[data-cq-tnote]');
      if (noteEl) qsheet.state.note = noteEl.value || '';
      qsheet.state.group = t.getAttribute('data-cq-tgroup') || '常用';
      renderTouchBody();
      return;
    }
    if (t.hasAttribute('data-cq-tact')) {
      e.preventDefault();
      toggleTouchAction(t.getAttribute('data-cq-tact') || '');
      return;
    }
    if (t.hasAttribute('data-cq-tsend')) {
      e.preventDefault();
      sendTouchFromSheet();
      return;
    }
  }
  function onSheetChange(e) {
    if (!qsheet) return;
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-cq-wnum')) {
      setWenxinReplyFromInput();
      var r = normWenxinReply(qsheet.state.wreply);
      var box = qsheet.host.querySelector('.cq-wtime');
      if (box) {
        box.querySelectorAll('[data-cq-wnum]').forEach(function (x) {
          var k = x.getAttribute('data-cq-wnum');
          if (document.activeElement !== x) x.value = String(r[k]);
        });
      }
    }
  }
  function onSheetInput(e) {
    if (!qsheet) return;
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-cq-gsearch')) {
      qsheet.state.q = t.value || '';
      qsheet.state.limit = 60;
      paintGiftGrid();
    } else if (t.hasAttribute('data-cq-gnote')) {
      qsheet.state.note = t.value || '';
    } else if (t.hasAttribute('data-cq-msearch')) {
      qsheet.state.q = t.value || '';
      paintMusicList();
    } else if (t.hasAttribute('data-cq-stext')) {
      qsheet.state.text = t.value || '';
      var sc = qsheet.host.querySelector('#cq-scount');
      if (sc) sc.textContent = String((qsheet.state.text || '').length) + '/' + SNOW_MAX;
      qsheet.host.querySelectorAll('[data-cq-schip]').forEach(function (b) { b.classList.remove('on'); });
    } else if (t.hasAttribute('data-cq-wq')) {
      qsheet.state.q = t.value || '';
    } else if (t.hasAttribute('data-cq-wopts')) {
      qsheet.state.opts = t.value || '';
    } else if (t.hasAttribute('data-cq-wnum')) {
      setWenxinReplyFromInput();
    } else if (t.hasAttribute('data-cq-tnote')) {
      qsheet.state.note = t.value || '';
    }
  }

  window.addEventListener('message', function (e) {
    var d = e && e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'yanio:chat-quick') openQuickSheet(d.tool, { box: 'chat', cid: d.cid, name: d.name, opener: e.source });
    else if (d.type === 'yanio:open-gift') openQuickSheet('gift', { box: 'chat', cid: d.cid, opener: e.source });
    else if (d.type === 'yanio:open-fav-picker') {
      if (H && typeof H.openFavPicker === 'function') H.openFavPicker({ box: 'chat', cid: d.cid, name: d.name });
    }
    else if (d.type === 'yanio:start-call') {
      var callCid = String(d.cid || activeCid());
      if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
        window.YanioChatCall.start({ app: 'chat', cid: callCid, name: d.name || '', mode: d.mode === 'video' ? 'video' : 'voice' });
      } else {
        toast('通话功能还没准备好');
      }
    }
  });

  document.addEventListener('yanio:contact-switched', closeSheet);
  window.addEventListener('message', function (e) {
    if (e && e.data === 'yanio:hidden') closeSheet();
  });

  window.YanioWenxinAnswer = {
    normReply: normWenxinReply,
    readReply: readWenxinReply,
    writeReply: writeWenxinReply,
    delayMs: wenxinDelayMs,
    delaySummary: wenxinDelaySummary,
    dueOf: wenxinDueOf,
    pick: pickWenxinAnswer
  };

  window.YanioChatQuick = {
    open: openQuickSheet,
    openFull: openAppOverlay,
    openGift: function (opts) { openQuickSheet('gift', opts || {}); },
    overlayActive: function () { return !!ov; },
    overlayApp: function () { return ov ? ov.app : ''; },
    sheetActive: function () { return !!qsheet; },
    closeSheet: closeSheet,
    close: closeOverlay
  };
})();
