/* ============================================================
   真机适配 · 可视区 / 软键盘
   ------------------------------------------------------------
   病根：不同内核对软键盘的让位方式不一样——
     · resizes-visual ：布局视口 / 100dvh 不动，只缩 visualViewport；
     · resizes-content：布局视口 / 100dvh 自己就缩到键盘上方。
   旧口径拿「缓存的 100dvh」减「当前的 visualViewport」，在
   resizes-content 内核上会先算出一个假键盘高度，等缓存失效又归零，
   页面一上一下地抽搐；又拿 visualViewport.offsetTop 去移 .view-frame /
   .panel 的 top，iOS 键盘动画期 offsetTop 会瞬时跳一下再回 0，顶栏跟着跳。

   统一口径（不按机型 / UA 分支，按实时测量自适应）：
     · 静止基线 restLayoutH / restViewBottom 只在没有键盘时记录，
       宽度变化（转屏 / 分屏）重置；
     · visShrink    = 静止可视区高 - 当前可视区高（键盘一共占了多少）；
     · --kb         = max(0, 当前 100dvh - 当前可视区高)：给相对布局口定位的浮层补缺口；
     · --app-h      = 当前可视区像素高（visualViewport.height）：键盘期 .home /
       .view-frame 直接按它定高，布局口 / 100dvh 自己就不准的机型也不留灰带；
     · offsetTop 不参与补偿计算，也不驱动布局位移，只用于把焦点框滚进可视带；
     · 首次从 0 跳到正值先记一拍，下一帧仍成立才写入——挡住
       「可视区先缩、布局口下一帧才缩」的交错帧假峰。
     · 顶层算出 --kb 并把「已经补了多少」广播给 iframe，iframe 不重复补。
     · 没有 visualViewport 的老浏览器整段空转，页面和从前一样。
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var vv = window.visualViewport || null;
  var kb = 0, last = -1, queued = false, pendingPx = -1, pendingFrame = -1;
  /* 当前可视区高度（--app-h）：键盘期 .home / .view-frame 直接按它定高。
     某些内核 100dvh / 布局口本身就和实际可视区差一截（工具栏收起或键盘弹起时），
     只靠 calc(100dvh - --kb) 消不掉那截，直接给像素高度最稳。 */
  var appH = -1;
  /* 同一帧可能有多个 rAF 回调（schedule / trackTick）各自调 measure，
     用回调时间戳划帧，保证「下一拍确认」真的是下一帧，不是同一帧的第二次调用。 */
  var frameSeq = 0, lastRafTs = null;
  function onFrame(ts) {
    /* 老内核的 rAF 不传时间戳：退化为每次回调递增，绝不让首帧确认卡死 --kb */
    if (ts == null || ts !== lastRafTs) { lastRafTs = ts; frameSeq++; }
  }
  /* 没有键盘时的静止基线：只在这里记，键盘动画期不碰 */
  var restLayoutH = 0, restViewBottom = 0, lastVvW = 0;
  var lastViewBottom = 0;
  /* 键盘是否真的占着屏幕：写 html.kb-open，底部页签据此收起，别再顶在键盘上方 */
  var kbOpen = false;
  /* 聊天 / 查手机是 iframe：顶层把键盘总高与「顶层已补的高度」广播进来。
     顶层容器已让位时 iframe 不再补第二份，只同步 html.kb-open 状态。 */
  var parentKb = 0, parentPad = 0, parentKbOpen = false;
  var isFrame = false;
  try { isFrame = window.parent && window.parent !== window; } catch (e) { isFrame = true; }

  /* ---------- 安全区（刘海 / 底部横条） ----------
     iOS 独立窗口里 iframe 内的 env(safe-area-inset-*) 经常是 0，
     聊天 / 查手机的顶栏、输入栏就会钻进刘海或底部横条。
     顶层用探针读出真实 env 并广播进 iframe；同时统一写成 --safe-* 变量，
     样式里一律走 var(--safe-*, env(...))，老浏览器不支持 env 时也能拿到 0。 */
  var safeState = { t: -1, r: -1, b: -1, l: -1 };
  var safeParent = null;
  var safeLastMsg = '';
  function readEnvSafe() {
    var p = document.createElement('div');
    p.setAttribute('aria-hidden', 'true');
    p.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;z-index:-1;' +
      'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
    (document.body || root).appendChild(p);
    var cs = null;
    try { cs = getComputedStyle(p); } catch (e) {}
    var out = { t: 0, r: 0, b: 0, l: 0 };
    if (cs) {
      out.t = parseFloat(cs.paddingTop) || 0;
      out.r = parseFloat(cs.paddingRight) || 0;
      out.b = parseFloat(cs.paddingBottom) || 0;
      out.l = parseFloat(cs.paddingLeft) || 0;
    }
    if (p.parentNode) p.parentNode.removeChild(p);
    return out;
  }
  function refreshSafe() {
    var local = readEnvSafe();
    var t = local.t, r = local.r, b = local.b, l = local.l;
    if (safeParent) {
      /* 取较大值：iframe 自己能拿到 env 就不叠加，拿不到就吃父页面量到的 */
      t = Math.max(t, safeParent.t);
      r = Math.max(r, safeParent.r);
      b = Math.max(b, safeParent.b);
      l = Math.max(l, safeParent.l);
    }
    t = Math.round(t); r = Math.round(r); b = Math.round(b); l = Math.round(l);
    if (t === safeState.t && r === safeState.r && b === safeState.b && l === safeState.l) return;
    safeState = { t: t, r: r, b: b, l: l };
    root.style.setProperty('--safe-t', t + 'px');
    root.style.setProperty('--safe-r', r + 'px');
    root.style.setProperty('--safe-b', b + 'px');
    root.style.setProperty('--safe-l', l + 'px');
    /* 安全区继续往本页的子 iframe 传：查手机里还嵌着一层聊天页，
       以前这里只顶层广播，嵌套聊天页拿不到刘海安全区 */
    broadcastSafe();
  }
  function extractSafe(target) {
    if (!target) return;
    try {
      target.postMessage({ type: 'yanio:safe', t: safeState.t, r: safeState.r, b: safeState.b, l: safeState.l }, '*');
    } catch (e) {}
  }
  function broadcastSafe(force) {
    var key = [safeState.t, safeState.r, safeState.b, safeState.l].join(',');
    if (!force && key === safeLastMsg) return;
    safeLastMsg = key;
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try {
        frames[i].contentWindow.postMessage({
          type: 'yanio:safe', t: safeState.t, r: safeState.r, b: safeState.b, l: safeState.l
        }, '*');
      } catch (e) {}
    }
  }
  function replySafe(target) {
    if (!target) return;
    refreshSafe();
    extractSafe(target);
  }

  /* ---------- 触屏标记 / 禁手势缩放 ---------- */
  var touch = false;
  try {
    touch = window.matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  } catch (e) {}
  if (touch) root.classList.add('touch');

  /* ---------- iOS 输入法复位（切去别的 App 再切回） ----------
     iOS（含主屏独立应用）在输入框仍保持焦点时切后台，回来系统会把键盘直接恢复，
     但中文输入法的组字 / 候选状态是坏的：拼音打出来只有字母、不出候选，字上不了屏。
     这是系统键盘 / WebKit 的既有问题，改 input 属性救不回来；可靠的做法是离开页面时
     主动 blur 掉正在编辑的输入框，拆掉这次键盘会话，回来后再点输入框弹出新的正常键盘。
     只对 Apple 触屏设备生效，安卓 / 桌面切回仍保持原样；也不动键盘让位口径。 */
  var nav = (typeof navigator !== 'undefined') ? navigator : null;
  var ua = (nav && nav.userAgent) || '';
  var appleTouch = /iP(hone|ad|od)/.test(ua) ||
    (/Macintosh/.test(ua) && (((nav && nav.maxTouchPoints) || 0) > 1 || ('ontouchstart' in window)));
  function blurEditing() {
    if (!appleTouch) return false;
    var el = document.activeElement;
    if (!editable(el)) return false;
    try { el.blur(); } catch (e) {}
    return true;
  }

  /* 主题色跟着夜间模式走（序字卡同款）：深色页面配浅色地址栏在手机上很突兀 */
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function syncTheme() {
    if (!themeMeta) return;
    var dark = root.classList.contains('night') || root.getAttribute('data-theme') === 'dark';
    var want = dark ? '#10110e' : '#f0f0f0';
    if (themeMeta.getAttribute('content') !== want) themeMeta.setAttribute('content', want);
  }
  try {
    new MutationObserver(syncTheme).observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  } catch (e) {}
  syncTheme();

  /* 整套 UI 按视口宽度画，放大一次就错位：手势缩放与双击缩放都关掉。
     输入框里的双击保留（选词要用）。 */
  if (touch) {
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('dblclick', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('input,textarea,[contenteditable]')) return;
      e.preventDefault();
    }, true);
  }

  /* 量 100dvh 的探针：不直接信 innerHeight（见文件头口径） */
  var probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:0;top:0;width:1px;height:100vh;height:100dvh;visibility:hidden;pointer-events:none;z-index:-1';
  (document.body || root).appendChild(probe);

  function editable(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName ? el.tagName.toLowerCase() : '';
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  }

  function nearEditable(t) {
    if (!t || t.nodeType !== 1) return false;
    if (editable(t)) return true;
    try { return !!(t.closest && t.closest('label,input,textarea,select,[contenteditable]')); } catch (e) { return false; }
  }

  /* 焦点在 iframe 里时，顶层看到的 activeElement 就是 <iframe>：
     聊天 / 查手机是 iframe，键盘弹在里面，顶层也得照常补偿。 */
  function focusLike() {
    var a = document.activeElement;
    if (!a) return false;
    if (editable(a)) return true;
    var tag = a.tagName ? a.tagName.toLowerCase() : '';
    return tag === 'iframe' || tag === 'frame';
  }

  /* 当前 100dvh：每帧现读，绝不拿旧缓存跟新 visualViewport 做差 */
  function dynamicHeight() {
    var h = probe.getBoundingClientRect().height;
    return h > 0 ? h : (window.innerHeight || 0);
  }

  /* 补偿量只认「可视区高度」：offsetTop 是页面平移，不是让位量，
     iOS 键盘动画期它会瞬时跳一下再回 0，混进来就会让 --kb 一上一下。 */
  function visibleHeight() {
    if (vv) return vv.height;
    return window.innerHeight || 0;
  }
  /* 把焦点框滚进可视带时才需要带上 offsetTop（可视带在布局坐标里的下缘） */
  function visibleBottom() {
    if (vv) return vv.height + Math.max(0, vv.offsetTop || 0);
    return window.innerHeight || 0;
  }

  /* 键盘开着时把正在输入的框滚进可见区：
     安卓边到边下键盘只缩 visualViewport，浏览器自带的「把焦点滚进视野」不触发，
     页面里自己滚的 .chat / .panel-body 会停在原位，光标那一行落在键盘后面。 */
  function ensureVisible(el) {
    el = el || document.activeElement;
    if (!editable(el)) return false;
    var bot = visibleBottom(), pad = 10;
    var r = el.getBoundingClientRect();
    if (r.bottom + pad <= bot && r.top >= -pad) return false;
    for (var n = el.parentElement; n && n !== root; n = n.parentElement) {
      var cs = null;
      try { cs = getComputedStyle(n); } catch (e) { cs = null; }
      if (!cs) continue;
      var oy = cs.overflowY;
      if (oy !== 'auto' && oy !== 'scroll') continue;
      if (n.scrollHeight <= n.clientHeight + 1) continue;
      var nr = n.getBoundingClientRect();
      var nBot = Math.min(nr.bottom, bot) - pad;
      var delta = 0;
      if (r.bottom > nBot) delta = r.bottom - nBot;
      else if (r.top < nr.top + pad) delta = r.top - (nr.top + pad);
      if (delta) n.scrollTop += Math.round(delta);
      return true;
    }
    return false;
  }

  /* ---------- 量键盘 ---------- */
  /* 键盘弹起时，原本贴着底的消息列表要继续贴底：
     底栏让出 --kb 之后列表可视区变矮，浏览器不会自动把 scrollTop 补到新的底部，
     最后几条会缩到输入栏后面。开键盘那一刻扫一遍「贴底的滚动区」，之后每一拍补底。 */
  var pinned = [];
  function nearBottomScrollables(tolerance) {
    var out = [];
    var all = document.body ? document.body.getElementsByTagName('*') : [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      /* 写信页等带 data-kb-nopin 的滚动区不参与键盘贴底：光标由 ensureVisible 滚进视野，
         否则刚打开写信点输入框会被当成贴底列表直接拽到底部。 */
      if (el.hasAttribute && el.hasAttribute('data-kb-nopin')) continue;
      try { if (el.closest && el.closest('[data-kb-nopin]')) continue; } catch (e) {}
      if (el.scrollHeight <= el.clientHeight + 20) continue;
      var cs = null;
      try { cs = getComputedStyle(el); } catch (e) { continue; }
      if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') continue;
      if (el.scrollHeight - el.scrollTop - el.clientHeight > tolerance) continue;
      out.push(el);
    }
    return out;
  }
  function collectPinned() {
    pinned = nearBottomScrollables(160);
  }
  function pinCollected() {
    for (var i = 0; i < pinned.length; i++) {
      var el = pinned[i];
      if (el && el.isConnected && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
    }
  }

  function measure() {
    if (!vv) return;
    var focused = focusLike();
    /* 只有键盘 / 聚焦态才需要现读 100dvh 算让位；没聚焦且已有静止基线时别再读探针
       （每次 getBoundingClientRect 都会把整页强制排版一次，启动阶段被各脚本调多次很贵） */
    var layoutH = (focused || !restLayoutH) ? dynamicHeight() : restLayoutH;
    var viewBottom = visibleHeight();
    var vw = Number(vv.width) || window.innerWidth || 0;

    /* 可视区高度每拍现写：键盘弹起时即使 100dvh 自己没缩够或被工具栏压小，
       .home / .view-frame 用 var(--app-h) 定高也始终贴着键盘上缘。 */
    var appHNow = Math.max(0, Math.round(viewBottom));
    if (appHNow && appHNow !== appH) {
      appH = appHNow;
      root.style.setProperty('--app-h', appHNow + 'px');
    }

    /* 转屏 / 分屏：宽度变了，静止基线与贴底列表全部作废 */
    if (vw && lastVvW && Math.abs(vw - lastVvW) > 1) {
      restLayoutH = 0; restViewBottom = 0; pinned = [];
    }
    if (vw) lastVvW = vw;

    /* 静止基线只在没有键盘时抬高：失焦时窗口被缩矮不会把基线拉低，
       地址栏收起 / 窗口变大则跟上去；键盘动画期绝不动它。 */
    if (!focused) {
      if (layoutH > restLayoutH) restLayoutH = layoutH;
      if (viewBottom > restViewBottom) restViewBottom = viewBottom;
    }
    /* 两条基线各自独立：某些内核 100dvh（或 100vh 回退）与
       visualViewport.height 差一个浏览器地址栏高度（例如 950 对 880）。
       基线只用于判断「可视区是不是真的被键盘压矮了」，不再拿来做减法。 */
    if (!restLayoutH) restLayoutH = layoutH || window.innerHeight || 0;
    if (!restViewBottom) restViewBottom = viewBottom || restLayoutH;

    var visShrink = focused ? Math.max(0, restViewBottom - viewBottom) : 0;
    /* 键盘级高度变化才计入：焦点落在 iframe 时 activeElement 一直是 <iframe>，
       地址栏 / 底部工具栏显隐只缩几十像素，若也当成键盘就会写出一截 --kb，
       让聊天视图底部空出来露出桌面底栏。120px 以下的一律视为浏览器 UI 变化。 */
    var kbShrink = focused && visShrink > 120;
    /* 唯一补偿量：当前 100dvh 到可视下缘的缺口。
       旧口径用「静止可视区 - 当前可视区」再扣布局收缩，会把两条静止基线的差
       （工具栏收起后 100dvh 未同步，例如 685 对 800）原样带进 --kb，
       .home 被多减一截，qchat / 面板底栏和键盘之间就空出一条灰带。
       直接量当前布局口与可视区，两种内核、基线是否一致都对得齐。 */
    var px = kbShrink ? Math.max(0, Math.round(layoutH - viewBottom)) : 0;
    if (!isFinite(px)) px = 0;
    /* 输入法候选条 / 工具栏也会计入差值；键盘最多占四分之三屏 */
    px = Math.min(px, Math.round((restLayoutH || layoutH) * 0.75));
    /* 顶层容器（.home / .view-frame）已经按 --kb 让位：iframe 不再叠第二份 */
    if (parentPad > 0) px = 0;

    /* 首次从 0 跳到正值先记一帧，下一帧仍是同一个值才写入：
       挡住「可视区先缩、布局口下一帧才缩」的交错帧假峰（一上一下即抽搐）。
       逐帧跟手不受影响：确认后每一帧照常写当前读数，停稳后收钟。 */
    if (last === 0 && px > 0) {
      if (pendingPx < 0 || pendingFrame === frameSeq) {
        pendingPx = px; pendingFrame = frameSeq; px = 0;
      } else if (px === pendingPx) {
        pendingPx = -1;   /* 下一帧同值：确认写入 */
      } else {
        pendingPx = -1;   /* 下一帧已落回 0：假峰丢弃 */
        px = 0;
      }
    } else {
      pendingPx = -1;
    }
    if (!focused) pendingPx = -1;

    /* 键盘是否真的占着屏幕：两种内核都看「可视区比静止时矮了多少」，
       而不是看 --kb 是否为正（resizes-content 下 --kb 恒为 0）。 */
    var openNow = !!(kbShrink || parentKbOpen);
    var openChanged = openNow !== kbOpen;
    if (openChanged) {
      kbOpen = openNow;
      root.classList.toggle('kb-open', kbOpen);
    }

    /* 可视高度变矮时，把原本贴底的滚动区补回底部：
       缩掉 shrinkBy 后离底正好约 shrinkBy 的就是原本贴底的，
       用户自己上翻过（多出来的距离超过 160）就不硬拽回来。 */
    var shrank = lastViewBottom > 0 && viewBottom < lastViewBottom - 1;
    if (shrank && focused) {
      var shrinkBy = lastViewBottom - viewBottom;
      var sticky = nearBottomScrollables(shrinkBy + 160);
      if (sticky.length) {
        pinned = sticky;
        pinCollected();
        requestAnimationFrame(pinCollected);
      }
    }
    lastViewBottom = viewBottom;

    var kbChanged = px !== last;
    var was = last;
    if (kbChanged) { last = px; kb = px; }
    if (!kbChanged && !openChanged) return;   /* 读数没变不惊动页面 */

    if (px > 0) {
      if (kbChanged) {
        if (was <= 0) collectPinned();   /* 先记下贴底的列表，再让位 */
        root.style.setProperty('--kb', px + 'px');
        root.setAttribute('data-kb', String(px));
        if (!guardOn) { document.addEventListener('touchmove', onTouchMove, { passive: false }); guardOn = true; }
        if (pinned.length) { pinCollected(); requestAnimationFrame(pinCollected); }
        pullRootBack();
      }
    } else if (kbChanged) {
      pinned = [];
      root.style.setProperty('--kb', '0px');
      root.removeAttribute('data-kb');
      if (guardOn) { document.removeEventListener('touchmove', onTouchMove); guardOn = false; }
    }

    /* 顶层把「键盘总高 / 顶层已补高度 / 是否开着」广播给直接子 iframe。
       offsetTop 不参与布局位移：iOS 键盘动画期它会瞬间跳一下再回 0，
       拿它去移 .view-frame / .panel 的 top 就是肉眼可见的抽搐。
       不再往更深一层转：查手机里的聊天页已经被缩小后的手机壳带着让位。 */
    if (!isFrame && (kbChanged || openChanged)) broadcast(Math.round(visShrink), kb, kbOpen);

    if (px > 0 && kbChanged) {
      /* 第一次弹起当场补一拍：正在输入的框可能就压在键盘后面；
         之后的逐帧变化交给停稳后补，别每帧滚一次把列表拽得直跳 */
      if (was <= 0) ensureVisible();
      scheduleSettle();
    }
  }

  function broadcast(visKb, pad, open) {
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try {
        frames[i].contentWindow.postMessage({
          type: 'yanio:kb', kb: visKb, pad: pad, open: !!open
        }, '*');
      } catch (e) {}
    }
  }

  /* ---------- 停稳后补滚（合并同一拍的多次变化） ---------- */
  var settleT = 0, settleT2 = 0;
  function scheduleSettle() {
    if (settleT) clearTimeout(settleT);
    if (settleT2) { clearTimeout(settleT2); settleT2 = 0; }
    settleT = setTimeout(function () {
      settleT = 0;
      ensureVisible();
      settleT2 = setTimeout(function () { settleT2 = 0; ensureVisible(); }, 360);
    }, 200);
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function (ts) { onFrame(ts); queued = false; measure(); });
  }

  /* ---------- 键盘动画逐帧跟手 ----------
     iOS 的键盘在 250ms 动画里只在收尾报一次 resize；
     只靠 resize 会让底栏先被压着、再整块跳上来。有焦点时逐帧读，
     停稳（读数十帧不动）就收钟，不做常驻 rAF。 */
  var kbRaf = 0, kbIdle = 0, kbLive = 0;
  function trackTick(ts) {
    kbRaf = 0;
    onFrame(ts);
    if (!kbLive) return;
    var before = last;
    measure();
    if (last === before) {
      var still = editable(document.activeElement);
      if (++kbIdle >= (still ? 120 : 10) && (still || !kbOpen)) { stopTrack(); return; }
    } else {
      kbIdle = 0;
    }
    if (kbLive) kbRaf = requestAnimationFrame(trackTick);
  }
  function startTrack() {
    kbIdle = 0;
    kbLive = 1;
    if (!kbRaf) kbRaf = requestAnimationFrame(trackTick);
  }
  function stopTrack() {
    kbLive = 0;
    kbIdle = 0;
    if (kbRaf) { cancelAnimationFrame(kbRaf); kbRaf = 0; }
  }

  /* ---------- 根滚动层守卫 ----------
     本站所有滚动都在壳内（.chat / .panel-body / 各列表），根滚动层没有正当滚动。
     键盘开着时手指在壳内不滚的地方一滑，整页会被推上去露出空白，所以两道闸：
     touchmove 拦下「往上找不到可滚祖先」的手势；根 scroll 回来时把 scrollTop 归零。 */
  var guardOn = false, queuedReset = false;

  function scrollableAncestor(el) {
    var n = el;
    while (n && n !== root) {
      if (n.nodeType === 1) {
        var tag = n.tagName ? n.tagName.toLowerCase() : '';
        var oy = 'visible', ox = 'visible', cs = null;
        try { cs = getComputedStyle(n); } catch (e) { cs = null; }
        if (cs) { oy = cs.overflowY; ox = cs.overflowX; }
        var overY = n.scrollHeight > n.clientHeight + 1;
        var overX = n.scrollWidth > n.clientWidth + 1;
        var freeY = oy !== 'hidden' && oy !== 'visible' && oy !== 'clip';
        var freeX = ox !== 'hidden' && ox !== 'visible' && ox !== 'clip';
        if ((overY && freeY) || (overX && freeX)) return n;
        if ((tag === 'input' || tag === 'textarea') && (overX || overY)) return n;
      }
      n = n.parentNode;
    }
    return null;
  }

  function onTouchMove(e) {
    if (!kbOpen) return;
    if (scrollableAncestor(e.target)) return;
    e.preventDefault();
  }

  function onRootScroll() {
    if (!kbOpen || queuedReset) return;
    var se = document.scrollingElement;
    if (se && se.scrollTop > 0) {
      queuedReset = true;
      requestAnimationFrame(function () {
        queuedReset = false;
        if (kbOpen && se.scrollTop > 0) se.scrollTop = 0;
      });
    }
  }

  function pullRootBack() {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var se = document.scrollingElement;
        if (kbOpen && se && se.scrollTop > 0) se.scrollTop = 0;
      });
    });
  }

  /* ---------- 文本输入统一 search：躲开键盘上方自动填充白条 ----------
     Chrome Android 对 text / password 输入会在键盘上方挂一条自动填充栏
     （密码 / 卡 / 地址图标），把输入栏和键盘之间顶出一条白条；
     全站静态输入已改 type=search，这里再兜住后续动态生成的输入框，
     并保持密码框的圆点遮挡。 */
  var maskStyleDone = false;
  function ensureMaskStyle() {
    if (maskStyleDone) return;
    maskStyleDone = true;
    try {
      var st = document.createElement('style');
      st.textContent = 'input[type=search][data-yanio-mask]{-webkit-text-security:disc;text-security:disc}';
      (document.head || root).appendChild(st);
    } catch (e) {}
  }
  function hardenInput(el) {
    if (!el || String(el.tagName || '').toUpperCase() !== 'INPUT') return;
    var typ = String(el.getAttribute('type') || 'text').toLowerCase();
    if (typ === 'text') {
      el.setAttribute('type', 'search');
      if (!el.hasAttribute('autocomplete')) el.setAttribute('autocomplete', 'off');
    } else if (typ === 'password') {
      ensureMaskStyle();
      el.setAttribute('type', 'search');
      el.setAttribute('data-yanio-mask', '1');
      el.setAttribute('autocomplete', 'off');
    }
  }
  function hardenInputs(scope) {
    if (!scope) return;
    if (scope.nodeType === 1) hardenInput(scope);
    if (scope.querySelectorAll) {
      var list = scope.querySelectorAll('input');
      for (var i = 0; i < list.length; i++) hardenInput(list[i]);
    }
  }
  function installInputGuard() {
    hardenInputs(document.body || root);
    function onTouch(e) {
      var t = e.target;
      if (t && t.closest) t = t.closest('input');
      hardenInput(t);
    }
    document.addEventListener('focusin', onTouch, true);
    document.addEventListener('pointerdown', onTouch, true);
    document.addEventListener('touchstart', onTouch, true);
    try {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'childList') {
            for (var j = 0; j < m.addedNodes.length; j++) hardenInputs(m.addedNodes[j]);
          } else if (m.type === 'attributes') {
            hardenInput(m.target);
          }
        }
      }).observe(document.body || root, { childList: true, subtree: true, attributes: true, attributeFilter: ['type'] });
    } catch (e) {}
  }

  /* ---------- 启动 ---------- */
  function boot() {
    measure();
    refreshSafe();
    if (touch) installInputGuard();
    if (!isFrame) broadcastSafe();
    /* 安全区变化（转屏 / 分屏 / 独立窗口）时重读并同步给 iframe */
    function onSafeChange() {
      refreshSafe();
      if (isFrame) {
        try { window.parent.postMessage({ type: 'yanio:safe:hello' }, '*'); } catch (e) {}
      } else {
        safeLastMsg = '';
        broadcastSafe();
      }
    }
    window.addEventListener('resize', onSafeChange);
    window.addEventListener('orientationchange', function () { setTimeout(onSafeChange, 160); });
    window.addEventListener('pageshow', onSafeChange);
    /* iOS 输入法复位不依赖 visualViewport：切后台 / 回前台都先试着拆掉旧键盘会话 */
    document.addEventListener('visibilitychange', function () { blurEditing(); });
    window.addEventListener('pagehide', function () { blurEditing(); });
    /* iframe：收顶层广播的键盘高；刚打开时先问一次当前值 */
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (d && d.type === 'yanio:safe' && typeof d.t === 'number') {
        safeParent = { t: Number(d.t) || 0, r: Number(d.r) || 0, b: Number(d.b) || 0, l: Number(d.l) || 0 };
        refreshSafe();
        return;
      }
      if (!d || d.type !== 'yanio:kb' || typeof d.kb !== 'number') return;
      parentKb = Math.max(0, Math.round(d.kb));
      parentPad = Math.max(0, Math.round(Number(d.pad) || 0));
      parentKbOpen = !!d.open;
      /* iframe 在后台时 rAF 会被节流，这里直接量一次 */
      measure();
      schedule();
    });
    if (isFrame) {
      try {
        window.parent.postMessage({ type: 'yanio:kb:hello' }, '*');
        window.parent.postMessage({ type: 'yanio:safe:hello' }, '*');
      } catch (e) {}
    }
    /* 子页报到：安全区每一层都可以回（查手机里还嵌着聊天页）；
       键盘高度只由顶层回给直接子页，避免查手机里的聊天页被重复让位。 */
    window.addEventListener('message', function (e) {
      if (!e.data) return;
      if (e.data.type === 'yanio:kb:hello') {
        if (isFrame) return;
        try { e.source.postMessage({ type: 'yanio:kb', kb: kb, pad: kb, open: kbOpen }, '*'); } catch (err) {}
      } else if (e.data.type === 'yanio:safe:hello') {
        replySafe(e.source);
      }
    });
    /* 老浏览器没有 visualViewport：只保留触屏标记与安全区变量，页面行为不变 */
    if (!vv) return;
    document.addEventListener('scroll', onRootScroll, true);
    try {
      vv.addEventListener('resize', function () {
        startTrack();   /* 焦点在 iframe 里时顶层收不到 focusin，靠这条起跟手钟 */
        schedule();
      });
      vv.addEventListener('scroll', schedule);
    } catch (e) {
      vv.onresize = function () { startTrack(); schedule(); };
    }
    window.addEventListener('resize', function () { startTrack(); schedule(); });
    /* 键盘已经开着时再点另一只框：高度不跟着变，也得补一次 */
    window.addEventListener('focusin', function () {
      startTrack();
      schedule();
      if (kbOpen) { ensureVisible(); setTimeout(ensureVisible, 120); }
    });
    /* 手指按下就起钟：focusin 排在当前任务之后，键盘可能已经起动画了。
       同时先把此刻贴底的滚动区记下来——resizes-content 的内核会在键盘弹起那一刻
       就把布局视口缩掉，等 resize 事件进来再量，列表已经离底一截，认不出它原本贴底。 */
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (name) {
      document.addEventListener(name, function (e) {
        if (nearEditable(e.target)) {
          if (!pinned.length) collectPinned();
          startTrack();
        }
      }, true);
    });
    window.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!focusLike()) pinned = [];
        schedule();
      }, 0);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopTrack();
        return;
      }
      /* 回到前台补量可视区：切后台期间键盘可能被系统收掉 / 换高度，
         不补量就会停在旧的 --app-h，输入栏和键盘之间空出一条。
         （iOS 输入框失焦复位在上面的 visibilitychange 里，不依赖 vv。） */
      if (editable(document.activeElement)) startTrack();
      schedule();
      setTimeout(schedule, 180);
      setTimeout(schedule, 620);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(schedule, 250);
    });
    window.addEventListener('pageshow', function () { schedule(); });
  }

  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot);

  /* 量具 / 兜底入口：控制台可查当前补偿了多少像素、键盘是否占屏 */
  window.YanioViewport = {
    keyboard: function () { return kb; },
    open: function () { return kbOpen; },
    ensureVisible: function (el) { return ensureVisible(el); }
  };
})();
