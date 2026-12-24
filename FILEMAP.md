# FILEMAP.md — 功能 ↔ 源文件 ↔ 归属

> 改功能前先查这里；冲突以实际文件和 `AGENTS.md` 的分工为准。

## 入口与视图

| 入口 | 内容 | 归属 |
|---|---|---|
| `index.html` | 桌面 + 站内路由（薄壳） | AI-A |
| `views/chat/index.html` | 聊天视图（iframe 内部页） | AI-B |
| `views/phone/index.html` | TA 的手机视图（iframe 内部页） | AI-C |
| `sw.js` | 根级 Service Worker：后台系统通知点击回站 + 弱网离线兜底（不接管天气 / MiniMax 等第三方） | 主线 |
| `version.json` | 版号清单（`version/build/name/date/notes`）；内测公告与更新检查读取，发版时同步改 `notice.js` 里的 APP | 主线 |

## 桌面（AI-A）

| 功能 | JS | CSS |
|---|---|---|
| 状态/存储/面板路由/注册表 | `src/home/core.js` | `src/css/home/tokens.css` `shell.css` `dock.css` `panel.css` |
| 时钟（顶栏时刻 + 面板状态栏时间） | `src/home/clock.js` | `shell.css` |
| 情侣留言卡（双头像 / @动态昵称 / 每日留言：多联系人可「换人」选跟随当前、指定联系人或每天随机一位，落款名字与抽卡联系人对齐）+ 天气（Open-Meteo 实时 / 城市搜索）+ 纪念日小组件 | `src/home/widgets.js` | `widgets.css` |
| 桌面第三页：查岗独立应用（总开关 / 查岗模式二选一：普通文字查岗（字卡库查岗文案）与雪迹查岗（雪迹作品一次发 2~3 框）；开关与概率分区说明；自动查岗间隔 / 概率、发 2~3 框概率、聊天/短信/私信渠道权重（雪迹主动作品多框外发同样生效）、多联系人权重、未回追问冷却与回复同步、查岗后偷拿手机/换状态联动概率与依赖提示；总开关关闭时暂停待回复查岗的追问/收网；雪迹外发与提醒概率在两种模式下始终可见；文字与雪迹查岗记录分栏，各自搜索 / 折叠；内部页签分开管理偷拿手机（含测试）/ 换我的状态 / 跨页转发 / 收藏，均可恢复默认；第三页入口卡实时显示当前模式与查岗开关状态，斗地主保留为同页图标） | `src/home/checkin-ui.js` `src/home/checkin.js` `src/home/relay.js` `src/home/xueji.js` | `src/css/home/checkin.css` |
| 桌面第三页：斗地主（纸白亮色牌桌，夜间深色 + 通讯录头像（我 / 联系人）；开房间后多选拉入联系人（全选 / 自由勾选，2 座按选择顺序）、邀请同意/拒绝、路人补位、叫地主/抢地主/加倍/春天反春、提示/不出/AI 记牌与思考等待、AI 速度与难度、托管、记牌器、滑选出牌/双击速出、上一手与发牌/炸弹动画、倒计时条、记牌器、AI 速度/难度/托管、超级加倍/反抢、炸弹倍数、欢乐豆与详细战绩、最近对局棋盘逐步回看、复制战报/发到聊天、邀请联系人弹窗（点击后居中多选）、系统中文语音播报（叫/抢地主、加倍、不出、牌型、炸弹/王炸、春天）与真实感卡片/爆炸音效、回礼互动与好感、赛后发聊天/自动发聊天、多标签互斥锁、强退/关房确认、字卡回应与 MiniMax 语音、独立音效音量与背景音乐；对局互动（请喝卡布奇诺 / 丢番茄 / 丢拖鞋 / 丢鸡蛋 / 送花 / 鼓掌，可选目标、飞行动画与对方回应）；WebAudio 音效与开关；牌局与房间续存 `yanio.ddz.v1`；第三页入口卡实时显示战绩和房间状态） | `src/home/doudizhu.js` | `src/css/home/doudizhu.css` |
| 桌面第三页斗地主：纯规则 / 牌型识别 / 大小比较 / 候选牌路 / 手牌强度与结构评分（`window.DDZCore`，可被 Node 测试 require；`tools/test-ddz.js`） | `src/home/ddz-rules.js` | — |
| 桌面第三页：大富翁（纸白亮色棋盘 + 夜间深色；开房间多选拉入联系人（全选 / 自由勾选，最多 3 位对手）、同意 / 拒绝 / 再邀 / 随机路人补位；20 格 6×6 外圈棋盘、四角起点 / 监狱 / 免费停车 / 巡警，10 块五组颜色地产 + 2 座车站、所得税、机会 / 命运；平衡参数：初始 ¥3000、经过起点 +¥500、所得税 ¥500、租金倍率 ×6、车站 ¥700 / ¥1600；掷骰子移动、买地 / 升级 / 租金 / 集齐同组 ×1.5 / 车站租金、破产转移地产、监狱暂停一回合、随机事件、全随机联系人行动（仅随机数决定买地 72% / 升级 60% / 抽卡等概率，不做策略判断）、玩家手动买地 / 升级弹选、点地块详情（逐级租金 / 同组进度）、自己回合内升级与变卖、缺钱筹钱弹层（卖地 60% 回收 / 支付 / 宣布破产，联系人随机卖地兜底）、棋子逐格移动与落地提示 / 到达高亮、快速模式（机器人 200~300ms、动画压缩、移动中点击跳过）、结算联系人随机感言 + 发到聊天 / 赛后自动发聊天、多标签互斥锁、音效开关、战绩与最近 20 局、复制战报、房间 / 对局续存 `yanio.monopoly.v1`） | `src/home/monopoly.js` | `src/css/home/monopoly.css` |
| 桌面第三页大富翁：纯规则 / 棋盘与 20 格位置 / 买地升级逐级租金（×6）/ 车站 / 扣款破产 / 卖地 60% 回收与自动随机筹钱 / 事件需付款与缺钱延迟 / 随机事件 / 联系人随机行动判定 / 回合与监狱（`window.MonopolyCore`，可被 Node 测试 require；`tools/test-monopoly.js`；平衡模拟 `tools/simulate-monopoly.js`） | `src/home/monopoly-rules.js` | — |
| 桌面第三页：指南针（默认「TA 方位」：自定义模拟指南针——8 方向指针 + 距离感 + 感知强度、「感知一下」重掷、问 TA 一声「你在哪？」发聊天并延迟回位置、自动换位开关与模拟参数（时间区间 / 到时换位概率 / 触碰彩蛋 / 方向无法判断 / 就在身边概率均可调）、位置时间线按日切换与条数、多联系人在应用内切换，按联系人存 `yanio.compass.v1`，不接 GPS / 不联网；「磁北」页签：纸面罗盘表盘 + 实时方向（`deviceorientationabsolute` / iOS `webkitCompassHeading`，权限申请、平滑旋转；无传感器 / 未授权 / 检测超时自动切手动拖盘或滑杆、回正北、重试；不写存储键） | `src/home/compass.js` | `src/css/home/compass.css` |
| 桌面第三页：阅读（本地导入 TXT / MD / HTML / EPUB / PDF，书内容存 IndexedDB `yanio-reading`；沉浸式阅读页（隐藏外层面板栏、极简顶栏、点中间显隐工具、左右点击 / 滑动翻页、下拉回书架、可拖进度条、页边未读纸条、顶栏一起读头像堆叠）；书架（轻量顶部、正在读进度环卡、书籍封面多排版变体、读完印章、空书架上传区、本周 / 累计阅读时长）；一起看（联系人状态卡、书里消息纸页边注）；设置分两层页签（阅读：实时预览 / 字体卡片 / 五主题；一起看：概率与同步）；目录侧栏（全书搜索 / 目录 / 书签 / 笔记分段）；分页阅读（CSS 多栏翻页、触屏滑动、键盘左右 / 空格）、目录、全书搜索高亮、书签 / 笔记与导出 TXT、字号 / 行距 / 系统默认或自行上传本地字体（TTF/OTF/WOFF/WOFF2/TTC 取首款，30MB 上限，仅用于阅读正文、离开阅读即卸载）/ 纸白·米黄·护眼·夜间主题 / 页边距；TXT 自动识别 UTF-8 / UTF-16 / GBK 并按章节标题或长度分章，Markdown 转 HTML 分章，EPUB 解析 OPF / spine / 目录并内嵌图片，HTML 清洗脚本外链，PDF 走浏览器内置阅读器；邀请联系人一起看（同意 / 婉拒，可再邀，同意率 / 主动消息概率与间隔 / 回复概率可在阅读设置调），同意后联系人按概率在书里主动发消息，用户也可在书里聊天并收到回复，可选把书里消息带书名同步到对应联系人聊天（默认关）；元数据 / 进度 / 邀请 / 消息存 `yanio.reading.v1`） | `src/home/reading.js` | `src/css/home/reading.css` |
| 桌面第三页阅读：纯解析 / 编码识别 / TXT 与 Markdown 分章 / 进度换算 / 邀请概率 / 书里消息文案 / 设置归一（`window.ReadingCore`，可被 Node 测试 require；`tools/test-reading.js`） | `src/home/reading-rules.js` | — |
| 桌面装修（长按桌面 / 图标 / 小组件：壁纸、组件图片、自定义图标、透明度与颜色；装修模式里直接拖动图标排序、跨页、宫格 ↔ 底栏对调，排列存 `yanio.decor.v1` 的 `layout`；风格页可上传全局字体（TTF/OTF/WOFF/WOFF2/TTC 取首款，30MB 上限），选择系统默认或已上传字体、移除字体，全局字体只作用于界面 UI，不进入阅读器） | `src/home/decor.js` | `decor.css` |
| 控制中心（顶栏下拉 / 点横条，12 格：音效 · 来电铃声 · 后台保活 · 通知弹窗 · MiniMax 语音 · 桌面美化 · 手机锁屏 · 信息诊断 · 夜间模式 · 全屏模式 · 免打扰 · 数据；音效/铃声按事件分开并支持自定义音频，保活走切后台的静音 WebAudio，通知分「桌面前台横幅 / 后台系统通知（Service Worker）」且默认都开，MiniMax 直连 t2a_v2，免打扰按 23:00–07:00 三档，诊断含能力自检 + 屏幕诊断（视口 / 安全区 / 横向溢出 / 键盘 / 屏幕测试图），写 `yanio.system.v1`） | `src/home/control.js` | `control.css` |
| 夜间模式深色档（桌面纸卡 / 小组件 / 面板 / 控制中心；开关写 `yanio.system.v1`） | `control.js` | `night.css` |
| 我的锁屏（自己的锁屏：真实手机布局（状态栏 / 居中锁标·日期·大时钟 / 玻璃小组件 / 通知卡 / 底部圆钮与 Home 条，桌面宽屏居中手机框）、8 套壁纸与上传/压暗/模糊、时钟字体（系统/衬线/等宽）与连续字号、一句话、通知、左右快捷键可选相机/相册/聊天/短信/无、4 位密码（内测口令兜底）；设计页带实时小预览，全屏预览 / 立刻锁屏，写 `yanio.system.v1` 的 `lock`） | `src/home/lockscreen.js` | `lockscreen.css` |
| 动态（含私密账号、发帖「仅联系人可见」、多联系人私信列表与会话顶栏切换联系人、私信顶栏「语音通话」装饰挂机通话、每位联系人独立动态资料（@用户名/背景/简介）与私信头像读取各自通讯录头像、TA 截图卡片＝按来源画原生 UI（聊天 / 短信 iMessage / 私信黑X）+ 我的美化与在线状态快照，可再存进 TA 相册；私信表情按钮打开与聊天同源的四类表情包页，标题行分组 chips（超 8 组可搜索选分组）、emoji 可切小气泡/大表情，点选真发送；头像/昵称可点进主页，联系人主页与「编辑资料」写 `yanio.x.ui.v1` 的 `handle/banner/bio`） | `src/home/moments.js` | `moments.css` |
| 动态社交（联系人主动发圈 / 点赞评论 / 截图发动态，读动态设置；正常发圈按概率从「发动态字卡（字卡库查手机→动态）」或「聊天字卡（reply.* + 自行添加主字卡）」抽文字，并按概率从「字卡库 → 聊天 → 表情包 / 图片」随机取多张配图（`photos`，旧 `photo` 保留首张）；截图配文同样按概率抽两类字卡，都没命中用「动态 · 截图配文」（系统预设 + 自行添加），截图动态可拆成多张截图卡（`shots`，旧 `shot` 保留首张）并按概率追加同源多图；所有相关字卡（含兜底系统卡）被关闭时不硬发并提醒用户添加字卡或检查开关；联系人发的动态按概率过一阵隐藏/删除＝写 `hidden/hiddenMode/hiddenAt` 软隐藏，用户侧不显示、TA 手机仍可见；`H.social.testPost` 供设置页立刻试发） | `src/home/social.js` | — |
| 字卡库（系统预设 + 自行添加，自行添加分【公用字卡】/【专属字卡】：公用存 `yanio.materials.v1.public` 与状态/心情原键，专属存当前联系人素材库与 `<状态键>.<charId>`，旧单联系人素材首次升级迁入公用；顶部页签分聊天（主字卡 / 颜文字 / emoji / 表情包 / 图片 / 拍一拍 / 语音）/ 触碰（触碰动作 / 触碰留言）/ 顶部栏 / 查手机，接龙词库为问心内置功能不在字卡库显示，常规添加面板、顶部栏状态/心情与「全屏批量」均支持一行一个整段粘贴导入、自动去重提示与「小字」紧凑显示；查手机含草稿 / 浏览器 / 动态 / 相册 / 已读不回原因 / 查岗，其中「查岗 · 查岗文案」系统预设 19 张 + 自行添加，按分组 开场查岗 / 未回追问 / 收网反馈 供独立查岗与雪迹查岗读取（无分组自建默认开场，可单张开关 / 整组开关，添加时可选分组）；顶部栏的聊天状态与心情字卡（系统预设 + 自行添加）均可设单卡权重 0–100 并参与抽取，权重覆盖存 `yanio.status.disabled.v1`；自行添加字卡（聊天 / 顶部栏 / 查手机全部类别）均支持 ✎ 单张编辑：文案与分组、查岗分组、已读不回双方文案与信号阻挡、相册名称备注、图片 / 语音显示名称、顶部栏图标与权重，改名自动迁移停用状态；图片字卡链接导入的 data URL 自动转 IndexedDB ref） | `src/home/cards.js` | `cards.css` |
| 收藏（我收藏：聊天/短信/私信/动态；查手机联系人收藏按 TA 收藏我发的 / TA 收藏自己的分开，消息与动态分开显示，可取消收藏并跳到来源） | `src/home/favorites.js` | `favorites.css` |
| 相册 | `src/home/album.js` | `album.css` |
| 统计（从本机聊天与通话记录现算：概览 / 时段 / 字卡 / 收藏 / 通话 / 时光线；含相处天数、消息比例与类型构成、24 小时与星期分布、近七天、字卡榜、emoji / 常用字、收藏列表、通话统计与里程碑） | `src/home/data.js` | `data.css` |
| 存储与数据（查看存储占用 / 最近备份时间 / 完整备份导入导出 / 清空；进站超过 7 天未导出弹备份提醒（`yanio.backup.v1`）；控制中心「数据」入口） | `src/home/storage.js` | `data.css` |
| 设置（形象 / 回复 / 主动 / 动态四页签；查岗已独立为桌面第三页应用。回复/主动/动态页顶部可切换要编辑的联系人，各联系人配置独立存 `byContact.<charId>`；形象＝我的名片全局一份 + 切换联系人编辑该联系人独立名片（昵称/头像/昵称库/头像库，存 `contactCards.<charId>`）+ 我/TA 自动轮换（`yanio.chat.style.v1`）；回复＝节奏（聊天/短信/私信可统一或分开）+ 回不回/怎么说/余韵；主动＝TA 按概率、闲置与等待先开口；动态＝TA 发圈/回应/内容/内容字卡与配图概率/截图/隐藏删除） | `src/home/settings.js` | `settings.css` |
| 通话 + 通话浮层（通讯录列表：我的名片可直接改我的昵称；多联系人可新增（同时默认创建聊天档案 + 动态私信会话并弹窗提示账号已创建）/ 切换当前 / 删除，联系人详情可改通讯录昵称（提示抢手机显示这个名字）与头像 / 拨号（双音按键音）/ 语音视频 · 按住说话或模拟发送 · 40 个表情分全部/最近/常用/情绪/动作并会互动 · 通话消息回看与语音气泡回放 · 通话中不可收起/按 Esc/浏览器返回或刷新，仅红色挂断关闭 · 双方模拟话费余额按秒扣费（¥0.50/分钟）、低余额倒计时提醒、结束摘要与充值弹层（固定档位/自定义/记住上次，`yanio.call.credit.v1` / `yanio.call.prefs.v1`，多联系人各自独立存 `byContact.<charId>`）· 联系人电子音：仅桌面底部导航栏通话右上角「音效」弹层（默认关 / 电子音·机器人·对讲机·8-bit 预设 / 音调·语速·电子感·失真·颤音·音量滑块 / 试听 / 恢复默认，按联系人存 `voice`；联系人回话与语音气泡回放都走本地 Web Audio 合成电子音，语音内容仍为模拟音节、真实录音经电子滤镜变声，不联网不用 MiniMax）· 白天纸白/夜间深色） | `src/home/calls.js` | `calls.css` `calls-overlay.css` |
| 短信（和当前联系人的单线会话，多联系人时顶栏可切换；顶栏「语音通话」装饰挂机通话；表情面板标题行分组 chips，超 8 组走可搜索「选分组」弹层、表情两本书 tab 按来源取字卡、emoji 可切小气泡/大表情；联系人回话抽到 emoji 字卡时按回复设置 `bigEmoji` 概率发大表情；长按消息引用 / 复制 / 收藏 / 转发，收藏写 `fav` / `taFav` / `taSelfFav`，引用随消息存 `quote`；MiniMax 开启时 TA 文字气泡带常驻矢量朗读键、长按菜单补「朗读」，关闭面板停播） | `src/home/sms.js` | `sms.css` |
| 桌面拍一拍浮层（短信 / 私信共用；两本书 tab 选动作卡、发送效果 std/raw/subj/tpl、按分组绑定、现写卡存自行添加；落库 `kind:'poke'` 由调用方完成，`H.openPoke({me,peer,send})`） | `src/home/poke.js` | `poke.css` |
| 联系人（多联系人：通讯录注册表 → 聊天 / 短信 / 私信 / 查手机 / 偷拿手机 / 查岗；每个联系人独立聊天档案、号码、手机数据与字卡专属池） | `src/home/contacts.js` | — |
| 跨页转发 / 监视（聊天 ↔ 短信 · 私信） | `src/home/relay.js` | 桌面第三页「查岗」→ 转发页签 |
| 普通文字查岗与雪迹查岗调度（桌面第三页「查岗」；check.mode=text 走字卡库查岗文案，check.mode=snow 调 YanioSnow.checkStart 生成雪迹作品；两种模式待回复互锁，间隔 + 概率自动发起 / 手动「让 TA 查岗」/ 多联系人权重选择与独立待回复 / 渠道权重 / 联动概率 / 旧的无 contactId 待回复记录直接收尾不跨联系人扫描 / 1~3 框同一开场 / 追踪首次回复并同步回复 / 未回追问一次 / 收网反馈 / 偷拿手机与换状态联动 / 最近记录；文案读字卡库「查岗 · 查岗文案」已启用字卡（系统预设 + 自行添加，按分组），不写死模块，不报在哪个框；文字配置与记录复用 `yanio.relay.v1` 的 `check/checks`，雪迹记录读 `yanio.snow.v1` works.checkInfo；界面在 checkin-ui.js） | `src/home/checkin.js` | `checkin.css` |
| 浏览器（站内搜索 · B 站官方播放器/一起看弹幕聊天 · 可发给 TA） | `src/home/browser.js` | `browser.css` |
| 相机 | `src/home/camera.js` | `camera.css` |
| 桌面未读角标（聊天 / 动态 / 短信图标右上角数字，按联系人独立已读水位求和；聊天 / 短信 / 私信切换联系人菜单同源显示各联系人未读条数；已读位置只写 `yanio.x.ui.v1`，动态的已读由 `moments.js` 提供） | `src/home/badges.js` | `shell.css` `dock.css` `panel.css` |
| 桌面分页（整页滑动：第一页＝留言卡 + 天气/日历 + 8 应用；第二页＝动态主页卡 + 2×2 应用（雪迹/问心/触碰/心跳）+ 联系人收藏卡；左右滑动与圆点切换；保留 `#apps` 与 `data-app` 供路由、装修、角标查询） | `src/home/pager.js` | `shell.css` `page2.css` `night.css` `widgets.css` `mobile.css` |
| 桌面第二页小组件（顶部动态主页卡：读动态「我」的昵称/@用户名/头像/简介/帖子/关注/关注者 + 右上「私信」信封按钮直达动态私信列表，卡片点击落到动态用户主页；中间向日葵卡：日期/当日一句 + 矢量向日葵（轻摇动画、点击换句旋转）；右下联系人最新收藏卡：读聊天 `taFav`，多联系人时按联系人各取最新收藏全部显示，点击直达查手机 → 收藏；三张卡同第一页小组件支持装修：装修模式预览卡、上传背景图、整卡不透明度、白纱蒙版；不写新存储键） | `src/home/page2.js` | `page2.css` |
| 问心 · 多互动室（桌面独立应用，外壳仿触碰/雪迹：全高滚动区 + 底部导航三标签「互动室 / 记录 / 设置」，面板 body 去边距；首页＝页头 + 当前互动室卡片 + 进入互动室 / 结束并新开 + 新开互动室 / 互动室列表 + 历史记录入口；每间互动室独立保存题卡与记录，默认联系人一直在座（设置里可加/删其他联系人、改轮流或一起、设置联系人回复时间：随机区间/固定时间，秒或分钟）；互动室列表可切换当前互动室、回看已结束（只读）、重新打开、删除（有记录的只从列表隐藏，历史记录在「记录」页保留并可回看，空室移除）；「记录」页汇总所有互动室题卡（含已删除），带 全部/进行中/已结束 分段筛选与最新/最早排序；互动室页顶部可回首页 / 设置 / 结束并新开（旧室收为 done，新室复制在座联系人）；写一张题卡 → 选十种题型之一 → 联系人当场抽卡翻牌作答 → 结果自动保存并列入记录时间线（再抽一次＝新增一条、删除单条）；未答完的题卡在顶部提示继续回答；本地 `yanio.wenxin.v1`，不接 AI、不分析语义、不自动发聊天） | `src/home/wenxin.js` | `wenxin.css` |
| 雪迹（桌面第二页独立应用：雪地画布 / 用户写字与自由绘画 / 画板比例（竖幅 9:13、3:4、1:1、4:3、16:9、9:16）与画板大小（小/中/大）每块雪地独立可选，切换比例时已有作品等比重排，联系人新作按内容自动选合适画布并在合理比例里随机挑一块 / 联系人随机创作（字卡三来源：字卡库系统预设聊天、字卡库自行添加聊天（均不含图片/表情包/语音）、雪迹单独文字库）+ 40 种预设 SVG 图案（按可爱/自然/冬日/简单分类可开关）/ 联系人代码随机线条（9 类基础线型随机组合、可 1-2 笔+点缀）/ 随机机制设置（线条占比/类别/联系人自选/最近去重）/ 雪地列表切换与空雪地删除 / 布局网格避让与拥挤提示 / 作品搜索、按雪地筛选、导出 SVG/PNG、存相册 / 主动与回应概率及冷却 / 作品消息卡与未读 / 记录 / 设置 / 用户与联系人都能发送作品，按概率随机发到聊天 / 短信 / 动态私信；仅当查岗模式为雪迹且总开关开启时（check.mode=snow && check.on）才发 1~3 个框（>1 个进入雪迹查岗，其余框标 fwd 查岗转发；查岗追踪首响、可选同步回复、收网反馈、按冷却追问一次并联动 check.linkStealPct/linkStatusPct；收网/追问共用 YanioCheck 文案，记录在查岗应用分栏显示）并可能发动态；聊天/私信/动态里的雪迹图片按原比例完整显示；纯代码随机不接 AI，结构化存 `yanio.snow.v1`；未读角标挂桌面图标） | `src/home/xueji.js` | `xueji.css` |
| 触碰（桌面第二页独立应用：主页面「TA 怎么碰我」＝回放联系人每次触碰的动作字卡 / 留言大卡片，可翻更早 / 更近一次、点开全部动作字卡高亮本次所用，「让 TA 碰碰我」按用户设置的按钮间隔（分钟，0 不限）与成功概率触发；下方 TA 碰我时间线按日期分组、可搜索（含状态 / 回复 + 命中数） / 分批加载，跨年显示年份；右侧入口向联系人申请（动作最多混合 5 个、已选胶囊可跨分组移除，+ 一张留言字卡）与动作字卡页；内置 76 张动作字卡放在字卡库独立分类「触碰动作」（系统预设可单独开关，可自行添加动作卡：支持对我的说法 / 对TA的说法 / 申请核心短语 / 申请问法模板、同名覆盖确认与编辑；按拍抚 / 牵手 / 照顾三类显示不同图标动效 + 混合副类别徽章，含 40 张「亲密」情侣触碰动作（亲吻 / 拥抱 / 牵手 / 抚摸）），留言字卡独立在字卡库「触碰留言」分类（48 张预设 + 可自行添加，含 16 张情侣留言），联系人的留言卡可连续多轮回复（多行输入、草稿保留），每条回复按设置概率延迟触发联系人回复或显示「TA 这次没回复」，回复从「触碰留言」＋字卡库「聊天」主字卡 / 颜文字 / emoji 当前开启字卡完全随机抽取，结果未读计入角标；动作字卡页与申请面板按 亲密 / 常用 / 小互动 / 亲近 / 照顾 分组筛选（申请面板默认落在亲密分组）（动作卡页另有全部 / TA 用过 / 我选过 / 已关闭），双方可同时保留多份待回应申请（主页全部列出、可逐条同意 / 婉拒，申请可连续提交、联系人主动不因待回应暂停），离线错过主动最多补 8 次（历史补算标已读），弹层焦点圈定 / 归还且背景 inert；记录页可搜索动作 / 留言 / 回复 / 状态并带命中计数，设置里可把旧自行添加文字卡迁移到「触碰留言」，自定义留言可编辑；离线补算带标记提醒，时间线直出上限 120 条后引导记录页，清空同时重置主动与按钮冷却；主动冷却与概率设置（含联系人申请动作数区间 reqMin/reqMax 与直接触碰动作数区间 touchMin/touchMax，均 1～5 可调；待回应联系申请上限 8 份，达上限暂停联系人新主动），我的待回应申请可在主页 / 记录里修改或撤回，记录筛选、未读角标、通知路由；独立实时现场「TA 正在碰我」：不读写记录，只从当前开启的动作字卡里按触碰动作数区间实时抽动作、循环演绎此刻怎么碰你，可点「换一组动作」，关闭 / 切页即停；主页面顶部独立入口，记录 / 字卡 / 设置页顶部有实时入口，主页大字卡仍展示最近一次记录（翻看较早记录时显示「回到当前」）；纯随机不接 AI，写 `yanio.touch.v1`） | `src/home/touch.js` | `touch.css` |
| 心跳（桌面第二页独立应用：把查手机「健康」的 TA 心率模型搬过来重新设计（今日心跳 / 最心动一刻 / 24h 曲线 / 波动记录，与手机健康同源同种子）；新增「TA 感知的你」：与 TA 的心跳同一套机制、只由对方动作带动——按 TA 发来的消息 / 短信 / 私信、TA 的动态与评论推测用户心率（用户自己发的消息不触发），大字显示 TA 认为用户此刻的 BPM，并给出实际推算、偏差与感知曲线（实线感知 / 虚线实际）、感知记录；不写新存储键，读 `yanio.chat.v1` / `yanio.glass.home.v1` / `yanio.phone.v1.<id>`，同一天刷新稳定） | `src/home/heartbeat.js` | `heartbeat.css` |
| toast / 返回键 | `src/home/toast.js` `back.js` | `toast.css` |
| 内测公告（桌面纸卡公告 / 顶栏「公告·新版」胶囊 / 版号 / 检查与拉取更新 / 内测口令门；读同源 `version.json`，写 `yanio.beta.v1`；当前日期版本在 `notice.js` CHANGELOG，更早历史按需加载 `notice-history.js`） | `src/home/notice.js` `src/home/notice-history.js` | `notice.css` |
| 站内视图 | `index.html` 末尾路由段 | `views.css` |

