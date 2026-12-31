/* 桌游公共偏好单测：node tools/test-gameprefs.js
   覆盖共享速度（yanio.prefs.v1.boardSpeed 读写 / 事件广播 / 旧档回退）与分段控件 HTML。 */
'use strict';
const mem = {};
const events = [];
global.window = {
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); }
  },
  dispatchEvent: function (e) { events.push(e); },
  CustomEvent: function (type, opts) { this.type = type; this.detail = opts && opts.detail; }
};
const GP = require('../src/shared/game-prefs.js');
let failed = 0;
function ok(name, cond) {
  if (cond) console.log('  ✓ ' + name);
  else { failed++; console.log('  ✗ ' + name); }
}

console.log('共享速度');
ok('默认回退慢档', GP.getSpeed(undefined, null) === 'slow' && GP.normSpeed('bad') === 'slow');
ok('没有共享时沿用各自旧 speed', GP.getSpeed('normal', null) === 'normal' && GP.getSpeed('fast', null) === 'fast');
ok('旧 fast 布尔迁移（true 快 / false 慢）', GP.getSpeed(undefined, true) === 'fast' && GP.getSpeed(undefined, false) === 'slow');
ok('倍率与文案', GP.speedMul('slow') === 1.7 && GP.speedMul('normal') === 1 && GP.speedMul('fast') === 0.45 && GP.speedLabel('fast') === '快');
mem['yanio.prefs.v1'] = JSON.stringify({ emojiBig: true, stkAutoClose: false });
GP.setSpeed('fast');
const stored = JSON.parse(mem['yanio.prefs.v1']);
ok('setSpeed 写入 boardSpeed 并保留其它偏好', stored.boardSpeed === 'fast' && stored.emojiBig === true && stored.stkAutoClose === false);
ok('setSpeed 广播速度事件', events.length === 1 && events[0].type === 'yanio-board-speed' && events[0].detail.speed === 'fast');
ok('共享速度优先于各游戏旧 speed', GP.getSpeed('slow', null) === 'fast' && GP.readSharedSpeed() === 'fast');
GP.setSpeed('bad');
ok('非法速度回退为慢档', GP.readSharedSpeed() === 'slow');

console.log('分段控件 HTML');
const html = GP.segHtml('mp', 'diff', 'hard', null, '挑战难度');
ok('渲染三档难度与可访问属性', html.indexOf('挑战难度') >= 0 &&
  html.indexOf('data-mp-diff-opt="easy"') >= 0 && html.indexOf('data-mp-diff-opt="normal"') >= 0 && html.indexOf('data-mp-diff-opt="hard"') >= 0 &&
  /class="mp-seg-btn on"[^>]*aria-checked="true"[^>]*tabindex="0"[^>]*data-mp-diff-opt="hard"/.test(html) &&
  /data-mp-diff-opt="easy"[\s\S]*?/.test(html));
ok('未选中项 tabindex=-1 且 aria-checked=false', /data-mp-diff-opt="easy"/.test(html) && html.split('aria-checked="false"').length - 1 === 2 && html.split('tabindex="-1"').length - 1 === 2);
const custom = GP.segHtml('ddz', 'speed', 'slow', [['slow', '慢'], ['fast', '快']], '速度');
ok('自定义项与转义标签', custom.indexOf('data-ddz-speed-opt="slow"') >= 0 && custom.indexOf('aria-label="速度"') >= 0);

delete global.window;
if (failed) { console.log('\n失败 ' + failed + ' 项'); process.exit(1); }
console.log('\n全部通过');
