/* ============================================================
   yanio · 聊天：MiniMax 消息常驻播放键（矢量）
   - 参考言字卡：TA 的文字消息气泡最右垂直居中常驻播放 / 停止键
   - 只在「MiniMax 已启用 + 填了 Key + 设置里常驻键开启」时出现
   - 点击朗读 / 再点停止；常驻键开着时长按菜单不再重复出「朗读」
   - 支持：进度环、失败重试、自动预取最新一条、播完自动接下一条、朗读我发的消息
   - 不写存储；只在气泡尾部补一枚键并给气泡加右侧留白，不改消息结构
   ============================================================ */
(function () {
  "use strict";
  if (window.YANIO_PREVIEW) return;
  var chat = document.getElementById('chat');
  if (!chat) return;

  var SYS_KEY = 'yanio.system.v1';
  var SYS_EV = 'yanio:system';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.4 6.7v10.6L17.4 12.5z"/></svg>';
  var ICON_STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.5 6.7h2.1v10.6H9.5zM13.4 6.7h2.1v10.6h-2.1z"/></svg>';

  function findSys() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.speak === 'function') return window.YanioSystem;
      var w = window;
      for (var i = 0; i < 5 && w.parent && w.parent !== w; i++) {
        w = w.parent;
        if (w.YanioSystem && typeof w.YanioSystem.speak === 'function') return w.YanioSystem;
      }
    } catch (e) {}
    return null;
  }
  function rawConfig() {
    try {
      var s = JSON.parse(localStorage.getItem(SYS_KEY) || 'null');
      return (s && s.voice) || null;
    } catch (e) { return null; }
  }
  function config() {
    var v = rawConfig();
    if (!v || !v.on || !String(v.key || '').trim()) return null;
    if (v.btn === false) return null;
    return v;
  }
  function readMineOn() {
    var v = rawConfig();
    return !!(v && v.readMine);
  }
  function prefetchOn() {
    var v = rawConfig();
    return !!(v && v.prefetch !== false);
  }
  function autoplayOn() {
    var v = rawConfig();
    return !!(v && v.autoplay);
  }
  function canShow() {
    return !!config() && !!findSys();
  }
  function activeCid() {
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if (d && d.profile && d.profile.id) return String(d.profile.id);
    } catch (e) {}
    try {
      if (window.Y && Y.contacts && typeof Y.contacts.activeId === 'function') {
        return String(Y.contacts.activeId() || '');
      }
    } catch (e) {}
    return '';
  }
  function speakable(text) {
    var sys = findSys();
    if (sys && typeof sys.speakable === 'function') {
      try { return !!sys.speakable(text); } catch (e) {}
    }
    return /[A-Za-z0-9\u4e00-\u9fff]/.test(String(text || ''));
  }
  function isOwn(article) {
    return !!(article && (article.classList.contains('right') || article.dataset.own === 'true'));
  }
  function textOf(article) {
    if (!article || article.classList.contains('typing')) return '';
    if (isOwn(article) && !readMineOn()) return '';
    var bubble = article.querySelector('.body > .bubble');
    if (!bubble) return '';
    if (bubble.classList.contains('card') || bubble.classList.contains('voice') ||
        bubble.classList.contains('bubble-link-only') || bubble.classList.contains('emoji-only')) return '';
    if (article.querySelector('.msg-pic, .msg-sticker')) return '';
    var txt = bubble.querySelector('.txt');
    var text = txt ? String(txt.textContent || '').trim() : '';
    if (!text) {
      if (bubble.querySelector('.msg-quote')) return '';
      text = String(bubble.textContent || '').trim();
    }
    return text;
  }
  function removeAll() {
    chat.querySelectorAll('.msg-voice-btn').forEach(function (b) {
      b.classList.remove('playing', 'busy', 'failed');
      b.style.removeProperty('--vp');
      b.innerHTML = ICON_PLAY;
      b.remove();
    });
    chat.querySelectorAll('.msg-voice-guard').forEach(function (g) { g.remove(); });
    chat.querySelectorAll('.bubble.has-voice').forEach(function (b) { b.classList.remove('has-voice'); });
  }
  function inject(article) {
    var bubble = article.querySelector('.body > .bubble');
    if (!bubble) return;
    var existing = bubble.querySelector('.msg-voice-btn');
    var text = textOf(article);
    if (!canShow() || !text || !speakable(text)) {
      if (existing) existing.remove();
      bubble.classList.remove('has-voice');
      var guard0 = bubble.querySelector('.msg-voice-guard');
      if (guard0) guard0.remove();
      return;
    }
    if (existing) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'msg-voice-btn';
    btn.setAttribute('aria-label', '朗读这条消息');
    btn.title = '点一下朗读 · 再点停止';
    btn.innerHTML = ICON_PLAY;
    bubble.classList.add('has-voice');
    bubble.appendChild(btn);
  }
  function hiddenNow() {
    try {
      if (document.hidden) return true;
      var fe = window.frameElement;
      if (!fe) return false;
      if (!fe.isConnected) return true;
      var vf = fe.closest ? fe.closest('.view-frame') : null;
      if (vf && vf.hidden) return true;
      if (fe.closest && fe.closest('[hidden]')) return true;
    } catch (e) {}
    return false;
  }
  var lastPrefetch = '', lastPrefetchAt = 0;
  function maybePrefetch() {
    if (!prefetchOn() || hiddenNow()) return;
    var sys = findSys();
    if (!sys || typeof sys.prefetch !== 'function') return;
    var arts = chat.querySelectorAll('article.msg');
    for (var i = arts.length - 1; i >= 0; i--) {
      var t = textOf(arts[i]);
      if (!t || !speakable(t)) continue;
      var pk = activeCid() + '|' + t;
      if (pk === lastPrefetch && Date.now() - lastPrefetchAt < 60000) return;
      lastPrefetch = pk;
      lastPrefetchAt = Date.now();
      try {
        var p = sys.prefetch(t, { contactId: activeCid() });
        if (p && typeof p.then === 'function') {
          p.then(function (ok) {
            if (!ok) { lastPrefetch = ''; lastPrefetchAt = 0; }
          }, function () { lastPrefetch = ''; lastPrefetchAt = 0; });
        }
      } catch (e) { lastPrefetch = ''; lastPrefetchAt = 0; }
      return;
    }
  }
  function scan() {
    if (!canShow()) { removeAll(); return; }
    chat.querySelectorAll('article.msg').forEach(inject);
    maybePrefetch();
  }
  var raf = 0;
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; scan(); });
  }

  function resetBtn(btn) {
    if (!btn) return;
    btn.classList.remove('playing', 'busy', 'failed');
    btn.style.removeProperty('--vp');
    btn.innerHTML = ICON_PLAY;
    btn.setAttribute('aria-label', '朗读这条消息');
    btn.title = '点一下朗读 · 再点停止';
  }
  function clearPlaying(except) {
    chat.querySelectorAll('.msg-voice-btn.playing, .msg-voice-btn.busy').forEach(function (b) {
      if (b === except) return;
      resetBtn(b);
    });
  }
  var autoTimer = 0;
  function cancelAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = 0; }
  }
  function stopAll() {
    cancelAuto();
    var sys = findSys();
    if (sys && typeof sys.stopSpeak === 'function') { try { sys.stopSpeak(); } catch (e) {} }
    clearPlaying();
  }
  function nextButton(btn) {
    var all = chat.querySelectorAll('.msg-voice-btn');
    var i = Array.prototype.indexOf.call(all, btn);
    for (var j = i + 1; j < all.length; j++) {
      var b = all[j];
      if (b.classList.contains('busy') || b.classList.contains('playing')) continue;
      var a = b.closest('article.msg');
      if (a && textOf(a) && speakable(textOf(a))) return b;
    }
    return null;
  }

  /* 别让长按菜单 / 多选接管这枚键的按下与右键 */
  chat.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('.msg-voice-btn')) e.stopPropagation();
  }, true);
  chat.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && e.target.closest('.msg-voice-btn')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  chat.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.msg-voice-btn') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.classList.contains('busy')) return;
    var article = btn.closest('article.msg');
    var text = textOf(article);
    if (!text) return;
    var sys = findSys();
    if (!sys) return;
    if (btn.classList.contains('playing')) { stopAll(); return; }
    stopAll();
    btn.classList.remove('failed');
    btn.classList.add('busy');
    btn.setAttribute('aria-label', '正在合成语音');
    var onEnd = function (ev) {
      resetBtn(btn);
      cancelAuto();
      if (ev && ev.natural && autoplayOn()) {
        var nb = nextButton(btn);
        if (nb) {
          autoTimer = setTimeout(function () {
            autoTimer = 0;
            if (nb.isConnected && !btn.classList.contains('playing')) nb.click();
          }, 280);
        }
      }
    };
    var onProgress = function (p) {
      if (!btn.classList.contains('playing')) return;
      var v = Math.max(0, Math.min(1, Number(p) || 0));
      btn.style.setProperty('--vp', String(v));
    };
    sys.speak(text, { contactId: activeCid(), onEnd: onEnd, onProgress: onProgress }).then(function (r) {
      btn.classList.remove('busy');
      if (r && r.ok) {
        clearPlaying(btn);
        btn.classList.add('playing');
        btn.innerHTML = ICON_STOP;
        btn.setAttribute('aria-label', '停止朗读');
        btn.title = '正在朗读 · 再点停止';
        btn.style.setProperty('--vp', '0');
        if (autoplayOn()) {
          var nb = nextButton(btn);
          if (nb && typeof sys.prefetch === 'function') {
            var nt = textOf(nb.closest('article.msg'));
            if (nt) { try { sys.prefetch(nt, { contactId: activeCid() }); } catch (e) {} }
          }
        }
      } else if (!(r && r.cancelled)) {
        resetBtn(btn);
        btn.classList.add('failed');
        btn.title = (r && r.msg) || '朗读失败，点一下重试';
        btn.setAttribute('aria-label', btn.title);
      }
    }, function () { resetBtn(btn); });
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && chat.querySelector('.msg-voice-btn.playing, .msg-voice-btn.busy')) stopAll();
  });

  window.addEventListener('storage', function (e) {
    if (!e || e.key === SYS_KEY) { lastPrefetch = ''; lastPrefetchAt = 0; schedule(); }
  });
  window.addEventListener('message', function (e) {
    if (e && e.data && typeof e.data.type === 'string') {
      if (e.data.type === SYS_EV) { lastPrefetch = ''; lastPrefetchAt = 0; schedule(); }
      else if (e.data.type === 'yanio:stop-voice') stopAll();
    }
  });
  window.addEventListener('yanio:contacts-changed', function () {
    lastPrefetch = ''; lastPrefetchAt = 0; schedule();
  });
  /* 切回桌面 / 关掉手机 / 聊天视图被收起：正在播的一句停掉，别在后台接着响 */
  function stopIfHidden() {
    if (hiddenNow()) {
      if (chat.querySelector('.msg-voice-btn.playing, .msg-voice-btn.busy')) stopAll();
      return;
    }
    maybePrefetch();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopAll();
    else { lastPrefetch = ''; lastPrefetchAt = 0; schedule(); }
  });
  window.addEventListener('pagehide', stopAll);
  try {
    var fe = window.frameElement;
    if (fe) {
      var vf = fe.closest ? fe.closest('.view-frame') : null;
      if (vf && window.MutationObserver) {
        new MutationObserver(stopIfHidden).observe(vf, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
      }
      if (window.parent && window.parent !== window && window.parent.document && window.parent.document.body && window.MutationObserver) {
        new MutationObserver(stopIfHidden).observe(window.parent.document.body, { childList: true });
      }
      setInterval(stopIfHidden, 800);
    }
  } catch (e) {}
  if (window.MutationObserver) {
    new MutationObserver(schedule).observe(chat, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
  else schedule();
  setTimeout(schedule, 300);
})();
