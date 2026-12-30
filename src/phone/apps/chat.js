/* yanio · 梦角的手机应用：聊天（原生聊天页的对面视角）
   直接嵌入 views/chat 的 ?pov=ta，和梦女桌面上的聊天是同一套 UI 与数据。 */
(function () {
  const Y = window.Y;
  let bound = false;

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

  Y.phoneApps.register('chat', {
    render() {
      return {
        bare: true,
        title: '聊天',
        body: '<iframe class="pov-chat-frame" src="' + chatSrc() + '" title="梦角的聊天" allow="microphone; camera"></iframe>'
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
        window.addEventListener('yanio:contact-switched', function () {
          const f = document.querySelector('.pov-chat-frame');
          if (f) { try { f.src = chatSrc(); } catch (err) {} }
        });
      }
      const frame = root.querySelector('.pov-chat-frame');
      if (frame) {
        frame.addEventListener('load', function () {
          try { frame.contentWindow.postMessage('yanio:shown', '*'); } catch (e) {}
        });
      }
    }
  });
})();
