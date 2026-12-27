# AGENTS.md — yanio 并行协作规则

> 目标：让不同 AI 同时改不同功能而不互相踩文件。**先读 `FILEMAP.md` 找归属，再动文件。**

## 唯一入口

- 用户可见入口只有根目录 `index.html`：桌面 + 站内路由。
- `views/chat/index.html`、`views/phone/index.html` 是**内部视图**，由 `index.html` 的 iframe 懒加载；地址栏不变。
- 不要再新增根目录 HTML，不要把聊天/手机拆成用户直接访问的页面。

## 运行

```bash
cd yanio
python -m http.server 4173
# 打开 http://127.0.0.1:4173/
```

无构建、无依赖。改 `src/` 或 `views/` 后刷新即可；不需要再跑任何 build 脚本。

## 版本控制

- `main` 就是线上站点（GitHub Pages 直接发布仓库根目录，无 Actions 构建）。
- 仓库只放参与运行的代码：`_legacy/`（旧版快照）和 `.zcode/`（本地 AI 会话）在 `.gitignore` 里，**不要提交**。
- 多个 AI 并行时各自开分支，合并前先跑检查；`.gitattributes` 统一 LF，不要手动改回 CRLF。
- 提交前必跑：`python tools/check-site.py`（CI 跑同一条，见 `.github/workflows/check.yml`）。
- 涨号口径（同序字卡）：一次小更新末位 +1（0.3.0 → 0.3.1 → 0.3.2 …），中间位 `0.1→0.2→0.3` 只留给整站级大改，已经到 0.3 不回退；每次发版同步 `version.json` 的 `version/notes/history`，`notice.js` CHANGELOG 只留当前日期版本（更早历史由 `release.py` 自动拆到 `src/home/notice-history.js` 按需加载），用 `python tools/release.py --title "..." --items <json或txt>` 自动抬末位与构建号，别手动跳号。**更新条目写法（同序字卡）**：一条只写一件事、写到用户看得见的入口 / 行为 / 数值（界面路径、开关名、默认值、边界），不要把多项挤成一大段；一次改动拆成多条短句，公告里的「处」＝条目数，越细越清楚。
- 站内页面统一 `<meta name="robots" content="noindex">`，`robots.txt` **故意不 Disallow**：爬虫要能读到 noindex，Disallow 只会退化成「只收录 URL」。这挡的是搜索收录，不是隐私（公开仓库的代码仍会被索引）。

## 目录

```
index.html                 桌面 + 路由（薄壳）
views/chat/index.html      聊天视图
views/phone/index.html     手机视图
src/shared/                config util heart store idb-storage art materials（跨视图共享）
src/home/                  桌面各功能（core + 每个面板一个文件）
src/chat/                  聊天（core status favorites settings）
src/phone/                 手机外壳与数据（data ui chat-data boot）
src/phone/apps/            10 个手机应用，一应用一文件
src/css/home/              桌面样式，一功能一个文件
src/css/chat/              聊天样式，一功能一个文件
src/css/phone/             手机外壳 + 每个应用一个文件
assets/                    图片
robots.txt                 不收录声明（Allow 抓取，靠页面 noindex）
docs/collab-log.md         协作日志（只记变更，规则仍在本文件）
tools/check-site.py        静态自检脚本（资源 / 路径 / JSON / JS 语法 / 存储键）
tools/release.py           自动发版（末位 +1 涨号、构建号顺延、同步公告/version/三入口并跑自检）
tools/stamp.py            把三份入口资源 ?v= 更新为文件内容哈希（改完资源先跑）
tools/cachebust.py        内容哈希计算 / 入口缓存串盖章共用函数
tools/test-ddz.js          斗地主纯规则单测（node tools/test-ddz.js）
tools/test-monopoly.js     大富翁纯规则单测（node tools/test-monopoly.js）
tools/test-flychess.js     飞行棋纯规则单测（node tools/test-flychess.js）
tools/simulate-monopoly.js 大富翁随机对局模拟与平衡统计（node tools/simulate-monopoly.js [局数] [最大回合]）
tools/test-reading.js      阅读解析 / 分章 / 进度 / 邀请与消息规则单测（node tools/test-reading.js）
tools/test-music.js        音乐规则 / LRC 解析 / 播放顺序 / 一起听概率单测（node tools/test-music.js）
tools/test-qchat.js        QQ聊天资料 / 归一化 / 自动回复计划 / 动态规则单测（node tools/test-qchat.js）
tools/test-vchat.js        VChat 状态归一化 / 未读 / 预览规则单测（node tools/test-vchat.js）
tools/test-mailbox.js      信箱回信分类 / 到期调度 / 回信生成规则单测（node tools/test-mailbox.js）
tools/test-calendar.js     日历日期键 / 月历格 / 纪念日规则单测（node tools/test-calendar.js）
tools/test-maze.js         迷宫生成（空厅/环路）/ BFS / 双起点 / TA 自动走 / 接管判定 / 计时单测（node tools/test-maze.js）
tools/test-core.js          字卡 / 接龙 / 多联系人核心纯逻辑单测（node tools/test-core.js）
tools/test-chatperm.js     六个聊天框统一权限归一 / 按联系人覆盖 / 旧转发迁移单测（node tools/test-chatperm.js）
.github/workflows/check.yml  推送即跑的同一套检查
_legacy/                   旧版与拆分前快照（不参与运行，不要引用；不进仓库）
```

## 分工（按文件归属）

| 归属 | 范围 |
|---|---|
| **AI-A 桌面/路由** | `index.html`、`src/home/*`、`src/css/home/*` |
| **AI-B 聊天** | `views/chat/index.html`、`src/chat/*`、`src/css/chat/*` |
| **AI-C 手机外壳/数据** | `views/phone/index.html`、`src/phone/{data,ui,chat-data,boot}.js`、`src/css/phone/{shell,shell-tail}.css` |
| **AI-D… 手机应用** | `src/phone/apps/*.js`、`src/css/phone/app-*.css`（可一人领多个应用） |
| **主线/共享层** | `src/shared/*`、`src/phone/apps/{registry,shared}.js`、本文件与 `FILEMAP.md` |

## 硬规则

1. **只改自己名下的文件。** 要改别人的文件，先在 `docs/collab-log.md` 登记，并说明原因。
2. **`src/shared/*` 由主线统一改。** 其他线只读；需要新增/修改共享 API 时先在日志里提。
3. **不改存储键与数据结构。** 见下方「数据键」；改了会让老用户数据丢失。
4. **不改加载顺序。** 三个入口 HTML 里的 `<script>`/`<link>` 顺序是有依赖的（见 FILEMAP「加载顺序」）。首屏不用的桌面应用脚本可标 `data-idb-defer data-idb-lazy="<key>"` 交给底部加载器按需加载（目前 wenxin / browser / ddz（含 ddz-rules）/ monopoly（含 monopoly-rules）/ compass / reading（含 reading-rules）/ cards / settings / camera）；不能把首屏渲染、后台定时器或其它模块启动时依赖的脚本标成懒加载；`decor.js` 启动要落已保存的主题，暂留首屏。
5. **新增功能的标准动作**：新建功能文件 → 在 `FILEMAP.md` 登记 → 在对应入口 HTML 加 `<script>`/`<link>` →（手机应用）在文件末尾调用 `Y.phoneApps.register('key', {...})`。
6. **改 DOM id/class 前先 grep。** 聊天/手机/桌面之间有跨文件查询（`#chat`、`.msg`、`#phone-layer` 等）。
7. **不引第三方依赖、不引构建；只允许三类联网：天气小组件（Open-Meteo 实时天气 / 城市搜索）、MiniMax 语音（你自己填 Key 后，浏览器直连官方 t2a_v2 合成；不填就完全不发请求）、音乐（网易云公开接口：vkeys / i-meto 搜索、qijieya / injahow 公开 meting 的歌词、injahow 的 HEAD 字节探测（仅用于识别会员歌，不播放）、网易云官方免费外链播放（会员 / 付费曲不播放）；账号相关接口只在设置里自己填了 NeteaseCloudMusicApi 地址与 MUSIC_U 后才请求，仅用于日推 / 我的歌单 / 播客节目与电台列表解析，不绕过会员付费；未填接口时尝试公开 CORS 代理读取播客节目详情）。** 纯前端 classic script。
8. **日志**：追加到 `docs/collab-log.md` 最上面，每条 ≤100 字：日期、改了什么、哪些文件、自测结果。本文件只放规则，不再堆日志。
9. **发版只改三处，且必须一起改**：`version.json` 的 `build`、`index.html` 的 `<meta name="yanio-build">`、三份入口里的**全部** `?v=`（一律等于 build，不再各文件各一个串）。`check-site.py` 会卡这条，漏一处直接红。原因是 GitHub Pages 给文档和资源都 `max-age=600`：`?v=` 不同源时刷新会拿到新旧混用的一份（轻则闪回旧界面，重则 core.js 与其它模块错配、桌面半死）；同源之后 `index.html` 还能自证「我是不是一份旧缓存」，自动带新构建号重载一次。
10. **全站数据走 IndexedDB。** 入口 HTML 最前面加载 `src/shared/idb-storage.js`；其它 `<script>` 一律写成 `<script type="text/plain" data-idb-defer ...>`（由末尾加载器在 `YanioStorage.ready` 后按原顺序执行），不要直接加真 `<script>` 抢跑。运行期 `localStorage` 是内存缓存 + 同步 Storage 外观；迁移旧 localStorage 后清空原生 localStorage；IndexedDB 不可用/迁移失败自动退回原生 localStorage。`check-site.py` 会卡入口脚本延迟标记。