## 聊天（AI-B）

| 功能 | JS | CSS |
|---|---|---|
| 外壳/消息流/输入/回复引擎/键盘（含浏览器分享的网页卡 `kind:'card'` + `url`；文字里的网址自动出链接卡，点开走站内浏览器；语音按住真实录音 → `audio` 存 IndexedDB；撤回＝按概率收回刚回的那条；TA 偷用我手机发消息时落在右边并标「由 TA 发送」；顶栏联系人胶囊旁「语音通话」向顶层请求装饰挂机通话，梦角视角与预览隐藏） | `src/chat/core.js` | `base.css` `shell.css` `messages.css` `composer.css` |
| 顶栏多联系人切换（`src/chat/contact-switch.js`，联系人多于 1 位时显示，切换会换当前联系人聊天档案并重载） | `src/chat/contact-switch.js` | `topbar.css` |
| 顶栏 + 联系人和我的在线状态/心情（每位联系人与「我」各自独立状态 / 心情 / 历史）；点顶栏头像/状态字打开状态面板，可用联系人的状态/心情字卡或手动输入换我的状态；梦角按设置概率直接换/申请换；面板内可查看当前联系人的 / 我的在线与心情历史记录（按全部 / 在线 / 心情筛选）；联系人自己换状态会在聊天出「把自己的状态改成了」系统提示 | `src/chat/status.js` | `topbar.css` |
| 拍一拍（点聊天左侧联系人消息头像或输入栏「拍」键开半屏浮层，空聊天也能用，聊天仍可见；按序字卡口径：顶部「系统预设字卡 / 自行添加字卡」两本 + 书内分组 chips + 两列卡片同时预览发出去的样子，第一条固定「只是拍一拍」，底部现写存入/拍，发送效果四档（标准/原文/加名字/自定义模板）并可按分组单独绑定念法；拍一拍按 `kind:'poke'` 落库并在 core 回复队列里让 TA 回话） | `src/chat/poke.js` | `poke.css` |
| 消息星标（我收藏 / TA 收藏；按 `fav.msgMinePct/msgSelfPct` 概率排期，`taFav` 收藏我发的、`taSelfFav` 收藏自己发的） | `src/chat/favorites.js` | `favorites.css` |
| 聊天设置（昵称/头像/背景/气泡；布局含时间轴显示开关、三种样式与时分/精确到秒精度（同时作用于时间轴胶囊与消息时间）、同段合并、消息间距；「美化」页顶部与气泡区各嵌一份真实聊天页预览（`?preview=1` 只读：不跑回复/定时写入/交互，外观写入靠同源 storage 与主动刷新跟随），另有全屏真实预览；预设气泡已移除，改为自选颜色 + 气泡 CSS + 「恢复默认气泡」） | `src/chat/settings.js` | `settings.css` |
| 聊天夜间深色档（读 `yanio.system.v1` 的 night，入口脚本挂 `html.night`） | — | `night.css` |
| 消息长按：引用 / 复制 / 收藏（多选）/ 图片存相册 / 转发 / 撤回 / 删除；联系手机视角收藏按发送人写 taFav / taSelfFav | `src/chat/actions.js` | `actions.css` |
| 消息常驻播放键（MiniMax 启用且设置开启时 TA 文字消息气泡右下角常驻矢量播放 / 停止键，点击朗读 / 再点停止；长按菜单「朗读」保留） | `src/chat/voice.js` | `voice.css` |
| 表情半屏浮层（左侧四类：颜文字 / emoji / 表情包 / 图片；右侧标题行显示当前分类全部分组 chips，超过 8 组收成「选分组」弹层可搜索；emoji 可切换小气泡 / 大透明表情发送；点选直接发送） | `src/chat/stickers.js` | `stickers.css` |
| 梦角视角（`?pov=ta`：复用原生聊天页、左右换边、顶栏换成梦女；保留原生输入栏；右上角「草稿」抽屉，内容从字卡库抽取；发消息存 `from:ta + viaPhone`；梦女聊天里仍算联系人账号并标「由联系人发送」，梦角手机里算用户发的并标「由用户发送」；有概率被抓包） | `src/chat/pov.js` | `pov.css` |
| 聊天菜单 / 空状态 | `core.js` | `menus.css` |

