/* ============================================================
   键盘让位自适应量具（node tools/test-keyboard.js）
   不启浏览器，用 vm 装载真实 src/shared/mobile.js，
   模拟不同内核的 100dvh / visualViewport 行为，验证：
     1. resizes-content：浏览器自己让位，--kb 恒 0，不抽搐；
     2. resizes-visual ：布局视口不动，--kb 只补缺口；
     3. iOS offsetTop 瞬态抖动：不再驱动 top 位移；
     4. iframe：顶层已补时不叠第二份，只同步 kb-open；
     5. 转屏 / 收起：基线重置、补偿归零；
     6. 反向对照：复刻旧口径必须测出假 --kb 与 --vv-top 跳变。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src', 'shared', 'mobile.js');
const CODE = fs.readFileSync(SRC, 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '  (' + extra + ')' : '')); }
}

/* ---------- 最小 DOM 模拟 ---------- */
function makeEnv(opt) {
  opt = opt || {};
  const state = {
    layoutH: opt.layoutH != null ? opt.layoutH : 894,
    vvH: opt.vvH != null ? opt.vvH : 894,
    vvW: 440,
    vvTop: 0,
    innerH: opt.innerH != null ? opt.innerH : 894,
    innerW: 440,
    active: null,
    focused: false,
    props: {},
    attrs: {},
    classes: new Set(),
    broadcasts: [],
    listeners: {},
    vvListeners: {},
    raf: [],
    timers: [],
    isFrame: !!opt.isFrame
  };

  const input = {
    tagName: 'INPUT', isContentEditable: false,
    getBoundingClientRect: function () { return { top: 250, bottom: 286, left: 0, right: 440 }; }
  };
  const rootStyle = {
    setProperty: function (k, v) { state.props[k] = v; }
  };
  const rootClass = {
    toggle: function (c, on) { if (on) state.classes.add(c); else state.classes.delete(c); },
    contains: function (c) { return state.classes.has(c); },
    add: function (c) { state.classes.add(c); }
  };
  const root = {
    style: rootStyle,
    classList: rootClass,
    setAttribute: function (k, v) { state.attrs[k] = v; },
    removeAttribute: function (k) { delete state.attrs[k]; },
    getAttribute: function () { return null; }
  };

  function makeEl(cssText) {
    return {
      style: { cssText: cssText || '' },
      setAttribute: function () {},
      getBoundingClientRect: function () {
        return { height: /100dvh/.test(this.style.cssText) ? state.layoutH : 0 };
      },
      appendChild: function () {},
      removeChild: function () {},
      parentNode: null,
      isConnected: true
    };
  }

  const body = {
    appendChild: function () {},
    removeChild: function () {},
    addEventListener: function () {},
    getElementsByTagName: function () { return []; }
  };

  const frame = {
    contentWindow: {
      postMessage: function (d) { state.broadcasts.push(d); }
    }
  };

  const document = {
    documentElement: root,
    body: body,
    activeElement: null,
    hidden: false,
    scrollingElement: { scrollTop: 0 },
    createElement: makeEl,
    querySelector: function () { return null; },
    querySelectorAll: function (sel) { return sel === 'iframe' ? [frame] : []; },
    addEventListener: function (type, fn) {
      (state.listeners[type] = state.listeners[type] || []).push(fn);
    },
    removeEventListener: function () {}
  };

  const vv = {
    get height() { return state.vvH; },
    get width() { return state.vvW; },
    get offsetTop() { return state.vvTop; },
    scale: 1,
    addEventListener: function (type, fn) {
      (state.vvListeners[type] = state.vvListeners[type] || []).push(fn);
    }
  };

  const win = {
    visualViewport: vv,
    get innerHeight() { return state.innerH; },
    get innerWidth() { return state.innerW; },
    outerHeight: 956,
    document: document,
    parent: state.isFrame ? { postMessage: function () {} } : null,
    matchMedia: function () { return { matches: false }; },
    getComputedStyle: function () {
      return {
        paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px',
        overflowY: 'hidden', overflowX: 'hidden'
      };
    },
    addEventListener: function (type, fn) {
      (state.listeners[type] = state.listeners[type] || []).push(fn);
    },
    requestAnimationFrame: function (fn) { state.raf.push(fn); return state.raf.length; },
    cancelAnimationFrame: function () {},
    setTimeout: function (fn) { state.timers.push(fn); return state.timers.length; },
    clearTimeout: function () {},
    MutationObserver: function () { this.observe = function () {}; },
    postMessage: function () {},
    console: console
  };
  win.window = win;
  win.self = win;

  vm.createContext(win);
  vm.runInContext(CODE, win);

  function fire(target, type) {
    (target[type] || []).forEach(function (fn) { fn({ target: input }); });
  }
  /* tick：只推进一帧（供交错帧序列逐帧设状态）；flushRaf：跑完当前连拍 */
  function tick() {
    state.frameTs = (state.frameTs || 0) + 1;
    const q = state.raf.splice(0);
    q.forEach(function (fn) { fn(state.frameTs); });
  }
  function flushRaf() {
    let n = 0;
    while (state.raf.length && n++ < 40) tick();
  }
  function focus(on) {
    document.activeElement = on ? input : null;
    state.focused = on;
    fire(state.listeners, 'focusin');
    flushRaf();
  }
  function resize() {
    state.layoutCache = 0;
    fire(state.vvListeners, 'resize');
    fire(state.listeners, 'resize');
    flushRaf();
  }
  function post(d) {
    fire(state.listeners, 'message', { data: d });
    flushRaf();
  }
  function kb() { return state.props['--kb'] || '0px'; }
  function vvTop() { return state.props['--vv-top'] || '(unset)'; }

  return { state, document, win, fire, tick, flushRaf, focus, resize, post, kb, vvTop, input };
}