## 数据键（冻结）

> 下表所有 `yanio.*` 键的数据现统一存在 IndexedDB `yanio-state`（object store `kv`），键名与结构不变；`localStorage` 仅作为兼容接口（内存 + 同步写回 IndexedDB）。旧 localStorage 数据首次启动自动迁移并清理原生 localStorage；`sessionStorage` 只保留会话级临时标记。

| 键 | 用途 |
|---|---|
| `yanio.glass.home.v1` | 桌面状态（动态/相册/短信/通话/搜索；动态可选 `by/byId/comments/likes/reposts`、`vis:'contacts'` 仅联系人可见、`hidden/hiddenMode/hiddenAt`（联系人动态延时隐藏/删除的软隐藏，用户侧不显示、联系人手机仍可见）、`shot`（TA 截的聊天/短信/私信/VChat/qchat 聊天截图卡片，含 `look` 美化快照：壁纸/气泡/字体/头像形状）；跨手机操作的内容可带 `viaPhone:1` 与 `viaSender:'user'/'contact'` 标真实操作人；短信/私信消息可选 `react` 贴纸（emoji 或透明底贴纸图：`{emoji|img,from,at}`；每条消息只贴一枚，再贴替换、同枚取消，`reacts` 数组保留兼容仅存一枚并同步到 `react`，旧数据多枚只显示最后贴上的）；短信消息可选 `readAt` 记录对方已读回执时间；短信/私信消息与动态可选收藏字段 `fav` 我收藏、`taFav` 联系人收藏我发的（我的动态兼容默认联系人）、`taSelfFav` 联系人收藏自己发的、`taFavByContact.<charId>` 我的动态被各联系人分别收藏；相册含 `photoCats` 与照片 `cat` 分类字段；小组件可选 `widgets`（`wall.me/peer` 照片、`wall.peerBy.<charId>` 每位联系人各自的桌面头像、`anniv.start` 纪念日、`weather.name/lat/lon` 城市、`noteBy` 今日留言联系人（`''` 跟随当前 / 联系人 id / `'random'` 每天随机）与 `noteRandom.date/id` 当日随机缓存、`noteReroll.by.<charId>.{date,n}` 按联系人独立重抽计数），旧数据自动补空） |
| `yanio.chat.v1` | 当前联系人的聊天消息与角色档案（聊天视图、手机、桌面收藏共用；切到谁就把谁的那份放到本键；消息 `kind:'poke'` 存拍一拍动作原文，可选 `pokeFmt`/`pokeTpl` 记发送时的念法；`kind:'packet'` 红包带 `packet:{amount,bless,opened,openedAt,openedBy}`；收藏字段：`fav` 我收藏，`taFav` 联系人收藏我发的，`taSelfFav` 联系人收藏自己发的，`taFavBy/taSelfFavBy` 记联系人手机里由用户代收藏；抢手机消息带 `viaSender:'contact'` + `viaSenderId`/`viaSenderName`；`meta.lastStealAt` 为偷拿手机冷却，`meta.lastStealTimerAt` 为独立定时偷拿上次尝试时间，`meta.draft` 为这个联系人的输入草稿） |
| `yanio.chat.v1.archive.<charId>` | 非当前联系人的聊天档案（多联系人切换时与 `yanio.chat.v1` 对调；结构同 `yanio.chat.v1`） |
| `yanio.contacts.v1` | 多联系人注册表（`v` / `activeId`（聊天页当前联系人）/ `activeByCtx.{sms,dm}`（短信页、动态私信页各自选中的联系人，缺省跟随 `activeId`；切换只改各自一项，不换聊天档案）/ `list` 每项 `{id,name,number,createdAt,names:{sms,moments},avatar?}` / `nextNumber` / `stealTimerAt`；默认联系人沿用旧 `ta`，通讯录里新增 / 改名 / 删除 / 切换） |
| `yanio.chat.style.v1` | 聊天外观（昵称/背景/气泡/头像；可选 `swap` 自动轮换概率/间隔（`min/max/unit`，单位可选秒 / 分钟 / 小时）；多联系人身份统一为「我的名片全局 + 每位联系人独立名片」：`me`/`meAvatar`/`meNickLib`/`meAvaLib` 全局一份（所有联系人与场景共用），`contactCards.<charId>.{name,avatar,nickLib,avaLib}` 每位联系人一张名片（聊天/短信/私信/动态/通讯录/抢手机共用）；`swapPeerNext.<charId>` 记录每位联系人各自的自动更换到点时间（默认关闭，打开后每位联系人独立计时、概率按联系人数均摊，默认 24~72 小时一轮 / 总概率 8%，避免多联系人时过于频繁）；默认联系人 `ta` 同步旧 root 字段 `peer/peerAvatar/nickLib/avaLib` 兼容旧读法；旧三场景 `idViews`/`contactIdentities` 首次访问自动收敛）；多联系人聊天外观各自独立存 `byContact.<charId>`（默认联系人沿用顶层字段） |
| `yanio.chat.cleared.v1` | 聊天是否被清空过 |
| `yanio.chat.names.v2` | 昵称迁移标记（旧昵称字段迁到新结构后写一次，避免重复迁移） |
| `yanio.reply.v1` | 回复设置（桌面设置写入，聊天页读取；`pace` 统一节奏，`channels.mode='split'` 时聊天 / 短信 / 动态私信各用 `channels.{chat,sms,dm}` 的整套回复配置，qchat / VChat / 音乐私信各用 `channels.{qchat,vchat,music}` 的 `pace` 回复节奏（等待时长 + 一轮条数），默认 `unified`；`poke` 含拍一拍代替回话概率 `pct/on` 与念法 `fmt(std/raw/subj/tpl)/tpl`、按分组单独绑定念法 `fmtByGroup`；`steal` 为偷拿手机：总开关 `on` / 概率 `pct` / 冷却 `cool` + `coolUnit` / 消息来源 `cards,mine,fwd` / 动态动作开关 `like,comment,repost,post` 与各动作概率 `likePct/commentPct/repostPct/postPct` / 优先动动态概率 `momentPct` / 多联系人抢手机权重 `contactWeights`（按联系人 id → 0–100，空/缺省按 100）/ 发到聊天·短信·私信权重 `chatPct/smsPct/dmPct` / 独立定时 `timerOn,timerMin` + `timerMinUnit` / `timerPct`（定时默认关，30 分钟 8%；`cool` 默认 20 分钟；时间单位 `s` 秒 / `min` 分钟 / `h` 小时，缺省按分钟兼容旧档）；`react` 为随机贴纸回应（`on` 开关、`pct` 概率 0–100%，默认开 30%；短信/动态私信里 TA 在我发出的消息气泡上随机贴字卡库 emoji / 短信贴纸，每条消息只贴一枚（已有贴纸则跳过，再贴替换/同枚取消））；`fav` 为收藏概率：`on` 开关、`msgMinePct` 收藏我发的消息、`msgSelfPct` 收藏自己发的消息、`postMinePct` 收藏我发的动态、`postSelfPct` 收藏自己发的动态；多联系人各自独立配置存 `byContact.<charId>`，默认联系人 `ta` 沿用顶层字段） |
| `yanio.status.chat.cards.v1` | 联系人和我的在线状态字卡（自行添加项可选 `weight` 权重 0–100，默认 5；系统预设权重可用 `yanio.status.disabled.v1` 的 `chatWeights` 覆盖） |
| `yanio.status.mood.cards.v1` | 联系人和我的心情字卡（自行添加项可选 `weight` 权重 0–100，默认 1；系统预设权重可用 `yanio.status.disabled.v1` 的 `moodWeights` 覆盖） |
| `yanio.status.chat.cards.v1.<charId>` / `yanio.status.mood.cards.v1.<charId>` | 某位联系人的专属聊天状态 / 心情自行添加字卡（公用仍存不带后缀的原键；抽卡时公用 + 当前联系人专属合并） |
| `yanio.status.disabled.v1` | 被停用的状态 / 心情字卡（可选 `chatWeights` / `moodWeights` 按字卡 id 覆盖系统预设权重 0–100） |
| `yanio.status.state.v1` | 双方当前状态，按联系人独立：默认联系人 `ta` 沿用顶层 `ta` / `me` / `history` / `statusNote` / `autoAt`；其他联系人存 `contacts.<charId>.{ta,me}`、`histories.<charId>.{ta,me}`（各最多 60 条）、`notes.<charId>`、`autoAts.<charId>`，每位联系人与「我」的在线状态 / 心情 / 历史互不共用 |
| `yanio.call.credit.v1` | 通话模拟话费（`me` / `ta` 各一份，单位分；初始各 52000＝¥520，通话按秒同时扣费、¥0.50/分钟；余额 0 不能拨出或自动中断，可模拟充值继续；多联系人各自独立存 `byContact.<charId>`，默认联系人 `ta` 沿用顶层字段） |
| `yanio.call.prefs.v1` | 通话偏好（最近用过的表情 `recentExpr`、上次充值对象 `rechargeWho` 与档位 `rechargePack`、联系人电子音 `voice`：`on` / `preset`（`elec`/`robot`/`radio`/`chip`/`custom`）/ `pitch`（80–420Hz）/ `speed`（0.5–2）/ `mod`（电子感 0–100）/ `crush`（失真 0–100）/ `vib`（颤音 0–100）/ `vol`（相对音量 0–100；只在桌面底部导航栏「通话」生效、默认关，可在「音效」里开启；多联系人各自独立存 `byContact.<charId>`） |
| `yanio.status.cfg.v1` | 梦角换我状态的直接 / 申请概率与冷却（桌面设置「监视」；`cooldownMin` + `cooldownMinUnit` 可选秒 / 分钟 / 小时，缺省按分钟；多联系人各自独立存 `byContact.<charId>`） |
| `yanio.phone.v1.<charId>` | TA 的手机数据（原生相册视图可选 `photoCats` / `albumDeleted` / `albumCats` 记分类与隐藏的派生图；原生通话可选 `callsHidden` 隐藏来自桌面的通话记录；旧字段保持兼容） |
| `yanio.phone.shots.v1.<charId>` | TA 手机里的聊天截图（SVG 图片 + 时间 + 来源；查手机→相册→「截图」合并显示） |
| `yanio.materials.v1.<charId>` | 专属素材库（文字/图片/语音元数据；公用字卡池固定存 `yanio.materials.v1.public`，旧单联系人素材首次升级迁入 public 且只迁一次，完成标记见 `yanio.materials.migrated.v1`；随机池自动合并公用 + 当前联系人专属；语音字卡 `import.语音` 项带 `audio`（IndexedDB `mref` 或 dataURL）、`dur`、`media:'语音'`；分类含聊天（自行添加八类：主字卡 / 颜文字 / emoji（只收单个 emoji） / 表情包 / 短信贴纸（可切换添加单个 emoji 或透明底图片；短信贴纸面板只读此分类，不读 emoji 分类） / 图片 / 拍一拍 / 语音）、触碰（字卡库顶部独立「触碰」页签：`import.触碰动作` / `import.触碰留言`）、顶部栏、查手机；问心接龙是内置词库功能（`src/shared/materials.js` 的 DEF「接龙」经 `M.relayWords()` 直接提供，不再作为字卡库分类让用户添加）（草稿/浏览器/动态/相册/已读不回原因/查岗）；查岗文案 `check.查岗文案` 自建项可带 `group`（开场查岗 / 未回追问 / 收网反馈，缺省默认开场），系统预设与自建均受字卡开关控制；其余手机应用走真实数据；小库照旧写 localStorage，超过 1MB 或配额写不下时整份落 IndexedDB `yanio-materials`，原键只留 36 字节标记） |
| `yanio.materials.migrated.v1` | 旧单联系人字卡迁入公用池的一次性完成标记（写 `1`；有标记后不再自动迁移，避免新加的专属字卡被误迁成公用字卡） |
| `yanio.camera.v1` | 相机合照贴纸（图片引用 + 位置 + 大小；可选 `keepPlaced` 是否保留画面贴纸，默认清空） |
| `yanio.decor.v1` | 桌面装修（壁纸 / 小组件背景 / 应用图标 / 玻璃与文字颜色；`icon.ops.<app>` 记上传图标图片各自的不透明度 0–100，缺省 100；`layoutRev:3` 为 2026-12-26 四页分组重排版本（旧版 layout 排序一次性回到新默认，之后拖动才保存）；`layout.{p1,p2,p3,p4,dock}` 记四页宫格与底栏图标顺序、支持装修模式拖动排序 / 跨页 / 宫格↔底栏对调；`font.{id,list}` 为全局字体：`id` 当前选中的上传字体（空＝系统默认），`list[]` 每项 `{id,name,size,addedAt}`，字体二进制存 IndexedDB `yanio-decor`，只作用于界面 UI，阅读器正文与阅读面板完全隔离；`widgets[]` 为装修 → 小组件里用户自选添加的桌面小组件，每项 `{id,type:clock(时钟)/countdown(倒计时)/anniv(纪念日)/note(便签)/photo(图片)/quote(每日一句)/compass(TA 方位)/heart(TA 心跳)/reading(阅读进度)/memory(今日回忆),page(1–4),span(1半宽/2通栏),title,text,date:'YYYY-MM-DD',src(图片 mref，存 IndexedDB `yanio-media`，名 `decor-cw-…`),n(每日一句换句次数),at}`，最多 16 个，桌面四页按 page 分组渲染；图片在非装修模式点开看图，便签点开看全文，每日一句点一下换一句；只读动态组件不写新键：compass 读 `yanio.compass.v1` 当前联系人的 `cur`（方位箭头 / 距离感 / 感知强度，点开指南针），heart 调 `YanioHeartbeat.model()`（当前 BPM / 状态 / 今日峰值 / 迷你曲线，点开心跳），reading 读 `yanio.reading.v1`（当前在读书名 / 进度条 / 本周时长，点开阅读），memory 每日从 `yanio.glass.home.v1` 相册挑同月同日优先的一张旧照片（无则按日随机，点开大图可进相册）；滚动/跨次刷新时只读重算，`panel-close` / 消息 / 社交 / 媒体就绪等事件补刷） |
| `yanio.system.v1` | 控制中心设置（音效总开关/音量/按事件 `sound.ev.*`：聊天消息、短信、动态私信、动态互动（联系人发动态或回复动态）、我发出、点按、拨号按键、语音来电、视频来电，各含 `on/preset/custom`（拨号按键实际走 DTMF 双音）；后台保活 `keep.on/at/ms/custom/mode/vol`（`ms` 为实际检测到保活音频运行而累计的毫秒数，系统挂起/杀掉期间不计入，页面上显示为「实际保活」；`mode`: `mix`=混音优先默认，静音 WebAudio、不抢音频焦点；`bg`=后台优先，`<audio>`+MediaSession+playback，锁屏更稳但会暂停其他 App 音频；`auto`=自动（桌面端平时混音优先，后台上下文被系统挂起时临时切到 `bg`，回前台降回混音优先；手机端始终走 `bg` 持续保持音频通道，切后台无需无手势起播）；`vol` 为自定义保活音频音量 0–100，默认 55；自定义音频始终走 `<audio>`+playback；关掉即释放）；通知弹窗 `notify.on/banner/msg/call/social/sound/dur/unfocused`（`unfocused` 默认开：桌面窗口失焦时也走系统通知；可选 `migrated` 旧档默认开启迁移、`keepAuto` 旧版自动保活兼容字段、`asked` 自动权限询问已做过、`keepGuideOff` 手机权限允许后「开启保活」引导不再自动弹）；MiniMax `voice.on/key/group/host/model/voice/speed/pitch/vol(朗读音量 0–100，只调本机播放音量、不重新合成)/emotion/emo(auto|neutral|happy|sad|angry|fearful|surprised|calm)/q(hd|lite)/btn(消息旁常驻矢量播放键，默认开)/prefetch(自动预取最新一条，默认开)/autoplay(播完自动接下一条，默认关)/readMine(朗读我发的消息，默认关)/readMap(自定义读法，每行「原文=读法」，只影响朗读不改消息)/voices/models(拉取到的语音模型名)`；夜间模式 `night.on/level`；免打扰 `dnd.on/mode(ask/auto/off)/nightOn/by/askedDay`；我的锁屏 `lock`（壁纸/压暗 `dim`/模糊 `blur`/时钟字体与字号/文案/通知/左右快捷键 `quickL/quickR`/4 位密码 `pass`/旧默认字体迁移标记 `uiV2`）；诊断错误记录） |
| `yanio.prefs.v1` | 壁纸/主题等偏好 |
| `yanio.stk.v1` | 表情面板上次停留位置（`book` 字卡来源 / `cat` 分类 / `group` 分组 / `groupKeys` 分组卡片指纹 / `scroll` 网格滚动；`cats` 按「字卡来源:分类」分别记住各自的分组与滚动，切回分类时恢复原 tag 与位置；聊天、短信、动态私信共用） |
| `yanio.backup.v1` | 最近一次成功导出/导入备份的时间戳（`at`；进站时据此提醒超过 7 天未备份；可选 `snoozeUntil` 点「3 天后再提醒」后 3 天内不再提醒） |
| `yanio.x.ui.v1` | 动态（X 页）外观、喜欢/书签/已读、动态昵称 `name`（仅 UI，默认 yanio）；每位联系人的动态资料独立存 `peerProfiles.<charId>.{handle,bio,banner}`（默认联系人 `ta` 兼容旧 `peerHandle/peerBio/peerBanner`）；联系人手机视角的点赞/书签/已读单独记在 `pov`（默认联系人兼容旧读法）与 `povByContact.<charId>`（其他联系人各自一份，不改用户自己的状态）；聊天 / 短信已读水位按联系人存 `chatReadBy.<charId>` / `smsReadBy.<charId>`（旧 `chatReadAt` / `smsReadAt` 仅作首次迁移兜底与兼容） |
| `yanio.relay.v1` | 主动消息 / 监视转发设置（概率、间隔、冷却）；`proactive.{on,pct,min,max,unit}`（主动消息：默认 30% / 间隔 1~10 分钟，`unit` 为 `s`/`min`/`h`，上限 48 小时）；`fwd.{on,pct,chat,sms,cool,coolUnit}`（跨页转发总开关 / 概率 / 冷却，`cool` 默认 15 分钟，单位可选秒 / 分钟 / 小时；来源与目标方向改由 `yanio.chatperm.v1` 的 `fwdOut/fwdIn` 控制，旧 `fwd.chat/fwd.sms` 只作首次升级迁移）；查岗 `check.{mode,on,auto,every,everyUnit,pct,twoPct,threePct,nudgeCool,nudgeCoolUnit,syncReply,lastRollAt,lastAt,probeOn,probePct,probeCool,probeCoolUnit,lastProbeAt,lastProbeSeen,contactWeights,multiPending,chatPct,smsPct,dmPct,linkStealPct,linkStatusPct}`（`mode` 缺省 `text` 文字查岗 / `snow` 雪迹查岗，雪迹作品多框查岗与联动受总开关与模式控制；总开关关闭时暂停待回复查岗的追问 / 收网；雪迹主动作品多框外发也按 `chatPct/smsPct/dmPct` 选框；偷拿手机优先动动态统一读 `reply.steal.momentPct`（雪迹 ext.stealMomentPct 仅兼容保留）；`probeOn/probePct/probeCool/probeCoolUnit` 为 TA 主动查岗开关 / 概率 / 冷却，发现我最近 6 小时的新消息或动态（30 分钟内）就自己来查岗并留记录，`lastProbeSeen` 记已看过的最新动静、`lastProbeAt` 记上次主动查岗时间）（开关 / 自动查岗 / 每 N 时间掷概率 / 发到 2·3 个框概率 / 未回追问冷却 / 同步回复 / 上次掷点与发起时间 / 多联系人权重 `contactWeights` / 是否允许多联系人同时待回复 / 发到聊天·短信·私信权重 / 联动抢手机·换状态概率；时间项单位可选秒 / 分钟 / 小时，缺省按分钟）与 `checks` 最近 50 条查岗记录（`id/at/text/primary/channels/contactId/contactName/source(manual|auto|proactive|snow)/probe{chat,sms,dm,moments,lastAt,lastCh,lastText}/state(pending|replied|closed)/repliedIn/repliedAt/replyText/nudged/nudgedAt/nudgeText/feedbackAt/feedbackText/steal/statusAction`，独立查岗与雪迹查岗共用预设文案，由 `src/home/checkin.js` 驱动；多联系人主动/转发/查岗配置各自独立存 `byContact.<charId>`，`checks` 仍共用一份按 `contactId` 区分） |
| `yanio.chatperm.v1` | 六个聊天框（聊天 / 短信 / 动态私信 / qchat / VChat / 音乐私信）统一权限：`global.{proact,reply,fwdIn,fwdOut,snow}` 各为 6 框布尔表（`proact` 允许 TA 主动发消息、`reply` 允许自动回复、`fwdIn` 允许 TA 转发消息落到该框、`fwdOut` 允许该框里我说的话被转发出去、`snow` 允许联系人雪迹作品发到该框，默认只开 `chat`；`fwdIn/fwdOut` 默认只开 `chat/sms/dm`，新三框默认关）；`byContact.<charId>.{override,proact,reply,fwdIn,fwdOut,snow}` 为某位联系人的单独覆盖（打开时复制一份全局，关闭＝跟随全局）；桌面设置「聊天框」页签读写，各聊天模块只读判断；首次升级从旧 `yanio.relay.v1` 的 `fwd.chat/fwd.sms` 迁移来源开关 |
| `yanio.x.social.v1` | 动态社交待触发队列与下一条发圈时间（联系人发帖 / 点赞 / 评论 / 截图，按 due 补齐；`next` 按联系人 id 各自排期；`lastShotAt` 记默认联系人截图冷却，`lastShotAtBy.<charId>` 记其他联系人各自冷却） |
| `yanio.x.social.cfg.v1` | 动态设置（发圈节奏 / 点赞 / 评论 / emoji 概率、发圈与截图配文字卡来源概率 `postMomentCardProb/postChatCardProb`（正常发圈用发动态字卡 / 聊天字卡）、`postImageProb/postImageMax`（正常发圈从字卡库「聊天 → 表情包 / 图片」取图概率与每条最多张数 1–9）、`shotMomentCardProb/shotChatCardProb`（截图配文用发动态字卡 / 聊天字卡，其余用字卡库「动态 · 截图配文」系统预设 + 自行添加）、`shotImageProb/shotImageMax`（截图动态追加同源图片概率与最多张数 1–9）、`shotShotsMax`（每条截图动态最多拆成几张截图卡 1–6）；`privateAccount` 私密账号、`defaultVisibility` 默认可见范围、`shotEnabled/shotChatProb/shotSmsProb/shotDmProb` 截图开关与概率（默认关闭，10%/8%/8%）；`hideProbability` 默认 0（隐藏/删除 10~240 分钟）；`selfCommentProbability` 默认 25；`defaultsRev` 旧出厂默认迁移标记、`shotCooldownMin/shotDailyMax/shotMinSec/shotMaxSec` 节奏、`shotAlbumEnabled/shotAlbumProb` 截图存 TA 相册开关与概率；发圈间隔 / 发完歇一歇 / 隐藏生效 / 自评 / 点赞评论回复 / 截图冷却与延迟等时间项都有对应 `*Unit`（`publishUnit/publishCooldownUnit/hideUnit/selfCommentUnit/likeUnit/commentUnit/replyUnit/shotCooldownUnit/shotUnit`，可选 `s`/`min`/`h`，缺省按原字段单位：分钟类 `min`、秒类 `s`；发完歇一歇与截图冷却可为 0）；多联系人各自独立配置存 `byContact.<charId>`）；VChat 朋友圈与 qchat 动态独立设置：`vchatPostEnabled/vchatPublishProbability/vchatDailyMax/vchatMinPublishIntervalMin/vchatMaxPublishIntervalMin/vchatPublishUnit/vchatPublishCooldownMin/vchatPublishCooldownUnit/vchatPostMomentCardProb/vchatPostChatCardProb/vchatPostImageProb/vchatPostImageMax/vchatLikeProbability/vchatCommentProbability/vchatReplyProbability`，以及同构的 `qchat*` 字段；截图去向权限与概率 `shotMomentEnabled/shotMomentProb`（站内动态，默认开 100%）、`shotVchatEnabled/shotVchatProb`（VChat 朋友圈）、`shotQchatEnabled/shotQchatProb`（qchat 动态）；截图来源概率另有 `shotVchatChatProb`（VChat 聊天触发）与 `shotQchatChatProb`（qchat 聊天触发） |
| `yanio.beta.v1` | 内测资格（`unlocked` / `at`）与公告已读版号（`seenVersion` / `seenAt`）；版号变化会重新弹公告 |
| `yanio.wenxin.v1` | 问心互动室记录（多互动室：`sessions` 每间独立保存 `id`/`title`/`desc`/`createdAt`/`completedAt`/`status(active/done)`/`mode`/`allowUserFirst`、题卡题目与题型设置（`createdAt` 用于记录时间；`backOn:false` 取消该题被反问）、`participants` 当前在座联系人（默认联系人 `id:'peer'` 固定，`invites` 自动镜像为 accepted 以兼容旧结构）、每位联系人答案与回答行为、用户先作答与投票、接龙内容、行为权重与补充概率；`reply` 为联系人回复时间（`mode:'random'|'fixed'`、`unit:'s'|'min'`、随机区间 `min/max`、固定值 `fixed`，默认随机 1~2 秒，作用在每次作答前等待）；`roomId` 为当前互动室 id，`lastPools` 按互动室保存字卡分类记忆（`lastPools.<roomId>.text` 为上次勾选的分类数组，文字题默认主字卡 / 颜文字 / emoji，取消全部勾选记空数组（接龙题固定用内置词库，不再选择 / 记忆分类）；`blank/supp` 为填空 / 补充上次选的单个分类；旧 `lastTextPools` 自动迁到当前互动室 text），可新开/切换/结束并新开（旧室收为 done，新室复制在座联系人）/在互动室列表回看已结束、重新打开、删除（有记录的互动室删除只写 `deleted/deletedAt` 并从列表隐藏，历史记录在「记录」页继续保留，空室直接移除）；本地存储，每次回答自动落库，刷新可续答，默认不发聊天；多联系人各自独立存 `byContact.<charId>`） |
| `yanio.snow.v1` | 雪迹 / 主题画板（根级 `theme` 记画板主题 `snow` 雪地 / `paper` 白纸 / `kraft` 牛皮纸 / `night` 夜墨，跨联系人共用并镜像到 `settings.theme`，缺省 `snow`，旧 `snowBg:false` 自动迁 `paper`；`settings` 联系人主动/回应开关、动画、雪花背景、冷却（`activeCool` + `activeCoolUnit`、`replyCool` + `replyCoolUnit`，单位可选秒 / 分钟 / 小时）、字数上限、触发概率 `activePct`/`replyPct`（主动创作/回应作品，0–100%，默认 70/80）、`cardSources.{preset,custom,snow}` 三类字卡来源、`art.{linePct,cats,selfPick,recent.{pats,fams,cards}}` 随机机制与最近去重；`customCards` 雪迹单独文字库自增字卡；`canvases`/`currentCanvasId` 多块雪地（每块可选 `ratio`：9:13/3:4/1:1/4:3/16:9/9:16 与 `size`：small/medium/large，缺省竖幅 360×520 / medium）；`works` 作品（creator/type/`cw`/`ch` 记作品自己的画布尺寸，`ox`/`oy` 为联系人作品按内容裁出的画布原点（对象坐标仍在雪地坐标系里，导出/发送时平移到裁剪画布），旧数据缺省 0/360×520；结构化 objects：text/drawing/stroke 的 x/y/size/rotation/pathData/assetId/aux/decorations）；`messages` 收到/发出的作品消息与已读；`events` 随机事件状态与去重；`state.lastActiveAt/lastReplyAt` 冷却；`settings.ext.{sendPct,twoPct,threePct,momentOn,momentPct,vchatOn,vchatPct,qchatOn,qchatPct,remindPct,syncReply,nudgeCool,nudgeCoolUnit,stealMomentPct}` 作品外发、仅雪迹提醒、查岗回复同步、未回追问冷却（单位可选秒 / 分钟 / 小时，缺省按分钟）与偷拿手机优先动动态概率（桌面设置→查岗「06 雪迹查岗」同源可调）；作品 `to`/`check` 记发到的聊天框与查岗模式，`checkInfo` 记主框 / 查岗框 / 首响 / 追问 / 偷拿手机与换状态联动结果（并带 `source` 来源、`probe` TA 看过的我方动静、`replyText` 我的回复、`nudgeText` 追问文案、`feedbackText` 收网反馈；裁剪作品时带 `checkInfo` 的查岗作品保留，不随旧作品丢弃），联系人留下的雪迹作品默认只发桌面「聊天」，其他聊天框（短信 / 动态私信 / qchat / VChat / 音乐私信）需在 设置 → 聊天框 → 雪迹发送 勾选权限；外发作品不计雪迹未读但保留记录；多联系人各自独立存 `byContact.<charId>`）；`vchatOn/vchatPct` 与 `qchatOn/qchatPct` 控制雪迹图片是否按概率发到 VChat 朋友圈 / qchat 动态（`momentOn` 控制站内动态） |
| `yanio.touch.v1` | 触碰（`settings` 联系人主动开关 / 主动冷却 `activeCool` + `activeCoolUnit` / 主动触发概率 `activePct`（%，默认 100）/ 同意我的申请概率 `acceptPct` / 先申请再碰概率 `requestPct` / 「让 TA 碰碰我」按钮间隔 `manualCool` + `manualCoolUnit`（0=不限；单位可选秒 / 分钟 / 小时）/ 成功概率 `manualPct`（%）/ 回复留言概率 `replyPct`（%）/ 联系人申请动作数区间 `reqMin`/`reqMax` 与直接触碰动作数区间 `touchMin`/`touchMax`（均 1～5，默认 1/3；待回应联系申请最多同时 8 份）/ 字卡来源 `cards.{preset,custom}`；`records` 触碰与申请记录：`kind(touch/request)`、`from(contact/user)`、`action`（首个动作，兼容旧记录）、`actions`（多个动作 id 数组）、`actionSnaps`（自行添加动作的模板快照，删卡后旧记录仍可显示）、`backfill`（离线补算标记）、`card`、`cardSource`、`status(done/pending/accepted/rejected)`、`at/decidedAt/due`、`read`、`reply`、`cardThread`（留言卡多轮回复线程：`from(user/contact/note)`、`text`、`at`、`unread`、`replyDue`；旧 `userReply/taReply` 自动迁移；联系人回复与「TA 这次没回复」未读计入角标）；`state.lastActiveAt` 主动冷却 / `lastManualAt` 按钮冷却；多联系人各自独立存 `byContact.<charId>`） |
| `yanio.contacts.v1` | 多联系人注册表（`activeId` 聊天页当前联系人；`activeByCtx.{sms,dm}` 短信页 / 动态私信页各自选中的联系人，缺省跟随 `activeId`；`list[]` 每位 `{id,name,number,createdAt,names:{sms,moments},avatar?}`；`nextNumber`；`stealTimerAt` 共用偷拿定时冷却；其余联系人聊天档案存 `yanio.chat.v1.archive.<id>`） |
| `yanio.ddz.v1` | 桌面第三页斗地主（`sound` 音效开关默认开；`vol` 斗地主独立音效音量 0–100 默认 70；`music` 背景音乐开关默认关；`autoChat` 赛后自动发聊天开关默认关；`favor` 按联系人 id 记互动好感（±1）；`speed` AI 速度 fast/normal/slow，`level` AI 难度 easy/normal/hard；`stats.{games,wins,losses,streak,best,beans,ldGames,ldWins,fmGames,fmWins,bestMult}`（欢乐豆初始 1000）；`history[]` 最近 50 局回看（`at/code/names/landlord/winner/userWin/mult/spring/delta/beans/after/moves[]`，每步可带 `left[3]` 剩余张数）；`room.{code,createdAt,seats[2],log,game}` 当前房间：`seats` 每席 `{kind:'contact',contactId,name,state:pending/accepted/rejected,due,invitedAt}` 或 `{kind:'ai',name}`；`game` 牌局 `{phase:bid/double/play/over,turn,bidTurn,bidStart,bidCaller,bidReRobDone,bids[3],doubles[3](true/false/'super'),doubleTurn,landlord,bottom,hands[3],acts[3],last,passes,mult,played[],playCount[3],moves[],spring,delta,beans,auto,afterLine,winner,userWin,settled,note,log}`（叫地主/抢地主/反抢/加倍/超级加倍/春天反春/炸弹倍数/豆子结算/托管）；退出重进续房续局） |
| `yanio.monopoly.v1` | 桌面第三页大富翁（`sound` 音效开关默认开；`fast` 快速模式默认关（机器人 200~300ms 行动、动画压缩、移动中点击可跳过）；`autoChat` 赛后自动发聊天默认关；`auto` 托管自动掷骰/决策默认关；`map` 上次选择的地图 small/medium/large；`turnLimit` 上次回合上限 0/60/100（0 不限，到点按总资产结算）；`stats.{games,wins,losses,bestWorth,streak,bestStreak}`；`history[]` 最近 20 局 `{at,code,map,winnerName,userWin,turns,userWorth,players:[{name,worth}]}`；`room.{code,createdAt,map,turnLimit,seats[3],log,game}` 当前房间：`map` / `turnLimit` 可开局前在房间 / 大厅切换；`seats` 每席 `{kind:'contact',contactId,name,state:pending/accepted/rejected,due,invitedAt}` 或 `{kind:'ai',name}`，最多 4 人同桌（我 + 3 位）；`game` 对局 `{phase:play/over,map,turnLimit,players[2..4] 每项 {seat,name,isUser,contactId,color,cash,pos,jail,freeRent,bankrupt},owners{<格>:玩家索引},levels{<格>:0..3},turnIndex,turnCount,dice[2],rollAt,move:{seq,player,from,to,steps},lastLanding:{seq,player,tile,text,tone},afterLine,afterCid,pending:null|{type:'buy'/'upgrade'/'auction',player:0,tile}|{type:'raise',player:0,total,to,reason:'rent'/'tax'/'event',tile,eventId},log[],winner,userWin,startedAt,endedAt,settled}`；可选小地图 20 格 6×6（10 块五组地产 + 2 座车站）/ 中地图 28 格 8×8（16 块八组地产 + 2 座车站）/ 大地图 36 格 10×10（20 块十组地产 + 4 座车站，开局默认打开全屏放大并聚焦当前玩家），外圈四角起点 / 监狱 / 免费停车 / 巡警 / 买地升级收租 / 所得税 / 机会与命运随机事件（14 种：加钱扣钱 / 回起点 / 前进 / 后退 / 前往最近车站 / 进监狱 / 免租券 / 收租日 / 请奶茶）；平衡参数：初始 ¥3000 / 经过起点 +¥500 / 所得税 ¥500 / 租金倍率 ×6 / 车站租金按座数 ¥700·¥1600·¥2600·¥3800 / 联系人买地 72%·升级 60%；支持点地块查看逐级租金与同组进度（未集齐提示还差几块）、点玩家卡看名下地产列表、自己回合内升级/变卖地产、缺钱时变卖地产（已投入 60% 回收，地块回到未售出）筹钱后再支付，无法筹齐可宣布破产；拒绝买地后可按 8 折拍卖（联系人随机应拍）；免租券下次付租免单；托管自动处理你的掷骰 / 买地 / 升级 / 拍卖 / 筹钱；联系人回合可「快进到我的回合」；联系人缺钱由随机卖地兜底；掷骰先摇骰面（约 0.6s）再逐格走（标准约 220ms/格、快速约 70ms/格）并弹落地结果；结算生成联系人随机感言，可发到聊天（`viaMonopoly:1`）或赛后自动发；联系人的买地、升级、抽卡等操作全部只用随机数，不做策略判断；退出重进续房续局） |
| `yanio.flychess.v1` | 桌面第四页飞行棋（`sound` 音效开关默认开、`fast` 快速模式默认关；`stats.{games,wins,losses,streak,bestStreak}`；`history[]` 最近 20 局 `{at,code,winner,winnerName,userWin}`；`room` 当前房间 `{code,createdAt,seats[3] 每席 {kind:'contact',contactId,name,state:pending/accepted/rejected,due,invitedAt} 或 {kind:'ai',name},log[],game}`；`game` 当前对局 `{id,createdAt,now,turn,dice,lastDice,rolled,extra,winner,over,settled,players[4] 每项 {id,name,isUser,contactId,start,planes[-1|0..56],finished},log[]}`，旧根级 `game` 自动迁进房间继续；开局空位由随机路人补上；红/黄/蓝/绿四方各 4 架飞机、外圈 52 格、归航道 52–55、终点 56，掷 6 起飞、撞回对手 / 掷 6 / 到家可再摇、4 架全到家获胜；退出重进续局） |
| `yanio.maze.v1` | 桌面第四页迷宫（和联系人合作逃出：`map` 上次地图 `small/medium/large`；`stats.{games,escapes,bestTime,bestSteps}`；`room` 当前房间 `{code,createdAt,map,seat,log[],game}`，`seat` 为 `{kind:'contact',contactId,name,state:pending/accepted/rejected,due,invitedAt}`（1 个同伴座位，邀请后按概率同意 / 婉拒）；`game` 对局 `{map,n,grid,exit:{x,y},me:{x,y,steps,trail[],done},ta:{x,y,steps,trail[],done,prev},control:'me'/'ta',takeover:{state:none/pending/accepted/rejected,tries,due,retryAt,acceptedAt},startedAt,endedAt,duration,over,result,settled}`；你（左上）和 TA（右下）一起走到中央出口获胜；TA 每 0.7~0.9 秒自动按最短路找路（岔路偶尔绕行），TA 走过一步后可申请接管其方向，同意后方向键 / WASD / 滑动 / 点格控制当前棋子并可随时还回；退出重进续房续局） |
| `yanio.gift.v1` | 桌面第三页礼物 · 小小心意铺（`wallet.{me}` 余额单位分，默认 52000＝¥520（按真实人民币金额显示，不使用虚拟币名称）；`myGoods[]` 自行上架的手作 `{id,name,emoji,fen,cat,wish,img?,at}` 最多 30 件；`records[]` 礼物册 `{id,cid,from:'me'/'ta',gid,name,emoji,img?,fen,cat,wish,note,at,openDue,status:'pending'/'opened',reply,source:'gift'/'vchat'}`，送出后片刻自动送达并随机回一句；`recentCats[]`；VChat 聊天里的 `kind:'gift'` 消息只读汇总进礼物册；仅本机模拟不产生真实交易） |
| `yanio.appcenter.v1` | 桌面第三页应用中心（`{v:1,removed:{<appId>:{at}}}` 记录真正卸载的应用；卸载后桌面 / 底栏图标与绑定小组件隐藏，`Home.openApp` / `YanioShell.open` 拦截，联系人侧主动消息 / 动态社交 / 转发 / 查岗 / 触碰 / VChat / qchat 等按 `Home.appInstalled(id)` 暂停触发；数据保留，重新下载恢复；应用中心本身不可卸载） |
| `yanio.reading.v1` | 桌面第三页阅读（`books[]` 每本 `{id,title,author,format:txt/md/html/epub/pdf,size,addedAt,lastReadAt,totalChapters,progress:{chapter,page,chapterPct,pct,at},readers:[{contactId,state:pending/accepted/rejected,invitedAt,due,decidedAt}],bookmarks:[{id,chapter,chapterPct,label,note,at}],unread,cover?}`（`cover` 为自定义封面 mref / dataURL）；`settings.{theme:paper/sepia/green/parchment/dark,fontSize,lineHeight,fontId,width:normal/wide,acceptPct,activePct,replyPct,msgGap,syncChat}`（`fontId` 只指向自行上传的字体，空串＝系统默认，无内置字体预设；`acceptPct/activePct/replyPct` 为一起看同意 / 主动消息 / 回复概率，`msgGap` 主动消息间隔秒，`syncChat` 书里消息同步到聊天默认关）；`fonts[]` 自行上传字体元数据 `{id,name,size,addedAt}`；`messages.<bookId>[]` 书里消息 `{id,from:me/contact/sys,contactId,text,at,read}`（最多 160 条）；`currentId` / `lastOpenAt` / `readSec` / `readWeekSec` / `readWeekKey`（阅读时长统计）；书内容与字体二进制存 IndexedDB `yanio-reading`，字体只作用于阅读正文且离开阅读即卸载；支持全书搜索、书签笔记与导出；邀请默认同意概率 72%，同意后阅读中有概率主动发消息，可在设置里调概率 / 间隔并可选择同步到聊天；备份 ZIP 的 `extras` 一并打包书库 / 阅读字体 / 全局字体） |
| `yanio.music.v1` | 桌面第三页音乐（网易云，`tracks[]` 曲目 `{id,source:'ncm'/'local'/'url',nid,title,artist,album,cover,origCover,dur,lrc,url,kind,programId,fav,addedAt,plays,lastPlayAt,size,mime}`（`cover`/`origCover` 可为封面 URL、dataURL 或 `idb:<key>` 引用 IndexedDB `yanio-music/covers`；网易云曲目 id 为 `nc_<nid>`，`lrc` 为用户手动覆盖歌词、留空自动取；播客节目 `kind:'podcast'` + `programId`、`nid` 为节目 mainSong id）；`playlists[]` `{id,name,trackIds,createdAt}`；`queue[]`/`qi` 播放队列与下标；`mode` 顺序 order / 单曲 one / 随机 shuffle；`currentId`/`currentTime`/`volume`；`history[]` 最近 120 条；`together` 当前一起听 `{cid,at,inviteId}`；`invites[]` 邀请 `{id,cid,by:me/ta,trackId,trackTitle,at,due,state:pending/later/accepted/rejected,decidedAt}`；`actions[]` 最近 60 条互动记录；`excerpts[]` 最近 24 条摘句；`taFavs.<charId>` TA 收藏的曲目 id；`byContact.<charId>` 按联系人的概率设置 `{invitePct,coolMin,acceptPct,laterPct,nextPct,randomPct,modePct,pausePct,reservePct,favPct,lyricPct,lyricMax,autoChat}`；`lastInviteAt` 按联系人记主动邀请冷却；`lastOpenAt`；`ncmCookie` 网易云 MUSIC_U、`ncmApi` 自填 NeteaseCloudMusicApi 地址、`ncmProfile` `{uid,nickname,avatar}`、`ncmDaily[]` 每日推荐缓存、`ncmDailyAt`、`ncmLists[]` 我的歌单 `{id,name,cover,count}`、`ncmListsAt`、`searchHist[]` 最近搜索；`profile` 我的主页资料 `{name,handle,bio,avatar,banner,theme(mono/ocean/forest/violet/peach/sunset),favLine,updatedAt}`；`look` 音乐美化 `{accent,bg,dmBg,dmBgImg,dmBubble}`（颜色均为 `#rrggbb` 或空串＝默认黑白灰；`dmBgImg` 为 `idb:dm-bg` 引用 IndexedDB `yanio-music/covers` 或空串）；`dms.<charId>` 音乐私信 `{messages[],unread,draft,pending[]}`，每条消息 `{id,from:me/ta/sys,type:text/invite/track/sys,text,trackId,trackTitle,trackArtist,inviteId,at,read}`，邀请一起听复用 `invites[]`，每会话最多 200 条） |
| `yanio.vchat.v1` | 桌面 VChat（原生微信视觉的独立本地聊天小应用，联系人与头像只读桌面通讯录 `yanio.contacts.v1`，不内置任何联系人/示例会话/示例动态，不读写站内聊天：`profile.{name,handle,sign,status,statusId,cover,avatar}`（`cover` 为朋友圈封面 dataURL；`avatar` 为 VChat 我的头像 dataURL；`statusId` 记「设个状态」选中的图标 id 或 `custom`）；`chats.<charId>[]` 会话消息 `{id,from:'me'/'them',kind:'text'/'img'/'packet'/'transfer'/'family'/'gift'/'file'/'voice',text,img(dataURL),at,packet?{amount,bless,opened,openedAt,fromCard,cardId,openedBy},transfer?{amount,note,accepted,acceptedAt},family?{cardId,limit,claimed,claimedAt},gift?{note},file?{name,size},voice?{dur}}`（key 为桌面通讯录联系人 id；`fromCard` 记亲属卡支付；`file` 仅存文件名与字节数作本地卡片展示，`voice` 时长 1–60 秒）；`unread.<charId>` 未读数；`cards.<charId>.{id,cid,limit,used,state:pending/active,createdAt,acceptedAt}` 亲属卡（每位联系人一张，绑定后 TA 用亲属卡发红包从 `limit-used` 扣款，超时待领取自动生效）；`paySlips[]` 微信支付亲属卡扣款凭证 `{id,at,amount,scene,user,cid,cardId,read}` 与 `payUnread`；`posts[]` 好友动态 `{id,cid,text,imgs?[],at,likes[],liked,comments[]:({id,cid,text,at})}`（我的动态 `cid:'me'`，点赞 / 评论记 `'me'`；`imgs` 可选最多 9 张 `data:image/` 或 `mref:` 配图（含截图 / 雪迹图），无文字时可仅有图；可选 `shot`（截图快照对象）/`shots[]`（多张截图快照）/`snow`/`snowWorkId` 标记来源；可由动态设置写入联系人发圈 / 点赞 / 评论与回应）；`settings.{enterSend,days3}`（`days3` 朋友圈仅展示最近三天，默认开）；`look.{dark,fontScale,chatBg,chatBgBy.<charId>,momentsSeenAt}`（`dark` 为 `auto`/`on`/`off`，默认跟随全站夜间、`on/off` 只覆盖 VChat；`fontScale` 字号倍率 0.9–1.3；`chatBg` 全局聊天背景 dataURL、`chatBgBy.<charId>` 单聊背景；`momentsSeenAt` 已看朋友圈时间，用于发现页红点）；`seededAt`；金额字段单位元、保留两位；旧 v1 示例联系人/会话/动态读取时自动清理） |
| `yanio.qchat.v1` | 桌面第三页 qchat（对照最新手机 QQ 界面；联系人与头像只读通讯录，不读写站内聊天：`profile.{nick,qq,sign,avatar}`；`prefs.{autoReply,speed:quick/normal/slow,readReceipt,enterSend,sound,special[],pinned[],muted[]}`；`contacts.<charId>.{presence:online/away/busy/offline/dnd,remark}`；`threads.<charId>.{msgs[],pending[],unread,draft,updatedAt,lastReadAt}`，消息 `{id,from:'me'/'ta'/'sys',kind:'text'/'emoji'/'image'/'voice'/'poke'/'packet'/'transfer',text,src,audio,dur,big,sticker,quote:{from,text},packet:{amount,bless,opened,openedAt},transfer:{amount,note,accepted,acceptedAt},at,read,recalled}`，`pending` 为延迟触发的自动回复 / 戳一戳 / 红包领取 / 转账收款；`zoneLikes[]` 动态点赞；`zonePosts[]` 我的说说 `{id,text,img,imgs,at,likes,likers[],shot?,shots?}`（最多 50 条，`img` 为图片引用）；`zoneFeedPosts[]` 联系人 / 截图 / 雪迹写入的说说 `{id,cid,text,img,imgs,at,likes,likers[],shot?,shots?,snow?,snowWorkId?}`（最多 100 条）；`zoneComments.<postId>[]` 说说评论 `{id,cid,text,at}`（每条最多 50 条）；`look.{navIcons:{msg,contacts,zone,me},navColor,avatarFrame,bubbleColor,theme:blue/mono/brown/sakura/violet/teal/custom,colors:{accent,bg,card},homeBg,chatBg,chatBgBy.<charId>,callRing:{on,activeId,list:[{id,name,ref,at}]}}` 装扮（底部栏图标与选中颜色/off、头像挂件、气泡颜色、主题预设与自定义主色/背景/卡片色、消息主页背景图、全局与单会话聊天背景、多首来电铃声与开关）；`zonePosts[]` 每帖支持 `imgs[]` 最多 9 张（`img` 保留首图兼容）；`createdAt`） |
| `yanio.mailbox.v1` | 桌面第三页信箱（`byContact.<charId>.{letters[],draft,seeded,cfg,nextActiveAt}`；`letters[]` 每封 `{id,kind:'sent'/'proactive'/'reply',seed?,from:'me'/'contact',title,body,imgs?,img?,at,paper:'ivory'/'mist'/'rose'/'night',read,fav,replyTo,replied,noReply,replyDue,replyId,repliedAt}`（`noReply` 为寄出时回信概率未命中，可点「让 TA 回信」强制回；`imgs`/`img` 为信里夹的图引用，取自字卡库表情包/图片；`seed` 种子信不占主动来信每日额度）；`draft` 为写信草稿 `{title,body,paper,replyTo}`；`seeded` 仅首次开封时铺一封欢迎信；`cfg` 按联系人存设置（对齐言字卡 / mochi 信箱）`{minCardCount,maxCardCount,punctEnabled,writeEnabled,dailyMaxLetters,writeProbability,minWriteMinutes,maxWriteMinutes,replyProbability,minReplyMinutes,maxReplyMinutes,useKaomoji,useEmoji,attachSticker,attachImage,minAttachCount,maxAttachCount}`（字卡条数 1–999 默认 20~50、拼接随机标点默认关、颜文字/emoji 默认开、主动写信开关默认开、每天最多 0–99 默认 1、主动概率 0–100 默认 60、主动间隔 1–1440 分钟默认 1~60、回信概率 0–100 默认 80、回信最快/最慢 1–1440 分钟默认 1~480、夹图表情包/图片默认开、张数 0–9 默认 0~1；旧短字段自动迁移）；`nextActiveAt` 为下次主动来信检查时间；寄出信按 `replyDue` 延迟生成 TA 回信，纯本地不读写聊天 |
| `yanio.compass.v1` | 桌面第三页指南针 · TA 方位（模拟联系人位置感知，按联系人 `byContact.<charId>` 保存：`cur` 当前感知 `{dir,dist,power,type(init/sense/auto/ask),ts,auto,touch,text}`（`dir` 正前方/右前方/右侧/右后方/后方/左后方/左侧/左前方/身边/无法判断，`dist` 很近/近/稍远/很远/无法判断，`power` 明显/微弱/若有若无/消失）；`hist[]` 最近 60 条位置时间线（同结构）；`nextAt` 下次自动换位时间；`auto` 自动换位开关默认开；`cfg.{autoMin,autoMax,autoPct,unknownPct,nearPct,touchPct}` 用户可调模拟参数（自动换位间隔小时 0.5–48 默认 2~6、到时换位概率 0–100 默认 100、方向无法判断概率 0–100 默认 8、就在身边概率 0–100 默认 3、触碰彩蛋概率 0–100 默认 4）；`感知一下` / `问 TA 一声` / 自动换位随机生成，不接 GPS、不联网） |
| IndexedDB `yanio-state` | 全站键值数据（表内所有 `yanio.*` 键，object store `kv`）；启动迁移旧 localStorage 并清空原生 localStorage；多标签/iframe 通过 BroadcastChannel 同步；写入按批次事务（durability: strict），不可用/失败退回 localStorage |
| IndexedDB `yanio-media` | 导入的图片二进制 |
| IndexedDB `yanio-materials` | 大字卡库/素材库兜底（内容与 `yanio.materials.v1.<charId>` 同构） |
| IndexedDB `yanio-chat` | 聊天记录兜底（`yanio.chat.v1` 写不进 localStorage 时整份存这里，键 `doc`；键名与数据结构不变，可写时仍走 localStorage） |
| IndexedDB `yanio-voice` | MiniMax 合成语音持久缓存（store `cache`：同句同音色同参数直接重播、不重复扣额度；最多 80 条 / 约 18MB，超出优先丢未播放的预取（未播放最多 20 条 / 7 天过期），再按最久未用丢已播放；新记录存二进制 `buf` + `mime` + 实际 `model` + `text`（朗读内容，下载文件名）+ `played`/`playedAt`（播放真正开始时标记，预取未播为 false），旧 dataURL `data` 记录继续可读；命中更新 `__index` 的 LRU 时间；`__index` 存条数、大小与已播放标记；控制中心 MiniMax 页可查看 / 批量下载已播放或全部（单条直接下 MP3，多条打 ZIP，文件名即朗读内容）/ 清空；存储页可查看占用并单独清除未播放/全部语音缓存；清空全部数据一并清掉） |
| IndexedDB `yanio-reading` | 阅读书库（version 2：store `books` 存书内容，键为书 id：`{id,kind:'chapters',format,title,author,chapters:[{title,html}],size}` 或 `{id,kind:'pdf',format:'pdf',title,author,buffer,size}`；store `fonts` 存自行上传的字体二进制，键为字体 id，对应 `yanio.reading.v1` 的 `fonts[]` / `settings.fontId`；EPUB 解压后图片转 dataURL 内嵌，HTML/EPUB 清洗脚本与外链；清空全部数据一并清掉） |
| IndexedDB `yanio-music` | 音乐本机音频（version 1：store `audio` 键为曲目 id → 本机导入音频 Blob，单文件 ≤48MB；store `covers` 自定义与旧版内联封面（字符串 dataURL，key 为曲目 id 或 `id:o`；曲库 `cover`/`origCover` 写 `idb:<key>` 引用，打开音乐时自动加载并把旧 dataURL 迁入，删除歌曲 / 清空音乐 / 清空全部数据一并删除）；网易云歌曲与歌词走公开接口不入库；完整备份 ZIP/JSON 与清空全部数据一并处理） |
| IndexedDB `yanio-decor` | 装修全局字体（store `fonts`，键为字体 id，值为上传的字体的二进制 ArrayBuffer；对应 `yanio.decor.v1.font.list` / `font.id`；主文档、聊天 iframe、手机 iframe 各自读取并只覆盖界面字体变量，不进入阅读器；清空全部数据一并清掉） |

