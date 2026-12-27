/* 六个聊天框统一权限单测：node tools/test-chatperm.js */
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
assert.strictEqual(P.allowed('proact').length, 6);
assert.strictEqual(P.allowed('reply').length, 6);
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
assert.deepStrictEqual(d.global.snow, { chat: true, sms: false, dm: false, qchat: false, vchat: false, music: false });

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

console.log('chatperm tests passed');