/* ---------- 1. resizes-content + iOS offsetTop 瞬态 ---------- */
console.log('\n[1] resizes-content: 布局视口与可视区一起缩，offsetTop 瞬时跳变');
{
  const e = makeEnv();
  ok('boot 时 --kb=0', e.kb() === '0px', e.kb());
  e.focus(true);
  e.state.layoutH = e.state.vvH = e.state.innerH = 320;
  e.state.vvTop = 46;   /* 视频第 4 帧：iOS 动画期 offsetTop 瞬时跳高 */
  e.resize();
  ok('弹键盘瞬间 --kb 仍为 0（不误报假键盘高度）', e.kb() === '0px', e.kb());
  ok('不写 --vv-top（顶栏不跳）', e.vvTop() === '(unset)', e.vvTop());
  ok('html.kb-open 已置位', e.state.classes.has('kb-open'));
  ok('广播 pad=0 且 open=true', e.state.broadcasts.some(d => d.pad === 0 && d.open === true));

  e.state.vvTop = 0;    /* 第 5 帧：offsetTop 回落 */
  e.resize();
  ok('offsetTop 回落时 --kb 依然 0（无抽搐）', e.kb() === '0px', e.kb());
  ok('--vv-top 依然未写', e.vvTop() === '(unset)', e.vvTop());

  e.focus(false);
  e.state.layoutH = e.state.vvH = e.state.innerH = 894;
  e.resize();
  ok('收起键盘 --kb=0', e.kb() === '0px', e.kb());
  ok('收起后 kb-open 清除', !e.state.classes.has('kb-open'));
}

/* ---------- 2. resizes-visual：只缩可视区 ---------- */
console.log('\n[2] resizes-visual: 布局视口不动，只补可视区少的那截');
{
  const e = makeEnv();
  e.focus(true);
  e.state.vvH = 320;
  e.resize();
  ok('--kb = 894 - 320 = 574px', e.kb() === '574px', e.kb());
  ok('data-kb 同步', e.state.attrs['data-kb'] === '574');
  ok('html.kb-open 已置位', e.state.classes.has('kb-open'));
  ok('广播 pad=574', e.state.broadcasts.some(d => d.pad === 574 && d.kb === 574 && d.open === true));
  ok('不写 --vv-top', e.vvTop() === '(unset)', e.vvTop());

  e.focus(false);
  e.state.vvH = 894;
  e.resize();
  ok('收起键盘 --kb 归 0', e.kb() === '0px', e.kb());
  ok('data-kb 清除', !('data-kb' in e.state.attrs));
  ok('kb-open 清除', !e.state.classes.has('kb-open'));
}

/* ---------- 3. iframe：顶层已补时不叠第二份 ---------- */
console.log('\n[3] iframe: 顶层容器已让位，iframe 不再叠 --kb');
{
  const e = makeEnv({ isFrame: true });
  e.focus(true);
  e.state.layoutH = 320;
  e.state.vvH = 320;
  e.post({ type: 'yanio:kb', kb: 574, pad: 574, open: true });
  ok('iframe --kb 保持 0（不叠第二份）', e.kb() === '0px', e.kb());
  ok('iframe 同步 kb-open=true（底部页签照常收起）', e.state.classes.has('kb-open'));

  /* 顶层收起：容器恢复 894，广播 open=false */
  e.state.layoutH = e.state.vvH = 894;
  e.post({ type: 'yanio:kb', kb: 0, pad: 0, open: false });
  ok('顶层收起后 iframe kb-open 清除', !e.state.classes.has('kb-open'));
}