### 临时键（可丢弃，丢了不影响数据）

| 键 | 用途 |
|---|---|
| `yanio.beta.pull` | sessionStorage：本次会话已拉取的构建号 |
| `yanio.notice.ui` | localStorage：公告 UI 展开状态（本次更新分类 / 展开收起 / 说明手风琴），丢失只回到默认折叠 |
| `yanio.beta.remind.<build>` | 按构建号记「稍后提醒」，弹过就不再弹 |
| `yanio.diag.probe` | 写入后立刻删除，只检测 localStorage 是否可用 |
| `yanio.diag.events` | sessionStorage：信息诊断页最近保活 / 通知事件与最近一次通知实测结果（各最多 5 条，刷新保留、关标签页丢弃） |
| `yanio.mm.route` | sessionStorage：最近一次成功的 MiniMax 接口地址 / 模型 / 音质档，同会话重试优先走它 |
| `yanio.media.<name>` | 图片 localStorage 兜底（正常走 IndexedDB `yanio-media`） |
| `yanio.watch.ui` | localStorage（兼容旧 sessionStorage）：站内浏览器观看页本地偏好（`history` 最近 15 条观看记录含 bvid/aid/title/pic/page/pages/qn/dm/msgDm/scope/startAt；顶层当前视频同构字段；`dmCfg` 弹幕速度/字号/透明度/密度/区域；`dataSaver` 省流、`dmOnly` 仅弹幕、`sendChannel` 一起看发送渠道 chat/sms/dm、`qnV2` 画质档位迁移标记（旧嵌入播放器忽略 quality，首次升级回到最高）、`landBar` 快捷条展开；`webHist` 最近 30 条普通网页浏览含 url/title/host/kind/pic/by/desc/at、`webSaved` 稍后再看最多 50 条同构；控制中心清空数据即丢弃，完整备份会自动带上） |
| `yanio.deco-call.v1` | sessionStorage：聊天 / 短信 / 动态私信各自的装饰挂机通话（`id/ctx/cid/name/at`，最多 8 条并存；只计时 + 挂断，不扣话费、不占麦、不拦切页，也不写底栏通话记录；刷新恢复，关标签页即清） |

