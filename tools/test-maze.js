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
  ok(id + ' 已配置且尺寸递增', !!m && m.n === (id === 'small' ? 15 : id === 'medium' ? 21 : 25) &&
    Array.isArray(m.sizes) && m.sizes.length >= 3 && m.sizes.indexOf(m.n) >= 0 &&
    m.sizes.every(function (v, i) { return v % 2 === 1 && (i === 0 || v > m.sizes[i - 1]); }));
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
(function () {
  const lv = M.makeLevel('large', { seed: 7919 });
  const trail = [{ x: lv.spots.ta.x, y: lv.spots.ta.y }];
  let pos = trail[0], prev = null, steps = 0;
  while ((pos.x !== lv.exit.x || pos.y !== lv.exit.y) && steps < 4000) {
    const nx = M.autoStep(lv.grid, pos, lv.exit, prev, function () { return 0; }, { recent: trail });
    if (!nx || lv.grid[nx.y][nx.x] !== 0 || !isAdjacent(pos, nx)) break;
    prev = pos; pos = nx; trail.push({ x: nx.x, y: nx.y }); steps++;
  }
  ok('rand=0 岔路绕行不会死循环', pos.x === lv.exit.x && pos.y === lv.exit.y && steps < 4000);
})();

console.log('接管判定');
ok('当前联系人更容易同意接管', M.takeoverChance(true) > M.takeoverChance(false));
ok('rollTakeover 边界正确',
  M.rollTakeover(true, function () { return 0; }) === true &&
  M.rollTakeover(true, function () { return 0.95; }) === false &&
  M.rollTakeover(false, function () { return 0.8; }) === false &&
  M.rollTakeover(false, function () { return 0.5; }) === true);

console.log('随机地貌与完整关卡（21 种地貌 × 随机尺寸）');
ok('配置了 21 种不同地貌', M.STYLE_ORDER.length === 21 && M.STYLE_ORDER.every(function (id) { return !!M.STYLES[id]; }));
(function () {
  let allValid = true, allConnected = true, allKeys = true, allLocked = true, allSeen = true, allLimit = true;
  const mapIds = ['small', 'medium', 'large'];
  M.STYLE_ORDER.forEach(function (style, si) {
    mapIds.forEach(function (id, mi) {
      const lv = M.makeLevel(id, { seed: (mi + 1) * 101 + si * 37, style: style });
      const g = lv.grid, n = g.length, sp = lv.spots;
      if (lv.style !== style || M.MAPS[id].sizes.indexOf(n) < 0) allValid = false;
      if (g[1][1] !== 0 || g[n - 2][n - 2] !== 0) allValid = false;
      if (!(g[0].every(function (v) { return v === 1; }) && g[n - 1].every(function (v) { return v === 1; }) &&
            g.every(function (row) { return row[0] === 1 && row[n - 1] === 1; }))) allValid = false;
      const reach = M.distMap(g, 1, 1);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] === 0 && reach[y][x] < 0) allConnected = false;
      if (lv.keys.length !== M.MAPS[id].keys) allKeys = false;
      if (M.unlocked(lv)) allLocked = false;
      lv.keys.forEach(function (k) {
        if (g[k.y][k.x] !== 0 || (k.x === sp.exit.x && k.y === sp.exit.y) || k.taken) allValid = false;
        if (!M.bfs(g, sp.me.x, sp.me.y, k.x, k.y).length || !M.bfs(g, sp.ta.x, sp.ta.y, k.x, k.y).length) allValid = false;
      });
      if (!M.bfs(g, sp.me.x, sp.me.y, sp.exit.x, sp.exit.y).length || !M.bfs(g, sp.ta.x, sp.ta.y, sp.exit.x, sp.exit.y).length) allValid = false;
      if (sp.me.x === sp.exit.x && sp.me.y === sp.exit.y) allValid = false;
      if (sp.ta.x === sp.exit.x && sp.ta.y === sp.exit.y) allValid = false;
      const t1 = M.pickTarget(g, sp.me.x, sp.me.y, lv.keys, lv.exit);
      if (!lv.keys.some(function (k) { return k.x === t1.x && k.y === t1.y; })) allValid = false;
      lv.keys.forEach(function (k) { k.taken = true; });
      if (!M.unlocked(lv)) allLocked = false;
      const t2 = M.pickTarget(g, sp.me.x, sp.me.y, lv.keys, lv.exit);
      if (t2.x !== lv.exit.x || t2.y !== lv.exit.y) allValid = false;
      let seenCount = 0;
      lv.seen.forEach(function (row) { row.forEach(function (v) { seenCount += v; }); });
      if (!(seenCount > 0 && seenCount < n * n)) allSeen = false;
      if (!lv.seen[sp.me.y][sp.me.x] || !lv.seen[sp.ta.y][sp.ta.x]) allSeen = false;
      if (!(lv.limitMs >= 35000 && lv.limitMs <= 600000)) allLimit = false;
    });
  });
  ok('21 种地貌 × 三档随机尺寸都能生成连通的完整迷宫', allValid && allConnected);
  ok('每关都放齐钥匙并锁住出口，拿齐后解锁', allKeys && allLocked);
  ok('开局迷雾只点亮起点周围', allSeen);
  ok('限时按实际路线长度计算在合理区间', allLimit);
})();
(function () {
  ['small', 'medium', 'large'].forEach(function (id) {
    const info = M.MAPS[id];
    const lv = M.makeLevel(id, { seed: 7919 });
    const scale = Math.max(0.75, Math.min(1.45, lv.grid.length / info.n));
    const target = info.timeLimit * scale;
    ok(id + ' 限时接入地图 timeLimit 且在区间内',
      lv.limitMs >= Math.round(target * 0.62) && lv.limitMs <= Math.round(target * 1.45));
  });
  const lv = M.makeLevel('large', { seed: 20261228 });
  const all = lv.keys.map(function (k) { return { x: k.x, y: k.y, taken: false }; });
  const none = all.map(function (k) { return { x: k.x, y: k.y, taken: true }; });
  const withKeys = M.estimateLimitMs(lv.grid, lv.spots, all);
  const noKeys = M.estimateLimitMs(lv.grid, lv.spots, none);
  ok('合作路线限时随剩余钥匙增加', withKeys >= noKeys && lv.keys.every(function (k) { return all.length === lv.keys.length; }));
})();
(function () {
  ['small', 'medium', 'large'].forEach(function (id) {
    const styles = {}, grids = {}, sizes = {};
    for (let seed = 1; seed <= 40; seed++) {
      const lv = M.makeLevel(id, { seed: seed * 7919 });
      styles[lv.style] = 1;
      sizes[lv.grid.length] = 1;
      grids[lv.grid.map(function (r) { return r.join(''); }).join('|')] = 1;
    }
    ok(id + ' 40 个种子覆盖至少 12 种地貌', Object.keys(styles).length >= 12);
    ok(id + ' 40 个种子覆盖至少 3 种尺寸', Object.keys(sizes).length >= 3);
    ok(id + ' 40 个种子生成至少 38 张不同地图', Object.keys(grids).length >= 38);
  });
  const base = M.makeLevel('medium', { seed: 777 });
  const next = M.makeLevel('medium', { seed: 778, avoidStyle: base.style, avoidSize: base.grid.length });
  ok('连续两局不重复地貌和尺寸', next.style !== base.style && next.grid.length !== base.grid.length);
  const a = M.makeLevel('medium', { seed: 12345, style: 'pillars' });
  const b = M.makeLevel('medium', { seed: 12345, style: 'pillars' });
  const c = M.makeLevel('medium', { seed: 12346, style: 'pillars' });
  ok('同种子同地貌生成同一张地图', JSON.stringify(a.grid) === JSON.stringify(b.grid) && a.exit.x === b.exit.x && a.exit.y === b.exit.y);
  ok('换种子就换一张不同地图', JSON.stringify(a.grid) !== JSON.stringify(c.grid));
  ok('pickStyle 随种子变化', (function () {
    const set = {};
    for (let s = 1; s <= 60; s++) set[M.pickStyle(s)] = 1;
    return Object.keys(set).length >= 8;
  })());
})();

