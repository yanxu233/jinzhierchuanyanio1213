#!/usr/bin/env node
/* 核心纯逻辑单测（不依赖浏览器 / 第三方包）：node tools/test-core.js
   覆盖：字卡分类 / 导入解析 / 停用与例外 / 内置接龙词库与首尾字；
        多联系人切换与 activeByCtx、未读时间缓存。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let failed = 0;
function ok(name, cond, extra) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name + (extra ? '（' + extra + '）' : ''));
  failed++;
}
function section(name) { console.log('\n' + name); }

function createEnv(opts) {
  opts = opts || {};
  const map = new Map();
  const storage = {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] == null ? null : Array.from(map.keys())[i]; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
  const listeners = Object.create(null);
  class FakeEvent {
    constructor(type, init) {
      this.type = type || '';
      if (init) Object.assign(this, init);
    }
  }
  class FakeCustomEvent extends FakeEvent {
    constructor(type, init) {
      super(type, init);
      this.detail = init && init.detail !== undefined ? init.detail : {};
    }
  }
  class FakeStorageEvent extends FakeEvent {
    constructor(type, init) { super(type, init || {}); }
  }
  const document = {
    hidden: false,
    visibilityState: 'visible',
    head: { appendChild() {} },
    documentElement: { appendChild() {} },
    body: { appendChild() {} },
    createElement() {
      return { style: {}, setAttribute() {}, appendChild() {}, click() {}, remove() {} };
    },
    getElementById() { return null; },
    querySelector() { return null; },
    addEventListener() {},
    createEvent() {
      const ev = new FakeEvent('');
      ev.initEvent = function (type) { this.type = type; };
      ev.initStorageEvent = function (type, bubbles, cancelable, key, oldValue, newValue) {
        this.type = type; this.key = key; this.oldValue = oldValue; this.newValue = newValue;
      };
      return ev;
    }
  };
  let seq = 0;
  const noop = function () {};
  const sandbox = {
    console,
    JSON,
    Math,
    Date,
    Promise,
    URL,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    localStorage: storage,
    location: { href: 'http://127.0.0.1:4173/' },
    navigator: { userAgent: 'node-test' },
    document,
    CustomEvent: FakeCustomEvent,
    StorageEvent: FakeStorageEvent,
    Event: FakeEvent,
    addEventListener(name, fn) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(fn);
    },
    removeEventListener: noop,
    dispatchEvent(ev) {
      const list = listeners[ev && ev.type] || [];
      list.slice().forEach(function (fn) { try { fn(ev); } catch (e) {} });
      return true;
    },
    postMessage: noop,
    Home: null,
    Y: null
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  function run(rel) {
    const file = path.join(ROOT, rel);
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: rel });
  }
  const util = {
    uid(prefix) { seq++; return (prefix || 'id') + seq; }
  };
  const materialsStore = new Map();
  const store = {
    materials(id) {
      const v = materialsStore.get(String(id));
      return v ? JSON.parse(JSON.stringify(v)) : null;
    },
    saveMaterials(id, cache) {
      materialsStore.set(String(id), JSON.parse(JSON.stringify(cache)));
      return true;
    },
    saveMaterialsAsync(id, cache) {
      materialsStore.set(String(id), JSON.parse(JSON.stringify(cache)));
      return Promise.resolve(true);
    },
    load(key, fallback) {
      try {
        const raw = storage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    saveRaw(key, val) {
      storage.setItem(key, JSON.stringify(val));
      return true;
    },
    materialsReady: Promise.resolve(),
    media: {
      src() { return ''; }, nameFrom(x) { return String(x || '').slice(5); },
      getRaw() { return ''; }, put() { return 'mref:test'; }, remove() {}
    },
    identity: opts.withIdentity ? { setName() {}, setAvatar() {}, resetAll() {} } : undefined
  };
  /* 不真正触发 ready 的异步迁移，避免测试竞态 */
  if (opts.materials) {
    store.materialsReady = { then() {} };
  }
  sandbox.Y = {
    util: Object.assign({}, util, {
      compressImage: async function () { return ''; },
      readTextFile: async function () { return ''; },
      saveFail: noop
    }),
    store,
    recordkit: { createState() { return {}; } }
  };
  return { sandbox, storage, map, materialsStore, run };
}

function loadMaterials(env) {
  env.run('src/shared/materials.js');
  return env.sandbox.Y.materials;
}

function loadContacts(env) {
  env.run('src/shared/contacts.js');
  return env.sandbox.Y.contacts;
}

