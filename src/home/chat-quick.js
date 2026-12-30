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
        return !!H.chatBox.deliver('chat', cid, {
          text: payload.text || '', img: payload.src || payload.img || '',
          caption: payload.text || '', snow: payload.snow
        }, { from: 'me' });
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
        sendSnowFromSheet();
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
      opener: opts.opener || null, state: {}
    };
    document.addEventListener('keydown', onSheetKey, true);
    host.addEventListener('click', onSheetClick);
    host.addEventListener('input', onSheetInput);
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
    var payload;
    if (s.box === 'chat' || s.box === 'sms' || s.box === 'tchat') {
      payload = {
        kind: 'gift', text: '[礼物] ' + gift.name,
        gift: {
          gid: gift.id, name: gift.name, emoji: gift.emoji || '🎁', fen: gift.fen || 0,
          cat: gift.cat || '', wish: gift.wish || '', note: res.gift.note,
          recordId: res.rec && res.rec.id
        }
      };
    } else {
      payload = {
        kind: 'text',
        text: (gift.emoji || '🎁') + ' 送你一份礼物：' + gift.name +
          (res.gift.note && res.gift.note !== gift.wish ? ' · ' + res.gift.note : '')
      };
    }
    var ok = sendToTarget(target, payload);
    if (!ok && H.chatBox && typeof H.chatBox.deliver === 'function') {
      ok = !!H.chatBox.deliver(s.box, s.cid, { text: payload.text || '' }, { from: 'me' });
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
    return list.slice(0, 60).map(function (t) {
      return '<button type="button" class="cq-mrow" data-cq-mshare="' + esc(t.id) + '">' +
        '<span class="cq-mic" aria-hidden="true">♪</span>' +
        '<span class="cq-main"><b>' + esc(t.title) + '</b>' +
          (t.artist ? '<em>' + esc(t.artist) + '</em>' : '') + '</span>' +
        (t.dur ? '<span class="cq-dur">' + esc(fmtDur(t.dur)) + '</span>' : '') +
        '<span class="cq-mtag">分享</span>' +
      '</button>';
    }).join('');
  }
  function paintMusicList() {
    if (!qsheet) return;
    var box = qsheet.host.querySelector('#cq-mlist');
    if (box) box.innerHTML = musicRowsHtml() || '<div class="cq-empty"><b>没有找到歌曲</b><span>换个关键词试试。</span></div>';
  }
  function renderMusicSheet() {
    if (!qsheet) return;
    var data = musicData();
    qsheet.state = { data: data, q: '' };
    sheetHead('分享音乐', '挑一首歌发给 ' + qsheet.name);
    var cur = data.list.filter(function (t) { return t.id && t.id === data.currentId; })[0];
    if (!data.list.length) {
      sheetBody('<div class="cq-empty"><b>曲库还是空的</b><span>去音乐搜一首歌或导入本机音频，再回来分享给 ' + esc(qsheet.name) + '。</span><button type="button" class="cq-btn" data-cq-full>打开音乐</button></div>');
      sheetFoot('<span class="cq-foot-hint">也可以点右上角「完整应用」</span>');
      return;
    }
    sheetBody(
      '<label class="cq-search">' + SEARCH_SVG +
        '<input data-cq-msearch type="search" maxlength="60" placeholder="搜歌名 / 歌手…" autocomplete="off">' +
      '</label>' +
      (cur ? '<button type="button" class="cq-now" data-cq-mshare="' + esc(cur.id) + '">' +
        '<span class="cq-mic big" aria-hidden="true">♪</span>' +
        '<span class="cq-main"><em>正在播放</em><b>' + esc(cur.title) + '</b>' +
          (cur.artist ? '<span>' + esc(cur.artist) + '</span>' : '') + '</span>' +
        '<span class="cq-mtag">分享这首</span>' +
      '</button>' : '') +
      '<div class="cq-sec-k">曲库 <span>' + data.list.length + ' 首</span></div>' +
      '<div class="cq-mlist" id="cq-mlist">' + musicRowsHtml() + '</div>'
    );
    sheetFoot('<span class="cq-foot-hint">点一首歌直接发给 ' + esc(qsheet.name) + '</span>');
  }
  function shareMusicFromSheet(id) {
    var s = qsheet;
    if (!s || !s.state.data) return;
    var t = s.state.data.list.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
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

  /* ---------- 雪迹 ---------- */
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
  function renderSnowSheet() {
    if (!qsheet) return;
    qsheet.state = { text: '' };
    sheetHead('雪迹', '写一句话画到雪地上，发给 ' + qsheet.name);
    var chips = snowSuggestions();
    sheetBody(
      '<div class="cq-snow">' +
        '<label class="cq-field">' +
          '<span class="cq-field-top"><em>写在雪地上的话</em><i id="cq-scount">0/30</i></span>' +
          '<input class="cq-snowinput" data-cq-stext type="text" maxlength="30" placeholder="写一句想对 ' + esc(qsheet.name) + ' 说的话…" autocomplete="off">' +
        '</label>' +
        '<p class="cq-hint">最多 30 个字，会保存成一张雪迹作品并直接发到当前聊天。</p>' +
      '</div>' +
      (chips.length ? '<div class="cq-sec-k">随手挑一句</div><div class="cq-chips">' +
        chips.map(function (t) {
          return '<button type="button" class="cq-chip cq-schip" data-cq-schip="' + esc(t) + '">' + esc(t) + '</button>';
        }).join('') + '</div>' : '')
    );
    sheetFoot(
      '<span class="cq-foot-hint">发出后会出现在雪迹作品里</span>' +
      '<button type="button" class="cq-primary" data-cq-ssend>发送雪迹</button>'
    );
  }
  function sendSnowFromSheet() {
    var s = qsheet;
    if (!s) return;
    var inp = s.host.querySelector('[data-cq-stext]');
    var text = String(inp ? inp.value : s.state.text || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!text) {
      toast('先写一句话');
      if (inp) { try { inp.focus(); } catch (e) {} }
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
    function run() {
      var SN = window.YanioSnow;
      if (!SN || typeof SN.quickPayload !== 'function') {
        restore();
        toast('雪迹还没准备好，刷新后再试');
        return;
      }
      SN.quickPayload(text, target.cid, function (payload) {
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
    { k: 'vote', label: '投票' }
  ];
  var WX_TYPE_LABEL = { text: '文字', judge: '判断', single: '单选', multi: '多选', vote: '投票', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' };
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
    return type === 'single' || type === 'vote';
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
  function renderWenxinSheet() {
    if (!qsheet) return;
    qsheet.state = { wtype: 'text', q: '', opts: '', recent: wenxinRecentQuestions(qsheet.cid) };
    sheetHead('问心', '发一张题卡给 ' + qsheet.name);
    var st = qsheet.state;
    sheetBody(
      (st.recent.length ? '<div class="cq-sec-k">从问心记录里挑一张</div><div class="cq-wlist">' +
        st.recent.map(function (q, i) {
          return '<button type="button" class="cq-wrow" data-cq-wuse="' + i + '">' +
            '<span class="cq-wtype">' + esc(WX_TYPE_LABEL[q.qtype] || '题卡') + '</span>' +
            '<span class="cq-main"><b>' + esc(q.qtext) + '</b>' +
              (q.options && q.options.length ? '<em>' + esc(q.options.join(' / ')) + '</em>' : '') +
            '</span>' +
            '<span class="cq-mtag">发送</span>' +
          '</button>';
        }).join('') + '</div><div class="cq-sep"></div>' : '') +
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
      '</div>'
    );
    syncWenxinTypes();
    sheetFoot(
      '<span class="cq-foot-hint">题卡会发到聊天里，对方随机作答</span>' +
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
    var ok = sendToTarget(sheetTarget(), payload);
    if (ok) {
      toast('题卡已发送');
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
    sheetBody(
      '<div class="cq-sec-k">选动作 <span>可多选，最多 5 个</span></div>' +
      '<div class="cq-chips">' + st.groups.map(function (g) {
        return '<button type="button" class="cq-chip' + (g === st.group ? ' on' : '') + '" data-cq-tgroup="' + esc(g) + '">' + esc(g) + '</button>';
      }).join('') + '</div>' +
      '<div class="cq-tgrid">' + inGroup.map(function (a) {
        var on = st.selected.indexOf(a.id) >= 0;
        return '<button type="button" class="cq-tact' + (on ? ' on' : '') + '" data-cq-tact="' + esc(a.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(a.label || a.id) + '</button>';
      }).join('') + '</div>' +
      '<label class="cq-field"><span>留言（可选）</span>' +
        '<input data-cq-tnote type="text" maxlength="120" value="' + esc(st.note || '') + '" placeholder="想对 ' + esc(qsheet.name) + ' 说点什么…">' +
      '</label>'
    );
    paintTouchFoot();
  }
  function paintTouchFoot() {
    if (!qsheet) return;
    var st = qsheet.state;
    var n = st.selected.length;
    sheetFoot(
      '<span class="cq-foot-hint">已选 <b id="cq-tcount">' + n + '</b>/5</span>' +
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
    var sendBtn = s.host.querySelector('[data-cq-tsend]');
    if (sendBtn) sendBtn.disabled = !list.length;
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
    var T = window.YanioTouch;
    if (!T || typeof T.quickRecord !== 'function' || !T.quickRecord(s.cid, ids, note)) {
      toast('触碰没记下来，请重试');
      return;
    }
    var payload = {
      kind: 'touch', text: '[触碰] ' + labels.join('、'),
      touch: { actions: labels, note: note }
    };
    var ok = sendToTarget(sheetTarget(), payload);
    if (ok) {
      toast('已轻轻碰了碰 ' + s.name);
      closeSheet();
    } else {
      toast('发送失败，请重试');
    }
  }

  /* ---------- 面板点击 / 输入 ---------- */
  function onSheetClick(e) {
    if (!qsheet) return;
    var t = e.target.closest ? e.target.closest(
      '[data-cq-close],[data-cq-full],[data-cq-gcat],[data-cq-gopen],[data-cq-gback],[data-cq-gsend],[data-cq-gmore],' +
      '[data-cq-mshare],[data-cq-schip],[data-cq-ssend],[data-cq-wuse],[data-cq-wtype],[data-cq-wsend],' +
      '[data-cq-tgroup],[data-cq-tact],[data-cq-tsend]'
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
        inp.value = txt;
        qsheet.state.text = txt;
        var sc2 = qsheet.host.querySelector('#cq-scount');
        if (sc2) sc2.textContent = String(txt.length) + '/30';
        try { inp.focus(); } catch (err) {}
      }
      qsheet.host.querySelectorAll('[data-cq-schip]').forEach(function (b) {
        b.classList.toggle('on', b === t);
      });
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
      sendWenxinPayload({
        kind: 'wenxin', text: '[问心] ' + q.qtext,
        wenxin: { id: q.id, qtype: q.qtype, qtext: q.qtext, options: q.options || [] }
      });
      return;
    }
    if (t.hasAttribute('data-cq-wtype')) {
      e.preventDefault();
      qsheet.state.wtype = t.getAttribute('data-cq-wtype') || 'text';
      syncWenxinTypes();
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
      if (sc) sc.textContent = String((qsheet.state.text || '').length) + '/30';
      qsheet.host.querySelectorAll('[data-cq-schip]').forEach(function (b) { b.classList.remove('on'); });
    } else if (t.hasAttribute('data-cq-wq')) {
      qsheet.state.q = t.value || '';
    } else if (t.hasAttribute('data-cq-wopts')) {
      qsheet.state.opts = t.value || '';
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
      if (H && typeof H.isInCall === 'function' && H.isInCall()) { toast('通话中，请先点击挂断'); return; }
      if (H && typeof H.startCall === 'function') H.startCall(d.mode === 'video' ? 'video' : 'voice', callCid);
      else toast('通话功能还没准备好');
    }
  });

  document.addEventListener('yanio:contact-switched', closeSheet);
  window.addEventListener('message', function (e) {
    if (e && e.data === 'yanio:hidden') closeSheet();
  });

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