console.log('迷雾与钥匙规则');
(function () {
  const seen = M.emptySeen(9);
  ok('初始迷雾全暗', seen.every(function (row) { return row.every(function (v) { return v === 0; }); }));
  M.reveal(seen, 4, 4, 2);
  ok('reveal 点亮半径内格子', seen[4][4] === 1 && seen[2][4] === 1 && seen[4][2] === 1 && seen[4][6] === 1);
  ok('reveal 不点亮远处', seen[4][8] === 0 && seen[0][4] === 0 && seen[0][0] === 0);
  ok('inSight 按两人视野判断', M.inSight(9, 4, 2, { x: 4, y: 4 }, { x: 8, y: 8 }, 2) &&
    !M.inSight(9, 0, 0, { x: 4, y: 4 }, { x: 8, y: 8 }, 2) &&
    M.inSight(9, 8, 7, { x: 4, y: 4 }, { x: 8, y: 8 }, 2));
  const keys = [{ x: 1, y: 1, taken: false }, { x: 2, y: 1, taken: true }];
  ok('remainingKeys 只数未拿的钥匙', M.remainingKeys(keys) === 1);
  ok('unlocked 在钥匙拿齐后才为真', !M.unlocked({ keys: keys }) && M.unlocked({ keys: [{ x: 1, y: 1, taken: true }] }) && M.unlocked({ keys: [] }));
})();

console.log('计时格式');
ok('不足一分钟', M.fmtTime(5500) === '05.5' && M.fmtTime(0) === '00.0');
ok('超过一分钟', M.fmtTime(90500) === '1:30.5' && M.fmtTime(60000) === '1:00.0');
ok('负数归零', M.fmtTime(-100) === '00.0');

console.log('每日固定种子');
{
  const a = M.makeLevel('small', { seed: 123456 });
  const b = M.makeLevel('small', { seed: 123456 });
  ok('同种子生成同一张地图', a.seed === b.seed && JSON.stringify(a.grid) === JSON.stringify(b.grid) && a.exit.x === b.exit.x && a.exit.y === b.exit.y);
  const c = M.makeLevel('small', { seed: 123457 });
  ok('不同种子地图不同', JSON.stringify(a.grid) !== JSON.stringify(c.grid));
}

console.log(failed ? '迷宫规则单测失败 ' + failed + ' 项' : '迷宫规则单测全部通过');
process.exit(failed ? 1 : 0);
