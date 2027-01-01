/* yanio · 梦角的手机应用：聊天（原生聊天页的对面视角）
   直接嵌入 views/chat 的 ?pov=ta，和梦女桌面上的聊天是同一套 UI 与数据。 */
(function () {
  const Y = window.Y;
  let bound = false;
  let activeFrame = null;
  let readyPoll = 0;
  function clearReadyPoll() {
    if (readyPoll) { clearInterval(readyPoll); readyPoll = 0; }
  }
  function markReady() {
    clearReadyPoll();
    const wrap = activeFrame && activeFrame.closest ? activeFrame.closest('.pov-chat-wrap') : null;
    if (wrap) wrap.classList.add('is-ready');
  }
  function armFrame(frame) {
    clearReadyPoll();
    activeFrame = frame || null;
    const wrap = activeFrame && activeFrame.closest ? activeFrame.closest('.pov-chat-wrap') : null;
    if (wrap) wrap.classList.remove('is-ready');
    if (!activeFrame) return;
    /* 只认聊天子页的真实就绪状态，绝不用固定秒数兜底掀开：
       部分浏览器（Edge 桌面模式 / 各型号 Android WebView）在隐藏或多层 iframe 里
       会延迟样式表，load 后 1.4s / 2.6s 时正文可能还没套上 CSS，定时器直接把
       裸 HTML（聊天设置面板、巨幅 SVG）露出来。样式与脚本就绪后聊天页会挂
       html.yanio-chat-ready 并发 yanio:view-ready；轮询只是 postMessage 丢失时的同域兜底。 */
    let tries = 0;
    readyPoll = setInterval(function () {
      const f = activeFrame;
      if (!f || !f.contentWindow) { clearReadyPoll(); return; }
      let done = false;
      try {
        const doc = f.contentDocument;
        done = !!(doc && doc.documentElement && doc.documentElement.classList.contains('yanio-chat-ready'));
      } catch (err) {}
      if (done || ++tries >= 120) {
        clearReadyPoll();
        if (done) markReady();
      }
    }, 250);
  }

  /* 和主站构建号同源（不再写死旧版本串，免得缓存里拿到上一版聊天页） */
  function chatSrc() {
    let b = '';
    try {
      const p = window.parent;
      if (p && p !== window && p.document) {
        const m = p.document.querySelector('meta[name="yanio-build"]');
        if (m && m.content) b = String(m.content).trim();
      }
    } catch (e) {}
    return '../../views/chat/index.html?pov=ta' + (b ? '&v=' + encodeURIComponent(b) : '');
  }

  /* 联系人没开通聊天账号：在手机里盖一层未开通引导，不加载聊天 iframe */
  function chatAccountGate() {
    try {
      const C = Y.contacts;
      let cid = '';
      let name = '';
      if (C) {
        if (typeof C.activeId === 'function') cid = String(C.activeId() || '');
        if (cid && typeof C.name === 'function') name = String(C.name(cid, 'chat') || '');
        if (!cid && typeof C.active === 'function') {
          const c = C.active();
          if (c) { cid = String(c.id || ''); name = String(c.name || ''); }
        }
        if (cid && typeof C.accountOn === 'function' && !C.accountOn(cid, 'chat')) {
          const p = (Y.chat && typeof Y.chat.profile === 'function') ? Y.chat.profile() : null;
          if (!name) name = String((p && p.name) || '联系人');
          const esc = Y.util && Y.util.esc ? Y.util.esc : function (v) { return String(v == null ? '' : v); };
          return '<div class="pbox-app" data-box="chat">' +
            '<header class="pbox-top">' +
              '<button class="app-back" type="button" data-app-back aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
              '<span class="pbox-top-main"><b class="pbox-title">聊天</b></span>' +
            '</header>' +
            '<div class="pbox-gate" role="status">' +
              '<b>' + esc('「' + name + '」没有开通聊天') + '</b>' +
              '<span>去桌面「联系人 → 详情」里可以随时开启这个账号，开启后这里就能看了。</span>' +
            '</div>' +
          '</div>';
        }
      }
    } catch (e) {}
    return '';
  }

  Y.phoneApps.register('chat', {
    render() {
      const gate = chatAccountGate();
      if (gate) return { bare: true, title: '聊天', body: gate };
      return {
        bare: true,
        title: '聊天',
        body: '<div class="pov-chat-wrap">' +
          '<div class="pov-chat-load" aria-hidden="true">正在打开聊天…</div>' +
          '<iframe class="pov-chat-frame" src="' + chatSrc() + '" title="梦角的聊天" allow="microphone; camera"></iframe>' +
        '</div>'
      };
    },

    bind(ctx, root) {
      if (!bound) {
        bound = true;
        window.addEventListener('message', function (e) {
          if (e && e.data === 'yanio:phone-home') {
            try { Y.phoneUI.goHome(); } catch (err) {}
          }
          if (e && e.data && e.data.type === 'yanio:phone-caught') {
            try {
              const want = String(e.data.contactId || '');
              const pd = Y.phoneData && Y.phoneData.get ? Y.phoneData.get() : null;
              /* 消息带了联系人 id 时只记到对应联系人的手机上，过期 iframe 的发包不串号 */
              if (!want || !pd || !pd.id || String(pd.id) === want) Y.phoneData.catchUsingPhone(e.data.text);
            } catch (err) {}
          }
        });
        window.addEventListener('message', function (e) {
          if (!activeFrame || !e || e.source !== activeFrame.contentWindow) return;
          const d = e.data;
          if (!d || (d.type !== 'yanio:view-ready' && d.type !== 'yanio:view-fail')) return;
          if (d.type === 'yanio:view-ready' && d.kind !== 'chat') return;
          /* view-fail 时也掀开遮罩：聊天页自带「重新加载」提示，别停在「正在打开聊天…」 */
          markReady();
        });
        window.addEventListener('yanio:contact-switched', function () {
          const f = document.querySelector('.pov-chat-frame');
          if (f) {
            armFrame(f);
            try { f.src = chatSrc(); } catch (err) {}
          }
        });
      }
      const frame = root.querySelector('.pov-chat-frame');
      if (frame) {
        armFrame(frame);
        if (!frame.dataset.chatShown) {
          frame.dataset.chatShown = '1';
          frame.addEventListener('load', function () {
            try { frame.contentWindow.postMessage('yanio:shown', '*'); } catch (e) {}
          });
        }
      }
    },
    stop() {
      clearReadyPoll();
      activeFrame = null;
    }
  });
})();
