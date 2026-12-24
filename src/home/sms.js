/* yanio · 桌面：短信
   只和联系人的单线会话；发出去之后，联系人按聊天里的节奏回复
   （等一会儿 → 正在输入 → 一到三条），内容从字卡库里取。 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, hm = H.hm;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  /* 联系人手机里直接跑同一份短信页（宿主 src/phone/home-host.js 声明 pov='ta'）：
     气泡左右 / 发出账号 / 已读口径按联系人视角镜像，数据字段口径不变。 */
  const POV = !!(H && H.pov === 'ta');

  const ENV_IC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/>' +
    '<path d="M4.5 7.5 12 13l7.5-5.5"/></svg>';

  /* 拍一拍矢量图：一只手掌 */
  const POKE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M9 12.5V6.2a1.15 1.15 0 0 1 2.3 0v4.6M11.3 10.8V4.6a1.15 1.15 0 0 1 2.3 0v6.2M13.6 11V6.4a1.15 1.15 0 0 1 2.3 0v5.4"/>' +
    '<path d="M15.9 10.5a1.15 1.15 0 0 1 2.3 0v4.9c0 3.2-2.1 5.4-5.3 5.4h-1.2c-1.9 0-3-.8-4-2.4l-2.4-3.8a1.2 1.2 0 0 1 2-1.3L9 16"/>' +
    '</svg>';

  function contact() {
    if (H.contact) return H.contact('sms');
    return { id: 'ta', name: '联系人', me: '用户', digits: '520', number: '520' };
  }
  /* 装饰挂机通话：和底栏「通话」分开，只挂一条不扣费不占麦的装饰通话 */
  function startDecoCall() {
    const c = contact();
    const api = window.YanioDecoCall;
    if (!api || typeof api.start !== 'function') {
      if (H.toast) H.toast('通话功能还没准备好');
      return;
    }
    api.start({ ctx: 'sms', cid: (c && c.id) || 'ta', name: (c && c.name) || '联系人' });
  }
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  function contactList() {
    const C = contactsApi();
    if (!C) return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function viaRealName(m, fallback) {
    if (m && m.viaSenderId) {
      const C = contactsApi();
      if (C) { try { const n = C.name(m.viaSenderId, 'sms'); if (n) return n; } catch (e) {} }
    }
    if (m && m.viaSenderName) return m.viaSenderName;
    return fallback;
  }

  /* 短信消息的文字预览（引用 / 复制 / 收藏都用它） */
  function smsMsgText(m){
    if(!m) return '';
    const k = m.kind || 'text';
    if(k === 'image' || k === 'gif') return (m.text && m.text !== '[图片]' && m.text !== '[GIF]') ? String(m.text) : (k === 'gif' ? '[GIF]' : '[图片]');
    if(k === 'sticker') return '[表情] ' + (m.text || '');
    if(k === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if(k === 'poke') return m.text || '[拍一拍]';
    return String(m.text || '').trim();
  }
  /* 引用里的图片 / 表情包：消息对象里保留原图引用，引用条和气泡都显示缩略图 */
  function smsQuoteMedia(m){
    if(!m) return null;
    const k = m.kind || 'text';
    if(k !== 'image' && k !== 'gif' && k !== 'sticker') return null;
    const ref = String(m.img || m.src || '');
    if(!ref) return null;
    return { img: ref, sticker: k === 'sticker' || !!m.sticker };
  }
  function smsQuoteRefSrc(ref){
    if(!ref) return '';
    if(String(ref).indexOf('mref:') !== 0) return String(ref);
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(M){
        if(M.src){ const s = M.src(ref); if(s) return s; }
        if(M.raw){ const r = M.raw(ref); if(r) return r; }
      }
    } catch(e) {}
    return '';
  }
  function smsResolveQuoteRef(ref, cb){
    if(!ref){ cb(''); return; }
    if(String(ref).indexOf('mref:') !== 0){ cb(String(ref)); return; }
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M || !M.getRaw){ cb(''); return; }
    let name = String(ref);
    try { name = M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch(e) {}
    try { M.getRaw(name).then(function(v){ cb(v || ''); }, function(){ cb(''); }); } catch(e){ cb(''); }
  }
  function smsQuoteImgHtml(q, inBar){
    if(!q || !q.img) return '';
    const ref = String(q.img || '');
    if(!ref) return '';
    const src = smsQuoteRefSrc(ref);
    const tag = inBar ? 'span' : 'div';
    const cls = (inBar ? 'sms-quote-pic' : 'sms-qpic') + (q.sticker ? ' sticker' : '');
    return '<' + tag + ' class="' + cls + '"><img' +
      (src ? ' src="' + esc(src) + '"' : ' data-sms-qref="' + esc(ref) + '"') +
      ' alt="' + (q.sticker ? '表情包' : '图片') + '" decoding="async"></' + tag + '>';
  }
  function hydrateSmsQuoteImgs(root){
    if(!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-sms-qref]'), function(img){
      const ref = img.getAttribute('data-sms-qref');
      if(!ref || img.dataset.qrefLoading === '1') return;
      img.dataset.qrefLoading = '1';
      smsResolveQuoteRef(ref, function(src){
        if(!src) return;
        img.src = src;
        img.removeAttribute('data-sms-qref');
      });
    });
  }
  function copyText(text){
    text = String(text == null ? '' : text);
    if(!text){ if(H.toast) H.toast('这条没有可复制的文字'); return; }
    const done = function(){ if(H.toast) H.toast('已复制'); };
    const fallback = function(){
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch(e) {}
      ta.remove();
      if(H.toast) H.toast(ok ? '已复制' : '复制失败');
    };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  /* 收藏状态：普通视角 m.fav 是我收藏；联系人手机视角按发送人分 taFav / taSelfFav */
  function favOn(m, pov){
    if(!m) return false;
    if(pov){
      if(m.from === 'me') return !!m.taFav;
      return !!(m.taSelfFav || m.taFav);
    }
    return !!m.fav;
  }
  function toggleFav(m, pov){
    if(!m) return false;
    if(pov){
      if(m.from === 'me'){
        if(m.taFav){ delete m.taFav; delete m.taFavBy; }
        else { m.taFav = Date.now(); m.taFavBy = 'me'; }
      } else {
        if(m.taSelfFav || m.taFav){ delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
        else { m.taSelfFav = Date.now(); m.taSelfFavBy = 'me'; }
      }
      return favOn(m, pov);
    }
    if(m.fav){ delete m.fav; }
    else { m.fav = Date.now(); }
    return favOn(m, pov);
  }

  /* ---------------- 表情：和聊天页同一套来源与分类 ----------------
     左侧只放 颜文字 / emoji / 表情包 / 图片 四类，字卡库的分组在右侧做小标题 */
  const EMOJI_CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];
  /* 系统预设 emoji / 颜文字统一走字卡库 import.* 内置卡（shared/materials.js） */

  /* ---------------- 会话 ---------------- */
  /* 动态私信自 2026-12-14 起独立成 dm-<id>，短信这边只碰 sms-<id> */
  function isDmThread(t) {
    return !!t && (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0);
  }
  /* home 存储被其他窗口同步替换后，旧会话对象会脱离当前 H.S；落消息 / 画页前按 id 取回当前会话 */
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
  function threadOf(c) {
    const id = 'sms-' + c.id;
    if (!Array.isArray(H.S.sms)) H.S.sms = [];
    let t = H.S.sms.find(function (x) { return x && x.id === id && !isDmThread(x); });
    if (!t) {
      const C = contactsApi();
      t = H.S.sms.find(function (x) {
        if (!x || isDmThread(x) || String(x.name || '').trim() !== c.name) return false;
        const m = /^sms-(.+)$/.exec(String(x.id || ''));
        if (m && C && C.get && C.get(m[1])) return m[1] === c.id;
        return true;
      });
    }
    if (t) {
      if (!Array.isArray(t.msgs)) t.msgs = [];
      if (t.name !== c.name) t.name = c.name;
      if (t.ch !== 'sms') t.ch = 'sms';
      return t;
    }
    t = {
      id: id,
      ch: 'sms',
      name: c.name,
      msgs: [{ from: 'them', text: '在的，怎么了？', at: Date.now() - 60000 }]
    };
    H.S.sms.unshift(t);
    H.save();
    return t;
  }

  /* ---------------- 回话字卡 ----------------
     完全随机：TA 回话时从「字卡库 → 自行添加」的文字 / 表情 / 图片 / 语音卡里等概率抽一张，
     不按关键词挑分类；一张都没加时才从内置聊天字卡里随机抽。
     拍一拍动作卡不走这里（否则会被当成普通文字气泡），由 pickPoke 落成 kind:'poke'。
     表情包/图片里带图的卡直接把图发过去，其余按文字发。 */
  const CARD_PATHS = [
    'import.主字卡', 'import.颜文字', 'import.emoji', 'import.表情包',
    'import.图片', 'import.语音'
  ];
  const FALLBACK_LINES = ['嗯，我在。', '然后呢？', '你说。', '我听着。', '今天怎么样？'];

  function cardPool(paths, cid) {
    const M = window.Y && window.Y.materials;
    if (!M) return [];
    const c = cid ? (H.contact ? H.contact('sms', cid) : contact()) : contact();
    const out = [];
    paths.forEach(function (path) {
      M.pool(c.id, path).forEach(function (x) {
        if (!x) return;
        /* 系统预设表情不参与短信回话，短信仍优先用户自行添加的字卡 */
        if (x.system) return;
        const t = String(x.text || x.title || '').replace(/\s+/g, ' ').trim();
        if (!t) return;
        /* 语音字卡只认真正带音频的；没音频的语音卡不当文字发 */
        const voice = path === 'import.语音';
        const audio = voice ? String(x.audio || x.src || '').trim() : '';
        if (voice && !audio) return;
        out.push({
          text: t,
          src: voice ? '' : (x.src ? String(x.src) : ''),
          audio: audio,
          dur: Math.max(1, Math.round(Number(x.dur) || 4)),
          fromPath: path
        });
      });
    });
    const seen = {};
    return out.filter(function (it) {
      const k = it.text + '\u0000' + it.src + '\u0000' + it.audio;
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  function builtinReplyPaths() {
    const M = window.Y && window.Y.materials;
    const list = (M && M.PATHS) || [];
    return list.filter(function (p) {
      return p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0;
    }).map(function (p) { return p.path; });
  }

  /* TA 发 emoji 时按回复设置里的「大表情」概率决定带不带气泡；短信 / 私信各读各的渠道值 */
  function emojiBigChance(channel, cid) {
    try {
      if (window.Y && window.Y.reply) {
        const c = window.Y.reply.load(cid);
        const rc = window.Y.reply.cfgFor ? window.Y.reply.cfgFor(channel || 'sms', c) : c;
        if (rc && rc.media && rc.media.on === false) return 0;
        const v = rc && rc.media ? Number(rc.media.bigEmoji) : 30;
        if (isFinite(v)) return Math.max(0, Math.min(100, v));
      }
    } catch (e) {}
    return 30;
  }
  const EMOJI_ONLY_RE = /^[\p{Extended_Pictographic}\u200D\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]+$/u;
  function isEmojiText(t) {
    const v = String(t || '').replace(/\s+/g, '');
    return !!v && v.length <= 24 && EMOJI_ONLY_RE.test(v) && /\p{Extended_Pictographic}/u.test(v);
  }
  function cardFor(channel, cid) {
    let pool = cardPool(CARD_PATHS, cid);
    if (!pool.length) {
      pool = cardPool(builtinReplyPaths(), cid).map(function (it) { return it.text; });
    }
    if (!pool.length) pool = FALLBACK_LINES.slice();
    const it = pool[Math.floor(Math.random() * pool.length)];
    if (typeof it === 'string') return it;
    if (it.audio) {
      return { kind: 'voice', dur: Math.max(1, Math.round(Number(it.dur) || 4)), audio: it.audio, text: it.text || '语音' };
    }
    if (it.src) {
      const out = { kind: 'image', src: it.src, text: it.text };
      if (it.fromPath === 'import.表情包') out.sticker = 1;
      return out;
    }
    const fromEmoji = it.fromPath === 'import.emoji' || (it.fromPath === 'import.表情包' && isEmojiText(it.text));
    if (fromEmoji) {
      const out = { kind: 'emoji', text: it.text };
      if (Math.random() * 100 < emojiBigChance(channel, cid)) out.big = 1;
      return out;
    }
    return it.text;
  }
  function cardText(x) {
    return typeof x === 'string' ? x : String((x && x.text) || '');
  }
  /* 动态私信也取同一套字卡（传渠道让大表情概率各自听对应回复设置） */
  H.smsCardFor = function (channel, cid) { return cardFor(channel || 'sms', cid); };
  /* 站内浏览器分享到短信后按正常发消息的节奏回复（不依赖短信页是否已打开） */
  H.smsReplyTo = function (thread, text) { replyTo(String(text || '[消息]'), thread); };
  /* 拍一拍念法：按该分组绑定 / 当前渠道回复设置解析档位（与聊天 pokeCfgFor 同口径） */
  function pokeFormatFor(key, conf) {
    const p = (conf && conf.poke) || {};
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const fmtBy = (p.fmtByGroup && typeof p.fmtByGroup === 'object') ? p.fmtByGroup : {};
    const bound = key && fmts.indexOf(fmtBy[key]) >= 0 ? fmtBy[key] : '';
    const fmt = bound || (fmts.indexOf(p.fmt) >= 0 ? p.fmt : 'std');
    return { fmt: fmt, tpl: typeof p.tpl === 'string' ? p.tpl : '' };
  }
  /* 拍一拍代替回话：从字卡库「拍一拍」抽动作，落成 kind:'poke' 居中系统话，
     不能混进普通文字卡池变成气泡（系统预设 + 自行添加都可抽，跟随停用开关）。
     与聊天同口径：存动作原文 + 发送时档位，并按该分组绑定 / 当前渠道回复设置现拼。 */
  function pickPoke(conf, cid) {
    const M = window.Y && window.Y.materials;
    let out = [];
    try {
      if (M && M.invalidate) M.invalidate();
      if (M && M.pool) out = M.pool(cid || contact().id, 'import.拍一拍') || [];
    } catch (e) { out = []; }
    const x = out.length ? out[Math.floor(Math.random() * out.length)] : null;
    const text = String((x && (x.text || x.title || x.name)) || '').replace(/\s+/g, ' ').trim();
    let key = '';
    if (x) {
      const system = !!(x && typeof x === 'object' && x.system);
      const group = (x && typeof x === 'object' && x.group)
        ? String(x.group).trim() : (system ? '常用' : '未分组');
      key = (system ? 'preset' : 'added') + '::' + group;
    }
    const pf = pokeFormatFor(key, conf);
    const msg = { kind: 'poke', text: text, pokeFmt: pf.fmt };
    if (pf.fmt === 'tpl' && pf.tpl) msg.pokeTpl = pf.tpl.slice(0, 120);
    return msg;
  }
  H.smsPokeFor = function (channel, conf, cid) { return pickPoke(conf, cid); };
  /* 旧版短信 / 私信把自定义拍一拍卡当成普通文字发出（没有 kind:'poke'）。
     历史消息不动存储，渲染时按卡片文案认回来，居中显示成拍一拍系统话。 */
  function legacyPokeMap(cid) {
    const M = window.Y && window.Y.materials;
    const map = Object.create(null);
    if (!M || !M.pool) return map;
    try {
      if (M.invalidate) M.invalidate();
      (M.pool(cid || contact().id, 'import.拍一拍') || []).forEach(function (x) {
        if (!x || x.system) return;
        const t = String(x.text || x.title || x.name || '').replace(/\s+/g, ' ').trim();
        if (!t || map[t]) return;
        const group = (typeof x === 'object' && x.group) ? String(x.group).trim() : '未分组';
        map[t] = { group: group };
      });
    } catch (e) {}
    return map;
  }
  function legacyPokeOf(m, map, conf) {
    if (!m || !map || m.from !== 'them') return null;
    if (m.kind && m.kind !== 'text') return null;
    const t = String(m.text == null ? '' : m.text).replace(/\s+/g, ' ').trim();
    if (!t || !map[t]) return null;
    const pf = pokeFormatFor('added::' + map[t].group, conf);
    const out = { from: 'them', text: t, pokeFmt: pf.fmt };
    if (pf.fmt === 'tpl' && pf.tpl) out.pokeTpl = pf.tpl.slice(0, 120);
    return out;
  }
  H.smsLegacyPokeMap = function (cid) { return legacyPokeMap(cid); };
  H.smsLegacyPoke = function (m, map, channel, conf) {
    return legacyPokeOf(m, map || legacyPokeMap(), conf || cfg(channel || 'sms', contact().id));
  };

  function cfg(channel, cid) {
    try {
      if (window.Y && window.Y.reply) {
        const c = window.Y.reply.load(cid || contact().id);
        /* 分开设置时读该渠道自己的整套 */
        if (window.Y.reply.cfgFor) return window.Y.reply.cfgFor(channel || 'sms', c);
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
  function smsDayKey(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dayText(ts) {
    const d = new Date(ts || Date.now());
    const n = new Date();
    const key = d.toDateString();
    if (key === n.toDateString()) return '今天';
    const y = new Date(n.getTime() - 86400000);
    if (key === y.toDateString()) return '昨天';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* 当前打开的这一页；换页后旧的 log 会脱离文档，后台回话仍然写进数据 */
  let active = null;
  /* 「正在输入」按会话保存：换页时 DOM 会被拆掉，状态不能跟着丢。
     id -> { at: 开始时间, token: 本轮标识 }，用于返回时恢复气泡和动画相位、也避免旧回话误收新气泡 */
  const typingBy = Object.create(null);
  let typingSeq = 0;

  /* 分页：一次只铺最近 / 已加载的那么多条，滚到顶再补一页 */
  const SMS_PAGE = 40;

  function loadOlderSms(a) {
    if (!a || !a.log || !a.log.isConnected) return;
    if (!(a.from > 0)) return;
    const prevTop = a.log.scrollTop;
    const prevH = a.log.scrollHeight;
    a.from = Math.max(0, a.from - SMS_PAGE);
    paintActive(true);
    a.log.scrollTop = prevTop + (a.log.scrollHeight - prevH);
  }

  function paintActive(keepScroll) {
    const a = active;
    if (!a || !a.log || !a.log.isConnected) return;
    const live = resolveThread(a.thread);
    if (live && live !== a.thread) a.thread = live;
    const t = a.thread;
    const msgs = (t.msgs || []).slice().sort(function (x, y) {
      return (x.at || 0) - (y.at || 0);
    });
    const near = a.log.scrollHeight - a.log.scrollTop - a.log.clientHeight < 140;
    const toBottom = !keepScroll && (near || a.forceBottom);
    const lastMsg = msgs[msgs.length - 1];
    const lastKey = lastMsg ? String(lastMsg.at || '') + '|' + String(lastMsg.text || '') : '';
    /* 首次打开会话不算「新消息」：只有同一条会话里 lastKey 变了才播入场动画 */
    const fresh = a.lastKey != null && a.lastKey !== lastKey;
    a.lastKey = lastKey;
    a.msgs = msgs;

    /* 首次打开只看最后一页；之后新消息只往后接，不把已翻出来的旧消息扔掉 */
    if (a.from == null || a.from > msgs.length) a.from = Math.max(0, msgs.length - SMS_PAGE);
    const start = Math.max(0, Math.min(a.from, msgs.length));
    a.from = start;
    const part = msgs.slice(start);
    const quoteHtml = function(m){
      if(!m || !m.quote || !(m.quote.text || m.quote.img)) return '';
      const q = m.quote;
      const qMine = POV ? q.from === 'them' : q.from === 'me';
      const who = qMine ? '你' : (POV ? (a.c.me || '用户') : (a.c.name || '联系人'));
      let via = '';
      if(q.viaPhone || q.fwdVia){
        const real = q.viaPhone
          ? viaRealName(q, q.from === 'me' ? (a.c.name || '联系人') : (a.c.me || '用户'))
          : (q.fwdVia === 'contact' ? (a.c.name || '联系人') : (a.c.me || '用户'));
        via = '<i class="via-mark quote-via">由 <b>' + esc(real) + '</b> 发送</i>';
      }
      return '<div class="sms-quote"><div class="mq-head"><b>' + esc(who) + '</b>' + via + '</div>' +
        smsQuoteImgHtml(q, false) +
        (q.text ? '<span class="mq-text">' + esc(String(q.text).slice(0, 90)) + '</span>' : '') + '</div>';
    };
    const favStar = function(m){
      return favOn(m, POV) ? '<span class="sms-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '';
    };
    const legacyPokeCards = legacyPokeMap(a.c && a.c.id);
    const renderConf = cfg('sms', a.c && a.c.id);

    let html = '';
    if (start > 0) {
      html += '<button class="sms-more" type="button" data-sms-more>上滑加载更早短信</button>';
    }
    part.forEach(function (m, i) {
      const ai = start + i;
      const at = m.at || Date.now();
      const prev = msgs[ai - 1];
      const next = msgs[ai + 1];
      const prevAt = prev ? (prev.at || 0) : 0;
      const nextAt = next ? (next.at || 0) : 0;
      const day = dayText(at);
      const dayChange = !prev || day !== dayText(prevAt);
      const gap = !prev || at - prevAt > 5 * 60000;
      const firstInGroup = !prev || prev.from !== m.from || dayChange || at - prevAt > 2 * 60000;
      const tail = !next || next.from !== m.from || dayText(nextAt) !== day || nextAt - at > 2 * 60000;
      const r = {
        m: m, at: at, mine: POV ? m.from === 'them' : m.from === 'me',
        showTime: dayChange || gap, dayChange: dayChange,
        firstInGroup: firstInGroup, tail: tail
      };
      const isNew = fresh && i === part.length - 1 ? ' new' : '';
      /* 小标写真实按键人：from:them 是我用梦角手机发的→标我的昵称；
         from:me 是梦角偷用我手机发的→标梦角昵称（同一个被用账号的另一方） */
      const viaMark = (m, center) => {
        if (!m.viaPhone && !m.fwdVia) return '';
        const realName = m.viaPhone
          ? viaRealName(m, m.from === 'me' ? (a.c.name || '联系人') : (a.c.me || '用户'))
          : (m.fwdVia === 'contact' ? (a.c.name || '联系人') : (a.c.me || '用户'));
        return '<div class="sms-via ' + ((POV ? m.from === 'them' : m.from === 'me') ? 'me' : 'them') +
          (center ? ' center' : '') + '" data-day="' + esc(smsDayKey(m && m.at || 0)) + '">由 ' + esc(realName) + ' 发送</div>';
      };
      /* 已加载区间的第一行带一个时间，翻到顶部也知道这些是哪会儿的 */
      if (r.showTime || i === 0) {
        html += '<div class="sms-time" data-day="' + esc(smsDayKey(r.at)) + '"' + (r.dayChange ? ' data-day-change="1"' : '') + '>' +
          esc((r.dayChange || i === 0) ? day + ' ' + hm(r.at) : hm(r.at)) + '</div>';
      }
      /* 拍一拍：居中一行系统话，动作原文按发送时的格式现拼；不套气泡 */
      const legacyPoke = r.m.kind === 'poke' ? null : legacyPokeOf(r.m, legacyPokeCards, renderConf);
      if (r.m.kind === 'poke' || legacyPoke) {
        const pm = r.m.kind === 'poke' ? r.m : legacyPoke;
        const R = window.Y && window.Y.reply;
        let line = '';
        if (R && R.pokeSay) {
          line = R.pokeSay(pm.from, pm.text || '', { me: a.c.me || '用户', peer: a.c.name || '联系人' }, pm.pokeFmt || 'std', pm.pokeTpl || '');
        } else {
          line = (pm.from === 'me' ? (a.c.me || '用户') : (a.c.name || '联系人')) + ' 拍了拍你';
          if (pm.text) line = (pm.from === 'me' ? (a.c.me || '用户') : (a.c.name || '联系人')) + ' ' + pm.text;
        }
        html += '<div class="sms-poke-line' + isNew + '" data-i="' + ai + '">' + esc(line) + '</div>';
        html += viaMark(r.m, true);
        return;
      }
      /* 表情包 / 贴纸：带图的按图片显示（跨页转发与旧数据可能存成 kind:'sticker' + src/img），
         纯文字贴纸才落到普通文字消息 */
      const stickerImg = r.m.kind === 'sticker' && !!(r.m.img || r.m.src);
      if (r.m.kind === 'sticker' && !stickerImg) {
        if (!r.m.text) return;
      }
      if (r.m.kind === 'image' || r.m.kind === 'gif' || stickerImg) {
        const ref = r.m.img || r.m.src || '';
        let src = r.m.kind === 'gif' ? ref : (H.photoSrc ? H.photoSrc({ src: ref }) : ref);
        if (!src && ref && window.Y && window.Y.store && window.Y.store.media) {
          src = window.Y.store.media.raw(ref) || '';
        }
        html += '<div class="sms-row media ' + (r.mine ? 'me' : 'them') +
          (r.firstInGroup ? ' first' : '') + isNew + '" data-i="' + ai + '">' +
          '<div class="sms-bubble sms-media ' + (r.mine ? 'me' : 'them') + '">' +
            (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : '<span class="sms-media-ph">图片</span>') +
          '</div>' + favStar(r.m) + '</div>';
        html += viaMark(r.m);
        return;
      }
      /* 聊天转过来的语音：保留原生语音条，而不是压成一段文字 */
      if (r.m.kind === 'voice') {
        const dur = String(Math.max(0, Number(r.m.dur) || 4)).padStart(2, '0');
        html += '<div class="sms-row ' + (r.mine ? 'me' : 'them') +
          (r.firstInGroup ? ' first' : '') + isNew + '" data-i="' + ai + '">' +
          '<div class="sms-bubble sms-voice ' + (r.mine ? 'me' : 'them') +
            (r.tail ? ' tail' : '') + '">' +
            '<span class="sms-voice-ic" aria-hidden="true">▶</span>' +
            '<span class="sms-voice-dur">0:' + dur + '</span>' +
          '</div>' + favStar(r.m) + '</div>';
        html += viaMark(r.m);
        return;
      }
      /* 大透明 emoji：不套气泡，整条就是一颗大表情（小气泡 emoji 就是普通文字消息） */
      if (r.m.kind === 'emoji' && r.m.big) {
        html += '<div class="sms-row ' + (r.mine ? 'me' : 'them') +
          (r.firstInGroup ? ' first' : '') + isNew + '" data-i="' + ai + '">' +
          '<div class="sms-bigemoji">' + esc(r.m.text) + '</div>' + favStar(r.m) +
        '</div>';
        html += viaMark(r.m);
        return;
      }
      /* 文字里认出网址：文字照旧，下面补一张可点的链接卡；整条只发了网址就只留卡片 */
      const L = window.Y && window.Y.links;
      const url = L ? L.first(r.m.text || '') : '';
      const onlyLink = !!(url && !L.split(r.m.text || '').rest);
      if (!onlyLink) {
        const V = window.YanioVoiceUI;
        const speak = (V && typeof V.btnHTML === 'function' && (!r.mine || (V.allowMine && V.allowMine())))
          ? V.btnHTML(r.m.text || '', r.mine) : '';
        html += '<div class="sms-row ' + (r.mine ? 'me' : 'them') +
          (r.firstInGroup ? ' first' : '') + isNew + '" data-i="' + ai + '">' +
          '<div class="sms-bubble ' + (r.mine ? 'me' : 'them') +
            (r.tail ? ' tail' : '') + '">' + quoteHtml(r.m) + esc(r.m.text) + speak + '</div>' + favStar(r.m) +
        '</div>';
      }
      if (url) {
        html += '<div class="sms-row lcard-row ' + (r.mine ? 'me' : 'them') + isNew + '" data-i="' + ai + '">' +
          '<div class="sms-bubble lcard-bubble ' + (r.mine ? 'me' : 'them') + '" data-fwd="' + esc(url) + '">' +
            L.html(url) +
          '</div>' +
        '</div>';
      }
      html += viaMark(r.m);
    });
    /* iMessage 在最后一条发出的消息下方标「已送达」 */
    const last = part[part.length - 1];
    if (last && (POV ? last.from === 'them' : last.from === 'me')) html += '<div class="sms-receipt">已送达</div>';
    if (POV) html += povDraftsHtml();
    html = html.replace(/data-i="(\d+)"/g, function(_, ix){
      var mm = msgs[Number(ix)];
      return 'data-i="' + ix + '" data-day="' + esc(smsDayKey(mm && mm.at || 0)) + '"';
    });
    a.log.innerHTML = html || ('<div class="sms-empty">' +
      '<span class="sms-empty-ic">' + ENV_IC + '</span>' +
      '<b>还没有短信</b>' +
      '<span>给' + esc(POV ? (a.c.me || '用户') : (a.c.name || '联系人')) + '发第一条短信吧。</span>' +
      '</div>');
    hydrateSmsQuoteImgs(a.log);
    if (toBottom) {
      /* 图片 / GIF 是异步解码的：刚渲染完时高度还没撑开，滚底落在旧高度上。
         记下"我们落下的位置"，图片加载完若用户没动过滚动条就再补一次。 */
      const stick = function () {
        if (!a.log.isConnected) return;
        a.log.scrollTop = a.log.scrollHeight;
        a.stickTop = a.log.scrollTop;
      };
      stick();
      requestAnimationFrame(function () {
        if (a.log.isConnected && toBottom) stick();
      });
      a.stick = true;
      Array.prototype.forEach.call(a.log.querySelectorAll('img'), function (im) {
        if (im.complete || im.dataset.smsStick) return;
        im.dataset.smsStick = '1';
        im.addEventListener('load', function () {
          if (!a.log.isConnected || !a.stick) return;
          if (Math.abs(a.log.scrollTop - a.stickTop) > 8) return; /* 用户上翻过，不抢视野 */
          stick();
        });
      });
      a.forceBottom = false;
    }
  }

  /* 让三个点的动画接着之前的相位走，而不是每次重建 DOM 都从 0 重播 */
  function applyTypingPhase(el, since) {
    if (!el) return;
    const base = [0, .15, .3];
    const elapsed = Math.max(0, (Date.now() - (Number(since) || Date.now())) / 1000);
    const dots = el.querySelectorAll('i');
    for (let i = 0; i < dots.length; i++) {
      dots[i].style.animationDelay = (base[i] - elapsed).toFixed(3) + 's';
    }
  }

  function syncTyping() {
    const a = active;
    if (!a || !a.typing || !a.typing.isConnected) return;
    const state = a.thread && typingBy[a.thread.id];
    const on = !!state;
    a.typing.hidden = !on;
    if (on) {
      applyTypingPhase(a.typing, state.at);
      if (a.log && a.log.scrollHeight - a.log.scrollTop - a.log.clientHeight < 160) {
        /* 正在往上翻旧短信时不把视野拽到底部 */
        a.log.scrollTop = a.log.scrollHeight;
      }
    }
  }

  function showTyping(thread, on) {
    const id = thread && thread.id;
    if (!id) return 0;
    let token = 0;
    if (on) {
      token = ++typingSeq;
      typingBy[id] = { at: Date.now(), token: token };
    } else if (typingBy[id]) {
      delete typingBy[id];
    }
    if (active && active.thread && active.thread.id === id) syncTyping();
    return token;
  }
  /* 只收起自己那一轮的气泡：期间用户又发了一条并开了新一轮时，别把新气泡也收掉 */
  function hideTyping(thread, token) {
    const id = thread && thread.id;
    if (!id) return;
    const state = typingBy[id];
    if (!state) return;
    if (token && state.token !== token) return;
    delete typingBy[id];
    if (active && active.thread && active.thread.id === id) syncTyping();
  }

  function deliver(t, items, i) {
    t = resolveThread(t);
    if (!t || i >= items.length) {
      /* 回完短信后按偷拿手机概率：偷发一条或去动态点赞 */
      if (t && H && typeof H.maybeStealPhone === 'function') {
        H.maybeStealPhone(t, 'sms', function () {
          if (active) paintActive();
        });
      }
      return;
    }
    let token = 0;
    if (i > 0) token = showTyping(t, true);
    setTimeout(function () {
      if (i > 0) hideTyping(t, token);
      t = resolveThread(t);
      if (!t || !Array.isArray(t.msgs)) return;
      const it = items[i];
      const msg = typeof it === 'string' ? { text: it } : Object.assign({}, it);
      msg.from = 'them';
      msg.at = Date.now();
      t.msgs.push(msg);
      H.save();
      try {
        window.dispatchEvent(new CustomEvent('yanio:contact-message', {
          detail: {
            id: t.id, name: t.name, text: msg.text, at: msg.at,
            from: msg.from || 'them', kind: msg.kind || '', sticker: msg.sticker ? 1 : 0,
            pokeFmt: msg.pokeFmt || '', pokeTpl: msg.pokeTpl || '',
            img: String(msg.img || msg.src || '').trim()
          }
        }));
      } catch (e) {}
      if (active && active.thread && active.thread.id === t.id) active.forceBottom = true;
      paintActive();
      deliver(t, items, i + 1);
    }, i === 0 ? 280 : 650 + Math.random() * 700);
  }

  /* 已读不回（短信同款）：上一轮没回，这一轮必回 */
  let smsLastSilent = false;
  function replyTo(text, thread) {
    let t = resolveThread(thread || (active && active.thread));
    if (!t) return;
    const C0 = contactsApi();
    const cid = (C0 && C0.contactFromThreadId ? (C0.contactFromThreadId(t.id) || {}).id : '') || contact().id;
    const conf = cfg('sms', cid);
    const rn = conf.rn || { on: true, pct: 0 };
    const silent = rn.on && !smsLastSilent && Math.random() * 100 < (rn.pct || 0);
    smsLastSilent = silent;
    if (silent) return;
    const poke = !!(conf.poke && conf.poke.on && Math.random() * 100 < Number(conf.poke.pct || 0));
    const pace = (window.Y && window.Y.reply && window.Y.reply.paceFor) ? window.Y.reply.paceFor('sms', conf) : conf.pace;
    let wait = Math.max(700, span(pace.min, pace.max) * 1000);
    if (poke) wait = Math.min(wait, 4200);
    const token = showTyping(t, true);
    setTimeout(function () {
      hideTyping(t, token);
      t = resolveThread(t);
      if (!t || !Array.isArray(t.msgs)) return;
      if (poke) { deliver(t, [pickPoke(conf, cid)], 0); return; }
      const maxB = Math.max(1, Math.min(5, Number(pace.bubbles) || 3));
      const n = 1 + Math.floor(Math.random() * maxB);
      const lines = [];
      for (let i = 0; i < n; i++) {
        let line = cardFor('sms', cid);
        let guard = 0;
        while (lines.some(function (x) { return cardText(x) === cardText(line); }) && guard++ < 6) line = cardFor('sms', cid);
        lines.push(line);
      }
      deliver(t, lines, 0);
    }, wait);
  }

  /* 落一条拍一拍：和聊天同口径（动作原文 + 发送那一刻的格式/模板入库），
     TA 按短信节奏回话。系统话居中一行，不从字卡库取回话内容。 */
  function sendPokeMsg(action, fmt, tpl, t){
    t = resolveThread(t || (active && active.thread));
    if (!t) return;
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const f = fmts.indexOf(fmt) >= 0 ? fmt : 'std';
    const msg = { from: POV ? 'them' : 'me', kind: 'poke', text: String(action || '').trim(), pokeFmt: f, at: Date.now() };
    if (POV) msg.viaPhone = 1;
    if (f === 'tpl' && tpl) msg.pokeTpl = String(tpl).slice(0, 120);
    t.msgs.push(msg);
    H.save();
    if (active && active.thread === t) active.forceBottom = true;
    paintActive();
    if (!POV) replyTo('拍了拍你', t);
  }

  /* 联系人手机里「未发出的短信」草稿（联系人视角保留旧手机功能） */
  function povDraftsHtml() {
    if (!POV) return '';
    let list = [];
    try { if (window.Y && Y.phoneData && Y.phoneData.drafts) list = Y.phoneData.drafts('sms') || []; } catch (e) {}
    if (!list.length) return '';
    const when = function (ts) {
      try { if (window.Y && Y.util && Y.util.dateLabel) return Y.util.dateLabel(ts); } catch (e) {}
      return hm(ts);
    };
    return '<div class="psms-drafts">' +
      '<div class="psms-drafts-head"><b>未发出的短信</b><em>' + list.length + ' 条</em></div>' +
      list.slice(0, 8).map(function (w) {
        return '<div class="psms-draft">' +
          '<div class="psms-draft-meta"><span>' + esc(w.cat || '草稿') + '</span><time>' + esc(when(w.at)) + '</time></div>' +
          '<p>' + esc(w.text || '') + '</p>' +
        '</div>';
      }).join('') +
    '</div>';
  }

  /* ---------------- 页面 ---------------- */
  function buildSms(el) {
    const c = contact();
    let t = threadOf(c);
    const liveT = function () {
      const cur = resolveThread(t);
      if (cur) {
        t = cur;
        if (active && active.thread && active.thread.id === cur.id) active.thread = cur;
      }
      return t;
    };

    const titleEl = document.getElementById('panel-title');
    const psmsTop = document.querySelector('.psms-top');
    const searchBtnHTML = '<button class="rk-inline-search-btn sms-search-btn" id="sms-search-btn" type="button" aria-label="搜索短信" title="搜索短信"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg></button>';
    const callBtnHTML = POV ? '' :
      '<button class="sms-call-btn" type="button" data-sms-call aria-label="语音通话" title="语音通话"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z"/></svg></button>';
    const canSwitch = !POV && contactList().length > 1;
    const switchBtnHTML = canSwitch
      ? '<button class="sms-contact-switch" type="button" data-sms-switch aria-label="切换联系人" title="切换联系人"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5 15.5 12 9 18.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
      : '';
    if (titleEl) {
      titleEl.innerHTML =
        '<span class="sms-nav">' +
          '<span class="sms-nav-name">' + esc(c.name) + '</span>' +
          switchBtnHTML +
        '</span>' + callBtnHTML + searchBtnHTML;
      const swBtn = titleEl.querySelector('[data-sms-switch]');
      if (swBtn) swBtn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        openContactSwitch(swBtn);
      });
      const callBtn = titleEl.querySelector('[data-sms-call]');
      if (callBtn) callBtn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        startDecoCall();
      });
    } else if (psmsTop) {
      const oldBtn = psmsTop.querySelector('.sms-search-btn');
      if (oldBtn) oldBtn.remove();
      psmsTop.insertAdjacentHTML('beforeend', searchBtnHTML);
    }
    function openContactSwitch(anchor) {
      const C = contactsApi();
      if (!C) return;
      /* 当前正在看这位联系人的短信：先收掉 TA 的未读，菜单里只给其他联系人显示未读条数 */
      try {
        if (C.markRead && C.lastSmsAt) {
          const at = Number(C.lastSmsAt(c.id)) || 0;
          if (at > (C.readAt ? Number(C.readAt('sms', c.id)) || 0 : 0)) C.markRead('sms', c.id, at);
        }
      } catch (e) {}
      const items = contactList().map(function (x) {
        let n = 0;
        try { n = C.unreadSms ? Math.max(0, Math.floor(Number(C.unreadSms(x.id)) || 0)) : 0; } catch (e) {}
        return { value: x.id, label: C.name(x.id, 'sms') || x.name || '联系人', badge: n };
      });
      if (items.length <= 1) return;
      const pick = H.dropPick ? H.dropPick({ anchor: anchor, items: items, current: c.id, className: 'sms-ddp' }) : Promise.resolve(null);
      pick.then(function (id) {
        if (!id || id === c.id) return;
        /* 只切短信页自己的联系人，不换聊天档案、不带动聊天 / 动态私信 */
        const ok = C.setContextId ? C.setContextId('sms', id) : C.switchTo(id);
        if (!ok) return;
        try { if (C.markRead) C.markRead('sms', id, Date.now()); } catch (e) {}
        if (H.badges && typeof H.badges.refresh === 'function') { try { H.badges.refresh(); } catch (e) {} }
        if (H.pov === 'ta') { if (H.openPanel) { const root = el.closest('.phone-native') || el; H.openPanel('sms', root); } }
        else if (typeof H.openApp === 'function') H.openApp('sms');
      });
    }

    el.innerHTML =
      '<div class="sms-app">' +
        (titleEl || psmsTop ? '' : searchBtnHTML) +
        '<div class="sms-log" id="sms-log" aria-live="polite"></div>' +
        '<div class="sms-typing" id="sms-typing" hidden>' +
          '<span class="sms-typing-bubble" role="status" aria-label="正在输入"><i></i><i></i><i></i></span>' +
        '</div>' +
        '<div class="sms-emojis" id="sms-emojis" hidden>' +
          '<header class="se-head">' +
            '<button class="se-mode" type="button" id="se-mode" aria-pressed="true">发送后关闭</button>' +
            '<b>表情</b>' +
            '<button class="se-x" type="button" id="se-close" aria-label="关闭表情">×</button>' +
          '</header>' +
          '<div class="se-body">' +
            '<nav class="se-packs" id="se-packs" aria-label="表情分组"></nav>' +
            '<div class="se-main">' +
              '<div class="se-books" id="se-books" role="tablist" aria-label="字卡来源">' +
                '<button class="se-book" type="button" data-book="preset" role="tab">系统预设字卡</button>' +
                '<button class="se-book" type="button" data-book="added" role="tab">自行添加字卡</button>' +
              '</div>' +
              '<div class="se-title">' +
                '<div class="se-title-row"><b id="se-title"></b><span id="se-count"></span>' +
                  '<button class="se-style" type="button" id="se-style" aria-pressed="false">小气泡</button></div>' +
                '<div class="se-groups" id="se-groups" hidden></div>' +
              '</div>' +
              '<div class="se-grid" id="se-grid"></div>' +
              '<div class="se-gpick" id="se-gpick" hidden>' +
                '<header class="se-gpick-head">' +
                  '<b>选择分组</b>' +
                  '<button type="button" class="se-gpick-x" id="se-gpick-x" aria-label="关闭分组选择">×</button>' +
                '</header>' +
                '<div class="se-gpick-search">' +
                  '<input type="search" class="se-gpick-q" id="se-gpick-q" placeholder="搜索分组名…" autocomplete="off">' +
                '</div>' +
                '<div class="se-gpick-list" id="se-gpick-list"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="se-foot">点一下直接发送</p>' +
        '</div>' +
        '<div class="sms-quote-bar" id="sms-quote-bar" hidden>' +
          '<span class="sms-quote-label" id="sms-quote-label">引用</span>' +
          '<span class="sms-quote-pic" id="sms-quote-pic" hidden><img alt=""></span>' +
          '<span class="sms-quote-text" id="sms-quote-text"></span>' +
          '<button class="sms-quote-x" id="sms-quote-x" type="button" aria-label="取消引用">×</button>' +
        '</div>' +
        '<form class="sms-compose" id="sms-form" autocomplete="off">' +
          '<button class="sms-plus" id="sms-plus" type="button" aria-label="表情" aria-expanded="false">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>' +
          '</button>' +
          '<button class="sms-poke" id="sms-poke" type="button" aria-label="拍一拍" title="拍一拍">' + POKE_IC + '</button>' +
          '<input class="sms-input" id="sms-text" type="search" maxlength="200" enterkeyhint="send" placeholder="iMessage">' +
          '<button class="sms-send" type="submit" aria-label="发送" disabled>' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18.5V6.4M6.5 11.8 12 6.3l5.5 5.5"/></svg>' +
          '</button>' +
        '</form>' +
      '</div>';
    /* 绑在每次重建的 .sms-app 上，不绑在常驻的 #panel-body，避免反复打开短信页累积 pointerdown 监听 */
    const smsRoot = el.querySelector('.sms-app');

    const log = $('#sms-log', el);
    const typing = $('#sms-typing', el);
    const form = $('#sms-form', el);
    const input = $('#sms-text', el);
    const send = form.querySelector('.sms-send');
    const sheet = $('#sms-emojis', el);
    const packsEl = $('#se-packs', el);
    const gridEl = $('#se-grid', el);
    const seTitle = $('#se-title', el);
    const seCount = $('#se-count', el);
    const seGroups = $('#se-groups', el);
    const seGpick = $('#se-gpick', el);
    const seGpickList = $('#se-gpick-list', el);
    const seGpickQ = $('#se-gpick-q', el);
    const seMode = $('#se-mode', el);
    const seStyle = $('#se-style', el);
    const seBooks = $('#se-books', el);
    const plus = $('#sms-plus', el);
    const quoteBar = $('#sms-quote-bar', el);
    const quoteLabel = $('#sms-quote-label', el);
    const quotePic = $('#sms-quote-pic', el);
    const quotePicImg = quotePic ? quotePic.querySelector('img') : null;
    const quoteText = $('#sms-quote-text', el);
    const quoteX = $('#sms-quote-x', el);
    let pendingQuote = null;
    function setQuote(m){
      if(!m) return;
      const txt = smsMsgText(m);
      const media = smsQuoteMedia(m);
      if(!txt && !media){ if(H.toast) H.toast('这条没有可引用的文字'); return; }
      pendingQuote = { from: m.from, viaPhone: !!m.viaPhone, fwdVia: m.fwdVia || '', text: txt.slice(0, 90) };
      if(media){ pendingQuote.kind = 'image'; pendingQuote.img = media.img; if(media.sticker) pendingQuote.sticker = 1; }
      let who;
      if(pendingQuote.viaPhone || pendingQuote.fwdVia){
        const real = pendingQuote.viaPhone
          ? viaRealName(m, pendingQuote.from === 'me' ? (c.name || '联系人') : (c.me || '用户'))
          : (pendingQuote.fwdVia === 'contact' ? (c.name || '联系人') : (c.me || '用户'));
        who = real;
        if(quoteLabel){
          quoteLabel.textContent = '引用 ' + real;
          const badge = document.createElement('i');
          badge.className = 'via-mark qb-via';
          badge.appendChild(document.createTextNode('由 '));
          const b = document.createElement('b');
          b.textContent = real;
          badge.appendChild(b);
          badge.appendChild(document.createTextNode(' 发送'));
          quoteLabel.appendChild(badge);
        }
      } else {
        const mine = POV ? m.from === 'them' : m.from === 'me';
        who = mine ? '你' : (POV ? (c.me || '用户') : (c.name || '联系人'));
        if(quoteLabel) quoteLabel.textContent = '引用 ' + who;
      }
      if(quoteText) quoteText.textContent = pendingQuote.text || '';
      if(quotePic && quotePicImg){
        const src = media ? smsQuoteRefSrc(media.img) : '';
        if(media && media.img){
          quotePic.classList.toggle('sticker', !!media.sticker);
          quotePicImg.alt = media.sticker ? '表情包' : '图片';
          if(src){
            quotePicImg.src = src;
            quotePic.hidden = false;
          } else {
            quotePic.hidden = true;
            quotePicImg.removeAttribute('src');
            const qImg = media.img;
            smsResolveQuoteRef(qImg, function(v){
              if(!v || !pendingQuote || pendingQuote.img !== qImg) return;
              quotePicImg.src = v;
              quotePic.hidden = false;
            });
          }
        } else {
          quotePic.hidden = true;
          quotePic.classList.remove('sticker');
          quotePicImg.removeAttribute('src');
        }
      }
      if(quoteBar) quoteBar.hidden = false;
      if(input) input.focus();
    }
    function clearQuote(){
      pendingQuote = null;
      if(quoteBar) quoteBar.hidden = true;
      if(quoteText) quoteText.textContent = '';
      if(quotePic) quotePic.hidden = true;
      if(quotePicImg) quotePicImg.removeAttribute('src');
    }
    if(quoteX) quoteX.addEventListener('click', clearQuote);
    let emojiCats = [];
    let emojiFlat = [];
    let emojiActive = 0;
    let emojiGroup = 'all';
    let emojiBook = 'preset';
    let emojiAutoClose = true;
    let emojiBig = false;
    /* 大表情库分块挂载 + 图片进视口才取（上千张时不再一次读爆 IndexedDB） */
    const EMOJI_CHUNK = 72;
    let emojiEntries = [];
    let emojiRenderPos = 0;
    let emojiGridIO = null;

    function readEmojiAutoClose() {
      try {
        const st = window.Y && window.Y.store;
        const p = st && st.prefs ? (st.prefs() || {}) : {};
        return p.stkAutoClose !== false && p.stkAutoClose !== 0;
      } catch (e) { return true; }
    }
    function saveEmojiAutoClose(on) {
      try {
        const st = window.Y && window.Y.store;
        if (!st || !st.savePrefs) return;
        const p = st.prefs() || {};
        p.stkAutoClose = on ? 1 : 0;
        st.savePrefs(p);
      } catch (e) {}
    }
    function updateEmojiMode() {
      if (!seMode) return;
      seMode.textContent = emojiAutoClose ? '发送后关闭' : '发送后保持';
      seMode.classList.toggle('on', emojiAutoClose);
      seMode.setAttribute('aria-pressed', emojiAutoClose ? 'true' : 'false');
      seMode.setAttribute('aria-label', emojiAutoClose
        ? '发送后自动关闭面板，点击切换为保持打开'
        : '发送后保持面板打开手动关闭，点击切换为自动关闭');
      seMode.title = emojiAutoClose ? '发送后关闭面板（点击切换为保持打开）' : '发送后保持面板打开（点击切换为自动关闭）';
    }

    /* 发送样式偏好（小气泡 / 大透明 emoji）：和聊天页共用 yanio.prefs.v1 的 emojiBig */
    function readEmojiBig() {
      try {
        const st = window.Y && window.Y.store;
        const p = st && st.prefs ? (st.prefs() || {}) : {};
        return !!p.emojiBig;
      } catch (e) { return false; }
    }
    function saveEmojiBig(on) {
      try {
        const st = window.Y && window.Y.store;
        if (!st || !st.savePrefs) return;
        const p = st.prefs() || {};
        if (on) p.emojiBig = 1;
        else delete p.emojiBig;
        st.savePrefs(p);
      } catch (e) {}
    }
    /* 表情面板上次停留的位置：三端共用 yanio.stk.v1（不挤占 prefs，互不覆盖）
       字段：字卡来源 book / 分类 cat / 分组 group / 分组卡片指纹 groupKeys / 网格滚动 scroll */
    const STK_POS_KEY = 'yanio.stk.v1';
    let emojiPosTimer = 0;
    /* 每个「字卡来源 + 分类」各自记住上次的分组与滚动，切回来仍在原 tag */
    let emojiPosCats = {};
    function emojiCatPosKey(book, catKey) {
      return (book === 'added' ? 'added' : 'preset') + ':' + String(catKey || '');
    }
    function readEmojiSaveCats(saved) {
      return (saved && saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
    }
    /* 本地存储不可用时（禁用 / 无痕 / 配额满）用本次会话内存兜底，至少面板重开不丢位置 */
    let emojiPosMem = null, emojiPosMemDirty = false, emojiPosWarned = false;
    function warnEmojiPosFail() {
      if (emojiPosWarned) return;
      emojiPosWarned = true;
      try {
        if (window.Y && Y.util && Y.util.saveFail) Y.util.saveFail('本地存储不可用，表情面板位置只在本次打开内记住');
        else console.warn('[yanio] 本地存储不可用，表情面板位置只在本次打开内记住');
      } catch (e) {}
    }
    function readEmojiPos() {
      if (!emojiPosMemDirty || !emojiPosMem) {
        try {
          const raw = localStorage.getItem(STK_POS_KEY);
          if (raw) {
            const d = JSON.parse(raw);
            if (d && typeof d === 'object') { emojiPosMem = d; emojiPosMemDirty = false; return d; }
          }
        } catch (e) {}
      }
      if (emojiPosMem) return emojiPosMem;
      /* 旧版曾记在 prefs.stkPos，读到就顺手沿用 */
      try {
        const st = window.Y && window.Y.store;
        const legacy = st && st.prefs ? ((st.prefs() || {}).stkPos) : null;
        if (legacy && typeof legacy === 'object') {
          if (legacy.book || legacy.cat || legacy.group) return legacy;
          const pick = legacy.sms || legacy.chat || legacy.dm;
          if (pick && typeof pick === 'object') return pick;
        }
      } catch (e) {}
      return {};
    }
    function emojiItemSig(it) {
      return String((it && it.src) || '') + '|' + String((it && it.text) || '');
    }
    function emojiCurrentGroupKeys() {
      const cat = emojiCats[emojiActive];
      const groups = emojiGroupsOf(cat);
      if (!cat || emojiGroup === 'all') return [];
      const g = groups.filter(function (x) { return x.name === emojiGroup; })[0];
      return g ? g.items.slice(0, 20).map(emojiItemSig) : [];
    }
    /* 分组改名后按组内卡片指纹找回；真删掉了才回退「全部」 */
    function resolveEmojiGroup(groups, saved) {
      const want = saved && saved.group ? String(saved.group) : 'all';
      if (want === 'all') return { name: 'all', ok: true };
      if (groups.some(function (g) { return g.name === want; })) return { name: want, ok: true };
      const sig = saved && Array.isArray(saved.groupKeys) ? saved.groupKeys : [];
      if (sig.length) {
        let best = '', bestHit = 0;
        groups.forEach(function (g) {
          const keys = {};
          g.items.forEach(function (it) { keys[emojiItemSig(it)] = 1; });
          let hit = 0;
          sig.forEach(function (k) { if (keys[k]) hit++; });
          if (hit > bestHit) { bestHit = hit; best = g.name; }
        });
        if (best && bestHit > 0) return { name: best, ok: true };
      }
      return { name: 'all', ok: false };
    }
    function saveEmojiPos() {
      const cat = emojiCats[emojiActive];
      const cur = {
        group: emojiGroup,
        groupKeys: emojiCurrentGroupKeys(),
        scroll: gridEl ? Math.max(0, Math.round(gridEl.scrollTop || 0)) : 0
      };
      if (cat) emojiPosCats[emojiCatPosKey(emojiBook, cat.key)] = cur;
      const state = {
        book: emojiBook,
        cat: (cat && cat.key) || '',
        group: cur.group,
        groupKeys: cur.groupKeys,
        scroll: cur.scroll,
        cats: emojiPosCats
      };
      emojiPosMem = state;
      try {
        localStorage.setItem(STK_POS_KEY, JSON.stringify(state));
        emojiPosMemDirty = false;
      } catch (e) {
        emojiPosMemDirty = true;
        warnEmojiPosFail();
      }
    }
    function scheduleSaveEmojiPos() {
      clearTimeout(emojiPosTimer);
      emojiPosTimer = setTimeout(function () { emojiPosTimer = 0; saveEmojiPos(); }, 140);
    }
    function emojiImgLoad(img) {
      if (!img || img.dataset.loading === '1') return;
      img.dataset.loading = '1';
      const ref = img.dataset.ref;
      if (!ref) return;
      const fast = emojiSrc(ref);
      if (fast) { img.src = fast; img.removeAttribute('data-ref'); return; }
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (!m || !m.getRaw) return;
      let name = ref;
      try { name = m.nameFrom ? m.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
      m.getRaw(name).then(function (v) {
        if (v && img.isConnected) { img.src = v; img.removeAttribute('data-ref'); }
      }, function () {});
    }
    function watchEmojiImgs(imgs) {
      if (!imgs || !imgs.length) return;
      if (typeof IntersectionObserver === 'undefined') {
        Array.prototype.forEach.call(imgs, emojiImgLoad);
        return;
      }
      if (!emojiGridIO) {
        emojiGridIO = new IntersectionObserver(function (list) {
          list.forEach(function (en) {
            if (!en.isIntersecting) return;
            emojiGridIO.unobserve(en.target);
            emojiImgLoad(en.target);
          });
        }, { root: gridEl, rootMargin: '240px 0px' });
      }
      Array.prototype.forEach.call(imgs, function (img) {
        if (img && img.getAttribute('data-ref')) emojiGridIO.observe(img);
      });
    }
    function resetEmojiGridIO() {
      if (emojiGridIO) { try { emojiGridIO.disconnect(); } catch (e) {} emojiGridIO = null; }
    }
    function appendEmojiChunk() {
      if (!gridEl || emojiRenderPos >= emojiEntries.length) return;
      const end = Math.min(emojiEntries.length, emojiRenderPos + EMOJI_CHUNK);
      let html = '';
      for (let k = emojiRenderPos; k < end; k++) {
        const e = emojiEntries[k];
        if (e.title) {
          html += '<div class="se-gtitle"><b>' + esc(e.name) + '</b><span>' + e.count + '</span></div>';
          continue;
        }
        const it = e.it, i = e.i;
        let inner = '';
        if (it.src) {
          const ref = String(it.src);
          inner = /^mref:/.test(ref)
            ? '<img data-ref="' + esc(ref) + '" alt="" loading="lazy">'
            : '<img src="' + esc(ref) + '" alt="" loading="lazy">';
        } else {
          const txt = String(it.text || '');
          const cls = it.kind === 'text' ? ' kao' : (txt.length > 2 && !/^\p{Extended_Pictographic}/u.test(txt) ? ' small' : '');
          inner = '<span class="se-txt' + cls + '">' + esc(txt) + '</span>';
        }
        html += '<button type="button" class="se-item" data-i="' + i + '" aria-label="发送表情">' + inner + '</button>';
      }
      emojiRenderPos = end;
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const imgs = tmp.querySelectorAll('img[data-ref]');
      while (tmp.firstChild) gridEl.appendChild(tmp.firstChild);
      watchEmojiImgs(imgs);
      if (gridEl.clientHeight > 0 && gridEl.scrollHeight <= gridEl.clientHeight + 40 && emojiRenderPos < emojiEntries.length) appendEmojiChunk();
    }
    function maybeEmojiMore() {
      if (!gridEl || !gridEl.clientHeight || emojiRenderPos >= emojiEntries.length) return;
      if (gridEl.scrollHeight - gridEl.scrollTop - gridEl.clientHeight < 520) appendEmojiChunk();
    }
    function ensureEmojiRenderedTo(y) {
      if (!gridEl || !gridEl.clientHeight) return;
      let guard = 0;
      while (gridEl.scrollHeight < y + gridEl.clientHeight && emojiRenderPos < emojiEntries.length && guard++ < 80) appendEmojiChunk();
    }
    function restoreEmojiScroll(v) {
      if (!gridEl || !(v > 0)) return;
      ensureEmojiRenderedTo(v);
      gridEl.scrollTop = v;
      requestAnimationFrame(function () {
        if (!gridEl) return;
        ensureEmojiRenderedTo(v);
        gridEl.scrollTop = v;
      });
    }
    /* 切到某分类后，按该分类上次记住的 tag 恢复分组；没有记录就回「全部」 */
    function restoreEmojiCatPos(cat) {
      if (!cat) { emojiGroup = 'all'; return null; }
      const entry = emojiPosCats[emojiCatPosKey(emojiBook, cat.key)];
      if (!entry || typeof entry !== 'object') { emojiGroup = 'all'; return null; }
      const gr = resolveEmojiGroup(emojiGroupsOf(cat), entry);
      emojiGroup = gr.name;
      return gr.ok ? entry : null;
    }
    function updateEmojiStyle() {
      if (!seStyle) return;
      seStyle.textContent = emojiBig ? '大表情' : '小气泡';
      seStyle.classList.toggle('on', emojiBig);
      seStyle.setAttribute('aria-pressed', emojiBig ? 'true' : 'false');
      seStyle.setAttribute('aria-label', emojiBig
        ? '发送样式：大透明表情，点击切换为小气泡'
        : '发送样式：小气泡，点击切换为大透明表情');
      seStyle.title = emojiBig ? '当前：大透明表情（点击切回小气泡）' : '当前：小气泡（点击切换大透明表情）';
    }

    function syncSend() { send.disabled = !input.value.trim(); }

    /* 和聊天页「表情」同源：四类分类 + 字卡库导入的表情包/emoji/颜文字/图片 */
    function buildEmojiCats() {
      const cats = EMOJI_CATS.map(function (c) {
        return { key: c.key, name: c.name, kind: c.kind, groups: [], count: 0 };
      });
      const byKey = {};
      cats.forEach(function (c) { byKey[c.key] = c; });

      const seenGroups = {};
      function add(cat, group, item) {
        if (!cat || !item || (!item.text && !item.src)) return;
        const name = String(group || '').trim() || '未分组';
        let bag = null;
        for (let i = 0; i < cat.groups.length; i++) {
          if (cat.groups[i].name === name) { bag = cat.groups[i]; break; }
        }
        if (!bag) { bag = { name: name, items: [] }; cat.groups.push(bag); }
        const key = (item.src || '') + '|' + (item.text || '');
        const sk = cat.key + '\n' + name;
        const seen = seenGroups[sk] || (seenGroups[sk] = new Set());
        if (seen.has(key)) return;
        seen.add(key);
        bag.items.push(item);
        cat.count++;
      }

      const c = contact();
      const M = window.Y && window.Y.materials;
      if (M && M.pool) {
        try { if (M.invalidate) M.invalidate(); } catch (e) {}
        EMOJI_CATS.forEach(function (cat) {
          let cards = [];
          try { cards = M.pool(c.id, cat.path, emojiBook) || []; } catch (e) { cards = []; }
          cards.forEach(function (card) {
            if (!card) return;
            const text = String(card.text || card.title || card.name || '').trim();
            const src = String(card.src || '').trim();
            if (!text && !src) return;
            add(byKey[cat.key], card.group, {
              kind: src ? 'image' : cat.kind,
              src: src,
              text: text || (src ? '表情包' : '')
            });
          });
        });
      }
      return cats;
    }

    function emojiEmpty(key) {
      if (key === 'sticker') {
        return '<div class="se-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」，选「表情包」上传图片，这里就会出现。</span></div>';
      }
      if (key === 'image') {
        return '<div class="se-empty"><b>还没有图片</b><span>在字卡库「图片」分类里加的字卡，会出现在这里。</span></div>';
      }
      if (key === 'kao') {
        return '<div class="se-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里加一张，就会出现在这里。</span></div>';
      }
      return '<div class="se-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里加一个 emoji，就会出现在这里。</span></div>';
    }

    /* 默认打开 emoji 分类；没有 emoji 时退回第一个有内容的分类 */
    function emojiDefaultCat() {
      for (let i = 0; i < emojiCats.length; i++) {
        if (emojiCats[i].key === 'emoji' && emojiCats[i].count) return i;
      }
      for (let i = 0; i < emojiCats.length; i++) {
        if (emojiCats[i].count) return i;
      }
      return 0;
    }

    function emojiGroupsOf(cat) {
      return cat ? cat.groups.filter(function (g) { return g.items.length; }) : [];
    }
    function renderEmojiGroups(cat, groups) {
      if (!seGroups) return;
      if (!groups.length) {
        seGroups.hidden = true;
        seGroups.innerHTML = '';
        return;
      }
      seGroups.hidden = false;
      function chip(name, label, count) {
        return '<button type="button" class="se-gchip' + (emojiGroup === name ? ' on' : '') +
          '" data-gname="' + esc(name) + '">' + esc(label) + ' · ' + count + '</button>';
      }
      let html;
      if (groups.length > 8) {
        html = chip('all', '全部', cat.count);
        if (emojiGroup !== 'all') {
          const cur = groups.filter(function (g) { return g.name === emojiGroup; })[0];
          if (cur) html += chip(cur.name, cur.name, cur.items.length);
        }
        html += '<button type="button" class="se-gchip se-gmore" data-gpick-open="1">选分组 · ' + groups.length + '</button>';
      } else {
        html = chip('all', '全部', cat.count) + groups.map(function (g) {
          return chip(g.name, g.name, g.items.length);
        }).join('');
      }
      seGroups.innerHTML = html;
    }
    function emojiGpickRows(q) {
      const cat = emojiCats[emojiActive];
      if (!cat) return '';
      const groups = emojiGroupsOf(cat);
      const norm = String(q || '').trim().toLowerCase();
      const rows = [{ name: 'all', label: '全部', count: cat.count }].concat(groups.map(function (g) {
        return { name: g.name, label: g.name, count: g.items.length };
      })).filter(function (x) {
        return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
      });
      if (!rows.length) return '<div class="se-gempty">没有匹配的分组</div>';
      return rows.map(function (x) {
        return '<button type="button" class="se-grow' + (emojiGroup === x.name ? ' on' : '') +
          '" data-gpick-set="' + esc(x.name) + '">' +
          '<span class="se-grow-nm">' + esc(x.label) + '</span>' +
          '<span class="se-grow-ct">' + x.count + ' 张</span></button>';
      }).join('');
    }
    function paintEmojiGpick(q) {
      if (seGpickList) seGpickList.innerHTML = emojiGpickRows(q);
    }
    function openEmojiGpick() {
      const cat = emojiCats[emojiActive];
      if (!cat || !seGpick) return;
      seGpickQ.value = '';
      paintEmojiGpick('');
      seGpick.hidden = false;
    }
    function closeEmojiGpick() {
      if (!seGpick) return;
      seGpick.hidden = true;
      if (seGpickQ) seGpickQ.value = '';
    }

    function paintEmojiBooks() {
      if (!seBooks) return;
      Array.prototype.forEach.call(seBooks.querySelectorAll('[data-book]'), function (b) {
        const on = b.dataset.book === emojiBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    function drawEmoji() {
      const cat = emojiCats[emojiActive];
      paintEmojiBooks();
      packsEl.innerHTML = emojiCats.map(function (c, i) {
        return '<button type="button" class="se-pack' + (i === emojiActive ? ' on' : '') + '" data-pack="' + i + '">' +
          '<b>' + esc(c.name) + '</b><span>' + c.count + '</span></button>';
      }).join('');

      emojiFlat = [];
      emojiEntries = [];
      emojiRenderPos = 0;
      resetEmojiGridIO();
      if (seStyle) seStyle.hidden = true;
      if (!cat) {
        seTitle.textContent = '表情';
        seCount.textContent = '';
        if (seGroups) { seGroups.hidden = true; seGroups.innerHTML = ''; }
        gridEl.innerHTML = '<div class="se-empty"><b>还没有表情</b><span>去桌面「字卡库」上传表情包，这里就会显示。</span></div>';
        return;
      }
      const groups = emojiGroupsOf(cat);
      if (emojiGroup !== 'all' && !groups.some(function (g) { return g.name === emojiGroup; })) emojiGroup = 'all';
      seTitle.textContent = cat.name;
      seCount.textContent = cat.count + ' 张';
      renderEmojiGroups(cat, groups);
      /* 只有当前分类里真的有 emoji 才显示「小气泡 / 大表情」切换（和聊天页同一口径） */
      if (seStyle) {
        const hasEmoji = cat.groups.some(function (g) {
          return g.items.some(function (it) {
            return !it.src && (it.kind === 'emoji' || it.kind === 'sticker');
          });
        });
        seStyle.hidden = !(hasEmoji && cat.count > 0);
      }
      updateEmojiStyle();
      if (!cat.count) {
        gridEl.innerHTML = emojiEmpty(cat.key);
        return;
      }

      const shown = emojiGroup === 'all' ? groups : groups.filter(function (g) { return g.name === emojiGroup; });
      const showGroup = emojiGroup === 'all' && groups.length > 1;
      shown.forEach(function (g) {
        if (showGroup) emojiEntries.push({ title: true, name: g.name, count: g.items.length });
        g.items.forEach(function (it) {
          const i = emojiFlat.length;
          emojiFlat.push(it);
          emojiEntries.push({ it: it, i: i });
        });
      });
      gridEl.innerHTML = '';
      appendEmojiChunk();
      gridEl.scrollTop = 0;
    }

    function emojiSrc(ref) {
      if (!ref) return '';
      if (!/^mref:/.test(ref)) return ref;
      const m = window.Y && window.Y.store && window.Y.store.media;
      try { if (m && m.src) return m.src(ref) || ''; } catch (e) {}
      return '';
    }

    function hideEmoji() {
      clearTimeout(emojiPosTimer);
      emojiPosTimer = 0;
      if (!sheet.hidden) saveEmojiPos();
      closeEmojiGpick();
      sheet.hidden = true;
      plus.classList.remove('open');
      plus.setAttribute('aria-expanded', 'false');
    }

    function openEmoji(on) {
      if (!on) { hideEmoji(); input.focus(); return; }
      sheet.hidden = false;
      plus.classList.add('open');
      plus.setAttribute('aria-expanded', 'true');
      input.blur();
      const saved = readEmojiPos();
      emojiBook = saved.book === 'added' ? 'added' : 'preset';
      emojiPosCats = readEmojiSaveCats(saved);
      emojiCats = buildEmojiCats();
      const catKey = String(saved.cat || '');
      let ci = -1;
      if (catKey) {
        for (let i = 0; i < emojiCats.length; i++) {
          if (emojiCats[i].key === catKey) { ci = i; break; }
        }
      }
      /* 空分类（字卡被删光）不再停在空页，回退到第一个有内容的分类 */
      const catMatched = ci >= 0 && emojiCats[ci].count > 0;
      emojiActive = catMatched ? ci : emojiDefaultCat();
      const curCat = emojiCats[emojiActive];
      const savedEntry = curCat ? emojiPosCats[emojiCatPosKey(emojiBook, curCat.key)] : null;
      const posSrc = savedEntry || (catMatched ? saved : null);
      const gr = resolveEmojiGroup(emojiGroupsOf(curCat), posSrc || {});
      emojiGroup = gr.name;
      emojiAutoClose = readEmojiAutoClose();
      emojiBig = readEmojiBig();
      updateEmojiMode();
      updateEmojiStyle();
      closeEmojiGpick();
      drawEmoji();
      if (posSrc && gr.ok) restoreEmojiScroll(Number(posSrc.scroll) || 0);
      saveEmojiPos();
      if (active) active.forceBottom = true;
      requestAnimationFrame(paintActive);
    }

    function sendEmoji(item) {
      if (!item) return;
      const th = liveT();
      if (item.src) {
        const im = { from: POV ? 'them' : 'me', kind: 'image', img: item.src, text: item.text || '表情包', at: Date.now() };
        if (POV) im.viaPhone = 1;
        th.msgs.push(im);
        H.save();
        if (!POV && H.social && H.social.onUserMessage) {
          try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
        }
        if (active) active.forceBottom = true;
        paintActive();
        if (!POV) {
          if (H.relay && H.relay.autoSms) {
            try { H.relay.autoSms('短信', { kind: 'image', img: item.src, text: im.text }, contact().id); } catch (e) {}
          }
          replyTo('表情', th);
        }
        return;
      }
      const text = String(item.text || '').trim();
      if (!text) return;
      /* 小气泡＝普通文字消息（和以前一样）；大表情＝kind:'emoji' + big，渲染成不带气泡的大表情。
         只有 emoji / 纯文字表情包卡受切换影响，颜文字等普通字卡保持原样。 */
      const msg = { from: POV ? 'them' : 'me', text: text, at: Date.now() };
      if (POV) msg.viaPhone = 1;
      if (emojiBig && (item.kind === 'emoji' || item.kind === 'sticker')) { msg.kind = 'emoji'; msg.big = 1; }
      th.msgs.push(msg);
      H.save();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (!POV) {
        if (H.relay && H.relay.autoSms) {
          try { H.relay.autoSms('短信', { kind: msg.kind === 'emoji' ? 'emoji' : 'text', text: msg.text, big: msg.big }, contact().id); } catch (e) {}
        }
        replyTo(text, th);
      }
    }

    let stkMenu = null;
    function closeStkMenu() {
      if (stkMenu) { stkMenu.remove(); stkMenu = null; }
      document.removeEventListener('pointerdown', onMenuDown, true);
    }
    function onMenuDown(e) {
      if (stkMenu && !e.target.closest('.stk-menu')) closeStkMenu();
    }

    /* 长按 / 右键短信气泡：转发到聊天 */
    let fwdMenu = null;
    function closeFwdMenu() {
      if (fwdMenu) { fwdMenu.remove(); fwdMenu = null; }
      document.removeEventListener('pointerdown', onFwdDown, true);
    }
    function onFwdDown(e) {
      if (fwdMenu && !fwdMenu.contains(e.target)) closeFwdMenu();
    }
    function openFwdMenu(bub, x, y) {
      const row = bub && bub.closest('.sms-row');
      const m = row && active && active.msgs && active.msgs[Number(row.dataset.i)];
      if (!m) return;
      /* 长按菜单弹出来了：松手别顺手把链接卡点开 */
      if (window.Y && window.Y.links) window.Y.links.mute(600);
      closeFwdMenu();
      closeStkMenu();
      fwdMenu = document.createElement('div');
      fwdMenu.className = 'stk-menu sms-act-menu';
      const addBtn = function (label, fn) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          closeFwdMenu();
          fn();
        });
        fwdMenu.appendChild(btn);
        return btn;
      };
      const bodyText = smsMsgText(m);
      if ((!row || !row.classList.contains('me') || (window.YanioVoiceUI && YanioVoiceUI.allowMine && YanioVoiceUI.allowMine())) &&
          window.YanioVoiceUI && YanioVoiceUI.enabled() && YanioVoiceUI.speakable(m.text || '') &&
          !(YanioVoiceUI.btnOn && YanioVoiceUI.btnOn())) {
        addBtn('朗读', function () { YanioVoiceUI.speak(m.text || ''); });
      }
      addBtn('引用', function () { setQuote(m); });
      addBtn('复制', function () { copyText(bodyText); });
      addBtn(favOn(m, POV) ? '取消收藏' : '收藏', function () {
        const on = toggleFav(m, POV);
        H.save();
        if (H.toast) H.toast(on ? '已收藏' : '已取消收藏');
        if (active && active.thread) paintActive(true);
      });
      addBtn('转发到聊天', function () {
        if (H.forwardToChat) {
          /* 带原始类型的整条消息：图片 / GIF / 表情包到聊天里还是原生内容 */
          if (H.forwardToChat(m, '短信')) H.toast('已转发到聊天');
          else H.toast('这条内容转发不了');
        } else H.toast('转发失败');
      });
      el.appendChild(fwdMenu);
      const box = el.getBoundingClientRect();
      const w = fwdMenu.offsetWidth, h = fwdMenu.offsetHeight;
      const left = Math.max(8, Math.min(box.width - w - 8, x - box.left - w / 2));
      let top = y - box.top - h - 8;
      if (top < 8) top = y - box.top + 12;
      top = Math.max(8, Math.min(top, box.height - h - 8));
      fwdMenu.style.left = left + 'px';
      fwdMenu.style.top = top + 'px';
      setTimeout(function () { document.addEventListener('pointerdown', onFwdDown, true); }, 0);
    }

    let fwdPress = null;
    function fwdCancel() {
      if (fwdPress) { clearTimeout(fwdPress.timer); fwdPress = null; }
      window.removeEventListener('pointermove', fwdMove);
      window.removeEventListener('pointerup', fwdCancel);
    }
    function fwdMove(e) {
      if (!fwdPress) return;
      if (Math.abs(e.clientX - fwdPress.x) > 8 || Math.abs(e.clientY - fwdPress.y) > 8) fwdCancel();
    }
    log.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      const bub = e.target.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img');
      if (!bub || e.target.closest('.sms-bubstk')) return;
      fwdCancel();
      fwdPress = {
        x: e.clientX, y: e.clientY,
        timer: setTimeout(function () {
          const p = fwdPress;
          fwdPress = null;
          if (p) openFwdMenu(bub, p.x, p.y);
        }, 480)
      };
      window.addEventListener('pointermove', fwdMove, { passive: true });
      window.addEventListener('pointerup', fwdCancel, { once: true });
    });
    log.addEventListener('contextmenu', function (e) {
      const bub = e.target.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img');
      if (!bub) return;
      e.preventDefault();
      openFwdMenu(bub, e.clientX, e.clientY);
    });
    log.addEventListener('scroll', closeFwdMenu, { passive: true });

    /* 滚到顶：下一帧补一页更早的短信，不动当前视野 */
    let moreTimer = 0;
    log.addEventListener('scroll', function () {
      if (!active || active.log !== log) return;
      /* 用户主动上翻离开底部后，别再让异步加载的图片把视野拽回去 */
      if (active.stick && log.scrollHeight - log.scrollTop - log.clientHeight > 160) active.stick = false;
      if (moreTimer) return;
      if (Date.now() - (active && active.openedAt || 0) < 500) return;
      if (log.scrollTop > 150) return;
      moreTimer = setTimeout(function () {
        moreTimer = 0;
        if (log.isConnected && log.scrollTop < 180) loadOlderSms(active);
      }, 40);
    }, { passive: true });
    log.addEventListener('click', function (e) {
      if (e.target.closest('[data-sms-more]')) { loadOlderSms(active); return; }
      var dayHead = e.target.closest('[data-day-change]');
      if (dayHead && log.contains(dayHead)) {
        var dayKey = dayHead.dataset.day;
        var fold = !dayHead.classList.contains('is-folded');
        log.querySelectorAll('[data-day]').forEach(function (n) {
          if (n === dayHead || n.dataset.day !== dayKey || n.hasAttribute('data-day-change')) return;
          n.hidden = fold;
        });
        dayHead.classList.toggle('is-folded', fold);
        if (fold) {
          if (!dayHead.dataset.orig) dayHead.dataset.orig = dayHead.textContent;
          var cnt = log.querySelectorAll('[data-day="' + dayKey + '"]:not([data-day-change])').length;
          dayHead.textContent = dayHead.dataset.orig + ' · 已折叠 ' + cnt + ' 条';
        } else {
          dayHead.textContent = dayHead.dataset.orig || dayHead.textContent;
        }
      }
    });

    /* ---------- 短信搜索（RecordKit 时间段折叠 + 精确搜索，点击结果定位） ---------- */
    (function initSmsSearchTools(){
      if (!RK || !RK.groupsHtml) return;
      var btn = document.getElementById('sms-search-btn') || $('#sms-search-btn', el);
      if (!btn) return;
      var state = RK.createState();
      var scope = 'all';
      var built = false, sheet = null;
      var SCOPES = [['all', '全部'], ['mine', '我发的'], ['ta', 'TA 发的'], ['pic', '图片/表情'], ['fav', '收藏']];
      var AVA_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5c-4.4 0-8 2.9-8 6.5 0 1.9 1 3.6 2.6 4.8-.2 1.1-.74 2.1-1.58 2.95 1.64-.14 3.12-.7 4.3-1.6.86.24 1.77.35 2.68.35 4.4 0 8-2.9 8-6.5s-3.6-6.5-8-6.5z"/></svg>';
      function isMine(m){ return POV ? m.from === 'them' : m.from === 'me'; }
      function previewOf(m){
        var k = String(m && m.kind || '');
        var pre = k === 'poke' ? '[拍一拍] ' : /^(image|pic|gif)$/.test(k) ? '[图片] ' : k === 'sticker' ? '[表情] ' : k === 'voice' ? '[语音] ' : k === 'card' ? '[字卡] ' : '';
        var txt = String(m && m.text || '');
        if (m && m.quote && m.quote.text) txt += ' 引用：' + String(m.quote.text);
        return (pre + txt).trim() || '[短信]';
      }
      function fieldsOf(m){
        var t = Number(m && m.at) || 0;
        var mine = isMine(m);
        var kind = String(m && m.kind || 'text');
        var kw = kind === 'poke' ? '拍一拍' : /^(image|pic|gif|sticker)$/.test(kind) ? '图片 表情' : kind === 'voice' ? '语音' : '文字';
        return [previewOf(m), mine ? '我 我发的 发送' : 'TA 联系人 对方 收到', kw,
          (m && (m.fav || m.taFav || m.taSelfFav)) ? '收藏 星标' : '',
          dayText(t), hm(t), RK.dayLabel ? RK.dayLabel(t) : ''];
      }
      function allMsgs(){ return (active && Array.isArray(active.msgs)) ? active.msgs : []; }
      function baseList(){
        var arr = allMsgs().slice();
        if (scope === 'mine') arr = arr.filter(function(m){ return m && isMine(m); });
        else if (scope === 'ta') arr = arr.filter(function(m){ return m && !isMine(m); });
        else if (scope === 'pic') arr = arr.filter(function(m){ return m && /^(image|pic|gif|sticker|voice)$/.test(String(m.kind || '')); });
        else if (scope === 'fav') arr = arr.filter(function(m){ return m && (m.fav || m.taFav || m.taSelfFav); });
        return arr;
      }
      function filteredList(){
        return RK.filter(baseList(), { state: state, ts: function(m){ return Number(m && m.at) || 0; }, fields: fieldsOf }).list;
      }
      function listHtml(){
        var list = filteredList().slice().sort(function(a, b){ return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (!list.length) return '<div class="rk-empty">' + (allMsgs().length ? (RK.stateHasFilter(state) || scope !== 'all' ? '没有找到匹配的短信。' : '还没有短信。') : '还没有短信。') + '</div>';
        var parsed = RK.parseQuery(state.query);
        var shown = list.slice(0, 200);
        var groups = RK.groups(shown, { ts: function(m){ return Number(m.at) || 0; }, state: state, sort: false });
        var html = RK.groupsHtml(groups, {
          state: state,
          dayItemsClass: 'sms-search-items',
          renderItem: function(m){
            var idx = allMsgs().indexOf(m);
            var t = Number(m.at) || 0;
            var who = isMine(m) ? '我' : 'TA';
            var snip = previewOf(m);
            if (snip.length > 180) snip = snip.slice(0, 180) + '…';
            return '<button type="button" class="sms-search-hit" data-sms-hit="' + idx + '">' +
              '<span class="sms-search-ava ' + (isMine(m) ? 'me' : 'them') + '" aria-hidden="true">' + AVA_IC + '</span>' +
              '<span class="sms-search-main">' +
                '<span class="sms-search-hit-top"><b>' + who + '</b><time>' + esc(dayText(t) + ' ' + hm(t)) + '</time></span>' +
                '<span class="sms-search-text">' + (parsed ? RK.highlight(snip, parsed) : esc(snip)) + '</span>' +
              '</span>' +
            '</button>';
          }
        });
        if (list.length > 200) html += '<p class="sms-search-note">只显示前 200 条，共 ' + list.length + ' 条匹配。</p>';
        return html;
      }
      function updateScopes(){
        if (!sheet) return;
        sheet.querySelectorAll('[data-sms-scope]').forEach(function(b){
          b.classList.toggle('on', b.dataset.smsScope === scope);
        });
      }
      function refreshSearch(){
        if (!sheet) return;
        var box = sheet.querySelector('#smsSearchList');
        if (box) box.innerHTML = listHtml();
        var cnt = sheet.querySelector('[data-rk-count]');
        if (cnt) cnt.textContent = RK.countText(filteredList().length, allMsgs().length, RK.stateHasFilter(state) || scope !== 'all');
      }
      function closeSearch(){
        if (sheet) sheet.hidden = true;
      }
      function jumpToSms(idx){
        closeSearch();
        var a = active;
        if (!a || !a.log) return;
        var guard = 0;
        while (idx < a.from && a.from > 0 && guard++ < 200) loadOlderSms(a);
        var rows = a.log.querySelectorAll('[data-i="' + Number(idx) + '"]');
        var elx = rows[0];
        if (!elx) return;
        if (elx.hidden) {
          var dk = elx.getAttribute('data-day');
          var head = dk ? a.log.querySelector('[data-day-change][data-day="' + dk + '"]') : null;
          if (head) head.click();
        }
        try { elx.scrollIntoView({ block: 'center' }); } catch (e) {}
        elx.classList.add('rk-jump-hit');
        setTimeout(function(){ try { elx.classList.remove('rk-jump-hit'); } catch (e) {} }, 1600);
      }
      function ensureSheet(){
        if (built) return;
        built = true;
        sheet = document.createElement('section');
        sheet.className = 'sms-search';
        sheet.id = 'smsSearchSheet';
        sheet.hidden = true;
        sheet.setAttribute('role', 'dialog');
        sheet.setAttribute('aria-modal', 'true');
        sheet.setAttribute('aria-label', '搜索短信');
        sheet.innerHTML =
          '<header class="sms-search-top">' +
            '<label class="sms-search-field">' +
              '<svg class="sms-search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg>' +
              '<input class="sms-search-q" id="sms-q" data-rk-q type="search" autocomplete="off" spellcheck="false" placeholder="搜索短信" aria-label="搜索短信">' +
              '<button type="button" class="sms-search-clear" data-rk-clear aria-label="清除搜索" hidden>×</button>' +
            '</label>' +
            '<button type="button" class="sms-search-cancel" data-sms-search-close>取消</button>' +
          '</header>' +
          '<div class="sms-search-scopes" role="group" aria-label="搜索范围">' +
            SCOPES.map(function(s){ return '<button type="button" data-sms-scope="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
          '</div>' +
          '<div class="sms-search-tools">' +
            '<span class="sms-search-count" data-rk-count></span>' +
            '<span class="sms-search-fold">' +
              '<button type="button" data-rk-openall>展开全部</button>' +
              '<button type="button" data-rk-closeall>收起全部</button>' +
            '</span>' +
            '<span class="sms-search-dates">' +
              '<label><i>从</i><input type="date" data-rk-from aria-label="开始日期"></label>' +
              '<label><i>到</i><input type="date" data-rk-to aria-label="结束日期"></label>' +
              '<button type="button" class="sms-search-reset" data-rk-reset>重置筛选</button>' +
            '</span>' +
          '</div>' +
          '<div id="smsSearchList" class="sms-search-list"></div>';
        smsRoot.appendChild(sheet);
        RK.bind(sheet, { state: state, onChange: refreshSearch });
        sheet.addEventListener('click', function(e){
          if (e.target.closest('[data-sms-search-close]')) { closeSearch(); return; }
          var sc = e.target.closest('[data-sms-scope]');
          if (sc) { scope = sc.dataset.smsScope || 'all'; updateScopes(); refreshSearch(); return; }
          var hit = e.target.closest('[data-sms-hit]');
          if (hit) { jumpToSms(Number(hit.dataset.smsHit)); }
        });
      }
      btn.addEventListener('click', function(e){
        e.preventDefault();
        e.stopPropagation();
        if (typeof openEmoji === 'function') openEmoji(false);
        ensureSheet();
        updateScopes();
        refreshSearch();
        sheet.hidden = false;
        setTimeout(function(){ var i = sheet && sheet.querySelector('[data-rk-q]'); if (i) { try { i.focus(); } catch (e) {} } }, 30);
      });
      smsRoot.addEventListener('keydown', function(e){
        if (e.key === 'Escape' && sheet && !sheet.hidden) {
          e.preventDefault();
          e.stopPropagation();
          closeSearch();
        }
      });
    })();

    input.addEventListener('input', syncSend);
    syncSend();
    active = { el: el, log: log, typing: typing, thread: t, c: c, forceBottom: true, from: null, openedAt: Date.now() };
    paintActive();
    syncTyping();

    plus.addEventListener('click', function () { openEmoji(sheet.hidden); });
    /* 拍一拍：短信没有联系人头像可点，用输入栏矢量「拍」键打开共用浮层 */
    const pokeBtn = $('#sms-poke', el);
    if (pokeBtn) pokeBtn.addEventListener('click', function () {
      if (H.openPoke) {
        openEmoji(false);
        const cc = contact();
        H.openPoke({
          skin: 'sms',
          me: POV ? (cc.name || '联系人') : (cc.me || '用户'),
          peer: POV ? (cc.me || '用户') : (cc.name || '联系人'),
          send: function (action, fmt, tpl) { sendPokeMsg(action, fmt, tpl, t); }
        });
      } else if (H.toast) H.toast('拍一拍还没准备好');
    });
    $('#se-close', el).addEventListener('click', function () { openEmoji(false); });
    if (seMode) seMode.addEventListener('click', function () {
      emojiAutoClose = !emojiAutoClose;
      saveEmojiAutoClose(emojiAutoClose);
      updateEmojiMode();
    });
    if (seBooks) seBooks.addEventListener('click', function (e) {
      const b = e.target.closest('[data-book]');
      if (!b) return;
      const book = b.dataset.book === 'added' ? 'added' : 'preset';
      if (book === emojiBook) return;
      saveEmojiPos();
      emojiBook = book;
      emojiActive = 0;
      emojiCats = buildEmojiCats();
      emojiActive = emojiDefaultCat();
      const entry = restoreEmojiCatPos(emojiCats[emojiActive]);
      drawEmoji();
      if (entry) restoreEmojiScroll(Number(entry.scroll) || 0);
      saveEmojiPos();
    });
    if (seStyle) seStyle.addEventListener('click', function () {
      emojiBig = !emojiBig;
      saveEmojiBig(emojiBig);
      updateEmojiStyle();
    });
    packsEl.addEventListener('click', function (e) {
      const b = e.target.closest('[data-pack]');
      if (!b) return;
      const i = Number(b.dataset.pack);
      if (!(i >= 0) || i === emojiActive) return;
      saveEmojiPos();
      emojiActive = i;
      closeEmojiGpick();
      const entry = restoreEmojiCatPos(emojiCats[emojiActive]);
      drawEmoji();
      if (entry) restoreEmojiScroll(Number(entry.scroll) || 0);
      saveEmojiPos();
    });
    gridEl.addEventListener('click', function (e) {
      const b = e.target.closest('.se-item');
      if (!b) return;
      const item = emojiFlat[Number(b.dataset.i)];
      if (!item) return;
      sendEmoji(item);
      if (emojiAutoClose) hideEmoji();
    });
    if (seGroups) seGroups.addEventListener('click', function (e) {
      const more = e.target.closest('[data-gpick-open]');
      if (more) { openEmojiGpick(); return; }
      const chip = e.target.closest('[data-gname]');
      if (!chip) return;
      const name = chip.dataset.gname || 'all';
      if (name === emojiGroup) return;
      emojiGroup = name;
      drawEmoji();
      saveEmojiPos();
    });
    if (seGpick) seGpick.addEventListener('click', function (e) {
      if (e.target.closest('.se-gpick-x')) { closeEmojiGpick(); return; }
      const row = e.target.closest('[data-gpick-set]');
      if (!row) return;
      emojiGroup = row.dataset.gpickSet || 'all';
      closeEmojiGpick();
      drawEmoji();
      saveEmojiPos();
    });
    if (seGpickQ) seGpickQ.addEventListener('input', function () {
      paintEmojiGpick(seGpickQ.value);
    });
    gridEl.addEventListener('scroll', function () {
      scheduleSaveEmojiPos();
      maybeEmojiMore();
    }, { passive: true });
    /* 点到表情面板外面（消息区、输入框、空白）就收起；不抢输入焦点 */
    smsRoot.addEventListener('pointerdown', function (e) {
      if (sheet.hidden) return;
      if (sheet.contains(e.target) || plus.contains(e.target)) return;
      hideEmoji();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      if (!sheet.hidden) openEmoji(false);
      input.value = '';
      syncSend();
      const msg = { from: POV ? 'them' : 'me', text: v, at: Date.now() };
      if (POV) msg.viaPhone = 1;
      if (pendingQuote) {
        msg.quote = { from: pendingQuote.from, text: pendingQuote.text };
        if (pendingQuote.kind === 'image' && pendingQuote.img) {
          msg.quote.kind = 'image';
          msg.quote.img = pendingQuote.img;
          if (pendingQuote.sticker) msg.quote.sticker = 1;
        }
        if (pendingQuote.viaPhone) msg.quote.viaPhone = 1;
        if (pendingQuote.fwdVia) msg.quote.fwdVia = pendingQuote.fwdVia;
      }
      const th = liveT();
      th.msgs.push(msg);
      clearQuote();
      H.save();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (!POV) {
        replyTo(v, th);
        if (H.relay && H.relay.autoSms) H.relay.autoSms('短信', v, contact().id);
      }
      input.focus();
    });

    input.addEventListener('keydown', function (e) {
      const enter = e.key === 'Enter' || e.keyCode === 13;
      if (!enter) return;
      if (e.isComposing) { e.preventDefault(); return; }
      e.preventDefault();
      /* 旧 Safari（iOS < 16）/ 旧 WebView 没有 requestSubmit，
         以前这里的守卫直接跳过导致输入被吞、键盘发送无反应。 */
      if (window.Y && window.Y.util && typeof window.Y.util.submitForm === 'function') {
        window.Y.util.submitForm(form);
      } else if (typeof form.requestSubmit === 'function') {
        try { form.requestSubmit(); } catch (err) {}
      } else {
        const ev = document.createEvent('Event');
        ev.initEvent('submit', true, true);
        form.dispatchEvent(ev);
      }
    });
  }

  /* 联系人主动发来的消息：短信页开着就实时接上 */
  window.addEventListener('yanio:contact-message', function (e) {
    if (!active || !active.thread || !e.detail) return;
    if (e.detail.id !== active.thread.id) return;
    active.forceBottom = true;
    paintActive();
  });

  H.register('sms', { title: '短信', build: buildSms });
})();