## 验证清单（每次改完至少走一遍）

0. `python tools/check-site.py` 必须全绿（入口引用、绝对路径、JSON、JS 语法、`_legacy` 隔离、存储键登记、资源内容哈希）；改完 js/css/html 先跑 `python tools/stamp.py`；涉及字卡 / 接龙 / 多联系人可再跑 `node tools/test-core.js`；涉及聊天框权限可跑 `node tools/test-chatperm.js`。
1. `python -m http.server 4173`，打开 `index.html`，控制台 0 报错，Network 0 个 404。
2. 桌面：动态 / 字卡库 / 相册 / 收藏 / 统计 / 设置 / 通话 / 短信 / 浏览器 / 相机 逐个打开再返回；存储与数据走控制中心「数据」。
3. 聊天：进入 → 发消息 → 收到回复 → 星标收藏 → 左上角返回桌面。
4. 手机：查手机 → 解锁 → 10 个应用逐个进出 → 右下角横条 / 手机屏右上角 × 回桌面。
5. 刷新后数据仍在；`控制中心 → 数据 → 清空主页数据`、`设置` 保存正常。
6. 390×844 与 1440×900 都无横向溢出。
7. 真机适配（`src/shared/mobile.js` + 三份 `mobile.css`）：320×568 / 360×640 / 844×390 横屏不裁切（矮屏桌面可滚）；聊天点输入框时输入栏抬到键盘上方、消息不被挡；桌面短信 / 聊天设置里打字面板不被键盘盖；地址栏主题色跟着夜间模式，加到主屏幕全屏打开。

