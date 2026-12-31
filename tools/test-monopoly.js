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
const EV_N = R.EVENTS.length;
const evRng = i => seq([(i + 0.5) / EV_N]);
ok('事件数量 16 且按索引抽取', EV_N === 16);
const ge = newGame(1);
R.applyEvent(ge, 0, evRng(0));
ok('意外之财 +500', ge.players[0].cash === R.START_CASH + 500);
R.applyEvent(ge, 0, evRng(2));
ok('生日红包 +600', ge.players[0].cash === R.START_CASH + 1100);
const gh = newGame(1);
gh.players[0].pos = 7;
R.applyEvent(gh, 0, evRng(5));
ok('顺路回家：回起点并领过路费', gh.players[0].pos === 0 && gh.players[0].cash === R.START_CASH + R.PASS_GO);
ok('顺路回家文案包含过路费与停靠奖励', R.eventById('home').text.indexOf(String(R.PASS_GO + R.STOP_BONUS)) >= 0);
const gevMove = newGame(1);
gevMove.players[0].pos = 18;
const resMoved = R.applyEventDef(gevMove, 0, R.eventById('ride'));
ok('事件移动返回起点与终点供落点结算', resMoved.movedFrom === 18 && resMoved.movedTo === 1 && resMoved.skipLanding === false);
const gr = newGame(1);
gr.players[0].pos = 18;
R.applyEvent(gr, 0, evRng(6));
ok('搭顺风车前进 3 格并结算过起点', gr.players[0].pos === 1 && gr.players[0].cash === R.START_CASH + R.PASS_GO);
const gco = newGame(2);
R.applyEvent(gco, 0, evRng(7));
ok('收租日：每人给 200', gco.players[0].cash === R.START_CASH + 400 && gco.players[1].cash === R.START_CASH - 200 && gco.players[2].cash === R.START_CASH - 200);
const gtr = newGame(2);
R.applyEvent(gtr, 0, evRng(8));
ok('请喝奶茶：每人扣 150', gtr.players[0].cash === R.START_CASH - 300 && gtr.players[1].cash === R.START_CASH + 150 && gtr.players[2].cash === R.START_CASH + 150);
const gback = newGame(1);
gback.players[0].pos = 5;
R.applyEvent(gback, 0, evRng(9));
ok('走错路了：往回走 3 格', gback.players[0].pos === 2 && gback.players[0].cash === R.START_CASH);
const gstn = newGame(1);
gstn.players[0].pos = 17;
R.applyEvent(gstn, 0, evRng(10));
ok('搭上列车：前往最近车站并结算过起点', gstn.players[0].pos === 9 && gstn.players[0].cash === R.START_CASH + R.PASS_GO);
const gjail = newGame(1);
gjail.players[0].pos = 3;
R.applyEvent(gjail, 0, evRng(11));
ok('违章罚款：进监狱并暂停一回合', gjail.players[0].pos === R.jailIndex(gjail) && gjail.players[0].jail === 1);
const gfree = newGame(1);
R.applyEvent(gfree, 0, evRng(12));
ok('免租券：获得一张免租券', gfree.players[0].freeRent === 1);
const gride5 = newGame(1);
R.applyEvent(gride5, 0, evRng(13));
ok('顺风车升级：前进 5 格', gride5.players[0].pos === 5);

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
ok('平衡参数：初始 3000 / 过路费 500 / 停靠起点 300 / 所得税 500 / 租金 ×6', R.START_CASH === 3000 && R.PASS_GO === 500 && R.STOP_BONUS === 300 && R.TAX === 500 && R.RENT_SCALE === 6);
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

