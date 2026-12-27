/* yanio · 链接卡（聊天 / 短信 / 私信共用）
   文字里出现网址就认成一张原生内容卡：标题 + 站点 + 缩略块，
   点开在站内浏览器打开，不跳外站、不改存储结构（网址仍留在消息文字里）。 */
(function () {
  const Y = window.Y;
  if (!Y) return;

  /* 常见站点品牌：卡片上的名字 / 缩略字 / 主题色 */
  const BRANDS = [
    [/bilibili\.com$|b23\.tv$/i, '哔哩哔哩', 'B', '#fb7299'],
    [/youtube\.com$|youtu\.be$/i, 'YouTube', '▶', '#ff0033'],
    [/zhihu\.com$/i, '知乎', '知', '#0084ff'],
    [/weibo\.(com|cn)$/i, '微博', '微', '#e6162d'],
    [/xiaohongshu\.com$|xhslink\.com$/i, '小红书', '小', '#ff2442'],
    [/douyin\.com$|iesdouyin\.com$/i, '抖音', '抖', '#161823'],
    [/github\.com$/i, 'GitHub', 'G', '#24292f'],
    [/mp\.weixin\.qq\.com$/i, '微信公众号', '微', '#07c160'],
    [/music\.163\.com$|y\.qq\.com$/i, '音乐', '♪', '#e60026'],
    [/163\.com$/i, '网易', '网', '#d93a37'],
    [/qq\.com$|tencent\.com$/i, '腾讯', 'Q', '#12b7f5'],
    [/taobao\.com$|tmall\.com$/i, '淘宝', '淘', '#ff5000'],
    [/jd\.com$/i, '京东', '京', '#e1251b'],
    [/baidu\.com$/i, '百度', '百', '#2932e1'],
    [/sm\.cn$/i, '神马搜索', '搜', '#ff6a00'],
    [/douban\.com$/i, '豆瓣', '豆', '#2e963d'],
    [/jianshu\.com$/i, '简书', '简', '#ea6f5a'],
    [/csdn\.net$/i, 'CSDN', 'C', '#fc5531'],
    [/sspai\.com$/i, '少数派', '少', '#d71a1b'],
    [/wikipedia\.org$/i, '维基百科', 'W', '#4a4a4a']
  ];

  const TLDS = 'com|cn|net|org|io|co|me|tv|cc|xyz|top|app|dev|info|link|ly|gl|to|gg|so|sh|site|online|space|fun|cloud|pro|edu|gov|hk|tw|jp|uk|us|de|fr|kr|in|ru|ca|au|nl|es|it|br|moe|art|wiki|live|news|blog|biz|name|studio|design|page|run|world|today|life';
  const TLD_SET = new Set(TLDS.split('|'));

  /* 网址里不会出现的分隔：空白、中日韩文字与标点、引号尖括号。
     先按这些切成一段段再判域名——线性扫描，不用会回溯爆炸的长正则。 */
  const TOKEN = /[^\s\u3000-\u303f\u4e00-\u9fff\uff00-\uffef<>"'`]+/g;

  function isHost(h) {
    h = String(h || '').replace(/:\d+$/, '');
    if (!h || h.length > 253) return false;
    const parts = h.split('.');
    if (parts.length < 2) return false;
    if (!TLD_SET.has(parts[parts.length - 1].toLowerCase())) return false;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p || p.length > 63) return false;
      if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(p)) return false;
    }
    return true;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function trimUrl(u) {
    return String(u || '')
      .replace(/^[（(「『【<]+/, '')
      .replace(/[.,;:!?'"”’、。，；：！？）)\]】》〉]+$/g, '');
  }

  function normalize(raw) {
    let u = trimUrl(String(raw || '').trim());
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try {
      const o = new URL(u);
      if (!/^https?:$/.test(o.protocol)) return '';
      if (!isHost(o.hostname)) return '';
      return o.href;
    } catch (e) {
      return '';
    }
  }

  /* 一段不含空白和中文的文字里的网址：http(s):// / www. / 裸域名都认 */
  function scanToken(tok) {
    let start = 0;
    const h = tok.search(/https?:\/\//i);
    if (h >= 0) start = h;
    else {
      const w = tok.search(/www\./i);
      if (w > 0) start = w;
    }
    let cand = trimUrl(tok.slice(start));
    while (cand && /[.,;:!?'"”’、。，；：！？）)\]】》〉]$/.test(cand)) cand = cand.slice(0, -1);
    const m = cand.match(/^(?:https?:\/\/)?([^/?#]+)([/?#][\s\S]*)?$/i);
    if (!m || !isHost(m[1])) return '';
    return cand;
  }

  /* 文字里的第一个网址；邮箱、版本号、长串里的一截都不算 */
  function first(text) {
    const s = String(text == null ? '' : text);
    if (!s || s.indexOf('.') < 0) return '';
    TOKEN.lastIndex = 0;
    let m;
    while ((m = TOKEN.exec(s))) {
      const tok = m[0];
      if (tok.indexOf('.') < 0) continue;
      const url = scanToken(tok);
      if (url) return url;
    }
    return '';
  }

  /* 拆出网址和剩下的文字：只剩网址时聊天里就不画文字气泡了 */
  function split(text) {
    const s = String(text == null ? '' : text);
    const url = first(s);
    if (!url) return { url: '', text: s, rest: s.trim() };
    /* 把网址拿走，只留下标点也当成「只发了网址」 */
    const rest = s.replace(url, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s，。、；：！？.,;:!?~…·]+|[\s，。、；：！？.,;:!?~…·]+$/g, '')
      .trim();
    return { url: url, text: s, rest: rest };
  }

  function tone(host) {
    let h = 0;
    for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) >>> 0;
    return 'hsl(' + (h % 360) + ' 58% 52%)';
  }

  function brandOf(host) {
    for (let i = 0; i < BRANDS.length; i++) {
      if (BRANDS[i][0].test(host)) {
        return { name: BRANDS[i][1], mark: BRANDS[i][2], tone: BRANDS[i][3] };
      }
    }
    return null;
  }

  function cut(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  /* 路径里的英文段翻成人话：/question/123 才不会显示成「question 123」 */
  const SEG = {
    question: '问题', answer: '回答', video: '视频', videos: '视频', watch: '视频',
    note: '笔记', notes: '笔记', article: '文章', articles: '文章', status: '动态',
    repo: '仓库', user: '用户', users: '用户', playlist: '歌单', album: '相册',
    p: '帖子', post: '帖子', topic: '话题', s: '文章', explore: '发现', search: '搜索'
  };

  function kindHint(host) {
    if (/bilibili\.com$|b23\.tv$/i.test(host)) return '视频';
    if (/mp\.weixin\.qq\.com$/i.test(host)) return '文章';
    if (/zhihu\.com$/i.test(host)) return '问答';
    if (/xiaohongshu\.com$|xhslink\.com$/i.test(host)) return '笔记';
    if (/github\.com$/i.test(host)) return '仓库';
    if (/music\.163\.com$|y\.qq\.com$/i.test(host)) return '音乐';
    if (/weibo\.(com|cn)$/i.test(host)) return '微博';
    if (/baidu\.com$|sm\.cn$/i.test(host)) return '搜索';
    if (/douban\.com$/i.test(host)) return '条目';
    if (/sspai\.com$|jianshu\.com$/i.test(host)) return '文章';
    return '';
  }

  /* 网址 → 卡片文案。识别不了真实标题（不联网），从域名和路径里读 */
  function meta(raw) {
    const out = {
      url: normalize(raw) || String(raw || ''),
      host: '', site: '', mark: '', tone: '#9aa0a6',
      title: '', desc: '', kind: '网页'
    };
    let u;
    try { u = new URL(out.url); } catch (e) { return out; }
    const host = u.hostname.replace(/^www\./i, '');
    const b = brandOf(host);
    out.host = host;
    out.site = b ? b.name : host;
    out.mark = b ? b.mark : (host.charAt(0) || '?').toUpperCase();
    out.tone = b ? b.tone : tone(host);

    const q = u.searchParams.get('q') || u.searchParams.get('wd') ||
      u.searchParams.get('word') || u.searchParams.get('keyword') || '';
    const segs = u.pathname.split('/').filter(Boolean).map((s) => {
      try { return decodeURIComponent(s); } catch (e) { return s; }
    });
    const last = segs.length ? segs[segs.length - 1] : '';
    const fileExt = /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|mp4|mov|mp3|wav|png|jpe?g|gif|webp|svg)$/i;
    const clean = last.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();

    const hint = kindHint(host);
    if (q) {
      out.title = cut(q, 46);
      out.desc = '搜索 · ' + out.site;
      out.kind = '搜索';
    } else if (last && fileExt.test(last)) {
      out.title = cut(last, 46);
      out.desc = '文件 · ' + out.site;
      out.kind = '文件';
    } else if (/github\.com$/i.test(host) && segs.length >= 2) {
      const rest = segs.slice(2).join('/');
      out.title = cut(segs[0] + '/' + segs[1], 46);
      out.desc = cut(rest ? '/' + rest : out.host, 40);
      out.kind = hint || '仓库';
    } else if (last && /^\d+$/.test(clean) && segs.length > 1) {
      const prev = SEG[segs[segs.length - 2]] || hint || '页面';
      out.title = cut(out.site + ' · ' + prev + ' ' + last, 46);
      out.desc = cut('/' + segs.join('/'), 40);
      out.kind = hint || '网页';
    } else if (hint && last && /^[A-Za-z0-9_-]{1,20}$/.test(last)) {
      /* 路径末尾是一串编号 / 短 ID：标题看不清，就用「站点 · 类型」 */
      out.title = cut(out.site + ' · ' + hint, 46);
      out.desc = cut('/' + segs.join('/'), 40);
      out.kind = hint;
    } else if (clean) {
      out.title = cut(clean, 46);
      out.desc = cut(segs.length > 1 ? '/' + segs.slice(0, -1).join('/') : out.site, 40);
      out.kind = /\.(mp4|mov|m3u8)$/i.test(last) ? '视频' : '网页';
    } else {
      out.title = cut(out.site + ' · 网页', 46);
      out.desc = cut(host + (u.pathname !== '/' ? u.pathname : ''), 40);
    }
    if (!out.desc) out.desc = out.host;
    out.url = u.href;
    return out;
  }

  /* 一张卡片的 HTML；外层 any 视图都能直接用，样式各自在对应 CSS 里 */
  function html(raw, opts) {
    const m = meta(raw);
    if (!m.url) return '';
    opts = opts || {};
    if (opts.title) m.title = cut(String(opts.title), 60);
    if (opts.desc) m.desc = cut(String(opts.desc), 60);
    /* 标题里已经带了站点/类型就不再重复，页脚只留来源 */
    const label = m.kind && m.kind !== '网页' &&
      m.title.indexOf(m.site) < 0 && m.title.indexOf(m.kind) < 0
      ? m.kind + ' · ' + m.site : m.site;
    return '<a class="lcard" data-lcard="' + esc(m.url) + '" href="' + esc(m.url) +
      '" target="_blank" rel="noopener noreferrer" aria-label="打开链接：' + esc(m.title) + '">' +
      '<span class="lcard-main">' +
        '<b class="lcard-title">' + esc(m.title) + '</b>' +
        '<span class="lcard-desc">' + esc(m.desc) + '</span>' +
        '<span class="lcard-site"><i class="lcard-dot" style="--lc:' + esc(m.tone) + '"></i>' + esc(label) + '</span>' +
      '</span>' +
      '<span class="lcard-thumb" style="--lc:' + esc(m.tone) + '" aria-hidden="true"><b>' + esc(m.mark) + '</b></span>' +
    '</a>';
  }

  /* 长按菜单弹出后的一小段静默：松手不会顺手把链接打开 */
  let mutedUntil = 0;
  function mute(ms) { mutedUntil = Date.now() + (ms || 500); }

  function parentWin() {
    try { return window.parent && window.parent !== window ? window.parent : null; } catch (e) { return null; }
  }

  /* 视图可以换掉「点开去哪」：TA 的手机里就用手机自己的浏览器 */
  let opener = null;
  function setOpener(fn) { opener = typeof fn === 'function' ? fn : null; }

  /* 打开：短信 / 私信在主页里直接开站内浏览器；聊天在 iframe 里，交给外层路由 */
  function open(raw) {
    const url = normalize(raw);
    if (!url) return false;
    if (Date.now() < mutedUntil) return false;
    if (opener) {
      try { if (opener(url)) return true; } catch (e) {}
    }
    try {
      if (window.Home && typeof window.Home.openUrl === 'function') {
        window.Home.openUrl(url);
        return true;
      }
    } catch (e) {}
    const p = parentWin();
    try {
      if (p && p.YanioShell && typeof p.YanioShell.openUrl === 'function') {
        p.YanioShell.openUrl(url);
        return true;
      }
    } catch (e) {}
    try {
      if (p) { p.postMessage({ type: 'yanio:open-url', url: url }, '*'); return true; }
    } catch (e) {}
    try { window.open(url, '_blank', 'noopener'); } catch (e) {}
    return true;
  }

  /* 所有视图共用一套点击：卡片整块可点 */
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest ? e.target.closest('[data-lcard]') : null;
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    open(a.getAttribute('data-lcard') || a.getAttribute('href'));
  });

  Y.links = {
    first: first,
    split: split,
    meta: meta,
    html: html,
    open: open,
    mute: mute,
    setOpener: setOpener,
    normalize: normalize,
    esc: esc
  };
})();
