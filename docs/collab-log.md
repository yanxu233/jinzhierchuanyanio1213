- 2026-12-27 修 vchat 通知点进去没消息：通知来自朋友圈，横幅/系统通知点击直达朋友圈并定位动态；改 core/social/control/vchat；自检+单测绿
- 2026-12-27 发版 0.4.2（20261227k）：公告 26 条（视觉/日期/聊天/底栏/存储修复）；改 version/notice/入口哈希；自检绿
- 2026-12-27 第四页八枚小游戏图标统一为前三页细线单物画风：迷宫螺旋/扑克牌爱心/小屋/纸飞机/西瓜切片/2x2 线框棋盘/单颗四芒星(去圆点)/双牌弧线；改 index.html；四页实尺寸对照绿
- 2026-12-27 聊天补强：异步语音发送绑定发送时联系人，回话配置按联系人读取；改 chat/core.js、入口哈希；自检+单测绿
- 2026-12-27 补修日期：收藏跨年日期、记录页非法日期、诊断/导出文件名本地日期、锁屏日期定时刷新、共享 parseDay 严格校验；改 favorites/recordkit/control/cards/util/phone ui；自检+全单测绿
- 2026-12-27 重绘第四页四款小游戏图标（合成改三纹西瓜、2048 改 2x2 棋盘、消灭星星改柔和四芒星、连连看改双牌连线）；改 index.html；自检通过（idb-storage 哈希项为并行改动）
- 2026-12-27 指南针图标精修：保留圆环＋菱形指针＋中心点，对称几何、放宽指针与缩小中心点避免糊团；改 index.html；自检绿
- 2026-12-27 桌面红包矢量图重绘：竖版封口红包＋¥ 印记，替换原手提包感线描；改 index.html、入口哈希；自检绿
- 2026-12-27 修聊天切联系人打断正在输入与回复：队列/字卡/信号阻挡按联系人独立，后台写各档案，切回恢复输入态；改 chat/core.js、入口哈希；自检+无头实测绿
- 2026-12-27 修日期计算：装修纪念日卡过去日期算反、日历未来日期 0 天、纪念日卡跟当前联系人、跨时区/夏令时今昨与天气标签、收藏月末溢出；改 decor/calendar/widgets/weather/favorites 等；单测绿
- 2026-12-27 短信视觉精修：单联系人顶栏去胶囊、气泡层次与组间距、已送达对齐、输入栏细线蓝环与灰态发送键、时间线/空态更轻；改 sms.css、native-night.css、入口哈希；自检绿
- 2026-12-27 重绘第三页天气矢量：晴/少云/多云/阴/雾/雨/雪/雷雨 8 套 64×64 纸墨插画 + 主图光晕轻浮动，同步新 i-weather 图标；改 weather.js/css、index；自检+日夜截图绿
- 2026-12-27 桌面小组件去掉茶棕强调色，改为纯墨色层级（深墨/墨灰/浅墨底）：待回复与未读标签/信封图标/今日使用柱/心跳线/未读红点全部中性化，保留向日葵低饱和插画；改 widgets/page2/page34/css、入口哈希；四页截图实测更干净，自检绿
- 2026-12-27 短信顶栏仅一个联系人时隐藏「>」切换按钮并对称补白；改 sms.js/sms.css、入口哈希；自检+单测绿
- 2026-12-27 桌面小组件配色收口：页1-4 小组件统一纸白墨色 + 单一低饱和茶棕强调（--wg-accent），待回复/未读/心跳线/使用柱/信箱图标不再分蓝绿粉金；向日葵 SVG 降饱和到暖纸色系；改 widgets/page2/page34/css、index 配色、哈希；自检+四页截图实测绿
- 2026-12-27 修聊天表情包开合卡顿（Blob URL+缓存）与问心卡顿（归一/搜索缓存、记录分页）；decor 拖拽防越界；改 stickers/wenxin/decor；自检+实测绿
- 2026-12-27 修底栏固定四枚：5 枚归一/不足补回/拖拽不增不减/多余回默认宫格，CSS 兜底；恢复默认排列提示底栏改音乐；改 decor/dock、test-decor；自检+单测+无头实测绿
- 2026-12-27 存储同步优化：广播去 oldValue，大值与草稿落盘后只发失效信号由各窗回读，草稿 1.5s；改 idb-storage/core、入口哈希；自检+单测绿
- 2026-12-27 桌面第四页「合成大西瓜」改名「合成」并重绘 i-merge 为整瓜条纹矢量图标；改 index/appcenter/core/merge、FILEMAP；自检绿
- 2026-12-27 聊天加号面板图标改为与桌面统一的白底单色，去掉功能副标题；改 plus.js/css、入口哈希；自检绿
- 2026-12-27 vchat 朋友圈个性签名上移到封面下方紧贴位置，右侧预留头像空间防遮挡；改 vchat.css、入口哈希；自检绿
- 2026-12-27 修大富翁开房间栏按钮被 flex 压缩裁掉；修聊天底部露出桌面四键（仅真键盘让位，忽略地址栏假 --kb）；改 monopoly/mobile.css、mobile.js、两项测试；自检+单测+无头实测绿
- 2026-12-27 修问心接龙断链卡死（断链停等换卡/返回，不再原地重绘死循环）；修查手机动态其他联系人评论头像名字全变当前机主（按 byId 区分）；改 wenxin/moments、入口哈希；自检绿
- 2026-12-27 发版 0.4.1（20261227j）：公告 31 条（商城选框/快捷面板/VChat 状态与朋友圈/小组件/2048/体验修复）；改 version/notice/入口哈希；自检绿
- 2026-12-27 vchat 发表朋友圈补实位置/提醒/可见范围选择、拍摄与相册来源菜单、草稿箱、图片拖拽排序；改 vchat.js/css、test-vchat、AGENTS；单测+自检+无头实测绿
- 2026-12-27 2048 移除屏幕方向键按钮（保留滑动与键盘方向键）；改 g2048.js、minigames.css、入口哈希；自检+单测绿
- 2026-12-27 桌面商城礼物详情新增「发到哪个聊天框」：聊天/vchat/qchat/短信四选，送礼后按所选落到对应聊天框并记入礼物册；改 gift.js/css、入口哈希、FILEMAP；自检绿
- 2026-12-27 聊天快捷面板细节优化：礼物分类横向滚动+显示更多分页、弹层打开聚焦/回车发送/雪迹字数统计；改 chat-quick/js+css；自检+无头绿
- 2026-12-27 vchat 联系人状态改为从「设个状态」预设随机抽（真实图标+名称）或按概率用朋友圈同源字卡文案，不再读聊天状态/心情卡；抽共享 shared/vchat-status.js；改 shared、home/{vchat,social}、index、FILEMAP；单测与 check-site 绿。
- 2026-12-27 vchat 发表朋友圈保留多行换行；有内容点取消先确认放弃并清草稿；改 vchat.js、入口哈希；自检+单测绿
- 2026-12-27 桌面正方形小组件统一尺寸：四页列间距改 10px，第三页心跳/雪迹也按卡片宽度做正方形并让上方卡补高；改 widgets/page34.css、pager.js、入口哈希；自检绿
- 2026-12-27 vchat 发表朋友圈页按微信重排：白底顶栏取消/发表、自适应大字输入区、3 列九宫格、所在位置/提醒谁看/谁可以看行；改 vchat.js/css、入口哈希；自检+单测+截图绿
- 2026-12-27 vchat 联系人状态改为按真实内容显示：字卡 emoji / 选中或同名预设图标 / 纯文字，缺图标不再套笑脸或随机图标；改 home/{vchat,social}.js、vchat.css；单测与 check-site 绿。
- 2026-12-27 vchat 朋友圈封面顶栏相机/返回图标与昵称改为常白带阴影，点右上相机正常全屏打开发表朋友圈；改 vchat.css、入口哈希；自检+无头实测绿
- 2026-12-27 发版 0.4.0（20261227i）：补全 85 条公告（商城/第四页小游戏/聊天快捷面板/VChat/字卡库/迷宫）；改 version/notice/入口哈希；自检绿
- 2026-12-27 vchat 引用改为微信式独立灰框：气泡下方圆角灰块内联「昵称：内容」，昵称同灰 #656565；改 vchat.js/msg-actions.css、入口哈希；单测+自检绿。
- 2026-12-27 vchat 聊天顶栏去掉名称旁常驻小耳朵图标，默认不显示任何状态按钮，仅联系人设置有效状态时显示状态入口；改 home/vchat.js、vchat.css、FILEMAP；check-site 绿。
- 2026-12-27 功能页配色统一纸墨：商城分类色/问心/触碰/指南针/联系人徽章/日历/信箱/天气/红包收敛中性，聊天类页面保持原样；改 tokens/night 与相关 css/gift.js；自检+截图绿
- 2026-12-27 聊天加号礼物/音乐/雪迹/问心/触碰改为聊天内快捷面板直接选发，右上角留完整应用；改 chat-quick/plus/core/gift/css；自检+单测+无头绿
- 2026-12-27 第四页重排：向日葵改回同高，下方放今日使用时长与信箱未读两个正方形；新增使用记录与未读统计；改 index/page2/pager/usage/css、文档；自检+实测绿
- 2026-12-27 第四页加四款小游戏：合成/2048/消灭星星/连连看（纸白重设计），含公共规则与单测；改 index/core/appcenter/minigames、文档；单测+自检+无头绿
- 2026-12-27 被查岗界面改版：去掉米黄渐变/金色标签/彩色统计块，统一纸白单色卡片、黑色主按钮与细分隔统计，放大字号与间距、夜间同步；改 checkin.css/checkin-ui、入口哈希；自检绿
- 2026-12-27 qchat 我的页补上头像入口：点大头像直接选图换头像，点资料卡打开编辑资料（含更换/恢复默认头像）；改 qchat.js/css、入口哈希；单测+自检绿
- 2026-12-27 桌面留白居中：按剩余高度自动下移四页内容，顶部/底部留白均衡且宫格对齐，矮屏滚动模式不动；改 pager.js、哈希；自检+实测绿
- 2026-12-27 qchat 空间动态：联系人/评论昵称改常态墨色不再亮蓝；空间背景默认纯白可上传/恢复（右上角空间设置+个人装扮，存 look.zoneBg）；改 qchat.js/rules/css、单测、文档；单测+自检绿
- 2026-12-27 修第四页游戏音效顶停音乐：斗地主/大富翁/飞行棋复用全站共享 AudioContext 不再各自新建；改 control/doudizhu/monopoly/flychess、入口哈希；自检+无头实测绿
- 2026-12-27 商城视觉升级：顶部改礼金卡、两列礼物卡带分类色封面与心愿、详情/表单/弹层放大并补夜间、修弹层标题不可见；改 gift.js/css，0.3.45；自检+无头实测绿
- 2026-12-27 修音乐小组件不同步：第二页隐藏时也持续刷新音乐卡，补 quick-app-close/pageshow/focus 刷新与播放中每秒兜底重绘；改 page2.js、入口哈希；无头实测隐藏页也能跟上播放
- 2026-12-27 桌面二/四页调整：向日葵移到第四页顶部（删玩一会儿与战绩卡）；第二页音乐下方放查岗记录、联系人收藏两个正方形小组件；被查岗应用重做为默认记录页+设置页签、按联系人筛选、记录字号放大；改 index/page2/pager/page34/checkin-ui/appcenter/css/文档/哈希；自检+实测绿
- 2026-12-27 qchat/vchat 表情面板补四类标签、来源 全部·预设·公用·专属、分组筛选；改 qchat/vchat.js/css、FILEMAP；单测+自检+无头绿
- 2026-12-27 回复设置新增「跟随当前聊天框」：默认开 30 分钟，6 框发消息/开会话记活跃框，主动消息与自动查岗只落当前框；关掉后可手动勾 6 框主动权限与频率；改 reply/chatperm/contacts/checkin/6框/settings/css/测试/文档；单测+自检绿
- 2026-12-27 VChat 修：相机失败改浮层提示+重试/选择图片（8s 超时）、图片改存媒体库 mref（封面/头像/背景/聊天/动态，兼容迁移）、骰子/表情优先按内容回话；改 vchat.js/css、测试、文档、哈希；单测+自检+无头实测绿
- 2026-12-27 迷宫地图池扩到 21 种地貌（新增疏林/厅堂/螺旋/棋盘/梯田/斗兽场/孤岛/溶洞/双心）+ 随机尺寸 + 随机地标，连续两局不撞地貌尺寸；改 maze.js、单测、文档；单测+自检绿
- 2026-12-27 短信贴纸外框恢复原版（大圆＋斜角小尾巴＋独立小圆点），撤回 0.3.42 的圆角小气泡改版；改 sms.css、入口哈希；自检绿
- 2026-12-27 VChat 表情/表情包面板按微信重做为输入栏下半屏内嵌：8 列表情网格+最近使用、底部图标分类（表情/表情包/emoji/图片/颜文字）、发送后保持、桌面聚焦输入/移动端点击输入收起；改 vchat.js/css、FILEMAP；单测+无头实测绿
- 2026-12-27 字卡库修复：添加草稿保活、单删确认、图片大图/语音试听、导入预览切范围、专属联系人库内切换、批量勾选清空、TXT 目标选择/校验、心情分组、夜间样式、弹层焦点、搜索防抖、分组删除确认、孤儿媒体清理；改 cards.js/css、night.css；自检+单测+无头实测绿
- 2026-12-27 vchat 联系人状态：按概率从字卡库自动设 24h 状态并记入 statusLog；联系人与我朋友圈页新增「朋友圈 / 状态记录」页签，点击状态看详情；回复设置→动态新增 vchat 状态开关/概率/间隔/每日上限与试发；改 vchat/social/moments-config/settings/css/测试/文档；test-vchat 与 check-site 绿
- 2026-12-27 桌面重排：主页卡移第三页（组件在上应用在下）；第二页加音乐小组件；改 index、page2、page34、pager、music、appcenter、css；自检+实测绿
- 2026-12-27 迷宫加难：12 种地貌随机种子、迷雾探索、1–3 把钥匙开出口、按路线限时；补 TA 接管我（可请求/主动提议/拿回）；改 maze.js/css、单测、文档；单测+无头绿
- 2026-12-27 应用中心：卸载指南针/心跳/阅读隐藏装修自选小组件并收起空组；卸载音乐停播并隐藏音乐卡；改 appcenter.js/css；32 应用逐个实测+界面回归绿
- 2026-12-27 统计页加联系人筛选（全部/某位联系人，聊天与通话分开统计）；日历当日回顾按选中联系人过滤动态/通话/短信；改 data/calendar/css/文档；自检+单测绿
- 2026-12-27 VChat 长按菜单改为微信原生纯文字白底横排+指向气泡小三角，按住气泡压暗；引用块改灰底框、输入框引用条同步；改 msg-actions.js/css、vchat.js、哈希；自检+单测绿
- 2026-12-27 商城 UI 重做：紧凑头+余额胶囊、搜索/分类吸顶、分类弹层含件数与最近逛过、三列卡片每次 36 件分页加载；改 gift.js/css、公告、文档；0.3.44，自检绿
- 2026-12-27 VChat 表情面板补：点外关闭后同步笑脸按钮激活态、底部加安全区，文字/表情发送补聊天截图钩子；相机切后台停流；改 vchat.js/css、哈希；自检绿
- 2026-12-27 VChat 朋友圈封面去掉山丘月亮装饰，改为纯灰纯色底（#e0e0e0，夜间 #2a2a2a），顶栏与「我」字随底色自动反色；改 vchat.css、入口哈希；自检绿
- 2026-12-27 礼物改名商城并扩库：20 类 432 件（原 9 类 60 件），桌面/入口/vchat/红包余额文案同步，公告去其他站名；改 gift 等、公告与文档；0.3.43，单测+自检绿
- 2026-12-27 VChat 表情包改用聊天原生字卡库面板（四类/两本书/分组/大小表情/位置记忆），拍摄改为 VChat 内应用相机；改 vchat.js/css、测试、文档、哈希；单测+自检+无头实测绿
- 2026-12-27 日历纪念日按联系人独立：桌面卡/弹层跟随当前联系人，月历可切联系人并标其他联系人纪念日；改 calendar/widgets/css/文档；自检+单测绿
- 2026-12-27 聊天/qchat/VChat 快捷应用改为页内承载完整应用（原聊天不销毁，退出即回原聊天，原生功能全可用）；改 chat-quick/music/wenxin/touch/gift/vchat、文档；单测+无头绿
- 2026-12-27 发版 0.3.42（20261227e）：补全 35 条公告；桌面重排与回复设置、vchat 朋友圈/骰子、短信装修、音乐私信、账号昵称；改 version/notice/入口哈希；自检单测绿
- 2026-12-27 VChat 骰子去掉消息气泡与尾巴，改为骰子方块直接浮在聊天背景上；改 vchat.js/css、入口哈希；自检绿
- 2026-12-27 VChat 会话行分隔线调浅：改用 --wx-border（#e5e5e5）贴近微信灰底细线；改 vchat.css、入口哈希；自检绿
- 2026-12-27 桌面二/三页重排：二页应用中心/联系人/被查岗/查手机/指南针/信箱/阅读/日历，三页统计/收藏/红包/礼物/天气/雪迹/问心/触碰；改 index/appcenter/decor(layoutRev 4)/page2.css/文档；自检绿
- 2026-12-27 短信装修：点头像打开，传背景图/遮罩、改双方气泡色、引用样式/署名/缩略图、时间轴开关；存 yanio.sms.look.v1；改 sms.js/css、storage、util、文档；自检+实测绿
- 2026-12-27 随机贴纸回应只在短信生效：移除动态私信自动贴纸与渲染，拆分设置仅短信显示该卡；改 sms/contacts/moments/settings、文档；自检绿
- 2026-12-27 VChat 会话行底部分隔线改为通栏（去 76px 左缩进，左到右整条显示）；改 vchat.css、入口哈希；自检绿
- 2026-12-27 聊天/qchat/VChat 加号补礼物/音乐/雪迹/问心/触碰，直达完整应用并可回原聊天；改 chat plus/core、qchat/vchat、gift/xueji/touch、chat-quick、文档；单测+无头绿
- 2026-12-27 音乐私信视觉精修：列表宋体/细分隔/渐变未读，顶栏头像描边+听歌律动，气泡卡片与输入栏柔光，加号面板改三宫格；改 music.js/css、入口哈希；单测/语法绿
- 2026-12-27 音乐私信联系人回话改用字卡库（文字/颜文字/emoji/表情包/图片，多轮尽量不重复，语音卡跳过）；改 music.js、AGENTS；自检+单测绿
- 2026-12-27 桌面第二页动态主页卡删除底部「查看我的主页」按钮，卡片恢复整卡点击（保留键盘 role/tabindex）；改 index.html、page2.css、入口哈希；自检绿
- 2026-12-27 桌面【设置】改名为【回复设置】：改桌面图标/页头/应用中心与相关提示文案，入口哈希；自检通过（仅剩原有 sms.js 未登记键）
- 2026-12-27 音乐私信页收口为纯聊天：列表去 hero/提示，会话合并顶栏并隐藏底部导航，点歌/分享/邀请一起听收进输入栏「+」面板；改 music.js/css、入口哈希；单测/语法绿，check-site 仅剩 sms.js 未登记键
- 2026-12-27 VChat 聊天加号面板新增「骰子」：随机 1–6 点、掷骰翻滚动画、骰子消息气泡与预览，联系人按点数回话；改 vchat.js/css、测试、文档、哈希；单测+自检绿
- 2026-12-27 修 VChat 会话行底部分隔线发虚：0.5px 半透明改 1px 实色 #d9d9d9（夜间 #2c2c2c），DPR 1/1.25 下均清晰；改 vchat.css、入口哈希；自检绿
- 2026-12-27 修 VChat 朋友圈头像下半截被裁：去掉封面容器 overflow:hidden（保留封面图层自身裁切）；改 vchat.css、入口哈希；自检绿
- 2026-12-27 联系人昵称分层：通讯录昵称固定并全页面显示；聊天/音乐/动态/VChat/qchat 账号昵称独立可改不覆盖；改 contacts/shared、hub、settings、moments、vchat、qchat、chat、calls、文档；自检单测绿
- 2026-12-27 聊天加号面板去灰：改纯白底、图片/红包/通话改蓝红绿彩色图标并加深文字，夜间同步；改 chat/plus.css、入口哈希；自检绿
- 2026-12-27 短信贴纸外框保留圆角气泡 + 贴合尾巴，配色恢复原样：自己浅灰白 / 对方蓝（夜间深灰 / 蓝）；改 sms.css、入口哈希；自检绿
- 2026-12-27 VChat 朋友圈仿微信改版：顶栏滚动实色、赞/评论气泡、行内评论与回复、相对时间、长文折叠、九宫格统一、多图预览、全屏发布、新动态提示；改 vchat.js/css、测试、文档、哈希；单测+自检绿
- 2026-12-27 短信贴纸外框改版：改为圆角迷你气泡 + 贴合气泡的小尾巴（去思考泡泡圆点），底色随自己蓝 / 对方灰同步夜间；改 sms.css、入口哈希；自检+浏览器实测绿
- 2026-12-27 VChat 礼物卡片重排不挡字，+ 礼物改为打开桌面商城真实选礼赠送并回写 VChat 卡片；改 vchat/gift.js/css、测试、文档；单测+自检绿
- 2026-12-27 发版 0.3.41（20261227d）：VChat 朋友圈直达/表情包与拍一拍、短信顶栏与贴纸外框修复、长按点击修复、收藏清理；改 version/notice/哈希；自检+VChat 单测绿
- 2026-12-27 五聊天框长按补齐：VChat/音乐私信加引用收藏撤回删除多选；qchat 加朗读转发收藏多选；短信/私信加撤回删除存相册多选；收藏页汇总 qchat/VChat/音乐私信；新增 msg-actions；改 vchat/music/qchat/sms/moments/favorites/入口；自检单测无头绿
- 2026-12-27 VChat 聊天补原生功能：表情面板新增「表情包」字卡库页签、加号面板加表情包/拍一拍、双击头像拍一拍；表情/加号面板移到输入栏下方（同 QQ）；改 vchat.js/css、入口哈希；自检+单测绿
- 2026-12-27 VChat 会话行下补灰线（内缩 76px、夜间浅色线），删消息页右上角冗余搜索聊天记录图标（保留白框搜索）；改 vchat.js/css、入口哈希；自检+单测绿
- 2026-12-27 修短信顶栏跑偏：空顶栏操作位不再占位挤偏居中标题；短信贴纸外框统一 44px 恢复饱满；改 panel.css、sms.css、哈希；自检+实测绿
- 2026-12-27 VChat 去掉无作用发现页：底栏恢复微信/通讯录/朋友圈/我，朋友圈回到底部标签，移除未实现入口；改 vchat.js/css、测试、文档；单测/自检绿
- 2026-12-27 发版 0.3.40（20261227c）：补全 0.3.39 后更新公告（新四应用/联系人六账号/信箱/VChat/五框消息操作等 45 条）；改 version/notice/notice-history/入口哈希；自检单测绿
- 2026-12-27 VChat 消息页会话列表改与微信灰底同色（去掉白条底和顶栏/搜索区分隔线），行间改用浅灰分隔；改 vchat.css、入口哈希；自检绿
- 2026-12-27 短信顶栏收紧：桌面/手机顶栏 96/90→72px、头像 50→42px、状态栏 44→36px，去掉顶部多余空隙；改 sms.css、app-sms.css、入口哈希；自检+无头实测绿
- 2026-12-27 阅读器打开时骨架屏→正文二次 render 会重播整页淡入（闪一下）；改为每次打开只在首帧播一次入场动画；改 reading.js/css、入口哈希；自检+阅读单测绿
- 2026-12-27 同类闪屏排查：qchat 消息气泡动画只给新增消息（不再每次重绘全量重播），VChat 发送键去掉每次重绘弹入动画，音乐私信消息动画只给新消息；改 qchat.js/css、vchat.css、music.js/css、入口哈希；自检+单测绿
- 2026-12-27 修手机端键盘上方大段空白与自动填充白条：可视/布局基线解耦防地址栏高度误算进 --kb；触屏动态输入统一转 search（密码保持圆点遮挡）；改 shared/mobile.js、test-keyboard、入口哈希；单测 48 项+自检绿
- 2026-12-27 VChat 更像微信：底栏加发现页、首页常驻搜索去星、资料/设置分组、聊天灰底气泡字号输入栏、加号与表情面板、语音条宽、推入转场、单图比例、深色/聊天背景/字号；改 vchat.js/css、测试、文档；单测/自检绿
- 2026-12-27 去掉大 emoji 的 drop-shadow 滤镜，修复 Windows 下短信（及聊天/私信）大表情自带灰色方块阴影；改 sms/moments/messages CSS、入口哈希；自检绿
- 2026-12-27 桌面第一页留言卡小组件照片改为完全独立，不再自动跟随头像和昵称库；选择面板新增「从头像库选」显式应用；改 widgets.js/css、decor.js、入口哈希；自检绿
- 2026-12-27 qchat 分组标题改轻量小标题（置顶加图钉、去掉整条灰底），移除底部页签切换淡入位移动画消除闪屏；改 qchat.js/css、入口哈希；自检绿
- 2026-12-27 VChat 联系人回话改为从字卡库抽卡（主字卡/颜文字/emoji/表情包/图片/语音，内置 reply.* 兜底，空库才用兜底话术），语音卡可播放；改 vchat.js/css、test-vchat；单测+自检绿
- 2026-12-27 非真全屏时面板状态栏只在桌面显示、其他页隐藏，避免与手机原生顶部栏叠双；真全屏恢复；改 control.js、panel.css、入口哈希；自检绿
- 2026-12-27 第三页去「慢慢记」卡并增红包/礼物/天气/应用中心（真卸载可重下、隐藏入口并停联系人触发）；改 index/core/widgets/contacts/social/relay/checkin/xueji/touch/vchat/qchat/storage，新四模块与CSS、文档；自检单测绿
- 2026-12-27 重设计第二页「联系人」为六账号中心：查看聊天/短信/音乐/动态私信、VChat、qchat 状态与未读并直达；新建联系人同步开通六账号；改 contacts-hub.js/css、calls/sms/music/vchat/qchat、入口、FILEMAP；自检单测绿
- 2026-12-27 信箱补全设置对齐言字卡/mochi：字卡条数·随机标点·颜文字/emoji·主动写信每日上限/概率/间隔·回信概率/分钟区间·夹图开关/张数，生成信件与夹图生效；改 mailbox.js/css/测试、文档；信箱单测+自检绿
- 2026-12-27 重设计桌面第四页「大富翁」矢量图标：井字格换为骰子＋小房子，26/58px 与夜间可辨；改 index.html、日志；自检绿
- 2026-12-27 信箱顶栏右上角加设置齿轮：按联系人设回信概率/回信延迟/主动来信开关·概率·间隔，设置页可切换联系人；新增主动来信与未回信态；改 mailbox.js/css、core/index/panel/night、文档；自检+信箱单测绿
- 2026-12-27 同类未读排查：VChat/音乐私信/聊天/私信同样不计转发回显未读；VChat 未读角标从头像移到行右；改 chatbox/vchat/contacts、vchat.css；自检+单测绿
- 2026-12-27 短信贴纸面板只读「短信贴纸」分类（不读 emoji 分类）；该分类可切换添加单个 emoji 或透明底图片并校验；改 sms/cards.js/css、文档；自检+浏览器实测绿
- 2026-12-27 qchat 会话未读改到右侧时间下方（不再压头像），跨页转发回显自己的消息不再计未读；改 qchat.js/css、chatbox.js；自检+qchat 单测绿
- 2026-12-27 短信贴纸面板只显示单个 emoji（多 emoji/夹文字不进），字卡库说明并校验单 emoji / 透明底图片，修点已有贴纸不开面板；改 sms/cards.js、文档；自检+浏览器实测上传贴图绿
- 2026-12-27 qchat/VChat 点击聊天空白区域可关闭底部「更多功能」面板（加减号/表情面板）；改 qchat.js/vchat.js、入口哈希；自检单测绿
- 2026-12-27 qchat 表情面板只留表情/颜文字/表情包（去字卡），网格列 minmax(0,1fr) 防长卡撑乱裁列，表情键可收起；改 qchat.js/css、哈希；自检单测+无头绿
- 2026-12-27 音乐页内点击不再整页闪一下：切页动画只在真正换页时播一次；改 music.js/css、入口哈希、日志；自检绿
- 2026-12-27 短信贴纸改为每条消息一枚（再贴替换、同枚取消；旧数据多枚只显示最后一枚；TA 随机回应遇已有贴纸跳过）；改 sms/moments.js、sms.css、文档；自检绿
- 2026-12-27 发版 0.3.39（20261227b）：补全 0.3.38 后更新公告（迷宫/飞行棋重做、红包与真实语音、会员曲、回复节奏等 27 条）；改 version/notice/notice-history/入口哈希；自检+单测绿
- 2026-12-27 飞行棋重做：新增大厅/开房间/邀请联系人/随机路人/聊天战报，重画棋盘与整套 UI 及夜间/真机；改 flychess*.js/css、rules、test、storage、文档；自检单测+浏览器实测绿
- 2026-12-27 qchat「我的」页移除底部设置/夜间按钮行，设置保留右上角齿轮，夜间模式统一由控制中心全站开关控制；改 qchat.js/css、入口哈希、日志；自检单测绿
- 2026-12-27 qchat/VChat 聊天右上角菜单新增「修改昵称和头像」，弹窗改联系人并同步桌面通讯录；改 qchat/vchat/js、vchat.css、FILEMAP；自检单测绿
- 2026-12-27 迷宫重做：房间/邀请联系人、15-25 格空厅环路地图、TA 自动寻路与申请接管方向、纸白视觉；改 maze.js/css、test-maze、storage、文档；自检单测绿
- 2026-12-27 聊天语音去模拟改真实录音：失败提示且不发空语音、播放只走真实音频、无音频旧记录标失效；手机内嵌聊天补 microphone 权限；改 chat/core.js、css/chat/messages.css、phone/apps/chat.js、FILEMAP；自检/单测/无头绿
- 2026-12-27 聊天加号改白玻璃墨色图标；加号新增红包（发送弹层/朱红卡片/TA 自动领取/拆红包/说红包触发）；改 chat/{core,plus,actions,favorites}.js、css/{messages,plus,night}.css、FILEMAP；自检绿
- 2026-12-27 音乐导入新增「移除会员音乐」：链接/歌单/电台导入可跳过会员/试听/空音频；曲库栏一键检测并确认移除；改 music/rules/css、测试、文档；单测/自检绿
- 2026-12-27 查手机短信页隐藏右上角 ×（底部横条已负责退出），顶栏头像姓名居中、搜索键与返回键对称；改 phone/shell、app-sms.css；自检+无头绿
- 2026-12-27 删除桌面第二页「联系人收藏」卡，动态主页卡与向日葵改为上下通栏叠放并对齐第一页顶部总高；改 index/page2/decor/pager/css/FILEMAP；自检绿
- 2026-12-27 qchat/VChat/音乐私信接入桌面回复节奏（等待+一轮条数，可分渠道）；改 reply/settings/qchat-rules/qchat/vchat/music、文档；自检单测绿
- 2026-12-27 去掉 VChat 朋友圈默认封面的斜向白线纹理（浅色/夜间），改 vchat.css 并重盖哈希；自检绿
- 2026-12-27 清死代码与文档重复：删 contacts/moments 同作用域重复函数、去 AGENTS 重复 chatperm 行；补通讯录存储标签与相机开关/分类 aria-label；自检+单测+无头绿
- 2026-12-27 音乐修会员曲仍完整播放：qijieya meting 泄露会员歌完整版；播放只走网易云官方免费外链，会员/付费曲不播并提示；改 music/rules、测试、文档；单测/自检绿
- 2026-12-27 qchat 把「装扮」入口再加到「我的」页列表，和侧边栏/加号菜单保持一致；改 qchat.js；自检绿
- 2026-12-27 修主题画板：跨标签/切联系人同步主题与画布、雪迹拖入底栏仍随主题改名、装修重建保留动态应用名、非雪地图案计数与首页导航标签；改 xueji/decor.js；自检绿
- 2026-12-27 发版 0.3.38（20261227a）：VChat/qchat 动态设置、聊天截图与原生截图卡、雪迹去向/自评、qchat 点赞人/去重；自检单测绿
- 2026-12-27 修 VChat 底栏「微信」激活态实心图标异色：重绘双气泡路径并加背景色描边留缝；改 vchat.js/css、入口哈希；自检绿
- 2026-12-26 修截图来源(VChat/qchat)与原生截图卡、qchat点赞人/确定性动态去重、雪迹权限说明/自评、VChat残帖；改 social/moments/vchat/qchat/settings/xueji/control、文档；自检单测绿
- 2026-12-26 雪迹升级主题画板：新增雪地/白纸/牛皮纸/夜墨四主题，首页/设置/画布可切换，全局主题存根 theme，非雪地换通用字卡与图案池；改 xueji.js/css、文档；自检绿
- 2026-12-26 音乐/qchat 样式去重删死声明（174→133KB、121→96KB，逐状态计算样式 0 差异）；日历/迷宫/信箱/三四页卡片补降动效；自检+单测绿
- 2026-12-26 短信/动态私信新增 TA 随机贴纸回应：设置→回复→余韵可调概率，TA 在我发出的消息气泡贴字卡库 emoji/短信贴纸（最多3枚），私信补 react 渲染；改 shared/reply、home/{settings,sms,contacts,moments}.js、moments.css、文档；自检+单测绿
- 2026-12-26 修动态配图点不开：联系人动态图片可点开看大图、多图左右翻；改 moments.js/css；自检+单测绿
- 2026-12-26 修 VChat/音乐不接全局字体；补斗地主/大富翁/飞行棋存储标签与备份提醒；清根目录 nul；改 vchat/music.css、storage.js；自检+单测+无头绿
- 2026-12-26 设置→动态补全 VChat/qchat 发圈与回应概率权限、截图去向与雪迹图发朋友圈/说说；改 settings/social/vchat/qchat/xueji/checkin-ui/control、文档；自检单测绿
- 2026-12-26 qchat 新增说说九宫格多图、消息时间分组、主题预设/自定义色、主页图片、多首来电铃声与通话页；改 qchat.js/rules/css、文档；单测绿
- 2026-12-26 设置新增「聊天框」权限：六框主动/回复/转发/雪迹发送（默认只发聊天）+按联系人覆盖，并收拢 qchat/VChat/音乐私信设置；转发与雪迹按权限走；自检单测绿
- 2026-12-26 VChat 视觉优化：连续消息合并头像、预览类型图标/输入中动效、动态 9 宫格配图与发布弹层、封面纹理、我页在线点、状态/礼盒/入场微动效；改 vchat.js/css、测试、文档；单测绿
- 2026-12-26 qchat 细节优化：资料卡蓝封面与居中状态胶囊、字号对比度、按钮按压与面板/气泡过渡、减少动效兜底；改 qchat.css；自检绿
- 2026-12-26 VChat 新增微信式「设个状态」全屏页与自定义/清除；消息页去大搜索条，搜索键挪到加号左侧并顶栏过滤；改 vchat.js/css、测试、文档；自检单测绿
- 2026-12-26 qchat 侧边栏新增装扮：底部栏图标/选中色取消、头像挂件、气泡色、全局与单会话背景、来电铃声；改 qchat.js/rules/css、文档；单测自检绿
- 2026-12-26 焦点环不再套输入框/文本域（含阅读目录、记录搜索），修 VChat/聊天/短信等聚焦灰框；改三份基础样式、tokens、reading、recordkit；自检绿
- 2026-12-26 VChat 底部「发现」改直连「朋友圈」标签、消息页去状态条、朋友圈头像/昵称进个人朋友圈主页；改 vchat.js/css、测试、文档；自检单测绿
- 2026-12-26 qchat 按真机参考稿换 QQ 蓝气泡/转账卡/状态选中、纯黑夜间与天空海面动态背景；补聊天气泡脸按钮；改 qchat.js/css；自检单测绿
- 2026-12-26 短信移除「未读消息」分割线显示；改 sms.js/sms.css、FILEMAP；自检绿
- 2026-12-26 VChat 照微信参考图精修：点阵聊天底、返回只留箭头+耳朵、图片叠片展开、文件卡片、语音按住说话、礼盒蝴蝶结/转账/红包卡与「我」页结构；改 vchat.js/css、测试、文档；自检单测绿
- 2026-12-26 删短信「N 条回复」入口；引用改左侧竖线强调小卡；统一短信状态栏与顶栏底色消除色差；改 sms.js/sms.css/app-sms.css/native-night.css、文档；自检绿
- 2026-12-26 qchat 界面一致性优化：圆头像、去输入框双线/蓝选区、弹窗字段与加号面板、我的页按钮成卡、切页过渡；改 qchat.css/js；自检单测绿
- 2026-12-26 短信引用改轻量填充胶囊（贴回复同侧、去尾巴连线与 title 气泡）；顶栏固定大号不随滚动变高；改 sms.js/sms.css、文档；自检+单测绿
- 2026-12-26 qchat 引用消息按 QQ 参考稿：气泡内浅灰圆角块、昵称+上箭头、引用正文分层；改 qchat.js/css；自检+单测绿
- 2026-12-26 短信八项增强：输入栏引用胶囊、回复线程计数跳转、气泡按压/尾巴优化、增量DOM更新、贴纸最近/搜索/拖拽/最多3枚、顶栏毛玻璃与头像资料卡、时间胶囊/未读线/发送音效、减少动效与键盘无障碍；改 sms.js/sms.css、文档；自检+单测绿
- 2026-12-26 qchat 按参考稿改中性黑白灰与QQ空间布局：五入口说说/日志/相册/留言/更多、动态日志/留言面板、置顶深色标题栏、红包含转账卡；改 qchat.js/css；自检单测绿
- 2026-12-26 短信顶栏按钮改圆形底+姓名胶囊（夜间深灰底白图标），引用胶囊单行省略并按原消息侧对齐、圆头弯钩连线；改 sms.js/sms.css/app-sms.css/native-night.css、FILEMAP；自检绿
- 2026-12-26 短信顶栏收起优化：保持上下结构仅平滑缩小头像/字与高度，加入滞回阈值防抖；改 sms.css/app-sms.css/sms.js；自检绿
- 2026-12-26 qchat 视觉精修：暖栗强调、玻璃顶/底栏、纸感渐变、卡片阴影、气泡转角、空会话头像与 QQ 线性图标；改 qchat.js/css；自检单测无头绿
- 2026-12-26 短信全面润色：iMessage 底色/气泡配色、顶栏滚动收起+头像淡入、贴纸弹入/淡出/投影、引用两行+点击定位+S曲线、已读回执/iMessage 标记/横向长按菜单/发送弹入；改 sms.js/sms.css/app-sms.css/native-night.css、文档；自检+单测绿
- 2026-12-26 qchat 恢复 QQ 布局（四栏、QQ空间动态流、消息页头像在线）并保持全站纸白墨色/夜间/全局字体；改 qchat.js/css、FILEMAP；自检+单测+无头绿
- 2026-12-26 qchat 改回微信视觉：中性灰白底+无衬线、方头像、石蓝灰昵称、樱花天空封面、微信式我的页；保留纸墨夜间色系；改 qchat.js/css、FILEMAP；自检+单测+无头绿
- 2026-12-26 短信贴纸小尾巴缩小内收、外点拉近（减少露出的圆）；改 sms.css；自检绿
- 2026-12-26 短信顶栏按 iMessage 参考图重做：大圆头像+姓名小箭头居中、右侧描边摄像机按钮、搜索收进联系人菜单；改 sms.js、sms/app-sms.css、FILEMAP；自检绿
- 2026-12-26 qchat 底栏/页面改微信式布局（消息·通讯录·朋友圈·我的 + 朋友圈封面动态流）；去掉微信绿，全程纸白墨色暖金棕与夜间配色；改 qchat.js/css、FILEMAP；自检+单测+无头绿
- 2026-12-26 短信贴纸改回气泡上层并贴紧气泡外上角边缘（不再藏在气泡后/悬浮）；改 sms.css、FILEMAP；自检绿
- 2026-12-26 qchat 改跟随全站纸墨与夜间配色：去蓝色改墨色强调、暖纸底与玻璃白卡、默认头像暖灰、全局字体；改 qchat.css/js；自检单测绿
- 2026-12-26 短信贴纸改压在气泡外上角后面（不盖文字），引用消息重做为描边引用气泡+弯钩连线；改 sms.js/sms.css、FILEMAP；自检+单测绿
- 2026-12-26 qchat 配色换柔和蓝灰：主蓝改 #3B82F6、气泡改渐变、底灰改冷白灰、封面降饱和；改 qchat.css；自检绿
- 2026-12-26 短信贴纸位置重调：贴纸改贴气泡外侧（自己左/对方右、与气泡上沿齐平），不压文字；尺寸收至36px；改 sms.css；自检绿
- 2026-12-26 短信输入栏聚焦去灰框（覆盖全站 focus-visible 焦点环，只保留蓝色边框）；改 sms.css；自检绿
- 2026-12-26 短信贴纸升级：面板显示字卡库 emoji + 新增「短信贴纸」透明底上传类别，贴纸图可贴到气泡；修正贴纸外框为思考泡泡（大圆+斜角尾巴+小圆点，浅色灰白/蓝与夜间深灰/蓝配对）；改 sms/cards/materials、sms/cards css、文档；自检绿
- 2026-12-26 qchat 按真机QQ重做：四栏、QQ空间动态流、气泡与红包转账卡、在线状态选择；去微信化与示例文案；改 qchat.js/rules/css、FILEMAP；单测/自检绿
- 2026-12-26 短信仿 iMessage：消息气泡贴 emoji 贴纸（长按/点贴纸选，存 react）、顶栏通讯录头像、通话菜单接真实语音/视频通话（calls 支持指定联系人）；改 home/{sms,calls}.js、phone/apps/sms.js、sms/app-sms.css、文档；自检绿
- 2026-12-26 VChat 仿微信重做界面，新增红包/转账/礼物/亲属卡绑定与微信支付扣款凭证；改 vchat.js/css、badges、测试、文档；自检单测绿
- 2026-12-26 qchat 聊天底栏对照QQ真机：圆角输入框+常显发送，下方六键等距；改 qchat.js/css；自检+单测绿
- 2026-12-26 音乐优化：发现搜索加清空键、无歌词改虚线卡片+粘贴歌词按钮、7天收听柱状图加大加粗；改 music.js/music.css；自检+单测+无头绿
- 2026-12-26 大富翁加回合上限/托管/快进/8折拍卖/新事件/玩家地产列表/地图缩略图/大图默认放大/换图再来；修大图 moveBy 绕圈；改 monopoly 规则/面板/css/测试/模拟、AGENTS/FILEMAP；单测/自检/无头绿
- 2026-12-26 qchat 底栏改消息/通讯录/朋友圈/我的及微信矢量图标；消息页居中标题搜索加号，朋友圈仿微信封面头像+白底动态流与赞评菜单；改 qchat.js/css、FILEMAP；自检+单测绿
- 2026-12-26 qchat 动态页改黑白灰、默认头像改灰色矢量人形；改 qchat.js/css；自检+单测绿
- 2026-12-26 音乐整体提亮：页面/玻璃卡更白、默认主页封面改白玻璃、发现主视觉改雾面浅银唱片去黑块；改 music.css；自检+单测+无头绿
- 2026-12-26 qchat 底栏改消息/联系人/动态/我的；动态页仿QQ空间：封面资料、四入口、发说说配图、点赞评论；改 qchat.js/rules/css、FILEMAP；单测绿
- 2026-12-26 大富翁新增小/中/大地图（20/28/36格）可在房间与大厅切换；掷骰先摇骰面再逐格慢走；改 monopoly 规则/面板/css/测试/模拟、AGENTS/FILEMAP；单测/自检/无头绿
- 2026-12-26 动态私信列表未读从蓝点改为条数徽标（显示未读条数，超99显示99+）；改 moments.js/moments.css；check-site绿
- 2026-12-26 音乐视觉定稿：纸白玻璃卡+宋体标题、白底黑胶发现主视觉、悬浮玻璃底栏、浅银主页封面、播放空态黑胶；自定义深色背景适配；改 music.js/music.css、FILEMAP；自检+单测+无头绿
- 2026-12-26 修：旧装修 layoutRev≤2 缓存顺序把新四页还原成旧三页；升 layoutRev3 一次性回新默认；改 decor.js/AGENTS；自检/无头绿
- 2026-12-26 桌面改四页并新增飞行棋与三/四页战绩小组件；改 index/pager/decor/page34/flychess及CSS、AGENTS/FILEMAP；单测/自检/无头绿
- 2026-12-26 音乐排版修整：发现主视觉白底唱片+心情/历史并排；曲库空库收起搜索与筛选；我的主页空库合并为单张引导卡；私信「美化」移顶栏胶囊；美化色值行卡；改 music.js/music.css、FILEMAP；自检+单测绿
- 2026-12-26 qchat 删无实现装饰：打卡/恋爱中/二维码/等级/标签/通知赞/QQ秀/会员/装扮/免流量/语音通话/空间卡/评论数；改 qchat.js/css、FILEMAP；单测绿
- 2026-12-26 VChat 删除所有演示占位与纯装饰：顶部加号菜单/添加朋友/通讯录顶部四行/A-Z索引/发现其余项/附近页/我页服务卡包表情/二维码/聊天更多面板与语音键/朋友圈评论；赞改为直接按钮；改 vchat.js/vchat.css/FILEMAP；自检+单测绿
- 2026-12-26 音乐 UI 精修并对齐白色桌面：发现主视觉/默认主页封面改浅色；空状态加图标动作、标题主色竖条、一起听排版修复、私信美化入口；美化改自由取色（主色/背景/私信底色/气泡）＋私信背景图上传；改 music.js/music.css、AGENTS/FILEMAP；自检/单测/无头绿
- 2026-12-26 自选小组件新增只读动态卡：TA方位/TA心跳/阅读进度/今日回忆，点开对应应用；改 decor.js/decor.css/night.css、AGENTS/FILEMAP；check-site/无头绿
- 2026-12-26 音乐默认改黑白灰简约（去网易红）：白灰底+黑强调、炭黑发现页；配色改 5 套（黑白/雾蓝/青绿/暮紫/樱粉）、私信背景去红霞改浅灰；未动过的旧主页 sunset 迁黑白；改 music.js/music.css、AGENTS/FILEMAP；自检/单测/无头绿
- 2026-12-26 音乐改网易云红简约外观（白灰底/红强调/无衬线），设置加「美化」6 套配色 + 私信背景/气泡；改 music.js/music.css、AGENTS/FILEMAP；check-site/单测/无头绿
- 2026-12-26 装修新增自选小组件：时钟/倒计时/纪念日/便签/图片/每日一句，可按页增删改；改 decor.js/decor.css/night.css、AGENTS/FILEMAP；check-site绿
- 2026-12-26 优化二轮：全站键盘焦点环与降动效兜底；日历/迷宫收矮面板栏去重标题；音乐空库引导；信箱/迷宫小字放大；二页主页卡改真按钮去嵌套；改 tokens/chat/phone base、calendar/maze/mailbox.css、music.js、index；自检+单测+无头绿
- 2026-12-26 音乐视觉三改：去模板英文小标、榜单单卡编号、心情文字标签、导航细横线选中、字号层级放大；改 music.js、music.css、FILEMAP；自检/单测/无头绿。
- 2026-12-26 音乐后台播放：退出面板不停歌/重进恢复/MediaSession 控制；迷你条改底部悬浮 dock+渐隐遮罩；改 music.js、music.css、FILEMAP；自检/单测/无头绿。
- 2026-12-26 修：qchat/VChat 底部 Home 条回桌面；顶栏告警按需；夜间漏色；小字对比/热区；二页主页卡 CTA；version 去重；开关 aria-label；改 control/notice/core/settings/checkin-ui/qchat/vchat/index/css；自检+单测绿
- 2026-12-26 字卡库自行添加「顶部栏」补齐批量管理：勾选/全选/心情移动分组/删除；修批量选择残留与 touch 入口；改 home/cards.js、index.html；check-site/无头实测绿
- 2026-12-26 形象头像库去掉 12 张上限与独立批量入口：正常「上传头像」一次可多选，全部收进对应头像库并去重、首张设为当前；改 home/settings.js、shared/store.js；check-site/无头实测绿
- 2026-12-26 发版 0.3.37（20261226a）：音乐 / VChat / qchat 上线、三页重排、日历 / 迷宫 / 信箱、被查岗与大富翁升级；改 version/notice/notice-history/三入口；check-site/单测绿
- 2026-12-25 VChat/QQ聊天接入桌面未读角标；VChat/信箱/日历/迷宫导出纯规则并补 4 个单测，CI 全量跑单测；改 badges/vchat/mailbox/calendar/maze、tools、workflow；check-site/单测绿
- 2026-12-25 音乐封面入 IndexedDB covers（曲库留 idb 引用，旧图自动迁移）；音乐/QQ聊天/信箱定时器改按需；存储页加音乐占用与清理、备份提醒补新键；改 music/qchat/mailbox/storage；check-site/单测绿
- 2026-12-25 VChat 配色收敛：去掉彩虹图标/渐变，统一灰白+微信绿+红点，图标改柔和绿线性；默认头像恢复灰色人形矢量；改 vchat.css；check-site 绿、无头自测绿
- 2026-12-25 音乐配色收敛：去彩虹榜单/心情彩点，封面色板与主页6主题改低饱和暖色系；改 music.js、music-rules.js、music.css；check-site/单测/无头绿。
- 2026-12-25 VChat 对照 GitHub 高保真微信模拟器重做结构：左对齐微信/通讯录标题+右上搜索/加号深色菜单、无我页顶栏、灰色默认人形矢量头像、发现/我彩色线性图标、聊天页「‹微信」返回、朋友圈封面与赞评弹层、底栏+Home条；改 vchat.js/css；check-site 绿、无头自测绿
- 2026-12-25 qchat 按真机截图重做：头像昵称在线+居中搜索、白底圆角方头像列表+头像未读、底部三栏、点头像进我的页（打卡/恋爱中/资料卡/相册收藏文件钱包会员装扮免流量/设置夜间）、气泡尾+8px圆角、输入框+工具行；改 qchat.js/css/rules；单测/check-site/无头绿
- 2026-12-25 VChat 头像升级：无头像联系人按 id 稳定生成 8 款扁平插画头像，我页/聊天/动态优先用桌面我的头像；改 vchat.js/css；check-site 绿、无头自测绿
- 2026-12-25 桌面三页重排 4×2 宫格+新底栏；新增日历/迷宫/信箱/联系人入口，查岗改名被查岗，装修支持第三页；改 index/core/pager/decor/calls/badges；check-site/单测/无头绿
- 2026-12-25 VChat 对照 WeUI/微信细化：状态栏、白底搜索框、通讯录功能行+字母索引、发现九行、我页完整行、朋友圈封面+赞评、输入栏语音/表情/＋发送切换、实心底栏图标；改 vchat.js/css、FILEMAP/AGENTS；无头自测绿（check-site 受并行日历/迷宫/信箱未建文件影响）
- 2026-12-25 qchat 对照最新 QQ 界面重做：顶部头像昵称+搜索、纯白列表、左对齐聊天头+菜单、实心蓝气泡、输入框+语音相册拍摄红包表情工具行+蓝圈加号、全宽底栏；改 qchat.js/css/rules；单测/check-site/无头绿
- 2026-12-25 音乐二轮 UI：黑胶旋转/进度填充/空歌词、歌单主视觉、设置名片、心情入口、私信点歌、主页7天脉动与切页动效；改 music.js、music.css、FILEMAP；自检/单测/无头绿。
- 2026-12-25 音乐 UI 焕新：氛围背景/发现主视觉/黑胶播放页；新增私信聊天·分享歌·一起听邀请与我的主页；改 music.js、music.css、AGENTS/FILEMAP；自检/单测/无头绿。
- 2026-12-25 聊天通话改到输入栏「+」面板（添加图片/通话，底部弹出；撤顶栏绿键；梦角仅图片）；新增 chat/plus.js+plus.css，改 views/chat、chat/core、topbar/pov 样式；无头实测/check-site 绿。
- 2026-12-25 第三页新增 QQ聊天 qchat（原生 QQ9 风格：消息/联系人/动态、聊天/表情/语音/红包转账/戳戳/通话/抽屉资料）；新增 home/qchat.js、qchat-rules.js、css/home/qchat.css、tools/test-qchat.js，改 index/core、AGENTS/FILEMAP；单测/check-site 绿
- 2026-12-25 VChat 改读桌面通讯录、删预设联系人/会话/动态；输入栏改语音/表情/＋发送切换、未读贴头像、实心 Tab 图标、默认剪影头像；改 vchat.js/css、AGENTS/FILEMAP/storage；无头绿（check-site 另报 qchat 键）
- 2026-12-25 VChat 改原生微信视觉：灰底白列表/微信绿/绿白气泡/朋友圈式动态/子页藏底栏；改 vchat.js/css、FILEMAP；无头自测绿（check-site 另报并行 qchat 未登记键）
- 2026-12-25 第三页新增 VChat（独立本地版）：四栏壳/聊天文字表情图片/好友动态/设置，数据存 yanio.vchat.v1；新增 home/vchat.js、css/home/vchat.css，改 index/core/doudizhu.css/storage、AGENTS/FILEMAP；check-site/无头自测绿
- 2026-12-25 查岗记录补全：来源/TA看过的动静/我的回复/追问/收网/联动，TA主动按新动静触发（开关/概率/冷却），上限50；改checkin/checkin-ui/relay/xueji/css、AGENTS/FILEMAP；check-site绿
- 2026-12-25 大富翁 UI 放大：新增全屏可缩放地图（165%~230%/全览/拖动/自动跟随/固定操作栏），放大时提示条不挡按钮；改 monopoly.js/css；check-site/单测/无头绿。
- 2026-12-25 修网易云电台链接导入：/dj/program/byradio 参数改用 rid 并支持分页；失败提示区分未填接口/未登录/接口异常；改 home/music.js、tools/test-music.js；check-site/单测/无头绿。
- 2026-12-25 音乐 UI 精简：底栏 5→3 Tab，播放页独立全屏，歌单并入曲库，概率/收藏移一起听并折叠，设置折叠去重复入口；改 home/music.js、css/home/music.css；check-site/单测/无头绿。
- 2026-12-25 音乐支持网易云播客/电台：识别节目与电台链接，自建接口取节目详情/列表并导入，mainSong 走公开接口播放、播客无歌词提示；改 home/music.js、music-rules.js、tools/test-music.js、AGENTS/FILEMAP；check-site/单测/无头绿。
- 2026-12-25 音乐去风险：移除 Cookie 换会员完整版接口；失败提示去官方网易云；发现/设置/弹层加非官方与版权声明；改 home/music.js、css/home/music.css、FILEMAP/AGENTS；check-site/单测绿。
- 2026-12-24 第三页改为同款卡片+3×2 宫格，图标统一 58px 单色矢量，顶卡与宫格起点对齐、删除说明行；改 index、doudizhu/checkin/compass/reading/music.css、pager.js；check-site/无头截图绿。
- 2026-12-24 音乐改为网易云：搜索/歌曲ID与歌单链接导入/榜单/公开接口播放与歌词/账号日推与我的歌单/一起听；改 home/music.js、music-rules.js、css/home/music.css、tools/test-music.js、AGENTS/FILEMAP、storage；check-site/单测绿。
- 2026-12-24 聊天选图直接进系统相册（对齐序字卡）：img-source 只拦带 data-srcmenu 的图片文件框，普通选图/头像/背景/动态不再弹来源菜单，直接打开相册；字卡库「上传图片（可多选）」加 data-srcmenu="1" 保留「系统相册 / 文件管理」菜单；改 shared/img-source.js、home/cards.js、三入口哈希；发版 0.3.36（20261224c），check-site 绿
- 2026-12-24 浏览器缺陷收尾：一起看跨频道会话/回复、链接卡自定义标题去重URL、打不开入口、GIF/PNG配图、面板关清分享层、POV单删、浏览/书签清空、短信私信语音可播；改 browser/sms/moments/linkcard/css；检查绿
- 2026-12-24 阅读质感升级：书脊纸页叠层/自定义封面/更多菜单、正文两端对齐/点状章节装饰、已保存提示/翻页页边反馈/主题选中角标/抽屉抓手/便签消息与书签带、焦点与减少动效；改 reading.js/css、AGENTS/FILEMAP；check-site/单测/无头绿。
- 2026-12-24 第三页新增音乐：原创合成4首+本机音频导入、歌词/歌单/队列、一起听概率互动与摘句；新增 home/music.js、music-rules.js、css/home/music.css、tools/test-music.js，改 index/core/store/storage/AGENTS/FILEMAP；check-site/单测绿。
- 2026-12-24 指南针 UI 优化：结果卡下移并按两行定高避免按钮跳动、模拟参数与说明改折叠卡、时间线默认 3 条可展开、表盘标签高对比/中心描边/未知态虚线指针/指针最短路径旋转、日期按钮与焦点描边、标题说明单行化；改 home/compass.js、css/home/compass.css；check-site/无头 Chrome 绿。
- 2026-12-24 修B站播放画质：改用旧版 html5 移动播放器（支持 quality 参数），默认请求最高并加 qnV2 迁移；B站页与一起看画质按钮可切换；改 browser.js/AGENTS；check-site/无头实测绿
- 2026-12-24 阅读 UI 细化：书架筛选胶囊/封面直进/删除收进封面；阅读页透明顶栏+工具自动收起+章节装饰标题+骨架加载；设置预览与主题缩略页、一起看横排联系人/便签消息；修分页右缘漏字；改 reading.js/css；check-site/单测/无头绿。
- 2026-12-24 发版 0.3.35 (20261224b)：阅读与指南针上线、挂机通话/全局字体、浏览器/通知/性能优化；公告按序字卡口径改逐条详细，0.3.34 与 50 版历史一并重写；改 version/notice/notice-history/三入口/AGENTS；check-site/单测绿
- 2026-12-24 浏览器优化：返回栈/关面板续看、分享后触发回复、键盘避让、加载失败兜底、B站封面/UP/简介、搜索单删、最近浏览/稍后再看、一起看选渠道、配图与长备注；改 browser/sms/chat core/relay/home-host/css/AGENTS；check-site/test-core 绿
- 2026-12-24 阅读 UI 重做：沉浸阅读隐藏外层面板栏、极简顶栏/点中间显隐工具/左右点击与滑动翻页/下拉回书架/可拖进度条/页边未读纸条/一起看头像堆叠；书架轻量顶部+正在读进度环+封面多变体+阅读时长；设置分页+实时预览+字体/主题卡片；目录/书签/笔记三分段+笔记卡片；一起看联系人状态卡与纸页边注；新增羊皮纸主题；改 reading 面板/样式与 AGENTS/FILEMAP；check-site/单测/无头实测绿。
- 2026-12-24 指南针：移除页面外部项目名；新增模拟参数卡（自动换位间隔小时、到时换位概率、触碰彩蛋 / 方向无法判断 / 就在身边概率，按联系人存 `cfg`），主卡摘要同步显示设置值；改 home/compass.js、compass.css、AGENTS、FILEMAP；check-site/无头 Chrome 绿。
- 2026-12-24 通知加固：页面 Notification 兜底透传 cid，chat 系统通知深链带 cid；改 control.js（stamp）；check-site 绿。
- 2026-12-24 通知/保活优化：多联系人通知点击/已读/清理带 cid 并按联系人分桶计数，SW 按联系人写已读，手机首次开保活自动用 auto 并记住手动选择；改 control/sw/index；check-site/单测绿。
- 2026-12-24 阅读与装修补全：备份 ZIP/JSON 含阅读书库、阅读字体、全局字体并可还原；存储页显示占用并可单独清除阅读书库/全局字体；阅读新增全书搜索高亮、书签笔记与导出、一起看同意率/主动消息/回复概率/间隔设置、可选同步书里消息到聊天、系统通知；字体支持 TTC 首款与 30MB、全局字体覆盖大富翁界面；EPUB 保留安全样式、图片预算提高；改 store/storage/reading/decor/global-font/css/docs；check-site/单测/无头实测绿。
- 2026-12-24 装修新增全局字体：风格页上传/选择/移除 TTF·OTF·WOFF·WOFF2（元数据 `yanio.decor.v1.font`、二进制 IndexedDB `yanio-decor`），经 shared/global-font.js 应用到桌面/面板/聊天/手机界面；阅读器完全隔离（重置面板字体变量、正文只走 `--rd-font`），不做“应用到阅读器”开关；改 decor/global-font/reading/css、三入口、store、AGENTS/FILEMAP；单测/check-site/无头绿。
- 2026-12-24 指南针优化与美化：TA 方位/磁北页签；缓存存储解析与 SVG 刻度、局部更新按钮/开关/时间线/繁忙态、切磁北停自动计时；重做表盘（高亮方向、外弧、光环、头像指针）、联系人头像胶囊、双按钮操作、时间线竖轴与自动换位状态；改 home/compass.js、css/home/compass.css；check-site/无头 Chrome 绿。
- 2026-12-24 阅读字体改本地上传：移除内置字体选项，设置里可上传/切换/删除 TTF·OTF·WOFF·WOFF2（存 `yanio-reading` fonts 仓库），仅作用于阅读正文、回书架/关面板卸载；顺带修复字体库清空升级与 EPUB 图片懒加载分页跳动；改 reading 规则/面板/样式、store、AGENTS/FILEMAP；单测/check-site/无头字体验证与全流程绿。
- 2026-12-24 大富翁二轮：快速模式/点击跳过动画、结算发聊天+自动发聊天、模拟调平衡（初始3000/过路500/租金×6/升级60%）；改 monopoly 规则/面板/css、新增 simulate 脚本；检查/单测/无头绿。
- 2026-12-24 性能五轮：收藏聚合跳过非收藏项、动态社交事件合并刷新、心跳模型复用、预热聊天收藏/状态定时器暂停；改 favorites/moments/heartbeat/chat{favorites,status}；回归/单测/check-site绿。
- 2026-12-24 性能四轮：收藏聚合与统计按存储版本缓存、启动公告改开屏层淡出后铺开、先预热聊天就绪再启手机；改 favorites/data/notice/index；单测/无头/check-site绿。
- 2026-12-24 指南针新增模拟「TA 方位」页签（默认）：8 方向指针/距离感/感知强度、感知一下、问 TA 一声发聊天、自动换位（时间与概率可调）、位置时间线、多联系人切换；存 `yanio.compass.v1`，保留磁北页签；改 home/compass.js、compass.css、AGENTS、FILEMAP、storage；check-site/无头 Chrome 绿。
- 2026-12-24 性能三轮：动态首屏分片渲染 + x-item content-visibility、长面板卡片 content-visibility、查岗开关原地更新；改 moments/checkin-ui/panel/moments.css；单测/无头回归/check-site绿。
- 2026-12-24 查手机联系人桌面：电量与信号每次打开手机/切换联系人都随机重掷，桌面状态栏同步显示信号格数；改 src/phone/data.js、ui.js 与三入口哈希；check-site 绿。
- 2026-12-24 第三页新增阅读：本地导入 TXT/MD/HTML/EPUB/PDF、分页阅读/目录/书签/主题字号、邀请联系人一起看（同意/婉拒）与书里概率消息；改 index/core/compass.css/store，新增 reading 规则/面板/css/单测，登记 yanio.reading.v1 与 yanio-reading；check-site/单测绿。
- 2026-12-24 存储优化二：旧内联图/语音自动迁mref（状态键+素材库），降低旧迁移与压缩门槛，启动后台自动分批压大图；超3MB GIF转静态图并提示；瘦身接入；改 store/core/social/storage；单测/无头Chrome绿，check-site仅卡并行reading键。
- 2026-12-24 聊天/短信/私信加装饰挂机通话（同时多条、只计时挂断、不接底栏通话）；新增 shared/deco-call.js+css，改 index、views/chat、chat/core、sms、moments 与样式，登记 yanio.deco-call.v1；无头实测绿。
- 2026-12-24 大富翁优化：破产前卖地筹钱、棋子逐格移动+落地提示、点地块看租金/回合内升级变卖；改 monopoly 规则/面板/css 与单测；check-site/单测/无头实测绿。
- 2026-12-24 性能二轮：聊天后台同步不再逐条扫DOM、动态显示更多追加渲染、评论/撤回单帖重绘、发帖弹层独立挂载、素材字卡池与文档缓存；改 chat/core、moments、favorites、materials；回归/单测绿。
- 2026-12-24 桌面第三页新增指南针：真实方向传感器（含权限申请 / 平滑旋转）与无传感器手动拨盘；改 index/core/pager，新增 home/compass.js 与 css/home/compass.css，登记 FILEMAP；check-site 绿。
- 2026-12-24 恢复通讯录充话费入口（列表话费卡片 + 联系人详情话费行），0.3.30 误随通话页余额一并删掉；改 home/calls.js、三入口哈希；check-site 绿。
- 2026-12-24 三站更新公告补全屏幕/键盘问题：yanio 改 version.json（notes＋history）与 notice.js，序字卡改 changelog.js＋重生成 head 并同步 dist/www，言字卡改 update-data.js 并 assemble 出包；均写明 iOS 主屏 PWA 上拉抽搐、输入栏看不见/闪屏与自适应修法，未抬版号。
- 2026-12-24 键盘让位复核补强：offsetTop 彻底解耦、交错帧首帧确认防假 --kb、手机宽度 body 首帧顶对齐防闪屏；改 shared/mobile.js、css/home/mobile.css、tools/test-keyboard.js；40/0 与全套自检绿。
- 2026-12-24 性能优化：隐藏视图/离屏开动画暂停改合成层、真机关玻璃模糊、启动排版收敛、收藏/偷拿/雪迹/查岗/通知体检缓存；改 index、views、page2/mobile.css、widgets/pager/mobile/xueji/checkin/contacts/fav/control；4x空闲303→14ms/4s、启动长任务1125→477ms，单测/检查/无头绿。
- 2026-12-24 发版 0.3.34 (20261224a)：大富翁、浏览器分享转发、真机键盘、多联系人、存储与性能优化；改 version/notice/三入口及累计改动；检查与单测绿。
- 2026-12-24 存储优化：媒体内联阈值降2k、hold压缩；语音缓存优先淘汰未播放并可单清未播放；存储页/诊断补离线缓存·旧库·WAL·会话与清理；删联系人清小组件/斗地主残留；改 store/idb-storage/control/storage/contacts；检查/单测/Chrome绿。
- 2026-12-24 第三页新增大富翁：开房拉联系人、20 格买地升级收租、联系人行动全随机；改 index/core/pager，新增 monopoly 规则/面板/css 与单测，登记 yanio.monopoly.v1；check-site/单测绿。
- 2026-12-24 浏览器分享支持选聊天/短信/私信与联系人、改标题；一起看转发选渠道，B站历史/POV记录可分享；改 browser/relay/home-host；test-core绿，check-site仅卡他人monopoly键
- 2026-12-24 续查多联系人串名字：动态主页@/私信头像与发私信/通话回拨/查岗记录按联系人 id 解析，二页收藏按 taFavByContact 归属；改 home/{moments,calls,checkin-ui,contacts,page2}.js；检查/单测/无头Chrome绿。
- 2026-12-24 修触碰页卡顿：定时补算无变更不再整页重绘、原始串/素材缓存、记录分页、静态页停常驻动画；改 touch.js/css；检查/单测/无头实测绿。
- 2026-12-24 修查手机联系人视角动态混入其他联系人帖子：按当前联系人过滤时间线/通知/未读；改 home/moments.js；检查单测绿。
- 2026-12-24 同类加固：图片上传按扩展名认图并补正 MIME（卡片/问心/相机贴纸），导出 img-source.fixMime；改 cards/wenxin/camera/img-source、三入口哈希；检查绿。
- 2026-12-24 修多联系人：聊天切人名片不刷新、通知头像串人、动态发送人串人；改共享联系人/状态设置、聊天设置与状态、桌面控制/动态/各地通知；检查单测绿。
- 2026-12-24 修多联系人截图引用/头像串联系人：截图按所属联系人取身份与外观，旧截图回退其身份；动态减重绘与懒加载截图；改 home/{social,moments}.js；check-site/单测/无头Chrome绿。
- 2026-12-24 修 iPhone 上传语音字卡失败：按扩展名识别并补正音频 MIME、Blob 直存媒体库、批量落盘与明确失败提示；改 home/cards.js、三入口哈希；check-site/无头实测绿。
- 2026-12-24 修旧 Safari 无 requestSubmit 聊天发不出：util.submitForm 回退提交，聊天/短信接入；改 util、core、sms；检查绿。
- 2026-12-23 修弹键盘抽搐与输入栏被挡：shared/mobile.js 改自适应让位、去 offsetTop 抖动、iframe 不叠补；三份 mobile.css 与 control.js 诊断同步；test-keyboard 33 项、check-site 绿。
- 2026-12-23 修 CI 内容哈希不一致：cachebust 哈希按 LF 归一（Windows CRLF 与 CI LF 同值），重盖三入口 ?v=；改 tools/cachebust.py、index/views 入口；check-site、test-core、test-ddz 绿。
- 2026-12-23 发版 0.3.33 (20261223a)：按需加载、多联系人未读独立、触碰「正在碰我」现场与性能优化；改 version/notice/history/三入口等；check-site、test-core、test-ddz 绿。
- 2026-12-23 缓存串改文件内容哈希（tools/cachebust+stamp，release/check-site/AGENTS 同步，内容没改跨发版复用、改过自动换 URL，SW 按路径留 2 个变体+条件校验）；桌面接入按需懒加载器（wenxin/browser/ddz/cards/settings/camera，打开/悬停/第三页触发，settings 首屏后空闲预取），check-site/单测/无头 Chrome 绿。
- 2026-12-23 触碰现场换组兜底：随机连续抽到同一组时强制换掉至少一个动作；改 home/touch.js；检查绿。
- 2026-12-23 触碰「TA 正在碰我」现场 UI 优化：换组升为主按钮并加图标/反馈、动作标签中性化、长文案防溢出、场景按动作类型配色并显示记录留言卡、首页入口显示动作卡数量；改 home/touch.js 与 css/home/touch.css；check-site 绿。
- 2026-12-23 发版后不再整包重下：SW 保留上一版缓存，新 ?v= 同路径资源带 ETag/Last-Modified 条件请求，304 复用旧内容并写新键，只有真改过的文件重新下载；改 sw.js；check-site/单测与无头 Chrome 实测 304 复用、改动 200 更新绿。
- 2026-12-23 全屏提示弹窗去掉「自动退出全屏模式」后的句号（改逗号），并加一句「不再提醒后可长按全屏模式重看」的说明；改 home/control.js、css/home/control.css；check-site 绿。
- 2026-12-23 「TA 正在碰我」不再自动循环换动作，只在点「换一组动作」时重抽；从记录/同意申请打开直接显示那次动作；改 home/touch.js；check-site 与语法检查绿。
- 2026-12-23 存储增键版本号；聊天/未读/第二页收藏按版本缓存、角标事件驱动+隐藏降频；小组件重绘跳过、触摸/雪迹/查岗隐藏降频；收藏按页切联系人并修第二页无 p0；改 shared/{idb-storage,contacts,store}、home/{badges,page2,widgets,xueji,checkin,favorites}；check-site/单测/Chrome绿。
- 2026-12-23 再修一批隐患：公告历史拆分后 notice.js 缺失 beta/UPDATE_ITEMS/CAT_CONFIG 等定义导致报错（已补回）；分页 storage 只响应布局相关键；雪迹查岗无 pending 不解析全部联系人数据；手机选联系人头像随媒体加载刷新；清同源外键放回原生限 0.8MB 防挤爆 WAL；hold 异步落盘纳入导出/getRaw 等待；截图头像优先用原 ref；改 notice/pager/xueji/phone ui/idb-storage/store/social；check-site、DDZ、无头 Chrome 0 报错绿。
- 2026-12-23 接龙隐藏分类不再参与导入导出，旧数据保留；触碰动作编辑模板收进可选折叠；新增 tools/test-core.js 覆盖字卡/接龙/多联系人；改 materials/cards/css/test-core；检查绿。
- 2026-12-23 公告历史按需加载：notice.js 只留当天版本，更早历史拆到 notice-history.js，点开全部版本记录才加载；release.py 发版自动分流；改 notice/notice-history/release；检查与测试绿。
- 2026-12-23 后台定时器按页面可见性降频/暂停（badges/touch/contacts），聊天未读缓存只存轻量指纹；改 badges/touch/contacts/shared/contacts；check-site 与 test-core 绿。
- 2026-12-23 多联系人未读按联系人独立：聊天/短信/私信切换菜单显示各联系人未读条数，桌面角标按联系人水位求和，打开一位不再清别人未读；改 shared/contacts、home/{badges,core,sms,moments,control}、chat/contact-switch 及样式；check-site、无头 Chrome 实测绿。
- 2026-12-22 发版 0.3.32 (20261222b)：字卡库「触碰」页签与简化动作添加、问心内置接龙、短信/私信独立选联系人、多联系人每日留言与性能数据修复；改 version/notice/三入口及累计改动；check-site 绿。
- 2026-12-22 简化触碰动作添加格式：不再填 4 个模板输入框或竖线格式，一行一个动作名即可（详细模板保存后点 ✎ 再改）；改 home/cards.js；check-site 绿。
- 2026-12-22 字卡库顶部新增「触碰」独立页签（触碰动作/触碰留言）；问心接龙改为内置词库直供，不再放进字卡库让用户添加；改 shared/materials.js、home/cards.js、home/wenxin.js；check-site 绿。
- 2026-12-22 再修多联系人性能与清空/导入顺序：未读角标/第二页收藏按联系人缓存解析、隐藏页不重画、动态隐藏不重画、联系人资料不再整份 parse 聊天、聊天草稿改安静写入+600ms、导入先落状态再清旧图、清空先落盘再清媒体；改 badges/page2/moments/home contacts/chat core/idb-storage/store/storage；check-site、DDZ、无头 Chrome 绿。
- 2026-12-22 聊天/短信/动态私信各自独立选联系人：contacts 新增 activeByCtx，短信/私信切换只改本页选择不再 switchTo 换聊天档案；去掉 switchTo 重复 storage 事件并避免聊天切人重复 hydrate；改 shared/contacts、home/contacts、sms、moments、calls、heartbeat、chat/core；check-site 与 Node 单测绿。
- 2026-12-22 每日留言按联系人独立：抽卡种子与重抽计数按联系人分开；桌面头像 wall.peerBy 按联系人保存并随换人切换，无自设时用联系人头像；改 widgets/core；check-site 与无头 Chrome 绿。
- 2026-12-22 发版 0.3.31 (20261222a)：媒体库按需加载与备份导入加固、头像统一 mref、每日留言换人、字卡停用兜底与多联系人修复；改 version/notice/三入口等；check-site 与 test-ddz 绿。
- 2026-12-22 修同类头像缺陷：style/通讯录头像 dataURL 启动迁 mref、身份层与聊天设置/头像库/通话/手机/斗地主/动态统一解析 mref 与 blob、截图快照反查 mref、旧浏览器 Blob.arrayBuffer 兜底、跨帧时间戳防时钟回拨吞更新；改 store/contacts/settings/chat settings/moments/social/calls/doudizhu/phone ui/core/widgets/idb-storage；check-site、DDZ、无头 Chrome 迁移/头像/聊天/备份往返绿。
- 2026-12-22 修一起看回话/弹幕/已读不回原因关闭字卡后仍用内置兜底：先查公用+专属池是否全停用，emoji/文字/静默/弹幕不再硬发；改 browser.js；check-site 与语法通过。
- 2026-12-22 每日留言支持多联系人：小组件「换人」可选跟随当前/指定联系人/每天随机，落款名字与抽卡联系人对齐，存 widgets.noteBy/noteRandom；改 widgets.js、widgets/night/decor.css；check-site 绿。
- 2026-12-22 修触碰动作字卡关闭后仍可用：内置/公用卡查 public 停用状态、专属卡查联系人池，同名两边按各自开关判断；改 touch.js；自检通过。
- 2026-12-22 补手机隐藏态同类缺陷：离开/关闭手机聊天时通知内嵌聊天停语音录音、离开聊天记录已读水位（含聊天中、关闭按钮/隐藏路径）；改 phone/ui.js；自检与无头 Chrome 绿。
- 2026-12-22 修多联系人卡顿与退出丢数据、备份导入无反应：启动清同源外键、x.ui背景图迁mref、限制WAL体积并分块/超时重试flush、跨帧时间戳防旧覆盖、导入bulk+魔数识别+进度与失败提示；改 idb-storage/store/contacts/moments/storage；check-site、DDZ、无头Chrome迁移与备份往返绿。
- 2026-12-22 修多机型顶栏裁字与查手机聊天红点不清：panel-status 高度含 safe-t、安全区变量先给 0 兜底、红点按 lastOpen 现算并解锁/读聊/收起同步；改 panel/tokens/phone base css、phone/ui.js；自检与无头 Chrome 绿。
- 2026-12-22 修关闭 emoji/颜文字后联系人聊天仍用内置池兜底发送：matMuted 同时检查公用池与专属池停用状态；改 chat/core.js；自检与无头 Chrome 实测通过。
- 2026-12-22 修迁移竞态：专属误迁公用、素材/截图写盘盖新存、公用大图写错池；改 materials/store/social/AGENTS/storage；自检与 Chrome 回归绿。
- 2026-12-21 媒体 object URL 按需加载+跨页预取/防误删、putMany 分块、ZIP 校验、双哈希、持久存储；改 store/storage；自检与无头 Chrome 绿。
- 2026-12-21 发版 0.3.30 (20261221a)：查岗独立应用、媒体库与存储加固、问心图片、表情懒加载、通话话费与串页修复；改 version/notice/三入口等；check-site 与 test-ddz 绿。
- 2026-12-21 媒体库改 Blob+旧串迁移、WAV 降采样、批量事务、ZIP 备份、雪迹上限 200；改 store/storage/cards/xueji；自检与无头 Chrome 绿。
- 2026-12-21 修查岗三处：雪迹外发概率始终可调、雪迹主动作品走查岗渠道权重、优先动动态合并为一个值且总开关关闭时暂停待回复查岗追问/收网；改 checkin-ui/checkin/xueji；自检与 Chrome 绿。
- 2026-12-21 存储加固：IDB键时间戳+写前日志+原生时间戳，启动按最新副本合并，修退出重进数据回退；改 idb-storage.js；自检与无头Chrome通过。
- 2026-12-21 修系统通知点击：SW只投递顶层页面、不投 iframe，私信/动态路由补兜底并落到通知页；改 sw.js、control.js、moments.js、social.js；自检与Chrome通过。
- 2026-12-21 跨页转发/查岗回复同步默认关闭并迁移旧默认；保留手动开启与长按转发；改 relay.js、xueji.js、settings.js、checkin-ui.js；自检与Chrome通过。
- 2026-12-21 媒体库：启动只加载引用图、空闲自动清孤儿、写入压缩+哈希去重、跨页缓存同步；改 store/idb-storage；自检与无头 Chrome 绿。
- 2026-12-21 第三页改「查岗」独立应用，设置移除查岗；文字/雪迹双模式，开关与概率分区，记录分栏；偷拿手机/状态/转发/收藏迁入页签；改 index、home/{checkin-ui,checkin,relay,xueji,settings}、checkin.css；自检与 Chrome 绿。
- 2026-12-21 修复梦角手机聊天顶栏头像不显示；聊天/短信/私信/一起看表情面板改分块渲染+视口懒加载（1177张打开约20ms）；改 pov.css、stickers.js、sms/moments/browser.js；check-site 绿。
- 2026-12-21 排查同类串页：动态/相册/相机/控制/设置/斗地主/收藏/存储写共享面板前校验当前应用，异步回调防回写；改 home 多文件；check-site 绿。
- 2026-12-21 修复自定义气泡 CSS 命中正在输入气泡导致三点动画消失：映射时排除 .typing / .typing-bubble；改 chat/settings.js；check-site 绿，无头 Chrome 实测。
- 2026-12-21 问心支持题目/选项/我的回答添加图片（最多4张，存媒体库）；改 home/wenxin.js、css/home/wenxin.css；check-site 绿，无头 Chrome 实测。
- 2026-12-21 修复装修模式把 #panel[data-app] 当桌面图标，导致斗地主等面板内点击弹换图标菜单、无法返回；改 home/decor.js、core.js；check-site 与无头 Chrome 回归通过。
- 2026-12-21 修复动态设置「资料」头像被拉成椭圆：提高资料行选择器优先级、固定 44px 圆形头像加描边与文字省略；改 css/home/moments.css；check-site 绿。
- 2026-12-21 修复雪迹/触碰切联系人后被问心旧面板顶成问心页；改 home/wenxin.js；check-site 绿。
- 2026-12-21 通话默认话费改 ¥520、扣费定为 ¥0.50/分钟并迁移旧出厂值；改 home/calls.js、AGENTS、FILEMAP；check-site 绿。
- 2026-12-21 通话话费扣费/记录回拨绑定记录联系人并去掉通话页余额显示；改 home/calls.js；check-site 绿，无头 Chrome 实测。
- 2026-12-21 数据页加「存储瘦身」清旧键/孤儿图/压大图；迁移只接 yanio.*；改 store/idb-storage/storage/data.css；自检与无头 Chrome 绿。
- 2026-12-21 字卡库自行添加字卡全类别可单张编辑；改 cards.js、cards.css、night.css、materials；check-site 与 Chrome 实测通过。
- 2026-12-20 发版 0.3.29 (20261220k)：多联系人全功能独立、切换小箭头、斗地主与体验修复；改 version/notice/三入口等；check-site 与 test-ddz 绿。
- 2026-12-20 修复 file:// 直接打开时聊天/手机 iframe 跨源导致一直「正在打开」；改 index.html、phone/boot.js；check-site 绿，无头 Chrome file:// 实测。
- 2026-12-20 聊天多联系人切换按钮改回联系人胶囊最右侧，去灰圆底保留小箭头；改 chat/contact-switch.js、css/chat/topbar.css；check-site 绿。
- 2026-12-20 短信多联系人切换按钮改为 iMessage 名字右侧小箭头图标（去「切换」文字）；改 home/sms.js、css/home/sms.css；check-site 绿。
- 2026-12-20 公告「灵感借鉴」新增字卡库公用字卡＋专享字卡模式致谢小红书 @默玉（8012400317）；改 home/notice.js；check-site 绿。
- 2026-12-20 多联系人：我发动态/评论由所有联系人各自按配置掷概率（可多人同时回应）；触碰/雪迹自动触发与雪迹查岗改为全联系人后台并行；改 home/{social,touch,xueji}；check-site 绿，Chrome 5 项通过。
- 2026-12-20 多联系人补全：聊天外观按联系人独立存 byContact；我的动态被联系人收藏按 taFavByContact 区分；删联系人回收孤儿 mref 媒体与斗地主座位；改 chat/{core,settings}、home/{moments,favorites,data}、shared/{fav,contacts}；check-site 绿，Chrome 6 项通过。
- 2026-12-20 发版 0.3.28 (20261220j)：斗地主新增中文语音播报与真实感发牌/出牌/炸弹音效；拉入联系人改为点击后居中弹窗；改 home/doudizhu.js、doudizhu.css、version/notice/三入口、FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-20 发版 0.3.27 (20261220i)：桌面第三页斗地主亮色纸白牌桌、音效增益与试听、互动/回看/聊天/锁与单测；改 version/notice/三入口、doudizhu.js/css、FILEMAP；check-site 绿。
- 2026-12-20 斗地主补修：锁定时序/切应用自动释放与只读轮询、背景音乐首击后启动、历史 moves 压缩存储并即时回看解包；改 home/doudizhu.js；check-site 与 test-ddz 绿，回看实测。
- 2026-12-20 联系人电子音覆盖语音气泡回放：模拟气泡/旧记录用电子音节模拟，真实录音经电子滤镜变声；改 shared/util、home/calls、AGENTS/FILEMAP；check-site 绿。
- 2026-12-20 多联系人补漏二：字卡库专属字卡可切联系人并修复切换后仍写旧人；收藏标星按联系人配置，桌面收藏汇总各联系人聊天并可跳转切换；统计汇总全部联系人聊天；聊天收藏随切换重载；删联系人清斗地主座位与动态已读；改 home/{cards,favorites,data}、shared/{fav,contacts}、chat/favorites；check-site 绿，Chrome 4 项通过。
- 2026-12-20 通话加联系人电子音：仅底部导航栏通话右上角「音效」，按联系人开关并调 6 项参数/4 预设/试听，本地 Web Audio 不联网；改 shared/util、home/calls、calls 两 CSS、AGENTS/FILEMAP；check-site 绿。
- 2026-12-20 触碰动作预设扩充：新增 40 张「亲密」情侣真实触碰动作（亲吻/拥抱/牵手/抚摸）与 16 张情侣留言，申请面板默认亲密分组；改 home/touch.js、shared/materials.js、FILEMAP；check-site 绿。
- 2026-12-20 多联系人补漏：切联系人不再误转发/误截图旧聊天；非当前联系人私信可回复；心跳评论按联系人；通话详情话费/充值按选中联系人；手机动态 POV 状态独立；清空聊天清草稿；改 home 多文件、chat/core、shared/contacts；check-site 绿，Chrome 4 项通过。
- 2026-12-20 短信/X 切换联系人下拉改页面皮肤（X 暗黑与短信夜间同步）；RecordKit 单日分组不再重复显示日标题；改 home/{core,sms,moments}、css/{sms,moments}、shared/recordkit.css；check-site 绿。
- 2026-12-20 触碰「TA 正在碰我」改为独立实时现场：从已开启动作字卡实时抽动作循环演绎，不读写记录；主页面独立入口，记录/字卡/设置页同步入口，去掉记录卡内播放键与回放；改 home/touch.js、css/home/touch.css、FILEMAP；check-site 绿，无头 Chrome 实测。
- 2026-12-20 斗地主收尾修复：取消双击误触、多标签互斥锁、背景音乐与赛后自动发聊天、互动好感、音量线性、聊天即时同步、CI 接入 test-ddz；改 home/doudizhu、样式、check.yml、AGENTS/FILEMAP；单测与 check-site 绿。
- 2026-12-20 搜索筛选态下时间段可正常折叠展开（改筛选自动展开）；桌面夜间补齐短信/通话 iOS 深色；改 shared/recordkit.js、home/{sms,calls}.css；check-site 绿，Chrome 实测。
- 2026-12-20 多联系人全功能独立：回复/动态/查岗/状态/话费/主动消息/草稿/触碰/雪迹/问心/心跳按联系人隔离，设置与应用内可切换；删联系人补齐残留清理；改 shared、home 多文件、chat/core；check-site 绿，Chrome 20 项通过。
- 2026-12-20 斗地主开房改为多选拉入联系人：开房即展开联系人面板，支持全选/自由勾选后一次拉入（2 座按选择顺序），也可单人邀请；改 home/doudizhu.js、doudizhu.css；check-site 绿。
- 2026-12-20 聊天搜索补 POV 视角并随切换联系人/私信会话清空搜索条件；动态搜索字段改按视角标「我/TA」；改 chat/core、home/moments.js；check-site 绿，Chrome 实测交互流。
- 2026-12-20 斗地主缺陷修复二：点牌局部更新/滚动保留/双击误触、棋盘逐步回看、超级加倍与反抢、独立音量、发到聊天与回礼、窄屏横屏优化、纯规则拆分 ddz-rules 与单测；改 home/{doudizhu,ddz-rules,decor}、index、样式、AGENTS/FILEMAP；node 单测与 check-site 绿。
- 2026-12-20 修聊天搜索在联系人手机视角下「我/TA」与筛选反向；搜索定位高亮短信/X 改各自强调色；320 窄屏筛选行不溢出；改 chat/core、home/{sms,moments}.css；check-site 绿，Chrome 实测。
- 2026-12-20 修旧通话无 contactId 时出现在每位联系人手机里的问题（只归默认联系人）；改 phone/apps/shared.js；check-site 绿。
- 2026-12-20 斗地主全面优化：发牌/上一手/炸弹动画、倒计时条、记牌器、AI速度难度托管、滑选与双击出牌、字卡回应+MiniMax语音、详细统计、逐步回看、复制战报、音效完善；改 home/doudizhu.js、doudizhu.css、AGENTS/FILEMAP；check-site绿，手机实测。
- 2026-12-20 聊天搜索改纸感全屏页、动态搜索/私信列表/私信会话搜索改黑X皮肤、通话搜索改iOS灰框；改 chat/{core,messages.css}、home/{moments,calls}；check-site 绿，Chrome 实测浅/深。
- 2026-12-20 多联系人自动更换降频：默认 24~72 小时一轮 / 8%，概率按联系人数均摊；切联系人清空聊天等待回复队列/草稿/引用；改 home/settings.js、chat/core.js、AGENTS；check-site 绿。
- 2026-12-20 多联系人自动更换：TA 侧每位联系人各自独立计时并按概率从各自头像库/昵称库抽取，设置仍统一调概率与间隔；我的名片全局一份；改 home/settings.js、shared/contacts.js（删联系人清计时）、AGENTS/FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-20 形象/通讯录默认固定昵称头像：自动更换默认关闭，头像库/昵称库保留为可选（用户自行决定是否启用）；改 home/settings.js；check-site 绿。
- 2026-12-20 短信搜索改为独立 iMessage 皮肤：铺满短信区、灰搜索框/取消、分段范围、圆头像结果列表与夜间适配；改 home/sms.js、css/home/sms.css；check-site 绿，Chrome 实测。
- 2026-12-20 斗地主缺陷修复：音量0/系统静音状态、互动音效、抢地主/加倍/春天反春/豆子、AI记牌配合、对局回看、多标签同步、大厅关房确认、横屏适配、第三页图标进装修；改 home/{doudizhu,decor}、index、样式、AGENTS/FILEMAP；check-site绿，手机实测。
- 2026-12-20 身份模型改为「我的名片全局 + 每位联系人独立名片」：通讯录/聊天/短信/私信/动态统一用联系人名片，不再按场景拆多套；形象页改为我的名片 + 切换联系人编辑其名片/昵称库/头像库；旧三场景与 contactIdentities 自动迁移；改 shared/{store,contacts}、home/{settings,moments}、AGENTS/FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-20 斗地主新增对局互动：可选对手送卡布奇诺/丢番茄/拖鞋/鸡蛋/送花/鼓掌，带飞行动画、回应气泡与音效；改 home/doudizhu.js、doudizhu.css、FILEMAP；check-site绿，手机实测。
- 2026-12-20 多联系人补全：状态/心情/历史按联系人与我独立；形象页可切联系人且每位联系人/我独立头像昵称与库；动态资料按联系人独立且私信头像用各自通讯录头像；删除联系人清会话/动态/资料/状态；旧无 contactId 查岗不再跨联系人；改 shared/{store,contacts,status-state}、chat/status、home/{settings,moments,checkin,social,browser,xueji}、AGENTS/FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-20 斗地主可强行结束对局（确认、不计战绩回房间）与关闭房间（牌局中二次确认、回空大厅）；改 home/doudizhu.js、doudizhu.css；check-site绿，手机实测。
- 2026-12-20 斗地主UI重做：绿色牌桌、我的/联系人通讯录头像、双行大牌与触控大按钮、音效与 AI 思考等待；改 home/doudizhu.js、doudizhu.css、FILEMAP；check-site绿，手机实测。
- 2026-12-20 斗地主手机适配：手牌双行大牌、触控按钮加大、AI 思考等待与动态提示、WebAudio 音效与开关；改 home/doudizhu.js、doudizhu.css、AGENTS；check-site 绿。
- 2026-12-20 斗地主路人补位统一叫 yanio（第二席 yanio 2）；改 home/doudizhu.js；check-site 绿。
- 2026-12-20 通讯录新增联系人时默认创建聊天档案与动态私信会话，并弹窗提示联系人账号已创建；改 shared/contacts、home/{contacts,calls}；check-site 绿，无头 Chrome 实测。
- 2026-12-20 桌面新增第三页斗地主：开房、邀联系人同意/拒、路人补位、叫地主/提示/AI/结算；改 index、pager、home/doudizhu+样式、AGENTS/FILEMAP；check-site绿，Chrome实测。
- 2026-12-20 多联系人：通讯录增删改切、聊天/短信/私信顶栏切换、查手机先选联系人且各自独立；自行添加字卡分公用/专属；抢手机/查岗按联系人权重与概率并显示通讯录昵称；改 shared/contacts,materials,reply、home/chat/phone、AGENTS/FILEMAP；check-site 绿。
- 2026-12-20 联系人撤回新增「回复后撤回」（默认 8%）：你回复后按概率撤回 TA 之前那条；设置→回复→余韵可调；改 shared/reply、chat/core、home/settings；node 语法通过，check-site 剩 2 个历史未登记键。
- 2026-12-20 发版 0.3.26 (20261220h)：一起看、语音缓存、问心接龙、触碰回放、控件/控制中心/保活/存储修复；改 version/notice/三入口及累计改动；check-site 绿。
- 2026-12-20 存储页补缺陷：补全存储键中文名与字卡库兜底文案；备份提醒覆盖雪迹/触碰/问心/相机/装修/手机；导入清理旧图与语音缓存；清空主页数据同步清动态 UI；清空所有数据清 sessionStorage 临时键；打开数据页不再静默 snooze；改 home/storage、shared/store；check-site 绿，无头 Chrome 实测。
- 2026-12-20 修 B 站快捷入口手机版：检测手机 UA（含 userAgentData.mobile）；桌面版网站/电脑 UA 时不再把电脑版塞进手机框，弹提示引导关闭桌面版或新标签打开 m 站；B 站页内加桌面 UA 警告条与「新标签手机版」按钮；改 home/browser.js、css/home/browser.css；check-site 绿，无头移动 UA 实测 m 站手机布局正常。
- 2026-12-20 通话我的小窗加「×」可关闭，关闭后右上角留小圆点「我」可重新打开；改 home/calls.js、css/home/calls-overlay.css；check-site 绿。
- 2026-12-20 MiniMax 语音缓存补批量下载与清除：缓存记录加朗读内容/已播放标记；MiniMax 页可下载已播放/全部（单条 MP3，多条 ZIP，文件名=朗读内容）；存储页显示语音占用并可单独清除；改 control/storage/AGENTS；check-site 绿，无头 Chrome 实测 ZIP 与清除通过。
- 2026-12-20 问心接龙改字词接龙：新增系统预设字卡接龙分类（聊天字卡 · 接龙，167 张可首尾相接词卡）；接龙题默认选接龙分类，抽卡按上一棒尾字筛首字，接不上提示断链并可换一张标断链；用户接龙同样校验首字；改 shared/materials.js、home/wenxin.js、css/home/wenxin.css、AGENTS；check-site 绿。
- 2026-12-20 MiniMax 优化：分句流水线+预取+连播+读我发的+读法表、并发去重、二进制缓存 LRU、情绪按句/语言检测、滑杆/进度环/重试/Esc；改 control/voice/voice-ui/sms/moments/browser/actions 及样式、AGENTS；check-site 绿，无头 Chrome mock 全过。
- 2026-12-20 补齐剩余原生控件：雪迹记录「按雪地筛选」改 H.dropPick 纸卡下拉并铺满整行；一起看设置滑块、字卡导入与问心「可反问」复选框改自绘（含夜间）；改 home/xueji、css/{xueji,browser,cards,wenxin}；check-site 绿，无头 Chrome 实测通过。
- 2026-12-20 一起看/浏览器扩展：站内搜 B 站视频（BV/关键词）、分P/选集切换与下一P、最近 15 条观看历史（缩略图/删除/清空/续看）+ 每视频画质/弹幕/会话偏好；弹幕设置面板（速度/字号/透明度/密度/区域/环境与消息开关）、仅发弹幕模式、省流（流量自动 720P）、录语音试听/发送/重录/取消、横屏快捷条收起与展开把手、删除确认、B 站首页/排行/搜索 chips 与 B 站页内首页键；改 home/browser.js、css/home/browser.css、AGENTS；check-site 绿，无头 Chrome 实测。
- 2026-12-20 控制中心缺陷修复：格子上滑误触、免打扰被吞、后台测试重复弹、硬拦截开关回滚/清 Key 不清缓存、重建保滚动、MiniMax 输入即时保存、矮屏可滚/遮罩锁滚、返回键/Esc/焦点与 inert、夜间和 DND 文案、tile 状态与诊断增量刷新；改 home/control.js、css/home/control.css、AGENTS；check-site 绿，无头 Chrome 实测通过。
- 2026-12-20 问心反问改为从互动历史题卡随机抽取：记录可勾选「可反问」，题面人称替换，移除反问字卡分类配置；改 home/wenxin.js、css/home/wenxin.css；node 语法与无头 Chrome 实测通过。
- 2026-12-20 时间单位切换改三段纸感胶囊（秒/分钟/小时），设置/雪迹/触碰统一、窄格自动折行并同步换算；改 shared/util.js、home/{settings,xueji,touch}、settings.css；390/320/夜间实测通过。
- 2026-12-20 触碰：新增「查看 TA 正在怎么碰我」回放；待回应单卡分页+顶部提示+留言折叠，记录页留言折叠，我的申请折叠，回放关闭回原页；改 touch.js、touch.css；check-site 绿，实测。
- 2026-12-20 问心补修：字卡分类记忆按互动室+题型分开、清空勾选即清记忆；接龙默认三类并记忆；填空/补充记住上次分类；作答前检查所选分类已无可用字卡时提示回字卡库启用；改 home/wenxin.js、AGENTS；check-site 绿。
- 2026-12-20 修问心接龙无互动：接龙/反问默认主字卡+颜文字+emoji并记忆分类，填空默认有卡分类；接龙默认用户参与、每位2次；改 home/wenxin.js、AGENTS；check-site 绿，实测4棒接龙。
- 2026-12-20 问心文字题默认勾选主字卡/颜文字/emoji并记住上次勾选；去掉系统预设与查手机字卡分组，只显示自行添加字卡；改 home/wenxin.js、AGENTS；check-site 绿。
- 2026-12-20 修聊天/手机 iframe 提前就绪：加载器回报全部脚本执行完，父页等完成标记再掀开视图；改 index.html、views/chat/index.html、views/phone/index.html；check-site 绿，无头 Chrome 延时脚本实测通过。
- 2026-12-20 保活/通知优化：多标签去重+会话合并 450ms 节流；SW 标记已读直写已读水位+notificationclose；失焦当后台/来电开关/SW 激活刷新/远程头像缩略/权限询问不记默认；保活 audio 停滞检测、音频时钟 5s 落盘、自定义音量、回退提示；改 home/control.js、sw.js、AGENTS；check-site 绿。
- 2026-12-20 补修：短信表情/图片发送补接截图扫描与监视转发；聊天时间格式自动迁移写盘静音免误弹已保存；改 home/sms.js、chat/settings.js；check-site 绿。
- 2026-12-20 修开屏层提前放人：等全部延迟脚本执行完才淡出，进度条不提前关、进桌面即可用；改 index.html；check-site 绿，无头 Chrome 延时实测通过。
- 2026-12-20 修短信发消息误弹黑色「已保存」：查岗扫描/自动掷点回写 relay.v1 未静音，saveRelay 包 U.quiet；改 home/checkin.js；check-site 绿，浏览器复现并验证修复。
- 2026-12-20 更新公告去掉其它字卡站名：0.3.25 与 0.3.19 条目改写为中性描述；改 home/notice.js、version.json；check-site 绿。
- 2026-12-20 发版 0.3.25 (build 20261220g)：字卡库导出 JSON、导入 TXT 与 JSON 来源提示，累计 0.3.24 保活通知与一起看补全；改 version/notice/三入口及当日改动；check-site 绿。
- 2026-12-20 字卡库导入 JSON 补支持来源提示（mochi / 言字卡 / 序字卡 与本机导出、TXT 一行一张）；改 home/cards.js；check-site 绿。
- 2026-12-20 字卡库「导入 TXT」：一行一张，【分组名】切分组；预览带文字说明与「【】作为分组名」开关（取消后按普通字卡导入），复用预览确认去重与异步落盘；改 home/cards.js、css/home/cards.css；check-site 绿，无头 Chrome 实测分组/开关/导入通过。
- 2026-12-20 字卡库补「导出 JSON」：导出自行添加的聊天/顶部栏/查手机字卡（含分组、权重，图片语音还原 dataURL），原生格式可再导入；改 home/cards.js、shared/materials.js；node 往返解析通过，check-site 绿。
- 2026-12-20 发版 0.3.24 (build 20261220f)：手机保活通知修复、早退原因诊断、检查清单与保活引导、设备放宽/强制尝试、回前台提示、一起看补全；改 version/notice/三入口及改动；check-site 绿。
- 2026-12-20 手机保活改持续音频/自动走bg/桌面预激活audio；通知早退原因写诊断并在通知页显示；权限后引导开保活+首页常驻检查清单；放宽设备硬拦截/强制尝试；回前台补提示横幅；改 home/control、control.css、AGENTS；check-site 绿。
- 2026-12-20 一起看/浏览器再补：点联系人名接着说、静默一轮限制、录音防连点/Esc取消/编码兼容、删除后刷新聊天 iframe、多选全选/转发/勾选样式、续看可移除、引用缩略图、朗读仅文本/emoji、渲染缓存与倒序扫描、横屏窄屏样式/抽屉高度；浏览器新增「B 站」快捷按钮站内刷 m.bilibili.com；改 home/browser.js、css/home/browser.css；check-site 绿，无头Chrome实测。
- 2026-12-20 一起看剩余补全：长按朗读/存相册/多选批量收藏删除、语音录制与波形/预热重试、状态心情自动变化与外端解阻挡立即恢复、画质五档切换（默认最高）、横屏快捷条补表情/拍/语音/引用提示、历史最多300条、系统行禁长按；改 home/browser.js、css/home/browser.css；check-site 绿，无头 Chrome 实测录音/多选/波形/横屏发送全通过。
- 2026-12-20 一起看横屏全屏补快捷聊天条：底部常驻「聊天 / 输入框 / 发送」，发送走同一消息与回复队列、正在输入同步提示占位，打开聊天抽屉时自动收起；修复全屏退 body 挂载时输入框引用失效；改 home/browser.js、css/home/browser.css；check-site 绿，无头 Chrome 实测横屏全屏发送与聊天抽屉通过。
- 2026-12-20 一起看/B站播放器默认请求最高可用画质：URL 加 `quality=127&highQn=1`（未登录由 B 站接口自动回落到该视频最高可播档），视频预览与一起看同步；改 home/browser.js；check-site 绿，playurl 接口实测未登录现代视频回 720P、旧视频回 1080P。
- 2026-12-20 一起看补全：撤回/原文、阻挡未送达与恢复、偷拿手机、外部聊天实时同步、回执/代发/跨天日期、新一场、长按菜单复制引用转发收藏撤回删除、AV兜底与信息缓存、链接新窗、表情位置指纹/缓存、全屏栏高变量、续看localStorage持久；改 home/browser.js、css/home/browser.css、AGENTS；check-site绿，无头Chrome实测。
- 2026-12-20 一起看再补：消息时间轴精确到秒、回复节奏按聊天实际等待对齐；新增竖屏全屏/横屏全屏（全屏内可切横竖屏）与「消息弹」独立开关（联系人消息转弹幕）；改 home/browser.js、css/home/browser.css；check-site 绿，无头 Chrome 实测 320/390、全屏切换与弹幕开关通过。
- 2026-12-20 发版 0.3.23 (build 20261220e)：动态截图升级（夜间/链接卡/字卡/拍一拍/放大与多图切换）、时间单位与默认节奏调整、一起看深度补全、装修图标拖动；改当日累计全部文件；check-site 绿。
- 2026-12-20 桌面美化加布局拖动：装修模式按住图标排序/跨页/宫格↔底栏对调，存 decor.v1.layout，新增布局页与重置；改 home/{decor,pager,xueji,touch}.js、css/home/{decor,night}.css；check-site 绿，Chrome 实测。
- 2026-12-20 截图动态补全：夜间快照、链接卡/字卡/拍一拍、SVG 字体与壁纸位置/图片比例、旧图清 mref、多图切换；改 home/{moments,social,settings}.js、css/home/moments.css；check-site 绿，无头 Chrome 实测。
- 2026-12-20 补齐时间单位（动态/换形象/触碰/雪迹冷却）与6位精度、主动消息回前台重等一轮、动态与话费旧默认迁移；改 shared/{util,moments-config}.js、home/{settings,social,touch,xueji,calls,contacts}.js、2 CSS、AGENTS；发版 0.3.22；check-site 绿，无头 Chrome 实测。
- 2026-12-20 一起看深度补全：接入聊天回复设置（节奏/连发/引用/颜文字/媒体/已读不回/拍一拍/正在输入）、会话范围切换与更早消息分页、刷新续看、语音播放与引用/链接卡渲染、表情包位置持久化与分组搜索/大表情/保持开关、弹幕限流避让与开关记忆；改 home/browser.js、css/home/browser.css；check-site 绿，无头 Chrome 实测 320/390。
- 2026-12-20 修动态社交 FALLBACK_CFG 同步新默认并补全字段；主动旧档仅在旧出厂值时迁到 1~10 分钟，自定义 idle 保留小时区间；改 home/{social,relay}.js；发版 0.3.21 (20261220c)；check-site 绿。
- 2026-12-20 设置默认值与时间单位：偷拿定时默认关（30 分/8%）、主动概率 30%、动态隐藏 0%/自评论 25%/截图默认关、话费 ¥20；查岗/转发/偷拿/状态/雪迹时间统一秒分时控件；改 shared/{util,reply,status-config,moments-config}、home/{relay,contacts,checkin,settings,xueji,calls}、chat/{status,core}、2 CSS、AGENTS；发版 0.3.20 (20261220b)；check-site 绿，无头 Chrome 实测。
- 2026-12-20 动态截图优化：快照头像/昵称、相册 SVG 引用与 mref 头像、截图点开放大、资源缓存；改 home/{moments,social}.js、css/home/moments.css；check-site 绿，无头 Chrome 实测。
- 2026-12-20 一起看：回复改用聊天同源字卡库（主字卡→按句分类→兜底），支持表情/图片/拍一拍回显；新增输入栏拍一拍与表情包浮层（四类+分组+两本书，共用 yanio.stk 位置）；顶栏不再吸顶；改 home/browser.js、css/home/browser.css；check-site 绿。
- 2026-12-20 设置→主动：间隔改随机区间（秒/分钟/小时可选，默认 1~10 分钟，旧档迁移为默认）；改 home/{relay,contacts,settings}.js、css/home/settings.css；发版 0.3.19 (build 20261220a)；check-site 绿。
- 2026-12-20 短信搜索键移入顶栏（桌面panel-bar右侧/手机psms-top）；聊天搜索胶囊改实心纸白不吸壁纸色，美化新增「隐藏顶栏搜索」开关（hideSearch）；改home/sms.js、home/sms.css、phone/app-sms.css、chat/{settings.js,topbar,messages,night}.css、views/chat；check-site 绿。
- 2026-12-19 发版 0.3.18 (build 20261219d)：全站记录页时间折叠与精确搜索、手机兼容修复、字卡批量添加、触碰爱心与输入体验修复；改 version/notice/三入口及全部改动；check-site 绿。
- 2026-12-19 全站记录页接入 RecordKit：时间段折叠（今天/近7天/本月/更早+按日）+ 精确搜索（多词/短语/-排除/日期/高亮）；新增 shared/recordkit.js、css/shared/recordkit.css，三入口接入；触碰/雪迹/问心/收藏/通话/相册/浏览器/状态历史/统计/心率/查岗/聊天/短信/动态私信与动态搜索接入，评论区可展开全部；check-site 绿，无头 Chrome 实测。
- 2026-12-19 手机兼容：面板/消息去 :has()改类与 data-app；改 home/core.js、chat/{core,favorites}、7 CSS；自检绿。
- 2026-12-19 手机兼容：补全 -webkit- 前缀与 color-mix 兜底；修 320 宽聊天顶栏挤字；改多份 CSS、chat/mobile.css；Chrome 实测。
- 2026-12-19 手机兼容：内嵌聊天转发安全区、视图对齐 --vv-top；改 shared/mobile.js、home/mobile.css；实测嵌套聊天安全区正常。
- 2026-12-19 手机兼容：查手机短信/通话/相机底部让开 Home 横条、应用头补安全区；改 4 份 phone CSS；320/390 实测。
- 2026-12-19 手机兼容：修竖屏锁屏内容溢出时上滑解锁失效（仅 overflow 可滚才当滚动）；改 phone/ui.js；触屏实测通过。
- 2026-12-19 手机兼容：无 BroadcastChannel 的旧机用 postMessage 同步 iframe 存储；改 idb-storage.js；实测通过。
- 2026-12-19 手机兼容：触屏下聊天/短信/私信日志关文字选区与 callout，避免抢长按；改三份 mobile.css；手势实测长按菜单正常。
- 2026-12-19 排查同类输入跳动：雪迹设置改数字/开关/画笔类别改原地同步，加卡与收藏/删除保留滚动；改 home/xueji.js；check-site 绿，无头 Chrome 实测。
- 2026-12-19 排查同类：通话通讯录改昵称原地更新不再整页重绘；动态设置开关与头像/背景更新保留滚动；中心上传音频重开页保留滚动；改 home/{calls,moments,control,touch}.js；check-site 绿。
- 2026-12-19 触碰：设置改数字/开关不再整页重绘（原先 change 触发 renderApp 滚回顶部并丢焦点），改为原地同步数值与说明；改 home/touch.js；check-site 绿。
- 2026-12-19 同类修复：转发贴纸按图显示不再变文字气泡、保留 sticker 标记，拍一拍通知/锁屏/私信列表走系统话；改 home/{sms,relay,moments,control,lockscreen,checkin,xueji}.js、phone/home-host.js；check-site 绿，Chrome 实测。
- 2026-12-19 触碰：跳动爱心移到双方头像正中并去掉头像间圆环与右下角小圆徽章（清掉 ripples/extra 旧标记与样式）；改 home/touch.js、css/home/touch.css；check-site 绿，无头 Chrome 实测。
- 2026-12-19 触碰：动作图标全部改为统一跳动爱心（去掉 pat/care/touch 手绘矢量，爱心轻脉动，自定义仍显示首字）；改 home/touch.js、css/home/touch.css；check-site 绿。
- 2026-12-19 触碰：清掉头像旁残留的「嘴唇」状矢量（ACTION_GLYPHS.hold 移除，牵手拥抱类兜底手形图标；中间圆形图标此前已删）；改 home/touch.js；check-site 绿。
- 2026-12-19 修短信/私信拍一拍成气泡：拍一拍卡移出文字回话池，改按回复设置落 kind:'poke' 居中系统话；历史误发文字兼容回显；改 home/{sms,contacts,moments}.js；check-site 绿，Chrome 实测。
- 2026-12-19 字卡库添加面板补批量：聊天/查手机/顶部栏常规添加支持多行粘贴一行一个（自动去重、一次落盘、明确去重数量提示），新增「小字」开关（含全屏批量）与行数计数；全屏批量保存失败保留输入不丢字；改 home/cards.js、css/home/cards.css；check-site 绿，无头 Chrome 实测批量/去重提示/小字。
- 2026-12-19 发版 0.3.17 (build 20261219c)：全机型通知适配、通知动作/横幅队列/保活自动与省电、诊断事件与雪迹画板等；改 version/notice/三入口及全部改动；check-site 绿。
- 2026-12-19 修通知适配边界：无声回退、自动保活 suspend 升级、汇总静音、极简兜底、设备档案动态实测、诊断事件持久化、旧通知清理；改 home/control.js、AGENTS；check-site 绿。
- 2026-12-19 后台通知按机型/浏览器适配：能力档案、字段与字数裁剪、状态拦截提示、品牌电池步骤与推荐保活策略；改 home/control.js；check-site 绿。
- 2026-12-19 通知头像缩略、诊断最近事件、雪迹触碰清理、PWA引导与持久化、前台保活省电、多会话汇总通知；改 home 多文件/sw/index；check-site 绿。
- 2026-12-19 雪迹画板较满（密度≥0.62）时联系人自动新开雪地再落新作并同步当前画布页，不再叠在旧作品上；改 home/xueji.js；check-site 绿。
- 2026-12-19 后台通知标题追加 HH:MM 时间（部分手机锁屏不渲染 timestamp）；改 home/control.js；check-site 绿。
- 2026-12-19 通知补回复/标已读动作与深链路由、PWA角标、横幅队列/暂停/上滑关闭、保活失败冷却与自动策略；改 home/{control,badges}.js、sw.js、index、control.css；check-site 绿。
- 2026-12-19 修通知清理按时间水位防误关新通知、同会话通知异步排队防少计、后台自定义音效失败回退系统提示音、手动划掉通知后合并计数归零；改 home/control.js、sw.js；check-site 绿。
- 2026-12-19 发版 0.3.16 (build 20261219b)：通知跨刷新清理/合并计数、后台自适应音效、保活看门狗与浏览器沙箱；改 version/notice/三入口及改动；check-site 绿。
- 2026-12-19 修通知已读扫描跨刷新/合并计数与失败提交/renotify 降级/后台自适应自定义音效/保活卡死看门狗；改 home/control.js、sw.js；check-site 绿。
- 2026-12-19 站内浏览器 iframe 加 sandbox（不含 allow-downloads），拦小红书分享页等直接拉 APK 的强制下载弹窗；改 home/browser.js；check-site 绿。
- 2026-12-19 发版 0.3.15 (build 20261219a)：动态截图引用/头像、私信拍一拍、全屏长按提示、私信/短信来信丢失、状态通知与保活/通知合并；改 version/notice/三入口及全部改动；check-site 绿。
- 2026-12-19 修动态私信截图：补用户头像样式与引用消息/引用图片、正在输入不再整段重建导致拍一拍消失；撤回动态显示占位可看原文；全屏长按可再看提示；私信/短信回复改按当前会话落库防跨页同步丢消息；改 home/{moments,social,contacts,sms,control}.js、css/home/moments.css；check-site 绿，无头 Chrome 实测。
- 2026-12-19 保活改音频时钟计时+事件化恢复/iframe 解锁；SW 清通知+同会话合并，后台系统通知负责提示音防双响；改 home/control.js、sw.js；check-site 绿。
- 2026-12-19 状态变化补通知：联系人换自己/我的状态弹前台横幅与后台系统通知，标题 [状态]；改 shared/status-config、chat/status、home/{checkin,xueji}；check-site 绿，无头 Chrome 实测。
- 2026-12-19 通知标题加来源前缀（聊天/短信/私信/动态/触碰/雪迹/通话），兜底通知补 timestamp；改 home/control.js；check-site 绿。
- 2026-12-18 发版 0.3.14 (build 20261218b)：动态评论/发圈/截图配文字卡来源修正并更新公告；改 version/notice/三入口；check-site 绿。
- 2026-12-18 发圈/截图配文主字卡固定基底，发动态/截图配文与聊天卡按概率合入可两张共用，按概率从库补颜文字/emoji；改 social/settings；check 绿。
- 2026-12-18 动态评论回复改用字卡库聊天主字卡+按概率补颜文字/emoji，图片表情包不混入正文；改 src/home/social.js；check-site 绿，Node 抽卡实测。
- 2026-12-18 发版 0.3.13 (build 20261218a)：桌面固定行距、查岗独立、信号阻挡按条数等；改 version/notice/三入口；check-site 绿。
- 2026-12-18 桌面两页对齐补剩余高度时计入卡间外边距，避免高估可伸展空间；改 home/pager.js；check-site 绿，Chrome 实测。
- 2026-12-18 信号阻挡改按条数：共挡 2–3 条即恢复，没继续发 6–10 秒兜底，不再挡 1–3 分钟；改 chat/core.js；check-site 绿。
- 2026-12-18 查岗文案入字卡库「查岗文案」：预设+自建分组可选可开关；改 materials/cards/checkin/settings/xueji；check-site 绿。
- 2026-12-18 查岗改独立：自动/手动触发与记录，文案改自然去「在聊天」；改 checkin/settings 等、index、FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-18 修信号阻挡期间连发消息恢复后无回复无已读：恢复/到期补送、转已读并触发回话，被挡消息显示未送达；改 chat/core.js；check-site 绿。
- 2026-12-18 表情面板按字卡来源+分类分别记住分组 tag 与滚动，切回分类恢复原位置；改 chat/stickers.js、home/{sms,moments}.js、AGENTS；check-site 绿。
- 2026-12-17 问心字卡类题型（文字/反问/填空/接龙）默认抽卡范围改「自行添加字卡 → 主字卡」，字卡分类列表把自行添加置顶并去掉图片/表情包/语音/拍一拍/触碰类，无卡提示补引导；改 home/wenxin.js；check-site 绿。
- 2026-12-17 修桌面首页缝隙过大：两页改回卡间固定行距（18/32px，矮屏另收），不再用 space-between 摊剩余高度；改 css/home/{shell,widgets,page2,mobile}.css；check-site 绿，无头 Chrome 实测两页对齐。
- 2026-12-17 雪迹联系人作品按内容自动裁画布：在合理比例里随机挑一块并贴紧内容，发到聊天/私信/动态不再是一大块空雪地；改 home/xueji.js；check-site 绿，单测 200 份通过。
- 2026-12-17 修导入表情包/图片重复与漏图：JSON/链接/上传改按图片内容指纹去重，同名不同图不再被吞、同图不同名不再重复；上传防重复投递并整批落盘，修素材库超阈值读旧副本；改 shared/{materials,store}.js、home/cards.js；check-site 绿，无头 Chrome 实测通过。
- 2026-12-17 修跨浏览器首页聊天/查手机打不开：保留隐藏视图 visibility 不改回 display:none，打开不等 load 直接轮询并放宽到 30 秒，聊天就绪主动通知父页收掉重试层；改 index.html、chat/core.js、css/home/views.css、notice/version/三入口；check-site 绿，无头 Chrome 实测聊天/手机打开与返回隐藏通过。
- 2026-12-17 补全 0.3.11 公告共 13 条：拆细问心 / 雪迹 / 触碰概率与后台通知，补权重清空归默认与灵感借鉴改名；改 notice.js、version.json；check-site 绿。
- 2026-12-17 公告「灵感」章节改名「灵感借鉴」并替换为指定文案（milk 字卡、问心与雪迹致谢 @FelixFelicis）；改 home/notice.js、AGENTS；check-site 绿。
- 2026-12-17 发版 0.3.11 / 构建 20261217h：雪迹图空白修复、状态历史与问心优化等 10 项；改 notice/version/三入口；check-site 绿。
- 2026-12-17 修聊天雪迹图空白：.msg-pic.snow 撞背景雪花的 .snow 隐藏规则被藏成 0×0；改类 snowwork 并同步 CSS；改 chat/core.js、css/chat/messages.css；check-site 绿，无头 Chrome 实测雪迹图按原比例显示。
- 2026-12-17 修后台通知延迟且切回前台补弹已读消息：较长定时器改走内联 Worker 绕开隐藏页节流；系统通知显示前复查页面可见性/已读水位，回前台后丢弃旧消息横幅与动态补通知；改 shared/bg-timer.js、home/{control,social}.js、三入口、FILEMAP；check-site 绿。
- 2026-12-17 修联系人视角被挡消息看不到内容：显示「未送达」占位气泡，点开查看原文，恢复信号后自动换回；改 chat/{core,pov,actions}.js、css/chat/pov.css；check-site 绿，无头 Chrome 实测。
- 2026-12-17 问心切题型保留已填内容：单/多选/判断/投票互切带走选项与题目，各题型配置分别记住；改 home/wenxin.js、docs/collab-log.md；check-site 绿，无头 Chrome 实测。
2026-12-17 问心单选/多选选项默认批量输入（边敲边同步，可切逐项）；雪迹/触碰设置新增可调触发概率；改 home/{wenxin,xueji,touch}.js、css/home/wenxin.css、AGENTS；check-site 绿。
- 2026-12-17 修动态私信表情包被当大图显示：统一按 sticker 标记识别、转发保留 sticker 标记不再转成普通图片；改 home/moments.js、home/relay.js；check-site 绿。
- 2026-12-17 状态面板补双方在线/心情历史记录与筛选页，联系人自己换状态时聊天出「把自己的状态改成了」系统提示；改 chat/status.js、css/chat/{topbar,night}.css、home/xueji.js、AGENTS、FILEMAP；check-site 绿，无头 Chrome 实测历史/提示/刷新保留。
- 2026-12-17 修查手机聊天撤回视角：联系人自己撤回的显示「你撤回了一条消息」不可点开，跨视图同步已画气泡替换为撤回行；改 chat/core.js；check-site 绿。
- 2026-12-17 字卡库顶部栏权重默认收起，恢复原卡片徽标显示，底部「调整权重」按需展开输入；改 home/cards.js；check-site 绿，无头 Chrome 实测。
- 2026-12-17 纪念日小组件日期输入改为文本框，可直接手敲 2024-05-20/2024/5/20/2024年5月20日，边输边同步月历，两处一致；改 home/widgets.js、css/home/widgets.css；check-site 绿。
- 2026-12-17 聊天消息后附颜文字颜色改为跟随正文（原为浅灰小字），触碰撤回卡片同修；改 css/chat/messages.css；check-site 绿。
- 2026-12-17 发版 0.3.10 / 构建 20261217g：朗读键右中定位与留白、开启常驻键隐藏长按朗读、控制中心补「MiniMax 语音」；改 voice/actions/voice-ui/sms/moments/control/css、notice/version/三入口；check-site 绿。
- 2026-12-17 常驻朗读键贴右居中并留白、开启时隐藏长按「朗读」，控制中心补「MiniMax 语音」；改 chat/{voice,actions}、shared/voice-ui、home/{sms,moments,control}、chat/voice.css；check-site 绿。
- 2026-12-17 发版 0.3.9 / 构建 20261217f：MiniMax Key 清洗与 1004 鉴权提示优化；改 control.js、notice.js、version.json、三入口；check-site 绿。
- 2026-12-17 MiniMax 鉴权失败提示：清洗 Key 多余前缀/引号/空白，1004 说明更准确并去重复括号；改 home/control.js；check-site 绿。
- 2026-12-17 发版 0.3.8 / 构建 20261217e：公告「本次更新」分类与列表覆盖当天全部版本并按版本分组；改 notice.js、notice.css、version.json、三入口；check-site 绿，无头 Chrome 实测。
- 2026-12-17 公告「本次更新」分类与列表改为覆盖当天全部版本（按版本分组、分类统计同步当天总数）；改 home/notice.js、css/home/notice.css；check-site 绿，无头 Chrome 实测全部 28 条/分类筛选/展开收起。
- 2026-12-17 发版 0.3.7 / 构建 20261217d：公告补引用图片表情缩略图、触屏长按菜单与复制、通知显示联系人头像、问心历史全部选项与我的回答；改 version.json、notice.js、三入口；check-site 绿。
- 2026-12-17 跨归属改home/sms.js、moments.js及css/home两份：修短信/私信引用图片与表情包缩略图缺失；check-site绿，浏览器实测。
- 2026-12-17 问心历史/记录补全：单/多选/判断显示「全部选项」并标已选；有我的作答即显示，不再依赖 userFirst 标记；改 home/wenxin.js、css/home/wenxin.css、docs/collab-log.md；check-site 绿，无头 Chrome 实测单选/多选/记录页。
- 2026-12-17 聊天引用图片/表情包补缩略图（引用条/气泡/历史/撤回原文，mref异步）；改chat/actions,core、css/chat三份；check-site绿，实测通过。
- 2026-12-17 恢复聊天触屏长按消息弹引用/复制/转发/收藏/删除菜单，移除已读旁常驻⋯；改 chat/{core,actions}.js、css/chat/actions.css；check-site 绿。
- 2026-12-17 发版 0.3.6 / 构建 20261217c：补全更新公告（问心多互动室、雪迹画板、静默事件、音效与键盘修复等 16 条）；改 version.json、notice.js、三入口；check-site 绿。
- 2026-12-17 动态主页补转推：帖子列表含账号转推并标「转推了」，喜欢页与点赞/转推按钮按账号状态读写可取消；改 home/moments.js、css/home/moments.css、docs/collab-log.md；check-site 绿，双视角实测。
- 2026-12-17 问心设置「多人答题方式」仅当桌边有 2 位及以上联系人时才显示，单人时隐藏并在设置说明写明门槛；改 home/wenxin.js、docs/collab-log.md；check-site 绿。
- 2026-12-17 修触碰点输入栏时底部页签顶在键盘上方：键盘弹起统一收起底部页签；问心/雪迹/动态/通话与手机底条同修；改 shared/mobile.js、css/home|phone/mobile.css；check-site 绿，Chrome 实测。
- 2026-12-17 问心写题卡选项/排序项目新增「批量输入（一行一个）」：展开多行文本框粘贴逐行导入、去重、最多 50 项并同步多选/判断配置；改 home/wenxin.js、css/home/wenxin.css、docs/collab-log.md；check-site 绿。
- 2026-12-17 修桌面心率「今日心跳」长期顶到 160：同一时刻只取最强一次事件抬升，不再线性叠加（TA 心跳与 TA 感知同步）；改 home/heartbeat.js；check-site 绿。
- 2026-12-17 问心设置「多人答题方式」改为仅当桌边有 2 位及以上联系人时才显示，单人时隐藏并在设置说明里写明门槛；改 home/wenxin.js、docs/collab-log.md；check-site 绿。
- 2026-12-17 问心设置把「发言方式」改为「多人答题方式」：按钮「一起」改「一起作答」，补说明（只控制多位联系人逐个/同时抽卡作答，联系人不在普通聊天发言，单人时两种方式相同）；改 home/wenxin.js、css/home/wenxin.css、docs/collab-log.md；check-site 绿。
- 2026-12-17 修华为浏览器首页聊天打不开：隐藏视图改 visibility 隐藏，打开先显示容器并加加载遮罩，避免 display:none 内 iframe 不加载导致死锁；改 index.html、css/home/views.css；无头 Chrome 模拟隐藏 iframe 不加载/断脚本重试/手机视图均通过。
- 2026-12-17 雪迹新增画板比例与大小选择（每块雪地保存），联系人新作按当前画板生成；聊天/私信/动态雪迹图按原比例完整显示不裁切（跨线改 chat/core.js、messages.css）；改 home/{xueji,moments}.js、css/home/{xueji,moments}.css；check-site 绿，无头 Chrome 实测切换/保存。
- 2026-12-17 问心设置新增「联系人回复时间」：可切换随机区间/固定时间、单位秒/分钟（秒 0–3600，分钟 0–1440），存 yanio.wenxin.v1 的 reply（默认随机 1~2 秒），联系人抽卡作答前按配置等待；同步 AGENTS；改 home/wenxin.js、css/home/wenxin.css、AGENTS.md；check-site 绿，浏览器实测设置保存与回复等待。
- 2026-12-17 已读不回原因接入字卡库「查手机 → 已读不回原因」：20 张系统预设（含正在想怎么回复/删字/重读 4 条）+ 自行添加（支持 你看到 → 联系人手机看到、句末 | 阻挡）；聊天静默改从字卡库池抽取；改 shared/materials.js、chat/core.js、home/cards.js、css/home/cards.css；check-site 绿。
2026-12-17 修手机夜间样式整份缺 }、底条 pointer-events:none 点不到：重写 phone/night.css，底条按 shell 态放大可点区，check-site 增 CSS 花括号校验；改 css/phone/{night,shell}.css、phone/ui.js、tools/check-site.py；无头 Chrome 实测解锁/返回/关闭/夜间通过。
- 2026-12-17 问心：外壳改成触碰/雪迹同款全高滚动 + 底部导航「互动室 / 记录 / 设置」；新增「记录」页汇总全部互动室题卡（全部/进行中/已结束分段筛选、最新/最早排序，可回看已结束/已删除互动室）；删除有记录的互动室改为隐藏保留（deleted/deletedAt），历史记录不丢；同步 AGENTS/FILEMAP；改 home/wenxin.js、css/home/wenxin.css、AGENTS.md、FILEMAP.md；check-site 绿，浏览器实测底部导航/筛选/记录保留/删除回看。
- 2026-12-17 修复公告日期：恢复 0.3.2/0.3.1 独立条目，0.3.2/0.3.1/0.3.0/0.2.0 归回 2026-12-16（撤销并入 12-15）；改 version.json、notice.js；check-site 绿。
2026-12-17 修查手机真机按键无反应/退出卡死：ui.js 延迟执行后未补 bindShell，改按 readyState 立即绑定关闭键/底条/申请与偷偷进入；改 phone/ui.js；check-site 绿。
- 2026-12-17 静默事件改为 16 个信号/字卡意外成对事件（5 个真信号阻挡），联系人侧去掉「你开启屏障」等主动操作文案；信号恢复自动/点事件条/TA 回话；改 chat/core.js、css/chat/pov.css；check-site 绿。
- 2026-12-17 桌面翻页两页之间补间隙：轨道加响应式 gap（clamp 12-18px），页宽/位移步长同步扣间隙，翻到第二页仍严丝合缝；改 css/home/shell.css、home/pager.js；无头 Chrome 实测拖到一半可见间隙、落位对齐、无横向溢出。
- 2026-12-17 动态：偷评/点赞归用户账号并标真实操作人，评论回复写明原评论，新增联系人自己追加评论；改 home/{moments,contacts,social,settings,heartbeat}、shared/moments-config；check-site 绿，双视角实测通过。
- 2026-12-17 静默事件扩充为 11 个成对事件（含 2 个真阻挡的静心屏障）：随机触发、屏障期间消息不进联系人手机（1–3 分钟/可在 POV 点「放下屏障」或 TA 回消息解除），双视角文案落库；改 chat/core.js、css/chat/pov.css；check-site 绿。
- 2026-12-17 问心改为多互动室：首页做成触碰/雪迹同款版式（当前互动室卡、进入/结束并新开、新开互动室、互动室列表、记录入口），新增互动室列表（切换/回看已结束只读/重新打开/删除）与「结束并新开」流程（复制在座联系人）；文档同步 AGENTS/FILEMAP；改 home/wenxin.js、css/home/wenxin.css、AGENTS.md、FILEMAP.md；check-site 绿，浏览器实测多室/结束/列表/回看/切换。
- 2026-12-17 补修桌面手机框窗口高度：520px+ 宽时框高=视口-62px，媒体查询同步按框高折算，短窗口首页/第二页不再内部滚动；改 css/home/{widgets,page2,mobile}.css；无头 Chrome 1440 宽 641-900 高与手机多尺寸 0 溢出。
- 2026-12-17 音频补漏：聊天切后台/离页停语音播放；提示音 WebAudio 节点播完断开；改 chat/core.js、home/control.js、version/notice；check-site 绿。
- 2026-12-17 修 IndexedDB 启动竞态：装好 shim 后清除 8 秒超时定时器，旧聊天库清理改后台，避免超时误标 native 导致后续写入不落盘；旧库删除等事务完成；改 shared/{idb-storage,store}.js；语法与 check-site 绿。
- 2026-12-17 通知再补两处：短信/私信语音等消息横幅文案按 kind 归一（[语音]/[图片]/[表情包]），手机 iframe 仅对联系人来信派发 contact-message（不再把用户自己发的当来信）；改 home/control.js、phone/home-host.js；check-site 绿。
- 2026-12-17 音频补修：自定义事件音失败回退内置音、铃声试听音量对齐总音量、关面板停试听、离开聊天视图发 hidden 停语音与录音；改 home/control、chat/core、index.html、notice/version；check-site 绿。
- 2026-12-17 补修「已保存」剩余误触发：监视转发冷却写盘、通知权限询问记账静音；已有明确提示时不叠通用「已保存」。改 shared/util.js、home/{relay,control}.js；check-site 绿，无头 Chrome 实测不覆盖、不重复。
- 2026-12-17 表情面板位置存储失败兜底：本地存储不可用时本次会话用内存记住，控制台告警一次；改 chat/stickers.js、home/{sms,moments}.js；check-site 绿。
- 2026-12-17 聊天操作菜单补漏：桌面划选右键放行原生菜单、长按后 click 抑制不再误吞 ⋯、扩大 ⋯ 触控区；改 chat/actions.js、css/chat/actions.css；JS 通过（check-site 被 stickers.js 未登记键阻塞）。
- 2026-12-17 补修：系统通知跟随静音/免打扰；自定义铃声失败回退预设并清理旧音频；聊天切后台/离页释放麦克风；相机兜底出错停流；改 home/control、chat/core、index.html、notice/version；check-site 绿。
- 2026-12-17 静默提示补联系人视角完整文案：四句用户侧提示各配一句 TA 侧（已读·暂未回复等）存 taText，联系人手机聊天页按 POV 渲染自己的版本；改 chat/core.js；check-site 绿。
- 2026-12-17 修桌面第一页可上下滑动与随机「已保存」：同步只在余量内补差、矮屏收拢布局（641px 起不溢出）；保存提示去掉 prefs 并静音保活/迁移写盘。改 home/{pager,control,settings,decor}、shared/{util,store}、css/home/widgets.css；无头 Chrome 多尺寸 0 溢出、后台写盘不弹。
- 2026-12-17 表情面板补全：三端共用 yanio.stk.v1，恢复网格滚动、空分类回退、分组改名按卡片指纹找回；改 chat/stickers.js、home/{sms,moments}.js、AGENTS；check-site 绿。
- 2026-12-17 聊天站内长按菜单去掉「复制」（统一走浏览器原生复制）；改 chat/actions.js；check-site 绿。
- 2026-12-17 聊天设置：壁纸图库加默认格、头像默认行常驻，取色加自由取色与图片/壁纸吸色；改 chat/settings.js、chat/{settings,night}.css、views/chat/index.html；check-site 绿，无头 Chrome 实测通过。
- 2026-12-17 修截图动态/相册截图不显示图片与图片表情包：快照保留 img，H5 与 SVG 渲染原图；改 home/{social,moments}.js、css/home/moments.css；无头 Chrome 实测通过。
- 2026-12-17 聊天静默提示（消息被阻挡等）落库为 kind:quiet 系统消息，不再随已读被删，刷新和联系人手机聊天页都保留；改 chat/core.js、home/data.js、phone/chat-data.js（统计跳过）；check-site 绿。
- 2026-12-17 通知补四处：夜间缩略图底色、media.getRaw 回填内存缓存、手机 iframe 事件透传 kind/sticker/img、Y.system.notify 尊重 notify.msg；改 shared/store.js、phone/home-host.js、home/control.js、css/home/{control,night}.css；check-site 绿。
- 2026-12-17 聊天触屏长按文字放行浏览器原生选择/复制，操作菜单改由时间旁⋯或非文字长按打开；改 chat/{core,actions}、css/chat/actions.css；check-site 绿，无头 Chrome 实测。
- 2026-12-17 修聊天麦克风不释放（语音模式提前占麦、录完不关轨道，Android 同样会进通话模式）与音量 0% 仍有底噪、铃声试听定时器误停真实来电；改 chat/core、home/control、shared/util、notice/version；check-site 绿。
- 2026-12-17 修动态私信打开不贴底：图片/字卡表情异步载入撑高后继续贴底，用户上滑即放手；改 home/moments.js；check-site 绿，无头 Chrome 实测打开与重开均在底部。
- 2026-12-17 问心：取消写题卡/设置底栏吸底（不再跟随键盘遮挡内容）、互动记录新增最新/最早在前切换、我先说与接龙轮到我步骤补「离开」按钮并可正常回互动室；投票关闭占比时结果标题改「票数结果」；反问题开启我先回答时不再重复显示两份「我的回答」；改 home/wenxin.js、css/home/wenxin.css、docs/collab-log.md；check-site 绿，浏览器实测十种题型/排序/离开/完整答题。
- 2026-12-17 修音效被当成通话音量：保活切后台的本地 RTC 锚点会让 Android 进入通话模式，移除 RTC 及诊断项；改 home/control.js、version/notice/三入口（0.3.5/20261217b）；check-site 绿。
- 2026-12-17 修桌面两页小组件底色不一致：decor.css 覆盖第一页时丢了径向高光且夜间留言卡纯色；统一第一/二页纸白玻璃底色与夜间渐变；改 css/home/{decor,night}.css；check-site 绿。
- 2026-12-17 修前台通知横幅表情包/图片缩略图顶掉左侧图标位：事件图标固定占左，缩略图另放文字右侧独立位；改 home/control.js、css/home/control.css；check-site 绿。
- 2026-12-17 表情面板记住上次停留的字卡来源/分类/分组（聊天、短信、动态私信三端），存 yanio.prefs.v1 的 stkPos；改 chat/stickers.js、home/{sms,moments}.js；check-site 绿。
- 2026-12-17 触碰：删掉「当前 TA 在怎么碰我」头像中间那枚圆形动作图标（含空态与夜间样式）；改 home/touch.js、css/home/touch.css；check-site 绿。
- 2026-12-17 发版 0.3.4 / 构建 20261217a：旧聊天迁移恢复 + 语音字卡真实音频；改 version.json、notice.js、三入口；check-site 绿。
- 2026-12-17 修复升级 IndexedDB 后旧聊天“消失”：迁移旧 yanio-chat 兜底库并合并进 yanio.chat.v1，shim 模式停用 Storage.prototype 拦截；改 shared/{idb-storage,store,util}.js；check-site 绿，无头 Chrome 实测迁移/重载/合并。
- 2026-12-17 修联系人空白语音：聊天不再按概率随机生成无声音的模拟语音，只发字卡库「聊天→语音」里上传的真实音频卡，没有就不发；字卡库语音分类支持多选上传音频（IndexedDB mref + 时长）；短信/私信/转发/手机转发同步保留真实语音；改 chat/core、home/{cards,sms,relay,settings}、phone/home-host；check-site 绿。
- 2026-12-17 补全 0.3.3 公告：合并 0.3.1/0.3.2 全部 24 条到当前版（分类 全部24/新增13/优化7/修复4），构建升 20261215b；改 notice.js、version.json、三入口；check-site 绿。
- 2026-12-17 发版 0.3.3 / 构建 20261215a：公告日期归组修正（0.3.2 及更早全部归入 2026-12-15）；改 notice.js、version.json、三入口；check-site 绿。
- 2026-12-17 修正公告日期：0.3.2 与 0.3.1 及之前全部归入 2026-12-15；改 version.json、notice.js；check-site 绿。
- 2026-12-16 发版 0.3.2 / 构建 20261216ae：公告拆出 12-16 更新（MiniMax 清洗含日韩文、情绪否定与 8 档、模型拉取胶囊）；改 notice.js、version.json、三入口；check-site 绿。
- 2026-12-16 MiniMax 语音优化：解析 emoji/颜文字（含 ASCII/括号/装饰假名/2333）不念、放开日文假名与韩文；自动情绪加否定识别并扩 8 档；新增 IndexedDB yanio-voice 持久缓存（80 条/18MB，MiniMax 页可看/清）、模型拉取 chips、短信/私信/手机短信朗读键与长按朗读（voice-ui.js）、切回桌面/关面板/离开应用停播；改 control.js、shared/{voice-ui,store}.js、home/{sms,moments,core}.js、phone/home-host.js、css/home/sms.css、两入口、AGENTS、FILEMAP；check-site 绿，无头 Edge 实测缓存/模型/菜单/停播。
- 2026-12-16 补全 0.3.1 公告：补短信/私信朗读、语音持久缓存与清空、面板关闭停播、转推计数通知、导入清空落盘；改 notice.js、version.json；check-site 绿。
- 2026-12-16 补全 0.3.1 更新公告：补触碰上限 8 份/动作区间/修改撤回；1215·1216 更新日期统一归入 2026-12-15；改 notice.js、version.json；check-site 绿。
- 2026-12-16 触碰优化：待回应联系申请上限 8 份、达上限暂停联系人新主动；直接触碰动作数新增 touchMin/touchMax 区间设置；我的待回应申请支持修改（原内容预填）与撤回；改 home/touch.js、touch.css、FILEMAP、AGENTS；check-site 绿。
- 2026-12-16 问心改固定互动室：默认联系人在座免邀请，主页直出自动保存的记录，可再抽/删除；旧多房间合并迁入；改 wenxin.js/css、FILEMAP、AGENTS；check 绿，Chrome 实测。
- 2026-12-16 发版 0.3.1（构建 20261216ad）：全站数据迁 IndexedDB yanio-state，自动迁移旧 localStorage；check-site 绿。
- 2026-12-16 全站迁 IndexedDB yanio-state：入口脚本延后、旧数据迁入清理、跨标签同步；改 idb-storage/三入口/store/storage；check绿。
- 2026-12-16 触碰修通知定位：点待回应联系人来申请的通知时，主页有多份申请会自动滚到对应那张卡片；改 home/touch.js；check-site 绿。
- 2026-12-16 补手动转推落库/viaPhone 小标与通知、计数防重复；偷拿测试按钮可重复执行指定动作；定时检查改 1 秒；动态通知筛选记忆存 UI；改 moments.js、contacts.js；check-site 绿，Chrome 实测。
- 2026-12-16 MiniMax 语音补漏：颜文字/ASCII 表情（T_T、QAQ、OwO、orz、:D、=w=、括号颜文字、2333）不送朗读，纯 emoji/颜文字不显示朗读入口；长按菜单与常驻键共用 speakable；设置变更广播到嵌套 iframe；改 control.js、chat/{actions,voice}.js；check-site 绿。
- 2026-12-16 触碰设置新增「申请动作最少 / 最多」（reqMin/reqMax，1～5，默认 1/3），联系人向你申请的动作数可按区间随机，都设 1 即只申请 1 个；改 home/touch.js、FILEMAP、AGENTS；check-site 绿，无头 Chrome 实测。
- 2026-12-16 修相册链接导入：data:image 强制落 IDB，失败跳过计数并提示，保存失败整批回滚并清刚建图；旧图字卡迁移失败不标已完成，清孤儿图并 30s 起退避重试；改 album/core/social；check-site 绿，无头 Chrome 实测。
- 2026-12-16 触碰改为可同时有多份待回应申请：主页全部列出联系人来申请与我的申请（逐条同意/婉拒），提交申请不再被待回应拦截，联系人主动不再因待回应暂停，离线补算最新也可成申请；改 home/touch.js、FILEMAP；check-site 绿。
- 2026-12-16 聊天时间精度默认区分：新用户精确到秒；老存档无 timeFmt 保持旧默认时分并写回，已有设置不动；改 chat/settings.js、chat/core.js；check-site 绿，无头 Chrome 实测四种情况。
- 2026-12-16 参考言字卡重修 MiniMax 语音：文本清洗/500 字按字符切、记住成功地址与模型少撞无效候选、超时与鉴权/无音频分型、停止中止在飞请求、手势预热+拦下挂下次触摸、播放状态回调；新增 TA 文字消息气泡常驻矢量播放/停止键（设置可用 voice.btn 开关，默认开）；改 control.js、chat/{voice.js,index.html}、css/chat/voice.css、AGENTS、FILEMAP；check-site 绿。
- 2026-12-16 设置·动态逐卡补全数值区间说明并加「数值范围一览」卡（含顶部栏权重 0–100）；改 settings.js；check-site 绿。
- 2026-12-16 设置→查岗新增「05 雪迹查岗」：雪迹外发/动态/提醒/2~3框概率、追问冷却、偷拿手机优先动动态概率与回复同步开关都可调并同步 0–100%/1–720 范围；改 home/settings.js、xueji.js、AGENTS；check-site 绿，Chrome 实测。
- 2026-12-16 聊天默认时间精度改为精确到秒（时间轴与消息时间），恢复默认外观同步；改 chat/{core,settings}.js；check-site 绿，Chrome 实测。
- 2026-12-16 顶部栏状态/心情（预设+自添）均可调权重；截图配文可编辑；设置可用数实时刷新；大图卡转 IDB；改 cards/status/settings/social；check绿。
- 2026-12-16 聊天时间轴胶囊支持精确到秒并即时刷新；美化·布局时间轴组直出显示开关、样式与时间精度（时分/精确到秒）；改 chat/core.js、views/chat、FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-16 雪迹多框查岗补全：记录主框/查岗框、追踪首响、同步回复、收网反馈、冷却追问、联动设置→查岗偷拿手机/换状态并在记录留轨迹；改 home/xueji.js、FILEMAP、AGENTS；check-site 绿，Chrome 实测。
- 2026-12-16 明确涨号口径（同序字卡：小更新末位 +1，中间位只留给整站级大改；保持 0.3.0 不回退），新增 tools/release.py 自动抬版号/构建号并同步公告与 version；改 AGENTS.md、tools/release.py；check-site 绿。
- 2026-12-16 触碰TA回复纯随机抽触碰留言+聊天主字卡/颜文字/emoji，无卡提醒查字卡；改 touch.js、FILEMAP；check绿，无头Chrome实测。
- 2026-12-16 修主页 10 项：相机保存/发送/发动态防重拍竞态与重复发、发动态重置按钮并走 social.onMyPost；天气防串请求；心跳只算联系人会话并排除 viaPhone；清理选中音频/保活用 media.nameFrom；桌面头像复制相册图防删图变空；相册 data URL 导入走 IndexedDB；page2 兼容旧布尔收藏时间；改 home/{camera,widgets,heartbeat,control,album,page2}.js；check-site 绿，Chrome 实测。
- 2026-12-16 修主页弹层 Esc 误关底层面板（confirm/ask/拍一拍/浏览器分享/装修取色）、浏览器 B 站迟到回调覆盖页面、强制拉取按钮卡住；改 shared/util、home/{toast,poke,browser,decor,notice}.js；check-site 绿，Chrome 实测。
- 2026-12-16 修偷点赞开关关闭后 stealLikeReady 仍返回 true；改 home/contacts.js；check-site 绿。
- 2026-12-16 动态多图：发圈/截图按上限取表情包/图片多张，截图可拆多张卡；兼容旧 photo/shot；改 social/moments/settings；check绿。
- 2026-12-16 偷拿手机配置细化：动态偷赞/评论/转推/发动态独立开关，定时偷拿独立间隔+概率（meta.lastStealTimerAt），动态通知加赞/评论/转推/偷发动态来源筛选 + 偷发动态通知；改 reply/contacts/settings/moments/css/AGENTS；check-site 绿，Chrome 实测。
- 2026-12-16 发版 0.3.0 / 构建 20261216ac：公告补收藏、偷发扩展、动态配文、统计重做、雪迹双向、触碰多轮与修复；改 notice/version/三入口；check-site 绿。
- 2026-12-16 修聊天 6 项：梦角发图记 ta+viaPhone+抓包、引用用 rawFrom、收藏关/概率0不补旧星、清空聊天中止排队回复/偷拿定时器、撤回同步不重出原文且补发走 deliverItem、手机聊天缓存随 storage 失效；改 chat/{core,actions,favorites}、phone/chat-data.js；check-site 绿。
- 2026-12-16 修聊天/手机 3 项：我撤回改为落库 recalled 占位（清空原文，刷新/同步仍在）、状态三弹层共同支持 Esc 关闭、手机 ×/遮罩/底条/Esc 统一走 phoneUI.closePhone（停应用、关弹层、通知父页）并在重开时回到锁屏；改 chat/{actions,status}、phone/{boot,ui}.js；check-site 绿，Chrome 实测发图/关手机/重开/Esc。
- 2026-12-16 动态提醒健壮性：无横幅/无通知权限时退回 toast、字卡改动即时检查空池、聊天状态权重回车提交；改 social/cards；check绿。
- 2026-12-16 偷发动态文案避开已有动态重复；改 home/contacts.js；check-site 绿。
- 2026-12-16 触碰留言卡改多轮连续回复（多行草稿保留），每轮按概率回/显示未回复、未读角标与设置未回复概率；改 touch.js/css、文档；check-site 绿。
- 2026-12-16 同类问题排查：屏测 .st-* 收进 .screen-test 防再覆盖；字卡库/相册共用的 add-row·st-del·x-file-off·via-mark 等迁入 settings.css，修 TA 手机相册分类删除/链接导入与短信私信发送标识缺样式；桌面 25 页/手机 8 应用 390 全扫描无横向溢出；check-site 绿。
- 2026-12-16 动态修：截图配文跨源兜底、试发不占日配额、全关提醒通知跳字卡库、设置补配文 0 张提示；改 social/control/settings；check绿。
- 2026-12-16 动态 POV 发帖/评论/点赞补 viaPhone 小标；偷拿手机扩到动态评论/转推/发动态并加发布后/打开/定时触发；收藏/引用/转发补 via 小标；同步 AGENTS；改 moments/favorites/contacts/relay/settings 等；check-site 绿，Chrome 实测。
- 2026-12-16 设置·动态补来源权限与当前可用字卡数量卡；改 settings.js；check-site 绿，Chrome 实测。
- 2026-12-16 动态配图取聊天表情包/图片，截图动态可追加图；全关提醒；设置加立刻试发；改 social/settings/moments-config；check绿。
- 2026-12-16 雪迹外发作品不计桌面未读但保留记录；新增仅雪迹显示时提醒查看概率（设置可调）；改 home/xueji.js、AGENTS；check-site 绿，Chrome 实测。
- 2026-12-16 统计重做：修 st-bars 撞屏幕测试样式塌陷，按言字卡/mochi补概览·时段·字卡·收藏·通话·时光线真实数据；修相册按钮文字错位；改 home/data.js、css/home/{data,settings}.css、FILEMAP；check-site 绿，Chrome 320/390/1440 实测。
- 2026-12-16 触碰联系人留言卡可回复一次，按设置「回复留言概率」触发联系人回一句；改 touch.js/css、FILEMAP、AGENTS；check-site 绿。
- 2026-12-16 雪迹双向使用：作品按概率随机发聊天/短信/私信 1~3 框（>1 查岗模式）并可发动态；改 home/xueji.js、FILEMAP、AGENTS；check-site 绿，Chrome 实测。
- 2026-12-16 修短信面板外点收起监听泄漏：pointerdown 原绑在常驻 #panel-body，每次打开累积；改绑每次重建的 .sms-app；改 home/sms.js；check-site 绿。
- 2026-12-16 字卡库自行添加·顶部栏：聊天状态支持单卡权重 0–100（添加可填、列表可改，0 不随机）；改 cards.js/css；check-site 绿，Chrome 实测。
- 2026-12-16 收藏分开 TA 收藏我发的/自己的；聊天/短信/私信/动态可收藏并触发 TA 收藏，概率在设置→查岗可调；短信/私信长按补引用/复制/收藏，动态可收藏；check-site 绿。
- 2026-12-16 修动态搜索清除按钮：JS 按 #x-q-clear 查找但按钮只有 data-xq-clear，导致清空键永远隐藏；改为按属性查找；改 home/moments.js；check-site 绿。
- 2026-12-16 修动态喜欢计数：点/取消赞后 m.likes 与 liked 状态重复计数导致重画多 1；改 home/moments.js；check-site 绿。
- 2026-12-16 设置页「监视」改名「查岗」，同步页内文案与引用；改 home/settings.js、collab-log；check-site 绿。
- 2026-12-16 发圈/截图配文按概率抽发动态·聊天字卡，发圈可配图，配文可自添；设置补概率与直达入口；改 social/settings/cards 等；check绿。
- 2026-12-16 修雪迹已读后桌面角标仍显示未读：作品与消息已读状态对齐、删作品连带清消息/孤儿消息不再计未读；改 home/xueji.js；check-site 绿，无头 Chrome 实测。
- 2026-12-16 触碰补当前查看：最近一次碰我记录即当前，主页大字卡直显动作/留言+回到当前，记录/字卡/设置页顶当前查看条可跳回；无计时无等待；改 touch.js、touch.css、FILEMAP；check-site 绿，Chrome 实测。
- 2026-12-16 补修同类重播动画：短信每次开会话末条重播、聊天历史系统话/撤回行重播、聊天预览 iframe 与手机锁屏进出场重播；改 home/sms.js、chat/{core.js,messages.css}、chat/shell.css、phone/shell.css；check-site 绿。
- 2026-12-16 私信拍一拍 via 小标居中；监视页偷拿测试按钮改短标签防小屏溢出；改 home/moments.js、settings.js、css/home/moments.css；check-site 绿。
- 2026-12-16 去掉面板/卡片/聊天设置/手机应用/问心每次打开或切换重建 DOM 时重播的进场动画（跨线改动：修「内容晃动像重新显示」）；改 core.js、home/{panel,settings,wenxin}.css、chat/settings.css、phone/shell.css；check-site 绿。
- 2026-12-16 拍一拍三端补 viaPhone 小标；偷拿手机扩到短信/私信偷发+动态偷赞（通知显示联系人自己点赞并带发送小标），监视页补开关/测试；改 chat/{core,poke}、home/{contacts,sms,moments,settings}、reply/css；check-site 绿，Chrome 实测。
- 2026-12-16 触碰再修 6 处：字卡库/触碰文字上限统一 180、覆盖动作快照保留图标与分组、记录回应不跳顶、申请默认落到有卡来源并校验失效留言、跨页改头像即时重绘；改 touch.js、cards.js；check-site 绿。
- 2026-12-16 后台保活「已保活」改为实际保活计时：只在检测到保活音频运行时累计，挂起/被杀期间不计并持久化 `keep.ms`；保活与后台通知页补设备限制完整说明；改 home/control.js、css/home/control.css、AGENTS；check-site 绿。
- 2026-12-16 版号从 0.1.18 升到 0.2.0（今日新增大功能），构建号升 20261216ab，同步 version.json、notice.js 与三入口；check-site 绿。
- 2026-12-16 触碰修 5 处：弹层焦点归还/跳转清理、共享返回栏 inert 泄漏、主动关闭重开与待回应时补算、时间线点选跳顶、开关无障碍名；改 home/touch.js；check-site 绿。
- 2026-12-16 补全 v0.1.18 公告：补问心房间大厅、雪迹重做、装修透明度与三张小组件、表情拍一拍皮肤、POV 拍一拍、手机夜间与保活诊断等；同步 version.json notes/history 与 notice.js，改 notice/version/三入口；build 20261216aa；check-site 绿。
- 2026-12-16 触碰头像改读聊天真实头像（含 mref 解析），未设置显示默认人形矢量；去掉触碰全部动画与过渡；改 home/touch.js、css/home/touch.css；check-site 绿。
- 2026-12-16 触碰再清 10 项：记录搜索/删除动作快照高亮/旧留言迁移/留言与动作编辑弹层无障碍/清空重置按钮冷却/间隔0文案/离线标记/面板栏 inert/目录映射缓存/自定义动作首字图标；改 touch、cards、css、AGENTS/FILEMAP/公告、构建；check-site 绿，Chrome 实测。
- 2026-12-16 雪迹写字与雪面重做：手写字体栈、逐字倾斜缩放与基线游走、标点收窄、按笔势揭示；重做雪槽滤镜；雪面加雪丘雪光、闪点与飘雪；改 home/xueji.js、xueji.css；check-site 绿，Chrome 实测。
- 2026-12-16 查手机聊天 POV 拍一拍模板提示改为实际称呼（{我}用户/{TA}联系人），避免与视角相反；改 chat/poke.js；check-site 绿。
- 2026-12-16 联系人收藏卡装修预览改固定高度，收藏太多直接裁掉不撑高；改 css/home/decor.css；check-site 绿。
- 2026-12-16 去桌面小组件/应用/底栏外投影（圆角露脏影），只留描边内高光，夜间同步；改 css/home 六份，build 20261216y。
- 2026-12-16 桌面装修补上传图标图片透明度：面板与点图标菜单按图标单独调 `icon.ops` 滑杆、实时预览并持久化；改 home/decor.js、AGENTS；check-site 绿。
- 2026-12-16 第二页三张小组件接入装修：预览/背景图/不透明度/白纱/玻璃色，夜间同步；改 home/decor.js、home/{decor,page2,night}.css；check-site 绿，Chrome 实测。
- 2026-12-16 雪迹优化：随机设置/联系人自选/去重+9线型、雪地列表/删空/拥挤提示、记录搜索导出存相册、预览去滤镜；改 xueji.js/css、公告；check-site 绿。
- 2026-12-16 查手机聊天补 POV 拍一拍：翻边后头像开面板、以联系人身份拍用户（from:ta+viaPhone），预览/存库/刷新念法一致；改 chat/{poke,core}.js；check-site 绿，Chrome 实测。
- 2026-12-16 触碰 2-11 项清完：触碰留言独立分类32张；动作最多5个+跨组移除；自定义模板编辑/覆盖确认；按钮间隔+概率可设；离线补算含申请/已读；跨年日期、搜索命中数、inert、缓存；改 materials/touch/cards/css/公告/构建；check-site 绿，Chrome 实测。
- 2026-12-16 查手机拍一拍修：POV 私信 meName 遮蔽报错、切应用重写 phone-body 后浮层脱离文档、浮层只盖手机屏、底距改 safe-b；改 home/{poke,moments}.js、poke.css；check-site 绿，Chrome 实测手机三端。
- 2026-12-16 问心改房间大厅：邀请联系人随机同意/婉拒，满一人入座才可开始；十种玩法移入分类页，旧数据兼容；改 wenxin.js/css 等；check-site 绿。
- 2026-12-16 公告「版本与更新」改成独立面板（独立卡片/版号/构建/状态/历史与按钮），头部点击打开；构建号读入口 meta；改 notice.js/css、storage/control；check-site 绿，Chrome 实测 320/390 与夜间正常。
- 2026-12-16 公告灵感区说明改为「除以上特别注明的来源与借鉴外，其余内容为我自己想的，本项目自行实现」；改 home/notice.js；check-site 绿。
- 2026-12-16 触碰补两处：申请面板首选项取常用分组避免选中动作藏在别的分组；清空记录重置主动冷却起点防离线补算复活；改 touch、公告/构建；check-site 绿。
- 2026-12-16 公告「灵感借鉴」改回「灵感」，补「除注明来源或借鉴外其余内容与灵感均为独立设计」；改 home/notice.js、AGENTS；check-site 绿。
- 2026-12-16 触碰缺陷清零：动作分组筛选/混合图标徽章/自定义核心短语+同名覆盖+模板快照/批量提示刷新/离线补算/跨年日期/清空重置/弹层焦点/清死代码；改 touch、cards、css、AGENTS/FILEMAP/公告、构建；check-site 绿，Chrome 实测。
- 2026-12-16 雪迹：预设图案增至 40 种；联系人画画 40% 用代码随机线条（波浪/圈/螺旋/折线/涂鸦）；改 xueji.js/css、notice；check-site 绿。
- 2026-12-16 公告「灵感」改「灵感借鉴」，补雪迹涂鸦机制致谢 @FelixFelicis，问心致谢改「功能」、感谢文案改「老师们」；改 home/notice.js、AGENTS；check-site 绿。
- 2026-12-16 表情包/拍一拍按页分皮肤：短信 iOS 蓝白分段/横排分类/分组列表，私信 X 下划线 tab/蓝 pill/暗黑跟随；改 css/home/{sms,moments,poke}.css、phone/native-night.css、home/{poke,sms,moments}.js；check-site 绿，Chrome 实测。
- 2026-12-16 修两页在内容溢出/滚动时错位：我的主页卡矢量头像/图标放大、卡加长，pager 同步两页上部总高，中部卡底边与两页宫格行在所有窗口高度对齐；改 home/pager.js、css/home/{page2,widgets}.css；check-site 绿，无头 Chrome 多尺寸实测。
- 2026-12-16 雪迹可追加也可新开：首页写字/画画与联系人留迹追加当前雪地，首页/画布可新开雪地；改 home/xueji.js、xueji.css、构建 r；check-site 绿。
- 2026-12-16 灵感区补问心单选/多选选答案机制灵感来源：小红书 @FelixFelicis 的「帮我决定」「多人决定」；改 home/notice.js；check-site 绿。
- 2026-12-16 触碰系统预设动作字卡扩到 36 张：新增挥挥手/击个掌/别头发/盖毯子/撑伞/递颗糖等 24 张（小互动/亲近/照顾），同步字卡库分类与动作图标分类；改 materials、touch、公告/构建；check-site 绿，Chrome 实测 36 张。
- 2026-12-16 触碰补缺陷：主页加「让 TA 碰碰我」；无留言卡也能纯动作触碰/申请；自定义动作卡可填三模板；通知直达该次回放；三类动作图标动效；时间线日期分组/搜索/分批；改 touch/cards/css、公告/构建；check-site 绿，Chrome 实测过。
- 2026-12-16 手机缺陷清零：相册缓存随退出/外部 storage 失效并重载手机数据；天气夜间深色；TA 手机桌面通话名走 POV 昵称；父页与 phoneUI 直调都能拦住通话中关闭/切视图（call-state 上报）；手动态夜间页内切浅色可覆盖；补短信夜间链接卡/表情空态等残留；删死 ava；手机去掉 panel.css，ddp/text-back 抽进 native-pages；构建号 20261216n；check-site 全绿，无头 Chrome 7 项断言与 10 应用 0 报错。
- 2026-12-16 修桌面第二页收藏卡下方灰影：`.p2-favs` 外投影被页面滚动容器底边硬切，改为只留内高光/内描边（夜间同步）；恢复向日葵原光晕投影；改 css/home/page2.css；check-site 绿，无头 Chrome 明暗实测。
- 2026-12-16 第二页顶部主页小组件标题「我的空间」改为「我的主页」；改 index.html；check-site 绿。
- 2026-12-16 桌面分页拖动跟手、松手吸附；两页统一留白/列距/行距，首尾与宫格对齐；改 home/pager.js、css/home/{shell,widgets,page2,mobile}.css，build 20261216m；check-site 绿，无头 Chrome 实测鼠标/触屏半拖、点击、滚动与短屏对齐。
- 2026-12-16 公告灵感区标题改回「灵感」，感谢文案改为「感谢以上老师和分享的字卡网站，都是非常伟大的老师」；改 home/notice.js；check-site 绿。
- 2026-12-16 公告再加分类筛选（新增/优化/修复+计数）、说明区手风琴与灵感致谢、首读改「我已阅读并知晓」不强制滑到底、localStorage 记住折叠/展开；改 home/notice.js、css/home/notice.css、version.json、AGENTS；check-site 绿，无头实测通过。
- 2026-12-16 触碰细节：动作字卡弹层本次优先排序并区分申请/婉拒文案；关弹层同步后台更新；多选状态同步；跨标签页素材刷新；空态去动画；改 touch.js/css、构建；check-site 绿。
- 2026-12-16 手机夜间与原生页收尾：手机夜间同时挂 body.night 并引入 home/night.css + 新增 native-night.css（纸卡/相册/收藏/浏览器/短信/动态/通话全跟随）；桌面通话记录在 TA 手机镜像说话人/气泡，修通话 Esc/关闭/横条拦截，话费与通话合并缓存失效；相册分类删除持久 + albumDeleted 清理；清掉旧手机应用样式（app-chat/moments/calls/album/browser/favs）并压缩 app-sms/app-camera/night.css；改 `src/css/phone/*`、`src/phone/home-host.js`、`src/home/calls.js`、`src/phone/home-host.js`、`views/phone/index.html`、`FILEMAP.md`、构建号 20261216k；check-site 全绿，无头 Chrome 实测夜间样式/相册持久/通话镜像与保护/全部应用 0 报错。
- 2026-12-16 手机端补修：控制中心顶部下拉加 touch 兜底、上滑加 touch-action 防 pointercancel；后台预热 iframe 失败不再用错误层盖住桌面（仅当前打开时显示重试）；改 control.js/css、index.html；check-site 绿，Chrome 实测。
- 2026-12-16 公告 UI 优化：本次更新默认折叠前 4 条可展开、头部加跳到版本与更新、版本记录每版默认折叠前 3 条；改 home/notice.js、css/home/notice.css、version.json；check-site 绿，无头实测通过。
- 2026-12-16 触碰主页面重做为「TA 怎么碰我」：大卡片回放每次动作字卡与留言，可翻更早/更近与全部动作；下方 TA 碰我时间线，动作卡页加筛选；改 touch、FILEMAP、公告/构建；check-site 绿，Chrome 实测过。
- 2026-12-16 保活优化：隐藏后补播改 5s→15s→60s 退避、回前台停表重置，手势升级补 touchend/click；信息诊断新增「后台保活」实时区（策略/开关/AudioContext/音频元素/volume/audioSession/RTC/最近起播/下次补播）并写入现场报告；改 `home/control.js`、`version.json`、`notice.js`、三入口；check-site 全绿。
- 2026-12-16 手机端跨内核修复：矮屏桌面裁横向溢出；分页/锁屏手势加 touch-action 与滚动、按钮保护；dvh 补回退；iframe 同步父页安全区（--safe-*）；改 shared/mobile.js、home/pager.js、phone/ui.js、多份 css；check-site 绿，Chrome 多尺寸实测。
- 2026-12-16 触碰动作入字卡库独立分类「触碰动作」（可开关/自建），一次可多动作混合；触碰「字卡」页改动作查看，首页/记录可看全部动作字卡；改 materials/touch/css、FILEMAP/AGENTS、公告与构建；check-site 绿，Chrome 实测过。
- 2026-12-16 触碰性能：缓存身份/字卡库、冷却前不扫库、搜索防抖；去盒阴影动画与模糊；改 touch.js/css 等，build=20261216g；check-site 绿。
- 2026-12-16 修动态截图卡头像按原始身份和来源取，查手机动态与换头像同步；改 moments.js、notice/version、三入口，build 20261216f；check-site 绿。
- 2026-12-16 补公告向日葵/主页卡私信/原生页扩展与通知路由修复；修 `phone/home-host.js` 正则退格字符、`home/control.js` 通知点击绕过雪迹/触碰路由；改 `version.json`/`notice.js`；check-site 全绿。
- 2026-12-16 向日葵组件从「光花头」重画成盆栽贴纸（陶土盆+泥土+茎+两叶+双层花瓣+种子纹花盘，无笑脸），点击改为只转花盘并冒阳光光点，文案补 2 句；白描边走 SVG feMorphology 滤镜，去掉 CSS 多层 drop-shadow；改 index/page2.js/page2.css；check-site 绿，Chrome 隔离渲染核对。
- 2026-12-16 查手机剩余应用全部改用桌面原生页：收藏/相册/浏览器/通话复用原生 JS+CSS（POV 适配+数据适配：taFav/手机相册/搜索记录/通话与话费身份对调、通话浮层 #call、相册字卡+1与转发/存图）；补动态手机相册/搜索/隐私隔离/草稿/点赞通知、短信草稿、转发聊天、聊天页构建号；改 `phone/home-host.js`、`home/{moments,sms,favorites,album,browser,calls}.js`、`phone/apps/*`、`views/phone/index.html`、CSS、`version.json`、`notice.js`、文档；check-site 全绿，无头 Chrome 实测全部应用。
- 2026-12-16 后台保活加「混音优先 / 后台优先」策略开关（默认混音：静音 WebAudio+ambient，不抢其他 App 声音；后台优先：`<audio>`+MediaSession+playback，锁屏更稳但会暂停其他 App 音频）；旧档自动归到混音优先；改 `home/control.js`、`version.json`、`notice.js`、三入口、`AGENTS.md`；build 升 20261216d；check-site 全绿。
- 2026-12-16 第二页重设计：主页卡加简介与私信信封按钮（直达动态私信）、中间新增向日葵小组件（矢量花 + 点按换句旋转）、整页轨道改 flex:1 内滚防底部栏被顶出；改 index/page2.js/page2.css/moments/shell/widgets/mobile、build 20261216d；check-site 全绿，无头 Chrome 实测两页 + 私信跳转 + 底部栏。
- 2026-12-16 心跳再补细节：感知记录排除转发副本与梦角手机代发（viaPhone / fwd，自己发的消息不绕路触发自己的心跳）；感知曲线纵轴扩到 50–170 防 168 BPM 压顶；补 tab 无障碍关联；改 `home/heartbeat.js`；check-site 全绿，逻辑单测通过。
- 2026-12-16 补全 v0.1.18 公告：补第二页、触碰、心跳、问心互动室、音效与通话等改动，同步 version.json/notice.js，build 升 20261216d；check-site 绿。
- 2026-12-16 心跳清理三处细节：感知记录跳过用户端已软隐藏的 TA 动态（不泄露隐藏内容）、切页签滚回顶部不再裁到页头、聊天 / 手机浮层在前时不做后台重渲染；改 `home/heartbeat.js`；check-site 全绿。
- 2026-12-16 修「心跳 · TA 感知的你」触发机制与 TA 心跳对齐：你的心跳只由 TA 的动作带动（TA 发来的聊天 / 短信 / 私信、TA 的动态与评论、被 TA 察觉翻手机），自己发的消息不再触发感知心率；改 `home/heartbeat.js`、`FILEMAP.md`；check-site 全绿。
- 2026-12-16 桌面第二页小组件：整页分页（第一页留言卡/天气日历/8 应用；第二页动态主页卡 + 2×2 应用雪迹/问心/触碰/心跳 + 联系人最新收藏卡），主页卡点击进动态「我」，收藏卡读 taFav 并直达查手机收藏；改 index/pager/core/moments/phone ui+boot、新增 page2.js/css、build 20261216c；check-site 全绿。
- 2026-12-16 动态：默认头像改用中性人形矢量（同通讯录口径），「正在关注」改为真实联系人数量；改 home/moments.js、css/home/moments.css；check-site 全绿。
- 2026-12-16 重设计「问心」桌面矢量图标：把挤在一起的心+问号改为对话气泡里一颗独立的心形，气泡代表互动问答、心形对应「问心」，26px 下轮廓分开更清晰；改 `index.html` 的 `#i-wenxin`；check-site 全绿，无头 Chrome 对比预览确认。
- 2026-12-16 音效优化：新增水滴 / 气泡 / 双音 / 木琴内置音，四类来音默认区分；同事件 450ms 节流防叠音，播放新自定义音频先停旧音频；音效页分「对方发来 / 我发出·操作 / 快捷操作」并加复制聊天音色与恢复默认；改 `home/control.js`；check-site 全绿。
- 2026-12-16 修后台保活抢其他 App 视频声音：默认改回纯静音 WebAudio（不建 `<audio>` / MediaSession、不用 playback 音频会话），关掉保活彻底释放音频元素 / AudioContext / 媒体卡，并去掉静音自动补开、保活只认手动开关；自定义音频仍走 `<audio>`；顺修媒体卡暂停后 5 秒自启、自定义回退残留 playback、自定义引用失效误判、RTC 重建竞态与设置页开关状态同步；再补默认切自定义时停掉静音 WebAudio 防叠音、自定义音频异步读完补播、立即检查不再误开保活、当前状态文案与公告记录对齐；另修关闭保活后自定义异步 play 失败仍回退起播的竞态、RTC 构造异常不重试；build 升 20261216c；改 `home/control.js`、`version.json`、`notice.js`、三入口、`AGENTS.md`；check-site 全绿。
- 2026-12-16 问心改为直接进互动室玩（去掉问卷式首页/新建/结果页）：点开即圆桌房间，卡片盒挑十种题卡→当场写题卡→联系人当场抽卡作答→结果收进桌上记录可重抽；房间布置/档案/新房间收入顶部；题卡按创建时记录 `userFirst`，避免事后开关影响旧卡；改 `home/wenxin.js`、`css/home/wenxin.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，无头 Chrome 32 项断言全过（十题型/多联系人投票/接龙/续答/重抽/档案/320 宽度）、0 报错。
- 2026-12-16 桌面第二页新增「心跳」：搬来查手机「健康」的 TA 心率模型（同源同种子：今日心跳 / 最心动一刻 / 24h 曲线 / 波动记录），新增「TA 感知的你」显示 TA 认为用户此刻的心率数字、实际推算与偏差、双线感知曲线与感知记录；不写新存储键，读聊天 / 桌面 / 手机数据，同一天刷新稳定；新增 `home/heartbeat.js`、`css/home/heartbeat.css`，改 `index.html`、`home/pager.js`、`FILEMAP.md`；check-site 全绿。
- 2026-12-16 触碰增强：新增底部「字卡图鉴」翻全部系统预设 / 自行添加字卡，搜索、只看 TA 选过、标记「TA 选过 / 我选过」；首页与记录标出「联系人选的卡」，点卡看详情/最近动作并可一键用这张申请；加头部触碰光环、新消息弹出与抽卡预览动效；改 `home/touch.js`、`css/home/touch.css`、`FILEMAP.md`；check-site 全绿，无头 Chrome 33 项断言通过。
- 2026-12-16 桌面第二页新增「触碰」：联系人随机触碰 / 双向申请同意或拒绝，内置温和动作 + 字卡库系统预设 / 自行添加文字卡，概率冷却设置、记录筛选、角标与通知路由；新增 `home/touch.js`、`css/home/touch.css`，改 `index.html`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿。
- 2026-12-16 音效设置把「TA 发来消息」拆成聊天 / 短信 / 动态私信 / 动态互动（发圈与评论回复）四个独立提示音，旧 partnerMsg 配置自动迁移复用；改 `home/control.js`、`AGENTS.md`；check-site 全绿。
- 2026-12-16 修查手机手机页闪退/误报网络：手机启动等待加 3s 上限，打开后回传 phone-ready 清重试并自动收掉晚到失败提示，启动出错显示真实原因；build 升 20261216b 强刷旧缓存；改 `phone/boot.js`、`views/phone/index.html`、`index.html`、`version.json`、`home/notice.js`；check-site 全绿，无头 Chrome 冷加载实测查手机正常。
- 2026-12-16 问心 UI 重做为「互动室」：大厅圆桌场景/入场头像/题卡/牌堆抽卡与翻牌揭晓/桌边发言气泡/房间留影/房间档案，暖纸色房间氛围与夜间档；功能与 `yanio.wenxin.v1` 数据结构不变；改 `home/wenxin.js`、`css/home/wenxin.css`；check-site 全绿，无头 Chrome 43+5+多题/回归断言全过、320/390 无横向溢出、0 报错。
- 2026-12-16 字卡库「自行添加字卡→顶部栏」补图标选择：在线状态可选 10 个预设状态点图标，心情可选预设 emoji（也可手动输入），添加时写入 tone/emoji；改 `home/cards.js`、`css/home/{cards,night}.css`；check-site 全绿，WebKit 实测自定义状态点/心情 emoji 保存正确。
- 2026-12-16 通话优化：结束摘要与通话扣费落库、低余额倒计时/30s/10s提示、表情分5组记最近且TA会跟换回应、语音也显示我的表情、自定义充值/记住档位并修通话中充值计费起点、浏览器返回/刷新/路由守卫、清理收起旧代码、存储标签与TA手机同步话费与扣费；改 `home/{calls,back,storage}.js`、`calls*.css`、`phone/apps/{calls,shared}.js`、`shared/util.js`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，无头 Chrome 40 项断言全过（含 320×568 / 844×390）。
- 2026-12-16 修查手机点击无反应：存档便签遮罩原来整屏拦截点击（被挡住时点桌面图标只关便签/点卡片空白无反应）；改成遮罩不拦点击、只便签本体可点，点外面收起并照常触发原按钮；顺带修分页栏轻拖/连滑后吞点击；改 `home/{storage,pager}.js`、`css/home/data.css`、`AGENTS.md`；无头 Chrome 实测便签在场点查手机直接打开。
- 2026-12-16：修桌面图标右上角未读角标被裁切：.home-apps 加 padding-top:6px（margin-top 等量减 6px）给绝对定位角标留出上方空间；shell.css，check-site.py 全绿。
- 2026-12-16 修「更换我的状态」：只读预览里禁用状态面板（此前点字卡无反应、只能打字）；字卡 id 统一按字符串匹配修数字 id 自定义卡；写盘失败记控制台；改 chat/status.js、css/chat/{settings,topbar}.css；check-site 全绿，WebKit 实测。
- 2026-12-16：收桌面小组件到应用宫格之间的空白：.home-apps margin-top 由 clamp(20,3.8vh,36) 收至 clamp(10,1.8vh,18)，矮屏 16→12；shell.css/widgets.css，check-site.py 全绿。
- 2026-12-16 发版 v0.1.18 / build 20261216a：公告补今天更新（桌面第二页问心/雪迹、拍一拍与表情面板、通话话费、通知与存档便签、控制中心、真机适配及修复）；改 `version.json`、`home/notice.js`、三入口；check-site 全绿。
- 2026-12-16 联系人动态新增概率延时隐藏/删除（用户端消失、TA 手机仍看得见）；设置→动态新增概率与延迟；手机动态/短信改为直接跑桌面原生页（home-host 宿主 + pov 联系人视角），不再另写一套；改 `shared/moments-config.js`、`home/{social,moments,sms,settings,poke}.js`、`phone/{home-host,apps/moments,apps/sms}.js`、`views/phone/index.html`、`css/phone/{app-moments,app-sms}.css`；check-site 全绿，无头 Chrome 实测。
- 2026-12-16 短信 / 私信输入栏拍一拍矢量手掌图标去掉左上角两条短划线；改 `home/{sms,moments}.js`；check-site 通过。
- 2026-12-16 前台通知横幅支持图片/表情包缩略图：聊天与短信/私信事件补 kind/img，横幅图标换图；改 home/{control,contacts,sms,relay}.js、control.css；check-site 绿，无头 Chrome 验证通过。
- 2026-12-16 四项修复收尾：修拍一拍格式按钮样式与模板草稿丢失；切后台前推进聊天/短信/私信已读水位并前台即时记账，防已读消息延迟弹通知；纪念日弹层矮屏可滚；改 poke/badges/control/moments/widgets；check-site 全绿。
- 2026-12-16 存档便签正文补提醒：手机浏览器长期未访问或存储空间不足时可能自动清除本地数据；改 `home/storage.js`；check-site 全绿。
- 2026-12-16：修桌面换页后在矮窗口（视口高 <702px）第二行应用名被裁切：给 .home-apps/.home-widgets/.home-dots 加 flex:none，阻止滚动容器里的列向 flex 收缩；自测 check-site.py 全绿，短窗口两行标签完整可滚。
- 2026-12-16 通话：点按发送改名模拟发送、表情扩到 40 个、去掉收起且 Esc 不可挂断（仅红色挂断关闭）、新增用户/联系人模拟话费按秒扣费与充值弹层（`yanio.call.credit.v1`），TA 手机通讯录显示话费；改 `home/{calls,back}.js`、`calls.css`、`calls-overlay.css`、`phone/apps/calls.js`、`app-calls.css`、`shared/util.js`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿。
- 2026-12-16 存档便签去掉「存」字印章（丑），正文补提醒「手机浏览器也可能会自动清除长期未访问的本地数据」；改 `home/storage.js`、`css/home/data.css`；check-site 语法通过（仅余他人 calls.js 未登记键）。
- 2026-12-16 大表情边界修复：短信面板切换大表情后颜文字/普通字卡不再被当大表情（补 kind 判断）；私信转发/偷拿手机转发保留 big；关闭整条媒体后短信/私信不再按 bigEmoji 发大表情；改 `home/{sms,moments}.js`、`shared/reply.js`；check-site 全绿，无头 Chrome 回归通过。
- 2026-12-16 修聊天顶栏联系人状态点亮边被裁缺角：去掉 `.peer-meta` / `.peer-status` 的 overflow:hidden，改由 `.st-chat`/`.st-mood-text` 自己省略（pov 同修）；改 `css/chat/{topbar,pov}.css`；check-site 全绿。
- 2026-12-16 联系人 emoji 大小样式补齐：短信/私信回话抽到 emoji 字卡时按回复设置 `media.bigEmoji`（分渠道读各自值）决定大透明或气泡小表情；转发保留 emoji+big；手机短信原生页同步渲染大表情；改 `home/{sms,contacts,relay}.js`、`phone/apps/sms.js`、`css/phone/app-sms.css`；check-site 全绿，无头 Chrome 实测设置落盘 55% 与生成分布、短信/私信切换发送大表情、0 报错。
- 2026-12-16 雪迹字卡拆三来源：字卡库系统预设聊天 / 字卡库自行添加聊天（排除图片/表情包/语音）/ 雪迹单独文字库（39 内置+自增，可在设置查看），设置各自开关与计数、旧 `cardSource` 迁移 `cardSources`；改 `home/xueji.js`、`css/home/xueji.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，浏览器实测三类计数（198/16/39）与开关生效。
- 2026-12-16 私信会话去掉顶部「只保存在本地设备」提示（其他聊天页本来就没有），改到存档便签正文说明「聊天、短信、私信等内容只保存在本地设备」；改 `home/moments.js`、`css/home/moments.css`、`home/storage.js`；check-site 全绿。
- 2026-12-16 新增桌面第二页与问心：分页容器+圆点+左右滑动，第二页放问心；新增 `home/wenxin.js`+`wenxin.css`（独立首页/新建/作答动画/结果/历史，十种题型，多联系人逐个或同时、投票汇总、接龙链、用户先作答/参与、行为权重与补充概率、localStorage 续答），不改存储键与脚本顺序；改 `index.html`、`home/pager.js`、`home/wenxin.js`、`css/home/{wenxin,shell,night,widgets,mobile}.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿。
- 2026-12-16 修全站点击无反应：开屏层 hide() 把「IndexedDB 兜底未读回」误判成关键脚本失败直接 fail 永久锁死；改成就绪轮询等待（10s 超时才挡回），看门狗加 pending 守卫不抢跑、重试 1→10；改 index.html；check-site 全绿，无头 Chrome 实测干净环境开屏正常放人、设置→形象→头像库跳转与上传头像真实点击全通过。
# yanio 协作日志

- 2026-12-16 四项修复：①表情包页补「系统预设/自行添加」两本书 tab——`M.pool(id,path,book)` 加可选来源参数，聊天/短信/私信三端面板各加 tab，打开默认系统预设；②短信/私信补矢量拍一拍按钮，桌面新增共用浮层 `home/poke.js`+`poke.css`（`H.openPoke`），落 `kind:'poke'` 消息并触发 TA 回话、渲染居中系统话，私信摘要标 `[拍一拍]`；③后台通知已读仍弹——`control.js` 读 `yanio.x.ui.v1` 已读水位（chatReadAt/smsReadAt/dmRead）过滤 storage 与 contact-message 通知，contacts.js 事件补 `at`；④纪念日组件补 `input[type=date]` 快捷输入并与自制月历双向同步。改 `shared/materials.js`、`chat/{stickers}.js`、`home/{sms,moments,control,contacts,widgets}.js`、三端 CSS、`index.html`、`FILEMAP.md`；check-site 全绿，无头 Chrome 12 项断言全 PASS（含通知反向对照）、0 报错。
- 2026-12-16 emoji 大表情三端打通：TA 发 emoji 按 `reply.media.bigEmoji` 概率发大透明表情（默认 30%，设置→回复可改）；短信/私信表情面板补聊天同款「小气泡/大表情」切换（共用 prefs.emojiBig），两端渲染补不带气泡大表情，转发保留 big；改 `shared/reply.js`、`chat/core.js`、`home/{settings,sms,moments,relay}.js`、`css/home/{sms,moments}.css`；check-site 全绿，浏览器实测短信/私信发送与渲染、设置落盘。
- 2026-12-16 版本记录去掉其他站点名：拍一拍条目不再提「序字卡」，`notice.js` 与 `version.json` 同步；改 `home/notice.js`、`version.json`；check-site 全绿。
- 2026-12-16 存档便签补细节：稍后再说真延期 3 天（`yanio.backup.v1.snoozeUntil`）、导入备份也刷新时间、便签焦点与 Tab 焦点锁定、计数排除默认种子；改 `home/storage.js`、`css/home/data.css`、`AGENTS.md`；check-site 全绿。
- 2026-12-16 重做备份提醒为 yanio 自己的底部「存档便签」：装订线纸签+印章、列出本机现有内容、主按钮当场导出（不再是居中弹窗/跳转高亮）；改 `home/storage.js`、`css/home/data.css`；check-site 全绿。
- 2026-12-15 聊天设置「功能」页补直接更换联系人和我的头像（上传/恢复默认，与美化头像页同步）；头像昵称库默认改为共用池；改 `views/chat/index.html`、`chat/settings.js`、`shared/store.js`、`home/settings.js`、`AGENTS.md`；check-site 全绿。
- 2026-12-15 取消「本地存储满了」提示：写盘失败统一只记控制台、聊天溢出改存不再弹 toast、各操作失败提示去掉存储配额说法；改 `shared/{util,store}.js`、`chat/{core,settings,actions}.js`、`home/{browser,calls,camera,cards,moments,settings}.js`；check-site 全绿。
- 2026-12-15 修联系人撤回的图片/表情包点开不显示：撤回原文解析 mref（IndexedDB 图）并兼容 kind:pic、表情包小图样式；改 `chat/core.js`；check-site 全绿。
- 2026-12-15 去掉聊天输入栏「拍」字按钮，保留点联系人消息头像打开拍一拍面板；改 `views/chat/index.html`、`src/chat/poke.js`、`src/css/chat/poke.css`；check-site 全绿。
- 2026-12-15 重做我的锁屏 UI 对齐真实手机：状态栏（信号/Wi‑Fi/电量）、居中锁标+日期+系统字大时钟、玻璃名/一句话小组件、通知卡紧跟时钟、左右圆形快捷键+上滑提示+Home 条；桌面宽屏收成 390×844 圆角手机框，设计页实时预览同步；旧默认衬线 76px 一次性迁到系统字 80px（`uiV2`），壁纸改为 8 套渐变雾面。改 `home/{lockscreen,control}.js`、`css/home/lockscreen.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，浏览器实测 390×844 / 1280×720、通知/一句话/密码门/快捷方式与回桌面。

