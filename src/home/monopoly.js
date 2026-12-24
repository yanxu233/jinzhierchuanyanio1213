/* yanio · 桌面第三页：大富翁
   开房间 → 拉通讯录联系人（对方同意 / 拒绝 / 随机路人补位）→ 掷骰子买地升级收租。
   联系人的所有选择（买地 / 升级 / 抽卡事件）只用随机数，不做策略判断；
   房间 / 对局 / 战绩写 yanio.monopoly.v1；不引依赖，纯前端 classic script。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const S = Y.store || {};
  const esc = H.esc;
  const KEY = 'yanio.monopoly.v1';
  const R = window.MonopolyCore;
  if (!R) throw new Error('MonopolyCore 未加载');

  const ROOM_SEATS = 3;
  const DICE_FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const AI_NAMES = ['阿澈', '小满', '知夏', '北北', '南枝', '阿遥', '栗子', '十一'];
  const ACCEPT_LINES = ['好呀，带我上桌。', '行，正好想玩一局。', '收到，我找个好位置。', '可以，别收我太多租～'];
  const REJECT_LINES = ['今天有点忙，下次吧。', '我先看看你们玩，改天来。', '手头还有事，不坐啦～'];
  const NO_ROOM_TIP = '先开一个房间再邀请联系人。';

  let DB = null;
  const UI = {
    root: null, inviteOpen: false, inviteSel: {}, confirm: '',
    lockHeld: false, readonly: false, releaseLock: null, lastRollAt: 0
  };
  let timers = [];
  let gen = 0;
  let lockWatch = null;

  function toast(msg) {
    try { if (typeof H.toast === 'function') H.toast(msg, 2200); } catch (e) {}
  }
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function money(n) { return '¥' + Math.round(Number(n) || 0); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateLabel(ts) {
    const d = new Date(Number(ts) || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function genCode() { return String(100000 + Math.floor(Math.random() * 900000)); }

  /* ---------------- 存储 ---------------- */
  function defaultData() {
    return {
      v: 1,
      sound: true,
      stats: { games: 0, wins: 0, losses: 0, bestWorth: 0, streak: 0, bestStreak: 0 },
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
  function normGame(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.phase !== 'play' && raw.phase !== 'over') return null;
    if (!Array.isArray(raw.players)) return null;
    const src = raw.players.slice(0, R.MAX_PLAYERS);
    if (src.length < 2) return null;
    const players = src.map(function (x, i) {
      if (!x || typeof x !== 'object') return null;
      return {
        seat: i,
        name: String(x.name || (i === 0 ? '我' : ('玩家 ' + (i + 1)))).slice(0, 24),
        isUser: i === 0,
        contactId: i === 0 ? '' : String(x.contactId || ''),
        color: R.PLAYER_COLORS[i % R.PLAYER_COLORS.length],
        cash: Math.max(0, Math.min(99999999, Math.round(Number(x.cash) || 0))),
        pos: ((Math.trunc(Number(x.pos) || 0) % R.BOARD.length) + R.BOARD.length) % R.BOARD.length,
        jail: x.jail > 0 ? 1 : 0,
        bankrupt: !!x.bankrupt
      };
    });
    if (players.some(function (p) { return !p; })) return null;
    const game = {
      phase: raw.phase, players: players, owners: {}, levels: {},
      turnIndex: 0, turnCount: Math.max(0, Math.trunc(Number(raw.turnCount) || 0)),
      dice: null, rollAt: Number(raw.rollAt) || 0, pending: null,
      log: Array.isArray(raw.log) ? raw.log.slice(-60).map(String).filter(Boolean) : [],
      winner: null, userWin: undefined,
      startedAt: Number(raw.startedAt) || Date.now(),
      endedAt: raw.endedAt ? Number(raw.endedAt) : null,
      settled: !!raw.settled
    };
    if (Array.isArray(raw.dice) && raw.dice.length === 2) {
      game.dice = raw.dice.map(function (v) { return Math.max(1, Math.min(6, Math.trunc(Number(v)) || 1)); });
    }
    if (raw.owners && typeof raw.owners === 'object') {
      Object.keys(raw.owners).forEach(function (k) {
        const ti = Number(k);
        if (!(ti >= 0 && ti < R.BOARD.length)) return;
        if (!R.isBuyable(R.BOARD[ti])) return;
        const oi = Number(raw.owners[k]);
        if (Number.isInteger(oi) && oi >= 0 && oi < players.length) game.owners[ti] = oi;
      });
    }
    if (raw.levels && typeof raw.levels === 'object') {
      Object.keys(raw.levels).forEach(function (k) {
        const ti = Number(k);
        if (game.owners[ti] == null) return;
        const lv = Math.max(0, Math.min(R.MAX_LEVEL, Math.trunc(Number(raw.levels[k]) || 0)));
        if (lv) game.levels[ti] = lv;
      });
    }
    let ti = Math.trunc(Number(raw.turnIndex));
    if (!(ti >= 0 && ti < players.length) || players[ti].bankrupt) {
      ti = players.findIndex(function (p) { return !p.bankrupt; });
      if (ti < 0) ti = 0;
    }
    game.turnIndex = ti;
    if (raw.pending && typeof raw.pending === 'object' && game.phase === 'play') {
      const pi = Number(raw.pending.player), pt = Number(raw.pending.tile);
      if (pi === 0 && players[0] && !players[0].bankrupt && pt >= 0 && pt < R.BOARD.length &&
          ['buy', 'upgrade'].indexOf(raw.pending.type) >= 0) {
        game.pending = { type: raw.pending.type, player: 0, tile: pt };
      }
    }
    if (raw.winner != null) {
      const wi = Number(raw.winner);
      if (Number.isInteger(wi) && wi >= 0 && wi < players.length) game.winner = wi;
    }
    if (typeof raw.userWin === 'boolean') game.userWin = raw.userWin;
    else if (game.phase === 'over' && game.winner != null) game.userWin = game.winner === 0;
    if (game.phase === 'over' && game.winner == null) {
      const active = players.map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return !x.p.bankrupt; });
      let best = active.length ? active[0].i : 0;
      active.forEach(function (x) { if (R.netWorth(game, x.i) > R.netWorth(game, best)) best = x.i; });
      game.winner = best;
      game.userWin = best === 0;
    }
    return game;
  }
  function normRoom(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const room = {
      code: String(raw.code || genCode()).replace(/[^0-9A-Za-z]/g, '').slice(0, 8) || genCode(),
      createdAt: Number(raw.createdAt) || Date.now(),
      seats: [null, null, null],
      log: Array.isArray(raw.log) ? raw.log.slice(-12).map(function (x) {
        if (x && typeof x === 'object') return { at: Number(x.at) || Date.now(), text: String(x.text || '') };
        return { at: Date.now(), text: String(x || '') };
      }).filter(function (x) { return !!x.text; }) : [],
      game: null
    };
    if (Array.isArray(raw.seats)) {
      for (let i = 0; i < ROOM_SEATS; i++) room.seats[i] = normSeat(raw.seats[i]);
    }
    if (raw.game) room.game = normGame(raw.game);
    return room;
  }
  function normHistory(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (x) { return x && typeof x === 'object'; }).slice(-20).map(function (x) {
      return {
        at: Number(x.at) || 0,
        code: String(x.code || ''),
        winnerName: String(x.winnerName || ''),
        userWin: !!x.userWin,
        turns: Math.max(0, Math.trunc(Number(x.turns) || 0)),
        userWorth: Math.max(0, Math.round(Number(x.userWorth) || 0)),
        players: Array.isArray(x.players) ? x.players.slice(0, 4).map(function (p) {
          return { name: String(p && p.name || ''), worth: Math.max(0, Math.round(Number(p && p.worth) || 0)) };
        }) : []
      };
    });
  }
  function norm(v) {
    const out = defaultData();
    if (!v || typeof v !== 'object') return out;
    out.sound = v.sound !== false;
    const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
    out.stats = {
      games: Math.max(0, Math.trunc(Number(st.games) || 0)),
      wins: Math.max(0, Math.trunc(Number(st.wins) || 0)),
      losses: Math.max(0, Math.trunc(Number(st.losses) || 0)),
      bestWorth: Math.max(0, Math.round(Number(st.bestWorth) || 0)),
      streak: Math.max(0, Math.trunc(Number(st.streak) || 0)),
      bestStreak: Math.max(0, Math.trunc(Number(st.bestStreak) || 0))
    };
    out.history = normHistory(v.history);
    if (v.room) out.room = normRoom(v.room);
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
  let AC = null;
  function sysSound() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) return { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
      }
    } catch (e) {}
    return { on: true, vol: 65 };
  }
  function soundOn() {
    if (DB && DB.sound === false) return false;
    const sys = sysSound();
    return sys.on && sys.vol > 0;
  }
  function soundVol() {
    const sys = sysSound();
    if (!sys.on || !(sys.vol > 0)) return 0;
    return Math.min(1.2, sys.vol / 65);
  }
  function ac() {
    if (!soundOn()) return null;
    try {
      if (!AC) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        AC = new C();
      }
      if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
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
        for (let i = 0; i < 5; i++) noise(0.04, { filter: 'bandpass', freq: 1800 + i * 220, vol: 0.07 - i * 0.008, at: i * 0.045 });
        tone(260, 0.09, { type: 'triangle', to: 180, vol: 0.05, at: 0.22 });
        break;
      case 'buy':
        tone(523, 0.11, { type: 'triangle', vol: 0.06 });
        tone(784, 0.16, { type: 'triangle', vol: 0.06, at: 0.09 });
        break;
      case 'upgrade':
        [660, 880, 1100].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', vol: 0.055, at: i * 0.07 }); });
        break;
      case 'pay':
        tone(330, 0.12, { type: 'sawtooth', to: 240, vol: 0.04 });
        tone(220, 0.18, { type: 'triangle', to: 160, vol: 0.055, at: 0.08 });
        break;
      case 'event':
        [523, 659, 784].forEach(function (f, i) { tone(f, 0.14, { vol: 0.05, at: i * 0.06 }); });
        break;
      case 'jail':
        noise(0.16, { filter: 'lowpass', freq: 420, vol: 0.1 });
        tone(170, 0.24, { type: 'sawtooth', to: 95, vol: 0.055 });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.2, { type: 'triangle', vol: 0.08, at: i * 0.11 }); });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.07, at: i * 0.12 }); });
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
  const PERSON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.2"/><path d="M5.6 20c.8-3.9 3.3-5.9 6.4-5.9s5.6 2 6.4 5.9"/></svg>';
  function avatarHtml(name, avatar, extra) {
    const cls = 'mp-ava' + (extra ? ' ' + extra : '') + (avatar ? ' has-img' : '');
    if (avatar) return '<span class="' + cls + '" style="background-image:url(\'' + esc(avatar) + '\')" role="img" aria-label="' + esc(name || '头像') + '"></span>';
    return '<span class="' + cls + '" aria-hidden="true">' + PERSON_SVG + '</span>';
  }
  function playerAvatar(p) {
    return p && p.isUser ? myAvatar() : (p && p.contactId ? contactAvatar(p.contactId) : '');
  }

  /* ---------------- 房间 / 邀请 ---------------- */
  function room() { return load().room; }
  function pushRoomLog(r, text) {
    if (!r) return;
    if (!Array.isArray(r.log)) r.log = [];
    r.log.push({ at: Date.now(), text: String(text || '') });
    if (r.log.length > 12) r.log = r.log.slice(-12);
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
  function seatReady(s) {
    return !!(s && (s.kind === 'ai' || (s.kind === 'contact' && s.state === 'accepted')));
  }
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
  function createRoom() {
    const d = load();
    d.room = {
      code: genCode(), createdAt: Date.now(), seats: [null, null, null],
      log: [], game: null
    };
    pushRoomLog(d.room, '房间已创建，拉一位联系人就能开局。');
    save();
    return d.room;
  }
  function dissolveRoom() {
    const d = load();
    if (!d.room) return false;
    d.room = null;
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
    r.seats[slot] = {
      kind: 'contact', contactId: String(cid), name: name,
      state: 'pending', invitedAt: now, due: now + randInt(1200, 2500)
    };
    pushRoomLog(r, '已向 ' + name + ' 发出邀请，等待回应…');
    save();
    if (!silent) { toast('已邀请 ' + name); sfx('invite'); }
    return true;
  }
  function inviteContacts(ids) {
    const r = room();
    if (!r) { toast(NO_ROOM_TIP); return; }
    if (r.game) { toast('对局进行中，先结束本局再邀请'); return; }
    const list = contactList();
    const order = list.map(function (c) { return c.id; }).filter(function (id) { return ids && ids.indexOf(id) >= 0; });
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
    s.due = now + randInt(1200, 2500);
    pushRoomLog(r, '再次邀请 ' + name + '，等待回应…');
    save();
    toast('已重新邀请 ' + name);
    sfx('invite');
    return true;
  }
  function addAiSeat() {
    const r = room();
    if (!r) { toast(NO_ROOM_TIP); return false; }
    if (r.game) { toast('对局进行中，先结束本局再补位'); return false; }
    const slot = emptySeatIndex(r);
    if (slot < 0) { toast('房间已经坐满了（最多 4 人）'); return false; }
    const used = r.seats.filter(Boolean).map(function (s) { return seatName(s); });
    let base = pick(AI_NAMES);
    let name = '路人·' + base;
    let n = 2;
    while (used.indexOf(name) >= 0) { name = '路人·' + base + ' ' + n; n++; }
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
    const name = seatName(r.seats[idx]);
    r.seats[idx] = null;
    pushRoomLog(r, name + ' 离开了房间。');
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
      if (!s.due) s.due = now + 1800;
      if (s.due <= now && resolveSeat(r, s)) changed = true;
    }
    return changed;
  }
  function nextInviteDue(r) {
    if (!r || r.game) return 0;
    let due = 0;
    for (let i = 0; i < ROOM_SEATS; i++) {
      const s = r.seats[i];
      if (s && s.kind === 'contact' && s.state === 'pending') {
        const d = Number(s.due) || 0;
        if (d && (!due || d < due)) due = d;
      }
    }
    return due;
  }

  /* ---------------- 对局开始 / 结算 ---------------- */
  function startGame() {
    const r = room();
    if (!r) { toast(NO_ROOM_TIP); return false; }
    const ready = readyOpponents(r);
    if (!ready.length) { toast('至少需要 1 位联系人同意（或叫随机路人补位）'); return false; }
    const opponents = [];
    r.seats.forEach(function (s) {
      if (!seatReady(s)) return;
      opponents.push({ name: seatName(s), contactId: s.kind === 'contact' ? s.contactId : '' });
    });
    r.game = R.createGame(opponents, { userName: myName(), now: Date.now(), rng: Math.random });
    pushRoomLog(r, '新对局开始：你 + ' + ready.length + ' 位对手。');
    UI.lastRollAt = r.game.rollAt || 0;
    save();
    sfx('open');
    return true;
  }
  function settleIfNeeded() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.phase !== 'over' || g.settled) return false;
    g.settled = true;
    const st = d.stats;
    const won = !!g.userWin;
    st.games += 1;
    if (won) { st.wins += 1; st.streak += 1; } else { st.losses += 1; st.streak = 0; }
    st.bestStreak = Math.max(st.bestStreak || 0, st.streak);
    const userWorth = R.netWorth(g, 0);
    st.bestWorth = Math.max(st.bestWorth || 0, userWorth);
    const winner = g.winner != null ? g.players[g.winner] : null;
    const entry = {
      at: Date.now(), code: r.code,
      winnerName: winner ? winner.name : (won ? '你' : ''),
      userWin: won, turns: g.turnCount || 0, userWorth: userWorth,
      players: g.players.map(function (p, i) {
        return { name: p.name, worth: R.netWorth(g, i) };
      })
    };
    if (!Array.isArray(d.history)) d.history = [];
    d.history.push(entry);
    if (d.history.length > 20) d.history = d.history.slice(-20);
    pushRoomLog(r, '对局结束：' + (winner ? winner.name : '') + ' 获胜（' + g.turnCount + ' 回合）。');
    save();
    return true;
  }
  function buildReport(r, g) {
    const winner = g.winner != null ? g.players[g.winner] : null;
    const lines = ['大富翁 · 房间 #' + (r ? r.code : ''), '结果：' + (winner ? winner.name + ' 获胜' : '已结束') + ' · ' + (g.turnCount || 0) + ' 回合'];
    g.players.forEach(function (p, i) {
      lines.push((p.isUser ? '我' : p.name) + '：现金 ' + money(p.cash) + ' · 总资产 ' + money(R.netWorth(g, i)) + (p.bankrupt ? ' · 已破产' : ''));
    });
    return lines.join('\n');
  }
  function copyReport() {
    const r = room();
    const g = r && r.game;
    if (!g) { toast('还没有对局'); return; }
    const text = buildReport(r, g);
    const done = function () { toast('战报已复制'); };
    const fallback = function () {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand && document.execCommand('copy');
        ta.remove();
        if (ok) toast('战报已复制'); else toast(text);
      } catch (e) { toast(text); }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  /* ---------------- 对局行动 ---------------- */
  function resolveLanding(g, pIdx, isBot) {
    const p = g.players[pIdx];
    if (!p || p.bankrupt || g.phase === 'over') return;
    const tile = R.tileAt(p.pos);
    if (!tile) return;
    const who = isBot ? p.name : '你';
    if (tile.type === 'prop' || tile.type === 'station') {
      const owner = g.owners[tile.i];
      if (owner == null) {
        if (p.cash < tile.price) {
          R.log(g, who + ' 停在「' + tile.name + '」，但余额不足 ' + tile.price + ' 元，没买成。');
          return;
        }
        if (isBot) {
          if (R.botWantsBuy(Math.random)) {
            R.buyProperty(g, pIdx, tile.i);
            sfx('buy');
          } else {
            R.log(g, who + ' 看了看「' + tile.name + '」，随机决定不买。');
            sfx('click');
          }
        } else {
          g.pending = { type: 'buy', player: pIdx, tile: tile.i };
          R.log(g, '停在「' + tile.name + '」，等你决定是否买下（' + tile.price + ' 元）。');
        }
        return;
      }
      if (owner === pIdx) {
        const lvl = R.levelOf(g, tile.i);
        if (tile.type === 'prop' && lvl < R.MAX_LEVEL && p.cash >= tile.upgrade) {
          if (isBot) {
            if (R.botWantsUpgrade(Math.random)) {
              R.upgradeProperty(g, pIdx, tile.i);
              sfx('upgrade');
            } else {
              R.log(g, who + ' 回到「' + tile.name + '」，随机决定先不升级。');
              sfx('click');
            }
          } else {
            g.pending = { type: 'upgrade', player: pIdx, tile: tile.i };
            R.log(g, '回到自己的「' + tile.name + '」，等你决定是否升级（' + tile.upgrade + ' 元）。');
          }
        } else if (tile.type === 'prop' && lvl >= R.MAX_LEVEL) {
          R.log(g, who + ' 回到「' + tile.name + '」，已经是满级了。');
        } else if (tile.type === 'station') {
          R.log(g, who + ' 回到自己的「' + tile.name + '」，车站不升级。');
        } else {
          R.log(g, who + ' 回到自己的「' + tile.name + '」，休息一下。');
        }
        return;
      }
      const rent = R.rentOf(g, tile.i);
      const ownerName = g.players[owner] ? g.players[owner].name : '对方';
      const paid = R.charge(g, pIdx, rent, owner);
      R.log(g, who + ' 停在 ' + ownerName + ' 的「' + tile.name + '」，支付租金 ' + paid + ' / ' + rent + ' 元。');
      sfx('pay');
      return;
    }
    if (tile.type === 'tax') {
      R.log(g, who + ' 交所得税 ' + R.TAX + ' 元。');
      const paid = R.charge(g, pIdx, R.TAX, null);
      if (paid < R.TAX) R.log(g, who + ' 余额不足，只付了 ' + paid + ' 元。');
      sfx('pay');
      return;
    }
    if (tile.type === 'chance' || tile.type === 'fate') {
      R.log(g, who + ' 抽了一张' + (tile.type === 'chance' ? '机会' : '命运') + '卡。');
      R.applyEvent(g, pIdx, Math.random);
      sfx('event');
      return;
    }
    if (tile.type === 'police') {
      p.pos = 5;
      p.jail = 1;
      R.log(g, who + ' 被巡警带去监狱，下回合暂停。');
      sfx('jail');
      return;
    }
    if (tile.type === 'jail') { R.log(g, who + ' 只是路过监狱，探望了一下。'); return; }
    if (tile.type === 'parking') { R.log(g, who + ' 在免费停车场歇了一会儿。'); return; }
    if (tile.type === 'start') {
      p.cash += 300;
      R.log(g, who + ' 正好停在起点，额外领取 300 元。');
      sfx('buy');
    }
  }
  function userRoll() {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || g.pending) return;
    const p = R.currentPlayer(g);
    if (!p || !p.isUser || p.jail > 0) return;
    const dice = R.rollDice(Math.random);
    g.dice = dice;
    g.rollAt = Date.now();
    const steps = dice[0] + dice[1];
    const moved = R.moveBy(p.pos, steps);
    p.pos = moved.pos;
    R.log(g, '你 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + R.PASS_GO + ' 元。' : '。'));
    if (moved.passedStart) p.cash += R.PASS_GO;
    sfx('dice');
    resolveLanding(g, 0, false);
    if (g.phase !== 'over' && !g.pending) R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
  }
  function botTurn() {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || g.pending) return;
    const idx = g.turnIndex;
    const p = g.players[idx];
    if (!p || p.isUser || p.bankrupt) return;
    const dice = R.rollDice(Math.random);
    g.dice = dice;
    g.rollAt = Date.now();
    const steps = dice[0] + dice[1];
    const moved = R.moveBy(p.pos, steps);
    p.pos = moved.pos;
    R.log(g, p.name + ' 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + R.PASS_GO + ' 元。' : '。'));
    if (moved.passedStart) p.cash += R.PASS_GO;
    sfx('dice');
    resolveLanding(g, idx, true);
    if (g.phase !== 'over' && !g.pending) R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
  }
  function userDecide(yes) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || !g.pending) return;
    const pd = g.pending;
    if (!pd || pd.player !== 0) return;
    const p = g.players[0];
    const tile = R.tileAt(pd.tile);
    if (!tile) { g.pending = null; return; }
    if (pd.type === 'buy') {
      if (yes) {
        if (R.buyProperty(g, 0, pd.tile)) { toast('买下了「' + tile.name + '」'); sfx('buy'); }
        else { toast('余额不足，没买成'); sfx('click'); }
      } else {
        R.log(g, '你决定先不买「' + tile.name + '」。');
        sfx('click');
      }
    } else if (pd.type === 'upgrade') {
      if (yes) {
        if (R.upgradeProperty(g, 0, pd.tile)) { toast('「' + tile.name + '」升级成功'); sfx('upgrade'); }
        else { toast('余额不足，没升成'); sfx('click'); }
      } else {
        R.log(g, '你决定先不升级「' + tile.name + '」。');
        sfx('click');
      }
    }
    g.pending = null;
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
  }

  /* ---------------- 定时器 / 多标签互斥 ---------------- */
  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
  }
  function later(ms, fn) {
    const my = gen;
    const id = setTimeout(function () {
      timers = timers.filter(function (x) { return x !== id; });
      if (my !== gen) return;
      fn();
    }, Math.max(40, ms));
    timers.push(id);
    return id;
  }
  function isActive() {
    return !!(H.current === 'monopoly' && UI.root && document.contains(UI.root) && H.panel && !H.panel.hidden);
  }
  function tryLock(cb) {
    const has = !!(navigator.locks && typeof navigator.locks.request === 'function');
    if (UI.lockHeld) { if (cb) cb(true); return; }
    if (!has) { UI.lockHeld = true; UI.readonly = false; if (cb) cb(true); return; }
    try {
      navigator.locks.request('yanio-monopoly-active', { ifAvailable: true }, function (lock) {
        if (!lock) {
          UI.lockHeld = false; UI.readonly = true;
          if (cb) cb(false);
          return;
        }
        if (!isActive()) { UI.lockHeld = false; UI.readonly = false; return; }
        UI.lockHeld = true; UI.readonly = false;
        if (isActive()) renderRoot();
        if (cb) cb(true);
        return new Promise(function (resolve) {
          UI.releaseLock = function () {
            UI.lockHeld = false; UI.readonly = false; UI.releaseLock = null; resolve();
          };
        });
      }).catch(function () { UI.lockHeld = true; UI.readonly = false; if (cb) cb(true); });
    } catch (e) {
      UI.lockHeld = true; UI.readonly = false; if (cb) cb(true);
    }
  }
  function dropLock() {
    if (UI.releaseLock) { const fn = UI.releaseLock; try { fn(); } catch (e) {} }
    UI.lockHeld = false; UI.readonly = false;
  }
  function startLockWatch() {
    if (lockWatch) return;
    lockWatch = setInterval(function () {
      if (!UI.root) return;
      if (UI.lockHeld && !isActive()) { dropLock(); return; }
      if (UI.readonly && isActive()) {
        tryLock(function (ok) { if (ok && isActive()) renderRoot(); });
      }
    }, 1000);
  }
  function stopLockWatch() {
    if (lockWatch) { clearInterval(lockWatch); lockWatch = null; }
  }
  function schedule() {
    clearTimers();
    if (!isActive() || !UI.lockHeld || UI.readonly) return;
    const r = room();
    if (!r) return;
    if (!r.game) {
      const due = nextInviteDue(r);
      if (due) {
        later(due - Date.now() + 35, function () {
          if (!isActive()) return;
          if (tickInvites()) save();
          renderRoot();
        });
      }
      return;
    }
    const g = r.game;
    if (g.phase !== 'play') return;
    const p = R.currentPlayer(g);
    if (!p || p.bankrupt) return;
    if (p.jail > 0) {
      later(750, function () {
        if (!isActive()) return;
        const rr = room();
        const gg = rr && rr.game;
        if (!gg || gg.phase !== 'play' || gg.pending) return;
        const res = R.beginTurn(gg);
        if (res && res.skipped && res.playerIndex === 0) toast('你在监狱里暂停了一回合');
        sfx('jail');
        save();
        renderRoot();
      });
      return;
    }
    if (g.pending) return;
    if (!p.isUser) {
      later(850 + Math.random() * 550, function () {
        if (!isActive()) return;
        botTurn();
        save();
        renderRoot();
      });
    }
  }

  /* ---------------- 界面：元件 ---------------- */
  function soundBtnHtml() {
    const local = !(DB && DB.sound === false);
    const sys = sysSound();
    const audible = local && sys.on && sys.vol > 0;
    let label = '音效开';
    if (!local) label = '音效关';
    else if (!sys.on) label = '系统静音';
    else if (!(sys.vol > 0)) label = '系统音量为0';
    return '<button class="mp-sound-btn' + (audible ? ' on' : ' off') + '" type="button" data-mp-sound aria-pressed="' + (local ? 'true' : 'false') + '" aria-label="' + (local ? '关闭大富翁音效' : '开启大富翁音效') + '"><span>♪</span><em>' + label + '</em></button>';
  }
  function statBox(label, value) {
    return '<div class="mp-stat"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  function renderTile(tile, g) {
    const pos = R.tilePos(tile.i);
    const owner = g.owners[tile.i];
    const lv = R.levelOf(g, tile.i);
    const cls = ['mp-tile', 'is-' + tile.type];
    if (tile.i % 5 === 0) cls.push('corner');
    if (owner != null) cls.push('owned');
    const tokens = g.players.map(function (p, idx) {
      if (p.pos !== tile.i || p.bankrupt) return '';
      const ava = playerAvatar(p);
      const on = idx === g.turnIndex && g.phase !== 'over';
      const tstyle = '--pc:' + esc(p.color || '#c45b4d') + (ava ? ';background-image:url(\'' + esc(ava) + '\')' : '');
      return '<span class="mp-token' + (on ? ' on' : '') + (ava ? ' has-img' : '') + '" style="' + tstyle + '" title="' + esc(p.name) + '">' + (ava ? '' : esc((p.name || '?').slice(0, 1))) + '</span>';
    }).join('');
    if (tokens) cls.push('has-tokens');
    let style = 'grid-row:' + pos[0] + ';grid-column:' + pos[1];
    if (tile.type === 'prop') style += ';--g:' + R.GROUP_COLORS[tile.group];
    if (owner != null && g.players[owner]) style += ';--oc:' + g.players[owner].color;
    let inner = '';
    if (tile.type === 'prop') {
      inner += '<span class="mp-tile-name">' + esc(tile.short) + '</span><small class="mp-tile-price">¥' + tile.price + '</small>';
      if (lv > 0) inner += '<span class="mp-tile-lv" aria-label="等级 ' + lv + '">' + '★'.repeat(lv) + '</span>';
    } else if (tile.type === 'station') {
      inner += '<span class="mp-tmark">' + esc(tile.mark || '站') + '</span><b class="mp-tile-name">' + esc(tile.short) + '</b><small class="mp-tile-price">¥' + tile.price + '</small>';
    } else {
      inner += '<span class="mp-tmark">' + esc(tile.mark || '') + '</span><b class="mp-tile-name">' + esc(tile.short) + '</b>';
      if (tile.type === 'start') inner += '<small class="mp-tile-price">+1500</small>';
      else if (tile.type === 'jail') inner += '<small class="mp-tile-sub">探监</small>';
      else if (tile.type === 'tax') inner += '<small class="mp-tile-price">-300</small>';
      else if (tile.type === 'police') inner += '<small class="mp-tile-sub">去监狱</small>';
    }
    if (owner != null) inner += '<span class="mp-owner-dot" aria-hidden="true"></span>';
    if (tokens) inner += '<span class="mp-tokens">' + tokens + '</span>';
    return '<div class="' + cls.join(' ') + '" style="' + style + '" title="' + esc(tile.name) + '">' + inner + '</div>';
  }

  function renderCenter(r, g, fresh) {
    const p = R.currentPlayer(g);
    if (g.phase === 'over') {
      const winner = g.winner != null ? g.players[g.winner] : null;
      const win = !!g.userWin;
      return '<div class="mp-center mp-result ' + (win ? 'win' : 'lose') + '">' +
        '<span class="mp-res-k">对局结束</span>' +
        '<b class="mp-res-title">' + (win ? '你赢了' : '你输了') + '</b>' +
        '<span class="mp-res-sub">' + (winner ? esc(winner.name) + ' 获胜' : '对局结束') + ' · ' + (g.turnCount || 0) + ' 回合</span>' +
        '<span class="mp-res-cash">你的总资产 ' + money(R.netWorth(g, 0)) + '</span>' +
        '<div class="mp-res-actions">' +
          '<button class="mp-btn primary sm" type="button" data-mp-again>再来一局</button>' +
          '<button class="mp-btn sm" type="button" data-mp-back-room>回房间</button>' +
          '<button class="mp-btn sm ghost" type="button" data-mp-copy>复制战报</button>' +
        '</div>' +
      '</div>';
    }
    const isMe = !!(p && p.isUser);
    const pending = g.pending;
    let body = '';
    if (pending && isMe) {
      const tile = R.tileAt(pending.tile);
      const lvl = R.levelOf(g, pending.tile);
      if (tile && pending.type === 'buy') {
        body = '<div class="mp-prompt">买下「' + esc(tile.name) + '」？<small>价格 ' + money(tile.price) + ' · 余 ' + money(p.cash) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-buy>买下</button><button class="mp-btn sm ghost" type="button" data-mp-skip>不买</button></div>';
      } else if (tile) {
        body = '<div class="mp-prompt">升级「' + esc(tile.name) + '」到 ' + (lvl + 1) + ' 级？<small>费用 ' + money(tile.upgrade) + ' · 余 ' + money(p.cash) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-buy>升级</button><button class="mp-btn sm ghost" type="button" data-mp-skip>先不升</button></div>';
      }
    } else if (isMe && p.jail > 0) {
      body = '<div class="mp-prompt">在监狱里，本回合暂停。</div>';
    } else if (isMe) {
      body = '<div class="mp-actions"><button class="mp-btn primary big" type="button" data-mp-roll>掷骰子</button></div>';
    } else if (p) {
      body = '<div class="mp-wait"><span class="mp-think">' + esc(p.name) + ' 正在随机行动<i></i><i></i><i></i></span></div>';
    } else {
      body = '<div class="mp-wait">等待下一位…</div>';
    }
    const turnK = isMe ? '你的回合' : (p ? esc(p.name) + ' 的回合' : '对局中');
    const dice = g.dice && g.dice.length === 2 ?
      '<div class="mp-dice' + (fresh ? ' fresh' : '') + '"><span class="mp-die" aria-label="骰子 ' + g.dice[0] + '">' + DICE_FACE[g.dice[0] - 1] + '</span><span class="mp-die" aria-label="骰子 ' + g.dice[1] + '">' + DICE_FACE[g.dice[1] - 1] + '</span></div>' :
      '<div class="mp-dice idle"><span class="mp-die">⚀</span><span class="mp-die">⚀</span></div>';
    const here = p ? '<div class="mp-here">所在：' + esc(R.tileName(p.pos)) + (p.jail > 0 ? ' · 暂停一回合' : '') + '</div>' : '';
    return '<div class="mp-center">' +
      '<span class="mp-turn-k">' + turnK + '</span>' +
      dice +
      body +
      here +
    '</div>';
  }

  function renderPlayers(g) {
    return '<div class="mp-players">' + g.players.map(function (p, i) {
      const on = i === g.turnIndex && g.phase !== 'over';
      const props = Object.keys(g.owners || {}).filter(function (k) { return g.owners[k] === i; }).length;
      return '<div class="mp-pcard' + (on ? ' on' : '') + (p.isUser ? ' me' : '') + (p.bankrupt ? ' bankrupt' : '') + '" style="--pc:' + esc(p.color || '#c45b4d') + '">' +
        avatarHtml(p.name, playerAvatar(p), 'sm') +
        '<div class="mp-pinfo">' +
          '<b>' + esc(p.name) + (p.isUser ? '<em>我</em>' : '<em class="bot">随机</em>') + '</b>' +
          '<span class="mp-cash">' + money(p.cash) + '</span>' +
          '<small>资产 ' + money(R.netWorth(g, i)) + ' · 地 ' + props + (p.jail > 0 ? ' · 监狱' : '') + (p.bankrupt ? ' · 破产' : '') + '</small>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function renderLog(g) {
    const items = (g.log || []).slice(-10).reverse();
    return '<section class="mp-panel mp-log-panel">' +
      '<div class="mp-log-head"><span class="mp-kicker">对局动态</span><span>最近 ' + items.length + ' 条</span></div>' +
      '<div class="mp-log-list">' + (items.length ? items.map(function (t, i) {
        return '<div class="mp-log-row' + (i === 0 ? ' latest' : '') + '">' + esc(t) + '</div>';
      }).join('') : '<div class="mp-log-empty">还没有动态。</div>') + '</div>' +
    '</section>';
  }

  function renderGame(r) {
    const g = r.game;
    const fresh = !!(g.rollAt && g.rollAt !== UI.lastRollAt);
    UI.lastRollAt = g.rollAt || 0;
    const confirm = UI.confirm === 'end' ?
      '<div class="mp-confirm"><span>结束当前对局？本局不计入战绩</span>' +
        '<button class="mp-op-btn" type="button" data-mp-confirm-cancel>取消</button>' +
        '<button class="mp-op-btn danger" type="button" data-mp-end-confirm>确定结束</button></div>' : '';
    return '<div class="mp mp-game">' +
      '<div class="mp-game-top">' +
        '<span class="mp-roomcode">房间 #' + esc(r.code) + '</span>' +
        '<span class="mp-game-top-right">' + soundBtnHtml() +
          '<button class="mp-op-btn" type="button" data-mp-end>结束本局</button></span>' +
      '</div>' +
      confirm +
      '<div class="mp-board-wrap"><div class="mp-board" aria-label="大富翁棋盘">' +
        R.BOARD.map(function (t) { return renderTile(t, g); }).join('') +
        renderCenter(r, g, fresh) +
      '</div></div>' +
      renderPlayers(g) +
      renderLog(g) +
    '</div>';
  }

  function seatHtml(r, s, idx) {
    const no = (idx + 2) + ' 号位';
    if (!s) {
      return '<div class="mp-seat empty">' +
        '<div class="mp-seat-top"><span class="mp-seat-ghost" aria-hidden="true">+</span>' +
          '<div class="mp-seat-main"><span class="mp-seat-no">' + no + '</span><b>空位</b></div></div>' +
        '<div class="mp-seat-btns">' +
          '<button class="mp-btn sm primary" type="button" data-mp-invite-open>邀请联系人</button>' +
          '<button class="mp-btn sm ghost" type="button" data-mp-ai>随机路人</button>' +
        '</div></div>';
    }
    const nm = seatName(s);
    if (s.kind === 'ai') {
      return '<div class="mp-seat">' +
        '<div class="mp-seat-top">' + avatarHtml(nm, '', 'md') +
          '<div class="mp-seat-main"><span class="mp-seat-no">' + no + '</span><b>' + esc(nm) + '</b></div>' +
          '<span class="mp-badge ai">随机路人</span></div>' +
        '<div class="mp-seat-btns"><button class="mp-btn sm ghost" type="button" data-mp-kick="' + idx + '">换下</button></div></div>';
    }
    const ava = contactAvatar(s.contactId);
    let badge = '<span class="mp-badge wait">等待回应…</span>';
    let btns = '<button class="mp-btn sm ghost" type="button" data-mp-kick="' + idx + '">取消邀请</button>';
    if (s.state === 'accepted') {
      badge = '<span class="mp-badge ok">已就座 · 随机行动</span>';
      btns = '<button class="mp-btn sm ghost" type="button" data-mp-kick="' + idx + '">换下</button>';
    } else if (s.state === 'rejected') {
      badge = '<span class="mp-badge no">婉拒了邀请</span>';
      btns = '<button class="mp-btn sm primary" type="button" data-mp-reinvite="' + idx + '">再邀一次</button>' +
        '<button class="mp-btn sm ghost" type="button" data-mp-kick="' + idx + '">换人</button>';
    }
    return '<div class="mp-seat' + (s.state === 'rejected' ? ' rejected' : '') + '">' +
      '<div class="mp-seat-top">' + avatarHtml(nm, ava, 'md') +
        '<div class="mp-seat-main"><span class="mp-seat-no">' + no + '</span><b>' + esc(nm) + '</b></div>' + badge + '</div>' +
      '<div class="mp-seat-btns">' + btns + '</div></div>';
  }

  function invitePanelHtml(r) {
    const list = contactList();
    const occ = {};
    r.seats.forEach(function (s) {
      if (s && s.kind === 'contact' && (s.state === 'pending' || s.state === 'accepted')) occ[s.contactId] = s.state;
    });
    const available = list.filter(function (c) { return !occ[c.id]; });
    const sel = UI.inviteSel || {};
    const allOn = available.length && available.every(function (c) { return !!sel[c.id]; });
    const selCount = available.filter(function (c) { return !!sel[c.id]; }).length;
    const empty = r.seats.filter(function (s) { return !s || (s.kind === 'contact' && s.state === 'rejected'); }).length;
    const rows = list.length ? list.map(function (c) {
      const state = occ[c.id];
      const occupied = !!state;
      const checked = !!sel[c.id];
      const nm = c.name || contactName(c.id, '联系人');
      return '<div class="mp-contact' + (occupied ? ' occupied' : '') + '">' +
        (occupied ? '<span class="mp-pick disabled" aria-hidden="true"></span>' :
          '<button class="mp-pick' + (checked ? ' on' : '') + '" type="button" role="checkbox" aria-checked="' + (checked ? 'true' : 'false') + '" aria-label="选择 ' + esc(nm) + '" data-mp-invite-toggle="' + esc(c.id) + '">' + (checked ? '✓' : '') + '</button>') +
        '<div class="mp-contact-main"><b>' + esc(nm) + '</b><small>' + (c.number ? '手机 ' + esc(c.number) : '联系人') + '</small></div>' +
        (occupied ? '<span class="mp-contact-state">' + (state === 'accepted' ? '已就座' : '等待回应') + '</span>' : '<span class="mp-contact-state">可选</span>') +
      '</div>';
    }).join('') : '<div class="mp-invite-empty">通讯录里还没有联系人，去通讯录添加后再来邀请吧。</div>';
    return '<div class="mp-invite-panel">' +
      '<div class="mp-invite-head"><b>拉入联系人</b><span class="mp-invite-acts">' +
        (available.length > 1 ? '<button class="mp-btn sm ghost" type="button" data-mp-invite-all>' + (allOn ? '取消全选' : '全选联系人') + '</button>' : '') +
        '<button class="mp-btn sm ghost" type="button" data-mp-invite-close>收起</button></span></div>' +
      rows +
      (available.length ? '<div class="mp-invite-foot"><span>已选 ' + selCount + ' 位 · 还剩 ' + empty + ' 个座位</span>' +
        '<button class="mp-btn sm primary" type="button" data-mp-invite-selected' + (selCount && empty ? '' : ' disabled') + '>拉入所选</button></div>' : '') +
      '<p class="mp-tip">最多 4 人同桌（你 + 3 位）。联系人收到邀请后会同意或拒绝；被拒绝可以再邀，也能叫随机路人补位。</p>' +
    '</div>';
  }
  function inviteModalHtml(r) {
    if (!UI.inviteOpen) return '';
    return '<div class="mp-invite-mask" data-mp-invite-mask role="dialog" aria-modal="true" aria-label="拉入联系人">' +
      '<div class="mp-invite-sheet">' + invitePanelHtml(r) + '</div></div>';
  }

  function renderRoom(r) {
    const ready = playerCount(r);
    const filled = readyOpponents(r).length;
    const canStart = filled >= 1;
    const seats = r.seats.map(function (s, idx) { return seatHtml(r, s, idx); }).join('');
    const logs = (r.log || []).slice(-8).map(function (x) {
      return '<div class="mp-log-row">' + esc(roomLogText(x)) + '</div>';
    }).join('');
    const confirm = UI.confirm === 'close' ?
      '<div class="mp-confirm on-paper"><span>关闭房间？座位与房间动态都会清空</span>' +
        '<button class="mp-op-btn" type="button" data-mp-confirm-cancel>取消</button>' +
        '<button class="mp-op-btn danger" type="button" data-mp-dissolve-confirm>确定关闭</button></div>' :
      '<button class="mp-btn primary big" type="button" data-mp-start' + (canStart ? '' : ' disabled') + '>' +
        (canStart ? '开始游戏（' + ready + ' 人）' : '至少需要 1 位联系人同意') + '</button>' +
      '<div class="mp-room-sub">' +
        '<button class="mp-btn sm ghost" type="button" data-mp-invite-open>邀请联系人</button>' +
        '<button class="mp-btn sm ghost" type="button" data-mp-ai>随机路人补位</button>' +
        '<button class="mp-btn sm ghost danger" type="button" data-mp-dissolve>关闭房间</button>' +
      '</div>';
    return '<div class="mp mp-room">' +
      '<section class="mp-panel mp-room-card">' +
        '<div class="mp-room-head"><div><span class="mp-kicker">我的房间</span><b class="mp-room-code">#' + esc(r.code) + '</b></div>' +
          '<span class="mp-room-side">' + soundBtnHtml() + '<span class="mp-room-count">' + ready + ' / 4 人</span></span></div>' +
        '<div class="mp-seat me">' +
          '<div class="mp-seat-top">' + avatarHtml(myName(), myAvatar(), 'md') +
            '<div class="mp-seat-main"><span class="mp-seat-no">1 号位</span><b>' + esc(myName()) + '</b></div>' +
            '<span class="mp-badge host">房主</span></div>' +
        '</div>' +
        '<div class="mp-seats">' + seats + '</div>' +
        '<div class="mp-room-actions">' + confirm + '</div>' +
      '</section>' +
      (logs ? '<section class="mp-panel mp-room-log"><span class="mp-kicker">房间动态</span><div class="mp-log-list">' + logs + '</div></section>' : '') +
      '<p class="mp-tip center">联系人的行动全部随机：买地、升级、抽卡都不做策略判断。</p>' +
      inviteModalHtml(r) +
    '</div>';
  }

  function renderLobby() {
    const d = load();
    const s = d.stats;
    const hist = (d.history || []).slice().reverse().slice(0, 8);
    const histHtml = hist.length ? hist.map(function (h) {
      return '<div class="mp-hist">' +
        '<span class="mp-hist-res ' + (h.userWin ? 'win' : 'lose') + '">' + (h.userWin ? '胜' : '负') + '</span>' +
        '<div class="mp-hist-main"><b>' + esc(h.winnerName || '对局') + ' 获胜</b>' +
          '<small>' + esc(dateLabel(h.at)) + ' · 房间 #' + esc(h.code || '') + ' · ' + h.turns + ' 回合</small></div>' +
        '<span class="mp-hist-side">' + money(h.userWorth || 0) + '</span>' +
      '</div>';
    }).join('') : '<p class="mp-tip">还没打完过一局，开个房间试试。</p>';
    return '<div class="mp mp-lobby">' +
      '<section class="mp-panel mp-hero">' +
        '<span class="mp-kicker">桌面第三页 · 大富翁</span>' +
        '<h2>大富翁</h2>' +
        '<p>掷骰子、买地、升级、收租；开房间拉通讯录联系人，最多 4 人同桌。</p>' +
        '<div class="mp-hero-art" aria-hidden="true"><span class="mp-art-tile">地</span><span class="mp-art-die d1">⚄</span><span class="mp-art-die d2">⚂</span></div>' +
        '<div class="mp-hero-actions"><button class="mp-btn primary big" type="button" data-mp-create>开房间</button>' + soundBtnHtml() + '</div>' +
      '</section>' +
      '<section class="mp-panel">' +
        '<div class="mp-stats">' +
          statBox('对局', s.games) + statBox('胜', s.wins) + statBox('负', s.losses) + statBox('最高资产', s.bestWorth ? money(s.bestWorth) : '—') +
        '</div>' +
      '</section>' +
      '<section class="mp-panel mp-rule-panel">' +
        '<span class="mp-kicker">随机规则</span>' +
        '<p class="mp-tip">联系人的操作完全由随机数决定：买地 ' + Math.round(R.BOT.buyPct * 100) + '%、升级 ' + Math.round(R.BOT.upgradePct * 100) + '%、抽卡等概率；不做策略判断，也不看余额规划。</p>' +
        '<div class="mp-chips"><span>买地 ' + Math.round(R.BOT.buyPct * 100) + '%</span><span>升级 ' + Math.round(R.BOT.upgradePct * 100) + '%</span><span>抽卡等概率</span><span>行动全随机</span></div>' +
      '</section>' +
      '<section class="mp-panel">' +
        '<span class="mp-kicker">最近战绩</span>' + histHtml +
      '</section>' +
      '<p class="mp-tip center">本地单机 · 不联网 · 初始 ' + money(R.START_CASH) + ' · 经过起点 +' + R.PASS_GO + '</p>' +
    '</div>';
  }

  function renderRoot() {
    load();
    settleIfNeeded();
    if (!UI.root || !isActive()) return;
    if (tickInvites()) save();
    const r = DB.room;
    const oldMp = UI.root.querySelector('.mp');
    const oldScroll = oldMp ? oldMp.scrollTop : 0;
    const oldSheet = UI.root.querySelector('.mp-invite-sheet');
    const sheetScroll = oldSheet ? oldSheet.scrollTop : 0;
    UI.root.innerHTML = !r ? renderLobby() : (r.game ? renderGame(r) : renderRoom(r));
    const newMp = UI.root.querySelector('.mp');
    if (newMp) newMp.scrollTop = oldScroll;
    const ns = UI.root.querySelector('.mp-invite-sheet');
    if (ns) ns.scrollTop = sheetScroll;
    schedule();
  }

  /* ---------------- 点击处理 ---------------- */
  function onRootClick(e) {
    if (e.target && e.target.matches && e.target.matches('[data-mp-invite-mask]')) {
      UI.inviteOpen = false; UI.inviteSel = {}; renderRoot(); return;
    }
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const ds = b.dataset || {};
    if (ds.mpSound != null) {
      DB.sound = !(DB.sound !== false);
      save();
      if (DB.sound) sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpCopy != null) { copyReport(); return; }
    if (UI.readonly) { toast('另一个窗口正在操作大富翁，本窗口只读'); return; }
    if (ds.mpCreate != null) {
      createRoom(); UI.inviteOpen = false; UI.inviteSel = {}; UI.confirm = '';
      sfx('open'); renderRoot(); return;
    }
    if (ds.mpInviteOpen != null) { UI.inviteOpen = true; UI.inviteSel = {}; renderRoot(); return; }
    if (ds.mpInviteClose != null) { UI.inviteOpen = false; UI.inviteSel = {}; renderRoot(); return; }
    if (ds.mpInviteToggle) {
      const id = ds.mpInviteToggle;
      if (!UI.inviteSel) UI.inviteSel = {};
      if (UI.inviteSel[id]) delete UI.inviteSel[id]; else UI.inviteSel[id] = 1;
      sfx('click'); renderRoot(); return;
    }
    if (ds.mpInviteAll != null) {
      const r = room();
      if (r) {
        const occ = {};
        r.seats.forEach(function (s) { if (s && s.kind === 'contact' && (s.state === 'pending' || s.state === 'accepted')) occ[s.contactId] = 1; });
        const avail = contactList().filter(function (c) { return !occ[c.id]; });
        const sel = UI.inviteSel || (UI.inviteSel = {});
        const allOn = avail.length && avail.every(function (c) { return !!sel[c.id]; });
        if (allOn) avail.forEach(function (c) { delete sel[c.id]; });
        else avail.forEach(function (c) { sel[c.id] = 1; });
      }
      sfx('click'); renderRoot(); return;
    }
    if (ds.mpInviteSelected != null) {
      inviteContacts(Object.keys(UI.inviteSel || {}));
      UI.inviteSel = {};
      UI.inviteOpen = false;
      save();
      renderRoot(); return;
    }
    if (ds.mpReinvite != null) { reinviteSeat(Number(ds.mpReinvite)); renderRoot(); return; }
    if (ds.mpAi != null) { addAiSeat(); renderRoot(); return; }
    if (ds.mpKick != null) { kickSeat(Number(ds.mpKick)); renderRoot(); return; }
    if (ds.mpStart != null) {
      if (startGame()) { UI.inviteOpen = false; UI.inviteSel = {}; UI.confirm = ''; }
      renderRoot(); return;
    }
    if (ds.mpDissolve != null) { UI.confirm = 'close'; renderRoot(); return; }
    if (ds.mpDissolveConfirm != null) {
      dissolveRoom(); UI.confirm = ''; UI.inviteOpen = false; UI.inviteSel = {};
      renderRoot(); toast('房间已关闭'); return;
    }
    if (ds.mpConfirmCancel != null) { UI.confirm = ''; renderRoot(); return; }
    if (ds.mpEnd != null) { UI.confirm = 'end'; renderRoot(); return; }
    if (ds.mpEndConfirm != null) {
      const r = room();
      if (r) { r.game = null; pushRoomLog(r, '本局被结束，未计入战绩。'); save(); }
      UI.confirm = '';
      renderRoot(); toast('已结束本局'); return;
    }
    if (ds.mpRoll != null) { userRoll(); renderRoot(); return; }
    if (ds.mpBuy != null) { userDecide(true); renderRoot(); return; }
    if (ds.mpSkip != null) { userDecide(false); renderRoot(); return; }
    if (ds.mpAgain != null) {
      const r = room();
      if (r) {
        const ready = readyOpponents(r);
        if (ready.length) { startGame(); UI.confirm = ''; }
        else toast('房间里的对手都离开了，回房间重新邀请吧');
      }
      renderRoot(); return;
    }
    if (ds.mpBackRoom != null) {
      const r = room();
      if (r && r.game) { r.game = null; save(); }
      UI.confirm = '';
      renderRoot(); return;
    }
  }

  /* ---------------- 面板注册 / 生命周期 ---------------- */
  function build(root) {
    gen++;
    clearTimers();
    DB = null;
    load();
    UI.root = root;
    UI.inviteOpen = false;
    UI.inviteSel = {};
    UI.confirm = '';
    UI.lastRollAt = 0;
    UI.lockHeld = false;
    UI.readonly = false;
    UI.releaseLock = null;
    root.onclick = onRootClick;
    if (tickInvites()) save();
    startLockWatch();
    tryLock(function (ok) {
      if (!UI.root) return;
      if (!ok) toast('另一个窗口正在操作大富翁，本窗口只读');
      if (isActive()) renderRoot();
    });
    renderRoot();
  }

  window.addEventListener('yanio:panel-close', function () {
    gen++;
    clearTimers();
    stopLockWatch();
    dropLock();
    UI.root = null;
    UI.inviteOpen = false;
    UI.inviteSel = {};
    UI.confirm = '';
  });
  window.addEventListener('pagehide', function () { stopLockWatch(); dropLock(); });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== KEY) return;
    DB = null;
    try { load(); } catch (err) {}
    try {
      if (isActive()) {
        if (UI.readonly || !UI.lockHeld) {
          tryLock(function (ok) { if (ok && isActive()) renderRoot(); });
        } else {
          renderRoot();
        }
      }
    } catch (err) {}
  });

  H.register('monopoly', { title: '大富翁', build: build });
})();
