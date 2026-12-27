#!/usr/bin/env node
/* 斗地主纯规则单测：node tools/test-ddz.js（不依赖浏览器 / 第三方包） */
'use strict';
const R = require('../src/home/ddz-rules.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}
const C = (r, s) => ({ id: r + '-' + (s || 0), r: r, s: s || 0 });
const many = r => [0, 1, 2, 3].map(s => C(r, s));
const typeOf = cards => { const c = R.analyze(cards); return c && c.type; };

console.log('牌型识别');
ok('单张', typeOf([C(3)]) === 'single');
ok('对子', typeOf([C(3, 0), C(3, 1)]) === 'pair');
ok('三张', typeOf([C(5, 0), C(5, 1), C(5, 2)]) === 'triple');
ok('三带一', typeOf([C(5, 0), C(5, 1), C(5, 2), C(8, 0)]) === 'triple_single');
ok('三带一对', typeOf([C(5, 0), C(5, 1), C(5, 2), C(8, 0), C(8, 1)]) === 'triple_pair');
ok('三带一拒绝杂牌', !R.analyze([C(5, 0), C(5, 1), C(5, 2), C(8, 0), C(9, 0)]));
ok('顺子', typeOf([C(3), C(4), C(5), C(6), C(7)]) === 'straight');
ok('顺子不能带 2', !R.analyze([C(11), C(12), C(13), C(14), C(15)]));
ok('顺子至少 5 张', !R.analyze([C(3), C(4), C(5), C(6)]));
ok('连对', typeOf([C(3, 0), C(3, 1), C(4, 0), C(4, 1), C(5, 0), C(5, 1)]) === 'pair_straight');
ok('连对至少 3 对', !R.analyze([C(3, 0), C(3, 1), C(4, 0), C(4, 1)]));
ok('飞机', typeOf([C(3, 0), C(3, 1), C(3, 2), C(4, 0), C(4, 1), C(4, 2)]) === 'plane');
ok('飞机带单', typeOf([C(3, 0), C(3, 1), C(3, 2), C(4, 0), C(4, 1), C(4, 2), C(7, 0), C(9, 0)]) === 'plane_single');
ok('飞机带对', typeOf([C(3, 0), C(3, 1), C(3, 2), C(4, 0), C(4, 1), C(4, 2), C(7, 0), C(7, 1), C(9, 0), C(9, 1)]) === 'plane_pair');
ok('四带二', typeOf([...many(5), C(7, 0), C(9, 0)]) === 'four_two_single');
ok('四带两对', typeOf([...many(5), C(7, 0), C(7, 1), C(9, 0), C(9, 1)]) === 'four_two_pair');
ok('炸弹', typeOf(many(6)) === 'bomb');
ok('王炸', typeOf([C(16), C(17)]) === 'rocket');

console.log('大小比较');
ok('大单压小单', R.beats(R.analyze([C(4)]), R.analyze([C(3)])));
ok('小单不能压大单', !R.beats(R.analyze([C(3)]), R.analyze([C(4)])));
ok('顺子长度不同不能压', !R.beats(R.analyze([C(4), C(5), C(6), C(7), C(8), C(9)]), R.analyze([C(3), C(4), C(5), C(6), C(7)])));
ok('炸弹压顺子', R.beats(R.analyze(many(3)), R.analyze([C(4), C(5), C(6), C(7), C(8)])));
ok('王炸压炸弹', R.beats(R.analyze([C(16), C(17)]), R.analyze(many(15))));
ok('炸弹不能压王炸', !R.beats(R.analyze(many(15)), R.analyze([C(16), C(17)])));
ok('大炸弹压小炸弹', R.beats(R.analyze(many(6)), R.analyze(many(5))));

console.log('候选出牌与评估');
const deck = R.makeDeck();
ok('牌堆 54 张且不重复', deck.length === 54 && new Set(deck.map(c => c.id)).size === 54);
const hand = [C(3, 0), C(3, 1), C(3, 2), C(4, 0), C(4, 1), C(4, 2), C(5, 0), C(5, 1), C(5, 2),
  C(6, 0), C(6, 1), C(6, 2), C(7, 0), C(8, 0), C(9, 0), C(10, 0), C(11, 0), C(16), C(17), C(14), C(14), C(14), C(14)];
const moves = R.genMoves(hand);
ok('能生成候选牌路', moves.length > 50);
ok('候选牌路全部合法', moves.every(m => m.combo && m.cards.length && R.analyze(m.cards)));
ok('包含炸弹/王炸/飞机/顺子/连对', ['bomb', 'rocket', 'plane', 'straight', 'pair_straight'].every(t => moves.some(m => m.combo.type === t)));
ok('手牌强度：强牌 > 弱牌', R.handStrength([C(17), C(16), ...many(15), ...many(14)]) > R.handStrength([C(3), C(4), C(5), C(6), C(7)]));
ok('牌型结构评分：整顺优于散牌', R.shapeScore([C(3), C(4), C(5), C(6), C(7)], {}) > R.shapeScore([C(3), C(7), C(10), C(14), C(17)], {}));

console.log('边界规则');
ok('连对不能包含 2', !R.analyze([C(13, 0), C(13, 1), C(14, 0), C(14, 1), C(15, 0), C(15, 1)]));
ok('飞机不能包含 2', !R.analyze([C(14, 0), C(14, 1), C(14, 2), C(15, 0), C(15, 1), C(15, 2)]));
ok('四带二识别', (R.analyze([...many(5), C(7), C(8)]) || {}).type === 'four_two_single');
ok('四带二不能多带一张', !R.analyze([...many(5), C(7), C(8), C(9)]));
ok('炸弹压四带二', R.beats(R.analyze(many(6)), R.analyze([...many(5), C(7), C(8)])));
ok('四带二不能压炸弹', !R.beats(R.analyze([...many(5), C(7), C(8)]), R.analyze(many(6))));
const ps3 = R.analyze([C(3, 0), C(3, 1), C(4, 0), C(4, 1), C(5, 0), C(5, 1)]);
const ps4 = R.analyze([C(4, 0), C(4, 1), C(5, 0), C(5, 1), C(6, 0), C(6, 1), C(7, 0), C(7, 1)]);
ok('同牌型需同长度比较', !!ps3 && !!ps4 && ps3.type === 'pair_straight' && ps4.type === 'pair_straight' && !R.beats(ps4, ps3));
ok('顺子长度相同才比较大小', R.beats(R.analyze([C(4), C(5), C(6), C(7), C(8)]), R.analyze([C(3), C(4), C(5), C(6), C(7)])));
ok('飞机带单压小飞机带单', R.beats(R.analyze([...many(4).slice(0, 3), ...many(5).slice(0, 3), C(8), C(9)]), R.analyze([...many(3).slice(0, 3), ...many(4).slice(0, 3), C(8), C(9)])));
const lockG = { turn: 0, last: { seat: 1, cards: [C(15)], combo: R.analyze([C(15)]) } };
ok('管不上时合法候选为空', R.legalMoves([C(3), C(4)], lockG).length === 0);
ok('管得上时合法候选非空', R.legalMoves([C(16), C(17)], lockG).length > 0);

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n全部通过');
