/* yanio · 视频通用工具（聊天 / 朋友圈 / 动态共用）
   口径参考言字卡：视频原文件进媒体库（mref），发帖带 480px 封面与时长；
   写入前按剩余空间预估拦一下，装不下就明确提示，别写一半失败。 */
window.Y = window.Y || {};
(function () {
  "use strict";

  const POSTER_EDGE = 480;
  const ROOM_MARGIN = 1.2;

  function mimeOk(file) {
    return !!(file && /^video\//i.test(String(file.type || '')));
  }

  /* 读一段视频：时长 + 首帧封面（canvas 抓帧，最长边压到 480，JPEG 0.7） */
  function peek(file) {
    return new Promise(function (resolve) {
      if (!mimeOk(file)) { resolve(null); return; }
      let url = '';
      try { url = URL.createObjectURL(file); } catch (e) { resolve(null); return; }
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      let timer = 0;
      const out = function (meta) {
        if (timer) { clearTimeout(timer); timer = 0; }
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve(meta);
      };
      v.onerror = function () { out(null); };
      v.onloadedmetadata = function () {
        const dur = isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : 0;
        const w = v.videoWidth || 0, h = v.videoHeight || 0;
        const grab = function () {
          let poster = '';
          try {
            if (w > 0 && h > 0) {
              const edge = Math.max(w, h), scale = Math.min(1, POSTER_EDGE / edge);
              const c = document.createElement('canvas');
              c.width = Math.max(1, Math.round(w * scale));
              c.height = Math.max(1, Math.round(h * scale));
              c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
              poster = c.toDataURL('image/jpeg', 0.7);
            }
          } catch (e) { poster = ''; }
          out({ dur: dur, poster: poster, w: w, h: h });
        };
        v.onseeked = grab;
        try { v.currentTime = 0.1; } catch (e) { v.onseeked = null; grab(); }
        timer = setTimeout(function () {
          if (v.readyState < 2) { v.onseeked = null; grab(); }
        }, 2500);
      };
      v.src = url;
    });
  }

  /* 剩余空间够不够：给 1.2 倍余量；拿不到配额就不拦，让写入自己报错 */
  function roomNote(size) {
    const n = Number(size) || 0;
    if (!n || !navigator.storage || typeof navigator.storage.estimate !== 'function') {
      return Promise.resolve('');
    }
    return navigator.storage.estimate().then(function (est) {
      if (!est || !est.quota) return '';
      const free = est.quota - (est.usage || 0);
      if (Math.round(n * ROOM_MARGIN) <= free) return '';
      const fmt = function (b) { return Math.max(1, Math.round(b / 1048576)) + 'MB'; };
      return '本机剩余可用约 ' + fmt(free) + '，这段视频 ' + fmt(n) + ' 装不下：先清出地方，或换一段小一点的';
    }).catch(function () { return ''; });
  }

  /* 视频落媒体库：原文件进 IndexedDB 换 mref，封面单独存一份小图（用作列表 / 气泡） */
  function save(file, poster, namePrefix) {
    const M = window.Y && window.Y.store && window.Y.store.media;
    if (!M || typeof M.savePhoto !== 'function') return Promise.reject(new Error('media'));
    const nm = String(namePrefix || 'video');
    return M.savePhoto(nm, file, { video: true, poster: poster || '' }).then(function (res) {
      if (!res || !res.ref) throw new Error('empty');
      return { video: res.ref, poster: res.thumb || '' };
    });
  }

  window.Y.video = {
    POSTER_EDGE: POSTER_EDGE,
    mimeOk: mimeOk,
    peek: peek,
    roomNote: roomNote,
    save: save
  };
})();
