/* yanio · TA 的手机：应用共用小工具
   手机里只读桌面/聊天已有的数据：动态、短信、通话、收藏都与用户视角同源。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const A = Y.art;
  const M = Y.materials;
  const S = Y.store;

  const HOME_KEY = 'yanio.glass.home.v1';

  /* ---------------- 共用 ---------------- */
  function esc(s) { return U.esc(s); }
  function empty(title, sub) {
    return '<div class="app-empty"><b>' + esc(title) + '</b>' + (sub ? esc(sub) : '') + '</div>';
  }
  function tabbar(items, active, attr) {
    return '<div class="app-tabs">' + items.map((it) =>
      '<button class="app-tab' + (it[0] === active ? ' on' : '') + '" type="button" data-' + attr + '="' + it[0] + '">' + esc(it[1]) + '</button>'
    ).join('') + '</div>';
  }
  function photoArt(p, cls) {
    if (!p) return '';
    const src = mediaSrc(p.ref || p.src);
    if (src) return '<img src="' + esc(src) + '" alt="' + esc(p.name || '照片') + '" loading="lazy">';
    return A.photo(p.art || 1);
  }
  /* 手机视图在 views/phone/ 里，assets/ 这类根目录相对路径要补上 ../../ */
  function mediaSrc(ref) {
    if (!ref) return '';
    let src = '';
    try { src = S.media.src(ref) || ''; } catch (e) {}
    if (!src) return '';
    if (/^(data:|blob:|https?:|\/|#)/i.test(src)) return src;
    return '../../' + String(src).replace(/^\.\//, '');
  }
  function dayShort(key) {
    const parts = String(key || '').split('-');
    return parts[1] ? (Number(parts[1])) + ' 月 ' + Number(parts[2]) + ' 日' : key;
  }
  function typeLabel(t) {
    return { in: '呼入', out: '呼出', missed: '未接' }[t] || '通话';
  }
  function durText(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    if (!sec) return '未接通';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? m + ' 分' + (s ? ' ' + s + ' 秒' : '') : s + ' 秒';
  }
  function totalText(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return h + ' 小时' + (m ? ' ' + m + ' 分' : '');
    if (m) return m + ' 分钟' + (s ? ' ' + s + ' 秒' : '');
    return s + ' 秒';
  }
  function photosAll(d) {
    const out = (d.photos || []).slice();
    try {
      M.images(d.id).forEach((im) => {
        if (!out.some((x) => x.id === im.id)) {
          out.push({ id: im.id, album: im.album || '日常', name: im.name || '一张照片', note: im.note || '', at: im.at || 0, ref: im.ref || '', src: im.src || '', uploaded: 1 });
        }
      });
    } catch (e) {}
    /* 梦女在聊天里发过的图片：梦角收进了「收藏」相册；只取当前手机对应联系人的聊天 */
    try {
      const cp = chatProfile();
      const phoneCid = String((d && d.id) || '');
      if (phoneCid && cp && cp.id && String(cp.id) !== phoneCid) throw new Error('skip');
      Y.chat.messages().forEach((m) => {
        if (!m || m.from !== 'me' || (m.kind !== 'pic' && m.kind !== 'image')) return;
        const raw = String(m.img || m.src || '');
        if (!raw) return;
        const id = 'chatimg-' + m.id;
        if (out.some((x) => x.id === id)) return;
        out.push({
          id: id,
          album: '收藏',
          name: (m.text && m.text !== '[图片]') ? m.text : '你发来的照片',
          note: '梦角收藏了你发的照片',
          at: Number(m.at) || 0,
          ref: raw.indexOf('mref:') === 0 ? raw : '',
          src: raw.indexOf('mref:') === 0 ? '' : raw,
          like: 1,
          fromUser: 1
        });
      });
    } catch (e) {}
    /* TA 截下来的聊天：单独存在 yanio.phone.shots.v1.<id>，合并进「截图」相册 */
    try {
      const key = 'yanio.phone.shots.v1.' + ((d && d.id) || chatProfile().id || 'ta');
      const arr = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(arr)) {
        arr.forEach((p) => {
          if (p && p.id && p.src && !out.some((x) => x.id === p.id)) out.push(p);
        });
      }
    } catch (e) {}
    return out.sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  /* ---------------- 桌面 / 聊天同源数据 ---------------- */
  function home() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(HOME_KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    ['sms', 'calls', 'moments', 'photos', 'searches'].forEach((k) => {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    return d;
  }
  function saveHome(d) {
    try { localStorage.setItem(HOME_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }
  function chatProfile() {
    try { return Y.chat.profile() || { id: 'ta', name: '联系人', me: '你' }; } catch (e) {}
    return { id: 'ta', name: '联系人', me: '你' };
  }
  function taName() {
    const p = chatProfile();
    return String((p && p.name) || '联系人');
  }
  function meName() {
    const p = chatProfile();
    const n = String((p && p.me) || '');
    return n && n !== '我' && n !== '用户' && n !== '序' ? n : '你';
  }
  /* TA 手机里的短信：只和用户这一条线，内容来自桌面的短信 */
  function smsThread() {
    const d = home();
    const p = chatProfile();
    const pid = String((p && p.id) || 'ta');
    const id = 'sms-' + pid;
    let t = d.sms.find((x) => x && x.id === id);
    /* 动态私信是独立的 dm- 会话，不能被短信按昵称收编；
       旧版无联系人 id 的同名会话只归默认联系人，已有别的联系人 id 的不抢 */
    if (!t) {
      let firstId = 'ta';
      try { const C = Y && Y.contacts; if (C && C.list) { const l = C.list(); if (l[0] && l[0].id) firstId = String(l[0].id); } } catch (e) {}
      if (pid === firstId || pid === 'ta') {
        t = d.sms.find((x) => {
          if (!x || x.id === id || x.ch === 'dm' || String(x.id || '').indexOf('dm-') === 0) return false;
          if (String(x.name || '').trim() !== taName()) return false;
          const m = /^(?:sms|dm)-(.+)$/.exec(String(x.id || ''));
          try {
            const C = Y && Y.contacts;
            if (m && m[1] && C && C.get && C.get(m[1])) return false;
          } catch (e) {}
          return true;
        });
      }
    }
    return t || null;
  }
  /* 桌面的通话记录：用户拨给当前联系人 TA 的那几通，在 TA 这边是呼入；
     多联系人时只取打给这位联系人的记录（旧记录没有 contactId 时保留兼容） */
  function homeCalls() {
    let cid = '';
    try { const p = chatProfile(); cid = String((p && p.id) || ''); } catch (e) {}
    let firstId = 'ta';
    try { const C = Y.contacts; if (C && C.list) { const l = C.list(); if (l[0] && l[0].id) firstId = l[0].id; } } catch (e) {}
    return home().calls.slice().filter((c) => {
      if (!c || !c.at) return false;
      if (c.contactId) return !cid || String(c.contactId) === cid;
      /* 旧通话没有 contactId：只属于默认联系人，不能出现在每位联系人的手机里 */
      return !cid || cid === firstId || cid === 'ta';
    }).map((c) => ({
      id: c.id || ('hc-' + c.at),
      name: meName(),
      type: 'in',
      at: Number(c.at) || 0,
      sec: Math.max(0, Number(c.sec) || 0),
      mode: c.mode || 'voice',
      cost: Math.max(0, Number(c.cost) || 0),
      transcript: Array.isArray(c.transcript) ? c.transcript.slice() : [],
      real: 1
    }));
  }
  /* 动态：只保留用户和 TA 自己的，别的联系人不在 TA 手机里出现 */
  function moments() {
    const d = home();
    const p = chatProfile();
    const ta = taName();
    const tid = String(p.id || 'ta');
    let firstId = 'ta';
    try { const C = Y && Y.contacts; if (C && C.list) { const l = C.list(); if (l[0] && l[0].id) firstId = String(l[0].id); } } catch (e) {}
    return d.moments.filter((m) => {
      if (!m || !m.text) return false;
      if (!m.by) return true;                         // 用户发的
      /* 有 byId 只认 byId；无 byId 的旧动态只归默认联系人，同名联系人互不串 */
      if (m.byId) return String(m.byId) === tid;
      return tid === firstId && String(m.by) === ta;
    }).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
  }

  /* ---------------- 原生桌面聊天页（POV 联系人视角）外壳 ----------------
     七个聊天框里 qchat / vchat / tchat / 音乐私信 在手机里也直接复用桌面原生页面：
     由 home-host.js 注入的 Home.pov='ta' 负责视角，这里只做账号未开通引导 + 原生页容器。 */
  function boxInfo() {
    let cid = '', name = '';
    try {
      const C = Y.contacts;
      if (C) {
        if (typeof C.activeId === 'function') cid = String(C.activeId() || '');
        if (typeof C.active === 'function') {
          const c = C.active();
          if (c && c.id) { cid = cid || String(c.id); name = String(c.name || ''); }
        }
        if (cid && typeof C.name === 'function') name = String(C.name(cid, 'chat') || name || '');
      }
    } catch (e) {}
    const p = chatProfile();
    if (!cid) cid = String((p && p.id) || 'ta');
    if (!name) name = String((p && p.name) || '联系人');
    return { id: cid, name: name };
  }
  function boxAccountOn(cid, acc) {
    try {
      const C = Y.contacts;
      if (C && typeof C.accountOn === 'function') return !!C.accountOn(cid, acc);
    } catch (e) {}
    return true;
  }
  function boxGateHtml(key, acc, label, title, info) {
    return '<div class="pbox-app" data-box="' + esc(key) + '">' +
      '<header class="pbox-top">' +
        '<button class="app-back" type="button" data-app-back aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '<span class="pbox-top-main"><b class="pbox-title">' + esc(title || label) + '</b></span>' +
      '</header>' +
      '<div class="pbox-gate" role="status">' +
        '<b>' + esc('「' + info.name + '」没有开通' + label) + '</b>' +
        '<span>去桌面「联系人 → 详情」里可以随时开启这个账号，开启后这里就能收发了。</span>' +
      '</div>' +
    '</div>';
  }
  function nativeBoxApp(key, opts) {
    opts = opts || {};
    const acc = opts.account || key;
    const label = opts.label || key;
    const title = opts.title || label;
    if (!Y || !Y.phoneApps) return;
    Y.phoneApps.register(key, {
      render: function () {
        const info = boxInfo();
        if (!boxAccountOn(info.id, acc)) {
          return { bare: true, title: title, body: boxGateHtml(key, acc, label, title, info) };
        }
        return {
          bare: true, title: title,
          body: '<div class="phone-native phone-native-box phone-native-' + esc(key) + '" id="phone-' + esc(key) + '-root"></div>'
        };
      },
      bind: function (ctx, root) {
        const el = root && root.querySelector ? root.querySelector('#phone-' + key + '-root') : null;
        /* 账号未开通时渲染的是引导页，没有原生容器：不要覆盖引导 */
        if (!el) return;
        const H = window.YanioPhoneHome || window.Home;
        if (!H || typeof H.openPanel !== 'function') {
          root.innerHTML = '<div class="app-empty"><b>' + esc(title) + '还没准备好</b></div>';
          return;
        }
        H.openPanel(key, el);
      },
      stop: function () {
        try { if (window.YanioPhoneHome && window.YanioPhoneHome.unmount) window.YanioPhoneHome.unmount(); } catch (e) {}
      }
    });
  }

  window.Y.phoneAppsShared = {
    HOME_KEY, esc, empty, tabbar, photoArt, dayShort, typeLabel,
    durText, totalText, photosAll, home, saveHome, chatProfile, taName, meName,
    smsThread, homeCalls, moments, mediaSrc,
    boxInfo, boxAccountOn, nativeBoxApp
  };
})();
