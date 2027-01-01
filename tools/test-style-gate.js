/* ============================================================
   跨机型「裸 HTML 闪回」回归量具（node tools/test-style-gate.js）
   不启浏览器：从三份入口与手机聊天应用里抽出真实的样式就绪判定、
   聊天页就绪门禁和嵌套框掀开逻辑，用最小假 DOM / 假时钟跑行为断言。
   反向对照：把旧实现（media="print" 按秒数放人 / 1.4s 与 2.6s 盲掀开）
   装进同一量具，必须报红，确保门真咬得住而不是空转。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ENTRIES = ['index.html', 'views/chat/index.html', 'views/phone/index.html'];
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? '  (' + extra + ')' : '')); }
}

function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }

/* 按花括号配对从任意源码抽一段函数/赋值表达式，跳过字符串与行注释 */
function extract(src, from, label) {
  const start = src.indexOf(from);
  if (start < 0) throw new Error('抽不到 ' + label + '（源码结构变了，量具失效）');
  let i = src.indexOf('{', start);
  let depth = 0, quote = '';
  for (; i < src.length; i++) {
    const ch = src[i], nx = src[i + 1];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && nx === '/') {
      const nl = src.indexOf('\n', i);
      i = nl < 0 ? src.length : nl;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('花括号不成对：' + label);
}

function link(attrs, sheet) {
  return {
    sheet: sheet || null,
    media: attrs.media || null,
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; }
  };
}

/* ---------- 1. 三份入口的样式就绪判定 ---------- */
console.log('· 样式就绪判定（只认真实 CSSOM，不认 media 切换 / 超时）');
ENTRIES.forEach(function (entry) {
  const src = read(entry);
  const fn = extract(src, 'window.__yanioStylesOk = function', entry + ' __yanioStylesOk');
  function run(links) {
    const ctx = { document: { querySelectorAll: function () { return links; } } };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fn, ctx);
    return ctx.window.__yanioStylesOk();
  }
  ok(entry + '：preload 未完成不算就绪', run([link({ rel: 'preload' })]) === false);
  ok(entry + '：样式加载失败不算就绪', run([
    link({ rel: 'stylesheet' }, {}),
    link({ rel: 'stylesheet', 'data-css-failed': '1' }, {})
  ]) === false);
  ok(entry + '：全部 stylesheet 且 sheet 已解析才算就绪', run([
    link({ rel: 'stylesheet' }, {}), link({ rel: 'stylesheet' }, {})
  ]) === true);

  /* 反向对照：旧版按 media 判定的门禁会把「media 已改 all 但 sheet 为空且失败」误判为就绪 */
  const varName = (fn.match(/var\s+(\w+)\s*=\s*document\.querySelectorAll/) || [])[1];
  const oldFn = varName
    ? fn
        .replace(new RegExp("if\\s*\\(" + varName + "\\[i\\]\\.getAttribute\\('data-css-failed'\\)[^\\n]*\\n"), '')
        .replace(new RegExp("if\\s*\\(" + varName + "\\[i\\]\\.getAttribute\\('rel'\\)[^\\n]*\\n"),
          "if (" + varName + "[i].media !== 'all') return false;\n")
    : fn;
  ok(entry + '：反向对照锚点可用', oldFn !== fn);
  if (oldFn !== fn) {
    const oldCtx = {
      document: { querySelectorAll: function () { return [link({ media: 'all', 'data-css-failed': '1' }, null)]; } }
    };
    oldCtx.window = oldCtx;
    vm.createContext(oldCtx);
    vm.runInContext(oldFn, oldCtx);
    ok(entry + '：反向对照能咬住旧 media 门禁', oldCtx.window.__yanioStylesOk() === true,
      '旧门禁应误判就绪以证明量具有效');
  }
});

/* ---------- 2. 手机聊天嵌套框：绝不用固定秒数掀开 ---------- */
console.log('· 手机聊天嵌套框掀开门禁（只认子页 yanio-chat-ready）');
const chatApp = read('src/phone/apps/chat.js');
const armSrc = [
  extract(chatApp, 'function clearReadyPoll()', 'clearReadyPoll'),
  extract(chatApp, 'function markReady()', 'markReady'),
  extract(chatApp, 'function armFrame(frame)', 'armFrame')
].join('\n');

