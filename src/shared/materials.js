/* yanio · 内置素材库 + TXT / 图片导入 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const S = Y.store;

  const M = {};

  /* ============================================================
     内置字卡。全部可被用户导入的素材追加，不覆盖。
     ============================================================ */
  const DEF = {
    /* 聊天回复字卡：按关键词/时段分类，用户自行添加的会追加进对应池 */
    reply: {
      '晚安': ['晚安。', '去睡吧，我把灯关了。', '做个好梦，明天见。', '嗯，早点睡。别又躺着刷手机。', '晚安。今天辛苦了。', '早点睡。', '梦里见。', '灯我给你留着。', '明天再说也可以。', '睡吧，我在。'],
      '早安': ['早。', '醒了就好。', '今天也要吃点东西再出门。', '早，外面有风。'],
      '吃饭': ['吃了吗？', '别只喝咖啡。', '去吃点热的。', '我这边也刚吃完。', '想吃什么，我记一下。', '吃了吗。', '楼下那家还开着。', '给你留了热的。', '记得吃饱。', '去吃点东西。'],
      '累了': ['那就先歇一会儿。', '不用硬撑，慢慢来。', '忙完记得吃点东西。', '今天先到这里吧。', '我在，不着急。', '累了就歇一会儿。'],
      '想你': ['嗯，我知道。', '我也想你。', '说这种话，我会当真的。', '那就多想一会儿。', '……你再说一遍。', '今天也想过你。', '你在，我就在。', '再靠近一点。', '别走太远。', '有点想见你。'],
      '天气': ['记得加衣服。', '我这边也降温了。', '出门带伞。', '风大，别站在外面。', '窗外又下雪了。', '风比昨天大。', '路上慢一点。', '雪落在窗台上。', '天色暗得早。', '回来暖一暖。'],
      '照片': ['这张我喜欢。', '再发一张。', '你拍的都好看。', '存下来了。', '好看。', '拍得真好。', '这张像你。', '我也看到了。', '再多发一张。'],
      '工作': ['还顺利吗？', '别把所有事都揽下来。', '开完会就歇一会儿。', '那件事处理完了吗？', '先把手头的事做完。', '别跟自己较劲。', '我等你。', '下班再说。', '不差这一会儿。'],
      '闲聊': ['在看窗外。', '刚忙完，正想找你。', '没干什么，等你消息。', '在听歌。', '刚刚在想事情。'],
      '感谢': ['不用谢。', '跟我说这个干嘛。', '嗯。'],
      '笑': ['有那么好笑吗。', '你笑起来我这边都能听见。', '好，那就多笑一会儿。'],
      '难过': ['怎么了？', '先别急，慢慢说。', '我在。', '要是不想说，就先不说。', '不开心就说出来。', '我在听。', '不用一个人扛。', '先深呼吸。', '会好一点的。', '我陪着你。'],
      '疑问': ['嗯？', '在的。', '你说。', '我想想。'],
      '清晨问候': ['早。', '今天醒得挺早。', '外面有点凉，出门加件衣服。', '吃早饭了吗？'],
      '中午问候': ['吃了吗？', '中午别对付。', '在忙什么？', '歇一会儿吧。'],
      '下午问候': ['下午好。', '刚忙完一阵。', '今天还顺利吗？', '有点想你了。'],
      '晚上问候': ['今天怎么样？', '吃饭了吗？', '刚到家。', '晚上有什么安排？'],
      '深夜问候': ['还没睡？', '这个点该休息了。', '怎么了，睡不着？', '我陪你一会儿。'],
      '通用': ['嗯，我在。', '然后呢？', '你说。', '我刚还在想你怎么没消息。', '今天怎么样？', '我在听。', '好。', '这样啊。', '那挺好的。', '不用急，慢慢说。', '我听着。', '我在。', '慢慢说，不着急。', '把今天记下来。', '一天一页，慢慢写。', '想到就随手记。', '写下来的不会丢。', '日子会自己翻页。', '不赶，慢慢来。', '记得吃点东西。', '别熬太晚。', '出门加件衣服。', '手冷就揣兜里。', '今晚早点睡。', '照顾好自己。', '今天也要好好吃饭，别让我担心。', '降温了，出门记得多穿一件。', '忙完这阵子，我们出去走走吧。', '看到这条的时候，记得抬头看看天。', '没什么事，就是想和你说一声晚安。'],
      '导入': []
    },

    unsent: {
      '想对你说': [
        '刚才突然想起一件事。',
        '有句话想跟你说，打好字又删了。',
        '今天看到一样东西，第一反应是你会喜欢。',
        '其实我挺想你的，就是没说。',
        '你上次说的那件事，我一直记着。',
        '别太累了，真的。',
        '有些话等见面再说吧。',
        '刚才想问你吃饭没有，又怕你在忙。',
        '算了，等见面再说吧。',
        '其实刚刚想说，别太累了。',
        '刚才那句话，我咽回去了。'
      ],
      '没来得及发': [
        '刚刚路过一家店，想起你说过的话。',
        '有件事想告诉你，一忙就忘了。',
        '今天风很大，记得关窗。',
        '我刚看到你的消息，回得有点晚。',
        '照片拍好了，一直没发出去。',
        '想说晚安，结果先睡着了。',
        '刚才想问你吃饭没有。',
        '刚看到你的消息，回得有点晚。',
        '挂了电话才想起要问你。'
      ],
      '编辑中': [
        '你今天…',
        '那个，我想问…',
        '其实我一直觉得…',
        '如果哪天有空的话…',
        '有件事不知道该不该说…'
      ]
    },

    /* 查手机 · 已读不回原因：聊天静默事件池（用户侧文案 = text，联系人手机侧 = ta；block 为真信号阻挡） */
    readno: {
      '已读不回原因': [
        { ev: 'unread', text: '对方未读', ta: '消息已读 · 暂未回复' },
        { ev: 'unseen', text: '对方还没有看到', ta: '这条消息暂未被查看' },
        { ev: 'quiet', text: '那头安静了下来', ta: '聊天安静了一会儿' },
        { ev: 'busy', text: '对方正忙 · 晚点再看', ta: '暂时没有回复 · 晚点再看' },
        { ev: 'away', text: '对方暂时离开了', ta: '聊天窗口暂时安静着' },
        { ev: 'dnd', text: '消息到达时对方在免打扰', ta: '免打扰时段 · 消息暂未提醒' },
        { ev: 'pause', text: '回复在路上慢了一拍', ta: '字卡翻页停了一下 · 稍后再回' },
        { ev: 'alone', text: '字卡没抽到合适的 · 稍后再看', ta: '这一轮字卡没抽到合适的回复' },
        { ev: 'draw', text: '这一轮字卡还没抽出来', ta: '字卡抽取慢了半拍 · 回复稍后到' },
        { ev: 'deck', text: '字卡库翻页中 · 等一下', ta: '字卡库翻页中 · 暂未抽出回复' },
        { ev: 'door', text: '消息在门口停了一会儿', ta: '消息到达时卡了一下' },
        { ev: 'think', text: '对方正在想怎么回复 · 等一下', ta: '正在想怎么回复这条消息…' },
        { ev: 'draft', text: '对方打了几个字又删掉了', ta: '打了几个字 · 又删掉了' },
        { ev: 'reread', text: '对方又看了一遍你的消息', ta: '重读了一遍这条消息 · 正在想怎么回' },
        { ev: 'cardthink', text: '字卡还在斟酌 · 不是不想回', ta: '字卡斟酌中 · 不是不回' },
        { ev: 'blocked', text: '消息被阻挡 · 需要静心等待', ta: '信号被阻挡 · 一条消息暂未送达', block: true },
        { ev: 'barrier', text: '消息被信号拦下 · 稍后再试', ta: '信号传输中断 · 有一条消息暂存门外', block: true },
        { ev: 'wifi', text: '信号掉了 · 消息还没送出去', ta: '网络波动 · 一条消息被挡在半路', block: true },
        { ev: 'jam', text: '消息卡在半路 · 等待信号恢复', ta: '信号受到干扰 · 一条消息未送达', block: true },
        { ev: 'blind', text: '对方好像进了信号盲区', ta: '信号盲区 · 有消息暂存在门外', block: true }
      ]
    },

    search: {
      '日常': ['明天天气', '降温穿什么', '附近还开着的店', '晚上吃什么不容易胖', '地铁末班车几点', '怎么快速入睡', '房间太干怎么办', '感冒了能不能喝咖啡', '怎么把消息回得自然一点', '一个人吃饭能吃什么', '周末早起可以做什么', '手机相册怎么整理'],
      '兴趣': ['老电影推荐', '适合一个人玩的游戏', '最近有什么新书', '吉他入门要练多久', '城市里安静的咖啡馆', '黑白摄影怎么构图', '值得反复听的专辑', '手工皮具入门', '适合两个人看的电影', '旧相机怎么挑', '手冲咖啡和水温', '可以一起做的小手工', '适合散步的路线'],
      '好奇': ['猫为什么喜欢纸箱', '人为什么会打哈欠', '雪花的形状有几种', '为什么旧书有味道', '深海里的鱼怎么发光', '月亮为什么跟着人走', '梦里的时间是不是更慢', '人为什么会在意已读', '为什么会反复看一段聊天', '梦到一个人代表什么', '心跳加快是喜欢吗', '人为什么会反复看同一个人的聊天记录'],
      '生活': ['衬衫领口怎么洗干净', '行李箱轮子怎么保养', '租房合同要注意什么', '怎么给植物换盆', '手机电池怎么保养', '周末去哪里人少', '厨房油污怎么清理', '第一次去对方家带什么', '怎么把房间布置得暖一点', '礼物包装怎么包', '拍照怎么显得自然', '聊天冷场了怎么办'],
      '关于你': ['她说过喜欢的那家店', '怎么挑一支不挑人的口红', '适合放在桌上的小礼物', '对方心情不好怎么安慰', '第一次一起旅行去哪里', '她喜欢的乐队最近有演出吗', '生日礼物 实用 不敷衍', '她喜欢的花是什么', '怎么记住她说过的细节', '她最近在听什么歌', '怎么陪她度过低落的时候', '她说过想去的地方', '她喜欢什么样的天气', '喜欢一个人 会有什么表现', '怎么知道对方是不是也在等消息']
    },

    /* 顶部栏字卡：聊天状态 + 心情。和聊天回复字卡分开，单独随机。 */
    status: {
      '聊天状态': [
        { text: '在线', tone: 'online', weight: 50 },
        { text: '刚刚在线', tone: 'justnow', weight: 5 },
        { text: '正在上线', tone: 'connecting', weight: 0 },
        { text: '重新连接中', tone: 'connecting', weight: 0 },
        { text: '忙碌', tone: 'busy', weight: 10 },
        { text: '请勿打扰', tone: 'dnd', weight: 5 },
        { text: '暂时离开', tone: 'away', weight: 10 },
        { text: '稍后回复', tone: 'later', weight: 5 },
        { text: '休息中', tone: 'rest', weight: 8 },
        { text: '隐身', tone: 'invisible', weight: 3 },
        { text: '离线', tone: 'offline', weight: 4 }
      ],
      '心情': [
        { text: '开心', emoji: '😊', group: '开心愉快' },
        { text: '高兴', emoji: '😄', group: '开心愉快' },
        { text: '愉快', emoji: '🥰', group: '开心愉快' },
        { text: '兴奋', emoji: '🤩', group: '开心愉快' },
        { text: '快乐', emoji: '😆', group: '开心愉快' },
        { text: '满足', emoji: '💕', group: '开心愉快' },
        { text: '惊喜', emoji: '🎉', group: '开心愉快' },
        { text: '幸福', emoji: '☀️', group: '开心愉快' },
        { text: '心动', emoji: '💗', group: '甜蜜心动' },
        { text: '甜蜜', emoji: '🥰', group: '甜蜜心动' },
        { text: '害羞', emoji: '☺️', group: '甜蜜心动' },
        { text: '想念', emoji: '💭', group: '甜蜜心动' },
        { text: '期待', emoji: '💓', group: '甜蜜心动' },
        { text: '温柔', emoji: '💞', group: '甜蜜心动' },
        { text: '眷恋', emoji: '❤️', group: '甜蜜心动' },
        { text: '爱意满满', emoji: '💘', group: '甜蜜心动' },
        { text: '平静', emoji: '😌', group: '平静放松' },
        { text: '安心', emoji: '🌷', group: '平静放松' },
        { text: '放松', emoji: '🍃', group: '平静放松' },
        { text: '悠闲', emoji: '☕', group: '平静放松' },
        { text: '慵懒', emoji: '💤', group: '平静放松' },
        { text: '惬意', emoji: '🌤️', group: '平静放松' },
        { text: '宁静', emoji: '🤍', group: '平静放松' },
        { text: '安稳', emoji: '🌙', group: '平静放松' },
        { text: '调皮', emoji: '😏', group: '活泼有趣' },
        { text: '活跃', emoji: '⚡', group: '活泼有趣' },
        { text: '好奇', emoji: '🤔', group: '活泼有趣' },
        { text: '兴致勃勃', emoji: '✨', group: '活泼有趣' },
        { text: '淘气', emoji: '😜', group: '活泼有趣' },
        { text: '得意', emoji: '😎', group: '活泼有趣' },
        { text: '俏皮', emoji: '🐾', group: '活泼有趣' },
        { text: '精神不错', emoji: '🌟', group: '活泼有趣' },
        { text: '失落', emoji: '😔', group: '低落情绪' },
        { text: '难过', emoji: '😢', group: '低落情绪' },
        { text: '委屈', emoji: '🥺', group: '低落情绪' },
        { text: '低落', emoji: '🌧️', group: '低落情绪' },
        { text: '郁闷', emoji: '😕', group: '低落情绪' },
        { text: '惆怅', emoji: '🌫️', group: '低落情绪' },
        { text: '伤心', emoji: '💧', group: '低落情绪' },
        { text: '孤单', emoji: '🫥', group: '低落情绪' },
        { text: '疲惫', emoji: '😴', group: '疲惫状态' },
        { text: '困倦', emoji: '🥱', group: '疲惫状态' },
        { text: '想睡', emoji: '💤', group: '疲惫状态' },
        { text: '没精神', emoji: '😪', group: '疲惫状态' },
        { text: '懒洋洋', emoji: '🛌', group: '疲惫状态' },
        { text: '迷迷糊糊', emoji: '😵', group: '疲惫状态' },
        { text: '有些累', emoji: '🌙', group: '疲惫状态' },
        { text: '紧张', emoji: '😳', group: '其他情绪' },
        { text: '害羞', emoji: '🙈', group: '其他情绪' },
        { text: '犹豫', emoji: '🤷', group: '其他情绪' },
        { text: '惊讶', emoji: '😮', group: '其他情绪' },
        { text: '无聊', emoji: '😑', group: '其他情绪' },
        { text: '发呆', emoji: '🫧', group: '其他情绪' },
        { text: '烦躁', emoji: '😣', group: '其他情绪' },
        { text: '专注', emoji: '📖', group: '其他情绪' }
      ]
    },

    /* 从 mochi / 言字卡 / 序字卡导入的字卡，按原格式分类 */
    import: {
      '主字卡': [],
      '颜文字': [
        { text: '(｡･ω･｡)', group: '常用', system: true },
        { text: '(￣▽￣)', group: '常用', system: true },
        { text: '(*/ω＼*)', group: '常用', system: true },
        { text: '(・ω・)', group: '常用', system: true },
        { text: '(｡ì _ í｡)', group: '常用', system: true },
        { text: '(´-ω-`)', group: '常用', system: true },
        { text: '(๑•̀ㅂ•́)و✧', group: '常用', system: true },
        { text: '(´,,•ω•,,)', group: '常用', system: true },
        { text: '(๑>؂<๑)', group: '常用', system: true },
        { text: '(۶•̀ᴗ•́)۶', group: '常用', system: true },
        { text: '（´▽｀）', group: '常用', system: true }
      ],
      'emoji': [
        { text: '😊', group: '常用', system: true },
        { text: '🥰', group: '常用', system: true },
        { text: '😳', group: '常用', system: true },
        { text: '🥺', group: '常用', system: true },
        { text: '😴', group: '常用', system: true },
        { text: '😭', group: '常用', system: true },
        { text: '😏', group: '常用', system: true },
        { text: '🤔', group: '常用', system: true },
        { text: '😮', group: '常用', system: true },
        { text: '😌', group: '常用', system: true },
        { text: '😆', group: '常用', system: true },
        { text: '🙈', group: '常用', system: true },
        { text: '😤', group: '常用', system: true },
        { text: '🫠', group: '常用', system: true },
        { text: '😵‍💫', group: '常用', system: true },
        { text: '🤍', group: '常用', system: true },
        { text: '🐈', group: '小猫', system: true },
        { text: '🐈‍⬛', group: '小猫', system: true },
        { text: '😺', group: '小猫', system: true },
        { text: '😻', group: '小猫', system: true },
        { text: '🐾', group: '小猫', system: true },
        { text: '🐟', group: '小猫', system: true },
        { text: '🪿', group: '小猫', system: true },
        { text: '🫧', group: '小猫', system: true },
        { text: '🌙', group: '小猫', system: true },
        { text: '🎀', group: '小猫', system: true },
        { text: '🧶', group: '小猫', system: true },
        { text: '⭐️', group: '夜晚', system: true },
        { text: '☁️', group: '夜晚', system: true },
        { text: '❄️', group: '夜晚', system: true },
        { text: '🍂', group: '夜晚', system: true },
        { text: '☕️', group: '夜晚', system: true },
        { text: '💭', group: '夜晚', system: true },
        { text: '🌿', group: '夜晚', system: true },
        { text: '🕯️', group: '夜晚', system: true },
        { text: '✨', group: '夜晚', system: true },
        { text: '🌤️', group: '夜晚', system: true },
        { text: '📖', group: '夜晚', system: true }
      ],
      /* 接龙字卡：首字接上一张尾字，词库保证每张卡都能继续接下去 */
      '接龙': [
        '爱心', '心情', '情书', '书包', '包子', '子女', '女儿', '儿童', '童话', '话语', '语言', '言语', '语文', '文明', '明天', '天空',
        '空气', '气球', '球场', '场地', '地上', '上学', '学校', '校园', '园丁', '丁香', '香水', '水滴', '滴答', '答案', '案头', '头发',
        '发现', '现在', '在意', '意思', '思念', '念头', '头等', '等车', '见面', '面包', '包车', '车轮', '轮船', '船长', '长大', '大海',
        '海浪', '浪花', '花园', '园林', '林子', '子弹', '弹琴', '琴声', '声音', '音乐', '乐趣', '趣味', '味道', '道路', '路口', '口红',
        '红尘', '尘土', '土星', '星星', '星光', '光阴', '阴阳', '阳光', '光明', '明月', '月亮', '亮光', '光年', '年轮', '轮流', '流水',
        '水果', '果园', '园地', '地方', '方向', '向往', '往事', '事实', '实在', '安静', '静音', '安全', '全球', '温柔', '柔光', '白天',
        '白云', '云海', '纸船', '雨水', '雨天', '雨夜', '夜晚', '晚上', '晚安', '安心', '心里', '里面', '心愿', '愿意', '意料', '料理',
        '人生', '生活', '活动', '动物', '物理', '理想', '想象', '象牙', '牙齿', '齿轮', '日光', '光景', '景色', '色彩', '彩色', '画笔',
        '笔记', '记下', '看见', '下雨', '下雪', '雪白', '白纸', '诗人', '画家', '回家', '家庭', '庭院', '院子', '子夜', '夜色', '色温',
        '温暖', '暖气', '气候', '候鸟', '鸟语', '语速', '速度', '度过', '过去', '去年', '年轻', '轻松', '松树', '树林', '林木', '木头',
        '头晕', '晕开', '开心', '心爱', '爱意', '意会', '会面'
      ],
      /* 表情包只放用户自己上传的图；系统 emoji 预设留在 emoji 分类里 */
      '表情包': [],
      /* 卡是一句动作（不带主语），发出去时按谁拍的现拼主语与名字（对齐序字卡） */
      '拍一拍': [
        { text: '拍了拍你的头', group: '常用', system: true },
        { text: '拍了拍你的肩膀', group: '常用', system: true },
        { text: '拍了拍你的背，说慢点', group: '常用', system: true },
        { text: '碰了碰你的手背', group: '常用', system: true },
        { text: '按了按你的指尖', group: '常用', system: true },
        { text: '拽了拽你的衣角', group: '常用', system: true },
        { text: '戳了戳你的胳膊', group: '常用', system: true },
        { text: '摸了摸你的头发', group: '常用', system: true },
        { text: '揉了揉你的耳朵', group: '常用', system: true },
        { text: '弹了弹你的脑门', group: '常用', system: true },
        { text: '勾了勾你的手指', group: '常用', system: true },
        { text: '把落在你肩上的一点灰拂掉了', group: '常用', system: true }
      ],
      /* 触碰动作字卡：桌面「触碰」应用的动作来源，独立分类；可单独开关 / 自行添加 */
      '触碰动作': [
        { text: '摸摸头', actionId: 'pat', group: '常用', system: true },
        { text: '牵牵手', actionId: 'hand', group: '常用', system: true },
        { text: '抱一下', actionId: 'hug', group: '常用', system: true },
        { text: '戳脸颊', actionId: 'cheek', group: '常用', system: true },
        { text: '拍拍肩', actionId: 'shoulder', group: '常用', system: true },
        { text: '靠肩膀', actionId: 'lean', group: '常用', system: true },
        { text: '揉头发', actionId: 'hair', group: '常用', system: true },
        { text: '碰指尖', actionId: 'fingertip', group: '常用', system: true },
        { text: '理衣领', actionId: 'collar', group: '常用', system: true },
        { text: '披外套', actionId: 'coat', group: '常用', system: true },
        { text: '递热饮', actionId: 'tea', group: '常用', system: true },
        { text: '拉勾', actionId: 'pinky', group: '常用', system: true },
        { text: '挥挥手', actionId: 'wave', group: '小互动', system: true },
        { text: '击个掌', actionId: 'highfive', group: '小互动', system: true },
        { text: '碰碰拳', actionId: 'fistbump', group: '小互动', system: true },
        { text: '弹脑门', actionId: 'bonk', group: '小互动', system: true },
        { text: '刮鼻子', actionId: 'nose', group: '小互动', system: true },
        { text: '拍合照', actionId: 'photo', group: '小互动', system: true },
        { text: '说悄悄话', actionId: 'whisper', group: '小互动', system: true },
        { text: '竖拇指', actionId: 'thumb', group: '小互动', system: true },
        { text: '拽袖口', actionId: 'sleeve', group: '亲近', system: true },
        { text: '别头发', actionId: 'hairpin', group: '亲近', system: true },
        { text: '揉耳朵', actionId: 'ear', group: '亲近', system: true },
        { text: '捧捧脸', actionId: 'face', group: '亲近', system: true },
        { text: '拍拍背', actionId: 'back', group: '亲近', system: true },
        { text: '挽手臂', actionId: 'arm', group: '亲近', system: true },
        { text: '盖毯子', actionId: 'blanket', group: '照顾', system: true },
        { text: '围围巾', actionId: 'scarf', group: '照顾', system: true },
        { text: '撑伞', actionId: 'umbrella', group: '照顾', system: true },
        { text: '递颗糖', actionId: 'candy', group: '照顾', system: true },
        { text: '递温水', actionId: 'water', group: '照顾', system: true },
        { text: '分零食', actionId: 'snack', group: '照顾', system: true },
        { text: '分耳机', actionId: 'earphone', group: '照顾', system: true },
        { text: '递纸条', actionId: 'note', group: '照顾', system: true },
        { text: '递束花', actionId: 'flower', group: '照顾', system: true },
        { text: '试额头', actionId: 'forehead', group: '照顾', system: true },
        /* 情侣亲密动作 40 张：真实的肢体触碰（亲吻 / 拥抱 / 牵手 / 抚摸） */
        { text: '亲额头', actionId: 'kissforehead', group: '亲密', system: true },
        { text: '亲脸颊', actionId: 'kisscheek', group: '亲密', system: true },
        { text: '亲嘴角', actionId: 'kisscorner', group: '亲密', system: true },
        { text: '亲发顶', actionId: 'kisshair', group: '亲密', system: true },
        { text: '吻手背', actionId: 'kisshand', group: '亲密', system: true },
        { text: '吻指尖', actionId: 'kissfinger', group: '亲密', system: true },
        { text: '吻手腕', actionId: 'kisswrist', group: '亲密', system: true },
        { text: '吻掌心', actionId: 'kisspalm', group: '亲密', system: true },
        { text: '亲肩膀', actionId: 'kissshoulder', group: '亲密', system: true },
        { text: '十指相扣', actionId: 'interlock', group: '亲密', system: true },
        { text: '抱紧', actionId: 'tighten', group: '亲密', system: true },
        { text: '从背后抱', actionId: 'backhug', group: '亲密', system: true },
        { text: '搂腰', actionId: 'waistside', group: '亲密', system: true },
        { text: '搂肩', actionId: 'shoulderhold', group: '亲密', system: true },
        { text: '靠怀里', actionId: 'bosom', group: '亲密', system: true },
        { text: '拉进怀里', actionId: 'pullhug', group: '亲密', system: true },
        { text: '不撒手', actionId: 'holdlong', group: '亲密', system: true },
        { text: '抱着晃', actionId: 'hugsway', group: '亲密', system: true },
        { text: '枕腿上', actionId: 'lap', group: '亲密', system: true },
        { text: '抱起来', actionId: 'carry', group: '亲密', system: true },
        { text: '背一下', actionId: 'piggyback', group: '亲密', system: true },
        { text: '搂脖子', actionId: 'neckhug', group: '亲密', system: true },
        { text: '抵额头', actionId: 'foreheadtouch', group: '亲密', system: true },
        { text: '碰鼻尖', actionId: 'nosenose', group: '亲密', system: true },
        { text: '蹭蹭脸', actionId: 'nuzzle', group: '亲密', system: true },
        { text: '蹭脸颊', actionId: 'thumbcheek', group: '亲密', system: true },
        { text: '捏脸', actionId: 'pinchcheek', group: '亲密', system: true },
        { text: '拨刘海', actionId: 'brush', group: '亲密', system: true },
        { text: '摸后颈', actionId: 'nape', group: '亲密', system: true },
        { text: '蹭颈窝', actionId: 'necknuzzle', group: '亲密', system: true },
        { text: '挠手心', actionId: 'palmplay', group: '亲密', system: true },
        { text: '玩手指', actionId: 'fingerplay', group: '亲密', system: true },
        { text: '绕发梢', actionId: 'hairplay', group: '亲密', system: true },
        { text: '顺头发', actionId: 'soothehair', group: '亲密', system: true },
        { text: '摸手背', actionId: 'handback', group: '亲密', system: true },
        { text: '握手腕', actionId: 'wrist', group: '亲密', system: true },
        { text: '按肩膀', actionId: 'shoulderpress', group: '亲密', system: true },
        { text: '摸耳垂', actionId: 'earlobe', group: '亲密', system: true },
        { text: '碰膝盖', actionId: 'kneetouch', group: '亲密', system: true },
        { text: '揉腰', actionId: 'backrub', group: '亲密', system: true }
      ],
      /* 触碰留言字卡：桌面「触碰」申请 / 联系人触摸时的留言来源，独立分类 */
      '触碰留言': [
        { text: '轻轻碰一下就好。', group: '日常', system: true },
        { text: '我在呢。', group: '日常', system: true },
        { text: '今天也想靠近你一点。', group: '日常', system: true },
        { text: '别躲呀。', group: '日常', system: true },
        { text: '就一下。', group: '日常', system: true },
        { text: '让我碰碰你。', group: '日常', system: true },
        { text: '刚好路过你身边。', group: '日常', system: true },
        { text: '想和你待一会儿。', group: '日常', system: true },
        { text: '靠近一点也没关系。', group: '亲近', system: true },
        { text: '手给我吧。', group: '亲近', system: true },
        { text: '累了就靠一下。', group: '亲近', system: true },
        { text: '别动，让我看看你。', group: '亲近', system: true },
        { text: '今天也想牵着你。', group: '亲近', system: true },
        { text: '想揉揉你的头发。', group: '亲近', system: true },
        { text: '就靠一会儿。', group: '亲近', system: true },
        { text: '在你旁边很安心。', group: '亲近', system: true },
        { text: '记得喝水。', group: '照顾', system: true },
        { text: '天冷了多穿点。', group: '照顾', system: true },
        { text: '别忙太晚。', group: '照顾', system: true },
        { text: '吃点热的吧。', group: '照顾', system: true },
        { text: '累了就休息。', group: '照顾', system: true },
        { text: '出门带伞。', group: '照顾', system: true },
        { text: '早点睡。', group: '照顾', system: true },
        { text: '照顾好自己。', group: '照顾', system: true },
        { text: '击个掌吧。', group: '小互动', system: true },
        { text: '今天也辛苦了。', group: '小互动', system: true },
        { text: '给你一颗糖。', group: '小互动', system: true },
        { text: '一起拍张照吧。', group: '小互动', system: true },
        { text: '想听你说说话。', group: '小互动', system: true },
        { text: '看到你就开心。', group: '小互动', system: true },
        { text: '慢慢来，不着急。', group: '小互动', system: true },
        { text: '有我在。', group: '小互动', system: true },
        { text: '过来，让我抱一下。', group: '情侣', system: true },
        { text: '今天也想被你抱抱。', group: '情侣', system: true },
        { text: '想牵你的手。', group: '情侣', system: true },
        { text: '手给我，牵一会儿。', group: '情侣', system: true },
        { text: '可以亲你一下吗？', group: '情侣', system: true },
        { text: '想靠在你肩上待一会儿。', group: '情侣', system: true },
        { text: '别动，让我抱一会儿。', group: '情侣', system: true },
        { text: '想你了，想见你。', group: '情侣', system: true },
        { text: '你在身边就很好。', group: '情侣', system: true },
        { text: '就喜欢粘着你。', group: '情侣', system: true },
        { text: '可以靠你近一点吗？', group: '情侣', system: true },
        { text: '想和你待在一起。', group: '情侣', system: true },
        { text: '抱紧我，别松手。', group: '情侣', system: true },
        { text: '过来，让我亲一下。', group: '情侣', system: true },
        { text: '想摸摸你的脸。', group: '情侣', system: true },
        { text: '想和你十指相扣。', group: '情侣', system: true }
      ],
      '图片': [],
      '语音': []
    },

    moments: {
      '日常': ['今天出门了一趟。', '刚处理完一些事情。', '休息了一会儿。', '发现了一件有趣的东西。', '今天准备早点休息。', '把桌子收拾了一下，舒服多了。', '煮了杯咖啡，比平时淡一点。', '窗外的风一直没停。', '今天过得还行。', '刚忙完，坐了一会儿。', '外面天色不错。', '把想做的事做完了。', '今天想早点睡。', '今天有点想把这些写下来。'],
      '外出': ['去了一趟书店，待了很久。', '路上人不多，走得挺慢。', '在河边坐了一会儿。', '发现一家小店，改天再去。', '今天的云很好看。'],
      '工作': ['上午把该做的做完了。', '下午开了个会，比想象中短。', '改到第三版，终于顺眼。', '今天效率还行。', '把拖了两天的事解决掉了。'],
      '兴趣': ['练了一会儿琴，手指有点疼。', '看完了那部老电影。', '拍了几张照片，只有一张能看。', '翻了半本书，停在同一个地方。', '试了一个新菜，勉强能吃。'],
      '休息': ['睡了个午觉，醒来有点恍惚。', '什么都不想做，就发了一会儿呆。', '今天早点睡。', '听了会儿歌，没干别的。', '今天其实有一点想你。'],
      '特别': ['今天遇到了一件很有意思的事。', '这个日子值得记一下。', '有些话没说出口，但记住了。', '今天的心情有点不一样。', '有些话还是留在这里吧。'],
      '截图配文': ['这条我要存下来。', '刚收到的，放在这里。', '笑死，截图了。', '今天最想留下的一句。', '不许删。', '看到的时候愣了一下。', '就……留着吧。', '截图留个纪念。', '这条值得单独发一次。']
    },

    /* 联系人查岗模式：开场 / 未回追问 / 收网反馈的系统预设，全部自然 1v1 口吻，不报在哪个框 */
    check: {
      '查岗文案': [
        { text: '在干嘛呢？', group: '开场查岗', system: true },
        { text: '人呢？', group: '开场查岗', system: true },
        { text: '在不在？', group: '开场查岗', system: true },
        { text: '怎么半天没动静。', group: '开场查岗', system: true },
        { text: '忙什么呢，理理我。', group: '开场查岗', system: true },
        { text: '在忙吗？回我一下。', group: '开场查岗', system: true },
        { text: '出来一下，让我看看你在干嘛。', group: '开场查岗', system: true },
        { text: '有没有想我？', group: '开场查岗', system: true },
        { text: '在吗？', group: '未回追问', system: true },
        { text: '怎么还不回我。', group: '未回追问', system: true },
        { text: '人呢，忙完了吗？', group: '未回追问', system: true },
        { text: '看到消息回我一下。', group: '未回追问', system: true },
        { text: '再不回我要多想啦。', group: '未回追问', system: true },
        { text: '抓到你了。', group: '收网反馈', system: true },
        { text: '终于回我啦。', group: '收网反馈', system: true },
        { text: '原来在这儿呢。', group: '收网反馈', system: true },
        { text: '被我逮到了。', group: '收网反馈', system: true },
        { text: '哼，总算回了。', group: '收网反馈', system: true },
        { text: '我就知道你在。', group: '收网反馈', system: true }
      ]
    },

    photos: {
      '日常': ['桌上的杯子', '今天的天气', '路边的树', '刚洗好的衣服', '窗台上的光'],
      '风景': ['山里的雾', '傍晚的云', '海边的风', '下过雨的街道', '远处的灯'],
      '食物': ['下午茶', '一碗面', '烤得刚好', '今天的早餐', '冰箱里剩下的'],
      '有趣的东西': ['路边的小猫', '一块奇怪的石头', '影子', '旧招牌', '墙上的涂鸦'],
      '人物': ['朋友的背影', '街角的人', '手', '模糊的一张', '逆光'],
      '截图': ['一段话', '一张地图', '搜索结果', '聊天截图', '时间表']
    },

    photoNotes: {
      '日常': ['外面下雪了。', '今天换了一种口味。', '光刚好落在这里。', '没什么特别的原因。', '看着就安静。'],
      '风景': ['风很大，站了一会儿。', '这个颜色只出现了几分钟。', '下次还想来。', '拍不出当时的感觉。', '远处什么都看不清。'],
      '食物': ['有点甜。', '今天想吃点热的。', '做得比上次好。', '忘了拍照，先吃了。', '下次还点这个。'],
      '有趣的东西': ['它一直看着我。', '不知道为什么拍了下来。', '有点像你。', '停下来看了很久。', '刚好路过。'],
      '人物': ['没敢拍清楚。', '只留了一个背影。', '那天的光很好。', '后来才觉得这张不错。', '没有发出去。'],
      '截图': ['先存着。', '回头再看。', '怕忘了。', '截图比记忆可靠。', '这段话不错。']
    },

    results: [
      { title: '一些相关的经验', text: '把问题拆小一点，先做能做的部分。通常没有想象中那么难。' },
      { title: '大家都在讨论', text: '有人提到过类似的情况，结论不太一样，但可以参考。' },
      { title: '一个简短的答案', text: '先试最直接的办法；不行的话，再考虑别的。' },
      { title: '来自一篇旧文章', text: '它说，很多事不是一次就能想清楚的，允许自己慢一点。' },
      { title: '常见问题整理', text: '步骤其实不复杂：准备、开始、检查、收尾。难的往往是开始。' }
    ],

    npcChats: [
      { name: '妈妈', rel: '家人', lines: [{ side: 'in', text: '这周末回来吃饭吗' }, { side: 'out', text: '看情况，我尽量' }, { side: 'in', text: '降温了，记得加衣服' }] },
      { name: '阿岚', rel: '朋友', lines: [{ side: 'in', text: '晚上出来走走？' }, { side: 'out', text: '今晚有点事，改天' }, { side: 'in', text: '行，那下次' }] },
      { name: '陈哥', rel: '同事', lines: [{ side: 'out', text: '方案我改了一版，你看看' }, { side: 'in', text: '收到，明早看' }, { side: 'in', text: '明天十点的会别忘了' }] }
    ]
  };

  M.DEF = DEF;

  /* 可导入的分类 */
  M.PATHS = [
    { path: 'reply.晚安', label: '聊天 · 晚安', kind: 'text' },
    { path: 'reply.早安', label: '聊天 · 早安', kind: 'text' },
    { path: 'reply.吃饭', label: '聊天 · 吃饭', kind: 'text' },
    { path: 'reply.累了', label: '聊天 · 累了', kind: 'text' },
    { path: 'reply.想你', label: '聊天 · 想你', kind: 'text' },
    { path: 'reply.天气', label: '聊天 · 天气', kind: 'text' },
    { path: 'reply.照片', label: '聊天 · 照片', kind: 'text' },
    { path: 'reply.工作', label: '聊天 · 工作', kind: 'text' },
    { path: 'reply.闲聊', label: '聊天 · 闲聊', kind: 'text' },
    { path: 'reply.感谢', label: '聊天 · 感谢', kind: 'text' },
    { path: 'reply.笑', label: '聊天 · 笑', kind: 'text' },
    { path: 'reply.难过', label: '聊天 · 难过', kind: 'text' },
    { path: 'reply.疑问', label: '聊天 · 疑问', kind: 'text' },
    { path: 'reply.清晨问候', label: '聊天 · 清晨问候', kind: 'text' },
    { path: 'reply.中午问候', label: '聊天 · 中午问候', kind: 'text' },
    { path: 'reply.下午问候', label: '聊天 · 下午问候', kind: 'text' },
    { path: 'reply.晚上问候', label: '聊天 · 晚上问候', kind: 'text' },
    { path: 'reply.深夜问候', label: '聊天 · 深夜问候', kind: 'text' },
    { path: 'reply.通用', label: '聊天 · 通用', kind: 'text' },
    { path: 'reply.导入', label: '聊天 · 导入字卡', kind: 'text' },
    { path: 'import.主字卡', label: '聊天字卡 · 主字卡', kind: 'text' },
    { path: 'import.颜文字', label: '聊天字卡 · 颜文字', kind: 'text' },
    { path: 'import.emoji', label: '聊天字卡 · emoji', kind: 'text' },
    { path: 'import.表情包', label: '聊天字卡 · 表情包', kind: 'text' },
    { path: 'import.短信贴纸', label: '聊天字卡 · 短信贴纸', kind: 'text' },
    { path: 'import.拍一拍', label: '聊天字卡 · 拍一拍', kind: 'text' },
    { path: 'import.触碰动作', label: '聊天字卡 · 触碰动作', kind: 'text' },
    { path: 'import.触碰留言', label: '聊天字卡 · 触碰留言', kind: 'text' },
    { path: 'import.图片', label: '聊天字卡 · 图片', kind: 'text' },
    { path: 'import.语音', label: '聊天字卡 · 语音', kind: 'text' },
    { path: 'status.聊天状态', label: '顶部栏 · 聊天状态', kind: 'status' },
    { path: 'status.心情', label: '顶部栏 · 心情', kind: 'mood' },
    { path: 'unsent.想对你说', label: '草稿 · 想对你说', kind: 'text' },
    { path: 'unsent.没来得及发', label: '草稿 · 没来得及发', kind: 'text' },
    { path: 'unsent.编辑中', label: '草稿 · 编辑中', kind: 'text' },
    { path: 'search.日常', label: '浏览器 · 日常搜索', kind: 'text' },
    { path: 'search.兴趣', label: '浏览器 · 兴趣搜索', kind: 'text' },
    { path: 'search.好奇', label: '浏览器 · 好奇搜索', kind: 'text' },
    { path: 'search.生活', label: '浏览器 · 生活问题', kind: 'text' },
    { path: 'search.关于你', label: '浏览器 · 关于你', kind: 'text' },
    { path: 'moments.日常', label: '动态 · 日常', kind: 'text' },
    { path: 'moments.外出', label: '动态 · 外出', kind: 'text' },
    { path: 'moments.工作', label: '动态 · 工作学习', kind: 'text' },
    { path: 'moments.兴趣', label: '动态 · 兴趣爱好', kind: 'text' },
    { path: 'moments.休息', label: '动态 · 休息娱乐', kind: 'text' },
    { path: 'moments.特别', label: '动态 · 特别事件', kind: 'text' },
    { path: 'moments.截图配文', label: '动态 · 截图配文', kind: 'text' },
    { path: 'check.查岗文案', label: '查岗 · 查岗文案', kind: 'text' },
    { path: 'readno.已读不回原因', label: '查手机 · 已读不回原因', kind: 'text' },
    { path: 'photos.日常', label: '相册 · 日常', kind: 'photo' },
    { path: 'photos.风景', label: '相册 · 风景', kind: 'photo' },
    { path: 'photos.食物', label: '相册 · 食物', kind: 'photo' },
    { path: 'photos.有趣的东西', label: '相册 · 有趣的东西', kind: 'photo' },
    { path: 'photos.人物', label: '相册 · 人物', kind: 'photo' },
    { path: 'photos.截图', label: '相册 · 截图', kind: 'photo' }
  ];

  /* 接龙已改为问心内置功能：不再作为字卡库分类，也不再接受导入 / 导出进隐藏分类；
     旧存档里残留的 import.接龙 原样保留在存储里但不展示、不参与导入导出。 */
  const LEGACY_HIDDEN_PATHS = { 'import.接龙': 1 };
  M.isLegacyHiddenPath = function (path) { return !!LEGACY_HIDDEN_PATHS[path]; };
  M.pathLabel = function (path) {
    const p = M.PATHS.find((x) => x.path === path);
    return p ? p.label : path;
  };

  /* ---------- 字卡库分组 ---------- */
  M.GROUPS = {
    chat: [
      'reply.晚安', 'reply.早安', 'reply.吃饭', 'reply.累了', 'reply.想你',
      'reply.天气', 'reply.照片', 'reply.工作', 'reply.闲聊', 'reply.感谢',
      'reply.笑', 'reply.难过', 'reply.疑问',
      'reply.清晨问候', 'reply.中午问候', 'reply.下午问候', 'reply.晚上问候', 'reply.深夜问候',
      'reply.通用', 'reply.导入'
    ],
    status: ['status.聊天状态', 'status.心情'],
    /* 触碰动作 / 触碰留言单独成组，字卡库顶栏有独立「触碰」页签 */
    touch: ['import.触碰动作', 'import.触碰留言'],
    /* 接龙词库是问心接龙题的内置功能，不再作为字卡库分类让用户自行添加；
       import.接龙 的预设词仍保留在 DEF 里，由 M.relayWords() 直接提供 */
    cards: ['import.主字卡', 'import.颜文字', 'import.emoji', 'import.表情包', 'import.短信贴纸', 'import.图片', 'import.拍一拍', 'import.语音'],
    phone: M.PATHS.filter((p) => p.path.indexOf('reply.') !== 0 && p.path.indexOf('status.') !== 0 && p.path.indexOf('import.') !== 0).map((p) => p.path)
  };

  M.categories = function (group) {
    return (M.GROUPS[group] || []).map((path) => M.PATHS.find((p) => p.path === path)).filter(Boolean);
  };

  M.groupOf = function (path) {
    return String(path || '').indexOf('reply.') === 0 ? 'chat' : 'phone';
  };

  /* 手机字卡按应用归类，用来在字卡库里分组。
     只留查手机里真正会读字卡的应用：草稿 / 浏览器 / 动态 / 已读不回原因 / 相册。
     聊天、短信、通话、收藏、相机、天气都用真实数据，不吃字卡。 */
  M.APP_ORDER = ['unsent', 'search', 'moments', 'check', 'photos', 'readno'];
  M.APP_META = {
    unsent: { label: '草稿' },
    search: { label: '浏览器' },
    moments: { label: '动态' },
    check: { label: '查岗' },
    photos: { label: '相册' },
    readno: { label: '已读不回原因' }
  };
  M.appOf = function (path) {
    return String(path || '').split('.')[0];
  };
  M.appLabel = function (id) {
    return (M.APP_META[id] || {}).label || id;
  };

  /* 旧版内置「字卡」页里的 8 张样例卡：用户要求删掉，读到就过滤。 */
  const LEGACY_DROP = [
    '把话存进纸里，等它自己到。',
    '白色的猫…蓝色的猫',
    '柔和的水汽是小猫气味',
    'Neko程序加载中…60%',
    '信还没到，雪已经到了。',
    '字卡里没有晚安，只有这一张。',
    '再抽一张，还是同一句话。',
    '等雪停了，我再回你。'
  ].map((s) => s.replace(/\s+/g, ''));

  function isLegacyDrop(text) {
    return LEGACY_DROP.indexOf(String(text == null ? '' : text).replace(/\s+/g, '')) >= 0;
  }
  M.isLegacyDrop = isLegacyDrop;

  /* ---------- 存取 ---------- */
  let cache = null;
  let cacheId = '';
  /* 池子结果缓存：启动留言 / 动态 / 字卡库 / 触碰等会反复按分类调用 pool，
     每次重新拼对象 + 过滤内置表很贵；素材或开关写入时清空。 */
  const poolCache = new Map();
  /* 按素材库 id 分别缓存：原来只有一个槽位，多联系人或「公用 + 专属」池
     交替读取时每次都从存储重新克隆整份素材库。 */
  const docCache = new Map();

  M.load = function (id) {
    const key = String(id == null || id === '' ? 'ta' : id);
    if (docCache.has(key)) {
      cache = docCache.get(key);
      cacheId = key;
      return cache;
    }
    let raw = S.materials(key);
    /* S.materials 在 IndexedDB 兜底时返回内存对象，这里克隆一份再改：
       保存失败回滚 / invalidate 之后不会被改到未保存的缓存 */
    if (raw) { try { raw = JSON.parse(JSON.stringify(raw)); } catch (e) { raw = null; } }
    cache = {
      v: 2,
      text: raw && raw.text && typeof raw.text === 'object' ? raw.text : {},
      images: raw && Array.isArray(raw.images) ? raw.images : [],
      imports: raw && Array.isArray(raw.imports) ? raw.imports : [],
      disabled: raw && raw.disabled && typeof raw.disabled === 'object' ? {
        cards: raw.disabled.cards && typeof raw.disabled.cards === 'object' ? raw.disabled.cards : {},
        groups: raw.disabled.groups && typeof raw.disabled.groups === 'object' ? raw.disabled.groups : {},
        on: raw.disabled.on && typeof raw.disabled.on === 'object' ? raw.disabled.on : {}
      } : { cards: {}, groups: {}, on: {} },
      /* 分组名清单：字卡上的 group 字段之外再记一份，空分组也能存在 */
      groups: raw && raw.groups && typeof raw.groups === 'object' && !Array.isArray(raw.groups) ? raw.groups : {}
    };
    /* 迁移：把旧版样例字卡从自行添加里清掉 */
    let dirty = false;
    Object.keys(cache.text).forEach((path) => {
      const arr = cache.text[path];
      if (!Array.isArray(arr)) return;
      const kept = arr.filter((x) => {
        const t = typeof x === 'string' ? x : (x && (x.text || x.title || x.name));
        if (isLegacyDrop(t)) { dirty = true; return false; }
        return true;
      });
      if (kept.length !== arr.length) {
        if (kept.length) cache.text[path] = kept;
        else delete cache.text[path];
      }
    });
    /* 旧版把所有导入字卡放在 import.字卡：迁到「主字卡」 */
    if (Array.isArray(cache.text['import.字卡']) && cache.text['import.字卡'].length) {
      cache.text['import.主字卡'] = (cache.text['import.主字卡'] || []).concat(cache.text['import.字卡']);
      delete cache.text['import.字卡'];
      dirty = true;
    }
    cacheId = key;
    docCache.set(key, cache);
    if (dirty) M.save(key);
    return cache;
  };

  M.save = function (id) {
    const key = String(id == null || id === '' ? (cacheId || 'ta') : id);
    const doc = docCache.get(key) || cache;
    if (!doc) return false;
    poolCache.clear();
    return S.saveMaterials(key, doc);
  };

  /* 批量导入等需要如实知道落盘结果的场景用异步版：
     localStorage 写不下会自动落 IndexedDB，等写完再返回 true/false。 */
  M.saveAsync = function (id) {
    const key = String(id == null || id === '' ? (cacheId || 'ta') : id);
    const doc = docCache.get(key) || cache;
    if (!doc) return Promise.resolve(false);
    poolCache.clear();
    return S.saveMaterialsAsync(key, doc);
  };

  M.invalidate = function () { cache = null; cacheId = ''; docCache.clear(); poolCache.clear(); };

  /* IDB 素材读进内存 / 别的视图改了素材库：丢掉本页缓存，下次 M.load 重读 */
  window.addEventListener('yanio-material-ready', function () { M.invalidate(); });
  window.addEventListener('yanio-materials-updated', function () { M.invalidate(); });

  /* ---------- 读取内置 + 导入 ---------- */
  function getDef(path) {
    const seg = path.split('.');
    let cur = DEF;
    for (let i = 0; i < seg.length; i++) {
      if (!cur || typeof cur !== 'object') return null;
      cur = cur[seg[i]];
    }
    return cur;
  }

  const builtinCache = new Map();
  M.builtin = function (path) {
    const hit = builtinCache.get(path);
    if (hit) return hit.slice();
    const v = getDef(path);
    if (!Array.isArray(v)) return null;
    const out = v.filter((x) => {
      const t = typeof x === 'string' ? x : (x && (x.text || x.title || x.name));
      return !isLegacyDrop(t);
    });
    builtinCache.set(path, out);
    return out.slice();
  };

  /* 问心接龙题的内置词库：直接读 DEF['接龙']，不经过字卡库开关 / 自行添加。
     每一张首尾相接（词库设计时保证），用户在问心选接龙题型就能直接用。 */
  M.relayWords = function () {
    const list = M.builtin('import.接龙') || [];
    const out = [], seen = {};
    list.forEach((x) => {
      const t = String(typeof x === 'string' ? x : (x && (x.text || x.title || x.name)) || '').trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      out.push(t);
    });
    return out;
  };

  /* 公用字卡 / 专属字卡：
     公用池固定存在 materials 的 id='public'（yanio.materials.v1.public），
     专属池仍是每个联系人自己的 yanio.materials.v1.<charId>。
     随机池（M.pool）与旧的 M.imported 读取都会把两边合起来，互不覆盖；
     字卡库要分开显示 / 编辑时走 M.importedRaw(id, path)。 */
  M.PUBLIC_ID = 'public';
  M.importedRaw = function (id, path) {
    const d = M.load(id);
    return Array.isArray(d.text[path]) ? d.text[path] : [];
  };
  function itemKey(it) {
    if (!it) return '';
    if (typeof it === 'string') return 't:' + it.trim();
    if (it.id) return 'i:' + it.id;
    return 't:' + String(it.text || it.title || it.name || '').trim();
  }
  M.imported = function (id, path) {
    id = id || 'ta';
    const out = [];
    const seen = {};
    const push = function (x) {
      if (!x) return;
      const k = itemKey(x);
      if (k && seen[k]) return;
      if (k) seen[k] = 1;
      out.push(x);
    };
    if (id !== M.PUBLIC_ID) {
      M.importedRaw(id, path).forEach(push);
    }
    M.importedRaw(M.PUBLIC_ID, path).forEach(push);
    return out;
  };

  /* 旧版只有一个联系人（默认 id=ta），自行添加字卡都在它名下：
     首次升级时把默认联系人的旧素材库迁到公用池，避免新建联系人后看不到旧字卡。
     迁移只做一次：完成标记永久记在 yanio.materials.migrated.v1。
     注意：必须等素材库从 IndexedDB 读进内存后再判断，否则公共池在标记态下
     会被误判成「空的」，把用户刚加的专属字卡整份盖到公用池并清空专属池；
     同时用列表项的 at 与联系人创建时间比较，新版本里添加的专属字卡不参与迁移。 */
  const PUBLIC_MIGRATED_KEY = 'yanio.materials.migrated.v1';
  let publicMigrated = false;
  let publicMigrating = false;
  let matHydrated = false;
  function matHasContent(d) {
    if (!d || typeof d !== 'object') return false;
    const hasText = d.text && Object.keys(d.text).some(function (k) {
      return Array.isArray(d.text[k]) && d.text[k].length;
    });
    return !!(hasText || (Array.isArray(d.images) && d.images.length) || (Array.isArray(d.imports) && d.imports.length));
  }
  function matHasNewerThan(d, cutoff) {
    let newer = false;
    const check = function (x) {
      if (!x || typeof x !== 'object') return;
      const at = Number(x.at) || 0;
      if (at > cutoff) newer = true;
    };
    if (!d || typeof d !== 'object') return false;
    Object.keys(d.text || {}).forEach(function (k) {
      if (Array.isArray(d.text[k])) d.text[k].forEach(check);
    });
    if (Array.isArray(d.images)) d.images.forEach(check);
    if (Array.isArray(d.imports)) d.imports.forEach(check);
    return newer;
  }
  function hasPublicMigrated() {
    try { return !!S.load(PUBLIC_MIGRATED_KEY, 0); } catch (e) { return false; }
  }
  function markPublicMigrated() {
    try { return !!S.saveRaw(PUBLIC_MIGRATED_KEY, 1); } catch (e) { return false; }
  }
  M.migrateLegacyPublic = async function () {
    if (publicMigrated || publicMigrating) return false;
    /* 没等素材库就绪前绝不碰数据：IndexedDB 异步读盘时公共池会暂时读成 null */
    if (!matHydrated) return false;
    if (hasPublicMigrated()) { publicMigrated = true; return false; }
    publicMigrating = true;
    try {
      const pub = S.materials ? S.materials(M.PUBLIC_ID) : null;
      if (matHasContent(pub)) { markPublicMigrated(); publicMigrated = true; return false; }
      const defId = (window.Y && Y.contacts && Y.contacts.activeId) ? Y.contacts.activeId() : 'ta';
      if (!defId || defId === M.PUBLIC_ID) { markPublicMigrated(); publicMigrated = true; return false; }
      const old = S.materials ? S.materials(defId) : null;
      if (!matHasContent(old)) { markPublicMigrated(); publicMigrated = true; return false; }
      let cutoff = 0;
      try {
        const c = (Y.contacts && Y.contacts.active) ? Y.contacts.active() : null;
        cutoff = Number(c && c.createdAt) || 0;
      } catch (e) { cutoff = 0; }
      if (matHasNewerThan(old, cutoff)) {
        /* 联系人库里已有当前版本新加的专属字卡，说明不是旧单联系人遗留数据，别动它 */
        markPublicMigrated(); publicMigrated = true; return false;
      }
      const copy = JSON.parse(JSON.stringify(old));
      let ok = false;
      if (S.saveMaterialsAsync) {
        try { ok = await S.saveMaterialsAsync(M.PUBLIC_ID, copy); } catch (e) { ok = false; }
      } else if (S.saveMaterials) {
        try { ok = !!S.saveMaterials(M.PUBLIC_ID, copy); } catch (e) { ok = false; }
      }
      if (!ok) return false;
      const empty = { v: 2, text: {}, images: [], imports: [], disabled: { cards: {}, groups: {}, on: {} }, groups: {} };
      try {
        if (S.saveMaterialsAsync) await S.saveMaterialsAsync(defId, empty);
        else if (S.saveMaterials) S.saveMaterials(defId, empty);
      } catch (e) {}
      M.invalidate();
      markPublicMigrated();
      publicMigrated = true;
      return true;
    } catch (e) { return false; }
    finally { publicMigrating = false; }
  };

  /* ---------- 字卡开关 ----------
     单张字卡用「分类路径::内容」作为稳定 key，分组直接用分类路径。
     整组关闭时单卡仍可例外启用（disabled.on 白名单）；预设与自行添加同规则。 */
  M.cardKey = function (path, it) {
    const t = typeof it === 'string' ? it : (it && (it.text || it.title || it.name || ''));
    return String(path || '') + '::' + String(t == null ? '' : t).trim();
  };
  M.isGroupDisabled = function (id, path) {
    return !!(M.load(id).disabled.groups[path]);
  };
  M.isCardDisabled = function (id, path, it) {
    const d = M.load(id);
    const key = M.cardKey(path, it);
    if (d.disabled.groups[path]) return !d.disabled.on[key];
    return !!d.disabled.cards[key];
  };
  M.setGroupDisabled = function (id, path, on) {
    const d = M.load(id);
    if (on) d.disabled.groups[path] = 1;
    else delete d.disabled.groups[path];
    M.save(id);
  };
  M.setCardDisabled = function (id, path, it, off) {
    const d = M.load(id);
    const key = M.cardKey(path, it);
    if (d.disabled.groups[path]) {
      /* 整组关着：拨这张 = 例外启用 / 取消例外 */
      if (off) delete d.disabled.on[key];
      else d.disabled.on[key] = 1;
    } else {
      if (off) d.disabled.cards[key] = 1;
      else delete d.disabled.cards[key];
    }
    M.save(id);
  };

  /* book 可选：'preset' 只取系统预设、'added' 只取自行添加；不传＝两本都要（旧行为）。
     表情 / 拍一拍这类"分两本书"的浏览面板按来源取，仍走同一套停用开关。 */
  function usableIn(d, path, x) {
    if (!d || !d.disabled) return true;
    const groupOff = !!d.disabled.groups[path];
    const key = M.cardKey(path, x);
    return groupOff ? !!d.disabled.on[key] : !d.disabled.cards[key];
  }
  M.pool = function (id, path, book) {
    id = id || 'ta';
    const ck = id + '\u0001' + path + '\u0001' + (book || '');
    const hit = poolCache.get(ck);
    if (hit) return hit.slice();
    const pub = M.load(M.PUBLIC_ID);
    const own = id === M.PUBLIC_ID ? null : M.load(id);
    const out = [];
    const seen = {};
    const push = function (x, srcId) {
      if (!x) return;
      const k = itemKey(x);
      if (k && seen[k]) return;
      if (k) seen[k] = 1;
      const obj = Object.assign({ id: x.id || path + '#i' + out.length, title: '', text: '', rare: 0, _scope: srcId === M.PUBLIC_ID ? 'public' : 'exclusive' }, x, {
        text: x.text || x.title || x.name || ''
      });
      out.push(obj);
    };
    (M.builtin(path) || []).forEach((x, i) => {
      if (book === 'added') return;
      if (!usableIn(pub, path, x)) return;
      if (x && typeof x === 'object') {
        push(Object.assign({ id: path + '#b' + i }, x), M.PUBLIC_ID);
      } else {
        push({ id: path + '#b' + i, text: String(x) }, M.PUBLIC_ID);
      }
    });
    if (book !== 'preset') {
      M.importedRaw(M.PUBLIC_ID, path).forEach((x, i) => {
        if (!usableIn(pub, path, x)) return;
        push(Object.assign({ id: x && x.id ? x.id : path + '#p' + i }, x), M.PUBLIC_ID);
      });
      if (own) {
        M.importedRaw(id, path).forEach((x, i) => {
          if (!usableIn(own, path, x)) return;
          push(Object.assign({ id: x && x.id ? x.id : path + '#i' + i }, x), id);
        });
      }
    }
    const clean = out.filter((x) => {
      if (!x || !(x.text || x.title || x.name)) return false;
      if (isLegacyDrop(x.text || x.title || x.name)) return false;
      return true;
    });
    poolCache.set(ck, clean);
    return clean.slice();
  };

  M.images = function (id) {
    id = id || 'ta';
    const out = [];
    const seen = {};
    const push = function (x) {
      if (!x) return;
      const k = x.id || (x.name || '') + '|' + (x.at || 0);
      if (seen[k]) return;
      seen[k] = 1;
      out.push(x);
    };
    if (id !== M.PUBLIC_ID) M.load(id).images.forEach(push);
    M.load(M.PUBLIC_ID).images.forEach(push);
    return out.sort((a, b) => (b.at || 0) - (a.at || 0));
  };

  M.imageCount = function (id) {
    return M.images(id).length;
  };

  M.counts = function (id) {
    const d = M.load(id);
    let text = 0;
    Object.keys(d.text).forEach((k) => { text += (d.text[k] || []).length; });
    return { text, images: d.images.length, imports: d.imports.length };
  };

  /* ============================================================
     TXT 解析
     · 一行一条
     · 【分类】切换分类
     · 标题：… / 内容：… 成对块
     · 音乐：歌名|歌手|备注；商品：名称|价格|描述；相册：名称|备注
     ============================================================ */
  M.parseTxt = function (raw) {
    const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
    const sections = [];
    let cur = { name: '', items: [] };
    sections.push(cur);
    let buf = [];
    const flush = () => {
      if (!buf.length) return;
      const text = buf.join('\n').trim();
      buf = [];
      if (!text) return;
      if (/^标题[:：]/.test(text) && /^内容[:：]/m.test(text)) {
        const tm = text.match(/^标题[:：]\s*(.*)$/m);
        const cm = text.match(/^内容[:：]\s*([\s\S]*)$/m);
        if (tm && cm) {
          cur.items.push({ title: tm[1].trim(), text: cm[1].trim() });
          return;
        }
      }
      text.split('\n').forEach((ln) => {
        const s = ln.trim();
        if (s) cur.items.push({ text: s });
      });
    };
    lines.forEach((ln) => {
      const s = ln.trim();
      if (!s) { flush(); return; }
      const sm = s.match(/^【(.+?)】$/);
      if (sm) {
        flush();
        cur = { name: sm[1].trim(), items: [] };
        sections.push(cur);
        return;
      }
      if (/^标题[:：]/.test(s) || /^内容[:：]/.test(s)) {
        if (buf.length && !/^标题[:：]/.test(buf[0])) flush();
        buf.push(s);
        return;
      }
      buf.push(s);
    });
    flush();
    return sections.filter((x) => x.items.length);
  };

  M.parseLine = function (kind, item) {
    if (!item) return null;
    if (item.title || item.text) {
      const t = item.text || '';
      if (kind === 'status') return { text: String(item.text || item.title || '').trim().slice(0, 12), tone: item.tone || 'online', weight: typeof item.weight === 'number' ? item.weight : 5 };
      if (kind === 'mood') return { text: String(item.text || item.title || '').trim().slice(0, 8), emoji: item.emoji || '💬', group: item.group || '自定义' };
    }
    const raw = String(item.text || '').trim();
    if (!raw) return null;
    const parts = raw.split('|').map((s) => s.trim());
    if (kind === 'status') return { text: raw.slice(0, 12), tone: 'online', weight: 5 };
    if (kind === 'mood') return { text: raw.replace(/^\S+\s*/, '').slice(0, 8) || raw.slice(0, 8), emoji: (raw.match(/^\S+/) || ['💬'])[0], group: '自定义' };
    if (kind === 'photo') return { name: parts[0], note: parts[1] || '' };
    return { text: raw };
  };

  const LONG_LIMIT = 180;

  M.importTxt = function (id, raw, fixedPath) {
    const sections = M.parseTxt(raw);
    const d = M.load(id);
    const added = [];
    const skipped = { dup: 0, long: 0, empty: 0 };
    let fileCount = 0;
    const seen = new Set();
    Object.keys(d.text).forEach((k) => (d.text[k] || []).forEach((x) => seen.add(k + '::' + (x.text || '').trim())));

    sections.forEach((sec) => {
      let path = fixedPath;
      if (!path) {
        const p = M.PATHS.find((x) => x.path.endsWith('.' + sec.name) || x.label.endsWith(sec.name));
        if (!p) { skipped.empty += sec.items.length; return; }
        path = p.path;
      }
      if (LEGACY_HIDDEN_PATHS[path]) { skipped.empty += sec.items.length; return; }
      const meta = M.PATHS.find((x) => x.path === path) || { kind: 'text' };
      sec.items.forEach((item) => {
        const text = String(item.text || item.title || '').trim();
        if (!text) { skipped.empty++; return; }
        if (text.length > LONG_LIMIT) { skipped.long++; return; }
        const key = path + '::' + text;
        if (seen.has(key)) { skipped.dup++; return; }
        seen.add(key);
        const parsed = M.parseLine(meta.kind, item);
        if (!parsed) { skipped.empty++; return; }
        const entry = Object.assign({ id: U.uid('m'), at: Date.now() }, parsed);
        if (!d.text[path]) d.text[path] = [];
        d.text[path].push(entry);
        added.push(entry);
      });
      fileCount++;
    });

    if (added.length) {
      d.imports.push({ name: M.pathLabel(fixedPath) + (fixedPath ? '' : ' · 按【分类】导入'), count: added.length, at: Date.now() });
      d.imports = d.imports.slice(-40);
      M.save(id);
      M.invalidate();
    }
    return { added: added.length, skipped, files: fileCount };
  };

  /* ============================================================
     字卡 JSON 导入（兼容 mochi / 言字卡 / 序字卡）

     三家导出的字段名不完全一样，这里做归一化：
     · 字符串数组 → 每一行是一张字卡
     · 对象数组 → 从 text/content/quote/name/title 等字段取内容
     · 分类从 category/group/tag/type/app/deck 或所在父级 key 推断
     · 识别聊天状态 / 心情 / 聊天回复 / 查手机各应用
     导入结果一律写进「自行添加字卡」。
     ============================================================ */
  const REPLY_CATS = ['晚安', '早安', '吃饭', '累了', '想你', '天气', '照片', '工作', '闲聊', '感谢', '笑', '难过', '疑问', '清晨问候', '中午问候', '下午问候', '晚上问候', '深夜问候', '通用', '导入'];

  /* 应用别名 → 素材路径前缀（只保留查手机里还在读字卡的应用） */
  const APP_ALIAS = {
    chat: 'reply', reply: 'reply', 聊天: 'reply', 聊天回复: 'reply', 回复: 'reply',
    status: 'status', 状态: 'status', 聊天状态: 'status',
    mood: 'status', 心情: 'status', 心情状态: 'status', emotion: 'status',
    unsent: 'unsent', 未发送: 'unsent', 未发送消息: 'unsent', 草稿: 'unsent',
    search: 'search', 浏览器: 'search', 搜索: 'search', browser: 'search', 搜索记录: 'search',
    moments: 'moments', 动态: 'moments', 最近动态: 'moments', moment: 'moments',
    check: 'check', 查岗: 'check', 查岗文案: 'check',
    photos: 'photos', 相册: 'photos', photo: 'photos', album: 'photos',
    readno: 'readno', 已读不回: 'readno', 已读不回原因: 'readno', 已读不回的理由: 'readno', quiet: 'readno', 静默: 'readno'
  };

  const PHONE_FALLBACK = {
    unsent: 'unsent.想对你说',
    search: 'search.日常',
    moments: 'moments.日常',
    check: 'check.查岗文案',
    photos: 'photos.日常',
    readno: 'readno.已读不回原因'
  };

  function appBase(raw) {
    const s = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!s) return '';
    if (APP_ALIAS[s]) return APP_ALIAS[s];
    const keys = Object.keys(APP_ALIAS);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (s.indexOf(k.toLowerCase()) >= 0) return APP_ALIAS[k];
    }
    return '';
  }

  function catFor(base, cat) {
    const name = String(cat == null ? '' : cat).trim();
    if (base === 'status') {
      return name.indexOf('心情') >= 0 || /mood|emotion/i.test(name) ? 'status.心情' : 'status.聊天状态';
    }
    if (base === 'reply') {
      const c = REPLY_CATS.find((x) => name.indexOf(x) >= 0);
      return 'reply.' + (c || '导入');
    }
    if (base && PHONE_FALLBACK[base]) {
      const prefix = base + '.';
      const exact = M.PATHS.find((p) => p.path.indexOf(prefix) === 0 && (p.path.slice(prefix.length) === name || name.indexOf(p.path.slice(prefix.length)) >= 0));
      return exact ? exact.path : PHONE_FALLBACK[base];
    }
    /* 没有应用提示：先看唯一分类，再退回聊天导入 */
    const unique = { '未发送': 'unsent.想对你说', '草稿': 'unsent.想对你说' };
    const u = Object.keys(unique).find((k) => name === k || name.indexOf(k) >= 0);
    if (u) return unique[u];
    const rc = REPLY_CATS.find((x) => name === x || name.indexOf(x) >= 0);
    if (rc) return 'reply.' + rc;
    /* 聊天字卡七类：未知格式里 key / group 写着「表情包 / 图片 / 颜文字 / emoji / 拍一拍 / 语音」
       的，以前一律落进 import.主字卡，导入后表情包分类还是 0 张。这里按名字归位。 */
    if (name && /短信贴纸|sms\s*sticker|表情包|表情|贴图|meme|sticker|图片|image|photo|颜文字|kaomoji|拍一拍|poke|语音|voice|emoji|表情符号|主字卡/i.test(name)) {
      return importPathFor(name);
    }
    /* mochi / 言字卡 / 序字卡的聊天字卡：统一进「查手机 · 导入字卡」 */
    if (name) return 'import.主字卡';
    return 'reply.导入';
  }

  function firstStr(obj, keys) {
    for (let i = 0; i < keys.length; i++) {
      const v = obj[keys[i]];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
    }
    return '';
  }

  function objCard(raw, base, cat, groupHint, out) {
    let text = firstStr(raw, ['text', 'content', 'quote', 'sentence', 'word', 'body', 'value', 'name', 'title', 'desc', 'description']);
    const path = catFor(base, cat);
    const meta = M.PATHS.find((p) => p.path === path) || { kind: 'text' };
    const mSrc = mediaCardSrc(raw);
    const isImgPath = path === IMPORT_PATHS.sticker || path === IMPORT_PATHS.image || path === IMPORT_PATHS.smsSticker;
    if (!text && mSrc && isImgPath) text = mediaCardName(raw, '') || nextMediaName(out, path);
    if (!text) return null;
    const hint = String(groupHint || '').trim();
    if (meta.kind === 'status') {
      return { path, item: { text: text.slice(0, 12), tone: firstStr(raw, ['tone', 'state']) || 'online', weight: Number(raw.weight) || 5 } };
    }
    if (meta.kind === 'mood') {
      return { path, item: { text: text.slice(0, 8), emoji: firstStr(raw, ['emoji', 'icon']) || '💬', group: firstStr(raw, ['group', 'moodGroup']) || hint || '自定义' } };
    }
    if (meta.kind === 'photo') return { path, item: { name: text, note: firstStr(raw, ['note', 'desc']) || '' } };
    /* 未知格式里的表情包 / 图片卡：带上图片地址，别只留一个名字 */
    if (mSrc && isImgPath) {
      const g = firstStr(raw, ['group', 'category', 'deck', 'tag']) || hint;
      const mi = { text: text.slice(0, 60), media: path.split('.')[1], src: mSrc };
      if (g) mi.group = g;
      return { path, item: mi };
    }
    const group = firstStr(raw, ['group', 'category', 'deck', 'tag']) || hint;
    return { path, item: group ? { text, group } : { text } };
  }

  /* 结构性字段名：这些 key 下面是卡池而不是分组，不能当分组名 */
  const NON_GROUP_KEYS = ['cards', 'items', 'list', 'data', 'text', 'content', 'quote', 'replies',
    'words', 'sentences', 'emojis', 'emotions', 'stickers', 'sticker', 'images', 'image',
    'voices', 'voice', 'pokes', 'poke', 'kaomoji', 'emoji', 'groups', 'status', 'moods',
    'notes', 'files', 'photos', 'songs', 'calls', 'moments'];

  function walkCards(node, ctx, out) {
    if (node == null) return;
    if (typeof node === 'string') {
      const s = node.trim();
      if (!s) return;
      const base = appBase(ctx.baseHint || ctx.key);
      const path = catFor(base, ctx.catHint || (base === 'status' ? ctx.key : ''));
      /* 表情包 / 图片 / 短信贴纸分类下的纯图片地址（data: / http 图片链接，或 name|||地址）：别当成文字卡丢掉 */
      if ((path === IMPORT_PATHS.sticker || path === IMPORT_PATHS.image || path === IMPORT_PATHS.smsSticker) && mediaCardSrc(s)) {
        pushMedia(out, s, ctx.groupHint, path, path.split('.')[1] || '图片');
        return;
      }
      if (s.length <= LONG_LIMIT) {
        const meta = M.PATHS.find((p) => p.path === path) || { kind: 'text' };
        if (meta.kind === 'status') out.push({ path, item: { text: s.slice(0, 12), tone: 'online', weight: 5 } });
        else if (meta.kind === 'mood') out.push({ path, item: { text: s.replace(/^\S+\s*/, '').slice(0, 8) || s.slice(0, 8), emoji: (s.match(/^\S+/) || ['💬'])[0], group: ctx.groupHint || '自定义' } });
        else out.push({ path, item: ctx.groupHint ? { text: s, group: ctx.groupHint } : { text: s } });
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((x) => walkCards(x, ctx, out));
      return;
    }
    if (typeof node !== 'object') return;

    const base = appBase(node.app || node.type || node.module || node.deck || node.source || ctx.baseHint);
    const cat = node.category || node.cat || node.group || node.tag || node.topic || node.deckName || node.title || ctx.catHint;
    const looksCard = firstStr(node, ['text', 'content', 'quote', 'sentence', 'word', 'body', 'value']) ||
      (typeof node.name === 'string' && !Array.isArray(node.cards) && !Array.isArray(node.list) && !Array.isArray(node.items)) ||
      (typeof node.title === 'string' && !Array.isArray(node.cards) && !Array.isArray(node.list) && !Array.isArray(node.items));
    if (looksCard) {
      const got = objCard(node, base, cat, ctx.groupHint, out);
      if (got) out.push(got);
      return;
    }

    /* 分组容器：{ name/group: 组名, cards|items|list: [...] } → 组名记成分组，不再丢 */
    const subCards = Array.isArray(node.cards) ? node.cards : (Array.isArray(node.items) ? node.items : (Array.isArray(node.list) ? node.list : null));
    if (subCards) {
      const gname = firstStr(node, ['name', 'title', 'group', 'category', 'deckName']);
      const cctx = {
        baseHint: base || ctx.baseHint,
        catHint: cat || gname || ctx.catHint,
        groupHint: gname || ctx.groupHint,
        key: ctx.key
      };
      subCards.forEach((c) => walkCards(c, cctx, out));
      return;
    }

    Object.keys(node).forEach((key) => {
      const val = node[key];
      const kb = appBase(key);
      const keyIsStatus = /status|状态|聊天状态/i.test(key);
      const keyIsMood = /mood|心情|emotion/i.test(key);
      const keyIsCat = keyIsStatus || keyIsMood || !!kb ||
        /表情包|表情|贴图|meme|sticker|图片|image|photo|颜文字|kaomoji|拍一拍|poke|语音|voice|emoji|表情符号|主字卡|文字/.test(key) ||
        REPLY_CATS.some((x) => key.indexOf(x) >= 0);
      const next = {
        baseHint: kb || ctx.baseHint,
        catHint: keyIsStatus || keyIsMood ? key : (keyIsCat || !ctx.catHint ? key : ctx.catHint),
        groupHint: ctx.groupHint,
        key
      };
      if (keyIsMood) next.catHint = '心情';
      if (keyIsStatus) next.catHint = '聊天状态';
      /* 「分组名 → 卡数组」的对象：key 就是分组；已经是分类名的 key 不再当分组，
         嵌套分组则保留父级分类名（表情包 → 猫 → 卡）。 */
      if (Array.isArray(val) && !kb && !keyIsStatus && !keyIsMood && !keyIsCat &&
        NON_GROUP_KEYS.indexOf(key.toLowerCase()) < 0 && key.length <= 24) {
        next.groupHint = key;
      }
      walkCards(val, next, out);
    });
  }

  /* ---- 三家字卡格式的专用提取 ---- */
  function plainCardText(x) {
    if (typeof x === 'string') return x.trim();
    if (x && typeof x === 'object') {
      if (typeof x.text === 'string') return x.text.trim();
      if (typeof x.content === 'string') return x.content.trim();
    }
    return '';
  }

  /* 外部字卡的分类：主字卡 / 颜文字 / emoji / 表情包 / 拍一拍 / 图片 / 语音 */
  const IMPORT_PATHS = {
    main: 'import.主字卡',
    kaomoji: 'import.颜文字',
    emoji: 'import.emoji',
    chain: 'import.接龙',
    sticker: 'import.表情包',
    smsSticker: 'import.短信贴纸',
    poke: 'import.拍一拍',
    image: 'import.图片',
    voice: 'import.语音'
  };

  function importPathFor(raw) {
    const s = String(raw == null ? '' : raw);
    if (/短信贴纸|短信.*贴纸|sms\s*sticker/i.test(s)) return IMPORT_PATHS.smsSticker;
    if (/颜文字|kaomoji/i.test(s)) return IMPORT_PATHS.kaomoji;
    if (/^emoji$|表情符号|emoticon/i.test(s)) return IMPORT_PATHS.emoji;
    if (/接龙|chain/i.test(s)) return IMPORT_PATHS.chain;
    if (/表情包|表情|贴图|sticker|meme/i.test(s)) return IMPORT_PATHS.sticker;
    if (/图片|image|photo/i.test(s)) return IMPORT_PATHS.image;
    if (/语音|voice|audio/i.test(s)) return IMPORT_PATHS.voice;
    if (/拍一拍|poke/i.test(s)) return IMPORT_PATHS.poke;
    return IMPORT_PATHS.main;
  }

  function isMediaPath(path) {
    return path === IMPORT_PATHS.sticker || path === IMPORT_PATHS.image || path === IMPORT_PATHS.voice || path === IMPORT_PATHS.smsSticker;
  }

  /* 图片/语音内容指纹：去重只认内容不认文件名。
     以前按 text 去重，同名不同图会被误吞，同图不同名又会在列表里重复显示。 */
  function mediaFingerprint(src) {
    const s = String(src || '');
    if (!s) return '';
    if (s.length <= 256) return 's:' + s;
    let h1 = 2166136261;
    let h2 = 5381;
    const n = s.length;
    /* 大图 dataURL 按步长抽样（+ 首尾），手机上几千张一起导入也不会卡在主线程 */
    const step = Math.max(1, Math.floor(n / 2048));
    for (let i = 0; i < n; i += step) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619);
      h2 = ((h2 << 5) + h2 + c) >>> 0;
    }
    for (let i = Math.max(0, n - 24); i < n; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619);
      h2 = ((h2 << 5) + h2 + c) >>> 0;
    }
    return 'h:' + (h1 >>> 0).toString(36) + '-' + h2.toString(36) + '-' + n.toString(36);
  }
  M.mediaFingerprint = mediaFingerprint;

  function mediaSrcOfItem(item) {
    if (!item || typeof item !== 'object') return '';
    return String(item.src || item.audio || item.ref || '').trim();
  }

  function cardDedupeKey(path, item) {
    const p = String(path || '');
    const it = item && typeof item === 'object' ? item : { text: item };
    const text = String(it.text || it.title || it.name || '').trim();
    if (isMediaPath(p)) {
      const src = mediaSrcOfItem(it);
      if (src) {
        if (src.indexOf('mref:') === 0) return p + '::ref::' + src;
        return p + '::src::' + mediaFingerprint(src);
      }
      return p + '::text::' + text;
    }
    if (p === 'status.心情') return p + '::' + String(it.emoji || '') + '|' + text;
    return p + '::' + text;
  }
  M.cardDedupeKey = cardDedupeKey;

  function pushImported(out, text, group, path) {
    const t = String(text == null ? '' : text).trim();
    if (!t || t.length > LONG_LIMIT) return;
    if (/^(data:|https?:|idb:)/i.test(t)) return;
    out.push({
      path: path || IMPORT_PATHS.main,
      item: { text: t, group: String(group == null ? '' : group).trim() }
    });
  }

  /* 表情包 / 图片 / 语音：只保留名称和类型，不把 dataURL 写进 localStorage */
  function mediaCardName(x, fallback) {
    if (typeof x === 'string') {
      const s = x.trim();
      if (!s) return fallback;
      if (s.indexOf('|||') >= 0) {
        const parts = s.split('|||').map((p) => p.trim()).filter(Boolean);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (/^(data:|https?:|idb:)/i.test(p)) continue;
          if (/^[A-Za-z0-9+/=]{40,}$/.test(p)) continue;
          return p.slice(0, 60);
        }
        return fallback;
      }
      if (/^(data:|https?:|idb:)/i.test(s)) return fallback;
      return s.slice(0, 60) || fallback;
    }
    if (x && typeof x === 'object') {
      const keys = ['name', 'title', 'text', 'note', 'label'];
      for (let i = 0; i < keys.length; i++) {
        const v = x[keys[i]];
        if (typeof v === 'string' && v.trim() && !/^(data:|https?:|idb:)/i.test(v.trim())) return v.trim().slice(0, 60);
      }
      return fallback;
    }
    return fallback;
  }

  /* 原始卡里的图片地址：data:、http(s) 图链、name|||地址 与裸 base64 都认；
     确认导入时 data: 才转存 IndexedDB */
  function mediaCardSrc(x) {
    const IMG_URL = /^https?:\/\/\S+\.(png|jpe?g|gif|webp|bmp|avif|svg)(\?\S*)?$/i;
    const pick = (v) => {
      if (typeof v !== 'string') return '';
      const s = v.trim();
      if (!s) return '';
      if (/^data:image\//i.test(s)) return s;
      if (IMG_URL.test(s)) return s;
      if (/^iVBOR/.test(s)) return 'data:image/png;base64,' + s;
      if (/^\/9j\//.test(s)) return 'data:image/jpeg;base64,' + s;
      if (/^R0lGOD/.test(s)) return 'data:image/gif;base64,' + s;
      if (/^UklGR/.test(s)) return 'data:image/webp;base64,' + s;
      if (s.indexOf('|||') >= 0) {
        const parts = s.split('|||');
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i].trim();
          if (/^data:image\//i.test(p)) return p;
          if (IMG_URL.test(p)) return p;
        }
      }
      return '';
    };
    if (typeof x === 'string') return pick(x);
    if (x && typeof x === 'object') {
      const keys = ['url', 'src', 'image', 'img', 'data', 'base64', 'link', 'file', 'path', 'imageUrl', 'srcUrl', 'base64Data'];
      for (let i = 0; i < keys.length; i++) {
        const s = pick(x[keys[i]]);
        if (s) return s;
      }
    }
    return '';
  }

  /* 没有文件名的图片按分类全局顺延编号，别每个分组都从「表情包 1」重新开始：
     以前跨分组同名会被按名去重吞掉，或者整批都叫「图片」分不清。 */
  const mediaNameStates = new WeakMap();
  function mediaBaseName(path) {
    return path === IMPORT_PATHS.sticker ? '表情包' : path === IMPORT_PATHS.smsSticker ? '贴纸' : path === IMPORT_PATHS.voice ? '语音' : '图片';
  }
  function mediaNameState(out) {
    let st = mediaNameStates.get(out);
    if (!st) { st = { seq: {}, used: {} }; mediaNameStates.set(out, st); }
    return st;
  }
  function nextMediaName(out, path) {
    const base = mediaBaseName(path);
    if (!out || typeof out !== 'object') return base;
    const st = mediaNameState(out);
    const used = st.used;
    let n = st.seq[path] || 0;
    let name;
    do {
      n++;
      name = n === 1 ? base : base + ' ' + n;
    } while (used[path + '\u0000' + name]);
    st.seq[path] = n;
    used[path + '\u0000' + name] = 1;
    return name;
  }

  function pushMedia(out, x, group, path, fallback) {
    const src = mediaCardSrc(x);
    let name = mediaCardName(x, '');
    if (!name && !src) return;
    if (!name) {
      name = nextMediaName(out, path);
    } else if (out && typeof out === 'object') {
      const st = mediaNameState(out);
      st.used[path + '\u0000' + name] = 1;
    }
    const item = {
      text: String(name || fallback || mediaBaseName(path)).slice(0, 60),
      group: String(group == null ? '' : group).trim(),
      media: path.split('.')[1]
    };
    /* src 只暂存在预览结果里，确认导入时才把 data: 转存 IndexedDB，localStorage 不进大图 */
    if (src) item.src = src;
    out.push({ path, item });
  }

  function pushStatus(out, text, kind) {
    const t = String(text == null ? '' : text).trim();
    if (!t) return;
    if (kind === 'mood') {
      const m = t.match(/^(\p{Extended_Pictographic}(?:\uFE0F)?)\s*(.*)$/u);
      out.push({ path: 'status.心情', item: { text: (m ? m[2] : t).slice(0, 8) || t.slice(0, 8), emoji: m ? m[1] : '💬', group: '导入' } });
    } else {
      out.push({ path: 'status.聊天状态', item: { text: t.slice(0, 12), tone: 'online', weight: 5 } });
    }
  }

  function statusKindOf(groupName) {
    return /心情|情绪|mood|emotion|此刻/i.test(String(groupName || '')) ? 'mood' : 'chat';
  }

  /* mochi 裸库：{ text:[["组名",["卡"]]], kaomoji:[...], ... } */
  function extractMochiLib(out, lib, prefix) {
    if (!lib || typeof lib !== 'object') return;
    const map = {
      text: { path: IMPORT_PATHS.main, label: '文字' },
      sync: { path: IMPORT_PATHS.main, label: '同步' },
      reach: { path: IMPORT_PATHS.main, label: '互动' },
      recall: { path: IMPORT_PATHS.main, label: '撤回' },
      withdraw: { path: IMPORT_PATHS.main, label: '撤回' },
      kaomoji: { path: IMPORT_PATHS.kaomoji, label: '颜文字' },
      emoji: { path: IMPORT_PATHS.emoji, label: 'emoji' },
      poke: { path: IMPORT_PATHS.poke, label: '拍一拍' },
      sticker: { path: IMPORT_PATHS.sticker, label: '表情包', media: true },
      smsSticker: { path: IMPORT_PATHS.smsSticker, label: '短信贴纸', media: true },
      image: { path: IMPORT_PATHS.image, label: '图片', media: true },
      voice: { path: IMPORT_PATHS.voice, label: '语音', media: true }
    };
    Object.keys(map).forEach((cat) => {
      const rows = lib[cat];
      if (!Array.isArray(rows)) return;
      const meta = map[cat];
      rows.forEach((row) => {
        if (!Array.isArray(row)) return;
        const group = String(row[0] == null ? '' : row[0]).trim();
        const label = (prefix ? prefix + ' · ' : '') + (group || meta.label);
        const cards = Array.isArray(row[1]) ? row[1] : [];
        cards.forEach((c, i) => {
          if (meta.media) {
            pushMedia(out, c, label, meta.path, meta.label + ' ' + (i + 1));
            return;
          }
          const text = plainCardText(c);
          if (text) pushImported(out, text, label, meta.path);
        });
      });
    });
  }

  function isMochiNaked(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    const keys = Object.keys(obj);
    return keys.length > 0 && keys.every((k) => obj[k] == null || Array.isArray(obj[k])) &&
      keys.some((k) => ['text', 'kaomoji', 'emoji', 'sticker', 'voice', 'poke', 'recall', 'withdraw'].indexOf(k) >= 0);
  }

  function extractGroups(out, groups, source) {
    if (!Array.isArray(groups)) return;
    groups.forEach((g) => {
      if (!g || typeof g !== 'object') return;
      const name = String(g.name || g.title || g.group || '').trim();
      const category = String(g.category || g.cat || g.type || '').trim();
      const scope = String(g.scope || '').trim();
      const cards = Array.isArray(g.cards) ? g.cards : (Array.isArray(g.items) ? g.items : (Array.isArray(g.list) ? g.list : []));
      const isStatus = category === 'TA心里话' || name === '状态签名' || (source === 'xuzika' && /状态|心情|情绪/.test(name));
      const scopePrefix = scope === 'own' ? '专属' : scope === 'public' ? '公用' : scope === 'mass' ? '大众' : '';
      const label = (scopePrefix ? scopePrefix + ' · ' : '') + (name || category || '未分组');
      const path = importPathFor(category || name);
      const media = path === IMPORT_PATHS.sticker || path === IMPORT_PATHS.image || path === IMPORT_PATHS.voice || path === IMPORT_PATHS.smsSticker;
      cards.forEach((c, i) => {
        if (isStatus || (source === 'xuzika' && /状态/.test(category))) {
          pushStatus(out, plainCardText(c), /心情|情绪/.test(name) ? 'mood' : 'chat');
          return;
        }
        if (source === 'yan' && /心情|情绪/.test(name)) {
          pushStatus(out, plainCardText(c), 'mood');
          return;
        }
        if (media) {
          pushMedia(out, c, label, path, path.split('.')[1] + ' ' + (i + 1));
          return;
        }
        const text = plainCardText(c);
        if (text) pushImported(out, text, label, path);
      });
    });
  }

  function extractMochiFullBackup(out, data) {
    const store = data.idb && typeof data.idb === 'object' ? data.idb : null;
    if (store) {
      Object.keys(store).forEach((key) => {
        if (!/cc-groups/i.test(key) || /-off$/i.test(key)) return;
        let val = store[key];
        if (typeof val === 'string') {
          try { val = JSON.parse(val); } catch (e) { return; }
        }
        extractMochiLib(out, val, /cc-groups-public/i.test(key) ? '公用' : '专属');
      });
    }
    const ls = data.ls && typeof data.ls === 'object' ? data.ls : null;
    if (ls) {
      Object.keys(ls).forEach((key) => {
        let val = ls[key];
        if (/cc-groups/i.test(key) && !/-off$/i.test(key)) {
          if (typeof val === 'string') { try { val = JSON.parse(val); } catch (e) { return; } }
          extractMochiLib(out, val, /cc-groups-public/i.test(key) ? '公用' : '专属');
          return;
        }
        if (!/tongpin-status/i.test(key)) return;
        if (typeof val === 'string') {
          try { val = JSON.parse(val); } catch (e) { return; }
        }
        if (Array.isArray(val)) val.forEach((t) => pushStatus(out, t, 'chat'));
      });
    }
  }

  function extractXuzika(out, data) {
    if (Array.isArray(data.groups)) extractGroups(out, data.groups, 'xuzika');
    const misc = data.misc;
    if (misc && Array.isArray(misc.status)) {
      misc.status.forEach((g) => {
        if (!g || typeof g !== 'object') return;
        const cards = Array.isArray(g.cards) ? g.cards : [];
        const kind = statusKindOf(g.name);
        cards.forEach((c) => pushStatus(out, plainCardText(c), kind));
      });
    }
  }

  function extractYan(out, data) {
    if (Array.isArray(data.groups)) extractGroups(out, data.groups, 'yan');
    const own = data.emotionOwn || data.emotion;
    if (own && typeof own === 'object') {
      ['mood', 'heart', 'intent'].forEach((k) => {
        const rows = own[k];
        if (!Array.isArray(rows)) return;
        rows.forEach((g) => {
          const cards = g && Array.isArray(g.c) ? g.c : [];
          cards.forEach((c) => pushStatus(out, plainCardText(c && (c.t || c.text || c)), 'mood'));
        });
      });
    }
  }

  function extractMilk(out, data) {
    (Array.isArray(data.customReplies) ? data.customReplies : []).forEach((t) => pushImported(out, plainCardText(t), '文字', IMPORT_PATHS.main));
    (Array.isArray(data.customReplyGroups) ? data.customReplyGroups : []).forEach((g) => {
      const name = g && (g.name || g.title) || '文字';
      const items = g && Array.isArray(g.items) ? g.items : [];
      items.forEach((t) => pushImported(out, plainCardText(t), name, IMPORT_PATHS.main));
    });
    (Array.isArray(data.customEmojis) ? data.customEmojis : []).forEach((t) => pushImported(out, plainCardText(t), 'emoji', IMPORT_PATHS.emoji));
    (Array.isArray(data.customPokes) ? data.customPokes : []).forEach((t) => pushImported(out, plainCardText(t), '拍一拍', IMPORT_PATHS.poke));
    (Array.isArray(data.stickerLibrary) ? data.stickerLibrary : []).forEach((t, i) => {
      pushMedia(out, t, '表情包', IMPORT_PATHS.sticker, '表情包 ' + (i + 1));
    });
    (Array.isArray(data.customStickers) ? data.customStickers : []).forEach((t, i) => {
      pushMedia(out, t, '表情包', IMPORT_PATHS.sticker, '表情包 ' + (i + 1));
    });
  }

  /* 字卡库「导出 JSON」的原生格式：app=yanio-cards，cards 里每项带 path 与原字段 */
  function extractYanioCards(out, data) {
    const allowed = {};
    M.PATHS.forEach((p) => { allowed[p.path] = p; });
    const list = Array.isArray(data.cards) ? data.cards : [];
    list.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      const path = String(c.path || '').trim();
      const meta = allowed[path];
      if (!meta) return;
      const item = {};
      Object.keys(c).forEach((k) => {
        if (k === 'path' || k === 'id' || k === 'at' || k === 'system') return;
        const v = c[k];
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') item[k] = v;
      });
      if (meta.kind !== 'photo' && !item.text && (item.name || item.title)) item.text = item.name || item.title;
      if (!(item.text || item.name || item.note)) return;
      out.push({ path, item });
    });
  }

  function extractKnownFormat(data) {
    const out = [];
    if (!data || typeof data !== 'object') return out;
    if (data.app === 'yanio-cards' && Array.isArray(data.cards)) {
      extractYanioCards(out, data);
      return out;
    }
    if (data.app === 'mochi-ccfull' && data.data && typeof data.data === 'object') {
      Object.keys(data.data).forEach((key) => {
        if (/^cc(Pub|Own)(Fun)?$/.test(key) || /^cc(Pub|Own)$/.test(key)) {
          extractMochiLib(out, data.data[key], /Own/.test(key) ? '专属' : '公用');
        }
      });
      return out;
    }
    if (data.app === 'xuzika-cards' || data.app === 'xuzika' || (data.ver != null && Array.isArray(data.groups))) {
      extractXuzika(out, data);
      return out;
    }
    if (data.app === 'mochi-zika' || data.idb || data.ls) {
      extractMochiFullBackup(out, data);
      return out;
    }
    if (Array.isArray(data.groups) && (data.profile || data.contacts || data.behavior || data.stickers)) {
      extractYan(out, data);
      return out;
    }
    if (Array.isArray(data.groups)) {
      extractGroups(out, data.groups, 'yan');
      return out;
    }
    if (isMochiNaked(data)) {
      extractMochiLib(out, data, '');
      return out;
    }
    if (data.exportDate || Array.isArray(data.customReplyGroups) || Array.isArray(data.customReplies)) {
      extractMilk(out, data);
      return out;
    }
    if (data.data && typeof data.data === 'object' && (data.data.groups || data.data.groups === undefined)) {
      return extractKnownFormat(data.data);
    }
    return out;
  }

  /* 解析 JSON，不写入；返回可预览的条目与分类统计 */
  M.parseCardsJson = function (raw) {
    let data = raw;
    if (typeof raw === 'string') {
      try { data = JSON.parse(raw); } catch (e) { return null; }
    }
    if (data == null) return null;
    const out = extractKnownFormat(data);
    if (!out.length) {
      const ctx = { baseHint: '', catHint: '', groupHint: '', key: '' };
      walkCards(data, ctx, out);
    }

    const seen = new Set();
    let dups = 0;
    const items = out.filter((x) => {
      if (!x || !x.path || !x.item) return false;
      if (LEGACY_HIDDEN_PATHS[x.path]) return false;
      const t = x.item.text || x.item.title || x.item.name || '';
      if (!t || isLegacyDrop(t) || /^(data:|https?:)/i.test(t) || t.length > LONG_LIMIT) return false;
      /* 图片/表情包/语音按内容（src）去重：同名不同图各自保留，同图不同名合并成一张；
         文字卡仍按 分类+文案 去重，心情卡把 emoji 算进键里 */
      const key = cardDedupeKey(x.path, x.item);
      if (seen.has(key)) { dups++; return false; }
      seen.add(key);
      return true;
    });

    const counts = {};
    items.forEach((x) => { counts[x.path] = (counts[x.path] || 0) + 1; });
    const root = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    const name = String(root.app || root.source || root.appName || root.name || root.format || '').trim();
    return { items, counts, name: name || '外部字卡', dups: dups };
  };

  M.importCardsJson = function (id, raw, label) {
    const parsed = M.parseCardsJson(raw);
    if (!parsed) return null;
    const d = M.load(id);
    const seen = new Set();
    Object.keys(d.text).forEach((k) => (d.text[k] || []).forEach((x) => {
      seen.add(cardDedupeKey(k, x));
    }));
    let added = 0;
    let skipped = 0;
    parsed.items.forEach((x) => {
      const t = String(x.item.text || x.item.title || x.item.name || '').trim();
      if (!t) { skipped++; return; }
      if (isLegacyDrop(t)) { skipped++; return; }
      const key = cardDedupeKey(x.path, x.item);
      if (seen.has(key)) { skipped++; return; }
      seen.add(key);
      if (!d.text[x.path]) d.text[x.path] = [];
      d.text[x.path].push(Object.assign({ id: U.uid('m'), at: Date.now() }, x.item));
      added++;
    });
    if (added) {
      d.imports.push({ name: (label || parsed.name) + ' · JSON 字卡', count: added, at: Date.now() });
      d.imports = d.imports.slice(-40);
      M.save(id);
      M.invalidate();
    }
    return { added, skipped, counts: parsed.counts, name: parsed.name };
  };

  M.importTxtFiles = async function (id, files, fixedPath) {
    const all = { added: 0, skipped: { dup: 0, long: 0, empty: 0 }, files: 0 };
    for (const f of files) {
      try {
        const text = await U.readTextFile(f);
        const r = M.importTxt(id, text, fixedPath);
        all.added += r.added;
        all.skipped.dup += r.skipped.dup;
        all.skipped.long += r.skipped.long;
        all.skipped.empty += r.skipped.empty;
        all.files += 1;
      } catch (e) {}
    }
    return all;
  };

  /* ============================================================
     图片库
     ============================================================ */
  M.addImage = async function (id, file, album, note) {
    const data = await U.compressImage(file, 1500, 0.8);
    const name = U.uid('img');
    const ref = await Y.store.media.put(name, data);
    const meta = {
      id: U.uid('mi'),
      name: note || (file.name || '').replace(/\.[^.]+$/, '') || '一张照片',
      note: note || '',
      album: album || '日常',
      ref,
      at: Date.now()
    };
    const d = M.load(id);
    d.images.push(meta);
    M.save(id);
    M.invalidate();
    return meta;
  };

  /* 链接导入：不下载、不压缩，直接记住图片地址；重复链接只留一张 */
  function imageUrlName(url) {
    if (/^data:image\//i.test(url)) return '粘贴的图片';
    try {
      const u = new URL(url, (typeof location !== 'undefined' && location.href) || 'http://localhost/');
      const seg = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || '').replace(/\.[a-z0-9]{1,6}$/i, ''));
      return (seg || u.hostname || '网络图片').slice(0, 40);
    } catch (e) { return '网络图片'; }
  }

  M.addImageUrl = function (id, url, album, note) {
    const src = String(url || '').trim();
    if (!/^(https?:\/\/|data:image\/)/i.test(src)) return null;
    const d = M.load(id);
    if (d.images.some((x) => x && (x.src === src || x.ref === src))) return null;
    const meta = {
      id: U.uid('mi'),
      name: note || imageUrlName(src),
      note: note || '',
      album: album || '日常',
      ref: '',
      src,
      at: Date.now()
    };
    d.images.push(meta);
    M.save(id);
    M.invalidate();
    return meta;
  };

  M.removeImage = function (id, imageId) {
    const d = M.load(id);
    d.images = d.images.filter((x) => x.id !== imageId);
    M.save(id);
    M.invalidate();
  };

  /* 素材库（含旧 IndexedDB 兜底）就绪后再跑旧字卡迁移；
     不在 setTimeout(0) 里抢跑——读盘未完成时公共池会暂时是 null，会误把专属字卡迁成公用。 */
  function onMaterialsReady() {
    matHydrated = true;
    try { M.migrateLegacyPublic(); } catch (e) {}
  }
  try {
    if (S.materialsReady && typeof S.materialsReady.then === 'function') {
      S.materialsReady.then(onMaterialsReady, function () {});
    }
    window.addEventListener('yanio-material-ready', onMaterialsReady);
  } catch (e) {}

  M.addText = function (id, path, item) {
    const d = M.load(id);
    if (!d.text[path]) d.text[path] = [];
    d.text[path].push(Object.assign({ id: U.uid('m'), at: Date.now() }, item));
    M.save(id);
    M.invalidate();
  };

  /* 批量导入：整个列表只 save / invalidate 一次，避免逐条全量序列化卡住。
     返回 { added, saved }：saved=false 表示配额/存储写失败，内存已经回滚到落盘那份，
     调用方不能再说「已导入」（否则刷新后整本消失＝用户看到的「莫名其妙清空」）。 */
  function appendTextBatch(d, items) {
    let n = 0;
    (items || []).forEach((x) => {
      if (!x || !x.path || !x.item) return;
      if (!d.text[x.path]) d.text[x.path] = [];
      d.text[x.path].push(Object.assign({ id: U.uid('m'), at: Date.now() }, x.item));
      n++;
    });
    return n;
  }

  M.addTextBatch = function (id, items) {
    const d = M.load(id);
    const n = appendTextBatch(d, items);
    if (!n) return { added: 0, saved: true };
    const saved = !!M.save(id);
    M.invalidate();
    return { added: n, saved: saved };
  };

  /* 异步版：等 IndexedDB 兜底真正写完再返回，JSON 导入用这个拿准确 saved */
  M.addTextBatchAsync = async function (id, items, note) {
    const d = M.load(id);
    const n = appendTextBatch(d, items);
    if (!n) return { added: 0, saved: true };
    if (note) {
      d.imports.push({ name: note.name || '字卡 JSON 导入', count: note.count || n, at: Date.now() });
      d.imports = d.imports.slice(-40);
    }
    const saved = await M.saveAsync(id);
    M.invalidate();
    return { added: n, saved: !!saved };
  };

  /* ---------- 分组管理 ----------
     分组就是字卡上的 group 字段；groups[path] 另存一份组名清单，
     让还没放字卡的空分组也能存在，改名 / 删除时连卡一起处理。 */
  M.groupList = function (id, path) {
    const d = M.load(id);
    const reg = d.groups[path];
    const out = Array.isArray(reg) ? reg.map((g) => String(g || '').trim()).filter(Boolean) : [];
    (Array.isArray(d.text[path]) ? d.text[path] : []).forEach((x) => {
      const g = x && typeof x === 'object' && x.group ? String(x.group).trim() : '';
      if (g && out.indexOf(g) < 0) out.push(g);
    });
    return out;
  };
  M.addGroup = function (id, path, name) {
    const d = M.load(id);
    const n = String(name == null ? '' : name).trim().slice(0, 24);
    if (!n) return false;
    if (!Array.isArray(d.groups[path])) d.groups[path] = [];
    if (d.groups[path].indexOf(n) >= 0) return false;
    if ((d.text[path] || []).some((x) => x && typeof x === 'object' && x.group === n)) return false;
    d.groups[path].push(n);
    M.save(id);
    return true;
  };
  M.renameGroup = function (id, path, oldN, newN) {
    const d = M.load(id);
    const o = String(oldN == null ? '' : oldN).trim();
    const n = String(newN == null ? '' : newN).trim().slice(0, 24);
    if (!o || !n || o === n) return false;
    if (!Array.isArray(d.groups[path])) d.groups[path] = [];
    if (d.groups[path].indexOf(n) >= 0) return false;
    const i = d.groups[path].indexOf(o);
    if (i >= 0) d.groups[path][i] = n;
    (d.text[path] || []).forEach((x) => { if (x && typeof x === 'object' && x.group === o) x.group = n; });
    M.save(id);
    M.invalidate();
    return true;
  };
  M.dropGroup = function (id, path, name) {
    const d = M.load(id);
    const n = String(name == null ? '' : name).trim();
    if (!n) return 0;
    if (Array.isArray(d.groups[path])) d.groups[path] = d.groups[path].filter((g) => g !== n);
    let moved = 0;
    (d.text[path] || []).forEach((x) => { if (x && typeof x === 'object' && x.group === n) { delete x.group; moved++; } });
    M.save(id);
    M.invalidate();
    return moved;
  };

  /* ---------- 批量选中 / 移动 / 删除 ----------
     选中键 = path + '::' + （字卡 id，没有 id 就用 t:文本），跨页勾选不串。 */
  function batchKey(x) {
    if (x && typeof x === 'object' && x.id) return String(x.id);
    return 't:' + String(x && (x.text || x.title || x.name) || '').trim();
  }
  M.batchKey = batchKey;
  M.moveCards = function (id, path, sel, group) {
    const d = M.load(id);
    let n = 0;
    (d.text[path] || []).forEach((x) => {
      if (!sel[path + '::' + batchKey(x)]) return;
      if (group) x.group = group;
      else delete x.group;
      n++;
    });
    if (n) { M.save(id); M.invalidate(); }
    return n;
  };
  M.removeCards = function (id, path, sel) {
    const d = M.load(id);
    const arr = d.text[path];
    if (!Array.isArray(arr)) return 0;
    const kept = arr.filter((x) => !sel[path + '::' + batchKey(x)]);
    const n = arr.length - kept.length;
    if (!n) return 0;
    if (kept.length) d.text[path] = kept;
    else delete d.text[path];
    M.save(id);
    M.invalidate();
    return n;
  };

  M.updateText = function (id, path, entryId, text, patch) {
    const d = M.load(id);
    const arr = d.text[path];
    if (!Array.isArray(arr)) return false;
    const textOf = (x) => (typeof x === 'string' ? x : (x && (x.text || x.title || x.name)));
    const i = arr.findIndex((x) => x != null && ((entryId && x.id === entryId) || (!entryId && text != null && textOf(x) === text)));
    if (i < 0) return false;
    const prev = arr[i];
    const before = JSON.parse(JSON.stringify(typeof prev === 'string' ? { text: prev } : prev));
    const oldText = String(textOf(prev) == null ? '' : textOf(prev));
    const base = typeof prev === 'string' ? { text: prev } : prev;
    const target = Object.assign({}, base);
    Object.assign(target, patch || {});
    /* 改了文案时，把旧文案上的停用 / 例外启用状态迁到新文案，避免编辑后卡片状态莫名变化 */
    const newText = patch && patch.text != null ? String(patch.text) : oldText;
    if (oldText && newText && oldText !== newText && d.disabled) {
      const oldKey = M.cardKey(path, { text: oldText });
      const newKey = M.cardKey(path, { text: newText });
      ['cards', 'on'].forEach((bucket) => {
        if (d.disabled[bucket] && Object.prototype.hasOwnProperty.call(d.disabled[bucket], oldKey)) {
          d.disabled[bucket][newKey] = d.disabled[bucket][oldKey];
          delete d.disabled[bucket][oldKey];
        }
      });
    }
    arr[i] = target;
    if (!M.save(id)) {
      arr[i] = typeof prev === 'string' ? prev : before;
      M.invalidate();
      return false;
    }
    M.invalidate();
    return true;
  };

  M.removeText = function (id, path, entryId, text) {
    const d = M.load(id);
    const arr = d.text[path];
    if (!Array.isArray(arr)) return false;
    const i = arr.findIndex((x) => x && ((entryId && x.id === entryId) || (!entryId && text != null && (x.text || x.title) === text)));
    if (i < 0) return false;
    arr.splice(i, 1);
    if (!arr.length) delete d.text[path];
    M.save(id);
    M.invalidate();
    return true;
  };

  M.clearImported = function (id) {
    const d = M.load(id);
    d.text = {};
    d.images = [];
    d.imports = [];
    M.save(id);
    M.invalidate();
  };

  Y.materials = M;
})();
