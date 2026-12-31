/* yanio · 梦角手机：桌面相机的宿主适配层
   桌面 src/home/camera.js 在本 iframe 里原样运行，只有「存到哪、发给谁」由这里改道：
   - 存相册 → 梦角手机 d.photos（不是我的桌面相册）
   - 发给我 → 以 TA 的身份写进 yanio.chat.v1
   - 拍照设置 / 贴纸仍共用 yanio.camera.v1，和桌面相机就是同一台。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PD = Y.phoneData;
  const PHS = Y.phoneAppsShared;
  const M = Y.store && Y.store.media;

  const registry = {};
  let homeCache = PHS.home();
  let cats = Array.isArray(homeCache.photoCats) ? homeCache.photoCats.slice() : [];

  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => U.esc(s);
  const toast = (t) => U.toast(t);
  const uid = (p) => U.uid(p);

  function scenePhoto(sky1, sky2, hill, sun) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">' +
      '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">' +
      '<stop stop-color="' + sky1 + '"/><stop offset="1" stop-color="' + sky2 + '"/></linearGradient>' +
      '<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".1"/></feComponentTransfer></filter></defs>' +
      '<rect width="400" height="500" fill="url(#s)"/>' +
      '<circle cx="300" cy="110" r="38" fill="' + sun + '" opacity=".65"/>' +
      '<path d="M0 320 L90 230 L170 310 L255 210 L340 300 L400 250 L400 500 L0 500Z" fill="' + hill + '" opacity=".38"/>' +
      '<path d="M0 400 L100 325 L200 400 L300 315 L400 390 L400 500 L0 500Z" fill="' + hill + '" opacity=".62"/>' +
      '<rect width="400" height="500" filter="url(#g)" opacity=".55"/></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  /* 桌面相机写的照片是 {id,src,cap,cat,at}，手机上要落成相册条目 */
  let photosProxy = null, photosSrc = null;
  function phonePhotos() {
    const arr = PD.get().photos;
    if (photosSrc === arr && photosProxy) return photosProxy;
    photosSrc = arr;
    photosProxy = new Proxy(arr, {
      get(t, k) {
        if (k === 'unshift') return function () {
          const mapped = Array.prototype.slice.call(arguments).map(function (p) {
            if (!p || p.album || p.fromCam) return p;
            const ref = String(p.src || '');
            const isRef = ref.indexOf('mref:') === 0;
            return {
              id: p.id || uid('ph'),
              album: p.cat || '日常',
              name: p.cap || '刚拍的',
              note: '梦角用手机拍的',
              at: p.at || Date.now(),
              art: U.hash(ref + Date.now()) % 997,
              ref: isRef ? ref : '',
              src: isRef ? '' : ref,
              thumb: p.thumb || '',
              kind: p.kind || '',
              fromCam: 1
            };
          });
          return Array.prototype.unshift.apply(t, mapped);
        };
        const v = t[k];
        return typeof v === 'function' ? v.bind(t) : v;
      },
      set(t, k, v) { t[k] = v; return true; }
    });
    return photosProxy;
  }

  function persist() {
    /* 手机数据先落盘；动态 / 分类写回桌面同源数据，顶层靠 storage 事件同步 */
    let ok = true;
    try { ok = PD.save() !== false; } catch (e) { ok = false; }
    try {
      const fresh = PHS.home();
      const seen = {};
      fresh.moments.forEach(function (m) { seen[m.id] = 1; });
      homeCache.moments.forEach(function (m) { if (!seen[m.id]) fresh.moments.unshift(m); });
      fresh.photoCats = cats.slice();
      if (PHS.saveHome(fresh) === false) ok = false;
      homeCache = fresh;
    } catch (e) { ok = false; }
    return ok;
  }

  function sheetPick(opts) {
    return new Promise(function (resolve) {
      const items = (opts && opts.items) || [];
      const body = '<div class="cam-pick-list">' + items.map(function (it) {
        return '<button type="button" data-cv="' + esc(String(it.value)) + '">' + esc(it.label) + '</button>';
      }).join('') + '</div>';
      const sh = Y.ui.sheet('选择分类', body);
      let done = false;
      function finish(v) { if (done) return; done = true; sh.close(); resolve(v); }
      sh.el.addEventListener('click', function (e) {
        const b = e.target.closest('[data-cv]');
        if (b) finish(b.dataset.cv);
      });
      const root = document.getElementById('sheet-root');
      function outside(e) { if (e.target === root) { finish(null); root.removeEventListener('click', outside); } }
      root.addEventListener('click', outside);
    });
  }

  function sheetAsk(title, opts) {
    return new Promise(function (resolve) {
      const maxLen = Number(opts && opts.maxLen) || 12;
      const body = '<input type="search" class="cam-ask-input" id="cam-ask-input" maxlength="' + maxLen + '" placeholder="' + esc((opts && opts.placeholder) || '') + '">' +
        '<div class="cam-ask-btns"><button type="button" data-no>取消</button><button type="button" data-yes>确定</button></div>';
      const sh = Y.ui.sheet(title || '输入', body);
      const input = sh.el.querySelector('#cam-ask-input');
      let done = false;
      function finish(v) { if (done) return; done = true; sh.close(); resolve(v); }
      sh.el.addEventListener('click', function (e) {
        if (e.target.closest('[data-yes]')) finish(String(input.value || '').replace(/\s+/g, ' ').trim().slice(0, maxLen));
        else if (e.target.closest('[data-no]')) finish('');
      });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') finish(String(input.value || '').trim().slice(0, maxLen)); });
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 40);
    });
  }

  async function rawOf(p) {
    const raw = String((p && (p.ref || p.src)) || '');
    if (raw.indexOf('mref:') === 0 && M && M.getRaw) {
      try { return await M.getRaw(M.nameFrom(raw)) || ''; } catch (e) { return ''; }
    }
    return raw;
  }

  /* 开摄像头。关键点：iframe 里发起的 getUserMedia，权限按「iframe 这一帧」单独算——
     就算顶层已授权（桌面相机正常），iframe 也可能被单独拒掉（在授权条里点过一次禁止就常驻），
     这就是「桌面相机能用、查手机相机不行」的根因。
     解法：用 new parent.Function 把调用切到父页面的 JS realm 里执行（同源允许），
     权限就按顶层文档算，和桌面相机完全同一上下文。 */
  function parentRealmStream(constraints) {
    const p = window.parent;
    if (!p || p === window) return null;
    try {
      const f = new p.Function('c',
        'return (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)' +
        ' ? navigator.mediaDevices.getUserMedia(c)' +
        ' : Promise.reject(new Error("unsupported"));');
      return f(constraints);
    } catch (e) { return null; }
  }

  async function camStream(constraints) {
    /* 1. 先试 iframe 自己的（正常授权时一次就成） */
    const own = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    if (own) {
      try { return await navigator.mediaDevices.getUserMedia(constraints); } catch (e) {}
    }
    /* 2. 父页面 realm：权限按顶层文档算 */
    const viaRealm = parentRealmStream(constraints);
    if (viaRealm) {
      try { return await viaRealm; } catch (e) {}
    }
    /* 3. 兜底：从 iframe 直接借父页 navigator（个别浏览器按调用方文档算，能通就通） */
    const p = window.parent;
    const pOwn = p && p !== window && p.navigator && p.navigator.mediaDevices && p.navigator.mediaDevices.getUserMedia;
    if (pOwn) {
      try { return await p.navigator.mediaDevices.getUserMedia(constraints); } catch (e) {}
    }
    throw new Error('unsupported');
  }

  async function camSend(o) {
    const dataUrl = String(o.src || '');
    let ref = dataUrl, thumb = '';
    try {
      if (M && typeof M.savePhoto === 'function') {
        const res = await M.savePhoto('ta-cam', dataUrl, { maxSide: 1280 });
        if (res && res.ref) { ref = res.ref; thumb = res.thumb || ''; }
      } else if (M && M.put) ref = await M.put('ta-cam-' + uid('i'), dataUrl);
    } catch (e) {}
    /* 同一张照片也留在梦角相册里，和桌面相机的分享行为一致 */
    const d = PD.get();
    const inAlbum = (d.photos || []).some(function (p) { return p && (p.ref === ref || p.src === ref); });
    if (!inAlbum) {
      d.photos.unshift({
        id: uid('ph'), album: '日常', name: o.text || '刚拍的', note: '梦角拍下后发给你',
        at: Date.now(), art: U.hash(ref + Date.now()) % 997,
        ref: String(ref).indexOf('mref:') === 0 ? ref : '',
        src: String(ref).indexOf('mref:') === 0 ? '' : ref,
        thumb: thumb || '', fromCam: 1
      });
    }
    PD.save();
    Y.chat.push({
      from: 'ta', kind: 'pic', img: ref,
      text: o.text || '刚拍的，给你看看', fav: false, taFav: 0,
      viaPhone: 1, viaSender: 'user'
    });
  }

  const H = {
    $: (s, el) => (el || document).querySelector(s),
    esc, uid, toast, pad,
    scenePhoto,
    photoSrc: (p) => PHS.mediaSrc((p && (p.ref || p.src)) || ''),
    camAsset: (p) => '../../' + String(p).replace(/^\.\//, ''),
    camLabel(key, fallback) {
      const L = {
        save: '存进梦角相册', send: '发给你', retake: '返回相机', retakeIdle: '重拍',
        sentToast: '已发到聊天 · 在聊天里能存进你的相册'
      };
      if (key === 'save') return fallback === '已保存' ? '已存进相册' : '存进梦角相册';
      if (key === 'send') return fallback === '已发送' ? '已发给你' : '发给你';
      return L[key] || fallback;
    },
    camSend,
    camStream,
    dropPick: sheetPick,
    ask: sheetAsk,
    S: {
      get photos() { return phonePhotos(); },
      get photoCats() { return cats; },
      get moments() { return homeCache.moments; }
    },
    save: persist,
    contact() { return { name: PHS.meName() }; },
    panel: { hidden: false },
    current: 'camera',
    register(id, def) { registry[id] = def; },
    openApp(id) {
      if (id === 'album') { try { Y.phoneUI.go('album'); } catch (e) {} }
      else if (id === 'chat') { try { Y.phoneUI.go('chat'); } catch (e) {} }
    },
    openUrl(url) { try { window.parent.postMessage({ type: 'yanio:open-url', url: url }, '*'); } catch (e) {} }
  };

  window.Home = H;
  window.YanioPhoneCam = {
    build(el) {
      const def = registry.camera;
      if (!def || typeof def.build !== 'function') return false;
      def.build(el);
      return true;
    },
    rawOf,
    meName: () => PHS.meName(),
    taName: () => PHS.taName()
  };
})();
