/* yanio · 手机外壳：锁屏 / 桌面 / 状态栏 / 路由 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const A = Y.art;
  const PD = Y.phoneData;
  const S = Y.store;
  const $ = U.$;

  const UIX = {
    open: false,
    unlocked: false,
    app: '',
    ctx: {},
    page: 0,
    chatUnread: false,
    clockTimer: null,
    choosing: false,
    pendingApp: ''
  };
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  function contactChoices() {
    const C = contactsApi();
    if (!C) return [];
    try { return C.list() || []; } catch (e) { return []; }
  }

  /* 手机上的应用：聊天（七个聊天框）/ 小应用（8 个原生小应用） */
  const HOME_SECTIONS = [
    { key: 'chat', title: '聊天', rows: [
      ['chat', 'sms', 'moments'],
      ['qchat', 'vchat', 'tchat'],
      ['music']
    ] },
    { key: 'tools', title: '小应用', rows: [
      ['calls', 'album', 'camera'],
      ['browser', 'weather', 'favs'],
      ['health', 'notes']
    ] }
  ];
  const ACCOUNT_KEYS = { chat: 'chat', sms: 'sms', moments: 'moments', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: 'music' };
  function currentCid() {
    try {
      const C = contactsApi();
      if (C && typeof C.activeId === 'function') return String(C.activeId() || '');
      if (C && typeof C.active === 'function') { const c = C.active(); if (c && c.id) return String(c.id); }
    } catch (e) {}
    try { const p = Y.chat && Y.chat.profile ? Y.chat.profile() : null; return String((p && p.id) || 'ta'); } catch (e) { return 'ta'; }
  }
  function tileAccountOn(key) {
    const acc = ACCOUNT_KEYS[key];
    if (!acc) return true;
    try {
      const C = contactsApi();
      if (!C || typeof C.accountOn !== 'function') return true;
      return !!C.accountOn(currentCid(), acc);
    } catch (e) { return true; }
  }
  function readBoxUnread(key, cid) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return 0;
      const doc = JSON.parse(raw);
      if (key === 'yanio.qchat.v1') return Math.max(0, Math.floor(Number(doc && doc.threads && doc.threads[cid] && doc.threads[cid].unread) || 0));
      if (key === 'yanio.vchat.v1') return Math.max(0, Math.floor(Number(doc && doc.unread && doc.unread[cid]) || 0));
      if (key === 'yanio.tchat.v1') return Math.max(0, Math.floor(Number(doc && doc.chats && doc.chats[cid] && doc.chats[cid].unread) || 0));
      if (key === 'yanio.music.v1') return Math.max(0, Math.floor(Number(doc && doc.dms && doc.dms[cid] && doc.dms[cid].unread) || 0));
    } catch (e) {}
    return 0;
  }
  function tileUnread(key) {
    if (!tileAccountOn(key)) return 0;
    const cid = currentCid();
    try {
      const C = contactsApi();
      if (C) {
        if (key === 'chat' && typeof C.unreadChat === 'function') return Math.max(0, Math.floor(Number(C.unreadChat(cid)) || 0));
        if (key === 'sms' && typeof C.unreadSms === 'function') return Math.max(0, Math.floor(Number(C.unreadSms(cid)) || 0));
        if (key === 'moments' && typeof C.unreadDm === 'function') return Math.max(0, Math.floor(Number(C.unreadDm(cid)) || 0));
      }
    } catch (e) {}
    if (key === 'qchat') return readBoxUnread('yanio.qchat.v1', cid);
    if (key === 'vchat') return readBoxUnread('yanio.vchat.v1', cid);
    if (key === 'tchat') return readBoxUnread('yanio.tchat.v1', cid);
    if (key === 'music') return readBoxUnread('yanio.music.v1', cid);
    return 0;
  }
  const META = {
    chat: { label: '聊天', ico: 'chat' },
    sms: { label: '短信', ico: 'sms' },
    moments: { label: '动态', ico: 'moments' },
    qchat: { label: 'qchat', ico: 'chat' },
    vchat: { label: 'vchat', ico: 'sms' },
    tchat: { label: 'tchat', ico: 'note' },
    music: { label: '音乐私信', ico: 'music' },
    calls: { label: '通话', ico: 'call' },
    album: { label: '相册', ico: 'album' },
    camera: { label: '相机', ico: 'camera' },
    browser: { label: '浏览器', ico: 'browser' },
    weather: { label: '天气', ico: 'sun' },
    favs: { label: '收藏', ico: 'fav' },
    health: { label: '健康', ico: 'heart' },
    notes: { label: '备忘录', ico: 'note' }
  };

  function data() { return PD.get(); }
  function profile() { return Y.chat.profile(); }
  /* 是否有「上次打开/解锁手机之后」新来的聊天消息（解锁前现算，解锁后由会话状态维护） */
  function hasChatUnread() {
    const d = data();
    if (!d) return false;
    const msgs = Y.chat.messages();
    const last = msgs[msgs.length - 1];
    if (!last || last.from !== 'ta' || last.viaPhone) return false;
    return (Number(last.at) || 0) > (Number(d.lastOpen) || 0);
  }
  function markChatSeen() {
    const d = data();
    if (!d) return;
    d.lastOpen = Date.now();
    try { PD.save(); } catch (e) {}
  }

  /* ---------------- 适配 ---------------- */
  function fit() {
    const dev = $('#device');
    if (!dev) return;
    if (window.innerWidth <= 640) {
      dev.style.transform = '';
      return;
    }
    const s = Math.min(1, (window.innerHeight - 38) / 844, (window.innerWidth - 40) / 390);
    dev.style.transform = 'translate(-50%, -50%) scale(' + (s > 0.4 ? s : 0.4) + ')';
  }

  /* ---------------- 状态栏 ---------------- */
  function batteryHtml(b) {
    return '<span class="ps-batt"><i style="width:' + U.clamp(Number(b) || 0, 0, 100) + '%"></i></span>';
  }
  const WIFI = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1.2 4.2a10.8 10.8 0 0 1 13.6 0M3.9 7a6.8 6.8 0 0 1 8.2 0M6.7 9.7a2.9 2.9 0 0 1 2.6 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="11.2" r=".9" fill="currentColor"/></svg>';
  function signalHtml(level) {
    const n = U.clamp(Math.round(Number(level) || 1), 1, 4);
    const bars = [[0, 7, 5], [4.6, 5, 7], [9.2, 2.8, 9.2], [13.8, 0.8, 11.2]];
    return '<svg class="ps-signal" viewBox="0 0 18 12" aria-hidden="true">' +
      bars.map(function (b, i) {
        return '<rect x="' + b[0] + '" y="' + b[1] + '" width="3" height="' + b[2] + '" rx="1" fill="currentColor" opacity="' + (i < n ? '1' : '.22') + '"/>';
      }).join('') + '</svg>';
  }

  /* 主页态：左上是 yanio 字标，右上显示信号 / Wi-Fi / 电量 / 数字；
     锁屏态不再重复显示状态栏时刻（大时钟已经够了）。 */
  function statusBar(mode) {
    const d = data();
    const el = $('#phone-status');
    if (!el || !d) return;
    const home = mode === 'home';
    const lock = mode === 'lock';
    el.classList.toggle('ps-home', home);
    el.innerHTML = (home
        ? '<span class="ps-brand">yanio</span>'
        : lock ? '<span class="ps-brand ps-lockmark">yanio</span>'
        : '<span class="ps-time">' + U.clock() + '</span>') +
      '<span class="ps-icons">' +
      signalHtml(d.signal) +
      WIFI +
      batteryHtml(d.battery) +
      (home ? '<span class="ps-num">' + U.clamp(Number(d.battery) || 0, 0, 100) + '</span>' : '') +
      '</span>';
  }

  function theme() {
    const d = data();
    if (!d) return;
    const screen = $('#phone-screen');
    screen.dataset.theme = d.theme === 'dark' ? 'dark' : 'light';
    screen.dataset.wall = String(d.wall || 1);
  }

  /* 锁屏 / 桌面：清掉应用标记，手机屏里的 × 才回到右上角 */
  function shellMode(mode) {
    document.body.classList.remove('in-app');
    document.body.dataset.app = '';
    document.body.dataset.view = '';
    document.body.dataset.shell = mode || '';
  }

  /* ---------------- 锁屏 ---------------- */
  function notifIcon(app) {
    const m = META[app] || META.album;
    return A.icon(m.ico);
  }

  function notifications(d) {
    const list = (d.notifications || []).slice(0, 3);
    if (!list.length) return '<div class="notif-empty">没有新的通知。</div>';
    return list.map((n) => '<div class="notif" data-notif-app="' + U.esc(n.app) + '" role="button" tabindex="0">' +
      '<span class="n-ico">' + notifIcon(n.app) + '</span>' +
      '<span class="n-main"><b>' + U.esc(n.title) + '</b><span>' + U.esc(n.text) + '</span></span>' +
      '<time class="n-time">' + U.hm(n.at) + '</time>' +
      '</div>').join('');
  }

  function renderChoose() {
    shellMode('lock');
    const C = contactsApi();
    const list = contactChoices();
    const activeId = C ? C.activeId() : '';
    const rows = list.map(function (c) {
      const nm = C ? (C.name(c.id, 'sms') || c.name || '联系人') : (c.name || '联系人');
      const ava = C && C.avatarSrc ? C.avatarSrc(c.id) : (c.avatar || '');
      return '<button class="phone-choose-row' + (c.id === activeId ? ' on' : '') + '" type="button" data-phone-pick="' + U.esc(c.id) + '">' +
        '<span class="pcr-ava"' + (ava ? ' style="background-image:url(\'' + U.esc(ava) + '\')"' : '') + '>' + (ava ? '' : (U.personIcon ? U.personIcon() : '')) + '</span>' +
        '<span class="pcr-main"><b>' + U.esc(nm) + '</b><small>' + (c.id === activeId ? '当前联系人' : '手机 ' + U.esc(c.number || '')) + '</small></span>' +
        '<span class="pcr-chev" aria-hidden="true">›</span>' +
      '</button>';
    }).join('');
    $('#phone-body').innerHTML =
      '<div class="phone-choose">' +
        '<div class="phone-choose-head">' +
          '<span class="pc-brand">yanio</span>' +
          '<b>查看谁的手机？</b>' +
          '<small>每位联系人的手机互相独立：聊天、短信、私信、相册、收藏与健康都各看各的。</small>' +
        '</div>' +
        '<div class="phone-choose-list">' + (rows || '<div class="app-empty"><b>还没有联系人</b></div>') + '</div>' +
      '</div>';
    $('#phone-body').querySelectorAll('[data-phone-pick]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        chooseContact(btn.dataset.phonePick);
      });
    });
    statusBar('lock');
  }

  function chooseContact(id) {
    const C = contactsApi();
    if (!C || !id) return;
    try { if (id !== C.activeId()) C.switchTo(id); } catch (e) {}
    try { if (Y.chat && Y.chat.reload) Y.chat.reload(); } catch (e) {}
    try { PD.reload(Y.chat.profile()); PD.rollStatus(); } catch (e) {}
    UIX.choosing = false;
    UIX.unlocked = false;
    UIX.app = '';
    UIX.ctx = {};
    const pending = UIX.pendingApp;
    UIX.pendingApp = '';
    if (pending) {
      unlock(true);
      setTimeout(function () { go(pending); }, 60);
    } else {
      renderLock();
    }
  }

  function renderLock() {
    shellMode('lock');
    const p = profile();
    const d = data();
    const date = new Date();
    const wd = '日一二三四五六'[date.getDay()];
    const today = U.todayKey();
    const caught = d.caught.day === today ? d.caught.n : 0;
    const peeks = d.peeks ? '已经解锁过 ' + d.peeks + ' 次' : '锁屏很安静';
    const pname = String((p && p.name) || '').trim();
    const owner = (d.phoneName && d.phoneName.indexOf('联系人') < 0) ? d.phoneName : ((pname && pname !== '联系人' && pname !== 'TA' ? pname : '梦角') + '的手机');
    const heartPill = Y.phoneHeart ? Y.phoneHeart.lockPill(d) : '';
    $('#phone-body').innerHTML =
      '<div class="lock">' +
      '<div class="lock-top">' +
        '<span class="lock-date">' + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日 · 周' + wd + '</span>' +
        '<span class="lock-chip">' + A.icon('lock') + '已锁定</span>' +
      '</div>' +
      '<div class="lock-hero">' +
        '<div class="lock-clock">' + U.clock() + '</div>' +
        '<div class="lock-owner">' + U.esc(owner) + '</div>' +
        '<div class="lock-sub"><i></i><span>' + U.esc(peeks) + (caught ? ' · 今天被察觉 ' + caught + ' 次' : '') + '</span></div>' +
        (heartPill ? '<div class="lock-heart-row">' + heartPill + '</div>' : '') +
      '</div>' +
      '<div class="lock-notifs">' + notifications(d) + '</div>' +
      '<div class="lock-bottom">' +
        (contactChoices().length > 1 ? '<button class="lock-switch-contact" type="button" data-phone-choose>切换联系人 · ' + U.esc(contactChoices().length) + ' 位</button>' : '') +
        '<button class="lock-apply" type="button" data-apply>申请看手机</button>' +
        '<div class="lock-actions">' +
          '<button class="lock-round" type="button" data-lock-app="camera" aria-label="相机">' + A.icon('camera') + '</button>' +
          '<button class="unlock-pill" type="button" data-unlock><i></i><span>偷偷进入手机</span></button>' +
          '<button class="lock-round" type="button" data-lock-app="album" aria-label="相册">' + A.icon('album') + '</button>' +
        '</div>' +
        '<div class="lock-peek">' + (d.peeks ? '梦角把手机放在桌上 · 上滑偷看' : '锁屏很安静 · 上滑偷看') + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="pheart-sheet" id="lock-heart-sheet" hidden></div>';
    bindLock();
    statusBar('lock');
  }

  function openLockHeart() {
    const host = document.getElementById('lock-heart-sheet');
    if (!host || !Y.phoneHeart) return;
    host.innerHTML = Y.phoneHeart.sheet(Y.phoneHeart.model(data()));
    host.hidden = false;
  }

  function closeLockHeart() {
    const host = document.getElementById('lock-heart-sheet');
    if (!host) return;
    host.hidden = true;
    host.innerHTML = '';
  }

  function applyPhone() {
    if (Math.random() < 0.62) {
      UIX.unlocked = true;
      UIX.chatUnread = hasChatUnread();
      renderHome();
      U.toast('梦角把手机递给了你');
    } else {
      U.toast('梦角把手机收了回去');
    }
  }

  function bindLock() {
    const swipe = document.querySelector('.lock');
    if (swipe) {
      let x0 = 0, y0 = 0, pid = null, scrollTop0 = 0, scrollable = false;
      swipe.addEventListener('pointerdown', (e) => {
        if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        /* 按在按钮 / 输入框上时交给原来的点按逻辑，不当作上滑解锁 */
        if (e.target && e.target.closest && e.target.closest('button,a,input,textarea,select,[role="button"]')) {
          pid = null;
          return;
        }
        /* 只有真的允许纵向滚动的锁屏（横屏 / 矮屏）才把上滑当滚动；
           竖屏 .lock 是 overflow:hidden，内容哪怕多出几像素也不能因此废掉上滑解锁 */
        let oy = 'hidden';
        try { oy = getComputedStyle(swipe).overflowY || 'hidden'; } catch (err) { oy = 'hidden'; }
        scrollable = (oy === 'auto' || oy === 'scroll') && swipe.scrollHeight > swipe.clientHeight + 2;
        pid = e.pointerId;
        x0 = e.clientX;
        y0 = e.clientY;
        scrollTop0 = swipe.scrollTop;
      });
      swipe.addEventListener('pointermove', (e) => {
        if (pid === null || e.pointerId !== pid) return;
        /* 横向拖动多半是在翻 / 滑别的东西，不触发解锁 */
        if (Math.abs(e.clientX - x0) > 46) pid = null;
      });
      swipe.addEventListener('pointerup', (e) => {
        if (pid === null || e.pointerId !== pid) return;
        pid = null;
        /* 横屏（矮屏）时锁屏本身可纵向滚动：上滑是滚动，不抢解锁 */
        if (scrollable) return;
        if (swipe.scrollTop !== scrollTop0) return;
        const dx = e.clientX - x0, dy = y0 - e.clientY;
        if (dy > 26 && Math.abs(dx) < 46) unlock();
      });
      swipe.addEventListener('pointercancel', () => { pid = null; });
    }
    document.querySelectorAll('[data-phone-choose]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        UIX.choosing = true;
        renderChoose();
      });
    });
    document.querySelectorAll('[data-apply]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        applyPhone();
      });
    });
    document.querySelectorAll('[data-lock-app]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const app = el.dataset.lockApp;
        unlock(true);
        setTimeout(() => go(app), 220);
      });
    });
    document.querySelectorAll('[data-notif-app]').forEach((el) => {
      el.addEventListener('click', () => {
        const app = el.dataset.notifApp;
        unlock(true);
        setTimeout(() => go(app), 220);
      });
    });
    document.querySelectorAll('[data-lock-heart]').forEach((el) => {
      ['pointerdown', 'pointerup'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        openLockHeart();
      });
    });
    const heartSheet = document.getElementById('lock-heart-sheet');
    if (heartSheet) {
      heartSheet.addEventListener('pointerdown', (e) => e.stopPropagation());
      heartSheet.addEventListener('click', (e) => {
        if (e.target.closest('[data-heart-close]') || e.target === heartSheet) {
          closeLockHeart();
          return;
        }
        if (e.target.closest('[data-heart-open]')) {
          closeLockHeart();
          unlock(true);
          setTimeout(() => go('health'), 220);
        }
      });
    }
  }

  /* ---------------- 桌面 ---------------- */
  function tile(key, dock) {
    const m = META[key];
    if (!m) return '';
    const off = !tileAccountOn(key);
    const unread = tileUnread(key);
    const dot = !dock && !off && !unread && key === 'chat' && UIX.chatUnread;
    const badge = !dock && unread > 0 ? '<i class="tile-badge" aria-label="' + unread + ' 条未读">' + (unread > 99 ? '99+' : String(unread)) + '</i>' : '';
    return '<button class="tile' + (dock ? ' dock-tile' : '') + (off ? ' off' : '') + '" type="button" data-app="' + key + '"' +
      ' aria-label="' + U.esc(m.label + (off ? ' · 未开通' : '')) + '"' + (off ? ' title="未开通 · 点开查看"' : '') + '>' +
      '<span class="tile-ico">' + A.icon(m.ico) + '</span>' +
      '<span class="tile-label">' + U.esc(m.label) + '</span>' +
      (off ? '<i class="tile-off-mark" aria-hidden="true">' + A.icon('lock') + '</i>' : '') +
      badge + (dot ? '<i class="tile-dot"></i>' : '') + '</button>';
  }

  function renderHome() {
    shellMode('home');
    const secs = HOME_SECTIONS.map((sec) =>
      '<section class="home-sec" data-sec="' + sec.key + '">' +
        '<h3 class="home-sec-title">' + U.esc(sec.title) + '</h3>' +
        sec.rows.map((row) => '<div class="grid' + (row.length < 3 ? (row.length === 2 ? ' grid-pair' : ' grid-solo') : '') + '">' + row.map((k) => tile(k, false)).join('') + '</div>').join('') +
      '</section>'
    ).join('');
    $('#phone-body').innerHTML =
      '<div class="home-wrap">' +
      '<div class="home-clock" id="home-clock">' + U.clock() + '</div>' +
      '<div class="home-apps">' + secs + '</div>' +
      '</div>';
    bindHome();
    statusBar('home');
  }

  function bindHome() {
    $('#phone-body').querySelectorAll('[data-app]').forEach((el) => {
      el.addEventListener('click', () => go(el.dataset.app));
    });
  }

  /* ---------------- 应用路由 ---------------- */
  function appHeader(res) {
    return '<header class="app-head">' +
      '<button class="app-back" type="button" data-app-back aria-label="返回">' + A.icon('back') + '</button>' +
      '<div class="app-head-main"><div class="app-title">' + U.esc(res.title || '') + '</div>' +
      (res.sub ? '<div class="app-sub">' + U.esc(res.sub) + '</div>' : '') + '</div>' +
      (res.right ? '<div class="app-action-wrap">' + res.right + '</div>' : '') +
      '</header>';
  }

  function hasInner(ctx) {
    return !!(ctx && (ctx.view || ctx.album));
  }

  function stopApp() {
    /* 手机里嵌着原生聊天 iframe：切应用 / 关手机时先通知它停语音、录音和麦克风，
       否则关掉手机后 iframe 还留在隐藏层里继续播放或占麦 */
    const body = $('#phone-body');
    if (body) {
      const frames = body.querySelectorAll('iframe');
      for (let i = 0; i < frames.length; i++) {
        try { frames[i].contentWindow.postMessage('yanio:hidden', '*'); } catch (e) {}
      }
    }
    const apps = Y.phoneApps;
    if (apps && typeof apps.stop === 'function') apps.stop(UIX.app, UIX.ctx);
  }

  function renderApp() {
    const key = UIX.app;
    const apps = Y.phoneApps;
    if (!apps || typeof apps.render !== 'function') {
      $('#phone-body').innerHTML = '<div class="app-wrap">' + appHeader({ title: META[key] ? META[key].label : key }) + '<div class="app-body"><div class="app-empty">这个应用还没有准备好。</div></div></div>';
      return;
    }
    const ctx = UIX.ctx;
    if (!ctx.tab) ctx.tab = '';
    const res = apps.render(key, ctx, data()) || { title: '', body: '' };
    document.body.classList.add('in-app');
    /* 手机屏里的 × 要知道现在在哪个应用 / 哪一层，避免压住应用自己的顶栏控件 */
    document.body.dataset.app = key;
    document.body.dataset.view = ctx.view || '';
    document.body.dataset.shell = 'app';
    $('#phone-body').innerHTML = '<div class="app-wrap' + (res.bare ? ' bare' : '') + '">' +
      (res.bare ? '' : appHeader(res)) +
      '<div class="app-body" id="app-body">' + (res.body || '') + '</div></div>';
    const bodyEl = $('#app-body');
    const rerender = () => { renderApp(); };
    if (typeof apps.bind === 'function') apps.bind(key, ctx, bodyEl, rerender, data());
    S.media.hydrate(bodyEl);
    const back = $('#phone-body').querySelector('[data-app-back]');
    if (back) back.addEventListener('click', appBack);
    statusBar();
  }

  function appBack() {
    const ctx = UIX.ctx;
    if (ctx.view) {
      const v = ctx.view;
      ctx.view = '';
      if (v === 'photo' || v === 'album') { ctx.album = ''; ctx.photo = ''; }
      if (v === 'search') ctx.search = '';
      renderApp();
      return;
    }
    if (ctx.album) { ctx.album = ''; renderApp(); return; }
    goHome();
  }

  function inCall() {
    try { return !!(window.YanioPhoneHome && window.YanioPhoneHome.isInCall && window.YanioPhoneHome.isInCall()); } catch (e) { return false; }
  }
  function callBlock() {
    if (!inCall()) return false;
    try { U.toast('通话中，请先点击挂断'); } catch (e) {}
    return true;
  }

  function goHome() {
    if (callBlock()) return;
    if (UIX.app === 'chat') { markChatSeen(); UIX.chatUnread = false; }
    stopApp();
    UIX.app = '';
    UIX.ctx = {};
    renderHome();
  }

  function go(app, patch) {
    if (!app) return;
    if (app !== 'calls' && callBlock()) return;
    if (UIX.app && UIX.app !== app) {
      if (UIX.app === 'chat') { markChatSeen(); UIX.chatUnread = false; }
      stopApp();
    }
    if (app === 'chat') { markChatSeen(); UIX.chatUnread = false; }
    UIX.app = app;
    /* patch 让别的应用带着参数进来（例：聊天里的链接卡 → 手机浏览器直接打开网址） */
    UIX.ctx = patch && typeof patch === 'object' ? patch : {};
    renderApp();
    const disc = PD.maybeDiscover(app);
    if (disc) setTimeout(() => U.toast(disc), 900);
  }

  /* 链接卡点开：手机里没有联网浏览器，只把这次打开记进 TA 的搜索记录 */
  if (Y.links && typeof Y.links.setOpener === 'function') {
    Y.links.setOpener(function (url) {
      const d = PD.get();
      if (d && Array.isArray(d.search)) {
        d.search.push({ id: U.uid('se'), cat: '网页', q: url, note: '在手机里打开过', at: Date.now() });
        if (d.search.length > Y.config.cap.search) d.search.length = Y.config.cap.search;
        PD.save();
        go('browser');
        U.toast('已记进 TA 的搜索记录');
        return true;
      }
      return false;
    });
  }

  /* ---------------- 解锁 / 开关 ---------------- */
  function unlock(fromNotif) {
    if (!UIX.unlocked) {
      UIX.unlocked = true;
      /* 必须赶在 onUnlock 把 lastOpen 推到现在之前算：这才是「上次看手机之后」的新消息 */
      UIX.chatUnread = hasChatUnread();
      const r = PD.onUnlock();
      if (r && r.caught) {
        setTimeout(() => U.toast('梦角好像察觉了'), 1100);
      }
      if (!UIX.hinted && window.innerWidth <= 640) {
        UIX.hinted = true;
        setTimeout(() => U.toast('点按底部横条可以收起手机'), 2100);
      }
    }
    renderHome();
  }

  /* 从桌面小组件 / 通知直达某个应用：先揭开手机并解锁，再进应用 */
  function openApp(app) {
    if (!app) return;
    if (!UIX.open) openPhone();
    if (UIX.choosing) { UIX.pendingApp = app; return; }
    if (!UIX.unlocked) unlock(true);
    go(app);
  }

  function openPhone() {
    const p = Y.chat.profile();
    PD.ensure(p);
    PD.rollStatus();
    UIX.open = true;
    UIX.unlocked = false;
    UIX.app = '';
    UIX.ctx = {};
    UIX.page = 0;
    UIX.pendingApp = '';
    UIX.chatUnread = false;
    UIX.choosing = contactChoices().length > 1;
    const layer = $('#phone-layer');
    layer.hidden = false;
    document.body.style.overflow = 'hidden';
    theme();
    fit();
    if (UIX.choosing) renderChoose();
    else renderLock();
    startClock();
    setTimeout(() => {
      const c = $('#phone-close');
      if (c) c.focus({ preventScroll: true });
    }, 30);
  }

  function closePhone() {
    if (callBlock()) return false;
    if (UIX.app === 'chat') markChatSeen();
    stopApp();
    UIX.open = false;
    UIX.chatUnread = false;
    UIX.app = '';
    UIX.choosing = false;
    UIX.pendingApp = '';
    const layer = $('#phone-layer');
    if (layer) layer.hidden = true;
    document.body.style.overflow = '';
    stopClock();
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage('yanio:home', '*');
    } catch (e) {}
    return true;
  }

  function startClock() {
    stopClock();
    UIX.clockTimer = setInterval(() => {
      const t = $('.ps-time');
      if (t) t.textContent = U.clock();
      const c = $('.lock-clock');
      if (c) c.textContent = U.clock();
      const h = $('#home-clock');
      if (h) h.textContent = U.clock();
      const ld = $('.lock-date');
      if (ld) {
        const d = new Date();
        ld.textContent = (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + '日一二三四五六'[d.getDay()];
      }
    }, 15000);
  }
  function stopClock() {
    if (UIX.clockTimer) { clearInterval(UIX.clockTimer); UIX.clockTimer = null; }
  }

  function render() {
    const d = data();
    if (!d) return;
    theme();
    if (UIX.choosing) renderChoose();
    else if (!UIX.unlocked) renderLock();
    else if (UIX.app) renderApp();
    else renderHome();
  }

  /* ---------------- 事件 ---------------- */
  function bindShell() {
    $('#phone-layer').addEventListener('click', (e) => {
      if (e.target.closest('[data-close-phone]')) { closePhone(); return; }
      const u = e.target.closest('[data-unlock]');
      if (u) { unlock(); return; }
    });
    $('#phone-close').addEventListener('click', closePhone);

    $('#phone-home-bar').addEventListener('click', () => {
      if (!UIX.open) return;
      if (UIX.app) { goHome(); return; }
      if (UIX.unlocked) { closePhone(); }
    });

    document.addEventListener('keydown', (e) => {
      if (!UIX.open) return;
      if (e.key === 'Escape') {
        if (Y.ui.isOpen()) return;
        if (Y.cards && Y.cards.isOpen()) return;
        if (UIX.app) goHome();
        else closePhone();
      }
    });

    window.addEventListener('yanio:contacts-changed', function () {
      if (!UIX.open) return;
      if (UIX.choosing) renderChoose();
      else if (!UIX.unlocked) renderLock();
      else if (!UIX.app) renderHome();
    });
    /* 媒体库按需加载完 / 头像从 mref 解析出来后再补画联系人选择页的头像 */
    ['yanio-media-ready', 'yanio-media-updated'].forEach(function (ev) {
      window.addEventListener(ev, function () {
        if (UIX.open && UIX.choosing) { try { renderChoose(); } catch (e) {} }
      });
    });
    window.addEventListener('resize', U.debounce(fit, 120));
    /* 聊到新消息：停在桌面按最新消息更新红点（上次解锁后新来的才亮）；
       正在聊天页里看着就推进已读水位并熄灯，之后用任何方式退出都不会补亮红点 */
    window.addEventListener('storage', (e) => {
      if (!UIX.open || !UIX.unlocked) return;
      const k = e && e.key ? String(e.key) : '';
      if (k === 'yanio.chat.v1') {
        if (UIX.app === 'chat') { markChatSeen(); UIX.chatUnread = false; return; }
        UIX.chatUnread = hasChatUnread();
        if (!UIX.app) renderHome();
        return;
      }
      /* 短信 / 私信 / 新四聊天框有新动静时，手机桌面未读角标跟着更新 */
      if (k === 'yanio.glass.home.v1' || k === 'yanio.qchat.v1' || k === 'yanio.vchat.v1' || k === 'yanio.tchat.v1' || k === 'yanio.music.v1') {
        if (!UIX.app) renderHome();
      }
    });
    /* 父页面收起 / 重新掀开手机视图：收起时把状态归零（哪怕是从硬隐藏回来的），
       再打开就走一遍干净的开机锁屏，不会停在旧应用或旧角标上 */
    window.addEventListener('message', (e) => {
      if (!e) return;
      if (e.data === 'yanio:hidden') {
        if (!UIX.open) return;
        if (UIX.app === 'chat') markChatSeen();
        stopApp();
        try {
          if (window.Y && Y.store && Y.store.media && typeof Y.store.media.releaseMemory === 'function') Y.store.media.releaseMemory();
          if (window.Y && Y.store && typeof Y.store.dropChatCache === 'function') Y.store.dropChatCache();
        } catch (errMem) {}
        UIX.open = false;
        UIX.chatUnread = false;
        UIX.unlocked = false;
        UIX.app = '';
        UIX.ctx = {};
        UIX.choosing = false;
        UIX.pendingApp = '';
        const layer = $('#phone-layer');
        if (layer) layer.hidden = true;
        document.body.style.overflow = '';
        stopClock();
        return;
      }
      if (e.data === 'yanio:shown') {
        if (UIX.open === false) {
          try { openPhone(); } catch (err) {}
        } else if (!UIX.choosing) {
          try { render(); } catch (err2) {}
        }
      }
    });
  }

  const API = {
    open: openPhone,
    openApp: openApp,
    close: closePhone,
    isOpen: () => UIX.open,
    render,
    go,
    goHome,
    state: UIX,
    meta: META
  };

  Y.phoneUI = API;
  /* 入口脚本改为等 IndexedDB 就绪后再执行，此时 DOMContentLoaded 通常已经过了；
     ui.js 若还只听 DOMContentLoaded，关闭键 / 底条 / 申请与偷偷进入会全都不绑事件 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindShell);
  else bindShell();
})();
