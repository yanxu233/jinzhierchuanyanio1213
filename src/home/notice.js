/* yanio · 桌面：内测公告 / 内测口令 / 版号更新
   一张纸白公告卡直接铺在桌面上，关掉后顶栏留「公告」小胶囊。
   版号与更新读同源 version.json（不发第三方请求）；没有服务时静默降级。 */
(function () {
  "use strict";
  const H = window.Home;
  const $ = H.$;

  /* 发版时同时改这里和根目录 version.json 的 version / build / date；
     构建号优先读入口 meta，跟三份入口与 version.json 同源，避免这里漏改后显示旧构建 */
  const APP = { version: '0.4.24', build: '20261231n', date: '2026-12-31', name: '初雪内测' };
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
      v: "0.4.24", d: "2026-12-31", name: "写清自动清理与图片显示缓存说明",
      items: [
        "控制中心 → 数据 → 存储占用：「自动清理模式」改名为「自动清理 / 显示缓存优化」并直接标明默认关闭，三档按钮与读屏标签同步更新",
        "关闭（默认）：所有本地图片、聊天、字卡和图片显示缓存完整保留，不自动删除任何数据，也不压缩图片",
        "轻度清理：每周空闲时清临时与无引用数据，同时释放不常用图片的页面显示缓存来降低内存占用；图片本体仍保存在本地、不会删除，适合图片很多、旧手机容易卡顿或内存不足的用户",
        "深度整理：包含轻度清理的全部内容，并把仍在用的大图转成更小的 WebP（最长边 1080，清晰度略降，会改写本地图片版本），同样只释放显示缓存不删图片本体；适合存储空间也紧张的用户",
        "开启轻度清理 / 深度整理的提示同步写明「会释放图片显示缓存，但不会删除本地图片」"
      ]
    },
    {
      v: "0.4.23", d: "2026-12-31", name: "聊天 / 朋友圈 / 动态支持发视频",
      items: [
        "聊天「+」面板新增「发视频」：选本机视频按消息发送，气泡显示首帧封面、播放角标与时长，点开直接播放，视频自动收进相册",
        "vchat 发朋友圈新增「视频」：图和视频二选一，视频带首帧封面与时长，发表后朋友圈里直接播放，可保存草稿",
        "xchat 发帖新增「视频」：图和视频二选一，时间线里带封面与时长，可直接播放",
        "三处发视频共用一套本机管线：原视频进本机存储换引用、封面单独存小图，不发任何网络请求；剩余空间装不下会先提示，不写一半失败"
      ]
    },
    {
      v: "0.4.22", d: "2026-12-31", name: "截图默认也发 qchat 动态",
      items: [
        "设置 → 动态 → 截图发到哪些地方：「发到 qchat 动态」默认开启（25%），老档里存过「关」的升级时自动打开一次；自己关掉的保持关闭",
        "确认七个聊天框（聊天 / 短信 / 动态私信 / vchat / qchat / tchat / 音乐私信）发文字都可能触发 TA 截图，来源概率各自可调，无缺漏"
      ]
    },
    {
      v: "0.4.21", d: "2026-12-31", name: "长会话分页 · iOS 内存优化 · 桌游速度胶囊",
      items: [
        "vchat / qchat / tchat 长会话改为每页只显示最近 40 条：上滑到顶部或点「上滑加载更早消息」再加载更早 40 条，切换联系人从最新消息开始",
        "音乐曲库列表改为每次先显示 80 首，底部「再看 80 首 · 还有 N 首」继续展开；切换筛选或搜索时回到前 80 首",
        "iPhone / iPad 不再自动预热手机 iframe，只在真正点开查手机时按需加载，减少常驻内存",
        "主页面切后台或手机 iframe 闲置时，自动释放图片与聊天解析缓存；回到前台可正常继续使用",
        "斗地主对局顶栏新增「速度」胶囊，点一下在慢 / 正常 / 快之间切换；四款桌游切换速度不再整页重绘，设置里注明速度四款桌游共用",
        "修迷宫欢迎页「每日挑战」按钮报错、欢迎页打不开的问题",
        "触屏设备上桌游难度 / 速度分段按钮与「恢复默认」按钮加大点按尺寸，键盘聚焦时显示焦点描边"
      ]
    },
    {
      v: "0.4.20", d: "2026-12-31", name: "截图每日上限调大",
      items: [
        "「每天最多截图」默认从 3 调大到 10 次：口径已改为按截图次数计（同一次截图发动态 / vchat / qchat 只算一次），3 是旧帖子口径，太紧了",
        "设置里的「每天最多」单位从「条」改成「次」，并在提示里写明同一次截图发多个平台只算一次；旧档存过 3 的一次性迁到 10，自己改过的值不动"
      ]
    },
    {
      v: "0.4.19", d: "2026-12-31", name: "截图多平台补全与放大查看",
      items: [
        "vchat 朋友圈 / qchat 动态里的聊天截图卡可以点开放大：多张可左右切换，点 × / 背景 / Esc 关闭",
        "联系人截图发到动态 / vchat 朋友圈 / qchat 动态时会弹「发了新动态 / 新朋友圈」提醒，点提醒可跳到对应页面",
        "「每天最多截图」改为按截图次数计一次：同一次截图同时发动态 / vchat 朋友圈 / qchat 动态只算一条，不再提前用完每日上限",
        "设置 → 动态 → 截图发到哪些地方：「发到 vchat 朋友圈」默认开启（25%），老档里存过「关」的升级时自动打开一次；qchat 动态仍默认关闭",
        "设置 → 动态的「试发截图」按钮改用聊天 / vchat / qchat 里最近聊过的会话生成截图，试发样式跟随来源",
        "截图发到 vchat 朋友圈 / qchat 动态的写盘失败时自动重试一次，不再静默丢帖"
      ]
    },
    {
      v: "0.4.18", d: "2026-12-31", name: "发表页表情包补全 · 信箱草稿修复",
      items: [
        "VChat 发朋友圈新增「表情」按钮：可切换 emoji / 颜文字 / 表情包 / 图片，文字插入正文，表情包与图片加入配图（最多 9 张）",
        "QChat 发说说新增「表情包」面板，支持表情包 / emoji / 颜文字 / 图片；评论支持 emoji / 颜文字",
        "音乐私信输入栏新增表情按钮，更多面板加入「表情包」，支持表情包 / emoji / 颜文字 / 图片，表情包与图片直接作为图片消息发送",
        "动态（X）发帖 / 回复的「表情」按钮改为打开完整表情面板：发帖支持表情包 / emoji / 颜文字 / 图片，回复支持 emoji / 颜文字"
      ]
    },
    {
      v: "0.4.17", d: "2026-12-31", name: "原生手机聊天 · 存储压缩优化 · 通知与悬浮小框修复",
      items: [
        "七个聊天框的悬浮音乐小框支持整条拖动并记住位置，屏幕尺寸变化时自动收回边缘；点「×」收起后音乐继续播放",
        "通话挂机小框兼容触屏 / 鼠标 / 指针拖动，多点触控、切后台或手势中断不再卡住，中断时也会记住当前位置",
        "查手机里的 qchat / vchat / tchat / 音乐私信改为复用桌面原生聊天页，联系人手机视角与桌面界面一致",
        "这四个手机聊天框发出的消息会标记真实操作人，草稿和收藏存手机数据，手机视角下不触发自动回复",
        "动态私信 GIF 面板支持「添加 GIF」上传自己的动图（单个不超过 3MB、最多 40 个、可删除，自动识别 GIF / WebP）",
        "动态私信「+」菜单可正常点按开关，不再点一下闪一下关不掉；热门话题保留完整一小句不再截断",
        "修短信表情面板关闭 / 切换后的隐藏兜底，不再残留透明面板挡住聊天",
        "vchat 表情分类切换改为原地替换内容，不再重播入场动画",
        "修短信 / 动态私信长按消息同时弹出两个菜单的问题，同一气泡只保留一个长按菜单",
        "qchat 聊天 / 联系人 / 消息、站内浏览器观看页消息、字卡库单卡长按统一去重，长按计时器与系统右键不再重复弹菜单",
        "信箱列表新增草稿卡片，点开可继续编辑未寄出的信；写信支持夹表情包 / emoji / 颜文字 / 图片，草稿会保存已选图片",
        "字卡库分组弹层打开时锁住底层页面滚动，弹层内可正常滚动，滑到边界不再穿透到底层（iOS / Android 都生效）",
        "手机后台通知默认响铃、逐条新通知清旧通知，悬浮横幅更稳；后台消息提示音与来电铃声由页面自己播，切到后台也继续响",
        "控制中心 → 通知弹窗的引导区分 yanio 独立应用与浏览器两个通知项，补充高优先级 / 悬浮通知设置说明与「后台通知测试」自检",
        "应用中心卸载任一应用后，归属该应用的通知、横幅摘要与来电 / 挂机小框同步停发；卸载「聊天」后也不再弹联系人状态通知与换状态申请窗",
        "修连连看只能连相邻牌：消除后的空位不再被当成障碍，可以正常用两折路径连接",
        "本地存储取消「配额占用 85% 自动清理」触发，自动清理只按每周计划与手动触发（默认仍为关闭）",
        "IndexedDB 大文本改为落盘前无损压缩（旧数据自动兼容）；控制中心 → 数据 → 存储占用新增「大文本压缩 / 冷数据内存」读数",
        "冷数据启动时保持压缩态、访问时按需解压；离开聊天 / 相册 / 音乐等页面释放缓存，音乐后台进度改为局部写入"
      ]
    },
    {
      v: "0.4.16", d: "2026-12-31", name: "相册缩略图分页 · 存储自动清理 · 七框通话重设计",
      items: [
        "相册写入改走 Blob 管线并生成 360px 缩略图，宫格每页加载 36 张、滑到底自动续页，打开大图才读原图",
        "旧照片在后台逐张补缩略图，不再一次解码多张大图",
        "相册删除照片前检查引用，只回收没有任何数据再引用的图片与缩略图；连拍保存失败会自动回滚并提示",
        "控制中心 → 数据 → 存储占用新增「自动清理模式」：关闭（默认，不自动删改）/ 轻度清理 / 深度整理",
        "轻度清理只清临时与无引用数据（旧内联图迁入媒体库、无引用图片、旧离线缓存、孤立分块），不动聊天、字卡、动态、相册、书与设置，也不压缩图片",
        "深度整理在轻度基础上把仍在用的大图转成 WebP（最长边 1080，清晰度略降）",
        "开启自动清理后每周检查一次，配额占用超过 85% 时也会触发，并在存储页显示上次清理时间与释放空间",
        "修聊天顶栏无壁纸时下方出现横向白带：顶栏底边 14px 做渐隐与纸面接上，夜间模式同步",
        "七个聊天框通话界面重做：每框按自己的主题显示全屏呼叫 / 来电页与居中通话方式选卡",
        "通话挂机小框跨页挂着并可拖动，来电可直接接听 / 拒绝，长按小框切换卡片 / 胶囊样式与 S / M / L 大小并记住位置"
      ]
    },
    {
      v: "0.4.15", d: "2026-12-31", name: "七框问心反问与通话补全 · 音乐小窗 · 雪迹小画板",
      items: [
        "问心去掉「反问」「接龙」玩法入口，历史题卡默认开启可反问（记录页与互动室可逐题取消）",
        "问心按概率自动反问：答完题与发出题卡时各掷一次，默认 8% / 8%，可在设置里调两项概率与最短反问间隔",
        "TA 的反问卡会出现在互动室由我作答，作答结果记入互动室记录",
        "七个聊天框的问心快捷面板补齐 10 种题型与多选题最多可选数，文字题只抽文字卡；作答后写回题卡高亮选项并显示答案，同时记入桌面问心互动记录",
        "七个聊天框待作答的问心题卡点一下可修改回答时间；到点前关掉该框回复权限就不再补发",
        "七个聊天框点分享的音乐卡留在聊天里播放，并浮出迷你播放器：封面、切歌、暂停、收起、进度与点开播放页",
        "分享音乐卡直接打开音乐页并切到播放页起播，直链与网易云外链都在同一次点击内开始播放",
        "雪迹小画板选中文字工具可删除单条并撤销；文字支持多行 120 字、旋转缩放，新增局部橡皮、选画板与新建，换比例可撤销，保存失败不再留下空作品",
        "雪迹小画板修复多指误触、拖动选框不跟随、手势取消不回退、换比例或改字号未适配，并按当前联系人取字卡候选",
        "七个聊天框通话补齐：设置 → 通话 页签可调全局与每位联系人的接通/拒绝/未接/忙线概率、等待与来电间隔",
        "通话记录、桌面日历与统计页可回看聊天框通话；接通中刷新会恢复小窗续话，异常收口并补返回保护",
        "聊天框通话新增随机字幕行与表情记录；qchat 旧来电铃声继续生效",
        "聊天页快捷触碰持久化来源框，刷新后仍按原框补发触碰卡或婉拒；发送失败撤回，无回复权限时改走触碰通知",
        "修 iOS 键盘：切后台自动结束中文输入法的编辑状态，回前台重新测量视口；键盘弹出时输入栏贴住键盘上缘（tchat 同样生效）",
        "礼物修复：快捷送 vchat 未送达时提示失败；开礼到点统一回话、配图改为持久引用、卡片显示详情与价格、收藏转发保留礼物卡、引用可搜索、投递校验",
        "动态私信礼物卡在暗黑主题下跟随 X 暗黑配色，音乐私信礼物图限长",
        "存储层加固：启动单事务读取并校验缺块、失败重试，iframe 同步原生模式，分块多事务写入并在最后提交 manifest"
      ]
    },
    {
      v: "0.4.14", d: "2026-12-31", name: "七聊天框触碰卡按页重绘 · 音乐私信触碰卡修复",
      items: [
        "七个聊天框快捷触碰面板重绘：加动作选中预览卡、动作图标与已选反馈，面板按当前聊天页配色与圆角显示（主聊天雪蓝墨 / 微信绿白 / 短信分段 / qchat QQ 蓝渐变 / 动态私信黑X胶囊 / tchat 黄蓝灰 / 音乐私信暖纸衬线）",
        "七个聊天框的触碰卡各自适配本页样式，动态私信 / 音乐私信 / tchat 补上专属触碰卡，显示动作与留言（最多 5 个动作、留言 120 字内）",
        "修复音乐私信保存并显示触碰卡消息：快捷触碰发到音乐私信的触碰消息不再被降级为普通文字或丢掉动作，刷新后仍保留触碰卡"
      ]
    },
    {
      v: "0.4.13", d: "2026-12-31", name: "七聊天框通话重做 · 礼物问心雪迹触碰补全 · 查手机备忘录",
      items: [
        "聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信 七个聊天框的通话统一改为本地模拟通话：从各框原有语音 / 视频入口发起，不再跳桌面底栏「通话」、不扣话费",
        "模拟呼叫 2~5 秒后给出结果：60% 接通、15% 对方拒绝、15% 未应答、10% 对方忙线；接通后显示通话计时",
        "接通后可在语音 / 视频间一键切换；视频模式每隔 7~11 秒随机换一次表情，界面提示不采集麦克风与摄像头",
        "通话界面右上角「—」可收成可拖动小胶囊，点小胶囊还原；小胶囊上可直接挂断，切页后通话仍挂着",
        "停在聊天框（主聊天 / 六个桌面聊天框）、未忙线且非免打扰时，每 10~30 分钟有 30% 概率收到 TA 的语音来电，响铃 8~15 秒，可接听 / 拒绝，超时记未接来电",
        "通话结束 / 拒接 / 未接 / 取消后，会在对应会话补一条居中通话记录（如「语音通话 · 01:23」「未接来电」）",
        "通话中按 Esc 可挂断 / 结束；底部「通话」入口会提示「通话中，请先点击挂断」；去掉旧的装饰挂机通话",
        "七个聊天框的音乐消息升级为可点击的音乐卡片：显示歌名 / 歌手，点一下直接播放这首歌",
        "快捷面板「音乐」新增「发送歌曲 / 邀请听歌」切换：选「邀请听歌」会发起一起听并发送邀请卡片",
        "一起听邀请卡片显示当前状态；TA 邀你一起听时可点「答应 / 等会儿 / 婉拒」，处理结果在卡片和音乐里同步更新",
        "一起听邀请不再额外触发普通文字自动回复，由音乐模块按概率回复；当前已有一起听或未处理邀请时无法重复邀请并会提示原因",
        "商城送礼「发到哪个聊天框」从 4 个扩到 7 个：聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信，默认仍选「聊天」",
        "动态私信 / qchat / tchat / 音乐私信收到礼物改为显示礼物卡片（图标或图片、名称、留言与「礼物」标签），暖色卡面并适配夜间，不再只显示一行文字",
        "主聊天 / 短信 / qchat / 动态私信 / tchat / 音乐私信的礼物卡片支持显示带图手作礼物的图片；各框会话预览显示「[礼物] 礼物名」",
        "快捷送礼面板与商城送礼统一发送结构化礼物消息，七个聊天框内的礼物消息都会渲染成礼物卡片并记入礼物册",
        "快捷面板「问心」新增「回答时间」：可选随机或自定义，单位可选秒 / 分钟；随机默认 1~2 秒，秒上限 3600、分钟上限 1440",
        "回答时间与桌面问心「联系人回复时间」共用并按联系人分别保存，任一处修改另一处同步显示",
        "发问心题卡后 TA 到约定时间按题型选答案回复：单选 / 判断 / 投票随机选一项，多选抽 2~3 项，文字题从字卡库抽一句",
        "问心待作答按七个聊天框各自持久保存：关闭面板或刷新后仍按时补答，同一题已答过不会重复作答，也不阻塞其他消息回复",
        "修复真机键盘弹起时七个聊天框快捷面板被键盘遮挡或内容裁切：面板与底部抽屉随键盘上移并压缩高度",
        "快捷面板「触碰」改为发出一条待回应申请：约 3.5~7 秒后按触碰设置里的同意概率判定，成功或婉拒都会在聊天里回复",
        "TA 同意触碰时会从已开启的动作里反撩回一张触碰卡（最多 5 个动作）并记入触碰记录；被婉拒时收到婉拒话术，不再触发普通自动回复",
        "快捷面板「雪迹」改为聊天内小画板：可直接写一句话或按住画板涂鸦，写好可在画板上拖动文字调整位置",
        "小画板支持写字 / 涂鸦切换，涂鸦有细 / 中 / 粗三档笔触、橡皮、撤销 / 重做 / 清空，颜色随画板主题切换",
        "小画板设置可选画板主题（雪地 / 白纸 / 牛皮纸 / 夜墨）、比例（竖幅 / 3:4 / 1:1 / 4:3 / 16:9 / 9:16）与画板大小（小 / 中 / 大），换比例会等比调整已有内容",
        "雪迹文字最多 60 字，可选字号小 / 中 / 大与颜色、或点「随手挑一句」；面板里实时预览，点「发送雪迹」才生成图片发出",
        "雪迹小画板按当前聊天框快捷面板换肤，生成的图片先转媒体库引用再发送，避免大图被聊天记录截断",
        "聊天顶栏的「搜索聊天记录」键改为默认隐藏；聊天设置（⋯）新增「搜索聊天记录」入口可直接打开搜索",
        "聊天设置 → 美化 → 顶栏 / 输入栏新增「显示顶栏搜索」开关（默认关），打开后顶栏显示「搜索聊天记录」键",
        "修复聊天顶栏联系人状态被截断：在线状态与心情放不下时在胶囊内换行显示全文，胶囊高度自适应；主聊天与查手机梦角视角同步",
        "修复 tchat / 动态私信 / 主聊天里联系人发来的表情包与图片刷新后裂图：投递落库改存可跨刷新存活的媒体引用，媒体库就绪后延迟补图",
        "失效图片 / 表情包不再留裂图空白，改为显示「图片没能显示 / 表情包没能显示」占位",
        "动态私信底栏精简：拍一拍与语音输入移入「+」更多菜单，语音项显示「语音 / 切换到键盘」并随状态切换；梦角视角只保留这两项",
        "动态私信顶栏话筒键改为打开语音 / 视频通话选择气泡，通话走新的七框模拟通话",
        "查手机新增第 15 个应用「备忘录」：位于查手机 → 小应用 → 健康旁，汇总 TA 手机里没发出去的草稿",
        "备忘录会读 TA 手机里的聊天 / 短信 / 动态 / 通话草稿，再从字卡库「查手机 → 草稿」三组（想对你说 / 没来得及发 / 编辑中）按联系人和日期补今日备忘",
        "备忘录同一天刷新内容稳定；手机创建当天从创建后几分钟起陆续出现，隔天不补旧账，也不预铺早于创建时间的记录，不写新存储键",
        "备忘录支持按分类筛选（全部 / 想对你说 / 没来得及发 / 编辑中 / 差点被发现）与点开看全文，显示来源与时间，夜间模式同步",
        "查手机小应用最后一行改为「健康 / 备忘录」两枚图标居中，尺寸与上面三列一致",
        "查手机桌面未读角标在短信 / 动态私信 / qchat / vchat / tchat / 音乐私信有新动静时实时刷新",
        "查手机 qchat / vchat / tchat / 音乐私信切换联系人时重置输入草稿、引用、面板、分页与滚动位置，退出时保存当前联系人草稿，不再串到新联系人"
      ]
    },
    {
      v: "0.4.12", d: "2026-12-31", name: "查手机四聊天框补全与滑杆防误触 · 流畅模式按模块降级",
      items: [
        "全站滑杆防误触：触屏只认横向拖动调值，上下滑动页面或轻点滑杆不再误改数值、不再误弹「已保存」；鼠标点击与滚轮照旧",
        "相机曝光补偿等滑杆双击归零在防误触后仍可用",
        "流畅模式按模块降级：言字卡 / 序字卡只对首页与聊天页容器关闭毛玻璃 / 滤镜 / 动效，其他页面保留完整效果",
        "流畅模式低配下雪迹导出 PNG / 发图改为轻量场景，雪迹画布超过 40 份自动分批挂载",
        "查手机桌面分为「聊天」「小应用」两组：聊天一组放七个聊天框，小应用放通话 / 相册 / 相机 / 浏览器 / 天气 / 收藏 / 健康",
        "查手机桌面图标显示未读角标，未开通账号的图标显示锁标与「未开通」提示",
        "查手机 qchat / vchat / tchat / 音乐私信升级：长按消息可引用 / 撤回 / 删除 / 收藏，支持表情与字卡面板、发送图片、保存草稿与分页加载",
        "查手机 qchat 可替联系人发红包 / 转账，音乐私信可分享当前播放歌曲",
        "查手机里联系人收藏的 qchat / vchat / tchat / 音乐私信消息会同步到桌面收藏，可在收藏页直接取消",
        "用联系人手机发短信或聊天消息有概率被联系人发现，弹出提示并记入手机通知",
        "联系人健康新增 qchat / vchat / tchat / 音乐私信 四类消息心率事件"
      ]
    },
    {
      v: "0.4.11", d: "2026-12-31", name: "查手机七账号与游戏扩展 · 控制中心升级",
      items: [
        "查手机新增 qchat / vchat / tchat / 音乐私信四个应用（共 14 个），支持查看并替联系人在对应聊天框发文字消息",
        "查手机七个聊天相关应用统一按联系人账号开关显示「未开通」引导，未开通的账号不能再发消息",
        "控制中心音效 / 夜间模式 / 免打扰改为点按直接切换、长按进设置；手机锁屏点按立刻锁屏、长按进设计页",
        "控制中心顶部新增流畅模式快捷开关与音量滑条",
        "控制中心新增「正在播放」音乐条（可直接播放 / 暂停）与「发现新版本」刷新条",
        "控制中心「数据」格显示上次备份距今时间，超过 7 天标红提醒",
        "控制中心右上角新增「编辑」：可上下调整格子顺序、隐藏或恢复默认格子",
        "七个聊天框快捷面板按当前聊天框换肤（vchat 微信绿 / qchat QQ 蓝 / 短信 iMessage / tchat 与音乐私信底部抽屉 / 动态私信黑X，深色同步）",
        "收藏发送面板接入 qchat / 短信 / 动态私信 / 音乐私信 / 主聊天，可直接挑选收藏字卡发送",
        "斗地主新增残局闯关 10 关（按用牌手数评星）与每日牌局连胜，AI 加入性格",
        "大富翁新增地产抵押与赎回、联系人主动收购报价与交易信任、机会 / 命运不重复牌堆与更多随机事件",
        "飞行棋新增护盾 / 连跳 / 拦截道具与棋盘皮肤，撞回对手可缴获道具",
        "迷宫新增每日固定种子挑战与连续打卡，局内可拾取火把 / 沙漏 / 接力合作道具",
        "合成大西瓜 / 2048 / 消灭星星 / 连连看新增每日任务、今日最佳与成就解锁提示",
        "后台补发队列加入跨标签锁，多标签页不再重复补发消息",
        "阅读未读接入桌面图标与系统应用角标，点击通知直达对应书并清未读",
        "后台信箱 / 商城 / 阅读 / qchat 补发在免打扰时段默认静默，离开期间的消息提供汇总条与明细",
        "tchat 聊天菜单新增「顶部搜索按钮」开关（默认关，开启后顶栏右侧显示搜索图标）",
        "流畅模式继续优化旧 iOS：雪迹记录缩略图按视口懒渲染、首页预览限 40 份、低配分帧挂载、时钟与时长等定时器降频",
        "修复主聊天刷新后自动续发重复已吐气泡、音乐补发消息时间丢失的问题",
        "修复触碰页切换联系人时头像串用、装修面板滑杆拖不动、tchat 切换联系人被遮罩拦截、梦角手机短信发不出",
        "修复音乐 / vchat / qchat / 阅读切页闪屏，以及雪迹作品在当前聊天里渲染异常"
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

  function fireVersionEvent() {
    try {
      window.dispatchEvent(new CustomEvent('yanio:version', {
        detail: { hasUpdate: !!(hasUpdate && latest), version: latest ? latest.version : '', build: latest ? latest.build : '' }
      }));
    } catch (e) {}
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
        fireVersionEvent();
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
    if (document.hidden) return;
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
    get hasUpdate() { return !!(hasUpdate && latest); },
    get latestVersion() { return latest ? latest.version : ''; },
    check: check,
    applyUpdate: applyUpdate,
    open: openNotice
  };
})();
