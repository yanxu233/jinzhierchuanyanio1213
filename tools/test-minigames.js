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
  const k2 = [1, 2, -1, -1, 2, -1, -1, -1, -1, -1, 1, 2, -1, -1, 2, -1];
  const p2 = M.linkFindPath(k2, rows, cols, 0, 10);
  ok('同牌被围但与外界仍可绕行', !!p2 && p2.turns === 2);

  /* 回归：运行期消除后写的是 null，null >= 0 为 true 会被当成障碍，
     导致清掉的格子挡路、只能连相邻牌 */
  const kN = new Array(rows * cols).fill(null);
  kN[0] = 0; kN[15] = 0;
  const pN = M.linkFindPath(kN, rows, cols, 0, 15);
  ok('null 空格不算障碍（消除后远处同牌可连）', !!pN && pN.turns <= 2);
  const kMix = [0, null, null, 0, null, null, null, null, null, null, null, null, null, null, null, null];
  ok('同排穿过 null 空格直线可连', !!M.linkFindPath(kMix, rows, cols, 0, 3));

  /* 回归：旧实现按格子记转折会剪掉“同格更少转折但方向不同”的后续两折路径 */
  const k3 = [0, 0, -1, 1, -1, 1, -1, -1, -1, -1, -1, 0, -1, 1, -1, -1];
  const p3 = M.linkFindPath(k3, rows, cols, 11, 1);
  ok('同格不同到达方向不误判无解', !!p3 && p3.turns <= 2 && p3.pts.length >= 3);

  function validLinkPath(kinds, rn, cn, a, b, res) {
    if (!res || res.turns > 2 || !Array.isArray(res.pts) || res.pts.length < 2) return false;
    const sa = [Math.floor(a / cn) + 1, a % cn + 1];
    const sb = [Math.floor(b / cn) + 1, b % cn + 1];
    const pts = res.pts;
    if (pts[0][0] !== sa[0] || pts[0][1] !== sa[1] || pts[pts.length - 1][0] !== sb[0] || pts[pts.length - 1][1] !== sb[1]) return false;
    let turns = 0, dir = null;
    for (let i = 1; i < pts.length; i++) {
      const dr = pts[i][0] - pts[i - 1][0], dc = pts[i][1] - pts[i - 1][1];
      if ((dr === 0) === (dc === 0)) return false;
      const d = dr ? (dr > 0 ? 'd' : 'u') : (dc > 0 ? 'r' : 'l');
      if (dir && d !== dir) turns++;
      dir = d;
      const sr = Math.sign(dr), sc = Math.sign(dc);
      let r = pts[i - 1][0] + sr, c = pts[i - 1][1] + sc;
      while (r !== pts[i][0] || c !== pts[i][1]) {
        if (r < 0 || c < 0 || r > rn + 1 || c > cn + 1) return false;
        if (r >= 1 && r <= rn && c >= 1 && c <= cn) {
          const idx = (r - 1) * cn + (c - 1);
          const isEnd = (r === sa[0] && c === sa[1]) || (r === sb[0] && c === sb[1]);
          if (!isEnd && kinds[idx] >= 0) return false;
        }
        r += sr; c += sc;
      }
    }
    return turns <= 2 && turns === res.turns;
  }
  let fz = 20261227;
  function fr() { fz = (fz * 1664525 + 1013904223) >>> 0; return fz / 4294967296; }
  let fuzzBad = 0, fuzzFound = 0;
  for (let t = 0; t < 600; t++) {
    const rn = 4, cn = 4, board = [];
    for (let i = 0; i < rn * cn; i++) board.push(fr() < 0.55 ? -1 : (fr() < 0.5 ? 0 : 1));
    const empty = [];
    for (let i = 0; i < board.length; i++) if (board[i] < 0) empty.push(i);
    if (empty.length < 2) continue;
    const a = empty[Math.floor(fr() * empty.length)], b = empty[Math.floor(fr() * empty.length)];
    if (a === b) continue;
    board[a] = 0; board[b] = 0;
    const res = M.linkFindPath(board, rn, cn, a, b);
    if (res) { fuzzFound++; if (!validLinkPath(board, rn, cn, a, b, res)) fuzzBad++; }
  }
  ok('600 组随机牌面返回路径均合法（找到 ' + fuzzFound + ' 组）', fuzzBad === 0);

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

