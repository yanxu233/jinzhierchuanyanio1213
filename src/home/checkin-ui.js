/* yanio · 桌面：被查岗应用（桌面第三页）
   - 记录 / 设置 / 偷拿手机 / 换状态 / 转发 / 收藏 分页签
   - 查岗功能：自动间隔 + 概率、TA 主动查岗、手动「让 TA 查一次岗」；雪迹作品多框外发也会进入查岗
   - 没有查岗模式二选一，记录统一按时间倒序展示（文字 + 雪迹触发）
   - 开关（直接开关）与概率（触发频率）分区块展示
   数据仍存 yanio.relay.v1 / yanio.snow.v1 / yanio.reply.v1 / yanio.status.cfg.v1，不新增存储键。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const Y = window.Y;
  const U = (Y && Y.util) || {};
  const RK = (Y && Y.recordkit) || {};
  const PAGE = 'p3-checkin';
  const SNOW_KEY = 'yanio.snow.v1';
  const SNOW_DEFAULT = {
    sendPct: 30, twoPct: 20, threePct: 5,
    momentOn: true, momentPct: 20,
    vchatOn: false, vchatPct: 20,
    qchatOn: false, qchatPct: 20,
    remindPct: 60, syncReply: false, migratedSyncReplyV2: true, nudgeCool: 15, nudgeCoolUnit: 'min', stealMomentPct: 45
  };
  const CHECK_DEFAULT = {
    mode: 'text', on: true, auto: true, every: 30, everyUnit: 'min', pct: 30,
    twoPct: 20, threePct: 5, nudgeCool: 15, nudgeCoolUnit: 'min', syncReply: false,
    contactWeights: {}, multiPending: true, chatPct: 100, smsPct: 100, dmPct: 100, qchatPct: 100, vchatPct: 100, tchatPct: 100, musicPct: 100,
    cardPct: 10,
    linkStealPct: 100, linkStatusPct: 100,
    probeOn: true, probePct: 20, probeCool: 20, probeCoolUnit: 'min', lastProbeAt: 0, lastProbeSeen: 0
  };
  function checkDefaults() {
    try {
      if (H.relay && H.relay.DEFAULTS && H.relay.DEFAULTS.check) return clone(H.relay.DEFAULTS.check);
    } catch (e) {}
    return clone(CHECK_DEFAULT);
  }
  const CH_LABEL = { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
  const STEAL_NAME = { chat: '聊天偷发', sms: '短信偷发', dm: '私信偷发', like: '偷赞', comment: '偷评', repost: '偷转', post: '偷发动态' };
  const STATUS_NAME = { 'direct': '直接更换', 'request': '提出申请', 'request-direct': '申请已同意', 'request-declined': '申请被拒' };
  const TABS = [
    { id: 'rec', name: '记录' },
    { id: 'check', name: '设置' },
    { id: 'steal', name: '偷拿手机' },
    { id: 'status', name: '换状态' },
    { id: 'fwd', name: '转发' },
    { id: 'fav', name: '收藏' }
  ];

  const state = {
    tab: 'rec',
    cid: '',
    recCid: '',
    rec: RK.createState ? RK.createState() : { query: '', from: '', to: '', open: {} }
  };
  let rootEl = null;

  /* ---------------- 基础工具 ---------------- */
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function get(o, path) {
    return String(path || '').split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o);
  }
  function set(o, path, v) {
    const keys = String(path || '').split('.');
    let cur = o;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = v;
  }
  function timeUnitOf(u) { return U.timeUnitOf ? U.timeUnitOf(u) : ((u === 's' || u === 'h') ? u : 'min'); }
  function timeNorm(v, u, def, defUnit, zero) {
    if (U.timeNorm) return U.timeNorm(v, u, def, defUnit, zero);
    const n = Number(v);
    return isFinite(n) ? Math.max(zero ? 0 : 1, Math.min(172800, Math.round(n * 1e6) / 1e6)) : def;
  }
  function timeConvert(v, from, to) {
    if (U.timeConvert) return U.timeConvert(v, from, to);
    const f = { s: 1, min: 60, h: 3600 };
    return Math.round((Number(v) || 0) * (f[from] || 60) / (f[to] || 60) * 1e6) / 1e6;
  }
  function timeText(v, u, def, defUnit, zero) {
    try {
      if (U.timeText) return U.timeText(v, u, def, defUnit, zero);
    } catch (e) {}
    return timeNorm(v, u, def, defUnit, zero) + ' ' + ({ s: '秒', min: '分钟', h: '小时' }[timeUnitOf(u)] || '分钟');
  }
  function contactList() {
    try { return (Y && Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function activeCid() {
    try { if (Y && Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function curCid() {
    const list = contactList();
    if (state.cid && list.some(function (c) { return c && c.id === state.cid; })) return state.cid;
    return activeCid();
  }
  function contactName(cid) {
    try { if (Y && Y.contacts && Y.contacts.contactName) return Y.contacts.contactName(cid) || '联系人'; } catch (e) {}
    try { if (Y && Y.contacts && Y.contacts.name) return Y.contacts.name(cid, 'sms') || '联系人'; } catch (e) {}
    return '联系人';
  }
  /* 查岗记录共用一份：优先按 contactId 取当前联系人名，改名后旧记录不会还挂旧名 */
  function recordContactName(r) {
    if (!r) return '';
    const cid = r.contactId ? String(r.contactId).replace(/^(?:sms|dm)-/, '') : '';
    if (cid) {
      try {
        const C = window.Y && Y.contacts;
        if (C && C.get && C.get(cid)) {
          const n = C.contactName ? C.contactName(cid) : (C.name ? C.name(cid, 'sms') : '');
          if (n) return String(n);
        }
      } catch (e) {}
    }
    return String(r.contactName || '');
  }
  /* 一次绘制会多次读同一份查岗配置：按 raw 缓存，保存后清掉；切开关 / 页码不再重复归一化 */
  let relayUiCache = null;
  function relayLoad(cid) {
    try {
      if (!H.relay || !H.relay.load) return {};
      const id = cid || curCid();
      const raw = localStorage.getItem('yanio.relay.v1') || '';
      if (!relayUiCache || relayUiCache.raw !== raw) relayUiCache = { raw: raw, byCid: Object.create(null) };
      if (!Object.prototype.hasOwnProperty.call(relayUiCache.byCid, id)) {
        relayUiCache.byCid[id] = H.relay.load(id);
      }
      return relayUiCache.byCid[id];
    } catch (e) { return {}; }
  }
  function relaySave(o, cid) {
    try {
      const out = H.relay.save(o, cid || curCid());
      relayUiCache = null;
      return out;
    } catch (e) { relayUiCache = null; return o; }
  }
  function replyLoad(cid) { try { return Y.reply.load(cid || curCid()); } catch (e) { return {}; } }
  function replySave(o, cid) { try { return Y.reply.save(o, cid || curCid()); } catch (e) { return o; } }
  function statusLoad(cid) { try { return Y.statusConfig.load(cid || curCid()); } catch (e) { return {}; } }
  function statusSave(o, cid) { try { return Y.statusConfig.save(o, cid || curCid()); } catch (e) { return o; } }

  function normSnowExt(raw) {
    const x = raw && typeof raw === 'object' ? raw : {};
    function pct(v, def) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : def; }
    const u = timeUnitOf(x.nudgeCoolUnit);
    const legacyReply = x.migratedSyncReplyV2 !== true;
    return {
      sendPct: pct(x.sendPct, SNOW_DEFAULT.sendPct),
      twoPct: pct(x.twoPct, SNOW_DEFAULT.twoPct),
      threePct: pct(x.threePct, SNOW_DEFAULT.threePct),
      momentOn: x.momentOn !== false,
      momentPct: pct(x.momentPct, SNOW_DEFAULT.momentPct),
      vchatOn: x.vchatOn === true,
      vchatPct: pct(x.vchatPct, SNOW_DEFAULT.vchatPct),
      qchatOn: x.qchatOn === true,
      qchatPct: pct(x.qchatPct, SNOW_DEFAULT.qchatPct),
      remindPct: pct(x.remindPct, SNOW_DEFAULT.remindPct),
      /* 旧默认会复制我的回复到其他查岗框；迁移后默认关闭，用户可手动打开 */
      syncReply: legacyReply ? false : x.syncReply !== false,
      migratedSyncReplyV2: true,
      nudgeCool: timeNorm(x.nudgeCool, u, SNOW_DEFAULT.nudgeCool, SNOW_DEFAULT.nudgeCoolUnit),
      nudgeCoolUnit: u,
      stealMomentPct: pct(x.stealMomentPct, SNOW_DEFAULT.stealMomentPct)
    };
  }
  function snowExt(cid) {
    const id = cid || curCid();
    const raw = readJSON(SNOW_KEY);
    let doc = raw;
    if (raw && id !== 'ta') {
      const map = raw.byContact && typeof raw.byContact === 'object' ? raw.byContact : null;
      doc = map && map[id] ? map[id] : null;
    }
    return normSnowExt(doc && doc.settings && doc.settings.ext);
  }
  function saveSnowExt(next, cid) {
    const id = cid || curCid();
    const out = normSnowExt(next);
    const raw0 = readJSON(SNOW_KEY);
    const raw = (raw0 && typeof raw0 === 'object') ? raw0 : { v: 1, settings: {} };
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

  function commonVal(cid, key) {
    const sx = snowExt(cid);
    if (sx[key] != null) return sx[key];
    const c = (relayLoad(cid) || {}).check || {};
    const v = c[key];
    return v == null ? (checkDefaults()[key] != null ? checkDefaults()[key] : SNOW_DEFAULT[key]) : v;
  }
  function commonUnit(cid, key) {
    return timeUnitOf(snowExt(cid)[key]);
  }
  function setCommon(cid, key, val) {
    const o = relayLoad(cid);
    o.check = o.check || checkDefaults();
    const ck = o.check;
    const sx = snowExt(cid);
    if (key === 'twoPct' || key === 'threePct') {
      let n = Number(val);
      if (!isFinite(n)) n = checkDefaults()[key];
      n = Math.round(clamp(n, 0, 100));
      ck[key] = n; sx[key] = n;
      relaySave(o, cid); saveSnowExt(sx, cid);
      return n;
    }
    if (key === 'nudgeCool') {
      const unit = commonUnit(cid, 'nudgeCoolUnit');
      const n = timeNorm(val, unit, 15, 'min');
      ck.nudgeCool = n; ck.nudgeCoolUnit = unit;
      sx.nudgeCool = n; sx.nudgeCoolUnit = unit;
      relaySave(o, cid); saveSnowExt(sx, cid);
      return n;
    }
    if (key === 'nudgeCoolUnit') {
      const oldUnit = commonUnit(cid, 'nudgeCoolUnit');
      const next = timeUnitOf(val);
      if (next === oldUnit) return next;
      const oldVal = commonVal(cid, 'nudgeCool');
      const conv = timeConvert(oldVal, oldUnit, next);
      ck.nudgeCool = conv; ck.nudgeCoolUnit = next;
      sx.nudgeCool = conv; sx.nudgeCoolUnit = next;
      relaySave(o, cid); saveSnowExt(sx, cid);
      return next;
    }
    if (key === 'syncReply') {
      const b = !!val;
      ck.syncReply = b; sx.syncReply = b;
      relaySave(o, cid); saveSnowExt(sx, cid);
      return b;
    }
    return null;
  }

  /* ---------------- HTML 基础件 ---------------- */
  function swBtn(attr, key, on, small) {
    return '<button type="button" class="rp-switch' + (on ? ' on' : '') + (small ? ' small' : '') +
      '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" ' + attr + '="' + esc(key) + '"><i></i></button>';
  }
  function onBadge(on) {
    return '<span class="ck-onoff ' + (on ? 'on' : 'off') + '">' + (on ? '已开启' : '已关闭') + '</span>';
  }
  function swRow(title, desc, attr, key, on) {
    return '<div class="ck-swrow' + (on ? '' : ' is-off') + '">' +
      '<div class="ck-swrow-t"><b>' + title + '</b>' + onBadge(on) + '<em>' + desc + '</em></div>' +
      swBtn(attr, key, on) +
    '</div>';
  }
  function pctCtrl(attr, key, val) {
    return '<span class="ck-pct">' + numInput(attr, key, val, 0, 100) + '<em>%</em></span>';
  }
  function numInput(attr, key, val, min, max, any) {
    return '<input class="rp-input ck-num" type="number" inputmode="' + (any ? 'decimal' : 'numeric') + '"' +
      (any ? ' step="any"' : '') + ' min="' + min + '" max="' + max + '" value="' + esc(val) + '" ' +
      attr + '="' + esc(key) + '">';
  }
  function timeCtrl(attrNum, key, val, attrUnit, keyUnit, unit) {
    return '<span class="rp-time ck-time">' +
      numInput(attrNum, key, val, 0, 172800, true) +
      (U.unitSegHTML ? U.unitSegHTML(attrUnit, keyUnit, timeUnitOf(unit)) : '') +
    '</span>';
  }
  function probRow(label, hint, ctrl) {
    return '<div class="ck-field"><span class="ck-field-k">' + label +
      (hint ? '<small>' + hint + '</small>' : '') + '</span><span class="ck-field-v">' + ctrl + '</span></div>';
  }
  function section(no, title, desc, inner) {
    return '<section class="ck-sec">' +
      '<div class="ck-sec-head"><span class="ck-sec-no">' + no + '</span><div><h4>' + title + '</h4>' +
      (desc ? '<p>' + desc + '</p>' : '') + '</div></div>' + inner + '</section>';
  }
  function cardHead(title, sub, right) {
    return '<div class="ck-card-head"><div><b>' + title + '</b>' + (sub ? '<em>' + sub + '</em>' : '') + '</div>' + (right || '') + '</div>';
  }
  function contactBarHtml() {
    const list = contactList();
    if (list.length < 2) return '';
    const cur = curCid();
    return '<div class="ck-contacts" role="group" aria-label="选择正在设置的联系人">' +
      '<span class="ck-contacts-k">正在设置</span>' +
      list.map(function (c) {
        const nm = contactName(c.id);
        return '<button type="button" class="ck-contact-chip' + (c.id === cur ? ' on' : '') +
          '" data-ck-cid="' + esc(c.id) + '" aria-pressed="' + (c.id === cur ? 'true' : 'false') + '">' + esc(nm) + '</button>';
      }).join('') +
    '</div>';
  }
  function tabsHtml() {
    return '<div class="ck-tabs" role="tablist" aria-label="查岗功能">' +
      TABS.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (state.tab === t.id ? 'true' : 'false') +
          '" class="' + (state.tab === t.id ? 'on' : '') + '" data-ck-tab="' + t.id + '">' + t.name + '</button>';
      }).join('') +
    '</div>';
  }
  function legendHtml() {
    return '<div class="ck-legend">' +
      '<span><i class="ck-lg-sw"></i>开关：直接打开 / 关闭功能</span>' +
      '<span><i class="ck-lg-pct">%</i>概率：只调触发频率，0% 就不会触发</span>' +
    '</div>';
  }
  function weightListHtml(kind, weights) {
    const list = contactList();
    if (list.length < 2) return '';
    const map = (weights && typeof weights === 'object') ? weights : {};
    return list.map(function (c) {
      const has = Object.prototype.hasOwnProperty.call(map, c.id);
      const v = has && isFinite(Number(map[c.id])) ? Math.round(Number(map[c.id])) : 100;
      return '<label class="ck-weight-row"><span>' + esc(contactName(c.id)) + '<small>权重 0–100；0 不会被抽到，空着按 100</small></span>' +
        '<input class="rp-input ck-num" type="number" inputmode="numeric" min="0" max="100" value="' + v +
        '" data-ck-weight="' + kind + '" data-ck-wcid="' + esc(c.id) + '"></label>';
    }).join('');
  }

  /* ---------------- 预设文案 ---------------- */
  function presetsHtml() {
    if (!window.YanioCheck || typeof window.YanioCheck.builtinPools !== 'function') return '';
    const P = window.YanioCheck.builtinPools();
    function lis(arr) { return (arr || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join(''); }
    return '<details class="ck-presets"><summary>查看字卡库里的查岗专属预设文案（小概率命中）</summary>' +
      '<div class="ck-preset-col"><b>开场查岗</b><ul>' + lis(P.open) + '</ul></div>' +
      '<div class="ck-preset-col"><b>未回追问</b><ul>' + lis(P.nudge) + '</ul></div>' +
      '<div class="ck-preset-col"><b>收网反馈</b><ul>' + lis(P.close) + '</ul></div>' +
    '</details>';
  }

  /* ---------------- 查岗记录（文字 + 雪迹触发统一按时间倒序） ---------------- */
  function recListAll() {
    let out = [];
    try {
      if (window.YanioCheck && typeof window.YanioCheck.records === 'function') {
        (window.YanioCheck.records() || []).forEach(function (r) {
          if (!r) return;
          const x = Object.assign({}, r);
          x._kind = 'text';
          out.push(x);
        });
      }
    } catch (e) {}
    try {
      if (window.YanioSnow && typeof window.YanioSnow.checkRecords === 'function') {
        (window.YanioSnow.checkRecords() || []).forEach(function (r) {
          if (!r) return;
          const x = Object.assign({}, r);
          x._kind = 'snow';
          out.push(x);
        });
      }
    } catch (e) {}
    out.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    return out;
  }
  function recList() {
    const list = recListAll();
    if (state.recCid) {
      const contacts = contactList();
      if (contacts.length && !contacts.some(function (c) { return c && String(c.id) === String(state.recCid); })) state.recCid = '';
    }
    if (!state.recCid) return list;
    const want = String(state.recCid);
    return list.filter(function (r) {
      const cid = String((r && r.contactId) || 'ta');
      return cid === want;
    });
  }
  function chsText(r, withRole) {
    const chs = Array.isArray(r.channels) ? r.channels : [];
    return chs.map(function (ch) {
      const lab = CH_LABEL[ch] || ch;
      if (!withRole) return lab;
      return (ch === r.primary ? '主框 ' : '查岗 ') + lab;
    }).join(' / ');
  }
  function recStateText(r) {
    if (r.state === 'replied') {
      return '已在' + (CH_LABEL[r.repliedIn] || '消息') + '回复' + (r.feedbackAt ? ' · 已收网' : '');
    }
    if (r.state === 'closed') return '没有回复 · 已结束';
    return r.nudged ? '已追问 · 等回复' : '等回复';
  }
  const SRC_NAME = { manual: '手动触发', auto: '自动查岗', proactive: 'TA 主动', snow: '雪迹触发' };
  function srcText(r) { return (r && SRC_NAME[r.source]) || ''; }
  function relAgo(ts) {
    const d = Date.now() - (Number(ts) || 0);
    if (d < 60e3) return '刚刚';
    if (d < 3600e3) return Math.max(1, Math.round(d / 60e3)) + ' 分钟前';
    if (d < 86400e3) return Math.round(d / 3600e3) + ' 小时前';
    return H.dayLabel ? H.dayLabel(Number(ts) || 0) : H.hm(Number(ts) || Date.now());
  }
  function probeText(r) {
    const p = r && r.probe;
    if (!p || typeof p !== 'object') return '';
    const parts = [];
    if (p.chat) parts.push('聊天 ' + p.chat + ' 条');
    if (p.sms) parts.push('短信 ' + p.sms + ' 条');
    if (p.dm) parts.push('私信 ' + p.dm + ' 条');
    if (p.moments) parts.push('动态 ' + p.moments + ' 条');
    if (!parts.length && !p.lastAt) return '';
    let out = 'TA 看过：' + (parts.join(' · ') || '你的记录');
    if (p.lastAt) out += ' · 最近活跃 ' + relAgo(p.lastAt);
    if (p.lastText) out += ' · 「' + p.lastText + '」';
    return out;
  }
  function recFields(r) {
    const extra = [];
    if (r.steal) extra.push('偷拿：' + (STEAL_NAME[r.steal] || r.steal));
    if (r.statusAction) extra.push('换状态：' + (STATUS_NAME[r.statusAction] || r.statusAction));
    return [
      recordContactName(r), chsText(r, true), r.text || '', recStateText(r),
      srcText(r), probeText(r), r.replyText || '', r.nudgeText || '', r.feedbackText || '',
      extra.join(' '), H.hm(Number(r.at) || Date.now()),
      RK.dayLabel ? RK.dayLabel(Number(r.at) || 0) : '', r.state === 'pending' ? '等回复 进行中' : '已回应 已结束'
    ];
  }
  function recCardHtml(r, parsed) {
    const hi = function (v) { return parsed && RK.highlight ? RK.highlight(v || '', parsed) : esc(v || ''); };
    const extra = [];
    if (r.steal) extra.push('偷拿：' + (STEAL_NAME[r.steal] || r.steal));
    if (r.statusAction) extra.push('换状态：' + (STATUS_NAME[r.statusAction] || r.statusAction));
    const stateCls = r.state === 'pending' ? 'wait' : (r.state === 'replied' ? 'ok' : 'end');
    const recName = recordContactName(r);
    const srcLab = srcText(r);
    const prb = probeText(r);
    const kind = r._kind === 'snow' ? 'snow' : 'text';
    const kindLabel = kind === 'snow' ? '雪迹' : '文字';
    return '<div class="ck-rec' + (r.state === 'pending' ? ' is-pending' : '') + '">' +
      '<div class="ck-rec-top">' +
        '<span class="ck-rec-kind ' + kind + '">' + kindLabel + '</span>' +
        (srcLab ? '<span class="ck-rec-src">' + hi(srcLab) + '</span>' : '') +
        '<b>' + hi((recName ? recName + ' · ' : '') + chsText(r, true)) + '</b>' +
        '<em>' + esc(H.hm(Number(r.at) || Date.now())) + '</em>' +
      '</div>' +
      '<p class="ck-rec-text">「' + hi(r.text || '') + '」</p>' +
      (prb ? '<p class="ck-rec-probe">' + hi(prb) + '</p>' : '') +
      (r.replyText ? '<p class="ck-rec-line"><span>我的回复</span>「' + hi(r.replyText) + '」</p>' : '') +
      (r.nudgeText ? '<p class="ck-rec-line"><span>追问</span>「' + hi(r.nudgeText) + '」</p>' : '') +
      (r.feedbackText ? '<p class="ck-rec-line"><span>收网反馈</span>「' + hi(r.feedbackText) + '」</p>' : '') +
      '<div class="ck-rec-meta"><span class="ck-pill ' + stateCls + '">' + hi(recStateText(r)) + '</span>' +
        (extra.length ? '<span class="ck-rec-extra">' + hi(extra.join(' · ')) + '</span>' : '') +
      '</div>' +
    '</div>';
  }
  function recListInner() {
    const list = recList();
    const st = state.rec;
    const parsed = RK.parseQuery ? RK.parseQuery(st.query) : null;
    const filtered = RK.filter ? RK.filter(list, {
      state: st, ts: function (r) { return r.at; }, fields: recFields
    }).list : list;
    if (!filtered.length) {
      return '<p class="ck-empty">' + ((RK.stateHasFilter && RK.stateHasFilter(st))
        ? '没有匹配的查岗记录。'
        : '还没有查岗记录。点上面的按钮让 TA 查一次岗，或等自动查岗 / TA 主动 / 雪迹作品多框外发。') + '</p>';
    }
    if (!RK.groups || !RK.groupsHtml) return filtered.map(function (r) { return recCardHtml(r, parsed); }).join('');
    const groups = RK.groups(filtered, { ts: function (r) { return r.at; }, state: st });
    return RK.groupsHtml(groups, {
      state: st,
      dayItemsClass: 'ck-recs-list',
      renderItem: function (r) { return recCardHtml(r, parsed); }
    });
  }
  function recWrapHtml() {
    const list = recList();
    const st = state.rec;
    if (!list.length) return recListInner();
    const filtered = RK.filter ? RK.filter(list, {
      state: st, ts: function (r) { return r.at; }, fields: recFields
    }).list : list;
    const bar = RK.barHtml ? RK.barHtml({
      id: 'ck-q',
      state: st,
      total: list.length,
      shown: filtered.length,
      placeholder: '搜联系人、来源、文案、我的回复、框或日期… 多词/“短语”/-排除'
    }) : '';
    return bar + '<div data-ck-rec-list>' + recListInner() + '</div>';
  }
  function refreshRecs() {
    if (!rootEl) return;
    const wrap = rootEl.querySelector('[data-ck-recs-wrap]');
    if (!wrap) return;
    const list = recList();
    const st = state.rec;
    const box = wrap.querySelector('[data-ck-rec-list]');
    if (box) box.innerHTML = recListInner();
    const filtered = RK.filter ? RK.filter(list, {
      state: st, ts: function (r) { return r.at; }, fields: recFields
    }).list : list;
    const cnt = wrap.querySelector('[data-rk-count]');
    if (cnt && RK.countText) cnt.textContent = RK.countText(filtered.length, list.length, RK.stateHasFilter && RK.stateHasFilter(st));
  }
  function bindRecs() {
    if (!rootEl) return;
    const wrap = rootEl.querySelector('[data-ck-recs-wrap]');
    if (!wrap || !wrap.querySelector('[data-rk-bar]')) return;
    if (RK.bind) RK.bind(wrap, { state: state.rec, onChange: function () { refreshRecs(); } });
  }
  function recContactFilterHtml() {
    const list = contactList();
    if (list.length < 2) return '';
    const cur = state.recCid || '';
    return '<div class="ck-rec-cids" role="group" aria-label="按联系人筛选查岗记录">' +
      '<span class="ck-rec-cids-k">记录联系人</span>' +
      '<button type="button" class="' + (!cur ? 'on' : '') + '" data-ck-rec-cid="" aria-pressed="' + (!cur ? 'true' : 'false') + '">全部</button>' +
      list.map(function (c) {
        const on = cur === String(c.id);
        return '<button type="button" class="' + (on ? 'on' : '') + '" data-ck-rec-cid="' + esc(c.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(contactName(c.id)) + '</button>';
      }).join('') +
    '</div>';
  }
  function recordsCardHtml() {
    return '<div class="ck-card ck-recs">' +
      recContactFilterHtml() +
      '<p class="ck-hint">文字查岗与雪迹作品触发的查岗统一记在这里，按时间倒序排列；打开后可见来源、TA 看过的动静、主框 / 查岗框、我的回复、追问与联动结果。</p>' +
      '<div data-ck-recs-wrap>' + recWrapHtml() + '</div>' +
    '</div>';
  }
  /* 查岗记录首屏（被查岗应用默认页）：当前状态 + 最新记录 + 完整历史 */
  function recLogHtml() {
    const cid = curCid();
    const o = relayLoad(cid);
    const ck = (o && o.check) || checkDefaults();
    const on = ck.on !== false;
    const all = recListAll();
    const pending = all.filter(function (r) { return r && r.state === 'pending'; }).length;
    const replied = all.filter(function (r) { return r && r.state === 'replied'; }).length;
    const closed = all.filter(function (r) { return r && r.state === 'closed'; }).length;
    const latest = all[0];
    const whoName = contactName(cid);
    const latestLine = latest
      ? ('最近一条：' + (recordContactName(latest) || whoName) + ' · ' + (SRC_NAME[latest.source] || '查岗') + ' · ' + esc(H.hm(Number(latest.at) || Date.now())) + '「' + esc(String(latest.text || '').slice(0, 28)) + '」')
      : '还没有查岗记录；TA 来查岗或雪迹作品多框外发时会自动记在这里。';
    return '<div class="ck-master ck-log-hero' + (on ? '' : ' is-off') + '">' +
      '<div class="ck-master-top">' +
        '<div class="ck-master-main">' +
          '<span class="ck-kicker">被查岗</span>' +
          '<h3 class="ck-title">查岗记录</h3>' +
          '<p class="ck-sub">' + (on
            ? ('对「' + esc(whoName) + '」查岗已开启：自动按间隔与概率、TA 主动、手动按钮与雪迹作品多框外发都会进入查岗。')
            : '查岗总开关已关闭：自动查岗、TA 主动、雪迹查岗与联动都会暂停；已有历史记录仍可查看。') + '</p>' +
        '</div>' +
        '<div class="ck-master-ctrl"><span class="ck-master-k">总开关</span>' + onBadge(on) + '</div>' +
      '</div>' +
      '<div class="ck-log-stats">' +
        '<span><b>' + all.length + '</b><em>全部记录</em></span>' +
        '<span class="' + (pending ? 'is-pending' : '') + '"><b>' + pending + '</b><em>等你回复</em></span>' +
        '<span><b>' + replied + '</b><em>已回复</em></span>' +
        '<span><b>' + closed + '</b><em>已结束</em></span>' +
      '</div>' +
      '<p class="ck-log-latest">' + latestLine + '</p>' +
      '<div class="ck-master-act">' +
        '<button type="button" class="ck-primary" data-ck-act="check-now"' + (on ? '' : ' disabled') + '>' +
          '让 TA 查一次岗（' + esc(whoName) + '）</button>' +
        '<span class="ck-act-hint">手动发起立即生效；记录下方按时间倒序排列。' +
          '<button type="button" class="ck-inline-btn" data-ck-tab="check">去查岗设置</button></span>' +
      '</div>' +
    '</div>' +
    recordsCardHtml();
  }

  /* ---------------- 查岗页 ---------------- */
  function checkHtml() {
    const cid = curCid();
    const o = relayLoad(cid);
    const ck = (o && o.check) || checkDefaults();
    const r = replyLoad(cid);
    const sc = statusLoad(cid);
    const sx = snowExt(cid);
    const on = ck.on !== false;
    const auto = ck.auto !== false;
    const probeOn = ck.probeOn !== false;
    const probePct = ck.probePct == null ? 20 : ck.probePct;
    const probeCool = ck.probeCool == null ? 20 : ck.probeCool;
    const probeCoolUnit = ck.probeCoolUnit || 'min';
    const multi = contactList().length > 1;
    const twoPct = commonVal(cid, 'twoPct');
    const threePct = commonVal(cid, 'threePct');
    const nudgeCool = commonVal(cid, 'nudgeCool');
    const nudgeUnit = commonUnit(cid, 'nudgeCoolUnit');
    const syncReply = !!commonVal(cid, 'syncReply');
    const cardPct = ck.cardPct == null ? 10 : Number(ck.cardPct) || 0;
    const linkStealPct = ck.linkStealPct == null ? 100 : Number(ck.linkStealPct) || 0;
    const linkStatusPct = ck.linkStatusPct == null ? 100 : Number(ck.linkStatusPct) || 0;
    const linkStealOn = linkStealPct > 0;
    const linkStatusOn = linkStatusPct > 0;
    const stealDep = !!(r && r.steal && r.steal.on);
    const statusDep = !!(sc && sc.enabled);

    let no = 0;
    function nextNo() { no += 1; return String(no).padStart(2, '0'); }

    const master = '<div class="ck-master' + (on ? '' : ' is-off') + '">' +
      '<div class="ck-master-top">' +
        '<div class="ck-master-main">' +
          '<span class="ck-kicker">CHECK · 被查岗</span>' +
          '<h3 class="ck-title">被查岗</h3>' +
          '<p class="ck-sub">' + (on
            ? '查岗已开启：会自动按间隔与概率发起、TA 发现你的动静也会主动来查，也可以手动点下面按钮；雪迹作品一次发到 2~3 个聊天框时同样进入查岗。'
            : '查岗总开关已关闭：自动查岗、TA 主动、雪迹查岗和查岗联动都不会触发；已有待回复查岗也会暂停追问 / 收网。') + '</p>' +
        '</div>' +
        '<div class="ck-master-ctrl"><span class="ck-master-k">总开关</span>' + onBadge(on) +
          swBtn('data-ck-relay-sw', 'check.on', on) + '</div>' +
      '</div>' +
      '<div class="ck-master-act">' +
        '<button type="button" class="ck-primary" data-ck-act="check-now"' + (on ? '' : ' disabled') + '>让 TA 查一次岗</button>' +
        '<span class="ck-act-hint">' + (on
          ? '手动发起立即生效，不等自动间隔 / 概率；开场按「查岗专属文案概率」抽，没命中就从聊天字卡库完全随机抽一句，发到几个框按下面的概率与权重决定。'
          : '先打开右上角「查岗总开关」才能手动发起。') + '</span>' +
      '</div>' +
    '</div>';

    const triggerSec = section(nextNo(), '什么时候查岗', '先决定要不要自动查，再调间隔与概率；关掉自动后仍然可以手动发起。',
      '<div class="ck-card">' +
        swRow('自动查岗', '开着：每隔一段时间按概率自己发起自动查岗；关着：只能点上面的按钮手动查一次。', 'data-ck-relay-sw', 'check.auto', auto) +
        (multi ? swRow('允许多个联系人同时等回复', '开着：每位联系人都能各自有一条待回复查岗；关着：同一时间只允许一条待回复查岗。', 'data-ck-relay-sw', 'check.multiPending', ck.multiPending !== false) : '') +
        '<div class="ck-prob' + (auto ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>自动触发</b><em>' + (auto ? '只有「自动查岗」打开时才生效' : '「自动查岗」已关闭，下面数值暂不生效') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('每隔多久试一次', '到点后才掷一次概率', timeCtrl('data-ck-relay-num', 'check.every', ck.every, 'data-ck-relay-unit', 'check.everyUnit', ck.everyUnit)) +
            probRow('到点触发概率', '0–100%，越高越容易自动查岗；没掷中会再等一轮', pctCtrl('data-ck-relay-num', 'check.pct', ck.pct)) +
          '</div>' +
        '</div>' +
        '<div class="ck-subhead">TA 主动查岗</div>' +
        swRow('TA 主动查岗', '开着：TA 发现你最近发过消息 / 动态，会自己过来查岗；关着：只按自动间隔与手动按钮触发。每次都会留一条带「TA 看过什么」的历史记录。', 'data-ck-relay-sw', 'check.probeOn', probeOn) +
        '<div class="ck-prob' + (probeOn ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>主动触发</b><em>' + (probeOn ? '只有发现 30 分钟内的新动静才掷一次；旧记录只当作看过' : '「TA 主动查岗」已关闭，下面数值暂不生效') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('主动查岗概率', '每次发现新动静时掷一次', pctCtrl('data-ck-relay-num', 'check.probePct', probePct)) +
            probRow('主动查岗冷却', '主动查过一次后至少等这么久', timeCtrl('data-ck-relay-num', 'check.probeCool', probeCool, 'data-ck-relay-unit', 'check.probeCoolUnit', probeCoolUnit)) +
          '</div>' +
        '</div>' +
      '</div>'
    );

    const sendInner = '<div class="ck-card">' +
      '<div class="ck-grid">' +
        probRow('一次发 2 个框概率', '先掷「3 个框」，没中再掷这个；都没中只发 1 个框', pctCtrl('data-ck-common-num', 'twoPct', twoPct)) +
        probRow('3 个框都发概率', '0–100%，命中后三个框都发', pctCtrl('data-ck-common-num', 'threePct', threePct)) +
      '</div>' +
      '<div class="ck-subhead">发到哪些框（权重）</div>' +
      '<div class="ck-grid ck-grid-3">' +
        probRow('聊天', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.chatPct', ck.chatPct == null ? 100 : ck.chatPct)) +
        probRow('短信', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.smsPct', ck.smsPct == null ? 100 : ck.smsPct)) +
        probRow('私信', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.dmPct', ck.dmPct == null ? 100 : ck.dmPct)) +
        probRow('qchat', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.qchatPct', ck.qchatPct == null ? 100 : ck.qchatPct)) +
        probRow('vchat', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.vchatPct', ck.vchatPct == null ? 100 : ck.vchatPct)) +
        probRow('tchat', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.tchatPct', ck.tchatPct == null ? 100 : ck.tchatPct)) +
        probRow('音乐私信', '0 = 不往这里发', pctCtrl('data-ck-relay-num', 'check.musicPct', ck.musicPct == null ? 100 : ck.musicPct)) +
      '</div>' +
      '<p class="ck-hint">权重越高越容易被先选中；全部填 0 时按已勾选的框等概率兜底。文字查岗与雪迹作品外发共用这份 2 / 3 框概率与渠道权重：发到 2 个以上聊天框即进入查岗，第一个框是主框，其余标为查岗转发。桌面「回复设置 → 聊天框」里关闭了主动 / 雪迹权限的框不会收到查岗或雪迹作品。</p>' +
      '<div class="ck-note-box"><b>查岗文案</b><p>查岗开场、未回追问与收网反馈只有「查岗专属文案概率」命中时，才从字卡库「查手机 → 查岗 → 查岗文案」里启用的文案抽；没命中时从聊天字卡库（主字卡 / 回复字卡，系统预设 + 自行添加）完全随机抽一句，因为正常聊天里你没回消息联系人也会问。雪迹触发的查岗用雪迹作品开场，共用未回追问与收网反馈。</p>' +
        '<div class="ck-grid">' + probRow('查岗专属文案概率', '默认 10%；0 = 不用专属文案（完全随机），100 = 总是用专属文案', pctCtrl('data-ck-relay-num', 'check.cardPct', cardPct)) + '</div>' +
        '<div class="ck-actions"><button type="button" class="ck-btn" data-ck-act="manage-cards">管理查岗文案</button></div>' +
        presetsHtml() + '</div>' +
      '<div class="ck-note-box"><b>雪迹作品外发与提醒</b>' +
        '<p>这是雪迹功能自己的外发 / 提醒概率；联系人留下的雪迹作品一次发到 2~3 个聊天框时也会进入上面的查岗流程，并按这里的概率发到聊天框 / 动态 / 只留雪迹提醒。</p>' +
        '<div class="ck-grid">' +
          probRow('联系人作品发到聊天框', '按概率把雪迹作品发到聊天 / 短信 / 私信 / qchat / vchat', pctCtrl('data-ck-snow-num', 'sendPct', sx.sendPct)) +
          probRow('只留在雪迹时提醒查看', '没外发时按概率亮未读并提醒', pctCtrl('data-ck-snow-num', 'remindPct', sx.remindPct)) +
        '</div>' +
        '<div class="ck-subhead">发到动态平台（权限 + 概率）</div>' +
        swRow('作品发到动态', '开着才按概率把雪迹作品发成一条站内动态', 'data-ck-snow-sw', 'momentOn', sx.momentOn !== false) +
        probRow('动态概率', '关掉权限或填 0% 就不会发到动态', pctCtrl('data-ck-snow-num', 'momentPct', sx.momentPct)) +
        swRow('作品发到 vchat 朋友圈', '开着才按概率把雪迹图片发到 vchat 朋友圈', 'data-ck-snow-sw', 'vchatOn', sx.vchatOn) +
        probRow('vchat 朋友圈概率', '和站内动态、qchat 动态各掷各的概率', pctCtrl('data-ck-snow-num', 'vchatPct', sx.vchatPct)) +
        swRow('作品发到 qchat 动态', '开着才按概率把雪迹图片发到 qchat 说说', 'data-ck-snow-sw', 'qchatOn', sx.qchatOn) +
        probRow('qchat 动态概率', '和站内动态、vchat 朋友圈各掷各的概率', pctCtrl('data-ck-snow-num', 'qchatPct', sx.qchatPct)) +
        '<p class="ck-hint">这里的聊天框发送权限在 回复设置 → 聊天框 → 雪迹发送；动态平台去向与概率也可以到 回复设置 → 动态 → 雪迹图片发到动态平台 调同一份设置。</p>' +
        '<div class="ck-actions"><button type="button" class="ck-btn" data-ck-act="open-snow">打开雪迹</button></div>' +
      '</div>' +
    '</div>';
    const sendSec = section(nextNo(), '查岗发到哪', '这里只调发送方式与概率；发送框归属写在「谁可以查」里。雪迹外发概率始终可调。', sendInner);

    const replySec = section(nextNo(), '回复与追问', '你回复后怎么收网；一直没回时怎么追问。',
      '<div class="ck-card">' +
        swRow('查岗时同步我的回复', '开着：你在任一框回复后，TA 把这条回复以「查岗」副本同步到其他查岗框；关着：只留在你回复的那个框。', 'data-ck-common-sw', 'syncReply', syncReply) +
        '<div class="ck-prob">' +
          '<div class="ck-prob-head"><b>未回追问</b><em>超过冷却还没回，TA 只追问一次；追问后再等同样久没回就结束，免打扰时段不追问。</em></div>' +
          '<div class="ck-grid">' +
            probRow('追问冷却', '只有还没收到回复时才计时', timeCtrl('data-ck-common-num', 'nudgeCool', nudgeCool, 'data-ck-common-unit', 'nudgeCoolUnit', nudgeUnit)) +
          '</div>' +
        '</div>' +
      '</div>'
    );

    const linkSec = section(nextNo(), '查岗后顺手做什么', '先在这里开关「要不要尝试」，再调尝试概率；真正执行时的概率在对应页签里。',
      '<div class="ck-card">' +
        '<div class="ck-link-block' + (linkStealOn ? '' : ' is-off') + '">' +
          '<div class="ck-link-head"><div><b>偷拿手机</b>' + onBadge(linkStealOn) +
            '<em>查岗触发时，按概率决定要不要尝试偷拿手机</em></div>' +
            swBtn('data-ck-link', 'linkStealPct', linkStealOn) + '</div>' +
          '<div class="ck-prob' + (linkStealOn ? '' : ' is-off') + '">' +
            '<div class="ck-grid">' + probRow('查岗联动概率', '先掷这个概率；中了才按「偷拿手机」页里的概率与冷却执行', pctCtrl('data-ck-relay-num', 'check.linkStealPct', linkStealPct)) + '</div>' +
          '</div>' +
          '<p class="ck-hint">依赖：' + (stealDep
            ? '「偷拿手机」总开关已开启。'
            : '「偷拿手机」总开关目前是关闭的，这里打开也不会触发。<button type="button" class="ck-inline-btn" data-ck-act="jump-steal">去打开偷拿手机</button>') + '</p>' +
        '</div>' +
        '<div class="ck-link-block' + (linkStatusOn ? '' : ' is-off') + '">' +
          '<div class="ck-link-head"><div><b>换我的状态</b>' + onBadge(linkStatusOn) +
            '<em>查岗触发时，按概率决定要不要尝试换你的在线状态 / 心情</em></div>' +
            swBtn('data-ck-link', 'linkStatusPct', linkStatusOn) + '</div>' +
          '<div class="ck-prob' + (linkStatusOn ? '' : ' is-off') + '">' +
            '<div class="ck-grid">' + probRow('查岗联动概率', '先掷这个概率；中了才按「换状态」页里的直接 / 申请概率与冷却执行', pctCtrl('data-ck-relay-num', 'check.linkStatusPct', linkStatusPct)) + '</div>' +
          '</div>' +
          '<p class="ck-hint">依赖：' + (statusDep
            ? '「换我的状态」总开关已开启。'
            : '「换我的状态」总开关目前是关闭的，这里打开也不会触发。<button type="button" class="ck-btn ck-inline-btn" data-ck-act="jump-status">去打开换状态</button>') + '</p>' +
        '</div>' +
      '</div>'
    );

    const weightsSec = multi ? section(nextNo(), '谁可以查岗', '按权重随机选一位联系人发起自动 / TA 主动查岗；手动按钮只查上面选中的联系人。',
      '<div class="ck-card">' + weightListHtml('relay', ck.contactWeights) +
        '<p class="ck-hint">权重 0–100：0 不会被自动抽到；空着按 100。每位联系人的开关与概率都各自独立保存。</p>' +
      '</div>') : '';

    const recSec = '<div class="ck-log-link"><button type="button" class="ck-btn" data-ck-tab="rec">查看查岗记录（' +
      recListAll().length + ' 条）</button></div>';

    return '<div class="ck-page' + (on ? '' : ' master-off') + '">' + master +
      '<div class="ck-body' + (on ? '' : ' is-muted') + '">' +
        triggerSec + sendSec + replySec + linkSec + weightsSec + recSec +
        '<button type="button" class="rp-reset" data-ck-act="check-reset">恢复查岗默认值</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------------- 偷拿手机页 ---------------- */
  function stealActionRow(title, desc, swPath, on, numPath, val) {
    return '<div class="ck-action-row">' +
      '<div class="ck-action-main"><b>' + title + '</b><em>' + desc + '</em></div>' +
      '<div class="ck-action-ctrl">' +
        (numPath ? pctCtrl('data-ck-reply-num', numPath, val) : '') +
        swBtn('data-ck-reply-sw', swPath, on, true) +
      '</div>' +
    '</div>';
  }
  function stealHtml() {
    const r = replyLoad(curCid());
    const s = (r && r.steal) || {};
    const on = !!s.on;
    const timerOn = !!(s && s.timerOn);
    const coolUnit = s.coolUnit || 'min';
    const timerUnit = s.timerMinUnit || 'min';
    const multi = contactList().length > 1;
    const boxes = [
      ['chat', '聊天', 34], ['sms', '短信', 33], ['dm', '动态私信', 33],
      ['qchat', 'qchat', 0], ['vchat', 'vchat', 0], ['tchat', 'tchat', 0], ['music', '音乐私信', 0]
    ];
    const boxTests = [['chat', '聊天'], ['sms', '短信'], ['dm', '私信'], ['qchat', 'qchat'], ['vchat', 'vchat'], ['tchat', 'tchat'], ['music', '音乐私信']];
    const momentTest = function (platform, label, acts) {
      return '<div class="ck-test-row"><span class="ck-test-tag">' + label + '</span>' +
        acts.map(function (a) {
          return '<button type="button" class="ck-btn" data-ck-act="steal-moment-now" data-platform="' + platform + '" data-action="' + a[0] + '">' + a[1] + '</button>';
        }).join('') + '</div>';
    };
    return '<div class="ck-page">' +
      '<div class="ck-hero"><span class="ck-kicker">STEAL</span><h3>偷拿手机</h3>' +
        '<p>TA 会偷偷用你的手机，发给自己的 7 个聊天框（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）里任一框，或去 3 个动态页（站内动态 / vchat 朋友圈 / qchat 空间）给自己的动态点赞、评论或发动态。第一行是总开关，下面才是概率；概率再高，总开关关着也不会发生。</p></div>' +
      '<div class="ck-card">' +
        swRow('TA 偷用我的手机', '总开关：关掉后偷发消息、偷点赞 / 评论 / 转推 / 发动态全部停止。', 'data-ck-reply-sw', 'steal.on', on) +
        '<div class="ck-prob' + (on ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>什么时候偷一次</b><em>' + (on ? '按概率与冷却触发；冷却中不会连续偷拿。' : '总开关已关闭，下面数值暂不生效。') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('触发概率', '每次机会出现时偷拿的概率', pctCtrl('data-ck-reply-num', 'steal.pct', s.pct == null ? 18 : s.pct)) +
            probRow('冷却', '偷过一次后至少等这么久', timeCtrl('data-ck-reply-num', 'steal.cool', s.cool == null ? 20 : s.cool, 'data-ck-reply-unit', 'steal.coolUnit', coolUnit)) +
          '</div>' +
        '</div>' +
      '</div>' +
      '<section class="ck-sec"><div class="ck-sec-head"><span class="ck-sec-no">01</span><div><h4>偷发消息：7 个聊天框</h4><p>按权重随机挑一个聊天框，用你的账号发一条；发送者小标写「由联系人昵称发送」。权重 0 = 不往这个框偷发，所有框都是 0 时不会偷发消息（仍可偷动动态）。</p></div></div>' +
        '<div class="ck-card">' +
          '<div class="ck-subhead">各聊天框权重</div>' +
          '<div class="ck-grid ck-grid-3">' +
            boxes.map(function (b) {
              return probRow(b[1], '0 = 不往这里偷发', pctCtrl('data-ck-reply-num', 'steal.' + b[0] + 'Pct', s[b[0] + 'Pct'] == null ? b[2] : s[b[0] + 'Pct']));
            }).join('') +
          '</div>' +
          '<div class="ck-subhead">内容来源</div>' +
          swRow('用字卡发', '从字卡库「主字卡」抽一张（公用 + 专属）', 'data-ck-reply-sw', 'steal.cards', s.cards !== false) +
          swRow('用我说过的话', '从对应聊天框里随机截一句你以前发过的', 'data-ck-reply-sw', 'steal.mine', s.mine !== false) +
          swRow('直接转发', '复制一条现成的消息原样发出', 'data-ck-reply-sw', 'steal.fwd', s.fwd !== false) +
          '<p class="ck-hint">聊天 / 短信 / 动态私信的消息会直接落到对应会话；qchat / vchat / tchat / 音乐私信按各自的数据与界面显示，同样标「由联系人昵称发送」，且不触发自动回复与转发。</p>' +
        '</div>' +
      '</section>' +
      '<section class="ck-sec"><div class="ck-sec-head"><span class="ck-sec-no">02</span><div><h4>偷动动态：3 个动态页</h4><p>优先去动动态的概率、去哪个动态页的权重、做哪种动作及各动作概率。</p></div></div>' +
        '<div class="ck-card">' +
          '<div class="ck-grid">' +
            probRow('优先去动动态', '偷拿时（含查岗联动）先掷这个概率决定去动态互动', pctCtrl('data-ck-reply-num', 'steal.momentPct', s.momentPct == null ? 50 : s.momentPct)) +
          '</div>' +
          '<div class="ck-subhead">动态平台权重</div>' +
          '<div class="ck-grid ck-grid-3">' +
            probRow('站内动态', '0 = 不往这页动', pctCtrl('data-ck-reply-num', 'steal.momentXPct', s.momentXPct == null ? 100 : s.momentXPct)) +
            probRow('vchat 朋友圈', '0 = 不往这页动', pctCtrl('data-ck-reply-num', 'steal.momentVchatPct', s.momentVchatPct == null ? 0 : s.momentVchatPct)) +
            probRow('qchat 空间', '0 = 不往这页动', pctCtrl('data-ck-reply-num', 'steal.momentQchatPct', s.momentQchatPct == null ? 0 : s.momentQchatPct)) +
          '</div>' +
          '<div class="ck-subhead">动作概率</div>' +
          '<div class="ck-grid">' +
            probRow('偷点赞概率', '去动态时选择点赞的概率', pctCtrl('data-ck-reply-num', 'steal.likePct', s.likePct == null ? 100 : s.likePct)) +
            probRow('偷评论概率', '去动态时选择评论的概率', pctCtrl('data-ck-reply-num', 'steal.commentPct', s.commentPct == null ? 100 : s.commentPct)) +
            probRow('偷转推概率', '去动态时选择转推的概率（仅站内动态）', pctCtrl('data-ck-reply-num', 'steal.repostPct', s.repostPct == null ? 100 : s.repostPct)) +
            probRow('偷发动态概率', '去动态时选择发新动态的概率', pctCtrl('data-ck-reply-num', 'steal.postPct', s.postPct == null ? 100 : s.postPct)) +
          '</div>' +
          '<div class="ck-subhead">动态动作开关</div>' +
          swRow('偷点赞', '偷用你的手机给 TA 在对应动态页的动态点赞', 'data-ck-reply-sw', 'steal.like', s.like !== false) +
          swRow('偷评论', '偷用你的手机在对应动态页评论', 'data-ck-reply-sw', 'steal.comment', s.comment !== false) +
          swRow('偷转推', '偷用你的手机转推动态（仅站内动态）', 'data-ck-reply-sw', 'steal.repost', s.repost !== false) +
          swRow('偷发动态', '偷用你的手机在对应动态页发一条新动态', 'data-ck-reply-sw', 'steal.post', s.post !== false) +
          (multi ? '<div class="ck-subhead">抢手机联系人权重</div>' + weightListHtml('steal', s.contactWeights) : '') +
        '</div>' +
      '</section>' +
      '<section class="ck-sec"><div class="ck-sec-head"><span class="ck-sec-no">03</span><div><h4>定时偷拿</h4><p>除了按概率随机偷拿，还可以每隔一段时间单独掷一次。</p></div></div>' +
        '<div class="ck-card">' +
          swRow('定时偷拿', '开着：按下面间隔独立掷概率；关着：只按上面的概率与冷却触发。', 'data-ck-reply-sw', 'steal.timerOn', timerOn) +
          '<div class="ck-prob' + (timerOn ? '' : ' is-off') + '">' +
            '<div class="ck-grid">' +
              probRow('定时间隔', '每隔这么久试一次', timeCtrl('data-ck-reply-num', 'steal.timerMin', s.timerMin == null ? 30 : s.timerMin, 'data-ck-reply-unit', 'steal.timerMinUnit', timerUnit)) +
              probRow('定时概率', '到点后掷一次，0–100%', pctCtrl('data-ck-reply-num', 'steal.timerPct', s.timerPct == null ? 8 : s.timerPct)) +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="ck-sec"><div class="ck-sec-head"><span class="ck-sec-no">04</span><div><h4>立刻试一次</h4><p>测试按钮不受概率 / 冷却影响，只检查总开关、对应动作开关与该框 / 该动态页是否有可操作内容。</p></div></div>' +
        '<div class="ck-card">' +
          '<div class="ck-subhead">偷发消息（指定聊天框）</div>' +
          '<div class="ck-test-row">' + boxTests.map(function (b) {
            return '<button type="button" class="ck-btn" data-ck-act="steal-box-now" data-box="' + b[0] + '">偷发·' + b[1] + '</button>';
          }).join('') + '</div>' +
          '<div class="ck-subhead">偷动动态（指定动态页）</div>' +
          momentTest('x', '站内', [['like', '赞'], ['comment', '评'], ['repost', '转'], ['post', '发动态']]) +
          momentTest('vchat', '朋友圈', [['like', '赞'], ['comment', '评'], ['post', '发动态']]) +
          momentTest('qchat', '空间', [['like', '赞'], ['comment', '评'], ['post', '发动态']]) +
          '<p class="ck-hint">偷发消息会标「由联系人昵称发送」：聊天 / 短信 / 私信写入对应会话，qchat / vchat / tchat / 音乐私信按各自存储写入；动态动作会落到对应动态页里当前联系人的动态上（没有动态时只能「发动态」）。</p>' +
        '</div>' +
      '</section>' +
      '<button type="button" class="rp-reset" data-ck-act="steal-reset">恢复偷拿手机默认值</button>' +
    '</div>';
  }

  /* ---------------- 换我的状态页 ---------------- */
  function statusHtml() {
    const c = statusLoad(curCid());
    const on = c.enabled !== false;
    return '<div class="ck-page">' +
      '<div class="ck-hero"><span class="ck-kicker">STATUS</span><h3>换我的状态</h3>' +
        '<p>梦角在回复消息或查岗时，会按概率直接把你的在线状态 / 心情换掉，或者弹窗向你申请。总开关关掉后两种都不会发生。</p></div>' +
      '<div class="ck-card">' +
        swRow('允许换我的状态', '总开关：关闭后直接更换与申请更换全部停用。', 'data-ck-status-sw', 'enabled', on) +
        '<div class="ck-prob' + (on ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>触发方式与概率</b><em>' + (on ? '每次机会出现时掷一次，命中的概率越高越常换。' : '总开关已关闭，下面数值暂不生效。') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('直接更换', '直接换成 TA 的状态 / 心情字卡', pctCtrl('data-ck-status-num', 'directProb', c.directProb == null ? 15 : c.directProb)) +
            probRow('申请更换', '弹窗让你自己挑要不要换', pctCtrl('data-ck-status-num', 'requestProb', c.requestProb == null ? 25 : c.requestProb)) +
          '</div>' +
          '<div class="ck-grid">' +
            probRow('最短间隔', '换过一次后至少等这么久再触发', timeCtrl('data-ck-status-num', 'cooldownMin', c.cooldownMin == null ? 30 : c.cooldownMin, 'data-ck-status-unit', 'cooldownMinUnit', c.cooldownMinUnit || 'min')) +
          '</div>' +
          '<p class="ck-hint">梦角每回一条消息后掷一次；查岗触发时也会按「查岗」页的联动概率再掷一次。直接更换会从 TA 的状态 / 心情字卡里抽；申请更换会弹出确认。</p>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="rp-reset" data-ck-act="status-reset">恢复换状态默认值</button>' +
    '</div>';
  }

  /* ---------------- 跨页转发页 ---------------- */
  function fwdPermRows(cid) {
    const P = window.YanioChatPerm || (window.Y && window.Y.chatPerm);
    if (!P || typeof P.summary !== 'function') return '';
    return '<div class="ck-subhead">转发权限（桌面回复设置 → 聊天框）</div>' +
      '<p class="ck-hint"><b>允许来源：</b>' + esc(P.summary('fwdOut', cid)) + '</p>' +
      '<p class="ck-hint"><b>允许转发到：</b>' + esc(P.summary('fwdIn', cid)) + '</p>' +
      '<p class="ck-hint">新聊天框（qchat / vchat / 音乐私信）默认不参与自动转发；需要时可在回复设置里单独勾选。雪迹作品的发送目标也在同一页（默认只发桌面聊天）。</p>' +
      '<div class="ck-actions"><button type="button" class="ck-btn" data-ck-act="fwd-perm">去回复设置 → 聊天框</button></div>';
  }
  function fwdHtml() {
    const o = relayLoad(curCid());
    const f = o.fwd || {};
    const on = !!f.on;
    return '<div class="ck-page">' +
      '<div class="ck-hero"><span class="ck-kicker">RELAY</span><h3>跨页转发</h3>' +
        '<p>你在聊天 / 短信 / 动态私信 / qchat / vchat / 音乐私信里说的话，TA 会按概率悄悄转到另一个允许的框。总开关关掉后只保留手动长按转发。</p></div>' +
      '<div class="ck-card">' +
        swRow('跨页转发', '总开关：关闭后不会自动跨页转发，手动长按转发仍可用。', 'data-ck-relay-sw', 'fwd.on', on) +
        '<div class="ck-prob' + (on ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>触发概率与冷却</b><em>' + (on ? '每次你在对应页面发言时按概率转发一次。' : '总开关已关闭，下面数值暂不生效。') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('转发概率', '0–100%，越高越容易被转发', pctCtrl('data-ck-relay-num', 'fwd.pct', f.pct == null ? 20 : f.pct)) +
            probRow('冷却', '转发过一次后至少等这么久', timeCtrl('data-ck-relay-num', 'fwd.cool', f.cool == null ? 15 : f.cool, 'data-ck-relay-unit', 'fwd.coolUnit', f.coolUnit || 'min')) +
          '</div>' +
        '</div>' +
        fwdPermRows(curCid()) +
        '<p class="ck-hint">长按消息可以手动转发，不受概率和冷却影响。</p>' +
      '</div>' +
      '<button type="button" class="rp-reset" data-ck-act="fwd-reset">恢复转发默认值</button>' +
    '</div>';
  }

  /* ---------------- 收藏页 ---------------- */
  function favHtml() {
    const r = replyLoad(curCid());
    const f = (r && r.fav) || {};
    const on = !!f.on;
    return '<div class="ck-page">' +
      '<div class="ck-hero"><span class="ck-kicker">FAV</span><h3>收藏</h3>' +
        '<p>TA 会按概率把聊天 / 短信 / 私信 / 动态标星收藏；你可以在查手机 → 收藏里看到。</p></div>' +
      '<div class="ck-card">' +
        swRow('联系人自动收藏', '总开关：关闭后 TA 不再自动收藏消息或动态。', 'data-ck-reply-sw', 'fav.on', on) +
        '<div class="ck-prob' + (on ? '' : ' is-off') + '">' +
          '<div class="ck-prob-head"><b>收藏概率</b><em>' + (on ? '按内容是谁发的分开算；概率越高越常收藏。' : '总开关已关闭，下面数值暂不生效。') + '</em></div>' +
          '<div class="ck-grid">' +
            probRow('收藏我发的消息', '你发出的消息被 TA 收藏的概率', pctCtrl('data-ck-reply-num', 'fav.msgMinePct', f.msgMinePct == null ? 55 : f.msgMinePct)) +
            probRow('收藏自己发的消息', 'TA 自己发出的消息被收藏的概率', pctCtrl('data-ck-reply-num', 'fav.msgSelfPct', f.msgSelfPct == null ? 12 : f.msgSelfPct)) +
          '</div>' +
          '<div class="ck-grid">' +
            probRow('收藏我发的动态', '你发的动态被 TA 收藏的概率', pctCtrl('data-ck-reply-num', 'fav.postMinePct', f.postMinePct == null ? 40 : f.postMinePct)) +
            probRow('收藏自己发的动态', 'TA 自己发的动态被收藏的概率', pctCtrl('data-ck-reply-num', 'fav.postSelfPct', f.postSelfPct == null ? 10 : f.postSelfPct)) +
          '</div>' +
          '<p class="ck-hint">聊天 / 短信 / 私信 / 动态都能收藏，查手机 → 收藏里两类收藏分开显示。</p>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="rp-reset" data-ck-act="fav-reset">恢复收藏默认值</button>' +
    '</div>';
  }

  /* ---------------- 桌面第三页入口卡 ---------------- */
  function paintPageCard() {
    if (document.hidden) return;
    const card = document.getElementById(PAGE);
    if (!card) return;
    const cid = activeCid();
    const o = relayLoad(cid);
    const ck = (o && o.check) || {};
    const on = ck.on !== false;
    card.classList.toggle('is-off', !on);
    const meta = document.getElementById('p3-checkin-meta');
    const status = document.getElementById('p3-checkin-status');
    const foot = document.getElementById('p3-checkin-foot');
    if (meta) meta.textContent = on ? '查岗' : '已关闭';
    if (status) {
      status.textContent = on
        ? (ck.auto !== false
          ? ('自动 · 每 ' + timeText(ck.every, ck.everyUnit, 30, 'min') + ' · ' + (Number(ck.pct) || 0) + '%')
          : '仅手动 · 雪迹可触发')
        : '查岗已关闭 · 自动查岗 / 雪迹触发 / 联动都不会触发';
    }
    if (foot) foot.textContent = on ? '点一下打开查岗与记录' : '点一下打开查岗设置';
  }

  /* ---------------- 绘制与事件 ---------------- */
  function paint() {
    if (!rootEl) return;
    const top = rootEl.scrollTop;
    let body = '';
    if (state.tab === 'rec') body = recLogHtml();
    else if (state.tab === 'check') body = checkHtml();
    else if (state.tab === 'steal') body = stealHtml();
    else if (state.tab === 'status') body = statusHtml();
    else if (state.tab === 'fwd') body = fwdHtml();
    else if (state.tab === 'fav') body = favHtml();
    else body = recLogHtml();
    rootEl.innerHTML = '<div class="ck-app">' + (state.tab === 'rec' ? '' : contactBarHtml()) + tabsHtml() + body + '</div>';
    rootEl.scrollTop = top;
    try { if (H.labelSwitches) H.labelSwitches(rootEl); } catch (e) {}
    bindRecs();
    paintPageCard();
  }
  function switchTab(tab) {
    state.tab = tab || 'rec';
    if (rootEl) rootEl.scrollTop = 0;
    paint();
  }

  function emitCheckUpdated() {
    try { window.dispatchEvent(new CustomEvent('yanio:check-updated')); } catch (e) {}
  }

  /* 开关原地更新：只改被点的开关（及它后面那块概率区的灰显），不再整页重画查岗设置 */
  function applySwitchUi(btn, on) {
    if (!btn) return false;
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    const row = btn.closest ? btn.closest('.ck-swrow') : null;
    if (row) {
      row.classList.toggle('is-off', !on);
      const badge = row.querySelector('.ck-onoff');
      if (badge) {
        badge.classList.toggle('on', !!on);
        badge.classList.toggle('off', !on);
        badge.textContent = on ? '已开启' : '已关闭';
      }
    }
    return true;
  }
  function applyCardProb(btn, on, emOn, emOff) {
    const card = btn && btn.closest ? btn.closest('.ck-card') : null;
    const prob = card && card.querySelector('.ck-prob');
    if (!prob) return;
    prob.classList.toggle('is-off', !on);
    const em = prob.querySelector('.ck-prob-head em');
    if (em && emOn && emOff) em.textContent = on ? emOn : emOff;
  }
  function toggleRelay(path, btn) {
    const id = curCid();
    const o = relayLoad(id);
    const next = !get(o, path);
    set(o, path, next);
    relaySave(o, id);
    if (path === 'check.multiPending' || path === 'fwd.chat' || path === 'fwd.sms') {
      if (applySwitchUi(btn, next)) return;
    } else if (path === 'check.auto') {
      if (applySwitchUi(btn, next)) {
        applyCardProb(btn, next, '只有「自动查岗」打开时才生效', '「自动查岗」已关闭，下面数值暂不生效');
        return;
      }
    } else if (path === 'fwd.on') {
      if (applySwitchUi(btn, next)) {
        applyCardProb(btn, next, '每次你在对应页面发言时按概率转发一次。', '总开关已关闭，下面数值暂不生效。');
        return;
      }
    }
    paint();
  }
  function toggleReply(path, btn) {
    const id = curCid();
    const r = replyLoad(id);
    const next = !get(r, path);
    set(r, path, next);
    replySave(r, id);
    if (path === 'steal.on') {
      if (applySwitchUi(btn, next)) {
        applyCardProb(btn, next, '按概率与冷却触发；冷却中不会连续偷拿。', '总开关已关闭，下面数值暂不生效。');
        return;
      }
    } else if (path === 'steal.timerOn') {
      if (applySwitchUi(btn, next)) { applyCardProb(btn, next); return; }
    } else if (path === 'fav.on') {
      if (applySwitchUi(btn, next)) {
        applyCardProb(btn, next, '按内容是谁发的分开算；概率越高越常收藏。', '总开关已关闭，下面数值暂不生效。');
        return;
      }
    } else if (/^steal\.(cards|mine|fwd|like|comment|repost|post)$/.test(path)) {
      if (applySwitchUi(btn, next)) return;
    }
    paint();
  }
  function toggleStatus(path, btn) {
    const id = curCid();
    const c = statusLoad(id);
    const next = !c[path];
    c[path] = next;
    statusSave(c, id);
    if (path === 'enabled') {
      if (applySwitchUi(btn, next)) {
        applyCardProb(btn, next, '每次机会出现时掷一次，命中的概率越高越常换。', '总开关已关闭，下面数值暂不生效。');
        return;
      }
    }
    paint();
  }
  function toggleCommonSwitch(key, btn) {
    const id = curCid();
    const next = !commonVal(id, key);
    setCommon(id, key, next);
    if (key === 'syncReply' && applySwitchUi(btn, next)) return;
    paint();
  }
  function toggleLink(key) {
    const id = curCid();
    const o = relayLoad(id);
    o.check = o.check || checkDefaults();
    const cur = o.check[key] == null ? 100 : Number(o.check[key]) || 0;
    o.check[key] = cur > 0 ? 0 : 100;
    relaySave(o, id);
    paint();
  }
  function toggleSnowSwitch(key) {
    const id = curCid();
    const sx = snowExt(id);
    if (key === 'momentOn') sx.momentOn = !(sx.momentOn !== false);
    else if (key === 'vchatOn') sx.vchatOn = !sx.vchatOn;
    else if (key === 'qchatOn') sx.qchatOn = !sx.qchatOn;
    else return;
    saveSnowExt(sx, id);
    paint();
  }

  function channelList(chs) {
    return (chs || []).map(function (ch) { return CH_LABEL[ch] || ch; }).join(' / ') || '聊天';
  }
  function handleCheckNow() {
    const id = curCid();
    const o = relayLoad(id);
    const ck = o.check || {};
    if (ck.on === false) { H.toast('先打开「查岗总开关」'); return; }
    if (!window.YanioCheck || typeof window.YanioCheck.start !== 'function') { H.toast('查岗还没准备好'); return; }
    const res = window.YanioCheck.start({ manual: true, contactId: id });
    if (res && res.ok) {
      const rec = res.record || {};
      H.toast('TA 开始查岗了' +
        (rec.channels && rec.channels.length ? ' · 已发到 ' + channelList(rec.channels) : ''));
      paint();
    } else if (res && res.reason === 'pending') H.toast('上一次查岗还在等回复');
    else if (res && res.reason === 'dnd') H.toast('免打扰中，稍后再试');
    else if (res && res.reason === 'empty') H.toast('字卡库没有可用的查岗文案或聊天字卡，请添加或启用');
    else if (res && res.reason === 'perm') H.toast('聊天框权限里没有允许发送查岗的框，请到 回复设置 → 聊天框 勾选');
    else H.toast('这次没发出去，请稍后再试');
  }

  function chatDocForCid(cid) {
    const id = String(cid || curCid());
    let d = null;
    try { if (Y && Y.contacts && Y.contacts.chatDoc) d = Y.contacts.chatDoc(id); } catch (e) {}
    /* 取不到该联系人档案就新建一份空的，绝不回落到当前 active 联系人的档案 */
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.messages)) d.messages = [];
    if (!d.profile) d.profile = { id: id, name: contactName(id), me: '用户', status: 'yanio · 在线' };
    if (!d.profile.id) d.profile.id = id;
    if (!d.meta) d.meta = {};
    return d;
  }
  function saveChatDocCid(d, cid) {
    try {
      const id = String(cid || curCid());
      const C = Y && Y.contacts;
      if (C && C.saveChatDoc) return C.saveChatDoc(id, d) !== false;
      let active = '';
      try { active = C && C.activeId ? String(C.activeId() || '') : ''; } catch (e) {}
      const key = (active && id !== active && C && C.ARCHIVE_PREFIX) ? (C.ARCHIVE_PREFIX + id) : 'yanio.chat.v1';
      localStorage.setItem(key, JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }
  function stealChatNow() {
    const id = curCid();
    const r = replyLoad(id);
    if (!r.steal || !r.steal.on) { H.toast('先打开「TA 偷用我的手机」'); return; }
    const d = chatDocForCid(id);
    const picked = Y.reply.pickSteal ? Y.reply.pickSteal(d, r) : null;
    if (!picked || !picked.item) { H.toast('字卡库和聊天里都没有可用的内容'); return; }
    const m = Y.reply.makeStealRecord(picked.item);
    m.from = 'me'; m.viaPhone = 1; m.viaSender = 'contact'; m.viaSenderId = id; m.viaSenderName = contactName(id);
    m.at = Date.now();
    d.messages.push(m);
    d.meta.lastStealAt = m.at;
    if (!saveChatDocCid(d, id)) { H.toast('这次没发出去，请稍后再试'); return; }
    H.toast('TA 偷偷用你的手机发了一条');
  }
  function handleAct(act, el) {
    const id = curCid();
    if (act === 'check-now') { handleCheckNow(); return; }
    if (act === 'manage-cards') {
      H.cardsInit = { src: 'added', grp: 'phone', app: 'check', catFilter: 'check.查岗文案', addOpen: true };
      if (typeof H.openApp === 'function') H.openApp('cards');
      return;
    }
    if (act === 'open-snow') { if (typeof H.openApp === 'function') H.openApp('xueji'); return; }
    if (act === 'jump-steal') { switchTab('steal'); return; }
    if (act === 'jump-status') { switchTab('status'); return; }
    if (act === 'check-reset') {
      H.confirm('恢复默认', '把查岗恢复默认值？不会动已有的查岗记录、聊天记录和雪迹作品。', '恢复').then(function (ok) {
        if (!ok) return;
        const o = relayLoad(id);
        o.check = checkDefaults();
        relaySave(o, id);
        saveSnowExt(clone(SNOW_DEFAULT), id);
        paint();
        H.toast('查岗设置已恢复默认');
      });
      return;
    }
    if (act === 'steal-now') { stealChatNow(); return; }
    if (act === 'steal-sms-now' || act === 'steal-dm-now') {
      const r = replyLoad(id);
      if (!r.steal || !r.steal.on) { H.toast('先打开「TA 偷用我的手机」'); return; }
      const ch = act === 'steal-sms-now' ? 'sms' : 'dm';
      if (typeof H.stealMessageNow !== 'function') { H.toast('还没准备好'); return; }
      const res = H.stealMessageNow(ch, { contactId: id });
      H.toast(res && res.ok ? ((res.contactName ? '「' + res.contactName + '」' : 'TA') + ' 偷偷用你的手机发了条' + (ch === 'sms' ? '短信' : '私信')) : '字卡库和会话里都没有可用的内容');
      return;
    }
    if (act === 'steal-box-now') {
      const r = replyLoad(id);
      if (!r.steal || !r.steal.on) { H.toast('先打开「TA 偷用我的手机」'); return; }
      const box = (el && el.dataset && el.dataset.box) || 'chat';
      const names = { chat: '聊天', sms: '短信', dm: '私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
      if (typeof H.stealMessageNow !== 'function') { H.toast('还没准备好'); return; }
      const res = H.stealMessageNow(box, { contactId: id });
      H.toast(res && res.ok ? ((res.contactName ? '「' + res.contactName + '」' : 'TA') + ' 偷偷用你的手机往' + (names[box] || box) + '发了一条') : '这个聊天框里还没有可用的内容');
      return;
    }
    if (act === 'steal-like-now' || act === 'steal-comment-now' || act === 'steal-repost-now' || act === 'steal-post-now' || act === 'steal-moment-now') {
      const r = replyLoad(id);
      if (!r.steal || !r.steal.on) { H.toast('先打开「TA 偷用我的手机」'); return; }
      const oldMap = { 'steal-like-now': 'like', 'steal-comment-now': 'comment', 'steal-repost-now': 'repost', 'steal-post-now': 'post' };
      const action = act === 'steal-moment-now' ? ((el && el.dataset && el.dataset.action) || 'like') : oldMap[act];
      const names = { like: '偷点赞', comment: '偷评论', repost: '偷转推', post: '偷发动态' };
      if (r.steal[action] === false) { H.toast('先打开「' + names[action] + '」'); return; }
      const platform = (el && el.dataset && el.dataset.platform) || '';
      const platName = { x: '站内动态', vchat: 'vchat 朋友圈', qchat: 'qchat 空间' }[platform] || '';
      const opts = { action: action, force: true, contactId: id };
      if (platform) opts.platform = platform;
      const done = typeof H.stealMomentFromPhone === 'function' ? H.stealMomentFromPhone(opts) : '';
      const msg = done === 'like' ? 'TA 偷偷用你的手机点了个赞'
        : done === 'comment' ? 'TA 偷偷用你的手机评了一句'
        : done === 'repost' ? 'TA 偷偷用你的手机转推了'
        : done === 'post' ? 'TA 偷偷用你的手机发了条动态' : '';
      H.toast(msg ? (platName ? platName + ' · ' + msg : msg) : '这次没做成，请稍后再试（对应动态页可能还没有 TA 的动态）');
      return;
    }
    if (act === 'steal-reset') {
      H.confirm('恢复默认', '把偷拿手机恢复默认值？不会动聊天记录。', '恢复').then(function (ok) {
        if (!ok) return;
        const r = replyLoad(id);
        r.steal = clone(Y.reply.DEFAULTS.steal);
        replySave(r, id);
        paint();
        H.toast('偷拿手机已恢复默认');
      });
      return;
    }
    if (act === 'fwd-perm') {
      if (typeof H.openSettingsTab === 'function') H.openSettingsTab('boxes', id);
      else if (typeof H.openApp === 'function') {
        H.pendingSettingsTab = 'boxes';
        H.pendingSettingsCid = id;
        H.openApp('settings');
      }
      return;
    }
    if (act === 'fwd-reset') {
      H.confirm('恢复默认', '把跨页转发恢复默认值？不会动聊天记录。', '恢复').then(function (ok) {
        if (!ok) return;
        const o = relayLoad(id);
        o.fwd = clone(H.relay.DEFAULTS.fwd);
        relaySave(o, id);
        paint();
        H.toast('转发设置已恢复默认');
      });
      return;
    }
    if (act === 'status-reset') {
      try { Y.statusConfig.reset(id); } catch (e) {}
      paint();
      H.toast('状态设置已恢复默认');
      return;
    }
    if (act === 'fav-reset') {
      H.confirm('恢复默认', '把收藏概率恢复默认值？不会动已有收藏记录。', '恢复').then(function (ok) {
        if (!ok) return;
        const r = replyLoad(id);
        r.fav = clone(Y.reply.DEFAULTS.fav);
        replySave(r, id);
        paint();
        H.toast('收藏设置已恢复默认');
      });
    }
  }

  function saveRelayNum(input, commit) {
    const id = curCid();
    const path = input.dataset.ckRelayNum;
    if (!path) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    const o = relayLoad(id);
    if (raw === '') {
      if (!commit) return;
      const def = get(clone(H.relay.DEFAULTS), path);
      set(o, path, def == null ? 0 : def);
    } else {
      let v = Number(raw);
      if (!isFinite(v)) return;
      if (/(?:\.cool|\.every)$/.test(path)) v = Math.max(0, Math.round(v * 1e6) / 1e6);
      else if (/Pct$|\.pct$/.test(path)) v = Math.round(clamp(v, 0, 100));
      set(o, path, v);
    }
    const out = relaySave(o, id);
    if (commit) {
      const nv = get(out, path);
      if (nv != null) input.value = nv;
    }
    paintPageCard();
  }
  function saveReplyNum(input, commit) {
    const id = curCid();
    const path = input.dataset.ckReplyNum;
    if (!path) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    const r = replyLoad(id);
    if (raw === '') {
      if (!commit) return;
      const def = get(clone(Y.reply.DEFAULTS), path);
      set(r, path, def == null ? 0 : def);
    } else {
      let v = Number(raw);
      if (!isFinite(v)) return;
      if (path !== 'steal.cool' && path !== 'steal.timerMin') v = Math.round(clamp(v, 0, 100));
      set(r, path, v);
    }
    const out = replySave(r, id);
    if (commit) {
      const nv = get(out, path);
      if (nv != null) input.value = nv;
    }
    paintPageCard();
  }
  function saveStatusNum(input, commit) {
    const id = curCid();
    const path = input.dataset.ckStatusNum;
    if (!path) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    const c = statusLoad(id);
    if (raw === '') {
      if (!commit) return;
      const def = get(clone(Y.statusConfig.DEFAULT), path);
      c[path] = def == null ? 0 : def;
    } else {
      let v = Number(raw);
      if (!isFinite(v)) return;
      if (path === 'cooldownMin') v = timeNorm(raw, c.cooldownMinUnit, 30, 'min', true);
      else v = Math.round(clamp(v, 0, 100));
      c[path] = v;
    }
    const out = statusSave(c, id);
    if (commit) {
      const nv = out[path];
      if (nv != null) input.value = nv;
    }
    paintPageCard();
  }
  function saveSnowNum(input, commit) {
    const id = curCid();
    const key = input.dataset.ckSnowNum;
    if (!key) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    const sx = snowExt(id);
    let v;
    if (raw === '') {
      if (!commit) return;
      v = key === 'nudgeCool' ? timeNorm(SNOW_DEFAULT[key], sx.nudgeCoolUnit, SNOW_DEFAULT[key], 'min') : SNOW_DEFAULT[key];
    } else if (key === 'nudgeCool') {
      v = timeNorm(raw, sx.nudgeCoolUnit, 15, 'min');
    } else {
      v = Math.round(clamp(Number(raw), 0, 100));
      if (!isFinite(v)) return;
    }
    sx[key] = v;
    const out = saveSnowExt(sx, id);
    if (commit) input.value = out[key];
    paintPageCard();
  }
  function saveCommonNum(input, commit) {
    const id = curCid();
    const key = input.dataset.ckCommonNum;
    if (!key) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    if (raw === '') {
      if (!commit) return;
      const def = key === 'nudgeCool' ? 15 : checkDefaults()[key];
      const v = setCommon(id, key, def);
      if (v != null) input.value = v;
    } else {
      const v = setCommon(id, key, raw);
      if (v != null && commit) input.value = v;
    }
    paintPageCard();
  }
  function saveWeight(input, commit) {
    const kind = input.dataset.ckWeight;
    const wcid = input.dataset.ckWcid;
    if (!kind || !wcid) return;
    const raw = String(input.value == null ? '' : input.value).trim();
    const id = curCid();
    if (kind === 'relay') {
      const o = relayLoad(id);
      o.check = o.check || checkDefaults();
      if (!o.check.contactWeights || typeof o.check.contactWeights !== 'object') o.check.contactWeights = {};
      if (raw === '' && commit) delete o.check.contactWeights[wcid];
      else if (raw !== '') {
        let v = Number(raw);
        if (!isFinite(v)) return;
        if (commit) v = Math.round(clamp(v, 0, 100));
        o.check.contactWeights[wcid] = v;
      }
      const out = relaySave(o, id);
      if (commit) input.value = (out.check.contactWeights && out.check.contactWeights[wcid] != null) ? out.check.contactWeights[wcid] : 100;
    } else if (kind === 'steal') {
      const r = replyLoad(id);
      r.steal = r.steal || clone(Y.reply.DEFAULTS.steal);
      if (!r.steal.contactWeights || typeof r.steal.contactWeights !== 'object') r.steal.contactWeights = {};
      if (raw === '' && commit) delete r.steal.contactWeights[wcid];
      else if (raw !== '') {
        let v = Number(raw);
        if (!isFinite(v)) return;
        if (commit) v = Math.round(clamp(v, 0, 100));
        r.steal.contactWeights[wcid] = v;
      }
      const out = replySave(r, id);
      if (commit) input.value = (out.steal.contactWeights && out.steal.contactWeights[wcid] != null) ? out.steal.contactWeights[wcid] : 100;
    }
  }

  function onRootClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    let el;
    if ((el = t.closest('[data-ck-tab]'))) { switchTab(el.dataset.ckTab); return; }
    if ((el = t.closest('[data-ck-cid]'))) { state.cid = el.dataset.ckCid || ''; paint(); return; }
    if ((el = t.closest('[data-ck-rec-cid]'))) {
      state.recCid = el.dataset.ckRecCid || '';
      if (rootEl) rootEl.scrollTop = 0;
      paint();
      return;
    }
    if ((el = t.closest('[data-ck-act]'))) { handleAct(el.dataset.ckAct, el); return; }
    if ((el = t.closest('[data-ck-relay-sw]'))) { toggleRelay(el.dataset.ckRelaySw, el); return; }
    if ((el = t.closest('[data-ck-reply-sw]'))) { toggleReply(el.dataset.ckReplySw, el); return; }
    if ((el = t.closest('[data-ck-status-sw]'))) { toggleStatus(el.dataset.ckStatusSw, el); return; }
    if ((el = t.closest('[data-ck-common-sw]'))) { toggleCommonSwitch(el.dataset.ckCommonSw, el); return; }
    if ((el = t.closest('[data-ck-link]'))) { toggleLink(el.dataset.ckLink); return; }
    if ((el = t.closest('[data-ck-snow-sw]'))) { toggleSnowSwitch(el.dataset.ckSnowSw); return; }
  }

  function onRootInput(e) {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.ckRelayNum) { saveRelayNum(t, false); return; }
    if (t.dataset.ckReplyNum) { saveReplyNum(t, false); return; }
    if (t.dataset.ckStatusNum) { saveStatusNum(t, false); return; }
    if (t.dataset.ckSnowNum) { saveSnowNum(t, false); return; }
    if (t.dataset.ckCommonNum) { saveCommonNum(t, false); return; }
    if (t.dataset.ckWeight) { saveWeight(t, false); return; }
  }

  function onRootChange(e) {
    const t = e.target;
    if (!t || !t.dataset) return;
    if (t.dataset.ckRelayNum) { saveRelayNum(t, true); return; }
    if (t.dataset.ckReplyNum) { saveReplyNum(t, true); return; }
    if (t.dataset.ckStatusNum) { saveStatusNum(t, true); return; }
    if (t.dataset.ckSnowNum) { saveSnowNum(t, true); return; }
    if (t.dataset.ckCommonNum) { saveCommonNum(t, true); return; }
    if (t.dataset.ckWeight) { saveWeight(t, true); return; }

    if (t.dataset.ckRelayUnit) {
      const id = curCid();
      const o = relayLoad(id);
      const upath = t.dataset.ckRelayUnit;
      const field = upath.replace(/Unit$/, '');
      const next = timeUnitOf(t.value);
      const oldUnit = timeUnitOf(get(o, upath));
      if (next === oldUnit) return;
      set(o, field, timeConvert(get(o, field), oldUnit, next));
      set(o, upath, next);
      relaySave(o, id);
      paint();
      return;
    }
    if (t.dataset.ckReplyUnit) {
      const id = curCid();
      const r = replyLoad(id);
      const upath = t.dataset.ckReplyUnit;
      const field = upath.replace(/Unit$/, '');
      const next = timeUnitOf(t.value);
      const oldUnit = timeUnitOf(get(r, upath));
      if (next === oldUnit) return;
      set(r, field, timeConvert(get(r, field), oldUnit, next));
      set(r, upath, next);
      replySave(r, id);
      paint();
      return;
    }
    if (t.dataset.ckStatusUnit) {
      const id = curCid();
      const c = statusLoad(id);
      const upath = t.dataset.ckStatusUnit;
      const field = upath.replace(/Unit$/, '');
      const next = timeUnitOf(t.value);
      const oldUnit = timeUnitOf(c[upath]);
      if (next === oldUnit) return;
      c[field] = timeConvert(c[field], oldUnit, next);
      c[upath] = next;
      statusSave(c, id);
      paint();
      return;
    }
    if (t.dataset.ckCommonUnit) {
      setCommon(curCid(), t.dataset.ckCommonUnit, t.value);
      paint();
      return;
    }
  }

  /* ---------------- 面板注册 ---------------- */
  function build(root) {
    rootEl = root;
    /* 每次重新打开被查岗，设置目标跟随当前联系人；记录筛选另存 recCid */
    state.cid = activeCid();
    root.onclick = onRootClick;
    root.oninput = onRootInput;
    root.onchange = onRootChange;
    paint();
  }

  H.register('checkin', { title: '被查岗', build: build });
  /* 桌面小组件等外部入口：直接落在指定页签（rec = 查岗记录） */
  H.openCheckin = function (tab) {
    if (tab) state.tab = tab;
    try { if (typeof H.openApp === 'function') H.openApp('checkin'); } catch (e) {}
  };

  function initPage() {
    const card = document.getElementById(PAGE);
    if (card) {
      card.addEventListener('click', function () {
        try { H.openApp('checkin'); } catch (e) {}
      });
    }
    paintPageCard();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPage);
  else initPage();

  window.addEventListener('yanio:check-updated', function () {
    paintPageCard();
    if (H.current === 'checkin' && H.panel && !H.panel.hidden && rootEl && rootEl.isConnected) {
      try { paint(); } catch (e) {}
    }
  });
  window.addEventListener('yanio:contacts-changed', function () {
    paintPageCard();
    if (H.current === 'checkin' && H.panel && !H.panel.hidden && rootEl && rootEl.isConnected) {
      try { paint(); } catch (e) {}
    }
  });
  window.addEventListener('yanio:contact-switched', function () {
    state.cid = activeCid();
    paintPageCard();
    if (H.current === 'checkin' && H.panel && !H.panel.hidden && rootEl && rootEl.isConnected) {
      try { paint(); } catch (e) {}
    }
  });
  window.addEventListener('yanio:home-page', function (e) {
    if (e && e.detail && Number(e.detail.page) === 2) paintPageCard();
  });
  window.addEventListener('storage', function (e) {
    if (!e) return;
    if (e.key === 'yanio.relay.v1' || e.key === 'yanio.snow.v1' || e.key === 'yanio.reply.v1' || e.key === 'yanio.status.cfg.v1') paintPageCard();
  });
  window.addEventListener('focus', paintPageCard);
  setInterval(paintPageCard, 60000);
})();
