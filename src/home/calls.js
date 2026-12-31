/* yanio · 桌面：通话
   参考 iOS 电话：底部页签（最近通话 / 通讯录 / 拨号键盘），
   通讯录里只有联系人；通话是模拟的语音 / 视频通话：不能打字，
   只能按住说话和换表情，联系人用【主字卡】的内容回话。 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, uid = H.uid, pad = H.pad, hm = H.hm;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  /* 联系人手机里直接跑桌面同一份原生通话页（H.pov==='ta'）：机主＝联系人、对面＝用户 */
  const POV = !!(H && H.pov === 'ta');

  const MAX_DIAL = 15;
  /* 新增联系人时可自由勾选要开通的窗口账号；默认只开聊天，不再默认全开 */
  const ADD_ACCOUNTS = [
    { key: 'chat', label: '聊天', glyph: '聊' },
    { key: 'sms', label: '短信', glyph: '短' },
    { key: 'music', label: '音乐私信', glyph: '乐' },
    { key: 'moments', label: '动态私信', glyph: '动' },
    { key: 'vchat', label: 'vchat', glyph: 'V' },
    { key: 'qchat', label: 'qchat', glyph: 'Q' },
    { key: 'tchat', label: 'tchat', glyph: 'T' }
  ];
  const ADD_ACCOUNT_MAP = {};
  ADD_ACCOUNTS.forEach(function (a) { ADD_ACCOUNT_MAP[a.key] = a; });

  function contact() {
    const raw = H.contact ? H.contact('chat') : { id: 'ta', name: '联系人', me: '用户', digits: '520', number: '520' };
    if (!POV) return raw;
    let v = null;
    try { if (H.identity && H.identity.get) v = H.identity.get('sms'); } catch (e) {}
    if (!v) return raw;
    return {
      id: String(raw.id || 'ta'),
      name: String(v.peer || '用户').trim() || '用户',
      me: String(v.me || '联系人').trim() || '联系人',
      digits: raw.digits || '520',
      number: raw.number || '520'
    };
  }
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  function contactList() {
    const C = contactsApi();
    if (!C) return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function contactRowInfo(id) {
    const C = contactsApi();
    const c = contact();
    if (POV) return { id: id || c.id, name: c.name, number: c.number || '520', avatar: '' };
    if (!C) return { id: id || c.id, name: c.name, number: c.number || '520', avatar: '' };
    /* 指定了未知 / 已删除的 id 时不要静默回落成当前 active 联系人 */
    const entry = (id && C.get(id)) || (id ? {} : (C.active() || {}));
    const rid = entry.id || id || c.id;
    return {
      id: rid,
      name: C.name(rid, 'sms') || c.name || '联系人',
      number: entry.number || '520',
      avatar: (C.avatarSrc ? C.avatarSrc(rid) : (entry.avatar || '')),
      active: rid === C.activeId()
    };
  }
  function callsList() {
    if (POV && H.povCalls) return H.povCalls();
    return H.S.calls || [];
  }
  function saveCalls() {
    if (POV && H.povSaveCalls) { H.povSaveCalls(); return; }
    H.save();
  }
  /* 七个聊天框的通话记录（S.calls 里 chatCall:1）：按结局给出比 已拨/未接 更准的文案 */
  function chatCallLabel(x) {
    if (!x || !x.chatCall) return '';
    var o = String(x.outcome || '');
    if (o === 'reject') return x.type === 'miss' ? '已拒接' : '已拒绝';
    if (o === 'miss') return x.type === 'miss' ? '未接来电' : '未接听';
    if (o === 'busy') return '忙线';
    if (o === 'cancel') return '已取消';
    if (o === 'drop') return '通话中断';
    return '';
  }
  function chatCallBusy() {
    try {
      if (window.YanioChatCall && typeof window.YanioChatCall.busy === 'function' && window.YanioChatCall.busy()) return true;
      if (window.YanioChatCall && typeof window.YanioChatCall.liveRecent === 'function') return !!window.YanioChatCall.liveRecent();
    } catch (e) {}
    try {
      var raw = localStorage.getItem('yanio.chatcall.seen');
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.id && Date.now() - (Number(o.at) || 0) < 60000) return true;
      }
    } catch (e) {}
    return false;
  }
  /* 通讯录（短信）场景的昵称 / 头像：和桌面设置「形象 → 通讯录（短信）」共用同一份 */
  function smsIdent() {
    try {
      if (H.identity && H.identity.get) return H.identity.get('sms');
    } catch (e) {}
    return null;
  }
  function myName() {
    const v = smsIdent();
    if (v && v.me) return v.me;
    const c = contact();
    return String(c.me || '').trim() || '用户';
  }
  function myAvatar() {
    const v = smsIdent();
    return v && v.meAvatar ? v.meAvatar : '';
  }
  function peerAvatar() {
    const v = smsIdent();
    return v && v.peerAvatar ? v.peerAvatar : '';
  }
  /* 通讯录昵称：独立库模式下就是通讯录（短信）这一套里的联系人昵称，不再只是跟随聊天的单字段 */
  function smsNameRaw() {
    if (call && call.c && call.c.name) return String(call.c.name || '').trim();
    const v = smsIdent();
    if (v) return String(v.peer || '').trim();
    return String(contact().name || '').trim();
  }
  function resizeAvaFile(file, cb) {
    if (!file) return cb('');
    const reader = new FileReader();
    reader.onerror = function () { cb(''); };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () { cb(''); };
      img.onload = function () {
        try {
          const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
          const side = Math.min(iw, ih), w = Math.max(1, Math.min(160, side));
          const cv = document.createElement('canvas'); cv.width = cv.height = w;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
          cb(cv.toDataURL('image/jpeg', 0.84));
        } catch (e) { cb(String(reader.result || '')); }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }
  function durText(sec) {
    sec = Math.max(0, Number(sec) || 0);
    return Math.floor(sec / 60) + '′' + pad(sec % 60) + '″';
  }
  function sameName(a, b) {
    return String(a == null ? '' : a).trim().toLowerCase() ===
      String(b == null ? '' : b).trim().toLowerCase();
  }
  function prettyDial(d) {
    return String(d || '').replace(/(\d{4})(?=\d)/g, '$1 ');
  }
  /* iOS 最近通话右侧的时间：今天给时刻，昨天给“昨天”，更早给日期 */
  function dayStamp(ts) {
    const d = new Date(ts || Date.now());
    const n = new Date();
    if (d.toDateString() === n.toDateString()) return hm(ts);
    const y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天';
    if (d.getFullYear() === n.getFullYear()) return (d.getMonth() + 1) + '/' + d.getDate();
    return d.getFullYear() + '/' + (d.getMonth() + 1);
  }
  /* 今天只留时刻，别写成「13:48 13:48」；更早的日期补上时刻 */
  function whenText(ts) {
    const d = new Date(ts || Date.now());
    if (d.toDateString() === new Date().toDateString()) return hm(ts);
    return dayStamp(ts) + ' ' + hm(ts);
  }
  /* 通话记录的时间轴精确到秒 */
  function hms(ts) {
    const d = new Date(ts || Date.now());
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  /* 联系人的默认头像：统一用中性人形矢量，不写名字首字 */
  function personIcon() {
    const U = window.Y && window.Y.util;
    if (U && typeof U.personIcon === 'function') return U.personIcon();
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
  }

  /* ---------------- 表情 ----------------
     视频 / 语音通话共用一套表情，常用 + 情绪 + 小动作共 40 个。 */
  const EXPR = [
    { id: 'calm', emoji: '😌', label: '平静' },
    { id: 'happy', emoji: '😊', label: '开心' },
    { id: 'shy', emoji: '😳', label: '害羞' },
    { id: 'love', emoji: '🥰', label: '心动' },
    { id: 'miss', emoji: '🥺', label: '想念' },
    { id: 'surprise', emoji: '😮', label: '惊讶' },
    { id: 'soft', emoji: '💗', label: '温柔' },
    { id: 'play', emoji: '😏', label: '调皮' },
    { id: 'tired', emoji: '😴', label: '困倦' },
    { id: 'sad', emoji: '😔', label: '低落' },
    { id: 'laugh', emoji: '😄', label: '大笑' },
    { id: 'think', emoji: '🤔', label: '在想' },
    { id: 'cry', emoji: '😭', label: '大哭' },
    { id: 'angry', emoji: '😠', label: '生气' },
    { id: 'pout', emoji: '😤', label: '不服' },
    { id: 'awkward', emoji: '😅', label: '尴尬' },
    { id: 'confused', emoji: '😕', label: '疑惑' },
    { id: 'sleepy', emoji: '🥱', label: '犯困' },
    { id: 'wink', emoji: '😉', label: '眨眼' },
    { id: 'cool', emoji: '😎', label: '耍酷' },
    { id: 'nervous', emoji: '😬', label: '紧张' },
    { id: 'star', emoji: '🤩', label: '崇拜' },
    { id: 'kiss', emoji: '😘', label: '亲亲' },
    { id: 'hug', emoji: '🤗', label: '抱抱' },
    { id: 'dizzy', emoji: '😵', label: '晕乎乎' },
    { id: 'sick', emoji: '🤒', label: '不舒服' },
    { id: 'yummy', emoji: '😋', label: '馋了' },
    { id: 'speechless', emoji: '😑', label: '无语' },
    { id: 'excited', emoji: '🤪', label: '兴奋' },
    { id: 'scared', emoji: '😱', label: '害怕' },
    { id: 'pray', emoji: '🙏', label: '拜托' },
    { id: 'clap', emoji: '👏', label: '鼓掌' },
    { id: 'thumbs', emoji: '👍', label: '点赞' },
    { id: 'heartbreak', emoji: '💔', label: '心碎' },
    { id: 'sparkle', emoji: '✨', label: '发光' },
    { id: 'rose', emoji: '🌹', label: '送花' },
    { id: 'music', emoji: '🎵', label: '听歌' },
    { id: 'coffee', emoji: '☕', label: '想喝' },
    { id: 'cat', emoji: '🐱', label: '猫猫' },
    { id: 'ok', emoji: '👌', label: '好的' }
  ];
  const EXPR_GROUPS = [
    { id: 'all', label: '全部' },
    { id: 'recent', label: '最近' },
    { id: 'common', label: '常用', ids: ['calm', 'happy', 'shy', 'love', 'miss', 'surprise', 'soft', 'play', 'tired', 'sad', 'laugh', 'think'] },
    { id: 'mood', label: '情绪', ids: ['cry', 'angry', 'pout', 'awkward', 'confused', 'nervous', 'star', 'dizzy', 'sick', 'speechless', 'excited', 'scared', 'heartbreak', 'sparkle'] },
    { id: 'action', label: '动作', ids: ['sleepy', 'wink', 'cool', 'kiss', 'hug', 'yummy', 'pray', 'clap', 'thumbs', 'rose', 'music', 'coffee', 'cat', 'ok'] }
  ];
  const EXPR_GROUP_OF = {};
  EXPR_GROUPS.forEach(function (g) {
    if (!g.ids) return;
    g.ids.forEach(function (id) { EXPR_GROUP_OF[id] = g.id; });
  });
  const EXPR_MAP = {};
  EXPR.forEach(function (e) { EXPR_MAP[e.id] = e; });
  function exprOf(id) { return EXPR_MAP[id] || EXPR[0]; }
  function randomExpr() { return EXPR[Math.floor(Math.random() * EXPR.length)]; }
  function exprItemsHtml(list) {
    return list.map(function (x) {
      return '<button class="expr-item" type="button" data-expr="' + x.id + '">' +
        '<b>' + x.emoji + '</b><span>' + x.label + '</span></button>';
    }).join('');
  }
  function exprGridHtml(tab, currentId) {
    tab = tab || 'all';
    let list = EXPR;
    if (tab === 'recent') {
      const recent = readCallPrefs().recentExpr;
      list = recent.map(function (id) { return EXPR_MAP[id]; }).filter(Boolean);
      if (!list.length) return '<p class="expr-empty">还没有用过表情，选一个试试。</p>';
    } else if (tab !== 'all') {
      list = EXPR.filter(function (x) { return (EXPR_GROUP_OF[x.id] || 'common') === tab; });
    }
    let html = exprItemsHtml(list);
    if (currentId) {
      html = html.replace('class="expr-item" type="button" data-expr="' + currentId + '"',
        'class="expr-item on" type="button" data-expr="' + currentId + '"');
    }
    return html;
  }
  function exprForLine(text) {
    const s = String(text || '');
    if (/晚安|睡|困|梦/.test(s)) return 'tired';
    if (/想你|喜欢|爱|心动|贴贴/.test(s)) return 'love';
    if (/亲亲|么么|mua/i.test(s)) return 'kiss';
    if (/抱抱|拥抱/.test(s)) return 'hug';
    if (/害羞|脸红/.test(s)) return 'shy';
    if (/生气|讨厌|哼/.test(s)) return 'angry';
    if (/难过|累|不开心|哭|委屈/.test(s)) return 'sad';
    if (/害怕|吓|怕/.test(s)) return 'scared';
    if (/吃|饭|饿|好吃/.test(s)) return 'happy';
    if (/咖啡|奶茶/.test(s)) return 'coffee';
    if (/笑|开心|高兴|好听/.test(s)) return 'laugh';
    if (/冷|雪|雨|风|暖|夜/.test(s)) return 'soft';
    if (/拜托|求求|谢谢/.test(s)) return 'pray';
    if (/[?？]|怎么|为什么|吗/.test(s)) return 'think';
    return randomExpr().id;
  }

  /* ---------------- 联系人台词：优先主字卡 ---------------- */
  function dedupe(list) {
    const seen = {};
    return list.filter(function (t) {
      const s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
      if (!s || seen[s]) return false;
      seen[s] = 1;
      return true;
    }).map(function (t) { return String(t).replace(/\s+/g, ' ').trim(); });
  }
  function callPool(cidArg) {
    const cid = cidArg ? String(cidArg) : (contact().id || 'ta');
    const M = window.Y && window.Y.materials;
    let main = [];
    if (M) {
      main = M.pool(cid, 'import.主字卡').map(function (x) {
        return x && (x.text || x.title);
      }).filter(Boolean);
    }
    main = dedupe(main);
    if (main.length) return main;

    let back = [];
    if (M) {
      ['reply.通用', 'reply.导入', 'reply.闲聊', 'reply.晚安', 'reply.早安', 'reply.吃饭'].forEach(function (path) {
        M.pool(cid, path).forEach(function (x) {
          const t = x && (x.text || x.title);
          if (t) back.push(String(t));
        });
      });
    }
    back = dedupe(back);
    if (back.length) return back;
    return ['嗯，我在。', '然后呢？', '你说。', '我听着。', '今天怎么样？', '不用急，慢慢说。', '好。', '我在。'];
  }

  /* ---------------- 模拟话费 ----------------
     用户和联系人各有一份手机话费余额（单位：分），通话按秒同时扣费；
     余额用完会自动中断，双方都停在这一档——要先模拟充值才能继续拨 / 继续通话。 */
  const CREDIT_KEY = 'yanio.call.credit.v1';
  const CALL_PREFS_KEY = 'yanio.call.prefs.v1';
  const CREDIT_INIT = 52000;          // 每人初始 ¥520.00
  const CREDIT_RATE = 50;             // ¥0.50 / 分钟，按秒折算
  const CREDIT_PACKS = [1000, 3000, 5000, 10000]; // 模拟充值：¥10 / 30 / 50 / 100
  let creditCache = null;
  let callPrefsCache = null;
  let creditCacheCid = '';
  let callPrefsCacheCid = '';
  function creditCid() {
    try { if (call && call.cid) return String(call.cid); } catch (e) {}
    try { return String((contact() || {}).id || 'ta'); } catch (e) { return 'ta'; }
  }
  /* 从短信页等外部入口直接拨打某位联系人：不切换聊天当前联系人，只针对这一通电话取联系人信息与字卡池 */
  function contactForCall(cid) {
    const info = contactRowInfo(cid);
    const base = contact();
    return {
      id: info.id || String(cid),
      name: info.name || base.name || '联系人',
      me: base.me || '用户',
      digits: info.number || base.digits || '520',
      number: info.number || base.number || '520'
    };
  }
  function readDoc(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) { return {}; }
  }
  function bucketOf(raw, cid) {
    if (cid === 'ta') return raw;
    const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
    return (map && map[cid] && typeof map[cid] === 'object') ? map[cid] : {};
  }
  function writeBucket(key, cid, body) {
    const raw = readDoc(key);
    if (cid === 'ta') {
      Object.keys(raw).forEach(function (k) { if (k !== 'byContact') delete raw[k]; });
      Object.keys(body).forEach(function (k) { raw[k] = body[k]; });
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      raw.byContact[cid] = body;
    }
    try { localStorage.setItem(key, JSON.stringify(raw)); } catch (e) {}
  }

  /* 联系人电子音（只在桌面底部导航栏的「通话」里生效，不用于联系人手机视角）：
     回话时用本地 Web Audio 合成电子音，不联网、不用 MiniMax。
     参数按联系人记在 yanio.call.prefs.v1 的 voice 字段里；默认关闭。 */
  const VOICE_PRESETS = {
    elec: { label: '电子音', pitch: 210, speed: 1.05, mod: 42, crush: 30, vib: 10 },
    robot: { label: '机器人', pitch: 140, speed: 0.95, mod: 78, crush: 48, vib: 18 },
    radio: { label: '对讲机', pitch: 260, speed: 1.15, mod: 16, crush: 72, vib: 4 },
    chip: { label: '8-bit', pitch: 360, speed: 1.45, mod: 6, crush: 82, vib: 0 }
  };
  const VOICE_RANGES = {
    pitch: [80, 420], speed: [0.5, 2], mod: [0, 100], crush: [0, 100], vib: [0, 100], vol: [0, 100]
  };
  const VOICE_FIELDS = [
    { key: 'pitch', label: '音调', step: 5, fmt: function (v) { return Math.round(v) + ' Hz'; } },
    { key: 'speed', label: '语速', step: 0.05, fmt: function (v) { return (Math.round(v * 100) / 100) + '×'; } },
    { key: 'mod', label: '电子感', step: 1, fmt: function (v) { return String(Math.round(v)); } },
    { key: 'crush', label: '失真', step: 1, fmt: function (v) { return String(Math.round(v)); } },
    { key: 'vib', label: '颤音', step: 1, fmt: function (v) { return String(Math.round(v)); } },
    { key: 'vol', label: '音量', step: 1, fmt: function (v) { return Math.round(v) + '%'; } }
  ];
  function voiceDefaults() {
    const p = VOICE_PRESETS.elec;
    return { on: false, preset: 'elec', pitch: p.pitch, speed: p.speed, mod: p.mod, crush: p.crush, vib: p.vib, vol: 100 };
  }
  function normVoice(raw) {
    const out = voiceDefaults();
    if (!raw || typeof raw !== 'object') return out;
    out.on = !!raw.on;
    ['pitch', 'speed', 'mod', 'crush', 'vib', 'vol'].forEach(function (k) {
      const n = Number(raw[k]);
      if (isFinite(n)) out[k] = Math.max(VOICE_RANGES[k][0], Math.min(VOICE_RANGES[k][1], n));
    });
    out.preset = typeof raw.preset === 'string' && (VOICE_PRESETS[raw.preset] || raw.preset === 'custom')
      ? raw.preset : voicePresetMatch(out);
    return out;
  }
  function voicePresetMatch(v) {
    const keys = Object.keys(VOICE_PRESETS);
    for (let i = 0; i < keys.length; i++) {
      const p = VOICE_PRESETS[keys[i]];
      const same = ['pitch', 'speed', 'mod', 'crush', 'vib'].every(function (k) {
        return Math.abs(Number(v[k]) - p[k]) < 0.001;
      });
      if (same) return keys[i];
    }
    return 'custom';
  }

  function readCallPrefs(cidArg) {
    const cid = cidArg ? String(cidArg) : creditCid();
    if (callPrefsCache && callPrefsCacheCid === cid) return callPrefsCache;
    const raw = bucketOf(readDoc(CALL_PREFS_KEY), cid);
    const out = { recentExpr: [], rechargeWho: '', rechargePack: 0, voice: voiceDefaults() };
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.recentExpr)) {
        out.recentExpr = raw.recentExpr.filter(function (id, i, arr) {
          return EXPR_MAP[id] && arr.indexOf(id) === i;
        }).slice(0, 8);
      }
      if (raw.rechargeWho === 'me' || raw.rechargeWho === 'ta') out.rechargeWho = raw.rechargeWho;
      if (isFinite(Number(raw.rechargePack)) && Number(raw.rechargePack) > 0) {
        out.rechargePack = Math.round(Number(raw.rechargePack));
      }
      out.voice = normVoice(raw.voice);
    }
    callPrefsCache = out;
    callPrefsCacheCid = cid;
    return out;
  }
  function saveCallPrefs(cidArg) {
    const cid = cidArg ? String(cidArg) : creditCid();
    const p = readCallPrefs(cid);
    writeBucket(CALL_PREFS_KEY, cid, {
      recentExpr: p.recentExpr.slice(0, 8),
      rechargeWho: p.rechargeWho || '',
      rechargePack: Number(p.rechargePack) || 0,
      voice: normVoice(p.voice)
    });
  }
  function noteRecentExpr(id) {
    if (!EXPR_MAP[id]) return;
    const p = readCallPrefs();
    const recent = [id].concat(p.recentExpr.filter(function (x) { return x !== id; }));
    p.recentExpr = recent.slice(0, 8);
    saveCallPrefs();
  }

  function readCredit(cidArg) {
    const cid = cidArg ? String(cidArg) : creditCid();
    if (creditCache && creditCacheCid === cid) return creditCache;
    let doc = readDoc(CREDIT_KEY);
    let raw = bucketOf(doc, cid);
    const out = { me: CREDIT_INIT, ta: CREDIT_INIT };
    if (raw && typeof raw === 'object') {
      /* 旧版出厂初始（¥5 / ¥20）且没动过：一次性抬到新的 ¥520（只迁默认联系人顶层） */
      if (cid === 'ta' &&
          ((Number(raw.me) === 500 && Number(raw.ta) === 500) ||
           (Number(raw.me) === 2000 && Number(raw.ta) === 2000))) {
        raw = { me: CREDIT_INIT, ta: CREDIT_INIT };
        writeBucket(CREDIT_KEY, cid, raw);
      }
      ['me', 'ta'].forEach(function (k) {
        const n = Number(raw[k]);
        if (isFinite(n) && n >= 0) out[k] = Math.round(n);
      });
    }
    /* 联系人手机视角：机主（me）对应存储里的 ta（联系人），对面（ta）对应用户 raw me */
    const res = POV ? { me: out.ta, ta: out.me } : out;
    creditCache = res;
    creditCacheCid = cid;
    return res;
  }
  function saveCredit(cidArg) {
    const cid = cidArg ? String(cidArg) : creditCid();
    const c = readCredit(cid);
    c.me = Math.max(0, Math.round(Number(c.me) || 0));
    c.ta = Math.max(0, Math.round(Number(c.ta) || 0));
    const raw = POV ? { me: c.ta, ta: c.me } : { me: c.me, ta: c.ta };
    writeBucket(CREDIT_KEY, cid, raw);
  }
  function yuan(cents) {
    return '¥' + (Math.max(0, Number(cents) || 0) / 100).toFixed(2);
  }
  function whoLabel(who, cidArg) {
    if (who === 'ta') {
      const cid = cidArg ? String(cidArg) : '';
      if (cid && cid !== creditCid()) {
        try { return contactRowInfo(cid).name || '联系人'; } catch (e) {}
      }
      return String(smsNameRaw() || contact().name || '联系人');
    }
    return '我';
  }
  function creditOf(who, cidArg) {
    const c = readCredit(cidArg);
    return who === 'ta' ? c.ta : c.me;
  }
  /* 当前应显示 / 扣到的余额：通话中按已接通时长实时折算 */
  function creditNow(cidArg) {
    const cid = cidArg ? String(cidArg) : creditCid();
    if (call && call.bill && cid === (call.cid || creditCid())) {
      const r = billRemaining();
      return { me: r.me, ta: r.ta };
    }
    const c = readCredit(cid);
    return { me: c.me, ta: c.ta };
  }
  function paintCredit() {
    const cur = creditNow();
    document.querySelectorAll('[data-credit-val]').forEach(function (el) {
      const k = el.dataset.creditVal === 'ta' ? 'ta' : 'me';
      const elCid = el.dataset.creditCid ? String(el.dataset.creditCid) : '';
      const n = (elCid && elCid !== creditCid()) ? readCredit(elCid)[k] : cur[k];
      el.textContent = yuan(n);
      el.classList.toggle('low', n <= 100);
      el.classList.toggle('empty', n <= 0.4);
    });
    if (creditModal && !creditModal.hidden) refreshRechargeModal();
  }
  function addCredit(who, cents, cidArg) {
    const k = who === 'ta' ? 'ta' : 'me';
    const targetCid = cidArg ? String(cidArg) : creditCid();
    const amount = Math.max(0, Math.round(Number(cents) || 0));
    if (!amount) return 0;
    const c = readCredit(targetCid);
    c[k] = Math.max(0, Math.round((Number(c[k]) || 0) + amount));
    saveCredit(targetCid);
    /* 通话中充值：同步抬高这一通的计费起点，实时余额立刻变多 */
    if (call && call.bill && targetCid === (call.cid || creditCid())) {
      call.bill.start[k] = Math.max(0, Number(call.bill.start[k]) || 0) + amount;
      const remNow = billRemaining();
      if (Math.min(remNow.me, remNow.ta) > 100) {
        call.warned30 = false;
        call.warned10 = false;
      }
    }
    paintCredit();
    return c[k];
  }

  /* ---------------- 模拟充话费弹层 ---------------- */
  let creditModal = null;
  let rechargeWho = 'me';
  let rechargeCid = '';
  let rechargeReturnFocus = null;
  function ensureRechargeModal() {
    if (creditModal) return creditModal;
    const el = document.createElement('div');
    el.className = 'call-recharge-layer';
    el.hidden = true;
    el.innerHTML =
      '<div class="call-recharge" role="dialog" aria-modal="true" aria-labelledby="cr-title">' +
        '<button class="cr-close" type="button" data-cr-close aria-label="关闭">×</button>' +
        '<span class="cr-kicker">模拟充话费</span>' +
        '<h3 class="cr-title" id="cr-title">充话费</h3>' +
        '<div class="cr-who" role="group" aria-label="充值对象">' +
          '<button type="button" data-cr-who="me">我</button>' +
          '<button type="button" data-cr-who="ta">联系人</button>' +
        '</div>' +
        '<p class="cr-sub" id="cr-sub">当前余额 ' + yuan(CREDIT_INIT) + '</p>' +
        '<div class="cr-packs">' +
          CREDIT_PACKS.map(function (c) {
            return '<button class="cr-pack" type="button" data-cr-pack="' + c + '">' +
              '<b>' + yuan(c).replace('.00', '') + '</b><small>+ ' + yuan(c) + '</small>' +
              '<em class="cr-used">上次</em></button>';
          }).join('') +
        '</div>' +
        '<div class="cr-custom">' +
          '<span>自定义</span>' +
          '<input id="cr-custom-input" type="number" inputmode="decimal" min="0.01" max="9999" step="0.01" placeholder="输入金额" aria-label="自定义充值金额">' +
          '<button type="button" data-cr-custom>充值</button>' +
        '</div>' +
        '<p class="cr-tip">只是模拟充值，不会产生真实扣款。通话按秒扣费，双方各 ¥0.50 / 分钟；余额为 0 时无法继续通话。</p>' +
      '</div>';
    (document.getElementById('phone-screen') || H.overlayRoot || document.body).appendChild(el);
    function doRecharge(amount) {
      addCredit(rechargeWho, amount, rechargeCid);
      H.toast('已为' + whoLabel(rechargeWho, rechargeCid) + '模拟充值 ' + yuan(amount));
      const p = readCallPrefs(rechargeCid);
      p.rechargeWho = rechargeWho;
      p.rechargePack = amount;
      saveCallPrefs(rechargeCid);
      refreshRechargeModal();
    }
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-cr-close]') || e.target === el) { closeRecharge(); return; }
      const whoBtn = e.target.closest('[data-cr-who]');
      if (whoBtn) {
        rechargeWho = whoBtn.dataset.crWho === 'ta' ? 'ta' : 'me';
        const p = readCallPrefs(rechargeCid);
        p.rechargeWho = rechargeWho;
        saveCallPrefs(rechargeCid);
        refreshRechargeModal();
        return;
      }
      const pack = e.target.closest('[data-cr-pack]');
      if (pack) {
        const amount = Number(pack.dataset.crPack) || 0;
        if (!amount) return;
        doRecharge(amount);
        return;
      }
      if (e.target.closest('[data-cr-custom]')) {
        const input = el.querySelector('#cr-custom-input');
        const raw = input ? String(input.value || '').trim() : '';
        const val = Number(raw);
        if (!isFinite(val) || val <= 0) { H.toast('请输入大于 0 的充值金额'); if (input) input.focus(); return; }
        const cents = Math.round(val * 100);
        if (cents > 999999) { H.toast('单次模拟充值最多 ¥9999.99'); if (input) input.focus(); return; }
        if (input) input.value = '';
        doRecharge(cents);
      }
    });
    /* 焦点留在弹层里 + 自定义金额回车提交 */
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'cr-custom-input') {
        e.preventDefault();
        const b = el.querySelector('[data-cr-custom]');
        if (b) b.click();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = Array.prototype.slice.call(el.querySelectorAll('button, input')).filter(function (n) {
        return !n.disabled && !n.hidden && n.offsetParent !== null;
      });
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    });
    creditModal = el;
    return el;
  }
  function refreshRechargeModal() {
    if (!creditModal) return;
    const cur = creditNow(rechargeCid || creditCid());
    const prefs = readCallPrefs(rechargeCid || creditCid());
    creditModal.querySelectorAll('[data-cr-who]').forEach(function (b) {
      const k = b.dataset.crWho === 'ta' ? 'ta' : 'me';
      b.classList.toggle('on', k === rechargeWho);
      if (k === 'ta') b.textContent = whoLabel('ta', rechargeCid);
    });
    const title = creditModal.querySelector('#cr-title');
    if (title) title.textContent = '为' + whoLabel(rechargeWho, rechargeCid) + '充话费';
    const sub = creditModal.querySelector('#cr-sub');
    if (sub) sub.textContent = '当前余额 ' + yuan(cur[rechargeWho]) + ' · 通话按秒扣费';
    creditModal.querySelectorAll('[data-cr-pack]').forEach(function (b) {
      const n = Number(b.dataset.crPack) || 0;
      b.classList.toggle('used', !!prefs.rechargePack && n === prefs.rechargePack);
    });
    const custom = creditModal.querySelector('.cr-custom');
    const input = creditModal.querySelector('#cr-custom-input');
    const customLast = !!prefs.rechargePack && CREDIT_PACKS.indexOf(prefs.rechargePack) < 0;
    if (custom) custom.classList.toggle('used', customLast);
    if (input && !input.value) {
      input.placeholder = customLast ? '上次 ¥' + (prefs.rechargePack / 100).toFixed(2) : '输入金额';
    }
  }
  function openRecharge(who, returnEl, cidArg) {
    rechargeCid = cidArg ? String(cidArg) : creditCid();
    const prefs = readCallPrefs(rechargeCid);
    if (who === 'ta' || who === 'me') rechargeWho = who;
    else rechargeWho = prefs.rechargeWho === 'ta' ? 'ta' : 'me';
    prefs.rechargeWho = rechargeWho;
    saveCallPrefs(rechargeCid);
    const el = ensureRechargeModal();
    const wasHidden = el.hidden;
    if (wasHidden) {
      const active = document.activeElement;
      rechargeReturnFocus = (returnEl && returnEl.focus) ? returnEl
        : (active && active !== document.body ? active : null);
    }
    refreshRechargeModal();
    el.hidden = false;
    document.body.classList.add('recharge-open');
    const btn = el.querySelector('.cr-pack.used') || el.querySelector('[data-cr-pack]');
    if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) {} }
    return el;
  }
  function closeRecharge() {
    if (!creditModal) return;
    creditModal.hidden = true;
    document.body.classList.remove('recharge-open');
    const rf = rechargeReturnFocus;
    rechargeReturnFocus = null;
    if (rf && rf.focus && document.contains(rf)) {
      try { rf.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ---------------- 联系人电子音设置弹层 ----------------
     只在桌面底部导航栏「通话」（非联系人手机视角）可用；
     每个联系人各自一份参数，存 yanio.call.prefs.v1 的 voice 字段。 */
  let voiceModal = null;
  let voiceDraft = null;
  let voiceCid = '';
  let voiceTest = null;
  let voiceTestTimer = null;
  let voiceSaveTimer = null;
  let voiceReturnFocus = null;

  function voiceHost() {
    return document.getElementById('phone-screen') || H.overlayRoot || document.body;
  }
  function stopVoiceTest() {
    clearTimeout(voiceTestTimer); voiceTestTimer = null;
    if (voiceTest) {
      try { if (voiceTest.stop) voiceTest.stop(); } catch (e) {}
      voiceTest = null;
    }
    if (voiceModal) {
      const b = voiceModal.querySelector('[data-cv-test]');
      if (b) {
        b.classList.remove('playing');
        b.textContent = '▶ 试听';
        b.setAttribute('aria-label', '试听当前音色');
      }
    }
  }
  function playVoiceTest() {
    if (voiceTest) { stopVoiceTest(); return; }
    if (!voiceDraft) return;
    const v = normVoice(voiceDraft);
    const U = window.Y && window.Y.util;
    if (!U || !U.voiceNote) { H.toast('这个浏览器不支持本地合成'); return; }
    const res = U.voiceNote(1.6, {
      mode: 'elec', pitch: v.pitch, speed: v.speed, mod: v.mod,
      crush: v.crush, vib: v.vib, vol: v.vol
    });
    if (!res || res.silent) {
      try { if (res && res.stop) res.stop(); } catch (e) {}
      H.toast('控制中心音效已关闭或总音量为 0，先打开音效再试听');
      return;
    }
    voiceTest = res;
    const b = voiceModal && voiceModal.querySelector('[data-cv-test]');
    if (b) {
      b.classList.add('playing');
      b.textContent = '■ 停止试听';
      b.setAttribute('aria-label', '停止试听');
    }
    voiceTestTimer = setTimeout(function () {
      if (voiceTest === res) stopVoiceTest();
    }, Math.round((res.secs || 1.6) * 1000) + 140);
  }
  function paintVoiceMeta() {
    if (!voiceModal || !voiceDraft) return;
    const v = voiceDraft;
    const sw = voiceModal.querySelector('[data-cv-toggle]');
    if (sw) sw.setAttribute('aria-checked', v.on ? 'true' : 'false');
    voiceModal.querySelectorAll('[data-cv-preset]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.cvPreset === v.preset);
    });
    VOICE_FIELDS.forEach(function (f) {
      const out = voiceModal.querySelector('[data-cv-val="' + f.key + '"]');
      if (out) out.textContent = f.fmt(v[f.key]);
    });
  }
  function refreshVoiceModal() {
    if (!voiceModal || !voiceDraft) return;
    const who = voiceModal.querySelector('#cv-who');
    if (who) {
      let name = '当前联系人';
      try { name = contactRowInfo(voiceCid).name || name; } catch (e) {}
      who.textContent = name;
    }
    VOICE_FIELDS.forEach(function (f) {
      const inp = voiceModal.querySelector('[data-cv-range="' + f.key + '"]');
      if (inp) inp.value = String(voiceDraft[f.key]);
    });
    paintVoiceMeta();
  }
  function persistVoice(immediate) {
    if (!voiceDraft || !voiceCid) return;
    clearTimeout(voiceSaveTimer);
    voiceSaveTimer = null;
    const write = function () {
      voiceSaveTimer = null;
      if (!voiceDraft || !voiceCid) return;
      try {
        const p = readCallPrefs(voiceCid);
        const nv = normVoice(voiceDraft);
        p.voice = nv;
        writeBucket(CALL_PREFS_KEY, voiceCid, {
          recentExpr: p.recentExpr.slice(0, 8),
          rechargeWho: p.rechargeWho || '',
          rechargePack: Number(p.rechargePack) || 0,
          voice: nv
        });
      } catch (e) {}
    };
    if (immediate) write();
    else voiceSaveTimer = setTimeout(write, 140);
  }
  function paintVoiceHeaderBtn() {
    const b = document.querySelector('[data-cvoice-open]');
    if (!b) return;
    let on = false;
    try { on = !!readCallPrefs().voice.on; } catch (e) {}
    b.classList.toggle('on', on);
    b.setAttribute('aria-label', '联系人音效设置（' + (on ? '已开启' : '已关闭') + '）');
  }
  function applyVoicePreset(key) {
    const p = VOICE_PRESETS[key];
    if (!p || !voiceDraft) return;
    ['pitch', 'speed', 'mod', 'crush', 'vib'].forEach(function (k) { voiceDraft[k] = p[k]; });
    voiceDraft.preset = key;
    stopVoiceTest();
    refreshVoiceModal();
    persistVoice(true);
    playVoiceTest();
  }
  function ensureVoiceModal() {
    if (voiceModal) return voiceModal;
    const el = document.createElement('div');
    el.className = 'call-recharge-layer';
    el.hidden = true;
    el.innerHTML =
      '<div class="call-recharge call-voice" role="dialog" aria-modal="true" aria-labelledby="cv-title">' +
        '<button class="cr-close" type="button" data-cv-close aria-label="关闭">×</button>' +
        '<span class="cr-kicker">联系人音效 · 仅底部导航栏通话</span>' +
        '<h3 class="cr-title" id="cv-title">联系人电子音</h3>' +
        '<p class="cr-sub" id="cv-sub">联系人回话时用本地合成的电子音模拟说话，不联网、不用 MiniMax。设置只对「<b id="cv-who"></b>」生效。</p>' +
        '<div class="cv-switch">' +
          '<span><b>联系人回话时出声</b><small>关闭则和原来一样只显示文字</small></span>' +
          '<button class="cv-toggle" type="button" role="switch" aria-checked="false" aria-label="联系人回话时播放电子音" data-cv-toggle><i></i></button>' +
        '</div>' +
        '<div class="cv-label">音色预设</div>' +
        '<div class="cv-presets" role="group" aria-label="音色预设">' +
          Object.keys(VOICE_PRESETS).map(function (k) {
            return '<button type="button" data-cv-preset="' + k + '">' + esc(VOICE_PRESETS[k].label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="cv-sliders">' +
          VOICE_FIELDS.map(function (f) {
            const lim = VOICE_RANGES[f.key];
            return '<label class="cv-row">' +
              '<span class="cv-row-head"><b>' + f.label + '</b><em data-cv-val="' + f.key + '"></em></span>' +
              '<input type="range" min="' + lim[0] + '" max="' + lim[1] + '" step="' + f.step +
                '" data-cv-range="' + f.key + '" aria-label="' + f.label + '">' +
            '</label>';
          }).join('') +
        '</div>' +
        '<div class="cv-actions">' +
          '<button type="button" class="primary" data-cv-test aria-label="试听当前音色">▶ 试听</button>' +
          '<button type="button" data-cv-reset>恢复默认</button>' +
        '</div>' +
        '<p class="cr-tip">电子音由浏览器 Web Audio 本地合成，不发送网络请求。音量是相对值，仍受控制中心「音效」总开关与总音量控制；只在桌面底部导航栏打开的「通话」里生效。</p>' +
      '</div>';
    voiceHost().appendChild(el);

    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-cv-close]') || e.target === el) { closeVoiceModal(); return; }
      if (e.target.closest('[data-cv-toggle]')) {
        if (!voiceDraft) return;
        voiceDraft.on = !voiceDraft.on;
        paintVoiceMeta();
        persistVoice(true);
        paintVoiceHeaderBtn();
        if (voiceDraft.on) playVoiceTest(); else stopVoiceTest();
        return;
      }
      const preset = e.target.closest('[data-cv-preset]');
      if (preset) { applyVoicePreset(preset.dataset.cvPreset); return; }
      if (e.target.closest('[data-cv-test]')) { playVoiceTest(); return; }
      if (e.target.closest('[data-cv-reset]')) {
        if (!voiceDraft) return;
        const keepOn = voiceDraft.on;
        voiceDraft = Object.assign(voiceDefaults(), { on: keepOn });
        stopVoiceTest();
        refreshVoiceModal();
        persistVoice(true);
        return;
      }
    });
    el.addEventListener('input', function (e) {
      const range = e.target && e.target.closest ? e.target.closest('[data-cv-range]') : null;
      if (!range || !voiceDraft) return;
      const key = range.dataset.cvRange;
      const lim = VOICE_RANGES[key];
      if (!lim) return;
      let n = Number(range.value);
      if (!isFinite(n)) return;
      n = Math.max(lim[0], Math.min(lim[1], n));
      voiceDraft[key] = key === 'speed' ? Math.round(n * 100) / 100 : Math.round(n);
      voiceDraft.preset = voicePresetMatch(voiceDraft);
      stopVoiceTest();
      paintVoiceMeta();
      persistVoice(false);
      paintVoiceHeaderBtn();
    });
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const list = Array.prototype.slice.call(el.querySelectorAll('button, input')).filter(function (n) {
        return !n.disabled && !n.hidden && n.offsetParent !== null;
      });
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    });
    voiceModal = el;
    return el;
  }
  function openVoiceModal(returnEl) {
    if (POV) return null;
    callPrefsCache = null;
    callPrefsCacheCid = '';
    voiceCid = creditCid();
    voiceDraft = normVoice(readCallPrefs(voiceCid).voice);
    try { if (window.Y && Y.util && Y.util.audioWake) Y.util.audioWake(); } catch (e) {}
    const el = ensureVoiceModal();
    if (el.hidden) {
      const active = document.activeElement;
      voiceReturnFocus = (returnEl && returnEl.focus) ? returnEl
        : (active && active !== document.body ? active : null);
    }
    refreshVoiceModal();
    el.hidden = false;
    const close = el.querySelector('[data-cv-close]');
    if (close) { try { close.focus({ preventScroll: true }); } catch (e) {} }
    return el;
  }
  function closeVoiceModal() {
    if (!voiceModal) return;
    persistVoice(true);
    stopVoiceTest();
    voiceModal.hidden = true;
    voiceDraft = null;
    voiceCid = '';
    paintVoiceHeaderBtn();
    const rf = voiceReturnFocus;
    voiceReturnFocus = null;
    if (rf && rf.focus && document.contains(rf)) {
      try { rf.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ---------------- 图标 ---------------- */
  const IC = {
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="6.5" width="12" height="11" rx="2.5"/><path d="M15.5 10.5l5-2.8v8.6l-5-2.8z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>',
    speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
    face: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M8.6 14.2c.9 1.2 2 1.8 3.4 1.8s2.5-.6 3.4-1.8"/><circle cx="9.3" cy="10" r=".95"/><circle cx="14.7" cy="10" r=".95"/></svg>',
    swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.5h12l-3-3M19.5 15.5h-12l3 3"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5h9.5A1.5 1.5 0 0 1 20 7v10a1.5 1.5 0 0 1-1.5 1.5H9L3.5 12z"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5"/></svg>',
    hang: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z" transform="rotate(135 12 12)"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.3 2"/></svg>',
    person: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.3" r="3.7"/><path d="M5.2 19.5c.8-3.5 3.4-5.5 6.8-5.5s6 2 6.8 5.5"/></svg>',
    keypad: '<svg class="ic-fill" viewBox="0 0 24 24" aria-hidden="true"><g><circle cx="8" cy="5.6" r="1.5"/><circle cx="12" cy="5.6" r="1.5"/><circle cx="16" cy="5.6" r="1.5"/><circle cx="8" cy="10.4" r="1.5"/><circle cx="12" cy="10.4" r="1.5"/><circle cx="16" cy="10.4" r="1.5"/><circle cx="8" cy="15.2" r="1.5"/><circle cx="12" cy="15.2" r="1.5"/><circle cx="16" cy="15.2" r="1.5"/><circle cx="12" cy="20" r="1.5"/></g></svg>',
    in: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 7.5l-9 9"/><path d="M7.5 9.6v6.9h6.9"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 16.5l9-9"/><path d="M9.6 7.5h6.9v6.9"/></svg>',
    sms: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/></svg>'
  };

  /* ---------------- 通话面板 ---------------- */
  let lastTab = 'recent';
  let contactView = 'list';
  let selectedContactId = '';
  let addingContact = false;
  let newContactAccounts = { chat: true };
  let dialCache = '';
  /* 「最近通话」编辑态：只让记录可删，不影响回拨 / 看消息 */
  let editing = false;
  let callsState = RK.createState();

  function buildCalls(el) {
    if (H._callsStartTab) {
      lastTab = H._callsStartTab === 'contacts' ? 'contacts' : 'recent';
      contactView = 'list';
      addingContact = false;
      newContactAccounts = { chat: true };
      H._callsStartTab = '';
    }
    /* 每次进入页面重新读话费 / 偏好与通话合并列表，避免拿到别的页面改盘前的旧缓存 */
    creditCache = null;
    callPrefsCache = null;
    creditCacheCid = '';
    callPrefsCacheCid = '';
    if (H.povCallsRefresh) { try { H.povCallsRefresh(); } catch (e) {} }
    /* 改名后要重新取一次，所以用 let */
    let c = contact();
    el.innerHTML =
      '<div class="calls-app">' +
        '<div class="calls-pane" id="calls-pane"></div>' +
        '<nav class="calls-tabbar" id="calls-tabbar" aria-label="通话">' +
          '<button type="button" class="calls-tab" data-ctab="recent">' + IC.clock + '<span>最近通话</span></button>' +
          '<button type="button" class="calls-tab" data-ctab="contacts">' + IC.person + '<span>通讯录</span></button>' +
          '<button type="button" class="calls-tab" data-ctab="dial">' + IC.keypad + '<span>拨号键盘</span></button>' +
        '</nav>' +
      '</div>';

    const pane = $('#calls-pane', el);
    const tabbar = $('#calls-tabbar', el);
    let dial = dialCache;
    let contactAvaWho = null;

    function callFields(x) {
      const xcid = x.contactId ? String(x.contactId) : '';
      let xname = String(x.name || '');
      if (xcid) { try { xname = contactRowInfo(xcid).name || xname; } catch (e) {} }
      const isC = xcid ? (xcid === String(c.id)) : sameName(xname, c.name);
      const typ = x.type === 'in' ? 'in' : x.type === 'miss' ? 'miss' : 'out';
      const txt = chatCallLabel(x) || (typ === 'out' ? '已拨' : typ === 'in' ? '已接' : '未接来电');
      let trans = '';
      if (Array.isArray(x.transcript)) {
        trans = x.transcript.map(function (t) { return t && (t.text || t.content || t.label || '') || ''; }).join(' ');
      }
      return [
        xname, typ, txt, x.mode === 'video' ? '视频 视频通话' : '语音 语音通话',
        dayStamp(x.at), RK.dayLabel ? RK.dayLabel(x.at) : '', durText(x.sec || 0), trans,
        x.id || '', isC ? c.name : ''
      ];
    }
    function recentRowsHtml(all, list, parsed) {
      if (!list.length) {
        return '<div class="calls-empty"><span class="calls-empty-ic">' + IC.phone + '</span>' +
          '<b>没有符合条件的通话</b><span>换个关键词、日期或筛选试试。</span></div>';
      }
      const groups = RK.groups(list, { ts: function (x) { return x.at; }, state: callsState });
      return RK.groupsHtml(groups, {
        state: callsState,
        dayItemsClass: 'calls-group',
        renderItem: function (x) {
          const xcid = x.contactId ? String(x.contactId) : '';
          let xname = String(x.name || '');
          if (xcid) {
            try {
              const C = contactsApi();
              if (C && C.get && C.get(xcid) && C.name) xname = C.name(xcid, 'sms') || xname;
            } catch (e) {}
          }
          const isC = xcid ? (xcid === String(c.id)) : sameName(xname, c.name);
          const typ = x.type === 'in' ? 'in' : x.type === 'miss' ? 'miss' : 'out';
          const txt = chatCallLabel(x) || (typ === 'out' ? '已拨' : typ === 'in' ? '已接' : '未接来电');
          const ico = typ === 'out' ? IC.out : IC.in;
          const hasLog = Array.isArray(x.transcript) && x.transcript.length > 0;
          const hiName = parsed ? RK.highlight(xname, parsed) : esc(xname);
          return '<div class="rcell-wrap">' +
            '<button class="rcell' + (typ === 'miss' ? ' miss' : '') + (isC ? '' : ' ghost') +
                '" type="button" data-call="' + esc(xname) + '" data-cid="' + esc(xcid) + '" data-mode="' + esc(x.mode || 'voice') + '">' +
              '<span class="rcell-main">' +
                '<b>' + hiName + '</b>' +
                '<small><i class="rcell-ico ' + typ + '">' + ico + '</i>' + txt +
                  (x.sec ? ' · ' + durText(x.sec) : '') +
                  (x.mode === 'video' ? ' · 视频' : '') +
                  (x.chatCall ? ' · 聊天通话' : '') +
                  (hasLog ? ' · ' + x.transcript.length + ' 条消息' : '') + '</small>' +
              '</span>' +
              '<span class="rcell-time">' + esc(dayStamp(x.at)) + '</span>' +
            '</button>' +
            (editing
              ? '<button class="rcell-del" type="button" data-cdel="' + esc(x.id || ('at-' + x.at)) + '" aria-label="删除这条通话记录">删除</button>'
              : '<button class="rcell-log" type="button" data-log="' + esc(x.id) + '" aria-label="查看通话消息" title="查看通话消息">' + IC.sms + '</button>') +
          '</div>';
        }
      });
    }
    function recentFiltered(all) {
      return RK.filter(all, {
        state: callsState,
        ts: function (x) { return x.at; },
        fields: callFields
      }).list;
    }
    function drawRecent() {
      const list = callsList().slice().sort(function (a, b) {
        return (b.at || 0) - (a.at || 0);
      });
      if (!list.length) editing = false;
      let voiceOn = false;
      if (!POV) { try { voiceOn = !!readCallPrefs().voice.on; } catch (e) {} }
      let html = '<div class="calls-head"><h1 class="calls-title">最近通话</h1>' +
        '<div class="calls-head-acts">' +
          (POV ? '' :
            '<button class="calls-edit calls-voice-open' + (voiceOn ? ' on' : '') + '" type="button" data-cvoice-open' +
              ' aria-label="联系人音效设置（' + (voiceOn ? '已开启' : '已关闭') + '）">音效</button>') +
          (list.length
            ? '<button class="calls-edit" type="button" data-cedit>' + (editing ? '完成' : '编辑') + '</button>'
            : '') +
        '</div>' +
        '</div>';
      if (!list.length) {
        html += '<div class="calls-empty">' +
            '<span class="calls-empty-ic">' + IC.phone + '</span>' +
            '<b>没有最近通话</b>' +
            '<span>拨给' + esc(c.name) + '之后，记录会留在这里。</span>' +
            '<button class="calls-empty-btn" type="button" data-goto="dial">去拨号</button>' +
          '</div>';
      } else {
        const filtered = recentFiltered(list);
        const parsed = RK.parseQuery(callsState.query);
        html += RK.barHtml({
          id: 'calls-q',
          state: callsState,
          total: list.length,
          shown: filtered.length,
          placeholder: '搜索通话记录'
        });
        html += '<div id="calls-recent-list">' + recentRowsHtml(list, filtered, parsed) + '</div>';
        html += editing
          ? '<div class="calls-edit-foot"><button type="button" data-cclear>清空全部记录</button></div>'
          : '<p class="calls-foot">轻点记录回拨 · 右侧按钮查看这通电话里的消息</p>';
      }
      pane.innerHTML = '<div class="calls-scroll">' + html + '</div>';
      if (list.length && RK.bind) {
        RK.bind(pane, {
          state: callsState,
          onChange: function () {
            if (lastTab !== 'recent') return;
            const all = callsList().slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
            const filtered = recentFiltered(all);
            const box = pane.querySelector('#calls-recent-list');
            if (box) box.innerHTML = recentRowsHtml(all, filtered, RK.parseQuery(callsState.query));
            const cnt = pane.querySelector('.calls-scroll [data-rk-count]');
            if (cnt) cnt.textContent = RK.countText(filtered.length, all.length, RK.stateHasFilter(callsState));
          }
        });
      }
    }

    function drawContacts(keepScroll) {
      const av = myAvatar();
      const C = contactsApi();
      const active = contact();
      const selId = selectedContactId && (!C || C.get(selectedContactId)) ? selectedContactId : active.id;
      const sel = contactRowInfo(selId);
      const pav = sel.avatar || (selId === active.id ? peerAvatar() : '');
      const prev = pane.querySelector('.calls-scroll');
      const keepTop = keepScroll && prev ? prev.scrollTop : 0;
      const restore = function () {
        if (!keepScroll) return;
        const sc = pane.querySelector('.calls-scroll');
        if (sc) sc.scrollTop = keepTop;
      };
      /* 通讯录列表：我的名片 + 联系人；点联系人再进详情 */
      if (contactView !== 'detail') {
        const list = POV ? [{ id: active.id }] : contactList();
        const rows = list.length
          ? list.map(function (x) {
              const info = contactRowInfo(x.id);
              return '<button class="contact-row' + (info.active ? ' on' : '') + '" type="button" data-open-contact="' + esc(info.id) + '">' +
                '<span class="contact-row-ava"' + (info.avatar ? ' style="background-image:url(\'' + esc(info.avatar) + '\')"' : '') + '>' + (info.avatar ? '' : personIcon()) + '</span>' +
                '<span class="contact-row-main">' +
                  '<b class="contact-row-name">' + esc(info.name) + (info.active ? '<em class="contact-cur-tag">当前</em>' : '') + '</b>' +
                  '<small class="contact-row-sub">手机 ' + esc(info.number) + '</small>' +
                '</span>' +
                '<span class="contact-row-chev" aria-hidden="true">›</span>' +
              '</button>';
            }).join('')
          : (C ? '<div class="calls-empty"><b>还没有联系人</b></div>' : '');
        const addHtml = C && !POV
          ? (addingContact
            ? '<div class="contact-add-form">' +
                '<input class="contact-line-input" id="contact-new-name" type="search" maxlength="16" placeholder="联系人昵称" aria-label="新联系人昵称" enterkeyhint="done">' +
                '<div class="contact-add-acc-wrap">' +
                  '<span class="contact-add-acc-k">开通账号</span>' +
                  '<div class="contact-add-accs" role="group" aria-label="选择要开通的账号">' + ADD_ACCOUNTS.map(function (a) {
                    const on = !!newContactAccounts[a.key];
                    return '<button type="button" class="contact-add-acc' + (on ? ' on' : '') + '" data-add-contact-acc="' + esc(a.key) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
                      '<i>' + esc(a.glyph) + '</i><span>' + esc(a.label) + '</span></button>';
                  }).join('') + '</div>' +
                '</div>' +
                '<p class="contact-add-note">只勾选需要的账号即可，未勾选的不会自动创建；创建后也能在联系人详情里随时开关，关闭后记录保留。</p>' +
                '<div class="contact-add-acts"><button class="id-btn" type="button" data-add-contact-save>添加</button><button class="id-btn ghost" type="button" data-add-contact-cancel>取消</button></div>' +
              '</div>'
            : '<button class="contact-add-btn" type="button" data-add-contact>＋ 新增联系人</button>')
          : '';
        pane.innerHTML =
          '<div class="calls-scroll contact-scroll">' +
            '<div class="contact-sec">我的名片</div>' +
            /* 这里直接改通讯录（短信）场景自己的昵称，会收进这一栏的昵称库 */
            '<div class="contact-me">' +
              '<span class="contact-me-ava"' + (av ? ' style="background-image:url(\'' + esc(av) + '\')"' : '') + ' data-contact-ava="me" role="button" tabindex="0" title="点击更换头像" aria-label="更换我的头像">' +
                (av ? '' : personIcon()) + '</span>' +
              '<div class="contact-me-main">' +
                '<span class="contact-me-k">我 · 本机</span>' +
                '<input class="contact-me-input" id="contact-me-name" type="search" maxlength="16" value="' + esc(myName()) + '" placeholder="用户" aria-label="我的昵称" enterkeyhint="done">' +
                '<small class="contact-me-hint">点左侧头像可更换 · 通讯录（短信）这一套里我的名字</small>' +
              '</div>' +
            '</div>' +
            '<div class="contact-sec">话费</div>' +
            '<div class="credit-list">' +
              '<div class="credit-row">' +
                '<span class="credit-row-main"><b>我的话费</b><small>¥0.50 / 分钟 · 按秒扣费</small></span>' +
                '<b class="credit-num" data-credit-val="me">' + yuan(creditOf('me')) + '</b>' +
                '<button class="credit-btn" type="button" data-recharge="me">充值</button>' +
              '</div>' +
              '<div class="credit-row">' +
                '<span class="credit-row-main"><b class="credit-name">' + esc(active.name) + '的话费</b><small>通话时双方同时扣费</small></span>' +
                '<b class="credit-num" data-credit-val="ta">' + yuan(creditOf('ta')) + '</b>' +
                '<button class="credit-btn" type="button" data-recharge="ta">充值</button>' +
              '</div>' +
            '</div>' +
            '<div class="contact-sec">联系人' + (!POV && list.length > 1 ? ' · ' + list.length + ' 位' : '') + '</div>' +
            '<div class="contact-list">' + rows + addHtml + '</div>' +
            '<p class="calls-foot">点联系人查看名片、改通讯录昵称或设为当前；聊天 / 短信 / 私信 / 查手机都会跟着当前联系人切换。</p>' +
          '</div>' +
          '<input type="file" accept="image/*" id="contact-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">';
        restore();
        return;
      }
      pane.innerHTML =
        '<div class="calls-scroll contact-scroll">' +
          '<button class="contact-back" type="button" data-contact-back>‹ 通讯录</button>' +
          '<div class="contact-card">' +
            '<span class="contact-ava"' + (pav ? ' style="background-image:url(\'' + esc(pav) + '\')"' : '') + ' data-contact-ava="peer" role="button" tabindex="0" title="点击更换头像" aria-label="更换联系人头像">' + (pav ? '' : personIcon()) + '</span>' +
            '<h2 class="contact-name">' + esc(sel.name) + '</h2>' +
            '<div class="contact-quick">' +
              '<button class="qbtn sms" type="button" data-qact="sms">' + IC.sms + '<span>短信</span></button>' +
              '<button class="qbtn voice" type="button" data-qact="voice">' + IC.phone + '<span>呼叫</span></button>' +
              '<button class="qbtn video" type="button" data-qact="video">' + IC.video + '<span>视频</span></button>' +
            '</div>' +
          '</div>' +
          '<div class="contact-group">' +
            '<label class="contact-line contact-name-field">' +
              '<span>通讯录昵称<small>抢手机发消息时显示这个名字</small></span>' +
              '<input class="contact-line-input" id="contact-sms-name" type="search" maxlength="16" value="' + esc(sel.name) + '" placeholder="联系人" aria-label="通讯录昵称" enterkeyhint="done">' +
            '</label>' +
            '<div class="contact-line"><span>手机</span><b>' + esc(sel.number) + '</b></div>' +
            '<div class="contact-line"><span>话费</span><span class="contact-credit-end"><b class="credit-num" data-credit-val="ta" data-credit-cid="' + esc(sel.id) + '">' + yuan(creditOf('ta', sel.id)) + '</b><button class="credit-btn" type="button" data-recharge="ta" data-recharge-cid="' + esc(sel.id) + '">充值</button></span></div>' +
          '</div>' +
          (C && !POV
            ? '<div class="contact-acts">' +
                (sel.id !== active.id ? '<button class="id-btn" type="button" data-contact-use="' + esc(sel.id) + '">设为当前联系人</button>' : '<span class="contact-cur-note">当前联系人</span>') +
                (listSafeCount() > 1 ? '<button class="id-btn danger" type="button" data-contact-del="' + esc(sel.id) + '">删除联系人</button>' : '') +
              '</div>'
            : '') +
          '<p class="calls-foot">点头像可以更换通讯录头像；通讯录昵称是固定昵称，聊天 / 短信 / 音乐私信 / 动态私信 / VChat / qchat 都显示这个名字（也是抢手机发送者小标；留空恢复为「联系人」）。各页面账号昵称在联系人详情或对应应用里单独设置，不会覆盖通讯录昵称。</p>' +
          '<p class="calls-foot">通话里不能打字；按住说话或切到模拟发送，' + esc(sel.name) + '会用主字卡回你。</p>' +
          '<input type="file" accept="image/*" id="contact-ava-file" class="x-file-off" tabindex="-1" aria-hidden="true">' +
        '</div>';
      restore();
    }
    function listSafeCount() { return contactList().length; }

    const KEYS = [
      ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
      ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
      ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
      ['*', ''], ['0', '+'], ['#', '']
    ];

    function drawDial() {
      const match = dial && dial === c.digits;
      pane.innerHTML =
        '<div class="dial">' +
          '<div class="dial-top">' +
            '<div class="dial-num' + (dial ? '' : ' empty') + '">' + (dial ? esc(prettyDial(dial)) : '输入号码') + '</div>' +
            '<button class="dial-del" type="button" data-key="del" aria-label="删除一位"' + (dial ? '' : ' disabled') + '>' + IC.back + '</button>' +
          '</div>' +
          '<div class="dial-sub">' +
            (match
              ? '<span>呼叫 · ' + esc(c.name) + '</span>'
              : (dial ? '<span>仅可拨打 ' + esc(c.number) + '</span>' : '') +
                '<button class="dial-fill" type="button" data-fill-contact>填入 ' + esc(c.number) + '</button>') +
          '</div>' +
          '<div class="dial-grid">' + KEYS.map(function (k) {
            return '<button class="dial-key" type="button" data-key="' + k[0] + '">' +
              '<b>' + k[0] + '</b>' + (k[1] ? '<span>' + k[1] + '</span>' : '') + '</button>';
          }).join('') + '</div>' +
          '<div class="dial-bottom">' +
            '<button class="dial-call" type="button" data-dial-call aria-label="呼叫联系人">' + IC.phone + '</button>' +
          '</div>' +
        '</div>';
    }

    function draw() {
      tabbar.querySelectorAll('[data-ctab]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.ctab === lastTab);
      });
      if (lastTab === 'contacts') drawContacts();
      else if (lastTab === 'dial') drawDial();
      else drawRecent();
    }

    /* 删除一条 / 清空：记录就存桌面状态里，删完立刻落盘 */
    function removeCall(id) {
      const list = callsList();
      const key = String(id);
      const i = list.findIndex(function (x) {
        return x && (String(x.id) === key || ('at-' + x.at) === key);
      });
      if (i < 0) return false;
      list.splice(i, 1);
      saveCalls();
      if (!list.length) editing = false;
      drawRecent();
      H.toast('已删除这条通话记录');
      return true;
    }
    function clearCalls() {
      const list = callsList();
      if (!list.length) return;
      H.confirm('清空通话记录', '删除全部 ' + list.length + ' 条通话记录？删除后不能恢复。', '清空').then(function (ok) {
        if (!ok) return;
        list.length = 0;
        editing = false;
        saveCalls();
        drawRecent();
        H.toast('已清空通话记录');
      });
    }

    function tryCall(name, mode, cid) {
      const C = contactsApi();
      if (C && !POV) {
        let hit = null;
        /* 通话记录带了联系人 id 时按 id 回拨：同名联系人或改过昵称不会拨错人 */
        if (cid) {
          const raw = String(cid).replace(/^(?:sms|dm)-/, '');
          if (C.get && C.get(raw)) {
            hit = contactList().filter(function (x) { return x && x.id === raw; })[0]
              || { id: raw, name: C.name ? C.name(raw, 'sms') : name };
          }
        }
        if (!hit) {
          hit = contactList().filter(function (x) {
            const info = contactRowInfo(x.id);
            return sameName(name, info.name) || sameName(name, x.name || '');
          })[0];
        }
        if (hit) {
          if (hit.id !== C.activeId()) {
            C.switchTo(hit.id);
            c = contact();
            try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (e) {}
          }
          startCall(mode);
          return;
        }
      }
      if (!sameName(name, c.name)) {
        H.toast('通讯录里没有这个联系人');
        return;
      }
      startCall(mode);
    }

    tabbar.addEventListener('click', function (e) {
      const b = e.target.closest('[data-ctab]');
      if (!b) return;
      if (b.dataset.ctab === 'contacts') contactView = 'list';
      if (b.dataset.ctab !== 'recent') editing = false;
      lastTab = b.dataset.ctab;
      draw();
    });

    pane.addEventListener('click', function (e) {
      const voiceBtn = e.target.closest('[data-cvoice-open]');
      if (voiceBtn) {
        if (POV) return;
        openVoiceModal(voiceBtn);
        return;
      }
      const rc = e.target.closest('[data-recharge]');
      if (rc) {
        openRecharge(rc.dataset.recharge === 'ta' ? 'ta' : 'me', rc, rc.dataset.rechargeCid || '');
        return;
      }
      if (e.target.closest('[data-cedit]')) {
        editing = !editing;
        drawRecent();
        return;
      }
      const delBtn = e.target.closest('[data-cdel]');
      if (delBtn) {
        removeCall(delBtn.dataset.cdel);
        return;
      }
      if (e.target.closest('[data-cclear]')) {
        clearCalls();
        return;
      }
      const openContact = e.target.closest('[data-open-contact]');
      if (openContact) {
        selectedContactId = openContact.dataset.openContact || '';
        contactView = 'detail';
        drawContacts();
        return;
      }
      if (e.target.closest('[data-add-contact]')) {
        addingContact = true;
        newContactAccounts = { chat: true };
        drawContacts(true);
        const inp = pane.querySelector('#contact-new-name');
        if (inp) { try { inp.focus(); } catch (err) {} }
        return;
      }
      if (e.target.closest('[data-add-contact-cancel]')) {
        addingContact = false;
        newContactAccounts = { chat: true };
        drawContacts(true);
        return;
      }
      const addAcc = e.target.closest('[data-add-contact-acc]');
      if (addAcc) {
        const k = addAcc.getAttribute('data-add-contact-acc') || '';
        if (ADD_ACCOUNT_MAP[k]) {
          newContactAccounts[k] = !newContactAccounts[k];
          addAcc.classList.toggle('on', !!newContactAccounts[k]);
          addAcc.setAttribute('aria-pressed', newContactAccounts[k] ? 'true' : 'false');
        }
        return;
      }
      if (e.target.closest('[data-add-contact-save]')) {
        const inp = pane.querySelector('#contact-new-name');
        const nm = String((inp && inp.value) || '').trim().slice(0, 16);
        const C = contactsApi();
        if (!C) return;
        if (!nm) { H.toast('先写一个联系人昵称'); if (inp) inp.focus(); return; }
        const picked = {};
        ADD_ACCOUNTS.forEach(function (a) { if (newContactAccounts[a.key]) picked[a.key] = true; });
        const created = C.add({ name: nm, accounts: picked });
        if (!created || !created.id) { H.toast('添加失败，请稍后再试'); return; }
        addingContact = false;
        newContactAccounts = { chat: true };
        selectedContactId = created.id;
        contactView = 'detail';
        try {
          if (picked.sms && H.ensureContactThread) H.ensureContactThread(created.id);
          if (picked.moments && window.Home && window.Home.ensureDmThread) window.Home.ensureDmThread(created.id);
        } catch (err) {}
        drawContacts();
        const chosen = ADD_ACCOUNTS.filter(function (a) { return picked[a.key]; }).map(function (a) { return a.label; });
        const msg = '已添加联系人「' + nm + '」。' + String.fromCharCode(10, 10) +
          (chosen.length
            ? '已开通：' + chosen.join(' / ') + '；可在「联系人」详情里随时开关。'
            : '未开通账号；可在「联系人」详情里按需开启。');
        if (H.confirm) {
          H.confirm('联系人账号已创建', msg, '知道了').then(function () {
            H.toast('已添加联系人「' + nm + '」');
          });
        } else {
          H.toast('已添加联系人「' + nm + '」');
        }
        return;
      }
      const useBtn = e.target.closest('[data-contact-use]');
      if (useBtn) {
        const C = contactsApi();
        if (!C) return;
        const id = useBtn.dataset.contactUse;
        if (C.switchTo(id)) {
          c = contact();
          try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (err) {}
          drawContacts();
          H.toast('已切换到「' + c.name + '」');
        }
        return;
      }
      const contactDelBtn = e.target.closest('[data-contact-del]');
      if (contactDelBtn) {
        const C = contactsApi();
        if (!C) return;
        const id = contactDelBtn.dataset.contactDel;
        const info = contactRowInfo(id);
        if (contactList().length <= 1) { H.toast('至少保留一位联系人'); return; }
        H.confirm('删除联系人', '删除联系人「' + info.name + '」？\n\nTA 的聊天记录、手机数据与专属字卡会一起移除，不能恢复。', '删除').then(function (ok) {
          if (!ok) return;
          if (C.remove(id)) {
            selectedContactId = '';
            contactView = 'list';
            c = contact();
            try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (err) {}
            drawContacts();
            H.toast('已删除联系人');
          }
        });
        return;
      }
      const avaBtn = e.target.closest('[data-contact-ava]');
      if (avaBtn) {
        contactAvaWho = avaBtn.dataset.contactAva === 'me' ? 'me' : 'peer';
        const inp = pane.querySelector('#contact-ava-file');
        if (inp) { inp.value = ''; inp.click(); }
        return;
      }
      const contactBack = e.target.closest('[data-contact-back]');
      if (contactBack) {
        contactView = 'list';
        addingContact = false;
        drawContacts();
        return;
      }
      const logBtn = e.target.closest('[data-log]');
      if (logBtn) {
        const rec = callsList().find(function (x) { return x && x.id === logBtn.dataset.log; });
        if (rec) openCallLog(rec, false);
        return;
      }
      const go = e.target.closest('[data-goto]');
      if (go) {
        lastTab = go.dataset.goto;
        draw();
        return;
      }
      const q = e.target.closest('[data-qact]');
      if (q) {
        const act = q.dataset.qact;
        const C = contactsApi();
        const info = contactRowInfo(selectedContactId || c.id);
        if (C && !POV && info.id && info.id !== C.activeId()) {
          C.switchTo(info.id);
          c = contact();
          try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (err) {}
        }
        if (act === 'sms') H.openApp('sms');
        else tryCall(c.name, act, c.id);
        return;
      }
      const call = e.target.closest('[data-call]');
      if (call) {
        tryCall(call.dataset.call, call.dataset.mode || 'voice', call.dataset.cid || '');
        return;
      }
      const key = e.target.closest('[data-key]');
      if (key) {
        const v = key.dataset.key;
        if (v === 'del') dial = dial.slice(0, -1);
        else if (dial.length < MAX_DIAL) {
          dial += v;
          try { if (window.Y && window.Y.util) window.Y.util.dialTone(v); } catch (err) {}
        }
        dialCache = dial;
        drawDial();
        return;
      }
      if (e.target.closest('[data-dial-call]')) {
        if (!dial) { H.toast('先输入号码'); return; }
        const C = contactsApi();
        const hit = C && !POV ? contactList().filter(function (x) { return contactRowInfo(x.id).number === dial; })[0] : null;
        if (hit) {
          if (hit.id !== C.activeId()) {
            C.switchTo(hit.id);
            c = contact();
            try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (err) {}
          }
        } else if (dial !== c.digits) { H.toast('这个号码不在通讯录里，只能拨给联系人。'); return; }
        dial = ''; dialCache = '';
        drawDial();
        startCall('voice');
        return;
      }
      if (e.target.closest('[data-fill-contact]')) {
        dial = c.digits; dialCache = dial;
        drawDial();
      }
    });

    /* 通讯录里直接改我的昵称：写「通讯录（短信）」这一套（会收进这一栏的昵称库） */
    function saveMyName(input) {
      if (!input) return;
      const v = String(input.value || '').trim().slice(0, 16) || '用户';
      const ok = !!(H.identity && H.identity.setName && H.identity.setName('sms', 'me', v));
      if (!ok) {
        H.toast('昵称这次没保存上，请稍后再试');
        drawContacts(true);
        return;
      }
      input.value = v;
      H.toast('我的昵称已设为「' + v + '」');
    }
    /* 联系人的通讯录昵称：写当前选中联系人的通讯录称呼（也是抢手机发送者小标）；留空恢复「联系人」 */
    function saveContactName(input) {
      if (!input) return;
      const v = String(input.value || '').trim().slice(0, 16);
      const C = contactsApi();
      const id = selectedContactId || (C ? C.activeId() : c.id);
      let ok = false;
      if (C) {
        ok = !!C.setName(id, v, 'sms');
      } else if (H.identity && H.identity.setName) {
        ok = !!H.identity.setName('sms', 'peer', v);
      }
      if (!ok) {
        H.toast('昵称这次没保存上，请稍后再试');
        drawContacts(true);
        return;
      }
      c = contact();
      const info = contactRowInfo(id);
      input.value = info.name;
      const nameEl = pane.querySelector('.contact-name');
      if (nameEl) nameEl.textContent = info.name;
      H.toast(v ? '通讯录昵称已改为「' + info.name + '」（抢手机时也显示这个名字）' : '通讯录昵称已恢复为「联系人」');
      drawContacts(true);
    }
    pane.addEventListener('change', function (e) {
      const target = e.target && e.target.closest ? e.target : null;
      if (!target) return;
      if (target.id === 'contact-me-name') { saveMyName(target); return; }
      if (target.id === 'contact-sms-name') { saveContactName(target); return; }
      if (target.id === 'contact-ava-file') {
        const f = target.files && target.files[0];
        target.value = '';
        const who = contactAvaWho;
        contactAvaWho = null;
        if (!f || !who) return;
        const C = contactsApi();
        const id = selectedContactId || (C ? C.activeId() : c.id);
        if (who === 'me' || !C || id === C.activeId()) {
          if (H.identity && H.identity.uploadFile) {
            H.identity.uploadFile('sms', who, f, function () {
              c = contact();
              if (lastTab === 'contacts') drawContacts(true);
            });
          }
          return;
        }
        resizeAvaFile(f, function (data) {
          if (data && C.setAvatar(id, data)) {
            if (lastTab === 'contacts') drawContacts(true);
            H.toast('联系人头像已更新');
          }
        });
        return;
      }
    });
    pane.addEventListener('keydown', function (e) {
      if (!e.target) return;
      if (e.target.id === 'contact-new-name' && e.key === 'Enter') {
        e.preventDefault();
        const btn = pane.querySelector('[data-add-contact-save]');
        if (btn) btn.click();
        return;
      }
      if ((e.target.id === 'contact-me-name' || e.target.id === 'contact-sms-name') && e.key === 'Enter') {
        e.preventDefault();
        e.target.blur();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-contact-ava]')) {
        e.preventDefault();
        e.target.click();
      }
    });

    draw();
  }

  /* ---------------- 通话浮层 ---------------- */
  const layer = $('#call');
  let call = null;
  let callHistoryGuard = false;
  let callEndCut = '';
  let exprPopTimer = null;
  let callTimer = null, speechTimer = null, speakOff = null;
  let recordTimer = null, recordTick = null, startTimer = null;
  let contactVoice = null;

  /* 联系人电子音：say() 回话时调用；只在桌面底部导航栏「通话」里生效 */
  function stopContactVoice() {
    if (!contactVoice) return;
    try { if (contactVoice.stop) contactVoice.stop(); } catch (e) {}
    contactVoice = null;
  }
  function playContactVoice(line) {
    stopContactVoice();
    if (POV) return;
    let v = null;
    try { v = readCallPrefs().voice; } catch (e) { return; }
    if (!v || !v.on) return;
    const U = window.Y && window.Y.util;
    if (!U || !U.voiceNote) return;
    const len = String(line == null ? '' : line).length;
    const speed = Math.max(0.5, Math.min(2, Number(v.speed) || 1));
    const dur = Math.max(0.55, Math.min(4.2, (0.55 + len * 0.05) / speed));
    try {
      contactVoice = U.voiceNote(dur, {
        mode: 'elec', pitch: v.pitch, speed: v.speed, mod: v.mod,
        crush: v.crush, vib: v.vib, vol: v.vol
      });
    } catch (e) { contactVoice = null; }
  }

  /* ---------------- 按住说话：真实录音 ----------------
     和聊天里的语音输入同一套思路：按住时用 MediaRecorder 录麦克风，
     松开存进 IndexedDB（mref），点气泡回放原声；模拟发送仍走模拟声，
     没有麦克风 / 权限被拒绝时按住也自动退回模拟声。 */
  const MAX_TALK_MS = 8000;
  const callMic = { stream: null, denied: false, pending: null };

  function blobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function pickCallAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function ensureCallMic() {
    if (callMic.stream) return Promise.resolve(true);
    if (callMic.pending) return callMic.pending;
    if (callMic.denied) return Promise.resolve(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      callMic.denied = true;
      return Promise.resolve(false);
    }
    const pending = navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (callMic.pending !== pending) {
        try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
        return false;
      }
      callMic.pending = null;
      if (!call || !call.recording) {
        try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
        return false;
      }
      callMic.stream = stream;
      return true;
    }).catch(function () {
      if (callMic.pending === pending) {
        callMic.denied = true;
        callMic.pending = null;
      }
      return false;
    });
    callMic.pending = pending;
    return pending;
  }
  function releaseCallMic() {
    if (callMic.stream) {
      try { callMic.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    }
    callMic.stream = null;
    callMic.pending = null;
  }
  function storeCallAudio(dataUrl) {
    const st = window.Y && window.Y.store;
    if (!st || !st.media || !st.media.put) return Promise.resolve('');
    try {
      if (st.media.ready) return st.media.ready.then(function () {
        const name = 'call-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        /* 强制进 IndexedDB：短录音也绝不能把 base64 写进 localStorage 的通话记录里；
           写不进去就放弃原声，退回模拟声，保证存档不爆配额。 */
        return st.media.put(name, dataUrl, true).then(function (ref) {
          return /^mref:/.test(ref || '') ? ref : '';
        });
      }).catch(function () { return ''; });
    } catch (e) {}
    return Promise.resolve('');
  }
  function callAudioSrc(ref) {
    if (!ref) return Promise.resolve('');
    if (!/^mref:/.test(ref)) return Promise.resolve(ref);
    const st = window.Y && window.Y.store;
    if (!st || !st.media) return Promise.resolve('');
    try {
      const direct = st.media.src(ref);
      if (direct) return Promise.resolve(direct);
      if (st.media.getRaw && st.media.nameFrom) {
        return st.media.getRaw(st.media.nameFrom(ref)).then(function (v) { return v || ''; }, function () { return ''; });
      }
    } catch (e) {}
    return Promise.resolve('');
  }

  function clockText(start) {
    const s = Math.max(0, Math.floor((Date.now() - start) / 1000));
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }
  function secClock(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }

  function cbtn(act, label, inner) {
    return '<button class="cbtn" type="button" data-cact="' + act + '">' +
      '<span class="cbtn-ic">' + inner + '</span><span class="cbtn-lb">' + label + '</span></button>';
  }

  function callHtml(c) {
    const at = exprOf(call.taExpr);
    const me = exprOf(call.myExpr);
    const curTab = call.exprTab || 'all';
    const exprTabs = EXPR_GROUPS.map(function (g) {
      return '<button class="expr-tab' + (g.id === curTab ? ' on' : '') + '" type="button" role="tab" aria-selected="' +
        (g.id === curTab ? 'true' : 'false') + '" data-expr-tab="' + g.id + '">' + g.label + '</button>';
    }).join('');
    return '<div class="call-screen" id="call-screen" data-mode="' + call.mode + '" data-speaking="false" data-msgs="false">' +
      '<div class="call-stage">' +
        '<div class="remote-wrap">' +
          '<div class="remote-ava">' +
            '<i class="speak-ring"></i><i class="speak-ring r2"></i>' +
            '<span class="remote-emoji" id="remote-face">' + at.emoji + '</span>' +
          '</div>' +
          '<div class="call-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
          '<div class="call-info">' +
            '<b class="call-name" id="call-name">' + esc(c.name) + '</b>' +
            '<span class="call-status" id="call-status">正在呼叫…</span>' +
            '<time class="call-time" id="call-time">00:00</time>' +
          '</div>' +
        '</div>' +
        '<div class="call-self" id="call-self" data-cam="on">' +
          '<button class="call-self-x" type="button" data-cact="selfoff" aria-label="关闭我的小窗" title="关闭我的小窗">×</button>' +
          '<span class="self-emoji" id="self-emoji">' + me.emoji + '</span>' +
          '<b>我</b>' +
        '</div>' +
        '<button class="call-self-restore" id="call-self-restore" type="button" data-cact="selfon" hidden aria-label="打开我的小窗" title="打开我的小窗">我</button>' +
      '</div>' +
      '<div class="call-live" id="call-live">' +
        '<div class="call-live-list" id="call-live-list" role="log" aria-live="polite" aria-label="通话消息"></div>' +
        '<button class="call-live-more" id="call-live-more" type="button" hidden>↓ 回到最新</button>' +
      '</div>' +
      '<div class="call-pad">' +
        '<div class="call-mini-row">' +
          cbtn('mute', '静音', IC.mic) +
          cbtn('media', call.mode === 'video' ? '摄像头' : '免提', call.mode === 'video' ? IC.video : IC.speaker) +
          cbtn('expr', '表情', IC.face) +
          cbtn('switch', call.mode === 'video' ? '语音' : '视频', IC.swap) +
        '</div>' +
        '<div class="call-talk-col">' +
          '<div class="talk-mode" role="group" aria-label="说话方式">' +
            '<button type="button" data-talkmode="hold">按住说话</button>' +
            '<button type="button" data-talkmode="tap">模拟发送</button>' +
          '</div>' +
          '<button class="talk-btn" id="call-talk" type="button">按住说话</button>' +
        '</div>' +
        '<div class="call-hang-row"><button class="hang" type="button" data-cact="hang" aria-label="挂断">' + IC.hang + '</button></div>' +
      '</div>' +
      '<div class="call-expr" id="call-expr" hidden>' +
        '<h4>换成我的表情 · ' + EXPR.length + ' 个</h4>' +
        '<div class="expr-tabs" role="tablist" aria-label="表情分组">' + exprTabs + '</div>' +
        '<div class="expr-grid" id="call-expr-grid">' + exprGridHtml(curTab, call.myExpr) + '</div>' +
      '</div>' +
    '</div>';
  }

  function setBtn(act, on, label) {
    const b = layer.querySelector('#call-screen [data-cact="' + act + '"]');
    if (!b) return;
    b.classList.toggle('on', !!on);
    const lb = b.querySelector('.cbtn-lb');
    if (lb) lb.textContent = label;
  }

  function sync() {
    if (!call) return;
    const scr = $('#call-screen');
    if (!scr) return;
    scr.dataset.mode = call.mode;

    const st = $('#call-status');
    if (st) st.textContent = statusText();
    const tm = $('#call-time');
    if (tm) tm.textContent = call.connected ? clockText(call.start) : '00:00';

    const te = exprOf(call.taExpr);
    const face = $('#remote-face');
    if (face) face.textContent = te.emoji;

    const se = $('#self-emoji');
    if (se) se.textContent = exprOf(call.myExpr).emoji;
    const self = $('#call-self');
    if (self) { self.dataset.cam = call.cam ? 'on' : 'off'; self.hidden = !!call.selfOff; }
    const selfRestore = $('#call-self-restore');
    if (selfRestore) selfRestore.hidden = !call.selfOff;

    setBtn('mute', call.muted, call.muted ? '已静音' : '静音');
    if (call.mode === 'video') {
      setBtn('media', !call.cam, call.cam ? '摄像头' : '已关闭');
    } else {
      setBtn('media', call.speaker, call.speaker ? '免提开' : '免提');
    }
    const mediaIc = layer.querySelector('#call-screen [data-cact="media"] .cbtn-ic');
    if (mediaIc) mediaIc.innerHTML = call.mode === 'video' ? IC.video : IC.speaker;

    const sw = layer.querySelector('#call-screen [data-cact="switch"] .cbtn-lb');
    if (sw) sw.textContent = call.mode === 'video' ? '语音' : '视频';

    layer.querySelectorAll('#call-screen [data-talkmode]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.talkmode === (call.talkMode || 'hold'));
    });

    const talk = $('#call-talk');
    if (talk) {
      if (call.recording) {
        talk.textContent = (call.talkMode === 'tap' ? '点击 发送 ' : '松开 发送 ') + '0:' + pad(Math.floor((Date.now() - call.recAt) / 1000));
      } else {
        talk.textContent = call.talkMode === 'tap' ? '点击说话' : '按住说话';
      }
    }
    paintCredit();
  }

  function billRemaining() {
    if (!call || !call.bill) return { elapsedMs: 0, cost: 0, me: 0, ta: 0 };
    const elapsedMs = Math.max(0, Date.now() - call.bill.startAt);
    const cost = elapsedMs * CREDIT_RATE / 60000;
    return {
      elapsedMs: elapsedMs,
      cost: cost,
      me: Math.max(0, call.bill.start.me - cost),
      ta: Math.max(0, call.bill.start.ta - cost)
    };
  }
  function commitBill() {
    if (!call || !call.bill) return;
    const rem = billRemaining();
    const cid = call.cid || creditCid();
    const c = readCredit(cid);
    c.me = Math.max(0, Math.round(rem.me));
    c.ta = Math.max(0, Math.round(rem.ta));
    saveCredit(cid);
  }
  function statusText() {
    if (!call) return '';
    if (!call.connected) return '正在呼叫…';
    if (call.bill) {
      const rem = billRemaining();
      const low = Math.min(rem.me, rem.ta);
      if (low <= 100) {
        const secs = Math.max(1, Math.ceil(low * 60 / CREDIT_RATE - 0.001));
        return '余额不足，约 ' + secs + ' 秒后自动中断';
      }
    }
    return '通话中';
  }

  function startCall(mode, cidArg) {
    if (call) return false;
    if (chatCallBusy()) {
      H.toast('通话中，请先点击挂断');
      return false;
    }
    const cid = cidArg ? String(cidArg) : creditCid();
    const cred = readCredit(cid);
    if (cred.me <= 0) {
      H.toast('我的话费不足，请先模拟充值');
      openRecharge('me', null, cid);
      return false;
    }
    if (cred.ta <= 0) {
      H.toast(whoLabel('ta', cid) + '的话费不足，请先模拟充值');
      openRecharge('ta', null, cid);
      return false;
    }
    stopVoice();
    stopContactVoice();
    stopVoiceTest();
    try { if (window.Y && window.Y.util && window.Y.util.audioWake) window.Y.util.audioWake(); } catch (e) {}
    releaseCallMic();
    callMic.denied = false;   // 新一通电话重新给麦克风一次机会（用户可能刚在系统里放行）
    const c = cidArg ? contactForCall(cid) : contact();
    call = {
      mode: mode === 'video' ? 'video' : 'voice',
      cid: cid,
      c: c,
      connected: false,
      start: 0,
      bill: null,
      billSec: 0,
      warned30: false,
      warned10: false,
      muted: false,
      speaker: false,
      cam: true,
      selfOff: false,
      myExpr: 'calm',
      taExpr: randomExpr().id,
      exprTab: 'all',
      recording: false,
      recAt: 0,
      rec: null,
      talkMode: 'hold',
      transcript: [],
      pool: callPool(cid),
      bag: [],
      line: ''
    };
    callEndCut = '';
    layer.innerHTML = callHtml(c);
    layer.hidden = false;
    document.body.classList.add('in-call');
    postCallState(true);
    armCallHistory();
    sync();
    if (window.YanioSystem && window.YanioSystem.ringStart) {
      try { window.YanioSystem.ringStart(call.mode === 'video'); } catch (e) {}
    }
    startTimer = setTimeout(connect, 1500);
    return true;
  }

  function connect() {
    if (!call || call.connected) return;
    call.connected = true;
    call.start = Date.now();
    const ccid = call.cid || creditCid();
    call.bill = { startAt: call.start, start: { me: creditOf('me', ccid), ta: creditOf('ta', ccid) } };
    call.billSec = 0;
    if (window.YanioSystem && window.YanioSystem.ringStop) {
      try { window.YanioSystem.ringStop(); } catch (e) {}
    }
    sync();
    clearInterval(callTimer);
    callTimer = setInterval(function () {
      if (!call || !call.connected) return;
      const tm = $('#call-time');
      if (tm) tm.textContent = clockText(call.start);
      if (call.bill) {
        const rem = billRemaining();
        const bs = Math.floor(rem.elapsedMs / 1000);
        if (bs !== call.billSec) { call.billSec = bs; commitBill(); }
        paintCredit();
        const st = $('#call-status');
        if (st) st.textContent = statusText();
        if (rem.me <= 0.01 || rem.ta <= 0.01) {
          const brokeMe = rem.me <= 0.01;
          const brokeTa = rem.ta <= 0.01;
          endCall(brokeMe && brokeTa ? 'both' : brokeMe ? 'me' : 'ta');
          return;
        }
        const leftSecs = Math.max(0, Math.ceil(Math.min(rem.me, rem.ta) * 60 / CREDIT_RATE));
        if (leftSecs <= 30 && !call.warned30) {
          call.warned30 = true;
          H.toast('话费不足，约 30 秒后自动中断');
        }
        if (leftSecs <= 10 && !call.warned10) {
          call.warned10 = true;
          H.toast('话费不足，约 10 秒后自动中断');
        }
      }
    }, 500);
    scheduleAuto(1200);
  }

  function scheduleAuto(delay) {
    clearTimeout(speechTimer);
    speechTimer = setTimeout(autoSpeak, delay == null ? 9000 : delay);
  }

  function autoSpeak() {
    if (!call || !call.connected) return;
    say();
    scheduleAuto(9000 + Math.random() * 7000);
  }

  function nextLine() {
    if (!call) return '';
    if (!call.bag.length) {
      call.bag = call.pool.slice();
      for (let i = call.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = call.bag[i]; call.bag[i] = call.bag[j]; call.bag[j] = t;
      }
      if (call.bag.length > 1 && call.bag[call.bag.length - 1] === call.line) {
        call.bag.unshift(call.bag.pop());
      }
    }
    call.line = call.bag.pop() || call.pool[0] || '嗯。';
    return call.line;
  }

  /* ---------------- 通话中的消息：可上下滑动回看 ---------------- */
  function liveBox() { return $('#call-live-list'); }

  function liveAtBottom(box) {
    return box.scrollHeight - box.scrollTop - box.clientHeight < 26;
  }

  function syncLiveMore() {
    const btn = $('#call-live-more');
    const box = liveBox();
    if (!btn || !box) return;
    btn.hidden = !(box.children.length > 1 && !liveAtBottom(box));
  }

  function liveToBottom() {
    const box = liveBox();
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    syncLiveMore();
  }

  function pushLive(from, data) {
    const box = liveBox();
    if (!box) return;
    const stick = liveAtBottom(box);
    const side = from === 'me' ? 'me' : 'ta';
    const isVoice = !!(data && (data.dur != null || data.audio));
    const row = document.createElement('div');
    row.className = 'cl-row ' + side;
    const b = document.createElement(isVoice ? 'button' : 'div');
    if (isVoice) {
      const secs = Math.max(1, Math.round(Number(data && data.dur) || 1));
      b.type = 'button';
      b.className = 'cl-bubble voice';
      b.dataset.voice = String(secs);
      if (data && data.audio) b.dataset.audio = data.audio;
      b.setAttribute('aria-label', '播放语音 0:' + pad(secs));
      b.innerHTML = '<span class="cl-vico">▶</span><b>语音</b><em>0:' + pad(secs) + '</em>';
    } else {
      b.className = 'cl-bubble';
      b.textContent = (data && data.text) || '';
    }
    row.appendChild(b);
    box.appendChild(row);
    while (box.children.length > 80) box.removeChild(box.firstChild);
    const scr = $('#call-screen');
    if (scr) scr.dataset.msgs = box.children.length ? 'true' : 'false';
    /* 看历史时不硬拽回底部，只提示有新消息 */
    if (stick) box.scrollTop = box.scrollHeight;
    syncLiveMore();
  }

  function say(line) {
    if (!call || !call.connected) return;
    line = line || nextLine();
    call.taExpr = exprForLine(line);
    call.transcript.push({ from: 'ta', text: line, at: Date.now() });
    if (call.transcript.length > 80) call.transcript.shift();
    sync();
    pushLive('ta', { text: line });

    const scr = $('#call-screen');
    if (scr) scr.dataset.speaking = 'true';

    clearTimeout(speakOff);
    const ms = Math.min(4200, 1400 + String(line).length * 70);
    playContactVoice(line);
    speakOff = setTimeout(function () {
      const s = $('#call-screen');
      if (s) s.dataset.speaking = 'false';
      stopContactVoice();
    }, ms);
  }

  function startTalk(e) {
    if (!call || !call.connected) return;
    if (call.muted) { H.toast('已静音，先取消静音'); return; }
    if (call.recording) return;
    if (e && e.cancelable) e.preventDefault();
    call.recording = true;
    call.recAt = Date.now();
    const recState = { at: call.recAt, chunks: [], recorder: null, real: false };
    call.rec = recState;
    const talk = $('#call-talk');
    if (talk) talk.classList.add('rec');
    sync();
    clearTimeout(recordTimer);
    recordTimer = setTimeout(stopTalk, MAX_TALK_MS);
    clearInterval(recordTick);
    recordTick = setInterval(function () {
      if (!call || !call.recording) return;
      const sec = Math.floor((Date.now() - call.recAt) / 1000);
      const st = $('#call-status');
      if (st) st.textContent = (recState.real ? '正在录音… 0:' : '正在说话… 0:') + pad(Math.min(59, sec));
      const t = $('#call-talk');
      if (t) t.textContent = (call.talkMode === 'tap' ? '点击 发送 ' : '松开 发送 ') + '0:' + pad(Math.min(59, sec));
    }, 250);

    /* 模拟发送保持模拟声；只有按住说话去开真实录音 */
    if (call.talkMode === 'tap') return;
    ensureCallMic().then(function (ok) {
      if (!call || call.rec !== recState || !call.recording) return;
      if (!ok || !callMic.stream || typeof window.MediaRecorder === 'undefined') return;
      try {
        const mime = pickCallAudioMime();
        const rec = mime
          ? new window.MediaRecorder(callMic.stream, { mimeType: mime })
          : new window.MediaRecorder(callMic.stream);
        rec.ondataavailable = function (ev) {
          if (ev.data && ev.data.size) recState.chunks.push(ev.data);
        };
        rec.start();
        recState.recorder = rec;
        recState.real = true;
      } catch (err) {
        recState.recorder = null;
        recState.real = false;
      }
    });
  }

  function stopTalk() {
    if (!call || !call.recording) return;
    const curCall = call;
    const recState = curCall.rec;
    const dur = (Date.now() - curCall.recAt) / 1000;
    curCall.recording = false;
    curCall.rec = null;
    clearTimeout(recordTimer);
    clearInterval(recordTick);
    recordTick = null;
    const talk = $('#call-talk');
    if (talk) talk.classList.remove('rec');
    sync();
    const rec = recState && recState.recorder && recState.recorder.state !== 'inactive'
      ? recState.recorder : null;
    if (dur < 0.3) {
      if (rec) { try { rec.onstop = null; rec.stop(); } catch (e) {} }
      releaseCallMic();
      H.toast(curCall.talkMode === 'tap' ? '点一下开始说话，再点发送' : '按住说话');
      return;
    }
    const sec = Math.max(1, Math.round(dur));
    function deliver(audioRef) {
      if (call !== curCall || !curCall.connected) return;
      /* 只把 mref 写进通话记录；旧记录 / 兜底 dataURL 不进 localStorage 状态 */
      if (audioRef && !/^mref:/.test(audioRef)) audioRef = '';
      const item = { from: 'me', dur: sec, at: Date.now() };
      if (audioRef) item.audio = audioRef;
      curCall.transcript.push(item);
      if (curCall.transcript.length > 80) curCall.transcript.shift();
      pushLive('me', { dur: sec, audio: audioRef });
      setTimeout(function () {
        if (call !== curCall || !curCall.connected) return;
        say();
        scheduleAuto(7000 + Math.random() * 5000);
      }, 600 + Math.random() * 900);
    }
    if (!rec) { releaseCallMic(); deliver(''); return; }
    const stopped = new Promise(function (resolve) {
      rec.onstop = function () {
        const blob = recState.chunks.length
          ? new Blob(recState.chunks, { type: rec.mimeType || recState.chunks[0].type || 'audio/webm' })
          : null;
        resolve(blob);
      };
      try { rec.stop(); } catch (e) { resolve(null); }
    });
    stopped.then(function (blob) {
      releaseCallMic();
      if (!blob) { deliver(''); return; }
      blobToDataURL(blob).then(function (dataUrl) {
        if (!dataUrl) { deliver(''); return; }
        storeCallAudio(dataUrl).then(deliver, function () { deliver(''); });
      });
    });
  }

  function abortTalk() {
    if (!call || !call.recording) return;
    const recState = call.rec;
    call.recording = false;
    call.rec = null;
    clearTimeout(recordTimer);
    clearInterval(recordTick);
    recordTick = null;
    if (recState && recState.recorder && recState.recorder.state !== 'inactive') {
      try { recState.recorder.onstop = null; recState.recorder.stop(); } catch (e) {}
    }
    releaseCallMic();
    const talk = $('#call-talk');
    if (talk) talk.classList.remove('rec');
  }

  function updateExprPick() {
    if (!call) return;
    layer.querySelectorAll('#call-expr [data-expr]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.expr === call.myExpr);
    });
  }
  function pulseRemote() {
    const face = $('#remote-face');
    if (!face) return;
    face.classList.remove('pop');
    void face.offsetWidth;
    face.classList.add('pop');
    clearTimeout(exprPopTimer);
    exprPopTimer = setTimeout(function () {
      const f = $('#remote-face');
      if (f) f.classList.remove('pop');
    }, 620);
  }
  /* 我选表情之后 TA 的反馈：大概率跟着换同款，偶尔换成随机表情并回一句话 */
  function reactToMyExpr(id) {
    if (!call) return;
    const cur = call;
    setTimeout(function () {
      if (call !== cur || !cur.connected) return;
      const mirror = Math.random() < 0.65;
      cur.taExpr = mirror ? id : randomExpr().id;
      sync();
      pulseRemote();
      if (Math.random() < 0.3) {
        setTimeout(function () {
          if (call === cur && cur.connected) say();
        }, 900 + Math.random() * 700);
      }
    }, 420 + Math.random() * 520);
  }

  /* ---------------- 语音气泡回放 ----------------
     真实录下来的按住说话带 audio（mref / dataURL），点一下播放原声（开启联系人电子音后
     经同一套电子滤镜变声，保留说话内容）；模拟发送和旧记录没有音频，继续用同样长度的
     合成声回放，开启后同样换成电子音（内容仍是模拟音节，不走 TTS / MiniMax）。 */
  let voicePlay = null;
  function voiceElecCfg(cidArg) {
    if (POV) return null;
    try {
      const v = readCallPrefs(cidArg || undefined).voice;
      return v && v.on ? v : null;
    } catch (e) { return null; }
  }
  function stopVoice() {
    if (!voicePlay) return;
    clearInterval(voicePlay.timer);
    if (voicePlay.real) {
      try { voicePlay.real.onended = null; voicePlay.real.onerror = null; voicePlay.real.pause(); } catch (e) {}
    }
    try { if (voicePlay.audio && voicePlay.audio.stop) voicePlay.audio.stop(); } catch (e) {}
    try { if (voicePlay.fx && voicePlay.fx.stop) voicePlay.fx.stop(); } catch (e) {}
    const el = voicePlay.el;
    if (el) {
      el.classList.remove('is-playing');
      el.style.removeProperty('--p');
      const ic = el.querySelector('.cl-vico');
      if (ic) ic.textContent = '▶';
    }
    voicePlay = null;
  }
  function playVoice(el, cidArg) {
    if (!el) return;
    const playCid = cidArg || el.dataset.voiceCid || '';
    const secs = Math.max(0.6, Number(el.dataset.voice) || 1);
    if (voicePlay && voicePlay.el === el) { stopVoice(); return; }
    stopVoice();
    try { if (window.Y && window.Y.util && window.Y.util.audioWake) window.Y.util.audioWake(); } catch (e) {}
    const ic = el.querySelector('.cl-vico');
    if (ic) ic.textContent = '❚❚';
    el.classList.add('is-playing');
    el.style.setProperty('--p', '0');
    const started = Date.now();
    const play = { el: el, timer: null, audio: null, real: null, fx: null };
    voicePlay = play;
    play.timer = setInterval(function () {
      if (voicePlay !== play) return;
      let p;
      if (play.real && isFinite(play.real.duration) && play.real.duration > 0) {
        p = Math.min(1, (play.real.currentTime || 0) / play.real.duration);
      } else {
        p = Math.min(1, (Date.now() - started) / (secs * 1000));
      }
      el.style.setProperty('--p', String(p));
      if (p >= 1 && (!play.real || play.real.ended || play.real.paused)) stopVoice();
    }, 80);
    function useSynth() {
      if (voicePlay !== play || play.audio) return;
      const U = window.Y && window.Y.util;
      if (!U || !U.voiceNote) { play.audio = null; return; }
      const ev = voiceElecCfg(playCid);
      play.audio = ev
        ? U.voiceNote(secs, { mode: 'elec', pitch: ev.pitch, speed: ev.speed, mod: ev.mod, crush: ev.crush, vib: ev.vib, vol: ev.vol })
        : U.voiceNote(secs);
    }
    function dropReal() {
      if (play.fx) { try { play.fx.stop(); } catch (e) {} play.fx = null; }
      play.real = null;
      useSynth();
    }
    const ref = el.dataset.audio || '';
    if (!ref) { useSynth(); return; }
    callAudioSrc(ref).then(function (src) {
      if (voicePlay !== play) return;
      if (!src) { useSynth(); return; }
      try {
        const audio = new Audio(src);
        play.real = audio;
        audio.onended = function () { if (voicePlay === play) stopVoice(); };
        audio.onerror = function () {
          if (voicePlay !== play) return;
          try { audio.onended = null; audio.onerror = null; audio.pause(); } catch (e) {}
          dropReal();
        };
        const ev = voiceElecCfg(playCid);
        if (ev && window.Y && window.Y.util && window.Y.util.elecAudio) {
          try {
            const fx = window.Y.util.elecAudio(audio, {
              pitch: ev.pitch, speed: ev.speed, mod: ev.mod,
              crush: ev.crush, vib: ev.vib, vol: ev.vol
            });
            if (fx) play.fx = fx;
          } catch (e) { play.fx = null; }
        }
        const pr = audio.play();
        if (pr && pr.catch) pr.catch(function () {
          if (voicePlay !== play) return;
          try { audio.onended = null; audio.onerror = null; audio.pause(); } catch (e) {}
          dropReal();
        });
      } catch (e) {
        dropReal();
      }
    });
  }

  /* ---------------- 通话记录详情：打完电话能回看刚刚说了什么 ---------------- */
  function openCallLog(rec, fresh) {
    if (!rec || call) return;
    stopVoice();
    const modeText = rec.mode === 'video' ? '视频通话' : '语音通话';
    const typ = chatCallLabel(rec) || (rec.type === 'in' ? '已接' : rec.type === 'miss' ? '未接来电' : '已拨');
    const costCents = Math.max(0, Number(rec.cost) || 0);
    const freshCut = fresh ? callEndCut : '';
    if (fresh) callEndCut = '';
    const list = Array.isArray(rec.transcript) ? rec.transcript : [];
    let rows = '';
    if (!list.length) {
      rows = '<p class="cl-empty">这次通话没有留下语音消息。</p>';
    } else {
      list.forEach(function (x) {
        const time = hms(x.at);
        const side = x.from === 'me' ? 'me' : 'ta';
        const isVoice = x.dur != null || !!x.audio;
        if (isVoice) {
          const secs = Math.max(1, Math.round(Number(x.dur) || 1));
          rows += '<div class="cl-row ' + side + '">' +
              '<button type="button" class="cl-bubble voice" data-voice="' + secs + '"' +
                (logCid ? ' data-voice-cid="' + esc(logCid) + '"' : '') +
                (x.audio ? ' data-audio="' + esc(x.audio) + '"' : '') +
                ' aria-label="播放语音 0:' + pad(secs) + '">' +
                '<span class="cl-vico">▶</span><b>语音</b><em>0:' + pad(secs) + '</em></button>' +
              '<time>' + esc(time) + '</time>' +
            '</div>';
        } else {
          rows += '<div class="cl-row ' + side + '">' +
              '<div class="cl-bubble">' + esc(x.text || '') + '</div>' +
              '<time>' + esc(time) + '</time>' +
            '</div>';
        }
      });
    }
    const logCid = rec.contactId ? String(rec.contactId) : '';
    let cname = rec.name || contact().name;
    if (logCid) {
      try {
        const C = contactsApi();
        if (C && C.get && C.get(logCid) && C.name) cname = C.name(logCid, 'sms') || cname;
      } catch (e) {}
    }
    const summary = fresh
      ? '<div class="cl-summary">' +
          (freshCut ? '<p class="cl-cut-note">' + esc(freshCut) + '</p>' : '') +
          '<div class="cl-sum-grid">' +
            '<div class="cl-sum-cell"><span>通话时长</span><b>' + esc(secClock(rec.sec || 0)) + '</b></div>' +
            '<div class="cl-sum-cell"><span>本次扣费</span><b>' + esc(yuan(costCents)) + '</b></div>' +
          '</div>' +
          '<div class="cl-sum-actions">' +
            '<button type="button" class="cl-sum-btn primary" data-log-recharge="me" data-log-cid="' + esc(logCid) + '">充值我的话费</button>' +
            '<button type="button" class="cl-sum-btn" data-log-recharge="ta" data-log-cid="' + esc(logCid) + '">为' + esc(cname) + '充值</button>' +
          '</div>' +
        '</div>'
      : '';
    layer.innerHTML =
      '<div class="call-log">' +
        '<div class="call-log-head">' +
          '<button type="button" class="cl-close" data-log-close aria-label="关闭通话记录">×</button>' +
          '<b>' + (fresh ? '通话结束' : '通话记录') + '</b>' +
          '<span>' + esc(modeText) + ' · ' + esc(durText(rec.sec || 0)) +
            (rec.chatCall ? ' · 聊天通话' : '') +
            (costCents ? ' · 话费 ' + esc(yuan(costCents)) : '') + '</span>' +
        '</div>' +
        '<div class="call-log-card">' +
          '<div class="cl-person">' +
            '<span class="cl-ava">' + personIcon() + '</span>' +
            '<div class="cl-who"><b>' + esc(cname) + '</b>' +
              '<span>' + esc(typ) + ' · ' + esc(whenText(rec.at)) + '</span></div>' +
            '<button type="button" class="cl-redial" data-log-call="' + esc(cname) + '" data-log-cid="' + esc(logCid) + '" data-mode="' + esc(rec.mode || 'voice') + '">' + IC.phone + '回拨</button>' +
          '</div>' +
          summary +
          '<div class="cl-list">' + rows + '</div>' +
        '</div>' +
      '</div>';
    layer.hidden = false;
    document.body.classList.add('in-call');
    paintCredit();
    const close = layer.querySelector('[data-log-close]');
    if (close) close.focus();
  }

  function closeCallLog() {
    if (call) return;
    stopVoice();
    layer.innerHTML = '';
    layer.hidden = true;
    document.body.classList.remove('in-call');
  }

  function endCall(cutReason) {
    if (!call) return;
    const connected = !!call.connected;
    let costCents = 0;
    if (call.bill) {
      costCents = Math.max(0, Math.round(billRemaining().cost));
      commitBill();
    }
    const sec = call.start ? Math.max(0, Math.floor((Date.now() - call.start) / 1000)) : 0;
    const callContact = call.c || {};
    const name = call.c.name;
    const mode = call.mode;
    const transcript = call.transcript.slice();
    const at = Date.now();
    const cutText = cutReason
      ? (cutReason === 'both' ? '双方话费都用完了，通话已中断' : (cutReason === 'ta' ? whoLabel('ta', callContact.id) : '我') + '的话费不足，通话已中断')
      : '';
    clearInterval(callTimer); callTimer = null;
    clearTimeout(speechTimer); speechTimer = null;
    clearTimeout(speakOff); speakOff = null;
    clearTimeout(recordTimer); recordTimer = null;
    clearInterval(recordTick); recordTick = null;
    clearTimeout(startTimer); startTimer = null;
    abortTalk();
    releaseCallMic();
    stopVoice();
    stopContactVoice();
    if (window.YanioSystem && window.YanioSystem.ringStop) {
      try { window.YanioSystem.ringStop(); } catch (e) {}
    }
    call = null;
    postCallState(false);
    releaseCallHistory();
    callEndCut = cutText;
    layer.innerHTML = '';
    layer.hidden = true;
    document.body.classList.remove('in-call');
    lastTab = 'recent';
    /* 还没接通就挂掉的（点错号码、取消呼叫）不算一通电话，
       不往最近通话里留「已拨 0:00」这种假记录 */
    const rec = { id: uid('k'), name: name, contactId: callContact.id || '', contactName: name, type: 'out', at: at, sec: sec, mode: mode, transcript: transcript };
    if (connected || transcript.length) {
      rec.cost = costCents;
      callsList().unshift(rec);
      saveCalls();
      /* 联系人手机（POV）打给用户：同时写进用户自己的通话记录，用户手机里显示为呼入。
         两边共用同一个 id，联系人手机并表时不会重复。 */
      if (POV && typeof H.povAddHomeCall === 'function') {
        try {
          const swapped = transcript.map(function (x) {
            const y = Object.assign({}, x);
            if (y.from === 'me') y.from = 'ta';
            else if (y.from === 'ta') y.from = 'me';
            return y;
          });
          const cname = myName() || '联系人';
          H.povAddHomeCall({
            id: rec.id, name: cname, contactId: rec.contactId || '', contactName: cname,
            type: 'in', at: rec.at, sec: rec.sec, mode: rec.mode, cost: rec.cost,
            transcript: swapped, viaPhoneCall: 1
          });
        } catch (e) {}
      }
      H.toast(cutText || (sec ? '通话结束 · ' + durText(sec) : '通话结束'));
    } else {
      callEndCut = '';
      H.toast(cutText || '已取消通话');
      if (H.current === 'calls' && H.panelBody) buildCalls(H.panelBody);
      return;
    }
    if (H.current === 'calls' && H.panelBody) buildCalls(H.panelBody);
    /* 刚打完的这一通：先摊开结束摘要（时长 / 扣费 / 余额 / 充值）和通话消息 */
    if (connected) {
      setTimeout(function () {
        if (!call && layer.hidden) openCallLog(rec, true);
      }, 320);
    }
  }

  layer.addEventListener('click', function (e) {
    const vb = e.target.closest('[data-voice]');
    if (vb) {
      playVoice(vb, vb.dataset.voiceCid || '');
      return;
    }
    if (e.target.closest('#call-live-more')) {
      liveToBottom();
      return;
    }
    if (e.target.closest('[data-log-close]')) {
      closeCallLog();
      return;
    }
    const lr = e.target.closest('[data-log-recharge]');
    if (lr) {
      const lcid = lr.dataset.logCid ? String(lr.dataset.logCid) : '';
      openRecharge(lr.dataset.logRecharge === 'ta' ? 'ta' : 'me', lr, lcid);
      return;
    }
    const redial = e.target.closest('[data-log-call]');
    if (redial) {
      const mode = redial.dataset.mode || 'voice';
      const rcid = redial.dataset.logCid ? String(redial.dataset.logCid) : '';
      closeCallLog();
      if (rcid && !POV) startCall(mode, rcid);
      else startCall(mode);
      return;
    }
    const tm = e.target.closest('[data-talkmode]');
    if (tm && call) {
      if (call.recording) stopTalk();
      call.talkMode = tm.dataset.talkmode === 'tap' ? 'tap' : 'hold';
      if (call.talkMode === 'tap') releaseCallMic();
      sync();
      return;
    }
    if (e.target.closest('#call-talk') && call && call.talkMode === 'tap') {
      if (call.recording) stopTalk();
      else startTalk();
      return;
    }

    const et = e.target.closest('[data-expr-tab]');
    if (et && call) {
      call.exprTab = et.dataset.exprTab || 'all';
      layer.querySelectorAll('#call-expr [data-expr-tab]').forEach(function (tb) {
        const on = tb.dataset.exprTab === call.exprTab;
        tb.classList.toggle('on', on);
        tb.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const grid = layer.querySelector('#call-expr-grid');
      if (grid) grid.innerHTML = exprGridHtml(call.exprTab, call.myExpr);
      updateExprPick();
      return;
    }
    const sheet = layer.querySelector('#call-expr');
    if (sheet && !sheet.hidden && !e.target.closest('#call-expr') && !e.target.closest('[data-cact="expr"]')) {
      sheet.hidden = true;
    }
    const b = e.target.closest('[data-cact]');
    if (b) {
      const act = b.dataset.cact;
      if (act === 'hang') { endCall(); return; }
      if (!call) return;
      if (act === 'mute') { call.muted = !call.muted; sync(); return; }
      if (act === 'media') {
        if (call.mode === 'video') call.cam = !call.cam;
        else call.speaker = !call.speaker;
        sync();
        return;
      }
      if (act === 'expr') {
        if (sheet) {
          sheet.hidden = !sheet.hidden;
          if (!sheet.hidden) updateExprPick();
        }
        return;
      }
      if (act === 'switch') {
        if (call.recording) stopTalk();
        call.mode = call.mode === 'video' ? 'voice' : 'video';
        call.cam = true;
        sync();
        return;
      }
      if (act === 'selfoff') { call.selfOff = true; sync(); return; }
      if (act === 'selfon') { call.selfOff = false; sync(); return; }
    }
    const ex = e.target.closest('[data-expr]');
    if (ex && call) {
      call.myExpr = ex.dataset.expr;
      noteRecentExpr(call.myExpr);
      sync();
      const se = $('#self-emoji');
      if (se) {
        se.classList.remove('pop');
        void se.offsetWidth;
        se.classList.add('pop');
        setTimeout(function () { if (se.isConnected) se.classList.remove('pop'); }, 620);
      }
      if (sheet) sheet.hidden = true;
      reactToMyExpr(call.myExpr);
    }
  });

  /* scroll 不冒泡，捕获阶段在 layer 上监听通话消息列表的滚动 */
  layer.addEventListener('scroll', function (e) {
    if (e.target && e.target.id === 'call-live-list') syncLiveMore();
  }, true);

  layer.addEventListener('pointerdown', function (e) {
    if (!e.target.closest('#call-talk')) return;
    if (!call || call.talkMode !== 'hold') return;
    startTalk(e);
  });
  window.addEventListener('pointerup', function () {
    if (call && call.recording && call.talkMode === 'hold') stopTalk();
  });
  window.addEventListener('pointercancel', function () {
    if (call && call.recording && call.talkMode === 'hold') stopTalk();
  });

  /* 充值 / 音效弹层自己接 Esc；捕获阶段拦下，免得桌面返回键把面板一起关了。
     通话中 Esc 也拦下并提示，手机 / 桌面都不能把通话丢下。 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (voiceModal && !voiceModal.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeVoiceModal();
      return;
    }
    if (creditModal && !creditModal.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeRecharge();
      return;
    }
    if (call) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (H.toast) H.toast('通话中，请先点击挂断');
    }
  }, true);
  /* 其它窗口改了话费 / 通话偏好：缓存作废，页面开着就立刻刷新数字 */
  window.addEventListener('storage', function (e) {
    if (!e) return;
    if (e.key === CREDIT_KEY) {
      creditCache = null;
      creditCacheCid = '';
      try { paintCredit(); } catch (err) {}
    }
    if (e.key === CALL_PREFS_KEY) { callPrefsCache = null; callPrefsCacheCid = ''; }
  });
  window.addEventListener('yanio:contact-switched', function () {
    creditCache = null;
    callPrefsCache = null;
    creditCacheCid = '';
    callPrefsCacheCid = '';
    try { paintCredit(); } catch (e) {}
  });
  window.addEventListener('yanio:contacts-changed', function () {
    creditCache = null;
    callPrefsCache = null;
    creditCacheCid = '';
    callPrefsCacheCid = '';
    try { paintCredit(); } catch (e) {}
  });

  /* 告诉父页（手机 iframe 场景）当前是否在通话中，父页据此拦住关手机 / 切视图 */
  function postCallState(on) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'yanio:call-state', inCall: !!on }, '*');
      }
    } catch (e) {}
  }

  /* ---------------- 通话中的离开保护 ----------------
     真实手机通话感：通话 / 呼叫期间浏览器返回、刷新、桌面路由都不能把通话丢下，
     只能点红色挂断键；页面真被关掉前也把当前计费落盘。 */
  function armCallHistory() {
    if (callHistoryGuard) return;
    try {
      history.pushState({ yanioCall: 1 }, '', location.href);
      callHistoryGuard = true;
    } catch (e) {}
  }
  function releaseCallHistory() {
    if (!callHistoryGuard) return;
    callHistoryGuard = false;
    try {
      if (history.state && history.state.yanioCall) history.back();
    } catch (e) {}
  }
  window.addEventListener('popstate', function () {
    if (call) {
      if (H.toast) H.toast('通话中，请先点击挂断');
      try { history.pushState({ yanioCall: 1 }, '', location.href); } catch (e) {}
    } else {
      callHistoryGuard = false;
    }
  });
  window.addEventListener('beforeunload', function (e) {
    if (!call) return;
    e.preventDefault();
    e.returnValue = '正在通话中，确定离开吗？';
    return e.returnValue;
  });
  window.addEventListener('pagehide', function () {
    if (call && call.bill) commitBill();
  });
  const _openApp = H.openApp;
  H.openApp = function (id) {
    if (call) {
      if (H.toast) H.toast('通话中，请先点击挂断');
      return;
    }
    return _openApp.apply(H, arguments);
  };
  const _closePanel = H.closePanel;
  H.closePanel = function () {
    if (call) {
      if (H.toast) H.toast('通话中，请先点击挂断');
      return;
    }
    return _closePanel.apply(H, arguments);
  };
  H.isInCall = function () {
    if (call) return true;
    try { return !!(window.YanioChatCall && typeof window.YanioChatCall.busy === 'function' && window.YanioChatCall.busy()); } catch (e) {}
    return chatCallBusy();
  };
  document.addEventListener('click', function (e) {
    if (!call) return;
    const t = e.target && e.target.closest ? e.target : null;
    /* 手机里的 body 也带 data-app（当前应用名），只拦真正的应用入口，别把挂断键一起拦了 */
    const appHit = t && t.closest('[data-app]');
    if (t && (
      (appHit && appHit !== document.body && appHit !== document.documentElement) ||
      t.closest('#panel-back') ||
      t.closest('[data-close-phone]') ||
      t.closest('#phone-close') ||
      t.closest('#phone-home-bar') ||
      t.closest('[data-app-back]')
    )) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (H.toast) H.toast('通话中，请先点击挂断');
    }
  }, true);

  H.endCall = endCall;
  H.closeCallLog = closeCallLog;
  /* 给短信页等入口用：直接拨给指定联系人，不切当前聊天联系人 */
  H.startCall = function (mode, cid) {
    if (call) {
      if (H.toast) H.toast('通话中，请先点击挂断');
      return false;
    }
    return startCall(mode === 'video' ? 'video' : 'voice', cid ? String(cid) : '');
  };
  H.register('calls', { title: '通话', build: buildCalls });
  /* 第二页「联系人」入口：优先用独立的联系人中心（六个账号视图）；未加载时退回通话里的通讯录页 */
  H.register('contacts', {
    title: '联系人',
    build: function (el) {
      if (typeof H.buildContactsHub === 'function') { H.buildContactsHub(el); return; }
      H._callsStartTab = 'contacts';
      buildCalls(el);
    }
  });
})();
