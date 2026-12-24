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
ok('未集齐同组时按基础租金', R.rentOf(g, 1) === 480);
R.buyProperty(g, 0, 3);
ok('集齐 A 组后租金 ×1.5', R.rentOf(g, 1) === 720 && R.ownsGroup(g, 0, 'A'));
ok('升级扣费并提升租金', R.upgradeProperty(g, 0, 1) && g.levels[1] === 1 && R.rentOf(g, 1) === 1440);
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
ok('一座车站租金 700', R.rentOf(gs, 9) === 700);
R.buyProperty(gs, 0, 16);
ok('两座车站租金 1600', R.rentOf(gs, 16) === 1600);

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
ok('顺路回家：回起点并领过路费', gh.players[0].pos === 0 && gh.players[0].cash === R.START_CASH + R.PASS_GO);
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
ok('升级阈值 60%', R.BOT.upgradePct === 0.60 && R.botWantsUpgrade(() => 0.59) && !R.botWantsUpgrade(() => 0.61));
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

console.log('地块详情 / 逐级租金');
const grent = newGame(1);
ok('平衡参数：初始 3000 / 过路费 500 / 所得税 500 / 租金 ×6', R.START_CASH === 3000 && R.PASS_GO === 500 && R.TAX === 500 && R.RENT_SCALE === 6);
ok('未售出时显示基础租金，售出后集齐同组 ×1.5', R.rentForLevel(grent, 1, 0) === 480 && (() => {
  R.buyProperty(grent, 0, 1);
  const single = R.rentForLevel(grent, 1, 0) === 480;
  R.buyProperty(grent, 0, 3);
  return single && R.rentForLevel(grent, 1, 0) === 720 && R.rentForLevel(grent, 1, 1) === 1440 && R.rentForLevel(grent, 1, 3) === 3460;
})());
ok('车站租金表 0 / 700 / 1600', R.stationRent(0) === 0 && R.stationRent(1) === 700 && R.stationRent(2) === 1600);

console.log('卖地筹钱');
const gsell = newGame(1);
R.buyProperty(gsell, 0, 1);
R.upgradeProperty(gsell, 0, 1);
const beforeSell = gsell.players[0].cash;
const quote = R.sellQuote(gsell, 1);
const got = R.sellProperty(gsell, 0, 1);
ok('变卖按已投入 60% 回收并清空归属与等级', quote === 520 && got === 520 && gsell.players[0].cash === beforeSell + 520 && gsell.owners[1] === undefined && gsell.levels[1] === undefined);
ok('不能重复变卖或不卖别人的地', R.sellProperty(gsell, 0, 1) === 0 && R.sellProperty(gsell, 1, 3) === 0);
const gst = newGame(1);
R.buyProperty(gst, 0, 9);
ok('车站变卖回收 60%', R.sellQuote(gst, 9) === 600 && R.sellProperty(gst, 0, 9) === 600);

const ga = newGame(1);
R.buyProperty(ga, 0, 1);
R.buyProperty(ga, 0, 3);
ga.players[0].cash = 500;
const rise = R.autoRaise(ga, 0, 1200, seq([0]));
ok('自动筹钱随机变卖直到够用', rise.sold.length === 2 && rise.raised === 780 && ga.players[0].cash === 1280 && Object.keys(ga.owners).length === 0);
const ga2 = newGame(1);
ga2.players[0].cash = 100;
const rise2 = R.autoRaise(ga2, 0, 500, seq([0]));
ok('没有地产可卖时停止筹钱', rise2.sold.length === 0 && rise2.raised === 0 && ga2.players[0].cash === 100);
const ga3 = newGame(1);
R.buyProperty(ga3, 0, 1);
R.buyProperty(ga3, 0, 3);
ga3.players[0].cash = 100;
const rise3 = R.autoRaise(ga3, 0, 200, seq([0.99]));
ok('固定随机数选择最后一块地', rise3.sold.length === 1 && rise3.sold[0] === 3 && ga3.owners[1] === 0 && ga3.owners[3] === undefined);

console.log('筹钱事件');
const gev = newGame(2);
ok('事件需付款金额：负现金 / 请奶茶按人数', R.eventRequired(gev, 0, R.eventById('dinner')) === 300 && R.eventRequired(gev, 0, R.eventById('treat')) === 300 && R.eventRequired(gev, 0, R.eventById('found')) === 0);
const gd = newGame(1);
gd.players[0].cash = 100;
const dry = R.applyEventDef(gd, 0, R.eventById('dinner'), { deferUser: true });
ok('玩家缺钱时可延迟结算事件', dry.deferred && !dry.applied && dry.need === 300 && gd.players[0].cash === 100 && !gd.players[0].bankrupt);
const gbot = newGame(1);
R.buyProperty(gbot, 1, 1);
gbot.players[1].cash = 50;
R.applyEventDef(gbot, 1, R.eventById('dinner'), { rng: seq([0]) });
ok('联系人缺钱自动随机卖地付款', !gbot.players[1].bankrupt && gbot.owners[1] === undefined && gbot.players[1].cash === 110);
const gub = newGame(1);
R.buyProperty(gub, 0, 1);
gub.players[0].cash = 100;
R.applyEventDef(gub, 0, R.eventById('dinner'));
ok('玩家放弃筹钱时事件直接导致破产', gub.players[0].bankrupt && gub.phase === 'over' && gub.owners[1] === undefined);
const gcol = newGame(1);
R.buyProperty(gcol, 0, 1);
gcol.players[0].cash = 50;
R.applyEventDef(gcol, 1, R.eventById('collect'), { rng: seq([0]) });
ok('收款事件里玩家缺钱也会自动卖地兜底', !gcol.players[0].bankrupt && gcol.players[0].cash === 210 && gcol.players[1].cash === R.START_CASH + 200);

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n全部通过');
