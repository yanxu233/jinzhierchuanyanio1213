/* yanio · 回复设置（桌面设置 ↔ 聊天页共用）
   参考序字卡的回复设置：节奏、继续、已读不回、拼句、拍一拍、整条媒体、
   颜文字、引用、撤回补发。只存参数，具体怎么回在聊天页里执行。 */
window.Y = window.Y || {};
(function () {
  "use strict";

  const U = (window.Y && window.Y.util) || {};
  const KEY = 'yanio.reply.v1';
  const SYMS = ['，', '。', '！', '？', '……', '——', ' ', '\n'];

  /* 七个聊天框可以各走各的回复节奏；默认统一。
     qchat / vchat / 音乐私信只用回复节奏（等待时长 + 一轮条数），其余回复规则在各自应用内。 */
  const CHANNELS = [
    { id: 'chat', name: '聊天', hint: '聊天视图' },
    { id: 'sms', name: '短信', hint: '桌面短信' },
    { id: 'dm', name: '私信', hint: '动态私信' },
    { id: 'qchat', name: 'qchat', hint: 'QQ 聊天', paceOnly: true },
    { id: 'vchat', name: 'vchat', hint: '微信聊天', paceOnly: true },
    { id: 'tchat', name: 'tchat', hint: 'yoo 聊天', paceOnly: true },
    { id: 'music', name: '音乐私信', hint: '一起听私信', paceOnly: true }
  ];

  const DEFAULTS = {
    pace: { min: 1, max: 40, bubbles: 2 },
    channels: {
      mode: 'unified',
      seeded: false,
      chat: { min: 1, max: 40, bubbles: 2 },
      sms: { min: 1, max: 40, bubbles: 2 },
      dm: { min: 1, max: 40, bubbles: 2 },
      qchat: { min: 1, max: 40, bubbles: 2 },
      vchat: { min: 1, max: 40, bubbles: 2 },
      tchat: { min: 1, max: 40, bubbles: 2 },
      music: { min: 1, max: 40, bubbles: 2 }
    },
    name: { on: true, mode: 'fast' },
    rn: { on: true, pct: 20, tipOn: true, tipPct: 35 },
    multi: { on: true, pct: 38, min: 2, max: 5, rand: true, syms: ['，', '。', '！', '？', '……', '——'] },
    /* 拍一拍卡上写的是一句动作（「拍了拍你的头」），发出去时按格式现拼主语与名字。
       fmt：std 标准 / raw 原文 / subj 加名字 / tpl 自定义模板（占位符见 POKE_TPL_DEF）；
       fmtByGroup：给某个分组单独绑一档念法（缺省跟随 fmt）。 */
    poke: { on: true, pct: 10, fmt: 'std', tpl: '', fmtByGroup: {} },
    /* bigEmoji：TA 发 emoji 时按此概率发成不带气泡的大表情，其余是气泡里的常规大小 */
    media: { on: true, sticker: 10, image: 5, voice: 5, emoji: 8, bigEmoji: 30 },
    kao: { on: true, pct: 5 },
    quote: { on: true, pct: 30, selfPct: 15 },
    /* 贴纸回应：你发消息后 TA 按概率随机从字卡库 emoji / 短信贴纸挑一枚贴在你的消息上 */
    react: { on: true, pct: 30 },
    /* pct＝TA 刚发完几秒内撤回；refixPct＝撤回后补发一句；afterPct＝你回复后撤回 TA 之前那条 */
    recall: { on: true, pct: 25, refixPct: 35, afterPct: 8 },
    /* TA 偷偷拿我的手机：发消息来源 / 动态四类动作 / 独立定时 */
    steal: {
      on: true, pct: 18, cool: 20, coolUnit: 'min', cards: true, mine: true, fwd: true,
      like: true, comment: true, repost: true, post: true,
      /* 多联系人：谁抢手机 / 发到哪个渠道 / 各动作概率；空对象＝所有联系人等权。
         7 个聊天框权重：旧三框沿用 chatPct/smsPct/dmPct 默认 34/33/33；新四框默认 0。
         3 个动态页权重：momentXPct=站内动态 / momentVchatPct / momentQchatPct，默认只动站内动态。 */
      contactWeights: {}, chatPct: 34, smsPct: 33, dmPct: 33,
      qchatPct: 0, vchatPct: 0, tchatPct: 0, musicPct: 0,
      likePct: 100, commentPct: 100, repostPct: 100, postPct: 100, momentPct: 50,
      momentXPct: 100, momentVchatPct: 0, momentQchatPct: 0,
      /* 定时偷拿默认关闭，需要时再打开；间隔默认 30 分钟 */
      timerOn: false, timerMin: 30, timerMinUnit: 'min', timerPct: 8
    },
    /* 收藏（设置 → 查岗 → 收藏）：联系人按概率给消息 / 动态标星；
       消息按发出人分开记：taFav＝收藏我发的，taSelfFav＝收藏自己发的 */
    fav: { on: true, msgMinePct: 55, msgSelfPct: 12, postMinePct: 40, postSelfPct: 10 },
    /* 跟随当前聊天框：你在这个框里发过消息后的 window 时间内，TA 的主动消息
       默认落到同一个聊天框；关掉则按聊天框权限与主动频率手动决定发到哪儿 */
    follow: { on: true, window: 30, windowUnit: 'min' }
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function num(v, def, lo, hi) {
    v = Number(v);
    if (!isFinite(v)) v = def;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }
  function bool(v, def) { return v == null ? !!def : !!v; }

  function obj(v) { return (v && typeof v === 'object') ? v : {}; }

  /* ---------- 单项归一化：def 是兜底（统一值或出厂默认），src 里存过就用自己的 ---------- */
  function normPace(src, def) {
    const o = obj(src);
    const out = { min: num(o.min, def.min, 1, 600) };
    out.max = num(o.max, def.max, out.min, 600);
    out.bubbles = num(o.bubbles, def.bubbles, 1, 5);
    return out;
  }
  function normName(src, def) {
    const o = obj(src);
    return { on: bool(o.on, def.on), mode: o.mode === 'normal' ? 'normal' : 'fast' };
  }
  function normRn(src, def) {
    const o = obj(src);
    return {
      on: bool(o.on, def.on),
      pct: num(o.pct, def.pct, 0, 100),
      tipOn: bool(o.tipOn, def.tipOn),
      tipPct: num(o.tipPct, def.tipPct, 0, 100)
    };
  }
  function normOnPct(src, def) {
    const o = obj(src);
    return { on: bool(o.on, def.on), pct: num(o.pct, def.pct, 0, 100) };
  }
  function normMulti(src, def) {
    const o = obj(src);
    const out = {
      on: bool(o.on, def.on),
      pct: num(o.pct, def.pct, 0, 100),
      min: num(o.min, def.min, 2, 10),
      rand: bool(o.rand, def.rand)
    };
    out.max = num(o.max, def.max, out.min, 10);
    const syms = Array.isArray(o.syms)
      ? o.syms.filter((s) => SYMS.indexOf(s) >= 0)
      : (def.syms || []).slice();
    out.syms = syms.length ? syms : [' '];
    return out;
  }
  function normMedia(src, def) {
    const o = obj(src);
    return {
      on: bool(o.on, def.on),
      sticker: num(o.sticker, def.sticker, 0, 100),
      image: num(o.image, def.image, 0, 100),
      voice: num(o.voice, def.voice, 0, 100),
      emoji: num(o.emoji, def.emoji, 0, 100),
      bigEmoji: num(o.bigEmoji, def.bigEmoji, 0, 100)
    };
  }
  function normQuote(src, def) {
    const o = obj(src);
    return { on: bool(o.on, def.on), pct: num(o.pct, def.pct, 0, 100), selfPct: num(o.selfPct, def.selfPct, 0, 100) };
  }
  const POKE_FMTS = ['std', 'raw', 'subj', 'tpl'];
  const POKE_FMT_NAME = { std: '标准', raw: '原文', subj: '加名字', tpl: '自定义' };
  const POKE_TPL_DEF = '{拍} {动作}';
  function normPoke(src, def) {
    const o = obj(src);
    const d = obj(def);
    const fmt = POKE_FMTS.indexOf(o.fmt) >= 0 ? o.fmt : (POKE_FMTS.indexOf(d.fmt) >= 0 ? d.fmt : 'std');
    const tpl = typeof o.tpl === 'string'
      ? o.tpl.slice(0, 120)
      : (typeof d.tpl === 'string' ? d.tpl : '');
    const byGroup = {};
    const rawMap = (o.fmtByGroup && typeof o.fmtByGroup === 'object')
      ? o.fmtByGroup
      : (d.fmtByGroup && typeof d.fmtByGroup === 'object' ? d.fmtByGroup : {});
    Object.keys(rawMap).forEach(function (k) {
      const v = rawMap[k];
      if (k && k.length <= 80 && POKE_FMTS.indexOf(v) >= 0) byGroup[k] = v;
    });
    return {
      on: bool(o.on, d.on),
      pct: num(o.pct, d.pct, 0, 100),
      fmt: fmt,
      tpl: tpl,
      fmtByGroup: byGroup
    };
  }
  function normRecall(src, def) {
    const o = obj(src);
    const d = obj(def);
    return {
      on: bool(o.on, d.on),
      pct: num(o.pct, d.pct, 0, 100),
      refixPct: num(o.refixPct, d.refixPct, 0, 100),
      afterPct: num(o.afterPct, d.afterPct == null ? 8 : d.afterPct, 0, 100)
    };
  }
  function normSteal(src, def) {
    const o = obj(src);
    const weights = {};
    const rawW = obj(o.contactWeights);
    Object.keys(rawW).forEach(function (k) {
      if (!k || k.length > 64) return;
      weights[k] = num(rawW[k], 100, 0, 100);
    });
    const coolUnit = U.timeUnitOf ? U.timeUnitOf(o.coolUnit) : 'min';
    let timerUnit = U.timeUnitOf ? U.timeUnitOf(o.timerMinUnit) : 'min';
    let timerOn = bool(o.timerOn, def.timerOn);
    let timerMin = U.timeNorm ? U.timeNorm(o.timerMin, timerUnit, def.timerMin, def.timerMinUnit || 'min') : num(o.timerMin, def.timerMin, 1, 720);
    let timerPct = num(o.timerPct, def.timerPct, 0, 100);
    /* 旧出厂档：定时偷拿开、每 6 分钟 18% 太频繁；没改过时迁到新的关闭 / 30 分钟 / 8% */
    if (!o.timerMinUnit && o.timerOn === true && Number(o.timerMin) === 6 && Number(o.timerPct) === 18) {
      timerOn = def.timerOn;
      timerMin = def.timerMin;
      timerPct = def.timerPct;
      timerUnit = def.timerMinUnit || 'min';
    }
    return {
      on: bool(o.on, def.on),
      pct: num(o.pct, def.pct, 0, 100),
      cool: U.timeNorm ? U.timeNorm(o.cool, coolUnit, def.cool, def.coolUnit || 'min') : num(o.cool, def.cool, 1, 720),
      coolUnit: coolUnit,
      cards: bool(o.cards, def.cards),
      mine: bool(o.mine, def.mine),
      fwd: bool(o.fwd, def.fwd),
      like: bool(o.like, def.like),
      comment: bool(o.comment, def.comment),
      repost: bool(o.repost, def.repost),
      post: bool(o.post, def.post),
      contactWeights: weights,
      chatPct: num(o.chatPct, def.chatPct == null ? 34 : def.chatPct, 0, 100),
      smsPct: num(o.smsPct, def.smsPct == null ? 33 : def.smsPct, 0, 100),
      dmPct: num(o.dmPct, def.dmPct == null ? 33 : def.dmPct, 0, 100),
      qchatPct: num(o.qchatPct, def.qchatPct == null ? 0 : def.qchatPct, 0, 100),
      vchatPct: num(o.vchatPct, def.vchatPct == null ? 0 : def.vchatPct, 0, 100),
      tchatPct: num(o.tchatPct, def.tchatPct == null ? 0 : def.tchatPct, 0, 100),
      musicPct: num(o.musicPct, def.musicPct == null ? 0 : def.musicPct, 0, 100),
      likePct: num(o.likePct, def.likePct == null ? 100 : def.likePct, 0, 100),
      commentPct: num(o.commentPct, def.commentPct == null ? 100 : def.commentPct, 0, 100),
      repostPct: num(o.repostPct, def.repostPct == null ? 100 : def.repostPct, 0, 100),
      postPct: num(o.postPct, def.postPct == null ? 100 : def.postPct, 0, 100),
      momentPct: num(o.momentPct, def.momentPct == null ? 50 : def.momentPct, 0, 100),
      momentXPct: num(o.momentXPct, def.momentXPct == null ? 100 : def.momentXPct, 0, 100),
      momentVchatPct: num(o.momentVchatPct, def.momentVchatPct == null ? 0 : def.momentVchatPct, 0, 100),
      momentQchatPct: num(o.momentQchatPct, def.momentQchatPct == null ? 0 : def.momentQchatPct, 0, 100),
      timerOn: timerOn,
      timerMin: timerMin,
      timerMinUnit: timerUnit,
      timerPct: timerPct
    };
  }
  function normFav(src, def) {
    const o = obj(src);
    const d = obj(def);
    return {
      on: bool(o.on, d.on),
      msgMinePct: num(o.msgMinePct, d.msgMinePct, 0, 100),
      msgSelfPct: num(o.msgSelfPct, d.msgSelfPct, 0, 100),
      postMinePct: num(o.postMinePct, d.postMinePct, 0, 100),
      postSelfPct: num(o.postSelfPct, d.postSelfPct, 0, 100)
    };
  }
  function normFollow(src, def) {
    const o = obj(src);
    const d = obj(def);
    const windowUnit = U.timeUnitOf ? U.timeUnitOf(o.windowUnit) : 'min';
    const dw = d.window == null ? 30 : d.window;
    const dwu = d.windowUnit || 'min';
    return {
      on: bool(o.on, d.on),
      window: U.timeNorm ? U.timeNorm(o.window, windowUnit, dw, dwu) : num(o.window, dw, 1, 2880),
      windowUnit: windowUnit
    };
  }

  /* 一套完整回复配置（节奏 + 回不回 + 怎么说话 + 余韵）；统一值和每个渠道都用这个形状 */
  function normBody(src, def) {
    const o = obj(src);
    return {
      pace: normPace(o.pace, def.pace),
      name: normName(o.name, def.name),
      rn: normRn(o.rn, def.rn),
      poke: normPoke(o.poke, def.poke),
      multi: normMulti(o.multi, def.multi),
      media: normMedia(o.media, def.media),
      kao: normOnPct(o.kao, def.kao),
      quote: normQuote(o.quote, def.quote),
      react: normOnPct(o.react, def.react),
      recall: normRecall(o.recall, def.recall)
    };
  }

  function normalize(raw) {
    const d = DEFAULTS;
    const o = obj(raw);
    const out = normBody(o, d);

    /* 分开模式：渠道缺的字段先跟随统一值，用户改过就各自保留（老数据自动补齐整套）。
       老版本渠道是扁平的 {min,max,bubbles}，映射成 {pace:{...}} 再归一化。 */
    const ch = obj(o.channels);
    out.channels = {
      mode: ch.mode === 'split' ? 'split' : 'unified',
      seeded: bool(ch.seeded, d.channels.seeded)
    };
    CHANNELS.forEach(function (item) {
      const src = obj(ch[item.id]);
      const legacy = (src.min != null || src.max != null || src.bubbles != null)
        ? { pace: src } : src;
      out.channels[item.id] = normBody(legacy, out);
    });

    out.steal = normSteal(o.steal, d.steal);
    out.fav = normFav(o.fav, d.fav);
    out.follow = normFollow(o.follow, d.follow);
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
    if (id === 'ta') return normalize(raw);
    const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
    return normalize(map && map[id] ? map[id] : null);
  }

  function save(next, cid) {
    const id = cidOf(cid);
    const out = normalize(next);
    const raw = readDoc() || {};
    if (id === 'ta') {
      Object.keys(out).forEach(function (k) { raw[k] = out[k]; });
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      raw.byContact[id] = out;
    }
    writeDoc(raw);
    try {
      if (typeof window !== 'undefined' && window.dispatchEvent && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('yanio:reply-changed', { detail: { cid: id } }));
      }
    } catch (e) {}
    return out;
  }

  function reset(cid) {
    const id = cidOf(cid);
    const raw = readDoc();
    if (raw) {
      if (id === 'ta') {
        Object.keys(raw).forEach(function (k) { if (k !== 'byContact') delete raw[k]; });
        if (raw.byContact && Object.keys(raw.byContact).length) writeDoc(raw);
        else { try { localStorage.removeItem(KEY); } catch (e) {} }
      } else if (raw.byContact && raw.byContact[id]) {
        delete raw.byContact[id];
        writeDoc(raw);
      }
    }
    return id === 'ta' ? clone(DEFAULTS) : normalize(null);
  }

  /* 拍一拍的设置要同时落到根上和聊天渠道（分开节奏时聊天页读 channels.chat） */
  function pokeTargets(cur) {
    const out = [];
    if (cur && cur.poke) out.push(cur.poke);
    if (cur && cur.channels && cur.channels.chat && cur.channels.chat.poke) out.push(cur.channels.chat.poke);
    return out;
  }

  /* 只改拍一拍的发送效果：面板里切四档 / 写模板走这里，其它回复设置原样保留。
     fmt 传空（null）时只改模板，不改当前默认档；cid 指定联系人，不传＝当前联系人。 */
  function setPokeFormat(fmt, tpl, cid) {
    const cur = load(cid);
    pokeTargets(cur).forEach(function (p) {
      if (POKE_FMTS.indexOf(fmt) >= 0) p.fmt = fmt;
      if (typeof tpl === 'string') p.tpl = tpl.slice(0, 120);
    });
    return save(cur, cid);
  }

  /* 某一组实际用哪套念法：组里绑过就听组的，否则跟全局默认。 */
  function pokeCfgFor(gid, cfg, cid) {
    const all = cfg || load(cid);
    const body = cfgFor('chat', all);
    const p = (body && body.poke) || (all && all.poke) || {};
    const map = (p.fmtByGroup && typeof p.fmtByGroup === 'object') ? p.fmtByGroup : {};
    const bound = gid && POKE_FMTS.indexOf(map[gid]) >= 0 ? map[gid] : '';
    const fmt = bound || (POKE_FMTS.indexOf(p.fmt) >= 0 ? p.fmt : 'std');
    return {
      fmt: fmt,
      tpl: typeof p.tpl === 'string' ? p.tpl : '',
      bound: bound
    };
  }

  /* 给某一组单独绑一档念法（只接受四条合法档位；模板仍共用全局那份） */
  function pokeBindFormat(gid, fmt, cid) {
    if (!gid || POKE_FMTS.indexOf(fmt) < 0) return false;
    const cur = load(cid);
    pokeTargets(cur).forEach(function (p) {
      if (!p.fmtByGroup || typeof p.fmtByGroup !== 'object') p.fmtByGroup = {};
      p.fmtByGroup[gid] = fmt;
    });
    save(cur, cid);
    return true;
  }

  function pokeUnbindFormat(gid, cid) {
    if (!gid) return false;
    const cur = load(cid);
    pokeTargets(cur).forEach(function (p) {
      if (p.fmtByGroup && typeof p.fmtByGroup === 'object') delete p.fmtByGroup[gid];
    });
    save(cur, cid);
    return true;
  }

  /* 拍一拍念法：卡上写的是一句动作（「拍了拍你的头」），按谁拍的现拼主语与名字。
     口径照序字卡 XZ.pokeSay：
       action=''            → 只是拍一下
       我拍 TA：我的称呼 + 动作，句里的「你」换成 TA 的名字
       TA 拍我：TA 的名字 + 动作，句里的「你」换成我的称呼
     raw 原文 / subj 只加主语（摘掉句首「我」）/ tpl 自定义占位符。 */
  function pokeSay(from, action, names, fmt, tpl) {
    const n = obj(names);
    let me = String(n.me == null ? '' : n.me).trim();
    if (!me || me === '序' || me === '我') me = '用户';
    const peer = String(n.peer == null ? '' : n.peer).trim() || '联系人';
    const a = String(action == null ? '' : action).trim();
    if (!a) return from === 'me' ? (me + '拍了拍' + peer) : (peer + ' 拍了拍' + me);
    fmt = POKE_FMTS.indexOf(fmt) >= 0 ? fmt : 'std';
    if (fmt === 'raw') return a;
    /* 句首的「我」是卡里带的主语，拼主语时先摘掉，免得「用户 用户拍了拍…」 */
    const act = a.replace(/^我/, '');
    const who = from === 'me' ? me : peer;
    const other = from === 'me' ? peer : me;
    if (fmt === 'subj') return who + ' ' + act;
    if (fmt === 'tpl') {
      const t = String(tpl == null ? '' : tpl).trim() || POKE_TPL_DEF;
      return t.replace(/\{我\}/g, me)
        .replace(/\{TA\}/g, peer)
        .replace(/\{拍\}/g, who)
        .replace(/\{被拍\}/g, other)
        .replace(/\{动作\}/g, act);
    }
    if (from === 'me') return me + act.replace(/你(?!们)/g, peer);
    return peer + ' ' + act.replace(/你(?!们)/g, me);
  }

  /* 取某个渠道的整套回复配置：unified 用统一值，split 用该渠道自己的整套。
     channel：'chat' | 'sms' | 'dm' | 'qchat' | 'vchat' | 'music'。传 cfg 可避免重复读存储。 */
  function cfgFor(channel, cfg, cid) {
    const o = cfg || load(cid);
    const ch = (o && o.channels) || {};
    if (ch.mode === 'split' && ch[channel] && typeof ch[channel] === 'object') {
      /* 偷拿手机不分渠道，跟统一值走 */
      return Object.assign({}, ch[channel], { steal: o.steal });
    }
    return o;
  }

  /* 兼容旧调用：只要节奏。 */
  function paceFor(channel, cfg) {
    const c = cfgFor(channel, cfg);
    return (c && c.pace) || DEFAULTS.pace;
  }

  /* 第一次切到「分开」：把当前统一值整套复制给七个渠道。 */
  function seedFor(o) {
    return normBody({}, o || load());
  }

  /* ============================================================
     偷拿手机：TA 用我的口吻发一条
     · cards：字卡库「主字卡」（没有就退回通用回复卡）
     · mine ：我以前发过的文字 / emoji
     · fwd  ：聊天里现成的一条消息，原样转发
     ============================================================ */
  function stealOf(cfg) {
    const o = cfg || load();
    const s = (o && o.steal && typeof o.steal === 'object') ? o.steal : DEFAULTS.steal;
    return s;
  }

  function stealCards(doc) {
    const M = window.Y && window.Y.materials;
    if (!M || !M.pool) return [];
    const id = (doc && doc.profile && doc.profile.id) || 'ta';
    let list = [];
    try {
      if (M.invalidate) M.invalidate();
      list = M.pool(id, 'import.主字卡') || [];
      if (!list.length) list = M.pool(id, 'reply.通用') || [];
    } catch (e) { list = []; }
    return list.filter(function (x) {
      if (!x || x.kind === 'voice' || x.media === '语音') return false;
      return !!(x.text || x.title || x.name || x.src);
    });
  }
  function cardPayload(x) {
    const text = String((x && (x.text || x.title || x.name)) || '').trim();
    if (x && x.src) {
      return { kind: 'image', src: String(x.src), text: text, sticker: x.media === '表情包' ? 1 : 0 };
    }
    return { kind: 'text', text: text };
  }

  function myLines(doc) {
    const out = [];
    const list = (doc && Array.isArray(doc.messages)) ? doc.messages : [];
    list.forEach(function (m) {
      if (!m || m.from !== 'me' || m.viaPhone) return;
      const k = m.kind || 'text';
      if (k !== 'text' && k !== 'emoji') return;
      const t = String(m.text == null ? '' : m.text).trim();
      if (!t || t.length > 180) return;
      out.push(t);
    });
    return out;
  }

  function fwdList(doc) {
    const out = [];
    const list = (doc && Array.isArray(doc.messages)) ? doc.messages : [];
    list.forEach(function (m) {
      if (!m || m.viaPhone) return;
      const k = m.kind || 'text';
      if (k === 'text' || k === 'emoji') {
        const t = String(m.text == null ? '' : m.text).trim();
        if (t) {
          const item = { kind: k, text: t };
          if (k === 'emoji' && m.big) item.big = 1;
          out.push(item);
        }
        return;
      }
      if (k === 'sticker') {
        const ref = String(m.img || m.src || '');
        if (ref) out.push({ kind: 'sticker', src: ref, text: m.text || '表情包' });
        else if (m.text) out.push({ kind: 'sticker', text: m.text });
      }
      else if (k === 'card') out.push({ kind: 'card', text: m.text || '', card: m.card, url: m.url });
      else if (k === 'voice') out.push({ kind: 'voice', dur: Number(m.dur) || 4, audio: m.audio || '' });
      else if (k === 'image' || k === 'pic') {
        const ref = String(m.img || m.src || '');
        if (ref) out.push({ kind: 'image', src: ref, sticker: m.sticker ? 1 : 0, text: m.text || '' });
      }
      else if (k === 'gif') {
        const ref = String(m.img || m.src || '');
        if (ref) out.push({ kind: 'gif', src: ref, text: m.text || '[GIF]' });
      }
    });
    return out;
  }

  function pickOf(list) {
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }

  /* 返回 { source:'cards'|'mine'|'fwd', item }；调用方只负责落库和加 viaPhone */
  function pickSteal(doc, cfg) {
    const s = stealOf(cfg);
    if (!s.on) return null;
    const sources = [];
    if (s.cards) sources.push('cards');
    if (s.mine) sources.push('mine');
    if (s.fwd) sources.push('fwd');
    for (let i = sources.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = sources[i];
      sources[i] = sources[j];
      sources[j] = t;
    }
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      let item = null;
      if (src === 'cards') {
        const x = pickOf(stealCards(doc));
        if (x) item = cardPayload(x);
      } else if (src === 'mine') {
        const t = pickOf(myLines(doc));
        if (t) item = { kind: 'text', text: t };
      } else {
        item = pickOf(fwdList(doc));
      }
      if (item) return { source: src, item: item };
    }
    return null;
  }

  function makeStealRecord(item) {
    item = item || {};
    const at = Date.now();
    const uid = (window.Y && Y.util && Y.util.uid)
      ? Y.util.uid('steal-')
      : ('steal-' + at.toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36));
    const m = {
      id: uid,
      from: 'me',
      kind: item.kind || 'text',
      text: String(item.text == null ? '' : item.text),
      at: at,
      viaPhone: 1
    };
    if (item.dur) m.dur = Number(item.dur) || 0;
    if (item.audio) m.audio = item.audio;
    if (item.img) m.img = item.img;
    if (item.src) m.img = item.src;
    if (item.sticker) m.sticker = 1;
    if (item.quote) m.quote = item.quote;
    if (item.kao) m.kao = item.kao;
    if (item.card) m.card = item.card;
    if (item.url) m.url = item.url;
    if (item.big) m.big = 1;
    return m;
  }

  /* ============================================================
     跟随当前聊天框
     · markActiveBox(box, cid)：在某个聊天框发消息 / 打开会话时记一笔
       （落在 YanioChatPerm 的 active.<cid>，不新增存储键）
     · followState(cid)：读回复设置的 follow 开关与时间窗，返回当前还在跟随的框
       { on, box, at, windowMs, expired }；关掉时 on=false，按聊天框权限手动挑框
     ============================================================ */
  function permApi() {
    try {
      if (window.YanioChatPerm) return window.YanioChatPerm;
      if (window.Y && window.Y.chatPerm) return window.Y.chatPerm;
      if (window.parent && window.parent !== window && window.parent.YanioChatPerm) return window.parent.YanioChatPerm;
    } catch (e) {}
    return null;
  }
  function followMs(f) {
    const o = f || DEFAULTS.follow;
    const u = U.timeUnitOf ? U.timeUnitOf(o.windowUnit) : 'min';
    if (U.timeMs) return U.timeMs(o.window, u, DEFAULTS.follow.window, DEFAULTS.follow.windowUnit);
    const k = ({ s: 1000, min: 60000, h: 3600000 })[u] || 60000;
    return (Number(o.window) || DEFAULTS.follow.window) * k;
  }
  function markActiveBox(box, cid) {
    const P = permApi();
    if (!P || typeof P.markActive !== 'function') return false;
    try { return !!P.markActive(box, cid || undefined); } catch (e) { return false; }
  }
  function followState(cid) {
    const id = cid == null || cid === '' ? activeCid() : String(cid);
    let f = DEFAULTS.follow;
    try { f = load(id).follow || DEFAULTS.follow; } catch (e) { f = DEFAULTS.follow; }
    if (!f.on) return { on: false, box: '', at: 0, windowMs: followMs(f), expired: false };
    const P = permApi();
    let la = null;
    try { if (P && typeof P.lastActive === 'function') la = P.lastActive(id); } catch (e) { la = null; }
    const winMs = followMs(f);
    if (!la || !la.box || !la.at) return { on: true, box: '', at: 0, windowMs: winMs, expired: true };
    const age = Date.now() - (Number(la.at) || 0);
    if (age > winMs) return { on: true, box: '', at: Number(la.at) || 0, windowMs: winMs, expired: true };
    return { on: true, box: la.box, at: Number(la.at) || 0, windowMs: winMs, expired: false };
  }

  Y.reply = {
    KEY: KEY,
    SYMS: SYMS.slice(),
    CHANNELS: clone(CHANNELS),
    DEFAULTS: clone(DEFAULTS),
    load: load,
    save: save,
    reset: reset,
    normalize: normalize,
    POKE_FMTS: POKE_FMTS.slice(),
    POKE_FMT_NAME: clone(POKE_FMT_NAME),
    POKE_TPL_DEF: POKE_TPL_DEF,
    setPokeFormat: setPokeFormat,
    pokeCfgFor: pokeCfgFor,
    pokeBindFormat: pokeBindFormat,
    pokeUnbindFormat: pokeUnbindFormat,
    pokeSay: pokeSay,
    paceFor: paceFor,
    cfgFor: cfgFor,
    seedFor: seedFor,
    pickSteal: pickSteal,
    makeStealRecord: makeStealRecord,
    markActiveBox: markActiveBox,
    followState: followState
  };
})();