function fakeClock() {
  let now = 0;
  const intervals = [], timeouts = [];
  return {
    setInterval: function (fn, ms) { const t = { fn: fn, ms: ms, due: now + ms }; intervals.push(t); return t; },
    clearInterval: function (t) { const i = intervals.indexOf(t); if (i >= 0) intervals.splice(i, 1); },
    setTimeout: function (fn, ms) { const t = { fn: fn, due: now + ms, fired: false }; timeouts.push(t); return t; },
    clearTimeout: function (t) { const i = timeouts.indexOf(t); if (i >= 0) timeouts.splice(i, 1); },
    advance: function (ms) {
      now += ms;
      /* 先把本时段到期的 timeout 全跑掉（旧实现的 1400/2600ms 盲定时器会在这里触发） */
      for (let k = 0; k < 10; k++) {
        let ran = false;
        timeouts.slice().forEach(function (t) {
          if (!t.fired && t.due <= now) { t.fired = true; t.fn(); ran = true; }
        });
        if (!ran) break;
      }
      intervals.slice().forEach(function (t) { if (t.due <= now) { t.due = now + t.ms; t.fn(); } });
    },
    now: function () { return now; }
  };
}

function runArm(source, chatReady) {
  const clock = fakeClock();
  const wrap = { cls: {}, classList: {
    add: function (c) { wrap.cls[c] = true; },
    remove: function (c) { delete wrap.cls[c]; }
  } };
  const frame = {
    contentWindow: {},
    contentDocument: { documentElement: { classList: { contains: function (c) { return c === 'yanio-chat-ready' && chatReady; } } } },
    closest: function () { return wrap; }
  };
  const ctx = {
    activeFrame: null,
    readyPoll: 0,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout
  };
  vm.createContext(ctx);
  vm.runInContext(source + '\nthis.armFrame = armFrame; this.getWrap = function(){ return activeFrame && activeFrame.closest ? activeFrame.closest(".pov-chat-wrap") : null; };', ctx);
  ctx.armFrame(frame);
  return { wrap: wrap, clock: clock, ctx: ctx };
}

{
  const slow = runArm(armSrc, false);
  slow.clock.advance(3000);
  ok('聊天页样式未就绪：3 秒后仍不掀开嵌套框', !slow.wrap.cls['is-ready']);
  slow.ctx.activeFrame.contentDocument.documentElement.classList.contains = function () { return true; };
  slow.clock.advance(300);
  ok('聊天页挂上 yanio-chat-ready 后立刻掀开', !!slow.wrap.cls['is-ready']);

  /* 反向对照：把旧 2600ms 盲定时器塞回抽出来的真实 armFrame，必须被上面的断言抓住 */
  const oldArm = armSrc.replace('  let tries = 0;', '  setTimeout(markReady, 2600);\n  let tries = 0;');
  const regressed = runArm(oldArm, false);
  regressed.clock.advance(3000);
  ok('反向对照能咬住旧 2600ms 盲定时器', !!regressed.wrap.cls['is-ready'],
    '旧实现应提前掀开以证明量具有效');
}