## 手机（AI-C 外壳 / AI-D 应用）

| 功能 | JS | CSS |
|---|---|---|
| 手机数据（相册 / 搜索记录 / 通话 / 通知；动态与短信直接读桌面同源数据） | `src/phone/data.js` | — |
| 原生桌面页宿主（在手机 iframe 里为桌面 `moments/sms/calls/album/browser/favorites/poke` 注入最小 `Home` 适配：同源读写 `yanio.glass.home.v1` / `yanio.chat.v1`、`pov='ta'` 联系人视角、storage 同步转本地事件、`H.identity` 联系人视角身份对调、`povAlbum`/`povCalls`/`povBrowserList`/`povSearch*` 手机数据适配、`forwardToChat` 联系人转发；窗口名与相机宿主分开，手机应用从 `YanioPhoneHome` 调 `openPanel`） | `src/phone/home-host.js` | — |
| 锁屏（多联系人时进入前先选看谁的手机、锁屏可再切换；申请看手机 / 偷偷进入双入口 + 衬线大时钟 / 通知 / 心率胶囊（点开半屏心率页）/ 相机·相册底键）/ 桌面（10 个应用、三列，健康单独一行居中）/ 路由 / 手势 | `src/phone/ui.js` | `src/css/phone/shell.css` `app-health.css` |
| 聊天数据层（无 UI，供手机读 chat） | `src/phone/chat-data.js` | — |
| 启动/打开手机/返回桌面 | `src/phone/boot.js` | — |
| 应用注册表 | `src/phone/apps/registry.js` | — |
| 应用共用小工具（桌面/短信/通话同源读取、时长格式化、媒体地址） | `src/phone/apps/shared.js` | — |
| 聊天（嵌入原生聊天页 `views/chat?pov=ta`；可用梦角手机的原生底栏给自己发消息，消息显示为梦角发的；抓包事件写回手机通知/草稿） | `src/phone/apps/chat.js` | `phone/shell.css` + `chat/pov.css` |
| 短信（直接复用桌面原生 `src/home/sms.js` + `pov='ta'` 联系人视角：同一套 iMessage UI / 表情面板 / 字卡 / 拍一拍 / 链接卡；手机顶栏显示对面用户昵称；从梦角手机发出的短信存 `from:them + viaPhone:1`，左右镜像；原生页铺满手机屏） | `src/phone/apps/sms.js` | `app-sms.css` + `home/sms.css` |
| 动态（直接复用桌面原生 `src/home/moments.js` + `pov='ta'` 联系人视角：完整黑X 页面（主页/搜索/通知/私信/我）、发帖 / 点赞评论 / 资料 / 设置，联系人自己隐藏或删除的动态仍可见并带「已隐藏 / 已删除」标记；联系人自己的点赞/书签/已读单独记在 `yanio.x.ui.v1.pov`，不改用户状态） | `src/phone/apps/moments.js` | `home/moments.css` + `native-pages.css` + `native-night.css` |
| 通话（直接复用桌面原生 `src/home/calls.js` + `pov='ta'` 联系人视角：最近通话/通讯录/拨号键盘、通话浮层与表情、话费余额与充值、通话记录编辑/回看；机主=联系人、对面=用户，身份读写与话费按视角对调，记录写回 TA 手机 `d.calls`，桌面拨出记录只读合并并把说话人镜像；通话中拦截 Esc / 关闭手机 / 底部横条） | `src/phone/apps/calls.js` | `home/calls.css` + `home/calls-overlay.css` + `native-pages.css` + `native-night.css` |
| 相册（直接复用桌面原生 `src/home/album.js` + `pov='ta'`：TA 手机相册/截图/字卡图/聊天图分类浏览、添加/链接导入/批量管理/滤镜裁切/查看器；额外保留「字卡 +1」与查看器「转发给我 / 存进我的相册 / 保存图片」，分类删除持久写 `photoCats`、`albumDeleted` 只保留现存派生图，改动写回 TA 手机相册/截图） | `src/phone/apps/album.js` | `home/album.css` + `native-pages.css` + `native-night.css` |
| 相机（用桌面原相机兜底；黑画面自动切模拟取景，可导入图片；照片只存梦角相册，可分享给梦女；返回条对齐桌面相机深色 panel-bar） | `src/phone/apps/camera.js` | `app-camera.css` |
| 浏览器（直接复用桌面原生 `src/home/browser.js` + `pov='ta'`：原生纸卡浏览器壳 + 联系人手机搜索记录 + 本地页面摘要，不联网；搜索会以联系人视角记进手机搜索记录） | `src/phone/apps/browser.js` | `home/browser.css` + `native-pages.css` + `native-night.css` |
| 天气（每次打开完全随机，可换一个） | `src/phone/apps/weather.js` | `app-weather.css` |
| 收藏（直接复用桌面原生 `src/home/favorites.js` + `pov='ta'`：联系人手机收藏 `taFav` 的纸卡收藏页，按联系人名字显示谁说/谁收藏，取消收藏、点卡片回聊天） | `src/phone/apps/favs.js` | `home/favorites.css` + `native-pages.css` + `native-night.css` |
| 健康（TA 的心率：今日静息基线 + 24h 曲线 + 当前 BPM / 状态；峰值按今天的聊天 / 短信 / 私信 / 通话 / 动态 / 察觉被翻手机事件叠加，角色 + 日期做种子，同一天稳定不写新存储键；锁屏心率胶囊与半屏页共用同一模型） | `src/phone/apps/health.js` | `app-health.css` |
| 手机屏内的 × 关闭键（锁屏 / 桌面 / 应用右上角；聊天与看大图让位给应用自己的顶栏） | `ui.js` `boot.js` | `app-*.css` 之外的 `shell.css` |
| 手机夜间深色档（读 `yanio.system.v1` 的 night，入口脚本同时挂 `html.night` + `body.night`，原生纸卡页复用桌面 `home/night.css`，外壳/短信/动态/通话再走 `native-night.css`） | — | `src/css/phone/night.css` `home/night.css` `native-night.css` |

