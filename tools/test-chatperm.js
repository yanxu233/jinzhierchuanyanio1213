/* 七个聊天框统一权限单测：node tools/test-chatperm.js */
'use strict';
const assert = require('assert');
const path = require('path');

function fakeStorage() {
  const map = {};
  return {
    data: map,
    getItem(k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem(k, v) { map[k] = String(v); },
    removeItem(k) { delete map[k]; }
  };
}

global.localStorage = fakeStorage();
global.window = global;
global.Y = { util: { saveFail() {} } };
const P = require(path.join(__dirname, '..', 'src', 'shared', 'chatperm.js'));

/* 默认值：雪迹默认只发桌面聊天；转发默认只覆盖原有三个框 */
let d = P.load();
assert.deepStrictEqual(P.allowed('snow'), ['chat']);
assert.deepStrictEqual(P.allowed('fwdIn'), ['chat', 'sms', 'dm']);
assert.deepStrictEqual(P.allowed('fwdOut'), ['chat', 'sms', 'dm']);
assert.strictEqual(P.allowed('proact').length, 7);
assert.strictEqual(P.allowed('reply').length, 7);
assert.strictEqual(P.can('snow', 'sms'), false);
assert.strictEqual(P.can('proact', 'chat'), true);
assert.strictEqual(P.can('proact', 'music'), true);

/* 全局开关 */
P.setGlobal('snow', 'sms', true);
assert.strictEqual(P.can('snow', 'sms'), true);
assert.deepStrictEqual(P.allowed('snow'), ['chat', 'sms']);
P.setGlobalAll('proact', false);
assert.deepStrictEqual(P.allowed('proact'), []);
P.setGlobalAll('proact', true);

/* 按联系人覆盖：默认跟随全局；单独覆盖不影响全局和其他联系人 */
assert.strictEqual(P.hasOverride('c2'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c2'), true);
P.setContact('proact', 'qchat', false, 'c2');
assert.strictEqual(P.hasOverride('c2'), true);
assert.strictEqual(P.can('proact', 'qchat', 'c2'), false);
assert.strictEqual(P.can('proact', 'qchat', 'ta'), true);
P.setGlobal('proact', 'chat', false);
assert.strictEqual(P.can('proact', 'chat', 'ta'), false);
assert.strictEqual(P.can('proact', 'chat', 'c2'), true); /* 覆盖时复制了当时的全局值 */
P.setContact('proact', 'chat', false, 'c2');
assert.strictEqual(P.can('proact', 'chat', 'c2'), false);
assert.strictEqual(P.can('proact', 'chat', 'ta'), false);
P.resetContact('c2');
assert.strictEqual(P.hasOverride('c2'), false);
assert.strictEqual(P.can('proact', 'chat', 'c2'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c2'), true);

/* 首次迁移：旧跨页转发的来源开关迁入新的转发来源权限 */
global.localStorage = fakeStorage();
global.localStorage.setItem('yanio.relay.v1', JSON.stringify({ fwd: { chat: false, sms: false } }));
d = P.load();
assert.strictEqual(d.global.fwdOut.chat, false);
assert.strictEqual(d.global.fwdOut.sms, false);
assert.strictEqual(d.global.fwdOut.dm, false);
assert.strictEqual(d.global.fwdIn.chat, true);
assert.deepStrictEqual(d.global.snow, { chat: true, sms: false, dm: false, qchat: false, vchat: false, tchat: false, music: false });

/* 归一化容错：非法值回退默认，未知联系人/框被忽略 */
global.localStorage = fakeStorage();
global.localStorage.setItem('yanio.chatperm.v1', JSON.stringify({
  global: { proact: 'bad', snow: { chat: 0, sms: 1 } },
  byContact: { '': { override: true }, bad: { override: false }, ok: { override: true, reply: { chat: 0 } } }
}));
d = P.load();
assert.strictEqual(d.global.proact.chat, true);
assert.strictEqual(d.global.snow.chat, false);
assert.strictEqual(d.global.snow.sms, true);
assert.strictEqual(d.byContact.bad, undefined);
assert.strictEqual(d.byContact[''], undefined);
assert.strictEqual(d.byContact.ok.override, true);
assert.strictEqual(d.byContact.ok.reply.chat, false);
assert.strictEqual(d.byContact.ok.reply.sms, true);
assert.strictEqual(P.can('reply', 'chat', 'ok'), false);
assert.strictEqual(P.can('reply', 'chat', 'other'), true);

/* 摘要 */
global.localStorage = fakeStorage();
P.setGlobal('snow', 'sms', true);
assert.strictEqual(P.summary('snow'), '聊天 / 短信');

/* 最近活跃聊天框：跟随当前聊天框用；写入其他权限时不能丢，非法框忽略 */
global.localStorage = fakeStorage();
global.Y.contacts = { activeId() { return 'ta'; } };
assert.strictEqual(P.markActive('vchat'), true);
let la = P.lastActive();
assert.strictEqual(la.box, 'vchat');
assert.ok(Date.now() - la.at < 5000);
P.markActive('badbox');
assert.strictEqual(P.lastActive().box, 'vchat');
P.markActive('sms', 'c2');
assert.strictEqual(P.lastActive('c2').box, 'sms');
assert.strictEqual(P.lastActive('ta').box, 'vchat');
P.markActive('qchat', 'c2');
assert.strictEqual(P.lastActive('c2').box, 'qchat');
P.setGlobal('snow', 'sms', true);
assert.strictEqual(P.lastActive('c2').box, 'qchat');
assert.strictEqual(P.load().active.c2.box, 'qchat');

/* 多联系人批量管理：批量开/关、整权限统一开关、全部跟随全局、视图快照 */
global.localStorage = fakeStorage();
P.setGlobal('proact', 'sms', false);
P.setMany('proact', 'sms', false, ['c1', 'c2', 'c3']);
assert.strictEqual(P.hasOverride('c1'), false, '结果与全局一致时不制造单独覆盖');
P.setMany('proact', 'sms', true, ['c1', 'c2']);
assert.strictEqual(P.hasOverride('c1'), true);
assert.strictEqual(P.hasOverride('c2'), true);
assert.strictEqual(P.can('proact', 'sms', 'c1'), true);
assert.strictEqual(P.can('proact', 'sms', 'c2'), true);
assert.strictEqual(P.can('proact', 'sms', 'c3'), false);

/* 批量关回：已有覆盖的更新，仍跟随全局的（c3 不开覆盖）不受影响 */
P.setManyMap('proact', { sms: false, qchat: false }, ['c1', 'c2', 'c3']);
assert.strictEqual(P.can('proact', 'sms', 'c1'), false);
assert.strictEqual(P.can('proact', 'sms', 'c2'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c1'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c3'), false);
assert.strictEqual(P.hasOverride('c3'), true, 'qchat 从全局开改关需要覆盖');
assert.deepStrictEqual(P.allowed('proact', 'c1'), ['chat', 'dm', 'vchat', 'tchat', 'music']);

/* applyAll：所有联系人 + 全局默认一起改，未覆盖的联系人不产生冗余覆盖 */
global.localStorage = fakeStorage();
P.setContact('proact', 'qchat', false, 'c1');
assert.strictEqual(P.hasOverride('c1'), true);
assert.strictEqual(P.hasOverride('c2'), false);
P.applyAll('proact', { qchat: false, chat: false });
assert.strictEqual(P.can('proact', 'qchat', 'c1'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c2'), false);
assert.strictEqual(P.can('proact', 'qchat', 'c3'), false);
assert.strictEqual(P.can('proact', 'chat', 'c1'), false);
assert.strictEqual(P.can('proact', 'chat', 'c2'), false);
assert.strictEqual(P.hasOverride('c2'), false);
assert.strictEqual(P.hasOverride('c3'), false);
assert.deepStrictEqual(P.load().global.proact, { chat: false, sms: true, dm: true, qchat: false, vchat: true, tchat: true, music: true });

/* view 快照只读：返回各联系人生效权限与是否覆盖，改返回值不写回 */
const vw = P.view('proact', ['c1', 'c2']);
assert.strictEqual(vw.contacts.c1.override, true);
assert.strictEqual(vw.contacts.c1.map.qchat, false);
assert.strictEqual(vw.contacts.c2.override, false);
assert.strictEqual(vw.contacts.c2.map.qchat, false);
vw.contacts.c1.map.qchat = true;
assert.strictEqual(P.can('proact', 'qchat', 'c1'), false);

/* resetMany：只清除勾选联系人的覆盖，其他联系人保留；批量写入不丢最近活跃聊天框 */
P.markActive('sms', 'c1');
P.setContact('proact', 'music', false, 'c2');
P.setContact('proact', 'music', false, 'c3');
P.resetMany(['c1', 'c2']);
assert.strictEqual(P.hasOverride('c1'), false);
assert.strictEqual(P.hasOverride('c2'), false);
assert.strictEqual(P.hasOverride('c3'), true);
assert.strictEqual(P.can('proact', 'music', 'c3'), false);
assert.strictEqual(P.load().active.c1.box, 'sms');

/* 其他权限（reply/snow）同样支持批量 */
P.setGlobal('snow', 'sms', false);
P.setMany('snow', 'sms', true, ['c4', 'c5']);
assert.deepStrictEqual(P.allowed('snow', 'c4'), ['chat', 'sms']);
assert.deepStrictEqual(P.allowed('snow', 'c5'), ['chat', 'sms']);
assert.deepStrictEqual(P.allowed('snow', 'c6'), ['chat']);
P.applyAll('snow', { dm: false });
assert.deepStrictEqual(P.allowed('snow', 'c6'), ['chat']);

/* 心跳显示权限：默认 7 框全开，可单框关闭 / 按联系人覆盖 / 清空 */
global.localStorage = fakeStorage();
assert.strictEqual(P.CAP_IDS.indexOf('heart') >= 0, true);
assert.deepStrictEqual(P.allowed('heart'), P.BOX_IDS);
P.setGlobalAll('heart', false);
assert.deepStrictEqual(P.allowed('heart'), []);
P.setGlobal('heart', 'sms', true);
assert.deepStrictEqual(P.allowed('heart'), ['sms']);
assert.strictEqual(P.can('heart', 'sms', 'ta'), true);
assert.strictEqual(P.can('heart', 'chat', 'ta'), false);
P.setContact('heart', 'sms', false, 'c2');
assert.strictEqual(P.hasOverride('c2'), true);
assert.strictEqual(P.can('heart', 'sms', 'c2'), false);
assert.strictEqual(P.can('heart', 'sms', 'ta'), true);
P.setGlobal('heart', 'chat', true);
assert.strictEqual(P.can('heart', 'chat', 'ta'), true);
assert.strictEqual(P.can('heart', 'chat', 'c2'), false);

console.log('chatperm tests passed');