/* ---------- 3. 聊天视图：样式没生效绝不掀正文 / 不报就绪 ---------- */
console.log('· 聊天视图入口门禁（样式失败时只给重试，不放正文）');
const chatEntry = read('views/chat/index.html');
const finishAllSrc = extract(chatEntry, 'function finishAll()', 'chat finishAll');
function runFinish(stylesOk) {
  const clock = fakeClock();
  const classes = {}, messages = [], spies = { fail: 0 };
  const ctx = {
    allDone: false,
    styleWait: false,
    stylesOk: function () { return stylesOk; },
    Date: { now: clock.now },
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    document: { documentElement: { classList: { add: function (c) { classes[c] = true; } } } },
    window: {
      YanioChat: { hydrated: true },
      __yanioChatFail: function () { spies.fail++; },
      parent: { postMessage: function (m) { messages.push(m); } }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(finishAllSrc + '\nthis.finishAll = finishAll;', ctx);
  ctx.finishAll();
  clock.advance(7000);
  return { classes: classes, messages: messages, spies: spies };
}
{
  const bad = runFinish(false);
  ok('样式失败：不挂 yanio-chat-ready', !bad.classes['yanio-chat-ready']);
  ok('样式失败：不发 yanio:view-ready', !bad.messages.some(function (m) { return m && m.type === 'yanio:view-ready'; }));
  ok('样式失败：弹出可重试提示', bad.spies.fail > 0);

  const good = runFinish(true);
  ok('样式就绪：挂 yanio-chat-ready', !!good.classes['yanio-chat-ready']);
  ok('样式就绪：向父页报 view-ready', good.messages.some(function (m) { return m && m.type === 'yanio:view-ready' && m.kind === 'chat'; }));

  /* 反向对照：旧门禁（media 已切 all 就算就绪）+ 旧 1.4s/2.6s 盲掀开 =
     样式失败仍挂 yanio-chat-ready，嵌套框随后露出裸 HTML */
  const oldClasses = {};
  const oldMessages = [];
  const ctxOld = {
    allDone: false, styleWait: false,
    stylesOk: function () { return true; },   // 模拟旧 stylesOk() 把 media=all 当就绪
    Date: { now: function () { return 0; } },
    setInterval: function () {}, clearInterval: function () {},
    document: { documentElement: { classList: { add: function (c) { oldClasses[c] = true; } } } },
    window: {
      YanioChat: { hydrated: true },
      __yanioChatFail: function () {},
      parent: { postMessage: function (m) { oldMessages.push(m); } }
    }
  };
  vm.createContext(ctxOld);
  vm.runInContext(finishAllSrc + '\nthis.finishAll = finishAll;', ctxOld);
  ctxOld.finishAll();
  ok('反向对照能咬住旧门禁误放人', !!oldClasses['yanio-chat-ready'] &&
    oldMessages.some(function (m) { return m && m.type === 'yanio:view-ready'; }),
    '旧门禁应误挂 yanio-chat-ready 并报就绪以证明量具有效');
}

/* ---------- 4. core.js markChatHydrated：第二道 yanio-chat-ready 门 ---------- */
console.log('· 聊天核心报就绪门禁（切联系人重绘也不能绕过样式）');
const coreSrc = read('src/chat/core.js');
const hydrateSrc = extract(coreSrc, 'function markChatHydrated()', 'markChatHydrated');
function runHydrate(source, stylesOk) {
  const classes = {}, messages = [];
  const ctx = {
    releaseIdleCaches: function () {},
    document: {
      documentElement: {
        classList: {
          add: function (c) { classes[c] = true; },
          contains: function () { return false; }
        }
      }
    },
    window: {
      YanioChat: {},
      __yanioChatScriptsDone: true,
      __yanioStylesOk: function () { return stylesOk; },
      parent: { postMessage: function (m) { messages.push(m); } }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(source + '\nthis.markChatHydrated = markChatHydrated;', ctx);
  ctx.markChatHydrated();
  return { classes: classes, messages: messages, hydrated: ctx.window.YanioChat.hydrated };
}
{
  const bad = runHydrate(hydrateSrc, false);
  ok('样式失败：hydrated 仍置真但不亮正文', bad.hydrated === true && !bad.classes['yanio-chat-ready']);
  ok('样式失败：不向父页报 yanio:view-ready', !bad.messages.some(function (m) { return m && m.type === 'yanio:view-ready'; }));
  const good = runHydrate(hydrateSrc, true);
  ok('样式就绪：挂 yanio-chat-ready 并报 view-ready', !!good.classes['yanio-chat-ready'] &&
    good.messages.some(function (m) { return m && m.type === 'yanio:view-ready' && m.kind === 'chat'; }));

  /* 反向对照：删掉样式门禁后，样式失败也会亮正文并报就绪 */
  const oldHydrate = hydrateSrc.replace(/try \{ if\(window\.__yanioStylesOk[^}]+\} catch\(e\) \{ return; \}\n/, '');
  ok('反向对照锚点可用', oldHydrate !== hydrateSrc);
  const regressed = runHydrate(oldHydrate, false);
  ok('反向对照能咬住旧的第二道门', !!regressed.classes['yanio-chat-ready'] &&
    regressed.messages.some(function (m) { return m && m.type === 'yanio:view-ready'; }),
    '旧实现应误放人以证明量具有效');
}

console.log('\n样式门禁量具：%d 通过 / %d 失败', pass, fail);
process.exit(fail ? 1 : 0);
