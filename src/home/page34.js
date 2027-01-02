/* yanio · 桌面：第三页固定小组件
   - 第三页：TA 心跳（读 YanioHeartbeat.model，迷你曲线）+ 雪迹（当前联系人作品数）
   - 第四页顶部向日葵卡与第二页方格小组件在 page2.js 里维护
   只读现有存储，不新增数据键；点击对应卡片打开应用。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const $ = function (id) { return document.getElementById(id); };
  const esc = H.esc;
  let timer = null;

  const jsonCache = Object.create(null);
  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key) || '';
      const hit = jsonCache[key];
      if (hit && hit.raw === raw) return hit.val;
      const val = raw ? JSON.parse(raw) : null;
      jsonCache[key] = { raw: raw, val: val };
      return val;
    } catch (e) { return null; }
  }
  function activeCid() {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.activeId === 'function') return String(C.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function fmtTime(ts) {
    const d = new Date(Number(ts) || 0);
    if (!ts || isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /* ---------------- 第三页：心跳 ---------------- */
  function paintHeart() {
    const bpmEl = $('p3-heart-bpm');
    if (!bpmEl) return;
    const HB = window.YanioHeartbeat;
    let m = null;
    if (HB && typeof HB.model === 'function') {
      try { m = HB.model(); } catch (e) { m = null; }
    }
    const line = $('p3-heart-spark');
    const textEl = $('p3-heart-text');
    const footEl = $('p3-heart-foot');
    const statusEl = $('p3-heart-status');
    if (!m || !m.current) {
      bpmEl.textContent = '--';
      if (textEl) textEl.textContent = '正在听心跳…';
      if (footEl) footEl.textContent = '点一下打开心跳';
      if (statusEl) statusEl.textContent = '今天';
      if (line) line.setAttribute('points', '');
      return;
    }
    const bpm = Math.round(Number(m.current.bpm) || 0) || '--';
    bpmEl.textContent = String(bpm);
    if (statusEl) statusEl.textContent = m.count ? ('今日 ' + m.count + ' 次心动') : '今天安安稳稳';
    if (textEl) textEl.textContent = String(m.current.status || '');
    if (footEl) footEl.textContent = '峰值 ' + (m.peak || '--') + ' BPM · 同一套心跳模型';
    if (line) line.setAttribute('points', sparkPoints(m.points));
  }
  function sparkPoints(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return '';
    const step = Math.max(1, Math.ceil(pts.length / 64));
    const arr = [];
    for (let i = 0; i < pts.length; i += step) arr.push(pts[i]);
    const last = pts[pts.length - 1];
    if (arr[arr.length - 1] !== last) arr.push(last);
    const maxMin = Math.max(1, Number(last.min) || 1);
    return arr.map(function (p) {
      const x = Math.max(0, Number(p.min) || 0) / maxMin * 100;
      const bpm = Math.max(50, Math.min(170, Number(p.bpm) || 68));
      const y = 22 - (bpm - 50) / 120 * 20;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
  }

  /* ---------------- 第三页：雪迹 ---------------- */
  function snowFor(cid) {
    const doc = readJSON('yanio.snow.v1');
    if (!doc || typeof doc !== 'object') return [];
    if (String(cid || 'ta') === 'ta') return Array.isArray(doc.works) ? doc.works : [];
    const map = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : null;
    const one = map && map[cid];
    return one && Array.isArray(one.works) ? one.works : [];
  }
  function paintSnow() {
    const nEl = $('p3-snow-n');
    if (!nEl) return;
    const cid = activeCid();
    const works = snowFor(cid);
    nEl.textContent = String(works.length);
    const meta = $('p3-snow-meta');
    if (meta) meta.textContent = works.length ? ('共 ' + works.length + ' 份') : '还没落笔';
    const foot = $('p3-snow-foot');
    if (foot) {
      let latest = 0;
      works.forEach(function (w) {
        const t = Number(w && w.createdAt) || 0;
        if (t > latest) latest = t;
      });
      foot.textContent = latest ? ('最近创作 · ' + fmtTime(latest)) : '还没落下第一笔';
    }
  }

  /* ---------------- 第四页：游戏战绩 ---------------- */
  function paintGames() {
    const ddz = readJSON('yanio.ddz.v1');
    const mp = readJSON('yanio.monopoly.v1');
    const fc = readJSON('yanio.flychess.v1');
    const ddzSt = (ddz && ddz.stats && typeof ddz.stats === 'object') ? ddz.stats : {};
    const mpSt = (mp && mp.stats && typeof mp.stats === 'object') ? mp.stats : {};
    const fcSt = (fc && fc.stats && typeof fc.stats === 'object') ? fc.stats : {};

    const set = function (id, main, sub) {
      const a = $(id + '-main'), b = $(id + '-sub');
      if (a) a.textContent = main;
      if (b) b.textContent = sub;
    };
    const dGames = Number(ddzSt.games) || 0;
    const dWins = Number(ddzSt.wins) || 0;
    const dLosses = Number(ddzSt.losses) || 0;
    const beans = ddzSt.beans == null ? 1000 : Number(ddzSt.beans) || 0;
    set('p4-ddz', dGames ? (beans + ' 豆') : '—', dGames ? (dWins + ' 胜 · ' + dLosses + ' 负') : '还没打过');

    const mGames = Number(mpSt.games) || 0;
    const mWins = Number(mpSt.wins) || 0;
    const mLosses = Number(mpSt.losses) || 0;
    const mBest = Number(mpSt.bestWorth) || 0;
    set('p4-mp', mGames ? ('¥' + mBest) : '—', mGames ? (mWins + ' 胜 · ' + mLosses + ' 负') : '还没开过局');

    const fGames = Number(fcSt.games) || 0;
    const fWins = Number(fcSt.wins) || 0;
    const fStreak = Number(fcSt.streak) || 0;
    set('p4-fc', fGames ? (fWins + ' 胜') : '—', fGames ? (fGames + ' 局 · 连胜 ' + fStreak) : '还没起飞过');
  }

  function paint() {
    paintHeart();
    paintSnow();
    paintGames();
  }
  function isPerfLite() {
    try {
      const cl = document.documentElement.classList;
      return cl.contains('perf-lite') || cl.contains('perf-mid');
    } catch (e) { return false; }
  }
  function p34PageVisible() {
    const t = document.getElementById('apps');
    const p = t && t.dataset.page;
    return p === '2' || p === '3';
  }
  function schedule() {
    if (timer) return;
    if (!p34PageVisible()) return;
    timer = setTimeout(function () { timer = null; if (p34PageVisible()) paint(); }, 160);
  }

  /* 点卡片：打开对应面板应用（装修模式下让给装修交互） */
  document.addEventListener('click', function (e) {
    const b = e.target.closest && e.target.closest('[data-p34-open]');
    if (!b) return;
    if (document.getElementById('home') && document.getElementById('home').classList.contains('decor-on')) return;
    const id = b.getAttribute('data-p34-open');
    if (!id) return;
    try { if (H.openApp) H.openApp(id); } catch (err) {}
  });

  if (isPerfLite()) {
    /* 旧 iOS / 低配 + 流畅模式：第三 / 四页小组件先不解析雪迹 / 心跳大存档，
       翻到第三 / 四页时再画 */
    if (p34PageVisible()) paint();
  } else {
    paint();
    setTimeout(paint, 320);
    window.addEventListener('load', paint);
  }
  setInterval(function () { if (!document.hidden && p34PageVisible()) paint(); }, 60000);
  window.addEventListener('yanio:home-page', function (e) {
    const pg = e && e.detail ? Number(e.detail.page) : -1;
    if (pg !== 2 && pg !== 3) return;
    if (isPerfLite()) setTimeout(function () { if (p34PageVisible()) paint(); }, 360);
    else paint();
  });
  ['yanio:contacts-changed', 'yanio:contact-switched', 'yanio:identity', 'yanio:social',
    'yanio:contact-message', 'yanio:panel-close', 'yanio:widgets', 'yanio:state-write']
    .forEach(function (name) { window.addEventListener(name, schedule); });
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (!k || k === 'yanio.snow.v1' || k === 'yanio.ddz.v1' || k === 'yanio.monopoly.v1' ||
      k === 'yanio.flychess.v1' || k === 'yanio.glass.home.v1' || k.indexOf('yanio.chat.v1') === 0 ||
      k.indexOf('yanio.phone.v1.') === 0) schedule();
  });
  window.addEventListener('focus', schedule);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });
})();
