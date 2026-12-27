#!/usr/bin/env node
/* 迷宫纯规则单测：node tools/test-maze.js（不依赖浏览器 / 第三方包） */
'use strict';
const M = require('../src/home/maze.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}
function isAdjacent(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1; }
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function openStats(g) {
  const n = g.length;
  let cells = 0, edges = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (g[y][x] !== 0) continue;
      cells++;
      if (x + 1 < n && g[y][x + 1] === 0) edges++;
      if (y + 1 < n && g[y + 1][x] === 0) edges++;
    }
  }
  return { cells: cells, edges: edges };
}

console.log('地图配置');
['small', 'medium', 'large'].forEach(function (id) {
  const m = M.MAPS[id];
  ok(id + ' 已配置且尺寸递增', !!m && m.n === (id === 'small' ? 15 : id === 'medium' ? 21 : 25));
});
ok('未知地图回退到默认', M.normalizeMap('nope') === M.DEFAULT_MAP && M.normalizeMap('large') === 'large');
ok('mapInfo 回退默认', M.mapInfo('x').id === M.DEFAULT_MAP);

console.log('迷宫生成');
[11, 15, 19].forEach(function (n) {
  const g = M.makeMaze(n);
  ok(n + '×' + n + ' 尺寸正确', g.length === n && g.every(function (row) { return row.length === n; }));
  ok(n + '×' + n + ' 起点与终点可走', g[1][1] === 0 && g[n - 2][n - 2] === 0);
  ok(n + '×' + n + ' 外圈是墙', g[0].every(function (v) { return v === 1; }) && g[n - 1].every(function (v) { return v === 1; }) && g.every(function (row) { return row[0] === 1 && row[n - 1] === 1; }));
  const p = M.bfs(g, 1, 1, n - 2, n - 2);
  ok(n + '×' + n + ' 存在从起点到终点的路径', p.length > 1 && p[0].x === 1 && p[0].y === 1 && p[p.length - 1].x === n - 2 && p[p.length - 1].y === n - 2);
  let valid = true;
  for (let i = 0; i < p.length; i++) {
    if (g[p[i].y][p[i].x] !== 0) valid = false;
    if (i && !isAdjacent(p[i - 1], p[i])) valid = false;
  }
  ok(n + '×' + n + ' 路径每一步相邻且不穿墙', valid);
});

console.log('复杂地图（空厅 + 环路 + 双起点）');
['small', 'medium', 'large'].forEach(function (id) {
  const m = M.MAPS[id];
  const g = M.makeMaze(m.n, { braid: m.braid, rooms: m.rooms, rand: seeded(m.n * 97 + 13) });
  const spots = M.startSpots(g);
  ok(id + ' 起点与出口都不同且可走',
    g[spots.me.y][spots.me.x] === 0 &&
    g[spots.ta.y][spots.ta.x] === 0 &&
    g[spots.exit.y][spots.exit.x] === 0 &&
    !(spots.me.x === spots.ta.x && spots.me.y === spots.ta.y) &&
    !(spots.me.x === spots.exit.x && spots.me.y === spots.exit.y) &&
    !(spots.ta.x === spots.exit.x && spots.ta.y === spots.exit.y));
  ok(id + ' 两人都能走到中央出口',
    M.bfs(g, spots.me.x, spots.me.y, spots.exit.x, spots.exit.y).length > 1 &&
    M.bfs(g, spots.ta.x, spots.ta.y, spots.exit.x, spots.exit.y).length > 1);
  const st = openStats(g);
  ok(id + ' 带环路（开放连通边多于树）', st.edges > st.cells - 1);
});

console.log('空厅比纯迷宫更大、带环路');
const perfect = M.makeMaze(21, { braid: 0, rooms: 0, rand: seeded(20261227) });
const rich = M.makeMaze(21, { braid: 0.24, rooms: 2, rand: seeded(20261227) });
const pStat = openStats(perfect);
const rStat = openStats(rich);
ok('空厅 / 环路让可走格子更多', rStat.cells > pStat.cells);
ok('纯迷宫无环，特征图有环', pStat.edges === pStat.cells - 1 && rStat.edges > rStat.cells - 1);

