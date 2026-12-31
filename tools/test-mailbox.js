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

console.log('设置与概率（对齐言字卡 / mochi）');
const defCfg = B.normCfg(null);
ok('默认设置齐全',
  defCfg.minCardCount === 20 && defCfg.maxCardCount === 50 && defCfg.punctEnabled === false &&
  defCfg.writeEnabled === true && defCfg.dailyMaxLetters === 1 && defCfg.writeProbability === 60 &&
  defCfg.minWriteMinutes === 1 && defCfg.maxWriteMinutes === 60 &&
  defCfg.replyProbability === 80 && defCfg.minReplyMinutes === 1 && defCfg.maxReplyMinutes === 480 &&
  defCfg.useKaomoji === true && defCfg.useEmoji === true &&
  defCfg.attachSticker === true && defCfg.attachImage === true &&
  defCfg.minAttachCount === 0 && defCfg.maxAttachCount === 1);
const clamped = B.normCfg({
  minCardCount: 0, maxCardCount: 5, dailyMaxLetters: 999, writeProbability: 200,
  minWriteMinutes: 90, maxWriteMinutes: 10, replyProbability: -8,
  minReplyMinutes: 0, maxReplyMinutes: 5000, minAttachCount: 7, maxAttachCount: 2,
  useKaomoji: 0, attachImage: false
});
ok('设置越界收敛且区间 max 不小于 min',
  clamped.minCardCount === 1 && clamped.maxCardCount === 5 && clamped.dailyMaxLetters === 99 &&
  clamped.writeProbability === 100 && clamped.minWriteMinutes === 90 && clamped.maxWriteMinutes === 90 &&
  clamped.replyProbability === 0 && clamped.minReplyMinutes === 1 && clamped.maxReplyMinutes === 1440 &&
  clamped.minAttachCount === 7 && clamped.maxAttachCount === 7 &&
  clamped.useKaomoji === false && clamped.attachImage === false);
const migrated = B.normCfg({ replyPct: 40, replyMinSec: 120, replyMaxSec: 600, activeOn: true, activePct: 25, activeMin: 5, activeMax: 15 });
ok('旧短字段迁移到新字段', migrated.replyProbability === 40 && migrated.minReplyMinutes === 2 && migrated.maxReplyMinutes === 10 && migrated.writeEnabled === true && migrated.writeProbability === 25 && migrated.minWriteMinutes === 5 && migrated.maxWriteMinutes === 15);
const never = B.scheduleReply({ replyProbability: 0 }, 1000, function () { return 0; });
ok('回信概率 0 不回信', never.due === 0 && never.noReply === true);
const always = B.scheduleReply({ replyProbability: 100, minReplyMinutes: 1, maxReplyMinutes: 8 }, 1000, seqRng([0, 0]));
ok('回信概率 100 按最短延迟（分钟）排期', always.due === 1000 + 60000 && always.noReply === false);
const maxDelay = B.scheduleReply({ replyProbability: 100, minReplyMinutes: 1, maxReplyMinutes: 8 }, 1000, seqRng([0, 0.999]));
ok('回信延迟取到上限 8 分钟', maxDelay.due === 1000 + 8 * 60000);
const half = B.scheduleReply({ replyProbability: 50 }, 1000, seqRng([0.4, 0]));
ok('回信概率 50 在 40% 时命中', half.noReply === false && half.due > 1000);
const halfMiss = B.scheduleReply({ replyProbability: 50 }, 1000, function () { return 0.6; });
ok('回信概率 50 在 60% 时未命中', halfMiss.noReply === true && halfMiss.due === 0);