- 2026-12-15 发版 v0.1.16 / build 20261215l：汇总本批聊天存储兜底、锁屏完善、备份提醒、留言展开、表情面板发送后关闭与分组筛选等；改 `version.json`、`home/notice.js`、三入口；check-site 全绿。
- 2026-12-15 修本地存储写满时聊天记录刷新丢失：`yanio.chat.v1` 加 IndexedDB `yanio-chat` 透明兜底 + BroadcastChannel 跨 iframe 同步，聊天 / 手机等全部读写无需改 API；聊天页与桌面启动等兜底读回再铺；storage 同步不再把未加载分页的旧消息插回时间轴；同步修 `exportAll/importAll/wipeAll`；改 `shared/store.js`、`chat/{core,favorites,status,settings,pov}.js`、`phone/boot.js`、`home/{control,relay,social}.js`、`index.html`、`AGENTS.md`；check-site 全绿，无头 Chrome 模拟 QuotaExceeded 验证发送→IDB→刷新仍在、跨 iframe 同步正常，正常存储路径回归通过。
- 2026-12-15 补齐我的锁屏：修 `system.v1.lock.pass` 刷新即丢（持久化归一化漏字段）与锁定后点快捷键绕过密码；设计页加手机比例实时预览、壁纸压暗/模糊、等宽时钟与连续字号、左右快捷键可选（相机/相册/聊天/短信/无）、恢复默认；密码盘可返回，锁屏盖层捕获键盘不再穿透到底层；「立刻锁屏」解锁后真回桌面。改 `home/control.js`、`home/lockscreen.js`、`css/home/{lockscreen,night}.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，无头 Chrome 实测设置持久化/密码门/快捷键解锁/回桌面/390×844 无溢出。

- 2026-12-15 后台保活补连接锚点 + 清理死开关（v0.1.15 / build 20261215k）：切后台建立本地回环 WebRTC 连接、回前台关闭并失败退避重建，不连外网，配合 18kHz 音频保活；通知设置移除无触发方的「通话」开关并删掉提示里的来电；改 `home/control.js`、`version.json`、`home/notice.js`、三入口。check-site 全绿；本地实测 0 报错、通知页无通话开关、保活状态正常。

- 2026-12-15 补言字卡同款定期备份提醒：成功导出写 `yanio.backup.v1` 时间戳；进站 3 秒后有用户数据且超 7 天未备份（或从未备份）弹提醒（等开屏/公告/口令/面板让路），支持「稍后再说 / 去备份」，落地高亮导出钮；存储页显示最近一次备份；改 `home/storage.js`、`css/home/data.css`、`AGENTS.md`、`FILEMAP.md`；check-site 全绿，无头 Chrome 实测触发/去备份/导出后不再提醒、旧档与无数据不弹、夜间样式。
- 2026-12-15 桌面每日留言超两行看不清：保留框内上下滑，新增「展开全文」按钮/点留言开完整留言弹层（长文本弹层内可滑、可换一批），两行溢出才显示；改 home/widgets.js、css/home/{widgets,night,decor}.css；语法检查通过，浏览器实测展开/换批/关闭、短文本右对齐与夜间样式。
- 2026-12-15 表情面板三端新增「发送后关闭 / 发送后保持」切换（偏好存 `yanio.prefs.v1` 的 `stkAutoClose`，默认发送后关闭）；改 chat/stickers.js、home/{sms,moments}.js、css/chat/stickers.css、css/home/{sms,moments}.css；check-site 全绿，浏览器实测两端发送关闭与保持生效。

- 2026-12-15 撤回原文弹层补回心率：撤回时读取那条消息的心率并随原文落库，弹层里显示在原文下方，不再挂系统话右侧；改 chat/core.js、css/chat/messages.css；check-site 全绿。
- 2026-12-15 表情面板三端同步：短信 / 动态私信的表情面板补上标题行分组 chips（全部 + 各分组，超过 8 组走可搜索「选分组」弹层），与聊天表情面板一致；改 `home/{sms,moments}.js`、`css/home/{sms,moments}.css`；check-site 全绿，浏览器实测两端分组筛选通过。

- 2026-12-15 修动态私信联系人表情包过大：TA 回话字卡图（kind:image + src）改按 sticker 样式 110px 渲染，与用户自己发的表情包统一；改 `home/moments.js`；check-site 全绿。

- 2026-12-15 心率进查手机：新增 `shared/heart.js`、应用「健康」（今日曲线+互动峰值，同天稳定不写新键）、锁屏心率胶囊与半屏页；改 `chat/core.js`、`phone/ui.js`、`phone/data.js`、两入口、FILEMAP、AGENTS；check-site 绿，无头 Chrome 实测通过。

- 2026-12-15 手机后台通知再修（v0.1.14 / build 20261215j）：保活音频照言字卡改 18kHz 低幅正弦（安卓 0.02 / iOS 0.002）、后台音量 0.2 并每 5 秒补播、切后台 0.5s/1.8s 重试；权限授予后手机自动开保活（手动关过不改回）；首次点页面自动请求权限并兼容旧 Safari 回调；旧档 `notify.on` 迁默认开；系统通知唯一 tag + urgency；后台测试先立即发再切后台弹；通知缓存键按构建号清旧壳并升 0.1.14 让旧页面提示更新。改 `home/control.js`、`sw.js`、`home/notice.js`、`version.json`、三入口、`AGENTS.md`。check-site 全绿；本地实测手机 UA 权限回调 + 自动保活（keepState.audio=true）、payload/唯一 tag、迁移、SW 点击路由。

- 2026-12-15 复查拍一拍并补修：输入栏「拍」键按真实 pointerdown 会先收再开关不掉（面板外点击排除「拍」键与联系人头像）；TA 主动拍你也按卡片所在分组的绑定念法（`pickPokeCard`）；打开面板先退语音模式/失焦收起键盘并同步 aria-expanded，发送前先落盘模板；改 `chat/{poke,core}.js`；check-site 全绿，无头 Chrome 320×568 实测无横向溢出、空聊天拍后正常回话、分组绑定与「拍」键开合正常。

- 2026-12-15 表情面板：移除「表情包→常用」8 个内置无图 emoji，并入系统预设 emoji（补 🪿）；emoji 可切换小气泡 / 大透明表情并落库；分组 chips 移到标题行，超 8 组走可搜索「选分组」弹层；去掉 TA 无表情包时的内置大 emoji 兜底；改 chat/{stickers,core}.js、css/chat/{stickers,messages,night}.css、shared/materials.js；check-site 全绿，浏览器实测通过。

- 2026-12-15 拍一拍补两项：发送效果支持按分组单独绑定念法（`reply.v1` 的 `poke.fmtByGroup`，面板可固定/恢复跟随默认，消息按发送时格式落库）；输入栏新增「拍」键，空聊天/没有联系人消息头像时也能打开面板，发出后收起空状态；改 `chat/{poke,core}.js`、`css/chat/poke.css`、`views/chat/index.html`、`shared/reply.js`；check-site 全绿，无头 Chrome 验证空聊天拍一拍与 A/B 分组绑定独立生效。

- 2026-12-15 彻底删除「截字」功能：删 shared/materials.js 的 snipText 与相关注释，同步 FILEMAP 说明；改 shared/{materials,reply}.js、FILEMAP.md；check-site 全绿。
- 2026-12-15 修手机端后台通知不弹：`requestNotify` 兼容旧 Safari 回调式权限；旧档 `notify.on:false` 一次性迁成默认开（`migrated` 记忆手动关闭）；首次点页面自动请求权限（`asked`）；手机通知权限到位时自动开一次后台保活（`keepAuto`，用户手关后不再改）；每条系统通知用唯一 tag 不再被同 tag 顶掉；后台保活/权限/iPhone 标签页提示进设置页与通知弹窗状态；后台测试改为立即发一条 + 切后台再弹一条。改 `home/control.js`、`AGENTS.md`；check-site 全绿；实测回调式权限、自动保活、推送 payload/唯一 tag、老档迁移与手动关闭记忆。
- 2026-12-15 撤回消息去掉未设计的「截字」按钮，心率不再跟到系统提示右侧；改 chat/core.js、css/chat/{messages,night}.css、home/settings.js；check-site 全绿。
- 2026-12-15 修安卓 Chrome 点 yanio 打不开控制中心：touchstart 即开并吞掉同次合成 click，长按不误入装修；改 home/control.js；check-site 全绿，无头 Chrome 触屏/长按/鼠标验证通过。
- 2026-12-15 拍一拍面板再修三处：模板输入时不整块重画（敲完直接点拍/卡片不再丢点击，收起时补存）、素材库异步就绪后未手动切书自动落到自行添加、停在未分组时新卡保持不分组；改 `chat/poke.js`；check-site 全绿，无头 Chrome 实测模板输入后直接点拍成功。

- 2026-12-15 装修补全：小组件每卡独立整卡透明（含背景图透壁纸，兼容旧 card.op）、预览随桌面内容实时刷新、面板/色板夜间深色；改 `home/decor.js`、`css/home/{decor,night}.css`；check-site 绿，本地实测通过。
- 2026-12-15 拍一拍面板补字卡库来源页签与分组：顶部「系统预设字卡 / 自行添加字卡」两本，书内按拍一拍分组 chips 筛选；有自建卡默认落在自行添加，现写存入当前自建分组；改 `chat/poke.js`、`css/chat/poke.css`；check-site 全绿，无头 Chrome 验证一轮切书、分组筛选与存入分组。

- 2026-12-15 控制中心「桌面美化」图标由斜画笔改为四角星芒 + 两枚小星（同 stroke 1.75 线稿风格）；改 `home/control.js`；check-site 全绿，无头 Chrome 预览确认。
- 2026-12-15 修拍一拍面板看不到字卡库已导入拍一拍：面板加「全部」默认视图并把导入/自建卡排在预设前（不同组同文案不再被去重吞掉），素材库从 IndexedDB 异步读完 / 字卡库更新时自动重画面板；改 `chat/poke.js`；check-site 全绿，无头 Chrome 验证大字卡库落 IDB 后刷新、导入拍一拍在全部/分组视图都显示。

- 2026-12-15 修七处：聊天栏迁移一次性标记、昵称输入不污染库、H.contact 补聊天场景、预设主字卡不误关自建卡、设置改动态名同步旧动态、保存失败回滚提示、装修滑杆补标签。改 chat/settings、home 多文件、shared/store；check-site 绿。

- 2026-12-15 拍一拍按序字卡重做：动作句预设、分组+原文/预览两列面板、只是拍一拍、现写存入/拍、发送效果四档，`kind:'poke'` 落库刷新仍在，TA 拍我也走同一套念法；改 `chat/{poke,core}.js`、`css/chat/poke.css`、`shared/{reply,materials}.js`、`home/{control,relay,favorites}.js`；check-site 全绿，无头 Chrome 验证预览/四档/模板/存入/导入序字卡/TA 回拍/刷新持久化。

- 2026-12-15 修存储满误报：旧头像库 / 聊天壁纸启动自动迁 IndexedDB 并只留 mref、身份库读写兼容引用不再重复存头像、媒体库各视图自动启动；改 `shared/store.js`、`home/settings.js`、`chat/settings.js`；check-site 全绿，浏览器验证迁移 / 换头像 / 瘦身保留引用。
- 2026-12-15 桌面留言卡固定两行高，超出显示省略号并可框内上下滑动看全文（滑到底收起省略号，定时刷新保留阅读位置）；同步屏蔽留言区下拉控制中心/长按装修；改 home/{widgets,control,decor}.js、css/home/{widgets,decor}.css；check-site 全绿。
- 2026-12-15 桌面装修：长按/右键仅进入装修模式；小组件加真实卡片预览，点桌面小组件直接调透明度，滑杆加大加 −/＋ 步进；改 `home/decor.js`、`css/home/{decor,night}.css`；check-site 全绿，本地实测通过。
- 2026-12-15 补齐漏改的文本输入（私信输入框 `#x-dm-input`、动态资料编辑、天气城市、手机短信输入、控制中心语音配置/键盘测试）统一 `type=search`，口令/Key/锁屏密码盒改 search + `data-mask`（`-webkit-text-security:disc`）保持遮挡，全站不再出现键盘上方自动填充白条；改 `home/moments.js`、`home/widgets.js`、`home/control.js`、`home/lockscreen.js`、`phone/apps/sms.js`、`index.html`、`css/home/shell.css`；check-site 全绿。
- 2026-12-15 修聊天/短信/私信切页打断「正在输入」状态与动画：输入状态按会话保存、切回恢复气泡并按已等待时间接续三点动画相位；改 `home/sms.js`、`home/moments.js`、`chat/core.js`；check-site 全绿。
- 2026-12-15 聊天设置「输入栏不透明度」默认改为 0%（旧默认组合 0/100、100/0 均迁到顶栏 0/输入栏 0）；改 `chat/settings.js`、`views/chat/index.html`、`css/chat/composer.css`；check-site 全绿。
- 2026-12-15 聊天设置「气泡 CSS」从「字体与高级」移回「气泡」分组（含说明），改 `views/chat/index.html`；check-site 全绿。
- 2026-12-15 修手机端点顶部「yanio」打不开控制中心：触屏 pointerup 提前 open 后，浏览器补发的 click 落到遮罩/完成键把面板关掉；改为点按走 click，旧 WebView 无 click 时 320ms 延迟兜底。改 `home/control.js`；check-site 全绿，无头 Chrome 触屏点按/鼠标点击/无 click 兜底均打开 12 格面板。
- 2026-12-15 修字卡库四类缺陷：全屏批量添加加 `committing` 防连点重复写入；批量链接导入攒批一次保存并检查配额；JSON 导入心情卡去重把 emoji 计入键，不再误丢同文案不同表情；跨线修 `chat/core.js`（因主字卡整组关闭后仍走内置池兜底回复，违反开关语义）：关闭的预设池不再兜底、无可用字卡时跳过回复并收掉输入中状态。改 `home/cards.js`、`shared/materials.js`、`chat/core.js`；check-site 全绿，无头 Chrome 实测连点只加 2 张、链接去重提示、心情 2 条保留 1 条去重、关闭全部预设后 0 回复且重开恢复。
- 2026-12-15 修通讯录头像：通讯录我的名片/联系人详情头像可点击换图，设置头像圆图也可点上传；补 cover 裁切与失败提示。改 home/{calls,settings}.js、css/home/{calls,settings}.css；check-site 全绿，无头 Chrome 实测两端上传生效。
- 2026-12-15 聊天设置「顶栏 / 输入栏」默认改为顶栏不透明度 0%、顶栏按钮遮罩开、输入栏不透明度 100%（旧档 100/0 一次性迁移）；改 chat/settings.js、views/chat/index.html、css/chat/{topbar,composer}.css；check-site 全绿。
- 2026-12-15 字卡库系统预设聊天只保留七个标准分类，底层 reply.* 回复预设统一归到「主字卡」展示（重复文案合并、单卡/整组开关仍按原分类路径生效，聊天关键词匹配不变）；改 `home/cards.js`；check-site 全绿，无头 Chrome 实测 7 个分类、137 张主字卡、开关与搜索正常。
- 2026-12-15 设置形象拆三套身份库（聊天/通讯录短信/动态私信），各自昵称头像与昵称库/头像库，加独立库/共用池切换，通讯录昵称独立入库。改 shared/store、home 设置/联系人/通话/短信/动态/社交/小组件、chat/settings、settings.css、文档；check-site 全绿，无头 Chrome 验证隔离/共用/改名通过。
- 2026-12-15 字卡库去重与批量添加提示：全屏批量 / JSON 导入 / 链接导入结果统一告诉「已添加 N 张」和「自动去重跳过 M 张重复」；导入预览标出文件内去重数；批量添加后收起键盘、toast 避让软键盘；shared/materials.js 的 parseCardsJson 仅增加 dups 计数供预览使用。改 `home/cards.js`、`shared/materials.js`、`css/home/toast.css`；check-site 全绿，无头 Chrome 实测提示文案/计数/键盘失焦正常。

