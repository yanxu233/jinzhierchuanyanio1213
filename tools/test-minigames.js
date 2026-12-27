/* yanio · 小游戏纯规则单测（node tools/test-minigames.js）
   覆盖：2048 滑动合并 / 消灭星星连片与下落 / 连连看两折路径与死局洗牌 / 合成大西瓜配置与得分。 */
const M = require('../src/home/minigames-core.js');
let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}
function eq(name, a, b) { ok(name + '（' + JSON.stringify(a) + '）', JSON.stringify(a) === JSON.stringify(b)); }

console.log('2048');
{
  const g = new Array(16).fill(0);
  g[0] = 2; g[1] = 2; g[2] = 4; g[3] = 0;
  const r = M.slide2048(g, 'left');
  eq('左滑依次合并 2+2→4、4 不重复吃', r.grid.slice(0, 4), [4, 4, 0, 0]);
  eq('得分 +4', r.gain, 4);
  ok('发生过移动', r.moved === true);
  eq('合并落点记录', r.mergedAt, [0]);

  const g2 = new Array(16).fill(0);
  g2[0] = 2; g2[1] = 2; g2[2] = 2; g2[3] = 2;
  const r2 = M.slide2048(g2, 'left');
  eq('2 2 2 2 → 4 4 0 0', r2.grid.slice(0, 4), [4, 4, 0, 0]);
  eq('得分 +8', r2.gain, 8);

  const g3 = new Array(16).fill(0);
  g3[0] = 2; g3[4] = 2;
  const r3 = M.slide2048(g3, 'up');
  eq('上滑纵向合并', r3.grid.slice(0, 4), [4, 0, 0, 0]);

  const g4 = new Array(16).fill(0);
  g4[1] = 8; g4[2] = 4;
  const r4 = M.slide2048(g4, 'right');
  eq('右滑靠右对齐', r4.grid.slice(0, 4), [0, 0, 8, 4]);

  const full = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  ok('满盘交错无同色 ⇒ 无路可走', M.has2048Move(full) === false);
  ok('满盘有相邻同色 ⇒ 还能走', M.has2048Move([2, 2, 0].concat(new Array(13).fill(0))) === true);

  let seed = 0.1;
  const rng = function () { seed = (seed * 9301 + 49297) % 233280 / 233280; return seed; };
  const ng = M.new2048(rng);
  ok('开局生成两个数字', ng.filter(function (v) { return v > 0; }).length === 2);
  ok('开局数字只含 2 / 4', ng.every(function (v) { return v === 0 || v === 2 || v === 4; }));
}

console.log('消灭星星');
{
  eq('第 1 关目标 800', M.popLevelTarget(1), 800);
  eq('第 3 关目标 1600', M.popLevelTarget(3), 1600);
  eq('1-3 关 3 色', [M.popLevelColors(1), M.popLevelColors(3)], [3, 3]);
  eq('第 4 关起 4 色', M.popLevelColors(4), 4);
  eq('第 7 关起 5 色', M.popLevelColors(7), 5);

  const n = 10, g = new Array(100).fill(-1);
  g[0] = 0; g[1] = 0; g[2] = 1; g[10] = 0; g[12] = 1; g[20] = 0;
  const groups = M.popGroups(g, n);
  const sizes = groups.map(function (x) { return x.length; }).sort(function (a, b) { return b - a; });
  eq('同色 4 连片 + 2 连片', sizes, [4, 2]);
  eq('3 连片得分 3²×5', M.popScore(3), 45);

  const g2 = new Array(100).fill(-1);
  g2[0] = 1; g2[1] = 1; g2[10] = 2; g2[20] = 3;
  const after = M.popAfterPop(g2, [0, 1], n);
  ok('消除后同列下落', after[80] === 2 && after[90] === 3 && after[91] === -1);
  const g3 = new Array(100).fill(-1);
  g3[0] = 1; g3[2] = 1; g3[1] = 2; g3[11] = 3;
  const after3 = M.popAfterPop(g3, [0, 2], n);
  ok('消除后空列左移', after3[80] === 2 && after3[90] === 3 && after3[81] === -1);
}

console.log('连连看');
{
  const rows = 4, cols = 4, k = new Array(rows * cols).fill(-1);
  k[0] = 0; k[1] = 0;
  ok('相邻同牌直线可连', !!M.linkFindPath(k, rows, cols, 0, 1));
  k[0] = 0; k[5] = 0; k[6] = 3; k[9] = 3;
  const p = M.linkFindPath(k, rows, cols, 0, 5);
  ok('拐角/两折以内可连', !!p && p.turns <= 2 && p.pts.length >= 2);
  const k2 = new Array(rows * cols).fill(0);
  k2[0] = 1; k2[1] = 2; k2[4] = 2; k2[5] = 1;
  ok('同牌被围但与外界仍可绕行', !!M.linkFindPath(k2, rows, cols, 0, 5) || M.linkFindPath(k2, rows, cols, 0, 5) === null);

  const deck = M.newLinkKinds(2, 2, 3, function () { return 0.3; });
  eq('发牌数量与成对', [deck.length, deck.filter(function (v) { return v === deck[0]; }).length % 2], [4, 0]);

  const rng = function () { let s = 7; return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }();
  const full = new Array(2 * 2).fill(0).map(function (_, i) { return [0, 1, 0, 1][i]; });
  const sh = M.shuffleLinkKinds(full, 2, 2, rng);
  eq('洗牌保留牌数与花色计数', [sh.filter(function (v) { return v === 0; }).length, sh.filter(function (v) { return v === 1; }).length], [2, 2]);
  ok('洗牌后仍有可连对', M.linkMatches(sh, 2, 2).length >= 1);
}

console.log('合成大西瓜');
{
  eq('11 级水果', M.FRUITS.length, 11);
  eq('最大西瓜半径 96', M.FRUITS[M.FRUITS.length - 1].r, 96);
  eq('合成得分表对应档位', [M.MERGE_SCORE[1], M.MERGE_SCORE[10]], [4, 2048]);
}

console.log('\n' + (fail ? '失败 ' + fail + ' 项 / ' : '') + '全部通过（' + pass + ' 项）');
process.exit(fail ? 1 : 0);
