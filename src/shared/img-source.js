/* ============================================================
   yanio · 图片来源：系统相册 / 文件管理
   ------------------------------------------------------------
   背景：`<input type=file accept="image/*">` 在手机上被系统翻译成
   「只看图片」的意图，浏览器 / ROM 通常直接把它交给相册选择器；
   文件管理是另一个 App，只有系统给出选择器时才会出现，网页没有
   任何 API 能直接打开它，也读不到系统相册里的相簿分组。
   2026-12-24 收窄：只在字卡库批量添图时弹这张菜单。
   触屏设备上只拦带 data-srcmenu 标记的图片文件框（含包着它的 label）；
   聊天加图、头像、背景等其余选图入口一律不拦，手机上直接打开系统相册。
   这里给字卡库取图入口补一条「文件管理」通道：
     ① 触屏设备上拦下带 data-srcmenu 的图片文件框（含包着它的 label）的 click，
        preventDefault 关掉原生那条路，桌面保持原样零变化；
     ② 弹一层站内来源菜单：系统相册 / 文件管理 / 取消；
     ③ 「系统相册」＝放行原 input 照常打开（原生相册选择器，分不分组
        由系统相册定）；「文件管理」＝新起一枚**不写 accept** 也不写
        capture 的 input，系统才会把文件管理器 / 内部存储摆出来；
        原入口带 multiple 就保留多选，选完只留图片，用 DataTransfer
        写回原 input.files 再派发 change＝各入口原有监听一个字不改。
   三套视图（桌面 / 聊天 / 查手机）都引这一份，各自只在自己的
   document 里生效；iframe 内的入口由 iframe 自己那份脚本接管。
   ============================================================ */