function loadWenxin(env) {
  const H = {
    esc(s) { return String(s == null ? '' : s); },
    uid(p) { return (p || 'id') + Math.random().toString(36).slice(2, 6); },
    register() {},
    toast() {},
    $() { return null; },
    panel: { hidden: true },
    current: ''
  };
  H.S = {};
  env.sandbox.Home = H;
  env.sandbox.Y.contacts = { activeId() { return 'ta'; }, list() { return []; }, switchTo() { return false; }, name() { return '联系人'; } };
  env.run('src/home/wenxin.js');
  return H.wenxin;
}

/* ============================================================ */
(function materialsTests() {
  section('字卡库分类与接龙清理');
  const env = createEnv({ materials: true });
  const M = loadMaterials(env);
  ok('素材 API 已导出', !!M && typeof M.parseCardsJson === 'function');

  const touchCats = M.categories('touch').map(function (x) { return x.path; });
  ok('顶部「触碰」分组仅含触碰动作 / 触碰留言',
    touchCats.length === 2 && touchCats.indexOf('import.触碰动作') >= 0 && touchCats.indexOf('import.触碰留言') >= 0);
  const chatCats = M.categories('cards').map(function (x) { return x.path; });
  ok('聊天字卡分类不再含触碰 / 接龙',
    chatCats.indexOf('import.触碰动作') < 0 && chatCats.indexOf('import.触碰留言') < 0 && chatCats.indexOf('import.接龙') < 0,
    chatCats.join(','));
  ok('PATHS 不再包含 import.接龙', !M.PATHS.some(function (p) { return p.path === 'import.接龙'; }));
  ok('隐藏路径标记可用', M.isLegacyHiddenPath('import.接龙') === true && M.isLegacyHiddenPath('import.主字卡') === false);

  section('内置接龙词库');
  const words = M.relayWords();
  ok('内置词库 167 张且不重复', words.length === 167 && new Set(words).size === 167, 'len=' + words.length);
  const firstSet = new Set(words.map(function (w) { return w[0]; }));
  ok('每张词卡的尾字都能接上下一张首字', words.every(function (w) { return firstSet.has(w[w.length - 1]); }));

  section('字卡 JSON / TXT 导入解析');
  const parsed = M.parseCardsJson(JSON.stringify({
    app: 'yanio-cards',
    cards: [
      { path: 'import.接龙', text: '爱心' },
      { path: 'import.主字卡', text: '测试主字卡' },
      { path: 'import.触碰动作', text: '捏捏脸' }
    ]
  }));
  ok('JSON 导入跳过隐藏的接龙分类', parsed && parsed.items.length === 2 && !parsed.items.some(function (x) { return x.path === 'import.接龙'; }));
  ok('JSON 导入保留其他分类', parsed && parsed.items.some(function (x) { return x.path === 'import.主字卡'; }) &&
    parsed.items.some(function (x) { return x.path === 'import.触碰动作'; }));

  const txtSecs = M.parseTxt('【主字卡】\n第一张\n第二张\n【触碰动作】\n揉揉头');
  ok('TXT 分段解析', txtSecs.length === 2 && txtSecs[0].items.length === 2 && txtSecs[1].name === '触碰动作');

  const imp1 = M.importTxt('ta', '【主字卡】\n第一张\n第二张\n【接龙】\n爱心', null);
  ok('TXT 导入正常分类并跳过接龙', imp1.added === 2 && imp1.skipped.empty === 1, JSON.stringify(imp1));
  const imp2 = M.importTxt('ta', '【主字卡】\n第一张', null);
  ok('TXT 重复导入自动跳过', imp2.added === 0 && imp2.skipped.dup === 1, JSON.stringify(imp2));

  section('字卡停用 / 例外 / 改名迁移');
  const pub = M.PUBLIC_ID;
  const label = M.pathLabel('import.主字卡');
  ok('分类路径文案可用', label === '聊天字卡 · 主字卡', label);
  M.setCardDisabled('ta', 'import.主字卡', { text: '第一张' }, true);
  ok('单张停用生效', M.isCardDisabled('ta', 'import.主字卡', { text: '第一张' }) === true);
  ok('未停用的卡不受影响', M.isCardDisabled('ta', 'import.主字卡', { text: '第二张' }) === false);
  ok('停用卡不进随机池', !M.pool('ta', 'import.主字卡').some(function (x) { return x.text === '第一张'; }));
  ok('启用的自建卡仍进随机池', M.pool('ta', 'import.主字卡').some(function (x) { return x.text === '第二张'; }));

  M.setGroupDisabled(pub, 'import.主字卡', true);
  ok('整组关闭生效', M.isGroupDisabled(pub, 'import.主字卡') === true);
  ok('整组关闭后预设卡默认不可用', M.isCardDisabled(pub, 'import.主字卡', { text: '晚安。' }) === true);
  M.setCardDisabled(pub, 'import.主字卡', { text: '晚安。' }, false);
  ok('整组关闭可单独例外启用', M.isCardDisabled(pub, 'import.主字卡', { text: '晚安。' }) === false);
  M.setGroupDisabled(pub, 'import.主字卡', false);
  ok('重新开启整组后恢复', M.isGroupDisabled(pub, 'import.主字卡') === false);

  const rawList = M.importedRaw('ta', 'import.主字卡');
  const first = rawList.find(function (x) { return x.text === '第一张'; });
  ok('已停用文案在编辑后保持停用状态', !!first && M.updateText('ta', 'import.主字卡', first.id, '第一张', { text: '第一张改' }) &&
    M.isCardDisabled('ta', 'import.主字卡', { text: '第一张改' }) === true &&
    M.isCardDisabled('ta', 'import.主字卡', { text: '第一张' }) === false);
})();

