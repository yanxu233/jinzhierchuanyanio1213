/* yanio · TA 的手机：数据（相册 / 搜索记录 / 通话 / 通知）
   动态、短信、收藏都直接读桌面与聊天里的真实数据，这里只生成 TA 手机自己的相册、
   搜索记录和通话记录。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const S = Y.store;
  const M = Y.materials;

  const P = {};
  let D = null;
  let curProfile = null;

  /* 申请看手机冷却 / 被察觉后「只能申请」的时间窗 */
  const APPLY_COOLDOWN_MS = 60 * 1000;
  const GUARD_MS = 10 * 60 * 1000;
  const GRANT_LINES = ['拿去看吧，别翻太久。', '给你，看完记得放回来。', '看吧，我没什么瞒着你的。'];
  const REJECT_LINES = ['等下，我还没准备好。', '现在先不看了吧。', '我这边还有事，晚点再说。'];
  const REJECT_CAUGHT_LINES = ['刚才好像被发现了，现在先不给你看。', '你刚刚是不是又碰我手机了？', '先不给了，我有点在意。'];
  const REJECT_MANY_LINES = ['你今天已经翻过好几次了。', '先歇一会儿吧，晚点再说。'];
  const CAUGHT_LINES = ['刚才是不是有人动了我手机？', '手机好像被人解锁过。', '你刚刚是不是看我手机了？'];

  function pickLine(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function chatSnap() {
    try { return JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch (e) { return null; }
  }
  /* 最近 30 分钟内我主动发过消息（且 TA 还没回）→ 申请看手机更容易被同意 */
  function recentSweet() {
    const doc = chatSnap();
    const msgs = doc && Array.isArray(doc.messages) ? doc.messages : [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (!m || m.kind === 'quiet') continue;
      if (m.from === 'ta' && !m.viaPhone) return false;
      if (m.from === 'me' && !m.viaPhone) return Date.now() - (Number(m.at) || 0) < 30 * 60 * 1000;
    }
    return false;
  }
  function applyChance() {
    if (!D) return 0.62;
    const today = U.todayKey();
    const caughtToday = D.caught && D.caught.day === today ? Number(D.caught.n) || 0 : 0;
    let p = 0.62;
    p -= Math.min(0.24, caughtToday * 0.08);
    p -= Math.min(0.10, Math.max(0, (Number(D.peeks) || 0) - 10) * 0.004);
    if (recentSweet()) p += 0.08;
    return U.clamp(p, 0.28, 0.88);
  }
  function pushTaChat(text, extra) {
    const line = String(text || '').trim();
    if (!line) return false;
    try {
      const C = Y.chat;
      if (!C || typeof C.push !== 'function') return false;
      const doc = chatSnap();
      const list = doc && Array.isArray(doc.messages) ? doc.messages : [];
      const now = Date.now();
      const dup = list.some((m) => m && m.from === 'ta' && String(m.text || '') === line && now - (Number(m.at) || 0) < 10 * 60 * 1000);
      if (dup) return false;
      C.push(Object.assign({ from: 'ta', kind: 'text', text: line, at: now, fav: false, taFav: 0 }, extra || {}));
      return true;
    } catch (e) { return false; }
  }

  const RARE_SEARCH = [
    { cat: '关于你', q: '喜欢一个人 会有什么表现' },
    { cat: '关于你', q: '怎么知道对方是不是也在等消息' },
    { cat: '好奇', q: '人为什么会反复看同一个人的聊天记录' }
  ];
  const RARE_PHOTOS = [
    { album: '隐藏', name: '没删掉的一张', note: '一直留着，没舍得删。' },
    { album: '隐藏', name: '那天的光', note: '拍得不好，但记得当时的样子。' }
  ];
  const SEARCH_NOTES = ['翻了两页就关了', '看了很久', '先存着', '没找到想要的', '记下了', '明天再看'];

  /* ---------------- 基础工具 ---------------- */
  function cap(arr, n) {
    if (arr.length > n) arr.splice(0, arr.length - n);
  }
  function atAgo(days, hh, mm) { return U.daysAgoTs(days, hh, mm); }
  function someTodayMin() {
    return Date.now() - U.randInt(20, 300) * 60000;
  }
  function pastTs(ts) {
    return ts > Date.now() - 60000 ? Date.now() - U.randInt(12, 280) * 60000 : ts;
  }
  function meName(profile) {
    const p = profile || curProfile || (Y.chat && Y.chat.profile ? Y.chat.profile() : null);
    const n = p && p.me;
    return n && n !== '我' && n !== '用户' && n !== '序' ? String(n) : '你';
  }

  function take(path) {
    const pool = M.pool(curProfile.id, path);
    if (!pool.length) return null;
    const used = D.used[path] || [];
    const keyOf = (x) => String(x.text || x.title || x.name || '');
    let cand = pool.filter((x) => used.indexOf(keyOf(x)) < 0);
    if (!cand.length) { D.used[path] = []; cand = pool; }
    const item = cand[Math.floor(Math.random() * cand.length)];
    used.push(keyOf(item));
    D.used[path] = used.slice(-Math.max(pool.length, 24));
    return item;
  }

  function takePhoto(album, days) {
    const names = M.pool(curProfile.id, 'photos.' + album);
    const name = names.length ? names[Math.floor(Math.random() * names.length)] : (album + '的一张');
    const notePool = Y.materials.DEF.photoNotes[album] || [''];
    const note = notePool[Math.floor(Math.random() * notePool.length)];
    const at = pastTs(atAgo(days == null ? U.randInt(0, 20) : days, U.randInt(7, 21), U.randInt(0, 59)));
    return {
      id: U.uid('ph'),
      album,
      name: name.text || name.title || String(name),
      note,
      at,
      art: U.hash(name.text || name.title || name + ':' + at) % 997,
      ref: '',
      src: (name && typeof name === 'object' && name.src) || '',
      rare: 0,
      like: Math.random() < 0.14 ? 1 : 0,
      hidden: album === '隐藏' ? 1 : 0
    };
  }

  function takeSearch(cat, days) {
    const item = take('search.' + cat);
    if (!item) return null;
    return {
      id: U.uid('se'),
      cat,
      q: item.text || item.title || '',
      note: SEARCH_NOTES[Math.floor(Math.random() * SEARCH_NOTES.length)],
      at: pastTs(atAgo(days == null ? U.randInt(0, 6) : days, U.randInt(8, 23), U.randInt(0, 59))),
      rare: 0,
      src: ''
    };
  }

  /* 通话记录不在这里编：TA 手机里的「通话」只读桌面「通话」打过的那些
     （apps/calls.js 读时用 homeCalls() 合并，不落 phone 数据）。 */

  /* ---------------- 通知 ---------------- */
  function addNotif(app, title, text, at) {
    D.notifications.unshift({ app, title, text, at: at || Date.now() });
    if (D.notifications.length > Y.config.cap.notifications) D.notifications.length = Y.config.cap.notifications;
  }

  function seedNotifications() {
    const fresh = [];
    if (D.photos.length) {
      const p = D.photos[D.photos.length - 1];
      fresh.push({ app: 'album', title: '相册', text: '拍下了「' + (p.name || '一张照片') + '」', at: p.at });
    }
    if (D.search.length) {
      const s = D.search[D.search.length - 1];
      fresh.push({ app: 'browser', title: '浏览器', text: '搜索了「' + s.q + '」', at: s.at });
    }
    if (D.calls.length) {
      const c = D.calls[0];
      fresh.push({ app: 'calls', title: '电话', text: (c.type === 'missed' ? '错过' : '和 ') + c.name + (c.type === 'missed' ? ' 的电话' : ' 通话 ' + Math.max(1, Math.round(c.sec / 60)) + ' 分钟'), at: c.at });
    }
    fresh.sort((a, b) => b.at - a.at).slice(0, 3).forEach((n) => addNotif(n.app, n.title, n.text, n.at));
    D.notifications.sort((a, b) => b.at - a.at);
  }

  /* ---------------- 未发送的草稿 ----------------
     梦角打了又删掉的话，按聊天 / 短信 / 动态 / 通话分开存。 */
  const DRAFT_CATS = {
    chat: [
      ['想对你说', 'unsent.想对你说', '其实我挺想你的，就是没说。'],
      ['没来得及发', 'unsent.没来得及发', '刚才想问你吃饭没有。'],
      ['编辑中', 'unsent.编辑中', '你今天…']
    ],
    sms: [
      ['想回没回', 'unsent.没来得及发', '刚看到你的消息，回得有点晚。'],
      ['打了一半', 'unsent.编辑中', '那个，我想问…'],
      ['删掉了', 'unsent.想对你说', '算了，等见面再说吧。']
    ],
    moments: [
      ['写了又删', 'moments.日常', '今天有点想把这些写下来。'],
      ['想发没发', 'moments.特别', '有些话还是留在这里吧。'],
      ['只写给自己', 'moments.休息', '今天其实有一点想你。']
    ],
    calls: [
      ['没说完的话', 'unsent.想对你说', '其实刚刚想说，别太累了。'],
      ['挂了才想起', 'unsent.没来得及发', '挂了电话才想起要问你。'],
      ['没敢说出口', 'unsent.想对你说', '刚才那句话，我咽回去了。']
    ]
  };

  /* 草稿从聊天字卡库抽取：主字卡（含自行添加）、回复分类、颜文字/emoji、未发送 */
  const DRAFT_CARD_PATHS = [
    'import.主字卡',
    'import.颜文字',
    'import.emoji',
    'import.拍一拍',
    'reply.晚安', 'reply.工作', 'reply.累了', 'reply.想你', 'reply.天气',
    'reply.吃饭', 'reply.照片', 'reply.难过', 'reply.疑问', 'reply.闲聊', 'reply.通用',
    'unsent.想对你说', 'unsent.没来得及发', 'unsent.编辑中'
  ];
  function draftPool() {
    const out = [];
    DRAFT_CARD_PATHS.forEach((path) => {
      try {
        M.pool(D.id, path).forEach((x) => {
          const t = String((x && (x.text || x.title)) || '').replace(/\s+/g, ' ').trim();
          if (t) out.push(t.slice(0, 120));
        });
      } catch (e) {}
    });
    return out;
  }

  function makeDraft(app, days) {
    const list = DRAFT_CATS[app] || DRAFT_CATS.chat;
    const item = list[U.randInt(0, list.length - 1)];
    let text = '';
    const pool = draftPool();
    if (pool.length) text = pool[U.randInt(0, pool.length - 1)];
    if (!text) {
      const it = take(item[1]);
      text = (it && (it.text || it.title)) || item[2];
    }
    return {
      id: U.uid('wh'),
      app,
      cat: item[0],
      text: String(text || '').slice(0, 120),
      at: pastTs(atAgo(days == null ? U.randInt(0, 4) : days, U.randInt(14, 23), U.randInt(0, 59)))
    };
  }

  function seedDrafts() {
    D.whispers = [];
    ['chat', 'chat', 'sms', 'sms', 'moments', 'moments', 'calls'].forEach((app) => {
      D.whispers.push(makeDraft(app, U.randInt(0, 5)));
    });
    D.whispers.sort((a, b) => b.at - a.at);
  }

  /* ---------------- 初始铺底 ---------------- */
  function seed(profile) {
    const now = Date.now();
    D = {
      v: 2,
      id: profile.id,
      createdAt: now,
      lastGenDay: U.todayKey(),
      lastOpen: now,
      battery: U.randInt(20, 96),
      signal: U.randInt(1, 4),
      statusDay: U.todayKey(),
      wall: 1,
      theme: 'light',
      phoneName: profile.name + '的手机',
      model: 'YANIO P1',
      peeks: 0,
      caught: { day: '', n: 0, at: 0 },
      guardUntil: 0,
      apply: { day: '', n: 0, failUntil: 0, lastAt: 0, lastResult: '' },
      photos: [],
      search: [],
      calls: [],
      whispers: [],
      notifications: [],
      dailyLog: { day: U.todayKey(), counts: {} },
      used: {},
      flags: { discover: {}, caughtNotice: '' },
      unlockedOnce: false,
      draftVer: 2,
      callsSeedVer: 2,
      seedVer: 2,
      favorites: [],
      boxFavs: {}
    };

    /* 不再预铺历史内容：相册 / 搜索 / 草稿 / 通知都从空白开始，
       之后只来自真实操作与后续日期的随机生成；也不自动替联系人收藏聊天 */
    D.dailyLog = { day: U.todayKey(), counts: dailyCounts() };
    return D;
  }

  /* ---------------- 每日刷新 ---------------- */
  function dailyCounts() {
    const t = U.todayKey();
    const count = (arr) => arr.filter((x) => U.dayKey(x.at) === t).length;
    return {
      photos: count(D.photos),
      search: count(D.search),
      calls: count(D.calls)
    };
  }

  function randBetween(range) {
    return U.randInt(range[0], range[1]);
  }

  function dailyRefresh() {
    const today = U.todayKey();
    if (D.lastGenDay === today) return false;
    const cfg = Y.config.refresh;
    const fresh = [];
    const genAt = Date.now();

    const nPhotos = randBetween(cfg.photos);
    for (let i = 0; i < nPhotos; i++) {
      const alb = ['日常', '风景', '食物', '有趣的东西'][U.randInt(0, 3)];
      const ph = takePhoto(alb, 0);
      ph.at = someTodayMin();
      ph.genAt = genAt;
      D.photos.push(ph);
      fresh.push({ app: 'album', title: '相册', text: '拍下了「' + ph.name + '」', at: ph.at });
    }

    const nSearch = randBetween(cfg.search);
    for (let i = 0; i < nSearch; i++) {
      const cat = U.pick(['日常', '兴趣', '好奇', '生活', '关于你']);
      const s = takeSearch(cat, 0);
      if (s) {
        s.at = someTodayMin();
        s.genAt = genAt;
        D.search.push(s);
        fresh.push({ app: 'browser', title: '浏览器', text: '搜索了「' + s.q + '」', at: s.at });
      }
    }

    if (Math.random() < 0.34) {
      const w = makeDraft(U.pick(['chat', 'sms', 'moments', 'calls']), 0);
      w.genAt = genAt;
      D.whispers.push(w);
      D.whispers.sort((a, b) => b.at - a.at);
      cap(D.whispers, 32);
    }

    D.photos.sort((a, b) => a.at - b.at); cap(D.photos, Y.config.cap.photos);
    D.search.sort((a, b) => a.at - b.at); cap(D.search, Y.config.cap.search);
    D.calls.sort((a, b) => b.at - a.at); cap(D.calls, Y.config.cap.calls);

    fresh.sort((a, b) => b.at - a.at).slice(0, 3).forEach((n) => addNotif(n.app, n.title, n.text, n.at));
    D.lastGenDay = today;
    if (D.battery < 18) D.battery = U.randInt(78, 100);
    else D.battery = U.clamp(D.battery - U.randInt(0, 3), 12, 100);
    D.signal = U.randInt(1, 4);
    D.statusDay = today;
    D.dailyLog = { day: today, counts: dailyCounts() };
    save();
    return true;
  }

  /* ---------------- 彩蛋 ---------------- */
  function maybeDiscover(app) {
    const today = U.todayKey();
    const key = today + ':' + app;
    if (D.flags.discover[key]) return null;
    D.flags.discover[key] = 1;
    if (Math.random() > Y.config.discoverChance) { save(); return null; }
    const now = Date.now();
    const at = now - U.randInt(30, 600) * 60000;
    let toast = '';
    if (app === 'album') {
      const r = RARE_PHOTOS[U.randInt(0, RARE_PHOTOS.length - 1)];
      D.photos.push({ id: U.uid('ph'), album: r.album, name: r.name, note: r.note, at, genAt: now, art: U.hash(r.name) % 997, ref: '', rare: 1, hidden: 1 });
      toast = '在相册最下面发现一张旧照片';
    } else if (app === 'browser') {
      const r = RARE_SEARCH[U.randInt(0, RARE_SEARCH.length - 1)];
      D.search.push({ id: U.uid('se'), cat: r.cat, q: r.q, note: '看了很久', at, genAt: now, rare: 1, src: '' });
      toast = '搜索记录里有一条被反复打开过';
    }
    if (toast) {
      addNotif(app === 'album' ? 'album' : 'browser', '发现', toast, at);
      save();
    }
    return toast || null;
  }

  /* 电量和信号按天稳定：同一天里反复打开手机不会每次重掷，隔天由 dailyRefresh 衰减 / 重抽 */
  function rollStatus() {
    if (!D) return;
    const today = U.todayKey();
    let changed = false;
    if (typeof D.battery !== 'number') { D.battery = U.randInt(20, 96); changed = true; }
    if (!(D.signal >= 1 && D.signal <= 4)) { D.signal = U.randInt(1, 4); changed = true; }
    if (D.statusDay !== today) { D.statusDay = today; changed = true; }
    if (changed) save();
  }

  function onUnlock(opts) {
    opts = opts || {};
    const source = opts.source === 'apply' ? 'apply' : 'sneak';
    const today = U.todayKey();
    const now = Date.now();
    D.peeks++;
    D.lastOpen = now;
    D.unlockedOnce = true;
    D.battery = U.clamp(D.battery - (Math.random() < 0.25 ? 1 : 0), 10, 100);
    const pc = Y.config.peek;
    let caught = false;
    /* 申请看手机是 TA 同意的，不算偷看；只有偷偷解锁才掷被察觉 */
    if (source !== 'apply' && pc.enabled && D.peeks >= pc.requirePeeks && D.caught.day !== today && D.flags.caughtNotice !== today) {
      const caughtToday = D.caught.day === today ? D.caught.n : 0;
      const chance = Math.min(pc.maxChance, pc.baseChance + caughtToday * pc.perCatch + Math.min(0.15, D.peeks * pc.perPeek));
      if (Math.random() < chance) {
        caught = true;
        D.caught = { day: today, n: caughtToday + 1, at: now };
        D.flags.caughtNotice = today;
        /* 被察觉反馈：换锁屏（一段时间内只能申请）、桌面聊天里 TA 发来一句质问、浏览器 / 备忘录 / 锁屏留下痕迹 */
        D.guardUntil = now + GUARD_MS;
        D.search.push({
          id: U.uid('se'), cat: '好奇', q: '怎么知道手机有没有被人看过',
          note: '翻了两页就关了', at: now, genAt: now, rare: 0, src: 'caught'
        });
        cap(D.search, Y.config.cap.search);
        addNotif('browser', '锁屏记录', '有人在你不在的时候解锁过这台手机', now);
        D.whispers.push({
          id: U.uid('wh'), app: 'chat', cat: '差点被发现',
          text: '刚才好像有人动了我的手机…', at: now
        });
        cap(D.whispers, 32);
        pushTaChat(pickLine(CAUGHT_LINES));
      }
    }
    save();
    return { caught, source, guardUntil: Number(D.guardUntil) || 0 };
  }

  /* 申请看手机状态：是否处于被察觉后的「只能申请」窗口、冷却剩余、本次同意概率 */
  P.applyStatus = function () {
    const now = Date.now();
    const apply = (D && D.apply) || {};
    const guardUntil = Number(D && D.guardUntil) || 0;
    return {
      guard: guardUntil > now,
      guardLeft: Math.max(0, guardUntil - now),
      cooldownLeft: Math.max(0, (Number(apply.failUntil) || 0) - now),
      chance: applyChance()
    };
  };

  /* 申请看手机：成功清掉 guard（TA 递给你），失败给拒绝理由 + 60 秒冷却 */
  P.tryApply = function () {
    if (!D) return { ok: false, line: '' };
    const now = Date.now();
    const prev = (D.apply && typeof D.apply === 'object') ? D.apply : {};
    const left = Math.max(0, (Number(prev.failUntil) || 0) - now);
    if (left > 0) return { ok: false, cooldown: true, cooldownLeft: left, line: '' };
    const today = U.todayKey();
    const chance = applyChance();
    const ok = Math.random() < chance;
    const apply = {
      day: prev.day === today ? prev.day : today,
      n: (prev.day === today ? Number(prev.n) || 0 : 0) + 1,
      failUntil: 0, lastAt: now, lastResult: ok ? 'ok' : 'no'
    };
    D.apply = apply;
    if (ok) {
      D.guardUntil = 0;
      save();
      return { ok: true, line: pickLine(GRANT_LINES), chance: chance };
    }
    apply.failUntil = now + APPLY_COOLDOWN_MS;
    const caughtToday = D.caught && D.caught.day === today ? Number(D.caught.n) || 0 : 0;
    const line = caughtToday > 0 ? pickLine(REJECT_CAUGHT_LINES) : ((Number(D.peeks) || 0) > 12 ? pickLine(REJECT_MANY_LINES) : pickLine(REJECT_LINES));
    save();
    return { ok: false, line: line, cooldownLeft: APPLY_COOLDOWN_MS, chance: chance };
  };

  /* ---------------- 收藏 ----------------
     TA 收藏的星标统一记在聊天消息的 taFav 上，
     聊天页、桌面收藏、TA 手机里的收藏都读这一份。 */
  function isFavorite(msgId) {
    const m = Y.chat.messages().find((x) => x.id === msgId);
    return !!(m && m.taFav);
  }

  function toggleFavorite(msgId) {
    const on = !isFavorite(msgId);
    Y.chat.setTaFav(msgId, on, undefined, 'me');
    save();
    return on;
  }

  function favoriteMessages() {
    try { Y.chat.reload(); } catch (e) {}
    return Y.chat.messages()
      .filter((m) => m.taFav)
      .map((m) => ({ fav: { msgId: m.id, at: m.taFav === true ? m.at : (m.taFav || m.at) }, msg: m }))
      .sort((a, b) => b.fav.at - a.fav.at);
  }

  function summary() {
    const counts = dailyCounts();
    return {
      counts,
      peeks: D.peeks,
      caught: D.caught.n,
      lastGenDay: D.lastGenDay,
      battery: D.battery
    };
  }

  /* ---------------- 存取 ---------------- */
  function save() {
    if (!D) return false;
    /* 手机数据永远写回当前加载的联系人，避免旧档缺/错 id 时覆盖到别的联系人 */
    const want = String((curProfile && curProfile.id) || D.id || 'ta');
    if (D.id !== want) D.id = want;
    return S.savePhone(want, D) !== false;
  }
  function chatIsPhone(profile) {
    try {
      const p = profile || curProfile || (Y.chat && Y.chat.profile ? Y.chat.profile() : null);
      const doc = Y.chat && Y.chat.profile ? Y.chat.profile() : null;
      if (!p || !doc) return false;
      return String(doc.id || '') === String(p.id || '');
    } catch (e) { return false; }
  }

  function parseDur(txt) {
    let sec = 0;
    const m = /(\d+)\s*分/.exec(String(txt || ''));
    const s = /(\d+)\s*秒/.exec(String(txt || ''));
    if (m) sec += Number(m[1]) * 60;
    if (s) sec += Number(s[1]);
    return sec;
  }

  P.ensure = function (profile) {
    curProfile = profile;
    if (D && D.id === profile.id) {
      if (D.lastGenDay !== U.todayKey()) dailyRefresh();
      return D;
    }
    const raw = S.phone(profile.id);
    if (!raw || !raw.v) {
      D = seed(profile);
      save();
    } else {
      D = raw;
      if (String(D.id || '') !== String(profile.id || '')) D.id = profile.id;
      if (!D.flags) D.flags = { discover: {}, caughtNotice: '' };
      if (!D.flags.discover) D.flags.discover = {};
      /* 旧版把 TA 收藏存成 msgId 列表，迁到消息的 taFav 上；只在聊天属于这位联系人时迁移 */
      if (Array.isArray(D.favorites) && D.favorites.length) {
        if (chatIsPhone(profile)) {
          const msgs = Y.chat.messages();
          D.favorites.forEach((f) => {
            const m = f && f.msgId ? msgs.find((x) => x.id === f.msgId) : null;
            if (m && !m.taFav) m.taFav = f.at || Date.now();
          });
          Y.chat.save();
        }
        D.favorites = [];
        save();
      }
      if (!D.favorites) D.favorites = [];
      if (!D.boxFavs || typeof D.boxFavs !== 'object' || Array.isArray(D.boxFavs)) D.boxFavs = {};
      if (!D.dailyLog) D.dailyLog = { day: '', counts: {} };
      ['photos', 'search', 'calls', 'whispers', 'notifications'].forEach((k) => {
        if (!Array.isArray(D[k])) D[k] = [];
      });
      /* 旧版通知里有备忘录 / 日历 / 文件这些已经移掉的应用，直接清掉 */
      const apps = { chat: 1, sms: 1, moments: 1, calls: 1, album: 1, camera: 1, browser: 1, weather: 1, favs: 1, health: 1 };
      D.notifications = D.notifications.filter((n) => n && n.app && apps[n.app]);
      /* 旧通话只有「3 分 12 秒」这种字符串，补成秒数 */
      D.calls.forEach((c) => {
        if (!c || typeof c !== 'object') return;
        if (!c.id) c.id = U.uid('cl');
        if (c.sec == null) c.sec = c.type === 'missed' ? 0 : parseDur(c.dur);
        if (!c.name) c.name = meName(profile);
      });
      /* 旧版在 TA 手机里编造「和用户通话」的记录（首次 7 条 + 每天随机再补一条），
         用户明明没打过也会看到；一次性清掉。真实通话来自桌面「通话」，
         由 homeCalls() 在读数时合并，不存这里。 */
      if (D.callsSeedVer !== 2) {
        D.calls = [];
        /* 连同「错过 X 的电话」一类由编造记录带出来的通知一起清掉 */
        D.notifications = (D.notifications || []).filter((n) => n && n.app !== 'calls');
        D.callsSeedVer = 2;
        save();
      }
      if (!D.used) D.used = {};
      /* 旧版首次查看手机会预生成过去几天的相册 / 搜索 / 草稿 / 通知：一次性清掉早于手机创建时间的记录 */
      if (D.seedVer !== 2) {
        const born = Number(D.createdAt) || 0;
        if (born) {
          const keepAfterBorn = (x) => !x || !(Number(x.at) < born);
          D.photos = D.photos.filter(keepAfterBorn);
          D.search = D.search.filter(keepAfterBorn);
          D.whispers = D.whispers.filter(keepAfterBorn);
          D.notifications = D.notifications.filter(keepAfterBorn);
        }
        D.seedVer = 2;
        save();
      }
      /* 旧草稿没有 app 字段，默认算聊天；草稿版本 2 改为真的从聊天字卡库抽取（不再为空自动补一批） */
      D.whispers.forEach((w) => { if (w && !w.app) w.app = 'chat'; });
      if (D.draftVer !== 2) {
        seedDrafts();
        D.draftVer = 2;
        save();
      }
      D.whispers.sort((a, b) => (b.at || 0) - (a.at || 0));
      if (typeof D.battery !== 'number') D.battery = U.randInt(20, 96);
      if (!(D.signal >= 1 && D.signal <= 4)) D.signal = U.randInt(1, 4);
      if (!D.apply || typeof D.apply !== 'object' || Array.isArray(D.apply)) D.apply = {};
      D.apply = Object.assign({ day: '', n: 0, failUntil: 0, lastAt: 0, lastResult: '' }, D.apply);
      D.apply.n = Number(D.apply.n) || 0;
      D.apply.failUntil = Number(D.apply.failUntil) || 0;
      D.apply.lastAt = Number(D.apply.lastAt) || 0;
      if (!isFinite(Number(D.guardUntil))) D.guardUntil = 0;
      if (!Number(D.lastOpen)) D.lastOpen = Number(D.createdAt) || Date.now();
      if (!D.statusDay) D.statusDay = U.todayKey();
      dailyRefresh();
    }
    return D;
  };

  /* 用梦角的手机发消息被抓包：加通知 + 一条草稿 */
  P.catchUsingPhone = function (text) {
    if (!D) return false;
    const today = U.todayKey();
    const n = D.caught.day === today ? D.caught.n : 0;
    const now = Date.now();
    D.caught = { day: today, n: n + 1, at: now };
    D.guardUntil = Math.max(Number(D.guardUntil) || 0, now + GUARD_MS);
    addNotif('chat', '锁屏记录', text || '有人用你的手机发了消息', now);
    D.whispers.push({
      id: U.uid('wh'), app: 'chat', cat: '差点被发现',
      text: '刚才好像有人动了我的手机…', at: now
    });
    cap(D.whispers, 32);
    save();
    return true;
  };

  P.get = function () { return D; };
  P.save = save;
  P.reload = function (profile) {
    D = null;
    return P.ensure(profile || curProfile || Y.chat.profile());
  };
  P.onUnlock = onUnlock;
  P.rollStatus = rollStatus;
  P.maybeDiscover = maybeDiscover;
  P.isFavorite = isFavorite;
  P.toggleFavorite = toggleFavorite;
  P.favoriteMessages = favoriteMessages;
  P.drafts = function (app) {
    return (D.whispers || []).filter((w) => w && (!w.app || w.app === app)).sort((a, b) => (b.at || 0) - (a.at || 0));
  };
  P.summary = summary;
  P.dailyCounts = dailyCounts;
  P.rare = { search: RARE_SEARCH, photos: RARE_PHOTOS };

  /* 测试用：把最后一次生成日期往前推，刷新页面即可看到每日新增 */
  P.debugShiftDay = function (n) {
    if (!D) return;
    D.lastGenDay = U.dayKey(Date.now() - (n || 1) * 86400000);
    save();
    dailyRefresh();
  };

  Y.phoneData = P;
})();
