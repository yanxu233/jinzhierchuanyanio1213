/* ============================================================
   系统通知发送链路回归（node tools/test-notify.js）
   不启浏览器：从 src/home/control.js 抽出真实的 systemNotifySend /
   withNotifyLock / notifyConvInfo 跑行为断言，模拟 iOS 独立应用、
   安卓 Chromium、通知栏查询卡住、showNotification Promise 悬住、
   头像缩略图卡住等环境。
   背景：0.4.26 起系统通知 payload 用了未声明的 postId，后台发通知时
   在调用 showNotification 之前就抛 ReferenceError，导致「只响提示音、
   有角标、不弹系统通知，强制测试也没弹窗、实测停在尚未实测」，
   所有机型都会中招。这里把这个路径钉死，覆盖回退时直接红。
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src', 'home', 'control.js'), 'utf8');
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

function iosProfile() {
  return {
    status: 'ok', supportsFixedTag: false, android: false, harmony: false,
    chromiumEngine: false, supportsRenotify: false, supportsActions: false,
    supportsRequire: false, supportsVibrate: false, supportsSilent: false,
    supportsBadge: false, bodyMax: 88, titleMax: 42
  };
}

function chromiumProfile() {
  return {
    status: 'ok', supportsFixedTag: true, android: false, harmony: false,
    chromiumEngine: true, supportsRenotify: true, supportsActions: true,
    supportsRequire: true, supportsVibrate: true, supportsSilent: true,
    supportsBadge: true, bodyMax: 160, titleMax: 72
  };
}

function makeEnv(opts) {
  opts = opts || {};
  const state = {
    shown: [], suppressed: [], events: [], pageCalls: [], commits: [],
    persisted: 0, profile: opts.profile || iosProfile(),
    showReject: !!opts.showReject, showHang: !!opts.showHang,
    getHang: !!opts.getHang, pageOk: opts.pageOk !== false,
    iconHang: !!opts.iconHang, notes: opts.getNotes || [],
    lockHang: !!opts.lockHang
  };
  const reg = {
    active: {},
    showNotification: function (title, payload) {
      state.shown.push({ title: title, opts: payload });
      if (state.showHang) return new Promise(function () {});
      if (state.showReject) return Promise.reject(new Error('showNotification rejected'));
      return Promise.resolve();
    },
    getNotifications: function () {
      if (state.getHang) return new Promise(function () {});
      return Promise.resolve(state.notes);
    }
  };
  const NotificationStub = function () { throw new TypeError('Illegal constructor'); };
  NotificationStub.permission = opts.permission || 'granted';

  const ctx = {
    window: null,
    console: console,
    Promise: Promise,
    Date: Date,
    Math: Math,
    setTimeout: function (fn, ms) { return setTimeout(fn, Math.min(Number(ms) || 0, 25)); },
    clearTimeout: clearTimeout,
    encodeURIComponent: encodeURIComponent,
    Notification: NotificationStub,
    S: {
      notify: { on: true, sound: true, msg: true, social: true, call: true },
      sound: { on: true, vol: 55 }
    },
    visHidden: !!opts.hidden,
    visEpoch: 1,
    lastNotifyProbe: null,
    notifyConvs: Object.create(null),
    NOTIFY_ICON: 'assets/icons/png/yanio-256.png',
    NOTIFY_BADGE: 'assets/icons/png/yanio-96.png',
    NOTIFY_MERGE_MS: 10 * 60 * 1000,
    navigator: {
      locks: {
        request: function (name, cb) {
          if (state.lockHang) return new Promise(function () {});
          return Promise.resolve().then(cb);
        }
      }
    },
    deviceProfile: function () { return state.profile; },
    deviceHardBlock: function (p) { p = p || state.profile; return p.status === 'http' || p.status === 'install' || p.status === 'ios-old'; },
    deviceStatusShort: function () { return '已适配'; },
    notifySuppress: function (reason, detail, quiet) {
      state.suppressed.push({ reason: String(reason || ''), detail: String(detail || ''), quiet: !!quiet });
    },
    logNotifyEvent: function (msg) { state.events.push(String(msg || '')); },
    persistDiagEvents: function () { state.persisted++; },
    notifyEvCfgOn: function () { return true; },
    dndActive: function () { return false; },
    resolveAvaSrc: function (v) { return String(v || ''); },
    absAsset: function (p) { return 'https://test.invalid/' + String(p || ''); },
    shrinkNotifyIcon: function (src) {
      if (state.iconHang) return new Promise(function () {});
      return Promise.resolve('data:image/png;base64,thumb');
    },
    pageNotify: function () {
      state.pageCalls.push(Array.prototype.slice.call(arguments));
      return state.pageOk;
    },
    ensureSW: function () { return Promise.resolve(reg); },
    notifyConvPeek: function () { return 0; },
    notifyConvCommit: function (info, at, now, count) {
      state.commits.push({ key: info && info.key, at: at, count: count });
    },
    notifyConvEnqueue: function (key, task) { return Promise.resolve().then(task); },
    notifyTitle: function (title) { return String(title || ''); },
    notifyTimeTitle: function (title) { return String(title || ''); },
    syncVis: function () { return !!ctx.visHidden; },
    unfocusedBg: function () { return false; }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['notifyConvInfo', 'withNotifyLock', 'systemNotifySend'].forEach(function (n) {
    vm.runInContext(extractFunc(n), ctx);
  });
  return {
    ctx: ctx,
    state: state,
    reg: reg,
    send: function (title, body, tag, o) { return ctx.systemNotifySend(title, body, tag, o || {}); }
  };
}

(async function main() {
  console.log('· 后台正常消息（iOS 独立应用，原 postId 现场）');
  {
    const env = makeEnv({ hidden: true });
    let err = null, res;
    try {
      res = await env.send('小明', '你回来啦', 'yanio-msg', { route: 'chat', contactId: 'c1', postId: 'p1' });
    } catch (e) { err = e; }
    ok('不抛异常（旧版会 Can\'t find variable: postId）', !err, err && err.message);
    const p = env.state.shown[0] && env.state.shown[0].opts;
    ok('后台消息会调用 showNotification', env.state.shown.length === 1);
    ok('payload 带 postId / 联系人 / 跳转链接',
      !!(p && p.data && p.data.postId === 'p1' && p.data.cid === 'c1' && /post=p1/.test(p.data.url)),
      p && JSON.stringify(p.data));
    ok('发送结果 true 且记录已发送', res === true && env.state.events.some(function (x) { return /已发送/.test(x); }));
    ok('iOS 用逐条唯一 tag + 不带不支持的 actions/renotify',
      !!(p && /^yanio-msg-/.test(p.tag) && !p.actions && !p.renotify && !p.badge));
  }

  console.log('· 不带 postId 的短信通知同样不报错');
  {
    const env = makeEnv({ hidden: true });
    const res = await env.send('小明', '短信内容', 'yanio-msg', { route: 'sms', cid: 'c2' });
    const p = env.state.shown[0] && env.state.shown[0].opts;
    ok('短信后台通知已发送', res === true && env.state.shown.length === 1);
    ok('postId 缺省为空串且跳转链接不带 post',
      !!(p && p.data && p.data.postId === '' && !/post=/.test(p.data.url) && p.data.cid === 'c2'));
  }

  console.log('· 强制后台通知测试（前台点击按钮）');
  {
    const env = makeEnv({ hidden: false });
    const res = await env.send('yanio · 后台通知测试', '看到这条就说明后台通知通了。', 'yanio-test-bg', { force: true, probe: true });
    ok('force 跳过前台拦截并发出', res === true && env.state.shown.length === 1);
    ok('通知实测成功记录落盘（不再停在尚未实测）',
      !!(env.ctx.lastNotifyProbe && env.ctx.lastNotifyProbe.ok === true));
  }

  console.log('· 前台普通消息不重复弹系统通知');
  {
    const env = makeEnv({ hidden: false });
    const res = await env.send('小明', '前台消息', 'yanio-msg', { route: 'chat', contactId: 'c1' });
    const last = env.state.suppressed[env.state.suppressed.length - 1];
    ok('前台不调用 showNotification', res === false && env.state.shown.length === 0);
    ok('记录未弹原因是页面在前台', !!(last && /页面在前台/.test(last.reason)));
  }

  console.log('· showNotification 全部被拒 → 页面 Notification 兜底 / 失败实测落盘');
  {
    const env = makeEnv({ hidden: true, showReject: true, pageOk: true });
    const res = await env.send('小明', '降级链', 'yanio-msg', { route: 'chat', contactId: 'c9', postId: 'p9' });
    const call = env.state.pageCalls[0] || [];
    ok('五档字段全部降级后再走页面兜底', env.state.shown.length === 5 && env.state.pageCalls.length === 1 && res === true);
    ok('页面兜底仍带 cid / postId', call[8] === 'c9' && call[9] === 'p9', JSON.stringify(call.slice(8)));

    const env2 = makeEnv({ hidden: false, showReject: true, pageOk: false });
    const res2 = await env2.send('yanio · 后台通知测试', '失败路径', 'yanio-test-bg', { force: true, probe: true });
    ok('全失败时返回 false 且实测记为失败',
      res2 === false && !!(env2.ctx.lastNotifyProbe && env2.ctx.lastNotifyProbe.ok === false));
    ok('失败原因写入未弹记录', env2.state.suppressed.some(function (s) { return /系统通知发送失败/.test(s.reason); }));
  }

  console.log('· 卡住兜底：showNotification / getNotifications / 头像 / Web Lock / 通知队列');
  {
    const env = makeEnv({ hidden: true, showHang: true });
    const t0 = Date.now();
    const res = await env.send('小明', '悬住', 'yanio-test-bg', { route: 'chat' });
    ok('showNotification Promise 悬住时不卡死', res === true && Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + 'ms');

    const env2 = makeEnv({ hidden: true, getHang: true });
    const t1 = Date.now();
    const res2 = await env2.send('小明', '通知栏查询悬住', 'yanio-test-bg', { route: 'chat' });
    ok('getNotifications 悬住时仍会发通知', res2 === true && env2.state.shown.length === 1 && Date.now() - t1 < 1500);

    const env3 = makeEnv({ hidden: true, iconHang: true });
    const t2 = Date.now();
    const res3 = await env3.send('小明', '头像卡住', 'yanio-test-bg', { route: 'chat', avatar: 'data:image/png;base64,AAAA' });
    ok('头像缩略图卡住时仍会发通知', res3 === true && env3.state.shown.length === 1 && Date.now() - t2 < 1500);

    const env4 = makeEnv({ hidden: true, lockHang: true });
    const t3 = Date.now();
    const res4 = await env4.send('小明', '锁悬住', 'yanio-test-bg', { route: 'chat' });
    ok('Web Lock 悬住时 4 秒兜底仍会发通知', res4 === true && env4.state.shown.length === 1 && Date.now() - t3 < 1500);

    const env5 = makeEnv({ hidden: false, showReject: true, pageOk: false });
    const res5 = await env5.send('小明', '拒绝覆盖', 'yanio-test-bg', { force: true, probe: true });
    ok('拒绝路径进入异常收口并记 probe', res5 === false && env5.ctx.lastNotifyProbe.ok === false);
  }

  console.log('· 静音档平台拒收 silent 字段时仍有兜底');
  {
    const env = makeEnv({ hidden: true, pageOk: false });
    env.ctx.S.sound.vol = 0;   /* 音量 0 → silentBase=true */
    env.reg.showNotification = function (title, payload) {
      if (payload && Object.prototype.hasOwnProperty.call(payload, 'silent')) {
        env.state.shown.push({ title: title, opts: payload, rejected: true });
        return Promise.reject(new TypeError('silent not supported'));
      }
      env.state.shown.push({ title: title, opts: payload });
      return Promise.resolve();
    };
    const res = await env.send('小明', '静音消息', 'yanio-msg', { route: 'chat', contactId: 'c3' });
    const accepted = env.state.shown.filter(function (x) { return !x.rejected; });
    ok('带 silent 的档位被拒后去掉 silent 再发成功',
      res === true && accepted.length >= 1 && !('silent' in accepted[0].opts));
    ok('内容与跳转数据保持完整',
      !!(accepted[0] && accepted[0].opts.body === '静音消息' && accepted[0].opts.data && accepted[0].opts.data.cid === 'c3'));
  }

  console.log('· 同会话合并计数 + 各平台 tag / 动作差异');
  {
    const now = Date.now();
    const env = makeEnv({
      hidden: true,
      getNotes: [{ data: { route: 'chat', dmId: '', cid: 'c1', at: now - 60000, count: 2 } }]
    });
    await env.send('小明', '新消息', 'yanio-msg', { route: 'chat', contactId: 'c1', at: now });
    const p = env.state.shown[0] && env.state.shown[0].opts;
    ok('iOS 通知栏旧通知合并为共 3 条',
      !!(p && /共 3 条新消息/.test(p.body) && p.data && p.data.count === 3), p && p.body);

    const env2 = makeEnv({ hidden: true, profile: chromiumProfile() });
    await env2.send('小明', '桌面通知', 'yanio-msg', { route: 'chat', contactId: 'c1' });
    const p2 = env2.state.shown[0] && env2.state.shown[0].opts;
    ok('桌面 Chromium 用固定 tag + 回复 / 标记已读动作 + renotify + badge',
      !!(p2 && p2.tag === 'yanio-msg-chat-c1' && Array.isArray(p2.actions) && p2.actions.length === 2 &&
        p2.renotify === true && typeof p2.badge === 'string' && /yanio-96\.png/.test(p2.badge)));

    const env3 = makeEnv({ hidden: true, profile: Object.assign(chromiumProfile(), { android: true }) });
    await env3.send('小明', '安卓通知', 'yanio-msg', { route: 'chat', contactId: 'c1' });
    const p3 = env3.state.shown[0] && env3.state.shown[0].opts;
    ok('安卓保持逐条唯一 tag（避免同 tag 静默替换不弹悬浮横幅）',
      !!(p3 && /^yanio-msg-/.test(p3.tag) && p3.tag !== 'yanio-msg-chat-c1'));
  }

  console.log('');
  console.log('结果：' + pass + ' 通过 / ' + fail + ' 失败');
  if (fail) process.exit(1);
})();
