/* yanio · 桌面：内测公告 / 内测口令 / 版号更新
   一张纸白公告卡直接铺在桌面上，关掉后顶栏留「公告」小胶囊。
   版号与更新读同源 version.json（不发第三方请求）；没有服务时静默降级。 */
(function () {
  "use strict";
  const H = window.Home;
  const $ = H.$;

  /* 发版时同时改这里和根目录 version.json 的 version / build / date；
     构建号优先读入口 meta，跟三份入口与 version.json 同源，避免这里漏改后显示旧构建 */
  const APP = { version: '0.4.10', build: '20261230b', date: '2026-12-30', name: '初雪内测' };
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
      v: "0.4.10", d: "2026-12-30", name: "账号管理补全与触碰视觉重做 · 细节修复",
      items: [
        "联系人账号管理补全：删除账号会一并清理该账号的聊天 / 互动数据、动态与配置并回收孤儿图片 / 语音；删除后 5 分钟内可点提示撤销",
        "支持删除 / 关闭联系人的最后一个聊天账号：聊天页显示「未开通」引导，可随时在联系人详情重新开启",
        "联系人批量管理新增账号操作：勾选多位联系人可批量全开 / 全关 / 删除某个账号，删除同样支持 5 分钟撤销；修复 320px 窄屏布局与同窗口多标签数据同步",
        "通话页「新增联系人」支持自由勾选七个账号（默认仅聊天，可全不选）；未勾选的账号不会自动创建",
        "修复音乐点页面会闪一下像重载：去掉切页整页淡入动画与重绘 class 切换",
        "修复七个聊天框里雪迹 / 问心内容显示：雪迹图发送前转媒体库引用避免大图截断，主聊天优先读父页媒体库；tchat / 音乐私信 / xchat 私信补上问心卡片渲染与雪迹标记",
        "控制中心首页新增「流畅模式」快捷开关，可一键开关并显示当前状态",
        "旧 iOS / 低配设备且开启保活时，首次打开控制中心会轻提示一次建议保持流畅模式",
        "触碰页面视觉重做：暖白纸张 + 玫瑰强调配色、放大字号与卡片层次、圆点分页，并修复与 tchat 的样式冲突"
      ]
    },
    {
      v: "0.4.9", d: "2026-12-30", name: "桌面改版与七账号开关 · 流畅模式",
      items: [
        "桌面第一页改版：第一页应用改为 聊天 / xchat / qchat / vchat / 相机 / 浏览器 / 音乐 / tchat；「动态」改名 xchat；旧装修布局首次升级自动回到新默认",
        "底栏固定应用改为 通话 / 短信 / 字卡库 / 回复设置",
        "桌面相册按钮移除：相册仍可从相机、桌面装修、手机锁屏进入；第五页与 ichat 移除，曾进入过内测版会自动清理",
        "桌面第一页新增 tchat：yoo 款浅蓝灰气泡聊天，联系人与头像读通讯录、回复读字卡库，聊天记录按联系人独立保存，不混站内聊天；顶部最右菜单可搜索聊天记录",
        "tchat 加号面板改为功能面板：相册 / 拍摄 / 视频通话（含语音）/ 收藏 / 音乐 / 雪迹 / 问心 / 触碰；语音输入（按住说话）收进「语音」项，不再用「让 TA 继续说」；旁白动作按钮改为插入「（）」",
        "tchat 表情面板改为原生字卡库功能页：四类 / 两本书 / 分组 / 大小表情 / 自动关闭 / 位置记忆，蓝灰黄主题重做",
        "tchat 补全七聊天框能力：权限、通知、角标、路由、转发、收藏、截图、长按操作、语音、表情、草稿；消息可收藏，收藏页新增 tchat 来源并可跳回原会话",
        "联系人七账号可自由开关：聊天 / 短信 / 音乐私信 / 动态私信 / vchat / qchat / tchat；新建联系人只开通勾选的账号（默认仅聊天），详情页可逐个开关或全部开启；关闭后对应应用隐藏该联系人但保留记录",
        "联系人详情支持单独删除某个账号：清空该应用的聊天与互动数据，可重新开通，其他账号与联系人保留",
        "联系人列表新增批量管理：勾选多位联系人批量开关六账号权限（主动 / 回复 / 转发 / 雪迹），逐行修改或清除通讯录昵称与账号昵称",
        "设置 → 主动 / 聊天框新增多联系人批量权限矩阵：全部联系人 × 六个聊天框一键开关或全部跟随全局",
        "MiniMax 音色按联系人分开：控制中心可切换联系人分别设置 voice_id / 语速 / 音高 / 音质 / 情绪，朗读按当前联系人生效；新加联系人默认走官方默认音色",
        "修复多联系人串数据：回话静默、草稿、删除、发送、通知、设置、指南针、通话、阅读、信箱、雪迹、触碰、问心、音乐一起听、手机数据按联系人隔离；删除联系人时清理 vchat / qchat / 音乐数据",
        "清理预设内容：qchat 不再生成模拟说说，vchat / qchat 去掉开通欢迎语与手机签名，短信新会话、信箱欢迎信、TA 手机相册初始搜索草稿、桌面默认相册短信搜索清空",
        "qchat / vchat / 音乐私信 / 信箱未打开也后台收发：回复队列持久化、到点调度、回前台补算未读与通知",
        "阅读邀请 / 书里回信与主动消息、商城礼物签收回话、tchat 自动回复、指南针自动换位也改为后台到点调度，关闭面板或刷新后仍按时触发",
        "进站加载动画补充省流量 / 2G 说明：跳过后台预热的懒加载应用首次需点开一次，之后关闭也会后台收发",
        "vchat 加号面板改版：去掉表情包与语音输入，改为两页滑动；新增视频通话（含语音）与发送收藏内容",
        "vchat 联系人朋友圈页改版：头像昵称收进封面、默认封面渐变、页签改为绿色胶囊；相册动态隐藏重复头像昵称、无状态改轻提示、空页不显示三天提示、顶栏箭头更清晰",
        "修复 vchat 无法发图片 / 选文件点了发送没反应：文件框常驻、兼容无 MIME 图片与解码超时",
        "修复 vchat 退出界面会打断联系人正在输入；vchat 会话新增搜索与草稿",
        "修复换不了联系人朋友圈封面：支持为每位联系人分别更换 / 恢复默认封面",
        "qchat 长按消息可贴表情（仿 QQ）：深色快捷表情条 + 更多表情面板，气泡角标可更换 / 取消，最近使用持久化",
        "qchat 新增视频通话；qchat 与主聊天加号面板去重",
        "聊天、短信、动态私信、qchat 点已发送图片可看大图（Esc / 点空白关闭）；主聊天新增真实通话入口",
        "聊天状态变化提示按发生时间插回原位置，不再追加到最新消息下面；切换联系人 / 重铺后自动补回",
        "查岗内部转发标记不再显示「转发 · 查岗」气泡小标；雪迹不再写转发标记，联系人雪迹到聊天 / 三框恢复未读与通知",
        "查岗文案改为小概率专属卡（默认 10%，可调），其余从聊天字卡库完全随机抽",
        "音乐填写 NeteaseCloudMusicApi 地址与 MUSIC_U 后，按账号权益经 /song/url/v1 播放会员歌曲；试听或失败自动回退官方免费外链，不绕过会员付费",
        "音乐歌词修复：拦截限流 JSON / 错误页 / 乱码当歌词，多源并行只缓存有效歌词，过滤旧脏摘句，填接口时 /lyric 兜底",
        "8 个小游戏新增随机玩法：每局随机模式 + 随机事件，联系人行动可按概率随机更换",
        "合成大西瓜 / 2048 / 消灭星星 / 连连看新增单人续玩存档，关闭或刷新自动恢复上次盘面",
        "斗地主 AI 拦截 / 报双改进、飞行棋 AI 风控、迷宫合作限时等第三批规则调整",
        "新增「流畅模式」（默认开，信息诊断可切换）：旧 iOS / 低配精简雪迹与首页、延迟解析雪迹 / 触碰大存档、离屏页不绘制；关闭恢复完整滤镜 / 动画；安卓与新设备保留完整效果",
        "后台保活统计按真实音频运行时段：分段检测系统挂起断档（5 秒断档判定）、时钟跳变保护、记录中断原因，跨天按自然日拆分",
        "保活统计只保留当天 24 小时时间轴、分项、最长连续 / 中断与逐段明细；去掉 30 天柱图 / 按天汇总，只留今天和昨天最多 200 段",
        "控制中心保活页顶部实时计时与「现在线」，可清零 / 复制今日统计，长按看明细；保活页新增耗电提醒",
        "修复主屏 / 雪迹卡顿：雪迹增量描边拖动、低配去滤镜动画、记录页分批渲染与 SVG 缓存、低配预热单并发避让手势、停止向日葵摆动与颗粒混合、降低时长写盘与组件重绘频率",
        "修复第二页起小组件不能换背景图：四页 12 张卡片都支持背景图、透明、预览、夜间与长按；自选小组件可换背景 / 玻璃色并覆盖心跳、雪迹等卡片",
        "桌面装修新增「方案」页签：可把当前壁纸、卡片背景、图标、布局、自选小组件与配色存为方案（最多 8 个），支持套用 / 删除与恢复默认装修",
        "修复装修页上下滑容易误触滑杆：触屏滑杆需按住拖动才生效；修复向日葵文字误旋转",
        "雪迹简化：首页去掉主题条与重复新板入口，记录合并入口、消息最多显示 3 条，设置折叠高级画画项；联系人新作按概率新开 / 切换画板并修复画板变更未落盘",
        "雪迹界面美化：首页卡片 / 图标按钮 / 记录条 / 主题选中勾与画板列表升级，夜间同步",
        "触碰页面简化：首页只留两个主操作与最近触碰，时间线并入记录页，动作库 / 设置分组去重；修复触碰留言回复打字时页面上跳",
        "修复阅读导入超长单行 / 超大章节小说后界面卡死、什么都按不了",
        "修复用联系人手机打电话给自己后，我的手机通话记录不会同步回写",
        "修复手机端点开键盘瞬间出现黑块",
        "阅读消息通知点击后直接进入对应书籍的阅读页；阅读 / 商城 / 指南针 / 音乐的后台调度在对应应用卸载后不再触发",
        "流畅模式低配判定补充 iPadOS 15 回退；低配设备隐藏纸面颗粒贴图，预热 / 雪迹 / 控制中心判定保持一致"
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
  /* 弱网取版号：带超时的 fetch + 少量重试；超时靠 AbortController，别让一次卡死拖十秒。
     不再拼随机参数 + no-store：version.json 带全部历史已上百 KB，之前进站拉两次、之后每 60 秒
     整份重下；改成 no-cache 让浏览器走 ETag/Last-Modified 条件请求，没变就只有 304 空响应。 */
  function fetchVersion(timeoutMs, tries) {
    return new Promise(function (resolve, reject) {
      let n = 0;
      function once() {
        n++;
        let ctl = null, timer = 0;
        try { ctl = new AbortController(); } catch (e) { ctl = null; }
        const opts = { cache: 'no-cache' };
        if (ctl) {
          opts.signal = ctl.signal;
          timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, timeoutMs);
        }
        fetch(VERSION_URL, opts)
          .then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
          })
          .then(function (data) {
            clearTimeout(timer);
            if (!data || !data.version) throw new Error('bad manifest');
            /* 给页面底部「自动防回退」自检复用，同一页不再重复拉一整份 version.json */
            try { window.__yanioVersionLatest = data; } catch (e) {}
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
    /* 5 秒内自动检查过就别重复请求：开屏 check 与 openNotice 会前后脚各调一次，
       非手动检查直接复用刚才的结果（手动点「检查更新」不受限） */
    if (!manual && lastCheckAt && Date.now() - lastCheckAt < 5000) return;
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

  /* ---------------- 更新进度框（检查 → 逐件下载 → 重开/再试） ---------------- */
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
    /* 每次打开页面都把公告铺在桌面上；openNotice 内部会顺带检查更新 */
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