console.log('音效设置 / 双人 AI');
{
  const d0 = M.parseStats(null);
  eq('默认音效开、音量 70', [d0.sound, d0.vol], [true, 70]);
  const d1 = M.parseStats({ v: 1, sound: false, vol: 35, games: { merge: { best: 120, plays: 2 } } });
  eq('读写保留音效设置与战绩', [d1.sound, d1.vol, d1.games.merge.best], [false, 35, 120]);
  eq('音量夹在 0–100', M.parseStats({ vol: 999 }).vol, 100);

  const ax = M.aiMergeX([{ x: 60, y: 200, tier: 1 }, { x: 250, y: 120, tier: 0 }], 0, 340, function () { return 0; });
  ok('合成 AI 瞄准同档水果（x≈250）', ax > 200 && ax <= 262);
  eq('空罐时 AI 落在中间带', M.aiMergeX([], 0, 340, function () { return 0.5; }), 170);
  ok('AI 落点不越界', M.aiMergeX([{ x: 999, y: 10, tier: 0 }], 0, 340, function () { return 1; }) <= 322);

  const g = new Array(16).fill(0);
  g[0] = 2; g[1] = 2;
  const dir = M.ai2048Move(g);
  ok('2048 AI 选一个能滑动的方向', !!dir && M.slide2048(g, dir).moved);
  eq('2048 无路可走时 AI 返回 null', M.ai2048Move([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]), null);

  const pg = new Array(100).fill(-1);
  pg[0] = 0; pg[1] = 0; pg[2] = 0; pg[10] = 1; pg[11] = 1;
  const bestGrp = M.popBestGroup(pg, 10, function () { return 0; });
  ok('消灭星星 AI 选最大连片（3 连）', !!bestGrp && bestGrp.length === 3);
  eq('无连片时 AI 返回 null', M.popBestGroup(new Array(100).fill(-1), 10), null);

  const lk = new Array(4).fill(-1);
  lk[0] = 0; lk[1] = 0;
  const pair = M.linkBestPair(lk, 2, 2, function () { return 0; });
  ok('连连看 AI 返回可连对与路径', !!pair && pair.a === 0 && pair.b === 1 && pair.path.turns <= 2);
  eq('无同牌可连时 AI 返回 null', M.linkBestPair([0, 1, -1, -1], 2, 2), null);
}

console.log('双人续玩 / 三档音量 / 结算贡献');
{
  const d = M.parseStats({
    v: 1,
    solo: {
      g2048: { at: 1, state: { grid: [2, 0], score: 20 } },
      link: { at: 1 },
      bad: { state: {} }
    },
    duo: {
      merge: { cid: 'ta', turn: 'ta', state: { score: 120 } },
      pop: { cid: '' },
      bad: { cid: 'x' }
    },
    games: {}
  });
  ok('parseStats 保留单人续玩存档', !!d.solo.g2048 && d.solo.g2048.state.score === 20);
  ok('丢弃无 state / 未知游戏的单人存档', !d.solo.link && !d.solo.bad);
  ok('parseStats 保留有效双人存档', !!d.duo.merge && d.duo.merge.cid === 'ta' && d.duo.merge.state.score === 120);
  ok('丢弃无 cid / 未知游戏的双人存档', !d.duo.pop && !d.duo.bad);
  ok('空文档默认 solo / duo 为空对象', Object.keys(M.parseStats(null).solo).length === 0 && Object.keys(M.parseStats(null).duo).length === 0);

  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  };
  M.soloSet('g2048', { at: 1, state: { score: 30 } });
  M.duoSet('g2048', { cid: 'ta', turn: 'me', state: {} });
  const both = M.soloLoad('g2048') && M.duoLoad('g2048');
  M.soloSet('g2048', null);
  ok('单人续玩与双人续玩互不覆盖', !!both && M.duoLoad('g2048').cid === 'ta' && M.soloLoad('g2048') === null);
  delete global.localStorage;

  eq('三档音量标签', M.VOL_LEVELS.map(function (x) { return x.label; }), ['轻', '中', '响']);
  eq('70 归到中档', M.volLabel(70), '中');
  eq('35 归到轻档', M.volLabel(35), '轻');
  eq('100 归到响档', M.volLabel(100), '响');
  eq('异常音量回落到中档', M.volLabel('abc'), '中');

  const fakeDuo = { active: function () { return true; }, contact: function () { return { id: 'ta', name: '小A' }; } };
  const chtml = M.contribHtml(fakeDuo, { me: 1200, ta: 800 });
  ok('结算贡献条显示双方分数与昵称', chtml.indexOf('小A') >= 0 && chtml.indexOf('1,200') >= 0 && chtml.indexOf('800') >= 0);
  eq('单人不显示贡献条', M.contribHtml({ active: function () { return false; } }, { me: 1, ta: 2 }), '');
  ok('双人结算渲染发聊天按钮', M.sendBtnHtml('mg-merge-send', fakeDuo).indexOf('发给 小A') >= 0);
  eq('单人结算不渲染发聊天按钮', M.sendBtnHtml('mg-merge-send', { active: function () { return false; } }), '');
}

