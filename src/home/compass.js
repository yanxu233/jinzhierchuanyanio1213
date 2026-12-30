/* yanio · 桌面第三页：指南针
   - TA 方位（默认）：模拟联系人位置感知——8 方向指针 + 距离感 + 感知强度，
     「感知一下」/「问 TA 一声」/ 自动换位时间与概率设置 / 位置时间线；状态按联系人存 yanio.compass.v1
   - 磁北：真实方向传感器（deviceorientationabsolute / iOS webkitCompassHeading）+ 无传感器手动拨盘
     磁北只在当前页面计算，不联网、不写存储键 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const uid = H.uid || function (p) { return (p || 'x') + Math.random().toString(36).slice(2, 8); };

  /* ---------------- 基础 ---------------- */
  const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  const DIR8 = [
    { k: '正前方', arrow: '↑', angle: 0 },
    { k: '右前方', arrow: '↗', angle: 45 },
    { k: '右侧', arrow: '→', angle: 90 },
    { k: '右后方', arrow: '↘', angle: 135 },
    { k: '后方', arrow: '↓', angle: 180 },
    { k: '左后方', arrow: '↙', angle: 225 },
    { k: '左侧', arrow: '←', angle: 270 },
    { k: '左前方', arrow: '↖', angle: 315 }
  ];
  const DIR_MAP = {};
  DIR8.forEach(function (d) { DIR_MAP[d.k] = d; });
  const DIR_KEYS = DIR8.map(function (d) { return d.k; });
  const DIR_PHRASE = {
    '正前方': '在你正前方', '右前方': '在你右前方', '右侧': '在你右边', '右后方': '在你右后方',
    '后方': '在你身后', '左后方': '在你左后方', '左侧': '在你左边', '左前方': '在你左前方',
    '身边': '就在你身边', '无法判断': '在你看不到的地方'
  };
  const DISTS = ['很近', '近', '稍远', '很远', '无法判断'];
  const POWERS = ['明显', '微弱', '若有若无', '消失'];
  const TOUCHES = ['好像碰到了你的手', '有什么轻轻碰了一下你的肩', '耳边好像有气息拂过', '衣角被轻轻拉了一下'];
  const TYPE_LABEL = { init: '方位', sense: '感知', auto: '自动', ask: '问 TA' };
  const COMPASS_KEY = 'yanio.compass.v1';
  const DEFAULT_CFG = { autoMin: 2, autoMax: 6, autoPct: 100, unknownPct: 8, nearPct: 3, touchPct: 4 };
  function clampNum(v, lo, hi, def) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, n));
  }
  function normalizeCfg(raw) {
    const c = (raw && typeof raw === 'object') ? raw : {};
    let autoMin = Math.round(clampNum(c.autoMin, 0.5, 48, DEFAULT_CFG.autoMin) * 10) / 10;
    let autoMax = Math.round(clampNum(c.autoMax, 0.5, 48, DEFAULT_CFG.autoMax) * 10) / 10;
    if (autoMax < autoMin) autoMax = autoMin;
    let unknownPct = Math.round(clampNum(c.unknownPct, 0, 100, DEFAULT_CFG.unknownPct));
    let nearPct = Math.round(clampNum(c.nearPct, 0, 100, DEFAULT_CFG.nearPct));
    if (unknownPct + nearPct > 100) nearPct = Math.max(0, 100 - unknownPct);
    return {
      autoMin: autoMin,
      autoMax: autoMax,
      autoPct: Math.round(clampNum(c.autoPct, 0, 100, DEFAULT_CFG.autoPct)),
      unknownPct: unknownPct,
      nearPct: nearPct,
      touchPct: Math.round(clampNum(c.touchPct, 0, 100, DEFAULT_CFG.touchPct))
    };
  }

  function nowMs() { return Date.now(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtT(ts) {
    const d = new Date(Number(ts) || 0);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function dayStr(ts) {
    const d = new Date(Number(ts) || 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function dayLabel(s) {
    const today = dayStr(nowMs());
    const y = new Date();
    y.setDate(y.getDate() - 1);
    if (s === today) return '今天';
    if (s === dayStr(y.getTime())) return '昨天';
    const p = String(s || '').split('-');
    return p.length === 3 ? (Number(p[1]) + '月' + Number(p[2]) + '日') : String(s || '');
  }
  function uniqueDays(hist) {
    const seen = {};
    const out = [];
    (hist || []).forEach(function (h) {
      const d = dayStr(h.ts);
      if (!seen[d]) { seen[d] = 1; out.push(d); }
    });
    out.sort(function (a, b) { return a < b ? 1 : (a > b ? -1 : 0); });
    return out;
  }
  function fmtNext(ts) {
    const t = Number(ts) || 0;
    if (!t) return '';
    const d = new Date(t);
    const now = new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    const ds = dayStr(t);
    if (ds === dayStr(now.getTime())) return '今天 ' + hm;
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (ds === dayStr(tomorrow.getTime())) return '明天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function fmtHours(n) {
    const v = Math.round(Number(n) * 10) / 10;
    return String(isFinite(v) ? v : 0);
  }
  function autoStatusText(s) {
    const cfg = (s && s.cfg) || DEFAULT_CFG;
    if (!s || !s.auto) return '已关闭 · 只在感知一下 / 问 TA 时变化';
    return '每 ' + fmtHours(cfg.autoMin) + '～' + fmtHours(cfg.autoMax) + ' 小时 · 到时 ' + cfg.autoPct + '% 概率换位' +
      (s.nextAt ? ' · 下次约 ' + fmtNext(s.nextAt) : '');
  }
  function cfgSummaryText(s) {
    const c = (s && s.cfg) || DEFAULT_CFG;
    return fmtHours(c.autoMin) + '～' + fmtHours(c.autoMax) + ' 小时 · ' + c.autoPct + '%';
  }
  function foldArrowSvg() {
    return '<svg class="cmp-fold-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5 12 15l5.5-5.5"/></svg>';
  }
  function cfgCardHtml(s, open) {
    const c = s.cfg;
    const rowPct = function (key, label) {
      return '<label class="cmp-cfg-row"><span class="cmp-cfg-label">' + esc(label) + '</span>' +
        '<span class="cmp-cfg-ctrl"><input class="cmp-cfg-num" type="number" inputmode="numeric" step="1" min="0" max="100" value="' + esc(String(c[key])) + '" data-cmp-cfg="' + key + '"><em>%</em></span></label>';
    };
    return '<section class="cmp-card cmp-cfg-card' + (open ? ' is-open' : '') + '">' +
      '<button type="button" class="cmp-fold-head" data-cmp-fold="cfg" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<span class="cmp-tl-title">模拟参数</span>' +
        '<span class="cmp-cfg-summary" id="cmp-cfg-summary">' + esc(cfgSummaryText(s)) + '</span>' +
        foldArrowSvg() +
      '</button>' +
      '<div class="cmp-fold-body"' + (open ? '' : ' hidden') + '>' +
        '<div class="cmp-cfg-list">' +
          '<label class="cmp-cfg-row"><span class="cmp-cfg-label">自动换位间隔</span><span class="cmp-cfg-ctrl">' +
            '<input class="cmp-cfg-num" type="number" inputmode="decimal" step="0.5" min="0.5" max="48" value="' + esc(fmtHours(c.autoMin)) + '" data-cmp-cfg="autoMin" aria-label="自动换位最短小时数"><em>~</em>' +
            '<input class="cmp-cfg-num" type="number" inputmode="decimal" step="0.5" min="0.5" max="48" value="' + esc(fmtHours(c.autoMax)) + '" data-cmp-cfg="autoMax" aria-label="自动换位最长小时数"><em>小时</em>' +
          '</span></label>' +
          rowPct('autoPct', '到时换位概率') +
          rowPct('touchPct', '触碰彩蛋概率') +
          rowPct('unknownPct', '方向无法判断概率') +
          rowPct('nearPct', '就在身边概率') +
        '</div>' +
        '<p class="cmp-tip">自动换位按时间区间随机抽取下一次，到时再按概率决定是否换位；方向特殊概率合计最多 100%。</p>' +
      '</div>' +
    '</section>';
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function normDeg(v) {
    let n = Number(v);
    if (!isFinite(n)) return 0;
    n = n % 360;
    if (n < 0) n += 360;
    return n;
  }
  function dirName(deg) { return DIRS[Math.round(normDeg(deg) / 45) % 8]; }
  function screenAngle() {
    try {
      if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
        return window.screen.orientation.angle;
      }
    } catch (e) {}
    return typeof window.orientation === 'number' ? window.orientation : 0;
  }

  /* ---------------- 联系人 ---------------- */
  function contactsApi() {
    try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; }
  }
  function contactList() {
    const C = contactsApi();
    if (!C || typeof C.list !== 'function') return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function activeCid() {
    const C = contactsApi();
    if (C && typeof C.activeId === 'function') {
      try { return String(C.activeId() || 'ta'); } catch (e) {}
    }
    return 'ta';
  }
  function contactExists(id) {
    if (!id) return false;
    const list = contactList();
    if (!list.length) return id === 'ta';
    return list.some(function (c) { return c && c.id === id; });
  }
  function contactName(id) {
    const C = contactsApi();
    if (C) {
      try {
        if (typeof C.contactName === 'function') {
          const n = C.contactName(id);
          if (n) return String(n);
        }
      } catch (e) {}
      try {
        if (typeof C.name === 'function') {
          const n = C.name(id, 'sms');
          if (n) return String(n);
        }
      } catch (e) {}
    }
    return 'TA';
  }
  function contactAvatar(id) {
    const C = contactsApi();
    if (!C || typeof C.avatarSrc !== 'function') return '';
    try {
      const src = String(C.avatarSrc(id) || '');
      if (!src) return '';
      if (/^(data:image\/|blob:|https?:\/\/|assets\/|\.?\/)/i.test(src)) return src;
    } catch (e) {}
    return '';
  }

  /* ---------------- TA 方位：存储 ---------------- */
  /* 同一份原始串复用解析结果：面板重画 / 切页 / 计时器不再每次 parse 整份历史 */
  let rootCache = { raw: null, root: null };
  function normalizeContactState(raw) {
    const s = (raw && typeof raw === 'object') ? raw : {};
    s.cur = normCur(s.cur);
    s.hist = Array.isArray(s.hist) ? s.hist.map(normHistoryItem).filter(Boolean) : [];
    if (s.hist.length > 60) s.hist = s.hist.slice(0, 60);
    if (typeof s.nextAt !== 'number' || !isFinite(s.nextAt) || s.nextAt < 0) s.nextAt = 0;
    if (typeof s.auto !== 'boolean') s.auto = !(s.auto === 0 || s.auto === '0' || s.auto === false);
    s.cfg = normalizeCfg(s.cfg);
    return s;
  }
  function normalizeRoot(raw) {
    const root = (raw && typeof raw === 'object') ? raw : {};
    if (!root.byContact || typeof root.byContact !== 'object' || Array.isArray(root.byContact)) root.byContact = {};
    if (!root.v) root.v = 1;
    Object.keys(root.byContact).forEach(function (k) {
      root.byContact[k] = normalizeContactState(root.byContact[k]);
    });
    return root;
  }
  function loadRoot() {
    let raw = '';
    try { raw = localStorage.getItem(COMPASS_KEY) || ''; } catch (e) { raw = ''; }
    if (rootCache.root && rootCache.raw === raw) return rootCache.root;
    let parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    const root = normalizeRoot(parsed);
    rootCache = { raw: raw, root: root };
    return root;
  }
  function saveRoot(root) {
    try {
      const raw = JSON.stringify(root);
      localStorage.setItem(COMPASS_KEY, raw);
      rootCache = { raw: raw, root: root };
      return true;
    } catch (e) {
      try { if (H.toast) H.toast('保存失败，请稍后再试'); } catch (e2) {}
      return false;
    }
  }
  function normDir(raw) {
    const s = String(raw || '');
    if (DIR_MAP[s] || s === '身边' || s === '无法判断') return s;
    return '无法判断';
  }
  function normDist(raw) {
    const s = String(raw || '');
    return DISTS.indexOf(s) >= 0 ? s : '无法判断';
  }
  function normPower(raw) {
    const s = String(raw || '');
    return POWERS.indexOf(s) >= 0 ? s : '若有若无';
  }
  function normType(raw) {
    const s = String(raw || '');
    return (s === 'init' || s === 'auto' || s === 'ask') ? s : 'sense';
  }
  function histItemFrom(p) {
    return {
      text: String(p.text || '').slice(0, 80),
      dir: p.dir, dist: p.dist, power: p.power,
      type: normType(p.type), ts: Number(p.ts) || nowMs(),
      auto: !!p.auto, touch: String(p.touch || '').slice(0, 40)
    };
  }
  function normHistoryItem(h) {
    if (!h || typeof h !== 'object') return null;
    const ts = Number(h.ts) || 0;
    if (!ts) return null;
    return {
      text: String(h.text || '').slice(0, 80),
      dir: normDir(h.dir),
      dist: normDist(h.dist),
      power: normPower(h.power),
      type: normType(h.type),
      ts: ts,
      auto: !!h.auto,
      touch: String(h.touch || '').slice(0, 40)
    };
  }
  function normCur(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      dir: normDir(raw.dir),
      dist: normDist(raw.dist),
      power: normPower(raw.power),
      type: normType(raw.type),
      ts: Number(raw.ts) || nowMs(),
      auto: !!raw.auto,
      touch: String(raw.touch || '').slice(0, 40),
      text: String(raw.text || '').slice(0, 80)
    };
  }
  function ensureContactState(root, cid) {
    const id = String(cid || 'ta');
    const s = root.byContact[id];
    if (s && typeof s === 'object') return s;
    const fresh = { cur: null, hist: [], nextAt: 0, auto: true, cfg: normalizeCfg(null) };
    root.byContact[id] = fresh;
    return fresh;
  }

  /* ---------------- TA 方位：随机与描述 ---------------- */
  function delayFromCfg(s) {
    const cfg = (s && s.cfg) || DEFAULT_CFG;
    const lo = clampNum(cfg.autoMin, 0.5, 48, DEFAULT_CFG.autoMin) * 3600000;
    const hi = Math.max(lo, clampNum(cfg.autoMax, 0.5, 48, DEFAULT_CFG.autoMax) * 3600000);
    return lo + Math.random() * (hi - lo);
  }

  function rollDir(prev, cfg) {
    const c = cfg || DEFAULT_CFG;
    const unknown = clampNum(c.unknownPct, 0, 100, DEFAULT_CFG.unknownPct) / 100;
    const near = Math.min(clampNum(c.nearPct, 0, 100, DEFAULT_CFG.nearPct), Math.max(0, 100 - unknown * 100)) / 100;
    for (let i = 0; i < 8; i++) {
      const r = Math.random();
      let d;
      if (r < near) d = '身边';
      else if (r < near + unknown) d = '无法判断';
      else d = DIR_KEYS[Math.floor(Math.random() * DIR_KEYS.length)];
      if (!prev || prev.dir !== d || i === 7) return d;
    }
    return '无法判断';
  }
  function rollFeel(dir) {
    let dist;
    if (dir === '身边') dist = pick(['很近', '很近', '近']);
    else dist = pick(['很近', '很近', '近', '近', '稍远', '稍远', '很远', '无法判断']);
    let power;
    if (dir === '无法判断') power = pick(['若有若无', '若有若无', '微弱', '消失']);
    else if (dir === '身边' || dist === '很近' || dist === '近') power = pick(['明显', '明显', '明显', '微弱']);
    else if (dist === '很远') power = pick(['微弱', '若有若无', '若有若无', '消失']);
    else if (dist === '无法判断') power = pick(['微弱', '若有若无', '消失']);
    else power = pick(['明显', '明显', '微弱', '若有若无', '消失']);
    return { dist: dist, power: power };
  }
  function cardTextOf(p) {
    if (!p) return '';
    if (p.power === '消失') return '刚才还在附近，现在感觉不到了';
    if (p.dir === '无法判断') return '在你看不到的地方';
    const base = DIR_PHRASE[p.dir] || '在你的附近';
    const tail = (p.dist && p.dist !== '无法判断') ? '，' + p.dist : '';
    return base + tail;
  }
  function makePerception(prev, type, auto, cfg) {
    const dir = rollDir(prev, cfg);
    const feel = rollFeel(dir);
    const p = {
      dir: dir, dist: feel.dist, power: feel.power, touch: '',
      type: normType(type), ts: nowMs(), auto: !!auto
    };
    p.text = cardTextOf(p);
    return p;
  }
  /* 首次打开给一个明确存在的位置，别一进来就是「暂时感觉不到」 */
  function makeInitialPerception(cfg) {
    for (let i = 0; i < 12; i++) {
      const p = makePerception(null, 'init', false, cfg);
      if (p.dir !== '无法判断' && p.power !== '消失') return p;
    }
    const p = { dir: '右前方', dist: '近', power: '明显', touch: '', type: 'init', ts: nowMs(), auto: false };
    p.text = cardTextOf(p);
    return p;
  }
  function recordPerception(root, cid, p, nextAt) {
    const s = ensureContactState(root, cid);
    p.text = p.text || cardTextOf(p);
    s.cur = p;
    s.hist.unshift(histItemFrom(p));
    if (s.hist.length > 60) s.hist.length = 60;
    if (nextAt) s.nextAt = nextAt;
    saveRoot(root);
    return s;
  }
  function ensureCurrent(cid) {
    const root = loadRoot();
    const s = ensureContactState(root, cid);
    const now = nowMs();
    let changed = false;
    if (!s.cur) {
      const p = makeInitialPerception(s.cfg);
      p.ts = now;
      recordPerception(root, cid, p, now + delayFromCfg(s));
      return { root: root, s: ensureContactState(root, cid), autoChanged: false };
    }
    if (!s.cur.text) { s.cur.text = cardTextOf(s.cur); changed = true; }
    if (!s.hist.length) { s.hist.push(histItemFrom(s.cur)); changed = true; }
    if (!s.nextAt) { s.nextAt = now + delayFromCfg(s); changed = true; }
    if (s.auto && now >= s.nextAt) {
      const pct = s.cfg.autoPct;
      if (pct <= 0 || Math.random() * 100 >= pct) {
        s.nextAt = now + delayFromCfg(s);
        changed = true;
      } else {
        const p = makePerception(s.cur, 'auto', true, s.cfg);
        p.ts = now;
        const s2 = recordPerception(root, cid, p, now + delayFromCfg(s));
        return { root: root, s: s2, autoChanged: true };
      }
    }
    if (changed) saveRoot(root);
    return { root: root, s: s, autoChanged: false };
  }

  function senseLine(cur) {
    if (!cur) return '还没感觉到 TA…';
    if (cur.power === '消失') return '刚才似乎还在，现在暂时感觉不到了。';
    if (cur.dir === '无法判断') return '暂时判断不出方向，但你似乎感觉到，有谁在附近。';
    if (cur.dir === '身边') return 'TA 就在你身边，很近很安心。';
    const base = '你感觉到 TA ' + (DIR_PHRASE[cur.dir] || '在你的附近');
    if (cur.dist === '很近') return base + '，近得好像一伸手就能碰到。';
    if (cur.dist === '近') return base + '，就在附近不远。';
    if (cur.dist === '稍远') return base + '，隔着一小段距离。';
    if (cur.dist === '很远') return base + '，感觉有点远，但好像还在。';
    return base + '。';
  }
  function resultLines(p, cid) {
    const name = contactName(cid);
    if (p.power === '消失') return ['方位感知 · ' + name, '刚才似乎还在，现在已经感觉不到了。'];
    if (p.dir === '无法判断') {
      return ['方位感知 · ' + name, '？ 暂时无法判断方向。', '但你似乎感觉到，有谁在附近。'];
    }
    const d = DIR_MAP[p.dir];
    const arrow = d ? d.arrow : '';
    const lines = ['方位感知 · ' + name, (arrow ? arrow + ' ' : '') + p.dir + ' · ' + p.dist + ' · ' + p.power];
    if (p.touch) lines.push('……' + p.touch + '。');
    return lines;
  }
  function replyTextOf(p) {
    if (p.power === '消失') return '……好像突然感觉不到了。';
    if (p.dir === '无法判断') return '我好像躲在一个你看不到的地方。';
    if (p.dir === '身边') return '就在你身边呀，很近。';
    if (p.dir === '正前方') return '在你正前方，抬头就能看到。';
    const base = DIR_PHRASE[p.dir] || '在你附近';
    const tail = (p.dist && p.dist !== '无法判断') ? '，' + p.dist : '';
    return base + tail + '。';
  }

  /* ---------------- 聊天写入（问 TA 一声） ---------------- */
  function appendChatMessage(cid, from, text) {
    const C = contactsApi();
    if (!C || typeof C.chatDoc !== 'function' || typeof C.saveChatDoc !== 'function') return false;
    let doc = null;
    try { doc = C.chatDoc(cid); } catch (e) { doc = null; }
    if (!doc || typeof doc !== 'object') return false;
    if (!Array.isArray(doc.messages)) doc.messages = [];
    if (!doc.profile || typeof doc.profile !== 'object') doc.profile = { id: cid, name: contactName(cid), me: '我' };
    if (!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
    if (!doc.v) doc.v = 1;
    doc.messages.push({
      id: uid('cmp-'),
      from: from === 'me' ? 'me' : 'ta',
      kind: 'text',
      text: String(text == null ? '' : text),
      at: nowMs(),
      fav: false,
      taFav: 0
    });
    try { return C.saveChatDoc(cid, doc) !== false; } catch (e) { return false; }
  }

  /* ---------------- 北向指南针表盘 ---------------- */
  function ticksMarkup(innerMain, innerMajor, innerMinor, outer) {
    const C = 160;
    let ticks = '';
    for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const rad = deg * Math.PI / 180;
      const main = deg % 90 === 0;
      const major = deg % 45 === 0;
      const r1 = main ? innerMain : major ? innerMajor : innerMinor;
      const x1 = C + Math.sin(rad) * r1;
      const y1 = C - Math.cos(rad) * r1;
      const x2 = C + Math.sin(rad) * outer;
      const y2 = C - Math.cos(rad) * outer;
      ticks += '<line class="cmp-tick' + (main ? ' is-main' : major ? ' is-major' : '') +
        '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) +
        '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
    }
    return ticks;
  }
  const ROSE_TICKS = ticksMarkup(108, 116, 123, 131);
  const TA_TICKS = ticksMarkup(112, 118, 124, 131);
  const ROSE_LABELS_HTML = (function () {
    const labels = [
      ['北', 0, 'card', ' is-north'], ['东北', 45, 'ord', ''], ['东', 90, 'card', ''], ['东南', 135, 'ord', ''],
      ['南', 180, 'card', ''], ['西南', 225, 'ord', ''], ['西', 270, 'card', ''], ['西北', 315, 'ord', '']
    ];
    return labels.map(function (l) {
      const rad = l[1] * Math.PI / 180;
      const r = l[2] === 'card' ? 100 : 104;
      const x = 160 + Math.sin(rad) * r;
      const y = 160 - Math.cos(rad) * r;
      return '<text class="cmp-lbl ' + l[2] + l[3] + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
        '" text-anchor="middle" dy=".35em">' + l[0] + '</text>';
    }).join('');
  })();
  const TA_LABELS = DIR8.map(function (d) {
    const rad = d.angle * Math.PI / 180;
    return {
      k: d.k,
      x: 160 + Math.sin(rad) * 104,
      y: 160 - Math.cos(rad) * 104
    };
  });

  function roseSvg() {
    return '<svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">' +
      '<circle class="cmp-ring" cx="160" cy="160" r="136"/>' +
      '<g class="cmp-ticks">' + ROSE_TICKS + '</g>' +
      ROSE_LABELS_HTML +
      '<polygon class="cmp-needle-n" points="160,78 174,160 146,160"/>' +
      '<polygon class="cmp-needle-s" points="160,242 146,160 174,160"/>' +
      '<circle class="cmp-hub" cx="160" cy="160" r="10"/>' +
      '<circle class="cmp-hub-dot" cx="160" cy="160" r="3.2"/>' +
      '</svg>';
  }

  /* ---------------- TA 方位表盘 ---------------- */
  function taDialSvg(cur, needleFrom) {
    const activeDir = (cur && cur.power !== '消失' && DIR_MAP[cur.dir]) ? cur.dir : '';
    let mark = '';
    let labels = '';
    const onCls = 'cmp-lbl ta-lbl is-on';
    TA_LABELS.forEach(function (l) {
      const on = l.k === activeDir;
      if (on) {
        mark += '<ellipse class="cmp-ta-label-on" cx="' + l.x.toFixed(1) + '" cy="' + l.y.toFixed(1) + '" rx="20" ry="11"/>';
      }
      labels += '<text class="' + (on ? onCls : 'cmp-lbl ta-lbl') + '" x="' + l.x.toFixed(1) + '" y="' + l.y.toFixed(1) +
        '" text-anchor="middle" dy=".35em">' + l.k + '</text>';
    });
    let arc = '';
    let needle = '';
    if (activeDir) {
      const angle = DIR_MAP[activeDir].angle;
      const R = 142;
      const a0 = (angle - 16) * Math.PI / 180;
      const a1 = (angle + 16) * Math.PI / 180;
      const x0 = 160 + Math.sin(a0) * R;
      const y0 = 160 - Math.cos(a0) * R;
      const x1 = 160 + Math.sin(a1) * R;
      const y1 = 160 - Math.cos(a1) * R;
      arc = '<path class="cmp-ta-arc" d="M' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
        ' A' + R + ' ' + R + ' 0 0 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + '"/>';
      let to = angle;
      let animCls = '';
      let animStyle = '';
      if (typeof needleFrom === 'number') {
        let delta = angle - normDeg(needleFrom);
        if (delta > 180) delta -= 360;
        else if (delta < -180) delta += 360;
        if (Math.abs(delta) > 0.5) {
          to = needleFrom + delta;
          animCls = ' is-anim';
          animStyle = '--from:' + needleFrom + 'deg;--to:' + to + 'deg;';
        }
      }
      needle = '<g class="cmp-ta-needle' + animCls + '" style="' + animStyle + 'transform:rotate(' + to + 'deg);transform-origin:160px 160px">' +
        '<g class="cmp-ta-wobble">' +
          '<polygon class="cmp-ta-needle-tip" points="160,96 169,160 151,160"/>' +
          '<polygon class="cmp-ta-needle-tail" points="160,192 154,160 166,160"/>' +
        '</g></g>';
    } else {
      needle = '<g class="cmp-ta-ghost" aria-hidden="true"><line x1="160" y1="160" x2="160" y2="96"/><circle cx="160" cy="96" r="4.5"/></g>';
    }
    return '<svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">' +
      '<circle class="cmp-ring" cx="160" cy="160" r="136"/>' +
      '<circle class="cmp-ring-in" cx="160" cy="160" r="116"/>' +
      '<circle class="cmp-ta-orbit" cx="160" cy="160" r="72"/>' +
      mark +
      '<g class="cmp-ticks">' + TA_TICKS + '</g>' +
      labels + arc + needle +
      '</svg>';
  }

  /* ---------------- 模板 ---------------- */
  function template() {
    const tabs = '<div class="cmp-tabs" role="tablist" aria-label="指南针模式">' +
      '<button type="button" class="cmp-tab on" role="tab" aria-selected="true" data-cmp-tab="ta">TA 方位</button>' +
      '<button type="button" class="cmp-tab" role="tab" aria-selected="false" data-cmp-tab="north">磁北</button>' +
      '</div>';
    const north =
      '<div class="cmp-view" id="cmp-view-north" data-cmp-view="north" hidden>' +
        '<section class="cmp-card cmp-main">' +
          '<div class="cmp-dial">' +
            '<span class="cmp-index" aria-hidden="true"><em>朝向</em><i></i></span>' +
            '<div class="cmp-face" id="cmp-face" role="img" aria-label="指南针表盘，当前朝向正北 0 度">' +
              '<div class="cmp-rose" id="cmp-rose">' + roseSvg() + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="cmp-readout" aria-live="polite">' +
            '<span class="cmp-dir" id="cmp-dir">北</span>' +
            '<span class="cmp-deg"><b id="cmp-deg">0</b><i>°</i></span>' +
          '</div>' +
          '<p class="cmp-sub" id="cmp-sub">等待方向传感器…</p>' +
          '<div class="cmp-enable" id="cmp-enable" hidden>' +
            '<p>点一下授权读取手机朝向，就能显示真实指南针。</p>' +
            '<button class="cmp-btn primary" type="button" data-cmp-enable>开启方向传感器</button>' +
          '</div>' +
          '<div class="cmp-manual" id="cmp-manual" hidden>' +
            '<div class="cmp-manual-head"><span>手动拨动方向</span><em>拖表盘或滑杆</em></div>' +
            '<input class="cmp-range" id="cmp-range" type="range" min="0" max="359" step="1" value="0" aria-label="手动拨动方向">' +
            '<div class="cmp-manual-acts">' +
              '<button class="cmp-btn" type="button" data-cmp-north>回到正北</button>' +
              '<button class="cmp-btn ghost" type="button" data-cmp-retry>重新检测传感器</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="cmp-card cmp-help">' +
          '<span class="cmp-kicker">怎么看</span>' +
          '<div class="cmp-steps">' +
            '<div><b>顶部小三角</b><em>手机正前方</em></div>' +
            '<div><b>红色针尖</b><em>指向磁北</em></div>' +
            '<div><b>0° 北 · 90° 东</b><em>180° 南 · 270° 西</em></div>' +
          '</div>' +
          '<p class="cmp-tip">手机平放、远离磁铁和金属时更准。方向只在当前页面计算，不上传、不写入本地存储。</p>' +
        '</section>' +
      '</div>';
    return '<div class="cmp-app" data-tab="ta" data-mode="checking">' +
      '<div class="cmp-head">' +
        '<div class="cmp-head-main">' +
          '<span class="cmp-kicker">COMPASS · 桌面第三页</span>' +
          '<h3>指南针</h3>' +
          '<p>查看 TA 相对你的方向，磁北看真实朝向。</p>' +
        '</div>' +
        '<span class="cmp-live" id="cmp-live"><i aria-hidden="true"></i><span id="cmp-live-text">模拟方位</span></span>' +
      '</div>' +
      tabs +
      '<div class="cmp-view" id="cmp-view-ta" data-cmp-view="ta"></div>' +
      north +
    '</div>';
  }

  /* ---------------- 状态 ---------------- */
  const state = {
    root: null, app: null, tab: 'ta', cid: '',
    live: null, liveText: null,
    /* 磁北 */
    face: null, rose: null, dir: null, deg: null, sub: null,
    enable: null, manual: null, range: null,
    heading: 0, shown: 0, target: 0, mode: 'checking',
    sensorSeen: false, absSeen: false, granted: false, sensorInit: false,
    timeout: 0, listening: false, drag: null,
    /* TA 方位 */
    busy: false, seekAnim: false, viewDate: '', resultByCid: {},
    folds: { cfg: false, help: false }, tlExpanded: {}, prevAngleByCid: {},
    autoTimer: 0, busyTimer: 0
  };
  const pendingAsk = Object.create(null);

  /* ---------------- 顶栏胶囊 ---------------- */
  function paintPill() {
    if (!state.live || !state.liveText) return;
    let cls = 'cmp-live';
    let label = '检测中';
    if (state.tab === 'ta') {
      cls += ' is-ta';
      label = '模拟方位';
    } else if (state.mode === 'live') {
      cls += ' is-live';
      label = '实时传感器';
    } else if (state.mode === 'manual') {
      cls += ' is-warn';
      label = '手动模式';
    } else if (state.mode === 'prompt') {
      cls += ' is-warn';
      label = '等待开启';
    }
    state.live.className = cls;
    state.liveText.textContent = label;
  }

  /* ---------------- 磁北 ---------------- */
  function setSub(text) { if (state.sub) state.sub.textContent = text || ''; }
  function setMode(mode) {
    state.mode = mode;
    if (state.app) state.app.dataset.mode = mode;
    if (state.enable) state.enable.hidden = mode !== 'prompt';
    if (state.manual) state.manual.hidden = mode !== 'manual';
    if (mode !== 'manual') state.drag = null;
    paintPill();
  }
  function paint(snap) {
    if (!state.app) return;
    const deg = normDeg(state.heading);
    const rounded = Math.round(deg) % 360;
    const name = dirName(rounded);
    if (state.rose) {
      if (snap) state.rose.classList.add('no-anim');
      state.rose.style.transform = 'rotate(' + (-state.shown).toFixed(2) + 'deg)';
      if (snap) {
        void state.rose.offsetWidth;
        state.rose.classList.remove('no-anim');
      }
    }
    if (state.dir) state.dir.textContent = name;
    if (state.deg) state.deg.textContent = String(rounded);
    if (state.range) state.range.value = String(rounded);
    if (state.face) state.face.setAttribute('aria-label', '指南针表盘，当前朝向' + name + ' ' + rounded + ' 度');
  }
  function setManualHeading(deg, snap) {
    const next = normDeg(deg);
    state.target = next;
    state.heading = next;
    state.shown = next;
    paint(snap !== false);
  }
  function stopListeners() {
    if (state.timeout) { clearTimeout(state.timeout); state.timeout = 0; }
    if (state.listening) {
      window.removeEventListener('deviceorientationabsolute', onOrient);
      window.removeEventListener('deviceorientation', onOrient);
    }
    state.listening = false;
  }
  function applySensorHeading(raw) {
    const next = normDeg(raw);
    if (!state.sensorSeen) {
      state.sensorSeen = true;
      if (state.timeout) { clearTimeout(state.timeout); state.timeout = 0; }
      setMode('live');
      setSub('实时方向 · 磁北（把手机平放更准）');
      state.target = next;
      state.heading = next;
      state.shown = next;
      paint(true);
      return;
    }
    let delta = next - normDeg(state.shown);
    if (delta > 180) delta -= 360;
    else if (delta < -180) delta += 360;
    state.shown += delta;
    state.target = next;
    state.heading = next;
    paint(false);
  }
  function onOrient(e) {
    if (!state.root) return;
    if (state.mode !== 'checking' && state.mode !== 'live') return;
    let heading = null;
    if (typeof e.webkitCompassHeading === 'number' && isFinite(e.webkitCompassHeading)) {
      heading = normDeg(e.webkitCompassHeading + screenAngle());
    } else if (typeof e.alpha === 'number' && isFinite(e.alpha)) {
      const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
      if (!absolute && state.absSeen) return;
      if (absolute) state.absSeen = true;
      heading = normDeg(360 - e.alpha + screenAngle());
    }
    if (heading == null) return;
    applySensorHeading(heading);
  }
  function enterManual(reason) {
    stopListeners();
    if (!state.root) return;
    setMode('manual');
    setSub(reason || '手动模式 · 拖动表盘或滑杆调整方向。');
    paint(true);
  }
  function listenAndWait() {
    stopListeners();
    state.sensorSeen = false;
    state.absSeen = false;
    setMode('checking');
    setSub('正在读取方向传感器…');
    state.listening = true;
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    state.timeout = setTimeout(function () {
      state.timeout = 0;
      if (!state.root || state.sensorSeen) return;
      stopListeners();
      enterManual('没有检测到方向传感器，已切换为手动模式。');
    }, 1800);
  }
  function startDetection() {
    stopListeners();
    const D = window.DeviceOrientationEvent;
    if (!D) { enterManual('本机没有方向传感器，已切换为手动模式。'); return; }
    if (typeof D.requestPermission === 'function' && !state.granted) {
      setMode('prompt');
      setSub('点一下「开启方向传感器」授权读取手机朝向。');
      return;
    }
    listenAndWait();
  }
  function askPermission() {
    const D = window.DeviceOrientationEvent;
    if (!D || typeof D.requestPermission !== 'function') { listenAndWait(); return; }
    setMode('checking');
    setSub('正在请求方向权限…');
    let p;
    try { p = D.requestPermission(); }
    catch (e) { enterManual('没有拿到方向权限，已切换为手动模式。'); return; }
    Promise.resolve(p).then(function (res) {
      if (!state.root) return;
      if (res === 'granted') { state.granted = true; listenAndWait(); }
      else enterManual('没有拿到方向权限，已切换为手动模式。');
    }, function () {
      if (!state.root) return;
      enterManual('没有拿到方向权限，已切换为手动模式。');
    });
  }
  function resumeSensor() {
    const D = window.DeviceOrientationEvent;
    if (!D) { enterManual('本机没有方向传感器，已切换为手动模式。'); return; }
    if (state.mode === 'manual' || state.mode === 'prompt') return;
    if (typeof D.requestPermission === 'function' && !state.granted) return;
    listenAndWait();
  }

  /* ---------------- TA 方位：渲染与交互 ---------------- */
  function timelineHtml(s) {
    const hist = s.hist || [];
    const days = uniqueDays(hist);
    const today = dayStr(nowMs());
    if (!state.viewDate || days.indexOf(state.viewDate) < 0) {
      state.viewDate = days.indexOf(today) >= 0 ? today : (days[0] || today);
    }
    const idx = days.indexOf(state.viewDate);
    const list = hist.filter(function (h) { return dayStr(h.ts) === state.viewDate; });
    const prevDisabled = idx >= days.length - 1;
    const nextDisabled = idx <= 0;
    const switchHtml = '<div class="cmp-tl-day-switch">' +
      '<button type="button" class="cmp-day-btn" data-cmp-day="prev"' + (prevDisabled ? ' disabled' : '') + ' aria-label="前一天">‹</button>' +
      '<span class="cmp-day-label">' + esc(dayLabel(state.viewDate)) + '</span>' +
      '<button type="button" class="cmp-day-btn" data-cmp-day="next"' + (nextDisabled ? ' disabled' : '') + ' aria-label="后一天">›</button>' +
      '</div>';
    let listHtml;
    if (list.length) {
      const now = nowMs();
      const key = curCid() + '|' + state.viewDate;
      const expanded = !!state.tlExpanded[key];
      const shown = expanded ? list : list.slice(0, 3);
      listHtml = '<div class="cmp-tl">' + shown.map(function (h, i) {
        const tag = TYPE_LABEL[h.type] || '方位';
        const autoTag = h.auto ? '<i class="cmp-tl-tag is-auto">TA 自动</i>' : '';
        const fresh = (now - Number(h.ts || 0) < 5 * 60000) ? '<i class="cmp-tl-tag is-now">刚刚</i>' : '';
        return '<div class="cmp-tl-item' + (i === 0 ? ' is-first' : '') + '">' +
          '<span class="cmp-tl-time">' + esc(fmtT(h.ts)) + '</span>' +
          '<i class="cmp-tl-dot" aria-hidden="true"></i>' +
          '<div class="cmp-tl-main"><span class="cmp-tl-text">' + esc(h.text || '') + '</span>' +
            '<span class="cmp-tl-meta"><i class="cmp-tl-tag' + (h.type === 'ask' ? ' is-ask' : h.type === 'auto' ? ' is-auto' : '') + '">' + esc(tag) + '</i>' + autoTag + fresh + '</span>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>' +
        (list.length > 3 ? '<button type="button" class="cmp-tl-more" data-cmp-tl-more>' + (expanded ? '收起' : '展开全部 ' + list.length + ' 条') + '</button>' : '');
    } else {
      listHtml = '<div class="cmp-tl-empty">这天没有位置记录</div>';
    }
    return { switchHtml: switchHtml, listHtml: listHtml, count: list.length };
  }

  function updateTimelineDom(s) {
    if (!state.root) return;
    const tl = timelineHtml(s);
    const sw = state.root.querySelector('#cmp-tl-switch');
    if (sw) sw.innerHTML = tl.switchHtml;
    const ls = state.root.querySelector('#cmp-tl-list');
    if (ls) ls.innerHTML = tl.listHtml;
    const ct = state.root.querySelector('#cmp-tl-count');
    if (ct) ct.textContent = tl.count ? '· ' + tl.count : '';
  }

  function syncButtons() {
    if (!state.root) return;
    const pbtn = state.root.querySelector('#cmp-perceive-btn');
    if (pbtn) {
      pbtn.classList.toggle('is-busy', state.busy);
      if (state.busy) pbtn.setAttribute('disabled', '');
      else pbtn.removeAttribute('disabled');
      const lab = pbtn.querySelector('[data-cmp-perceive-label]');
      if (lab) lab.textContent = state.busy ? '感知中…' : '感知一下';
    }
    const abtn = state.root.querySelector('#cmp-ask-btn');
    if (abtn) {
      const asking = !!pendingAsk[curCid()];
      abtn.classList.toggle('is-busy', asking);
      if (asking) abtn.setAttribute('disabled', '');
      else abtn.removeAttribute('disabled');
      const lab = abtn.querySelector('[data-cmp-ask-label]');
      if (lab) lab.textContent = asking ? '等 TA 回位置…' : '问 TA 在哪';
    }
    const face = state.root.querySelector('#cmp-ta-face');
    if (face && !state.seekAnim) face.classList.remove('is-seeking');
  }

  function updateAutoStatusDom(s) {
    if (!state.root) return;
    const st = state.root.querySelector('#cmp-auto-status');
    if (st) st.textContent = autoStatusText(s);
  }
  function syncCfgInputs(s) {
    if (!state.root) return;
    state.root.querySelectorAll('[data-cmp-cfg]').forEach(function (inp) {
      const k = inp.getAttribute('data-cmp-cfg');
      if (!k || !Object.prototype.hasOwnProperty.call(s.cfg, k)) return;
      inp.value = (k === 'autoMin' || k === 'autoMax') ? fmtHours(s.cfg[k]) : String(s.cfg[k]);
    });
    const sm = state.root.querySelector('#cmp-cfg-summary');
    if (sm) sm.textContent = cfgSummaryText(s);
  }
  function saveCfgField(el) {
    if (!state.root || !el) return;
    const cid = curCid();
    const root = loadRoot();
    const s = ensureContactState(root, cid);
    const key = el.getAttribute('data-cmp-cfg');
    if (!key || !Object.prototype.hasOwnProperty.call(DEFAULT_CFG, key)) return;
    const before = s.cfg;
    const next = Object.assign({}, before);
    const raw = Number(el.value);
    const hasVal = el.value !== '' && isFinite(raw);
    if (key === 'autoMin' || key === 'autoMax') {
      const val = hasVal ? Math.round(clampNum(raw, 0.5, 48, before[key]) * 10) / 10 : before[key];
      next[key] = val;
      if (next.autoMax < next.autoMin) {
        if (key === 'autoMin') next.autoMax = next.autoMin;
        else next.autoMin = next.autoMax;
      }
    } else {
      next[key] = hasVal ? Math.round(clampNum(raw, 0, 100, before[key])) : before[key];
      if (key === 'unknownPct' && next.unknownPct + next.nearPct > 100) next.nearPct = 100 - next.unknownPct;
      if (key === 'nearPct' && next.unknownPct + next.nearPct > 100) next.unknownPct = 100 - next.nearPct;
    }
    const timeChanged = next.autoMin !== before.autoMin || next.autoMax !== before.autoMax;
    s.cfg = normalizeCfg(next);
    if (timeChanged) s.nextAt = nowMs() + delayFromCfg(s);
    saveRoot(root);
    syncCfgInputs(s);
    updateAutoStatusDom(s);
    scheduleAuto();
    if (H.toast) H.toast('模拟参数已保存');
  }

  function renderTa() {
    if (!state.root) return;
    const mount = state.root.querySelector('#cmp-view-ta');
    if (!mount) return;
    const cid = curCid();
    state.cid = cid;
    const data = ensureCurrent(cid);
    const s = data.s;
    const cur = s.cur || makeInitialPerception(s.cfg);
    if (data.autoChanged) {
      delete state.resultByCid[cid];
      state.viewDate = dayStr(cur.ts || nowMs());
      if (H.toast) H.toast('你感觉到 TA 换了位置：' + (s.cur && s.cur.text ? s.cur.text : ''));
    }
    const list = contactList();
    const viewList = list.length ? list : [{ id: cid }];
    const chips = '<div class="cmp-contacts" role="group" aria-label="选择联系人">' +
      '<span class="cmp-contacts-k">正在看</span>' +
      viewList.map(function (c) {
        if (!c || !c.id) return '';
        const n = contactName(c.id);
        const av = contactAvatar(c.id);
        const avHtml = av ? '<img src="' + esc(av) + '" alt="">' : '<i>' + esc(String(n || 'TA').slice(0, 1) || 'T') + '</i>';
        return '<button type="button" class="cmp-chip' + (c.id === cid ? ' on' : '') + '" data-cmp-cid="' + esc(c.id) + '">' +
          avHtml + '<span>' + esc(n) + '</span></button>';
      }).join('') +
      '</div>';

    const name = contactName(cid);
    const ava = contactAvatar(cid);
    const initial = esc(String(name || 'TA').slice(0, 1) || 'T');
    const gone = cur.power === '消失';
    const unknown = cur.dir === '无法判断';
    const activeDir = (!gone && DIR_MAP[cur.dir]) ? cur.dir : '';
    const dirText = gone ? '暂时消失' : (cur.dir || '无法判断');
    const arrow = activeDir ? DIR_MAP[activeDir].arrow : '';
    const stateCls = gone ? ' is-gone' : (unknown ? ' is-unknown' : ' is-present');
    const pinCls = (gone || unknown) ? ' is-hidden' : (cur.dir === '身边' ? ' is-near' : '');
    let pinStyle = '';
    if (pinCls !== ' is-hidden') {
      let angle = 0, radius = 20;
      if (cur.dir === '身边') { angle = 0; radius = 14.5; }
      else if (DIR_MAP[cur.dir]) angle = DIR_MAP[cur.dir].angle;
      const rad = angle * Math.PI / 180;
      pinStyle = 'left:' + (50 + Math.sin(rad) * radius).toFixed(2) + '%;top:' + (50 - Math.cos(rad) * radius).toFixed(2) + '%';
    }
    const pin = '<div class="cmp-ta-pin' + pinCls + '" id="cmp-ta-pin" style="' + pinStyle + '" aria-hidden="true">' +
      (ava ? '<img src="' + esc(ava) + '" alt="">' : '<span>' + initial + '</span>') +
      '</div>';

    const res = state.resultByCid[cid];
    const resultHtml = res ? '<div class="cmp-ta-result" aria-live="polite">' +
      res.map(function (line, i) {
        return '<p' + (i === 0 ? ' class="cmp-res-head"' : '') + '>' + esc(line) + '</p>';
      }).join('') + '</div>' : '';

    const asking = !!pendingAsk[cid];
    const tl = timelineHtml(s);
    const perceiveLabel = state.busy ? '感知中…' : '感知一下';
    const askLabel = asking ? '等 TA 回位置…' : '问 TA 在哪';
    const newAngle = activeDir ? DIR_MAP[activeDir].angle : null;
    const prevAngle = state.prevAngleByCid[cid];
    let needleFrom = null;
    if (newAngle != null && typeof prevAngle === 'number' && Math.abs(newAngle - normDeg(prevAngle)) > 0.5) {
      needleFrom = prevAngle;
    }
    if (newAngle != null) state.prevAngleByCid[cid] = newAngle;
    const cfgOpen = !!state.folds.cfg;
    const helpOpen = !!state.folds.help;

    mount.innerHTML = chips +
      '<section class="cmp-card cmp-main cmp-ta-card' + stateCls + '">' +
        '<div class="cmp-sense-box">' +
          '<div class="cmp-sense-head"><span class="cmp-sense-dot" aria-hidden="true"></span><span>你感觉到的</span></div>' +
          '<div class="cmp-sense-text">' + esc(senseLine(cur)) + '</div>' +
        '</div>' +
        '<div class="cmp-ta-dial">' +
          '<div class="cmp-ta-face' + (state.seekAnim ? ' is-seeking' : '') + '" id="cmp-ta-face" role="img" aria-label="' +
            esc(name + ' 的方位：' + dirText + '，距离感 ' + cur.dist + '，感知强度 ' + cur.power) + '">' +
            '<div class="cmp-ta-rose">' + taDialSvg(cur, needleFrom) + '</div>' +
            '<div class="cmp-ta-me" aria-hidden="true">你</div>' +
            pin +
          '</div>' +
        '</div>' +
        '<div class="cmp-ta-readout" aria-live="polite">' +
          '<div class="cmp-ta-dir">' + (arrow ? '<i aria-hidden="true">' + arrow + '</i>' : '') + '<b>' + esc(dirText) + '</b></div>' +
          '<div class="cmp-ta-meta">' +
            '<span class="cmp-meta-pill">距离感 <b>' + esc(cur.dist || '无法判断') + '</b></span>' +
            '<span class="cmp-meta-pill">感知 <b>' + esc(cur.power || '若有若无') + '</b></span>' +
            '<span class="cmp-meta-pill">更新 <b>' + esc(fmtT(cur.ts)) + '</b></span>' +
          '</div>' +
        '</div>' +
        '<div class="cmp-ta-acts">' +
          '<button type="button" id="cmp-perceive-btn" class="cmp-btn primary' + (state.busy ? ' is-busy' : '') + '" data-cmp-perceive' + (state.busy ? ' disabled' : '') + '>' +
            '<svg class="cmp-btn-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l1.7 5.2 5.2 1.7-5.2 1.7L12 16.6l-1.7-5.2-5.2-1.7 5.2-1.7z"/><path d="M18.3 15.4l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>' +
            '<span data-cmp-perceive-label>' + perceiveLabel + '</span>' +
          '</button>' +
          '<button type="button" id="cmp-ask-btn" class="cmp-btn ghost' + (asking ? ' is-busy' : '') + '" data-cmp-ask' + (asking ? ' disabled' : '') + '>' +
            '<svg class="cmp-btn-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6h15v9.5h-7.2L8 19v-3.5H4.5z"/><path d="M8.5 10.5h7"/></svg>' +
            '<span data-cmp-ask-label>' + askLabel + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="cmp-auto-row">' +
          '<div class="cmp-auto-main"><b>TA 自动换位</b><em id="cmp-auto-status">' + esc(autoStatusText(s)) + '</em></div>' +
          '<button type="button" id="cmp-auto-switch" class="cmp-switch' + (s.auto ? ' on' : '') + '" data-cmp-auto aria-pressed="' + (s.auto ? 'true' : 'false') + '" aria-label="TA 自动换位"><i></i></button>' +
        '</div>' +
        resultHtml +
      '</section>' +
      cfgCardHtml(s, cfgOpen) +
      '<section class="cmp-card cmp-tl-card">' +
        '<div class="cmp-tl-head">' +
          '<span class="cmp-tl-title">位置时间线<em id="cmp-tl-count">' + (tl.count ? '· ' + tl.count : '') + '</em></span>' +
          '<div id="cmp-tl-switch">' + tl.switchHtml + '</div>' +
        '</div>' +
        '<div id="cmp-tl-list">' + tl.listHtml + '</div>' +
      '</section>' +
      '<section class="cmp-card cmp-help cmp-fold-card' + (helpOpen ? ' is-open' : '') + '">' +
        '<button type="button" class="cmp-fold-head" data-cmp-fold="help" aria-expanded="' + (helpOpen ? 'true' : 'false') + '">' +
          '<span class="cmp-tl-title">怎么看</span>' +
          '<span class="cmp-fold-hint">指针 / 距离感 / 感知强度</span>' +
          foldArrowSvg() +
        '</button>' +
        '<div class="cmp-fold-body"' + (helpOpen ? '' : ' hidden') + '>' +
          '<div class="cmp-steps">' +
            '<div><b>指针方向</b><em>TA 相对你的方向</em></div>' +
            '<div><b>距离感</b><em>很近 / 近 / 稍远 / 很远</em></div>' +
            '<div><b>感知强度</b><em>明显 / 微弱 / 若有若无</em></div>' +
          '</div>' +
          '<p class="cmp-tip">这是模拟方位：不接 GPS、不读取真实位置，也不会上传。每位联系人各自保存自己的方位、时间线与模拟参数。</p>' +
        '</div>' +
      '</section>';
  }

  function curCid() {
    if (state.cid && contactExists(state.cid)) return state.cid;
    return activeCid();
  }
  function selectCid(id) {
    if (!contactExists(id)) return;
    state.cid = id;
    state.viewDate = '';
    renderTa();
    scheduleAuto();
  }

  function perceive() {
    const cid = curCid();
    if (state.busy) return;
    state.busy = true;
    state.seekAnim = true;
    const root = loadRoot();
    const s = ensureContactState(root, cid);
    const p = makePerception(s.cur, 'sense', false, s.cfg);
    if (p.power !== '消失' && p.dir !== '无法判断' && Math.random() * 100 < s.cfg.touchPct) {
      p.touch = pick(TOUCHES);
    }
    p.ts = nowMs();
    const nextAt = s.nextAt && s.nextAt > p.ts ? s.nextAt : p.ts + delayFromCfg(s);
    recordPerception(root, cid, p, nextAt);
    state.resultByCid[cid] = resultLines(p, cid);
    state.viewDate = dayStr(p.ts);
    renderTa();
    scheduleAuto();
    clearTimeout(state.busyTimer);
    state.busyTimer = setTimeout(function () {
      state.busyTimer = 0;
      state.busy = false;
      state.seekAnim = false;
      syncButtons();
    }, 900);
  }

  function askWhere() {
    const cid = curCid();
    if (pendingAsk[cid]) return;
    if (!appendChatMessage(cid, 'me', '你在哪？')) {
      if (H.toast) H.toast('聊天还没准备好，稍后再试');
      return;
    }
    const entry = {};
    entry.timer = setTimeout(function () {
      delete pendingAsk[cid];
      const root = loadRoot();
      const s = ensureContactState(root, cid);
      const p = makePerception(s.cur, 'ask', false, s.cfg);
      p.ts = nowMs();
      const nextAt = s.nextAt && s.nextAt > p.ts ? s.nextAt : p.ts + delayFromCfg(s);
      recordPerception(root, cid, p, nextAt);
      appendChatMessage(cid, 'ta', replyTextOf(p));
      state.resultByCid[cid] = resultLines(p, cid);
      state.viewDate = dayStr(p.ts);
      if (state.root && curCid() === cid) {
        if (state.tab === 'ta') renderTa();
        else syncButtons();
        scheduleAuto();
      }
    }, 1400 + Math.random() * 1400);
    pendingAsk[cid] = entry;
    if (H.toast) H.toast('已问 TA 一声，等 TA 回位置…');
    syncButtons();
  }

  function toggleAuto() {
    const cid = curCid();
    const root = loadRoot();
    const s = ensureContactState(root, cid);
    s.auto = !s.auto;
    if (s.auto) {
      const now = nowMs();
      if (!s.nextAt || s.nextAt < now) s.nextAt = now + delayFromCfg(s);
    }
    saveRoot(root);
    if (H.toast) H.toast(s.auto ? '已开启 TA 自动换位' : '已关闭 TA 自动换位');
    if (state.root) {
      const sw = state.root.querySelector('#cmp-auto-switch');
      if (sw) {
        sw.classList.toggle('on', s.auto);
        sw.setAttribute('aria-pressed', s.auto ? 'true' : 'false');
      }
      updateAutoStatusDom(s);
    }
    scheduleAuto();
  }

  function scheduleAuto() {
    if (state.autoTimer) { clearTimeout(state.autoTimer); state.autoTimer = 0; }
    if (!state.root) return;
    const cid = curCid();
    const root = loadRoot();
    const s = ensureContactState(root, cid);
    if (!s.auto) return;
    const now = nowMs();
    if (!s.nextAt) { s.nextAt = now + delayFromCfg(s); saveRoot(root); }
    const wait = Math.max(1000, Math.min(2147483000, s.nextAt - now));
    state.autoTimer = setTimeout(function () {
      state.autoTimer = 0;
      if (!state.root) return;
      const c2 = curCid();
      const r2 = loadRoot();
      const s2 = ensureContactState(r2, c2);
      if (!s2.auto) return;
      if (nowMs() < s2.nextAt) { scheduleAuto(); return; }
      const pct = s2.cfg.autoPct;
      if (pct <= 0 || Math.random() * 100 >= pct) {
        s2.nextAt = nowMs() + delayFromCfg(s2);
        saveRoot(r2);
        if (state.root && state.tab === 'ta' && curCid() === c2) updateAutoStatusDom(s2);
        scheduleAuto();
        return;
      }
      const p = makePerception(s2.cur, 'auto', true, s2.cfg);
      p.ts = nowMs();
      const s3 = recordPerception(r2, c2, p, p.ts + delayFromCfg(s2));
      delete state.resultByCid[c2];
      state.viewDate = dayStr(p.ts);
      if (state.root) {
        if (state.tab === 'ta' && curCid() === c2) {
          if (H.toast) H.toast('你感觉到 TA 换了位置：' + (s3.cur && s3.cur.text ? s3.cur.text : ''));
          renderTa();
        }
      }
      scheduleAuto();
    }, wait);
  }

  /* ---------------- 页签与事件 ---------------- */
  function setTab(tab) {
    const next = tab === 'north' ? 'north' : 'ta';
    state.tab = next;
    if (state.app) state.app.dataset.tab = next;
    if (state.root) {
      state.root.querySelectorAll('[data-cmp-tab]').forEach(function (b) {
        const on = b.getAttribute('data-cmp-tab') === next;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const taView = state.root.querySelector('#cmp-view-ta');
      const northView = state.root.querySelector('#cmp-view-north');
      if (taView) taView.hidden = next !== 'ta';
      if (northView) northView.hidden = next !== 'north';
    }
    paintPill();
    if (next === 'north') {
      if (state.autoTimer) { clearTimeout(state.autoTimer); state.autoTimer = 0; }
      if (!state.sensorInit) { state.sensorInit = true; startDetection(); }
      else resumeSensor();
    } else {
      stopListeners();
      renderTa();
      scheduleAuto();
    }
  }

  function bindEvents() {
    const root = state.root;
    root.onclick = function (e) {
      const t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.hasAttribute('data-cmp-tab')) { setTab(t.getAttribute('data-cmp-tab')); return; }
      if (t.hasAttribute('data-cmp-fold')) {
        const k = t.getAttribute('data-cmp-fold');
        const card = t.closest ? t.closest('.cmp-cfg-card, .cmp-help') : null;
        state.folds[k] = !state.folds[k];
        if (card) {
          card.classList.toggle('is-open', state.folds[k]);
          const body = card.querySelector('.cmp-fold-body');
          if (body) body.hidden = !state.folds[k];
        }
        t.setAttribute('aria-expanded', state.folds[k] ? 'true' : 'false');
        return;
      }
      if (t.hasAttribute('data-cmp-tl-more')) {
        const key = curCid() + '|' + state.viewDate;
        state.tlExpanded[key] = !state.tlExpanded[key];
        updateTimelineDom(ensureCurrent(curCid()).s);
        return;
      }
      if (t.hasAttribute('data-cmp-cid')) { selectCid(t.getAttribute('data-cmp-cid')); return; }
      if (t.hasAttribute('data-cmp-perceive')) { perceive(); return; }
      if (t.hasAttribute('data-cmp-ask')) { askWhere(); return; }
      if (t.hasAttribute('data-cmp-auto')) { toggleAuto(); return; }
      if (t.hasAttribute('data-cmp-day')) {
        const s = ensureCurrent(curCid()).s;
        const days = uniqueDays(s.hist);
        const idx = days.indexOf(state.viewDate);
        const dir = t.getAttribute('data-cmp-day');
        if (dir === 'prev' && idx < days.length - 1) state.viewDate = days[idx + 1];
        else if (dir === 'next' && idx > 0) state.viewDate = days[idx - 1];
        updateTimelineDom(s);
        return;
      }
      if (t.hasAttribute('data-cmp-enable')) { askPermission(); return; }
      if (t.hasAttribute('data-cmp-retry')) { startDetection(); return; }
      if (t.hasAttribute('data-cmp-north')) { setManualHeading(0, true); return; }
    };
    root.onchange = function (e) {
      const inp = e.target && e.target.closest ? e.target.closest('[data-cmp-cfg]') : null;
      if (inp) saveCfgField(inp);
    };
    if (state.range) {
      state.range.oninput = function () {
        if (state.mode !== 'manual') return;
        setManualHeading(Number(state.range.value), false);
      };
    }
    if (state.face) {
      state.face.onpointerdown = function (e) {
        if (state.mode !== 'manual') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        state.drag = { id: e.pointerId, x: e.clientX, h: state.heading };
        try { state.face.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      };
      state.face.onpointermove = function (e) {
        const d = state.drag;
        if (!d || d.id !== e.pointerId) return;
        setManualHeading(d.h - (e.clientX - d.x) * 0.65, true);
      };
      const endDrag = function (e) {
        if (!state.drag || state.drag.id !== e.pointerId) return;
        state.drag = null;
        try { state.face.releasePointerCapture(e.pointerId); } catch (err) {}
      };
      state.face.onpointerup = endDrag;
      state.face.onpointercancel = endDrag;
    }
  }

  /* ---------------- 后台自动换位：不打开指南针也按 nextAt 更新 ----------------
     原来 autoTimer 只在面板打开时挂，关掉面板自动换位就停，下次打开才按旧 nextAt 补一次。
     这里给已开启自动换位的联系人挂常驻调度，面板关闭 / 页面隐藏冻结后回来都会按时间线补算。 */
  let cmdBgTimer = 0;
  function cmpBgCids() {
    const ids = [];
    contactList().forEach(function (c) { if (c && c.id && ids.indexOf(String(c.id)) < 0) ids.push(String(c.id)); });
    if (!ids.length) { try { ids.push(activeCid()); } catch (e) {} }
    return ids;
  }
  function cmpNextDue() {
    const root = loadRoot();
    let due = 0;
    cmpBgCids().forEach(function (cid) {
      const s = root.byContact && root.byContact[cid];
      if (!s || !s.auto || !s.nextAt) return;
      const t = Number(s.nextAt) || 0;
      if (t > 0 && (!due || t < due)) due = t;
    });
    return due;
  }
  function cmpPanelVisible() { return !!(state.root && typeof document !== 'undefined' && !document.hidden); }
  function cmpAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('compass')); } catch (e) { return false; } }
  function scheduleCmpBg(soon) {
    if (cmdBgTimer) { clearTimeout(cmdBgTimer); cmdBgTimer = 0; }
    if (cmpAppOff() || cmpPanelVisible()) return; // 面板可见时由 scheduleAuto 负责
    const due = cmpNextDue();
    if (!due) return;
    const now = nowMs();
    let wait = Math.max(1000, due - now);
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 150);
    cmdBgTimer = setTimeout(function () {
      cmdBgTimer = 0;
      cmpBgRun();
    }, wait);
  }
  function cmpBgRun() {
    if (!H) return;
    if (cmpAppOff() || cmpPanelVisible()) { scheduleCmpBg(); return; }
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('compass', cmpBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleCmpBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    cmpBgRunLocked();
  }
  function cmpBgRunLocked() {
    const root = loadRoot();
    let changed = false;
    const now = nowMs();
    cmpBgCids().forEach(function (cid) {
      const s = ensureContactState(root, cid);
      if (!s.auto) return;
      if (!s.nextAt) { s.nextAt = now + delayFromCfg(s); changed = true; return; }
      if (now < s.nextAt) return;
      const pct = s.cfg && s.cfg.autoPct;
      if (!(pct > 0) || Math.random() * 100 >= pct) {
        s.nextAt = now + delayFromCfg(s);
        changed = true;
        return;
      }
      const p = makePerception(s.cur, 'auto', true, s.cfg);
      p.ts = now;
      recordPerception(root, cid, p, now + delayFromCfg(s));
      changed = true;
    });
    if (changed) saveRoot(root);
    scheduleCmpBg();
  }

  /* ---------------- 面板生命周期 ---------------- */
  function stop() {
    stopListeners();
    if (state.autoTimer) { clearTimeout(state.autoTimer); state.autoTimer = 0; }
    if (state.busyTimer) { clearTimeout(state.busyTimer); state.busyTimer = 0; }
    state.drag = null;
    state.busy = false;
    state.seekAnim = false;
    const root = state.root;
    if (root) {
      root.onclick = null;
      root.oninput = null;
      root.onchange = null;
    }
    state.root = null;
    state.app = state.face = state.rose = state.dir = state.deg = state.sub = null;
    state.live = state.liveText = state.enable = state.manual = state.range = null;
    try { scheduleCmpBg(); } catch (e) {}
  }

  function build(root) {
    stop();
    state.root = root;
    state.tab = 'ta';
    state.live = null;
    state.heading = 0;
    state.shown = 0;
    state.target = 0;
    state.sensorSeen = false;
    state.absSeen = false;
    state.sensorInit = false;
    state.busy = false;
    state.seekAnim = false;
    state.viewDate = '';
    state.resultByCid = {};
    state.folds = { cfg: false, help: false };
    state.tlExpanded = {};
    state.prevAngleByCid = {};
    state.drag = null;
    /* 每次重新打开指南针都跟随当前联系人，不沿用上次在页内切过的那一位 */
    state.cid = activeCid();
    root.innerHTML = template();
    state.app = root.querySelector('.cmp-app');
    state.live = root.querySelector('#cmp-live');
    state.liveText = root.querySelector('#cmp-live-text');
    state.face = root.querySelector('#cmp-face');
    state.rose = root.querySelector('#cmp-rose');
    state.dir = root.querySelector('#cmp-dir');
    state.deg = root.querySelector('#cmp-deg');
    state.sub = root.querySelector('#cmp-sub');
    state.enable = root.querySelector('#cmp-enable');
    state.manual = root.querySelector('#cmp-manual');
    state.range = root.querySelector('#cmp-range');
    bindEvents();
    setMode('checking');
    paint(true);
    renderTa();
    scheduleAuto();
  }

  /* 后台自动换位：脚本预热后就开始跑，不依赖面板打开；回前台 / 切页面 / 刷新后补算 */
  try { scheduleCmpBg(); } catch (e) {}
  setTimeout(function () { try { cmpBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || cmpPanelVisible()) return;
    try { cmpBgRun(); } catch (e) {}
  });
  window.addEventListener('focus', function () {
    if (cmpPanelVisible()) return;
    try { cmpBgRun(); } catch (e) {}
  });
  window.addEventListener('pageshow', function () {
    if (cmpPanelVisible()) return;
    try { cmpBgRun(); } catch (e) {}
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== COMPASS_KEY || cmpPanelVisible()) return;
    try { scheduleCmpBg(true); } catch (err) {}
  });
  window.addEventListener('yanio:panel-close', function () {
    try { scheduleCmpBg(true); } catch (err) {}
  });

  H.register('compass', { title: '指南针', build: build });

  window.addEventListener('yanio:panel-close', stop);
  window.addEventListener('pagehide', stop);
  window.addEventListener('yanio:contact-switched', function () {
    if (!state.root) return;
    state.cid = activeCid();
    state.viewDate = '';
    if (state.tab === 'ta') renderTa();
    scheduleAuto();
  });
  window.addEventListener('yanio:contacts-changed', function (e) {
    if (!state.root) return;
    const d = e && e.detail;
    if (d && d.reason === 'chat') return;
    const cid = curCid();
    if (state.cid !== cid) { state.cid = cid; state.viewDate = ''; }
    if (state.tab === 'ta') renderTa();
    scheduleAuto();
  });
  document.addEventListener('visibilitychange', function () {
    if (!state.root) return;
    if (document.hidden) {
      if (state.autoTimer) { clearTimeout(state.autoTimer); state.autoTimer = 0; }
      if (state.tab === 'north') stopListeners();
      return;
    }
    if (state.tab === 'ta') { renderTa(); scheduleAuto(); }
    else resumeSensor();
  });
})();
