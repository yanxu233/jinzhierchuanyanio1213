/* yanio · 桌游公共偏好
   斗地主 / 大富翁 / 飞行棋 / 迷宫共用：三档速度（慢 / 正常 / 快）跨游戏同步，
   六段式难度 / 速度控件的统一 HTML、键盘方向键与读屏播报。
   速度值存 yanio.prefs.v1.boardSpeed（旧数据没填时各游戏沿用自己原来的 speed）。 */
(function (root) {
  "use strict";
  if (!root) return;

  var PREFS_KEY = 'yanio.prefs.v1';
  var SPEEDS = {
    slow: { label: '慢', mul: 1.7 },
    normal: { label: '正常', mul: 1 },
    fast: { label: '快', mul: 0.45 }
  };
  var SPEED_ORDER = ['slow', 'normal', 'fast'];
  var DIFF_ITEMS = [['easy', '简单'], ['normal', '普通'], ['hard', '困难']];
  var SPEED_ITEMS = [['slow', '慢'], ['normal', '正常'], ['fast', '快']];

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normSpeed(id) { return SPEEDS[id] ? id : 'slow'; }
  function speedLabel(id) { return SPEEDS[normSpeed(id)].label; }
  function speedMul(id) { return SPEEDS[normSpeed(id)].mul; }

  function readPrefs() {
    try {
      var raw = root.localStorage ? root.localStorage.getItem(PREFS_KEY) : null;
      if (!raw) return null;
      var doc = JSON.parse(raw);
      return doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : null;
    } catch (e) { return null; }
  }
  function readSharedSpeed() {
    var doc = readPrefs();
    return doc && SPEEDS[doc.boardSpeed] ? doc.boardSpeed : '';
  }
  function writeSharedSpeed(sp) {
    sp = normSpeed(sp);
    try {
      var doc = readPrefs() || {};
      doc.boardSpeed = sp;
      if (root.localStorage) root.localStorage.setItem(PREFS_KEY, JSON.stringify(doc));
    } catch (e) {}
    try {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('yanio-board-speed', { detail: { speed: sp } }));
      }
    } catch (e) {}
    return sp;
  }
  /* 优先用共享速度；没有共享记录时回退到各自存档里的 speed / 旧 fast 布尔 */
  function getSpeed(own, legacyFast) {
    var shared = readSharedSpeed();
    if (shared) return shared;
    if (SPEEDS[own]) return own;
    if (legacyFast != null) return legacyFast ? 'fast' : 'slow';
    return 'slow';
  }
  function setSpeed(sp) { return writeSharedSpeed(normSpeed(sp)); }

  function segHtml(prefix, kind, cur, items, aria) {
    var list = items || (kind === 'diff' ? DIFF_ITEMS : SPEED_ITEMS);
    var html = '<div class="' + prefix + '-seg" role="radiogroup" aria-label="' + esc(aria || '') + '">';
    list.forEach(function (it) {
      var on = it[0] === cur;
      html += '<button class="' + prefix + '-seg-btn' + (on ? ' on' : '') + '" type="button" role="radio" ' +
        'aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" ' +
        'data-' + prefix + '-' + kind + '-opt="' + esc(it[0]) + '">' + esc(it[1]) + '</button>';
    });
    return html + '</div>';
  }

  /* 局部更新分段控件选中态（不重绘整页时用） */
  function syncSeg(attr, value, scope) {
    var host = scope || (root.document && root.document);
    if (!host || !host.querySelectorAll) return;
    var nodes = host.querySelectorAll('[' + attr + ']');
    for (var i = 0; i < nodes.length; i++) {
      var b = nodes[i];
      var on = b.getAttribute(attr) === value;
      if (b.classList) b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    }
  }

  /* 读屏播报（隐藏 aria-live 区域，Toast 视觉提示外补一份） */
  var liveEl = null;
  function say(text) {
    if (!text || !root.document || !root.document.body) return;
    try {
      if (!liveEl || !liveEl.isConnected) {
        liveEl = root.document.createElement('div');
        liveEl.setAttribute('aria-live', 'polite');
        liveEl.setAttribute('aria-atomic', 'true');
        liveEl.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;';
        root.document.body.appendChild(liveEl);
      }
      liveEl.textContent = '';
      setTimeout(function () { if (liveEl) liveEl.textContent = String(text); }, 30);
    } catch (e) {}
  }

  /* 分段控件键盘：方向键 / Home / End 切换并点击；切换后把焦点还给新选中的按钮 */
  var navFocus = false;
  function isSegBtn(el) {
    if (!el || !el.closest) return null;
    return el.closest('.ddz-seg-btn,.mp-seg-btn,.fc-seg-btn,.mzopt-seg-btn,.mg-diff-btn');
  }
  function segRoot(btn) {
    return btn.closest('.ddz-seg,.mp-seg,.fc-seg,.mzopt-seg,.mg-diff');
  }
  function segButtons(seg) {
    return Array.prototype.slice.call(seg.querySelectorAll('button')).filter(function (b) { return !b.disabled; });
  }
  function restoreActive(attrName, attrValue) {
    try {
      var nodes = root.document.querySelectorAll('[' + attrName + ']');
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.getAttribute(attrName) === attrValue && n.isConnected && !n.disabled) {
          n.focus({ preventScroll: true });
          return;
        }
      }
    } catch (e) {}
  }
  function bindDom() {
    var doc = root.document;
    if (!doc || doc.__yanioGamePrefsBound) return;
    doc.__yanioGamePrefsBound = true;
    doc.addEventListener('click', function (e) {
      var btn = isSegBtn(e.target);
      if (!btn) return;
      var attr = '', val = '';
      for (var i = 0; i < btn.attributes.length; i++) {
        var a = btn.attributes[i];
        if (a.name.indexOf('data-') === 0 && /-opt$/.test(a.name)) { attr = a.name; val = a.value; break; }
      }
      if (!attr) return;
      setTimeout(function () { restoreActive(attr, val); }, 0);
    });
    doc.addEventListener('keydown', function (e) {
      var btn = isSegBtn(e.target);
      if (!btn) return;
      var key = e.key;
      if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'Home' && key !== 'End') return;
      var seg = segRoot(btn);
      if (!seg) return;
      var btns = segButtons(seg);
      if (!btns.length) return;
      var idx = btns.indexOf(btn);
      if (idx < 0) idx = 0;
      var next;
      if (key === 'Home') next = btns[0];
      else if (key === 'End') next = btns[btns.length - 1];
      else {
        var dir = (key === 'ArrowRight' || key === 'ArrowDown') ? 1 : -1;
        next = btns[(idx + dir + btns.length) % btns.length];
      }
      if (!next) return;
      e.preventDefault();
      var attr = '';
      for (var i = 0; i < next.attributes.length; i++) {
        var a = next.attributes[i];
        if (a.name.indexOf('data-') === 0 && /-opt$/.test(a.name)) { attr = a.name; break; }
      }
      var val = attr ? next.getAttribute(attr) : '';
      navFocus = true;
      try { next.focus({ preventScroll: true }); } catch (err) { try { next.focus(); } catch (e2) {} }
      try { next.click(); } catch (err2) {}
      if (attr) setTimeout(function () { restoreActive(attr, val); navFocus = false; }, 0);
      else navFocus = false;
    });
  }
  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', bindDom);
    } else bindDom();
  }

  var api = {
    PREFS_KEY: PREFS_KEY,
    SPEEDS: SPEEDS,
    SPEED_ORDER: SPEED_ORDER,
    DIFF_ITEMS: DIFF_ITEMS,
    SPEED_ITEMS: SPEED_ITEMS,
    normSpeed: normSpeed,
    speedLabel: speedLabel,
    speedMul: speedMul,
    readSharedSpeed: readSharedSpeed,
    writeSharedSpeed: writeSharedSpeed,
    getSpeed: getSpeed,
    setSpeed: setSpeed,
    segHtml: segHtml,
    syncSeg: syncSeg,
    say: say
  };
  if (root) root.YanioGamePrefs = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
