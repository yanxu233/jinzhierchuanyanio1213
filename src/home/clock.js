/* yanio · 桌面：时钟 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const pad = H.pad;
  /* ---------------- 主页时钟 ---------------- */
  function tick(){
    const d = new Date();
    const t = pad(d.getHours()) + ':' + pad(d.getMinutes());
    const c = $('#clock');
    if (c) c.textContent = t;
    const ht = $('#home-time');
    if (ht) ht.textContent = t;
    const pt = $('#panel-time');
    if (pt) pt.textContent = t;
  }
  tick();
  setInterval(function () { if (!document.hidden) tick(); }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  H.tick = tick;
})();
