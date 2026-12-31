/* yanio · 桌面第三页：礼物（商城）
   - 按 yanio 纸白与手作感设计：
     分类挑选、搜索、礼物详情写留言送联系人、我的上架、礼物册、余额与充值；
   - 礼物记录来自本应用，也把 vchat 聊天里已有的礼物消息汇总进礼物册；
   - 数据存 yanio.gift.v1（wallet / myGoods / records），不产生真实交易。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const KEY = 'yanio.gift.v1';
  const VCHAT_KEY = 'yanio.vchat.v1';
  const CATS = ['花与星', '热乎的', '甜一口', '喝的', '水果', '桌面', '穿戴', '洗护美妆', '香气', '照顾', '夜里', '书房', '数码', '花草', '运动', '出门', '陪伴', '手写', '娱乐', '节日'];
  const CAT_ICON = { '花与星': '✨', '热乎的': '♨️', '甜一口': '🍬', '喝的': '🧋', '水果': '🍓', '桌面': '🪴', '穿戴': '🧣', '洗护美妆': '🧴', '香气': '🕯️', '照顾': '🩺', '夜里': '🌙', '书房': '📖', '数码': '🎧', '花草': '🌿', '运动': '🏃', '出门': '🚪', '陪伴': '🫶', '手写': '✍️', '娱乐': '🎲', '节日': '🧧' };
  /* 每个分类一组柔和色（rgb 三元组），用于卡片封面 / 分类图标底色，浅色和夜间都能透出来 */
  const CAT_TONE = {
    '花与星': '198,178,186', '热乎的': '198,184,170', '甜一口': '198,180,184', '喝的': '170,184,182',
    '水果': '198,186,168', '桌面': '176,186,170', '穿戴': '184,178,198', '洗护美妆': '198,180,176',
    '香气': '188,180,168', '照顾': '172,188,180', '夜里': '172,178,194', '书房': '188,180,166',
    '数码': '170,180,194', '花草': '172,186,168', '运动': '166,186,188', '出门': '172,180,194',
    '陪伴': '198,182,172', '手写': '188,180,168', '娱乐': '184,178,198', '节日': '198,172,170'
  };
  function toneOf(cat) { return CAT_TONE[cat] || '188,180,168'; }
  function toneAttr(cat) { return ' style="--tint:' + toneOf(cat) + '"'; }
  const DEFAULT_WALLET = 52000;
  const CUSTOM_MAX = 30;
  const PAGE_SIZE = 24;
  const REPLIES = [
    '收到啦，很喜欢。', '谢谢你的礼物，今天心情变好了。', '拆开的时候笑了一下。',
    '放在桌上了，一抬头就能看见。', '这份心意我收下了。', '你也记得照顾自己。',
    '很喜欢，会好好留着。', '刚好是我最近想要的。'
  ];

  const CATALOG = [
    /* 花与星 */
    { id: "g_flower_1", name: "一小束洋桔梗", emoji: "🌸", fen: 1800, cat: "花与星", wish: "路过花店，觉得这束很衬你" },
    { id: "g_sunflower", name: "向日葵", emoji: "🌻", fen: 1500, cat: "花与星", wish: "朝着光的方向，替你带了一朵" },
    { id: "g_star_jar", name: "糖纸星星", emoji: "⭐", fen: 200, cat: "花与星", wish: "折了一罐小星星，这一颗先给你" },
    { id: "g_moon_piece", name: "一小片月亮", emoji: "🌙", fen: 6600, cat: "花与星", wish: "今晚的月亮很好，分你一小片" },
    { id: "g_meteor_wish", name: "流星许愿", emoji: "🌠", fen: 8800, cat: "花与星", wish: "刚替你许了个愿，不告诉你内容" },
    { id: "g_rainbow_candy", name: "彩虹糖纸", emoji: "🌈", fen: 660, cat: "花与星", wish: "把今天的彩虹收进糖纸里" },
    { id: "g_flower_2", name: "满天星", emoji: "💐", fen: 2600, cat: "花与星", wish: "细碎的一小把，像今天想你的次数" },
    { id: "m_g_rose", name: "玫瑰", emoji: "🌹", fen: 5200, cat: "花与星", wish: "送你一束玫瑰，像见你那天的风" },
    { id: "m_g_tulip", name: "郁金香", emoji: "🌷", fen: 2800, cat: "花与星", wish: "郁金香不开口，但我想说" },
    { id: "m_g_peach", name: "桃花", emoji: "🌸", fen: 990, cat: "花与星", wish: "路过桃花，顺手带给你" },
    { id: "m_g_star1", name: "一颗星", emoji: "⭐", fen: 100, cat: "花与星", wish: "给你一颗星，我那边多捡了一颗" },
    { id: "m_g_moon", name: "月亮", emoji: "🌙", fen: 13140, cat: "花与星", wish: "把月亮装好送你，今晚不用自己照路" },
    { id: "m_g_cloud", name: "云朵", emoji: "☁️", fen: 330, cat: "花与星", wish: "抓了一朵云给你，软的" },
    { id: "m_g_rainbow", name: "彩虹", emoji: "🌈", fen: 6660, cat: "花与星", wish: "雨停了，给你留的" },
    { id: "m_g_meteor", name: "流星", emoji: "🌠", fen: 8888, cat: "花与星", wish: "刚许过愿，替你接住" },
    { id: "m_g_galaxy", name: "星空", emoji: "🌌", fen: 33440, cat: "花与星", wish: "我这边夜空很好，寄一片给你" },
    { id: "m_g_snow", name: "初雪", emoji: "🌨️", fen: 0, cat: "花与星", wish: "落下的时候，第一个告诉你" },
    { id: "m_g_sunset", name: "晚霞", emoji: "🌇", fen: 0, cat: "花与星", wish: "下班路上拍的，全部送你" },
    { id: "m_g_breeze", name: "春风", emoji: "🍃", fen: 0, cat: "花与星", wish: "路过你窗前，替我抱抱你" },
    { id: "m_g_wave", name: "海浪", emoji: "🌊", fen: 666, cat: "花与星", wish: "把海的声音装瓶寄给你" },
    { id: "m_g_daisy", name: "小雏菊", emoji: "🌼", fen: 1200, cat: "花与星", wish: "不起眼的花，送最重要的人" },
    { id: "m_g_planet", name: "土星", emoji: "🪐", fen: 7700, cat: "花与星", wish: "带光环的那一颗，送你" },

    /* 热乎的 */
    { id: "g_oden", name: "关东煮", emoji: "🍢", fen: 1200, cat: "热乎的", wish: "热汤里挑了你爱吃的几串" },
    { id: "g_roast_sweet", name: "烤红薯", emoji: "🍠", fen: 880, cat: "热乎的", wish: "掰开一半，最甜的那半给你" },
    { id: "g_hot_milk", name: "热牛奶", emoji: "🥛", fen: 500, cat: "热乎的", wish: "睡前温了一杯，别熬太晚" },
    { id: "g_pumpkin_soup", name: "南瓜粥", emoji: "🥣", fen: 800, cat: "热乎的", wish: "熬得糯糯的，趁热喝" },
    { id: "g_wonton", name: "小馄饨", emoji: "🥟", fen: 1200, cat: "热乎的", wish: "多撒了葱花，汤是热的" },
    { id: "g_latte", name: "焦糖拿铁", emoji: "☕", fen: 1800, cat: "热乎的", wish: "半糖少冰，像你喜欢的口味" },
    { id: "g_osmanthus_tea", name: "桂花乌龙", emoji: "🍵", fen: 1400, cat: "热乎的", wish: "闻着就有秋天的味道" },
    { id: "g_night_noodle", name: "深夜泡面", emoji: "🍜", fen: 660, cat: "热乎的", wish: "加了个蛋，不许嫌弃" },
    { id: "m_g_hotpot", name: "小火锅", emoji: "🥘", fen: 12800, cat: "热乎的", wish: "围着一口锅，把冬天涮热" },
    { id: "x_g_breakfast", name: "早饭", emoji: "🥐", fen: 800, cat: "热乎的", wish: "给你带了早饭，趁热吃" },
    { id: "m_g_sushi", name: "寿司", emoji: "🍣", fen: 6600, cat: "热乎的", wish: "一口一个，都是想你的形状" },
    { id: "x_g_noodle", name: "一碗面", emoji: "🍜", fen: 1500, cat: "热乎的", wish: "中午别吃泡面了，去吃碗面" },
    { id: "m_g_noodle", name: "长寿面", emoji: "🍜", fen: 1314, cat: "热乎的", wish: "一根面到底，长长久久" },
    { id: "x_g_dumpling", name: "饺子", emoji: "🥟", fen: 1800, cat: "热乎的", wish: "我买了饺子，给你留了一份" },
    { id: "m_g_bbq", name: "烧烤", emoji: "🍢", fen: 8800, cat: "热乎的", wish: "烟火气里，坐我旁边" },
    { id: "x_g_congee", name: "白粥", emoji: "🥣", fen: 600, cat: "热乎的", wish: "早上熬的白粥，配了小菜" },
    { id: "m_g_bfast", name: "元气早餐", emoji: "🍳", fen: 1500, cat: "热乎的", wish: "煎蛋圆圆的，像我的心" },
    { id: "x_g_sandwich", name: "三明治", emoji: "🥪", fen: 1500, cat: "热乎的", wish: "赶时间就拿这个路上吃" },
    { id: "m_g_chestnut", name: "糖炒栗子", emoji: "🌰", fen: 1680, cat: "热乎的", wish: "剥好的，第一颗给你" },
    { id: "x_g_fish", name: "烤鱼", emoji: "🐟", fen: 7800, cat: "热乎的", wish: "周五晚上去吃烤鱼吧，微辣" },
    { id: "m_g_popcorn", name: "爆米花", emoji: "🍿", fen: 1200, cat: "热乎的", wish: "看电影的标配，配你更好" },
    { id: "x_g_cake", name: "蛋糕", emoji: "🍰", fen: 3200, cat: "热乎的", wish: "给你留了块蛋糕，配茶正好" },
    { id: "m_g_tanghulu", name: "糖葫芦", emoji: "🍡", fen: 600, cat: "热乎的", wish: "酸酸甜甜，咬一口想到你" },
    { id: "x_g_hotpot", name: "火锅", emoji: "🍲", fen: 9800, cat: "热乎的", wish: "周末去吃火锅吧，你挑锅底" },
    { id: "m_g_burger", name: "汉堡", emoji: "🍔", fen: 1600, cat: "热乎的", wish: "偶尔放纵一下，这顿我请" },
    { id: "x_g_soup", name: "一盅热汤", emoji: "🥘", fen: 1580, cat: "热乎的", wish: "小火炖了一下午的汤，先给你盛一碗" },

    /* 甜一口 */
    { id: "g_strawberry_cake", name: "草莓蛋糕", emoji: "🍰", fen: 2800, cat: "甜一口", wish: "奶油不多，草莓都留给你" },
    { id: "g_pudding", name: "焦糖布丁", emoji: "🍮", fen: 1200, cat: "甜一口", wish: "第一勺给你，甜的归你" },
    { id: "g_icecream", name: "海盐冰淇淋", emoji: "🍦", fen: 990, cat: "甜一口", wish: "化了也没关系，快吃" },
    { id: "g_macaron", name: "马卡龙", emoji: "🧁", fen: 1600, cat: "甜一口", wish: "小小一枚，配茶正好" },
    { id: "g_chocolate", name: "黑巧克力", emoji: "🍫", fen: 1500, cat: "甜一口", wish: "苦的归我，甜的那半归你" },
    { id: "g_cotton_candy", name: "棉花糖", emoji: "🍡", fen: 800, cat: "甜一口", wish: "软软的，像你今天说话的语气" },
    { id: "g_strawberry", name: "一颗草莓", emoji: "🍓", fen: 880, cat: "甜一口", wish: "挑了最红的那一颗" },
    { id: "m_g_cake", name: "小蛋糕", emoji: "🎂", fen: 3800, cat: "甜一口", wish: "今天的甜分你一半" },
    { id: "x_g_haw", name: "冰糖葫芦", emoji: "🍡", fen: 600, cat: "甜一口", wish: "看到糖葫芦就想起你了，买一串" },
    { id: "m_g_choc", name: "巧克力", emoji: "🍫", fen: 1500, cat: "甜一口", wish: "苦的也给你，甜的也给你" },
    { id: "x_g_cookie", name: "曲奇", emoji: "🍪", fen: 1280, cat: "甜一口", wish: "买了盒曲奇，下午配咖啡吃" },
    { id: "m_g_candy", name: "糖果", emoji: "🍬", fen: 520, cat: "甜一口", wish: "含着糖想你，甜很久" },
    { id: "x_g_choc", name: "黑巧", emoji: "🍫", fen: 1980, cat: "甜一口", wish: "这黑巧不错，你慢慢吃" },
    { id: "m_g_berry", name: "草莓", emoji: "🍓", fen: 880, cat: "甜一口", wish: "草莓味的，和你一样" },
    { id: "x_g_nuts", name: "每日坚果", emoji: "🥜", fen: 2600, cat: "甜一口", wish: "下午饿了就吃一包坚果" },
    { id: "m_g_icecream", name: "冰淇淋", emoji: "🍦", fen: 990, cat: "甜一口", wish: "甜筒分你一半，第一口给你" },
    { id: "x_g_berry2", name: "话梅", emoji: "🍬", fen: 480, cat: "甜一口", wish: "给你带了话梅，嗓子不舒服就吃" },
    { id: "m_g_pudding", name: "布丁", emoji: "🍮", fen: 1290, cat: "甜一口", wish: "Duang 一下，甜到心里" },
    { id: "x_g_pastry", name: "桃酥", emoji: "🥮", fen: 980, cat: "甜一口", wish: "刚出炉的桃酥，给你带了两个" },
    { id: "m_g_cookie", name: "手工曲奇", emoji: "🍪", fen: 2200, cat: "甜一口", wish: "烤得有点歪，心意很正" },
    { id: "x_g_bread", name: "现烤面包", emoji: "🍞", fen: 1280, cat: "甜一口", wish: "下班路过面包店，这个还是热的" },
    { id: "m_g_donut", name: "甜甜圈", emoji: "🍩", fen: 990, cat: "甜一口", wish: "圆圆的一个，圈住你" },
    { id: "x_g_osman", name: "桂花糕", emoji: "🍘", fen: 660, cat: "甜一口", wish: "老字号的桂花糕，配茶正好" },
    { id: "m_g_pancake", name: "松饼", emoji: "🥞", fen: 2200, cat: "甜一口", wish: "叠得高高的，甜也加倍" },
    { id: "x_g_malt", name: "麦芽糖", emoji: "🍭", fen: 300, cat: "甜一口", wish: "看到小时候那种麦芽糖，给你捎了一支" },
    { id: "m_g_layerscake", name: "千层", emoji: "🍰", fen: 4500, cat: "甜一口", wish: "一层一层，全是甜" },

    /* 喝的 */
    { id: "m_g_tea", name: "奶茶", emoji: "🧋", fen: 1200, cat: "喝的", wish: "半糖去冰，像你对我的脾气" },
    { id: "x_g_coffee", name: "咖啡", emoji: "☕", fen: 1200, cat: "喝的", wish: "看你困了，下午的咖啡我请" },
    { id: "m_g_juice", name: "果汁", emoji: "🧃", fen: 990, cat: "喝的", wish: "维C给你，甜我尝一口就好" },
    { id: "x_g_water", name: "温水", emoji: "💧", fen: 0, cat: "喝的", wish: "别总喝冰的，喝点温水" },
    { id: "m_g_coconut", name: "椰子", emoji: "🥥", fen: 1500, cat: "喝的", wish: "插上吸管，假装在海边" },
    { id: "x_g_lemon", name: "柠檬水", emoji: "🍋", fen: 600, cat: "喝的", wish: "给你泡了柠檬水，放在桌上了" },
    { id: "m_g_teapot", name: "一壶茶", emoji: "🫖", fen: 8800, cat: "喝的", wish: "周末下午，泡一壶慢慢喝" },
    { id: "x_g_honey", name: "蜂蜜水", emoji: "🍯", fen: 500, cat: "喝的", wish: "嗓子不舒服就冲杯蜂蜜水" },
    { id: "m_g_specialdrink", name: "无酒精特调", emoji: "🍹", fen: 2800, cat: "喝的", wish: "举杯！敬今天也黏在一起" },
    { id: "x_g_plum", name: "酸梅汤", emoji: "🥤", fen: 660, cat: "喝的", wish: "自己熬的酸梅汤，冰好了" },
    { id: "m_g_bubbly", name: "气泡饮", emoji: "🍾", fen: 4500, cat: "喝的", wish: "碰一杯，庆祝我们今天也很甜" },
    { id: "x_g_tea", name: "好茶", emoji: "🫖", fen: 1600, cat: "喝的", wish: "新买的龙井到了，给你留一罐" },
    { id: "m_g_coffee", name: "一杯美式", emoji: "☕", fen: 1500, cat: "喝的", wish: "苦一点没关系，醒得快" },
    { id: "x_g_ricewine", name: "桂花米酒", emoji: "🍶", fen: 880, cat: "喝的", wish: "温了一小壶桂花米酒，睡前喝一点点" },
    { id: "m_g_paotui", name: "帮你带一杯", emoji: "🛵", fen: 0, cat: "喝的", wish: "想喝什么？备注里写" },
    { id: "x_g_sparkle", name: "气泡水", emoji: "🫧", fen: 660, cat: "喝的", wish: "冰了瓶气泡水，吃腻了喝口这个" },
    { id: "m_g_mangosago", name: "杨枝甘露", emoji: "🥭", fen: 1800, cat: "喝的", wish: "芒果西柚西米，一勺全有" },
    { id: "x_g_redwine", name: "半杯红酒", emoji: "🍷", fen: 2800, cat: "喝的", wish: "开了一瓶红酒，给你倒了半杯" },
    { id: "m_g_matchalatte", name: "抹茶拿铁", emoji: "🍵", fen: 1600, cat: "喝的", wish: "微苦回甘，绿色的好心情" },
    { id: "x_g_ginger", name: "一杯姜茶", emoji: "🍵", fen: 300, cat: "喝的", wish: "受凉了就趁热喝，我给你加了红糖" },
    { id: "m_g_lemontea", name: "手打柠檬茶", emoji: "🍋", fen: 1200, cat: "喝的", wish: "暴打十下，冰块加满" },
    { id: "x_g_mungbean", name: "绿豆汤", emoji: "🧊", fen: 0, cat: "喝的", wish: "夏天熬了绿豆汤，冰了一碗给你" },

    /* 水果 */
    { id: "x_g_apple", name: "苹果", emoji: "🍎", fen: 660, cat: "水果", wish: "苹果洗好了，放在你手边" },
    { id: "x_g_orange", name: "橘子", emoji: "🍊", fen: 990, cat: "水果", wish: "给你剥了橘子，白丝都撕了" },
    { id: "x_g_melon", name: "西瓜", emoji: "🍉", fen: 2500, cat: "水果", wish: "西瓜切好了，中间那块给你" },
    { id: "x_g_grape", name: "葡萄", emoji: "🍇", fen: 1390, cat: "水果", wish: "葡萄洗好了，在冰箱里冰着" },
    { id: "x_g_cherry", name: "樱桃", emoji: "🍒", fen: 3980, cat: "水果", wish: "樱桃挺甜的，给你称了一点" },
    { id: "x_g_pear", name: "梨", emoji: "🍐", fen: 880, cat: "水果", wish: "嗓子干就吃个梨，我洗好了" },
    { id: "x_g_mango", name: "芒果", emoji: "🥭", fen: 1680, cat: "水果", wish: "芒果切好了，快来吃" },
    { id: "x_g_kiwi", name: "猕猴桃", emoji: "🥝", fen: 990, cat: "水果", wish: "猕猴桃放软了正好吃，给你留了两个" },
    { id: "x_g_peach", name: "水蜜桃", emoji: "🍑", fen: 1580, cat: "水果", wish: "水蜜桃挑了两个软的，一咬全是汁" },
    { id: "x_g_hami", name: "哈密瓜", emoji: "🍈", fen: 1280, cat: "水果", wish: "哈密瓜切好了，甜的那半给你" },
    { id: "x_g_banana", name: "香蕉", emoji: "🍌", fen: 360, cat: "水果", wish: "香蕉放你桌上了，早上记得吃一个" },
    { id: "x_g_blueberry", name: "蓝莓", emoji: "🫐", fen: 1980, cat: "水果", wish: "蓝莓洗好了，抓一把当零嘴" },
    { id: "x_g_coconut", name: "开好的椰子", emoji: "🥥", fen: 660, cat: "水果", wish: "椰子给你开了口，插好吸管了" },
    { id: "x_g_peachcan", name: "黄桃罐头", emoji: "🥫", fen: 990, cat: "水果", wish: "小时候感冒才能吃的那种黄桃罐头，给你开了一罐" },
    { id: "x_g_fruitcut", name: "一盘果切", emoji: "🥗", fen: 1580, cat: "水果", wish: "切了一盘水果，块大的都给你" },
    { id: "x_g_persimmon", name: "柿子", emoji: "🍊", fen: 880, cat: "水果", wish: "柿子熟透了，是软的那种，给你留了两个" },
    { id: "x_g_pomegranate", name: "石榴", emoji: "🍎", fen: 1580, cat: "水果", wish: "石榴剥好了，一盒籽都给你，不用自己动手" },
    { id: "x_g_lychee", name: "荔枝", emoji: "🍒", fen: 2800, cat: "水果", wish: "荔枝正当季，给你称了一斤，挺甜的" },

    /* 桌面 */
    { id: "g_desk_lamp", name: "小台灯", emoji: "💡", fen: 6900, cat: "桌面", wish: "夜里留一盏灯给你" },
    { id: "g_candle", name: "香薰蜡烛", emoji: "🕯️", fen: 3900, cat: "桌面", wish: "点起来的时候，屋子里会软一点" },
    { id: "g_succulent", name: "小多肉", emoji: "🪴", fen: 2600, cat: "桌面", wish: "好养活，记得偶尔浇点水" },
    { id: "g_mug", name: "热饮杯", emoji: "🥤", fen: 3200, cat: "桌面", wish: "杯子先到，热饮我替你续" },
    { id: "g_clock", name: "小闹钟", emoji: "⏰", fen: 4500, cat: "桌面", wish: "叫醒你的任务交给我" },
    { id: "g_notebook", name: "便签本", emoji: "📒", fen: 1800, cat: "桌面", wish: "第一页已经写好了你的名字" },
    { id: "g_acrylic", name: "亚克力摆件", emoji: "🖼️", fen: 3900, cat: "桌面", wish: "摆在桌边，抬头就能看见" },
    { id: "g_earphone", name: "耳机", emoji: "🎧", fen: 12900, cat: "桌面", wish: "一人一只，听同一首歌" },
    { id: "m_g_mug", name: "马克杯", emoji: "🥤", fen: 3500, cat: "桌面", wish: "每天用这个喝水，像我在旁边" },
    { id: "x_g_humid", name: "加湿器", emoji: "💨", fen: 3200, cat: "桌面", wish: "屋里太干了，开着加湿器睡" },
    { id: "m_g_keychain", name: "钥匙扣", emoji: "🗝️", fen: 1200, cat: "桌面", wish: "开门的时候想到我" },
    { id: "x_g_bouquet", name: "一小束花", emoji: "💐", fen: 3900, cat: "桌面", wish: "路过花店顺手买的一小束，插你桌上那个瓶里" },
    { id: "m_g_thermos", name: "保温杯", emoji: "🍵", fen: 3900, cat: "桌面", wish: "装上热水，胃暖了心就稳" },
    { id: "x_g_pen", name: "一支顺滑的笔", emoji: "🖊️", fen: 1200, cat: "桌面", wish: "这支笔写起来很顺，给你也买了一支" },
    { id: "m_g_wipes", name: "柔软纸巾", emoji: "🧻", fen: 880, cat: "桌面", wish: "鼻子娇气的人，正好用得上" },
    { id: "x_g_mug", name: "一只厚马克杯", emoji: "☕", fen: 2200, cat: "桌面", wish: "这杯子厚实，早上捧着暖手，给你挑了一只" },
    { id: "m_g_lunchbox", name: "保温饭盒", emoji: "🍱", fen: 7900, cat: "桌面", wish: "中午也要吃口热乎的" },
    { id: "x_g_hanger", name: "几个衣架", emoji: "🪝", fen: 1500, cat: "桌面", wish: "给你买了几个宽肩衣架，衣服挂着不变形" },
    { id: "m_g_storage", name: "收纳箱", emoji: "📦", fen: 3500, cat: "桌面", wish: "杂物收整齐，房间清爽" },
    { id: "x_g_storage", name: "收纳盒", emoji: "📦", fen: 2200, cat: "桌面", wish: "桌上东西没处放，给你添了个收纳盒" },
    { id: "m_g_chopsticks", name: "碗筷套装", emoji: "🥢", fen: 3600, cat: "桌面", wish: "好好吃饭，不许糊弄" },
    { id: "x_g_scissors", name: "一把剪刀", emoji: "✂️", fen: 980, cat: "桌面", wish: "剪刀放你抽屉里了，拆快递的时候用得上" },
    { id: "m_g_icecube", name: "冰格", emoji: "🧊", fen: 900, cat: "桌面", wish: "可乐加冰，才叫夏天" },
    { id: "x_g_sewing", name: "针线包", emoji: "🧵", fen: 380, cat: "桌面", wish: "给你备了个针线包，掉了扣子能自己缝" },

    /* 穿戴 */
    { id: "m_g_ring", name: "戒指", emoji: "💍", fen: 52000, cat: "穿戴", wish: "圈住你，不放了" },
    { id: "x_g_scarf", name: "羊绒围巾", emoji: "🧣", fen: 9900, cat: "穿戴", wish: "降温了，这个围巾你围上" },
    { id: "m_g_neck", name: "项链", emoji: "💎", fen: 131400, cat: "穿戴", wish: "贴在心口的位置" },
    { id: "x_g_glove", name: "手套", emoji: "🧤", fen: 2800, cat: "穿戴", wish: "买了加绒的手套，骑车别冻手" },
    { id: "m_g_brace", name: "手链", emoji: "🧷", fen: 8800, cat: "穿戴", wish: "系住一点点运气给你" },
    { id: "x_g_slippers", name: "居家拖鞋", emoji: "🩴", fen: 3600, cat: "穿戴", wish: "居家拖鞋给你换了双新的，软底的" },
    { id: "m_g_bow", name: "发夹", emoji: "🎀", fen: 660, cat: "穿戴", wish: "别住你跑掉的碎发" },
    { id: "x_g_earmuff", name: "毛绒耳罩", emoji: "🎧", fen: 1680, cat: "穿戴", wish: "天冷耳朵冻得慌，给你买了副毛绒耳罩" },
    { id: "m_g_crown", name: "王冠", emoji: "👑", fen: 520000, cat: "穿戴", wish: "你是我一个人的女王" },
    { id: "x_g_thermal", name: "保暖内衣", emoji: "🧥", fen: 6800, cat: "穿戴", wish: "要降温了，给你买了套保暖的，贴身穿" },
    { id: "m_g_scarf", name: "围巾", emoji: "🧣", fen: 7900, cat: "穿戴", wish: "绕两圈，把冬天挡在外面" },
    { id: "x_g_silkscarf", name: "一条丝巾", emoji: "🧣", fen: 3800, cat: "穿戴", wish: "丝巾很衬你，给你挑了条素净的" },
    { id: "m_g_socks", name: "袜子", emoji: "🧦", fen: 1990, cat: "穿戴", wish: "脚暖了，全身都是暖的" },
    { id: "x_g_totebag", name: "帆布包", emoji: "👜", fen: 3600, cat: "穿戴", wish: "这帆布包挺能装，你上班拎着正合适" },
    { id: "m_g_slipper", name: "棉拖鞋", emoji: "🩴", fen: 2990, cat: "穿戴", wish: "进家门第一步，像踩在云上" },
    { id: "x_g_wallet", name: "一个卡包", emoji: "👛", fen: 2200, cat: "穿戴", wish: "看你卡片没处放，给你挑了个薄卡包" },
    { id: "m_g_starear", name: "星星耳钉", emoji: "✨", fen: 4500, cat: "穿戴", wish: "耳朵上有星，晃一下亮一下" },
    { id: "x_g_glasscloth", name: "眼镜布", emoji: "🧽", fen: 200, cat: "穿戴", wish: "眼镜布给你换了新的，擦得干净不留印" },
    { id: "m_g_hat", name: "遮阳帽", emoji: "👒", fen: 3900, cat: "穿戴", wish: "太阳再大，也晒不到你" },
    { id: "x_g_wear_scarf", name: "羊毛围巾", emoji: "🧣", fen: 2800, cat: "穿戴", wish: "天冷了，这条围巾给你围上，别让风灌进脖子" },
    { id: "m_g_luggage", name: "行李箱", emoji: "🧳", fen: 19900, cat: "穿戴", wish: "想去哪，拉上就走" },
    { id: "x_g_wear_shawl", name: "羊绒披肩", emoji: "🧣", fen: 9800, cat: "穿戴", wish: "空调房里冷，这条披肩放你椅子上了" },

    /* 洗护美妆 */
    { id: "m_g_towel", name: "毛巾", emoji: "🧖", fen: 2500, cat: "洗护美妆", wish: "擦干头发，别着凉" },
    { id: "x_g_towel", name: "纯棉毛巾", emoji: "🧻", fen: 1580, cat: "洗护美妆", wish: "换了条纯棉毛巾给你，吸水，也不掉毛" },
    { id: "m_g_lipbalm", name: "润唇膏", emoji: "💄", fen: 2500, cat: "洗护美妆", wish: "嘴唇干干的，怎么亲嘛" },
    { id: "x_g_bathrobe", name: "一件浴袍", emoji: "🧥", fen: 12800, cat: "洗护美妆", wish: "买件浴袍放你那，洗完澡裹着，别着凉" },
    { id: "m_g_handcream", name: "护手霜", emoji: "🧴", fen: 2990, cat: "洗护美妆", wish: "手好好养着，牵起来才舒服" },
    { id: "x_g_soap", name: "一块香皂", emoji: "🧼", fen: 880, cat: "洗护美妆", wish: "挑了块味道淡的香皂，放你洗手台上了" },
    { id: "m_g_soap", name: "香皂", emoji: "🧼", fen: 1200, cat: "洗护美妆", wish: "洗手的时候，顺便想想我" },
    { id: "x_g_shampoo", name: "一瓶洗发水", emoji: "🧴", fen: 6800, cat: "洗护美妆", wish: "你说那款洗发水见底了，我给你补了一瓶" },
    { id: "m_g_clipper", name: "指甲刀", emoji: "✂️", fen: 990, cat: "洗护美妆", wish: "指甲勤剪，细节要干净" },
    { id: "x_g_slipmat", name: "浴室防滑垫", emoji: "🛁", fen: 980, cat: "洗护美妆", wish: "浴室给你铺了块防滑垫，洗澡别滑着" },
    { id: "m_g_bathbomb", name: "泡澡球", emoji: "🛁", fen: 1800, cat: "洗护美妆", wish: "泡二十分钟，累就化掉啦" },
    { id: "x_g_mirror", name: "一面小镜子", emoji: "🪞", fen: 680, cat: "洗护美妆", wish: "门口挂了面小镜子，出门前照一下" },
    { id: "m_g_mirror", name: "梳妆镜", emoji: "🪞", fen: 4500, cat: "洗护美妆", wish: "出门前看一眼，今天也很美" },
    { id: "x_g_care_body", name: "身体乳", emoji: "🧴", fen: 1280, cat: "洗护美妆", wish: "洗完澡趁湿涂，皮肤不会发紧" },
    { id: "m_g_bathset", name: "洗浴套装", emoji: "🛀", fen: 4900, cat: "洗护美妆", wish: "从头发到脚趾，都香香的" },
    { id: "x_g_care_shower", name: "沐浴露", emoji: "🛁", fen: 1280, cat: "洗护美妆", wish: "换了瓶味道淡的，你皮肤敏感别用太冲的" },
    { id: "m_g_mosquito", name: "驱蚊套装", emoji: "🦟", fen: 1900, cat: "洗护美妆", wish: "夏天睡整觉，不被嗡嗡吵" },
    { id: "x_g_care_shampoo", name: "洗发水", emoji: "🧴", fen: 1580, cat: "洗护美妆", wish: "你说头皮容易油，买了瓶控油的试试" },
    { id: "m_g_beautylip", name: "口红", emoji: "💋", fen: 12800, cat: "洗护美妆", wish: "涂上它，我多说两句好听的" },
    { id: "x_g_care_rinse", name: "护发素", emoji: "💇", fen: 980, cat: "洗护美妆", wish: "洗完头别省这一步，不然梳不开" },
    { id: "m_g_beautyperfume", name: "香水", emoji: "🫧", fen: 26800, cat: "洗护美妆", wish: "喷一点，走近了才闻得到" },
    { id: "x_g_care_mask", name: "发膜", emoji: "🧖", fen: 1980, cat: "洗护美妆", wish: "周末有空做个发膜，头发会软很多" },

    /* 香气 */
    { id: "x_g_scent_incense", name: "线香", emoji: "🪵", fen: 980, cat: "香气", wish: "买了盒檀香，你睡前点一支，别烧一半就吹了" },
    { id: "x_g_scent_stone", name: "扩香石", emoji: "🪨", fen: 1280, cat: "香气", wish: "扩香石放你桌上了，滴两滴就行，别倒太多" },
    { id: "x_g_scent_sachet", name: "衣橱香袋", emoji: "🌸", fen: 580, cat: "香气", wish: "衣柜里挂了个香袋，找衣服的时候会闻到" },
    { id: "x_g_scent_perfume", name: "香水小样", emoji: "💐", fen: 1980, cat: "香气", wish: "柜台上闻了一圈，挑了支不冲的给你试试" },
    { id: "x_g_scent_spray", name: "香氛喷雾", emoji: "💨", fen: 880, cat: "香气", wish: "枕头边喷了一点，闻着像晒过太阳的被子" },
    { id: "x_g_scent_sage", name: "鼠尾草", emoji: "🌿", fen: 680, cat: "香气", wish: "买了束鼠尾草，你说屋里该有点清清爽爽的味道" },
    { id: "x_g_scent_orange", name: "柑橘香膏", emoji: "🍊", fen: 480, cat: "香气", wish: "剥橘子的时候想起这个，给你买了一小盒" },
    { id: "x_g_scent_chip", name: "雪松香片", emoji: "🪵", fen: 680, cat: "香气", wish: "衣柜里夹了两片雪松，木头味很淡" },
    { id: "x_g_scent_car", name: "车载香薰", emoji: "🚗", fen: 1280, cat: "香气", wish: "你车上那股味该换了，挂个清淡的" },
    { id: "x_g_scent_lamp", name: "香薰灯", emoji: "💡", fen: 1680, cat: "香气", wish: "那种小小的香薰灯，睡前开着不刺眼" },
    { id: "x_g_scent_oil", name: "精油", emoji: "🌱", fen: 1580, cat: "香气", wish: "买了瓶甜橙精油，滴在扩香石上整屋都是甜的" },
    { id: "x_g_scent_osman", name: "桂花香囊", emoji: "🌼", fen: 380, cat: "香气", wish: "路过桂花树下买的，装了一小袋给你" },
    { id: "x_g_scent_whitetea", name: "白茶香薰", emoji: "🍵", fen: 1980, cat: "香气", wish: "白茶味很轻，不像香水那么闹，适合你" },
    { id: "x_g_scent_wood", name: "木质调香水", emoji: "🪵", fen: 6800, cat: "香气", wish: "你说喜欢木头味，这支留香不久，正好" },
    { id: "x_g_scent_warmer", name: "暖手香袋", emoji: "🔥", fen: 580, cat: "香气", wish: "冬天手冷就攥着这个，还有点淡淡的香气" },
    { id: "x_g_scent_bodymist", name: "浴后香雾", emoji: "🛁", fen: 980, cat: "香气", wish: "洗完澡喷一点，像刚晒过的衣服那样干净" },
    { id: "x_g_scent_bookmark", name: "书签香片", emoji: "🔖", fen: 380, cat: "香气", wish: "书里夹一片，翻到那页就有味道" },
    { id: "x_g_scent_sandal", name: "檀香", emoji: "🪵", fen: 680, cat: "香气", wish: "点了根檀香，屋里一下就静了" },

    /* 照顾 */
    { id: "m_g_warmer", name: "暖手宝", emoji: "🔥", fen: 4900, cat: "照顾", wish: "手冷就捂一下" },
    { id: "x_g_hotbag", name: "热水袋", emoji: "♨️", fen: 1200, cat: "照顾", wish: "灌好热水袋了，被窝不会凉了" },
    { id: "m_g_bandaid", name: "创可贴", emoji: "🩹", fen: 500, cat: "照顾", wish: "磕磕碰碰的，有我呢" },
    { id: "x_g_vit", name: "维C", emoji: "💊", fen: 880, cat: "照顾", wish: "换季容易感冒，维C放你桌上了" },
    { id: "m_g_mask", name: "口罩", emoji: "😷", fen: 990, cat: "照顾", wish: "人多的地方，戴好再出门" },
    { id: "x_g_thermometer", name: "体温计", emoji: "🌡️", fen: 880, cat: "照顾", wish: "体温计放你包里了，不舒服先量一下" },
    { id: "m_g_pill", name: "感冒药", emoji: "💊", fen: 2200, cat: "照顾", wish: "抽屉里备着，用不上最好" },
    { id: "x_g_warmpatch", name: "暖贴", emoji: "🔥", fen: 680, cat: "照顾", wish: "腰上贴了暖贴，别硬扛着" },
    { id: "m_g_medfever", name: "退烧药", emoji: "💉", fen: 1800, cat: "照顾", wish: "烧到难受才吃，吃完好好睡" },
    { id: "x_g_throatdrop", name: "润喉糖", emoji: "🍬", fen: 380, cat: "照顾", wish: "嗓子哑了就含一颗，我买了润喉糖放你桌上" },
    { id: "m_g_medanti", name: "消炎药", emoji: "🧪", fen: 2600, cat: "照顾", wish: "伤口发炎别硬扛，按时吃" },
    { id: "x_g_footbathbag", name: "泡脚包", emoji: "🦶", fen: 1280, cat: "照顾", wish: "买了泡脚的药包，晚上泡完脚再睡，会松快些" },
    { id: "m_g_medpain", name: "止痛药", emoji: "🩺", fen: 2000, cat: "照顾", wish: "疼得睡不着就吃一片，别忍着" },
    { id: "x_g_neckpatch", name: "一片膏药", emoji: "🩹", fen: 980, cat: "照顾", wish: "你肩颈那块总僵，膏药给你贴在衣领里了" },
    { id: "m_g_medstomach", name: "胃药", emoji: "🫙", fen: 2400, cat: "照顾", wish: "胃不舒服冲一包，别空着肚子" },
    { id: "x_g_hotcompress", name: "热敷袋", emoji: "♨️", fen: 1580, cat: "照顾", wish: "热敷袋灌好了，肚子不舒服就捂一会儿" },
    { id: "m_g_medcough", name: "止咳糖浆", emoji: "🍯", fen: 1900, cat: "照顾", wish: "咳得厉害喝一口，甜的润嗓子" },
    { id: "x_g_nasalspray", name: "鼻喷", emoji: "👃", fen: 1280, cat: "照顾", wish: "鼻子堵得难受，给你买了瓶喷的，睡前用" },
    { id: "m_g_medeye", name: "眼药水", emoji: "💧", fen: 1600, cat: "照顾", wish: "看久了滴一滴，眼睛也要歇" },
    { id: "x_g_wipes", name: "消毒湿巾", emoji: "🧻", fen: 480, cat: "照顾", wish: "包里塞了消毒湿巾，在外面用得上" },
    { id: "m_g_medfloral", name: "花露水", emoji: "🌿", fen: 1400, cat: "照顾", wish: "夏天蚊子多，出门前喷一点" },
    { id: "x_g_medkit", name: "小药包", emoji: "🩺", fen: 1800, cat: "照顾", wish: "给你配了个小药包，常用的都在里面了" },
    { id: "m_g_medvc", name: "维生素C", emoji: "🍊", fen: 4600, cat: "照顾", wish: "一天一片，少感冒一次是一次" },
    { id: "x_g_restday", name: "休息一天", emoji: "🌤️", fen: 0, cat: "照顾", wish: "今天别加班了，我替你把事情挡着，好好歇一天" },

    /* 夜里 */
    { id: "g_pillow", name: "抱枕", emoji: "🧸", fen: 6800, cat: "夜里", wish: "抱着它，像抱着一点安心" },
    { id: "g_sleep_mask", name: "遮光眼罩", emoji: "😴", fen: 2200, cat: "夜里", wish: "关灯，今天到这里就好" },
    { id: "g_night_light", name: "小夜灯", emoji: "🌙", fen: 3500, cat: "夜里", wish: "起夜的时候不刺眼" },
    { id: "g_warm_eye", name: "热敷眼罩", emoji: "♨️", fen: 2900, cat: "夜里", wish: "看了一天屏幕，歇一歇" },
    { id: "g_goodnight_kiss", name: "晚安吻", emoji: "💋", fen: 0, cat: "夜里", wish: "轻轻一下，今天圆满" },
    { id: "g_blanket", name: "小毯子", emoji: "🛌", fen: 9900, cat: "夜里", wish: "夜里凉，盖好" },
    { id: "g_white_noise", name: "白噪音一晚", emoji: "🎵", fen: 1500, cat: "夜里", wish: "雨声或海浪，你挑" },
    { id: "m_g_candle", name: "香薰", emoji: "🕯️", fen: 3900, cat: "夜里", wish: "闻着它，放松一下" },
    { id: "x_g_sunq", name: "晒过的被子", emoji: "🛏️", fen: 0, cat: "夜里", wish: "今天太阳好，被子晒过了，今晚睡得香" },
    { id: "m_g_eyemask", name: "蒸汽眼罩", emoji: "😌", fen: 1290, cat: "夜里", wish: "戴上睡个好觉，梦里我来找你" },
    { id: "x_g_earplug", name: "一副软耳塞", emoji: "🎧", fen: 380, cat: "夜里", wish: "你睡眠浅，买了副软耳塞，今晚试试" },
    { id: "m_g_couchblanket", name: "沙发盖毯", emoji: "🛋️", fen: 7900, cat: "夜里", wish: "窝进沙发，也有暖和的一角" },
    { id: "x_g_pillow", name: "乳胶枕", emoji: "🛌", fen: 12800, cat: "夜里", wish: "枕头塌了，给你换个乳胶的，脖子会舒服些" },
    { id: "m_g_sachet", name: "助眠香囊", emoji: "🌾", fen: 2300, cat: "夜里", wish: "放在枕头边，梦都会变软" },
    { id: "x_g_eyemask", name: "真丝眼罩", emoji: "😴", fen: 1980, cat: "夜里", wish: "买了副真丝眼罩，遮光，午休能睡踏实" },
    { id: "x_g_clock", name: "床头小钟", emoji: "⏰", fen: 1480, cat: "夜里", wish: "给你买了个床头小钟，不刺眼，看时间方便" },
    { id: "x_g_blanket", name: "一条薄毯", emoji: "🧣", fen: 4200, cat: "夜里", wish: "办公室空调太冷，给你放了条薄毯在椅背上" },
    { id: "x_g_pillowcase", name: "凉感枕套", emoji: "🛏️", fen: 2800, cat: "夜里", wish: "给你换了个枕套，夏天枕着不闷" },
    { id: "x_g_lavenderbag", name: "薰衣草香包", emoji: "🪻", fen: 980, cat: "夜里", wish: "缝了个薰衣草香包，塞你枕头底下好睡" },
    { id: "x_g_whitenoise", name: "白噪音", emoji: "🌧️", fen: 0, cat: "夜里", wish: "今晚给你放白噪音，雨声那种，听着容易睡" },
    { id: "x_g_warmsocks", name: "暖脚袜", emoji: "🧦", fen: 1280, cat: "夜里", wish: "买了双毛茸茸的袜子，脚暖了才睡得着" },
    { id: "x_g_hugpillow", name: "一只抱枕", emoji: "🫂", fen: 3200, cat: "夜里", wish: "看到个抱枕挺软，给你放床上了" },

    /* 书房 */
    { id: "m_g_notebook", name: "笔记本", emoji: "📔", fen: 2200, cat: "书房", wish: "记下想跟你说的话" },
    { id: "x_g_bookmark", name: "一枚书签", emoji: "🔖", fen: 280, cat: "书房", wish: "看到个木质书签，上头刻了句你爱听的话" },
    { id: "m_g_calendar", name: "台历", emoji: "📅", fen: 1800, cat: "书房", wish: "一天撕一页，页页都是你" },
    { id: "x_g_notebook", name: "一本空白本", emoji: "📓", fen: 1800, cat: "书房", wish: "给你买了本空白的，想到什么就往上写" },
    { id: "m_g_pen", name: "中性笔", emoji: "🖊️", fen: 660, cat: "书房", wish: "写字的时候，想着点我" },
    { id: "x_g_albumbook", name: "一本相册", emoji: "📔", fen: 4800, cat: "书房", wish: "把咱们的照片洗出来了，买了本相册收着" },
    { id: "m_g_stickynote", name: "便利贴", emoji: "📝", fen: 800, cat: "书房", wish: "想到什么，随手写给我" },
    { id: "x_g_frame", name: "一个相框", emoji: "🖼️", fen: 2800, cat: "书房", wish: "挑了个相框，那张合照洗出来摆你桌上" },
    { id: "m_g_pencil", name: "铅笔套装", emoji: "✏️", fen: 900, cat: "书房", wish: "写错了能擦，没关系的" },
    { id: "x_g_calendar", name: "一本台历", emoji: "📅", fen: 1200, cat: "书房", wish: "新一年的台历，每页都留了地方给你写东西" },
    { id: "m_g_bookmark", name: "书签", emoji: "🔖", fen: 900, cat: "书房", wish: "读到哪页，就停在哪页" },
    { id: "x_g_booklight", name: "夹书灯", emoji: "🔦", fen: 1200, cat: "书房", wish: "这个灯能夹在书页上，你晚上看书不费眼" },
    { id: "m_g_books", name: "一套好书", emoji: "📚", fen: 8900, cat: "书房", wish: "睡前读几页，我藏在故事里" },
    { id: "x_g_goodbook", name: "一本好书", emoji: "📕", fen: 2800, cat: "书房", wish: "看到这本书就想到你，买回来放你床头了" },
    { id: "m_g_fountainpen", name: "钢笔", emoji: "🖋️", fen: 8800, cat: "书房", wish: "认真写字的人，最好看了" },
    { id: "x_g_inkrefill", name: "几管墨囊", emoji: "🖋️", fen: 380, cat: "书房", wish: "你那支钢笔该没墨了，给你备了几管" },
    { id: "x_g_paperweight", name: "镇纸", emoji: "⚖️", fen: 2200, cat: "书房", wish: "这块镇纸有点分量，写字的时候纸就不会乱跑了" },
    { id: "x_g_deskmat", name: "书桌垫", emoji: "🖱️", fen: 1800, cat: "书房", wish: "给你铺了块桌垫，手腕搁上去不硌" },
    { id: "x_g_bookstand", name: "一副书立", emoji: "📚", fen: 980, cat: "书房", wish: "你的书老往两边倒，买副书立夹住就好" },
    { id: "x_g_letterpaper", name: "一沓信纸", emoji: "✉️", fen: 880, cat: "书房", wish: "给你买了沓信纸，哪天想写信给我就用这个" },

    /* 数码 */
    { id: "m_g_powerbank", name: "充电宝", emoji: "🔋", fen: 5900, cat: "数码", wish: "随时满格，不怕联系不上我" },
    { id: "x_g_phonestand", name: "手机支架", emoji: "📱", fen: 1200, cat: "数码", wish: "买了个手机支架，你躺着看视频不用举着" },
    { id: "m_g_cable", name: "数据线", emoji: "⚡", fen: 1990, cat: "数码", wish: "新的给你，别再将就用旧的" },
    { id: "x_g_digi_earbuds", name: "蓝牙耳机", emoji: "🎧", fen: 16800, cat: "数码", wish: "你通勤路上总没东西听，这副耳机续航长" },
    { id: "m_g_powerstrip", name: "插线板", emoji: "🔌", fen: 3900, cat: "数码", wish: "插座够用，手机随时满电" },
    { id: "x_g_digi_case", name: "手机壳", emoji: "📱", fen: 2800, cat: "数码", wish: "挑了个素色的壳，不花哨，摔了也不心疼" },
    { id: "m_g_fan", name: "小风扇", emoji: "🌀", fen: 4900, cat: "数码", wish: "夏天随身带的风" },
    { id: "x_g_digi_glass", name: "钢化膜", emoji: "🛡️", fen: 980, cat: "数码", wish: "你屏幕那道划痕该遮一下了，贴膜买好了" },
    { id: "m_g_mousepad", name: "鼠标垫", emoji: "🖱️", fen: 2200, cat: "数码", wish: "手腕底下垫着，舒服一点" },
    { id: "x_g_digi_speaker", name: "蓝牙音箱", emoji: "🔊", fen: 12800, cat: "数码", wish: "周末在家放歌用这个，比手机外放好多了" },
    { id: "m_g_flashlight", name: "小手电", emoji: "🔦", fen: 1500, cat: "数码", wish: "晚上找东西，不用摸黑" },
    { id: "x_g_digi_stand", name: "桌面支架", emoji: "📐", fen: 1280, cat: "数码", wish: "手机架起来看，别再低头驼着背" },
    { id: "m_g_camera", name: "相机", emoji: "📷", fen: 33440, cat: "数码", wish: "以后的日子，都用它记下来" },
    { id: "x_g_digi_wireless", name: "无线充电器", emoji: "⚡", fen: 6800, cat: "数码", wish: "桌上放一个，手机往上一搁就充电" },
    { id: "m_g_radio", name: "收音机", emoji: "📻", fen: 9900, cat: "数码", wish: "老歌电台，配晚饭刚刚好" },
    { id: "x_g_digi_usb", name: "U盘", emoji: "💾", fen: 2800, cat: "数码", wish: "你要的那个文件我拷进 U 盘了，别总传微信" },
    { id: "m_g_keyboard", name: "机械键盘", emoji: "⌨️", fen: 12900, cat: "数码", wish: "打字再忙，也要记得回我" },
    { id: "x_g_digi_mouse", name: "鼠标", emoji: "🖱️", fen: 8800, cat: "数码", wish: "你那个滚轮不顺了，换一个" },
    { id: "m_g_projector", name: "投影仪", emoji: "📽️", fen: 29900, cat: "数码", wish: "客厅变小影院，只放我们爱看的" },
    { id: "x_g_digi_lamp", name: "台灯", emoji: "🪔", fen: 15800, cat: "数码", wish: "你总在暗处看屏幕，台灯放桌上了，光线柔一点" },

    /* 花草 */
    { id: "m_g_plant", name: "小绿植", emoji: "🪴", fen: 3200, cat: "花草", wish: "养着它，像我们养这段日子" },
    { id: "x_g_plant", name: "一小盆绿植", emoji: "🪴", fen: 1580, cat: "花草", wish: "给你桌上挑了盆小绿萝，看着心情好" },
    { id: "m_g_vase", name: "花瓶", emoji: "🏺", fen: 4200, cat: "花草", wish: "下次送的花，就有地方放了" },
    { id: "x_g_succulent", name: "一盆多肉", emoji: "🌵", fen: 1280, cat: "花草", wish: "挑了盆多肉，不用老浇水，好养" },
    { id: "x_g_freshflower", name: "一束鲜切花", emoji: "💐", fen: 2800, cat: "花草", wish: "花店进了新鲜的，给你带了一束，回去记得剪个根" },
    { id: "x_g_driedflower", name: "干花束", emoji: "🌾", fen: 2200, cat: "花草", wish: "买了束干花，插瓶里能放很久，不用管它" },
    { id: "x_g_vase", name: "一只花瓶", emoji: "🏺", fen: 3200, cat: "花草", wish: "挑了个素净的花瓶，配你桌上那束花正好" },
    { id: "x_g_flowerseeds", name: "一把花种", emoji: "🌱", fen: 480, cat: "花草", wish: "买了包花种，阳台上能种出一小片" },
    { id: "x_g_handshovel", name: "一把小铲", emoji: "🪏", fen: 880, cat: "花草", wish: "种花用的小铲子，给你配了一把，别再拿勺子挖了" },
    { id: "x_g_plantfood", name: "营养液", emoji: "🧪", fen: 680, cat: "花草", wish: "你那盆绿植该施肥了，营养液放阳台了" },
    { id: "x_g_planter", name: "陶土花盆", emoji: "🪴", fen: 1580, cat: "花草", wish: "挑了个陶土的盆，透气，花不容易烂根" },
    { id: "x_g_bonsai", name: "小盆景", emoji: "🎋", fen: 4800, cat: "花草", wish: "看到盆小松挺精神，抱回来放你窗台了" },
    { id: "x_g_orchid", name: "一盆兰花", emoji: "🌸", fen: 6800, cat: "花草", wish: "你上次说喜欢兰花，开花的时候我给你搬过来" },
    { id: "x_g_mossland", name: "苔藓小景", emoji: "🍀", fen: 2200, cat: "花草", wish: "做了个小苔藓景，搁桌上看着安静" },
    { id: "x_g_herbpot", name: "一盆薄荷", emoji: "🌿", fen: 1280, cat: "花草", wish: "种了盆薄荷，做饭的时候掐两片，味道好" },
    { id: "x_g_wateringcan", name: "小喷壶", emoji: "🚿", fen: 980, cat: "花草", wish: "喷壶放阳台了，浇花别再拿杯子泼了" },
    { id: "x_g_flowerpress", name: "押花器", emoji: "🗞️", fen: 1280, cat: "花草", wish: "买了押花器，路上捡的好看的花能压成书签" },
    { id: "x_g_pottingsoil", name: "一袋营养土", emoji: "🪨", fen: 680, cat: "花草", wish: "土给你换了一袋，那盆该换盆了" },

    /* 运动 */
    { id: "m_g_yogamat", name: "瑜伽垫", emoji: "🧘", fen: 6900, cat: "运动", wish: "铺开是健身房，卷起来是家" },
    { id: "x_g_bottle", name: "运动水壶", emoji: "🍼", fen: 1580, cat: "运动", wish: "买了个运动水壶，你上班带水正好" },
    { id: "m_g_dumbbell", name: "小哑铃", emoji: "🏋️", fen: 5900, cat: "运动", wish: "举两下就算练过，我不笑话你" },
    { id: "x_g_jumprope", name: "跳绳", emoji: "🪢", fen: 680, cat: "运动", wish: "跳绳给你放门口了，饭后跳两百下就够" },
    { id: "x_g_shuttlecock", name: "一筒羽毛球", emoji: "🏸", fen: 1280, cat: "运动", wish: "买了筒羽毛球，周末去球场打一会儿" },
    { id: "x_g_runsocks", name: "跑步袜", emoji: "🧦", fen: 880, cat: "运动", wish: "这双袜子跑步不磨脚，给你买了两双换着穿" },
    { id: "x_g_sporttowel", name: "运动毛巾", emoji: "🧣", fen: 680, cat: "运动", wish: "给你备了条运动毛巾，出汗了擦一把" },
    { id: "x_g_resistanceband", name: "拉伸带", emoji: "🎗️", fen: 980, cat: "运动", wish: "久坐之后拉一拉，带子给你放椅子边了" },
    { id: "x_g_kneepad", name: "一副护膝", emoji: "🦵", fen: 1800, cat: "运动", wish: "爬山给你带副护膝，膝盖别受凉" },
    { id: "x_g_shaker", name: "摇摇杯", emoji: "🥤", fen: 1280, cat: "运动", wish: "给你买了个摇摇杯，冲东西摇一摇就匀了" },
    { id: "x_g_yogablock", name: "瑜伽砖", emoji: "🧱", fen: 1580, cat: "运动", wish: "买两块瑜伽砖，手够不着的地方垫一下就行" },
    { id: "x_g_runningbelt", name: "跑步腰包", emoji: "🎒", fen: 1280, cat: "运动", wish: "这个腰包手机钥匙都能装，跑步不用攥手里了" },
    { id: "x_g_racket", name: "一支球拍", emoji: "🏸", fen: 4800, cat: "运动", wish: "挑了支轻一点的拍子，你拿着不容易累" },
    { id: "x_g_foamroller", name: "泡沫轴", emoji: "🛼", fen: 2200, cat: "运动", wish: "泡沫轴放你床边了，滚一滚腿就没那么酸" },
    { id: "x_g_goggles", name: "泳镜", emoji: "🥽", fen: 2800, cat: "运动", wish: "夏天去游泳吧，泳镜我给你买好了" },
    { id: "x_g_frisbee", name: "软飞盘", emoji: "🥏", fen: 980, cat: "运动", wish: "买了个软飞盘，周末找片草地扔一会儿" },
    { id: "x_g_sportband", name: "运动手环", emoji: "⌚", fen: 8800, cat: "运动", wish: "给你买了个手环，记步数也看心率，别盯得太紧" },
    { id: "x_g_sport_insoles", name: "散步鞋垫", emoji: "👟", fen: 380, cat: "运动", wish: "垫了这双，走一天脚也不酸" },

    /* 出门 */
    { id: "g_umbrella", name: "晴雨伞", emoji: "☂️", fen: 4500, cat: "出门", wish: "下雨的时候，我替你撑" },
    { id: "g_ticket", name: "一张车票", emoji: "🎫", fen: 6600, cat: "出门", wish: "下一站，去见你" },
    { id: "g_movie_ticket", name: "电影票", emoji: "🎬", fen: 3990, cat: "出门", wish: "靠边的两个位置，我买好了" },
    { id: "g_picnic", name: "野餐垫", emoji: "🧺", fen: 5800, cat: "出门", wish: "周末铺在草地上，带点吃的" },
    { id: "g_postcard", name: "手写明信片", emoji: "✉️", fen: 660, cat: "出门", wish: "寄往你在的城市" },
    { id: "g_tote", name: "帆布袋", emoji: "👜", fen: 3900, cat: "出门", wish: "能装下你一天的零碎" },
    { id: "g_polaroid", name: "拍立得相纸", emoji: "📸", fen: 4500, cat: "出门", wish: "下一张合照，要留好" },
    { id: "m_g_umbrella", name: "雨伞", emoji: "☂️", fen: 4500, cat: "出门", wish: "下雨天，我替你撑" },
    { id: "x_g_umb", name: "一把伞", emoji: "☂️", fen: 2990, cat: "出门", wish: "明天有雨，伞我放你包里了" },
    { id: "m_g_train", name: "车票", emoji: "🚄", fen: 6660, cat: "出门", wish: "下一站，去见你" },
    { id: "x_g_raincoat", name: "一件雨衣", emoji: "🧥", fen: 4200, cat: "出门", wish: "最近老下雨，雨衣放你门口了，别淋着" },
    { id: "m_g_plane", name: "机票", emoji: "✈️", fen: 131400, cat: "出门", wish: "攒够思念，就飞过去" },
    { id: "x_g_umbrella2", name: "一把大伞", emoji: "☂️", fen: 3600, cat: "出门", wish: "买了把大伞，两个人也能一起撑" },
    { id: "m_g_camp", name: "露营", emoji: "⛺", fen: 19900, cat: "出门", wish: "星星当被子，你当枕头" },
    { id: "x_g_taxi", name: "打车", emoji: "🚕", fen: 3000, cat: "出门", wish: "下雨天别挤地铁了，打个车回去" },
    { id: "m_g_beach", name: "海边", emoji: "🏖️", fen: 52000, cat: "出门", wish: "浪打过来的时候，我先想到你" },
    { id: "x_g_market", name: "逛超市", emoji: "🛒", fen: 0, cat: "出门", wish: "晚上去逛超市吧，你挑你爱吃的" },
    { id: "m_g_spring", name: "温泉", emoji: "♨️", fen: 15800, cat: "出门", wish: "泡走疲惫，只剩想你" },
    { id: "x_g_park", name: "公园走走", emoji: "⛲", fen: 0, cat: "出门", wish: "今天天气好，陪我去河边走走" },
    { id: "m_g_route", name: "旅行攻略", emoji: "🗺️", fen: 0, cat: "出门", wish: "路线排好了，你人到场就行" },
    { id: "x_g_parkfun", name: "游乐园", emoji: "🎡", fen: 12800, cat: "出门", wish: "周末去游乐园吧，过山车我陪你" },
    { id: "m_g_nightmarket", name: "夜市漫步", emoji: "🏮", fen: 3000, cat: "出门", wish: "从头吃到尾，牵着走" },
    { id: "x_g_show", name: "看展", emoji: "🖼️", fen: 3200, cat: "出门", wish: "最近新开了个展，周末一起去" },
    { id: "m_g_sunrise", name: "看日出", emoji: "🌅", fen: 0, cat: "出门", wish: "今晚早点睡，明早我叫你" },

    /* 陪伴 */
    { id: "g_walk", name: "一起散步", emoji: "🚶", fen: 0, cat: "陪伴", wish: "不赶时间，走一小段就好" },
    { id: "g_hug", name: "抱一下", emoji: "🤗", fen: 0, cat: "陪伴", wish: "隔着世界也抱得到" },
    { id: "g_dinner", name: "陪你吃饭", emoji: "🍽️", fen: 0, cat: "陪伴", wish: "今天想听你说说这一天" },
    { id: "g_listen", name: "听你说心事", emoji: "👂", fen: 0, cat: "陪伴", wish: "慢慢讲，我一直在" },
    { id: "g_story", name: "讲个睡前故事", emoji: "📖", fen: 0, cat: "陪伴", wish: "只讲给你一个人听" },
    { id: "g_hand", name: "手牵手", emoji: "🤝", fen: 0, cat: "陪伴", wish: "过马路的时候别松开" },
    { id: "g_sunset", name: "一起看日落", emoji: "🌇", fen: 0, cat: "陪伴", wish: "今天的云很好看，想和你一起看" },
    { id: "m_g_hug", name: "拥抱", emoji: "🤗", fen: 0, cat: "陪伴", wish: "抱一下，隔着世界也抱得到" },
    { id: "x_g_teddy", name: "小熊", emoji: "🧸", fen: 6600, cat: "陪伴", wish: "看到一只小熊很像你，就抱回来了" },
    { id: "m_g_kiss", name: "亲亲", emoji: "😘", fen: 0, cat: "陪伴", wish: "亲一下，不许躲" },
    { id: "x_g_wakeup", name: "叫你起床", emoji: "⏰", fen: 0, cat: "陪伴", wish: "明天早上我打电话叫你起床" },
    { id: "m_g_night", name: "晚安", emoji: "🛌", fen: 0, cat: "陪伴", wish: "替你盖好被子了" },
    { id: "x_g_light", name: "留一盏灯", emoji: "💡", fen: 0, cat: "陪伴", wish: "你还没回来，我先给你留着灯" },
    { id: "m_g_soup", name: "一碗热汤", emoji: "🍲", fen: 2200, cat: "陪伴", wish: "天冷，先喝口热的" },
    { id: "x_g_pickup", name: "雨天接你", emoji: "☔", fen: 0, cat: "陪伴", wish: "外面下雨了，你别动我来接你" },
    { id: "m_g_letter", name: "一封信", emoji: "✉️", fen: 0, cat: "陪伴", wish: "话放信里了，慢慢看" },
    { id: "x_g_cheer", name: "一句加油", emoji: "💪", fen: 0, cat: "陪伴", wish: "今天辛苦了，不管怎样有我呢" },
    { id: "m_g_couplecup", name: "情侣杯", emoji: "🥂", fen: 3900, cat: "陪伴", wish: "一对杯子，早上的第一杯给你" },
    { id: "x_g_chat", name: "陪你聊天", emoji: "💬", fen: 0, cat: "陪伴", wish: "睡不着就跟我说说话，我听着" },
    { id: "m_g_couplewear", name: "情侣装", emoji: "👕", fen: 18800, cat: "陪伴", wish: "穿一样的出门，别人就知道你是我的" },
    { id: "x_g_read", name: "读一段书", emoji: "📖", fen: 0, cat: "陪伴", wish: "睡前给你读一页书，助眠的" },
    { id: "m_g_lock", name: "同心锁", emoji: "🔒", fen: 6600, cat: "陪伴", wish: "锁在一起，钥匙我扔了" },
    { id: "x_g_playlist", name: "挑歌单", emoji: "🎧", fen: 0, cat: "陪伴", wish: "给你挑了个歌单，睡前听挺好" },
    { id: "m_g_couavatar", name: "情侣头像", emoji: "🖼️", fen: 0, cat: "陪伴", wish: "换上，让所有人都知道" },
    { id: "x_g_beside", name: "陪你加班", emoji: "📚", fen: 0, cat: "陪伴", wish: "你先忙，我就在旁边陪着你" },
    { id: "m_g_coudiary", name: "情侣日记", emoji: "📓", fen: 2800, cat: "陪伴", wish: "一本日记，两个人一起写" },
    { id: "x_g_hug", name: "一个拥抱", emoji: "🫂", fen: 0, cat: "陪伴", wish: "累了就过来，先抱一下再继续" },
    { id: "m_g_couframe", name: "情侣相框", emoji: "🏞️", fen: 1800, cat: "陪伴", wish: "把我们的合照放进去" },

    /* 手写 */
    { id: "g_letter", name: "一封手写信", emoji: "💌", fen: 0, cat: "手写", wish: "话都写进去了，慢慢看" },
    { id: "g_sticky", name: "手写便签", emoji: "📝", fen: 0, cat: "手写", wish: "贴在你看得见的地方" },
    { id: "g_doodle", name: "随手小画", emoji: "🎨", fen: 0, cat: "手写", wish: "画得不好，但只画给你" },
    { id: "g_quote", name: "读书摘抄", emoji: "📑", fen: 0, cat: "手写", wish: "这一句让我想起你" },
    { id: "g_wishlist", name: "愿望清单", emoji: "📋", fen: 0, cat: "手写", wish: "把想做的事一件件写下来" },
    { id: "g_voice_note", name: "晚安语音", emoji: "🎙️", fen: 0, cat: "手写", wish: "听一遍再睡" },
    { id: "x_g_craft_puzzle", name: "拼图", emoji: "🧩", fen: 2800, cat: "手写", wish: "买了盒一千片的，周末一起拼，别急着看结局" },
    { id: "x_g_craft_clay", name: "陶艺体验", emoji: "🏺", fen: 9800, cat: "手写", wish: "周末去拉坯吧，做歪了也算我们的" },
    { id: "x_g_craft_book", name: "手账本", emoji: "📔", fen: 3800, cat: "手写", wish: "给你买了本手账，想记什么就往上贴" },
    { id: "x_g_craft_tape", name: "和纸胶带", emoji: "🎨", fen: 1280, cat: "手写", wish: "买齐了几种颜色，配你那本手账正好" },
    { id: "x_g_craft_embroid", name: "刺绣材料包", emoji: "🪡", fen: 1980, cat: "手写", wish: "绣个歪歪扭扭的也行，做完我给你裱起来" },
    { id: "x_g_craft_yarn", name: "毛线团", emoji: "🧶", fen: 1280, cat: "手写", wish: "你上次说想织围巾，先给你起个头" },
    { id: "x_g_craft_hook", name: "钩针", emoji: "🪝", fen: 680, cat: "手写", wish: "针买了，线也买了，别再说手痒没工具" },
    { id: "x_g_craft_water", name: "水彩套装", emoji: "🎨", fen: 6800, cat: "手写", wish: "挑了十二色，够你画一整本" },
    { id: "x_g_craft_dryflower", name: "干花相框", emoji: "🖼️", fen: 1980, cat: "手写", wish: "路边那几朵花晒干了，夹进相框就留住了" },
    { id: "x_g_craft_candle", name: "蜡烛套件", emoji: "🕯️", fen: 2800, cat: "手写", wish: "自己做的蜡烛味道怪一点也没关系" },
    { id: "x_g_craft_leather", name: "皮革钥匙扣", emoji: "🔑", fen: 1280, cat: "手写", wish: "给你刻了个字母，别弄丢" },
    { id: "x_g_craft_postcard", name: "手绘明信片", emoji: "💌", fen: 580, cat: "手写", wish: "画了张丑丑的明信片，寄给你" },
    { id: "x_g_craft_coaster", name: "编织杯垫", emoji: "🧺", fen: 880, cat: "手写", wish: "杯垫自己编的，放在你杯子上歪了一点" },
    { id: "x_g_craft_dye", name: "天然染布", emoji: "🧵", fen: 1980, cat: "手写", wish: "用茶叶染了块布，颜色很淡，适合你" },
    { id: "x_g_craft_spoon", name: "木工小件", emoji: "🪚", fen: 2800, cat: "手写", wish: "做了个小木勺，丑是丑了点，能用" },
    { id: "x_g_craft_starmap", name: "星图海报", emoji: "🌌", fen: 3800, cat: "手写", wish: "你生日那天的星空，我找人印出来了" },

    /* 娱乐 */
    { id: "g_listen_music", name: "一起听歌", emoji: "🎧", fen: 0, cat: "娱乐", wish: "歌单已经排好，只等你" },
    { id: "g_ktv", name: "一首 KTV", emoji: "🎤", fen: 1990, cat: "娱乐", wish: "跑调也唱给你听" },
    { id: "g_game", name: "双人游戏券", emoji: "🎮", fen: 3900, cat: "娱乐", wish: "输的人负责买奶茶" },
    { id: "g_boardgame", name: "桌游之夜", emoji: "🎲", fen: 5900, cat: "娱乐", wish: "规则我来读，你只管玩" },
    { id: "g_movie_night", name: "电影之夜", emoji: "🍿", fen: 4900, cat: "娱乐", wish: "爆米花要多放一点" },
    { id: "g_book_fund", name: "读书基金", emoji: "📚", fen: 5200, cat: "娱乐", wish: "看到喜欢的书就买" },
    { id: "g_concert", name: "一起看现场", emoji: "🎸", fen: 13140, cat: "娱乐", wish: "等一场我们都喜欢的演出" },
    { id: "m_g_concert", name: "演唱会", emoji: "🎤", fen: 131400, cat: "娱乐", wish: "合唱那首歌时，你要看我" },
    { id: "m_g_claw", name: "抓娃娃", emoji: "🕹️", fen: 2000, cat: "娱乐", wish: "抓不到你，抓个替身也行" },
    { id: "m_g_ktv", name: "K歌", emoji: "🎙️", fen: 6660, cat: "娱乐", wish: "情歌都唱给你，跑调也归你" },
    { id: "m_g_telescope", name: "天文馆约会", emoji: "🔭", fen: 8000, cat: "娱乐", wish: "假装星星很近，我们更近" },
    { id: "m_g_gamenight", name: "双人游戏夜", emoji: "🎮", fen: 0, cat: "娱乐", wish: "输的洗碗，赢的点奶茶" },
    { id: "m_g_darts", name: "飞镖", emoji: "🎯", fen: 2500, cat: "娱乐", wish: "瞄得很准，第一眼就选中你" },
    { id: "m_g_musicfestival", name: "音乐节", emoji: "🎟️", fen: 19900, cat: "娱乐", wish: "草坪、日落和音乐，都带上你" },
    { id: "m_g_bowling", name: "保龄球", emoji: "🎳", fen: 3800, cat: "娱乐", wish: "打出全倒，要跟我击掌" },
    { id: "m_g_carousel", name: "旋转木马", emoji: "🎠", fen: 2000, cat: "娱乐", wish: "每转一圈，偷看你一眼" },
    { id: "m_g_theater", name: "话剧之夜", emoji: "🎭", fen: 12000, cat: "娱乐", wish: "灯暗之前，牵好我的手" },
    { id: "m_g_pingpong", name: "乒乓球", emoji: "🏓", fen: 2000, cat: "娱乐", wish: "输一局亲一口，你稳赢" },
    { id: "m_g_badminton", name: "羽毛球", emoji: "🏸", fen: 2500, cat: "娱乐", wish: "傍晚打一场，赢的选宵夜" },
    { id: "m_g_fishing", name: "钓鱼", emoji: "🎣", fen: 4000, cat: "娱乐", wish: "钓不钓得到不重要，坐一下午" },
    { id: "m_g_skating", name: "旱冰场", emoji: "🛼", fen: 3000, cat: "娱乐", wish: "摔了我扶着，想笑也行" },
    { id: "m_g_piano", name: "电子琴", emoji: "🎹", fen: 19900, cat: "娱乐", wish: "学会第一首曲子，弹给你听" },

    /* 节日 */
    { id: "m_g_mooncake", name: "月饼", emoji: "🥮", fen: 1200, cat: "节日", wish: "中秋那一口，提前补给你" },
    { id: "m_g_festzongzi", name: "粽子", emoji: "🫔", fen: 1200, cat: "节日", wish: "端午的咸蛋黄，挑最大的给你" },
    { id: "m_g_festtangyuan", name: "汤圆", emoji: "🍡", fen: 1314, cat: "节日", wish: "一人一半，团团圆圆" },
    { id: "m_g_festniangao", name: "年糕", emoji: "🍥", fen: 1600, cat: "节日", wish: "年年高一点点，我们一起" },
    { id: "m_g_festlaba", name: "腊八粥", emoji: "🥣", fen: 1000, cat: "节日", wish: "腊八这天，先把胃暖上" },
    { id: "m_g_festjiaozi", name: "手工饺子", emoji: "🥟", fen: 2200, cat: "节日", wish: "一起包的，歪的也算数" },
    { id: "m_g_festqingtuan", name: "青团", emoji: "🍃", fen: 900, cat: "节日", wish: "把春天包进去，甜的那种" },
    { id: "m_g_festgingerbread", name: "圣诞姜饼", emoji: "🍪", fen: 1800, cat: "节日", wish: "咬一口，冬天就甜了" },
    { id: "g_spring_couplet", name: "一副春联", emoji: "🧧", fen: 1800, cat: "节日", wish: "贴上门，新一年就开始了" },
    { id: "g_red_lantern", name: "一盏红灯笼", emoji: "🏮", fen: 2600, cat: "节日", wish: "挂在门口，替你照亮回家的路" },
    { id: "g_window_flower", name: "窗花", emoji: "❄️", fen: 660, cat: "节日", wish: "剪了一朵贴在窗上，年味就来了" },
    { id: "g_birthday_cake", name: "生日蛋糕", emoji: "🎂", fen: 5200, cat: "节日", wish: "蜡烛插好了，许个愿吧" },
    { id: "g_birthday_candle", name: "生日蜡烛", emoji: "🕯️", fen: 0, cat: "节日", wish: "关灯，许愿，然后吹灭" },
    { id: "g_newyear_candy", name: "新年糖果盒", emoji: "🍬", fen: 1990, cat: "节日", wish: "茶几上摆一盒，来年都甜甜的" },
  ];
  const BASE_BY_ID = {};
  CATALOG.forEach(function (g) { BASE_BY_ID[g.id] = g; });

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function vchatInstalled() {
    try { return !(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled('vchat')); } catch (e) { return true; }
  }
  function saveVchatDoc(doc) {
    try {
      if (window.Y && window.Y.store && typeof window.Y.store.saveRaw === 'function') return window.Y.store.saveRaw(VCHAT_KEY, doc) !== false;
      localStorage.setItem(VCHAT_KEY, JSON.stringify(doc));
      return true;
    } catch (e) { return false; }
  }
  /* 把真实礼物同步成 vchat 聊天里的礼物卡片（带礼物名 / 图标 / 价格，旧版只认 note） */
  function appendVchatGift(rec) {
    if (!rec || !vchatInstalled()) return false;
    const cid = String(rec.cid || '');
    if (!cid) return false;
    let doc = readJSON(VCHAT_KEY);
    if (!doc || typeof doc !== 'object') {
      doc = {
        v: 3, profile: { name: '我', handle: 'vchat_me', sign: '', status: '', statusId: '', cover: '', avatar: '' },
        chats: {}, unread: {}, posts: [], cards: {}, paySlips: [], payUnread: 0,
        settings: { enterSend: true, days3: true },
        look: { dark: 'auto', fontScale: 1, chatBg: '', chatBgBy: {} }, seededAt: Date.now()
      };
    }
    doc.v = Math.max(Number(doc.v) || 0, 3);
    if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
    if (!Array.isArray(doc.chats[cid])) doc.chats[cid] = [];
    const gift = {
      note: String(rec.note || rec.wish || '一份小礼物').slice(0, 120) || '一份小礼物',
      name: String(rec.name || '').slice(0, 20),
      emoji: String(rec.emoji || '🎁').slice(0, 8),
      fen: Math.max(0, Math.round(Number(rec.fen) || 0)),
      cat: String(rec.cat || '').slice(0, 8),
      wish: String(rec.wish || '').slice(0, 60),
      gid: String(rec.gid || '').slice(0, 40),
      recordId: String(rec.id || '').slice(0, 40),
      shop: 1
    };
    const imgRef = giftImgRef(rec.img);
    if (imgRef) gift.img = imgRef;
    const msg = {
      id: 'g_' + String(rec.id || uid('gfr')),
      from: 'me', kind: 'gift', text: '', img: '', at: Number(rec.at) || Date.now(), gift: gift
    };
    doc.chats[cid].push(msg);
    if (doc.chats[cid].length > 400) doc.chats[cid].splice(0, doc.chats[cid].length - 400);
    const ok = saveVchatDoc(doc);
    if (ok) {
      try { window.dispatchEvent(new CustomEvent('yanio:vchat-changed', { detail: { key: VCHAT_KEY, at: msg.at } })); } catch (e) {}
    }
    return ok;
  }
  function uid(p) { return (p || 'gf') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function round2(n) { const v = Number(n); return isFinite(v) ? Math.round(v * 100) / 100 : 0; }
  /* 手作礼物配图落到媒体库，聊天消息里只存 mref，避免把 dataURL 重复塞进 7 个聊天存储 */
  function giftImgRef(v) {
    const s = typeof v === 'string' ? v : '';
    if (!s) return '';
    if (s.indexOf('mref:') === 0) return s;
    if (!/^data:image\//i.test(s)) return '';
    try {
      const M = window.Y && Y.store && Y.store.media;
      if (M && typeof M.hold === 'function') {
        const ref = M.hold(s, 'gift');
        if (ref && ref.indexOf('mref:') === 0) return ref;
      }
    } catch (e) {}
    return s.length <= 400000 ? s : '';
  }
  const GIFT_BOXES = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
  function giftBoxOk(b) { return GIFT_BOXES.indexOf(String(b || '')) >= 0; }

  function normalize(raw) {
    const out = { v: 1, wallet: { me: DEFAULT_WALLET }, myGoods: [], records: [], recentCats: [] };
    if (!raw || typeof raw !== 'object') return out;
    if (raw.wallet && typeof raw.wallet === 'object' && raw.wallet.me != null && isFinite(Number(raw.wallet.me))) {
      out.wallet.me = Math.max(0, Math.round(Number(raw.wallet.me)));
    }
    if (Array.isArray(raw.myGoods)) {
      raw.myGoods.slice(0, CUSTOM_MAX).forEach(function (g) {
        if (!g || typeof g !== 'object' || !g.name) return;
        const cat = CATS.indexOf(String(g.cat)) >= 0 ? String(g.cat) : '手写';
        const img = typeof g.img === 'string' && /^data:image\//i.test(g.img) && g.img.length < 320000 ? g.img : '';
        out.myGoods.push({
          id: typeof g.id === 'string' && /^my_[A-Za-z0-9_-]+$/.test(g.id) ? g.id : uid('my_'),
          name: String(g.name).slice(0, 18),
          emoji: String(g.emoji || '🎁').slice(0, 8),
          fen: Math.max(0, Math.round(Number(g.fen) || 0)),
          cat: cat,
          wish: String(g.wish || '').slice(0, 60),
          img: img,
          at: Number(g.at) || Date.now()
        });
      });
    }
    if (Array.isArray(raw.records)) {
      raw.records.slice(0, 240).forEach(function (r) {
        if (!r || typeof r !== 'object' || !r.name) return;
        out.records.push({
          id: String(r.id || uid('gfr')),
          cid: String(r.cid || 'ta'),
          from: r.from === 'me' ? 'me' : 'ta',
          gid: String(r.gid || ''),
          name: String(r.name).slice(0, 20),
          emoji: String(r.emoji || '🎁').slice(0, 8),
          img: typeof r.img === 'string' && /^data:image\//i.test(r.img) ? r.img : '',
          fen: r.fen == null ? 0 : Math.max(0, Math.round(Number(r.fen) || 0)),
          cat: String(r.cat || '手写').slice(0, 8),
          wish: String(r.wish || '').slice(0, 60),
          note: String(r.note || '').slice(0, 120),
          at: Number(r.at) || Date.now(),
          openDue: Number(r.openDue) || 0,
          status: r.status === 'opened' ? 'opened' : 'pending',
          reply: String(r.reply || '').slice(0, 60),
          source: r.source === 'vchat' ? 'vchat' : 'gift',
          box: giftBoxOk(r.box) ? String(r.box) : ''
        });
      });
      out.records.sort(function (a, b) { return b.at - a.at; });
    }
    if (Array.isArray(raw.recentCats)) {
      out.recentCats = raw.recentCats.filter(function (c) { return CATS.indexOf(c) >= 0; }).slice(0, 5);
    }
    return out;
  }
  let DB = normalize(readJSON(KEY));
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(DB));
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: KEY } })); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  function money(fen) {
    const v = Math.max(0, Number(fen) || 0) / 100;
    return '¥' + v.toFixed(2);
  }
  function priceText(fen) { return fen ? money(fen) : '免费'; }
  function parseYuan(v, maxYuan) {
    const s = String(v == null ? '' : v).trim().replace(/[¥￥,\s]/g, '');
    if (!s) return 0;
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return NaN;
    const n = Number(s);
    if (!isFinite(n) || n < 0 || n > maxYuan) return NaN;
    return Math.round(n * 100);
  }

  function contactsApi() {
    try { return window.Y && window.Y.contacts ? window.Y.contacts : null; } catch (e) { return null; }
  }
  function contactsList() {
    const C = contactsApi();
    try {
      const list = C && typeof C.list === 'function' ? (C.list() || []) : [];
      if (list.length) return list;
    } catch (e) {}
    return [];
  }
  function activeCid() {
    const C = contactsApi();
    try { if (C && typeof C.activeId === 'function') return String(C.activeId() || ''); } catch (e) {}
    return '';
  }
  function contactName(id) {
    const C = contactsApi();
    try { if (C && typeof C.name === 'function') { const n = C.name(id, 'vchat'); if (n) return String(n); } } catch (e) {}
    const hit = contactsList().filter(function (c) { return String(c.id) === String(id); })[0];
    return hit && hit.name ? String(hit.name) : '联系人';
  }
  function contactAvatarSrc(id) {
    try { if (window.Y && Y.contacts && typeof Y.contacts.avatarSrc === 'function') return Y.contacts.avatarSrc(id) || ''; } catch (e) {}
    return '';
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(ts) {
    const d = new Date(Number(ts) || 0);
    if (!ts || isNaN(d.getTime())) return '';
    const now = new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return '今天 ' + hm;
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function toast(msg) { try { if (typeof H.toast === 'function') H.toast(msg); } catch (e) {} }
  function ask(title, text, ok) {
    if (typeof H.confirm === 'function') return H.confirm(title, text, ok || '确定');
    return Promise.resolve(window.confirm(title + '\n\n' + text));
  }

  function customGift(g) {
    return { id: 'my:' + g.id, custom: true, name: g.name, emoji: g.emoji, fen: g.fen, cat: g.cat, wish: g.wish, img: g.img || '' };
  }
  function allGifts() {
    const out = CATALOG.slice();
    DB.myGoods.forEach(function (g) { out.unshift(customGift(g)); });
    return out;
  }
  function giftById(id) {
    id = String(id || '');
    if (id.indexOf('my:') === 0) {
      const rawId = id.slice(3);
      const hit = DB.myGoods.filter(function (g) { return g.id === rawId; })[0];
      return hit ? customGift(hit) : null;
    }
    return BASE_BY_ID[id] || null;
  }
  function artHtml(g, cls) {
    const img = g && g.img && /^data:image\//i.test(g.img);
    return '<span class="' + (cls || 'gfs-art') + '">' + (img ? '<img alt="" src="' + esc(g.img) + '" loading="lazy" decoding="async">' : esc((g && g.emoji) || '🎁')) + '</span>';
  }

  /* ---------------- 清理 / 待送达 ---------------- */
  function giftReplyAllowed(box, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
      if (P && typeof P.can === 'function') return !!P.can('reply', box, cid);
    } catch (e) {}
    return true;
  }
  /* 开礼后把随机感谢作为对方消息投到当初送礼的那个聊天框（7 框统一） */
  function deliverGiftReply(d) {
    if (!d || !d.cid || !giftBoxOk(d.box)) return false;
    if (!giftReplyAllowed(d.box, d.cid)) return true;
    if (!H || !H.chatBox || typeof H.chatBox.deliver !== 'function') {
      if (!d._tries) d._tries = 0;
      if (d._tries++ < 6) {
        setTimeout(function () { try { deliverGiftReply(d); } catch (e) {} }, 700);
      }
      return false;
    }
    try {
      return !!H.chatBox.deliver(d.box, d.cid, { text: d.text, at: Date.now() }, { from: 'ta' });
    } catch (e) { return false; }
  }
  function reconcile() {
    const now = Date.now();
    let count = 0;
    const deliveries = [];
    DB.records.forEach(function (r) {
      if (r.from !== 'me' || r.status !== 'pending') return;
      if (!r.openDue || r.openDue > now) return;
      r.status = 'opened';
      r.reply = REPLIES[Math.floor(Math.random() * REPLIES.length)];
      count++;
      if (giftBoxOk(r.box) && r.cid && r.reply) {
        deliveries.push({ box: String(r.box), cid: String(r.cid), text: r.reply });
      }
    });
    if (count) {
      save();
      deliveries.forEach(function (d) { setTimeout(function () { try { deliverGiftReply(d); } catch (e) {} }, 30); });
    }
    return count;
  }

  /* ---------------- 后台送达：不打开商城也按时签收并回一句 ----------------
     原来 reconcile 只在商城面板的 1.2s interval / 打开绘制时跑，不点开商城礼物会一直停在「正在送出…」。
     这里按 openDue 挂常驻定时器，页面隐藏冻结后回前台 / 切回页面立即补算。 */
  let giftBgTimer = 0;
  function giftAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('gift')); } catch (e) { return false; } }
  function giftUiVisible() {
    return !!(H.current === 'gift' && H.panel && !H.panel.hidden && !document.hidden && rootEl && rootEl.isConnected);
  }
  function giftNextDue() {
    let due = 0;
    try {
      const doc = normalize(readJSON(KEY));
      (doc.records || []).forEach(function (r) {
        if (!r || r.from !== 'me' || r.status !== 'pending' || !r.openDue) return;
        if (!due || r.openDue < due) due = r.openDue;
      });
    } catch (e) { due = 0; }
    return due;
  }
  function scheduleGiftBg(soon) {
    if (giftBgTimer) { clearTimeout(giftBgTimer); giftBgTimer = 0; }
    if (giftAppOff() || giftUiVisible()) return;
    const due = giftNextDue();
    if (!due) return;
    const now = Date.now();
    let wait = Math.max(200, due - now);
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 100);
    giftBgTimer = setTimeout(function () {
      giftBgTimer = 0;
      giftBgRun();
    }, wait);
  }
  function giftBgRun() {
    if (!H) return;
    if (giftAppOff() || giftUiVisible()) { scheduleGiftBg(); return; }
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('gift', giftBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleGiftBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    giftBgRunLocked();
  }
  function giftBgRunLocked() {
    DB = normalize(readJSON(KEY));
    const justOpened = reconcile();
    if (justOpened) {
      save();
      try {
        window.dispatchEvent(new CustomEvent('yanio:gift-delivered', { detail: { count: justOpened, at: Date.now() } }));
      } catch (e) {}
      try { if (typeof H.page2Refresh === 'function') H.page2Refresh(); } catch (e) {}
    }
    scheduleGiftBg();
  }

  /* ---------------- UI 状态 ---------------- */
  let rootEl = null;
  let state = {
    tab: 'shop', lastTab: 'shop', q: '', cat: '全部', limit: PAGE_SIZE, cid: '', fromBox: '', box: 'chat',
    giftId: '', note: '', recordFilter: 'all',
    draft: { name: '', emoji: '🎁', cat: CATS[0], price: '', wish: '' },
    formImg: ''
  };
  const DEFAULT_DRAFT = function () { return { name: '', emoji: '🎁', cat: CATS[0], price: '', wish: '' }; };

  function filteredGifts() {
    const q = String(state.q || '').trim().toLowerCase();
    return allGifts().filter(function (g) {
      if (state.cat !== '全部' && g.cat !== state.cat) return false;
      if (!q) return true;
      return (g.name + ' ' + g.cat + ' ' + g.wish).toLowerCase().indexOf(q) >= 0;
    });
  }
  function statusText() {
    const list = filteredGifts();
    const q = String(state.q || '').trim();
    const cat = state.cat === '全部' ? '全部礼物' : ((CAT_ICON[state.cat] || '') + ' ' + state.cat);
    return (q ? '「' + q + '」 · ' : '') + cat + ' · ' + list.length + ' 件';
  }
  function gridHtml() {
    const list = filteredGifts();
    if (!list.length) return '<div class="gfs-empty"><span class="gfs-empty-ic" aria-hidden="true">🔍</span><b>没有找到合适的礼物</b><span>换个关键词，或点上方分类切换看看。</span></div>';
    const lim = Math.max(PAGE_SIZE, state.limit || PAGE_SIZE);
    const shown = list.slice(0, lim);
    const rest = list.length - shown.length;
    return '<div class="gfs-grid">' + shown.map(function (g) {
      const wish = String(g.wish || '').trim();
      return '<button type="button" class="gfs-card' + (g.custom ? ' is-custom' : '') + '"' + toneAttr(g.cat) + ' data-gf-open="' + esc(g.id) + '" aria-label="' + esc(g.name + ' ' + priceText(g.fen)) + '">' +
        '<span class="gfs-cover">' +
          '<i class="gfs-tag' + (g.custom ? ' is-mine' : '') + '">' + esc(g.custom ? '我的手作' : g.cat) + '</i>' +
          artHtml(g, 'gfs-art') +
        '</span>' +
        '<span class="gfs-card-body">' +
          '<b class="gfs-name">' + esc(g.name) + '</b>' +
          (wish ? '<span class="gfs-wish">' + esc(wish) + '</span>' : '') +
          '<span class="gfs-card-foot"><em class="gfs-price' + (g.fen ? '' : ' free') + '">' + esc(priceText(g.fen)) + '</em><span class="gfs-go" aria-hidden="true">送 ›</span></span>' +
        '</span>' +
      '</button>';
    }).join('') + '</div>' +
      (rest > 0
        ? '<button type="button" class="gfs-more" data-gf-more><b>再看 ' + Math.min(PAGE_SIZE, rest) + ' 件</b><em>还有 ' + rest + ' 件</em></button>'
        : '');
  }
  function paintGrid() {
    if (!rootEl) return;
    const box = rootEl.querySelector('#gfs-grid');
    if (box) box.innerHTML = gridHtml();
    const cnt = rootEl.querySelector('#gfs-count');
    if (cnt) cnt.textContent = statusText();
  }

  function shopHtml() {
    const catLabel = state.cat === '全部' ? '全部分类' : ((CAT_ICON[state.cat] || '🎁') + ' ' + state.cat);
    return '<div class="gfs-shopbar">' +
        '<div class="gfs-tools">' +
          '<label class="gfs-searchbox">' +
            '<svg class="gfs-search-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/><path d="M15.8 15.8 20 20"/></svg>' +
            '<input class="gfs-search" id="gfs-q" type="search" maxlength="24" placeholder="搜礼物、分类或想说的话" autocomplete="off" aria-label="搜索礼物" value="' + esc(state.q) + '">' +
          '</label>' +
          '<button type="button" class="gfs-catbtn' + (state.cat !== '全部' ? ' on' : '') + '" data-gf-catopen aria-label="按分类筛选"><span>' + esc(catLabel) + '</span><i>▾</i></button>' +
        '</div>' +
        '<div class="gfs-status"><span id="gfs-count">' + esc(statusText()) + '</span>' +
          (state.cat !== '全部' ? '<button type="button" class="gfs-clear" data-gf-clear-cat>清除分类</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="gfs-grid-wrap" id="gfs-grid">' + gridHtml() + '</div>';
  }

  function customHtml() {
    const rows = DB.myGoods.length ? DB.myGoods.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (g) {
      const gf = customGift(g);
      return '<div class="gfs-mine"' + toneAttr(g.cat) + '>' +
        '<button type="button" class="gfs-mine-main" data-gf-open="' + esc(gf.id) + '">' +
          artHtml(gf, 'gfs-art sm') +
          '<span class="gfs-mine-txt"><b>' + esc(g.name) + '</b><em>' + esc((CAT_ICON[g.cat] || '') + ' ' + g.cat + ' · ' + priceText(g.fen)) + '</em><span>' + esc(g.wish || '没有写想说的话') + '</span></span>' +
        '</button>' +
        '<button type="button" class="gfs-del" data-gf-del="' + esc(g.id) + '" aria-label="下架' + esc(g.name) + '">下架</button>' +
      '</div>';
    }).join('') : '<div class="gfs-empty"><span class="gfs-empty-ic" aria-hidden="true">🎨</span><b>还没有上架手作</b><span>可以把自己做的小东西、随手画或一句话，上架到商城里送给联系人。</span></div>';
    return '<button type="button" class="gfs-add" data-gf="add-custom"><span>＋</span>上架一件手作<em>最多 ' + CUSTOM_MAX + ' 件</em></button>' +
      '<div class="gfs-mine-list">' + rows + '</div>';
  }
  function formHtml() {
    const d = state.draft;
    return '<div class="gfs-form">' +
      '<div class="gfs-form-head"><button type="button" class="gfs-link" data-gf="cancel-custom">‹ 返回我的手作</button><b>上架一件手作</b></div>' +
      '<label class="gfs-field"><span>名称</span><input id="gfs-f-name" type="text" maxlength="18" placeholder="例如：手折的小纸船" value="' + esc(d.name) + '" autocomplete="off"></label>' +
      '<div class="gfs-form-row">' +
        '<label class="gfs-field gfs-field-half"><span>表情</span><input id="gfs-f-emoji" type="text" maxlength="8" placeholder="🎁" value="' + esc(d.emoji || '🎁') + '" autocomplete="off"></label>' +
        '<label class="gfs-field gfs-field-half"><span>分类</span><select id="gfs-f-cat">' + CATS.map(function (c) { return '<option value="' + esc(c) + '"' + (d.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
        '<label class="gfs-field gfs-field-half"><span>价格（元，0 为免费）</span><input id="gfs-f-price" type="text" inputmode="decimal" maxlength="8" placeholder="0" value="' + esc(d.price) + '" autocomplete="off"></label>' +
      '</div>' +
      '<label class="gfs-field"><span>想说的话</span><textarea id="gfs-f-wish" rows="2" maxlength="60" placeholder="送给 TA 的一句留言，送出时可以再改">' + esc(d.wish) + '</textarea></label>' +
      '<div class="gfs-field"><span>配图（选填）</span><div class="gfs-upload"><div class="gfs-prev" id="gfs-f-prev">' + (state.formImg ? '<img alt="" src="' + esc(state.formImg) + '">' : '<em>还没有配图</em>') + '</div>' +
        '<label class="gfs-file-btn">选择图片<input id="gfs-f-img" type="file" accept="image/*"></label>' + (state.formImg ? '<button type="button" class="gfs-link" data-gf="clear-img">去掉图片</button>' : '') + '</div></div>' +
      '<p class="gfs-hint">配图会压缩后只保存在本机；手作和礼物记录都只存在这台设备里。</p>' +
      '<button type="button" class="gfs-primary" data-gf="save-custom">上架到商城</button>' +
    '</div>';
  }

  function detailHtml(g) {
    const contacts = contactsList();
    if (!state.cid || !contacts.some(function (c) { return String(c.id) === String(state.cid); })) {
      const ac = activeCid();
      state.cid = (contacts.some(function (c) { return String(c.id) === ac; }) ? ac : (contacts[0] && contacts[0].id)) || '';
    }
    const noteVal = state.note || '';
    const wish = String(g.wish || '').trim();
    return '<button type="button" class="gfs-back-text" data-gf="back"><i>‹</i> 返回商城</button>' +
      '<div class="gfs-detail"' + toneAttr(g.cat) + '>' +
        '<div class="gfs-detail-hero">' +
          '<div class="gfs-detail-art">' + artHtml(g, 'gfs-art big') + '</div>' +
          '<div class="gfs-detail-info">' +
            '<span class="gfs-detail-cat">' + esc((CAT_ICON[g.cat] || '') + ' ' + g.cat) + (g.custom ? ' · 我的手作' : '') + '</span>' +
            '<b class="gfs-detail-name">' + esc(g.name) + '</b>' +
            '<em class="gfs-detail-price">' + esc(priceText(g.fen)) + '</em>' +
          '</div>' +
        '</div>' +
        (wish ? '<p class="gfs-detail-wish"><i>“</i>' + esc(wish) + '<i>”</i></p>' : '') +
        (contacts.length
          ? '<div class="gfs-sec"><span class="gfs-sec-k">送给谁</span><div class="gfs-picks">' + contacts.map(function (c) {
              const av = contactAvatarSrc(c.id);
              const nm = c.name || '联系人';
              return '<button type="button" class="gfs-chip' + (String(c.id) === String(state.cid) ? ' on' : '') + '" data-gf-cid="' + esc(c.id) + '">' +
                '<span class="gfs-chip-ava' + (av ? ' has-img' : '') + '"' + (av ? ' style="background-image:url(\'' + esc(av).replace(/'/g, '%27') + '\')"' : '') + '>' + (av ? '' : esc(nm.slice(0, 1))) + '</span>' +
                '<span class="gfs-chip-nm">' + esc(nm) + '</span>' +
              '</button>';
            }).join('') + '</div></div>'
          : '<p class="gfs-hint">桌面通讯录里还没有联系人，先去添加一位再来送礼物吧。</p>') +
        '<div class="gfs-sec"><span class="gfs-sec-k">发到哪个聊天框</span><div class="gfs-picks gfs-boxpicks">' +
          BOX_KEYS.map(function (b) {
            const on = normalizeBox(state.box) === b;
            return '<button type="button" class="gfs-chip gfs-boxchip' + (on ? ' on' : '') + '" data-gf-box="' + b + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(BOX_LABEL[b]) + '</button>';
          }).join('') +
        '</div></div>' +
        '<label class="gfs-field"><span>写给 TA 的话</span><textarea id="gfs-note" rows="3" maxlength="120" placeholder="写一句想对 TA 说的话">' + esc(noteVal) + '</textarea></label>' +
        '<div class="gfs-paybar">' +
          '<span class="gfs-pay-item"><em>我的余额</em><b>' + esc(money(DB.wallet.me)) + '</b></span>' +
          '<span class="gfs-pay-item right"><em>' + (g.fen ? '送出后剩余' : '这份礼物') + '</em><b>' + (g.fen ? esc(money(Math.max(0, DB.wallet.me - g.fen))) : '免费') + '</b></span>' +
        '</div>' +
        '<button type="button" class="gfs-primary" data-gf="send"' + (!contacts.length ? ' disabled' : '') + '>送出礼物</button>' +
        '<p class="gfs-hint center" id="gfs-send-hint">送出后会发到「' + esc(BOX_LABEL[normalizeBox(state.box)]) + '」并记入礼物册；TA 会在片刻后收下并回一句，金额仅作本机模拟，不会产生真实扣款。</p>' +
      '</div>';
  }

  function vchatGifts() {
    const v = readJSON(VCHAT_KEY);
    const out = [];
    if (!v || !v.chats || typeof v.chats !== 'object') return out;
    Object.keys(v.chats).forEach(function (cid) {
      const arr = v.chats[cid];
      if (!Array.isArray(arr)) return;
      arr.forEach(function (m) {
        if (!m || m.recalled || m.kind !== 'gift' || !m.gift) return;
        if (m.gift.shop || m.gift.recordId) return;
        out.push({
          id: 'vc|' + cid + '|' + String(m.id || ''),
          cid: cid,
          from: m.from === 'me' ? 'me' : 'ta',
          name: 'vchat 礼物',
          emoji: '🎁',
          img: '',
          fen: null,
          cat: 'vchat',
          wish: '',
          note: String(m.gift.note || '一份小礼物').slice(0, 60),
          at: Number(m.at) || 0,
          status: 'done',
          reply: '',
          source: 'vchat'
        });
      });
    });
    return out;
  }
  function allRecords() {
    const own = DB.records.map(function (r) {
      return Object.assign({}, r, { source: r.source === 'vchat' ? 'vchat' : '商城' });
    });
    const vc = vchatGifts();
    return own.concat(vc).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function recordCardHtml(r) {
    const mine = r.from === 'me';
    const nm = contactName(r.cid);
    const who = mine ? ('我 → ' + nm) : (nm + ' → 我');
    let status = '';
    if (r.source === 'vchat') status = mine ? '已送出' : '已收到';
    else if (mine) status = r.status === 'opened' ? '已送达' : '正在送出…';
    else status = '已收到';
    const art = r.img && /^data:image\//i.test(r.img) ? '<img alt="" src="' + esc(r.img) + '">' : esc(r.emoji || '🎁');
    return '<div class="gfs-rec' + (mine ? '' : ' in') + '"' + toneAttr(r.cat) + '>' +
      '<span class="gfs-rec-art">' + art + '</span>' +
      '<span class="gfs-rec-main">' +
        '<b><span class="gfs-rec-who">' + esc(who) + '</span><i>' + esc(r.source) + '</i></b>' +
        '<em>' + esc(r.name + (r.note ? ' · ' + r.note : '')) + '</em>' +
        '<span class="gfs-rec-meta">' + esc(fmtTime(r.at)) + (r.fen != null ? ' · ' + esc(priceText(r.fen)) : '') + '</span>' +
        (r.reply ? '<p class="gfs-rec-reply"><b>' + esc(nm) + '</b>' + esc(r.reply) + '</p>' : '') +
      '</span>' +
      '<span class="gfs-rec-state ' + (mine ? 'out' : 'in') + '">' + status + '</span>' +
    '</div>';
  }
  function recordsHtml() {
    reconcile();
    let list = allRecords();
    const f = state.recordFilter;
    if (f === 'out') list = list.filter(function (r) { return r.from === 'me'; });
    else if (f === 'in') list = list.filter(function (r) { return r.from !== 'me'; });
    else if (f === 'vchat') list = list.filter(function (r) { return r.source === 'vchat'; });
    const filters = [['all', '全部'], ['out', '我送的'], ['in', '收到的'], ['vchat', 'vchat']];
    return '<div class="gfs-filters" role="group" aria-label="礼物记录筛选">' +
      filters.map(function (x) {
        return '<button type="button" class="gfs-filter' + (f === x[0] ? ' on' : '') + '" data-gf-filter="' + x[0] + '" aria-pressed="' + (f === x[0] ? 'true' : 'false') + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      (list.length
        ? '<div class="gfs-rec-list">' + list.slice(0, 120).map(recordCardHtml).join('') + '</div>'
        : '<div class="gfs-empty"><b>礼物册还是空的</b><span>去商城挑一件礼物送给联系人，送出的与收到的都会留在这里。</span></div>');
  }

  const BOX_LABEL = { chat: '聊天', sms: '短信', dm: '动态私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
  const BOX_KEYS = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
  function normalizeBox(box) {
    const b = String(box || '');
    return BOX_KEYS.indexOf(b) >= 0 ? b : 'chat';
  }
  function giftMsgText(g, note) {
    const plain = String(note || '').trim();
    return '🎁 送你一份礼物：' + g.name + (plain && plain !== g.wish ? ' · ' + plain : '');
  }
  function deliverViaChatBox(box, cid, payload) {
    if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
    try { return !!H.chatBox.deliver(box, cid, payload, { from: 'me' }); } catch (e) { return false; }
  }
  function deliverGift(box, cid, rec, g, note) {
    box = normalizeBox(box);
    if (box === 'vchat') return appendVchatGift(rec);
    const gf = {
      gid: g.id, name: g.name, emoji: g.emoji || '🎁', fen: g.fen || 0,
      cat: g.cat || '', wish: g.wish || '', note: String(note || '').trim() || g.wish || '一份小礼物',
      recordId: rec.id
    };
    const imgRef = giftImgRef(rec.img);
    if (imgRef) gf.img = imgRef;
    /* 7 个聊天框统一发结构化礼物消息，由各聊天页渲染礼物卡片 */
    return deliverViaChatBox(box, cid, {
      kind: 'gift', text: '[礼物] ' + g.name, at: rec.at, gift: gf
    });
  }
  function returnToBox(box, cid) {
    const b = normalizeBox(box);
    const id = String(cid || activeCid());
    const Q = window.YanioChatQuick;
    if (Q && typeof Q.overlayActive === 'function' && Q.overlayActive()) {
      if (typeof Q.close === 'function') Q.close();
      if (b === 'chat') {
        try {
          if (window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== id) Y.contacts.switchTo(id);
        } catch (e) {}
        try { if (H.current !== 'chat' && typeof H.openApp === 'function') H.openApp('chat'); } catch (e) {}
        return;
      }
      if (H.current === b) return;
    } else if (b === 'chat') {
      try {
        if (window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== id) Y.contacts.switchTo(id);
      } catch (e) {}
      try { if (typeof H.closePanel === 'function') H.closePanel(); } catch (e) {}
      try { if (typeof H.openApp === 'function') H.openApp('chat'); } catch (e) {}
      return;
    }
    if (b === 'sms') {
      try { if (window.Y && Y.contacts && Y.contacts.setContextId) Y.contacts.setContextId('sms', id); } catch (e) {}
    } else if (b === 'dm') {
      try { if (typeof H.openMomentsDm === 'function') H.openMomentsDm('dm-' + id); } catch (e) {}
    }
    H._hubAccountTarget = { app: b, cid: id, at: Date.now() };
    if (typeof H.openApp === 'function') H.openApp(b);
  }
  function topHtml() {
    const backVc = state.fromBox
      ? '<button type="button" class="gfs-back-vc" data-gf="back-vchat">‹ 返回 ' + esc(BOX_LABEL[state.fromBox] || '聊天') + ' · 正在送给 ' + esc(contactName(state.cid)) + '</button>'
      : '';
    let sent = 0, got = 0;
    DB.records.forEach(function (r) { if (r && r.from === 'me') sent++; else if (r) got++; });
    const sub = (sent || got)
      ? ('已送出 ' + sent + ' 件' + (got ? ' · 收到 ' + got + ' 件' : ''))
      : '挑一份小礼物，送给在意的人';
    return backVc + '<div class="gfs-hero">' +
        '<span class="gfs-hero-deco" aria-hidden="true">🎁</span>' +
        '<div class="gfs-hero-main">' +
          '<span class="gfs-hero-k">我的礼金</span>' +
          '<b class="gfs-hero-amt">' + esc(money(DB.wallet.me)) + '</b>' +
          '<span class="gfs-hero-sub">' + esc(sub) + '</span>' +
        '</div>' +
        '<button type="button" class="gfs-hero-btn" data-gf="topup" aria-label="余额 ' + esc(money(DB.wallet.me)) + '，点击充值">' +
          '<span>充值</span><i>＋</i>' +
        '</button>' +
      '</div>';
  }
  function tabsHtml() {
    const tab = state.tab === 'detail' ? state.lastTab : (state.tab === 'form' ? 'custom' : state.tab);
    const list = [['shop', '商城', 0], ['custom', '我的手作', DB.myGoods.length], ['records', '礼物册', DB.records.length]];
    return '<div class="gfs-tabs" role="group" aria-label="商城页面">' + list.map(function (t) {
      return '<button type="button" class="gfs-tab' + (tab === t[0] ? ' on' : '') + '" data-gf-tab="' + t[0] + '" aria-pressed="' + (tab === t[0] ? 'true' : 'false') + '">' + t[1] +
        (t[2] ? '<em class="gfs-tab-n">' + (t[2] > 99 ? '99+' : t[2]) + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function paint() {
    if (!rootEl) return;
    reconcile();
    let body = '';
    if (state.tab === 'detail') {
      const g = giftById(state.giftId);
      if (!g) { state.tab = state.lastTab || 'shop'; paint(); return; }
      rootEl.innerHTML = '<div class="gfs-app">' + detailHtml(g) + '</div>';
      return;
    }
    if (state.tab === 'form') body = formHtml();
    else if (state.tab === 'custom') body = customHtml();
    else if (state.tab === 'records') body = recordsHtml();
    else body = shopHtml();
    rootEl.innerHTML = '<div class="gfs-app">' + topHtml() + tabsHtml() + '<div class="gfs-body">' + body + '</div></div>';
  }

  /* ---------------- 分类弹层 ---------------- */
  let catHost = null;
  function closeCatSheet() {
    if (!catHost) return;
    const h = catHost;
    catHost = null;
    document.removeEventListener('keydown', onCatKey, true);
    if (h.parentNode) h.parentNode.removeChild(h);
  }
  function onCatKey(e) { if (e.key === 'Escape') { e.stopPropagation(); closeCatSheet(); } }
  function openCatSheet() {
    closeCatSheet();
    const gifts = allGifts();
    const counts = {};
    gifts.forEach(function (g) { counts[g.cat] = (counts[g.cat] || 0) + 1; });
    const host = document.createElement('div');
    host.className = 'gfs-mask gfs-catmask';
    host.innerHTML = '<div class="gfs-sheet gfs-catsheet" role="dialog" aria-modal="true" aria-label="按分类逛">' +
      '<div class="gfs-sheet-head"><b>按分类逛</b><button type="button" class="gfs-sheet-x" data-gf-cclose aria-label="关闭">×</button></div>' +
      '<p class="gfs-sheet-note">共 ' + CATS.length + ' 个分类 · ' + gifts.length + ' 件礼物，选一个分类慢慢逛。</p>' +
      (DB.recentCats.length
        ? '<div class="gfs-recent"><span>最近逛过</span>' + DB.recentCats.map(function (c) {
            return '<button type="button" class="gfs-rchip" data-gf-cpick="' + esc(c) + '">' + esc((CAT_ICON[c] || '') + ' ' + c) + '</button>';
          }).join('') + '</div>'
        : '') +
      '<div class="gfs-catgrid">' +
        '<button type="button" class="gfs-cattile all' + (state.cat === '全部' ? ' on' : '') + '" data-gf-cpick="全部" aria-pressed="' + (state.cat === '全部' ? 'true' : 'false') + '"><span class="gfs-cattile-ic">🎁</span><b>全部</b><em>' + gifts.length + ' 件</em></button>' +
        CATS.map(function (c) {
          const n = counts[c] || 0;
          return '<button type="button" class="gfs-cattile' + (state.cat === c ? ' on' : '') + '"' + toneAttr(c) + ' data-gf-cpick="' + esc(c) + '" aria-pressed="' + (state.cat === c ? 'true' : 'false') + '"><span class="gfs-cattile-ic">' + esc(CAT_ICON[c] || '🎁') + '</span><b>' + esc(c) + '</b><em>' + n + ' 件</em></button>';
        }).join('') +
      '</div>' +
    '</div>';
    document.body.appendChild(host);
    catHost = host;
    document.addEventListener('keydown', onCatKey, true);
    host.addEventListener('click', function (e) {
      if (e.target === host || (e.target.closest && e.target.closest('[data-gf-cclose]'))) { closeCatSheet(); return; }
      const b = e.target.closest ? e.target.closest('[data-gf-cpick]') : null;
      if (!b) return;
      const c = b.getAttribute('data-gf-cpick');
      if (c !== '全部' && CATS.indexOf(c) < 0) return;
      state.cat = c;
      state.limit = PAGE_SIZE;
      if (c !== '全部') {
        DB.recentCats = [c].concat(DB.recentCats.filter(function (x) { return x !== c; })).slice(0, 5);
        save();
      }
      closeCatSheet();
      if (state.tab !== 'shop') { state.tab = 'shop'; state.lastTab = 'shop'; }
      if (H.current === 'gift' && rootEl && rootEl.isConnected) {
        paint();
        try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      }
    });
  }

  /* ---------------- 余额充值弹层 ---------------- */
  let topupHost = null;
  function closeTopup() {
    if (!topupHost) return;
    const h = topupHost;
    topupHost = null;
    document.removeEventListener('keydown', onTopupKey, true);
    if (h.parentNode) h.parentNode.removeChild(h);
  }
  function onTopupKey(e) { if (e.key === 'Escape') { e.stopPropagation(); closeTopup(); } }
  function openTopup() {
    closeTopup();
    const host = document.createElement('div');
    host.className = 'gfs-mask';
    host.innerHTML = '<div class="gfs-sheet" role="dialog" aria-modal="true" aria-label="余额充值">' +
      '<div class="gfs-sheet-head"><b>余额充值</b><button type="button" class="gfs-sheet-x" data-gf-tclose aria-label="关闭">×</button></div>' +
      '<p class="gfs-sheet-note">仅作本机模拟充值，不会产生真实扣款；当前余额 <b>' + esc(money(DB.wallet.me)) + '</b>。</p>' +
      '<label class="gfs-amt-row"><span>¥</span><input id="gfs-topup-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-label="充值金额"></label>' +
      '<div class="gfs-quick">' + [52, 66, 131.4, 520].map(function (v) { return '<button type="button" class="gfs-quick-btn" data-gf-topup="' + v + '">' + v + '</button>'; }).join('') + '</div>' +
      '<p class="gfs-sheet-err" id="gfs-topup-err" hidden></p>' +
      '<button type="button" class="gfs-primary" data-gf-topup-ok>确认充值</button>' +
    '</div>';
    document.body.appendChild(host);
    topupHost = host;
    document.addEventListener('keydown', onTopupKey, true);
    const input = host.querySelector('#gfs-topup-amt');
    const err = host.querySelector('#gfs-topup-err');
    function submit() {
      const fen = parseYuan(input ? input.value : '', 999999);
      if (!(fen > 0)) {
        if (err) { err.textContent = '请输入 0.01～9999.99 之间的金额'; err.hidden = false; }
        if (input) { try { input.focus(); } catch (e) {} }
        return;
      }
      DB.wallet.me = Math.max(0, Math.round(DB.wallet.me + fen));
      save();
      closeTopup();
      toast('已充入 ' + money(fen));
      if (H.current === 'gift' && rootEl && rootEl.isConnected) paint();
    }
    host.addEventListener('click', function (e) {
      if (e.target === host || (e.target.closest && e.target.closest('[data-gf-tclose]'))) { closeTopup(); return; }
      const q = e.target.closest ? e.target.closest('[data-gf-topup]') : null;
      if (q) { if (input) input.value = q.getAttribute('data-gf-topup'); if (err) err.hidden = true; return; }
      if (e.target.closest && e.target.closest('[data-gf-topup-ok]')) { e.preventDefault(); submit(); }
    });
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    setTimeout(function () { if (input) { try { input.focus(); } catch (e) {} } }, 40);
  }

  /* ---------------- 图片压缩 ---------------- */
  function readImage(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      if (!/^image\//i.test(file.type || '')) return resolve('');
      const rd = new FileReader();
      rd.onerror = function () { resolve(''); };
      rd.onload = function () {
        const src = String(rd.result || '');
        if (!src) return resolve('');
        const img = new Image();
        img.onerror = function () { resolve(''); };
        img.onload = function () {
          try {
            const max = 360;
            const scale = Math.min(1, max / Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1));
            const w = Math.max(1, Math.round((img.naturalWidth || img.width || 1) * scale));
            const h = Math.max(1, Math.round((img.naturalHeight || img.height || 1) * scale));
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let url = c.toDataURL('image/jpeg', 0.82);
            if (url.length > 200000) url = c.toDataURL('image/jpeg', 0.62);
            resolve(url.length < 300000 ? url : '');
          } catch (e) { resolve(''); }
        };
        img.src = src;
      };
      try { rd.readAsDataURL(file); } catch (e) { resolve(''); }
    });
  }

  /* ---------------- 发送 ---------------- */
  function sendGift() {
    const g = giftById(state.giftId);
    if (!g) { toast('这份礼物已经下架了'); state.tab = 'shop'; paint(); return; }
    const contacts = contactsList();
    if (!state.cid || !contacts.some(function (c) { return String(c.id) === String(state.cid); })) {
      toast('先在通讯录里添加一位联系人');
      return;
    }
    const noteEl = rootEl && rootEl.querySelector('#gfs-note');
    const note = String(noteEl ? noteEl.value : (state.note || '')).trim().slice(0, 120) || g.wish || '一份小礼物';
    if (g.fen > DB.wallet.me) {
      toast('余额不足，先充值');
      openTopup();
      return;
    }
    DB.wallet.me -= g.fen;
    const now = Date.now();
    const box = normalizeBox(state.box || state.fromBox || 'chat');
    const rec = {
      id: uid('gfr'), cid: String(state.cid), from: 'me', gid: g.id,
      name: g.name, emoji: g.emoji, img: g.img || '', fen: g.fen, cat: g.cat,
      wish: g.wish, note: note, at: now,
      openDue: now + 2600 + Math.random() * 4200,
      status: 'pending', reply: '', source: 'gift', box: box
    };
    DB.records.unshift(rec);
    if (DB.records.length > 240) DB.records.length = 240;
    save();
    try { scheduleGiftBg(); } catch (e) {}
    const targetCid = String(state.cid);
    const nm = contactName(targetCid);
    const delivered = deliverGift(box, targetCid, rec, g, note);
    state.tab = 'records';
    state.lastTab = 'records';
    state.recordFilter = 'all';
    state.giftId = '';
    state.note = '';
    const doneMsg = delivered
      ? ('已将「' + g.name + '」送给 ' + nm + ' · 已发到' + BOX_LABEL[box])
      : ('已将「' + g.name + '」送给 ' + nm + '，但消息没发到' + BOX_LABEL[box]);
    if (state.fromBox) {
      toast(doneMsg);
      returnToBox(box, targetCid);
      return;
    }
    paint();
    try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (e) {}
    toast(doneMsg);
  }

  /* ---------------- 交互 ---------------- */
  function onClick(e) {
    const t = e.target.closest ? e.target.closest('[data-gf-tab],[data-gf-catopen],[data-gf-clear-cat],[data-gf-more],[data-gf-cat],[data-gf-open],[data-gf],[data-gf-del],[data-gf-cid],[data-gf-box],[data-gf-filter],[data-gf-topup-ok]') : null;
    if (!t) return;
    if (t.hasAttribute('data-gf-tab')) {
      const tab = t.getAttribute('data-gf-tab');
      state.tab = tab;
      state.lastTab = tab;
      if (tab === 'shop') state.cat = state.cat || '全部';
      paint();
      try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      return;
    }
    if (t.hasAttribute('data-gf-catopen')) { openCatSheet(); return; }
    if (t.hasAttribute('data-gf-clear-cat')) {
      state.cat = '全部';
      state.limit = PAGE_SIZE;
      paint();
      try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      return;
    }
    if (t.hasAttribute('data-gf-more')) {
      state.limit = Math.max(PAGE_SIZE, state.limit || PAGE_SIZE) + PAGE_SIZE;
      paintGrid();
      return;
    }
    const cat = t.getAttribute('data-gf-cat');
    if (cat) { state.cat = cat; state.limit = PAGE_SIZE; paint(); return; }
    const open = t.getAttribute('data-gf-open');
    if (open) {
      const g = giftById(open);
      if (!g) return;
      state.lastTab = state.tab === 'detail' ? state.lastTab : state.tab;
      state.tab = 'detail';
      state.giftId = open;
      state.note = '';
      if (!state.cid) state.cid = activeCid();
      paint();
      try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      return;
    }
    const del = t.getAttribute('data-gf-del');
    if (del) {
      const hit = DB.myGoods.filter(function (g) { return g.id === del; })[0];
      if (!hit) return;
      ask('下架这件手作？', '「' + hit.name + '」会从商城里移除，已送出的礼物记录不受影响。', '下架').then(function (ok) {
        if (!ok) return;
        DB.myGoods = DB.myGoods.filter(function (g) { return g.id !== del; });
        save();
        if (H.current === 'gift' && rootEl && rootEl.isConnected) paint();
        toast('已下架');
      });
      return;
    }
    const cid = t.getAttribute('data-gf-cid');
    if (cid) {
      state.cid = cid;
      if (rootEl) {
        rootEl.querySelectorAll('[data-gf-cid]').forEach(function (b) { b.classList.toggle('on', b === t); });
      }
      return;
    }
    const box = t.getAttribute('data-gf-box');
    if (box && BOX_KEYS.indexOf(box) >= 0) {
      state.box = box;
      if (rootEl) {
        rootEl.querySelectorAll('[data-gf-box]').forEach(function (b) {
          const on = b === t;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const hint = rootEl.querySelector('#gfs-send-hint');
        if (hint) hint.textContent = '送出后会发到「' + BOX_LABEL[box] + '」并记入礼物册；TA 会在片刻后收下并回一句，金额仅作本机模拟，不会产生真实扣款。';
      }
      return;
    }
    const rf = t.getAttribute('data-gf-filter');
    if (rf) { state.recordFilter = rf; paint(); return; }
    if (t.hasAttribute('data-gf-topup-ok')) return;
    const act = t.getAttribute('data-gf');
    if (!act) return;
    if (act === 'topup') { openTopup(); return; }
    if (act === 'back-vchat') {
      returnToBox(state.fromBox, state.cid || activeCid());
      return;
    }
    if (act === 'back') { state.tab = state.lastTab || 'shop'; state.giftId = ''; paint(); try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {} return; }
    if (act === 'add-custom') {
      state.lastTab = 'custom';
      state.tab = 'form';
      state.draft = DEFAULT_DRAFT();
      state.formImg = '';
      paint();
      try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      return;
    }
    if (act === 'cancel-custom') { state.tab = 'custom'; state.formImg = ''; paint(); return; }
    if (act === 'clear-img') { state.formImg = ''; paint(); return; }
    if (act === 'save-custom') {
      const d = state.draft;
      const name = String(d.name || '').trim().slice(0, 18);
      if (!name) { toast('先给手作起个名字'); try { const el = rootEl.querySelector('#gfs-f-name'); if (el) el.focus(); } catch (err) {} return; }
      if (DB.myGoods.length >= CUSTOM_MAX) { toast('手作最多上架 ' + CUSTOM_MAX + ' 件，先下架一件吧'); return; }
      const fen = parseYuan(d.price, 99999);
      if (isNaN(fen)) { toast('价格请填 0～99999 之间的数字'); return; }
      const cat = CATS.indexOf(d.cat) >= 0 ? d.cat : CATS[0];
      DB.myGoods.unshift({
        id: uid('my_'), name: name,
        emoji: String(d.emoji || '🎁').trim().slice(0, 8) || '🎁',
        fen: fen, cat: cat,
        wish: String(d.wish || '').trim().slice(0, 60),
        img: state.formImg || '', at: Date.now()
      });
      save();
      state.tab = 'custom';
      state.formImg = '';
      paint();
      toast('已上架「' + name + '」');
      return;
    }
    if (act === 'send') { sendGift(); return; }
  }
  function onInput(e) {
    const el = e.target;
    if (!el || !el.id) return;
    if (el.id === 'gfs-q') { state.q = el.value || ''; state.limit = PAGE_SIZE; paintGrid(); return; }
    if (el.id === 'gfs-note') { state.note = el.value || ''; return; }
    if (el.id === 'gfs-f-name') state.draft.name = el.value || '';
    else if (el.id === 'gfs-f-emoji') state.draft.emoji = el.value || '';
    else if (el.id === 'gfs-f-price') state.draft.price = el.value || '';
    else if (el.id === 'gfs-f-wish') state.draft.wish = el.value || '';
  }
  function onChange(e) {
    const el = e.target;
    if (!el || !el.id) return;
    if (el.id === 'gfs-f-cat') { state.draft.cat = el.value || CATS[0]; return; }
    if (el.id === 'gfs-f-img') {
      const f = el.files && el.files[0];
      if (!f) return;
      readImage(f).then(function (url) {
        if (!url) { toast('这张图没处理成功，换一张试试'); return; }
        state.formImg = url;
        const box = rootEl && rootEl.querySelector('#gfs-f-prev');
        if (box) box.innerHTML = '<img alt="" src="' + esc(url) + '">';
        try { el.value = ''; } catch (err) {}
      });
    }
  }

  function consumeGiftTarget() {
    const t = H && H._giftShopTarget;
    if (!t || typeof t !== 'object') return null;
    if (Date.now() - (Number(t.at) || 0) > 30000) return null;
    try { delete H._giftShopTarget; } catch (e) { H._giftShopTarget = null; }
    const from = String(t.from || '');
    if (from && BOX_KEYS.indexOf(from) < 0) return null;
    const want = String(t.cid || '');
    if (!want) return null;
    if (!contactsList().some(function (c) { return String(c.id) === want; })) return null;
    return { cid: want, box: normalizeBox(from) };
  }

  function build(root) {
    DB = normalize(readJSON(KEY));
    const tgt = consumeGiftTarget();
    closeCatSheet();
    closeTopup();
    state = {
      tab: 'shop', lastTab: 'shop', q: '', cat: '全部', limit: PAGE_SIZE, cid: tgt ? tgt.cid : activeCid(),
      fromBox: tgt ? tgt.box : '', box: tgt ? normalizeBox(tgt.box) : 'chat',
      giftId: '', note: '', recordFilter: 'all',
      draft: DEFAULT_DRAFT(), formImg: ''
    };
    root.innerHTML = '<div class="gfs-app"></div>';
    rootEl = root.querySelector('.gfs-app');
    paint();
    root.onclick = onClick;
    root.oninput = onInput;
    root.onchange = onChange;
  }

  function refresh() {
    if (H.current !== 'gift' || !H.panel || H.panel.hidden) return;
    if (!rootEl || !rootEl.isConnected) return;
    const sc = H.panelBody ? H.panelBody.scrollTop : 0;
    DB = normalize(readJSON(KEY));
    paint();
    if (H.panelBody) H.panelBody.scrollTop = sc;
  }
  let timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = 0; refresh(); }, 120);
  }
  window.addEventListener('yanio-state-write', function (e) {
    const k = e && e.detail && e.detail.key;
    if (!k || k === KEY || k === VCHAT_KEY) schedule();
    if (k === KEY) { try { scheduleGiftBg(); } catch (err) {} }
  });
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (!k || k === KEY || k === VCHAT_KEY) schedule();
    if (k === KEY) { try { scheduleGiftBg(); } catch (err) {} }
  });
  ['yanio:contacts-changed', 'yanio:contact-switched'].forEach(function (ev) { window.addEventListener(ev, schedule); });
  window.addEventListener('yanio:panel-close', function () { closeTopup(); closeCatSheet(); });
  window.addEventListener('focus', function () { try { giftBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { giftBgRun(); } catch (e) {} });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { try { giftBgRun(); } catch (e) {} } });
  setTimeout(function () { try { giftBgRun(); } catch (e) {} }, 1200);
  window.addEventListener('yanio:quick-app-close', function (e) {
    if (e && e.detail && e.detail.app === 'gift') { closeTopup(); closeCatSheet(); }
  });
  /* 礼物送达倒计时：只在本应用打开时轮询，未送达的一到点自动签收并回一句 */
  setInterval(function () {
    if (H.current !== 'gift' || !H.panel || H.panel.hidden || document.hidden) return;
    if (reconcile()) {
      if ((state.tab === 'records' || state.tab === 'detail') && rootEl && rootEl.isConnected) {
        const sc = H.panelBody ? H.panelBody.scrollTop : 0;
        paint();
        if (H.panelBody) H.panelBody.scrollTop = sc;
      }
    }
  }, 1200);

  /* ---------------- 聊天加号内快捷送礼物 ----------------
     只负责记礼物册 / 扣礼金，消息投递由 chat-quick 按当前聊天框完成；
     vchat 仍走真实礼物卡片（appendVchatGift）。 */
  function quickData() {
    DB = normalize(readJSON(KEY));
    return {
      wallet: DB.wallet.me,
      cats: CATS.slice(),
      catalog: allGifts().map(function (g) {
        return { id: g.id, name: g.name, emoji: g.emoji || '🎁', fen: g.fen || 0, cat: g.cat || '', wish: g.wish || '', img: g.img || '', custom: !!g.custom };
      })
    };
  }
  function quickSend(cid, gid, note, box) {
    DB = normalize(readJSON(KEY));
    const g = giftById(gid);
    if (!g) return { ok: false, error: '这份礼物已经下架了' };
    const target = String(cid || activeCid() || '');
    if (!target || !contactsList().some(function (c) { return String(c.id) === target; })) {
      return { ok: false, error: '先在通讯录里添加一位联系人' };
    }
    if (g.fen > DB.wallet.me) return { ok: false, error: '余额不足，先充值', low: true };
    const cleanNote = String(note == null ? '' : note).trim().slice(0, 120) || g.wish || '一份小礼物';
    const targetBox = normalizeBox(box || 'chat');
    DB.wallet.me -= g.fen;
    const now = Date.now();
    const rec = {
      id: uid('gfr'), cid: target, from: 'me', gid: g.id,
      name: g.name, emoji: g.emoji || '🎁', img: g.img || '', fen: g.fen, cat: g.cat,
      wish: g.wish || '', note: cleanNote, at: now,
      openDue: now + 2600 + Math.random() * 4200,
      status: 'pending', reply: '', source: 'gift', box: targetBox
    };
    DB.records.unshift(rec);
    if (DB.records.length > 240) DB.records.length = 240;
    save();
    try { scheduleGiftBg(); } catch (e) {}
    let delivered = false;
    if (targetBox === 'vchat') delivered = appendVchatGift(rec);
    return {
      ok: true,
      rec: rec,
      delivered: delivered,
      gift: {
        id: g.id, name: g.name, emoji: g.emoji || '🎁', fen: g.fen, cat: g.cat || '', wish: g.wish || '',
        note: cleanNote, img: giftImgRef(g.img)
      }
    };
  }
  window.YanioGift = {
    quickData: quickData,
    quickSend: quickSend,
    imgRef: giftImgRef
  };

  H.register('gift', { title: '商城', build: build });
})();
