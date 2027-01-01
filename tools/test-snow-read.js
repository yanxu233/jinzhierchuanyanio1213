/* ============================================================
   雪迹未读收口回归（node tools/test-snow-read.js）
   不启浏览器：从 src/home/xueji.js 抽出真实函数跑行为断言，并检查关键调用点。
   背景：iPhone Safari 等多机型反馈「雪迹已阅已回复 / 点开雪迹板块后仍显示未读」——
   进入板块、打开雪地、回复作品没有收未读，且新作品入库的 650ms 内会把已读翻回未读。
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

/* 按花括号配对抽出真实函数源码（跳过字符串与注释） */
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
    if (ch === '/' && nx === '*') {
      const end = SRC.indexOf('*/', i + 2);
      i = end < 0 ? SRC.length : end + 1;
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

function makeCtx(data) {
  const saves = [];
  const ctx = {
    DATA: data,
    userReadIds: new Set(),
    save: function (fields) { saves.push(fields || null); },
    findWork: function (id) {
      for (let i = 0; i < ctx.DATA.works.length; i++) if (ctx.DATA.works[i].id === id) return ctx.DATA.works[i];
      return null;
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['settleWorkRead', 'clearUnread', 'markAllRead', 'markCanvasRead'].forEach(function (n) {
    vm.runInContext(extractFunc(n), ctx);
  });
  ctx._saves = saves;
  return ctx;
}

console.log('· settleWorkRead：生成作品 650ms 内用户已读，不许在入库时翻回未读');
(function () {
  const c = makeCtx({ works: [], messages: [], events: [] });
  const a = c.settleWorkRead(true, false);
  ok('入库前用户已读 → 保持已读、不再弹未读通知', a.read === true && a.notify === false);
  const b = c.settleWorkRead(false, false);
  ok('未读且要提醒 → 未读 + 通知', b.read === false && b.notify === true);
  const d = c.settleWorkRead(false, true);
  ok('外发 / 安静入库 → 已读、不提醒', d.read === true && d.notify === false);
})();

console.log('· markAllRead：打开雪迹板块清掉当前联系人全部未读');
(function () {
  const data = {
    works: [
      { id: 'w1', creator: 'contact', canvasId: 'c1', read: false },
      { id: 'w2', creator: 'contact', canvasId: 'c2', read: false },
      { id: 'w3', creator: 'contact', canvasId: 'c1', read: true },
      { id: 'u1', creator: 'user', canvasId: 'c1', read: false }
    ],
    messages: [
      { id: 'm1', workId: 'w1', from: 'contact', read: false },
      { id: 'm2', workId: 'w2', from: 'contact', read: false },
      { id: 'm3', workId: 'w3', from: 'contact', read: true },
      { id: 'mu', workId: 'u1', from: 'user', read: false }
    ],
    events: [
      { id: 'e1', workId: 'w1', status: 'sent' },
      { id: 'e2', workId: 'w2', status: 'pending' }
    ]
  };
  const c = makeCtx(data);
  c.markAllRead();
  ok('点开板块把联系人作品记入本次已读集合（延迟外发失败回调据此不再翻回未读）',
    c.userReadIds.has('w1') && c.userReadIds.has('w2'));
  ok('联系人未读作品全部已读', data.works[0].read === true && data.works[1].read === true);
  ok('联系人未读消息全部已读', data.messages[0].read === true && data.messages[1].read === true);
  ok('已读作品 / 我的作品不动', data.works[2].read === true && data.works[3].read === false && data.messages[3].read === false);
  ok('已发送事件标记已读、pending 不动', data.events[0].status === 'read' && data.events[1].status === 'pending');
  ok('变化时落盘一次', c._saves.length === 1);
  c.markAllRead();
  ok('没有未读时不重复写盘', c._saves.length === 1);
})();

console.log('· markCanvasRead：打开 / 停留雪地只收本块雪地的未读');
(function () {
  const data = {
    works: [
      { id: 'w1', creator: 'contact', canvasId: 'c1', read: false },
      { id: 'w2', creator: 'contact', canvasId: 'c2', read: false }
    ],
    messages: [
      { id: 'm1', workId: 'w1', from: 'contact', read: false },
      { id: 'm2', workId: 'w2', from: 'contact', read: false }
    ],
    events: []
  };
  const c = makeCtx(data);
  c.markCanvasRead('c1');
  ok('本雪地作品与消息已读', data.works[0].read === true && data.messages[0].read === true);
  ok('另一块雪地保持未读', data.works[1].read === false && data.messages[1].read === false);
  ok('落盘一次', c._saves.length === 1);
})();

console.log('· 调用点不得被覆盖回归（进入板块 / 雪地 / 回复 / 新作入库）');
(function () {
  const build = extractFunc('build');
  ok('build 进入雪迹板块调用 markAllRead', /markAllRead\s*\(/.test(build));
  const openCanvas = extractFunc('openCanvas');
  ok('openCanvas 打开雪地调用 markCanvasRead', /markCanvasRead\s*\(/.test(openCanvas));
  const refresh = extractFunc('refreshIfVisible');
  ok('refreshIfVisible 在雪地可见时收当前雪地未读', /markCanvasRead\s*\(/.test(refresh) && /appOnScreen\s*\(/.test(refresh));
  ok('refreshIfVisible 的收未读不依赖编辑面板关闭（文字 / 选板面打开也收）',
    /markCanvasRead\s*\(ui\.canvasId\)[\s\S]*if\s*\(!ptr && !ui\.sheetOpen && !ui\.boardOpen\)/.test(refresh));
  const saveDraft = extractFunc('saveDraft');
  ok('saveDraft 我写 / 回复作品时收未读', /clearUnread\s*\(/.test(saveDraft));
  const sendSaved = extractFunc('sendSavedWork');
  ok('sendSavedWork 发送作品时收未读', /clearUnread\s*\(/.test(sendSaved));
  const finalize = extractFunc('finalizeEvent');
  ok('finalizeEvent 用 settleWorkRead 保留已读，不再无条件写回未读',
    /settleWorkRead\s*\(/.test(finalize) && !/work\.read\s*=\s*!!quiet/.test(finalize));
  ok('finalizeEvent 外发失败回调按最新已读态判断，已点开 / 回复过不再翻回未读',
    /userReadIds\.has\(work\.id\)/.test(finalize) && /if\s*\(touched\)/.test(finalize));
})();

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
