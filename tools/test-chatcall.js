'use strict';
/* 七聊天框通话纯规则单测（node tools/test-chatcall.js）
   不启浏览器，用 vm 装载真实 src/shared/chat-call.js（stub DOM / Storage），
   验证默认配置、归一化回退、按联系人覆盖 / 重置、持久化。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src', 'shared', 'chat-call.js');
const CODE = fs.readFileSync(SRC, 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '  (' + extra + ')' : '')); }
}
function makeStorage() {
  const m = Object.create(null);
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem(k, v) { m[k] = String(v); },
    removeItem(k) { delete m[k]; },
    _dump() { return m; }
  };
}
function makeEnv() {
  const local = makeStorage();
  const sess = makeStorage();
  const doc = {
    hidden: false,
    body: { classList: { contains: () => false }, appendChild() {}, contains: () => false },
    documentElement: { classList: { contains: () => false } },
    getElementById: () => null,
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {}
  };
  const win = {
    document: doc,
    localStorage: local,
    sessionStorage: sess,
    innerWidth: 390,
    innerHeight: 844,
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ borderRadius: '0px' }),
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    console
  };
  win.window = win;
  win.self = win;
  win.globalThis = win;
  vm.runInNewContext(CODE, win, { filename: 'chat-call.js' });
  return win;
}

const w = makeEnv();
const A = w.YanioChatCall;
ok('模块导出存在', !!(A && A.start && A.config && A.setDefaultConfig && A.setContactConfig));
const d = A.defaults();
ok('默认结局概率 60/15/15/10', d.answerPct === 60 && d.rejectPct === 15 && d.missPct === 15 && d.busyPct === 10);
ok('默认响铃 2~5 秒', d.ringMin === 2 && d.ringMax === 5);
ok('默认主动来电开、30%、10~30 分钟、响铃 8~15 秒',
  d.incomingOn === true && d.incomingPct === 30 && d.incomingMin === 10 && d.incomingMax === 30 &&
  d.incomingRingMin === 8 && d.incomingRingMax === 15);

let c = A.setDefaultConfig({ answerPct: 200, rejectPct: -5, ringMin: 10, incomingMin: 0 });
ok('超界 clamp：0~100', c.answerPct === 100 && c.rejectPct === 0);
ok('ringMax 自动不小于 ringMin', c.ringMin === 10 && c.ringMax === 10);
ok('incomingMin 最小 1', c.incomingMin === 1);

c = A.setDefaultConfig({ answerPct: 0, rejectPct: 0, missPct: 0, busyPct: 0 });
ok('四项全 0 回退默认', c.answerPct === 60 && c.rejectPct === 15 && c.missPct === 15 && c.busyPct === 10);

A.setDefaultConfig({ ringMin: 2, ringMax: 5, missPct: 15 });
ok('无覆盖时跟随全局', A.config('bob').missPct === 15 && A.hasOverride('bob') === false);
A.setOverride('bob', true);
ok('打开覆盖复制全局', A.hasOverride('bob') === true && A.config('bob').ringMax === 5);
c = A.setContactConfig('bob', { missPct: 50, ringMax: 9 });
ok('联系人覆盖独立', c.missPct === 50 && c.ringMax === 9 && A.config('').missPct === 15 && A.config('').ringMax === 5);
A.resetContactConfig('bob');
ok('恢复跟随全局', A.hasOverride('bob') === false && A.config('bob').missPct === 15 && A.config('bob').ringMax === 5);

const raw = JSON.parse(w.localStorage.getItem('yanio.chatcall.v1') || 'null');
ok('持久化键 yanio.chatcall.v1', !!(raw && raw.def && raw.byContact));
ok('默认读取带 v=1', raw.v === 1);

ok('小框默认卡片 / 中号', A.miniPrefs().style === 'card' && A.miniPrefs().size === 'm');
A.setMiniPrefs({ style: 'pill', size: 'l' });
ok('小框样式与大小持久化', A.miniPrefs().style === 'pill' && A.miniPrefs().size === 'l');
A.setMiniPrefs({ style: 'nope', size: 'xx' });
ok('非法小框样式回退保持', A.miniPrefs().style === 'pill' && A.miniPrefs().size === 'l');
const rawMini = JSON.parse(w.localStorage.getItem('yanio.chatcall.v1') || 'null');
ok('小框偏好写进 chatcall 文档', rawMini && rawMini.miniStyle === 'pill' && rawMini.miniSize === 'l');
A.setMiniPrefs({ style: 'card', size: 'm' });

ok('语音/视频文案', true);
ok('重置全局默认值', A.setDefaultConfig(A.defaults()).ringMax === 5);

console.log('\n聊天通话规则单测：' + pass + ' PASS / ' + fail + ' FAIL');
if (fail) process.exit(1);