> 2026-12-14 起查手机只保留上面 9 个应用；备忘录 / 日历 / 音乐 / 购物 / 文件 / 设置（含素材管理）已停用，文件移到 `_legacy/phone-retired-20261214/`。2026-12-15 新增第 10 个「健康」（TA 的心率），锁屏同步加心率胶囊。
> 字卡库「查手机」分组同步只留 4 类：草稿 / 浏览器 / 动态 / 相册（`src/shared/materials.js` 的 `PATHS`、`APP_ORDER`、`APP_META`）；通话、收藏、聊天、短信、相机、天气都走真实数据，不再收字卡。

## 共享层（主线）

| 文件 | 职责 |
|---|---|
| `src/shared/bg-timer.js` | 后台定时器兜底：把 >=250ms 的 `setTimeout` / `setInterval` 交给内联 Web Worker 计时，绕开隐藏页面定时器节流（回调仍回主线程），Worker 不可用自动退回原生定时器 |
| `src/shared/config.js` | 刷新数量、概率、上限 |
| `src/shared/util.js` | DOM/时间/随机/哈希/转义 |
| `src/shared/recordkit.js` + `src/css/shared/recordkit.css` | 全站记录/历史页共用：时间段折叠（今天/近 7 天/本月/更早，展开后按日期分组，内存折叠状态）+ 多条件精确搜索（空格 AND、`"精确短语"`、`-排除词`、日期范围、命中数、`<mark>` 高亮，防 XSS）；`Y.recordkit` |
| `src/shared/heart.js` | 心率区间 / 权重 / 状态文案（`Y.heart`）：聊天消息旁心跳与 TA 手机「健康」共用一份 |
| `src/shared/deco-call.js` + `src/css/home/deco-call.css` | 装饰挂机通话（与底栏「通话」分开）：聊天 / 短信 / 私信各自的装饰通话，顶层浮条按当前屏幕范围贴在顶栏下方，可同时挂多条（不同场景 / 联系人各自一条），只计时 + 挂断，不扣话费、不占麦、不拦切页；聊天 iframe 走 `postMessage` 请求，`sessionStorage` `yanio.deco-call.v1` 刷新续上；`YanioDecoCall.start/end/list` |
| `src/shared/store.js` | localStorage + IndexedDB 封装、导入导出（运行期 `localStorage` 由 `idb-storage.js` 接管写 IndexedDB） |
| `src/shared/contacts.js` | 多联系人共享层：`yanio.contacts.v1` 注册表（默认联系人沿用旧 `ta`，通讯录新增/改名/删除/切换）、当前联系人聊天档案与 `yanio.chat.v1.archive.<charId>` 对调、按联系人覆盖 `store.identity` 的昵称/头像、`Y.contacts` API 与跨窗口同步 |
| `src/shared/idb-storage.js` | 全站 IndexedDB 键值层（`yanio-state` / `kv`）：旧 localStorage 首次迁移并清理原生键，内存缓存 + 同步 Storage 外观，批量事务写入 + `YanioStorage.flush()`，BroadcastChannel 跨标签/iframe 同步并派发 storage 事件；不可用/超时自动退回 localStorage |
| `src/shared/art.js` | 程序化照片/壁纸/封面 SVG |
| `src/shared/materials.js` | 内置素材池（含「动态 · 截图配文」分类）、TXT/图片导入 |
| `src/shared/reply.js` | 回复设置默认值、归一化与读写（`yanio.reply.v1`）；偷拿手机的选词（字卡 / 我发过的 / 转发）；收藏概率 `fav` 归一化 |
| `src/shared/status-config.js` | 状态设置（梦角换我状态 / 申请我换）默认值、归一化与读写（`yanio.status.cfg.v1`） |
| `src/shared/moments-config.js` | 动态设置默认值（言字卡朋友圈设置口径、发圈 / 截图配文字卡来源概率与配图概率）、归一化与读写（`yanio.x.social.cfg.v1`） |
| `src/shared/linkcard.js` | 链接卡：聊天/短信/私信/手机聊天里识别网址 → 原生卡片（标题/来源/缩略块），点开走站内浏览器；`Y.links` |
| `src/shared/global-font.js` | 装修全局字体加载器：读 `yanio.decor.v1.font.id` 与 IndexedDB `yanio-decor` 的字体二进制，用 FontFace 加载并在主文档 / 聊天 iframe / 手机 iframe 覆盖界面字体变量（`--sans` / `--serif` / `--font` / `--font-serif`）；不触碰阅读器（阅读面板内字体变量重置、正文走独立 `--rd-font`）；`YanioGlobalFont` |
| `src/shared/fav.js` | 收藏概率读取（`Y.reply.load().fav`）与短信/私信/动态自动标星：按发送人写 `taFav`（我发的）/`taSelfFav`（联系人自己发的），动态按 `by` 区分；定时扫描 `yanio.glass.home.v1`，发 `yanio:fav-updated`；`Y.fav` |
| `src/shared/voice-ui.js` | 短信 / 动态私信的 MiniMax 朗读入口：`YanioVoiceUI` 提供 `btnHTML/speak/enabled/speakable/stop`，全局委托矢量播放 / 停止键（挂在 TA 文字气泡，阻断长按误触），长按菜单共用；面板关闭 / 页面离开 / `yanio:panel-close` 时停播，桌面与手机 iframe 共用 |
| `src/shared/mobile.js` | 真机适配：量软键盘高度写 `--kb` / `data-kb`，逐帧跟手、聚焦框补滚、键盘开着时守住根滚动；iframe 里收顶层广播（`yanio:kb`）；触屏标记 `.touch`，禁手势/双击缩放；`YanioViewport.keyboard()` |
| `src/shared/img-source.js` | 触屏取图来源菜单：拦下所有图片文件框（含 label 包着的），弹「系统相册 / 文件管理 / 取消」；文件管理起一枚不写 `accept` 的 input，选完只留图片用 DataTransfer 写回原入口，保留原 `multiple`；`YanioImgSource` |

