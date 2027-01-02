/* ============================================================
   雪迹打开回归量具（node tools/test-xueji-render.js）
   不启浏览器：把真实 src/home/xueji.js 放进最小窗口环境，用带笔画作品的雪迹存档
   调用它注册的 build()，确认：
   1) 遗留 / 压感笔画作品能正常渲染，不再因为缺函数（曾漏掉 strokeGeom）整页打不开；
   2) 单个坏对象只跳过自己，不把整个雪迹面板变成「打开时出错了」。
   被覆盖回退时量具直接红。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src', 'home', 'xueji.js'), 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '  (' + extra + ')' : '')); }
}

function makeClassList() {
  const set = new Set();
  return {
    add(c) { set.add(c); }, remove(c) { set.delete(c); },
    contains(c) { return set.has(c); },
    toggle(c, on) { if (on === undefined) on = !set.has(c); if (on) set.add(c); else set.delete(c); return on; }
  };
}
function makeEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    id: '', className: '', style: {}, dataset: {}, hidden: false, isConnected: true,
    children: [], scrollTop: 0, value: '', textContent: '',
    classList: makeClassList(),
    _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v); },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {}, hasAttribute() { return false; },
    appendChild() {}, insertBefore() {}, removeChild() {}, remove() {}, focus() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    insertAdjacentHTML(pos, html) { this._html = (this._html || '') + String(html); },
    closest() { return null; }, matches() { return false; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 360, height: 520, right: 360, bottom: 520 }; },
    getContext() { return {}; }, toDataURL() { return ''; }
  };
  return el;
}

function strokeDoc(works) {
  return {
    theme: 'snow',
    settings: {},
    canvases: [{ id: 'c1', createdAt: 1, ratio: '9:13', size: 'medium' }],
    currentCanvasId: 'c1',
    works: works,
    messages: [],
    events: []
  };
}
function validWork(id, withWs) {
  const o = {
    id: id + '-o', kind: 'stroke',
    points: [[20, 20], [80, 80], [140, 60]],
    pathData: 'M20.0 20.0 L80.0 80.0 L140.0 60.0',
    color: '#516779', strokeWidth: 3.6,
    bbox: { x: 10, y: 10, w: 140, h: 80 }, decorations: []
  };
  if (withWs) o.ws = [3.2, 4.1, 2.8];
  return {
    id: id, creator: 'contact', type: 'drawing', createdAt: 1,
    canvasId: 'c1', cw: 360, ch: 520, ox: 0, oy: 0,
    sent: true, read: true, objects: [o], fav: false, trigger: ''
  };
}

/* 跑一次真实 build(el)：返回 {err, html, rootHtml} */
function runBuild(doc) {
  const store = Object.create(null);
  store['yanio.snow.v1'] = JSON.stringify(doc);
  const ls = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
    key() { return null; }, length: 0
  };
  const rootEl = makeEl('div');
  rootEl.id = 'xj-root';
  const panelEl = makeEl('div');
  panelEl.querySelector = function (sel) { return sel === '#xj-root' ? rootEl : null; };
  const docEl = makeEl('html');
  const document = {
    documentElement: docEl, body: makeEl('body'),
    hidden: false, readyState: 'complete', activeElement: null,
    addEventListener() {}, removeEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    getElementById() { return null; }, createElement(t) { return makeEl(t); }
  };
  let registered = null;
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, TypeError, RangeError,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Intl, Promise, Set, Map, WeakMap, Symbol, Uint8Array, Float32Array,
    performance: { now() { return Date.now(); } },
    navigator: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_3_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.3.3 Mobile/15E148 Safari/604.1',
      platform: 'iPhone', maxTouchPoints: 5, hardwareConcurrency: 6
    },
    document: document,
    localStorage: ls,
    location: { href: 'https://example.com/', pathname: '/', search: '', hash: '' },
    setTimeout() { return 0; }, clearTimeout() {},
    setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame() { return 0; }, cancelAnimationFrame() {},
    matchMedia() { return { matches: false }; },
    CustomEvent: function CustomEvent(name, init) { this.type = name; this.detail = init && init.detail; },
    Event: function Event(name) { this.type = name; },
    getComputedStyle() { return {}; },
    Image: function Image() {},
    Blob: function Blob() {},
    URL: { createObjectURL() { return ''; }, revokeObjectURL() {} }
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  ctx.addEventListener = function () {}; ctx.removeEventListener = function () {};
  ctx.HTMLElement = function () {}; ctx.Element = function () {}; ctx.Node = function () {};
  ctx.__yanioPerfTier = 'mid';
  ctx.YanioPerfDetect = { deviceTier() { return 'mid'; }, isIOS() { return true; } };
  ctx.Y = {
    recordkit: { createState() { return { query: '', open: {}, page: 1 }; } },
    util: {
      timeUnitOf(u) { return (u === 's' || u === 'h') ? u : 'min'; },
      timeNorm(v, u, def) { return Math.max(1, Math.min(720, Math.round(Number(v) || def))); },
      timeMs(v, u, def) { return Math.max(1, Number(v) || def) * 60000; },
      unitSegHTML() { return ''; }, syncUnitSeg() {}
    },
    contacts: { activeId() { return 'ta'; }, list() { return [{ id: 'ta', name: 'TA' }]; }, switchTo() { return false; } },
    store: {}
  };
  ctx.Home = {
    $() { return null; },
    esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); },
    uid(p) { return (p || 'x') + 'test'; },
    dayLabel() { return '今天 12:00'; },
    register(id, def) { if (id === 'xueji') registered = def; },
    toast() {}, confirm() { return Promise.resolve(true); }, openApp() {},
    current: null, panel: { hidden: false }, appInstalled() { return true; },
    dropPick() { return Promise.resolve(null); }, hero() { return ''; }
  };
  vm.createContext(ctx);
  let err = null;
  try { vm.runInContext(SRC, ctx, { filename: 'xueji.js' }); } catch (e) { err = e; }
  if (err || !registered || typeof registered.build !== 'function') {
    return { err: err || new Error('xueji 未注册 build'), html: '', rootHtml: '' };
  }
  try {
    registered.build(panelEl);
  } catch (e) {
    return { err: e, html: rootEl.innerHTML, rootHtml: rootEl.innerHTML };
  }
  return { err: null, html: panelEl.innerHTML, rootHtml: rootEl.innerHTML };
}

