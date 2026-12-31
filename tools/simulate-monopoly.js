#!/usr/bin/env node
/* 大富翁自动模拟：跑随机对局统计时长 / 破产 / 胜率，用于调平衡。
   用法：node tools/simulate-monopoly.js [局数=1000] [最大回合=400] [地图=all|small|medium|large] [难度=all|easy|normal|hard]
   玩家座位按普通难度随机策略模拟，联系人按所选挑战难度行动。 */
'use strict';
const path = require('path');
const RULES_PATH = process.env.MONOPOLY_RULES
  ? path.resolve(process.env.MONOPOLY_RULES)
  : path.join(__dirname, '..', 'src', 'home', 'monopoly-rules.js');
const R = require(RULES_PATH);

const GAMES = Math.max(1, parseInt(process.argv[2], 10) || 1000);
const MAX_TURNS = Math.max(20, parseInt(process.argv[3], 10) || 400);
const MAP_ARG = String(process.argv[4] || 'all').toLowerCase();
const MAP_LIST = MAP_ARG === 'all' ? R.MAP_IDS.slice() : (R.MAPS[MAP_ARG] ? [MAP_ARG] : ['small']);
const DIFF_ARG = String(process.argv[5] || 'all').toLowerCase();
const diffId = function (id) { return id === 'easy' || id === 'normal' || id === 'hard' ? id : 'normal'; };
const DIFF_LIST = DIFF_ARG === 'all' ? ['easy', 'normal', 'hard'] : [diffId(DIFF_ARG)];
function botCtx(g, idx) {
  /* 玩家座位用普通档策略，联系人用本局难度策略 */
  return idx === 0 ? { diff: 'normal', rand: g.rand } : g;
}

function resolveLanding(g, idx) {
  const p = g.players[idx];
  if (!p || p.bankrupt || g.phase === 'over') return;
  const tile = R.tileAt(p.pos, g);
  if (!tile) return;
  if (tile.type === 'prop' || tile.type === 'station') {
    const owner = g.owners[tile.i];
    if (owner == null) {
      if (p.cash >= tile.price && R.botWantsBuy(Math.random, botCtx(g, idx))) R.buyProperty(g, idx, tile.i);
      return;
    }
    if (owner === idx) {
      if (tile.type === 'prop' && R.levelOf(g, tile.i) < R.MAX_LEVEL && p.cash >= tile.upgrade && R.botWantsUpgrade(Math.random, botCtx(g, idx))) {
        R.upgradeProperty(g, idx, tile.i);
      }
      return;
    }
    const rent = R.rentOf(g, tile.i);
    if (p.freeRent > 0) { p.freeRent -= 1; return; }
    if (p.cash < rent) R.autoRaise(g, idx, rent, Math.random);
    R.charge(g, idx, rent, owner);
    return;
  }
  if (tile.type === 'tax') {
    if (p.cash < R.TAX) R.autoRaise(g, idx, R.TAX, Math.random);
    R.charge(g, idx, R.TAX, null);
    return;
  }
  if (tile.type === 'chance' || tile.type === 'fate') {
    R.applyEvent(g, idx, Math.random);
    return;
  }
  if (tile.type === 'police') {
    p.pos = R.jailIndex(g);
    p.jail = 1;
    return;
  }
  if (tile.type === 'start') {
    p.cash += 300;
  }
}

