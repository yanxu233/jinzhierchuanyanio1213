/* yanio · 桌面：第二 / 三 / 四页小组件
   - 第二页顶部音乐卡：当前歌曲 / 封面 / 进度 / 上一首·播放暂停·下一首，点卡片打开音乐；
   - 第二页两个方格：联系人查岗记录（文字 + 雪迹查岗最新一条，点开被查岗记录页）与联系人收藏；
   - 第三页顶部动态主页卡（原第二页）与心跳 / 雪迹小组件一起对齐到第一页顶部总高；
   - 第四页顶部向日葵卡：日期、当日一句与点击换句；
   只读现有存储键，不新增数据。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const CHAT_KEY = 'yanio.chat.v1';
  const MUSIC_KEY = 'yanio.music.v1';
  const RELAY_KEY = 'yanio.relay.v1';
  const SNOW_KEY = 'yanio.snow.v1';
  const MAILBOX_KEY = 'yanio.mailbox.v1';
  const USAGE_KEY = 'yanio.usage.v1';

  const rawCache = Object.create(null);
  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key) || '';
      const hit = rawCache[key];
      if (hit && hit.raw === raw) return hit.val;
      const val = raw ? JSON.parse(raw) : null;
      rawCache[key] = { raw: raw, val: val };
      return val;
    } catch (e) { return null; }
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
    /* 按本地年月日折成 UTC 天数差：不受夏令时 23 / 25 小时当天影响 */
    const start = Date.UTC(d.getFullYear(), 0, 1);
    const cur = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((cur - start) / 86400000) + 1;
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
      const w = wrap.clientWidth || 64, h = wrap.clientHeight || 72;
      const r = w * 0.38 + Math.random() * w * 0.2;
      s.style.left = (w * 0.5 + (Math.random() - .5) * w * 0.14) + 'px';
      s.style.top = (h * 0.38 + (Math.random() - .5) * h * 0.14) + 'px';
      s.style.setProperty('--sx', (Math.cos(angle) * r).toFixed(1) + 'px');
      s.style.setProperty('--sy', (Math.sin(angle) * r).toFixed(1) + 'px');
      wrap.appendChild(s);
      setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 950);
    }
  }

  /* ---------------- 联系人查岗记录（第二页方格） ---------------- */
  const CHECK_SRC = { manual: '手动触发', auto: '自动查岗', proactive: 'TA 主动', snow: '雪迹查岗' };
  function contactNameOf(cid, fallback) {
    const id = String(cid || 'ta');
    try {
      const C = window.Y && window.Y.contacts;
      if (C && C.get && C.get(id)) {
        const n = C.contactName ? C.contactName(id) : (C.name ? C.name(id, 'sms') : '');
        if (n) return String(n);
      }
    } catch (e) {}
    const fb = String(fallback || '').trim();
    return fb || '联系人';
  }
  function checkWhen(ts) {
    const t = Number(ts) || 0;
    if (!t) return '';
    if (typeof H.dayLabel === 'function') return H.dayLabel(t);
    const d = new Date(t);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function checkStateLabel(r) {
    if (r && r.state === 'replied') return '已回复';
    if (r && r.state === 'closed') return '已结束';
    return '等你回复';
  }
  function relayCheckList() {
    const doc = readJSON(RELAY_KEY);
    const arr = doc && Array.isArray(doc.checks) ? doc.checks : [];
    return arr.filter(function (r) { return r && Number(r.at); }).map(function (r) {
      return {
        id: String(r.id || ''), at: Number(r.at) || 0, text: String(r.text || ''),
        contactId: String(r.contactId || 'ta'), contactName: String(r.contactName || ''),
        source: String(r.source || ''), state: String(r.state || ''),
        channels: Array.isArray(r.channels) ? r.channels : [], primary: String(r.primary || ''),
        replyText: String(r.replyText || ''), replyId: ''
      };
    });
  }
  function snowCheckList() {
    const doc = readJSON(SNOW_KEY);
    if (!doc || typeof doc !== 'object') return [];
    const out = [];
    function take(holder, d) {
      if (!d || !Array.isArray(d.works)) return;
      d.works.forEach(function (w) {
        const ci = w && w.checkInfo;
        if (!ci || typeof ci !== 'object') return;
        let text = '';
        const objs = Array.isArray(w.objects) ? w.objects : [];
        for (let i = 0; i < objs.length; i++) {
          const o = objs[i];
          if (o && o.kind === 'text' && o.text) { text = String(o.text); break; }
        }
        out.push({
          id: String(w.id || ''), at: Number(ci.at || w.createdAt) || 0,
          text: (text || '留下一份雪迹作品').slice(0, 120),
          contactId: String(holder || 'ta'), contactName: '',
          source: String(ci.source || 'snow'), state: String(ci.state || ''),
          channels: Array.isArray(ci.channels) ? ci.channels : [], primary: String(ci.primary || ''),
          replyText: String(ci.replyText || ''), replyId: ''
        });
      });
    }
    take('ta', doc);
    const map = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : null;
    if (map) Object.keys(map).forEach(function (cid) { take(cid, map[cid]); });
    return out;
  }
  function allCheckRecords() {
    const list = relayCheckList().concat(snowCheckList());
    list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return list;
  }
  function paintCheckRec() {
    const box = $('p2-checkrec-body');
    if (!box) return;
    const list = allCheckRecords();
    const pending = list.filter(function (r) { return r.state === 'pending'; }).length;
    const cnt = $('p2-checkrec-count');
    if (cnt) {
      cnt.textContent = !list.length ? '暂无记录' : (pending ? (pending + ' 条等你回复') : (list.length + ' 条'));
      cnt.classList.toggle('is-pending', pending > 0);
    }
    if (!list.length) {
      box.innerHTML = '<span class="p2-checkrec-empty"><b>还没有查岗</b><em>TA 来查岗时会留在这里</em></span>';
      return;
    }
    const r = list[0];
    const src = CHECK_SRC[r.source] || (r.source ? r.source : '');
    const stCls = r.state === 'pending' ? 'is-pending' : (r.state === 'replied' ? 'is-ok' : '');
    box.innerHTML =
      '<span class="p2-checkrec-quote">「' + esc(String(r.text || '').slice(0, 90)) + '」</span>' +
      '<span class="p2-checkrec-meta-row">' +
        '<b>' + esc(contactNameOf(r.contactId, r.contactName)) + '</b>' +
        (src ? '<span>' + esc(src) + '</span>' : '') +
        '<em>' + esc(checkWhen(r.at)) + '</em>' +
      '</span>' +
      '<span class="p2-checkrec-meta-row">' +
        '<span class="p2-checkrec-state ' + stCls + '">' + esc(checkStateLabel(r)) + '</span>' +
        (r.replyText ? '<span>回复「' + esc(String(r.replyText).slice(0, 20)) + '」</span>' : '') +
      '</span>';
  }
  const recBtn = $('p2-checkrec');
  if (recBtn) {
    recBtn.addEventListener('click', function () {
      if (document.getElementById('home') && document.getElementById('home').classList.contains('decor-on')) return;
      try {
        if (typeof H.openCheckin === 'function') H.openCheckin('rec');
        else if (typeof H.openApp === 'function') H.openApp('checkin');
      } catch (e) {}
    });
  }

  /* ---------------- 联系人最新收藏（第二页方格） ---------------- */
  function favPreview(m) {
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
  function favAtOf(m) {
    if (!m) return 0;
    const norm = function (v) { return v === true ? (Number(m.at) || 0) : (Number(v) || 0); };
    return norm(m.taFav) || norm(m.taSelfFav) || 0;
  }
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
      if (!best || at > best.at) best = { at: at, text: favPreview(m) };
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
    const fallbackCid = String(p0.id || (contacts[0] && contacts[0].id) || (activeEntry && activeEntry.id) || (C && C.activeId ? C.activeId() : '') || 'ta');
    const legacyCid = String((contacts[0] && contacts[0].id) || fallbackCid);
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
      const msgs = Array.isArray(d0.messages) ? d0.messages : [];
      msgs.forEach(function (m) {
        if (!m) return;
        const at = favAtOf(m);
        if (!at) return;
        take(String((d0.profile && d0.profile.id) || 'ta'), fallbackName, favPreview(m), at);
      });
    }
    const home = readJSON('yanio.glass.home.v1') || {};
    (Array.isArray(home.sms) ? home.sms : []).forEach(function (t) {
      if (!t || !Array.isArray(t.msgs)) return;
      const tm = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
      /* 旧版无联系人 id 的会话只归默认联系人（列表首位），不能跟当前 active 联系人跑 */
      const cid = tm && tm[1] ? tm[1] : legacyCid;
      const cname = nameOf(cid, t.name || fallbackName);
      t.msgs.forEach(function (m) {
        if (!m) return;
        const at = favAtOf(m);
        if (!at) return;
        take(cid, cname, favPreview(m), at);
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
        let cid = m.byId ? String(m.byId) : '';
        if (!cid) {
          const nm = String(m.by || '').trim();
          const hits = nm ? contacts.filter(function (c) { return c && (String(c.name || '') === nm || nameOf(c.id, '') === nm); }) : [];
          if (hits.length === 1) cid = String(hits[0].id);
          else cid = legacyCid;
        }
        take(cid || 'ta', nameOf(cid, m.by || fallbackName), text, at);
        return;
      }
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
  function favWhen(ts) {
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
        '<span class="p2-fav-meta"><span>' + esc(it.contact) + '</span><em>' + esc(favWhen(it.at)) + '</em></span>' +
      '</span>';
    }).join('');
  }
  const favBtn = $('p2-favs');
  if (favBtn) {
    favBtn.addEventListener('click', function () {
      if (document.getElementById('home') && document.getElementById('home').classList.contains('decor-on')) return;
      try {
        if (window.YanioShell) window.YanioShell.open('phone', { app: 'favs' });
        else if (typeof H.openApp === 'function') H.openApp('phone');
      } catch (e) {}
    });
  }

  /* ---------------- 音乐卡 ---------------- */
  const MUSIC_MODE_LABEL = { order: '顺序播放', one: '单曲循环', shuffle: '随机播放' };
  const MUSIC_SOURCE_LABEL = { ncm: '网易云', local: '本机文件', url: '直链' };
  const musicCoverCache = Object.create(null);
  /* 只在真的播放时才每秒兜底校准进度，未播放时不再每秒醒一次 */
  let musicTickTimer = 0;
  function ensureMusicTick() {
    if (musicTickTimer) return;
    musicTickTimer = setInterval(function () {
      try {
        const api = window.YanioMusic;
        if (!api || typeof api.state !== 'function') { clearInterval(musicTickTimer); musicTickTimer = 0; return; }
        const st = api.state();
        if (st && st.playing) paintMusic();
        else { clearInterval(musicTickTimer); musicTickTimer = 0; }
      } catch (e) { clearInterval(musicTickTimer); musicTickTimer = 0; }
    }, 1000);
  }
  const musicCoverPending = Object.create(null);
  const musicCoverErr = Object.create(null);
  let musicControlBusy = false;

  function fmtMusicTime(sec) {
    const n = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(n / 60), r = n % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function readMusicDoc() {
    const d = readJSON(MUSIC_KEY);
    return (d && typeof d === 'object') ? d : {};
  }
  function loadMusicCover(key) {
    if (musicCoverPending[key]) return musicCoverPending[key];
    const p = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve('');
      let rq;
      try { rq = indexedDB.open('yanio-music', 1); } catch (e) { return resolve(''); }
      rq.onupgradeneeded = function () {
        try {
          if (!rq.result.objectStoreNames.contains('audio')) rq.result.createObjectStore('audio');
          if (!rq.result.objectStoreNames.contains('covers')) rq.result.createObjectStore('covers');
        } catch (e) {}
      };
      rq.onerror = function () { resolve(''); };
      rq.onblocked = function () { resolve(''); };
      rq.onsuccess = function () {
        const db = rq.result;
        try {
          const tx = db.transaction('covers', 'readonly');
          const g = tx.objectStore('covers').get(key);
          g.onsuccess = function () { resolve(typeof g.result === 'string' ? g.result : ''); };
          g.onerror = function () { resolve(''); };
        } catch (e) { resolve(''); }
      };
    }).then(function (src) {
      musicCoverCache[key] = src || '';
      delete musicCoverPending[key];
      return musicCoverCache[key];
    });
    musicCoverPending[key] = p;
    return p;
  }
  function paintMusicCover(raw) {
    const img = $('p2-music-img');
    if (!img) return;
    const ref = String(raw || '');
    let src = '';
    if (ref.indexOf('idb:') === 0) {
      const key = ref.slice(4);
      src = musicCoverCache[key] || '';
      if (!src && !musicCoverPending[key]) {
        loadMusicCover(key).then(function () { scheduleRefresh(16); });
      }
    } else {
      src = ref;
    }
    if (src && !musicCoverErr[src]) {
      if (img.getAttribute('src') !== src) img.src = src;
      img.hidden = false;
    } else {
      img.hidden = true;
      if (img.getAttribute('src')) img.removeAttribute('src');
    }
  }
  function paintMusic() {
    const card = $('p2-music');
    if (!card) return;
    const doc = readMusicDoc();
    const tracks = Array.isArray(doc.tracks) ? doc.tracks : [];
    let track = null;
    let hasCurrent = false;
    const curId = String(doc.currentId || '');
    if (curId) {
      for (let i = 0; i < tracks.length; i++) {
        if (tracks[i] && String(tracks[i].id) === curId) { track = tracks[i]; hasCurrent = true; break; }
      }
    }
    if (!track && tracks.length) track = tracks[0];
    let playing = false, loading = false, live = false;
    let cur = 0, dur = track ? (Number(track.dur) || 0) : 0;
    let mode = String(doc.mode || 'order');
    let count = tracks.length;
    const api = window.YanioMusic;
    if (api && typeof api.state === 'function') {
      let st = null;
      try { st = api.state(); } catch (e) {}
      if (st && st.ready) {
        live = true;
        playing = !!st.playing;
        loading = !!st.loading;
        if (st.mode) mode = st.mode;
        if (typeof st.count === 'number') count = st.count;
        if (st.hasTrack) {
          hasCurrent = true;
          cur = Number(st.cur) || 0;
          if (Number(st.dur) > 0) dur = Number(st.dur);
          let same = null;
          for (let j = 0; j < tracks.length; j++) {
            if (tracks[j] && String(tracks[j].id) === String(st.id)) { same = tracks[j]; break; }
          }
          track = same || { id: st.id, title: st.title, artist: st.artist, cover: st.cover, source: st.source, dur: st.dur };
        }
      }
    }
    if (!live) cur = Number(doc.currentTime) || 0;
    const title = track ? String(track.title || '未命名') : '还没有播放';
    const artist = track ? String(track.artist || MUSIC_SOURCE_LABEL[track.source] || '未知歌手') : '去音乐里挑一首喜欢的歌';
    const titleEl = $('p2-music-title');
    if (titleEl) titleEl.textContent = title;
    const artistEl = $('p2-music-artist');
    if (artistEl) artistEl.textContent = artist;
    const metaEl = $('p2-music-meta');
    if (metaEl) metaEl.textContent = count > 0 ? ((MUSIC_MODE_LABEL[mode] || '顺序播放') + ' · ' + count + ' 首') : 'YANIO MUSIC';
    const noteEl = $('p2-music-note');
    if (noteEl) {
      noteEl.textContent = loading ? '正在加载…'
        : track ? (playing ? '正在播放' : (hasCurrent ? '已暂停 · 点按继续' : '点按播放第一首'))
        : '去音乐里搜一首歌';
    }
    const d = Math.max(0, Number(dur) || 0);
    let c = Math.max(0, Number(cur) || 0);
    if (d > 0) c = Math.min(c, d);
    const pct = d > 0 ? Math.min(100, (c / d) * 100) : 0;
    const fill = $('p2-music-fill');
    if (fill) fill.style.width = pct.toFixed(1) + '%';
    const curEl = $('p2-music-cur'), durEl = $('p2-music-dur');
    if (curEl) curEl.textContent = fmtMusicTime(c);
    if (durEl) durEl.textContent = d > 0 ? fmtMusicTime(d) : '0:00';
    card.classList.toggle('is-playing', !!track && playing);
    card.classList.toggle('is-empty', !track);
    const playBtn = $('p2-music-play');
    if (playBtn) playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
    card.setAttribute('aria-label', track ? ('音乐小组件：' + title + (artist ? ' - ' + artist : '') + '，点一下打开音乐') : '音乐小组件，点一下打开音乐');
    paintMusicCover(track ? (track.cover || track.origCover || '') : '');
    if (playing) ensureMusicTick();
    else if (musicTickTimer) { clearInterval(musicTickTimer); musicTickTimer = 0; }
  }
  function openMusicApp() {
    try { if (typeof H.openApp === 'function') H.openApp('music'); } catch (e) {}
  }
  function callMusicApi(kind) {
    const api = window.YanioMusic;
    if (!api || typeof api.toggle !== 'function') return false;
    try {
      if (kind === 'next' && typeof api.next === 'function') api.next();
      else if (kind === 'prev' && typeof api.prev === 'function') api.prev();
      else api.toggle();
      return true;
    } catch (e) { return false; }
  }
  function musicControl(kind) {
    const h = $('home');
    if (h && h.classList.contains('decor-on')) return;
    const doc = readMusicDoc();
    const tracks = Array.isArray(doc.tracks) ? doc.tracks : [];
    if (!tracks.length) { openMusicApp(); return; }
    if (window.YanioMusic && typeof window.YanioMusic.toggle === 'function') {
      if (!callMusicApi(kind)) openMusicApp();
      scheduleRefresh(30);
      return;
    }
    if (musicControlBusy) return;
    const L = window.YanioLazy;
    if (!L || typeof L.load !== 'function' || typeof L.has !== 'function' || !L.has('music')) {
      openMusicApp();
      return;
    }
    musicControlBusy = true;
    L.load('music').then(function () {
      musicControlBusy = false;
      if (!window.YanioMusic || typeof window.YanioMusic.toggle !== 'function') { openMusicApp(); return; }
      callMusicApi(kind);
      scheduleRefresh(30);
    }, function () {
      musicControlBusy = false;
      try { if (typeof H.toast === 'function') H.toast('音乐没加载成功，稍后再试'); } catch (e) {}
    });
  }

  const musicCard = $('p2-music');
  if (musicCard) {
    musicCard.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-p2m]') : null;
      if (btn) {
        e.stopPropagation();
        musicControl(btn.getAttribute('data-p2m'));
        return;
      }
      const h = $('home');
      if (h && h.classList.contains('decor-on')) return;
      openMusicApp();
    });
    musicCard.addEventListener('keydown', function (e) {
      if (e.target !== musicCard) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const h = $('home');
      if (h && h.classList.contains('decor-on')) return;
      openMusicApp();
    });
    const musicImg = $('p2-music-img');
    if (musicImg) {
      musicImg.addEventListener('error', function () {
        const s = musicImg.getAttribute('src') || '';
        if (s) musicCoverErr[s] = 1;
        musicImg.hidden = true;
      });
    }
  }

  /* ---------------- 第四页：今日使用时长 / 信箱未读 ---------------- */
  function fmtUsageLocal(sec) {
    const n = Math.max(0, Number(sec) || 0);
    if (n < 1) return '0 分钟';
    if (n < 60) return '不到 1 分钟';
    const m = Math.floor(n / 60);
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return h + ' 小时' + (mm ? ' ' + mm + ' 分' : '');
    const d = Math.floor(h / 24);
    return d + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小时' : '');
  }
  function usageWeekFallback() {
    const doc = readJSON(USAGE_KEY) || {};
    const days = doc && doc.days && typeof doc.days === 'object' ? doc.days : {};
    const out = [];
    const now = new Date();
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      out.push({ key: key, label: labels[d.getDay()], sec: Math.max(0, Number(days[key]) || 0), isToday: i === 0 });
    }
    return out;
  }
  function paintUsage() {
    const valEl = $('p4-usage-val');
    if (!valEl) return;
    const api = window.YanioUsage;
    let today = 0, week = [];
    try {
      if (api && typeof api.todaySec === 'function') {
        today = Math.max(0, Number(api.todaySec()) || 0);
        week = typeof api.week === 'function' ? api.week() : [];
      }
    } catch (e) {}
    if (!week.length) {
      week = usageWeekFallback();
      today = (week[week.length - 1] && week[week.length - 1].sec) || 0;
    }
    const fmt = function (sec) {
      try { if (api && typeof api.fmt === 'function') return api.fmt(sec); } catch (e) {}
      return fmtUsageLocal(sec);
    };
    valEl.textContent = fmt(today);
    const subEl = $('p4-usage-sub');
    if (subEl) subEl.textContent = today < 60 ? '今天的桌面陪伴' : '今天已经陪伴的时长';
    const weekEl = $('p4-usage-week');
    if (weekEl) {
      let max = 60;
      week.forEach(function (d) { if (d && d.sec > max) max = d.sec; });
      weekEl.innerHTML = week.map(function (d) {
        const sec = Math.max(0, Number(d && d.sec) || 0);
        const h = sec <= 0 ? 3 : Math.max(4, Math.round(sec / max * 18));
        return '<span class="p4-usage-bar' + (d && d.isToday ? ' on' : '') + '">' +
          '<i style="height:' + h + 'px"></i><em>' + esc(String((d && d.label) || '')) + '</em></span>';
      }).join('');
    }
    const total = week.reduce(function (s, d) { return s + Math.max(0, Number(d && d.sec) || 0); }, 0);
    const footEl = $('p4-usage-foot');
    if (footEl) footEl.textContent = '本周累计 ' + fmt(total);
    const tagEl = $('p4-usage-tag');
    if (tagEl) tagEl.innerHTML = '<i></i>计时中';
  }
  function mailboxUnreadInfo() {
    const doc = readJSON(MAILBOX_KEY) || {};
    const by = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact : {};
    let count = 0, latest = null;
    Object.keys(by).forEach(function (cid) {
      const box = by[cid];
      const list = box && Array.isArray(box.letters) ? box.letters : [];
      list.forEach(function (l) {
        if (!l || l.from !== 'contact' || l.read) return;
        count++;
        const at = Number(l.at) || 0;
        if (!latest || at > latest.at) latest = { cid: cid, at: at, title: String(l.title || '来信') };
      });
    });
    let cname = '';
    if (latest) {
      try {
        const C = window.Y && window.Y.contacts;
        if (C && typeof C.contactName === 'function') cname = C.contactName(latest.cid) || '';
        else if (C && typeof C.name === 'function') cname = C.name(latest.cid, 'sms') || '';
      } catch (e) {}
      if (!cname) cname = latest.cid === 'ta' ? 'TA' : '联系人';
    }
    return { count: count, contact: cname, title: latest ? latest.title : '' };
  }
  function paintMailUnread() {
    const card = $('p4-mail');
    if (!card) return;
    const info = mailboxUnreadInfo();
    const nEl = $('p4-mail-n');
    if (nEl) nEl.textContent = String(info.count);
    const tagEl = $('p4-mail-tag');
    if (tagEl) tagEl.textContent = info.count ? (info.count + ' 封') : '0 封';
    card.classList.toggle('has-unread', info.count > 0);
    const latestEl = $('p4-mail-latest');
    if (latestEl) {
      if (!info.count) latestEl.textContent = '所有信都读完了';
      else latestEl.textContent = info.contact + ' ·《' + String(info.title || '来信').slice(0, 14) + '》';
    }
    card.setAttribute('aria-label', info.count ? ('信箱有 ' + info.count + ' 封未读来信，点一下打开信箱') : '查看信箱');
  }
  const usageBtn = $('p4-usage');
  if (usageBtn) {
    usageBtn.addEventListener('click', function () {
      if (document.getElementById('home') && document.getElementById('home').classList.contains('decor-on')) return;
      try { if (typeof H.openApp === 'function') H.openApp('data'); } catch (e) {}
    });
  }
  const mailBtn = $('p4-mail');
  if (mailBtn) {
    mailBtn.addEventListener('click', function () {
      if (document.getElementById('home') && document.getElementById('home').classList.contains('decor-on')) return;
      try { if (typeof H.openApp === 'function') H.openApp('mailbox'); } catch (e) {}
    });
  }

  function page2Visible() {
    const t = document.getElementById('apps');
    if (!t) return true;
    const p = t.dataset.page;
    return p == null || p === '' || p === '1' || p === '2' || p === '3';
  }
  let page2Ready = false;
  function isPerfLite() {
    try {
      const cl = document.documentElement.classList;
      return cl.contains('perf-lite') || cl.contains('perf-mid');
    } catch (e) { return false; }
  }
  function refresh(force) {
    /* 首次先画一遍保证分页高度测量正确；流畅模式 + 旧 iOS / 低配时
       首屏在第一页先不解析雪迹 / 信箱等大存档，等切到第二页或强制刷新时再画。
       之后不在屏幕上时只维护音乐卡，回到第二页立刻是最新的播放状态。 */
    const visible = force || (!page2Ready && !isPerfLite()) || page2Visible();
    page2Ready = true;
    if (!visible) {
      /* 流畅模式 + 旧 iOS / 低配：不在第二页时连音乐卡也先不读（避免首屏解析音乐存档），翻过去再画 */
      if (!isPerfLite()) { try { paintMusic(); } catch (e) {} }
      return;
    }
    try { paintProfile(); } catch (e) {}
    try { paintSun(false); } catch (e) {}
    try { paintFavs(); } catch (e) {}
    try { paintCheckRec(); } catch (e) {}
    try { paintMusic(); } catch (e) {}
    try { paintUsage(); } catch (e) {}
    try { paintMailUnread(); } catch (e) {}
  }

  function p2Key(key) {
    if (key == null) return true;
    key = String(key);
    return key === CHAT_KEY || key.indexOf('yanio.chat.v1.archive.') === 0 ||
      key === 'yanio.chat.style.v1' || key === 'yanio.x.ui.v1' || key === 'yanio.glass.home.v1' ||
      key === 'yanio.contacts.v1' || key === MUSIC_KEY || key === RELAY_KEY || key === SNOW_KEY ||
      key === MAILBOX_KEY || key === USAGE_KEY;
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
  window.addEventListener('yanio:check-updated', function () { scheduleRefresh(30); });
  window.addEventListener('yanio:music', function () { scheduleRefresh(16); });
  window.addEventListener('yanio:usage', function () {
    const t = document.getElementById('apps');
    if (t && t.dataset.page === '3') scheduleRefresh(16);
  });
  window.addEventListener('yanio:quick-app-close', function (e) {
    if (e && e.detail && e.detail.app === 'music') scheduleRefresh(0);
  });
  window.addEventListener('yanio:home-page', function (e) {
    if (e && e.detail && (Number(e.detail.page) === 1 || Number(e.detail.page) === 2 || Number(e.detail.page) === 3)) refresh(true);
  });
  window.addEventListener('yanio:panel-close', function () {
    Object.keys(musicCoverCache).forEach(function (k) { delete musicCoverCache[k]; });
    refresh();
  });
  window.addEventListener('pageshow', function () { scheduleRefresh(0); });
  window.addEventListener('focus', function () { scheduleRefresh(0); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) scheduleRefresh(0); });
  setInterval(function () { if (!document.hidden) refresh(); }, 60000);

  H.page2 = { refresh: refresh };
})();