console.log('· 雪迹 build：旧笔画 / 压感笔画都能打开并画出笔迹');
(function () {
  const r1 = runBuild(strokeDoc([validWork('w-old', false)]));
  ok('旧版等宽笔画作品打开不报错', !r1.err, r1.err && r1.err.message);
  ok('旧版笔画渲染出 xj-strk 路径', r1.rootHtml.indexOf('xj-strk') >= 0 && r1.rootHtml.indexOf('xj-obj-stroke') >= 0,
    'htmlLen=' + r1.rootHtml.length);

  const r2 = runBuild(strokeDoc([validWork('w-new', true)]));
  ok('带压感宽度 ws 的笔画作品打开不报错', !r2.err, r2.err && r2.err.message);
  ok('压感笔画渲染出 xj-strk 路径', r2.rootHtml.indexOf('xj-strk') >= 0 && r2.rootHtml.indexOf('xj-obj-stroke') >= 0,
    'htmlLen=' + r2.rootHtml.length);
  ok('压感笔画渲染出变宽轮廓（fill 填充）', /xj-strk[^>]*style="fill:/.test(r2.rootHtml));
})();

console.log('· 雪迹 build：单个坏对象只跳过自己，不让整页打不开');
(function () {
  const bad = {
    id: 'w-bad', creator: 'contact', type: 'drawing', createdAt: 2,
    canvasId: 'c1', cw: 360, ch: 520, ox: 0, oy: 0,
    sent: true, read: true, trigger: '', fav: false,
    objects: [{ id: 'o-bad', kind: 'stroke', points: 'broken', color: 'snow', strokeWidth: 3.6 }]
  };
  const r = runBuild(strokeDoc([bad, validWork('w-good', true)]));
  ok('含坏对象时 build 不抛错、面板正常打开', !r.err, r.err && r.err.message);
  ok('同画板其它好作品照常渲染', r.rootHtml.indexOf('data-work="w-good"') >= 0);
  ok('好作品的笔迹没有被坏对象带走', r.rootHtml.indexOf('xj-obj-stroke') >= 0);
})();

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exit(1);