console.log('随机玩法');
{
  const games = ['ddz', 'monopoly', 'flychess', 'maze', 'merge', 'g2048', 'pop', 'link'];
  ok('8 游戏都有随机模式与事件', games.every(function (g) {
    return M.RANDOM_DEFS[g] && M.RANDOM_DEFS[g].modes.length >= 3 && M.RANDOM_DEFS[g].events.length >= 3;
  }));
  const r1 = M.randomRoll('merge', null);
  const r2 = M.randomRoll('merge', r1);
  ok('随机更换会换掉当前模式并累计次数', !!(r1 && r2 && r1.modeId !== r2.modeId && r2.swaps === 1));
  const holder = { rand: r1 };
  const nx = M.randomMaybe('merge', holder, { p: 1, minGap: 0 });
  ok('randomMaybe 触发联系人随机更换', !!nx && holder.rand.modeId === nx.modeId && nx.swaps === 1);
  ok('冷却内不会连续更换', M.randomMaybe('merge', holder, { p: 1, minGap: 99999 }) === null);
  ok('随机玩法文案包含模式与事件', M.randomHtml(r1).indexOf('模式') >= 0 && M.randomHtml(r1).indexOf('事件') >= 0 && M.randomSummary(r1).indexOf('模式「') >= 0);
  ok('spawn2048 支持指定 4 概率', (function () {
    const g1 = new Array(16).fill(0), g2 = new Array(16).fill(0);
    M.spawn2048(g1, function () { return 0.5; }, 0);
    M.spawn2048(g2, function () { return 0.01; }, 1);
    return g1.filter(Boolean)[0] === 2 && g2.filter(Boolean)[0] === 4;
  })());
}

console.log('每日记录与成就');
{
  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  const r1 = M.record('merge', 1200, 0, {});
  ok('record 返回今日最佳与解锁成就', r1.dailyBest === 1200 && r1.unlocked.indexOf('第一罐') >= 0 && r1.unlocked.indexOf('合成千分') >= 0);
  const day = M.daily('merge');
  ok('daily 读取今日最佳与局数', day.best === 1200 && day.plays === 1);
  const r2 = M.record('pop', 500, 5, {});
  ok('pop 记录最高关并解锁第五关', r2.lvl >= 5 && r2.unlocked.indexOf('第五关') >= 0);
  const other = M.recordOther('ddz', 300, { ach: [{ id: 'win', label: '斗地主首胜' }] });
  ok('recordOther 记录其他游戏每日最佳与成就', other.best === 300 && other.unlocked.length === 1 && M.dailyBarHtml('ddz').indexOf('300') >= 0);
}

console.log('难度战绩分离');
{
  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  };
  const rEasy = M.record('merge', 1500, 0, { diff: 'easy' });
  ok('简单档只解锁首次成就，不解锁分数成就', rEasy.unlocked.indexOf('第一罐') >= 0 && rEasy.unlocked.indexOf('合成千分') < 0);
  const rHard = M.record('merge', 2000, 0, { diff: 'hard' });
  ok('困难档写入独立最高分并解锁千分成就', rHard.diff === 'hard' && rHard.diffBest === 2000 && rHard.best === 2000 && rHard.unlocked.indexOf('合成千分') >= 0);
  const rPop = M.record('pop', 900, 5, { diff: 'normal' });
  ok('pop 按难度记录最高关', rPop.diffLvl >= 5 && rPop.diffBest === 900);
  const s = M.parseStats(JSON.parse(mem['yanio.minigames.v1']));
  ok('parseStats 保留按难度分桶', s.games.merge.byDiff.easy.best === 1500 && s.games.merge.byDiff.hard.best === 2000 && s.games.merge.byDiff.hard.plays === 1 && s.games.pop.byDiff.normal.lvl === 5);
  const f = M.statForDiff('merge', 'easy');
  ok('statForDiff 返回对应难度成绩与整体成绩', f.best === 1500 && f.plays === 1 && f.all.best === 2000);
  delete global.localStorage;
}