## 真机适配（主线）

| 文件 | 职责 |
|---|---|
| `src/shared/mobile.js` | 键盘 / 可视区（参考 `序字卡/js/viewport.js`，裁掉 APK 原生与全屏分支） |
| `src/css/home/mobile.css` | 桌面：触屏手感、输入框 16px 防 iOS 放大、面板让开键盘、矮屏 / 横屏可滚 |
| `src/css/chat/mobile.css` | 聊天：输入栏抬到键盘上方、消息区同步留高、触屏手感 |
| `src/css/phone/mobile.css` | TA 的手机：键盘让位、横屏铺满且让开左右安全区、锁屏 / 桌面可滚 |
| `manifest.webmanifest` | 加到主屏幕全屏（standalone / 竖屏 / 图标），配 `index.html` 的 apple-* meta |
| `sw.js` | Service Worker：后台通知点击回站内 + 弱网离线壳层（首页先网络后缓存、同源静态资源缓存优先、页面 load 后回填首屏资源）。资源 URL 带内容哈希，内容没改跨版本直接命中；新版 hash 未命中时按同路径旧缓存带 ETag/Last-Modified 条件校验（304 复用、改动才重下）；每路径最多保留最近 2 个变体。`index.html` 一进站就注册，`home/control.js` 发通知前再确保一次；本机（localhost / 127.0.0.1）默认不接管，`?sw=1` 才开 |

