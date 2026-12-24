/* yanio · 桌面：第二页小组件
   - 顶部宽卡：动态里的黑X主页资料卡（昵称 / @用户名 / 头像 / 帖子 / 关注 / 关注者），
     点开直接落到动态的用户主页（「我」页）；
   - 右下正方形卡：联系人最新收藏内容（读聊天消息 taFav，和查手机 → 收藏同一份；
     现在是单联系人，以后多联系人时按联系人各取最新一条全部列出来），
     点开直达查手机 → 收藏应用；
   只读现有存储键，不新增数据。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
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

  /* ---------------- 联系人最新收藏 ---------------- */
  function preview(m) {
    if (!m) return '[消息]';
    if (m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    if (m.kind === 'pic' || m.kind === 'image') return m.text && m.text !== '[图片]' ? '[图片] ' + m.text : '[图片]';
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if (m.kind === 'card') return String((m.card && m.card.quote) || m.text || '').replace(/\n/g, ' ');
    const L = window.Y && window.Y.links;
    if (L && typeof L.first === 'function') {
      const url = L.first(m.text || '');
      if (url) return L.meta(url).title;
    }
    return m.text || '[消息]';
  }

  /* 旧版收藏可能把 taFav / taSelfFav 存成布尔 true：按消息时间算，
     别让 Number(true)=1 变成 1970 年 */
  function favAtOf(m) {
    if (!m) return 0;
    const norm = function (v) { return v === true ? (Number(m.at) || 0) : (Number(v) || 0); };
    return norm(m.taFav) || norm(m.taSelfFav) || 0;
  }
  /* 按联系人缓存「最新一条收藏」：只有该联系人原始串变了才重新解析，
     避免多联系人时每次聊天写入都把全部档案重新 JSON.parse。 */
  const favChatCache = new Map();
  function activeChatId() {
    try { const C = window.Y && window.Y.contacts; if (C && C.activeId) return String(C.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function chatKeyFor(id) {
    return String(id || 'ta') === activeChatId() ? CHAT_KEY : 'yanio.chat.v1.archive.' + id;
  }
  function latestFavOfRaw(raw) {
    if (!raw) return null;
    let d = null;
    try { d = JSON.parse(raw); } catch (e) { return null; }
    const msgs = d && Array.isArray(d.messages) ? d.messages : [];
    let best = null;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (!m) continue;
      const at = favAtOf(m);
      if (!at) continue;
      if (!best || at > best.at) best = { at: at, text: preview(m) };
    }
    return best;
  }
  function favOfContact(id) {
    const cid = String(id || 'ta');
    const key = chatKeyFor(cid);
    const rev = storageRev(key);
    const hit = favChatCache.get(cid);
    if (hit && hit.key === key && rev != null && hit.rev === rev) return hit.item;
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) { raw = ''; }
    const sig = rev == null ? rawSig(raw) : '';
    if (hit && hit.key === key && rev == null && hit.sig === sig) return hit.item;
    const item = latestFavOfRaw(raw);
    const revNow = storageRev(key);
    favChatCache.set(cid, {
      key: key,
      rev: revNow != null ? revNow : null,
      sig: revNow == null ? rawSig(raw) : '',
      item: item
    });
    return item;
  }

  /* 所有联系人里各取「最新一条收藏」，按时间倒序。
     来源覆盖聊天 / 短信 / 私信 / 动态（taFav 收藏我发的、taSelfFav 收藏自己发的，旧数据 taFav 兼容）。 */
  function latestFavorites() {
    const C = window.Y && window.Y.contacts;
    let contacts = [];
    try { if (C && C.list) contacts = C.list() || []; } catch (e) {}
    let activeEntry = null;
    try { if (C && C.get) activeEntry = C.get(C.activeId ? C.activeId() : 'ta'); } catch (e) {}
    let fallbackName = activeEntry && activeEntry.name ? String(activeEntry.name).trim() : '';
    let d0 = null;
    if (!contacts.length) {
      d0 = readJSON(CHAT_KEY) || {};
      const p0 = d0.profile || {};
      if (!fallbackName) fallbackName = String(p0.name || '联系人').trim() || '联系人';
    }
    if (!fallbackName) fallbackName = '联系人';
    const p0 = (d0 && d0.profile) || {};
    const fallbackCid = String(p0.id || (activeEntry && activeEntry.id) || (C && C.activeId ? C.activeId() : '') || 'ta');
    const groups = new Map();
    function nameOf(cid, fallback) {
      if (C && cid) { try { const n = C.name(cid, 'sms'); if (n) return n; } catch (e) {} }
      return fallback || fallbackName;
    }
    function take(cid, cname, text, at) {
      if (!at) return;
      const key = String(cid || 'ta');
      const prev = groups.get(key);
      if (!prev || at > prev.at) {
        groups.set(key, { contact: cname || fallbackName, text: text, at: at });
      }
    }
    if (contacts.length) {
      const keep = new Set();
      contacts.forEach(function (c) {
        if (!c || !c.id) return;
        keep.add(c.id);
        const item = favOfContact(c.id);
        if (item) take(c.id, nameOf(c.id, c.name), item.text, item.at);
      });
      if (favChatCache.size > keep.size) {
        favChatCache.forEach(function (v, k) { if (!keep.has(k)) favChatCache.delete(k); });
      }
    } else if (d0) {
      const p0 = d0.profile || {};
      const msgs = Array.isArray(d0.messages) ? d0.messages : [];
      msgs.forEach(function (m) {
        if (!m) return;
        const at = favAtOf(m);
        if (!at) return;
        take(String(p0.id || 'ta'), fallbackName, preview(m), at);
      });
    }
    const home = readJSON('yanio.glass.home.v1') || {};
    (Array.isArray(home.sms) ? home.sms : []).forEach(function (t) {
      if (!t || !Array.isArray(t.msgs)) return;
      const tm = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
      const cid = tm && tm[1] ? tm[1] : fallbackCid;
      const cname = nameOf(cid, t.name || fallbackName);
      t.msgs.forEach(function (m) {
        if (!m) return;
        const at = favAtOf(m);
        if (!at) return;
        take(cid, cname, preview(m), at);
      });
    });
    (Array.isArray(home.moments) ? home.moments : []).forEach(function (m) {
      if (!m) return;
      const text = '[动态] ' + String(m.text || (m.shot ? '截图' : '动态')).slice(0, 80);
      const favTime = function (v, atAny) {
        return v === true ? (Number(atAny) || 0) : (Number(v) || 0);
      };
      if (m.by) {
        const at = favTime(m.taSelfFav, m.at) || favTime(m.taFav, m.at);
        if (!at) return;
        const cid = m.byId ? String(m.byId) : fallbackCid;
        take(cid || 'ta', nameOf(cid, m.by || fallbackName), text, at);
        return;
      }
      /* 我的动态被不同联系人各自收藏：taFavByContact 按联系人分开取，
         默认联系人兼容旧 taFav 单字段，不能再一律算到当前联系人头上。 */
      const map = m.taFavByContact && typeof m.taFavByContact === 'object' ? m.taFavByContact : null;
      let got = false;
      if (map) {
        Object.keys(map).forEach(function (cid) {
          const at = favTime(map[cid], m.at);
          if (!at) return;
          got = true;
          take(cid || 'ta', nameOf(cid, fallbackName), text, at);
        });
      }
      const legacy = favTime(m.taFav, m.at);
      if (legacy && !(map && map.ta)) {
        got = true;
        take('ta', nameOf('ta', fallbackName), text, legacy);
      }
      if (!got) return;
    });
    return Array.from(groups.values()).sort(function (a, b) { return b.at - a.at; });
  }

  function when(ts) {
    if (!ts) return '';
    if (typeof H.dayLabel === 'function') return H.dayLabel(ts);
    const d = new Date(Number(ts) || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function paintFavs() {
    const box = $('p2-favs-body');
    if (!box) return;
    const list = latestFavorites();
    const kicker = $('p2-favs-kicker');
    if (kicker) kicker.textContent = list.length > 1 ? '联系人收藏' : 'TA 的收藏';
    if (!list.length) {
      box.classList.remove('is-multi');
      box.innerHTML = '<span class="p2-fav-empty"><b>「还没有收藏」</b><em>TA 在聊天里标星的话会出现在这里</em></span>';
      return;
    }
    box.classList.toggle('is-multi', list.length > 1);
    box.innerHTML = list.map(function (it) {
      return '<span class="p2-fav-item">' +
        '<span class="p2-fav-quote">「' + esc(it.text) + '」</span>' +
        '<span class="p2-fav-meta"><span>' + esc(it.contact) + '</span><em>' + esc(when(it.at)) + '</em></span>' +
      '</span>';
    }).join('');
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

  const favBtn = $('p2-favs');
  if (favBtn) {
    favBtn.addEventListener('click', function () {
      try {
        if (window.YanioShell) window.YanioShell.open('phone', { app: 'favs' });
        else if (typeof H.openApp === 'function') H.openApp('phone');
      } catch (e) {}
    });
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
    try { paintFavs(); } catch (e) {}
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
  window.addEventListener('yanio:fav-updated', refresh);
  window.addEventListener('yanio:home-page', function (e) {
    if (e && e.detail && Number(e.detail.page) === 1) refresh();
  });
  window.addEventListener('yanio:panel-close', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  setInterval(refresh, 60000);

  H.page2 = { refresh: refresh, latestFavorites: latestFavorites };
})();
