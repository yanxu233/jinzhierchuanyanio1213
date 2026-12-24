/* yanio · 桌面：多页横向分页
   第一页常用应用，第二页「问心 / 雪迹 / 触碰 / 心跳」，第三页查岗 / 斗地主 / 大富翁 / 指南针。支持左右滑动与底部圆点切换；
   拖动时轨道跟手实时位移（能翻到一半看到下一页），松手按距离 / 速度吸附回弹。
   分页容器 #apps 保留原 id（装修 / 角标 / 路由仍按 [data-app] 查询）。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const pager = document.getElementById('home-apps');
  const track = document.getElementById('apps');
  const dots = document.getElementById('home-dots');
  if (!pager || !track || !dots) return;

  const MAX = Math.max(0, track.querySelectorAll('.apps-page').length - 1);
  let page = 0;
  let sx = 0, sy = 0, tracking = false, pid = null;
  let axis = 0;           // 0 未判定，1 横向拖动，-1 纵向滚动
  let dragging = false;
  let movedFar = false;
  let lastX = 0, lastT = 0, vel = 0;
  let supTimer = null, clickGuardOff = null;
  const legacyTouch = !window.PointerEvent;

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }
  function gap() {
    try {
      const cs = window.getComputedStyle(track);
      const g = parseFloat(cs.columnGap || cs.gap || '0');
      return isFinite(g) ? g : 0;
    } catch (e) { return 0; }
  }
  function width() {
    const w = pager.clientWidth;
    if (w > 0) return w;
    const tw = track.getBoundingClientRect().width;
    const g = gap();
    const n = Math.max(1, track.querySelectorAll('.apps-page').length || 2);
    return tw > g * (n - 1) ? (tw - g * (n - 1)) / n : 0;
  }
  function clampPage(n) {
    return Math.max(0, Math.min(MAX, Number(n) || 0));
  }

  function emitPage() {
    try { window.dispatchEvent(new CustomEvent('yanio:home-page', { detail: { page: page } })); } catch (e) {}
    dots.querySelectorAll('[data-home-page]').forEach(function (b) {
      const on = Number(b.dataset.homePage) === page;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function clearInline() {
    pager.classList.remove('is-dragging');
    track.classList.remove('is-dragging');
    track.style.transition = '';
    track.style.transform = '';
  }

  function setPage(n, instant) {
    n = clampPage(n);
    page = n;
    clearInline();
    if (instant) {
      track.style.transition = 'none';
      track.dataset.page = String(page);
      void track.offsetWidth;
      track.style.transition = '';
    } else {
      track.dataset.page = String(page);
    }
    emitPage();
  }

  dots.addEventListener('click', function (e) {
    const b = e.target.closest('[data-home-page]');
    if (b) setPage(b.dataset.homePage);
  });

  /* 只在真的翻页 / 拖过之后吞掉这一下 click：保证同时最多一个监听，
     点一下 / 手指轻微抖动（<10px）绝不能把后面的按钮点击吞没 */
  function suppressClick() {
    if (clickGuardOff) clickGuardOff();
    const kill = function (e) {
      e.stopPropagation(); e.preventDefault();
      if (clickGuardOff) clickGuardOff();
    };
    const off = function () {
      document.removeEventListener('click', kill, { capture: true });
      if (clickGuardOff === off) clickGuardOff = null;
      clearTimeout(supTimer);
    };
    clickGuardOff = off;
    document.addEventListener('click', kill, { capture: true });
    clearTimeout(supTimer);
    /* 旧内核的合成 click 可能晚到约 300ms；PointerEvent 环境基本同步补发 */
    supTimer = setTimeout(off, legacyTouch ? 380 : 100);
  }

  /* 拖动中：按当前页基准位移跟随手指，越界时加阻尼 */
  function applyDrag(x) {
    const w = width();
    if (!w) return;
    const step = w + gap();
    const base = -page * step;
    const min = -MAX * step;
    let px = base + (x - sx);
    if (px > 0) px = px * 0.28;
    else if (px < min) px = min + (px - min) * 0.28;
    pager.classList.add('is-dragging');
    track.classList.add('is-dragging');
    track.style.transition = 'none';
    track.style.transform = 'translate3d(' + px.toFixed(2) + 'px,0,0)';
  }

  /* 松手：从当前位置过渡到目标页；目标与当前页相同时就是回弹 */
  function snapTo(target) {
    target = clampPage(target);
    page = target;
    pager.classList.remove('is-dragging');
    track.classList.remove('is-dragging');
    track.style.transition = '';
    void track.offsetWidth;
    track.dataset.page = String(page);
    track.style.transform = '';
    emitPage();
  }

  /* 装修模式下横向拖动是在摆图标，不翻页（页仍可用底部圆点切） */
  function decorMode() {
    const h = document.getElementById('home');
    return !!(h && h.classList.contains('decor-on'));
  }

  function begin(x, y) {
    if (MAX <= 0) return;
    sx = x; sy = y;
    tracking = true;
    axis = 0;
    dragging = false;
    movedFar = false;
    lastX = x;
    lastT = now();
    vel = 0;
  }

  function move(x, y) {
    if (!tracking) return false;
    if (axis === 0) {
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return false;
      if (Math.abs(dx) > Math.abs(dy) * 1.1) {
        axis = 1;
        dragging = true;
        lastX = x;
        lastT = now();
        vel = 0;
      } else {
        /* 纵向手势交给页面滚动，不再干预 */
        axis = -1;
        tracking = false;
        return false;
      }
    }
    if (axis !== 1) return false;
    /* 触屏横向拖动已由 .home-apps 的 touch-action:pan-y 交给 JS，
       这里不再 preventDefault：某些内核在 pointermove 上 preventDefault 会立刻 pointercancel */
    const t = now();
    const dt = t - lastT;
    if (dt > 0) {
      const v = (x - lastX) / dt;
      vel = vel ? vel * 0.65 + v * 0.35 : v;
    }
    lastX = x;
    lastT = t;
    if (Math.abs(x - sx) > 10) movedFar = true;
    applyDrag(x);
    return true;
  }

  function finish(x) {
    if (!tracking) return;
    const wasDrag = axis === 1 && dragging;
    const far = movedFar || Math.abs(x - sx) > 10;
    tracking = false;
    axis = 0;
    dragging = false;
    if (!wasDrag) return;

    const w = width();
    const dx = x - sx;
    const t = now();
    const v = (t - lastT > 90) ? 0 : vel;
    const from = page;
    let target = from;
    if (w > 0) {
      const frac = dx / w;
      if (frac < -0.22 || (v < -0.45 && dx < -12)) target = from + 1;
      else if (frac > 0.22 || (v > 0.45 && dx > 12)) target = from - 1;
    }
    target = clampPage(target);
    snapTo(target);
    if (far || target !== from) suppressClick();
  }

  function cancel() {
    const wasDrag = axis === 1 && dragging;
    tracking = false;
    axis = 0;
    dragging = false;
    pid = null;
    if (wasDrag) snapTo(page);
    else clearInline();
  }

  if (window.PointerEvent) {
    pager.addEventListener('pointerdown', function (e) {
      if (decorMode()) return;
      if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (pid !== null) return;
      pid = e.pointerId;
      begin(e.clientX, e.clientY);
    });
    /* 挂在 window 上：鼠标拖出分页区再松手也能收尾；
       触屏事件不在这里 preventDefault，按钮点击仍按原样触发 */
    window.addEventListener('pointermove', function (e) {
      if (pid === null || e.pointerId !== pid) return;
      move(e.clientX, e.clientY);
    }, { capture: true });
    window.addEventListener('pointerup', function (e) {
      if (pid === null || e.pointerId !== pid) return;
      pid = null;
      finish(e.clientX);
    }, true);
    window.addEventListener('pointercancel', function (e) {
      if (pid === null || e.pointerId !== pid) return;
      cancel();
    }, true);
    window.addEventListener('blur', function () { if (pid !== null) cancel(); });
  } else {
    pager.addEventListener('touchstart', function (e) {
      if (decorMode()) return;
      if (e.touches && e.touches.length > 1) { cancel(); return; }
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      pid = 'touch';
      begin(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (pid !== 'touch') return;
      if (e.touches && e.touches.length > 1) { cancel(); return; }
      const t = e.touches && e.touches[0];
      if (t && move(t.clientX, t.clientY) && e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }, { passive: false });
    window.addEventListener('touchend', function (e) {
      if (pid !== 'touch') return;
      const t = e.changedTouches && e.changedTouches[0];
      pid = null;
      if (t) finish(t.clientX);
    }, { passive: true });
    window.addEventListener('touchcancel', function () {
      if (pid !== 'touch') return;
      cancel();
    }, { passive: true });
  }

  /* 鼠标从卡片图片上起拖时不让浏览器启动原生拖拽（会打断 pointer 手势） */
  pager.addEventListener('dragstart', function (e) {
    if (tracking || axis === 1) e.preventDefault();
  });

  /* 两页上部（顶卡 + 中部卡）总高对齐：
     第一页＝留言卡 + 两个方形小组件，第二页＝我的主页卡 + 向日葵卡。
     把差额补到第二页「我的主页」卡上（矢量头像放大后卡也自然更长），
     窄屏/超矮窗口内容溢出时补差仍成立，底部的 4 列 / 2×2 应用宫格和中部卡底边
     在两页任何窗口高度下都落在同一水平线上。 */
  const wallEl = document.querySelector('.home-wall');
  const widgetsEl = document.querySelector('.home-widgets');
  const xprofEl = document.querySelector('.p2-xprof');
  const sunEl = document.querySelector('.p2-sun');
  const p1El = wallEl && wallEl.closest ? wallEl.closest('.apps-page') : null;
  const p2El = xprofEl && xprofEl.closest ? xprofEl.closest('.apps-page') : null;
  let rowsRaf = 0;
  /* 这一页在不滚动的前提下还能多出多少高度：对齐两页顶卡时不能把内容顶到
     可滚动范围之外，否则第一页会莫名其妙能上下滑几像素。 */
  function pageSlack(pageEl) {
    if (!pageEl) return 0;
    const cs = getComputedStyle(pageEl);
    const kids = Array.prototype.filter.call(pageEl.children, function (el) {
      return el.offsetParent !== null || el.getClientRects().length;
    });
    const gap = parseFloat(cs.rowGap) || 0;
    let sum = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    kids.forEach(function (el, i) {
      const k = getComputedStyle(el);
      sum += el.getBoundingClientRect().height;
      sum += (parseFloat(k.marginTop) || 0) + (parseFloat(k.marginBottom) || 0);
      if (i) sum += gap;
    });
    return Math.max(0, pageEl.clientHeight - sum);
  }
  function alignRows() {
    if (!wallEl || !widgetsEl || !xprofEl || !sunEl) return;
    wallEl.style.minHeight = '';
    xprofEl.style.minHeight = '';
    const wallH = wallEl.getBoundingClientRect().height;
    const widgetsH = widgetsEl.getBoundingClientRect().height;
    const xprofH = xprofEl.getBoundingClientRect().height;
    const sunH = sunEl.getBoundingClientRect().height;
    const diff = (wallH + widgetsH) - (xprofH + sunH);
    if (Math.abs(diff) <= 0.25) return;
    if (diff > 0) {
      const add = Math.min(diff, Math.max(0, pageSlack(p2El) - 0.5));
      if (add > 0.25) xprofEl.style.minHeight = (xprofH + add).toFixed(2) + 'px';
    } else {
      const add = Math.min(-diff, Math.max(0, pageSlack(p1El) - 0.5));
      if (add > 0.25) wallEl.style.minHeight = (wallH + add).toFixed(2) + 'px';
    }
  }
  function syncRows() { alignRows(); }
  function scheduleRows() {
    if (rowsRaf) return;
    rowsRaf = requestAnimationFrame(function () { rowsRaf = 0; syncRows(); });
  }
  /* 启动阶段各脚本还在挂 DOM，先排到下一帧统一对齐一次；原先同步量 + 再 rAF 量两次强制排版 */
  scheduleRows();
  window.addEventListener('load', scheduleRows);
  window.addEventListener('resize', scheduleRows);
  window.addEventListener('orientationchange', scheduleRows);
  ['yanio:identity', 'yanio:social', 'yanio:home-page', 'yanio:panel-close', 'yanio:widgets', 'yanio:material-ready', 'yanio:materials-updated'].forEach(function (ev) {
    window.addEventListener(ev, scheduleRows);
  });
  /* 只在这些键变化时重新对齐两页高度：聊天消息 / 草稿 / 媒体等与布局无关的写入不触发测量 */
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    var k = String(e.key);
    if (k === 'yanio.glass.home.v1' || k === 'yanio.chat.style.v1' || k === 'yanio.x.ui.v1' || k === 'yanio.contacts.v1' || k === 'yanio.decor.v1') scheduleRows();
  });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(scheduleRows);
    [wallEl, widgetsEl, xprofEl, sunEl].forEach(function (el) { if (el) ro.observe(el); });
  }

  H.homePage = setPage;
  H.setHomePage = setPage;
  setPage(0, true);
})();