console.log('多地图（小 20 格 / 中 28 格 / 大 36 格）');
ok('地图列表 small / medium / large', JSON.stringify(R.MAP_IDS) === '["small","medium","large"]');
const bm = R.MAPS.medium.tiles;
const bl = R.MAPS.large.tiles;
ok('中地图 28 格 · 8×8 · 16 块地产 + 2 座车站', bm.length === 28 && R.MAPS.medium.size === 8 && bm.filter(t => t.type === 'prop').length === 16 && bm.filter(t => t.type === 'station').length === 2);
ok('大地图 36 格 · 10×10 · 20 块地产 + 4 座车站', bl.length === 36 && R.MAPS.large.size === 10 && bl.filter(t => t.type === 'prop').length === 20 && bl.filter(t => t.type === 'station').length === 4);
ok('中地图 8 组各 2 块地 / 大地图 10 组各 2 块地', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].every(g => R.groupTiles(g, 'medium').length === 2) && ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].every(g => R.groupTiles(g, 'large').length === 2));
ok('中地图四角 0/7/14/21 = 起点/监狱/停车/巡警', bm[0].type === 'start' && bm[7].type === 'jail' && bm[14].type === 'parking' && bm[21].type === 'police');
ok('大地图四角 0/9/18/27 = 起点/监狱/停车/巡警', bl[0].type === 'start' && bl[9].type === 'jail' && bl[18].type === 'parking' && bl[27].type === 'police');
ok('tilePos 按地图尺寸铺满外圈且不重复', (() => {
  const check = (x, size) => {
    const seen = {};
    const tiles = R.boardOf(x);
    for (let i = 0; i < tiles.length; i++) {
      const p = R.tilePos(i, x);
      if (!(p[0] >= 1 && p[0] <= size && p[1] >= 1 && p[1] <= size)) return false;
      if (p[0] > 1 && p[0] < size && p[1] > 1 && p[1] < size) return false;
      const k = p[0] + ',' + p[1];
      if (seen[k]) return false;
      seen[k] = 1;
    }
    return R.tilePos(0, x).join() === [size, size].join() &&
      R.tilePos(size - 1, x).join() === [size, 1].join() &&
      R.tilePos((size - 1) * 2, x).join() === [1, 1].join() &&
      R.tilePos((size - 1) * 3, x).join() === [1, size].join();
  };
  return check('medium', 8) && check('large', 10) && check(R.BOARD, 6);
})());
const gm = R.createGame([{ name: '阿澈', contactId: 'c1' }], { rng: seq([0]), userName: '我', now: 1, map: 'medium' });
const gl = R.createGame([{ name: '阿澈', contactId: 'c1' }], { rng: seq([0]), userName: '我', now: 1, map: 'large' });
ok('createGame 记录地图并默认小地图', gm.map === 'medium' && gl.map === 'large' && newGame(1).map === 'small');
ok('moveBy 按当前地图长度绕圈（中 28 / 大 36）', (() => {
  const m = R.moveBy(26, 4, gm);
  const l = R.moveBy(34, 4, gl);
  return m.pos === 2 && m.passedStart && l.pos === 2 && l.passedStart && R.moveBy(0, 6, gm).pos === 6 && !R.moveBy(0, 6, gm).passedStart;
})());
ok('大地图 tileAt 取到对应格', R.tileAt(35, gl).group === 'J' && R.tileAt(35, gl).type === 'prop' && R.tileAt(29, gl).type === 'station');
ok('中/大地图监狱索引分别为 7 / 9', R.jailIndex(gm) === 7 && R.jailIndex(gl) === 9 && R.jailIndex(newGame(1)) === 5);
ok('中地图买地 / 集齐同组租金与地图绑定', (() => {
  R.buyProperty(gm, 0, 1);
  const single = R.rentForLevel(gm, 1, 0) === 480 && R.rentOf(gm, 1) === 480;
  R.buyProperty(gm, 0, 3);
  return single && R.ownsGroup(gm, 0, 'A') && R.rentOf(gm, 1) === 720 && gm.players[0].cash === R.START_CASH - 600 - 700;
})());
ok('中地图车站集齐 2 座租金 1600；大地图 4 座递进', (() => {
  gm.players[0].cash = 99999;
  gl.players[0].cash = 99999;
  R.buyProperty(gm, 0, 12); R.buyProperty(gm, 0, 25);
  const two = R.rentOf(gm, 12) === 1600 && R.stationTiles(gm).length === 2;
  [7, 16, 29, 34].forEach(i => R.buyProperty(gl, 0, i));
  return two && R.rentOf(gl, 7) === 3800 && R.stationRent(3) === 2600 && R.stationRent(4) === 3800 && R.stationTiles(gl).length === 4;
})());
ok('非法地图名回退小地图', R.createGame([{ name: '阿澈', contactId: 'c1' }], { rng: seq([0]), now: 1, map: 'huge' }).map === 'small' && R.mapOf('bad').id === 'small');

console.log('回合上限 / 拍卖折扣');
const glim = R.createGame([{ name: '阿澈', contactId: 'c1' }], { rng: seq([0]), userName: '我', now: 1, turnLimit: 2 });
R.buyProperty(glim, 0, 1);
R.endTurn(glim);
ok('未到回合上限继续对局', glim.phase === 'play' && glim.turnCount === 1);
R.endTurn(glim);
ok('到行动上限按总资产结算', glim.phase === 'over' && glim.winner === 0 && glim.userWin === true && glim.log.some(x => x.includes('行动上限')));
const gauc = newGame(1);
ok('buyProperty 支持折扣价', R.buyProperty(gauc, 0, 1, 480) && gauc.players[0].cash === R.START_CASH - 480 && gauc.owners[1] === 0);
ok('折扣价不够时买不了', (() => { const t = newGame(1); t.players[0].cash = 400; return !R.buyProperty(t, 0, 1, 480) && t.owners[1] === undefined; })());

console.log('随机玩法');
{
  const gr = newGame(2);
  gr.owners[1] = 1; gr.levels[1] = 0;
  const baseRent = R.rentOf(gr, 1);
  gr.rand = { modeId: 'rentUp', eventId: '' };
  ok('租金高涨模式提升租金', R.rentOf(gr, 1) > baseRent && R.rentOf(gr, 1) === Math.round(baseRent * 1.5 / 10) * 10);
  gr.rand = { modeId: '', eventId: 'rentDown' };
  ok('租金降温事件降低租金', R.rentOf(gr, 1) < baseRent && R.rentOf(gr, 1) === Math.round(baseRent * 0.7 / 10) * 10);
  ok('囤地热提高联系人买地意愿', R.botWantsBuy(function () { return 0.85; }, { rand: { modeId: 'greedy' } }) === true && R.botWantsBuy(function () { return 0.85; }, { rand: null }) === false);
}

