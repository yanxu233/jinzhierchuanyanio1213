/* yanio · 七个聊天框的本地模拟通话
   和桌面底栏「通话」不是一套：不扣话费、不占麦、不开摄像头、不拦切页，也不写通话账本；
   参考言字卡 / 序字卡的通话设计：
   - 从聊天页发起语音 / 视频，全屏呼叫（纸白 + 当前应用淡色），2~5 秒后按 60/15/15/10 掷四档结局
     （接通 / 拒绝 / 未接 / 忙线）；
   - 接通后计时、可在语音 / 视频间切换，右上「—」收成可拖动的小胶囊（点小胶囊还原，可跨页挂着）；
   - TA 也会主动打来（当前停在某个聊天框、未忙线、非免打扰时，每 10~30 分钟 30% 概率，响铃 8~15 秒）；
   - 挂断 / 拒接 / 未接都会往对应联系人的会话补一条居中系统行（各聊天应用各自落库）；
   - 主聊天在 iframe 里，只发 postMessage 请求，界面与落库都由顶层这一份管。
   对外：window.YanioChatCall = { start, choose, incoming, end, active, busy, registerLogger } */
(function () {
  "use strict";

  var APPS = { chat: 1, sms: 1, dm: 1, qchat: 1, vchat: 1, tchat: 1, music: 1 };
  var APP_ACCOUNT = { chat: 'chat', sms: 'sms', dm: 'moments', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: 'music' };
  var OUTCOME_W = [['answer', 60], ['reject', 15], ['miss', 15], ['busy', 10]];
  var RING_MIN_MS = 2000, RING_MAX_MS = 5000;
  var BAD_HOLD_MS = 1300;
  var INCOMING_ROLL_MIN = 10 * 60 * 1000, INCOMING_ROLL_MAX = 30 * 60 * 1000;
  var INCOMING_PROB = 0.30;
  var INCOMING_RING_MIN = 8000, INCOMING_RING_MAX = 15000;
  var EXPRS = ['😌', '🙂', '😊', '🥰', '😗', '🤭', '😴', '😇', '😏', '🥺'];

  var ICON_PHONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16.9v2.6a2 2 0 0 1-2.2 2 19.4 19.4 0 0 1-8.4-3 19 19 0 0 1-5.9-5.9 19.4 19.4 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.6a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_HANG = '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) rotate(135) scale(.72) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16.9v2.6a2 2 0 0 1-2.2 2 19.4 19.4 0 0 1-8.4-3 19 19 0 0 1-5.9-5.9 19.4 19.4 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.6a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></g></svg>';
  var ICON_VIDEO = '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="translate(12 12) scale(1.08) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="1.667" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3"/></g></svg>';

  var loggers = {};
  var call = null;
  var layer = null;
  var layerBound = false;
  var syncTimer = 0;
  var exprTimer = 0;
  var chooseEl = null;
  var miniPos = null;
  var drag = null;
  var suppressClickUntil = 0;
  var nextIncomingAt = Date.now() + rand(INCOMING_ROLL_MIN, INCOMING_ROLL_MAX);

  function rand(a, b) { return a + Math.random() * Math.max(0, b - a); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function fmtDur(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    if (sec >= 3600) return Math.floor(sec / 3600) + ':' + pad(Math.floor((sec % 3600) / 60)) + ':' + pad(sec % 60);
    return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }
  function safeToast(text) {
    try {
      if (window.Home && typeof window.Home.toast === 'function') { window.Home.toast(text); return; }
    } catch (e) {}
    try {
      if (window.Y && window.Y.util && typeof window.Y.util.toast === 'function') { window.Y.util.toast(text); return; }
    } catch (e) {}
  }
  function contacts() {
    try { return (window.Y && window.Y.contacts) || null; } catch (e) { return null; }
  }
  function resolveContact(cid, app, fallbackName) {
    var C = contacts();
    var name = '', avatar = '';
    try {
      if (C && typeof C.name === 'function') name = C.name(cid, APP_ACCOUNT[app] || app) || '';
      if (!name && fallbackName) name = String(fallbackName);
      if (C && typeof C.avatarSrc === 'function') avatar = C.avatarSrc(cid) || '';
    } catch (e) {}
    name = String(name || fallbackName || '联系人').trim().slice(0, 32) || '联系人';
    return { name: name, avatar: avatar };
  }
  function appDark(app) {
    try {
      if (app === 'dm') {
        var raw = JSON.parse(localStorage.getItem('yanio.x.ui.v1') || '{}');
        if (raw && raw.theme === 'dark') return true;
      }
    } catch (e) {}
    try { return document.body.classList.contains('night') || document.documentElement.classList.contains('night'); } catch (e) { return false; }
  }
  function avatarHtml(c, cls) {
    var av = c && c.avatar ? String(c.avatar) : '';
    var initial = esc(String((c && c.name) || '联').slice(0, 1));
    if (av) return '<span class="' + cls + ' has-img"><img src="' + esc(av) + '" alt="" draggable="false"></span>';
    return '<span class="' + cls + '">' + initial + '</span>';
  }

  /* ---------------- 当前屏幕范围（主聊天 / 手机 iframe / 桌面手机框） ---------------- */
  function activeScreenInfo() {
    try {
      var vc = document.getElementById('view-chat');
      var cf = document.getElementById('chat-frame');
      if (vc && !vc.hidden && cf && cf.contentDocument) {
        var app = cf.contentDocument.querySelector('.app');
        if (app) {
          var ar = app.getBoundingClientRect();
          if (ar && ar.width > 0 && ar.height > 0) return { rect: ar, el: app };
        }
      }
      var vp = document.getElementById('view-phone');
      var pf = document.getElementById('phone-frame');
      if (vp && !vp.hidden && pf && pf.contentDocument) {
        var ps = pf.contentDocument.querySelector('.phone-screen');
        if (ps) {
          var pr = ps.getBoundingClientRect();
          if (pr && pr.width > 0 && pr.height > 0) return { rect: pr, el: ps };
        }
      }
    } catch (e) {}
    var home = document.getElementById('home');
    if (home) {
      var hr = home.getBoundingClientRect();
      if (hr && hr.width > 0 && hr.height > 0) return { rect: hr, el: home };
    }
    return { rect: { left: 0, top: 0, width: window.innerWidth || 390, height: window.innerHeight || 844, right: window.innerWidth || 390, bottom: window.innerHeight || 844 }, el: null };
  }
  function rectOf(r) {
    return {
      left: r.left, top: r.top, width: r.width, height: r.height,
      right: r.left + r.width, bottom: r.top + r.height
    };
  }
  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.getElementById('chatCallLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'chatCallLayer';
      layer.className = 'cc-layer';
      layer.hidden = true;
      document.body.appendChild(layer);
    }
    if (!layerBound) {
      layerBound = true;
      layer.addEventListener('click', onLayerClick);
      layer.addEventListener('pointerdown', onLayerPointerDown);
    }
    return layer;
  }
  function syncBox() {
    if (!call) return;
    var L = ensureLayer();
    var info = activeScreenInfo();
    var r = rectOf(info.rect);
    var st = L.style;
    st.left = Math.round(r.left) + 'px';
    st.top = Math.round(r.top) + 'px';
    st.width = Math.round(r.width) + 'px';
    st.height = Math.round(r.height) + 'px';
    var radius = '0px';
    try {
      if (info.el && window.getComputedStyle) radius = window.getComputedStyle(info.el).borderRadius || '0px';
    } catch (e) {}
    st.borderRadius = radius;
    L.dataset.ccApp = call.app;
    L.dataset.ccDark = appDark(call.app) ? '1' : '0';
    if (call.minimized) clampMini();
  }
  function clampMini() {
    if (!layer || !call || !call.minimized) return;
    var mini = layer.querySelector('.cc-mini');
    if (!mini) return;
    var W = layer.clientWidth || 390, H = layer.clientHeight || 844;
    var w = mini.offsetWidth || 190, h = mini.offsetHeight || 52;
    if (!miniPos) miniPos = { x: Math.max(8, W - w - 12), y: 64 };
    miniPos.x = Math.max(8, Math.min(W - w - 8, miniPos.x));
    miniPos.y = Math.max(8, Math.min(H - h - 8, miniPos.y));
    mini.style.left = Math.round(miniPos.x) + 'px';
    mini.style.top = Math.round(miniPos.y) + 'px';
  }

  /* ---------------- 状态文字 / 声音 ---------------- */
  function ringSound(video) {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.ringStart === 'function') window.YanioSystem.ringStart(!!video);
    } catch (e) {}
  }
  function stopRingSound() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.ringStop === 'function') window.YanioSystem.ringStop();
    } catch (e) {}
  }
  function pickOutcome() {
    var sum = 0;
    OUTCOME_W.forEach(function (x) { sum += x[1]; });
    var r = Math.random() * sum;
    for (var i = 0; i < OUTCOME_W.length; i++) {
      r -= OUTCOME_W[i][1];
      if (r < 0) return OUTCOME_W[i][0];
    }
    return 'answer';
  }
  function modeLabel(mode) { return mode === 'video' ? '视频通话' : '语音通话'; }
  function badText(outcome, incoming) {
    if (outcome === 'reject') return incoming ? '已拒绝来电' : '对方已拒绝';
    if (outcome === 'miss') return incoming ? '未接来电' : '对方无应答';
    if (outcome === 'busy') return '对方忙线中';
    if (outcome === 'cancel') return incoming ? '已拒绝来电' : '已取消';
    return '通话结束';
  }
  function statusLine(c) {
    if (!c) return '';
    if (c.state === 'calling') return '正在呼叫…';
    if (c.state === 'ringing') return '邀请你' + (c.mode === 'video' ? '视频' : '语音') + '通话';
    if (c.state === 'connected') return '通话中';
    if (c.state === 'bad') return c.badLabel || badText(c.outcome, c.incoming);
    return '';
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var L = ensureLayer();
    if (!call) {
      L.hidden = true;
      L.innerHTML = '';
      stopSyncTimer();
      stopExprTimer();
      return;
    }
    L.hidden = false;
    L.dataset.ccApp = call.app;
    L.dataset.ccDark = appDark(call.app) ? '1' : '0';
    if (call.minimized) renderMini(L);
    else renderFull(L);
    syncBox();
    startSyncTimer();
  }
  function renderFull(L) {
    var c = call;
    var kind = modeLabel(c.mode);
    var status = statusLine(c);
    var timer = c.connectAt ? fmtDur((Date.now() - c.connectAt) / 1000) : '00:00';
    var actions = '';
    if (c.state === 'ringing' && c.incoming) {
      actions =
        '<button type="button" class="cc-btn cc-btn-reject" data-cc="reject" aria-label="拒绝来电"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>拒绝</em></button>' +
        '<button type="button" class="cc-btn cc-btn-answer" data-cc="answer" aria-label="接听来电"><span class="cc-btn-ic">' + ICON_PHONE + '</span><em>接听</em></button>';
    } else if (c.state === 'connected') {
      actions =
        '<button type="button" class="cc-btn" data-cc="mode" aria-label="切换通话方式"><span class="cc-btn-ic">' + (c.mode === 'video' ? ICON_PHONE : ICON_VIDEO) + '</span><em>' + (c.mode === 'video' ? '语音' : '视频') + '</em></button>' +
        '<button type="button" class="cc-btn cc-btn-hang" data-cc="hang" aria-label="挂断"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>挂断</em></button>';
    } else if (c.state === 'calling') {
      actions =
        '<button type="button" class="cc-btn cc-btn-hang" data-cc="hang" aria-label="取消呼叫"><span class="cc-btn-ic">' + ICON_HANG + '</span><em>取消</em></button>';
    }
    L.innerHTML =
      '<div class="cc-screen' + (c.incoming ? ' is-incoming' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(kind) + ' · ' + esc(c.name) + '" data-state="' + esc(c.state) + '" data-mode="' + esc(c.mode) + '">' +
        '<div class="cc-bg" aria-hidden="true"></div>' +
        '<header class="cc-head">' +
          '<span class="cc-kind">' + esc(kind) + '</span>' +
          (c.state === 'calling' || c.state === 'connected' || c.state === 'ringing'
            ? '<button type="button" class="cc-min" data-cc="min" aria-label="收成小窗" title="收成小窗">—</button>'
            : '<span class="cc-min-pad" aria-hidden="true"></span>') +
        '</header>' +
        '<div class="cc-stage">' +
          '<div class="cc-avatar-wrap">' +
            '<span class="cc-ring r1" aria-hidden="true"></span>' +
            '<span class="cc-ring r2" aria-hidden="true"></span>' +
            avatarHtml(c, 'cc-avatar') +
            '<span class="cc-expr" aria-hidden="true"></span>' +
          '</div>' +
          '<div class="cc-name">' + esc(c.name) + '</div>' +
          '<div class="cc-status">' + esc(status) + '</div>' +
          '<div class="cc-timer"' + (c.connectAt ? '' : ' hidden') + '>' + timer + '</div>' +
          '<div class="cc-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
        '</div>' +
        (c.mode === 'video'
          ? '<div class="cc-me" aria-hidden="true"><span class="cc-me-face">我</span><em>你</em></div>'
          : '') +
        '<div class="cc-actions">' + actions + '</div>' +
        '<div class="cc-tip">本地模拟通话 · 不采集麦克风与摄像头</div>' +
      '</div>';
    if (c.mode === 'video' && c.expr) paintExpr(c.expr);
  }
  function renderMini(L) {
    var c = call;
    var status = statusLine(c);
    var timer = c.connectAt ? fmtDur((Date.now() - c.connectAt) / 1000) : '';
    var sub = c.state === 'connected'
      ? ((c.mode === 'video' ? '视频' : '语音') + ' · <time class="cc-mini-time">' + timer + '</time>')
      : esc(status);
    L.innerHTML =
      '<div class="cc-mini" data-state="' + esc(c.state) + '" data-mode="' + esc(c.mode) + '" role="button" tabindex="0" aria-label="展开通话">' +
        avatarHtml(c, 'cc-mini-ava') +
        '<span class="cc-mini-main"><b>' + esc(c.name) + '</b><em><i class="cc-mini-dot" aria-hidden="true"></i>' + sub + '</em></span>' +
        '<button type="button" class="cc-mini-hang" data-cc="hang" aria-label="挂断" title="挂断">' + ICON_HANG + '</button>' +
      '</div>';
    var mini = L.querySelector('.cc-mini');
    if (mini) {
      mini.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); expand(); }
      });
    }
  }
  function paintExpr(val) {
    if (!layer) return;
    var el = layer.querySelector('.cc-expr');
    if (!el) return;
    el.textContent = val || '';
    el.classList.toggle('on', !!val);
    if (val) {
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }
  function updateTimers() {
    if (!call) return;
    if (layer && !call.minimized && layer.isConnected) {
      var t = layer.querySelector('.cc-timer');
      if (t && call.connectAt) {
        t.hidden = false;
        t.textContent = fmtDur((Date.now() - call.connectAt) / 1000);
      }
    } else if (layer && call.minimized) {
      var mt = layer.querySelector('.cc-mini-time');
      if (mt && call.connectAt) mt.textContent = fmtDur((Date.now() - call.connectAt) / 1000);
    }
  }
  function startSyncTimer() {
    if (syncTimer) return;
    syncTimer = setInterval(function () {
      updateTimers();
      syncBox();
    }, 400);
  }
  function stopSyncTimer() {
    if (!syncTimer) return;
    clearInterval(syncTimer);
    syncTimer = 0;
  }
  function startExprTimer() {
    stopExprTimer();
    if (!call || call.mode !== 'video') return;
    var roll = function () {
      if (!call || call.mode !== 'video' || call.state !== 'connected') return;
      var idx = Math.floor(Math.random() * EXPRS.length);
      var prev = call.expr;
      var val = EXPRS[idx];
      if (val === prev) val = EXPRS[(idx + 1) % EXPRS.length];
      call.expr = val;
      paintExpr(val);
    };
    roll();
    exprTimer = setInterval(roll, 7000 + Math.round(Math.random() * 4000));
  }
  function stopExprTimer() {
    if (!exprTimer) return;
    clearInterval(exprTimer);
    exprTimer = 0;
  }

  /* ---------------- 呼叫状态机 ---------------- */
  function clearCallTimers() {
    if (!call) return;
    if (call.ringTimer) { clearTimeout(call.ringTimer); call.ringTimer = 0; }
    if (call.badTimer) { clearTimeout(call.badTimer); call.badTimer = 0; }
    if (call.incomingTimer) { clearTimeout(call.incomingTimer); call.incomingTimer = 0; }
  }
  function connect() {
    if (!call) return;
    clearCallTimers();
    stopRingSound();
    call.state = 'connected';
    call.connectAt = Date.now();
    call.outcome = 'answer';
    call.badLabel = '';
    call.expr = '';
    render();
    if (call.mode === 'video') startExprTimer();
  }
  function showBad(outcome) {
    if (!call) return;
    clearCallTimers();
    stopRingSound();
    stopExprTimer();
    call.state = 'bad';
    call.outcome = outcome;
    call.badLabel = badText(outcome, call.incoming);
    render();
    call.badTimer = setTimeout(function () { finish(); }, BAD_HOLD_MS);
  }
  function finish() {
    if (!call) return;
    var c = call;
    clearCallTimers();
    stopRingSound();
    stopExprTimer();
    stopSyncTimer();
    call = null;
    miniPos = null;
    if (layer) {
      layer.hidden = true;
      layer.innerHTML = '';
    }
    var dur = c.connectAt ? Math.max(0, Math.round((Date.now() - c.connectAt) / 1000)) : 0;
    var outcome = c.connectAt ? 'answer' : (c.outcome || (c.incoming ? 'miss' : 'cancel'));
    var label = modeLabel(c.mode);
    var text = '';
    if (c.connectAt) text = label + ' · ' + fmtDur(dur);
    else if (outcome === 'cancel') text = '已取消' + label;
    else if (outcome === 'reject') text = label + ' · ' + (c.incoming ? '已拒绝来电' : '已拒绝');
    else if (outcome === 'miss') text = label + ' · ' + (c.incoming ? '未接来电' : '未接听');
    else if (outcome === 'busy') text = label + ' · 忙线中';
    else text = label + ' · 已结束';
    emitLog({
      app: c.app, cid: c.cid, name: c.name, text: text, at: Date.now(),
      mode: c.mode, outcome: outcome, durationSec: dur, incoming: !!c.incoming
    });
  }
  function emitLog(info) {
    var fn = loggers[info.app];
    if (typeof fn === 'function') {
      try { fn(info); } catch (e) { try { console.warn('[yanio] chat-call log failed', e); } catch (_) {} }
    }
  }
  function checkBusy() {
    if (call) {
      if (call.minimized) expand();
      return true;
    }
    try {
      if (window.Home && typeof window.Home.isInCall === 'function' && window.Home.isInCall()) {
        safeToast('通话中，请先点击挂断');
        return true;
      }
    } catch (e) {}
    return false;
  }
  function start(opts) {
    opts = opts || {};
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    if (checkBusy()) return false;
    var cid = String(opts.cid || 'ta').slice(0, 96) || 'ta';
    var info = resolveContact(cid, app, opts.name);
    var mode = opts.mode === 'video' ? 'video' : 'voice';
    call = {
      app: app, cid: cid, name: info.name, avatar: info.avatar,
      mode: mode, state: 'calling', incoming: false,
      outcome: '', badLabel: '', expr: '',
      startAt: Date.now(), connectAt: 0,
      minimized: false,
      ringTimer: 0, badTimer: 0, incomingTimer: 0
    };
    miniPos = null;
    render();
    ringSound(mode === 'video');
    var wait = Math.round(rand(RING_MIN_MS, RING_MAX_MS));
    call.ringTimer = setTimeout(function () {
      if (!call || call.state !== 'calling') return;
      var out = pickOutcome();
      if (out === 'answer') connect();
      else showBad(out);
    }, wait);
    return true;
  }
  function incoming(opts) {
    opts = opts || {};
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    if (checkBusy()) return false;
    var cid = String(opts.cid || 'ta').slice(0, 96) || 'ta';
    var info = resolveContact(cid, app, opts.name);
    var mode = opts.mode === 'video' ? 'video' : 'voice';
    call = {
      app: app, cid: cid, name: info.name, avatar: info.avatar,
      mode: mode, state: 'ringing', incoming: true,
      outcome: '', badLabel: '', expr: '',
      startAt: Date.now(), connectAt: 0,
      minimized: false,
      ringTimer: 0, badTimer: 0, incomingTimer: 0
    };
    miniPos = null;
    render();
    ringSound(mode === 'video');
    var wait = Math.round(rand(INCOMING_RING_MIN, INCOMING_RING_MAX));
    call.incomingTimer = setTimeout(function () {
      if (!call || call.state !== 'ringing') return;
      showBad('miss');
    }, wait);
    return true;
  }
  function expand() {
    if (!call || !call.minimized) return;
    call.minimized = false;
    render();
    if (call.mode === 'video' && call.state === 'connected') startExprTimer();
  }
  function minimize() {
    if (!call || call.state === 'bad') return;
    call.minimized = true;
    stopExprTimer();
    render();
  }
  function toggleMode() {
    if (!call || call.state !== 'connected') return;
    call.mode = call.mode === 'video' ? 'voice' : 'video';
    call.expr = '';
    if (call.mode === 'video') startExprTimer();
    else stopExprTimer();
    render();
  }
  function answer() {
    if (!call || call.state !== 'ringing' || !call.incoming) return;
    connect();
  }
  function reject() {
    if (!call || call.state !== 'ringing' || !call.incoming) return;
    showBad('reject');
  }
  function hangup() {
    if (!call) return;
    if (call.state === 'bad') { finish(); return; }
    if (call.state === 'ringing' && call.incoming) { showBad('reject'); return; }
    if (call.state === 'connected') { finish(); return; }
    if (call.state === 'calling') { call.outcome = 'cancel'; finish(); }
  }

  /* ---------------- 交互（按钮 / 拖动） ---------------- */
  function onLayerClick(e) {
    if (!call || !layer) return;
    if (call.minimized && Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    var t = e.target && e.target.closest ? e.target.closest('[data-cc]') : null;
    if (!t) {
      if (call.minimized && e.target.closest && e.target.closest('.cc-mini')) expand();
      return;
    }
    if (e.target.closest('.cc-mini-hang')) { e.preventDefault(); e.stopPropagation(); hangup(); return; }
    var act = t.getAttribute('data-cc');
    if (act === 'min') { e.preventDefault(); minimize(); return; }
    if (act === 'hang') { e.preventDefault(); hangup(); return; }
    if (act === 'answer') { e.preventDefault(); answer(); return; }
    if (act === 'reject') { e.preventDefault(); reject(); return; }
    if (act === 'mode') { e.preventDefault(); toggleMode(); return; }
  }
  function onLayerPointerDown(e) {
    if (!call || !call.minimized || !layer) return;
    var mini = e.target.closest ? e.target.closest('.cc-mini') : null;
    if (!mini) return;
    if (e.target.closest && e.target.closest('button')) return;
    if (e.button != null && e.button !== 0) return;
    drag = {
      id: e.pointerId, sx: e.clientX, sy: e.clientY,
      ox: miniPos ? miniPos.x : mini.offsetLeft,
      oy: miniPos ? miniPos.y : mini.offsetTop,
      moved: false, mini: mini
    };
    try { mini.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
  }
  function onDragMove(e) {
    if (!drag || (drag.id != null && e.pointerId !== drag.id)) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = true;
    var W = layer ? layer.clientWidth : 390, H = layer ? layer.clientHeight : 844;
    var w = drag.mini.offsetWidth || 190, h = drag.mini.offsetHeight || 52;
    var x = Math.max(8, Math.min(W - w - 8, drag.ox + dx));
    var y = Math.max(8, Math.min(H - h - 8, drag.oy + dy));
    miniPos = { x: x, y: y };
    drag.mini.style.left = Math.round(x) + 'px';
    drag.mini.style.top = Math.round(y) + 'px';
    e.preventDefault();
  }
  function onDragEnd(e) {
    if (!drag) return;
    var moved = drag.moved;
    if (drag.mini) { try { drag.mini.releasePointerCapture(drag.id); } catch (err) {} }
    drag = null;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);
    if (moved) suppressClickUntil = Date.now() + 320;
    else expand();
  }

  /* ---------------- 通话方式选择小气泡（短信 / 私信顶栏话筒用） ---------------- */
  function closeChoose() {
    if (chooseEl && chooseEl.parentNode) chooseEl.parentNode.removeChild(chooseEl);
    chooseEl = null;
    document.removeEventListener('pointerdown', onChooseDown, true);
    document.removeEventListener('keydown', onChooseKey, true);
    window.removeEventListener('resize', closeChoose);
  }
  function onChooseDown(e) {
    if (chooseEl && !chooseEl.contains(e.target)) closeChoose();
  }
  function onChooseKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); closeChoose(); }
  }
  function choose(anchor, opts) {
    opts = opts || {};
    if (checkBusy()) return false;
    closeChoose();
    var app = String(opts.app || 'chat');
    if (!APPS[app]) app = 'chat';
    var cid = String(opts.cid || 'ta');
    var info = resolveContact(cid, app, opts.name);
    var el = document.createElement('div');
    el.className = 'cc-choose';
    el.dataset.ccApp = app;
    el.dataset.ccDark = appDark(app) ? '1' : '0';
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', '给 ' + info.name + ' 打电话');
    el.innerHTML =
      '<button type="button" class="cc-choose-btn" data-cc-mode="voice" role="menuitem"><span class="cc-choose-ic">' + ICON_PHONE + '</span><span class="cc-choose-tx"><b>语音通话</b><em>打个电话给 ' + esc(info.name) + '</em></span></button>' +
      '<button type="button" class="cc-choose-btn" data-cc-mode="video" role="menuitem"><span class="cc-choose-ic">' + ICON_VIDEO + '</span><span class="cc-choose-tx"><b>视频通话</b><em>面对面聊一会儿</em></span></button>';
    document.body.appendChild(el);
    chooseEl = el;
    var sr = rectOf(activeScreenInfo().rect);
    var ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: sr.left + 12, right: sr.left + 48, top: sr.top + 48, bottom: sr.top + 84 };
    var w = el.offsetWidth || 210, h = el.offsetHeight || 112;
    var left = ar.right - w;
    if (left < sr.left + 8) left = ar.left;
    left = Math.max(sr.left + 8, Math.min(sr.right - w - 8, left));
    var top = ar.bottom + 8;
    if (top + h > sr.bottom - 8) top = Math.max(sr.top + 8, ar.top - h - 8);
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-cc-mode]') : null;
      if (!b) return;
      var mode = b.getAttribute('data-cc-mode') === 'video' ? 'video' : 'voice';
      closeChoose();
      start({ app: app, cid: cid, name: info.name, mode: mode });
    });
    setTimeout(function () {
      document.addEventListener('pointerdown', onChooseDown, true);
      document.addEventListener('keydown', onChooseKey, true);
      window.addEventListener('resize', closeChoose);
    }, 0);
    return true;
  }

  /* ---------------- TA 主动来电（停在聊天框、未忙线、非免打扰时才有机会） ---------------- */
  function activeBoxCid(app, C) {
    var list = C && typeof C.list === 'function' ? (C.list() || []) : [];
    var view = window.Home && window.Home.chatboxView;
    if (view && typeof view[app] === 'function') {
      for (var i = 0; i < list.length; i++) {
        var id = list[i] && list[i].id;
        if (!id) continue;
        try { if (view[app](id)) return String(id); } catch (e) {}
      }
    }
    return '';
  }
  function activeChatContext() {
    try {
      var vc = document.getElementById('view-chat');
      if (vc && !vc.hidden) {
        var C = contacts();
        var cid = C && typeof C.activeId === 'function' ? C.activeId() : 'ta';
        if (C && typeof C.accountOn === 'function' && !C.accountOn(cid, 'chat')) return null;
        return { app: 'chat', cid: String(cid || 'ta') };
      }
      var vp = document.getElementById('view-phone');
      if (vp && !vp.hidden) return null;
      var panel = document.getElementById('panel');
      if (!panel || panel.hidden) return null;
      var map = {
        sms: { app: 'sms', ctx: 'sms' }, moments: { app: 'dm', ctx: 'dm' },
        qchat: { app: 'qchat' }, vchat: { app: 'vchat' }, tchat: { app: 'tchat' }, music: { app: 'music' }
      };
      var info = map[panel.dataset.app];
      if (!info) return null;
      var CC = contacts();
      if (!CC) return null;
      var cid2 = info.ctx && CC.contextId ? CC.contextId(info.ctx) : (activeBoxCid(info.app, CC) || CC.activeId());
      if (!cid2) return null;
      if (CC.accountOn && !CC.accountOn(cid2, APP_ACCOUNT[info.app])) return null;
      return { app: info.app, cid: String(cid2) };
    } catch (e) { return null; }
  }
  function maybeIncoming() {
    if (call) return;
    try { if (window.Home && typeof window.Home.isInCall === 'function' && window.Home.isInCall()) return; } catch (e) {}
    if (document.hidden) return;
    try { if (window.Y && window.Y.system && typeof window.Y.system.isDnd === 'function' && window.Y.system.isDnd()) return; } catch (e) {}
    var gate = document.getElementById('beta-gate');
    if (gate && !gate.hidden) return;
    var ctx = activeChatContext();
    if (!ctx) return;
    if (Math.random() > INCOMING_PROB) return;
    incoming({ app: ctx.app, cid: ctx.cid, mode: 'voice' });
  }
  setInterval(function () {
    if (Date.now() < nextIncomingAt) return;
    nextIncomingAt = Date.now() + Math.round(rand(INCOMING_ROLL_MIN, INCOMING_ROLL_MAX));
    maybeIncoming();
  }, 30000);

  /* ---------------- 落系统行：主聊天由顶层直接写（会话可能在后台 / iframe 未开） ---------------- */
  function logChat(info) {
    var C = contacts();
    if (!C || typeof C.chatDoc !== 'function' || typeof C.saveChatDoc !== 'function') return;
    try {
      var doc = C.chatDoc(info.cid);
      if (!doc) return;
      if (!Array.isArray(doc.messages)) doc.messages = [];
      doc.messages.push({
        id: 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        from: 'sys', kind: 'call', text: info.text, at: info.at
      });
      C.saveChatDoc(info.cid, doc);
    } catch (e) {}
    try {
      var cf = document.getElementById('chat-frame');
      if (cf && cf.contentWindow) cf.contentWindow.postMessage({ type: 'yanio:chat-sync' }, '*');
    } catch (e) {}
  }
  loggers.chat = logChat;

  document.addEventListener('keydown', function (e) {
    if (!call || chooseEl) return;
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    hangup();
  }, true);
  window.addEventListener('resize', function () { if (call) syncBox(); });
  window.addEventListener('orientationchange', function () { if (call) syncBox(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && call) syncBox(); });

  window.YanioChatCall = {
    start: start,
    choose: choose,
    incoming: incoming,
    end: hangup,
    expand: expand,
    minimize: minimize,
    active: function () {
      return call ? {
        app: call.app, cid: call.cid, name: call.name, mode: call.mode,
        state: call.state, incoming: !!call.incoming, minimized: !!call.minimized,
        connectAt: call.connectAt || 0
      } : null;
    },
    busy: function () { return !!call; },
    registerLogger: function (app, fn) {
      if (APPS[app] && typeof fn === 'function') loggers[app] = fn;
    }
  };
})();