## 当前状态

- 2026-12-13：完成三视图拆分；旧的 `js/`、`css/`、`_archive/`、`_tools/` 已移入 `_legacy/old-build/`；拆分前快照在 `_legacy/pre-split-20261213*/`。
- 聊天以极光版为准（`views/chat`）；纸感旧聊天只保留在 `_legacy/`，不再参与运行。
- 动态页为完整黑X 壳：主页/搜索/通知/私信/我 + 设置；默认浅色，可切暗黑并记住。
- 短信与动态私信共用聊天联系人；聊天改名自动同步，TA 会回复并主动发消息。
- 聊天 / 短信 / 私信可长按互转；TA 按设置里的概率与冷却监视转发，主动消息的时间在设置「主动」页。
- 动态私信支持图片 / GIF 真发送、已读回执、搜索；短信同步显示图片 / GIF；没有陌生账号 / Requests。
- 查手机原有 9 个应用 + 2026-12-15 新增第 10 个「健康」（TA 的心率：今日曲线与事件峰值由聊天 / 短信 / 私信 / 通话 / 动态 / 被察觉叠加，同一天稳定；锁屏心率胶囊可点开半屏心率页，模型不写新存储键）且都是桌面对应页的对面视角：聊天直接嵌原生聊天页 `?pov=ta`，保留原生底栏，可用梦角手机给自己发消息（数据带 `viaPhone`：梦女聊天/短信/私信里仍算联系人账号并标「由联系人发送」，梦角手机里算用户发的并标「由用户发送」；有概率被抓包），右上角「草稿」抽屉从字卡库抽取；手机短信补原生 iMessage 输入栏；短信 / 动态 / 通话分别用原生 iMessage / 黑X / iOS 电话；相册收梦女发过的图并可「字卡 +1」；相机黑屏自动转模拟（也能走桌面原相机兜底、导入图片），照片只进梦角相册；锁屏可「申请看手机」或「偷偷进入」；应用内不显示手机状态栏。
- 聊天顶栏点联系人头像可看双方在线状态 / 心情；我的状态可用梦角的状态 / 心情字卡或手动输入更换；梦角每回一条消息后按桌面设置「监视」的概率直接换我的状态或弹窗申请。
- 桌面顶栏中间的小横条（或在顶部下滑）拉下控制中心，12 格：音效 / 来电铃声 / 后台保活 / 通知弹窗 / MiniMax 语音 / 桌面美化 / 手机锁屏 / 信息诊断 / 夜间模式 / 全屏模式 / 免打扰 / 数据；功能页沿用设置页的纸卡排版。音效与铃声按事件分开（聊天消息 / 短信 / 动态私信 / 动态互动 / 我发出 / 点按 / 拨号按键 / 语音来电 / 视频来电），每个事件可选内置音或上传音频（拨号按键走 iOS 式双音，只给开关和试听）；保活默认「混音优先」是近无声 WebAudio（不抢别的 App 音频焦点，可与其他 App 视频并行，iPhone 锁屏后可能被系统挂起）；可选「后台优先」走 `<audio>`+MediaSession+playback，锁屏更稳但会暂停其他 App 音频；上传自定义音频在两种模式下都走 `<audio>`；关掉即彻底释放，且不会再被自动打开；MiniMax 可直连官方 t2a_v2：聊天 / 短信 / 动态私信 / 手机短信都能朗读（长按菜单 + TA 文字消息气泡右下角常驻矢量播放 / 停止键，设置可关）；文本先清洗 emoji / 颜文字（ASCII 与括号颜文字、2333 等不念），支持中英日韩；同句同参数走 IndexedDB `yanio-voice` 持久缓存（MiniMax 页可查看 / 清空、最多 80 条约 18MB），支持拉取模型 chips 与否定词情绪判定；切回桌面 / 关面板 / 离开应用自动停播；免打扰按 23:00–07:00 三档（每晚问我 / 到点自动 / 不用了），夜里拦 TA 主动消息与主动发圈；夜间模式是整站深色（桌面 / 聊天 / 手机）。桌面「数据」已改为「统计」，存储与导入导出在控制中心「数据」；「手机锁屏」是设计我自己的锁屏：设计页带手机比例实时预览，可选壁纸/压暗/模糊、时钟字体字号、文案、通知、左右快捷键与 4 位密码（忘记可用内测口令强制解锁），可全屏预览或「立刻锁屏」后回桌面。
- 内测公告：首次进入要输内测口令（56764398，前端软门槛）；解锁后按版本弹一张纸白公告（作者署名在顶部；本次内测 / 使用须知（禁止许愿·二传链接·二传密码）/ 未成年人 / 灵感借鉴 / 网络已有想法（附「本网站不是小手机」说明）/ 版号更新），关掉后顶栏留「内测公告」胶囊可再打开。版号 v0.1.0 存 `version.json`，开屏自动检查、发现新版胶囊变「新版」并提示，一键带构建号刷新拉取。

- 2026-12-26 桌面扩为四页：第一页常用应用（留言卡 + 天气/日历）；第二页日历/收藏/联系人/查手机/阅读/信箱/指南针/被查岗（顶部动态主页 + 向日葵，上下通栏叠放）；第三页统计/雪迹/问心/触碰（顶部「慢慢记」纸页卡 + 心跳/雪迹小卡）；第四页迷宫/斗地主/大富翁/飞行棋（顶部「玩一会儿」纸页卡 + 游戏战绩卡）；四页顶部与宫格起点对齐（详见 FILEMAP 桌面分页）。
## 协作日志

日志单独维护在 [`docs/collab-log.md`](docs/collab-log.md)：追加式，新条目写在最上面，每条 ≤100 字（日期、改了什么、哪些文件、自测结果）。改完代码去那个文件追加，不要在本文件里堆记录。
- 2026-12-20 桌面新增第三页「斗地主」：手机框桌面左右翻到第 3 页进入，可开房间、邀请通讯录联系人（对方同意/拒绝，可再邀或路人补位）、叫地主 / 提示 / AI / 炸弹翻倍 / 战绩，数据存 `yanio.ddz.v1`。
