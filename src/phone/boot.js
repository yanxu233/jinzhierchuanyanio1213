/* yanio · TA 的手机：启动（打开手机层 + 返回桌面）
   关闭 / 返回 / Escape 统一由 phone/ui.js 的 closePhone / goHome / 弹层处理：
   先停掉当前应用（相机等）和关闭弹层，再通知父页面收起手机视图。 */
(function () {
  const Y = window.Y;

  function race(ms, p) {
    return Promise.race([
      Promise.resolve(p).catch(function () {}),
      new Promise(function (resolve) { setTimeout(resolve, ms); })
    ]);
  }

  /* 桌面小组件直达手机里的某个应用（如收藏）：父页面在手机视图揭开后发来 */
  window.addEventListener('message', function (e) {
    var d = e && e.data;
    if (!d || d.type !== 'yanio:phone-open' || !d.app) return;
    try {
      if (Y.phoneUI && typeof Y.phoneUI.openApp === 'function') Y.phoneUI.openApp(String(d.app));
    } catch (err) {}
  });

  async function boot() {
    /* 图片库 / 聊天兜底读回最多各等 3 秒：慢设备或大存档也别把开手机卡成「打不开」 */
    try { await race(3000, Y.store.media.boot()); } catch (e) {}
    /* 等聊天记录的 IndexedDB 兜底读回，手机里的聊天 / 收藏 / 健康才不会读旧存档 */
    try { if (Y.chatStore && Y.chatStore.ready) await race(3000, Y.chatStore.ready); } catch (e) {}

    try {
      Y.phoneUI.open();
      try {
        /* 等延迟脚本全部执行完再报到：若入口加载器还没跑完，由它在 finishAll 里补发 */
        if (window.__yanioPhoneScriptsDone && window.parent && window.parent !== window)
          window.parent.postMessage({ type: 'yanio:phone-ready' }, '*');
      } catch (e) {}
    } catch (e) {
      console.error('[yanio] 手机打开失败', e);
      try {
        window.__yanioPhoneBootError = String((e && (e.stack || e.message)) || e).split('\n')[0].slice(0, 140);
      } catch (e2) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