console.log('信件正文与夹图');
const c22 = { minCardCount: 2, maxCardCount: 2 };
ok('按字卡条数抽张数并空格相连', B.composeLetterText('ta', c22, '', { pool: ['A', 'B', 'C'], rng: seqRng([0, 0, 0.5]) }) === 'A B');
ok('库里不够按库里那么多张写', B.composeLetterText('ta', { minCardCount: 20, maxCardCount: 50 }, '', { pool: ['A', 'B', 'C'], rng: function () { return 0; } }) === 'A A A');
ok('拼接随机标点按符号池抽', B.composeLetterText('ta', { minCardCount: 2, maxCardCount: 2, punctEnabled: true }, '', { pool: ['A', 'B'], rng: seqRng([0, 0, 0.5, 0]) }) === 'A，B');
ok('前一张已以标点结尾时退回空格', B.joinLetterParts(['甲。', '乙', '丙'], { punctEnabled: true }, seqRng([0, 0])) === '甲。 乙，丙');
ok('关标点固定用空格', B.joinLetterParts(['甲。', '乙'], { punctEnabled: false }, function () { return 0; }) === '甲。 乙');
ok('颜文字 / emoji 开关默认进入字卡池结构正确', B.cardsFor('ta', defCfg, '').every(function (t) { return typeof t === 'string' && t.trim(); }));
const body = B.makeReplyBody('ta', { title: '晚安', body: '' }, { cfg: c22, pool: ['A', 'B', 'A'], name: '小安', rng: seqRng([0, 0, 0.5, 0]) });
ok('回信按张数拼句且带落款', body.indexOf('A B') >= 0 && body.slice(-4) === '——小安');
const fb = B.makeReplyBody('ta', {}, { cfg: c22, pool: [], name: 'TA', rng: function () { return 0; } });
ok('空字卡池使用内置兜底', fb.indexOf('——TA') >= 0 && fb.length > 8);
const bigImg = 'data:image/png;base64,' + 'x'.repeat(700);
ok('夹图按张数区间抽且过滤短图', B.pickLetterImgs('ta', { minAttachCount: 1, maxAttachCount: 2 }, { imgPool: [bigImg, 'mref:abc', 'data:image/png;base64,short'], rng: seqRng([0, 0, 0]) }).length === 1);
ok('夹图最少为 0 时可一张都不夹', B.pickLetterImgs('ta', { minAttachCount: 0, maxAttachCount: 1 }, { imgPool: [bigImg], rng: function () { return 0; } }).length === 0);
ok('上下都填 0 一封不夹', B.pickLetterImgs('ta', { minAttachCount: 0, maxAttachCount: 0 }, { imgPool: [bigImg], rng: function () { return 0; } }).length === 0);
ok('夹图上限 2 且不重复', B.pickLetterImgs('ta', { minAttachCount: 2, maxAttachCount: 2 }, { imgPool: [bigImg, 'mref:abc'], rng: function () { return 0; } }).length === 2);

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

console.log('多草稿与旧单草稿迁移');
const legacyDoc = { byContact: { ta: { letters: [], draft: { title: '旧草稿', body: '旧内容', paper: 'rose', replyTo: '', imgs: ['data:image/png;base64,' + 'x'.repeat(700)] }, seeded: false } } };
const legacyBox = B.boxOf(legacyDoc, 'ta');
const legacyList = B.draftsOf(legacyBox);
ok('旧单草稿自动迁入多草稿', legacyList.length === 1 && legacyList[0].title === '旧草稿' && legacyList[0].id && legacyList[0].paper === 'rose' && legacyList[0].imgs.length === 1 && legacyBox.drafts.length === 1);
ok('旧草稿迁移后保留旧字段镜像', legacyBox.draft && legacyBox.draft.title === '旧草稿' && legacyBox.draft.body === '旧内容' && legacyBox.draft.imgs.length === 1);
const multiBox = B.boxOf({ byContact: { ta: { letters: [], seeded: false } } }, 'ta');
const multiList = B.syncBoxDrafts(multiBox, [
  { id: 'd1', title: '新信草稿', body: '第一封', paper: 'ivory', replyTo: '', imgs: [], at: 100 },
  { id: 'd2', title: '回信草稿', body: '第二封', paper: 'mist', replyTo: 'ml1', imgs: [], at: 200 },
  { id: 'd3', title: '', body: '', paper: 'ivory', replyTo: '', imgs: [], at: 300 }
]);
ok('多草稿保留并过滤空草稿与按时间倒序', multiList.length === 2 && multiList[0].id === 'd2' && multiList[1].id === 'd1');
ok('多草稿镜像最近一份到旧 draft 字段', multiBox.draft && multiBox.draft.body === '第二封' && multiBox.draft.paper === 'mist' && multiBox.draft.replyTo === 'ml1');
ok('draftsOf 同时兼容只有旧 draft 的对象', B.draftsOf({ draft: { title: '只有旧档', body: 'x', paper: 'ivory', replyTo: '' } }).length === 1);
ok('回复标题不重复叠加前缀', B.replyTitleOf({ title: '回信 · 测试来信' }) === '回信 · 测试来信' && B.replyTitleOf({ title: '测试来信' }) === '回信 · 测试来信');