- 2026-12-15 修通知与屏幕诊断三处：桌面横幅改挂 body + fixed 定位（对齐 .home，z330 压过 view-frame 300；人在查手机视图里也能看到，短信/动态横幅点击先退出视图）；后台系统通知 payload 带 route/dmId，SW 点击按来源进聊天/短信/动态/私信并支持 `#notify=` 深链；屏幕诊断 kbTrack 按视口宽度变化重置，转屏后不再把 844-390 误报成键盘高度；横向溢出汇总与元素列表对齐。改 `home/control.js`、`sw.js`、`index.html`、`css/home/control.css`。check-site 全绿；本地实测手机视图横幅可见可点、`#notify=sms` 深链、转屏键盘读数正常、SW 点击路由 6 项通过。

- 2026-12-15 公告「本次更新」取消只显示前 3 条的限制，全部条目展开显示；公告与日志不含任何报修人姓名。改 `home/notice.js`；check-site 全绿。

- 2026-12-15 修弱网打开与通话录音（0.1.12 / build 20261215g）：SW 有缓存先秒开并后台更新、超时放宽 15/25s、升级清旧版缓存；弱网不预热 iframe / 不回填、非关键资源失败不挡开屏；通话录音及时释放麦克风、短录音强制进 IDB、新通话重置权限。改 `sw.js`、`index.html`、`home/calls.js`、`home/notice.js`、`version.json`、三入口；check-site 全绿，SW 行为 12 项断言通过。
- 2026-12-15 排查并修同类图片上传问题（build 20261215g 刷缓存）：img-source 文件管理选图补 MIME、放行前临时解除隐藏；动态资料头像/背景、相册、相机贴纸、短信等低体积上限放宽到 25MB；全部取图/音频/备份 input 改离屏隐藏；聊天/动态等空 MIME 图片可识别。改 shared/img-source.js、home/{moments,album,camera,lockscreen,decor,settings,widgets,control,storage,cards}.js、chat/{core,settings}.js、phone/apps/sms.js、chat 入口 HTML、三入口/version/notice 构建号；check-site 全绿，实测 5.5MB 相册/动态背景可上传、空 MIME 图片补成 image/png。
- 2026-12-15 修动态发帖无法加图/发帖：选图前大小从 4.5MB 放宽到 25MB（会自动压到 900px）；取图 input 由 `hidden` 改离屏定位并改用 `<label for>` 触发，兼容手机浏览器/WebView；图片解码失败给提示并中止。改 `home/moments.js`、`css/home/moments.css`；check-site 全绿，Chrome 实测 5.2MB 图可选、预览、发帖成功，触屏来源菜单仍正常。
- 2026-12-15 通话按住说话改真实麦克风录音并播放原声，点按发送保留模拟声（升 0.1.11 / build 20261215f）：改 `home/calls.js`、`phone/apps/calls.js`、`shared/util.js`、`home/notice.js`、`version.json`、三入口；check-site 全绿，无头 Chrome 假麦克风验证按住出 audio、播放走原声、点按仍模拟、挂断记录可回放。