- `--kb` 只由 `mobile.js` 写；各视图的壳高只吃这一枚变量，别再另写 `env(safe-area-inset-bottom)` 补丁。
- 三份 `mobile.css` 必须各自排在对应入口 CSS 的**最后**；`mobile.js` 三处入口都要引（聊天 / 手机的输入栏在 iframe 里，靠顶层广播键盘高）。
- 320×568 / 360×640 / 390×844 / 844×390 / 1440×900 都验过：竖屏 390 与桌面 390 手机框观感不变。

## 加载顺序（不要随意动）

- 三份入口最前面都先同步加载 `src/shared/idb-storage.js`；`shared/contacts.js` 紧随 `shared/store.js`（三入口都加载，多联系人数据层）；聊天 `chat/contact-switch.js` 紧随 `core.js`；其余所有 `<script>`（含内联脚本）现均写成 `type="text/plain" data-idb-defer`，由末尾引导脚本在 `YanioStorage.ready` 后按原顺序恢复执行（外链成组并行下载、`async=false` 保序）。`src/shared/recordkit.js`（紧随 `util.js`）与 `src/css/shared/recordkit.css`（各视图 `mobile.css` 之前）三份入口都加载。新增入口脚本也必须写 `data-idb-defer`，静态检查会卡。
- `index.html` 懒加载：`wenxin.js` / `browser.js` / `ddz-rules.js`+`doudizhu.js`（共用 key `ddz`）/ `monopoly-rules.js`+`monopoly.js`（共用 key `monopoly`）/ `compass.js` / `reading-rules.js`+`reading.js`（共用 key `reading`）/ `cards.js` / `settings.js` / `camera.js` 带 `data-idb-lazy`，不参与首屏等待；底部加载器 `window.YanioLazy` 在打开应用（`openApp` 自动先加载并显示「正在打开…」）、悬停图标、翻到第三页（预取 ddz / monopoly / compass / reading）、调用 `H.openUrl`（browser 占位）时按 key 加载；同一 key 多脚本按原顺序串行。`settings.js` 首屏后 `requestIdleCallback` 预取（保留自动换头像 / H.identity），打开 calls/ddz/browser/camera/wenxin 前也会等它。`decor.js` 启动即 `applyAll` 落壁纸 / 配色 / 图标 / 布局并绑长按装修，不能直接懒加载，仍随首屏加载。
- `index.html`：`shared`（含 `heart.js`、`reply.js`、`fav.js`、`voice-ui.js`、`moments-config.js`、`status-config.js`、`linkcard.js`、`global-font.js`）→ `home/core` → `contacts` → `social` → `relay` → `checkin`（独立查岗，紧跟 relay） → `clock` → 各功能（`widgets` → `decor` 装修 → `control` 控制中心 → `lockscreen` 我的锁屏 → `data` 统计 → `storage` 存储与数据）→ `toast` → `notice` 内测公告 → `back` → `shared/mobile` → `shared/img-source` → 路由脚本；`pager.js`、`wenxin.js` 排在 `camera.js` 之后、`badges.js` 之前（`xueji.js`、`touch.js`、`heartbeat.js` 紧随 `wenxin.js`），`page2.js` 紧随 `pager.js`（依赖 `moments.js` 的主页资料接口）；`wenxin.css` 排在 `poke.css` 之后，`xueji.css`、`touch.css` 紧随 `wenxin.css`（`heartbeat.css` 紧随 `touch.css`），`page2.css` 紧跟 `widgets.css`。`badges.js` 排在五个功能之后、`toast.js` 之前（要能读到 `moments.js` 的未读接口）。CSS 里 `control.css` 紧跟 `decor.css`，`lockscreen.css` 紧跟 `control.css`，`notice.css` 紧跟 `lockscreen.css`，都在 `widgets.css` 之后、`views.css` 之前，`night.css` 与 `home/mobile.css` 最后。
- `views/chat/index.html`：`shared/config` → `shared/util` → `shared/heart` → `shared/linkcard` → `shared/store` → `shared/reply` → `shared/fav` → `shared/status-config` → `shared/materials` → `core` → `status` → `poke` → `favorites` → `actions` → `voice` → `settings` → `stickers` → `pov` → `shared/mobile` → `shared/img-source`；CSS 顺序 `base → shell → topbar → poke → messages → composer → menus → settings → favorites → actions → voice → stickers → pov → mobile → night`（settings 有多层覆盖，必须最后；actions 只加长按/多选样式；voice 只加常驻播放键样式；stickers 只加表情包页面）。
- `views/phone/index.html`：`shared`（含 `reply.js`、`fav.js`、`voice-ui.js`、`moments-config.js`）→ `chat-data` → `phone/data` → `apps/registry` → `apps/shared` → `home-host` → `home/{poke,moments,sms,favorites,album,browser,calls}` → 手机应用（`chat → sms → moments → calls → album`）→ `cam-host` → `home/camera` → `apps/camera` → `browser → weather → favs → health` → `ui` → `boot` → `shared/mobile` → `shared/img-source`；CSS `base → shell → home/{moments,sms,poke} → home/{settings,favorites,album,browser,calls,calls-overlay} → phone/{native-pages,app-sms} → home/camera → phone/{app-camera,app-weather,app-health} → shell-tail → mobile → phone/night → home/night → phone/native-night`；旧手机独立应用样式（app-chat/moments/calls/album/browser/favs）已清掉；桌面 panel.css 不再载入手机，手机用到的 `.ddp` 下拉与 `.text-back` 已抽进 `native-pages.css`。手机内不显示状态栏，原生页面直接铺满；关闭 × 在手机屏右上角内侧；`#phone-screen` 末尾的 `#call` 给原生通话浮层使用。`home-host.js` 与 `cam-host.js` 都用 `window.Home` 跑原生页：原生页面加载时闭包自己的宿主，手机应用入口从 `YanioPhoneHome` 取；`cam-host` 仍负责相机。

## 不要改

- 存储键与条目字段（见 `AGENTS.md`）。
- 三个入口 HTML 的脚本/样式顺序。
- `views/chat` 的 DOM id/class（`#chat`、`#status`、`.peer-name`、`.msg`、`.bubble`、`.cs-*` 等被设置/收藏/状态模块查询）。
- `views/phone` 的 `#phone-layer`、`#phone-screen`、`#phone-body` 等外壳 id。
- `index.html` 的 `#apps`/`#dock` 的 `data-app` 值（路由与面板注册依赖）。