/* ============================================================ */
(function chainTests() {
  section('问心接龙首尾字规则');
  const env = createEnv({ materials: true });
  loadMaterials(env);
  const W = loadWenxin(env);
  ok('接龙辅助函数已暴露', !!W && typeof W.chainFirst === 'function' && typeof W.chainLast === 'function');
  if (W && W.chainFirst) {
    ok('忽略标点 / 空格与大小写：首字', W.chainFirst('  Hello，世界！') === 'h');
    ok('忽略标点 / 空格与大小写：尾字', W.chainLast('AB，cd！') === 'd');
    ok('首尾字空串安全', W.chainFirst('！？…') === '' && W.chainLast('！？…') === '');
    ok('内置词库读取 167 张', W.relayCards().length === 167, 'len=' + W.relayCards().length);
    const cards = W.relayCards();
    const map = {};
    cards.forEach(function (c) { map[W.chainFirst(c)] = 1; });
    ok('接龙抽卡前置条件：每张卡尾字有下一张可选',
      cards.every(function (c) { return !!map[W.chainLast(c)]; }));
  }
})();

/* ============================================================ */
(function contactsTests() {
  section('多联系人注册表与 activeByCtx');
  const env = createEnv({});
  const C = loadContacts(env);
  ok('默认联系人已初始化', C.list().length === 1 && C.activeId() === 'ta');
  const a = C.add({ name: '小满', number: '522' });
  ok('新增联系人', C.list().length === 2 && !!a && a.name === '小满');
  ok('activeId 仍为默认联系人', C.activeId() === 'ta');
  ok('初始各场景跟随 activeId', C.contextId('sms') === 'ta' && C.contextId('dm') === 'ta' && C.contextId('chat') === 'ta');

  const chatBefore = env.storage.getItem('yanio.chat.v1');
  ok('短信切换联系人成功', C.setContextId('sms', a.id) === true && C.contextId('sms') === a.id);
  ok('私信选择不受短信影响', C.contextId('dm') === 'ta');
  ok('短信切换不换聊天档案', C.activeId() === 'ta' && env.storage.getItem('yanio.chat.v1') === chatBefore);
  ok('重复设置同联系人返回 false', C.setContextId('sms', a.id) === false);

  ok('切换到其他联系人', C.switchTo(a.id) === true && C.activeId() === a.id);
  ok('聊天档案跟着切到目标联系人', JSON.parse(env.storage.getItem('yanio.chat.v1')).profile.id === a.id);
  ok('原联系人聊天归档保留', !!env.storage.getItem('yanio.chat.v1.archive.ta'));
  ok('切换聊天不动短信 / 私信选择', C.contextId('sms') === a.id && C.contextId('dm') === 'ta');
  ok('切回默认联系人', C.switchTo('ta') === true && C.activeId() === 'ta');

  section('联系人逐个改名与账号昵称清除');
  ok('改某位联系人的通讯录昵称只影响这一位',
    C.setName(a.id, '小满满', 'chat') === true && C.name(a.id, 'sms') === '小满满' && C.name('ta', 'sms') === '联系人');
  ok('账号昵称可单独写入',
    C.setAccountNick(a.id, 'vchat', '小号') === true && C.accountNick(a.id, 'vchat') === '小号');
  ok('清空账号昵称不动通讯录昵称',
    C.clearAccountNicks(a.id) === true && C.accountNick(a.id, 'vchat') === '' && C.name(a.id, 'sms') === '小满满');
  ok('清除通讯录昵称恢复为「联系人」',
    C.setName(a.id, '', 'chat') === true && C.name(a.id, 'sms') === '联系人');

  section('未读按联系人独立 / 聊天时间缓存');
  C.saveChatDoc('ta', {
    profile: { id: 'ta', name: '默认' },
    messages: [{ from: 'ta', at: 5000, text: '在吗' }],
    meta: {}
  });
  ok('读取当前联系人最后来信时间', C.lastChatAt('ta') === 5000);
  ok('未读初始计入', C.unreadChat('ta') === 1, 'n=' + C.unreadChat('ta'));
  C.markRead('chat', 'ta', 5000);
  ok('标记已读后未读清零', C.unreadChat('ta') === 0);
  /* 同长度消息更新时间，确认轻量缓存指纹会失效重算 */
  C.saveChatDoc('ta', {
    profile: { id: 'ta', name: '默认' },
    messages: [{ from: 'ta', at: 6000, text: '在吗' }],
    meta: {}
  });
  ok('聊天写入后时间缓存更新', C.lastChatAt('ta') === 6000 && C.unreadChat('ta') === 1);

  C.saveChatDoc(a.id, {
    profile: { id: a.id, name: '小满' },
    messages: [{ from: 'ta', at: 7000, text: '嗨' }],
    meta: {}
  });
  ok('非当前联系人归档未读单独计算', C.unreadChat(a.id) === 1 && C.lastChatAt(a.id) === 7000);
  ok('全部未读汇总两位联系人', C.unreadChatAll() === 2, 'n=' + C.unreadChatAll());

  section('联系人账号自由开关（7 个应用独立）');
  ok('旧式联系人默认 7 个账号都开启', C.accountOn(a.id, 'chat') && C.accountOn(a.id, 'sms') && C.accountOn(a.id, 'vchat') && C.accountOn(a.id, 'tchat') && C.accountOn(a.id, 'music') && C.accountOn(a.id, 'qchat') && C.accountOn(a.id, 'moments'));
  const b = C.add({ name: '小号', accounts: { vchat: true } });
  ok('新建联系人只开指定账号', !!b && C.accountOn(b.id, 'vchat') === true && C.accountOn(b.id, 'chat') === false && C.accountOn(b.id, 'sms') === false);
  ok('未开聊天的联系人也可设为当前联系人（聊天页会提示未开通）', C.switchTo(b.id) === true && C.activeId() === b.id);
  ok('切回默认联系人', C.switchTo('ta') === true && C.activeId() === 'ta');
  ok('关闭某账号后仍保留其他账号', C.setAccount(b.id, 'qchat', true) === true && C.accountOn(b.id, 'qchat') === true && C.accountOn(b.id, 'vchat') === true);
  ok('可单独关闭指定账号', C.setAccount(b.id, 'vchat', false) === true && C.accountOn(b.id, 'vchat') === false && C.accountOn(b.id, 'qchat') === true);
  ok('手动开启聊天后可切为当前联系人', C.setAccount(b.id, 'chat', true) === true && C.switchTo(b.id) === true && C.activeId() === b.id);
})();


