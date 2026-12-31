/* yanio · 桌面：情侣照片墙 / 天气 / 纪念日小组件
   数据放在 yanio.glass.home.v1 的可选 widgets 字段，老数据自动补空。 */
(function () {
  "use strict";
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc;
  const DAY = 86400000;
  const STYLE_KEY = 'yanio.chat.style.v1';
  const CHAT_KEY = 'yanio.chat.v1';
  const X_UI_KEY = 'yanio.x.ui.v1';

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  /* ---------------- 数据 ---------------- */
  function store() {
    const S = H.S;
    if (!S.widgets || typeof S.widgets !== 'object') S.widgets = {};
    const w = S.widgets;
    if (!w.wall || typeof w.wall !== 'object') w.wall = {};
    if (!w.anniv || typeof w.anniv !== 'object') w.anniv = {};
    if (!w.weather || typeof w.weather !== 'object') w.weather = {};
    if (typeof w.wall.me !== 'string') w.wall.me = '';
    if (typeof w.wall.peer !== 'string') w.wall.peer = '';
    if (!w.wall.peerBy || typeof w.wall.peerBy !== 'object') w.wall.peerBy = {};
    Object.keys(w.wall.peerBy).forEach(function (k) {
      if (typeof w.wall.peerBy[k] !== 'string') delete w.wall.peerBy[k];
    });
    if (typeof w.wall.peerMigrated !== 'boolean') w.wall.peerMigrated = false;
    if (typeof w.anniv.start !== 'string') w.anniv.start = '';
    /* 纪念日按联系人分别保存：anniv.by.<charId> = 'YYYY-MM-DD'；旧 anniv.start 首次迁到当前联系人 */
    if (!w.anniv.by || typeof w.anniv.by !== 'object' || Array.isArray(w.anniv.by)) w.anniv.by = {};
    Object.keys(w.anniv.by).forEach(function (k) {
      if (!parseDay(w.anniv.by[k])) delete w.anniv.by[k];
    });
    if (typeof w.anniv.migrated !== 'boolean') w.anniv.migrated = false;
    if (typeof w.weather.name !== 'string') w.weather.name = '';
    if (typeof w.weather.lat !== 'number') w.weather.lat = null;
    if (typeof w.weather.lon !== 'number') w.weather.lon = null;
    /* 今日留言重抽计数：按联系人各记一份，date 是最后一次重抽的日期，隔天自动归零 */
    if (!w.noteReroll || typeof w.noteReroll !== 'object') w.noteReroll = { date: '', n: 0, by: {} };
    if (typeof w.noteReroll.date !== 'string') w.noteReroll.date = '';
    if (typeof w.noteReroll.n !== 'number') w.noteReroll.n = 0;
    if (!w.noteReroll.by || typeof w.noteReroll.by !== 'object') w.noteReroll.by = {};
    Object.keys(w.noteReroll.by).forEach(function (k) {
      const row = w.noteReroll.by[k];
      if (!row || typeof row !== 'object') { delete w.noteReroll.by[k]; return; }
      if (typeof row.date !== 'string') row.date = '';
      if (typeof row.n !== 'number') row.n = 0;
    });
    /* 今日留言来源：'' 跟随当前联系人 / 'random' 每天随机一位 / 具体联系人 id */
    if (typeof w.noteBy !== 'string') w.noteBy = '';
    if (!w.noteRandom || typeof w.noteRandom !== 'object') w.noteRandom = { date: '', id: '' };
    if (typeof w.noteRandom.date !== 'string') w.noteRandom.date = '';
    if (typeof w.noteRandom.id !== 'string') w.noteRandom.id = '';
    return w;
  }
  function save() { H.save(); }

  function media() {
    return (window.Y && window.Y.store && window.Y.store.media) || null;
  }

  function resolve(ref) {
    if (!ref) return '';
    const s = String(ref);
    if (s.indexOf('mref:') === 0) {
      const M = media();
      if (!M) return '';
      const u = M.src ? (M.src(s) || '') : '';
      if (u) return u;
      return M.raw ? (M.raw(s) || '') : '';
    }
    return s;
  }

  /* 聊天里的头像 / 昵称：按「聊天」这一套身份读（共用池模式下即三处共用） */
  function chatInfo(cid) {
    const ID = window.Y && window.Y.store && window.Y.store.identity;
    if (ID) {
      const v = ID.get('chat', cid || activeContactId());
      return {
        peerName: String(v.peer || '联系人'),
        meName: String(v.me || '用户'),
        peerAva: v.peerAvatar || '',
        meAva: v.meAvatar || ''
      };
    }
    const st = readJSON(STYLE_KEY) || {};
    const d = readJSON(CHAT_KEY);
    const p = (d && d.profile) || {};
    /* 默认昵称就是「用户」：旧档里的「序 / 我」不显示成名字 */
    const defMe = function (v) { v = String(v || '').trim(); return (!v || v === '我' || v === '序') ? '' : v; };
    return {
      peerName: String(p.name || st.peer || '联系人'),
      meName: defMe(p.me) || defMe(st.me) || '用户',
      peerAva: typeof st.peerAvatar === 'string' ? st.peerAvatar : '',
      meAva: typeof st.meAvatar === 'string' ? st.meAvatar : ''
    };
  }
  /* 没照片时的空位：白色 UI 的灰色线性人像，不加彩色、不加加号 */
  const GHOST = '<svg class="wall-ghost" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">' +
    '<circle cx="12" cy="8.4" r="3.2"/><path d="M5.6 20c.8-3.9 3.3-5.9 6.4-5.9s5.6 2 6.4 5.9"/></svg>';

  /* ---------------- 照片墙 ---------------- */
  /* 每位联系人各自保存桌面头像：完全独立，只显示在小组件里显式选过（上传 / 相册 / 头像库）的照片，
     不自动跟随头像和昵称库；没选或清除后显示默认人像 */
  function peerWallValue(w, cid) {
    const by = w.wall && w.wall.peerBy;
    if (by && Object.prototype.hasOwnProperty.call(by, cid)) return by[cid];
    return '';
  }
  function paintWall() {
    const w = store();
    const src = noteSource();
    ['me', 'peer'].forEach(function (side) {
      const box = document.getElementById('wall-' + side);
      if (!box) return;
      const raw = side === 'me' ? w.wall.me : peerWallValue(w, src.id);
      const imgSrc = resolve(raw);
      box.classList.toggle('wall-empty', !imgSrc);
      if (side === 'peer') {
        const btn = box.closest('.post-ava');
        if (btn) {
          btn.setAttribute('aria-label', '更换 ' + src.name + ' 的桌面头像');
          btn.title = src.name + '的桌面头像';
        }
      }
      if (imgSrc) {
        const img = box.querySelector('img');
        if (img && img.getAttribute('src') === imgSrc) return;
        box.innerHTML = '<img alt="" src="' + esc(imgSrc) + '">';
      } else {
        if (box.querySelector('.wall-ghost')) return;
        box.innerHTML = GHOST;
      }
    });
  }

  function setWall(side, value, forceCid) {
    const w = store();
    /* 异步选图 / 上传完成后仍写回打开面板时那位联系人，不跟当前 active 跑偏 */
    const cid = side === 'peer' ? String(forceCid || noteSource().id) : '';
    const old = side === 'peer'
      ? (Object.prototype.hasOwnProperty.call(w.wall.peerBy, cid) ? w.wall.peerBy[cid] : '')
      : w.wall[side];
    if (side === 'peer') {
      w.wall.peerBy[cid] = value || '';
      w.wall.peerMigrated = true;
    } else {
      w.wall[side] = value || '';
    }
    save();
    /* 只回收自己上传的墙纸图；相册照片的 mref 是共用的，不能删 */
    if (old && old !== value && old.indexOf('mref:wall-') === 0) {
      const M = media();
      if (M) M.remove(M.nameFrom(old));
    }
    paintWall();
    closeSheet();
    /* 装修模式的面板开着时，让它把照片预览也刷新一下 */
    try { window.dispatchEvent(new CustomEvent('yanio:widgets')); } catch (e) {}
  }

  /* 装修模式读当前两侧照片：跟随当前留言联系人的桌面头像 */
  function wallInfo() {
    const w = store();
    const src = noteSource();
    return { me: resolve(w.wall.me), peer: resolve(peerWallValue(w, src.id)) };
  }

  /* 旧单联系人桌面的 wall.peer 只归到首次读取时的当前联系人，之后各联系人各自独立 */
  (function migrateLegacyWall() {
    const w = store();
    if (w.wall.peerMigrated) return;
    const legacy = typeof w.wall.peer === 'string' ? w.wall.peer : '';
    if (legacy) {
      const cid = activeContactId();
      if (!Object.prototype.hasOwnProperty.call(w.wall.peerBy, cid)) w.wall.peerBy[cid] = legacy;
    }
    w.wall.peerMigrated = true;
    if (legacy) save();
  })();

  /* 旧单联系人纪念日（widgets.anniv.start）只迁到首次读取时的当前联系人，之后每位联系人各自独立 */
  (function migrateLegacyAnniv() {
    const w = store();
    if (w.anniv.migrated) return;
    const legacy = parseDay(w.anniv.start) ? w.anniv.start : '';
    if (legacy) {
      const cid = activeContactId();
      if (!Object.prototype.hasOwnProperty.call(w.anniv.by, cid)) w.anniv.by[cid] = legacy;
    }
    w.anniv.migrated = true;
    if (legacy) save();
  })();

  /* ---------------- 每日留言：每天从字卡库抽 2~5 张（主字卡优先，其次聊天回复分类） ----------------
     口径参考序字卡的每日留言：按日期做种子，当天固定同一批、条数也固定，隔天自动换一批。 */
  const NOTES = [
    '今天也要好好吃饭，别让我担心。',
    '降温了，出门记得多穿一件。',
    '忙完这阵子，我们出去走走吧。',
    '看到这条的时候，记得抬头看看天。',
    '没什么事，就是想和你说一声晚安。'
  ];

  function bookId() {
    const d = readJSON(CHAT_KEY);
    return (d && d.profile && d.profile.id) || 'ta';
  }

  function contactList() {
    const C = window.Y && window.Y.contacts;
    if (!C || typeof C.list !== 'function') return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function activeContactId() {
    const C = window.Y && window.Y.contacts;
    if (C && typeof C.activeId === 'function') {
      try { const id = C.activeId(); if (id) return String(id); } catch (e) {}
    }
    return bookId();
  }
  function contactDisplayName(id, activeId) {
    let raw = '';
    const ID = window.Y && window.Y.store && window.Y.store.identity;
    if (ID && typeof ID.get === 'function') {
      try {
        const v = ID.get('chat', id);
        if (v && v.peer) raw = String(v.peer);
      } catch (e) {}
    }
    if (!raw) {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.name === 'function') {
        try { raw = String(C.name(id, 'chat') || ''); } catch (e) {}
      }
    }
    if (!raw && id === (activeId || activeContactId())) raw = chatInfo().peerName;
    raw = String(raw || '').trim();
    return (!raw || raw === '联系人') ? 'TA' : raw;
  }
  /* 今日留言由谁来说：跟随当前联系人 / 指定联系人 / 每天随机一位（当天固定） */
  function noteSource() {
    const w = store();
    const list = contactList();
    const active = activeContactId();
    const raw = typeof w.noteBy === 'string' ? w.noteBy : '';
    let mode = 'current';
    let id = active;
    if (raw === 'random' && list.length) {
      mode = 'random';
      const now = new Date();
      const today = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate();
      const cache = w.noteRandom;
      const valid = cache.date === today && cache.id && list.some(function (c) { return c.id === cache.id; });
      if (valid) {
        id = cache.id;
      } else {
        const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
        const idx = Math.min(list.length - 1, Math.floor(seededRnd(seed, 3) * list.length));
        const chosen = list[idx] && list[idx].id;
        if (chosen) {
          cache.date = today;
          cache.id = chosen;
          id = chosen;
          save();
        }
      }
    } else if (raw && raw !== 'current' && raw !== 'random') {
      if (list.some(function (c) { return c.id === raw; }) || !list.length) {
        mode = 'contact';
        id = raw;
      }
    }
    return {
      id: id,
      name: contactDisplayName(id, active),
      mode: mode,
      activeId: active,
      hasMany: list.length > 1
    };
  }

  /* 今日留言字卡池缓存：素材库 / 联系人不变时，60s 刷新与 focus / storage 事件不再反复
     把所有分类池合并、去重、洗牌；素材更新 / 切联系人时 bump 清空。 */
  let noteRev = 0;
  const bookCache = new Map();
  const dailyCache = new Map();
  function bumpNoteCache() {
    noteRev++;
    bookCache.clear();
    dailyCache.clear();
  }

  function bookTexts(paths, cid) {
    const M = window.Y && window.Y.materials;
    if (!M || !M.pool) return [];
    if (M.invalidate) { try { M.invalidate(); } catch (e) {} }
    const id = cid || noteSource().id;
    const list = Array.isArray(paths) ? paths : [paths];
    const key = noteRev + '|' + id + '|' + list.join(',');
    const hit = bookCache.get(key);
    if (hit) return hit;
    const out = [];
    try {
      list.forEach(function (path) {
        M.pool(id, path).forEach(function (x) {
          const t = x && (x.text || x.title || x.name);
          if (!t) return;
          const s = String(t).replace(/\s+/g, ' ').trim();
          if (!s || /^https?:\/\//i.test(s)) return;
          out.push(s);
        });
      });
    } catch (e) {}
    const seen = {};
    const clean = out.filter(function (t) {
      if (seen[t]) return false;
      seen[t] = 1;
      return true;
    });
    bookCache.set(key, clean);
    return clean;
  }

  /* 稳定伪随机：同一种子同一 k 恒返回同一个数，跨天换种子才会变 */
  function seededRnd(seed, k) {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /* 洗牌后取前 n 条：种子稳定 ⇒ 当天抽到的字卡与顺序都不变 */
  function pickDaily(pool, count, seed) {
    const idx = pool.map(function (_, i) { return i; });
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(seededRnd(seed, i + 17) * (i + 1)) % (i + 1);
      const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
    }
    return idx.slice(0, count).map(function (i) { return pool[i]; });
  }

  /* 联系人 id → 稳定种子，保证不同联系人在同一字卡池里也各抽各的 */
  function contactSeed(cid) {
    const s = String(cid || 'ta');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483647;
    return (h % 100003) * 131;
  }

  /* 重抽计数：按联系人各记一份，跨天自动清零（只在自己被读写时校正，不额外定时器） */
  function rerollState(cid) {
    const w = store();
    const now = new Date();
    const today = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate();
    const key = String(cid || activeContactId() || 'ta');
    let row = w.noteReroll.by[key];
    if (!row || typeof row !== 'object') row = w.noteReroll.by[key] = { date: '', n: 0 };
    if (row.date !== today) {
      row.date = today;
      if (row.n) { row.n = 0; save(); }
    }
    return row;
  }
  /* 点落款重抽：只重抽当前显示的这位联系人，计数进该联系人的种子 */
  function rerollNotes() {
    const src = noteSource();
    const r = rerollState(src.id);
    r.n = (r.n || 0) + 1;
    save();
    paintPost();
  }

  function dailyNotes(cid) {
    const now = new Date();
    const r = rerollState(cid);
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate()
      + (r.n || 0) * 97 + contactSeed(cid);
    const ckey = noteRev + '|' + String(cid || '') + '|' + seed;
    const hit = dailyCache.get(ckey);
    if (hit) return hit;
    let pool = bookTexts(['import.主字卡'], cid);
    if (!pool.length) {
      const M = window.Y && window.Y.materials;
      const cats = M && M.categories ? M.categories('chat') : [];
      pool = bookTexts(cats.map(function (c) { return c.path; }), cid);
    }
    /* 条数也由种子决定：2~5 张，当天重抽前不变 */
    const count = 2 + Math.floor(seededRnd(seed, 9) * 4);
    const out = pool.length
      ? pickDaily(pool, Math.min(count, pool.length), seed)
      : pickDaily(NOTES, Math.min(count, NOTES.length), seed);
    dailyCache.set(ckey, out);
    return out;
  }

  /* 动态昵称：按「动态及私信」这一套身份读，改完写回并收进该场景昵称库 */
  function momentsName() {
    const ID = window.Y && window.Y.store && window.Y.store.identity;
    if (ID) return String(ID.get('moments').me || 'yanio');
    const ui = readJSON(X_UI_KEY) || {};
    const n = typeof ui.name === 'string' ? ui.name.trim() : '';
    return n ? n.slice(0, 16) : 'yanio';
  }
  function setMomentsName(v) {
    const n = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'yanio';
    const ID = window.Y && window.Y.store && window.Y.store.identity;
    if (ID) {
      if (!ID.setName('moments', 'me', n, { remember: true })) return false;
    } else {
      const ui = readJSON(X_UI_KEY) || {};
      ui.name = n;
      try { localStorage.setItem(X_UI_KEY, JSON.stringify(ui)); } catch (e) { return false; }
    }
    paintPost();
    if (!ID) { try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (e) {} }
    return true;
  }

  /* 留言超出两行时，右下角显示省略号提示；滑到底后收起（内容仍在框里，可继续上下滑） */
  function syncQuote() {
    const quote = document.getElementById('post-quote');
    if (!quote) return;
    const wrap = quote.querySelector('.post-note-wrap');
    const note = quote.querySelector('.post-note');
    if (!wrap || !note) return;
    const over = note.scrollHeight > note.clientHeight + 1;
    const atEnd = !over || note.scrollTop + note.clientHeight >= note.scrollHeight - 1;
    wrap.classList.toggle('is-long', over);
    wrap.classList.toggle('at-end', atEnd);
    note.title = over ? '点一下看完整留言' : '';
  }

  /* 选择今日留言由谁说：跟随当前联系人 / 指定联系人 / 每天随机一位 */
  function openNoteBySheet() {
    const list = contactList();
    const w = store();
    const src = noteSource();
    const raw = typeof w.noteBy === 'string' ? w.noteBy : '';
    const fixedId = (raw && raw !== 'current' && raw !== 'random' && list.some(function (c) { return c.id === raw; })) ? raw : '';
    const current = raw === 'random' ? 'random' : fixedId;
    function opt(val, title, sub, on) {
      return '<button class="w-pick' + (on ? ' on' : '') + '" type="button" data-note-by="' + esc(val) + '">' +
        '<span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
        '<i>' + (on ? '✓' : '') + '</i></button>';
    }
    const activeName = contactDisplayName(src.activeId, src.activeId);
    let html =
      '<div class="w-sheet-head"><b>每日留言联系人</b>' +
        '<button class="w-sheet-x" type="button" data-wclose aria-label="关闭">×</button></div>' +
      '<p class="w-sheet-note">选择桌面顶部今日留言由谁来说；「每天随机」当天固定一位联系人，隔天自动换人。</p>' +
      '<div class="w-pick-list">' +
      opt('', '跟随当前联系人', '当前：' + activeName, !current);
    list.forEach(function (c) {
      html += opt(c.id, contactDisplayName(c.id, src.activeId), c.number ? ('号码 ' + c.number) : '', current === c.id);
    });
    if (list.length > 1) {
      const todayName = src.mode === 'random' ? contactDisplayName(src.id, src.activeId) : '';
      html += opt('random', '每天随机一位联系人', todayName ? ('今天：' + todayName) : '每天按日期随机挑一位', current === 'random');
    }
    html += '</div>' +
      '<div class="w-sheet-btns"><button class="w-btn ghost" type="button" data-wclose>关闭</button></div>';
    const el = openSheet(html);
    el.querySelectorAll('[data-note-by]').forEach(function (b) {
      b.addEventListener('click', function () {
        const val = b.dataset.noteBy || '';
        const ww = store();
        ww.noteBy = val;
        save();
        closeSheet();
        paintWall();
        paintPost();
        try { window.dispatchEvent(new CustomEvent('yanio:widgets')); } catch (e) {}
        const next = noteSource();
        H.toast(val === 'random' ? ('今日留言：每天随机 · ' + next.name)
          : (val ? ('今日留言已切换到 ' + next.name) : '今日留言：跟随当前联系人'));
      });
    });
  }

  /* 完整留言弹层：两行框里滑不顺手时，点一下就能看全（文字很长时弹层内部仍可上下滑） */
  function openNoteSheet() {
    const quote = document.getElementById('post-quote');
    const note = quote && quote.querySelector('.post-note');
    if (!note) return;
    const src = noteSource();
    const el = openSheet(
      '<div class="w-sheet-head"><b>今日留言</b>' +
        '<button class="w-sheet-x" type="button" data-wclose aria-label="关闭">×</button></div>' +
      '<div class="w-note-full">' + esc(note.textContent || '') + '</div>' +
      '<div class="w-note-sign">—— ' + esc(src.name) + '的今日留言</div>' +
      '<div class="w-sheet-btns">' +
        (src.hasMany ? '<button class="w-btn ghost" type="button" data-wby>换联系人</button>' : '') +
        '<button class="w-btn ghost" type="button" data-wreroll>换一批</button>' +
        '<button class="w-btn" type="button" data-wclose>关闭</button>' +
      '</div>'
    );
    const by = el.querySelector('[data-wby]');
    if (by) by.addEventListener('click', function () { openNoteBySheet(); });
    const reroll = el.querySelector('[data-wreroll]');
    if (reroll) reroll.addEventListener('click', function () {
      rerollNotes();
      const next = document.querySelector('#post-quote .post-note');
      const full = el.querySelector('.w-note-full');
      if (next && full) full.textContent = next.textContent || '';
      quote.classList.remove('note-swap');
      void quote.offsetWidth;
      quote.classList.add('note-swap');
    });
  }

  function paintPost() {
    const handle = document.getElementById('post-handle');
    if (handle && !handle.classList.contains('editing')) handle.textContent = '@' + momentsName();
    const quote = document.getElementById('post-quote');
    if (quote) {
      const oldNote = quote.querySelector('.post-note');
      const oldText = oldNote ? oldNote.textContent : '';
      const oldTop = oldNote ? oldNote.scrollTop : 0;
      const src = noteSource();
      /* 拼成一段散文：卡与卡之间按句读衔接，缺句号的补上；末尾落「××的今日留言」 */
      const body = dailyNotes(src.id).map(function (s) {
        return /[。！？…~～”」』.]$/.test(s) ? s : s + '。';
      }).join('');
      const postSig = body + '\u0001' + src.name + '\u0001' + (src.hasMany ? '1' : '0');
      /* 内容没变（60s / focus 刷新）不重写 DOM、也不立刻强制量高度；resize 时另有 syncQuote */
      if (quote.dataset.postSig === postSig && oldNote) return;
      quote.dataset.postSig = postSig;
      quote.innerHTML = '<span class="post-note-wrap">' +
          '<span class="post-note">' + esc('“' + body + '”') + '</span>' +
          '<i class="post-more" aria-hidden="true">…</i>' +
        '</span>' +
        '<span class="post-foot">' +
          (src.hasMany ? '<button class="post-by" type="button" aria-label="选择留言联系人" title="选择留言联系人">换人</button>' : '') +
          '<button class="post-open" type="button" aria-label="查看完整留言">展开全文</button>' +
          '<em class="post-from" title="点一下换一批留言">—— ' + esc(src.name) + '的今日留言</em>' +
        '</span>';
      const nextNote = quote.querySelector('.post-note');
      if (nextNote) {
        /* 60s 定时刷新内容没变时保留阅读滚动位置；换了一批留言就回到开头 */
        nextNote.scrollTop = nextNote.textContent === oldText ? oldTop : 0;
        nextNote.addEventListener('scroll', syncQuote, { passive: true });
      }
      /* 只留下一帧量一次；刚写完 innerHTML 就同步量会触发一次整页强制排版 */
      requestAnimationFrame(syncQuote);
    }
  }

  /* 点一下 @ 昵称就地改名：Enter / 失焦保存，Esc 取消 */
  function editMomentsName() {
    const handle = document.getElementById('post-handle');
    if (!handle || handle.classList.contains('editing')) return;
    handle.classList.add('editing');
    handle.textContent = '';
    const input = document.createElement('input');
    input.className = 'post-handle-edit';
    input.type = 'search';
    input.maxLength = 17;
    input.value = '@' + momentsName();
    input.setAttribute('aria-label', '修改动态昵称');
    handle.appendChild(input);
    input.focus();
    input.select();
    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      const v = input.value.replace(/^@+\s*/, '');
      handle.classList.remove('editing');
      handle.textContent = '';
      if (save) setMomentsName(v);
      paintPost();
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', function () { finish(true); });
    input.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  /* ---------------- 天气（Open-Meteo 实时；失败回落本地模拟） ---------------- */
  const WX_API = 'https://api.open-meteo.com/v1/forecast';
  const WX_GEO = 'https://geocoding-api.open-meteo.com/v1/search';
  const DEFAULT_CITY = { name: '上海', lat: 31.2304, lon: 121.4737 };
  const BASE_TEMP = [-1, 2, 7, 14, 20, 24, 28, 28, 23, 16, 8, 2];
  const ICONS = {
    sun: '<svg class="w-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="16" cy="16" r="5.2"/><path d="M16 3.6v3M16 25.4v3M3.6 16h3M25.4 16h3M7.4 7.4l2.1 2.1M22.5 22.5l2.1 2.1M24.6 7.4l-2.1 2.1M9.5 22.5l-2.1 2.1"/></svg>',
    cloud: '<svg class="w-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 22.4h13.4a4.1 4.1 0 0 0 .4-8.2 6.5 6.5 0 0 0-12.4-1.1 4 4 0 0 0-1.4 9.3z"/></svg>',
    overcast: '<svg class="w-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 21.4h13.4a4.1 4.1 0 0 0 .4-8.2 6.5 6.5 0 0 0-12.4-1.1 4 4 0 0 0-1.4 9.3z"/><path d="M8 25.4h11"/></svg>',
    rain: '<svg class="w-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 20.8h13.4a4.1 4.1 0 0 0 .4-8.2 6.5 6.5 0 0 0-12.4-1.1 4 4 0 0 0-1.4 9.3z"/><path d="M12 24.4l-.9 2.6M17 24.4l-.9 2.6M22 24.4l-.9 2.6"/></svg>',
    snow: '<svg class="w-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 20.8h13.4a4.1 4.1 0 0 0 .4-8.2 6.5 6.5 0 0 0-12.4-1.1 4 4 0 0 0-1.4 9.3z"/><path d="M12 24.6v2.2M11 25.7h2M17 24.6v2.2M16 25.7h2M22 24.6v2.2M21 25.7h2"/></svg>'
  };

  function weatherOf() {
    const now = new Date();
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    const rnd = function (k) {
      const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    const m = now.getMonth();
    const table = (m === 11 || m === 0 || m === 1)
      ? [['sun', '晴'], ['cloud', '多云'], ['overcast', '阴'], ['cloud', '多云'], ['snow', '小雪'], ['sun', '晴']]
      : (m >= 5 && m <= 7)
        ? [['sun', '晴'], ['sun', '晴'], ['cloud', '多云'], ['rain', '阵雨'], ['overcast', '阴'], ['cloud', '多云']]
        : [['sun', '晴'], ['cloud', '多云'], ['overcast', '阴'], ['rain', '小雨'], ['cloud', '多云'], ['sun', '晴']];
    const pick = table[Math.floor(rnd(1) * table.length)];
    const base = BASE_TEMP[m] + Math.round((rnd(2) - 0.5) * 6);
    return {
      kind: pick[0],
      name: pick[1],
      temp: base,
      hi: base + 4 + Math.round(rnd(3) * 2),
      lo: base - 3 - Math.round(rnd(4) * 2)
    };
  }

  function codeInfo(code) {
    if (code === 0) return { kind: 'sun', text: '晴' };
    if (code === 1) return { kind: 'sun', text: '少云' };
    if (code === 2) return { kind: 'cloud', text: '多云' };
    if (code === 3) return { kind: 'overcast', text: '阴' };
    if (code === 45 || code === 48) return { kind: 'overcast', text: '雾' };
    if (code >= 51 && code <= 57) return { kind: 'rain', text: '毛毛雨' };
    if (code >= 61 && code <= 67) return { kind: 'rain', text: '雨' };
    if (code >= 71 && code <= 77) return { kind: 'snow', text: '雪' };
    if (code >= 80 && code <= 82) return { kind: 'rain', text: '阵雨' };
    if (code >= 85 && code <= 86) return { kind: 'snow', text: '阵雪' };
    if (code >= 95) return { kind: 'rain', text: '雷雨' };
    return { kind: 'cloud', text: '多云' };
  }

  function windDir(deg) {
    var dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    var n = Number(deg);
    if (!isFinite(n)) return '';
    return dirs[Math.round(((n % 360) + 360) % 360 / 45) % 8];
  }

  function wxNum(v) {
    var n = Number(v);
    return isFinite(n) ? Math.round(n) : null;
  }

  /* 实时天气状态；没网时保留本地模拟兜底 */
  const wx = {
    loading: false, live: false, name: DEFAULT_CITY.name, kind: 'sun', text: '晴',
    temp: null, hi: null, lo: null, humid: null, wind: null, windDir: '', at: 0
  };
  function emitWeather() {
    try { window.dispatchEvent(new CustomEvent('yanio:weather')); } catch (e) {}
  }

  function fallbackWx(name) {
    const s = weatherOf();
    return {
      loading: false, live: false, name: name || DEFAULT_CITY.name,
      kind: s.kind, text: s.name, temp: s.temp, hi: s.hi, lo: s.lo,
      humid: null, wind: null, windDir: '', at: Date.now()
    };
  }

  function paintWeather() {
    const wm = document.getElementById('w-weather-wm');
    if (wm) wm.innerHTML = ICONS[wx.kind] || ICONS.sun;
    const kicker = $('#w-weather-kicker');
    if (kicker) {
      kicker.classList.toggle('live', wx.live);
      kicker.innerHTML = '<span>' + (wx.loading ? '正在更新' : (wx.live ? '实时天气' : '本地模拟')) + '</span>';
    }
    const main = $('#w-weather-main');
    if (main) main.innerHTML = '<span class="w-temp">' + (wx.temp == null ? '--' : wx.temp) + '°</span>' + (ICONS[wx.kind] || ICONS.sun);
    const foot = $('#w-weather-foot');
    if (foot) foot.innerHTML = '<span>' + esc(wx.text || '—') + '</span><em>' +
      (wx.lo == null ? '--' : wx.lo + '°') + ' / ' + (wx.hi == null ? '--' : wx.hi + '°') + '</em>';
    const meta = $('#w-weather-meta');
    if (meta) {
      if (wx.loading) meta.textContent = '正在获取真实天气…';
      else if (wx.live && wx.humid != null) meta.textContent = '湿度 ' + wx.humid + '% · ' + (wx.windDir ? wx.windDir + '风 ' : '') + wx.wind + 'km/h';
      else meta.textContent = '未联网 · 显示本地模拟';
    }
  }

  let wxSeq = 0;
  async function fetchWeather(lat, lon, name) {
    const seq = ++wxSeq;
    wx.loading = true;
    wx.live = false;
    wx.name = name || DEFAULT_CITY.name;
    paintWeather();
    try {
      const url = WX_API + '?latitude=' + encodeURIComponent(lat) + '&longitude=' + encodeURIComponent(lon) +
        '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m' +
        '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
      const res = await fetch(url, { cache: 'no-store' });
      if (seq !== wxSeq) return;
      if (!res.ok) throw new Error('http ' + res.status);
      const d = await res.json();
      if (seq !== wxSeq) return;
      const c = d.current || {};
      const info = codeInfo(Number(c.weather_code));
      wx.loading = false;
      wx.live = true;
      wx.kind = info.kind;
      wx.text = info.text;
      wx.temp = wxNum(c.temperature_2m);
      wx.hi = wxNum(d.daily && d.daily.temperature_2m_max ? d.daily.temperature_2m_max[0] : null);
      wx.lo = wxNum(d.daily && d.daily.temperature_2m_min ? d.daily.temperature_2m_min[0] : null);
      wx.humid = wxNum(c.relative_humidity_2m);
      wx.wind = wxNum(c.wind_speed_10m);
      wx.windDir = windDir(c.wind_direction_10m);
      wx.at = Date.now();
    } catch (e) {
      if (seq !== wxSeq) return;
      const f = fallbackWx(name);
      Object.keys(f).forEach(function (k) { wx[k] = f[k]; });
      wx.loading = false;
    }
    paintWeather();
    emitWeather();
  }

  function bootWeather() {
    const p = store().weather;
    fetchWeather(
      typeof p.lat === 'number' ? p.lat : DEFAULT_CITY.lat,
      typeof p.lon === 'number' ? p.lon : DEFAULT_CITY.lon,
      p.name || DEFAULT_CITY.name
    );
  }

  /* 选城市 / 定位，走 Open-Meteo 地理编码 */
  function openWeatherSheet() {
    const p = store().weather;
    const el = openSheet(
      '<div class="w-sheet-head"><b>天气城市</b>' +
        '<button class="w-sheet-x" type="button" data-wclose aria-label="关闭">×</button></div>' +
      '<p class="w-sheet-note">输入城市名联网获取真实天气，也可以直接用当前位置。</p>' +
      '<div class="field-row"><input class="input" id="w-city-q" type="search" maxlength="24" placeholder="例如：上海" value="' +
        esc(p.name === '当前位置' ? '' : (p.name || '')) + '"><button class="btn small" type="button" id="w-city-go">搜索</button></div>' +
      '<div class="w-city-list" id="w-city-list"><div class="w-city-empty">当前：' + esc(p.name || DEFAULT_CITY.name) + '</div></div>' +
      '<div class="w-sheet-btns"><button class="w-btn ghost" type="button" id="w-geo">使用当前位置</button></div>'
    );
    const q = el.querySelector('#w-city-q');
    const list = el.querySelector('#w-city-list');

    function pick(name, lat, lon) {
      const w = store().weather;
      w.name = name;
      w.lat = lat;
      w.lon = lon;
      save();
      closeSheet();
      fetchWeather(lat, lon, name);
      H.toast('天气城市已切换');
    }

    async function search() {
      const name = String(q.value || '').trim();
      if (!name) { H.toast('先输入城市名'); return; }
      list.innerHTML = '<div class="w-city-empty">搜索中…</div>';
      try {
        const res = await fetch(WX_GEO + '?name=' + encodeURIComponent(name) + '&count=6&language=zh&format=json');
        if (!res.ok) throw new Error('http ' + res.status);
        const d = await res.json();
        const rows = Array.isArray(d.results) ? d.results : [];
        if (!rows.length) { list.innerHTML = '<div class="w-city-empty">没有找到这个城市</div>'; return; }
        list.innerHTML = rows.map(function (r) {
          const sub = [r.admin1, r.country].filter(Boolean).join(' · ');
          return '<button class="w-city" type="button" data-lat="' + r.latitude + '" data-lon="' + r.longitude + '" data-name="' + esc(r.name) + '">' +
            '<span>' + esc(r.name) + '</span><em>' + esc(sub) + '</em></button>';
        }).join('');
        list.querySelectorAll('.w-city').forEach(function (b) {
          b.addEventListener('click', function () { pick(b.dataset.name, Number(b.dataset.lat), Number(b.dataset.lon)); });
        });
      } catch (e) {
        list.innerHTML = '<div class="w-city-empty">联网失败，稍后再试</div>';
      }
    }

    el.querySelector('#w-city-go').addEventListener('click', search);
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') search(); });
    el.querySelector('#w-geo').addEventListener('click', function () {
      if (!navigator.geolocation) { H.toast('这台设备不支持定位'); return; }
      list.innerHTML = '<div class="w-city-empty">正在定位…</div>';
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          pick('当前位置', Number(pos.coords.latitude.toFixed(4)), Number(pos.coords.longitude.toFixed(4)));
        },
        function () { H.toast('定位失败，可以手动搜索城市'); },
        { timeout: 8000, maximumAge: 600000 }
      );
    });
  }

  /* ---------------- 日历 / 纪念日 ---------------- */
  const WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  function parseDay(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
    if (!m) return null;
    const y = +m[1], mo = +m[2], day = +m[3];
    const d = new Date(y, mo - 1, day);
    /* 2 月 30 日这类不存在的日期会被 Date 自动进位成 3 月，必须按原值回校 */
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d;
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  /* 纪念日按联系人分别保存；不传 cid 时跟随当前联系人（与桌面头像同一位），
     不跟随「今日留言」的随机 / 指定联系人，避免日历卡显示成别人的纪念日 */
  function annivStartFor(cid) {
    const w = store();
    const id = String(cid || activeContactId() || '');
    const v = w.anniv.by && typeof w.anniv.by[id] === 'string' ? w.anniv.by[id] : '';
    return parseDay(v) ? v : '';
  }
  function setAnnivFor(cid, v) {
    const w = store();
    const id = String(cid || activeContactId() || '');
    if (!id) return false;
    if (parseDay(v)) w.anniv.by[id] = v;
    else delete w.anniv.by[id];
    w.anniv.migrated = true;
    save();
    paintCal();
    try { window.dispatchEvent(new CustomEvent('yanio:widgets')); } catch (e) {}
    return true;
  }

  function annivDays() {
    const d = parseDay(annivStartFor());
    if (!d) return null;
    return Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
  }

  function paintCal() {
    const now = new Date();
    const top = $('#w-cal-top');
    const day = $('#w-cal-day');
    const foot = $('#w-cal-foot');
    const meta = $('#w-cal-meta');
    const bar = $('#w-cal-bar');
    const fill = $('#w-cal-fill');
    if (top) top.textContent = (now.getMonth() + 1) + '月 · ' + WEEK[now.getDay()];
    var yearEl = document.getElementById('w-cal-year');
    if (yearEl) yearEl.textContent = String(now.getFullYear());
    if (day) day.textContent = String(now.getDate());

    const diff = annivDays();
    if (diff == null) {
      if (foot) foot.textContent = '设置纪念日';
      if (meta) meta.textContent = '点一下，选在一起的那天';
      if (bar) bar.style.visibility = 'hidden';
      if (fill) fill.style.width = '0%';
      return;
    }
    if (bar) bar.style.visibility = 'visible';
    if (diff < 0) {
      if (foot) foot.textContent = '距纪念日 ' + (-diff) + ' 天';
      if (meta) meta.textContent = '那一天还没到';
      if (fill) fill.style.width = '0%';
      return;
    }
    const together = diff + 1;
    const next = Math.max(100, Math.ceil(together / 100) * 100);
    const remain = next - together;
    if (foot) foot.textContent = '在一起 ' + together + ' 天';
    if (meta) meta.textContent = remain > 0 ? '距 ' + next + ' 天 · 还有 ' + remain + ' 天' : '刚好 ' + next + ' 天';
    if (fill) {
      const pct = together >= next ? 100 : Math.max(4, Math.round(together % 100 || 100));
      fill.style.width = pct + '%';
    }
  }

  /* ---------------- 底部小弹层 ---------------- */
  let sheet = null;

  function closeSheet() {
    if (!sheet) return;
    const s = sheet;
    sheet = null;
    s.classList.add('out');
    setTimeout(function () {
      if (s.parentNode) s.parentNode.removeChild(s);
    }, 180);
  }

  function openSheet(html) {
    closeSheet();
    const host = document.getElementById('home');
    const el = document.createElement('div');
    el.className = 'w-sheet';
    el.innerHTML = '<div class="w-sheet-card" role="dialog" aria-modal="true">' + html + '</div>';
    host.appendChild(el);
    sheet = el;
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-wclose]')) closeSheet();
    });
    return el;
  }

  function openWallSheet(side) {
    const srcContact = noteSource();
    const cid = side === 'peer' ? srcContact.id : '';
    const info = chatInfo(cid);
    const name = side === 'me' ? info.meName : srcContact.name;
    const photos = Array.isArray(H.S.photos) ? H.S.photos.slice(0, 15) : [];
    const thumbs = photos.map(function (p) {
      return '<button class="w-thumb" type="button" data-wpick="' + esc(p.id) + '" aria-label="使用这张照片">' +
        '<img src="' + esc(H.photoSrc(p)) + '" alt="" loading="lazy"></button>';
    }).join('');
    /* 头像库：只列出对应名片的头像库，点一张才应用到小组件，不会自动同步 */
    const w = store();
    const cur = side === 'me' ? w.wall.me : peerWallValue(w, cid);
    let avaEntries = [];
    const ID = window.Y && window.Y.store && window.Y.store.identity;
    if (ID && typeof ID.get === 'function') {
      try {
        const v = ID.get('chat', side === 'peer' ? cid : undefined);
        avaEntries = (side === 'me' ? v.myAvaLib : v.contactAvaLib) || [];
      } catch (e) { avaEntries = []; }
    }
    avaEntries = avaEntries.filter(function (e) { return e && e.src; });
    const avaThumbs = avaEntries.map(function (e, i) {
      const url = e.url || resolve(e.src);
      return '<button class="w-thumb' + (e.src === cur ? ' on' : '') + '" type="button" data-wava="' + i + '" aria-label="使用头像库里的这张头像">' +
        '<img src="' + esc(url) + '" alt="" loading="lazy"></button>';
    }).join('');
    const el = openSheet(
      '<div class="w-sheet-head"><b>桌面头像 · ' + esc(name) + '</b>' +
        '<button class="w-sheet-x" type="button" data-wclose aria-label="关闭">×</button></div>' +
      '<div class="w-sheet-acts">' +
        '<button class="w-choice" type="button" data-wclear>清除头像</button>' +
        '<label class="w-choice">上传照片<input type="file" accept="image/*" id="w-file" class="x-file-off" tabindex="-1" aria-hidden="true"></label>' +
        '<button class="w-choice" type="button" data-wbg>卡片背景</button>' +
      '</div>' +
      '<div class="w-sheet-note">桌面小组件完全独立：不会自动跟着头像和昵称库变化，只显示在这里选过的照片（从头像库选 / 上传照片 / 从相册选）；清除后显示默认人像。桌面头像按联系人分别保存，点「换人」会跟着切到对应联系人的头像。想给这张卡加背景图、调图片浓度，点「卡片背景」。</div>' +
      '<div class="w-sheet-sub">从头像库选</div>' +
      (avaThumbs ? '<div class="w-album">' + avaThumbs + '</div>' : '<div class="w-empty">头像库里还没有头像</div>') +
      '<div class="w-sheet-sub">从相册选</div>' +
      (thumbs ? '<div class="w-album">' + thumbs + '</div>' : '<div class="w-empty">相册里还没有照片</div>')
    );

    el.querySelector('[data-wclear]').addEventListener('click', function () {
      setWall(side, '', cid);
      H.toast('已清除头像');
    });

    /* 卡片背景图归装修模式管（图存 IndexedDB、浓度也是装修数据），直接带过去 */
    const bgBtn = el.querySelector('[data-wbg]');
    if (bgBtn) bgBtn.addEventListener('click', function () {
      closeSheet();
      if (H.decor && H.decor.open) H.decor.open('widgets');
      else H.toast('装修面板还没准备好');
    });

    const file = el.querySelector('#w-file');
    file.addEventListener('change', async function () {
      const f = (file.files || [])[0];
      file.value = '';
      if (!f) return;
      H.toast('正在处理照片…');
      try {
        const dataUrl = await window.Y.util.compressImage(f, 520, 0.84);
        const M = media();
        const ref = M ? await M.put('wall-' + side + '-' + Date.now(), dataUrl) : dataUrl;
        setWall(side, ref || dataUrl, cid);
        H.toast('照片已更换');
      } catch (e) {
        H.toast('这张照片读不出来');
      }
    });

    el.querySelectorAll('[data-wava]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const e = avaEntries[Number(b.dataset.wava)];
        if (!e || !e.src) return;
        let src = e.src;
        /* 旧 dataURL 头像复制到桌面自己的 wall- 引用，不跟头像库共用存储对象 */
        if (/^data:image\//i.test(src)) {
          try {
            const M = media();
            if (M) {
              const ref = await M.put('wall-' + side + '-' + Date.now(), src);
              if (ref) src = ref;
            }
          } catch (err) {}
        }
        setWall(side, src, cid);
        H.toast('已使用头像库里的头像');
      });
    });

    el.querySelectorAll('[data-wpick]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const p = H.S.photos.filter(function (x) { return x.id === b.dataset.wpick; })[0];
        if (!p) return;
        let src = p.src;
        /* 相册照片的 mref 属于相册：复制到桌面自己的 wall- 引用，
           否则以后从相册删掉这张照片时会把桌面头像一起删成空白 */
        try {
          const M = media();
          if (M && M.isRef && M.isRef(src)) {
            let raw = M.raw ? (M.raw(src) || '') : '';
            if ((!raw || raw.indexOf('data:') !== 0) && M.getRaw) raw = await M.getRaw(M.nameFrom(src));
            if (raw) {
              const ref = await M.put('wall-' + side + '-' + Date.now(), raw);
              if (ref) src = ref;
            }
          }
        } catch (e) {}
        setWall(side, src, cid);
        H.toast('照片已更换');
      });
    });
  }

  function openAnnivSheet(pickCid) {
    const list = contactList();
    let cid = String(pickCid || activeContactId());
    if (list.length && !list.some(function (c) { return c && c.id === cid; })) cid = list[0].id;
    const who = contactDisplayName(cid, activeContactId());
    const start = annivStartFor(cid) || '';
    const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
    const now = new Date();
    /* 月历状态：正在翻的年月 + 选中日期（YYYY-MM-DD） */
    const st = {
      y: mt ? Number(mt[1]) : now.getFullYear(),
      m: mt ? Number(mt[2]) - 1 : now.getMonth(),
      picked: mt ? start : ''
    };
    const people = list.length > 1
      ? '<div class="w-anniv-people" role="group" aria-label="选择联系人">' +
          list.map(function (c) {
            if (!c || !c.id) return '';
            const n = contactDisplayName(c.id, activeContactId());
            return '<button type="button" class="w-anniv-chip' + (c.id === cid ? ' on' : '') + '" data-wanniv-cid="' + esc(c.id) + '">' +
              esc(n) + '</button>';
          }).join('') +
        '</div>'
      : '';
    const noteText = list.length > 1
      ? '选和 ' + esc(who) + ' 在一起的那一天，桌面日历会显示一起走过的天数。每位联系人的纪念日分开保存，上方可切换要改哪一位；桌面日历卡显示当前联系人。'
      : '选和 ' + esc(who) + ' 在一起的那一天，桌面日历会显示一起走过的天数。';
    const el = openSheet(
      '<div class="w-sheet-head"><b>纪念日 · ' + esc(who) + '</b>' +
        '<button class="w-sheet-x" type="button" data-wclose aria-label="关闭">×</button></div>' +
      people +
      '<p class="w-sheet-note">' + noteText + '</p>' +
      '<div class="w-anniv-quick">' +
        '<label for="w-anniv-input">直接输入日期（如 2024-05-20）</label>' +
        '<input type="text" id="w-anniv-input" class="w-anniv-date" value="' + esc(start) + '"' +
          ' placeholder="2024-05-20" autocomplete="off" spellcheck="false">' +
      '</div>' +
      '<div class="dp" id="w-dp"></div>' +
      '<div class="w-sheet-btns">' +
        '<button class="w-btn ghost" type="button" data-wclear>清除</button>' +
        '<button class="w-btn" type="button" data-wsave>保存</button>' +
      '</div>'
    );
    el.querySelectorAll('[data-wanniv-cid]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = b.dataset.wannivCid;
        if (id && id !== cid) openAnnivSheet(id);
      });
    });
    const dp = el.querySelector('#w-dp');
    function pad2(n) { return String(n).padStart(2, '0'); }
    function renderDp() {
      const off = (new Date(st.y, st.m, 1).getDay() + 6) % 7; /* 周一开头 */
      const days = new Date(st.y, st.m + 1, 0).getDate();
      const tk = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
      let cells = '';
      for (let i = 0; i < off; i++) cells += '<i class="dp-pad"></i>';
      for (let d = 1; d <= days; d++) {
        const key = st.y + '-' + pad2(st.m + 1) + '-' + pad2(d);
        cells += '<button type="button" class="dp-day' + (key === st.picked ? ' on' : '') +
          (key === tk ? ' today' : '') + '" data-dp-day="' + key + '">' + d + '</button>';
      }
      dp.innerHTML =
        '<div class="dp-head">' +
          '<button type="button" class="dp-nav" data-dp-prev aria-label="上个月">‹</button>' +
          '<b>' + st.y + ' 年 ' + (st.m + 1) + ' 月</b>' +
          '<button type="button" class="dp-nav" data-dp-next aria-label="下个月">›</button>' +
        '</div>' +
        '<div class="dp-week">' + ['一', '二', '三', '四', '五', '六', '日'].map(function (w) { return '<i>' + w + '</i>'; }).join('') + '</div>' +
        '<div class="dp-grid">' + cells + '</div>';
    }
    dp.addEventListener('click', function (e) {
      const nav = e.target.closest('[data-dp-prev],[data-dp-next]');
      if (nav) {
        st.m += nav.hasAttribute('data-dp-prev') ? -1 : 1;
        if (st.m < 0) { st.m = 11; st.y--; }
        if (st.m > 11) { st.m = 0; st.y++; }
        renderDp();
        return;
      }
      const day = e.target.closest('[data-dp-day]');
      if (day) {
        st.picked = day.dataset.dpDay;
        const dateInput = el.querySelector('#w-anniv-input');
        if (dateInput) dateInput.value = st.picked;
        renderDp();
      }
    });
    /* 快捷输入：文本框直接敲日期（2024-05-20 / 2024/5/20 / 2024年5月20日 都认），
       边输边同步到月历选中态；点月历的日期也会回写这个输入框，两处永远一致。 */
    function parseDateText(raw) {
      let s = String(raw || '').trim();
      if (!s) return '';
      s = s.replace(/年|月/g, '-').replace(/日/g, '').replace(/[\/.,]/g, '-').replace(/\s+/g, '');
      let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
      if (!m) m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
      if (!m) return '';
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
      const dt = new Date(y, mo - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
      return y + '-' + pad2(mo) + '-' + pad2(d);
    }
    const annivInput = el.querySelector('#w-anniv-input');
    if (annivInput) {
      annivInput.addEventListener('input', function () {
        const raw = String(annivInput.value || '');
        if (!raw.trim()) { st.picked = ''; renderDp(); return; }
        const v = parseDateText(raw);
        if (!v) return;
        st.picked = v;
        st.y = Number(v.slice(0, 4));
        st.m = Number(v.slice(5, 7)) - 1;
        renderDp();
      });
      annivInput.addEventListener('change', function () {
        const v = parseDateText(annivInput.value);
        if (v) annivInput.value = v;
      });
    }
    renderDp();
    el.querySelector('[data-wsave]').addEventListener('click', function () {
      if (annivInput && annivInput.value.trim()) {
        const v = parseDateText(annivInput.value);
        if (!v) { H.toast('日期格式不对，例如 2024-05-20'); annivInput.focus(); return; }
        st.picked = v;
      }
      if (!st.picked) { H.toast('先选一个日期'); return; }
      setAnnivFor(cid, st.picked);
      closeSheet();
      H.toast('已保存 ' + who + ' 的纪念日');
    });
    el.querySelector('[data-wclear]').addEventListener('click', function () {
      setAnnivFor(cid, '');
      closeSheet();
      H.toast('已清除 ' + who + ' 的纪念日');
    });
  }

  /* ---------------- 绑定 / 刷新 ---------------- */
  const wall = document.getElementById('home-wall');
  if (wall) {
    wall.addEventListener('click', function (e) {
      const b = e.target.closest('[data-wall]');
      if (b) openWallSheet(b.dataset.wall);
    });
  }
  const handleEl = document.getElementById('post-handle');
  if (handleEl) {
    handleEl.addEventListener('click', function (e) {
      e.stopPropagation();
      editMomentsName();
    });
  }
  /* 点落款「××的今日留言」重抽一批（内容直接覆盖，带一个轻淡入）；点留言本身看全文 */
  const quoteEl = document.getElementById('post-quote');
  if (quoteEl) {
    let noteDownTop = -1;
    quoteEl.addEventListener('pointerdown', function () {
      const n = quoteEl.querySelector('.post-note');
      noteDownTop = n ? n.scrollTop : -1;
    });
    quoteEl.addEventListener('click', function (e) {
      if (e.target.closest('.post-by')) {
        e.stopPropagation();
        openNoteBySheet();
        return;
      }
      if (e.target.closest('.post-from')) {
        e.stopPropagation();
        rerollNotes();
        quoteEl.classList.remove('note-swap');
        void quoteEl.offsetWidth;
        quoteEl.classList.add('note-swap');
        return;
      }
      const openBtn = e.target.closest('.post-open');
      const onNote = e.target.closest('.post-note-wrap');
      if (!openBtn && !onNote) return;
      const note = quoteEl.querySelector('.post-note');
      const wrap = quoteEl.querySelector('.post-note-wrap');
      if (!openBtn && (!wrap || !wrap.classList.contains('is-long'))) return;
      /* 框内刚滑过（不是点按）时不误开弹层 */
      if (!openBtn && note && noteDownTop >= 0 && Math.abs(note.scrollTop - noteDownTop) > 1) {
        noteDownTop = -1;
        return;
      }
      noteDownTop = -1;
      e.stopPropagation();
      openNoteSheet();
    });
  }
  const cal = document.getElementById('w-cal');
  /* 不能把 click 事件当联系人 id 传进去：多联系人时会误开第一位联系人的纪念日 */
  if (cal) cal.addEventListener('click', function () { openAnnivSheet(); });
  const weather = document.getElementById('w-weather');
  if (weather) weather.addEventListener('click', openWeatherSheet);

  function refresh() {
    paintWall();
    paintPost();
    paintWeather();
    paintCal();
  }
  H.widgets = {
    refresh: refresh, setWall: setWall, openWallSheet: openWallSheet, wallInfo: wallInfo,
    annivStart: annivStartFor, setAnniv: setAnnivFor,
    openWeatherSheet: openWeatherSheet,
    weather: function () { return Object.assign({}, wx); },
    weatherCity: function () { const p = store().weather; return { name: p.name || '', lat: p.lat, lon: p.lon }; },
    weatherCode: function (code) { return Object.assign({}, codeInfo(Number(code))); },
    weatherFetch: fetchWeather,
    weatherRefresh: bootWeather
  };

  /* 首帧先让开屏层 / 其它模块把 DOM 挂完，下一帧再画，避免启动阶段多次强制排版 */
  requestAnimationFrame(refresh);
  window.addEventListener('resize', syncQuote);
  bootWeather();
  /* 桌面隐藏时不做 60s 整页重绘；切回可见 / 聚焦时由 focus 与下方事件补刷 */
  setInterval(function () { if (!document.hidden) refresh(); }, 60000);
  setInterval(function () { if (!document.hidden) bootWeather(); }, 30 * 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === STYLE_KEY || e.key === CHAT_KEY || e.key === X_UI_KEY || e.key === 'yanio.glass.home.v1' || e.key === 'yanio.contacts.v1') {
      paintWall();
      paintPost();
    }
  });
  /* 媒体库（头像 / 桌面头像 / 壁纸）在 IndexedDB 读进内存或补读完成后重画头像位，
     避免首帧先画出的人像 / 空白一直留到下一次定时刷新 */
  ['yanio-media-hot-ready', 'yanio-media-ready', 'yanio-media-loaded', 'yanio-media-updated'].forEach(function (ev) {
    window.addEventListener(ev, function () { paintWall(); });
  });
  /* 素材库（今日留言）在 IndexedDB 读进内存 / 字卡改动后重画一次 */
  window.addEventListener('yanio-material-ready', function () { bumpNoteCache(); paintPost(); }, { once: true });
  window.addEventListener('yanio-materials-updated', function () { bumpNoteCache(); paintPost(); });
  ['yanio:contacts-changed', 'yanio:contact-switched', 'yanio:identity'].forEach(function (name) {
    window.addEventListener(name, function () {
      bumpNoteCache();
      paintWall();
      paintPost();
      paintCal();
      try { window.dispatchEvent(new CustomEvent('yanio:widgets')); } catch (e) {}
    });
  });
  window.addEventListener('focus', function () {
    paintWall();
    paintPost();
    if (Date.now() - wx.at > 15 * 60000) bootWeather();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    refresh();
    if (Date.now() - wx.at > 15 * 60000) bootWeather();
  });
})();
