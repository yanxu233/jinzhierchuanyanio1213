/* yanio · 全站记录/历史列表共用：时间段折叠 + 多条件精确搜索
   - 时间段：今天 / 近 7 天 / 本月 / 更早；展开后内部按日期分组
   - 搜索：空格并列（AND）、"精确短语"、-排除词；大小写不敏感
   - 只读/内存状态，不新增存储键；所有文本先转义再高亮，避免 XSS */
(function () {
  "use strict";
  var Y = window.Y = window.Y || {};
  var U = Y.util || {};
  function esc(s) {
    if (typeof U.esc === "function") return U.esc(s);
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function dayKey(ts) {
    if (typeof U.dayKey === "function") return U.dayKey(ts);
    var d = new Date(Number(ts) || 0);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function dayNum(ts) {
    var d = new Date(Number(ts) || 0);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }
  function startOfDay(ts) {
    var d = new Date(Number(ts) || 0);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function endOfDay(ts) {
    var d = new Date(Number(ts) || 0);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
  }
  function parseDateInput(v) {
    var s = String(v == null ? "" : v).trim();
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), day = Number(m[3]);
    var d = new Date(y, mo - 1, day);
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d.getTime();
  }
  function dateBounds(from, to) {
    var a = parseDateInput(from);
    var b = parseDateInput(to);
    return {
      from: a == null ? null : a,
      to: b == null ? null : endOfDay(b)
    };
  }

  var PERIODS = [
    { key: "today", label: "今天" },
    { key: "week", label: "近 7 天" },
    { key: "month", label: "本月" },
    { key: "older", label: "更早" }
  ];
  var PERIOD_KEYS = ["today", "week", "month", "older"];
  var DEFAULT_OPEN = { today: true, week: true, month: false, older: false };
  function periodKey(ts, now) {
    now = now == null ? Date.now() : now;
    var n = dayNum(now), t = dayNum(ts);
    var diff = n - t;
    if (diff <= 0) return "today";
    if (diff <= 7) return "week";
    var d = new Date(Number(ts) || 0), nn = new Date(now);
    if (d.getFullYear() === nn.getFullYear() && d.getMonth() === nn.getMonth()) return "month";
    return "older";
  }
  function periodLabel(key) {
    for (var i = 0; i < PERIODS.length; i++) if (PERIODS[i].key === key) return PERIODS[i].label;
    return "更早";
  }
  function dayLabel(ts, now) {
    now = now == null ? Date.now() : now;
    var diff = dayNum(now) - dayNum(ts);
    if (diff <= 0) return "今天";
    if (diff === 1) return "昨天";
    if (diff === 2) return "前天";
    var d = new Date(Number(ts) || 0), nn = new Date(now);
    if (d.getFullYear() === nn.getFullYear()) {
      return (d.getMonth() + 1) + "月" + d.getDate() + "日 · 周" + "日一二三四五六".charAt(d.getDay());
    }
    return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日";
  }

  /* ---------------- 查询解析 ---------------- */
  function parseQuery(raw) {
    var s = String(raw == null ? "" : raw);
    var tokens = [], i = 0, n = s.length;
    while (i < n) {
      while (i < n && /\s/.test(s.charAt(i))) i++;
      if (i >= n) break;
      var neg = false;
      if (s.charAt(i) === "-" && i + 1 < n && !/\s/.test(s.charAt(i + 1))) {
        neg = true;
        i++;
      }
      if (s.charAt(i) === '"') {
        i++;
        var st = i;
        while (i < n && s.charAt(i) !== '"') i++;
        var text = s.slice(st, i).trim();
        if (i < n && s.charAt(i) === '"') i++;
        if (text) tokens.push({ text: text.toLowerCase(), raw: text, neg: neg, exact: true });
      } else {
        var start = i;
        while (i < n && !/\s/.test(s.charAt(i))) i++;
        var tok = s.slice(start, i);
        if (tok.length >= 2 && tok.charAt(0) === '"' && tok.charAt(tok.length - 1) === '"') tok = tok.slice(1, -1);
        if (tok) tokens.push({ text: tok.toLowerCase(), raw: tok, neg: neg, exact: false });
      }
    }
    var positives = tokens.filter(function (t) { return !t.neg; });
    var negatives = tokens.filter(function (t) { return t.neg; });
    return { raw: s, tokens: tokens, positives: positives, negatives: negatives, active: tokens.length > 0 };
  }
  function haystack(fields) {
    if (Array.isArray(fields)) return fields.map(function (x) { return x == null ? "" : String(x); }).join("\n").toLowerCase();
    return fields == null ? "" : String(fields).toLowerCase();
  }
  function match(fields, parsed) {
    if (!parsed || !parsed.active) return true;
    var hay = haystack(fields);
    for (var i = 0; i < parsed.tokens.length; i++) {
      var t = parsed.tokens[i];
      var found;
      if (t.exact) found = hay.indexOf(t.text) >= 0;
      else found = hay.indexOf(t.text) >= 0;
      if (t.neg) { if (found) return false; }
      else if (!found) return false;
    }
    return true;
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function highlight(text, parsed) {
    var str = String(text == null ? "" : text);
    var pos = (parsed && parsed.positives) || [];
    if (!str || !pos.length) return esc(str);
    var terms = pos.map(function (t) { return t.text; }).filter(Boolean).sort(function (a, b) { return b.length - a.length; });
    if (!terms.length) return esc(str);
    var re;
    try { re = new RegExp(terms.map(escRe).join("|"), "gi"); } catch (e) { return esc(str); }
    var ranges = [], m;
    var guard = 0;
    while ((m = re.exec(str)) && guard++ < 2000) {
      if (!m[0]) { re.lastIndex++; continue; }
      ranges.push([m.index, m.index + m[0].length]);
      if (re.lastIndex <= m.index) re.lastIndex = m.index + 1;
    }
    if (!ranges.length) return esc(str);
    ranges.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var merged = [];
    ranges.forEach(function (r) {
      var last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else merged.push([r[0], r[1]]);
    });
    var out = "", cur = 0;
    merged.forEach(function (r) {
      out += esc(str.slice(cur, r[0])) + '<mark class="rk-mark">' + esc(str.slice(r[0], r[1])) + "</mark>";
      cur = r[1];
    });
    out += esc(str.slice(cur));
    return out;
  }

  /* ---------------- 状态 ---------------- */
  function createState(extra) {
    var st = {
      query: "",
      from: "",
      to: "",
      open: {}
    };
    if (extra) Object.keys(extra).forEach(function (k) { st[k] = extra[k]; });
    if (!st.open || typeof st.open !== "object") st.open = {};
    return st;
  }
  function isOpen(state, key) {
    if (state && state.open && Object.prototype.hasOwnProperty.call(state.open, key)) return !!state.open[key];
    return !!DEFAULT_OPEN[key];
  }
  function setOpen(state, key, on) {
    if (!state.open) state.open = {};
    state.open[key] = !!on;
  }
  function stateHasFilter(state) {
    return !!(state && (String(state.query || "").trim() || String(state.from || "").trim() || String(state.to || "").trim()));
  }

  /* ---------------- 过滤与分组 ---------------- */
  function filter(items, opts) {
    opts = opts || {};
    var state = opts.state || {};
    var parsed = parseQuery(state.query);
    var bounds = dateBounds(state.from, state.to);
    var tsFn = opts.ts || function (x) { return x && (x.at || x.ts || x.time || 0); };
    var fieldsFn = opts.fields || function (x) { return x; };
    var extraFn = opts.extra;
    var list = (items || []).filter(function (it) {
      var ts = Number(tsFn(it)) || 0;
      if (bounds.from != null && ts < bounds.from) return false;
      if (bounds.to != null && ts > bounds.to) return false;
      if (extraFn && !extraFn(it, parsed)) return false;
      if (!parsed.active) return true;
      return match(fieldsFn(it), parsed);
    });
    return { list: list, parsed: parsed, bounds: bounds };
  }
  function groups(items, opts) {
    opts = opts || {};
    var tsFn = opts.ts || function (x) { return x && (x.at || x.ts || x.time || 0); };
    var now = opts.now == null ? Date.now() : opts.now;
    var wrapped = (items || []).map(function (it, i) { return { it: it, ts: Number(tsFn(it)) || 0, i: i }; });
    if (opts.sort !== false) wrapped.sort(function (a, b) { return b.ts - a.ts || a.i - b.i; });
    var pmap = {};
    wrapped.forEach(function (w) {
      var pk = periodKey(w.ts, now) || "older";
      if (!pmap[pk]) pmap[pk] = { key: pk, items: [], days: {}, dayOrder: [] };
      var g = pmap[pk];
      g.items.push(w.it);
      var dk = dayKey(w.ts);
      if (!g.days[dk]) { g.days[dk] = { key: dk, label: dayLabel(w.ts, now), items: [], ts: w.ts }; g.dayOrder.push(dk); }
      g.days[dk].items.push(w.it);
    });
    var out = [];
    PERIOD_KEYS.forEach(function (pk) {
      var g = pmap[pk];
      if (!g) return;
      var days = g.dayOrder.map(function (dk) { return g.days[dk]; });
      if (opts.sort !== false) days.sort(function (a, b) { return b.ts - a.ts; });
      out.push({
        key: pk,
        label: periodLabel(pk),
        count: g.items.length,
        items: g.items,
        days: days.map(function (d) { return { key: d.key, label: d.label, count: d.items.length, items: d.items }; })
      });
    });
    return out;
  }

  /* ---------------- 渲染 ---------------- */
  function countText(shown, total, hasFilter) {
    if (hasFilter) return "命中 " + shown + " / 共 " + total + " 条";
    return "共 " + total + " 条";
  }
  function barHtml(opts) {
    opts = opts || {};
    var state = opts.state || {};
    var id = opts.id || "rk-q";
    var hasFilter = stateHasFilter(state) || opts.extraActive;
    var count = opts.countText != null ? opts.countText : countText(opts.shown == null ? opts.total || 0 : opts.shown, opts.total || 0, hasFilter);
    var showDates = opts.dateRange !== false;
    var placeholder = opts.placeholder || '搜关键词… 支持多词、"短语"、-排除';
    return '<div class="rk-bar" data-rk-bar>' +
      '<div class="rk-search-row">' +
        '<label class="rk-search">' +
          '<svg class="rk-search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg>' +
          '<input data-rk-q id="' + esc(id) + '" type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(placeholder) + '" value="' + esc(state.query || "") + '" aria-label="搜索记录">' +
          '<button type="button" class="rk-clear" data-rk-clear aria-label="清除搜索"' + (String(state.query || "") ? "" : " hidden") + '>×</button>' +
        '</label>' +
        '<span class="rk-count" data-rk-count>' + esc(count) + '</span>' +
        '<span class="rk-foldtools">' +
          '<button type="button" class="rk-mini" data-rk-openall>展开全部</button>' +
          '<button type="button" class="rk-mini" data-rk-closeall>收起全部</button>' +
        '</span>' +
      '</div>' +
      (showDates ? '<div class="rk-filters">' +
        '<label class="rk-date"><span>从</span><input type="date" data-rk-from value="' + esc(state.from || "") + '"></label>' +
        '<label class="rk-date"><span>到</span><input type="date" data-rk-to value="' + esc(state.to || "") + '"></label>' +
        '<button type="button" class="rk-mini rk-reset" data-rk-reset>重置筛选</button>' +
        '<span class="rk-tip">空格=且 · "短语" · -排除</span>' +
      '</div>' : '') +
      (opts.extraHtml || '') +
    '</div>';
  }
  function groupsHtml(list, opts) {
    opts = opts || {};
    var state = opts.state || {};
    var forceOpen = opts.forceOpen != null ? !!opts.forceOpen : stateHasFilter(state);
    var renderItem = opts.renderItem || function (it) { return esc(it); };
    var renderDayBefore = opts.renderDayBefore;
    var dayItemsClass = opts.dayItemsClass ? " " + opts.dayItemsClass : "";
    var emptyHtml = opts.emptyHtml || "";
    if (!list || !list.length) return emptyHtml || '<div class="rk-empty">没有符合条件的记录。</div>';
    return list.map(function (g) {
      var explicitOpen = !!(state && state.open && Object.prototype.hasOwnProperty.call(state.open, g.key));
      var open = forceOpen ? (explicitOpen ? !!state.open[g.key] : true) : isOpen(state, g.key);
      return '<section class="rk-period' + (open ? "" : " collapsed") + '" data-rk-period="' + esc(g.key) + '">' +
        '<button type="button" class="rk-period-head" data-rk-toggle="' + esc(g.key) + '" aria-expanded="' + (open ? "true" : "false") + '">' +
          '<span class="rk-period-label">' + esc(g.label) + '</span>' +
          '<span class="rk-period-count">' + g.count + ' 条</span>' +
          '<i class="rk-chevron" aria-hidden="true"></i>' +
        '</button>' +
        '<div class="rk-period-body">' +
          g.days.map(function (d) {
            var before = renderDayBefore ? renderDayBefore(d) : "";
            return '<div class="rk-day" data-rk-day="' + esc(d.key) + '">' +
              '<div class="rk-day-head"><span>' + esc(d.label) + '</span><em>' + d.count + '</em></div>' +
              before +
              '<div class="rk-day-items' + dayItemsClass + '">' +
                d.items.map(function (it) { return renderItem(it, { day: d, period: g }); }).join("") +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  /* ---------------- 绑定 ---------------- */
  var boundMap = typeof WeakMap === "function" ? new WeakMap() : null;
  function bind(root, opts) {
    if (!root) return;
    opts = opts || {};
    var rec = boundMap && boundMap.get(root);
    if (rec) {
      rec.state = opts.state || rec.state;
      rec.onChange = opts.onChange || rec.onChange;
      rec.extra = opts;
      return;
    }
    var timer = 0;
    rec = {
      state: opts.state || createState(),
      onChange: opts.onChange || function () {},
      extra: opts
    };
    function fire() {
      try { rec.onChange({ root: root, state: rec.state }); } catch (e) {}
    }
    function onInput(e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.matches("[data-rk-q]")) {
        rec.state.query = t.value;
        rec.state.open = {};
        var cl = root.querySelector("[data-rk-clear]");
        if (cl) cl.hidden = !String(t.value || "").length;
        clearTimeout(timer);
        timer = setTimeout(fire, 110);
        return;
      }
      if (t.matches("[data-rk-from]")) { rec.state.from = t.value; rec.state.open = {}; fire(); return; }
      if (t.matches("[data-rk-to]")) { rec.state.to = t.value; rec.state.open = {}; fire(); return; }
    }
    function onClick(e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var tg = t.closest("[data-rk-toggle]");
      if (tg) {
        var key = tg.getAttribute("data-rk-toggle");
        var curOpen = tg.getAttribute("aria-expanded") === "true";
        setOpen(rec.state, key, !curOpen);
        fire();
        return;
      }
      if (t.closest("[data-rk-openall]")) {
        PERIOD_KEYS.forEach(function (k) { setOpen(rec.state, k, true); });
        fire();
        return;
      }
      if (t.closest("[data-rk-closeall]")) {
        PERIOD_KEYS.forEach(function (k) { setOpen(rec.state, k, false); });
        fire();
        return;
      }
      if (t.closest("[data-rk-clear]")) {
        rec.state.query = "";
        rec.state.open = {};
        var inp = root.querySelector("[data-rk-q]");
        if (inp) { inp.value = ""; try { inp.focus(); } catch (e) {} }
        var cl0 = root.querySelector("[data-rk-clear]");
        if (cl0) cl0.hidden = true;
        fire();
        return;
      }
      if (t.closest("[data-rk-reset]")) {
        rec.state.query = "";
        rec.state.from = "";
        rec.state.to = "";
        rec.state.open = {};
        var q0 = root.querySelector("[data-rk-q]");
        if (q0) q0.value = "";
        var f0 = root.querySelector("[data-rk-from]"); if (f0) f0.value = "";
        var t0 = root.querySelector("[data-rk-to]"); if (t0) t0.value = "";
        var clr = root.querySelector("[data-rk-clear]");
        if (clr) clr.hidden = true;
        fire();
        return;
      }
    }
    function onKey(e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches("[data-rk-q]")) return;
      if (e.key === "Escape") {
        if (String(t.value || "").length) {
          e.preventDefault();
          t.value = "";
          rec.state.query = "";
          fire();
        }
      }
    }
    root.addEventListener("input", onInput);
    root.addEventListener("change", onInput);
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    if (boundMap) boundMap.set(root, rec);
    try { root.__rkBound = rec; } catch (e) {}
  }
  function unbind(root) {
    if (!root) return;
    var rec = (boundMap && boundMap.get(root)) || root.__rkBound;
    if (rec) {
      /* 监听器随节点销毁自动释放；清理标记供重建时重新绑定 */
      try { delete root.__rkBound; } catch (e) {}
      if (boundMap) boundMap.delete(root);
    }
  }

  var RK = {
    PERIODS: PERIODS,
    PERIOD_KEYS: PERIOD_KEYS,
    DEFAULT_OPEN: DEFAULT_OPEN,
    esc: esc,
    dayKey: dayKey,
    dayLabel: dayLabel,
    periodKey: periodKey,
    periodLabel: periodLabel,
    parseDateInput: parseDateInput,
    dateBounds: dateBounds,
    parseQuery: parseQuery,
    match: match,
    highlight: highlight,
    createState: createState,
    isOpen: isOpen,
    setOpen: setOpen,
    stateHasFilter: stateHasFilter,
    filter: filter,
    groups: groups,
    countText: countText,
    barHtml: barHtml,
    groupsHtml: groupsHtml,
    bind: bind,
    unbind: unbind
  };
  Y.recordkit = RK;
  if (Y.util) Y.util.recordkit = RK;
})();
