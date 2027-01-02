/* yanio · 桌面第四页：飞行棋
   大厅 → 开房间 → 拉通讯录联系人（对方同意 / 婉拒 / 随机路人补位）→ 对局。
   4 位玩家（你 = 红方 + 3 位联系人或随机路人），各 4 架飞机；
   掷出 6 起飞；落点撞回对手 / 掷出 6 / 到家可再摇一次；4 架全到家获胜。
   棋盘 14×14：外圈 52 格，四角机场，四条归航道 + 中心终点。
   房间 / 对局 / 战绩写 yanio.flychess.v1；纯前端 classic script，不引依赖。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const R = window.FlyChessCore;
  if (!R) throw new Error('FlyChessCore 未加载');
  const RAND = window.YanioMini || {};
  const Y = window.Y || {};
  const S = Y.store || {};
  const esc = H.esc || function (s) { return String(s == null ? '' : s); };
  const KEY = 'yanio.flychess.v1';
  const ROOM_SEATS = 3;
  const DICE_FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const AI_NAMES = ['小满', '阿澈', '知夏', '北北', '南枝', '阿遥', '栗子', '十一'];
  const ACCEPT_LINES = ['好呀，带我一起飞。', '行，正好想玩一局。', '收到，给我留个靠窗位～', '可以，别把我撞回机场哦。'];
  const REJECT_LINES = ['今天有点忙，下次吧。', '我先看看你们玩，改天来。', '手头还有事，不坐啦～'];
  const PLANE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';
  const PERSON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.2"/><path d="M5.6 20c.8-3.9 3.3-5.9 6.4-5.9s5.6 2 6.4 5.9"/></svg>';

  const HANGAR = {
    yellow: [[2.3, 2.3], [3.7, 2.3], [2.3, 3.7], [3.7, 3.7]],
    blue: [[10.3, 2.3], [11.7, 2.3], [10.3, 3.7], [11.7, 3.7]],
    red: [[2.3, 10.3], [3.7, 10.3], [2.3, 11.7], [3.7, 11.7]],
    green: [[10.3, 10.3], [11.7, 10.3], [10.3, 11.7], [11.7, 11.7]]
  };

  let DB = null;
  let appRoot = null;
  let timers = [];
  let gen = 0;
  let inviteTimer = null;
  let inviteSeq = 0;
  let lastViewKey = '';
  let lockWatch = null;
  const ui = {
    busy: false, rolling: false, spin: 0, lastMove: null, aiPending: false,
    inviteOpen: false, inviteSel: {}, rulesOpen: false, confirm: '',
    lockHeld: false, readonly: false, releaseLock: null, modalSig: '', chromeSig: ''
  };

  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function genCode() { return String(100000 + Math.floor(Math.random() * 900000)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateLabel(ts) {
    const d = new Date(Number(ts) || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function later(fn, ms) {
    const g = gen;
    const id = setTimeout(function () {
      if (g !== gen) return;
      try { fn(); } catch (e) { /* keep UI alive */ }
    }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach(function (id) { clearTimeout(id); });
    timers = [];
    gen++;
  }
  function clearInviteTimer() {
    inviteSeq++;
    if (inviteTimer) { clearTimeout(inviteTimer); inviteTimer = null; }
  }
  function toast(msg) {
    try { if (window.YanioGamePrefs && window.YanioGamePrefs.say) window.YanioGamePrefs.say(msg); } catch (e) {}
    if (!isActive()) return;
    try { if (typeof H.toast === 'function') H.toast(msg, 2200); } catch (e) {}
  }
  function ensureRand(g) {
    if (!g) return null;
    if (!g.rand && RAND.randomEnsure) g.rand = RAND.randomEnsure('flychess');
    return g.rand || null;
  }
  function randMode(g) { const r = ensureRand(g); return r ? r.modeId : ''; }
  function randSwap(player, g) {
    if (!g || !RAND.randomMaybe) return false;
    const pl = g.players && g.players[player];
    if (!pl || !pl.contactId) return false;
    const holder = { rand: ensureRand(g) };
    const next = RAND.randomMaybe('flychess', holder, { p: 0.24, minGap: 6000 });
    if (!next) return false;
    g.rand = holder.rand;
    const nm = R.playerName(g, player);
    const txt = nm + ' 触发随机更换：' + RAND.randomSummary(next);
    if (!Array.isArray(g.log)) g.log = [];
    g.log.push({ at: Date.now(), text: txt });
    if (g.log.length > 40) g.log = g.log.slice(-40);
    toast(txt);
    return true;
  }
  function isActive() {
    return !!(H.current === 'flychess' && appRoot && document.contains(appRoot) && H.panel && !H.panel.hidden);
  }
  function tryLock(cb) {
    const has = !!(typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function');
    if (ui.lockHeld) { if (cb) cb(true); return; }
    if (!has) { ui.lockHeld = true; ui.readonly = false; if (cb) cb(true); return; }
    try {
      navigator.locks.request('yanio-flychess-active', { ifAvailable: true }, function (lock) {
        if (!lock) {
          ui.lockHeld = false; ui.readonly = true;
          if (cb) cb(false);
          return;
        }
        if (!isActive()) { ui.lockHeld = false; ui.readonly = false; return; }
        ui.lockHeld = true; ui.readonly = false;
        if (appRoot) render();
        if (cb) cb(true);
        return new Promise(function (resolve) {
          ui.releaseLock = function () {
            ui.lockHeld = false; ui.readonly = false; ui.releaseLock = null; resolve();
          };
        });
      }).catch(function () { ui.lockHeld = true; ui.readonly = false; if (cb) cb(true); });
    } catch (e) { ui.lockHeld = true; ui.readonly = false; if (cb) cb(true); }
  }
  function dropLock() {
    if (ui.releaseLock) { const fn = ui.releaseLock; try { fn(); } catch (e) {} }
    ui.lockHeld = false; ui.readonly = false;
  }
  function startLockWatch() {
    if (lockWatch) return;
    lockWatch = setInterval(function () {
      if (!appRoot) return;
      if (ui.lockHeld && !isActive()) {
        clearTimers(); clearInviteTimer();
        ui.busy = false; ui.aiPending = false;
        dropLock();
        return;
      }
      if (ui.readonly && isActive()) {
        tryLock(function (ok) { if (ok && isActive()) render(); });
      }
    }, 1000);
  }
  function stopLockWatch() {
    if (lockWatch) { clearInterval(lockWatch); lockWatch = null; }
  }
  function settleIfNeeded() {
    const d = load();
    const g = d.room && d.room.game;
    if (!g || !g.over || g.settled) return false;
    settle(d, g);
    save();
    return true;
  }

  /* ---------------- 存储 ---------------- */
  const GP = window.YanioGamePrefs || null;
  const SPEEDS = (GP && GP.SPEEDS) || { slow: { label: '慢', mul: 1.7 }, normal: { label: '正常', mul: 1 }, fast: { label: '快', mul: 0.45 } };
  function normSpeed(id, legacyFast) {
    if (GP) return GP.getSpeed(id, legacyFast);
    if (SPEEDS[id]) return id;
    if (legacyFast != null) return legacyFast ? 'fast' : 'slow';
    return 'slow';
  }
  function speedMul() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    let m = GP ? GP.speedMul(sp) : SPEEDS[sp].mul;
    try { if (randMode(currentGame()) === 'fast') m = Math.min(m, 0.45); } catch (e) {}
    return m;
  }
  function speedCls() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    return ' fc-speed-' + sp;
  }
  function refreshSpeedUi() {
    if (!DB) return;
    const sp = SPEEDS[DB.speed] ? DB.speed : 'slow';
    const lbl = SPEEDS[sp].label;
    const scope = appRoot || document;
    if (scope && scope.querySelectorAll) {
      const nodes = scope.querySelectorAll('.fc-lobby,.fc-room,.fc-game');
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].classList.remove('fc-speed-slow', 'fc-speed-normal', 'fc-speed-fast');
        nodes[i].classList.add('fc-speed-' + sp);
      }
    }
    const labels = document.querySelectorAll('[data-fc-speed-label]');
    for (let i = 0; i < labels.length; i++) labels[i].textContent = lbl;
    if (GP && GP.syncSeg) GP.syncSeg('data-fc-speed-opt', sp, scope);
    const btns = document.querySelectorAll('[data-fc-speed-cycle]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      b.classList.toggle('on', sp === 'fast');
      b.setAttribute('aria-label', '切换游戏速度，当前' + lbl);
      b.title = '游戏速度：' + lbl + '（点击切换慢 / 正常 / 快）';
    }
  }
  window.addEventListener('yanio-board-speed', function (e) {
    const sp = e && e.detail && SPEEDS[e.detail.speed] ? e.detail.speed : '';
    if (!sp || !DB) return;
    DB.speed = sp;
    DB.fast = sp === 'fast';
    if (isActive()) { save(); refreshSpeedUi(); }
  });
  function defaultData() {
    return {
      v: 2,
      sound: true,
      music: true,
      vol: 70,
      diff: 'easy',
      speed: 'slow',
      fast: false,
      skin: 'classic',
      stats: { games: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0 },
      history: [],
      room: null
    };
  }
  function normSeat(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.kind === 'ai') return { kind: 'ai', name: String(s.name || '随机路人').slice(0, 20) };
    if (s.kind === 'contact' && s.contactId) {
      const st = ['pending', 'accepted', 'rejected'].indexOf(s.state) >= 0 ? s.state : 'pending';
      return {
        kind: 'contact', contactId: String(s.contactId), name: String(s.name || '联系人').slice(0, 24),
        state: st, due: Number(s.due) || 0, invitedAt: Number(s.invitedAt) || Date.now()
      };
    }
    return null;
  }
  function normHistory(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (x) { return x && typeof x === 'object'; }).slice(-20).map(function (x) {
      return {
        at: Number(x.at) || 0,
        code: String(x.code || '').slice(0, 8),
        winner: Math.max(-1, Math.min(3, Math.trunc(Number(x.winner) || 0))),
        winnerName: String(x.winnerName || '').slice(0, 16),
        diff: (R.DIFFS && R.DIFFS[x.diff]) ? x.diff : '',
        userWin: !!x.userWin
      };
    });
  }
  function normRoom(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const room = {
      code: String(raw.code || genCode()).replace(/[^0-9A-Za-z]/g, '').slice(0, 8) || genCode(),
      createdAt: Number(raw.createdAt) || Date.now(),
      seats: [null, null, null],
      log: Array.isArray(raw.log) ? raw.log.slice(-14).map(function (x) {
        if (x && typeof x === 'object') return { at: Number(x.at) || Date.now(), text: String(x.text || '') };
        return { at: Date.now(), text: String(x || '') };
      }).filter(function (x) { return !!x.text; }) : [],
      game: null
    };
    if (Array.isArray(raw.seats)) {
      for (let i = 0; i < ROOM_SEATS; i++) room.seats[i] = normSeat(raw.seats[i]);
    }
    if (raw.game) {
      const g = R.normalizeGame(raw.game, { now: Date.now() });
      if (g) room.game = g;
    }
    return room;
  }
  function norm(v) {
    const out = defaultData();
    if (!v || typeof v !== 'object') return out;
    out.sound = v.sound !== false;
    out.music = v.music !== false;
    out.vol = Math.max(0, Math.min(100, v.vol == null ? 70 : Number(v.vol) || 0));
    out.diff = (R.DIFFS && R.DIFFS[v.diff]) ? v.diff : 'easy';
    out.speed = normSpeed(v.speed, v.fast);
    out.fast = out.speed === 'fast';
    out.skin = ['classic', 'paper', 'night'].indexOf(v.skin) >= 0 ? v.skin : 'classic';
    const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
    out.stats = {
      games: Math.max(0, Math.trunc(Number(st.games) || 0)),
      wins: Math.max(0, Math.trunc(Number(st.wins) || 0)),
      losses: Math.max(0, Math.trunc(Number(st.losses) || 0)),
      streak: Math.max(0, Math.trunc(Number(st.streak) || 0)),
      bestStreak: Math.max(0, Math.trunc(Number(st.bestStreak) || 0)),
      byDiff: {}
    };
    if (st.byDiff && typeof st.byDiff === 'object') {
      ['easy', 'normal', 'hard'].forEach(function (id) {
        const b = st.byDiff[id];
        if (!b || typeof b !== 'object') return;
        out.stats.byDiff[id] = {
          games: Math.max(0, Math.trunc(Number(b.games) || 0)),
          wins: Math.max(0, Math.trunc(Number(b.wins) || 0)),
          losses: Math.max(0, Math.trunc(Number(b.losses) || 0)),
          streak: Math.max(0, Math.trunc(Number(b.streak) || 0)),
          bestStreak: Math.max(0, Math.trunc(Number(b.bestStreak) || 0))
        };
      });
    }
    out.history = normHistory(v.history);
    if (v.room) out.room = normRoom(v.room);
    else if (v.game) {
      /* 旧版只有根级 game：自动收进一个房间，继续这局 */
      const g = R.normalizeGame(v.game, { now: Date.now() });
      if (g) {
        const seats = [null, null, null];
        for (let i = 1; i < 4; i++) {
          seats[i - 1] = { kind: 'ai', name: String((g.players[i] && g.players[i].name) || ('路人' + i)).slice(0, 20) };
        }
        out.room = {
          code: genCode(), createdAt: Date.now(), seats: seats,
          log: [{ at: Date.now(), text: '旧对局已迁进房间，继续这局。' }],
          game: g
        };
      }
    }
    return out;
  }
  function load() {
    if (DB) return DB;
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) { DB = defaultData(); return DB; }
    try { DB = norm(JSON.parse(raw)); } catch (e) { DB = defaultData(); }
    return DB;
  }
  function save() {
    if (!DB) return false;
    let ok = false;
    try {
      if (typeof S.saveRaw === 'function') ok = S.saveRaw(KEY, DB) !== false;
      else { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; }
    } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; } catch (e2) { ok = false; }
    }
    return ok;
  }

  /* ---------------- 音效（WebAudio 合成，无外部文件） ---------------- */
  let AC = null, sfxTick = 0;
  function sysSound() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) return { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
      }
    } catch (e) {}
    return { on: true, vol: 65 };
  }
  function localVol() {
    return DB && DB.vol != null ? Math.max(0, Math.min(100, Number(DB.vol) || 0)) : 70;
  }
  function soundOn() {
    if (DB && DB.sound === false) return false;
    if (!(localVol() > 0)) return false;
    const sys = sysSound();
    return sys.on && sys.vol > 0;
  }
  function soundVol() {
    const sys = sysSound();
    if (!sys.on || !(sys.vol > 0) || !(localVol() > 0)) return 0;
    return Math.min(1.2, (sys.vol / 65) * (localVol() / 70));
  }
  function ac() {
    if (!soundOn()) return null;
    try {
      /* 优先复用全站共享的 AudioContext，不再自己新建一个把背景音乐顶停 */
      const sys = window.YanioSystem;
      if (sys && typeof sys.audioCtx === 'function') {
        const shared = sys.audioCtx();
        if (shared) { AC = shared; return shared; }
      }
      if (!AC) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        AC = new C();
      }
      if (AC.state === 'suspended') {
        try { const p = AC.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      return AC;
    } catch (e) { return null; }
  }
  function tone(freq, dur, opts) {
    opts = opts || {};
    if (!soundOn()) return;
    const ctx = AC || ac();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + (opts.at || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
      const peak = Math.max(0.001, (opts.vol == null ? 0.08 : opts.vol) * soundVol() * 2.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, opts) {
    opts = opts || {};
    if (!soundOn()) return;
    const ctx = AC || ac();
    if (!ctx) return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filter || 'lowpass';
      flt.frequency.value = opts.freq || 1500;
      const g = ctx.createGain();
      g.gain.value = Math.max(0.001, (opts.vol == null ? 0.08 : opts.vol) * soundVol() * 2.8);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(ctx.currentTime + (opts.at || 0));
    } catch (e) {}
  }
  function sfx(kind) {
    if (!isActive()) return;
    sfxTick++;
    if (!soundOn() || soundVol() <= 0) return;
    const ctx = ac();
    if (!ctx) return;
    switch (kind) {
      case 'click':
        tone(520, 0.05, { type: 'triangle', to: 430, vol: 0.03 });
        break;
      case 'open':
        tone(392, 0.1, { type: 'triangle', vol: 0.06 });
        tone(523, 0.14, { type: 'triangle', vol: 0.055, at: 0.07 });
        break;
      case 'invite':
        tone(620, 0.1, { vol: 0.06 });
        tone(820, 0.12, { vol: 0.055, at: 0.09 });
        break;
      case 'accept':
        tone(587, 0.11, { type: 'triangle', vol: 0.07 });
        tone(880, 0.16, { type: 'triangle', vol: 0.065, at: 0.1 });
        break;
      case 'reject':
        tone(330, 0.15, { to: 230, vol: 0.065 });
        break;
      case 'dice':
        for (let i = 0; i < 4; i++) noise(0.04, { filter: 'bandpass', freq: 1800 + i * 240, vol: 0.06 - i * 0.008, at: i * 0.045 });
        tone(260, 0.09, { type: 'triangle', to: 180, vol: 0.045, at: 0.2 });
        break;
      case 'launch':
        tone(440, 0.09, { type: 'triangle', to: 660, vol: 0.06 });
        tone(880, 0.12, { type: 'triangle', vol: 0.05, at: 0.07 });
        break;
      case 'capture':
        noise(0.12, { filter: 'bandpass', freq: 900, vol: 0.08 });
        tone(250, 0.16, { type: 'sawtooth', to: 160, vol: 0.05 });
        break;
      case 'home':
        [660, 880, 1100].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', vol: 0.06, at: i * 0.07 }); });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.2, { type: 'triangle', vol: 0.08, at: i * 0.11 }); });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.07, at: i * 0.12 }); });
        break;
      case 'pass':
        tone(300, 0.12, { type: 'sine', to: 240, vol: 0.055 });
        noise(0.05, { filter: 'bandpass', freq: 1500, vol: 0.04 });
        break;
      case 'item':
        [660, 990, 1320].forEach(function (f, i) { tone(f, 0.13, { type: 'triangle', vol: 0.055, at: i * 0.055 }); });
        noise(0.06, { filter: 'bandpass', freq: 2400, vol: 0.035, at: 0.01 });
        break;
    }
  }

  /* ---------------- 联系人 ---------------- */
  function contactList() {
    try { return (Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactName(id, fallback) {
    try {
      if (Y.contacts && Y.contacts.name) {
        const n = Y.contacts.name(id, 'chat');
        if (n) return n;
      }
    } catch (e) {}
    try {
      const c = (Y.contacts && Y.contacts.get) ? Y.contacts.get(id) : null;
      if (c && c.name) return c.name;
    } catch (e) {}
    return fallback || '联系人';
  }
  function contactAvatar(id) {
    try {
      const C = Y.contacts;
      const c = (C && C.get) ? C.get(id) : null;
      if (C && C.avatarSrc) {
        const u = C.avatarSrc(id);
        if (u) return u;
      } else if (c && c.avatar) return c.avatar;
    } catch (e) {}
    try {
      if (H.identity && typeof H.identity.avatar === 'function') {
        const a = H.identity.avatar('peer', 'sms', id);
        if (a) return a;
      }
    } catch (e) {}
    return '';
  }
  function myAvatar() {
    try {
      if (H.identity && typeof H.identity.avatar === 'function') {
        const a = H.identity.avatar('me', 'sms');
        if (a) return a;
      }
    } catch (e) {}
    try {
      const ID = Y.store && Y.store.identity;
      const v = (ID && typeof ID.get === 'function') ? ID.get('sms') : null;
      if (v && v.meAvatar) return v.meAvatar;
    } catch (e) {}
    return '';
  }
  function myName() {
    try {
      if (H.identity && typeof H.identity.name === 'function') {
        const n = H.identity.name('me', 'sms');
        if (n) return n;
      }
    } catch (e) {}
    return '我';
  }
  function avatarHtml(name, avatar, extra) {
    const cls = 'fc-ava' + (extra ? ' ' + extra : '') + (avatar ? ' has-img' : '');
    if (avatar) return '<span class="' + cls + '" style="background-image:url(\'' + esc(avatar) + '\')" role="img" aria-label="' + esc(name || '头像') + '"></span>';
    return '<span class="' + cls + '" aria-hidden="true">' + PERSON_SVG + '</span>';
  }
  function inviteDelay() { return Math.round(randInt(1200, 2500) * speedMul()); }

  /* ---------------- 聊天战报 ---------------- */
  function pushLineToChat(cid, line) {
    if (!cid || !line) return false;
    let ok = false;
    let docSaved = null;
    let keyUsed = '';
    try {
      const C = Y.contacts;
      if (C && C.chatDoc && C.saveChatDoc) {
        const doc = C.chatDoc(cid);
        if (doc) {
          if (!Array.isArray(doc.messages)) doc.messages = [];
          doc.messages.push({
            id: 'fc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            from: 'ta', kind: 'text', text: line, at: Date.now(), viaFlychess: 1
          });
          ok = C.saveChatDoc(cid, doc) !== false;
          docSaved = doc;
          keyUsed = (C.activeId && C.activeId() === cid) ? 'yanio.chat.v1' : ('yanio.chat.v1.archive.' + cid);
        }
      }
    } catch (e) { ok = false; }
    if (ok && docSaved) {
      try {
        const cf = document.getElementById('chat-frame');
        if (cf && cf.contentWindow) {
          cf.contentWindow.dispatchEvent(new StorageEvent('storage', { key: keyUsed, newValue: JSON.stringify(docSaved) }));
        }
      } catch (e) {}
    }
    return ok;
  }
  function gameContacts(g) {
    const seen = {};
    const out = [];
    (g && g.players || []).forEach(function (p) {
      if (!p || p.isUser || !p.contactId || seen[p.contactId]) return;
      seen[p.contactId] = 1;
      out.push({ id: p.contactId, name: contactName(p.contactId, p.name), player: p });
    });
    return out;
  }
  function sendResultToChat(silent) {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || !g.over) return false;
    const targets = gameContacts(g);
    if (!targets.length) {
      if (!silent) toast('房间里没有联系人，发不了聊天');
      return false;
    }
    const user = g.players[0];
    let okCount = 0;
    targets.forEach(function (c) {
      const cp = c.player;
      let winTxt;
      if (g.winner === 0) winTxt = '你赢了';
      else if (g.winner >= 0) {
        const wp = g.players[g.winner];
        winTxt = (wp && wp.contactId === c.id) ? '我赢了' : (((wp && wp.name) || '路人') + ' 赢了');
      } else winTxt = '对局结束';
      const line = '飞行棋战报 · 房间 #' + (r ? r.code : '') + ' · ' + winTxt +
        '。你到家 ' + (user ? user.finished : 0) + '/4，我到家的 ' + (cp ? cp.finished : 0) + '/4。下次再来一局～';
      if (pushLineToChat(c.id, line)) okCount++;
    });
    if (!silent) {
      if (okCount === 1) toast('已发到和' + targets[0].name + '的聊天');
      else if (okCount > 1) toast('已发到 ' + okCount + ' 位联系人的聊天');
      else toast('发送失败，稍后再试');
    }
    return okCount > 0;
  }

  /* ---------------- 房间 / 邀请 ---------------- */
  function room() { return load().room; }
  function pushRoomLog(r, text) {
    if (!r) return;
    if (!Array.isArray(r.log)) r.log = [];
    r.log.push({ at: Date.now(), text: String(text || '') });
    if (r.log.length > 14) r.log = r.log.slice(-14);
  }
  function roomLogText(x) { return String(x && x.text || x || ''); }
  function seatName(s) {
    if (!s) return '';
    if (s.kind === 'ai') return s.name || '随机路人';
    if (s.kind === 'contact') {
      const nm = contactName(s.contactId, s.name);
      if (nm) s.name = nm;
      return nm || '联系人';
    }
    return '';
  }
  function seatReady(s) { return !!(s && (s.kind === 'ai' || (s.kind === 'contact' && s.state === 'accepted'))); }
  function readyOpponents(r) { return r && r.seats ? r.seats.filter(seatReady) : []; }
  function playerCount(r) { return 1 + readyOpponents(r).length; }
  function emptySeatIndex(r) {
    if (!r) return -1;
    for (let i = 0; i < ROOM_SEATS; i++) {
      const s = r.seats[i];
      if (!s || (s.kind === 'contact' && s.state === 'rejected')) return i;
    }
    return -1;
  }
  function uniqueAiName(used) {
    let base = pick(AI_NAMES);
    let name = '路人·' + base;
    let n = 2;
    while (used[name]) { name = '路人·' + base + ' ' + n; n++; }
    used[name] = 1;
    return name;
  }
  function createRoom() {
    const d = load();
    d.room = { code: genCode(), createdAt: Date.now(), seats: [null, null, null], log: [], game: null };
    pushRoomLog(d.room, '房间已创建，拉通讯录联系人或叫随机路人就能开局。');
    resetGameUi();
    clearInviteTimer();
    save();
    return d.room;
  }
  function dissolveRoom() {
    const d = load();
    if (!d.room) return false;
    d.room = null;
    clearInviteTimer();
    save();
    return true;
  }
  function inviteContact(cid, opts) {
    opts = opts || {};
    const silent = !!opts.silent;
    const r = room();
    if (!r || !cid) return false;
    if (r.game) { if (!silent) toast('对局进行中，先结束本局再邀请'); return false; }
    const name = contactName(cid);
    for (let i = 0; i < ROOM_SEATS; i++) {
      const s = r.seats[i];
      if (s && s.kind === 'contact' && s.contactId === cid && (s.state === 'accepted' || s.state === 'pending')) {
        if (!silent) toast(name + (s.state === 'accepted' ? ' 已经在房间里了' : ' 正在等待回应'));
        return false;
      }
    }
    const slot = emptySeatIndex(r);
    if (slot < 0) { if (!silent) toast('房间已经坐满了（最多 4 人）'); return false; }
    const now = Date.now();
    r.seats[slot] = { kind: 'contact', contactId: String(cid), name: name, state: 'pending', invitedAt: now, due: now + inviteDelay() };
    pushRoomLog(r, '已向 ' + name + ' 发出邀请，等待回应…');
    save();
    if (!silent) { toast('已邀请 ' + name); sfx('invite'); }
    return true;
  }
  function inviteContacts(ids) {
    const r = room();
    if (!r) { toast('先开一个房间再邀请联系人。'); return; }
    if (r.game) { toast('对局进行中，先结束本局再邀请'); return; }
    const order = contactList().map(function (c) { return c.id; }).filter(function (id) { return ids && ids.indexOf(id) >= 0; });
    if (!order.length) { toast('先勾选要拉入的联系人'); return; }
    let ok = 0;
    order.forEach(function (id) { if (inviteContact(id, { silent: true })) ok++; });
    if (!ok) { toast('房间已经坐满了'); return; }
    if (order.length > ok) toast('房间最多 3 位对手，已拉入前 ' + ok + ' 位');
    else toast(ok > 1 ? '已拉入 ' + ok + ' 位联系人，等待回应…' : '已邀请 ' + contactName(order[0]));
    sfx('invite');
  }
  function reinviteSeat(idx) {
    const r = room();
    if (!r) return false;
    const s = r.seats[idx];
    if (!s || s.kind !== 'contact') return false;
    if (r.game) { toast('对局进行中，先结束本局再邀请'); return false; }
    const name = seatName(s);
    const now = Date.now();
    s.state = 'pending';
    s.invitedAt = now;
    s.due = now + inviteDelay();
    pushRoomLog(r, '再次邀请 ' + name + '，等待回应…');
    save();
    toast('已重新邀请 ' + name);
    sfx('invite');
    return true;
  }
  function addAiSeat() {
    const r = room();
    if (!r) { toast('先开一个房间再叫路人。'); return false; }
    if (r.game) { toast('对局进行中，先结束本局再补位'); return false; }
    const slot = emptySeatIndex(r);
    if (slot < 0) { toast('房间已经坐满了（最多 4 人）'); return false; }
    const used = {};
    used[myName()] = 1;
    r.seats.forEach(function (s) { if (s) used[seatName(s)] = 1; });
    const name = uniqueAiName(used);
    r.seats[slot] = { kind: 'ai', name: name };
    pushRoomLog(r, name + '（随机路人）坐进了 ' + (slot + 2) + ' 号位。');
    save();
    toast(name + ' 已补位');
    sfx('accept');
    return true;
  }
  function kickSeat(idx) {
    const r = room();
    if (!r || !r.seats[idx]) return false;
    if (r.game) { toast('对局进行中，先结束本局再换人'); return false; }
    const s = r.seats[idx];
    const name = seatName(s);
    r.seats[idx] = null;
    pushRoomLog(r, name + (s.kind === 'contact' && s.state === 'pending' ? ' 的邀请已取消。' : ' 离开了房间。'));
    save();
    return true;
  }
  function resolveSeat(rm, seat) {
    if (!rm || !seat || seat.kind !== 'contact' || seat.state !== 'pending') return false;
    const name = seatName(seat);
    if (Math.random() < 0.8) {
      seat.state = 'accepted';
      pushRoomLog(rm, name + ' 同意了邀请：' + pick(ACCEPT_LINES));
      toast(name + ' 同意加入房间');
      sfx('accept');
    } else {
      seat.state = 'rejected';
      pushRoomLog(rm, name + ' 拒绝了邀请：' + pick(REJECT_LINES));
      toast(name + ' 婉拒了邀请');
      sfx('reject');
    }
    return true;
  }
  function tickInvites() {
    const d = load();
    const r = d.room;
    if (!r || r.game) return false;
    let changed = false;
    const now = Date.now();
    for (let i = 0; i < ROOM_SEATS; i++) {
      const s = r.seats[i];
      if (!s || s.kind !== 'contact' || s.state !== 'pending') continue;
      if (!s.due) s.due = now + Math.round(1800 * speedMul());
      if (s.due <= now && resolveSeat(r, s)) changed = true;
    }
    return changed;
  }
  function scheduleInvites() {
    clearInviteTimer();
    if (!ui.lockHeld || ui.readonly) return;
    const my = inviteSeq;
    const d = load();
    const r = d.room;
    if (!r || r.game) return;
    let due = 0;
    for (let i = 0; i < ROOM_SEATS; i++) {
      const s = r.seats[i];
      if (s && s.kind === 'contact' && s.state === 'pending') {
        const t = Number(s.due) || 0;
        if (t && (!due || t < due)) due = t;
      }
    }
    if (!due) return;
    inviteTimer = setTimeout(function () {
      inviteTimer = null;
      if (my !== inviteSeq) return;
      if (tickInvites()) {
        save();
        render();
      } else {
        scheduleInvites();
      }
    }, Math.max(60, due - Date.now()));
  }

  /* ---------------- 对局 ---------------- */
  function currentGame() {
    const d = load();
    return (d.room && d.room.game) || null;
  }
  function startGame() {
    const d = load();
    const r = d.room;
    if (!r || (r.game && !r.game.over)) return false;
    if (r.game && r.game.over && !r.game.settled) settle(d, r.game);
    if (!readyOpponents(r).length) {
      toast('至少需要 1 位联系人同意，或叫随机路人补位');
      return false;
    }
    const meName = myName() || '我';
    const used = {};
    used[meName] = 1;
    const names = [meName];
    const contactIds = [''];
    r.seats.forEach(function (s, i) {
      if (!seatReady(s)) {
        const nm = uniqueAiName(used);
        r.seats[i] = { kind: 'ai', name: nm };
        pushRoomLog(r, nm + '（随机路人）坐进了 ' + (i + 2) + ' 号位。');
        s = r.seats[i];
      } else {
        used[seatName(s)] = 1;
      }
      names.push(seatName(s));
      contactIds.push(s.kind === 'contact' ? s.contactId : '');
    });
    r.game = R.createGame({ names: names, contactIds: contactIds, now: Date.now(), diff: R.normalizeDiff(d.diff) });
    if (RAND.randomRoll) r.game.rand = RAND.randomRoll('flychess', null);
    if (r.game.rand && r.game.rand.eventId === 'startBoost') {
      r.game.players.forEach(function (pl) { if (pl && pl.planes && pl.planes[0] === -1) pl.planes[0] = 0; });
      pushRoomLog(r, '随机事件「起步加速」：每位玩家各有一架飞机自动起飞。');
    }
    pushRoomLog(r, '新对局开始：你 + ' + r.seats.length + ' 位玩家，掷出 6 起飞。');
    resetGameUi();
    clearInviteTimer();
    save();
    sfx('open');
    return true;
  }
  function settle(d, g) {
    if (g.settled) return;
    g.settled = true;
    const r = d.room;
    const win = g.winner === 0;
    const st = d.stats;
    const gdiff = R.normalizeDiff(g.diff);
    if (!st.byDiff || typeof st.byDiff !== 'object') st.byDiff = {};
    const dst = st.byDiff[gdiff] || (st.byDiff[gdiff] = { games: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0 });
    st.games += 1;
    dst.games += 1;
    if (win) {
      st.wins += 1;
      st.streak = (st.streak || 0) + 1;
      if (st.streak > st.bestStreak) st.bestStreak = st.streak;
    } else {
      st.losses += 1;
      st.streak = 0;
    }
    if (win) {
      dst.wins += 1;
      dst.streak = (dst.streak || 0) + 1;
      if (dst.streak > dst.bestStreak) dst.bestStreak = dst.streak;
    } else {
      dst.losses += 1;
      dst.streak = 0;
    }
    if (RAND.recordOther) {
      const ach = [];
      if (win) ach.push({ id: 'win', label: '飞行棋首胜' });
      if (win && gdiff !== 'easy' && (st.streak || 0) >= 3) ach.push({ id: 'streak3', label: '三连胜' });
      const used = g.players && g.players[0] && g.players[0].items;
      if (used && used.shield === 0 && used.boost === 0 && used.intercept === 0) ach.push({ id: 'allitems', label: '道具全用上' });
      const rec = RAND.recordOther('flychess', win ? 100 : 0, { ach: ach });
      if (rec && rec.unlocked && rec.unlocked.length) try { toast('成就解锁：' + rec.unlocked.join('、')); } catch (e) {}
    }
    if (!Array.isArray(d.history)) d.history = [];
    d.history.push({
      at: Date.now(),
      code: r ? r.code : '',
      diff: gdiff,
      winner: g.winner,
      winnerName: R.playerName(g, g.winner),
      userWin: win
    });
    if (d.history.length > 20) d.history = d.history.slice(-20);
    if (r) {
      const wname = g.winner === 0 ? '你' : R.playerName(g, g.winner);
      pushRoomLog(r, '对局结束：' + wname + ' 的 4 架飞机全部到家，赢下这一局。');
    }
  }
  function applyMove(p, planeIdx) {
    if (ui.readonly) return false;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.turn !== p || !g.rolled) return false;
    const res = R.movePlane(g, planeIdx, { now: Date.now() });
    if (!res) return false;
    if (appRoot) {
      const oldMoved = appRoot.querySelectorAll('.fc-token.is-moved');
      for (let k = 0; k < oldMoved.length; k++) oldMoved[k].classList.remove('is-moved');
    }
    ui.lastMove = { p: p, i: planeIdx, at: Date.now() };
    ui.busy = false;
    if (res.win) {
      settle(d, g);
      sfx('win');
    } else if (res.captured && res.captured.length) sfx('capture');
    else if (res.move && res.move.to === R.GOAL) sfx('home');
    else if (res.move && res.move.launch) sfx('launch');
    if (p !== 0 && !res.win) randSwap(p, g);
    save();
    render();
    return true;
  }
  function userPick(planeIdx) {
    const g = currentGame();
    if (!g || g.over || g.turn !== 0 || !g.rolled || ui.busy) return;
    if (!R.isMoveLegal(g, 0, g.dice, planeIdx)) return;
    ui.busy = true;
    applyMove(0, planeIdx);
  }
  function doUserRoll() {
    const d = load();
    const g = d.room && d.room.game;
    if (!g || g.over || g.turn !== 0 || g.rolled) { render(); return; }
    const res = R.roll(g, Math.random);
    save();
    ui.lastMove = null;
    if (!res) { ui.busy = false; render(); return; }
    if (res.passed) { ui.busy = false; render(); return; }
    if (g.turn === 0) {
      if (res.moves.length === 1) {
        ui.busy = true;
        render();
        const idx = res.moves[0].plane;
        later(function () { ui.busy = false; applyMove(0, idx); }, Math.max(80, Math.round(280 * speedMul())));
      } else {
        ui.busy = false;
        render();
      }
    } else {
      ui.busy = false;
      render();
    }
  }
  function userRoll() {
    if (ui.busy || ui.rolling) return;
    const d = load();
    const g = d.room && d.room.game;
    if (!g || g.over || g.turn !== 0 || g.rolled) return;
    ui.busy = true;
    ui.rolling = true;
    ui.spin = 1 + Math.floor(Math.random() * 6);
    sfx('dice');
    render();
    let n = 0;
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    const total = sp === 'fast' ? 4 : (sp === 'slow' ? 8 : 7);
    const tickMs = Math.max(38, Math.round(62 * speedMul()));
    const tick = function () {
      n++;
      ui.spin = 1 + Math.floor(Math.random() * 6);
      if (appRoot) {
        const face = appRoot.querySelector('.fc-die-face');
        if (face) face.textContent = DICE_FACE[ui.spin - 1];
        const dice = appRoot.querySelector('.fc-dice');
        if (dice) dice.setAttribute('aria-label', '骰子 ' + ui.spin);
      }
      if (n < total) later(tick, tickMs);
      else {
        ui.rolling = false;
        ui.busy = false;
        doUserRoll();
      }
    };
    later(tick, tickMs);
  }
  function kickAi() {
    if (!ui.lockHeld || ui.readonly) return;
    const g = currentGame();
    if (!g || g.over || g.turn === 0) {
      ui.aiPending = false;
      if (g && g.over) ui.busy = false;
      return;
    }
    if (ui.aiPending) return;
    scheduleAi();
  }
  function aiPause(ms) { return Math.max(100, Math.round(ms * speedMul())); }
  function scheduleAi() {
    const d = load();
    const g = d.room && d.room.game;
    if (!g || g.over || g.turn === 0) { ui.aiPending = false; return; }
    if (ui.aiPending) return;
    ui.aiPending = true;
    ui.busy = true;
    const turnP = g.turn;
    const gameId = g.id;
    const still = function (dd) {
      const gg = dd.room && dd.room.game;
      return gg && !gg.over && gg.id === gameId && gg.turn === turnP ? gg : null;
    };
    if (g.rolled) {
      const moves = R.legalMoves(g, turnP, g.dice);
      const idx = R.pickAiMove(g, moves, Math.random);
      later(function () {
        const dd = load();
        const gg = still(dd);
        ui.aiPending = false; ui.busy = false;
        if (!gg || !gg.rolled) { render(); return; }
        if (idx != null) applyMove(turnP, idx); else render();
      }, aiPause(480));
      return;
    }
    later(function () {
      const dd = load();
      const gg = still(dd);
      if (!gg) { ui.aiPending = false; ui.busy = false; render(); return; }
      const res = R.roll(gg, Math.random);
      save();
      ui.lastMove = null;
      if (!res || res.passed) { ui.aiPending = false; ui.busy = false; render(); return; }
      const moves = R.legalMoves(gg, turnP, gg.dice);
      const idx = R.pickAiMove(gg, moves, Math.random);
      sfx('dice');
      render();
      later(function () {
        const d3 = load();
        const g3 = still(d3);
        ui.aiPending = false; ui.busy = false;
        if (!g3 || !g3.rolled) { render(); return; }
        if (idx != null) applyMove(turnP, idx); else render();
      }, aiPause(460));
    }, aiPause(560));
  }
  function resetGameUi() {
    clearTimers();
    ui.busy = false;
    ui.rolling = false;
    ui.aiPending = false;
    ui.lastMove = null;
    ui.confirm = '';
    ui.inviteOpen = false;
    ui.inviteSel = {};
  }
  function backToRoom() {
    settleIfNeeded();
    const d = load();
    const r = d.room;
    if (!r) return;
    if (r.game) {
      if (!r.game.over) pushRoomLog(r, '本局被结束，未计入战绩。');
      else pushRoomLog(r, '回到房间，可以再开一局。');
      r.game = null;
      save();
    }
    resetGameUi();
  }
  function endCurrentGame() {
    settleIfNeeded();
    const d = load();
    const r = d.room;
    if (!r || !r.game) return;
    if (!r.game.over) pushRoomLog(r, '本局被结束，未计入战绩。');
    r.game = null;
    save();
    resetGameUi();
  }

  /* ---------------- 棋盘坐标 ---------------- */
  function trackCoord(idx) {
    const i = ((Math.trunc(Number(idx) || 0) % R.TRACK) + R.TRACK) % R.TRACK;
    if (i <= 13) return { r: 0, c: i };
    if (i <= 26) return { r: i - 13, c: 13 };
    if (i <= 39) return { r: 13, c: 13 - (i - 26) };
    return { r: 13 - (i - 39), c: 0 };
  }
  function trackIndexAt(r, c) {
    if (r === 0) return c;
    if (c === 13) return 13 + r;
    if (r === 13) return 26 + (13 - c);
    if (c === 0) return 39 + (13 - r);
    return -1;
  }
  function planeCenter(g, pIdx, planeIdx, pos) {
    const id = g.players[pIdx].id;
    if (pos === -1) {
      const h = HANGAR[id][planeIdx] || HANGAR.red[planeIdx];
      return { c: h[0], r: h[1] };
    }
    if (pos <= 51) {
      const rc = trackCoord(R.trackCell(pIdx, pos));
      return { c: rc.c + 0.5, r: rc.r + 0.5 };
    }
    if (pos <= 55) {
      const step = pos - R.LANE_START;
      if (id === 'red') return { c: 5 + planeIdx + 0.5, r: 12 - step + 0.5 };
      if (id === 'yellow') return { c: 1 + step + 0.5, r: 5 + planeIdx + 0.5 };
      if (id === 'blue') return { c: 5 + planeIdx + 0.5, r: 1 + step + 0.5 };
      return { c: 12 - step + 0.5, r: 5 + planeIdx + 0.5 };
    }
    if (id === 'red') return { c: 5 + (planeIdx % 2) + 0.5, r: 7 + Math.floor(planeIdx / 2) + 0.5 };
    if (id === 'yellow') return { c: 5 + (planeIdx % 2) + 0.5, r: 5 + Math.floor(planeIdx / 2) + 0.5 };
    if (id === 'blue') return { c: 7 + (planeIdx % 2) + 0.5, r: 5 + Math.floor(planeIdx / 2) + 0.5 };
    return { c: 7 + (planeIdx % 2) + 0.5, r: 7 + Math.floor(planeIdx / 2) + 0.5 };
  }
  function cellClass(r, c) {
    const edge = r === 0 || r === 13 || c === 0 || c === 13;
    if (edge) {
      const idx = trackIndexAt(r, c);
      let cls = 'fc-cell fc-track';
      R.PLAYERS.forEach(function (def) {
        if (idx === def.start) cls += ' fc-start fc-start-' + def.id;
      });
      return cls;
    }
    if ((r <= 4 && c <= 4) || (r <= 4 && c >= 9) || (r >= 9 && c <= 4) || (r >= 9 && c >= 9)) return 'fc-cell fc-blank';
    if (r >= 5 && r <= 8 && c >= 5 && c <= 8) return 'fc-cell fc-blank';
    if (c <= 4) return 'fc-cell fc-lane fc-lane-yellow';
    if (c >= 9) return 'fc-cell fc-lane fc-lane-green';
    if (r <= 4) return 'fc-cell fc-lane fc-lane-blue';
    return 'fc-cell fc-lane fc-lane-red';
  }
  function boardCellsHtml() {
    let html = '';
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 14; c++) {
        const cls = cellClass(r, c);
        const mark = cls.indexOf('fc-start') >= 0 ? '<b>起</b>' : '';
        html += '<i class="' + cls + '">' + mark + '</i>';
      }
    }
    return html;
  }
  function padsHtml() {
    let html = '';
    Object.keys(HANGAR).forEach(function (id) {
      HANGAR[id].forEach(function (p) {
        html += '<i class="fc-pad fc-pad-' + id + '" style="left:' + (p[0] / 14 * 100).toFixed(2) + '%;top:' + (p[1] / 14 * 100).toFixed(2) + '%"></i>';
      });
    });
    return html;
  }

  /* ---------------- 渲染 ---------------- */
  function kicker(text) { return '<span class="fc-kicker">' + esc(text) + '</span>'; }
  function soundBtnHtml() {
    const on = DB ? DB.sound !== false : true;
    return '<button class="fc-sound-btn' + (on ? ' on' : '') + '" type="button" data-fc-sound aria-label="音效' + (on ? '开' : '关') + '">' +
      '<span aria-hidden="true">' + (on ? '♪' : '×') + '</span><em>音效' + (on ? '开' : '关') + '</em></button>';
  }
  function musicBtnHtml() {
    const on = !!(DB && DB.music !== false);
    const sys = sysSound();
    const audible = on && DB.sound !== false && sys.on && sys.vol > 0;
    let label = '音乐开';
    if (!on) label = '音乐关';
    else if (!sys.on || !(sys.vol > 0) || DB.sound === false) label = '静音';
    return '<button class="fc-sound-btn fc-music-btn' + (audible ? ' on' : ' off') + '" type="button" data-fc-music aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '关闭飞行棋背景音乐' : '开启飞行棋背景音乐') + '">' +
      '<span aria-hidden="true">♫</span><em>' + label + '</em></button>';
  }
  function volBtnHtml() {
    const vol = localVol();
    return '<button class="fc-sound-btn fc-vol-btn" type="button" data-fc-vol aria-label="切换游戏音量，当前 ' + vol + '%" title="游戏音量：' + vol + '%（点击切换 40 / 70 / 100）"><span aria-hidden="true">∿</span><em>音量 ' + vol + '%</em></button>';
  }
  /* 背景音乐：走八款游戏共用的 YanioMini.bgmPlay 合成曲库 */
  function musicOpts() {
    return {
      active: function () { return isActive(); },
      enabled: function () { return !!(DB && DB.sound !== false && DB.music !== false && localVol() > 0); },
      vol: function () { return localVol(); }
    };
  }
  function syncMusic() {
    if (!RAND || typeof RAND.bgmPlay !== 'function') return;
    if (isActive() && DB && DB.music !== false && DB.sound !== false) RAND.bgmPlay('flychess', musicOpts());
    else if (typeof RAND.bgmStop === 'function') RAND.bgmStop('flychess');
  }
  function refreshMusic() {
    if (RAND && typeof RAND.bgmRefresh === 'function') RAND.bgmRefresh();
  }
  function fastBtnHtml() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    const label = SPEEDS[sp].label;
    return '<button class="fc-op-btn fc-fast-btn' + (sp === 'fast' ? ' on' : '') + '" type="button" data-fc-speed-cycle aria-label="切换游戏速度，当前' + label + '" title="游戏速度：' + label + '（点击切换慢 / 正常 / 快）">速度·<span data-fc-speed-label>' + label + '</span></button>';
  }
  function prefRowsHtml() {
    const diff = DB && R.DIFFS[DB.diff] ? DB.diff : 'easy';
    const speed = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    const diffSeg = GP ? GP.segHtml('fc', 'diff', diff, null, '挑战难度') : '';
    const speedSeg = GP ? GP.segHtml('fc', 'speed', speed, null, '游戏速度') : '';
    return '<div class="fc-pref-row"><span class="fc-pref-label">挑战难度</span>' + diffSeg + '</div>' +
      '<div class="fc-pref-row"><span class="fc-pref-label">游戏速度</span>' + speedSeg + '</div>' +
      '<div class="fc-pref-row"><span class="fc-pref-label">游戏音量</span>' + volBtnHtml() + '</div>' +
      '<p class="fc-tip fc-pref-note">简单难度联系人更常随机走子；速度四款桌游共用，影响掷骰动画、机器人行动和邀请回应节奏。</p>' +
      '<button class="fc-reset-btn" type="button" data-fc-reset-prefs>恢复默认：简单 · 慢</button>';
  }
  function statBox(label, value) {
    return '<div class="fc-stat"><span>' + label + '</span><b>' + esc(String(value)) + '</b></div>';
  }
  function heroArtHtml() {
    return '<span class="fc-art-board">' +
      '<i class="fc-art-base b-y"></i><i class="fc-art-base b-b"></i><i class="fc-art-base b-r"></i><i class="fc-art-base b-g"></i>' +
      '<span class="fc-art-tok t-y">' + PLANE_SVG + '</span>' +
      '<span class="fc-art-tok t-b">' + PLANE_SVG + '</span>' +
      '<span class="fc-art-tok t-r">' + PLANE_SVG + '</span>' +
      '<span class="fc-art-tok t-g">' + PLANE_SVG + '</span>' +
      '<span class="fc-art-center">' + PLANE_SVG + '</span>' +
    '</span>';
  }
  function lobbyHtml(d) {
    const st = d.stats;
    const hist = (d.history || []).slice().reverse().slice(0, 6);
    const histHtml = hist.length ? hist.map(function (h) {
      return '<div class="fc-hist">' +
        '<span class="fc-hist-res ' + (h.userWin ? 'win' : 'lose') + '">' + (h.userWin ? '胜' : '负') + '</span>' +
        '<div class="fc-hist-main"><b>' + esc(h.winnerName || '对局') + ' 获胜</b>' +
          '<small>' + esc(dateLabel(h.at)) + (h.code ? ' · 房间 #' + esc(h.code) : '') + (h.diff && R.DIFFS[h.diff] ? ' · ' + esc(R.DIFFS[h.diff].label) + '档' : '') + '</small></div>' +
      '</div>';
    }).join('') : '<p class="fc-tip">还没打完过一局，开个房间试试。</p>';
    return '<div class="fc-lobby' + speedCls() + '">' +
      '<section class="fc-panel fc-hero">' +
        kicker('桌面第四页 · 飞行棋') +
        '<h2>飞行棋</h2>' +
        '<p>开房间拉通讯录联系人，最多 4 人同桌；掷出 6 起飞，绕场一周进归航道，4 架全到家获胜。</p>' +
        '<div class="fc-hero-art" aria-hidden="true">' + heroArtHtml() + '</div>' +
        '<div class="fc-hero-actions"><button class="fc-btn primary big" type="button" data-fc-create>开房间</button></div>' +
        '<div class="fc-prefs">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() +
          '<button class="fc-btn sm ghost" type="button" data-fc-skin>棋盘：' + ({ classic: '经典', paper: '纸白', night: '夜航' }[d.skin || 'classic']) + '</button></div>' +
      '</section>' +
      '<section class="fc-panel">' + (RAND.dailyBarHtml ? RAND.dailyBarHtml('flychess') : '') + kicker('战绩') +
        '<div class="fc-stats">' +
          statBox('对局', st.games) + statBox('胜', st.wins) + statBox('负', st.losses) + statBox('最高连胜', st.bestStreak) +
        '</div>' +
        (function () {
          const cur = d.diff && R.DIFFS[d.diff] ? d.diff : 'easy';
          const ds = st.byDiff && st.byDiff[cur];
          return '<p class="fc-tip fc-diff-stats">当前难度（' + esc(R.DIFFS[cur].label) + '）：' +
            (ds && ds.games ? ds.wins + ' 胜 ' + ds.losses + ' 负 · 最高连胜 ' + (ds.bestStreak || 0) : '还没有战绩') + '</p>';
        })() +
      '</section>' +
      '<section class="fc-panel fc-config-panel">' + kicker('挑战难度与速度') +
        '<div class="fc-config">' + prefRowsHtml() + '</div>' +
      '</section>' +
      '<section class="fc-panel fc-rule-panel">' + kicker('玩法速览') +
        '<p class="fc-tip">红方（你）先手。掷出 6 才能起飞，掷出 6 可再摇一次；撞回对手或飞到终点也能再摇。归航道与终点不会被撞。</p>' +
        '<div class="fc-chips"><span>掷 6 起飞</span><span>撞回对手再摇一次</span><span>到家再摇一次</span><span>4 架全到家获胜</span></div>' +
      '</section>' +
      '<section class="fc-panel">' + kicker('最近战绩') + histHtml + '</section>' +
      '<p class="fc-tip center">本地单机 · 不联网 · 联系人的选择全随机</p>' +
    '</div>';
  }
  function seatHtml(r, s, idx) {
    const no = (idx + 2) + ' 号位';
    const color = R.PLAYERS[idx + 1].color;
    if (!s) {
      return '<div class="fc-seat vacant" style="--pc:' + color + '">' +
        '<span class="fc-seat-ghost" aria-hidden="true">+</span>' +
        '<div class="fc-seat-main"><span class="fc-seat-no">' + no + '</span><b>空位</b><small>邀请一位联系人或叫路人补位</small></div>' +
        '<span class="fc-badge">待邀请</span></div>';
    }
    if (s.kind === 'ai') {
      return '<div class="fc-seat ai" style="--pc:' + color + '">' + avatarHtml(seatName(s), '', 'md') +
        '<div class="fc-seat-main"><span class="fc-seat-no">' + no + '</span><b>' + esc(seatName(s)) + '</b><small>随机路人 · 行动全随机</small></div>' +
        '<div class="fc-seat-side"><span class="fc-badge host">路人</span><button class="fc-btn sm ghost" type="button" data-fc-kick="' + idx + '">换掉</button></div></div>';
    }
    const nm = esc(seatName(s));
    const av = contactAvatar(s.contactId);
    if (s.state === 'pending') {
      return '<div class="fc-seat pending" style="--pc:' + color + '">' + avatarHtml(seatName(s), av, 'md') +
        '<div class="fc-seat-main"><span class="fc-seat-no">' + no + '</span><b>' + nm + '</b><small>已发出邀请，等待回应…</small></div>' +
        '<div class="fc-seat-side"><span class="fc-badge wait">等待中</span><button class="fc-btn sm ghost" type="button" data-fc-kick="' + idx + '">取消</button></div></div>';
    }
    if (s.state === 'rejected') {
      return '<div class="fc-seat rejected" style="--pc:' + color + '">' + avatarHtml(seatName(s), av, 'md') +
        '<div class="fc-seat-main"><span class="fc-seat-no">' + no + '</span><b>' + nm + '</b><small>婉拒了邀请，可以再邀一次</small></div>' +
        '<div class="fc-seat-side"><span class="fc-badge no">婉拒</span>' +
          '<button class="fc-btn sm primary" type="button" data-fc-reinvite="' + idx + '">再邀</button>' +
          '<button class="fc-btn sm ghost" type="button" data-fc-kick="' + idx + '">换人</button></div></div>';
    }
    return '<div class="fc-seat accepted" style="--pc:' + color + '">' + avatarHtml(seatName(s), av, 'md') +
      '<div class="fc-seat-main"><span class="fc-seat-no">' + no + '</span><b>' + nm + '</b><small>已经在房间里啦</small></div>' +
      '<div class="fc-seat-side"><span class="fc-badge ok">已同意</span><button class="fc-btn sm ghost" type="button" data-fc-kick="' + idx + '">请离</button></div></div>';
  }
  function roomHtml(d, r) {
    const ready = playerCount(r);
    const canStart = readyOpponents(r).length >= 1;
    const seats = r.seats.map(function (s, idx) { return seatHtml(r, s, idx); }).join('');
    const logs = (r.log || []).slice(-6).map(function (x) {
      return '<div class="fc-log-row">' + esc(roomLogText(x)) + '</div>';
    }).join('');
    const actions = ui.confirm === 'close' ?
      '<div class="fc-confirm on-paper"><span>关闭房间？座位与房间动态都会清空</span>' +
        '<button class="fc-op-btn" type="button" data-fc-confirm-cancel>取消</button>' +
        '<button class="fc-op-btn danger" type="button" data-fc-dissolve-confirm>确定关闭</button></div>' :
      '<button class="fc-btn primary big" type="button" data-fc-start' + (canStart ? '' : ' disabled') + '>' +
        (canStart ? '开始游戏' : '至少需要 1 位联系人同意或路人补位') + '</button>' +
      '<div class="fc-room-sub">' +
        '<button class="fc-btn sm ghost" type="button" data-fc-invite-open>邀请联系人</button>' +
        '<button class="fc-btn sm ghost" type="button" data-fc-ai>随机路人补位</button>' +
        '<button class="fc-btn sm ghost danger" type="button" data-fc-dissolve>关闭房间</button>' +
      '</div>';
    return '<div class="fc-room' + speedCls() + '">' +
      '<section class="fc-panel fc-room-card">' +
        '<div class="fc-room-head"><div>' + kicker('我的房间') + '<b class="fc-room-code">#' + esc(r.code) + '</b></div>' +
          '<span class="fc-room-side">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() + '<span class="fc-room-count">' + ready + ' / 4 人</span></span></div>' +
        '<div class="fc-seat me">' +
          '<div class="fc-seat-main"><span class="fc-seat-no">1 号位 · 红方</span><b>' + esc(myName()) + '</b><small>先手</small></div>' +
          '<span class="fc-badge host">房主</span></div>' +
        '<div class="fc-seats">' + seats + '</div>' +
        '<div class="fc-config"><div class="fc-config-head">' + kicker('挑战难度与速度') + '</div>' + prefRowsHtml() + '</div>' +
        '<div class="fc-room-actions">' + actions + '</div>' +
      '</section>' +
      (logs ? '<section class="fc-panel fc-room-log">' + kicker('房间动态') + '<div class="fc-log-list">' + logs + '</div></section>' : '') +
      '<p class="fc-tip center">最多 4 人同桌（你 + 3 位）。空位会在开局时由随机路人自动补上。</p>' +
    '</div>';
  }
  const TOKEN_OFF = [[0, 0], [-0.18, -0.14], [0.18, 0.14], [0, 0.24]];
  function tokenLayout(g, legalPlanes) {
    const occ = {};
    const out = [];
    for (let p = 0; p < 4; p++) {
      const pl = g.players[p] || { id: 'red', planes: [-1, -1, -1, -1] };
      for (let i = 0; i < 4; i++) {
        const pos = pl.planes[i];
        const pt = planeCenter(g, p, i, pos);
        let ox = 0, oy = 0;
        if (pos >= 0 && pos <= 51) {
          const key = R.trackCell(p, pos);
          const k = occ[key] || 0;
          occ[key] = k + 1;
          const off = TOKEN_OFF[k % TOKEN_OFF.length];
          ox = off[0]; oy = off[1];
        }
        out.push({
          key: p + '-' + i, p: p, i: i, id: pl.id,
          left: ((pt.c + ox) / 14 * 100).toFixed(2) + '%',
          top: ((pt.r + oy) / 14 * 100).toFixed(2) + '%',
          movable: p === 0 && g.turn === 0 && !g.over && g.rolled && !!legalPlanes[i],
          isTurn: g.turn === p && !g.over,
          isUser: p === 0
        });
      }
    }
    return out;
  }
  function tokenClasses(info) {
    return 'fc-token fc-token-' + info.id + (info.isUser ? ' is-user' : '') +
      (info.movable ? ' can-move' : '') + (info.isTurn ? ' is-turn' : '');
  }
  function boardHtml(g, legalPlanes) {
    const lm = ui.lastMove;
    const recent = lm && (Date.now() - (lm.at || 0) < 420);
    const tokens = tokenLayout(g, legalPlanes).map(function (info) {
      const moved = recent && lm.p === info.p && lm.i === info.i;
      return '<button type="button" class="' + tokenClasses(info) + (moved ? ' is-moved' : '') + '" data-fc-key="' + info.key + '"' +
        (info.movable ? ' data-fc-plane="' + info.i + '" aria-label="移动第 ' + (info.i + 1) + ' 架飞机"' : ' aria-hidden="true" tabindex="-1"') +
        ' style="left:' + info.left + ';top:' + info.top + '">' + PLANE_SVG + '</button>';
    }).join('');
    return '<div class="fc-board-card">' +
      '<div class="fc-board fc-skin-' + esc((load().skin || 'classic')) + '" role="group" aria-label="飞行棋棋盘：红黄蓝绿四方，外圈 52 格">' +
        '<div class="fc-board-deco" aria-hidden="true">' +
          '<span class="fc-base fc-base-yellow"></span>' +
          '<span class="fc-base fc-base-blue"></span>' +
          '<span class="fc-base fc-base-red"></span>' +
          '<span class="fc-base fc-base-green"></span>' +
          '<i class="fc-goal-zone"></i>' +
          padsHtml() +
        '</div>' +
        '<div class="fc-cells" aria-hidden="true">' + boardCellsHtml() + '</div>' +
        '<div class="fc-tokens">' + tokens + '</div>' +
        (g.over ? resultHtml(g) : '') +
      '</div>' +
    '</div>';
  }
  function syncTokens(g, legalPlanes) {
    if (!appRoot) return;
    const host = appRoot.querySelector('.fc-tokens');
    if (!host) return;
    const list = tokenLayout(g, legalPlanes);
    const byKey = {};
    const nodes = host.querySelectorAll('.fc-token');
    for (let i = 0; i < nodes.length; i++) {
      const k = nodes[i].dataset && nodes[i].dataset.fcKey;
      if (k) byKey[k] = nodes[i];
    }
    const lm = ui.lastMove;
    const recent = lm && (Date.now() - (lm.at || 0) < 420);
    const wanted = {};
    list.forEach(function (info) {
      wanted[info.key] = 1;
      let el = byKey[info.key];
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.dataset.fcKey = info.key;
        el.innerHTML = PLANE_SVG;
        host.appendChild(el);
      }
      ['fc-token', 'is-user', 'can-move', 'is-turn'].forEach(function (cls) {
        const want = cls === 'fc-token' || (cls === 'is-user' && info.isUser) || (cls === 'can-move' && info.movable) || (cls === 'is-turn' && info.isTurn);
        el.classList.toggle(cls, want);
      });
      ['yellow', 'blue', 'red', 'green'].forEach(function (id) { el.classList.remove('fc-token-' + id); });
      el.classList.add('fc-token-' + info.id);
      if (info.movable) {
        el.setAttribute('data-fc-plane', info.i);
        el.setAttribute('aria-label', '移动第 ' + (info.i + 1) + ' 架飞机');
        el.removeAttribute('aria-hidden');
        el.tabIndex = 0;
      } else {
        el.removeAttribute('data-fc-plane');
        el.removeAttribute('aria-label');
        el.setAttribute('aria-hidden', 'true');
        el.tabIndex = -1;
      }
      if (el.style.left !== info.left) el.style.left = info.left;
      if (el.style.top !== info.top) el.style.top = info.top;
      const moved = recent && lm.p === info.p && lm.i === info.i;
      if (moved) {
        if (!el.classList.contains('is-moved')) {
          el.classList.add('is-moved');
          later(function () { if (el && el.isConnected) el.classList.remove('is-moved'); }, 360);
        }
      } else if (el.classList.contains('is-moved')) {
        el.classList.remove('is-moved');
      }
    });
    Object.keys(byKey).forEach(function (k) {
      if (!wanted[k]) byKey[k].remove();
    });
  }
  function resultHtml(g) {
    const win = g.winner === 0;
    const canSend = gameContacts(g).length > 0;
    return '<div class="fc-result' + (win ? ' win' : ' lose') + '" role="dialog" aria-label="本局结果">' +
      '<span class="fc-result-kicker">' + (win ? 'YOU WIN' : 'GAME OVER') + '</span>' +
      '<b>' + esc(win ? '你赢啦！' : (R.playerName(g, g.winner) + ' 赢了')) + '</b>' +
      '<em>' + esc(win ? '四架飞机都稳稳到家了。' : '再来一局，把飞机都送回家。') + '</em>' +
      '<div class="fc-result-actions">' +
        '<button type="button" class="fc-btn primary sm" data-fc-again>再来一局</button>' +
        '<button type="button" class="fc-btn ghost sm" data-fc-back-room>回房间</button>' +
        (canSend ? '<button type="button" class="fc-btn ghost sm" data-fc-send>发到聊天</button>' : '') +
      '</div>' +
    '</div>';
  }
  function playerCardsHtml(g) {
    return '<div class="fc-players">' + g.players.map(function (p, idx) {
      const isTurn = g.turn === idx && !g.over;
      const av = p.isUser ? myAvatar() : (p.contactId ? contactAvatar(p.contactId) : '');
      let pips = '';
      for (let k = 0; k < 4; k++) pips += '<i class="fc-pip' + (k < p.finished ? ' on' : '') + '"></i>';
      return '<div class="fc-player-card' + (isTurn ? ' on' : '') + (p.isUser ? ' me' : '') + (g.winner === idx ? ' won' : '') + '" style="--pc:' + R.PLAYERS[idx].color + '">' +
        avatarHtml(p.name, av, 'sm') +
        '<div class="fc-player-main"><b>' + esc(p.name) + '</b>' +
          '<span class="fc-player-sub"><span class="fc-pips" aria-label="已到家 ' + p.finished + ' 架">' + pips + '</span><em>' + p.finished + '/4</em></span></div>' +
      '</div>';
    }).join('') + '</div>';
  }
  function hintText(g, moves) {
    if (g.over) return g.winner === 0 ? '你赢了这一局' : (R.playerName(g, g.winner) + ' 赢了这一局');
    if (g.turn !== 0) return R.playerName(g, g.turn) + (g.rolled ? ' 正在选择飞机' : ' 准备掷骰');
    if (g.rolled) return moves.length > 1 ? ('点高亮的飞机走 ' + g.dice + ' 步') : ('自动移动飞机走 ' + g.dice + ' 步');
    if (g.extra) return '可以再摇一次';
    const planes = (g.players[0] && g.players[0].planes) || [];
    const inAir = planes.some(function (p) { return p >= 0 && p < R.GOAL; });
    if (!inAir) return '摇出 6 才能起飞';
    return planes.some(function (p) { return p === -1; }) ? '摇骰前进，6 可再起飞或再摇' : '摇骰前进';
  }
  function turnTitle(g) {
    if (g.over) return '本局结束';
    if (g.turn === 0) return g.extra ? '又轮到你了' : '轮到你了';
    return R.playerName(g, g.turn) + ' 的回合';
  }
  function controlHtml(g) {
    const you = g.turn === 0 && !g.over;
    let btn = '';
    if (g.over) {
      btn = '<button type="button" class="fc-btn primary" data-fc-again>再来一局</button>' +
        '<button type="button" class="fc-btn ghost" data-fc-back-room>回房间</button>';
    } else if (you && g.rolled) {
      btn = '<button type="button" class="fc-btn ghost" disabled>点高亮的飞机移动</button>';
    } else if (you && !g.rolled && !ui.busy) {
      btn = '<button type="button" class="fc-btn primary" data-fc-roll>' + (g.extra ? '再摇一次' : '掷骰子') + '</button>';
    } else if (you) {
      btn = '<button type="button" class="fc-btn ghost" disabled>摇骰中…</button>';
    } else {
      btn = '<button type="button" class="fc-btn ghost" disabled>' + esc(R.playerName(g, g.turn) + ' 思考中…') + '</button>';
    }
    const dieVal = ui.rolling ? (ui.spin || 1) : (g.lastDice || 0);
    const dieText = dieVal ? DICE_FACE[dieVal - 1] : '·';
    const p = g.players[g.turn];
    const moves = (you && g.rolled) ? R.legalMoves(g, 0, g.dice) : [];
    let top = '';
    if (!g.over) {
      top = '<div class="fc-turn-row">' +
        '<div class="fc-turn"><i class="fc-dot fc-dot-' + p.id + '"></i>' +
          '<div><b>' + esc(turnTitle(g)) + '</b><em>' + esc(hintText(g, moves)) + '</em></div></div>' +
        '<div class="fc-dice' + (ui.rolling ? ' is-rolling' : '') + (dieVal ? '' : ' idle') + '" aria-label="骰子 ' + (dieVal ? dieVal : '未掷') + '">' +
          '<span class="fc-die-face">' + dieText + '</span></div>' +
      '</div>';
    }
    const me = g.players && g.players[0];
    let itemBar = '';
    if (you && !g.rolled && me && me.items) {
      const canIntercept = g.players.some(function (p, idx) { return idx !== 0 && p && p.planes && p.planes.some(function (q) { return q >= 0 && q <= 51; }); });
      const targets = g.players.map(function (op, idx) {
        if (idx === 0 || !op || !op.planes) return null;
        const n = op.planes.filter(function (q) { return q >= 0 && q <= 51; }).length;
        return n > 0 ? { idx: idx, name: op.name, n: n } : null;
      }).filter(Boolean);
      if (ui.itemPick === 'intercept' && me.items.intercept && targets.length) {
        itemBar = '<div class="fc-items fc-item-targets">' +
          targets.map(function (t) {
            return '<button class="fc-item target" type="button" data-fc-intercept="' + t.idx + '">拦截 ' + esc(t.name) + '（' + t.n + ' 架）</button>';
          }).join('') +
          '<button class="fc-item" type="button" data-fc-intercept-cancel>取消</button></div>';
      } else {
        itemBar = '<div class="fc-items">' +
          '<button class="fc-item' + (me.shield ? ' on' : '') + '" type="button" data-fc-item="shield"' + (me.items.shield ? '' : ' disabled') + '>护盾' + (me.shield ? ' · 生效中' : (me.items.shield ? ' ' + me.items.shield : ' 0')) + '</button>' +
          '<button class="fc-item' + (me.boostNext ? ' on' : '') + '" type="button" data-fc-item="boost"' + (me.items.boost ? '' : ' disabled') + '>连跳' + (me.boostNext ? ' +' + me.boostNext : (me.items.boost ? ' ' + me.items.boost : ' 0')) + '</button>' +
          '<button class="fc-item" type="button" data-fc-item="intercept"' + ((me.items.intercept && canIntercept) ? '' : ' disabled') + '>拦截' + (me.items.intercept ? ' ' + me.items.intercept : ' 0') + '</button>' +
          '</div>';
      }
    }
    return '<section class="fc-control">' + top + itemBar + '<div class="fc-actions">' + btn + '</div></section>';
  }
  function logPanelHtml(g) {
    const list = (g.log || []).slice(-4).reverse();
    if (!list.length) return '';
    return '<section class="fc-panel fc-log-panel">' + kicker('对局动态') +
      '<div class="fc-log-list">' + list.map(function (x) {
        return '<div class="fc-log-row">' + esc(x && x.text != null ? x.text : x) + '</div>';
      }).join('') + '</div></section>';
  }
  function gameTopHtml(r, g) {
    return '<div class="fc-game-top">' +
      '<div class="fc-game-meta"><span class="fc-roomcode">房间 #' + esc(r.code) + '</span><span class="fc-sep">·</span><span>4 人桌</span><span class="fc-sep">·</span><span>难度 ' + esc((R.DIFFS[R.normalizeDiff(g.diff)] || R.DIFFS.normal).label) + '</span><span class="fc-sep">·</span><span>速度 <span data-fc-speed-label>' + esc(SPEEDS[DB && SPEEDS[DB.speed] ? DB.speed : 'slow'].label) + '</span></span></div>' +
      '<div class="fc-game-top-right">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() +
        '<button class="fc-op-btn" type="button" data-fc-rules-open>规则</button>' +
        (g.over ? '' : '<button class="fc-op-btn danger" type="button" data-fc-endgame>结束本局</button>') +
      '</div>' +
    '</div>';
  }
  function confirmHtml() {
    return ui.confirm === 'end' ?
      '<div class="fc-confirm on-paper"><span>结束当前对局？本局不计入战绩</span>' +
        '<button class="fc-op-btn" type="button" data-fc-confirm-cancel>取消</button>' +
        '<button class="fc-op-btn danger" type="button" data-fc-endgame-confirm>确定结束</button></div>' : '';
  }
  function gameHtml(d, r, g) {
    const isUserTurn = g.turn === 0 && !g.over;
    const moves = (g.rolled && isUserTurn) ? R.legalMoves(g, 0, g.dice) : [];
    const legalPlanes = {};
    moves.forEach(function (m) { legalPlanes[m.plane] = 1; });
    return '<div class="fc-game' + speedCls() + '">' +
      gameTopHtml(r, g) +
      (RAND.randomHtml ? '<div class="yrand-bar">' + RAND.randomHtml(ensureRand(g)) + '</div>' : '') +
      confirmHtml() +
      playerCardsHtml(g) +
      boardHtml(g, legalPlanes) +
      controlHtml(g) +
      logPanelHtml(g) +
    '</div>';
  }
  function inviteModalHtml(r) {
    if (!ui.inviteOpen || !r || r.game) return '';
    const list = contactList();
    const occupied = {};
    r.seats.forEach(function (s) {
      if (s && s.kind === 'contact' && (s.state === 'pending' || s.state === 'accepted')) occupied[s.contactId] = 1;
    });
    const available = list.filter(function (c) { return !occupied[c.id]; });
    const sel = ui.inviteSel || {};
    const selCount = available.filter(function (c) { return !!sel[c.id]; }).length;
    let empty = 0;
    r.seats.forEach(function (s) { if (!s || (s.kind === 'contact' && s.state === 'rejected')) empty++; });
    const allOn = available.length && available.every(function (c) { return !!sel[c.id]; });
    const rows = available.map(function (c) {
      const id = String(c.id);
      const checked = !!sel[id];
      const nm = contactName(id, c.name);
      return '<div class="fc-contact">' + avatarHtml(nm, contactAvatar(id), 'sm') +
        '<div class="fc-contact-main"><b>' + esc(nm) + '</b><small>' + esc(c.number || '联系人') + '</small></div>' +
        '<button class="fc-pick' + (checked ? ' on' : '') + '" type="button" role="checkbox" aria-checked="' + (checked ? 'true' : 'false') + '" aria-label="选择 ' + esc(nm) + '" data-fc-invite-toggle="' + esc(id) + '">' + (checked ? '✓' : '') + '</button></div>';
    }).join('');
    return '<div class="fc-mask" data-fc-invite-mask role="dialog" aria-modal="true" aria-label="拉入联系人">' +
      '<div class="fc-sheet">' +
        '<div class="fc-invite-head"><b>拉入联系人</b><span class="fc-invite-acts">' +
          (available.length > 1 ? '<button class="fc-btn sm ghost" type="button" data-fc-invite-all>' + (allOn ? '取消全选' : '全选') + '</button>' : '') +
          '<button class="fc-btn sm ghost" type="button" data-fc-invite-close>收起</button></span></div>' +
        (available.length ? rows + '<div class="fc-invite-foot"><span>已选 ' + selCount + ' 位 · 还剩 ' + empty + ' 个座位</span>' +
          '<button class="fc-btn sm primary" type="button" data-fc-invite-selected' + (selCount && empty ? '' : ' disabled') + '>拉入所选</button></div>' :
          '<div class="fc-invite-empty">通讯录里还没有可邀请的联系人，去通讯录添加后再来吧。</div>') +
        '<p class="fc-tip">最多 4 人同桌（你 + 3 位）。联系人收到邀请后会随机同意或婉拒；被婉拒可以再邀，也能叫随机路人补位。</p>' +
      '</div></div>';
  }
  function rulesModalHtml() {
    if (!ui.rulesOpen) return '';
    const rules = [
      '红方（你）先手，四位玩家各 4 架飞机，全部停在机场。',
      '掷出 6 才能让一架飞机起飞；掷出 6 可以再摇一次。',
      '绕外圈 52 格一周后进入 4 格归航道，必须刚好点到终点（56）。',
      '落到对手所在格会把对手送回机场，并可以再摇一次。',
      '飞机到家后可以再摇一次；归航道和终点不会被撞。',
      '4 架飞机全部到家就获胜；退出重进会继续当前对局。'
    ];
    return '<div class="fc-mask" data-fc-rules-mask role="dialog" aria-modal="true" aria-label="飞行棋规则">' +
      '<div class="fc-sheet fc-rules-sheet">' +
        '<div class="fc-invite-head"><b>飞行棋规则</b><button class="fc-btn sm ghost" type="button" data-fc-rules-close>收起</button></div>' +
        '<ol class="fc-rule-list">' + rules.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
      '</div></div>';
  }

  function chromeSig(r, g) {
    return [
      r.code, g.id, g.turn, g.over ? 1 : 0, g.winner, g.rolled ? 1 : 0, g.dice || 0, g.extra ? 1 : 0, g.lastDice || 0,
      (g.players || []).map(function (p) { return p.finished + ':' + (p.planes || []).join(','); }).join('|'),
      (g.log || []).slice(-4).map(function (x) { return String(x && x.text != null ? x.text : x); }).join('|'),
      ui.confirm, ui.busy ? 1 : 0, ui.rolling ? 1 : 0, ui.spin || 0,
      DB && DB.sound !== false ? 1 : 0, DB && DB.speed ? DB.speed : 'slow'
    ].join('§');
  }
  function patchGame(r, g) {
    const gameEl = appRoot && appRoot.querySelector('.fc-game');
    if (!gameEl) return false;
    const isUserTurn = g.turn === 0 && !g.over;
    const moves = (g.rolled && isUserTurn) ? R.legalMoves(g, 0, g.dice) : [];
    const legalPlanes = {};
    moves.forEach(function (m) { legalPlanes[m.plane] = 1; });
    const sig = chromeSig(r, g);
    if (sig !== ui.chromeSig) {
      ui.chromeSig = sig;
      const top = gameEl.querySelector('.fc-game-top');
      if (top) top.outerHTML = gameTopHtml(r, g);
      const oldConfirm = gameEl.querySelector('.fc-confirm');
      const nextConfirm = confirmHtml();
      if (oldConfirm) {
        if (nextConfirm) oldConfirm.outerHTML = nextConfirm;
        else oldConfirm.remove();
      } else if (nextConfirm) {
        const players = gameEl.querySelector('.fc-players');
        if (players) players.insertAdjacentHTML('beforebegin', nextConfirm);
      }
      const playersEl = gameEl.querySelector('.fc-players');
      if (playersEl) playersEl.outerHTML = playerCardsHtml(g);
      const ctrl = gameEl.querySelector('.fc-control');
      if (ctrl) ctrl.outerHTML = controlHtml(g);
      const logEl = gameEl.querySelector('.fc-log-panel');
      const nextLog = logPanelHtml(g);
      if (logEl) {
        if (nextLog) logEl.outerHTML = nextLog;
        else logEl.remove();
      } else if (nextLog) {
        const anchor = gameEl.querySelector('.fc-control') || gameEl.querySelector('.fc-board-card');
        if (anchor) anchor.insertAdjacentHTML('afterend', nextLog);
      }
    }
    syncTokens(g, legalPlanes);
    const board = gameEl.querySelector('.fc-board');
    if (board) {
      const oldRes = board.querySelector('.fc-result');
      if (g.over) {
        if (!oldRes) board.insertAdjacentHTML('beforeend', resultHtml(g));
      } else if (oldRes) oldRes.remove();
    }
    return true;
  }
  function render() {
    if (!appRoot) return;
    settleIfNeeded();
    const d = load();
    const r = d.room;
    const g = r && r.game;
    const oldFc = appRoot.querySelector('.fc');
    const oldScroll = oldFc ? oldFc.scrollTop : 0;
    const viewKey = !r ? 'lobby' : (g ? 'game:' + g.id : 'room');
    const keepScroll = viewKey === lastViewKey;
    const modals = inviteModalHtml(r) + rulesModalHtml();
    if (viewKey.indexOf('game:') === 0 && viewKey === lastViewKey && ui.modalSig === modals && appRoot.querySelector('.fc-game')) {
      patchGame(r, g);
      if (oldFc) oldFc.scrollTop = oldScroll;
      scheduleInvites();
      kickAi();
      return;
    }
    lastViewKey = viewKey;
    ui.modalSig = modals;
    ui.chromeSig = '';
    appRoot.innerHTML = '<div class="fc">' +
      (!r ? lobbyHtml(d) : (g ? gameHtml(d, r, g) : roomHtml(d, r))) +
      modals +
    '</div>';
    const newFc = appRoot.querySelector('.fc');
    if (newFc) newFc.scrollTop = keepScroll ? oldScroll : 0;
    if (viewKey.indexOf('game:') === 0) ui.chromeSig = chromeSig(r, g);
    scheduleInvites();
    kickAi();
  }

  /* ---------------- 点击处理 ---------------- */
  function onRootClick(e) {
    if (ui.readonly) {
      tryLock(function (ok) {
        if (ok) { toast('已接管牌局'); if (appRoot) render(); }
        else toast('另一个窗口正在操作飞行棋');
      });
      return;
    }
    const t = e.target;
    if (t && t.matches && t.matches('[data-fc-invite-mask]')) {
      ui.inviteOpen = false; ui.inviteSel = {}; render(); return;
    }
    if (t && t.matches && t.matches('[data-fc-rules-mask]')) {
      ui.rulesOpen = false; render(); return;
    }
    const plane = t && t.closest ? t.closest('[data-fc-plane]') : null;
    if (plane && appRoot && appRoot.contains(plane)) {
      userPick(Number(plane.dataset.fcPlane));
      return;
    }
    const b = t && t.closest ? t.closest('button') : null;
    if (!b) return;
    const ds = b.dataset || {};
    if (ds.fcSound != null) {
      DB.sound = !(DB.sound !== false);
      save();
      refreshMusic();
      if (DB.sound) sfx('click');
      render(); return;
    }
    if (ds.fcMusic != null) {
      DB.music = !(DB.music !== false);
      save();
      refreshMusic();
      if (DB.music && DB.sound !== false) sfx('click');
      render(); return;
    }
    if (ds.fcVol != null) {
      const levels = [40, 70, 100];
      const idx = levels.indexOf(localVol());
      DB.vol = levels[(idx + 1) % levels.length];
      save();
      refreshMusic();
      sfx('click');
      toast('飞行棋音量：' + DB.vol + '%');
      render(); return;
    }
    if (ds.fcSkin != null) {
      const order = ['classic', 'paper', 'night'];
      DB.skin = order[(order.indexOf(DB.skin || 'classic') + 1) % order.length];
      save(); sfx('click');
      toast('棋盘皮肤：' + ({ classic: '经典', paper: '纸白', night: '夜航' }[DB.skin]));
      render(); return;
    }
    if (ds.fcItem) {
      const g0 = currentGame();
      if (!g0) return;
      if (String(ds.fcItem) === 'intercept') {
        const p0 = g0.players && g0.players[0];
        const any = g0.players.some(function (p, i) {
          return i !== 0 && p && p.planes && p.planes.some(function (q) { return q >= 0 && q <= 51; });
        });
        if (!p0 || !p0.items || !p0.items.intercept) { toast('拦截道具已经用完了'); return; }
        if (!any) { toast('对手没有在外的飞机可以拦截'); return; }
        ui.itemPick = 'intercept';
        sfx('click'); render(); return;
      }
      ui.itemPick = '';
      const res = R.useItem(g0, 0, String(ds.fcItem));
      if (res && res.ok) { sfx('item'); toast(res.msg || '道具已使用'); save(); render(); }
      else { sfx('pass'); toast((res && res.msg) || '现在不能使用这个道具'); render(); }
      return;
    }
    if (ds.fcIntercept != null) {
      const g0 = currentGame();
      if (!g0) return;
      ui.itemPick = '';
      const res = R.useItem(g0, 0, 'intercept', { targetPlayer: Number(ds.fcIntercept) });
      if (res && res.ok) { sfx('item'); toast(res.msg || '拦截成功'); save(); render(); }
      else { sfx('pass'); toast((res && res.msg) || '无法拦截该玩家'); render(); }
      return;
    }
    if (ds.fcInterceptCancel != null) {
      ui.itemPick = '';
      sfx('click'); render(); return;
    }
    if (ds.fcResetPrefs != null) {
      DB.diff = 'easy';
      if (GP) GP.setSpeed('slow');
      DB.speed = 'slow';
      DB.fast = false;
      save();
      toast('已恢复默认：挑战难度简单 · 速度慢');
      sfx('click');
      render(); return;
    }
    if (ds.fcDiffOpt && R.DIFFS[ds.fcDiffOpt]) {
      DB.diff = ds.fcDiffOpt;
      save();
      toast('挑战难度：' + R.DIFFS[DB.diff].label);
      sfx('click');
      render(); return;
    }
    if (ds.fcSpeedOpt && SPEEDS[ds.fcSpeedOpt]) {
      const next = ds.fcSpeedOpt;
      if (GP) GP.setSpeed(next);
      DB.speed = next;
      DB.fast = next === 'fast';
      save();
      toast('游戏速度：' + SPEEDS[next].label);
      sfx('click');
      refreshSpeedUi();
      return;
    }
    if (ds.fcSpeedCycle != null) {
      const order = ['slow', 'normal', 'fast'];
      const cur = SPEEDS[DB.speed] ? DB.speed : 'slow';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      if (GP) GP.setSpeed(next);
      DB.speed = next;
      DB.fast = next === 'fast';
      save();
      toast('游戏速度：' + SPEEDS[next].label);
      sfx('click');
      refreshSpeedUi();
      return;
    }
    if (ds.fcRulesOpen != null) { ui.rulesOpen = true; sfx('click'); render(); return; }
    if (ds.fcRulesClose != null) { ui.rulesOpen = false; sfx('click'); render(); return; }
    if (ds.fcCreate != null) {
      createRoom();
      sfx('open');
      render();
      return;
    }
    if (ds.fcInviteOpen != null) { ui.inviteOpen = true; ui.inviteSel = {}; render(); return; }
    if (ds.fcInviteClose != null) { ui.inviteOpen = false; ui.inviteSel = {}; render(); return; }
    if (ds.fcInviteToggle) {
      const id = String(ds.fcInviteToggle);
      if (!ui.inviteSel) ui.inviteSel = {};
      if (ui.inviteSel[id]) delete ui.inviteSel[id]; else ui.inviteSel[id] = 1;
      sfx('click'); render(); return;
    }
    if (ds.fcInviteAll != null) {
      const r = room();
      if (r) {
        const occ = {};
        r.seats.forEach(function (s) { if (s && s.kind === 'contact' && (s.state === 'pending' || s.state === 'accepted')) occ[s.contactId] = 1; });
        const avail = contactList().filter(function (c) { return !occ[c.id]; });
        const sel = ui.inviteSel || (ui.inviteSel = {});
        const allOn = avail.length && avail.every(function (c) { return !!sel[c.id]; });
        if (allOn) avail.forEach(function (c) { delete sel[c.id]; });
        else avail.forEach(function (c) { sel[c.id] = 1; });
      }
      sfx('click'); render(); return;
    }
    if (ds.fcInviteSelected != null) {
      inviteContacts(Object.keys(ui.inviteSel || {}));
      ui.inviteSel = {};
      ui.inviteOpen = false;
      save();
      render(); return;
    }
    if (ds.fcReinvite != null) { reinviteSeat(Number(ds.fcReinvite)); render(); return; }
    if (ds.fcAi != null) { addAiSeat(); render(); return; }
    if (ds.fcKick != null) { kickSeat(Number(ds.fcKick)); render(); return; }
    if (ds.fcStart != null) {
      if (startGame()) render();
      return;
    }
    if (ds.fcDissolve != null) { ui.confirm = 'close'; render(); return; }
    if (ds.fcDissolveConfirm != null) {
      dissolveRoom();
      resetGameUi();
      render();
      toast('房间已关闭');
      sfx('click');
      return;
    }
    if (ds.fcConfirmCancel != null) { ui.confirm = ''; sfx('click'); render(); return; }
    if (ds.fcEndgame != null) { ui.confirm = 'end'; render(); return; }
    if (ds.fcEndgameConfirm != null) {
      endCurrentGame();
      render();
      toast('已结束本局');
      return;
    }
    if (ds.fcRoll != null) { userRoll(); return; }
    if (ds.fcAgain != null) {
      if (startGame()) render();
      else { ui.confirm = ''; render(); }
      return;
    }
    if (ds.fcBackRoom != null) { backToRoom(); render(); return; }
    if (ds.fcSend != null) { sendResultToChat(false); return; }
  }

  /* ---------------- 面板注册 / 生命周期 ---------------- */
  function build(el) {
    teardown();
    DB = null;
    load();
    settleIfNeeded();
    ui.busy = false; ui.rolling = false; ui.aiPending = false; ui.lastMove = null;
    ui.inviteOpen = false; ui.inviteSel = {}; ui.rulesOpen = false; ui.confirm = '';
    ui.lockHeld = false; ui.readonly = false; ui.releaseLock = null;
    ui.modalSig = ''; ui.chromeSig = '';
    lastViewKey = '';
    appRoot = el;
    appRoot.innerHTML = '';
    appRoot.onclick = function (e) {
      const seq = sfxTick;
      onRootClick(e);
      if (sfxTick !== seq) return;
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && !b.disabled) sfx('click');
    };
    startLockWatch();
    tryLock(function (ok) {
      if (!appRoot) return;
      if (!ok) toast('另一个窗口正在操作飞行棋，本窗口只读');
      render();
    });
    render();
    syncMusic();
  }
  function teardown() {
    clearTimers();
    clearInviteTimer();
    stopLockWatch();
    dropLock();
    if (appRoot) appRoot.onclick = null;
    appRoot = null;
    ui.busy = false; ui.rolling = false; ui.aiPending = false; ui.lastMove = null;
    ui.inviteOpen = false; ui.inviteSel = {}; ui.rulesOpen = false; ui.confirm = '';
    ui.lockHeld = false; ui.readonly = false; ui.releaseLock = null;
    ui.modalSig = ''; ui.chromeSig = '';
    lastViewKey = '';
  }

  H.register('flychess', { title: '飞行棋', build: build });
  window.addEventListener('yanio:panel-close', teardown);
  window.addEventListener('pagehide', function () { stopLockWatch(); dropLock(); teardown(); });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    DB = null;
    try { load(); } catch (err) {}
    try {
      if (appRoot && appRoot.isConnected) {
        if (ui.readonly || !ui.lockHeld) {
          tryLock(function (ok) { if (ok && isActive()) render(); });
        } else render();
      }
    } catch (err) {}
  });
  /* 邀请到点后台处理：关掉飞行棋面板后也按 due 决定同意 / 婉拒，重开直接看到结果 */
  function flyAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('flychess')); } catch (e) { return false; } }
  let flyInviteBgTimer = 0;
  function flyInviteDue() {
    try {
      const d = load(); const r = d && d.room;
      if (!r || r.game) return 0;
      let due = 0;
      for (let i = 0; i < ROOM_SEATS; i++) {
        const s = r.seats[i];
        if (s && s.kind === 'contact' && s.state === 'pending') {
          const t = Number(s.due) || 0;
          if (t > 0 && (!due || t < due)) due = t;
        }
      }
      return due;
    } catch (e) { return 0; }
  }
  function scheduleFlyInviteBg(soon) {
    if (flyInviteBgTimer) { clearTimeout(flyInviteBgTimer); flyInviteBgTimer = 0; }
    if (flyAppOff() || isActive()) return;
    const due = flyInviteDue();
    if (!due) return;
    let wait = Math.max(150, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 150);
    flyInviteBgTimer = setTimeout(function () {
      flyInviteBgTimer = 0;
      try { flyInviteBgRun(); } catch (e) {}
    }, wait);
  }
  function flyInviteBgRun() {
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('fly-invite', flyInviteBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleFlyInviteBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    flyInviteBgRunLocked();
  }
  function flyInviteBgRunLocked() {
    if (flyAppOff() || isActive()) { scheduleFlyInviteBg(); return; }
    try { if (tickInvites()) save(); } catch (e) {}
    scheduleFlyInviteBg();
  }
  try { scheduleFlyInviteBg(); } catch (e) {}
  setTimeout(function () { try { flyInviteBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { try { flyInviteBgRun(); } catch (e) {} } });
  window.addEventListener('focus', function () { try { flyInviteBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { flyInviteBgRun(); } catch (e) {} });
  window.addEventListener('storage', function (e) { if (e && e.key === KEY) { try { scheduleFlyInviteBg(true); } catch (err) {} } });
  window.addEventListener('yanio-state-write', function (e) { if (e && e.detail && e.detail.key === KEY) { try { scheduleFlyInviteBg(); } catch (err) {} } });
  window.addEventListener('yanio:panel-close', function () { setTimeout(function () { try { scheduleFlyInviteBg(true); } catch (e) {} }, 0); });
})();
