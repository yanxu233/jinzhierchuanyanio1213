#!/usr/bin/env node
/* 飞行棋纯规则单测：node tools/test-flychess.js（不依赖浏览器 / 第三方包） */
'use strict';
const R = require('../src/home/flychess-rules.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}
function seq(values) {
  let i = 0;
  return function () { return values[i++ % values.length]; };
}
function newGame() {
  return R.createGame({ names: ['你', '小满', '阿澈', '知夏'], now: 1 });
}

console.log('开局');
{
  const g = newGame();
  ok('4 位玩家各 4 架飞机', g.players.length === 4 && g.players.every(p => p.planes.length === 4 && p.planes.every(x => x === -1)));
  ok('红方先手且是用户', g.turn === 0 && g.players[0].isUser === true);
  ok('起点偏移 39 / 0 / 13 / 26', g.players.map(p => p.start).join(',') === '39,0,13,26');
  ok('初始未结束未掷骰', !g.over && !g.rolled && g.winner === -1);
}

console.log('掷骰与起飞');
{
  const g = newGame();
  const r = R.roll(g, seq([0.9])); // 掷出 6
  ok('掷出 6 可以起飞', r.dice === 6 && r.passed === false && r.moves.length === 4 && r.moves.every(m => m.launch));
  ok('未选飞机前 rolled=true', g.rolled === true && g.dice === 6);
  const res = R.movePlane(g, 0, { now: 2 });
  ok('起飞落在起点格', res && res.move.to === 0 && g.players[0].planes[0] === 0);
  ok('掷出 6 后同一位玩家再摇', res.extra === true && g.turn === 0 && g.rolled === false);
}
{
  const g = newGame();
  const r = R.roll(g, seq([0.1])); // 掷出 1，没有在外的飞机
  ok('没有可走的飞机自动跳过', r.passed === true && r.moves.length === 0 && g.turn === 1 && g.rolled === false && g.dice === 0);
}
{
  const g = newGame();
  g.players[0].planes[0] = 10;
  const r = R.roll(g, seq([0.1])); // 1
  ok('在外飞机按点数前进', r.moves.length === 1 && r.moves[0].to === 11);
  const res = R.movePlane(g, 0, { now: 3 });
  ok('非 6 前进后换下一位', res && res.extra === false && g.turn === 1);
}

console.log('撞子与再摇');
{
  const g = newGame();
  g.players[0].planes[0] = 5;   // 红 relative 5 => track (39+5)%52 = 44
  g.players[2].planes[0] = 5;   // 蓝 relative 5 => track (13+5)=18? 不对；改蓝 pos 31 => (13+31)%52=44
  g.players[2].planes[0] = 31;
  const r = R.roll(g, seq([0.1])); // 1 -> 红 5->6 => track 45? 红 5 track 44, +1 => 45; 蓝 track 44 不重合
  // 让蓝在 45：pos 32 => (13+32)%52=45
  g.players[2].planes[0] = 32;
  const moves = R.legalMoves(g, 0, 1);
  ok('撞子检测命中', R.capturedBy(g, 0, 6).length === 1);
  const res = R.movePlane(g, 0, { now: 4 });
  ok('落到敌方格把对方送回机场', res.captured.length === 1 && g.players[2].planes[0] === -1);
  ok('撞子后可再摇', res.extra === true && g.turn === 0);
  ok('自己的飞机不互吃', R.capturedBy((() => { const x = newGame(); x.players[0].planes = [6, 0, -1, -1]; x.players[0].planes[1] = 6; return x; })(), 0, 6).length === 0);
}

console.log('归航道与终点');
{
  const g = newGame();
  g.players[0].planes[0] = 51;
  ok('进归航道 51+1=52', R.legalMoves(g, 0, 1).some(m => m.to === 52 && m.plane === 0));
  g.players[0].planes[0] = 54;
  ok('超过终点不能走', R.legalMoves(g, 0, 3).every(m => m.plane !== 0));
  ok('刚好到家合法', R.legalMoves(g, 0, 2).some(m => m.to === R.GOAL && m.plane === 0));
  g.dice = 2; g.rolled = true;
  const res = R.movePlane(g, 0, { now: 5 });
  ok('到家后可再摇', res.win === false && res.extra === true && g.players[0].planes[0] === R.GOAL);
  ok('归航道不吃人', R.capturedBy(g, 0, 52).length === 0);
}

console.log('胜利与 AI');
{
  const g = newGame();
  g.players[0].planes = [R.GOAL, R.GOAL, R.GOAL, 55];
  g.dice = 1; g.rolled = true;
  const res = R.movePlane(g, 3, { now: 6 });
  ok('4 架到家获胜', res.win === true && g.over === true && g.winner === 0 && g.players[0].finished === 4);
  ok('获胜后不能再掷骰', R.roll(g, seq([0.5])) === null);
  const a = newGame();
  a.turn = 1; a.players[1].planes = [0, 0, -1, -1];
  const moves = R.legalMoves(a, 1, 4);
  ok('AI 选合法飞机', moves.some(m => m.plane === R.pickAiMove(a, moves, seq([0.5]))));
  const a2 = newGame();
  a2.turn = 1; a2.players[1].planes = [10, 20, -1, -1];
  ok('AI 优先飞得更远的飞机', R.pickAiMove(a2, R.legalMoves(a2, 1, 3), seq([0.5])) === 1);
  const a3 = newGame();
  a3.turn = 1; a3.players[1].planes = [5, 10, -1, -1];
  a3.players[0].planes = [23, -1, -1, -1];
  ok('AI 避开会被反撞的落点', R.pickAiMove(a3, R.legalMoves(a3, 1, 3), seq([0.5])) === 0);
  const a4 = newGame();
  a4.turn = 1; a4.players[1].planes = [5, 6, -1, -1];
  a4.players[0].planes = [19, -1, -1, -1];
  ok('AI 优先撞回对手飞机', R.pickAiMove(a4, R.legalMoves(a4, 1, 1), seq([0.5])) === 0);
}

console.log('序列化');
{
  const g = newGame();
  g.players[0].planes[0] = 3; g.turn = 2; g.lastDice = 4;
  const n = R.normalizeGame(JSON.parse(JSON.stringify(g)));
  ok('normalize 保留状态', n && n.turn === 2 && n.players[0].planes[0] === 3 && n.lastDice === 4);
  const gc = R.createGame({ names: ['我', '小满', '阿澈', '知夏'], contactIds: ['', 'c1', '', 'c2'], now: 1 });
  const nc = R.normalizeGame(JSON.parse(JSON.stringify(gc)));
  ok('联系人 id 随对局保留', nc && nc.players[1].contactId === 'c1' && nc.players[3].contactId === 'c2' && nc.players[2].contactId === '');
  ok('坏数据返回 null', R.normalizeGame({ players: [] }) === null);
}

console.log('随机玩法');
{
  const lucky = newGame();
  lucky.rand = { modeId: 'lucky6', eventId: '' };
  const rl = R.roll(lucky, function () { return 0.1; });
  ok('幸运六把掷出 6 的概率提高到 1/4', !!(rl && rl.dice === 6));
  const boost = newGame();
  boost.rand = { modeId: '', eventId: 'rollBonus' };
  const rb = R.roll(boost, function () { return 0.01; });
  ok('骰子加成把 1 点变成 2 点', !!(rb && rb.dice === 2));
  const nm = R.normalizeGame(JSON.parse(JSON.stringify(lucky)));
  ok('normalize 保留随机玩法', !!(nm && nm.rand && nm.rand.modeId === 'lucky6'));
}

console.log('道具');
{
  const g = newGame();
  g.players[0].planes = [3, -1, -1, -1];
  g.players[1].planes = [0, -1, -1, -1];
  ok('护盾道具生效并消耗', R.useItem(g, 0, 'shield').ok && g.players[0].shield && !g.players[0].items.shield);
  ok('连跳使下次点数 +2', R.useItem(g, 0, 'boost').ok && g.players[0].boostNext === 2 && !g.players[0].items.boost);
  g.rolled = true;
  ok('掷骰阶段禁止再用道具', !R.useItem(g, 0, 'intercept').ok);
  g.rolled = false;
  const ri = R.useItem(g, 0, 'intercept');
  ok('拦截把对手飞机送回机场', ri.ok && g.players[1].planes[0] === -1 && !g.players[0].items.intercept);
  const nm = R.normalizeGame(JSON.parse(JSON.stringify(g)));
  ok('normalize 保留道具与护盾状态', !!(nm && nm.players[0].shield && nm.players[0].boostNext === 2 && nm.players[0].items.intercept === 0));
  const g2 = newGame();
  g2.players[1].shield = true;
  g2.players[1].planes[0] = 49;
  g2.players[0].planes[0] = 6;
  g2.dice = 4; g2.rolled = true;
  const mv = R.movePlane(g2, 0);
  ok('护盾挡下撞击且不送回机场', !!(mv && mv.blocked && mv.blocked.length === 1 && g2.players[1].planes[0] === 49 && !g2.players[1].shield));
  const g3 = newGame();
  g3.players[0].planes[0] = 1; g3.players[0].boostNext = 2;
  const rr = R.roll(g3, function () { return 0; });

  const ge = R.createGame({ names: ['你', '小满', '阿澈', '知夏'], now: 1, diff: 'easy' });
  const gn = R.createGame({ names: ['你', '小满', '阿澈', '知夏'], now: 1 });
  ok('createGame 记录难度并默认普通', ge.diff === 'easy' && gn.diff === 'normal' && R.normalizeDiff('x') === 'normal');
  const ne = R.normalizeGame(JSON.parse(JSON.stringify(ge)));
  ok('normalizeGame 保留难度', !!(ne && ne.diff === 'easy'));
  ge.turn = 1; ge.players[1].planes = [10, 20, -1, -1];
  const em = R.legalMoves(ge, 1, 3);
  ok('简单难度会随机选合法走子', em.some(m => m.plane === R.pickAiMove(ge, em, seq([0.01, 0]))));
  const gh = R.createGame({ names: ['你', '小满', '阿澈', '知夏'], now: 1, diff: 'hard' });
  gh.turn = 1; gh.players[1].planes = [5, 6, -1, -1]; gh.players[0].planes = [19, -1, -1, -1];
  ok('困难难度仍会优先撞回对手', R.pickAiMove(gh, R.legalMoves(gh, 1, 1), seq([0.5])) === 0);
  ok('连跳让下次点数 +2', !!(rr && rr.dice >= 3 && g3.players[0].boostNext === 0));
}

console.log('拦截选目标与缴获道具');
{
  const g = newGame();
  g.players[0].planes = [3, -1, -1, -1];
  g.players[1].planes = [5, -1, -1, -1];
  g.players[2].planes = [9, -1, -1, -1];
  const r = R.useItem(g, 0, 'intercept', { targetPlayer: 2 });
  ok('拦截可指定目标玩家', r.ok && g.players[1].planes[0] === 5 && g.players[2].planes[0] === -1);
  const g2 = newGame();
  g2.players[0].planes = [6, -1, -1, -1];
  g2.dice = 4; g2.rolled = true;
  g2.players[1].planes[0] = 49;
  const before = JSON.stringify(g2.players[0].items);
  const mv = R.movePlane(g2, 0);
  ok('撞回对手后缴获一个道具', !!(mv && mv.captured.length === 1 && JSON.stringify(g2.players[0].items) !== before));
}

if (failed) { console.log('\n失败 ' + failed + ' 项'); process.exit(1); }
console.log('\n全部通过');
