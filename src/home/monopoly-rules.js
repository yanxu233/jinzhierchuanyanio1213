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
  const STOP_BONUS = 300;
  const TAX = 500;
  const RENT_SCALE = 6;
  const MAX_LEVEL = 3;
  const MAX_PLAYERS = 4;
  const BOT = { buyPct: 0.72, upgradePct: 0.60 };
  /* 挑战难度：只影响联系人的起始现金与买地 / 升级概率，不改棋盘与租金规则 */
  const DIFFS = {
    easy: { label: '简单', startMul: 0.8, buyPct: 0.55, upgradePct: 0.42 },
    normal: { label: '普通', startMul: 1, buyPct: 0.72, upgradePct: 0.60 },
    hard: { label: '困难', startMul: 1.25, buyPct: 0.88, upgradePct: 0.78 }
  };
  function normalizeDiff(id) { return DIFFS[id] ? id : 'normal'; }
  function diffCfg(game) { return DIFFS[normalizeDiff(game && game.diff)]; }

  const GROUP_COLORS = {
    A: '#c97d63',
    B: '#7fa6b8',
    C: '#c9a45e',
    D: '#9a86b8',
    E: '#7ea986',
    F: '#c98a9f',
    G: '#8a9a5b',
    H: '#a7896b',
    I: '#b05f7a',
    J: '#6a8d8a'
  };
  const PLAYER_COLORS = ['#c45b4d', '#4f8a8b', '#c99c4a', '#7a6aa8'];

  function makeBoard(list) {
    return list.map(function (t, i) { return Object.assign({ i: i }, t); });
  }

  /* 小地图：20 格（6×6 外圈，四角为 0/5/10/15） */
  const SMALL_TILES = makeBoard([
    { type: 'start', name: '起点', short: '起点', mark: '起' },
    { type: 'prop', name: '棉花糖铺', short: '棉花糖', group: 'A', price: 600, baseRent: 80, upgrade: 260 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '旧书摊', short: '旧书摊', group: 'A', price: 700, baseRent: 90, upgrade: 300 },
    { type: 'prop', name: '湖心亭', short: '湖心亭', group: 'B', price: 900, baseRent: 110, upgrade: 380 },
    { type: 'jail', name: '监狱', short: '监狱', mark: '监' },
    { type: 'prop', name: '花店', short: '花店', group: 'B', price: 1000, baseRent: 120, upgrade: 420 },
    { type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { type: 'prop', name: '陶艺馆', short: '陶艺馆', group: 'C', price: 1100, baseRent: 130, upgrade: 460 },
    { type: 'station', name: '车站·北', short: '北站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'parking', name: '免费停车', short: '停车', mark: 'P' },
    { type: 'prop', name: '咖啡馆', short: '咖啡馆', group: 'C', price: 1200, baseRent: 145, upgrade: 500 },
    { type: 'tax', name: '所得税', short: '所得税', mark: '税' },
    { type: 'prop', name: '唱片店', short: '唱片店', group: 'D', price: 1300, baseRent: 160, upgrade: 540 },
    { type: 'prop', name: '天文馆', short: '天文馆', group: 'D', price: 1500, baseRent: 180, upgrade: 620 },
    { type: 'police', name: '巡警', short: '巡警', mark: '警' },
    { type: 'station', name: '车站·南', short: '南站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '书店', short: '书店', group: 'E', price: 1600, baseRent: 195, upgrade: 660 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '甜品屋', short: '甜品屋', group: 'E', price: 1700, baseRent: 210, upgrade: 700 }
  ]);

  /* 中地图：28 格（8×8 外圈，四角为 0/7/14/21） */
  const MEDIUM_TILES = makeBoard([
    { type: 'start', name: '起点', short: '起点', mark: '起' },
    { type: 'prop', name: '棉花糖铺', short: '棉花糖', group: 'A', price: 600, baseRent: 80, upgrade: 260 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '旧书摊', short: '旧书摊', group: 'A', price: 700, baseRent: 90, upgrade: 300 },
    { type: 'prop', name: '湖心亭', short: '湖心亭', group: 'B', price: 850, baseRent: 105, upgrade: 360 },
    { type: 'prop', name: '风铃铺', short: '风铃铺', group: 'B', price: 950, baseRent: 115, upgrade: 400 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'jail', name: '监狱', short: '监狱', mark: '监' },
    { type: 'prop', name: '花店', short: '花店', group: 'C', price: 1000, baseRent: 120, upgrade: 420 },
    { type: 'prop', name: '陶艺馆', short: '陶艺馆', group: 'C', price: 1100, baseRent: 130, upgrade: 460 },
    { type: 'tax', name: '所得税', short: '所得税', mark: '税' },
    { type: 'prop', name: '咖啡馆', short: '咖啡馆', group: 'D', price: 1150, baseRent: 140, upgrade: 480 },
    { type: 'station', name: '车站·东', short: '东站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '唱片店', short: '唱片店', group: 'D', price: 1250, baseRent: 150, upgrade: 520 },
    { type: 'parking', name: '免费停车', short: '停车', mark: 'P' },
    { type: 'prop', name: '天文馆', short: '天文馆', group: 'E', price: 1350, baseRent: 165, upgrade: 560 },
    { type: 'prop', name: '书店', short: '书店', group: 'E', price: 1450, baseRent: 175, upgrade: 600 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '甜品屋', short: '甜品屋', group: 'F', price: 1550, baseRent: 190, upgrade: 660 },
    { type: 'prop', name: '面包房', short: '面包房', group: 'F', price: 1650, baseRent: 200, upgrade: 700 },
    { type: 'prop', name: '照相馆', short: '照相馆', group: 'G', price: 1750, baseRent: 215, upgrade: 740 },
    { type: 'police', name: '巡警', short: '巡警', mark: '警' },
    { type: 'prop', name: '旧琴行', short: '旧琴行', group: 'G', price: 1850, baseRent: 225, upgrade: 780 },
    { type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { type: 'prop', name: '温泉旅馆', short: '温泉', group: 'H', price: 1950, baseRent: 240, upgrade: 820 },
    { type: 'station', name: '车站·西', short: '西站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '海边小屋', short: '海边屋', group: 'H', price: 2100, baseRent: 260, upgrade: 880 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' }
  ]);

  /* 大地图：36 格（10×10 外圈，四角为 0/9/18/27） */
  const LARGE_TILES = makeBoard([
    { type: 'start', name: '起点', short: '起点', mark: '起' },
    { type: 'prop', name: '棉花糖铺', short: '棉花糖', group: 'A', price: 600, baseRent: 80, upgrade: 260 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '旧书摊', short: '旧书摊', group: 'A', price: 700, baseRent: 90, upgrade: 300 },
    { type: 'prop', name: '湖心亭', short: '湖心亭', group: 'B', price: 850, baseRent: 105, upgrade: 360 },
    { type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { type: 'prop', name: '风铃铺', short: '风铃铺', group: 'B', price: 950, baseRent: 115, upgrade: 400 },
    { type: 'station', name: '车站·北', short: '北站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '花店', short: '花店', group: 'C', price: 1000, baseRent: 120, upgrade: 420 },
    { type: 'jail', name: '监狱', short: '监狱', mark: '监' },
    { type: 'prop', name: '陶艺馆', short: '陶艺馆', group: 'C', price: 1100, baseRent: 130, upgrade: 460 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '咖啡馆', short: '咖啡馆', group: 'D', price: 1150, baseRent: 140, upgrade: 480 },
    { type: 'prop', name: '唱片店', short: '唱片店', group: 'D', price: 1250, baseRent: 150, upgrade: 520 },
    { type: 'tax', name: '所得税', short: '所得税', mark: '税' },
    { type: 'prop', name: '天文馆', short: '天文馆', group: 'E', price: 1350, baseRent: 165, upgrade: 560 },
    { type: 'station', name: '车站·东', short: '东站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '书店', short: '书店', group: 'E', price: 1450, baseRent: 175, upgrade: 600 },
    { type: 'parking', name: '免费停车', short: '停车', mark: 'P' },
    { type: 'prop', name: '甜品屋', short: '甜品屋', group: 'F', price: 1550, baseRent: 190, upgrade: 660 },
    { type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { type: 'prop', name: '面包房', short: '面包房', group: 'F', price: 1650, baseRent: 200, upgrade: 700 },
    { type: 'prop', name: '照相馆', short: '照相馆', group: 'G', price: 1750, baseRent: 215, upgrade: 740 },
    { type: 'chance', name: '机会', short: '机会', mark: '?' },
    { type: 'prop', name: '旧琴行', short: '旧琴行', group: 'G', price: 1850, baseRent: 225, upgrade: 780 },
    { type: 'tax', name: '所得税', short: '所得税', mark: '税' },
    { type: 'prop', name: '温泉旅馆', short: '温泉', group: 'H', price: 1950, baseRent: 240, upgrade: 820 },
    { type: 'police', name: '巡警', short: '巡警', mark: '警' },
    { type: 'prop', name: '海边小屋', short: '海边屋', group: 'H', price: 2100, baseRent: 260, upgrade: 880 },
    { type: 'station', name: '车站·南', short: '南站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '美术馆', short: '美术馆', group: 'I', price: 2200, baseRent: 275, upgrade: 920 },
    { type: 'fate', name: '命运', short: '命运', mark: '✦' },
    { type: 'prop', name: '植物园', short: '植物园', group: 'I', price: 2300, baseRent: 285, upgrade: 960 },
    { type: 'prop', name: '山顶索道', short: '索道', group: 'J', price: 2450, baseRent: 300, upgrade: 1020 },
    { type: 'station', name: '车站·西', short: '西站', mark: '站', price: 1000, baseRent: 0, upgrade: 0 },
    { type: 'prop', name: '观星台', short: '观星台', group: 'J', price: 2600, baseRent: 320, upgrade: 1080 }
  ]);

  const MAP_IDS = ['small', 'medium', 'large'];
  const MAPS = {
    small: { id: 'small', name: '小地图', size: 6, time: '约 10–15 分钟', desc: '6×6 外圈 · 20 格 · 10 块地产 + 2 座车站', tiles: SMALL_TILES },
    medium: { id: 'medium', name: '中地图', size: 8, time: '约 15–20 分钟', desc: '8×8 外圈 · 28 格 · 16 块地产 + 2 座车站', tiles: MEDIUM_TILES },
    large: { id: 'large', name: '大地图', size: 10, time: '约 20–30 分钟', desc: '10×10 外圈 · 36 格 · 20 块地产 + 4 座车站', tiles: LARGE_TILES }
  };
  /* 兼容旧读法：BOARD 始终指向小地图 */
  const BOARD = SMALL_TILES;

  const BUYABLE = ['prop', 'station'];
  const LEVEL_MULT = [1, 2, 3.2, 4.8];
  const STATION_RENTS = [0, 700, 1600, 2600, 3800];

  function normalizeMapId(v) {
    if (typeof v === 'string' && MAPS[v]) return v;
    if (v && typeof v === 'object' && typeof v.map === 'string' && MAPS[v.map]) return v.map;
    return 'small';
  }
  function mapOf(x) {
    if (Array.isArray(x)) {
      for (let i = 0; i < MAP_IDS.length; i++) {
        if (MAPS[MAP_IDS[i]].tiles === x) return MAPS[MAP_IDS[i]];
      }
      return MAPS.small;
    }
    if (typeof x === 'string' && MAPS[x]) return MAPS[x];
    if (x && typeof x === 'object' && Array.isArray(x.tiles)) {
      for (let i = 0; i < MAP_IDS.length; i++) {
        if (MAPS[MAP_IDS[i]].tiles === x.tiles) return MAPS[MAP_IDS[i]];
      }
    }
    return MAPS[normalizeMapId(x)];
  }
  function boardOf(x) {
    if (Array.isArray(x)) return x;
    return mapOf(x).tiles;
  }
  function boardSize(board) {
    const n = board && board.length ? board.length : 20;
    return Math.round(n / 4) + 1;
  }

  /* 外圈棋盘：0 在右下角，顺时针走一圈；返回 1-based 的 [row, col] */
  function tilePos(i, x) {
    const board = boardOf(x);
    const per = boardSize(board) - 1;
    const n = ((Math.trunc(Number(i) || 0) % board.length) + board.length) % board.length;
    const size = per + 1;
    if (n <= per) return [size, size - n];
    if (n <= per * 2) return [size - (n - per), 1];
    if (n <= per * 3) return [1, 1 + (n - per * 2)];
    return [1 + (n - per * 3), size];
  }

  function tileAt(i, x) {
    const board = boardOf(x);
    return board[((Math.trunc(Number(i) || 0) % board.length) + board.length) % board.length] || null;
  }
  function tileName(i, x) {
    const t = tileAt(i, x);
    return t ? t.name : '';
  }
  function tileIndexByType(type, x) {
    const board = boardOf(x);
    for (let i = 0; i < board.length; i++) if (board[i].type === type) return i;
    return -1;
  }
  function jailIndex(x) {
    const i = tileIndexByType('jail', x);
    return i >= 0 ? i : 5;
  }
  function isBuyable(tile) {
    return !!tile && BUYABLE.indexOf(tile.type) >= 0;
  }
  function groupTiles(group, x) {
    return boardOf(x).filter(function (t) { return t.type === 'prop' && t.group === group; });
  }
  function stationTiles(x) {
    return boardOf(x).filter(function (t) { return t.type === 'station'; });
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
  function moveBy(pos, steps, x) {
    const len = boardOf(x).length;
    const p = ((Math.trunc(Number(pos) || 0) % len) + len) % len;
    const s = Math.trunc(Number(steps) || 0);
    const raw = p + s;
    return {
      pos: ((raw % len) + len) % len,
      passedStart: s > 0 && raw >= len
    };
  }

  function createGame(opponents, opts) {
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const map = normalizeMapId(opts.map);
    const diff = normalizeDiff(opts.diff);
    const oppCash = Math.round(START_CASH * DIFFS[diff].startMul);
    const players = [{
      seat: 0,
      name: String(opts.userName || '我').trim() || '我',
      isUser: true,
      contactId: '',
      color: PLAYER_COLORS[0],
      cash: START_CASH,
      pos: 0,
      jail: 0,
      freeRent: 0,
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
        cash: oppCash,
        pos: 0,
        jail: 0,
        freeRent: 0,
        bankrupt: false
      });
    });
    const startIdx = Math.floor(rngValue(rng) * players.length);
    const game = {
      phase: players.length >= 2 ? 'play' : 'over',
      map: map,
      diff: diff,
      turnLimit: Math.max(0, Math.min(999, Math.trunc(Number(opts.turnLimit) || 0))),
      players: players,
      owners: {},
      levels: {},
      mortgaged: {},
      eventDecks: {},
      tradeTrust: {},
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
    const tiles = groupTiles(group, game);
    if (!tiles.length) return false;
    return tiles.every(function (t) { return game.owners[t.i] === playerIdx; });
  }
  function levelOf(game, tileIdx) {
    return clampNum(game.levels && game.levels[tileIdx], 0, MAX_LEVEL, 0);
  }
  function stationRent(count) {
    const n = Math.max(0, Math.trunc(Number(count) || 0));
    if (!n) return 0;
    return STATION_RENTS[Math.min(n, STATION_RENTS.length - 1)];
  }
  function rentScaleRand(game, rent) {
    const rnd = game && game.rand;
    if (!rnd || !(rent > 0)) return Math.round(rent / 10) * 10;
    let mul = 1;
    if (rnd.modeId === 'rentUp') mul *= 1.5;
    if (rnd.eventId === 'rentDown') mul *= 0.7;
    return Math.round(rent * mul / 10) * 10;
  }
  function rentForLevel(game, tileIdx, level) {
    const tile = tileAt(tileIdx, game);
    if (!tile || !isBuyable(tile)) return 0;
    if (game && game.mortgaged && game.mortgaged[tileIdx]) return 0;
    if (tile.type === 'station') {
      const owner = game && game.owners ? game.owners[tileIdx] : undefined;
      if (owner == null) return 0;
      const count = stationTiles(game).filter(function (t) { return game.owners[t.i] === owner; }).length;
      return rentScaleRand(game, stationRent(count));
    }
    const lvl = clampNum(level, 0, MAX_LEVEL, 0);
    let rent = tile.baseRent * LEVEL_MULT[lvl] * RENT_SCALE;
    const owner = game && game.owners ? game.owners[tileIdx] : undefined;
    if (owner != null && ownsGroup(game, owner, tile.group)) rent *= 1.5;
    return rentScaleRand(game, rent);
  }
  function rentOf(game, tileIdx) {
    const tile = tileAt(tileIdx, game);
    if (!tile || !isBuyable(tile)) return 0;
    const owner = game.owners && game.owners[tileIdx];
    if (owner == null) return 0;
    return rentForLevel(game, tileIdx, levelOf(game, tileIdx));
  }
  function upgradeCost(tileIdx, x) {
    const tile = tileAt(tileIdx, x);
    return tile && tile.type === 'prop' ? tile.upgrade : 0;
  }
  function sellQuote(game, tileIdx) {
    const tile = tileAt(tileIdx, game);
    if (!tile || !isBuyable(tile)) return 0;
    if (!game || !game.owners || game.owners[tileIdx] == null) return 0;
    const invested = Math.max(0, Number(tile.price) || 0) + levelOf(game, tileIdx) * Math.max(0, Number(tile.upgrade) || 0);
    return Math.round(invested * 0.6 / 10) * 10;
  }
  function mortgageQuote(game, tileIdx) {
    const tile = tileAt(tileIdx, game);
    if (!tile || !isBuyable(tile)) return 0;
    const invested = Math.max(0, Number(tile.price) || 0) + levelOf(game, tileIdx) * Math.max(0, Number(tile.upgrade) || 0);
    return Math.round(invested * 0.5 / 10) * 10;
  }
  function redeemQuote(game, tileIdx) {
    return Math.round(mortgageQuote(game, tileIdx) * 1.1 / 10) * 10;
  }
  function isMortgaged(game, tileIdx) { return !!(game && game.mortgaged && game.mortgaged[tileIdx]); }
  function mortgageProperty(game, playerIdx, tileIdx) {
    const p = game && game.players && game.players[playerIdx];
    const tile = tileAt(tileIdx, game);
    if (!p || p.bankrupt || !tile || !isBuyable(tile) || game.owners[tileIdx] !== playerIdx || isMortgaged(game, tileIdx)) return 0;
    const amount = mortgageQuote(game, tileIdx);
    if (amount <= 0) return 0;
    if (!game.mortgaged) game.mortgaged = {};
    game.mortgaged[tileIdx] = true;
    p.cash += amount;
    log(game, p.name + ' 抵押了「' + tile.name + '」，获得 ' + amount + ' 元（期间不收租）。');
    return amount;
  }
  function redeemProperty(game, playerIdx, tileIdx) {
    const p = game && game.players && game.players[playerIdx];
    const tile = tileAt(tileIdx, game);
    if (!p || p.bankrupt || !tile || !isBuyable(tile) || game.owners[tileIdx] !== playerIdx || !isMortgaged(game, tileIdx)) return false;
    const cost = redeemQuote(game, tileIdx);
    if (p.cash < cost) return false;
    p.cash -= cost;
    delete game.mortgaged[tileIdx];
    log(game, p.name + ' 赎回「' + tile.name + '」，支付 ' + cost + ' 元。');
    return true;
  }
  function tradeQuote(game, tileIdx) {
    const tile = tileAt(tileIdx, game);
    if (!tile || !isBuyable(tile)) return 0;
    const invested = Math.max(0, Number(tile.price) || 0) + levelOf(game, tileIdx) * Math.max(0, Number(tile.upgrade) || 0);
    return Math.round(invested * 1.5 / 10) * 10;
  }
  function aiAcceptTrade(game, sellerIdx, tileIdx, price, rng) {
    const seller = game && game.players && game.players[sellerIdx];
    const tile = tileAt(tileIdx, game);
    if (!seller || seller.bankrupt || !tile || game.owners[tileIdx] !== sellerIdx) return false;
    const base = Math.max(1, Number(tile.price) || 0);
    const offer = Math.max(0, Number(price) || 0);
    let chance = 0.35;
    if (offer >= tradeQuote(game, tileIdx)) chance += 0.25;
    if (offer >= base * 2) chance += 0.2;
    if (tile.type === 'prop' && ownsGroup(game, sellerIdx, tile.group)) chance -= 0.45;
    if (seller.cash < 300) chance += 0.35;
    if (isMortgaged(game, tileIdx)) chance += 0.3;
    const trust = Math.max(-3, Math.min(3, Number(game.tradeTrust && game.tradeTrust[sellerIdx]) || 0));
    chance += trust * 0.08;
    return rngValue(rng) < Math.max(0.05, Math.min(0.95, chance));
  }
  function executeTrade(game, buyerIdx, sellerIdx, tileIdx, price) {
    const buyer = game && game.players && game.players[buyerIdx];
    const seller = game && game.players && game.players[sellerIdx];
    const tile = tileAt(tileIdx, game);
    if (!buyer || !seller || !tile || game.owners[tileIdx] !== sellerIdx) return false;
    const cost = Math.max(0, Math.round(Number(price) || 0));
    if (buyer.cash < cost) return false;
    buyer.cash -= cost;
    seller.cash += cost;
    game.owners[tileIdx] = buyerIdx;
    if (game.mortgaged) delete game.mortgaged[tileIdx];
    if (!game.tradeTrust) game.tradeTrust = {};
    game.tradeTrust[sellerIdx] = Math.min(3, (Number(game.tradeTrust[sellerIdx]) || 0) + 1);
    log(game, buyer.name + ' 以 ' + cost + ' 元向 ' + seller.name + ' 买下了「' + tile.name + '」。');
    return true;
  }
  function botTradeOffer(game, aiIdx, rng) {
    if (!game || game.phase !== 'play' || game.pending) return null;
    const ai = game.players && game.players[aiIdx];
    if (!ai || ai.isUser || ai.bankrupt) return null;
    if (rngValue(rng) > 0.26) return null;
    const cand = [];
    Object.keys(game.owners || {}).forEach(function (k) {
      const ti = Number(k);
      if (game.owners[ti] !== 0) return;
      const tile = tileAt(ti, game);
      if (!tile || !isBuyable(tile)) return;
      let want = 0;
      if (tile.type === 'prop') {
        const mates = groupTiles(tile.group, game).filter(function (t) { return t.i !== ti; });
        if (mates.some(function (t) { return game.owners[t.i] === aiIdx; })) want += 2;
      }
      const price = Math.max(10, Math.round(tradeQuote(game, ti) * (1 + rngValue(rng) * 0.2) / 10) * 10);
      if (ai.cash < price) return;
      cand.push({ tile: ti, price: price, want: want });
    });
    if (!cand.length) return null;
    cand.sort(function (a, b) { return b.want - a.want; });
    const pick = cand[Math.floor(rngValue(rng) * Math.min(cand.length, 3))] || cand[0];
    return { type: 'tradeOffer', player: 0, from: aiIdx, tile: pick.tile, price: pick.price };
  }
  function sellProperty(game, playerIdx, tileIdx) {
    const p = game && game.players && game.players[playerIdx];
    const tile = tileAt(tileIdx, game);
    if (!p || p.bankrupt || !tile || !isBuyable(tile)) return 0;
    if (!game.owners || game.owners[tileIdx] !== playerIdx) return 0;
    const amount = sellQuote(game, tileIdx);
    if (amount <= 0) return 0;
    delete game.owners[tileIdx];
    if (game.levels) delete game.levels[tileIdx];
    if (game.mortgaged) delete game.mortgaged[tileIdx];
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
      const tile = tileAt(k, game);
      if (!tile) return;
      sum += Math.max(0, Number(tile.price) || 0);
      sum += levelOf(game, k) * Math.max(0, Number(tile.upgrade) || 0);
    });
    return Math.round(sum);
  }

  /* 返回这一格是否需要玩家/联系人做买地或升级决定（仅看钱够不够，不替玩家判断值不值） */
  function decisionFor(game, playerIdx, tileIdx) {
    const tile = tileAt(tileIdx, game);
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
        const nm = tileName(k, game);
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

  function buyProperty(game, playerIdx, tileIdx, priceOverride) {
    const tile = tileAt(tileIdx, game);
    const p = game.players && game.players[playerIdx];
    if (!tile || !isBuyable(tile) || !p || p.bankrupt) return false;
    if (game.owners[tileIdx] != null) return false;
    const cost = priceOverride != null ? Math.max(0, Math.round(Number(priceOverride) || 0)) : tile.price;
    if (p.cash < cost) return false;
    p.cash -= cost;
    game.owners[tileIdx] = playerIdx;
    game.levels[tileIdx] = 0;
    if (game.mortgaged) delete game.mortgaged[tileIdx];
    log(game, p.name + ' 买下了「' + tile.name + '」（-' + cost + ' 元）。');
    if (tile.type === 'prop' && ownsGroup(game, playerIdx, tile.group)) {
      log(game, p.name + ' 集齐了「' + tile.group + '」组地块，租金 ×1.5。');
    } else if (tile.type === 'station') {
      const count = stationTiles(game).filter(function (t) { return game.owners[t.i] === playerIdx; }).length;
      if (count >= 2) log(game, p.name + ' 集齐 ' + count + ' 座车站，车站租金升到 ' + stationRent(count) + ' 元。');
    }
    return true;
  }

  function upgradeProperty(game, playerIdx, tileIdx) {
    const tile = tileAt(tileIdx, game);
    const p = game.players && game.players[playerIdx];
    if (!tile || tile.type !== 'prop' || !p || p.bankrupt) return false;
    if (game.owners[tileIdx] !== playerIdx || isMortgaged(game, tileIdx)) return false;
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
    { id: 'home', type: 'start', amount: 0, title: '顺路回家', text: '顺路回到起点，领取 ' + (PASS_GO + STOP_BONUS) + ' 元。' },
    { id: 'ride', type: 'step', steps: 3, title: '搭上顺风车', text: '搭上顺风车，前进 3 格。' },
    { id: 'collect', type: 'collect', amount: 200, title: '收租日', text: '向大家各收了 200 元份子钱。' },
    { id: 'treat', type: 'treat', amount: 150, title: '请大家喝奶茶', text: '请大家喝奶茶，每人 150 元。' },
    { id: 'back', type: 'back', steps: 3, title: '走错路了', text: '往回走了 3 格。' },
    { id: 'station', type: 'goto', target: 'station', title: '搭上列车', text: '前往最近的车站。' },
    { id: 'jail', type: 'jail', title: '违章罚款', text: '被巡警带去监狱，下回合暂停。' },
    { id: 'free', type: 'free', title: '免租券', text: '获得一张免租券，下次付租免单。' },
    { id: 'ride5', type: 'step', steps: 5, title: '顺风车升级', text: '搭上快车，前进 5 格。' },
    { id: 'dividend', type: 'cash', amount: 400, title: '分红到账', text: '持有的小店分红到账，+400 元。' },
    { id: 'coffee', type: 'cash', amount: -200, title: '请喝咖啡', text: '请同事喝咖啡，花了 200 元。' }
  ];

  function drawEvent(rng) {
    return EVENTS[Math.floor(rngValue(rng) * EVENTS.length)] || null;
  }
  const EVENT_PILES = {
    chance: ['found', 'royalty', 'gift', 'dinner', 'repair', 'home', 'ride', 'collect'],
    fate: ['treat', 'back', 'station', 'jail', 'free', 'ride5', 'dividend', 'coffee']
  };
  function shuffledIds(ids, rng) {
    const arr = ids.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rngValue(rng) * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function drawPileEvent(game, pile, rng) {
    if (!game || typeof game !== 'object') return drawEvent(rng);
    const key = pile === 'fate' ? 'fate' : 'chance';
    if (!game.eventDecks || typeof game.eventDecks !== 'object') game.eventDecks = {};
    let deck = game.eventDecks[key] && typeof game.eventDecks[key] === 'object' ? game.eventDecks[key] : null;
    if (!deck) deck = game.eventDecks[key] = { deck: [], discard: [] };
    if (!Array.isArray(deck.deck)) deck.deck = [];
    if (!Array.isArray(deck.discard)) deck.discard = [];
    if (!deck.deck.length) {
      deck.deck = deck.discard.length ? shuffledIds(deck.discard, rng) : shuffledIds(EVENT_PILES[key], rng);
      deck.discard = [];
    }
    const id = deck.deck.shift();
    const ev = eventById(id) || drawEvent(rng);
    if (ev) deck.discard.push(ev.id);
    return ev;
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
    let movedTo = null, movedFrom = null, skipLanding = false;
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
      movedFrom = p.pos;
      p.pos = 0;
      p.cash += PASS_GO;
      movedTo = p.pos;
      log(game, '抽到「' + ev.title + '」：' + ev.text);
    } else if (ev.type === 'step') {
      movedFrom = p.pos;
      const moved = moveBy(p.pos, ev.steps, game);
      p.pos = moved.pos;
      movedTo = p.pos;
      if (moved.passedStart) p.cash += PASS_GO;
      log(game, '抽到「' + ev.title + '」：' + ev.text + (moved.passedStart ? '，经过起点 +' + PASS_GO + ' 元。' : ''));
    } else if (ev.type === 'back') {
      const len = boardOf(game).length;
      const steps = Math.max(1, Math.trunc(Number(ev.steps) || 1));
      movedFrom = p.pos;
      p.pos = ((p.pos - steps) % len + len) % len;
      movedTo = p.pos;
      log(game, '抽到「' + ev.title + '」：' + ev.text);
    } else if (ev.type === 'goto') {
      const board = boardOf(game);
      const target = String(ev.target || '');
      let dest = -1;
      if (target === 'start') dest = 0;
      else if (target === 'station') {
        for (let s = 1; s <= board.length; s++) {
          const idx = (p.pos + s) % board.length;
          if (board[idx] && board[idx].type === 'station') { dest = idx; break; }
        }
      }
      if (dest >= 0) {
        const passed = target === 'station' && dest <= p.pos && p.pos !== dest;
        movedFrom = p.pos;
        p.pos = dest;
        movedTo = p.pos;
        if (passed) p.cash += PASS_GO;
        log(game, '抽到「' + ev.title + '」：' + ev.text + (passed ? '，经过起点 +' + PASS_GO + ' 元。' : ''));
      } else {
        log(game, '抽到「' + ev.title + '」：' + ev.text + '（没有可去的目标）');
      }
    } else if (ev.type === 'jail') {
      movedFrom = p.pos;
      p.pos = jailIndex(game);
      p.jail = 1;
      movedTo = p.pos;
      skipLanding = true;
      log(game, '抽到「' + ev.title + '」：' + ev.text);
    } else if (ev.type === 'free') {
      p.freeRent = Math.max(0, Math.trunc(Number(p.freeRent) || 0)) + 1;
      log(game, '抽到「' + ev.title + '」：' + ev.text);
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
    return {
      applied: true, deferred: false, ev: ev,
      movedFrom: movedFrom, movedTo: movedTo, skipLanding: skipLanding
    };
  }
  function applyEvent(game, playerIdx, rng, opts) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    const ev = drawEvent(fn);
    if (!ev) return null;
    applyEventDef(game, playerIdx, ev, Object.assign({}, opts || {}, { rng: fn }));
    return ev;
  }

  /* 联系人操作：只掷随机数，不做任何策略判断 */
  function botWantsBuy(rng, game) {
    const cfg = diffCfg(game);
    const greedy = !!(game && game.rand && game.rand.modeId === 'greedy');
    const p = greedy ? Math.min(1, Math.max(0.9, cfg.buyPct)) : cfg.buyPct;
    return rngValue(rng) < p;
  }
  function botWantsUpgrade(rng, game) {
    const cfg = diffCfg(game);
    const greedy = !!(game && game.rand && game.rand.modeId === 'greedy');
    const p = greedy ? Math.min(1, Math.max(0.8, cfg.upgradePct)) : cfg.upgradePct;
    return rngValue(rng) < p;
  }

  function finishByWorth(game) {
    if (!game || game.phase === 'over') return true;
    const active = [];
    game.players.forEach(function (p, i) { if (p && !p.bankrupt) active.push(i); });
    let best = active.length ? active[0] : 0;
    active.forEach(function (i) { if (netWorth(game, i) > netWorth(game, best)) best = i; });
    log(game, '达到行动上限，按总资产结算：' + (game.players[best] ? game.players[best].name : '') + ' 获胜。');
    return finish(game, best);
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
    const limit = Math.max(0, Math.trunc(Number(game.turnLimit) || 0));
    if (limit > 0 && game.turnCount >= limit && game.phase === 'play') finishByWorth(game);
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
    MAPS: MAPS,
    MAP_IDS: MAP_IDS,
    EVENTS: EVENTS,
    GROUPS: { A: ['A'], B: ['B'], C: ['C'], D: ['D'], E: ['E'], F: ['F'], G: ['G'], H: ['H'], I: ['I'], J: ['J'] },
    GROUP_COLORS: GROUP_COLORS,
    PLAYER_COLORS: PLAYER_COLORS,
    START_CASH: START_CASH,
    PASS_GO: PASS_GO,
    STOP_BONUS: STOP_BONUS,
    TAX: TAX,
    RENT_SCALE: RENT_SCALE,
    MAX_LEVEL: MAX_LEVEL,
    MAX_PLAYERS: MAX_PLAYERS,
    BOT: BOT,
    DIFFS: DIFFS,
    normalizeDiff: normalizeDiff,
    diffCfg: diffCfg,
    normalizeMapId: normalizeMapId,
    mapOf: mapOf,
    boardOf: boardOf,
    boardSize: boardSize,
    tilePos: tilePos,
    tileAt: tileAt,
    tileName: tileName,
    tileIndexByType: tileIndexByType,
    jailIndex: jailIndex,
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
    mortgageQuote: mortgageQuote,
    redeemQuote: redeemQuote,
    isMortgaged: isMortgaged,
    mortgageProperty: mortgageProperty,
    redeemProperty: redeemProperty,
    tradeQuote: tradeQuote,
    aiAcceptTrade: aiAcceptTrade,
    executeTrade: executeTrade,
    sellProperty: sellProperty,
    autoRaise: autoRaise,
    netWorth: netWorth,
    decisionFor: decisionFor,
    charge: charge,
    buyProperty: buyProperty,
    upgradeProperty: upgradeProperty,
    drawEvent: drawEvent,
    eventById: eventById,
    EVENT_PILES: EVENT_PILES,
    drawPileEvent: drawPileEvent,
    botTradeOffer: botTradeOffer,
    eventRequired: eventRequired,
    applyEventDef: applyEventDef,
    applyEvent: applyEvent,
    botWantsBuy: botWantsBuy,
    botWantsUpgrade: botWantsUpgrade,
    endTurn: endTurn,
    beginTurn: beginTurn,
    checkOver: checkOver,
    finishByWorth: finishByWorth,
    log: log
  };
});