function simulateOne(playerCount, mapId, diff) {
  const opponents = [];
  for (let i = 1; i < playerCount; i++) opponents.push({ name: '对手' + i, contactId: 'c' + i });
  const g = R.createGame(opponents, { userName: '我', now: 1, rng: Math.random, map: mapId, diff: diff });
  /* 模拟里所有座位都按联系人随机规则行动（买地 72% / 升级 55% / 缺钱随机卖地） */
  g.players.forEach(function (p) { p.isUser = false; });
  let turns = 0;
  while (g.phase === 'play' && turns < MAX_TURNS) {
    turns++;
    const bt = R.beginTurn(g);
    if (g.phase === 'over') break;
    if (bt.skipped) continue;
    const idx = g.turnIndex;
    const p = g.players[idx];
    if (!p || p.bankrupt) { R.endTurn(g); continue; }
    const dice = R.rollDice(Math.random);
    const steps = dice[0] + dice[1];
    const moved = R.moveBy(p.pos, steps, g);
    p.pos = moved.pos;
    if (moved.passedStart) p.cash += R.PASS_GO;
    resolveLanding(g, idx);
    if (g.phase === 'over') break;
    R.endTurn(g);
  }
  const timedOut = g.phase !== 'over';
  let winner = g.winner;
  if (timedOut) {
    winner = 0;
    g.players.forEach(function (p, i) {
      if (!p.bankrupt && R.netWorth(g, i) > R.netWorth(g, winner)) winner = i;
    });
  }
  /* 不变量校验：负现金 / 越界位置 / 非法地产归属一旦出现直接报错 */
  const board = R.boardOf(g);
  g.players.forEach(function (p) {
    if (!isFinite(p.cash) || p.cash < 0) throw new Error('invalid cash: ' + p.cash);
    if (!(p.pos >= 0 && p.pos < board.length)) throw new Error('invalid pos: ' + p.pos);
  });
  Object.keys(g.owners || {}).forEach(function (k) {
    const ti = Number(k);
    if (!(ti >= 0 && ti < board.length) || !R.isBuyable(board[ti])) throw new Error('invalid owner tile: ' + k);
    const oi = g.owners[k];
    if (!(oi >= 0 && oi < g.players.length) || g.players[oi].bankrupt) throw new Error('invalid owner player: ' + oi);
  });
  return {
    turns: turns,
    turnCount: Number(g.turnCount) || 0,
    timedOut: timedOut,
    winner: winner,
    bankrupt: g.players.filter(function (p) { return p.bankrupt; }).length,
    netWorths: g.players.map(function (p, i) { return R.netWorth(g, i); })
  };
}

function stats(arr, pick) {
  const xs = arr.map(pick).sort(function (a, b) { return a - b; });
  const n = xs.length || 1;
  const sum = xs.reduce(function (a, b) { return a + b; }, 0);
  return {
    avg: sum / n,
    p50: xs[Math.floor(n * 0.5)],
    p90: xs[Math.floor(n * 0.9)],
    max: xs[n - 1]
  };
}

function run(playerCount, mapId, diff) {
  const games = [];
  for (let i = 0; i < GAMES; i++) games.push(simulateOne(playerCount, mapId, diff));
  const turns = stats(games, function (x) { return x.turns; });
  const timeouts = games.filter(function (x) { return x.timedOut; }).length;
  const seats = new Array(playerCount).fill(0);
  let bankruptTotal = 0;
  games.forEach(function (x) { seats[x.winner]++; bankruptTotal += x.bankrupt; });
  const seatPct = seats.map(function (n) { return (n / GAMES * 100).toFixed(1) + '%'; });
  console.log(
    '[' + R.DIFFS[diff].label + '档 ' + R.MAPS[mapId].name + ' ' + R.MAPS[mapId].size + '×' + R.MAPS[mapId].size + ' / ' + R.MAPS[mapId].tiles.length + ' 格] ' +
    playerCount + ' 人局 × ' + GAMES + '：' +
    '回合数 平均 ' + turns.avg.toFixed(1) + ' / 中位 ' + turns.p50 + ' / P90 ' + turns.p90 + ' / 最长 ' + turns.max +
    '；人均行动 ' + (turns.avg / playerCount).toFixed(1) + ' 次' +
    '；超时 ' + timeouts + '（' + (timeouts / GAMES * 100).toFixed(2) + '%）' +
    '；平均破产 ' + (bankruptTotal / GAMES).toFixed(2) + ' 人' +
    '；各座位胜率 ' + seatPct.join(' / ')
  );
  return { playerCount: playerCount, games: games, turns: turns, timeouts: timeouts };
}

console.log('大富翁随机模拟（玩家按普通随机策略，联系人按所选难度：买地 / 升级概率与起始现金随难度变化）');
console.log('初始现金 ¥' + R.START_CASH + ' · 经过起点 +¥' + R.PASS_GO + ' · 所得税 ¥' + R.TAX + ' · 租金倍率 ×' + R.RENT_SCALE + ' · 最大回合 ' + MAX_TURNS);
DIFF_LIST.forEach(function (diff) {
  console.log('— ' + R.DIFFS[diff].label + '难度：联系人起始 ¥' + Math.round(R.START_CASH * R.DIFFS[diff].startMul) + ' / 买地 ' + Math.round(R.DIFFS[diff].buyPct * 100) + '% / 升级 ' + Math.round(R.DIFFS[diff].upgradePct * 100) + '%');
  MAP_LIST.forEach(function (mapId) {
    for (let pc = 2; pc <= 4; pc++) run(pc, mapId, diff);
  });
});
console.log('不变量校验通过（现金非负 / 位置有效 / 地产归属合法）');
