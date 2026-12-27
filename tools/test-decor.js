/* ============================================================
   桌面排版 / 底栏固定四枚回归（node tools/test-decor.js）
   不启浏览器：从 src/home/decor.js 抽出真实的布局归一化与拖拽模型函数，
   用最小假数据验证：
     1. 旧存档底栏 5 枚 → 归一为 4 枚，多出的回到默认宫格页，且 App 不丢不重；
     2. 补齐缺失的默认底栏 App 时不会把底栏撑到第 5 枚；
     3. 宫格拖入已满的底栏只对调、不追加；
     4. dock.css 四列且隐藏第 5 枚兜底。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src', 'home', 'decor.js'), 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '  (' + extra + ')' : '')); }
}

/* 按花括号配对抽出 decor.js 里的真实函数源码（跳过字符串与行注释） */
function extractFunc(name) {
  const start = SRC.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('missing function ' + name);
  let i = SRC.indexOf('{', start);
  let depth = 0, quote = '';
  for (; i < SRC.length; i++) {
    const ch = SRC[i], nx = SRC[i + 1];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && nx === '/') {
      const nl = SRC.indexOf('\n', i);
      i = nl < 0 ? SRC.length : nl;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return SRC.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced function ' + name);
}

const DEFAULT_LAYOUT = {
  p1: ['vchat', 'appcenter', 'settings'],
  p2: ['calendar'],
  p3: ['stats'],
  p4: ['maze', 'gift'],
  dock: ['calls', 'sms', 'browser', 'music']
};
const LAYOUT_APPS = {};
['p1', 'p2', 'p3', 'p4', 'dock'].forEach(function (c) {
  DEFAULT_LAYOUT[c].forEach(function (k) { LAYOUT_APPS[k] = { key: k, name: k }; });
});
const ALL_KEYS = Object.keys(LAYOUT_APPS);

const code = [
  'const DOCK_MAX = 4;',
  extractFunc('defaultPageOf'),
  extractFunc('cloneLayout'),
  extractFunc('defaultLayout'),
  extractFunc('normalizeLayout'),
  extractFunc('locateLayoutKey'),
  extractFunc('modelForLayoutTarget')
].join('\n');
const ctx = { DEFAULT_LAYOUT, LAYOUT_APPS, isFinite, Math, Array, Object };
vm.createContext(ctx);
vm.runInContext(code, ctx);

function flat(L) {
  return [].concat(L.p1, L.p2, L.p3, L.p4, L.dock);
}
function allOnce(L) {
  const f = flat(L);
  if (f.length !== ALL_KEYS.length) return false;
  const seen = {};
  for (const k of f) {
    if (seen[k] || ALL_KEYS.indexOf(k) < 0) return false;
    seen[k] = 1;
  }
  return true;
}

console.log('\n[1] 旧存档底栏 5 枚归一');
{
  const raw = {
    p1: [], p2: ['calendar'], p3: [], p4: ['maze', 'gift'],
    dock: ['vchat', 'appcenter', 'stats', 'settings', 'music']
  };
  const L = ctx.normalizeLayout(raw);
  ok('底栏截到 4 枚', L.dock.length === 4, L.dock.length + ':' + L.dock.join(','));
  ok('第 5 枚回到默认宫格页（p1 / p4，不丢 App）', L.p1.indexOf('music') >= 0 || L.p4.indexOf('music') >= 0);
  ok('全部 App 不丢不重', allOnce(L), flat(L).join(','));
}

console.log('\n[2] 补齐默认底栏 App 不撑破四枚');
{
  const raw = {
    p1: [], p2: ['calendar'], p3: [], p4: ['maze', 'gift'],
    dock: ['vchat', 'appcenter', 'stats', 'settings']
  };
  /* dock 已是 4 枚；缺 calls / sms / browser / music 默认底栏项，不能往底栏再塞 */
  const L = ctx.normalizeLayout(raw);
  ok('底栏仍为 4 枚', L.dock.length <= 4, L.dock.join(','));
  ok('缺失的默认底栏项落到宫格而不是底栏', flat(L).length === ALL_KEYS.length && allOnce(L), flat(L).join(','));
}

console.log('\n[2.5] 旧存档底栏不足 4 枚自动补回四枚');
{
  const raw = ctx.defaultLayout();
  raw.dock = raw.dock.slice(0, 2);
  raw.p4 = raw.p4.concat(['browser', 'music']);
  const L = ctx.normalizeLayout(raw);
  ok('底栏补回 4 枚', L.dock.length === 4, L.dock.join(','));
  ok('从宫格回收默认底栏应用且不丢不重', allOnce(L) && L.dock.indexOf('browser') >= 0 && L.dock.indexOf('music') >= 0, flat(L).join(','));
}

console.log('\n[3] 拖拽：宫格 ↔ 满底栏只对调');
{
  const base = ctx.normalizeLayout(DEFAULT_LAYOUT);
  const next = ctx.modelForLayoutTarget(base, 'calendar', { container: 'dock', place: 'append' });
  ok('拖入底栏后仍是 4 枚', next.dock.length === 4, next.dock.join(','));
  ok('calendar 进入底栏，原底栏最后一枚换到 calendar 所在页',
    next.dock.indexOf('calendar') >= 0 && next.p2.indexOf('music') >= 0);
  ok('全部 App 不丢不重', allOnce(next), flat(next).join(','));

  /* 极端：直接给一个已满的 model 目标也不得追加第 5 枚 */
  const forced = ctx.modelForLayoutTarget(base, 'maze', { container: 'dock', place: 'append' });
  ok('拖入任意宫格应用后仍不超过 4 枚', forced.dock.length <= 4, forced.dock.join(','));

  /* 底栏图标拖向空页：没有对调对象，不能把底栏缩成三枚 */
  const emptyP2 = ctx.cloneLayout(base);
  emptyP2.p1 = emptyP2.p1.concat(emptyP2.p2);
  emptyP2.p2 = [];
  const toDot = ctx.modelForLayoutTarget(emptyP2, 'calls', { container: 'dot', page: 1 });
  ok('拖向空页圆点：底栏仍 4 枚且图标还在底栏', toDot.dock.length === 4 && toDot.dock.indexOf('calls') >= 0, toDot.dock.join(','));
  const toGrid = ctx.modelForLayoutTarget(emptyP2, 'calls', { container: 'p2', place: 'append' });
  ok('拖向空宫格：底栏仍 4 枚且图标还在底栏', toGrid.dock.length === 4 && toGrid.dock.indexOf('calls') >= 0, toGrid.dock.join(','));
}

console.log('\n[4] CSS 兜底与预览归一化源码守卫');
{
  const css = fs.readFileSync(path.join(ROOT, 'src', 'css', 'home', 'dock.css'), 'utf8');
  ok('dock 是四列网格', /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/.test(css));
  ok('第 5 枚 DOM 会被隐藏兜底', /\.dock > \.dock-app:nth-child\(n\+5\)\{display:none!important\}/.test(css));
  ok('拖拽预览也走 normalizeLayout', /const next = normalizeLayout\(target \? modelForLayoutTarget/.test(SRC));
  ok('渲染底栏最多四枚', /place\(L\.dock\.slice\(0, DOCK_MAX\), cd, true\)/.test(SRC));
  ok('恢复默认排列提示底栏是音乐不是相机', /底栏会恢复为通话 \/ 短信 \/ 浏览器 \/ 音乐/.test(SRC) && !/底栏会恢复为[^\n]*相机/.test(SRC));
}

console.log('\n桌面排版回归：' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
