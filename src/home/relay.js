/* yanio · 桌面：跨页转发 + 监视
   聊天（yanio.chat.v1）、短信 / 动态私信（S.sms）互相转发；
   TA 按设置里的概率把一边的消息悄悄转到另一边。
   设置存 yanio.relay.v1；手动转发不受概率 / 冷却影响。 */
(function () {
  const H = window.Home;
  const U = (window.Y && window.Y.util) || {};
  const KEY = 'yanio.relay.v1';
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  function boxApp(box) {
    if (box === 'chat') return 'chat';
    if (box === 'sms') return 'sms';
    if (box === 'dm') return 'moments';
    if (box === 'qchat' || box === 'vchat' || box === 'tchat' || box === 'music') return box;
    return '';
  }

  /* 主动消息间隔：数值 + 单位（s 秒 / min 分钟 / h 小时），默认 1~10 分钟；
     旧档只有 idle（小时）和 min/max（秒），语义不同，读到时恢复成新的默认区间。 */
  const PRO_UNITS = { s: 1, min: 60, h: 3600 };
  const PRO_MAX_SEC = 48 * 3600;
  const PRO_DEFAULT = { on: true, pct: 30, min: 1, max: 10, unit: 'min' };

  const DEFAULTS = {
    proactive: { on: true, pct: 30, min: 1, max: 10, unit: 'min' },
    /* 自动把你说的话复制到别的聊天框默认关闭：避免正常聊天时短信 / 私信里凭空多出副本。
       需要时可在 设置 → 查岗 → 跨页转发 手动打开。 */
    fwd: { on: false, pct: 20, chat: true, sms: true, cool: 15, coolUnit: 'min' },
    /* 被查岗：独立查岗（自动间隔 + 概率 / TA 主动 / 手动），雪迹作品多框外发也会进入同一查岗流程；
       没有查岗模式之分（mode 仅兼容旧档保留，不再读取）。checks 是最近 50 条文字查岗记录。 */
    check: {
      on: true, auto: true, every: 30, everyUnit: 'min', pct: 30, twoPct: 20, threePct: 5,
      nudgeCool: 15, nudgeCoolUnit: 'min', syncReply: false, lastRollAt: 0, lastAt: 0,
      /* 查岗专属文案（字卡库「查岗文案」）只按这个小概率命中；没命中就从聊天字卡库完全随机抽 */
      cardPct: 10,
      probeOn: true, probePct: 20, probeCool: 20, probeCoolUnit: 'min', lastProbeAt: 0, lastProbeSeen: 0,
      contactWeights: {}, multiPending: true,
      chatPct: 100, smsPct: 100, dmPct: 100, qchatPct: 100, vchatPct: 100, tchatPct: 100, musicPct: 100, linkStealPct: 100, linkStatusPct: 100
    },
    last: 0
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function num(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }
  function bool(v, def) { return v == null ? !!def : !!v; }
  const CHECK_CHANNELS = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];

  function normalizeCheck(raw) {
    const d = DEFAULTS.check;
    const c = (raw && typeof raw === 'object') ? raw : {};
    const everyUnit = U.timeUnitOf(c.everyUnit);
    const nudgeCoolUnit = U.timeUnitOf(c.nudgeCoolUnit);
    const weights = {};
    const rawW = (c.contactWeights && typeof c.contactWeights === 'object') ? c.contactWeights : {};
    Object.keys(rawW).forEach(function (k) {
      if (!k || k.length > 64) return;
      weights[k] = num(rawW[k], 100, 0, 100);
    });
    const legacy = c.migratedCheckV2 !== true;
    const probeCoolUnit = U.timeUnitOf(c.probeCoolUnit);
    return {
      on: bool(c.on, d.on),
      auto: bool(c.auto, d.auto),
      every: U.timeNorm(c.every, everyUnit, d.every, d.everyUnit),
      everyUnit: everyUnit,
      pct: num(c.pct, d.pct, 0, 100),
      twoPct: num(c.twoPct, d.twoPct, 0, 100),
      threePct: num(c.threePct, d.threePct, 0, 100),
      nudgeCool: U.timeNorm(c.nudgeCool, nudgeCoolUnit, d.nudgeCool, d.nudgeCoolUnit),
      nudgeCoolUnit: nudgeCoolUnit,
      syncReply: legacy ? false : bool(c.syncReply, d.syncReply),
      migratedCheckV2: true,
      lastRollAt: num(c.lastRollAt, d.lastRollAt, 0, 9e15),
      lastAt: num(c.lastAt, d.lastAt, 0, 9e15),
      cardPct: num(c.cardPct, d.cardPct, 0, 100),
      probeOn: bool(c.probeOn, d.probeOn),
      probePct: num(c.probePct, d.probePct, 0, 100),
      probeCool: U.timeNorm(c.probeCool, probeCoolUnit, d.probeCool, d.probeCoolUnit),
      probeCoolUnit: probeCoolUnit,
      lastProbeAt: num(c.lastProbeAt, d.lastProbeAt, 0, 9e15),
      lastProbeSeen: num(c.lastProbeSeen, d.lastProbeSeen, 0, 9e15),
      contactWeights: weights,
      multiPending: bool(c.multiPending, d.multiPending),
      chatPct: num(c.chatPct, d.chatPct, 0, 100),
      smsPct: num(c.smsPct, d.smsPct, 0, 100),
      dmPct: num(c.dmPct, d.dmPct, 0, 100),
      qchatPct: num(c.qchatPct, d.qchatPct, 0, 100),
      vchatPct: num(c.vchatPct, d.vchatPct, 0, 100),
      tchatPct: num(c.tchatPct, d.tchatPct, 0, 100),
      musicPct: num(c.musicPct, d.musicPct, 0, 100),
      linkStealPct: num(c.linkStealPct, d.linkStealPct, 0, 100),
      linkStatusPct: num(c.linkStatusPct, d.linkStatusPct, 0, 100)
    };
  }
  function normalizeProbe(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const p = {
      chat: num(raw.chat, 0, 0, 9999),
      sms: num(raw.sms, 0, 0, 9999),
      dm: num(raw.dm, 0, 0, 9999),
      moments: num(raw.moments, 0, 0, 9999),
      lastAt: num(raw.lastAt, 0, 0, 9e15)
    };
    if (raw.lastCh) p.lastCh = String(raw.lastCh).slice(0, 12);
    if (raw.lastText) p.lastText = String(raw.lastText).slice(0, 80);
    return (p.chat || p.sms || p.dm || p.moments || p.lastAt) ? p : null;
  }
  function normalizeChecks(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    raw.forEach(function (r) {
      if (!r || typeof r !== 'object' || !r.id) return;
      const chs = Array.isArray(r.channels) ? r.channels.filter(function (x, i, a) {
        return typeof x === 'string' && CHECK_CHANNELS.indexOf(x) >= 0 && a.indexOf(x) === i;
      }) : [];
      if (!chs.length) return;
      const primary = chs.indexOf(r.primary) >= 0 ? r.primary : chs[0];
      const src = String(r.source || '');
      out.push({
        id: String(r.id).slice(0, 64),
        at: num(r.at, 0, 0, 9e15),
        text: String(r.text || '').slice(0, 160),
        primary: primary,
        channels: chs,
        state: r.state === 'replied' ? 'replied' : (r.state === 'closed' ? 'closed' : 'pending'),
        repliedIn: chs.indexOf(r.repliedIn) >= 0 ? r.repliedIn : '',
        repliedAt: num(r.repliedAt, 0, 0, 9e15),
        nudged: !!r.nudged,
        nudgedAt: num(r.nudgedAt, 0, 0, 9e15),
        feedbackAt: num(r.feedbackAt, 0, 0, 9e15),
        steal: String(r.steal || '').slice(0, 24),
        statusAction: String(r.statusAction || '').slice(0, 24),
        /* 来源 / TA 看过的我的最近动静 / 我的回复 / 追问 / 收网反馈：旧记录缺省为空 */
        source: (src === 'manual' || src === 'auto' || src === 'proactive' || src === 'snow') ? src : '',
        probe: normalizeProbe(r.probe),
        replyText: String(r.replyText || '').slice(0, 240),
        nudgeText: String(r.nudgeText || '').slice(0, 240),
        feedbackText: String(r.feedbackText || '').slice(0, 240),
        contactId: String(r.contactId || '').slice(0, 64),
        contactName: String(r.contactName || '').slice(0, 16)
      });
    });
    out.sort(function (a, b) { return b.at - a.at; });
    return out.slice(0, 50);
  }

  function normalizeProactive(raw) {
    const p = (raw && typeof raw === 'object') ? raw : {};
    const legacy = !PRO_UNITS[p.unit];
    let pct = num(p.pct, PRO_DEFAULT.pct, 0, 100);
    /* 旧出厂概率 60% 偏高，迁移时一起收到 30% */
    if (legacy && Number(p.pct) === 60) pct = PRO_DEFAULT.pct;
    const out = {
      on: bool(p.on, PRO_DEFAULT.on),
      pct: pct,
      unit: 'min',
      min: PRO_DEFAULT.min,
      max: PRO_DEFAULT.max
    };
    if (!legacy) {
      const unit = p.unit;
      out.unit = unit;
      out.min = U.timeNorm(p.min, unit, PRO_DEFAULT.min, 'min');
      out.max = U.timeNorm(p.max, unit, PRO_DEFAULT.max, 'min');
      if (out.max < out.min) out.max = out.min;
    } else {
      /* 旧档没有 unit：idle 小时 + min/max 秒的两段式。
         旧出厂值直接回到新的 1~10 分钟；用户改过 idle 的保留为小时区间。 */
      const wasDefault = (p.idle == null || Number(p.idle) === 3) &&
        (p.min == null || Number(p.min) === 20) &&
        (p.max == null || Number(p.max) === 45);
      if (!wasDefault && isFinite(Number(p.idle)) && Number(p.idle) > 0) {
        const hrs = Math.max(1, Math.min(48, Math.round(Number(p.idle))));
        out.unit = 'h';
        out.min = hrs;
        out.max = hrs;
      }
    }
    return out;
  }
  function normalize(raw) {
    const d = DEFAULTS;
    const o = (raw && typeof raw === 'object') ? raw : {};
    const f = o.fwd || {};
    const out = clone(d);
    out.proactive = normalizeProactive(o.proactive);
    out.fwd.on = bool(f.on, d.fwd.on);
    out.fwd.pct = num(f.pct, d.fwd.pct, 0, 100);
    out.fwd.chat = bool(f.chat, d.fwd.chat);
    out.fwd.sms = bool(f.sms, d.fwd.sms);
    out.fwd.coolUnit = U.timeUnitOf(f.coolUnit);
    out.fwd.cool = U.timeNorm(f.cool, out.fwd.coolUnit, d.fwd.cool, d.fwd.coolUnit);
    /* 旧版默认「自动跨页转发」是开着的；没有迁移标记且仍是旧默认值（20% / 15 分钟 / 两个来源）
       时一次性关掉，避免正常聊天时消息被复制到短信和私信。改过概率或来源的保留原设置。 */
    if (f.migratedFwdV2 !== true && out.fwd.on &&
        out.fwd.pct === 20 && out.fwd.chat === true && out.fwd.sms === true &&
        out.fwd.cool === 15 && out.fwd.coolUnit === 'min') {
      out.fwd.on = false;
    }
    out.fwd.migratedFwdV2 = true;
    out.check = normalizeCheck(o.check);
    out.checks = normalizeChecks(o.checks);
    out.last = num(o.last, 0, 0, 9e15);
    return out;
  }
  function activeCid() {
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    try {
      if (window.Home && window.Home.contacts && window.Home.contacts.activeId) return String(window.Home.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function cidOf(cid) {
    const id = cid == null || cid === '' ? activeCid() : String(cid);
    return id || 'ta';
  }
  function readDoc() {
    try {
      const raw = localStorage.getItem(KEY);
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function writeDoc(raw) {
    try {
      if (window.Y && Y.store && Y.store.saveRaw) return !!Y.store.saveRaw(KEY, raw);
      localStorage.setItem(KEY, JSON.stringify(raw));
      return true;
    } catch (e) { if (window.Y && window.Y.util && window.Y.util.saveFail) window.Y.util.saveFail(); return false; }
  }

  function load(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (!raw) return normalize(null);
    let base;
    if (id === 'ta') base = raw;
    else {
      const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
      base = map && map[id] ? map[id] : null;
    }
    const out = normalize(base);
    /* 查岗记录是跨联系人共用的历史，按 contactId 区分，不随联系人配置各存一份 */
    out.checks = normalizeChecks(raw.checks);
    return out;
  }
  function save(next, cid) {
    const id = cidOf(cid);
    const out = normalize(next);
    const raw = readDoc() || {};
    const checks = normalizeChecks(next && next.checks != null ? next.checks : raw.checks);
    const body = clone(out);
    delete body.checks;
    if (id === 'ta') {
      Object.keys(body).forEach(function (k) { raw[k] = body[k]; });
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      raw.byContact[id] = body;
    }
    raw.checks = checks;
    writeDoc(raw);
    out.checks = checks;
    return out;
  }
  function reset(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (raw) {
      if (id === 'ta') {
        Object.keys(raw).forEach(function (k) {
          if (k !== 'byContact' && k !== 'checks') delete raw[k];
        });
      } else if (raw.byContact && raw.byContact[id]) {
        delete raw.byContact[id];
      }
      writeDoc(raw);
    }
    return load(id);
  }

  function chatDoc(cid) {
    const C = window.Y && window.Y.contacts;
    if (cid && C && C.chatDoc) {
      const hit = C.chatDoc(cid);
      if (hit && Array.isArray(hit.messages)) return hit;
    }
    /* 指定了联系人却拿不到档案：新建空档案，绝不回落到当前 active 联系人的聊天 */
    if (!cid) {
      let d = null;
      try { d = window.Y && window.Y.store ? window.Y.store.chat() : null; } catch (e) {}
      if (d && Array.isArray(d.messages)) return d;
    }
    const c = H.contact ? H.contact('chat', cid) : { id: cid || 'ta', name: '联系人', me: '用户' };
    return {
      v: 1,
      profile: { id: c.id, name: c.name, me: c.me, status: 'yanio · 在线' },
      messages: [],
      meta: {}
    };
  }
  function saveChat(d, cid) {
    try {
      const C = window.Y && window.Y.contacts;
      if (cid && C && C.saveChatDoc) { C.saveChatDoc(cid, d); return; }
      if (!cid && window.Y && window.Y.store) window.Y.store.saveChat(d);
      else if (cid && C && C.ARCHIVE_PREFIX) localStorage.setItem(C.ARCHIVE_PREFIX + cid, JSON.stringify(d));
      else localStorage.setItem('yanio.chat.v1', JSON.stringify(d));
    } catch (e) {}
  }

  /* 已经处理过的聊天消息 id，防止跨页转发被自己再转一次 */
  function realChat() {
    try {
      const d = window.Y && window.Y.store ? window.Y.store.chat() : null;
      if (d && Array.isArray(d.messages)) return d;
    } catch (e) {}
    return null;
  }

  /* 聊天页第一次落库时，里面的示例对话不是“新消息”，不能触发监视转发 */
  const seen = new Set();
  let chatBooted = false;
  let chatCid = '';
  function seedSeenChat() {
    const d = realChat();
    if (!d) return;
    chatBooted = true;
    chatCid = String((d.profile && d.profile.id) || '');
    d.messages.forEach(function (m) { if (m && m.id) seen.add(m.id); });
  }
  seedSeenChat();
  /* IndexedDB 兜底里的记录读回后，先把它当成已见，不触发监视转发 */
  window.addEventListener('yanio-chat-hydrated', seedSeenChat);

  function isForwarded(m) {
    if (!m) return true;
    const id = String(m.id || '');
    const text = String(m.text || '');
    return id.indexOf('fwd-') === 0 || !!m.fwd || !!m.snow || text.indexOf('【转发 · ') === 0;
  }

  /* 监视转发消耗冷却的自动写盘，不是用户改设置：静音，别触发「已保存」 */
  function mark(s, cid) {
    s.last = Date.now();
    const write = function () { save(s, cid); };
    if (window.Y && window.Y.util && window.Y.util.quiet) window.Y.util.quiet(write);
    else write();
  }
  function ready(s) {
    return !!(s.fwd.on && (!s.last || Date.now() - s.last >= U.timeMs(s.fwd.cool, s.fwd.coolUnit, 15, 'min')));
  }
  function won(pct) { return Math.random() * 100 < Number(pct || 0); }

  /* 桌面设置 → 聊天框：统一转发权限（来源 fwdOut / 目标 fwdIn） */
  function permApi() {
    try { return window.YanioChatPerm || (window.Y && window.Y.chatPerm) || null; } catch (e) { return null; }
  }
  function permCan(cap, box, cid) {
    const P = permApi();
    if (!P || typeof P.can !== 'function') return true;
    try { return !!P.can(cap, box, cid || undefined); } catch (e) { return true; }
  }
  function permAllowed(cap, cid) {
    const P = permApi();
    if (P && typeof P.allowed === 'function') {
      try { return P.allowed(cap, cid || undefined) || []; } catch (e) {}
    }
    return ['chat', 'sms', 'dm'];
  }
  function sourceLabelOf(box) {
    return { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' }[box] || '消息';
  }
  function threadLastAt(channel, cid) {
    try {
      if (channel === 'sms') {
        const t = typeof H.ensureContactThread === 'function' ? H.ensureContactThread(cid) : null;
        return t && t.msgs && t.msgs.length ? (Number(t.msgs[t.msgs.length - 1].at) || 0) : 0;
      }
      if (channel === 'dm') {
        const t = typeof H.ensureDmThread === 'function' ? H.ensureDmThread(cid) : null;
        return t && t.msgs && t.msgs.length ? (Number(t.msgs[t.msgs.length - 1].at) || 0) : 0;
      }
    } catch (e) {}
    return 0;
  }
  function pickTarget(srcBox, cid) {
    const allow = permAllowed('fwdIn', cid).filter(function (b) {
      if (b === srcBox) return false;
      const a = boxApp(b);
      return !a || !appOff(a);
    });
    if (!allow.length) return '';
    if (srcBox === 'chat') {
      /* 保持旧行为优先落到最近说过话的短信 / 动态私信；用户额外放开的框只作备选 */
      const legacy = allow.filter(function (b) { return b === 'sms' || b === 'dm'; });
      if (legacy.length) {
        if (legacy.length === 1) return legacy[0];
        return threadLastAt('dm', cid) > threadLastAt('sms', cid) ? 'dm' : 'sms';
      }
      return allow[Math.floor(Math.random() * allow.length)];
    }
    if (allow.indexOf('chat') >= 0) return 'chat';
    if (srcBox === 'sms' || srcBox === 'dm') {
      const legacy = allow.filter(function (b) { return b === 'dm' || b === 'sms'; });
      if (legacy.length) return legacy[Math.floor(Math.random() * legacy.length)];
    }
    return allow[Math.floor(Math.random() * allow.length)];
  }
  function deliverForward(target, cid, item, source, who) {
    if (!target) return false;
    const ta = boxApp(target);
    if (ta && appOff(ta)) return false;
    const label = source || '消息';
    if (target === 'chat') return toChat(item, label, who, cid);
    if (target === 'sms' || target === 'dm') return toThread(item, label, who, { channel: target, cid: cid });
    if (target === 'qchat') return toQchat(item, label, who, cid);
    if (target === 'vchat') return toVchat(item, label, who, cid);
    if (target === 'tchat') return toTchat(item, label, who, cid);
    if (target === 'music') return toMusic(item, label, who, cid);
    return false;
  }

  /* 转发时按原始类型带走内容：图片 / GIF / 表情包 / 语音 / 网页卡 / 表情 / 卡片都不再压成文字 */
  function fwdCardOf(item, rawKind) {
    if (!item || typeof item !== 'object') return null;
    const s = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 120); };
    if (rawKind === 'packet') return { kind: 'packet', title: '红包', sub: s(item.packet && item.packet.bless, 80) };
    if (rawKind === 'transfer') return { kind: 'transfer', title: '转账', sub: s(item.transfer && item.transfer.note, 80) };
    if (rawKind === 'family') return { kind: 'family', title: '亲属卡', sub: '' };
    if (rawKind === 'gift') {
      const g = (item.gift && typeof item.gift === 'object') ? item.gift : {};
      return { kind: 'gift', title: '礼物', sub: s(g.name || g.note || String(item.text || '').replace(/^\[礼物\]\s*/, ''), 100) };
    }
    if (rawKind === 'file') {
      const f = (item.file && typeof item.file === 'object') ? item.file : {};
      return { kind: 'file', title: '文件', sub: s(f.name, 100) };
    }
    if (rawKind === 'music') {
      const mu = (item.music && typeof item.music === 'object') ? item.music : {};
      return { kind: 'music', title: '分享音乐', sub: [s(mu.title, 80), s(mu.artist, 60)].filter(Boolean).join(' · ') };
    }
    if (rawKind === 'wenxin') {
      const wq = (item.wenxin && typeof item.wenxin === 'object') ? item.wenxin : {};
      return { kind: 'wenxin', title: '问心题卡', sub: s(String(wq.qtext || item.text || '').replace(/^\[问心\]\s*/, ''), 100) };
    }
    if (rawKind === 'touch') {
      const tc = (item.touch && typeof item.touch === 'object') ? item.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(Boolean).map(String).join(' / ') : '';
      return { kind: 'touch', title: '触碰', sub: s(acts || tc.note || item.text, 100) };
    }
    if (rawKind === 'track') return { kind: 'track', title: '分享歌曲', sub: [s(item.trackTitle, 80), s(item.trackArtist, 60)].filter(Boolean).join(' · ') };
    if (rawKind === 'invite') return { kind: 'invite', title: '一起听', sub: s(item.trackTitle || item.text, 100) };
    if (rawKind === 'dice') { const dv = item.dice && Number(item.dice.value); return { kind: 'dice', title: '骰子', sub: dv ? (dv + ' 点') : '' }; }
    return null;
  }
  function payload(item) {
    if (!item) return null;
    if (typeof item === 'string') item = { kind: 'text', text: item };
    if (typeof item !== 'object') return null;
    const v = (item.voice && typeof item.voice === 'object') ? item.voice : {};
    const rawKind = String(item.kind || item.type || 'text');
    let kind = rawKind;
    if (kind === 'img') kind = 'image';
    const p = {
      kind: kind,
      rawKind: rawKind,
      text: String(item.text == null ? '' : item.text).trim(),
      img: String(item.img || item.src || ''),
      url: String(item.url || ''),
      dur: Number(item.dur || v.dur) || 0,
      audio: String(item.audio || v.audio || '')
    };
    /* 视频消息：原文件引用之外带上首帧封面，落到不认视频的框时还能按封面兜底 */
    if (item.poster) p.poster = String(item.poster);
    if (item.card && typeof item.card === 'object') p.card = item.card;
    if (rawKind === 'gift' && item.gift && typeof item.gift === 'object') {
      const g = item.gift;
      const gift = {
        gid: String(g.gid || '').slice(0, 40),
        name: String(g.name || '').slice(0, 20),
        emoji: String(g.emoji || '🎁').slice(0, 8) || '🎁',
        fen: Math.max(0, Math.round(Number(g.fen) || 0)),
        cat: String(g.cat || '').slice(0, 12),
        wish: String(g.wish || '').slice(0, 60),
        note: String(g.note || '').slice(0, 120),
        recordId: String(g.recordId || '').slice(0, 40)
      };
      const gi = typeof g.img === 'string' ? g.img : '';
      if (/^mref:/i.test(gi) || (/^data:image\//i.test(gi) && gi.length <= 400000)) gift.img = gi;
      p.gift = gift;
    }
    if (item.alt) p.alt = String(item.alt);
    if (item.sticker || rawKind === 'sticker') p.sticker = 1;
    if (item.big) p.big = 1;
    const fc = fwdCardOf(item, rawKind);
    if (fc) p.fwdCard = fc;
    /* 原消息是跨手机发的：转发时带一个 via 小标，注明原消息由谁发送 */
    if (item.viaPhone) p.fwdVia = (item.rawFrom || item.from) === 'me' ? 'contact' : 'user';
    else if (item.fwdVia) p.fwdVia = item.fwdVia;
    return p;
  }
  /* 这条消息里有没有可以转发的内容 */
  function hasContent(p) {
    if (!p) return false;
    if (p.fwdCard) return true;
    if (p.kind === 'image' || p.kind === 'pic' || p.kind === 'gif') return !!p.img;
    if (p.kind === 'video') return !!p.img;
    if (p.kind === 'sticker') return !!(p.img || p.text);
    if (p.kind === 'voice') return true;
    if (p.kind === 'card') return !!(p.url || p.text || (p.card && p.card.quote));
    return !!p.text;
  }
  function cardText(card) {
    if (!card) return '';
    return String(card.title || '转发消息') + (card.sub ? ' · ' + card.sub : '');
  }
  function uidOf(prefix) {
    if (H && typeof H.uid === 'function') return H.uid(prefix);
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function rawBoxDoc(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') return obj;
      }
    } catch (e) {}
    return fallback;
  }
  function saveBoxDoc(key, doc) {
    let raw = '';
    try { raw = JSON.stringify(doc); } catch (e) { return false; }
    let ok = false;
    try {
      if (window.Y && Y.store && typeof Y.store.saveRaw === 'function') ok = Y.store.saveRaw(key, doc) !== false;
    } catch (e) { ok = false; }
    if (!ok) {
      try { localStorage.setItem(key, raw); ok = true; } catch (e2) { ok = false; }
    }
    if (ok) {
      /* 注意：站内 localStorage 被 IndexedDB 存储层接管后是普通对象而非原生 Storage，
         把 storageArea 传进去会让 StorageEvent 构造函数抛 TypeError（被静默吞掉），
         结果 qchat / vchat 等收不到刷新、关闭时又把旧内存写回覆盖刚转发的消息。
         这里不传 storageArea，同窗口监听者就能正常收到 storage 事件。 */
      try {
        var ev = null;
        try {
          ev = new StorageEvent('storage', { key: key, oldValue: null, newValue: raw, url: location.href });
        } catch (e4) {
          ev = document.createEvent('StorageEvent');
          ev.initStorageEvent('storage', false, false, key, null, raw, location.href, null);
        }
        window.dispatchEvent(ev);
      } catch (e3) {}
    }
    return ok;
  }
  function targetCid(cid) {
    if (cid) return String(cid);
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.activeId === 'function') {
        const id = C.activeId();
        if (id) return String(id);
      }
    } catch (e) {}
    return 'ta';
  }

  function buildChatMsg(p, source, who, opts) {
    const m = { id: uidOf('fwd-'), from: (who === 'them' || who === 'ta') ? 'ta' : 'me', at: Date.now(), fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.kind = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'gif' || kind === 'pic') kind = 'image';
    if (kind === 'video') {
      if (!p.img) return null;
      m.kind = 'video'; m.img = p.img;
      if (p.poster) m.poster = p.poster;
      m.dur = p.dur || 0;
      m.text = '';
      return m;
    }
    if (kind === 'image' || (kind === 'sticker' && p.img)) {
      m.kind = 'image';
      m.img = p.img;
      if (p.sticker || kind === 'sticker') m.sticker = 1;
      m.text = '';
    } else if (kind === 'sticker') {
      m.kind = 'sticker'; m.text = p.text;
    } else if (kind === 'voice') {
      m.kind = 'voice'; m.dur = p.dur || 4;
      if (p.audio) m.audio = p.audio;
      m.text = '';
    } else if (kind === 'card') {
      m.kind = 'text'; m.text = p.text || (p.card && p.card.quote) || p.url || '';
    } else if (kind === 'emoji') {
      m.kind = 'emoji'; m.text = p.text;
      if (p.big) m.big = 1;
    } else {
      m.kind = 'text'; m.text = p.text;
    }
    if (!m.text && !m.img && !m.audio && !m.fwdCard) return null;
    return m;
  }

  function buildThreadMsg(p, source, who, opts) {
    const m = { from: who === 'me' ? 'me' : 'them', at: Date.now(), fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.kind = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'pic' || kind === 'gif') kind = 'image';
    if (kind === 'video') {
      if (!p.img) return null;
      m.kind = 'video'; m.img = p.img;
      if (p.poster) m.poster = p.poster;
      m.dur = p.dur || 0;
      m.text = '视频';
    } else if (kind === 'image' || (kind === 'sticker' && p.img)) {
      m.kind = 'image';
      m.img = p.img;
      m.text = p.text || (p.sticker || kind === 'sticker' ? '表情包' : '图片');
      if (p.sticker || kind === 'sticker') m.sticker = 1;
    } else if (kind === 'sticker') {
      m.kind = 'sticker'; m.text = p.text;
    } else if (kind === 'voice') {
      m.kind = 'voice'; m.dur = p.dur || 4;
      if (p.audio) m.audio = p.audio;
      m.text = '';
    } else if (kind === 'card') {
      m.kind = 'text'; m.text = p.url || p.text || (p.card && p.card.quote) || '';
    } else if (kind === 'emoji') {
      m.kind = 'emoji'; m.text = p.text;
      if (p.big) m.big = 1;
    } else {
      m.kind = 'text'; m.text = p.text;
    }
    if (!m.text && !m.img && !m.audio && !m.fwdCard) return null;
    return m;
  }

  function buildQchatMsg(p, source, who, opts) {
    const m = { id: uidOf('fwd-q-'), from: who === 'me' ? 'me' : 'ta', at: Date.now(), read: who === 'me', fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.kind = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'pic' || kind === 'gif') kind = 'image';
    if (kind === 'video') {
      if (!p.img) return null;
      m.kind = 'video'; m.src = p.img;
      if (p.poster) m.poster = p.poster;
      m.dur = p.dur || 0;
      m.text = '视频';
    } else if (kind === 'image' || (kind === 'sticker' && p.img)) {
      m.kind = 'image';
      m.src = p.img;
      m.text = p.text || (p.sticker || kind === 'sticker' ? '表情包' : '图片');
      if (p.sticker || kind === 'sticker') m.sticker = 1;
    } else if (kind === 'voice') {
      m.kind = 'voice';
      m.dur = Math.max(1, Math.min(60, Math.round(p.dur || 3)));
      if (p.audio) m.audio = p.audio;
      m.text = '语音';
    } else if (kind === 'emoji') {
      m.kind = 'emoji'; m.text = p.text;
      if (p.big) m.big = 1;
    } else if (kind === 'card') {
      m.kind = 'text'; m.text = p.text || (p.card && p.card.quote) || p.url || '';
    } else {
      m.kind = 'text'; m.text = p.text || (kind === 'sticker' ? '[表情]' : '');
    }
    if (!m.text && !m.src) return null;
    return m;
  }

  function buildVchatMsg(p, source, who, opts) {
    const m = { id: uidOf('fwd-v-'), from: who === 'me' ? 'me' : 'them', at: Date.now(), fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.kind = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'pic' || kind === 'gif') kind = 'image';
    if (kind === 'video') {
      /* vchat 聊天还不支持视频消息：有首帧封面就按封面图发，否则压成一条文字 */
      const vposter = String(p.poster || '');
      if (vposter) { m.kind = 'img'; m.img = vposter; m.text = '[视频]'; }
      else { m.kind = 'text'; m.text = '[视频]' + (p.dur ? ' ' + Math.floor(p.dur / 60) + ':' + ('0' + Math.round(p.dur % 60)).slice(-2) : ''); }
    } else if (kind === 'image' || (kind === 'sticker' && p.img)) {
      m.kind = 'img'; m.img = p.img;
      if (p.sticker || kind === 'sticker') m.sticker = 1;
      m.text = '';
    } else if (kind === 'voice') {
      m.kind = 'voice'; m.text = '';
      m.voice = { dur: Math.max(1, Math.min(60, Math.round(p.dur || 3))) };
      if (p.audio) m.voice.audio = p.audio;
    } else if (kind === 'emoji') {
      m.kind = 'emoji'; m.text = p.text;
      if (p.big) m.big = 1;
    } else if (kind === 'card') {
      m.kind = 'text'; m.text = p.text || (p.card && p.card.quote) || p.url || '';
    } else {
      m.kind = 'text'; m.text = p.text || (kind === 'sticker' ? '[表情]' : '');
    }
    if (!m.text && !m.img && m.kind !== 'voice') return null;
    return m;
  }

  function buildMusicMsg(p, source, who, opts) {
    const m = { id: uidOf('fwd-m-'), from: who === 'me' ? 'me' : 'ta', at: Date.now(), read: who === 'me', fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.type = 'gift'; m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.type = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'video') {
      if (!p.img) return null;
      m.type = 'video'; m.img = p.img;
      if (p.poster) m.poster = p.poster;
      m.dur = p.dur || 0;
      m.text = p.text || '视频';
    } else if (kind === 'image' || kind === 'pic' || kind === 'gif' || (kind === 'sticker' && p.img)) {
      m.type = 'img'; m.img = p.img; m.text = p.text || '图片';
    } else {
      m.type = 'text';
      if (kind === 'voice') m.text = '[语音]';
      else if (kind === 'emoji') m.text = p.text;
      else if (kind === 'sticker') m.text = p.text || '[表情]';
      else if (kind === 'card') m.text = p.url || p.text || (p.card && p.card.quote) || '';
      else m.text = p.text || '';
    }
    if (!m.text && !m.img) return null;
    return m;
  }

  function resolveThreadTarget(opts) {
    const C = window.Y && window.Y.contacts;
    const cid = String((opts && (opts.cid || opts.contactId)) || (C && C.activeId ? C.activeId() : '') || '');
    const ch = String((opts && (opts.channel || opts.ch)) || '');
    if (ch && appOff(ch === 'dm' ? 'moments' : 'sms')) return null;
    let t = null;
    const targeted = !!(ch && cid);
    if (ch === 'sms' && cid && typeof H.ensureContactThread === 'function') t = H.ensureContactThread(cid);
    else if (ch === 'dm' && cid && typeof H.ensureDmThread === 'function') t = H.ensureDmThread(cid);
    if (!t && !targeted) t = H.activeThread ? H.activeThread() : (H.ensureContactThread ? H.ensureContactThread() : null);
    if (!t) return null;
    const tApp = (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0) ? 'moments' : 'sms';
    if (appOff(tApp)) return null;
    return t;
  }
  function emitThreadMsg(t, m) {
    try {
      window.dispatchEvent(new CustomEvent('yanio:contact-message', {
        detail: {
          id: t.id, name: t.name, fwd: true,
          kind: m.kind || '', sticker: m.sticker ? 1 : 0,
          img: String(m.img || m.src || '').trim(),
          text: m.text || (m.kind === 'image' ? '[图片]' : m.kind === 'sticker' ? '[表情]' : m.kind === 'voice' ? '[语音]' : '')
        }
      }));
    } catch (e) {}
  }

  function toChat(item, source, who, cid, opts) {
    if (appOff('chat')) return false;
    const p = payload(item);
    if (!hasContent(p)) return false;
    const m = buildChatMsg(p, source, who, opts);
    if (!m) return false;
    const d = chatDoc(cid);
    d.messages.push(m);
    if (!d.meta) d.meta = {};
    saveChat(d, cid || (d.profile && d.profile.id));
    seen.add(m.id);
    return true;
  }
  function toChatMany(items, source, who, cid, opts) {
    if (appOff('chat')) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildChatMsg(p, source, who, opts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    const d = chatDoc(cid);
    msgs.forEach(function (m) { d.messages.push(m); seen.add(m.id); });
    if (!d.meta) d.meta = {};
    saveChat(d, cid || (d.profile && d.profile.id));
    return msgs.length;
  }
  function toThread(item, source, who, opts, mopts) {
    const p = payload(item);
    if (!hasContent(p)) return false;
    const t = resolveThreadTarget(opts);
    if (!t) return false;
    const m = buildThreadMsg(p, source, who, mopts);
    if (!m) return false;
    t.msgs.push(m);
    H.save();
    emitThreadMsg(t, m);
    return true;
  }
  function toThreadMany(items, source, who, opts, mopts) {
    const t = resolveThreadTarget(opts);
    if (!t) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildThreadMsg(p, source, who, mopts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    msgs.forEach(function (m) { t.msgs.push(m); });
    H.save();
    emitThreadMsg(t, msgs[msgs.length - 1]);
    return msgs.length;
  }

  function qchatThreadOf(doc, id) {
    if (!doc.v) doc.v = 1;
    if (!doc.threads || typeof doc.threads !== 'object') doc.threads = {};
    let th = doc.threads[id];
    if (!th || typeof th !== 'object') th = doc.threads[id] = { msgs: [], pending: [], unread: 0, draft: '', updatedAt: 0, lastReadAt: 0 };
    if (!Array.isArray(th.msgs)) th.msgs = [];
    return th;
  }
  function toQchat(item, source, who, cid, opts) {
    if (appOff('qchat')) return false;
    const p = payload(item);
    if (!hasContent(p)) return false;
    const m = buildQchatMsg(p, source, who, opts);
    if (!m) return false;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.qchat.v1', null) || { v: 1 };
    const th = qchatThreadOf(doc, id);
    th.msgs.push(m);
    if (th.msgs.length > 240) th.msgs.splice(0, th.msgs.length - 240);
    th.updatedAt = Math.max(Number(th.updatedAt) || 0, m.at);
    return saveBoxDoc('yanio.qchat.v1', doc);
  }
  function toQchatMany(items, source, who, cid, opts) {
    if (appOff('qchat')) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildQchatMsg(p, source, who, opts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.qchat.v1', null) || { v: 1 };
    const th = qchatThreadOf(doc, id);
    msgs.forEach(function (m) {
      th.msgs.push(m);
      th.updatedAt = Math.max(Number(th.updatedAt) || 0, m.at);
    });
    if (th.msgs.length > 240) th.msgs.splice(0, th.msgs.length - 240);
    return saveBoxDoc('yanio.qchat.v1', doc) ? msgs.length : 0;
  }

  function vchatChatOf(doc, id) {
    if (!doc.v) doc.v = 1;
    if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
    if (!Array.isArray(doc.chats[id])) doc.chats[id] = [];
    if (!doc.unread || typeof doc.unread !== 'object') doc.unread = {};
    return doc.chats[id];
  }
  function toVchat(item, source, who, cid, opts) {
    if (appOff('vchat')) return false;
    const p = payload(item);
    if (!hasContent(p)) return false;
    const m = buildVchatMsg(p, source, who, opts);
    if (!m) return false;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.vchat.v1', null) || { v: 1 };
    const arr = vchatChatOf(doc, id);
    arr.push(m);
    if (arr.length > 400) arr.splice(0, arr.length - 400);
    return saveBoxDoc('yanio.vchat.v1', doc);
  }
  function toVchatMany(items, source, who, cid, opts) {
    if (appOff('vchat')) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildVchatMsg(p, source, who, opts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.vchat.v1', null) || { v: 1 };
    const arr = vchatChatOf(doc, id);
    msgs.forEach(function (m) { arr.push(m); });
    if (arr.length > 400) arr.splice(0, arr.length - 400);
    return saveBoxDoc('yanio.vchat.v1', doc) ? msgs.length : 0;
  }

  function tchatThreadOf(doc, id) {
    if (!doc.v) doc.v = 1;
    if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
    if (typeof doc.active !== 'string') doc.active = '';
    let th = doc.chats[id];
    if (!th || typeof th !== 'object') th = doc.chats[id] = { messages: [] };
    if (!Array.isArray(th.messages)) th.messages = [];
    return th;
  }
  function buildTchatMsg(p, source, who, opts) {
    const m = { id: uidOf('fwd-tc-'), from: who === 'me' ? 'me' : 'ta', at: Date.now(), fwd: source || '消息' };
    if (opts && opts.viaPhone) m.viaPhone = 1;
    if (p.fwdVia) m.fwdVia = p.fwdVia;
    if (p.fwdCard && p.fwdCard.kind === 'gift' && p.gift) {
      m.kind = 'gift'; m.gift = p.gift;
      m.text = p.text || ('[礼物] ' + (String(p.gift.name || '').trim() || '一份礼物'));
      return m;
    }
    if (p.fwdCard) { m.kind = 'text'; m.text = cardText(p.fwdCard); m.fwdCard = p.fwdCard; return m; }
    let kind = p.kind;
    if (kind === 'pic' || kind === 'gif') kind = 'image';
    if (kind === 'video') {
      if (!p.img) return null;
      m.kind = 'video'; m.img = p.img;
      if (p.poster) m.poster = p.poster;
      m.dur = p.dur || 0;
      m.text = '视频';
    } else if (kind === 'image' || (kind === 'sticker' && p.img)) {
      const sticker = kind === 'sticker' || p.sticker;
      m.kind = sticker ? 'sticker' : 'image';
      m.img = p.img;
      m.src = p.img;
      m.text = p.text || (sticker ? '表情包' : '图片');
    } else if (kind === 'sticker') {
      m.kind = 'sticker';
      m.text = p.text || '表情包';
    } else if (kind === 'voice') {
      m.kind = 'voice';
      m.dur = Math.max(1, Math.min(60, Math.round(p.dur || 3)));
      if (p.audio) m.audio = p.audio;
      m.text = '语音';
    } else if (kind === 'emoji') {
      m.kind = 'emoji';
      m.text = p.text;
      if (p.big) m.big = 1;
    } else if (kind === 'card') {
      m.kind = 'text';
      m.text = p.text || (p.card && p.card.quote) || p.url || '';
    } else {
      m.kind = 'text';
      m.text = p.text || (kind === 'sticker' ? '[表情]' : '');
    }
    if (!m.text && !m.img && !m.audio) return null;
    return m;
  }
  function toTchat(item, source, who, cid, opts) {
    if (appOff('tchat')) return false;
    const p = payload(item);
    if (!hasContent(p)) return false;
    const m = buildTchatMsg(p, source, who, opts);
    if (!m) return false;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.tchat.v1', null) || { v: 1, chats: {}, active: '' };
    const th = tchatThreadOf(doc, id);
    th.messages.push(m);
    if (th.messages.length > 400) th.messages = th.messages.slice(-400);
    return saveBoxDoc('yanio.tchat.v1', doc);
  }
  function toTchatMany(items, source, who, cid, opts) {
    if (appOff('tchat')) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildTchatMsg(p, source, who, opts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.tchat.v1', null) || { v: 1, chats: {}, active: '' };
    const th = tchatThreadOf(doc, id);
    msgs.forEach(function (m) { th.messages.push(m); });
    if (th.messages.length > 400) th.messages = th.messages.slice(-400);
    return saveBoxDoc('yanio.tchat.v1', doc) ? msgs.length : 0;
  }

  function musicThreadOf(doc, id) {
    if (!doc.v) doc.v = 1;
    if (!doc.dms || typeof doc.dms !== 'object') doc.dms = {};
    let th = doc.dms[id];
    if (!th || typeof th !== 'object') th = doc.dms[id] = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
    if (!Array.isArray(th.messages)) th.messages = [];
    return th;
  }
  function toMusic(item, source, who, cid, opts) {
    if (appOff('music')) return false;
    const p = payload(item);
    if (!hasContent(p)) return false;
    const m = buildMusicMsg(p, source, who, opts);
    if (!m) return false;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.music.v1', null) || { v: 1 };
    const th = musicThreadOf(doc, id);
    th.messages.push(m);
    if (th.messages.length > 200) th.messages = th.messages.slice(-200);
    th.lastAt = Math.max(Number(th.lastAt) || 0, m.at);
    return saveBoxDoc('yanio.music.v1', doc);
  }
  function toMusicMany(items, source, who, cid, opts) {
    if (appOff('music')) return 0;
    const msgs = [];
    (items || []).forEach(function (item) {
      const p = payload(item);
      if (!hasContent(p)) return;
      const m = buildMusicMsg(p, source, who, opts);
      if (m) msgs.push(m);
    });
    if (!msgs.length) return 0;
    const id = targetCid(cid);
    const doc = rawBoxDoc('yanio.music.v1', null) || { v: 1 };
    const th = musicThreadOf(doc, id);
    msgs.forEach(function (m) {
      th.messages.push(m);
      th.lastAt = Math.max(Number(th.lastAt) || 0, m.at);
    });
    if (th.messages.length > 200) th.messages = th.messages.slice(-200);
    return saveBoxDoc('yanio.music.v1', doc) ? msgs.length : 0;
  }

  function forwardNativeCount(items, source, opts) {
    opts = opts || {};
    const ch = String(opts.channel || opts.ch || 'chat');
    const cid = opts.cid || opts.contactId || '';
    const who = opts.who === 'ta' ? 'ta' : 'me';
    const mopts = { viaPhone: !!opts.viaPhone };
    if (ch === 'chat') return toChatMany(items, source, who, cid || undefined, mopts);
    if (ch === 'sms' || ch === 'dm') return toThreadMany(items, source, who, { channel: ch, cid: cid }, mopts);
    if (ch === 'qchat') return toQchatMany(items, source, who, cid, mopts);
    if (ch === 'vchat') return toVchatMany(items, source, who, cid, mopts);
    if (ch === 'tchat') return toTchatMany(items, source, who, cid, mopts);
    if (ch === 'music') return toMusicMany(items, source, who, cid, mopts);
    return 0;
  }

  /* 手动转发：我转的，落在对方页面里显示成我说的；opts 可指定 channel(chat/sms/dm/qchat/vchat/music) 与 cid */
  H.forwardToChat = function (item, source, opts) {
    const cid = typeof opts === 'string' ? opts : (opts && (opts.cid || opts.contactId));
    return toChat(item, source, 'me', cid || undefined);
  };
  H.forwardToThread = function (item, source, opts) {
    if (opts && (opts.channel === 'chat' || opts.ch === 'chat')) return H.forwardToChat(item, source, opts);
    return toThread(item, source, 'me', opts);
  };
  H.forwardNative = function (item, source, opts) {
    return forwardNativeCount([item], source, opts) > 0;
  };
  H.forwardNativeMany = function (items, source, opts) {
    return forwardNativeCount(Array.isArray(items) ? items : [items], source, opts);
  };
  H.forwardNative.channels = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];

  /* 短信 / 私信里我发的消息 → 按权限转到目标框 */
  function autoFromThread(source, item, cid) {
    const srcBox = source === '私信' ? 'dm' : (source === '短信' ? 'sms' : '');
    if (!srcBox) return;
    if (appOff(boxApp(srcBox))) return;
    if (!permCan('fwdOut', srcBox, cid)) return;
    const s = load(cid);
    if (!ready(s) || !won(s.fwd.pct)) return;
    const target = pickTarget(srcBox, cid);
    if (!target) return;
    if (deliverForward(target, cid, item, source, 'ta')) mark(s, cid);
  }

  /* qchat / vchat / 音乐私信等新聊天框里我发的消息：统一走这里 */
  function outgoing(box, cid, item) {
    const srcBox = String(box || '');
    if (['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'].indexOf(srcBox) < 0) return false;
    if (appOff(boxApp(srcBox))) return false;
    if (!permCan('fwdOut', srcBox, cid)) return false;
    const id = cidOf(cid);
    const s = load(id);
    if (!ready(s) || !won(s.fwd.pct)) return false;
    const target = pickTarget(srcBox, id);
    if (!target) return false;
    if (deliverForward(target, id, item, sourceLabelOf(srcBox), 'ta')) {
      mark(s, id);
      return true;
    }
    return false;
  }

  /* 聊天里我发的消息 → 短信 / 私信，由 TA 转发过去 */
  function scanChat() {
    if (appOff('chat')) return;
    const d = realChat();
    if (!d) return;
    /* 切换联系人后根聊天档案换成另一位：先把新档案里的旧消息全部标成已见，不能当新消息转发 */
    const cid = String((d.profile && d.profile.id) || '');
    if (chatCid !== cid) {
      chatCid = cid;
      chatBooted = true;
      d.messages.forEach(function (m) { if (m && m.id) seen.add(m.id); });
      return;
    }
    const fresh = [];
    d.messages.forEach(function (m) {
      if (!m || !m.id || seen.has(m.id)) return;
      seen.add(m.id);
      if (chatBooted) fresh.push(m);
    });
    if (!chatBooted) { chatBooted = true; return; }
    if (!fresh.length) return;
    fresh.sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (m) {
      if (m.from !== 'me' || m.viaPhone || isForwarded(m)) return;
      /* 拍一拍是聊天里的系统动作，不跟着监视转发当成一句话发去短信 / 私信 */
      if (m.kind === 'poke') return;
      if (!hasContent(payload(m))) return;
      if (!permCan('fwdOut', 'chat', cid)) return;
      const s = load(cid);
      if (!ready(s) || !won(s.fwd.pct)) return;
      const target = pickTarget('chat', cid);
      if (!target) return;
      if (deliverForward(target, cid, m, '聊天', 'ta')) mark(s, cid);
    });
  }

  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chat.v1') scanChat();
  });

  H.relay = {
    KEY: KEY,
    DEFAULTS: clone(DEFAULTS),
    load: load,
    save: save,
    reset: reset,
    autoSms: autoFromThread,
    scanChat: scanChat,
    outgoing: outgoing,
    toChat: toChat,
    toThread: toThread
  };
})();
