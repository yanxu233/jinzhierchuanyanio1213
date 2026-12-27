/* yanio · 桌面：第二页小组件
   - 顶部通栏宽卡：动态里的黑X主页资料卡（昵称 / @用户名 / 头像 / 帖子 / 关注 / 关注者），
     点开直接落到动态的用户主页（「我」页）；
   - 下方通栏向日葵卡：日期、当日一句与点击换句；两张卡整体与第一页顶部总高对齐；
   只读现有存储键，不新增数据。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const CHAT_KEY = 'yanio.chat.v1';

  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function storageRev(key) {
    try {
      const S = window.YanioStorage;
      if (S && typeof S.rev === 'function') {
        const r = S.rev(key);
        if (r != null) return r;
      }
    } catch (e) {}
    return null;
  }
  function rawSig(raw) {
    const s = String(raw || '');
    if (!s) return '';
    return s.length + ':' + s.slice(0, 48) + '|' + s.slice(-160);
  }
  function $(id) { return document.getElementById(id); }

  /* ---------------- 动态主页卡 ---------------- */
  function paintProfile() {
    const nameEl = $('p2-xprof-name');
    if (!nameEl) return;
    let s = null;
    try { if (typeof H.momentsProfileSummary === 'function') s = H.momentsProfileSummary(); } catch (e) {}
    if (!s) {
      const d = readJSON(CHAT_KEY) || {};
      const p = d.profile || {};
      const me = String(p.me || '').trim();
      const nm = (!me || me === '我' || me === '序') ? '用户' : me;
      s = { name: nm, handle: '@' + nm, avatar: '', posts: 0, following: 0, followers: 0 };
    }
    nameEl.textContent = s.name || '用户';
    const handle = String(s.handle || '').trim();
    const handleEl = $('p2-xprof-handle');
    if (handleEl) handleEl.textContent = handle ? (handle.charAt(0) === '@' ? handle : '@' + handle) : '@用户';
    const img = $('p2-xprof-img');
    const ghost = document.querySelector('#p2-xprof .p2-xprof-ghost');
    if (img) {
      if (s.avatar) {
        if (img.getAttribute('src') !== s.avatar) img.src = s.avatar;
        img.hidden = false;
        if (ghost) ghost.hidden = true;
      } else {
        img.hidden = true;
        img.removeAttribute('src');
        if (ghost) ghost.hidden = false;
      }
    }
    const posts = $('p2-xprof-posts'), following = $('p2-xprof-following'), followers = $('p2-xprof-followers');
    if (posts) posts.textContent = String(Number(s.posts) || 0);
    if (following) following.textContent = String(Number(s.following) || 0);
    if (followers) followers.textContent = String(Number(s.followers) || 0);
    const bioEl = $('p2-xprof-bio');
    if (bioEl) bioEl.textContent = String(s.bio || '还没有简介。');
    const dot = $('p2-xprof-dm-dot');
    if (dot) dot.hidden = !(Number(s.dmUnread) > 0);
  }

  /* ---------------- 向日葵小组件 ---------------- */
  const SUN_LINES = [
    '朝着光的方向生长。',
    '慢一点，也没关系。',
    '今天的太阳，刚好够用。',
    '把今天过成喜欢的样子。',
    '喜欢安静，也喜欢有光的地方。',
    '记得吃饭，记得晒晒太阳。',
    '你一来，我就转过来了。',
    '今天也在好好长大。'
  ];
  let sunIdx = -1;
  function dayOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 0);
    return Math.floor((d - start) / 86400000);
  }
  function paintSun(reset) {
    const line = $('p2-sun-line');
    if (!line) return;
    const now = new Date();
    if (sunIdx < 0 || reset) {
      const h = now.getHours();
      sunIdx = h < 11 ? 0 : h < 17 ? 3 : h < 21 ? 2 : 4;
    }
    line.textContent = SUN_LINES[sunIdx % SUN_LINES.length];
    const meta = $('p2-sun-meta');
    if (meta) meta.textContent = '今年的第 ' + dayOfYear(now) + ' 天';
  }

  const profBtn = $('p2-xprof');
  function openProfile() {
    try {
      if (typeof H.openMomentsMe === 'function') H.openMomentsMe();
      else if (typeof H.openApp === 'function') H.openApp('moments');
    } catch (e) {}
  }
  if (profBtn) {
    profBtn.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#p2-xprof-dm')) return;
      openProfile();
    });
    profBtn.addEventListener('keydown', function (e) {
      if (e.target !== profBtn) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(); }
    });
  }
  const dmBtn = $('p2-xprof-dm');
  if (dmBtn) {
    dmBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      try {
        if (typeof H.openMomentsDms === 'function') H.openMomentsDms();
        else if (typeof H.openApp === 'function') H.openApp('moments');
      } catch (err) {}
    });
  }
  const sunBtn = $('p2-sun');
  if (sunBtn) {
    sunBtn.addEventListener('click', function () {
      sunIdx = (sunIdx + 1) % SUN_LINES.length;
      paintSun(false);
      sunBtn.classList.remove('is-spin');
      void sunBtn.offsetWidth;
      sunBtn.classList.add('is-spin');
      setTimeout(function () { sunBtn.classList.remove('is-spin'); }, 900);
      sparkleSun(sunBtn);
    });
  }
  function sparkleSun(btn) {
    const wrap = btn.querySelector('.p2-sun-art-wrap');
    if (!wrap) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    for (let i = 0; i < 5; i++) {
      const s = document.createElement('span');
      s.className = 'p2-sun-spark';
      const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2 + (Math.random() - .5) * .5;
      const r = 20 + Math.random() * 12;
      s.style.left = (31 + (Math.random() - .5) * 8) + 'px';
      s.style.top = (26 + (Math.random() - .5) * 8) + 'px';
      s.style.setProperty('--sx', (Math.cos(angle) * r).toFixed(1) + 'px');
      s.style.setProperty('--sy', (Math.sin(angle) * r).toFixed(1) + 'px');
      wrap.appendChild(s);
      setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 950);
    }
  }

  function page2Visible() {
    const t = document.getElementById('apps');
    if (!t) return true;
    const p = t.dataset.page;
    return p == null || p === '' || p === '1';
  }
  let page2Ready = false;
  function refresh(force) {
    /* 首次先画一遍保证分页高度测量正确；之后第二页不在屏幕上时不刷新隐藏卡片 */
    if (!force && page2Ready && !page2Visible()) return;
    page2Ready = true;
    try { paintProfile(); } catch (e) {}
    try { paintSun(false); } catch (e) {}
  }

  function p2Key(key) {
    if (key == null) return true;
    key = String(key);
    return key === CHAT_KEY || key.indexOf('yanio.chat.v1.archive.') === 0 ||
      key === 'yanio.chat.style.v1' || key === 'yanio.x.ui.v1' || key === 'yanio.glass.home.v1' ||
      key === 'yanio.contacts.v1';
  }
  let p2Timer = 0;
  function scheduleRefresh(ms) {
    if (p2Timer) return;
    p2Timer = setTimeout(function () { p2Timer = 0; refresh(); }, ms == null ? 30 : ms);
  }
  refresh();
  window.addEventListener('yanio-state-write', function (e) {
    const k = e && e.detail ? e.detail.key : null;
    if (p2Key(k)) scheduleRefresh(30);
  });
  window.addEventListener('storage', function (e) {
    if (!e || p2Key(e.key)) scheduleRefresh(30);
  });
  window.addEventListener('yanio:identity', refresh);
  window.addEventListener('yanio:social', refresh);
  window.addEventListener('yanio:home-page', function (e) {
    if (e && e.detail && Number(e.detail.page) === 1) refresh();
  });
  window.addEventListener('yanio:panel-close', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  setInterval(refresh, 60000);

  H.page2 = { refresh: refresh };
})();
