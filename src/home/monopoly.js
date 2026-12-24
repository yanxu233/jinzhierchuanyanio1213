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
    lockHeld: false, readonly: false, releaseLock: null, lastRollAt: 0,
    tileDetail: null, raiseOpen: true, bankruptConfirm: false,
    animating: false, animUntil: 0, animFast: false, lastMoveSeq: 0
  };
  let timers = [];
  let animTimers = [];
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
  function prefersReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function genCode() { return String(100000 + Math.floor(Math.random() * 900000)); }

  /* ---------------- 存储 ---------------- */
  function defaultData() {
    return {
      v: 1,
      sound: true,
      fast: false,
      autoChat: false,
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
      move: null, lastLanding: null,
      afterLine: typeof raw.afterLine === 'string' ? raw.afterLine.slice(0, 120) : '',
      afterCid: String(raw.afterCid || ''),
      log: Array.isArray(raw.log) ? raw.log.slice(-60).map(String).filter(Boolean) : [],
      winner: null, userWin: undefined,
      startedAt: Number(raw.startedAt) || Date.now(),
      endedAt: raw.endedAt ? Number(raw.endedAt) : null,
      settled: !!raw.settled
    };
    if (raw.move && typeof raw.move === 'object') {
      const mv = {
        seq: Math.max(0, Math.trunc(Number(raw.move.seq) || 0)),
        player: Math.trunc(Number(raw.move.player)),
        from: ((Math.trunc(Number(raw.move.from) || 0) % R.BOARD.length) + R.BOARD.length) % R.BOARD.length,
        to: ((Math.trunc(Number(raw.move.to) || 0) % R.BOARD.length) + R.BOARD.length) % R.BOARD.length,
        steps: Math.max(0, Math.min(12, Math.trunc(Number(raw.move.steps) || 0)))
      };
      if (mv.seq > 0 && mv.player >= 0 && mv.player < players.length) game.move = mv;
    }
    if (raw.lastLanding && typeof raw.lastLanding === 'object') {
      const ll = raw.lastLanding;
      const seq = Math.max(0, Math.trunc(Number(ll.seq) || 0));
      const pi = Math.trunc(Number(ll.player));
      const tileIdx = ((Math.trunc(Number(ll.tile) || 0) % R.BOARD.length) + R.BOARD.length) % R.BOARD.length;
      const text = String(ll.text || '').slice(0, 180);
      if (seq > 0 && pi >= 0 && pi < players.length && text) {
        game.lastLanding = { seq: seq, player: pi, tile: tileIdx, text: text, tone: ['good', 'bad', 'info'].indexOf(ll.tone) >= 0 ? ll.tone : 'info' };
      }
    }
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
      const pi = Number(raw.pending.player);
      const ptRaw = raw.pending.tile;
      const pt = (ptRaw == null || ptRaw === '') ? NaN : Number(ptRaw);
      if (pi === 0 && players[0] && !players[0].bankrupt) {
        if (raw.pending.type === 'raise') {
          const total = Math.max(0, Math.round(Number(raw.pending.total) || 0));
          const toNum = Number(raw.pending.to);
          const to = (Number.isInteger(toNum) && toNum >= 0 && toNum < players.length && toNum !== 0) ? toNum : null;
          const reason = ['rent', 'tax', 'event'].indexOf(raw.pending.reason) >= 0 ? raw.pending.reason : 'rent';
          const tileIdx = (pt >= 0 && pt < R.BOARD.length) ? pt : null;
          let eventId = '';
          if (reason === 'event') {
            const ev = R.eventById(raw.pending.eventId);
            eventId = ev ? ev.id : '';
          }
          if (total > 0 && (reason !== 'event' || eventId)) {
            game.pending = { type: 'raise', player: 0, total: total, to: to, reason: reason, tile: tileIdx, eventId: eventId };
          }
        } else if (pt >= 0 && pt < R.BOARD.length && ['buy', 'upgrade'].indexOf(raw.pending.type) >= 0) {
          game.pending = { type: raw.pending.type, player: 0, tile: pt };
        }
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
    out.fast = !!v.fast;
    out.autoChat = !!v.autoChat;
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
  function fastMode() { return !!(DB && DB.fast); }
  function inviteDelay() { return fastMode() ? randInt(600, 1200) : randInt(1200, 2500); }
  function pickContactLine(cid, fallback, maxLen) {
    if (!cid) return fallback || '';
    try {
      const M = Y.materials;
      if (M && typeof M.pool === 'function') {
        const paths = ['import.主字卡', 'reply.通用'];
        for (let pi = 0; pi < paths.length; pi++) {
          let list = [];
          try { list = M.pool(cid, paths[pi]) || []; } catch (e) { list = []; }
          const texts = list.filter(function (x) {
            if (!x) return false;
            const t = String(x.text || x.title || x.name || '').trim();
            return t && !x.src && t.length >= 2 && t.length <= (maxLen || 36);
          }).map(function (x) { return String(x.text || x.title || x.name).trim(); });
          if (texts.length) return texts[Math.floor(Math.random() * texts.length)];
        }
      }
    } catch (e) {}
    return fallback || '';
  }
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
            id: 'mp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            from: 'ta', kind: 'text', text: line, at: Date.now(), viaMonopoly: 1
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
  function chatContactsForGame(g) {
    const seen = {};
    const out = [];
    (g && g.players || []).forEach(function (p) {
      if (!p || p.isUser || !p.contactId || seen[p.contactId]) return;
      seen[p.contactId] = 1;
      out.push({ id: p.contactId, name: contactName(p.contactId, p.name) });
    });
    return out;
  }
  function fallbackAfterLine(userWin, contactWon, contactBankrupt) {
    if (contactBankrupt) return pick(['我居然破产了……下次一定要留点现金。', '这次算你狠，我回去研究一下路线。']);
    if (contactWon) return pick(['这局我收租收到手软，承让啦。', '手气在我这边，下次再来？', '地契我先替你保管着～']);
    if (userWin) return pick(['这局算你厉害，下一把我先把车站买下来。', '被你赢走了，下次可别让我踩到你的地。', '手气不错嘛，再来一局？']);
    return pick(['刚才那局大富翁，差点就被你翻盘了。', '下次我要把整条街都买下来。']);
  }
  function buildChatReport(g, cid, line) {
    const winner = g.winner != null ? g.players[g.winner] : null;
    const cp = g.players.find(function (p) { return p && !p.isUser && p.contactId === cid; });
    const cpIdx = cp ? g.players.indexOf(cp) : -1;
    const theirWorth = cpIdx >= 0 ? R.netWorth(g, cpIdx) : 0;
    const userWorth = R.netWorth(g, 0);
    const r = room();
    const base = '大富翁战报 · 房间 #' + (r ? r.code : '') + ' · ' +
      (winner ? winner.name + ' 获胜' : '对局结束') + ' · ' + (g.turnCount || 0) + ' 回合。我 ' +
      money(theirWorth) + '，你 ' + money(userWorth) + '。';
    return base + ' ' + (line || '下次再来一局～');
  }
  function sendResultToChat(silent) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'over') return false;
    const targets = chatContactsForGame(g);
    if (!targets.length) {
      if (!silent) toast('房间里没有联系人，发不了聊天');
      return false;
    }
    let okCount = 0;
    targets.forEach(function (c) {
      const cp = g.players.find(function (p) { return p && !p.isUser && p.contactId === c.id; });
      const contactWon = !!(cp && g.winner != null && g.players[g.winner] === cp);
      let line = (c.id === g.afterCid && g.afterLine) ? g.afterLine : '';
      if (!line) line = pickContactLine(c.id, '', 40) || fallbackAfterLine(!!g.userWin, contactWon, !!(cp && cp.bankrupt));
      if (pushLineToChat(c.id, buildChatReport(g, c.id, line))) okCount++;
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
      state: 'pending', invitedAt: now, due: now + inviteDelay()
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
    s.due = now + inviteDelay();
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
      if (!s.due) s.due = now + (fastMode() ? 900 : 1800);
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
    clearAnimTimers();
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.tileDetail = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.lastMoveSeq = 0;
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
    const targets = chatContactsForGame(g);
    const primaryCid = targets.length ? targets[0].id : '';
    const primaryP = primaryCid ? g.players.find(function (p) { return p && !p.isUser && p.contactId === primaryCid; }) : null;
    const contactWon = !!(primaryP && winner === primaryP);
    let afterLine = primaryCid ? pickContactLine(primaryCid, '', 40) : '';
    if (!afterLine) afterLine = fallbackAfterLine(won, contactWon, !!(primaryP && primaryP.bankrupt));
    g.afterCid = primaryCid;
    g.afterLine = afterLine;
    pushRoomLog(r, '对局结束：' + (winner ? winner.name : '') + ' 获胜（' + g.turnCount + ' 回合）。');
    save();
    if (d.autoChat && targets.length) {
      try { if (sendResultToChat(true)) toast('赛果已自动发到聊天'); } catch (e) {}
    }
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
  function logLines(g, from) { return (g.log || []).slice(from); }
  function summarizeLines(lines) {
    const has = function (re) {
      for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return lines[i];
      return '';
    };
    let hit = has(/抽到「/);
    if (hit) return hit;
    hit = has(/买下了/); if (hit) return hit;
    hit = has(/升级|升到 \d+ 级/); if (hit) return hit;
    hit = has(/租金/); if (hit) return hit;
    hit = has(/所得税/); if (hit) return hit;
    hit = has(/被巡警带去监狱/); if (hit) return hit;
    hit = has(/等你决定/); if (hit) return hit;
    hit = has(/现金不足|余额不足|没买成/); if (hit) return hit;
    hit = has(/变卖了/); if (hit) return hit;
    hit = has(/随机决定/); if (hit) return hit;
    hit = has(/路过监狱|停车场|正好停在起点|回到自己的|休息|车站不升级|满级/); if (hit) return hit;
    const rest = lines.filter(function (l) { return !/掷出/.test(l); });
    return rest.length ? rest[rest.length - 1] : '';
  }
  function toneOfLines(lines) {
    const s = lines.join('\n');
    if (/破产|付不起|租金|所得税|现金不足|余额不足|请客吃饭|修修补补|喝奶茶|被巡警带去监狱|变卖了/.test(s)) return 'bad';
    if (/买下了|升级|红包|稿费|意外之财|领取|收租日|正好停在起点|集齐/.test(s)) return 'good';
    return 'info';
  }
  function finishLanding(g, logStart, playerIdx, tileIdx) {
    const lines = logLines(g, logStart);
    const text = summarizeLines(lines);
    g.lastLanding = {
      seq: g.move && g.move.seq ? g.move.seq : 0,
      player: playerIdx,
      tile: tileIdx,
      text: text || R.tileName(tileIdx),
      tone: toneOfLines(lines)
    };
  }
  function setPendingRaise(g, opts) {
    g.pending = {
      type: 'raise', player: 0,
      total: Math.max(0, Math.round(Number(opts.total) || 0)),
      to: opts.to == null ? null : opts.to,
      reason: opts.reason || 'rent',
      tile: opts.tile == null ? null : opts.tile,
      eventId: opts.eventId || ''
    };
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.tileDetail = null;
  }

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
      R.log(g, who + ' 停在 ' + ownerName + ' 的「' + tile.name + '」，需付租金 ' + rent + ' 元。');
      if (p.cash < rent) {
        if (isBot) {
          R.autoRaise(g, pIdx, rent, Math.random);
          const paid = R.charge(g, pIdx, rent, owner);
          R.log(g, who + ' 支付了 ' + paid + ' / ' + rent + ' 元租金。');
          sfx('pay');
        } else {
          setPendingRaise(g, { total: rent, to: owner, reason: 'rent', tile: tile.i });
          R.log(g, '现金不足，请变卖地产筹钱（还差 ' + (rent - p.cash) + ' 元）。');
          sfx('click');
        }
        return;
      }
      const paid = R.charge(g, pIdx, rent, owner);
      R.log(g, who + ' 支付租金 ' + paid + ' / ' + rent + ' 元。');
      sfx('pay');
      return;
    }
    if (tile.type === 'tax') {
      R.log(g, who + ' 交所得税 ' + R.TAX + ' 元。');
      if (p.cash < R.TAX) {
        if (isBot) {
          R.autoRaise(g, pIdx, R.TAX, Math.random);
          const paid = R.charge(g, pIdx, R.TAX, null);
          if (paid < R.TAX) R.log(g, who + ' 余额不足，只付了 ' + paid + ' 元。');
          sfx('pay');
        } else {
          setPendingRaise(g, { total: R.TAX, to: null, reason: 'tax', tile: tile.i });
          R.log(g, '现金不足，请变卖地产筹钱（还差 ' + (R.TAX - p.cash) + ' 元）。');
          sfx('click');
        }
        return;
      }
      const paid = R.charge(g, pIdx, R.TAX, null);
      if (paid < R.TAX) R.log(g, who + ' 余额不足，只付了 ' + paid + ' 元。');
      sfx('pay');
      return;
    }
    if (tile.type === 'chance' || tile.type === 'fate') {
      R.log(g, who + ' 抽了一张' + (tile.type === 'chance' ? '机会' : '命运') + '卡。');
      if (!isBot) {
        const ev = R.drawEvent(Math.random);
        if (!ev) return;
        const need = R.eventRequired(g, 0, ev);
        if (need > p.cash) {
          setPendingRaise(g, { total: need, to: null, reason: 'event', eventId: ev.id, tile: null });
          R.log(g, '抽到「' + ev.title + '」：需要支付 ' + need + ' 元，现金不足，请变卖地产筹钱（还差 ' + (need - p.cash) + ' 元）。');
          sfx('click');
          return;
        }
        R.applyEventDef(g, 0, ev, { rng: Math.random });
      } else {
        R.applyEvent(g, pIdx, Math.random);
      }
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
    const startPos = p.pos;
    const dice = R.rollDice(Math.random);
    g.dice = dice;
    g.rollAt = Date.now();
    const steps = dice[0] + dice[1];
    const moved = R.moveBy(p.pos, steps);
    p.pos = moved.pos;
    g.move = { seq: (g.move && g.move.seq ? g.move.seq : 0) + 1, player: 0, from: startPos, to: moved.pos, steps: steps };
    R.log(g, '你 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + R.PASS_GO + ' 元。' : '。'));
    if (moved.passedStart) p.cash += R.PASS_GO;
    sfx('dice');
    const landingStart = g.log.length;
    resolveLanding(g, 0, false);
    finishLanding(g, landingStart, 0, p.pos);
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
    const startPos = p.pos;
    const dice = R.rollDice(Math.random);
    g.dice = dice;
    g.rollAt = Date.now();
    const steps = dice[0] + dice[1];
    const moved = R.moveBy(p.pos, steps);
    p.pos = moved.pos;
    g.move = { seq: (g.move && g.move.seq ? g.move.seq : 0) + 1, player: idx, from: startPos, to: moved.pos, steps: steps };
    R.log(g, p.name + ' 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + R.PASS_GO + ' 元。' : '。'));
    if (moved.passedStart) p.cash += R.PASS_GO;
    sfx('dice');
    const landingStart = g.log.length;
    resolveLanding(g, idx, true);
    finishLanding(g, landingStart, idx, p.pos);
    if (g.phase !== 'over' && !g.pending) R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
  }
  function userDecide(yes) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || !g.pending) return;
    const pd = g.pending;
    if (!pd || pd.player !== 0 || (pd.type !== 'buy' && pd.type !== 'upgrade')) return;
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
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
  }
  function userSellWhilePending(tileIdx) {
    const r = room();
    const g = r && r.game;
    const pd = g && g.pending;
    if (!g || !pd || pd.type !== 'raise' || pd.player !== 0) return false;
    const tile = R.tileAt(tileIdx);
    if (!tile || g.owners[tileIdx] !== 0) { toast('现在不能变卖这块地'); return false; }
    const amount = R.sellProperty(g, 0, tileIdx);
    if (!amount) { toast('现在不能变卖这块地'); return false; }
    UI.bankruptConfirm = false;
    toast('变卖「' + tile.name + '」回收 ' + money(amount));
    sfx('buy');
    save();
    return true;
  }
  function userPayRaise() {
    const r = room();
    const g = r && r.game;
    const pd = g && g.pending;
    if (!g || !pd || pd.type !== 'raise' || pd.player !== 0) return false;
    const p = g.players[0];
    if (!p || p.cash < pd.total) {
      toast('还差 ' + money(Math.max(0, pd.total - (p ? p.cash : 0))) + '，继续变卖地产筹钱吧');
      sfx('click');
      return false;
    }
    const reason = pd.reason;
    const total = pd.total;
    const to = pd.to;
    const eventId = pd.eventId;
    g.pending = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    if (reason === 'event') {
      const ev = R.eventById(eventId);
      if (!ev) { R.log(g, '事件已失效，直接结束本次支付。'); }
      else {
        const start = (g.log || []).length;
        R.applyEventDef(g, 0, ev, { rng: Math.random });
        if (g.move && g.lastLanding && g.lastLanding.seq === g.move.seq) {
          const lines = g.log.slice(start);
          const text = summarizeLines(lines);
          if (text) g.lastLanding = { seq: g.move.seq, player: 0, tile: p.pos, text: text, tone: toneOfLines(lines) };
        }
        const lines = g.log.slice(start);
        const sum = summarizeLines(lines);
        if (sum) toast(sum);
      }
      sfx('event');
    } else {
      const paid = R.charge(g, 0, total, to);
      R.log(g, '你凑齐了现金，支付 ' + paid + ' / ' + total + ' 元' + (reason === 'tax' ? '所得税' : '租金') + '。');
      sfx('pay');
    }
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
    return true;
  }
  function userDeclareBankrupt() {
    const r = room();
    const g = r && r.game;
    const pd = g && g.pending;
    if (!g || !pd || pd.type !== 'raise' || pd.player !== 0) return false;
    const p = g.players[0];
    if (p && p.cash >= pd.total) { toast('现金已经够了，直接支付就好'); UI.bankruptConfirm = false; return false; }
    const reason = pd.reason, total = pd.total, to = pd.to, eventId = pd.eventId;
    g.pending = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    R.log(g, '你决定不再筹钱，宣告破产。');
    if (reason === 'event') {
      const ev = R.eventById(eventId);
      if (ev) R.applyEventDef(g, 0, ev, { rng: Math.random });
      else if (p) { p.bankrupt = true; p.cash = 0; p.jail = 0; R.checkOver(g); }
    } else {
      R.charge(g, 0, total, to);
    }
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    else sfx('pay');
    save();
    return true;
  }
  function userUpgradeFromSheet(tileIdx) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play') return false;
    if (g.pending) { toast('先处理当前的筹钱或买地选择'); return false; }
    const p = R.currentPlayer(g);
    if (!p || !p.isUser) { toast('只能在自己的回合升级地产'); return false; }
    const tile = R.tileAt(tileIdx);
    if (!tile || tile.type !== 'prop' || g.owners[tileIdx] !== 0) { toast('只能升级自己的地产'); return false; }
    if (R.upgradeProperty(g, 0, tileIdx)) {
      toast('「' + tile.name + '」升级成功');
      sfx('upgrade');
      save();
      return true;
    }
    toast(p.cash < tile.upgrade ? '现金不足，还差 ' + money(tile.upgrade - p.cash) : '已经是满级了');
    sfx('click');
    return false;
  }
  function userSellFromSheet(tileIdx) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play') return false;
    if (g.pending) {
      if (g.pending.type === 'raise') return userSellWhilePending(tileIdx);
      toast('先处理当前选择，再变卖地产');
      return false;
    }
    const p = R.currentPlayer(g);
    if (!p || !p.isUser) { toast('只能在自己的回合变卖地产'); return false; }
    const tile = R.tileAt(tileIdx);
    if (!tile || g.owners[tileIdx] !== 0) { toast('只能变卖自己的地产'); return false; }
    const amount = R.sellProperty(g, 0, tileIdx);
    if (!amount) { toast('现在不能变卖这块地'); return false; }
    UI.tileDetail = null;
    UI.bankruptConfirm = false;
    toast('变卖「' + tile.name + '」回收 ' + money(amount));
    sfx('buy');
    save();
    return true;
  }

  /* ---------------- 定时器 / 多标签互斥 ---------------- */
  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
  }
  function clearAnimTimers() {
    animTimers.forEach(function (t) { clearTimeout(t); });
    animTimers = [];
  }
  function animLater(ms, fn) {
    const my = gen;
    const id = setTimeout(function () {
      animTimers = animTimers.filter(function (x) { return x !== id; });
      if (my !== gen || !isActive()) return;
      fn();
    }, Math.max(30, ms));
    animTimers.push(id);
    return id;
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
    if (UI.animating) {
      later(Math.max(90, UI.animUntil - Date.now() + 90), function () {
        if (!isActive()) return;
        UI.animating = false;
        UI.animUntil = 0;
        renderRoot();
      });
      return;
    }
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
      later(fastMode() ? (200 + Math.random() * 100) : (850 + Math.random() * 550), function () {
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
  function fastBtnHtml() {
    const on = fastMode();
    return '<button class="mp-sound-btn mp-fast-btn' + (on ? ' on' : ' off') + '" type="button" data-mp-fast aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '关闭快速模式' : '开启快速模式') + '" title="' + (on ? '快速模式：机器人更快、动画更短' : '标准节奏') + '"><span>»</span><em>' + (on ? '快速' : '标准') + '</em></button>';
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
      return '<span class="mp-token' + (on ? ' on' : '') + (ava ? ' has-img' : '') + '" data-mp-token="' + idx + '" style="' + tstyle + '" title="' + esc(p.name) + '">' + (ava ? '' : esc((p.name || '?').slice(0, 1))) + '</span>';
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
    let aria = tile.name;
    if (R.isBuyable(tile)) {
      aria += '，价格 ' + tile.price + ' 元';
      if (owner != null && g.players[owner]) {
        aria += '，拥有者 ' + g.players[owner].name;
        if (tile.type === 'prop') aria += '，等级 ' + lv + '，当前租金 ' + R.rentOf(g, tile.i) + ' 元';
      } else {
        aria += '，尚未售出';
      }
    }
    return '<button type="button" class="' + cls.join(' ') + '" data-mp-tile="' + tile.i + '" style="' + style + '" title="' + esc(aria) + '" aria-label="' + esc(aria) + '">' + inner + '</button>';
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
        (g.afterLine ? '<span class="mp-res-say">“' + esc(g.afterLine) + '”</span>' : '') +
        '<div class="mp-res-actions">' +
          '<button class="mp-btn primary sm" type="button" data-mp-again>再来一局</button>' +
          '<button class="mp-btn sm" type="button" data-mp-back-room>回房间</button>' +
          '<button class="mp-btn sm ghost" type="button" data-mp-copy>复制战报</button>' +
          '<button class="mp-btn sm ghost" type="button" data-mp-send-chat>发到聊天</button>' +
        '</div>' +
      '</div>';
    }
    const isMe = !!(p && p.isUser);
    const pending = g.pending;
    let body = '';
    if (pending && isMe) {
      const tile = R.tileAt(pending.tile);
      const lvl = R.levelOf(g, pending.tile);
      if (pending.type === 'raise') {
        const short = Math.max(0, pending.total - p.cash);
        body = '<div class="mp-prompt">现金不足，需要先筹钱<small>需付 ' + money(pending.total) + ' · 还差 ' + money(short) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-raise-open>打开筹钱</button></div>';
      } else if (tile && pending.type === 'buy') {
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

  function tileSpecialDesc(tile) {
    if (!tile) return '';
    if (tile.type === 'start') return '经过起点领取 ¥1500，正好停在起点额外领取 ¥300。';
    if (tile.type === 'jail') return '路过监狱只是探监，不会被关。';
    if (tile.type === 'parking') return '免费停车场，停下来休息一下。';
    if (tile.type === 'chance') return '抽一张机会卡，事件等概率随机。';
    if (tile.type === 'fate') return '抽一张命运卡，事件等概率随机。';
    if (tile.type === 'tax') return '停在所得税格需要缴纳 ¥300。';
    if (tile.type === 'police') return '踩到巡警会被带去监狱，下回合暂停一次行动。';
    return '';
  }
  function tileTypeName(tile) {
    if (!tile) return '';
    if (tile.type === 'prop') return '地产';
    if (tile.type === 'station') return '车站';
    if (tile.type === 'start') return '起点';
    if (tile.type === 'jail') return '监狱';
    if (tile.type === 'parking') return '免费停车';
    if (tile.type === 'chance') return '机会';
    if (tile.type === 'fate') return '命运';
    if (tile.type === 'tax') return '所得税';
    if (tile.type === 'police') return '巡警';
    return '格子';
  }
  function tileSheetHtml(g, idx) {
    const tile = R.tileAt(idx);
    if (!tile) return '';
    const owner = g.owners[idx];
    const ownerP = owner != null ? g.players[owner] : null;
    const lv = R.levelOf(g, idx);
    const cur = R.currentPlayer(g);
    const myTurn = !!(cur && cur.isUser && g.phase === 'play' && !g.pending);
    const p = g.players[0];
    let tag = '<span class="mp-sheet-tag">' + esc(tileTypeName(tile)) + '</span>';
    if (tile.type === 'prop') {
      tag = '<span class="mp-sheet-tag"><i class="mp-gdot" style="background:' + R.GROUP_COLORS[tile.group] + '"></i>' + esc(tile.group) + ' 组</span>';
    }
    let body = '';
    if (tile.type === 'prop') {
      const groupOwned = owner != null && R.ownsGroup(g, owner, tile.group);
      body += ownerP ?
        '<div class="mp-sheet-owner">' + avatarHtml(ownerP.name, playerAvatar(ownerP), 'sm') +
          '<div class="mp-sheet-owner-main"><b>' + esc(ownerP.name) + '</b><small>' +
            (owner === 0 ? '你的地产' : '对手地产') + ' · 等级 ' + lv + ' / ' + R.MAX_LEVEL +
            (groupOwned ? ' · 已集齐同组 ×1.5' : '') + '</small></div></div>' :
        '<div class="mp-sheet-owner"><div class="mp-sheet-owner-main"><b>尚未售出</b><small>价格 ' + money(tile.price) + ' · 落在这一格时可以买下</small></div></div>';
      body += '<div class="mp-rent-table">';
      const labels = ['初始', '1 级', '2 级', '3 级'];
      for (let l = 0; l <= R.MAX_LEVEL; l++) {
        const isCur = owner != null && l === lv;
        body += '<div class="mp-rent-row' + (isCur ? ' cur' : '') + '"><span>' + labels[l] + (isCur ? ' · 当前' : '') + '</span><b>' + money(R.rentForLevel(g, idx, l)) + '</b></div>';
      }
      body += '</div>';
      if (groupOwned) body += '<p class="mp-sheet-note">同组两块地都属于 ' + esc(ownerP ? ownerP.name : '同一人') + '，租金已按 ×1.5 计算。</p>';
      const mates = R.groupTiles(tile.group).filter(function (t) { return t.i !== idx; });
      if (mates.length) {
        body += '<p class="mp-sheet-note">同组：' + mates.map(function (t) {
          const o = g.owners[t.i];
          const n = o != null && g.players[o] ? g.players[o].name : '未售出';
          return esc(t.name) + '（' + esc(n) + '）';
        }).join(' · ') + '</p>';
      }
    } else if (tile.type === 'station') {
      body += ownerP ?
        '<div class="mp-sheet-owner">' + avatarHtml(ownerP.name, playerAvatar(ownerP), 'sm') +
          '<div class="mp-sheet-owner-main"><b>' + esc(ownerP.name) + '</b><small>' +
            (owner === 0 ? '你的车站' : '对手车站') + ' · 车站不升级</small></div></div>' :
        '<div class="mp-sheet-owner"><div class="mp-sheet-owner-main"><b>尚未售出</b><small>价格 ' + money(tile.price) + ' · 车站不升级</small></div></div>';
      const count = owner != null ? R.stationTiles().filter(function (t) { return g.owners[t.i] === owner; }).length : 0;
      body += '<div class="mp-rent-table">' +
        '<div class="mp-rent-row' + (count === 1 ? ' cur' : '') + '"><span>拥有 1 座车站</span><b>' + money(R.stationRent(1)) + '</b></div>' +
        '<div class="mp-rent-row' + (count >= 2 ? ' cur' : '') + '"><span>集齐 2 座车站</span><b>' + money(R.stationRent(2)) + '</b></div>' +
      '</div>';
    } else {
      body += '<p class="mp-tip mp-sheet-special">' + esc(tileSpecialDesc(tile)) + '</p>';
    }
    let actions = '';
    if (owner === 0 && ownerP) {
      if (tile.type === 'prop' && lv < R.MAX_LEVEL) {
        const cost = tile.upgrade;
        const enough = !!(p && p.cash >= cost);
        const dis = !myTurn || !enough;
        actions += '<button class="mp-btn primary sm" type="button" data-mp-tile-upgrade="' + idx + '"' + (dis ? ' disabled' : '') + '>升级到 ' + (lv + 1) + ' 级 · ' + money(cost) + '</button>';
        if (!myTurn) actions += '<p class="mp-sheet-hint">轮到你时可以在自己的回合升级。</p>';
        else if (!enough) actions += '<p class="mp-sheet-hint">现金不足，还差 ' + money(cost - (p ? p.cash : 0)) + '。</p>';
      } else if (tile.type === 'prop') {
        actions += '<p class="mp-sheet-hint">已经是满级，不能再升级。</p>';
      }
      if (myTurn) {
        actions += '<button class="mp-btn sm ghost danger" type="button" data-mp-tile-sell="' + idx + '">变卖地产 · 回收 ' + money(R.sellQuote(g, idx)) + '</button>';
      } else if (!g.pending) {
        actions += '<p class="mp-sheet-hint">变卖和升级都需要在自己的回合操作。</p>';
      }
    } else if (owner == null && R.isBuyable(tile)) {
      actions += '<p class="mp-sheet-hint">落在这一格后，你可以选择买下（' + money(tile.price) + '）。</p>';
    }
    return '<div class="mp-sheet-head"><b class="mp-sheet-title">' + esc(tile.name) + '</b>' +
      '<button class="mp-sheet-close" type="button" data-mp-tile-close aria-label="关闭地块详情">×</button></div>' +
      '<div class="mp-sheet-meta">' + tag + '</div>' +
      body +
      (actions ? '<div class="mp-sheet-actions">' + actions + '</div>' : '');
  }
  function tileModalHtml(g) {
    if (UI.tileDetail == null) return '';
    const idx = Number(UI.tileDetail);
    if (!(idx >= 0 && idx < R.BOARD.length)) return '';
    return '<div class="mp-invite-mask mp-sheet-mask" data-mp-tile-mask role="dialog" aria-modal="true" aria-label="地块详情">' +
      '<div class="mp-invite-sheet mp-sheet" data-mp-tile-sheet="' + idx + '">' + tileSheetHtml(g, idx) + '</div></div>';
  }
  function raiseTitle(g, pd) {
    if (pd.reason === 'tax') return '支付所得税';
    if (pd.reason === 'event') {
      const ev = R.eventById(pd.eventId);
      return ev ? '事件 · ' + ev.title : '支付事件费用';
    }
    return '支付租金';
  }
  function raiseSheetHtml(g) {
    const pd = g.pending;
    if (!pd || pd.type !== 'raise' || pd.player !== 0) return '';
    const p = g.players[0];
    const total = pd.total;
    const cash = p ? p.cash : 0;
    const short = Math.max(0, total - cash);
    const owned = Object.keys(g.owners || {}).map(Number).filter(function (i) { return g.owners[i] === 0; }).sort(function (a, b) { return a - b; });
    const rows = owned.length ? owned.map(function (i) {
      const t = R.tileAt(i);
      if (!t) return '';
      const lv = R.levelOf(g, i);
      return '<div class="mp-raise-row">' +
        '<div class="mp-raise-info"><b>' + esc(t.name) + '</b><small>' + esc(t.type === 'station' ? '车站' : '等级 ' + lv) + ' · 已投入 ' + money(t.price + lv * t.upgrade) + '</small></div>' +
        '<button class="mp-btn sm primary" type="button" data-mp-raise-sell="' + i + '">变卖 ' + money(R.sellQuote(g, i)) + '</button>' +
      '</div>';
    }).join('') : '<div class="mp-raise-empty">没有可变卖的地产了，只能宣布破产。</div>';
    const enough = cash >= total;
    return '<div class="mp-sheet-head"><b class="mp-sheet-title">筹钱 · ' + esc(raiseTitle(g, pd)) + '</b>' +
      '<button class="mp-sheet-close" type="button" data-mp-raise-close aria-label="收起筹钱面板">×</button></div>' +
      '<div class="mp-raise-status">' +
        '<div class="mp-raise-stat"><span>需要支付</span><b>' + money(total) + '</b></div>' +
        '<div class="mp-raise-stat' + (enough ? ' ok' : ' warn') + '"><span>现有现金</span><b>' + money(cash) + '</b></div>' +
        '<div class="mp-raise-stat' + (enough ? ' ok' : ' warn') + '"><span>' + (enough ? '已筹齐' : '还差') + '</span><b>' + (enough ? '可以支付' : money(short)) + '</b></div>' +
      '</div>' +
      '<p class="mp-tip">变卖地产按已投入金额的 60% 回收，地块回到未售出状态；可以先卖一部分，筹够再支付。</p>' +
      '<div class="mp-raise-list">' + rows + '</div>' +
      '<div class="mp-raise-actions">' +
        '<button class="mp-btn primary" type="button" data-mp-raise-pay' + (enough ? '' : ' disabled') + '>' + (pd.reason === 'event' ? '支付并结算' : '支付 ' + money(total)) + '</button>' +
        '<button class="mp-btn ghost danger" type="button" data-mp-raise-bankrupt' + (enough ? ' disabled' : '') + '>宣布破产</button>' +
      '</div>' +
      (UI.bankruptConfirm ? '<div class="mp-raise-confirm"><span>确定放弃筹钱并宣告破产？本局会直接结束。</span>' +
        '<button class="mp-op-btn" type="button" data-mp-bankrupt-cancel>再想想</button>' +
        '<button class="mp-op-btn danger" type="button" data-mp-bankrupt-confirm>确定破产</button></div>' : '') +
      '<p class="mp-sheet-hint">联系人缺钱时会随机变卖地产筹钱，仍然保持全随机。</p>';
  }
  function raiseModalHtml(g) {
    const pd = g.pending;
    if (!pd || pd.type !== 'raise' || pd.player !== 0 || !UI.raiseOpen) return '';
    return '<div class="mp-invite-mask mp-sheet-mask" data-mp-raise-mask role="dialog" aria-modal="true" aria-label="筹钱">' +
      '<div class="mp-invite-sheet mp-sheet" data-mp-raise-sheet>' + raiseSheetHtml(g) + '</div></div>';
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
        '<span class="mp-game-top-right">' + soundBtnHtml() + fastBtnHtml() +
          '<button class="mp-op-btn" type="button" data-mp-end>结束本局</button></span>' +
      '</div>' +
      confirm +
      '<div class="mp-board-wrap"><div class="mp-board" aria-label="大富翁棋盘">' +
        R.BOARD.map(function (t) { return renderTile(t, g); }).join('') +
        renderCenter(r, g, fresh) +
      '</div></div>' +
      renderPlayers(g) +
      renderLog(g) +
      raiseModalHtml(g) +
      tileModalHtml(g) +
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
          '<span class="mp-room-side">' + soundBtnHtml() + fastBtnHtml() + '<span class="mp-room-count">' + ready + ' / 4 人</span></span></div>' +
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
        '<span class="mp-hero-actions"><button class="mp-btn primary big" type="button" data-mp-create>开房间</button>' +
          '<span class="mp-hero-toggles">' + soundBtnHtml() + fastBtnHtml() + '</span></span>' +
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
        '<div class="mp-prefs"><button class="mp-pref' + (d.autoChat ? ' on' : '') + '" type="button" data-mp-autochat>赛后自动发聊天：' + (d.autoChat ? '开' : '关') + '</button></div>' +
      '</section>' +
      '<section class="mp-panel">' +
        '<span class="mp-kicker">最近战绩</span>' + histHtml +
      '</section>' +
      '<p class="mp-tip center">本地单机 · 不联网 · 初始 ' + money(R.START_CASH) + ' · 经过起点 +' + R.PASS_GO + '</p>' +
    '</div>';
  }

  function finishMoveAnim(move) {
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    if (UI.root) {
      const gameEl = UI.root.querySelector('.mp-game');
      if (gameEl) gameEl.classList.remove('mp-animating');
      const layer = UI.root.querySelector('.mp-move-layer');
      if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
      const tok = UI.root.querySelector('.mp-token[data-mp-token="' + move.player + '"]');
      if (tok) tok.style.visibility = '';
      const dest = UI.root.querySelector('.mp-tile[data-mp-tile="' + move.to + '"]');
      if (dest) {
        dest.classList.add('arrive');
        setTimeout(function () { if (dest && dest.classList.contains('arrive')) dest.classList.remove('arrive'); }, 1200);
      }
    }
    const g2 = load().room && load().room.game;
    if (g2 && g2.lastLanding && g2.lastLanding.seq === move.seq && g2.lastLanding.text) {
      try { if (typeof H.toast === 'function') H.toast(g2.lastLanding.text, 2600); } catch (e) {}
    }
    schedule();
  }
  /* 移动动画中点击棋盘或任意按钮：立刻跳到落点并给出结果提示 */
  function skipMoveAnim() {
    if (!UI.animating) return;
    clearAnimTimers();
    const g = load().room && load().room.game;
    const move = g && g.move;
    if (move && UI.lastMoveSeq === move.seq) {
      finishMoveAnim(move);
      return;
    }
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    if (UI.root) {
      const gameEl = UI.root.querySelector('.mp-game');
      if (gameEl) gameEl.classList.remove('mp-animating');
      renderRoot();
    }
  }
  function runMoveAnim(g, move) {
    const root = UI.root;
    if (!root) { UI.animating = false; return; }
    const board = root.querySelector('.mp-board');
    const fromEl = board && board.querySelector('[data-mp-tile="' + move.from + '"]');
    const toEl = board && board.querySelector('[data-mp-tile="' + move.to + '"]');
    if (!board || !fromEl || !toEl || !move.steps) { finishMoveAnim(move); return; }
    const p = g.players[move.player];
    const ava = playerAvatar(p);
    const layer = document.createElement('div');
    layer.className = 'mp-move-layer';
    const float = document.createElement('span');
    float.className = 'mp-token mp-token-float' + (ava ? ' has-img' : '');
    float.style.setProperty('--pc', p && p.color ? p.color : '#c45b4d');
    if (ava) float.style.backgroundImage = 'url("' + String(ava).replace(/"/g, '%22') + '")';
    else float.textContent = (p && p.name || '?').slice(0, 1);
    layer.appendChild(float);
    board.appendChild(layer);
    const real = board.querySelector('.mp-token[data-mp-token="' + move.player + '"]');
    if (real) real.style.visibility = 'hidden';
    function centerOf(idx) {
      const el = board.querySelector('[data-mp-tile="' + idx + '"]');
      if (!el) return null;
      const br = board.getBoundingClientRect(), er = el.getBoundingClientRect();
      return { x: er.left + er.width / 2 - br.left, y: er.top + er.height / 2 - br.top };
    }
    const path = [move.from];
    let cur = move.from;
    const steps = Math.max(1, Math.min(12, Number(move.steps) || 1));
    for (let s = 1; s <= steps; s++) { cur = (cur + 1) % R.BOARD.length; path.push(cur); }
    if (path[path.length - 1] !== move.to) path.push(move.to);
    const fast = !!UI.animFast;
    const lead = fast ? 45 : 110;
    const tail = fast ? 50 : 110;
    const per = Math.max(fast ? 22 : 45, Math.min(fast ? 45 : 100, Math.floor((UI.animUntil - Date.now() - lead - tail) / Math.max(1, path.length))));
    const c0 = centerOf(path[0]);
    if (c0) {
      float.style.transform = 'translate(' + (c0.x - 9) + 'px,' + (c0.y - 9) + 'px)';
      float.style.opacity = '1';
    }
    let i = 1;
    function next() {
      if (!isActive() || !UI.animating) { clearAnimTimers(); return; }
      if (i >= path.length) {
        animLater(tail, function () { finishMoveAnim(move); });
        return;
      }
      const c = centerOf(path[i]);
      if (c) float.style.transform = 'translate(' + (c.x - 9) + 'px,' + (c.y - 9) + 'px)';
      i++;
      animLater(per, next);
    }
    animLater(lead, next);
  }

  function renderRoot() {
    load();
    settleIfNeeded();
    if (!UI.root || !isActive()) return;
    if (tickInvites()) save();
    clearAnimTimers();
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    const r = DB.room;
    const g = r && r.game;
    let freshMove = null;
    if (g && g.move && g.move.seq && g.move.seq !== UI.lastMoveSeq) {
      UI.lastMoveSeq = g.move.seq;
      freshMove = g.move;
      UI.tileDetail = null;
    }
    const oldMp = UI.root.querySelector('.mp');
    const oldScroll = oldMp ? oldMp.scrollTop : 0;
    const oldSheet = UI.root.querySelector('.mp-invite-sheet');
    const sheetScroll = oldSheet ? oldSheet.scrollTop : 0;
    UI.root.innerHTML = !r ? renderLobby() : (r.game ? renderGame(r) : renderRoom(r));
    const newMp = UI.root.querySelector('.mp');
    if (newMp) newMp.scrollTop = oldScroll;
    const ns = UI.root.querySelector('.mp-invite-sheet');
    if (ns) ns.scrollTop = sheetScroll;
    if (freshMove) {
      const skip = prefersReducedMotion() || !!(g.pending && g.pending.type === 'raise');
      if (skip) {
        if (g.lastLanding && g.lastLanding.seq === g.move.seq && g.lastLanding.text) {
          try { if (typeof H.toast === 'function') H.toast(g.lastLanding.text, 2600); } catch (e) {}
        }
      } else {
        const steps = Math.max(1, Math.min(12, Number(freshMove.steps) || 1));
        const fast = fastMode();
        UI.animating = true;
        UI.animFast = fast;
        UI.animUntil = Date.now() + (fast ? (60 + steps * 38) : (190 + steps * 80));
        const gameEl = UI.root.querySelector('.mp-game');
        if (gameEl) gameEl.classList.add('mp-animating');
        requestAnimationFrame(function () { if (isActive() && UI.animating) runMoveAnim(g, freshMove); });
      }
    }
    schedule();
  }

  /* ---------------- 点击处理 ---------------- */
  function resetGameUi() {
    clearAnimTimers();
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.tileDetail = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.confirm = '';
  }
  function onRootClick(e) {
    if (e.target && e.target.matches) {
      if (e.target.matches('[data-mp-invite-mask]')) {
        UI.inviteOpen = false; UI.inviteSel = {}; renderRoot(); return;
      }
      if (e.target.matches('[data-mp-tile-mask]')) {
        UI.tileDetail = null; renderRoot(); return;
      }
      if (e.target.matches('[data-mp-raise-mask]')) {
        UI.raiseOpen = false; UI.bankruptConfirm = false; renderRoot(); return;
      }
    }
    if (UI.animating && e.target && e.target.closest && e.target.closest('.mp-game')) {
      const exempt = e.target.closest('[data-mp-sound],[data-mp-fast],[data-mp-autochat],[data-mp-copy],[data-mp-send-chat]');
      if (!exempt) { skipMoveAnim(); return; }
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
    if (ds.mpFast != null) {
      DB.fast = !DB.fast;
      save();
      toast(DB.fast ? '快速模式已开：机器人更快、动画更短' : '已切回标准节奏');
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpAutochat != null) {
      DB.autoChat = !DB.autoChat;
      save();
      toast(DB.autoChat ? '赛后会发到联系人的聊天' : '已关闭赛后自动发聊天');
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpCopy != null) { copyReport(); return; }
    if (ds.mpSendChat != null) { sendResultToChat(false); return; }
    if (UI.readonly) { toast('另一个窗口正在操作大富翁，本窗口只读'); return; }
    if (UI.animating) return;
    if (ds.mpTile != null) { UI.tileDetail = Number(ds.mpTile); sfx('click'); renderRoot(); return; }
    if (ds.mpTileClose != null) { UI.tileDetail = null; sfx('click'); renderRoot(); return; }
    if (ds.mpTileUpgrade != null) { userUpgradeFromSheet(Number(ds.mpTileUpgrade)); renderRoot(); return; }
    if (ds.mpTileSell != null) { userSellFromSheet(Number(ds.mpTileSell)); renderRoot(); return; }
    if (ds.mpRaiseOpen != null) { UI.raiseOpen = true; UI.bankruptConfirm = false; sfx('click'); renderRoot(); return; }
    if (ds.mpRaiseClose != null) { UI.raiseOpen = false; UI.bankruptConfirm = false; sfx('click'); renderRoot(); return; }
    if (ds.mpRaiseSell != null) { userSellWhilePending(Number(ds.mpRaiseSell)); renderRoot(); return; }
    if (ds.mpRaisePay != null) { userPayRaise(); renderRoot(); return; }
    if (ds.mpRaiseBankrupt != null) { UI.bankruptConfirm = true; renderRoot(); return; }
    if (ds.mpBankruptCancel != null) { UI.bankruptConfirm = false; sfx('click'); renderRoot(); return; }
    if (ds.mpBankruptConfirm != null) { userDeclareBankrupt(); renderRoot(); return; }
    if (ds.mpCreate != null) {
      createRoom(); UI.inviteOpen = false; UI.inviteSel = {}; UI.confirm = '';
      resetGameUi(); sfx('open'); renderRoot(); return;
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
      resetGameUi(); UI.lastMoveSeq = 0;
      renderRoot(); toast('房间已关闭'); return;
    }
    if (ds.mpConfirmCancel != null) { UI.confirm = ''; renderRoot(); return; }
    if (ds.mpEnd != null) { UI.confirm = 'end'; renderRoot(); return; }
    if (ds.mpEndConfirm != null) {
      const r = room();
      if (r) { r.game = null; pushRoomLog(r, '本局被结束，未计入战绩。'); save(); }
      resetGameUi(); UI.lastMoveSeq = 0;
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
      resetGameUi(); UI.lastMoveSeq = 0;
      renderRoot(); return;
    }
  }

  /* ---------------- 面板注册 / 生命周期 ---------------- */
  function build(root) {
    gen++;
    clearTimers();
    clearAnimTimers();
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
    UI.tileDetail = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    const g0 = DB.room && DB.room.game;
    UI.lastMoveSeq = (g0 && g0.move && g0.move.seq) || 0;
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
    clearAnimTimers();
    stopLockWatch();
    dropLock();
    UI.root = null;
    UI.inviteOpen = false;
    UI.inviteSel = {};
    UI.confirm = '';
    UI.tileDetail = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.lastMoveSeq = 0;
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
