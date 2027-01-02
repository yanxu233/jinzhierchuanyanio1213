/* yanio · 桌面：设置
   个人资料 + 回复设置（参考序字卡，参数存在 yanio.reply.v1） */
(function () {
  const H = window.Home;
  const esc = H.esc;
  const Y = window.Y;
  const RK = Y.recordkit || {};

  let settingsTab = 'reply';
  let settingsCid = '';
  let relayViewEl = null;
  let pendingTab = '';
  /* 时间单位（秒 / 分钟 / 小时）统一走 shared/util 的换算；缺省按分钟兼容旧档 */
  const TU = (Y && Y.util) || {};
  function timeUnitOf(u) { return TU.timeUnitOf ? TU.timeUnitOf(u) : ((u === 's' || u === 'h') ? u : 'min'); }
  function timeNorm(v, u, def, defUnit, allowZero) {
    if (TU.timeNorm) return TU.timeNorm(v, u, def, defUnit, allowZero);
    var n = Number(v);
    if (!isFinite(n)) n = def == null ? 1 : def;
    if (allowZero && n <= 0) return 0;
    return Math.round(n * 1e6) / 1e6;
  }
  function timeText(v, u, def, defUnit, allowZero) {
    if (TU.timeText) return TU.timeText(v, u, def, defUnit, allowZero);
    return timeNorm(v, u, def, defUnit, allowZero) + ' ' + ((TU.TIME_LABELS && TU.TIME_LABELS[timeUnitOf(u)]) || '分钟');
  }
  function timeConvert(v, from, to, allowZero) {
    if (TU.timeConvert) return TU.timeConvert(v, from, to, allowZero);
    return Math.round(Number(v) * 1e6) / 1e6;
  }
  function rangeText(minV, maxV, u, defMin, defMax, defUnit, allowZero) {
    const a = timeNorm(minV, u, defMin, defUnit, allowZero);
    const b = Math.max(a, timeNorm(maxV, u, defMax, defUnit, allowZero));
    const lab = (TU.TIME_LABELS && TU.TIME_LABELS[timeUnitOf(u)]) || '分钟';
    function fmt(n) { return String(Math.round(n * 1e6) / 1e6); }
    return fmt(a) + '~' + fmt(b) + ' ' + lab;
  }
  function unitSel(attr, key, unit) {
    if (TU.unitSegHTML) return TU.unitSegHTML(attr, key, unit);
    const u = timeUnitOf(unit);
    const L = (TU.TIME_LABELS) || { s: '秒', min: '分钟', h: '小时' };
    return '<select class="unit-seg-sel" ' + attr + '="' + key + '" aria-label="时间单位">' +
      ['s', 'min', 'h'].map(function (k) {
        return '<option value="' + k + '"' + (u === k ? ' selected' : '') + '>' + L[k] + '</option>';
      }).join('') +
    '</select>';
  }
  function timeWrap(inp, attr, key, unit) {
    return '<span class="rp-time">' + inp + unitSel(attr, key, unit) + '</span>';
  }
  function syncUnitSel(sel) { if (TU.syncUnitSeg) TU.syncUnitSeg(sel); }
  function timeRange(inpA, inpB, attr, key, unit) {
    return '<span class="rp-time rp-range">' + inpA + '<em>–</em>' + inpB + unitSel(attr, key, unit) + '</span>';
  }
  let checkRecState = RK.createState();
  function settingsContactId() {
    const list = contactListSafe();
    if (!list.length) return 'ta';
    if (settingsCid && list.some(function (c) { return c.id === settingsCid; })) return settingsCid;
    try {
      const cur = window.Y && Y.contacts && Y.contacts.activeId ? Y.contacts.activeId() : '';
      if (cur && list.some(function (c) { return c.id === cur; })) return cur;
    } catch (e) {}
    return list[0].id || 'ta';
  }
  function settingsContactBar() {
    const list = contactListSafe();
    if (list.length < 2) return '';
    const cur = settingsContactId();
    const chips = list.map(function (c) {
      const nm = (window.Y && Y.contacts && Y.contacts.name) ? (Y.contacts.name(c.id, 'sms') || c.name || c.id) : (c.name || c.id);
      return '<button type="button" class="set-contact-chip' + (c.id === cur ? ' on' : '') + '" data-set-cid="' + esc(c.id) + '">' + esc(nm) + '</button>';
    }).join('');
    return '<div class="set-contact-bar"><span class="set-contact-k">正在设置联系人</span><div class="set-contact-chips">' + chips + '</div></div>';
  }
  function relayLoad() { return H.relay ? H.relay.load(settingsContactId()) : null; }
  function relaySave(o) { return H.relay ? H.relay.save(o, settingsContactId()) : null; }
  function R() { return Y.reply.load(settingsContactId()); }
  function M() { return Y.momentsConfig.load(settingsContactId()); }

  /* 雪迹查岗配置（与雪迹应用共用 yanio.snow.v1 的 settings.ext） */
  const SNOW_KEY = 'yanio.snow.v1';
  const SNOW_EXT_DEFAULT = {
    sendPct: 30, twoPct: 20, threePct: 5,
    momentOn: true, momentPct: 20,
    vchatOn: false, vchatPct: 20,
    qchatOn: false, qchatPct: 20,
    remindPct: 60, syncReply: false, migratedSyncReplyV2: true, nudgeCool: 15, nudgeCoolUnit: 'min', stealMomentPct: 45
  };
  function snowClampNum(v, def, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  function normSnowExt(raw) {
    const x = raw && typeof raw === 'object' ? raw : {};
    const legacy = x.migratedSyncReplyV2 !== true;
    return {
      sendPct: snowClampNum(x.sendPct, SNOW_EXT_DEFAULT.sendPct, 0, 100),
      twoPct: snowClampNum(x.twoPct, SNOW_EXT_DEFAULT.twoPct, 0, 100),
      threePct: snowClampNum(x.threePct, SNOW_EXT_DEFAULT.threePct, 0, 100),
      momentOn: x.momentOn !== false,
      momentPct: snowClampNum(x.momentPct, SNOW_EXT_DEFAULT.momentPct, 0, 100),
      vchatOn: x.vchatOn === true,
      vchatPct: snowClampNum(x.vchatPct, SNOW_EXT_DEFAULT.vchatPct, 0, 100),
      qchatOn: x.qchatOn === true,
      qchatPct: snowClampNum(x.qchatPct, SNOW_EXT_DEFAULT.qchatPct, 0, 100),
      remindPct: snowClampNum(x.remindPct, SNOW_EXT_DEFAULT.remindPct, 0, 100),
      /* 旧默认会把我的首次回复复制到其他查岗框；迁移后默认关闭，可在设置里重新打开 */
      syncReply: legacy ? false : x.syncReply !== false,
      migratedSyncReplyV2: true,
      nudgeCool: timeNorm(x.nudgeCool, x.nudgeCoolUnit, SNOW_EXT_DEFAULT.nudgeCool, SNOW_EXT_DEFAULT.nudgeCoolUnit),
      nudgeCoolUnit: timeUnitOf(x.nudgeCoolUnit),
      stealMomentPct: snowClampNum(x.stealMomentPct, SNOW_EXT_DEFAULT.stealMomentPct, 0, 100)
    };
  }
  function snowExt(cid) {
    const id = cid || settingsContactId();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SNOW_KEY) || 'null'); } catch (e) { raw = null; }
    let doc = raw;
    if (raw && typeof raw === 'object' && id !== 'ta') {
      const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
      doc = map && map[id] ? map[id] : null;
    }
    return normSnowExt(doc && doc.settings && doc.settings.ext);
  }
  function saveSnowExt(next, cid) {
    const id = cid || settingsContactId();
    const out = normSnowExt(next);
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SNOW_KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') raw = { v: 1, settings: {} };
    if (id === 'ta') {
      if (!raw.settings || typeof raw.settings !== 'object') raw.settings = {};
      raw.settings.ext = out;
    } else {
      if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
      let doc = raw.byContact[id];
      if (!doc || typeof doc !== 'object') doc = { settings: {} };
      if (!doc.settings || typeof doc.settings !== 'object') doc.settings = {};
      doc.settings.ext = out;
      raw.byContact[id] = doc;
    }
    let text = '';
    try {
      text = JSON.stringify(raw);
      localStorage.setItem(SNOW_KEY, text);
    } catch (e) {
      if (H.toast) H.toast('保存失败，请稍后再试');
      return out;
    }
    /* 通知同页的雪迹模块重新载入 DATA */
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: SNOW_KEY, newValue: text, oldValue: null, storageArea: localStorage, url: location.href });
      } catch (e2) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = SNOW_KEY;
        ev.newValue = text;
      }
      window.dispatchEvent(ev);
    } catch (e) {}
    return out;
  }
  function snowSwitch(key, on, small) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + (small ? ' small' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-snow-switch="' + key + '"><i></i></button>';
  }
  function snowNum(key, val, min, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max +
      '" value="' + val + '" data-snow-num="' + key + '">';
  }
  function syncSnow(el) {
    if (!el) return;
    const sx = snowExt();
    el.querySelectorAll('[data-snow-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const v = sx[input.dataset.snowNum];
      if (v != null && String(input.value) !== String(v)) input.value = v;
    });
    el.querySelectorAll('[data-snow-unit]').forEach(function (sel) {
      const u = timeUnitOf(sx[sel.dataset.snowUnit]);
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
    el.querySelectorAll('[data-snow-switch]').forEach(function (btn) {
      const on = !!sx[btn.dataset.snowSwitch];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-snow-sum]').forEach(function (node) {
      node.textContent = '外发 ' + sx.sendPct + '% · 提醒 ' + sx.remindPct + '% · 追问 ' + timeText(sx.nudgeCool, sx.nudgeCoolUnit, 15, 'min');
    });
  }
  /* 给动态设置页提示：当前是否有可用的发圈文字 / 配图字卡（只做提示，不改配置） */
  function mCardState() {
    const Mat = Y && Y.materials;
    if (!Mat || typeof Mat.pool !== 'function') return null;
    let id = 'ta';
    try { const c = typeof H.contact === 'function' ? H.contact('moments', settingsContactId()) : null; if (c && c.id) id = c.id; else id = settingsContactId(); } catch (e) { id = settingsContactId(); }
    function countText(paths) {
      let n = 0;
      paths.forEach(function (p) {
        try {
          (Mat.pool(id, p) || []).forEach(function (x) {
            if (!x) return;
            const t = String(x.text || x.title || '').replace(/\s+/g, ' ').trim();
            if (t && t.length <= 180) n++;
          });
        } catch (e) {}
      });
      return n;
    }
    const momentPaths = ['moments.日常', 'moments.外出', 'moments.工作', 'moments.兴趣', 'moments.休息', 'moments.特别'];
    const chatPaths = ['import.主字卡'];
    try {
      (Mat.categories('chat') || []).forEach(function (c) {
        if (c && c.path && chatPaths.indexOf(c.path) < 0) chatPaths.push(c.path);
      });
    } catch (e) {}
    let images = 0;
    ['import.表情包', 'import.图片'].forEach(function (p) {
      try {
        (Mat.pool(id, p) || []).forEach(function (x) { if (x && x.src) images++; });
      } catch (e) {}
    });
    const momentN = countText(momentPaths);
    const chatN = countText(chatPaths);
    const captionN = countText(['moments.截图配文']);
    return {
      moment: momentN,
      chat: chatN,
      caption: captionN,
      normalText: momentN + chatN,
      shotCaption: momentN + chatN + captionN,
      images: images
    };
  }
  function mCardNotes(pool) {
    const warnNormal = pool && pool.normalText === 0
      ? '<p class="rp-hint" style="color:#a5524c">⚠ 现在没有任何启用的发圈文字字卡（发动态字卡 / 聊天字卡，包括兜底系统卡都被关闭了），TA 会暂时发不出动态。请到「字卡库」添加字卡，或检查字卡开关 / 启用状态。</p>'
      : '';
    const warnShot = pool && pool.shotCaption === 0
      ? '<p class="rp-hint" style="color:#a5524c">⚠ 现在没有任何可用的截图配文（发动态 / 聊天 / 截图配文相关字卡都关闭了），截图动态会发不出来并提醒你。请到「字卡库」添加字卡，或检查字卡开关 / 启用状态。</p>'
      : '';
    const imgNote = pool && pool.images === 0
      ? '<p class="rp-hint">提示：字卡库 → 聊天 → 表情包 / 图片 里还没有启用的图片字卡，「带图片 / 追加图片」概率暂时不会生效。</p>'
      : '';
    const capNote = pool && pool.caption === 0 && pool.shotCaption > 0
      ? '<p class="rp-hint">提示：截图配文当前 0 张；抽到截图配文时会改用已启用的发动态 / 聊天字卡兜底，不会卡住截图动态。</p>'
      : '';
    return { normal: warnNormal + imgNote, shot: warnShot + capNote + imgNote };
  }
  function mPoolCountText(pool, which) {
    if (!pool) return '字卡模块未加载。';
    if (which === 'shot') return '截图配文 ' + pool.caption + ' 张 · 图片/表情包 ' + pool.images + ' 张。';
    return '发动态字卡 ' + pool.moment + ' 张 · 聊天字卡 ' + pool.chat + ' 张 · 图片/表情包 ' + pool.images + ' 张。';
  }
  function syncMomentsPool(el) {
    if (!el) return;
    const pool = mCardState();
    const notes = mCardNotes(pool);
    el.querySelectorAll('[data-mm-poolnotes]').forEach(function (node) {
      const key = node.dataset.mmPoolnotes;
      if (notes[key] != null) node.innerHTML = notes[key];
    });
    el.querySelectorAll('[data-mm-poolcount]').forEach(function (node) {
      node.textContent = mPoolCountText(pool, node.dataset.mmPoolcount);
    });
  }
  function get(o, path) {
    return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o);
  }
  function set(o, path, v) {
    const keys = path.split('.');
    let cur = o;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = v;
  }

  function sw(path, on, small) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + (small ? ' small' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-rp-switch="' + path + '"><i></i></button>';
  }
  function num(path, val, min, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max +
      '" value="' + val + '" data-rp-num="' + path + '">';
  }
  function tile(label, ctrl) {
    return '<div class="rp-tile"><span class="rp-tile-k">' + label + '</span>' +
      '<div class="rp-num">' + ctrl + '</div></div>';
  }
  function card(id, title, sum, on, inner) {
    return '<div class="rp-card" data-rp-row="' + id + '">' +
      '<div class="rp-top">' +
        '<span class="rp-name">' + title + '</span>' +
        (sum ? '<span class="rp-badge" data-rp-sum="' + id + '">' + sum + '</span>' : '') +
        (on == null ? '' : sw(id + '.on', on)) +
      '</div>' +
      (inner ? '<div class="rp-fields">' + inner + '</div>' : '') +
    '</div>';
  }
  function group(key, no, title, inner) {
    return '<div class="rp-group" data-rp-group="' + key + '">' +
      '<h4 class="rp-gt"><span>' + no + '</span>' + title + '</h4>' + inner + '</div>';
  }
  function line(label, hint, ctrl, col) {
    return '<div class="rp-line' + (col ? ' col' : '') + '"><span class="rp-k">' + label +
      (hint ? '<small>' + hint + '</small>' : '') + '</span>' + ctrl + '</div>';
  }

  function paceSum(o) {
    if (o.channels && o.channels.mode === 'split') {
      return (Y.reply.CHANNELS || []).map(function (c) {
        const p = o.channels[c.id];
        return c.name + ' ' + (p ? p.min + '~' + p.max + '·' + p.bubbles + '条' : '—');
      }).join(' · ');
    }
    return o.pace.min + '~' + o.pace.max + ' 秒 · 最多 ' + o.pace.bubbles + ' 条';
  }

  function summaries(o) {
    return {
      pace: paceSum(o),
      name: o.name.on ? (o.name.mode === 'fast' ? '开 · 立即回一条' : '开 · 按回复节奏') : '关 · 名字不可点',
      rn: o.rn.on ? (o.rn.pct + '%' + (o.rn.tipOn ? ' · 换说明语 ' + o.rn.tipPct + '%' : ' · 固定一句')) : '关',
      multi: o.multi.on ? (o.multi.pct + '% · ' + o.multi.min + '~' + o.multi.max + ' 张 · ' + (o.multi.rand ? '随机标点' : '固定空格')) : '关',
      poke: o.poke.on ? o.poke.pct + '%' : '关',
      media: o.media.on ? ('表情包 ' + o.media.sticker + ' · 图 ' + o.media.image + ' · 语音 ' + o.media.voice + ' · emoji ' + o.media.emoji + ' · 大表情 ' + o.media.bigEmoji) : '关',
      kao: o.kao.on ? o.kao.pct + '%' : '关',
      quote: o.quote.on ? ('你的 ' + o.quote.pct + '% · 自己 ' + o.quote.selfPct + '%') : '关',
      react: o.react.on ? o.react.pct + '%' : '关',
      recall: o.recall.on ? (o.recall.pct + '% · 补发 ' + o.recall.refixPct + '% · 回复后 ' + (o.recall.afterPct == null ? 8 : o.recall.afterPct) + '%') : '关',
      steal: o.steal.on ? (o.steal.pct + '% · 冷却 ' + timeText(o.steal.cool, o.steal.coolUnit, 20, 'min')) : '关',
      fav: (o.fav && o.fav.on)
        ? ('我发 ' + o.fav.msgMinePct + '% · 自己 ' + o.fav.msgSelfPct + '% · 动态 ' + o.fav.postMinePct + '%')
        : '关'
    };
  }

  /* ---------------- 联系人：主动消息 / 监视转发 ---------------- */
  function rsw(key, on, small) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + (small ? ' small' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-relay-switch="' + key + '"><i></i></button>';
  }
  function rnum(key, val, min, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max +
      '" value="' + val + '" data-relay-num="' + key + '">';
  }
  const PRO_UNIT_FACTOR = { s: 1, min: 60, h: 3600 };
  const PRO_UNIT_LABEL = { s: '秒', min: '分钟', h: '小时' };
  const PRO_UNIT_MAX = { s: 172800, min: 2880, h: 48 };
  function proUnit(p) { return p && PRO_UNIT_FACTOR[p.unit] ? p.unit : 'min'; }
  function proNum(v) {
    const n = Number(v);
    if (!isFinite(n)) return '0';
    return String(Math.round(n * 1000) / 1000);
  }
  function relaySum(o) {
    const p = o.proactive, f = o.fwd;
    return {
      proactive: p.on ? (p.pct + '% · ' + proNum(p.min) + '~' + proNum(p.max) + ' ' + PRO_UNIT_LABEL[proUnit(p)]) : '关',
      fwd: f.on ? (f.pct + '% · ' + (((f.chat ? '聊天 ' : '') + (f.sms ? '短信/私信' : '')).trim() || '没有来源') + ' · 冷却 ' + timeText(f.cool, f.coolUnit, 15, 'min')) : '关'
    };
  }

  /* 多联系人：给权重输入框列出通讯录里的联系人（空＝默认 100，0＝不会被抽到） */
  function contactListSafe() {
    try { return (window.Y && Y.contacts && Y.contacts.list) ? Y.contacts.list() : []; } catch (e) { return []; }
  }
  function contactWeightRows(prefix, weights, attr) {
    const list = contactListSafe();
    if (!list.length) return '';
    const wmap = (weights && typeof weights === 'object') ? weights : {};
    return list.map(function (c) {
      const raw = Object.prototype.hasOwnProperty.call(wmap, c.id) ? wmap[c.id] : 100;
      const v = isFinite(Number(raw)) ? Number(raw) : 100;
      const nm = (window.Y && Y.contacts && Y.contacts.name) ? (Y.contacts.name(c.id, 'sms') || c.name || c.id) : (c.name || c.id);
      return '<label class="rp-line"><span class="rp-k">' + esc(nm) + '<small>抢手机 / 查岗权重（0–100）</small></span>' +
        '<div class="rp-num"><input class="rp-input" type="number" inputmode="numeric" min="0" max="100" value="' + v +
        '" data-' + attr + '="' + esc(prefix + '.' + c.id) + '"></div></label>';
    }).join('');
  }
  /* ---------------- 独立查岗（设置 → 查岗 01） ---------------- */
  const CHECK_LABEL = { chat: '聊天', sms: '短信', dm: '私信' };
  function checkSum(ck) {
    if (!ck || !ck.on) return '关';
    return (ck.auto ? ('每 ' + timeText(ck.every, ck.everyUnit, 30, 'min') + ' · ' + ck.pct + '%') : '仅手动') + ' · 追问 ' + timeText(ck.nudgeCool, ck.nudgeCoolUnit, 15, 'min');
  }
  function checkPresetsHtml() {
    if (!window.YanioCheck || typeof window.YanioCheck.builtinPools !== 'function') return '';
    const P = window.YanioCheck.builtinPools();
    function lis(arr) {
      return (arr || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    }
    return '<details class="check-presets">' +
      '<summary>查看字卡库里的查岗专属系统预设文案（小概率命中）</summary>' +
      '<div class="check-preset-col"><b>开场查岗</b><ul>' + lis(P.open) + '</ul></div>' +
      '<div class="check-preset-col"><b>未回追问</b><ul>' + lis(P.nudge) + '</ul></div>' +
      '<div class="check-preset-col"><b>收网反馈</b><ul>' + lis(P.close) + '</ul></div>' +
    '</details>';
  }
  const CHECK_STEAL_NAME = { chat: '聊天偷发', sms: '短信偷发', dm: '私信偷发', like: '偷赞', comment: '偷评', repost: '偷转', post: '发动态' };
  const CHECK_STATUS_NAME = { direct: '直接更换', request: '提出申请', 'request-direct': '申请已通过', 'request-declined': '申请被拒' };
  function checkRecStateText(r) {
    return r.state === 'replied'
      ? ('已在' + (CHECK_LABEL[r.repliedIn] || '消息') + '回复' + (r.feedbackAt ? ' · 已收网' : ''))
      : (r.state === 'closed' ? '没有回复 · 已结束' : (r.nudged ? '已追问 · 等回复' : '等回复'));
  }
  function checkRecFields(r) {
    const chs = (r.channels || []).map(function (ch) { return CHECK_LABEL[ch] || ch; }).join(' / ');
    const extra = [];
    if (r.steal) extra.push('偷拿：' + (CHECK_STEAL_NAME[r.steal] || r.steal));
    if (r.statusAction) extra.push('换状态：' + (CHECK_STATUS_NAME[r.statusAction] || r.statusAction));
    return [
      r.contactName || '', chs, r.text || '', checkRecStateText(r), extra.join(' '),
      H.hm(Number(r.at) || Date.now()), RK.dayLabel ? RK.dayLabel(Number(r.at) || 0) : '',
      r.state === 'pending' ? '等回复 进行中' : '已回应 已结束'
    ];
  }
  function checkRecListHtml(checks, parsed) {
    const list = Array.isArray(checks) ? checks : [];
    const filtered = RK.filter(list, {
      state: checkRecState,
      ts: function (r) { return r.at; },
      fields: checkRecFields
    }).list;
    if (!filtered.length) {
      return '<p class="rp-hint">' + (RK.stateHasFilter(checkRecState) ? '没有匹配的查岗记录。' : '还没有查岗记录。点上面的「让 TA 查岗」或等自动查岗发起。') + '</p>';
    }
    const groups = RK.groups(filtered, { ts: function (r) { return r.at; }, state: checkRecState });
    return RK.groupsHtml(groups, {
      state: checkRecState,
      dayItemsClass: 'check-recs',
      renderItem: function (r) {
        const chs = (r.channels || []).map(function (ch) { return CHECK_LABEL[ch] || ch; }).join(' / ');
        const extra = [];
        if (r.steal) extra.push('偷拿：' + (CHECK_STEAL_NAME[r.steal] || r.steal));
        if (r.statusAction) extra.push('换状态：' + (CHECK_STATUS_NAME[r.statusAction] || r.statusAction));
        const hi = function (v) { return parsed ? RK.highlight(v || '', parsed) : esc(v || ''); };
        return '<div class="check-rec' + (r.state === 'pending' ? ' on' : '') + '">' +
          '<div class="check-rec-top"><b>' + hi((r.contactName ? r.contactName + ' · ' : '') + chs) + '</b><em>' + esc(H.hm(Number(r.at) || Date.now())) + '</em></div>' +
          '<p class="check-rec-text">「' + hi(r.text || '') + '」</p>' +
          '<div class="check-rec-meta">' + hi(checkRecStateText(r)) + (extra.length ? ' · ' + hi(extra.join(' · ')) : '') + '</div>' +
        '</div>';
      }
    });
  }
  function checkRecordsHtml(checks) {
    const list = Array.isArray(checks) ? checks : [];
    if (!list.length) return '<p class="rp-hint" data-check-empty>还没有查岗记录。点上面的「让 TA 查岗」或等自动查岗发起。</p>';
    const filtered = RK.filter(list, {
      state: checkRecState,
      ts: function (r) { return r.at; },
      fields: checkRecFields
    }).list;
    return '<div class="check-recs-wrap">' +
      RK.barHtml({
        id: 'check-q',
        state: checkRecState,
        total: list.length,
        shown: filtered.length,
        placeholder: '搜查岗文案、框、状态或日期… 多词/“短语”/-排除'
      }) +
      '<div data-check-list>' + checkRecListHtml(list, RK.parseQuery(checkRecState.query)) + '</div>' +
    '</div>';
  }
  function refreshCheckRecs(wrap) {
    if (!wrap || !wrap.isConnected) return;
    const list = (relayLoad().checks || []);
    const box = wrap.querySelector('[data-check-list]');
    if (box) box.innerHTML = checkRecListHtml(list, RK.parseQuery(checkRecState.query));
    const filtered = RK.filter(list, { state: checkRecState, ts: function (r) { return r.at; }, fields: checkRecFields }).list;
    const cnt = wrap.querySelector('[data-rk-count]');
    if (cnt) cnt.textContent = RK.countText(filtered.length, list.length, RK.stateHasFilter(checkRecState));
  }
  function bindCheckRecs(wrap) {
    if (wrap && RK.bind) RK.bind(wrap, { state: checkRecState, onChange: function () { refreshCheckRecs(wrap); } });
  }
  function paintCheckRecs(wrap) {
    if (!wrap) return;
    wrap.innerHTML = checkRecordsHtml(relayLoad().checks);
    bindCheckRecs(wrap);
  }

  function relayHtml() {
    if (!H.relay) return '';
    const o = relayLoad();
    const f = o.fwd, s = relaySum(o);
    const ck = o.check || H.relay.DEFAULTS.check;
    const r = R();
    const rs = summaries(r);
    const c = SC();
    const sx = snowExt();
    return group('g-check', '01', '独立查岗',
      '<div class="rp-card" data-check-card="main">' +
        '<div class="rp-top">' +
          '<span class="rp-name">独立查岗</span>' +
          '<span class="rp-badge" data-check-sum>' + checkSum(ck) + '</span>' +
          rsw('check.on', ck.on) +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            tile('每隔', timeWrap(rnum('check.every', ck.every, 0.001, 172800, true), 'data-relay-unit', 'check.everyUnit', ck.everyUnit)) +
            tile('触发概率', rnum('check.pct', ck.pct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('一次发 2 个框', rnum('check.twoPct', ck.twoPct, 0, 100) + '<em>%</em>') +
            tile('3 个框都发', rnum('check.threePct', ck.threePct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('未回追问冷却', timeWrap(rnum('check.nudgeCool', ck.nudgeCool, 0.001, 172800, true), 'data-relay-unit', 'check.nudgeCoolUnit', ck.nudgeCoolUnit)) +
          '</div>' +
          '<div class="rp-grid">' +
            tile('发到聊天权重', rnum('check.chatPct', ck.chatPct == null ? 100 : ck.chatPct, 0, 100) + '<em>%</em>') +
            tile('发到短信权重', rnum('check.smsPct', ck.smsPct == null ? 100 : ck.smsPct, 0, 100) + '<em>%</em>') +
            tile('发到私信权重', rnum('check.dmPct', ck.dmPct == null ? 100 : ck.dmPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('查岗联动抢手机概率', rnum('check.linkStealPct', ck.linkStealPct == null ? 100 : ck.linkStealPct, 0, 100) + '<em>%</em>') +
            tile('查岗联动换状态概率', rnum('check.linkStatusPct', ck.linkStatusPct == null ? 100 : ck.linkStatusPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('查岗专属文案概率', rnum('check.cardPct', ck.cardPct == null ? 10 : ck.cardPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          line('自动查岗', '按上面的间隔与概率自己发起，不用等雪迹', rsw('check.auto', ck.auto, true)) +
          line('允许多个联系人同时查岗', '关掉＝同一时间只允许一条待回复查岗；打开＝每个联系人各自可同时等回复', rsw('check.multiPending', ck.multiPending !== false, true)) +
          line('查岗时同步我的回复', '首次回复后以「查岗」副本同步到其他查岗框', rsw('check.syncReply', ck.syncReply !== false, true)) +
          '<div class="rp-line col"><span class="rp-k">查岗联系人权重<small>按权重随机选一位联系人查岗；0 不会被抽到，空着按 100</small></span>' +
            contactWeightRows('check.contactWeights', ck.contactWeights, 'relay-num') + '</div>' +
          '<div class="add-row"><span class="rp-hint add-note">想马上看效果，就让 TA 现在查一次岗（按上面的 2 / 3 框概率，不等冷却）。</span>' +
          '<button class="id-btn" type="button" id="check-now">让 TA 查岗</button></div>' +
          '<div class="add-row"><span class="rp-hint add-note">查岗专属文案在字卡库「查手机 → 查岗 → 查岗文案」，只按「查岗专属文案概率」命中；没命中从聊天字卡库（主字卡 / 回复字卡）完全随机抽一句。</span>' +
          '<button class="id-btn" type="button" id="check-manage">管理查岗文案</button></div>' +
          checkPresetsHtml() +
          '<div class="check-rec-title">最近查岗</div>' +
          '<div data-check-recs-wrap>' + checkRecordsHtml(o.checks) + '</div>' +
          '<p class="rp-hint">开场 / 追问 / 收网默认从聊天字卡库完全随机抽；只有「查岗专属文案概率」（默认 10%）命中时才读字卡库里已启用的查岗专属文案（未选分组的自建文案默认算开场），不会报「查到你在哪个框」。未回冷却后只追问一次；发起时按下方「偷拿手机」「换我的状态」的概率与冷却各掷一次；上一次还没收网前不会重复发起。</p>' +
        '</div>' +
      '</div>' +
      '<button class="rp-reset" type="button" id="check-reset">恢复独立查岗默认值</button>'
    ) +
    group('g-relay', '02', '跨页转发',
      '<div class="rp-card" data-relay-card="fwd">' +
        '<div class="rp-top">' +
          '<span class="rp-name">跨页转发</span>' +
          '<span class="rp-badge" data-relay-sum="fwd">' + s.fwd + '</span>' +
          rsw('fwd.on', f.on) +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            tile('概率', rnum('fwd.pct', f.pct, 0, 100) + '<em>%</em>') +
            tile('冷却', timeWrap(rnum('fwd.cool', f.cool, 0.001, 172800, true), 'data-relay-unit', 'fwd.coolUnit', f.coolUnit)) +
          '</div>' +
          line('查岗聊天', '你说的话转到短信 / 私信', rsw('fwd.chat', f.chat, true)) +
          line('查岗短信 / 私信', '你在两边说的话转到聊天', rsw('fwd.sms', f.sms, true)) +
          '<p class="rp-hint">长按消息可以手动转发，不受概率和冷却影响。</p>' +
        '</div>' +
      '</div>' +
      '<button class="rp-reset" type="button" id="relay-reset">恢复转发设置默认值</button>'
    ) +
    group('g-steal', '03', '偷拿手机',
      card('steal', 'TA 偷用我的手机发消息', rs.steal, r.steal.on,
        '<div class="rp-grid">' +
          tile('概率', num('steal.pct', r.steal.pct, 0, 100) + '<em>%</em>') +
          tile('冷却', timeWrap(num('steal.cool', r.steal.cool, 0.001, 172800, true), 'data-rp-unit', 'steal.coolUnit', r.steal.coolUnit)) +
        '</div>' +
        '<div class="rp-grid">' +
          tile('定时间隔', timeWrap(num('steal.timerMin', r.steal.timerMin, 0.001, 172800, true), 'data-rp-unit', 'steal.timerMinUnit', r.steal.timerMinUnit)) +
          tile('定时概率', num('steal.timerPct', r.steal.timerPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('发到聊天权重', num('steal.chatPct', r.steal.chatPct == null ? 34 : r.steal.chatPct, 0, 100) + '<em>%</em>') +
          tile('发到短信权重', num('steal.smsPct', r.steal.smsPct == null ? 33 : r.steal.smsPct, 0, 100) + '<em>%</em>') +
          tile('发到私信权重', num('steal.dmPct', r.steal.dmPct == null ? 33 : r.steal.dmPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('发到 qchat 权重', num('steal.qchatPct', r.steal.qchatPct == null ? 0 : r.steal.qchatPct, 0, 100) + '<em>%</em>') +
          tile('发到 vchat 权重', num('steal.vchatPct', r.steal.vchatPct == null ? 0 : r.steal.vchatPct, 0, 100) + '<em>%</em>') +
          tile('发到 tchat 权重', num('steal.tchatPct', r.steal.tchatPct == null ? 0 : r.steal.tchatPct, 0, 100) + '<em>%</em>') +
          tile('发到音乐私信权重', num('steal.musicPct', r.steal.musicPct == null ? 0 : r.steal.musicPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('优先动动态', num('steal.momentPct', r.steal.momentPct == null ? 50 : r.steal.momentPct, 0, 100) + '<em>%</em>') +
          tile('站内动态权重', num('steal.momentXPct', r.steal.momentXPct == null ? 100 : r.steal.momentXPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('vchat 朋友圈权重', num('steal.momentVchatPct', r.steal.momentVchatPct == null ? 0 : r.steal.momentVchatPct, 0, 100) + '<em>%</em>') +
          tile('qchat 空间权重', num('steal.momentQchatPct', r.steal.momentQchatPct == null ? 0 : r.steal.momentQchatPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('偷点赞概率', num('steal.likePct', r.steal.likePct == null ? 100 : r.steal.likePct, 0, 100) + '<em>%</em>') +
          tile('偷评论概率', num('steal.commentPct', r.steal.commentPct == null ? 100 : r.steal.commentPct, 0, 100) + '<em>%</em>') +
          tile('偷转推概率', num('steal.repostPct', r.steal.repostPct == null ? 100 : r.steal.repostPct, 0, 100) + '<em>%</em>') +
          tile('偷发动态概率', num('steal.postPct', r.steal.postPct == null ? 100 : r.steal.postPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-line col"><span class="rp-k">抢手机联系人权重<small>按权重随机选一位联系人抢手机；0 不会被抽到，空着按 100；消息标「由通讯录昵称发送」</small></span>' +
          contactWeightRows('steal.contactWeights', r.steal.contactWeights, 'rp-num') + '</div>' +
        line('定时偷拿', '按上面间隔单独掷概率', sw('steal.timerOn', r.steal.timerOn !== false, true)) +
        line('用字卡发', '从字卡库「主字卡」抽一张（公用 + 专属）', sw('steal.cards', r.steal.cards, true)) +
        line('用我说过的话', '从对应聊天框里随机截一句我以前发过的', sw('steal.mine', r.steal.mine, true)) +
        line('直接转发', '复制一条现成的消息', sw('steal.fwd', r.steal.fwd, true)) +
        line('偷点赞', '偷用我手机给 TA 在对应动态页的动态点赞', sw('steal.like', r.steal.like !== false, true)) +
        line('偷评论', '偷用我手机在对应动态页评论', sw('steal.comment', r.steal.comment !== false, true)) +
        line('偷转推', '偷用我手机转推动态（仅站内动态）', sw('steal.repost', r.steal.repost !== false, true)) +
        line('偷发动态', '偷用我手机在对应动态页发一条新动态', sw('steal.post', r.steal.post !== false, true)) +
        '<div class="add-row"><span class="rp-hint add-note">7 个聊天框权重 0 = 不往这个框偷发；动态平台权重 0 = 不往这页动。消息落进对应聊天框并标「由联系人昵称发送」。</span>' +
        '<button class="id-btn" type="button" id="steal-now">让 TA 偷发一条</button></div>' +
        '<div class="add-row"><span class="rp-hint add-note">指定聊天框：</span>' +
        '<button class="id-btn" type="button" id="steal-sms-now" aria-label="偷发短信">短信</button>' +
        '<button class="id-btn" type="button" id="steal-dm-now" aria-label="偷发私信">私信</button>' +
        '<button class="id-btn" type="button" data-steal-box="qchat">qchat</button>' +
        '<button class="id-btn" type="button" data-steal-box="vchat">vchat</button>' +
        '<button class="id-btn" type="button" data-steal-box="tchat">tchat</button>' +
        '<button class="id-btn" type="button" data-steal-box="music">音乐私信</button></div>' +
        '<div class="add-row"><span class="rp-hint add-note">动态（不指定页）：</span>' +
        '<button class="id-btn" type="button" id="steal-like-now" aria-label="动态偷赞">点赞</button>' +
        '<button class="id-btn" type="button" id="steal-comment-now" aria-label="动态偷评论">评论</button>' +
        '<button class="id-btn" type="button" id="steal-repost-now" aria-label="动态偷转推">转推</button>' +
        '<button class="id-btn" type="button" id="steal-post-now" aria-label="动态偷发">发动态</button></div>' +
        '<div class="add-row"><span class="rp-hint add-note">站内动态：</span>' +
        '<button class="id-btn" type="button" data-steal-moment="x:like">赞</button>' +
        '<button class="id-btn" type="button" data-steal-moment="x:comment">评</button>' +
        '<button class="id-btn" type="button" data-steal-moment="x:repost">转</button>' +
        '<button class="id-btn" type="button" data-steal-moment="x:post">发</button></div>' +
        '<div class="add-row"><span class="rp-hint add-note">vchat 朋友圈：</span>' +
        '<button class="id-btn" type="button" data-steal-moment="vchat:like">赞</button>' +
        '<button class="id-btn" type="button" data-steal-moment="vchat:comment">评</button>' +
        '<button class="id-btn" type="button" data-steal-moment="vchat:post">发</button></div>' +
        '<div class="add-row"><span class="rp-hint add-note">qchat 空间：</span>' +
        '<button class="id-btn" type="button" data-steal-moment="qchat:like">赞</button>' +
        '<button class="id-btn" type="button" data-steal-moment="qchat:comment">评</button>' +
        '<button class="id-btn" type="button" data-steal-moment="qchat:post">发</button></div>') +
      '<button class="rp-reset" type="button" id="steal-reset">恢复偷拿手机设置默认值</button>'
    ) +
    group('g-status', '04', '换我的状态',
      '<div class="rp-card" data-st-card="auto">' +
        '<div class="rp-top">' +
          '<span class="rp-name">悄悄换我的在线状态 / 心情</span>' +
          '<span class="rp-badge" data-st-sum="auto">' + statusSum(c) + '</span>' +
          ssw('enabled', c.enabled) +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            tile('直接更换', snum('directProb', c.directProb, 0, 100) + '<em>%</em>') +
            tile('申请更换', snum('requestProb', c.requestProb, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('最短间隔', timeWrap(snum('cooldownMin', c.cooldownMin, 0.001, 172800, true), 'data-st-unit', 'cooldownMinUnit', c.cooldownMinUnit)) +
          '</div>' +
          '<p class="rp-hint">梦角每回一条消息后掷一次。直接更换会用他的状态 / 心情字卡改你的在线状态或心情；申请更换会弹窗让你自己挑。冷却时间内不重复触发。</p>' +
        '</div>' +
      '</div>' +
      '<button class="rp-reset" type="button" id="status-reset">恢复状态设置默认值</button>'
    ) +
    group('g-fav', '05', '收藏',
      card('fav', '联系人自动收藏', rs.fav, r.fav && r.fav.on,
        '<div class="rp-grid">' +
          tile('收藏我发的消息', num('fav.msgMinePct', r.fav.msgMinePct, 0, 100) + '<em>%</em>') +
          tile('收藏自己发的消息', num('fav.msgSelfPct', r.fav.msgSelfPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-grid">' +
          tile('收藏我发的动态', num('fav.postMinePct', r.fav.postMinePct, 0, 100) + '<em>%</em>') +
          tile('收藏自己发的动态', num('fav.postSelfPct', r.fav.postSelfPct, 0, 100) + '<em>%</em>') +
        '</div>' +
        '<p class="rp-hint">聊天 / 短信 / 私信 / 动态都可以收藏并触发 TA 收藏：大概率收藏你发的，小概率收藏 TA 自己发的；查手机 → 收藏里两类分开显示。你在短信 / 私信长按消息也能直接收藏，动态右下角可以收藏 TA 的动态。</p>') +
      '<button class="rp-reset" type="button" id="fav-reset">恢复收藏设置默认值</button>'
    ) +
    group('g-snow', '06', '雪迹查岗',
      '<div class="rp-card" data-snow-card="check">' +
        '<div class="rp-top">' +
          '<span class="rp-name">雪迹多框查岗</span>' +
          '<span class="rp-badge" data-snow-sum>' + '外发 ' + sx.sendPct + '% · 提醒 ' + sx.remindPct + '% · 追问 ' + timeText(sx.nudgeCool, sx.nudgeCoolUnit, 15, 'min') + '</span>' +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            tile('联系人作品发到聊天框', snowNum('sendPct', sx.sendPct, 0, 100) + '<em>%</em>') +
            tile('作品发动态', snowNum('momentPct', sx.momentPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('只在雪迹时提醒查看', snowNum('remindPct', sx.remindPct, 0, 100) + '<em>%</em>') +
            tile('一次发 2 个框', snowNum('twoPct', sx.twoPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<div class="rp-grid">' +
            tile('3 个框都发', snowNum('threePct', sx.threePct, 0, 100) + '<em>%</em>') +
            tile('未回追问冷却', timeWrap(snowNum('nudgeCool', sx.nudgeCool, 0.001, 172800, true), 'data-snow-unit', 'nudgeCoolUnit', sx.nudgeCoolUnit)) +
          '</div>' +
          '<div class="rp-grid">' +
            tile('偷拿手机优先动动态', snowNum('stealMomentPct', sx.stealMomentPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          line('雪迹查岗同步我的回复', '首次回复后以「查岗」副本同步到其他查岗框', snowSwitch('syncReply', sx.syncReply !== false, true)) +
          '<p class="rp-hint">区间：概率 0–100%，冷却 1 秒–48 小时（单位可选秒 / 分钟 / 小时）。作品先按「发到聊天框」概率决定外发；外发时按「3 个框 / 2 个框」概率决定一次发 2~3 个框，否则发 1 个框；发到 2 个以上框即进入雪迹查岗（其余框标 fwd 查岗转发）。「发动态」独立生效。外发作品不计入桌面「雪迹」未读但保留记录；只留在雪迹里的作品按「只在雪迹时提醒查看」概率决定亮未读 / 弹通知。</p>' +
          '<p class="rp-hint">雪迹查岗触发时按「03 偷拿手机」的概率 / 冷却与「04 换我的状态」的直接 / 申请概率 / 冷却各掷一次；未回超过上面「未回追问冷却」后追问一次。雪迹记录保留完整查岗轨迹。</p>' +
        '</div>' +
      '</div>' +
      '<button class="rp-reset" type="button" id="snow-check-reset">恢复雪迹查岗设置默认值</button>'
    );
  }

  function relayPageHtml() {
    return '<div class="rp-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">CHECK</span>' +
        '<h3 class="rp-hero-t">TA 的查岗</h3>' +
        '<p class="rp-hero-p">TA 会自己来查岗，也会在两边的对话里悄悄看、偷用你的手机、悄悄换你的状态。多联系人时可在下面按联系人设置权重和渠道概率；主动消息在「主动」页。</p>' +
      '</div>' +
      relayHtml() +
    '</div>';
  }

  /* ---------------- 主动：TA 先开口 ---------------- */
  function proactivePageHtml() {
    if (!H.relay) return '';
    const o = relayLoad();
    const p = o.proactive, s = relaySum(o);
    const umax = 172800;
    const P = chatPermApi();
    const batchHtml = P ? cbMatrixHtml(P, null, 'proact') : '';
    return '<div class="rp-sec pro-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">PROACTIVE</span>' +
        '<h3 class="rp-hero-t">TA 主动找我</h3>' +
        '<p class="rp-hero-p">放着一阵没说话，TA 会自己找上门。默认跟随你正在聊的聊天框，也可以在「回复」页选择「自由挑选聊天框」，让 TA 在你勾选的七个聊天框之间轮流主动发；允许在哪些聊天框主动发消息可在「聊天框」页统一控制，多联系人时可直接在下方「批量权限」一次改全部联系人的七个聊天框。</p>' +
      '</div>' +
      '<div class="rp-jump">' +
        '<button type="button" data-pro-jump="g-pro">开关</button>' +
        '<button type="button" data-pro-jump="g-when">概率</button>' +
        '<button type="button" data-pro-jump="g-wait">间隔</button>' +
        (batchHtml ? '<button type="button" data-pro-jump="pro-batch">批量权限</button>' : '') +
      '</div>' +
      group('g-pro', '01', '主动消息',
        '<div class="rp-card pro-card" data-relay-card="proactive">' +
          '<div class="rp-top">' +
            '<span class="rp-name">主动找我</span>' +
            '<span class="rp-badge" data-relay-sum="proactive">' + s.proactive + '</span>' +
            rsw('proactive.on', p.on) +
          '</div>' +
          '<div class="rp-fields">' +
            '<p class="rp-hint">打开后，安静超过下面的随机间隔，TA 就会按概率先开口。默认发到你正在聊的聊天框，想让它也能发到其他聊天框，可在「回复」页的「主动消息发到哪」里改成自由挑选。</p>' +
            '<div class="add-row"><span class="rp-hint add-note">主动消息发到哪些聊天框？</span>' +
            '<button class="id-btn" type="button" id="pro-follow-jump">选择主动聊天框</button></div>' +
          '</div>' +
        '</div>'
      ) +
      group('g-when', '02', '触发概率',
        '<div class="rp-card">' +
          '<div class="rp-grid one">' +
            tile('每次到点开口的概率', rnum('proactive.pct', p.pct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<p class="rp-hint">安静超过间隔后按概率掷一次；没掷中会再等一轮随机间隔。免打扰时段不主动发。</p>' +
        '</div>'
      ) +
      group('g-wait', '03', '间隔（默认 1~10 分钟）',
        '<div class="rp-card">' +
          '<div class="rp-grid">' +
            tile('最短间隔', timeWrap(rnum('proactive.min', p.min, 0.001, umax, true), 'data-relay-unit', 'proactive.unit', p.unit)) +
            tile('最长间隔', timeWrap(rnum('proactive.max', p.max, 0.001, umax, true), 'data-relay-unit', 'proactive.unit', p.unit)) +
          '</div>' +
          '<p class="rp-hint">距上次消息超过最短~最长之间的随机时间后，TA 才会冒出来。点数值右侧的单位可在秒 / 分钟 / 小时之间切换，切换时自动换算当前数值；区间上限 48 小时。</p>' +
          '<div class="add-row"><span class="rp-hint add-note">想立刻看看效果，就让 TA 现在发一条。</span>' +
          '<button class="id-btn" type="button" id="pro-now">让 TA 现在发一条</button></div>' +
        '</div>'
      ) +
      (batchHtml ? group('pro-batch', '04', '多联系人主动权限', batchHtml) : '') +
      '<button class="rp-reset" type="button" id="pro-reset">恢复主动设置默认值</button>' +
    '</div>';
  }

  function syncRelay(el) {
    syncSnow(el);
    if (!H.relay) return;
    const o = relayLoad();
    const s = relaySum(o);
    el.querySelectorAll('[data-check-sum]').forEach(function (node) {
      node.textContent = checkSum(o.check);
    });
    el.querySelectorAll('[data-check-card]').forEach(function (card) {
      card.classList.toggle('off', !(o.check && o.check.on));
    });
    el.querySelectorAll('[data-relay-sum]').forEach(function (node) {
      const txt = s[node.dataset.relaySum];
      if (txt != null) node.textContent = txt;
    });
    el.querySelectorAll('[data-relay-switch]').forEach(function (btn) {
      const on = !!get(o, btn.dataset.relaySwitch);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-relay-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const v = get(o, input.dataset.relayNum);
      if (v != null && String(input.value) !== String(v)) input.value = v;
    });
    el.querySelectorAll('[data-relay-unit]').forEach(function (sel) {
      const u = timeUnitOf(get(o, sel.dataset.relayUnit));
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
    el.querySelectorAll('[data-relay-card]').forEach(function (card) {
      const g = o[card.dataset.relayCard];
      card.classList.toggle('off', !(g && g.on));
    });
    syncMatrix(el);
  }

  function bindRelay(el) {
    if (!H.relay) return;
    el.addEventListener('click', function (e) {
      if (e.target.closest('#pro-follow-jump')) {
        settingsTab = 'reply';
        paintSettings(el);
        try {
          const g = el.querySelector('[data-rp-group="g-follow"]');
          if (g) el.scrollTop = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
        } catch (err) {}
        return;
      }
      const jump = e.target.closest('[data-pro-jump]');
      if (jump) {
        const g = el.querySelector('[data-rp-group="' + jump.dataset.proJump + '"]');
        if (g) {
          const top = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
          el.scrollTop = top;
        }
        return;
      }
      const sw = e.target.closest('[data-relay-switch]');
      if (sw) {
        e.preventDefault();
        const o = relayLoad();
        const path = sw.dataset.relaySwitch;
        set(o, path, !get(o, path));
        relaySave(o);
        syncRelay(el);
        return;
      }
      if (e.target.closest('#relay-reset')) {
        H.confirm('恢复默认', '把跨页转发恢复默认值？不会动主动消息和聊天记录。', '恢复').then(function (ok) {
          if (!ok) return;
          const o = relayLoad();
          o.fwd = JSON.parse(JSON.stringify(H.relay.DEFAULTS.fwd));
          relaySave(o);
          syncRelay(el);
          H.toast('转发设置已恢复默认');
        });
        return;
      }
      if (e.target.closest('#steal-reset')) {
        H.confirm('恢复默认', '把偷拿手机恢复默认值？不会动聊天记录。', '恢复').then(function (ok) {
          if (!ok) return;
          const r = R();
          r.steal = JSON.parse(JSON.stringify(Y.reply.DEFAULTS.steal));
          Y.reply.save(r, settingsContactId());
          paintSettings(el);
          H.toast('偷拿手机设置已恢复默认');
        });
        return;
      }
      if (e.target.closest('#pro-reset')) {
        H.confirm('恢复默认', '把主动消息恢复默认值？不会动聊天记录。', '恢复').then(function (ok) {
          if (!ok) return;
          const o = relayLoad();
          o.proactive = JSON.parse(JSON.stringify(H.relay.DEFAULTS.proactive));
          relaySave(o);
          const top = el.scrollTop;
          paintSettings(el);
          el.scrollTop = top;
          H.toast('主动设置已恢复默认');
        });
        return;
      }
      if (e.target.closest('#pro-now')) {
        const o = relayLoad();
        if (!o.proactive.on) { H.toast('先打开「主动找我」'); return; }
        if (typeof H.contactPoke !== 'function') { H.toast('主动消息还没准备好'); return; }
        H.contactPoke(null, { cid: settingsContactId() });
        H.toast('TA 正在来找你');
        return;
      }
      if (e.target.closest('#check-now')) {
        const o = relayLoad();
        if (!o.check || !o.check.on) { H.toast('先打开「独立查岗」'); return; }
        if (!window.YanioCheck || typeof window.YanioCheck.start !== 'function') { H.toast('查岗还没准备好'); return; }
        const res = window.YanioCheck.start({ manual: true, contactId: settingsContactId() });
        if (res && res.ok) {
          const chs = (res.record.channels || []).map(function (ch) { return CHECK_LABEL[ch] || ch; }).join(' / ');
          H.toast('TA 开始查岗了 · 已发到 ' + chs);
          syncRelay(el);
          const wrap = el.querySelector('[data-check-recs-wrap]');
          if (wrap) paintCheckRecs(wrap);
        } else if (res && res.reason === 'pending') H.toast('上一次查岗还在等回复');
        else if (res && res.reason === 'dnd') H.toast('免打扰中，稍后再试');
        else if (res && res.reason === 'empty') H.toast('字卡库没有可用的查岗文案或聊天字卡，请添加或启用');
        else if (res && res.reason === 'perm') H.toast('雪迹发送权限里没有勾选聊天 / 短信 / 私信，请到「聊天框」页勾选');
        else H.toast('这次没发出去，请稍后再试');
        return;
      }
      if (e.target.closest('#check-manage')) {
        H.cardsInit = { src: 'added', grp: 'phone', app: 'check', catFilter: 'check.查岗文案', addOpen: true };
        if (typeof H.openApp === 'function') H.openApp('cards');
        return;
      }
      if (e.target.closest('#check-reset')) {
        H.confirm('恢复默认', '把独立查岗恢复默认值？不会动已有的查岗记录、聊天记录和雪迹查岗设置。', '恢复').then(function (ok) {
          if (!ok) return;
          const o = relayLoad();
          o.check = JSON.parse(JSON.stringify(H.relay.DEFAULTS.check));
          relaySave(o);
          paintSettings(el);
          H.toast('独立查岗设置已恢复默认');
        });
        return;
      }
      const snowSw = e.target.closest('[data-snow-switch]');
      if (snowSw) {
        e.preventDefault();
        const sx = snowExt();
        const key = snowSw.dataset.snowSwitch;
        sx[key] = !sx[key];
        saveSnowExt(sx);
        syncSnow(el);
        return;
      }
      if (e.target.closest('#snow-check-reset')) {
        H.confirm('恢复默认', '把雪迹查岗设置恢复默认值？不会动雪迹作品、聊天记录和提醒未读。', '恢复').then(function (ok) {
          if (!ok) return;
          saveSnowExt(JSON.parse(JSON.stringify(SNOW_EXT_DEFAULT)));
          paintSettings(el);
          H.toast('雪迹查岗设置已恢复默认');
        });
        return;
      }
    });
    el.addEventListener('input', function (e) {
      const input = e.target.closest('[data-relay-num]');
      if (!input) return;
      const o = relayLoad();
      set(o, input.dataset.relayNum, input.value);
      relaySave(o);
      syncRelay(el);
    });
    el.addEventListener('change', function (e) {
      const input = e.target.closest('[data-relay-num]');
      if (!input) return;
      const o = relayLoad();
      set(o, input.dataset.relayNum, input.value);
      const out = relaySave(o);
      syncRelay(el);
      const v = get(out, input.dataset.relayNum);
      input.value = v;
    });
    function saveSnowNum(input, commit) {
      if (!input) return;
      const key = input.dataset.snowNum;
      const sx = snowExt();
      const def = SNOW_EXT_DEFAULT[key];
      const rawVal = String(input.value == null ? '' : input.value).trim();
      let v = rawVal === '' ? def : Number(rawVal);
      if (!isFinite(v)) v = def;
      if (key === 'nudgeCool') v = timeNorm(rawVal, sx.nudgeCoolUnit, def, SNOW_EXT_DEFAULT.nudgeCoolUnit);
      else v = Math.max(0, Math.min(100, Math.round(v)));
      sx[key] = v;
      saveSnowExt(sx);
      syncSnow(el);
      if (commit) input.value = String(v);
    }
    el.addEventListener('input', function (e) {
      const input = e.target.closest('[data-snow-num]');
      if (input) saveSnowNum(input, false);
    });
    el.addEventListener('change', function (e) {
      const sel = e.target.closest('[data-relay-unit]');
      if (sel) {
        const o = relayLoad();
        const unitPath = sel.dataset.relayUnit;
        const next = timeUnitOf(sel.value);
        let oldUnit, fields;
        if (unitPath === 'proactive.unit') {
          oldUnit = timeUnitOf(o.proactive.unit);
          fields = ['proactive.min', 'proactive.max'];
        } else {
          oldUnit = timeUnitOf(get(o, unitPath));
          fields = [unitPath.replace(/Unit$/, '')];
        }
        if (next === oldUnit) return;
        fields.forEach(function (f) {
          set(o, f, timeConvert(get(o, f), oldUnit, next));
        });
        if (unitPath === 'proactive.unit') o.proactive.unit = next;
        else set(o, unitPath, next);
        relaySave(o);
        syncRelay(el);
        return;
      }
      const snowSel = e.target.closest('[data-snow-unit]');
      if (snowSel) {
        const sx = snowExt();
        const next = timeUnitOf(snowSel.value);
        const oldUnit = timeUnitOf(sx[snowSel.dataset.snowUnit]);
        if (next === oldUnit) return;
        sx.nudgeCool = timeConvert(sx.nudgeCool, oldUnit, next);
        sx.nudgeCoolUnit = next;
        saveSnowExt(sx);
        syncSnow(el);
        return;
      }
      const input = e.target.closest('[data-snow-num]');
      if (input) saveSnowNum(input, true);
    });
  }

  /* ---------------- 头像和昵称库 ----------------
     三个场景：聊天 / 通讯录（短信）/ 动态及私信。
     解析与写回统一走 Y.store.identity：
     - 独立库（默认）：三处各自一套当前昵称 / 头像 + 昵称库 + 头像库；
     - 共用池：三处共用同一份 root 身份与池，任意一处改完全站同步；
     - 旧数据没有 idViews 时自动由 root / smsName / x.ui.name 推导。 */
  const STYLE_KEY = 'yanio.chat.style.v1';
  const CHAT_KEY = 'yanio.chat.v1';
  const NICK_MAX = 12;
  const AVA_CHARS = 24000;
  const SLIM_OVER = 40000;
  const IMG_RE = /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i;
  const REF_RE = /^mref:[a-z0-9._-]+$/i;
  function isAvaSrc(v) { return typeof v === 'string' && (IMG_RE.test(v) || REF_RE.test(v)); }
  const ID_CTXS = ['chat', 'sms', 'moments'];
  const SWAP_DEFAULT = {
    /* 通讯录 / 联系人名片默认固定昵称和头像；只有用户手动打开自动更换才从库里随机换。
       对方默认非常低频：24~72 小时一轮、8%；多联系人时按人数均摊概率，避免总频率随人数翻倍。 */
    peer: { on: false, pct: 8, min: 1440, max: 4320, unit: 'min', avatar: true, nick: true, next: 0 },
    me: { on: false, pct: 30, min: 240, max: 720, unit: 'min', avatar: true, nick: true, next: 0 }
  };
  function intVal(v, def, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  function rndInt(a, b) {
    a = Math.max(1, Number(a) || 1);
    b = Math.max(a, Number(b) || a);
    return a + Math.floor(Math.random() * (b - a + 1));
  }
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function writeJSON(key, val) {
    try {
      if (Y.store && Y.store.saveRaw) return Y.store.saveRaw(key, val);
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      if (Y.util && Y.util.saveFail) Y.util.saveFail();
      return false;
    }
  }
  function commitStyle(st, failMsg) {
    if (writeJSON(STYLE_KEY, st)) return true;
    H.toast(failMsg || '这次没保存上，请稍后再试');
    slimAvatars(true);
    return false;
  }
  function styleDoc() {
    const o = readJSON(STYLE_KEY);
    return o && typeof o === 'object' ? o : {};
  }
  function chatDoc(cid) {
    const C = window.Y && Y.contacts;
    const id = String(cid || '');
    if (id && C && typeof C.chatDoc === 'function') {
      try { const d = C.chatDoc(id); if (d && Array.isArray(d.messages)) return d; } catch (e) {}
    }
    const d = readJSON(CHAT_KEY);
    return d && Array.isArray(d.messages) ? d : null;
  }
  function saveChatDoc(cid, d) {
    const C = window.Y && Y.contacts;
    if (cid && C && typeof C.saveChatDoc === 'function') {
      try { return C.saveChatDoc(String(cid), d) !== false; } catch (e) {}
    }
    return writeJSON(CHAT_KEY, d);
  }
  function identApi() {
    return window.Y && Y.store && Y.store.identity ? Y.store.identity : null;
  }
  function parseTarget(str) {
    const p = String(str || '').split(':');
    return { ctx: ID_CTXS.indexOf(p[0]) >= 0 ? p[0] : 'chat', who: p[1] === 'peer' ? 'peer' : 'me' };
  }
  function targetKey(ctx, who) { return ctx + ':' + who; }
  function sceneLabel(ctx) {
    const ID = identApi();
    return (ID && ID.labels && ID.labels[ctx]) || ctx;
  }
  function libEntries(st) {
    const raw = st && st.avaLib;
    if (!Array.isArray(raw)) return [];
    const out = [];
    raw.forEach(function (x) {
      let src = '', who = 'both';
      if (typeof x === 'string') src = x;
      else if (x && typeof x === 'object') {
        src = x.src;
        who = x.who === 'me' || x.who === 'peer' ? x.who : 'both';
      }
      if (!isAvaSrc(src)) return;
      if (!REF_RE.test(src) && src.length >= 420000) return;
      if (!out.some(function (e) { return e.src === src; })) out.push({ src: src, who: who });
    });
    return out;
  }

  function swapState(st) {
    const raw = st && st.swap && typeof st.swap === 'object' ? st.swap : {};
    const out = {};
    ['peer', 'me'].forEach(function (w) {
      const d = SWAP_DEFAULT[w];
      const o = raw[w] && typeof raw[w] === 'object' ? raw[w] : {};
      const unit = (o.unit === 's' || o.unit === 'min' || o.unit === 'h') ? o.unit : 'min';
      out[w] = {
        on: o.on != null ? !!o.on : d.on,
        pct: intVal(o.pct, d.pct, 0, 100),
        min: timeNorm(o.min, unit, d.min, 'min'),
        max: timeNorm(o.max, unit, d.max, 'min'),
        unit: unit,
        avatar: o.avatar != null ? !!o.avatar : d.avatar,
        nick: o.nick != null ? !!o.nick : d.nick,
        next: Number(o.next) > 0 ? Number(o.next) : 0
      };
      if (out[w].max < out[w].min) out[w].max = out[w].min;
    });
    return out;
  }
  function putSwap(st, owner, cfg) {
    if (!st.swap || typeof st.swap !== 'object') st.swap = {};
    st.swap[owner] = cfg;
  }
  function swapSum(c) {
    if (!c.on) return '关';
    const what = (c.avatar ? '头像' : '') + (c.avatar && c.nick ? ' + ' : '') + (c.nick ? '昵称' : '');
    return c.pct + '% · ' + rangeText(c.min, c.max, c.unit, 240, 720, 'min') + ' · ' + (what || '未选内容').replace(/ \+ /g, '\u00A0+\u00A0');
  }
  function swapDelayMs(c) {
    const lo = TU.timeMs ? TU.timeMs(c.min, c.unit, 240, 'min') : c.min * 60000;
    const hi = TU.timeMs ? TU.timeMs(c.max, c.unit, 720, 'min') : c.max * 60000;
    const a = Math.max(1000, lo);
    const b = Math.max(a, hi);
    return a + Math.random() * (b - a);
  }
  function setSwapOn(owner) {
    const st = styleDoc();
    const sw = swapState(st);
    const c = sw[owner];
    c.on = !c.on;
    c.next = c.on ? Date.now() + swapDelayMs(c) : 0;
    putSwap(st, owner, c);
    if (owner === 'peer') {
      /* 多位联系人各自独立计时：打开时给每位联系人各排一个到点时间 */
      const map = {};
      if (c.on) {
        const list = identContacts();
        const ids = list.length ? list.map(function (x) { return x.id; }) : ['ta'];
        ids.forEach(function (id) { map[id] = Date.now() + swapDelayMs(c); });
      }
      st.swapPeerNext = map;
    }
    return commitStyle(st, c.on
      ? '这个开关没打开，请稍后再试'
      : '这个开关没关掉，请稍后再试');
  }
  function setSwapFlag(path) {
    const parts = path.split('.');
    const owner = parts[0], flag = parts[1];
    if (!SWAP_DEFAULT[owner] || (flag !== 'avatar' && flag !== 'nick')) return null;
    const st = styleDoc();
    const sw = swapState(st);
    const c = sw[owner];
    c[flag] = !c[flag];
    putSwap(st, owner, c);
    commitStyle(st, '这项没保存上，请稍后再试');
    return c;
  }
  function setSwapNum(path, raw) {
    const parts = path.split('.');
    const owner = parts[0], key = parts[1];
    if (!SWAP_DEFAULT[owner] || ['pct', 'min', 'max'].indexOf(key) < 0) return null;
    const st = styleDoc();
    const sw = swapState(st);
    const c = sw[owner];
    if (key === 'pct') c[key] = intVal(raw, c[key], 0, 100);
    else c[key] = timeNorm(raw, c.unit, SWAP_DEFAULT[owner][key], 'min');
    if (c.max < c.min) { if (key === 'min') c.max = c.min; else c.min = c.max; }
    putSwap(st, owner, c);
    commitStyle(st, '这个数值没保存上，请稍后再试');
    return c;
  }
  function setSwapUnit(owner, nextUnit) {
    if (!SWAP_DEFAULT[owner]) return null;
    const next = timeUnitOf(nextUnit);
    const st = styleDoc();
    const sw = swapState(st);
    const c = sw[owner];
    const oldUnit = timeUnitOf(c.unit);
    if (oldUnit === next) return c;
    c.min = timeConvert(c.min, oldUnit, next);
    c.max = timeConvert(c.max, oldUnit, next);
    if (c.max < c.min) c.max = c.min;
    c.unit = next;
    putSwap(st, owner, c);
    commitStyle(st, '这个单位没保存上，请稍后再试');
    return c;
  }
  function swapContexts() {
    const ID = identApi();
    return ID && ID.mode(styleDoc()) === 'shared' ? ['chat'] : ['chat', 'sms', 'moments'];
  }
  /* 到点：先掷概率；中了再从各自的库里挑新头像 / 新昵称，然后重新计时。
     对方（peer）在多联系人时每位联系人各自独立计时、独立掷概率。 */
  function maybeSwap(owner) {
    const ID = identApi();
    if (!ID) return false;
    const st0 = styleDoc();
    const c = swapState(st0)[owner];
    const now = Date.now();
    if (owner === 'peer') {
      const list = identContacts();
      const ids = list.length ? list.map(function (x) { return x.id; }) : ['ta'];
      const map = Object.assign({}, (st0.swapPeerNext && typeof st0.swapPeerNext === 'object') ? st0.swapPeerNext : {});
      if (!c.on) {
        if (Object.keys(map).length) {
          const s = styleDoc();
          s.swapPeerNext = {};
          writeJSON(STYLE_KEY, s);
        }
        return false;
      }
      let changed = false;
      let dirtyMap = false;
      /* 多联系人时按人数均摊概率：总触发频率不随联系人数翻倍 */
      const share = Math.max(1, ids.length);
      const effPct = Math.max(0, Math.min(100, (Number(c.pct) || 0) / share));
      ids.forEach(function (cid) {
        let next = Number(map[cid]) || 0;
        if (!next) {
          map[cid] = now + swapDelayMs(c);
          dirtyMap = true;
          return;
        }
        if (now < next) return;
        if (Math.random() * 100 < effPct) {
          if (c.avatar) {
            const src = ID.pickAvatar('chat', 'peer', cid);
            if (src) {
              ID.setAvatar('chat', 'peer', src, { pool: true, silent: true, contactId: cid });
              changed = true;
            }
          }
          if (c.nick) {
            const name = ID.pickNick('chat', 'peer', cid);
            const CA = window.Y && Y.contacts;
            if (name && CA && typeof CA.setAccountNick === 'function') {
              /* 只轮换各页面账号昵称；通讯录固定昵称不变，所有页面仍显示通讯录昵称 */
              ['chat', 'music', 'moments', 'vchat', 'qchat'].forEach(function (acc) {
                try { CA.setAccountNick(cid, acc, name); } catch (e) {}
              });
              changed = true;
            }
          }
        }
        map[cid] = now + swapDelayMs(c);
        dirtyMap = true;
      });
      if (dirtyMap) {
        const s = styleDoc();
        s.swapPeerNext = map;
        writeJSON(STYLE_KEY, s);
      }
      if (changed) afterIdentity(false);
      return changed;
    }
    /* 我的名片全局一份 */
    if (!c.on) {
      if (c.next) {
        const s = styleDoc();
        const cc = swapState(s)[owner];
        cc.next = 0;
        putSwap(s, owner, cc);
        writeJSON(STYLE_KEY, s);
      }
      return false;
    }
    if (!c.next) {
      c.next = now + swapDelayMs(c);
      const s = styleDoc();
      putSwap(s, owner, c);
      writeJSON(STYLE_KEY, s);
      return false;
    }
    if (now < c.next) return false;
    let changed = false;
    if (Math.random() * 100 < c.pct) {
      swapContexts().forEach(function (ctx) {
        if (c.avatar) {
          const src = ID.pickAvatar(ctx, owner);
          if (src) { ID.setAvatar(ctx, owner, src, { pool: true, silent: true }); changed = true; }
        }
        if (c.nick) {
          const name = ID.pickNick(ctx, owner);
          if (name) { ID.setName(ctx, owner, name, { remember: false, silent: true }); changed = true; }
        }
      });
    }
    const s = styleDoc();
    const cc = swapState(s)[owner];
    cc.next = now + swapDelayMs(cc);
    putSwap(s, owner, cc);
    writeJSON(STYLE_KEY, s);
    if (changed) afterIdentity(false);
    return changed;
  }
  function tickSwap() {
    if (document.hidden) return;
    const run = function () {
      ['peer', 'me'].forEach(function (w) {
        try { maybeSwap(w); } catch (e) {}
      });
    };
    const go = function () {
      if (Y.util && Y.util.quiet) Y.util.quiet(run); else run();
    };
    /* 头像库图片在 IndexedDB：等媒体库加载完再抽，避免抽到还没解析的 mref */
    const ready = Y.store && Y.store.media && Y.store.media.ready;
    if (ready && typeof ready.then === 'function') ready.then(go, go);
    else go();
  }

  function emitIdentity() {
    try { window.dispatchEvent(new CustomEvent('yanio:identity')); } catch (e) {}
  }
  /* 通知聊天 / 动态 / 桌面照片墙：身份变了 */
  function afterIdentity(alreadyEmitted) {
    try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (e) {}
    try { if (H.ensureContactThread) H.ensureContactThread(); } catch (e) {}
    try { if (H.ensureDmThread) H.ensureDmThread(); } catch (e) {}
    if (!alreadyEmitted) emitIdentity();
  }

  function applyIdentName(ctx, who, value, remember, oldPeerOverride, oldValueOverride, cid) {
    const ID = identApi();
    if (!ID) return false;
    cid = cid || activeCidNow();
    const wantRemember = remember !== false;
    let oldMomentsPeer = '';
    try {
      oldMomentsPeer = (oldPeerOverride != null && oldPeerOverride !== '') ? oldPeerOverride : ID.get('moments', cid).peer;
    } catch (e) {}
    if (oldValueOverride != null && wantRemember) {
      if (!ID.setName(ctx, who, value, { remember: false, contactId: cid })) return false;
      try {
        if (oldValueOverride) ID.rememberNick(ctx, who, oldValueOverride, { contactId: cid });
        ID.rememberNick(ctx, who, value, { contactId: cid });
      } catch (e) {}
    } else {
      if (!ID.setName(ctx, who, value, { remember: wantRemember, contactId: cid })) return false;
    }
    if (wantRemember) {
      try {
        const newMomentsPeer = ID.get('moments', cid).peer;
        if (oldMomentsPeer && newMomentsPeer && oldMomentsPeer !== newMomentsPeer &&
            typeof H.momentsRenamePeer === 'function') {
          H.momentsRenamePeer(oldMomentsPeer, newMomentsPeer, cid);
        }
      } catch (e) {}
    }
    afterIdentity(true);
    if (identityEl) syncIdentity(identityEl);
    return true;
  }
  function applyIdentAvatar(ctx, who, data, opts, cid) {
    const ID = identApi();
    if (!ID) return false;
    cid = cid || activeCidNow();
    if (!ID.setAvatar(ctx, who, data, Object.assign({}, opts || {}, { contactId: cid }))) return false;
    afterIdentity(true);
    if (identityEl) syncIdentity(identityEl);
    return true;
  }
  function applyNickLib(ctx, who, list, cid) {
    const ID = identApi();
    if (!ID) return false;
    cid = cid || activeCidNow();
    if (!ID.setNickLib(ctx, who, list, { contactId: cid })) {
      H.toast('这个昵称没删掉，请稍后再试');
      return false;
    }
    afterIdentity(true);
    return true;
  }
  function applyAvaLib(ctx, list, who, cid, failMsg) {
    const ID = identApi();
    if (!ID) return false;
    cid = cid || activeCidNow();
    if (!ID.setAvaLib(ctx, list, { contactId: cid, who: who === 'me' ? 'me' : 'peer' })) {
      H.toast(failMsg || '这张还没从库里删掉，请稍后再试');
      return false;
    }
    afterIdentity(true);
    return true;
  }

  /* 给通讯录 / 其它面板共用：按场景读昵称和头像，改名走同一套逻辑（会收进对应库） */
  H.identity = {
    get: function (ctx, cid) {
      return identGet(ctx, cid || activeCidNow());
    },
    name: function (which, ctx, cid) {
      const v = H.identity.get(ctx || 'chat', cid);
      return v[which === 'me' ? 'me' : 'peer'] || (which === 'me' ? '用户' : '联系人');
    },
    avatar: function (which, ctx, cid) {
      const v = H.identity.get(ctx || 'chat', cid);
      return v[which === 'me' ? 'meAvatar' : 'peerAvatar'] || '';
    },
    setName: function (ctx, which, value, remember, cid) {
      if (ID_CTXS.indexOf(ctx) < 0) { value = which; which = ctx; ctx = 'chat'; }
      return applyIdentName(ctx, which, value, remember, null, null, cid || activeCidNow());
    },
    setAvatar: function (ctx, which, data, opts, cid) {
      if (ID_CTXS.indexOf(ctx) < 0) { data = which; which = ctx; ctx = 'chat'; }
      return applyIdentAvatar(ctx, which, data, opts, cid || activeCidNow());
    },
    /* 给通讯录 / 其他面板共用：压缩并保存选中的头像文件；done(ok) 用于就地重画 */
    uploadFile: function (ctx, which, file, done, cid) {
      readAvatarFile(file, ctx, which, done, cid || activeCidNow());
    }
  };

  let webpOK = null;
  function canWebp() {
    if (webpOK !== null) return webpOK;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      webpOK = c.toDataURL('image/webp', .8).indexOf('data:image/webp') === 0;
    } catch (e) { webpOK = false; }
    return webpOK;
  }
  function encodeSquare(img, maxSide, quality) {
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const side = Math.min(iw, ih);
    const w = Math.max(1, Math.min(maxSide, side));
    const c = document.createElement('canvas');
    c.width = c.height = w;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality !== undefined) ctx.imageSmoothingQuality = 'high';
    let url = '';
    try {
      ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, w, w);
      url = canWebp() ? c.toDataURL('image/webp', quality) : '';
      if (url.indexOf('data:image/webp') !== 0) {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(0, 0, w, w);
        url = c.toDataURL('image/jpeg', quality);
      }
    } catch (e) { url = ''; }
    return url;
  }
  function readAvatarFile(file, ctx, who, done, cid) {
    cid = cid || activeCidNow();
    const finish = function (ok) {
      if (done) { try { done(ok); } catch (e) {} }
    };
    if (!file) { finish(false); return; }
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || '')) { H.toast('请选择一张图片'); finish(false); return; }
    if (file.size > 12 * 1024 * 1024) { H.toast('图片太大，换一张 12MB 以内的'); finish(false); return; }
    const reader = new FileReader();
    reader.onerror = function () { H.toast('读取图片失败，换一张试试'); finish(false); };
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const sizes = [160, 128, 112, 96, 72];
        for (let i = 0; i < sizes.length; i++) {
          const data = encodeSquare(img, sizes[i], .84);
          if (data && data.length <= AVA_CHARS && applyIdentAvatar(ctx, who, data, {}, cid)) {
            H.toast(who === 'me' ? '我的头像已更新' : '联系人头像已更新');
            finish(true);
            return;
          }
        }
        H.toast('这张图处理后还是太大，换一张小一点的吧');
        finish(false);
      };
      img.onerror = function () { H.toast('这张图片读不出来，换一张试试'); finish(false); };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  /* 正常上传头像：可一次多选，全部压缩后收进头像库，首张设为当前头像 */
  function encodeAvaBatchData(file, cb) {
    function fail() { setTimeout(function () { cb(''); }, 0); }
    if (!file) { fail(); return; }
    if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || '')) {
      fail(); return;
    }
    if (file.size > 12 * 1024 * 1024) { fail(); return; }
    const reader = new FileReader();
    reader.onerror = function () { cb(''); };
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const sizes = [160, 128, 112, 96, 72];
        for (let i = 0; i < sizes.length; i++) {
          const data = encodeSquare(img, sizes[i], .84);
          if (data && data.length <= AVA_CHARS) { cb(data); return; }
        }
        cb('');
      };
      img.onerror = function () { cb(''); };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }
  function readAvatarFiles(files, ctx, who, done, cid) {
    cid = cid || activeCidNow();
    const finish = function (ok) {
      if (done) { try { done(ok); } catch (e) {} }
    };
    const arr = Array.prototype.slice.call(files || []);
    if (!arr.length) { finish(false); return; }
    const datas = [];
    let skipped = 0, i = 0;
    function finishRead() {
      if (!datas.length) {
        H.toast('没有可上传的图片（选图片文件，单张 12MB 以内）');
        finish(false);
        return;
      }
      const ID = identApi();
      if (!ID) { finish(false); return; }
      const v = ID.get(ctx, cid);
      const raw = who === 'me' ? (v.myAvaLib || []) : (v.contactAvaLib || []);
      const rawSrcs = raw.map(function (x) { return x && typeof x === 'object' ? x.src : x; }).filter(Boolean);
      const before = rawSrcs.length;
      const merged = datas.map(function (data) { return { src: data, who: who }; })
        .concat(rawSrcs.map(function (src) { return { src: src, who: who }; }));
      if (!applyAvaLib(ctx, merged, who, cid, '头像没存进库里，请稍后再试')) {
        finish(false);
        return;
      }
      const okCur = applyIdentAvatar(ctx, who, datas[0], { pool: true }, cid);
      if (identityEl) syncIdentity(identityEl);
      const v2 = ID.get(ctx, cid);
      const lib2 = who === 'me' ? (v2.myAvaLib || []) : (v2.contactAvaLib || []);
      const added = Math.max(0, lib2.length - before);
      let msg;
      if (datas.length > 1) {
        msg = '已上传 ' + datas.length + ' 张，首张设为当前头像，头像库新增 ' + added + ' 张';
      } else {
        msg = who === 'me' ? '我的头像已更新' : '联系人头像已更新';
      }
      if (skipped) msg += '，跳过无效 ' + skipped + ' 张';
      H.toast(okCur ? msg : '图片已加入头像库，当前头像没换上，请稍后再试');
      finish(okCur);
    }
    function step() {
      if (i >= arr.length) { finishRead(); return; }
      encodeAvaBatchData(arr[i++], function (data) {
        if (data) datas.push(data); else skipped++;
        step();
      });
    }
    step();
  }

  let identityEl = null;
  let identityContactId = '';
  function identContacts() {
    try { return (window.Y && Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function activeCidNow() {
    try { if (window.Y && Y.contacts && Y.contacts.activeId) return Y.contacts.activeId() || 'ta'; } catch (e) {}
    return 'ta';
  }
  function identCid() {
    const list = identContacts();
    if (!list.length) return 'ta';
    /* 形象页和回复 / 主动 / 动态 / 聊天框共用同一个「正在设置联系人」 */
    const want = settingsContactId();
    if (want && list.some(function (c) { return c && c.id === want; })) {
      identityContactId = want;
      return want;
    }
    if (identityContactId && list.some(function (c) { return c && c.id === identityContactId; })) return identityContactId;
    let active = activeCidNow();
    identityContactId = (active && list.some(function (c) { return c && c.id === active; })) ? active : list[0].id;
    return identityContactId;
  }
  function identContactName(cid) {
    try {
      if (window.Y && Y.contacts && Y.contacts.name) return Y.contacts.name(cid || identCid(), 'sms') || '联系人';
    } catch (e) {}
    return '联系人';
  }
  function identGet(ctx, cid) {
    const ID = identApi();
    if (!ID) return { me: '用户', peer: '联系人', meAvatar: '', peerAvatar: '', nickLib: { me: [], peer: [] }, avaLib: [] };
    return ID.get(ctx, cid || identCid());
  }
  let pendingAvatar = null;
  let nameTimer = null;
  let pendingName = null;
  /* 一次连续输入会话：记编辑开始前的昵称 / 动态联系人昵称，最终提交时用来收进昵称库和重命名旧动态 */
  let nameEdit = null;
  let numTimer = null;
  let numPending = null;

  /* ---------------- 头像瘦身（老数据的自救） ----------------
     只动当前头像与各场景头像库；写之前重新读一遍，免得把别处刚改的外观冲掉。 */
  let slimRunning = false;
  let slimDone = false;
  let slimWait = [];

  function rawLib(raw) {
    const out = [];
    if (!Array.isArray(raw)) return out;
    raw.forEach(function (x) {
      let src = '', who = 'both';
      if (typeof x === 'string') src = x;
      else if (x && typeof x === 'object') {
        src = x.src;
        who = x.who === 'me' || x.who === 'peer' ? x.who : 'both';
      }
      if (isAvaSrc(src)) out.push({ src: src, who: who });
    });
    return out;
  }
  function collectBigAvatars(st0) {
    const big = [];
    const add = function (v) { if (typeof v === 'string' && v.length > SLIM_OVER) big.push(v); };
    ['meAvatar', 'peerAvatar'].forEach(function (k) { add(st0[k]); });
    libEntries(st0).forEach(function (e) { add(e.src); });
    rawLib(st0.meAvaLib).forEach(function (e) { add(e.src); });
    if (st0.contactCards && typeof st0.contactCards === 'object') {
      Object.keys(st0.contactCards).forEach(function (cid) {
        const card = st0.contactCards[cid];
        if (!card || typeof card !== 'object') return;
        add(card.avatar);
        rawLib(card.avaLib).forEach(function (e) { add(e.src); });
      });
    }
    if (st0.idViews && typeof st0.idViews === 'object') {
      Object.keys(st0.idViews).forEach(function (c) {
        const v = st0.idViews[c];
        if (!v || typeof v !== 'object') return;
        ['meAvatar', 'peerAvatar'].forEach(function (k) { add(v[k]); });
        rawLib(v.avaLib).forEach(function (e) { add(e.src); });
      });
    }
    if (st0.contactIdentities && typeof st0.contactIdentities === 'object') {
      Object.keys(st0.contactIdentities).forEach(function (cid) {
        const b = st0.contactIdentities[cid];
        if (!b || typeof b !== 'object') return;
        ['meAvatar', 'peerAvatar'].forEach(function (k) { add(b[k]); });
        rawLib(b.avaLib).forEach(function (e) { add(e.src); });
        if (b.idViews && typeof b.idViews === 'object') {
          Object.keys(b.idViews).forEach(function (c) {
            const v = b.idViews[c];
            if (!v || typeof v !== 'object') return;
            ['meAvatar', 'peerAvatar'].forEach(function (k) { add(v[k]); });
            rawLib(v.avaLib).forEach(function (e) { add(e.src); });
          });
        }
      });
    }
    const uniq = [];
    big.forEach(function (s) { if (uniq.indexOf(s) < 0) uniq.push(s); });
    return uniq;
  }
  function slimLib(raw, map) {
    const out = [], seen = [];
    rawLib(raw).forEach(function (e) {
      const src = map[e.src] || e.src;
      if (!src) return;
      if (!REF_RE.test(src) && (src.length >= 420000 || !IMG_RE.test(src))) return;
      if (seen.indexOf(src) >= 0) return;
      seen.push(src);
      out.push({ src: src, who: e.who });
    });
    return out;
  }
  function slimAvatars(force, done) {
    if (done) slimWait.push(done);
    if (slimRunning) return;
    if (slimDone && !force) { flushSlim(false); return; }
    const st0 = styleDoc();
    const uniq = collectBigAvatars(st0);
    if (!uniq.length) { slimDone = true; flushSlim(false); return; }
    slimRunning = true;
    const map = {};
    let i = 0;
    let changed = false;
    function finish() {
      slimRunning = false;
      slimDone = true;
      if (!changed) { flushSlim(false); return; }
      const st = styleDoc();
      ['meAvatar', 'peerAvatar'].forEach(function (k) {
        const v = st[k];
        if (typeof v === 'string' && map[v]) st[k] = map[v];
      });
      if (Array.isArray(st.avaLib)) st.avaLib = slimLib(st.avaLib, map);
      if (Array.isArray(st.meAvaLib)) st.meAvaLib = slimLib(st.meAvaLib, map);
      if (st.contactCards && typeof st.contactCards === 'object') {
        Object.keys(st.contactCards).forEach(function (cid) {
          const card = st.contactCards[cid];
          if (!card || typeof card !== 'object') return;
          if (typeof card.avatar === 'string' && map[card.avatar]) card.avatar = map[card.avatar];
          if (Array.isArray(card.avaLib)) card.avaLib = slimLib(card.avaLib, map);
        });
      }
      if (st.idViews && typeof st.idViews === 'object') {
        Object.keys(st.idViews).forEach(function (c) {
          const v = st.idViews[c];
          if (!v || typeof v !== 'object') return;
          ['meAvatar', 'peerAvatar'].forEach(function (k) {
            if (typeof v[k] === 'string' && map[v[k]]) v[k] = map[v[k]];
          });
          if (Array.isArray(v.avaLib)) v.avaLib = slimLib(v.avaLib, map);
        });
      }
      if (st.contactIdentities && typeof st.contactIdentities === 'object') {
        Object.keys(st.contactIdentities).forEach(function (cid) {
          const b = st.contactIdentities[cid];
          if (!b || typeof b !== 'object') return;
          ['meAvatar', 'peerAvatar'].forEach(function (k) {
            if (typeof b[k] === 'string' && map[b[k]]) b[k] = map[b[k]];
          });
          if (Array.isArray(b.avaLib)) b.avaLib = slimLib(b.avaLib, map);
          if (b.idViews && typeof b.idViews === 'object') {
            Object.keys(b.idViews).forEach(function (c) {
              const v = b.idViews[c];
              if (!v || typeof v !== 'object') return;
              ['meAvatar', 'peerAvatar'].forEach(function (k) {
                if (typeof v[k] === 'string' && map[v[k]]) v[k] = map[v[k]];
              });
              if (Array.isArray(v.avaLib)) v.avaLib = slimLib(v.avaLib, map);
            });
          }
        });
      }
      /* 头像瘦身是启动后的后台整理，不是用户刚改了设置，别触发「已保存」 */
      const writeSlim = function () { return writeJSON(STYLE_KEY, st); };
      const slimOk = (Y.util && Y.util.quiet) ? Y.util.quiet(writeSlim) : writeSlim();
      if (slimOk) {
        try { afterIdentity(false); } catch (e) {}
        if (identityEl) syncIdentity(identityEl);
        flushSlim(true);
      } else {
        flushSlim(false);
      }
    }
    function next() {
      if (i >= uniq.length) return finish();
      const src = uniq[i++];
      const img = new Image();
      img.onload = function () {
        const small = encodeSquare(img, 128, .8);
        map[src] = small && small.length <= SLIM_OVER ? small : '';
        if (map[src]) changed = true;
        next();
      };
      img.onerror = function () { map[src] = ''; next(); };
      img.src = src;
    }
    next();
  }
  function flushSlim(ok) {
    const list = slimWait;
    slimWait = [];
    list.forEach(function (fn) { try { fn(ok); } catch (e) {} });
  }

  function nickChips(ctx, who, cid) {
    const ID = identApi();
    if (!ID) return '';
    const v = ID.get(ctx, cid || identCid());
    const list = v.nickLib[who] || [];
    const cur = who === 'me' ? v.me : v.peer;
    const all = list.slice();
    if (cur && all.indexOf(cur) < 0) all.unshift(cur);
    const def = who === 'me' ? (ctx === 'moments' && v.mode !== 'shared' ? 'yanio' : '用户') : '联系人';
    if (!all.some(function (n) { return n !== def && n !== '我' && n !== '序'; })) {
      return '<p class="id-note">改一次昵称后会自动收进这里；存下两个就能随机换。</p>';
    }
    const target = targetKey(ctx, who);
    return all.map(function (name) {
      const on = name === cur;
      const inLib = list.indexOf(name) >= 0;
      return '<span class="id-chip' + (on ? ' on' : '') + '">' +
        '<button type="button" data-id-nick-set="' + target + '" data-id-nick-name="' + esc(name) + '">' + esc(name) + '</button>' +
        (inLib ? '<button type="button" class="x" data-id-nick-del="' + target + '" data-id-nick-name="' + esc(name) + '" aria-label="删除昵称">×</button>' : '') +
      '</span>';
    }).join('');
  }

  function identCard(ctx, who, title, hint, placeholder, cid) {
    cid = cid || identCid();
    const v = identGet(ctx, cid);
    const cur = who === 'me' ? v.me : v.peer;
    const ava = who === 'me' ? v.meAvatar : v.peerAvatar;
    const target = targetKey(ctx, who);
    return '<div class="rp-card id-card" data-id-card="' + target + '">' +
      '<div class="id-profile">' +
        '<span class="id-ava' + (ava ? ' has-img' : '') + '" data-id-ava="' + target + '" data-id-up="' + target + '" role="button" tabindex="0" title="点击更换头像（可多选）" aria-label="更换头像"' + (ava ? ' style="background-image:url(\'' + esc(ava) + '\')"' : '') + '>' + Y.util.personIcon() + '</span>' +
        '<div class="id-main">' +
          '<label class="id-field"><span>' + title + '<small>' + hint + '</small></span>' +
            '<input class="id-input" type="search" maxlength="16" data-id-name="' + target + '" value="' + esc(cur) + '" placeholder="' + esc(placeholder) + '">' +
          '</label>' +
          '<div class="id-chips" data-id-chips="' + target + '">' + nickChips(ctx, who, cid) + '</div>' +
          '<div class="id-acts">' +
            '<button class="id-btn" type="button" data-id-up="' + target + '" title="可一次选择多张图片，首张设为当前头像，全部收进头像库">上传头像</button>' +
            '<button class="id-btn ghost" type="button" data-id-default="' + target + '"' + (ava ? '' : ' hidden') + '>恢复默认</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function libHtml(ctx, lib, libWho) {
    if (!lib.length) {
      return '<p class="id-empty" style="grid-column:1/-1">' +
        (libWho === 'me'
          ? '还没有我的头像。点「上传头像」可一次选多张，全部会收进这里。'
          : '还没有联系人头像。点「上传头像」可一次选多张，全部会收进这里。') +
        '</p>';
    }
    return lib.map(function (item, i) {
      const u = item.url || '';
      return '<div class="id-lib-item">' +
        '<span class="id-lib-pic"' + (u ? ' style="background-image:url(' + u + ')"' : '') + '></span>' +
        '<div class="id-lib-acts">' +
          '<button type="button" data-id-lib-set="' + ctx + ':' + libWho + '" data-id-lib-idx="' + i + '">使用</button>' +
          '<button type="button" class="del" data-id-lib-del="' + ctx + ':' + libWho + '" data-id-lib-idx="' + i + '" aria-label="从头像库删除">×</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }
  function libCard(ctx, libWho, cid) {
    cid = cid || identCid();
    const v = identGet(ctx, cid);
    const lib = libWho === 'me' ? (v.myAvaLib || []) : (v.contactAvaLib || []);
    const key = ctx + ':' + libWho;
    return '<div class="rp-card id-lib-card" data-id-lib-card="' + key + '">' +
      '<div class="rp-top"><span class="rp-name">' + (libWho === 'me' ? '我的头像库（可选）' : '联系人头像库（可选）') + '</span>' +
      '<span class="rp-badge" data-id-lib-count="' + key + '">' + lib.length + ' 张</span></div>' +
      '<div class="id-lib" data-id-lib="' + key + '">' + libHtml(ctx, lib, libWho) + '</div>' +
      '<p class="id-hint">' +
        (libWho === 'me' ? '只属于「我」，七个聊天框（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）与所有联系人共用；不启用自动更换时不会从库里随机换。点「上传头像」可一次选多张图片，全部自动收进这里、首张设为当前头像；点「使用」可手动换上，× 只从库里删掉。'
          : '只属于当前联系人；通讯录默认固定使用上面的昵称和头像，不启用自动更换时不会从库里随机换。点「上传头像」可一次选多张图片，全部自动收进这里、首张设为当前头像；点「使用」可手动换上，× 只从库里删掉。') +
      '</p>' +
    '</div>';
  }

  function swapOn(owner, on) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-id-swap-on="' + owner + '"><i></i></button>';
  }
  function swapFlag(owner, flag, on) {
    return '<button type="button" class="rp-switch small' + (on ? ' on' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-id-swap-flag="' + owner + '.' + flag + '"><i></i></button>';
  }
  function swapNum(owner, key, val, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + (key === 'pct' ? 0 : 0.000001) +
      '" max="' + max + '" value="' + val + '" data-id-swap-num="' + owner + '.' + key + '">';
  }
  function swapCard(owner, title, c) {
    return '<div class="rp-card id-swap-card" data-id-swap-card="' + owner + '">' +
      '<div class="rp-top">' +
        '<span class="rp-name">' + title + '</span>' +
        '<span class="rp-badge" data-id-swap-sum="' + owner + '">' + swapSum(c) + '</span>' +
        swapOn(owner, c.on) +
      '</div>' +
      '<div class="rp-fields">' +
        '<div class="rp-grid one">' +
          tile('概率', swapNum(owner, 'pct', c.pct, 100) + '<em>%</em>') +
        '</div>' +
        '<div class="rp-line col"><span class="rp-k">更换间隔</span>' +
          timeRange(swapNum(owner, 'min', c.min, 172800, true), swapNum(owner, 'max', c.max, 172800, true),
            'data-id-swap-unit', owner, c.unit) +
        '</div>' +
        line('换头像', owner === 'peer' ? '从当前联系人的头像库里抽一张' : '从我的头像库里抽一张', swapFlag(owner, 'avatar', c.avatar)) +
        line('换昵称', owner === 'peer' ? '从当前联系人的昵称库里抽一个' : '从我的昵称库里抽一个', swapFlag(owner, 'nick', c.nick)) +
      '</div>' +
    '</div>';
  }

  function modeCard(mode) {
    const shared = mode === 'shared';
    return '<div class="rp-card id-mode-card" data-id-mode-card>' +
      '<div class="rp-top">' +
        '<span class="rp-name">库模式</span>' +
        '<span class="rp-badge" data-id-mode-sum>' + (shared ? '共用池' : '独立库') + '</span>' +
      '</div>' +
      '<div class="rp-seg id-mode-seg" role="group" aria-label="库模式">' +
        '<button type="button" data-id-mode="split"' + (shared ? '' : ' class="on"') + '>独立库</button>' +
        '<button type="button" data-id-mode="shared"' + (shared ? ' class="on"' : '') + '>共用池</button>' +
      '</div>' +
      '<p class="id-hint">' +
        (shared
          ? '三处共用下面同一份昵称、头像和两个库；在聊天 / 通讯录 / 动态及私信任意一处改，另外两处一起变。'
          : '聊天 / 通讯录（短信）/ 动态及私信各有自己的昵称、头像和两个库，改一处不会串到另外两处。') +
      '</p>' +
    '</div>';
  }

  function identityContactBarHtml(cid) {
    const list = identContacts();
    if (!list.length) return '';
    return '<div class="rp-card id-contact-card">' +
      '<div class="rp-top"><span class="rp-name">编辑哪位联系人的形象</span><span class="rp-badge">' + esc(identContactName(cid)) + '</span></div>' +
      '<div class="id-contact-list">' + list.map(function (c) {
        const nm = identContactName(c.id);
        return '<button type="button" class="id-contact-chip' + (c.id === cid ? ' on' : '') + '" data-id-contact="' + esc(c.id) + '">' + esc(nm) + '</button>';
      }).join('') + '</div>' +
      '<p class="id-hint">「我」的名片全局一份，七个聊天框与所有联系人共用；每位联系人各自一张名片（昵称 / 头像 / 昵称库 / 头像库），互不影响。</p>' +
    '</div>';
  }
  function identityHtml() {
    const ID = identApi();
    const st = styleDoc();
    const sw = swapState(st);
    const cid = identCid();
    const cname = identContactName(cid);
    return '<div class="rp-sec id-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">IDENTITY</span>' +
        '<h3 class="rp-hero-t">头像和昵称库</h3>' +
        '<p class="rp-hero-p">「我」的昵称、头像、昵称库与头像库全局一份，七个聊天框（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）与所有联系人共用；每位联系人各自一张名片，各聊天框都显示对应联系人的名片。</p>' +
      '</div>' +
      identityContactBarHtml(cid) +
      '<div class="rp-jump">' +
        '<button type="button" data-id-jump="id-g-me">我的名片</button>' +
        '<button type="button" data-id-jump="id-g-peer">联系人名片</button>' +
        '<button type="button" data-id-jump="id-g-swap">自动更换</button>' +
      '</div>' +
      group('id-g-me', '01', '我的名片（全局）',
        identCard('chat', 'me', '我的昵称', '七个聊天框与所有联系人共用；在 qchat / vchat / 音乐私信里改名字也会同步到这里', '用户', cid) +
        libCard('chat', 'me', cid)) +
      group('id-g-peer', '02', '联系人名片 · ' + esc(cname),
        identCard('chat', 'peer', '通讯录昵称（固定）', '所有聊天框与页面都显示这个昵称；在通讯录 / 短信 / 联系人里修改，抢手机发消息也显示这个名字', '联系人', cid) +
        libCard('chat', 'peer', cid)) +
      group('id-g-swap', '03', '自动更换',
        swapCard('peer', 'TA 会自己换（每位联系人独立触发，只换账号昵称）', sw.peer) +
        swapCard('me', '我也会换', sw.me) +
        '<p class="id-hint">默认关闭：通讯录保持固定昵称 / 头像。打开后，多位联系人各自独立计时，概率按联系人数均摊（避免人越多越频繁），默认 24~72 小时一轮、总概率 8%；各位联系人的昵称轮换只写入各页面账号昵称，聊天 / 短信 / 音乐 / 动态 / VChat / qchat 的列表与标题仍显示通讯录固定昵称；「我」的名片全局共用一份。库里只有一张 / 一个时不会换，刚开启时先等一个间隔。</p>') +
      '<div class="id-reset-row">' +
        '<button class="rp-reset" type="button" id="id-reset-me">恢复我的名片默认值</button>' +
        '<button class="rp-reset" type="button" id="id-reset-contact">恢复当前联系人名片默认值</button>' +
      '</div>' +
      '<input type="file" accept="image/*" multiple data-id-file class="x-file-off" tabindex="-1" aria-hidden="true">' +
    '</div>';
  }

  function paintIdentityAvatar(ctx, who, data) {
    if (!identityEl || !identityEl.isConnected || H.current !== 'settings') return;
    const target = targetKey(ctx, who);
    const node = identityEl.querySelector('[data-id-ava="' + target + '"]');
    if (!node) return;
    node.classList.toggle('has-img', !!data);
    node.style.backgroundImage = data ? 'url("' + data + '")' : '';
    const card = node.closest ? node.closest('[data-id-card]') : null;
    const rm = card ? card.querySelector('[data-id-default]') : identityEl.querySelector('[data-id-default="' + target + '"]');
    if (rm) rm.hidden = !data;
  }

  function seedNickLibs() {
    const ID = identApi();
    if (!ID) return;
    const cid = identCid();
    const v = ID.get('chat', cid);
    const active = document.activeElement;
    let editing = null;
    if (active && active.dataset && active.dataset.idName) editing = parseTarget(active.dataset.idName);
    const isDefMe = function (n) { return !n || n === '用户' || n === '我' || n === '序'; };
    const isDefPeer = function (n) { return !n || n === '联系人' || n === 'TA' || n === 'ta' || n === '梦角' || n === '言'; };
    if (!(editing && editing.who === 'me')) {
      const cur = v.me;
      if (!isDefMe(cur) && (v.nickLib.me || []).indexOf(cur) < 0) {
        const list = (v.nickLib.me || []).slice();
        list.push(cur);
        ID.setNickLib('chat', 'me', list, { silent: true, contactId: cid });
      }
    }
    if (!(editing && editing.who === 'peer')) {
      const cur = v.peer;
      if (!isDefPeer(cur) && (v.nickLib.peer || []).indexOf(cur) < 0) {
        const list = (v.nickLib.peer || []).slice();
        list.push(cur);
        ID.setNickLib('chat', 'peer', list, { silent: true, contactId: cid });
      }
    }
  }

  function syncIdentity(el) {
    if (!el || !el.isConnected || H.current !== 'settings') return;
    identityEl = el;
    const ID = identApi();
    if (!ID) return;
    seedNickLibs();
    const cid = identCid();
    el.querySelectorAll('[data-id-contact]').forEach(function (b) {
      const id = b.dataset.idContact;
      b.classList.toggle('on', id === cid);
      const nm = identContactName(id);
      if (b.textContent !== nm) b.textContent = nm;
    });
    el.querySelectorAll('.set-contact-chip').forEach(function (b) {
      const id = b.dataset.setCid;
      const nm = identContactName(id);
      if (nm && b.textContent !== nm) b.textContent = nm;
      b.classList.toggle('on', id === identCid());
    });
    const peerGroupTitle = el.querySelector('[data-rp-group="id-g-peer"] .rp-gt');
    if (peerGroupTitle) {
      const nm = identContactName(cid);
      const want = '联系人名片 · ' + nm;
      const txtNode = peerGroupTitle.lastChild;
      if (txtNode && txtNode.nodeType === 3 && txtNode.nodeValue !== want) txtNode.nodeValue = want;
    }
    el.querySelectorAll('[data-id-name]').forEach(function (input) {
      if (document.activeElement === input) return;
      const t = parseTarget(input.dataset.idName);
      const v = ID.get(t.ctx, cid);
      const cur = t.who === 'me' ? v.me : v.peer;
      if (input.value !== cur) input.value = cur;
    });
    el.querySelectorAll('[data-id-chips]').forEach(function (node) {
      const t = parseTarget(node.dataset.idChips);
      node.innerHTML = nickChips(t.ctx, t.who, cid);
    });
    el.querySelectorAll('[data-id-ava]').forEach(function (node) {
      const t = parseTarget(node.dataset.idAva);
      const v = ID.get(t.ctx, cid);
      paintIdentityAvatar(t.ctx, t.who, t.who === 'me' ? v.meAvatar : v.peerAvatar);
    });
    el.querySelectorAll('[data-id-lib]').forEach(function (node) {
      const key = node.dataset.idLib || '';
      const parts = key.split(':');
      const ctx = parts[0] || 'chat';
      const libWho = parts[1] === 'me' ? 'me' : 'peer';
      const v = ID.get(ctx, cid);
      const lib = libWho === 'me' ? (v.myAvaLib || []) : (v.contactAvaLib || []);
      node.innerHTML = libHtml(ctx, lib, libWho);
      const cnt = el.querySelector('[data-id-lib-count="' + key + '"]');
      if (cnt) cnt.textContent = lib.length + ' 张';
    });
    syncSwap(el, styleDoc());
  }

  function syncSwap(el, st) {
    const sw = swapState(st || styleDoc());
    ['peer', 'me'].forEach(function (w) {
      const c = sw[w];
      const sum = el.querySelector('[data-id-swap-sum="' + w + '"]');
      if (sum) sum.textContent = swapSum(c);
      const on = el.querySelector('[data-id-swap-on="' + w + '"]');
      if (on) {
        on.classList.toggle('on', c.on);
        on.setAttribute('aria-checked', c.on ? 'true' : 'false');
      }
      el.querySelectorAll('[data-id-swap-flag]').forEach(function (btn) {
        const parts = btn.dataset.idSwapFlag.split('.');
        if (parts[0] !== w) return;
        const v = !!c[parts[1]];
        btn.classList.toggle('on', v);
        btn.setAttribute('aria-checked', v ? 'true' : 'false');
      });
      el.querySelectorAll('[data-id-swap-num]').forEach(function (input) {
        const parts = input.dataset.idSwapNum.split('.');
        if (parts[0] !== w || document.activeElement === input) return;
        const v = c[parts[1]];
        if (v != null && String(input.value) !== String(v)) input.value = v;
      });
      el.querySelectorAll('[data-id-swap-unit]').forEach(function (sel) {
        if (sel.dataset.idSwapUnit !== w) return;
        const u = timeUnitOf(c.unit);
        if (sel.value !== u) sel.value = u;
        syncUnitSel(sel);
      });
      const card = el.querySelector('[data-id-swap-card="' + w + '"]');
      if (card) card.classList.toggle('off', !c.on);
    });
  }

  function commitPendingName() {
    if (!pendingName) return;
    const p = pendingName;
    pendingName = null;
    if (nameTimer) { clearTimeout(nameTimer); nameTimer = null; }
    const t = parseTarget(p.target);
    const final = p.remember !== false;
    const session = nameEdit && nameEdit.target === p.target ? nameEdit : null;
    if (final) nameEdit = null;
    const cid = p.cid || identCid();
    applyIdentName(t.ctx, t.who, p.value, p.remember,
      final && session ? session.oldMomentsPeer : '',
      final && session ? session.oldValue : null, cid);
    if (identityEl) syncIdentity(identityEl);
  }
  function scheduleName(target, value) {
    const cid = identCid();
    if (!nameEdit || nameEdit.target !== target || nameEdit.cid !== cid) {
      let oldValue = '', oldMomentsPeer = '';
      try {
        const ID = identApi();
        const t = parseTarget(target);
        const v = ID ? ID.get(t.ctx, cid) : null;
        if (v) oldValue = t.who === 'me' ? v.me : v.peer;
        if (ID) oldMomentsPeer = ID.get('moments', cid).peer;
      } catch (e) {}
      nameEdit = { target: target, oldValue: oldValue, oldMomentsPeer: oldMomentsPeer, cid: cid };
    }
    pendingName = { target: target, value: value, remember: false, cid: cid };
    /* 不在每次按键后自动提交：提交会触发 contacts-changed / 重绘，手机上会把键盘顶掉。
       等失焦（focusout / change）、回车、切联系人 / 切页签 / 关面板时再统一保存。 */
    if (nameTimer) { clearTimeout(nameTimer); nameTimer = 0; }
  }

  function bindIdentity(el) {
    el.addEventListener('click', function (e) {
      const jump = e.target.closest('[data-id-jump]');
      if (jump) {
        const g = el.querySelector('[data-rp-group="' + jump.dataset.idJump + '"]');
        if (g) {
          const top = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
          el.scrollTop = top;
        }
        return;
      }
      const contactBtn = e.target.closest('[data-id-contact]');
      if (contactBtn) {
        commitPendingName();
        const picked = contactBtn.dataset.idContact || identCid();
        identityContactId = picked;
        settingsCid = picked;
        paintSettings(el);
        return;
      }
      const modeBtn = e.target.closest('[data-id-mode]');
      if (modeBtn) {
        const ID = identApi();
        if (!ID) return;
        commitPendingName();
        let oldMomentsPeer = '';
        try { oldMomentsPeer = ID.get('moments', identCid()).peer; } catch (e) {}
        const mode = modeBtn.dataset.idMode === 'shared' ? 'shared' : 'split';
        if (!ID.setMode(mode)) {
          H.toast('模式没切换，请稍后再试');
          return;
        }
        try {
          const newMomentsPeer = ID.get('moments', identCid()).peer;
          if (oldMomentsPeer && newMomentsPeer && oldMomentsPeer !== newMomentsPeer &&
              typeof H.momentsRenamePeer === 'function') {
            H.momentsRenamePeer(oldMomentsPeer, newMomentsPeer, identCid());
          }
        } catch (e) {}
        afterIdentity(true);
        paintSettings(el);
        H.toast(mode === 'shared' ? '已切换为共用池：三处共用一份昵称、头像和库' : '已切换为独立库：三处各自使用自己的库');
        return;
      }
      const up = e.target.closest('[data-id-up]');
      if (up) {
        pendingAvatar = parseTarget(up.dataset.idUp);
        pendingAvatar.cid = identCid();
        const file = el.querySelector('[data-id-file]');
        if (file) { file.value = ''; file.click(); }
        else H.toast('没找到上传入口，刷新页面再试');
        return;
      }
      const def = e.target.closest('[data-id-default]');
      if (def) {
        const t = parseTarget(def.dataset.idDefault);
        if (applyIdentAvatar(t.ctx, t.who, '', {}, identCid())) {
          H.toast('已恢复默认头像');
        } else {
          H.toast('头像这次没改上，请稍后再试');
        }
        return;
      }
      const swapOnBtn = e.target.closest('[data-id-swap-on]');
      if (swapOnBtn) {
        setSwapOn(swapOnBtn.dataset.idSwapOn);
        syncIdentity(el);
        return;
      }
      const swapFlagBtn = e.target.closest('[data-id-swap-flag]');
      if (swapFlagBtn) {
        if (setSwapFlag(swapFlagBtn.dataset.idSwapFlag)) syncIdentity(el);
        return;
      }
      const chipSet = e.target.closest('[data-id-nick-set]');
      if (chipSet) {
        const t = parseTarget(chipSet.dataset.idNickSet);
        applyIdentName(t.ctx, t.who, chipSet.dataset.idNickName, true, null, null, identCid());
        return;
      }
      const chipDel = e.target.closest('[data-id-nick-del]');
      if (chipDel) {
        const t = parseTarget(chipDel.dataset.idNickDel);
        const name = chipDel.dataset.idNickName;
        const ID = identApi();
        if (!ID) return;
        const cidNow = identCid();
        const cur = ID.get(t.ctx, cidNow).nickLib[t.who] || [];
        const list = cur.filter(function (n) { return n !== name; });
        if (applyNickLib(t.ctx, t.who, list, cidNow) && identityEl) syncIdentity(identityEl);
        return;
      }
      const libSet = e.target.closest('[data-id-lib-set]');
      if (libSet) {
        const t = parseTarget(libSet.dataset.idLibSet);
        const ID = identApi();
        if (!ID) return;
        const cidNow = identCid();
        const v = ID.get(t.ctx, cidNow);
        const lib = t.who === 'me' ? (v.myAvaLib || []) : (v.contactAvaLib || []);
        const item = lib[Number(libSet.dataset.idLibIdx)];
        const src = item && item.src;
        if (!src) return;
        if (applyIdentAvatar(t.ctx, t.who, src, {}, cidNow)) {
          H.toast(t.who === 'me' ? '我的头像已更新' : '联系人头像已更新');
        } else {
          H.toast('本地空间放不下这张头像，换一张小一点的吧');
        }
        return;
      }
      const libDel = e.target.closest('[data-id-lib-del]');
      if (libDel) {
        const t = parseTarget(libDel.dataset.idLibDel);
        const ID = identApi();
        if (!ID) return;
        const cidNow = identCid();
        const v = ID.get(t.ctx, cidNow);
        const lib = t.who === 'me' ? (v.myAvaLib || []) : (v.contactAvaLib || []);
        const item = lib[Number(libDel.dataset.idLibIdx)];
        const src = item && item.src;
        if (!src) return;
        applyAvaLib(t.ctx, lib.filter(function (x) { return x.src !== src; }), t.who, cidNow);
        if (identityEl) syncIdentity(identityEl);
        H.toast('已从头像库移除');
        return;
      }
      if (e.target.closest('#id-reset-me')) {
        H.confirm('恢复我的名片默认', '把「我」的昵称和头像恢复成默认值？我的昵称库 / 头像库会留着，聊天记录不动。', '恢复').then(function (ok) {
          if (!ok) return;
          const ID = identApi();
          if (!ID || !ID.resetAll({ scope: 'me' })) { H.toast('头像没恢复成默认值，请稍后再试'); return; }
          afterIdentity(true);
          syncIdentity(el);
          H.toast('我的名片已恢复默认');
        });
        return;
      }
      if (e.target.closest('#id-reset-contact')) {
        const cidNow = identCid();
        const whoName = identContactName(cidNow);
        H.confirm('恢复联系人名片默认', '把「' + whoName + '」的昵称和头像恢复成默认值？TA 的昵称库 / 头像库会留着，聊天记录不动。', '恢复').then(function (ok) {
          if (!ok) return;
          const ID = identApi();
          if (!ID || !ID.resetAll({ scope: 'contact', contactId: cidNow })) { H.toast('头像没恢复成默认值，请稍后再试'); return; }
          afterIdentity(true);
          syncIdentity(el);
          H.toast('「' + whoName + '」的名片已恢复默认');
        });
        return;
      }
    });

    el.addEventListener('input', function (e) {
      const input = e.target.closest('[data-id-name]');
      if (input) {
        scheduleName(input.dataset.idName, input.value);
        return;
      }
      const sn = e.target.closest('[data-id-swap-num]');
      if (sn) queueSwapNum(sn.dataset.idSwapNum, sn.value);
    });

    el.addEventListener('change', function (e) {
      const file = e.target.closest('[data-id-file]');
      if (file) {
        const files = file.files ? Array.prototype.slice.call(file.files) : [];
        file.value = '';
        if (pendingAvatar && files.length) readAvatarFiles(files, pendingAvatar.ctx, pendingAvatar.who, null, pendingAvatar.cid || identCid());
        pendingAvatar = null;
        return;
      }
      const input = e.target.closest('[data-id-name]');
      if (input) {
        pendingName = { target: input.dataset.idName, value: input.value, remember: true, cid: identCid() };
        commitPendingName();
        return;
      }
      const su = e.target.closest('[data-id-swap-unit]');
      if (su) {
        flushSwapNum();
        const owner = su.dataset.idSwapUnit;
        if (setSwapUnit(owner, su.value)) syncSwap(el, styleDoc());
        return;
      }
      const sn = e.target.closest('[data-id-swap-num]');
      if (sn) {
        flushSwapNum();
        syncSwap(el, styleDoc());
      }
    });

    el.addEventListener('focusout', function (e) {
      const input = e.target && e.target.closest ? e.target.closest('[data-id-name]') : null;
      if (!input) return;
      if (!pendingName || pendingName.target !== input.dataset.idName) return;
      /* 离开输入框（收起键盘 / 点别处）时把正在改的名字存下来；不重绘，输入框与焦点外的页面保持稳定 */
      pendingName = { target: input.dataset.idName, value: input.value, remember: true, cid: identCid() };
      commitPendingName();
    });

    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        const upKey = e.target.closest && e.target.closest('.id-ava[data-id-up]');
        if (upKey) { e.preventDefault(); upKey.click(); return; }
      }
      if (e.key !== 'Enter') return;
      const input = e.target.closest('[data-id-name]');
      if (!input) return;
      e.preventDefault();
      pendingName = { target: input.dataset.idName, value: input.value, remember: true, cid: identCid() };
      commitPendingName();
      input.blur();
    });
  }

  function queueSwapNum(path, raw) {
    numPending = { path: path, raw: raw };
    if (numTimer) clearTimeout(numTimer);
    numTimer = setTimeout(flushSwapNum, 300);
  }
  function flushSwapNum() {
    if (!numPending) return;
    const p = numPending;
    numPending = null;
    if (numTimer) { clearTimeout(numTimer); numTimer = null; }
    const c = setSwapNum(p.path, p.raw);
    if (c && identityEl && identityEl.isConnected && H.current === 'settings') {
      const owner = p.path.split('.')[0];
      const sum = identityEl.querySelector('[data-id-swap-sum="' + owner + '"]');
      if (sum) sum.textContent = swapSum(c);
    }
  }

  /* ---------------- 动态设置（言字卡【朋友圈设置】口径） ---------------- */
  function mnum(key, val, min, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max +
      '" value="' + val + '" data-mm-num="' + key + '">';
  }
  /* 动态时间字段按组共享单位；换单位时整组一起换算 */
  const MM_TIME_UNITS = {
    publishUnit: { fields: ['minPublishIntervalMin', 'maxPublishIntervalMin'], def: [90, 480], defUnit: 'min' },
    publishCooldownUnit: { fields: ['publishCooldownMin'], def: [60], defUnit: 'min', zero: true },
    hideUnit: { fields: ['hideAfterMin', 'hideAfterMax'], def: [10, 240], defUnit: 'min' },
    selfCommentUnit: { fields: ['selfCommentMinSec', 'selfCommentMaxSec'], def: [10, 60], defUnit: 's' },
    likeUnit: { fields: ['likeMinSec', 'likeMaxSec'], def: [2, 120], defUnit: 's' },
    commentUnit: { fields: ['commentMinSec', 'commentMaxSec'], def: [1, 60], defUnit: 's' },
    replyUnit: { fields: ['replyMinSec', 'replyMaxSec'], def: [20, 240], defUnit: 's' },
    shotCooldownUnit: { fields: ['shotCooldownMin'], def: [45], defUnit: 'min', zero: true },
    shotUnit: { fields: ['shotMinSec', 'shotMaxSec'], def: [5, 60], defUnit: 's' },
    vchatPublishUnit: { fields: ['vchatMinPublishIntervalMin', 'vchatMaxPublishIntervalMin'], def: [90, 480], defUnit: 'min' },
    vchatPublishCooldownUnit: { fields: ['vchatPublishCooldownMin'], def: [60], defUnit: 'min', zero: true },
    vchatStatusUnit: { fields: ['vchatStatusMinIntervalMin', 'vchatStatusMaxIntervalMin'], def: [90, 480], defUnit: 'min' },
    vchatStatusCooldownUnit: { fields: ['vchatStatusCooldownMin'], def: [60], defUnit: 'min', zero: true },
    qchatPublishUnit: { fields: ['qchatMinPublishIntervalMin', 'qchatMaxPublishIntervalMin'], def: [90, 480], defUnit: 'min' },
    qchatPublishCooldownUnit: { fields: ['qchatPublishCooldownMin'], def: [60], defUnit: 'min', zero: true }
  };
  function msw(key, on) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-mm-switch="' + key + '"><i></i></button>';
  }
  function msum(o) {
    return {
      post: (o.postEnabled ? '开' : '关') + ' · ' + o.publishProbability + '% · 每天最多 ' + o.dailyMaxMoments + ' 条',
      like: o.likeProbability + '% · ' + rangeText(o.likeMinSec, o.likeMaxSec, o.likeUnit, 2, 120, 's'),
      comment: o.taCommentOnMyPostProbability + '% · ' + rangeText(o.commentMinSec, o.commentMaxSec, o.commentUnit, 1, 60, 's'),
      reply: o.taReplyToMyCommentProbability + '% · ' + rangeText(o.replyMinSec, o.replyMaxSec, o.replyUnit, 20, 240, 's'),
      selfComment: o.selfCommentProbability + '% · ' + rangeText(o.selfCommentMinSec, o.selfCommentMaxSec, o.selfCommentUnit, 10, 60, 's'),
      hide: o.hideProbability + '% · ' + rangeText(o.hideAfterMin, o.hideAfterMax, o.hideUnit, 10, 240, 'min') + '后隐藏/删除',
      content: '发圈 ' + o.useEmojiProb + '/' + o.useKaomojiProb + ' · 评论 ' + o.useEmojiInComment + '/' + o.useKaomojiInComment,
      postText: '发动态 ' + o.postMomentCardProb + '% · 聊天 ' + o.postChatCardProb + '% · 配图 ' + o.postImageProb + '%',
      shot: (o.shotEnabled ? '开' : '关') + ' · 聊天 ' + o.shotChatProb + '% · 短信 ' + o.shotSmsProb + '% · 私信 ' + o.shotDmProb + '% · vchat ' + o.shotVchatChatProb + '% · qchat ' + o.shotQchatChatProb + '% · tchat ' + (o.shotTchatChatProb == null ? '-' : o.shotTchatChatProb + '%') + ' · 音乐私信 ' + (o.shotMusicChatProb == null ? '-' : o.shotMusicChatProb + '%'),
      shotText: '发动态 ' + o.shotMomentCardProb + '% · 聊天 ' + o.shotChatCardProb + '% · 配图 ' + o.shotImageProb + '%',
      shotDest: '动态 ' + (o.shotMomentEnabled !== false ? o.shotMomentProb + '%' : '关') +
        ' · vchat ' + (o.shotVchatEnabled ? o.shotVchatProb + '%' : '关') +
        ' · qchat ' + (o.shotQchatEnabled ? o.shotQchatProb + '%' : '关'),
      album: (o.shotAlbumEnabled ? '开' : '关') + ' · ' + o.shotAlbumProb + '%',
      vchatPost: (o.vchatPostEnabled ? '开' : '关') + ' · ' + o.vchatPublishProbability + '% · 每天最多 ' + o.vchatDailyMax + ' 条',
      vchatText: '发动态 ' + o.vchatPostMomentCardProb + '% · 聊天 ' + o.vchatPostChatCardProb + '% · 配图 ' + o.vchatPostImageProb + '%',
      vchatReact: '赞 ' + o.vchatLikeProbability + '% · 评论 ' + o.vchatCommentProbability + '% · 回评 ' + o.vchatReplyProbability + '%',
      vchatStatus: (o.vchatStatusEnabled ? '开' : '关') + ' · ' + o.vchatStatusProbability + '% · 每天最多 ' + o.vchatStatusDailyMax + ' 条',
      qchatPost: (o.qchatPostEnabled ? '开' : '关') + ' · ' + o.qchatPublishProbability + '% · 每天最多 ' + o.qchatDailyMax + ' 条',
      qchatText: '发动态 ' + o.qchatPostMomentCardProb + '% · 聊天 ' + o.qchatPostChatCardProb + '% · 配图 ' + o.qchatPostImageProb + '%',
      qchatReact: '赞 ' + o.qchatLikeProbability + '% · 评论 ' + o.qchatCommentProbability + '% · 回评 ' + o.qchatReplyProbability + '%'
    };
  }
  function mcard(id, title, sum, swHtml, inner) {
    return '<div class="rp-card" data-mm-row="' + id + '">' +
      '<div class="rp-top">' +
        '<span class="rp-name">' + title + '</span>' +
        (sum ? '<span class="rp-badge" data-mm-sum="' + id + '">' + sum + '</span>' : '') +
        (swHtml || '') +
      '</div>' +
      (inner ? '<div class="rp-fields">' + inner + '</div>' : '') +
    '</div>';
  }
  function platformPostSectionHtml(prefix, no, title, o, s, notes, poolState) {
    const isV = prefix === 'vchat';
    const nm = isV ? 'vchat 朋友圈' : 'qchat 动态';
    const postKey = prefix + 'Post';
    const textKey = prefix + 'Text';
    const reactKey = prefix + 'React';
    const permKey = prefix + 'Perm';
    const cap = function (v) { return String(v || '').replace(/\b\w/, function (c) { return c.toUpperCase(); }); };
    const idKeys = {
      p: prefix + 'PublishProbability', d: prefix + 'DailyMax',
      imin: prefix + 'MinPublishIntervalMin', imax: prefix + 'MaxPublishIntervalMin',
      unit: prefix + 'PublishUnit', cool: prefix + 'PublishCooldownMin', cunit: prefix + 'PublishCooldownUnit',
      mcard: prefix + 'PostMomentCardProb', ccard: prefix + 'PostChatCardProb',
      img: prefix + 'PostImageProb', imaxn: prefix + 'PostImageMax',
      like: prefix + 'LikeProbability', comment: prefix + 'CommentProbability', reply: prefix + 'ReplyProbability',
      enabled: prefix + 'PostEnabled'
    };
    return group('mm-g-' + prefix, no, title,
      mcard(postKey, 'TA 会发' + nm, s[postKey], msw(idKeys.enabled, o[idKeys.enabled]),
        '<div class="rp-grid">' +
          tile('到点就发的概率', mnum(idKeys.p, o[idKeys.p], 0, 100) + '<em>%</em>') +
          tile('每天最多', mnum(idKeys.d, o[idKeys.d], 0, 99) + '<em>条</em>') +
        '</div>' +
        '<div class="rp-line col"><span class="rp-k">发圈间隔<small>两条之间等多久</small></span>' +
          timeRange(mnum(idKeys.imin, o[idKeys.imin], 0.000001, 172800, true),
            mnum(idKeys.imax, o[idKeys.imax], 0.000001, 172800, true),
            'data-mm-unit', idKeys.unit, o[idKeys.unit]) + '</div>' +
        '<div class="rp-line"><span class="rp-k">发完一条歇一歇</span>' +
          timeWrap(mnum(idKeys.cool, o[idKeys.cool], 0, 172800, true), 'data-mm-unit', idKeys.cunit, o[idKeys.cunit]) + '</div>' +
        '<p class="rp-hint">关掉「会自己发」＝TA 不再主动发' + nm + '（qchat 自带的好友动态也会按这个联系人开关隐藏）。首轮先等 2~10 分钟开始掷概率；到点概率 0–100%、每天最多 0–99 条，间隔 / 歇一歇可选秒 / 分钟 / 小时，最长 48 小时。</p>') +
      mcard(textKey, nm + '：发圈文字与配图', s[textKey], '',
        '<div class="rp-grid">' +
          tile('发动态字卡', mnum(idKeys.mcard, o[idKeys.mcard], 0, 100) + '<em>%</em>') +
          tile('聊天字卡', mnum(idKeys.ccard, o[idKeys.ccard], 0, 100) + '<em>%</em>') +
          tile('带图片', mnum(idKeys.img, o[idKeys.img], 0, 100) + '<em>%</em>') +
          tile('最多几张图', mnum(idKeys.imaxn, o[idKeys.imaxn], 1, 9) + '<em>张</em>') +
        '</div>' +
        '<p class="rp-hint">和站内动态同一套字卡库规则：正文固定从「字卡库 → 聊天 → 主字卡」取一张作基底；「发动态字卡」按概率合入一张发动态卡（系统预设 + 自行添加），「聊天字卡」按概率再补一张主字卡，最多两张文字卡；颜文字 / emoji 在「05 内容」里按发圈概率追加；配图只在概率命中时从「字卡库 → 聊天 → 表情包 / 图片」取 1~「最多几张图」张。</p>' +
        '<div class="add-row"><span class="rp-hint add-note">用当前概率立刻生成一条' + nm + '动态，不等发圈节奏。</span>' +
        '<button class="id-btn" type="button" id="mm-test-' + prefix + '">立刻试发一条</button></div>') +
      mcard(reactKey, 'TA 回应你的' + nm, s[reactKey], '',
        '<div class="rp-grid">' +
          tile('点赞概率', mnum(idKeys.like, o[idKeys.like], 0, 100) + '<em>%</em>') +
          tile('评论概率', mnum(idKeys.comment, o[idKeys.comment], 0, 100) + '<em>%</em>') +
          tile('回复我的评论', mnum(idKeys.reply, o[idKeys.reply], 0, 100) + '<em>%</em>') +
        '</div>' +
        '<p class="rp-hint">你发布' + nm + '后 TA 按概率来点赞 / 评论；你在下面评论或回复后 TA 按「回复我的评论」概率再回一句。等待时间沿用上方「04 TA 回应你」里的点赞 / 评论 / 回评间隔。填 0% 就不回应。</p>') +
      mcard(permKey, nm + '：权限与可用字卡', '', '',
        '<p class="rp-hint">字卡权限和站内动态共用同一份字卡库，只抽「已启用」的字卡：<br>' +
        '· 发动态字卡：字卡库 → 查手机 → 动态 → 日常 / 外出 / 工作 / 兴趣 / 休息 / 特别（系统预设 + 自行添加）。<br>' +
        '· 聊天字卡：字卡库 → 聊天 → 主字卡（系统回复预设 + 自行添加主字卡）；颜文字 / emoji 按「05 内容」概率追加，表情包 / 图片只在配图概率命中时携带。<br>' +
        '· 配图权限：字卡库 → 聊天 → 表情包 / 图片 里已启用的图片字卡，按「最多几张图」取 1~N 张（最多 9 张，不超过可用图片卡数）。关闭 / 删除的字卡不会被抽到。<br>' +
        '· 兜底与提醒：发圈文字相关字卡全被关闭时，TA 不会硬发，会提醒你添加字卡或检查字卡开关。<br>' +
        '· 当前可用：<span data-mm-poolcount="normal">' + mPoolCountText(poolState, 'normal') + '</span></p>' +
        '<div data-mm-poolnotes="normal">' + notes.normal + '</div>')
    );
  }

  function vchatStatusSectionHtml(o, s) {
    return group('mm-g-vstatus', '09', 'vchat 状态',
      mcard('vchatStatus', 'TA 会设置 vchat 状态', s.vchatStatus, msw('vchatStatusEnabled', o.vchatStatusEnabled),
        '<div class="rp-grid">' +
          tile('到点就设的概率', mnum('vchatStatusProbability', o.vchatStatusProbability, 0, 100) + '<em>%</em>') +
          tile('每天最多', mnum('vchatStatusDailyMax', o.vchatStatusDailyMax, 0, 99) + '<em>条</em>') +
        '</div>' +
        '<div class="rp-line col"><span class="rp-k">设置间隔<small>两次之间等多久</small></span>' +
          timeRange(mnum('vchatStatusMinIntervalMin', o.vchatStatusMinIntervalMin, 0.000001, 172800, true),
            mnum('vchatStatusMaxIntervalMin', o.vchatStatusMaxIntervalMin, 0.000001, 172800, true),
            'data-mm-unit', 'vchatStatusUnit', o.vchatStatusUnit) + '</div>' +
        '<div class="rp-line"><span class="rp-k">设完歇一歇</span>' +
          timeWrap(mnum('vchatStatusCooldownMin', o.vchatStatusCooldownMin, 0, 172800, true),
            'data-mm-unit', 'vchatStatusCooldownUnit', o.vchatStatusCooldownUnit) + '</div>' +
        '<p class="rp-hint">联系人默认没有状态；打开后每到点按概率替 TA 设一个状态，状态 24 小时内可见，过期后不再显示但会以记录保留。首轮先等 2~10 分钟开始掷概率；可设区间：概率 0–100%，每天最多 0–99 条，设置间隔 / 设完歇一歇可选秒 / 分钟 / 小时，最长 48 小时。</p>') +
      mcard('vchatStatusPerm', 'vchat 状态：字卡权限与可见位置', '', '',
        '<p class="rp-hint">开关就是权限：关掉「TA 会设置 vchat 状态」或概率填 0% 就不会自动设置；多联系人各自保存，上方可切换联系人分别设置。<br>' +
        '· 状态内容：像发朋友圈一样从字卡库取已启用的字卡，优先「字卡库 → 顶部栏 → 聊天状态 / 心情」（系统预设 + 自行添加，权重照字卡库），也会从聊天主字卡 / 动态短句字卡里取不超过 20 字的句子；关闭 / 停用的字卡不会被抽到。<br>' +
        '· 状态记录：写入 yanio.vchat.v1 的 statusLog，每位联系人独立；过期后不会从记录里删除，聊天顶栏 / 通讯录 / 朋友圈页都会显示当前状态，点开可看详情。<br>' +
        '· 查看位置：点 vchat 聊天顶栏联系人名字，或聊天「⋯ → 查看 TA 的朋友圈与状态」，进入联系人朋友圈页后可在「朋友圈 / 状态记录」两个页签之间切换，回看动态与每一次状态。</p>' +
        '<div class="add-row"><span class="rp-hint add-note">用当前字卡设置立刻为 TA 生成一条状态（测试用，不计每日上限）。</span>' +
        '<button class="id-btn" type="button" id="mm-test-vchat-status">立刻试发一条状态</button></div>')
    );
  }

  function momentsHtml(o) {
    const s = msum(o);
    const sx = snowExt();
    const pool = mCardState();
    const notes = mCardNotes(pool);
    return '<div class="rp-sec mm-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">MOMENTS</span>' +
        '<h3 class="rp-hero-t">TA 怎么发动态</h3>' +
        '<p class="rp-hero-p">TA 主动发圈，以及你发动态后 TA 的点赞与评论。正文固定从字卡库「聊天 → 主字卡」取词，并按概率与「发动态字卡」合用（可能两张都用到）；再按内容概率追加字卡库里的颜文字 / emoji；配图只在概率命中时从字卡库「聊天 → 表情包 / 图片」取。改完立即生效。</p>' +
      '</div>' +
      '<div class="rp-jump">' +
        '<button type="button" data-mm-jump="mm-g-post">发圈节奏</button>' +
        '<button type="button" data-mm-jump="mm-g-text">发圈文字</button>' +
        '<button type="button" data-mm-jump="mm-g-hide">隐藏/删除</button>' +
        '<button type="button" data-mm-jump="mm-g-react">TA 回应你</button>' +
        '<button type="button" data-mm-jump="mm-g-content">内容</button>' +
        '<button type="button" data-mm-jump="mm-g-shot">TA 会截图</button>' +
        '<button type="button" data-mm-jump="mm-g-vchat">vchat 朋友圈</button>' +
        '<button type="button" data-mm-jump="mm-g-vstatus">vchat 状态</button>' +
        '<button type="button" data-mm-jump="mm-g-qchat">qchat 动态</button>' +
        '<button type="button" data-mm-jump="mm-g-snow">雪迹去向</button>' +
        '<button type="button" data-mm-jump="mm-g-ranges">数值范围</button>' +
      '</div>' +

      group('mm-g-post', '01', 'TA 发圈',
        mcard('post', '会自己发动态', s.post, msw('postEnabled', o.postEnabled),
          '<div class="rp-grid">' +
            tile('到点就发的概率', mnum('publishProbability', o.publishProbability, 0, 100) + '<em>%</em>') +
            tile('每天最多', mnum('dailyMaxMoments', o.dailyMaxMoments, 0, 99) + '<em>条</em>') +
          '</div>' +
          '<div class="rp-line col"><span class="rp-k">发圈间隔<small>两条之间等多久</small></span>' +
            timeRange(mnum('minPublishIntervalMin', o.minPublishIntervalMin, 0.000001, 172800, true),
              mnum('maxPublishIntervalMin', o.maxPublishIntervalMin, 0.000001, 172800, true),
              'data-mm-unit', 'publishUnit', o.publishUnit) + '</div>' +
          '<div class="rp-line"><span class="rp-k">发完一条歇一歇</span>' +
            timeWrap(mnum('publishCooldownMin', o.publishCooldownMin, 0, 172800, true),
              'data-mm-unit', 'publishCooldownUnit', o.publishCooldownUnit) + '</div>' +
          '<p class="rp-hint">关掉「自己发动态」＝TA 不再主动发。首轮先等 2~10 分钟再开始掷概率。可设区间：到点就发的概率 0–100%，每天最多 0–99 条；发圈间隔与发完歇一歇可选秒 / 分钟 / 小时，最长 48 小时。</p>') +
        mcard('selfComment', '发完自己追加评论', s.selfComment, '',
          '<div class="rp-grid">' +
            tile('概率', mnum('selfCommentProbability', o.selfCommentProbability, 0, 100) + '<em>%</em>') +
            tile('间隔', timeRange(
              mnum('selfCommentMinSec', o.selfCommentMinSec, 0.000001, 172800, true),
              mnum('selfCommentMaxSec', o.selfCommentMaxSec, 0.000001, 172800, true),
              'data-mm-unit', 'selfCommentUnit', o.selfCommentUnit)) +
          '</div>' +
          '<p class="rp-hint">TA 发完一条动态后，按概率过一会儿用自己的账号在下面追加一条评论（显示联系人账号，不带「由…发送」小标）。「偷评论」则是偷用你的手机、用你的账号评论，会显示你的账号并标「由联系人发送」。可设区间：概率 0–100%，间隔可选秒 / 分钟 / 小时，最长 48 小时。</p>')
      ) +

      group('mm-g-text', '02', '发圈文字与配图',
        mcard('postText', '正常发圈的文字来源', s.postText, '',
          '<div class="rp-grid">' +
            tile('发动态字卡', mnum('postMomentCardProb', o.postMomentCardProb, 0, 100) + '<em>%</em>') +
            tile('聊天字卡', mnum('postChatCardProb', o.postChatCardProb, 0, 100) + '<em>%</em>') +
            tile('带图片', mnum('postImageProb', o.postImageProb, 0, 100) + '<em>%</em>') +
            tile('最多几张图', mnum('postImageMax', o.postImageMax, 1, 9) + '<em>张</em>') +
          '</div>' +
          '<p class="rp-hint">正文固定从字卡库 → 聊天 → 主字卡（系统回复预设 + 自行添加主字卡）取一张作基底；「发动态字卡」按概率（0–100%）再合入一张发动态卡（字卡库 → 查手机 → 动态 里的日常 / 外出 / 工作 / 兴趣 / 休息 / 特别，系统预设 + 自行添加），命中时两张卡合在一条里（两张都用了）。「聊天字卡」按概率（0–100%）在第二条还没满时再补一张主字卡。最多两张文字卡，随机触发。「带图片」（概率 0–100%）按概率从字卡库 → 聊天 → 表情包 / 图片 里启用的图片字卡随机取 1~「最多几张图」张（「最多几张图」1–9 张；同一帖内不重复，数量不超过可用图片卡数；没有图片字卡就不会带图）。颜文字 / emoji 在「内容」里按概率从字卡库 → 聊天 → 颜文字 / emoji 追加。主字卡全被关闭时退回发动态卡兜底；所有相关字卡都被关闭时不会硬发，会提醒你添加字卡或检查字卡开关。新加的字卡记得保持启用。</p>' +
          '<div data-mm-poolnotes="normal">' + notes.normal + '</div>' +
          '<div class="add-row"><span class="rp-hint add-note">用当前概率立刻生成一条正常动态，不等发圈节奏。</span>' +
          '<button class="id-btn" type="button" id="mm-test-post">立刻试发一条</button></div>') +
        mcard('postPerm', '正常发圈：字卡权限与可用数量', '', '',
          '<p class="rp-hint">只抽字卡库中「已启用」的字卡：<br>' +
          '· 发动态字卡：字卡库 → 查手机 → 动态 → 日常 / 外出 / 工作 / 兴趣 / 休息 / 特别（不含截图配文）。<br>' +
          '· 聊天字卡：字卡库 → 聊天 → 主字卡（系统回复预设 + 自行添加主字卡），固定作为正文基底；聊天字卡概率可再补一张主字卡；颜文字 / emoji 由「内容」概率追加，表情包 / 图片只在配图概率命中时携带。<br>' +
          '· 配图权限：字卡库 → 聊天 → 表情包 / 图片 里已启用的图片字卡，每次按「最多几张图」随机取 1~N 张（同一帖内不重复，最多 9 张，不超过可用图片卡数量）；关闭或删除的字卡不会被抽到，没有可用图片卡时不会带图。<br>' +
          '· 兜底与提醒：两项都没命中时用发动态字卡里的默认句；如果所有相关字卡（包括默认句系统卡）都被关闭 / 停用，TA 不会硬发动态，会提醒你添加字卡或检查字卡开关。<br>' +
          '· 当前可用：<span data-mm-poolcount="normal">' + mPoolCountText(pool, 'normal') + '</span></p>')
      ) +

      group('mm-g-hide', '03', '发完会消失',
        mcard('hide', '动态过一阵隐藏 / 删除', s.hide, '',
          '<div class="rp-grid">' +
            tile('概率', mnum('hideProbability', o.hideProbability, 0, 100) + '<em>%</em>') +
            tile('多久后生效', timeRange(
              mnum('hideAfterMin', o.hideAfterMin, 0.000001, 172800, true),
              mnum('hideAfterMax', o.hideAfterMax, 0.000001, 172800, true),
              'data-mm-unit', 'hideUnit', o.hideUnit)) +
          '</div>' +
          '<p class="rp-hint">只作用于 TA 自己发的动态：命中后先在你这边隐藏或删除（随机一种），内容仍留在 TA 手机里，查 TA 手机才能看到。填 0% 就不消失。可设区间：概率 0–100%，多久后生效可选秒 / 分钟 / 小时，最长 48 小时。</p>')
      ) +

      group('mm-g-react', '04', 'TA 回应你',
        mcard('like', '来点赞', s.like, '',
          '<div class="rp-grid">' +
            tile('概率', mnum('likeProbability', o.likeProbability, 0, 100) + '<em>%</em>') +
            tile('间隔', timeRange(
              mnum('likeMinSec', o.likeMinSec, 0.000001, 172800, true),
              mnum('likeMaxSec', o.likeMaxSec, 0.000001, 172800, true),
              'data-mm-unit', 'likeUnit', o.likeUnit)) +
          '</div>' +
          '<p class="rp-hint">可设区间：概率 0–100%，间隔可选秒 / 分钟 / 小时，最长 48 小时。</p>') +
        mcard('comment', '来评论', s.comment, '',
          '<div class="rp-grid">' +
            tile('概率', mnum('taCommentOnMyPostProbability', o.taCommentOnMyPostProbability, 0, 100) + '<em>%</em>') +
            tile('间隔', timeRange(
              mnum('commentMinSec', o.commentMinSec, 0.000001, 172800, true),
              mnum('commentMaxSec', o.commentMaxSec, 0.000001, 172800, true),
              'data-mm-unit', 'commentUnit', o.commentUnit)) +
          '</div>' +
          '<p class="rp-hint">「来评论」默认 70，让 TA 会回你的动态。改回 0 就安静。可设区间：概率 0–100%，间隔可选秒 / 分钟 / 小时，最长 48 小时。</p>') +
        mcard('reply', '回你的评论', s.reply, '',
          '<div class="rp-grid">' +
            tile('概率', mnum('taReplyToMyCommentProbability', o.taReplyToMyCommentProbability, 0, 100) + '<em>%</em>') +
            tile('间隔', timeRange(
              mnum('replyMinSec', o.replyMinSec, 0.000001, 172800, true),
              mnum('replyMaxSec', o.replyMaxSec, 0.000001, 172800, true),
              'data-mm-unit', 'replyUnit', o.replyUnit)) +
          '</div>' +
          '<p class="rp-hint">你在动态下面评论或回复 TA 之后，TA 会在这个间隔内回你一句；填 0 就只在聊天里回。评论下面的小箭头可以直接回复某一条。可设区间：概率 0–100%，间隔可选秒 / 分钟 / 小时，最长 48 小时。</p>')
      ) +

      group('mm-g-content', '05', '内容',
        mcard('content', '字卡后带点什么', s.content, '',
          '<div class="rp-grid">' +
            tile('发圈 emoji', mnum('useEmojiProb', o.useEmojiProb, 0, 100) + '<em>%</em>') +
            tile('发圈颜文字', mnum('useKaomojiProb', o.useKaomojiProb, 0, 100) + '<em>%</em>') +
            tile('评论 emoji', mnum('useEmojiInComment', o.useEmojiInComment, 0, 100) + '<em>%</em>') +
            tile('评论颜文字', mnum('useKaomojiInComment', o.useKaomojiInComment, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<p class="rp-hint">按概率在一句字卡后面补一个 emoji 或颜文字（发圈 / 截图配文 / 评论回复都从字卡库 → 聊天 → emoji / 颜文字抽字卡）；都不想要就填 0。可设区间：四项均为 0–100%。</p>')
      ) +

      group('mm-g-shot', '06', 'TA 会截图',
        mcard('shot', 'TA 会截图并分享', s.shot, msw('shotEnabled', o.shotEnabled),
          '<div class="rp-grid">' +
            tile('聊天截图', mnum('shotChatProb', o.shotChatProb, 0, 100) + '<em>%</em>') +
            tile('短信截图', mnum('shotSmsProb', o.shotSmsProb, 0, 100) + '<em>%</em>') +
            tile('私信截图', mnum('shotDmProb', o.shotDmProb, 0, 100) + '<em>%</em>') +
            tile('vchat 聊天截图', mnum('shotVchatChatProb', o.shotVchatChatProb, 0, 100) + '<em>%</em>') +
            tile('qchat 聊天截图', mnum('shotQchatChatProb', o.shotQchatChatProb, 0, 100) + '<em>%</em>') +
            tile('tchat 聊天截图', mnum('shotTchatChatProb', o.shotTchatChatProb == null ? 8 : o.shotTchatChatProb, 0, 100) + '<em>%</em>') +
            tile('音乐私信截图', mnum('shotMusicChatProb', o.shotMusicChatProb == null ? 8 : o.shotMusicChatProb, 0, 100) + '<em>%</em>') +
            tile('每天最多', mnum('shotDailyMax', o.shotDailyMax, 0, 99) + '<em>次</em>') +
            tile('每次最多截图', mnum('shotShotsMax', o.shotShotsMax, 1, 6) + '<em>张</em>') +
          '</div>' +
          '<div class="rp-line"><span class="rp-k">截图冷却<small>两次之间至少隔多久</small></span>' +
            timeWrap(mnum('shotCooldownMin', o.shotCooldownMin, 0, 172800, true),
              'data-mm-unit', 'shotCooldownUnit', o.shotCooldownUnit) + '</div>' +
          '<div class="rp-line"><span class="rp-k">多久后发出来</span>' +
            timeRange(mnum('shotMinSec', o.shotMinSec, 0.000001, 172800, true),
              mnum('shotMaxSec', o.shotMaxSec, 0.000001, 172800, true),
              'data-mm-unit', 'shotUnit', o.shotUnit) + '</div>' +
          '<p class="rp-hint">你在聊天 / 短信 / 动态私信 / vchat 聊天 / qchat 聊天 / tchat 聊天 / 音乐私信里发的话，TA 会按上面的概率截图，过一会儿把截图发到下方勾选的平台（动态 / vchat 朋友圈 / qchat 动态，见「截图发到哪些地方」）。每次命中后会取最近最多 12 条对话内容，拆成 1~「每次最多截图」张截图卡（每张最多 6 条；内容不够自动少）。只把文字消息当作触发点；截图里会保留图片、表情包、语音、链接卡、随机字卡与拍一拍，撤回 / 系统提示不画。夜间模式下截图会跟着变成深色。可设区间：触发概率 0–100%，每天最多 0–99 次（按截图次数计，同一次截图同时发动态 / vchat / qchat 只算一次），每次最多截图 1–6 张，截图冷却 0–48 小时，多久后发出来 1 秒–48 小时（均可选秒 / 分钟 / 小时）。</p>') +
        mcard('shotText', '截图配文的文字来源', s.shotText, '',
          '<div class="rp-grid">' +
            tile('发动态字卡', mnum('shotMomentCardProb', o.shotMomentCardProb, 0, 100) + '<em>%</em>') +
            tile('聊天字卡', mnum('shotChatCardProb', o.shotChatCardProb, 0, 100) + '<em>%</em>') +
            tile('追加图片', mnum('shotImageProb', o.shotImageProb, 0, 100) + '<em>%</em>') +
            tile('最多追加', mnum('shotImageMax', o.shotImageMax, 1, 9) + '<em>张</em>') +
          '</div>' +
          '<p class="rp-hint">截图发到动态 / vchat 朋友圈 / qchat 动态时的配文与正常发圈同一套规则：正文固定从字卡库 → 聊天 → 主字卡取一张作基底；「发动态字卡」按概率（0–100%）再合入一张发动态 / 截图配文卡（日常 / 外出 / 工作 / 兴趣 / 休息 / 特别 / 截图配文，系统预设 + 自行添加），命中时两张卡合用（两张都用了）；「聊天字卡」按概率（0–100%）在第二条还没满时再补一张主字卡，最多两张文字卡。颜文字 / emoji 在「内容」里按发圈概率从字卡库 → 聊天 → 颜文字 / emoji 追加；「追加图片」（概率 0–100%）从字卡库 → 聊天 → 表情包 / 图片 里启用的图片字卡随机取 1~「最多追加」张（「最多追加」1–9 张；同一帖内不重复，最多 9 张，不超过可用图片卡数量），附在截图动态后面（没有图片字卡就不会带图）。截图配文＝系统预设 + 你自己添加的文案；点下方按钮可直接打开添加页，或在 字卡库 → 自行添加字卡 → 查手机 → 动态 → 截图配文 里添加，在 系统预设字卡 → 查手机 → 动态 → 截图配文 里单独开关系统预设。主字卡全被关闭时退回发动态 / 截图配文兜底；相关字卡含兜底全被关闭时会提醒你添加或启用字卡。</p>' +
          '<div data-mm-poolnotes="shot">' + notes.shot + '</div>' +
          '<div class="add-row"><span class="rp-hint add-note">想自己写几句截图配文？</span>' +
          '<button class="id-btn" type="button" id="mm-open-captions">打开截图配文管理</button></div>' +
          '<div class="add-row"><span class="rp-hint add-note">用当前概率立刻生成一条截图动态（测试用）。</span>' +
          '<button class="id-btn" type="button" id="mm-test-shot">立刻试发一条</button></div>') +
        mcard('shotPerm', '截图动态：字卡权限与可用数量', '', '',
          '<p class="rp-hint">只在对应来源中取「已启用」的字卡：<br>' +
          '· 触发权限：只有你在聊天 / 短信 / 动态私信 / vchat / qchat / tchat / 音乐私信里发出文字消息才触发截图，受上方截图开关、概率、冷却与每日上限限制；截图内容本身会保留图片 / 语音 / 链接卡 / 拍一拍等消息（撤回与系统提示除外）。<br>' +
          '· 配文权限：聊天字卡（聊天 → 主字卡，固定基底；颜文字 / emoji 按内容概率追加）+ 发动态字卡（查手机 → 动态 → 六类，系统预设 + 自行添加，按概率合用）+ 截图配文（查手机 → 动态 → 截图配文；系统预设 + 自行添加，按概率合用）中已启用的字卡；系统预设可在字卡库单张 / 整组关闭，自行添加的文案可删除。<br>' +
          '· 截图数量：每次最多按「每次最多截图」拆成 1~N 张截图卡（1~6 张），最近最多 12 条对话内容按张分块、每张最多 6 条；对话内容不够会自动少。<br>' +
          '· 配图权限：字卡库 → 聊天 → 表情包 / 图片 里已启用的图片字卡，每次按「最多追加」随机取 1~N 张附在截图动态后面（同一帖内不重复，最多 9 张）；关闭 / 删除的字卡不会抽到，没有可用图片卡时不会附图。<br>' +
          '· 兜底与提醒：配文相关字卡（含截图配文兜底）全被关闭时，截图动态不会发出，并提醒你添加字卡或检查字卡开关。<br>' +
          '· 当前可用：<span data-mm-poolcount="shot">' + mPoolCountText(pool, 'shot') + '</span></p>') +
        mcard('shotDest', '截图发到哪些地方（权限 + 概率）', s.shotDest, '',
          '<div class="rp-line"><span class="rp-k">发到站内动态<small>原来的动态（黑 X）</small></span>' +
            '<span class="rp-time">' + msw('shotMomentEnabled', o.shotMomentEnabled !== false) +
            mnum('shotMomentProb', o.shotMomentProb, 0, 100) + '<em>%</em></span></div>' +
          '<div class="rp-line"><span class="rp-k">发到 vchat 朋友圈<small>截图会画成图片发进朋友圈</small></span>' +
            '<span class="rp-time">' + msw('shotVchatEnabled', o.shotVchatEnabled) +
            mnum('shotVchatProb', o.shotVchatProb, 0, 100) + '<em>%</em></span></div>' +
          '<div class="rp-line"><span class="rp-k">发到 qchat 动态<small>截图会画成图片发进说说</small></span>' +
            '<span class="rp-time">' + msw('shotQchatEnabled', o.shotQchatEnabled) +
            mnum('shotQchatProb', o.shotQchatProb, 0, 100) + '<em>%</em></span></div>' +
          '<p class="rp-hint">先按上面「TA 会截图」的开关、来源概率、冷却与每日上限触发；命中后每个平台各自掷一次概率，每天上限按截图次数计一次（同一次截图发多个平台只算一条）。开关是权限：关掉或概率填 0% 就不会发过去；同一张截图可以同时命中多个平台。站内动态默认开启 100% 保持旧行为；vchat 朋友圈 / qchat 动态默认开启 25%（老档存过「关」的升级时会自动打开一次）。截图在 vchat / qchat 里会渲染成截图图片卡（可点开放大）并带上同一句配文与追加图片；发到哪个平台都会弹一条「发了新动态 / 新朋友圈」提醒。如果所有去向都没命中且「同时存进 TA 相册」也没命中，这次截图不会发出去。</p>' +
          '<div class="add-row"><span class="rp-hint add-note">单独测试发到 vchat / qchat 的截图效果：</span>' +
          '<button class="id-btn" type="button" id="mm-test-shot-vchat">试发 vchat 朋友圈</button>' +
          '<button class="id-btn" type="button" id="mm-test-shot-qchat">试发 qchat 动态</button></div>') +
        mcard('album', '同时存进 TA 相册', s.album, msw('shotAlbumEnabled', o.shotAlbumEnabled),
          '<div class="rp-grid one">' +
            tile('概率', mnum('shotAlbumProb', o.shotAlbumProb, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<p class="rp-hint">截图发动态的同时，有概率把同一张截图再存进 TA 手机的「截图」相册；填 0 就只发动态。可设区间：概率 0–100%。</p>')
      ) +
      platformPostSectionHtml('vchat', '08', 'vchat 朋友圈', o, s, notes, pool) +
      vchatStatusSectionHtml(o, s) +
      platformPostSectionHtml('qchat', '10', 'qchat 动态', o, s, notes, pool) +
      group('mm-g-snow', '11', '雪迹图片发到动态平台',
        mcard('snowDest', '雪迹作品去向（权限 + 概率）', '', '',
          '<p class="rp-hint">雪迹图片 / 作品发到动态平台的权限开关与概率。和桌面「查岗 → 被查岗 → 雪迹作品外发与提醒」读写同一份设置（`yanio.snow.v1`），这里改完那边同步。<br>' +
          '· 这里只管雪迹发到<b>站内动态 / vchat 朋友圈 / qchat 动态</b>；发到聊天框（聊天 / 短信 / 私信 / qchat 聊天 / vchat 聊天 / 音乐私信）是另一套，在「聊天框」页 → 雪迹发送。</p>' +
          '<div class="rp-line"><span class="rp-k">发到站内动态<small>原来的动态（黑 X）</small></span>' +
            '<span class="rp-time">' + snowSwitch('momentOn', sx.momentOn !== false) + snowNum('momentPct', sx.momentPct, 0, 100) + '<em>%</em></span></div>' +
          '<div class="rp-line"><span class="rp-k">发到 vchat 朋友圈<small>雪迹图片作为朋友圈配图</small></span>' +
            '<span class="rp-time">' + snowSwitch('vchatOn', sx.vchatOn) + snowNum('vchatPct', sx.vchatPct, 0, 100) + '<em>%</em></span></div>' +
          '<div class="rp-line"><span class="rp-k">发到 qchat 动态<small>雪迹图片作为说说配图</small></span>' +
            '<span class="rp-time">' + snowSwitch('qchatOn', sx.qchatOn) + snowNum('qchatPct', sx.qchatPct, 0, 100) + '<em>%</em></span></div>' +
          '<p class="rp-hint">开关是权限，关掉或概率填 0% 就不会发到对应平台；三个平台各掷各的概率，可同时命中。默认站内动态开启 20%，vchat 朋友圈 / qchat 动态默认关闭 20%。</p>')
      ) +
      group('mm-g-ranges', '12', '数值范围一览',
        mcard('ranges', '可调数值范围一览', '', '',
          '<p class="rp-hint">所有输入框都可以直接修改，超出区间会自动收回到边界内：<br>' +
          '· 概率类：0–100%（站内动态、vchat 朋友圈 / vchat 状态、qchat 动态各自的发圈概率 / 发动态字卡 / 聊天字卡 / 带图片 / 点赞 / 评论 / 回评；截图触发、截图去向（动态 / vchat / qchat）、截图配文来源、追加图片、隐藏 / 删除、emoji / 颜文字、截图存相册）。<br>' +
          '· 每天最多：发圈 0–99 条；vchat 状态 0–99 条；截图 0–99 次（按截图次数计，同一次截图发多个平台只算一次）。<br>' +
          '· 时间间隔：发圈间隔、发完歇一歇（可为 0）、vchat 状态设置间隔与歇一歇、隐藏 / 删除生效、截图冷却（可为 0）、点赞 / 评论 / 回复 / 自己追加评论、截图多久后发出来都可用「秒 / 分钟 / 小时」单位，最长 48 小时。<br>' +
          '· 图片数量：正常发圈「最多几张图」1–9 张；截图动态「最多追加」1–9 张；「每次最多截图」1–6 张。<br>' +
          '· 顶部栏字卡权重：0–100（字卡库 → 顶部栏；系统预设与自行添加都可改，聊天状态默认 5、心情默认 1，填 0 不参与随机）。</p>')
      ) +
      '<button class="rp-reset" type="button" id="mm-reset">恢复默认值</button>' +
    '</div>';
  }

  function syncMoments(el) {
    const o = M(), s = msum(o);
    el.querySelectorAll('[data-mm-sum]').forEach(function (node) {
      const txt = s[node.dataset.mmSum];
      if (txt != null) node.textContent = txt;
    });
    el.querySelectorAll('[data-mm-switch]').forEach(function (btn) {
      const key = btn.dataset.mmSwitch;
      const on = !!o[key];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-mm-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const v = o[input.dataset.mmNum];
      if (v != null && String(input.value) !== String(v)) input.value = v;
    });
    el.querySelectorAll('[data-mm-unit]').forEach(function (sel) {
      const u = timeUnitOf(o[sel.dataset.mmUnit]);
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
    el.querySelectorAll('[data-mm-row]').forEach(function (row) {
      const k = row.dataset.mmRow;
      if (k === 'post') row.classList.toggle('off', !o.postEnabled);
      if (k === 'shot') row.classList.toggle('off', !o.shotEnabled);
      if (k === 'shotText') row.classList.toggle('off', !o.shotEnabled);
      if (k === 'album') row.classList.toggle('off', !o.shotAlbumEnabled);
      if (k === 'vchatPost') row.classList.toggle('off', !o.vchatPostEnabled);
      if (k === 'vchatText') row.classList.toggle('off', !o.vchatPostEnabled);
      if (k === 'vchatReact') row.classList.toggle('off', !o.vchatPostEnabled);
      if (k === 'vchatStatus') row.classList.toggle('off', !o.vchatStatusEnabled);
      if (k === 'qchatPost') row.classList.toggle('off', !o.qchatPostEnabled);
      if (k === 'qchatText') row.classList.toggle('off', !o.qchatPostEnabled);
      if (k === 'qchatReact') row.classList.toggle('off', !o.qchatPostEnabled);
    });
    syncSnow(el);
  }

  function bindMoments(el) {
    el.addEventListener('click', function (e) {
      const jump = e.target.closest('[data-mm-jump]');
      if (jump) {
        const g = el.querySelector('[data-rp-group="' + jump.dataset.mmJump + '"]');
        if (g) {
          const top = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
          el.scrollTop = top;
        }
        return;
      }
      const sw = e.target.closest('[data-mm-switch]');
      if (sw) {
        e.preventDefault();
        const key = sw.dataset.mmSwitch;
        const o = M();
        o[key] = !o[key];
        Y.momentsConfig.save(o, settingsContactId());
        syncMoments(el);
        if ((key === 'postEnabled' && o.postEnabled) || (key === 'vchatPostEnabled' && o.vchatPostEnabled) || (key === 'vchatStatusEnabled' && o.vchatStatusEnabled) || (key === 'qchatPostEnabled' && o.qchatPostEnabled)) {
          if (H.social && H.social.kick) H.social.kick();
        }
        return;
      }
      const testBtn = e.target.closest('#mm-test-post, #mm-test-shot, #mm-test-vchat, #mm-test-qchat, #mm-test-shot-vchat, #mm-test-shot-qchat, #mm-test-vchat-status');
      if (testBtn) {
        const id = testBtn.id;
        const kind = id === 'mm-test-shot' ? 'shot' : id === 'mm-test-vchat' ? 'vchat-post' : id === 'mm-test-qchat' ? 'qchat-post' : id === 'mm-test-shot-vchat' ? 'shot-vchat' : id === 'mm-test-shot-qchat' ? 'shot-qchat' : id === 'mm-test-vchat-status' ? 'vchat-status' : 'post';
        if (!H.social || typeof H.social.testPost !== 'function') { H.toast('动态模块还没准备好'); return; }
        const res = H.social.testPost(kind, settingsContactId());
        if (res && res.msg) H.toast(res.msg, res.ok ? 2600 : 4500);
        return;
      }
      if (e.target.closest('#mm-open-captions')) {
        H.cardsInit = {
          src: 'added', grp: 'phone', app: 'moments',
          catFilter: 'moments.截图配文', addOpen: true
        };
        if (typeof H.openApp === 'function') H.openApp('cards');
        return;
      }
      if (e.target.closest('#mm-reset')) {
        H.confirm('恢复默认', '把动态设置恢复成默认值？不会动已有动态和聊天记录。', '恢复').then(function (ok) {
          if (!ok) return;
          Y.momentsConfig.reset(settingsContactId());
          syncMoments(el);
          if (H.social && H.social.kick) H.social.kick();
          H.toast('动态设置已恢复默认');
        });
      }
    });
    el.addEventListener('input', function (e) {
      const input = e.target.closest('[data-mm-num]');
      if (!input) return;
      const o = M();
      o[input.dataset.mmNum] = input.value;
      Y.momentsConfig.save(o, settingsContactId());
      syncMoments(el);
    });
    el.addEventListener('change', function (e) {
      const sel = e.target.closest('[data-mm-unit]');
      if (sel) {
        const uk = sel.dataset.mmUnit;
        const info = MM_TIME_UNITS[uk];
        if (!info) return;
        const o = M();
        const oldUnit = timeUnitOf(o[uk]);
        const next = timeUnitOf(sel.value);
        if (oldUnit === next) return;
        info.fields.forEach(function (f) {
          o[f] = timeConvert(o[f], oldUnit, next, !!info.zero);
        });
        o[uk] = next;
        Y.momentsConfig.save(o, settingsContactId());
        syncMoments(el);
        return;
      }
      const input = e.target.closest('[data-mm-num]');
      if (!input) return;
      const o = M();
      o[input.dataset.mmNum] = input.value;
      const out = Y.momentsConfig.save(o, settingsContactId());
      syncMoments(el);
      const v = out[input.dataset.mmNum];
      if (v != null) input.value = v;
    });
  }

  function replyBodyHtml(px, cfg) {
    const syms = Y.reply.SYMS;
    const labels = syms.map(function (x) {
      return x === ' ' ? '空格' : x === '\n' ? '换行' : x;
    });
    return group(px + 'g-pace', '01', '节奏',
        card(px + 'pace', '回复节奏', '', null,
          '<div class="rp-grid">' +
            tile('等待时长（秒）', num(px + 'pace.min', cfg.pace.min, 1, 600) + '<em>–</em>' + num(px + 'pace.max', cfg.pace.max, 1, 600)) +
            tile('一轮最多', num(px + 'pace.bubbles', cfg.pace.bubbles, 1, 5) + '<em>条</em>') +
          '</div>') +
        card(px + 'name', '点名字让 TA 接着说', '', cfg.name.on,
          '<div class="rp-seg" data-rp-seg="' + px + 'name.mode">' +
            '<button type="button" data-v="fast">立即回一条</button>' +
            '<button type="button" data-v="normal">按回复时长</button>' +
          '</div>' +
          '<p class="rp-hint">点顶栏联系人名字，让 TA 再补一句。立即回一条＝点完马上答；按回复时长＝照上面节奏等。</p>')
      ) +
      group(px + 'g-talk', '02', '回不回',
        card(px + 'rn', '已读不回', '', cfg.rn.on,
          '<div class="rp-grid">' +
            tile('概率', num(px + 'rn.pct', cfg.rn.pct, 0, 100) + '<em>%</em>') +
            tile('说明语概率', num(px + 'rn.tipPct', cfg.rn.tipPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          line('换说明语', '不回时偶尔换一句小注', sw(px + 'rn.tipOn', cfg.rn.tipOn, true)) +
          '<p class="rp-hint">连着不回最多一次：上一轮没回，这一轮必回。</p>') +
        card(px + 'poke', '拍一拍代替回话', '', cfg.poke.on,
          '<div class="rp-grid one">' +
            tile('概率', num(px + 'poke.pct', cfg.poke.pct, 0, 100) + '<em>%</em>') +
          '</div>')
      ) +
      group(px + 'g-voice', '03', '怎么说话',
        card(px + 'multi', '多字卡拼句', '', cfg.multi.on,
          '<div class="rp-grid">' +
            tile('概率', num(px + 'multi.pct', cfg.multi.pct, 0, 100) + '<em>%</em>') +
            tile('张数', num(px + 'multi.min', cfg.multi.min, 2, 10) + '<em>–</em>' + num(px + 'multi.max', cfg.multi.max, 2, 10)) +
          '</div>' +
          line('拼接随机标点', '关着固定用空格', sw(px + 'multi.rand', cfg.multi.rand, true)) +
          line('拼接符号', '至少留一枚', '<div class="rp-syms">' + syms.map(function (x, i) {
            return '<button type="button" data-rp-sym="' + i + '"' + (cfg.multi.syms.indexOf(x) >= 0 ? ' class="on"' : '') + '>' + esc(labels[i]) + '</button>';
          }).join('') + '</div>', true)) +
        card(px + 'media', '整条换成图或语音', '', cfg.media.on,
          '<div class="rp-grid">' +
            tile('表情包', num(px + 'media.sticker', cfg.media.sticker, 0, 100) + '<em>%</em>') +
            tile('图片', num(px + 'media.image', cfg.media.image, 0, 100) + '<em>%</em>') +
            tile('语音', num(px + 'media.voice', cfg.media.voice, 0, 100) + '<em>%</em>') +
            tile('emoji', num(px + 'media.emoji', cfg.media.emoji, 0, 100) + '<em>%</em>') +
            tile('emoji 大表情', num(px + 'media.bigEmoji', cfg.media.bigEmoji, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<p class="rp-hint">yanio 里图片不带气泡；一次只发一张，不会把多张图拼进同一条消息。语音只会发字卡库「聊天 → 语音」里上传的真实语音，没有上传就不发空白语音。大表情＝TA 发 emoji 时按此概率发成不带气泡的大透明表情，其余是气泡里的常规大小。</p>') +
        card(px + 'kao', '正文后附颜文字', '', cfg.kao.on,
          '<div class="rp-grid one">' +
            tile('概率', num(px + 'kao.pct', cfg.kao.pct, 0, 100) + '<em>%</em>') +
          '</div>')
      ) +
      group(px + 'g-tail', '04', '余韵',
        (px && px !== 'channels.sms.' ? '' :
          card(px + 'react', '随机贴纸回应你的消息', '', cfg.react.on,
            '<div class="rp-grid one">' +
              tile('概率', num(px + 'react.pct', cfg.react.pct, 0, 100) + '<em>%</em>') +
            '</div>' +
            '<p class="rp-hint">只在桌面短信里生效：你发出消息后，TA 按概率从字卡库「聊天 → 短信贴纸」里随机挑一枚贴在你的消息气泡上；每条消息只贴一枚，已有贴纸会跳过；填 0% 就不贴。</p>')) +
        card(px + 'quote', '引用你的话', '', cfg.quote.on,
          '<div class="rp-grid">' +
            tile('引用你', num(px + 'quote.pct', cfg.quote.pct, 0, 100) + '<em>%</em>') +
            tile('引用自己', num(px + 'quote.selfPct', cfg.quote.selfPct, 0, 100) + '<em>%</em>') +
          '</div>') +
        card(px + 'recall', '撤回后又补发', '', cfg.recall.on,
          '<div class="rp-grid">' +
            tile('撤回', num(px + 'recall.pct', cfg.recall.pct, 0, 100) + '<em>%</em>') +
            tile('再补发', num(px + 'recall.refixPct', cfg.recall.refixPct, 0, 100) + '<em>%</em>') +
            tile('回复后撤回', num(px + 'recall.afterPct', cfg.recall.afterPct == null ? 8 : cfg.recall.afterPct, 0, 100) + '<em>%</em>') +
          '</div>' +
          '<p class="rp-hint">「撤回」＝TA 刚发完几秒内撤回；「再补发」＝撤回后补发新的一句；「回复后撤回」＝你回复 TA 之后，TA 按概率把之前那条（你正在回的那条）收回去。点撤回提示可以查看原文。</p>')
      );
  }

  /* qchat / vchat / 音乐私信：只调回复节奏（等待时长 + 一轮条数），整套回复规则在各自应用内 */
  function replyPaceOnlyHtml(px, cfg, chan) {
    return group(px + 'g-pace', '01', '节奏',
      card(px + 'pace', '回复节奏', '', null,
        '<div class="rp-grid">' +
          tile('等待时长（秒）', num(px + 'pace.min', cfg.pace.min, 1, 600) + '<em>–</em>' + num(px + 'pace.max', cfg.pace.max, 1, 600)) +
          tile('一轮最多', num(px + 'pace.bubbles', cfg.pace.bubbles, 1, 5) + '<em>条</em>') +
        '</div>' +
        '<p class="rp-hint">' + esc(chan ? chan.name : '这个聊天框') + ' 的自动回复只按这里的等待时长与一轮条数走；自动回复开关等应用内设置不变。</p>')
    );
  }

  function followSummary(f) {
    if (!f || !f.on) return '自由挑选 · 轮流发送';
    return '跟随当前框 · ' + timeText(f.window, f.windowUnit, 30, 'min');
  }
  function followGroupHtml(o) {
    const f = (o && o.follow) || (Y.reply.DEFAULTS && Y.reply.DEFAULTS.follow) || { on: true, window: 30, windowUnit: 'min' };
    const on = !!(f && f.on);
    const P = chatPermApi();
    const cid = settingsContactId();
    const r = relayLoad();
    const p = (r && r.proactive) || (H.relay && H.relay.DEFAULTS ? H.relay.DEFAULTS.proactive : { pct: 30, min: 1, max: 10, unit: 'min' });
    const chips = P ? P.BOXES.map(function (b) {
      const cOn = P.can('proact', b.id, cid);
      return '<button type="button" class="cb-chip' + (cOn ? ' on' : '') + '" data-fb-box="' + esc(b.id) +
        '" aria-pressed="' + (cOn ? 'true' : 'false') + '" title="' + esc(b.hint || b.name) + '">' + esc(b.name) + '</button>';
    }).join('') : '';
    const rateInp = '<input class="rp-input" type="number" inputmode="numeric" min="0" max="100" value="' + p.pct + '" data-fb-num="pct">';
    const minInp = '<input class="rp-input" type="number" inputmode="decimal" step="any" min="0.001" max="172800" value="' + p.min + '" data-fb-num="min">';
    const maxInp = '<input class="rp-input" type="number" inputmode="decimal" step="any" min="0.001" max="172800" value="' + p.max + '" data-fb-num="max">';
    return group('g-follow', '00', '主动消息发到哪',
      '<div class="rp-card" data-follow-card>' +
        '<div class="rp-top">' +
          '<span class="rp-name">TA 的主动消息发到哪个聊天框</span>' +
          '<span class="rp-badge" data-follow-sum>' + followSummary(f) + '</span>' +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-seg rp-follow-seg" data-follow-mode role="group" aria-label="主动消息发送方式">' +
            '<button type="button" data-fm="follow"' + (on ? ' class="on"' : '') + '>跟随当前聊天框</button>' +
            '<button type="button" data-fm="free"' + (!on ? ' class="on"' : '') + '>自由挑选聊天框</button>' +
          '</div>' +
          '<div class="rp-follow-follow" data-follow-follow' + (on ? '' : ' hidden') + '>' +
            '<p class="rp-hint">你在任意一个聊天框（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）里发过消息后，下面这段时间内，TA 的主动消息（含主动查岗）只发到这个聊天框，不会到处乱发；时间过了再按平时规则来。</p>' +
            '<div class="rp-grid">' +
              tile('跟随时间（聊过之后多久内还算在这个框）', timeWrap(num('follow.window', f.window, 0.001, 172800, true), 'data-rp-unit', 'follow.windowUnit', f.windowUnit)) +
            '</div>' +
            '<p class="rp-hint">时间范围 1 秒 ~ 48 小时，默认 30 分钟；点数值右侧单位可在秒 / 分钟 / 小时之间切换，切换时自动换算。想让它也能在其他聊天框主动发消息，切到上面的「自由挑选聊天框」。</p>' +
          '</div>' +
          '<div class="rp-follow-manual" data-follow-manual' + (on ? ' hidden' : '') + '>' +
            '<p class="rp-hint">自由挑选：下面由你决定「' + esc(cnameOfCurrent()) + '」能在哪些聊天框主动发消息、多久主动一次（主动权限与「聊天框」页、频率与「主动」页是同一份设置）。TA 会在勾选的聊天框之间轮流发，不再固定当前聊过的框。</p>' +
            '<div class="cb-chips" data-follow-chips>' + chips + '</div>' +
            '<div class="cb-quick">' +
              '<button type="button" class="cb-mini" data-fb-all="1">全选</button>' +
              '<button type="button" class="cb-mini" data-fb-all="0">清空</button>' +
            '</div>' +
            '<div class="rp-grid">' +
              tile('每次到点开口的概率', rateInp + '<em>%</em>') +
              tile('最短间隔', timeWrap(minInp, 'data-fb-unit', 'proactive', p.unit)) +
              tile('最长间隔', timeWrap(maxInp, 'data-fb-unit', 'proactive', p.unit)) +
            '</div>' +
            '<p class="rp-hint">TA 会从上面勾选的聊天框里轮流挑（每个勾选的框都会轮到），到点按概率掷一次；没掷中会再等一轮随机的 最短~最长 间隔。免打扰时段不主动发。这里改的是当前联系人的主动权限，全局权限在「聊天框」页。</p>' +
          '</div>' +
          (contactListSafe().length > 1
            ? '<div class="cb-quick"><button type="button" class="cb-mini" data-fb-bulk>批量管理全部联系人的主动权限</button></div>'
            : '') +
        '</div>' +
      '</div>'
    );
  }
  function cnameOfCurrent() {
    try {
      const cid = settingsContactId();
      if (window.Y && Y.contacts && Y.contacts.name) return Y.contacts.name(cid, 'sms') || '联系人';
    } catch (e) {}
    return '联系人';
  }
  function replyHtml(o) {
    const chans = Y.reply.CHANNELS || [];
    const split = !!(o.channels && o.channels.mode === 'split');
    return '<div class="rp-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">REPLY</span>' +
        '<h3 class="rp-hero-t">TA 怎么回你</h3>' +
        '<p class="rp-hero-p">回复设置。改完立即生效；主动消息在「主动」页，七个聊天框的统一权限（主动 / 自动回复 / 转发 / 雪迹发送 / 心跳显示）在「聊天框」页。</p>' +
      '</div>' +
      (split ? '' :
        '<div class="rp-jump">' +
          '<button type="button" data-rp-jump="g-follow">发到哪</button>' +
          '<button type="button" data-rp-jump="g-pace">节奏</button>' +
          '<button type="button" data-rp-jump="g-talk">回不回</button>' +
          '<button type="button" data-rp-jump="g-voice">怎么说话</button>' +
          '<button type="button" data-rp-jump="g-tail">余韵</button>' +
        '</div>') +
      '<div class="rp-card" data-rp-row="pace">' +
        '<div class="rp-top">' +
          '<span class="rp-name">七个聊天框</span>' +
          '<span class="rp-badge" data-rp-sum="pace">' + paceSum(o) + '</span>' +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-seg" data-rp-seg="channels.mode">' +
            '<button type="button" data-v="unified">统一设置</button>' +
            '<button type="button" data-v="split">分开设置</button>' +
          '</div>' +
          '<p class="rp-hint">统一＝下面整套回复设置（节奏 / 回不回 / 怎么说话 / 余韵）七个聊天框共用；分开＝聊天 / 短信 / 动态私信各有一整套，qchat / vchat / 音乐私信各调自己的回复节奏。第一次切开会复制当前统一值。</p>' +
        '</div>' +
      '</div>' +
      followGroupHtml(o) +
      (split ? chans.map(function (c) {
          const px = 'channels.' + c.id + '.';
          const body = o.channels[c.id] || o;
          return '<div class="rp-chan-sec" data-rp-chan="' + c.id + '">' +
            '<h4 class="rp-chan-t">' + esc(c.name) + '<small>' + esc(c.hint) + '</small></h4>' +
            (c.paceOnly ? replyPaceOnlyHtml(px, body, c) : replyBodyHtml(px, body)) +
          '</div>';
        }).join('')
        : replyBodyHtml('', o)) +
      '<button class="rp-reset" type="button" id="rp-reset">恢复回复设置默认值</button>' +
    '</div>';
  }

  /* ---------------- 同步界面 ---------------- */
  function sync(el) {
    const o = R();
    const s = summaries(o);
    el.querySelectorAll('[data-rp-sum]').forEach(function (node) {
      const txt = s[node.dataset.rpSum];
      if (txt != null) node.textContent = txt;
    });
    el.querySelectorAll('[data-rp-switch]').forEach(function (btn) {
      const on = !!get(o, btn.dataset.rpSwitch);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-rp-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const v = get(o, input.dataset.rpNum);
      if (v != null && String(input.value) !== String(v)) input.value = v;
    });
    el.querySelectorAll('[data-rp-unit]').forEach(function (sel) {
      const u = timeUnitOf(get(o, sel.dataset.rpUnit));
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
    el.querySelectorAll('[data-rp-seg]').forEach(function (seg) {
      const v = get(o, seg.dataset.rpSeg);
      seg.querySelectorAll('[data-v]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.v === v);
      });
    });
    el.querySelectorAll('[data-rp-row]').forEach(function (row) {
      const id = row.dataset.rpRow;
      /* pace 卡和模式卡没有开关，不参与 off 变暗 */
      if (id === 'pace' || /\.pace$/.test(id)) return;
      row.classList.toggle('off', !get(o, id + '.on'));
    });
    el.querySelectorAll('[data-rp-sym]').forEach(function (b) {
      const sec = b.closest('[data-rp-chan]');
      const px = sec ? 'channels.' + sec.dataset.rpChan + '.' : '';
      const list = get(o, px + 'multi.syms') || [];
      const sym = Y.reply.SYMS[Number(b.dataset.rpSym)];
      b.classList.toggle('on', list.indexOf(sym) >= 0);
    });
    el.querySelectorAll('[data-follow-sum]').forEach(function (node) {
      node.textContent = followSummary(o.follow);
    });
    el.querySelectorAll('[data-follow-mode] button').forEach(function (b) {
      const on = !!(o.follow && o.follow.on);
      b.classList.toggle('on', b.dataset.fm === 'follow' ? on : !on);
    });
    el.querySelectorAll('[data-follow-follow]').forEach(function (node) {
      node.hidden = !(o.follow && o.follow.on);
    });
    el.querySelectorAll('[data-follow-manual]').forEach(function (node) {
      node.hidden = !!(o.follow && o.follow.on);
    });
    syncFollowManual(el);
  }

  function syncFollowManual(el) {
    if (!el) return;
    const P = chatPermApi();
    const cid = settingsContactId();
    el.querySelectorAll('[data-fb-box]').forEach(function (btn) {
      const on = P ? P.can('proact', btn.dataset.fbBox, cid) : false;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const o = relayLoad();
    const p = o && o.proactive;
    if (!p) return;
    el.querySelectorAll('[data-fb-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const key = input.dataset.fbNum;
      if (p[key] != null && String(input.value) !== String(p[key])) input.value = p[key];
    });
    el.querySelectorAll('[data-fb-unit]').forEach(function (sel) {
      const u = timeUnitOf(p.unit);
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
  }

  function saveFollowNum(el, input, commit) {
    const o = relayLoad();
    if (!o || !o.proactive) return;
    const key = input.dataset.fbNum;
    const def = key === 'pct' ? 30 : (key === 'max' ? 10 : 1);
    let v = Number(input.value);
    if (!isFinite(v)) v = def;
    if (key === 'pct') v = Math.max(0, Math.min(100, Math.round(v)));
    else v = timeNorm(v, o.proactive.unit, def, 'min');
    o.proactive[key] = v;
    if (o.proactive.max < o.proactive.min) {
      if (key === 'min') o.proactive.max = o.proactive.min;
      else o.proactive.min = o.proactive.max;
    }
    const out = relaySave(o);
    try { window.dispatchEvent(new CustomEvent('yanio:reply-changed')); } catch (e) {}
    syncFollowManual(el);
    if (commit && out && out.proactive) input.value = out.proactive[key];
  }

  function saveAndSync(el, o) {
    Y.reply.save(o, settingsContactId());
    sync(el);
  }

  function bindReply(el) {
    el.addEventListener('click', function (e) {
      const fbBulk = e.target.closest('[data-fb-bulk]');
      if (fbBulk) {
        settingsTab = 'boxes';
        paintSettings(el);
        const g = el.querySelector('[data-rp-group="cb-contact"]');
        if (g) el.scrollTop = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
        return;
      }
      const jumpBtn = e.target.closest('[data-rp-jump]');
      if (jumpBtn) {
        const g = el.querySelector('[data-rp-group="' + jumpBtn.dataset.rpJump + '"]');
        if (g) {
          const top = el.scrollTop + g.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
          el.scrollTop = top;
        }
        return;
      }

      const fmBtn = e.target.closest('[data-follow-mode] button');
      if (fmBtn) {
        const o = R();
        if (!o.follow) o.follow = JSON.parse(JSON.stringify(Y.reply.DEFAULTS.follow));
        const wantOn = fmBtn.dataset.fm === 'follow';
        if (!!o.follow.on !== wantOn) {
          o.follow.on = wantOn;
          Y.reply.save(o, settingsContactId());
          sync(el);
        }
        return;
      }

      const fbAll = e.target.closest('[data-fb-all]');
      if (fbAll) {
        const P = chatPermApi();
        if (!P) return;
        const cid = settingsContactId();
        const on = fbAll.dataset.fbAll === '1';
        P.BOX_IDS.forEach(function (b) { P.setContact('proact', b, on, cid); });
        syncFollowManual(el);
        return;
      }

      const fbBox = e.target.closest('[data-fb-box]');
      if (fbBox) {
        const P = chatPermApi();
        if (!P) return;
        const cid = settingsContactId();
        const box = fbBox.dataset.fbBox;
        P.setContact('proact', box, !P.can('proact', box, cid), cid);
        syncFollowManual(el);
        return;
      }

      const swBtn = e.target.closest('[data-rp-switch]');
      if (swBtn) {
        e.preventDefault();
        const o = R();
        const path = swBtn.dataset.rpSwitch;
        const on = !get(o, path);
        set(o, path, on);
        Y.reply.save(o, settingsContactId());
        sync(el);
        return;
      }

      const segBtn = e.target.closest('[data-rp-seg] button');
      if (segBtn) {
        const seg = segBtn.closest('[data-rp-seg]');
        const o = R();
        const path = seg.dataset.rpSeg;
        const val = segBtn.dataset.v;
        /* 第一次切到分开：用当前统一值给七个渠道各复制一整套；之后保留各自改过的值 */
        if (path === 'channels.mode' && val === 'split' && !o.channels.seeded) {
          (Y.reply.CHANNELS || []).forEach(function (c) {
            o.channels[c.id] = Y.reply.seedFor ? Y.reply.seedFor(o) : o.channels[c.id];
          });
          o.channels.seeded = true;
        }
        set(o, path, val);
        Y.reply.save(o, settingsContactId());
        /* 模式切换改变页面结构（统一一套 ↔ 三渠道各一套），整体重渲染 */
        if (path === 'channels.mode') paintSettings(el);
        else sync(el);
        return;
      }

      const symBtn = e.target.closest('[data-rp-sym]');
      if (symBtn) {
        const o = R();
        const sec = symBtn.closest('[data-rp-chan]');
        const px = sec ? 'channels.' + sec.dataset.rpChan + '.' : '';
        const sym = Y.reply.SYMS[Number(symBtn.dataset.rpSym)];
        const list = (get(o, px + 'multi.syms') || []).slice();
        const i = list.indexOf(sym);
        if (i >= 0) {
          if (list.length <= 1) { H.toast('至少留一枚拼接符号'); return; }
          list.splice(i, 1);
        } else {
          list.push(sym);
        }
        set(o, px + 'multi.syms', list);
        saveAndSync(el, o);
        return;
      }

      if(e.target.closest('#steal-now')){
        const o = R();
        if(!o.steal.on){ H.toast('先打开「TA 偷用我的手机发消息」'); return; }
        const targetCid = settingsContactId();
        const d = chatDoc(targetCid);
        if(!d){ H.toast('还没有聊天记录，先去聊两句'); return; }
        const picked = Y.reply.pickSteal ? Y.reply.pickSteal(d, o) : null;
        if(!picked || !picked.item){ H.toast('字卡库和聊天里都没有可用的内容'); return; }
        const m = Y.reply.makeStealRecord(picked.item);
        const cid = String((d.profile && d.profile.id) || targetCid || '');
        m.viaSender = 'contact';
        m.viaSenderId = cid;
        try { m.viaSenderName = (Y.contacts && cid && Y.contacts.contactName(cid)) || (d.profile && d.profile.name) || '联系人'; } catch (e) { m.viaSenderName = '联系人'; }
        d.messages.push(m);
        if(!d.meta) d.meta = {};
        d.meta.lastStealAt = m.at;
        if(!saveChatDoc(cid, d)){ H.toast('这次没发出去，请稍后再试'); return; }
        H.toast('TA 偷偷用你的手机发了一条');
        return;
      }

      if(e.target.closest('#steal-sms-now') || e.target.closest('#steal-dm-now') || e.target.closest('[data-steal-box]')){
        const o = R();
        if(!o.steal.on){ H.toast('先打开「TA 偷用我的手机发消息」'); return; }
        const boxEl = e.target.closest('[data-steal-box]');
        const ch = boxEl ? String(boxEl.getAttribute('data-steal-box') || 'chat') : (e.target.closest('#steal-sms-now') ? 'sms' : 'dm');
        const boxNames = { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
        if(typeof H.stealMessageNow !== 'function'){ H.toast('还没准备好'); return; }
        const res = H.stealMessageNow(ch, { contactId: settingsContactId() });
        if(res && res.ok) H.toast((res.contactName ? '「' + res.contactName + '」' : 'TA') + ' 偷偷用你的手机往' + (boxNames[ch] || ch) + '发了一条');
        else H.toast('这个聊天框里还没有可用的内容');
        return;
      }

      if(e.target.closest('#steal-like-now') || e.target.closest('#steal-comment-now') ||
         e.target.closest('#steal-repost-now') || e.target.closest('#steal-post-now') || e.target.closest('[data-steal-moment]')){
        const o = R();
        if(!o.steal.on){ H.toast('先打开「TA 偷用我的手机发消息」'); return; }
        const mEl = e.target.closest('[data-steal-moment]');
        let platform = '';
        let act = '';
        if (mEl) {
          const parts = String(mEl.getAttribute('data-steal-moment') || '').split(':');
          platform = parts[0] || '';
          act = parts[1] || '';
        } else {
          act = e.target.closest('#steal-like-now') ? 'like'
            : e.target.closest('#steal-comment-now') ? 'comment'
            : e.target.closest('#steal-repost-now') ? 'repost' : 'post';
        }
        const actKey = { like: 'like', comment: 'comment', repost: 'repost', post: 'post' }[act];
        if(actKey && o.steal[actKey] === false){
          const names = { like: '偷点赞', comment: '偷评论', repost: '偷转推', post: '偷发动态' };
          H.toast('先打开「' + names[actKey] + '」');
          return;
        }
        const targetCid = settingsContactId();
        const opts = { action: act, force: true, contactId: targetCid };
        if (platform) opts.platform = platform;
        const done = typeof H.stealMomentFromPhone === 'function'
          ? H.stealMomentFromPhone(opts) : '';
        const platName = { x: '站内动态', vchat: 'vchat 朋友圈', qchat: 'qchat 空间' }[platform] || '';
        const msg = done === 'like' ? 'TA 偷偷用你的手机点了个赞'
          : done === 'comment' ? 'TA 偷偷用你的手机评了一句'
          : done === 'repost' ? 'TA 偷偷用你的手机转推了'
          : done === 'post' ? 'TA 偷偷用你的手机发了条动态'
          : '';
        H.toast(msg ? (platName ? platName + ' · ' + msg : msg) : '这次没做成，请稍后再试（对应动态页可能还没有 TA 的动态）');
        return;
      }

      if (e.target.closest('#fav-reset')) {
        H.confirm('恢复默认', '把收藏概率恢复成默认值？不会动已有的收藏记录。', '恢复').then(function (ok) {
          if (!ok) return;
          const o = R();
          o.fav = JSON.parse(JSON.stringify(Y.reply.DEFAULTS.fav));
          Y.reply.save(o, settingsContactId());
          sync(el);
          H.toast('收藏设置已恢复默认');
        });
        return;
      }
      if (e.target.closest('#rp-reset')) {
        H.confirm('恢复默认', '把回复设置恢复成默认值？偷拿手机在桌面第三页「查岗」，不受影响；也不会动个人资料和聊天记录。', '恢复').then(function (ok) {
          if (!ok) return;
          const prev = R();
          const keep = prev.steal;
          const keepFav = prev.fav;
          Y.reply.reset(settingsContactId());
          const next = Y.reply.load(settingsContactId());
          next.steal = keep;
          if (keepFav) next.fav = keepFav;
          Y.reply.save(next, settingsContactId());
          paintSettings(el);
          H.toast('回复设置已恢复默认');
        });
      }
    });

    /* 边输边存：不等失焦，避免改完直接返回时数字没落盘 */
    el.addEventListener('input', function (e) {
      const fb = e.target.closest('[data-fb-num]');
      if (fb) { saveFollowNum(el, fb, false); return; }
      const input = e.target.closest('[data-rp-num]');
      if (!input) return;
      const o = R();
      set(o, input.dataset.rpNum, input.value);
      Y.reply.save(o, settingsContactId());
      sync(el);
    });

    el.addEventListener('change', function (e) {
      const fbSel = e.target.closest('[data-fb-unit]');
      if (fbSel) {
        const o = relayLoad();
        if (!o || !o.proactive) return;
        const next = timeUnitOf(fbSel.value);
        const oldUnit = timeUnitOf(o.proactive.unit);
        if (next === oldUnit) return;
        o.proactive.min = timeConvert(o.proactive.min, oldUnit, next);
        o.proactive.max = timeConvert(o.proactive.max, oldUnit, next);
        o.proactive.unit = next;
        relaySave(o);
        try { window.dispatchEvent(new CustomEvent('yanio:reply-changed')); } catch (e2) {}
        syncFollowManual(el);
        return;
      }
      const fbNum = e.target.closest('[data-fb-num]');
      if (fbNum) { saveFollowNum(el, fbNum, true); return; }
      const sel = e.target.closest('[data-rp-unit]');
      if (sel) {
        const o = R();
        const unitPath = sel.dataset.rpUnit;
        const next = timeUnitOf(sel.value);
        const oldUnit = timeUnitOf(get(o, unitPath));
        if (next === oldUnit) return;
        const field = unitPath.replace(/Unit$/, '');
        set(o, field, timeConvert(get(o, field), oldUnit, next));
        set(o, unitPath, next);
        Y.reply.save(o, settingsContactId());
        sync(el);
        return;
      }
      const input = e.target.closest('[data-rp-num]');
      if (!input) return;
      const o = R();
      set(o, input.dataset.rpNum, input.value);
      const out = Y.reply.save(o, settingsContactId());
      sync(el);
      const v = get(out, input.dataset.rpNum);
      input.value = v;
    });
  }

  /* ---------------- 状态：梦角换我的状态 ---------------- */
  function SC() { return Y.statusConfig ? Y.statusConfig.load(settingsContactId()) : { enabled: true, directProb: 15, requestProb: 25, cooldownMin: 30, cooldownMinUnit: 'min' }; }
  function ssw(key, on) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-st-switch="' + key + '"><i></i></button>';
  }
  function snum(key, val, min, max, any) {
    return '<input class="rp-input" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max +
      '" value="' + val + '" data-st-num="' + key + '">';
  }
  function statusSum(c) {
    return c.enabled ? (c.directProb + '% 直接 · ' + c.requestProb + '% 申请 · 冷却 ' + timeText(c.cooldownMin, c.cooldownMinUnit, 30, 'min')) : '关';
  }
  function syncStatus(el) {
    if (!Y.statusConfig) return;
    const c = SC();
    const sum = el.querySelector('[data-st-sum="auto"]');
    if (sum) sum.textContent = statusSum(c);
    el.querySelectorAll('[data-st-switch]').forEach(function (b) {
      const on = !!c[b.dataset.stSwitch];
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-st-num]').forEach(function (i) {
      if (document.activeElement !== i) i.value = c[i.dataset.stNum];
    });
    el.querySelectorAll('[data-st-unit]').forEach(function (sel) {
      const u = timeUnitOf(c[sel.dataset.stUnit]);
      if (sel.value !== u) sel.value = u;
      syncUnitSel(sel);
    });
  }
  function bindStatus(el) {
    if (!Y.statusConfig) return;
    el.addEventListener('click', function (e) {
      const sw = e.target.closest('[data-st-switch]');
      if (sw) {
        const c = SC();
        c[sw.dataset.stSwitch] = !c[sw.dataset.stSwitch];
        Y.statusConfig.save(c, settingsContactId());
        syncStatus(el);
        return;
      }
      if (e.target.closest('#status-reset')) {
        Y.statusConfig.reset(settingsContactId());
        syncStatus(el);
        H.toast('状态设置已恢复默认');
      }
    });
    function saveNum(input) {
      const c = SC();
      c[input.dataset.stNum] = input.value;
      const out = Y.statusConfig.save(c, settingsContactId());
      c[input.dataset.stNum] = out[input.dataset.stNum];
      syncStatus(el);
    }
    el.addEventListener('input', function (e) {
      const i = e.target.closest('[data-st-num]');
      if (i) saveNum(i);
    });
    el.addEventListener('change', function (e) {
      const sel = e.target.closest('[data-st-unit]');
      if (sel) {
        const c = SC();
        const next = timeUnitOf(sel.value);
        const oldUnit = timeUnitOf(c[sel.dataset.stUnit]);
        if (next === oldUnit) return;
        const field = sel.dataset.stUnit.replace(/Unit$/, '');
        c[field] = timeConvert(c[field], oldUnit, next);
        c[sel.dataset.stUnit] = next;
        Y.statusConfig.save(c, settingsContactId());
        syncStatus(el);
        return;
      }
      const i = e.target.closest('[data-st-num]');
      if (i) saveNum(i);
    });
  }

  /* ---------------- 七聊天框通话设置（全局默认 + 按联系人单独覆盖） ---------------- */
  let callScope = 'global';
  function callApi() { return window.YanioChatCall || null; }
  function callScopeCid() {
    if (callScope === 'global') return '';
    const list = contactListSafe();
    return list.some(function (c) { return c && c.id === callScope; }) ? callScope : '';
  }
  function callScopeName(cid) {
    const list = contactListSafe();
    const hit = list.filter(function (c) { return c && c.id === cid; })[0];
    if (!hit) return '联系人';
    return (window.Y && Y.contacts && Y.contacts.name) ? (Y.contacts.name(cid, 'sms') || hit.name || cid) : (hit.name || cid);
  }
  function callSettingsHtml() {
    const A = callApi();
    if (!A) return '<div class="rp-card"><p class="rp-hint">通话模块还没加载，刷新后再试。</p></div>';
    const list = contactListSafe();
    const cid = callScopeCid();
    const ov = cid ? A.hasOverride(cid) : false;
    const c = A.config(cid || undefined);
    const def = A.defaults();
    const bar = '<div class="set-contact-bar"><span class="set-contact-k">编辑范围</span><div class="set-contact-chips">' +
      '<button type="button" class="set-contact-chip' + (!cid ? ' on' : '') + '" data-cc-scope="">全局默认</button>' +
      list.map(function (x) {
        return '<button type="button" class="set-contact-chip' + (cid === x.id ? ' on' : '') + '" data-cc-scope="' + esc(x.id) + '">' + esc(callScopeName(x.id)) + '</button>';
      }).join('') +
    '</div></div>';
    const ovCard = !cid ? '' :
      '<div class="rp-card" data-cc-ov-card>' +
        '<div class="rp-top"><span class="rp-name">单独设置这位联系人</span>' + (ov ? '<span class="rp-badge">已开启</span>' : '') +
          '<button type="button" class="rp-switch' + (ov ? ' on' : '') + '" role="switch" aria-checked="' + (ov ? 'true' : 'false') + '" data-cc-override><i></i></button>' +
        '</div>' +
        '<div class="rp-fields"><p class="rp-hint">关着＝跟随全局默认；打开后可单独调这位联系人的结局概率、响铃、来电频率与开关，不影响其他联系人。</p>' +
          (ov ? '<div class="rp-actions"><button type="button" class="rp-reset" data-cc-reset-contact>恢复跟随全局默认</button></div>' : '') +
        '</div>' +
      '</div>';
    const dis = (cid && !ov) ? ' disabled' : '';
    function num(key, label, hint, min, max, step, unit) {
      return '<div class="rp-tile"><span class="rp-tile-k">' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span>' +
        '<div class="rp-num"><input class="rp-input" type="number" inputmode="decimal" min="' + min + '" max="' + max + '"' +
          (step ? ' step="' + step + '"' : '') + ' value="' + c[key] + '" data-cc-num="' + key + '" data-cc-def="' + def[key] + '"' + dis + '>' +
        (unit ? '<em>' + unit + '</em>' : '') + '</div></div>';
    }
    return '<div class="rp-sec" data-cc-settings>' +
      '<div class="rp-hero"><span class="rp-hero-k">CALL</span><h3 class="rp-hero-t">七聊天框通话</h3>' +
        '<p class="rp-hero-p">聊天 / 短信 / 私信 / qchat / vchat / tchat / 音乐私信里的通话共用这套本地模拟；改完立即生效，通话记录进入桌面「通话」最近通话与统计。</p></div>' +
      bar + ovCard +
      '<div class="rp-card" data-cc-card>' +
        '<div class="rp-top"><span class="rp-name">呼叫结局概率</span><span class="rp-badge" data-cc-sum></span></div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            num('answerPct', '接通', '', 0, 100, 1, '%') +
            num('rejectPct', '拒绝', '', 0, 100, 1, '%') +
            num('missPct', '未接', '', 0, 100, 1, '%') +
            num('busyPct', '忙线', '', 0, 100, 1, '%') +
          '</div>' +
          '<p class="rp-hint">四项按权重随机，不必凑满 100；全为 0 时回退默认 60 / 15 / 15 / 10。</p>' +
        '</div>' +
      '</div>' +
      '<div class="rp-card" data-cc-card>' +
        '<div class="rp-top"><span class="rp-name">响铃</span><span class="rp-badge" data-cc-sum="ring"></span></div>' +
        '<div class="rp-fields"><div class="rp-grid">' +
          num('ringMin', '最短等待', '秒', 0.5, 60, 0.5) +
          num('ringMax', '最长等待', '秒', 0.5, 60, 0.5) +
        '</div><p class="rp-hint">拨出后在这段时间里等对方接起；上限会自动不小于下限。</p></div>' +
      '</div>' +
      '<div class="rp-card" data-cc-card>' +
        '<div class="rp-top"><span class="rp-name">TA 主动来电</span><span class="rp-badge" data-cc-sum="incoming"></span>' +
          '<button type="button" class="rp-switch' + (c.incomingOn ? ' on' : '') + '" role="switch" aria-checked="' + (c.incomingOn ? 'true' : 'false') + '" data-cc-switch="incomingOn"' + dis + '><i></i></button>' +
        '</div>' +
        '<div class="rp-fields">' +
          '<div class="rp-grid">' +
            num('incomingPct', '掷中概率', '', 0, 100, 1, '%') +
            num('incomingMin', '最短间隔', '分钟', 1, 1440, 1) +
            num('incomingMax', '最长间隔', '分钟', 1, 1440, 1) +
            num('incomingRingMin', '响铃最短', '秒', 2, 120, 1) +
            num('incomingRingMax', '响铃最长', '秒', 2, 120, 1) +
          '</div>' +
          '<p class="rp-hint">只在你停在某个聊天会话、没有通话、不是免打扰时才有机会打来；到间隔时掷一次概率，命中才响铃。</p>' +
        '</div>' +
      '</div>' +
      (!cid ? '<button class="rp-reset" type="button" data-cc-reset-global>恢复全局默认值</button>' : '') +
    '</div>';
  }
  function syncCallSettings(el) {
    if (!el) return;
    const box = el.querySelector('[data-cc-settings]');
    if (!box) return;
    const A = callApi();
    if (!A) return;
    const cid = callScopeCid();
    const ov = cid ? A.hasOverride(cid) : false;
    const c = A.config(cid || undefined);
    const dis = !!(cid && !ov);
    box.querySelectorAll('[data-cc-num]').forEach(function (i) {
      i.disabled = dis;
      if (document.activeElement !== i && c[i.dataset.ccNum] != null) i.value = c[i.dataset.ccNum];
    });
    box.querySelectorAll('[data-cc-switch]').forEach(function (b) {
      const on = !!c[b.dataset.ccSwitch];
      b.disabled = dis;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const sum = box.querySelector('[data-cc-sum]:not([data-cc-sum="ring"]):not([data-cc-sum="incoming"])');
    if (sum) sum.textContent = c.answerPct + ' / ' + c.rejectPct + ' / ' + c.missPct + ' / ' + c.busyPct + '%';
    const ring = box.querySelector('[data-cc-sum="ring"]');
    if (ring) ring.textContent = c.ringMin + '~' + c.ringMax + ' 秒';
    const inc = box.querySelector('[data-cc-sum="incoming"]');
    if (inc) inc.textContent = c.incomingOn ? (c.incomingPct + '% · ' + c.incomingMin + '~' + c.incomingMax + ' 分钟') : '关';
    const ovSw = box.querySelector('[data-cc-override]');
    if (ovSw) {
      ovSw.classList.toggle('on', ov);
      ovSw.setAttribute('aria-checked', ov ? 'true' : 'false');
    }
  }
  function bindCallSettings(el) {
    function saveCallNum(input, commit) {
      const A = callApi();
      if (!A) return;
      const cid = callScopeCid();
      const key = input.dataset.ccNum;
      let v = Number(input.value);
      if (!isFinite(v)) v = Number(input.dataset.ccDef);
      if (cid && !A.hasOverride(cid)) A.setOverride(cid, true);
      const out = cid ? A.setContactConfig(cid, { [key]: v }) : A.setDefaultConfig({ [key]: v });
      const nv = out && out[key];
      if (nv != null && (commit || String(v) !== String(nv))) input.value = nv;
      syncCallSettings(el);
    }
    el.addEventListener('click', function (e) {
      const scopeBtn = e.target.closest('[data-cc-scope]');
      if (scopeBtn) {
        callScope = scopeBtn.dataset.ccScope || 'global';
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        return;
      }
      const ovBtn = e.target.closest('[data-cc-override]');
      if (ovBtn) {
        const A = callApi(); const cid = callScopeCid();
        if (!A || !cid) return;
        A.setOverride(cid, !A.hasOverride(cid));
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        return;
      }
      if (e.target.closest('[data-cc-reset-contact]')) {
        const A = callApi(); const cid = callScopeCid();
        if (A && cid) { A.resetContactConfig(cid); const top = el.scrollTop; paintSettings(el); el.scrollTop = top; H.toast('已恢复跟随全局默认'); }
        return;
      }
      if (e.target.closest('[data-cc-reset-global]')) {
        const A = callApi();
        if (A) { A.setDefaultConfig(A.defaults()); syncCallSettings(el); H.toast('已恢复全局默认通话设置'); }
        return;
      }
      const sw = e.target.closest('[data-cc-switch]');
      if (sw) {
        const A = callApi();
        if (!A || sw.disabled) return;
        const cid = callScopeCid();
        const key = sw.dataset.ccSwitch;
        const cur = A.config(cid || undefined);
        if (cid && !A.hasOverride(cid)) A.setOverride(cid, true);
        if (cid) A.setContactConfig(cid, { [key]: !cur[key] });
        else A.setDefaultConfig({ [key]: !cur[key] });
        syncCallSettings(el);
        return;
      }
    });
    el.addEventListener('input', function (e) {
      const i = e.target.closest('[data-cc-num]');
      if (i && !i.disabled) saveCallNum(i, false);
    });
    el.addEventListener('change', function (e) {
      const i = e.target.closest('[data-cc-num]');
      if (i && !i.disabled) saveCallNum(i, true);
    });
  }

  /* ---------------- 聊天框：七个聊天框的统一权限 / 相关设置 ---------------- */
  function chatPermApi() { return window.YanioChatPerm || (Y && Y.chatPerm) || null; }
  function readDocJson(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function fireKeyStorage(key, raw) {
    try {
      let ev = null;
      try {
        ev = new StorageEvent('storage', { key: key, newValue: raw == null ? null : String(raw), oldValue: null, storageArea: localStorage, url: location.href });
      } catch (e) { ev = null; }
      if (!ev) {
        ev = document.createEvent('Event');
        ev.initEvent('storage', false, false);
        ev.key = key;
        ev.newValue = raw == null ? null : String(raw);
      }
      window.dispatchEvent(ev);
    } catch (e) {}
  }
  function writeDocJson(key, doc) {
    let text = '';
    try {
      text = JSON.stringify(doc);
      if (Y.store && typeof Y.store.saveRaw === 'function') {
        const ok = Y.store.saveRaw(key, doc) !== false;
        if (!ok) { try { localStorage.setItem(key, text); } catch (e2) { return false; } }
      } else localStorage.setItem(key, text);
    } catch (e) { return false; }
    fireKeyStorage(key, text);
    return true;
  }
  const CB_QC_DEFAULT = { autoReply: true, speed: 'normal', readReceipt: true, enterSend: true, sound: true };
  function cbQcPrefs() {
    const d = readDocJson('yanio.qchat.v1', null) || {};
    const p = (d.prefs && typeof d.prefs === 'object') ? d.prefs : {};
    return Object.assign({}, CB_QC_DEFAULT, p);
  }
  function cbSaveQcPref(key, val) {
    const d = readDocJson('yanio.qchat.v1', null) || {};
    if (!d.v) d.v = 1;
    d.prefs = Object.assign({}, CB_QC_DEFAULT, (d.prefs && typeof d.prefs === 'object') ? d.prefs : {});
    d.prefs[key] = val;
    return writeDocJson('yanio.qchat.v1', d);
  }
  function cbVcSettings() {
    const d = readDocJson('yanio.vchat.v1', null) || {};
    const st = (d.settings && typeof d.settings === 'object') ? d.settings : {};
    return { enterSend: st.enterSend !== false, days3: st.days3 !== false };
  }
  function cbSaveVc(key, val) {
    const d = readDocJson('yanio.vchat.v1', null) || {};
    if (!d.v) d.v = 1;
    d.settings = Object.assign({ enterSend: true, days3: true }, (d.settings && typeof d.settings === 'object') ? d.settings : {});
    d.settings[key] = val;
    return writeDocJson('yanio.vchat.v1', d);
  }
  const CB_MU_DEFAULT = { invitePct: 5, autoChat: false };
  function cbMuCfg(cid) {
    const d = readDocJson('yanio.music.v1', null) || {};
    const bc = (d.byContact && typeof d.byContact === 'object' && d.byContact[cid] && typeof d.byContact[cid] === 'object') ? d.byContact[cid] : {};
    return Object.assign({}, CB_MU_DEFAULT, bc);
  }
  function cbSaveMu(cid, key, val) {
    const d = readDocJson('yanio.music.v1', null) || {};
    if (!d.v) d.v = 1;
    if (!d.byContact || typeof d.byContact !== 'object') d.byContact = {};
    const cur = Object.assign({}, CB_MU_DEFAULT, (d.byContact[cid] && typeof d.byContact[cid] === 'object') ? d.byContact[cid] : {});
    cur[key] = val;
    d.byContact[cid] = cur;
    return writeDocJson('yanio.music.v1', d);
  }
  function cbSwitch(attr, val, on, label) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' +
      (on ? 'true' : 'false') + '" ' + attr + '="' + esc(val) + '" aria-label="' + esc(label) + '"><i></i></button>';
  }
  function cbChips(P, scope, cap, map, disabled) {
    return '<div class="cb-chips">' + P.BOXES.map(function (b) {
      const on = !!map[b.id];
      return '<button type="button" class="cb-chip' + (on ? ' on' : '') + '" data-cb-scope="' + scope +
        '" data-cb-cap="' + esc(cap) + '" data-cb-box="' + esc(b.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' +
        (disabled ? ' disabled' : '') + ' title="' + esc(b.hint || b.name) + '">' + esc(b.name) + '</button>';
    }).join('') + '</div>';
  }
  function cbCapsHtml(P, scope, doc, cid, disabled) {
    return P.CAPS.map(function (c) {
      const map = scope === 'global'
        ? (doc.global[c.id] || P.defaultCap(c.id))
        : P.effective(c.id, cid);
      return '<div class="rp-card cb-card">' +
        '<div class="rp-top"><span class="rp-name">' + esc(c.name) + '</span>' +
          '<span class="rp-badge" data-cb-sum="' + scope + ':' + c.id + '"></span></div>' +
        '<div class="rp-fields">' +
          '<p class="rp-hint">' + esc(c.hint) + '</p>' +
          cbChips(P, scope, c.id, map, disabled) +
          '<div class="cb-quick">' +
            '<button type="button" class="cb-mini" data-cb-all="' + esc(c.id) + '" data-cb-scope="' + scope + '" data-cb-val="1"' + (disabled ? ' disabled' : '') + '>全选</button>' +
            '<button type="button" class="cb-mini" data-cb-all="' + esc(c.id) + '" data-cb-scope="' + scope + '" data-cb-val="0"' + (disabled ? ' disabled' : '') + '>清空</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }
  let cbBatchCap = 'proact';
  function cbContactName(c) {
    try {
      if (window.Y && Y.contacts && Y.contacts.name) return Y.contacts.name(c.id, 'sms') || c.name || c.id;
    } catch (e) {}
    return c.name || c.id;
  }
  function cbBoxShort(id) {
    return { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', music: '音乐' }[id] || id;
  }
  function cbMatrixHtml(P, doc, fixedCap) {
    const list = contactListSafe();
    if (list.length < 2) return '';
    const cap = fixedCap || cbBatchCap;
    const capName = P.CAP_NAME[cap] || cap;
    const capHint = P.CAP_HINT[cap] || '';
    const info = P.view(cap, list.map(function (c) { return c.id; })) || { global: P.defaultCap(cap), contacts: {} };
    const tabs = fixedCap ? '' : '<div class="rp-seg cb-seg cb-m-caps">' + P.CAPS.map(function (c) {
      return '<button type="button" data-cb-m-cap="' + esc(c.id) + '"' + (c.id === cap ? ' class="on"' : '') + '>' + esc(c.name) + '</button>';
    }).join('') + '</div>';
    const head = '<div class="cb-m-row cb-m-head">' +
      '<span class="cb-m-name">联系人</span>' +
      P.BOXES.map(function (b) {
        return '<button type="button" class="cb-m-boxh" data-cb-m-col="' + esc(b.id) + '" title="' +
          esc('全部联系人一起切换「' + b.name + '」（会同时改全局默认）') + '">' + esc(cbBoxShort(b.id)) + '</button>';
      }).join('') +
      '<span class="cb-m-act">状态</span>' +
    '</div>';
    const rows = list.map(function (c) {
      const st = info.contacts[c.id] || { override: false, map: info.global };
      const nm = cbContactName(c);
      const cells = P.BOXES.map(function (b) {
        const on = !!st.map[b.id];
        return '<button type="button" class="cb-m-cell' + (on ? ' on' : '') + (st.override ? '' : ' inh') +
          '" data-cb-m-cell="' + esc(c.id) + '" data-cb-m-box="' + esc(b.id) +
          '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' +
          esc(nm + ' · ' + b.name + ' · ' + capName + (on ? ' 开' : ' 关')) + '">' + (on ? '开' : '关') + '</button>';
      }).join('');
      return '<div class="cb-m-row" data-cb-m-row="' + esc(c.id) + '">' +
        '<span class="cb-m-name" title="' + esc(nm) + '">' + esc(nm) + '</span>' + cells +
        '<span class="cb-m-act">' +
          '<span class="cb-m-ov' + (st.override ? ' on' : '') + '" data-cb-m-ov="' + esc(c.id) + '">' +
            (st.override ? '单独覆盖' : '跟随全局') + '</span>' +
          '<button type="button" class="cb-mini cb-m-follow" data-cb-m-follow="' + esc(c.id) + '"' +
            (st.override ? '' : ' hidden') + '>跟随全局</button>' +
        '</span>' +
      '</div>';
    }).join('');
    return '<div class="rp-card cb-card cb-m-card" data-cb-m-card="1" data-cb-m-fixed="' + esc(fixedCap || '') + '">' +
      '<div class="rp-top"><span class="rp-name">批量管理 · ' + esc(capName) + '</span>' +
        '<span class="rp-badge" data-cb-m-sum></span></div>' +
      '<div class="rp-fields">' +
        '<p class="rp-hint">' + esc(capHint) + '。这里一次列出全部 ' + list.length +
          ' 位联系人在七个聊天框的实际权限：点格子单独开关某位联系人的某个框，点列头整列（所有联系人）一起开关并同步全局默认；未单独覆盖的联系人跟随全局。</p>' +
        tabs +
        '<div class="cb-m-wrap"><div class="cb-m-grid">' + head + rows + '</div></div>' +
        '<div class="cb-quick">' +
          '<button type="button" class="cb-mini" data-cb-m-all="1">全部开启</button>' +
          '<button type="button" class="cb-mini" data-cb-m-all="0">全部关闭</button>' +
          '<button type="button" class="cb-mini" data-cb-m-reset-all>全部跟随全局</button>' +
        '</div>' +
        '<p class="rp-hint">「全部开启 / 全部关闭」作用于所有联系人与本权限的七个聊天框；「全部跟随全局」会清除所有联系人的单独覆盖。</p>' +
      '</div>' +
    '</div>';
  }
  function boxesPageHtml() {
    const P = chatPermApi();
    if (!P) return '<div class="rp-sec"><div class="rp-card"><p class="rp-hint">聊天框权限模块还没加载，刷新后再试。</p></div></div>';
    const doc = P.load();
    const cid = settingsContactId();
    const ov = P.hasOverride(cid);
    const multi = contactListSafe().length > 1;
    let cname = '联系人';
    try { if (window.Y && Y.contacts && Y.contacts.name) cname = Y.contacts.name(cid, 'sms') || cname; } catch (e) {}
    const qp = cbQcPrefs();
    const vs = cbVcSettings();
    const mc = cbMuCfg(cid);
    const speed = ['quick', 'normal', 'slow'].indexOf(qp.speed) >= 0 ? qp.speed : 'normal';
    const speedName = { quick: '快速', normal: '正常', slow: '慢速' };
    const qcSeg = '<div class="rp-seg cb-seg" data-cb-qc-seg>' + ['quick', 'normal', 'slow'].map(function (k) {
      return '<button type="button" data-cb-qc-speed="' + k + '"' + (speed === k ? ' class="on"' : '') + '>' + speedName[k] + '</button>';
    }).join('') + '</div>';
    return '<div class="rp-sec cb-sec">' +
      '<div class="rp-hero">' +
        '<span class="rp-hero-k">CHATBOX</span>' +
        '<h3 class="rp-hero-t">七个聊天框的权限</h3>' +
        '<p class="rp-hero-p">聊天、短信、动态私信、qchat、vchat、tchat、音乐私信共用一套权限：决定 TA 能在哪个框主动发消息、自动回复、把消息转发到哪个框，以及联系人留下的雪迹作品默认只发桌面「聊天」、允许时再发到其他聊天框（注意：这里是聊天框权限，雪迹发到动态 / 朋友圈 / 说说在「动态」页设置）。「心跳显示」控制 TA 发来的消息旁是否按概率出现心率心跳，可按聊天框单独勾选；不想看可以全部清空，或只留某一个框。回复设置默认开启「跟随当前聊天框」，主动消息会优先落到你正在聊的框；关掉跟随后按这里的主动发消息权限挑框。多联系人时可以给某位联系人单独覆盖。</p>' +
      '</div>' +
      '<div class="rp-jump">' +
        '<button type="button" data-cb-jump="cb-global">全局权限</button>' +
        '<button type="button" data-cb-jump="cb-contact">按联系人</button>' +
        '<button type="button" data-cb-jump="cb-apps">聊天框设置</button>' +
      '</div>' +
      '<div class="rp-group" data-rp-group="cb-global">' +
        '<h4 class="rp-gt"><span>01</span>全局权限 · 所有联系人默认遵守</h4>' +
        cbCapsHtml(P, 'global', doc, cid, false) +
      '</div>' +
      '<div class="rp-group" data-rp-group="cb-contact">' +
        '<h4 class="rp-gt"><span>02</span>按联系人权限' + (multi ? ' · 批量与单个' : ' · ' + esc(cname)) + '</h4>' +
        cbMatrixHtml(P, doc) +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">单独设置 · ' + esc(cname) + '</span>' +
            '<span class="rp-badge" data-cb-over="' + esc(cid) + '">' + (ov ? '单独覆盖' : '跟随全局') + '</span>' +
            '<button type="button" class="rp-switch cb-over-sw' + (ov ? ' on' : '') + '" role="switch" aria-checked="' + (ov ? 'true' : 'false') + '" data-cb-override><i></i></button>' +
          '</div>' +
          '<div class="rp-fields"><p class="rp-hint">关着＝这位联系人完全跟随上面的全局权限；打开＝复制一份全局权限，之后可单独改这位联系人，不影响其他联系人。</p></div>' +
        '</div>' +
        '<div class="cb-contact' + (ov ? '' : ' is-off') + '">' +
          cbCapsHtml(P, 'contact', doc, cid, !ov) +
        '</div>' +
        (ov ? '<button type="button" class="rp-reset" data-cb-reset-contact>恢复跟随全局权限</button>' : '') +
      '</div>' +
      '<div class="rp-group" data-rp-group="cb-apps">' +
        '<h4 class="rp-gt"><span>03</span>各聊天框相关设置</h4>' +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">聊天 / 短信 / 动态私信</span></div>' +
          '<div class="rp-fields">' +
            '<p class="rp-hint">这三个框的回复节奏、回不回、说话方式在「回复」页；主动概率与间隔在「主动」页。上面的权限关掉后，对应框里的自动回复 / 主动消息会直接被拦下。</p>' +
            '<div class="cb-quick"><button type="button" class="id-btn" data-cb-goto="reply">去回复设置</button>' +
            '<button type="button" class="id-btn" data-cb-goto="proactive">去主动设置</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">qchat</span><span class="rp-badge" data-cb-app-sum="qchat"></span></div>' +
          '<div class="rp-fields">' +
            line('自动回复', '好友收到消息后按字卡库回你（还受上方「qchat 自动回复」权限控制）', cbSwitch('data-cb-qc', 'autoReply', !!qp.autoReply, 'qchat 自动回复')) +
            line('回复速度', '对方打字回话的节奏', qcSeg) +
            line('显示已读', '对方看过消息后显示「已读」', cbSwitch('data-cb-qc', 'readReceipt', !!qp.readReceipt, 'qchat 显示已读')) +
            line('回车发送', '按 Enter 直接发送，Shift+Enter 换行', cbSwitch('data-cb-qc', 'enterSend', !!qp.enterSend, 'qchat 回车发送')) +
            line('消息提示音', '收到新消息时播放提示音', cbSwitch('data-cb-qc', 'sound', !!qp.sound, 'qchat 消息提示音')) +
          '</div>' +
        '</div>' +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">vchat</span><span class="rp-badge" data-cb-app-sum="vchat"></span></div>' +
          '<div class="rp-fields">' +
            line('回车发送消息', '关闭后按回车换行，用发送按钮发出', cbSwitch('data-cb-vc', 'enterSend', vs.enterSend, 'vchat 回车发送')) +
            line('仅展示最近三天的朋友圈', '超过三天的动态在朋友圈里隐藏，收藏与作品仍可见', cbSwitch('data-cb-vc', 'days3', vs.days3, 'vchat 仅展示最近三天')) +
            '<p class="rp-hint">vchat 的自动回复同样受上方「vchat 自动回复」权限控制；联系人数据跟随桌面通讯录。</p>' +
          '</div>' +
        '</div>' +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">vchat 朋友圈 / qchat 动态</span><span class="rp-badge">动态页设置</span></div>' +
          '<div class="rp-fields">' +
            '<p class="rp-hint">朋友圈 / 说说发帖、点赞评论回评、截图去向、雪迹图片发到动态平台的权限与概率在「动态」页设置；这里的「雪迹发送」只管雪迹发到聊天框。</p>' +
            '<div class="cb-quick"><button type="button" class="id-btn" data-cb-goto="moments">去动态设置</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="rp-card cb-card">' +
          '<div class="rp-top"><span class="rp-name">音乐私信</span><span class="rp-badge">按联系人</span></div>' +
          '<div class="rp-fields">' +
            line('主动邀你一起听概率', '正在听歌时按这个概率开口（受「音乐私信 主动发消息」权限控制）',
              '<span class="rp-time"><input class="rp-input" type="number" inputmode="numeric" min="0" max="100" value="' + mc.invitePct +
              '" data-cb-mu-num="invitePct"><em>%</em></span>') +
            line('听歌互动同步到聊天', '邀请、摘句、收藏和接管都发到与 TA 的聊天（受「聊天 主动发消息」权限控制）',
              cbSwitch('data-cb-mu-toggle', 'autoChat', !!mc.autoChat, '音乐互动同步到聊天')) +
            '<p class="rp-hint">当前按「' + esc(cname) + '」保存；其他一起听概率在音乐 → 设置 → 一起听里调整。</p>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function cbGlobalSum(P, doc, cap) {
    const m = doc.global[cap] || P.defaultCap(cap);
    const arr = P.BOXES.filter(function (b) { return !!m[b.id]; }).map(function (b) { return b.name; });
    return arr.length ? arr.join(' / ') : '全部关闭';
  }
  function matrixCapOf(target) {
    const card = target && target.closest ? target.closest('[data-cb-m-card]') : null;
    const fixed = card && card.getAttribute ? card.getAttribute('data-cb-m-fixed') : '';
    return fixed || cbBatchCap;
  }
  function syncMatrix(el) {
    const P = chatPermApi();
    if (!P || !el) return;
    const list = contactListSafe();
    if (list.length < 2) return;
    const cards = el.querySelectorAll('[data-cb-m-card]');
    if (!cards.length) return;
    cards.forEach(function (card) {
      const cap = matrixCapOf(card);
      const info = P.view(cap, list.map(function (c) { return c.id; }));
      if (!info) return;
      card.querySelectorAll('[data-cb-m-cap]').forEach(function (btn) {
        btn.classList.toggle('on', btn.dataset.cbMCap === cbBatchCap);
      });
      let onCount = 0, total = 0, ovCount = 0;
      card.querySelectorAll('[data-cb-m-row]').forEach(function (row) {
        const cid = row.dataset.cbMRow;
        const st = info.contacts[cid];
        if (!st) return;
        if (st.override) ovCount++;
        row.querySelectorAll('[data-cb-m-cell]').forEach(function (btn) {
          const box = btn.dataset.cbMBox;
          const on = !!st.map[box];
          total++;
          if (on) onCount++;
          btn.classList.toggle('on', on);
          btn.classList.toggle('inh', !st.override);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          btn.textContent = on ? '开' : '关';
        });
        const badge = row.querySelector('[data-cb-m-ov]');
        if (badge) {
          badge.textContent = st.override ? '单独覆盖' : '跟随全局';
          badge.classList.toggle('on', st.override);
        }
        const follow = row.querySelector('[data-cb-m-follow]');
        if (follow) follow.hidden = !st.override;
      });
      card.querySelectorAll('[data-cb-m-col]').forEach(function (btn) {
        const box = btn.dataset.cbMCol;
        let allOn = true, allOff = true;
        list.forEach(function (c) {
          const st = info.contacts[c.id];
          const on = !!(st && st.map[box]);
          if (on) allOff = false; else allOn = false;
        });
        btn.classList.toggle('on', allOn);
        btn.classList.toggle('mix', !allOn && !allOff);
        btn.setAttribute('aria-pressed', allOn ? 'true' : 'false');
      });
      const sum = card.querySelector('[data-cb-m-sum]');
      if (sum) sum.textContent = onCount + '/' + total + ' 开' + (ovCount ? ' · ' + ovCount + ' 位覆盖' : '');
    });
  }
  function syncBoxes(el) {
    const P = chatPermApi();
    if (!P || !el) return;
    const cid = settingsContactId();
    const doc = P.load();
    const ov = P.hasOverride(cid);
    el.querySelectorAll('[data-cb-scope][data-cb-cap][data-cb-box]').forEach(function (btn) {
      const scope = btn.dataset.cbScope;
      const cap = btn.dataset.cbCap;
      const box = btn.dataset.cbBox;
      let on = false;
      if (scope === 'global') {
        const m = doc.global[cap] || P.defaultCap(cap);
        on = !!m[box];
      } else {
        const m = P.effective(cap, cid);
        on = !!m[box];
      }
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (btn.disabled !== (scope === 'contact' && !ov)) btn.disabled = (scope === 'contact' && !ov);
    });
    el.querySelectorAll('[data-cb-sum]').forEach(function (node) {
      const parts = String(node.dataset.cbSum).split(':');
      const scope = parts[0], cap = parts[1];
      node.textContent = scope === 'global' ? cbGlobalSum(P, doc, cap) : P.summary(cap, cid);
    });
    el.querySelectorAll('[data-cb-override]').forEach(function (btn) {
      btn.classList.toggle('on', ov);
      btn.setAttribute('aria-checked', ov ? 'true' : 'false');
    });
    el.querySelectorAll('[data-cb-over]').forEach(function (node) {
      node.textContent = ov ? '单独覆盖' : '跟随全局';
    });
    const qp = cbQcPrefs();
    el.querySelectorAll('[data-cb-qc]').forEach(function (btn) {
      const on = !!qp[btn.dataset.cbQc];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-cb-qc-speed]').forEach(function (btn) {
      btn.classList.toggle('on', btn.dataset.cbQcSpeed === qp.speed);
    });
    const vs = cbVcSettings();
    el.querySelectorAll('[data-cb-vc]').forEach(function (btn) {
      const on = !!vs[btn.dataset.cbVc];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const mc = cbMuCfg(cid);
    el.querySelectorAll('[data-cb-mu-toggle]').forEach(function (btn) {
      const on = !!mc[btn.dataset.cbMuToggle];
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    el.querySelectorAll('[data-cb-mu-num]').forEach(function (input) {
      if (document.activeElement === input) return;
      const v = mc[input.dataset.cbMuNum];
      if (v != null && String(input.value) !== String(v)) input.value = v;
    });
    const qSum = el.querySelector('[data-cb-app-sum="qchat"]');
    if (qSum) qSum.textContent = (qp.autoReply ? '自动回复 ' + ({ quick: '快速', normal: '正常', slow: '慢速' }[qp.speed] || '正常') : '自动回复关');
    const vSum = el.querySelector('[data-cb-app-sum="vchat"]');
    if (vSum) vSum.textContent = '回车' + (vs.enterSend ? '发送' : '换行') + ' · 朋友圈' + (vs.days3 ? '三天' : '全部');
    syncMatrix(el);
  }
  function bindBoxes(el) {
    if (!chatPermApi()) return;
    function scrollToGroup(g) {
      const node = el.querySelector('[data-rp-group="' + g + '"]');
      if (node) el.scrollTop = el.scrollTop + node.getBoundingClientRect().top - el.getBoundingClientRect().top - 6;
    }
    el.addEventListener('click', function (e) {
      const jump = e.target.closest('[data-cb-jump]');
      if (jump) { scrollToGroup(jump.dataset.cbJump); return; }
      const mCap = e.target.closest('[data-cb-m-cap]');
      if (mCap) {
        cbBatchCap = mCap.dataset.cbMCap;
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        return;
      }
      const mCol = e.target.closest('[data-cb-m-col]');
      if (mCol) {
        const P = chatPermApi();
        if (!P) return;
        const cap = matrixCapOf(mCol);
        const list = contactListSafe();
        const box = mCol.dataset.cbMCol;
        const info = P.view(cap, list.map(function (c) { return c.id; }));
        const allOn = !!info && list.length > 0 && list.every(function (c) {
          return info.contacts[c.id] && info.contacts[c.id].map[box];
        });
        const map = {};
        map[box] = !allOn;
        P.applyAll(cap, map);
        syncBoxes(el);
        return;
      }
      const mCell = e.target.closest('[data-cb-m-cell]');
      if (mCell) {
        const P = chatPermApi();
        if (!P) return;
        const cap = matrixCapOf(mCell);
        const cid = mCell.dataset.cbMCell;
        const box = mCell.dataset.cbMBox;
        P.setMany(cap, box, !P.can(cap, box, cid), [cid]);
        syncBoxes(el);
        return;
      }
      const mFollow = e.target.closest('[data-cb-m-follow]');
      if (mFollow) {
        const P = chatPermApi();
        if (!P) return;
        P.resetContact(mFollow.dataset.cbMFollow);
        syncBoxes(el);
        return;
      }
      const mAll = e.target.closest('[data-cb-m-all]');
      if (mAll) {
        const P = chatPermApi();
        if (!P) return;
        const cap = matrixCapOf(mAll);
        const on = mAll.dataset.cbMAll === '1';
        const map = {};
        P.BOX_IDS.forEach(function (b) { map[b] = on; });
        P.applyAll(cap, map);
        syncBoxes(el);
        return;
      }
      const mResetAll = e.target.closest('[data-cb-m-reset-all]');
      if (mResetAll) {
        const P = chatPermApi();
        if (!P) return;
        P.resetMany(contactListSafe().map(function (c) { return c.id; }));
        syncBoxes(el);
        H.toast('已让所有联系人跟随全局权限');
        return;
      }
      const chip = e.target.closest('[data-cb-scope][data-cb-cap][data-cb-box]');
      if (chip) {
        const P = chatPermApi();
        if (!P) return;
        const cid = settingsContactId();
        const scope = chip.dataset.cbScope, cap = chip.dataset.cbCap, box = chip.dataset.cbBox;
        if (scope === 'global') {
          const cur = P.globalMap(cap)[box];
          P.setGlobal(cap, box, !cur);
        } else {
          if (!P.hasOverride(cid)) return;
          P.setContact(cap, box, !P.can(cap, box, cid), cid);
        }
        syncBoxes(el);
        return;
      }
      const all = e.target.closest('[data-cb-all]');
      if (all) {
        const P = chatPermApi();
        if (!P) return;
        const cid = settingsContactId();
        const cap = all.dataset.cbAll, scope = all.dataset.cbScope, on = all.dataset.cbVal === '1';
        if (scope === 'global') P.setGlobalAll(cap, on);
        else if (P.hasOverride(cid)) P.BOX_IDS.forEach(function (b) { P.setContact(cap, b, on, cid); });
        syncBoxes(el);
        return;
      }
      const ovBtn = e.target.closest('[data-cb-override]');
      if (ovBtn) {
        const P = chatPermApi();
        if (!P) return;
        const cid = settingsContactId();
        P.setContactOverride(cid, !P.hasOverride(cid));
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        return;
      }
      const reset = e.target.closest('[data-cb-reset-contact]');
      if (reset) {
        const P = chatPermApi();
        if (!P) return;
        P.resetContact(settingsContactId());
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        H.toast('已恢复跟随全局权限');
        return;
      }
      const gotoTab = e.target.closest('[data-cb-goto]');
      if (gotoTab) {
        const g = gotoTab.dataset.cbGoto;
        settingsTab = g === 'proactive' ? 'proactive' : g === 'moments' ? 'moments' : 'reply';
        el.scrollTop = 0;
        paintSettings(el);
        return;
      }
      const qc = e.target.closest('[data-cb-qc]');
      if (qc) {
        const k = qc.dataset.cbQc;
        cbSaveQcPref(k, !cbQcPrefs()[k]);
        syncBoxes(el);
        return;
      }
      const qcs = e.target.closest('[data-cb-qc-speed]');
      if (qcs) {
        cbSaveQcPref('speed', qcs.dataset.cbQcSpeed);
        syncBoxes(el);
        return;
      }
      const vc = e.target.closest('[data-cb-vc]');
      if (vc) {
        const k = vc.dataset.cbVc;
        cbSaveVc(k, !cbVcSettings()[k]);
        syncBoxes(el);
        return;
      }
      const muT = e.target.closest('[data-cb-mu-toggle]');
      if (muT) {
        const k = muT.dataset.cbMuToggle;
        const cid = settingsContactId();
        cbSaveMu(cid, k, !cbMuCfg(cid)[k]);
        syncBoxes(el);
        return;
      }
    });
    el.addEventListener('change', function (e) {
      const input = e.target.closest('[data-cb-mu-num]');
      if (!input) return;
      const cid = settingsContactId();
      const k = input.dataset.cbMuNum;
      let v = Number(input.value);
      if (!isFinite(v)) v = cbMuCfg(cid)[k] || 0;
      v = Math.max(0, Math.min(100, Math.round(v)));
      cbSaveMu(cid, k, v);
      input.value = String(v);
      syncBoxes(el);
    });
  }
  let openingSettingsCid = '';
  H.openSettingsTab = function (tab, cid) {
    if (cid) settingsCid = cid;
    const allowed = (tab === 'moments' || tab === 'identity' || tab === 'proactive' || tab === 'boxes' || tab === 'call') ? tab : 'reply';
    settingsTab = allowed;
    if (H.current === 'settings' && identityEl && identityEl.isConnected) {
      paintSettings(identityEl);
      try { identityEl.scrollTop = 0; } catch (e) {}
    } else {
      openingSettingsCid = cid ? String(cid) : '';
      pendingTab = allowed;
      if (H.openApp) H.openApp('settings');
    }
  };

  /* ---------------- 设置 ---------------- */
  function tabsHtml() {
    return '<div class="rp-seg set-tabs" data-set-tabs>' +
      '<button type="button" data-set-tab="identity"' + (settingsTab === 'identity' ? ' class="on"' : '') + '>形象</button>' +
      '<button type="button" data-set-tab="reply"' + (settingsTab === 'reply' ? ' class="on"' : '') + '>回复</button>' +
      '<button type="button" data-set-tab="proactive"' + (settingsTab === 'proactive' ? ' class="on"' : '') + '>主动</button>' +
      '<button type="button" data-set-tab="moments"' + (settingsTab === 'moments' ? ' class="on"' : '') + '>动态</button>' +
      '<button type="button" data-set-tab="boxes"' + (settingsTab === 'boxes' ? ' class="on"' : '') + '>聊天框</button>' +
      '<button type="button" data-set-tab="call"' + (settingsTab === 'call' ? ' class="on"' : '') + '>通话</button>' +
    '</div>';
  }

  function paintSettings(el) {
    if (!el || !el.isConnected || H.current !== 'settings') return;
    const view = el.querySelector('#set-view');
    if (!view) return;
    if (settingsTab === 'identity') {
      view.innerHTML = identityHtml();
      syncIdentity(el);
      relayViewEl = null;
    } else if (settingsTab === 'moments') {
      view.innerHTML = settingsContactBar() + momentsHtml(M());
      syncMoments(el);
      relayViewEl = null;
    } else if (settingsTab === 'proactive') {
      view.innerHTML = settingsContactBar() + proactivePageHtml();
      relayViewEl = null;
      syncRelay(el);
    } else if (settingsTab === 'boxes') {
      view.innerHTML = settingsContactBar() + boxesPageHtml();
      relayViewEl = null;
      syncBoxes(el);
    } else if (settingsTab === 'call') {
      view.innerHTML = callSettingsHtml();
      relayViewEl = null;
      syncCallSettings(el);
    } else {
      view.innerHTML = settingsContactBar() + replyHtml(R());
      relayViewEl = null;
      sync(el);
    }
    el.querySelectorAll('[data-set-tab]').forEach(function (btn) {
      btn.classList.toggle('on', btn.dataset.setTab === settingsTab);
    });
    try { if (H.labelSwitches) H.labelSwitches(view); } catch (e) {}
  }

  function bindTabs(el) {
    el.addEventListener('click', function (e) {
      const cbtn = e.target.closest('[data-set-cid]');
      if (cbtn) {
        commitPendingName();
        settingsCid = cbtn.dataset.setCid || '';
        const top = el.scrollTop;
        paintSettings(el);
        el.scrollTop = top;
        return;
      }
      const btn = e.target.closest('[data-set-tab]');
      if (!btn) return;
      commitPendingName();
      const tab = btn.dataset.setTab;
      settingsTab = (tab === 'moments' || tab === 'identity' || tab === 'proactive' || tab === 'boxes' || tab === 'call') ? tab : 'reply';
      el.scrollTop = 0;
      paintSettings(el);
    });
  }

  function buildSettings(el) {
    settingsTab = pendingTab || H.pendingSettingsTab || 'identity';
    pendingTab = '';
    try { delete H.pendingSettingsTab; } catch (e) {}
    const list = contactListSafe();
    const hasCid = function (id) { return !list.length || list.some(function (c) { return c && c.id === id; }); };
    let wantCid = '';
    if (H.pendingSettingsCid) {
      wantCid = String(H.pendingSettingsCid);
      try { delete H.pendingSettingsCid; } catch (e) {}
    } else if (openingSettingsCid) {
      wantCid = String(openingSettingsCid);
    } else {
      /* 每次重新打开设置都跟随当前联系人，不沿用上次在设置页切过的那一位 */
      wantCid = activeCidNow();
    }
    openingSettingsCid = '';
    settingsCid = (wantCid && hasCid(wantCid)) ? wantCid : '';
    identityContactId = settingsCid;
    el.innerHTML = tabsHtml() + '<div id="set-view"></div>';
    /* 面板元素会复用：事件只绑一次，避免重复打开设置后开关被点两次抵消 */
    if (!el.dataset.settingsBound) {
      el.dataset.settingsBound = '1';
      bindIdentity(el);
      bindReply(el);
      bindRelay(el);
      bindBoxes(el);
      bindMoments(el);
      bindStatus(el);
      bindCallSettings(el);
      bindTabs(el);
    }
    paintSettings(el);
  }

  /* 关面板时把还没失焦提交的联系人名 / 我的昵称等保存下来（移除焦点框不一定会触发 focusout） */
  window.addEventListener('yanio:panel-close', function () {
    if (pendingName) { try { commitPendingName(); } catch (e) {} }
  });
  /* 自动轮换把名字 / 头像写进同一个键；设置面板开着就顺手翻新一下 */
  window.addEventListener('yanio:identity', function () {
    if (identityEl && H.current === 'settings') syncIdentity(identityEl);
  });
  window.addEventListener('storage', function (e) {
    if (e && e.key === STYLE_KEY && identityEl && H.current === 'settings') syncIdentity(identityEl);
  });
  window.addEventListener('yanio:contacts-changed', function (ev) {
    if (!identityEl || H.current !== 'settings') return;
    const reason = (ev && ev.detail && ev.detail.reason) || '';
    const ae = document.activeElement;
    const editing = !!(ae && identityEl.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || ''));
    /* 改名 / 头像 / 账号昵称变化只同步现有 DOM：整页重画会把正在输入的框拆掉、键盘收起、页面跳动 */
    if (editing || reason === 'name' || reason === 'avatar' || reason === 'account-nick' || reason === 'chat' || reason === 'accounts') {
      try { syncIdentity(identityEl); } catch (e) {}
      return;
    }
    try { paintSettings(identityEl); } catch (e) {}
  });
  window.addEventListener('yanio:contact-switched', function () {
    /* 外部切换了当前联系人：设置页跟着换到新联系人，别继续停在旧联系人上 */
    settingsCid = activeCidNow();
    identityContactId = settingsCid;
    if (!identityEl || H.current !== 'settings') return;
    try { paintSettings(identityEl); } catch (e) {}
  });
  /* 旧头像 / 壁纸迁进 IndexedDB、媒体库加载完成后再按 mref 解析结果重画头像库 */
  function onMediaSync() {
    if (identityEl && H.current === 'settings') syncIdentity(identityEl);
    try { if (H.widgets && H.widgets.refresh) H.widgets.refresh(); } catch (e) {}
  }
  window.addEventListener('yanio-media-hot-ready', onMediaSync);
  window.addEventListener('yanio-media-ready', onMediaSync);
  window.addEventListener('yanio-media-updated', onMediaSync);
  window.addEventListener('yanio-media-loaded', onMediaSync);
  /* 字卡库改完字卡后，设置 → 动态里已渲染的可用数量 / 空池提示立即重算，不用重开面板 */
  function refreshMomentsPoolInfo() {
    const root = document.querySelector('.mm-sec');
    if (root) syncMomentsPool(root);
  }
  window.addEventListener('yanio-materials-updated', refreshMomentsPoolInfo);
  window.addEventListener('yanio-material-ready', refreshMomentsPoolInfo);
  /* 独立查岗：扫描收网 / 追问 / 手动发起后刷新设置里的记录与摘要 */
  window.addEventListener('yanio:check-updated', function () {
    if (!relayViewEl || !relayViewEl.isConnected) return;
    try {
      const o = relayLoad();
      const wrap = relayViewEl.querySelector('[data-check-recs-wrap]');
      if (wrap) paintCheckRecs(wrap);
      const sum = relayViewEl.querySelector('[data-check-sum]');
      if (sum) sum.textContent = checkSum(o.check);
    } catch (e) {}
  });

  /* 自动换形象：每 30 秒看一次有没有到点；回到页面时也补一次 */
  setInterval(tickSwap, 30000);
  setTimeout(tickSwap, 1500);
  /* 开机把库里遗留的大头像压一遍：老版本用 320px PNG 存头像，
     攒满十几张就能把 localStorage 顶到写不进去。 */
  setTimeout(function () { try { slimAvatars(false); } catch (e) {} }, 3000);
  window.addEventListener('focus', tickSwap);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) tickSwap();
  });

  H.register('settings', { title: '回复设置', build: buildSettings });
})();
