/* yanio · 桌面：内测公告 / 内测口令 / 版号更新
   公告参考序字卡：一张纸白公告卡铺在桌面上，关掉后顶栏留「公告」小胶囊。
   版号与更新读同源 version.json（不发第三方请求）；没有服务时静默降级。 */
(function () {
  "use strict";
  const H = window.Home;
  const $ = H.$;

  /* 发版时同时改这里和根目录 version.json 的 version / build / date；
     构建号优先读入口 meta，跟三份入口与 version.json 同源，避免这里漏改后显示旧构建 */
  const APP = { version: '0.3.42', build: '20261227e', date: '2026-12-27', name: '初雪内测' };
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
      v: "0.3.42", d: "2026-12-27", name: "桌面重排与回复设置 · vchat 朋友圈与骰子 · 短信装修与音乐私信精修",
      items: [
        "桌面第二页改为：应用中心 / 联系人 / 被查岗 / 查手机 / 指南针 / 信箱 / 阅读 / 日历",
        "桌面第三页改为：统计 / 收藏 / 红包 / 礼物 / 天气 / 雪迹 / 问心 / 触碰；旧版保存的页面顺序首次升级自动回到新默认排布",
        "桌面应用「设置」改名「回复设置」：桌面图标、应用中心与各页面里的入口提示统一改用新名字",
        "桌面第二页动态主页卡去掉底部「查看我的主页 →」按钮，点整张卡片即可进入动态主页",
        "各页面里的应用名统一为小写「vchat」（桌面图标、应用中心、回复设置与动态设置）",
        "联系人昵称分层：通讯录昵称固定，所有页面都显示这个名字；在通讯录 / 短信 / 联系人里修改后全页面同步",
        "联系人详情新增「账号昵称」：聊天 / 音乐私信 / 动态私信 / vchat / qchat 五个账号各自可设昵称，只作账号资料、不覆盖通讯录固定昵称；留空恢复默认，头像仍与通讯录共用",
        "聊天 / qchat / vchat 的「+」面板新增「礼物 / 音乐 / 雪迹 / 问心 / 触碰」入口：点开直达对应完整应用，关闭应用后自动回到刚才的聊天框与联系人",
        "从聊天「+」点「音乐」打开音乐页会直接落在与该联系人的音乐私信会话",
        "从聊天「+」点「礼物」打开小小心意铺并预选当前联系人，送礼页顶部显示「返回 · 正在送给 某人」",
        "礼物送出后自动回到原聊天并发出礼物：聊天 / qchat 发送「[礼物] 礼物名 · 留言」，vchat 写回真实礼物卡片（含图标 / 名称 / 留言 / 价格）",
        "聊天「+」面板新增「拍一拍」与「表情包」入口；面板改为纯白底四列彩色图标并加深文字，夜间同步",
        "qchat 聊天「+」面板新增「礼物 / 音乐 / 雪迹 / 问心 / 触碰」，「戳一戳」改名「拍一拍」",
        "vchat 聊天「+」面板新增「骰子 / 音乐 / 雪迹 / 问心 / 触碰」；「礼物」改为打开小小心意铺选礼",
        "vchat 骰子：点「骰子」随机掷出 1–6 点并播放翻滚动画，骰子方块直接浮在聊天背景上，联系人按点数回话",
        "vchat 朋友圈顶栏随滚动切换：停在顶部透明叠在封面，上滑后变实色并显示标题「朋友圈」/ 联系人名",
        "vchat 朋友圈赞与评论收进帖子右上角「⋯」气泡菜单，点开可选「赞 / 评论」",
        "vchat 朋友圈评论改为行内展示：可点评论人名字回复，输入栏显示「回复 某人」与取消按钮",
        "vchat 朋友圈显示相对时间：刚刚 / x 分钟前 / x 小时前 / 昨天 / 前天 / 月日",
        "vchat 朋友圈长文超过约 6 行自动折叠，可点「全文 / 收起」",
        "vchat 朋友圈发布改为全屏编辑，最多 9 张图，九宫格排版统一；多图可全屏预览左右切换并显示张数",
        "vchat 朋友圈顶部出现「有 N 条新动态」提示，点击刷新并清除提示",
        "修复 vchat 朋友圈头像下半截被裁切",
        "vchat 会话列表分隔线改为 1px 实色通栏浅灰线（夜间深色），不再发虚",
        "vchat 礼物卡片重排：图标、礼物名、留言、价格分开展示不再挡字；点卡片可看详情或去小小心意铺",
        "音乐私信收口为纯聊天：列表去掉顶部大标题与提示，进入会话后合并为单一顶栏并隐藏底部导航",
        "音乐私信点歌 / 分享当前 / 邀一起听收进输入栏左下角「+」面板（分享当前、曲库选歌、一起听）",
        "音乐私信视觉精修：列表宋体与细分隔线、渐变未读，顶栏头像描边与听歌律动，气泡卡片与输入栏柔光",
        "音乐私信联系人回话改为从字卡库抽卡（主字卡 / 颜文字 / emoji / 表情包 / 图片），同一轮尽量不重复并跳过语音卡；抽到表情包 / 图片会以图片消息发出",
        "短信装修：点短信页联系人头像打开装修面板，可上传 / 移除聊天背景图并调背景遮罩 0–80%（默认 24%）",
        "短信装修：可自定义我的 / 对方气泡颜色（预设色板 + 自由取色 + 恢复默认）",
        "短信装修：引用样式可选气泡 / 竖线 / 极简（默认气泡），可分别开关引用署名（默认关）与引用缩略图（默认开）",
        "短信装修：可关闭时间与日期分隔（默认开）只保留消息气泡；「恢复默认」一键还原；桌面与手机短信同步生效",
        "随机贴纸回应只在桌面短信生效：动态私信不再自动贴纸，也不再显示贴纸；回复设置里该卡片只在统一模式与短信渠道出现",
        "短信贴纸外框改为圆角迷你气泡 + 贴合消息气泡的小尾巴，去掉悬空小圆点；emoji 与图片贴纸统一尺寸，夜间配色同步"
      ]
    },
    {
      v: "0.3.41", d: "2026-12-27", name: "vchat 朋友圈直达与表情包 · 短信顶栏与贴纸修复",
      items: [
        "vchat 底栏改为 微信 / 通讯录 / 朋友圈 / 我：去掉「发现」页，朋友圈直接作为底部标签",
        "vchat 移除视频号 / 直播 / 扫一扫 / 摇一摇 / 看一看 / 搜一搜 / 附近等未开放占位入口",
        "vchat 消息页去掉右上角冗余的搜索聊天记录图标，保留顶部搜索框",
        "vchat 会话列表分隔线改为从文字左侧内缩的浅灰细线，夜间自动换浅色线",
        "vchat 聊天「+」面板新增「表情包」与「拍一拍」入口",
        "vchat 表情面板新增「表情包」分类，可直接发送字卡库「聊天 → 表情包」里的图片；会话列表预览显示「[表情]」",
        "vchat 聊天里双击任意消息头像可拍一拍对方：动作从字卡库「拍一拍」抽取，以系统消息显示",
        "修复短信顶部栏标题被挤到左侧、和头像 / 返回键重叠：空操作位不再占位，头像 + 联系人胶囊恢复居中",
        "短信 emoji 贴纸外框统一为 44px，与透明底图片贴纸一样饱满",
        "修复长按消息弹出菜单后，紧接着点菜单项 / 发送键 / 其他消息会被误吞点击的问题",
        "收藏页不再显示已撤回的音乐私信消息，空状态与说明补齐聊天 / 短信 / 动态私信 / qchat / vchat / 音乐私信来源"
      ]
    },
    {
      v: "0.3.40", d: "2026-12-27", name: "红包 / 礼物 / 天气 / 应用中心上线 · 联系人六账号中心、信箱设置与多框消息操作",
      items: [
        "桌面第三页去掉顶部「慢慢记」纸页卡，改为直接展示应用宫格",
        "桌面第三页新增「红包」应用：汇总聊天 / qchat / vchat 里发出的红包与收到的红包，可按全部记录 / 我发出的 / 收到的 / 联系人红包查看，点记录或联系人可看详情并跳回来源应用",
        "「红包」应用新增「全部余额」页：一页查看礼物铺余额、红包往来、通话话费、vchat 亲属卡、斗地主欢乐豆与大富翁现金",
        "桌面第三页新增「礼物」应用（小小心意铺）：支持 9 个分类（花与星 / 热乎的 / 甜一口 / 桌面 / 出门 / 夜里 / 陪伴 / 手写 / 娱乐）与搜索，看详情写留言送给联系人，送出后 TA 会在片刻后收下并回一句",
        "礼物铺「我的手作」可上架自定义礼物：最多 30 件，可配图、选分类、写想说的话，也可下架；「礼物册」汇总送出的、收到的与 vchat 礼物消息",
        "礼物铺心意币仅在本机模拟：初始 ¥520，可点「添一点」充值，不会产生真实交易",
        "桌面第三页新增「天气」应用：展示当前天气、未来 12 小时逐时与 7 日预报；城市与桌面天气小组件共用并可切换，断网时自动用本地模拟兜底",
        "桌面第三页新增「应用中心」：列出全部桌面应用，可搜索、卸载 / 重新下载，也支持「恢复全部应用」",
        "应用中心卸载后桌面图标、底栏入口与相关小组件隐藏，无法打开，联系人也不会再触发该应用；应用数据会保留，重新下载即可恢复",
        "桌面第四页「大富翁」图标重画为骰子 + 小房子，26 / 58px 与夜间都可辨认",
        "桌面第二页「联系人」重做为六账号中心：每位联系人对应聊天 / 短信 / 音乐私信 / 动态私信 / vchat / qchat 六个账号，列表卡片显示各账号是否开通与总未读",
        "联系人详情页按账号展示最近消息与未读，可一键打开对应聊天；在这里新建联系人会同时开通六个账号，旧联系人缺账号可一键补全",
        "信箱顶栏右上角新增设置齿轮：按联系人设置回信概率、回信延迟、主动来信开关 / 概率 / 间隔，设置页可切换联系人",
        "信箱设置补全并对齐言字卡 / mochi：字卡条数 1–999、拼接随机标点、颜文字 / emoji、主动写信每天最多 0–99 封（0＝不再主动寄）、主动概率、主动间隔 1–1440 分钟、回信概率、回信最快 / 最慢分钟、夹表情包 / 图片开关与夹图张数 0–9 张，设置立即作用到生成的信件与夹图",
        "信箱新增 TA 主动来信与「未回信」状态：寄出的信没命中回信概率会标「未回信」，可点「让 TA 回信」强制回信；主动来信到点按每日上限与概率生成未读来信",
        "vchat 聊天里联系人回话改为从字卡库抽卡（主字卡 / 颜文字 / emoji / 表情包 / 图片 / 语音）：自行添加的主字卡优先，没有时回落到内置 reply.* 回话卡，字卡库为空才用内置兜底话术",
        "vchat 联系人抽到语音字卡会发语音条，可点击播放音频；抽到表情包 / 图片会以图片消息发出",
        "vchat 底栏新增「发现」页：朋友圈（有新动态显示红点）/ 视频号 / 直播 / 扫一扫 / 摇一摇 / 看一看 / 搜一搜 / 附近入口，未开放项保留占位页",
        "vchat 首页改为常驻搜索栏并去掉左上星标；资料与设置页分组重排",
        "vchat 新增「深色模式」（跟随全站夜间 / 单独开启 / 关闭）、「字体大小」（0.9–1.3 倍，调整聊天气泡、会话列表与输入框）与「聊天背景」（全部聊天或按单个聊天分别设置）",
        "vchat 聊天视觉优化：灰底气泡、字号与输入栏，加号与表情面板改为「最近 + 表情 / 手势 / 爱心 / 生活 / 动物」分组，语音条宽度、单图比例与进入聊天的推入转场",
        "vchat 未读：跨页转发回显自己的消息不再计未读；未读角标从头像移到会话行右侧",
        "vchat 新增消息长按 / 右键菜单：引用（输入栏显示引用条）、复制、朗读、转发到聊天、收藏、存相册、多选、撤回、删除；撤回后显示「撤回了一条消息」",
        "qchat 会话列表分组标题改为轻量小标题（置顶前加图钉、去掉整条灰底），并移除底部页签切换的淡入位移动画",
        "qchat 会话未读数字改到右侧时间下方（不再压住头像）；跨页转发回显自己的消息不再计未读",
        "qchat 表情面板只保留表情 / 颜文字 / 表情包（去掉字卡页），网格列宽修正防长文本裁切，再点表情键可收起；点击聊天空白处可关闭底部面板",
        "qchat 消息长按菜单补齐朗读、转发到聊天、收藏（消息旁星标）、存相册、多选、撤回、删除；多选后底部可批量收藏 / 删除",
        "qchat 消息气泡动画只给新增消息播放，重绘不再全量重播；底部页签切换不再闪屏",
        "短信 / 动态私信长按 / 右键菜单补齐「存相册、多选、撤回、删除」，引用 / 复制 / 朗读 / 收藏 / 转发继续保留；多选后底部可批量收藏 / 删除",
        "音乐私信新增长按 / 右键菜单：引用回复（输入栏显示引用条与取消）、复制、朗读、转发到聊天、收藏（消息旁星标）、存相册、多选、撤回、删除",
        "音乐私信文字消息气泡在开启 MiniMax 时可点朗读键；新消息单独播入场动画，同页点击重绘不再闪",
        "桌面「收藏」新增汇总 qchat / vchat / 音乐私信里收藏的消息（带联系人与来源），可从收藏直接跳回原应用会话；在收藏取消会同步取消原消息收藏",
        "短信贴纸改为每条消息只贴一枚：再贴替换、同枚取消；旧数据多枚只显示最后贴上的那枚；TA 随机贴纸回应遇到已有贴纸会跳过",
        "短信贴纸面板只读字卡库「短信贴纸」分类（不再读 emoji 分类）：该分类可切换添加单个 emoji 或透明底图片，emoji 只收一个（多 emoji / 夹文字会被拒绝）；上传图片保留透明通道",
        "短信贴纸面板修点已有贴纸不开面板的问题；面板只显示单个 emoji 与上传的透明底图片",
        "修复 Windows 下大 emoji 自带灰色方块阴影：去掉短信 / 动态私信 / 聊天大表情的 drop-shadow 滤镜",
        "手机端弹键盘时输入栏紧贴键盘，不再多出地址栏高度的空白（可视区与布局基线解耦，避免地址栏差误算进键盘让位）",
        "安卓 Chrome 键盘上方不再出现自动填充白条：触屏动态生成的 text / password 输入统一转为 search 类型，密码框仍保持圆点遮挡",
        "短信顶栏收紧：桌面 / 手机顶栏 96 / 90 → 72px、头像 50 → 42px、状态栏 44 → 36px，去掉顶部多余空隙",
        "桌面第一页留言卡小组件照片改为完全独立，不再自动跟随头像 / 昵称库；选择面板新增「从头像库选」显式应用",
        "非真全屏时面板状态栏只在桌面显示，进入其他页面隐藏，避免与手机原生顶部栏叠成两条；真全屏时恢复显示",
        "阅读器打开时不再闪一下：入场动画每次打开只播一次首帧；音乐页内点击不再整页闪一下，切页动画只在真正换页时播一次",
        "存储页与备份提醒补上礼物、应用中心的新数据键",
        "vchat 消息页会话列表改为与微信灰底同色（去掉白条底和顶栏 / 搜索区分隔线），行间改用浅灰分隔",
        "跨页转发回显自己的消息在聊天 / 短信 / 动态私信 / 音乐私信同样不再计未读"
      ]
    },
    {
      v: "0.3.39", d: "2026-12-27", name: "迷宫与飞行棋重做、聊天真实语音与红包 · 音乐会员曲移除与回复节奏",
      items: [
        "桌面第四页「迷宫」重做为双人合作房间：创建房间后邀请通讯录联系人（TA 按概率同意 / 婉拒，婉拒后可点「再邀一次」或「换下」），两个人都走到中央出口即逃出成功",
        "迷宫地图改为三档：小径 15×15 / 回廊 21×21（默认）/ 深宫 25×25，带 3×3、5×5 空厅与环路，可在房间页切换",
        "迷宫 TA 会自己按最短路找出口（岔路偶尔绕行）；TA 走过一步后可点「申请接管 TA」——同意后用方向键 / WASD / 滑动或点相邻格带 TA 走，随时可点「还回 TA 自己走」；被婉拒约 3 秒后可再申请",
        "迷宫界面改为纸白视觉：棋盘、玩家卡、状态、房间动态、接管条与结果弹层统一纸卡风格；退出重进会续房间与当前对局",
        "聊天语音输入改为真实麦克风录音：按住说话、上滑取消、松开发送，录到的音频存本机，刷新后仍可播放",
        "语音没录到声音 / 麦克风被拒绝或不可用时给出提示并放弃发送，不再生成只有波形的空白语音；旧的无音频语音记录标为「语音文件已丢失」，播放只播真实录音",
        "手机内嵌聊天与梦角手机聊天补上麦克风权限，可在查手机 → 聊天里按住录真实语音",
        "聊天输入栏「+」新增红包：点「红包」填写金额（0.01–2000，默认 5.20，可选 5.20 / 6.66 / 8.88 / 13.14 / 52.00）与祝福语（默认「恭喜发财，大吉大利」，最多 30 字）后发送",
        "红包发出后显示朱红红包卡，TA 约 1.2–2.8 秒后自动领取并更新为「已领取」；收到 TA 的红包点卡片弹出「拆红包」，点「拆开红包」后显示金额与祝福语（金额仅界面模拟，不产生真实交易）",
        "在聊天里提到「红包」时，TA 有 85% 概率回发一个随机金额 / 祝福语的红包卡片，等你手动拆开",
        "聊天「+」按钮改为白玻璃墨色图标，展开时旋转 45° 并高亮",
        "音乐导入面板新增勾选「移除会员音乐」（默认开启）：粘贴链接 / 歌单 / 播客电台导入时检测并跳过会员 / 付费 / 无法免费播放的歌曲",
        "音乐曲库栏新增「移除会员音乐」按钮：一键检测当前网易云歌曲，列出会员 / 无法免费播放的数量，确认后从曲库、歌单、收藏与播放队列一起移除",
        "修复会员歌曲仍能完整播放：播放只走网易云官方免费外链，会员 / 付费曲不播放并提示到官方网易云收听",
        "查手机 → 短信页隐藏右上角「×」（底部横条已负责退出），顶栏头像与姓名居中，搜索键与左侧返回键左右对称",
        "桌面第二页删除「联系人收藏」卡；「动态主页卡」在上、「向日葵卡」在下改为上下通栏叠放，两张卡整体高度与第一页顶部对齐",
        "设置 → 回复 → 回复节奏的「分开设置」新增 qchat / vchat / 音乐私信三个渠道，可分别调等待时长（1–600 秒）与一轮最多（1–5 条）；首次切开会复制当前统一值，其余回复规则仍在各自应用内",
        "vchat 朋友圈默认封面去掉斜向白线纹理，浅色与夜间同步简化",
        "qchat「我的」页列表新增「装扮」入口，与侧边栏 / 加号菜单里的入口保持一致",
        "修复主题画板跨标签页 / 切换联系人同步：主题与画布会实时跟随，雪迹拖入底栏后仍随主题改名",
        "修复装修重建后动态应用名丢失，以及非雪地主题的图案计数与首页导航标签不同步",
        "无障碍补齐：通讯录存储卡片补上存储标签，相机开关与分类补 aria-label 朗读标签",
        "桌面第四页「飞行棋」重做为房间玩法：大厅可开房间，邀请通讯录联系人（同意 / 婉拒，婉拒后可再邀或换人）或点「随机路人补位」，最多 4 人同桌（你 + 3 位）；退出重进会续房间与当前对局",
        "飞行棋重画棋盘与整套界面：大厅、房间 / 邀请弹层、14×14 棋盘（外圈 52 格 / 四色机场与归航道）、玩家卡、对局动态、规则与结果弹层，适配夜间与小屏",
        "飞行棋结算新增「发到聊天」：把房间号、胜负与双方到家飞机数发到和房间内联系人的聊天",
        "qchat「我的」页移除底部「设置 / 夜间」按钮行：设置入口保留右上角齿轮，夜间模式统一由控制中心全站开关控制",
        "qchat / vchat 聊天页右上角菜单新增「修改昵称和头像」：弹窗可改昵称（最多 16 字）、上传 / 恢复默认头像，保存后同步桌面通讯录（聊天 / 短信 / 查手机共用）"
      ]
    },
    {
      v: "0.3.38", d: "2026-12-27", name: "动态跨平台：vchat 朋友圈 / qchat 动态设置与截图雪迹去向",
      items: [
        "设置 → 动态新增「vchat 朋友圈」：可开关 TA 自动发朋友圈，调整发圈概率（默认 30%）、每天上限（默认 2 条）、发圈间隔与歇一歇、发动态/聊天字卡来源概率、配图概率与张数，以及点赞 / 评论 / 回复评论概率，并可立刻试发一条",
        "设置 → 动态新增「qchat 动态」：可开关 TA 自动发说说，调整发圈概率、每天上限、间隔、字卡与配图概率、点赞评论回评概率，并可立刻试发一条",
        "设置 → 动态新增「截图发到哪些地方（权限 + 概率）」：站内动态默认开启 100%，vchat 朋友圈 / qchat 动态各有独立权限开关与概率（默认关闭 25%），截图可同时发到多个平台",
        "设置 → 动态的「TA 会截图」新增 vchat 聊天与 qchat 聊天来源概率（默认 8%）；在 vchat / qchat 聊天里发出文字消息也会按概率被 TA 截图",
        "发到 vchat 朋友圈 / qchat 动态的截图改为原生聊天截图卡展示（不再是普通图片帖），并保留配文与追加图片",
        "设置 → 动态新增「雪迹图片发到动态平台」：站内动态 / vchat 朋友圈 / qchat 动态各有权限开关与概率，和 设置 → 查岗 → 雪迹作品外发与提醒 读写同一份设置",
        "设置 → 聊天框 明确区分「雪迹发送（聊天框）」与动态平台去向，并新增「去动态设置」入口",
        "qchat 动态点赞名单改为显示真实点赞联系人（此前为占位名字）；我的说说被点赞时会保存点赞人",
        "qchat 已有联系人自动说说时会隐藏该联系人原来的固定好友动态，避免同一天出现两套动态",
        "雪迹作品发到 vchat 朋友圈 / qchat 动态后也会按「自己追加评论」概率追加评论",
        "删除联系人时同步清理 vchat 朋友圈里该联系人的动态与评论",
        "qchat 动态相关系统通知来源标签改为「qchat 动态」"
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
