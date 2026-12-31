/* yanio · 桌面：独立查岗
   查岗本身有开关、自动节奏（间隔 + 概率）、TA 主动查岗与手动「让 TA 查一次岗」，
   开场 / 追问 / 收网默认从聊天字卡库完全随机抽，只有 check.cardPct 命中时才用字卡库「查岗文案」；
   联系人的雪迹作品多框外发也会进入同一查岗流程（由 xueji.js 执行），
   没有「查岗模式」二选一。开场 / 追问 / 收网全是 1v1 自然口吻，不报「在聊天 / 短信」。
   配置与最近 50 条查岗记录存在 yanio.relay.v1 的 check / checks，不新增存储键。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const uid = H.uid;
  const CHANNELS = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
  const LABEL = { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  function channelApp(ch) { return ch === 'dm' ? 'moments' : ch; }

  /* 查岗文案不再写死在模块里：统一读字卡库「查岗 · 查岗文案」分类（系统预设 + 自行添加），
     分组决定用在哪：开场查岗 / 未回追问 / 收网反馈；自行添加未选分组时默认算开场。
     但这套专属文案只是小概率事件（check.cardPct，默认 10%）；没命中时从聊天字卡库完全随机抽，
     因为正常聊天里我没回消息联系人也会问，不硬套系统查岗卡。 */
  const CHECK_PATH = 'check.查岗文案';
  const GROUPS = { open: '开场查岗', nudge: '未回追问', close: '收网反馈' };
  const CARD_PCT_DEFAULT = 10;

  function contactsApi() {
    try { return window.Y && window.Y.contacts ? window.Y.contacts : null; } catch (e) { return null; }
  }
  function activeCid() {
    const C = contactsApi();
    if (C) return C.activeId();
    try {
      const c = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return (c && c.profile && c.profile.id) || 'ta';
    } catch (e) { return 'ta'; }
  }
  function materialId(cid) { return cid || activeCid(); }
  function contactNameOf(cid) {
    const C = contactsApi();
    if (C) return C.contactName(cid) || '联系人';
    try { return (H.contact && H.contact('sms', cid).name) || '联系人'; } catch (e) { return '联系人'; }
  }
  function normGroup(g) {
    const s = String(g == null ? '' : g).trim();
    if (!s) return '';
    if (s === GROUPS.open || /开场|先开口|open/i.test(s)) return GROUPS.open;
    if (s === GROUPS.nudge || /追问|催|nudge/i.test(s)) return GROUPS.nudge;
    if (s === GROUPS.close || /收网|反馈|抓到|close/i.test(s)) return GROUPS.close;
    return '';
  }
  function readPool(group, builtinOnly, cid) {
    try {
      const M = window.Y && window.Y.materials;
      if (!M || typeof M.pool !== 'function') return [];
      const id = materialId(cid);
      const raw = builtinOnly ? (M.builtin(CHECK_PATH) || []) : (M.pool(id, CHECK_PATH) || []);
      const out = [];
      const seen = {};
      raw.forEach(function (it) {
        if (!it) return;
        const text = String(typeof it === 'string' ? it : (it.text || it.title || '')).trim();
        if (!text || seen[text]) return;
        const g = normGroup(it && typeof it === 'object' ? it.group : '');
        const bucket = g || GROUPS.open;
        if (bucket !== group) return;
        seen[text] = 1;
        out.push(text);
      });
      return out;
    } catch (e) { return []; }
  }
  function pools(cid) {
    return {
      open: readPool(GROUPS.open, false, cid),
      nudge: readPool(GROUPS.nudge, false, cid),
      close: readPool(GROUPS.close, false, cid)
    };
  }
  function builtinPools() {
    return {
      open: readPool(GROUPS.open, true),
      nudge: readPool(GROUPS.nudge, true),
      close: readPool(GROUPS.close, true)
    };
  }
  function pickGroup(group, cid) {
    const list = readPool(group, false, cid);
    return list.length ? pick(list) : '';
  }
  /* 完全随机：从正常聊天字卡池（主字卡 + reply.* 全部启用的文字卡）里抽一句；
     系统预设 / 自行添加都走字卡库停用开关，图片 / 语音 / 表情包不当纯文字发。 */
  function chatTextPool(cid) {
    try {
      const M = window.Y && window.Y.materials;
      if (!M || typeof M.pool !== 'function') return [];
      if (M.invalidate) M.invalidate();
      const id = materialId(cid);
      const paths = ['import.主字卡'];
      try {
        (M.categories ? M.categories('chat') : []).forEach(function (c) {
          if (c && c.path && paths.indexOf(c.path) < 0) paths.push(c.path);
        });
      } catch (e) {}
      const out = [];
      const seen = {};
      paths.forEach(function (p) {
        let list = [];
        try { list = M.pool(id, p) || []; } catch (e) { list = []; }
        list.forEach(function (it) {
          if (!it || it.src || it.audio || it.kind === 'voice' || it.media === '语音') return;
          const text = String(typeof it === 'string' ? it : (it.text || it.title || it.name || '')).replace(/\s+/g, ' ').trim();
          if (!text || seen[text]) return;
          seen[text] = 1;
          out.push(text);
        });
      });
      return out;
    } catch (e) { return []; }
  }
  function cardPctOf(cfg) {
    const v = Number(cfg && cfg.cardPct);
    return isFinite(v) ? Math.max(0, Math.min(100, v)) : CARD_PCT_DEFAULT;
  }
  /* 查岗开场 / 追问 / 收网：按「查岗专属文案概率」决定是否抽字卡库「查岗文案」；
     没命中就从聊天字卡库完全随机抽一句。 */
  function pickLine(group, cid, cfg) {
    const g = GROUPS[group] || group;
    const special = pickGroup(g, cid);
    const pct = cardPctOf(cfg);
    const useSpecial = pct > 0 && Math.random() * 100 < pct;
    if (useSpecial) return special || pick(chatTextPool(cid)) || '';
    const rand = pick(chatTextPool(cid));
    if (rand) return rand;
    return pct > 0 ? (special || '') : '';
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }
  /* 记录里保留的简短回复摘要：文字截断，图片 / 语音 / 表情给类型名 */
  function replyPreview(m) {
    if (!m) return '';
    const kind = m.kind || 'text';
    if (kind === 'image' || kind === 'pic' || kind === 'gif') return String(m.text || '').trim() || (m.sticker ? '[表情包]' : '[图片]');
    if (kind === 'sticker') return String(m.text || '').trim() || (m.img ? '[表情包]' : '[表情]');
    if (kind === 'voice') return '[语音]';
    if (kind === 'emoji') return String(m.text || '[表情]').slice(0, 40);
    if (kind === 'card') return String(m.text || (m.card && m.card.quote) || m.url || '').slice(0, 80);
    return String(m.text || '').slice(0, 80);
  }
  function normProbe(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const n = function (v) { const x = Number(v); return isFinite(x) ? Math.max(0, Math.min(9999, Math.round(x))) : 0; };
    const p = {
      chat: n(raw.chat), sms: n(raw.sms), dm: n(raw.dm), moments: n(raw.moments),
      lastAt: Math.max(0, Number(raw.lastAt) || 0)
    };
    if (raw.lastCh) p.lastCh = String(raw.lastCh).slice(0, 12);
    if (raw.lastText) p.lastText = String(raw.lastText).slice(0, 80);
    return (p.chat || p.sms || p.dm || p.moments || p.lastAt) ? p : null;
  }
  /* TA 主动查岗前先「看」一下我最近 6 小时的动静：
     聊天 / 短信 / 私信里我发的消息 + 我发的动态。只读，不改任何数据。 */
  function userActivitySince(cid, now) {
    now = now || Date.now();
    const floor = now - 6 * 3600e3;
    const probe = { chat: 0, sms: 0, dm: 0, moments: 0, lastAt: 0, lastCh: '', lastText: '' };
    function eat(list, ch) {
      (list || []).forEach(function (m) {
        if (!m || m.from !== 'me') return;
        if (m.viaPhone || m.fwd || m.snow || m.checkReply || m.checkId) return;
        if (m.kind === 'poke') return;
        const at = Number(m.at) || 0;
        if (!at || at < floor) return;
        probe[ch] += 1;
        if (at > probe.lastAt) { probe.lastAt = at; probe.lastCh = ch; probe.lastText = replyPreview(m); }
      });
    }
    try { if (!appOff('chat')) eat(channelMessages('chat', cid), 'chat'); } catch (e) {}
    try { if (!appOff('sms')) eat(channelMessages('sms', cid), 'sms'); } catch (e) {}
    try { if (!appOff('moments')) eat(channelMessages('dm', cid), 'dm'); } catch (e) {}
    try {
      if (appOff('moments')) return probe.lastAt ? normProbe(probe) : null;
      const ms = (H.S && Array.isArray(H.S.moments)) ? H.S.moments : [];
      ms.forEach(function (p) {
        if (!p || p.by) return;
        const at = Number(p.at) || 0;
        if (!at || at < floor) return;
        probe.moments += 1;
        if (at > probe.lastAt) { probe.lastAt = at; probe.lastCh = 'moments'; probe.lastText = String(p.text || '').slice(0, 60); }
      });
    } catch (e) {}
    return probe.lastAt ? normProbe(probe) : null;
  }
  function dndOn() {
    try { return !!(window.Y && window.Y.system && window.Y.system.isDnd && window.Y.system.isDnd()); }
    catch (e) { return false; }
  }
  function timeMs(v, unit, def) {
    try { if (window.Y && window.Y.util && window.Y.util.timeMs) return window.Y.util.timeMs(v, unit, def, 'min'); } catch (e) {}
    return Math.max(1, Number(v) || def) * 60e3;
  }
  /* 12s 一拍会遍历所有联系人：同一份 raw 的查岗配置归一化一次就够，写入后丢掉缓存 */
  let relayCache = null;
  function relayRawStr() {
    try { return localStorage.getItem('yanio.relay.v1') || ''; } catch (e) { return ''; }
  }
  function relayDoc(cid) {
    try {
      if (!H.relay || !H.relay.load) return null;
      const raw = relayRawStr();
      if (!relayCache || relayCache.raw !== raw) relayCache = { raw: raw, byCid: Object.create(null) };
      let key = cid;
      if (key == null || key === '') {
        try { key = (window.Y && Y.contacts && Y.contacts.activeId) ? (Y.contacts.activeId() || 'ta') : 'ta'; } catch (e) { key = 'ta'; }
      }
      key = String(key);
      if (!Object.prototype.hasOwnProperty.call(relayCache.byCid, key)) {
        relayCache.byCid[key] = H.relay.load(cid);
      }
      return relayCache.byCid[key];
    } catch (e) { return null; }
  }
  /* 查岗扫描 / 自动掷点 / 联动回写都是后台流程，不是用户改设置：
     静音落盘，别让全局「已保存」提示在发消息后误弹出来 */
  function saveRelay(o, cid) {
    try {
      if (!(H.relay && H.relay.save)) return null;
      const write = function () { const r = H.relay.save(o, cid); relayCache = null; return r; };
      if (window.Y && Y.util && Y.util.quiet) return window.Y.util.quiet(write);
      return write();
    } catch (e) { relayCache = null; return null; }
  }
  function emitUpdated() {
    try { window.dispatchEvent(new CustomEvent('yanio:check-updated')); } catch (e) {}
  }
  function hasPending(o, cid) {
    const list = (o && Array.isArray(o.checks)) ? o.checks : [];
    const multi = !o || !o.check || o.check.multiPending !== false;
    if (!cid || !multi) {
      return list.some(function (r) { return r && r.state === 'pending'; });
    }
    return list.some(function (r) {
      if (!r || r.state !== 'pending') return false;
      /* 旧记录没有 contactId 就不属于任何联系人，不再按当前联系人兜底 */
      return !!r.contactId && String(r.contactId) === String(cid);
    });
  }
  /* 雪迹触发的查岗待回复作品存在 yanio.snow.v1 的 work.checkInfo 里，与文字查岗共用一套记录展示 */
  function hasSnowPending(cid) {
    try {
      return !!(window.YanioSnow && typeof window.YanioSnow.checkPending === 'function' && window.YanioSnow.checkPending(cid));
    } catch (e) { return false; }
  }
  function pendingAny(o, cid) {
    if (hasPending(o, cid)) return true;
    if (hasSnowPending(cid)) return true;
    return false;
  }
  /* 12s 查岗补扫会反复读雪迹 ext：按原始串缓存，整份雪迹（作品多时 200KB+）只解析一次 */
  let snowExtCache = null;
  function snowExtFor(cid) {
    try {
      const raw = localStorage.getItem('yanio.snow.v1') || '';
      if (!snowExtCache || snowExtCache.raw !== raw) snowExtCache = { raw: raw, byCid: Object.create(null) };
      const id = String(cid || activeCid());
      if (Object.prototype.hasOwnProperty.call(snowExtCache.byCid, id)) return snowExtCache.byCid[id];
      let ext = {};
      if (raw) {
        const docAll = JSON.parse(raw);
        let doc = docAll;
        if (docAll && id !== 'ta') {
          const map = docAll.byContact && typeof docAll.byContact === 'object' ? docAll.byContact : null;
          doc = map && map[id] ? map[id] : null;
        }
        const e = doc && doc.settings && doc.settings.ext;
        if (e && typeof e === 'object') ext = e;
      }
      snowExtCache.byCid[id] = ext;
      return ext;
    } catch (e) { return {}; }
  }
  /* 无模式统一查岗：2/3 框概率、追问冷却、回复同步以雪迹 ext 为准，旧档没有时回退 check 配置 */
  function sharedOf(cid, c, key) {
    const ext = snowExtFor(cid);
    if (ext && ext[key] != null) return ext[key];
    return c ? c[key] : undefined;
  }
  function findRec(o, id) {
    if (!o || !Array.isArray(o.checks)) return null;
    for (let i = 0; i < o.checks.length; i++) if (o.checks[i] && o.checks[i].id === id) return o.checks[i];
    return null;
  }
  function updateRec(id, fn) {
    const o = relayDoc();
    const r = findRec(o, id);
    if (!r) return;
    fn(r);
    saveRelay(o);
    emitUpdated();
  }

  /* ---------------- 聊天 / 短信 / 私信写入（按联系人） ---------------- */
  function chatForDeliver(cid) {
    const id = String(cid || activeCid());
    const C = contactsApi();
    let d = null;
    if (C && C.chatDoc) {
      try { d = C.chatDoc(id); } catch (e) { d = null; }
    }
    /* 取不到该联系人档案就新建一份空的，绝不回落到当前 active 联系人的档案 */
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.messages)) d.messages = [];
    if (!d.profile) d.profile = { id: id, name: contactNameOf(id), me: '用户', status: 'yanio · 在线' };
    if (!d.profile.id) d.profile.id = id;
    if (!d.meta) d.meta = {};
    if (!d.v) d.v = 1;
    return d;
  }
  function saveChatForDeliver(d, cid) {
    try {
      const id = String(cid || activeCid());
      const C = contactsApi();
      if (C && C.saveChatDoc) return C.saveChatDoc(id, d) !== false;
      const active = C && C.activeId ? String(C.activeId() || '') : '';
      const key = (active && id !== active && C && C.ARCHIVE_PREFIX) ? (C.ARCHIVE_PREFIX + id) : 'yanio.chat.v1';
      localStorage.setItem(key, JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }
  function fireChatStorage(raw, cid) {
    try {
      const C = contactsApi();
      const id = cid || activeCid();
      const key = (C && id !== C.activeId()) ? (C.ARCHIVE_PREFIX + id) : 'yanio.chat.v1';
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: key, newValue: raw, oldValue: null, storageArea: localStorage, url: location.href });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = key;
        ev.newValue = raw;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  function ensureThread(ch, cid) {
    try {
      if (ch === 'dm') return H.ensureDmThread ? H.ensureDmThread(cid) : null;
      return H.ensureContactThread ? H.ensureContactThread(cid) : null;
    } catch (e) { return null; }
  }
  function rawThread(ch, cid) {
    if (!H.S || !Array.isArray(H.S.sms)) return null;
    const id = cid || activeCid();
    const wantId = (ch === 'dm' ? 'dm-' : 'sms-') + id;
    return H.S.sms.filter(function (x) { return x && x.id === wantId; })[0] || null;
  }
  function channelMessages(ch, cid) {
    const id = cid || activeCid();
    if (ch === 'chat') {
      try {
        const C = contactsApi();
        const d = (C && C.chatDoc) ? C.chatDoc(id)
          : (window.Y && window.Y.store && window.Y.store.chat ? window.Y.store.chat() : null);
        return d && Array.isArray(d.messages) ? d.messages : [];
      } catch (e) { return []; }
    }
    if (ch === 'qchat' || ch === 'vchat' || ch === 'tchat' || ch === 'music') {
      try {
        const key = ch === 'music' ? 'yanio.music.v1' : (ch === 'tchat' ? 'yanio.tchat.v1' : (ch === 'vchat' ? 'yanio.vchat.v1' : 'yanio.qchat.v1'));
        const raw = localStorage.getItem(key);
        const doc = raw ? JSON.parse(raw) : null;
        if (!doc) return [];
        if (ch === 'qchat') return (doc.threads && doc.threads[id] && Array.isArray(doc.threads[id].msgs)) ? doc.threads[id].msgs : [];
        if (ch === 'vchat') return (doc.chats && Array.isArray(doc.chats[id])) ? doc.chats[id] : [];
        if (ch === 'tchat') return (doc.chats && doc.chats[id] && Array.isArray(doc.chats[id].messages)) ? doc.chats[id].messages : [];
        return (doc.dms && doc.dms[id] && Array.isArray(doc.dms[id].messages)) ? doc.dms[id].messages : [];
      } catch (e) { return []; }
    }
    const t = rawThread(ch, id);
    return t && Array.isArray(t.msgs) ? t.msgs : [];
  }
  function emitContactMessage(t, m, fwd) {
    try {
      window.dispatchEvent(new CustomEvent('yanio:contact-message', {
        detail: {
          id: t.id, name: t.name, at: m.at,
          kind: m.kind || '', sticker: m.sticker ? 1 : 0,
          img: String(m.img || m.src || '').trim(),
          text: m.text || (m.kind === 'image' ? '[图片]' : ''),
          fwd: fwd || undefined,
          contactId: (contactsApi() && contactsApi().contactFromThreadId && contactsApi().contactFromThreadId(t.id) || {}).id || ''
        }
      }));
    } catch (e) {}
  }
  function messageFlags(m, opts) {
    if (opts.fwd) m.fwd = String(opts.fwd);
    if (opts.checkId) m.checkId = String(opts.checkId);
    if (opts.checkReply) m.checkReply = 1;
    if (opts.checkNudge) m.checkNudge = 1;
    if (opts.checkFeedback) m.checkFeedback = 1;
    return m;
  }
  function pushText(ch, text, opts) {
    opts = opts || {};
    const at = Number(opts.at) || Date.now();
    const fromUser = opts.from === 'me';
    const cid = opts.contactId || activeCid();
    if (ch === 'chat') {
      const d = chatForDeliver(cid);
      const m = messageFlags({
        id: uid('chk-'), from: fromUser ? 'me' : 'ta', kind: 'text',
        text: String(text == null ? '' : text), at: at, fav: false, taFav: 0
      }, opts);
      d.messages.push(m);
      const ok = saveChatForDeliver(d, cid);
      if (ok) fireChatStorage(JSON.stringify(d), cid);
      return ok;
    }
    if (ch === 'qchat' || ch === 'vchat' || ch === 'tchat' || ch === 'music') {
      if (appOff(channelApp(ch))) return false;
      if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
      const extra = {};
      if (opts.fwd) extra.fwd = String(opts.fwd);
      if (opts.checkId) extra.checkId = String(opts.checkId);
      if (opts.checkReply) extra.checkReply = 1;
      if (opts.checkNudge) extra.checkNudge = 1;
      if (opts.checkFeedback) extra.checkFeedback = 1;
      return !!H.chatBox.deliver(ch, cid, { text: String(text == null ? '' : text), at: at, fwd: opts.fwd || '', extra: extra }, { from: fromUser ? 'me' : 'ta' });
    }
    const t = ensureThread(ch, cid);
    if (!t || !Array.isArray(t.msgs)) return false;
    const m = messageFlags({
      from: fromUser ? 'me' : 'them', kind: 'text',
      text: String(text == null ? '' : text), at: at
    }, opts);
    t.msgs.push(m);
    H.save();
    if (!fromUser) emitContactMessage(t, m, !!opts.fwd);
    return true;
  }
  function replyPayload(m) {
    const kind = m.kind || 'text';
    if (kind === 'image' || kind === 'pic' || kind === 'gif') {
      const out = { kind: 'image', img: String(m.img || m.src || ''), text: String(m.text || '') };
      if (m.sticker) out.sticker = 1;
      return out;
    }
    if (kind === 'sticker') {
      if (m.img || m.src) return { kind: 'image', img: String(m.img || m.src), text: '', sticker: 1 };
      return { kind: 'sticker', text: String(m.text || '') };
    }
    if (kind === 'voice') return { kind: 'voice', dur: Number(m.dur) || 4, audio: String(m.audio || '') };
    if (kind === 'emoji') {
      const out = { kind: 'emoji', text: String(m.text || '') };
      if (m.big) out.big = 1;
      return out;
    }
    if (kind === 'card') return { kind: 'text', text: String(m.text || (m.card && m.card.quote) || m.url || '') };
    return { kind: 'text', text: String(m.text || '') };
  }
  function pushSynced(ch, item, rec, at) {
    const base = { fwd: '查岗', checkId: rec.id, checkReply: 1, at: at };
    const cid = rec.contactId || activeCid();
    if (ch === 'chat') {
      const d = chatForDeliver(cid);
      const m = messageFlags(Object.assign({ id: uid('chk-'), from: 'me', fav: false, taFav: 0 }, base, item), {});
      d.messages.push(m);
      const ok = saveChatForDeliver(d, cid);
      if (ok) fireChatStorage(JSON.stringify(d), cid);
      return ok;
    }
    if (ch === 'qchat' || ch === 'vchat' || ch === 'tchat' || ch === 'music') {
      if (appOff(channelApp(ch))) return false;
      if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
      const extra = { fwd: '查岗', checkId: rec.id, checkReply: 1 };
      return !!H.chatBox.deliver(ch, cid, { text: String((item && item.text) || ''), img: String((item && (item.img || item.src)) || ''), at: at, fwd: '查岗', extra: extra }, { from: 'me' });
    }
    const t = ensureThread(ch, cid);
    if (!t || !Array.isArray(t.msgs)) return false;
    const m = messageFlags(Object.assign({ from: 'me' }, base, item), {});
    t.msgs.push(m);
    H.save();
    return true;
  }

  /* ---------------- 回复 / 追问 ---------------- */
  function isReplyMsg(m, rec) {
    if (!m || m.from !== 'me') return false;
    if (m.viaPhone || m.fwd || m.snow || m.checkReply) return false;
    if (m.kind === 'poke') return false;
    const at = Number(m.at) || 0;
    return at > (Number(rec.at) || 0);
  }
  function findReply(rec) {
    if (!rec || !rec.contactId) return null;
    let best = null;
    const cid = rec.contactId;
    (rec.channels || []).forEach(function (ch) {
      channelMessages(ch, cid).forEach(function (m) {
        if (!isReplyMsg(m, rec)) return;
        const at = Number(m.at) || 0;
        if (!best || at < best.at) best = { channel: ch, at: at, m: m };
      });
    });
    return best;
  }
  function completeReply(rec, found, cfg, now) {
    rec.state = 'replied';
    rec.repliedIn = found.channel;
    rec.repliedAt = Number(found.at) || now;
    rec.replyText = replyPreview(found.m);
    const targets = (rec.channels || []).filter(function (ch) { return ch !== found.channel; });
    if (cfg.syncReply !== false) {
      const item = replyPayload(found.m);
      targets.forEach(function (ch) {
        try { pushSynced(ch, item, rec, now); } catch (e) {}
      });
    }
    const line = pickLine(GROUPS.close, rec.contactId || activeCid(), cfg);
    if (line) {
      targets.forEach(function (ch) {
        try {
          pushText(ch, line, { from: 'contact', contactId: rec.contactId || activeCid(), fwd: '查岗', checkId: rec.id, checkFeedback: 1 });
        } catch (e) {}
      });
      rec.feedbackText = line;
      rec.feedbackAt = now;
    }
  }
  function processNudge(rec, now, text) {
    if (!rec || !rec.contactId || rec.nudged || dndOn() || !text) return false;
    const pool = shuffle((rec.channels || []).slice());
    for (let i = 0; i < pool.length; i++) {
      try {
        if (pushText(pool[i], text, { from: 'contact', contactId: rec.contactId || activeCid(), checkId: rec.id, checkNudge: 1 })) {
          rec.nudged = true;
          rec.nudgedAt = now;
          rec.nudgeText = String(text);
          return true;
        }
      } catch (e) {}
    }
    return false;
  }
  function scanChecks() {
    if (appOff('checkin')) return;
    const o = relayDoc();
    if (!o || !Array.isArray(o.checks) || !o.checks.length) return;
    const cfg = o.check || {};
    const now = Date.now();
    let changed = false;
    o.checks.slice().forEach(function (rec) {
      if (!rec || rec.state !== 'pending') return;
      const ro = rec.contactId ? relayDoc(rec.contactId) : null;
      const cfg = (ro && ro.check) || (relayDoc() || {}).check || {};
      /* 总开关关闭：暂停待回复查岗的追问 / 收网，不继续往聊天里发消息 */
      if (!cfg || cfg.on === false) return;
      const coolMs = timeMs(sharedOf(rec.contactId || activeCid(), cfg, 'nudgeCool'), sharedOf(rec.contactId || activeCid(), cfg, 'nudgeCoolUnit'), 15);
      /* 没有 contactId 的旧待回复记录：没有绑定联系人就不去任何人的会话里找回复，直接收尾 */
      if (!rec.contactId) { rec.state = 'closed'; changed = true; return; }
      const found = findReply(rec);
      if (found) {
        const mergedCfg = Object.assign({}, cfg, { syncReply: sharedOf(rec.contactId || activeCid(), cfg, 'syncReply') });
        completeReply(rec, found, mergedCfg, now);
        changed = true;
        return;
      }
      /* 追问后仍没有回音：再等一个追问冷却就收尾，避免一直占着待查岗 */
      if (rec.nudged) {
        if (now - (Number(rec.nudgedAt) || 0) >= coolMs) {
          rec.state = 'closed';
          changed = true;
        }
        return;
      }
      if (now - (Number(rec.at) || 0) < coolMs) return;
      /* 免打扰期间先不追问；字卡库没启用任何追问文案就直接收尾 */
      if (dndOn()) return;
      const text = pickLine(GROUPS.nudge, rec.contactId || activeCid(), cfg);
      if (!text) {
        rec.state = 'closed';
        changed = true;
        return;
      }
      if (processNudge(rec, now, text)) changed = true;
      else {
        rec.state = 'closed';
        changed = true;
      }
    });
    if (changed) {
      saveRelay(o);
      emitUpdated();
    }
  }

  /* ---------------- 偷拿手机 / 换状态联动（查岗触发时各掷一次） ---------------- */
  function replyCfg(cid) {
    try { return window.Y && window.Y.reply && window.Y.reply.load ? window.Y.reply.load(cid) : null; }
    catch (e) { return null; }
  }
  function stealFromChatBox(cid) {
    try {
      const R = window.Y && window.Y.reply;
      const cfg = replyCfg(cid);
      if (!R || !R.pickSteal || !R.makeStealRecord || !cfg) return '';
      const id = cid || activeCid();
      const doc = chatForDeliver(id);
      const picked = R.pickSteal(doc, cfg);
      if (!picked || !picked.item) return '';
      const rec = R.makeStealRecord(picked.item) || null;
      if (!rec) return '';
      rec.from = 'me';
      rec.viaPhone = 1;
      rec.viaSender = 'contact';
      rec.viaSenderId = id;
      rec.viaSenderName = contactNameOf(id);
      rec.at = Date.now();
      doc.messages.push(rec);
      if (!doc.meta) doc.meta = {};
      doc.meta.lastStealAt = rec.at;
      const ok = saveChatForDeliver(doc, id);
      if (ok) fireChatStorage(JSON.stringify(doc), id);
      return ok ? 'chat' : '';
    } catch (e) { return ''; }
  }
  function rollSteal(recId) {
    try {
      if (dndOn()) return;
      const R = window.Y && window.Y.reply;
      const o0 = relayDoc();
      const rec0 = findRec(o0, recId);
      if (!rec0) return;
      const cid = rec0.contactId || activeCid();
      const cfg = replyCfg(cid);
      const s = (cfg && cfg.steal) || {};
      if (!s.on) return;
      const cd = chatForDeliver(cid);
      const last = Number(cd.meta && cd.meta.lastStealAt) || 0;
      const cool = timeMs(s.cool, s.coolUnit, 20);
      if (last && Date.now() - last < cool) return;
      if (!(Math.random() * 100 < (Number(s.pct) || 0))) return;
      const canMoment = typeof H.stealMomentReady === 'function' && H.stealMomentReady(cid);
      let done = '';
      /* 文字查岗与雪迹查岗共用「偷拿手机 → 优先去动动态」概率（reply.steal.momentPct） */
      const momentPct = isFinite(Number(s.momentPct)) ? Number(s.momentPct) : 50;
      if (canMoment && momentPct > 0 && Math.random() * 100 < momentPct) {
        done = typeof H.stealMomentFromPhone === 'function' ? H.stealMomentFromPhone({ contactId: cid }) : '';
      }
      if (!done) {
        const pool = shuffle((rec.channels || []).slice());
        for (let i = 0; i < pool.length && !done; i++) {
          const ch = pool[i];
          if (ch === 'chat') done = stealFromChatBox(cid);
          else if (typeof H.stealMessageNow === 'function') {
            const res = H.stealMessageNow(ch, { contactId: cid });
            if (res && res.ok) done = ch;
          }
        }
      }
      if (!done && canMoment && typeof H.stealMomentFromPhone === 'function') {
        done = H.stealMomentFromPhone({ contactId: cid });
      }
      if (done) updateRec(recId, function (r) { r.steal = String(done); });
    } catch (e) {}
  }
  function statusStateRead() {
    try {
      const o = JSON.parse(localStorage.getItem('yanio.status.state.v1') || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function statusStateWrite(all) {
    try { localStorage.setItem('yanio.status.state.v1', JSON.stringify(all)); return true; }
    catch (e) { return false; }
  }
  function fallbackStatusDirect(targetCid) {
    if (appOff('chat')) return;
    const all = statusStateRead();
    const SS = window.Y && window.Y.statusState;
    const cid = targetCid || (SS ? SS.activeId() : 'ta');
    const chatPool = [['在线', 'online'], ['刚刚在线', 'justnow'], ['忙碌', 'busy'], ['请勿打扰', 'dnd'], ['暂时离开', 'away'], ['休息中', 'rest'], ['隐身', 'invisible']];
    const moodPool = [['😊', '开心'], ['😌', '平静'], ['💭', '想念'], ['🌷', '安心'], ['😏', '调皮'], ['😴', '疲惫'], ['🤍', '宁静']];
    const cp = pick(chatPool), mp = pick(moodPool);
    const now = Date.now();
    const me = SS ? SS.state(all, cid, 'me', true) : (all.me && typeof all.me === 'object' ? all.me : {});
    const oldChat = me.chat && typeof me.chat === 'object' ? me.chat : null;
    const oldMood = me.mood && typeof me.mood === 'object' ? me.mood : null;
    const nextChat = { id: 'chk-chat-' + cp[1], text: cp[0], tone: cp[1], at: now, until: 0, by: 'ta' };
    const nextMood = { id: 'chk-mood-' + mp[1], text: mp[1], emoji: mp[0], at: now, until: 0, by: 'ta' };
    function snapChat(x) { return { id: String(x.id || ''), text: String(x.text || '在线').slice(0, 24), tone: x.tone || 'online', at: Number(x.at) || now, by: x.by || '' }; }
    function snapMood(x) { return { id: String(x.id || ''), text: String(x.text || '').slice(0, 24), emoji: Array.from(String(x.emoji || '💬')).slice(0, 8).join(''), at: Number(x.at) || now, by: x.by || '' }; }
    function push(type, oldE, newE) {
      let arr;
      if (SS) arr = SS.history(all, cid, 'me', type, true);
      else {
        const hist = all.history && typeof all.history === 'object' ? all.history : (all.history = {});
        const hm = hist.me && typeof hist.me === 'object' ? hist.me : (hist.me = {});
        arr = Array.isArray(hm[type]) ? hm[type] : (hm[type] = []);
      }
      if (oldE && !arr.length) arr.push(type === 'chat' ? snapChat(oldE) : snapMood(oldE));
      const key = function (x) {
        return type === 'chat' ? [x.id, x.text, x.tone].join('|') : [x.id, x.text, x.emoji].join('|');
      };
      if (!oldE || key(oldE) !== key(newE)) arr.push(newE);
      if (arr.length > 60) arr.splice(0, arr.length - 60);
    }
    push('chat', oldChat, snapChat(nextChat));
    push('mood', oldMood, snapMood(nextMood));
    me.chat = nextChat;
    me.mood = nextMood;
    if (!SS) all.me = me;
    const note = { text: '梦角把你的状态改成了：' + cp[0] + ' · ' + mp[0] + mp[1], at: now };
    if (SS) SS.setNote(all, cid, note); else all.statusNote = note;
    statusStateWrite(all);
    try {
      var sc = window.Y && window.Y.statusConfig;
      if (sc && typeof sc.notifyChange === 'function') {
        sc.notifyChange('', '把你的状态改成了：' + cp[0] + ' · ' + mp[0] + mp[1], now, cid);
      }
    } catch (e) {}
  }
  function statusDirectNow(cid) {
    if (appOff('chat')) return;
    const C = contactsApi();
    const active = C ? String(C.activeId() || '') : activeCid();
    const target = cid ? String(cid) : active;
    if (target === active) {
      const cf = document.getElementById('chat-frame');
      let st = null;
      try { st = cf && cf.contentWindow && cf.contentWindow.YanioStatus; } catch (e) {}
      if (st && typeof st.direct === 'function') {
        try { st.direct(); return; } catch (e) {}
      }
    }
    fallbackStatusDirect(target);
  }
  function statusRequestNow(recId, cid) {
    if (appOff('chat')) return;
    const C = contactsApi();
    const active = C ? String(C.activeId() || '') : activeCid();
    const target = cid ? String(cid) : active;
    const chatView = document.getElementById('view-chat');
    const visible = target === active && !!(chatView && !chatView.hidden && !document.hidden);
    if (visible) {
      const cf = document.getElementById('chat-frame');
      let st = null;
      try { st = cf && cf.contentWindow && cf.contentWindow.YanioStatus; } catch (e) {}
      if (st && typeof st.request === 'function') {
        try { st.request(); updateRec(recId, function (r) { r.statusAction = 'request'; }); return; } catch (e) {}
      }
    }
    if (H.confirm) {
      H.confirm('TA 想换你的状态', 'TA 想把你现在的在线状态 / 心情换掉，同意吗？', '同意').then(function (ok) {
        if (ok) {
          statusDirectNow(target);
          updateRec(recId, function (r) { r.statusAction = 'request-direct'; });
        } else {
          updateRec(recId, function (r) { r.statusAction = 'request-declined'; });
        }
      }, function () {
        updateRec(recId, function (r) { r.statusAction = 'request-declined'; });
      });
    } else {
      statusDirectNow(target);
      updateRec(recId, function (r) { r.statusAction = 'request-direct'; });
    }
  }
  function rollStatus(recId, targetCid) {
    if (appOff('chat')) return;
    try {
      const S = window.Y && window.Y.statusConfig;
      if (!S) return;
      const all0 = statusStateRead();
      const rec0 = findRec(relayDoc(), recId);
      const cid = targetCid || (rec0 && rec0.contactId) || activeCid();
      const c = S.load(cid);
      if (!c || !c.enabled) return;
      const all = all0;
      const SS = window.Y && window.Y.statusState;
      const now = Date.now();
      const cool = timeMs(c.cooldownMin, c.cooldownMinUnit, 30);
      const autoAt = SS ? Number(SS.getAutoAt(all, cid)) || 0 : Number(all.autoAt) || 0;
      if (autoAt && now - autoAt < cool) return;
      const direct = Number(c.directProb) || 0;
      const req = Number(c.requestProb) || 0;
      const r = Math.random() * 100;
      const action = r < direct ? 'direct' : (r < direct + req ? 'request' : '');
      if (!action) return;
      if (SS) SS.setAutoAt(all, cid, now); else all.autoAt = now;
      statusStateWrite(all);
      if (action === 'direct') {
        updateRec(recId, function (x) { x.statusAction = 'direct'; });
        statusDirectNow(cid);
      } else {
        updateRec(recId, function (x) { x.statusAction = 'request'; });
        statusRequestNow(recId, cid);
      }
    } catch (e) {}
  }
  function rollLinkage(recId) {
    try {
      const o = relayDoc();
      const rec = findRec(o, recId);
      const ro = (rec && rec.contactId) ? relayDoc(rec.contactId) : o;
      const c = (ro && ro.check) || {};
      const stealPct = isFinite(Number(c.linkStealPct)) ? Number(c.linkStealPct) : 100;
      const statusPct = isFinite(Number(c.linkStatusPct)) ? Number(c.linkStatusPct) : 100;
      if (stealPct > 0 && Math.random() * 100 < stealPct) rollSteal(recId);
      if (statusPct > 0 && Math.random() * 100 < statusPct) rollStatus(recId, rec && rec.contactId);
    } catch (e) {}
  }

  /* ---------------- 发起查岗 ---------------- */
  function pickCheckContact(c, opts) {
    const C = contactsApi();
    if (opts && opts.contactId) return String(opts.contactId);
    if (!C) return activeCid();
    return C.weightedPick(c && c.contactWeights, activeCid());
  }
  function checkAllowedBoxes(cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (P && typeof P.allowed === 'function') return P.allowed('proact', cid) || [];
    } catch (e) {}
    return CHANNELS.slice();
  }
  /* 回复设置「跟随当前聊天框」：开着跟随时，主动 / 自动查岗只发到当前聊天框，不再多框乱发 */
  function followBoxFor(cid) {
    try {
      const R = window.Y && window.Y.reply;
      if (!R || typeof R.followState !== 'function') return '';
      const st = R.followState(cid);
      if (!st || !st.on) return '';
      return st.box || '';
    } catch (e) { return ''; }
  }
  function pickChannels(c, cid, manual) {
    if (!manual) {
      const fb = followBoxFor(cid);
      if (fb) {
        if (CHANNELS.indexOf(fb) < 0) return [];
        if (checkAllowedBoxes(cid).indexOf(fb) < 0) return [];
        if (appOff(channelApp(fb))) return [];
        return [fb];
      }
    }
    const w = {
      chat: isFinite(Number(c && c.chatPct)) ? Number(c.chatPct) : 100,
      sms: isFinite(Number(c && c.smsPct)) ? Number(c.smsPct) : 100,
      dm: isFinite(Number(c && c.dmPct)) ? Number(c.dmPct) : 100,
      qchat: isFinite(Number(c && c.qchatPct)) ? Number(c.qchatPct) : 100,
      vchat: isFinite(Number(c && c.vchatPct)) ? Number(c.vchatPct) : 100,
      tchat: isFinite(Number(c && c.tchatPct)) ? Number(c.tchatPct) : 100,
      music: isFinite(Number(c && c.musicPct)) ? Number(c.musicPct) : 100
    };
    const allowed = checkAllowedBoxes(cid);
    const alive = function (ch) { return !appOff(channelApp(ch)); };
    const pool = CHANNELS.filter(function (ch) { return w[ch] > 0 && allowed.indexOf(ch) >= 0 && alive(ch); });
    if (!pool.length) {
      const fb = CHANNELS.filter(function (ch) { return allowed.indexOf(ch) >= 0 && alive(ch); });
      return fb.length ? [fb[0]] : [];
    }
    const twoPct = Number(sharedOf(cid, c, 'twoPct')) || 0;
    const threePct = Number(sharedOf(cid, c, 'threePct')) || 0;
    const roll = Math.random() * 100;
    let count = 1;
    if (roll < threePct) count = 3;
    else if (roll < threePct + twoPct) count = 2;
    count = Math.max(1, Math.min(count, pool.length));
    /* 按权重排序：权重高的先选，同权重随机 */
    const ordered = pool.slice().sort(function (a, b) {
      return (w[b] - w[a]) || (Math.random() - 0.5);
    });
    if (count > 1 && ordered.indexOf('chat') >= 0) {
      ordered.splice(ordered.indexOf('chat'), 1);
      ordered.unshift('chat');
    }
    return ordered.slice(0, count);
  }
  function startCheck(opts) {
    opts = opts || {};
    if (appOff('checkin')) return { ok: false, reason: 'off' };
    const target = opts.contactId ? String(opts.contactId) : '';
    const o0 = relayDoc(target || undefined);
    if (!o0 || !o0.check) return { ok: false, reason: 'store' };
    const c0 = o0.check;
    if (!c0.on) return { ok: false, reason: 'off' };
    const proactive = opts.source === 'proactive';
    if (!proactive && !opts.manual && !c0.auto) return { ok: false, reason: 'auto-off' };
    const cid = target || pickCheckContact(c0, opts);
    /* 没指定目标时按权重选出的联系人可能与 active 不同：后续读配置 / 写冷却都落到那位联系人自己的配置 */
    const o = (target || cid === activeCid()) ? o0 : relayDoc(cid);
    const c = (o && o.check) || c0;
    if (!c.on) return { ok: false, reason: 'off' };
    if (pendingAny(o, cid)) return { ok: false, reason: 'pending' };
    if (!opts.manual && !proactive && dndOn()) return { ok: false, reason: 'dnd' };
    const source = proactive ? 'proactive' : (opts.manual ? 'manual' : 'auto');
    const probe = normProbe(opts.probe);
    const text = pickLine(GROUPS.open, cid, c);
    if (!text) return { ok: false, reason: 'empty' };
    const plan = pickChannels(c, cid, !!opts.manual);
    if (!plan.length) return { ok: false, reason: 'perm' };
    const id = uid('chk-');
    const at = Date.now();
    const sent = [];
    plan.forEach(function (ch, i) {
      try {
        if (pushText(ch, text, { from: 'contact', contactId: cid, fwd: i > 0 ? '查岗' : '', checkId: id, at: at + i })) sent.push(ch);
      } catch (e) {}
    });
    if (!sent.length) return { ok: false, reason: 'send' };
    const rec = {
      id: id, at: at, text: text, primary: sent[0], channels: sent,
      contactId: cid, contactName: contactNameOf(cid),
      source: source, probe: probe,
      state: 'pending', repliedIn: '', repliedAt: 0,
      nudged: false, nudgedAt: 0, feedbackAt: 0, steal: '', statusAction: '',
      replyText: '', nudgeText: '', feedbackText: ''
    };
    o.checks = [rec].concat(Array.isArray(o.checks) ? o.checks : []);
    if (o.checks.length > 50) o.checks = o.checks.slice(0, 50);
    if (!o.check) o.check = c;
    o.check.lastAt = at;
    if (opts.manual) o.check.lastRollAt = at;
    saveRelay(o, cid);
    rollLinkage(id);
    emitUpdated();
    return { ok: true, record: rec };
  }

  /* ---------------- 自动查岗 + 扫描 ---------------- */
  let started = false, scanTimer = 0;
  function scanSoon() {
    if (scanTimer) return;
    scanTimer = setTimeout(function () {
      scanTimer = 0;
      try { scanChecks(); } catch (e) {}
      try { maybeProbe(); } catch (e) {}
    }, 80);
  }
  function maybeAuto() {
    if (appOff('checkin') || dndOn()) return;
    const C = contactsApi();
    const ids = C && C.list ? C.list().map(function (x) { return x.id; }) : [activeCid()];
    const now = Date.now();
    ids.forEach(function (cid) {
      try {
        const o = relayDoc(cid);
        if (!o || !o.check) return;
        const c = o.check;
        if (!c.on || !c.auto) return;
        if (c.multiPending === false && pendingAny(o, cid)) return;
        const everyMs = timeMs(c.every, c.everyUnit, 30);
        if (now - (Number(c.lastRollAt) || 0) < everyMs) return;
        c.lastRollAt = now;
        const hit = Math.random() * 100 < (Number(c.pct) || 0);
        saveRelay(o, cid);
        if (hit) startCheck({ source: 'auto', contactId: cid });
      } catch (e) {}
    });
  }
  /* ---------------- TA 主动查岗：发现我刚发过消息 / 动态就自己来查一次 ----------------
     不是新的定时器：先读我最近 6 小时的聊天 / 短信 / 私信 / 动态记录，
     只有出现比上次更晚的新动静（且 30 分钟内）才掷概率；冷却与「自动查岗」独立。 */
  function maybeProbe() {
    if (appOff('checkin') || dndOn()) return;
    const C = contactsApi();
    const ids = C && C.list ? C.list().map(function (x) { return x.id; }) : [activeCid()];
    const now = Date.now();
    ids.forEach(function (cid) {
      try {
        const o = relayDoc(cid);
        if (!o || !o.check) return;
        const c = o.check;
        if (!c.on || c.probeOn === false) return;
        const probe = userActivitySince(cid, now);
        if (!probe || !probe.lastAt) return;
        const seen = Number(c.lastProbeSeen) || 0;
        if (probe.lastAt <= seen) return;
        /* 第一次运行时把旧记录当作已看过，不因为旧消息突然查岗 */
        if (!seen && now - probe.lastAt > 30 * 60e3) {
          c.lastProbeSeen = probe.lastAt;
          saveRelay(o, cid);
          return;
        }
        c.lastProbeSeen = probe.lastAt;
        const fresh = now - probe.lastAt <= 30 * 60e3;
        const coolOk = !c.lastProbeAt || now - (Number(c.lastProbeAt) || 0) >= timeMs(c.probeCool, c.probeCoolUnit, 20);
        const pct = isFinite(Number(c.probePct)) ? Number(c.probePct) : 20;
        /* 刚回完一条查岗不算「新动静」，别紧接着又主动查一次 */
        const nearCheck = (Array.isArray(o.checks) ? o.checks : []).some(function (r) {
          if (!r || String(r.contactId || '') !== String(cid)) return false;
          const at = Number(r.at) || 0;
          return at && probe.lastAt >= at - 2000 && probe.lastAt <= at + 60e3;
        });
        const hit = fresh && coolOk && !nearCheck && !pendingAny(o, cid) && Math.random() * 100 < pct;
        if (hit) c.lastProbeAt = now;
        saveRelay(o, cid);
        if (hit) startCheck({ source: 'proactive', contactId: cid, probe: probe });
      } catch (e) {}
    });
  }
  function tick() {
    if (appOff('checkin')) return;
    try { scanChecks(); } catch (e) {}
    try { maybeAuto(); } catch (e) {}
    try { maybeProbe(); } catch (e) {}
  }
  function installSaveWatcher() {
    try {
      if (H && typeof H.save === 'function' && !H.save.__chkWatch) {
        const raw = H.save;
        const wrapped = function () {
          const r = raw.apply(this, arguments);
          try { scanSoon(); } catch (e) {}
          return r;
        };
        wrapped.__chkWatch = true;
        H.save = wrapped;
      }
    } catch (e) {}
  }
  function boot() {
    if (started) return;
    started = true;
    installSaveWatcher();
    setTimeout(tick, 2200);
    /* 可见时 12 秒补算；隐藏时降为 45 秒，仍保留后台自动查岗与追问 */
    setInterval(function () { if (!document.hidden) tick(); }, 12000);
    setInterval(function () { if (document.hidden) tick(); }, 45000);
    window.addEventListener('storage', function (e) {
      if (!e) return;
      if (e.key === 'yanio.chat.v1' || e.key === 'yanio.relay.v1' || e.key === 'yanio.glass.home.v1') {
        try { scanSoon(); } catch (err) {}
      }
    });
    window.addEventListener('focus', scanSoon);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) scanSoon(); });
  }

  window.YanioCheck = {
    CHECK_PATH: CHECK_PATH,
    GROUPS: GROUPS,
    LABELS: LABEL,
    pools: pools,
    builtinPools: builtinPools,
    chatTextPool: chatTextPool,
    pickLine: pickLine,
    cardPctOf: cardPctOf,
    config: function () { const o = relayDoc(); return (o && o.check) || null; },
    start: startCheck,
    scan: scanChecks,
    pending: function (cid) { return hasPending(relayDoc(), cid); },
    probeOf: function (cid) { return userActivitySince(cid || activeCid()); },
    probe: maybeProbe,
    records: function () { const o = relayDoc(); return o && Array.isArray(o.checks) ? o.checks.slice() : []; }
  };
  boot();
})();