- 2026-12-15 多机型修复并升 0.1.10（build 20261215e）：弱网缺失文件给重试、iframe 就绪校验；聊天气泡预览紧凑布局、emoji 字号、关闭颜文字兜底；大素材/手机截图迁 IDB 与保存失败提示；字卡 JSON 分类归位与 toast 换行；动态发帖加图；锁屏自定义壁纸；相机滤镜即时预览；通话收起小条；浏览器常驻关闭；PWA/键盘可视区与保活通知增强。改 shared/{store,materials,mobile,util,reply,moments-config,status-config}、home/{core,settings,control,cards,lockscreen,moments,browser,calls,camera,social,relay,notice}、chat/{core,settings}、css 多份、三入口。check-site 全绿，无头 Chrome 39 项断言通过。

- 2026-12-15 公告「本次更新」只写当前版真实改动并加「看全部版本记录」；历史面板按天分组报版数/处数，最新一天展开、可展开单天多版与全部；补齐 0.1.0–0.1.9 逐版记录（0.1.9 / build 20261215d）。改 `home/notice.js`、`css/home/notice.css`、`version.json`；check-site 绿，无头 Chrome 390×844 27 项断言全过。
- 2026-12-15 修「由 TA 发送」的代发消息被标成未读：回执选择器写成 `[data-viaPhone]`，dataset 实际属性是 `data-via-phone`，排除条件失效；改 `chat/core.js` 选择器。check-site 绿，`node --check` 通过。
- 2026-12-15 修聊天点输入栏后最新消息留在输入栏/键盘后面：安卓 resizes-content 键盘缩布局视口时 --kb 恒 0，贴底逻辑等不到；改 `shared/mobile.js` 在可视高度变矮时把贴底滚动区补回底部（上翻不硬拽），三入口与 version.json 构建同步 20261215d；check-site 绿，无头 Chrome 独立聊天页与 iframe 844→430 实测距底≈0、末条消息在输入栏上方。
- 2026-12-15 修线上拉取更新停在旧版且无进度框：上一版漏提交 `notice.js`/`notice.css`；版本升 0.1.8、构建 20261215c，SW 缓存升 v2 且导航回源绕过 HTTP 缓存。改 `home/notice.js`、`css/home/notice.css`、`sw.js`、`version.json`、三入口；check-site 绿，Chrome 进度框 7 项过。
- 2026-12-15 字卡库「自行添加字卡 → 聊天」只保留主字卡/颜文字/emoji/表情包/图片/拍一拍/语音七个分类（系统预设页签不变），分类顺序同步；改 `home/cards.js`、`shared/materials.js`、version.json 与三入口（build 20261215b）；check-site 全绿，无头 Chrome 验证两页签分类与下拉。

