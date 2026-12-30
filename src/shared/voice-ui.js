/* yanio · 短信 / 动态私信：MiniMax 朗读入口（矢量播放 / 停止键 + 长按菜单共用）
   - 与聊天页相同口径：MiniMax 已启用 + 填了 Key + speakable 可念才出键
   - 气泡里只插 btnHTML() 返回的占位 + 按钮，事件全局委托；桌面 / 手机 iframe 共用
   - 关闭面板 / 离开应用时停掉正播的一句，避免切回桌面还在响
   - 不写任何存储 */
(function () {
  "use strict";
  var SYS_KEY = 'yanio.system.v1';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.4 6.7v10.6L17.4 12.5z"/></svg>';
  var ICON_STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.5 6.7h2.1v10.6H9.5zM13.4 6.7h2.1v10.6h-2.1z"/></svg>';

  function escAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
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
  function enabled() {
    try {
      var s = JSON.parse(localStorage.getItem(SYS_KEY) || 'null');
      var v = s && s.voice;
      if (!v || !v.on || !String(v.key || '').trim()) return false;
    } catch (e) { return false; }
    return !!findSys();
  }
  /* 常驻键开关（voice.btn，默认开）：开着时气泡带键，长按菜单不再重复出「朗读」 */
  function btnOn() {
    try {
      var s = JSON.parse(localStorage.getItem(SYS_KEY) || 'null');
      var v = s && s.voice;
      return !!v && v.btn !== false;
    } catch (e) { return false; }
  }
  /* 朗读我发的消息（voice.readMine，默认关） */
  function allowMine() {
    try {
      var s = JSON.parse(localStorage.getItem(SYS_KEY) || 'null');
      var v = s && s.voice;
      return !!(v && v.readMine);
    } catch (e) { return false; }
  }
  function speakable(text) {
    var sys = findSys();
    if (sys && typeof sys.speakable === 'function') {
      try { return !!sys.speakable(text); } catch (e) {}
    }
    return /[A-Za-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(String(text || ''));
  }
  function btnHTML(text, mine, cid) {
    if (mine && !allowMine()) return '';
    if (!enabled() || !btnOn() || !speakable(text)) return '';
    var t = String(text || '');
    return '<span class="sms-voice-guard" aria-hidden="true"></span>' +
      '<button type="button" class="sms-voice-btn" data-vtext="' + escAttr(t) +
      '" data-vcid="' + escAttr(cid || '') +
      '" aria-label="朗读这条消息" title="点一下朗读 · 再点停止">' + ICON_PLAY + '</button>';
  }
  function resetBtn(btn) {
    if (!btn) return;
    btn.classList.remove('playing', 'busy', 'failed');
    btn.style.removeProperty('--vp');
    btn.innerHTML = ICON_PLAY;
    btn.setAttribute('aria-label', '朗读这条消息');
    btn.title = '点一下朗读 · 再点停止';
  }
  function resetAll(except) {
    document.querySelectorAll('.sms-voice-btn.playing, .sms-voice-btn.busy').forEach(function (b) {
      if (b !== except) resetBtn(b);
    });
  }
  function stopAll() {
    var sys = findSys();
    if (sys && typeof sys.stopSpeak === 'function') { try { sys.stopSpeak(); } catch (e) {} }
    resetAll();
  }
  function startSpeak(text, btn, cid) {
    var t = String(text == null ? '' : text);
    var sys = findSys();
    if (!sys || !speakable(t)) return;
    stopAll();
    if (btn) {
      btn.classList.remove('failed');
      btn.classList.add('busy');
      btn.setAttribute('aria-label', '正在合成语音');
    }
    var onEnd = function () { if (btn) resetBtn(btn); };
    var onProgress = function (p) {
      if (!btn || !btn.classList.contains('playing')) return;
      var v = Math.max(0, Math.min(1, Number(p) || 0));
      btn.style.setProperty('--vp', String(v));
    };
    sys.speak(t, { contactId: cid || '', onEnd: onEnd, onProgress: onProgress }).then(function (r) {
      if (!btn) return;
      btn.classList.remove('busy');
      if (r && r.ok) {
        resetAll(btn);
        btn.classList.add('playing');
        btn.innerHTML = ICON_STOP;
        btn.setAttribute('aria-label', '停止朗读');
        btn.title = '正在朗读 · 再点停止';
        btn.style.setProperty('--vp', '0');
      } else if (!(r && r.cancelled)) {
        resetBtn(btn);
        btn.classList.add('failed');
        btn.title = (r && r.msg) || '朗读失败，点一下重试';
        btn.setAttribute('aria-label', btn.title);
      }
    }, function () { if (btn) resetBtn(btn); });
  }
  function speak(text, cid) {
    var t = String(text == null ? '' : text);
    var btns = document.querySelectorAll('.sms-voice-btn');
    var btn = null;
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].dataset.vtext === t) { btn = btns[i]; break; }
    }
    startSpeak(t, btn, cid || '');
  }

  document.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('.sms-voice-btn')) e.stopPropagation();
  }, true);
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && e.target.closest('.sms-voice-btn')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.sms-voice-btn') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.classList.contains('busy')) return;
    if (btn.classList.contains('playing')) { stopAll(); return; }
    startSpeak(btn.dataset.vtext || '', btn, btn.dataset.vcid || '');
  }, true);

  window.addEventListener('yanio:panel-close', stopAll);
  window.addEventListener('pagehide', stopAll);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.querySelector('.sms-voice-btn.playing, .sms-voice-btn.busy')) stopAll();
  });
  try {
    window.addEventListener('message', function (e) {
      if (e && e.data && e.data.type === 'yanio:stop-voice') stopAll();
    });
  } catch (e) {}

  window.YanioVoiceUI = {
    enabled: enabled,
    btnOn: btnOn,
    allowMine: allowMine,
    speakable: speakable,
    btnHTML: btnHTML,
    speak: speak,
    stop: stopAll,
    reset: resetAll
  };
})();
