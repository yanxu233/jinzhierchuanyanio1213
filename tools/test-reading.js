#!/usr/bin/env node
/* 阅读纯规则单测：node tools/test-reading.js（不依赖浏览器 / 第三方包） */
'use strict';
const R = require('../src/home/reading-rules.js');
let failed = 0;
function ok(name, cond) {
  if (cond) { console.log('  ✓ ' + name); return; }
  console.log('  ✗ ' + name);
  failed++;
}

console.log('文件名与大小');
ok('titleFromFilename 去目录与扩展名', R.titleFromFilename('C:\\books\\我的_书.txt') === '我的 书');
ok('formatLabel 大小写归一', R.formatLabel('epub') === 'EPUB' && R.formatLabel('md') === 'MD');
ok('formatSize 分级', R.formatSize(512) === '512 B' && R.formatSize(2048) === '2.0 KB' && R.formatSize(3 * 1024 * 1024) === '3.0 MB');

console.log('编码识别');
ok('UTF-8 BOM 文本', R.decodeBuffer(new Uint8Array([0xEF, 0xBB, 0xBF, 0xE4, 0xBD, 0xA0, 0xE5, 0xA5, 0xBD]).buffer) === '你好');
ok('GBK 兜底', R.decodeBuffer(new Uint8Array([0xC4, 0xE3, 0xBA, 0xC3]).buffer) === '你好');
ok('UTF-16LE BOM', R.decodeBuffer(new Uint8Array([0xFF, 0xFE, 0x60, 0x4F, 0x7D, 0x59]).buffer) === '你好');

console.log('TXT 分章');
const txt = '序言一段。\n\n第一章 起点\n第一章正文。\n\n第二章 出发\n第二章正文。\n';
const chs = R.splitChapters(txt);
ok('按章节标题切分并保留序言', chs.length === 3 && chs[0].title === '开始' && chs[1].title === '第一章 起点' && chs[2].title === '第二章 出发');
ok('章节正文不串章', chs[1].text === '第一章正文。' && chs[2].text === '第二章正文。');
const short = R.splitChapters('只有一段话，没有章节标题。');
ok('无标题短文单章', short.length === 1 && short[0].title === '正文');
const long = R.splitChapters(Array.from({ length: 500 }, (_, i) => '这是第' + i + '段比较长的正文内容。').join('\n'));
ok('无标题长文按小节切开', long.length > 1 && long.every(c => c.text.length > 0 && c.text.length <= 7000));
ok('TXT 转 HTML 转义标签', R.textToHtml('<script>alert(1)</script>').indexOf('&lt;script&gt;') >= 0 && R.textToHtml('<script>').indexOf('<script') < 0);
const todo = R.buildTxtChapters('第一章 A\n内容A\n\n第二章 B\n内容B');
ok('buildTxtChapters 返回 title + html', todo.length === 2 && todo[0].html.indexOf('<p>内容A</p>') >= 0);

console.log('Markdown');
const md = '# 标题\n\n**加粗** 和 `code`\n\n- 一\n- 二\n\n<script>x</script>\n\n[链接](https://example.com)';
const html = R.markdownToHtml(md);
ok('标题 / 加粗 / 行内代码', html.indexOf('<h1>标题</h1>') >= 0 && html.indexOf('<strong>加粗</strong>') >= 0 && html.indexOf('<code>code</code>') >= 0);
ok('列表 / 安全转义', html.indexOf('<ul>') >= 0 && html.indexOf('&lt;script&gt;x&lt;/script&gt;') >= 0);
ok('外链带 noopener', html.indexOf('target="_blank"') >= 0 && html.indexOf('rel="noopener noreferrer"') >= 0);
const mchs = R.splitMarkdownChapters('# 一\n内容一\n\n## 二\n内容二\n\n## 三\n内容三');
ok('Markdown 按标题分章', mchs.length === 3 && mchs[0].title === '一' && mchs[1].title === '二' && mchs[2].html.indexOf('内容三') >= 0);

console.log('进度');
ok('progressPct 章内与全局', Math.abs(R.progressPct(1, 4, 0.5) - 0.375) < 1e-9);
ok('progressPct 边界钳制', R.progressPct(-1, 3, -2) === 0 && R.progressPct(99, 3, 5) === 1);
ok('pageFromChapterPct 往返', R.pageFromChapterPct(R.chapterPctFromPage(2, 9), 9) === 2);
ok('单页比例归零', R.chapterPctFromPage(0, 1) === 0 && R.pageFromChapterPct(1, 1) === 0);

console.log('邀请 / 消息');
ok('邀请概率边界：同意', R.resolveInvite(0.1) === 'accepted' && R.resolveInvite(0.71) === 'accepted');
ok('邀请概率边界：婉拒', R.resolveInvite(0.72) === 'rejected' && R.resolveInvite(0.99) === 'rejected');
ok('自定义同意概率', R.resolveInvite(0.4, 0.3) === 'rejected' && R.resolveInvite(0.2, 0.3) === 'accepted');
const line = R.proactiveLine({ title: '很长很长很长很长很长很长的书名呀' }, '第一章 开始', 3, 0.3);
ok('主动消息非空且不溢长书名', !!line && line.length < 80 && line.indexOf('很长很长很长很长很长很长') < 0);
ok('回复消息非空', !!R.replyLine('好看吗？', { title: '书' }, '第一章', 0.5) && !!R.replyLine('嗯', { title: '书' }, '', 0.7));

console.log('设置归一');
const st = R.normSettings({ theme: 'bad', fontSize: 99, lineHeight: 0.2, font: 'x', width: 'x' });
ok('非法值回默认与钳制', st.theme === 'paper' && st.fontSize === 28 && st.lineHeight === 1.45 && st.fontId === '' && st.width === 'normal');
ok('自定义字体 id 保留 / 清理', R.normSettings({ fontId: 'ft_abc-1' }).fontId === 'ft_abc-1' && R.normSettings({ fontId: 'bad font!' }).fontId === '');
const sx = R.normSettings({ acceptPct: 130, activePct: -5, replyPct: 'x', msgGap: 999, syncChat: 1 });
ok('一起看设置边界与默认', sx.acceptPct === 100 && sx.activePct === 0 && sx.replyPct === 84 && sx.msgGap === 180 && sx.syncChat === false);
ok('一起看设置可保存', R.normSettings({ acceptPct: 40, activePct: 60, replyPct: 90, msgGap: 20, syncChat: true }).syncChat === true);

if (failed) {
  console.log('\n阅读规则单测失败：' + failed + ' 项');
  process.exit(1);
}
console.log('\n阅读规则单测全部通过');
