/* yanio · 消息长按操作共用层
   - 五个聊天框（短信 / 动态私信 / qchat / vchat / 音乐私信）共用：
     浮动操作条、长按 / 右键绑定、复制、朗读、存相册、转发到聊天、多选底栏
   - 只做 DOM 交互和通用动作，不写存储；各聊天框自己改数据并重绘 */
(function () {
  'use strict';
  const H = window.Home;
  if (!H) return;

  const HOME_KEY = 'yanio.glass.home.v1';
  let menu = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function toast(msg, ms) {
    try {
      if (typeof H.toast === 'function') H.toast(msg, ms);
      else if (H.util && typeof H.util.toast === 'function') H.util.toast(msg, ms);
    } catch (e) {}
  }

  /* ---------------- 浮动操作条 ---------------- */
  function onMenuKey(e) {
    if (e.key === 'Escape' && menu) {
      e.preventDefault();
      closeMenu();
    }
  }
  function onMenuDown(e) {
    if (menu && menu.host && !menu.host.contains(e.target)) closeMenu();
  }
  function closeMenu() {
    if (!menu) return;
    const m = menu;
    menu = null;
    if (m.host && m.host.parentNode) m.host.parentNode.removeChild(m.host);
    if (m.held && m.held.classList) m.held.classList.remove('ymm-held');
    document.removeEventListener('keydown', onMenuKey, true);
    document.removeEventListener('pointerdown', onMenuDown, true);
    window.removeEventListener('scroll', closeMenu, true);
    window.removeEventListener('resize', closeMenu);
    window.removeEventListener('yanio:panel-close', closeMenu);
  }
  function place(host, anchor, x, y, wx) {
    const card = host.querySelector('.ymm-card');
    if (!card) return;
    const w = card.offsetWidth || 200;
    const h = card.offsetHeight || 44;
    let cx = Number(x) || 0;
    let topEdge = Number(y) || 0;
    let bottomEdge = topEdge + 1;
    if (anchor && anchor.getBoundingClientRect) {
      const r = anchor.getBoundingClientRect();
      cx = r.left + r.width / 2;
      topEdge = r.top;
      bottomEdge = r.bottom;
    }
    const pad = wx ? 6 : 8;
    const left = Math.max(pad, Math.min(cx - w / 2, window.innerWidth - w - pad));
    let top = topEdge - h - 12;
    let below = false;
    if (top < 8) {
      top = bottomEdge + 12;
      below = true;
    }
    top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    host.classList.toggle('below', below);
    const arrow = host.querySelector('.ymm-arrow');
    if (arrow) {
      const ax = Math.max(14, Math.min(w - 14, cx - left));
      arrow.style.left = (left + ax - 6) + 'px';
      arrow.style.top = (below ? top - 6 : top + h - 6) + 'px';
    }
  }
  /* items: [{ key, label, icon, danger, onClick }] */
  function open(anchor, items, opts) {
    if (!items || !items.length) return;
    closeMenu();
    opts = opts || {};
    const wx = opts.variant === 'wechat';
    const host = document.createElement('div');
    host.className = 'ymm-pop' + (wx ? ' ymm-wx' : '');
    if (wx) {
      let app = null;
      try { app = anchor && anchor.closest ? anchor.closest('[data-vc-app]') : null; } catch (e) {}
      let dark = false;
      if (app) dark = app.classList.contains('is-dark') || (!app.classList.contains('is-light') && document.body.classList.contains('night'));
      else dark = document.body.classList.contains('night');
      host.classList.toggle('ymm-dark', dark);
    }
    host.innerHTML = '<div class="ymm-card" role="dialog" aria-label="消息操作">' +
      items.map(function (it, i) {
        return '<button type="button" data-ymm-i="' + i + '"' + (it.danger ? ' class="danger"' : '') + '>' +
          (wx ? '' : '<i>' + esc(it.icon || '•') + '</i>') +
          '<span>' + esc(it.label) + '</span></button>';
      }).join('') +
    '</div>' + (wx ? '<span class="ymm-arrow" aria-hidden="true"></span>' : '');
    document.body.appendChild(host);
    if (wx && anchor && anchor.classList) anchor.classList.add('ymm-held');
    menu = { host: host, held: wx ? anchor : null };
    place(host, anchor, opts.x, opts.y, wx);
    host.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-ymm-i]');
      if (!btn) return;
      const it = items[Number(btn.getAttribute('data-ymm-i'))];
      if (!it) return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      try { if (typeof it.onClick === 'function') it.onClick(e); } catch (err) { try { if (window.console && console.error) console.error('yanio msgActions:', err); } catch (e2) {} }
    });
    document.addEventListener('keydown', onMenuKey, true);
    setTimeout(function () {
      if (menu && menu.host === host) document.addEventListener('pointerdown', onMenuDown, true);
    }, 0);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('yanio:panel-close', closeMenu);
  }

  /* ---------------- 长按 / 右键绑定 ---------------- */
  function bindLongPress(container, opts) {
    if (!container) return function () {};
    opts = opts || {};
    const selector = opts.itemSelector;
    const ignore = opts.ignoreSelector || '';
    let timer = null;
    let pressEl = null;
    let sx = 0, sy = 0;
    let suppress = false;
    let suppressEl = null;
    let suppressTimer = null;
    let lastPointer = 'mouse';
    let lastOpenEl = null;
    let lastOpenAt = 0;

    function ptrKind(e) {
      const t = e && e.pointerType ? e.pointerType : '';
      if (!t && e && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) t = 'touch';
      return t || lastPointer || 'mouse';
    }
    function isTouch(e) {
      const t = ptrKind(e);
      return t === 'touch' || t === 'pen';
    }
    function hasSelectionIn(el) {
      try {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
        const node = sel.getRangeAt(0).commonAncestorContainer;
        const root = node && node.nodeType === 1 ? node : (node && node.parentNode);
        return !!(root && el && el.contains(root));
      } catch (e) { return false; }
    }
    function cancelPress() {
      if (timer) { clearTimeout(timer); timer = null; }
      pressEl = null;
    }
    function releaseSuppressSoon() {
      if (!suppress) return;
      if (suppressTimer) clearTimeout(suppressTimer);
      suppressTimer = setTimeout(function () {
        suppressTimer = null;
        suppress = false;
      }, 450);
    }
    function onDown(e) {
      lastPointer = ptrKind(e);
      if (e.button && e.button !== 0) return;
      /* 新的手势开始：上一发长按若还没过 450ms 静默期，也允许重新长按 */
      if (suppress) {
        suppress = false;
        suppressEl = null;
        if (suppressTimer) { clearTimeout(suppressTimer); suppressTimer = null; }
      }
      const t = e.target;
      if (!t || !t.closest) return;
      if (ignore && t.closest(ignore)) return;
      const item = t.closest(selector);
      if (!item || !container.contains(item)) return;
      if (opts.skip && opts.skip(item, e)) return;
      pressEl = item;
      sx = e.clientX;
      sy = e.clientY;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        timer = null;
        const el = pressEl;
        pressEl = null;
        if (!el || !el.isConnected) return;
        /* contextmenu 已经为同一条消息弹过菜单：不再重复触发 */
        if (lastOpenEl === el && Date.now() - lastOpenAt < 700) return;
        lastOpenEl = el;
        lastOpenAt = Date.now();
        suppress = true;
        suppressEl = el;
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) {}
        if (typeof opts.onOpen === 'function') opts.onOpen(el, e.clientX, e.clientY, e);
      }, 480);
    }
    function onMove(e) {
      if (!timer) return;
      if (Math.abs(e.clientX - sx) > 9 || Math.abs(e.clientY - sy) > 9) cancelPress();
    }
    function onUp() {
      cancelPress();
      releaseSuppressSoon();
    }
    function onClickCapture(e) {
      if (!suppress) return;
      /* 只吞长按那一发补发的同一条消息上的 click，别把紧接着点菜单 / 发送 / 其他消息也吞掉 */
      const t = e.target;
      const same = !!(suppressEl && t && (suppressEl === t || (suppressEl.contains && suppressEl.contains(t)) || (t.contains && t.contains(suppressEl))));
      suppress = false;
      suppressEl = null;
      if (suppressTimer) { clearTimeout(suppressTimer); suppressTimer = null; }
      if (!same) return;
      e.preventDefault();
      e.stopPropagation();
    }
    function onContext(e) {
      const t = e.target;
      if (!t || !t.closest) return;
      if (ignore && t.closest(ignore)) return;
      const item = t.closest(selector);
      if (!item || !container.contains(item)) return;
      if (opts.skip && opts.skip(item, e)) return;
      if (!isTouch(e) && hasSelectionIn(item)) return;
      e.preventDefault();
      /* contextmenu 先到就取消长按计时器，避免 480ms 后再弹一次 */
      cancelPress();
      if (suppress && suppressEl === item) return;
      if (lastOpenEl === item && Date.now() - lastOpenAt < 700) return;
      lastOpenEl = item;
      lastOpenAt = Date.now();
      if (isTouch(e)) {
        suppress = true;
        suppressEl = item;
      }
      if (typeof opts.onOpen === 'function') opts.onOpen(item, e.clientX, e.clientY, e);
    }
    container.addEventListener('pointerdown', onDown, { passive: true });
    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerup', onUp, { passive: true });
    container.addEventListener('pointercancel', onUp, { passive: true });
    container.addEventListener('pointerleave', onUp, { passive: true });
    container.addEventListener('click', onClickCapture, true);
    container.addEventListener('contextmenu', onContext);
    return function detach() {
      cancelPress();
      container.removeEventListener('pointerdown', onDown);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointercancel', onUp);
      container.removeEventListener('pointerleave', onUp);
      container.removeEventListener('click', onClickCapture, true);
      container.removeEventListener('contextmenu', onContext);
    };
  }

  /* ---------------- 通用动作 ---------------- */
  function copy(text) {
    text = String(text == null ? '' : text);
    if (!text) { toast('这条没有可复制的文字'); return; }
    const fallback = function () {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      toast(ok ? '已复制' : '复制失败');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, fallback);
    } else fallback();
  }

  function voiceAvailable(mine, text) {
    const V = window.YanioVoiceUI;
    if (!V || typeof V.enabled !== 'function' || !V.enabled()) return false;
    if (mine && typeof V.allowMine === 'function' && !V.allowMine()) return false;
    if (typeof V.btnOn === 'function' && V.btnOn()) return false;
    if (typeof V.speakable === 'function' && !V.speakable(text)) return false;
    return true;
  }
  function speak(text, cid) {
    const V = window.YanioVoiceUI;
    if (!V || typeof V.speak !== 'function') { toast('朗读功能还没准备好'); return false; }
    if (typeof V.enabled === 'function' && !V.enabled()) { toast('请先在控制中心开启 MiniMax 语音'); return false; }
    if (typeof V.speakable === 'function' && !V.speakable(text)) { toast('这条没有可朗读的文字'); return false; }
    V.speak(String(text || ''), cid || '');
    return true;
  }

  function saveToAlbum(ref, caption) {
    ref = String(ref || '');
    if (!ref) { toast('这张图片还没准备好'); return false; }
    let doc = null;
    try {
      doc = H.S && typeof H.S === 'object' ? H.S : JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
    } catch (e) { doc = null; }
    if (!doc || typeof doc !== 'object') { toast('相册还没有准备好'); return false; }
    if (!Array.isArray(doc.photos)) doc.photos = [];
    if (doc.photos.some(function (p) { return p && p.src === ref; })) { toast('已经在相册里了'); return false; }
    const id = 'from-msg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    doc.photos.unshift({ id: id, src: ref, cap: caption || '聊天图片', cat: '', at: Date.now() });
    try {
      if (doc === H.S && typeof H.save === 'function') H.save();
      else localStorage.setItem(HOME_KEY, JSON.stringify(doc));
      toast('已存入相册');
      return true;
    } catch (e) {
      toast('这次没存进去，请稍后再试');
      return false;
    }
  }

  /* 我在聊天框里发出的图片自动进相册：静默去重，不弹提示 */
  function autoSaveToAlbum(ref, caption, opts) {
    ref = String(ref || '').trim();
    if (!ref) return false;
    const o = (opts && typeof opts === 'object') ? opts : {};
    const isVideo = o.kind === 'video';
    let doc = null;
    try {
      doc = H.S && typeof H.S === 'object' ? H.S : JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
    } catch (e) { doc = null; }
    if (!doc || typeof doc !== 'object') return false;
    if (!Array.isArray(doc.photos)) doc.photos = [];
    if (doc.photos.some(function (p) { return p && p.src === ref; })) return false;
    const id = 'from-sent-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const entry = { id: id, src: ref, cap: caption || '聊天图片', cat: '', at: Date.now() };
    if (isVideo) {
      entry.kind = 'video';
      const thumb = String(o.thumb || '');
      if (thumb) entry.thumb = thumb;
    }
    doc.photos.unshift(entry);
    try {
      if (doc === H.S && typeof H.save === 'function') return H.save() !== false;
      localStorage.setItem(HOME_KEY, JSON.stringify(doc));
      return true;
    } catch (e) { return false; }
  }

  function forwardToChat(payload, source) {
    if (!H.forwardToChat) { toast('转发功能还没准备好'); return false; }
    if (H.forwardToChat(payload, source || '消息')) { toast('已转发到聊天'); return true; }
    toast('这条内容转发不了');
    return false;
  }

  /* ---------------- 多选底栏 ----------------
     opts: { container, itemSelector, confirmDelete(n), onFav(els), onForward(els), onDelete(els), onExit() }
     返回 { start(startEl), stop(), active(), selected() } */
  function startSelect(container, opts) {
    if (!container) return null;
    opts = opts || {};
    const itemSelector = opts.itemSelector;
    const selected = new Set();
    let active = false;
    const bar = document.createElement('div');
    bar.className = 'ymm-selbar';
    bar.hidden = true;
    bar.innerHTML =
      '<span class="ymm-selcount"><b>0</b> 条已选</span>' +
      '<div class="ymm-selacts">' +
        (typeof opts.onForward === 'function' ? '<button type="button" data-ymm-selact="fwd">转发</button>' : '') +
        '<button type="button" data-ymm-selact="fav">收藏</button>' +
        '<button type="button" data-ymm-selact="del" class="danger">删除</button>' +
        '<button type="button" data-ymm-selact="cancel">取消</button>' +
      '</div>';

    function sync() {
      const n = selected.size;
      const b = bar.querySelector('.ymm-selcount b');
      if (b) b.textContent = String(n);
      bar.querySelectorAll('[data-ymm-selact="fwd"],[data-ymm-selact="fav"],[data-ymm-selact="del"]').forEach(function (btn) {
        btn.disabled = n === 0;
      });
    }
    function toggle(el) {
      if (!el) return;
      if (selected.has(el)) {
        selected.delete(el);
        el.removeAttribute('data-ymm-sel');
      } else {
        selected.add(el);
        el.setAttribute('data-ymm-sel', '1');
      }
      sync();
    }
    function captureClick(e) {
      if (!active) return;
      const t = e.target;
      const item = t && t.closest ? t.closest(itemSelector) : null;
      if (!item || !container.contains(item)) return;
      e.preventDefault();
      e.stopPropagation();
      toggle(item);
    }
    function onKey(e) {
      if (e.key === 'Escape' && active) {
        e.preventDefault();
        stop();
      }
    }
    function onClose() {
      if (active) stop();
    }
    function act(e) {
      const btn = e.target.closest('[data-ymm-selact]');
      if (!btn) return;
      const actName = btn.getAttribute('data-ymm-selact');
      if (actName === 'cancel') { stop(); return; }
      const els = Array.from(selected);
      if (!els.length) return;
      if (actName === 'fav') {
        stop();
        if (typeof opts.onFav === 'function') opts.onFav(els);
        return;
      }
      if (actName === 'fwd') {
        stop();
        if (typeof opts.onForward === 'function') opts.onForward(els);
        return;
      }
      if (actName === 'del') {
        const go = function () {
          stop();
          if (typeof opts.onDelete === 'function') opts.onDelete(els);
        };
        if (typeof opts.confirmDelete === 'function') {
          const p = opts.confirmDelete(els.length);
          if (p && typeof p.then === 'function') p.then(function (ok) { if (ok) go(); }, function () {});
          else if (p) go();
        } else if (typeof H.confirm === 'function') {
          H.confirm('删除消息', '删除选中的 ' + els.length + ' 条消息？', '删除').then(function (ok) {
            if (ok) go();
          });
        } else if (H.util && typeof H.util.confirm === 'function') {
          H.util.confirm('删除消息', '删除选中的 ' + els.length + ' 条消息？', '删除').then(function (ok) {
            if (ok) go();
          });
        } else {
          try { if (window.confirm('删除选中的 ' + els.length + ' 条消息？')) go(); } catch (err) {}
        }
      }
    }
    function refreshAttr() {
      selected.forEach(function (el) {
        if (!el.isConnected || !container.contains(el)) {
          selected.delete(el);
          return;
        }
        el.setAttribute('data-ymm-sel', '1');
      });
    }
    function start(startEl) {
      if (active) stop();
      active = true;
      container.classList.add('ymm-selecting');
      document.body.appendChild(bar);
      bar.hidden = false;
      container.addEventListener('click', captureClick, true);
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('yanio:panel-close', onClose);
      bar.addEventListener('click', act);
      if (startEl) {
        selected.add(startEl);
        startEl.setAttribute('data-ymm-sel', '1');
        if (startEl.scrollIntoView) {
          try { startEl.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
      }
      sync();
    }
    function stop() {
      if (!active) return;
      active = false;
      container.classList.remove('ymm-selecting');
      container.removeEventListener('click', captureClick, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('yanio:panel-close', onClose);
      bar.removeEventListener('click', act);
      selected.forEach(function (el) { if (el && el.removeAttribute) el.removeAttribute('data-ymm-sel'); });
      selected.clear();
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      if (typeof opts.onExit === 'function') opts.onExit();
    }
    return {
      start: start,
      stop: stop,
      active: function () { return active; },
      selected: function () { return Array.from(selected); },
      refresh: refreshAttr
    };
  }

  /* ---------------- 转发面板（选联系人 + 目标聊天框，按原消息原生内容转发） ---------------- */
  const FWD_BOX_APP = { chat: 'chat', sms: 'sms', dm: 'moments', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: 'music' };
  const FWD_BOX_LABEL = { chat: '聊天', sms: '短信', dm: '动态私信', qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
  let fwdSheet = null;
  let fwdLastCid = '';
  let fwdLastChannel = '';
  const fwdRecentCids = [];
  function closeForwardPicker() {
    if (!fwdSheet) return;
    const s = fwdSheet;
    fwdSheet = null;
    document.removeEventListener('keydown', s.onKey, true);
    if (s.layer && s.layer.parentNode) s.layer.parentNode.removeChild(s.layer);
    try { if (s.prevFocus && s.prevFocus.focus && s.prevFocus.isConnected) s.prevFocus.focus(); } catch (e) {}
  }
  function contactsApi() {
    try {
      const C = window.Y && window.Y.contacts;
      if (C) return C;
    } catch (e) {}
    try {
      const p = window.parent;
      if (p && p !== window && p.Y && p.Y.contacts) return p.Y.contacts;
    } catch (e) {}
    return null;
  }
  function pickerContacts() {
    const C = contactsApi();
    let list = [];
    let active = '';
    if (C) {
      try { active = C.activeId ? String(C.activeId() || '') : ''; } catch (e) {}
      try {
        if (typeof C.list === 'function') {
          list = (C.list() || []).map(function (c) {
            return { id: String(c.id), name: String(c.name || '联系人') };
          });
        }
      } catch (e) { list = []; }
    }
    const pov = H && H.pov === 'ta';
    if (pov && active) {
      const hit = list.filter(function (c) { return c.id === active; })[0];
      list = [hit || { id: active, name: (C && C.name && C.name(active, 'chat')) || '联系人' }];
    }
    if (!list.length) {
      let name = '联系人';
      try { if (C && C.name && active) name = C.name(active, 'chat') || name; } catch (e) {}
      list = [{ id: active || 'ta', name: name }];
    }
    /* 最近转发过的联系人排在前面，其余保持通讯录顺序 */
    if (fwdRecentCids.length > 1) {
      list = list.slice().sort(function (a, b) {
        const ia = fwdRecentCids.indexOf(a.id);
        const ib = fwdRecentCids.indexOf(b.id);
        if (ia < 0 && ib < 0) return 0;
        if (ia < 0) return 1;
        if (ib < 0) return -1;
        return ia - ib;
      });
    }
    return { list: list, active: active || list[0].id };
  }
  function pickerContactName(list, cid, fallback) {
    const C = contactsApi();
    const hit = list.filter(function (c) { return c.id === String(cid); })[0];
    if (hit) return hit.name;
    try { if (C && C.name) { const n = C.name(cid, 'chat'); if (n) return String(n); } } catch (e) {}
    return fallback || '联系人';
  }
  function pickerChannels() {
    const all = ['chat', 'sms', 'dm', 'qchat', 'vchat', 'tchat', 'music'];
    const installed = function (id) {
      try { return !H.appInstalled || H.appInstalled(id); } catch (e) { return true; }
    };
    return all.filter(function (ch) { return installed(FWD_BOX_APP[ch]); });
  }
  function deliverForwardOne(item, source, channel, cid) {
    if (!item) return false;
    try {
      if (typeof H.forwardNative === 'function') {
        return !!H.forwardNative(item, source, { channel: channel, cid: cid });
      }
      if (channel === 'chat' && typeof H.forwardToChat === 'function') {
        return !!H.forwardToChat(item, source, { cid: cid });
      }
      if (channel !== 'chat' && typeof H.forwardToThread === 'function') {
        return !!H.forwardToThread(item, source, { channel: channel, cid: cid });
      }
    } catch (e) {}
    return false;
  }
  function pickForward(items, source, opts) {
    items = (Array.isArray(items) ? items : [items]).filter(Boolean);
    if (!items.length) { toast('这些内容转发不了'); return; }
    const channels = pickerChannels();
    if (!channels.length) { toast('没有可以转发的聊天框'); return; }
    closeForwardPicker();
    const C = pickerContacts();
    let cid = fwdLastCid && C.list.some(function (c) { return c.id === fwdLastCid; }) ? fwdLastCid : C.active;
    if (!C.list.some(function (c) { return c.id === cid; })) cid = C.list[0].id;
    const layer = document.createElement('div');
    layer.className = 'share-layer ymm-fwd-layer';
    layer.innerHTML =
      '<div class="share-backdrop" data-ymm-fwd-cancel></div>' +
      '<section class="share-sheet" role="dialog" aria-modal="true" aria-label="转发消息" tabindex="-1">' +
        '<div class="share-grab"></div>' +
        '<div class="share-head"><b></b><span>' + (items.length > 1 ? ('已选 ' + items.length + ' 条消息') : '1 条消息') + '</span></div>' +
        '<div class="share-channels ymm-fwd-channels" role="group" aria-label="转发到">' +
          channels.map(function (ch) {
            return '<button type="button" data-ymm-fwd-ch="' + ch + '"' + (ch === fwdLastChannel ? ' class="on" aria-current="true"' : '') + '>' + esc(FWD_BOX_LABEL[ch] || ch) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="ymm-fwd-contacts"></div>' +
        '<p class="share-tip">先选联系人，再点要转发到的聊天框即可发送；按原消息的原生内容转发。</p>' +
        '<div class="share-actions"><button type="button" class="ghost" data-ymm-fwd-cancel>取消</button></div>' +
      '</section>';
    const shell = (H && H.overlayRoot) ? H.overlayRoot : document.body;
    shell.appendChild(layer);
    const headB = layer.querySelector('.share-head b');
    const contactsEl = layer.querySelector('.ymm-fwd-contacts');
    function paint() {
      const name = pickerContactName(C.list, cid, C.list[0] && C.list[0].name);
      if (headB) headB.textContent = '转发给 ' + name;
      if (contactsEl) {
        contactsEl.innerHTML = C.list.length > 1
          ? '<div class="share-contacts" role="group" aria-label="选择联系人">' +
              C.list.map(function (c) {
                return '<button type="button" class="share-contact' + (c.id === cid ? ' on' : '') + '" data-ymm-fwd-cid="' + esc(c.id) + '">' +
                  esc(c.name) + '</button>';
              }).join('') +
            '</div>'
          : '';
      }
    }
    paint();
    const sheetEl = layer.querySelector('.share-sheet');
    function focusables() {
      if (!sheetEl) return [];
      return Array.prototype.slice.call(sheetEl.querySelectorAll('button:not([disabled])'));
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeForwardPicker(); return; }
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !sheetEl.contains(document.activeElement)) { e.preventDefault(); last.focus(); }
      } else if (document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    function finish(channel) {
      const pickedCid = cid;
      const name = pickerContactName(C.list, pickedCid);
      closeForwardPicker();
      let okN = 0;
      try {
        if (typeof H.forwardNativeMany === 'function') {
          okN = Number(H.forwardNativeMany(items, source, { channel: channel, cid: pickedCid })) || 0;
        } else {
          items.forEach(function (it) {
            if (deliverForwardOne(it, source, channel, pickedCid)) okN++;
          });
        }
      } catch (e) { okN = 0; }
      fwdLastCid = pickedCid;
      fwdLastChannel = channel;
      const ri = fwdRecentCids.indexOf(pickedCid);
      if (ri >= 0) fwdRecentCids.splice(ri, 1);
      fwdRecentCids.unshift(pickedCid);
      if (fwdRecentCids.length > 8) fwdRecentCids.length = 8;
      if (okN) {
        toast('已转发 ' + okN + ' 条到 ' + name + ' 的' + (FWD_BOX_LABEL[channel] || channel));
        if (typeof opts.onDone === 'function') opts.onDone(okN);
      } else {
        toast('这些内容转发不了');
      }
    }
    layer.addEventListener('click', function (e) {
      if (e.target.closest('[data-ymm-fwd-cancel]')) { closeForwardPicker(); return; }
      const cbtn = e.target.closest('[data-ymm-fwd-cid]');
      if (cbtn) { cid = cbtn.getAttribute('data-ymm-fwd-cid') || cid; paint(); return; }
      const chbtn = e.target.closest('[data-ymm-fwd-ch]');
      if (chbtn) {
        const ch = chbtn.getAttribute('data-ymm-fwd-ch');
        if (ch && channels.indexOf(ch) >= 0) finish(ch);
      }
    });
    document.addEventListener('keydown', onKey, true);
    fwdSheet = { layer: layer, onKey: onKey, prevFocus: document.activeElement };
    try {
      if (sheetEl && typeof sheetEl.focus === 'function') sheetEl.focus();
    } catch (e) {}
  }

  H.msgActions = {
    open: open,
    close: closeMenu,
    bindLongPress: bindLongPress,
    copy: copy,
    voiceAvailable: voiceAvailable,
    speak: speak,
    saveToAlbum: saveToAlbum,
    autoSaveToAlbum: autoSaveToAlbum,
    forwardToChat: forwardToChat,
    pickForward: pickForward,
    startSelect: startSelect
  };
})();
