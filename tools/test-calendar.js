#!/usr/bin/env node
/* 日历纯规则单测：node tools/test-calendar.js（不依赖浏览器 / 第三方包） */
'use strict';
const C = require('../src/home/calendar.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}

console.log('日期键');
ok('pad2 补零', C.pad2(3) === '03' && C.pad2(12) === '12');
ok('keyOf 格式', C.keyOf(new Date(2026, 11, 25)) === '2026-12-25');
const d = C.parseKey('2024-02-29');
ok('parseKey 合法日期', !!d && d.getFullYear() === 2024 && d.getMonth() === 1 && d.getDate() === 29);
ok('parseKey 非法输入返回 null', C.parseKey('2024-2-9') === null && C.parseKey('bad') === null && C.parseKey('') === null);
ok('parseKey 拒绝不存在的日期', C.parseKey('2024-02-30') === null && C.parseKey('2025-02-29') === null);
ok('parseKey 往返一致', C.keyOf(C.parseKey('2026-01-05')) === '2026-01-05');
const r = C.dayRange('2026-01-05');
ok('dayRange 一天长度', r.b - r.a === C.DAY && r.d.getDate() === 5);
ok('dayRange 结束为次日本地零点', r.b === new Date(2026, 0, 6).getTime());
ok('validDay 边界', C.validDay('2000-01-01') && C.validDay('2100-12-31') && !C.validDay('1999-12-31') && !C.validDay('2101-01-01'));

console.log('月历格');
const feb24 = C.monthInfo(2024, 1);
ok('2024 年 2 月闰年 29 天 / 周四起', feb24.days === 29 && feb24.off === 3);
const feb23 = C.monthInfo(2023, 1);
ok('2023 年 2 月 28 天', feb23.days === 28 && feb23.off === 2);
const jan24 = C.monthInfo(2024, 0);
ok('2024 年 1 月周一起', jan24.days === 31 && jan24.off === 0);
const dec24 = C.monthInfo(2024, 11);
ok('2024 年 12 月周日起', dec24.days === 31 && dec24.off === 6);
ok('月份尾数自动进位', C.monthInfo(2024, 12).days === 31 && C.monthInfo(2024, 12).off === 2);
ok('网格上限不超过 6 行', jan24.off + jan24.days <= 42 && dec24.off + dec24.days <= 42);

console.log('纪念日');
ok('开始当天算 1 天', C.annivMeta('2024-01-01', new Date(2024, 0, 1)).together === 1);
ok('第 10 天距 100 天', JSON.stringify(C.annivMeta('2024-01-01', new Date(2024, 0, 10))) === JSON.stringify({ together: 10, next100: 100 }));
ok('满 100 天取整', C.annivMeta('2024-01-01', new Date(2024, 3, 9)).together === 100 && C.annivMeta('2024-01-01', new Date(2024, 3, 9)).next100 === 100);
ok('第 101 天跳 200', C.annivMeta('2024-01-01', new Date(2024, 3, 10)).together === 101 && C.annivMeta('2024-01-01', new Date(2024, 3, 10)).next100 === 200);
ok('无纪念日返回 0', JSON.stringify(C.annivMeta('', new Date())) === JSON.stringify({ together: 0, next100: 0 }));
ok('未来日期不算在一起天数', C.annivMeta('2024-01-01', new Date(2023, 11, 31)).together <= 0 && C.annivMeta('2024-01-01', new Date(2023, 11, 31)).next100 === 0);

console.log(failed ? '日历规则单测失败 ' + failed + ' 项' : '日历规则单测全部通过');
process.exit(failed ? 1 : 0);