/* ============================================================ */
(function submitCompatTests() {
  section('表单兼容提交（旧 Safari / WebView 无 requestSubmit）');
  function loadUtil(opts) {
    opts = opts || {};
    function FakeEvent(type, init) {
      this.type = type || '';
      if (init) Object.assign(this, init);
    }
    const sandbox = {
      console, Math, Date, JSON, Promise,
      setTimeout, clearTimeout, setInterval, clearInterval,
      localStorage: { getItem() { return null; }, setItem() {} },
      navigator: {},
      location: { href: 'http://127.0.0.1:4173/' },
      document: {
        hidden: false,
        getElementById() { return null; },
        createElement() { return { style: {}, appendChild() {}, setAttribute() {} }; },
        addEventListener() {},
        querySelector() { return null; },
        body: { appendChild() {} },
        createEvent() {
          const ev = { type: '', bubbles: false, cancelable: false, initEvent(t, b, c) { this.type = t; this.bubbles = !!b; this.cancelable = !!c; } };
          return ev;
        }
      },
      addEventListener() {},
      dispatchEvent() {},
      Y: {}
    };
    if (!opts.noEventCtor) sandbox.Event = FakeEvent;
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/shared/util.js'), 'utf8'), sandbox, { filename: 'src/shared/util.js' });
    return sandbox.Y.util;
  }

  const modern = loadUtil();
  let modernCalls = [];
  const modernForm = {
    requestSubmit() { modernCalls.push('requestSubmit'); },
    dispatchEvent(ev) { modernCalls.push('dispatch:' + ev.type); return true; }
  };
  ok('现代浏览器优先走 requestSubmit',
    modern.submitForm(modernForm) === true && modernCalls.length === 1 && modernCalls[0] === 'requestSubmit',
    modernCalls.join(','));

  const legacy = loadUtil();
  const legacyCalls = [];
  const legacyForm = {
    /* iOS 15.8 Safari / 旧 WebView：requestSubmit 不存在 */
    dispatchEvent(ev) { legacyCalls.push(ev); return true; }
  };
  ok('无 requestSubmit 时仍能派发 submit 事件',
    legacy.submitForm(legacyForm) === true && legacyCalls.length === 1 &&
    legacyCalls[0].type === 'submit' && legacyCalls[0].bubbles === true && legacyCalls[0].cancelable === true,
    legacyCalls.map(function (e) { return e.type; }).join(','));

  const thrown = loadUtil();
  const thrownCalls = [];
  const thrownForm = {
    requestSubmit() { throw new TypeError('requestSubmit is not a function'); },
    dispatchEvent(ev) { thrownCalls.push(ev.type); return true; }
  };
  ok('requestSubmit 抛错时回退 submit 事件',
    thrown.submitForm(thrownForm) === true && thrownCalls.length === 1 && thrownCalls[0] === 'submit');

  const oldEvt = loadUtil({ noEventCtor: true });
  const oldCalls = [];
  const oldForm = { dispatchEvent(ev) { oldCalls.push(ev); return true; } };
  ok('没有 Event 构造函数时回退 createEvent',
    oldEvt.submitForm(oldForm) === true && oldCalls.length === 1 &&
    oldCalls[0].type === 'submit' && oldCalls[0].bubbles === true && oldCalls[0].cancelable === true);

  ok('submitForm 空表单安全返回 false', legacy.submitForm(null) === false);

  const coreSrc = fs.readFileSync(path.join(ROOT, 'src/chat/core.js'), 'utf8');
  const smsSrc = fs.readFileSync(path.join(ROOT, 'src/home/sms.js'), 'utf8');
  ok('聊天键盘发送已接入兼容提交', coreSrc.indexOf('window.Y.util.submitForm(form)') >= 0 && coreSrc.indexOf('e.keyCode === 13') >= 0);
  ok('短信键盘发送已接入兼容提交', smsSrc.indexOf('window.Y.util.submitForm(form)') >= 0 && smsSrc.indexOf('e.keyCode === 13') >= 0);
  const chatView = fs.readFileSync(path.join(ROOT, 'views/chat/index.html'), 'utf8');
  ok('聊天视图 util.js 先于 core.js 加载',
    chatView.indexOf('src/shared/util.js') >= 0 && chatView.indexOf('src/chat/core.js') > chatView.indexOf('src/shared/util.js'));
})();

