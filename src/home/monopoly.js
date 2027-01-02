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
  const RAND = window.YanioMini || {};

  const ROOM_SEATS = 3;
  const DICE_FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const AI_NAMES = ['阿澈', '小满', '知夏', '北北', '南枝', '阿遥', '栗子', '十一'];
  const ACCEPT_LINES = ['好呀，带我上桌。', '行，正好想玩一局。', '收到，我找个好位置。', '可以，别收我太多租～'];
  const REJECT_LINES = ['今天有点忙，下次吧。', '我先看看你们玩，改天来。', '手头还有事，不坐啦～'];
  const NO_ROOM_TIP = '先开一个房间再邀请联系人。';
  const ZOOM_HINT = '拖动看地图 · 点地块看租金 · 点击可跳过移动';
  let zoomHintTimer = null;

  let DB = null;
  const UI = {
    root: null, inviteOpen: false, inviteSel: {}, confirm: '',
    lockHeld: false, readonly: false, releaseLock: null, lastRollAt: 0,
    tileDetail: null, raiseOpen: true, bankruptConfirm: false,
    zoomOpen: false, zoom: 1.65, zoomFocus: false,
    animating: false, animUntil: 0, animFast: false, lastMoveSeq: 0,
    playerDetail: null, lastTurnKey: '', chatSentKey: ''
  };
  let timers = [];
  let animTimers = [];
  let gen = 0;
  let lockWatch = null;

  function toast(msg) {
    try { if (window.YanioGamePrefs && window.YanioGamePrefs.say) window.YanioGamePrefs.say(msg); } catch (e) {}
    if (!isActive()) return;
    try { if (typeof H.toast === 'function') H.toast(msg, 2200); } catch (e) {}
  }
  function ensureRand(g) {
    if (!g) return null;
    if (!g.rand && RAND.randomEnsure) g.rand = RAND.randomEnsure('monopoly');
    return g.rand || null;
  }
  function randMode(g) { const r = ensureRand(g); return r ? r.modeId : ''; }
  function randEvent(g) { const r = ensureRand(g); return r ? r.eventId : ''; }
  function passGoBonus(g) { return R.PASS_GO + (randMode(g) === 'startUp' ? 200 : 0); }
  function randSwap(idx, g) {
    if (!g || !RAND.randomMaybe) return false;
    const owner = g.players && g.players[idx];
    if (!owner || !owner.contactId) return false;
    const holder = { rand: ensureRand(g) };
    const next = RAND.randomMaybe('monopoly', holder, { p: 0.24, minGap: 6000 });
    if (!next) return false;
    g.rand = holder.rand;
    const p = g.players && g.players[idx];
    const nm = p ? p.name : '联系人';
    R.log(g, nm + ' 触发随机更换：' + RAND.randomSummary(next));
    toast(nm + ' 随机更换：' + RAND.randomSummary(next));
    return true;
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
    return GP ? GP.speedMul(sp) : SPEEDS[sp].mul;
  }
  function speedCls() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    return ' mp-speed-' + sp;
  }
  function refreshSpeedUi() {
    if (!DB) return;
    const sp = SPEEDS[DB.speed] ? DB.speed : 'slow';
    const lbl = SPEEDS[sp].label;
    const scope = (UI && UI.root) || document;
    if (scope && scope.querySelectorAll) {
      const nodes = scope.querySelectorAll('.mp');
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].classList.remove('mp-speed-slow', 'mp-speed-normal', 'mp-speed-fast');
        nodes[i].classList.add('mp-speed-' + sp);
      }
    }
    const labels = document.querySelectorAll('[data-mp-speed-label]');
    for (let i = 0; i < labels.length; i++) labels[i].textContent = lbl;
    if (GP && GP.syncSeg) GP.syncSeg('data-mp-speed-opt', sp, UI && UI.root ? UI.root : document);
    const btns = document.querySelectorAll('[data-mp-speed-cycle]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const spEl = b.querySelector('span');
      if (spEl) spEl.textContent = lbl;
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
      v: 1,
      sound: true,
      music: true,
      vol: 70,
      diff: 'easy',
      speed: 'slow',
      fast: false,
      autoChat: false,
      auto: false,
      map: 'small',
      turnLimit: 0,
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
    const mapId = R.normalizeMapId(raw.map);
    const board = R.boardOf(mapId);
    const boardLen = board.length;
    const players = src.map(function (x, i) {
      if (!x || typeof x !== 'object') return null;
      return {
        seat: i,
        name: String(x.name || (i === 0 ? '我' : ('玩家 ' + (i + 1)))).slice(0, 24),
        isUser: i === 0,
        contactId: i === 0 ? '' : String(x.contactId || ''),
        color: R.PLAYER_COLORS[i % R.PLAYER_COLORS.length],
        cash: Math.max(0, Math.min(99999999, Math.round(Number(x.cash) || 0))),
        pos: ((Math.trunc(Number(x.pos) || 0) % boardLen) + boardLen) % boardLen,
        jail: x.jail > 0 ? 1 : 0,
        freeRent: Math.max(0, Math.min(9, Math.trunc(Number(x.freeRent) || 0))),
        bankrupt: !!x.bankrupt
      };
    });
    if (players.some(function (p) { return !p; })) return null;
    const game = {
      phase: raw.phase, map: mapId, diff: R.normalizeDiff(raw.diff), turnLimit: Math.max(0, Math.min(999, Math.trunc(Number(raw.turnLimit) || 0))),
      players: players, owners: {}, levels: {},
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
        from: ((Math.trunc(Number(raw.move.from) || 0) % boardLen) + boardLen) % boardLen,
        to: ((Math.trunc(Number(raw.move.to) || 0) % boardLen) + boardLen) % boardLen,
        steps: Math.max(0, Math.min(12, Math.trunc(Number(raw.move.steps) || 0)))
      };
      if (mv.seq > 0 && mv.player >= 0 && mv.player < players.length) game.move = mv;
    }
    if (raw.lastLanding && typeof raw.lastLanding === 'object') {
      const ll = raw.lastLanding;
      const seq = Math.max(0, Math.trunc(Number(ll.seq) || 0));
      const pi = Math.trunc(Number(ll.player));
      const tileIdx = ((Math.trunc(Number(ll.tile) || 0) % boardLen) + boardLen) % boardLen;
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
        if (!(ti >= 0 && ti < boardLen)) return;
        if (!R.isBuyable(board[ti])) return;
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
    if (raw.mortgaged && typeof raw.mortgaged === 'object') {
      game.mortgaged = {};
      Object.keys(raw.mortgaged).forEach(function (k) {
        const ti = Number(k);
        if (game.owners[ti] != null && raw.mortgaged[k]) game.mortgaged[ti] = true;
      });
    }
    if (raw.eventDecks && typeof raw.eventDecks === 'object') {
      game.eventDecks = {};
      ['chance', 'fate'].forEach(function (key) {
        const dk = raw.eventDecks[key];
        if (!dk || typeof dk !== 'object') return;
        game.eventDecks[key] = {
          deck: Array.isArray(dk.deck) ? dk.deck.filter(function (id) { return !!R.eventById(id); }).slice(-20) : [],
          discard: Array.isArray(dk.discard) ? dk.discard.filter(function (id) { return !!R.eventById(id); }).slice(-20) : []
        };
      });
    }
    if (raw.tradeTrust && typeof raw.tradeTrust === 'object') {
      game.tradeTrust = {};
      Object.keys(raw.tradeTrust).forEach(function (k) {
        const i = Number(k);
        if (Number.isInteger(i) && i >= 0 && i < players.length) game.tradeTrust[i] = Math.max(-3, Math.min(3, Math.trunc(Number(raw.tradeTrust[k]) || 0)));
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
          const tileIdx = (pt >= 0 && pt < boardLen) ? pt : null;
          let eventId = '';
          if (reason === 'event') {
            const ev = R.eventById(raw.pending.eventId);
            eventId = ev ? ev.id : '';
          }
          if (total > 0 && (reason !== 'event' || eventId)) {
            game.pending = { type: 'raise', player: 0, total: total, to: to, reason: reason, tile: tileIdx, eventId: eventId };
          }
        } else if (raw.pending.type === 'tradeOffer') {
          const fromIdx = Number(raw.pending.from);
          const price = Math.max(0, Math.round(Number(raw.pending.price) || 0));
          if (pt >= 0 && pt < boardLen && Number.isInteger(fromIdx) && fromIdx > 0 && fromIdx < players.length && price > 0) {
            game.pending = { type: 'tradeOffer', player: 0, from: fromIdx, tile: pt, price: price };
          }
        } else if (pt >= 0 && pt < boardLen && ['buy', 'upgrade', 'auction'].indexOf(raw.pending.type) >= 0) {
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
      map: R.normalizeMapId(raw.map),
      turnLimit: Math.max(0, Math.min(999, Math.trunc(Number(raw.turnLimit) || 0))),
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
        map: R.normalizeMapId(x.map),
        diff: (x.diff && R.DIFFS && R.DIFFS[x.diff]) ? x.diff : '',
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
    out.music = v.music !== false;
    out.vol = Math.max(0, Math.min(100, v.vol == null ? 70 : Number(v.vol) || 0));
    out.diff = (R.DIFFS && R.DIFFS[v.diff]) ? v.diff : 'easy';
    out.speed = normSpeed(v.speed, v.fast);
    out.fast = out.speed === 'fast';
    out.autoChat = !!v.autoChat;
    out.auto = !!v.auto;
    out.map = R.normalizeMapId(v.map);
    out.turnLimit = Math.max(0, Math.min(999, Math.trunc(Number(v.turnLimit) || 0)));
    const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
    out.stats = {
      games: Math.max(0, Math.trunc(Number(st.games) || 0)),
      wins: Math.max(0, Math.trunc(Number(st.wins) || 0)),
      losses: Math.max(0, Math.trunc(Number(st.losses) || 0)),
      bestWorth: Math.max(0, Math.round(Number(st.bestWorth) || 0)),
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
          bestWorth: Math.max(0, Math.round(Number(b.bestWorth) || 0)),
          streak: Math.max(0, Math.trunc(Number(b.streak) || 0)),
          bestStreak: Math.max(0, Math.trunc(Number(b.bestStreak) || 0))
        };
      });
    }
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
      case 'sell':
        tone(520, 0.09, { type: 'triangle', vol: 0.06 });
        tone(390, 0.12, { type: 'triangle', vol: 0.055, at: 0.07 });
        noise(0.04, { filter: 'bandpass', freq: 2500, q: 1.1, vol: 0.04, at: 0.02 });
        break;
      case 'auction':
        noise(0.05, { filter: 'lowpass', freq: 620, vol: 0.11 });
        tone(180, 0.1, { type: 'triangle', to: 120, vol: 0.07 });
        tone(740, 0.14, { type: 'triangle', vol: 0.055, at: 0.12 });
        break;
      case 'trade':
        tone(587, 0.1, { type: 'triangle', vol: 0.06 });
        tone(784, 0.13, { type: 'sine', vol: 0.05, at: 0.08 });
        break;
      case 'bankrupt':
        noise(0.22, { filter: 'lowpass', freq: 320, vol: 0.12 });
        [330, 262, 196].forEach(function (f, i) { tone(f, 0.24, { type: 'sawtooth', vol: 0.045, at: i * 0.13 }); });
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
  function inviteDelay() { return Math.round(randInt(1200, 2500) * speedMul()); }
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
      (winner ? winner.name + ' 获胜' : '对局结束') + ' · ' + (g.turnCount || 0) + ' 次行动。我 ' +
      money(theirWorth) + '，你 ' + money(userWorth) + '。';
    return base + ' ' + (line || '下次再来一局～');
  }
  function resultChatKey(r, g) {
    return (r ? r.code : '') + '|' + (g && g.endedAt ? g.endedAt : 0) + '|' + (g && g.turnCount ? g.turnCount : 0) + '|' + (g && g.winner != null ? g.winner : -1);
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
    const sentKey = resultChatKey(r, g);
    if (!silent && UI.chatSentKey === sentKey) {
      toast('本局战报已经发过聊天啦');
      return true;
    }
    let okCount = 0;
    targets.forEach(function (c) {
      const cp = g.players.find(function (p) { return p && !p.isUser && p.contactId === c.id; });
      const contactWon = !!(cp && g.winner != null && g.players[g.winner] === cp);
      let line = (c.id === g.afterCid && g.afterLine) ? g.afterLine : '';
      if (!line) line = pickContactLine(c.id, '', 40) || fallbackAfterLine(!!g.userWin, contactWon, !!(cp && cp.bankrupt));
      if (pushLineToChat(c.id, buildChatReport(g, c.id, line))) okCount++;
    });
    if (okCount > 0) UI.chatSentKey = sentKey;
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
    const mapId = R.normalizeMapId(d.map);
    const limit = Math.max(0, Math.min(999, Math.trunc(Number(d.turnLimit) || 0)));
    d.room = {
      code: genCode(), createdAt: Date.now(), map: mapId, turnLimit: limit, seats: [null, null, null],
      log: [], game: null
    };
    pushRoomLog(d.room, '房间已创建，地图：' + R.MAPS[mapId].name + '（' + R.MAPS[mapId].desc + '）' + (limit ? '，限 ' + limit + ' 次行动' : '') + '。');
    pushRoomLog(d.room, '拉一位联系人就能开局。');
    save();
    return d.room;
  }
  function setMap(mapId) {
    if (!R.MAPS[mapId]) return false;
    const d = load();
    const r = d.room;
    if (r && r.game) { toast('对局进行中，先结束本局再换地图'); return false; }
    d.map = mapId;
    if (r) {
      r.map = mapId;
      pushRoomLog(r, '地图已切换为 ' + R.MAPS[mapId].name + '（' + R.MAPS[mapId].desc + '）。');
    }
    save();
    return true;
  }
  function setTurnLimit(limit) {
    const n = Math.max(0, Math.min(999, Math.trunc(Number(limit) || 0)));
    const d = load();
    const r = d.room;
    if (r && r.game) { toast('对局进行中，先结束本局再改行动上限'); return false; }
    d.turnLimit = n;
    if (r) {
      r.turnLimit = n;
      pushRoomLog(r, n ? '行动上限设为 ' + n + ' 次（到点按总资产结算）。' : '已取消行动上限。');
    }
    save();
    return true;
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
      if (!s.due) s.due = now + Math.round(1800 * speedMul());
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
    const mapId = R.normalizeMapId(r.map);
    const limit = Math.max(0, Math.min(999, Math.trunc(Number(r.turnLimit) || 0)));
    load().map = mapId;
    load().turnLimit = limit;
    const diff = R.normalizeDiff(load().diff);
    r.game = R.createGame(opponents, { userName: myName(), now: Date.now(), rng: Math.random, map: mapId, turnLimit: limit, diff: diff });
    if (RAND.randomRoll) r.game.rand = RAND.randomRoll('monopoly', null);
    pushRoomLog(r, '新对局开始：你 + ' + ready.length + ' 位对手 · ' + R.MAPS[mapId].name + '（' + R.MAPS[mapId].desc + '）' + (limit ? ' · 限 ' + limit + ' 次行动' : '') + '。');
    clearAnimTimers();
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.tileDetail = null;
    UI.playerDetail = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.zoomOpen = mapId === 'large';
    UI.zoomFocus = UI.zoomOpen;
    UI.lastTurnKey = '';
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
    const gdiff = R.normalizeDiff(g.diff);
    if (!st.byDiff || typeof st.byDiff !== 'object') st.byDiff = {};
    const dst = st.byDiff[gdiff] || (st.byDiff[gdiff] = { games: 0, wins: 0, losses: 0, bestWorth: 0, streak: 0, bestStreak: 0 });
    st.games += 1;
    dst.games += 1;
    if (won) { st.wins += 1; st.streak += 1; } else { st.losses += 1; st.streak = 0; }
    st.bestStreak = Math.max(st.bestStreak || 0, st.streak);
    if (won) { dst.wins += 1; dst.streak = (dst.streak || 0) + 1; } else { dst.losses += 1; dst.streak = 0; }
    dst.bestStreak = Math.max(dst.bestStreak || 0, dst.streak || 0);
    const userWorth = R.netWorth(g, 0);
    if (RAND.recordOther) {
      const ach = [];
      if (won) ach.push({ id: 'win', label: '大富翁首胜' });
      if (won && gdiff !== 'easy' && userWorth >= 5000) ach.push({ id: 'rich', label: '资产过五千' });
      if (gdiff !== 'easy' && (g.turnCount || 0) >= 20) ach.push({ id: 'marathon', label: '持久战' });
      const rec = RAND.recordOther('monopoly', userWorth, { ach: ach });
      if (rec && rec.unlocked && rec.unlocked.length) try { toast('成就解锁：' + rec.unlocked.join('、')); } catch (e) {}
    }
    st.bestWorth = Math.max(st.bestWorth || 0, userWorth);
    dst.bestWorth = Math.max(dst.bestWorth || 0, userWorth);
    const winner = g.winner != null ? g.players[g.winner] : null;
    const entry = {
      at: Date.now(), code: r.code, map: R.normalizeMapId(g.map),
      diff: gdiff,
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
    pushRoomLog(r, '对局结束：' + (winner ? winner.name : '') + ' 获胜（' + g.turnCount + ' 次行动）。');
    save();
    if (d.autoChat && targets.length) {
      try { if (sendResultToChat(true)) toast('赛果已自动发到聊天'); } catch (e) {}
    }
    return true;
  }
  function buildReport(r, g) {
    const winner = g.winner != null ? g.players[g.winner] : null;
    const lines = ['大富翁 · 房间 #' + (r ? r.code : ''), '结果：' + (winner ? winner.name + ' 获胜' : '已结束') + ' · ' + (g.turnCount || 0) + ' 次行动'];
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
      text: text || R.tileName(tileIdx, g),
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

  function afterEventMove(g, pIdx, isBot, res, depth) {
    if (!res || !res.applied || res.movedTo == null) return;
    const p = g.players[pIdx];
    if (g.move && p) g.move.to = p.pos;
    if (res.skipLanding || g.phase === 'over' || !p || p.bankrupt) return;
    if ((depth || 0) >= 4) return;
    resolveLanding(g, pIdx, isBot, (depth || 0) + 1);
    if (g.move && g.players[pIdx]) g.move.to = g.players[pIdx].pos;
  }
  function resolveLanding(g, pIdx, isBot, depth) {
    const p = g.players[pIdx];
    if (!p || p.bankrupt || g.phase === 'over') return;
    const tile = R.tileAt(p.pos, g);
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
          if (R.botWantsBuy(Math.random, g)) {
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
            if (R.botWantsUpgrade(Math.random, g)) {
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
      if (p.freeRent > 0) {
        p.freeRent = Math.max(0, p.freeRent - 1);
        R.log(g, who + ' 使用免租券，免去了 ' + rent + ' 元租金。');
        sfx('click');
        return;
      }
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
      if (randEvent(g) === 'taxFree') {
        R.log(g, who + ' 遇到免税日，本次所得税全免。');
        sfx('click');
        return;
      }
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
      const ev = R.drawPileEvent ? R.drawPileEvent(g, tile.type, Math.random) : R.drawEvent(Math.random);
      if (!ev) return;
      if (!isBot) {
        const need = R.eventRequired(g, 0, ev);
        if (need > p.cash) {
          setPendingRaise(g, { total: need, to: null, reason: 'event', eventId: ev.id, tile: null });
          R.log(g, '抽到「' + ev.title + '」：需要支付 ' + need + ' 元，现金不足，请变卖地产筹钱（还差 ' + (need - p.cash) + ' 元）。');
          sfx('click');
          return;
        }
        const res = R.applyEventDef(g, 0, ev, { rng: Math.random });
        afterEventMove(g, 0, false, res, depth);
      } else {
        const res = R.applyEventDef(g, pIdx, ev, { rng: Math.random });
        afterEventMove(g, pIdx, true, res, depth);
      }
      sfx('event');
      return;
    }
    if (tile.type === 'police') {
      p.pos = R.jailIndex(g);
      p.jail = 1;
      if (g.move) g.move.to = p.pos;
      R.log(g, who + ' 被巡警带去监狱，下回合暂停。');
      sfx('jail');
      return;
    }
    if (tile.type === 'jail') { R.log(g, who + ' 只是路过监狱，探望了一下。'); return; }
    if (tile.type === 'parking') { R.log(g, who + ' 在免费停车场歇了一会儿。'); return; }
    if (tile.type === 'start') {
      p.cash += R.STOP_BONUS;
      R.log(g, who + ' 正好停在起点，额外领取 ' + R.STOP_BONUS + ' 元。');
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
    const moved = R.moveBy(p.pos, steps, g);
    p.pos = moved.pos;
    g.move = { seq: (g.move && g.move.seq ? g.move.seq : 0) + 1, player: 0, from: startPos, to: moved.pos, steps: steps };
    const pgBonus = passGoBonus(g);
    R.log(g, '你 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + pgBonus + ' 元。' : '。'));
    if (moved.passedStart) p.cash += pgBonus;
    sfx('dice');
    const landingStart = g.log.length;
    resolveLanding(g, 0, false);
    if (g.move && p.pos !== g.move.to) g.move.to = p.pos;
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
    const moved = R.moveBy(p.pos, steps, g);
    p.pos = moved.pos;
    g.move = { seq: (g.move && g.move.seq ? g.move.seq : 0) + 1, player: idx, from: startPos, to: moved.pos, steps: steps };
    const pgBonus = passGoBonus(g);
    R.log(g, p.name + ' 掷出 ' + dice[0] + ' + ' + dice[1] + ' = ' + steps + (moved.passedStart ? '，经过起点 +' + pgBonus + ' 元。' : '。'));
    if (moved.passedStart) p.cash += pgBonus;
    sfx('dice');
    const landingStart = g.log.length;
    resolveLanding(g, idx, true);
    if (g.move && p.pos !== g.move.to) g.move.to = p.pos;
    finishLanding(g, landingStart, idx, p.pos);
    if (g.phase !== 'over' && !g.pending) randSwap(idx, g);
    if (g.phase !== 'over' && !g.pending && R.botTradeOffer) {
      const offer = R.botTradeOffer(g, idx, Math.random);
      if (offer) {
        const ot = R.tileAt(offer.tile, g);
        if (ot) R.log(g, p.name + ' 想以 ' + offer.price + ' 元收购你的「' + ot.name + '」，等你回应。');
        g.pending = offer;
      }
    }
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
    const tile = R.tileAt(pd.tile, g);
    if (!tile) { g.pending = null; return; }
    if (pd.type === 'buy') {
      if (yes) {
        if (R.buyProperty(g, 0, pd.tile)) { toast('买下了「' + tile.name + '」'); sfx('buy'); }
        else { toast('余额不足，没买成'); sfx('click'); }
      } else {
        R.log(g, '你决定先不买「' + tile.name + '」，可以按 8 折拍卖。');
        g.pending = { type: 'auction', player: 0, tile: pd.tile };
        sfx('click');
        save();
        return;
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
  function userAuction(yes) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || !g.pending || g.pending.type !== 'auction' || g.pending.player !== 0) return;
    const pd = g.pending;
    const tile = R.tileAt(pd.tile, g);
    g.pending = null;
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    if (tile && yes) {
      const price = Math.round(tile.price * 0.8 / 10) * 10;
      const buyers = [];
      for (let i = 1; i < g.players.length; i++) {
        const p = g.players[i];
        if (!p || p.bankrupt) continue;
        if (p.cash >= price && (randEvent(g) === 'auctionHeat' || R.botWantsBuy(Math.random, g))) buyers.push(i);
      }
      const buyer = buyers.length ? buyers[Math.floor(Math.random() * buyers.length)] : -1;
      if (buyer >= 0 && R.buyProperty(g, buyer, tile.i, price)) {
        R.log(g, '拍卖：' + g.players[buyer].name + ' 以 8 折 ' + price + ' 元拍下了「' + tile.name + '」。');
        toast(g.players[buyer].name + ' 拍下了「' + tile.name + '」');
        sfx('auction');
      } else {
        R.log(g, '「' + tile.name + '」拍卖流拍，暂时无人接手。');
        toast('拍卖流拍');
        sfx('click');
      }
    } else if (tile) {
      R.log(g, '你放弃拍卖「' + tile.name + '」。');
      sfx('click');
    }
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
  }
  function userTradeOffer(accept) {
    const r = room();
    const g = r && r.game;
    const pd = g && g.pending;
    if (!g || !pd || pd.type !== 'tradeOffer') return false;
    const tile = R.tileAt(pd.tile, g);
    const fromP = g.players[pd.from];
    if (accept) {
      if (!R.executeTrade(g, pd.from, 0, pd.tile, pd.price)) {
        toast((fromP ? fromP.name : '对手') + ' 现金不足，交易取消');
        sfx('click');
        return false;
      }
      toast('以 ' + money(pd.price) + ' 把「' + (tile ? tile.name : '') + '」卖给 ' + (fromP ? fromP.name : '对手'));
      sfx('trade');
    } else {
      if (!g.tradeTrust) g.tradeTrust = {};
      g.tradeTrust[pd.from] = Math.max(-3, (Number(g.tradeTrust[pd.from]) || 0) - 1);
      R.log(g, '你婉拒了 ' + (fromP ? fromP.name : '对手') + ' 收购「' + (tile ? tile.name : '') + '」的报价。');
      sfx('click');
    }
    g.pending = null;
    if (g.phase !== 'over') R.endTurn(g);
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
    return true;
  }
  function autoUserPending() {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || !g.pending || g.pending.player !== 0) return false;
    const pd = g.pending;
    if (pd.type === 'buy' || pd.type === 'upgrade') {
      const yes = pd.type === 'buy' ? R.botWantsBuy(Math.random, g) : R.botWantsUpgrade(Math.random, g);
      userDecide(yes);
      return true;
    }
    if (pd.type === 'auction') {
      userAuction(true);
      return true;
    }
    if (pd.type === 'tradeOffer') {
      const fromP = g.players[pd.from];
      userTradeOffer(!!(fromP && fromP.cash >= pd.price && Math.random() < 0.5));
      return true;
    }
    if (pd.type === 'raise') {
      const p = g.players[0];
      if (p && p.cash < pd.total) R.autoRaise(g, 0, pd.total, Math.random);
      if (p && p.cash >= pd.total) userPayRaise();
      else userDeclareBankrupt();
      return true;
    }
    return false;
  }
  function fastForwardToUser() {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || g.pending) return false;
    let guard = 0;
    let moved = false;
    while (guard++ < 40) {
      const p = R.currentPlayer(g);
      if (!p || p.bankrupt) break;
      if (p.isUser) break;
      if (p.jail > 0) {
        const res = R.beginTurn(g);
        if (res && res.over) break;
        moved = true;
        continue;
      }
      botTurn();
      moved = true;
      if (g.phase === 'over' || g.pending) break;
    }
    clearAnimTimers();
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.lastMoveSeq = (g.move && g.move.seq) || 0;
    if (g.phase === 'over') sfx(g.userWin ? 'win' : 'lose');
    save();
    renderRoot();
    if (moved && g.phase === 'play') toast('已快进到你的回合');
    return moved;
  }
  function userSellWhilePending(tileIdx) {
    const r = room();
    const g = r && r.game;
    const pd = g && g.pending;
    if (!g || !pd || pd.type !== 'raise' || pd.player !== 0) return false;
    const tile = R.tileAt(tileIdx, g);
    if (!tile || g.owners[tileIdx] !== 0) { toast('现在不能变卖这块地'); return false; }
    const amount = R.sellProperty(g, 0, tileIdx);
    if (!amount) { toast('现在不能变卖这块地'); return false; }
    UI.bankruptConfirm = false;
    toast('变卖「' + tile.name + '」回收 ' + money(amount));
    sfx('sell');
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
        const res = R.applyEventDef(g, 0, ev, { rng: Math.random });
        afterEventMove(g, 0, false, res, 1);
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
    if (g.phase !== 'over' && !g.pending) R.endTurn(g);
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
    sfx('bankrupt');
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
    const tile = R.tileAt(tileIdx, g);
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
    const tile = R.tileAt(tileIdx, g);
    if (!tile || g.owners[tileIdx] !== 0) { toast('只能变卖自己的地产'); return false; }
    const amount = R.sellProperty(g, 0, tileIdx);
    if (!amount) { toast('现在不能变卖这块地'); return false; }
    UI.tileDetail = null;
    UI.bankruptConfirm = false;
    toast('变卖「' + tile.name + '」回收 ' + money(amount));
    sfx('sell');
    save();
    return true;
  }

  function userMortgageFromSheet(tileIdx) {
    const g = room() && room().game;
    if (!g || g.phase !== 'play' || g.pending) return false;
    const p = R.currentPlayer(g);
    if (!p || !p.isUser) { toast('只能在自己的回合抵押地产'); return false; }
    const tile = R.tileAt(tileIdx, g);
    const amount = R.mortgageProperty(g, 0, tileIdx);
    if (!amount) { toast('现在不能抵押这块地'); return false; }
    toast('抵押「' + tile.name + '」获得 ' + money(amount));
    sfx('sell'); save(); return true;
  }
  function userRedeemFromSheet(tileIdx) {
    const g = room() && room().game;
    if (!g || g.phase !== 'play' || g.pending) return false;
    const p = R.currentPlayer(g);
    if (!p || !p.isUser) { toast('只能在自己的回合赎回地产'); return false; }
    const tile = R.tileAt(tileIdx, g);
    const cost = R.redeemQuote(g, tileIdx);
    if (p.cash < cost) { toast('现金不足，还差 ' + money(cost - p.cash)); sfx('click'); return false; }
    if (!R.redeemProperty(g, 0, tileIdx)) { toast('现在不能赎回这块地'); return false; }
    toast('赎回「' + tile.name + '」支付 ' + money(cost));
    sfx('buy'); save(); return true;
  }
  function userOfferTrade(tileIdx) {
    const g = room() && room().game;
    if (!g || g.phase !== 'play' || g.pending) return false;
    const owner = g.owners && g.owners[tileIdx];
    if (owner == null || owner === 0) return false;
    const seller = g.players[owner];
    const tile = R.tileAt(tileIdx, g);
    const offer = R.tradeQuote(g, tileIdx);
    const me = g.players[0];
    if (me.cash < offer) { toast('现金不足，出价需要 ' + money(offer)); sfx('click'); return false; }
    if (!R.aiAcceptTrade(g, owner, tileIdx, offer, Math.random)) {
      R.log(g, seller.name + ' 婉拒了你以 ' + offer + ' 元收购「' + tile.name + '」的提议。');
      toast(seller.name + ' 没接受这次报价，可以等 TA 缺钱时再试');
      sfx('click'); save(); return false;
    }
    R.executeTrade(g, 0, owner, tileIdx, offer);
    toast('交易成功：' + money(offer) + ' 买下「' + tile.name + '」');
    sfx('trade'); save(); return true;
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
      later(Math.round(750 * speedMul()), function () {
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
    if (g.pending) {
      if (DB.auto && g.pending.player === 0) {
        later(Math.round(520 * speedMul()), function () {
          if (!isActive()) return;
          const rr = room();
          const gg = rr && rr.game;
          if (!gg || gg.phase !== 'play' || !gg.pending || gg.pending.player !== 0) return;
          if (autoUserPending()) { save(); renderRoot(); }
        });
      }
      return;
    }
    if (!p.isUser) {
      later(Math.round((850 + Math.random() * 550) * speedMul()), function () {
        if (!isActive()) return;
        botTurn();
        save();
        renderRoot();
      });
    } else if (DB.auto) {
      later(Math.round(760 * speedMul()), function () {
        if (!isActive()) return;
        const rr = room();
        const gg = rr && rr.game;
        if (!gg || gg.phase !== 'play' || gg.pending) return;
        const pp = R.currentPlayer(gg);
        if (!pp || !pp.isUser || pp.jail > 0) return;
        userRoll();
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
  function musicBtnHtml() {
    const local = !!(DB && DB.music !== false);
    const sys = sysSound();
    const audible = local && DB.sound !== false && sys.on && sys.vol > 0;
    let label = '音乐开';
    if (!local) label = '音乐关';
    else if (!sys.on || !(sys.vol > 0) || DB.sound === false) label = '静音';
    return '<button class="mp-sound-btn mp-music-btn' + (audible ? ' on' : ' off') + '" type="button" data-mp-music aria-pressed="' + (local ? 'true' : 'false') + '" aria-label="' + (local ? '关闭大富翁背景音乐' : '开启大富翁背景音乐') + '"><span>♫</span><em>' + label + '</em></button>';
  }
  function volBtnHtml() {
    const vol = localVol();
    return '<button class="mp-sound-btn mp-vol-btn" type="button" data-mp-vol aria-label="切换游戏音量，当前 ' + vol + '%" title="游戏音量：' + vol + '%（点击切换 40 / 70 / 100）"><span>∿</span><em>音量 ' + vol + '%</em></button>';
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
    if (isActive() && DB && DB.music !== false && DB.sound !== false) RAND.bgmPlay('monopoly', musicOpts());
    else if (typeof RAND.bgmStop === 'function') RAND.bgmStop('monopoly');
  }
  function refreshMusic() {
    if (RAND && typeof RAND.bgmRefresh === 'function') RAND.bgmRefresh();
  }
  function fastBtnHtml() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    const label = SPEEDS[sp].label;
    return '<button class="mp-sound-btn mp-fast-btn' + (sp === 'fast' ? ' on' : ' off') + '" type="button" data-mp-speed-cycle aria-label="切换游戏速度，当前' + label + '" title="游戏速度：' + label + '（点击切换慢 / 正常 / 快）"><span>' + label + '</span><em>速度</em></button>';
  }
  function prefRowsHtml() {
    const diff = DB && R.DIFFS[DB.diff] ? DB.diff : 'easy';
    const speed = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    const cfg = R.DIFFS[diff];
    const diffSeg = GP ? GP.segHtml('mp', 'diff', diff, null, '挑战难度') : '';
    const speedSeg = GP ? GP.segHtml('mp', 'speed', speed, null, '游戏速度') : '';
    return '<div class="mp-pref-row"><span class="mp-pref-label">挑战难度</span>' + diffSeg + '</div>' +
      '<div class="mp-pref-row"><span class="mp-pref-label">游戏速度</span>' + speedSeg + '</div>' +
      '<div class="mp-pref-row"><span class="mp-pref-label">游戏音量</span>' + volBtnHtml() + '</div>' +
      '<p class="mp-tip mp-pref-note">当前难度：联系人起始 ' + money(Math.round(R.START_CASH * cfg.startMul)) +
        '、买地 ' + Math.round(cfg.buyPct * 100) + '%、升级 ' + Math.round(cfg.upgradePct * 100) +
        '%；速度四款桌游共用，影响机器人思考与走子动画节奏。</p>' +
      '<button class="mp-reset-btn" type="button" data-mp-reset-prefs>恢复默认：简单 · 慢</button>';
  }
  function autoBtnHtml() {
    const on = !!(DB && DB.auto);
    return '<button class="mp-sound-btn mp-auto-btn' + (on ? ' on' : ' off') + '" type="button" data-mp-auto aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '关闭托管自动掷骰' : '开启托管自动掷骰') + '" title="' + (on ? '托管中：你的回合自动掷骰与决定' : '手动操作') + '"><span>▶</span><em>' + (on ? '托管' : '手动') + '</em></button>';
  }
  function mapPickerHtml(currentId, disabled) {
    const cur = R.normalizeMapId(currentId);
    return '<div class="mp-map-pick" role="group" aria-label="选择地图">' + R.MAP_IDS.map(function (id) {
      const m = R.MAPS[id];
      const on = id === cur;
      return '<button class="mp-map-opt' + (on ? ' on' : '') + '" type="button" data-mp-map="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + (disabled ? ' disabled' : '') + '>' +
        '<span class="mp-map-thumb" style="--mp-thumb-n:' + m.size + '" aria-hidden="true"><i></i></span>' +
        '<b>' + esc(m.name) + '</b><small>' + m.size + '×' + m.size + ' · ' + m.tiles.length + ' 格</small></button>';
    }).join('') + '</div>' +
    '<span class="mp-map-note">' + esc(R.MAPS[cur].desc) + ' · ' + esc(R.MAPS[cur].time || '') + '</span>';
  }
  function limitPickerHtml(current) {
    const cur = Math.max(0, Math.trunc(Number(current) || 0));
    const opts = [[0, '不限'], [60, '60 次（约 15 轮/人）'], [100, '100 次（约 25 轮/人）']];
    return '<div class="mp-limit-pick" role="group" aria-label="行动上限（按单人行动次数）">' + opts.map(function (o) {
      const on = cur === o[0];
      return '<button class="mp-limit-opt' + (on ? ' on' : '') + '" type="button" data-mp-limit="' + o[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function statBox(label, value) {
    return '<div class="mp-stat"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  function renderTile(tile, g) {
    const pos = R.tilePos(tile.i, g);
    const owner = g.owners[tile.i];
    const lv = R.levelOf(g, tile.i);
    const cls = ['mp-tile', 'is-' + tile.type];
    if (tile.i % 5 === 0) cls.push('corner');
    if (owner != null) cls.push('owned');
    if (R.isMortgaged && R.isMortgaged(g, tile.i)) cls.push('mortgaged');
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
      if (tile.type === 'start') inner += '<small class="mp-tile-price">+' + R.PASS_GO + '</small>';
      else if (tile.type === 'jail') inner += '<small class="mp-tile-sub">探监</small>';
      else if (tile.type === 'tax') inner += '<small class="mp-tile-price">-' + R.TAX + '</small>';
      else if (tile.type === 'police') inner += '<small class="mp-tile-sub">去监狱</small>';
    }
    if (owner != null) inner += '<span class="mp-owner-dot" aria-hidden="true"></span>';
    if (R.isMortgaged && R.isMortgaged(g, tile.i)) inner += '<span class="mp-mortgage-mark" aria-hidden="true">抵</span>';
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
      const byLimit = !!(g.turnLimit && (g.turnCount || 0) >= g.turnLimit);
      return '<div class="mp-center mp-result ' + (win ? 'win' : 'lose') + '">' +
        '<span class="mp-res-k">对局结束</span>' +
        '<b class="mp-res-title">' + (win ? '你赢了' : '你输了') + '</b>' +
        '<span class="mp-res-sub">' + (winner ? esc(winner.name) + ' 获胜' : '对局结束') + ' · ' + (g.turnCount || 0) + ' 次行动' + (byLimit ? ' · 按总资产结算' : '') + '</span>' +
        '<span class="mp-res-cash">你的总资产 ' + money(R.netWorth(g, 0)) + '</span>' +
        (g.afterLine ? '<span class="mp-res-say">“' + esc(g.afterLine) + '”</span>' : '') +
        '<div class="mp-res-actions">' +
          '<button class="mp-btn primary sm" type="button" data-mp-again>再来一局</button>' +
          '<button class="mp-btn sm" type="button" data-mp-change-map>换图再来</button>' +
          '<button class="mp-btn sm" type="button" data-mp-back-room>回房间</button>' +
          '<button class="mp-btn sm ghost" type="button" data-mp-copy>复制战报</button>' +
          (chatContactsForGame(g).length ? (UI.chatSentKey === resultChatKey(r, g)
            ? '<button class="mp-btn sm ghost" type="button" data-mp-send-chat disabled>已发到聊天</button>'
            : '<button class="mp-btn sm ghost" type="button" data-mp-send-chat>发到聊天</button>') : '') +
        '</div>' +
      '</div>';
    }
    const isMe = !!(p && p.isUser);
    const pending = g.pending;
    let body = '';
    if (pending && pending.type === 'tradeOffer') {
      const t = R.tileAt(pending.tile, g);
      const fromP = g.players[pending.from];
      const p0 = g.players[0];
      const afford = !!(fromP && t && fromP.cash >= pending.price);
      body = '<div class="mp-prompt">' + esc(fromP ? fromP.name : '对手') + ' 想收购你的「' + esc(t ? t.name : '') + '」<small>报价 ' + money(pending.price) + ' · 你现有 ' + money(p0 ? p0.cash : 0) + '</small></div>' +
        '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-trade-accept' + (afford ? '' : ' disabled') + '>接受交易</button>' +
        '<button class="mp-btn sm ghost" type="button" data-mp-trade-reject>婉拒</button></div>' +
        (afford ? '' : '<p class="mp-sheet-hint">现金不足，先筹钱或婉拒。</p>');
    } else if (pending && isMe) {
      const tile = R.tileAt(pending.tile, g);
      const lvl = R.levelOf(g, pending.tile);
      if (pending.type === 'raise') {
        const short = Math.max(0, pending.total - p.cash);
        body = '<div class="mp-prompt">现金不足，需要先筹钱<small>需付 ' + money(pending.total) + ' · 还差 ' + money(short) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-raise-open>打开筹钱</button></div>';
      } else if (tile && pending.type === 'buy') {
        body = '<div class="mp-prompt">买下「' + esc(tile.name) + '」？<small>价格 ' + money(tile.price) + ' · 余 ' + money(p.cash) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-buy>买下</button><button class="mp-btn sm ghost" type="button" data-mp-skip>不买</button></div>';
      } else if (tile && pending.type === 'auction') {
        const bid = Math.round(tile.price * 0.8 / 10) * 10;
        body = '<div class="mp-prompt">不买「' + esc(tile.name) + '」，按 8 折拍卖？<small>起拍 ' + money(bid) + ' · 联系人随机应拍</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-auction>8 折拍卖</button><button class="mp-btn sm ghost" type="button" data-mp-auction-skip>放弃</button></div>';
      } else if (tile) {
        body = '<div class="mp-prompt">升级「' + esc(tile.name) + '」到 ' + (lvl + 1) + ' 级？<small>费用 ' + money(tile.upgrade) + ' · 余 ' + money(p.cash) + '</small></div>' +
          '<div class="mp-actions"><button class="mp-btn primary sm" type="button" data-mp-buy>升级</button><button class="mp-btn sm ghost" type="button" data-mp-skip>先不升</button></div>';
      }
    } else if (isMe && p.jail > 0) {
      body = '<div class="mp-prompt">在监狱里，本回合暂停。</div>';
    } else if (isMe) {
      body = '<div class="mp-actions"><button class="mp-btn primary big" type="button" data-mp-roll>掷骰子</button></div>';
    } else if (p) {
      body = '<div class="mp-wait"><span class="mp-think">' + esc(p.name) + ' 正在随机行动<i></i><i></i><i></i></span></div>' +
        '<div class="mp-actions"><button class="mp-op-btn" type="button" data-mp-ff>快进到我的回合</button></div>';
    } else {
      body = '<div class="mp-wait">等待下一位…</div>';
    }
    const turnK = (isMe ? '你的回合' : (p ? esc(p.name) + ' 的回合' : '对局中')) +
      (g.turnLimit ? '<small class="mp-turn-limit"> · ' + (g.turnCount || 0) + '/' + g.turnLimit + '</small>' : '');
    const dice = g.dice && g.dice.length === 2 ?
      '<div class="mp-dice' + (fresh ? ' fresh' : '') + '"><span class="mp-die" aria-label="骰子 ' + g.dice[0] + '">' + DICE_FACE[g.dice[0] - 1] + '</span><span class="mp-die" aria-label="骰子 ' + g.dice[1] + '">' + DICE_FACE[g.dice[1] - 1] + '</span></div>' :
      '<div class="mp-dice idle"><span class="mp-die">⚀</span><span class="mp-die">⚀</span></div>';
    const here = p ? '<div class="mp-here">所在：' + esc(R.tileName(p.pos, g)) + (p.jail > 0 ? ' · 暂停一回合' : '') + '</div>' : '';
    return '<div class="mp-center">' +
      '<span class="mp-turn-k">' + turnK + '</span>' +
      dice +
      body +
      here +
    '</div>';
  }

  function renderPlayers(g) {
    let best = -1;
    let bestWorth = -1;
    g.players.forEach(function (p, i) {
      if (!p || p.bankrupt) return;
      const w = R.netWorth(g, i);
      if (w > bestWorth) { bestWorth = w; best = i; }
    });
    return '<div class="mp-players">' + g.players.map(function (p, i) {
      const on = i === g.turnIndex && g.phase !== 'over';
      const props = Object.keys(g.owners || {}).filter(function (k) { return g.owners[k] === i; }).length;
      return '<button type="button" class="mp-pcard' + (on ? ' on' : '') + (p.isUser ? ' me' : '') + (p.bankrupt ? ' bankrupt' : '') + '" data-mp-player="' + i + '" style="--pc:' + esc(p.color || '#c45b4d') + '" aria-label="查看 ' + esc(p.name) + ' 的地产">' +
        avatarHtml(p.name, playerAvatar(p), 'sm') +
        '<div class="mp-pinfo">' +
          '<b>' + esc(p.name) + (p.isUser ? '<em>我</em>' : '<em class="bot">随机</em>') + (i === best && g.phase !== 'over' && g.players.length > 1 ? '<em class="lead">领先</em>' : '') + '</b>' +
          '<span class="mp-cash">' + money(p.cash) + '</span>' +
          '<small>资产 ' + money(R.netWorth(g, i)) + ' · 地 ' + props + (p.freeRent > 0 ? ' · 免租×' + p.freeRent : '') + (p.jail > 0 ? ' · 监狱' : '') + (p.bankrupt ? ' · 破产' : '') + '</small>' +
        '</div>' +
      '</button>';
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
    if (tile.type === 'start') return '经过起点领取 ¥' + R.PASS_GO + '，正好停在起点额外领取 ¥' + R.STOP_BONUS + '。';
    if (tile.type === 'jail') return '路过监狱只是探监，不会被关。';
    if (tile.type === 'parking') return '免费停车场，停下来休息一下。';
    if (tile.type === 'chance') return '抽一张机会卡，事件等概率随机。';
    if (tile.type === 'fate') return '抽一张命运卡，事件等概率随机。';
    if (tile.type === 'tax') return '停在所得税格需要缴纳 ¥' + R.TAX + '。';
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
    const tile = R.tileAt(idx, g);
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
      const mates = R.groupTiles(tile.group, g).filter(function (t) { return t.i !== idx; });
      if (groupOwned) body += '<p class="mp-sheet-note">同组两块地都属于 ' + esc(ownerP ? ownerP.name : '同一人') + '，租金已按 ×1.5 计算。</p>';
      else if (owner != null && mates.length) {
        const missing = mates.filter(function (t) { return g.owners[t.i] !== owner; }).length;
        if (missing > 0) body += '<p class="mp-sheet-note">同组还差 ' + missing + ' 块集齐，集齐后租金 ×1.5。</p>';
      }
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
      const allStations = R.stationTiles(g);
      const count = owner != null ? allStations.filter(function (t) { return g.owners[t.i] === owner; }).length : 0;
      body += '<div class="mp-rent-table">' +
        allStations.map(function (_, si) {
          const n = si + 1;
          const cur = count > 0 && Math.min(count, allStations.length) === n;
          return '<div class="mp-rent-row' + (cur ? ' cur' : '') + '"><span>拥有 ' + n + ' 座车站</span><b>' + money(R.stationRent(n)) + '</b></div>';
        }).join('') +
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
        if (R.isMortgaged(g, idx)) {
          actions += '<button class="mp-btn sm primary" type="button" data-mp-tile-redeem="' + idx + '">赎回地产 · ' + money(R.redeemQuote(g, idx)) + '</button>';
        } else {
          actions += '<button class="mp-btn sm ghost" type="button" data-mp-tile-mortgage="' + idx + '">抵押地产 · 得 ' + money(R.mortgageQuote(g, idx)) + '</button>';
        }
        actions += '<button class="mp-btn sm ghost danger" type="button" data-mp-tile-sell="' + idx + '">变卖地产 · 回收 ' + money(R.sellQuote(g, idx)) + '</button>';
      } else if (!g.pending) {
        actions += '<p class="mp-sheet-hint">变卖、抵押和升级都需要在自己的回合操作。</p>';
      }
    } else if (owner != null && owner !== 0 && ownerP && R.isBuyable(tile)) {
      const offer = R.tradeQuote(g, idx);
      actions += '<button class="mp-btn sm primary" type="button" data-mp-tile-offer="' + idx + '">出价求购 · ' + money(offer) + '</button>';
      actions += '<p class="mp-sheet-hint">向 ' + esc(ownerP.name) + ' 提出收购，联系人会按心情与价格随机决定是否接受。</p>';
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
    if (!(idx >= 0 && idx < R.boardOf(g).length)) return '';
    return '<div class="mp-invite-mask mp-sheet-mask" data-mp-tile-mask role="dialog" aria-modal="true" aria-label="地块详情">' +
      '<div class="mp-invite-sheet mp-sheet" data-mp-tile-sheet="' + idx + '">' + tileSheetHtml(g, idx) + '</div></div>';
  }
  function playerModalHtml(g) {
    if (UI.playerDetail == null) return '';
    const idx = Number(UI.playerDetail);
    const p = g.players[idx];
    if (!p) return '';
    const owned = Object.keys(g.owners || {}).map(Number).filter(function (i) { return g.owners[i] === idx; }).sort(function (a, b) { return a - b; });
    const rows = owned.length ? owned.map(function (i) {
      const t = R.tileAt(i, g);
      if (!t) return '';
      const lv = R.levelOf(g, i);
      return '<button class="mp-owner-row" type="button" data-mp-player-tile="' + i + '">' +
        '<span class="mp-gdot" style="background:' + esc(R.GROUP_COLORS[t.group] || '#b4863c') + '"></span>' +
        '<span class="mp-owner-main"><b>' + esc(t.name) + '</b><small>' + esc(t.type === 'station' ? '车站' : (t.group + ' 组 · ' + lv + ' 级')) + ' · 租金 ' + money(R.rentOf(g, i)) + '</small></span>' +
        '<span class="mp-owner-val">' + money(t.price + lv * (t.upgrade || 0)) + '</span>' +
      '</button>';
    }).join('') : '<div class="mp-raise-empty">' + (p.bankrupt ? '已破产出局。' : '名下还没有地产。') + '</div>';
    return '<div class="mp-invite-mask mp-sheet-mask" data-mp-player-mask role="dialog" aria-modal="true" aria-label="玩家地产">' +
      '<div class="mp-invite-sheet mp-sheet" data-mp-player-sheet="' + idx + '">' +
        '<div class="mp-sheet-head"><b class="mp-sheet-title">' + esc(p.name) + ' 的地产</b>' +
          '<button class="mp-sheet-close" type="button" data-mp-player-close aria-label="关闭玩家地产">×</button></div>' +
        '<div class="mp-sheet-meta"><span class="mp-sheet-tag">现金 ' + money(p.cash) + '</span><span class="mp-sheet-tag">总资产 ' + money(R.netWorth(g, idx)) + '</span>' +
          (p.freeRent > 0 ? '<span class="mp-sheet-tag">免租券 ×' + p.freeRent + '</span>' : '') + '</div>' +
        '<div class="mp-owner-list">' + rows + '</div>' +
        '<p class="mp-sheet-hint">点一块地可以查看逐级租金与同组进度。</p>' +
      '</div></div>';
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
      const t = R.tileAt(i, g);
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

  function boardHtml(r, g, fresh, extra) {
    const map = R.mapOf(g);
    const n = map.size || 6;
    return '<div class="mp-board mp-board-n' + n + (extra ? ' ' + extra : '') + '" style="--mp-n:' + n + ';--mp-inner:' + Math.max(2, n - 2) + '" aria-label="大富翁棋盘 · ' + esc(map.name) + '">' +
      R.boardOf(g).map(function (t) { return renderTile(t, g); }).join('') +
      renderCenter(r, g, fresh) +
    '</div>';
  }
  function zoomDockHtml(g) {
    if (!g || g.phase === 'over') return '';
    const p = R.currentPlayer(g);
    const isMe = !!(p && p.isUser);
    const pending = g.pending;
    let main = '';
    if (pending && pending.type === 'tradeOffer') {
      const t = R.tileAt(pending.tile, g);
      const fromP = g.players[pending.from];
      const p0 = g.players[0];
      const afford = !!(fromP && t && fromP.cash >= pending.price);
      main = '<div class="mp-dock-text">' + esc(fromP ? fromP.name : '对手') + ' 报价 ' + money(pending.price) + ' 收购「' + esc(t ? t.name : '') + '」</div>' +
        '<span class="mp-dock-btns"><button class="mp-btn primary sm" type="button" data-mp-trade-accept' + (afford ? '' : ' disabled') + '>接受</button>' +
        '<button class="mp-btn sm ghost" type="button" data-mp-trade-reject>婉拒</button></span>';
    } else if (pending && isMe) {
      if (pending.type === 'raise') {
        const short = Math.max(0, pending.total - p.cash);
        main = '<div class="mp-dock-text">需要先筹钱<small>需付 ' + money(pending.total) + ' · 还差 ' + money(short) + '</small></div>' +
          '<button class="mp-btn primary sm" type="button" data-mp-raise-open>打开筹钱</button>';
      } else {
        const tile = R.tileAt(pending.tile, g);
        if (tile && pending.type === 'buy') {
          main = '<div class="mp-dock-text">买下「' + esc(tile.name) + '」？<small>' + money(tile.price) + ' · 余 ' + money(p.cash) + '</small></div>' +
            '<span class="mp-dock-btns"><button class="mp-btn primary sm" type="button" data-mp-buy>买下</button>' +
            '<button class="mp-btn sm ghost" type="button" data-mp-skip>不买</button></span>';
        } else if (tile && pending.type === 'auction') {
          const bid = Math.round(tile.price * 0.8 / 10) * 10;
          main = '<div class="mp-dock-text">按 8 折拍卖「' + esc(tile.name) + '」？<small>起拍 ' + money(bid) + ' · 联系人随机应拍</small></div>' +
            '<span class="mp-dock-btns"><button class="mp-btn primary sm" type="button" data-mp-auction>拍卖</button>' +
            '<button class="mp-btn sm ghost" type="button" data-mp-auction-skip>放弃</button></span>';
        } else if (tile) {
          main = '<div class="mp-dock-text">升级「' + esc(tile.name) + '」到 ' + (R.levelOf(g, pending.tile) + 1) + ' 级？<small>' + money(tile.upgrade) + ' · 余 ' + money(p.cash) + '</small></div>' +
            '<span class="mp-dock-btns"><button class="mp-btn primary sm" type="button" data-mp-buy>升级</button>' +
            '<button class="mp-btn sm ghost" type="button" data-mp-skip>先不升</button></span>';
        }
      }
    } else if (isMe && p.jail > 0) {
      main = '<div class="mp-dock-text">在监狱里，本回合暂停</div>';
    } else if (isMe) {
      main = '<button class="mp-btn primary big" type="button" data-mp-roll>掷骰子</button>';
    } else if (p) {
      main = '<span class="mp-dock-wait"><span class="mp-think">' + esc(p.name) + ' 正在随机行动<i></i><i></i><i></i></span></span>' +
        '<button class="mp-op-btn" type="button" data-mp-ff>快进</button>';
    } else {
      main = '<span class="mp-dock-wait">等待下一位…</span>';
    }
    const turn = (isMe ? '你的回合' : (p ? esc(p.name) + ' 的回合' : '对局中')) +
      (g.turnLimit ? ' · ' + (g.turnCount || 0) + '/' + g.turnLimit : '');
    const here = p ? '所在：' + esc(R.tileName(p.pos, g)) + (p.jail > 0 ? ' · 暂停' : '') : '';
    return '<div class="mp-zoom-dock">' +
      '<div class="mp-dock-turn"><b>' + turn + '</b><small>' + here + '</small></div>' +
      '<div class="mp-dock-main">' + main + '</div>' +
    '</div>';
  }
  function zoomLayerHtml(r, g, fresh, board) {
    const z = Math.max(1, Math.min(2.3, Number(UI.zoom) || 1.65));
    return '<div class="mp-zoom-layer" data-mp-zoom-layer>' +
      '<div class="mp-zoom-bar">' +
        '<span class="mp-zoom-title">地图 #' + esc(r.code) + ' · ' + esc(R.mapOf(g).name) + '</span>' +
        '<span class="mp-zoom-ctls">' +
          '<button class="mp-zoom-ctl" type="button" data-mp-zoom-out aria-label="缩小地图"' + (z <= 1 ? ' disabled' : '') + '>−</button>' +
          '<span class="mp-zoom-pct" aria-live="polite">' + Math.round(z * 100) + '%</span>' +
          '<button class="mp-zoom-ctl" type="button" data-mp-zoom-in aria-label="放大地图"' + (z >= 2.3 ? ' disabled' : '') + '>＋</button>' +
          '<button class="mp-zoom-ctl wide" type="button" data-mp-zoom-all' + (z === 1 ? ' disabled' : '') + '>全览</button>' +
          '<button class="mp-zoom-ctl wide primary" type="button" data-mp-zoom-close>收起</button>' +
        '</span>' +
      '</div>' +
      '<div class="mp-zoom-scroll" data-mp-zoom-scroll tabindex="0">' +
        '<div class="mp-zoom-stage" style="--mp-z:' + z + '">' + board + '</div>' +
      '</div>' +
      zoomDockHtml(g) +
      '<div class="mp-zoom-hint">' + ZOOM_HINT + '</div>' +
    '</div>';
  }
  function renderGame(r) {
    const g = r.game;
    const fresh = !!(g.rollAt && g.rollAt !== UI.lastRollAt);
    UI.lastRollAt = g.rollAt || 0;
    const confirm = UI.confirm === 'end' ?
      '<div class="mp-confirm"><span>结束当前对局？本局不计入战绩</span>' +
        '<button class="mp-op-btn" type="button" data-mp-confirm-cancel>取消</button>' +
        '<button class="mp-op-btn danger" type="button" data-mp-end-confirm>确定结束</button></div>' : '';
    const zoom = UI.zoomOpen;
    const board = boardHtml(r, g, fresh, zoom ? 'mp-board-zoom' : '');
    const boardSlot = zoom ? zoomLayerHtml(r, g, fresh, board) : '<div class="mp-board-wrap">' + board + '</div>';
    const curP = R.currentPlayer(g);
    const botTurn = !!(g.phase === 'play' && curP && !curP.isUser);
    return '<div class="mp mp-game' + (zoom ? ' mp-zoomed' : '') + speedCls() + '">' +
      '<div class="mp-game-top">' +
        '<span class="mp-roomcode">房间 #' + esc(r.code) + ' · ' + esc(R.mapOf(g).name) + ' · 难度 ' + esc((R.DIFFS[R.normalizeDiff(g.diff)] || R.DIFFS.normal).label) + ' · 速度 <span data-mp-speed-label>' + esc(SPEEDS[DB && SPEEDS[DB.speed] ? DB.speed : 'slow'].label) + '</span>' + (g.turnLimit ? ' · 限 ' + g.turnLimit + ' 次行动' : '') + '</span>' +
        '<span class="mp-game-top-right">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() + autoBtnHtml() +
          (botTurn ? '<button class="mp-op-btn" type="button" data-mp-ff>快进</button>' : '') +
          (g.phase === 'over' ? '' : '<button class="mp-op-btn mp-zoom-btn" type="button" data-mp-zoom aria-label="放大地图" title="放大地图">⤢<span class="mp-zoom-label">放大</span></button>') +
          '<button class="mp-op-btn" type="button" data-mp-end>结束本局</button></span>' +
      '</div>' +
      (RAND.randomHtml ? '<div class="yrand-bar">' + RAND.randomHtml(ensureRand(g)) + '</div>' : '') +
      confirm +
      boardSlot +
      renderPlayers(g) +
      renderLog(g) +
      raiseModalHtml(g) +
      tileModalHtml(g) +
      playerModalHtml(g) +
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
    return '<div class="mp mp-room' + speedCls() + '">' +
      '<section class="mp-panel mp-room-card">' +
        '<div class="mp-room-head"><div><span class="mp-kicker">我的房间</span><b class="mp-room-code">#' + esc(r.code) + '</b></div>' +
          '<span class="mp-room-side">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() + '<span class="mp-room-count">' + ready + ' / 4 人</span></span></div>' +
        '<div class="mp-seat me">' +
          '<div class="mp-seat-top">' + avatarHtml(myName(), myAvatar(), 'md') +
            '<div class="mp-seat-main"><span class="mp-seat-no">1 号位</span><b>' + esc(myName()) + '</b></div>' +
            '<span class="mp-badge host">房主</span></div>' +
        '</div>' +
        '<div class="mp-seats">' + seats + '</div>' +
        '<div class="mp-room-map"><span class="mp-kicker">选择地图</span>' + mapPickerHtml(r.map || load().map) +
          '<div class="mp-room-limit"><span class="mp-kicker">行动上限</span>' + limitPickerHtml(r.turnLimit) + '</div>' +
        '</div>' +
        '<div class="mp-config"><span class="mp-kicker">挑战难度与速度</span>' + prefRowsHtml() + '</div>' +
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
          '<small>' + esc(dateLabel(h.at)) + ' · 房间 #' + esc(h.code || '') + ' · ' + esc(R.mapOf(h.map).name) + (h.diff && R.DIFFS[h.diff] ? ' · ' + esc(R.DIFFS[h.diff].label) + '档' : '') + ' · ' + h.turns + ' 次行动</small></div>' +
        '<span class="mp-hist-side">' + money(h.userWorth || 0) + '</span>' +
      '</div>';
    }).join('') : '<p class="mp-tip">还没打完过一局，开个房间试试。</p>';
    return '<div class="mp mp-lobby' + speedCls() + '">' +
      '<section class="mp-panel">' + (RAND.dailyBarHtml ? RAND.dailyBarHtml('monopoly') : '') + '</section>' +
      '<section class="mp-panel mp-hero">' +
        '<span class="mp-kicker">桌面第三页 · 大富翁</span>' +
        '<h2>大富翁</h2>' +
        '<p>掷骰子、买地、升级、收租；开房间拉通讯录联系人，最多 4 人同桌，可选小 / 中 / 大地图。</p>' +
        '<div class="mp-hero-art" aria-hidden="true"><span class="mp-art-tile">地</span><span class="mp-art-die d1">⚄</span><span class="mp-art-die d2">⚂</span></div>' +
        '<span class="mp-hero-actions"><button class="mp-btn primary big" type="button" data-mp-create>开房间</button>' +
          '<span class="mp-hero-toggles">' + soundBtnHtml() + musicBtnHtml() + fastBtnHtml() + '</span></span>' +
      '</section>' +
      '<section class="mp-panel mp-map-panel">' +
        '<span class="mp-kicker">选择地图</span>' + mapPickerHtml(d.map) +
        '<div class="mp-room-limit"><span class="mp-kicker">行动上限</span>' + limitPickerHtml(d.turnLimit) + '</div>' +
      '</section>' +
      '<section class="mp-panel mp-config-panel">' +
        '<span class="mp-kicker">挑战难度与速度</span>' + prefRowsHtml() +
      '</section>' +
      '<section class="mp-panel">' +
        '<div class="mp-stats">' +
          statBox('对局', s.games) + statBox('胜', s.wins) + statBox('负', s.losses) + statBox('最高资产', s.bestWorth ? money(s.bestWorth) : '—') +
        '</div>' +
        (function () {
          const cur = d.diff && R.DIFFS[d.diff] ? d.diff : 'easy';
          const ds = s.byDiff && s.byDiff[cur];
          return '<p class="mp-tip mp-diff-stats">当前难度（' + esc(R.DIFFS[cur].label) + '）：' +
            (ds && ds.games ? ds.wins + ' 胜 ' + ds.losses + ' 负 · 最高资产 ' + money(ds.bestWorth || 0) : '还没有战绩') + '</p>';
        })() +
      '</section>' +
      '<section class="mp-panel mp-rule-panel">' +
        '<span class="mp-kicker">随机规则</span>' +
        '<p class="mp-tip">联系人的操作完全由随机数决定：买地 ' + Math.round(R.diffCfg({ diff: d.diff }).buyPct * 100) + '%、升级 ' + Math.round(R.diffCfg({ diff: d.diff }).upgradePct * 100) + '%、抽卡等概率；不做策略判断，也不看余额规划。</p>' +
        '<div class="mp-chips"><span>买地 ' + Math.round(R.diffCfg({ diff: d.diff }).buyPct * 100) + '%</span><span>升级 ' + Math.round(R.diffCfg({ diff: d.diff }).upgradePct * 100) + '%</span><span>抽卡等概率</span><span>行动全随机</span></div>' +
        '<div class="mp-prefs"><button class="mp-pref' + (d.autoChat ? ' on' : '') + '" type="button" data-mp-autochat>赛后自动发聊天：' + (d.autoChat ? '开' : '关') + '</button></div>' +
      '</section>' +
      '<section class="mp-panel">' +
        '<span class="mp-kicker">最近战绩</span>' + histHtml +
      '</section>' +
      '<p class="mp-tip center">本地单机 · 不联网 · 初始 ' + money(R.START_CASH) + ' · 经过起点 +' + R.PASS_GO + '</p>' +
    '</div>';
  }

  function focusZoomTile(idx) {
    if (!UI.zoomOpen || !UI.root) return;
    const scroll = UI.root.querySelector('[data-mp-zoom-scroll]');
    if (!scroll) return;
    const tile = scroll.querySelector('.mp-tile[data-mp-tile="' + idx + '"]');
    if (!tile) return;
    const sr = scroll.getBoundingClientRect();
    const tr = tile.getBoundingClientRect();
    scroll.scrollLeft = Math.max(0, scroll.scrollLeft + (tr.left + tr.width / 2) - (sr.left + sr.width / 2));
    scroll.scrollTop = Math.max(0, scroll.scrollTop + (tr.top + tr.height / 2) - (sr.top + sr.height / 2));
  }
  /* 放大模式里不用底部 Toast（会盖住操作栏），改成在放大层底部提示条显示，3 秒后恢复默认文案 */
  function showLandingText(text) {
    if (!text) return;
    if (UI.zoomOpen && UI.root) {
      const hint = UI.root.querySelector('.mp-zoom-hint');
      if (hint) {
        hint.textContent = text;
        hint.classList.add('flash');
        if (zoomHintTimer) clearTimeout(zoomHintTimer);
        zoomHintTimer = setTimeout(function () {
          zoomHintTimer = null;
          if (!UI.root) return;
          const h = UI.root.querySelector('.mp-zoom-hint');
          if (h) { h.textContent = ZOOM_HINT; h.classList.remove('flash'); }
        }, 3000);
        return;
      }
    }
    try { if (typeof H.toast === 'function') H.toast(text, 2600); } catch (e) {}
  }
  function restoreDiceFaces(root, g) {
    if (!root || !g || !Array.isArray(g.dice) || g.dice.length !== 2) return;
    const els = root.querySelectorAll('.mp-dice .mp-die');
    for (let i = 0; i < els.length && i < 2; i++) {
      const n = Math.max(1, Math.min(6, Number(g.dice[i]) || 1));
      els[i].textContent = DICE_FACE[n - 1];
      els[i].setAttribute('aria-label', '骰子 ' + n);
    }
    const box = root.querySelector('.mp-dice');
    if (box) box.classList.remove('mp-dice-rolling');
  }
  function finishMoveAnim(move) {
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    const g2 = load().room && load().room.game;
    if (UI.root) {
      restoreDiceFaces(UI.root, g2);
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
    if (g2 && g2.lastLanding && g2.lastLanding.seq === move.seq && g2.lastLanding.text) {
      showLandingText(g2.lastLanding.text);
    }
    if (UI.zoomOpen) focusZoomTile(move.to);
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
      restoreDiceFaces(UI.root, g);
      const gameEl = UI.root.querySelector('.mp-game');
      if (gameEl) gameEl.classList.remove('mp-animating');
      renderRoot();
    }
  }
  function moveTiming(steps) {
    const m = speedMul();
    const lead = Math.max(120, Math.round(640 * m));
    const per = Math.max(50, Math.round(220 * m));
    const tail = Math.max(50, Math.round(220 * m));
    const n = Math.max(1, Math.min(12, Number(steps) || 1));
    return { lead: lead, per: per, tail: tail, total: lead + n * per + tail };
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
    const zoomScale = board.classList.contains('mp-board-zoom') ? Math.max(1, Number(UI.zoom) || 1.65) : 1;
    function centerOf(idx) {
      const el = board.querySelector('[data-mp-tile="' + idx + '"]');
      if (!el) return null;
      const br = board.getBoundingClientRect(), er = el.getBoundingClientRect();
      return {
        x: (er.left + er.width / 2 - br.left) / zoomScale,
        y: (er.top + er.height / 2 - br.top) / zoomScale
      };
    }
    const path = [move.from];
    let cur = move.from;
    const steps = Math.max(1, Math.min(12, Number(move.steps) || 1));
    const boardLen = R.boardOf(g).length;
    for (let s = 1; s <= steps; s++) { cur = (cur + 1) % boardLen; path.push(cur); }
    if (path[path.length - 1] !== move.to) path.push(move.to);
    const centers = path.map(function (idx) { return centerOf(idx); });
    const fast = !!UI.animFast;
    const slowAnim = DB && DB.speed === 'slow';
    const timing = moveTiming(steps);
    const lead = timing.lead;
    const tail = timing.tail;
    const per = timing.per;
    float.style.transitionDuration = Math.max(30, per - 15) + 'ms';
    float.style.transitionTimingFunction = fast ? 'linear' : 'cubic-bezier(.25,.7,.35,1)';
    const c0 = centers[0];
    if (c0) {
      float.style.transform = 'translate(' + (c0.x - 9) + 'px,' + (c0.y - 9) + 'px)';
      float.style.opacity = '1';
    }
    const dice = Array.isArray(g.dice) && g.dice.length === 2 ? g.dice : null;
    const diceBox = board.querySelector('.mp-dice');
    function showDice(a, b) {
      const els = board.querySelectorAll('.mp-dice .mp-die');
      if (!els.length) return;
      const vals = [a, b];
      for (let k = 0; k < els.length && k < 2; k++) {
        els[k].textContent = DICE_FACE[vals[k] - 1];
        els[k].setAttribute('aria-label', '骰子 ' + vals[k]);
      }
    }
    let i = 1;
    function next() {
      if (!isActive() || !UI.animating) { clearAnimTimers(); return; }
      if (i >= path.length) {
        animLater(tail, function () { finishMoveAnim(move); });
        return;
      }
      const c = centers[i];
      if (c) float.style.transform = 'translate(' + (c.x - 9) + 'px,' + (c.y - 9) + 'px)';
      i++;
      animLater(per, next);
    }
    /* 先摇骰子（骰面快速跳动），停稳后再逐格走，避免掷出瞬间直接飞到落点 */
    if (dice) {
      if (diceBox) diceBox.classList.add('mp-dice-rolling');
      const ticks = fast ? 2 : (slowAnim ? 8 : 6);
      const gap = Math.max(45, Math.floor((lead - 70) / ticks));
      for (let t = 0; t < ticks; t++) {
        animLater(t * gap, function () { showDice(randInt(1, 6), randInt(1, 6)); });
      }
      animLater(lead, function () {
        showDice(dice[0], dice[1]);
        if (diceBox) diceBox.classList.remove('mp-dice-rolling');
        next();
      });
    } else {
      animLater(lead, next);
    }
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
    if (g && g.phase === 'over' && UI.zoomOpen) {
      UI.zoomOpen = false;
      UI.zoomFocus = false;
    }
    let freshMove = null;
    if (g && g.move && g.move.seq && g.move.seq !== UI.lastMoveSeq) {
      UI.lastMoveSeq = g.move.seq;
      freshMove = g.move;
      UI.tileDetail = null;
      UI.playerDetail = null;
    }
    const oldMp = UI.root.querySelector('.mp');
    const oldScroll = oldMp ? oldMp.scrollTop : 0;
    const oldSheet = UI.root.querySelector('.mp-invite-sheet');
    const sheetScroll = oldSheet ? oldSheet.scrollTop : 0;
    const oldZoom = UI.root.querySelector('[data-mp-zoom-scroll]');
    const oldZoomL = oldZoom ? oldZoom.scrollLeft : 0;
    const oldZoomT = oldZoom ? oldZoom.scrollTop : 0;
    UI.root.innerHTML = !r ? renderLobby() : (r.game ? renderGame(r) : renderRoom(r));
    const newMp = UI.root.querySelector('.mp');
    if (newMp) newMp.scrollTop = oldScroll;
    const ns = UI.root.querySelector('.mp-invite-sheet');
    if (ns) ns.scrollTop = sheetScroll;
    if (!UI.zoomOpen) {
      UI.zoomFocus = false;
      UI.lastTurnKey = '';
    } else if (UI.zoomFocus) {
      UI.zoomFocus = false;
      const cp = g && R.currentPlayer(g);
      const focusIdx = cp ? cp.pos : 0;
      UI.lastTurnKey = g ? (g.turnIndex + ':' + (g.turnCount || 0)) : '';
      focusZoomTile(focusIdx);
    } else if (g && g.phase === 'play') {
      const cp = R.currentPlayer(g);
      const turnKey = g.turnIndex + ':' + (g.turnCount || 0);
      if (cp && turnKey !== UI.lastTurnKey) {
        UI.lastTurnKey = turnKey;
        focusZoomTile(cp.pos);
      } else {
        const nz = UI.root.querySelector('[data-mp-zoom-scroll]');
        if (nz) { nz.scrollLeft = oldZoomL; nz.scrollTop = oldZoomT; }
      }
    } else {
      const nz = UI.root.querySelector('[data-mp-zoom-scroll]');
      if (nz) { nz.scrollLeft = oldZoomL; nz.scrollTop = oldZoomT; }
    }
    if (freshMove) {
      const skip = prefersReducedMotion() || !!(g.pending && g.pending.type === 'raise');
      if (skip) {
        if (g.lastLanding && g.lastLanding.seq === g.move.seq && g.lastLanding.text) {
          showLandingText(g.lastLanding.text);
        }
      } else {
        const steps = Math.max(1, Math.min(12, Number(freshMove.steps) || 1));
        const fast = !!(DB && DB.speed === 'fast');
        const timing = moveTiming(steps);
        UI.animating = true;
        UI.animFast = fast;
        UI.animUntil = Date.now() + timing.total;
        const gameEl = UI.root.querySelector('.mp-game');
        if (gameEl) gameEl.classList.add('mp-animating');
        let animStarted = false;
        const kickAnim = function () {
          if (animStarted) return;
          animStarted = true;
          if (isActive() && UI.animating) runMoveAnim(g, freshMove);
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(kickAnim);
        setTimeout(kickAnim, 60);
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
    UI.playerDetail = null;
    UI.lastTurnKey = '';
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.zoomOpen = false;
    UI.zoomFocus = false;
    UI.confirm = '';
    UI.chatSentKey = '';
  }
  function onRootClick(e) {
    if (e.target && e.target.matches) {
      if (e.target.matches('[data-mp-invite-mask]')) {
        UI.inviteOpen = false; UI.inviteSel = {}; renderRoot(); return;
      }
      if (e.target.matches('[data-mp-tile-mask]')) {
        UI.tileDetail = null; renderRoot(); return;
      }
      if (e.target.matches('[data-mp-player-mask]')) {
        UI.playerDetail = null; renderRoot(); return;
      }
      if (e.target.matches('[data-mp-raise-mask]')) {
        UI.raiseOpen = false; UI.bankruptConfirm = false; renderRoot(); return;
      }
    }
    if (UI.animating && e.target && e.target.closest && e.target.closest('.mp-game')) {
      const exempt = e.target.closest('[data-mp-sound],[data-mp-music],[data-mp-vol],[data-mp-speed-cycle],[data-mp-speed-opt],[data-mp-diff-opt],[data-mp-auto],[data-mp-ff],[data-mp-autochat],[data-mp-copy],[data-mp-send-chat]');
      if (!exempt) { skipMoveAnim(); return; }
    }
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    const ds = b.dataset || {};
    const finishAnimBeforeToggle = function () {
      if (!UI.animating) return '';
      const g0 = load().room && load().room.game;
      const landed = g0 && g0.lastLanding && g0.lastLanding.text ? g0.lastLanding.text : '';
      if (g0 && g0.move) finishMoveAnim(g0.move);
      return landed;
    };
    if (ds.mpSound != null) {
      finishAnimBeforeToggle();
      DB.sound = !(DB.sound !== false);
      save();
      refreshMusic();
      if (DB.sound) sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpMusic != null) {
      finishAnimBeforeToggle();
      DB.music = !(DB.music !== false);
      save();
      refreshMusic();
      if (DB.music && DB.sound !== false) sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpVol != null) {
      finishAnimBeforeToggle();
      const levels = [40, 70, 100];
      const idx = levels.indexOf(localVol());
      DB.vol = levels[(idx + 1) % levels.length];
      save();
      refreshMusic();
      sfx('click');
      toast('大富翁音量：' + DB.vol + '%');
      renderRoot();
      return;
    }
    if (ds.mpResetPrefs != null) {
      finishAnimBeforeToggle();
      DB.diff = 'easy';
      if (GP) GP.setSpeed('slow');
      DB.speed = 'slow';
      DB.fast = false;
      save();
      toast('已恢复默认：挑战难度简单 · 速度慢');
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpDiffOpt && R.DIFFS[ds.mpDiffOpt]) {
      finishAnimBeforeToggle();
      DB.diff = ds.mpDiffOpt;
      save();
      toast('挑战难度：' + R.DIFFS[DB.diff].label);
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpSpeedOpt && SPEEDS[ds.mpSpeedOpt]) {
      const landed = finishAnimBeforeToggle();
      const next = ds.mpSpeedOpt;
      if (GP) GP.setSpeed(next);
      else { DB.speed = next; DB.fast = next === 'fast'; save(); }
      DB.speed = next;
      DB.fast = next === 'fast';
      save();
      const msg = '游戏速度：' + SPEEDS[next].label;
      toast(landed ? landed + ' · ' + msg : msg);
      sfx('click');
      refreshSpeedUi();
      return;
    }
    if (ds.mpSpeedCycle != null) {
      const landed = finishAnimBeforeToggle();
      const order = ['slow', 'normal', 'fast'];
      const cur = SPEEDS[DB.speed] ? DB.speed : 'slow';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      if (GP) GP.setSpeed(next);
      DB.speed = next;
      DB.fast = next === 'fast';
      save();
      const msg = '游戏速度：' + SPEEDS[next].label;
      toast(landed ? landed + ' · ' + msg : msg);
      sfx('click');
      refreshSpeedUi();
      return;
    }
    if (ds.mpMap) {
      const mapId = String(ds.mpMap);
      if (setMap(mapId)) {
        toast('地图：' + R.MAPS[mapId].name + '（' + R.MAPS[mapId].desc + '）');
        sfx('click');
      }
      renderRoot();
      return;
    }
    if (ds.mpLimit != null && ds.mpLimit !== '') {
      const limit = Number(ds.mpLimit) || 0;
      if (setTurnLimit(limit)) {
        toast(limit ? '行动上限：' + limit + ' 次（按单人行动计）' : '已取消行动上限');
        sfx('click');
      }
      renderRoot();
      return;
    }
    if (ds.mpAuto != null) {
      const landed = finishAnimBeforeToggle();
      DB.auto = !DB.auto;
      save();
      const msg = DB.auto ? '托管已开：你的回合会自动掷骰和决定' : '已切回手动操作';
      toast(landed ? landed + ' · ' + msg : msg);
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpAutochat != null) {
      finishAnimBeforeToggle();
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
    if (ds.mpFf != null) { fastForwardToUser(); return; }
    if (UI.animating) return;
    if (ds.mpPlayer != null) { UI.playerDetail = Number(ds.mpPlayer); sfx('click'); renderRoot(); return; }
    if (ds.mpPlayerClose != null) { UI.playerDetail = null; sfx('click'); renderRoot(); return; }
    if (ds.mpPlayerTile != null) {
      const ti = Number(ds.mpPlayerTile);
      UI.playerDetail = null;
      UI.tileDetail = ti;
      sfx('click');
      renderRoot();
      return;
    }
    if (ds.mpZoom != null) {
      UI.zoomOpen = true; UI.zoomFocus = true; UI.tileDetail = null; UI.raiseOpen = true;
      sfx('open'); renderRoot(); return;
    }
    if (ds.mpZoomClose != null) {
      UI.zoomOpen = false; UI.zoomFocus = false; sfx('click'); renderRoot(); return;
    }
    if (ds.mpZoomIn != null) {
      UI.zoom = Math.min(2.3, Math.round(((Number(UI.zoom) || 1.65) + 0.3) * 100) / 100);
      UI.zoomFocus = true; sfx('click'); renderRoot(); return;
    }
    if (ds.mpZoomOut != null) {
      UI.zoom = Math.max(1, Math.round(((Number(UI.zoom) || 1.65) - 0.3) * 100) / 100);
      UI.zoomFocus = true; sfx('click'); renderRoot(); return;
    }
    if (ds.mpZoomAll != null) {
      UI.zoom = 1; UI.zoomFocus = true; sfx('click'); renderRoot(); return;
    }
    if (ds.mpTile != null) { UI.tileDetail = Number(ds.mpTile); sfx('click'); renderRoot(); return; }
    if (ds.mpTileClose != null) { UI.tileDetail = null; sfx('click'); renderRoot(); return; }
    if (ds.mpTileUpgrade != null) { userUpgradeFromSheet(Number(ds.mpTileUpgrade)); renderRoot(); return; }
    if (ds.mpTileSell != null) { userSellFromSheet(Number(ds.mpTileSell)); renderRoot(); return; }
    if (ds.mpTileMortgage != null) { userMortgageFromSheet(Number(ds.mpTileMortgage)); renderRoot(); return; }
    if (ds.mpTileRedeem != null) { userRedeemFromSheet(Number(ds.mpTileRedeem)); renderRoot(); return; }
    if (ds.mpTileOffer != null) { userOfferTrade(Number(ds.mpTileOffer)); renderRoot(); return; }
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
    if (ds.mpAuction != null) { userAuction(true); renderRoot(); return; }
    if (ds.mpAuctionSkip != null) { userAuction(false); renderRoot(); return; }
    if (ds.mpTradeAccept != null) { userTradeOffer(true); renderRoot(); return; }
    if (ds.mpTradeReject != null) { userTradeOffer(false); renderRoot(); return; }
    if (ds.mpChangeMap != null) {
      const r = room();
      if (r) {
        if (r.game) { r.game = null; save(); }
        pushRoomLog(r, '准备换地图再来一局。');
        save();
      }
      resetGameUi(); UI.lastMoveSeq = 0;
      renderRoot(); toast('选一张新地图再开始'); return;
    }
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
    if (zoomHintTimer) { clearTimeout(zoomHintTimer); zoomHintTimer = null; }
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
    UI.playerDetail = null;
    UI.lastTurnKey = '';
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.zoomOpen = false;
    UI.zoomFocus = false;
    UI.animating = false;
    UI.animUntil = 0;
    UI.animFast = false;
    UI.chatSentKey = '';
    const g0 = DB.room && DB.room.game;
    UI.lastMoveSeq = (g0 && g0.move && g0.move.seq) || 0;
    root.onclick = function (e) {
      const seq = sfxTick;
      onRootClick(e);
      if (sfxTick !== seq) return;
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && !b.disabled) sfx('click');
    };
    if (tickInvites()) save();
    startLockWatch();
    tryLock(function (ok) {
      if (!UI.root) return;
      if (!ok) toast('另一个窗口正在操作大富翁，本窗口只读');
      if (isActive()) renderRoot();
    });
    renderRoot();
    syncMusic();
  }

  window.addEventListener('yanio:panel-close', function () {
    gen++;
    clearTimers();
    clearAnimTimers();
    if (zoomHintTimer) { clearTimeout(zoomHintTimer); zoomHintTimer = null; }
    stopLockWatch();
    dropLock();
    UI.root = null;
    UI.inviteOpen = false;
    UI.inviteSel = {};
    UI.confirm = '';
    UI.tileDetail = null;
    UI.playerDetail = null;
    UI.lastTurnKey = '';
    UI.raiseOpen = true;
    UI.bankruptConfirm = false;
    UI.zoomOpen = false;
    UI.zoomFocus = false;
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

  /* 邀请到点后台处理：关掉大富翁面板后也按 due 决定同意 / 婉拒，重开直接看到结果 */
  function monoAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('monopoly')); } catch (e) { return false; } }
  let monoInviteBgTimer = 0;
  function monoInviteDue() {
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
  function scheduleMonoInviteBg(soon) {
    if (monoInviteBgTimer) { clearTimeout(monoInviteBgTimer); monoInviteBgTimer = 0; }
    if (monoAppOff() || isActive()) return;
    const due = monoInviteDue();
    if (!due) return;
    let wait = Math.max(150, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 150);
    monoInviteBgTimer = setTimeout(function () {
      monoInviteBgTimer = 0;
      try { monoInviteBgRun(); } catch (e) {}
    }, wait);
  }
  function monoInviteBgRun() {
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('mono-invite', monoInviteBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleMonoInviteBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    monoInviteBgRunLocked();
  }
  function monoInviteBgRunLocked() {
    if (monoAppOff() || isActive()) { scheduleMonoInviteBg(); return; }
    try { if (tickInvites()) save(); } catch (e) {}
    scheduleMonoInviteBg();
  }
  try { scheduleMonoInviteBg(); } catch (e) {}
  setTimeout(function () { try { monoInviteBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { try { monoInviteBgRun(); } catch (e) {} } });
  window.addEventListener('focus', function () { try { monoInviteBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { monoInviteBgRun(); } catch (e) {} });
  window.addEventListener('storage', function (e) { if (e && e.key === KEY) { try { scheduleMonoInviteBg(true); } catch (err) {} } });
  window.addEventListener('yanio-state-write', function (e) { if (e && e.detail && e.detail.key === KEY) { try { scheduleMonoInviteBg(); } catch (err) {} } });
  window.addEventListener('yanio:panel-close', function () { setTimeout(function () { try { scheduleMonoInviteBg(true); } catch (e) {} }, 0); });

  H.register('monopoly', { title: '大富翁', build: build });
})();
