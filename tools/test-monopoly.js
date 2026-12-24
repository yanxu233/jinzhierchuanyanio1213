#!/usr/bin/env node
/* 大富翁纯规则单测：node tools/test-monopoly.js（不依赖浏览器 / 第三方包） */
'use strict';
const R = require('../src/home/monopoly-rules.js');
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
function newGame(n) {
  return R.createGame((n || 1) === 1 ? [{ name: '阿澈', contactId: 'c1' }] : [{ name: '阿澈', contactId: 'c1' }, { name: '小满', contactId: 'c2' }], { rng: seq([0]), userName: '我', now: 1 });
}

console.log('棋盘');
ok('20 格', R.BOARD.length === 20 && R.BOARD.every((t, i) => t.i === i));
ok('12 个可购买格（10 地产 + 2 车站）', R.BOARD.filter(R.isBuyable).length === 12);
ok('5 个颜色组各 2 块地', ['A', 'B', 'C', 'D', 'E'].every(g => R.groupTiles(g).length === 2));
ok('外圈位置唯一且四角正确', (() => {
  const seen = {};
  for (let i = 0; i < 20; i++) {
    const p = R.tilePos(i);
    const k = p[0] + ',' + p[1];
    if (seen[k]) return false;
    seen[k] = 1;
    if (p[0] === 1 && p[1] === 1 && i !== 10) return false;
    if (p[0] === 1 && p[1] === 6 && i !== 15) return false;
    if (p[0] === 6 && p[1] === 1 && i !== 5) return false;
    if (p[0] === 6 && p[1] === 6 && i !== 0) return false;
  }
  return true;
})());

console.log('开局 / 移动 / 骰子');
const g3 = newGame(2);
ok('3 人开局、初始现金一致、先手由 rng 决定', g3.players.length === 3 && g3.players.every(p => p.cash === R.START_CASH && p.pos === 0) && g3.turnIndex === 0);
ok('玩家 0 是「我」，其余带 contactId', g3.players[0].isUser && g3.players[1].contactId === 'c1' && g3.players[2].contactId === 'c2');
ok('rollDice 注入 rng 固定点数', JSON.stringify(R.rollDice(seq([0, 0.999]))) === '[1,6]');
ok('moveBy 经过起点', (() => { const m = R.moveBy(18, 4); return m.pos === 2 && m.passedStart; })());
ok('moveBy 正好到起点也算经过', (() => { const m = R.moveBy(19, 1); return m.pos === 0 && m.passedStart; })());
ok('moveBy 未过起点', (() => { const m = R.moveBy(0, 6); return m.pos === 6 && !m.passedStart; })());

console.log('买地 / 升级 / 租金');
const g = newGame(1);
ok('买下棉花糖铺扣款并登记', R.buyProperty(g, 0, 1) && g.players[0].cash === R.START_CASH - 600 && g.owners[1] === 0 && g.levels[1] === 0);
ok('已被买下的地不能再买', !R.buyProperty(g, 1, 1));
ok('未集齐同组时按基础租金', R.rentOf(g, 1) === 80);
R.buyProperty(g, 0, 3);
ok('集齐 A 组后租金 ×1.5', R.rentOf(g, 1) === 120 && R.ownsGroup(g, 0, 'A'));
ok('升级扣费并提升租金', R.upgradeProperty(g, 0, 1) && g.levels[1] === 1 && R.rentOf(g, 1) === 240);
R.upgradeProperty(g, 0, 1);
R.upgradeProperty(g, 0, 1);
ok('最高 3 级且不能继续升', g.levels[1] === R.MAX_LEVEL && !R.upgradeProperty(g, 0, 1));
ok('买不起时买地失败', (() => { g.players[1].cash = 50; return !R.buyProperty(g, 1, 4) && g.owners[4] === undefined; })());
ok('decisionFor 只在钱够时给出买地/升级选项', (() => {
  const t = newGame(1);
  t.players[0].cash = 100;
  const poor = R.decisionFor(t, 0, 1) === null;
  t.players[0].cash = 5000;
  const buy = R.decisionFor(t, 0, 1);
  R.buyProperty(t, 0, 1);
  const up = R.decisionFor(t, 0, 1);
  t.levels[1] = R.MAX_LEVEL;
  const maxed = R.decisionFor(t, 0, 1) === null;
  return poor && buy && buy.type === 'buy' && up && up.type === 'upgrade' && maxed;
})());

