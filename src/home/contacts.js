/* yanio · 桌面：联系人
   通讯录里只有聊天视图里的那位联系人：
   昵称取 yanio.chat.v1 的 profile.name，号码固定为站内的假号码 520，
   桌面通话、短信、动态私信都用这一份。

   聊天里建立 / 改名联系人后，这里会自动把同一个账号开进 S.sms：
   - 短信页读 sms-<id> 这一条会话；
   - 动态（黑X）私信读 dm-<id>，自 2026-12-14 起完全独立，不再和短信共用；
   - 两边都能收到 TA 的回复；长时间没动静时 TA 会主动发一条。 */
(function () {
  const H = window.Home;
  function appOff(id) {
    try { return !!(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)); } catch (e) { return false; }
  }
  function threadAppOf(t) {
    if (!t) return '';
    return (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0) ? 'moments' : 'sms';
  }



  function chatData() {
    let d = null;
    try { d = window.Y.store.chat(); } catch (e) {}
    return d;
  }
  /* 聊天档案有没有建立：不整份 JSON.parse 1~2MB 的聊天记录，只看键里有没有 profile */
  function chatProfileReady() {
    try {
      const raw = localStorage.getItem('yanio.chat.v1');
      return !!(raw && raw.indexOf('"profile"') >= 0);
    } catch (e) { return false; }
  }
  /* 按场景取身份：sms = 通讯录（短信），moments = 动态及私信。
     三套身份 / 库由 Y.store.identity 统一解析（设置里可切独立库或共用池）。 */
  function identView(ctx, cid) {
    try {
      if (window.Y && Y.store && Y.store.identity) return Y.store.identity.get(ctx || 'sms', cid || undefined);
    } catch (e) {}
    return null;
  }
  function contactsApi() {
    try { return window.Y && Y.contacts ? window.Y.contacts : null; } catch (e) { return null; }
  }
  function profile(ctx, cid) {
    const C = contactsApi();
    const wantCtx = String(ctx || '');
    let ctxId = '';
    if (C && C.contextId && (wantCtx === 'sms' || wantCtx === 'dm' || wantCtx === 'moments')) ctxId = C.contextId(wantCtx);
    let id = String(cid || ctxId || (C && C.activeId ? C.activeId() : '') || 'ta');
    const v = identView(ctx || 'sms', id);
    /* 身份层 / 通讯录都可用时不必解析整份聊天记录；只有老数据缺身份时才回退读 profile */
    const p = (!v && !C) ? ((chatData() || {}).profile || {}) : {};
    let entry = C ? C.get(id) : null;
    if (!entry && C) { entry = C.active(); if (entry) id = entry.id; }
    const me = String((v && v.me) || p.me || '').trim() || '用户';
    let name = '';
    if (C) name = C.name(id, ctx || 'sms');
    if (!name) name = String((v && v.peer) || p.name || '').trim() || '联系人';
    return {
      id: id,
      name: name,
      me: me,
      number: entry && entry.number ? String(entry.number) : '520'
    };
  }

  H.contact = function (ctx, cid) {
    const p = profile(ctx || 'sms', cid);
    return {
      id: p.id,
      name: p.name,
      me: p.me,
      digits: p.number || '520',
      number: p.number || '520'
    };
  };

  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {}
  }
  function threadId(c) { return 'sms-' + c.id; }
  function dmThreadId(c) { return 'dm-' + c.id; }
  /* 旧的短信会话没有 ch 字段（id 仍是 sms-<id>），一律当短信 */
  function isDmThread(t) {
    return !!t && (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0);
  }

  /* ---------------- 在短信 / 动态里开账号 ---------------- */
  function ensureThread(wantId) {
    const c = H.contact('sms', wantId);
    const accC = contactsApi();
    if (accC && typeof accC.accountOn === 'function' && c && c.id && !accC.accountOn(c.id, 'sms')) return null;
    if (!Array.isArray(H.S.sms)) H.S.sms = [];
    const cid = threadId(c);
    let t = H.S.sms.filter(function (x) { return x && x.id === cid && !isDmThread(x); })[0];
    if (!t) {
      const C = contactsApi();
      t = H.S.sms.filter(function (x) {
        if (!x || isDmThread(x) || String(x.name || '').trim() !== c.name) return false;
        const m = /^sms-(.+)$/.exec(String(x.id || ''));
        if (m && C && C.get && C.get(m[1])) return m[1] === c.id;
        return true;
      })[0];
    }
    let changed = false;
    if (!t) {
      /* 聊天资料还没建立时不抢先开一个「联系人」账号 */
      if (!chatProfileReady()) return null;
      t = {
        id: cid,
        ch: 'sms',
        name: c.name,
        msgs: []
      };
      H.S.sms.unshift(t);
      changed = true;
    } else {
      if (!Array.isArray(t.msgs)) { t.msgs = []; changed = true; }
      else {
        /* 旧版新会话会预塞一条「在的，怎么了？」，清掉；真实消息都有 id */
        const before = t.msgs.length;
        t.msgs = t.msgs.filter(function (m) { return !(m && !m.id && m.from === 'them' && m.text === '在的，怎么了？'); });
        if (t.msgs.length !== before) changed = true;
      }
      if (t.name !== c.name) { t.name = c.name; changed = true; }
      if (t.ch !== 'sms') { t.ch = 'sms'; changed = true; }
      if (t.id !== cid) {
        /* 同名旧会话收编成联系人账号，之后改名也不会丢 */
        t.id = cid;
        changed = true;
      }
    }
    if (changed) {
      H.save();
      emit('yanio:contacts-changed', { id: t.id, name: t.name });
    }
    return t;
  }
  H.ensureContactThread = ensureThread;

  /* ---------------- 动态私信：独立的一条会话 ----------------
     和短信彻底分开：id 前缀 dm-，消息只进自己的 msgs。
     第一次需要时开一条空会话（不塞示例消息，免得多出一个未读）。 */
  function ensureDmThread(wantId) {
    const c = H.contact('moments', wantId);
    const accC = contactsApi();
    if (accC && typeof accC.accountOn === 'function' && c && c.id && !accC.accountOn(c.id, 'moments')) return null;
    if (!Array.isArray(H.S.sms)) H.S.sms = [];
    const cid = dmThreadId(c);
    let t = H.S.sms.filter(function (x) { return x && x.id === cid; })[0];
    if (!t) {
      /* 聊天资料还没建立时不抢先开一个空号 */
      if (!chatProfileReady()) return null;
      t = { id: cid, ch: 'dm', name: c.name, msgs: [] };
      H.S.sms.unshift(t);
      H.save();
      emit('yanio:contacts-changed', { id: t.id, name: t.name });
      return t;
    }
    let changed = false;
    if (!Array.isArray(t.msgs)) { t.msgs = []; changed = true; }
    if (t.name !== c.name) { t.name = c.name; changed = true; }
    if (t.ch !== 'dm') { t.ch = 'dm'; changed = true; }
    if (changed) {
      H.save();
      emit('yanio:contacts-changed', { id: t.id, name: t.name });
    }
    return t;
  }
  H.ensureDmThread = ensureDmThread;
  H.activeThread = activeThread;

  /* ---------------- 回话引擎（短信 / 动态私信共用） ---------------- */
  function cfg(cid) {
    try {
      if (window.Y && window.Y.reply) {
        const c = window.Y.reply.load(cid);
        /* 分开设置时读私信渠道自己的整套 */
        if (window.Y.reply.cfgFor) return window.Y.reply.cfgFor('dm', c);
        return c;
      }
    } catch (e) {}
    return { pace: { min: 1, max: 40, bubbles: 2 } };
  }
  function span(a, b) {
    a = Number(a) || 0;
    b = Number(b);
    if (!isFinite(b) || b < a) b = a;
    return a + Math.random() * (b - a);
  }
  function cardFor(channel, cid) {
    if (typeof H.smsCardFor === 'function') return H.smsCardFor(channel || 'dm', cid);
    return '嗯，我在。';
  }
  function cardText(x) {
    return typeof x === 'string' ? x : String((x && x.text) || '');
  }
  /* 桌面 / 手机 / 其他标签同步 home 存储时，core.js 会整份替换 H.S；
     之前捕获的会话对象就脱离当前数据了。每次落消息前按 id 取回当前会话，
     避免回复写进旧对象、H.save 又保存新对象，导致「弹窗有了、点进去没有」。 */
  function resolveThread(t) {
    if (!t || !t.id) return t;
    const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : null;
    if (!list) return t;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (x && x.id === t.id) return x;
    }
    return t;
  }
  function push(t, item) {
    t = resolveThread(t);
    if (!t || !Array.isArray(t.msgs)) return;
    if (appOff(threadAppOf(t))) return;
    const m = item && typeof item === 'object' ? Object.assign({}, item) : { text: String(item == null ? '' : item) };
    m.from = 'them';
    m.at = Number(item && item.at) || Date.now();
    t.msgs.push(m);
    H.save();
    emit('yanio:contact-message', {
      id: t.id, name: t.name, at: m.at,
      from: m.from || 'them', kind: m.kind || '', sticker: m.sticker ? 1 : 0,
      pokeFmt: m.pokeFmt || '', pokeTpl: m.pokeTpl || '',
      img: String(m.img || m.src || '').trim(),
      text: m.text || (m.kind === 'image' ? '[图片]' : '')
    });
  }
  function deliver(t, lines, i, hooks) {
    t = resolveThread(t);
    if (!t || i >= lines.length) {
      if (hooks && hooks.onDone) hooks.onDone();
      return;
    }
    if (i > 0 && hooks && hooks.onTyping) hooks.onTyping(true);
    setTimeout(function () {
      if (hooks && hooks.onTyping) hooks.onTyping(false);
      t = resolveThread(t);
      if (appOff(threadAppOf(t))) return;
      push(t, lines[i]);
      if (hooks && hooks.onMessage) hooks.onMessage(lines[i]);
      deliver(t, lines, i + 1, hooks);
    }, i === 0 ? 280 : 650 + Math.random() * 700);
  }

  /* ---------------- 动态私信待发队列：thread.replyPending ----------------
     把「联系人回复」存进私信线程，关面板 / 刷新 / 切后台回来都按原定时间补发。 */
  function dmPendingId() {
    return 'dp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function dmIsThread(t) {
    return !!(t && (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0));
  }
  function dmPendingField(t) { return dmIsThread(t) ? 'dmReplyPending' : 'replyPending'; }
  function dmAppendPending(thread, items) {
    const t = resolveThread(thread) || thread;
    if (!t || !t.id || !items || !items.length) return false;
    const key = dmPendingField(t);
    const arr = Array.isArray(t[key]) ? t[key].slice() : [];
    items.forEach(function (it) { if (it) arr.push(it); });
    arr.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
    t[key] = arr.slice(0, 60);
    if (H && typeof H.saveFields === 'function') H.saveFields(['sms']); else H.save();
    scheduleDmBg();
    return true;
  }
  let dmBgTimer = 0;
  function dmPendingDue() {
    if (!H.S || !Array.isArray(H.S.sms)) return 0;
    let due = 0;
    H.S.sms.forEach(function (t) {
      if (!dmIsThread(t) || !Array.isArray(t.dmReplyPending)) return;
      t.dmReplyPending.forEach(function (p) {
        const d = p && Number(p.due);
        if (d > 0 && (!due || d < due)) due = d;
      });
    });
    return due;
  }
  function scheduleDmBg(soon) {
    if (dmBgTimer) { clearTimeout(dmBgTimer); dmBgTimer = 0; }
    if (H && typeof H.appInstalled === 'function' && !H.appInstalled('moments')) return;
    const due = dmPendingDue();
    if (!due) return;
    let wait = Math.max(120, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 120);
    dmBgTimer = setTimeout(function () {
      dmBgTimer = 0;
      try { dmBgRun(); } catch (e) {}
    }, wait);
  }
  function dmBgRun() {
    if (H && typeof H.appInstalled === 'function' && !H.appInstalled('moments')) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('dm', dmBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleDmBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    dmBgRunLocked();
  }
  function dmBgRunLocked() {
    if (!H.S || !Array.isArray(H.S.sms)) return;
    const now = Date.now();
    let any = false;
    H.S.sms.slice().forEach(function (t0) {
      if (!dmIsThread(t0) || !Array.isArray(t0.dmReplyPending) || !t0.dmReplyPending.length) return;
      const due = [];
      const rest = [];
      t0.dmReplyPending.forEach(function (p) {
        if (!p) return;
        if ((Number(p.due) || 0) <= now) due.push(p);
        else rest.push(p);
      });
      if (!due.length) return;
      due.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      const live = resolveThread(t0) || t0;
      if (rest.length) live.dmReplyPending = rest; else delete live.dmReplyPending;
      any = true;
      due.forEach(function (p) {
        if (!p.msg || appOff(threadAppOf(live))) return;
        const msg = Object.assign({}, p.msg);
        msg.at = Math.max(0, Math.min(now, Number(p.due) || now));
        const C0 = contactsApi();
        const tcid = (C0 && C0.contactFromThreadId ? (C0.contactFromThreadId(live.id) || {}).id : '') || activeCid();
        if (p.wxqid && p.wxans) {
          const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
          if (P && typeof P.can === 'function' && !P.can('reply', 'dm', tcid)) return;
          let target = null;
          for (let xi = (live.msgs || []).length - 1; xi >= 0; xi--) {
            const mm = live.msgs[xi];
            if (mm && mm.kind === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(p.wxqid)) { target = mm; break; }
          }
          if (target) {
            target.wenxin.answer = Object.assign({ at: msg.at }, p.wxans);
            target.wenxin.answeredAt = msg.at;
            if (!target.wxcid) target.wxcid = tcid;
            if (H && typeof H.saveFields === 'function') H.saveFields(['sms']); else H.save();
            emit('yanio:contact-message', {
              id: live.id, name: live.name, at: msg.at, from: 'them', kind: 'wenxin',
              sticker: 0, pokeFmt: '', pokeTpl: '', img: '', text: String(p.wxans.text || '')
            });
            if (tcid && live.id === 'dm-' + tcid) {
              try { emit('yanio:dm-changed', { id: live.id }); } catch (e) {}
            }
            try {
              const W = window.YanioWenxinAnswer;
              if (W && typeof W.record === 'function') W.record(tcid, p.wxwq || (target.wenxin || {}), p.wxans);
            } catch (e) {}
            return;
          }
        }
        push(live, msg);
        if (p.afterSteal && typeof H.maybeStealPhone === 'function') {
          try {
            H.maybeStealPhone(live, 'dm', function (t) {
              if (t && typeof H.refreshDmThread === 'function') {
                try { H.refreshDmThread(t); } catch (e) {}
              }
            });
          } catch (e) {}
        }
      });
    });
    if (any) { if (H && typeof H.saveFields === 'function') H.saveFields(['sms']); else H.save(); }
    scheduleDmBg();
  }

  /* ---------------- 偷拿手机：短信 / 私信发消息 + 动态点赞 / 评论 / 转推 / 发动态 ----------------
     多联系人：按 steal.contactWeights 选一个联系人，消息落进这个联系人自己的聊天 / 短信 / 私信，
     发送者小标按「通讯录昵称」显示（viaSenderId / viaSenderName 一起落库，改名后仍能对上）。
     配置读 yanio.reply.v1.steal；每个联系人各自记冷却 yanio.chat.v1(.archive.<id>).meta.lastStealAt。 */
  function activeCid() {
    const C = contactsApi();
    if (C) return C.activeId();
    try { const d = chatData(); return String((d && d.profile && d.profile.id) || 'ta'); } catch (e) { return 'ta'; }
  }
  function contactNameOf(cid, ctx) {
    const C = contactsApi();
    if (C) {
      const n = ctx === 'chat' ? C.name(cid, 'chat') : C.contactName(cid);
      if (n) return n;
    }
    try { return H.contact(ctx || 'sms', cid).name || '联系人'; } catch (e) { return '联系人'; }
  }
  function chatDocFor(cid) {
    const C = contactsApi();
    if (C && C.chatDoc) {
      let d = C.chatDoc(cid);
      if (!d) d = { v: 1, profile: { id: cid, name: contactNameOf(cid, 'chat'), me: '用户', status: 'yanio · 在线' }, messages: [], meta: {} };
      if (!d.profile) d.profile = {};
      if (!d.profile.id) d.profile.id = cid;
      if (!Array.isArray(d.messages)) d.messages = [];
      if (!d.meta) d.meta = {};
      return d;
    }
    let d = chatData();
    if (!d || typeof d !== 'object') d = { v: 1, profile: { id: cid || 'ta', name: contactNameOf(cid, 'chat'), me: '用户', status: 'yanio · 在线' }, messages: [], meta: {} };
    if (!Array.isArray(d.messages)) d.messages = [];
    if (!d.meta) d.meta = {};
    return d;
  }
  function saveChatDocFor(cid, d) {
    const C = contactsApi();
    if (C && C.saveChatDoc) return C.saveChatDoc(cid, d) !== false;
    try {
      if (window.Y && Y.store && Y.store.saveChat) return Y.store.saveChat(d) !== false;
      localStorage.setItem('yanio.chat.v1', JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }
  /* 偷拿手机定时每秒检查一次：配置只读，按 yanio.reply.v1 原始串缓存，
     避免每个联系人每秒都重新 JSON.parse + 全量归一化回复设置 */
  let stealCfgCache = null;
  function stealRootCfg(cid) {
    try {
      const R = window.Y && window.Y.reply;
      if (!R || !R.load) return null;
      let raw = '';
      try { raw = localStorage.getItem('yanio.reply.v1') || ''; } catch (e) { raw = ''; }
      if (!stealCfgCache || stealCfgCache.raw !== raw) stealCfgCache = { raw: raw, byCid: Object.create(null) };
      let key = cid;
      if (key == null || key === '') {
        try { key = (window.Y && Y.contacts && Y.contacts.activeId) ? (Y.contacts.activeId() || 'ta') : 'ta'; } catch (e) { key = 'ta'; }
      }
      key = String(key);
      if (!Object.prototype.hasOwnProperty.call(stealCfgCache.byCid, key)) {
        stealCfgCache.byCid[key] = R.load(cid);
      }
      return stealCfgCache.byCid[key];
    } catch (e) { return null; }
  }
  function lastStealAt(cid) {
    const d = chatDocFor(cid || activeCid());
    return Number(d && d.meta && d.meta.lastStealAt) || 0;
  }
  function markStealAt(cid, ts) {
    try {
      const id = cid || activeCid();
      const d = chatDocFor(id);
      if (!d) return;
      d.meta = d.meta || {};
      d.meta.lastStealAt = Number(ts) || Date.now();
      saveChatDocFor(id, d);
    } catch (e) {}
  }
  function timeMs(v, unit, def) {
    try { if (window.Y && Y.util && Y.util.timeMs) return Y.util.timeMs(v, unit, def, 'min'); } catch (e) {}
    return Math.max(1, Number(v) || def) * 60e3;
  }
  function stealCoolMs(s) { return timeMs(s && s.cool, s && s.coolUnit, 20); }
  /* 定时偷拿每秒检查一次：计时戳只存在聊天存档 meta 里，不能为了读一个数字每秒解析整份
     1~2MB 聊天记录（大存档时会周期性卡住所有页面）。首次从原始串里抠出数字后记在内存，
     markStealTimerAt 写入时同步更新；跨标签页收到 storage 时清掉重读。 */
  const stealTimerMemo = Object.create(null);
  function chatStorageKeyOf(cid) {
    const id = String(cid || activeCid());
    let active = 'ta';
    try {
      const C = contactsApi();
      if (C && C.activeId) active = String(C.activeId() || 'ta');
    } catch (e) {}
    return id === active ? 'yanio.chat.v1' : 'yanio.chat.v1.archive.' + id;
  }
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (k === 'yanio.chat.v1' || k.indexOf('yanio.chat.v1.archive.') === 0) {
      Object.keys(stealTimerMemo).forEach(function (x) { delete stealTimerMemo[x]; });
    }
  });
  function lastStealTimerAt(cid) {
    const id = cid || activeCid();
    if (Object.prototype.hasOwnProperty.call(stealTimerMemo, id)) return stealTimerMemo[id];
    let v = 0;
    try {
      const raw = localStorage.getItem(chatStorageKeyOf(id)) || '';
      if (raw) {
        const m = /"lastStealTimerAt"\s*:\s*(\d+)/.exec(raw);
        if (m) v = Number(m[1]) || 0;
      }
    } catch (e) {}
    if (v > 0) { stealTimerMemo[id] = v; return v; }
    /* 兼容旧版：默认联系人读注册表里的全局计时 */
    if (id === activeCid() || id === 'ta') {
      const C = contactsApi();
      if (C && C.stealTimerAt) {
        const old = Number(C.stealTimerAt()) || 0;
        if (old > 0) { stealTimerMemo[id] = old; return old; }
      }
    }
    return 0;
  }
  function markStealTimerAt(cid, ts) {
    try {
      const id = cid || activeCid();
      const val = Number(ts) || Date.now();
      const d = chatDocFor(id);
      if (!d) return;
      d.meta = d.meta || {};
      d.meta.lastStealTimerAt = val;
      if (saveChatDocFor(id, d)) stealTimerMemo[id] = val;
    } catch (e) {}
  }
  function pctOf(v, def) {
    const n = Number(v);
    if (!isFinite(n)) return def == null ? 100 : def;
    return Math.max(0, Math.min(100, n));
  }
  function pickStealContact(s, fallback) {
    const C = contactsApi();
    if (!C) return fallback || activeCid();
    return C.weightedPick(s && s.contactWeights, fallback || activeCid());
  }
  function pickStealChannel(s, fallback) {
    const ws = [
      ['chat', pctOf(s && s.chatPct, 34)],
      ['sms', pctOf(s && s.smsPct, 33)],
      ['dm', pctOf(s && s.dmPct, 33)]
    ].filter(function (x) { return x[1] > 0; });
    if (!ws.length) return fallback || 'sms';
    const total = ws.reduce(function (n, x) { return n + x[1]; }, 0);
    let r = Math.random() * total;
    for (let i = 0; i < ws.length; i++) {
      r -= ws[i][1];
      if (r < 0) return ws[i][0];
    }
    return ws[ws.length - 1][0];
  }
  function resolveStealCid(opts, s) {
    opts = opts || {};
    if (opts.contactId) return String(opts.contactId);
    if (opts.thread && opts.thread.id) {
      const C = contactsApi();
      const c = C && C.contactFromThreadId ? C.contactFromThreadId(opts.thread.id) : null;
      if (c) return c.id;
    }
    return pickStealContact(s || ((stealRootCfg() || {}).steal || {}), activeCid());
  }
  function stealContactInfo(cid) {
    const id = cid || activeCid();
    const c = H.contact('moments', id) || null;
    if (!c) return null;
    const doc = chatDocFor(id);
    return {
      c: c,
      cid: String(c.id || id || 'ta'),
      /* 抢手机发送者小标按通讯录里的昵称显示 */
      cname: contactNameOf(id, 'sms'),
      cme: String((doc && doc.profile && doc.profile.me) || c.me || '用户').trim() || '用户'
    };
  }
  function isContactPost(m, info) {
    if (!m || !m.by) return false;
    if (m.byId && info.cid) return String(m.byId) === info.cid;
    return String(m.by) === info.cname || String(m.by) === contactNameOf(info.cid, 'chat');
  }
  function byContact(x, info) {
    if (!x) return false;
    if (x.byId && info.cid) return String(x.byId) === info.cid;
    return String(x.by || '') === info.cname || String(x.by || '') === contactNameOf(info.cid, 'chat');
  }
  /* 联系人偷拿我手机留下的互动：账号是我的（旧数据可能还挂在联系人名下），真实按键人是联系人 */
  function isStealPlacement(x, info) {
    if (!x) return false;
    if (x.viaPhone && x.viaSender === 'contact') {
      if (x.viaSenderId) return String(x.viaSenderId) === info.cid;
      return true;
    }
    return !!(x.viaPhone && x.viaSender !== 'user' && byContact(x, info));
  }
  function stealMomentPosts(cid) {
    const info = stealContactInfo(cid);
    if (!info) return { info: null, list: [] };
    const raw = H.S && Array.isArray(H.S.moments) ? H.S.moments : [];
    const own = [], other = [];
    raw.filter(function (m) { return m && !m.hidden; })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0); })
      .forEach(function (m) {
        if (isContactPost(m, info)) own.push(m);
        else if (!m.by) other.push(m);
      });
    return { info: info, list: own.concat(other) };
  }
  function findStealLikePost(snap, allowDone) {
    snap = snap || stealMomentPosts();
    if (!snap.info) return null;
    for (let i = 0; i < snap.list.length; i++) {
      const m = snap.list[i];
      const likes = Array.isArray(m.likes) ? m.likes : [];
      if (allowDone || !likes.some(function (l) { return byContact(l, snap.info) || isStealPlacement(l, snap.info); })) return m;
    }
    return null;
  }
  function findStealCommentPost(snap, allowDone) {
    snap = snap || stealMomentPosts();
    if (!snap.info) return null;
    for (let i = 0; i < snap.list.length; i++) {
      const m = snap.list[i];
      const cs = Array.isArray(m.comments) ? m.comments : [];
      if (allowDone || !cs.some(function (c) { return isStealPlacement(c, snap.info); })) return m;
    }
    return null;
  }
  function findStealRepostPost(snap, allowDone) {
    snap = snap || stealMomentPosts();
    if (!snap.info) return null;
    for (let i = 0; i < snap.list.length; i++) {
      const m = snap.list[i];
      const rs = Array.isArray(m.reposts) ? m.reposts : [];
      if (allowDone || !rs.some(function (r) { return byContact(r, snap.info) || isStealPlacement(r, snap.info); })) return m;
    }
    return null;
  }
  const STEAL_COMMENTS = [
    '这条我看了两遍。', '看到就停了一下。', '嗯，是我会说的话。', '写得真好。',
    '我也是这么想的。', '这句想记下来。', '有点喜欢这句。', '刚刚还在想这个。'
  ];
  const STEAL_POSTS = [
    '今天的风比昨天轻一点。', '刚忙完，坐下来歇了一会儿。',
    '想把这一刻记下来。', '看到一句话，觉得挺像今天。',
    '没什么大事，就是想说一声。'
  ];
  function pickStealComment() {
    return STEAL_COMMENTS[Math.floor(Math.random() * STEAL_COMMENTS.length)];
  }
  function stealPostText(cid, allowDup) {
    const info = stealContactInfo(cid);
    if (!info) return '';
    const out = [];
    const posts = H.S && Array.isArray(H.S.moments) ? H.S.moments : [];
    posts.forEach(function (m) {
      if (m && !m.by && !m.viaPhone && m.text) out.push(String(m.text).trim());
    });
    try {
      const M = window.Y && window.Y.materials;
      const cd = chatDocFor(info.cid) || {};
      const id = info.cid || (cd.profile && cd.profile.id) || 'ta';
      if (M && M.invalidate) M.invalidate();
      let cards = M && M.pool ? (M.pool(id, 'import.主字卡') || []) : [];
      if (!cards.length && M && M.pool) cards = M.pool(id, 'reply.通用') || [];
      cards.forEach(function (x) {
        if (!x || x.src) return;
        const t = String(x.text || x.title || x.name || '').trim();
        if (t) out.push(t);
      });
    } catch (e) {}
    STEAL_POSTS.forEach(function (t) { out.push(t); });
    const existing = {};
    posts.forEach(function (m) {
      const t = String((m && m.text) || '').trim();
      if (t) existing[t] = 1;
    });
    const clean = out.filter(function (t) {
      return t && t.length <= 160 && !existing[String(t).trim()];
    });
    let pool = clean;
    if (!pool.length && allowDup) {
      pool = out.filter(function (t) { return t && t.length <= 160; });
    }
    if (!pool.length) return '';
    return pool[Math.floor(Math.random() * pool.length)].slice(0, 160);
  }
  function stealMomentActions(snap, s, ignorePct) {
    snap = snap || stealMomentPosts();
    const acts = [];
    const on = function (key, pctKey) {
      if (s[key] === false) return false;
      if (ignorePct) return true;
      const pct = pctOf(s[pctKey], 100);
      return pct > 0 && Math.random() * 100 < pct;
    };
    if (on('like', 'likePct') && findStealLikePost(snap)) acts.push('like');
    if (on('comment', 'commentPct') && findStealCommentPost(snap)) acts.push('comment');
    if (on('repost', 'repostPct') && findStealRepostPost(snap)) acts.push('repost');
    if (on('post', 'postPct') && stealPostText(snap.info && snap.info.cid)) acts.push('post');
    return acts;
  }
  H.stealLikeReady = function (cid) {
    const cfg = stealRootCfg(cid);
    const s = (cfg && cfg.steal) || {};
    return s.like !== false && !!findStealLikePost(stealMomentPosts(cid));
  };
  H.stealMomentReady = function (cid) {
    if (cid) {
      const cfg = stealRootCfg(cid);
      const s = (cfg && cfg.steal) || {};
      return !!s.on && stealMomentActions(stealMomentPosts(cid), s, true).length > 0;
    }
    const C = contactsApi();
    const ids = C && C.list ? C.list().map(function (c) { return c.id; }) : [activeCid()];
    return ids.some(function (id) {
      const cfg = stealRootCfg(id);
      const s = (cfg && cfg.steal) || {};
      return !!s.on && stealMomentActions(stealMomentPosts(id), s, true).length > 0;
    });
  };
  H.stealMomentFromPhone = function (opts) {
    opts = opts || {};
    try {
      if (appOff('moments')) return '';
      if (dndOn()) return '';
      const cfg0 = stealRootCfg();
      const s0 = (cfg0 && cfg0.steal) || {};
      const cid = resolveStealCid(opts, s0);
      const cfg = stealRootCfg(cid);
      const s = (cfg && cfg.steal) || {};
      if (!s.on) return '';
      if (!opts.force) {
        const last = lastStealAt(cid);
        if (last && Date.now() - last < stealCoolMs(s)) return '';
      }
      const snap = stealMomentPosts(cid);
      if (!snap.info) return '';
      const isForced = !!(opts.force && opts.action);
      let action;
      if (isForced) {
        const key = opts.action;
        if (key !== 'like' && key !== 'comment' && key !== 'repost' && key !== 'post') return '';
        if (s[key] === false) return '';
        if (key === 'post') {
          if (!stealPostText(cid, true)) return '';
        } else {
          const target = key === 'like' ? findStealLikePost(snap, true)
            : key === 'comment' ? findStealCommentPost(snap, true)
            : findStealRepostPost(snap, true);
          if (!target) return '';
        }
        action = key;
      } else {
        const acts = stealMomentActions(snap, s);
        if (!acts.length) return '';
        action = acts.indexOf(opts.action) >= 0 ? opts.action : acts[Math.floor(Math.random() * acts.length)];
      }
      const info = snap.info;
      const at = Date.now();
      let post = null;
      const viaBase = { viaPhone: 1, viaSender: 'contact', viaSenderId: info.cid, viaSenderName: info.cname };
      if (action === 'like') {
        post = findStealLikePost(snap, isForced);
        if (!post) return '';
        post.likes = Array.isArray(post.likes) ? post.likes : [];
        const ex = isForced ? post.likes.filter(function (l) { return isStealPlacement(l, info); })[0] : null;
        if (ex) {
          ex.by = info.cme; delete ex.byId; ex.at = at;
          ex.viaPhone = 1; ex.viaSender = 'contact'; ex.viaSenderId = info.cid; ex.viaSenderName = info.cname;
        } else {
          post.likes.push(Object.assign({ by: info.cme, at: at }, viaBase));
        }
      } else if (action === 'comment') {
        post = findStealCommentPost(snap, isForced);
        if (!post) return '';
        post.comments = Array.isArray(post.comments) ? post.comments : [];
        post.comments.push(Object.assign({
          id: H.uid ? H.uid('c') : ('c' + at),
          by: info.cme, me: true,
          text: pickStealComment(), at: at
        }, viaBase));
      } else if (action === 'repost') {
        post = findStealRepostPost(snap, isForced);
        if (!post) return '';
        post.reposts = Array.isArray(post.reposts) ? post.reposts : [];
        const ex = isForced ? post.reposts.filter(function (r) { return isStealPlacement(r, info); })[0] : null;
        if (ex) {
          ex.by = info.cme; delete ex.byId; ex.at = at;
          ex.viaPhone = 1; ex.viaSender = 'contact'; ex.viaSenderId = info.cid; ex.viaSenderName = info.cname;
        } else {
          post.reposts.push(Object.assign({ by: info.cme, at: at }, viaBase));
        }
      } else if (action === 'post') {
        const text = stealPostText(cid, isForced);
        if (!text) return '';
        const id = H.uid ? H.uid('m') : ('m' + at);
        post = Object.assign({ id: id, text: text, at: at }, viaBase);
        H.S.moments = Array.isArray(H.S.moments) ? H.S.moments : [];
        H.S.moments.unshift(post);
      } else {
        return '';
      }
      H.save();
      markStealAt(cid, at);
      emit('yanio:social', { at: at, stealMoment: action, postId: post && post.id, contactId: info.cid });
      return action;
    } catch (e) { return ''; }
  };
  H.stealLikeFromPhone = function (opts) {
    return H.stealMomentFromPhone(Object.assign({}, opts || {}, { action: 'like' })) === 'like';
  };
  /* 手动测试：立刻在某条短信 / 私信会话里偷发一条（不占冷却检查，但会写冷却） */
  H.stealMessageNow = function (channel, opts) {
    try {
      if (dndOn()) return { ok: false, reason: 'dnd' };
      const R = window.Y && window.Y.reply;
      if (typeof opts === 'string') opts = { contactId: opts };
      opts = opts || {};
      const cfg0 = R && R.load ? R.load() : null;
      const s0 = (cfg0 && cfg0.steal) || {};
      const cid = resolveStealCid(opts, s0);
      const cfg = R && R.load ? R.load(cid) : cfg0;
      const s = (cfg && cfg.steal) || {};
      if (!s.on) return { ok: false, reason: 'off' };
      const thread = channel === 'dm' ? ensureDmThread(cid) : ensureThread(cid);
      if (!thread || !Array.isArray(thread.msgs)) return { ok: false, reason: 'empty' };
      if (appOff(channel === 'dm' ? 'moments' : 'sms')) return { ok: false, reason: 'off' };
      const cd = chatDocFor(cid) || {};
      const fake = { profile: cd.profile || { id: cid, name: contactNameOf(cid, 'chat'), me: '用户' }, messages: thread.msgs };
      let picked = null;
      try { picked = R.pickSteal ? R.pickSteal(fake, cfg) : null; } catch (e) { picked = null; }
      if (!picked || !picked.item) return { ok: false, reason: 'empty' };
      const rec = R.makeStealRecord(picked.item) || null;
      if (!rec) return { ok: false, reason: 'empty' };
      rec.from = 'me';
      rec.viaPhone = 1;
      rec.viaSender = 'contact';
      rec.viaSenderId = cid;
      rec.viaSenderName = contactNameOf(cid, 'sms');
      rec.at = Date.now();
      const cur = resolveThread(thread);
      cur.msgs.push(rec);
      H.save();
      markStealAt(cid, rec.at);
      emit('yanio:contacts-changed', { id: cur.id, name: cur.name });
      return { ok: true, channel: channel === 'dm' ? 'dm' : 'sms', item: rec, contactId: cid, contactName: rec.viaSenderName };
    } catch (e) { return { ok: false, reason: 'err' }; }
  };

  /* 回完话 / 发动态 / 打开动态 / 定时：按概率偷一次（当前会话偷发或动态操作） */
  H.maybeStealPhone = function (thread, channel, onSteal, opts) {
    opts = opts || {};
    const R = window.Y && window.Y.reply;
    if (!R || !R.pickSteal || !R.makeStealRecord) return false;
    const hasThread = !!(thread && Array.isArray(thread.msgs));
    if (hasThread && appOff(threadAppOf(thread))) return false;
    const cfg0 = R.load ? R.load() : null;
    const s0 = (cfg0 && cfg0.steal) || {};
    const cid = resolveStealCid({ contactId: opts.contactId, thread: hasThread ? thread : null }, s0);
    const cfg = R.load ? R.load(cid) : cfg0;
    const s = (cfg && cfg.steal) || {};
    if (!s.on || dndOn()) return false;
    const isTimer = channel === 'timer';
    if (isTimer && s.timerOn === false) return false;
    const last = lastStealAt(cid);
    if (last && Date.now() - last < stealCoolMs(s)) return false;
    const pctRaw = isTimer ? s.timerPct : s.pct;
    const pct = isFinite(Number(pctRaw)) ? Number(pctRaw) : (Number(s.pct) || 0);
    if (!(pct > 0 && Math.random() * 100 < pct)) return false;
    /* 目标渠道：有现成会话就用现成会话，否则按聊天 / 短信 / 私信权重选 */
    let targetKind = '';
    let targetThread = null;
    if (hasThread) {
      targetThread = thread;
      targetKind = (thread.ch === 'dm' || String(thread.id || '').indexOf('dm-') === 0) ? 'dm' : 'sms';
    } else if (!isTimer && channel === 'moments') {
      targetKind = 'moment';
    } else {
      targetKind = pickStealChannel(s, 'sms');
    }
    if (targetKind === 'chat' && appOff('chat')) return false;
    if (targetKind === 'sms' && appOff('sms')) return false;
    if (targetKind === 'dm' && appOff('moments')) return false;
    if (targetKind === 'moment' && appOff('moments')) return false;
    let picked = null;
    let docForPick = chatDocFor(cid);
    let msgsForPick = [];
    if (targetKind === 'chat') msgsForPick = docForPick.messages || [];
    else if (targetKind === 'sms') {
      const t = ensureThread(cid);
      if (t && Array.isArray(t.msgs)) { targetThread = t; msgsForPick = t.msgs; }
    } else if (targetKind === 'dm') {
      const t = ensureDmThread(cid);
      if (t && Array.isArray(t.msgs)) { targetThread = t; msgsForPick = t.msgs; }
    }
    if (targetKind === 'chat' || targetThread) {
      const fake = { profile: docForPick.profile || { id: cid, name: contactNameOf(cid, 'chat'), me: '用户' }, messages: msgsForPick };
      try { picked = R.pickSteal(fake, cfg); } catch (e) { picked = null; }
    }
    const canMsg = !!(picked && picked.item);
    const canMoment = !!(H.stealMomentReady && H.stealMomentReady(cid));
    if (!canMsg && !canMoment) return false;
    const momentPct = pctOf(s.momentPct, 50);
    const doMoment = canMoment && (!canMsg || Math.random() * 100 < momentPct);
    const targetContact = cid;
    setTimeout(function () {
      try {
        if (dndOn()) return;
        if (targetKind === 'chat' && appOff('chat')) return;
        if (targetKind === 'sms' && appOff('sms')) return;
        if (targetKind === 'dm' && appOff('moments')) return;
        if (doMoment && appOff('moments')) return;
        const cfg2 = R.load ? R.load(targetContact) : cfg;
        const s2 = (cfg2 && cfg2.steal) || {};
        if (!s2.on) return;
        const last2 = lastStealAt(targetContact);
        if (last2 && Date.now() - last2 < stealCoolMs(s2)) return;
        if (doMoment) {
          const act = H.stealMomentFromPhone ? H.stealMomentFromPhone({ contactId: targetContact }) : '';
          if (act && typeof onSteal === 'function') {
            try { onSteal(targetThread || null, null, 'moment:' + act); } catch (e) {}
          }
          return;
        }
        if (!canMsg) return;
        const rec = R.makeStealRecord(picked.item) || null;
        if (!rec) return;
        rec.from = 'me';
        rec.viaPhone = 1;
        rec.viaSender = 'contact';
        rec.viaSenderId = targetContact;
        rec.viaSenderName = contactNameOf(targetContact, 'sms');
        rec.at = Date.now();
        if (targetKind === 'chat') {
          const doc = chatDocFor(targetContact);
          doc.messages.push(rec);
          if (!doc.meta) doc.meta = {};
          doc.meta.lastStealAt = rec.at;
          if (!saveChatDocFor(targetContact, doc)) return;
          markStealAt(targetContact, rec.at);
          if (typeof onSteal === 'function') { try { onSteal(null, rec, 'msg'); } catch (e) {} }
        } else {
          const t2 = targetKind === 'dm' ? ensureDmThread(targetContact) : ensureThread(targetContact);
          if (!t2 || !Array.isArray(t2.msgs)) return;
          const cur = resolveThread(t2);
          cur.msgs.push(rec);
          H.save();
          markStealAt(targetContact, rec.at);
          if (typeof onSteal === 'function') { try { onSteal(cur, rec, 'msg'); } catch (e) {} }
        }
      } catch (e) {}
    }, 1200 + Math.random() * 2400);
    return true;
  };

  /* 问心题卡：到约定的回答时间由 TA 选答案回一句（存进私信的待发队列，刷新后仍补发） */
  H.dmWenxinAnswer = function (thread, wq, cid) {
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return false;
    const c = String(cid || activeCid() || 'ta');
    if (chatPermDenied('reply', 'dm', c)) return false;
    const ans = W.pick(wq, c, 'dm');
    if (!ans) return false;
    const live = resolveThread(thread) || thread;
    if (!live || !live.id) return false;
    return dmAppendPending(live, [{
      id: dmPendingId(), type: 'msg', due: Math.round(W.dueOf(wq)),
      msg: { kind: 'text', text: ans.text || '' },
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    }]);
  };
  window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
  window.YanioWenxinReschedule.dm = {
    get: function (cid, qid) {
      const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t || !dmIsThread(t) || !Array.isArray(t.dmReplyPending)) continue;
        if (cid && t.id !== 'dm-' + cid) continue;
        for (let k = 0; k < t.dmReplyPending.length; k++) {
          const p = t.dmReplyPending[k];
          if (p && p.wxqid === qid) return Number(p.due) || 0;
        }
      }
      return null;
    },
    set: function (cid, qid, due) {
      const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t || !dmIsThread(t) || !Array.isArray(t.dmReplyPending)) continue;
        if (cid && t.id !== 'dm-' + cid) continue;
        for (let k = 0; k < t.dmReplyPending.length; k++) {
          const p = t.dmReplyPending[k];
          if (p && p.wxqid === qid) {
            p.due = Math.round(due);
            t.dmReplyPending.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
            if (H && typeof H.saveFields === 'function') H.saveFields(['sms']); else H.save();
            scheduleDmBg();
            return true;
          }
        }
      }
      return false;
    }
  };

  /* 已读不回（私信同款）：上一轮没回，这一轮必回；按联系人各自记，互不串 */
  const dmLastSilentBy = Object.create(null);
  H.contactReply = function (thread, text, hooks) {
    hooks = hooks || {};
    const cid = (contactsApi() && contactsApi().contactFromThreadId && thread && thread.id ? (contactsApi().contactFromThreadId(thread.id) || {}).id : '') || activeCid();
    if (chatPermDenied('reply', 'dm', cid)) return;
    const conf = cfg(cid);
    const rn = conf.rn || { on: true, pct: 0 };
    const silentKey = String(cid || 'ta');
    const silent = rn.on && !dmLastSilentBy[silentKey] && Math.random() * 100 < (rn.pct || 0);
    dmLastSilentBy[silentKey] = silent;
    if (silent) return;
    const poke = !!(conf.poke && conf.poke.on && Math.random() * 100 < Number(conf.poke.pct || 0));
    /* 动态私信走自己的节奏（设置里切到分开时） */
    const pace = (window.Y && window.Y.reply && window.Y.reply.paceFor) ? window.Y.reply.paceFor('dm', conf) : conf.pace;
    let wait = Math.max(700, span(pace.min, pace.max) * 1000);
    if (poke) wait = Math.min(wait, 4200);
    const live = resolveThread(thread) || thread;
    if (!live || !live.id) return;
    const now = Date.now();
    let due = now + wait;
    const items = [];
    const addItem = function (it) {
      const msg = typeof it === 'string' ? { text: it } : Object.assign({}, it);
      due += items.length === 0 ? 280 : (650 + Math.random() * 700);
      items.push({ id: dmPendingId(), type: 'msg', due: Math.round(due), msg: msg });
    };
    if (poke && typeof H.smsPokeFor === 'function') {
      addItem(H.smsPokeFor('dm', conf, cid));
    } else {
      const maxB = Math.max(1, Math.min(5, Number(pace.bubbles) || 3));
      const n = 1 + Math.floor(Math.random() * maxB);
      const lines = [];
      for (let i = 0; i < n; i++) {
        let line = cardFor('dm', cid);
        let guard = 0;
        while (lines.some(function (x) { return cardText(x) === cardText(line); }) && guard++ < 6) line = cardFor('dm', cid);
        lines.push(line);
      }
      lines.forEach(addItem);
    }
    if (!items.length) return;
    items[items.length - 1].afterSteal = true;
    if (hooks.onTyping) { try { hooks.onTyping(true); } catch (e) {} }
    if (hooks.onTyping) {
      setTimeout(function () { try { hooks.onTyping(false); } catch (e) {} }, Math.max(300, wait + 300));
    }
    dmAppendPending(live, items);
  };

  /* 手动让 TA 主动发一条（动态私信顶栏的小星星） */
  function cardForContact(channel, cid) {
    if (typeof H.smsCardFor === 'function') return H.smsCardFor(channel || 'dm', cid);
    return '嗯，我在。';
  }
  H.contactPoke = function (id, hooks) {
    hooks = hooks || {};
    const C = contactsApi();
    let cid = hooks.cid || '';
    if (!cid && id && C && C.contactFromThreadId) {
      const hit = C.contactFromThreadId(id);
      if (hit && hit.id) cid = hit.id;
    }
    if (!cid) cid = activeCid();
    let t = id
      ? (H.S.sms || []).filter(function (x) { return x && x.id === id; })[0]
      : ensureThread(cid);
    if (!t) return false;
    if (appOff(threadAppOf(t))) return false;
    const ch = dmIsThread(t) ? 'dm' : 'sms';
    const msg = cardForContact(ch, cid);
    const m = typeof msg === 'string' ? { text: msg } : Object.assign({}, msg);
    if (hooks.onTyping) { try { hooks.onTyping(true); } catch (e) {} }
    setTimeout(function () { try { if (hooks.onTyping) hooks.onTyping(false); } catch (e) {} }, 1700);
    return dmAppendPending(t, [{
      id: dmPendingId(), type: 'msg',
      due: Date.now() + 700 + Math.random() * 900,
      msg: m
    }]);
  };

  /* ---------------- 安静一阵子：TA 主动发一条 ----------------
     每个联系人各自独立计时、各自读自己的主动设置；多联系人互不等待。
     间隔是「距上次消息多久」的随机区间，单位可选秒 / 分钟 / 小时，默认 1~10 分钟。
     到点按概率掷一次；没掷中就再等一轮随机间隔。 */
  let pokeTimers = {};
  let pokeArmed = {};
  let pokePlans = {};
  function pcfg(cid) {
    try {
      if (H.relay && H.relay.load) return H.relay.load(cid).proactive;
    } catch (e) {}
    return { on: true, pct: 30, min: 1, max: 10, unit: 'min' };
  }
  /* 免打扰：TA 的定时主动消息让位（消息照常，只是不主动发） */
  function dndOn() {
    try { return !!(window.Y && window.Y.system && window.Y.system.isDnd && window.Y.system.isDnd()); }
    catch (e) { return false; }
  }
  /* 桌面设置 → 聊天框：统一权限读取（缺省放行，老数据不变） */
  function chatPermCan(cap, box, cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (!P || typeof P.can !== 'function') return true;
      return !!P.can(cap, box, cid || undefined);
    } catch (e) { return true; }
  }
  function chatPermDenied(cap, box, cid) { return !chatPermCan(cap, box, cid); }
  const PRO_BOXES = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
  function boxApp(box) {
    if (box === 'sms') return 'sms';
    if (box === 'dm') return 'moments';
    return box;
  }
  function boxAlive(box) { return PRO_BOXES.indexOf(box) >= 0 && !appOff(boxApp(box)); }
  function allProactiveBoxes(cid) {
    let list = PRO_BOXES.slice();
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (P && typeof P.allowed === 'function') {
        const allow = P.allowed('proact', cid) || [];
        list = list.filter(function (b) { return allow.indexOf(b) >= 0; });
      } else {
        list = list.filter(function (b) { return chatPermCan('proact', b, cid); });
      }
    } catch (e) {}
    list = list.filter(boxAlive);
    const CR = window.Y && Y.contacts;
    if (CR && typeof CR.accountOn === 'function') {
      list = list.filter(function (b) {
        const k = b === 'dm' ? 'moments' : b;
        return CR.accountOn(cid, k);
      });
    }
    return list;
  }
  function lastActiveOf(cid) {
    try {
      const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
      if (P && typeof P.lastActive === 'function') return P.lastActive(cid);
    } catch (e) {}
    return null;
  }
  /* 回复设置「跟随当前聊天框」：
     follow ＝ 开着跟随、时间窗内、当前框允许主动发 → 只发这个框
     blocked ＝ 开着跟随、有最近聊过的框但该框不允许主动发 / 应用已卸载 → 先按住不发
     off ＝ 用户关掉跟随：在勾选且允许主动发的聊天框里轮流挑，不再固定当前框
     idle ＝ 开着跟随但最近没在任何框聊过，沿用原来短信 / 私信最近会话的选法 */
  let manualPick = {};
  let manualLastBox = {};
  function manualBoxFor(cid, all, la) {
    const cur = manualPick[cid];
    if (cur && all.indexOf(cur) >= 0) return cur;
    let idx = -1;
    if (manualLastBox[cid] && all.indexOf(manualLastBox[cid]) >= 0) {
      idx = (all.indexOf(manualLastBox[cid]) + 1) % all.length;
    } else if (la && la.box && all.indexOf(la.box) >= 0) {
      /* 第一次从最近聊过的框起跳，之后每次发完顺延到下一个勾选框 */
      idx = all.indexOf(la.box);
    } else {
      idx = Math.floor(Math.random() * all.length);
    }
    const pick = all[idx];
    manualPick[cid] = pick;
    return pick;
  }
  function advanceManualBox(cid, box) {
    manualLastBox[cid] = box;
    delete manualPick[cid];
  }
  function manualLastAt(cid, box, la) {
    if (la && la.box === box) return Number(la.at) || 0;
    return 0;
  }
  function followPlan(cid) {
    const R = window.Y && window.Y.reply;
    if (!R || typeof R.followState !== 'function') return { mode: 'off' };
    const st = R.followState(cid);
    if (!st || !st.on) return { mode: 'off' };
    if (!st.box) return { mode: 'idle' };
    if (PRO_BOXES.indexOf(st.box) < 0) return { mode: 'idle' };
    if (!boxAlive(st.box) || !chatPermCan('proact', st.box, cid)) return { mode: 'blocked', box: st.box };
    return { mode: 'follow', box: st.box, at: Number(st.at) || Date.now() };
  }
  function fallbackProactiveBox(all, cid, mode, la) {
    const legacy = all.filter(function (b) { return b === 'sms' || b === 'dm'; });
    if (legacy.length) {
      const t = threadForContact(cid, legacy);
      let box = legacy[0];
      if (t) {
        const isD = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
        box = isD ? 'dm' : 'sms';
      }
      if (all.indexOf(box) < 0) box = legacy[0];
      const msgs = t && t.msgs;
      const lastAt = msgs && msgs.length ? (Number(msgs[msgs.length - 1].at) || 0) : 0;
      return { mode: mode, box: box, lastAt: lastAt };
    }
    const box = all[0];
    const lastAt = (la && la.box === box && la.at) ? (Number(la.at) || 0) : 0;
    return { mode: mode, box: box, lastAt: lastAt };
  }
  function proactivePlan(cid) {
    const fp = followPlan(cid);
    if (fp.mode === 'blocked') return { blocked: true, box: fp.box };
    const all = allProactiveBoxes(cid);
    const la = lastActiveOf(cid);
    if (fp.mode === 'follow') return { mode: 'follow', box: fp.box, lastAt: fp.at };
    if (!all.length) return { blocked: true };
    if (fp.mode === 'off') {
      const box = manualBoxFor(cid, all, la);
      return { mode: 'manual', box: box, lastAt: manualLastAt(cid, box, la) };
    }
    return fallbackProactiveBox(all, cid, 'idle', null);
  }
  function proKey(info) { return String(info.box || '') + ':' + (Number(info.lastAt) || 0); }
  function proSig(c, info) {
    return [c.unit || 'min', c.min, c.max, info.mode || '', info.box || ''].join('|');
  }
  function proactivePayload(card) {
    if (typeof card === 'string') return card ? { text: card } : null;
    if (!card || typeof card !== 'object') return null;
    const text = cardText(card);
    if (card.kind === 'image' || card.kind === 'sticker') {
      const img = String(card.src || card.img || '');
      if (img) return { text: text || '[图片]', img: img };
    }
    if (card.kind === 'voice') return { text: text || '[语音]' };
    return text ? { text: text } : null;
  }
  function sendProactive(cid, box) {
    if (!box || !boxAlive(box)) return false;
    if (!chatPermCan('proact', box, cid)) return false;
    const card = cardForContact(box === 'dm' ? 'dm' : box, cid);
    if (box === 'sms' || box === 'dm') {
      const t = box === 'dm' ? ensureDmThread(cid) : ensureThread(cid);
      if (!t || !Array.isArray(t.msgs)) return false;
      push(t, card);
      return true;
    }
    const payload = proactivePayload(card);
    if (!payload) return false;
    if (!H.chatBox || typeof H.chatBox.deliver !== 'function') return false;
    const ok = H.chatBox.deliver(box, cid, payload, { from: 'ta' });
    if (ok) {
      /* 让桌面角标 / 小组件知道有新消息（短信 / 私信由 push 自己发，避免重复） */
      emit('yanio:contact-message', {
        id: box + '-' + cid, name: contactNameOf(cid, box), at: Date.now(),
        from: 'them', text: payload.text || '[图片]', img: payload.img || '',
        contactId: cid, box: box
      });
    }
    return ok;
  }
  function threadForContact(cid, allowed) {
    const allow = Array.isArray(allowed) ? allowed : ['sms', 'dm'];
    const wantS = allow.indexOf('sms') >= 0;
    const wantD = allow.indexOf('dm') >= 0;
    let s = null, d = null;
    if (wantS) { try { s = ensureThread(cid); } catch (e) { s = null; } }
    if (wantD) { try { d = ensureDmThread(cid); } catch (e) { d = null; } }
    if (!d || !Array.isArray(d.msgs) || !d.msgs.length) return s;
    if (!s || !Array.isArray(s.msgs) || !s.msgs.length) return d;
    const ls = Number(s.msgs[s.msgs.length - 1].at) || 0;
    const ld = Number(d.msgs[d.msgs.length - 1].at) || 0;
    return ld > ls ? d : s;
  }
  function activeThread() { return threadForContact(activeCid()); }
  function proGapMs(c) {
    const unit = (c && c.unit && ({ s: 1, min: 60, h: 3600 })[c.unit]) ? c.unit : 'min';
    const k = unit === 's' ? 1000 : unit === 'h' ? 3600000 : 60000;
    const lo = Math.max(1, Number(c.min) || 1);
    const hi = Math.max(lo, Number(c.max) || lo);
    return (lo + Math.random() * (hi - lo)) * k;
  }
  function clearPokeTimer(cid) {
    if (pokeTimers[cid]) { clearTimeout(pokeTimers[cid]); delete pokeTimers[cid]; }
    pokeArmed[cid] = 0;
  }
  function armPokeTimer(cid, ms) {
    clearPokeTimer(cid);
    const wait = Math.max(1000, Math.min(48 * 3600e3, Number(ms) || 0));
    const plan = pokePlans[cid] || {};
    pokeArmed[cid] = plan.due;
    pokeTimers[cid] = setTimeout(function () {
      delete pokeTimers[cid];
      pokeArmed[cid] = 0;
      pokeTick(cid);
    }, wait);
  }
  function maybePokeFor(cid) {
    if (dndOn()) { clearPokeTimer(cid); pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const c = pcfg(cid);
    if (!c.on) { clearPokeTimer(cid); pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const info = proactivePlan(cid);
    if (!info || info.blocked || !info.box) { clearPokeTimer(cid); pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const lastAt = Number(info.lastAt) || 0;
    const key = proKey(info);
    const sig = proSig(c, info);
    const now = Date.now();
    let plan = pokePlans[cid];
    if (!plan || plan.key !== key || plan.sig !== sig || !plan.due) {
      let due = (lastAt || now) + proGapMs(c);
      /* 刚打开页面 / 回前台时早就过了点：重新等一轮随机间隔，不立刻补发 */
      if (due <= now + 1000) due = now + proGapMs(c);
      plan = { key: key, sig: sig, due: due };
      pokePlans[cid] = plan;
    }
    const remain = plan.due - now;
    if (pokeTimers[cid]) {
      if (pokeArmed[cid] !== plan.due) armPokeTimer(cid, remain);
      return;
    }
    armPokeTimer(cid, remain);
  }
  function maybePoke() {
    const C = contactsApi();
    const ids = C && C.list ? C.list().map(function (x) { return x.id; }) : [activeCid()];
    ids.forEach(function (cid) {
      if (pokePlans[cid] && pokePlans[cid].gone) return;
      try { maybePokeFor(cid); } catch (e) {}
    });
    /* 删掉已不存在的联系人的定时器 */
    Object.keys(pokeTimers).forEach(function (cid) {
      if (ids.indexOf(cid) >= 0) return;
      clearPokeTimer(cid);
      delete pokePlans[cid];
    });
  }
  function pokeTick(cid) {
    if (dndOn()) { pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const c = pcfg(cid);
    if (!c.on) { pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const info = proactivePlan(cid);
    if (!info || info.blocked || !info.box) { pokePlans[cid] = { key: '', sig: '', due: 0 }; return; }
    const lastAt = Number(info.lastAt) || 0;
    const key = proKey(info);
    const sig = proSig(c, info);
    const now = Date.now();
    const plan = pokePlans[cid];
    if (!plan || plan.key !== key || plan.sig !== sig) {
      maybePokeFor(cid);
      return;
    }
    if (now < plan.due) {
      armPokeTimer(cid, plan.due - now);
      return;
    }
    if (Math.random() * 100 < (Number(c.pct) || 0)) {
      pokePlans[cid] = { key: '', sig: '', due: 0 };
      sendProactive(cid, info.box);
      if (info.mode === 'manual') advanceManualBox(cid, info.box);
      setTimeout(function () { try { maybePokeFor(cid); } catch (e) {} }, 1200);
      return;
    }
    pokePlans[cid] = { key: key, sig: sig, due: now + proGapMs(c) };
    armPokeTimer(cid, pokePlans[cid].due - now);
  }

  /* 启动 + 监听聊天资料 / 身份变化 / 联系人切换 */
  try { ensureThread(); ensureDmThread(); } catch (e) {}
  window.addEventListener('yanio:identity', function () {
    try { ensureThread(); ensureDmThread(); } catch (e) {}
  });
  window.addEventListener('yanio:contact-switched', function () {
    try { ensureThread(); ensureDmThread(); } catch (e) {}
  });
  window.addEventListener('yanio:contacts-changed', function (e) {
    if (!e || !e.detail) return;
    const reason = e.detail.reason;
    const id = e.detail.id || '';
    if (reason === 'add') {
      /* 新增联系人：聊天档案由共享层建好，这里同步默认创建动态私信会话（空会话，不塞示例消息） */
      try { ensureDmThread(id); } catch (err) {}
    } else if (reason === 'switch') {
      try { ensureThread(); ensureDmThread(); } catch (err) {}
    } else if (reason === 'name') {
      try { if (id) { ensureThread(id); ensureDmThread(id); } else { ensureThread(); ensureDmThread(); } } catch (err) {}
    }
  });
  window.addEventListener('storage', function (e) {
    if (e && (e.key === 'yanio.chat.v1' || e.key === 'yanio.chat.style.v1')) {
      try { ensureThread(); ensureDmThread(); } catch (err) {}
    }
  });
  window.addEventListener('focus', function () {
    try { ensureThread(); ensureDmThread(); } catch (e) {}
    try { maybePoke(); } catch (e) {}
  });
  window.addEventListener('yanio:chatperm', function () { try { maybePoke(); } catch (e) {} });
  window.addEventListener('yanio:reply-changed', function () { try { maybePoke(); } catch (e) {} });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== 'yanio.chatperm.v1') return;
    try { maybePoke(); } catch (err) {}
  });
  setTimeout(maybePoke, 4000);
  /* 可见时每 15 秒对一次表；页面隐藏时降为每分钟一次，避免后台空转 */
  let pokeBgLast = 0;
  setInterval(function () {
    if (document.hidden) {
      const now = Date.now();
      if (now - pokeBgLast < 60000) return;
      pokeBgLast = now;
    }
    maybePoke();
  }, 15e3);
  /* 页面隐藏较久再回来：主动消息重新等一轮，不按旧到点时刻立刻补发 */
  let pokeHiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { pokeHiddenAt = Date.now(); return; }
    if (pokeHiddenAt && Date.now() - pokeHiddenAt > 30e3) {
      Object.keys(pokeTimers).forEach(function (cid) { clearPokeTimer(cid); });
      pokePlans = {};
      try { maybePoke(); } catch (e) {}
    }
    pokeHiddenAt = 0;
  });
  /* 定时随机偷拿手机（冷却与概率照设置；没会话也能偷动态） */
  function stealTimerTick() {
    try {
      if (dndOn()) return false;
      const C = contactsApi();
      const ids = C && C.list ? C.list().map(function (x) { return x.id; }) : [activeCid()];
      const now = Date.now();
      let any = false;
      ids.forEach(function (cid) {
        try {
          const cfg = stealRootCfg(cid);
          const s = (cfg && cfg.steal) || {};
          if (!s.on || s.timerOn === false) return;
          const gapMs = timeMs(s.timerMin, s.timerMinUnit, 30);
          const last = lastStealTimerAt(cid);
          if (!last) { markStealTimerAt(cid, now); return; }
          if (now - last < gapMs) return;
          markStealTimerAt(cid, now);
          if (H.maybeStealPhone(null, 'timer', null, { contactId: cid })) any = true;
        } catch (e) {}
      });
      return any;
    } catch (e) { return false; }
  }
  H.stealTimerTick = stealTimerTick;
  /* 可见时每秒检查一次：到间隔就触发，设置改动 1 秒内生效（不重复解析聊天大存档）；
     页面隐藏时降为每 5 秒检查，保留后台定时偷拿但不逐秒空转 */
  let stealBgLast = 0;
  setInterval(function () {
    if (document.hidden) {
      const now = Date.now();
      if (now - stealBgLast < 5000) return;
      stealBgLast = now;
    }
    stealTimerTick();
  }, document.documentElement.classList.contains('perf-lite') ? 5000 : 1000);
  /* 后台到点补发动态私信回复：脚本常驻，刷新 / 切后台回来按 dmReplyPending 补落线程 */
  try { scheduleDmBg(); } catch (e) {}
  setTimeout(function () { try { dmBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { try { dmBgRun(); } catch (e) {} }
  });
  window.addEventListener('focus', function () { try { dmBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { dmBgRun(); } catch (e) {} });
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.glass.home.v1') { try { scheduleDmBg(true); } catch (err) {} }
  });
  window.addEventListener('yanio-state-write', function (e) {
    if (e && e.detail && e.detail.key === 'yanio.glass.home.v1') { try { scheduleDmBg(); } catch (err) {} }
  });
})();
