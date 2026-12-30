/* yanio · 桌面：今日使用时长统计
   只记本机，不联网：页面可见时每秒累计到 yanio.usage.v1 的 days[YYYY-MM-DD]（保留最近 30 天），
   隐藏 / 离开页面时落盘；桌面第四页方格与统计读取快照。 */
(function () {
  "use strict";
  const KEY = 'yanio.usage.v1';
  const MAX_DAYS = 30;
  const WEEK_LABEL = ['日', '一', '二', '三', '四', '五', '六'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dayKey(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function read() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    const out = { v: 1, days: {} };
    const src = raw && raw.days && typeof raw.days === 'object' ? raw.days : {};
    Object.keys(src).forEach(function (k) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
      const sec = Number(src[k]);
      if (!isFinite(sec) || sec <= 0) return;
      out.days[k] = Math.round(sec * 10) / 10;
    });
    return out;
  }
  function prune() {
    const keys = Object.keys(doc.days).sort();
    while (keys.length > MAX_DAYS) {
      const k = keys.shift();
      delete doc.days[k];
    }
  }

  const doc = read();
  let curDay = dayKey();
  if (doc.days[curDay] == null) doc.days[curDay] = 0;
  let dirty = false;
  let last = Date.now();
  let lastEmit = 0;
  let lastSaveAt = 0;
  let emitSec = -1;

  function rollDay(ts) {
    const k = dayKey(ts);
    if (k !== curDay) {
      curDay = k;
      if (doc.days[curDay] == null) doc.days[curDay] = 0;
      dirty = true;
    }
  }
  function save() {
    if (!dirty) return;
    dirty = false;
    lastSaveAt = Date.now();
    prune();
    try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch (e) { dirty = true; }
  }
  function todaySec() {
    rollDay(Date.now());
    return Math.max(0, Number(doc.days[curDay]) || 0);
  }
  function week() {
    rollDay(Date.now());
    const now = new Date();
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = dayKey(d.getTime());
      out.push({
        key: k,
        label: WEEK_LABEL[d.getDay()],
        sec: Math.max(0, Number(doc.days[k]) || 0),
        isToday: k === curDay
      });
    }
    return out;
  }
  function fmt(sec) {
    const n = Math.max(0, Number(sec) || 0);
    if (n < 1) return '0 分钟';
    if (n < 60) return '不到 1 分钟';
    const m = Math.floor(n / 60);
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60);
    const mm = m % 60;
    if (h < 24) return h + ' 小时' + (mm ? ' ' + mm + ' 分' : '');
    const d = Math.floor(h / 24);
    return d + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小时' : '');
  }
  function fmtShort(sec) {
    const n = Math.max(0, Number(sec) || 0);
    if (n < 60) return '0 分钟';
    const m = Math.round(n / 60);
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return h + ' 小时' + (mm ? ' ' + mm + ' 分' : '');
  }
  function emit(force) {
    const now = Date.now();
    const sec = Math.floor(todaySec());
    if (!force && sec === emitSec && now - lastEmit < 5000) return;
    emitSec = sec;
    lastEmit = now;
    try { window.dispatchEvent(new CustomEvent('yanio:usage')); } catch (e) {}
  }
  function tick() {
    const now = Date.now();
    if (document.visibilityState === 'visible') {
      const dt = now - last;
      if (dt > 0) {
        rollDay(now);
        doc.days[curDay] = (Number(doc.days[curDay]) || 0) + Math.min(dt, 4000) / 1000;
        dirty = true;
      }
    }
    last = now;
    if (dirty) {
      const sec = Math.floor(Number(doc.days[curDay]) || 0);
      if (sec !== emitSec || now - lastEmit >= 5000) {
        /* 桌面小组件直接读内存里的 todaySec()；不必为 5 秒一次的界面刷新反复写盘，
           每 30 秒（以及切后台 / 离页 flush）落一次即可，避免频繁写触发整屏刷新 */
        if (!lastSaveAt || now - lastSaveAt >= 30000) save();
        emit(false);
      }
    }
  }
  function flush() {
    const now = Date.now();
    if (document.visibilityState === 'visible') {
      const dt = now - last;
      if (dt > 0) {
        rollDay(now);
        doc.days[curDay] = (Number(doc.days[curDay]) || 0) + Math.min(dt, 4000) / 1000;
        dirty = true;
      }
      last = now;
    }
    save();
    emit(true);
  }

  /* 旧 iOS / 低配 + 流畅模式：累计步长从 1 秒放宽到 3 秒（dt 上限同步放宽） */
  setInterval(tick, document.documentElement.classList.contains('perf-lite') ? 3000 : 1000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
    else { last = Date.now(); emit(true); }
  });
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', function () {
    last = Date.now();
    emit(true);
  });
  window.addEventListener('focus', function () {
    last = Date.now();
    emit(true);
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    const fresh = read();
    Object.keys(doc.days).forEach(function (k) { delete doc.days[k]; });
    Object.keys(fresh.days).forEach(function (k) { doc.days[k] = fresh.days[k]; });
    rollDay(Date.now());
    emit(true);
  });

  window.YanioUsage = {
    KEY: KEY,
    todaySec: todaySec,
    week: week,
    fmt: fmt,
    fmtShort: fmtShort,
    flush: flush
  };
})();
