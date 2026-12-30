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

  const pageNodes = Array.prototype.slice.call(track.querySelectorAll('.apps-page'));
  const MAX = Math.max(0, pageNodes.length - 1);
  let page = 0;
  /* 流畅模式（默认开，控制中心 信息诊断 可关）：只让当前页与相邻页参与绘制，
     离屏页保留布局但 visibility:hidden，旧设备翻页 / 点击时少画两页卡片与阴影 */
  function perfModeOn() {
    try {
      if (typeof window.__yanioPerfOn === 'boolean') return window.__yanioPerfOn;
      const ctl = window.YanioControl;
      if (ctl && typeof ctl.perfOn === 'function') return ctl.perfOn();
      const raw = localStorage.getItem('yanio.system.v1') || '';
      if (raw) {
        const o = JSON.parse(raw);
        return !(o && o.perf && o.perf.on === false);
      }
    } catch (e) {}
    return true;
  }
  function syncPagePaint() {
    const on = perfModeOn();
    for (let i = 0; i < pageNodes.length; i++) {
      const park = on && Math.abs(i - page) > 1;
      const p = pageNodes[i];
      if (p.classList.contains('is-parked') !== park) p.classList.toggle('is-parked', park);
    }
  }
  let sx = 0, sy = 0, tracking = false, pid = null;
  let axis = 0;           // 0 未判定，1 横向拖动，-1 纵向滚动
  let dragging = false;
  let movedFar = false;
  let lastX = 0, lastT = 0, vel = 0;
  let supTimer = null, clickGuardOff = null;
  const legacyTouch = !window.PointerEvent;
  /* 拖动期间只在起手时量一次宽度 / 间距，pointermove 里不再读布局或 getComputedStyle */
  let geoW = 0, geoGap = 0;
  let dragRaf = 0, dragX = 0;
  let snapTimer = 0;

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
    syncPagePaint();
    try { window.dispatchEvent(new CustomEvent('yanio:home-page', { detail: { page: page } })); } catch (e) {}
    dots.querySelectorAll('[data-home-page]').forEach(function (b) {
      const on = Number(b.dataset.homePage) === page;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function clearInline() {
    if (snapTimer) { clearTimeout(snapTimer); snapTimer = 0; }
    pager.classList.remove('is-dragging');
    track.classList.remove('is-dragging', 'is-snapping');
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
    const w = geoW || width();
    if (!w) return;
    const g = geoGap || gap();
    const step = w + g;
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
  function flushDragRaf() {
    if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
  }

  /* 松手：从当前位置过渡到目标页；目标与当前页相同时就是回弹 */
  function snapTo(target) {
    flushDragRaf();
    target = clampPage(target);
    page = target;
    pager.classList.remove('is-dragging');
    track.classList.remove('is-dragging');
    track.classList.add('is-snapping');
    track.style.transition = '';
    void track.offsetWidth;
    track.dataset.page = String(page);
    track.style.transform = '';
    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = setTimeout(function () {
      snapTimer = 0;
      track.classList.remove('is-snapping');
    }, 380);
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
    geoW = width();
    geoGap = gap();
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
    /* 指针事件可能一帧来多次：合并到 rAF 里只写一次 transform */
    dragX = x;
    if (!dragRaf) {
      dragRaf = requestAnimationFrame(function () {
        dragRaf = 0;
        if (tracking && axis === 1) applyDrag(dragX);
      });
    }
    return true;
  }

  function finish(x) {
    if (!tracking) return;
    const wasDrag = axis === 1 && dragging;
    const far = movedFar || Math.abs(x - sx) > 10;
    tracking = false;
    axis = 0;
    dragging = false;
    flushDragRaf();
    if (!wasDrag) return;

    const w = geoW || width();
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
    flushDragRaf();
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

  /* 四页顶部总高对齐：
     第一页＝留言卡 + 天气 / 日历小组件；
     第二页＝音乐卡在上 + 查岗记录 / 联系人收藏两个方格；
     第三页＝动态主页卡在上 + 心跳 / 雪迹小组件；
     第四页＝向日葵通栏卡。
     各页顶部卡片凑到第一页顶部总高，下面应用宫格落在同一水平线。 */
  const wallEl = document.querySelector('.home-wall');
  const widgetsEl = document.querySelector('.home-widgets');
  const xprofEl = document.querySelector('#p2-xprof');
  const musicEl = document.querySelector('#p2-music');
  const p2SquaresEl = document.querySelector('#p2-squares');
  const sunEl = document.querySelector('#p2-sun');
  const p4SquaresEl = document.querySelector('#p4-squares');
  const p3WidgetsEl = document.querySelector('.p3-widgets');
  const pageEls = Array.prototype.slice.call(track.querySelectorAll('.apps-page'));
  const p1AppsEl = document.querySelector('.p1-apps');
  let rowsRaf = 0;
  function elShown(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute('data-uninstalled') === '1') return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return false;
    /* 离屏页被流畅模式临时藏起来（.is-parked）只是不绘制，布局仍参与测量，不能当成卸载隐藏 */
    if (cs.visibility === 'hidden' && !(el.closest && el.closest('.apps-page.is-parked'))) return false;
    return true;
  }
  /* 第二 / 四页：两个方格保持正方形，上方通栏卡补足剩余高度（两页第一张卡统一到同一高度） */
  function alignTopWithSquares(topEl, squaresEl, target, gap) {
    if (topEl) topEl.style.minHeight = '';
    if (squaresEl) squaresEl.style.removeProperty('--sq-h');
    if (!topEl || !squaresEl) return;
    if (!(elShown(topEl) && elShown(squaresEl))) return;
    const cs = getComputedStyle(squaresEl);
    const colGap = parseFloat(cs.columnGap || cs.gap || '0') || 0;
    const cardW = (squaresEl.clientWidth - colGap) / 2;
    if (!(cardW > 0)) return;
    /* 正方形边长 = 卡片宽度；第一页顶部更高时把上方通栏卡拉到同一总高 */
    squaresEl.style.setProperty('--sq-h', cardW.toFixed(2) + 'px');
    const topH = topEl.getBoundingClientRect().height;
    const rest = target - gap - cardW;
    if (rest > topH + 0.5) topEl.style.minHeight = rest.toFixed(2) + 'px';
  }
  function alignRows() {
    if (!wallEl || !widgetsEl) return;
    const wr = wallEl.getBoundingClientRect();
    const target = widgetsEl.getBoundingClientRect().bottom - wr.top;
    if (!(target > 40)) return;
    const p2Page = musicEl ? musicEl.closest('.p2-page') : null;
    const p2Gap = p2Page ? (parseFloat(getComputedStyle(p2Page).rowGap) || 0) : 0;
    alignTopWithSquares(musicEl, p2SquaresEl, target, p2Gap);
    const p4Page = sunEl ? sunEl.closest('.p4-page') : null;
    const p4Gap = p4Page ? (parseFloat(getComputedStyle(p4Page).rowGap) || 0) : 0;
    alignTopWithSquares(sunEl, p4SquaresEl, target, p4Gap);
    const p3Gap = p3WidgetsEl ? (parseFloat(getComputedStyle(p3WidgetsEl).marginTop) || 0) : 0;
    alignTopWithSquares(xprofEl, p3WidgetsEl, target, p3Gap);
    alignVertical();
  }
  /* 高屏底部留白比顶部多：把四页内容一起往下挪到上下留白相近，宫格仍保持同一水平线。
     矮屏 / 整页滚动（apps-page 高度自适应）或内容已满时不动，保留原紧凑间距。 */
  function alignVertical() {
    if (!pageEls.length || !p1AppsEl || !wallEl) return;
    pageEls.forEach(function (p) {
      if (p.style.paddingTop) p.style.paddingTop = '';
    });
    /* 矮屏走整页滚动（apps-page 高度自适应、overflow 放开）时保持原紧凑布局 */
    if (getComputedStyle(pageEls[0]).overflowY === 'visible') return;
    const baseTop = parseFloat(getComputedStyle(pageEls[0]).paddingTop) || 0;
    const pageH = pageEls[0].clientHeight;
    const contentH = p1AppsEl.getBoundingClientRect().bottom - wallEl.getBoundingClientRect().top;
    if (!(pageH > 0) || !(contentH > 0)) return;
    const bottomBlank = pageH - baseTop - contentH;
    const extra = bottomBlank - baseTop;
    if (extra > 8) {
      const top = (baseTop + extra / 2).toFixed(2) + 'px';
      pageEls.forEach(function (p) { p.style.paddingTop = top; });
    }
  }
  function syncRows() { alignRows(); }
  let rowsTimer = 0;
  function scheduleRows() {
    if (rowsRaf) return;
    rowsRaf = requestAnimationFrame(function () { rowsRaf = 0; clearTimeout(rowsTimer); syncRows(); });
    /* 后台标签页 / 部分 WebView 会暂停 rAF：用定时器兜底量一次，桌面重新可见时仍然对齐 */
    clearTimeout(rowsTimer);
    rowsTimer = setTimeout(function () {
      rowsTimer = 0;
      if (!rowsRaf) return;
      cancelAnimationFrame(rowsRaf);
      rowsRaf = 0;
      syncRows();
    }, 90);
  }
  /* 启动阶段各脚本还在挂 DOM，先排到下一帧统一对齐一次 */
  scheduleRows();
  window.addEventListener('load', scheduleRows);
  window.addEventListener('resize', scheduleRows);
  window.addEventListener('orientationchange', scheduleRows);
  ['yanio:identity', 'yanio:social', 'yanio:home-page', 'yanio:panel-close', 'yanio:widgets', 'yanio:material-ready', 'yanio:materials-updated', 'yanio:check-updated', 'yanio:apps-changed'].forEach(function (ev) {
    window.addEventListener(ev, scheduleRows);
  });
  /* 只在这些键变化时重新对齐各页高度：聊天消息 / 草稿 / 媒体等与布局无关的写入不触发测量 */
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    var k = String(e.key);
    if (k === 'yanio.glass.home.v1' || k === 'yanio.chat.style.v1' || k === 'yanio.x.ui.v1' || k === 'yanio.contacts.v1' || k === 'yanio.decor.v1') scheduleRows();
  });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(scheduleRows);
    [wallEl, widgetsEl, musicEl, p2SquaresEl, sunEl, p4SquaresEl, xprofEl, p3WidgetsEl].forEach(function (el) { if (el) ro.observe(el); });
  }

  H.homePage = setPage;
  H.setHomePage = setPage;
  /* 流畅模式开关 / 其他标签页改了设置：立即重算哪些页需要绘制 */
  window.addEventListener('yanio:perf-changed', syncPagePaint);
  window.addEventListener('yanio-state-write', function (e) {
    if (e && e.detail && e.detail.key === 'yanio.system.v1') syncPagePaint();
  });
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.system.v1') syncPagePaint();
  });
  setPage(0, true);
})();