- 2026-12-15 拉取更新加进度框：拉新版入口并按清单逐件下载，顶部显示「正在更新 vX」与「已到 N/M 件 %」，失败可再试，拉齐自动带构建重开。改 `home/notice.js`、`css/home/notice.css`、`version.json`、三入口（build 20261215b）；check-site 绿，Chrome 实测 7 项过。
- 2026-12-15 字卡库分组多时改为检索式：自行添加分类的分组超过 8 组时，分组条只留「全部 + 当前组 + 选分组 · N + 管理」，点「选分组」弹可搜索的纸卡列表（按组名即时过滤，点行切组并收起）；小组照旧铺开。改 `home/cards.js`、`css/home/cards.css`；check-site 全绿，390×844 实测 14 组时条子只两枚、搜「10」命中「测试分组10」并切到该组 1 张。
- 2026-12-15 修字卡库导 JSON 仍报空间不足：素材库超过 localStorage 配额改落 IndexedDB `yanio-materials`，小库照旧走原键，启动自动迁移旧大库与图片兜底键；备份导出/导入同步兼容。改 `shared/{store,materials}.js`、`home/{cards,widgets,storage}.js`、三入口、version.json，build 20261215a；check-site 全绿，无头 Chrome 16 项全过（localStorage 写满导入、刷新、备份恢复、旧库迁移、图片 mref）。