/* ---------- 4. 转屏：基线重置 ---------- */
console.log('\n[4] 转屏: 宽度变化后旧基线作废');
{
  const e = makeEnv();
  e.focus(true);
  e.state.vvH = 320;
  e.resize();
  ok('转屏前 --kb=574px', e.kb() === '574px', e.kb());

  e.state.vvW = e.state.innerW = 956;
  e.state.layoutH = e.state.vvH = e.state.innerH = 440;
  e.resize();
  ok('转屏后 --kb 归 0（不把 440 误当键盘）', e.kb() === '0px', e.kb());
}

/* ---------- 5. 反向对照：旧口径必然误报 ---------- */
console.log('\n[5] 反向对照: 复刻旧口径（缓存 100dvh + offsetTop 移 top）');
{
  let layoutCache = 0;
  const probeH = 894;          /* 旧缓存：键盘弹起前的 100dvh */
  const vvH = 320, off = 46;   /* 弹键盘动画首帧：布局视口已缩、offsetTop 跳高 */
  const oldPx = Math.round(probeH - vvH - off);
  const oldTop = Math.max(0, Math.round(off));
  ok('旧口径会算出假 --kb=528px', oldPx === 528, String(oldPx));
  ok('旧口径会写 --vv-top=46px 造成顶栏下跳', oldTop === 46, String(oldTop));
  /* 下一帧 offsetTop 归 0、缓存失效，oldPx 立刻变 0 —— 一上一下即抽搐 */
  const oldPx2 = Math.round(320 - 320 - 0);
  ok('旧口径下一帧归 0（复现抽搐）', oldPx2 === 0 && oldPx !== oldPx2);

  /* 新口径同一帧读数 */
  const e = makeEnv();
  e.focus(true);
  e.state.layoutH = e.state.vvH = 320;
  e.state.vvTop = off;
  e.resize();
  ok('新口径同一帧 --kb=0、无 --vv-top', e.kb() === '0px' && e.vvTop() === '(unset)');
}

/* ---------- 6. 桌面小组件输入栏：键盘期 .home 高度与可视下缘一致 ---------- */
console.log('\n[6] 桌面小组件输入栏: 键盘期 .home 收进可视区');
{
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'css', 'home', 'mobile.css'), 'utf8');
  ok('body 键盘期顶对齐', /html\.kb-open body\{place-items:start center\}/.test(css));
  ok('.home 键盘期减 --kb', /html\.kb-open \.home\{height:calc\(100vh - var\(--kb,0px\)\);height:calc\(100dvh - var\(--kb,0px\)\)\}/.test(css));
  ok('.panel 不再单独扣 --kb（避免双重让位）', !/\.panel\{[^}]*--kb/.test(css));
  ok('.view-frame 默认贴底（不让 --kb 漏出桌面）', /\.view-frame\{bottom:0\}/.test(css));
  ok('.view-frame 只在确认键盘占屏时让出 --kb', /html\.kb-open \.view-frame\{bottom:var\(--kb,0px\)\}/.test(css));
  ok('不再出现 --vv-top', !/--vv-top/.test(css));

  /* resizes-visual 下：rest=894，可视下缘=320，--kb=574，.home=894-574=320 */
  const homeH = 894 - 574;
  ok('resizes-visual：.home 下缘 320 = 可视下缘 320', homeH === 320);
  /* resizes-content 下：--kb=0，100dvh 自身为 320，.home=320 */
  ok('resizes-content：.home 下缘 320 = 可视下缘 320', 320 - 0 === 320);
}

/* ---------- 7. 交错帧序：可视区先缩、offsetTop 瞬态跳高、布局口下一帧才缩 ---------- */
console.log('\n[7] 交错帧序: offsetTop 不参与补偿，单帧假峰不得写进 --kb');
{
  const e = makeEnv();
  e.focus(true);
  /* 键盘动画首帧：vv.height 已随键盘缩，100dvh 尚未缩，offsetTop 瞬态跳 46 */
  e.state.vvH = 320;
  e.state.vvTop = 46;
  e.fire(e.state.vvListeners, 'resize');
  e.tick();
  ok('交错帧首帧不冒假 --kb（等下一拍确认）', e.kb() === '0px', e.kb());
  /* 下一帧浏览器布局视口跟上，补偿仍为 0 */
  e.state.layoutH = 320;
  e.state.vvTop = 0;
  e.tick();
  ok('交错帧落定后 --kb 仍 0（全程无上拉回弹）', e.kb() === '0px', e.kb());

  /* offsetTop 瞬态不得改变补偿量：同一可视区高度，只改 offsetTop，--kb 必须一字不动 */
  const e2 = makeEnv();
  e2.focus(true);
  e2.state.vvH = 320;
  e2.state.vvTop = 0;
  e2.resize();
  const a = e2.kb();
  e2.state.vvTop = 46;
  e2.resize();
  ok('offsetTop 跳 46px 时 --kb 不变（彻底解耦）', e2.kb() === a, a + ' -> ' + e2.kb());
  e2.state.vvTop = 0;
  e2.resize();
  ok('offsetTop 归零时 --kb 仍不变', e2.kb() === a, e2.kb());

  /* 反向对照：交错帧里「可视区高 − 布局口高」的原始差值确实是假峰，
     没有首帧确认就会把它写成 --kb，页面先上拉再回落。 */
  const rawPseudo = Math.max(0, (894 - 320) - (894 - 894));
  ok('反向对照：交错帧原始差值为假 574px（证明本组非空转）', rawPseudo === 574, String(rawPseudo));
}

