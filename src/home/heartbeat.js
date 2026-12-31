/* yanio · 桌面：心跳（第二页应用）
   - TA 的心跳：沿用查手机「健康」的同一套模型（角色 + 日期做种子，由今天真实互动带动），
     桌面面板里重新设计成「今日心跳 + 最心动一刻 + 双曲线 + 波动记录」；
   - TA 感知的你：联系人根据今天的互动推测用户的心跳，大字显示「TA 认为你的心率」，
     同时给出实际推算与偏差，让「联系人感知用户」有数字可看。
   不写新存储键：只读 yanio.chat.v1 / yanio.glass.home.v1 / yanio.phone.v1.<id> /
   yanio.status.state.v1，同一天刷新稳定，新消息会带来新的波动。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const Y = window.Y || {};
  const U = Y.util || {};
  const RK = Y.recordkit || {};
  const esc = H.esc || function (s) { return String(s == null ? '' : s); };
  const Heart = Y.heart || {
    statusOf: function () { return '平静、放松'; },
    seed: function (s) { return U.hash ? U.hash(String(s)) : 1; }
  };

  const SLOT = 5;               // 基线采样间隔（分钟）
  const HB_MIN = 50;            // 覆盖 TA 心跳 50–160 与感知 50–168 的完整纵轴
  const HB_MAX = 170;

  const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z" fill="currentColor"/></svg>';

  /* 事件小图标（独立一份，桌面入口不加载 shared/art.js） */
  const ICONS = {
    chat: '<path d="M4.6 6.2h14.8v9.6H9.3L4.6 19z"/><path d="M8 10h8M8 12.6h5"/>',
    sms: '<path d="M4.6 5.4h14.8a1.2 1.2 0 0 1 1.2 1.2v9.2a1.2 1.2 0 0 1-1.2 1.2H9.4L4.6 20.4V6.6a1.2 1.2 0 0 1 1.2-1.2z"/>',
    moments: '<path d="M3.2 12.4h3.6l2-6.4 5 13 2-6.6h5"/>',
    call: '<path d="M7.4 3.8 9.8 7l-1.6 2.2c.9 2.1 2.5 3.7 4.6 4.6L15 12.2l3.2 2.4-1.4 3.2c-.5 1.1-1.7 1.6-2.8 1.2C8.5 17.3 4.4 13 2.8 7.8c-.4-1.1.1-2.3 1.2-2.8z"/>',
    phoneMiss: '<path d="M6.2 18 17.8 6.4M6.2 6.4 17.8 18"/>',
    lock: '<rect x="5.4" y="10.2" width="13.2" height="9.4" rx="2"/><path d="M8.4 10V7.6a3.6 3.6 0 0 1 7.2 0V10"/>'
  };
  function evIcon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || ICONS.chat) + '</svg>';
  }

  /* ---------------- 小工具 ---------------- */
  function short(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function preview(m) {
    if (!m) return '';
    if (m.kind === 'pic' || m.kind === 'image') {
      return '[图片]' + (m.text && m.text !== '[图片]' ? ' ' + m.text : '');
    }
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'emoji') return m.text || '[表情]';
    if (m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if (m.kind === 'poke') return '拍了拍你';
    if (m.kind === 'card') return String((m.card && m.card.quote) || m.text || '');
    return String(m.text || '');
  }
  function dayStart(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function beatSec(bpm) {
    return (60 / Math.max(40, Number(bpm) || 68)).toFixed(2) + 's';
  }
  function durText(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    if (!sec) return '未接通';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? m + ' 分' + (s ? ' ' + s + ' 秒' : '') : s + ' 秒';
  }
  function dateText() {
    const d = new Date();
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }
  function clamp(v, a, b) { return U.clamp ? U.clamp(v, a, b) : Math.max(a, Math.min(b, v)); }

  /* ---------------- 同源数据读取 ---------------- */
  function chatDoc() {
    try { if (Y.store && Y.store.chat) return Y.store.chat(); } catch (e) {}
    try { return JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null'); } catch (e) {}
    return null;
  }
  function profile() {
    const d = chatDoc();
    const p = (d && d.profile) || {};
    return {
      id: String(p.id || 'ta'),
      name: String(p.name || '').trim() || '联系人',
      me: String(p.me || '').trim() || '用户'
    };
  }
  function chatMessages() {
    const d = chatDoc();
    return Array.isArray(d && d.messages) ? d.messages : [];
  }
  /* 监视转发 / 梦角手机代发：本质还是你发出去的内容，不该带动你自己的感知心率 */
  function isOwnEcho(m) {
    if (!m) return false;
    if (m.viaPhone) return true;
    if (m.fwd) return true;
    if (String(m.id || '').indexOf('fwd-') === 0) return true;
    return /^【转发 · /.test(String(m.text || ''));
  }
  function homeData() {
    const s = H.S || {};
    return {
      sms: Array.isArray(s.sms) ? s.sms : [],
      calls: Array.isArray(s.calls) ? s.calls : [],
      moments: Array.isArray(s.moments) ? s.moments : []
    };
  }
  function phoneDoc(cid) {
    try { if (Y.store && Y.store.phone) return Y.store.phone(cid); } catch (e) {}
    try { return JSON.parse(localStorage.getItem('yanio.phone.v1.' + cid) || 'null'); } catch (e) {}
    return null;
  }
  /* 和查手机共享层 moments() 同口径：用户自己的动态 + 联系人自己的动态 */
  function commentByContact(c, p) {
    if (!c || !p) return false;
    if (c.byId) return String(c.byId) === String(p.id);
    /* 旧评论没有 byId：只归默认联系人，同名不互认 */
    return String(p.id) === defaultContactId() && String(c.by || '') === String(p.name || '');
  }
  function taMoments(home, p) {
    const ta = p.name, tid = p.id;
    const defId = defaultContactId();
    return (home.moments || []).filter(function (m) {
      if (!m || !m.text) return false;
      if (!m.by) return true;
      /* 有 byId 就只认 byId；旧动态没有 byId 只归默认联系人 */
      if (m.byId) return String(m.byId) === String(tid);
      return String(tid) === defId && String(m.by || '') === ta;
    }).sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
  }
  /* 感知模型只认联系人这一条短信 / 私信会话，不把种子里的其他会话算成 TA */
  function isContactThread(t, ch, p) {
    if (!t) return false;
    let c = null;
    try { if (H.contact) c = H.contact(ch === 'dm' ? 'moments' : 'sms', p && p.id); } catch (e) {}
    const cid = String((c && c.id) || p.id || 'ta');
    const cname = String((c && c.name) || p.name || '').trim();
    const isDm = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
    if (ch === 'dm' && !isDm) return false;
    if (ch === 'sms' && isDm) return false;
    if (String(t.id || '') === (ch === 'dm' ? 'dm-' : 'sms-') + cid) return true;
    /* 已经带了别的联系人 id 的会话绝不能按同名收编；只有旧版无 id 会话才按名字兜底，而且只归默认联系人 */
    const tm = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
    if (tm && tm[1]) {
      try { if (window.Y && Y.contacts && Y.contacts.get && Y.contacts.get(tm[1])) return false; } catch (e) {}
    }
    return cid === defaultContactId() && !!cname && String(t.name || '').trim() === cname;
  }

  function defaultContactId() {
    const list = contactList();
    return list.length ? String(list[0].id) : 'ta';
  }
  function callBelongs(c, p) {
    if (!c) return false;
    if (c.contactId) return String(c.contactId) === String(p.id);
    return String(p.id) === defaultContactId();
  }
  /* ---------------- TA 的心跳模型（与查手机「健康」同源同种子） ---------------- */
  const EV = {
    chat:    { label: '你发来消息',          min: 92, max: 124, tau: 9,  tone: '#c06f6a', ico: 'chat' },
    sms:     { label: '你发来短信',          min: 88, max: 116, tau: 9,  tone: '#7f95a6', ico: 'sms' },
    dm:      { label: '你发来私信',          min: 90, max: 120, tau: 9,  tone: '#8f7fa6', ico: 'moments' },
    call:    { label: '你打来电话',          min: 96, max: 126, tau: 11, tone: '#869878', ico: 'call' },
    missed:  { label: '没接到你的电话',      min: 104, max: 136, tau: 11, tone: '#b08a6a', ico: 'phoneMiss' },
    moment:  { label: '你发了新动态',        min: 80, max: 104, tau: 8,  tone: '#9a8f9f', ico: 'moments' },
    comment: { label: '你评论了 TA 的动态',  min: 86, max: 110, tau: 8,  tone: '#9a8f9f', ico: 'moments' },
    caught:  { label: '察觉到你在翻手机',    min: 128, max: 152, tau: 13, tone: '#bd5f59', ico: 'lock' }
  };

  function buildHeartModel() {
    const p = profile();
    const cid = p.id;
    const home = homeData();
    const msgs = chatMessages();
    const pd = phoneDoc(cid);
    const now = Date.now();
    const start = dayStart(now);
    const today = U.todayKey();
    const nowMin = Math.max(0, Math.min(1440, (now - start) / 60000));
    const nextDay = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1).getTime();
    const inToday = function (ts) {
      ts = Number(ts) || 0;
      return ts >= start && ts <= now + 1500 && ts < nextDay;
    };
    const events = [];

    function add(type, at, detail, uid) {
      const spec = EV[type];
      if (!spec || !at) return;
      at = Number(at);
      if (!inToday(at)) return;
      const rnd = U.rand(Heart.seed(cid + '|' + type + '|' + (uid || '') + '|' + Math.round(at)));
      const bpm = U.randInt(spec.min, spec.max, rnd);
      events.push({
        type: type, label: spec.label, detail: detail || '',
        at: at, bpm: bpm, status: Heart.statusOf(bpm),
        tau: spec.tau, tone: spec.tone, ico: spec.ico
      });
    }

    /* 聊天里「你」发出去的消息（经手机代发 / 转发的回声不算） */
    msgs.forEach(function (m) {
      if (!m || m.from !== 'me' || isOwnEcho(m) || !inToday(m.at)) return;
      add('chat', m.at, short(preview(m), 20), m.id || '');
    });

    /* 短信 / 动态私信里「你」发出去的消息：只算联系人这条会话 */
    home.sms.forEach(function (t) {
      if (!t || !Array.isArray(t.msgs)) return;
      const isDm = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
      const ch = isDm ? 'dm' : 'sms';
      if (!isContactThread(t, ch, p)) return;
      t.msgs.forEach(function (m, i) {
        if (!m || m.from !== 'me' || isOwnEcho(m) || !inToday(m.at)) return;
        add(ch, m.at, short(preview(m), 20), (m.id || i) + '');
      });
    });

    /* 桌面通话记录：在 TA 这边都是你打过来的 */
    home.calls.forEach(function (c) {
      if (!c || !inToday(c.at) || !callBelongs(c, p)) return;
      const missed = !Number(c.sec);
      const detail = (c.mode === 'video' ? '视频通话' : '语音通话') +
        (missed ? '' : ' · ' + durText(c.sec));
      add(missed ? 'missed' : 'call', c.at, detail, c.id || ('hc-' + c.at));
    });

    /* 动态：你发的帖子 + 你在 TA 帖子下的评论 */
    taMoments(home, p).forEach(function (m, mi) {
      if (!m) return;
      if (!m.by && inToday(m.at)) {
        add('moment', m.at, short(m.text || '一条动态', 20), m.id || ('m' + mi));
      }
      (Array.isArray(m.comments) ? m.comments : []).forEach(function (c, ci) {
        if (!c || !c.me || !inToday(c.at)) return;
        add('comment', c.at, short(c.text || '', 20), (m.id || ('m' + mi)) + '-' + ci);
      });
    });

    /* 偷看手机被察觉 */
    if (pd && pd.caught && pd.caught.day === today && inToday(pd.caught.at)) {
      add('caught', pd.caught.at, '手机被人动过', 'caught-' + (pd.caught.n || 1));
    }

    events.sort(function (a, b) { return a.at - b.at; });

    /* 静息基线：角色 + 日期做种子，同一天刷新不变 */
    const rnd = U.rand(Heart.seed(cid + '|heart|' + today));
    const slots = Math.round(1440 / SLOT);
    const base = new Array(slots + 1);
    for (let i = 0; i <= slots; i++) {
      const min = i * SLOT;
      const wave = Math.sin(((min - 300) / 1440) * Math.PI * 2) * 4.2 +
        Math.sin(((min - 60) / 720) * Math.PI * 2) * 1.3;
      const rest = 67 + wave + (rnd() * 4 - 2);
      base[i] = Math.max(56, Math.min(84, rest));
    }
    function baseAt(min) {
      const x = Math.max(0, Math.min(1440, min)) / SLOT;
      const i = Math.min(slots - 1, Math.floor(x));
      const f = x - i;
      return base[i] * (1 - f) + base[i + 1] * f;
    }

    /* 事件抬升 + 指数回落：同一时刻只取最强的一次抬升，不把多条消息线性叠加
       （叠加上限会把整条曲线和「此刻」长期顶到 160，也会高过事件记录里写的 BPM） */
    function valueAt(min) {
      let lift = 0;
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const em = (ev.at - start) / 60000;
        if (min < em) continue;
        const dMin = min - em;
        if (dMin > ev.tau * 7) continue;
        const peak = Math.max(0, ev.bpm - baseAt(em));
        const add = peak * Math.exp(-dMin / ev.tau);
        if (add > lift) lift = add;
      }
      return Math.min(160, Math.max(50, baseAt(min) + lift));
    }

    /* 曲线只画到今天此刻；事件时间点也单独取样，峰值不会被 5 分钟间隔抹平 */
    const minSet = {};
    for (let m = 0; m <= nowMin; m += SLOT) minSet[Math.round(m)] = 1;
    minSet[Math.round(nowMin)] = 1;
    events.forEach(function (ev) {
      const em = (ev.at - start) / 60000;
      if (em >= 0 && em <= nowMin + 0.5) minSet[Math.round(em)] = 1;
    });
    const mins = Object.keys(minSet).map(Number).sort(function (a, b) { return a - b; });
    if (!mins.length) mins.push(0);
    if (mins.length === 1) mins.push(Math.max(1, Math.round(nowMin)));
    const points = mins.map(function (min) { return { min: min, bpm: Math.round(valueAt(min)) }; });

    const curBpm = clamp(Math.round(valueAt(nowMin)), 50, 160);
    let peak = curBpm;
    points.forEach(function (pt) { if (pt.bpm > peak) peak = pt.bpm; });
    let sum = 0, cnt = 0;
    const lastSlot = Math.max(0, Math.floor(nowMin / SLOT));
    for (let i = 0; i <= lastSlot; i++) { sum += base[i]; cnt++; }
    const resting = Math.round(cnt ? sum / cnt : base[0]);

    return {
      now: now, start: start, today: today, cid: cid, p: p, nowMin: nowMin,
      events: events, points: points,
      current: { bpm: curBpm, status: Heart.statusOf(curBpm) },
      resting: resting, peak: peak, count: events.length
    };
  }

  /* ---------------- TA 感知的你：联系人对用户心率的推测 ----------------
     机制和 TA 的心跳一样：只由「对方」的动作带动。
     TA 的心跳跟着你发来的消息 / 电话 / 动态走；你的心跳（TA 感知）跟着 TA 发来的消息、
     短信、私信和 TA 的动态 / 评论走，自己发的消息不作为触发事件。
     actual 也由同一组 TA 动作推算，TA 的感知在 actual 上再叠一份稳定的「滤镜」偏差。 */
  const ME_EV = {
    chat:    { label: 'TA 发来消息',           min: 78, max: 102, tau: 8,  bias: [4, 14], tone: '#c06f6a', ico: 'chat' },
    sms:     { label: 'TA 发来短信',           min: 76, max: 98,  tau: 8,  bias: [3, 12], tone: '#7f95a6', ico: 'sms' },
    dm:      { label: 'TA 发来私信',           min: 78, max: 102, tau: 8,  bias: [4, 14], tone: '#8f7fa6', ico: 'moments' },
    call:    { label: 'TA 打来电话',           min: 84, max: 108, tau: 10, bias: [4, 12], tone: '#869878', ico: 'call' },
    missed:  { label: '没接到 TA 的电话',      min: 90, max: 116, tau: 10, bias: [4, 12], tone: '#b08a6a', ico: 'phoneMiss' },
    moment:  { label: 'TA 发了新动态',         min: 74, max: 96,  tau: 7,  bias: [2, 10], tone: '#9a8f9f', ico: 'moments' },
    comment: { label: 'TA 评论了你的动态',     min: 80, max: 104, tau: 7,  bias: [4, 12], tone: '#9a8f9f', ico: 'moments' },
    caught:  { label: '偷看手机被 TA 察觉',    min: 112, max: 136, tau: 12, bias: [-2, 8], tone: '#bd5f59', ico: 'lock' }
  };

  function senseStatus(bpm) {
    const n = clamp(Math.round(Number(bpm) || 68), 40, 200);
    if (n <= 72) return '很安稳，应该正放松地待着';
    if (n <= 88) return '挺平稳的，像平常一样';
    if (n <= 104) return '好像有点心动，是不是在想我';
    if (n <= 120) return '心跳明显快了，藏不住啦';
    if (n <= 136) return '好像有点紧张，发生什么了吗';
    if (n <= 150) return '激动得厉害，我有点担心';
    return '快得离谱，一定激动坏了吧';
  }
  function senseBrief(bpm) {
    const n = clamp(Math.round(Number(bpm) || 68), 40, 200);
    if (n <= 72) return '很安稳';
    if (n <= 88) return '挺平稳';
    if (n <= 104) return '有点心动';
    if (n <= 120) return '明显心动';
    if (n <= 136) return '有点紧张';
    if (n <= 150) return '很激动';
    return '激动坏了';
  }
  function deltaText(delta) {
    delta = Math.round(Number(delta) || 0);
    if (!delta) return '和实际几乎一样';
    return delta > 0 ? 'TA 多估了 ' + delta + ' BPM' : 'TA 少估了 ' + Math.abs(delta) + ' BPM';
  }

  function buildSenseModel() {
    const p = profile();
    const cid = p.id;
    const home = homeData();
    const msgs = chatMessages();
    const pd = phoneDoc(cid);
    const now = Date.now();
    const start = dayStart(now);
    const today = U.todayKey();
    const nowMin = Math.max(0, Math.min(1440, (now - start) / 60000));
    const nextDay = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1).getTime();
    const inToday = function (ts) {
      ts = Number(ts) || 0;
      return ts >= start && ts <= now + 1500 && ts < nextDay;
    };
    const events = [];

    function add(type, at, detail, uid, label) {
      const spec = ME_EV[type];
      if (!spec || !at) return;
      at = Number(at);
      if (!inToday(at)) return;
      const rnd = U.rand(Heart.seed(cid + '|sense|' + type + '|' + (uid || '') + '|' + Math.round(at)));
      const real = U.randInt(spec.min, spec.max, rnd);
      const bias = U.randInt(spec.bias[0], spec.bias[1], rnd);
      const bpm = clamp(Math.round(real + bias), 56, 168);
      events.push({
        type: type, label: label || spec.label, detail: detail || '',
        at: at, bpm: bpm, real: real, bias: bpm - real,
        brief: senseBrief(bpm), status: senseStatus(bpm),
        tau: spec.tau, tone: spec.tone, ico: spec.ico
      });
    }

    /* 聊天：只取 TA 发来的消息（和 TA 的心跳只取你发来的消息同一个口径） */
    msgs.forEach(function (m, i) {
      if (!m || m.from !== 'ta' || isOwnEcho(m) || !inToday(m.at)) return;
      add('chat', m.at, short(preview(m), 20), m.id || ('tc' + i));
    });

    /* 短信 / 私信：只看联系人这条会话里 TA 发来的 */
    home.sms.forEach(function (t) {
      if (!t || !Array.isArray(t.msgs)) return;
      const isDm = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
      const ch = isDm ? 'dm' : 'sms';
      if (!isContactThread(t, ch, p)) return;
      t.msgs.forEach(function (m, i) {
        if (!m || m.from !== 'them' || isOwnEcho(m) || !inToday(m.at)) return;
        add(ch, m.at, short(preview(m), 20), (m.id || i) + '');
      });
    });

    /* 通话：桌面的拨打记录都是你打给 TA 的，只有明确是 TA 呼入的才带动你的心跳 */
    home.calls.forEach(function (c) {
      if (!c || !inToday(c.at) || c.type !== 'in' || !callBelongs(c, p)) return;
      const missed = !Number(c.sec);
      const detail = (c.mode === 'video' ? '视频通话' : '语音通话') +
        (missed ? '' : ' · ' + durText(c.sec));
      add(missed ? 'missed' : 'call', c.at, detail, c.id || '');
    });

    /* 动态：TA 发的帖子 + TA 的评论 / 回复；用户端已软隐藏的 TA 动态不参与 */
    taMoments(home, p).forEach(function (m, mi) {
      if (!m) return;
      if (m.by && m.hidden) return;
      if (m.by && inToday(m.at)) {
        add('moment', m.at, short(m.text || '一条动态', 20), m.id || ('m' + mi));
      }
      (Array.isArray(m.comments) ? m.comments : []).forEach(function (c, ci) {
        if (!c || !c.by || c.me || !inToday(c.at) || !commentByContact(c, p)) return;
        add('comment', c.at, short(c.text || '', 20), (m.id || ('m' + mi)) + '-' + ci,
          c.to ? 'TA 回复了你的评论' : (m.by ? 'TA 评论了自己的动态' : 'TA 评论了你的动态'));
      });
    });

    /* 偷看手机被察觉 */
    if (pd && pd.caught && pd.caught.day === today && inToday(pd.caught.at)) {
      add('caught', pd.caught.at, '手机被翻了一下', 'caught-' + (pd.caught.n || 1));
    }

    events.sort(function (a, b) { return a.at - b.at; });

    /* 你的静息基线：种子换成「我」 */
    const rnd = U.rand(Heart.seed(cid + '|me|heart|' + today));
    const slots = Math.round(1440 / SLOT);
    const base = new Array(slots + 1);
    for (let i = 0; i <= slots; i++) {
      const min = i * SLOT;
      const wave = Math.sin(((min - 300) / 1440) * Math.PI * 2) * 4.2 +
        Math.sin(((min - 60) / 720) * Math.PI * 2) * 1.3;
      const rest = 67 + wave + (rnd() * 4 - 2);
      base[i] = Math.max(56, Math.min(84, rest));
    }
    function baseAt(min) {
      const x = Math.max(0, Math.min(1440, min)) / SLOT;
      const i = Math.min(slots - 1, Math.floor(x));
      const f = x - i;
      return base[i] * (1 - f) + base[i + 1] * f;
    }

    /* TA 的感知基线：在你实际静息上再加一层稳定的「滤镜」 */
    const biasRnd = U.rand(Heart.seed(cid + '|sense-bias|' + today));
    const baseBias = U.randInt(2, 8, biasRnd);
    const baseSense = base.map(function (v) { return Math.min(96, v + baseBias); });
    function baseSenseAt(min) {
      const x = Math.max(0, Math.min(1440, min)) / SLOT;
      const i = Math.min(slots - 1, Math.floor(x));
      const f = x - i;
      return baseSense[i] * (1 - f) + baseSense[i + 1] * f;
    }

    function valueAt(min, kind) {
      const isReal = kind === 'real';
      const baseFn = isReal ? baseAt : baseSenseAt;
      const key = isReal ? 'real' : 'bpm';
      let lift = 0;
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const em = (ev.at - start) / 60000;
        if (min < em) continue;
        const dMin = min - em;
        if (dMin > ev.tau * 7) continue;
        const peak = Math.max(0, ev[key] - baseFn(em));
        const add = peak * Math.exp(-dMin / ev.tau);
        if (add > lift) lift = add;
      }
      const v = baseFn(min) + lift;
      return isReal ? Math.min(160, Math.max(50, v)) : Math.min(168, Math.max(50, v));
    }

    const minSet = {};
    for (let m = 0; m <= nowMin; m += SLOT) minSet[Math.round(m)] = 1;
    minSet[Math.round(nowMin)] = 1;
    events.forEach(function (ev) {
      const em = (ev.at - start) / 60000;
      if (em >= 0 && em <= nowMin + 0.5) minSet[Math.round(em)] = 1;
    });
    const mins = Object.keys(minSet).map(Number).sort(function (a, b) { return a - b; });
    if (!mins.length) mins.push(0);
    if (mins.length === 1) mins.push(Math.max(1, Math.round(nowMin)));
    const points = mins.map(function (min) {
      return {
        min: min,
        bpm: Math.round(valueAt(min, 'sense')),
        real: Math.round(valueAt(min, 'real'))
      };
    });

    const curSense = clamp(Math.round(valueAt(nowMin, 'sense')), 50, 168);
    const curReal = clamp(Math.round(valueAt(nowMin, 'real')), 50, 160);
    let peak = curSense;
    points.forEach(function (pt) { if (pt.bpm > peak) peak = pt.bpm; });
    let sum = 0, cnt = 0;
    const lastSlot = Math.max(0, Math.floor(nowMin / SLOT));
    for (let i = 0; i <= lastSlot; i++) { sum += baseSense[i]; cnt++; }
    const resting = Math.round(cnt ? sum / cnt : baseSense[0]);

    return {
      now: now, start: start, today: today, cid: cid, p: p, nowMin: nowMin,
      events: events, points: points, baseBias: baseBias,
      current: {
        bpm: curSense, status: senseStatus(curSense), brief: senseBrief(curSense),
        real: curReal, delta: curSense - curReal
      },
      resting: resting, peak: peak, count: events.length
    };
  }

  /* ---------------- 渲染 ---------------- */
  function chartSvg(m, mode) {
    const W = 320, HT = 118, PT = 10, PB = 14;
    const x = function (min) { return (Math.max(0, Math.min(1440, min)) / 1440) * W; };
    const y = function (bpm) {
      const v = Math.max(HB_MIN, Math.min(HB_MAX, bpm));
      return PT + (1 - (v - HB_MIN) / (HB_MAX - HB_MIN)) * (HT - PT - PB);
    };
    const pathOf = function (getter) {
      return m.points.map(function (p, i) {
        return (i ? 'L' : 'M') + x(p.min).toFixed(1) + ' ' + y(getter(p)).toFixed(1);
      }).join(' ');
    };
    const line = pathOf(function (p) { return p.bpm; });
    const first = m.points[0] || { min: 0 };
    const last = m.points[m.points.length - 1] || { min: 0 };
    const area = line + ' L' + x(last.min).toFixed(1) + ' ' + HT + ' L' + x(first.min).toFixed(1) + ' ' + HT + ' Z';
    const grad = 'hb-grad-' + mode;
    const color = mode === 'sense' ? '#b06887' : '#c06f6a';
    const dots = m.events.map(function (ev) {
      const em = (ev.at - m.start) / 60000;
      if (em < 0 || em > m.nowMin + 1) return '';
      return '<circle cx="' + x(em).toFixed(1) + '" cy="' + y(ev.bpm).toFixed(1) + '" r="2.7" fill="' + ev.tone + '" stroke="var(--paper)" stroke-width="1.3"></circle>';
    }).join('');
    const nowX = x(m.nowMin).toFixed(1);
    const curY = y(m.current.bpm).toFixed(1);
    let realLine = '';
    if (mode === 'sense') {
      realLine = '<path d="' + pathOf(function (p) { return p.real; }) + '" fill="none" stroke="#95a0ad" stroke-width="1.3" stroke-dasharray="3 3.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity=".8"/>';
    }
    const label = mode === 'sense'
      ? 'TA 认为的今日心率曲线，此刻 ' + m.current.bpm + ' BPM'
      : 'TA 的今日心率曲线，此刻 ' + m.current.bpm + ' BPM';
    return '<svg class="hb-chart hb-chart-' + mode + '" viewBox="0 0 ' + W + ' ' + HT + '" preserveAspectRatio="none" role="img" aria-label="' + label + '">' +
      '<defs><linearGradient id="' + grad + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="' + color + '" stop-opacity=".22"/>' +
        '<stop offset="1" stop-color="' + color + '" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#' + grad + ')"/>' +
      realLine +
      '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
      dots +
      '<line x1="' + nowX + '" y1="' + PT + '" x2="' + nowX + '" y2="' + (HT - PB) + '" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="2 3"/>' +
      '<circle cx="' + nowX + '" cy="' + curY + '" r="3.5" fill="var(--paper)" stroke="' + color + '" stroke-width="2"/>' +
    '</svg>';
  }
  function axisHtml() {
    return '<div class="hb-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>';
  }
  function secHead(title, meta) {
    return '<div class="hb-sec-head"><b>' + esc(title) + '</b><em>' + esc(meta) + '</em></div>';
  }
  function statsHtml(items) {
    return '<div class="hb-stats">' + items.map(function (it) {
      return '<div><span>' + esc(it[0]) + '</span><b>' + esc(it[1]) +
        (it[2] ? '<small>' + esc(it[2]) + '</small>' : '') + '</b></div>';
    }).join('') + '</div>';
  }
  function peakEvent(events) {
    let best = null;
    events.forEach(function (ev) { if (!best || ev.bpm >= best.bpm) best = ev; });
    return best;
  }
  function evRow(label, tone, ico, sub, time, bpm) {
    return '<div class="hb-ev">' +
      '<span class="hb-ev-ico" style="color:' + tone + ';background:color-mix(in srgb,' + tone + ' 13%,transparent)">' + evIcon(ico) + '</span>' +
      '<div class="hb-ev-main"><b>' + esc(label) + '</b><span>' + esc(sub) + '</span></div>' +
      '<div class="hb-ev-side"><time>' + esc(time) + '</time><em style="color:' + tone + '">' + bpm + '<small> BPM</small></em></div>' +
    '</div>';
  }
  function emptyBlock(title, sub) {
    return '<div class="hb-empty"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>';
  }

  function taHeroHtml(m) {
    const beat = beatSec(m.current.bpm);
    return '<div class="hb-hero">' +
      '<div class="hb-hero-main">' +
        '<span class="hb-heart" style="--beat:' + beat + '" aria-hidden="true">' + HEART_SVG + '</span>' +
        '<div class="hb-num"><b>' + m.current.bpm + '</b><i>BPM</i></div>' +
      '</div>' +
      '<div class="hb-hero-side">' +
        '<span class="hb-chip">' + esc(m.current.status) + '</span>' +
        '<span class="hb-sub">' + esc(m.p.name) + ' 此刻 · 心跳间隔 ' + beat + '</span>' +
      '</div>' +
    '</div>';
  }
  function senseHeroHtml(s) {
    const beat = beatSec(s.current.bpm);
    return '<div class="hb-hero">' +
      '<div class="hb-hero-main">' +
        '<span class="hb-heart hb-heart-rose" style="--beat:' + beat + '" aria-hidden="true">' + HEART_SVG + '</span>' +
        '<div class="hb-num"><b>' + s.current.bpm + '</b><i>BPM</i></div>' +
      '</div>' +
      '<div class="hb-hero-side">' +
        '<span class="hb-chip hb-chip-rose">TA 觉得你 · ' + esc(s.current.brief) + '</span>' +
        '<span class="hb-quote">“' + esc(s.current.status) + '”</span>' +
        '<span class="hb-compare">实际约 <b>' + s.current.real + '</b> BPM · ' + esc(deltaText(s.current.delta)) + '</span>' +
      '</div>' +
    '</div>';
  }

  function taInsightHtml(m) {
    const ev = peakEvent(m.events);
    if (!ev) {
      return '<section class="hb-insight hb-insight-empty">' +
        '<span class="hb-insight-k">最心动的一刻</span>' +
        '<p>今天还没有特别的波动，安静得像没有风。</p>' +
      '</section>';
    }
    return '<section class="hb-insight">' +
      '<span class="hb-insight-k">最心动的一刻</span>' +
      '<div class="hb-insight-row">' +
        '<span class="hb-ev-ico" style="color:' + ev.tone + ';background:color-mix(in srgb,' + ev.tone + ' 14%,transparent)">' + evIcon(ev.ico) + '</span>' +
        '<div class="hb-insight-main"><b>' + esc(ev.label) + '</b><span>' + esc((ev.detail ? ev.detail + ' · ' : '') + U.hm(ev.at)) + '</span></div>' +
        '<em style="color:' + ev.tone + '">' + ev.bpm + '<small> BPM</small></em>' +
      '</div>' +
    '</section>';
  }
  function senseInsightHtml(s) {
    const ev = peakEvent(s.events);
    if (!ev) {
      return '<section class="hb-insight hb-insight-empty">' +
        '<span class="hb-insight-k">TA 觉得你最心动的一刻</span>' +
        '<p>TA 还没什么动静，等 TA 给你发条消息，就能听到你的心跳。</p>' +
      '</section>';
    }
    return '<section class="hb-insight hb-insight-sense">' +
      '<span class="hb-insight-k">TA 觉得你最心动的一刻</span>' +
      '<div class="hb-insight-row">' +
        '<span class="hb-ev-ico" style="color:' + ev.tone + ';background:color-mix(in srgb,' + ev.tone + ' 14%,transparent)">' + evIcon(ev.ico) + '</span>' +
        '<div class="hb-insight-main"><b>' + esc(ev.label) + '</b><span>' + esc((ev.detail ? ev.detail + ' · ' : '') + '实际 ' + ev.real + ' BPM · ' + U.hm(ev.at)) + '</span></div>' +
        '<em style="color:#b06887">' + ev.bpm + '<small> BPM</small></em>' +
      '</div>' +
    '</section>';
  }

  function hbEvFields(ev, mode) {
    const desc = mode === 'sense'
      ? ((ev.detail ? ev.detail + ' · ' : '') + '实际 ' + ev.real + ' · ' + (ev.brief || ''))
      : ((ev.detail ? ev.detail + ' · ' : '') + (ev.status || ''));
    return [ev.label || '', desc, String(ev.bpm || '') + ' BPM', String(ev.real || ''),
      U.hm(ev.at), RK.dayLabel ? RK.dayLabel(ev.at) : ''];
  }
  function hbEvFilter(events, mode) {
    return RK.filter(events || [], {
      state: hbState,
      ts: function (ev) { return ev.at; },
      fields: function (ev) { return hbEvFields(ev, mode); }
    }).list;
  }
  function hbEventsBody(events, mode, filtered) {
    if (!filtered.length) {
      return RK.stateHasFilter(hbState)
        ? '<div class="rk-empty">没有匹配的波动记录。</div>'
        : '<div class="rk-empty">今天还没有波动记录。</div>';
    }
    const parsed = RK.parseQuery(hbState.query);
    const groups = RK.groups(filtered, { ts: function (ev) { return ev.at; }, state: hbState });
    return RK.groupsHtml(groups, {
      state: hbState,
      dayItemsClass: 'hb-ev-list',
      renderItem: function (ev) {
        const parsedRow = parsed;
        const label = parsedRow ? RK.highlight(ev.label || '', parsedRow) : esc(ev.label || '');
        const desc = mode === 'sense'
          ? ((ev.detail ? ev.detail + ' · ' : '') + '实际 ' + ev.real + ' · ' + (ev.brief || ''))
          : ((ev.detail ? ev.detail + ' · ' : '') + (ev.status || ''));
        const hiDesc = parsedRow ? RK.highlight(desc, parsedRow) : esc(desc);
        return '<div class="hb-ev">' +
          '<span class="hb-ev-ico" style="color:' + ev.tone + ';background:color-mix(in srgb,' + ev.tone + ' 13%,transparent)">' + evIcon(ev.ico) + '</span>' +
          '<div class="hb-ev-main"><b>' + label + '</b><span>' + hiDesc + '</span></div>' +
          '<div class="hb-ev-side"><time>' + esc(U.hm(ev.at)) + '</time><em style="color:' + ev.tone + '">' + ev.bpm + '<small> BPM</small></em></div>' +
        '</div>';
      }
    });
  }
  function hbEventsSection(events, mode, emptyTitle, emptySub) {
    events = events || [];
    if (!events.length) return emptyBlock(emptyTitle, emptySub);
    const filtered = hbEvFilter(events, mode);
    return RK.barHtml({
      id: 'hb-q',
      state: hbState,
      total: events.length,
      shown: filtered.length,
      dateRange: false,
      placeholder: '搜波动、时间或 BPM… 多词/“短语”/-排除'
    }) + '<div id="hb-ev-body">' + hbEventsBody(events, mode, filtered) + '</div>';
  }
  function taEventsHtml(m) {
    return hbEventsSection(m.events, 'ta', '今天还很安静', '你给 TA 发消息、打电话或发动态，这里会记下 TA 的心跳变化。');
  }
  function senseEventsHtml(s) {
    return hbEventsSection(s.events, 'sense', 'TA 还没感知到波动', '等 TA 给你发消息、发动态或评论你，TA 就能隔着屏幕感觉到你的心跳。');
  }
  function refreshHbEvents() {
    if (!appRoot) return;
    const m = hbCache.m, s = hbCache.s;
    if (!m || !s) return;
    const events = activeTab === 'sense' ? (s.events || []) : (m.events || []);
    const mode = activeTab === 'sense' ? 'sense' : 'ta';
    const filtered = hbEvFilter(events, mode);
    const box = appRoot.querySelector('#hb-ev-body');
    if (box) box.innerHTML = hbEventsBody(events, mode, filtered);
    const cnt = appRoot.querySelector('.hb-events [data-rk-count]');
    if (cnt) cnt.textContent = RK.countText(filtered.length, events.length, RK.stateHasFilter(hbState));
  }

  function chartCardHtml(m, mode) {
    const legend = mode === 'sense'
      ? '<div class="hb-legend"><span><i class="hb-lg hb-lg-sense"></i>TA 认为的</span><span><i class="hb-lg hb-lg-real"></i>实际推算</span></div>'
      : '';
    return '<section class="hb-card hb-card-chart">' +
      secHead(mode === 'sense' ? 'TA 的感知曲线' : '今日心率曲线', '24 小时') +
      '<div class="hb-chart-wrap">' + chartSvg(m, mode) + axisHtml() + '</div>' +
      legend +
    '</section>';
  }

  function taView(m) {
    return '<section class="hb-card hb-card-ta">' +
      '<div class="hb-card-top"><span>今日心跳 · ' + esc(dateText()) + '</span><span class="hb-live"><i></i>实时</span></div>' +
      taHeroHtml(m) +
      statsHtml([
        ['静息', m.resting, ' BPM'],
        ['今日峰值', m.peak, ' BPM'],
        ['互动', m.count, ' 次']
      ]) +
    '</section>' +
    taInsightHtml(m) +
    chartCardHtml(m, 'ta') +
    '<section class="hb-events">' +
      secHead('今天的波动', m.count ? m.count + ' 次' : '平静') +
      taEventsHtml(m) +
    '</section>' +
    '<p class="hb-note">TA 的心跳跟着今天的聊天、短信、私信、通话和动态变化；和查手机「健康」同一套模型，同一天刷新结果不变。</p>';
  }
  function senseView(s) {
    return '<section class="hb-card hb-card-sense">' +
      '<div class="hb-card-top"><span>TA 感知到的你 · ' + esc(dateText()) + '</span><span class="hb-live hb-live-rose"><i></i>感知中</span></div>' +
      senseHeroHtml(s) +
      statsHtml([
        ['TA 猜的静息', s.resting, ' BPM'],
        ['TA 猜的峰值', s.peak, ' BPM'],
        ['感知波动', s.count, ' 次']
      ]) +
    '</section>' +
    senseInsightHtml(s) +
    chartCardHtml(s, 'sense') +
    '<section class="hb-events">' +
      secHead('TA 的感知记录', s.count ? s.count + ' 次' : '安静') +
      senseEventsHtml(s) +
    '</section>' +
    '<p class="hb-note">数字是 TA 根据自己发给你的消息、短信、私信，以及 TA 的动态和评论对你的心率做的推测——' +
      '机制和 TA 的心跳一样，只是把视角换成了你；' + esc(s.p.name) +
      '总把你估得比实际更心动一点。同一天刷新结果不变，TA 的新消息会带来新的感知。</p>';
  }

  function tabsHtml(tab, m, s) {
    function one(key, label, bpm) {
      const on = tab === key;
      return '<button type="button" role="tab" id="hb-tab-' + key + '" aria-selected="' + (on ? 'true' : 'false') +
        '" aria-controls="hb-view" class="hb-tab' + (on ? ' on' : '') + '" data-hb-tab="' + key + '">' +
        '<span>' + label + '</span><b>' + bpm + '<i>BPM</i></b>' +
      '</button>';
    }
    return '<div class="hb-tabs" role="tablist" aria-label="心跳视图">' +
      one('ta', 'TA 的心跳', m.current.bpm) +
      one('sense', 'TA 感知的你', s.current.bpm) +
    '</div>';
  }

  function contactList() {
    try { return (window.Y && window.Y.contacts && window.Y.contacts.list) ? (window.Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactBarHtml() {
    const list = contactList();
    if (list.length < 2) return '';
    let cur = 'ta';
    try { if (window.Y && window.Y.contacts && window.Y.contacts.activeId) cur = String(window.Y.contacts.activeId() || 'ta'); } catch (e) {}
    const chips = list.map(function (c) {
      let nm = c.name || c.id || '联系人';
      try { if (window.Y && window.Y.contacts && window.Y.contacts.name) nm = window.Y.contacts.name(c.id, 'sms') || nm; } catch (e) {}
      return '<button type="button" class="contact-switch-chip' + (c.id === cur ? ' on' : '') + '" data-hb-cid="' + esc(c.id) + '">' + esc(nm) + '</button>';
    }).join('');
    return '<div class="contact-switch-bar" role="group" aria-label="切换联系人"><span class="contact-switch-k">联系人</span>' + chips + '</div>';
  }
  function headerHtml() {
    return contactBarHtml() + '<header class="hb-head">' +
      '<span class="hb-kicker">HEARTBEAT</span>' +
      '<h2>心跳</h2>' +
      '<p>把今天的心动摊开看：一边是 TA 真实的心跳，一边是 TA 隔着屏幕感知到的你。</p>' +
    '</header>';
  }

  /* ---------------- 面板生命周期 ---------------- */
  let appRoot = null;
  let activeTab = 'ta';
  let lastSig = '';
  let dbTimer = null;
  let hbState = RK.createState();
  let hbCache = { m: null, s: null };

  function sigOf(m, s) {
    return [m.today, m.count, m.current.bpm, s.count, s.current.bpm, s.current.real, Math.floor(Date.now() / 60000)].join('|');
  }
  function render(opts) {
    opts = opts || {};
    if (!appRoot || !appRoot.isConnected) return;
    /* 切页签 / 定时校验后刷新复用已有模型；只有数据变了才重算 */
    let m = opts.m, s = opts.s;
    if (!m || !s) { m = buildHeartModel(); s = buildSenseModel(); }
    hbCache.m = m; hbCache.s = s;
    const scrollTop = H.panelBody ? H.panelBody.scrollTop : 0;
    appRoot.innerHTML = headerHtml() + tabsHtml(activeTab, m, s) +
      '<div class="hb-view" id="hb-view" role="tabpanel" aria-labelledby="hb-tab-' + activeTab + '">' +
        (activeTab === 'sense' ? senseView(s) : taView(m)) +
      '</div>';
    if (RK.bind) RK.bind(appRoot, { state: hbState, onChange: refreshHbEvents });
    lastSig = sigOf(m, s);
    if (opts.keepScroll && H.panelBody) H.panelBody.scrollTop = scrollTop;
  }
  function bindRoot(root) {
    root.addEventListener('click', function (e) {
      const cb = e.target.closest ? e.target.closest('[data-hb-cid]') : null;
      if (cb) {
        const id = cb.dataset.hbCid || '';
        try {
          if (id && window.Y && window.Y.contacts && window.Y.contacts.switchTo && String(window.Y.contacts.activeId() || '') !== String(id)) {
            window.Y.contacts.switchTo(id);
          }
        } catch (err) {}
        lastSig = '';
        render();
        if (H.panelBody) H.panelBody.scrollTop = 0;
        return;
      }
      const b = e.target.closest ? e.target.closest('[data-hb-tab]') : null;
      if (!b) return;
      const next = b.getAttribute('data-hb-tab');
      if (!next || next === activeTab) return;
      activeTab = next;
      render({ m: hbCache.m, s: hbCache.s });
      if (H.panelBody) H.panelBody.scrollTop = 0;
    });
  }
  function overlayOpen() {
    const vc = document.getElementById('view-chat');
    const vp = document.getElementById('view-phone');
    return !!((vc && !vc.hidden) || (vp && !vp.hidden));
  }
  function visible() {
    return H.current === 'heartbeat' && H.panel && !H.panel.hidden &&
      appRoot && appRoot.isConnected && !document.hidden && !overlayOpen();
  }
  function maybeRefresh() {
    if (!visible()) return;
    const m = buildHeartModel();
    const s = buildSenseModel();
    if (sigOf(m, s) !== lastSig) render({ keepScroll: true, m: m, s: s });
  }
  function debouncedRefresh() {
    clearTimeout(dbTimer);
    dbTimer = setTimeout(maybeRefresh, 600);
  }

  function build(el) {
    activeTab = 'ta';
    lastSig = '';
    el.innerHTML = '';
    appRoot = document.createElement('div');
    appRoot.className = 'pg-heartbeat hb-root';
    el.appendChild(appRoot);
    bindRoot(appRoot);
    render();
  }
  H.register('heartbeat', { title: '心跳', build: build });

  window.YanioHeartbeat = {
    model: buildHeartModel,
    senseModel: buildSenseModel
  };

  /* 面板开着时自动跟随：新消息 / 跨页写入 / 每分钟刷新一次此刻 */
  setInterval(function () { if (!document.hidden) maybeRefresh(); }, 20000);
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    if (e.key === 'yanio.glass.home.v1' || e.key === 'yanio.chat.v1' ||
      e.key.indexOf('yanio.phone.v1.') === 0) debouncedRefresh();
  });
  ['yanio:contact-message', 'yanio:social', 'yanio:contacts-changed', 'yanio:contact-switched', 'yanio:identity'].forEach(function (name) {
    window.addEventListener(name, debouncedRefresh);
  });
})();
