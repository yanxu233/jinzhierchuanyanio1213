/* 消息心跳共享层单测：node tools/test-heart.js */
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
global.Y = { util: { saveFail() {} } };
const P = require(path.join(__dirname, '..', 'src', 'shared', 'chatperm.js'));
const H = require(path.join(__dirname, '..', 'src', 'shared', 'heart.js'));

/* 默认：七个聊天框都允许显示心跳 */
P.BOX_IDS.forEach(function (b) {
  assert.strictEqual(H.allowed(b, 'ta'), true, 'default allow ' + b);
});

/* 同一消息 / 同一联系人 / 同一聊天框结果稳定；bpm 落在区间表内 */
const msg = { id: 'm1', at: 1700000000000, from: 'ta', kind: 'text', text: '晚上好' };
const a = H.forMessage('chat', 'ta', msg, { chance: 1 });
const b = H.forMessage('chat', 'ta', msg, { chance: 1 });
assert.ok(a && a.bpm >= 60 && a.bpm <= 160);
assert.deepStrictEqual(a, b);
assert.strictEqual(a.status, H.statusOf(a.bpm));

/* 概率 0 = 永不显示；概率 1 = 一定显示 */
assert.strictEqual(H.forMessage('chat', 'ta', msg, { chance: 0 }), null);
assert.ok(H.forMessage('chat', 'ta', msg, { chance: 1 }));

/* 权限：关闭某框 / 全部关闭 / 按联系人覆盖 */
P.setGlobal('heart', 'sms', false);
assert.strictEqual(H.allowed('sms', 'ta'), false);
assert.strictEqual(H.forMessage('sms', 'ta', msg, { chance: 1 }), null);
assert.ok(H.forMessage('chat', 'ta', msg, { chance: 1 }));
P.setContactOverride('c2', true);
P.setContact('heart', 'chat', false, 'c2');
assert.strictEqual(H.allowed('chat', 'c2'), false);
assert.strictEqual(H.allowed('chat', 'ta'), true);
P.setGlobalAll('heart', false);
P.BOX_IDS.forEach(function (x) {
  assert.strictEqual(H.allowed(x, 'ta'), false);
  assert.strictEqual(H.forMessage(x, 'ta', msg, { chance: 1 }), null);
});
P.resetAll();
assert.strictEqual(H.allowed('music', 'ta'), true);

/* HTML 输出带小心跳、bpm 与动画节奏 */
const html = H.html({ bpm: 96, status: '害羞、紧张、心动' }, 'sms-hr');
assert.ok(html.indexOf('class="hr sms-hr"') >= 0);
assert.ok(html.indexOf('<b>96</b>') >= 0);
assert.ok(html.indexOf('--beat:0.63s') >= 0);
assert.ok(html.indexOf('aria-label="心率 96 BPM，害羞、紧张、心动"') >= 0);
assert.strictEqual(H.html(null), '');

console.log('heart tests passed');