/* ============================================================ */
(function noticeTests() {
  section('公告当前版与历史按需文件');
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  const noticeSrc = fs.readFileSync(path.join(ROOT, 'src/home/notice.js'), 'utf8');
  const m = noticeSrc.match(/const CHANGELOG = (\[[\s\S]*?\n  \]);/);
  const local = m ? vm.runInNewContext('(' + m[1] + ')', {}) : null;
  ok('notice.js 只保留当前日期版本', Array.isArray(local) && local.length > 0 && local.every(function (e) { return e.d === vj.date; }));
  const hs = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/home/notice-history.js'), 'utf8'), hs);
  const older = hs.window.YanioNoticeHistory || [];
  ok('notice-history.js 加载得到更早版本', older.length > 0 && older.every(function (e) { return e.d !== vj.date; }));
  const merged = (local || []).concat(older).map(function (e) { return e.v; });
  const expected = vj.history.map(function (e) { return e.v; });
  ok('本地 + 历史文件合并后与 version.json 完整一致',
    merged.length === expected.length && merged.every(function (v, i) { return v === expected[i]; }),
    merged.length + ' vs ' + expected.length);
})();

if (failed) {
  console.log('\n失败 ' + failed + ' 项');
  process.exit(1);
}
console.log('\n全部通过');