console.log('BFS 最短路');
const grid = [
  [1, 1, 1, 1, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 1, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 1, 1]
];
const p1 = M.bfs(grid, 1, 1, 3, 3);
ok('简单迷宫最短路 5 格', p1.length === 5 && p1[0].x === 1 && p1[0].y === 1 && p1[4].x === 3 && p1[4].y === 3);
ok('最短路每步相邻', p1.every(function (c, i) { return i === 0 || isAdjacent(p1[i - 1], c); }));
ok('绕开中间墙', p1.every(function (c) { return !(c.x === 2 && c.y === 2); }));
ok('起点等于终点返回 1 格', M.bfs(grid, 1, 1, 1, 1).length === 1);
const blocked = [
  [1, 1, 1, 1, 1],
  [1, 0, 1, 0, 1],
  [1, 1, 1, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 1, 1]
];
ok('不可达返回空数组', M.bfs(blocked, 1, 1, 3, 1).length === 0);
ok('撞墙/越界路线不进入', M.bfs(grid, 0, 0, 3, 3).length === 0 && M.bfs(grid, -1, 1, 3, 3).length === 0);
ok('终点在墙上返回空', M.bfs(grid, 1, 1, 2, 2).length === 0);

console.log('邻居与 TA 自动走');
const nb = M.neighbors(grid, 1, 1);
ok('只返回相连的可走格', nb.length === 2 && nb.every(function (c) { return grid[c.y][c.x] === 0 && isAdjacent(c, { x: 1, y: 1 }); }));
ok('出口处自动走返回 null', M.autoStep(grid, { x: 3, y: 3 }, { x: 3, y: 3 }, null, function () { return 0; }) === null);
(function () {
  const m = M.MAPS.medium;
  const g = M.makeMaze(m.n, { braid: m.braid, rooms: m.rooms, rand: seeded(777) });
  const spots = M.startSpots(g);
  let pos = { x: spots.ta.x, y: spots.ta.y }, prev = null;
  let okAll = true, steps = 0;
  const noWander = function () { return 0.99; };
  while (!(pos.x === spots.exit.x && pos.y === spots.exit.y) && steps < m.n * m.n * 2) {
    const nx = M.autoStep(g, pos, spots.exit, prev, noWander);
    if (!nx || g[nx.y][nx.x] !== 0 || !isAdjacent(pos, nx)) { okAll = false; break; }
    prev = pos; pos = nx; steps++;
  }
  ok('TA 能沿最短路自动走到出口', okAll && pos.x === spots.exit.x && pos.y === spots.exit.y);
  const probe = M.autoStep(g, { x: spots.ta.x, y: spots.ta.y }, spots.exit, null, function () { return 0; });
  ok('岔路绕行也只走相邻可走格', !!probe && g[probe.y][probe.x] === 0 && isAdjacent(probe, spots.ta));
})();

console.log('接管判定');
ok('当前联系人更容易同意接管', M.takeoverChance(true) > M.takeoverChance(false));
ok('rollTakeover 边界正确',
  M.rollTakeover(true, function () { return 0; }) === true &&
  M.rollTakeover(true, function () { return 0.95; }) === false &&
  M.rollTakeover(false, function () { return 0.8; }) === false &&
  M.rollTakeover(false, function () { return 0.5; }) === true);

console.log('计时格式');
ok('不足一分钟', M.fmtTime(5500) === '05.5' && M.fmtTime(0) === '00.0');
ok('超过一分钟', M.fmtTime(90500) === '1:30.5' && M.fmtTime(60000) === '1:00.0');
ok('负数归零', M.fmtTime(-100) === '00.0');

console.log(failed ? '迷宫规则单测失败 ' + failed + ' 项' : '迷宫规则单测全部通过');
process.exit(failed ? 1 : 0);