console.log('挑战难度');
{
  eq('三档难度', M.DIFF_LEVELS.map(function (x) { return x.id; }), ['easy', 'normal', 'hard']);
  eq('默认难度为简单', M.DIFF_DEFAULT, 'easy');
  eq('normDiff 校验合法值', [M.normDiff('easy'), M.normDiff('hard'), M.normDiff('bad'), M.normDiff(null)], ['easy', 'hard', '', '']);
  const d = M.parseStats({ v: 1, diff: { merge: 'hard', pop: 'bad', link: 'normal' } });
  eq('parseStats 保留合法难度并丢弃非法值', [d.diff.merge, d.diff.link, d.diff.pop], ['hard', 'normal', undefined]);
  eq('简单星星目标 6 折', M.popLevelTarget(1, 'easy'), 480);
  eq('普通星星目标不变', M.popLevelTarget(1, 'normal'), 800);
  eq('困难星星目标 +35%', M.popLevelTarget(1, 'hard'), 1080);
  eq('简单星星颜色上限 4 种', M.popLevelColors(20, 'easy'), 4);
  eq('困难星星开局 4 色', M.popLevelColors(1, 'hard'), 4);
  eq('普通星星颜色规则不变', [M.popLevelColors(1), M.popLevelColors(4), M.popLevelColors(7)], [3, 4, 5]);
  const html = M.diffBarHtml('merge', { easy: '轻松说明' });
  ok('难度选择条渲染三档与说明', html.indexOf('挑战难度') >= 0 && html.indexOf('data-mg-diff-level="easy"') >= 0 && html.indexOf('data-mg-diff-level="normal"') >= 0 && html.indexOf('data-mg-diff-level="hard"') >= 0 && html.indexOf('轻松说明') >= 0);
  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  };
  eq('diffOf 默认简单', M.diffOf('merge'), 'easy');
  M.setDiff('merge', 'hard');
  eq('setDiff 持久化', M.diffOf('merge'), 'hard');
  M.setDiff('merge', 'bogus');
  eq('setDiff 非法值回退默认', M.diffOf('merge'), 'easy');
  delete global.localStorage;
}

console.log('皮肤美化与音量');
{
  eq('四款皮肤槽位', [M.skinSlots('merge').length, M.skinSlots('g2048').length, M.skinSlots('pop').length, M.skinSlots('link').length], [11, 11, 5, 12]);
  eq('2048 槽位为数值', M.skinSlots('g2048').slice(0, 3), [2, 4, 8]);
  const d = M.parseStats({
    v: 1,
    vol: 100,
    skins: { merge: { '0': 'mref:mini-aaa', bad: 3 }, g2048: { '2048': 'data:image/png;base64,xx' } },
    skinSchemes: { merge: [
      { id: 'ms1', name: '方案 1', skins: { '0': 'mref:mini-aaa' } },
      { id: 'ms2', name: '', skins: { '1': 'mref:mini-bbb' } }
    ] },
    skinOn: { merge: 'ms1' }
  });
  ok('parseStats 读回皮肤引用', d.skins.merge['0'] === 'mref:mini-aaa' && d.skins.g2048['2048'] === 'data:image/png;base64,xx');
  ok('parseStats 丢弃非法皮肤槽', d.skins.merge.bad === undefined);
  eq('parseStats 读回方案与选中', [d.skinSchemes.merge.length, d.skinOn.merge, d.vol], [1, 'ms1', 100]);
  const emptySch = M.parseStats({ v: 1, skinSchemes: { merge: [{ id: 'ms9', name: '空方案', skins: {} }] }, skinOn: { merge: 'ms9' } });
  ok('方案清空后仍保留且选中不丢', emptySch.skinSchemes.merge.length === 1 && emptySch.skinOn.merge === 'ms9');
  const badOn = M.parseStats({ v: 1, skinSchemes: { merge: [{ id: 'ms1', name: '方案 1', skins: { '0': 'x' } }] }, skinOn: { merge: 'gone' } });
  eq('skinOn 指向不存在的方案时清空', badOn.skinOn.merge, undefined);
  ok('音量按 0–100 保留', M.parseStats({ v: 1, vol: 130 }).vol === 100 && M.parseStats({ v: 1, vol: -5 }).vol === 0);
  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  };
  M.setSkinRef('merge', 0, 'mref:mini-one');
  eq('setSkinRef 写入当前套', M.skinRef('merge', 0), 'mref:mini-one');
  const sv = M.saveSkinScheme('merge');
  ok('saveSkinScheme 存为方案 1', sv.ok && sv.scheme.name === '方案 1' && M.skinSchemeOn('merge') === sv.scheme.id);
  M.setSkinRef('merge', 1, 'mref:mini-two');
  ok('编辑方案时同步进方案内', M.skinSchemesOf('merge')[0].skins['1'] === 'mref:mini-two');
  M.useSkinScheme('merge', '');
  eq('切回默认清空当前套', M.skinRef('merge', 0), '');
  ok('方案仍保留', M.skinSchemesOf('merge')[0].skins['0'] === 'mref:mini-one');
  M.useSkinScheme('merge', sv.scheme.id);
  eq('切回方案恢复槽位', M.skinRef('merge', 1), 'mref:mini-two');
  ok('renameSkinScheme 改名', M.renameSkinScheme('merge', sv.scheme.id, '  我的水果  ') && M.skinSchemesOf('merge')[0].name === '我的水果');
  ok('renameSkinScheme 不存在的方案不改', !M.renameSkinScheme('merge', 'nope', 'x') && M.skinSchemesOf('merge')[0].name === '我的水果');
  ok('deleteSkinScheme 删除并清选中', M.deleteSkinScheme('merge', sv.scheme.id) && M.skinSchemeOn('merge') === '' && M.skinSchemesOf('merge').length === 0);
  M.setSkinRef('merge', 0, 'mref:mini-one');
  const svA = M.saveSkinScheme('merge');
  const svB = M.saveSkinScheme('merge');
  ok('moveSkinScheme 上移', M.moveSkinScheme('merge', svB.scheme.id, 'up') && M.skinSchemesOf('merge')[0].id === svB.scheme.id);
  ok('moveSkinScheme 下移', M.moveSkinScheme('merge', svB.scheme.id, 'down') && M.skinSchemesOf('merge')[1].id === svB.scheme.id && M.skinSchemesOf('merge')[0].id === svA.scheme.id);
  ok('moveSkinScheme 越界不动', !M.moveSkinScheme('merge', svB.scheme.id, 'down') && M.skinSchemesOf('merge')[1].id === svB.scheme.id);
  M.setSkinRef('g2048', 2, 'mref:mini-x');
  M.resetSkins('g2048');
  eq('resetSkins 清空当前套', M.skinRef('g2048', 2), '');
  M.setSkinRef('pop', 0, 'mref:mini-p');
  const pv = M.saveSkinScheme('pop');
  M.resetSkins('pop');
  eq('resetSkins 后空方案与选中仍一致', [M.skinSchemesOf('pop').length, M.skinSchemeOn('pop')], [1, pv.scheme.id]);
  delete global.localStorage;
}

