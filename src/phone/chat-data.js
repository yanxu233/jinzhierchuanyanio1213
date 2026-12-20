/* yanio · 聊天数据层（无 UI）：供 TA 的手机读取 / 写回 yanio.chat.v1 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const S = Y.store;
  const C = {};
  let data = null;

  /* 首次访问不预置任何演示消息：聊天记录必须从空白开始 */
  function seedMessages() {
    return [];
  }

  C.seed = function () {
    let id = 'ta', name = '联系人';
    try {
      if (window.Y && Y.contacts && Y.contacts.active) {
        const c = Y.contacts.active();
        if (c && c.id) { id = c.id; name = Y.contacts.name(c.id, 'chat') || c.name || name; }
      }
    } catch (e) {}
    return {
      v: 1,
      profile: { id: id, name: name, me: '用户', status: 'yanio · 在线', avatarImg: '', signature: '今天风有点大。' },
      messages: seedMessages(),
      meta: { seededAt: Date.now(), cardSeeded: true, taFavSeeded: true, used: {}, lastReplyAt: 0, statusAt: Date.now() }
    };
  };

  C.load = function () {
    if (data) return data;
    let raw = S.chat();
    if (!raw || !Array.isArray(raw.messages) || !raw.profile) { raw = C.seed(); S.saveChat(raw); }
    if (!raw.meta) raw.meta = { used: {}, lastReplyAt: 0, statusAt: Date.now() };
    if (!raw.meta.used) raw.meta.used = {};
    if (raw.profile && raw.profile.id === 'ta') {
      let repaired = false;
      if (!raw.profile.name || raw.profile.name === '梦角' || raw.profile.name === '言') { raw.profile.name = '联系人'; repaired = true; }
      /* 默认昵称是「用户」；旧版写死的「序」属于默认值，不是用户改过的名字 */
      if (!raw.profile.me || raw.profile.me === '我' || raw.profile.me === '序') { raw.profile.me = '用户'; repaired = true; }
      if (!raw.profile.status || raw.profile.status === '在专心 · 心情不错') { raw.profile.status = 'yanio · 在线'; repaired = true; }
      if (repaired) S.saveChat(raw);
    }
    /* 迁移标记只翻旗子，不再往会话里注入任何预置消息 */
    if (!raw.meta.cardSeeded) { raw.meta.cardSeeded = true; S.saveChat(raw); }
    if (!raw.meta.taFavSeeded) { raw.meta.taFavSeeded = true; S.saveChat(raw); }
    data = raw;
    return data;
  };

  C.save = function () { if (data) S.saveChat(data); };
  C.reload = function () { data = null; return C.load(); };
  /* 手机、聊天页、桌面共用同一个键：每次改之前先读最新的，
     否则拿旧快照整份写回，会把别处刚发的消息冲掉。 */
  function fresh(){ data = null; return C.load(); }
  C.profile = function () { return C.load().profile; };
  C.messages = function () { return C.load().messages; };

  C.push = function (msg) {
    const d = fresh();
    msg.id = msg.id || U.uid('msg');
    msg.at = msg.at || Date.now();
    d.messages.push(msg);
    C.save();
    return msg;
  };

  C.stats = function () {
    const list = C.messages().filter((m) => m && m.kind !== 'quiet');
    const byDay = {};
    let pics = 0, stickers = 0, voices = 0;
    list.forEach((m) => {
      const k = U.dayKey(m.at);
      byDay[k] = (byDay[k] || 0) + 1;
      if (m.kind === 'pic') pics++;
      if (m.kind === 'sticker') stickers++;
      if (m.kind === 'voice') voices++;
    });
    const days = Object.keys(byDay).length;
    let best = '', bestN = 0;
    Object.keys(byDay).forEach((k) => { if (byDay[k] > bestN) { bestN = byDay[k]; best = k; } });
    return { total: list.length, days, pics, stickers, voices, firstAt: list.length ? list[0].at : 0, lastAt: list.length ? list[list.length - 1].at : 0, busiestDay: best, busiestN: bestN, byDay };
  };

  C.toggleFav = function (id) {
    const m = fresh().messages.find((x) => x.id === id);
    if (!m) return false;
    m.fav = !m.fav;
    C.save();
    return m.fav;
  };

  C.setTaFav = function (id, on, at, by) {
    const m = fresh().messages.find((x) => x.id === id);
    if (!m) return false;
    if (on) {
      m.taFav = m.taFav || at || Date.now();
      if (by) m.taFavBy = by;
    } else {
      delete m.taFav;
      delete m.taFavBy;
    }
    C.save();
    return !!m.taFav;
  };

  C.favorites = function (which) {
    const list = C.messages().filter((m) => {
      if (which === 'me') return !!m.fav;
      if (which === 'ta') return !!m.taFav;
      return !!(m.fav || m.taFav);
    });
    return list.slice().sort((a, b) => b.at - a.at);
  };

  C.deleteMsg = function (id) {
    const d = fresh();
    const i = d.messages.findIndex((m) => m.id === id);
    if (i < 0) return false;
    d.messages.splice(i, 1);
    C.save();
    return true;
  };

  C.milestones = function () {
    const list = C.messages();
    const out = [];
    if (!list.length) return out;
    out.push({ icon: 'chat', title: '第一次聊天', text: U.dateLabel(list[0].at, true) + ' · ' + U.truncate(list[0].text || '[消息]', 34) });
    const firstPic = list.find((m) => m.kind === 'pic');
    if (firstPic) out.push({ icon: 'image', title: '第一张照片', text: U.dateLabel(firstPic.at, true) + ' · ' + (firstPic.text || '你发来一张照片') });
    const firstSticker = list.find((m) => m.kind === 'sticker');
    if (firstSticker) out.push({ icon: 'heart', title: '第一个表情', text: U.dateLabel(firstSticker.at, true) + ' · ' + firstSticker.text });
    const firstVoice = list.find((m) => m.kind === 'voice');
    if (firstVoice) out.push({ icon: 'wave', title: '第一条语音', text: U.dateLabel(firstVoice.at, true) + ' · ' + firstVoice.dur + ' 秒' });
    const fav = list.find((m) => m.fav && m.text);
    if (fav) out.push({ icon: 'starFill', title: '一句被记住的话', text: '「' + U.truncate(fav.text, 38) + '」' });
    out.push({ icon: 'calendar', title: '聊得最多的一天', text: (C.stats().busiestDay || '—') + ' · ' + C.stats().busiestN + ' 条' });
    return out;
  };

  C.clear = function () {
    const p = fresh().profile;
    data = { v: 1, profile: p, messages: [], meta: { used: {}, lastReplyAt: 0, statusAt: Date.now() } };
    C.save();
  };

  /* 桌面 / 聊天页改了聊天记录、头像或兜底库读回时失效缓存：
     手机 iframe 是预热的，不失效就会一直读打开手机那一刻的旧快照 */
  try {
    window.addEventListener('storage', function (e) {
      if (e && e.key === 'yanio.chat.v1') data = null;
    });
    window.addEventListener('yanio-chat-hydrated', function () { data = null; });
    window.addEventListener('yanio:contact-switched', function () { data = null; });
    window.addEventListener('yanio:contacts-changed', function () { data = null; });
  } catch (e) {}

  Y.chat = C;
})();
