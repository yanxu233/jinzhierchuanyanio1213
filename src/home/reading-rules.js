/* yanio · 桌面第三页阅读：纯解析 / 分章 / 进度 / 邀请与消息文案
   浏览器挂在 window.ReadingCore；Node 测试用 module.exports。无 DOM、无存储依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ReadingCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const FORMAT_LABEL = { txt: 'TXT', md: 'MD', html: 'HTML', epub: 'EPUB', pdf: 'PDF' };
  const INVITE_ACCEPT_RATE = 0.72;
  const DEFAULT_SETTINGS = {
    theme: 'paper',
    fontSize: 19,
    lineHeight: 1.9,
    fontId: '',
    width: 'normal',
    acceptPct: 72,
    activePct: 55,
    replyPct: 84,
    msgGap: 38,
    syncChat: false
  };

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function formatLabel(fmt) {
    return FORMAT_LABEL[String(fmt || '').toLowerCase()] || String(fmt || 'TXT').toUpperCase();
  }

  function formatSize(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
  }

  function titleFromFilename(name) {
    let s = String(name == null ? '' : name).replace(/^.*[\\/]/, '');
    s = s.replace(/\.[A-Za-z0-9]{1,8}$/, '');
    s = s.replace(/[_\s]+/g, ' ').trim();
    return s.slice(0, 60) || '未命名';
  }

  function normText(text) {
    return String(text == null ? '' : text)
      .replace(/^\uFEFF/, '')
      .replace(/\u0000/g, '')
      .replace(/\r\n?/g, '\n');
  }

  /* TXT 常见 UTF-8 / UTF-16 / GBK。先严格 UTF-8，失败再试 GB18030。 */
  function decodeBuffer(buf) {
    let bytes = buf;
    if (buf instanceof ArrayBuffer) bytes = new Uint8Array(buf);
    else if (buf && buf.buffer instanceof ArrayBuffer && !(buf instanceof Uint8Array)) bytes = new Uint8Array(buf.buffer);
    if (!bytes || !bytes.length) return '';
    if (typeof TextDecoder === 'undefined') return '';
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      try { return new TextDecoder('utf-16le').decode(bytes.subarray(2)); } catch (e) {}
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      try { return new TextDecoder('utf-16be').decode(bytes.subarray(2)); } catch (e) {}
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) {}
    const tries = ['gb18030', 'gbk', 'big5'];
    for (let i = 0; i < tries.length; i++) {
      try { return new TextDecoder(tries[i]).decode(bytes); } catch (e) {}
    }
    try { return new TextDecoder('utf-8').decode(bytes); } catch (e) {}
    return '';
  }

  function isHeadingLine(line) {
    const s = String(line || '').trim();
    if (!s || s.length > 46) return false;
    const cn = /^第[0-9０-９零〇一二三四五六七八九十百千万两]+[章回卷节部篇集](.*)$/.exec(s);
    if (cn) {
      const rest = cn[1] || '';
      if (!rest) return true;
      if (/^[\s：:·、—\-]/.test(rest)) return true;
      /* 「第一章风起」也算标题；但「第一章正文。」这种正文句子不算 */
      if (rest.length <= 12 && !/[。！？!?，,；;.]$/.test(rest)) return true;
      return false;
    }
    if (/^Chapter\s+[0-9IVXLC]+(?:\b|[.:：])/i.test(s)) return true;
    if (/^(序章|楔子|引子|前言|后记|尾声|终章|番外)(?:\s|$|[：:·.\-—])/.test(s)) return true;
    return false;
  }

  function headingTitle(line) {
    const s = String(line || '').trim();
    return s.length > 40 ? s.slice(0, 40) + '…' : s;
  }

  /* 按段落切出不超过 max 字的小节，优先在空行 / 段尾断开。
     整本小说如果某个超长段落 / 整篇没有换行，单行长度可能上百万：以前整行直接塞进一节，
     渲染时会一次造出巨型 DOM，手机直接卡到什么都点不了。这里把超长行再按标点或硬切分成
     不超过 limit 的小段，保证任何输入下每节都有上限。 */
  function splitLongText(text, max) {
    const limit = Math.max(800, Number(max) || 6200);
    const lines = normText(text).split('\n');
    const out = [];
    let buf = [];
    let count = 0;
    function flush() {
      while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
      const body = buf.join('\n').trim();
      if (body) out.push(body);
      buf = [];
      count = 0;
    }
    function splitHugeLine(line) {
      let rest = line;
      while (rest.length > limit) {
        if (buf.length) flush();
        const min = Math.floor(limit * 0.5);
        let cut = rest.lastIndexOf('。', limit - 1);
        if (cut < min) cut = rest.lastIndexOf('！', limit - 1);
        if (cut < min) cut = rest.lastIndexOf('？', limit - 1);
        if (cut < min) cut = rest.lastIndexOf('，', limit - 1);
        if (cut < min) cut = rest.lastIndexOf(' ', limit - 1);
        if (cut < min) cut = limit - 1;
        out.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1);
      }
      return rest;
    }
    lines.forEach(function (line) {
      if (line.length > limit) {
        if (buf.length) flush();
        const rest = splitHugeLine(line);
        if (rest) { buf.push(rest); count = rest.length + 1; }
        return;
      }
      const add = line.length + 1;
      if (count > 0 && count + add > limit) flush();
      buf.push(line);
      count += add;
    });
    flush();
    return out.length ? out : [normText(text).trim()];
  }

  function splitChapters(text) {
    const src = normText(text);
    if (!src.trim()) return [{ title: '正文', text: '' }];
    const lines = src.split('\n');
    const heads = [];
    lines.forEach(function (line, i) {
      if (isHeadingLine(line)) heads.push({ i: i, title: headingTitle(line) });
    });
    if (!heads.length) {
      const parts = splitLongText(src, 6200);
      if (parts.length === 1) return [{ title: '正文', text: parts[0] }];
      return parts.map(function (t, i) { return { title: '第 ' + (i + 1) + ' 节', text: t }; });
    }
    const chunks = [];
    if (heads[0].i > 0) {
      const before = lines.slice(0, heads[0].i).join('\n').trim();
      if (before) chunks.push({ title: '开始', text: before });
    }
    heads.forEach(function (h, idx) {
      const end = idx + 1 < heads.length ? heads[idx + 1].i : lines.length;
      const body = lines.slice(h.i + 1, end).join('\n').trim();
      const title = h.title || ('第 ' + (idx + 1) + ' 章');
      if (!body) {
        chunks.push({ title: title, text: '' });
        return;
      }
      if (body.length > 7600) {
        const parts = splitLongText(body, 6200);
        parts.forEach(function (p, n) {
          chunks.push({ title: title + (n ? '（续 ' + (n + 1) + '）' : ''), text: p });
        });
      } else {
        chunks.push({ title: title, text: body });
      }
    });
    return chunks.length ? chunks : [{ title: '正文', text: src.trim() }];
  }

  function textToHtml(text) {
    const lines = normText(text).split(/\n+/);
    const out = [];
    lines.forEach(function (line) {
      const s = line.trim();
      if (s) out.push('<p>' + esc(s) + '</p>');
    });
    return out.join('') || '<p></p>';
  }

  function buildTxtChapters(text) {
    return splitChapters(text).map(function (c) {
      return { title: c.title, html: textToHtml(c.text) };
    });
  }

  function inlineMd(s) {
    const codes = [];
    let t = esc(s);
    t = t.replace(/`([^`]+)`/g, function (_, code) {
      codes.push(code);
      return '\u0001C' + (codes.length - 1) + '\u0001';
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    t = t.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    t = t.replace(/\u0001C(\d+)\u0001/g, function (_, i) {
      return '<code>' + (codes[Number(i)] || '') + '</code>';
    });
    return t;
  }

  function markdownToHtml(md) {
    const lines = normText(md).split('\n');
    const out = [];
    let i = 0;
    let para = [];
    function flushPara() {
      if (!para.length) return;
      out.push('<p>' + para.map(inlineMd).join('<br>') + '</p>');
      para = [];
    }
    while (i < lines.length) {
      const line = lines[i];
      const trim = line.trim();
      if (!trim) { flushPara(); i++; continue; }
      if (/^```/.test(trim)) {
        flushPara();
        const lang = trim.slice(3).trim();
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
        if (i < lines.length) i++;
        out.push('<pre><code' + (lang ? ' class="lang-' + esc(lang) + '"' : '') + '>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      const hm = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(trim);
      if (hm) {
        flushPara();
        const lv = Math.min(6, hm[1].length);
        out.push('<h' + lv + '>' + inlineMd(hm[2]) + '</h' + lv + '>');
        i++;
        continue;
      }
      if (/^(?:---+|\*\*\*+|___+)$/.test(trim)) {
        flushPara();
        out.push('<hr>');
        i++;
        continue;
      }
      if (/^>\s?/.test(trim)) {
        flushPara();
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          buf.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + buf.map(function (x) { return '<p>' + inlineMd(x) + '</p>'; }).join('') + '</blockquote>');
        continue;
      }
      if (/^[-*+]\s+/.test(trim)) {
        flushPara();
        const items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
          i++;
        }
        out.push('<ul>' + items.map(function (x) { return '<li>' + inlineMd(x) + '</li>'; }).join('') + '</ul>');
        continue;
      }
      if (/^\d+[.)]\s+/.test(trim)) {
        flushPara();
        const items = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
          i++;
        }
        out.push('<ol>' + items.map(function (x) { return '<li>' + inlineMd(x) + '</li>'; }).join('') + '</ol>');
        continue;
      }
      para.push(trim);
      i++;
    }
    flushPara();
    return out.join('') || '<p></p>';
  }

  function splitMarkdownChapters(md) {
    const src = normText(md);
    const lines = src.split('\n');
    const heads = [];
    lines.forEach(function (line, i) {
      const m = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line.trim());
      if (m) heads.push({ i: i, level: m[1].length, title: m[2].trim() });
    });
    if (heads.length < 2) {
      return splitChapters(src).map(function (c) {
        return { title: c.title, html: markdownToHtml(c.text) };
      });
    }
    const chunks = [];
    if (heads[0].i > 0) {
      const before = lines.slice(0, heads[0].i).join('\n').trim();
      if (before) chunks.push({ title: '开始', html: markdownToHtml(before) });
    }
    heads.forEach(function (h, idx) {
      const end = idx + 1 < heads.length ? heads[idx + 1].i : lines.length;
      let body = lines.slice(h.i + 1, end).join('\n').trim();
      const title = h.title || ('第 ' + (idx + 1) + ' 章');
      if (!body) {
        chunks.push({ title: title, html: '<p></p>' });
        return;
      }
      if (body.length > 7600) {
        const parts = splitLongText(body, 6200);
        parts.forEach(function (p, n) {
          chunks.push({ title: title + (n ? '（续 ' + (n + 1) + '）' : ''), html: markdownToHtml(p) });
        });
      } else {
        chunks.push({ title: title, html: markdownToHtml(body) });
      }
    });
    return chunks.length ? chunks : [{ title: '正文', html: markdownToHtml(src) }];
  }

  function progressPct(chapter, chapterCount, chapterPct) {
    const total = Math.max(1, Math.trunc(Number(chapterCount) || 1));
    const ch = clamp(Math.trunc(Number(chapter) || 0), 0, total - 1);
    const ratio = clamp(Number(chapterPct) || 0, 0, 1);
    return clamp((ch + ratio) / total, 0, 1);
  }

  function pageFromChapterPct(chapterPct, pageCount) {
    const count = Math.max(1, Math.trunc(Number(pageCount) || 1));
    return clamp(Math.round(clamp(Number(chapterPct) || 0, 0, 1) * (count - 1)), 0, count - 1);
  }

  function chapterPctFromPage(page, pageCount) {
    const count = Math.max(1, Math.trunc(Number(pageCount) || 1));
    if (count <= 1) return 0;
    return clamp((Math.trunc(Number(page) || 0)) / (count - 1), 0, 1);
  }

  function resolveInvite(rand, acceptRate) {
    const rate = typeof acceptRate === 'number' ? clamp(acceptRate, 0, 1) : INVITE_ACCEPT_RATE;
    const r = clamp(Number(rand), 0, 0.9999999);
    return r < rate ? 'accepted' : 'rejected';
  }

  function pick(arr, rand) {
    if (!arr || !arr.length) return '';
    const r = rand == null ? Math.random() : rand;
    const i = Math.min(arr.length - 1, Math.max(0, Math.floor(clamp(Number(r) || 0, 0, 0.9999999) * arr.length)));
    return arr[i];
  }

  function shortTitle(title) {
    const s = String(title || '这本书').trim() || '这本书';
    return s.length > 16 ? s.slice(0, 16) + '…' : s;
  }

  function proactiveLine(book, chapterTitle, pageNo, rand) {
    const title = shortTitle(book && book.title);
    const chapter = String(chapterTitle || '').trim();
    const chapterBit = chapter && chapter !== '正文' ? '「' + (chapter.length > 14 ? chapter.slice(0, 14) + '…' : chapter) + '」' : '这一章';
    const page = Math.max(1, Math.trunc(Number(pageNo) || 1));
    const lines = [
      '《' + title + '》' + chapterBit + '写得真好。',
      '你看到' + chapterBit + '了吗？',
      '刚刚那段我读了两遍，想等你一起看到这里。',
      '读到第 ' + page + ' 页了，别偷偷跳页。',
      '一起看的感觉，像在旁边坐着一样。',
      '这页先停一下吧，眼睛会累。',
      '我这边也翻到第 ' + page + ' 页了，等等我。',
      '这段让我想到你。',
      '要不要把这一句记下来？',
      '你翻页好快，等等我。',
      '《' + title + '》越读越舍不得合上。',
      '看到这里，突然想听你说说在想什么。'
    ];
    return pick(lines, rand);
  }

  function replyLine(userText, book, chapterTitle, rand) {
    const t = String(userText || '');
    const title = shortTitle(book && book.title);
    const chapter = String(chapterTitle || '').trim();
    if (/[？?]/.test(t)) {
      return pick([
        '嗯，我也刚看到这里。',
        '我读到' + (chapter ? '「' + chapter.slice(0, 12) + '」' : '这一章') + '了，你慢慢看。',
        '你觉得呢？我想听你的。',
        '好呀，那我们就把这段一起看完。',
        '应该是吧，我翻回去确认一下。'
      ], rand);
    }
    if (/(好|喜欢|好看|爱|一起|陪)/.test(t)) {
      return pick([
        '嗯，我也喜欢《' + title + '》。',
        '那就一起看，谁先困了谁说。',
        '好，我在这一页等你。',
        '被你这么一说，我也想再读一遍。'
      ], rand);
    }
    return pick([
      '嗯，我在听。',
      '好，我等你一起往下看。',
      '这句我也刚看到。',
      '你先读，我跟上。',
      '《' + title + '》里还有好多想和你一起看的地方。',
      '读到这儿刚好想和你说句话。'
    ], rand);
  }

  function normSettings(raw) {
    const x = raw && typeof raw === 'object' ? raw : {};
    const themes = ['paper', 'sepia', 'green', 'dark', 'parchment'];
    const theme = themes.indexOf(x.theme) >= 0 ? x.theme : DEFAULT_SETTINGS.theme;
    const fontSize = clamp(Math.round(Number(x.fontSize) || DEFAULT_SETTINGS.fontSize), 14, 28);
    const lineHeight = clamp(Math.round((Number(x.lineHeight) || DEFAULT_SETTINGS.lineHeight) * 100) / 100, 1.45, 2.5);
    const rawFontId = String(x.fontId || '').trim();
    const fontId = /^[A-Za-z0-9_-]{1,40}$/.test(rawFontId) ? rawFontId : '';
    const width = x.width === 'wide' ? 'wide' : 'normal';
    const pct = function (v, def) {
      const n = Number(v);
      return isFinite(n) ? Math.round(clamp(n, 0, 100)) : def;
    };
    const gapRaw = Number(x.msgGap);
    const msgGap = isFinite(gapRaw) ? Math.round(clamp(gapRaw, 8, 180)) : DEFAULT_SETTINGS.msgGap;
    return {
      theme: theme, fontSize: fontSize, lineHeight: lineHeight, fontId: fontId, width: width,
      acceptPct: pct(x.acceptPct, DEFAULT_SETTINGS.acceptPct),
      activePct: pct(x.activePct, DEFAULT_SETTINGS.activePct),
      replyPct: pct(x.replyPct, DEFAULT_SETTINGS.replyPct),
      msgGap: msgGap,
      syncChat: x.syncChat === true
    };
  }

  function hashString(s) {
    const str = String(s == null ? '' : s);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  return {
    FORMAT_LABEL: FORMAT_LABEL,
    INVITE_ACCEPT_RATE: INVITE_ACCEPT_RATE,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    clamp: clamp,
    esc: esc,
    formatLabel: formatLabel,
    formatSize: formatSize,
    titleFromFilename: titleFromFilename,
    normText: normText,
    decodeBuffer: decodeBuffer,
    isHeadingLine: isHeadingLine,
    splitChapters: splitChapters,
    splitLongText: splitLongText,
    textToHtml: textToHtml,
    buildTxtChapters: buildTxtChapters,
    markdownToHtml: markdownToHtml,
    splitMarkdownChapters: splitMarkdownChapters,
    progressPct: progressPct,
    pageFromChapterPct: pageFromChapterPct,
    chapterPctFromPage: chapterPctFromPage,
    resolveInvite: resolveInvite,
    proactiveLine: proactiveLine,
    replyLine: replyLine,
    normSettings: normSettings,
    hashString: hashString
  };
});
