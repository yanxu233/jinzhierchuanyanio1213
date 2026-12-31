/* yanio · 桌面第四页飞行棋：纯规则
   4 位玩家（我 + 3 位）各 4 架飞机；摇到 6 起飞；绕 52 格外圈一周后进 4 格归航道回家；
   落在敌方所在格把对方送回机场；掷出 6 / 撞回别人 / 到家可再摇一次；4 架全到家获胜。
   浏览器挂在 window.FlyChessCore；Node 测试用 module.exports。无 DOM、无存储依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FlyChessCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const TRACK = 52;
  const LANE_START = 52;
  const GOAL = 56;
  const PLANES = 4;
  const ROLL_ONLY_TAKEOFF = 6;
  const DIFFS = {
    easy: { label: '简单', randPct: 0.65, captureMul: 1, threatMul: 1 },
    normal: { label: '普通', randPct: 0, captureMul: 1, threatMul: 1 },
    hard: { label: '困难', randPct: 0, captureMul: 1.3, threatMul: 1.35 }
  };
  function normalizeDiff(id) { return DIFFS[id] ? id : 'normal'; }

  const PLAYERS = [
    { id: 'red', name: '红方', color: '#c45b4d', start: 39 },
    { id: 'yellow', name: '黄方', color: '#c99a45', start: 0 },
    { id: 'blue', name: '蓝方', color: '#5a86b8', start: 13 },
    { id: 'green', name: '绿方', color: '#6c9a6b', start: 26 }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nowOf(opts) { return (opts && Number(opts.now)) || Date.now(); }
  function rngInt(rng, a, b) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    const r = Math.max(0, Math.min(0.999999999, Number(fn())));
    return a + Math.floor(r * (b - a + 1));
  }
  function playerName(game, p) {
    const pl = game && game.players && game.players[p];
    return pl && pl.name ? pl.name : (PLAYERS[p] ? PLAYERS[p].name : '玩家');
  }
  function pushLog(game, text) {
    if (!Array.isArray(game.log)) game.log = [];
    game.log.push({ at: nowOf({ now: game.now }), text: String(text) });
    if (game.log.length > 40) game.log = game.log.slice(-40);
  }

  function createGame(opts) {
    opts = opts || {};
    const names = Array.isArray(opts.names) ? opts.names : [];
    const contactIds = Array.isArray(opts.contactIds) ? opts.contactIds : [];
    const game = {
      v: 1,
      id: 'fc_' + (Number(opts.now) || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6),
      createdAt: nowOf(opts),
      now: nowOf(opts),
      diff: normalizeDiff(opts.diff),
      turn: 0,
      dice: 0,
      lastDice: 0,
      rolled: false,
      extra: false,
      winner: -1,
      over: false,
      settled: false,
      players: PLAYERS.map(function (def, i) {
        return {
          id: def.id,
          name: String(names[i] || def.name).trim().slice(0, 12) || def.name,
          isUser: i === 0,
          contactId: String(contactIds[i] || '').slice(0, 64),
          start: def.start,
          planes: [-1, -1, -1, -1],
          finished: 0,
          items: { shield: 1, boost: 1, intercept: 1 },
          boostNext: 0,
          shield: false
        };
      }),
      log: []
    };
    pushLog(game, '棋局开始 · 掷出 6 才能起飞');
    return game;
  }

  function normalizeGame(raw, opts) {
    if (!raw || typeof raw !== 'object') return null;
    if (!Array.isArray(raw.players) || raw.players.length !== 4) return null;
    const g = {
      v: 1,
      id: String(raw.id || ('fc_' + Date.now().toString(36))),
      createdAt: Number(raw.createdAt) || nowOf(opts),
      now: Number(raw.now) || nowOf(opts),
      diff: normalizeDiff(raw.diff),
      turn: clamp(Math.trunc(Number(raw.turn) || 0), 0, 3),
      dice: clamp(Math.trunc(Number(raw.dice) || 0), 0, 6),
      lastDice: clamp(Math.trunc(Number(raw.lastDice) || 0), 0, 6),
      rolled: !!raw.rolled,
      extra: !!raw.extra,
      winner: Number(raw.winner),
      over: !!raw.over,
      settled: !!raw.settled,
      rand: raw.rand && typeof raw.rand === 'object' ? raw.rand : null,
      players: [],
      log: []
    };
    if (!isFinite(g.winner)) g.winner = -1;
    if (g.winner < 0 || g.winner > 3) g.winner = -1;
    for (let i = 0; i < 4; i++) {
      const p = raw.players[i] || {};
      const planes = [-1, -1, -1, -1];
      const src = Array.isArray(p.planes) ? p.planes : [];
      for (let j = 0; j < PLANES; j++) {
        const v = Number(src[j]);
        planes[j] = isFinite(v) && v >= -1 && v <= GOAL ? Math.trunc(v) : -1;
      }
      const finished = planes.filter(function (x) { return x === GOAL; }).length;
      g.players.push({
        id: PLAYERS[i].id,
        name: String(p.name || PLAYERS[i].name).trim().slice(0, 12) || PLAYERS[i].name,
        isUser: i === 0,
        contactId: String(p.contactId || '').slice(0, 64),
        start: PLAYERS[i].start,
        planes: planes,
        finished: finished,
        items: {
          shield: p.items && p.items.shield != null ? Math.max(0, Math.min(1, Math.trunc(Number(p.items.shield)) || 0)) : 1,
          boost: p.items && p.items.boost != null ? Math.max(0, Math.min(1, Math.trunc(Number(p.items.boost)) || 0)) : 1,
          intercept: p.items && p.items.intercept != null ? Math.max(0, Math.min(1, Math.trunc(Number(p.items.intercept)) || 0)) : 1
        },
        boostNext: Math.max(0, Math.min(2, Math.trunc(Number(p.boostNext) || 0))),
        shield: !!p.shield
      });
    }
    if (Array.isArray(raw.log)) {
      g.log = raw.log.filter(function (x) { return x && x.text; }).slice(-40).map(function (x) {
        return { at: Number(x.at) || g.now, text: String(x.text).slice(0, 120) };
      });
    }
    if (g.over && g.winner < 0) {
      for (let i = 0; i < 4; i++) if (g.players[i].finished === PLANES) { g.winner = i; break; }
    }
    if (g.rolled && (!g.dice || !legalMoves(g, g.turn, g.dice).length)) {
      g.rolled = false;
      g.dice = 0;
    }
    return g;
  }

  function trackCell(playerIndex, pos) {
    const def = PLAYERS[playerIndex] || PLAYERS[0];
    return (def.start + pos) % TRACK;
  }

  /* 当前玩家掷出 dice 后可以走的飞机：-1 机场（仅 6 起飞）、0..55 前进但不能超过 56 */
  function legalMoves(game, playerIndex, dice) {
    const out = [];
    if (!game || game.over) return out;
    const p = game.players && game.players[playerIndex];
    const d = Math.trunc(Number(dice) || 0);
    if (!p || d < 1 || d > 6) return out;
    for (let i = 0; i < PLANES; i++) {
      const pos = Number(p.planes[i]);
      if (pos === -1) {
        if (d === ROLL_ONLY_TAKEOFF) out.push({ plane: i, from: -1, to: 0, launch: true });
      } else if (pos >= 0 && pos < GOAL) {
        const to = pos + d;
        if (to <= GOAL) out.push({ plane: i, from: pos, to: to, launch: false });
      }
    }
    return out;
  }

  /* 掷骰：没有能走的飞机时自动换下一位并返回 passed:true */
  function roll(game, rng) {
    if (!game || game.over || game.rolled) return null;
    const p = game.turn;
    const fn = typeof rng === 'function' ? rng : Math.random;
    let dice;
    if (game.rand && game.rand.modeId === 'lucky6') {
      const rv = Math.max(0, Math.min(0.999999, Number(fn())));
      dice = rv < 0.25 ? 6 : (1 + Math.floor((rv - 0.25) / 0.75 * 5));
    } else {
      dice = rngInt(fn, 1, 6);
    }
    if (game.rand && game.rand.eventId === 'rollBonus' && (dice === 1 || dice === 2)) dice += 1;
    const plNow = game.players && game.players[p];
    if (plNow && plNow.boostNext > 0) {
      dice += plNow.boostNext;
      pushLog(game, playerName(game, p) + ' 使用「连跳」加成 +' + plNow.boostNext);
      plNow.boostNext = 0;
    }
    if (dice > 6) dice = 6;
    game.lastDice = dice;
    game.now = nowOf({ now: Date.now() }); /* 仅日志时间；测试可忽略 */
    const moves = legalMoves(game, p, dice);
    if (!moves.length) {
      pushLog(game, playerName(game, p) + ' 掷出 ' + dice + '，没有能走的飞机');
      game.dice = 0;
      game.rolled = false;
      game.extra = false;
      game.turn = (p + 1) % 4;
      return { dice: dice, moves: [], passed: true, nextTurn: game.turn };
    }
    game.dice = dice;
    game.rolled = true;
    return { dice: dice, moves: moves, passed: false, nextTurn: p };
  }

  function isMoveLegal(game, playerIndex, dice, planeIndex) {
    return legalMoves(game, playerIndex, dice).some(function (m) { return m.plane === planeIndex; });
  }

  function capturedBy(game, playerIndex, pos) {
    const out = [];
    if (pos < 0 || pos > TRACK - 1) return out;
    const cell = trackCell(playerIndex, pos);
    for (let op = 0; op < 4; op++) {
      if (op === playerIndex) continue;
      const pl = game.players[op];
      if (!pl) continue;
      for (let i = 0; i < PLANES; i++) {
        const ppos = Number(pl.planes[i]);
        if (ppos >= 0 && ppos <= TRACK - 1 && trackCell(op, ppos) === cell) out.push({ player: op, plane: i });
      }
    }
    return out;
  }

  /* 落子：机场 → 起飞；外圈落到敌方格把对方送回机场；归航道 / 终点不可被吃 */
  function movePlane(game, planeIndex, opts) {
    if (!game || game.over || !game.rolled) return null;
    const p = game.turn;
    const dice = Number(game.dice);
    const idx = Math.trunc(Number(planeIndex));
    const moves = legalMoves(game, p, dice);
    const move = moves.filter(function (m) { return m.plane === idx; })[0];
    if (!move) return null;
    const pl = game.players[p];
    if (!pl) return null;
    game.now = nowOf(opts);
    pl.planes[idx] = move.to;
    const captured = [];
    const blocked = [];
    if (!move.launch && move.to <= TRACK - 1) {
      capturedBy(game, p, move.to).forEach(function (c) {
        const victim = game.players[c.player];
        if (!victim) return;
        if (victim.shield) {
          victim.shield = false;
          blocked.push(c);
          pushLog(game, playerName(game, c.player) + ' 的「护盾」挡下了一次撞击');
          return;
        }
        victim.planes[c.plane] = -1;
        captured.push(c);
      });
    }
    pl.finished = pl.planes.filter(function (x) { return x === GOAL; }).length;

    let text = playerName(game, p) + ' 掷出 ' + dice + '，';
    if (move.launch) text += '一架飞机起飞';
    else if (move.to === GOAL) text += '一架飞机回到家';
    else if (move.to >= LANE_START) text += '一架飞机进入归航道';
    else text += '前进了 ' + dice + ' 格';
    if (captured.length) {
      const names = captured.map(function (c) { return playerName(game, c.player); });
      text += '，撞回了 ' + names.join('、') + ' 的飞机';
      if (!pl.items) pl.items = { shield: 0, boost: 0, intercept: 0 };
      const gainKey = ['shield', 'boost', 'intercept'][(captured.length + p + captured[0].plane) % 3];
      if ((Number(pl.items[gainKey]) || 0) < 2) {
        pl.items[gainKey] = (Number(pl.items[gainKey]) || 0) + 1;
        text += '，缴获道具「' + ({ shield: '护盾', boost: '连跳', intercept: '拦截' }[gainKey]) + '」';
      }
    }
    pushLog(game, text);

    let win = false;
    if (pl.finished === PLANES) {
      win = true;
      game.over = true;
      game.winner = p;
      game.rolled = false;
      game.extra = false;
      game.dice = 0;
      pushLog(game, playerName(game, p) + ' 的 4 架飞机全部到家，赢下这一局！');
      return { move: move, captured: captured, blocked: blocked, win: true, extra: false, nextTurn: p };
    }

    const extra = dice === 6 || (game.rand && game.rand.modeId === 'swift' && dice === 5) || (game.rand && game.rand.eventId === 'extraRoll' && dice === 3) || captured.length > 0 || move.to === GOAL;
    if (extra) {
      game.rolled = false;
      game.extra = true;
      game.dice = 0;
      game.turn = p;
      pushLog(game, playerName(game, p) + ' 可以再摇一次');
    } else {
      game.rolled = false;
      game.extra = false;
      game.dice = 0;
      game.turn = (p + 1) % 4;
    }
    return { move: move, captured: captured, blocked: blocked, win: false, extra: extra, nextTurn: game.turn };
  }

  function trackThreats(game, playerIndex, to) {
    if (to < 0 || to > TRACK - 1) return 0;
    const cell = trackCell(playerIndex, to);
    let n = 0;
    for (let op = 0; op < 4; op++) {
      if (op === playerIndex) continue;
      const pl = game.players[op];
      if (!pl) continue;
      for (let i = 0; i < PLANES; i++) {
        const q = Number(pl.planes[i]);
        if (!(q >= 0 && q <= TRACK - 1)) continue;
        let danger = false;
        for (let d = 1; d <= 6; d++) {
          if (q + d <= TRACK - 1 && trackCell(op, q + d) === cell) { danger = true; break; }
        }
        if (danger) n++;
      }
    }
    return n;
  }
  function ownStackAt(game, playerIndex, to, movingPlane) {
    if (to < 0 || to > TRACK - 1) return 0;
    const pl = game.players[playerIndex];
    if (!pl) return 0;
    const cell = trackCell(playerIndex, to);
    let n = 0;
    for (let i = 0; i < PLANES; i++) {
      if (i === movingPlane) continue;
      const q = Number(pl.planes[i]);
      if (q >= 0 && q <= TRACK - 1 && trackCell(playerIndex, q) === cell) n++;
    }
    return n;
  }
  /* 电脑 / 联系人选择：撞人（优先撞快到家的人）> 到家 > 进归航道 > 起飞 > 走得最远；规避落点被反撞与叠子 */
  function pickAiMove(game, moves, rng) {
    if (!Array.isArray(moves) || !moves.length) return null;
    const fn = typeof rng === 'function' ? rng : Math.random;
    const cfg = DIFFS[normalizeDiff(game && game.diff)];
    if (cfg.randPct > 0 && Number(fn()) < cfg.randPct) {
      const pick = moves[Math.floor(Number(fn()) * moves.length) % moves.length];
      return pick ? pick.plane : null;
    }
    const p = game.turn;
    let best = null, bestScore = -Infinity;
    moves.forEach(function (m) {
      let score = m.to * 0.5;
      if (m.launch) score += 16;
      const caps = (!m.launch && m.to <= TRACK - 1) ? capturedBy(game, p, m.to) : [];
      if (caps.length) {
        let gain = (70 + caps.length * 8) * (cfg.captureMul || 1);
        caps.forEach(function (c) {
          const victim = game.players[c.player];
          const fin = victim ? Number(victim.finished) || 0 : 0;
          gain += fin * 14;
          if (fin >= PLANES - 1) gain += 55;
        });
        score += gain;
      }
      if (m.to >= LANE_START && m.to < GOAL) score += 22;
      if (m.to === GOAL) score += 48;
      const threats = trackThreats(game, p, m.to);
      if (threats) score -= threats * 12 * (cfg.threatMul || 1);
      const stack = ownStackAt(game, p, m.to, m.plane);
      if (stack) score -= stack * 5;
      score += Number(fn()) * 8;
      if (score > bestScore) { bestScore = score; best = m; }
    });
    return best ? best.plane : null;
  }

  function useItem(game, playerIndex, item, opts) {
    opts = opts || {};
    if (!game || game.over || game.turn !== playerIndex || game.rolled) return { ok: false, msg: '只能在自己掷骰前使用道具' };
    const pl = game.players && game.players[playerIndex];
    if (!pl) return { ok: false, msg: '没有玩家' };
    if (!pl.items) pl.items = { shield: 1, boost: 1, intercept: 1 };
    item = String(item || '');
    if (!pl.items[item]) return { ok: false, msg: '这个道具已经用过了' };
    if (item === 'shield') {
      if (pl.shield) return { ok: false, msg: '护盾已经生效中' };
      pl.items.shield = 0;
      pl.shield = true;
      pushLog(game, playerName(game, playerIndex) + ' 使用了「护盾」：下次被撞时免于回机场。');
      return { ok: true, msg: '护盾已生效，下次被撞免回机场' };
    }
    if (item === 'boost') {
      pl.items.boost = 0;
      pl.boostNext = 2;
      pushLog(game, playerName(game, playerIndex) + ' 使用了「连跳」：下次掷骰 +2（最多 6）。');
      return { ok: true, msg: '连跳已准备：下次掷骰 +2' };
    }
    if (item === 'intercept') {
      let target = null;
      const prefer = opts.targetPlayer != null ? Math.trunc(Number(opts.targetPlayer)) : -1;
      const order = [];
      if (prefer >= 0 && prefer < 4 && prefer !== playerIndex) order.push(prefer);
      for (let op = 0; op < 4; op++) if (op !== playerIndex && op !== prefer) order.push(op);
      for (let k = 0; k < order.length && !target; k++) {
        const op = order[k];
        const other = game.players[op];
        if (!other) continue;
        for (let i = 0; i < PLANES; i++) {
          const q = Number(other.planes[i]);
          if (q >= 0 && q <= TRACK - 1) { target = { player: op, plane: i }; break; }
        }
      }
      if (!target) return { ok: false, msg: '对手没有在外的飞机可以拦截' };
      const victim = game.players[target.player];
      victim.planes[target.plane] = -1;
      victim.finished = victim.planes.filter(function (x) { return x === GOAL; }).length;
      pl.items.intercept = 0;
      pushLog(game, playerName(game, playerIndex) + ' 使用了「拦截」：把 ' + playerName(game, target.player) + ' 的一架飞机送回机场。');
      return { ok: true, msg: '已拦截 ' + playerName(game, target.player) + ' 的飞机' };
    }
    return { ok: false, msg: '未知道具' };
  }

  function allHome(game, playerIndex) {
    const p = game && game.players && game.players[playerIndex];
    if (!p) return false;
    return (p.planes || []).every(function (x) { return x === GOAL; });
  }

  return {
    TRACK: TRACK,
    LANE_START: LANE_START,
    GOAL: GOAL,
    PLANES: PLANES,
    RULE_TAKEOFF: ROLL_ONLY_TAKEOFF,
    DIFFS: DIFFS,
    normalizeDiff: normalizeDiff,
    PLAYERS: PLAYERS,
    createGame: createGame,
    normalizeGame: normalizeGame,
    trackCell: trackCell,
    legalMoves: legalMoves,
    roll: roll,
    isMoveLegal: isMoveLegal,
    capturedBy: capturedBy,
    movePlane: movePlane,
    pickAiMove: pickAiMove,
    useItem: useItem,
    allHome: allHome,
    playerName: playerName
  };
});
