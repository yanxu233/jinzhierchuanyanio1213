/* yanio · 桌面第三页大富翁：纯规则 / 棋盘 / 买地升级 / 租金 / 随机事件 / 随机行动判定
   浏览器挂在 window.MonopolyCore；Node 测试用 module.exports。无 DOM、无存储依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MonopolyCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const START_CASH = 3000;
  const PASS_GO = 500;
  const TAX = 500;
  const RENT_SCALE = 6;
  const MAX_LEVEL = 3;
  const MAX_PLAYERS = 4;
  const BOT = { buyPct: 0.72, upgradePct: 0.60 };

  const GROUP_COLORS = {
    A: '#c97d63',
    B: '#7fa6b8',
    C: '#c9a45e',
    D: '#9a86b8',
    E: '#7ea986'
  };
  const PLAYER_COLORS = ['#c45b4d', '#4f8a8b', '#c99c4a', '#7a6aa8'];

  /* 20 格环形棋盘（6×6 外圈，四角为 0/5/10/15） */
  const BOARD = [
    { i: 0, type: 'start', name: '起点', short: '起点', mark: '起' },
    { i: 1, type: 'prop', name: '棉花糖铺', short: '棉花糖', group: 'A', price: 600, baseRent: 80, upgrade: 260 },
    { i: 2, type: 'chance', name: '机会', short: '机会', mark: '?' },
    { i: 3, type: 'prop', name: '旧书摊', short: '旧书摊', group: 'A', price: 700, baseRent: 90, upgrade: 300 },
    { i: 4, type: 'prop', name: '湖心亭', short: '湖心亭', group: 'B', price: 900, baseRent: 110, upgrade: 380 },
    { i: 5, type: 'jail', name: '监狱', short: '监狱', mark: '监' },
    { i: 6, type: 'prop', name: '花店', short: '花店', group: 'B', price: 1000, baseRent: 120, upgrade: 420 },
    { i: 7, type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { i: 8, type: 'prop', name: '陶艺馆', short: '陶艺馆', group: 'C', price: 1100, baseRent: 130, upgrade: 460 },
    { i: 9, type: 'station', name: '车站·北', short: '北站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { i: 10, type: 'parking', name: '免费停车', short: '停车', mark: 'P' },
    { i: 11, type: 'prop', name: '咖啡馆', short: '咖啡馆', group: 'C', price: 1200, baseRent: 145, upgrade: 500 },
    { i: 12, type: 'tax', name: '所得税', short: '所得税', mark: '税' },
    { i: 13, type: 'prop', name: '唱片店', short: '唱片店', group: 'D', price: 1300, baseRent: 160, upgrade: 540 },
    { i: 14, type: 'prop', name: '天文馆', short: '天文馆', group: 'D', price: 1500, baseRent: 180, upgrade: 620 },
    { i: 15, type: 'police', name: '巡警', short: '巡警', mark: '警' },
    { i: 16, type: 'station', name: '车站·南', short: '南站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { i: 17, type: 'prop', name: '书店', short: '书店', group: 'E', price: 1600, baseRent: 195, upgrade: 660 },
    { i: 18, type: 'chance', name: '机会', short: '机会', mark: '?' },
    { i: 19, type: 'prop', name: '甜品屋', short: '甜品屋', group: 'E', price: 1700, baseRent: 210, upgrade: 700 }
  ];

  const BUYABLE = ['prop', 'station'];
  const LEVEL_MULT = [1, 2, 3.2, 4.8];

  /* 6×6 外圈：0 在右下角，顺时针走一圈；返回 1-based 的 [row, col] */
  function tilePos(i) {
    const n = ((Math.trunc(Number(i) || 0) % 20) + 20) % 20;
    if (n <= 5) return [6, 6 - n];
    if (n <= 10) return [6 - (n - 5), 1];
    if (n <= 15) return [1, 1 + (n - 10)];
    return [1 + (n - 15), 6];
  }

  function tileAt(i) {
    return BOARD[((Math.trunc(Number(i) || 0) % BOARD.length) + BOARD.length) % BOARD.length] || null;
  }
  function tileName(i) {
    const t = tileAt(i);
    return t ? t.name : '';
  }
  function isBuyable(tile) {
    return !!tile && BUYABLE.indexOf(tile.type) >= 0;
  }
  function groupTiles(group) {
    return BOARD.filter(function (t) { return t.type === 'prop' && t.group === group; });
  }
  function stationTiles() {
    return BOARD.filter(function (t) { return t.type === 'station'; });
  }

  function clampNum(v, lo, hi, fallback) {
    const n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }
  function rngValue(rng) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    return clampNum(fn(), 0, 0.999999999, 0);
  }
  function log(game, text) {
    if (!game || !text) return;
    if (!Array.isArray(game.log)) game.log = [];
    game.log.push(String(text));
    if (game.log.length > 60) game.log = game.log.slice(-60);
  }
  function currentPlayer(game) {
    if (!game || !Array.isArray(game.players) || !game.players.length) return null;
    const i = clampNum(game.turnIndex, 0, game.players.length - 1, 0);
    return game.players[i] || null;
  }

  function rollDice(rng) {
    const a = 1 + Math.floor(rngValue(rng) * 6);
    const b = 1 + Math.floor(rngValue(rng) * 6);
    return [Math.min(6, a), Math.min(6, b)];
  }
  function moveBy(pos, steps) {
    const p = ((Math.trunc(Number(pos) || 0) % BOARD.length) + BOARD.length) % BOARD.length;
    const s = Math.trunc(Number(steps) || 0);
    const raw = p + s;
    return {
      pos: ((raw % BOARD.length) + BOARD.length) % BOARD.length,
      passedStart: s > 0 && raw >= BOARD.length
    };
  }

  function createGame(opponents, opts) {
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const players = [{
      seat: 0,
      name: String(opts.userName || '我').trim() || '我',
      isUser: true,
      contactId: '',
      color: PLAYER_COLORS[0],
      cash: START_CASH,
      pos: 0,
      jail: 0,
      bankrupt: false
    }];
    (Array.isArray(opponents) ? opponents : []).slice(0, MAX_PLAYERS - 1).forEach(function (o) {
      if (!o) return;
      const idx = players.length;
      players.push({
        seat: idx,
        name: String(o.name || ('玩家 ' + (idx + 1))).trim() || ('玩家 ' + (idx + 1)),
        isUser: false,
        contactId: o.contactId ? String(o.contactId) : '',
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
        cash: START_CASH,
        pos: 0,
        jail: 0,
        bankrupt: false
      });
    });
    const startIdx = Math.floor(rngValue(rng) * players.length);
    const game = {
      phase: players.length >= 2 ? 'play' : 'over',
      players: players,
      owners: {},
      levels: {},
      turnIndex: startIdx,
      turnCount: 0,
      dice: null,
      rollAt: 0,
      pending: null,
      log: [],
      winner: players.length >= 2 ? null : 0,
      userWin: players.length >= 2 ? undefined : true,
      startedAt: Number(opts.now) || Date.now(),
      endedAt: players.length >= 2 ? null : Date.now(),
      settled: false
    };
    if (players.length >= 2) log(game, '游戏开始，' + players[startIdx].name + ' 先手。');
    return game;
  }

  function ownsGroup(game, playerIdx, group) {
    const tiles = groupTiles(group);
    if (!tiles.length) return false;
    return tiles.every(function (t) { return game.owners[t.i] === playerIdx; });
  }
  function levelOf(game, tileIdx) {
    return clampNum(game.levels && game.levels[tileIdx], 0, MAX_LEVEL, 0);
  }
  function stationRent(count) {
    const n = Math.max(0, Math.trunc(Number(count) || 0));
    return n >= 2 ? 1600 : (n >= 1 ? 700 : 0);
  }
  function rentForLevel(game, tileIdx, level) {
    const tile = tileAt(tileIdx);
    if (!tile || !isBuyable(tile)) return 0;
    if (tile.type === 'station') {
      const owner = game && game.owners ? game.owners[tileIdx] : undefined;
      if (owner == null) return 0;
      const count = stationTiles().filter(function (t) { return game.owners[t.i] === owner; }).length;
      return stationRent(count);
    }
    const lvl = clampNum(level, 0, MAX_LEVEL, 0);
    let rent = tile.baseRent * LEVEL_MULT[lvl] * RENT_SCALE;
    const owner = game && game.owners ? game.owners[tileIdx] : undefined;
    if (owner != null && ownsGroup(game, owner, tile.group)) rent *= 1.5;
    return Math.round(rent / 10) * 10;
  }
  function rentOf(game, tileIdx) {
    const tile = tileAt(tileIdx);
    if (!tile || !isBuyable(tile)) return 0;
    const owner = game.owners && game.owners[tileIdx];
    if (owner == null) return 0;
    return rentForLevel(game, tileIdx, levelOf(game, tileIdx));
  }
  function upgradeCost(tileIdx) {
    const tile = tileAt(tileIdx);
    return tile && tile.type === 'prop' ? tile.upgrade : 0;
  }
  function sellQuote(game, tileIdx) {
    const tile = tileAt(tileIdx);
    if (!tile || !isBuyable(tile)) return 0;
    if (!game || !game.owners || game.owners[tileIdx] == null) return 0;
    const invested = Math.max(0, Number(tile.price) || 0) + levelOf(game, tileIdx) * Math.max(0, Number(tile.upgrade) || 0);
    return Math.round(invested * 0.6 / 10) * 10;
  }
  function sellProperty(game, playerIdx, tileIdx) {
    const p = game && game.players && game.players[playerIdx];
    const tile = tileAt(tileIdx);
    if (!p || p.bankrupt || !tile || !isBuyable(tile)) return 0;
    if (!game.owners || game.owners[tileIdx] !== playerIdx) return 0;
    const amount = sellQuote(game, tileIdx);
    if (amount <= 0) return 0;
    delete game.owners[tileIdx];
    if (game.levels) delete game.levels[tileIdx];
    p.cash += amount;
    log(game, p.name + ' 变卖了「' + tile.name + '」，回收 ' + amount + ' 元（60%）。');
    return amount;
  }
  /* 自动筹钱：随机变卖地产直到现金够用或没有地产（联系人保持全随机；用户只在被动收款事件缺钱时兜底） */
  function autoRaise(game, playerIdx, minCash, rng) {
    const p = game && game.players && game.players[playerIdx];
    const out = { sold: [], raised: 0 };
    if (!p || p.bankrupt) return out;
    const target = Math.max(0, Math.round(Number(minCash) || 0));
    while (p.cash < target && !p.bankrupt && game.phase !== 'over') {
      const owned = Object.keys(game.owners || {}).map(Number).filter(function (i) {
        return game.owners[i] === playerIdx;
      }).sort(function (a, b) { return a - b; });
      if (!owned.length) break;
      const idx = owned[Math.floor(rngValue(rng) * owned.length)];
      const amount = sellProperty(game, playerIdx, idx);
      if (!amount) break;
      out.sold.push(idx);
      out.raised += amount;
    }
    return out;
  }
  function netWorth(game, playerIdx) {
    const p = game.players && game.players[playerIdx];
    if (!p) return 0;
    let sum = Math.max(0, Number(p.cash) || 0);
    Object.keys(game.owners || {}).forEach(function (k) {
      if (game.owners[k] !== playerIdx) return;
      const tile = tileAt(k);
      if (!tile) return;
      sum += Math.max(0, Number(tile.price) || 0);
      sum += levelOf(game, k) * Math.max(0, Number(tile.upgrade) || 0);
    });
    return Math.round(sum);
  }

  /* 返回这一格是否需要玩家/联系人做买地或升级决定（仅看钱够不够，不替玩家判断值不值） */
  function decisionFor(game, playerIdx, tileIdx) {
    const tile = tileAt(tileIdx);
    const p = game.players && game.players[playerIdx];
    if (!tile || !p || p.bankrupt) return null;
    const owner = game.owners ? game.owners[tileIdx] : undefined;
    if (tile.type === 'prop' || tile.type === 'station') {
      if (owner == null) {
        if (p.cash >= tile.price) return { type: 'buy', cost: tile.price, tile: tileIdx };
        return null;
      }
      if (tile.type === 'prop' && owner === playerIdx) {
        const lvl = levelOf(game, tileIdx);
        if (lvl < MAX_LEVEL && p.cash >= tile.upgrade) return { type: 'upgrade', cost: tile.upgrade, tile: tileIdx };
      }
    }
    return null;
  }

  function finish(game, winnerIdx) {
    if (!game || game.phase === 'over') return true;
    game.phase = 'over';
    game.pending = null;
    game.winner = winnerIdx;
    game.userWin = winnerIdx === 0;
    game.endedAt = Date.now();
    if (winnerIdx != null && game.players && game.players[winnerIdx]) {
      log(game, game.players[winnerIdx].name + ' 赢得了这一局。');
    }
    return true;
  }
  function checkOver(game) {
    if (!game || game.phase === 'over') return true;
    const active = [];
    game.players.forEach(function (p, i) { if (p && !p.bankrupt) active.push(i); });
    if (active.length <= 1) return finish(game, active.length ? active[0] : null);
    const user = game.players[0];
    if (user && user.bankrupt) {
      let best = active[0];
      active.forEach(function (i) {
        if (netWorth(game, i) > netWorth(game, best)) best = i;
      });
      log(game, '你已破产出局。');
      return finish(game, best);
    }
    return false;
  }

  /* 扣款：余额不足即破产，地产转给债主（无债主则收回） */
  function charge(game, fromIdx, amount, toIdx) {
    const p = game.players && game.players[fromIdx];
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (!p || p.bankrupt || amt <= 0) return 0;
    const target = (toIdx != null && toIdx !== fromIdx) ? game.players[toIdx] : null;
    const paid = Math.min(p.cash, amt);
    p.cash -= paid;
    if (target && !target.bankrupt) target.cash += paid;
    if (paid < amt) {
      p.bankrupt = true;
      p.cash = 0;
      p.jail = 0;
      log(game, p.name + ' 付不起 ' + amt + ' 元，破产出局。');
      Object.keys(game.owners || {}).forEach(function (k) {
        if (game.owners[k] !== fromIdx) return;
        const nm = tileName(k);
        if (target && !target.bankrupt) {
          game.owners[k] = toIdx;
          log(game, p.name + ' 的「' + nm + '」转给了 ' + target.name + '。');
        } else {
          delete game.owners[k];
          delete game.levels[k];
          log(game, p.name + ' 的「' + nm + '」被收回。');
        }
      });
      checkOver(game);
    }
    return paid;
  }

  function buyProperty(game, playerIdx, tileIdx) {
    const tile = tileAt(tileIdx);
    const p = game.players && game.players[playerIdx];
    if (!tile || !isBuyable(tile) || !p || p.bankrupt) return false;
    if (game.owners[tileIdx] != null) return false;
    if (p.cash < tile.price) return false;
    p.cash -= tile.price;
    game.owners[tileIdx] = playerIdx;
    game.levels[tileIdx] = 0;
    log(game, p.name + ' 买下了「' + tile.name + '」（-' + tile.price + ' 元）。');
    if (tile.type === 'prop' && ownsGroup(game, playerIdx, tile.group)) {
      log(game, p.name + ' 集齐了「' + tile.group + '」组地块，租金 ×1.5。');
    } else if (tile.type === 'station') {
      const count = stationTiles().filter(function (t) { return game.owners[t.i] === playerIdx; }).length;
      if (count >= 2) log(game, p.name + ' 集齐两座车站，车站租金升到 750 元。');
    }
    return true;
  }

  function upgradeProperty(game, playerIdx, tileIdx) {
    const tile = tileAt(tileIdx);
    const p = game.players && game.players[playerIdx];
    if (!tile || tile.type !== 'prop' || !p || p.bankrupt) return false;
    if (game.owners[tileIdx] !== playerIdx) return false;
    const lvl = levelOf(game, tileIdx);
    if (lvl >= MAX_LEVEL || p.cash < tile.upgrade) return false;
    p.cash -= tile.upgrade;
    game.levels[tileIdx] = lvl + 1;
    log(game, p.name + ' 把「' + tile.name + '」升到 ' + (lvl + 1) + ' 级（-' + tile.upgrade + ' 元）。');
    return true;
  }

  /* 随机事件：全部等概率抽，不按局势筛选 */
  const EVENTS = [
    { id: 'found', type: 'cash', amount: 500, title: '意外之财', text: '在旧外套口袋里翻到了 500 元。' },
    { id: 'royalty', type: 'cash', amount: 800, title: '稿费到账', text: '之前写的稿子发表了，收到 800 元稿费。' },
    { id: 'gift', type: 'cash', amount: 600, title: '生日红包', text: '收到一个生日红包，+600 元。' },
    { id: 'dinner', type: 'cash', amount: -300, title: '请客吃饭', text: '请朋友吃了顿火锅，花了 300 元。' },
    { id: 'repair', type: 'cash', amount: -400, title: '修修补补', text: '手机屏幕摔裂了，维修花了 400 元。' },
    { id: 'home', type: 'start', amount: 0, title: '顺路回家', text: '顺路回到起点，领取 1500 元。' },
    { id: 'ride', type: 'step', steps: 3, title: '搭上顺风车', text: '搭上顺风车，前进 3 格。' },
    { id: 'collect', type: 'collect', amount: 200, title: '收租日', text: '向大家各收了 200 元份子钱。' },
    { id: 'treat', type: 'treat', amount: 150, title: '请大家喝奶茶', text: '请大家喝奶茶，每人 150 元。' }
  ];

  function drawEvent(rng) {
    return EVENTS[Math.floor(rngValue(rng) * EVENTS.length)] || null;
  }
  function eventById(id) {
    const key = String(id || '');
    for (let i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === key) return EVENTS[i];
    return null;
  }
  /* 这个事件需要当前玩家先拿出的现金总额（用于用户筹钱判断） */
  function eventRequired(game, playerIdx, ev) {
    const p = game && game.players && game.players[playerIdx];
    if (!p || !ev) return 0;
    if (ev.type === 'cash' && Number(ev.amount) < 0) return Math.abs(Number(ev.amount));
    if (ev.type === 'treat') {
      let others = 0;
      game.players.forEach(function (x, i) {
        if (i !== playerIdx && x && !x.bankrupt) others++;
      });
      return Math.max(0, Number(ev.amount) || 0) * others;
    }
    return 0;
  }
  function applyEventDef(game, playerIdx, ev, opts) {
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const p = game.players && game.players[playerIdx];
    if (!p || p.bankrupt || !ev) return { applied: false, deferred: false, ev: ev || null };
    const need = eventRequired(game, playerIdx, ev);
    if (opts.deferUser && p.isUser && need > p.cash) {
      return { applied: false, deferred: true, ev: ev, need: need };
    }
    if (ev.type === 'cash') {
      if (ev.amount > 0) {
        p.cash += ev.amount;
        log(game, '抽到「' + ev.title + '」：' + ev.text);
      } else {
        log(game, '抽到「' + ev.title + '」：' + ev.text);
        if (!p.isUser && p.cash < -ev.amount) autoRaise(game, playerIdx, -ev.amount, rng);
        const paid = charge(game, playerIdx, -ev.amount, null);
        if (paid < -ev.amount) log(game, p.name + ' 钱不够，只付了 ' + paid + ' 元。');
      }
    } else if (ev.type === 'start') {
      p.pos = 0;
      p.cash += PASS_GO;
      log(game, '抽到「' + ev.title + '」：' + ev.text);
    } else if (ev.type === 'step') {
      const moved = moveBy(p.pos, ev.steps);
      p.pos = moved.pos;
      if (moved.passedStart) p.cash += PASS_GO;
      log(game, '抽到「' + ev.title + '」：' + ev.text + (moved.passedStart ? '，经过起点 +' + PASS_GO + ' 元。' : ''));
    } else if (ev.type === 'collect') {
      log(game, '抽到「' + ev.title + '」：' + ev.text);
      game.players.forEach(function (other, i) {
        if (i === playerIdx || other.bankrupt || game.phase === 'over') return;
        if (other.cash < ev.amount) autoRaise(game, i, ev.amount, rng);
        charge(game, i, ev.amount, playerIdx);
      });
    } else if (ev.type === 'treat') {
      log(game, '抽到「' + ev.title + '」：' + ev.text);
      if (!p.isUser && p.cash < need) autoRaise(game, playerIdx, need, rng);
      game.players.forEach(function (other, i) {
        if (i === playerIdx || other.bankrupt || game.phase === 'over' || p.bankrupt) return;
        charge(game, playerIdx, ev.amount, i);
      });
    }
    return { applied: true, deferred: false, ev: ev };
  }
  function applyEvent(game, playerIdx, rng, opts) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    const ev = drawEvent(fn);
    if (!ev) return null;
    applyEventDef(game, playerIdx, ev, Object.assign({}, opts || {}, { rng: fn }));
    return ev;
  }

  /* 联系人操作：只掷随机数，不做任何策略判断 */
  function botWantsBuy(rng) {
    return rngValue(rng) < BOT.buyPct;
  }
  function botWantsUpgrade(rng) {
    return rngValue(rng) < BOT.upgradePct;
  }

  function endTurn(game) {
    if (!game || game.phase === 'over' || !Array.isArray(game.players) || !game.players.length) return -1;
    let next = clampNum(game.turnIndex, 0, game.players.length - 1, 0);
    for (let step = 0; step < game.players.length; step++) {
      next = (next + 1) % game.players.length;
      if (!game.players[next].bankrupt) break;
    }
    game.turnIndex = next;
    game.turnCount = (Number(game.turnCount) || 0) + 1;
    return next;
  }

  /* 回合开始：在监狱则自动暂停一回合；返回 {skipped, playerIndex, over} */
  function beginTurn(game) {
    if (!game || game.phase === 'over') return { skipped: true, over: true, playerIndex: -1 };
    const idx = clampNum(game.turnIndex, 0, game.players.length - 1, 0);
    const p = game.players[idx];
    if (!p || p.bankrupt) {
      endTurn(game);
      return { skipped: true, over: false, playerIndex: idx };
    }
    if (p.jail > 0) {
      p.jail = 0;
      log(game, p.name + ' 在监狱里待了一回合，暂停行动。');
      endTurn(game);
      return { skipped: true, over: false, playerIndex: idx };
    }
    return { skipped: false, over: false, playerIndex: idx };
  }

  return {
    BOARD: BOARD,
    EVENTS: EVENTS,
    GROUPS: { A: ['A'], B: ['B'], C: ['C'], D: ['D'], E: ['E'] },
    GROUP_COLORS: GROUP_COLORS,
    PLAYER_COLORS: PLAYER_COLORS,
    START_CASH: START_CASH,
    PASS_GO: PASS_GO,
    TAX: TAX,
    RENT_SCALE: RENT_SCALE,
    MAX_LEVEL: MAX_LEVEL,
    MAX_PLAYERS: MAX_PLAYERS,
    BOT: BOT,
    tilePos: tilePos,
    tileAt: tileAt,
    tileName: tileName,
    isBuyable: isBuyable,
    groupTiles: groupTiles,
    stationTiles: stationTiles,
    rollDice: rollDice,
    moveBy: moveBy,
    createGame: createGame,
    currentPlayer: currentPlayer,
    ownsGroup: ownsGroup,
    levelOf: levelOf,
    stationRent: stationRent,
    rentForLevel: rentForLevel,
    rentOf: rentOf,
    upgradeCost: upgradeCost,
    sellQuote: sellQuote,
    sellProperty: sellProperty,
    autoRaise: autoRaise,
    netWorth: netWorth,
    decisionFor: decisionFor,
    charge: charge,
    buyProperty: buyProperty,
    upgradeProperty: upgradeProperty,
    drawEvent: drawEvent,
    eventById: eventById,
    eventRequired: eventRequired,
    applyEventDef: applyEventDef,
    applyEvent: applyEvent,
    botWantsBuy: botWantsBuy,
    botWantsUpgrade: botWantsUpgrade,
    endTurn: endTurn,
    beginTurn: beginTurn,
    checkOver: checkOver,
    log: log
  };
});
