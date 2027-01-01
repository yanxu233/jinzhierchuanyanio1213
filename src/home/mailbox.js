/* yanio · 桌面：信箱
   参考 mochi 的信箱，按 yanio 纸白信笺重新设计：
   收件 / 寄出 / 星标，多联系人各自一份信箱，写信可选信纸，
   寄出后 TA 会按字卡库慢慢回一封；不接 AI、不读写站内聊天。
   数据存 yanio.mailbox.v1（byContact.<charId>，多联系人独立）。 */
(function () {
  "use strict";
  const H = (typeof window !== 'undefined' && window.Home) || null;
  const esc = H && typeof H.esc === 'function' ? H.esc : function (v) { return String(v == null ? '' : v); };
  const uid = H && typeof H.uid === 'function' ? H.uid : function (p) { return (p || 'ml') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  const Y = (typeof window !== 'undefined' && window.Y) || {};
  const KEY = 'yanio.mailbox.v1';
  const BOX_NOTE = '信只存在本机；收件人与回信按当前联系人分开保存，不会写进聊天或短信。';
  /* 字段与默认值对齐言字卡 / mochi 信箱设置（一联系人一份） */
  const DEFAULT_CFG = {
    minCardCount: 20,
    maxCardCount: 50,
    punctEnabled: false,
    writeEnabled: true,
    dailyMaxLetters: 1,
    writeProbability: 60,
    minWriteMinutes: 1,
    maxWriteMinutes: 60,
    replyProbability: 80,
    minReplyMinutes: 1,
    maxReplyMinutes: 480,
    useKaomoji: true,
    useEmoji: true,
    attachSticker: true,
    attachImage: true,
    minAttachCount: 0,
    maxAttachCount: 1
  };
  const SYMS_FALLBACK = ['，', '。', '！', '？', '……', '——', ' ', '\n'];

  const PAPERS = [
    { id: 'ivory', name: '纸白' },
    { id: 'mist', name: '晨雾' },
    { id: 'rose', name: '暮粉' },
    { id: 'night', name: '夜墨' }
  ];
  const CARD_FALLBACK = [
    '见字如面。', '信里的每句话我都读完了。', '今天也记得好好吃饭。',
    '等下一次再慢慢写给你。', '想你的时候，就把信拿出来看一遍。',
    '最近天气变了，出门记得添件衣服。', '不用急着回信，我一直在。'
  ];
  const GREET = ['展信佳。', '信收到了。', '见字如面。', '读完了，想了很久才提笔。', '收到你的信，今天忽然就慢下来了。'];
  const ACTIVE_TITLES = ['近来可好', '见字如面', '今天想起你', '随手写几句', '夜里想说的话'];

  /* ---------------- 设置（按联系人存 byContact.<charId>.cfg） ---------------- */
  function clampNum(v, lo, hi, def) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, n));
  }
  function boolOr(v, def) { return v === undefined || v === null ? def : !!v; }
  function numOr(v, def) { return (v === undefined || v === null || v === '') ? def : v; }
  /* 兼容上一版短字段（replyPct / replyMinSec / activeOn…）：新字段缺省时从旧字段取值 */
  function migrateOldCfg(c) {
    if (!c || typeof c !== 'object') return {};
    const out = Object.assign({}, c);
    if (out.replyProbability === undefined && out.replyPct !== undefined) out.replyProbability = out.replyPct;
    if (out.minReplyMinutes === undefined && out.replyMinSec !== undefined) out.minReplyMinutes = Math.max(1, Math.round(Number(out.replyMinSec) / 60));
    if (out.maxReplyMinutes === undefined && out.replyMaxSec !== undefined) out.maxReplyMinutes = Math.max(1, Math.round(Number(out.replyMaxSec) / 60));
    if (out.writeEnabled === undefined && out.activeOn !== undefined) out.writeEnabled = out.activeOn;
    if (out.writeProbability === undefined && out.activePct !== undefined) out.writeProbability = out.activePct;
    if (out.minWriteMinutes === undefined && out.activeMin !== undefined) out.minWriteMinutes = out.activeMin;
    if (out.maxWriteMinutes === undefined && out.activeMax !== undefined) out.maxWriteMinutes = out.activeMax;
    return out;
  }
  function normCfg(raw) {
    const c = migrateOldCfg(raw && typeof raw === 'object' ? raw : {});
    const minCardCount = Math.round(clampNum(numOr(c.minCardCount, DEFAULT_CFG.minCardCount), 1, 999, DEFAULT_CFG.minCardCount));
    const maxCardCount = Math.max(minCardCount, Math.round(clampNum(numOr(c.maxCardCount, DEFAULT_CFG.maxCardCount), 1, 999, DEFAULT_CFG.maxCardCount)));
    const minWriteMinutes = Math.round(clampNum(numOr(c.minWriteMinutes, DEFAULT_CFG.minWriteMinutes), 1, 1440, DEFAULT_CFG.minWriteMinutes));
    const maxWriteMinutes = Math.max(minWriteMinutes, Math.round(clampNum(numOr(c.maxWriteMinutes, DEFAULT_CFG.maxWriteMinutes), 1, 1440, DEFAULT_CFG.maxWriteMinutes)));
    const minReplyMinutes = Math.round(clampNum(numOr(c.minReplyMinutes, DEFAULT_CFG.minReplyMinutes), 1, 1440, DEFAULT_CFG.minReplyMinutes));
    const maxReplyMinutes = Math.max(minReplyMinutes, Math.round(clampNum(numOr(c.maxReplyMinutes, DEFAULT_CFG.maxReplyMinutes), 1, 1440, DEFAULT_CFG.maxReplyMinutes)));
    const minAttachCount = Math.round(clampNum(numOr(c.minAttachCount, DEFAULT_CFG.minAttachCount), 0, 9, DEFAULT_CFG.minAttachCount));
    const maxAttachCount = Math.max(minAttachCount, Math.round(clampNum(numOr(c.maxAttachCount, DEFAULT_CFG.maxAttachCount), 0, 9, DEFAULT_CFG.maxAttachCount)));
    return {
      minCardCount: minCardCount,
      maxCardCount: maxCardCount,
      punctEnabled: boolOr(c.punctEnabled, DEFAULT_CFG.punctEnabled),
      writeEnabled: boolOr(c.writeEnabled, DEFAULT_CFG.writeEnabled),
      dailyMaxLetters: Math.round(clampNum(numOr(c.dailyMaxLetters, DEFAULT_CFG.dailyMaxLetters), 0, 99, DEFAULT_CFG.dailyMaxLetters)),
      writeProbability: Math.round(clampNum(numOr(c.writeProbability, DEFAULT_CFG.writeProbability), 0, 100, DEFAULT_CFG.writeProbability)),
      minWriteMinutes: minWriteMinutes,
      maxWriteMinutes: maxWriteMinutes,
      replyProbability: Math.round(clampNum(numOr(c.replyProbability, DEFAULT_CFG.replyProbability), 0, 100, DEFAULT_CFG.replyProbability)),
      minReplyMinutes: minReplyMinutes,
      maxReplyMinutes: maxReplyMinutes,
      useKaomoji: boolOr(c.useKaomoji, DEFAULT_CFG.useKaomoji),
      useEmoji: boolOr(c.useEmoji, DEFAULT_CFG.useEmoji),
      attachSticker: boolOr(c.attachSticker, DEFAULT_CFG.attachSticker),
      attachImage: boolOr(c.attachImage, DEFAULT_CFG.attachImage),
      minAttachCount: minAttachCount,
      maxAttachCount: maxAttachCount
    };
  }
  function boxCfg(box) { return normCfg(box && box.cfg); }
  function minutesDelayMs(lo, hi, rng) {
    const a = Math.max(1, Math.round(Number(lo) || 1));
    const b = Math.max(a, Math.round(Number(hi) || a));
    const r = typeof rng === 'function' ? rng : Math.random;
    return (a + Math.floor(r() * (b - a + 1))) * 60000;
  }
  function replyDelayMs(cfg, rng) {
    const c = normCfg(cfg);
    return minutesDelayMs(c.minReplyMinutes, c.maxReplyMinutes, rng);
  }
  function writeDelayMs(cfg, rng) {
    const c = normCfg(cfg);
    return minutesDelayMs(c.minWriteMinutes, c.maxWriteMinutes, rng);
  }
  /* 寄出时掷回信概率：命中给出 replyDue，没命中标记 noReply（可以点「让 TA 回信」强制回） */
  function scheduleReply(cfg, now, rng) {
    const c = normCfg(cfg);
    const r = typeof rng === 'function' ? rng : Math.random;
    const nowMs = Number(now) || Date.now();
    if (!(r() * 100 < c.replyProbability)) return { due: 0, noReply: true };
    return { due: nowMs + replyDelayMs(c, r), noReply: false };
  }

  function activeCid() {
    try { if (Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function contactList() {
    try { return (Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactName(cid) {
    try {
      if (Y.contacts && Y.contacts.contactName) return Y.contacts.contactName(cid) || '联系人';
      if (Y.contacts && Y.contacts.name) return Y.contacts.name(cid, 'sms') || '联系人';
    } catch (e) {}
    return '联系人';
  }
  function contactAvatar(cid) {
    try { if (Y.contacts && Y.contacts.avatarSrc) return Y.contacts.avatarSrc(cid) || ''; } catch (e) {}
    return '';
  }
  function resolveMediaSrc(ref) {
    const s = String(ref || '');
    if (!s) return '';
    if (s.indexOf('mref:') !== 0) return s;
    try {
      const m = Y.store && Y.store.media;
      if (m && typeof m.src === 'function') return m.src(s) || '';
    } catch (e) {}
    return '';
  }
  const MAX_LETTER_IMGS = 9;
  function normLetterImgs(list) {
    const out = [];
    const seen = {};
    (Array.isArray(list) ? list : []).forEach(function (x) {
      const s = String(x == null ? '' : x).trim();
      if (!s || seen[s] || !validImgSrc(s)) return;
      seen[s] = 1;
      out.push(s);
    });
    return out.slice(0, MAX_LETTER_IMGS);
  }
  function letterImgsOf(l) {
    if (!l) return [];
    if (Array.isArray(l.imgs)) return normLetterImgs(l.imgs);
    return l.img ? normLetterImgs([l.img]) : [];
  }
  /* 多草稿：草稿存 box.drafts[]（每份带 id / at），box.draft 保留为最近一份的旧格式镜像，
     老版本或旧数据仍可读写；首次读到旧单草稿会自动迁成 drafts 里的一份。 */
  const MAX_DRAFTS = 50;
  function normDraft(d, fallbackId) {
    if (!d || typeof d !== 'object') return null;
    const imgs = normLetterImgs(Array.isArray(d.imgs) ? d.imgs : (d.img ? [d.img] : []));
    const id = String(d.id || fallbackId || '').slice(0, 40) || ('mb' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4));
    const out = {
      id: id,
      title: String(d.title || '').slice(0, 40),
      body: String(d.body || '').slice(0, 1600),
      paper: PAPERS.some(function (p) { return p.id === d.paper; }) ? d.paper : 'ivory',
      replyTo: String(d.replyTo || ''),
      imgs: imgs,
      at: Number(d.at) || Date.now()
    };
    if (!out.title && !out.body && !out.imgs.length) return null;
    return out;
  }
  function normDraftList(list) {
    const out = [];
    const seen = {};
    (Array.isArray(list) ? list : []).forEach(function (d) {
      const n = normDraft(d, '');
      if (!n || seen[n.id]) return;
      seen[n.id] = 1;
      out.push(n);
    });
    return out;
  }
  function draftsOf(box) {
    if (!box || typeof box !== 'object') return [];
    let raw;
    if (Array.isArray(box.drafts)) raw = box.drafts;
    else raw = (box.draft && typeof box.draft === 'object') ? [box.draft] : [];
    const out = [];
    const seen = {};
    raw.forEach(function (d) {
      const n = normDraft(d, 'mbd-legacy');
      if (!n || seen[n.id]) return;
      seen[n.id] = 1;
      out.push(n);
    });
    return out.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
  }
  function legacyDraftOf(list) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length) return null;
    const top = arr.slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); })[0];
    return {
      title: String(top.title || ''),
      body: String(top.body || ''),
      paper: PAPERS.some(function (p) { return p.id === top.paper; }) ? top.paper : 'ivory',
      replyTo: String(top.replyTo || ''),
      imgs: normLetterImgs(top.imgs)
    };
  }
  function syncBoxDrafts(box, list) {
    const clean = normDraftList(list)
      .sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); })
      .slice(0, MAX_DRAFTS);
    box.drafts = clean;
    box.draft = legacyDraftOf(clean);
    return clean;
  }
  function mediaImgHtml(ref, alt) {
    const s = String(ref || '');
    if (!s) return '';
    const direct = resolveMediaSrc(s);
    if (direct) return '<img src="' + esc(direct) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
    if (s.indexOf('mref:') === 0) return '<img data-mb-mref="' + esc(s) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
    return '';
  }
  function myName() {
    try {
      if (H.identity && H.identity.get) {
        const v = H.identity.get('sms');
        if (v && v.me) return String(v.me);
      }
    } catch (e) {}
    return '我';
  }
  function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateLabel(ts) {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return '今天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  /* ---------------- 数据 ---------------- */
  function readDoc() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') raw = { v: 1, byContact: {} };
    if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
    return raw;
  }
  function saveDoc(doc) {
    try {
      localStorage.setItem(KEY, JSON.stringify(doc));
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: KEY } })); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  function boxOf(doc, cid) {
    let b = doc.byContact[cid];
    if (!b || typeof b !== 'object') b = doc.byContact[cid] = { letters: [], draft: null, seeded: false };
    if (!Array.isArray(b.letters)) b.letters = [];
    b.letters = b.letters.filter(function (x) { return x && typeof x === 'object' && x.id; });
    if (!Array.isArray(b.drafts)) {
      const legacy = normDraft(b.draft, 'mbd-legacy');
      b.drafts = legacy ? [legacy] : [];
    } else {
      b.drafts = normDraftList(b.drafts);
    }
    if (b.draft && typeof b.draft !== 'object') b.draft = null;
    b.draft = legacyDraftOf(b.drafts);
    if (b.cfg && typeof b.cfg === 'object') b.cfg = normCfg(b.cfg);
    return b;
  }
  function seedBox(doc, cid) {
    const b = boxOf(doc, cid);
    /* 不再预置欢迎信：首次打开就是空信箱，只保留真实寄出 / 随机主动来信与回信；
       旧版 seed:true 的种子信一并清掉 */
    let removed = false;
    if (b.letters.length) {
      const before = b.letters.length;
      b.letters = b.letters.filter(function (l) { return !(l && l.seed); });
      if (b.letters.length !== before) removed = true;
    }
    if (b.seeded) {
      if (removed) saveDoc(doc);
      return removed;
    }
    b.seeded = true;
    saveDoc(doc);
    return removed;
  }
  function replyPaths(keyword) {
    const paths = [];
    const t = String(keyword || '');
    if (/晚安|睡/.test(t)) paths.push('reply.晚安');
    else if (/早/.test(t)) paths.push('reply.早安');
    else if (/吃|饭/.test(t)) paths.push('reply.吃饭');
    else if (/累|忙|辛苦/.test(t)) paths.push('reply.累了');
    else if (/想你|想我|想念/.test(t)) paths.push('reply.想你');
    else if (/天气|雨|雪|降温|冷/.test(t)) paths.push('reply.天气');
    else if (/照片|图/.test(t)) paths.push('reply.照片');
    else if (/谢谢|感谢/.test(t)) paths.push('reply.感谢');
    paths.push('import.主字卡', 'reply.通用', 'reply.导入');
    return paths;
  }
  function materialPool(cid, path) {
    const M = typeof window !== 'undefined' && window.Y && window.Y.materials;
    if (!M || typeof M.pool !== 'function') return [];
    try {
      if (M.invalidate) M.invalidate();
      return M.pool(cid, path) || [];
    } catch (e) { return []; }
  }
  function poolTexts(cid, path) {
    const out = [];
    materialPool(cid, path).forEach(function (x) {
      if (!x || x.src) return;
      if (x.kind === 'voice' || x.media === '语音') return;
      const txt = String(x.text || x.title || x.name || '').trim();
      if (txt && txt.length <= 180) out.push(txt);
    });
    return out;
  }
  /* TA 写信的字卡池：主字卡（回信优先关键词分类，再叠自行主字卡）+ 按开关叠加颜文字 / emoji */
  function cardsFor(cid, cfg, keyword) {
    const c = normCfg(cfg);
    const out = [];
    const seen = {};
    const addPath = function (path) {
      let added = 0;
      poolTexts(cid, path).forEach(function (t) {
        if (seen[t]) return;
        seen[t] = 1;
        out.push(t);
        added++;
      });
      return added > 0;
    };
    if (keyword) {
      const paths = replyPaths(keyword);
      for (let i = 0; i < paths.length; i++) {
        if (addPath(paths[i])) break;
      }
      addPath('import.主字卡');
    } else if (!addPath('import.主字卡')) {
      if (!addPath('reply.通用')) addPath('reply.导入');
    }
    if (c.useKaomoji) addPath('import.颜文字');
    if (c.useEmoji) addPath('import.emoji');
    return out;
  }
  function letterSyms() {
    try {
      if (Y.reply && Array.isArray(Y.reply.SYMS) && Y.reply.SYMS.length) return Y.reply.SYMS;
    } catch (e) {}
    return SYMS_FALLBACK;
  }
  function joinLetterParts(parts, cfg, rng) {
    const list = (parts || []).filter(function (x) { return x !== '' && x != null; });
    if (list.length <= 1) return list.join('');
    const c = normCfg(cfg);
    const r = typeof rng === 'function' ? rng : Math.random;
    const syms = letterSyms();
    const ends = '，。！？…—、；：';
    let out = String(list[0]);
    for (let i = 1; i < list.length; i++) {
      let sym = ' ';
      if (c.punctEnabled) sym = syms[Math.floor(r() * syms.length)] || ' ';
      const prev = out.slice(-1);
      if (sym !== ' ' && sym !== '\n' && ends.indexOf(prev) >= 0) sym = ' ';
      out += sym + String(list[i]);
    }
    return out;
  }
  /* 一封信的正文：在 minCardCount~maxCardCount 张之间现抽，库里不够就按库里那么多张写 */
  function composeLetterText(cid, cfg, keyword, opts) {
    opts = opts || {};
    const c = normCfg(cfg || opts.cfg);
    const rnd = typeof opts.rng === 'function' ? opts.rng : Math.random;
    let pool = Array.isArray(opts.pool) ? opts.pool.slice() : cardsFor(cid, c, keyword);
    pool = pool.map(function (t) { return String(t == null ? '' : t).trim(); }).filter(Boolean);
    if (!pool.length) pool = CARD_FALLBACK.slice();
    const maxN = pool.length;
    const wantMin = Math.min(Math.max(1, Number(c.minCardCount) || 1), maxN);
    const wantMax = Math.min(Math.max(wantMin, Number(c.maxCardCount) || wantMin), maxN);
    const n = wantMin + Math.floor(rnd() * (wantMax - wantMin + 1));
    const parts = [];
    for (let i = 0; i < n; i++) parts.push(pool[Math.floor(rnd() * maxN)]);
    return joinLetterParts(parts, c, rnd);
  }
  function validImgSrc(src) {
    if (!src) return false;
    if (src.indexOf('mref:') === 0 || src.indexOf('idb:') === 0) return true;
    return src.indexOf('data:image') === 0 && src.length > 600;
  }
  /* 信里夹的图：字卡库「表情包」+「图片」按开关各取一类去重 */
  function mediaPool(cid, cfg) {
    const c = normCfg(cfg);
    const out = [];
    const seen = {};
    const take = function (path, on) {
      if (!on) return;
      materialPool(cid, path).forEach(function (x) {
        const src = x && x.src ? String(x.src) : '';
        if (!validImgSrc(src) || seen[src]) return;
        seen[src] = 1;
        out.push(src);
      });
    };
    take('import.表情包', c.attachSticker);
    take('import.图片', c.attachImage);
    return out;
  }
  function pickLetterImgs(cid, cfg, opts) {
    opts = opts || {};
    const c = normCfg(cfg);
    const r = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const raw = Array.isArray(opts.imgPool) ? opts.imgPool : mediaPool(cid, c);
    const pool = [];
    const seen = {};
    raw.forEach(function (x) {
      const src = String(x && typeof x === 'object' ? (x.src || '') : (x || '')).trim();
      if (!validImgSrc(src) || seen[src]) return;
      seen[src] = 1;
      pool.push(src);
    });
    const lo = Math.max(0, c.minAttachCount);
    const hi = Math.max(lo, c.maxAttachCount);
    if (hi <= 0 || !pool.length) return [];
    const want = Math.min(pool.length, lo + Math.floor(r() * (hi - lo + 1)));
    const bag = pool.slice();
    const picks = [];
    for (let i = 0; i < want; i++) {
      picks.push(bag.splice(Math.floor(r() * bag.length), 1)[0]);
    }
    return picks;
  }
  function makeReplyBody(cid, orig, opts) {
    opts = opts || {};
    const c = normCfg(opts.cfg);
    const rnd = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const pickFrom = function (arr) { return arr[Math.floor(rnd() * arr.length)]; };
    const keyword = (orig && orig.title || '') + ' ' + (orig && orig.body || '');
    const text = composeLetterText(cid, c, keyword, opts);
    const greet = pickFrom(GREET);
    const name = opts.name != null ? String(opts.name) : contactName(cid);
    return greet + '\n\n' + text + '\n\n——' + name;
  }
  function replyTitleOf(orig) {
    const raw = String((orig && orig.title) || '').trim();
    const base = raw.replace(/^回信\s*·\s*/, '') || '无题';
    return '回信 · ' + base;
  }
  function makeReply(doc, cid, orig, opts) {
    opts = opts || {};
    const b = boxOf(doc, cid);
    const cfg = boxCfg(b);
    const at = Number(opts.now) || Date.now();
    const imgs = pickLetterImgs(cid, cfg, opts);
    const letter = {
      id: uid('ml'),
      kind: 'reply',
      from: 'contact',
      title: replyTitleOf(orig),
      body: makeReplyBody(cid, orig, {
        cfg: cfg, rng: opts.rng, pool: opts.pool,
        name: opts.name != null ? String(opts.name) : undefined
      }),
      at: at,
      paper: orig.paper || 'ivory',
      read: false,
      fav: false,
      replyTo: orig.id
    };
    if (imgs.length) { letter.imgs = imgs; letter.img = imgs[0]; }
    b.letters.push(letter);
    orig.replied = true;
    orig.noReply = false;
    orig.replyId = letter.id;
    orig.repliedAt = letter.at;
    orig.replyDue = 0;
    saveDoc(doc);
    return letter;
  }
  function makeActive(doc, cid, opts) {
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const b = boxOf(doc, cid);
    const cfg = boxCfg(b);
    const at = Number(opts.now) || Date.now();
    const paper = PAPERS[Math.floor(rng() * PAPERS.length)] || PAPERS[0];
    const title = ACTIVE_TITLES[Math.floor(rng() * ACTIVE_TITLES.length)] || ACTIVE_TITLES[0];
    const imgs = pickLetterImgs(cid, cfg, { rng: rng, imgPool: opts.imgPool });
    const letter = {
      id: uid('ml'),
      kind: 'proactive',
      from: 'contact',
      title: title,
      body: makeReplyBody(cid, { title: title, body: '' }, {
        cfg: cfg, rng: rng, pool: opts.pool,
        name: opts.name != null ? String(opts.name) : contactName(cid)
      }),
      at: at,
      paper: paper.id,
      read: false,
      fav: false,
      replyTo: ''
    };
    if (imgs.length) { letter.imgs = imgs; letter.img = imgs[0]; }
    b.letters.push(letter);
    saveDoc(doc);
    return letter;
  }
  function dayKeyOf(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function todayCountProactive(box, now) {
    const k = dayKeyOf(now);
    return ((box && box.letters) || []).filter(function (l) {
      return l && l.kind === 'proactive' && !l.seed && dayKeyOf(l.at) === k;
    }).length;
  }
  function activeDueAt(box) {
    if (!box) return 0;
    const cfg = boxCfg(box);
    if (!cfg.writeEnabled || cfg.dailyMaxLetters <= 0) return 0;
    const t = Number(box.nextActiveAt) || 0;
    return t > 0 ? t : 0;
  }
  /* 主动来信调度：到点看每日上限与概率，命中就生成一封未读来信，然后排下一次 */
  function processActive(doc, opts) {
    opts = opts || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const now = Number(opts.now) || Date.now();
    const added = [];
    Object.keys(doc.byContact || {}).forEach(function (cid) {
      const b = boxOf(doc, cid);
      const cfg = boxCfg(b);
      if (!cfg.writeEnabled || cfg.dailyMaxLetters <= 0) {
        if (b.nextActiveAt) { b.nextActiveAt = 0; saveDoc(doc); }
        return;
      }
      let due = Number(b.nextActiveAt) || 0;
      if (!due) {
        b.nextActiveAt = now + writeDelayMs(cfg, rng);
        saveDoc(doc);
        return;
      }
      if (due > now) return;
      if (todayCountProactive(b, now) < cfg.dailyMaxLetters && rng() * 100 < cfg.writeProbability) {
        const letter = makeActive(doc, cid, {
          rng: rng, pool: opts.pool, imgPool: opts.imgPool, now: now,
          name: opts.nameOf ? opts.nameOf(cid) : undefined
        });
        added.push(letter);
      }
      b.nextActiveAt = now + writeDelayMs(cfg, rng);
      saveDoc(doc);
    });
    return added;
  }
  function processDue(doc, opts) {
    opts = opts || {};
    let changed = false;
    const now = Date.now();
    Object.keys(doc.byContact).forEach(function (cid) {
      const b = boxOf(doc, cid);
      b.letters.forEach(function (l) {
        if (!l || l.from !== 'me' || l.replied) return;
        const due = Number(l.replyDue) || 0;
        if (!due || due > now) return;
        makeReply(doc, cid, l, opts);
        changed = true;
      });
    });
    return changed;
  }
  function nextDueAt(doc) {
    let due = 0;
    Object.keys((doc && doc.byContact) || {}).forEach(function (k) {
      const b = doc.byContact[k];
      if (!b || !Array.isArray(b.letters)) return;
      b.letters.forEach(function (l) {
        if (!l || l.from !== 'me' || l.replied) return;
        const t = Number(l.replyDue) || 0;
        if (t > 0 && (!due || t < due)) due = t;
      });
    });
    return due;
  }
  function nextTickAt(doc) {
    let due = nextDueAt(doc);
    Object.keys((doc && doc.byContact) || {}).forEach(function (k) {
      const b = doc.byContact[k];
      const t = activeDueAt(b);
      if (t > 0 && (!due || t < due)) due = t;
    });
    return due;
  }
  const MailboxCore = {
    KEY: KEY, REPLY_MIN: 60000, REPLY_MAX: 480 * 60000, PAPERS: PAPERS,
    DEFAULT_CFG: DEFAULT_CFG, MAX_DRAFTS: MAX_DRAFTS,
    draftsOf: draftsOf, normDraft: normDraft, syncBoxDrafts: syncBoxDrafts, replyTitleOf: replyTitleOf,
    normCfg: normCfg, boxCfg: boxCfg, replyDelayMs: replyDelayMs, writeDelayMs: writeDelayMs,
    scheduleReply: scheduleReply, joinLetterParts: joinLetterParts,
    composeLetterText: composeLetterText, cardsFor: cardsFor,
    mediaPool: mediaPool, pickLetterImgs: pickLetterImgs,
    todayCountProactive: todayCountProactive,
    replyPaths: replyPaths, boxOf: boxOf, nextDueAt: nextDueAt, nextTickAt: nextTickAt,
    activeDueAt: activeDueAt,
    makeReplyBody: makeReplyBody, makeReply: makeReply,
    makeActive: makeActive, processActive: processActive,
    processDue: processDue
  };
  if (typeof module === 'object' && module.exports) module.exports = MailboxCore;
  if (typeof window !== 'undefined') window.MailboxCore = MailboxCore;

  /* ---------------- 后台调度：不打开信箱也按到期时间收信 / 回信 ----------------
     面板只在打开时挂 dueTimer；以前一关面板就不再排下一次来信 / 回信，
     再点开时所有到期信才一起补出来。这里给信箱挂一个常驻调度器：
     按 nextTickAt 挂到点定时器，页面切后台 / 手机浏览器冻结定时器后回前台立即补算。 */
  let bgTimer = 0;
  let bgReady = false;
  function bgAppOff() {
    try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('mailbox')); } catch (e) { return false; }
  }
  function bgContactIds() {
    const ids = [];
    contactList().forEach(function (c) {
      if (c && c.id && ids.indexOf(String(c.id)) < 0) ids.push(String(c.id));
    });
    if (!ids.length) {
      try { ids.push(activeCid()); } catch (e) {}
    }
    return ids;
  }
  function bgUnread(doc) {
    let n = 0;
    Object.keys((doc && doc.byContact) || {}).forEach(function (k) {
      const b = doc.byContact[k];
      if (!b || !Array.isArray(b.letters)) return;
      b.letters.forEach(function (l) { if (l && l.from === 'contact' && !l.read) n++; });
    });
    return n;
  }
  /* 所有联系人都在后台先建好信箱盒（不铺欢迎信），这样没点开过的联系人也能按时来信 */
  function bgEnsureBoxes(doc) {
    bgContactIds().forEach(function (cid) {
      const b = boxOf(doc, cid);
      if (!b.seeded) seedBox(doc, cid);
    });
  }
  function bgSchedule() {
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = 0; }
    if (!H || bgAppOff()) return;
    let due = 0;
    try { due = nextTickAt(readDoc()); } catch (e) { due = 0; }
    if (!due) return;
    const now = Date.now();
    let wait = Math.max(200, due - now);
    /* 最长 30 秒回一次表：手机休眠 / 系统改时间 / 别处改了设置后也能很快补算 */
    if (wait > 30000) wait = 30000;
    bgTimer = setTimeout(function () {
      bgTimer = 0;
      try { bgRun(false); } catch (e) {}
    }, wait);
  }
  function bgRun(silentToast) {
    if (!H) return 0;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('mailbox', function () { return bgRunLocked(silentToast); }).then(function (ran) { if (ran === false) bgSchedule(); }, function () {});
      return 0;
    }
    return bgRunLocked(silentToast);
  }
  function bgRunLocked(silentToast) {
    if (bgAppOff()) { bgSchedule(); return 0; }
    const doc = readDoc();
    bgEnsureBoxes(doc);
    const before = bgUnread(doc);
    processDue(doc);
    const added = processActive(doc);
    const after = bgUnread(doc);
    const fresh = !!(added.length || after > before);
    if (fresh) {
      try {
        window.dispatchEvent(new CustomEvent('yanio:mailbox-changed', {
          detail: { added: added.length, unread: after, at: Date.now() }
        }));
      } catch (e) {}
      if (!silentToast && H.current !== 'mailbox' && typeof H.toast === 'function') {
        let dnd = false;
        try { dnd = !!(window.Y && Y.system && typeof Y.system.isDnd === 'function' && Y.system.isDnd()); } catch (e) {}
        if (!dnd) { try { H.toast('信箱里有新的来信'); } catch (e) {} }
      }
    }
    bgSchedule();
    return added.length + Math.max(0, after - before);
  }
  function bgKick(immediate) {
    if (immediate) { try { bgRun(true); } catch (e) {} }
    else { try { bgSchedule(); } catch (e) {} }
  }
  function bgBoot() {
    if (bgReady || !H || typeof window === 'undefined') return;
    bgReady = true;
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { try { bgRun(true); } catch (e) {} }
    });
    window.addEventListener('focus', function () { try { bgRun(false); } catch (e) {} });
    window.addEventListener('pageshow', function () { try { bgRun(false); } catch (e) {} });
    window.addEventListener('storage', function (e) {
      if (!e || e.key !== KEY) return;
      try { bgRun(false); } catch (err) {}
    });
    window.addEventListener('yanio-state-write', function (e) {
      if (!e || !e.detail || e.detail.key !== KEY) return;
      try { bgSchedule(); } catch (err) {}
    });
    window.addEventListener('yanio:contacts-changed', function () { bgKick(false); });
    window.addEventListener('yanio:contact-switched', function () { bgKick(false); });
    /* 面板关闭后也继续按到期时间跑，不要因为关面板停掉 */
    window.addEventListener('yanio:panel-close', function () { bgKick(false); });
    /* 首屏后等小会儿再跑一次，避免和脚本预热抢主线程 */
    setTimeout(function () { try { bgRun(false); } catch (e) {} }, 1200);
  }

  /* ---------------- 视图 ---------------- */
  function build(root) {
    let cid = activeCid();
    const state = {
      view: 'list',
      tab: 'in',
      openId: '',
      paper: 'ivory',
      composeReplyTo: '',
      composeDraftId: '',
      composeImgs: [],
      composeTitle: '',
      composeBody: '',
      composeDefaultTitle: '',
      stickerOpen: false,
      stickerTab: 'sticker'
    };
    let draftTimer = 0;
    let dueTimer = 0;
    let rootEl = root;
    let composeStkFlat = [];
    let composeCaret = null;

    function mountHeadAct() {
      const acts = document.getElementById('panel-acts');
      if (!acts) return;
      acts.innerHTML = '<button type="button" class="panel-act-btn" id="mb-head-set" aria-label="信箱设置" aria-pressed="false" title="信箱设置">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-settings"/></svg></button>';
      const btn = acts.querySelector('#mb-head-set');
      if (btn) btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (state.view === 'compose') {
          flushDraft();
          state.composeDraftId = '';
          state.composeImgs = [];
          state.stickerOpen = false;
          composeCaret = null;
        }
        state.view = state.view === 'settings' ? 'list' : 'settings';
        state.openId = '';
        paint(true);
        scheduleDue();
      });
    }
    function syncHeadAct() {
      const btn = document.getElementById('mb-head-set');
      if (btn) btn.setAttribute('aria-pressed', state.view === 'settings' ? 'true' : 'false');
    }

    function currentBox(doc) { return boxOf(doc || readDoc(), cid); }
    function lettersOf(doc) {
      return boxOf(doc, cid).letters.slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    }
    function findLetter(id) {
      const b = boxOf(readDoc(), cid);
      return b.letters.filter(function (l) { return l.id === id; })[0] || null;
    }

    function flushDraft() {
      if (state.view !== 'compose') return;
      const doc = readDoc();
      const b = boxOf(doc, cid);
      /* 关面板时桌面外壳会先清空面板 DOM，这里读不到输入框就退回内存里最新的
         写信内容；否则关闭面板会把刚存好的草稿又覆盖成空。 */
      const t = rootEl.querySelector('#mb-title');
      const body = rootEl.querySelector('#mb-body');
      if (t) state.composeTitle = String(t.value || '').slice(0, 40);
      if (body) state.composeBody = String(body.value || '').slice(0, 1600);
      const imgs = normLetterImgs(state.composeImgs);
      const val = {
        title: state.composeTitle,
        body: state.composeBody,
        paper: state.paper,
        replyTo: state.composeReplyTo || '',
        imgs: imgs
      };
      /* 回信自带「回信 · 原标题」默认主题，光开着回信页没写字不算草稿 */
      const hasTitle = !!val.title && val.title !== (state.composeDefaultTitle || '');
      const hasContent = !!(val.body || imgs.length || hasTitle);
      const drafts = draftsOf(b);
      const curId = state.composeDraftId || '';
      if (hasContent) {
        let id = curId;
        if (!id) { id = uid('mbd'); state.composeDraftId = id; }
        const rec = {
          id: id, title: val.title, body: val.body, paper: val.paper,
          replyTo: val.replyTo, imgs: val.imgs, at: Date.now()
        };
        const idx = drafts.map(function (d) { return d.id; }).indexOf(id);
        if (idx >= 0) {
          const prev = drafts[idx];
          const same = prev.title === rec.title && prev.body === rec.body && prev.paper === rec.paper &&
            prev.replyTo === rec.replyTo && prev.imgs.join('') === rec.imgs.join('');
          if (same) rec.at = prev.at;
          drafts[idx] = rec;
        } else drafts.unshift(rec);
        syncBoxDrafts(b, drafts);
      } else if (curId) {
        syncBoxDrafts(b, drafts.filter(function (d) { return d.id !== curId; }));
        state.composeDraftId = '';
      } else {
        syncBoxDrafts(b, drafts);
      }
      saveDoc(doc);
    }

    function openCompose(replyTo, draftId) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const drafts = draftsOf(b);
      let draft = null;
      if (draftId) {
        draft = drafts.filter(function (d) { return d.id === String(draftId); })[0] || null;
      } else if (replyTo) {
        /* 给同一封信回信时，若已有回信草稿就接着写；写新信则总是开一张空白草稿 */
        draft = drafts.filter(function (d) { return d.replyTo === String(replyTo); })[0] || null;
      }
      state.view = 'compose';
      const effectiveReplyTo = draft ? draft.replyTo : (replyTo || '');
      state.composeReplyTo = effectiveReplyTo;
      state.composeDraftId = draft ? draft.id : '';
      state.paper = (draft && draft.paper) || 'ivory';
      state.composeImgs = draft ? draft.imgs.slice() : [];
      state.stickerOpen = false;
      composeCaret = null;
      state.openId = '';
      let title = draft ? draft.title : '';
      state.composeDefaultTitle = '';
      if (effectiveReplyTo) {
        const orig = findLetter(effectiveReplyTo);
        if (orig) {
          state.composeDefaultTitle = replyTitleOf(orig);
          if (!draft || !title) title = state.composeDefaultTitle;
        }
      }
      state.composeTitle = String(title || '').slice(0, 40);
      state.composeBody = draft ? String(draft.body || '').slice(0, 1600) : '';
      paint(true);
      const t = rootEl.querySelector('#mb-title');
      if (t) t.value = state.composeTitle;
      const body = rootEl.querySelector('#mb-body');
      if (body) body.value = state.composeBody;
      updateCounter();
    }

    function updateCounter() {
      const body = rootEl.querySelector('#mb-body');
      const c = rootEl.querySelector('#mb-count');
      if (c) c.textContent = String(body ? body.value.length : 0) + ' / 1600';
    }

    function rememberCaret() {
      const body = rootEl.querySelector('#mb-body');
      if (!body) return;
      if (typeof body.selectionStart === 'number') {
        composeCaret = { start: body.selectionStart, end: typeof body.selectionEnd === 'number' ? body.selectionEnd : body.selectionStart };
      }
    }

    function pickComposeSticker(idx) {
      const it = composeStkFlat[idx];
      if (!it) return;
      if (it.src) {
        const imgs = normLetterImgs(state.composeImgs);
        if (imgs.indexOf(it.src) >= 0) { H.toast && H.toast('这张表情包已经夹进信里了'); return; }
        if (imgs.length >= MAX_LETTER_IMGS) { H.toast && H.toast('一封信最多夹 ' + MAX_LETTER_IMGS + ' 张表情包'); return; }
        state.composeImgs = imgs.concat([it.src]);
        syncComposeImgsHost();
        flushDraft();
        return;
      }
      const body = rootEl.querySelector('#mb-body');
      if (!body) return;
      const txt = String(it.text || '').slice(0, 120);
      if (!txt) return;
      const raw = String(body.value || '');
      let start = composeCaret ? composeCaret.start : raw.length;
      let end = composeCaret ? composeCaret.end : raw.length;
      if (start < 0) start = 0;
      if (start > raw.length) start = raw.length;
      if (end < start) end = start;
      if (end > raw.length) end = raw.length;
      const next = raw.slice(0, start) + txt + raw.slice(end);
      if (next.length > 1600) { H.toast && H.toast('正文最多 1600 字'); return; }
      body.value = next;
      state.composeBody = String(next).slice(0, 1600);
      const pos = start + txt.length;
      composeCaret = { start: pos, end: pos };
      updateCounter();
      try { body.setSelectionRange(pos, pos); } catch (e) {}
      clearTimeout(draftTimer);
      flushDraft();
    }

    function sendLetter() {
      const t = rootEl.querySelector('#mb-title');
      const body = rootEl.querySelector('#mb-body');
      const title = String((t && t.value) || '').trim().slice(0, 40) || '无题';
      const text = String((body && body.value) || '').trim().slice(0, 1600);
      const imgs = normLetterImgs(state.composeImgs);
      if (!text && !imgs.length) { H.toast && H.toast('先写一点想说的话吧'); if (body) body.focus(); return; }
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const now = Date.now();
      const plan = scheduleReply(boxCfg(b), now, Math.random);
      const letter = {
        id: uid('ml'),
        kind: 'sent',
        from: 'me',
        title: title,
        body: text,
        at: now,
        paper: state.paper || 'ivory',
        read: true,
        fav: false,
        replyTo: state.composeReplyTo || '',
        replied: false,
        noReply: plan.noReply,
        replyDue: plan.due
      };
      if (imgs.length) { letter.imgs = imgs; letter.img = imgs[0]; }
      b.letters.push(letter);
      const drafts = draftsOf(b);
      if (state.composeDraftId) syncBoxDrafts(b, drafts.filter(function (d) { return d.id !== state.composeDraftId; }));
      else syncBoxDrafts(b, drafts);
      saveDoc(doc);
      scheduleDue();
      state.view = 'read';
      state.tab = 'out';
      state.openId = letter.id;
      state.composeReplyTo = '';
      state.composeDraftId = '';
      state.composeImgs = [];
      state.composeTitle = '';
      state.composeBody = '';
      state.composeDefaultTitle = '';
      state.stickerOpen = false;
      composeCaret = null;
      paint(true);
      H.toast && H.toast('信已经寄出了');
    }

    function openLetter(id) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      if (l.from === 'contact' && !l.read) {
        l.read = true;
        saveDoc(doc);
      }
      state.view = 'read';
      state.openId = id;
      paint(true);
    }

    function toggleFav(id, on) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      l.fav = !!on;
      saveDoc(doc);
      paint(false);
    }

    function removeLetter(id) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      const ctxCid = cid;
      const run = function () {
        if (cid !== ctxCid) return;
        const idx = b.letters.indexOf(l);
        if (idx >= 0) b.letters.splice(idx, 1);
        b.letters.forEach(function (x) {
          if (x.replyId === id) { x.replied = false; x.replyId = ''; x.repliedAt = 0; x.replyDue = 0; x.noReply = true; }
          if (x.replyTo === id) x.replyTo = '';
        });
        const keptDrafts = draftsOf(b).map(function (d) {
          return d.replyTo === id ? Object.assign({}, d, { replyTo: '' }) : d;
        });
        syncBoxDrafts(b, keptDrafts);
        saveDoc(doc);
        state.view = 'list';
        state.openId = '';
        paint(true);
        H.toast && H.toast('信已删除');
      };
      if (H.confirm) {
        H.confirm('删除这封信', '删除后不能恢复。', '删除').then(function (ok) { if (ok) run(); });
      } else run();
    }

    function tabCounts(doc) {
      const box = boxOf(doc, cid);
      const list = box.letters;
      let inN = 0, outN = 0, favN = 0, unread = 0, pending = 0, silent = 0;
      list.forEach(function (l) {
        if (!l) return;
        if (l.from === 'contact') { inN++; if (!l.read) unread++; }
        else {
          outN++;
          if (l.replied) {}
          else if (l.noReply) silent++;
          else pending++;
        }
        if (l.fav) favN++;
      });
      return { inN: inN, outN: outN, favN: favN, unread: unread, pending: pending, silent: silent, draftN: draftsOf(box).length };
    }

    function contactBar(active) {
      const list = contactList();
      if (list.length < 2) return '';
      return '<div class="mb-contacts" role="group" aria-label="选择信箱联系人">' +
        '<span class="mb-contacts-k">看谁的信箱</span>' +
        list.map(function (c) {
          const nm = contactName(c.id) || c.name || '联系人';
          const doc = readDoc();
          const b = boxOf(doc, c.id);
          const un = b.letters.filter(function (l) { return l && l.from === 'contact' && !l.read; }).length;
          return '<button type="button" class="mb-chip' + (String(c.id) === String(active) ? ' on' : '') +
            '" data-mb-cid="' + esc(c.id) + '">' + esc(nm) + (un ? '<i>' + un + '</i>' : '') + '</button>';
        }).join('') +
      '</div>';
    }

    function avatarHtml(cid2, cls) {
      const src = contactAvatar(cid2);
      const nm = contactName(cid2);
      let ghost = esc(nm.slice(0, 1));
      try {
        if (window.Y && Y.util && typeof Y.util.personIcon === 'function') ghost = Y.util.personIcon('mb-ghost');
      } catch (e) {}
      return '<span class="' + (cls || 'mb-ava') + (src ? ' has-img' : '') + '"' +
        (src ? ' style="background-image:url(\'' + esc(src) + '\')"' : '') + '>' +
        (src ? '' : ghost) + '</span>';
    }

    /* ---------------- 列表视图 ---------------- */
    function draftRowHtml(d) {
      const dv = String(d.body || '').replace(/\s+/g, ' ').trim();
      const extra = d.imgs.length ? (dv ? ' · ' : '') + '夹了 ' + d.imgs.length + ' 张表情包' : '';
      const prev = (dv ? dv.slice(0, 46) : '还没写正文') + extra;
      return '<div class="mb-draft-row">' +
        '<button type="button" class="mb-draft" data-mb-draft-open="' + esc(d.id) + '">' +
          '<span class="mb-draft-ico" aria-hidden="true">✎</span>' +
          '<span class="mb-draft-main">' +
            '<b>' + (d.replyTo ? '回信草稿' : '草稿') + ' · ' + esc(d.title || '无题') + '</b>' +
            '<em>' + esc(prev) + '</em>' +
            '<span class="mb-draft-meta">' + esc(dateLabel(d.at)) + '</span>' +
          '</span>' +
          '<span class="mb-draft-go">继续写 ›</span>' +
        '</button>' +
        '<button type="button" class="mb-draft-del" data-mb-draft-del="' + esc(d.id) + '" aria-label="删除草稿" title="删除草稿">删除</button>' +
      '</div>';
    }

    function listHtml() {
      const doc = readDoc();
      const cnt = tabCounts(doc);
      const drafts = draftsOf(boxOf(doc, cid));
      let list = lettersOf(doc);
      if (state.tab === 'in') list = list.filter(function (l) { return l.from === 'contact'; });
      else if (state.tab === 'out') list = list.filter(function (l) { return l.from === 'me'; });
      else if (state.tab === 'fav') list = list.filter(function (l) { return l.fav; });
      else if (state.tab === 'drafts') list = [];

      const items = list.length ? list.map(function (l) {
        const mine = l.from === 'me';
        const who = mine ? '寄给 ' + contactName(cid) : contactName(cid);
        const unread = !mine && !l.read;
        return '<button type="button" class="mb-item' + (unread ? ' is-unread' : '') + '" data-mb-open="' + esc(l.id) + '">' +
          '<span class="mb-env' + (mine ? ' out' : '') + '" aria-hidden="true"><i></i></span>' +
          '<span class="mb-item-main">' +
            '<span class="mb-item-top"><b>' + esc(who) + '</b><em>' + esc(dateLabel(l.at)) + '</em></span>' +
            '<span class="mb-item-title">' + esc(l.title || '无题') + '</span>' +
            '<span class="mb-item-prev">' + esc(String(l.body || '').replace(/\s+/g, ' ').trim().slice(0, 64)) + '</span>' +
            '<span class="mb-item-tags">' +
              (unread ? '<i class="mb-tag new">未读</i>' : '') +
              (l.fav ? '<i class="mb-tag fav">★ 星标</i>' : '') +
              (mine ? (l.replied ? '<i class="mb-tag ok">已回信</i>' : (l.noReply ? '<i class="mb-tag wait">未回信</i>' : '<i class="mb-tag wait">等回信</i>')) : '') +
            '</span>' +
          '</span>' +
        '</button>';
      }).join('') : '';

      const emptyText = state.tab === 'in'
        ? '还没有来信。<br>写一封过去，等 TA 慢慢回。'
        : (state.tab === 'out' ? '还没有寄出的信。<br>把想说的话折进信里吧。' : '还没有星标的信。<br>读信时点右上角的星，就能收藏在这里。');

      let listBlock = '';
      if (state.tab === 'drafts') {
        listBlock = drafts.length
          ? drafts.map(draftRowHtml).join('')
          : '<div class="mb-empty"><span class="mb-empty-ico">✎</span><b>还没有草稿</b><em>写信时点「存草稿」或直接退出，未寄出的内容会保存在这里。</em></div>';
      } else {
        listBlock = items || '<div class="mb-empty"><span class="mb-empty-ico">✉</span><b>信箱里空空的</b><em>' + emptyText + '</em></div>';
      }

      return '<div class="mb-app">' +
        '<div class="mb-head">' +
          '<div class="mb-head-row">' +
            '<div><span class="mb-kicker">MAILBOX</span><h3>信箱</h3></div>' +
            '<button type="button" class="mb-write" data-mb-compose>写一封信</button>' +
          '</div>' +
          '<p class="mb-sub">把想说的话折进信里，慢一点也没关系。</p>' +
          contactBar(cid) +
        '</div>' +
        '<div class="mb-summary">' +
          '<div class="mb-sum-ava">' + avatarHtml(cid, 'mb-ava') + '</div>' +
          '<div class="mb-sum-main"><b>' + esc(contactName(cid)) + ' 的信箱</b>' +
            '<em>' + (cnt.unread ? '有 ' + cnt.unread + ' 封未读来信' : (cnt.pending ? '有 ' + cnt.pending + ' 封信在路上' : (cnt.silent ? '有 ' + cnt.silent + ' 封信没有等到回音' : (cnt.draftN ? '有 ' + cnt.draftN + ' 份草稿还没寄出' : '信都读完了，安安静静的')))) + '</em></div>' +
          '<span class="mb-sum-mark" aria-hidden="true">✉</span>' +
        '</div>' +
        '<div class="mb-tabs" role="tablist" aria-label="信箱分类">' +
          '<button type="button" class="' + (state.tab === 'in' ? 'on' : '') + '" data-mb-tab="in">收件' + (cnt.inN ? '<em>' + cnt.inN + '</em>' : '') + '</button>' +
          '<button type="button" class="' + (state.tab === 'out' ? 'on' : '') + '" data-mb-tab="out">寄出' + (cnt.outN ? '<em>' + cnt.outN + '</em>' : '') + '</button>' +
          '<button type="button" class="' + (state.tab === 'fav' ? 'on' : '') + '" data-mb-tab="fav">星标' + (cnt.favN ? '<em>' + cnt.favN + '</em>' : '') + '</button>' +
          '<button type="button" class="' + (state.tab === 'drafts' ? 'on' : '') + '" data-mb-tab="drafts">草稿' + (cnt.draftN ? '<em>' + cnt.draftN + '</em>' : '') + '</button>' +
        '</div>' +
        '<div class="mb-list">' + listBlock + '</div>' +
        '<p class="mb-note">' + BOX_NOTE + '</p>' +
      '</div>';
    }

    /* ---------------- 设置视图 ---------------- */
    function settingsHtml() {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const cfg = boxCfg(b);
      const list = contactList();
      const who = contactName(cid);
      function numInput(key, label, min, max) {
        return '<input class="mb-set-num" type="number" inputmode="numeric" step="1" min="' + min + '" max="' + max +
          '" value="' + esc(String(cfg[key])) + '" data-mb-cfg="' + key + '" aria-label="' + esc(who + ' ' + label) + '">';
      }
      function pctRow(label, desc, key) {
        return '<label class="mb-set-row"><span class="mb-set-l"><b>' + esc(label) + '</b><em>' + esc(desc) + '</em></span>' +
          '<span class="mb-set-ctrl">' + numInput(key, label, 0, 100) + '<em>%</em></span></label>';
      }
      function numRow(label, desc, key, min, max, unit) {
        return '<label class="mb-set-row"><span class="mb-set-l"><b>' + esc(label) + '</b><em>' + esc(desc) + '</em></span>' +
          '<span class="mb-set-ctrl">' + numInput(key, label, min, max) + '<em>' + esc(unit) + '</em></span></label>';
      }
      function rangeRow(label, desc, keyA, keyB, min, max, unit, labelA, labelB) {
        return '<div class="mb-set-row"><span class="mb-set-l"><b>' + esc(label) + '</b><em>' + esc(desc) + '</em></span>' +
          '<span class="mb-set-ctrl">' + numInput(keyA, labelA || (label + '最少'), min, max) + '<em>~</em>' +
          numInput(keyB, labelB || (label + '最多'), min, max) + '<em>' + esc(unit) + '</em></span></div>';
      }
      function toggleRow(label, desc, key) {
        const on = !!cfg[key];
        return '<div class="mb-set-row"><span class="mb-set-l"><b>' + esc(label) + '</b><em>' + esc(desc) + '</em></span>' +
          '<button type="button" class="mb-sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') +
          '" aria-label="' + esc(label) + '" data-mb-cfg-toggle="' + key + '"><i></i></button></div>';
      }
      return '<div class="mb-app mb-set-app">' +
        '<div class="mb-read-top">' +
          '<button type="button" class="mb-back" data-mb-set-back>‹ 信箱</button>' +
          '<span class="mb-compose-k">信箱设置 · ' + esc(who) + '</span>' +
          '<button type="button" class="mb-mini" data-mb-set-reset>恢复默认</button>' +
        '</div>' +
        contactBar(cid) +
        '<section class="mb-set-card">' +
          '<div class="mb-set-sec"><span class="mb-set-sec-k">信件内容</span></div>' +
          rangeRow('字卡条数', '这一位写的信最少~最多拼几张字卡，库里不够就按库里那么多张写', 'minCardCount', 'maxCardCount', 1, 999, '张', '最少字卡条数', '最多字卡条数') +
          toggleRow('拼接随机标点', '关＝各张字卡之间只用空格相连；开＝每两条中间随机抽一枚连接符，抽到换行就另起一段', 'punctEnabled') +
          toggleRow('颜文字', '把字卡库「颜文字」拼进 TA 写的信里', 'useKaomoji') +
          toggleRow('emoji', '把字卡库「emoji」拼进 TA 写的信里', 'useEmoji') +
          '<div class="mb-set-sec"><span class="mb-set-sec-k">TA 主动写信</span></div>' +
          toggleRow('TA 会主动写信', '关掉＝这一位不再自己寄信；不影响你寄出后 TA 的回信', 'writeEnabled') +
          numRow('每天最多', '按这一位自己计，填 0＝这一位不再自己寄信；回你的信不算在这封数里', 'dailyMaxLetters', 0, 99, '封') +
          pctRow('概率', '到点时 TA 真的写一封信的概率', 'writeProbability') +
          rangeRow('间隔', '两封主动来信之间隔多久', 'minWriteMinutes', 'maxWriteMinutes', 1, 1440, '分钟', '最短间隔（分钟）', '最长间隔（分钟）') +
          '<div class="mb-set-sec"><span class="mb-set-sec-k">TA 回你的信</span></div>' +
          pctRow('回信概率', '寄出的信到点后 TA 会回信的概率', 'replyProbability') +
          rangeRow('回信延迟', '寄出后等多久 TA 才会回信', 'minReplyMinutes', 'maxReplyMinutes', 1, 1440, '分钟', '最快（分钟）', '最慢（分钟）') +
          '<div class="mb-set-sec"><span class="mb-set-sec-k">信里夹的图</span></div>' +
          toggleRow('表情包', 'TA 写信时可以从字卡库「表情包」里夹图', 'attachSticker') +
          toggleRow('图片', 'TA 写信时可以从字卡库「图片」里夹图', 'attachImage') +
          rangeRow('夹图张数', '最少填 0＝有时夹有时不夹；上下都填 0＝一封都不夹', 'minAttachCount', 'maxAttachCount', 0, 9, '张', '最少（张）', '最多（张）') +
        '</section>' +
        '<p class="mb-note">设置只作用于 ' + esc(who) + ' 这一位；改完立即生效，只存在本机，不会写进聊天或短信。</p>' +
      '</div>';
    }

    /* ---------------- 读信视图 ---------------- */
    function readHtml() {
      const l = findLetter(state.openId);
      if (!l) { state.view = 'list'; return listHtml(); }
      const mine = l.from === 'me';
      const paper = PAPERS.some(function (p) { return p.id === l.paper; }) ? l.paper : 'ivory';
      const backLabel = state.tab === 'out' ? '寄出' : (state.tab === 'fav' ? '星标' : '收件');
      let thread = '';
      if (mine) {
        if (l.replied && l.replyId) {
          const r = findLetter(l.replyId);
          if (r) {
            thread = '<div class="mb-reply-card">' +
              '<div class="mb-reply-head"><span class="mb-reply-k">TA 的回信</span><em>' + esc(dateLabel(r.at)) + '</em></div>' +
              '<b class="mb-reply-title">' + esc(r.title || '回信') + '</b>' +
              '<p class="mb-reply-body">' + esc(r.body || '') + '</p>' +
              '<button type="button" class="mb-link" data-mb-jump="' + esc(r.id) + '">展开读这封回信 →</button>' +
            '</div>';
          }
        } else if (l.noReply) {
          thread = '<div class="mb-waiting is-noreply">' +
            '<span class="mb-waiting-dot"></span>' +
            '<div><b>TA 这次没有回信</b><em>信已经寄到了，只是没有等到回音。可以再轻轻请 TA 回一封。</em></div>' +
            '<button type="button" class="mb-mini" data-mb-nudge="' + esc(l.id) + '">让 TA 回信</button>' +
          '</div>';
        } else {
          thread = '<div class="mb-waiting">' +
            '<span class="mb-waiting-dot"></span>' +
            '<div><b>信正在路上</b><em>TA 读到后会回一封。等不及的话可以轻轻催一下。</em></div>' +
            '<button type="button" class="mb-mini" data-mb-nudge="' + esc(l.id) + '">让 TA 回信</button>' +
          '</div>';
        }
      }
      return '<div class="mb-app mb-read-app">' +
        '<div class="mb-read-top">' +
          '<button type="button" class="mb-back" data-mb-back>‹ ' + backLabel + '</button>' +
          '<div class="mb-read-acts">' +
            '<button type="button" class="mb-mini' + (l.fav ? ' on' : '') + '" data-mb-fav="' + esc(l.id) + '" data-mb-fav-on="' + (l.fav ? '0' : '1') + '">' + (l.fav ? '★ 已星标' : '☆ 星标') + '</button>' +
            '<button type="button" class="mb-mini danger" data-mb-del="' + esc(l.id) + '">删除</button>' +
          '</div>' +
        '</div>' +
        '<article class="mb-letter paper-' + paper + '">' +
          '<div class="mb-letter-head">' +
            '<span class="mb-letter-from">' + (mine ? '寄信人 · ' + esc(myName()) : '来信 · ' + esc(contactName(cid))) + '</span>' +
            '<span class="mb-stamp" aria-hidden="true"><b>yanio</b><i>邮</i></span>' +
          '</div>' +
          '<div class="mb-letter-to">' + (mine ? '致 · ' + esc(contactName(cid)) : '致 · ' + esc(myName())) + '</div>' +
          '<h4 class="mb-letter-title">' + esc(l.title || '无题') + '</h4>' +
          '<p class="mb-letter-body">' + esc(l.body || '') + '</p>' +
          (function () {
            const imgs = letterImgsOf(l).map(function (src) { return mediaImgHtml(src, '信里夹的图'); }).filter(Boolean);
            if (!imgs.length) return '';
            return '<div class="mb-letter-imgs' + (imgs.length === 1 ? ' one' : '') + '">' + imgs.join('') + '</div>';
          })() +
          '<div class="mb-letter-foot"><span>' + esc(dateLabel(l.at)) + '</span><span>' + (mine ? '已寄出' : '已读') + '</span></div>' +
        '</article>' +
        thread +
        '<div class="mb-read-bottom">' +
          '<button type="button" class="mb-btn" data-mb-reply="' + esc(l.id) + '">' + (mine ? '再写一封' : '回信') + '</button>' +
          '<button type="button" class="mb-btn ghost" data-mb-back>回信箱</button>' +
        '</div>' +
      '</div>';
    }

    /* ---------------- 写信视图 ---------------- */
    function composeStickerCats() {
      const out = { sticker: [], image: [], emoji: [], kao: [] };
      const M = window.Y && window.Y.materials;
      try { if (M && M.invalidate) M.invalidate(); } catch (e) {}
      const pool = function (path) {
        if (!M || typeof M.pool !== 'function') return [];
        try { return M.pool(cid, path) || []; } catch (e) { return []; }
      };
      const addImgs = function (path, kind) {
        const seen = {};
        pool(path).forEach(function (x) {
          const src = String((x && x.src) || '').trim();
          if (!validImgSrc(src) || seen[src]) return;
          seen[src] = 1;
          out[kind].push({ src: src, text: String((x && x.text) || (kind === 'sticker' ? '表情包' : '图片')) });
        });
      };
      const addTexts = function (path, kind) {
        const seen = {};
        pool(path).forEach(function (x) {
          if (x && x.src) return;
          const txt = String((x && (x.text || x.title || x.name)) || '').trim();
          if (!txt || seen[txt]) return;
          seen[txt] = 1;
          out[kind].push({ src: '', text: txt.slice(0, 120) });
        });
      };
      addImgs('import.表情包', 'sticker');
      addImgs('import.图片', 'image');
      addTexts('import.emoji', 'emoji');
      addTexts('import.颜文字', 'kao');
      return out;
    }

    function composeImgsHtml() {
      const imgs = normLetterImgs(state.composeImgs);
      if (!imgs.length) return '';
      return '<div class="mb-compose-imgs" aria-label="信里夹的表情包">' +
        imgs.map(function (src, i) {
          const img = mediaImgHtml(src, '信里夹的表情包') || '<span class="mb-comp-img-fail">图</span>';
          return '<span class="mb-comp-img">' + img +
            '<button type="button" class="mb-comp-img-del" data-mb-unimg="' + i + '" aria-label="移除这张表情包">×</button>' +
          '</span>';
        }).join('') +
      '</div>';
    }

    function syncComposeImgsHost() {
      const host = rootEl.querySelector('#mb-imgs-host');
      if (!host) return;
      host.innerHTML = composeImgsHtml();
      hydrateMedia(host);
    }
    function syncStkHost() {
      const host = rootEl.querySelector('#mb-stk-host');
      if (host) {
        host.innerHTML = state.stickerOpen ? stickerPanelHtml() : '';
        hydrateMedia(host);
      }
      const btn = rootEl.querySelector('[data-mb-stk-toggle]');
      if (btn) {
        btn.classList.toggle('on', state.stickerOpen);
        btn.setAttribute('aria-expanded', state.stickerOpen ? 'true' : 'false');
      }
      if (!state.stickerOpen) composeStkFlat = [];
    }
    function syncPaperDom() {
      const paper = PAPERS.some(function (p) { return p.id === state.paper; }) ? state.paper : 'ivory';
      state.paper = paper;
      const box = rootEl.querySelector('.mb-compose');
      if (box) box.className = 'mb-compose paper-' + paper;
      rootEl.querySelectorAll('.mb-paper-pick').forEach(function (b) {
        const on = (b.dataset && b.dataset.mbPaper) === paper;
        b.classList.toggle('on', on);
      });
    }

    function stickerPanelHtml() {
      const cats = composeStickerCats();
      const tabs = [
        { k: 'sticker', label: '表情包' },
        { k: 'emoji', label: 'emoji' },
        { k: 'kao', label: '颜文字' },
        { k: 'image', label: '图片' }
      ];
      let tab = state.stickerTab;
      if (['sticker', 'emoji', 'kao', 'image'].indexOf(tab) < 0) tab = 'sticker';
      if (!cats[tab]) tab = 'sticker';
      state.stickerTab = tab;
      const items = cats[tab] || [];
      composeStkFlat = items;
      const tabHtml = tabs.map(function (t) {
        const on = t.k === tab;
        const n = (cats[t.k] || []).length;
        return '<button type="button" class="mb-stk-tab' + (on ? ' on' : '') + '" data-mb-stk-tab="' + t.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          esc(t.label) + (n ? ' <em>' + n + '</em>' : '') + '</button>';
      }).join('');
      let bodyHtml = '';
      if (!items.length) {
        const name = tab === 'sticker' ? '表情包' : (tab === 'image' ? '图片' : (tab === 'emoji' ? 'emoji' : '颜文字'));
        bodyHtml = '<div class="mb-stk-empty"><b>还没有' + name + '</b><span>去桌面「字卡库 → 自行添加字卡」选「' + name + '」添加，这里就会出现。</span></div>';
      } else {
        const cells = items.map(function (it, i) {
          if (it.src) {
            const img = mediaImgHtml(it.src, it.text || '表情包') || '<span class="mb-comp-img-fail">图</span>';
            return '<button type="button" class="mb-stk-cell is-img" data-mb-stk-pick="' + i + '" aria-label="插入' + esc(it.text || '表情包') + '">' + img + '</button>';
          }
          const txt = String(it.text || '');
          const cls = tab === 'kao' ? ' is-kao' : (txt.length > 2 ? ' is-small' : ' is-emoji');
          return '<button type="button" class="mb-stk-cell is-text' + cls + '" data-mb-stk-pick="' + i + '" aria-label="插入' + esc(txt.slice(0, 24)) + '">' + esc(txt) + '</button>';
        }).join('');
        bodyHtml = '<div class="mb-stk-scroll"><div class="mb-stk-grid' + (tab === 'sticker' || tab === 'image' ? ' is-img' : (tab === 'kao' ? ' is-kao' : ' is-text')) + '">' + cells + '</div></div>';
      }
      return '<div class="mb-stk" role="group" aria-label="表情包面板">' +
        '<div class="mb-stk-head">' +
          '<div class="mb-stk-tabs" role="tablist" aria-label="表情分类">' + tabHtml + '</div>' +
          '<button type="button" class="mb-stk-close" data-mb-stk-close>收起</button>' +
        '</div>' +
        bodyHtml +
        '<p class="mb-stk-tip">点表情包直接夹进信里，点 emoji / 颜文字插到光标处；最多 ' + MAX_LETTER_IMGS + ' 张。</p>' +
      '</div>';
    }

    function composeHtml() {
      const drafts = draftsOf(boxOf(readDoc(), cid));
      const draft = state.composeDraftId
        ? drafts.filter(function (d) { return d.id === state.composeDraftId; })[0] || null
        : null;
      const replyOrig = state.composeReplyTo ? findLetter(state.composeReplyTo) : null;
      const replyDefaultTitle = replyOrig ? replyTitleOf(replyOrig) : '';
      const titleVal = draft ? (draft.title || replyDefaultTitle) : replyDefaultTitle;
      const bodyVal = draft ? draft.body : '';
      const paper = PAPERS.some(function (p) { return p.id === state.paper; }) ? state.paper : 'ivory';
      if (!state.stickerOpen) composeStkFlat = [];
      return '<div class="mb-app mb-compose-app">' +
        '<div class="mb-read-top">' +
          '<button type="button" class="mb-back" data-mb-back>‹ 取消</button>' +
          '<span class="mb-compose-k">写给 ' + esc(contactName(cid)) + '</span>' +
          '<button type="button" class="mb-mini" data-mb-save-draft>存草稿</button>' +
        '</div>' +
        (replyOrig ? '<div class="mb-quote">回复「' + esc(replyOrig.title || '无题') + '」</div>' : '') +
        '<div class="mb-papers" role="group" aria-label="选择信纸">' +
          PAPERS.map(function (p) {
            return '<button type="button" class="mb-paper-pick paper-' + p.id + (p.id === paper ? ' on' : '') + '" data-mb-paper="' + p.id + '"><i></i><span>' + p.name + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="mb-compose paper-' + paper + '">' +
          '<input type="search" id="mb-title" class="mb-title-input" maxlength="40" placeholder="信的主题（可留空）" value="' + esc(titleVal) + '" autocomplete="off">' +
          '<textarea id="mb-body" class="mb-body-input" maxlength="1600" rows="9" placeholder="想对 ' + esc(contactName(cid)) + ' 说些什么…">' + esc(bodyVal) + '</textarea>' +
          '<div id="mb-imgs-host" class="mb-compose-imgs-host">' + composeImgsHtml() + '</div>' +
          '<div class="mb-compose-foot">' +
            '<span>来自 ' + esc(myName()) + '</span>' +
            '<span class="mb-compose-tools">' +
              '<em id="mb-count">0 / 1600</em>' +
              '<button type="button" class="mb-stk-btn' + (state.stickerOpen ? ' on' : '') + '" data-mb-stk-toggle aria-expanded="' + (state.stickerOpen ? 'true' : 'false') + '">表情包</button>' +
            '</span>' +
          '</div>' +
        '</div>' +
        '<div id="mb-stk-host" class="mb-stk-host">' + (state.stickerOpen ? stickerPanelHtml() : '') + '</div>' +
        '<div class="mb-read-bottom">' +
          '<button type="button" class="mb-btn" data-mb-send>寄出这封信</button>' +
          '<button type="button" class="mb-btn ghost" data-mb-back>再想想</button>' +
        '</div>' +
        '<p class="mb-note">离开时未寄出的内容会自动存进「草稿」页签；寄出后 TA 会按信箱设置里的概率与延迟回信，回信会落到收件箱。</p>' +
      '</div>';
    }

    function render() {
      if (state.view === 'settings') return settingsHtml();
      if (state.view === 'read') return readHtml();
      if (state.view === 'compose') return composeHtml();
      return listHtml();
    }

    function hydrateMedia(root) {
      if (!root || !root.querySelectorAll) return;
      const m = Y.store && Y.store.media;
      if (!m) return;
      const nodes = root.querySelectorAll('img[data-mb-mref]');
      Array.prototype.forEach.call(nodes, function (img) {
        if (img.dataset && img.dataset.hydrated === '1') return;
        const ref = img.getAttribute('data-mb-mref') || '';
        let s = '';
        try { s = m.src ? (m.src(ref) || '') : ''; } catch (e) {}
        if (s) { img.src = s; img.dataset.hydrated = '1'; return; }
        if (m.getRaw && m.nameFrom) {
          m.getRaw(m.nameFrom(ref)).then(function (v) {
            if (!v || !img.isConnected) return;
            let url = '';
            if (typeof v === 'string') url = v;
            else if (window.URL && v instanceof Blob) url = URL.createObjectURL(v);
            if (url) { img.src = url; img.dataset.hydrated = '1'; }
          }).catch(function () {});
        }
      });
    }

    function paint(resetScroll) {
      const top = rootEl.scrollTop || 0;
      let keep = null;
      let focusInfo = null;
      if (state.view === 'compose') {
        const ot = rootEl.querySelector('#mb-title');
        const ob = rootEl.querySelector('#mb-body');
        if (ot || ob) keep = { title: ot ? ot.value : '', body: ob ? ob.value : '' };
        if (keep) {
          state.composeTitle = String(keep.title || '').slice(0, 40);
          state.composeBody = String(keep.body || '').slice(0, 1600);
        }
        const ae = document.activeElement;
        if (ae && rootEl.contains(ae) && (ae.id === 'mb-title' || ae.id === 'mb-body')) {
          focusInfo = { id: ae.id, start: ae.selectionStart, end: ae.selectionEnd };
        }
      }
      rootEl.innerHTML = render();
      if (state.view === 'compose') rootEl.setAttribute('data-kb-nopin', '1');
      else rootEl.removeAttribute('data-kb-nopin');
      rootEl.scrollTop = resetScroll ? 0 : top;
      syncHeadAct();
      if (state.view === 'compose') {
        if (keep) {
          const nt = rootEl.querySelector('#mb-title');
          const nb = rootEl.querySelector('#mb-body');
          if (nt) nt.value = keep.title;
          if (nb) nb.value = keep.body;
        }
        if (focusInfo) {
          const fe = rootEl.querySelector('#' + focusInfo.id);
          if (fe) {
            try { fe.focus({ preventScroll: true }); } catch (e) { try { fe.focus(); } catch (e2) {} }
            try { fe.setSelectionRange(focusInfo.start, focusInfo.end); } catch (e) {}
          }
        }
        updateCounter();
      }
      hydrateMedia(rootEl);
    }

    function syncCfgInputs(cfg) {
      rootEl.querySelectorAll('[data-mb-cfg]').forEach(function (inp) {
        const k = inp.dataset && inp.dataset.mbCfg;
        if (k && Object.prototype.hasOwnProperty.call(cfg, k)) inp.value = String(cfg[k]);
      });
    }

    /* ---------------- 交互 ---------------- */
    rootEl.onclick = function (e) {
      if (state.view === 'compose' && e.target && e.target.id === 'mb-body') rememberCaret();
      const t = e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      const draftOpen = t.dataset && t.dataset.mbDraftOpen;
      if (draftOpen) {
        const d = draftsOf(boxOf(readDoc(), cid)).filter(function (x) { return x.id === draftOpen; })[0];
        if (d) openCompose(d.replyTo, d.id);
        else { H.toast && H.toast('这份草稿已经没有了'); paint(false); }
        return;
      }
      const draftDel = t.dataset && t.dataset.mbDraftDel;
      if (draftDel) {
        const doc = readDoc();
        const b = boxOf(doc, cid);
        const list = draftsOf(b).filter(function (d) { return d.id !== draftDel; });
        syncBoxDrafts(b, list);
        saveDoc(doc);
        paint(false);
        H.toast && H.toast('草稿已删除');
        return;
      }
      const cidBtn = t.dataset && t.dataset.mbCid;
      if (cidBtn) {
        if (state.view === 'compose') { flushDraft(); state.composeDraftId = ''; state.composeImgs = []; state.stickerOpen = false; composeCaret = null; }
        const keepSettings = state.view === 'settings';
        cid = cidBtn;
        state.openId = '';
        if (!keepSettings) state.view = 'list';
        const doc = readDoc();
        seedBox(doc, cid);
        const curBox = boxOf(doc, cid);
        const curCfg = boxCfg(curBox);
        if (curCfg.writeEnabled && curCfg.dailyMaxLetters > 0 && !curBox.nextActiveAt) {
          curBox.nextActiveAt = Date.now() + writeDelayMs(curCfg, Math.random);
          saveDoc(doc);
        }
        processActive(doc);
        paint(true);
        scheduleDue();
        return;
      }
      if (t.hasAttribute('data-mb-set-back')) {
        state.view = 'list';
        state.openId = '';
        paint(true);
        scheduleDue();
        return;
      }
      if (t.hasAttribute('data-mb-set-reset')) {
        const doc = readDoc();
        const b = boxOf(doc, cid);
        b.cfg = normCfg(null);
        b.nextActiveAt = b.cfg.writeEnabled && b.cfg.dailyMaxLetters > 0 ? Date.now() + writeDelayMs(b.cfg, Math.random) : 0;
        saveDoc(doc);
        paint(false);
        scheduleDue();
        H.toast && H.toast('已恢复默认设置');
        return;
      }
      const cfgToggle = t.dataset && t.dataset.mbCfgToggle;
      if (cfgToggle) {
        const doc = readDoc();
        const b = boxOf(doc, cid);
        const cfg = boxCfg(b);
        cfg[cfgToggle] = !cfg[cfgToggle];
        b.cfg = normCfg(cfg);
        if (!b.cfg.writeEnabled || b.cfg.dailyMaxLetters <= 0) b.nextActiveAt = 0;
        else if (!b.nextActiveAt) b.nextActiveAt = Date.now() + writeDelayMs(b.cfg, Math.random);
        saveDoc(doc);
        if (b.cfg.writeEnabled && b.cfg.dailyMaxLetters > 0) processActive(doc);
        paint(false);
        scheduleDue();
        return;
      }
      const tab = t.dataset && t.dataset.mbTab;
      if (tab) {
        state.tab = tab;
        state.view = 'list';
        state.openId = '';
        paint(true);
        return;
      }
      if (t.hasAttribute('data-mb-compose')) {
        openCompose('');
        return;
      }
      const open = t.dataset && t.dataset.mbOpen;
      if (open) { openLetter(open); return; }
      if (t.hasAttribute('data-mb-back')) {
        if (state.view === 'compose') {
          flushDraft();
          state.composeDraftId = '';
          state.composeImgs = [];
          state.stickerOpen = false;
          composeCaret = null;
        }
        state.view = 'list';
        state.openId = '';
        paint(true);
        return;
      }
      const jump = t.dataset && t.dataset.mbJump;
      if (jump) { openLetter(jump); return; }
      const fav = t.dataset && t.dataset.mbFav;
      if (fav) { toggleFav(fav, t.dataset.mbFavOn === '1'); return; }
      const del = t.dataset && t.dataset.mbDel;
      if (del) { removeLetter(del); return; }
      const reply = t.dataset && t.dataset.mbReply;
      if (reply) {
        const l = findLetter(reply);
        if (l) openCompose(l.from === 'contact' ? l.id : '');
        return;
      }
      if (t.hasAttribute('data-mb-stk-toggle')) {
        state.stickerOpen = !state.stickerOpen;
        syncStkHost();
        return;
      }
      if (t.hasAttribute('data-mb-stk-close')) {
        state.stickerOpen = false;
        syncStkHost();
        return;
      }
      const stkTab = t.dataset && t.dataset.mbStkTab;
      if (stkTab) {
        state.stickerTab = stkTab;
        syncStkHost();
        return;
      }
      if (t.hasAttribute('data-mb-stk-pick')) {
        pickComposeSticker(Number(t.getAttribute('data-mb-stk-pick')));
        return;
      }
      if (t.hasAttribute('data-mb-unimg')) {
        const idx = Number(t.getAttribute('data-mb-unimg'));
        const imgs = normLetterImgs(state.composeImgs);
        if (idx >= 0 && idx < imgs.length) {
          imgs.splice(idx, 1);
          state.composeImgs = imgs;
          syncComposeImgsHost();
          flushDraft();
        }
        return;
      }
      const paper = t.dataset && t.dataset.mbPaper;
      if (paper) {
        state.paper = paper;
        syncPaperDom();
        flushDraft();
        return;
      }
      if (t.hasAttribute('data-mb-save-draft')) {
        flushDraft();
        const savedDraft = !!state.composeDraftId;
        state.composeDraftId = '';
        state.composeImgs = [];
        state.stickerOpen = false;
        composeCaret = null;
        state.view = 'list';
        state.tab = 'drafts';
        state.openId = '';
        paint(true);
        H.toast && H.toast(savedDraft ? '草稿已保存，可在「草稿」页签继续写' : '还没有写内容，草稿已清空');
        return;
      }
      if (t.hasAttribute('data-mb-send')) { sendLetter(); return; }
      const nudge = t.dataset && t.dataset.mbNudge;
      if (nudge) {
        const doc = readDoc();
        const b = boxOf(doc, cid);
        const l = b.letters.filter(function (x) { return x.id === nudge; })[0];
        if (l && !l.replied) {
          l.noReply = false;
          l.replyDue = Date.now();
          saveDoc(doc);
          const doc2 = readDoc();
          processDue(doc2);
          scheduleDue();
          const b2 = boxOf(doc2, cid);
          const l2 = b2.letters.filter(function (x) { return x.id === nudge; })[0];
          const r = l2 && l2.replyId ? b2.letters.filter(function (x) { return x.id === l2.replyId; })[0] : null;
          if (r) { openLetter(r.id); H.toast && H.toast('收到 TA 的回信了'); }
          else paint(false);
        }
      }
    };

    rootEl.oninput = function (e) {
      if (state.view !== 'compose') return;
      const id = e.target && e.target.id;
      if (id === 'mb-body') { updateCounter(); rememberCaret(); }
      if (id === 'mb-title' || id === 'mb-body') {
        if (id === 'mb-title') state.composeTitle = String(e.target.value || '').slice(0, 40);
        if (id === 'mb-body') state.composeBody = String(e.target.value || '').slice(0, 1600);
        clearTimeout(draftTimer);
        draftTimer = setTimeout(flushDraft, 350);
      }
    };

    rootEl.onkeyup = function (e) {
      if (state.view === 'compose' && e.target && e.target.id === 'mb-body') rememberCaret();
    };

    rootEl.onchange = function (e) {
      if (state.view !== 'settings') return;
      const field = e.target && e.target.dataset && e.target.dataset.mbCfg;
      if (!field) return;
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const next = boxCfg(b);
      const raw = String(e.target.value || '').trim();
      if (raw === '' || !isFinite(Number(raw))) {
        syncCfgInputs(next);
        return;
      }
      next[field] = Number(raw);
      const cfg = normCfg(next);
      const timeChanged = field === 'minWriteMinutes' || field === 'maxWriteMinutes' || field === 'dailyMaxLetters';
      const wasZero = b.nextActiveAt === 0;
      b.cfg = cfg;
      if (!cfg.writeEnabled || cfg.dailyMaxLetters <= 0) b.nextActiveAt = 0;
      else if (timeChanged || wasZero || !b.nextActiveAt) b.nextActiveAt = Date.now() + writeDelayMs(cfg, Math.random);
      saveDoc(doc);
      syncCfgInputs(cfg);
      scheduleDue();
    };

    rootEl.onkeydown = function (e) {
      const active = e.target;
      if (state.view === 'compose' && active && active.id === 'mb-title' && e.key === 'Enter') {
        e.preventDefault();
        const body = rootEl.querySelector('#mb-body');
        if (body) body.focus();
      }
    };

    function onStateChange() {
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      scheduleDue();
      if (state.view === 'compose') return;
      /* 别的标签 / 页面改了同一份信箱：简单重画，保持当前视图 */
      paint(false);
    }
    function onStorage(e) {
      if (!rootEl.isConnected) { window.removeEventListener('storage', onStorage); return; }
      if (e && e.key === KEY) onStateChange();
    }
    function onContactSwitch() {
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const list = contactList();
      const live = activeCid();
      if (!list.some(function (c) { return c && c.id === cid; }) || live !== cid) {
        flushDraft();
        cid = live;
        state.openId = '';
        if (state.view === 'compose') {
          state.view = 'list';
          state.composeDraftId = '';
          state.composeImgs = [];
          state.stickerOpen = false;
          composeCaret = null;
        }
        const doc = readDoc();
        seedBox(doc, cid);
        paint(true);
      }
      scheduleDue();
    }
    function onMailboxChanged(e) {
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const d = e && e.detail;
      if (d && (d.added || d.unread)) {
        if (state.view !== 'compose') paint(false);
        if (typeof H.toast === 'function') { try { H.toast('信箱里有新的来信'); } catch (err) {} }
      }
      scheduleDue();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('yanio:contacts-changed', onStateChange);
    window.addEventListener('yanio:contact-switched', onContactSwitch);
    window.addEventListener('yanio:mailbox-changed', onMailboxChanged);
    const onPageHide = function () {
      if (H.current !== 'mailbox') return;
      clearTimeout(draftTimer);
      draftTimer = 0;
      flushDraft();
    };
    window.addEventListener('pagehide', onPageHide);
    const onClose = function () {
      clearTimeout(draftTimer);
      draftTimer = 0;
      try { rootEl.removeAttribute('data-kb-nopin'); } catch (e) {}
      flushDraft();
      clearDueTimer();
      const btn = document.getElementById('mb-head-set');
      if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('yanio:contacts-changed', onStateChange);
      window.removeEventListener('yanio:contact-switched', onContactSwitch);
      window.removeEventListener('yanio:mailbox-changed', onMailboxChanged);
      window.removeEventListener('pagehide', onPageHide);
      bgKick(false);
    };
    window.addEventListener('yanio:panel-close', onClose, { once: true });

    function clearDueTimer() {
      if (dueTimer) { clearTimeout(dueTimer); dueTimer = 0; }
    }
    function allUnread(doc) {
      let n = 0;
      Object.keys((doc && doc.byContact) || {}).forEach(function (k) {
        const b = doc.byContact[k];
        if (!b || !Array.isArray(b.letters)) return;
        b.letters.forEach(function (l) { if (l && l.from === 'contact' && !l.read) n++; });
      });
      return n;
    }
    /* 自动处理到点的回信与主动来信：按最近到期时间挂一次定时器，没有待办就不跑 */
    function scheduleDue() {
      clearDueTimer();
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const due = nextTickAt(readDoc());
      if (!due) return;
      dueTimer = setTimeout(tickDue, Math.max(200, due - Date.now()));
    }
    function tickDue() {
      dueTimer = 0;
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const doc = readDoc();
      const before = allUnread(doc);
      processDue(doc);
      const added = processActive(doc);
      const after = allUnread(doc);
      if (after > before || added.length) {
        let dnd = false;
        try { dnd = !!(window.Y && Y.system && typeof Y.system.isDnd === 'function' && Y.system.isDnd()); } catch (e) {}
        if (!dnd) H.toast && H.toast('信箱里有新的来信');
      }
      if (state.view !== 'compose') paint(false);
      scheduleDue();
    }

    /* 初始化：清旧种子信、补到点回信、排主动来信，并挂上顶栏设置按钮 */
    mountHeadAct();
    const doc0 = readDoc();
    seedBox(doc0, cid);
    processDue(doc0);
    processActive(doc0);
    paint(true);
    scheduleDue();
  }

  if (H && typeof window !== 'undefined') {
    bgBoot();
    H.register('mailbox', { title: '信箱', build: build });
  }
})();
