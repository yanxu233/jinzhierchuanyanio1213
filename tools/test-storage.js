#!/usr/bin/env node
/* 存储层纯逻辑回归测试（不依赖浏览器 / 第三方包）：node tools/test-storage.js
   覆盖：并发写三方合并（对象 / 带 id 数组 / 删除与修改冲突 / 非 JSON 回退）、
        内容定义分块（确定性 / 大小边界 / 重拼）、前缀后缀差量分块复用、relaxed 键判断。 */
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

function loadStorage() {
  const map = new Map();
  const ls = {
    get length() { return map.size; },
    key(i) { const ks = Array.from(map.keys()); return i >= 0 && i < ks.length ? ks[i] : null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
  const sandbox = {
    console, Map, Set, Promise, Math, JSON, Date, Number, String, Array, Object, Error,
    encodeURIComponent, decodeURIComponent, isFinite, parseInt, parseFloat,
    setTimeout, clearTimeout, Int32Array, Uint8Array,
    location: { href: 'http://test.local/' },
    document: { addEventListener() {}, createEvent() { return { initStorageEvent() {} }; } },
    localStorage: ls,
    indexedDB: undefined,
    addEventListener() {},
    dispatchEvent() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.parent = sandbox;
  sandbox.top = sandbox;
  sandbox.StorageEvent = function () {};
  sandbox.CustomEvent = function () {};
  vm.createContext(sandbox);
  const code = fs.readFileSync(path.join(ROOT, 'src/shared/idb-storage.js'), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'src/shared/idb-storage.js' });
  return { T: sandbox.YanioStorage.__test, ls };
}

const loaded = loadStorage();
const T = loaded.T;
const ls = loaded.ls;

section('并发写三方合并');
ok('对象字段合并：本地改一个字段、远端改另一个字段都保留', (() => {
  const base = JSON.stringify({ v: 1, meta: { a: 0, b: 0 }, other: 'x' });
  const local = JSON.stringify({ v: 1, meta: { a: 1, b: 0 }, other: 'x' });
  const remote = JSON.stringify({ v: 1, meta: { a: 0, b: 2 }, other: 'x' });
  const out = JSON.parse(T.mergeRawValues(base, local, remote));
  return out.meta.a === 1 && out.meta.b === 2 && out.other === 'x';
})());
ok('带 id 数组合并：双方新增都保留并按 at 排序', (() => {
  const base = JSON.stringify({ v: 1, messages: [{ id: 'm1', text: 'base', at: 1 }], meta: { n: 0 } });
  const local = JSON.stringify({ v: 1, messages: [{ id: 'm1', text: 'base', at: 1 }, { id: 'l2', text: 'local', at: 3 }], meta: { n: 1 } });
  const remote = JSON.stringify({ v: 1, messages: [{ id: 'm1', text: 'base', at: 1 }, { id: 'r2', text: 'remote', at: 2 }], meta: { n: 0, r: 1 } });
  const out = JSON.parse(T.mergeRawValues(base, local, remote));
  const ids = out.messages.map(m => m.id).join(',');
  return ids === 'm1,r2,l2' && out.meta.n === 1 && out.meta.r === 1;
})());
ok('删除与修改冲突：本地删除旧项不被复活，远端修改保留', (() => {
  const base = JSON.stringify({ entries: [{ id: 'a', t: '1' }, { id: 'b', t: '2' }] });
  const local = JSON.stringify({ entries: [{ id: 'b', t: '2' }] });
  const remote = JSON.stringify({ entries: [{ id: 'a', t: '1' }, { id: 'b', t: 'changed' }] });
  const out = JSON.parse(T.mergeRawValues(base, local, remote));
  return out.entries.length === 1 && out.entries[0].id === 'b' && out.entries[0].t === 'changed';
})());
ok('标量同时改成不同值时本地优先', (() => {
  const base = JSON.stringify({ theme: 'snow', n: 1 });
  const local = JSON.stringify({ theme: 'paper', n: 1 });
  const remote = JSON.stringify({ theme: 'night', n: 1 });
  const out = JSON.parse(T.mergeRawValues(base, local, remote));
  return out.theme === 'paper';
})());
ok('非 JSON 字符串回退为本地值', T.mergeRawValues('plain-old', 'plain-local', 'plain-remote') === 'plain-local');
ok('本地未改（等于基线）时直接采用远端', T.mergeRawValues('{"a":1}', '{"a":1}', '{"a":2}') === '{"a":2}');

section('内容定义分块');
const sample = (() => {
  let s = '';
  for (let i = 0; i < 7000; i++) s += '{"id":' + i + ',"t":"内容' + (i * 7919 % 100003) + 'xyz"}';
  return s;
})();
const parts = T.splitValueChunks(sample);
ok('分块重拼与原文一致', parts.join('') === sample);
ok('首块不小于最小块、所有块不超过最大块', parts[0].length >= 4096 && parts.every(p => p.length <= 65536 && p.length > 0));
ok('同样内容切块确定一致', T.splitValueChunks(sample).join('|') === parts.join('|'));
ok('不同内容哈希不同', T.chunkHash('abc') !== T.chunkHash('abd'));
ok('相同内容哈希一致', T.chunkHash(sample.slice(0, 5000)) === T.chunkHash(sample.slice(0, 5000)));

section('差量分块复用');
function oldEntryOf(oldParts) {
  return { hashes: oldParts.map(p => T.chunkHash(p)), lens: oldParts.map(p => p.length) };
}
function reconstruct(oldParts, oldEntry, items) {
  const byHash = Object.create(null);
  oldParts.forEach((p, i) => { byHash[oldEntry.hashes[i]] = p; });
  return items.map(it => it.text != null ? it.text : byHash[it.hash]).join('');
}
ok('开头插入（整串后缀未变）：只重算少量块且重拼正确', (() => {
  const newStr = 'PREFIX' + sample;
  const oldEntry = oldEntryOf(parts);
  const items = T.diffValueChunks(sample, oldEntry, newStr);
  if (!items) return false;
  const rebuilt = reconstruct(parts, oldEntry, items);
  const recomputed = items.filter(it => it.text != null).length;
  return rebuilt === newStr && items.length >= parts.length && recomputed <= 3 &&
    items.reduce((n, it) => n + it.len, 0) === newStr.length;
})());
ok('末尾追加（整串前缀未变）：只重算少量块且重拼正确', (() => {
  const newStr = sample + 'TAIL';
  const oldEntry = oldEntryOf(parts);
  const items = T.diffValueChunks(sample, oldEntry, newStr);
  if (!items) return false;
  const rebuilt = reconstruct(parts, oldEntry, items);
  const recomputed = items.filter(it => it.text != null).length;
  return rebuilt === newStr && recomputed <= 3 &&
    items.reduce((n, it) => n + it.len, 0) === newStr.length;
})());
ok('中间删除一段：前后块复用且重拼正确', (() => {
  const cut = sample.slice(0, 80000) + sample.slice(160000);
  const oldEntry = oldEntryOf(parts);
  const items = T.diffValueChunks(sample, oldEntry, cut);
  if (!items) return false;
  const rebuilt = reconstruct(parts, oldEntry, items);
  const recomputed = items.filter(it => it.text != null).length;
  return rebuilt === cut && recomputed <= 4 && items.length < parts.length;
})());
ok('旧清单缺少 lens 时返回 null 走全量切块', T.diffValueChunks(sample, { hashes: ['a'] }, sample + 'x') === null);
ok('lens 与旧字符串长度不符时返回 null', T.diffValueChunks(sample, { hashes: ['a'], lens: [123] }, sample + 'x') === null);

section('写前日志格式');
ok('新格式：值原样单存，元数据只存时间戳与标记（不再整串 JSON 转义）', (() => {
  const rawVal = '{"messages":[{"id":"m1","text":"你好 } ] \\"quoted\\""}]}';
  ls.clear();
  const wrote = T.writeWal('yanio.chat.v1', rawVal, 12345, false);
  const r = T.readWal('yanio.chat.v1');
  return wrote === true && r.raw === '12345:v' && r.valueRaw === rawVal &&
    r.rec && r.rec.t === 12345 && r.rec.value === rawVal && r.rec.legacy === false;
})());
ok('删除标记解析为空值并清掉值键', (() => {
  ls.clear();
  T.writeWal('yanio.chat.v1', '{"a":1}', 100, false);
  T.writeWal('yanio.chat.v1', null, 200, false);
  const r = T.readWal('yanio.chat.v1');
  return r.raw === '200:d' && r.valueRaw == null && r.rec && r.rec.t === 200 && r.rec.value === null;
})());
ok('超过阈值的值不写 WAL（普通上限与强制上限）', (() => {
  ls.clear();
  const big = 'x'.repeat(120001);
  const huge = 'x'.repeat(400001);
  return T.writeWal('yanio.chat.v1', big, 1, false) === false &&
    T.writeWal('yanio.chat.v1', huge, 1, true) === false &&
    T.writeWal('yanio.chat.v1', big, 1, true) === true;
})());
ok('旧格式 {t,v} 仍可解析', (() => {
  ls.clear();
  const metaKey = T.readWal('yanio.chat.v1').metaKey;
  const valueKey = T.readWal('yanio.chat.v1').valueKey;
  ls.setItem(metaKey, JSON.stringify({ t: 777, v: '旧值' }));
  const r = T.readWal('yanio.chat.v1');
  return r.rec && r.rec.t === 777 && r.rec.value === '旧值' && r.rec.legacy === true &&
    r.valueRaw == null && valueKey.indexOf('__yanio_walv:') === 0;
})());
ok('dropWal 只删不晚于给定时间戳的记录', (() => {
  ls.clear();
  T.writeWal('yanio.chat.v1', 'v1', 100, false);
  T.dropWal('yanio.chat.v1', 50);
  const still = T.readWal('yanio.chat.v1');
  T.dropWal('yanio.chat.v1', 100);
  const gone = T.readWal('yanio.chat.v1');
  return still.rec && still.rec.t === 100 && gone.raw == null && gone.valueRaw == null;
})());

section('非关键键 durability 分级');
ok('prefs / stk / usage 为 relaxed', T.isRelaxedKey('yanio.prefs.v1') && T.isRelaxedKey('yanio.stk.v1') && T.isRelaxedKey('yanio.usage.v1'));
ok('聊天 / 设置 / 内部元数据不是 relaxed', !T.isRelaxedKey('yanio.chat.v1') && !T.isRelaxedKey('yanio.reply.v1') && !T.isRelaxedKey('__yanio_store_meta'));

if (failed) {
  console.log('\n' + failed + ' 项失败');
  process.exit(1);
}
console.log('\n全部通过');