console.log('车站');
const gs = newGame(1);
R.buyProperty(gs, 0, 9);
ok('一座车站租金 350', R.rentOf(gs, 9) === 350);
R.buyProperty(gs, 0, 16);
ok('两座车站租金 750', R.rentOf(gs, 16) === 750);

console.log('扣款 / 破产 / 结算');
const gc = newGame(1);
R.charge(gc, 0, 1000, 1);
ok('正常扣款并转给收款人', gc.players[0].cash === R.START_CASH - 1000 && gc.players[1].cash === R.START_CASH + 1000);
const gb = newGame(1);
R.buyProperty(gb, 0, 1);
gb.players[0].cash = 500;
R.charge(gb, 0, 1000, 1);
ok('余额不足破产并转给债主', gb.players[0].bankrupt && gb.players[0].cash === 0 && gb.owners[1] === 1 && gb.players[1].cash === R.START_CASH + 500);
ok('用户破产即结算为负', gb.phase === 'over' && gb.winner === 1 && gb.userWin === false);
const gbk = newGame(2);
R.buyProperty(gbk, 0, 1);
gbk.players[0].cash = 100;
R.charge(gbk, 0, 500, null);
ok('欠银行破产时地产收回', gbk.players[0].bankrupt && gbk.owners[1] === undefined && gbk.phase === 'over' && gbk.userWin === false);
const gbw = newGame(1);
R.buyProperty(gbw, 0, 1);
gbw.players[1].cash = 100;
R.charge(gbw, 1, 500, 0);
ok('对手破产后用户获胜', gbw.players[1].bankrupt && gbw.phase === 'over' && gbw.winner === 0 && gbw.userWin === true);
ok('总资产含现金 + 买地 + 升级投入', R.netWorth(g, 0) > g.players[0].cash);

console.log('随机事件（等概率抽取）');
ok('事件数量 9 且按索引抽取', R.EVENTS.length === 9);
const ge = newGame(1);
R.applyEvent(ge, 0, seq([0]));
ok('意外之财 +500', ge.players[0].cash === R.START_CASH + 500);
R.applyEvent(ge, 0, seq([0.28]));
ok('生日红包 +600', ge.players[0].cash === R.START_CASH + 1100);
const gh = newGame(1);
gh.players[0].pos = 7;
R.applyEvent(gh, 0, seq([5 / 9 + 0.01]));
ok('顺路回家：回起点并领 1500', gh.players[0].pos === 0 && gh.players[0].cash === R.START_CASH + R.PASS_GO);
const gr = newGame(1);
gr.players[0].pos = 18;
R.applyEvent(gr, 0, seq([6 / 9 + 0.01]));
ok('搭顺风车前进 3 格并结算过起点', gr.players[0].pos === 1 && gr.players[0].cash === R.START_CASH + R.PASS_GO);
const gco = newGame(2);
R.applyEvent(gco, 0, seq([7 / 9 + 0.01]));
ok('收租日：每人给 200', gco.players[0].cash === R.START_CASH + 400 && gco.players[1].cash === R.START_CASH - 200 && gco.players[2].cash === R.START_CASH - 200);
const gtr = newGame(2);
R.applyEvent(gtr, 0, seq([8 / 9 + 0.01]));
ok('请喝奶茶：每人扣 150', gtr.players[0].cash === R.START_CASH - 300 && gtr.players[1].cash === R.START_CASH + 150 && gtr.players[2].cash === R.START_CASH + 150);

console.log('联系人随机行动（只看随机数，不评估策略）');
ok('买地阈值 72%', R.BOT.buyPct === 0.72 && R.botWantsBuy(() => 0.71) && !R.botWantsBuy(() => 0.73));
ok('升级阈值 55%', R.BOT.upgradePct === 0.55 && R.botWantsUpgrade(() => 0.54) && !R.botWantsUpgrade(() => 0.56));
ok('固定 rng 输出决定随机选择', (() => {
  let calls = 0;
  R.botWantsBuy(() => { calls++; return 0.1; });
  return calls === 1;
})());

console.log('回合切换 / 监狱');
const gt = newGame(2);
gt.players[1].bankrupt = true;
gt.turnIndex = 0;
R.endTurn(gt);
ok('endTurn 跳过破产玩家到 2 号玩家', gt.turnIndex === 2 && gt.turnCount === 1);
const gj = newGame(2);
gj.players[0].jail = 1;
gj.turnIndex = 0;
const jr = R.beginTurn(gj);
ok('监狱自动暂停一回合并切到下一位', jr.skipped && gj.players[0].jail === 0 && gj.turnIndex === 1 && gj.log.some(x => x.includes('暂停行动')));

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n全部通过');
