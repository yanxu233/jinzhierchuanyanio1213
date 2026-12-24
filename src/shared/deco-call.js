/* yanio · 装饰挂机通话（聊天 / 短信 / 动态私信）
   和桌面底栏「通话」是两套东西：不扣话费、不占麦、不弹全屏、也不拦页面切换，
   只在本机挂一条装饰通话（计时 + 挂断）。可以同时挂多条：不同场景 / 不同联系人各自一条，
   挂在顶层页面，切面板、进聊天、查手机时都还在；刷新后按 sessionStorage 续上。
   聊天在 iframe 里，用 postMessage 请求；短信 / 私信直接调 window.YanioDecoCall.start。 */
(function () {
  "use strict";

  var KEY = "yanio.deco-call.v1";
  var MAX = 8;
  var CTX_LABEL = { chat: "聊天", sms: "短信", dm: "私信" };
  var HANG_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z" fill="currentColor" transform="rotate(135 12 12)"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function clockOf(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? h + ":" + pad(m) + ":" + pad(s) : pad(m) + ":" + pad(s);
  }

  /* 聊天 iframe 里（如果哪天真把这个脚本也引进去）：只负责转发给顶层 */
  if (window.parent && window.parent !== window) {
    window.YanioDecoCall = {
      start: function (o) {
        o = o || {};
        try {
          window.parent.postMessage({
            type: "yanio:deco-call", action: "start",
            ctx: String(o.ctx || "chat"), cid: String(o.cid || "ta"), name: String(o.name || "联系人")
          }, "*");
        } catch (e) {}
        return o;
      }
    };
    return;
  }

  var calls = [];
  var layer = null;
  var stack = null;
  var tickTimer = null;

  function load() {
    calls = [];
    try {
      var raw = sessionStorage.getItem(KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) arr = [];
      var now = Date.now();
      var seen = {};
      arr.forEach(function (c) {
        if (!c || !c.ctx || !c.cid || !c.id || !CTX_LABEL[c.ctx]) return;
        if (seen[c.id]) return;
        var at = Number(c.at) || now;
        if (at > now + 60000) at = now;
        if (now - at > 12 * 3600e3) return;
        seen[c.id] = 1;
        calls.push({
          id: String(c.id), ctx: String(c.ctx), cid: String(c.cid),
          name: String(c.name || "联系人").trim().slice(0, 32) || "联系人", at: at
        });
      });
      if (calls.length > MAX) calls = calls.slice(calls.length - MAX);
    } catch (e) { calls = []; }
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(calls)); } catch (e) {}
  }

  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.getElementById("decoCallLayer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "decoCallLayer";
      layer.className = "deco-call-layer";
      layer.hidden = true;
      layer.innerHTML = '<div class="deco-call-stack" id="decoCallStack" role="list" aria-label="挂机通话"></div>';
      document.body.appendChild(layer);
    }
    stack = layer.querySelector(".deco-call-stack");
    if (layer.dataset.bound !== "1") {
      layer.dataset.bound = "1";
      layer.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest("[data-dcall-hang]") : null;
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        var row = b.closest("[data-dcall-id]");
        if (row) end(row.dataset.dcallId);
      });
    }
    return layer;
  }

  /* 当前可见的“屏幕”范围：桌面手机框 / 聊天 iframe 的 .app / 手机视图的机身屏幕。
     只在这块范围里画浮条，桌面宽屏下不会飘到手机框外面。 */
  function activeScreenRect() {
    try {
      var vc = document.getElementById("view-chat");
      var cf = document.getElementById("chat-frame");
      if (vc && !vc.hidden && cf && cf.contentDocument) {
        var app = cf.contentDocument.querySelector(".app");
        if (app) {
          var ar = app.getBoundingClientRect();
          if (ar && ar.width > 0 && ar.height > 0) return ar;
        }
      }
      var vp = document.getElementById("view-phone");
      var pf = document.getElementById("phone-frame");
      if (vp && !vp.hidden && pf && pf.contentDocument) {
        var ps = pf.contentDocument.querySelector(".phone-screen");
        if (ps) {
          var pr = ps.getBoundingClientRect();
          if (pr && pr.width > 0 && pr.height > 0) return pr;
        }
      }
    } catch (e) {}
    var home = document.getElementById("home");
    if (home) {
      var hr = home.getBoundingClientRect();
      if (hr && hr.width > 0 && hr.height > 0) return hr;
    }
    return null;
  }

  /* 浮条落在顶栏下方：聊天顶栏 / 短信顶栏 / 私信顶栏 / 桌面顶栏；找不到就贴顶部 */
  function stackTopIn(rect) {
    try {
      var vc = document.getElementById("view-chat");
      var cf = document.getElementById("chat-frame");
      if (vc && !vc.hidden && cf && cf.contentDocument) {
        var tb = cf.contentDocument.querySelector(".topbar");
        if (tb) return tb.getBoundingClientRect().bottom - rect.top + 8;
      }
      var vp = document.getElementById("view-phone");
      var pf = document.getElementById("phone-frame");
      if (vp && !vp.hidden && pf && pf.contentDocument) {
        var ph = pf.contentDocument.querySelector(".psms-top, .x-top, .topbar, .phone-calls-bar, .app-head");
        if (ph) return ph.getBoundingClientRect().bottom - rect.top + 8;
        return 14;
      }
    } catch (e) {}
    var panel = document.getElementById("panel");
    if (panel && !panel.hidden) {
      var phead = panel.querySelector(".x-top") || panel.querySelector(".panel-bar");
      if (phead) return phead.getBoundingClientRect().bottom - rect.top + 8;
    }
    var head = document.querySelector(".home-top");
    if (head) return head.getBoundingClientRect().bottom - rect.top + 8;
    return 14;
  }

  function syncBox() {
    if (!calls.length) return;
    var L = ensureLayer();
    var r = activeScreenRect();
    if (!r) return;
    var left = Math.round(r.left), top = Math.round(r.top);
    var w = Math.round(r.width), h = Math.round(r.height);
    var st = L.style;
    if (st.left !== left + "px") st.left = left + "px";
    if (st.top !== top + "px") st.top = top + "px";
    if (st.width !== w + "px") st.width = w + "px";
    if (st.height !== h + "px") st.height = h + "px";
    var stTop = Math.round(stackTopIn(r));
    stTop = Math.max(8, Math.min(stTop, Math.max(8, h - 86)));
    if (stack.style.top !== stTop + "px") stack.style.top = stTop + "px";
    var maxH = Math.max(48, h - stTop - 12);
    if (stack.style.maxHeight !== maxH + "px") stack.style.maxHeight = maxH + "px";
  }

  function tick() {
    if (!calls.length) return;
    if (stack) {
      var list = stack.querySelectorAll(".dcall-time");
      for (var i = 0; i < list.length; i++) {
        var at = Number(list[i].dataset.dcallAt) || Date.now();
        list[i].textContent = clockOf((Date.now() - at) / 1000);
      }
    }
    syncBox();
  }
  function startTimer() {
    if (tickTimer) return;
    tickTimer = setInterval(tick, 500);
  }
  function stopTimer() {
    if (!tickTimer) return;
    clearInterval(tickTimer);
    tickTimer = null;
  }

  function pulseRow(id) {
    if (!stack) return;
    var rows = stack.children;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].dataset && rows[i].dataset.dcallId === id) {
        var el = rows[i];
        el.classList.remove("pulse");
        void el.offsetWidth;
        el.classList.add("pulse");
        break;
      }
    }
  }

  function render() {
    var L = ensureLayer();
    if (!calls.length) {
      L.hidden = true;
      stack.innerHTML = "";
      stopTimer();
      return;
    }
    L.hidden = false;
    var now = Date.now();
    stack.innerHTML = calls.map(function (c) {
      return '<div class="dcall" data-dcall-id="' + esc(c.id) + '" role="listitem">' +
        '<span class="dcall-dot" aria-hidden="true"></span>' +
        '<span class="dcall-txt">' +
          '<b class="dcall-name">' + esc(c.name) + '</b>' +
          '<small class="dcall-sub">' + esc(CTX_LABEL[c.ctx] || "通话") + ' · 挂机通话 ' +
            '<time class="dcall-time" data-dcall-at="' + c.at + '">' + clockOf((now - c.at) / 1000) + '</time></small>' +
        '</span>' +
        '<button class="dcall-hang" type="button" data-dcall-hang aria-label="挂断与 ' + esc(c.name) + ' 的通话" title="挂断">' + HANG_IC + '</button>' +
      '</div>';
    }).join("");
    syncBox();
    startTimer();
  }

  function start(o) {
    o = o || {};
    var ctx = String(o.ctx || "");
    if (!CTX_LABEL[ctx]) ctx = "chat";
    var cid = String(o.cid || "ta").slice(0, 96);
    var name = String(o.name || "联系人").trim().slice(0, 32) || "联系人";
    var id = ctx + ":" + cid;
    for (var i = 0; i < calls.length; i++) {
      if (calls[i].id === id) {
        if (calls[i].name !== name) { calls[i].name = name; save(); render(); }
        else pulseRow(id);
        return calls[i];
      }
    }
    if (calls.length >= MAX) calls.shift();
    var c = { id: id, ctx: ctx, cid: cid, name: name, at: Date.now() };
    calls.push(c);
    save();
    render();
    return c;
  }

  function end(id) {
    id = String(id || "");
    if (!id) return false;
    var next = [], removed = false;
    for (var i = 0; i < calls.length; i++) {
      if (calls[i].id === id) removed = true;
      else next.push(calls[i]);
    }
    if (!removed) return false;
    calls = next;
    save();
    render();
    return true;
  }

  function endAll() {
    if (!calls.length) return;
    calls = [];
    save();
    render();
  }

  function active() {
    return calls.map(function (c) {
      return { id: c.id, ctx: c.ctx, cid: c.cid, name: c.name, at: c.at };
    });
  }

  /* 聊天 iframe 发来的请求：只接受来自聊天 / 手机两个 iframe 的消息 */
  window.addEventListener("message", function (e) {
    var d = e && e.data;
    if (!d || d.type !== "yanio:deco-call") return;
    var src = e.source;
    var cf = document.getElementById("chat-frame");
    var pf = document.getElementById("phone-frame");
    var fromFrame = !!(src && ((cf && cf.contentWindow === src) || (pf && pf.contentWindow === src)));
    if (!fromFrame) return;
    if (d.action === "start") start(d);
  });

  window.addEventListener("resize", syncBox);
  window.addEventListener("orientationchange", syncBox);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) syncBox(); });

  load();
  ensureLayer();
  if (calls.length) render();

  window.YanioDecoCall = { start: start, end: end, endAll: endAll, list: active };
})();