(function () {
  'use strict';

  var IMG_EXT = /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|apng|svg|tiff?)$/i;
  var IMG_MIME = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', gif:'image/gif', webp:'image/webp', bmp:'image/bmp', heic:'image/heic', heif:'image/heif', avif:'image/avif', apng:'image/apng', svg:'image/svg+xml', tif:'image/tiff', tiff:'image/tiff' };
  var STYLE_ID = 'yis-style';
  var mask = null;
  var sheet = null;
  var tipEl = null;
  var pending = null;
  var passOnce = null;
  var keyBound = false;

  function isCoarse() {
    try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; } catch (e) {}
    return (navigator.maxTouchPoints || 0) > 0;
  }

  function isImgInput(el) {
    if (!el || el.tagName !== 'INPUT' || el.getAttribute('type') !== 'file') return false;
    if (el.disabled) return false;
    return (el.getAttribute('accept') || '').trim().toLowerCase().indexOf('image/') === 0;
  }
  /* 只给显式点名要菜单的入口看（字卡库批量添图）；其余选图直接走系统相册。 */
  function wantsMenu(el) { return isImgInput(el) && el.hasAttribute('data-srcmenu'); }

  function isImage(f) {
    if (!f) return false;
    if (String(f.type || '').toLowerCase().indexOf('image/') === 0) return true;
    return IMG_EXT.test(String(f.name || '')); // 文件管理给出来的文件 type 常为空：按扩展名认
  }

  /* 文件管理给出来的文件 type 常为空，各入口后面还爱校验 /^image\//；
     交回前按扩展名补出 MIME，避免「选到了图却提示不是图片 / 被静默忽略」。 */
  function fixMime(f) {
    if (!f) return f;
    var t = String(f.type || '').toLowerCase();
    if (t.indexOf('image/') === 0) return f;
    var m = /\.([a-z0-9]+)$/i.exec(String(f.name || ''));
    var mime = m && IMG_MIME[m[1].toLowerCase()];
    if (!mime) return f;
    try {
      return new File([f], f.name || ('image.' + m[1].toLowerCase()), {
        type: mime,
        lastModified: f.lastModified || Date.now()
      });
    } catch (e) { return f; }
  }

  function toast(msg) {
    try {
      if (window.Home && typeof window.Home.toast === 'function') { window.Home.toast(msg); return; }
    } catch (e) {}
    try {
      if (window.Y && window.Y.util && typeof window.Y.util.toast === 'function') { window.Y.util.toast(msg); return; }
    } catch (e) {}
  }

  function mkEvent(type) {
    try { return new Event(type, { bubbles: true }); } catch (e) {
      var ev = document.createEvent('Event');
      ev.initEvent(type, true, true);
      return ev;
    }
  }

  /* 把「文件管理」挑到的图片交回原入口：优先写回 files 再派发真 change
     （委托在父容器上的监听也能接到）；写不进去的内核退化为直接调 onchange。 */
  function deliver(target, files) {
    if (!target) return false;
    var list = [], i;
    for (i = 0; i < files.length; i++) if (isImage(files[i])) list.push(fixMime(files[i]));
    if (!target.multiple && list.length > 1) list = list.slice(0, 1);
    if (!list.length) { toast('这个文件不是图片，请挑 jpg / png / webp 等图片'); return false; }
    var ok = false;
    try {
      var dt = new DataTransfer();
      for (i = 0; i < list.length; i++) dt.items.add(list[i]);
      target.files = dt.files;
      if (target.files && target.files.length) {
        target.dispatchEvent(mkEvent('change'));
        ok = true;
      }
    } catch (e) {}
    if (!ok && typeof target.onchange === 'function') {
      try { target.onchange.call(target, { type: 'change', target: { files: list, value: '' } }); ok = true; } catch (e) {}
    }
    if (!ok) toast('这台设备不支持从文件管理选图，请点「系统相册」再试');
    return ok;
  }

  function fromFiles(target) {
    close();
    var inp = document.createElement('input');
    inp.type = 'file';
    /* 关键：不写 accept、不写 capture —— 类型限制一撤，系统才会把文件管理摆出来 */
    inp.multiple = !!target.multiple;
    inp.setAttribute('tabindex', '-1');
    inp.setAttribute('aria-hidden', 'true');
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    inp.addEventListener('change', function () {
      var fs = Array.prototype.slice.call(inp.files || []);
      try { inp.remove(); } catch (e) {}
      deliver(target, fs);
    });
    (document.body || document.documentElement).appendChild(inp);
    try { inp.click(); } catch (e) {
      try { inp.remove(); } catch (e2) {}
      toast('文件管理器没能打开，换一个浏览器再试');
    }
  }

  /* 个别手机浏览器 / WebView 不会为 display:none 的文件框打开选择器：
     放行前临时把它挪成离屏可见（hidden 属性也一并被内联样式盖住），点完还原。 */
  function unhideForClick(inp) {
    try {
      var cs = window.getComputedStyle ? getComputedStyle(inp) : null;
      if (cs && cs.display !== 'none') return { changed: false };
      var prev = inp.getAttribute('style');
      inp.style.cssText = (prev ? prev + ';' : '') +
        'display:block!important;position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      return { changed: true, prev: prev };
    } catch (e) { return { changed: false }; }
  }
  function restoreAfterClick(inp, info) {
    if (!info || !info.changed) return;
    try {
      if (info.prev == null) inp.removeAttribute('style');
      else inp.setAttribute('style', info.prev);
    } catch (e) {}
  }

  function fromAlbum(target) {
    close();
    passOnce = target;                 // 这一发要放行，别被自己那层捕获再拦一次
    var prev = unhideForClick(target);
    try { target.click(); } catch (e) {
      passOnce = null;
      toast('系统相册没能打开，换一个浏览器再试');
    }
    setTimeout(function () {
      restoreAfterClick(target, prev);
      if (passOnce === target) passOnce = null;
    }, 0);
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent =
      '.yis-mask{position:fixed;inset:0;z-index:2147483000;background:rgba(14,14,12,.38);display:flex;align-items:flex-end;justify-content:center;font-family:var(--font,var(--sans,-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif));color:#26241f;-webkit-tap-highlight-color:transparent}' +
      '.yis-sheet{width:100%;max-width:430px;background:#fbfaf6;border-radius:22px 22px 0 0;padding:4px 0 calc(10px + var(--safe-b, env(safe-area-inset-bottom, 0px)));box-sizing:border-box;overflow:hidden;box-shadow:0 -18px 50px -32px rgba(0,0,0,.45);animation:yis-in .18s ease-out}' +
      '@keyframes yis-in{from{transform:translateY(14px);opacity:.4}to{transform:none;opacity:1}}' +
      '.yis-head{position:relative;padding:14px 22px 10px;font-size:12px;letter-spacing:.06em;color:#8a867c}' +
      '.yis-x{position:absolute;right:8px;top:4px;width:36px;height:36px;border:0;background:transparent;color:#8a867c;font-size:22px;line-height:1;cursor:pointer}' +
      '.yis-row{display:block;width:100%;text-align:left;padding:13px 22px;border:0;border-top:1px solid rgba(38,36,31,.07);background:transparent;color:inherit;font:inherit;cursor:pointer}' +
      '.yis-row:active{background:rgba(38,36,31,.05)}' +
      '.yis-t{font-size:15px;line-height:1.4;font-weight:500}' +
      '.yis-s{font-size:12px;line-height:1.55;color:#8a867c;margin-top:3px}' +
      '.yis-cancel{display:block;width:100%;margin-top:6px;padding:15px 22px 10px;border:0;border-top:1px solid rgba(38,36,31,.08);background:transparent;color:inherit;font:inherit;font-size:15px;cursor:pointer}' +
      '.yis-cancel:active{background:rgba(38,36,31,.05)}' +
      '.yis-tip{padding:4px 22px 2px;font-size:11.5px;line-height:1.65;color:#9a958a}' +
      'html.night .yis-sheet,body.night .yis-sheet{background:#1a1b1e;color:#ece9e1}' +
      'html.night .yis-row,body.night .yis-row{border-top-color:rgba(236,233,225,.08)}' +
      'html.night .yis-cancel,body.night .yis-cancel{border-top-color:rgba(236,233,225,.1)}' +
      'html.night .yis-s,html.night .yis-head,html.night .yis-x,html.night .yis-tip,body.night .yis-s,body.night .yis-head,body.night .yis-x,body.night .yis-tip{color:#9b968c}' +
      'html.night .yis-row:active,html.night .yis-cancel:active,body.night .yis-row:active,body.night .yis-cancel:active{background:rgba(236,233,225,.06)}';
    (document.head || document.documentElement).appendChild(st);
  }

  function row(title, sub, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'yis-row';
    var t = document.createElement('div');
    t.className = 'yis-t';
    t.textContent = title;
    var s = document.createElement('div');
    s.className = 'yis-s';
    s.textContent = sub;
    b.appendChild(t);
    b.appendChild(s);
    b.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); });
    return b;
  }

  function ensureUI() {
    if (mask) return;
    ensureStyle();
    mask = document.createElement('div');
    mask.id = 'img-source-mask';
    mask.className = 'yis-mask';
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.setAttribute('aria-label', '选择图片来源');
    mask.style.display = 'none';
    sheet = document.createElement('div');
    sheet.className = 'yis-sheet';
    var head = document.createElement('div');
    head.className = 'yis-head';
    head.textContent = '选择图片来源';
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'yis-x';
    x.textContent = '×';
    x.setAttribute('aria-label', '关闭');
    x.addEventListener('click', function (ev) { ev.stopPropagation(); close(); });
    head.appendChild(x);
    sheet.appendChild(head);
    sheet.appendChild(row('系统相册', '照片、最近项目、相册分组', function () {
      var t = pending;
      if (t) fromAlbum(t);
    }));
    sheet.appendChild(row('文件管理', '文件管理器 · 内部存储 / 下载目录', function () {
      var t = pending;
      if (t) fromFiles(t);
    }));
    tipEl = document.createElement('div');
    tipEl.className = 'yis-tip';
    sheet.appendChild(tipEl);
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'yis-cancel';
    cancel.textContent = '取消';
    cancel.addEventListener('click', function (ev) { ev.stopPropagation(); close(); });
    sheet.appendChild(cancel);
    mask.appendChild(sheet);
    mask.addEventListener('click', function (ev) { if (ev.target === mask) close(); });
    (document.body || document.documentElement).appendChild(mask);
  }

  function open(target) {
    if (!target) return;
    ensureUI();
    pending = target;
    var fileRow = sheet.querySelectorAll('.yis-row')[1];
    if (fileRow) {
      var sub = fileRow.querySelector('.yis-s');
      if (sub) sub.textContent = target.multiple
        ? '文件管理器 · 可一次多选，适合批量上传'
        : '文件管理器 · 内部存储 / 下载目录';
    }
    if (tipEl) tipEl.textContent = '相册里的相簿分组归系统相册管；要按文件夹挑或一次多选，点「文件管理」。';
    mask.style.display = 'flex';
  }

  function close() {
    pending = null;
    if (mask) mask.style.display = 'none';
  }

  /* label 包着图片文件框时，click 的 target 是 label 本身，也要认出来 */
  function labelImgInput(el) {
    var lab = null;
    try { lab = el && el.closest ? el.closest('label') : null; } catch (e) { lab = null; }
    if (!lab) return null;
    var inp = null;
    try { inp = lab.control || lab.querySelector('input[type="file"]'); } catch (e) { inp = null; }
    return wantsMenu(inp) ? inp : null;
  }

  function onClick(e) {
    if (!isCoarse()) return;
    if (passOnce) {
      if (passOnce === e.target) passOnce = null;
      return;
    }
    var target = null;
    if (wantsMenu(e.target)) target = e.target;
    else target = labelImgInput(e.target);
    if (!target) return;
    if (!e.cancelable) return;
    e.preventDefault();
    open(target);
  }

  function onKey(e) {
    if ((e.key === 'Escape' || e.key === 'Esc') && mask && mask.style.display !== 'none') close();
  }

  function init() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', init, { once: true });
      return;
    }
    document.addEventListener('click', onClick, true);
    if (!keyBound) { document.addEventListener('keydown', onKey); keyBound = true; }
  }
  init();

  /* 公开给冒烟量具：直接调菜单、量过滤与转发，不必依赖真机触屏判定 */
  window.YanioImgSource = {
    open: open,
    close: close,
    deliver: deliver,
    isImage: isImage,
    fixMime: fixMime,
    isCoarse: isCoarse,
    isImgInput: isImgInput,
    wantsMenu: wantsMenu
  };
})();