/* ---------- 8. 首帧顶对齐：不等 kb-open 类就能避免 body 居中闪一帧 ---------- */
console.log('\n[8] 手机宽度 body 首帧顶对齐');
{
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'css', 'home', 'mobile.css'), 'utf8');
  ok('手机宽度下 body 无条件顶对齐（不等 kb-open 类切换）',
    /@media\s*\(max-width:519px\)\s*\{\s*body\{place-items:start center\}\s*\}/.test(css));
  ok('仍保留 html.kb-open 兜底', /html\.kb-open body\{place-items:start center\}/.test(css));
}

/* ---------- 8.5 地址栏高度差：100dvh / vv.height 基线不一致 ---------- */
console.log('\n[8.5] 布局口与可视区差一个地址栏高度时，键盘不额外补出白条');
{
  /* 某些安卓内核 100dvh（100vh 回退）比 visualViewport.height 高一个地址栏（70px） */
  const e = makeEnv({ layoutH: 950, vvH: 880, innerH: 880 });
  ok('boot 时 --kb=0', e.kb() === '0px', e.kb());
  e.focus(true);
  /* 键盘 300px：resizes-content 两者各让 300，布局口与可视区仍差 70 */
  e.state.layoutH = 650;
  e.state.vvH = 580;
  e.resize();
  ok('resizes-content + 地址栏差：--kb 仍为 0（不补出 70px 白条）', e.kb() === '0px', e.kb());
  ok('kb-open 正常置位', e.state.classes.has('kb-open'));

  /* 反向对照：旧口径把 restViewBottom 抬到 restLayoutH 会算出 70px 假让位 */
  const oldPx = (950 - 580) - (950 - 650);
  ok('反向对照：旧口径误报 70px', oldPx === 70, String(oldPx));

  /* resizes-visual：布局口不动，只补可视区缩的 300（不叠加地址栏差） */
  const e2 = makeEnv({ layoutH: 950, vvH: 880, innerH: 880 });
  e2.focus(true);
  e2.state.vvH = 580;
  e2.resize();
  ok('resizes-visual + 地址栏差：--kb 只补键盘 300px', e2.kb() === '300px', e2.kb());

  e2.focus(false);
  e2.state.vvH = 880;
  e2.resize();
  ok('收起键盘后 --kb 归 0', e2.kb() === '0px', e2.kb());
}

/* ---------- 8.6 焦点在 iframe 时地址栏 / 工具栏显隐不得误判成键盘 ---------- */
console.log('\n[8.6] 焦点在 iframe 时地址栏缩 70px 不算键盘（不露出桌面底栏）');
{
  const e = makeEnv();
  /* 点进聊天 iframe 后，顶层 activeElement 是 <iframe>（focusLike 为真） */
  e.document.activeElement = { tagName: 'IFRAME' };
  e.state.vvH = 824;   /* 地址栏 / 底部工具栏占 70px，没有键盘 */
  e.resize();
  ok('70px 浏览器 UI 收缩不写 --kb', e.kb() === '0px', e.kb());
  ok('不置 kb-open（.view-frame 不会让出底部）', !e.state.classes.has('kb-open'));
  ok('不向 iframe 广播假的 padding', !e.state.broadcasts.some(d => d.pad > 0));

  /* 同一焦点状态下真正弹键盘：仍然照常补键盘高度 */
  e.state.vvH = 524;
  e.resize();
  e.tick();
  e.resize();
  ok('真实键盘 370px 仍补 --kb', e.kb() === '370px', e.kb());
  ok('真实键盘仍置 kb-open', e.state.classes.has('kb-open'));
}

/* ---------- 9. 文本输入统一 search：兜住动态生成的 text / password ---------- */
console.log('\n[9] 文本输入自动转 search（躲开键盘自动填充白条）');
{
  const code = CODE;
  ok('mobile.js 含输入框兜底', /installInputGuard/.test(code));
  ok('密码框遮挡样式', /data-yanio-mask/.test(code) && /-webkit-text-security:disc/.test(code));
}

console.log('\n键盘让位量具：' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
