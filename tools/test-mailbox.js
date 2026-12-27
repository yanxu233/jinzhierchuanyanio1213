#!/usr/bin/env node
/* 信箱纯规则单测：node tools/test-mailbox.js（不依赖浏览器 / 第三方包） */
'use strict';
const B = require('../src/home/mailbox.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}
function seqRng(values) {
  let i = 0;
  return function () { return values[Math.min(i++, values.length - 1)]; };
}

console.log('常量与关键词');
ok('信纸四种', B.PAPERS.length === 4 && B.PAPERS.map(function (p) { return p.id; }).join(',') === 'ivory,mist,rose,night');
ok('回复延迟区间合法', B.REPLY_MIN > 0 && B.REPLY_MAX > B.REPLY_MIN);
ok('关键词映射晚安 / 吃饭 / 天气', B.replyPaths('晚安').indexOf('reply.晚安') === 0 && B.replyPaths('一起吃饭').indexOf('reply.吃饭') === 0 && B.replyPaths('降温了').indexOf('reply.天气') === 0);
ok('未命中走通用分类', B.replyPaths('随口一句')[0] === 'import.主字卡');
ok('分类末尾兜底', B.replyPaths('').slice(-3).join(',') === 'import.主字卡,reply.通用,reply.导入');

console.log('信箱盒与到期');
const doc = { byContact: {} };
const b = B.boxOf(doc, 'ta');
ok('boxOf 新建信箱盒', !!b && b.seeded === false && Array.isArray(b.letters) && b.draft === null);
b.letters.push({ id: '' }, { id: 'a', from: 'me', replyDue: 500, replied: false }, { id: 'b', from: 'me', replyDue: 100, replied: true }, { id: 'c', from: 'contact', replyDue: 1 }, { id: 'd', from: 'me', replyDue: 300, replied: false });
b.draft = 'bad';
ok('boxOf 过滤无 id 信并清洗草稿', B.boxOf(doc, 'ta').letters.length === 4 && B.boxOf(doc, 'ta').draft === null);
ok('nextDueAt 取最早未回寄出信', B.nextDueAt(doc) === 300);
doc.byContact.ta.letters.push({ id: 'e', from: 'me', replyDue: 200, replied: false });
ok('nextDueAt 随新增提前', B.nextDueAt(doc) === 200);
ok('nextDueAt 没有待回返回 0', B.nextDueAt({ byContact: { ta: { letters: [{ id: 'x', from: 'me', replied: true, replyDue: 5 }] } } }) === 0);

console.log('回信生成');
const body = B.makeReplyBody('ta', { title: '晚安', body: '' }, { pool: ['A', 'B', 'A'], name: '小安', rng: seqRng([0, 0.5, 0]) });
ok('回信两句不重复且带落款', body.indexOf('A\nB') >= 0 && body.slice(-4) === '——小安');
const dup = B.makeReplyBody('ta', {}, { pool: ['X', 'X', 'Y'], name: 'TA', rng: seqRng([0, 0, 0.9, 0]) });
ok('重复候选跳过并补足/保底', dup.indexOf('——TA') >= 0 && dup.indexOf('X') >= 0);
const fb = B.makeReplyBody('ta', {}, { pool: [], name: 'TA', rng: function () { return 0; } });
ok('空字卡池使用内置兜底', fb.indexOf('——TA') >= 0 && fb.length > 8);

console.log('到点回信');
const dueDoc = { byContact: { ta: { letters: [
  { id: 'past', from: 'me', title: '晚安', body: '睡啦', paper: 'rose', replyDue: Date.now() - 10, replied: false },
  { id: 'future', from: 'me', title: '明天', body: 'hi', replyDue: Date.now() + 60000, replied: false },
  { id: 'in', from: 'contact', title: '来信', body: '早', replyDue: Date.now() - 10, replied: false }
] } } };
const changed = B.processDue(dueDoc);
const list = dueDoc.byContact.ta.letters;
const orig = list.filter(function (l) { return l.id === 'past'; })[0];
const future = list.filter(function (l) { return l.id === 'future'; })[0];
const reply = list.filter(function (l) { return l.from === 'contact' && l.replyTo === 'past'; })[0];
ok('到点信只处理未回寄出信', changed === true && orig.replied === true && orig.replyDue === 0 && !!orig.replyId);
ok('生成带 replyTo 的联系人回信', !!reply && reply.id === orig.replyId && reply.read === false && reply.paper === 'rose');
ok('未到点与来信不处理', future.replied === false && list.filter(function (l) { return l.from === 'contact'; }).length === 2);
ok('再次处理不重复生成', B.processDue(dueDoc) === false);

console.log(failed ? '信箱规则单测失败 ' + failed + ' 项' : '信箱规则单测全部通过');
process.exit(failed ? 1 : 0);
