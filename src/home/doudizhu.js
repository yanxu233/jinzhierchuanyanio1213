/* yanio · 桌面第三页：斗地主
   开房间 → 邀请联系人（对方同意 / 拒绝）→ 两人就座后开局。
   房间 / 牌局 / 战绩写 yanio.ddz.v1；不引依赖，纯前端 classic script。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const U = Y.util || {};
  const S = Y.store || {};
  const esc = H.esc;
  const KEY = 'yanio.ddz.v1';
  const RANK_LABEL = { 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
  const SUITS = ['♠', '♥', '♣', '♦'];
  const RULES = window.DDZCore;
  if (!RULES) throw new Error('DDZCore 未加载');
  const RAND = window.YanioMini || {};
  const makeDeck = RULES.makeDeck, shuffle = RULES.shuffle, sortHand = RULES.sortHand;
  const rankLabel = RULES.rankLabel, cardName = RULES.cardName;
  const analyze = RULES.analyze, beats = RULES.beats, genMoves = RULES.genMoves, legalMoves = RULES.legalMoves;
  const handStrength = RULES.handStrength, shapeScore = RULES.shapeScore;
  const AI_NAMES = ['阿澈', '小满', '知夏', '北北', '南枝', '阿遥', '栗子', '十一'];
  const ACCEPT_LINES = ['好呀，来一把。', '行，正好闲着呢。', '收到，带我上桌。', '可以，别打太狠。'];
  const REJECT_LINES = ['今天不太想打牌，你们玩～', '手头有点事，下次吧。', '我这边有点忙，改天再约。'];
  const GIFTS = [
    { id: 'cappuccino', emoji: '☕', label: '卡布奇诺', act: '请 {name} 喝了一杯卡布奇诺', reply: '谢谢你，正好想喝点热的～', giveAct: '给你带了杯卡布奇诺', give: '给你带了杯卡布奇诺，趁热喝～', sound: 'coffee', thrown: false },
    { id: 'tea', emoji: '🍵', label: '倒茶', act: '给 {name} 倒了一杯茶', reply: '谢谢你，茶很香～', giveAct: '给你倒了杯热茶', give: '给你倒了杯热茶，暖暖手～', sound: 'coffee', thrown: false },
    { id: 'tomato', emoji: '🍅', label: '丢番茄', act: '往 {name} 丢了一个番茄', reply: '喂！谁丢的番茄！', sound: 'throw', thrown: true },
    { id: 'slipper', emoji: '🩴', label: '丢拖鞋', act: '往 {name} 丢了一只拖鞋', reply: '拖鞋都飞过来了！', sound: 'throw', thrown: true },
    { id: 'egg', emoji: '🥚', label: '丢鸡蛋', act: '往 {name} 丢了一个鸡蛋', reply: '别拿鸡蛋砸我啊！', sound: 'throw', thrown: true },
    { id: 'flower', emoji: '🌹', label: '送花', act: '给 {name} 送了一束花', reply: '这束花我收下啦。', giveAct: '给你送了一束花', give: '这束花送你。', sound: 'sparkle', thrown: false },
    { id: 'applaud', emoji: '👏', label: '鼓掌', act: '给 {name} 鼓了鼓掌', reply: '别夸了，快出牌。', giveAct: '给你鼓了鼓掌', give: '打得不错，鼓个掌！', sound: 'clap', thrown: false }
  ];
  /* 经典斗地主快捷语音 */
  const QUICK_PHRASES = [
    '快点吧，我等到花儿都谢了！',
    '你的牌打得也太好了！',
    '不要走，决战到天亮！',
    '和你合作真是太愉快了！',
    '给阿姨倒一杯卡布奇诺！',
    '你是GG还是MM？'
  ];
  const TURN_SEC = { bid: 15, double: 15, play: 20 };
  const SORT_MODES = ['desc', 'asc', 'suit'];
  const SORT_LABEL = { desc: '大→小', asc: '小→大', suit: '按花色' };

  function toast(msg) {
    try { if (window.YanioGamePrefs && window.YanioGamePrefs.say) window.YanioGamePrefs.say(msg); } catch (e) {}
    if (!isActive()) return;
    try { if (typeof H.toast === 'function') H.toast(msg, 2200); else if (U.toast) U.toast(msg); } catch (e) {}
  }
  function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function cloneCards(cards) { return (cards || []).map(function (c) { return { id: c.id, r: c.r, s: c.s }; }); }
  function ensureRand(g) {
    if (!g) return null;
    if (!g.rand && RAND.randomEnsure) g.rand = RAND.randomEnsure('ddz');
    return g.rand || null;
  }
  function randMode(g) { const r = ensureRand(g); return r ? r.modeId : ''; }
  function randEvent(g) { const r = ensureRand(g); return r ? r.eventId : ''; }
  function turnSecOf(g) {
    const base = TURN_SEC[g && g.phase] || 20;
    return randEvent(g) === 'fastTurn' ? Math.min(base, 12) : base;
  }
  function randSwap(place, g) {
    if (!g || !RAND.randomMaybe) return false;
    const rm = room();
    const st = rm && rm.seats && rm.seats[place - 1];
    if (!st || st.kind !== 'contact') return false;
    const holder = { rand: ensureRand(g) };
    const next = RAND.randomMaybe('ddz', holder, { p: 0.24, minGap: 5000 });
    if (!next) return false;
    g.rand = holder.rand;
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + ' 触发随机更换：' + RAND.randomSummary(next));
    g.note = playerName(place) + ' 随机更换了玩法：' + RAND.randomSummary(next);
    try { flashSay(place, '换个玩法！'); } catch (e) {}
    try { toast(playerName(place) + ' 随机更换：' + RAND.randomSummary(next)); } catch (e) {}
    return true;
  }

  /* ---------------- 音效（WebAudio 合成 + 内置语音播报，无外部文件） ---------------- */
  let AC = null, sfxTick = 0;
  function sysSound() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) {
          return { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
        }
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
      const peak = Math.max(0.001, Math.min(1, (opts.vol == null ? 0.075 : opts.vol) * soundVol() * 3.2));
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
      flt.frequency.value = opts.freq || 1600;
      if (opts.q) flt.Q.value = opts.q;
      const g = ctx.createGain();
      g.gain.value = Math.max(0.001, Math.min(1, (opts.vol == null ? 0.07 : opts.vol) * soundVol() * 3.2));
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(ctx.currentTime + (opts.at || 0));
    } catch (e) {}
  }
  /* 语音播报：叫地主 / 抢地主 / 加倍 / 不出 / 炸弹 / 王炸 等，走系统中文语音 */
  function announce(text) {
    if (!soundOn() || !text) return false;
    try {
      if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') return false;
      const syn = window.speechSynthesis;
      try { syn.cancel(); } catch (e) {}
      const u = new window.SpeechSynthesisUtterance(String(text));
      u.lang = 'zh-CN';
      u.rate = 1.18;
      u.pitch = 1.08;
      u.volume = Math.max(0.2, Math.min(1, soundVol() * 0.95));
      try {
        const vs = syn.getVoices ? syn.getVoices() : [];
        const pick = vs.filter(function (v) { return /^zh([-_](CN|Hans))?/i.test(String(v.lang || '')); });
        if (pick.length) u.voice = pick[0];
      } catch (e) {}
      syn.speak(u);
      return true;
    } catch (e) { return false; }
  }
  function callout(text, place) {
    if (!soundOn() || !text) return;
    if (place && place !== 0 && voiceSay(text)) return;
    announce(text);
  }
  function cardSlap(vol, at) {
    noise(0.075, { filter: 'bandpass', freq: 1800, q: 0.9, vol: vol || 0.15, at: at || 0 });
    noise(0.05, { filter: 'highpass', freq: 3200, vol: (vol || 0.15) * 0.55, at: (at || 0) + 0.035 });
    tone(175, 0.08, { type: 'triangle', to: 105, vol: 0.055, at: at || 0 });
  }
  function sfx(kind) {
    if (!isActive()) return;
    sfxTick++;
    if (!soundOn() || soundVol() <= 0) return;
    const ctx = ac();
    if (!ctx) return;
    switch (kind) {
      case 'click':
        noise(0.03, { filter: 'bandpass', freq: 2300, vol: 0.06 });
        tone(470, 0.05, { type: 'triangle', to: 390, vol: 0.03 });
        break;
      case 'select':
        noise(0.045, { filter: 'bandpass', freq: 2600, q: 1.2, vol: 0.075 });
        tone(420, 0.04, { type: 'triangle', to: 340, vol: 0.025 });
        break;
      case 'deal':
        for (let i = 0; i < 15; i++) {
          noise(0.045, { filter: 'highpass', freq: 2500 + (i % 3) * 500, vol: 0.075 - i * 0.002, at: i * 0.048 });
          if (i % 3 === 0) tone(380 + i * 15, 0.035, { type: 'triangle', vol: 0.025, at: i * 0.048 });
        }
        break;
      case 'play':
        cardSlap(0.2, 0);
        cardSlap(0.09, 0.055);
        break;
      case 'pass':
        noise(0.14, { filter: 'lowpass', freq: 420, vol: 0.12 });
        tone(165, 0.17, { type: 'triangle', to: 90, vol: 0.07 });
        break;
      case 'bid':
        noise(0.05, { filter: 'bandpass', freq: 2500, vol: 0.08 });
        tone(392, 0.14, { type: 'triangle', vol: 0.08 });
        tone(523, 0.18, { type: 'triangle', vol: 0.075, at: 0.1 });
        break;
      case 'rob':
        noise(0.06, { filter: 'bandpass', freq: 2800, vol: 0.09 });
        tone(440, 0.12, { type: 'triangle', vol: 0.08 });
        tone(660, 0.14, { type: 'triangle', vol: 0.08, at: 0.09 });
        tone(880, 0.2, { type: 'triangle', vol: 0.08, at: 0.18 });
        break;
      case 'double':
        tone(392, 0.12, { type: 'square', vol: 0.05 });
        tone(784, 0.18, { type: 'triangle', vol: 0.08, at: 0.09 });
        tone(1047, 0.2, { type: 'triangle', vol: 0.07, at: 0.18 });
        break;
      case 'spring':
        [659, 784, 988, 1319, 1568, 1976].forEach(function (f, i) {
          tone(f, 0.18, { type: 'triangle', vol: 0.085, at: i * 0.08 });
        });
        break;
      case 'open':
        noise(0.04, { filter: 'bandpass', freq: 2200, vol: 0.08 });
        tone(520, 0.12, { type: 'triangle', vol: 0.06 });
        break;
      case 'invite':
        tone(620, 0.1, { type: 'sine', vol: 0.06 });
        tone(820, 0.12, { type: 'sine', vol: 0.055, at: 0.09 });
        break;
      case 'accept':
        tone(587, 0.11, { type: 'triangle', vol: 0.07 });
        tone(880, 0.16, { type: 'triangle', vol: 0.065, at: 0.1 });
        break;
      case 'reject':
        tone(330, 0.15, { type: 'sine', to: 230, vol: 0.065 });
        break;
      case 'bomb':
        noise(0.7, { filter: 'lowpass', freq: 420, vol: 0.42 });
        noise(0.22, { filter: 'bandpass', freq: 2300, vol: 0.2 });
        noise(0.5, { filter: 'lowpass', freq: 300, vol: 0.3, at: 0.1 });
        tone(100, 0.55, { type: 'sawtooth', to: 28, vol: 0.26 });
        tone(52, 0.7, { type: 'sine', vol: 0.34 });
        break;
      case 'rocket':
        tone(180, 0.45, { type: 'sawtooth', to: 1500, vol: 0.16 });
        noise(0.18, { filter: 'highpass', freq: 2800, vol: 0.16 });
        noise(0.7, { filter: 'lowpass', freq: 500, vol: 0.4, at: 0.36 });
        tone(90, 0.55, { type: 'sawtooth', to: 25, vol: 0.26, at: 0.36 });
        tone(55, 0.7, { type: 'sine', vol: 0.34, at: 0.36 });
        break;
      case 'turn':
        tone(880, 0.09, { type: 'sine', vol: 0.045 });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) {
          tone(f, 0.22, { type: 'triangle', vol: 0.09, at: i * 0.11 });
        });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach(function (f, i) {
          tone(f, 0.24, { type: 'triangle', vol: 0.08, at: i * 0.13 });
        });
        break;
      case 'coffee':
        tone(523, 0.14, { type: 'triangle', vol: 0.065 });
        tone(659, 0.17, { type: 'triangle', vol: 0.06, at: 0.1 });
        break;
      case 'throw':
        noise(0.18, { filter: 'bandpass', freq: 2100, vol: 0.11 });
        tone(250, 0.15, { type: 'triangle', to: 130, vol: 0.07 });
        break;
      case 'splat':
        noise(0.3, { filter: 'lowpass', freq: 900, vol: 0.16 });
        tone(120, 0.24, { type: 'sawtooth', to: 50, vol: 0.1 });
        break;
      case 'sparkle':
        [659, 880, 1047, 1319].forEach(function (f, i) {
          tone(f, 0.16, { type: 'triangle', vol: 0.06, at: i * 0.075 });
        });
        break;
      case 'clap':
        [0, 0.09, 0.18, 0.27].forEach(function (at) {
          noise(0.07, { filter: 'bandpass', freq: 3000, vol: 0.1, at: at });
        });
        break;
      case 'reply':
        tone(620, 0.11, { type: 'sine', vol: 0.055 });
        tone(760, 0.13, { type: 'sine', vol: 0.05, at: 0.09 });
        break;
      case 'return':
        noise(0.16, { filter: 'bandpass', freq: 2500, vol: 0.11 });
        tone(520, 0.14, { type: 'triangle', to: 230, vol: 0.07 });
        break;
      case 'warn':
        tone(880, 0.09, { type: 'triangle', vol: 0.08 });
        tone(1120, 0.11, { type: 'triangle', vol: 0.075, at: 0.11 });
        break;
      case 'tick':
        tone(940, 0.045, { type: 'sine', vol: 0.03 });
        break;
    }
  }
  /* ---------------- 持久数据 ---------------- */
  let DB = null;
  const GP = window.YanioGamePrefs || null;
  const SPEEDS = (GP && GP.SPEEDS) || { slow: { label: '慢', mul: 1.7 }, normal: { label: '正常', mul: 1 }, fast: { label: '快', mul: 0.45 } };
  function speedCls() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    return ' ddz-speed-' + sp;
  }
  function refreshSpeedUi() {
    if (!DB) return;
    const sp = SPEEDS[DB.speed] ? DB.speed : 'slow';
    const lbl = SPEEDS[sp].label;
    const scope = document;
    if (scope && scope.querySelectorAll) {
      const nodes = scope.querySelectorAll('.ddz');
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].classList.remove('ddz-speed-slow', 'ddz-speed-normal', 'ddz-speed-fast');
        nodes[i].classList.add('ddz-speed-' + sp);
      }
    }
    const labels = document.querySelectorAll('[data-ddz-speed-label]');
    for (let i = 0; i < labels.length; i++) labels[i].textContent = lbl;
    if (GP && GP.syncSeg) GP.syncSeg('data-ddz-speed-opt', sp, scope);
    const panelEl = (typeof H !== 'undefined' && H && H.panel) || document.getElementById('panel');
    if (panelEl && panelEl.style && panelEl.style.setProperty) panelEl.style.setProperty('--gspd', String(SPEEDS[sp].mul));
  }
  window.addEventListener('yanio-board-speed', function (e) {
    const sp = e && e.detail && SPEEDS[e.detail.speed] ? e.detail.speed : '';
    if (!sp || !DB) return;
    DB.speed = sp;
    if (isActive()) { save(); refreshSpeedUi(); }
  });

  function defaultData() {
    return { v: 1, sound: true, vol: 70, music: true, musicV2: 1, autoChat: false, favor: {}, speed: 'slow', level: 'easy', stats: { games: 0, wins: 0, losses: 0, streak: 0, best: 0, beans: 1000, ldGames: 0, ldWins: 0, fmGames: 0, fmWins: 0, bestMult: 0 }, room: null, history: [] };
  }
  function unpackCardId(id) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(String(id || ''));
    if (!m) return null;
    const r = Number(m[1]), su = Number(m[2] || 0);
    if (!(r >= 3 && r <= 17)) return null;
    return { id: r + '-' + su, r: r, s: su };
  }
  function normMove(m, seatOk) {
    if (!m || typeof m !== 'object') return null;
    const compact = m.s != null || m.p != null || Array.isArray(m.c);
    const seat = compact ? Number(m.s) : m.seat;
    const isPass = compact ? !!m.p : m.type === 'pass';
    let cards = [];
    if (compact && Array.isArray(m.c)) {
      cards = m.c.map(unpackCardId).filter(Boolean);
    } else if (Array.isArray(m.cards)) {
      cards = cloneCards(m.cards);
    }
    const leftRaw = compact ? m.k : m.left;
    return {
      seat: seatOk(seat) ? seat : 0,
      type: isPass ? 'pass' : 'play',
      label: String((compact ? m.l : m.label) || ''),
      cards: isPass ? [] : cards,
      left: Array.isArray(leftRaw) ? leftRaw.slice(0, 3).map(function (x) { return Math.max(0, Number(x) || 0); }) : null
    };
  }
  function packMoves(moves) {
    return (moves || []).slice(-200).map(function (m) {
      return {
        s: m.seat, p: m.type === 'pass' ? 1 : 0,
        l: String(m.label || ''),
        c: (m.cards || []).map(function (c) { return c.id; }),
        k: Array.isArray(m.left) ? m.left.slice(0, 3) : undefined
      };
    });
  }
  function normHistory(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (x) { return x && typeof x === 'object'; }).slice(-50).map(function (x) {
      const seatOk = function (v) { return v === 0 || v === 1 || v === 2; };
      return {
        at: Number(x.at) || 0,
        code: String(x.code || ''),
        names: Array.isArray(x.names) ? x.names.slice(0, 3).map(String) : ['你', '玩家 2', '玩家 3'],
        landlord: seatOk(x.landlord) ? x.landlord : null,
        winner: seatOk(x.winner) ? x.winner : null,
        userWin: !!x.userWin,
        mult: Math.max(1, Number(x.mult) || 1),
        spring: String(x.spring || ''),
        delta: Number(x.delta) || 0,
        beans: Number(x.beans) || 0,
        after: String(x.after || ''),
        moves: Array.isArray(x.moves) ? x.moves.slice(-250).map(function (m) { return normMove(m, seatOk); }).filter(Boolean) : []
      };
    });
  }
  function genCode() { return String(100000 + Math.floor(Math.random() * 900000)); }
  function normSeat(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.kind === 'ai') return { kind: 'ai', name: String(s.name || '路人') };
    if (s.kind === 'contact' && s.contactId) {
      const st = ['pending', 'accepted', 'rejected'].indexOf(s.state) >= 0 ? s.state : 'pending';
      return {
        kind: 'contact', contactId: String(s.contactId), name: String(s.name || '联系人'),
        state: st, due: Number(s.due) || 0, invitedAt: Number(s.invitedAt) || Date.now()
      };
    }
    return null;
  }
  function normRules(x) {
    const o = x && typeof x === 'object' ? x : {};
    const base = [1, 2, 3].indexOf(Number(o.base)) >= 0 ? Number(o.base) : 1;
    const cap = [0, 8, 16, 32, 64].indexOf(Number(o.cap)) >= 0 ? Number(o.cap) : 0;
    return { base: base, cap: cap };
  }
  function normGame(g) {
    if (!g || typeof g !== 'object' || ['bid', 'double', 'play', 'over'].indexOf(g.phase) < 0) return null;
    if (!Array.isArray(g.hands) || g.hands.length !== 3) return null;
    const hands = [0, 1, 2].map(function (i) {
      return (Array.isArray(g.hands[i]) ? g.hands[i] : []).filter(function (c) { return c && typeof c.r === 'number'; })
        .map(function (c) { return { id: String(c.id || (c.r + '-' + (c.s == null ? 0 : c.s))), r: Number(c.r), s: Number(c.s || 0) }; });
    });
    const seatOk = function (v) { return v === 0 || v === 1 || v === 2; };
    const acts = [null, null, null];
    if (Array.isArray(g.acts)) {
      for (let i = 0; i < 3; i++) {
        const a = g.acts[i];
        if (!a || typeof a !== 'object') continue;
        if (a.pass) acts[i] = { pass: true };
        else if (Array.isArray(a.cards)) acts[i] = { cards: cloneCards(a.cards) };
      }
    }
    let last = null;
    if (g.last && typeof g.last === 'object' && seatOk(g.last.seat) && Array.isArray(g.last.cards) && g.last.combo) {
      last = { seat: g.last.seat, cards: cloneCards(g.last.cards), combo: g.last.combo };
    }
    const doubles = [null, null, null];
    if (Array.isArray(g.doubles)) {
      for (let i = 0; i < 3; i++) {
        const dv = g.doubles[i];
        doubles[i] = dv === 'super' ? 'super' : (typeof dv === 'boolean' ? dv : null);
      }
    }
    const moves = Array.isArray(g.moves) ? g.moves.slice(-250).map(function (m) { return normMove(m, seatOk); }).filter(Boolean) : [];
    const playCount = [0, 0, 0];
    if (Array.isArray(g.playCount)) {
      for (let i = 0; i < 3; i++) playCount[i] = Math.max(0, Number(g.playCount[i]) || 0);
    } else {
      /* 旧存档没有 playCount：从已出牌记录反推，避免误判春天 */
      moves.forEach(function (m) { if (m && m.type === 'play' && seatOk(m.seat)) playCount[m.seat]++; });
    }
    return {
      phase: g.phase,
      turn: seatOk(g.turn) ? g.turn : 0,
      bidTurn: seatOk(g.bidTurn) ? g.bidTurn : 0,
      bidCaller: seatOk(g.bidCaller) ? g.bidCaller : null,
      bidReRobDone: !!g.bidReRobDone,
      landlord: seatOk(g.landlord) ? g.landlord : null,
      bids: Array.isArray(g.bids) && g.bids.length === 3 ? g.bids : [null, null, null],
      doubles: doubles,
      doubleTurn: seatOk(g.doubleTurn) ? g.doubleTurn : 0,
      bottom: cloneCards(g.bottom),
      hands: hands,
      acts: acts,
      last: last,
      passes: Math.max(0, Number(g.passes) || 0),
      mult: Math.max(1, Number(g.mult) || 1),
      played: Array.isArray(g.played) ? g.played.map(Number).filter(function (x) { return x >= 3 && x <= 17; }) : [],
      playCount: playCount,
      moves: moves,
      spring: String(g.spring || ''),
      delta: Number(g.delta) || 0,
      beans: Number(g.beans) || 0,
      auto: !!g.auto,
      afterLine: String(g.afterLine || ''),
      winner: seatOk(g.winner) ? g.winner : null,
      userWin: typeof g.userWin === 'boolean' ? g.userWin : undefined,
      settled: !!g.settled,
      ming: Array.isArray(g.ming) && g.ming.length === 3 ? g.ming.map(Boolean) : [false, false, false],
      base: [1, 2, 3].indexOf(Number(g.base)) >= 0 ? Number(g.base) : 1,
      cap: [0, 8, 16, 32, 64].indexOf(Number(g.cap)) >= 0 ? Number(g.cap) : 0,
      note: String(g.note || ''),
      log: Array.isArray(g.log) ? g.log.slice(-8).map(String) : []
    };
  }
  function norm(v) {
    const out = defaultData();
    if (!v || typeof v !== 'object') return out;
    out.sound = v.sound !== false;
    out.vol = Math.max(0, Math.min(100, v.vol == null ? 70 : Number(v.vol) || 0));
    /* 旧档默认把背景音乐关着（当时只有一段四音符循环）：首次升级统一打开新的合成 BGM，
       之后用户自己关掉的会随 musicV2 保留，不再被强制改回。 */
    out.music = v.musicV2 ? v.music !== false : true;
    out.musicV2 = 1;
    out.autoChat = !!v.autoChat;
    out.favor = {};
    if (v.favor && typeof v.favor === 'object') {
      Object.keys(v.favor).slice(0, 100).forEach(function (k) {
        const n = Number(v.favor[k]);
        if (isFinite(n)) out.favor[k] = Math.max(-99, Math.min(999, Math.round(n)));
      });
    }
    out.speed = GP ? GP.getSpeed(v.speed, null) : (['fast', 'normal', 'slow'].indexOf(v.speed) >= 0 ? v.speed : 'slow');
    out.level = ['easy', 'normal', 'hard'].indexOf(v.level) >= 0 ? v.level : 'easy';
    const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
    out.stats = {
      games: Math.max(0, Number(st.games) || 0),
      wins: Math.max(0, Number(st.wins) || 0),
      losses: Math.max(0, Number(st.losses) || 0),
      streak: Math.max(0, Number(st.streak) || 0),
      best: Math.max(0, Number(st.best) || 0),
      beans: Math.max(0, st.beans == null ? 1000 : Number(st.beans) || 0),
      ldGames: Math.max(0, Number(st.ldGames) || 0),
      ldWins: Math.max(0, Number(st.ldWins) || 0),
      fmGames: Math.max(0, Number(st.fmGames) || 0),
      fmWins: Math.max(0, Number(st.fmWins) || 0),
      bestMult: Math.max(0, Number(st.bestMult) || 0),
      byDiff: {}
    };
    if (st.byDiff && typeof st.byDiff === 'object') {
      ['easy', 'normal', 'hard'].forEach(function (id) {
        const b = st.byDiff[id];
        if (!b || typeof b !== 'object') return;
        out.stats.byDiff[id] = {
          games: Math.max(0, Number(b.games) || 0),
          wins: Math.max(0, Number(b.wins) || 0),
          losses: Math.max(0, Number(b.losses) || 0),
          streak: Math.max(0, Number(b.streak) || 0),
          best: Math.max(0, Number(b.best) || 0)
        };
      });
    }
    out.history = normHistory(v.history);
    if (v.room && typeof v.room === 'object') {
      const r = v.room;
      const room = {
        code: String(r.code || genCode()).replace(/[^0-9A-Za-z]/g, '').slice(0, 8) || genCode(),
        createdAt: Number(r.createdAt) || Date.now(),
        seats: [null, null],
        rules: normRules(r.rules),
        log: Array.isArray(r.log) ? r.log.slice(-12) : [],
        game: null
      };
      if (Array.isArray(r.seats)) {
        for (let i = 0; i < 2; i++) room.seats[i] = normSeat(r.seats[i]);
      }
      if (r.game) room.game = normGame(r.game);
      out.room = room;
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
      if (S.save && S.save !== undefined && typeof S.saveRaw === 'function') ok = S.save(KEY, DB);
      else if (typeof localStorage !== 'undefined') { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; }
      else ok = false;
    } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(DB)); ok = true; } catch (e2) { ok = false; }
    }
    try { paintPage(); } catch (e) {}
    return ok;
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
      } else if (c && c.avatar) {
        return c.avatar;
      }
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
    const cls = 'ddz-ava' + (extra ? ' ' + extra : '') + (avatar ? ' has-img' : '');
    if (avatar) return '<span class="' + cls + '" style="background-image:url(\'' + esc(avatar) + '\')" role="img" aria-label="' + esc(name || '头像') + '"></span>';
    return '<span class="' + cls + '" aria-hidden="true">' + PERSON_SVG + '</span>';
  }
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
  function voiceOn() {
    try {
      const sys = window.YanioSystem;
      if (!sys || typeof sys.get !== 'function' || typeof sys.speak !== 'function') return false;
      const st = sys.get();
      return !!(st && st.voice && st.voice.on && String(st.voice.key || '').trim());
    } catch (e) { return false; }
  }
  function voiceSay(text) {
    if (!voiceOn() || !text) return false;
    try {
      const sys = window.YanioSystem;
      const clean = typeof sys.speakable === 'function' ? String(sys.speakable(text) || '') : String(text);
      if (!clean || !clean.trim()) return false;
      Promise.resolve(sys.speak(clean)).catch(function () {});
      return true;
    } catch (e) { return false; }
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
            id: 'ddz-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            from: 'ta', kind: 'text', text: line, at: Date.now(), viaDdz: 1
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
  function activeContactId() {
    try { if (Y.contacts && Y.contacts.activeId) return Y.contacts.activeId(); } catch (e) {}
    return '';
  }

  /* ---------------- 房间 / 邀请 ---------------- */
  function room() { return load().room; }
  function pushRoomLog(r, text) {
    if (!r) return;
    r.log = Array.isArray(r.log) ? r.log : [];
    r.log.push({ at: Date.now(), text: String(text || '') });
    if (r.log.length > 12) r.log = r.log.slice(-12);
  }
  function seatName(s) {
    if (!s) return '';
    if (s.kind === 'ai') return s.name || '路人';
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
  function roomReady(r) { return !!(r && seatReady(r.seats[0]) && seatReady(r.seats[1])); }
  function emptySeatIndex(r) {
    if (!r) return -1;
    for (let i = 0; i < 2; i++) {
      const s = r.seats[i];
      if (!s || (s.kind === 'contact' && s.state === 'rejected')) return i;
    }
    return -1;
  }
  function createRoom() {
    const d = load();
    d.room = {
      code: genCode(), createdAt: Date.now(), seats: [null, null],
      rules: { base: 1, cap: 0 },
      log: [{ at: Date.now(), text: '房间已创建，邀请联系人加入吧。' }], game: null
    };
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
    const name = contactName(cid);
    for (let i = 0; i < 2; i++) {
      const s = r.seats[i];
      if (s && s.kind === 'contact' && s.contactId === cid && (s.state === 'accepted' || s.state === 'pending')) {
        if (!silent) toast(name + (s.state === 'accepted' ? ' 已经在房间里了' : ' 正在等待回应'));
        return false;
      }
    }
    const slot = emptySeatIndex(r);
    if (slot < 0) { if (!silent) toast('房间已经坐满了'); return false; }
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
  /* 开房间时可直接多选联系人拉入：全选 / 自由勾选；房间 2 个座位，按选择顺序拉入前两位 */
  function inviteContacts(ids) {
    const r = room();
    if (!r) { toast('先开一个房间'); return; }
    const list = contactList();
    const order = list.map(function (c) { return c.id; }).filter(function (id) { return ids && ids.indexOf(id) >= 0; });
    if (!order.length) { toast('先勾选要拉入的联系人'); return; }
    let ok = 0;
    order.forEach(function (id) { if (inviteContact(id, { silent: true })) ok++; });
    if (!ok) { toast('房间已经坐满了'); return; }
    if (order.length > ok) toast('房间只有 2 个座位，已拉入前 ' + ok + ' 位');
    else toast(ok > 1 ? '已拉入 ' + ok + ' 位联系人，等待回应…' : '已邀请 ' + contactName(order[0]));
    sfx('invite');
  }
  function reinviteSeat(idx) {
    const r = room();
    if (!r) return false;
    const s = r.seats[idx];
    if (!s || s.kind !== 'contact') return false;
    const name = seatName(s);
    const now = Date.now();
    s.state = 'pending';
    s.invitedAt = now;
    s.due = now + randInt(1200, 2500);
    pushRoomLog(r, '再次邀请 ' + name + '，等待回应…');
    save();
    toast('已重新邀请 ' + name);
    return true;
  }
  function addAiSeat() {
    const r = room();
    if (!r) return false;
    const slot = emptySeatIndex(r);
    if (slot < 0) { toast('房间已经坐满了'); return false; }
    const used = r.seats.filter(Boolean).map(function (s) { return seatName(s); });
    /* 随机补位的路人统一叫 yanio；两个座位都补位时第二个加个序号区分 */
    let name = used.indexOf('yanio') < 0 ? 'yanio' : 'yanio 2';
    if (used.indexOf(name) >= 0) {
      let n = 3;
      while (used.indexOf('yanio ' + n) >= 0) n++;
      name = 'yanio ' + n;
    }
    r.seats[slot] = { kind: 'ai', name: name };
    pushRoomLog(r, name + '（路人）坐进了 ' + (slot + 1) + ' 号位。');
    save();
    return true;
  }
  function kickSeat(idx) {
    const r = room();
    if (!r || !r.seats[idx]) return false;
    const name = seatName(r.seats[idx]);
    r.seats[idx] = null;
    pushRoomLog(r, name + ' 离开了房间。');
    save();
    return true;
  }
  function resolveSeat(rm, seat) {
    if (!rm || !seat || seat.kind !== 'contact' || seat.state !== 'pending') return false;
    const name = seatName(seat);
    const p = (seat.contactId === activeContactId()) ? 0.78 : 0.66;
    if (Math.random() < p) {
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
    if (!r) return false;
    let changed = false;
    const now = Date.now();
    for (let i = 0; i < 2; i++) {
      const s = r.seats[i];
      if (!s || s.kind !== 'contact' || s.state !== 'pending') continue;
      if (!s.due) s.due = now + 1800;
      if (s.due <= now && resolveSeat(r, s)) changed = true;
    }
    return changed;
  }
  function nextInviteDue() {
    const r = room();
    if (!r) return 0;
    let due = 0;
    for (let i = 0; i < 2; i++) {
      const s = r.seats[i];
      if (s && s.kind === 'contact' && s.state === 'pending') {
        const d = Number(s.due) || 0;
        if (d && (!due || d < due)) due = d;
      }
    }
    return due;
  }

  /* ---------------- 牌 ---------------- */
  function cardHtml(c, opts) {
    opts = opts || {};
    const cls = ['ddz-card'];
    if (opts.mini) cls.push('mini');
    if (c.r === 16 || c.r === 17) cls.push('joker', c.r === 17 ? 'big' : 'small');
    else if (c.s === 1 || c.s === 3) cls.push('red');
    if (opts.selected) cls.push('sel');
    const label = rankLabel(c.r);
    const suit = (c.r === 16 || c.r === 17) ? '王' : (SUITS[c.s] || '');
    const inner = '<span class="ddz-cr">' + label + '</span><span class="ddz-cs">' + suit + '</span>';
    if (opts.btn) {
      return '<button class="' + cls.join(' ') + '" type="button" data-ddz-card="' + esc(c.id) + '" aria-label="' + esc(cardName(c)) + '" aria-pressed="' + (opts.selected ? 'true' : 'false') + '">' + inner + '</button>';
    }
    return '<span class="' + cls.join(' ') + '">' + inner + '</span>';
  }

  /* ---------------- 牌型识别 ---------------- */
  /* ---------------- 候选出牌生成 ---------------- */
  /* ---------------- 开局 / 叫地主 / 抢地主 / 加倍 / 出牌流程 ---------------- */
  function dailyKey() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function hashStr(str) { let h = 2166136261; str = String(str || ''); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seededRng(seed) { let a = (Number(seed) || 1) >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const PERSONAS = [
    { id: 'steady', name: '稳健', bid: 0.8, aggro: 0.7, bomb: 0.75 },
    { id: 'bold', name: '激进', bid: -0.9, aggro: -0.8, bomb: 1.35 },
    { id: 'tricky', name: '记牌', bid: -0.2, aggro: 0.1, bomb: 1.05 },
    { id: 'casual', name: '随性', bid: 0.4, aggro: 0.2, bomb: 0.95 }
  ];
  function personaOf(place) {
    if (!place) return PERSONAS[0];
    const r = room();
    const seat = r && r.seats && r.seats[place - 1];
    const key = seat ? (seat.contactId || seat.name || ('ai' + place)) : ('seat' + place);
    return PERSONAS[hashStr(key) % PERSONAS.length];
  }
  function shuffledDeck(seed) {
    const deck = makeDeck();
    if (seed == null) return shuffle(deck);
    const rng = seededRng(seed);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    return deck;
  }
  function freshGame(seed) {
    const deck = shuffledDeck(seed);
    const hands = [deck.slice(0, 17), deck.slice(17, 34), deck.slice(34, 51)];
    hands.forEach(sortHand);
    const bottom = sortHand(deck.slice(51));
    const bidStart = seed != null ? Math.floor(seededRng(seed ^ 0x9e3779b9)() * 3) : Math.floor(Math.random() * 3);
    const rand = RAND.randomRoll ? RAND.randomRoll('ddz', null) : null;
    return {
      phase: 'bid', turn: bidStart, bidTurn: bidStart, bidStart: bidStart, bidCaller: null, bidReRobDone: false,
      landlord: null, bids: [null, null, null], doubles: [null, null, null], doubleTurn: bidStart,
      bottom: bottom, hands: hands, acts: [null, null, null], last: null, passes: 0, mult: 1,
      played: [], playCount: [0, 0, 0], moves: [], spring: '', delta: 0, beans: 0, auto: false, afterLine: '',
      winner: null, userWin: undefined, settled: false, ming: [false, false, false],
      base: 1, cap: 0, rand: rand, daily: seed != null, dailyKey: seed != null ? dailyKey() : '',
      note: bidStart === 0 ? '叫地主：轮到你决定' : '叫地主阶段，等待其他玩家…', log: []
    };
  }
  function cardById(id) {
    const all = makeDeck();
    for (let i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function makeChallengeGame(stage) {
    stage = Math.max(1, Math.min(10, Math.floor(Number(stage) || 1)));
    const sets = [
      { me: ['15-0', '15-1', '16-0', '17-0'], p1: ['3-0', '4-0', '4-1'], p2: ['5-0', '6-0', '6-1'], name: '双王在手', par: 1 },
      { me: ['10-0', '10-1', '14-0', '14-1', '15-0'], p1: ['7-0', '8-0', '8-1', '9-0'], p2: ['11-0', '11-1', '12-0', '13-0'], name: '对子连出', par: 2 },
      { me: ['15-0', '15-1', '16-0', '17-0', '8-0'], p1: ['6-0', '7-0', '7-1', 'J-0', 'J-1', '2-0'], p2: ['5-0', '6-0', '6-1', 'Q-0', 'Q-1', 'A-0'], name: '王炸收尾', par: 2 },
      { me: ['15-0', '15-1', '14-0', '14-1', '13-0'], p1: ['3-0', '4-0', '5-0', '6-0'], p2: ['7-0', '8-0', '9-0', '10-0'], name: '高牌压制', par: 2 },
      { me: ['17-0', '15-0', '15-1', '10-0', '10-1'], p1: ['8-0', '9-0', '9-1', '11-0', '11-1'], p2: ['6-0', '7-0', '12-0', '12-1', '13-0'], name: '单双切换', par: 2 },
      { me: ['16-0', '17-0', '13-0', '13-1'], p1: ['4-0', '5-0', '6-0', '7-0', '8-0', '9-0'], p2: ['3-0', '3-1', '10-0', '11-0', '12-0'], name: '王炸开路', par: 2 },
      { me: ['15-0', '15-1', '14-0', '14-1', '9-0', '9-1'], p1: ['5-0', '6-0', '7-0', '8-0', '10-0'], p2: ['3-0', '4-0', '4-1', '11-0', '12-0', '13-0'], name: '连对逼宫', par: 3 },
      { me: ['17-0', '16-0', '14-0', '14-1', '10-0'], p1: ['6-0', '6-1', '7-0', '7-1', '8-0', '8-1'], p2: ['3-0', '4-0', '5-0', '11-0', '12-0', '13-0'], name: '双王对守', par: 3 },
      { me: ['15-0', '15-1', '13-0', '13-1', '12-0', '12-1'], p1: ['7-0', '8-0', '9-0', '10-0', '11-0'], p2: ['3-0', '4-0', '5-0', '6-0', '14-0', '14-1'], name: '三对连发', par: 3 },
      { me: ['16-0', '17-0', '15-0', '15-1', '14-0', '14-1', '10-0', '10-1'], p1: ['3-0', '4-0', '5-0', '6-0', '7-0', '8-0', '9-0', '11-0'], p2: ['3-1', '4-1', '5-1', '6-1', '7-1', '8-1', '12-0', '13-0'], name: '终极残局', par: 4 }
    ];
    const def = sets[stage - 1];
    const map = function (ids) { return sortHand(ids.map(function (id) { const c = cardById(id); return c ? { id: c.id, r: c.r, s: c.s } : null; }).filter(Boolean)); };
    const hands = [map(def.me), map(def.p1), map(def.p2)];
    const rand = RAND.randomRoll ? RAND.randomRoll('ddz', null) : null;
    return {
      phase: 'play', turn: 0, bidTurn: 0, bidStart: 0, bidCaller: 0, bidReRobDone: true,
      landlord: 0, bids: ['call', 'pass', 'pass'], doubles: ['no', 'no', 'no'], doubleTurn: 0,
      bottom: [], hands: hands, acts: [null, null, null], last: null, passes: 0, mult: 1,
      played: [], playCount: [0, 0, 0], moves: [], spring: '', delta: 0, beans: 0, auto: false, afterLine: '',
      winner: null, userWin: undefined, settled: false, ming: [false, false, false],
      base: 1, cap: 0, rand: rand, daily: false, challenge: stage, challengeName: def.name, challengePar: def.par || 2,
      note: '残局挑战 · 第 ' + stage + ' 关「' + def.name + '」你先出牌', log: []
    };
  }
  function startDailyMode() {
    const d = load();
    d.room = {
      code: 'DAILY', createdAt: Date.now(),
      seats: [{ kind: 'ai', name: '小稳' }, { kind: 'ai', name: '阿冲' }],
      rules: { base: 1, cap: 0 }, log: [{ at: Date.now(), text: '每日牌局已开局：' + dailyKey() }], game: null
    };
    save();
    UI.inviteOpen = false; UI.inviteSel = {}; UI.sel = {};
    const ok = startDeal(hashStr(dailyKey() + ':ddz'));
    if (ok) { toast('每日牌局 · ' + dailyKey()); sfx('deal'); }
    return ok;
  }
  function startChallengeMode() {
    const d = load();
    const st = d.challenge && Number(d.challenge.stage) || 0;
    const stage = st >= 10 ? 1 : st + 1;
    d.room = {
      code: 'CH' + stage, createdAt: Date.now(),
      seats: [{ kind: 'ai', name: stage === 1 ? '阿澈' : (stage === 2 ? '小满' : '知夏') }, { kind: 'ai', name: stage === 1 ? '北北' : (stage === 2 ? '南枝' : '阿遥') }],
      rules: { base: 1, cap: 0 }, log: [{ at: Date.now(), text: '残局闯关 · 第 ' + stage + ' 关' }], game: null
    };
    d.room.game = makeChallengeGame(stage);
    UI.inviteOpen = false; UI.inviteSel = {}; UI.sel = {};
    save();
    toast('残局挑战 · 第 ' + stage + ' 关');
    sfx('deal');
    return true;
  }
  function startDeal(seed) {
    const r = room();
    if (!r || !roomReady(r)) { toast('还差两位同意加入的联系人（或叫路人补位）'); return false; }
    const g = freshGame(seed);
    const rules = normRules(r.rules);
    g.base = rules.base;
    g.cap = rules.cap;
    g.log.push('发牌完成，开始叫地主');
    if (rules.base > 1 || rules.cap > 0) g.log.push('房间规则：底分 ×' + rules.base + (rules.cap ? ' · 封顶 ×' + rules.cap : ''));
    r.game = g;
    UI.dealAnim = true;
    UI.lastMoveKey = '';
    UI.contactGiftAt = 0;
    UI.aiGiftLastAt = 0;
    save();
    sfx('deal');
    return true;
  }
  function playerName(place) {
    if (place === 0) return '你';
    const r = room();
    if (r && r.seats && r.seats[place - 1]) return seatName(r.seats[place - 1]) || ('玩家' + place);
    return '玩家' + place;
  }
  function playerRole(g, place) {
    if (g.landlord == null) return '';
    return place === g.landlord ? '地主' : '农民';
  }
  function setLandlord(g, place) {
    g.landlord = place;
    g.phase = 'double';
    g.doubleTurn = place;
    g.turn = place;
    g.doubles = [null, null, null];
    g.last = null;
    g.passes = 0;
    g.acts = [null, null, null];
    g.hands[place] = sortHand(g.hands[place].concat(g.bottom));
    g.note = playerName(place) + ' 成为了地主，等待加倍';
    g.log = (g.log || []).slice(-8);
    g.log.push(g.note);
  }
  function beginPlay(g) {
    g.phase = 'play';
    g.turn = g.landlord;
    g.last = null;
    g.passes = 0;
    g.acts = [null, null, null];
    g.note = playerName(g.landlord) + ' 先出牌';
    g.log = (g.log || []).slice(-8);
    g.log.push(g.note);
  }
  function flashSay(place, text) {
    if (!UI.root || !isActive()) return;
    try { sayBubble(text, place); } catch (e) {}
  }
  function doMing(g, place) {
    g.ming = Array.isArray(g.ming) && g.ming.length === 3 ? g.ming : [false, false, false];
    if (g.ming[place]) return;
    g.ming[place] = true;
    g.mult = Math.max(1, Number(g.mult) || 1) * 2;
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + ' 明牌！倍数 ×2');
    g.note = playerName(place) + ' 明牌，倍数翻倍';
    sfx('rob');
    callout('明牌！', place);
    flashSay(place, '明牌！×2');
  }
  function doDouble(g, place, mode) {
    g.doubles = g.doubles || [null, null, null];
    const isSuper = mode === 'super';
    const yes = isSuper || mode === true || mode === 'double';
    g.doubles[place] = isSuper ? 'super' : !!yes;
    if (yes) g.mult = Math.max(1, Number(g.mult) || 1) * (isSuper ? 4 : 2);
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + (isSuper ? ' 超级加倍' : (yes ? ' 加倍' : ' 不加倍')));
    sfx(yes ? 'double' : 'pass');
    callout(isSuper ? '超级加倍！' : (yes ? '加倍！' : '不加倍。'), place);
    flashSay(place, isSuper ? '超级加倍！×4' : (yes ? '加倍！×2' : '不加倍'));
    const order = [g.landlord, (g.landlord + 1) % 3, (g.landlord + 2) % 3];
    let next = -1;
    for (let i = 0; i < 3; i++) {
      if (g.doubles[order[i]] == null) { next = order[i]; break; }
    }
    if (next < 0) { beginPlay(g); return; }
    g.doubleTurn = next;
    g.turn = next;
    g.note = '等待 ' + playerName(next) + ' 选择是否加倍…';
  }
  function aiDouble(place) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'double' || g.doubleTurn !== place || g.doubles[place] != null) return;
    const score = handStrength(g.hands[place]) + Math.max(0, shapeScore(g.hands[place], {})) * 0.12;
    const lv = aiLevel();
    const md = randMode(g);
    const ps = personaOf(place);
    const adj = (lv === 'easy' ? 0.8 : (lv === 'hard' ? -0.5 : 0)) + (md === 'aggro' ? -0.7 : (md === 'steady' ? 0.7 : 0)) + ps.aggro * 0.6;
    if (g.landlord === place && !(g.ming && g.ming[place]) && score > (lv === 'hard' ? 5.4 : 6.0) + (md === 'steady' ? 0.6 : (md === 'aggro' ? -0.6 : 0)) && Math.random() < (lv === 'easy' ? 0.06 : (lv === 'hard' ? 0.3 : 0.18)) + (md === 'aggro' ? 0.12 : 0)) {
      doMing(g, place);
    }
    const yes = score + 1.0 > (place === g.landlord ? 3.4 : 3.0) + Math.random() * 1.8 + adj;
    let mode = yes ? 'double' : 'no';
    if (lv === 'hard' && score + 0.4 > (place === g.landlord ? 5.2 : 4.8) + Math.random() * 1.6) mode = 'super';
    else if (lv === 'normal' && score + 0.2 > 5.8 && Math.random() < 0.12) mode = 'super';
    doDouble(g, place, mode);
    if (place !== 0) randSwap(place, g);
  }
  function doBid(g, place, action) {
    action = ['call', 'pass', 'rob', 'norb'].indexOf(action) >= 0 ? action : 'pass';
    g.bids[place] = action;
    const isRerob = action === 'rob' && !!g.bidReRobDone;
    let word = '不叫';
    if (action === 'call') word = '叫地主';
    else if (action === 'rob') word = isRerob ? '反抢' : '抢地主';
    else if (action === 'norb') word = '不抢';
    else if (g.bidCaller != null) word = '不抢';
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + ' ' + word);
    if (action === 'call' || action === 'rob') {
      g.bidCaller = place;
      if (action === 'rob') g.mult = Math.max(1, Number(g.mult) || 1) * 2;
      sfx(action === 'rob' ? 'rob' : 'bid');
      callout(isRerob ? '反抢！' : (action === 'rob' ? '抢地主！' : '叫地主！'), place);
      flashSay(place, isRerob ? '反抢！×2' : (action === 'rob' ? '抢地主！×2' : '叫地主！'));
    } else {
      sfx('pass');
      callout(action === 'norb' || g.bidCaller != null ? '不抢！' : '不叫！', place);
      flashSay(place, action === 'norb' || g.bidCaller != null ? '不抢' : '不叫');
    }
    let next = -1;
    for (let k = 1; k <= 3; k++) {
      const seat = (place + k) % 3;
      if (g.bids[seat] == null) { next = seat; break; }
    }
    if (next >= 0) {
      g.bidTurn = next;
      g.turn = next;
      const nm = playerName(next);
      g.note = g.bidCaller != null ? ('等待 ' + nm + ' 抢地主…') : ('等待 ' + nm + ' 叫地主…');
      return;
    }
    if (g.bidCaller == null) {
      const r = room();
      const fresh = freshGame();
      fresh.base = g.base;
      fresh.cap = g.cap;
      fresh.auto = !!g.auto;
      if (RAND.randomRoll) fresh.rand = RAND.randomRoll('ddz', null);
      fresh.note = '三家都不叫，重新发牌';
      fresh.log.push('三家都不叫，重新发牌');
      if (r) r.game = fresh;
      return;
    }
    /* 先叫地主的人被抢后，给一次反抢机会（每人一次） */
    if (!g.bidReRobDone) {
      let origCaller = -1;
      for (let s = 0; s < 3; s++) {
        if (s !== g.bidCaller && g.bids[s] === 'call') { origCaller = s; break; }
      }
      if (origCaller >= 0) {
        g.bidReRobDone = true;
        g.bids[origCaller] = null;
        g.bidTurn = origCaller;
        g.turn = origCaller;
        g.note = '被抢地主！等待 ' + playerName(origCaller) + ' 反抢…';
        return;
      }
    }
    setLandlord(g, g.bidCaller);
  }
  function aiBid(place) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'bid' || g.bidTurn !== place || g.bids[place] != null) return;
    const score = handStrength(g.hands[place]) + Math.max(0, shapeScore(g.hands[place], {})) * 0.12;
    const lv = aiLevel();
    const md = randMode(g);
    const ps = personaOf(place);
    const adj = (lv === 'easy' ? 0.9 : (lv === 'hard' ? -0.6 : 0)) + (md === 'aggro' ? -0.9 : (md === 'steady' ? 0.9 : 0)) + ps.bid;
    if (g.bidCaller == null) {
      const call = score + 1.2 > 2.0 + Math.random() * 2.2 + adj;
      doBid(g, place, call ? 'call' : 'pass');
    } else {
      const rob = score + 1.0 > 3.2 + Math.random() * 2.4 + adj + 0.3;
      doBid(g, place, rob ? 'rob' : 'norb');
    }
    const rr = room();
    if (place !== 0 && rr && rr.game === g) randSwap(place, g);
  }
  function finishGame(g, winner) {
    g.phase = 'over';
    g.winner = winner;
    const userWin = (g.landlord === 0) ? (winner === 0) : (winner !== g.landlord);
    g.userWin = userWin;
    g.spring = g.spring || '';
    if (!g.spring) {
      if (winner === g.landlord) {
        const f1 = (g.landlord + 1) % 3, f2 = (g.landlord + 2) % 3;
        if ((g.playCount[f1] || 0) === 0 && (g.playCount[f2] || 0) === 0) {
          g.spring = '春天';
          g.mult = Math.max(1, Number(g.mult) || 1) * 2;
        }
      } else {
        if ((g.playCount[g.landlord] || 0) <= 1) {
          g.spring = '反春';
          g.mult = Math.max(1, Number(g.mult) || 1) * 2;
        }
      }
    }
    const base = [1, 2, 3].indexOf(Number(g.base)) >= 0 ? Number(g.base) : 1;
    const cap = [0, 8, 16, 32, 64].indexOf(Number(g.cap)) >= 0 ? Number(g.cap) : 0;
    let score = Math.max(1, Number(g.mult) || 1);
    if (cap > 0) score = Math.min(score, cap);
    score *= base + (randEvent(g) === 'baseUp' ? 1 : 0);
    if (randEvent(g) === 'doubleEnd') score *= 2;
    const delta = (g.landlord === 0) ? (userWin ? score * 2 : -score * 2) : (userWin ? score : -score);
    g.delta = delta;
    g.note = (userWin ? '你赢了！' : '你输了') + (g.spring ? '（' + g.spring + '）' : '');
    sfx(g.spring ? 'spring' : (userWin ? 'win' : 'lose'));
    announce(g.spring ? (g.spring === '反春' ? '反春！' : '春天！') : (userWin ? '你赢了！' : '你输了'));
    g.log = (g.log || []).slice(-8);
    g.log.push(g.note);
    if (g.spring) g.log.push('触发「' + g.spring + '」，倍数翻倍');
    const d = load();
    let autoCid = '', autoLine = '', autoSend = false;
    if (!g.settled) {
      g.settled = true;
      const st = d.stats;
      const lvId = ['easy', 'normal', 'hard'].indexOf(g.level) >= 0 ? g.level : aiLevel();
      if (!st.byDiff || typeof st.byDiff !== 'object') st.byDiff = {};
      const dst = st.byDiff[lvId] || (st.byDiff[lvId] = { games: 0, wins: 0, losses: 0, streak: 0, best: 0 });
      st.games++;
      dst.games++;
      if (userWin) {
        st.wins++;
        st.streak++;
        if (st.streak > st.best) st.best = st.streak;
        dst.wins++;
        dst.streak++;
        if (dst.streak > dst.best) dst.best = dst.streak;
      } else {
        st.losses++;
        st.streak = 0;
        dst.losses++;
        dst.streak = 0;
      }
      st.beans = Math.max(0, (st.beans == null ? 1000 : Number(st.beans) || 0) + delta);
      g.beans = st.beans;
      if (g.landlord === 0) {
        st.ldGames = (st.ldGames || 0) + 1;
        if (userWin) st.ldWins = (st.ldWins || 0) + 1;
      } else {
        st.fmGames = (st.fmGames || 0) + 1;
        if (userWin) st.fmWins = (st.fmWins || 0) + 1;
      }
      if (g.mult > (st.bestMult || 0)) st.bestMult = g.mult;
      let stars = 0;
      if (g.challenge && userWin) {
        d.challenge = d.challenge && typeof d.challenge === 'object' ? d.challenge : { stage: 0 };
        if (Number(g.challenge) > (Number(d.challenge.stage) || 0)) d.challenge.stage = Number(g.challenge);
        const used = Number(g.playCount && g.playCount[0]) || 1;
        const par = Number(g.challengePar) || 2;
        stars = used <= par ? 3 : (used <= par + 1 ? 2 : 1);
        d.challenge.stars = d.challenge.stars && typeof d.challenge.stars === 'object' ? d.challenge.stars : {};
        if (stars > (Number(d.challenge.stars[g.challenge]) || 0)) d.challenge.stars[g.challenge] = stars;
        try { toast('残局第 ' + g.challenge + ' 关通过 · ' + '★★★'.slice(0, stars) + '（' + used + ' 手）'); } catch (e) {}
      }
      if (RAND.recordOther) {
        const ach = [];
        if (userWin) ach.push({ id: 'win', label: '斗地主首胜' });
        if (userWin && lvId !== 'easy' && g.spring) ach.push({ id: 'spring', label: '打出春天' });
        if (lvId !== 'easy' && (Number(g.mult) || 1) >= 4) ach.push({ id: 'bomb', label: '炸弹翻倍局' });
        if (g.daily) ach.push({ id: 'daily', label: '完成每日牌局' });
        if (g.challenge) ach.push({ id: 'challenge' + g.challenge, label: '残局第 ' + g.challenge + ' 关' });
        if (stars === 3) ach.push({ id: 'star3', label: '残局三星通关' });
        const rec = RAND.recordOther('ddz', userWin ? (Number(g.mult) || 1) * 100 : 0, { ach: ach });
        if (rec && rec.unlocked && rec.unlocked.length) setTimeout(function () { try { toast('成就解锁：' + rec.unlocked.join('、')); } catch (e) {} }, 900);
      }
      if (g.daily) {
        const today = g.dailyKey || dailyKey();
        const oldD = d.daily && d.daily.lastDate ? d.daily : null;
        let streak = 1;
        if (oldD && oldD.lastDate === today) streak = Math.max(1, Number(oldD.streak) || 1);
        else if (oldD) {
          const yd = new Date(); yd.setDate(yd.getDate() - 1);
          const ykey = yd.getFullYear() + '-' + String(yd.getMonth() + 1).padStart(2, '0') + '-' + String(yd.getDate()).padStart(2, '0');
          if (oldD.lastDate === ykey) streak = Math.max(1, Number(oldD.streak) || 1) + 1;
        }
        const keepPlays = d.daily && d.daily.date === today ? (Number(d.daily.plays) || 0) : 0;
        const keepWins = d.daily && d.daily.date === today ? (Number(d.daily.wins) || 0) : 0;
        d.daily = { date: today, lastDate: today, plays: keepPlays + 1, wins: keepWins + (userWin ? 1 : 0), streak: streak };
      }
      const r = d.room;
      let cid = '';
      if (r && r.seats) r.seats.forEach(function (seat) { if (!cid && seat && seat.kind === 'contact') cid = seat.contactId; });
      let afterLine = '';
      if (cid) afterLine = pickContactLine(cid, '', 40);
      if (!afterLine) {
        afterLine = pick(userWin ? ['这局算你厉害，再来一局。', '被你赢了，下一把我要抢地主。', '手气不错嘛。'] : ['这局我赢了，承让。', '手气在我这边，再来？', '下次可别让我抢到地主。']);
      }
      g.afterLine = afterLine;
      autoCid = cid; autoLine = afterLine; autoSend = !!d.autoChat;
      const entry = {
        at: Date.now(), code: r ? r.code : '', names: [playerName(0), playerName(1), playerName(2)],
        landlord: g.landlord, winner: g.winner, userWin: userWin, mult: g.mult, spring: g.spring || '',
        delta: delta, beans: st.beans, after: afterLine, moves: packMoves(g.moves)
      };
      d.history = [entry].concat(d.history || []).slice(0, 50);
    }
    save();
    if (autoSend && autoCid && autoLine) {
      try { pushLineToChat(autoCid, autoLine); } catch (e) {}
    }
  }
  function doPlay(g, place, move) {
    const hand = g.hands[place] || [];
    const ids = {};
    move.cards.forEach(function (c) { ids[c.id] = 1; });
    const nextHand = hand.filter(function (c) { return !ids[c.id]; });
    if (nextHand.length === hand.length) return false;
    g.hands[place] = nextHand;
    g.last = { seat: place, cards: cloneCards(move.cards), combo: move.combo };
    g.passes = 0;
    g.acts = g.acts || [null, null, null];
    g.acts[place] = { cards: cloneCards(move.cards) };
    g.played = (g.played || []).concat(move.cards.map(function (c) { return c.r; }));
    g.playCount = g.playCount || [0, 0, 0];
    g.playCount[place] = (g.playCount[place] || 0) + 1;
    g.moves = (g.moves || []).slice(-249);
    g.moves.push({ seat: place, type: 'play', label: move.combo.label, cards: cloneCards(move.cards), left: g.hands.map(function (h) { return (h || []).length; }) });
    if (move.combo.type === 'bomb' || move.combo.type === 'rocket') g.mult = Math.max(1, Number(g.mult) || 1) * (randMode(g) === 'bomb' ? 4 : 2);
    sfx(move.combo.type === 'rocket' ? 'rocket' : (move.combo.type === 'bomb' ? 'bomb' : 'play'));
    const callMap = {
      bomb: '炸弹！', rocket: '王炸！', straight: '顺子', pair_straight: '连对',
      plane: '飞机', plane_single: '飞机带单', plane_pair: '飞机带对',
      four_two_single: '四带二', four_two_pair: '四带两对',
      triple: '三张', triple_single: '三带一', triple_pair: '三带一对'
    };
    if (callMap[move.combo.type]) callout(callMap[move.combo.type], place);
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + ' 出了 ' + move.combo.label);
    g.note = playerName(place) + ' 出了 ' + move.combo.label;
    if (!nextHand.length) { finishGame(g, place); return true; }
    if (place !== 0 && ((nextHand.length === 1 && hand.length > 1) || (nextHand.length === 2 && hand.length > 2))) {
      sfx('warn');
      callout(nextHand.length === 1 ? '报单！' : '报双！', place);
      g.log = (g.log || []).slice(-8);
      g.log.push(playerName(place) + (nextHand.length === 1 ? ' 报单！' : ' 报双！'));
      g.note += nextHand.length === 1 ? ' · 报单！' : ' · 报双！';
    }
    g.turn = (place + 1) % 3;
    return true;
  }
  function applyPass(g, place) {
    g.acts = g.acts || [null, null, null];
    g.acts[place] = { pass: true };
    g.moves = (g.moves || []).slice(-249);
    g.moves.push({ seat: place, type: 'pass', label: '不出', cards: [], left: g.hands.map(function (h) { return (h || []).length; }) });
    sfx('pass');
    callout('不出！', place);
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(place) + ' 不出');
    if (!g.last) {
      g.turn = (place + 1) % 3;
      g.note = '轮到 ' + playerName(g.turn) + ' 出牌';
      return;
    }
    g.passes = (Number(g.passes) || 0) + 1;
    if (g.passes >= 2) {
      const leader = g.last.seat;
      g.last = null;
      g.passes = 0;
      g.acts = [null, null, null];
      g.turn = leader;
      g.note = '两家都不出，' + playerName(leader) + ' 重新出牌';
    } else {
      g.turn = (place + 1) % 3;
      g.note = playerName(place) + ' 不出';
    }
  }

  /* AI 记牌：根据已出牌与自己的手牌估算外面还剩多少张某点数 */
  function unseenCount(g, place, rank) {
    const total = rank >= 16 ? 1 : 4;
    const own = (g.hands[place] || []).filter(function (c) { return c.r === rank; }).length;
    const played = (g.played || []).filter(function (r) { return r === rank; }).length;
    return Math.max(0, total - own - played);
  }
  function isTopSingle(g, place, rank) {
    for (let r = rank + 1; r <= 17; r++) {
      if (unseenCount(g, place, r) > 0) return false;
    }
    return true;
  }
  function sameTeam(g, a, b) {
    if (a === b) return true;
    return g.landlord != null && a !== g.landlord && b !== g.landlord;
  }
  function chooseLead(moves, hand, g, place) {
    const cnt = {};
    hand.forEach(function (c) { cnt[c.r] = (cnt[c.r] || 0) + 1; });
    const lv = aiLevel();
    const winAll = moves.find(function (m) { return m.cards.length === hand.length; });
    if (winAll) return winAll;
    if (lv === 'easy' && Math.random() < 0.16) {
      const easyPool = moves.filter(function (m) { return m.combo.type !== 'bomb' && m.combo.type !== 'rocket'; });
      if (easyPool.length > 2) return easyPool[Math.floor(Math.random() * easyPool.length)];
    }
    let minOpp = 17, mateLeft = 17;
    for (let seat = 0; seat < 3; seat++) {
      if (seat === place) continue;
      if (sameTeam(g, seat, place)) mateLeft = Math.min(mateLeft, (g.hands[seat] || []).length);
      else minOpp = Math.min(minOpp, (g.hands[seat] || []).length);
    }
    const danger = minOpp <= (lv === 'hard' ? 3 : 2);
    const feedMate = mateLeft <= 2 && g.landlord !== place;
    const ps = personaOf(place);
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const c = m.combo;
      const n = m.cards.length;
      if (n === hand.length) return m;
      let sc = n * 12 - c.main * 0.7;
      if (c.type === 'straight' || c.type === 'pair_straight' || c.type === 'plane' || c.type === 'plane_single' || c.type === 'plane_pair') sc += 8;
      if (c.type === 'triple_single' || c.type === 'triple_pair' || c.type === 'four_two_single' || c.type === 'four_two_pair') sc += 4;
      if (c.type === 'bomb' || c.type === 'rocket') sc -= 800;
      if (feedMate) {
        if (c.type === 'single' || c.type === 'pair') sc += 14 - c.main * 1.4;
        if (c.type === 'bomb' || c.type === 'rocket') sc -= 200;
        if (c.type === 'single' && c.main >= 15) sc -= 24;
      }
      if (c.type === 'single') {
        if (c.main >= 16) sc -= 10;
        if (isTopSingle(g, place, c.main)) sc += 8;
        if (danger) {
          sc += (c.main - 8) * 1.6;
          if (isTopSingle(g, place, c.main)) sc += 24;
        }
      }
      if (danger) {
        if (minOpp <= 1) {
          if (c.type !== 'single' && c.type !== 'bomb' && c.type !== 'rocket') sc += 16;
        } else {
          if (c.type === 'pair') sc -= 18;
          else if (c.type !== 'single' && c.type !== 'bomb' && c.type !== 'rocket') sc += 10;
        }
      }
      if (c.type === 'pair' && cnt[c.main] >= 3) sc -= 6;
      const mc = {};
      m.cards.forEach(function (x) { mc[x.r] = (mc[x.r] || 0) + 1; });
      Object.keys(mc).forEach(function (k) {
        const r = Number(k), used = mc[k], have = cnt[r] || 0;
        if (have === 4 && used < 4 && c.type !== 'four_two_single' && c.type !== 'four_two_pair') sc -= 18;
        if (have === 3 && used < 3 && c.type !== 'triple_single' && c.type !== 'triple_pair') sc -= 6;
        if (have === 2 && used === 1 && c.type === 'single') sc -= 10;
      });
      if (lv === 'hard' || lv === 'normal') {
        const ids = {};
        m.cards.forEach(function (x) { ids[x.id] = 1; });
        const rest = hand.filter(function (x) { return !ids[x.id]; });
        sc += shapeScore(rest, cnt) * (lv === 'hard' ? 0.8 : 0.35);
      }
      if (ps.id === 'bold' && (c.type === 'single' || c.type === 'pair' || c.type === 'triple_single') && c.main >= 13) sc += 8;
      if (ps.id === 'steady' && (c.type === 'bomb' || c.type === 'rocket')) sc -= 400;
      if (ps.id === 'tricky' && danger && (c.type === 'single' || c.type === 'pair') && c.main >= 12) sc += 6;
      if (ps.id === 'casual') sc += Math.random() * 6;
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    return best;
  }
  function chooseBeat(moves, hand, g, place) {
    const normal = moves.filter(function (m) { return m.combo.type !== 'bomb' && m.combo.type !== 'rocket'; });
    if (normal.length) {
      const winMove = normal.filter(function (m) { return m.cards.length === hand.length; })[0];
      if (winMove) return winMove;
      const lvN = aiLevel();
      const nextL = (place + 1) % 3;
      const nextDangerL = !sameTeam(g, nextL, place) && g.hands[nextL] && g.hands[nextL].length <= 1;
      if (lvN === 'easy' && !nextDangerL && Math.random() < 0.14) return null;
      const next = (place + 1) % 3;
      const nextIsOpp = !sameTeam(g, next, place);
      const nextDanger = nextIsOpp && g.hands[next] && g.hands[next].length <= 1;
      const cntB = {};
      hand.forEach(function (c) { cntB[c.r] = (cntB[c.r] || 0) + 1; });
      const scoreBeat = function (m) {
        const ids = {};
        m.cards.forEach(function (x) { ids[x.id] = 1; });
        const rest = hand.filter(function (x) { return !ids[x.id]; });
        let sc = -m.combo.main * 1.4 + m.cards.length * 2.2;
        sc += shapeScore(rest, cntB) * (lvN === 'hard' ? 0.85 : (lvN === 'normal' ? 0.45 : 0.15));
        if (nextDanger) sc += m.combo.main * 1.1;
        return sc;
      };
      normal.sort(function (a, b) { return scoreBeat(b) - scoreBeat(a); });
      return normal[0];
    }
    const bombs = moves.filter(function (m) { return m.combo.type === 'bomb' || m.combo.type === 'rocket'; });
    if (!bombs.length) return null;
    bombs.sort(function (a, b) {
      const pa = a.combo.type === 'rocket' ? 1 : 0, pb = b.combo.type === 'rocket' ? 1 : 0;
      if (pa !== pb) return pa - pb;
      return a.combo.main - b.combo.main;
    });
    let minOpp = 17;
    for (let seat = 0; seat < 3; seat++) {
      if (seat === place || sameTeam(g, seat, place)) continue;
      minOpp = Math.min(minOpp, (g.hands[seat] || []).length);
    }
    const lv = aiLevel();
    const md = randMode(g);
    const bombLimit = lv === 'hard' ? 4 : (lv === 'easy' ? 2 : 3);
    const urgent = md === 'bomb' || hand.length <= 5 || minOpp <= bombLimit || (g.last && g.last.cards && g.last.cards.length >= 4);
    if (!urgent && lv === 'easy' && Math.random() < 0.22) return null;
    const chance = (md === 'bomb' ? 0.62 : (lv === 'hard' ? 0.42 : (lv === 'easy' ? 0.12 : 0.28))) * personaOf(place).bomb;
    if (urgent || Math.random() < chance) return bombs[0];
    return null;
  }
  function aiAct(place) {
    const r = room();
    const g = r && r.game;
    if (!g || g.phase !== 'play' || g.turn !== place) return;
    const hand = g.hands[place] || [];
    const moves = legalMoves(hand, g);
    if (!moves.length) { applyPass(g, place); return; }
    let choice = null;
    if (g.last && g.last.seat !== place) {
      const teammate = sameTeam(g, g.last.seat, place);
      if (teammate) {
        /* 队友出牌一般不压；除非自己能一把出完；下家报单时用更大单张拦住 */
        choice = moves.find(function (m) { return m.cards.length === hand.length; }) || null;
        if (!choice) {
          const nextSeat = (place + 1) % 3;
          const nextOppOne = !sameTeam(g, nextSeat, place) && g.hands[nextSeat] && g.hands[nextSeat].length === 1;
          if (nextOppOne && g.last.combo && g.last.combo.type === 'single') {
            const singles = moves.filter(function (m) { return m.combo.type === 'single'; });
            singles.sort(function (a, b) { return b.combo.main - a.combo.main; });
            if (singles.length) choice = singles[0];
          }
        }
        if (!choice) { applyPass(g, place); return; }
      } else {
        choice = chooseBeat(moves, hand, g, place);
      }
    } else {
      choice = chooseLead(moves, hand, g, place);
    }
    if (!choice) { applyPass(g, place); return; }
    doPlay(g, place, choice);
    if (place !== 0) randSwap(place, g);
  }

  function aiSpeedMul() {
    const sp = (load().speed || 'slow');
    if (GP) return GP.speedMul(sp);
    return sp === 'fast' ? 0.55 : (sp === 'slow' ? 1.8 : 1);
  }
  function aiLevel() { return load().level || 'easy'; }
  function aiDelay(kind) {
    let base = kind === 'bid' ? (1000 + Math.random() * 900) : (1400 + Math.random() * 1200);
    if (kind === 'play') base = (1100 + Math.random() * 1100);
    return base * aiSpeedMul();
  }
  function soundBtnHtml(extra) {
    const local = !(DB && DB.sound === false);
    const sys = sysSound();
    const audible = local && sys.on && sys.vol > 0;
    let label = '音效开';
    if (!local) label = '音效关';
    else if (!sys.on) label = '系统静音';
    else if (!(sys.vol > 0)) label = '系统音量为0';
    else if (!(localVol() > 0)) label = '斗地主静音';
    return '<button class="ddz-sound-btn' + (audible ? ' on' : ' off') + (extra ? ' ' + extra : '') + '" type="button" data-ddz-sound aria-pressed="' + (local ? 'true' : 'false') + '" aria-label="' + (local ? '关闭斗地主音效' : '开启斗地主音效') + '"><span>♪</span><em>' + label + '</em></button>';
  }
  function musicBtnHtml(extra) {
    const local = !!(DB && DB.music !== false);
    const sys = sysSound();
    const audible = local && DB.sound !== false && sys.on && sys.vol > 0 && localVol() > 0;
    let label = '音乐开';
    if (!local) label = '音乐关';
    else if (!sys.on || !(sys.vol > 0) || DB.sound === false || !(localVol() > 0)) label = '静音';
    return '<button class="ddz-sound-btn ddz-music-btn' + (audible ? ' on' : ' off') + (extra ? ' ' + extra : '') + '" type="button" data-ddz-music-toggle aria-pressed="' + (local ? 'true' : 'false') + '" aria-label="' + (local ? '关闭斗地主背景音乐' : '开启斗地主背景音乐') + '"><span>♫</span><em>' + label + '</em></button>';
  }

  /* ---------------- 界面：状态 ---------------- */
  let histNormSrc = null, histNormList = [];
  const UI = { root: null, sel: {}, hintIdx: undefined, inviteOpen: false, inviteSel: {}, confirm: '', giftOpen: false, target: 1, histIdx: -1, histStep: 0, counterOpen: false, lastMoveKey: '', dealAnim: false, suppressClick: false, giftLastAt: 0, contactGiftAt: 0, aiGiftLastAt: 0, lockHeld: false, readonly: false, releaseLock: null, sortMode: 'desc', turnKey: '', turnAt: 0, tickTimer: null, quickOpen: false };
  let timers = [];
  let gen = 0;
  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
    if (UI.tickTimer) { clearInterval(UI.tickTimer); UI.tickTimer = null; }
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
  /* 背景音乐改走八款游戏共用的 WebAudio 合成曲库（YanioMini.bgmPlay），
     切桌面 / 关面板 / 静音 / 切音乐开关都会自动停或续播。 */
  function syncMusic() {
    const M = window.YanioMini;
    if (!M || typeof M.bgmPlay !== 'function') return;
    if (isActive() && UI.lockHeld && load().music && soundOn()) {
      M.bgmPlay('ddz', {
        active: function () { return isActive() && !!UI.lockHeld && !UI.readonly; },
        enabled: function () { return soundOn() && !!load().music; },
        vol: function () { return localVol(); }
      });
    } else if (typeof M.bgmStop === 'function') M.bgmStop('ddz');
  }
  function stopMusic() {
    const M = window.YanioMini;
    if (M && typeof M.bgmStop === 'function') M.bgmStop('ddz');
  }
  function refreshMusic() {
    const M = window.YanioMini;
    if (M && typeof M.bgmRefresh === 'function') M.bgmRefresh();
  }
  function tryLock(cb) {
    const has = !!(navigator.locks && typeof navigator.locks.request === 'function');
    if (UI.lockHeld) { if (cb) cb(true); return; }
    if (!has) { UI.lockHeld = true; UI.readonly = false; syncMusic(); if (cb) cb(true); return; }
    try {
      navigator.locks.request('yanio-ddz-active', { ifAvailable: true }, function (lock) {
        if (!lock) {
          UI.lockHeld = false;
          UI.readonly = true;
          if (cb) cb(false);
          return;
        }
        if (!isActive()) {
          /* 面板已关或已切走：不占锁，回调直接返回即自动释放 */
          UI.lockHeld = false;
          UI.readonly = false;
          return;
        }
        UI.lockHeld = true;
        UI.readonly = false;
        syncMusic();
        if (isActive()) renderRoot();
        if (cb) cb(true);
        return new Promise(function (resolve) {
          UI.releaseLock = function () { UI.lockHeld = false; UI.readonly = false; UI.releaseLock = null; stopMusic(); resolve(); };
        });
      }).catch(function () { UI.lockHeld = true; UI.readonly = false; syncMusic(); if (cb) cb(true); });
    } catch (e) {
      UI.lockHeld = true; UI.readonly = false; syncMusic(); if (cb) cb(true);
    }
  }
  function dropLock() {
    if (UI.releaseLock) { const fn = UI.releaseLock; try { fn(); } catch (e) {} }
    UI.lockHeld = false; UI.readonly = false;
    stopMusic();
  }
  let lockWatch = null;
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
  function isActive() {
    return !!(H.current === 'ddz' && UI.root && document.contains(UI.root) && H.panel && !H.panel.hidden);
  }
  function schedule() {
    clearTimers();
    if (!isActive() || !UI.lockHeld || UI.readonly) return;
    const d = load();
    const r = d.room;
    if (!r) return;
    if (!r.game) {
      const due = nextInviteDue();
      if (due) {
        later(due - Date.now() + 40, function () {
          if (!isActive()) return;
          if (tickInvites()) save();
          renderRoot();
        });
      }
      return;
    }
    const g = r.game;
    const auto = !!g.auto;
    if (g.phase === 'bid' && (g.bidTurn !== 0 || auto)) {
      const place = g.bidTurn;
      later(aiDelay('bid'), function () {
        if (!isActive()) return;
        aiBid(place);
        save();
        renderRoot();
      });
    } else if (g.phase === 'double' && (g.turn !== 0 || auto)) {
      const place = g.turn;
      later(aiDelay('bid'), function () {
        if (!isActive()) return;
        aiDouble(place);
        save();
        renderRoot();
      });
    } else if (g.phase === 'play' && (g.turn !== 0 || auto)) {
      const place = g.turn;
      later(aiDelay('play'), function () {
        if (!isActive()) return;
        aiAct(place);
        save();
        renderRoot();
      });
    }
    if (g.phase === 'play') contactGiftTick(g);
    armTurnTimer(g);
  }
  /* 你的回合真实倒计时：叫地主 / 加倍 15 秒，出牌 20 秒，最后 5 秒滴答提示，超时自动处理 */
  function userDecision(g) {
    if (!g) return false;
    if (g.phase === 'bid') return Number(g.bidTurn) === 0 && (!g.bids || g.bids[0] == null) && !g.auto;
    if (g.phase === 'double') return Number(g.turn) === 0 && (!g.doubles || g.doubles[0] == null) && !g.auto;
    if (g.phase === 'play') return Number(g.turn) === 0 && !g.auto;
    return false;
  }
  function turnKeyOf(g) {
    if (!g || !userDecision(g)) return '';
    if (g.phase === 'bid') {
      return 'bid:' + (g.bidStart || 0) + ':' + (g.bids || []).map(function (x) { return x || '-'; }).join(',') + ':' + (g.bidReRobDone ? 1 : 0);
    }
    if (g.phase === 'double') {
      return 'double:' + (g.landlord == null ? '-' : g.landlord) + ':' + (g.doubles || []).map(function (x) { return x == null ? '-' : x; }).join(',');
    }
    if (g.phase === 'play') {
      const lastKey = g.last ? (g.last.seat + ':' + (g.last.cards || []).map(function (c) { return c.id; }).join(',')) : '-';
      return 'play:' + (g.moves ? g.moves.length : 0) + ':' + (g.passes || 0) + ':' + lastKey + ':' + (g.hands && g.hands[0] ? g.hands[0].length : 0);
    }
    return '';
  }
  function armTurnTimer(g) {
    const key = turnKeyOf(g);
    const now = Date.now();
    if (UI.tickTimer) { clearInterval(UI.tickTimer); UI.tickTimer = null; }
    if (!key) { UI.turnKey = ''; UI.turnAt = 0; UI.tickSec = 0; return; }
    ensureRand(g);
    const total = turnSecOf(g) * 1000;
    if (UI.turnKey !== key || !UI.turnAt) { UI.turnKey = key; UI.turnAt = now + total; UI.tickSec = 0; }
    const paint = function () {
      if (!isActive()) return;
      const line = UI.root && UI.root.querySelector('.ddz-turnline.live');
      if (!line) return;
      const remain = Math.max(0, UI.turnAt - Date.now());
      const bar = line.querySelector('i');
      if (bar) bar.style.transform = 'scaleX(' + (total ? Math.max(0, Math.min(1, remain / total)) : 0).toFixed(3) + ')';
      const sec = line.querySelector('.ddz-turn-sec');
      if (sec) sec.textContent = Math.max(0, Math.ceil(remain / 1000)) + 's';
      line.classList.toggle('warn', remain > 0 && remain <= 5000);
      const secInt = Math.ceil(remain / 1000);
      if (remain > 0 && remain <= 5000 && secInt !== UI.tickSec) { UI.tickSec = secInt; sfx('tick'); }
    };
    paint();
    UI.tickTimer = setInterval(function () {
      if (!isActive() || !UI.turnKey) {
        if (UI.tickTimer) { clearInterval(UI.tickTimer); UI.tickTimer = null; }
        return;
      }
      paint();
      if (UI.turnAt && Date.now() >= UI.turnAt) {
        if (UI.tickTimer) { clearInterval(UI.tickTimer); UI.tickTimer = null; }
        turnTimeout();
      }
    }, 200);
    later(Math.max(40, UI.turnAt - now + 15), function () {
      if (!isActive()) return;
      const r = room(); const g1 = r && r.game;
      if (!g1 || turnKeyOf(g1) !== key) return;
      turnTimeout();
    });
  }
  function turnTimeout() {
    if (!isActive() || UI.readonly) return;
    const r = room();
    const g = r && r.game;
    if (!g) return;
    const key = turnKeyOf(g);
    if (!key || key !== UI.turnKey) return;
    const phase = g.phase;
    UI.turnKey = ''; UI.turnAt = 0;
    if (phase === 'bid') {
      userBid(false);
      toast('超时了，自动不叫');
    } else if (phase === 'double') {
      userDouble('no');
      toast('超时了，自动不加倍');
    } else if (phase === 'play') {
      if (g.last && g.last.seat !== 0) {
        userPass();
        toast('超时了，自动不出');
      } else {
        const hand = g.hands[0] || [];
        const moves = legalMoves(hand, g);
        if (moves.length) {
          moves.sort(function (a, b) { return a.cards.length - b.cards.length || a.combo.main - b.combo.main; });
          UI.sel = {};
          moves[0].cards.forEach(function (c) { UI.sel[c.id] = 1; });
          userPlay();
          toast('超时了，自动出了一手牌');
        } else {
          userPass();
          toast('超时了，自动不出');
        }
      }
    }
    renderRoot();
  }
  /* 联系人（仅通讯录里的人，路人不会）在对局中随机主动互动，比如倒茶 / 卡布奇诺 */
  function contactSeatPlaces() {
    const r = room();
    const seats = r && r.seats;
    const out = [];
    for (let i = 0; i < 2; i++) {
      const s = seats && seats[i];
      if (s && s.kind === 'contact' && s.state === 'accepted') out.push(i + 1);
    }
    return out;
  }
  function isContactSeat(place) {
    const r = room();
    const s = r && r.seats ? r.seats[place - 1] : null;
    return !!(s && s.kind === 'contact' && s.state === 'accepted');
  }
  function contactGiftTick(g) {
    if (!g || g.phase !== 'play') return;
    if (!contactSeatPlaces().length) return;
    const now = Date.now();
    if (!UI.contactGiftAt) UI.contactGiftAt = now + randInt(11000, 22000);
    const wait = Math.max(40, UI.contactGiftAt - now);
    later(wait, function () {
      UI.contactGiftAt = 0;
      if (!isActive() || UI.readonly) return;
      const r1 = room();
      const g1 = r1 && r1.game;
      if (!g1 || g1.phase !== 'play') return;
      const places = contactSeatPlaces();
      if (!places.length) return;
      if (Date.now() - (UI.aiGiftLastAt || 0) >= 5000 && Math.random() < 0.38) {
        const from = pick(places);
        const item = pick(GIFTS.filter(function (x) { return !x.thrown; }));
        UI.aiGiftLastAt = Date.now();
        recordContactGift(from, item);
        playContactToMeFx(from, item, { proactive: true });
      }
      contactGiftTick(g1);
    });
  }

  /* ---------------- 界面：玩家操作 ---------------- */
  function userBid(call) {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'bid' || g.bidTurn !== 0 || g.bids[0] != null) return;
    const action = g.bidCaller != null ? (call ? 'rob' : 'norb') : (call ? 'call' : 'pass');
    doBid(g, 0, action);
    save();
  }
  function userDouble(choice) {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'double' || g.doubleTurn !== 0 || g.doubles[0] != null) return;
    const mode = choice === 'super' ? 'super' : (choice === true || choice === 'yes' || choice === 'double' ? 'double' : 'no');
    doDouble(g, 0, mode);
    save();
  }
  function userMing() {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'double' || g.landlord !== 0 || !g.doubles || g.doubles[0] != null) return;
    if (g.ming && g.ming[0]) return;
    doMing(g, 0);
    save();
  }
  function userPlay() {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'play' || g.turn !== 0) return;
    const hand = g.hands[0] || [];
    const cards = hand.filter(function (c) { return UI.sel && UI.sel[c.id]; });
    if (!cards.length) { toast('先点选要出的牌'); return; }
    const cb = analyze(cards);
    if (!cb) { toast('这不是合法牌型'); return; }
    const prev = (g.last && g.last.seat !== 0) ? g.last.combo : null;
    if (prev && !beats(cb, prev)) { toast('管不上上一手牌'); return; }
    UI.sel = {};
    UI.hintIdx = undefined;
    doPlay(g, 0, { cards: cards, combo: cb });
    save();
  }
  function userPass() {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'play' || g.turn !== 0) return;
    if (!g.last || g.last.seat === 0) { toast('你是上一手，得先出牌'); return; }
    UI.sel = {};
    UI.hintIdx = undefined;
    applyPass(g, 0);
    save();
  }
  function userHint() {
    const r = room();
    const g = r && r.game;
    if (!g || g.auto || g.phase !== 'play' || g.turn !== 0) return;
    const hand = g.hands[0] || [];
    const moves = legalMoves(hand, g);
    if (!moves.length) { toast('没有能管上的牌，点「要不起」吧'); return; }
    moves.sort(function (a, b) {
      const ab = (a.combo.type === 'bomb' || a.combo.type === 'rocket') ? 1 : 0;
      const bb = (b.combo.type === 'bomb' || b.combo.type === 'rocket') ? 1 : 0;
      if (ab !== bb) return ab - bb;
      if (a.combo.main !== b.combo.main) return a.combo.main - b.combo.main;
      return b.cards.length - a.cards.length;
    });
    let idx = Number.isInteger(UI.hintIdx) ? UI.hintIdx + 1 : 0;
    if (idx >= moves.length) idx = 0;
    UI.hintIdx = idx;
    UI.sel = {};
    moves[idx].cards.forEach(function (c) { UI.sel[c.id] = 1; });
    sfx('select');
  }
  function sayBubble(text, place) {
    const panel = H.panel || document.getElementById('panel');
    const root = UI.root;
    if (!panel || !root || !text) return null;
    const el = place === 0 ? root.querySelector('.ddz-me-who .ddz-ava') :
      root.querySelector('.ddz-opp-card[data-ddz-seat="' + place + '"]');
    const pr = panel.getBoundingClientRect();
    const er = el ? el.getBoundingClientRect() : null;
    const tx = (er ? er.left + er.width / 2 : pr.left + pr.width / 2) - pr.left;
    const ty = (er ? er.top + er.height / 2 : pr.top + pr.height / 2) - pr.top;
    const layer = document.createElement('div');
    layer.className = 'ddz-fx-layer';
    layer.innerHTML = '<span class="ddz-fx-say" style="left:' + Math.max(82, Math.min(pr.width - 82, tx)) + 'px;top:' + Math.max(64, ty - 58) + 'px">' + esc(text) + '</span>';
    panel.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 1900);
    return layer;
  }
  function playQuickPhrase(i) {
    const text = QUICK_PHRASES[i];
    if (!text) return;
    const r = load().room;
    const g = r && r.game;
    if (!g || g.phase !== 'play') return;
    g.log = (g.log || []).slice(-8);
    g.log.push('你：' + text);
    save();
    UI.quickOpen = false;
    renderRoot();
    sayBubble(text, 0);
    sfx('reply');
    if (!voiceSay(text)) announce(text);
  }

  /* ---------------- 界面：渲染 ---------------- */
  function statText() {
    const st = load().stats;
    return (RAND.dailyBarHtml ? RAND.dailyBarHtml('ddz') : '') + '<div class="ddz-stats ddz-stats-5">' +
      '<div><span>欢乐豆</span><b>' + (st.beans == null ? 1000 : st.beans) + '</b></div>' +
      '<div><span>总局数</span><b>' + st.games + '</b></div>' +
      '<div><span>胜</span><b>' + st.wins + '</b></div>' +
      '<div><span>负</span><b>' + st.losses + '</b></div>' +
      '<div><span>连胜</span><b>' + st.streak + (st.best ? ' / ' + st.best : '') + '</b></div>' +
      '</div>';
  }
  function historyHtml() {
    const d = load();
    if (histNormSrc !== d.history) {
      histNormSrc = d.history;
      histNormList = normHistory(d.history || []);
    }
    const list = histNormList.slice(0, 8);
    const st = d.stats;
    const adv = st.games ? '<div class="ddz-adv-stats">' +
      '<span>地主胜率 <b>' + (st.ldGames ? Math.round(st.ldWins * 100 / st.ldGames) : 0) + '%</b></span>' +
      '<span>农民胜率 <b>' + (st.fmGames ? Math.round(st.fmWins * 100 / st.fmGames) : 0) + '%</b></span>' +
      '<span>最高倍数 <b>×' + (st.bestMult || 1) + '</b></span>' +
      '</div>' : '';
    if (!list.length) {
      return '<span class="ddz-kicker">最近对局 · 回看</span>' + adv + '<p class="ddz-tip">还没有打完过一局，开一局试试。</p>';
    }
    const rows = list.map(function (h, i) {
      const open = UI.histIdx === i;
      const dt = new Date(Number(h.at) || 0);
      const pad2 = function (n) { return String(n).padStart(2, '0'); };
      const date = (dt.getMonth() + 1) + '/' + dt.getDate() + ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes());
      const names = (h.names || []).map(function (nm, idx) {
        return idx === h.landlord ? nm + '（地主）' : nm;
      }).join(' · ');
      const delta = Number(h.delta) || 0;
      const res = (h.userWin ? '胜' : '负') + ' · ×' + h.mult + (h.spring ? ' · ' + h.spring : '') +
        ' · ' + (delta > 0 ? '+' : '') + delta + ' 豆';
      let detail = '';
      if (open) {
        const moves = h.moves || [];
        const step = Math.max(0, Math.min(Math.max(0, moves.length - 1), Number(UI.histStep) || 0));
        const replay = moves.length ? '<div class="ddz-replay-bar">' +
          '<button class="ddz-op-btn" type="button" data-ddz-hist-prev="' + i + '"' + (step <= 0 ? ' disabled' : '') + '>上一步</button>' +
          '<span>第 ' + (step + 1) + ' / ' + moves.length + ' 手</span>' +
          '<button class="ddz-op-btn" type="button" data-ddz-hist-next="' + i + '"' + (step >= moves.length - 1 ? ' disabled' : '') + '>下一步</button>' +
          '</div>' : '';
        const cm = moves[step];
        const left = cm && Array.isArray(cm.left) ? cm.left : null;
        const board = cm ? '<div class="ddz-replay-board">' +
          '<div class="ddz-replay-top">' +
            [1, 2].map(function (s) {
              return '<div class="ddz-replay-seat' + (cm.seat === s ? ' on' : '') + '"><b>' + esc((h.names || [])[s] || ('玩家' + s)) + '</b>' +
                (left ? '<small>剩 ' + left[s] + ' 张</small>' : '') + '</div>';
            }).join('') +
          '</div>' +
          '<div class="ddz-replay-center' + (cm.type === 'pass' ? ' pass' : '') + '">' +
            '<span>' + esc((h.names || [])[cm.seat] || '玩家') + ' · ' + esc(cm.type === 'pass' ? '不出' : (cm.label || '出牌')) + '</span>' +
            '<div class="ddz-replay-cards">' + (cm.cards || []).map(function (c) { return cardHtml(c, { mini: true }); }).join('') + '</div>' +
          '</div>' +
          '<div class="ddz-replay-seat me' + (cm.seat === 0 ? ' on' : '') + '"><b>' + esc((h.names || [])[0] || '你') + '</b>' +
            (left ? '<small>剩 ' + left[0] + ' 张</small>' : '') + '</div>' +
          '</div>' : '';
        detail = replay + board + '<div class="ddz-hist-moves">' + (moves.length ? moves.map(function (m, mi) {
          const nm = (h.names || [])[m.seat] || '玩家';
          let body = '不出';
          if (m.type !== 'pass') {
            body = (m.label || '出牌') + (m.cards && m.cards.length ? '  ' + m.cards.map(function (c) { return cardName(c); }).join(' ') : '');
          }
          return '<div class="ddz-hist-move' + (mi === step ? ' on' : '') + '"><i>' + (mi + 1) + '</i><span>' + esc(nm) + '</span><b>' + esc(body) + '</b></div>';
        }).join('') : '<div class="ddz-tip">这一局没有出牌记录。</div>') + '</div>';
      }
      return '<div class="ddz-hist' + (open ? ' open' : '') + '">' +
        '<button class="ddz-hist-head" type="button" data-ddz-hist="' + i + '">' +
          '<span class="ddz-hist-res ' + (h.userWin ? 'win' : 'lose') + '">' + (h.userWin ? '胜' : '负') + '</span>' +
          '<span class="ddz-hist-main"><b>' + esc(names) + '</b><small>' + esc(date) + ' · 房间 #' + esc(h.code || '') + '</small></span>' +
          '<span class="ddz-hist-side"><em>' + esc(res) + '</em><strong>' + (open ? '收起' : '回看') + '</strong></span>' +
        '</button>' + detail +
      '</div>';
    }).join('');
    return '<span class="ddz-kicker">最近对局 · 回看</span>' + adv + '<div class="ddz-hist-list">' + rows + '</div>';
  }
  function prefsHtml() {
    const d = load();
    const sp = ['fast', 'normal', 'slow'].indexOf(d.speed) >= 0 ? d.speed : 'slow';
    const lv = ['easy', 'normal', 'hard'].indexOf(d.level) >= 0 ? d.level : 'easy';
    const vol = d.vol == null ? 70 : d.vol;
    const diffSeg = GP ? GP.segHtml('ddz', 'diff', lv, null, '挑战难度') : '';
    const speedSeg = GP ? GP.segHtml('ddz', 'speed', sp, null, '游戏速度') : '';
    return '<div class="ddz-config">' +
        '<div class="ddz-pref-row"><span class="ddz-pref-label">挑战难度</span>' + diffSeg + '</div>' +
        '<div class="ddz-pref-row"><span class="ddz-pref-label">游戏速度</span>' + speedSeg + '</div>' +
        '<p class="ddz-tip ddz-pref-note">简单：AI 叫地主 / 加倍更保守、少炸；困难：更敢抢地主、加倍，算牌与保牌更紧。游戏速度四款桌游共用。</p>' +
        '<button class="ddz-reset-btn" type="button" data-ddz-reset-prefs>恢复默认：简单 · 慢</button>' +
      '</div>' +
      '<div class="ddz-prefs">' +
        '<button class="ddz-pref" type="button" data-ddz-vol>音量：' + vol + '%（音效与音乐）</button>' +
        '<button class="ddz-pref" type="button" data-ddz-music>背景音乐：' + (d.music ? '开' : '关') + '</button>' +
        '<button class="ddz-pref" type="button" data-ddz-autochat>赛后自动发聊天：' + (d.autoChat ? '开' : '关') + '</button>' +
      '</div>';
  }
  function counterHtml(g) {
    if (!UI.counterOpen) return '';
    const own = {};
    (g.hands[0] || []).forEach(function (c) { own[c.r] = (own[c.r] || 0) + 1; });
    const played = {};
    (g.played || []).forEach(function (r) { played[r] = (played[r] || 0) + 1; });
    const ranks = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
    const cells = ranks.map(function (r) {
      const total = r >= 16 ? 1 : 4;
      const left = Math.max(0, total - (own[r] || 0) - (played[r] || 0));
      const hot = r >= 14 || r === 16 || r === 17;
      return '<div class="ddz-count' + (left ? '' : ' zero') + (hot && left ? ' hot' : '') + '">' +
        '<span>' + esc(r >= 16 ? (r === 16 ? '小王' : '大王') : RANK_LABEL[r]) + '</span><b>' + left + '</b></div>';
    }).join('');
    return '<div class="ddz-counter-panel"><div class="ddz-counter-head"><b>记牌器</b><span>外面还剩（不含我的手牌）</span></div><div class="ddz-counter-grid">' + cells + '</div></div>';
  }
  function roomSeatHtml(r, idx) {
    const s = r.seats[idx];
    const label = '座位 ' + (idx + 2);
    if (!s) {
      return '<div class="ddz-seat empty">' +
        '<span class="ddz-seat-no">' + label + '</span>' +
        '<div class="ddz-seat-empty">空位</div>' +
        '<div class="ddz-seat-btns">' +
          '<button class="ddz-btn sm primary" type="button" data-ddz-invite-open>邀请联系人</button>' +
          '<button class="ddz-btn sm ghost" type="button" data-ddz-ai>路人补位</button>' +
        '</div>' +
      '</div>';
    }
    const nm = seatName(s);
    const ava = s.kind === 'contact' ? contactAvatar(s.contactId) : '';
    let status = '', btns = '';
    if (s.kind === 'ai') {
      status = '<span class="ddz-badge ai">路人</span>';
      btns = '<button class="ddz-btn sm ghost" type="button" data-ddz-kick="' + idx + '">换人</button>';
    } else if (s.state === 'pending') {
      status = '<span class="ddz-badge wait">等待回应…</span>';
      btns = '<button class="ddz-btn sm ghost" type="button" data-ddz-kick="' + idx + '">取消</button>';
    } else if (s.state === 'accepted') {
      status = '<span class="ddz-badge ok">已加入</span>';
      btns = '<button class="ddz-btn sm ghost" type="button" data-ddz-kick="' + idx + '">换下</button>';
    } else {
      status = '<span class="ddz-badge no">拒绝了邀请</span>';
      btns = '<button class="ddz-btn sm primary" type="button" data-ddz-reinvite="' + idx + '">再邀一次</button>' +
        '<button class="ddz-btn sm ghost" type="button" data-ddz-kick="' + idx + '">换人</button>';
    }
    return '<div class="ddz-seat' + (s.kind === 'contact' && s.state === 'rejected' ? ' rejected' : '') + '">' +
      '<div class="ddz-seat-top">' + avatarHtml(nm, ava) +
        '<div class="ddz-seat-main"><span class="ddz-seat-no">' + label + '</span><b>' + esc(nm) + '</b></div>' + status + '</div>' +
      '<div class="ddz-seat-btns">' + btns + '</div>' +
    '</div>';
  }
  function invitePanelHtml(r) {
    if (!UI.inviteOpen) return '';
    const list = contactList();
    const sel = UI.inviteSel && typeof UI.inviteSel === 'object' ? UI.inviteSel : {};
    const available = [];
    const rows = list.map(function (c) {
      const nm = contactName(c.id, c.name);
      let state = '', occupied = false;
      for (let i = 0; i < 2; i++) {
        const s = r.seats[i];
        if (!s || s.kind !== 'contact' || s.contactId !== c.id) continue;
        if (s.state === 'pending') { state = '等待回应…'; occupied = true; }
        else if (s.state === 'accepted') { state = '已加入'; occupied = true; }
        else state = '上次拒绝了';
      }
      if (!occupied) available.push(c.id);
      const checked = !occupied && !!sel[c.id];
      const favN = Number((load().favor || {})[c.id] || 0);
      const favTxt = favN ? ' · 好感 ' + (favN > 0 ? '+' : '') + favN : '';
      return '<div class="ddz-contact">' +
        (occupied ? '<span class="ddz-pick disabled" aria-hidden="true"></span>'
          : '<button class="ddz-pick' + (checked ? ' on' : '') + '" type="button" role="checkbox" aria-checked="' + (checked ? 'true' : 'false') + '" aria-label="选择 ' + esc(nm) + '" data-ddz-invite-toggle="' + esc(c.id) + '">' + (checked ? '✓' : '') + '</button>') +
        avatarHtml(nm, contactAvatar(c.id)) +
        '<div class="ddz-contact-main"><b>' + esc(nm) + '</b><small>' + (c.number ? '手机 ' + esc(c.number) : '联系人') + favTxt + '</small></div>' +
        (occupied ? '<span class="ddz-contact-state">' + state + '</span>'
          : '<button class="ddz-btn sm primary" type="button" data-ddz-invite="' + esc(c.id) + '">' + (state ? '再邀' : '邀请') + '</button>') +
        '</div>';
    }).join('');
    const allOn = available.length > 0 && available.every(function (id) { return !!sel[id]; });
    const selCount = available.filter(function (id) { return !!sel[id]; }).length;
    return '<div class="ddz-invite-panel">' +
      '<div class="ddz-invite-head"><b>拉入联系人</b><span class="ddz-invite-head-acts">' +
        (available.length > 1 ? '<button class="ddz-btn sm ghost" type="button" data-ddz-invite-all>' + (allOn ? '取消全选' : '全选联系人') + '</button>' : '') +
        '<button class="ddz-btn sm ghost" type="button" data-ddz-invite-close>收起</button></span></div>' +
      (rows || '<div class="ddz-invite-empty">通讯录里还没有联系人，去通讯录添加后再来邀请吧。</div>') +
      (available.length ? '<div class="ddz-invite-foot"><span>已选 ' + selCount + ' 位 · 房间 2 个座位</span>' +
        '<button class="ddz-btn sm primary" type="button" data-ddz-invite-selected' + (selCount ? '' : ' disabled') + '>拉入所选</button></div>' : '') +
      '<p class="ddz-tip">可以全选或自由勾选联系人拉入；联系人收到邀请后会同意或拒绝，被拒绝可以再邀一次，也可以叫路人补位。</p>' +
    '</div>';
  }
  function renderLobby() {
    const d = load();
    const r = d.room;
    if (!r) {
      return '<div class="ddz ddz-lobby' + speedCls() + '">' +
        '<section class="ddz-panel ddz-hero">' +
          soundBtnHtml('corner') +
          '<div class="ddz-hero-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ddz"/></svg></div>' +
          '<h2>斗地主</h2>' +
          '<p>开一个房间，拉两位联系人上桌。对方会同意或拒绝；也可以叫路人补位。</p>' +
          '<button class="ddz-btn primary big" type="button" data-ddz-create>开房间</button>' +
          '<div class="ddz-room-sub">' +
            '<button class="ddz-btn sm" type="button" data-ddz-daily>每日牌局' + (d.daily && d.daily.streak ? ' · 连胜 ' + d.daily.streak : '') + '</button>' +
            '<button class="ddz-btn sm" type="button" data-ddz-challenge>残局闯关 ' + ((d.challenge && d.challenge.stage) || 0) + '/10' + (d.challenge && d.challenge.stars ? ' · ★' + Object.keys(d.challenge.stars).reduce(function (a, k) { return a + (Number(d.challenge.stars[k]) || 0); }, 0) : '') + '</button>' +
          '</div>' +
        '</section>' +
        '<section class="ddz-panel">' + statText() + '</section>' +
        '<section class="ddz-panel">' + prefsHtml() + '</section>' +
        '<section class="ddz-panel">' + historyHtml() + '</section>' +
        '<p class="ddz-tip center">本地单机牌局 · 不联网 · 三条牌路：地主 / 农民 / 你</p>' +
      '</div>';
    }
    const ready = roomReady(r);
    const filled = r.seats.filter(seatReady).length;
    const seats = roomSeatHtml(r, 0) + roomSeatHtml(r, 1);
    const logs = (r.log || []).slice(-5).reverse().map(function (x) {
      return '<div class="ddz-log-row">' + esc(x && x.text || '') + '</div>';
    }).join('');
    return '<div class="ddz ddz-lobby' + speedCls() + '">' +
      '<section class="ddz-panel ddz-room-card">' +
        '<div class="ddz-room-head">' +
          '<div><span class="ddz-kicker">我的房间</span><b class="ddz-room-code">#' + esc(r.code) + '</b></div>' +
          '<span class="ddz-room-side">' + soundBtnHtml() + musicBtnHtml() + '<span class="ddz-room-count">' + filled + ' / 2 位已就座</span></span>' +
        '</div>' +
        '<div class="ddz-seat me">' +
          '<div class="ddz-seat-top">' + avatarHtml(myName(), myAvatar()) +
            '<div class="ddz-seat-main"><span class="ddz-seat-no">座位 1</span><b>我</b></div>' +
            '<span class="ddz-badge host">房主</span>' +
          '</div>' +
        '</div>' +
        '<div class="ddz-seats">' + seats + '</div>' +
        (!r.game ? '<div class="ddz-rules-row">' +
          '<span class="ddz-rules-tip">房间规则</span>' +
          '<button class="ddz-rule-pill" type="button" data-ddz-rule-base>底分 ×' + ((r.rules && r.rules.base) || 1) + '</button>' +
          '<button class="ddz-rule-pill" type="button" data-ddz-rule-cap>封顶 ' + ((r.rules && r.rules.cap) ? '×' + r.rules.cap : '不限') + '</button>' +
        '</div>' : '') +
        '<div class="ddz-room-actions">' +
          (UI.confirm === 'close'
            ? '<div class="ddz-confirm on-paper"><span>关闭房间？房间里的座位与动态都会清空</span><button class="ddz-op-btn" type="button" data-ddz-confirm-cancel>取消</button><button class="ddz-op-btn danger" type="button" data-ddz-dissolve-confirm>确定关闭</button></div>'
            : '<button class="ddz-btn primary big" type="button" data-ddz-start' + (ready ? '' : ' disabled') + '>' + (ready ? '开始游戏' : '等待两位就座') + '</button>' +
              '<div class="ddz-room-sub">' +
                '<button class="ddz-btn sm ghost" type="button" data-ddz-invite-open>邀请联系人</button>' +
                '<button class="ddz-btn sm ghost danger" type="button" data-ddz-dissolve>关闭房间</button>' +
              '</div>' +
              prefsHtml()) +
        '</div>' +
      '</section>' +
      (logs ? '<section class="ddz-panel ddz-room-log"><span class="ddz-kicker">房间动态</span>' + logs + '</section>' : '') +
      '<section class="ddz-panel">' + statText() + '</section>' +
      '<section class="ddz-panel">' + historyHtml() + '</section>' +
    '</div>' +
    (UI.inviteOpen ? '<div class="ddz-invite-mask" data-ddz-invite-mask role="dialog" aria-modal="true" aria-label="拉入联系人"><div class="ddz-invite-sheet">' + invitePanelHtml(r) + '</div></div>' : '');
  }
  function oppSeatHtml(g, place) {
    const name = playerName(place);
    const role = playerRole(g, place);
    const count = g.hands[place] ? g.hands[place].length : 0;
    const act = g.acts && g.acts[place];
    let actHtml = '';
    if (act) {
      if (act.pass) actHtml = '<span class="ddz-pass">不出</span>';
      else if (act.cards && act.cards.length) actHtml = '<span class="ddz-minis">' + act.cards.map(function (c) { return cardHtml(c, { mini: true }); }).join('') + '</span>';
    }
    const thinking = (g.phase === 'play' || g.phase === 'bid' || g.phase === 'double') && g.turn === place ?
      '<span class="ddz-think">' + (g.phase === 'bid' ? '思考中' : (g.phase === 'double' ? '考虑加倍' : '出牌中')) + '<i></i><i></i><i></i></span>' : '';
    const seatObj = (function () { const r = room(); return r && r.seats[place - 1]; })();
    const ava = seatObj && seatObj.kind === 'contact' ? contactAvatar(seatObj.contactId) : '';
    return '<div class="ddz-opp-card' + ((g.phase !== 'over' && g.turn === place) ? ' turn' : '') + (g.phase === 'play' ? ' ddz-opp-click' : '') + '" data-ddz-seat="' + place + '"' + (g.phase === 'play' ? ' role="button" tabindex="0" aria-label="和 ' + esc(name) + ' 互动" title="点一下跟他互动"' : '') + '>' +
      '<div class="ddz-opp-head">' + avatarHtml(name, ava, 'md') +
        '<div class="ddz-opp-main"><b>' + esc(name) + '</b>' +
          '<small>' + (role ? '<em class="ddz-role ' + (place === g.landlord ? 'lord' : 'farm') + '">' + role + '</em> · ' : '') +
            '<em class="ddz-persona">' + personaOf(place).name + '</em> · ' +
            (g.ming && g.ming[place - 1] ? '<em class="ddz-ming-tag">明牌</em> · ' : '') +
            (count > 0 && count <= 2 ? '<em class="ddz-leftwarn' + (count === 1 ? ' one' : '') + '">' + (count === 1 ? '报单' : '报双') + '</em> · ' : '') +
            '剩 ' + count + ' 张</small></div>' +
      '</div>' +
      '<div class="ddz-opp-act">' + thinking + actHtml + '</div>' +
    '</div>';
  }
  function gameOpsHtml(g) {
    const c = UI.confirm;
    if (c === 'end') {
      return '<div class="ddz-confirm">' +
        '<span>强行结束当前对局？本局不计战绩</span>' +
        '<button class="ddz-op-btn" type="button" data-ddz-confirm-cancel>取消</button>' +
        '<button class="ddz-op-btn danger" type="button" data-ddz-end-game-confirm>确定结束</button>' +
      '</div>';
    }
    if (c === 'close') {
      return '<div class="ddz-confirm">' +
        '<span>关闭房间？当前牌局也会一起结束</span>' +
        '<button class="ddz-op-btn" type="button" data-ddz-confirm-cancel>取消</button>' +
        '<button class="ddz-op-btn danger" type="button" data-ddz-dissolve-confirm>确定关闭</button>' +
      '</div>';
    }
    return '<div class="ddz-game-ops">' +
      (g.phase === 'play' ? '<button class="ddz-op-btn' + (UI.giftOpen ? ' on' : '') + '" type="button" data-ddz-interact>' + (UI.giftOpen ? '收起互动' : '互动') + '</button>' : '') +
      (g.phase === 'play' ? '<button class="ddz-op-btn' + (UI.quickOpen ? ' on' : '') + '" type="button" data-ddz-quick-toggle>' + (UI.quickOpen ? '收起快捷语' : '快捷语') + '</button>' : '') +
      (g.phase === 'over' ? '' : '<button class="ddz-op-btn" type="button" data-ddz-sort>理牌：' + SORT_LABEL[UI.sortMode || 'desc'] + '</button>') +
      (g.phase === 'over' ? '' : '<button class="ddz-op-btn' + (g.auto ? ' on' : '') + '" type="button" data-ddz-auto>' + (g.auto ? '取消托管' : '托管') + '</button>') +
      (g.phase === 'over' ? '' : '<button class="ddz-op-btn" type="button" data-ddz-end-game>结束对局</button>') +
      '<button class="ddz-op-btn danger" type="button" data-ddz-dissolve>关闭房间</button>' +
    '</div>';
  }
  function quickPanelHtml() {
    if (!UI.quickOpen || !room() || !room().game || room().game.phase !== 'play') return '';
    return '<div class="ddz-quick-panel">' +
      '<div class="ddz-quick-head"><b>快捷语</b><span>点一句发出去</span></div>' +
      '<div class="ddz-quick-list">' +
        QUICK_PHRASES.map(function (text, i) {
          return '<button class="ddz-quick-item" type="button" data-ddz-quick="' + i + '">' + esc(text) + '</button>';
        }).join('') +
      '</div>' +
    '</div>';
  }
  function giftPanelHtml() {
    if (!UI.giftOpen) return '';
    const r = room();
    const target = UI.target === 2 ? 2 : 1;
    const t1 = playerName(1), t2 = playerName(2);
    const avaOf = function (place) {
      const seat = r && r.seats ? r.seats[place - 1] : null;
      return seat && seat.kind === 'contact' ? contactAvatar(seat.contactId) : '';
    };
    return '<div class="ddz-gift-panel">' +
      '<div class="ddz-gift-targets">' +
        '<span class="ddz-gift-tip">发给</span>' +
        '<button class="ddz-gift-target' + (target === 1 ? ' on' : '') + '" type="button" data-ddz-target="1">' + avatarHtml(t1, avaOf(1), 'xs') + '<b>' + esc(t1) + '</b></button>' +
        '<button class="ddz-gift-target' + (target === 2 ? ' on' : '') + '" type="button" data-ddz-target="2">' + avatarHtml(t2, avaOf(2), 'xs') + '<b>' + esc(t2) + '</b></button>' +
      '</div>' +
      '<div class="ddz-gift-items">' +
        GIFTS.map(function (g) {
          return '<button class="ddz-gift-item" type="button" data-ddz-gift="' + g.id + '"><span>' + g.emoji + '</span><b>' + g.label + '</b></button>';
        }).join('') +
      '</div>' +
    '</div>';
  }
  function playGiftFx(target, item) {
    const panel = H.panel || document.getElementById('panel');
    const root = UI.root;
    if (!panel || !root || !item) return;
    const targetEl = root.querySelector('.ddz-opp-card[data-ddz-seat="' + target + '"]');
    if (!targetEl) return;
    const pr = panel.getBoundingClientRect();
    const tr = targetEl.getBoundingClientRect();
    const meAva = root.querySelector('.ddz-me-who .ddz-ava');
    const mr = meAva ? meAva.getBoundingClientRect() : null;
    const sx = (mr ? mr.left + mr.width / 2 : pr.left + pr.width / 2) - pr.left;
    const sy = (mr ? mr.top + mr.height / 2 : pr.top + pr.height - 120) - pr.top;
    let tx = tr.left + tr.width / 2 - pr.left;
    let ty = tr.top + Math.min(tr.height / 2, 46) - pr.top;
    const layer = document.createElement('div');
    layer.className = 'ddz-fx-layer';
    const bubbleX = Math.max(82, Math.min(pr.width - 82, tx));
    let reply = item.reply;
    try {
      const seatObj = room() && room().seats ? room().seats[target - 1] : null;
      if (seatObj && seatObj.kind === 'contact') {
        const line = pickContactLine(seatObj.contactId, '', 40);
        if (line) reply = line;
      }
    } catch (e) {}
    const fly = '<span class="ddz-fx-item" style="left:' + sx + 'px;top:' + sy + 'px;--tx:' + (tx - sx) + 'px;--ty:' + (ty - sy) + 'px">' + item.emoji + '</span>';
    const hit = '<span class="ddz-fx-splat" style="left:' + tx + 'px;top:' + ty + 'px">' + item.emoji + '</span>';
    const say = '<span class="ddz-fx-say" style="left:' + bubbleX + 'px;top:' + (ty + 28) + 'px">' + esc(reply) + '</span>';
    layer.innerHTML = fly + hit + say;
    panel.appendChild(layer);
    targetEl.classList.add('ddz-hit');
    sfx(item.sound || 'select');
    if (item.thrown) setTimeout(function () { sfx('splat'); }, 480);
    setTimeout(function () { sfx('reply'); if (!voiceSay(reply)) announce(reply); }, item.thrown ? 860 : 650);
    setTimeout(function () { targetEl.classList.remove('ddz-hit'); }, 720);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 2500);
  }
  function recordContactGift(fromSeat, item) {
    const r = room();
    const g = r && r.game;
    if (!g || !item) return;
    g.log = (g.log || []).slice(-8);
    g.log.push(playerName(fromSeat) + ' ' + (item.giveAct || item.act.replace('{name}', '你')));
    try {
      const seat = r.seats && r.seats[fromSeat - 1];
      if (seat && seat.kind === 'contact') {
        DB.favor = DB.favor || {};
        DB.favor[seat.contactId] = Math.max(-99, Math.min(999, (Number(DB.favor[seat.contactId]) || 0) + 1));
      }
    } catch (e) {}
    save();
    try {
      const logEl = UI.root && UI.root.querySelector('.ddz-game-log');
      if (logEl) logEl.textContent = g.log.slice(-3).join(' · ');
    } catch (e) {}
  }
  function playContactToMeFx(fromSeat, item, opts) {
    opts = opts || {};
    const panel = H.panel || document.getElementById('panel');
    const root = UI.root;
    if (!panel || !root || !item) return;
    const fromEl = root.querySelector('.ddz-opp-card[data-ddz-seat="' + fromSeat + '"]');
    const meEl = root.querySelector('.ddz-me-who .ddz-ava');
    if (!fromEl || !meEl) return;
    const pr = panel.getBoundingClientRect();
    const fr = fromEl.getBoundingClientRect();
    const mr = meEl.getBoundingClientRect();
    const sx = fr.left + fr.width / 2 - pr.left;
    const sy = fr.top + Math.min(fr.height / 2, 46) - pr.top;
    const tx = mr.left + mr.width / 2 - pr.left;
    const ty = mr.top + mr.height / 2 - pr.top;
    const sayText = opts.say || item.give || item.reply || '';
    const layer = document.createElement('div');
    layer.className = 'ddz-fx-layer';
    layer.innerHTML =
      '<span class="ddz-fx-item" style="left:' + sx + 'px;top:' + sy + 'px;--tx:' + (tx - sx) + 'px;--ty:' + (ty - sy) + 'px">' + item.emoji + '</span>' +
      '<span class="ddz-fx-splat" style="left:' + tx + 'px;top:' + ty + 'px">' + item.emoji + '</span>' +
      '<span class="ddz-fx-say" style="left:' + Math.max(82, Math.min(pr.width - 82, tx)) + 'px;top:' + Math.max(64, ty - 58) + 'px">' + esc(sayText) + '</span>';
    panel.appendChild(layer);
    const meWho = root.querySelector('.ddz-me-who');
    if (meWho && opts.shake) {
      meWho.classList.add('ddz-hit');
      setTimeout(function () { meWho.classList.remove('ddz-hit'); }, 720);
    }
    if (opts.thrown) {
      sfx(opts.sound || 'return');
      announce(sayText);
      setTimeout(function () { sfx('splat'); }, 480);
    } else {
      sfx(opts.sound || item.sound || 'select');
      setTimeout(function () { sfx('reply'); if (!voiceSay(sayText)) announce(sayText); }, 650);
    }
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 2500);
  }
  function playReturnGiftFx(fromSeat, item) {
    if (!isContactSeat(fromSeat)) return;
    const g = room() && room().game;
    if (g) {
      g.log = (g.log || []).slice(-8);
      g.log.push(playerName(fromSeat) + ' 回丢了一个' + item.label.replace('丢', ''));
      save();
    }
    playContactToMeFx(fromSeat, item, { say: '还你一个！', sound: 'return', shake: true, thrown: true });
  }
  function displayHandSort(cards) {
    const arr = (cards || []).slice();
    const mode = UI.sortMode || 'desc';
    if (mode === 'asc') arr.sort(function (a, b) { return a.r - b.r || a.s - b.s; });
    else if (mode === 'suit') {
      arr.sort(function (a, b) {
        const sa = a.r >= 16 ? 4 : (a.s || 0);
        const sb = b.r >= 16 ? 4 : (b.s || 0);
        if (sa !== sb) return sa - sb;
        return b.r - a.r;
      });
    } else arr.sort(function (a, b) { return b.r - a.r || a.s - b.s; });
    return arr;
  }
  function renderGame(r) {
    const g = r.game;
    const hand = displayHandSort(g.hands[0] || []);
    const sel = {};
    hand.forEach(function (c) { if (UI.sel && UI.sel[c.id]) sel[c.id] = 1; });
    UI.sel = sel;
    const bottomHtml = g.landlord != null ?
      g.bottom.map(function (c) { return cardHtml(c, { mini: true }); }).join('') :
      '<span class="ddz-back"></span><span class="ddz-back"></span><span class="ddz-back"></span>';
    const selectedCards = hand.filter(function (c) { return sel[c.id]; });
    const selCombo = selectedCards.length ? analyze(selectedCards) : null;
    let actions = '';
    if (g.phase === 'bid') {
      if (g.turn === 0 && g.auto) {
        actions = '<div class="ddz-wait"><span class="ddz-think">托管中，AI 正在叫地主<i></i><i></i><i></i></span></div>';
      } else if (g.turn === 0) {
        const rob = g.bidCaller != null;
        actions = '<div class="ddz-bid-hint">' + (rob ? '要抢地主吗？' : '要叫地主吗？') + '</div>' +
          '<button class="ddz-btn primary" type="button" data-ddz-bid="no">' + (rob ? '不抢' : '不叫') + '</button>' +
          '<button class="ddz-btn primary gold" type="button" data-ddz-bid="yes">' + (rob ? '抢地主' : '叫地主') + '</button>';
      } else {
        actions = '<div class="ddz-wait"><span class="ddz-think">' + esc(playerName(g.turn)) + (g.bidCaller != null ? ' 考虑抢地主' : ' 思考中') + '<i></i><i></i><i></i></span></div>';
      }
    } else if (g.phase === 'double') {
      if (g.turn === 0 && g.auto) {
        actions = '<div class="ddz-wait"><span class="ddz-think">托管中，AI 正在加倍<i></i><i></i><i></i></span></div>';
      } else if (g.turn === 0) {
        const canMing = g.landlord === 0 && !(g.ming && g.ming[0]);
        actions = '<div class="ddz-bid-hint">要加倍吗？当前倍数 ×' + (g.mult || 1) +
          (g.ming && g.ming[0] ? ' · 已明牌' : '') + '</div>' +
          '<button class="ddz-btn primary" type="button" data-ddz-double="no">不加倍</button>' +
          '<button class="ddz-btn primary gold" type="button" data-ddz-double="yes">加倍</button>' +
          '<button class="ddz-btn primary gold" type="button" data-ddz-double="super">超级加倍</button>' +
          (canMing ? '<button class="ddz-btn" type="button" data-ddz-ming>明牌 ×2</button>' : '');
      } else {
        actions = '<div class="ddz-wait"><span class="ddz-think">' + esc(playerName(g.turn)) + ' 考虑加倍<i></i><i></i><i></i></span></div>';
      }
    } else if (g.phase === 'play') {
      if (g.turn === 0 && g.auto) {
        actions = '<div class="ddz-wait"><span class="ddz-think">托管中，AI 正在出牌<i></i><i></i><i></i></span></div>';
      } else if (g.turn === 0) {
        const canPass = !!(g.last && g.last.seat !== 0);
        const canBeat = canPass && legalMoves(g.hands[0] || [], g).length > 0;
        if (canPass && !canBeat) {
          actions = '<button class="ddz-btn primary gold" type="button" data-ddz-pass>要不起</button>' +
            '<button class="ddz-btn" type="button" data-ddz-hint disabled>提示</button>' +
            '<button class="ddz-btn primary" type="button" data-ddz-play disabled>出牌</button>';
        } else {
          actions = '<button class="ddz-btn" type="button" data-ddz-pass' + (canPass ? '' : ' disabled') + '>不出</button>' +
            '<button class="ddz-btn" type="button" data-ddz-hint>提示</button>' +
            '<button class="ddz-btn primary" type="button" data-ddz-play>出牌</button>';
        }
      } else {
        actions = '<div class="ddz-wait"><span class="ddz-think">' + esc(playerName(g.turn)) + ' 思考中<i></i><i></i><i></i></span></div>';
      }
    } else if (g.phase === 'over') {
      const win = typeof g.userWin === 'boolean' ? g.userWin : (g.winner === 0 || (g.landlord !== 0 && g.winner !== g.landlord));
      const wname = g.winner != null ? playerName(g.winner) : '';
      const wrole = g.winner != null ? playerRole(g, g.winner) : '';
      const delta = Number(g.delta) || 0;
      const beansNow = g.beans ? g.beans : (load().stats.beans == null ? 1000 : load().stats.beans);
      const remainRows = [1, 2, 0].map(function (place) {
        const left = g.hands && g.hands[place] ? g.hands[place].length : 0;
        if (!left) return '';
        const cards = displayHandSort(g.hands[place] || []);
        return '<div class="ddz-result-remain-row"><b>' + esc(playerName(place)) + '（' + esc(playerRole(g, place)) + '）剩 ' + left + ' 张</b>' +
          '<div class="ddz-result-remain-cards">' + cards.map(function (c) { return cardHtml(c, { mini: true }); }).join('') + '</div></div>';
      }).join('');
      const baseScore = [1, 2, 3].indexOf(Number(g.base)) >= 0 ? Number(g.base) : 1;
      const capScore = [0, 8, 16, 32, 64].indexOf(Number(g.cap)) >= 0 ? Number(g.cap) : 0;
      actions = '<div class="ddz-result ' + (win ? 'win' : 'lose') + '" role="dialog" aria-label="本局结果">' +
        '<b>' + (win ? '这一局你赢了' : '这一局你输了') + '</b>' +
        '<span>' + esc(wname) + '（' + esc(wrole) + '）先出完 · 倍数 ×' + g.mult +
          (g.spring ? ' · ' + esc(g.spring) : '') +
          (baseScore > 1 ? ' · 底分 ×' + baseScore : '') +
          (capScore ? ' · 封顶 ×' + capScore : '') + '</span>' +
        '<span class="ddz-result-beans">欢乐豆 ' + (delta > 0 ? '+' : '') + delta + ' · 现有 ' + beansNow + ' 豆</span>' +
        (remainRows ? '<details class="ddz-result-remain"><summary>看剩余手牌</summary>' + remainRows + '</details>' : '') +
        (g.afterLine ? '<span class="ddz-result-say">“' + esc(g.afterLine) + '”</span>' : '') +
        '<div class="ddz-result-actions">' +
          '<button class="ddz-btn primary" type="button" data-ddz-again>再来一局</button>' +
          '<button class="ddz-btn" type="button" data-ddz-copy>复制战报</button>' +
          '<button class="ddz-btn" type="button" data-ddz-send-chat>发到聊天</button>' +
          '<button class="ddz-btn" type="button" data-ddz-back-room>回房间</button>' +
        '</div>' +
      '</div>';
    }
    const selectedLabel = selCombo ? '<span class="ddz-sel-label">' + esc(selCombo.label) + '</span>' : '';
    const rows = [];
    if (hand.length > 10) {
      const mid = Math.ceil(hand.length / 2);
      rows.push(hand.slice(0, mid));
      rows.push(hand.slice(mid));
    } else if (hand.length) {
      rows.push(hand);
    }
    let cardIdx = 0;
    const handHtml = rows.length ? rows.map(function (row) {
      return '<div class="ddz-hand-row">' + row.map(function (c) {
        const html = cardHtml(c, { btn: true, selected: !!sel[c.id] });
        cardIdx++;
        const extra = (UI.dealAnim ? ' ddz-deal' : '') + ' ddz-hand-card';
        return html.replace('class="ddz-card', 'style="--i:' + cardIdx + '" class="ddz-card' + extra);
      }).join('') + '</div>';
    }).join('') : '<span class="ddz-empty-hand">手牌出完了</span>';
    const waiting = (g.phase === 'bid' || g.phase === 'double' || g.phase === 'play') && g.turn !== 0;
    const moveKey = g.last ? (g.last.seat + ':' + g.last.cards.map(function (c) { return c.id; }).join(',') + ':' + g.last.combo.type) : '';
    const freshLast = !!moveKey && moveKey !== UI.lastMoveKey;
    UI.lastMoveKey = moveKey;
    const bombLast = freshLast && g.last && (g.last.combo.type === 'bomb' || g.last.combo.type === 'rocket');
    const lastHtml = g.last ? '<div class="ddz-last' + (freshLast ? ' fresh' : '') + (bombLast ? ' boom' : '') + '">' +
      '<span class="ddz-last-k">上一手 · ' + esc(playerName(g.last.seat)) + ' · ' + esc(g.last.combo.label) + '</span>' +
      '<div class="ddz-last-cards">' + g.last.cards.map(function (c) { return cardHtml(c, { mini: true }); }).join('') + '</div>' +
      '</div>' : '';
    const turnBar = userDecision(g) ?
      '<div class="ddz-turnline live" aria-hidden="true"><i></i><span class="ddz-turn-sec">' + turnSecOf(g) + 's</span></div>' : '';
    const autoBadge = g.auto ? ' <em class="ddz-auto-tag">托管中</em>' : '';
    const mingBadge = (g.ming && g.ming[0]) ? ' <em class="ddz-ming-tag">明牌</em>' : '';
    return '<div class="ddz ddz-game' + (waiting ? ' waiting' : '') + (bombLast ? ' bomb-fx' : '') + speedCls() + '">' +
      '<div class="ddz-game-top">' +
        '<span class="ddz-roomcode">房间 #' + esc(r.code) + ' · 难度 ' + esc(({ easy: '简单', normal: '普通', hard: '困难' }[aiLevel()] || '简单')) + ' · 速度 ' + esc(SPEEDS[load().speed || 'slow'] ? SPEEDS[load().speed || 'slow'].label : '慢') + '</span>' +
        '<span class="ddz-game-right"><button class="ddz-op-btn ddz-speed-btn" type="button" data-ddz-speed-cycle aria-label="切换游戏速度，当前' + esc(SPEEDS[load().speed] ? SPEEDS[load().speed].label : '慢') + '" title="游戏速度：' + esc(SPEEDS[load().speed] ? SPEEDS[load().speed].label : '慢') + '（点击切换慢 / 正常 / 快）">速度·<span data-ddz-speed-label>' + esc(SPEEDS[load().speed] ? SPEEDS[load().speed].label : '慢') + '</span></button>' +
          '<button class="ddz-op-btn ddz-counter-btn' + (UI.counterOpen ? ' on' : '') + '" type="button" data-ddz-counter>记牌</button><span class="ddz-mult">倍数 ×' + (g.mult || 1) + '</span>' + musicBtnHtml() + soundBtnHtml() + '</span>' +
      '</div>' +
      (RAND.randomHtml ? '<div class="yrand-bar">' + RAND.randomHtml(ensureRand(g)) + '</div>' : '') +
      gameOpsHtml(g) +
      giftPanelHtml() +
      quickPanelHtml() +
      counterHtml(g) +
      '<div class="ddz-table">' +
        '<div class="ddz-opps">' + oppSeatHtml(g, 1) + oppSeatHtml(g, 2) + '</div>' +
        '<div class="ddz-center">' +
          '<div class="ddz-bottom"><span>底牌</span><div class="ddz-bottom-cards">' + bottomHtml + '</div></div>' +
          lastHtml +
          '<div class="ddz-note" role="status" aria-live="polite">' + esc(g.note || '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ddz-me">' +
        '<div class="ddz-me-head">' +
          '<span class="ddz-me-who">' + avatarHtml(myName(), myAvatar(), 'md') +
            '<span class="ddz-me-name">我' + (g.landlord != null ? ' <em class="ddz-role ' + (g.landlord === 0 ? 'lord' : 'farm') + '">' + playerRole(g, 0) + '</em>' : '') + mingBadge + autoBadge + '</span>' +
          '</span>' +
          '<b class="ddz-me-count"><span class="ddz-me-left">' + (hand.length > 0 && hand.length <= 2 ? '<em class="ddz-leftwarn' + (hand.length === 1 ? ' one' : '') + '">' + (hand.length === 1 ? '报单' : '报双') + '</em> ' : '') + '剩 ' + hand.length + ' 张</span><span class="ddz-sel-label"' + (selCombo ? '' : ' hidden') + '>' + (selCombo ? esc(selCombo.label) : '') + '</span></b></div>' +
        '<div class="ddz-hand">' + handHtml + '</div>' +
      '</div>' +
      turnBar +
      '<div class="ddz-actions' + (g.phase === 'over' ? ' over' : '') + '">' + actions + '</div>' +
      '<div class="ddz-game-log">' + (g.log || []).slice(-3).join(' · ') + '</div>' +
    '</div>';
  }
  function captureFocus() {
    const el = document.activeElement;
    if (!el || !UI.root || !UI.root.contains(el)) return null;
    if (el.id) return { id: el.id };
    const attrs = [];
    try {
      const names = el.getAttributeNames ? el.getAttributeNames() : [];
      names.forEach(function (n) { if (n.indexOf('data-ddz-') === 0) attrs.push([n, el.getAttribute(n)]); });
    } catch (e) {}
    return attrs.length ? { attrs: attrs } : null;
  }
  function restoreFocus(info) {
    if (!info || !UI.root) return;
    let el = null;
    if (info.id) {
      el = UI.root.querySelector('#' + info.id);
    } else if (info.attrs && info.attrs.length) {
      const sel = info.attrs.map(function (a) { return '[' + a[0] + ']'; }).join('');
      const cands = UI.root.querySelectorAll(sel);
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (info.attrs.every(function (a) { return c.getAttribute(a[0]) === a[1]; })) { el = c; break; }
      }
    }
    if (el && !el.disabled && typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    }
  }
  function renderRoot() {
    load();
    if (!UI.root || !isActive()) return;
    if (tickInvites()) save();
    const panelEl = H.panel || document.getElementById('panel');
    if (panelEl && panelEl.style && panelEl.style.setProperty) {
      const spd = SPEEDS[DB && SPEEDS[DB.speed] ? DB.speed : 'slow'] || SPEEDS.slow;
      panelEl.style.setProperty('--gspd', String(spd.mul));
    }
    const focusInfo = captureFocus();
    const r = DB.room;
    const oldLobby = UI.root.querySelector('.ddz-lobby');
    const oldGame = UI.root.querySelector('.ddz-game');
    const oldMoves = UI.root.querySelector('.ddz-hist-moves');
    const stL = oldLobby ? oldLobby.scrollTop : 0;
    const stG = oldGame ? oldGame.scrollTop : 0;
    const stM = oldMoves ? oldMoves.scrollTop : 0;
    UI.root.innerHTML = (r && r.game) ? renderGame(r) : renderLobby();
    if (oldLobby) { const nl = UI.root.querySelector('.ddz-lobby'); if (nl) nl.scrollTop = stL; }
    if (oldGame) { const ng = UI.root.querySelector('.ddz-game'); if (ng) ng.scrollTop = stG; }
    if (oldMoves) { const nm = UI.root.querySelector('.ddz-hist-moves'); if (nm) nm.scrollTop = stM; }
    restoreFocus(focusInfo);
    if (UI.dealAnim) {
      clearTimeout(UI.dealTimer);
      UI.dealTimer = setTimeout(function () { UI.dealAnim = false; }, Math.round(900 * (DB.speed === 'fast' ? 0.55 : (DB.speed === 'slow' ? 1.7 : 1))));
    }
    schedule();
    paintPage();
  }

  /* ---------------- 点击事件 ---------------- */
  function updateSelectionUI() {
    const r = load().room;
    const g = r && r.game;
    const root = UI.root;
    if (!g || !root) return;
    const hand = g.hands[0] || [];
    root.querySelectorAll('.ddz-hand [data-ddz-card]').forEach(function (node) {
      const on = !!(UI.sel && UI.sel[node.dataset.ddzCard]);
      node.classList.toggle('sel', on);
      node.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const cards = hand.filter(function (c) { return UI.sel && UI.sel[c.id]; });
    const cb = cards.length ? analyze(cards) : null;
    const label = root.querySelector('.ddz-sel-label');
    if (label) { label.textContent = cb ? cb.label : ''; label.hidden = !cb; }
  }
  function onRootPointerDown(e) {
    const card = e.target && e.target.closest ? e.target.closest('.ddz-hand [data-ddz-card]') : null;
    if (!card || !UI.root) return;
    const r = load().room;
    const g = r && r.game;
    if (!g || g.phase !== 'play' || g.turn !== 0 || g.auto) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const hand = UI.root.querySelector('.ddz-hand');
    if (!hand) return;
    const startId = card.dataset.ddzCard;
    const targetState = !(UI.sel && UI.sel[startId]);
    let moved = false;
    const touched = {};
    const apply = function (id, el) {
      if (!id) return;
      touched[id] = 1;
      if (!UI.sel) UI.sel = {};
      if (targetState) UI.sel[id] = 1; else delete UI.sel[id];
      const node = el || hand.querySelector('[data-ddz-card="' + id + '"]');
      if (node) {
        node.classList.toggle('sel', targetState);
        node.setAttribute('aria-pressed', targetState ? 'true' : 'false');
      }
    };
    try { hand.setPointerCapture(e.pointerId); } catch (err) {}
    const onMove = function (ev) {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved) {
        moved = true;
        apply(startId, card);
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const c = el && el.closest ? el.closest('.ddz-hand [data-ddz-card]') : null;
      if (c) apply(c.dataset.ddzCard, c);
    };
    const done = function (ev) {
      if (ev && ev.pointerId !== e.pointerId) return;
      hand.removeEventListener('pointermove', onMove);
      hand.removeEventListener('pointerup', done);
      hand.removeEventListener('pointercancel', done);
      try { hand.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) {
        UI.suppressClick = true;
        setTimeout(function () { UI.suppressClick = false; }, 30);
        UI.lastCardTap = null;
        updateSelectionUI();
      }
    };
    hand.addEventListener('pointermove', onMove);
    hand.addEventListener('pointerup', done);
    hand.addEventListener('pointercancel', done);
  }
  function onRootClick(e) {
    ac();
    if (UI.readonly) {
      tryLock(function (ok) {
        if (ok) { toast('已接管牌局'); if (isActive()) renderRoot(); }
        else toast('另一个窗口正在操作斗地主');
      });
      return;
    }
    if (UI.lockHeld) syncMusic();
    if (UI.suppressClick) { UI.suppressClick = false; return; }
    const maskEl = e.target && e.target.closest ? e.target.closest('[data-ddz-invite-mask]') : null;
    if (maskEl && e.target === maskEl) {
      UI.inviteOpen = false;
      UI.inviteSel = {};
      renderRoot();
      return;
    }
    const oppEl = e.target && e.target.closest ? e.target.closest('.ddz-opp-card[data-ddz-seat]') : null;
    if (oppEl && UI.root && UI.root.contains(oppEl)) {
      const r0 = load().room;
      const g0 = r0 && r0.game;
      if (g0 && g0.phase === 'play') {
        UI.giftOpen = true;
        UI.target = Number(oppEl.dataset.ddzSeat) === 2 ? 2 : 1;
        UI.confirm = '';
        renderRoot();
        try {
          const gp = UI.root.querySelector('.ddz-gift-panel');
          if (gp && gp.scrollIntoView) gp.scrollIntoView({ block: 'nearest' });
        } catch (err) {}
      }
      return;
    }
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || !UI.root || !UI.root.contains(btn)) return;
    const ds = btn.dataset || {};
    if (ds.ddzSound != null) {
      DB.sound = DB.sound === false;
      save();
      refreshMusic();
      if (DB.sound !== false) sfx('select');
      toast(DB.sound !== false ? '斗地主音效已开' : '斗地主音效已关');
      renderRoot();
      return;
    }
    if (ds.ddzResetPrefs != null) {
      DB.level = 'easy';
      if (GP) GP.setSpeed('slow');
      DB.speed = 'slow';
      save();
      toast('已恢复默认：挑战难度简单 · 速度慢');
      sfx('select');
      renderRoot();
      return;
    }
    if (ds.ddzDiffOpt != null) {
      const next = ['easy', 'normal', 'hard'].indexOf(ds.ddzDiffOpt) >= 0 ? ds.ddzDiffOpt : 'easy';
      if (DB.level !== next) {
        DB.level = next;
        save();
        toast('挑战难度：' + ({ easy: '简单', normal: '普通', hard: '困难' }[DB.level]));
        sfx('select');
        renderRoot();
      }
      return;
    }
    if (ds.ddzSpeedOpt != null) {
      const next = ['fast', 'normal', 'slow'].indexOf(ds.ddzSpeedOpt) >= 0 ? ds.ddzSpeedOpt : 'slow';
      if (DB.speed !== next) {
        if (GP) GP.setSpeed(next);
        DB.speed = next;
        save();
        toast('游戏速度：' + ({ fast: '快', normal: '正常', slow: '慢' }[DB.speed]));
        sfx('select');
        refreshSpeedUi();
      }
      return;
    }
    if (ds.ddzSpeedCycle != null) {
      const order = ['slow', 'normal', 'fast'];
      const cur = SPEEDS[DB.speed] ? DB.speed : 'slow';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      if (GP) GP.setSpeed(next);
      DB.speed = next;
      save();
      toast('游戏速度：' + ({ fast: '快', normal: '正常', slow: '慢' }[DB.speed]));
      sfx('select');
      refreshSpeedUi();
      return;
    }
    if (ds.ddzSpeed != null) {
      const order = ['fast', 'normal', 'slow'];
      const cur = load().speed || 'slow';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      if (GP) GP.setSpeed(next);
      DB.speed = next;
      save();
      toast('游戏速度：' + ({ fast: '快', normal: '正常', slow: '慢' }[DB.speed]));
      refreshSpeedUi();
      return;
    }
    if (ds.ddzVol != null) {
      const levels = [40, 70, 100];
      const cur = load().vol == null ? 70 : Number(load().vol) || 0;
      const idx = levels.indexOf(cur);
      DB.vol = levels[(idx + 1) % levels.length];
      save();
      refreshMusic();
      toast('斗地主音量：' + DB.vol + '%');
      sfx('bid');
      renderRoot();
      return;
    }
    if (ds.ddzLevel != null) {
      const order = ['easy', 'normal', 'hard'];
      const cur = load().level || 'easy';
      DB.level = order[(order.indexOf(cur) + 1) % order.length];
      save();
      toast('AI 难度：' + ({ easy: '简单', normal: '普通', hard: '困难' }[DB.level]));
      renderRoot();
      return;
    }
    if (ds.ddzAuto != null) {
      const r0 = load().room;
      const g0 = r0 && r0.game;
      if (!g0) return;
      g0.auto = !g0.auto;
      UI.sel = {};
      UI.hintIdx = undefined;
      save();
      toast(g0.auto ? '已开启托管，AI 会替你出牌' : '已取消托管');
      renderRoot();
      return;
    }
    if (ds.ddzCounter != null) {
      UI.counterOpen = !UI.counterOpen;
      renderRoot();
      return;
    }
    if (ds.ddzConfirmCancel != null) {
      UI.confirm = '';
      renderRoot();
      return;
    }
    if (ds.ddzInteract != null) {
      UI.giftOpen = !UI.giftOpen;
      UI.quickOpen = false;
      UI.confirm = '';
      renderRoot();
      return;
    }
    if (ds.ddzQuickToggle != null) {
      UI.quickOpen = !UI.quickOpen;
      UI.giftOpen = false;
      UI.confirm = '';
      renderRoot();
      return;
    }
    if (ds.ddzQuick != null) {
      playQuickPhrase(Number(ds.ddzQuick));
      return;
    }
    if (ds.ddzSort != null) {
      const i = SORT_MODES.indexOf(UI.sortMode || 'desc');
      UI.sortMode = SORT_MODES[(i + 1) % SORT_MODES.length];
      sfx('select');
      toast('理牌：' + SORT_LABEL[UI.sortMode]);
      renderRoot();
      return;
    }
    if (ds.ddzMing != null) {
      userMing();
      renderRoot();
      return;
    }
    if (ds.ddzTarget != null) {
      UI.target = Number(ds.ddzTarget) === 2 ? 2 : 1;
      renderRoot();
      return;
    }
    if (ds.ddzHist != null) {
      const idx = Number(ds.ddzHist);
      UI.histIdx = UI.histIdx === idx ? -1 : idx;
      if (UI.histIdx === idx) UI.histStep = 0;
      renderRoot();
      return;
    }
    if (ds.ddzHistPrev != null || ds.ddzHistNext != null) {
      const idx = Number(ds.ddzHistPrev != null ? ds.ddzHistPrev : ds.ddzHistNext);
      const h = (load().history || [])[idx];
      if (h) {
        const max = Math.max(0, (h.moves || []).length - 1);
        const cur = Number(UI.histStep) || 0;
        UI.histStep = ds.ddzHistPrev != null ? Math.max(0, cur - 1) : Math.min(max, cur + 1);
      }
      renderRoot();
      return;
    }
    if (ds.ddzMusic != null || ds.ddzMusicToggle != null) {
      DB.music = !DB.music;
      save();
      syncMusic();
      toast(DB.music ? '背景音乐已开' : '背景音乐已关');
      renderRoot();
      return;
    }
    if (ds.ddzAutochat != null) {
      DB.autoChat = !DB.autoChat;
      save();
      toast(DB.autoChat ? '赛后会发到联系人的聊天' : '已关闭赛后自动发聊天');
      renderRoot();
      return;
    }
    if (ds.ddzSendChat != null) {
      const r0 = load().room;
      const g0 = r0 && r0.game;
      if (!r0 || !g0) return;
      let cid = '';
      if (r0.seats) r0.seats.forEach(function (seat) { if (!cid && seat && seat.kind === 'contact') cid = seat.contactId; });
      if (!cid) { toast('房间里没有联系人，发不了聊天'); return; }
      const line = g0.afterLine || '刚才那局斗地主，差点就被你赢了。';
      const ok = pushLineToChat(cid, line);
      toast(ok ? '已发到和' + contactName(cid) + '的聊天' : '发送失败，稍后再试');
      return;
    }
    if (ds.ddzCopy != null) {
      const r0 = load().room;
      const g0 = r0 && r0.game;
      if (g0) {
        const role = playerRole(g0, 0) || '玩家';
        const delta = Number(g0.delta) || 0;
        const text = '斗地主战报 · 房间 #' + r0.code + ' · 我是' + role +
          ' · 倍数 ×' + g0.mult + (g0.spring ? ' · ' + g0.spring : '') +
          ' · ' + (g0.userWin ? '胜' : '负') + ' · 欢乐豆 ' + (delta > 0 ? '+' : '') + delta +
          '（现有 ' + (g0.beans || 0) + ' 豆）';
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
      return;
    }
    if (ds.ddzGift) {
      if (Date.now() - (UI.giftLastAt || 0) < 650) { toast('慢一点，互动太快了'); return; }
      UI.giftLastAt = Date.now();
      const r0 = load().room;
      const g0 = r0 && r0.game;
      const item = GIFTS.filter(function (x) { return x.id === ds.ddzGift; })[0];
      const target = UI.target === 2 ? 2 : 1;
      if (!g0 || !item) return;
      const name = playerName(target);
      g0.log = (g0.log || []).slice(-8);
      g0.log.push(item.act.replace('{name}', name));
      try {
        const rSeats = r0 && r0.seats;
        const seatT = rSeats && rSeats[target - 1];
        if (seatT && seatT.kind === 'contact') {
          const deltaF = (item.id === 'flower' || item.id === 'cappuccino' || item.id === 'tea') ? 1 : (item.thrown ? -1 : 0);
          if (deltaF) {
            DB.favor = DB.favor || {};
            DB.favor[seatT.contactId] = Math.max(-99, Math.min(999, (Number(DB.favor[seatT.contactId]) || 0) + deltaF));
          }
        }
      } catch (e) {}
      save();
      UI.giftOpen = false;
      renderRoot();
      playGiftFx(target, item);
      if (item.thrown && target && isContactSeat(target) && Math.random() < 0.45) {
        setTimeout(function () {
          if (!isActive()) return;
          const rr = room();
          if (!rr || !rr.game) return;
          playReturnGiftFx(target, item);
        }, 1500);
      }
      return;
    }
    if (ds.ddzEndGame != null) {
      const r0 = load().room;
      const g0 = r0 && r0.game;
      if (g0 && g0.phase !== 'over') {
        UI.confirm = 'end';
        renderRoot();
        return;
      }
      if (r0) {
        r0.game = null;
        pushRoomLog(r0, '本局已结束。');
        save();
      }
      UI.confirm = '';
      UI.sel = {};
      UI.hintIdx = undefined;
      renderRoot();
      toast('已结束本局');
      return;
    }
    if (ds.ddzEndGameConfirm != null) {
      const r0 = load().room;
      if (r0) {
        r0.game = null;
        pushRoomLog(r0, '本局被强行结束，未计战绩。');
        save();
      }
      UI.confirm = '';
      UI.sel = {};
      UI.hintIdx = undefined;
      renderRoot();
      toast('已强行结束本局');
      return;
    }
    if (ds.ddzDissolveConfirm != null) {
      dissolveRoom();
      UI.confirm = '';
      UI.inviteOpen = false;
      UI.inviteSel = {};
      UI.sel = {};
      UI.hintIdx = undefined;
      renderRoot();
      toast('房间已关闭');
      return;
    }
    if (ds.ddzDaily != null) {
      startDailyMode();
      renderRoot();
      return;
    }
    if (ds.ddzChallenge != null) {
      startChallengeMode();
      renderRoot();
      return;
    }
    if (ds.ddzCreate != null) {
      createRoom();
      sfx('open');
      UI.inviteOpen = false;
      UI.inviteSel = {};
      renderRoot();
      return;
    }
    if (ds.ddzDissolve != null) {
      UI.confirm = 'close';
      renderRoot();
      return;
    }
    if (ds.ddzInviteOpen != null) { UI.inviteOpen = true; UI.inviteSel = {}; renderRoot(); return; }
    if (ds.ddzInviteClose != null) { UI.inviteOpen = false; UI.inviteSel = {}; renderRoot(); return; }
    if (ds.ddzInviteAll != null) {
      const r = room();
      const list = contactList();
      const sel = UI.inviteSel || (UI.inviteSel = {});
      const avail = list.filter(function (c) {
        for (let i = 0; i < 2; i++) {
          const s = r && r.seats && r.seats[i];
          if (s && s.kind === 'contact' && s.contactId === c.id && (s.state === 'pending' || s.state === 'accepted')) return false;
        }
        return true;
      }).map(function (c) { return c.id; });
      const allOn = avail.length && avail.every(function (id) { return !!sel[id]; });
      if (allOn) avail.forEach(function (id) { delete sel[id]; });
      else avail.forEach(function (id) { sel[id] = 1; });
      renderRoot();
      return;
    }
    if (ds.ddzInviteToggle) {
      const id = ds.ddzInviteToggle;
      const sel = UI.inviteSel || (UI.inviteSel = {});
      if (sel[id]) delete sel[id]; else sel[id] = 1;
      renderRoot();
      return;
    }
    if (ds.ddzInviteSelected != null) {
      inviteContacts(Object.keys(UI.inviteSel || {}));
      UI.inviteSel = {};
      renderRoot();
      return;
    }
    if (ds.ddzInvite) { inviteContact(ds.ddzInvite); renderRoot(); return; }
    if (ds.ddzReinvite != null) { reinviteSeat(Number(ds.ddzReinvite)); renderRoot(); return; }
    if (ds.ddzAi != null) { addAiSeat(); renderRoot(); return; }
    if (ds.ddzKick != null) { kickSeat(Number(ds.ddzKick)); renderRoot(); return; }
    if (ds.ddzStart != null) {
      if (startDeal()) { UI.sel = {}; UI.hintIdx = undefined; UI.inviteOpen = false; }
      renderRoot();
      return;
    }
    if (ds.ddzRuleBase != null || ds.ddzRuleCap != null) {
      const r0 = room();
      if (!r0 || r0.game) return;
      r0.rules = normRules(r0.rules);
      if (ds.ddzRuleBase != null) {
        const vals = [1, 2, 3];
        r0.rules.base = vals[(vals.indexOf(r0.rules.base) + 1) % vals.length];
        toast('房间底分：×' + r0.rules.base);
      } else {
        const caps = [0, 8, 16, 32, 64];
        r0.rules.cap = caps[(caps.indexOf(r0.rules.cap) + 1) % caps.length];
        toast('封顶倍数：' + (r0.rules.cap ? '×' + r0.rules.cap : '不限'));
      }
      sfx('select');
      save();
      renderRoot();
      return;
    }
    if (ds.ddzBid) {
      userBid(ds.ddzBid === 'yes');
      UI.sel = {};
      renderRoot();
      return;
    }
    if (ds.ddzDouble) {
      userDouble(ds.ddzDouble);
      UI.sel = {};
      renderRoot();
      return;
    }
    if (ds.ddzCard) {
      const r = load().room;
      const g = r && r.game;
      if (!g || g.auto || g.phase !== 'play' || g.turn !== 0) return;
      const hand = g.hands[0] || [];
      if (!hand.some(function (c) { return c.id === ds.ddzCard; })) return;
      const selectedNow = !!(UI.sel && UI.sel[ds.ddzCard]);
      if (!UI.sel) UI.sel = {};
      if (selectedNow) delete UI.sel[ds.ddzCard];
      else { UI.sel[ds.ddzCard] = 1; sfx('select'); }
      UI.hintIdx = undefined;
      updateSelectionUI();
      return;
    }
    if (ds.ddzPlay != null) { userPlay(); renderRoot(); return; }
    if (ds.ddzPass != null) { userPass(); renderRoot(); return; }
    if (ds.ddzHint != null) { userHint(); updateSelectionUI(); return; }
    if (ds.ddzAgain != null) {
      UI.sel = {};
      UI.hintIdx = undefined;
      startDeal();
      renderRoot();
      return;
    }
    if (ds.ddzBackRoom != null) {
      const r = load().room;
      if (r) { r.game = null; save(); }
      UI.sel = {};
      UI.hintIdx = undefined;
      renderRoot();
      return;
    }
  }

  /* ---------------- 桌面第三页：卡片信息 ---------------- */
  function pageEl(id) { return document.getElementById(id); }
  function paintPage() {
    const card = pageEl('p3-ddz');
    if (!card) return;
    const d = load();
    const st = d.stats;
    const r = d.room;
    const statsEl = pageEl('p3-ddz-stats');
    if (statsEl) statsEl.textContent = st.games ? (st.wins + ' 胜 · ' + st.losses + ' 负') : '还没打过';
    const roomEl = pageEl('p3-ddz-room');
    const footEl = pageEl('p3-ddz-foot');
    card.classList.toggle('has-room', !!r);
    card.classList.toggle('playing', !!(r && r.game));
    if (!r) {
      if (roomEl) roomEl.textContent = '还没有开房间';
      if (footEl) footEl.textContent = '点一下开房间';
    } else if (r.game) {
      const g = r.game;
      const label = g.phase === 'over' ? '上一局已结算' : (g.phase === 'bid' ? '正在叫地主' : (g.phase === 'double' ? '正在加倍' : '牌局进行中'));
      if (roomEl) roomEl.textContent = '房间 #' + r.code + ' · ' + label;
      if (footEl) footEl.textContent = '继续这一局';
    } else {
      const filled = r.seats.filter(seatReady).length;
      if (roomEl) roomEl.textContent = '房间 #' + r.code + ' · ' + filled + ' / 2 位已就座';
      if (footEl) footEl.textContent = filled >= 2 ? '可以开局了' : '还差 ' + (2 - filled) + ' 位';
    }
  }
  function openFromPage() {
    try { ac(); H.openApp('ddz'); } catch (e) {}
  }
  function initPage() {
    const card = pageEl('p3-ddz');
    if (card) card.addEventListener('click', openFromPage);
    /* 第三页应用图标带 data-app，由 core.js 的 #apps 点击委托打开面板 */
    paintPage();
  }

  /* ---------------- 面板注册 / 生命周期 ---------------- */
  function build(root) {
    gen++;
    clearTimers();
    load();
    UI.root = root;
    UI.sel = {};
    UI.hintIdx = undefined;
    UI.inviteOpen = false;
    UI.confirm = '';
    UI.giftOpen = false;
    UI.target = 1;
    UI.histIdx = -1;
    UI.histStep = 0;
    UI.giftLastAt = 0;
    UI.contactGiftAt = 0;
    UI.aiGiftLastAt = 0;
    UI.counterOpen = false;
    UI.lastMoveKey = '';
    UI.dealAnim = false;
    UI.suppressClick = false;
    UI.lastCardTap = null;
    UI.quickOpen = false;
    UI.turnKey = '';
    UI.turnAt = 0;
    UI.tickSec = 0;
    root.onclick = function (e) {
      const seq = sfxTick;
      onRootClick(e);
      if (sfxTick !== seq) return;
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && !b.disabled) sfx('click');
    };
    root.onpointerdown = onRootPointerDown;
    root.onkeydown = function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      const t = e.target;
      const el = t && t.closest ? t.closest('.ddz-opp-card[data-ddz-seat]') : null;
      if (!el || t !== el) return;
      e.preventDefault();
      el.click();
    };
    if (tickInvites()) save();
    startLockWatch();
    tryLock(function (ok) {
      if (!UI.root) return;
      if (!ok) toast('另一个窗口正在操作斗地主，本窗口只读');
      if (isActive()) renderRoot();
    });
    renderRoot();
  }

  window.addEventListener('yanio:panel-close', function () {
    gen++;
    clearTimers();
    stopLockWatch();
    dropLock();
    if (UI.root) { UI.root.onkeydown = null; UI.root.onpointerdown = null; UI.root.onclick = null; }
    UI.root = null;
    try { paintPage(); } catch (e) {}
  });
  window.addEventListener('pagehide', function () { stopLockWatch(); dropLock(); });
  window.addEventListener('yanio:home-page', function (e) {
    const p = e && e.detail ? Number(e.detail.page) : -1;
    if (p === 2) { try { paintPage(); } catch (err) {} }
  });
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
      } else {
        paintPage();
      }
    } catch (err) {
      try { paintPage(); } catch (e2) {}
    }
  });

  /* 邀请到点后台处理：关掉斗地主面板后也按 due 决定同意 / 婉拒，重开直接看到结果 */
  function ddzAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('ddz')); } catch (e) { return false; } }
  let ddzInviteBgTimer = 0;
  function ddzInviteDue() {
    try {
      const d = load(); const r = d && d.room;
      if (!r || r.game) return 0;
      let due = 0;
      for (let i = 0; i < 2; i++) {
        const s = r.seats[i];
        if (s && s.kind === 'contact' && s.state === 'pending') {
          const t = Number(s.due) || 0;
          if (t > 0 && (!due || t < due)) due = t;
        }
      }
      return due;
    } catch (e) { return 0; }
  }
  function scheduleDdzInviteBg(soon) {
    if (ddzInviteBgTimer) { clearTimeout(ddzInviteBgTimer); ddzInviteBgTimer = 0; }
    if (ddzAppOff() || isActive()) return;
    const due = ddzInviteDue();
    if (!due) return;
    let wait = Math.max(150, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 150);
    ddzInviteBgTimer = setTimeout(function () {
      ddzInviteBgTimer = 0;
      try { ddzInviteBgRun(); } catch (e) {}
    }, wait);
  }
  function ddzInviteBgRun() {
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('ddz-invite', ddzInviteBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleDdzInviteBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    ddzInviteBgRunLocked();
  }
  function ddzInviteBgRunLocked() {
    if (ddzAppOff() || isActive()) { scheduleDdzInviteBg(); return; }
    try { if (tickInvites()) save(); } catch (e) {}
    scheduleDdzInviteBg();
  }
  try { scheduleDdzInviteBg(); } catch (e) {}
  setTimeout(function () { try { ddzInviteBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { try { ddzInviteBgRun(); } catch (e) {} } });
  window.addEventListener('focus', function () { try { ddzInviteBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { ddzInviteBgRun(); } catch (e) {} });
  window.addEventListener('storage', function (e) { if (e && e.key === KEY) { try { scheduleDdzInviteBg(true); } catch (err) {} } });
  window.addEventListener('yanio-state-write', function (e) { if (e && e.detail && e.detail.key === KEY) { try { scheduleDdzInviteBg(); } catch (err) {} } });
  window.addEventListener('yanio:panel-close', function () { setTimeout(function () { try { scheduleDdzInviteBg(true); } catch (e) {} }, 0); });

  H.register('ddz', { title: '斗地主', build: build });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPage);
  else initPage();
})();