console.log('背景音乐');
{
  const ids = ['merge', 'g2048', 'pop', 'link', 'maze', 'monopoly', 'flychess', 'ddz'];
  ok('八款游戏都有独立 BGM 曲目', ids.every(function (id) { return M.MUSIC_TRACKS[id] && M.MUSIC_TRACKS[id].bpm > 0; }));
  const names = ids.map(function (id) { return M.MUSIC_TRACKS[id].name; });
  ok('八首曲目名称互不相同', new Set(names).size === 8);
  ok('音名换算 A4 = 440Hz', Math.abs(M.bgmFreq('A4') - 440) < 0.01);
  ok('音名换算 C4 ≈ 261.63Hz', Math.abs(M.bgmFreq('C4') - 261.6256) < 0.01);
  ok('休止符与非法音名返回 0', M.bgmFreq('-') === 0 && M.bgmFreq('?') === 0);
  let okTracks = true;
  ids.forEach(function (id) {
    const t = M.bgmCompile(id);
    if (!t || !t.mel || !t.mel.length || !t.bass || !t.bass.length || !(t.stepDur > 0)) okTracks = false;
    if (t && t.mel.every(function (f) { return f <= 0; })) okTracks = false;
  });
  ok('八首曲目均可编译且含主旋律与低音', okTracks);
  const blank = M.parseStats({});
  ok('音乐开关默认开启', blank.music === true && blank.sound === true);
  ok('音乐开关可单独关闭', M.parseStats({ music: false }).sound === true && M.parseStats({ music: false }).music === false);
  const mem = {};
  global.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  };
  eq('isMusicOn 默认开', M.isMusicOn(), true);
  M.setMusic(false);
  eq('setMusic(false) 持久化', M.isMusicOn(), false);
  eq('关闭音乐不影响音效开关', M.isSoundOn(), true);
  M.setMusic(true);
  eq('setMusic(true) 持久化', M.isMusicOn(), true);
  delete global.localStorage;
  ok('未播放时 bgmWanted 为 0', M.bgmWanted() === 0);
  eq('bgmState 初始未播放', M.bgmState().game, '');
  ok('多标签锁默认未占用', M.gameLocked() === false);
}

console.log('\n' + (fail ? '失败 ' + fail + ' 项 / ' : '') + '全部通过（' + pass + ' 项）');
process.exit(fail ? 1 : 0);