- 2026-12-14 桌面补未读角标（聊天/动态/短信图标右上角数字，参考 mochi 纸白胶囊；动态含通知+私信+联系人新动态）；动态/短信/私信横幅可点进对应页，发圈文案带预览；修「私信读过一次后新消息不再算未读」。改 `home/{badges,moments,social,control,notice}.js`、`css/home/{shell,dock}.css`、`index.html`、`FILEMAP.md`，build 20261214x；check-site 全绿，Chrome 实测三类角标出现/打开清零与横幅跳转，0 报错。

- 2026-12-14 通知弹窗拆成前台横幅 / 后台系统通知（均默认开启；后台走 `sw.js` 的 `reg.showNotification`，点通知回聊天并支持 `#chat` 深链）；信息诊断新增屏幕诊断（屏幕/视口/安全区/横向溢出/键盘让位）与全屏屏幕测试图；清掉字卡库 / 气泡 CSS 提示里的其它站名。改 `home/control.js`、`sw.js`、`index.html`、`css/home/control.css`、`home/cards.js`、`views/chat/index.html`、`FILEMAP.md`。本机默认也注册 SW 但不带 `local=1`（离线缓存仍只在 `?sw=1` 时开）；check-site 全绿；本地实测 SW 就绪、后台通知调用、点击回聊天、390×844 无溢出、夜间档正常。

- 2026-12-14 修「手机走流量时 GitHub 连不上、旧版也进不去」：`sw.js` 补离线壳层（首页先网络 4 秒、超时/断网回落上次能用的文档；同源静态资源缓存优先；页面 load 后把首屏资源回填缓存；因 ?v= 带构建号，不会新旧混用），`index.html` 一进站就注册 SW、开屏层不再等 window load（文档解析完 + `window.Home` 在就放人）、2G/3G/省流量/断网不再自动整站重载，`control.js` 注册口径同步（本机 localhost 默认不注册，`?sw=1` 才开）。改 `sw.js`、`index.html`、`src/home/control.js`、`FILEMAP.md`。check-site 全绿；无头 Chrome + CDP 断网 12 项全过：首次进站缓存 61 件、断网刷新仍进站且开屏放人、时钟正常、0 报错、带 `?v=&fresh=` 也回落、断网能打开聊天；不带 `?sw=1` 时本机不注册。

- 2026-12-14 字卡库：开关改 44×40 真实命中区（内层药丸不变），解决关掉分类/组/单卡后开启难按；聊天页签并入 reply.* 系统预设，代码里兜底字卡（回复短句/emoji/颜文字/表情包/拍一拍/动态/草稿/搜索）全部写入 shared/materials 预设，表情/拍一拍面板共用同一池；改 `home/{cards,sms,moments}.js`、`chat/{poke,stickers}.js`、`shared/materials.js`、`css/home/cards.css`。check-site 全绿；390/1440 验证开关关开、整组联动与无横向溢出。

- 2026-12-14 动态时间线分页：首屏 30 条 +「显示更多」（首页/搜索/书签/我/联系人主页各自记进度，换页换标签回 30）；回复、看图、表情面板不再把滚动位置弹回顶部。600 条实测：打开 663→57ms、社交刷新 803→42ms、回复面板 820→48ms、DOM 6.5 万→3.3 千节点。另修「已保存」把定时轮换 / 错误诊断写盘误报（quiet 标志带进 60ms 防抖闭包），字卡缩略图与动态媒体补 lazy。改 `home/{moments,control,settings}.js`、`css/home/moments.css`、`shared/util.js`。构建号随并行会话统一到 20261214t；check-site 全绿；无头 Chrome 分页/滚动保留/静音 3 组断言全过，0 报错。

- 2026-12-14 MiniMax 语音补可调按钮：音质「高清/省流」（高清 44.1kHz/256k+HD 模型链，省流 32kHz/128k+turbo）、音高 −12~+12 半音步进（点数字归零）、情绪方式 自动/中性/开心/难过（仅 2.8 模型生效）。`voice.pitch/emo/q` 写入 `yanio.system.v1` 并登记 AGENTS 数据键；旧存档 `model` 字段保留但不再参与，免得被当年默认的 speech-02-turbo 钉死。改 `home/control.js`、`AGENTS.md`，build 20261214s。check-site 全绿；无头 Chrome：旧 model 也被忽略、默认 hd/44100/256000/pitch0 无 emotion，点省流后发 2.8-turbo/32000/128000、音高 +2 与 neutral 进请求体、归零生效，0 报错。

- 2026-12-14 MiniMax 更贴 voice_id：自动模型改高清优先（2.8-hd→2.6-hd→02-hd…，账号没有 HD 再回落 turbo），音频升 44.1kHz/256k，情绪默认关；「04 高级」补模型输入。改 `home/control.js`，build 20261214r。check-site 全绿；无头 Chrome 拦截请求体：默认发 speech-2.8-hd / 44100 / 256000 且无 emotion、HD 报错能回落 2.8-turbo、情绪开关生效、新输入框可见，0 报错。

- 2026-12-14 相册新增批量管理：顶栏「批量管理」进入勾选，支持全选/取消全选、批量移到分类（含未分类）、批量删除（同步清理 IndexedDB 大图，带确认与张数提示）；工具条吸顶、空相册不显示入口、勾选圈亮图可见、移动选择框不误标。切换分类/分类管理/链接导入自动清空选择。改 `home/album.js`、`css/home/{album,night}.css`。check-site 全绿；无头 Chrome 全流程通过（勾选/全选/移动/删除/退出/进入大图/持久化/吸顶/390×844 无横向溢出），控制台 0 报错。

- 2026-12-14 MiniMax 语音去掉预设音色/模型按钮（只填 Key 就能用：voice_id 留空走官方默认 female-shaonv，模型留空按 MM_TRY 轮），GroupId/接口地址收进「04 高级」；朗读入口不再要求填 voice_id。改 `home/control.js`、`chat/actions.js`。另新增全站「已保存」轻提示：挂 `Storage.prototype.setItem` 只认 8 个设置键（system/reply/style/social.cfg/relay/decor/prefs/status.cfg），且只有 2.5s 内真有人操作过才响，定时任务写盘不冒泡；桌面回落 `#toast`，聊天/手机走 `#toast-root`。改 `shared/util.js`。build 20261214q；check-site 全绿；无头 Chrome：MiniMax 页预设词 0、点开关出「已保存」、静置 3.2s 写盘不弹（反向对照）、连改 5 次只 1 枚、聊天视图同样出提示，控制台 0 报错。

