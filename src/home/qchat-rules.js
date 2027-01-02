/* yanio · 桌面第三页 qchat（仿 QQ 聊天）：纯规则
   数据归一 / QQ 号与等级 / 在线状态 / 自动回复计划 / 消息预览与时间格式化。
   浏览器挂在 window.QChatCore；Node 测试用 module.exports。无 DOM、无存储依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.QChatCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const KEY = 'yanio.qchat.v1';
  const MAX_MSGS = 240;
  const MAX_PENDING = 24;
  const MAX_DRAFT = 600;

  const SPEEDS = {
    quick: { label: '快速', min: 320, max: 820, extraPct: 26 },
    normal: { label: '正常', min: 650, max: 1600, extraPct: 36 },
    slow: { label: '慢速', min: 1300, max: 2800, extraPct: 44 }
  };
  const SPEED_ORDER = ['quick', 'normal', 'slow'];

  const DEFAULT_PREFS = {
    autoReply: true,
    speed: 'normal',
    readReceipt: true,
    enterSend: true,
    sound: true,
    special: [],
    pinned: [],
    muted: [],
    reactRecent: []
  };

  const REPLY_FALLBACK = [
    '嗯嗯，我在听', '怎么啦～', '好呀', '真的吗？', '然后呢', '我刚刚看到消息',
    '哈哈，好哦', '在的', '怎么突然这么说', '嗯？你说', '好，我知道啦'
  ];
  const POKE_FALLBACK = ['戳了戳你', '拍了拍你的肩膀', '碰了碰你的手', '摸了摸你的头'];
  const SIGN_POOL = [
    '今天也在认真生活', '风很轻，云很软', '把想说的话藏进晚风里', '慢慢来，比较快',
    '在线等一个晚安', '想去看海', '忙时勿扰，闲时想你', '所有温柔都给你',
    '耳机里循环着同一首歌', '下一站，晴天', '不要熬夜', '今天也要开心呀',
    '喜欢甜的东西', '世界很大，先好好吃饭', '有人在等你回消息', '做完这一页就休息',
    '希望你也是', '路灯下的小小影子', '今晚月色真美', '悄悄努力'
  ];
  const PACKET_BLESS = ['恭喜发财，大吉大利', '天天开心', '万事顺意', '岁岁平安', '开心最重要'];
  /* 模仿 QQ 状态页：心情状态三页（每页 4×3），id 用于存储与归一化 */
  const MOOD_PAGES = [
    [
      { id: 'custom', label: '自定义', custom: true },
      { id: 'qme', label: 'Q我吧', emoji: '🙂' },
      { id: 'battery', label: '我的电量', emoji: '🔋' },
      { id: 'music', label: '听歌中', emoji: '🎧' },
      { id: 'hangout', label: '出去浪', emoji: '🐧' },
      { id: 'travel', label: '去旅行', emoji: '🧳' },
      { id: 'drained', label: '被掏空', emoji: '🫥' },
      { id: 'sport', label: '运动中', emoji: '🏃' },
      { id: 'weather', label: '今日天气', emoji: '⛅' },
      { id: 'crush', label: '我crush了', emoji: '💗' },
      { id: 'love', label: '爱你', emoji: '😘' },
      { id: 'dating', label: '恋爱中', emoji: '🥰' }
    ],
    [
      { id: 'signal', label: '信号弱', emoji: '📶' },
      { id: 'sleep', label: '睡觉中', emoji: '🛏️' },
      { id: 'homework', label: '肝作业', emoji: '📝' },
      { id: 'study', label: '学习中', emoji: '📖' },
      { id: 'brick', label: '搬砖中', emoji: '🧱' },
      { id: 'fish', label: '摸鱼中', emoji: '🐟' },
      { id: 'bored', label: '无聊中', emoji: '🥱' },
      { id: 'timi', label: 'TiMi中', badge: 'TiMi' },
      { id: 'yuanmeng', label: '一起元梦', emoji: '🪐' },
      { id: 'star', label: '求星搭子', emoji: '⭐' },
      { id: 'night', label: '熬夜中', emoji: '🐼' },
      { id: 'drama', label: '追剧中', emoji: '📺' }
    ],
    [
      { id: 'koi', label: '好运锦鲤', emoji: '🎏' },
      { id: 'unlucky', label: '水逆退散', emoji: '🙏' },
      { id: 'high', label: '嗨到飞起', emoji: '🤩' },
      { id: 'energy', label: '元气满满', emoji: '🌺' },
      { id: 'speechless', label: '一言难尽', emoji: '😮‍💨' },
      { id: 'confused', label: '难得糊涂', emoji: '🥴' },
      { id: 'emo', label: 'emo中', emoji: '😢' },
      { id: 'hard', label: '我太难了', emoji: '😭' },
      { id: 'openmind', label: '我想开了', emoji: '🪷' },
      { id: 'fine', label: '我没事', emoji: '💣' },
      { id: 'quiet', label: '想静静', emoji: '🧊' },
      { id: 'chill', label: '悠哉哉', emoji: '😌' }
    ]
  ];
  const MOOD_IDS = [];
  MOOD_PAGES.forEach(function (page) {
    page.forEach(function (it) {
      if (it.id && it.id !== 'custom' && MOOD_IDS.indexOf(it.id) < 0) MOOD_IDS.push(it.id);
    });
  });
  const MOOD_CUSTOM_EMOJIS = ['💬', '✨', '😴', '🎧', '🍚', '🚀', '🐱', '🌙', '🎮', '🍓', '🌧️', '💤'];

  /* 关键词 → 字卡库回复分类（没命中就走主字卡 / 通用池） */
  const KEYWORD_RULES = [
    [/晚安|睡了|好梦|要睡/, 'reply.晚安'],
    [/早安|早上好|早呀|^早$|刚醒|起床/, 'reply.早安'],
    [/午安|中午好|午饭/, 'reply.中午问候'],
    [/下午好/, 'reply.下午问候'],
    [/晚上好/, 'reply.晚上问候'],
    [/吃|饭|饿|奶茶|宵夜|零食|外卖/, 'reply.吃饭'],
    [/累|困|加班|辛苦|好忙|好烦/, 'reply.累了'],
    [/想你|想我|想见|抱抱|贴贴|亲亲/, 'reply.想你'],
    [/天气|下雨|好冷|好热|刮风|下雪/, 'reply.天气'],
    [/照片|自拍|拍照|相片/, 'reply.照片'],
    [/工作|上班|学习|作业|考试|会议|项目/, 'reply.工作'],
    [/谢谢|感谢|多谢|辛苦了/, 'reply.感谢'],
    [/哈哈|嘿嘿|笑死|好笑|hhh|233/i, 'reply.笑'],
    [/难过|伤心|哭了|不开心|委屈|emo|心累/i, 'reply.难过'],
    [/[?？]|吗$|为什么|怎么|什么|啥/, 'reply.疑问'],
    [/在吗|在不在|人呢/, 'reply.通用']
  ];

  function clamp(n, a, b) {
    n = Number(n);
    if (!isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }
  function intIn(v, a, b, fallback) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return fallback != null ? fallback : a;
    return Math.max(a, Math.min(b, n));
  }
  function str(v, max) {
    return String(v == null ? '' : v).trim().slice(0, max || 120);
  }
  function hashStr(s) {
    const t = String(s == null ? '' : s);
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function randDigits(seed, len) {
    let h = hashStr(seed);
    let out = String(1 + (h % 9));
    for (let i = 1; i < len; i++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      out += String((h >>> 8) % 10);
    }
    return out;
  }
  function qqOf(seed) { return randDigits('qchat-qq:' + String(seed || ''), 9); }
  function qqOfMe(seed) { return '15' + randDigits('qchat-me:' + String(seed || 'me'), 8); }

  /* ---------- 每位联系人的 QQ 资料（确定性生成） ---------- */
  function levelOf(cid) {
    const h = hashStr('qchat-lv:' + String(cid || ''));
    return 3 + (h % 61);
  }
  /* QQ 等级换算：1 太阳 = 16 级，1 月亮 = 4 级，1 星星 = 1 级 */
  function levelParts(level) {
    const lv = Math.max(0, Math.min(99, Math.round(Number(level) || 0)));
    const sun = Math.floor(lv / 16);
    const rem = lv % 16;
    const moon = Math.floor(rem / 4);
    const star = rem % 4;
    return { level: lv, sun: sun, moon: moon, star: star };
  }
  function vipOf(cid) {
    const h = hashStr('qchat-vip:' + String(cid || ''));
    const r = h % 20;
    if (r === 0) return 5;
    if (r <= 1) return 4;
    if (r <= 3) return 2;
    if (r <= 6) return 1;
    return 0;
  }
  const PRESENCE = ['online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'online', 'away', 'away', 'busy', 'offline', 'online'];
  function presenceOf(cid) {
    return PRESENCE[hashStr('qchat-on:' + String(cid || '')) % PRESENCE.length];
  }
  function presenceLabel(p) {
    return ({ online: '在线', away: '离开', busy: '忙碌', offline: '离线', dnd: '请勿打扰' })[p] || '在线';
  }
  function signOf(cid) {
    return SIGN_POOL[hashStr('qchat-sign:' + String(cid || '')) % SIGN_POOL.length];
  }
  function contactMeta(cid) {
    cid = String(cid || 'ta');
    const level = levelOf(cid);
    return {
      qq: qqOf(cid),
      sign: signOf(cid),
      level: level,
      parts: levelParts(level),
      vip: vipOf(cid),
      presence: presenceOf(cid)
    };
  }

  /* ---------- 消息 / 会话 / 数据库归一 ---------- */
  function normQuote(raw) {
    if (typeof raw === 'string') {
      const t = str(raw, 80);
      return t ? { from: 'me', text: t } : null;
    }
    if (!raw || typeof raw !== 'object') return null;
    const text = str(raw.text, 80);
    if (!text) return null;
    return { from: raw.from === 'ta' ? 'ta' : 'me', text: text };
  }
  function normPacket(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const amount = intIn(raw.amount, 1, 20000000, 520);
    return {
      amount: amount,
      bless: str(raw.bless || '恭喜发财，大吉大利', 40) || '恭喜发财，大吉大利',
      opened: !!raw.opened,
      openedAt: Number(raw.openedAt) || 0
    };
  }
  function normTransfer(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      amount: intIn(raw.amount, 1, 20000000, 520),
      note: str(raw.note || '', 40),
      accepted: !!raw.accepted,
      acceptedAt: Number(raw.acceptedAt) || 0
    };
  }
  /* 消息上的表情回应（QQ「贴表情」）：一条消息一枚，emoji 或透明底图片二选一 */
  function normReact(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const emoji = str(raw.emoji, 12);
    const img = str(raw.img, 300000);
    if (!emoji && !img) return null;
    const out = { from: raw.from === 'ta' ? 'ta' : 'me', at: Number(raw.at) || Date.now() };
    if (emoji) out.emoji = emoji;
    else out.img = img;
    return out;
  }
  function normMsg(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const from = raw.from === 'me' ? 'me' : (raw.from === 'sys' ? 'sys' : 'ta');
    const kinds = ['text', 'emoji', 'image', 'video', 'voice', 'poke', 'packet', 'transfer', 'gift', 'music', 'wenxin', 'touch'];
    let kind = kinds.indexOf(raw.kind) >= 0 ? raw.kind : 'text';
    let text = str(raw.text, 2000);
    let src = '';
    if (kind === 'image') {
      src = str(raw.src, 300000);
      if (!src) return null;
      text = text || '表情包';
    } else if (kind === 'video') {
      src = str(raw.src, 300000);
      if (!src) return null;
      text = text || '视频';
    } else if (kind === 'voice') {
      if (!text) text = '语音';
    } else if (kind === 'packet' || kind === 'transfer') {
      text = '';
    } else if (kind === 'poke') {
      text = str(raw.text, 60);
    } else if (kind === 'gift') {
      const gf = (raw.gift && typeof raw.gift === 'object') ? raw.gift : {};
      text = text || ('[礼物] ' + (str(gf.name, 20) || str(gf.note, 120) || '一份礼物'));
    } else if (kind === 'music') {
      const mu = (raw.music && typeof raw.music === 'object') ? raw.music : {};
      text = text || ('[音乐] ' + (str(mu.title, 120) || '分享音乐'));
    } else if (kind === 'wenxin') {
      const wq = (raw.wenxin && typeof raw.wenxin === 'object') ? raw.wenxin : {};
      text = text || ('[问心] ' + (str(wq.qtext, 200) || '问心'));
    } else if (kind === 'touch') {
      const tc = (raw.touch && typeof raw.touch === 'object') ? raw.touch : {};
      text = text || ('[触碰] ' + (Array.isArray(tc.actions) ? tc.actions.map(function (x) { return str(x, 40); }).filter(Boolean).join('、') : '触碰'));
    } else if (!text) {
      return null;
    }
    /* 旧版开通联系人时写入的欢迎系统提示：不再保留 */
    if (from === 'sys' && /已添加为好友，现在可以开始聊天了。\s*$/.test(text)) return null;
    const msg = {
      id: str(raw.id, 60) || ('qm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
      from: from,
      kind: kind,
      text: text,
      at: Number(raw.at) || Date.now(),
      read: !!raw.read,
      recalled: !!raw.recalled
    };
    if (kind === 'image') msg.src = src;
    if (kind === 'video') {
      msg.src = src;
      const vposter = str(raw.poster, 300000);
      if (vposter) msg.poster = vposter;
      const vdur = Number(raw.dur) || 0;
      if (vdur) msg.dur = vdur;
    }
    const react = normReact(raw.react);
    if (react) msg.react = react;
    if (raw.big) msg.big = 1;
    if (raw.sticker) msg.sticker = 1;
    if (raw.snow) msg.snow = 1;
    if (raw.fav) msg.fav = Number(raw.fav) || 1;
    const quote = normQuote(raw.quote);
    if (quote && (kind === 'text' || kind === 'emoji')) msg.quote = quote;
    if (kind === 'voice') {
      msg.dur = clamp(Math.round(Number(raw.dur) || 3), 1, 60);
      if (raw.audio) msg.audio = str(raw.audio, 300000);
    }
    if (kind === 'packet') msg.packet = normPacket(raw.packet);
    if (kind === 'transfer') msg.transfer = normTransfer(raw.transfer);
    if (kind === 'gift') {
      const gf = (raw.gift && typeof raw.gift === 'object') ? raw.gift : {};
      msg.gift = {
        gid: str(gf.gid, 40),
        name: str(gf.name, 20),
        emoji: str(gf.emoji, 8) || '🎁',
        fen: Math.max(0, Math.round(Number(gf.fen) || 0)),
        cat: str(gf.cat, 12),
        wish: str(gf.wish, 60),
        note: str(gf.note, 120),
        recordId: str(gf.recordId, 40)
      };
      const rawImg = typeof gf.img === 'string' ? gf.img : '';
      if (/^(?:data:image\/|mref:)/i.test(rawImg) && (rawImg.indexOf('mref:') === 0 || rawImg.length <= 400000)) msg.gift.img = rawImg;
    }
    if (kind === 'music') {
      const mu = (raw.music && typeof raw.music === 'object') ? raw.music : {};
      msg.music = {
        id: str(mu.id, 60),
        title: str(mu.title, 120),
        artist: str(mu.artist, 80),
        dur: Math.max(0, Math.round(Number(mu.dur) || 0))
      };
      if (mu.invite || mu.inviteId) {
        msg.music.invite = 1;
        msg.music.inviteId = str(mu.inviteId, 60);
        msg.music.inviteState = str(mu.inviteState, 20) || 'pending';
        msg.music.inviteBy = mu.inviteBy === 'ta' ? 'ta' : 'me';
      }
    }
    if (kind === 'wenxin') {
      const wq = (raw.wenxin && typeof raw.wenxin === 'object') ? raw.wenxin : {};
      msg.wenxin = {
        id: str(wq.id, 60),
        qtype: str(wq.qtype, 20),
        qtext: str(wq.qtext, 200),
        options: (Array.isArray(wq.options) ? wq.options : []).slice(0, 12).map(function (x) { return str(x, 60); }).filter(Boolean)
      };
      if (wq.config && typeof wq.config === 'object') msg.wenxin.config = wq.config;
      if (wq.answer && typeof wq.answer === 'object') msg.wenxin.answer = wq.answer;
      if (wq.sentAt) msg.wenxin.sentAt = Number(wq.sentAt) || 0;
    }
    if (kind === 'touch') {
      const tc = (raw.touch && typeof raw.touch === 'object') ? raw.touch : {};
      msg.touch = {
        actions: (Array.isArray(tc.actions) ? tc.actions : []).slice(0, 5).map(function (x) { return str(x, 60); }).filter(Boolean),
        note: str(tc.note, 120)
      };
    }
    if (raw.fwd) msg.fwd = str(raw.fwd, 20);
    if (raw.viaPhone) msg.viaPhone = 1;
    if (raw.viaSender) msg.viaSender = str(raw.viaSender, 20);
    if (raw.viaSenderId) msg.viaSenderId = str(raw.viaSenderId, 64);
    if (raw.viaSenderName) msg.viaSenderName = str(raw.viaSenderName, 80);
    if (raw.fwdVia) msg.fwdVia = str(raw.fwdVia, 12);
    if (raw.fwdCard && typeof raw.fwdCard === 'object') {
      const fc = raw.fwdCard;
      const ft = str(fc.title, 40);
      if (ft) msg.fwdCard = { kind: str(fc.kind, 20), title: ft, sub: str(fc.sub, 160) };
    }
    return msg;
  }
  function normPendingItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const kind = str(raw.kind, 20);
    if (kind === 'image') {
      const src = str(raw.src, 300000);
      if (!src) return null;
      return { kind: 'image', src: src, text: str(raw.text || '表情包', 60), sticker: raw.sticker ? 1 : 0 };
    }
    if (kind === 'voice') {
      return {
        kind: 'voice',
        dur: clamp(Math.round(Number(raw.dur) || 3), 1, 60),
        audio: str(raw.audio, 300000),
        text: str(raw.text || '语音', 60)
      };
    }
    if (kind === 'emoji') {
      const it = { kind: 'emoji', text: str(raw.text, 60) };
      if (raw.big) it.big = 1;
      return it.text ? it : null;
    }
    const text = str(raw.text, 800);
    if (!text) return null;
    const it = { kind: 'text', text: text };
    const quote = normQuote(raw.quote);
    if (quote) it.quote = quote;
    return it;
  }
  function normPending(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const kind = ['reply', 'wenxin', 'poke', 'packet', 'transfer'].indexOf(raw.kind) >= 0 ? raw.kind : '';
    if (!kind) return null;
    const due = Number(raw.due) || 0;
    if (!due) return null;
    const out = { id: str(raw.id, 60) || ('qp' + Math.random().toString(36).slice(2, 8)), kind: kind, due: due };
    if (kind === 'reply' || kind === 'wenxin') {
      const items = [];
      (Array.isArray(raw.items) ? raw.items : []).forEach(function (it) {
        const n = normPendingItem(it);
        if (n) items.push(n);
      });
      if (!items.length) return null;
      out.items = items;
      if (kind === 'wenxin') {
        if (raw.wxqid) out.wxqid = str(raw.wxqid, 80);
        if (raw.wxans && typeof raw.wxans === 'object') out.wxans = raw.wxans;
        if (raw.wxwq && typeof raw.wxwq === 'object') out.wxwq = raw.wxwq;
      }
    } else if (kind === 'packet' || kind === 'transfer') {
      out.mid = str(raw.mid, 60);
      if (!out.mid) return null;
    }
    return out;
  }
  function normThread(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const msgs = [];
    (Array.isArray(src.msgs) ? src.msgs : []).forEach(function (m) {
      const n = normMsg(m);
      if (n) msgs.push(n);
    });
    msgs.sort(function (a, b) { return a.at - b.at; });
    if (msgs.length > MAX_MSGS) msgs.splice(0, msgs.length - MAX_MSGS);
    const pending = [];
    (Array.isArray(src.pending) ? src.pending : []).forEach(function (p) {
      const n = normPending(p);
      if (n) pending.push(n);
    });
    pending.sort(function (a, b) { return a.due - b.due; });
    if (pending.length > MAX_PENDING) pending.splice(0, pending.length - MAX_PENDING);
    let lastAt = Number(src.updatedAt) || 0;
    if (msgs.length && msgs[msgs.length - 1].at > lastAt) lastAt = msgs[msgs.length - 1].at;
    return {
      msgs: msgs,
      pending: pending,
      unread: intIn(src.unread, 0, 999, 0),
      draft: String(src.draft == null ? '' : src.draft).slice(0, MAX_DRAFT),
      updatedAt: lastAt,
      lastReadAt: Number(src.lastReadAt) || 0
    };
  }
  function normPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const special = [];
    const pinned = [];
    const muted = [];
    (Array.isArray(src.special) ? src.special : []).forEach(function (x) {
      const id = str(x, 60);
      if (id && special.indexOf(id) < 0) special.push(id);
    });
    (Array.isArray(src.pinned) ? src.pinned : []).forEach(function (x) {
      const id = str(x, 60);
      if (id && pinned.indexOf(id) < 0) pinned.push(id);
    });
    (Array.isArray(src.muted) ? src.muted : []).forEach(function (x) {
      const id = str(x, 60);
      if (id && muted.indexOf(id) < 0) muted.push(id);
    });
    const reactRecent = [];
    (Array.isArray(src.reactRecent) ? src.reactRecent : []).forEach(function (x) {
      const k = str(x, 300020);
      if (k && (k.indexOf('e:') === 0 || k.indexOf('i:') === 0) && reactRecent.indexOf(k) < 0 && reactRecent.length < 24) reactRecent.push(k);
    });
    const on = function (v) { return !(v === false || v === 0 || v === '0'); };
    return {
      autoReply: on(src.autoReply),
      speed: SPEEDS[src.speed] ? src.speed : 'normal',
      readReceipt: on(src.readReceipt),
      enterSend: on(src.enterSend),
      sound: on(src.sound),
      special: special.slice(0, 80),
      pinned: pinned.slice(0, 80),
      muted: muted.slice(0, 80),
      reactRecent: reactRecent
    };
  }
  const PRESENCE_VALUES = ['online', 'away', 'busy', 'offline', 'dnd'];
  function normMood(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = str(raw.id, 24);
    if (id === 'custom') {
      const text = str(raw.text, 12);
      if (!text) return null;
      return { id: 'custom', text: text, emoji: str(raw.emoji, 8) || '✨' };
    }
    if (MOOD_IDS.indexOf(id) >= 0) return { id: id };
    return null;
  }
  function normProfile(raw, seed) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const nick = str(src.nick, 16) || '我';
    const qq = /^\d{5,11}$/.test(String(src.qq || '')) ? String(src.qq) : qqOfMe(seed || 'me');
    /* 旧资料没有 mood 字段时默认「我的电量」（仿 QQ 状态页直接显示手机电量）；显式 null 表示未设置 */
    const mood = src.mood === undefined ? { id: 'battery' } : normMood(src.mood);
    return {
      nick: nick,
      qq: qq,
      sign: String(src.sign == null ? '这个人很懒，什么都没写' : src.sign).trim().slice(0, 40) || '这个人很懒，什么都没写',
      avatar: str(src.avatar, 300000),
      presence: PRESENCE_VALUES.indexOf(src.presence) >= 0 ? src.presence : 'online',
      mood: mood
    };
  }
  function normHexColor(v) {
    const m = /^#[0-9a-fA-F]{6}$/.exec(String(v || ''));
    return m ? m[0].toLowerCase() : '';
  }
  function normShotOne(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.msgs) || !s.msgs.length) return null;
    const msgs = s.msgs.slice(0, 6).map(function (x) { return (x && typeof x === 'object') ? x : null; }).filter(Boolean);
    if (!msgs.length) return null;
    const out = {
      source: s.source === 'sms' ? 'sms' : s.source === 'dm' ? 'dm' : s.source === 'vchat' ? 'vchat' : s.source === 'qchat' ? 'qchat' : 'chat',
      at: Number(s.at) || Date.now(),
      msgs: msgs
    };
    if (s.look && typeof s.look === 'object') out.look = s.look;
    if (s.contactId) out.contactId = str(s.contactId, 64);
    return out;
  }
  function normShotsOf(p) {
    if (!p) return [];
    const raw = Array.isArray(p.shots) && p.shots.length ? p.shots : (p.shot && typeof p.shot === 'object' ? [p.shot] : []);
    return raw.map(normShotOne).filter(Boolean).slice(0, 6);
  }
  function normLikers(p) {
    const out = [];
    (Array.isArray(p && p.likers) ? p.likers : []).forEach(function (x) {
      const id = str(x, 60);
      if (id && out.indexOf(id) < 0 && out.length < 80) out.push(id);
    });
    return out;
  }
  function normDb(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const contacts = {};
    if (src.contacts && typeof src.contacts === 'object' && !Array.isArray(src.contacts)) {
      Object.keys(src.contacts).slice(0, 120).forEach(function (cid) {
        const c = src.contacts[cid];
        if (!c || typeof c !== 'object') return;
        contacts[cid] = {
          presence: ['online', 'away', 'busy', 'offline', 'dnd'].indexOf(c.presence) >= 0 ? c.presence : '',
          remark: str(c.remark, 20)
        };
      });
    }
    const threads = {};
    if (src.threads && typeof src.threads === 'object' && !Array.isArray(src.threads)) {
      Object.keys(src.threads).slice(0, 200).forEach(function (cid) {
        const t = src.threads[cid];
        if (!t || typeof t !== 'object') return;
        const nt = normThread(t);
        if (nt.msgs.length || nt.pending.length || nt.unread || nt.draft) threads[cid] = nt;
      });
    }
    const zoneLikes = [];
    (Array.isArray(src.zoneLikes) ? src.zoneLikes : []).forEach(function (x) {
      const id = str(x, 80);
      if (id && zoneLikes.indexOf(id) < 0 && zoneLikes.length < 300) zoneLikes.push(id);
    });
    const zonePosts = [];
    (Array.isArray(src.zonePosts) ? src.zonePosts : []).slice(-50).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      const text = str(p.text, 500).trim();
      const imgs = [];
      (Array.isArray(p.imgs) ? p.imgs : [p.img]).forEach(function (x) {
        const r = str(x, 300000);
        if (r && imgs.length < 9 && imgs.indexOf(r) < 0) imgs.push(r);
      });
      const shots = normShotsOf(p);
      if (!text && !imgs.length && !shots.length) return;
      const at = Number(p.at) || Date.now();
      const post = {
        id: str(p.id, 60) || ('zp' + hashStr(text + ':' + at + ':' + imgs.join(',').length)),
        text: text,
        img: imgs[0] || '',
        imgs: imgs,
        at: at,
        likes: intIn(p.likes, 0, 99999, 0),
        likers: normLikers(p)
      };
      if (shots.length) {
        post.shot = shots[0];
        if (shots.length > 1) post.shots = shots;
      } else if (p.shot) post.shot = 1;
      if (p.snow) post.snow = 1;
      if (p.snowWorkId) post.snowWorkId = str(p.snowWorkId, 60);
      if (p.viaPhone) {
        post.viaPhone = 1;
        post.viaSender = str(p.viaSender, 20);
        post.viaSenderId = str(p.viaSenderId, 64);
        post.viaSenderName = str(p.viaSenderName, 80);
      }
      zonePosts.push(post);
    });
    zonePosts.sort(function (a, b) { return a.at - b.at; });
    if (zonePosts.length > 50) zonePosts.splice(0, zonePosts.length - 50);
    /* 联系人发到 qchat 动态的说说（由动态设置 / 截图 / 雪迹写入）：和「我的说说」分开存，
       保留作者 cid、配图（mref / dataURL）与标记，旧数据没有这个字段时自动补空 */
    const zoneFeedPosts = [];
    (Array.isArray(src.zoneFeedPosts) ? src.zoneFeedPosts : []).slice(-100).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      const cid = str(p.cid, 60);
      if (!cid) return;
      const text = str(p.text, 500).trim();
      const imgs = [];
      (Array.isArray(p.imgs) ? p.imgs : [p.img]).forEach(function (x) {
        const r = str(x, 300000);
        if (r && imgs.length < 9 && imgs.indexOf(r) < 0) imgs.push(r);
      });
      const shots = normShotsOf(p);
      if (!text && !imgs.length && !shots.length) return;
      const at = Number(p.at) || Date.now();
      const post = {
        id: str(p.id, 60) || ('zfp' + hashStr(cid + ':' + text + ':' + at + ':' + imgs.length)),
        cid: cid,
        text: text,
        img: imgs[0] || '',
        imgs: imgs,
        at: at,
        likes: intIn(p.likes, 0, 99999, 0),
        likers: normLikers(p)
      };
      if (shots.length) {
        post.shot = shots[0];
        if (shots.length > 1) post.shots = shots;
      } else if (p.shot) post.shot = 1;
      if (p.snow) post.snow = 1;
      if (p.snowWorkId) post.snowWorkId = str(p.snowWorkId, 60);
      if (p.viaPhone) {
        post.viaPhone = 1;
        post.viaSender = str(p.viaSender, 20);
        post.viaSenderId = str(p.viaSenderId, 64);
        post.viaSenderName = str(p.viaSenderName, 80);
      }
      zoneFeedPosts.push(post);
    });
    zoneFeedPosts.sort(function (a, b) { return a.at - b.at; });
    if (zoneFeedPosts.length > 100) zoneFeedPosts.splice(0, zoneFeedPosts.length - 100);
    const zoneComments = {};
    if (src.zoneComments && typeof src.zoneComments === 'object' && !Array.isArray(src.zoneComments)) {
      Object.keys(src.zoneComments).slice(0, 200).forEach(function (pid) {
        const key = str(pid, 80);
        const arr = Array.isArray(src.zoneComments[pid]) ? src.zoneComments[pid] : [];
        if (!key || !arr.length) return;
        const list = [];
        arr.slice(-50).forEach(function (c) {
          if (!c || typeof c !== 'object') return;
          const text = str(c.text, 200).trim();
          if (!text) return;
          const at = Number(c.at) || Date.now();
          const cid = str(c.cid, 60) || 'me';
          const item = {
            id: str(c.id, 60) || ('zc' + hashStr(key + ':' + at + ':' + text)),
            cid: cid,
            text: text,
            at: at
          };
          if (c.viaPhone) {
            item.viaPhone = 1;
            item.viaSender = str(c.viaSender, 20);
            item.viaSenderId = str(c.viaSenderId, 64);
            item.viaSenderName = str(c.viaSenderName, 80);
          }
          list.push(item);
        });
        if (list.length) zoneComments[key] = list;
      });
    }
    /* 偷拿手机留下的赞：zoneLikes 仍是我账号的赞，另记真实按键人（联系人） */
    const zoneLikeVia = {};
    if (src.zoneLikeVia && typeof src.zoneLikeVia === 'object' && !Array.isArray(src.zoneLikeVia)) {
      Object.keys(src.zoneLikeVia).slice(0, 300).forEach(function (pid) {
        const key = str(pid, 80);
        const m = src.zoneLikeVia[pid];
        if (!key || !m || typeof m !== 'object' || !m.viaPhone) return;
        zoneLikeVia[key] = {
          at: Number(m.at) || Date.now(),
          viaPhone: 1,
          viaSender: str(m.viaSender, 20) || 'contact',
          viaSenderId: str(m.viaSenderId, 64),
          viaSenderName: str(m.viaSenderName, 80)
        };
      });
    }
    const srcLook = src.look && typeof src.look === 'object' && !Array.isArray(src.look) ? src.look : {};
    const navIconsSrc = srcLook.navIcons && typeof srcLook.navIcons === 'object' && !Array.isArray(srcLook.navIcons) ? srcLook.navIcons : {};
    const navIcons = {};
    ['msg', 'contacts', 'zone', 'me'].forEach(function (k) {
      navIcons[k] = str(navIconsSrc[k], 300000);
    });
    const chatBgBy = {};
    if (srcLook.chatBgBy && typeof srcLook.chatBgBy === 'object' && !Array.isArray(srcLook.chatBgBy)) {
      Object.keys(srcLook.chatBgBy).slice(0, 200).forEach(function (cid) {
        const k = str(cid, 60);
        const v = str(srcLook.chatBgBy[cid], 300000);
        if (k && v) chatBgBy[k] = v;
      });
    }
    const colorsSrc = srcLook.colors && typeof srcLook.colors === 'object' ? srcLook.colors : {};
    const colors = {
      accent: normHexColor(colorsSrc.accent),
      bg: normHexColor(colorsSrc.bg),
      card: normHexColor(colorsSrc.card)
    };
    let theme = ['blue', 'mono', 'brown', 'sakura', 'violet', 'teal', 'custom'].indexOf(srcLook.theme) >= 0 ? srcLook.theme : 'blue';
    if (theme === 'blue' && (colors.accent || colors.bg || colors.card)) theme = 'custom';
    const crSrc = srcLook.callRing && typeof srcLook.callRing === 'object' ? srcLook.callRing : {};
    const crList = [];
    (Array.isArray(crSrc.list) ? crSrc.list : []).slice(-12).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const ref = str(r.ref, 300000);
      if (!ref) return;
      const at = Number(r.at) || Date.now();
      crList.push({
        id: str(r.id, 40) || ('rt' + hashStr(ref + ':' + at)),
        name: str(r.name, 40) || '自定义铃声',
        ref: ref,
        at: at
      });
    });
    let crActive = str(crSrc.activeId, 40);
    let crOn = crSrc.on !== false;
    const legacyRt = srcLook.ringtone && typeof srcLook.ringtone === 'object' ? srcLook.ringtone : null;
    if (legacyRt && !crList.length) {
      if (legacyRt.mode === 'none') crOn = false;
      if (legacyRt.mode === 'custom' && str(legacyRt.ref, 300000)) {
        const lref = str(legacyRt.ref, 300000);
        const lid = 'rtlegacy';
        crList.push({ id: lid, name: str(legacyRt.name, 40) || '自定义铃声', ref: lref, at: Date.now() });
        if (!crActive) crActive = lid;
      }
    }
    if (crActive && !crList.some(function (x) { return x.id === crActive; })) crActive = '';
    const look = {
      navIcons: navIcons,
      navColor: srcLook.navColor === 'off' ? 'off' : normHexColor(srcLook.navColor),
      avatarFrame: str(srcLook.avatarFrame, 300000),
      bubbleColor: normHexColor(srcLook.bubbleColor),
      theme: theme,
      colors: colors,
      homeBg: str(srcLook.homeBg, 300000),
      zoneBg: str(srcLook.zoneBg, 300000),
      chatBg: str(srcLook.chatBg, 300000),
      chatBgBy: chatBgBy,
      callRing: { on: crOn, activeId: crActive, list: crList }
    };
    return {
      v: 1,
      profile: normProfile(src.profile, 'me'),
      prefs: normPrefs(src.prefs),
      contacts: contacts,
      threads: threads,
      zoneLikes: zoneLikes,
      zonePosts: zonePosts,
      zoneFeedPosts: zoneFeedPosts,
      zoneComments: zoneComments,
      zoneLikeVia: zoneLikeVia,
      zoneReadAt: Math.max(0, Number(src.zoneReadAt) || 0),
      look: look,
      createdAt: Number(src.createdAt) || Date.now()
    };
  }

  /* ---------- 预览 / 时间 / 金额 ---------- */
  function formatAmount(cents) {
    const n = Math.max(0, Math.round(Number(cents) || 0));
    return (n / 100).toFixed(2);
  }
  function previewOf(msg, opts) {
    if (!msg) return '';
    if (msg.recalled) return '消息已撤回';
    if (msg.kind === 'poke') {
      return '[戳一戳] ' + (msg.text || '戳了戳你');
    }
    if (msg.kind === 'packet') {
      const p = msg.packet || {};
      return '[QQ红包] ' + (p.bless || '恭喜发财，大吉大利');
    }
    if (msg.kind === 'transfer') {
      const t = msg.transfer || {};
      return '[转账] ¥' + formatAmount(t.amount);
    }
    if (msg.kind === 'image') return msg.sticker ? '[表情]' : (msg.snow ? '[雪迹]' : '[图片]');
    if (msg.kind === 'voice') return '[语音]';
    if (msg.kind === 'emoji') return msg.text || '[表情]';
    if (msg.kind === 'gift') {
      const g = msg.gift || {};
      return '[礼物] ' + (g.name || String(msg.text || '').replace(/^\[礼物\]\s*/, '') || '一份礼物');
    }
    if (msg.kind === 'music') {
      const mu = msg.music || {};
      if (mu.invite || mu.inviteId) return '[一起听] ' + (mu.title || '一首歌');
      return '[音乐] ' + [mu.title || '分享音乐', mu.artist || ''].filter(Boolean).join(' - ');
    }
    if (msg.kind === 'wenxin') {
      const wq = msg.wenxin || {};
      return '[问心] ' + (wq.qtext || String(msg.text || '').replace(/^\[问心\]\s*/, '') || '题卡');
    }
    if (msg.kind === 'touch') {
      const tc = msg.touch || {};
      const acts = Array.isArray(tc.actions) && tc.actions.length ? tc.actions.join('、') : '触碰';
      return '[触碰] ' + acts + (tc.note ? '：' + tc.note : '');
    }
    const text = String(msg.text || '').replace(/\s+/g, ' ').trim();
    return text || '[消息]';
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function startOfDay(ts) {
    const d = new Date(Number(ts) || 0);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function dayDiff(at, now) {
    return Math.round((startOfDay(now) - startOfDay(at)) / 86400000);
  }
  function fmtListTime(at, now) {
    at = Number(at) || 0;
    if (!at) return '';
    now = Number(now) || Date.now();
    const d = new Date(at);
    const diff = dayDiff(at, now);
    if (diff <= 0) return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (diff === 1) return '昨天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.getFullYear() === new Date(now).getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate();
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }
  function fmtChatTime(at, now) {
    at = Number(at) || 0;
    if (!at) return '';
    now = Number(now) || Date.now();
    const d = new Date(at);
    const ampm = d.getHours() < 12 ? '上午' : '下午';
    const h12 = d.getHours() % 12 || 12;
    const hm = ampm + ' ' + h12 + ':' + pad2(d.getMinutes());
    const diff = dayDiff(at, now);
    if (diff <= 0) return hm;
    if (diff === 1) return '昨天 ' + hm;
    if (d.getFullYear() === new Date(now).getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function timeGapNeeded(prevAt, at, gap) {
    if (!prevAt) return true;
    return (Number(at) - Number(prevAt)) > (gap || 5 * 60 * 1000);
  }
  function isEmojiOnly(text) {
    const s = String(text || '').replace(/\s+/g, '');
    if (!s) return false;
    try {
      return /^(?:\p{Extended_Pictographic}|\uFE0F|\u200D){1,12}$/u.test(s);
    } catch (e) {
      return s.length <= 4 && /[\uD800-\uDFFF]/.test(s);
    }
  }

  /* ---------- 自动回复计划 ---------- */
  function keywordPath(text) {
    const t = String(text || '').trim();
    if (!t) return '';
    for (let i = 0; i < KEYWORD_RULES.length; i++) {
      if (KEYWORD_RULES[i][0].test(t)) return KEYWORD_RULES[i][1];
    }
    return '';
  }
  function planReply(opts) {
    opts = opts || {};
    const pools = opts.pools || {};
    const prefs = normPrefs(opts.prefs);
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const clean = function (arr) {
      return (Array.isArray(arr) ? arr : []).map(function (x) { return typeof x === 'string' ? x.trim() : ''; }).filter(Boolean);
    };
    const main = clean(pools.main);
    const focus = clean(pools.focus);
    const kao = clean(pools.kao);
    const emoji = clean(pools.emoji);
    const stickers = (Array.isArray(pools.sticker) ? pools.sticker : []).filter(function (x) { return x && x.src; });
    const voices = (Array.isArray(pools.voice) ? pools.voice : []).filter(function (x) { return x && (x.audio || x.src); });
    const roll = function (p) { return rng() * 100 < p; };
    const pick = function (arr) { return arr[Math.floor(Math.min(0.999999, Math.max(0, rng())) * arr.length)]; };
    const pickText = function (pool, allowFallback) {
      if (pool && pool.length) return pick(pool);
      if (allowFallback) return pick(REPLY_FALLBACK);
      return '';
    };

    const items = [];
    const basePool = focus.length ? focus.concat(main) : main;
    const first = pickText(focus.length ? focus : main, true);
    if (first) items.push({ kind: 'text', text: first });

    /* 桌面设置 → 回复节奏传进来的等待区间与一轮条数（传了就以它为准；没传走旧的 speed） */
    let pace = null;
    if (opts.pace && typeof opts.pace === 'object') {
      const pmin = intIn(opts.pace.min, 1, 600, 1);
      const pmax = intIn(opts.pace.max, pmin, 600, pmin);
      const pbub = intIn(opts.pace.bubbles, 1, 5, 1);
      pace = { min: pmin, max: pmax, bubbles: pbub };
    }

    const sp = SPEEDS[prefs.speed] || SPEEDS.normal;
    if (roll(sp.extraPct)) {
      const second = pickText(basePool, true);
      if (second && second !== first) items.push({ kind: 'text', text: second });
      if (roll(18)) {
        const third = pickText(basePool, false);
        if (third && third !== first && third !== second) items.push({ kind: 'text', text: third });
      }
    }

    /* 追加一点表情 / 颜文字 / 表情包 / 语音：最多一种，避免一次刷屏 */
    const mediaRoll = rng() * 100;
    if (mediaRoll < 12 && emoji.length) {
      const it = { kind: 'emoji', text: pick(emoji) };
      if (roll(32)) it.big = 1;
      items.push(it);
    } else if (mediaRoll < 21 && kao.length) {
      items.push({ kind: 'text', text: pick(kao) });
    } else if (mediaRoll < 29 && stickers.length) {
      const st = pick(stickers);
      items.push({ kind: 'image', src: String(st.src), text: String(st.text || '表情包'), sticker: 1 });
    } else if (mediaRoll < 36 && voices.length) {
      const v = pick(voices);
      items.push({
        kind: 'voice',
        audio: String(v.audio || v.src || ''),
        dur: clamp(Math.round(Number(v.dur) || 3), 1, 60),
        text: String(v.text || '语音')
      });
    }

    if (opts.quoteText && items.length && items[0].kind === 'text' && roll(28)) {
      const q = String(opts.quoteText).replace(/\s+/g, ' ').trim().slice(0, 60);
      if (q) items[0].quote = { from: 'me', text: q };
    }

    if (pace && items.length > pace.bubbles) items.length = pace.bubbles;

    const len = String(opts.text || '').length;
    let delayMs;
    if (pace) {
      delayMs = Math.round((pace.min + rng() * (pace.max - pace.min)) * 1000);
      if (delayMs < 300) delayMs = 300;
    } else {
      delayMs = Math.round(sp.min + rng() * (sp.max - sp.min) + Math.min(1200, len * 26));
    }
    const gapMs = Math.round(320 + rng() * 280);
    return { items: items, delayMs: delayMs, gapMs: gapMs };
  }
  function planPokeBack(rng, pct) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return rng() * 100 < (pct == null ? 55 : Number(pct));
  }
  function packetOpenDelay(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return Math.round(1200 + rng() * 1700);
  }
  function transferAcceptDelay(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return Math.round(1500 + rng() * 1900);
  }
  function pickBlessing(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return PACKET_BLESS[Math.floor(Math.min(0.999999, Math.max(0, rng())) * PACKET_BLESS.length)];
  }
  function cycleSpeed(cur) {
    const i = SPEED_ORDER.indexOf(cur);
    return SPEED_ORDER[(i + 1) % SPEED_ORDER.length];
  }
  function speedLabel(speed) {
    return (SPEEDS[speed] || SPEEDS.normal).label;
  }

  /* ---------- 动态（QQ 空间风格时间线，确定性生成） ---------- */
  function dayKeyOf(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function fmtZoneTime(at, now) {
    at = Number(at) || 0;
    if (!at) return '';
    now = Number(now) || Date.now();
    const d = new Date(at);
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    const diff = dayDiff(at, now);
    if (diff <= 0) return '今天 ' + hm;
    if (diff === 1) return '昨天 ' + hm;
    if (d.getFullYear() === new Date(now).getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  /* 空间消息提醒：从我的说说里汇总联系人的赞与评论（只读推导，不改数据结构） */
  function zoneExcerptOf(post) {
    const t = String((post && post.text) || '').replace(/\s+/g, ' ').trim();
    if (t) return t.slice(0, 48);
    const imgs = post && Array.isArray(post.imgs) && post.imgs.length ? post.imgs : (post && post.img ? [post.img] : []);
    if (imgs.length || (post && post.shot)) return '[图片]';
    return '一条说说';
  }
  function zoneNotices(doc) {
    const src = doc && typeof doc === 'object' ? doc : {};
    const mine = {};
    (Array.isArray(src.zonePosts) ? src.zonePosts : []).forEach(function (p) {
      if (p && p.id) mine[String(p.id)] = p;
    });
    const out = [];
    const comments = src.zoneComments && typeof src.zoneComments === 'object' ? src.zoneComments : {};
    Object.keys(comments).forEach(function (pid) {
      const p = mine[pid];
      if (!p) return;
      (Array.isArray(comments[pid]) ? comments[pid] : []).forEach(function (c) {
        if (!c || typeof c !== 'object') return;
        const cid = String(c.cid || 'me');
        const text = String(c.text || '').trim();
        if (!text || cid === 'me') return;
        const at = Number(c.at) || 0;
        out.push({
          id: 'c:' + pid + ':' + (c.id || at),
          type: 'comment', cid: cid, pid: pid, text: text.slice(0, 120), at: at,
          excerpt: zoneExcerptOf(p)
        });
      });
    });
    (Array.isArray(src.zonePosts) ? src.zonePosts : []).forEach(function (p) {
      if (!p || !p.id) return;
      const at = Number(p.at) || 0;
      (Array.isArray(p.likers) ? p.likers : []).forEach(function (cid) {
        cid = String(cid || '');
        if (!cid || cid === 'me') return;
        out.push({
          id: 'l:' + p.id + ':' + cid,
          type: 'like', cid: cid, pid: p.id, text: '', at: at,
          excerpt: zoneExcerptOf(p)
        });
      });
    });
    out.sort(function (a, b) {
      return (b.at || 0) - (a.at || 0) || String(b.id).localeCompare(String(a.id));
    });
    return out;
  }
  function zoneNoticeUnread(list, readAt) {
    const r = Math.max(0, Number(readAt) || 0);
    return (Array.isArray(list) ? list : []).filter(function (n) {
      return n && (Number(n.at) || 0) > r;
    }).length;
  }

  return {
    KEY: KEY,
    MAX_MSGS: MAX_MSGS,
    MAX_DRAFT: MAX_DRAFT,
    SPEEDS: SPEEDS,
    SPEED_ORDER: SPEED_ORDER,
    DEFAULT_PREFS: DEFAULT_PREFS,
    REPLY_FALLBACK: REPLY_FALLBACK,
    POKE_FALLBACK: POKE_FALLBACK,
    SIGN_POOL: SIGN_POOL,
    MOOD_PAGES: MOOD_PAGES,
    MOOD_IDS: MOOD_IDS,
    MOOD_CUSTOM_EMOJIS: MOOD_CUSTOM_EMOJIS,
    PACKET_BLESS: PACKET_BLESS,
    clamp: clamp,
    str: str,
    hashStr: hashStr,
    qqOf: qqOf,
    qqOfMe: qqOfMe,
    levelOf: levelOf,
    levelParts: levelParts,
    vipOf: vipOf,
    presenceOf: presenceOf,
    presenceLabel: presenceLabel,
    signOf: signOf,
    contactMeta: contactMeta,
    normMsg: normMsg,
    normThread: normThread,
    normPrefs: normPrefs,
    normMood: normMood,
    normProfile: normProfile,
    normDb: normDb,
    formatAmount: formatAmount,
    previewOf: previewOf,
    fmtListTime: fmtListTime,
    fmtChatTime: fmtChatTime,
    timeGapNeeded: timeGapNeeded,
    isEmojiOnly: isEmojiOnly,
    keywordPath: keywordPath,
    planReply: planReply,
    planPokeBack: planPokeBack,
    packetOpenDelay: packetOpenDelay,
    transferAcceptDelay: transferAcceptDelay,
    pickBlessing: pickBlessing,
    cycleSpeed: cycleSpeed,
    speedLabel: speedLabel,
    dayKeyOf: dayKeyOf,
    fmtZoneTime: fmtZoneTime,
    zoneNotices: zoneNotices,
    zoneNoticeUnread: zoneNoticeUnread
  };
});
