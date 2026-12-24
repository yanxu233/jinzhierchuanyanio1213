/* yanio · 桌面：内测公告 / 内测口令 / 版号更新
   公告参考序字卡：一张纸白公告卡铺在桌面上，关掉后顶栏留「公告」小胶囊。
   版号与更新读同源 version.json（不发第三方请求）；没有服务时静默降级。 */
(function () {
  "use strict";
  const H = window.Home;
  const $ = H.$;

  /* 发版时同时改这里和根目录 version.json 的 version / build / date；
     构建号优先读入口 meta，跟三份入口与 version.json 同源，避免这里漏改后显示旧构建 */
  const APP = { version: '0.3.35', build: '20261224b', date: '2026-12-24', name: '初雪内测' };
  try {
    const buildMeta = document.querySelector('meta[name="yanio-build"]');
    if (buildMeta && buildMeta.content) APP.build = buildMeta.content.trim();
  } catch (e) {}
  const BETA_KEY = 'yanio.beta.v1';
  const CODENAME = '56764398';
  const VERSION_URL = 'version.json';

  /* 更新记录：新的一版写在最前面，每版只写这一版真正改了什么。
     开屏公告「本次更新」取当前版那一份；「看全部版本记录」按日期分组展示全部。
     本地写一份供离线 / 弱网使用，远程 version.json 的 history 只补本地没有的版本。 */
  const CHANGELOG = [
    {
      v: "0.3.35", d: "2026-12-24", name: "阅读与指南针上线 · 挂机通话/全局字体 · 浏览器与通知/性能优化",
      items: [
        "桌面第三页新增「阅读」：支持本地导入 TXT / MD / HTML / EPUB / PDF（单本最大 50MB），书内容存本机不联网；书架可看正在读进度、封面多变体与阅读时长，也能删书",
        "阅读分页与沉浸体验：沉浸阅读隐藏外层面板栏，只留极简顶栏；点页面中间显隐工具，左右点击或滑动翻页，下拉回书架；底部可拖进度条与页边未读纸条，一起看时显示联系人头像堆叠",
        "阅读设置与主题：设置分页带实时预览，可调字号、行距、版心宽度与字体；提供纸白等四种纸张主题并新增羊皮纸主题，字体可上传 / 切换 / 删除本地 TTF、OTF、WOFF、WOFF2（支持 TTC 首款，最大 30MB），仅作用于阅读正文，回书架或关面板即卸载",
        "阅读目录 / 书签 / 笔记：目录、书签、笔记三分段管理，支持全书搜索并高亮命中；可给当前页写笔记卡片，书签与笔记可一键导出 TXT",
        "阅读一起看：可邀请联系人一起看（同意 / 拒绝），设置里可调同意率、主动消息、回复概率与间隔；可选把书里消息同步到聊天，并支持系统通知；联系人会按概率在书里发来消息",
        "桌面第三页新增「指南针」：支持真实方向传感器（含权限申请与平滑旋转），没有传感器时可手动拨盘；默认「TA 方位」页签用 8 方向指针、距离感与感知强度显示联系人的模拟方位",
        "指南针操作与设置：点「感知一下」立即刷新方位感知，「问 TA 一声」把这条感知发到聊天；可设自动换位间隔小时与到时换位概率，以及触碰彩蛋 / 方向无法判断 / 就在身边概率（按联系人保存），主卡摘要同步显示当前设置值",
        "指南针外观与磁北页签：TA 方位 / 磁北两个页签；缓存解析结果与 SVG 刻度，按钮 / 开关 / 时间线 / 繁忙态局部更新，切到磁北停自动计时；表盘重做（高亮方向、外弧、光环、头像指针），补齐联系人头像胶囊、双按钮操作、时间线竖轴与自动换位状态",
        "聊天 / 短信 / 动态私信新增装饰挂机通话：可同时挂多条，只计时与挂断，不扣话费、不占麦、不弹全屏、不写底栏通话记录；切面板、进聊天、查手机时都保持显示，刷新后自动恢复",
        "装修新增全局字体：风格页可上传 / 选择 / 移除 TTF、OTF、WOFF、WOFF2 字体，应用到桌面、面板、聊天与手机界面，也覆盖大富翁界面；阅读器完全隔离，不混用全局字体",
        "大富翁体验升级：破产前可卖地筹钱；棋子逐格移动并给落地提示；点任意地块可看租金，回合内可升级或变卖",
        "大富翁二轮：新增快速模式与点击跳过动画；结算后可发到聊天，并支持自动发聊天；模拟对局调整数值平衡（初始 3000 / 过路 500 / 租金 ×6 / 升级 60%）",
        "浏览器优化：新增返回栈与关面板续看、分享后触发回复、键盘避让与加载失败兜底；B 站视频补上封面、UP 与简介；搜索支持单条删除；新增最近浏览与稍后再看",
        "浏览器一起看与分享：一起看可选发送渠道；分享支持配图与长备注",
        "通知与保活：多联系人通知点击 / 已读 / 清理都带联系人 id 并按联系人分桶计数，Service Worker 按联系人写已读；页面 Notification 兜底与聊天系统通知深链同样透传联系人 id；手机首次开启保活自动选自动模式并记住手动选择",
        "存储优化（二轮）：旧内联图片 / 语音自动迁入媒体库（写状态键 + 素材库），降低旧迁移与压缩门槛；启动后台自动分批压缩大图，超过 3MB 的 GIF 自动转静态图并提示",
        "备份与存储页：ZIP / JSON 备份包含阅读书库、阅读字体与全局字体并可还原；存储页显示各库占用，可单独清除阅读书库与全局字体",
        "性能优化（启动与首屏）：隐藏的预热聊天 / 手机 iframe 暂停 CSS 动画；触屏去掉实时毛玻璃；启动排版收敛；启动公告改为开屏层淡出后再铺开；先预热聊天就绪再启动手机；静态页去掉常驻动画",
        "性能优化（动态与面板）：动态首屏分片渲染并加 content-visibility；长面板卡片加 content-visibility；动态显示更多追加渲染；评论 / 撤回只重绘单帖；发帖弹层独立挂载；查岗开关原地更新；触碰页定时补算无变更不再整页重绘、记录分页",
        "性能优化（缓存与后台）：收藏聚合与统计按存储版本缓存、跳过非收藏项；动态社交事件合并刷新；心跳模型复用；预热聊天收藏 / 状态定时器暂停；素材字卡池与文档缓存；聊天后台同步不再逐条扫 DOM",
        "查手机联系人桌面：电量与信号每次打开手机或切换联系人都随机重掷，桌面状态栏同步显示信号格数",
        "恢复通讯录充话费入口：联系人列表话费卡片与联系人详情话费行重新可用（之前误随通话页余额一起删掉）"
      ]
    },
    {
      v: "0.3.34", d: "2026-12-24", name: "大富翁、分享转发升级与键盘/多联系人修复",
      items: [
        "桌面第三页新增大富翁：开房间可多选拉入通讯录联系人（同意 / 拒绝 / 可再邀或随机路人补位），最多 4 人同桌",
        "大富翁棋盘与规则：20 格 6×6 外圈棋盘、10 块五组颜色地产 + 2 座车站；掷骰买地 / 升级 / 收租（集齐同组 ×1.5）、所得税、免费停车、机会 / 命运、巡警入狱暂停一回合、破产转移地产",
        "大富翁联系人行动：联系人的买地 / 升级 / 抽卡全部只用随机数，不做策略判断",
        "大富翁记录与续局：带音效开关、战绩与最近 20 局、复制战报、多标签互斥锁，退出重进续房续局",
        "浏览器分享升级：分享面板可选发到聊天 / 短信 / 动态私信并挑联系人，标题也可修改；观看历史、B站视频页与 TA 的浏览器搜索记录都有分享入口",
        "一起看转发升级：长按 / 多选转发先选联系人与渠道，不再只落默认会话",
        "旧浏览器兼容：补上旧 Safari / 旧 WebView 没有 requestSubmit 时的兼容提交，聊天、短信回车发送不再没反应",
        "修复 iOS 主屏 PWA 打开键盘时页面上拉抽搐：点任意输入框，页面会先被往上拉一下再弹回，顶栏也跟着跳；现在键盘弹起与收起时页面与顶栏不再跳动",
        "修复桌面小组件输入栏看不见并闪屏：改为每帧现读当前可视区与布局高度，只补浏览器还没让出的那一截，浏览器已自己让位的不再重复扣减",
        "键盘让位首帧处理：键盘首帧的假高度先确认再写入，手机端首帧顶对齐，键盘动画期的顶部跳动不再影响布局，不按机型单独打补丁",
        "聊天、查手机与桌面小组件里的输入栏都跟着键盘平稳移动，转屏与收起后自动回正；信息诊断能区分「浏览器自让位 / JS 补位」，并新增键盘让位单测",
        "多联系人串人修缮（聊天与顶栏）：聊天切人先切当前联系人再落聊天档案，顶栏名片不再停在上一位",
        "多联系人串人修缮（入口与截图）：动态 @ / 私信头像 / 发私信 / 通话回拨 / 查岗记录按联系人 id 解析，截图按所属联系人取身份与外观",
        "多联系人串人修缮（视角与删除）：联系人手机视角只显示这位联系人的动态；删联系人同时清掉斗地主好感、桌面头像与每日留言引用，避免残留图片继续占空间",
        "存储瘦身：小图内联阈值从约 12KB 降到约 1.5KB，其余统一进媒体库按内容哈希去重，异步 put 也先压图 / 栅格化 / 降采样再落盘",
        "数据页存储占用：新增离线缓存 / 旧版聊天库 / 写入保护日志 / 会话临时数据占用，存储瘦身顺带清理 Service Worker 旧版离线缓存",
        "MiniMax 语音缓存：超限优先淘汰未播放（未播最多 20 条 / 7 天过期），并可单独「清除未播放语音」",
        "性能与体验修复（启动）：隐藏的预热聊天 / 手机 iframe 暂停 CSS 动画，触屏去掉实时毛玻璃，第二页向日葵动画移出 SVG 并只在本页播放，今日留言字卡池与查岗配置按原始串缓存、启动绘制延到下一帧",
        "性能与体验修复（页签与列表）：触碰页定时补算无变更不再整页重绘、记录分页、静态页去常驻动画",
        "性能与体验修复（动态与图片上传）：动态页懒加载截图、媒体引用原地补图、身份未变不整页重画；iPhone 上传语音字卡按扩展名补正 MIME、Blob 直存媒体库、批量落盘并给出明确失败提示，图片上传（卡片 / 问心 / 相机贴纸）同样按扩展名认图"
      ]
    }
  ];

  function findEntry(v) {
    for (let i = 0; i < CHANGELOG.length; i++) {
      if (CHANGELOG[i].v === v) return CHANGELOG[i];
    }
    return null;
  }
  const CURRENT_ENTRY = findEntry(APP.version) || CHANGELOG[0];
  /* 「本次更新」封面日：分类标签与列表覆盖当天发出的全部版本，同天多版按版本分组 */
  const NOTICE_DAY = (CURRENT_ENTRY && CURRENT_ENTRY.d) || APP.date;
  function dayEntries() {
    const list = CHANGELOG.filter(function (e) { return e && e.d === NOTICE_DAY && (e.items || []).length; });
    if (!list.length && CURRENT_ENTRY) list.push(CURRENT_ENTRY);
    return list;
  }
  function dayItems() {
    const out = [];
    dayEntries().forEach(function (e) {
      (e.items || []).forEach(function (t) {
        out.push({ t: t, cat: itemCat(t), v: e.v, name: e.name || '' });
      });
    });
    return out;
  }
  const UPDATE_ITEMS = dayItems();

  let beta = readBeta();
  let latest = null;
  let hasUpdate = false;
  let checking = false;
  let checked = false;
  let updating = false;

  function readBeta() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(BETA_KEY)); } catch (e) { o = null; }
    /* iOS 关掉 Cookie / 本地存储写满时，localStorage 会抛错或写不进去，于是「输了口令
       → 刷新又弹门口令」，用户以为网站坏了。sessionStorage 是同一份数据的备用通道：
       至少一次会话内不再反复问同一个口令。 */
    if (!o || typeof o !== 'object') {
      try { o = JSON.parse(sessionStorage.getItem(BETA_KEY)); } catch (e) { o = null; }
    }
    if (!o || typeof o !== 'object') o = {};
    return {
      unlocked: !!o.unlocked,
      seenVersion: typeof o.seenVersion === 'string' ? o.seenVersion : '',
      at: +o.at || 0,
      seenAt: +o.seenAt || 0
    };
  }
  function saveBeta() {
    const raw = JSON.stringify(beta);
    try { localStorage.setItem(BETA_KEY, raw); } catch (e) {}
    /* 写不进 localStorage 时别装没事：镜像一份到 sessionStorage，刷新后口令门读得到 */
    try { sessionStorage.setItem(BETA_KEY, raw); } catch (e) {}
  }

  /* ---------------- 版号比较 ---------------- */
  function verParts(v) {
    return String(v || '').replace(/^v/i, '').split(/[.\-+_]/).slice(0, 3)
      .map(function (n) { return parseInt(n, 10) || 0; });
  }
  function isNewer(a, b) {
    const A = verParts(a), B = verParts(b);
    for (let i = 0; i < 3; i++) {
      if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0);
    }
    return false;
  }

  /* ---------------- 顶栏小胶囊 ---------------- */
  const pill = $('#home-notice');
  const pillLabel = $('#hn-label');
  const pillVer = $('#hn-ver');

  function paintPill() {
    if (!pill) return;
    const hot = hasUpdate && latest;
    pill.classList.toggle('has-update', !!hot);
    if (pillLabel) pillLabel.textContent = hot ? '新版' : '内测公告';
    if (pillVer) pillVer.textContent = 'v' + ((hot && latest.version) || APP.version);
    pill.setAttribute('aria-label', hot
      ? '发现新版本 v' + latest.version + '，点击拉取更新'
      : '查看内测公告');
    pill.title = hot ? '发现新版本 v' + latest.version : '内测公告 · v' + APP.version;
  }

  /* ---------------- 公告卡 ---------------- */
  let layer = null;
  let versionLayer = null;
  let stateEl = null;
  let notesEl = null;
  let upListEl = null;
  let upFoldEl = null;
  const UP_PREVIEW = 4;
  const NOTICE_UI_KEY = 'yanio.notice.ui';
  const CAT_CONFIG = [
    { id: 'all', label: '全部' },
    { id: 'new', label: '新增' },
    { id: 'improve', label: '优化' },
    { id: 'fix', label: '修复' }
  ];
  function readNoticeUi() {
    try {
      const o = JSON.parse(localStorage.getItem(NOTICE_UI_KEY) || 'null');
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  const noticeUiPrefs = readNoticeUi();
  let upOpen = !!noticeUiPrefs.upOpen;
  let upCat = (noticeUiPrefs.upCat === 'new' || noticeUiPrefs.upCat === 'improve' || noticeUiPrefs.upCat === 'fix') ? noticeUiPrefs.upCat : 'all';
  const accState = (noticeUiPrefs.acc && typeof noticeUiPrefs.acc === 'object') ? Object.assign({}, noticeUiPrefs.acc) : {};
  function saveNoticeUi() {
    try {
      localStorage.setItem(NOTICE_UI_KEY, JSON.stringify({ upOpen: upOpen, upCat: upCat, acc: accState }));
    } catch (e) {}
  }
  function itemCat(text) {
    const t = String(text || '').trim();
    const head = t.split(/[：:]/)[0];
    if (t.indexOf('公告') === 0) return 'improve';
    if (head.indexOf('新增') >= 0) return 'new';
    if (/^(修|顺修|修好|修复)/.test(t)) return 'fix';
    if (/修复|修好|顺修/.test(head)) return 'fix';
    if (/修复|修好|顺修/.test(t)) return 'fix';
    if (t.indexOf('新增') >= 0) return 'new';
    if (/问心|雪迹|触碰|心跳|健康/.test(head)) return 'new';
    return 'improve';
  }
  function catCounts() {
    const out = { all: UPDATE_ITEMS.length, new: 0, improve: 0, fix: 0 };
    UPDATE_ITEMS.forEach(function (x) { out[x.cat]++; });
    return out;
  }
  function catLabel(id) {
    for (let i = 0; i < CAT_CONFIG.length; i++) if (CAT_CONFIG[i].id === id) return CAT_CONFIG[i].label;
    return '';
  }
  let applyBtn = null;
  let checkBtn = null;
  let forceBtn = null;
  let bodyEl = null;
  let cueEl = null;
  /* 只在全站第一次读公告时强制下滑到底才能关（beta.seenAt 还没写过）；
     关闭时 markSeen 写入 seenAt，之后无论刷版号新弹多少次都不再锁。 */
  let needRead = false;

  /* 公告比一屏长时，底部出现一枚小箭头；滚到底自动收起 */
  function paintCue() {
    if (!layer || !bodyEl) return;
    const card = layer.querySelector('.notice-card');
    if (!card) return;
    const more = bodyEl.scrollHeight - bodyEl.clientHeight > 8;
    const end = !more || bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 6;
    card.classList.toggle('scrollable', more);
    card.classList.toggle('scroll-end', end);
  }

  /* 不再要求滑到底：首次只把底部按钮写成「我已阅读并知晓」，点一下即确认 */
  function paintLock() {
    if (!layer) return;
    const card = layer.querySelector('.notice-card');
    if (card) card.classList.remove('locked');
    const enter = layer.querySelector('[data-nt-enter]');
    if (enter) {
      enter.disabled = false;
      enter.textContent = needRead ? '我已阅读并知晓' : '关闭公告';
    }
    const x = layer.querySelector('.notice-x');
    if (x) x.disabled = false;
    const tip = layer.querySelector('[data-nt-locktip]');
    if (tip) tip.hidden = true;
  }

  /* 当前版所在那一天的改动总数（一处 = 更新记录里一条 items），与历史面板抬头同一口径 */
  function daySummaryText(d) {
    if (!d) return '';
    let nItem = 0, nVer = 0;
    CHANGELOG.forEach(function (e) {
      if (e.d !== d) return;
      const n = (e.items || []).length;
      if (!n) return;
      nVer++;
      nItem += n;
    });
    if (!nItem) return '';
    const md = String(d).replace(/^\d{4}-/, '').replace('-', '.');
    return md + ' 当天共 ' + (nVer > 1 ? nVer + ' 版 · ' : '') + nItem + ' 处改动';
  }

  function currentBrief() {
    if (!CURRENT_ENTRY) return '';
    const n = (CURRENT_ENTRY.items || []).length;
    return (CURRENT_ENTRY.name ? CURRENT_ENTRY.name + ' · ' : '') + n + ' 处';
  }

  function noticeHtml() {
    return '' +
      '<article class="notice-card" role="dialog" aria-modal="true" aria-labelledby="nt-title">' +
        '<button class="notice-x" type="button" data-nt-close aria-label="关闭公告">' +
          '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
        '<header class="notice-head">' +
          '<span class="notice-kicker">YANIO · 内测公告</span>' +
          '<h2 class="notice-title" id="nt-title">yanio 开始内测了</h2>' +
          '<p class="notice-sub">1213 开搓 · 1214 开始内测</p>' +
          '<div class="notice-author">' +
            '<span>作者 · 小红书 @言序（1842523578）</span>' +
            '<small>字卡传讯网站本质只是工具，建议根据个人习惯调整概率和适应使用。</small>' +
          '</div>' +
          '<div class="notice-chips">' +
            '<span class="notice-chip">版号<b>v' + APP.version + '</b></span>' +
            '<span class="notice-chip">' + APP.date.replace(/-/g, '.') + '</span>' +
            '<button class="notice-jump" type="button" data-nt-jump>版本与更新 ›</button>' +
          '</div>' +
        '</header>' +
        '<div class="notice-body">' +
          '<section class="notice-sec notice-whatsnew">' +
            '<h3><span>01</span>本次更新</h3>' +
            '<div class="notice-upcard">' +
              '<div class="notice-uptop">' +
                '<b>v' + APP.version + '</b>' +
                '<span>' + APP.date.replace(/-/g, '.') + ' · ' + APP.name + '</span>' +
              '</div>' +
              (CURRENT_ENTRY && CURRENT_ENTRY.name ? '<p class="notice-upname">' + H.esc(CURRENT_ENTRY.name) + '</p>' : '') +
              '<div class="notice-cats" role="group" aria-label="更新分类">' +
                CAT_CONFIG.map(function (c) {
                  return '<button type="button" class="notice-cat' + (upCat === c.id ? ' on' : '') + '" data-nt-cat="' + c.id + '" aria-pressed="' + (upCat === c.id ? 'true' : 'false') + '">' +
                    c.label + '<i>' + catCounts()[c.id] + '</i></button>';
                }).join('') +
              '</div>' +
              '<ul class="notice-uplist" data-nt-uplist></ul>' +
              '<button class="notice-upfold" type="button" data-nt-upfold aria-expanded="false"></button>' +
              '<p class="notice-upsum">' + H.esc(daySummaryText(APP.date)) + '</p>' +
              '<button class="notice-upmore" type="button" data-nt-history>' +
                '<span>看全部版本记录</span>' +
                '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5 11 9l-4.5 4.5"/></svg>' +
              '</button>' +
            '</div>' +
          '</section>' +
          '<section class="notice-sec notice-acc" data-nt-acc="intro">' +
            '<button class="notice-acc-hd" type="button" data-nt-acc-toggle aria-expanded="false">' +
              '<span class="notice-acc-no">02</span><span class="notice-acc-t">本次内测</span>' +
              '<svg class="notice-acc-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>' +
            '</button>' +
            '<div class="notice-acc-bd">' +
              '<p>UI 仿手机，动态仿黑 X，短信仿 iMessage。桌面、聊天、查手机三套视图已经打通，其余功能边用边修。</p>' +
              '<p class="notice-muted">内测期间功能与版号会频繁变化，重要记录请自己留一份备份。</p>' +
            '</div>' +
          '</section>' +
          '<section class="notice-sec notice-acc" data-nt-acc="rules">' +
            '<button class="notice-acc-hd" type="button" data-nt-acc-toggle aria-expanded="false">' +
              '<span class="notice-acc-no">03</span><span class="notice-acc-t">使用须知</span>' +
              '<svg class="notice-acc-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>' +
            '</button>' +
            '<div class="notice-acc-bd">' +
              '<p class="notice-strong">禁止任何许愿功能。</p>' +
              '<p class="notice-strong">禁止二传链接。</p>' +
              '<p class="notice-strong">禁止二传内测密码。</p>' +
            '</div>' +
          '</section>' +
          '<section class="notice-sec notice-acc" data-nt-acc="minor">' +
            '<button class="notice-acc-hd" type="button" data-nt-acc-toggle aria-expanded="false">' +
              '<span class="notice-acc-no">04</span><span class="notice-acc-t">未成年人使用的责任</span>' +
              '<svg class="notice-acc-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>' +
            '</button>' +
            '<div class="notice-acc-bd">' +
              '<p class="notice-strong">未满 18 周岁，禁止使用本站。</p>' +
              '<p>本站禁止未满 18 周岁的未成年人使用；未成年人违规使用的，相关责任由其本人及监护人承担。</p>' +
            '</div>' +
          '</section>' +
          '<section class="notice-sec notice-acc" data-nt-acc="thanks">' +
            '<button class="notice-acc-hd" type="button" data-nt-acc-toggle aria-expanded="false">' +
              '<span class="notice-acc-no">05</span><span class="notice-acc-t">灵感借鉴</span>' +
              '<svg class="notice-acc-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>' +
            '</button>' +
            '<div class="notice-acc-bd">' +
              '<p class="notice-strong">yanio字卡网站 灵感借鉴：</p>' +
              '<p>随机回复机制、基础交互逻辑与框架思路参考 milk 字卡（@milk 2777299956），具体内容、文案及功能实现均为自行设计。</p>' +
              '<p>「问心」功能的单选/多选题选答案机制，借鉴了 @FelixFelicis（9416318007）的「帮我决定」「多人决定」的交互形式。</p>' +
              '<p>「雪迹」功能中的联系人随机涂鸦机制，借鉴了 @FelixFelicis（9416318007）的「涂鸦」的交互形式。</p>' +
              '<p>「字卡库」的公用字卡＋专享字卡模式，借鉴自小红书 @默玉（8012400317）。</p>' +
              '<p>除上述标注外，网站内其余内容均为我原创（我自己想的，本项目自行实现）。</p>' +
              '<p>感谢以上老师们分享的字卡网站，都是非常伟大的老师。</p>' +
            '</div>' +
          '</section>' +
          '<section class="notice-sec notice-acc" data-nt-acc="ideas">' +
            '<button class="notice-acc-hd" type="button" data-nt-acc-toggle aria-expanded="false">' +
              '<span class="notice-acc-no">06</span><span class="notice-acc-t">网络已有想法</span>' +
              '<svg class="notice-acc-v" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>' +
            '</button>' +
            '<div class="notice-acc-bd">' +
              '<p>以下功能源于网络上已有的类似想法，但设计均由我独立完成：</p>' +
              '<p>换头像，灵感来自看到网络上有人提议小手机想要 chat 自己换头像。</p>' +
              '<p>本网站不是小手机，二次玄梦梦女网站字卡传讯。</p>' +
            '</div>' +
          '</section>' +
        '</div>' +
        '<div class="notice-cue" data-nt-cue aria-hidden="true">' +
          '<svg viewBox="0 0 24 24"><path d="M6 10l6 6 6-6"/></svg>' +
        '</div>' +
        '<footer class="notice-foot">' +
          '<p class="notice-locktip" data-nt-locktip hidden>请下滑阅读全文，读完即可关闭</p>' +
          '<button class="notice-enter" type="button" data-nt-enter>开始内测</button>' +
        '</footer>' +
      '</article>';
  }

  function ensureLayer() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'notice-layer';
    layer.id = 'notice-layer';
    layer.hidden = true;
    layer.innerHTML = noticeHtml();
    document.getElementById('home').appendChild(layer);

    bodyEl = layer.querySelector('.notice-body');
    cueEl = layer.querySelector('[data-nt-cue]');
    upListEl = layer.querySelector('[data-nt-uplist]');
    upFoldEl = layer.querySelector('[data-nt-upfold]');
    if (bodyEl) bodyEl.addEventListener('scroll', paintCue, { passive: true });
    window.addEventListener('resize', paintCue);
    renderAccState();
    renderUpList();

    layer.addEventListener('click', function (e) {
      if (e.target === layer) { closeNotice(); return; }
      if (e.target.closest('[data-nt-close]') || e.target.closest('[data-nt-enter]')) { closeNotice(); return; }
      if (e.target.closest('[data-nt-history]')) { openHistory(); return; }
      const catBtn = e.target.closest('[data-nt-cat]');
      if (catBtn) {
        const nextCat = catBtn.getAttribute('data-nt-cat');
        if (nextCat && nextCat !== upCat) {
          upCat = nextCat;
          saveNoticeUi();
          renderUpList();
        }
        return;
      }
      const accBtn = e.target.closest('[data-nt-acc-toggle]');
      if (accBtn) {
        const sec = accBtn.closest('[data-nt-acc]');
        const key = sec && sec.getAttribute('data-nt-acc');
        if (key) {
          accState[key] = !accState[key];
          saveNoticeUi();
          renderAccState();
          requestAnimationFrame(paintCue);
        }
        return;
      }
      const fold = e.target.closest('[data-nt-upfold]');
      if (fold) {
        if (!upListEl) return;
        upOpen = !upOpen;
        saveNoticeUi();
        renderUpList();
        return;
      }
      if (e.target.closest('[data-nt-jump]')) { openVersion(); return; }
    });

    paintNotes([], false);
    paintUpdateState();
  }

  /* 远程拉到的「新版本内容」只在确实发现新版时才列出来；
     当前这一版的更新在上面「本次更新」里，本地直接可见 */
  let notesState = { list: [], show: false };
  function paintNotes(list, show) {
    notesState = { list: (list || []).slice(), show: !!show };
    if (!notesEl) return;
    const arr = (show && list && list.length) ? list : [];
    notesEl.hidden = !arr.length;
    notesEl.innerHTML = arr.map(function (n) {
      return '<li>' + H.esc(n) + '</li>';
    }).join('');
    requestAnimationFrame(paintCue);
  }

  function paintUpdateState() {
    /* 公告还没生成时也要能刷新顶栏胶囊（开屏自动检查走的就是这条路） */
    paintPill();
    if (!stateEl) return;
    let text = '尚未检查';
    if (updating) text = '正在更新…';
    else if (checking) text = '正在拉取…';
    else if (hasUpdate && latest) text = '发现新版本 v' + latest.version;
    else if (checked) text = '已是最新版本';
    stateEl.textContent = text;
    stateEl.classList.toggle('hot', !!hasUpdate);
    if (applyBtn) {
      applyBtn.hidden = !hasUpdate;
      applyBtn.disabled = updating;
      applyBtn.textContent = updating ? '更新中…' : '立即更新';
    }
    if (checkBtn) {
      checkBtn.disabled = checking || updating;
      checkBtn.textContent = checking ? '拉取中…' : '检查更新';
    }
    paintForce();
  }

  function renderAccState() {
    if (!layer) return;
    layer.querySelectorAll('[data-nt-acc]').forEach(function (sec) {
      const key = sec.getAttribute('data-nt-acc');
      const open = !!accState[key];
      sec.classList.toggle('is-open', open);
      const btn = sec.querySelector('[data-nt-acc-toggle]');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  function renderUpList() {
    if (!layer || !upListEl) return;
    const counts = catCounts();
    layer.querySelectorAll('[data-nt-cat]').forEach(function (b) {
      const k = b.getAttribute('data-nt-cat');
      b.classList.toggle('on', k === upCat);
      b.setAttribute('aria-pressed', k === upCat ? 'true' : 'false');
      const i = b.querySelector('i');
      if (i) i.textContent = String(counts[k] || 0);
    });
    let list = UPDATE_ITEMS.slice();
    if (upCat !== 'all') list = list.filter(function (x) { return x.cat === upCat; });
    const shown = upOpen ? list : list.slice(0, UP_PREVIEW);
    let html = '', curV = '';
    const vers = [];
    shown.forEach(function (x) { if (vers.indexOf(x.v) < 0) vers.push(x.v); });
    const multiVer = vers.length > 1;
    shown.forEach(function (x) {
      if (x.v !== curV) {
        curV = x.v;
        if (multiVer) {
          html += '<li class="nt-up-ver"><b>v' + H.esc(x.v) + '</b>' +
            (x.name ? '<span>' + H.esc(x.name) + '</span>' : '') + '</li>';
        }
      }
      html += '<li data-cat="' + x.cat + '">' + H.esc(x.t) + '</li>';
    });
    upListEl.innerHTML = html;
    upListEl.classList.toggle('is-open', upOpen);
    if (upFoldEl) {
      if (list.length <= UP_PREVIEW) {
        upFoldEl.hidden = true;
      } else {
        upFoldEl.hidden = false;
        upFoldEl.textContent = upOpen
          ? '收起，只看前 ' + UP_PREVIEW + ' 条'
          : '展开当天' + (upCat === 'all' ? '' : catLabel(upCat)) + '全部 ' + list.length + ' 条';
        upFoldEl.setAttribute('aria-expanded', upOpen ? 'true' : 'false');
      }
    }
    requestAnimationFrame(paintCue);
  }

  function markSeen() {
    beta.seenVersion = APP.version;
    beta.seenAt = Date.now();
    saveBeta();
  }

  function openNotice() {
    ensureLayer();
    layer.hidden = false;
    /* 首次进入只把按钮写成「我已阅读并知晓」，不再强制滑到底；之后记住用户上次的展开状态 */
    needRead = !beta.seenAt;
    if (bodyEl) bodyEl.scrollTop = 0;
    renderAccState();
    renderUpList();
    paintUpdateState();
    paintLock();
    paintNotes(latest && hasUpdate ? latest.notes : [], !!(latest && hasUpdate));
    requestAnimationFrame(paintCue);
    if (!checked && !checking) check(false);
    /* 有新版本时把独立的「版本与更新」面板直接铺上去，提醒和更新按钮都在眼前 */
    if (hasUpdate && !needRead) {
      requestAnimationFrame(function () {
        if (layer && !layer.hidden && (!versionLayer || versionLayer.hidden)) openVersion();
      });
    }
  }

  function closeNotice() {
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    markSeen();
  }

  /* ---------------- 版本与更新（独立面板，与公告分开设计） ---------------- */
  function versionHtml() {
    return '<article class="nv-card" role="dialog" aria-modal="true" aria-labelledby="nv-title">' +
      '<button class="notice-x" type="button" data-nv-close aria-label="关闭版本与更新">' +
        '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>' +
      '<header class="nv-head">' +
        '<span class="nv-kicker">YANIO · 版本与更新</span>' +
        '<div class="nv-title-row">' +
          '<h2 class="nv-title" id="nv-title">v' + H.esc(APP.version) + '</h2>' +
          '<span class="nv-tag">' + H.esc(APP.name) + '</span>' +
        '</div>' +
        '<p class="nv-meta">构建 ' + H.esc(APP.build) + ' · ' + H.esc(APP.date.replace(/-/g, '.')) + '</p>' +
      '</header>' +
      '<div class="nv-body">' +
        '<div class="nv-rows">' +
          '<div class="nv-row"><span>当前版号</span><b>v' + H.esc(APP.version) + ' · ' + H.esc(APP.name) + '</b></div>' +
          '<div class="nv-row"><span>构建</span><b>' + H.esc(APP.build) + '</b></div>' +
          '<div class="nv-row"><span>本版更新</span><b>' + H.esc(currentBrief()) + '</b></div>' +
          '<div class="nv-row"><span>更新状态</span><b data-nv-state>尚未检查</b></div>' +
        '</div>' +
        '<ul class="nv-notes" data-nv-notes hidden></ul>' +
        '<button class="nv-histlink" type="button" data-nv-history>' +
          '<span>查看全部版本记录</span>' +
          '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5 11 9l-4.5 4.5"/></svg>' +
        '</button>' +
        '<div class="nv-acts">' +
          '<button class="notice-btn ghost" type="button" data-nv-check>检查更新</button>' +
          '<button class="notice-btn ghost" type="button" data-nv-force>强制拉取</button>' +
          '<button class="notice-btn solid" type="button" data-nv-apply hidden>立即更新</button>' +
        '</div>' +
        '<p class="nv-hint">网络不稳、或页面看着还像旧的：点「强制拉取」，忽略缓存重新下载最新版。</p>' +
      '</div>' +
    '</article>';
  }

  function ensureVersionLayer() {
    if (versionLayer) return;
    versionLayer = document.createElement('div');
    versionLayer.className = 'nv-layer';
    versionLayer.id = 'notice-version-layer';
    versionLayer.hidden = true;
    versionLayer.innerHTML = versionHtml();
    document.getElementById('home').appendChild(versionLayer);

    stateEl = versionLayer.querySelector('[data-nv-state]');
    notesEl = versionLayer.querySelector('[data-nv-notes]');
    applyBtn = versionLayer.querySelector('[data-nv-apply]');
    checkBtn = versionLayer.querySelector('[data-nv-check]');
    forceBtn = versionLayer.querySelector('[data-nv-force]');

    versionLayer.addEventListener('click', function (e) {
      if (e.target === versionLayer) { closeVersion(); return; }
      if (e.target.closest('[data-nv-close]')) { closeVersion(); return; }
      if (e.target.closest('[data-nv-history]')) { openHistory(); return; }
      if (e.target.closest('[data-nv-check]')) { check(false); return; }
      if (e.target.closest('[data-nv-force]')) { forcePull(); return; }
      if (e.target.closest('[data-nv-apply]')) { applyUpdate(); return; }
    });

    paintNotes(notesState.list, notesState.show);
    paintUpdateState();
  }

  function openVersion() {
    ensureVersionLayer();
    versionLayer.hidden = false;
    const body = versionLayer.querySelector('.nv-body');
    if (body) body.scrollTop = 0;
    paintUpdateState();
    paintNotes(notesState.list, notesState.show);
  }

  function closeVersion() {
    if (versionLayer) versionLayer.hidden = true;
  }

  /* ---------------- 全部版本记录（按天分组，同天多版收在同一天下面） ---------------- */
  let histLayer = null;

  /* 历史版本按需加载：notice.js 只带当前版（及同一天的多版），
     更早的记录放在 notice-history.js，点开「看全部版本记录」时才请求。 */
  let histLoading = false, histReady = false, histWaiters = [];
  function ensureHistoryLoaded(cb) {
    if (histReady) { if (cb) { try { cb(); } catch (e) {} } return; }
    if (cb) histWaiters.push(cb);
    if (histLoading) return;
    histLoading = true;
    const finish = function () {
      histReady = true;
      histLoading = false;
      const list = histWaiters;
      histWaiters = [];
      list.forEach(function (fn) { try { fn(); } catch (e) {} });
    };
    try {
      const sc = document.createElement('script');
      sc.src = 'src/home/notice-history.js?v=' + encodeURIComponent(APP.build || APP.version);
      sc.async = true;
      sc.onload = finish;
      sc.onerror = finish;
      (document.head || document.documentElement).appendChild(sc);
    } catch (e) { finish(); }
  }
  function allHistoryEntries() {
    const out = [];
    function add(e) {
      if (!e || !e.v) return;
      const v = String(e.v);
      if (out.some(function (x) { return x.v === v; })) return;
      const items = Array.isArray(e.items) ? e.items : (Array.isArray(e.notes) ? e.notes : []);
      if (!items.length) return;
      out.push({
        v: v,
        d: e.d || e.date || '',
        name: e.name || e.release || '',
        items: items.slice()
      });
    }
    CHANGELOG.forEach(add);
    if (Array.isArray(window.YanioNoticeHistory)) window.YanioNoticeHistory.forEach(add);
    if (latest) {
      if (Array.isArray(latest.history)) latest.history.forEach(add);
      if (latest.version && Array.isArray(latest.notes) && latest.notes.length) {
        add({ v: latest.version, d: latest.date || '', name: latest.release || '', items: latest.notes });
      }
    }
    out.sort(function (a, b) {
      const da = a.d || '', db = b.d || '';
      if (da !== db) return da < db ? 1 : -1;
      const A = verParts(a.v), B = verParts(b.v);
      for (let i = 0; i < 3; i++) {
        if ((A[i] || 0) !== (B[i] || 0)) return (B[i] || 0) - (A[i] || 0);
      }
      return 0;
    });
    return out;
  }

  function historyDays(list) {
    const days = [], by = {};
    list.forEach(function (e) {
      const d = e.d || '未注日期';
      if (!by[d]) {
        by[d] = { d: d, key: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '0000-00-00', list: [] };
        days.push(by[d]);
      }
      by[d].list.push(e);
    });
    days.sort(function (a, b) { return a.key < b.key ? 1 : a.key > b.key ? -1 : 0; });
    return days;
  }

  function historyHtml(days) {
    const CV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>';
    const PREVIEW = 3;
    const ITEM_PREVIEW = 3;
    const log = days.map(function (day, di) {
      const open = di === 0;
      const n = day.list.length;
      let nItem = 0;
      day.list.forEach(function (e) { nItem += (e.items || []).length; });
      const cntParts = [];
      if (n > 1) cntParts.push(n + ' 版');
      if (nItem) cntParts.push(nItem + ' 处');
      const entries = day.list.map(function (e, ei) {
        const its = e.items || [];
        const itemHtml = its.map(function (t, ti) {
          return '<li' + (ti >= ITEM_PREVIEW ? ' class="nh-item-x"' : '') + '>' + H.esc(t) + '</li>';
        }).join('');
        return '<div class="nh-entry' + (ei >= PREVIEW ? ' nh-x' : '') + '">' +
          '<div class="nh-v">v' + H.esc(e.v) +
            (e.name ? '<b class="nh-name">' + H.esc(e.name) + '</b>' : '') + '</div>' +
          '<ul class="nh-items">' + itemHtml + '</ul>' +
          (its.length > ITEM_PREVIEW
            ? '<button class="nh-itemmore" type="button" data-nh-itemmore aria-expanded="false">展开本版全部 ' + its.length + ' 条</button>'
            : '') +
        '</div>';
      }).join('');
      return '<section class="nh-day ' + (open ? 'is-open' : 'is-closed') + '" data-nh-day="' + di + '">' +
        '<button class="nh-day-hd" type="button" data-nh-toggle="' + di + '"' +
          ' aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="nhDay' + di + '">' +
          '<time>' + H.esc(day.d) + '</time>' +
          (cntParts.length ? '<span class="nh-day-n">' + cntParts.join(' · ') + '</span>' : '') +
          '<span class="nh-day-cv" aria-hidden="true">' + CV + '</span>' +
        '</button>' +
        '<div class="nh-day-bd" id="nhDay' + di + '">' + entries +
          (n > PREVIEW ? '<button class="nh-more" type="button" data-nh-more="' + di + '">展开这天的 ' + n + ' 版</button>' : '') +
        '</div></section>';
    }).join('');
    const cur = CURRENT_ENTRY || { name: '' };
    return '<article class="nh-card" role="dialog" aria-modal="true" aria-labelledby="nh-title">' +
      '<button class="notice-x" type="button" data-nh-close aria-label="关闭版本更新">' +
        '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>' +
      '<header class="nh-head">' +
        '<span class="nh-kicker">YANIO · 版本更新</span>' +
        '<h2 class="nh-title" id="nh-title"><b>v' + H.esc(APP.version) + '</b>' +
          '<span class="nh-tag">' + H.esc(APP.name) + '</span></h2>' +
        (cur.name ? '<p class="nh-rel">' + H.esc(cur.name) + '</p>' : '') +
        '<p class="nh-meta">构建日期 ' + H.esc(APP.date) + ' · 构建 ' + H.esc(APP.build) + '</p>' +
      '</header>' +
      '<div class="nh-loghd"><h4>更新记录</h4>' +
        '<button class="nh-all" type="button" data-nh-all="1">展开全部</button></div>' +
      '<div class="nh-body">' + (log || '<p class="nh-empty">还没有更新记录。</p>') + '</div>' +
    '</article>';
  }

  function historyShownAll() {
    if (!histLayer) return false;
    const secs = histLayer.querySelectorAll('.nh-day');
    if (!secs.length) return false;
    let all = true;
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i];
      const open = !s.classList.contains('is-closed');
      const full = s.classList.contains('is-full');
      const tail = !!s.querySelector('.nh-x');
      if (!(open && (!tail || full))) { all = false; break; }
    }
    return all;
  }

  function syncHistory() {
    if (!histLayer) return;
    const secs = histLayer.querySelectorAll('.nh-day');
    const allBtn = histLayer.querySelector('[data-nh-all]');
    if (allBtn) allBtn.textContent = historyShownAll() ? '收起全部' : '展开全部';
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i];
      const hd = s.querySelector('[data-nh-toggle]');
      const more = s.querySelector('[data-nh-more]');
      const open = !s.classList.contains('is-closed');
      const full = s.classList.contains('is-full');
      if (hd) hd.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (more) {
        const n = s.querySelectorAll('.nh-entry').length;
        more.textContent = full
          ? '收起，只看最近 ' + Math.min(n, 3) + ' 版'
          : '展开这天的 ' + n + ' 版';
      }
    }
    histLayer.querySelectorAll('.nh-itemmore').forEach(function (btn) {
      const entry = btn.closest('.nh-entry');
      if (!entry) return;
      const full = entry.classList.contains('is-items-full');
      const n = entry.querySelectorAll('.nh-items > li').length;
      btn.textContent = full ? '收起，只看前 3 条' : '展开本版全部 ' + n + ' 条';
      btn.setAttribute('aria-expanded', full ? 'true' : 'false');
    });
  }

  function setHistoryDay(sec, open, full) {
    sec.classList.toggle('is-closed', !open);
    sec.classList.toggle('is-open', open);
    sec.classList.toggle('is-full', full);
  }

  function ensureHistoryLayer() {
    if (histLayer) return;
    histLayer = document.createElement('div');
    histLayer.className = 'nh-layer';
    histLayer.id = 'notice-history-layer';
    histLayer.hidden = true;
    document.getElementById('home').appendChild(histLayer);
    histLayer.addEventListener('click', function (e) {
      if (e.target === histLayer) { closeHistory(); return; }
      if (e.target.closest('[data-nh-close]')) { closeHistory(); return; }
      const secs = histLayer.querySelectorAll('.nh-day');
      if (e.target.closest('[data-nh-all]')) {
        const collapse = historyShownAll();
        for (let i = 0; i < secs.length; i++) setHistoryDay(secs[i], !collapse, !collapse);
        syncHistory();
        return;
      }
      const more = e.target.closest('[data-nh-more]');
      if (more) {
        const s = more.closest('.nh-day');
        if (s) setHistoryDay(s, true, !s.classList.contains('is-full'));
        syncHistory();
        return;
      }
      const itemMore = e.target.closest('[data-nh-itemmore]');
      if (itemMore) {
        const entry = itemMore.closest('.nh-entry');
        if (entry) {
          entry.classList.toggle('is-items-full');
          syncHistory();
        }
        return;
      }
      const hd = e.target.closest('[data-nh-toggle]');
      if (hd) {
        const s = hd.closest('.nh-day');
        if (s) setHistoryDay(s, s.classList.contains('is-closed'), s.classList.contains('is-full'));
        syncHistory();
      }
    });
  }

  function renderHistory() {
    ensureHistoryLayer();
    histLayer.innerHTML = historyHtml(historyDays(allHistoryEntries()));
    syncHistory();
  }

  function openHistory() {
    const show = function () {
      ensureHistoryLayer();
      renderHistory();
      if (!histLayer) return;
      histLayer.hidden = false;
      const body = histLayer.querySelector('.nh-body');
      if (body) body.scrollTop = 0;
    };
    if (!histReady) {
      /* 先把当前版记录铺出来，历史脚本加载完再补画完整列表 */
      ensureHistoryLayer();
      renderHistory();
      histLayer.hidden = false;
      const body = histLayer.querySelector('.nh-body');
      if (body) body.scrollTop = 0;
      ensureHistoryLoaded(function () {
        if (histLayer && !histLayer.hidden) renderHistory();
      });
      return;
    }
    show();
  }

  function closeHistory() {
    if (histLayer) histLayer.hidden = true;
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (histLayer && !histLayer.hidden) { closeHistory(); return; }
    if (versionLayer && !versionLayer.hidden) { closeVersion(); return; }
    if (layer && !layer.hidden) closeNotice();
  });

  /* ---------------- 检查更新 / 拉取 ---------------- */
  /* 弱网取版号：带超时的 fetch + 少量重试。cache:'no-store' 加随机参数，
     中间代理 / 手机浏览器的缓存都绕开；超时靠 AbortController，别让一次卡死拖十秒。 */
  function fetchVersion(timeoutMs, tries) {
    return new Promise(function (resolve, reject) {
      let n = 0;
      function once() {
        n++;
        let ctl = null, timer = 0;
        try { ctl = new AbortController(); } catch (e) { ctl = null; }
        const opts = { cache: 'no-store' };
        if (ctl) {
          opts.signal = ctl.signal;
          timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, timeoutMs);
        }
        fetch(VERSION_URL + '?t=' + Date.now() + '&r=' + Math.random().toString(36).slice(2), opts)
          .then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
          })
          .then(function (data) {
            clearTimeout(timer);
            if (!data || !data.version) throw new Error('bad manifest');
            resolve(data);
          })
          .catch(function (err) {
            clearTimeout(timer);
            if (n < tries) setTimeout(once, 650);
            else reject(err);
          });
      }
      once();
    });
  }

  function check(manual) {
    if (checking) return;
    checking = true;
    lastCheckAt = Date.now();
    paintUpdateState();

    function fail() {
      checking = false;
      checked = false;
      paintUpdateState();
      if (manual) H.toast('网络不稳，没拉到版号；可点「强制拉取」绕过缓存');
    }

    if (location.protocol === 'file:') { fail(); return; }
    if (typeof fetch !== 'function') { fail(); return; }

    /* 手动点「检查更新」别让人干等：一次 4.5 秒超时、不重试，失败就引导去强制拉取；
       开屏 / 轮询的自动检查用两次重试，弱网多给点机会但不吵人 */
    fetchVersion(manual ? 4500 : 6000, manual ? 1 : 2)
      .then(function (data) {
        latest = data;
        hasUpdate = isNewer(data.version, APP.version);
        checking = false;
        checked = true;
        paintUpdateState();
        if (histLayer && !histLayer.hidden) renderHistory();
        if (hasUpdate) {
          paintNotes(data.notes || [], true);
          if (manual) {
            H.toast('发现新版本 v' + data.version + '，可以立即更新');
          } else {
            /* 开屏自动检查到新版：每个构建只提醒一次，别每次刷新都弹 */
            const flag = 'yanio.beta.remind.' + (data.build || data.version);
            let seen = false;
            try { seen = !!sessionStorage.getItem(flag); } catch (e) {}
            if (!seen) {
              try { sessionStorage.setItem(flag, '1'); } catch (e) {}
              H.toast('发现新版本 v' + data.version + '，点左上角「新版」');
            }
          }
        } else {
          paintNotes([], false);
          if (manual) H.toast('已是最新版本 v' + APP.version);
        }
      })
      .catch(fail);
  }

  /* ---------------- 更新进度框（和言字卡同一套：检查 → 逐件下载 → 重开/再试） ---------------- */
  let upgpEl = null, upgpTimer = 0, upgpRetry = null, upgpMuted = false;

  function upgpEnsure() {
    if (upgpEl && document.body && document.body.contains(upgpEl)) return upgpEl;
    if (!document.body) return null;
    const d = document.createElement('div');
    d.id = 'updProg'; d.className = 'upgp'; d.hidden = true;
    d.setAttribute('role', 'group');
    d.innerHTML = '<div class="upgp-hd"><span class="upgp-t" role="status" aria-live="polite">正在更新</span>' +
      '<span class="upgp-v"></span><button type="button" class="upgp-x" aria-label="收起">×</button></div>' +
      '<div class="upgp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i class="upgp-fill"></i></div>' +
      '<div class="upgp-ft"><span class="upgp-s"></span><button type="button" class="upgp-retry" hidden>再试一次</button></div>';
    d.querySelector('.upgp-x').addEventListener('click', function () {
      upgpMuted = true;
      upgpHide(0);
    });
    d.querySelector('.upgp-retry').addEventListener('click', function () {
      const f = upgpRetry;
      if (typeof f === 'function') { try { f(); } catch (e) {} }
    });
    document.body.appendChild(d);
    upgpEl = d;
    return d;
  }

  function upgpPaint(st, o) {
    o = o || {};
    const d = upgpEnsure();
    if (!d) return null;
    if (upgpTimer) { clearTimeout(upgpTimer); upgpTimer = 0; }
    if (o.hide || (upgpMuted && st !== 'fail')) { d.hidden = true; return d; }
    d.hidden = false;
    d.dataset.st = st;
    const q = function (s) { return d.querySelector(s); };
    q('.upgp-t').textContent = o.title || '正在更新';
    q('.upgp-v').textContent = o.ver || '';
    q('.upgp-s').textContent = o.sub || '';
    const fill = q('.upgp-fill'), bar = q('.upgp-bar');
    if (st === 'dl' || st === 'done' || st === 'same') {
      const pct = Math.max(0, Math.min(100, Math.round(o.pct || 0)));
      fill.style.width = pct + '%';
      if (bar) {
        bar.setAttribute('aria-valuenow', String(pct));
        bar.setAttribute('aria-valuetext', o.sub || (pct + '%'));
      }
    } else {
      fill.style.width = '';
      if (bar) {
        bar.setAttribute('aria-valuenow', '0');
        bar.setAttribute('aria-valuetext', o.sub || '正在检查');
      }
    }
    const rt = q('.upgp-retry');
    upgpRetry = (typeof o.retry === 'function') ? o.retry : null;
    rt.hidden = !upgpRetry;
    rt.textContent = o.retryLabel || '再试一次';
    if (o.autoHide > 0) upgpTimer = setTimeout(function () { upgpHide(0); }, o.autoHide);
    return d;
  }

  function upgpHide(ms) {
    if (upgpTimer) { clearTimeout(upgpTimer); upgpTimer = 0; }
    const go = function () { if (upgpEl) upgpEl.hidden = true; };
    if (ms > 0) upgpTimer = setTimeout(go, ms);
    else go();
  }

  function upgpVersion() {
    return 'v' + ((latest && latest.version) || APP.version);
  }

  function upgpProg(done, total, okN) {
    const pct = total > 0 ? Math.min(99, Math.round(done / total * 100)) : 0;
    upgpPaint('dl', {
      title: '正在更新', ver: upgpVersion(), pct: pct,
      sub: '已到 ' + done + '/' + total + ' 件（' + pct + '%）· 别退出，拉完自己会重开'
    });
  }

  function upgpFail(sub, retry) {
    upgpPaint('fail', { title: '没更新成功', ver: upgpVersion(), sub: sub, retry: retry });
  }

  function upgpDone(targetUrl) {
    upgpPaint('done', { title: '更新完成', ver: upgpVersion(), pct: 100, sub: '正在重开…' });
    upgpTimer = setTimeout(function () {
      if (!upgpEl || upgpEl.hidden) return;
      upgpPaint('done', {
        title: '更新完成', ver: upgpVersion(), pct: 100, sub: '没能自动重开 · 点这里',
        retry: function () { try { location.replace(targetUrl); } catch (e) {} },
        retryLabel: '重开'
      });
    }, 5000);
  }

  function fetchFresh(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      let done = false, ctl = null, timer = 0;
      try { ctl = new AbortController(); } catch (e) { ctl = null; }
      function fin(err, res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (err) reject(err); else resolve(res);
      }
      timer = setTimeout(function () {
        try { if (ctl) ctl.abort(); } catch (e) {}
        fin(new Error('timeout'));
      }, timeoutMs || 25000);
      try {
        const opts = { cache: 'reload', credentials: 'same-origin' };
        if (ctl) opts.signal = ctl.signal;
        fetch(url, opts).then(function (res) {
          if (!res || !res.ok) fin(new Error('HTTP'));
          else fin(null, res);
        }, function (err) { fin(err); });
      } catch (e) { fin(e); }
    });
  }

  function parseAssetRefs(html, baseUrl) {
    const out = [];
    if (!html) return out;
    let doc = null;
    try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch (e) { doc = null; }
    if (!doc) return out;
    const nodes = doc.querySelectorAll('script[src], link[rel="stylesheet"][href]');
    for (let i = 0; i < nodes.length; i++) {
      const raw = nodes[i].getAttribute('src') || nodes[i].getAttribute('href') || '';
      if (!raw) continue;
      let abs = '';
      try { abs = new URL(raw, baseUrl).href; } catch (e) { continue; }
      if (abs.indexOf(location.origin + '/') !== 0) continue;
      if (/\/version\.json(\?|$)/.test(abs)) continue;
      out.push(abs);
    }
    return out;
  }

  async function cacheUpdateResponse(url, res) {
    if (!res || !res.ok) return;
    try {
      if (!window.caches || typeof caches.open !== 'function') return;
      const cache = await caches.open('yanio-offline-v2');
      await cache.put(url, res.clone());
    } catch (e) {}
  }

  /* 把新版整包拉进 HTTP 缓存（SW 在的话顺手进离线壳），逐件回报真实件数 */
  async function prefetchUpdate(targetUrl, rootRes, rootHtml, onProg) {
    const base = new URL('./', location.href).href;
    const newBuild = (rootHtml.match(/<meta\s+name="yanio-build"\s+content="([^"]+)"/i) || [])[1] ||
      (latest && latest.build) || '';
    const docs = [{ url: targetUrl, res: rootRes, html: rootHtml, ok: true }];
    const viewPaths = ['views/chat/index.html', 'views/phone/index.html'];
    const viewDocs = await Promise.all(viewPaths.map(async function (p) {
      let u = '';
      try {
        u = new URL(p + (newBuild ? '?v=' + encodeURIComponent(newBuild) : ''), base).href;
        const res = await fetchFresh(u, 25000);
        const html = await res.clone().text();
        return { url: u, res: res, html: html, ok: true };
      } catch (e) {
        return { url: u || p, res: null, html: '', ok: false };
      }
    }));
    const allDocs = docs.concat(viewDocs);
    const seen = new Set();
    const assets = [];
    allDocs.forEach(function (d) {
      parseAssetRefs(d.html, d.url).forEach(function (u) {
        if (seen.has(u)) return;
        seen.add(u);
        assets.push(u);
      });
    });
    const total = allDocs.length + assets.length;
    let done = allDocs.length;
    let okN = 0;
    let failed = 0;
    const failedNames = [];
    allDocs.forEach(function (d) {
      if (d.ok) okN++;
      else failed++;
    });
    /* 文档本身也落一份，重开后导航和两个内部视图都有新版兜底 */
    const shellKey = new URL('./', location.href).href;
    for (let i = 0; i < allDocs.length; i++) {
      const d = allDocs[i];
      if (!d.res) continue;
      if (i === 0) {
        await cacheUpdateResponse(shellKey, d.res);
        await cacheUpdateResponse(d.url, d.res);
      } else {
        await cacheUpdateResponse(d.url, d.res);
      }
    }
    if (onProg) onProg(done, total, okN);
    const deadline = Date.now() + 150000;
    let cursor = 0;
    const worker = async function () {
      while (cursor < assets.length) {
        const u = assets[cursor++];
        const left = deadline - Date.now();
        if (left <= 0) {
          failed++;
          if (failedNames.length < 5) failedNames.push(u.replace(location.origin + '/', ''));
          done++;
          if (onProg) onProg(done, total, okN);
          continue;
        }
        try {
          const res = await fetchFresh(u, Math.min(25000, left));
          await cacheUpdateResponse(u, res);
          okN++;
        } catch (e) {
          failed++;
          if (failedNames.length < 5) failedNames.push(u.replace(location.origin + '/', ''));
        }
        done++;
        if (onProg) onProg(done, total, okN);
      }
    };
    const workers = [];
    const n = Math.min(8, assets.length);
    for (let i = 0; i < n; i++) workers.push(worker());
    await Promise.all(workers);
    return { ok: failed === 0, done: done, total: total, okN: okN, failed: failed, failedNames: failedNames };
  }

  async function runUpdate(opts) {
    opts = opts || {};
    if (updating) return false;
    updating = true;
    upgpMuted = false;
    paintUpdateState();
    const build = opts.build || (latest && latest.build) || (latest && latest.version) || String(Date.now());
    const targetUrl = location.pathname + '?v=' + encodeURIComponent(build) + '&fresh=' + Date.now();
    const retry = function () { runUpdate(opts); };
    upgpPaint('check', { title: '正在更新', ver: upgpVersion(), sub: '正在检查新版本…' });
    if (location.protocol === 'file:' || typeof fetch !== 'function') {
      updating = false;
      paintUpdateState();
      upgpFail('这个环境没法在线更新 · 点「再试」或手动刷新', retry);
      return false;
    }
    try {
      const rootRes = await fetchFresh(targetUrl, 25000);
      const rootHtml = await rootRes.clone().text();
      upgpPaint('dl', { title: '正在更新', ver: upgpVersion(), pct: 0, sub: '准备开始下载…' });
      const r = await prefetchUpdate(targetUrl, rootRes, rootHtml, upgpProg);
      if (!r.ok) {
        updating = false;
        paintUpdateState();
        const names = r.failedNames.length ? ' · 卡在 ' + r.failedNames.slice(0, 2).join('、') : '';
        upgpFail('新版没下完（已下载 ' + r.okN + '/' + r.total + ' 件）' + names +
          ' · 换个网络再点「再试一次」', retry);
        return false;
      }
      try { sessionStorage.setItem('yanio.beta.pull', String(build)); } catch (e) {}
      upgpDone(targetUrl);
      setTimeout(function () { location.replace(targetUrl); }, 260);
      /* 极少数环境会拦下 reload：3.5 秒后把按钮与状态放回来，别把入口锁死 */
      setTimeout(function () { updating = false; paintUpdateState(); }, 3500);
      return true;
    } catch (e) {
      updating = false;
      paintUpdateState();
      upgpFail('问不到新版本 · 连上网后点「再试一次」', retry);
      return false;
    }
  }

  /* 强制拉取：弱网 / 页面像是旧的时的最后手段。
     不等版号一定拿到 —— version.json 拉不到也照跳，用时间戳参数绕开缓存重下整页。 */
  let forcing = false;
  function paintForce() {
    if (forceBtn) {
      forceBtn.disabled = forcing || updating;
      forceBtn.textContent = (forcing || updating) ? '正在拉取…' : '强制拉取';
    }
    if (checkBtn) checkBtn.disabled = checking || forcing || updating;
  }
  function forcePull() {
    if (forcing || updating) return;
    forcing = true;
    paintForce();
    const done = function () {
      forcing = false;
      paintForce();
    };
    runUpdate({ build: (latest && latest.build) || '', force: true }).then(function () {
      done();
    }, done);
  }

  function applyUpdate() {
    runUpdate({ build: (latest && latest.build) || '' });
  }

  /* 使用中也会自动盯新版：页面一直开着不刷新的人也要能收到提醒。
     每 60 秒查一次 version.json；切回标签页且距上次检查超过 30 秒也补查一次。
     「发现新版本」toast 按构建记账每会话只弹一次，胶囊会一直亮着「新版」。 */
  const POLL_MS = 60000;
  let lastCheckAt = 0;
  setInterval(function () {
    if (beta.unlocked) check(false);
  }, POLL_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (!beta.unlocked) return;
    if (Date.now() - lastCheckAt < 30000) return;
    check(false);
  });

  /* ---------------- 内测口令门 ---------------- */
  const gate = $('#beta-gate');
  const pass = $('#beta-pass');
  const err = $('#beta-err');
  const go = $('#beta-go');
  let busy = false;

  function hideGate(animate) {
    if (!gate) return;
    if (!animate) { gate.hidden = true; return; }
    gate.classList.add('gone');
    setTimeout(function () { gate.hidden = true; gate.classList.remove('gone'); }, 340);
  }

  function tryUnlock() {
    if (busy) return;
    const v = String((pass && pass.value) || '').replace(/\s+/g, '');
    if (v !== CODENAME) {
      if (err) err.textContent = v ? '口令不对，再试一次。' : '请输入内测口令。';
      const card = gate && gate.querySelector('.beta-card');
      if (card) {
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
      }
      if (pass) { pass.focus(); pass.select(); }
      return;
    }
    busy = true;
    if (go) go.disabled = true;
    if (err) err.textContent = '';
    beta.unlocked = true;
    beta.at = Date.now();
    saveBeta();
    hideGate(true);
    H.toast('欢迎进入内测');
    /* 2026-12-14：不再用开屏层重新挡人（那要等两个内部视图 69 个文件下完，
       慢网 / iOS 上等于「输完密码还是白屏」）。开屏层入口处的 hold 已是空实现，
       这里只把内部视图交给后台预热。 */
    try { if (window.YanioBoot && typeof window.YanioBoot.hold === 'function') window.YanioBoot.hold(); } catch (e) {}
    try { if (window.YanioShell && typeof window.YanioShell.warm === 'function') window.YanioShell.warm(); } catch (e) {}
    setTimeout(function () {
      busy = false;
      if (go) go.disabled = false;
      openNotice();
    }, 380);
  }

  if (gate) {
    if (beta.unlocked) {
      hideGate(false);
    } else {
      gate.hidden = false;
      setTimeout(function () { if (pass) pass.focus(); }, 320);
    }
    if (go) go.addEventListener('click', tryUnlock);
    if (pass) {
      pass.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); tryUnlock(); }
      });
      pass.addEventListener('input', function () { if (err) err.textContent = ''; });
    }
  }

  /* ---------------- 启动 ---------------- */
  /* 已解锁的老用户开屏也立即查一次版号，别等 60 秒轮询 */
  if (beta.unlocked) check(false);
  let noticeUserOpened = false;
  if (pill) {
    pill.addEventListener('click', function () {
      noticeUserOpened = true;
      openNotice();
    });
  }
  paintPill();

  /* 开屏公告等开屏层开始淡出后再铺：原来 420ms 抢在启动脚本收尾 / 首帧前跑，
     大存档下会多出一段长任务拖慢进桌面；这里观察开屏层 done / 移除再开，带兜底。 */
  function scheduleAutoNotice() {
    const bootEl = document.getElementById('boot-layer');
    function bootGone() {
      return !bootEl || !bootEl.parentNode || bootEl.classList.contains('done') || bootEl.hidden;
    }
    function fire() {
      if (noticeUserOpened) return;
      try { openNotice(); } catch (e) {}
    }
    if (bootGone()) { setTimeout(fire, 120); return; }
    let fired = false, obs = null, fallback = 0;
    function go() {
      if (fired) return;
      fired = true;
      try { if (obs) obs.disconnect(); } catch (e) {}
      clearTimeout(fallback);
      setTimeout(fire, 150);
    }
    try {
      obs = new MutationObserver(function () { if (bootGone()) go(); });
      obs.observe(bootEl, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    } catch (e) {}
    /* 开屏层应 ~0.7s 后 done，极端情况下（被挡在重试层）最多等 3.2s 仍照常铺公告 */
    fallback = setTimeout(go, 3200);
  }
  if (beta.unlocked) {
    /* 每次打开页面都把公告铺在桌面上（对齐序字卡）；openNotice 内部会顺带检查更新 */
    scheduleAutoNotice();
  }

  /* 上一次点了「强制拉取 / 立即更新」：回到页面后报一声拉到了哪个构建，
     让人知道这次重下的不是旧缓存 */
  try {
    const pulled = sessionStorage.getItem('yanio.beta.pull');
    if (pulled !== null) {
      sessionStorage.removeItem('yanio.beta.pull');
      setTimeout(function () { H.toast('已更新 · 当前构建 ' + APP.build); }, 1400);
    }
  } catch (e) {}

  window.YanioBeta = {
    version: APP.version,
    build: APP.build,
    code: CODENAME,
    get latest() { return latest; },
    check: check,
    open: openNotice
  };
})();
