#!/usr/bin/env node
/* 偷拿手机配置与代发小标单测：node tools/test-steal.js
   覆盖：7 个聊天框权重 / 3 个动态平台权重归一化、旧档兼容、按联系人独立保存、via 小标。 */
'use strict';
const path = require('path');

function fakeStorage() {
  const map = {};
  return {
    _m: map,
    getItem(k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem(k, v) { map[k] = String(v); },
    removeItem(k) { delete map[k]; }
  };
}
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}

global.window = global;
global.addEventListener = function () {};
global.removeEventListener = function () {};
global.document = {
  addEventListener() {}, removeEventListener() {},
  querySelector() { return null; }, querySelectorAll() { return []; },
  body: { appendChild() {}, removeChild() {} },
  createElement() { return { style: {}, setAttribute() {}, appendChild() {}, click() {} }; }
};
global.localStorage = fakeStorage();
global.Y = {};

require(path.join(__dirname, '..', 'src', 'shared', 'util.js'));
require(path.join(__dirname, '..', 'src', 'shared', 'reply.js'));
const R = window.Y.reply;
const U = window.Y.util;

console.log('偷拿默认值');
const d = R.load();
ok('默认 7 个聊天框权重齐全', d.steal.chatPct === 34 && d.steal.smsPct === 33 && d.steal.dmPct === 33 &&
  d.steal.qchatPct === 0 && d.steal.vchatPct === 0 && d.steal.tchatPct === 0 && d.steal.musicPct === 0);
ok('默认 3 个动态页权重齐全（只开站内动态）', d.steal.momentXPct === 100 && d.steal.momentVchatPct === 0 && d.steal.momentQchatPct === 0);
ok('默认优先动动态 / 定时 / 动作开关保持', d.steal.momentPct === 50 && d.steal.timerOn === false &&
  d.steal.like === true && d.steal.comment === true && d.steal.repost === true && d.steal.post === true);

console.log('旧档兼容与归一化');
global.localStorage = fakeStorage();
global.localStorage.setItem('yanio.reply.v1', JSON.stringify({
  steal: { on: true, pct: 50, chatPct: 10, smsPct: 0, dmPct: 0, like: false }
}));
let old = R.load();
ok('旧三框权重保留', old.steal.chatPct === 10 && old.steal.smsPct === 0 && old.steal.dmPct === 0);
ok('旧档没有新字段时补默认 0', old.steal.qchatPct === 0 && old.steal.vchatPct === 0 && old.steal.tchatPct === 0 && old.steal.musicPct === 0);
ok('旧档补齐动态平台默认', old.steal.momentXPct === 100 && old.steal.momentVchatPct === 0 && old.steal.momentQchatPct === 0);
ok('旧档动作开关保留', old.steal.like === false && old.steal.comment === true && old.steal.post === true);

global.localStorage.setItem('yanio.reply.v1', JSON.stringify({
  steal: {
    on: true, qchatPct: 60, vchatPct: 150, tchatPct: -20, musicPct: 'bad',
    momentXPct: 25, momentVchatPct: 55, momentQchatPct: 20
  }
}));
const n = R.load();
ok('新聊天框权重夹取 0~100', n.steal.qchatPct === 60 && n.steal.vchatPct === 100 && n.steal.tchatPct === 0 && n.steal.musicPct === 0);
ok('动态平台权重按填写保留', n.steal.momentXPct === 25 && n.steal.momentVchatPct === 55 && n.steal.momentQchatPct === 20);

console.log('保存与按联系人独立');
global.localStorage = fakeStorage();
const cur = R.load();
cur.steal.qchatPct = 42;
cur.steal.momentVchatPct = 33;
R.save(cur);
let back = R.load();
ok('保存后新字段不丢', back.steal.qchatPct === 42 && back.steal.momentVchatPct === 33 && back.steal.momentXPct === 100);
const c2 = R.load('c2');
c2.steal.vchatPct = 80;
c2.steal.momentQchatPct = 70;
R.save(c2, 'c2');
const taBack = R.load();
const c2Back = R.load('c2');
ok('按联系人保存互不影响', taBack.steal.vchatPct === 0 && taBack.steal.momentQchatPct === 0 &&
  c2Back.steal.vchatPct === 80 && c2Back.steal.momentQchatPct === 70 && c2Back.steal.chatPct === 34);

console.log('代发小标');
ok('via 小标用通讯录当前昵称优先', (function () {
  window.Y.contacts = { name(id) { return id === 'c9' ? '新昵称' : ''; } };
  const html = U.viaMarkHtml({ viaPhone: 1, viaSenderId: 'c9', viaSenderName: '旧昵称' }, 'TA');
  return html.indexOf('新昵称') >= 0 && html.indexOf('旧昵称') < 0 && html.indexOf('由 ') >= 0 && html.indexOf(' 发送') >= 0;
})());
ok('查不到联系人回退快照名 / 兜底 TA', (function () {
  window.Y.contacts = { name() { return ''; } };
  const a = U.viaMarkHtml({ viaPhone: 1, viaSenderId: 'ghost', viaSenderName: '快照名' }, 'TA');
  const b = U.viaMarkHtml({ viaPhone: 1, viaSenderId: 'ghost' }, 'TA');
  return a.indexOf('快照名') >= 0 && b.indexOf('TA') >= 0;
})());
ok('非 viaPhone 消息不输出小标', U.viaMarkHtml({ text: 'hi' }, 'TA') === '');

if (failed) {
  console.log('\n偷拿手机单测失败：' + failed + ' 项');
  process.exit(1);
}
console.log('\n偷拿手机单测全部通过');
