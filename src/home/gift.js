/* yanio · 桌面第三页：礼物（小小心意铺）
   - 参考心意集市 / 序字卡商场，但按 yanio 纸白与手作感重新设计：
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
  const CATS = ['花与星', '热乎的', '甜一口', '桌面', '出门', '夜里', '陪伴', '手写', '娱乐'];
  const CAT_ICON = { '花与星': '✨', '热乎的': '♨️', '甜一口': '🍬', '桌面': '🪴', '出门': '🚪', '夜里': '🌙', '陪伴': '🫶', '手写': '✍️', '娱乐': '🎲' };
  const DEFAULT_WALLET = 52000;
  const CUSTOM_MAX = 30;
  const REPLIES = [
    '收到啦，很喜欢。', '谢谢你的礼物，今天心情变好了。', '拆开的时候笑了一下。',
    '放在桌上了，一抬头就能看见。', '这份心意我收下了。', '你也记得照顾自己。',
    '很喜欢，会好好留着。', '刚好是我最近想要的。'
  ];

  const CATALOG = [
    /* 花与星 */
    { id: 'g_flower_1', name: '一小束洋桔梗', emoji: '🌸', fen: 1800, cat: '花与星', wish: '路过花店，觉得这束很衬你' },
    { id: 'g_sunflower', name: '向日葵', emoji: '🌻', fen: 1500, cat: '花与星', wish: '朝着光的方向，替你带了一朵' },
    { id: 'g_star_jar', name: '糖纸星星', emoji: '⭐', fen: 200, cat: '花与星', wish: '折了一罐小星星，这一颗先给你' },
    { id: 'g_moon_piece', name: '一小片月亮', emoji: '🌙', fen: 6600, cat: '花与星', wish: '今晚的月亮很好，分你一小片' },
    { id: 'g_meteor_wish', name: '流星许愿', emoji: '🌠', fen: 8800, cat: '花与星', wish: '刚替你许了个愿，不告诉你内容' },
    { id: 'g_rainbow_candy', name: '彩虹糖纸', emoji: '🌈', fen: 660, cat: '花与星', wish: '把今天的彩虹收进糖纸里' },
    { id: 'g_flower_2', name: '满天星', emoji: '💐', fen: 2600, cat: '花与星', wish: '细碎的一小把，像今天想你的次数' },
    /* 热乎的 */
    { id: 'g_oden', name: '关东煮', emoji: '🍢', fen: 1200, cat: '热乎的', wish: '热汤里挑了你爱吃的几串' },
    { id: 'g_roast_sweet', name: '烤红薯', emoji: '🍠', fen: 880, cat: '热乎的', wish: '掰开一半，最甜的那半给你' },
    { id: 'g_hot_milk', name: '热牛奶', emoji: '🥛', fen: 500, cat: '热乎的', wish: '睡前温了一杯，别熬太晚' },
    { id: 'g_pumpkin_soup', name: '南瓜粥', emoji: '🥣', fen: 800, cat: '热乎的', wish: '熬得糯糯的，趁热喝' },
    { id: 'g_wonton', name: '小馄饨', emoji: '🥟', fen: 1200, cat: '热乎的', wish: '多撒了葱花，汤是热的' },
    { id: 'g_latte', name: '焦糖拿铁', emoji: '☕', fen: 1800, cat: '热乎的', wish: '半糖少冰，像你喜欢的口味' },
    { id: 'g_osmanthus_tea', name: '桂花乌龙', emoji: '🍵', fen: 1400, cat: '热乎的', wish: '闻着就有秋天的味道' },
    { id: 'g_night_noodle', name: '深夜泡面', emoji: '🍜', fen: 660, cat: '热乎的', wish: '加了个蛋，不许嫌弃' },
    /* 甜一口 */
    { id: 'g_strawberry_cake', name: '草莓蛋糕', emoji: '🍰', fen: 2800, cat: '甜一口', wish: '奶油不多，草莓都留给你' },
    { id: 'g_pudding', name: '焦糖布丁', emoji: '🍮', fen: 1200, cat: '甜一口', wish: '第一勺给你，甜的归你' },
    { id: 'g_icecream', name: '海盐冰淇淋', emoji: '🍦', fen: 990, cat: '甜一口', wish: '化了也没关系，快吃' },
    { id: 'g_macaron', name: '马卡龙', emoji: '🧁', fen: 1600, cat: '甜一口', wish: '小小一枚，配茶正好' },
    { id: 'g_chocolate', name: '黑巧克力', emoji: '🍫', fen: 1500, cat: '甜一口', wish: '苦的归我，甜的那半归你' },
    { id: 'g_cotton_candy', name: '棉花糖', emoji: '🍡', fen: 800, cat: '甜一口', wish: '软软的，像你今天说话的语气' },
    { id: 'g_strawberry', name: '一颗草莓', emoji: '🍓', fen: 880, cat: '甜一口', wish: '挑了最红的那一颗' },
    /* 桌面 */
    { id: 'g_desk_lamp', name: '小台灯', emoji: '💡', fen: 6900, cat: '桌面', wish: '夜里留一盏灯给你' },
    { id: 'g_candle', name: '香薰蜡烛', emoji: '🕯️', fen: 3900, cat: '桌面', wish: '点起来的时候，屋子里会软一点' },
    { id: 'g_succulent', name: '小多肉', emoji: '🪴', fen: 2600, cat: '桌面', wish: '好养活，记得偶尔浇点水' },
    { id: 'g_mug', name: '热饮杯', emoji: '🥤', fen: 3200, cat: '桌面', wish: '杯子先到，热饮我替你续' },
    { id: 'g_clock', name: '小闹钟', emoji: '⏰', fen: 4500, cat: '桌面', wish: '叫醒你的任务交给我' },
    { id: 'g_notebook', name: '便签本', emoji: '📒', fen: 1800, cat: '桌面', wish: '第一页已经写好了你的名字' },
    { id: 'g_acrylic', name: '亚克力摆件', emoji: '🖼️', fen: 3900, cat: '桌面', wish: '摆在桌边，抬头就能看见' },
    { id: 'g_earphone', name: '耳机', emoji: '🎧', fen: 12900, cat: '桌面', wish: '一人一只，听同一首歌' },
    /* 出门 */
    { id: 'g_umbrella', name: '晴雨伞', emoji: '☂️', fen: 4500, cat: '出门', wish: '下雨的时候，我替你撑' },
    { id: 'g_ticket', name: '一张车票', emoji: '🎫', fen: 6600, cat: '出门', wish: '下一站，去见你' },
    { id: 'g_movie_ticket', name: '电影票', emoji: '🎬', fen: 3990, cat: '出门', wish: '靠边的两个位置，我买好了' },
    { id: 'g_picnic', name: '野餐垫', emoji: '🧺', fen: 5800, cat: '出门', wish: '周末铺在草地上，带点吃的' },
    { id: 'g_postcard', name: '手写明信片', emoji: '✉️', fen: 660, cat: '出门', wish: '寄往你在的城市' },
    { id: 'g_tote', name: '帆布袋', emoji: '👜', fen: 3900, cat: '出门', wish: '能装下你一天的零碎' },
    { id: 'g_polaroid', name: '拍立得相纸', emoji: '📸', fen: 4500, cat: '出门', wish: '下一张合照，要留好' },
    /* 夜里 */
    { id: 'g_pillow', name: '抱枕', emoji: '🧸', fen: 6800, cat: '夜里', wish: '抱着它，像抱着一点安心' },
    { id: 'g_sleep_mask', name: '遮光眼罩', emoji: '😴', fen: 2200, cat: '夜里', wish: '关灯，今天到这里就好' },
    { id: 'g_night_light', name: '小夜灯', emoji: '🌙', fen: 3500, cat: '夜里', wish: '起夜的时候不刺眼' },
    { id: 'g_warm_eye', name: '热敷眼罩', emoji: '♨️', fen: 2900, cat: '夜里', wish: '看了一天屏幕，歇一歇' },
    { id: 'g_goodnight_kiss', name: '晚安吻', emoji: '💋', fen: 0, cat: '夜里', wish: '轻轻一下，今天圆满' },
    { id: 'g_blanket', name: '小毯子', emoji: '🛌', fen: 9900, cat: '夜里', wish: '夜里凉，盖好' },
    { id: 'g_white_noise', name: '白噪音一晚', emoji: '🎵', fen: 1500, cat: '夜里', wish: '雨声或海浪，你挑' },
    /* 陪伴 */
    { id: 'g_walk', name: '一起散步', emoji: '🚶', fen: 0, cat: '陪伴', wish: '不赶时间，走一小段就好' },
    { id: 'g_hug', name: '抱一下', emoji: '🤗', fen: 0, cat: '陪伴', wish: '隔着世界也抱得到' },
    { id: 'g_dinner', name: '陪你吃饭', emoji: '🍽️', fen: 0, cat: '陪伴', wish: '今天想听你说说这一天' },
    { id: 'g_listen', name: '听你说心事', emoji: '👂', fen: 0, cat: '陪伴', wish: '慢慢讲，我一直在' },
    { id: 'g_story', name: '讲个睡前故事', emoji: '📖', fen: 0, cat: '陪伴', wish: '只讲给你一个人听' },
    { id: 'g_hand', name: '手牵手', emoji: '🤝', fen: 0, cat: '陪伴', wish: '过马路的时候别松开' },
    { id: 'g_sunset', name: '一起看日落', emoji: '🌇', fen: 0, cat: '陪伴', wish: '今天的云很好看，想和你一起看' },
    /* 手写 */
    { id: 'g_letter', name: '一封手写信', emoji: '💌', fen: 0, cat: '手写', wish: '话都写进去了，慢慢看' },
    { id: 'g_sticky', name: '手写便签', emoji: '📝', fen: 0, cat: '手写', wish: '贴在你看得见的地方' },
    { id: 'g_doodle', name: '随手小画', emoji: '🎨', fen: 0, cat: '手写', wish: '画得不好，但只画给你' },
    { id: 'g_quote', name: '读书摘抄', emoji: '📑', fen: 0, cat: '手写', wish: '这一句让我想起你' },
    { id: 'g_wishlist', name: '愿望清单', emoji: '📋', fen: 0, cat: '手写', wish: '把想做的事一件件写下来' },
    { id: 'g_voice_note', name: '晚安语音', emoji: '🎙️', fen: 0, cat: '手写', wish: '听一遍再睡' },
    /* 娱乐 */
    { id: 'g_listen_music', name: '一起听歌', emoji: '🎧', fen: 0, cat: '娱乐', wish: '歌单已经排好，只等你' },
    { id: 'g_ktv', name: '一首 KTV', emoji: '🎤', fen: 1990, cat: '娱乐', wish: '跑调也唱给你听' },
    { id: 'g_game', name: '双人游戏券', emoji: '🎮', fen: 3900, cat: '娱乐', wish: '输的人负责买奶茶' },
    { id: 'g_boardgame', name: '桌游之夜', emoji: '🎲', fen: 5900, cat: '娱乐', wish: '规则我来读，你只管玩' },
    { id: 'g_movie_night', name: '电影之夜', emoji: '🍿', fen: 4900, cat: '娱乐', wish: '爆米花要多放一点' },
    { id: 'g_book_fund', name: '读书基金', emoji: '📚', fen: 5200, cat: '娱乐', wish: '看到喜欢的书就买' },
    { id: 'g_concert', name: '一起看现场', emoji: '🎸', fen: 13140, cat: '娱乐', wish: '等一场我们都喜欢的演出' }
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
      shop: 1,
      needReply: 1
    };
    if (typeof rec.img === 'string' && /^data:image\//i.test(rec.img) && rec.img.length <= 400000) gift.img = rec.img;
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
          source: r.source === 'vchat' ? 'vchat' : 'gift'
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
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(ts) {
    const d = new Date(Number(ts) || 0);
    if (!ts || isNaN(d.getTime())) return '';
    const now = new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return '今天 ' + hm;
    const y = new Date(now.getTime() - 86400000);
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
    return '<span class="' + (cls || 'gfs-art') + '">' + (img ? '<img alt="" src="' + esc(g.img) + '">' : esc((g && g.emoji) || '🎁')) + '</span>';
  }

  /* ---------------- 清理 / 待送达 ---------------- */
  function reconcile() {
    const now = Date.now();
    let changed = false;
    DB.records.forEach(function (r) {
      if (r.from !== 'me' || r.status !== 'pending') return;
      if (!r.openDue || r.openDue > now) return;
      r.status = 'opened';
      r.reply = REPLIES[Math.floor(Math.random() * REPLIES.length)];
      changed = true;
    });
    if (changed) save();
    return changed;
  }

  /* ---------------- UI 状态 ---------------- */
  let rootEl = null;
  let state = {
    tab: 'shop', lastTab: 'shop', q: '', cat: '全部', cid: '', fromBox: '',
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
  function gridHtml() {
    const list = filteredGifts();
    if (!list.length) return '<div class="gfs-empty"><b>没有找到合适的礼物</b><span>换个关键词，或切到其它分类看看。</span></div>';
    return '<div class="gfs-grid">' + list.map(function (g) {
      return '<button type="button" class="gfs-card' + (g.custom ? ' is-custom' : '') + '" data-gf-open="' + esc(g.id) + '" aria-label="' + esc(g.name + ' ' + priceText(g.fen)) + '">' +
        (g.custom ? '<i class="gfs-tag">我的手作</i>' : '') +
        artHtml(g, 'gfs-art') +
        '<b class="gfs-name">' + esc(g.name) + '</b>' +
        '<em class="gfs-price' + (g.fen ? '' : ' free') + '">' + esc(priceText(g.fen)) + '</em>' +
      '</button>';
    }).join('') + '</div>';
  }
  function paintGrid() {
    if (!rootEl) return;
    const box = rootEl.querySelector('#gfs-grid');
    if (box) box.innerHTML = gridHtml();
  }

  function shopHtml() {
    return '<div class="gfs-tools">' +
        '<input class="gfs-search" id="gfs-q" type="search" maxlength="24" placeholder="搜索礼物名称、分类或想说的话" autocomplete="off" aria-label="搜索礼物" value="' + esc(state.q) + '">' +
      '</div>' +
      '<div class="gfs-cats" role="group" aria-label="礼物分类">' +
        ['全部'].concat(CATS).map(function (c) {
          return '<button type="button" class="gfs-cat' + (state.cat === c ? ' on' : '') + '" data-gf-cat="' + esc(c) + '" aria-pressed="' + (state.cat === c ? 'true' : 'false') + '">' +
            (c === '全部' ? '全部' : (CAT_ICON[c] || '') + ' ' + c) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="gfs-grid-wrap" id="gfs-grid">' + gridHtml() + '</div>';
  }

  function customHtml() {
    const rows = DB.myGoods.length ? DB.myGoods.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (g) {
      const gf = customGift(g);
      return '<div class="gfs-mine">' +
        '<button type="button" class="gfs-mine-main" data-gf-open="' + esc(gf.id) + '">' +
          artHtml(gf, 'gfs-art sm') +
          '<span class="gfs-mine-txt"><b>' + esc(g.name) + '</b><em>' + esc((CAT_ICON[g.cat] || '') + ' ' + g.cat + ' · ' + priceText(g.fen)) + '</em><span>' + esc(g.wish || '没有写想说的话') + '</span></span>' +
        '</button>' +
        '<button type="button" class="gfs-del" data-gf-del="' + esc(g.id) + '" aria-label="下架' + esc(g.name) + '">下架</button>' +
      '</div>';
    }).join('') : '<div class="gfs-empty"><b>还没有上架手作</b><span>可以把自己做的小东西、随手画或一句话，上架到小心意铺里送给联系人。</span></div>';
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
      '<button type="button" class="gfs-primary" data-gf="save-custom">上架到小小心意铺</button>' +
    '</div>';
  }

  function detailHtml(g) {
    const contacts = contactsList();
    if (!state.cid || !contacts.some(function (c) { return String(c.id) === String(state.cid); })) {
      const ac = activeCid();
      state.cid = (contacts.some(function (c) { return String(c.id) === ac; }) ? ac : (contacts[0] && contacts[0].id)) || '';
    }
    const noteVal = state.note != null ? state.note : (g.wish || '');
    return '<button type="button" class="gfs-link gfs-detail-back" data-gf="back">‹ 返回小心意铺</button>' +
      '<div class="gfs-detail">' +
        '<div class="gfs-detail-top">' + artHtml(g, 'gfs-art big') +
          '<div class="gfs-detail-info"><span class="gfs-detail-cat">' + esc((CAT_ICON[g.cat] || '') + ' ' + g.cat) + (g.custom ? ' · 我的手作' : '') + '</span>' +
          '<b class="gfs-detail-name">' + esc(g.name) + '</b><em class="gfs-detail-price">' + esc(priceText(g.fen)) + '</em></div></div>' +
        (g.wish ? '<p class="gfs-detail-wish">' + esc(g.wish) + '</p>' : '') +
        '<label class="gfs-field"><span>送给 TA 的留言</span><textarea id="gfs-note" rows="3" maxlength="120" placeholder="写一句想说的话">' + esc(noteVal) + '</textarea></label>' +
        '<div class="gfs-field"><span>选择联系人</span>' +
          (contacts.length
            ? '<div class="gfs-picks">' + contacts.map(function (c) {
                return '<button type="button" class="gfs-chip' + (String(c.id) === String(state.cid) ? ' on' : '') + '" data-gf-cid="' + esc(c.id) + '">' + esc(c.name || '联系人') + '</button>';
              }).join('') + '</div>'
            : '<p class="gfs-hint">桌面通讯录里还没有联系人，先去添加一位再来送礼物吧。</p>') +
        '</div>' +
        '<div class="gfs-detail-foot"><span>我的余额 <b>' + esc(money(DB.wallet.me)) + '</b></span>' +
          (g.fen ? '<span>送出后剩余 <b>' + esc(money(Math.max(0, DB.wallet.me - g.fen))) + '</b></span>' : '<span>这份礼物免费</span>') + '</div>' +
        '<button type="button" class="gfs-primary" data-gf="send"' + (!contacts.length ? ' disabled' : '') + '>送出礼物</button>' +
        '<p class="gfs-hint center">送出后礼物会同步到 vchat 聊天；TA 会在片刻后收下并回一句，金额仅作本机模拟，不会产生真实扣款。</p>' +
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
      return Object.assign({}, r, { source: r.source === 'vchat' ? 'vchat' : '礼物铺' });
    });
    const vc = vchatGifts();
    return own.concat(vc).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function recordCardHtml(r) {
    const mine = r.from === 'me';
    const who = mine ? ('我 → ' + contactName(r.cid)) : (contactName(r.cid) + ' → 我');
    let status = '';
    if (r.source === 'vchat') status = mine ? '已送出' : '已收到';
    else if (mine) status = r.status === 'opened' ? '已送达' : '正在送出…';
    else status = '已收到';
    const art = r.img && /^data:image\//i.test(r.img) ? '<img alt="" src="' + esc(r.img) + '">' : esc(r.emoji || '🎁');
    return '<div class="gfs-rec' + (mine ? '' : ' in') + '">' +
      '<span class="gfs-rec-art">' + art + '</span>' +
      '<span class="gfs-rec-main">' +
        '<b>' + esc(who) + '<i>' + esc(r.source) + '</i></b>' +
        '<em>' + esc(r.name + (r.note ? ' · ' + r.note : '')) + '</em>' +
        '<span class="gfs-rec-meta">' + esc(fmtTime(r.at)) + (r.fen != null ? ' · ' + esc(priceText(r.fen)) : '') + '</span>' +
        (r.reply ? '<p class="gfs-rec-reply">' + esc(contactName(r.cid)) + '：' + esc(r.reply) + '</p>' : '') +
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
        : '<div class="gfs-empty"><b>礼物册还是空的</b><span>去小心意铺挑一件礼物送给联系人，送出的与收到的都会留在这里。</span></div>');
  }

  const BOX_LABEL = { vchat: 'VChat', qchat: 'qchat', chat: '聊天' };
  function boxDeliverText(box, cid, g) {
    if (!box || !g || !H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
    const text = '[礼物] ' + g.name + (g.wish ? ' · ' + g.wish : '');
    try {
      return !!H.chatBox.deliver(box, cid, { text: text, from: 'me', at: Date.now() }, { from: 'me' });
    } catch (e) { return false; }
  }
  function returnToBox(box, cid) {
    const b = BOX_LABEL[box] ? box : 'vchat';
    const id = String(cid || activeCid());
    if (b === 'chat') {
      try {
        if (window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== id) Y.contacts.switchTo(id);
      } catch (e) {}
      try { if (typeof H.closePanel === 'function') H.closePanel(); } catch (e) {}
      try { if (typeof H.openApp === 'function') H.openApp('chat'); } catch (e) {}
      return;
    }
    H._hubAccountTarget = { app: b, cid: id, at: Date.now() };
    if (typeof H.openApp === 'function') H.openApp(b);
  }
  function topHtml() {
    const backVc = state.fromBox
      ? '<button type="button" class="gfs-back-vc" data-gf="back-vchat">‹ 返回 ' + esc(BOX_LABEL[state.fromBox] || '聊天') + ' · 正在送给 ' + esc(contactName(state.cid)) + '</button>'
      : '';
    return backVc + '<div class="gfs-hero">' + H.hero('GIFT SHOP · 小小心意铺', '小小心意铺',
      '挑一件小礼物，写一句想说的话送给联系人。金额按真实人民币显示，仅作本机模拟，不产生真实扣款。') + '</div>' +
      '<button type="button" class="gfs-wallet" data-gf="topup">' +
        '<span class="gfs-wallet-k">我的余额</span><b>' + esc(money(DB.wallet.me)) + '</b><em>充值 ›</em>' +
      '</button>';
  }
  function tabsHtml() {
    const tab = state.tab === 'detail' ? state.lastTab : (state.tab === 'form' ? 'custom' : state.tab);
    const list = [['shop', '礼物铺'], ['custom', '我的手作'], ['records', '礼物册']];
    return '<div class="gfs-tabs" role="group" aria-label="礼物铺页面">' + list.map(function (t) {
      return '<button type="button" class="gfs-tab' + (tab === t[0] ? ' on' : '') + '" data-gf-tab="' + t[0] + '" aria-pressed="' + (tab === t[0] ? 'true' : 'false') + '">' + t[1] + '</button>';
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
    const rec = {
      id: uid('gfr'), cid: String(state.cid), from: 'me', gid: g.id,
      name: g.name, emoji: g.emoji, img: g.img || '', fen: g.fen, cat: g.cat,
      wish: g.wish, note: note, at: now,
      openDue: now + 2600 + Math.random() * 4200,
      status: 'pending', reply: '', source: 'gift'
    };
    DB.records.unshift(rec);
    if (DB.records.length > 240) DB.records.length = 240;
    save();
    const targetCid = String(state.cid);
    const nm = contactName(targetCid);
    const fromBox = state.fromBox;
    if (fromBox === 'vchat') appendVchatGift(rec);
    else if (fromBox === 'qchat' || fromBox === 'chat') boxDeliverText(fromBox, targetCid, g);
    state.tab = 'records';
    state.lastTab = 'records';
    state.recordFilter = 'all';
    state.giftId = '';
    state.note = '';
    if (fromBox) {
      toast('已将「' + g.name + '」送给 ' + nm);
      returnToBox(fromBox, targetCid);
      return;
    }
    paint();
    try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (e) {}
    toast('已将「' + g.name + '」送给 ' + nm);
  }

  /* ---------------- 交互 ---------------- */
  function onClick(e) {
    const t = e.target.closest ? e.target.closest('[data-gf-tab],[data-gf-cat],[data-gf-open],[data-gf],[data-gf-del],[data-gf-cid],[data-gf-filter],[data-gf-topup-ok]') : null;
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
    const cat = t.getAttribute('data-gf-cat');
    if (cat) { state.cat = cat; paint(); return; }
    const open = t.getAttribute('data-gf-open');
    if (open) {
      const g = giftById(open);
      if (!g) return;
      state.lastTab = state.tab === 'detail' ? state.lastTab : state.tab;
      state.tab = 'detail';
      state.giftId = open;
      state.note = g.wish || '';
      if (!state.cid) state.cid = activeCid();
      paint();
      try { if (H.panelBody) H.panelBody.scrollTop = 0; } catch (err) {}
      return;
    }
    const del = t.getAttribute('data-gf-del');
    if (del) {
      const hit = DB.myGoods.filter(function (g) { return g.id === del; })[0];
      if (!hit) return;
      ask('下架这件手作？', '「' + hit.name + '」会从小小心意铺里移除，已送出的礼物记录不受影响。', '下架').then(function (ok) {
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
    if (el.id === 'gfs-q') { state.q = el.value || ''; paintGrid(); return; }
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
    if (from !== 'vchat' && from !== 'qchat' && from !== 'chat') return null;
    const want = String(t.cid || '');
    if (!want) return null;
    if (!contactsList().some(function (c) { return String(c.id) === want; })) return null;
    return { cid: want, box: from };
  }

  function build(root) {
    DB = normalize(readJSON(KEY));
    const tgt = consumeGiftTarget();
    state = {
      tab: 'shop', lastTab: 'shop', q: '', cat: '全部', cid: tgt ? tgt.cid : activeCid(), fromBox: tgt ? tgt.box : '',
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
  });
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (!k || k === KEY || k === VCHAT_KEY) schedule();
  });
  ['yanio:contacts-changed', 'yanio:contact-switched'].forEach(function (ev) { window.addEventListener(ev, schedule); });
  window.addEventListener('yanio:panel-close', closeTopup);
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

  H.register('gift', { title: '礼物', build: build });
})();
