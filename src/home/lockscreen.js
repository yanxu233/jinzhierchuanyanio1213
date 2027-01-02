/* yanio · 桌面：我的锁屏（设计 + 预览）
   壁纸（含压暗/模糊） / 时钟字体与字号 / 锁屏名 / 一句话 / 通知 / 左右快捷键 / 4 位密码，
   设置写进 yanio.system.v1 的 lock 字段；设计页带一块实时预览；
   全屏预览盖在整页之上，上滑回到桌面（立刻锁屏则直接回桌面）。 */
(function () {
  const H = window.Home;
  const Y = window.Y;
  const esc = H.esc;

  const WALLS = [
    { id: 'paper', name: '晨雾', css: 'radial-gradient(120% 90% at 12% -4%,#fffaf2 0%,rgba(255,250,242,0) 58%),radial-gradient(110% 80% at 92% 10%,#c6dbf7 0%,rgba(198,219,247,0) 58%),radial-gradient(105% 82% at 48% 108%,#f2d3c7 0%,rgba(242,211,199,0) 62%),linear-gradient(180deg,#f6f4f0 0%,#e2e0db 100%)', dark: false },
    { id: 'blush', name: '暮粉', css: 'radial-gradient(120% 90% at 18% 0%,#ffe9e2 0%,rgba(255,233,226,0) 58%),radial-gradient(110% 85% at 88% 16%,#f3c8dd 0%,rgba(243,200,221,0) 58%),radial-gradient(105% 82% at 50% 108%,#e2c9f2 0%,rgba(226,201,242,0) 64%),linear-gradient(180deg,#fbf3ef 0%,#e9dad8 100%)', dark: false },
    { id: 'mist', name: '海盐', css: 'radial-gradient(120% 85% at 15% 0%,#eaf6ff 0%,rgba(234,246,255,0) 58%),radial-gradient(110% 85% at 90% 14%,#bcd5fb 0%,rgba(188,213,251,0) 58%),radial-gradient(105% 82% at 48% 108%,#cdc9f3 0%,rgba(205,201,243,0) 64%),linear-gradient(180deg,#f2f7fb 0%,#dce5ed 100%)', dark: false },
    { id: 'sand', name: '暖沙', css: 'radial-gradient(120% 90% at 18% 0%,#fff3de 0%,rgba(255,243,222,0) 58%),radial-gradient(110% 85% at 88% 14%,#f3d0ae 0%,rgba(243,208,174,0) 58%),radial-gradient(105% 82% at 50% 108%,#e4c0a2 0%,rgba(228,192,162,0) 64%),linear-gradient(180deg,#fbf4e8 0%,#e8d8c4 100%)', dark: false },
    { id: 'cream', name: '奶油', css: 'radial-gradient(120% 85% at 15% 0%,#fffdf5 0%,rgba(255,253,245,0) 58%),radial-gradient(110% 85% at 88% 12%,#ead9ff 0%,rgba(234,217,255,0) 58%),radial-gradient(105% 82% at 50% 108%,#ffd9c4 0%,rgba(255,217,196,0) 62%),linear-gradient(180deg,#faf7ef 0%,#e7e1d9 100%)', dark: false },
    { id: 'ink', name: '深墨', css: 'radial-gradient(110% 80% at 22% -10%,#5a6068 0%,rgba(90,96,104,0) 55%),radial-gradient(100% 80% at 88% 22%,#2f3540 0%,rgba(47,53,64,0) 58%),linear-gradient(180deg,#2a2d31 0%,#0a0b0d 100%)', dark: true },
    { id: 'night', name: '夜航', css: 'radial-gradient(110% 85% at 18% 0%,#2b4b7a 0%,rgba(43,75,122,0) 55%),radial-gradient(110% 85% at 88% 20%,#4a2f73 0%,rgba(74,47,115,0) 56%),radial-gradient(90% 70% at 50% 112%,#0d1b2e 0%,rgba(13,27,46,0) 65%),linear-gradient(180deg,#131d2e 0%,#05070c 100%)', dark: true },
    { id: 'aurora', name: '极光', css: 'radial-gradient(90% 70% at 22% 6%,#1f9188 0%,rgba(31,145,136,0) 46%),radial-gradient(90% 70% at 82% 18%,#6248ad 0%,rgba(98,72,173,0) 48%),radial-gradient(90% 70% at 48% 88%,#1d6ea8 0%,rgba(29,110,168,0) 44%),linear-gradient(180deg,#0b1020 0%,#05060a 100%)', dark: true }
  ];
  const QUICK_APPS = [
    { id: 'camera', name: '相机', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 8.4h3l1.4-2h6.8l1.4 2h3a1.4 1.4 0 0 1 1.4 1.4v7.4a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V9.8a1.4 1.4 0 0 1 1.4-1.4z"/><circle cx="12" cy="13.4" r="3.2"/></svg>' },
    { id: 'album', name: '相册', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.4"/><path d="M5 17l5-5 3 3 2-2 4 4"/></svg>' },
    { id: 'chat', name: '聊天', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/></svg>' },
    { id: 'sms', name: '短信', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.2h16v9.6H9.6l-3.8 2.8v-2.8H4z"/><path d="M8 11h8M8 13.6h5"/></svg>' },
    { id: 'none', name: '无', icon: '' }
  ];
  const QUICK_MAP = {};
  QUICK_APPS.forEach(function (q) { QUICK_MAP[q.id] = q; });

  const DEF = {
    wall: 'paper', custom: '', lightText: false, dim: 0, blur: 0,
    font: 'sans', size: 80, date: true,
    quote: '', name: '', notif: true, quick: true,
    quickL: 'camera', quickR: 'album', pass: '', uiV2: true
  };
  const LOCK_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5.4" y="10.2" width="13.2" height="9.4" rx="2"/><path d="M8.4 10V7.6a3.6 3.6 0 0 1 7.2 0V10"/></svg>';
  const SIGNAL_ICO = '<svg class="my-lock-sig" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="4.8" y="5.6" width="3" height="6.4" rx="1"/><rect x="9.6" y="2.8" width="3" height="9.2" rx="1"/><rect x="14.4" y="0" width="3" height="12" rx="1"/></svg>';
  const WIFI_ICO = '<svg class="my-lock-wifi" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M1.4 4.2a9.5 9.5 0 0 1 13.2 0"/><path d="M4 6.9a5.8 5.8 0 0 1 8 0"/><circle cx="8" cy="9.9" r="1.05" fill="currentColor" stroke="none"/></svg>';
  const BATT_ICO = '<svg class="my-lock-batt" viewBox="0 0 25 12" fill="none" aria-hidden="true"><rect x="1" y="1.5" width="20" height="9" rx="2.6" stroke="currentColor" stroke-width="1.2" opacity=".45"/><rect x="3.2" y="3.7" width="14.6" height="4.6" rx="1.3" fill="currentColor"/><path d="M22.8 4.4v3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/></svg>';
  const CHEV_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 14.5l6-5.5 6 5.5"/></svg>';
  const CLOSE_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';

  function sys() {
    try { return (window.YanioSystem && window.YanioSystem.get()) || {}; }
    catch (e) { return {}; }
  }
  function L() {
    const l = sys().lock || {};
    const out = {};
    Object.keys(DEF).forEach(function (k) { out[k] = l[k] == null ? DEF[k] : l[k]; });
    out.size = Math.max(52, Math.min(108, Math.round(Number(out.size) || DEF.size)));
    out.dim = Math.max(0, Math.min(70, Math.round(Number(out.dim) || 0)));
    out.blur = Math.max(0, Math.min(16, Math.round(Number(out.blur) || 0)));
    if (['serif', 'sans', 'mono'].indexOf(out.font) < 0) out.font = DEF.font;
    if (!QUICK_MAP[out.quickL]) out.quickL = DEF.quickL;
    if (!QUICK_MAP[out.quickR]) out.quickR = DEF.quickR;
    out.pass = /^\d{4}$/.test(String(out.pass || '')) ? String(out.pass) : '';
    return out;
  }
  function save(next) {
    if (window.YanioSystem && YanioSystem.update) YanioSystem.update('lock', next);
  }
  function toast(m) { if (H.toast) H.toast(m); }
  function wallOf(l) {
    if (l.wall === 'custom' && l.custom) {
      const M = Y.store && Y.store.media;
      const src = M ? M.src(l.custom) : '';
      if (src) return { css: 'url("' + String(src).replace(/"/g, '%22') + '")', dark: !!l.lightText, name: '我的图', ref: l.custom };
      /* 大图在 IndexedDB 里、内存还没读进来时先给占位，随后异步补上 */
      return { css: 'linear-gradient(160deg,#f4f3ef,#e6e2da)', dark: !!l.lightText, name: '我的图', ref: l.custom };
    }
    const w = WALLS.filter(function (x) { return x.id === l.wall; })[0] || WALLS[0];
    return { css: w.css, dark: w.dark, name: w.name, ref: '' };
  }
  /* 自定义壁纸可能只在 IndexedDB：同步拿不到时用 getRaw 异步补，别一直停在一张假壁纸 */
  function applyWallBg(node, wall) {
    if (!node || !wall) return;
    if (!wall.ref) { node.style.backgroundImage = wall.css; return; }
    const M = Y.store && Y.store.media;
    if (M && M.isRef && M.isRef(wall.ref)) {
      const direct = M.src(wall.ref);
      if (direct) { node.style.backgroundImage = 'url("' + String(direct).replace(/"/g, '%22') + '")'; return; }
      if (M.getRaw) {
        if (node._lkWallRef === wall.ref) return;
        node._lkWallRef = wall.ref;
        const name = M.nameFrom ? M.nameFrom(wall.ref) : String(wall.ref).replace(/^mref:/, '');
        M.getRaw(name).then(function (raw) {
          if (raw && node.isConnected) node.style.backgroundImage = 'url("' + String(raw).replace(/"/g, '%22') + '")';
        }, function () {});
      }
    }
    node.style.backgroundImage = wall.css;
  }
  function myName(l) {
    if (l.name) return l.name;
    return '我的手机';
  }
  function clockText() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function dateText() {
    const d = new Date();
    const wd = '日一二三四五六'[d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 星期' + wd;
  }

  /* ---------------- 锁屏画面（全屏与设计页共用） ---------------- */
  function msgText(m) {
    if (!m) return '';
    if (m.kind === 'image' || m.kind === 'pic') return '[图片]';
    if (m.kind === 'voice' || m.kind === 'audio') return '[语音]';
    if (m.kind === 'sticker' || m.kind === 'emoji') return m.text || '[表情]';
    if (m.kind === 'card') return m.text || '[网页]';
    if (m.kind === 'poke') {
      try {
        if (window.Y && Y.reply && Y.reply.pokeSay) {
          const d = Y.store ? Y.store.chat() : null;
          const p = (d && d.profile) || {};
          return Y.reply.pokeSay(m.from === 'me' ? 'me' : 'ta', m.text, { me: p.me || '用户', peer: p.name || peerName() }, m.pokeFmt || 'std', m.pokeTpl || '');
        }
      } catch (e) {}
      return m.text || '拍了拍你';
    }
    return String(m.text || '').slice(0, 60) || '发来一条消息';
  }
  function peerName() {
    try {
      const d = Y.store.chat();
      if (d && d.profile && d.profile.name) return d.profile.name;
    } catch (e) {}
    return '联系人';
  }
  function notifHtml(l) {
    if (!l.notif) return '';
    let list = [];
    try {
      const d = Y.store.chat();
      list = ((d && d.messages) || []).filter(function (m) {
        return m && m.from === 'ta';
      }).slice(-3).reverse();
    } catch (e) {}
    if (!list.length) return '<div class="my-lock-empty">没有新消息</div>';
    return list.map(function (m) {
      const t = new Date(+m.at || Date.now());
      return '<div class="my-lock-notif"><span class="my-lock-nico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/></svg></span>' +
        '<span class="my-lock-ntx"><b>' + esc(peerName()) + '</b><span>' + esc(msgText(m)) + '</span></span>' +
        '<time>' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') + '</time></div>';
    }).join('');
  }
  function quickBtn(l, id, mini) {
    if (!l.quick || !id || id === 'none') return '';
    const q = QUICK_MAP[id];
    if (!q) return '';
    const attr = mini ? '' : ' data-ml-app="' + q.id + '"';
    return '<button class="my-lock-round" type="button"' + attr + ' aria-label="' + esc(q.name) + '">' + q.icon + '</button>';
  }
  function fontClass(l) {
    return l.font === 'serif' ? ' font-serif' : (l.font === 'mono' ? ' font-mono' : ' font-sans');
  }
  function screenHtml(l, opts) {
    const mini = !!opts.mini;
    const gated = !!opts.gated;
    const left = (!mini && !gated && !opts.lockMode)
      ? '<button class="my-lock-x" type="button" aria-label="退出预览">' + CLOSE_ICO + '</button>'
      : '<span class="my-lock-carrier">Yanio</span>';
    return '<div class="my-lock-wall"></div>' +
      '<div class="my-lock-dim"></div>' +
      '<div class="my-lock-scrim"></div>' +
      '<div class="my-lock-status">' + left +
        '<span class="my-lock-sys">' + SIGNAL_ICO + WIFI_ICO + BATT_ICO + '</span>' +
      '</div>' +
      '<div class="my-lock-hero">' +
        '<span class="my-lock-padlock" aria-hidden="true">' + LOCK_ICO + '</span>' +
        (l.date ? '<div class="my-lock-date">' + dateText() + '</div>' : '') +
        '<div class="my-lock-clock">' + clockText() + '</div>' +
        '<div class="my-lock-widget' + (l.quote ? '' : ' solo') + '">' +
          '<span class="my-lock-name">' + esc(myName(l)) + '</span>' +
          (l.quote ? '<p class="my-lock-quote">' + esc(l.quote) + '</p>' : '') +
        '</div>' +
      '</div>' +
      (l.notif ? '<div class="my-lock-notifs">' + notifHtml(l) + '</div>' : '<div class="my-lock-spacer"></div>') +
      '<div class="my-lock-bottom">' +
        '<div class="my-lock-acts">' +
          '<div class="my-lock-qslot">' + quickBtn(l, l.quickL, mini) + '</div>' +
          '<button class="my-lock-unlock" type="button" data-ml-unlock>' +
            '<span class="my-lock-chev" aria-hidden="true">' + CHEV_ICO + '</span>' +
            '<span>' + (gated ? '上滑输入密码' : '上滑解锁') + '</span>' +
          '</button>' +
          '<div class="my-lock-qslot end">' + quickBtn(l, l.quickR, mini) + '</div>' +
        '</div>' +
        '<div class="my-lock-home" aria-hidden="true"></div>' +
      '</div>';
  }
  function applyWallFx(node, l, wall) {
    if (!node) return;
    const w = node.querySelector('.my-lock-wall');
    if (w) {
      applyWallBg(w, wall);
      w.style.filter = l.blur ? 'blur(' + l.blur + 'px)' : '';
      w.style.transform = l.blur ? 'scale(1.1)' : '';
    }
    const dim = node.querySelector('.my-lock-dim');
    if (dim) dim.style.opacity = String((Number(l.dim) || 0) / 100);
  }

  /* ---------------- 实时预览（设计页里的手机小壳） ---------------- */
  function miniHtml(l) {
    const wall = wallOf(l);
    return '<div class="my-lock' + (wall.dark ? ' dark' : '') + fontClass(l) + '" data-lk-mini-lock style="--ml-size:' + (Number(l.size) || 80) + 'px">' +
      screenHtml(l, { mini: true, gated: !!l.pass }) + '</div>';
  }
  function paintMini(root, l) {
    const stage = root.querySelector('[data-lk-mini]');
    if (!stage) return;
    stage.innerHTML = miniHtml(l);
    const node = stage.querySelector('[data-lk-mini-lock]');
    if (node) applyWallFx(node, l, wallOf(l));
  }
  /* 一分钟跳一次数字：全屏预览自己有时钟定时器，这里只照顾设计页里那块小预览 */
  setInterval(function () {
    document.querySelectorAll('[data-lk-mini-lock]').forEach(function (node) {
      const c = node.querySelector('.my-lock-clock');
      if (c) c.textContent = clockText();
      const d = node.querySelector('.my-lock-date');
      if (d) d.textContent = dateText();
    });
  }, 15000);

  /* ---------------- 预览 / 立刻锁屏 ---------------- */
  let preview = null, previewTimer = null;
  let previewPass = '', passMode = 'lock', passBuf = '';
  let closeOnUnlock = false, pendingApp = '';
  const BETA_CODE = (window.YanioBeta && window.YanioBeta.code) || '56764398';

  function openPreview(mode) {
    const lockMode = mode === 'lock';
    closePreview();
    closeOnUnlock = lockMode;
    pendingApp = '';
    if (lockMode && H.closePanel) H.closePanel();
    const l = L();
    const wall = wallOf(l);
    const gated = /^\d{4}$/.test(String(l.pass || '').trim());
    previewPass = gated ? String(l.pass).trim() : '';
    const el = document.createElement('div');
    el.className = 'my-lock-overlay';
    el.setAttribute('data-lock-mode', lockMode ? 'lock' : 'preview');
    el.innerHTML =
      '<div class="my-lock' + (wall.dark ? ' dark' : '') + fontClass(l) + '" style="--ml-size:' + (Number(l.size) || 80) + 'px">' +
      screenHtml(l, { gated: gated, lockMode: lockMode }) +
      '<div class="my-lock-pass" hidden data-mlp>' +
        '<div class="mlp-card">' +
          '<button class="mlp-back" type="button" data-mlp-back aria-label="返回锁屏">×</button>' +
          '<b class="mlp-title" data-mlp-title>输入锁屏密码</b>' +
          '<div class="mlp-dots" data-mlp-dots></div>' +
          '<div class="mlp-pad" data-mlp-pad></div>' +
          '<button class="mlp-forgot" type="button" data-mlp-forgot>忘记密码？</button>' +
        '</div>' +
      '</div>' +
      '</div>';

    document.body.appendChild(el);
    preview = el;
    applyWallFx(el, l, wall);

    const clock = el.querySelector('.my-lock-clock');
    previewTimer = setInterval(function () {
      if (!preview) return;
      clock.textContent = clockText();
      const dt = preview.querySelector('.my-lock-date');
      if (dt) dt.textContent = dateText();
    }, 10000);

    let y0 = null;
    el.addEventListener('pointerdown', function (e) {
      const ov = el.querySelector('[data-mlp]');
      if (ov && !ov.hidden) { y0 = null; return; }
      if (!e.target.closest('.my-lock')) { y0 = null; return; }
      y0 = e.clientY;
    });
    el.addEventListener('pointerup', function (e) {
      const ov = el.querySelector('[data-mlp]');
      if (ov && !ov.hidden) { y0 = null; return; }
      if (y0 != null && y0 - e.clientY > 56) { gated ? openPass() : exitPreview(); }
      y0 = null;
    });
    el.addEventListener('pointercancel', function () { y0 = null; });
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-mlp-back]') || e.target.classList.contains('my-lock-pass')) {
        const ov = preview && preview.querySelector('[data-mlp]');
        if (ov) { ov.hidden = true; passBuf = ''; passMode = 'lock'; pendingApp = ''; }
        return;
      }
      const key = e.target.closest('[data-mlp-key]');
      if (key) { passKey(key.dataset.mlpKey); return; }
      if (e.target.closest('[data-mlp-del]')) { passDel(); return; }
      if (e.target.closest('[data-mlp-forgot]')) {
        passMode = passMode === 'beta' ? 'lock' : 'beta';
        passBuf = '';
        paintPass();
        return;
      }
      if (e.target.closest('.my-lock-x')) { closePreview(); return; }
      if (e.target.closest('[data-ml-unlock]')) {
        if (gated) openPass(); else exitPreview();
        return;
      }
      const app = e.target.closest('[data-ml-app]');
      if (app) {
        const id = app.dataset.mlApp;
        if (gated) { pendingApp = id; openPass(); return; }
        launchApp(id);
      }
    });
    document.addEventListener('keydown', onKey, true);
    setTimeout(function () {
      const b = el.querySelector('[data-ml-unlock]');
      if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    }, 30);
  }

  function exitPreview() {
    const lockMode = closeOnUnlock;
    closePreview();
    if (lockMode && H.closePanel) H.closePanel();
  }
  function launchApp(id) {
    const lockMode = closeOnUnlock;
    closePreview();
    if (lockMode && H.closePanel) H.closePanel();
    setTimeout(function () { H.openApp(id); }, 140);
  }

  /* ---------------- 密码门 ---------------- */
  function passLen() { return passMode === 'beta' ? BETA_CODE.length : previewPass.length; }
  function passPadHtml() {
    const del = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 5.5H9.5L3 12l6.5 6.5H20a1.5 1.5 0 0 0 1.5-1.5V7A1.5 1.5 0 0 0 20 5.5z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';
    let h = '';
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (n) {
      h += '<button class="mlp-key" type="button" data-mlp-key="' + n + '">' + n + '</button>';
    });
    h += '<button class="mlp-key ghost" type="button" tabindex="-1"></button>';
    h += '<button class="mlp-key" type="button" data-mlp-key="0">0</button>';
    h += '<button class="mlp-key" type="button" data-mlp-del aria-label="删除">' + del + '</button>';
    return h;
  }
  function openPass() {
    if (!preview || !previewPass) return;
    passMode = 'lock';
    passBuf = '';
    const ov = preview.querySelector('[data-mlp]');
    if (!ov) return;
    ov.querySelector('[data-mlp-pad]').innerHTML = passPadHtml();
    paintPass();
    ov.hidden = false;
  }
  function paintPass() {
    if (!preview) return;
    const ov = preview.querySelector('[data-mlp]');
    if (!ov) return;
    ov.querySelector('[data-mlp-title]').textContent = passMode === 'beta' ? '输入内测口令' : (pendingApp ? '解锁后打开应用' : '输入锁屏密码');
    ov.querySelector('[data-mlp-forgot]').textContent = passMode === 'beta' ? '改用锁屏密码' : '忘记密码？';
    const dots = ov.querySelector('[data-mlp-dots]');
    let h = '';
    for (let i = 0; i < passLen(); i++) {
      h += '<i' + (i < passBuf.length ? ' class="full"' : '') + '></i>';
    }
    dots.innerHTML = h;
  }
  function passKey(d) {
    if (!preview || passBuf.length >= passLen()) return;
    passBuf += String(d);
    paintPass();
    if (passBuf.length === passLen()) setTimeout(checkPass, 180);
  }
  function passDel() {
    if (!preview) return;
    passBuf = passBuf.slice(0, -1);
    paintPass();
  }
  function checkPass() {
    const ok = passBuf === (passMode === 'beta' ? BETA_CODE : previewPass);
    if (ok) {
      const forced = passMode === 'beta';
      const app = pendingApp;
      const lockMode = closeOnUnlock;
      closePreview();
      if (lockMode && H.closePanel) H.closePanel();
      toast(forced ? '内测口令已强制解锁' : '已解锁');
      if (app) setTimeout(function () { H.openApp(app); }, 140);
      return;
    }
    if (!preview) return;
    const dots = preview.querySelector('[data-mlp-dots]');
    if (dots) dots.classList.add('err');
    setTimeout(function () {
      passBuf = '';
      if (preview) paintPass();
    }, 420);
  }
  /* 捕获阶段先拦：锁屏盖着时别让底下的面板 / 全局 ESC 快捷键跟着响应 */
  function onKey(e) {
    if (!preview) return;
    const ov = preview.querySelector('[data-mlp]');
    if (ov && !ov.hidden) {
      e.stopPropagation();
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); passKey(e.key); return; }
      if (e.key === 'Backspace') { e.preventDefault(); passDel(); return; }
      if (e.key === 'Escape') {
        e.preventDefault();
        ov.hidden = true;
        passBuf = '';
        passMode = 'lock';
        pendingApp = '';
      }
      return;
    }
    if (previewPass) { e.stopPropagation(); return; }
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); exitPreview(); }
  }
  function closePreview() {
    document.removeEventListener('keydown', onKey, true);
    if (previewTimer) { clearInterval(previewTimer); previewTimer = null; }
    if (preview) { preview.remove(); preview = null; }
    previewPass = '';
    passMode = 'lock';
    passBuf = '';
    pendingApp = '';
    closeOnUnlock = false;
  }

  /* ---------------- 设计页 ---------------- */
  function wallSwatches(l) {
    const cur = wallOf(l);
    const list = WALLS.map(function (w) {
      return '<button class="my-wall' + (w.dark ? ' dark' : '') + (l.wall === w.id ? ' on' : '') + '" type="button" data-lk-wall="' + w.id + '" style="background-image:' + w.css + '" aria-label="' + w.name + '"><span>' + w.name + '</span></button>';
    });
    if (l.custom) {
      list.push('<button class="my-wall' + (l.lightText ? ' dark' : '') + (l.wall === 'custom' ? ' on' : '') + '" type="button" data-lk-wall="custom" style="background-image:' + esc(cur.css) + '" aria-label="我的图"><span>我的图</span></button>');
    }
    return '<div class="my-wall-grid">' + list.join('') + '</div>';
  }
  function segHtml(key, options, val) {
    return '<div class="rp-seg" data-lk-seg="' + key + '">' + options.map(function (o) {
      return '<button type="button" data-v="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' class="on"' : '') + '>' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function sliderHtml(key, label, val, min, max, step, unit) {
    const pct = Math.round((Number(val) - min) / (max - min) * 100);
    return '<div class="lk-slider">' +
      '<div class="lk-slider-k"><span>' + label + '</span><em data-lk-val="' + key + '">' + val + unit + '</em></div>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-lk-range="' + key + '" style="--lk-p:' + pct + '%" aria-label="' + esc(label) + '">' +
      '</div>';
  }
  function switchHtml(key, label, sub, on) {
    return '<div class="rp-line"><span class="rp-k">' + label + '<small>' + sub + '</small></span>' +
      '<button class="rp-switch' + (on ? ' on' : '') + '" type="button" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-lk-switch="' + key + '"><i></i></button></div>';
  }

  let lockTab = 'wall';
  function buildLock(el) {
    const sc = el.scrollTop || 0;
    const l = L();
    const wall = wallOf(l);
    const tabs = [
      ['wall', '壁纸', '壁纸'],
      ['clock', '时钟', '时钟'],
      ['text', '文案', '文案'],
      ['display', '显示', '显示'],
      ['pass', '密码', '锁屏密码']
    ];
    el.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'yg-page pg-lock';
    el.appendChild(root);
    const quickOpts = QUICK_APPS.map(function (q) { return [q.id, q.name]; });

    root.innerHTML = '<div class="rp-sec yg-sec">' +
      H.hero('MY LOCK', '我的锁屏', '给自己的锁屏：选壁纸、调时钟、写一句话、挑快捷键；上方预览会随设置实时变化，点开看全屏效果。') +

      '<div class="rp-group lk-pv-group"><h4 class="rp-gt"><span>00</span>实时预览</h4>' +
        '<div class="rp-card lk-pv-card">' +
          '<div class="lk-pv-wrap">' +
            '<div class="lk-pv" role="button" tabindex="0" data-lk-act="preview" aria-label="预览锁屏">' +
              '<div class="lk-pv-clip"><div class="lk-pv-stage" data-lk-mini></div></div>' +
            '</div>' +
          '</div>' +
          '<p class="rp-hint" style="text-align:center">点上方小预览或下方「预览锁屏」看全屏；预览里上滑 / 点按钮回到这里。</p>' +
        '</div>' +
      '</div>' +
      Y.util.tabBarHtml(tabs, lockTab) +

      '<div class="rp-group" data-utab-sec="wall"><h4 class="rp-gt"><span>01</span>壁纸</h4>' +
        '<div class="rp-card">' +
          wallSwatches(l) +
          '<div class="id-acts" style="margin-top:10px">' +
            '<button class="id-btn" type="button" data-lk-act="upload">上传壁纸</button>' +
            '<button class="id-btn ghost" type="button" data-lk-act="reset-wall">恢复默认</button>' +
          '</div>' +
          '<p class="rp-hint">当前：' + esc(wall.name) + '。上传的图会压到 1400px、存在本机。</p>' +
          sliderHtml('dim', '压暗遮罩', l.dim, 0, 70, 5, '%') +
          sliderHtml('blur', '背景模糊', l.blur, 0, 16, 1, 'px') +
          '<input type="file" accept="image/*" data-lk-file class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>' +
      '</div>' +

      '<div class="rp-group" data-utab-sec="clock"><h4 class="rp-gt"><span>02</span>时钟</h4>' +
        '<div class="rp-card">' +
          segHtml('font', [['sans', '系统'], ['serif', '衬线'], ['mono', '等宽']], l.font) +
          sliderHtml('size', '字号', l.size, 52, 108, 2, 'px') +
          switchHtml('date', '显示日期', '时钟上方那行', l.date) +
        '</div>' +
      '</div>' +

      '<div class="rp-group" data-utab-sec="text"><h4 class="rp-gt"><span>03</span>文案</h4>' +
        '<div class="rp-card">' +
          '<label class="id-field"><span>锁屏名<small>显示在时钟下面，留空就用「我的手机」</small></span>' +
            '<input class="id-input" type="search" maxlength="16" data-lk-text="name" value="' + esc(l.name) + '" placeholder="我的手机"></label>' +
          '<label class="id-field" style="margin-top:10px"><span>一句话<small>最多 40 字，留空就不显示</small></span>' +
            '<input class="id-input" type="search" maxlength="40" data-lk-text="quote" value="' + esc(l.quote) + '" placeholder="慢一点，也没关系。"></label>' +
        '</div>' +
      '</div>' +

      '<div class="rp-group" data-utab-sec="display"><h4 class="rp-gt"><span>04</span>显示</h4>' +
        '<div class="rp-card">' +
          switchHtml('notif', '消息通知', '锁屏上显示 TA 最近三条', l.notif) +
          switchHtml('quick', '底部快捷键', '可分别选择左右两枚圆钮', l.quick) +
          '<div class="rp-line col"><span class="rp-k">左侧快捷键</span>' + segHtml('quickL', quickOpts, l.quickL) + '</div>' +
          '<div class="rp-line col"><span class="rp-k">右侧快捷键</span>' + segHtml('quickR', quickOpts, l.quickR) + '</div>' +
          '<p class="rp-hint">选「无」就不显示那一枚；设了锁屏密码时，点快捷键会先要求解锁。</p>' +
          switchHtml('lightText', '深色壁纸用浅色字', '只对你上传的图生效', l.lightText) +
        '</div>' +
      '</div>' +

      '<div class="rp-group" data-utab-sec="pass"><h4 class="rp-gt"><span>05</span>密码</h4>' +
        '<div class="rp-card">' +
          '<div class="rp-line" style="margin-top:2px"><span class="rp-k">锁屏密码<small>' + (l.pass ? '已设置 · 上滑解锁要先输密码' : '4 位数字；忘记时可用内测口令强制解锁') + '</small></span>' +
            '<div class="id-acts" style="margin:0">' +
              '<button class="id-btn" type="button" data-lk-act="pass-edit">' + (l.pass ? '修改密码' : '设置密码') + '</button>' +
              (l.pass ? '<button class="id-btn ghost" type="button" data-lk-act="pass-clear">清除</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="lk-pass-edit" hidden>' +
            '<label class="id-field" style="margin-top:12px"><span>4 位数字<small>忘记时可用内测口令强制解锁</small></span>' +
              '<input class="id-input" type="search" data-mask inputmode="numeric" autocomplete="off" maxlength="4" data-lk-newpass placeholder="····"></label>' +
            '<label class="id-field" style="margin-top:10px"><span>再输一次确认</span>' +
              '<input class="id-input" type="search" data-mask inputmode="numeric" autocomplete="off" maxlength="4" data-lk-newpass2 placeholder="····"></label>' +
            '<div class="id-acts" style="margin-top:10px">' +
              '<button class="id-btn" type="button" data-lk-act="pass-save">保存密码</button>' +
              '<button class="id-btn ghost" type="button" data-lk-act="pass-cancel">取消</button>' +
            '</div>' +
          '</div>' +
          '<p class="rp-hint">设密码后，预览 / 立刻锁屏时上滑要先输密码，左上角 × 也会藏起来；忘记密码就点「忘记密码」输内测口令强制打开。</p>' +
        '</div>' +
      '</div>' +

      '<div class="rp-card" style="margin-top:14px">' +
        '<div class="id-acts" style="margin:0">' +
          '<button class="id-btn" type="button" data-lk-act="preview">预览锁屏</button>' +
          '<button class="id-btn ghost" type="button" data-lk-act="now">立刻锁屏</button>' +
          '<button class="id-btn ghost" type="button" data-lk-act="reset-all">恢复默认</button>' +
        '</div>' +
        '<p class="rp-hint">「预览锁屏」上滑 / Esc 回到这里；「立刻锁屏」解锁后直接回到桌面。</p>' +
      '</div>' +
    '</div>';

    paintMini(root, l);
    Y.util.bindTabs(root, tabs, lockTab, function (k) { lockTab = k; });

    const customWallBtn = root.querySelector('[data-lk-wall="custom"]');
    if (customWallBtn && wall.ref) applyWallBg(customWallBtn, wall);

    const file = root.querySelector('[data-lk-file]');
    file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      readWall(f, el);
    });

    let saveTimer = null;
    const pending = {};
    function flushPending() {
      clearTimeout(saveTimer);
      if (!Object.keys(pending).length) return false;
      const next = L();
      Object.keys(pending).forEach(function (k) { next[k] = pending[k]; });
      Object.keys(pending).forEach(function (k) { delete pending[k]; });
      save(next);
      return true;
    }

    root.addEventListener('input', function (e) {
      const input = e.target.closest('[data-lk-text]');
      if (input) {
        pending[input.dataset.lkText] = input.value;
        clearTimeout(saveTimer);
        const cur = L();
        Object.keys(pending).forEach(function (k) { cur[k] = pending[k]; });
        paintMini(root, cur);
        saveTimer = setTimeout(flushPending, 180);
        return;
      }
      const range = e.target.closest('[data-lk-range]');
      if (range) {
        flushPending();
        const key = range.dataset.lkRange;
        const val = Number(range.value);
        const min = Number(range.min), max = Number(range.max);
        range.style.setProperty('--lk-p', Math.round((val - min) / (max - min) * 100) + '%');
        const valEl = root.querySelector('[data-lk-val="' + key + '"]');
        if (valEl) valEl.textContent = val + (key === 'dim' ? '%' : 'px');
        const next = L();
        next[key] = val;
        save(next);
        paintMini(root, next);
        return;
      }
      const np = e.target.closest('[data-lk-newpass],[data-lk-newpass2]');
      if (np) {
        const v = String(np.value || '').replace(/\D/g, '').slice(0, 4);
        if (v !== np.value) np.value = v;
      }
    });

    root.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.lk-pv')) {
        e.preventDefault();
        openPreview('preview');
      }
    });

    root.addEventListener('click', function (e) {
      const wallBtn = e.target.closest('[data-lk-wall]');
      if (wallBtn) {
        flushPending();
        const next = L();
        next.wall = wallBtn.dataset.lkWall;
        save(next);
        buildLock(el);
        return;
      }
      const seg = e.target.closest('[data-lk-seg] button');
      if (seg) {
        flushPending();
        const key = seg.parentElement.dataset.lkSeg;
        const next = L();
        next[key] = key === 'size' ? Number(seg.dataset.v) : seg.dataset.v;
        save(next);
        seg.parentElement.querySelectorAll('button').forEach(function (b) {
          b.classList.toggle('on', b === seg);
        });
        paintMini(root, next);
        return;
      }
      const sw = e.target.closest('[data-lk-switch]');
      if (sw) {
        flushPending();
        const key = sw.dataset.lkSwitch;
        const next = L();
        next[key] = !next[key];
        save(next);
        sw.classList.toggle('on', next[key]);
        sw.setAttribute('aria-checked', next[key] ? 'true' : 'false');
        paintMini(root, next);
        return;
      }
      const act = e.target.closest('[data-lk-act]');
      if (!act) return;
      const which = act.dataset.lkAct;
      if (which === 'preview') { flushPending(); openPreview('preview'); return; }
      if (which === 'now') { flushPending(); openPreview('lock'); return; }
      if (which === 'upload') { file.click(); return; }
      if (which === 'reset-wall') {
        flushPending();
        const next = L();
        next.wall = 'paper';
        save(next);
        buildLock(el);
        toast('壁纸已恢复纸白');
        return;
      }
      if (which === 'reset-all') {
        clearTimeout(saveTimer);
        Object.keys(pending).forEach(function (k) { delete pending[k]; });
        save(JSON.parse(JSON.stringify(DEF)));
        buildLock(el);
        toast('锁屏已恢复默认');
        return;
      }
      if (which === 'pass-edit') {
        flushPending();
        const card = act.closest('.rp-card');
        const ed = card.querySelector('.lk-pass-edit');
        if (ed) {
          ed.hidden = !ed.hidden;
          if (!ed.hidden) { const i = ed.querySelector('[data-lk-newpass]'); if (i) i.focus(); }
        }
        return;
      }
      if (which === 'pass-cancel') {
        const ed = act.closest('.rp-card').querySelector('.lk-pass-edit');
        if (ed) { ed.hidden = true; ed.querySelectorAll('input').forEach(function (i) { i.value = ''; }); }
        return;
      }
      if (which === 'pass-clear') {
        flushPending();
        const next = L();
        next.pass = '';
        save(next);
        buildLock(el);
        toast('密码已清除，上滑直接解锁');
        return;
      }
      if (which === 'pass-save') {
        flushPending();
        const card = act.closest('.rp-card');
        const a = (card.querySelector('[data-lk-newpass]') || {}).value || '';
        const b = (card.querySelector('[data-lk-newpass2]') || {}).value || '';
        const na = a.replace(/\D/g, '').trim();
        const nb = b.replace(/\D/g, '').trim();
        if (!/^\d{4}$/.test(na)) { toast('请输入 4 位数字'); return; }
        if (na !== nb) { toast('两次输入不一样，再试一次'); return; }
        const next = L();
        next.pass = na;
        save(next);
        buildLock(el);
        toast('锁屏密码已设置');
      }
    });

    el.scrollTop = sc;
  }

  function readWall(file, el) {
    if (!file) return;
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || '')) { toast('选一张图片'); return; }
    if (file.size > 25e6) { toast('图片太大了，请选 25MB 以内的'); return; }
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const max = 1400;
        const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        try { cv.getContext('2d').drawImage(img, 0, 0, w, h); } catch (e) {}
        let data = '';
        try { data = cv.toDataURL('image/jpeg', 0.85); } catch (e) {}
        if (!data) data = String(reader.result || '');
        const M = Y.store && Y.store.media;
        if (!M) { toast('本机存储不可用'); return; }
        M.put('lock-wall-' + Date.now(), data).then(function (ref) {
          const next = L();
          next.custom = ref;
          next.wall = 'custom';
          save(next);
          buildLock(el);
          toast('壁纸已换上');
        }, function () { toast('这张图存不下，换一张小一点的'); });
      };
      img.onerror = function () { toast('这张图读不出来，换一张'); };
      img.src = String(reader.result || '');
    };
    reader.onerror = function () { toast('这个文件读不出来'); };
    reader.readAsDataURL(file);
  }

  H.register('lockscreen', { title: '我的锁屏', build: buildLock });

  window.YanioLock = {
    open: function () { openPreview('preview'); },
    lock: function () { openPreview('lock'); },
    close: closePreview,
    isOpen: function () { return !!preview; }
  };
})();