- 2026-12-14 触屏取图补「文件管理」通道（对齐言字卡 img-source）：新增 `src/shared/img-source.js`（三入口均引，放 mobile.js 后），触屏拦下所有 `accept=image/*` 文件框（含 label 包着的）弹来源菜单「系统相册 / 文件管理 / 取消」；系统相册放行原 input，文件管理起不写 `accept` 的 input 并保留原 `multiple`，选完只留图片用 DataTransfer 写回原 input 派发 change。改 `shared/img-source.js`、三入口、`home/cards.js` 提示文案、FILEMAP，build 20261214p；check-site 全绿；CDP 触屏 390×844 26 项全过（反向对照：桌面端不弹菜单直接开 accept=image/* 的 input；字卡库从文件管理选 2 张一次入库；相册单选入口不带 multiple；聊天/查手机同接管），明暗档截图目检。

- 2026-12-14 修「言字卡 JSON 6287 张显示已导入却 0 张、刷新清空」：小图字卡 dataURL 内联进 localStorage 顶满配额→整次 setItem 失败且提示被吞；导入图片一律强制进 IndexedDB（media.put force），addTextBatch 返回 saved 并在失败时回滚/明说「没有保存」，toast 支持时长。改 shared/{store,materials}.js、home/{cards,toast}.js，build 20261214o；check-site 全绿，无头 Chrome 6287 张（5000 主字卡+1287 小图表情包）导入→5000/1287→刷新仍在（反向对照旧写法 saved:false/0 张），配额写满时弹真实失败提示。

- 2026-12-14 后台保活补 MediaSession：自定义保活音频播放时声明 yanio 标题/图标并接管系统播放/暂停，停了就清空，免得通知栏媒体条串成别的站名。改 src/home/control.js；check-site 全绿。

- 2026-12-14 聊天顶栏三颗按钮下方的「虚化」：① 按钮落影 0 8 22px 大雾→改成日期胶囊同档的 0 2 10px -8px + 发丝墨边；中间联系人胶囊落影跟「顶栏按钮遮罩」开关联动（关掉三颗都不再有落影，纸底保留不许透字）；② 素白无壁纸时栏底色不再用 246 纸色，改 `--cs-head-flat`（#fdfdfd，跟 .sky 顶部同白），去掉栏下沿那条横向灰边。改 `css/chat/{topbar,night}.css`、`chat/settings.js`；check-site 全绿，无头 Chrome 390×844 明/暗/遮罩开关三态截图核对。

- 2026-12-14 清掉设置「动态」页里用户可见的「言字卡」字样（恢复言字卡默认值等 5 处）：改成中性的「恢复默认值 / 恢复默认」，主项目与 yanio内测部署同步；check-site 全绿。

- 2026-12-14 修「在 TA 手机里用梦角视角聊天，桌面却弹 TA 发来消息」：`viaPhone` 代发消息（from:ta）也会进聊天 storage 通知；聊天通知过滤 `!m.viaPhone`，自己按的不算新消息。改 `home/control.js`；check-site 全绿，无头 Chrome 2 项通过（viaPhone 不弹、TA 正常发来仍弹），修前同脚本可复现误弹。

- 2026-12-14 修「iOS 难打开 / 弱网一直转圈」：开屏层放人条件从「等聊天+手机两个 iframe 69 个文件」改成「顶层 load + window.Home 可用」，内部视图改 load 后 700ms 后台预热；口令过关不再 `hold` 重新挡屏；口令门 localStorage 读不到回落 sessionStorage；开机自动拉新版推迟到 load+2.5s 且 URL 带 `fresh=` 就不再查（断环，iOS 私密模式 sessionStorage 抛错也挡不住）。改 `index.html`、`src/home/notice.js`，build 20261214m→n（并行会话已接手 n）。check-site 全绿；Chrome/iPhone13 视口 A/B：新版放人比内部视图下完早 481ms、旧版晚 529ms；旧版口令后重新挡屏 5 次采样、新版 0；聊天/查手机/口令门/防环 12 项断言全过。

- 2026-12-14 修「短信/私信时有时无通知弹窗」：控制中心的通知只监听了 `yanio.chat.v1` 的 storage 事件（聊天在 iframe 写、顶层收得到），短信/私信写在当前文档不触发 storage，所以从来不会弹；聊天页正在看时按设计不弹，看起来就像随机。现在 `yanio:contact-message` 也走同一套横幅+系统通知（短信页/该私信会话内不弹、免打扰不弹、监视转发副本 `fwd:true` 不弹）。改 `home/{control,moments,relay}.js`；check-site 全绿，无头 Chrome 7 项通过，旧版副本反向对照 2 项必红（短信/私信无横幅）。

- 2026-12-14 开屏公告新增「01 本次更新」栏（纸白更新卡：版号 + 日期 + 条目列表，写法参考序字卡开屏），其余 6 栏顺延为 02–07；「版号与更新」里的远程 notes 只在真发现新版时才列出，平时收起不重复；顺手把 notice.js 的 APP 版号从落队的 0.1.4/20261214c 同步到 0.1.6；升版 0.1.6 / build 20261214n（version.json、三入口 ?v= 与 meta 全改）。改 `home/notice.js`、`css/home/notice.css`、`version.json`、三入口；check-site 全绿，Playwright 9 项全过（含 v0.1.6、5 条、状态「已是最新版本」、pill 不变「新版」），截图目检排版正常。

- 2026-12-14 动态私信从短信里拆出来：新增独立 `dm-<id>` 线程（`ch:'dm'`），私信列表/收发/已读/截图只读这一条；旧 `sms-<id>` 原样留作短信（历史消息无法按渠道回溯，仍显示在短信里）；主动消息与聊天转发改落「最近说过话」的那条线。改 `home/{contacts,moments,sms,relay,storage}.js`、`phone/apps/{shared,sms}.js`、`css/home/moments.css`；check-site 全绿，无头 Chrome 9 项隔离全过，旧实现反向对照可复现「私信线程被按昵称收编成短信」。

- 2026-12-14 通话记录不再凭空出现：TA 手机停掉每天 7 条随机通话与每日随机补录，旧数据一次性清空并清掉相关通知；桌面「最近通话」新增编辑 / 删除 / 清空，未接通就挂断的取消通话不再记账，Esc 可关记录详情。改 `phone/data.js`、`home/{calls,back}.js`、`css/home/calls.css`；check-site 全绿，Playwright 冒烟 10 项全过（含「取消通话不留记录」反向对照）。

- 2026-12-14 默认昵称「我」统一为「用户」：旧版在 5 处种子与手机数据迁移里把 me 写死成「序」，各设备存档新旧不一，于是有的显示「用户」有的显示「序」。改法：种子全改「用户」；`store.chat()`/`saveChat` 唯一入口把空值·我·序归位成「用户」（此后任何保存都会顺手落盘）；聊天/短信/设置/通讯录/动态/收藏/统计/小组件/TA 手机等读昵称处同判，残留「序」按默认值处理。改 `shared/store.js`、`phone/chat-data.js`、`chat/{core,settings,pov}.js`、`home/{settings,contacts,favorites,data,widgets,moments,social,browser,camera}.js`、`phone/data.js`、`phone/apps/shared.js`；check-site 全绿。

- 2026-12-14 修「形象页开关要开好几次 + 头像传不上（说太大/空间不够）」：根因是头像以 base64 存进 `yanio.chat.style.v1`，聊天页还按 320px PNG 存（照片单张 200KB+），12 张就能把配额顶满；之后所有写 style 的 `writeJSON` 静默失败——开关写不进去又被 `syncIdentity` 读回旧值（看着像没点），上传也落到「处理后还是太大/本地空间不够」。改法：①头像一律有损小图（160px webp、退 jpeg，单张 ≤24KB 字符）；②开机把库里遗留大图自动重压（12 张 2.54MB→129KB，一张不丢）；③写失败不再装没事，提示「存储满了，已开始压缩，稍等再点」；④聊天页只回写本页真改过的头像（后台 iframe 不再拿旧值覆盖）；⑤触屏给 `.rp-switch` 补 10px 透明命中区。改 `home/settings.js`、`chat/settings.js`、`css/home/settings.css`、`version.json`(0.1.5)、三入口 `?v=`。check-site 全绿；CDP 对照：修前强制写失败零提示直接回弹、单张照片头像 84KB；修后同图 13KB、库 2.54MB→129KB 12 张全留、失败有提示。

- 2026-12-14 情侣头像卡补背景图＋图片浓度：装修→小组件→卡片背景新增「情侣头像卡」与「背景图不透明度」滑杆（`card.post`/`card.postOp`，图与白纱互补叠加，夜间换黑纱），长按卡片本体直接弹上传/清除，头像弹层加「卡片背景」入口。改 `home/{decor,widgets}.js`、`css/home/{decor,night}.css`；check-site 全绿，CDP 实测 100/30/0 与夜间层叠值、清除回落、长按菜单、刷新保留。构建号沿用并行会话的 20261214k（其在改 index.html / version.json）。

- 2026-12-14 聊天字体上传：15MB 硬线改 32MB（整套中文字库 16~30MB 是常态，之前挡的多是正常字体，提示还只报「太大」）；大字体不再把整串 base64 拼进 `@font-face`，超 200 万字符转 `blob:` 地址，样式表从 36MB 降到 298 字符。改 `src/chat/settings.js`；check-site 全绿。CDP 实测 25.9MB：上传 0.8s、刷新 0.77s 仍生效、移除后样式表清空；1MB 仍走内联；33MB 被新线挡下且不动旧字体。

- 2026-12-14 统一 emoji 字号：输入框发的走 `makeMine`（无引用时直接 `textContent=`），从不判纯表情，只有表情面板 / 联系人那种 `kind:'emoji'` 才是 27px。新增 `isEmojiOnly()`（只认 Extended_Pictographic，数字字母不放行），`makeMine` 与 `textInner` 同判；实测 😊 / 🌙🌙🌙 / 👍🏻 / 🥺 / 😭😭 全部 27px，「好的😊」「12345」仍 15px。改 `src/chat/core.js`，build j。

- 2026-12-14 修表情包被裁成方图：sticker 的 img 原先 `max-width:100%` 与父宽互相依赖，部分内核会解成方框+cover；上限直接写死 150、圆角交给图片自己、解码后写 aspect-ratio，旧记录识别补 mref 名比对。改 chat/core.js、css/chat/messages.css，build h；check-site 全绿，390 宽四种比例实测全等比，反向对照（方框+cover）能复现裁切。

- 2026-12-14 修顶栏「正在输入」时状态整行消失：根因是 messages.css 无作用域 `.typing{display:none}` 打中 #status，setStatus 也重写 innerHTML 删掉心情。气泡规则收窄到 `.chat .typing`；顶栏输入期间完全保持原样（文字/颜色/心情都不动），st-typing 只作标记；补上昵称回复中途关闭时漏的 setStatus。check-site 新增 typing 作用域哨兵（反向对照必红），CDP 采样 idle 75×13、typing 全程不变、结束后仍原状态。改 chat/{core,status}.js、css/chat/{messages,night,topbar,settings}.css，build 20261214i。

- 2026-12-14 顶栏：联系人改实心胶囊（滚消息不透字，用户确认保留），左右 pill 遮罩做成美化开关「顶栏按钮遮罩」（默认开=原样，关掉则记录从按钮底下透出）；顶栏头像保持白底，改由下方柔影+贴脸薄影立起方形（灰底方案被否），夜间完全还原白玻璃。改 chat/settings.js、chat/index.html、css/chat/{topbar,night,pov}.css、三入口 ?v= 与 version.json（20261214e）；check-site 全绿，390/320/夜间/pov 目检。

- 2026-12-14 聊天日期胶囊改白玻璃：灰底在素白纸面是一块灰膏药（真机还被 mobile.css 压到 40% 深灰）→ 白底 82% + 发丝墨边 + 极轻落影，与系统话胶囊同族；夜间摘内高光、系统话胶囊不再白底白字；壁纸档与设置预览同步。改 css/chat/{messages,settings,night,mobile}.css、三入口 ?v= 与 version.json（build 20261214d）；check-site 全绿，无头 Chrome 目检浅色/夜间/细线三态。

- 2026-12-14 防回退：`?v=` 统一改「构建号」（= version.json build），index.html 加 `<meta name=yanio-build>`，开机 no-store 取 version.json，构建对不上就自动 `?v=新&fresh=` 重载一次（sessionStorage 记同构建一次 + 60s 冷却防环）；check-site 新增构建号一致校验（meta 与全部 `?v=` 必须等于 build）。改 index.html、views/{chat,phone}/index.html、tools/check-site.py、AGENTS 规则 9；check-site 全绿，CDP 双向：伪造旧文档自动跳 1 次、二次刷新不跳、最新文档不跳。

- 2026-12-14 修「刷新后桌面半死/像回退」：core.js 没到→window.Home 缺→clock/widgets/notice 等连环 TypeError，只剩静态壳（时钟 --:--、留言与组件空、版号停在 HTML 写死的旧值）。开屏层补 script/link error 捕获与 appOK 门禁：Home 不在就不放人，给 `?fresh=` 重试；另加独立看门狗兜住开屏层已被移除的情况；hn-ver 置空（单一真相＝notice APP.version）；三入口 ?v= 统一 20261214kg（含 14 个改了文件没 bump 的旧洞）。改 index.html、views/{chat,phone}/index.html；check-site 全绿，CDP 双向对照：正常 v0.1.4 齐全 / 阻断 core.js 停在开屏层并可点重试。

- 2026-12-14 弱网强制拉最新版：公告「版号与更新」加「强制拉取」+说明行；version.json 取版号加 AbortController 超时与重试（手动 4.5s×1 / 自动 6s×2），失败引导强拉；强制拉取 4s 内必跳 `?v=构建&fresh=时间戳` 绕缓存，回来 toast「已更新·当前构建」。改 home/notice.js、notice.css、index.html（notice ?v=…kd）、version.json v0.1.4；check-site 全绿，CDP 实测正常/500 两路跳转与按钮排版。

- 2026-12-14 聊天心率去掉两侧「·」点：attachHr 只插心率节点、不再插 .sep（组内只显心率时不再剩两个孤点）。改 chat/core.js；check-site 全绿。
- 2026-12-14 公告口径微调：「本网站不是小手机，是随机机制的二次梦女网站字卡传讯」改为「本网站不是小手机，二次玄梦梦女网站字卡传讯」。改 home/notice.js、README.md；check-site 全绿。
- 2026-12-14 字卡库导入 JSON 提速：去重改 Set（每 path 建一次，不再逐条 .some 全量扫）、状态字卡攒缓冲最后一次性落盘、进度让帧改「每 25 张或 50ms 一次」（原来逐卡 rAF 是慢的主因）。改 home/cards.js；check-site 全绿，CDP 实测 3000 张两种格式均 ~2.0s 落库、0 控制台报错、显示正常。
- 2026-12-14 强制阅读锁改口径＋修渲染：判据从「每版首读」改「全站首读一次」（seenAt 未写过才锁，刷版号重弹不再锁）；修提示字被下滑箭头圆圈压住（锁定时 cue 抬到 bottom:101px）与夜间模式页脚白渐变穿帮（night.css 接管 notice-foot/cue/锁定按钮，提示字改 var(--ink-3) 自适配）。改 home/notice.js、css/home/notice.css、css/home/night.css，index.html 版本号 bump（20261214kb/kc）；check-site 全绿，CDP 冒烟 9 项（浅/夜间无遮挡无穿帮、锁定/ESC拦截/解锁关闭/seenAt 写入/刷版号不锁反向对照）全过。
- 2026-12-14 v0.1.3（build 20261214b）：notice.js 加使用中自动盯新版——60s 轮询 version.json + visibilitychange 切回补查（30s 节流）+ 已解锁老用户开屏即查；页面不刷新也会弹「发现新版本」。CDP 实测：开屏页面不动 60s 内胶囊自动变「新版」、解锁后刷新立即检查；notice.js 参数 bump 20261214kc。check-site 全绿。

- 2026-12-14 聊天顶栏默认实心不透消息（92→100），输入栏默认去白雾垫层（92→0）；美化滑杆保留，旧档 92 一次性迁移。改 chat/settings.js、css/chat/{topbar,composer}.css、chat/index.html 版本 20261214ma；check-site 全绿，CDP 验旧档迁移/自调保留/夜间模式。


- 2026-12-14 桌面今日留言可点重抽：点落款「××的今日留言」即换一批（重抽计数进种子，存 `yanio.glass.home.v1` widgets.noteReroll，跨天归零），带轻淡入与悬停提亮。改 home/widgets.js、css/home/widgets.css、night.css；check-site 全绿。

- 2026-12-14 全屏提示弹窗改版：去掉红字段间两个断行逗号（改为「。手机系统……限制而非网站的问题」）；加「不再提醒」持久开关（`yanio.system.v1` 新增 `full.tipOff`，DEF+load 迁移补空），设置页说明同步改口径。改 home/control.js、index.html 版本号（20261219d）；check-site 全绿，CDP 冒烟：文案/双按钮/点击持久化/再进不弹/清标记刷新后再弹，ALL PASS。

- 2026-12-14 发版 v0.1.2（build 20261214a）触发更新拉取提醒：version.json 与 notice.js APP 常量同步升 0.1.2，notes 写聊天空白修复；随版提交开屏就绪门禁这一对（index.html+notice.js，前条日志已完成自测）。CDP 验证：解锁后 check 生效，模拟未来 0.1.3 胶囊变「新版/发现新版本」，恢复 0.1.2 后归位；check-site 全绿。

- 2026-12-14 开屏公告首次阅读强制下滑：seenVersion≠当前版号时锁定关闭——×/「开始内测」禁用、遮罩与 ESC 拦截、底部提示行抖动指路；滚到底（或内容不足一屏）解锁；首次阅读跳过程序代滚防卡底。改 home/notice.js、css/home/notice.css；check-site 全绿，CDP 冒烟 13 项（锁定态、ESC/遮罩拦、滚动解锁、seenVersion 写入、二次进站不锁）全过。

- 2026-12-14 彻底移除聊天预置「示例对话」：删 views/chat 静态示例与「恢复示例对话」入口，chat-data 种子改空、去掉假字卡/假星标注入，favorites 不再预置星标；store.js 加一次性清理（seed- id + 纯语料残留），老访客存档自动洗净。改 store/core/favorites/chat-data、三入口 HTML 版本号 20261219b-e；check-site 全绿，CDP 冒烟：首访空态 0 条、发消息正常、残留注入→刷新清空、反向对照真实消息保留。

- 2026-12-14 控制中心「全屏模式」格改快捷开关：点击直接进/退全屏不再跳设置页（手势内先发起全屏再收层）；进入后弹提示窗讲清浏览器限制——切后台自动退全屏、系统顶部栏跟着回来，长期全屏需添加到主屏幕，设置页说明同步补齐。改 home/control.js、index.html 版本号（20261219c）；check-site 全绿，CDP 真实点击冒烟：进全屏+弹窗+关层、再点退出无弹窗、格子状态「已全屏/窗口」切换，全过。
- 2026-12-14 全站文本输入改 type=search：Chrome Android 键盘上方自动填充白条（密码/卡/地址）只在非 search 输入出现；8 个 js + chat/index.html + 三入口 shell css 加 search 样式兜底、phone base .field 选择器补 search；check-site 全绿。
- 2026-12-14 修「进站后点功能卡顿」：根因是开屏层只看顶层 load 就放人，聊天/手机两个 iframe 还没加载（线上点聊天到出内容 1195ms）。改数据就绪门禁：开屏层暴露 YanioBoot.ready/data/hold，两个内部视图真 load 完才放人，进度显示「x/2 视图」；首次输口令后 hold 二次挡屏等预热；3s 兜底只掀已点视图不计入就绪，60s 仍兜底。改 index.html、notice.js（版本 bump 20261214a），同步 yanio内测部署。check-site 全绿；慢网购内网实测放人时 2/2 就绪、点聊天 82ms、首次进入 47ms；反向对照（chat 视图挂起）开屏停在 1/2 不放人、解除即放行。
- 2026-12-14 底栏外框恢复默认打开：非全屏桌面下四枚图标浮在壁纸上太突兀，长圆角玻璃条归来；DEF.dock.frame 改 true，v3 标记把 v2 洗成收起的旧档一次性恢复，之后用户可在桌面美化自由开关；改 home/decor.js、index.html 版本号；check-site 全绿，无头四种存档状态全过。
- 2026-12-14 顶栏 yanio 字标补隐形触屏热区（伪元素外扩，不改排版），手机点按不易落空；改 css/home/shell.css；check-site 全绿，CDP 触屏边缘点按弹出控制中心 12 格。
- 2026-12-14 控制中心加字标兜底入口：顶栏左上 yanio 由 span 改 button，点它直接开控制中心（下滑手势失效时可用）；改 index.html、home/control.js、css/home/shell.css；check-site 全绿，CDP 冒烟点击弹层 12 格通过。
- 2026-12-14 每日留言定稿：去掉纸条卡框，2~5 条字卡拼成一段引号散文（缺句读自动补句号、自然换行居中）；末尾右对齐落「—— 昵称的今日留言」（未设昵称落 TA）。改 home/widgets、css/home/widgets、css/home/night；check-site 全绿，CDP 截图浅/夜双验。
- 2026-12-14 开屏卡死提示去金色强调：改墨色 #2b2925 + 下划线示意可点（夜间浅色），与开屏水墨单色系统一。CDP 读 computed color rgb(43,41,37) 验证。check-site 全绿。
- 2026-12-14 开屏层对齐言字卡口径：去掉「初雪内测」小字，进度改真实件数（资源完成 n/total），25s 后才说网络有点慢，连续 20s 无完成（真卡死）才给「点这里重新加载」，60s 兜底放人。CDP 实测 89%（25/28 件）正常、卡死态可点。check-site 全绿。
- 2026-12-14 每日留言排版再改：四枚药丸合并为一张小纸条卡（fit-content 居中、一条一行 line-height 2.05、条内不折行），:empty 隐藏；夜间深底浅字（补 .post-note 字色覆盖）。改 css/home/widgets、css/home/night；check-site 全绿，CDP 截图浅/夜双验。
- 2026-12-14 新增开屏加载层：内联样式+脚本（不新增文件不动加载序），衬线 YANIO 字标+细进度条，load+700ms 淡出、8s 兜底、开屏秒读夜间偏好防闪白；CDP 实测 450ms 在/2.6s 收。check-site 全绿。
- 2026-12-14 内测公告改为每次开屏必弹（原按版号弹一次且 notice.js 版号 0.1.0 与 version.json 0.1.1 不同步致永不弹）；APP 常量同步 0.1.1；README 补「内测门与公告」章节；notice.js ?v=p。check-site 全绿。
- 2026-12-14 彻底删除 assets/chat-snow(.night).webp 与相机场景「夜里·霜/窗外·雪」（用户确认不再要）；保留 core.js 老照片清理迁移兜底；camera.js 版本 20261219b / 20261217c。check-site 全绿。
> 追加式记录，新条目写在最上面；每条 ≤100 字：日期、改了什么、哪些文件、自测结果。
> 规则与文件归属见根目录 `AGENTS.md`，这里只记变更。

- 2026-12-14 每日留言 UI 重做：拼段改 2~5 枚字卡药丸（flex 居中流式、条内不折行、单条截 16 字省略），夜间深底浅字。改 home/widgets、css/home/widgets、css/home/night；check-site 全绿，CDP 截图浅色/夜间双验。

- 2026-12-14 TA 手机天气改按天抽取：原先只在 ctx.w 会话缓存，每次打开手机都重抽；现落 yanio.phone.v1.<charId> 可选 weather 字段（day+结果，旧数据自动补），同日进出同一天气、隔天重抽，「换一个天气」改持久化当天。改 phone/apps/weather.js；check-site 全绿。
- 2026-12-14 修「聊天设置按钮偶尔打不开」：通知横幅显示期盖住聊天顶栏「···」，点一下落在横幅上像失灵；且 .ctrl-banner display:flex 盖掉 hidden。修 control.css（[hidden] 兜底 + 非 .on 不接点击）、control.js（进聊天/手机视图自动收横幅，DOM 就绪后挂 MutationObserver）、chat/settings.js open() 加 try/catch 兜底。check-site 全绿，无头实测弹/收/守卫/开面板全过。
- 2026-12-14 修 TA 撤回刷新即失效：撤回只改 DOM 不落库，刷新后消息复活成普通气泡、撤回提示消失。core.js dropRecall 落库打 `recalled:1`（yanio.chat.v1 消息新增可选字段，向后兼容），buildRange 历史渲染撤回系统话（可点看原文，recallLineEl）；core.js 版本号 20261219c；check-site 全绿，CDP 实测刷新后提示在、弹层有原文。

- 2026-12-14 桌面每日留言改抽 2~5 张字卡：按日期做种子当天固定一批与条数，隔天自动换；单条截 30 字、「 · 」分隔、行数放宽到 3。改 home/widgets、css/home/widgets；check-site 全绿，无头实测今天抽中 4 条、同日重算一致。

- 2026-12-14 动态：删掉预设样例帖（SEED 置空 + m1/m2/m3 老数据迁移清理）；我的帖子「···」菜单新增红色「删除」；个人主页横幅无自定义图改用纯色底（不再兜底雪景图）。改 home/core、home/moments、home/moments.css；check-site 全绿，无头 CDP 冒烟 9 项全过。

- 2026-12-14 聊天外观二级页签：9 组归并为 布局/壁纸/气泡/头像/字体与高级 5 个 chips 页签；同段合并+时间显示、壁纸位置缩放、5 个颜色行分别收进「更多布局」「壁纸位置」「气泡配色」折叠；字体行移出气泡组。改 views/chat、chat/settings、settings.css、night.css；check-site 全绿，CDP 实测切页/折叠/归属/夜间样式。
- 2026-12-14 字卡库拆掉「撤回」分类（撤回是行为不是卡池，导入的撤回卡并入主字卡），聊天撤回只收刚回那条；添加聊天字卡新增「全屏批量」，一行一张整段粘贴。改 shared/materials、chat/core、home/{cards,settings}、三入口版本号；check-site 全绿，CDP 冒烟过。

- 2026-12-14 回复设置整套统一/分开：reply.js 渠道升级为整套配置（cfgFor/seedFor，老扁平数据映射兼容），设置页分开模式渲染三渠道各一整套；默认改 1~40 秒/最多 2 条；短信/私信接入已读不回；phone 视图补 favicon；两入口版本号 bump；check-site 全绿，CDP 冒烟与设置页 UI 走查全过。

- 2026-12-14 修梦角手机短信 via 小标写错人：from:me（偷用我手机发）现标梦角昵称（无昵称写「联系人」）且靠左，from:them 仍标我；改 phone/apps/sms.js；check-site 全绿。

- 2026-12-14 修查手机相机仍拉不起摄像头：iframe 里 gUM 的权限按 iframe 帧单独算，被拒过一次就常驻（桌面正常、手机不行）。camStream 改用 new parent.Function 把调用切进父页面 realm，权限归顶层文档；版本号提 20261217c/b；check-site 全绿，CDP 实测 iframe 恒拒时父 realm 救回实时取景。

- 2026-12-14 情侣留言卡去掉底部日期（与日历组件重复）：删 index.html 的 #post-foot、widgets.js paintPost 里写入、widgets.css 两条 .post-foot 规则；check-site 全绿。

- 2026-12-14 修同段合并把心率连 meta 一起藏掉：`:has(.hr)` 加入保留例外，组内只藏时间/回执（排除组尾）；改 css/chat/settings.css（版本号提 20261218f）；check-site 全绿。

- 2026-12-14 修短信/动态私信回复不按设置节奏：两处把等待时长钳在 ≤7 秒，现去掉上限照 pace（统一/分开）等。改 home/sms.js、home/contacts.js；check-site 全绿。

- 2026-12-14 动态私信表情改为聊天同源四类表情页，点选真发送、mref 可显；改 home/moments.js、moments.css、index.html；check-site 与浏览器实测通过。

- 2026-12-14 长按菜单：朗读仅在 MiniMax 已启用 + Key/音色且嵌桌面时显示，只对联系人消息；移除长按「截字」（撤回弹层保留）。改 chat/actions.js、两入口版本号；check-site 全绿，实测。

- 2026-12-14 聊天外观预览改真实聊天页：设置里嵌 `?preview=1` 只读 iframe（顶部/气泡区/全屏三份），外观写入即时跟随；删预设气泡改自选色 + CSS，加「恢复默认气泡」。改 chat/settings、core/status/favorites/actions/stickers/poke/pov 只读隔离、views/chat、settings.css；check-site 全绿，CDP 实测同步/只读/全屏开关。

- 2026-12-14 修「界面点按」只在图标/底栏/控制中心响：control.js 改 document 全局委托，同源 iframe 也挂同一委托；试听/拨号/发送按钮去重。改 control.js、index.html 版本号；check-site 全绿，CDP 实测面板与聊天按钮有声。

- 2026-12-14 聊天引用块默认色从米黄改回中性白灰（rgba(38,36,31,.05)），夜间改中性白；改 chat/messages.css、chat/night.css 与版本号；check-site 全绿，实测白气泡上是浅灰。

- 2026-12-14 查手机相机补摄像头兜底：iframe 里 gUM 常被权限策略挡住，cam-host 的 camStream 先试自身再借顶层同源页面摄像头（顶层 allow 已放行）；home/camera 用 H.camStream 开流。改 home/camera、phone/cam-host、views/phone 版本号；CDP 实测假摄像头下取到流。
- 2026-12-14 查手机相机改为共用桌面同一份实现：cam-host 注入宿主，拍照存梦角相册、发图进聊天、可发动态；相册看图可转发给我/存桌面相册/保存图片。改 home/camera 挂钩、phone/{cam-host,apps/camera,apps/album}、两处 CSS、入口版本号；check-site 全绿，CDP 实测。

- 2026-12-14 去聊天设置吸顶；气泡 CSS 按 mochi 映射类名 + 气泡区内嵌预览；头像移到美化并补更换文案、方/圆/圆角、光影开关与大小。改 chat/settings.js、views/chat、chat/settings.css；check-site 全绿，浏览器实测。

- 2026-12-14 通话通讯录改为列表：我的名片（改我昵称）+ 联系人；点进详情可改联系人通讯录昵称并短信/呼叫/视频。改 home/{calls,settings,contacts,social,moments}.js、calls.css、index.html 版本号；check-site 全绿，实测。

- 2026-12-14 viaPhone 小标改标真实按键人：我用梦角手机发的标「由<我昵称>发送」、梦角偷用我手机的标联系人；聊天/短信在梦角手机归右边（联系人侧），桌面与动态私信同口径。改 chat/{core,pov}、phone/apps/sms、home/{sms,moments}、app-sms.css、三入口版本号；check-site 全绿。

- 2026-12-14 相机画面贴纸默认每次打开清空；拍摄设置新增「记住画面贴纸」开关保留原行为。改 home/camera.js（camera.v1 增可选 keepPlaced）；check-site 全绿。
- 2026-12-14 修短信打开不落最新：图片异步撑高列表顶走视野；落底后记基线，图片 load 且用户未上翻则补滚。改 home/sms.js、phone/apps/sms.js；check-site 全绿，CDP 实测两端 gap 360→0，上翻不拽回。
- 2026-12-14 动态截图卡按来源分样式：短信走 iMessage 白底/灰蓝气泡，私信走黑X 私信头像+@；聊天卡顶栏显示真实在线状态与心情（截图时存快照）。改 social.js、moments.js、moments.css、index.html 版本号；check-site 全绿，三种来源卡片与相册 SVG 实测。
- 2026-12-14 通话记录改中性白（#fafafa→#f0f0f0，跟桌面一致，不再米白）；联系人换默认人形矢量头像；时间轴精确到秒（桌面/梦角手机）。改 home/calls.js、phone/apps/calls.js、calls/calls-overlay 样式；check-site 全绿，实测。

- 2026-12-14 表情面板点面板外（聊天区/输入框/空白）自动收起，聊天与短信都生效；拍一拍从整页模糊蒙层改输入框上方的半屏浮层，聊天消息仍可见，点外面也能关。改 chat/{stickers,poke}.js、home/sms.js 与 poke.css、入口版本号；check-site 全绿，开关/发送/夜间实测通过。

- 2026-12-14 聊天引用块去掉冷灰实心底，改奶纸色低透明度（夜间同调），不再加重色边框；改 chat/messages.css、night.css 与 views/chat 版本号；check-site 全绿，浅色 / 夜间截图实测。

- 2026-12-14 聊天/短信表情面板改为左侧四类：颜文字 / emoji / 表情包 / 图片；类内按字卡库分组出小标题，空分类提示去字卡库添加。改 chat/stickers、home/sms 与 stickers.css、sms.css、入口版本号；check-site 全绿，四类切换与发送实测通过。

- 2026-12-14 去浏览器原生控件③：聊天设置 5 个原生取色器改自制色板（12 色+色号）；core.js 加通用 H.dropPick 纸卡下拉，换掉相册 2 / 相机 1 / 字卡库 3 处原生 select；批量勾选 checkbox 与全部滑杆改纯 CSS 自制。改 core、panel.css、settings.css、cards、camera、album、chat settings 与两个入口版本号；check-site 全绿，聊天色板 / 相册·字卡库下拉实测通过。

- 2026-12-14 修补偷发周边：收藏/引用/POV 标真实发送人，监视自动转发跳过偷发消息，撤回卡到点必撤，读回执不再改偷发消息；改 chat/{core,actions,pov}、home/{favorites,relay}、入口版本号；check-site 全绿，引用/收藏/POV 实测。

- 2026-12-14 通话记录白天改纸白、夜间仍深色；语音气泡可点按回放（合成声+进度，桌面/手机同源），修掉今天时间重复。改 util、home/calls、phone/apps/calls、两份 calls 样式；check-site 全绿，实测。

- 2026-12-14 聊天美化新增消息布局（并排/上下）、同段合并、时间轴显隐与三种样式、时分/时分秒、消息间距、恢复默认外观；改 chat/{core,settings}.js、views/chat、chat 样式；check-site 全绿，浏览器实测。

- 2026-12-14 短信页顶栏去掉联系人名后的 `>` 尖角（单人模式只有一个联系人，无联系人列表可进）：改 home/sms.js、css/home/sms.css，index.html 缓存版本号提为 20261217e；check-site 全绿，顶栏只剩居中的「联系人」。

- 2026-12-14 设置「状态」页并入「监视」：偷拿手机和换我在线状态/心情的概率、冷却都搬到监视页，删除状态页签与回复页的偷发分组。改 home/settings.js、index.html 版本号；check-site 全绿，监视/回复实测。

- 2026-12-14 修纪念日月历翻月跳动：5 行月/6 行月高度不一致导致翻月按钮上下移，.dp-grid 固定按 6 行占位；widgets.css 版本号提为 q 防旧缓存。改 css/home/widgets.css、index.html；check-site 全绿，5 行/6 行月往返实测按钮位置不变。

- 2026-12-14 回复节奏可分渠道：聊天 / 短信 / 私信可统一或分开设等待与条数，聊天、短信、私信各自读取；主动消息从「监视」移到新「主动」页签重做。改 shared/reply、chat/core、home/{settings,relay,contacts,sms,camera}、settings.css、两个入口版本号；check-site 全绿。

- 2026-12-14 撤回字卡：字卡库加「撤回」，TA 先发再撤，弹层/长按可截字；TA 还能偷用我手机发字卡、旧句或转发，标「由 TA 发送」。改 shared/{reply,materials}、chat/{core,actions}、home/settings、chat 样式；check-site 全绿。

- 2026-12-14 桌面通知横幅不再固定黑底：白天纸白玻璃，夜间保留深色；改 css/home/{control,night}.css 与 index.html 缓存版本号；check-site 全绿，浏览器实测浅色白底、夜间深底。

- 2026-12-14 动态联系人主页补「编辑资料」：可改昵称/头像/@用户名/背景/简介，昵称头像同步聊天，动态里的旧名字一并更新。改 home/moments.js、css/home/moments.css；check-site 全绿，浏览器实测保存与同步。

- 2026-12-14 聊天美化「顶栏/输入栏不透明度」在素白与夜间也生效（原来只在浅色壁纸下生效，夜间壁纸还被写死）：100% 即实心，不透聊天记录；顶栏玻璃、输入栏渐变都跟滑杆走。改 chat/settings.js、css/chat/{topbar,composer,night,mobile}.css；check-site 全绿，浅/深、有无壁纸实测。

- 2026-12-14 通话：桌面/梦角手机拨号键盘补 DTMF 双音，控制中心音效加「拨号按键」开关与试听；手机最近通话可点开回看整通记录（旧记录按字卡补全）。改 util、home/{control,calls}、phone/{shared,calls}、app-calls/night.css；check-site 全绿，实测。

- 2026-12-14 去浏览器原生控件②：全站 confirm/alert/prompt 换自制弹层。util.js 加三视图通用 U.confirm（自注入样式）；home/toast.js 加 H.confirm/H.ask；聊天视图补 toast-root+样式。改 util、toast.js/css、album/cards/decor/settings/storage/camera、chat 的 core/actions/settings、views/chat/index.html、chat/base.css；check-site 全绿，桌面与聊天弹层实测通过。

- 2026-12-14 聊天状态面板改白（#fff→#f8f8f7，与桌面控制中心同色，去掉米黄渐变），夜间仍深色；「我的状态」补聊天/心情两个更新时间与来源：默认昵称显示「梦角为我更换的状态」/「我更换了状态」，改过昵称显示真实昵称。改 chat/topbar.css、chat/night.css、chat/status.js、views/chat/index.html；check-site 全绿，390 浅/深与默认/自定义实测。

- 2026-12-14 控制中心取消背景虚化：遮罩只压暗不 blur，面板改不透明实色（自定义色用新增 --decor-solid）；改 home/decor.js、css/home/control.css；check-site 全绿，实测通过。

- 2026-12-14 去浏览器原生控件①：纪念日改自制纸感月历（widgets）；装修取色改自制色板+色号弹层（decor）。改 widgets.js/css、decor.js/css；check-site 全绿。

- 2026-12-14 聊天消息可滑到顶栏下：.chat 改 top:0 + 96px 顶距；无壁纸时顶栏补纸色玻璃（夜间深色、触屏关模糊）。改 chat 的 messages/topbar/night/mobile.css；check-site 全绿，390 浅/深实测。

- 2026-12-14 控制中心默认改中性白玻璃，遮罩去暖调改中性灰，仅自定义过玻璃色（has-glass-tint）才跟随装修色；改 home/decor.js、css/home/control.css；check-site 全绿，默认/自定义/夜间实测通过。

- 2026-12-14 字卡库输入框去掉右下角拖拽缩放角标（resize:none）。改 css/home/cards.css；check-site 全绿。

- 2026-12-14 字卡库分组管理：添加下拉直接选分类内分组；新增/改名/删除分组弹层；批量勾选移动/删除。改 shared/materials.js、home/cards.js、css/home/cards.css；桩测+check-site+浏览器实测通过。

- 2026-12-14 统计「消息类型」补字卡：card 无 url 归字卡（言印），有 url 归网页卡；改 home/data.js、css/home/data.css；check-site 全绿。

- 2026-12-14 修复统计「常用 emoji」显示 [object Object]：topList 的 label 返回整对象，改为返回 x.k；改 src/home/data.js；check-site 全绿。

- 2026-12-14 聊天表情包与图片分尺寸：图片表情包 150px（普通图片 232px），表情包不懒加载防 0×0；改 core.js、messages.css、views/chat/index.html；check-site 全绿，390 实测通过。

- 2026-12-14 头像和昵称库默认头像改为矢量人形（复用 Y.util.personIcon），不再显示昵称首字；改 home/settings.js、css/home/settings.css；check-site 全绿。

- 2026-12-14 聊天长按：修鼠标长按无反应；加「撤回」（仅己方，原地留系统话）；「收藏」改为批量收藏；菜单窄屏自动换行。改 src/chat/actions.js、src/css/chat/actions.css、views/chat/index.html；check-site 全绿，375/1280 实测通过。

- 2026-12-14 字卡导入卡顿修复：新增 materials.addTextBatch 批量写入（只 save/invalidate 一次），commitImport 逐条让出主线程并加纸白进度卡，导入中锁定弹层。改 shared/materials.js（主线层）、home/cards.js、css/home/cards.css；check-site 全绿。

- 2026-12-14 桌面情侣头像与聊天解耦：不再回落聊天头像，面板可清除；夜间头像底/外圈跟随深色，人像转浅色可见；改 home/widgets.js/css；390 自测通过。

- 2026-12-14 底栏图标默认对齐宫格：方块 50px→58px 同款圆角，美化新增「图标大小」滑杆（dock.size→--dock-scale）。改 dock.css、decor.css、decor.js、index.html；check-site 全绿。

- 2026-12-14 我的锁屏加锁屏密码：system.v1.lock 新增 pass（4 位数字，旧数据自动补空）；设计页加「05 密码」组（设置/修改/清除）；预览设密码后上滑弹密码盘、藏 ×、Esc 失效，「忘记密码」输内测口令强制解锁（YanioBeta.code 复用）。改 lockscreen.js、lockscreen.css、notice.js；check-site 全绿，浏览器实测 8 步通过。

- 2026-12-14 梦角手机发消息标识：聊天存 from:ta+viaPhone、短信存 from:them+viaPhone；梦女视角标「由联系人发送」，梦角手机视角标「由用户发送」；短信/私信同；改 core/pov/sms/moments/css；390/1440 通过。

- 2026-12-14 查手机顶部黑条（灵动岛）删除；× 关闭键从视口角落移进手机屏右上角，聊天应用与相册看大图时自动让位，boot.js 的浮窗返回键一并去掉。改 views/phone/index.html、phone/ui.js、phone/boot.js、css/phone/{shell,shell-tail,mobile}.css；check-site 全绿，锁屏/桌面/天气/浏览器/短信/大图截图复核无重叠无报错。（用户指定，跨 C/D 线）

- 2026-12-14 手机配色并入桌面墨色：base/shell 令牌改暖中性（--p-ink #26241f、--p-paper #fbfaf6），删无用的 --accent/--p-accent；搜索标题蓝灰、收藏/聊天的金色星标、稀有与 AI 徽标去彩；天气天空与相机模拟场景改无彩色；夜间档去掉蓝偏底色。保留 iOS 蓝、黑X 品牌色与语义红。改 css/phone/{base,shell,night,app-chat,app-browser,app-calls,app-camera,app-favs,app-weather}.css、phone/apps/weather.js；截图复核正常。

- 2026-12-14 字卡库「查手机」分组对齐现存 9 应用：只留 草稿 / 浏览器 / 动态 / 相册，删掉特别记录、备忘录、日历、音乐、购物、收藏夹、电话、文件的内置卡与解析分支（收藏、通话、短信、相机、天气已走真实数据）；导入别名同步收窄。改 shared/materials.js、home/cards.js、FILEMAP.md；check-site 全绿，字卡库截图确认只剩 4 类。

- 2026-12-14 底栏外框旧档洗不掉：dock 加 v2 一次性标记，旧默认 frame:true 统一洗成收起，之后以存档为准。改 decor.js、index.html；check-site 全绿。

- 2026-12-14 修 JSON 导入表情包丢图：pushMedia/objCard 提取 data:/图链，导入时 data: 转存 IndexedDB 留 mref。改 materials.js、home/cards.js；check-site 全绿。

- 2026-12-14 聊天设置顶部分页对齐桌面设置：灰底轨道改半透明白叠纸面（同 set-tabs）。改 chat/settings.css；check-site 全绿。

- 2026-12-14 删旧 UI 参考图文案：聊天示例对话、手机种子字卡、回复 poetic 句库、桌面种子动态/搜索全部换新测试文案；LEGACY_DROP 过滤器保留。改 chat/index.html、phone/chat-data.js、chat/core.js、home/core.js；check-site 全绿。

- 2026-12-14 小组件新增卡片不透明度滑杆（decor card.op，文字不随淡）；底栏外框默认收掉、美化里可开。改 decor.js、decor.css、night.css、index.html；check-site 全绿。

- 2026-12-14 聊天壁纸下顶栏模糊关不掉：栏位全透明（bars-clear）时去掉 topbar 的 backdrop-filter 与分隔线，夜间补深底覆盖。改 chat/topbar.css、chat/night.css；check-site 全绿。

- 2026-12-14 顶栏信号/电池改随 --dc-ink-mid 与时钟同墨色；控制中心删格子状态点，格子改纸白实底、图标块白底细边、面板提亮，夜间补 .ct-ic。改 shell.css、shell-light.css、control.css、night.css、control.js；check-site 全绿。

- 2026-12-14 去掉桌面顶栏小横条（控制中心把手）：控制中心改为仅顶部下滑打开。删 control.js 创建段、control.css .ctrl-hint 样式、night.css 夜间配色；check-site 全绿。

- 2026-12-14 拍一拍入口改回：顶栏头像恢复开状态面板（status.js 绑定还原）；拍一拍改点聊天左侧联系人消息头像（#chat 事件委托，typing 除外）。改 chat/poke.js、poke.css、status.js、FILEMAP；check-site 全绿。

- 2026-12-14 聊天拍一拍：点头像开拍一拍面板（预设+字卡库「拍一拍」chips 点了就拍，TA 回话走 core 队列），状态面板入口挪到顶栏状态字。新增 chat/poke.js、css/chat/poke.css，改 chat/core.js、status.js、views/chat/index.html、FILEMAP；check-site 全绿。

- 2026-12-14 iMessage 顶栏去头像：桌面短信导航删首字圆徽、手机短信顶部删人形图标及对应 CSS（sms-nav-ava / psms-ava）。改 home/sms.js、css/home/sms.css、phone/apps/sms.js、css/phone/app-sms.css；check-site 全绿。

- 2026-12-14 夜间档补漏：桌面装修变量（图标/dock/字色）夜里 !important 接管成暗玻璃；公告胶囊、聊天头像暗玻璃；贴图小组件白纱改黑纱；壁纸 brightness .24→.3。改 home/night.css、chat/night.css、两入口版本号；check-site 全绿 + 浏览器截图复验。

- 2026-12-14 字卡整组关闭可单卡例外启用：materials disabled 加 on 白名单（可选字段，旧档兼容），pool 按「组开看单卡关、组关看例外开」过滤，自行添加卡也支持单卡/整组开关（开关+删除并存）；状态/心情同规则（status.disabled.v1 加 chatOn/moodOn），聊天页同步。改 shared/materials.js、home/cards.js、chat/status.js；node 桩测试 7 项 + check-site 通过。

- 2026-12-14 字卡库 UI 优化：导入前弹预览（按分类/分组列数再确认）；搜索跨全部分类且药丸显命中数；心情卡加分组筛选条；分类药丸显启用/总数；添加表单收进「＋添加字卡」按钮。改 home/cards.js、cards.css；check-site 通过。网格/分组管理/多选参考稿在 .zcode/cards-ui-draft.html 待确认。

- 2026-12-14 字卡库分组修复：批量导入 JSON 保留分组（walkCards 认「组名→卡数组」「{name,cards}」等形状）；分组条改换行全展示、点分组即筛选。改 shared/materials.js、home/cards.js、cards.css；node 桩测试 + check-site 通过。

- 2026-12-14 控制中心配色统一：八格图标与各功能页 --rp-accent 全部改桌面墨色（var(--ink)），清掉写死的粉/金/绿光晕、面板粉色底晕、统计柱状图改墨色渐变；语义红（错误/危险）与在线状态点保留。改 home/{control.css,control.js,settings.css,night.css,panel.css,data.css,data.js,favorites.css,lockscreen.css,lockscreen.js,album.css,cards.css,browser.css}；check-site 通过。

- 2026-12-16 控制中心补全：音效/来电铃声按事件分开并可上传音频；保活改切后台静音 WebAudio；MiniMax 直连 t2a_v2（Key/GroupId/模型/voice_id/语速/情绪、读取音色、聊天长按朗读）；通知分类；诊断能力自检；免打扰 23–07 三档并拦主动发圈；夜间模式整站深色。改 control/calls/social/actions、三份 night.css、三入口、version；390 自测通过。

- 2026-12-14 聊天/短信/私信分页：首屏 40 条，滚到顶补一页且不跳视野；旧消息不播入场动画、日期头去重；手机短信同。改 chat/{core,favorites,messages,mobile}、home/{sms,moments}、phone/apps/sms；390/1440 通过。
- 2026-12-14 真机流畅度：只渲染已加载区、图片懒加载、触屏隐藏背景雪与滚动胶囊模糊、长列表惯性滚动。改 chat/home/phone 三份 mobile.css、sms.css、app-sms.css；390 通过。
- 2026-12-14 工程化：git 初始化 + .gitignore/.gitattributes/.nojekyll（_legacy、.zcode 不入库，统一 LF）；新增 tools/check-site.py 与 CI；日志拆到本文件；改 AGENTS/README。
- 2026-12-16 真机适配（参考序字卡 viewport.js / mochi mobile-adapt）：新增 shared/mobile.js（量键盘写 --kb、iframe 广播）+ 三入口 mobile.css（16px 防 iOS 放大、键盘让位、横屏可滚）+ manifest；改三入口；320/360/390/横屏/1440 通过。
- 2026-12-14 通话消息：单行字幕改可上下滑动列表（能回看、回到最新），有消息时头像上让，我和 TA 同一套深色气泡；改 calls.js、calls-overlay.css、index；390/1440 通过。
- 2026-12-14 内测公告：桌面纸卡+顶栏胶囊+口令56764398；版号v0.1.0 读 version.json 检查/拉取更新；新增 notice.*/version.json，改 index、FILEMAP；390/1440 通过。
- 2026-12-14 聊天状态：点头像看双方状态；我的状态可用联系人字卡/手动输入换；梦角按设置概率直接换或弹窗申请；新增设置「状态」页与 yanio.status.cfg.v1；改 status/pov/settings/status-config/css；390 通过。
- 2026-12-15 截图卡片去掉左上返回键；截图可按概率再存进 TA 手机「截图」相册（SVG 图片），相册合并读取；桌面设置动态页加相册概率；改 social/moments/shared/settings/config/css；390 通过。
- 2026-12-14 动态截图卡去掉仿手机底边：取消固定 9:13.5、删 home 横条，按聊天内容自然收尾；改 moments.js/css；390 暗/亮通过。
- 2026-12-14 动态：头像/昵称可点进联系人主页（发私信/关注）；设置→资料可改头像/昵称/@用户名/背景图/简介（x.ui.v1 可选字段）；改 moments.js/css、FILEMAP；390/1440 通过。
- 2026-12-14 聊天梦角视角：草稿移到顶栏右侧并从字卡库抽；恢复原生底栏，可用梦角身份发消息（存 from:ta），28% 被抓包写通知/草稿；短信/通话/动态头像统一聊天矢量。
- 2026-12-15 截图卡片改原生聊天页：按 TA 手机 POV 聊天 UI 画，套用我的壁纸/气泡/头像/字号/字体（截图时存美化快照），去掉自制标签与页脚；改 social/moments/moments.css；390 通过。
- 2026-12-15 数据→统计（条数/字数/近七天/类型）；存储与导入导出搬进下拉「数据」；控制中心加夜间/全屏/免打扰/我的锁屏（12 格）。新增 storage、lockscreen+css；改 data/control/contacts/index；390/1440 通过。
- 2026-12-15 装修界面改白玻璃（工具条/面板/蒙版）；底栏四格与宫格对齐，外框长条、白方块、名字三开关存 decor.v1 dock.*。改 decor.js/css、dock.css、index；390/1440 通过。
- 2026-12-14 查手机改原生对面视角：聊天嵌 views/chat?pov=ta+草稿，短信/通话/动态用原生 iMessage/iOS/黑X；相机黑屏自动模拟+桌面相机兜底+导入；相册收用户图/字卡；锁屏申请/偷看；去状态栏。
- 2026-12-14 桌面留言改从字卡库抽取（主字卡优先，其次聊天回复分类；每日固定一张）；改 widgets.js；390 自测通过。
- 2026-12-14 聊天美化补：字体文件上传（ttf/otf/woff 存 mref）、头像圆/方、壁纸图库多张切换+删除撤销。改 views/chat、chat/settings.js/css；刷新自测通过。
- 2026-12-14 动态加私密账号 / 发帖仅联系人可见；聊天·短信·私信文字按概率被 TA 截图发动态，概率与冷却进设置「动态」；改 moments-config、social、moments、sms、settings、css；390/1280 通过。
- 2026-12-14 字卡库/相册/收藏/数据/浏览器改「设置」纸卡版式：编号分组、白卡、药丸开关、衬线标题；core 加 H.hero；改五个面板 js/css；390/1440 截图自测通过。
- 2026-12-14 桌面控制中心：顶栏横条/下滑开八格（音效·铃声·保活·通知·MiniMax·美化·锁屏·诊断），功能页用设置纸卡；铃声接通即停、新消息桌面横幅；TA 锁屏改衬线大时钟。改 index、home/control+css、calls、phone/ui+shell；390/1440 通过。
- 2026-12-14 自动更换摘要不再截断：去掉 40% 宽度上限，窄屏折行且不拆「头像 + 昵称」；改 settings.css/js、index 版本号；320/360/390 通过。
- 2026-12-14 撤掉短信贴纸；＋改聊天页表情包浮层（内置+字卡库），点一下直接发；旧 emoji 贴纸按普通消息显示。改 sms.js/css、index，删 sms-stickers.js/assets；390 通过。
- 2026-12-14 设置页分组标题去掉吸顶灰带（原 sticky + 半透明灰底，一滚就盖住卡片）；改 settings.css、index 版本号；390 滚动/页签跳转自测通过。
- 2026-12-14 聊天美化补底色浓度、气泡内边距、时间/回执颜色；预览与真实聊天同步且刷新保留。改 views/chat、chat/settings.js/css；自测通过。
- 2026-12-14 面板返回键改实心纸白+细描边+微投影（原半透明暖灰铺在白顶栏上像灰渍）；改 panel.css、index 版本号；390/1440 及数据/相册/通话/短信/相机自测通过。
- 2026-12-14 聊天美化补 mochi 式实时预览：迷你聊天页跟着壁纸/栏位/气泡变；字号滑杆、聊天字体、字体 CSS、气泡 CSS 即时套用。改 views/chat、chat/settings.js/css；刷新自测通过。
- 2026-12-14 情侣卡 @ 改读动态昵称（x.ui.v1.name，默认 yanio），点昵称就地改名，动态主页同步；改 widgets.js/css、moments.js、index；390 通过。
- 2026-12-14 聊天设置「默认 · 回音纸面」改叫「默认 · 素白」，移除壁纸文案同步；改 views/chat、chat/settings.js；截图验过。
- 2026-12-14 情侣卡无头像时不显示人像：头像容器的 empty 类撞上面板 .empty 的 46px 内边距被撑高裁剪；改 wall-empty；改 widgets.js、index；390 通过。
- 2026-12-14 天气卡去掉地名/状态圆点，天气水印移入卡内保持原灰度，纪念日右上改年份，统一白底色；城市仍在搜索/定位面板；改 index、widgets.*；390 自测通过。
- 2026-12-14 短信贴纸：来源改字卡库 emoji；新增自建分组/透明底上传（新 sms-stickers.js + `yanio.stickers.v1`），我和联系人共用；贴到气泡后装进独立小气泡外框。改 sms.js/css、index；390 自测通过。
- 2026-12-14 查手机重做：只留聊天/短信/动态（对面视角）、通话时长、搜索记录、相册、相机、随机天气、TA 收藏；相机照只存 TA 相册，分享后在聊天长按存我的相册。改 views/phone、phone/*、chat/actions、home/core、art；390/1440 通过。
- 2026-12-14 形象补自动轮换：我/TA 概率+最短/最长分钟，到点从头像/昵称库换；昵称库自动收集；聊天设置改合并写防丢；改 settings、chat/settings、css；390/1440 通过。
- 2026-12-14 设置新增「形象」：头像和昵称库，改我/联系人头像昵称与通讯录昵称，上传自动收进库；改 home/settings+css、contacts、moments、chat/settings；390/1440 通过。
- 2026-12-14 顶栏时钟接上 home-time；情侣卡去标签/引号；天气接 Open-Meteo 实时（城市搜索/定位、湿度风速、水印），纪念日加里程碑进度；改 index、clock、widgets.*；390/640/1440 通过。
- 2026-12-14 桌面 Dock 去文字只留图标（补 aria-label）；顶栏改回音式：左小灰字标、右时刻+信号条+电池；改 index、dock/shell/shell-light.css；390/1440 通过。
- 2026-12-14 聊天设置按桌面设置重做（纸面/白卡/衬线分组/药片开关）；功能页加已读·已送达回执开关。改 views/chat、chat/settings.js/css、core.js；自测通过。
- 2026-12-14 桌面装修按 mochi 做：长按桌面出顶部工具条，点图标换图、点卡片设背景；壁纸（上传/相册/6 预设）、组件背景、12 应用图标、玻璃与文字透明度颜色。新增 home/decor.js+css，改 index、widgets、data；390/1440 通过。
- 2026-12-14 桌面「动态」图标改黑X 的 X 形单线（与同行同 1.6 描边；实心版太粗已换）；仅改 index.html；390 截图自测通过。
- 2026-12-14 短信贴纸改图片贴纸（assets/stickers 手绘 8 张）；拖到气泡贴右上角外面不盖文字，点开拷贝/移除。改 sms.js/css；390 自测通过。
- 2026-12-14 收藏只留我收藏的，去掉 TA 页签；TA 收藏改去查手机→聊天→TA 收藏看，面板加跳转按钮。改 home/favorites.js+css、index.html。390/1280 自测通过。
- 2026-12-14 桌面去时钟；顶部情侣留言卡（双头像·@动态昵称·TA 每日留言）下接天气、纪念日方块，再排应用；新 home/widgets.js+css，改 index、clock、core、data；390/1440 自测通过。
- 2026-12-14 录像入口改到快门上方「拍照/录像」切换，录制时取景框红框+REC 计时，状态提示开始/停止；改 home/camera+camera.css；390 录像入相册自测通过。
- 2026-12-14 跨页转发保留原生内容：图片/GIF/表情包/语音/网页卡按原类型转，聊天/短信/私信都能原生渲染；改 relay、chat/actions、sms、moments 及两份 css；长按/监视转发自测通过。
- 2026-12-14 相机补全：多贴纸同屏与手势（缩放/旋转/翻转/透明/置顶）、连拍、定时取消、滤镜、发动态、水印位置/颜色、10s 录像、快捷键；相册支持视频与滤镜/裁切另存。改 home/camera,album,moments+css；390/1440 通过。
- 2026-12-14 动态：回复写进评论（可回某条），TA 回我评论并出通知；改 moments/social/settings、moments-config、moments.css；390 自测通过。
- 2026-12-14 聊天语音真录（按住存 IndexedDB 可回放，无麦转模拟）；表情按钮开半屏表情浮层（新 stickers.*）；通话加按住/点按切换并把消息存入记录、挂断可回看。改 chat/core、views/chat、home/calls+css；390/1440 通过。
- 2026-12-14 一起看：原生全屏铺满（失败回退 body）、控件独立顶栏/行不再压 B 站 UI、自动播放、沙箱防跳转、重播、竖屏可切；改 home/browser.*；390/1440 通过。
- 2026-12-14 移除动态私信 Requests / 陌生账号：加清理迁移，删 xreq-* 会话、请求与未读记录；保留搜索/图片/GIF/已读；改 moments.js+css；自测通过。
- 2026-12-13 短信按开源 iMessage 气泡/尾巴 CSS 重做；贴纸面板改原生结构（顶部贴纸包+网格，去标题/搜索）。改 sms.js、sms.css；390 拖贴/菜单自测通过。
- 2026-12-13 相机合照改贴纸库：一次传多张、点选/删除/持久化（旧单贴纸自动迁移），新增「我自己放」与按联系人名「问 TA 一起拍」。改 home/camera、camera.css；390 批量/切换/删除/刷新自测通过。
- 2026-12-13 跨线：TA 手机聊天里网址也出可点链接卡，点开走手机自己的浏览器；改 phone/apps/chat、ui（go 带 ctx）、app-chat.css、views/phone 引 shared/linkcard；390 自测通过。
- 2026-12-13 跨线：TA 不再发自生成占位风景图；仅字卡库「图片」有真图才发，空库回落文字。改 src/chat/core.js（删 scenePhoto、加 pickImageCard）；1280 实测通过。
- 2026-12-13 浏览器加「一起看」：B 站官方播放器 + 联系人弹幕 + 边看边聊，消息落聊天记录；改 home/browser.*；390/1440 通过。
- 2026-12-13 私信补图片/GIF 真发送（mref/动画 SVG）、已读回执、列表搜索、Requests（接受/删除）；改 moments,sms+css；自测通过。
- 2026-12-13 字卡库分类可折叠：点分组标题收起/展开（带箭头）；自行添加按 group 分组筛选，超大分类每页 80 张+显示更多。改 home/cards.js+css；浏览器自测通过。
- 2026-12-13 跨线：聊天/短信/私信自动把文字里的网址渲染成可点链接卡，点开走站内浏览器；新增 shared/linkcard.js，改 chat/core、sms、moments、browser、index 及三处 css；390 自测通过。
- 2026-12-13 换标签页图标：index.html 与 views/chat 的内联深色 y 改为 assets/icons/yanio-favicon.svg + apple-touch；改两处入口 HTML，HTTP 200 验过。
- 2026-12-13 浏览器加 B 站：BV/av/链接直接开官方播放器卡（标题/UP/播放/封面），b站+关键词走 B 站搜索页；分享正式标题与原链接。改 home/browser.*；390/1440 通过。
- 2026-12-13 短信/私信回话取卡：自行添加七类全进随机池，不按关键词；图片/表情包带图发图片，其余发文字；无卡才抽内置 reply。改 contacts,sms；浏览器验过图片气泡/刷新。
- 2026-12-13 字卡库「自行添加」新增「清空全部」：一次清聊天字卡+聊天状态+心情，带确认弹层；预设与图片素材库不动。改 src/home/cards.js；浏览器自测通过。
- 2026-12-13 动态私信按原生黑X补：会话头头像/蓝V/@handle、全圆角气泡、输入栏图片/GIF/表情；改 moments.js+css；自测通过。
- 2026-12-13 三页消息互转：聊天/短信/私信长按转发，监视概率+主动消息设置进桌面设置；新增 relay.js，改 contacts,sms,moments,settings,chat/actions、index；自测通过。
- 2026-12-13 品牌：白主题应用图标，图标内直接排英文 yanio（纸白+墨色，Georgia Bold 转 path），含方图/纯白与 16–1024 PNG、总览图；新增 assets/icons/。
- 2026-12-13 动态社交：联系人发圈/点赞/评论按言字卡朋友圈设置口径（新 shared/moments-config.js，桌面设置新增「动态」页签）；改 home/social,moments,settings+css、data、index、FILEMAP；390/1440 通过。
- 2026-12-13 联系人打通：聊天资料自动开进短信/动态私信，私信可回话+打字气泡，闲置主动发+手动戳；改 contacts,sms,moments+css；自测通过。
- 2026-12-13 跨线：通话/短信改 iOS：页签、大标题、拨号键盘、iMessage 气泡/尾巴/已送达/贴纸抽屉（可拖到消息贴住）/状态栏。改 calls+sms js/css、panel.css、index.html、clock.js；390/1440 通过。
- 2026-12-13 跨线：字卡库表情包/图片补本地上传（压缩存 IndexedDB，缩略图与聊天 mref 即时显示）。改 home/cards、chat/core、home/cards.css；390 上传/发送/刷新自测通过。
- 2026-12-13 桌面顶栏：字标 14/600、Wi‑Fi 补圆点、电池改 SVG 26×12、数字 10px 等宽，左右 22px 与间距对齐。改 index.html、shell.css、shell-light.css；390/1440 通过。
- 2026-12-13 聊天设置加我和联系人头像：上传/恢复默认，压缩成小图存 style.v1，顶栏与消息头像同步；改 chat/settings.js、views/chat/index.html、css/chat/settings.css；390/1440 通过。
- 2026-12-13 聊天：读最新即前面全已读，静默提示收掉；联系人收藏改 30 秒~5 分钟延迟，偶尔翻旧消息补星。改 chat/core.js、favorites.js+css；390 实测通过。
- 2026-12-13 聊天：拍一拍系统话去粉色改中性胶囊；撤回时把心率从被撤回消息搬到系统话右侧，不再跟着消失。改 chat/core.js、messages.css、settings.css；390 自测通过。
- 2026-12-13 相机：图改存 IndexedDB（迁移、删图回收），拍后选分类、设置持久化；新增变焦/曝光/AE-AF 锁定/镜像/水印/场景；合照接主字卡。改 home/camera,album,moments,core、camera.css、shared/store(加 media.remove)；390/1440 通过。
- 2026-12-13 聊天：「回到最新」圆钮由深色玻璃改白玻璃+深灰箭头，和默认页统一；改 css/chat/messages.css；390 截图自测通过。
- 2026-12-13 聊天：长按菜单与撤回详情改成贴着消息上方的小气泡（不再整页弹出），撤回系统话去虚线/黄框，× 去焦点黄圈。改 chat/actions.js+css、core.js、messages.css；390/1440 通过。
- 2026-12-13 跨线：相机照片/网页卡改为按 at 从存储统一渲染，清空过也不再隐藏；缺地址图片保留占位；手机聊天补 kind:image。改 chat/core+favorites、phone/apps/chat、home/favorites；清空/刷新/相机/分享自测通过。
- 2026-12-13 动态补成完整黑X：底栏主页/搜索/通知/私信/我+设置+发帖弹层，明暗双主题记住偏好；改 home/moments.js+css、core.js；逐页自测通过。
- 2026-12-13 聊天：长按/右键消息出菜单（引用/收藏/多选/删除），多选可批量收藏删除；引用条随下条发出。改 chat/actions.js+actions.css、core.js、favorites.js+css、views/chat/index.html；390/1440 通过。
- 2026-12-13 浏览器回到站内搜索：直接嵌手机版神马结果，不走代理/不跳转，保留发给 TA；撤掉 serve.py。改 home/browser.*、AGENTS/README/FILEMAP；自测通过。
- 2026-12-13 相册删默认雪景（老数据迁移）；新增分类/链接批量导入，照片可改分类或删除；字卡库图片/相册分类与手机素材也支持链接导入。改 home/core,album,cards、materials、phone/data,manage,apps/album,shared、chat/core 及相关 css；390/1440 通过。
- 2026-12-13 查手机桌面按主页重做：yanio 字标+大时钟+两行四列+Dock，去小组件与分页，12 应用全保留；改 phone/ui.js、shell.css、shell-tail.css、boot.js；390/1440 自测通过。
- 2026-12-13 跨线：三视图滚动条全局隐藏（仍可滚、不再露灰条）。改 home/tokens.css、panel.css、chat/{base,settings,messages}.css、phone/base.css；自测通过。
- 2026-12-13 聊天记录持久化：chat 视图读写 yanio.chat.v1（进页按存储渲染，发/收都落库，含字卡/语音/图片）；favorites 改合并写、phone/chat-data 先读再写。改 chat/core.js、chat/favorites.js、phone/chat-data.js；刷新/清空/恢复自测通过。
- 2026-12-13 聊天顶栏：去掉遮罩层，改让 .chat 从顶栏下沿（60px+safe）开始，消息滚动即被裁掉；头像恢复原白玻璃。改 css/chat/messages.css；390/1440 通过。
- 2026-12-13 跨线：联系人回话改读字卡库「自行添加→聊天」主字卡（颜文字/emoji/表情包/拍一拍同源）；发消息即出正在输入。改 chat/core.js、views/chat/index.html 补 shared、FILEMAP；自测通过。
- 2026-12-13 跨线：浏览器改神马手机搜索+固定手机宽度，新增「发给 TA」网页卡（落聊天 kind:card+url）。改 home/browser.*、chat/core.js+messages.css、index.html（掀开回底）；390/1440 通过。
- 2026-12-13 聊天：已读不回不再出现「正在输入」动画，回执转未读后直接落静默提示。改 src/chat/core.js；自测通过。
- 2026-12-13 动态页改黑X深色时间线：深色顶栏/推荐关注分栏/发帖器/帖子卡与转赞评藏；改 home/moments.js+css、core.js；390 帧自测通过。
- 2026-12-13 查收藏链路：TA 收藏我发的消息正常（聊天★、桌面 TA 收藏、手机 TA 收藏、刷新后均在）；补 chat 视图漏引 config.js（Y 未初始化控制台报错）。改 views/chat/index.html；自测 0 报错。
- 2026-12-13 相机：新增 3:4/1:1/4:3/16:9 比例与可见取景框；新增和 TA 合照（上传贴纸、申请入镜、拖动/缩放、合成保存发送）；新键 yanio.camera.v1；自测通过。
- 2026-12-13 通话/短信视觉重做：通话空状态/通讯录卡/最近分组/圆形拨号键；短信墨绿发出+暖白收到+细线时间。改 calls,sms+css；390/1440 通过。
- 2026-12-13 联系人号码固定 520；删桌面通话预设记录（k1-k4 迁移清理、SEED.calls 置空）。改 home/contacts,calls,sms,core；390/1440 通过。
- 2026-12-13 聊天：已读不回时我的回执显示「未读」；撤回系统话可点开看原文弹层。改 chat/core.js、messages.css；自测通过。
- 2026-12-13 短信按真短信重做：去头像、顶栏联系人名+8位号码、左右分组气泡/居中时间/蓝色发出。改 home/contacts,sms + sms.css；390/1440 通过。
- 2026-12-13 相机重做：src/home/camera.js+camera.css，实时/模拟取景、导入图片、前后切换、闪光/定时/网格、预览保存/发送/备注；390/1440 自测通过。
- 2026-12-13 主线跨线：chat/core+favorites 挂载并保留 cam-* 照片（清空同时删除）；phone/chat-data 仅照片时补示例对话；发送/刷新/清空自测通过。
- 2026-12-13 聊天美化改 mochi 式分页（美化/功能/数据）；壁纸透明不压黑、小图原图直存，补铺满/位置/缩放/栏位透明度；顶栏白雾改半透明栏。文件 views/chat/index.html、chat/settings.js、css/chat/{settings,shell,topbar,composer}.css；390/1440 自测通过。
- 2026-12-13 设置页：去掉个人资料块，面板改桌面默认白；回复设置改卡片旋钮板；聊天引用块去掉竖线。文件 home/settings.*、panel.css、chat/messages.css；自测通过。
- 2026-12-13 通话/短信重做：通讯录仅联系人+拨号；语音/视频通话（按住说话、双方表情、主字卡回话）；短信单线按聊天节奏回复。改 home/contacts,calls,sms+css、index.html；390/1440 通过。
- 2026-12-13 主线：桌面设置新增回复设置（参考序字卡九项）；聊天接入节奏/已读不回/拼句/拍一拍/整条媒体/颜文字/引用/撤回；图片单张无气泡。文件 shared/reply.js、home/settings.*、chat/core.js、messages/topbar.css；逐项自测通过。
- 2026-12-13 修聊天打开闪屏：iframe load 后再显示；聊天改浅色底、去掉整屏淡入。改 index.html、chat/shell.css、home/views.css；390/1280 自测通过。
- 2026-12-13 主线：桌面「数据」补查看存储/完整备份导入导出/清空所有数据；shared store 加 v2 备份、wipeAll、media.stats；phone/manage 文案同步；自测通过。
- 2026-12-13 收藏：聊天只显示单个联系人星标；桌面收藏默认 TA；手机文案同步（chat/favorites、home/favorites、phone/apps/chat）。
- 2026-12-13 主线：拆分桌面/聊天/手机为三视图 + 一功能一文件；手机 12 应用独立；无构建；本地验证通过。