console.log('抵押 / 赎回 / 交易');
{
  const g = R.createGame([{ name: 'A' }, { name: 'B' }], { map: 'small', rng: function () { return 0.1; } });
  const t = R.boardOf(g).find(function (x) { return x.type === 'prop'; });
  g.owners[t.i] = 0; g.levels[t.i] = 1; g.players[0].cash = 1000;
  const mq = R.mortgageQuote(g, t.i);
  ok('抵押地产获得资金并停止收租', R.mortgageProperty(g, 0, t.i) === mq && g.players[0].cash === 1000 + mq && R.rentOf(g, t.i) === 0 && R.isMortgaged(g, t.i));
  ok('抵押期间不能升级', !R.upgradeProperty(g, 0, t.i));
  g.players[0].cash = 5000;
  ok('赎回恢复收租并扣费', R.redeemProperty(g, 0, t.i) && !R.isMortgaged(g, t.i) && R.rentOf(g, t.i) > 0 && g.players[0].cash < 5000);
  g.owners[t.i] = 1; g.players[0].cash = 99999;
  const price = R.tradeQuote(g, t.i);
  ok('交易把地产转给买家并结算现金', R.executeTrade(g, 0, 1, t.i, price) && g.owners[t.i] === 0 && g.players[1].cash >= price);
  g.owners[t.i] = 1;
  ok('AI 谈判按价格与局势随机决定', R.aiAcceptTrade(g, 1, t.i, 0, function () { return 0.99; }) === false && R.aiAcceptTrade(g, 1, t.i, price * 3, function () { return 0.01; }) === true);
}

console.log('事件牌堆与 AI 主动交易');
{
  const g = R.createGame([{ name: 'A' }, { name: 'B' }], { map: 'small', rng: function () { return 0.1; } });
  const ids = [];
  for (let i = 0; i < 8; i++) { const ev = R.drawPileEvent(g, 'chance', function () { return 0.3; }); if (ev) ids.push(ev.id); }
  ok('机会牌堆 8 张不重复', ids.length === 8 && new Set(ids).size === 8);
  const ev9 = R.drawPileEvent(g, 'chance', function () { return 0.3; });
  ok('机会牌堆抽完自动洗回', !!ev9 && R.EVENT_PILES.chance.indexOf(ev9.id) >= 0);
  const t = R.boardOf(g).find(function (x) { return x.type === 'prop'; });
  g.owners[t.i] = 0; g.players[1].cash = 99999;
  const offer = R.botTradeOffer(g, 1, function () { return 0; });
  ok('AI 会向玩家发起收购报价', !!(offer && offer.type === 'tradeOffer' && offer.from === 1 && offer.tile === t.i && offer.price > 0));
  R.executeTrade(g, offer.from, 0, offer.tile, offer.price);
  ok('成交后转给买家并提高交易信任', g.owners[offer.tile] === 1 && g.tradeTrust && g.tradeTrust[0] === 1);
}

console.log('挑战难度');
{
  const ge = R.createGame([{ name: '阿澈' }, { name: '小满' }], { rng: seq([0]), userName: '我', now: 1, diff: 'easy' });
  const gn = R.createGame([{ name: '阿澈' }, { name: '小满' }], { rng: seq([0]), userName: '我', now: 1, diff: 'normal' });
  const gh = R.createGame([{ name: '阿澈' }, { name: '小满' }], { rng: seq([0]), userName: '我', now: 1, diff: 'hard' });
  ok('简单联系人 8 折现金 / 普通不变 / 困难 1.25 倍（玩家不变）',
    ge.players[1].cash === 2400 && gn.players[1].cash === 3000 && gh.players[1].cash === 3750 && ge.players[0].cash === 3000);
  ok('三档难度写入对局并可归一化', ge.diff === 'easy' && gh.diff === 'hard' && R.normalizeDiff('bad') === 'normal');
  ok('简单联系人买地更保守', R.botWantsBuy(() => 0.6, { diff: 'easy' }) === false && R.botWantsBuy(() => 0.6, { diff: 'normal' }) === true);
  ok('困难联系人买地更积极', R.botWantsBuy(() => 0.85, { diff: 'hard' }) === true && R.botWantsBuy(() => 0.85, { diff: 'easy' }) === false);
  ok('难度影响升级阈值', R.botWantsUpgrade(() => 0.5, { diff: 'easy' }) === false && R.botWantsUpgrade(() => 0.5, { diff: 'normal' }) === true);
}

console.log('布局回归');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'css', 'home', 'monopoly.css'), 'utf8');
ok('.mp 是纵向滚动容器且直接子项不压缩（.mp-hero 不会裁掉开房间按钮）',
  /\.mp\{[\s\S]*?display:flex;flex-direction:column[\s\S]*?\}/.test(css) && /\.mp > \*\{flex:0 0 auto\}/.test(css));

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n全部通过');