console.log('到点回信');
const dueDoc = { byContact: { ta: { cfg: c22, letters: [
  { id: 'past', from: 'me', title: '晚安', body: '睡啦', paper: 'rose', replyDue: Date.now() - 10, replied: false },
  { id: 'future', from: 'me', title: '明天', body: 'hi', replyDue: Date.now() + 60000, replied: false },
  { id: 'in', from: 'contact', title: '来信', body: '早', replyDue: Date.now() - 10, replied: false }
] } } };
const changed = B.processDue(dueDoc, { pool: ['A', 'B'], rng: function () { return 0; } });
const list = dueDoc.byContact.ta.letters;
const orig = list.filter(function (l) { return l.id === 'past'; })[0];
const future = list.filter(function (l) { return l.id === 'future'; })[0];
const reply = list.filter(function (l) { return l.from === 'contact' && l.replyTo === 'past'; })[0];
ok('到点信只处理未回寄出信', changed === true && orig.replied === true && orig.replyDue === 0 && !!orig.replyId);
ok('生成带 replyTo 的联系人回信', !!reply && reply.id === orig.replyId && reply.read === false && reply.paper === 'rose' && reply.kind === 'reply');
ok('未到点与来信不处理', future.replied === false && list.filter(function (l) { return l.from === 'contact'; }).length === 2);
ok('再次处理不重复生成', B.processDue(dueDoc, { pool: ['A'], rng: function () { return 0; } }) === false);

console.log('主动来信与每日上限');
const now0 = new Date(2026, 11, 27, 12, 0, 0).getTime();
const activeDoc = { byContact: { ta: { cfg: { writeEnabled: false }, letters: [] } } };
const offAdded = B.processActive(activeDoc, { now: now0, rng: function () { return 0; }, pool: ['A'] });
ok('主动写信关闭时不生成', offAdded.length === 0 && !activeDoc.byContact.ta.nextActiveAt);
activeDoc.byContact.ta.cfg = { writeEnabled: true, writeProbability: 100, dailyMaxLetters: 1, minWriteMinutes: 30, maxWriteMinutes: 30, minCardCount: 2, maxCardCount: 2 };
activeDoc.byContact.ta.letters.push({ id: 'seed', kind: 'proactive', seed: true, from: 'contact', at: now0 });
const firstRun = B.processActive(activeDoc, { now: now0, rng: function () { return 0; }, pool: ['A', 'B'] });
const scheduled = activeDoc.byContact.ta.nextActiveAt;
ok('首次只排下一次时间不生成', firstRun.length === 0 && scheduled === now0 + 30 * 60000);
const activeFuture = B.processActive(activeDoc, { now: scheduled - 1, rng: function () { return 0; }, pool: ['A', 'B'] });
ok('未到点不生成', activeFuture.length === 0 && activeDoc.byContact.ta.letters.length === 1);
const dueActive = B.processActive(activeDoc, { now: scheduled, rng: function () { return 0; }, pool: ['A', 'B'], nameOf: function () { return '小安'; } });
const actLetter = dueActive[0];
ok('到点生成未读来信并带落款（种子信不占每日额度）', dueActive.length === 1 && actLetter && actLetter.from === 'contact' && actLetter.kind === 'proactive' && actLetter.read === false && actLetter.body.slice(-4) === '——小安');
ok('生成后下一次时间顺延', activeDoc.byContact.ta.nextActiveAt === scheduled + 30 * 60000);
ok('每日上限 1 封后同日不再主动写', B.processActive(activeDoc, { now: activeDoc.byContact.ta.nextActiveAt, rng: function () { return 0; }, pool: ['A', 'B'] }).length === 0 && activeDoc.byContact.ta.letters.filter(function (l) { return l.kind === 'proactive' && !l.seed; }).length === 1);
activeDoc.byContact.ta.cfg.writeProbability = 0;
activeDoc.byContact.ta.nextActiveAt = now0 + 86400000 + 1000;
const missActive = B.processActive(activeDoc, { now: activeDoc.byContact.ta.nextActiveAt, rng: function () { return 0.9; }, pool: ['A'] });
ok('主动概率 0 不生成但继续排下一次', missActive.length === 0 && activeDoc.byContact.ta.nextActiveAt === now0 + 86400000 + 1000 + 30 * 60000);
ok('每日上限 0 等于不再主动写', B.activeDueAt({ cfg: { writeEnabled: true, dailyMaxLetters: 0 }, nextActiveAt: 12345 }) === 0);
ok('nextTickAt 同时考虑回信与主动写信', B.nextTickAt({ byContact: { ta: { cfg: { writeEnabled: true, dailyMaxLetters: 1 }, nextActiveAt: 900, letters: [{ id: 'x', from: 'me', replyDue: 500, replied: false }] } } }) === 500 && B.nextTickAt({ byContact: { ta: { cfg: { writeEnabled: true, dailyMaxLetters: 1 }, nextActiveAt: 300, letters: [] } } }) === 300);
ok('todayCountProactive 只数当天非种子主动信', B.todayCountProactive(activeDoc.byContact.ta, now0) === 1 && B.todayCountProactive(activeDoc.byContact.ta, now0 + 86400000) === 0);

console.log(failed ? '信箱规则单测失败 ' + failed + ' 项' : '信箱规则单测全部通过');
process.exit(failed ? 1 : 0);
