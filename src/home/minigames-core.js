/* yanio · 小游戏公共层：数据、纯规则与通用小工具
   四个小游戏（合成大西瓜 / 2048 / 消灭星星 / 连连看）共用；
   纯规则同时挂在 window.YanioMini 与 module.exports，给 tools/test-minigames.js 跑单测。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.YanioMini = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  "use strict";

  const STATS_KEY = 'yanio.minigames.v1';

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function rnd(rng) { return (typeof rng === 'function' ? rng : Math.random)(); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtScore(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ---------------- 统计：最高分 / 局数 / 最高关 + 音效设置 ---------------- */
  const MINI_IDS = ['merge', 'g2048', 'pop', 'link'];
  const ACH_DEFS = {
    merge: [
      { id: 'first', label: '第一罐', test: function (s, o) { return s.plays >= 1 || o.val > 0; } },
      { id: 'k1', label: '合成千分', test: function (s, o) { return s.best >= 1000; } },
      { id: 'k5', label: '果香满溢', test: function (s, o) { return s.best >= 5000; } }
    ],
    g2048: [
      { id: 'first', label: '第一步', test: function (s, o) { return s.plays >= 1 || o.val > 0; } },
      { id: 'k2048', label: '合出 2048', test: function (s, o) { return s.best >= 2048 || (o.tile || 0) >= 2048; } },
      { id: 'k8k', label: '数字大师', test: function (s, o) { return s.best >= 8000; } }
    ],
    pop: [
      { id: 'first', label: '点亮星星', test: function (s, o) { return s.plays >= 1 || o.val > 0; } },
      { id: 'lvl5', label: '第五关', test: function (s, o) { return (s.lvl || 0) >= 5; } },
      { id: 'k10', label: '星空猎手', test: function (s, o) { return s.best >= 10000; } }
    ],
    link: [
      { id: 'first', label: '连上第一对', test: function (s, o) { return s.plays >= 1 || o.val > 0; } },
      { id: 'clear', label: '整盘清空', test: function (s, o) { return !!o.cleared || s.best >= 500; } },
      { id: 'k3', label: '眼疾手快', test: function (s, o) { return s.best >= 3000; } }
    ]
  };
  function todayStr(d) {
    const t = d ? new Date(d) : new Date();
    const y = t.getFullYear(), m = String(t.getMonth() + 1).padStart(2, '0'), day = String(t.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }
  function blankStats() {
    return { v: 1, sound: true, vol: 70, music: true, diff: {}, solo: {}, duo: {}, daily: {}, ach: {}, skins: {}, skinSchemes: {}, skinOn: {}, games: { merge: { best: 0, plays: 0 }, g2048: { best: 0, plays: 0 }, pop: { best: 0, plays: 0, lvl: 0 }, link: { best: 0, plays: 0 } } };
  }
  const DIFF_LEVELS = [
    { id: 'easy', label: '简单' },
    { id: 'normal', label: '普通' },
    { id: 'hard', label: '困难' }
  ];
  const DIFF_DEFAULT = 'easy';
  function normDiff(id) {
    const v = String(id == null ? '' : id);
    for (let i = 0; i < DIFF_LEVELS.length; i++) if (DIFF_LEVELS[i].id === v) return v;
    return '';
  }
  function normStat(raw, id) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {
      best: Math.max(0, Math.floor(Number(src.best) || 0)),
      plays: Math.max(0, Math.floor(Number(src.plays) || 0))
    };
    if (id === 'pop') out.lvl = Math.max(0, Math.floor(Number(src.lvl) || 0));
    if (src.byDiff && typeof src.byDiff === 'object') {
      out.byDiff = {};
      DIFF_LEVELS.forEach(function (lv) {
        const one = src.byDiff[lv.id];
        if (!one || typeof one !== 'object') return;
        const rec = {
          best: Math.max(0, Math.floor(Number(one.best) || 0)),
          plays: Math.max(0, Math.floor(Number(one.plays) || 0))
        };
        if (id === 'pop') rec.lvl = Math.max(0, Math.floor(Number(one.lvl) || 0));
        out.byDiff[lv.id] = rec;
      });
    }
    return out;
  }
  function parseStats(raw) {
    let d = null;
    try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { d = null; }
    const out = blankStats();
    if (!d || typeof d !== 'object') return out;
    if (d.sound != null) out.sound = !!d.sound;
    if (d.music != null) out.music = !!d.music;
    const vol = Number(d.vol);
    if (d.vol != null && isFinite(vol)) out.vol = clamp(Math.round(vol), 0, 100);
    if (d.diff && typeof d.diff === 'object') {
      MINI_IDS.forEach(function (id) {
        const v = normDiff(d.diff[id]);
        if (v) out.diff[id] = v;
      });
    }
    const soloRaw = d.solo && typeof d.solo === 'object' ? d.solo : null;
    if (soloRaw) {
      ['merge', 'g2048', 'pop', 'link'].forEach(function (id) {
        const one = soloRaw[id];
        if (one && typeof one === 'object' && one.state && typeof one.state === 'object') out.solo[id] = one;
      });
    }
    const duoRaw = d.duo && typeof d.duo === 'object' ? d.duo : null;
    if (duoRaw) {
      ['merge', 'g2048', 'pop', 'link'].forEach(function (id) {
        const one = duoRaw[id];
        if (one && typeof one === 'object' && one.cid) out.duo[id] = one;
      });
    }
    if (d.daily && typeof d.daily === 'object') {
      Object.keys(d.daily).forEach(function (id) {
        const one = d.daily[id];
        if (!one || typeof one !== 'object' || !/^[a-z0-9]+$/i.test(id)) return;
        out.daily[id] = {
          date: String(one.date || ''),
          best: Math.max(0, Math.floor(Number(one.best) || 0)),
          plays: Math.max(0, Math.floor(Number(one.plays) || 0))
        };
        if (id === 'pop') out.daily[id].lvl = Math.max(0, Math.floor(Number(one.lvl) || 0));
      });
    }
    if (d.ach && typeof d.ach === 'object') {
      Object.keys(d.ach).forEach(function (k) {
        const one = d.ach[k];
        if (one && typeof one === 'object' && one.at) out.ach[k] = { at: Number(one.at) || 0, label: String(one.label || '成就') };
      });
    }
    /* 皮肤美化：当前生效一套 skins.<game>.<槽位> = 图片引用（mref / 小图 dataURL），
       方案 skinSchemes.<game> = [{ id, name, skins }]，skinOn.<game> 记当前选中的方案 */
    function normSkinMap(raw) {
      const m = {};
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return m;
      Object.keys(raw).forEach(function (k) {
        if (!/^[a-z0-9]+$/i.test(k)) return;
        const v = raw[k];
        if (typeof v === 'string' && v) m[k] = v;
      });
      return m;
    }
    if (d.skins && typeof d.skins === 'object') {
      MINI_IDS.forEach(function (id) {
        const m = normSkinMap(d.skins[id]);
        if (Object.keys(m).length) out.skins[id] = m;
      });
    }
    if (d.skinSchemes && typeof d.skinSchemes === 'object') {
      MINI_IDS.forEach(function (id) {
        const rawList = d.skinSchemes[id];
        if (!Array.isArray(rawList)) return;
        const list = [];
        rawList.forEach(function (one) {
          if (list.length >= 6 || !one || typeof one !== 'object') return;
          const name = String(one.name || '').trim().slice(0, 24);
          const sm = normSkinMap(one.skins);
          if (!name) return;
          const sid = typeof one.id === 'string' && /^[A-Za-z0-9_-]{2,40}$/.test(one.id) ? one.id : '';
          if (!sid || list.some(function (x) { return x.id === sid; })) return;
          list.push({ id: sid, name: name, skins: sm });
        });
        if (list.length) out.skinSchemes[id] = list;
      });
    }
    if (d.skinOn && typeof d.skinOn === 'object') {
      MINI_IDS.forEach(function (id) {
        const on = d.skinOn[id];
        if (typeof on !== 'string' || !on) return;
        /* 只保留仍存在于方案列表里的选中项，防止已删 / 已损坏的方案 id 残留 */
        if (Array.isArray(out.skinSchemes[id]) && out.skinSchemes[id].some(function (x) { return x.id === on; })) {
          out.skinOn[id] = on;
        }
      });
    }
    const gs = d.games && typeof d.games === 'object' ? d.games : null;
    if (!gs) return out;
    MINI_IDS.forEach(function (id) {
      if (gs[id]) out.games[id] = normStat(gs[id], id);
    });
    return out;
  }
  function ls() {
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) {}
    return null;
  }
  function readStats() {
    const st = ls();
    if (!st) return blankStats();
    let raw = null;
    try { raw = st.getItem(STATS_KEY); } catch (e) {}
    return parseStats(raw);
  }
  function writeStats(doc) {
    const st = ls();
    if (!st) return false;
    try {
      st.setItem(STATS_KEY, JSON.stringify(doc));
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
        try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: STATS_KEY } })); } catch (e) {}
      }
      return true;
    } catch (e) { return false; }
  }
  function stat(id) {
    return readStats().games[id] || normStat({}, id);
  }
  function diffOf(game) {
    const d = readStats();
    return (d.diff && normDiff(d.diff[game])) || DIFF_DEFAULT;
  }
  function setDiff(game, id) {
    const d = readStats();
    const v = normDiff(id) || DIFF_DEFAULT;
    if (!d.diff || typeof d.diff !== 'object') d.diff = {};
    d.diff[game] = v;
    writeStats(d);
    return v;
  }
  function diffBarHtml(game, descs) {
    const cur = diffOf(game);
    const ds = descs || {};
    const btns = DIFF_LEVELS.map(function (lv) {
      const on = lv.id === cur;
      return '<button type="button" class="mg-diff-btn' + (on ? ' on' : '') + '" data-mg-diff-level="' + lv.id + '" ' +
        'role="radio" aria-checked="' + (on ? 'true' : 'false') + '">' + lv.label + '</button>';
    }).join('');
    return '<div class="mg-diff" data-mg-diff="' + esc(game) + '">' +
      '<div class="mg-diff-head"><span class="mg-diff-title">挑战难度</span>' +
        '<em class="mg-diff-desc" data-mg-diff-desc>' + esc(ds[cur] || '') + '</em></div>' +
      '<div class="mg-diff-levels" role="radiogroup" aria-label="挑战难度">' + btns + '</div>' +
    '</div>';
  }
  function bindDiff(root, game, descs, onChange) {
    if (!root || !root.querySelector) return;
    const bar = root.querySelector('[data-mg-diff="' + game + '"]');
    if (!bar || bar.__mgDiffBound) return;
    bar.__mgDiffBound = true;
    const descEl = bar.querySelector('[data-mg-diff-desc]');
    function paint() {
      const cur = diffOf(game);
      const btns = bar.querySelectorAll('[data-mg-diff-level]');
      for (let i = 0; i < btns.length; i++) {
        const on = btns[i].getAttribute('data-mg-diff-level') === cur;
        btns[i].classList.toggle('on', on);
        btns[i].setAttribute('aria-checked', on ? 'true' : 'false');
      }
      if (descEl) descEl.textContent = (descs && descs[cur]) || '';
    }
    bar.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-mg-diff-level]') : null;
      if (!btn) return;
      const next = normDiff(btn.getAttribute('data-mg-diff-level'));
      if (!next) return;
      const prev = diffOf(game);
      if (next === prev) return;
      setDiff(game, next);
      paint();
      sfx('select');
      const lv = DIFF_LEVELS.filter(function (x) { return x.id === next; })[0];
      try {
        if (typeof window !== 'undefined' && window.YanioGamePrefs && window.YanioGamePrefs.say) {
          window.YanioGamePrefs.say('挑战难度：' + (lv ? lv.label : next));
        }
      } catch (err) {}
      try {
        if (typeof window !== 'undefined' && window.Home && typeof window.Home.toast === 'function') {
          window.Home.toast('挑战难度：' + (lv ? lv.label : next));
        }
      } catch (err) {}
      if (typeof onChange === 'function') { try { onChange(next, prev); } catch (err) {} }
    });
    paint();
  }

  /* ---------------- 皮肤美化（四款共用）：逐格换图 / 一次传一套 / 多套方案 ----------------
     skins.<game>.<槽位> 记当前生效一套（图片进媒体库，JSON 只留 mref 或极小内联图）；
     skinSchemes.<game>[] 最多 6 套方案；skinOn.<game> 记当前选中的方案。 */
  const SKIN_MAX_SCHEMES = 6;
  const SKIN_DEFS = {
    merge: { slots: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], maxEdge: 320 },
    g2048: { slots: [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048], maxEdge: 256 },
    pop: { slots: [0, 1, 2, 3, 4], maxEdge: 240 },
    link: { slots: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], maxEdge: 240 }
  };
  function skinMedia() {
    try { return (typeof window !== 'undefined' && window.Y && window.Y.store && window.Y.store.media) || null; } catch (e) { return null; }
  }
  function skinSrc(ref) {
    if (!ref) return '';
    const s = String(ref);
    if (s.indexOf('mref:') !== 0) return s;
    const media = skinMedia();
    return media && typeof media.src === 'function' ? (media.src(s) || '') : '';
  }
  function skinMap(game) {
    const d = readStats();
    return (d.skins && d.skins[game]) || {};
  }
  function skinRef(game, slot) {
    const m = skinMap(game);
    return m[String(slot)] || '';
  }
  function skinSchemesOf(game) {
    const d = readStats();
    return (d.skinSchemes && d.skinSchemes[game]) || [];
  }
  function skinSchemeOn(game) {
    const d = readStats();
    return (d.skinOn && d.skinOn[game]) || '';
  }
  function skinSlots(game) {
    const def = SKIN_DEFS[game];
    return def ? def.slots.slice() : [];
  }
  function skinCollectRefs(doc) {
    const set = {};
    if (!doc || typeof doc !== 'object') return set;
    Object.keys(doc.skins || {}).forEach(function (g) {
      const m = doc.skins[g];
      if (!m || typeof m !== 'object') return;
      Object.keys(m).forEach(function (k) { if (m[k]) set[m[k]] = 1; });
    });
    Object.keys(doc.skinSchemes || {}).forEach(function (g) {
      const list = doc.skinSchemes[g];
      if (!Array.isArray(list)) return;
      list.forEach(function (sc) {
        if (!sc || !sc.skins || typeof sc.skins !== 'object') return;
        Object.keys(sc.skins).forEach(function (k) { if (sc.skins[k]) set[sc.skins[k]] = 1; });
      });
    });
    return set;
  }
  function dropUnusedSkinRef(oldRef) {
    if (!oldRef || String(oldRef).indexOf('mref:mini-') !== 0) return;
    const doc = readStats();
    if (skinCollectRefs(doc)[oldRef]) return;
    const media = skinMedia();
    if (media && typeof media.remove === 'function') {
      try { media.remove(String(oldRef).slice(5)); } catch (e) {}
    }
  }
  function setSkinRef(game, slot, ref) {
    const doc = readStats();
    if (!doc.skins || typeof doc.skins !== 'object') doc.skins = {};
    if (!doc.skins[game] || typeof doc.skins[game] !== 'object') doc.skins[game] = {};
    const key = String(slot);
    const old = doc.skins[game][key] || '';
    if (ref) doc.skins[game][key] = ref; else delete doc.skins[game][key];
    const on = doc.skinOn && doc.skinOn[game];
    if (on && doc.skinSchemes && Array.isArray(doc.skinSchemes[game])) {
      const sc = doc.skinSchemes[game].find(function (x) { return x && x.id === on; });
      if (sc) {
        if (!sc.skins || typeof sc.skins !== 'object') sc.skins = {};
        if (ref) sc.skins[key] = ref; else delete sc.skins[key];
      }
    }
    writeStats(doc);
    if (old && old !== ref) dropUnusedSkinRef(old);
    return ref || '';
  }
  function clearSkinRef(game, slot) { return setSkinRef(game, slot, ''); }
  function useSkinScheme(game, id) {
    const doc = readStats();
    const list = (doc.skinSchemes && doc.skinSchemes[game]) || [];
    const sc = id ? list.find(function (x) { return x && x.id === id; }) : null;
    if (id && !sc) return false;
    const fresh = {};
    if (sc && sc.skins) Object.keys(sc.skins).forEach(function (k) { if (sc.skins[k]) fresh[k] = sc.skins[k]; });
    const oldMap = (doc.skins && doc.skins[game]) || {};
    if (!doc.skins || typeof doc.skins !== 'object') doc.skins = {};
    doc.skins[game] = fresh;
    if (!doc.skinOn || typeof doc.skinOn !== 'object') doc.skinOn = {};
    doc.skinOn[game] = sc ? sc.id : '';
    writeStats(doc);
    Object.keys(oldMap).forEach(function (k) { if (oldMap[k] && oldMap[k] !== fresh[k]) dropUnusedSkinRef(oldMap[k]); });
    return true;
  }
  function saveSkinScheme(game) {
    const doc = readStats();
    const cur = (doc.skins && doc.skins[game]) || {};
    const skins = {};
    Object.keys(cur).forEach(function (k) { if (cur[k]) skins[k] = cur[k]; });
    if (!Object.keys(skins).length) return { ok: false, reason: 'empty' };
    if (!doc.skinSchemes || typeof doc.skinSchemes !== 'object') doc.skinSchemes = {};
    const list = Array.isArray(doc.skinSchemes[game]) ? doc.skinSchemes[game] : [];
    if (list.length >= SKIN_MAX_SCHEMES) return { ok: false, reason: 'full' };
    let n = 1;
    while (list.some(function (s) { return s && s.name === '方案 ' + n; })) n++;
    const id = String(game).slice(0, 2) + 's' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10);
    const sc = { id: id, name: '方案 ' + n, skins: skins };
    list.push(sc);
    doc.skinSchemes[game] = list;
    if (!doc.skinOn || typeof doc.skinOn !== 'object') doc.skinOn = {};
    doc.skinOn[game] = id;
    writeStats(doc);
    return { ok: true, scheme: sc };
  }
  function deleteSkinScheme(game, id) {
    const doc = readStats();
    const list = (doc.skinSchemes && doc.skinSchemes[game]) || [];
    const i = list.findIndex(function (x) { return x && x.id === id; });
    if (i < 0) return false;
    const gone = list.splice(i, 1)[0];
    doc.skinSchemes[game] = list;
    if (doc.skinOn && doc.skinOn[game] === id) doc.skinOn[game] = '';
    writeStats(doc);
    if (gone && gone.skins) Object.keys(gone.skins).forEach(function (k) { if (gone.skins[k]) dropUnusedSkinRef(gone.skins[k]); });
    return true;
  }
  function renameSkinScheme(game, id, name) {
    const nm = String(name == null ? '' : name).trim().slice(0, 24);
    if (!nm) return false;
    const doc = readStats();
    const list = (doc.skinSchemes && doc.skinSchemes[game]) || [];
    const sc = list.find(function (x) { return x && x.id === id; });
    if (!sc) return false;
    if (sc.name === nm) return true;
    sc.name = nm;
    writeStats(doc);
    return true;
  }
  function moveSkinScheme(game, id, dir) {
    const doc = readStats();
    const list = (doc.skinSchemes && doc.skinSchemes[game]) || [];
    const i = list.findIndex(function (x) { return x && x.id === id; });
    if (i < 0) return false;
    const j = dir === 'up' ? i - 1 : (dir === 'down' ? i + 1 : i);
    if (j < 0 || j >= list.length || j === i) return false;
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    doc.skinSchemes[game] = list;
    writeStats(doc);
    return true;
  }
  function resetSkins(game) {
    const doc = readStats();
    const old = (doc.skins && doc.skins[game]) || {};
    if (!doc.skins || typeof doc.skins !== 'object') doc.skins = {};
    doc.skins[game] = {};
    const on = doc.skinOn && doc.skinOn[game];
    if (on && doc.skinSchemes && Array.isArray(doc.skinSchemes[game])) {
      const sc = doc.skinSchemes[game].find(function (x) { return x && x.id === on; });
      if (sc) sc.skins = {};
    }
    writeStats(doc);
    Object.keys(old).forEach(function (k) { if (old[k]) dropUnusedSkinRef(old[k]); });
    return true;
  }
  function readSkinImage(file, maxEdge) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      const okType = /^image\//.test(file.type || '') || /\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i.test(file.name || '');
      if (!okType) return resolve('');
      if (file.size > 15 * 1024 * 1024) return resolve('');
      const reader = new FileReader();
      reader.onerror = function () { resolve(''); };
      reader.onload = function () {
        const src = String(reader.result || '');
        if (!src || src.indexOf('data:') !== 0) return resolve(src || '');
        /* GIF 原样保留动图（DOM 牌面可动；canvas 合成只取首帧）；不压成静态 webp */
        if (/^data:image\/gif/i.test(src)) return resolve(src);
        const img = new Image();
        img.onerror = function () { resolve(''); };
        img.onload = function () {
          try {
            const w = img.naturalWidth || img.width || 0, h = img.naturalHeight || img.height || 0;
            if (!w || !h) return resolve(src);
            const edge = maxEdge || 256;
            const k = Math.min(1, edge / Math.max(w, h));
            if (k >= 1 && src.length < 180000) return resolve(src);
            const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
            const cv = document.createElement('canvas');
            cv.width = tw; cv.height = th;
            const ctx = cv.getContext('2d');
            if (!ctx) return resolve(src);
            ctx.clearRect(0, 0, tw, th);
            ctx.drawImage(img, 0, 0, tw, th);
            let out = '';
            try { out = cv.toDataURL('image/webp', 0.88); } catch (e) { out = ''; }
            if (!out || out.indexOf('data:image/webp') !== 0) {
              try { out = cv.toDataURL('image/png'); } catch (e) { out = ''; }
            }
            if (!out) out = src;
            if (src.length < out.length && /^data:image\/(png|webp)/i.test(src)) out = src;
            cv.width = cv.height = 0;
            resolve(out);
          } catch (e) { resolve(src); }
        };
        img.src = src;
      };
      try { reader.readAsDataURL(file); } catch (e) { resolve(''); }
    });
  }
  async function putSkinImage(game, slot, dataUrl) {
    if (!dataUrl) return '';
    const media = skinMedia();
    if (!media || typeof media.put !== 'function') return dataUrl;
    try {
      const ref = await media.put('mini-' + game + '-' + slot + '-' + Date.now(), dataUrl);
      return ref || dataUrl;
    } catch (e) { return dataUrl; }
  }
  function mountSkin(root, game, cfg) {
    if (!root || typeof root.querySelector !== 'function') return;
    cfg = cfg || {};
    const host = root.querySelector(cfg.hostSel || '.mg-skin-host');
    if (!host) return;
    const slots = Array.isArray(cfg.slots) ? cfg.slots.slice() : skinSlots(game);
    const maxEdge = cfg.maxEdge || ((SKIN_DEFS[game] && SKIN_DEFS[game].maxEdge) || 280);
    let pickSlot = null, busy = false, renaming = '';
    host.innerHTML =
      '<div class="mg-skin-row"><button type="button" class="mg-btn mg-skin-toggle" data-mg-skin-toggle aria-expanded="false">' +
        esc(cfg.label || '皮肤 · 用自己的图') + '</button></div>' +
      '<div class="mg-skin-panel" data-mg-skin-panel hidden><div class="mg-skin-panel-in"></div></div>' +
      '<input type="file" accept="image/*" hidden data-mg-skin-file>' +
      '<input type="file" accept="image/*" multiple hidden data-mg-skin-batch>';
    const toggle = host.querySelector('[data-mg-skin-toggle]');
    const panel = host.querySelector('[data-mg-skin-panel]');
    const panelIn = host.querySelector('.mg-skin-panel-in');
    const fileOne = host.querySelector('[data-mg-skin-file]');
    const fileMany = host.querySelector('[data-mg-skin-batch]');
    function paint() {
      const doc = readStats();
      const map = (doc.skins && doc.skins[game]) || {};
      const on = (doc.skinOn && doc.skinOn[game]) || '';
      const list = (doc.skinSchemes && doc.skinSchemes[game]) || [];
      let chips = '<button type="button" class="mg-skin-chip' + (on === '' ? ' on' : '') + '" data-mg-skin-use="" aria-pressed="' +
        (on === '' ? 'true' : 'false') + '">' + esc(cfg.defaultLabel || '默认') + '</button>';
      list.forEach(function (sc, idx) {
        const isOn = sc.id === on;
        chips += '<span class="mg-skin-scheme' + (isOn ? ' on' : '') + '">';
        if (renaming === sc.id) {
          chips += '<input class="mg-skin-rename-input" type="text" maxlength="24" data-mg-skin-rename-input="' +
            esc(sc.id) + '" value="' + esc(sc.name) + '" aria-label="方案名称">';
        } else {
          chips += '<button type="button" class="mg-skin-chip' + (isOn ? ' on' : '') + '" data-mg-skin-use="' +
            esc(sc.id) + '" aria-pressed="' + (isOn ? 'true' : 'false') + '">' + esc(sc.name) + '</button>';
        }
        chips += '<button type="button" class="mg-skin-mini" data-mg-skin-rename="' + esc(sc.id) +
          '" aria-label="重命名' + esc(sc.name) + '" title="重命名">✎</button>' +
          '<button type="button" class="mg-skin-mini" data-mg-skin-del="' + esc(sc.id) +
          '" aria-label="删除' + esc(sc.name) + '" title="删除">×</button>';
        if (isOn) {
          chips += '<button type="button" class="mg-skin-mini" data-mg-skin-move="up" data-mg-skin-id="' + esc(sc.id) +
            '" aria-label="上移方案" title="上移"' + (idx <= 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="mg-skin-mini" data-mg-skin-move="down" data-mg-skin-id="' + esc(sc.id) +
            '" aria-label="下移方案" title="下移"' + (idx >= list.length - 1 ? ' disabled' : '') + '>↓</button>';
        }
        chips += '</span>';
      });
      chips += '<button type="button" class="mg-skin-chip add" data-mg-skin-save>＋存为方案</button>' +
        '<button type="button" class="mg-skin-chip add" data-mg-skin-batch-btn>一次传一套</button>';
      let cells = '';
      slots.forEach(function (slot) {
        const ref = map[String(slot)] || '';
        const src = skinSrc(ref);
        const name = cfg.slotName ? cfg.slotName(slot) : String(slot);
        cells += '<div class="mg-skin-cell' + (ref ? ' has' : '') + '">' +
          '<button type="button" class="mg-skin-pick" data-mg-skin-slot="' + esc(String(slot)) +
            '" aria-label="' + esc((ref ? '更换' : '上传') + name + '的图片') + '">' +
            (src ? '<img src="' + esc(src) + '" alt="" draggable="false">'
              : (cfg.slotHtml ? cfg.slotHtml(slot) : '<i class="mg-skin-face"></i>')) +
            (cfg.showNames === false ? '' : '<span>' + esc(name) + '</span>') +
          '</button>' +
          (ref ? '<button type="button" class="mg-skin-clear" data-mg-skin-clear="' + esc(String(slot)) +
            '" aria-label="把' + esc(name) + '恢复默认" title="恢复默认">×</button>' : '') +
          '</div>';
      });
      panelIn.innerHTML =
        '<div class="mg-skin-head"><b>皮肤美化</b><span>用自己的图替换默认图案 · 只存在本机</span></div>' +
        '<div class="mg-skin-chips">' + chips + '</div>' +
        (cfg.hint ? '<p class="mg-skin-tip">' + esc(cfg.hint) + '</p>' : '') +
        '<div class="mg-skin-grid">' + cells + '</div>' +
        '<button type="button" class="mg-btn sm mg-skin-reset" data-mg-skin-reset>' + esc(cfg.resetLabel || '这套全部恢复默认') + '</button>';
    }
    function notify() {
      if (!host.isConnected) return;
      if (typeof cfg.onChange === 'function') { try { cfg.onChange(); } catch (e) {} }
      if (!panel.hidden) paint();
    }
    function toast(msg) {
      try { if (typeof window !== 'undefined' && window.Home && typeof window.Home.toast === 'function') window.Home.toast(msg); } catch (e) {}
    }
    function commitRename(inp) {
      if (!inp) return;
      const id = inp.getAttribute('data-mg-skin-rename-input') || '';
      if (!id || renaming !== id) return;
      const name = String(inp.value || '').trim().slice(0, 24);
      renaming = '';
      if (!name) { paint(); return; }
      const old = (skinSchemesOf(game).find(function (x) { return x.id === id; }) || {}).name || '';
      if (name === old) { paint(); return; }
      if (renameSkinScheme(game, id, name)) {
        paint();
        toast('已命名为「' + name + '」');
      } else paint();
    }
    async function applyFile(slot, file) {
      if (!file) return 'read';
      if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|avif|svg)$/i.test(file.name || '')) return 'type';
      if (file.size > 15 * 1024 * 1024) return 'big';
      const data = await readSkinImage(file, maxEdge);
      if (!data) return 'read';
      const ref = await putSkinImage(game, slot, data);
      if (!ref) return 'save';
      setSkinRef(game, slot, ref);
      return 'ok';
    }
    async function handleOne(file) {
      if (busy) return;
      const slot = pickSlot; pickSlot = null;
      if (slot == null || !file) return;
      busy = true;
      host.classList.add('is-busy');
      try {
        const res = await applyFile(slot, file);
        notify();
        if (res === 'ok') toast('已换上皮肤');
        else if (res === 'type') toast('请选择一张图片');
        else if (res === 'big') toast('图片太大，换一张 15MB 以内的');
        else if (res === 'read') toast('这张图读不出来');
        else toast('这张图存不下来');
      } finally { busy = false; host.classList.remove('is-busy'); }
    }
    async function handleMany(fileList) {
      if (busy) return;
      const all = Array.prototype.slice.call(fileList || []);
      if (!all.length) return;
      const files = all.slice(0, slots.length);
      const extra = Math.max(0, all.length - slots.length);
      busy = true;
      host.classList.add('is-busy');
      let ok = 0, fail = 0, big = 0;
      try {
        for (let i = 0; i < files.length; i++) {
          const res = await applyFile(slots[i], files[i]);
          if (res === 'ok') ok++;
          else { fail++; if (res === 'big') big++; }
        }
        notify();
        const bits = [];
        if (ok) bits.push('已换上 ' + ok + ' 张');
        if (fail) bits.push((big ? big + ' 张超过 15MB、' : '') + '共 ' + fail + ' 张没用上');
        if (extra) bits.push('多的 ' + extra + ' 张忽略（最多 ' + slots.length + ' 张）');
        toast(bits.length ? bits.join('；') : '没有可用的图片');
      } finally { busy = false; host.classList.remove('is-busy'); }
    }
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
      if (!panel.hidden) paint();
      else renaming = '';
    });
    panel.addEventListener('click', function (e) {
      e.stopPropagation();
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-mg-skin-rename-input]')) return;
      const del = t.closest('[data-mg-skin-del]');
      if (del) {
        e.stopPropagation();
        const id = del.getAttribute('data-mg-skin-del');
        if (renaming === id) renaming = '';
        if (deleteSkinScheme(game, id)) { paint(); notify(); toast('已删掉这套方案'); }
        return;
      }
      const rn = t.closest('[data-mg-skin-rename]');
      if (rn) {
        renaming = rn.getAttribute('data-mg-skin-rename') || '';
        paint();
        const inp = panel.querySelector('[data-mg-skin-rename-input]');
        if (inp) { try { inp.focus(); inp.select(); } catch (err) {} }
        return;
      }
      const mv = t.closest('[data-mg-skin-move]');
      if (mv) {
        const id = mv.getAttribute('data-mg-skin-id') || '';
        const dir = mv.getAttribute('data-mg-skin-move') || '';
        if (moveSkinScheme(game, id, dir)) paint();
        return;
      }
      const clear = t.closest('[data-mg-skin-clear]');
      if (clear) {
        e.stopPropagation();
        const slot = clear.getAttribute('data-mg-skin-clear');
        clearSkinRef(game, slot);
        paint(); notify();
        toast('已恢复默认');
        return;
      }
      const use = t.closest('[data-mg-skin-use]');
      if (use) {
        const id = use.getAttribute('data-mg-skin-use') || '';
        if (useSkinScheme(game, id)) {
          paint(); notify();
          const list = skinSchemesOf(game);
          const sc = id ? list.find(function (x) { return x.id === id; }) : null;
          toast(sc ? ('已切到「' + sc.name + '」') : ('已切回' + (cfg.defaultLabel || '默认')));
        }
        return;
      }
      if (t.closest('[data-mg-skin-save]')) {
        const res = saveSkinScheme(game);
        if (!res.ok) { toast(res.reason === 'full' ? '方案最多存 6 套，删一套再存' : '先传几张图再存'); return; }
        paint(); notify();
        toast('已存「' + res.scheme.name + '」，随时切');
        return;
      }
      if (t.closest('[data-mg-skin-batch-btn]')) {
        fileMany.value = '';
        fileMany.click();
        return;
      }
      if (t.closest('[data-mg-skin-reset]')) {
        resetSkins(game);
        paint(); notify();
        toast('已恢复' + (cfg.defaultLabel || '默认'));
        return;
      }
      const slotBtn = t.closest('[data-mg-skin-slot]');
      if (slotBtn) {
        pickSlot = slotBtn.getAttribute('data-mg-skin-slot');
        fileOne.value = '';
        fileOne.click();
      }
    });
    panel.addEventListener('keydown', function (e) {
      const inp = e.target && e.target.closest ? e.target.closest('[data-mg-skin-rename-input]') : null;
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); commitRename(inp); }
      else if (e.key === 'Escape') { e.preventDefault(); renaming = ''; paint(); }
    });
    panel.addEventListener('focusout', function (e) {
      const inp = e.target && e.target.closest ? e.target.closest('[data-mg-skin-rename-input]') : null;
      if (inp) commitRename(inp);
    });
    fileOne.addEventListener('change', function () { handleOne(fileOne.files && fileOne.files[0]); });
    fileMany.addEventListener('change', function () { handleMany(fileMany.files); });
    function onMedia(ev) {
      const d = ev && ev.detail;
      if (d && d.ref && String(d.ref).indexOf('mref:mini-') !== 0) return;
      notify();
    }
    window.addEventListener('yanio-media-loaded', onMedia);
    window.addEventListener('yanio-media-updated', onMedia);
    function cleanup() {
      window.removeEventListener('yanio-media-loaded', onMedia);
      window.removeEventListener('yanio-media-updated', onMedia);
    }
    window.addEventListener('yanio:panel-close', cleanup, { once: true });
    root.__mgSkinCleanup = cleanup;
    if (!panel.hidden) paint();
  }
  function soloLoad(game) {
    const d = readStats();
    return d.solo && d.solo[game] && typeof d.solo[game] === 'object' ? d.solo[game] : null;
  }
  function soloSet(game, data) {
    const d = readStats();
    if (!d.solo || typeof d.solo !== 'object') d.solo = {};
    if (data == null) delete d.solo[game]; else d.solo[game] = data;
    return writeStats(d);
  }
  function duoLoad(game) {
    const d = readStats();
    return d.duo && d.duo[game] && typeof d.duo[game] === 'object' ? d.duo[game] : null;
  }
  function duoSet(game, data) {
    const d = readStats();
    if (!d.duo || typeof d.duo !== 'object') d.duo = {};
    if (data == null) delete d.duo[game]; else d.duo[game] = data;
    return writeStats(d);
  }
  function unachieved(doc, id, label) {
    if (!doc.ach || typeof doc.ach !== 'object') doc.ach = {};
    if (doc.ach[id]) return false;
    doc.ach[id] = { at: Date.now(), label: label || '成就' };
    return true;
  }
  function record(id, score, lvl, opts) {
    opts = opts || {};
    const doc = readStats();
    const g = doc.games[id] || (doc.games[id] = normStat({}, id));
    const diff = normDiff(opts.diff) || 'normal';
    if (!g.byDiff || typeof g.byDiff !== 'object') g.byDiff = {};
    let dg = g.byDiff[diff];
    if (!dg || typeof dg !== 'object') dg = g.byDiff[diff] = normStat({}, id);
    const val = Math.max(0, Math.floor(Number(score) || 0));
    const prevBest = g.best;
    const prevDiffBest = dg.best;
    if (!opts.noPlay) { g.plays += 1; dg.plays += 1; }
    if (val > g.best) g.best = val;
    if (val > dg.best) dg.best = val;
    if (id === 'pop') {
      const l = Math.max(0, Math.floor(Number(lvl) || 0));
      if (l > (g.lvl || 0)) g.lvl = l;
      if (lvl != null) g.lvl = Math.max(g.lvl || 0, l);
      if (l > (dg.lvl || 0)) dg.lvl = l;
      if (lvl != null) dg.lvl = Math.max(dg.lvl || 0, l);
    }
    const today = todayStr();
    if (!doc.daily || typeof doc.daily !== 'object') doc.daily = {};
    let day = doc.daily[id];
    if (!day || day.date !== today) {
      day = doc.daily[id] = { date: today, best: 0, plays: 0 };
      if (id === 'pop') day.lvl = 0;
    }
    day.plays += 1;
    if (val > day.best) day.best = val;
    if (id === 'pop') day.lvl = Math.max(day.lvl || 0, g.lvl || 0);
    const unlocked = [];
    (ACH_DEFS[id] || []).forEach(function (a) {
      /* 简单难度只解锁「第一次」类成就；分数 / 关卡 / 通关类成就要在普通或困难完成 */
      if (diff === 'easy' && a.id !== 'first') return;
      if (a.test(dg, { val: val, tile: opts.tile || 0, cleared: !!opts.cleared })) {
        if (unachieved(doc, id + '.' + a.id, a.label)) unlocked.push(a.label);
      }
    });
    writeStats(doc);
    return {
      best: g.best, plays: g.plays, lvl: g.lvl || 0, diff: diff,
      diffBest: dg.best, diffPlays: dg.plays, diffLvl: dg.lvl || 0,
      newBest: val > prevBest, newDiffBest: val > prevDiffBest,
      dailyBest: day.best, dailyPlays: day.plays, unlocked: unlocked
    };
  }
  function statForDiff(id, diff) {
    const s = stat(id);
    const d = normDiff(diff) || DIFF_DEFAULT;
    const one = s.byDiff && s.byDiff[d] ? s.byDiff[d] : null;
    return {
      diff: d,
      best: one ? (one.best || 0) : 0,
      plays: one ? (one.plays || 0) : 0,
      lvl: one ? (one.lvl || 0) : 0,
      all: s
    };
  }
  function daily(id) {
    const d = readStats();
    const today = todayStr();
    const one = d.daily && d.daily[id];
    if (!one || one.date !== today) {
      const out = { date: today, best: 0, plays: 0 };
      if (id === 'pop') out.lvl = 0;
      return out;
    }
    return one;
  }
  function achievements() {
    const d = readStats();
    const out = [], seen = {};
    MINI_IDS.forEach(function (id) {
      (ACH_DEFS[id] || []).forEach(function (a) {
        const key = id + '.' + a.id;
        seen[key] = 1;
        out.push({ id: key, label: a.label, game: id, at: d.ach[key] ? d.ach[key].at : 0 });
      });
    });
    Object.keys(d.ach || {}).forEach(function (key) {
      if (seen[key]) return;
      out.push({ id: key, label: (d.ach[key] && d.ach[key].label) || '成就', game: key.split('.')[0], at: d.ach[key].at || 1 });
    });
    return out;
  }
  function achievementCount() {
    const list = achievements();
    return { got: list.filter(function (a) { return a.at > 0; }).length, total: list.length };
  }
  function dailyTasks() {
    const d = readStats();
    const today = todayStr();
    let totalPlays = 0, gamesPlayed = 0;
    Object.keys(d.daily || {}).forEach(function (k) {
      const one = d.daily[k];
      if (!one || one.date !== today) return;
      const n = Math.max(0, Math.floor(Number(one.plays) || 0));
      if (n > 0) gamesPlayed += 1;
      totalPlays += n;
    });
    return [
      { id: 'play1', label: '玩 1 局小游戏', done: totalPlays >= 1 },
      { id: 'play2', label: '玩 2 局小游戏', done: totalPlays >= 2 },
      { id: 'try2', label: '尝试 2 款游戏', done: gamesPlayed >= 2 }
    ];
  }
  function achText(unlocked) {
    return (Array.isArray(unlocked) && unlocked.length) ? ' · 成就解锁：' + unlocked.join('、') : '';
  }
  function dailyBarHtml(id) {
    const day = daily(id);
    const ac = achievementCount();
    const tasks = dailyTasks();
    const done = tasks.filter(function (t) { return t.done; }).length;
    const list = achievements().map(function (a) {
      return '<span class="mg-ach-item' + (a.at > 0 ? ' on' : '') + '">' + (a.at > 0 ? '✓ ' : '· ') + esc(a.label) + '</span>';
    }).join('');
    return '<div class="mg-daily" data-game="' + id + '"><span>今日最佳 <b>' + fmtScore(day.best) + '</b> 分 · ' + day.plays + ' 局</span>' +
      '<span>' + (id === 'pop' ? '今日第 ' + (day.lvl || 0) + ' 关' : '每日挑战') + ' · 任务 ' + done + '/' + tasks.length + ' · 成就 ' + ac.got + '/' + ac.total + '</span>' +
      '<details class="mg-ach"><summary>每日任务与成就</summary>' +
        '<div class="mg-ach-tasks">' + tasks.map(function (t) { return '<span class="mg-ach-item' + (t.done ? ' on' : '') + '">' + (t.done ? '✓ ' : '· ') + esc(t.label) + '</span>'; }).join('') + '</div>' +
        '<div class="mg-ach-list">' + list + '</div>' +
      '</details></div>';
  }
  function recordOther(game, score, opts) {
    opts = opts || {};
    const doc = readStats();
    const today = todayStr();
    if (!doc.daily || typeof doc.daily !== 'object') doc.daily = {};
    let day = doc.daily[game];
    if (!day || day.date !== today) day = doc.daily[game] = { date: today, best: 0, plays: 0 };
    const val = Math.max(0, Math.floor(Number(score) || 0));
    day.plays += 1;
    const newBest = val > day.best;
    if (newBest) day.best = val;
    const unlocked = [];
    (opts.ach || []).forEach(function (a) {
      if (!a || !a.id) return;
      if (unachieved(doc, game + '.' + a.id, a.label)) unlocked.push(a.label);
    });
    writeStats(doc);
    return { best: day.best, plays: day.plays, newBest: newBest, unlocked: unlocked };
  }
  function fmtStats(id) {
    const s = stat(id);
    if (id === 'pop') return '最高 ' + fmtScore(s.best) + ' 分 · 第 ' + (s.lvl || 0) + ' 关 · ' + s.plays + ' 局';
    return '最高 ' + fmtScore(s.best) + ' 分 · ' + s.plays + ' 局';
  }

  /* ---------------- 2048 纯规则 ---------------- */
  function slide2048(grid, dir) {
    const out = [].slice.call(grid);
    let moved = false, gain = 0;
    const mergedAt = [];
    for (let i = 0; i < 4; i++) {
      const idx = [];
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') idx.push(i * 4 + j);
        else if (dir === 'right') idx.push(i * 4 + (3 - j));
        else if (dir === 'up') idx.push(j * 4 + i);
        else idx.push((3 - j) * 4 + i);
      }
      const vals = [];
      for (let k = 0; k < 4; k++) if (out[idx[k]]) vals.push(out[idx[k]]);
      const merged = [];
      const mergedPos = [];
      for (let k = 0; k < vals.length; k++) {
        if (k + 1 < vals.length && vals[k] === vals[k + 1]) {
          const v = vals[k] * 2;
          mergedPos.push(merged.length);
          merged.push(v);
          gain += v;
          k++;
        } else merged.push(vals[k]);
      }
      if (moved === false) { /* keep */ }
      for (let k = 0; k < 4; k++) {
        const v = k < merged.length ? merged[k] : 0;
        if (out[idx[k]] !== v) {
          out[idx[k]] = v;
          moved = true;
        }
        if (k < merged.length && mergedPos.indexOf(k) >= 0) mergedAt.push(idx[k]);
      }
    }
    return { grid: out, gain: gain, moved: moved, mergedAt: mergedAt };
  }
  function empty2048(grid) {
    const out = [];
    for (let i = 0; i < 16; i++) if (!grid[i]) out.push(i);
    return out;
  }
  function spawn2048(grid, rng, p4) {
    const empty = empty2048(grid);
    if (!empty.length) return -1;
    const idx = empty[Math.floor(rnd(rng) * empty.length) % empty.length];
    const fourP = p4 == null ? 0.1 : Math.max(0, Math.min(1, Number(p4) || 0));
    grid[idx] = rnd(rng) >= fourP ? 2 : 4;
    return idx;
  }
  function new2048(rng, p4) {
    const g = new Array(16).fill(0);
    spawn2048(g, rng, p4);
    spawn2048(g, rng, p4);
    return g;
  }
  function has2048Move(grid) {
    for (let i = 0; i < 16; i++) {
      if (!grid[i]) return true;
      const r = Math.floor(i / 4), c = i % 4;
      if (c < 3 && grid[i] === grid[i + 1]) return true;
      if (r < 3 && grid[i] === grid[i + 4]) return true;
    }
    return false;
  }

  /* ---------------- 消灭星星纯规则 ---------------- */
  const POP_N = 10;
  function popLevelTarget(l, diff) {
    const lv = Math.max(1, l | 0);
    const d = normDiff(diff) || 'normal';
    const mul = d === 'easy' ? 0.6 : (d === 'hard' ? 1.35 : 1);
    return Math.round((800 + (lv - 1) * 400) * mul / 10) * 10;
  }
  function popLevelColors(l, diff) {
    const lv = Math.max(1, l | 0);
    const d = normDiff(diff) || 'normal';
    if (d === 'easy') return Math.min(4, 3 + Math.floor((lv - 1) / 4));
    if (d === 'hard') return Math.min(5, 4 + Math.floor((lv - 1) / 3));
    return Math.min(5, 3 + Math.floor((lv - 1) / 3));
  }
  const POP_CLEAR_BONUS = 2000;
  function popGroups(grid, n) {
    n = n || POP_N;
    const seen = new Array(n * n).fill(false);
    const out = [];
    for (let i = 0; i < n * n; i++) {
      if (grid[i] < 0 || seen[i]) continue;
      const col = grid[i];
      const stack = [i], grp = [];
      seen[i] = true;
      while (stack.length) {
        const x = stack.pop();
        grp.push(x);
        const r = Math.floor(x / n), c = x % n;
        if (r > 0 && !seen[x - n] && grid[x - n] === col) { seen[x - n] = true; stack.push(x - n); }
        if (r < n - 1 && !seen[x + n] && grid[x + n] === col) { seen[x + n] = true; stack.push(x + n); }
        if (c > 0 && !seen[x - 1] && grid[x - 1] === col) { seen[x - 1] = true; stack.push(x - 1); }
        if (c < n - 1 && !seen[x + 1] && grid[x + 1] === col) { seen[x + 1] = true; stack.push(x + 1); }
      }
      if (grp.length >= 2) out.push(grp);
    }
    return out;
  }
  function popAfterPop(grid, group, n) {
    n = n || POP_N;
    const g = grid.slice();
    group.forEach(function (i) { g[i] = -1; });
    const cols = [];
    for (let c = 0; c < n; c++) {
      const col = [];
      for (let r = n - 1; r >= 0; r--) if (g[r * n + c] >= 0) col.push(g[r * n + c]);
      cols.push(col);
    }
    const live = cols.filter(function (a) { return a.length; });
    const out = new Array(n * n).fill(-1);
    live.forEach(function (col, nc) {
      col.forEach(function (v, i) { out[(n - 1 - i) * n + nc] = v; });
    });
    return out;
  }
  function popScore(n) { return n * n * 5; }

  /* ---------------- 连连看纯规则 ---------------- */
  function linkFindPath(kinds, rows, cols, a, b) {
    if (a === b || !kinds || kinds[a] == null || kinds[b] == null || kinds[a] < 0 || kinds[b] < 0) return null;
    const R = rows + 2, C = cols + 2;
    const occ = new Uint8Array(R * C);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (kinds[r * cols + c] != null && kinds[r * cols + c] >= 0) occ[(r + 1) * C + (c + 1)] = 1;
      }
    }
    const ar = Math.floor(a / cols) + 1, ac = a % cols + 1;
    const br = Math.floor(b / cols) + 1, bc = b % cols + 1;
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    /* 状态必须带到达方向：同一格用更少转折但从另一个方向到达时，不能剪掉后续路径 */
    const best = new Uint8Array(R * C * 4).fill(9);
    const queue = [];
    let head = 0;
    function addState(r, c, dir, turns, parent) {
      const key = (r * C + c) * 4 + dir;
      if (turns > 2 || turns >= best[key]) return;
      best[key] = turns;
      queue.push({ r: r, c: c, dir: dir, turns: turns, parent: parent });
    }
    function pathFrom(start, end, lastIdx) {
      const cells = [];
      for (let k = lastIdx; k >= 0; k = queue[k].parent) {
        const q = queue[k];
        cells.push([q.r, q.c]);
      }
      cells.reverse();
      cells.unshift([start[0], start[1]]);
      cells.push([end[0], end[1]]);
      const pts = [cells[0]];
      for (let i = 1; i < cells.length - 1; i++) {
        const p = cells[i - 1], m = cells[i], n = cells[i + 1];
        if (m[0] - p[0] !== n[0] - m[0] || m[1] - p[1] !== n[1] - m[1]) pts.push(m);
      }
      pts.push(cells[cells.length - 1]);
      return pts;
    }
    const startCell = [ar, ac], targetCell = [br, bc];
    for (let d = 0; d < 4; d++) {
      const nr = ar + DIRS[d][0], nc = ac + DIRS[d][1];
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      if (occ[nr * C + nc] && !(nr === br && nc === bc)) continue;
      if (nr === br && nc === bc) return { turns: 0, pts: pathFrom(startCell, targetCell, -1) };
      addState(nr, nc, d, 0, -1);
    }
    while (head < queue.length) {
      const cur = queue[head];
      const curIdx = head++;
      const key = (cur.r * C + cur.c) * 4 + cur.dir;
      if (best[key] !== cur.turns) continue;
      for (let d = 0; d < 4; d++) {
        const nt = cur.turns + (d === cur.dir ? 0 : 1);
        if (nt > 2) continue;
        const nr = cur.r + DIRS[d][0], nc = cur.c + DIRS[d][1];
        if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
        if (occ[nr * C + nc] && !(nr === br && nc === bc)) continue;
        if (nr === br && nc === bc) return { turns: nt, pts: pathFrom(startCell, targetCell, curIdx) };
        addState(nr, nc, d, nt, curIdx);
      }
    }
    return null;
  }
  function linkMatches(kinds, rows, cols) {
    const out = [];
    for (let i = 0; i < kinds.length; i++) {
      if (kinds[i] == null || kinds[i] < 0) continue;
      for (let j = i + 1; j < kinds.length; j++) {
        if (kinds[j] == null || kinds[j] !== kinds[i]) continue;
        if (linkFindPath(kinds, rows, cols, i, j)) out.push([i, j]);
      }
    }
    return out;
  }
  function newLinkKinds(rows, cols, kindsCount, rng) {
    const pairs = rows * cols / 2;
    const deck = [];
    const kc = Math.max(2, kindsCount | 0);
    for (let i = 0; i < pairs; i++) {
      const k = Math.floor(rnd(rng) * kc) % kc;
      deck.push(k, k);
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(rng) * (i + 1));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }
  function shuffleLinkKinds(kinds, rows, cols, rng) {
    const alive = kinds.filter(function (k) { return k != null && k >= 0; });
    for (let tries = 0; tries < 80; tries++) {
      for (let i = alive.length - 1; i > 0; i--) {
        const j = Math.floor(rnd(rng) * (i + 1));
        const t = alive[i]; alive[i] = alive[j]; alive[j] = t;
      }
      let k = 0;
      const next = kinds.map(function (v) { return v == null || v < 0 ? v : alive[k++]; });
      if (linkMatches(next, rows, cols).length) return next;
    }
    let k = 0;
    return kinds.map(function (v) { return v == null || v < 0 ? v : alive[k++]; });
  }

  /* ---------------- 音效设置（四款小游戏共用一份） ---------------- */
  const VOL_LEVELS = [
    { v: 35, label: '轻' },
    { v: 70, label: '中' },
    { v: 100, label: '响' }
  ];
  function volTier(v) {
    const n = isFinite(Number(v)) ? Number(v) : 70;
    let best = VOL_LEVELS[1], diff = Infinity;
    VOL_LEVELS.forEach(function (lv) {
      const dd = Math.abs(lv.v - n);
      if (dd < diff) { diff = dd; best = lv; }
    });
    return best;
  }
  function volLabel(v) { return volTier(v).label; }
  function isSoundOn() { return readStats().sound !== false; }
  function setSound(on) {
    const doc = readStats();
    doc.sound = !!on;
    writeStats(doc);
    return doc.sound;
  }
  function isMusicOn() { return readStats().music !== false; }
  function setMusic(on) {
    const doc = readStats();
    doc.music = !!on;
    writeStats(doc);
    return doc.music;
  }
  function setSoundVol(v) {
    const doc = readStats();
    doc.vol = clamp(Math.round(Number(v) || 0), 0, 100);
    writeStats(doc);
    return doc.vol;
  }

  /* ---------------- WebAudio 合成音效（无外部素材，跟随全站音效总开关与音量） ---------------- */
  let AC = null, sfxTick = 0;
  const noiseCache = {};
  function sysSound() {
    try {
      if (typeof window !== 'undefined' && window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) {
          return { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
        }
      }
    } catch (e) {}
    return { on: true, vol: 65 };
  }
  function getCtx() {
    try {
      const sys = window.YanioSystem;
      if (sys && typeof sys.audioCtx === 'function') {
        const shared = sys.audioCtx();
        if (shared) AC = shared;
      }
      if (!AC) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        AC = new Ctor();
      }
      if (AC.state === 'suspended' && typeof AC.resume === 'function') {
        try { const p = AC.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      return AC;
    } catch (e) { return null; }
  }
  function toneAt(ctx, freq, dur, o) {
    o = o || {};
    try {
      const t = ctx.currentTime + (o.at || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
      const peak = Math.max(0.0005, o.vol == null ? 0.06 : o.vol);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noiseAt(ctx, dur, o) {
    o = o || {};
    try {
      const t = ctx.currentTime + (o.at || 0);
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const key = ctx.sampleRate + ':' + len;
      let buf = noiseCache[key];
      if (!buf) {
        buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        if (Object.keys(noiseCache).length > 16) {
          Object.keys(noiseCache).forEach(function (k) { delete noiseCache[k]; });
        }
        noiseCache[key] = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = o.filter || 'lowpass';
      flt.frequency.value = o.freq || 1600;
      if (o.q) flt.Q.value = o.q;
      const g = ctx.createGain();
      g.gain.value = Math.max(0.0005, o.vol == null ? 0.05 : o.vol);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(t);
    } catch (e) {}
  }
  let lastHapticAt = 0;
  function haptic(kind, opts) {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
      const now = Date.now();
      if (now - lastHapticAt < 32) return;
      opts = opts || {};
      let pat = 0;
      switch (kind) {
        case 'tap': case 'click': case 'select': case 'undo': case 'turn': case 'invite': case 'reject': pat = 6; break;
        case 'drop': case 'pop': case 'accept': pat = kind === 'accept' ? [10, 24, 14] : 10; break;
        case 'match': pat = opts.chained ? [10, 24, 12] : 10; break;
        case 'bounce': case 'slide': case 'tile': pat = 4; break;
        case 'merge': pat = (Number(opts.tier) || 1) >= 10 ? [12, 30, 22] : 8; break;
        case 'shuffle': case 'invalid': pat = [8, 24, 8]; break;
        case 'level': pat = [12, 30, 16]; break;
        case 'clear': pat = [14, 34, 14, 34, 24]; break;
        case 'win': pat = [16, 36, 16, 36, 30]; break;
        case 'over': pat = [22, 40, 32]; break;
        default: pat = 0;
      }
      if (!pat) return;
      lastHapticAt = now;
      navigator.vibrate(pat);
    } catch (e) {}
  }
  function sfx(kind, opts) {
    sfxTick++;
    opts = opts || {};
    const doc = readStats();
    const sys = sysSound();
    const soundOn = doc.sound !== false;
    if (soundOn) haptic(kind, opts);
    if (!soundOn || !(doc.vol > 0) || !sys.on || !(sys.vol > 0)) return;
    const ctx = getCtx();
    if (!ctx) return;
    /* 游戏音量按 0–100 独立放大输出（系统音效只做总开关，不拿它的小音量再压一次），
       默认 70 就够清楚，拉到 100 明显更响；保留 0.03 下限防极小值太低听不见 */
    const G = clamp((doc.vol / 100) * 5, 0.03, 5);
    const T = function (f, d, o) {
      o = o || {};
      toneAt(ctx, f, d, { type: o.type, to: o.to, at: o.at, vol: (o.vol == null ? 0.06 : o.vol) * G });
    };
    const N = function (d, o) {
      o = o || {};
      noiseAt(ctx, d, { filter: o.filter, freq: o.freq, q: o.q, at: o.at, vol: (o.vol == null ? 0.05 : o.vol) * G });
    };
    switch (kind) {
      case 'tap':
        N(0.032, { filter: 'bandpass', freq: 2800, q: 1.2, vol: 0.045 });
        T(540, 0.05, { type: 'triangle', to: 470, vol: 0.04 });
        break;
      case 'click':
        N(0.03, { filter: 'bandpass', freq: 2400, q: 1.2, vol: 0.04 });
        T(660, 0.05, { type: 'triangle', vol: 0.035 });
        break;
      case 'select':
        T(680, 0.06, { type: 'sine', vol: 0.05 });
        T(900, 0.07, { type: 'sine', vol: 0.04, at: 0.035 });
        break;
      case 'drop':
        T(330, 0.13, { type: 'sine', to: 180, vol: 0.07 });
        N(0.045, { filter: 'lowpass', freq: 420, vol: 0.04, at: 0.02 });
        break;
      case 'bounce':
        N(0.04, { filter: 'lowpass', freq: 300, vol: Math.min(0.05, 0.012 + (Number(opts.p) || 1) * 0.012) });
        break;
      case 'merge': {
        const tier = clamp(Number(opts.tier) || 1, 1, 10);
        const f = 392 * Math.pow(1.07, tier);
        T(f, 0.1, { type: 'triangle', vol: 0.06 });
        T(f * 1.5, 0.13, { type: 'sine', vol: 0.055, at: 0.055 });
        N(0.03, { filter: 'bandpass', freq: 2600, vol: 0.03 });
        if (tier >= 10) {
          [523, 659, 784, 1047].forEach(function (n, i) { T(n, 0.16, { type: 'triangle', vol: 0.06, at: 0.1 + i * 0.07 }); });
        }
        break;
      }
      case 'pop': {
        const n = clamp(Number(opts.n) || 2, 2, 20);
        const base = 420 + Math.min(n, 10) * 48;
        N(0.05, { filter: 'bandpass', freq: 2200, q: 0.8, vol: 0.05 });
        T(base, 0.12, { type: 'triangle', to: base * 1.5, vol: 0.05 + Math.min(n, 12) * 0.002 });
        T(base * 1.5, 0.09, { type: 'sine', vol: 0.035, at: 0.045 });
        break;
      }
      case 'match':
        T(523, 0.09, { type: 'triangle', vol: 0.055 });
        T(784, 0.12, { type: 'triangle', vol: 0.05, at: 0.06 });
        if (opts.chained) T(1047, 0.14, { type: 'sine', vol: 0.045, at: 0.12 });
        N(0.03, { filter: 'bandpass', freq: 3000, vol: 0.03 });
        break;
      case 'slide':
        N(0.07, { filter: 'bandpass', freq: 1300, q: 0.7, vol: 0.035 });
        T(300, 0.06, { type: 'sine', to: 380, vol: 0.03 });
        break;
      case 'tile':
        T(820, 0.045, { type: 'sine', vol: 0.025 });
        break;
      case 'undo':
        T(440, 0.11, { type: 'triangle', to: 300, vol: 0.045 });
        break;
      case 'shuffle':
        for (let i = 0; i < 5; i++) N(0.045, { filter: 'bandpass', freq: 1100 + i * 260, vol: 0.035, at: i * 0.04 });
        break;
      case 'invalid':
        T(190, 0.11, { type: 'square', to: 150, vol: 0.03 });
        N(0.04, { filter: 'lowpass', freq: 500, vol: 0.03 });
        break;
      case 'level':
        [523, 659, 784, 1047].forEach(function (f, i) { T(f, 0.16, { type: 'triangle', vol: 0.06, at: i * 0.075 }); });
        break;
      case 'clear':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { T(f, 0.22, { type: 'triangle', vol: 0.065, at: i * 0.07 }); });
        N(0.25, { filter: 'highpass', freq: 3200, vol: 0.025, at: 0.1 });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { T(f, 0.24, { type: 'triangle', vol: 0.065, at: i * 0.085 }); });
        T(1568, 0.4, { type: 'sine', vol: 0.05, at: 0.46 });
        break;
      case 'over':
        [392, 330, 262].forEach(function (f, i) { T(f, 0.26, { type: 'triangle', vol: 0.06, at: i * 0.14 }); });
        T(196, 0.4, { type: 'sine', vol: 0.05, at: 0.42 });
        break;
      case 'invite':
        T(620, 0.1, { type: 'sine', vol: 0.055 });
        T(820, 0.12, { type: 'sine', vol: 0.05, at: 0.085 });
        break;
      case 'accept':
        T(587, 0.11, { type: 'triangle', vol: 0.06 });
        T(880, 0.16, { type: 'triangle', vol: 0.06, at: 0.095 });
        T(1175, 0.2, { type: 'sine', vol: 0.04, at: 0.19 });
        break;
      case 'reject':
        T(330, 0.16, { type: 'sine', to: 230, vol: 0.055 });
        break;
      case 'turn':
        T(opts.ta ? 523 : 784, 0.09, { type: 'sine', vol: 0.045 });
        break;
    }
  }

  /* ---------------- 游戏背景音乐：八款游戏各一首 WebAudio 合成循环 ----------------
     纯合成无外部素材；只在前台、对应游戏面板打开、游戏音效与「背景音乐」开关都开、
     全站音效总开关开且音量 > 0 时发声；切应用 / 关面板 / 隐藏标签页自动停或暂停。
     八款游戏共用这一套引擎与全站共享 AudioContext，不会互相抢音频通道。 */
  const MUSIC_MASTER = 1.05;
  const MUSIC_TRACKS = {
    merge: {
      name: '果香小调', bpm: 104, wave: 'triangle', bassWave: 'sine',
      mel: 'E5 - G5 - A5 G5 E5 - | D5 - E5 G5 C6 - A5 - | E5 - G5 - A5 G5 E5 - | D5 - E5 D5 C5 - - -',
      bass: 'C3 - - - G2 - - - | C3 - - - E3 - - - | A2 - - - E2 - - - | F2 - - - G2 - - -',
      arp: 'C4 E4 G4 E4 C4 E4 G4 E4 | C4 E4 G4 E4 C4 E4 G4 E4 | A3 C4 E4 C4 A3 C4 E4 C4 | F3 A3 C4 A3 G3 B3 D4 B3',
      perc: 'k - h - - - h -'
    },
    g2048: {
      name: '数字漫步', bpm: 82, wave: 'sine', bassWave: 'sine',
      mel: 'A4 - C5 - E5 - D5 C5 | B4 - D5 - G5 - E5 D5 | A4 - C5 - E5 - G5 E5 | D5 - C5 - B4 - A4 -',
      bass: 'A2 - - - E3 - - - | F2 - - - C3 - - -',
      arp: 'A3 - E4 - C4 - E4 - | F3 - C4 - A3 - C4 -',
      perc: '- - h - - - h -'
    },
    pop: {
      name: '星星糖', bpm: 118, wave: 'triangle', bassWave: 'sine',
      mel: 'F5 A5 C6 - A5 F5 A5 - | G5 Bb5 D6 - Bb5 G5 Bb5 - | F5 A5 C6 - D6 C6 A5 - | G5 - F5 - C5 - F5 -',
      bass: 'F2 - C3 - F2 - C3 - | Bb2 - F3 - C3 - G2 -',
      arp: 'C4 F4 A4 F4 C4 F4 A4 F4 | D4 G4 Bb4 G4 C4 E4 G4 C5',
      perc: 'k - h - s - h h'
    },
    link: {
      name: '配对跳跳', bpm: 116, wave: 'triangle', bassWave: 'sine',
      mel: 'G4 A4 B4 D5 B4 A4 G4 - | E4 G4 A4 B4 D5 - B4 - | G5 - D5 B4 A4 G4 A4 B4 | D5 - B4 - A4 - G4 -',
      bass: 'G2 - D3 - G2 - D3 - | E2 - B2 - C3 - D3 -',
      arp: 'G3 - B3 - D4 - B3 - | E3 - G3 - C4 - D4 -',
      perc: 'k - h - s - h -'
    },
    maze: {
      name: '雾中回廊', bpm: 74, wave: 'sine', bassWave: 'sine',
      mel: 'D4 - F4 - A4 - G4 F4 | E4 - G4 - B4 - A4 G4 | F4 - A4 - D5 - C5 A4 | G4 - F4 - E4 - D4 -',
      bass: 'D2 - - - A2 - - - | C3 - - - G2 - - -',
      arp: 'D3 - A3 - D4 - A3 - | C3 - G3 - C4 - G3 -',
      perc: '- - - - h - - -'
    },
    monopoly: {
      name: '街角骰子', bpm: 104, wave: 'triangle', bassWave: 'sine',
      mel: 'F4 A4 C5 A4 F5 - E5 C5 | D5 - Bb4 D5 G5 - F5 D5 | C5 - A4 C5 F5 - A5 G5 | E5 D5 C5 Bb4 A4 G4 F4 -',
      bass: 'F2 - C3 - F2 - C3 - | Bb2 - F2 - C3 - C2 -',
      arp: 'F3 A3 C4 A3 F3 A3 C4 A3 | Bb3 D4 F4 D4 C4 E4 G4 E4',
      perc: 'k - h k s - h -'
    },
    flychess: {
      name: '起飞进行曲', bpm: 122, wave: 'triangle', bassWave: 'sine',
      mel: 'C5 E5 G5 E5 C6 - G5 - | D5 F5 A5 F5 D6 - A5 - | E5 G5 C6 G5 E6 - D6 C6 | G5 - E5 - C5 - G4 -',
      bass: 'C3 - G2 - C3 - G2 - | D3 - A2 - F2 - G2 -',
      arp: 'C4 E4 G4 E4 C4 E4 G4 E4 | D4 F4 A4 F4 G3 B3 D4 B3',
      perc: 'k - s - k - s h'
    },
    ddz: {
      name: '牌桌小曲', bpm: 100, wave: 'triangle', bassWave: 'sine',
      mel: 'G4 B4 D5 B4 G5 - D5 B4 | C5 E5 G5 E5 C6 - G5 E5 | D5 G5 B5 G5 A5 - G5 D5 | E5 - D5 - B4 - G4 -',
      bass: 'G2 - D3 - G2 - D3 - | C3 - G2 - D3 - D3 -',
      arp: 'G3 B3 D4 B3 G3 B3 D4 B3 | C4 E4 G4 E4 D4 F#4 A4 F#4',
      perc: 'k - h - s - h -'
    }
  };
  const bgmCompiled = {};
  function bgmTokens(src) {
    return String(src || '').replace(/\|/g, ' ').trim().split(/\s+/).filter(function (t) { return !!t; });
  }
  function bgmFreq(tok) {
    if (!tok || tok === '-' || tok === '.') return 0;
    const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(tok);
    if (!m) return 0;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
    const semi = base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const midi = 12 * (Number(m[3]) + 1) + semi;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function bgmCompile(id) {
    if (bgmCompiled[id]) return bgmCompiled[id];
    const def = MUSIC_TRACKS[id];
    if (!def) return null;
    const notes = function (src) {
      const t = bgmTokens(src);
      return t.length ? t.map(bgmFreq) : null;
    };
    const perc = function (src) {
      const t = bgmTokens(src);
      return t.length ? t.map(function (x) { return (x === '-' || x === '.') ? '' : x; }) : null;
    };
    const track = {
      id: id, def: def,
      mel: notes(def.mel), bass: notes(def.bass), arp: notes(def.arp), perc: perc(def.perc),
      stepDur: 60 / Math.max(40, Number(def.bpm) || 96) / 2
    };
    bgmCompiled[id] = track;
    return track;
  }
  const bgm = {
    game: '', opts: null, track: null, timer: 0, timerMs: 0,
    ctx: null, master: null, noise: null,
    step: 0, nextAt: 0, playing: false,
    sysAt: 0, sysOn: true, sysVol: 65
  };
  function bgmSys() {
    const now = Date.now();
    if (bgm.sysAt && now - bgm.sysAt < 450) return { on: bgm.sysOn, vol: bgm.sysVol };
    let s = null;
    try {
      if (typeof window !== 'undefined' && window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) s = { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
      }
    } catch (e) {}
    if (!s) s = { on: true, vol: 65 };
    bgm.sysAt = now; bgm.sysOn = s.on; bgm.sysVol = s.vol;
    return s;
  }
  function bgmGetCtx() {
    if (typeof window === 'undefined') return null;
    try {
      const sys = window.YanioSystem;
      if (sys && typeof sys.audioCtx === 'function') {
        const shared = sys.audioCtx();
        if (shared) { bgm.ctx = shared; return bgm.ctx; }
      }
      if (!bgm.ctx || bgm.ctx.state === 'closed') {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        bgm.ctx = new C();
      }
      if (bgm.ctx.state === 'suspended' && typeof bgm.ctx.resume === 'function') {
        try { const p = bgm.ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      return bgm.ctx;
    } catch (e) { return null; }
  }
  function bgmNoise(ctx) {
    try {
      if (!bgm.noise || bgm.noise.sampleRate !== ctx.sampleRate) {
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        bgm.noise = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = bgm.noise;
      return src;
    } catch (e) { return null; }
  }
  function bgmNote(ctx, dest, freq, t, dur, type, vol) {
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.06, dur));
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + Math.max(0.08, dur + 0.05));
    } catch (e) {}
  }
  function bgmPerc(ctx, dest, kind, t, vol) {
    if (!kind) return;
    try {
      if (kind === 'k') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(128, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * 1.7), t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(dest);
        o.start(t); o.stop(t + 0.2);
      } else if (kind === 's' || kind === 'h') {
        const src = bgmNoise(ctx);
        if (!src) return;
        const flt = ctx.createBiquadFilter();
        flt.type = kind === 'h' ? 'highpass' : 'bandpass';
        flt.frequency.value = kind === 'h' ? 6200 : 1800;
        if (kind === 's') flt.Q.value = 0.9;
        const g = ctx.createGain();
        const dur = kind === 'h' ? 0.035 : 0.09;
        g.gain.setValueAtTime(Math.max(0.0005, vol * (kind === 'h' ? 0.55 : 1)), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(flt); flt.connect(g); g.connect(dest);
        src.start(t); src.stop(t + dur + 0.02);
      }
    } catch (e) {}
  }
  function bgmWanted() {
    if (!bgm.game || !bgm.track) return 0;
    if (typeof document !== 'undefined' && document.hidden) return 0;
    try { if (bgm.opts && bgm.opts.active && !bgm.opts.active()) return 0; } catch (e) { return 0; }
    try { if (bgm.opts && bgm.opts.enabled && !bgm.opts.enabled()) return 0; } catch (e) { return 0; }
    const sys = bgmSys();
    if (!sys.on || !(sys.vol > 0)) return 0;
    let local = 70;
    try { if (bgm.opts && typeof bgm.opts.vol === 'function') local = Number(bgm.opts.vol()); } catch (e) { local = 70; }
    if (!(local > 0)) return 0;
    return clamp(Math.min(1.5, MUSIC_MASTER * Math.min(1.35, local / 70) * Math.min(1.25, sys.vol / 65)), 0.02, 1.5);
  }
  function bgmStopNotes() {
    const ctx = bgm.ctx, master = bgm.master;
    bgm.master = null;
    if (!ctx || !master) return;
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.025);
    } catch (e) {}
    try {
      setTimeout(function () { try { master.disconnect(); } catch (e) {} }, 180);
    } catch (e) {}
  }
  function bgmSetRate(ms) {
    if (bgm.timer && bgm.timerMs === ms) return;
    if (bgm.timer) { clearInterval(bgm.timer); bgm.timer = 0; }
    bgm.timerMs = ms;
    bgm.timer = setInterval(bgmTick, ms);
  }
  function bgmHalt() {
    if (bgm.timer) { clearInterval(bgm.timer); bgm.timer = 0; bgm.timerMs = 0; }
    bgmStopNotes();
    bgm.playing = false; bgm.step = 0; bgm.nextAt = 0;
    bgm.game = ''; bgm.opts = null; bgm.track = null;
  }
  function bgmTick() {
    if (!bgm.game || !bgm.track) { bgmHalt(); return; }
    let active = true;
    try { if (bgm.opts && bgm.opts.active) active = !!bgm.opts.active(); } catch (e) { active = false; }
    if (!active) { bgmHalt(); return; }
    const want = bgmWanted();
    const ctx = bgmGetCtx();
    if (!want || !ctx) {
      if (bgm.playing || bgm.master) {
        bgmStopNotes();
        bgm.playing = false;
        bgm.step = 0;
        bgm.nextAt = 0;
      }
      bgmSetRate(240);
      return;
    }
    if (!bgm.playing || !bgm.master) {
      bgmStopNotes();
      try {
        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        bgm.master = master;
      } catch (e) { bgm.master = null; return; }
      bgm.playing = true;
      bgm.step = 0;
      bgm.nextAt = ctx.currentTime + 0.06;
      bgmSetRate(55);
    }
    try {
      const now = ctx.currentTime;
      const master = bgm.master;
      if (master && master.gain) {
        if (Math.abs((master.__g == null ? 0 : master.__g) - want) > 0.015) {
          master.__g = want;
          master.gain.setTargetAtTime(want, now, 0.09);
        }
      }
      if (bgm.nextAt < now - 0.4) bgm.nextAt = now + 0.05;
      const look = now + 0.24;
      const track = bgm.track;
      const stepDur = track.stepDur;
      const gate = Number(track.def.gate) > 0 ? Number(track.def.gate) : 1.5;
      let guard = 0;
      while (bgm.nextAt < look && guard++ < 16) {
        const t = bgm.nextAt;
        const s = bgm.step;
        if (track.mel) {
          const f = track.mel[s % track.mel.length];
          if (f > 0) bgmNote(ctx, master, f, t, stepDur * gate, track.def.wave || 'triangle', 0.072);
        }
        if (track.bass) {
          const f = track.bass[s % track.bass.length];
          if (f > 0) bgmNote(ctx, master, f, t, stepDur * 2.1, track.def.bassWave || 'sine', 0.085);
        }
        if (track.arp) {
          const f = track.arp[s % track.arp.length];
          if (f > 0) bgmNote(ctx, master, f, t, stepDur * 0.85, 'triangle', 0.032);
        }
        if (track.perc) {
          const p = track.perc[s % track.perc.length];
          if (p) bgmPerc(ctx, master, p, t, 0.055);
        }
        bgm.step = s + 1;
        bgm.nextAt += stepDur;
      }
    } catch (e) {}
  }
  /* 由游戏面板调用：注册当前 BGM 曲目与回调（active/enabled/vol），同一时间只放一首 */
  function bgmPlay(gameId, opts) {
    if (typeof window === 'undefined') return;
    const track = bgmCompile(gameId);
    if (!track) return;
    const same = bgm.game === gameId;
    bgm.game = gameId;
    bgm.opts = opts || {};
    if (!same || !bgm.track) {
      bgmStopNotes();
      bgm.track = track;
      bgm.playing = false;
      bgm.step = 0;
      bgm.nextAt = 0;
      bgmSetRate(55);
      /* 打开游戏的面板通常来自用户手势：立刻解锁共享音频上下文，避免移动端拦截 */
      bgmGetCtx();
    }
    bgmTick();
    if (bgm.game && !bgm.timer) bgmSetRate(240);
  }
  function bgmStop(gameId) {
    if (gameId && bgm.game !== gameId) return;
    bgmHalt();
  }
  /* 切换音效 / 音乐开关或音量后调用：立即读新状态并启停 */
  function bgmRefresh() {
    if (!bgm.game) return;
    bgm.sysAt = 0;
    bgmTick();
    if (bgm.game && !bgm.timer) bgmSetRate(240);
  }
  /* 四款小游戏共用：曲目即游戏 id，音效 / 音乐开关与音量都读 yanio.minigames.v1 */
  function startMiniMusic(gameId, root) {
    if (typeof window === 'undefined') return;
    bgmPlay(gameId, {
      active: function () {
        try { return !!(root && root.isConnected && window.Home && window.Home.current === gameId); } catch (e) { return false; }
      },
      enabled: function () { return !gameLocked() && isSoundOn() && isMusicOn(); },
      vol: function () { return readStats().vol; }
    });
  }

  /* ---------------- 四款小游戏多标签互斥锁 ----------------
     四款共用 yanio.minigames.v1 战绩 / 皮肤 / solo / duo 存档：
     同一时间只让一个标签页操作，另一个标签页显示遮罩暂停输入与音效，
     另一个标签关掉后自动重试接管（也可以点遮罩里的重新检测）。 */
  let gameLockSeq = 0;
  let gameLock = { seq: 0, game: '', root: null, held: false, ready: false, blocked: false, everBlocked: false, available: false, release: null, retry: 0, requesting: false, cleanup: null };
  /* 还没有拿到锁（刚打开、结果未回）或被别的窗口占用时一律视为锁定：
     期间不落盘、不响应输入、不播 BGM，避免第二个窗口用旧进度覆盖正在玩的那一窗。 */
  function gameLocked() { return !!gameLock.game && (!gameLock.ready || !!gameLock.blocked); }
  function lockCardHtml(available) {
    if (available) {
      return '<div class="mg-lock-card">' +
        '<b>另一个窗口已关闭</b>' +
        '<p>本窗口停在旧进度，直接继续可能会用旧存档覆盖新进度。点下面重新载入最新进度再继续。</p>' +
        '<button type="button" class="mg-btn sm primary" data-mg-lock-reload>载入最新进度</button>' +
      '</div>';
    }
    return '<div class="mg-lock-card">' +
      '<b>另一个窗口正在玩小游戏</b>' +
      '<p>为避免两个窗口互相覆盖存档，本窗口先暂停操作与音效。关掉另一个窗口后会自动检测，也可以点下面重试。</p>' +
      '<button type="button" class="mg-btn sm primary" data-mg-lock-retry>重新检测</button>' +
    '</div>';
  }
  function paintLockMask() {
    const r = gameLock.root;
    if (!r || !r.querySelector) return;
    const app = r.querySelector('.mg-app') || r;
    if (!app) return;
    let mask = app.querySelector('.mg-lock-mask');
    if (gameLock.blocked) {
      if (!mask) {
        mask = document.createElement('div');
        mask.className = 'mg-lock-mask';
        mask.setAttribute('role', 'alertdialog');
        mask.setAttribute('aria-modal', 'true');
        mask.setAttribute('aria-label', '另一个窗口正在玩小游戏');
        mask.addEventListener('click', function (e) {
          const t = e.target && e.target.closest ? e.target : null;
          if (!t) return;
          if (t.closest('[data-mg-lock-retry]')) { requestGameLock(); return; }
          if (t.closest('[data-mg-lock-reload]')) { reloadGamePanel(gameLock.game, gameLock.root); return; }
        });
        app.appendChild(mask);
      }
      const want = lockCardHtml(!!gameLock.available);
      if (mask.getAttribute('data-state') !== (gameLock.available ? 'available' : 'busy') || !mask.querySelector('.mg-lock-card')) {
        mask.setAttribute('data-state', gameLock.available ? 'available' : 'busy');
        mask.innerHTML = want;
      }
      mask.hidden = false;
      r.classList.add('mg-locked');
    } else if (mask) {
      mask.hidden = true;
      r.classList.remove('mg-locked');
    }
  }
  function setGameBlocked(on) {
    if (!!on === !!gameLock.blocked) return;
    gameLock.blocked = !!on;
    if (on) { gameLock.everBlocked = true; gameLock.available = false; }
    paintLockMask();
    bgmRefresh();
  }
  function reloadGamePanel(gameId, root) {
    try {
      const H = window.Home;
      if (!H || H.current !== gameId) return;
      H.closePanel();
      H.openApp(gameId);
    } catch (e) {}
  }
  function scheduleLockRetry() {
    if (gameLock.retry) return;
    const mySeq = gameLock.seq;
    gameLock.retry = setTimeout(function () {
      gameLock.retry = 0;
      if (!gameLock.game || gameLock.held || gameLock.seq !== mySeq) return;
      requestGameLock();
    }, 1100);
  }
  function requestGameLock() {
    if (!gameLock.game || !gameLock.root) return;
    const myGame = gameLock.game, myRoot = gameLock.root, mySeq = gameLock.seq;
    if (gameLock.held || gameLock.requesting) return;
    const hasLocks = typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function';
    if (!hasLocks) { gameLock.held = true; gameLock.ready = true; startMiniMusic(myGame, myRoot); return; }
    gameLock.requesting = true;
    try {
      navigator.locks.request('yanio-minigames-active', { ifAvailable: true }, function (lock) {
        gameLock.requesting = false;
        if (gameLock.seq !== mySeq || gameLock.game !== myGame || gameLock.root !== myRoot) return;
        if (!lock) {
          setGameBlocked(true);
          scheduleLockRetry();
          return;
        }
        if (gameLock.everBlocked) {
          /* 被别的窗口占用过：旧盘面可能已经落后，不自动继续也不落盘；
             把遮罩换成「载入最新进度」，用户点了再关闭重开面板从最新存档恢复。 */
          gameLock.available = true;
          paintLockMask();
          return;
        }
        gameLock.held = true;
        gameLock.ready = true;
        setGameBlocked(false);
        startMiniMusic(myGame, myRoot);
        return new Promise(function (resolve) {
          gameLock.release = function () {
            gameLock.release = null;
            gameLock.held = false;
            resolve();
          };
        });
      }).catch(function () {
        gameLock.requesting = false;
        if (gameLock.seq === mySeq && gameLock.game === myGame && gameLock.root === myRoot) {
          gameLock.held = true; gameLock.ready = true;
          startMiniMusic(myGame, myRoot);
        }
      });
    } catch (e) {
      gameLock.requesting = false;
      gameLock.held = true;
      gameLock.ready = true;
      startMiniMusic(myGame, myRoot);
    }
  }
  function releaseGameLockFor(gameId, root) {
    if (!gameLock.game) return;
    if (gameId && (gameLock.game !== gameId || (root && gameLock.root !== root))) return;
    if (gameLock.cleanup) { gameLock.cleanup(); gameLock.cleanup = null; }
    if (gameLock.retry) { clearTimeout(gameLock.retry); gameLock.retry = 0; }
    if (gameLock.release) { const fn = gameLock.release; gameLock.release = null; gameLock.held = false; try { fn(); } catch (e) {} }
    if (gameLock.root) {
      try {
        gameLock.root.classList.remove('mg-locked');
        const app = gameLock.root.querySelector && gameLock.root.querySelector('.mg-app');
        const mask = app && app.querySelector('.mg-lock-mask');
        if (mask) mask.remove();
      } catch (e) {}
    }
    gameLock = { seq: 0, game: '', root: null, held: false, ready: false, blocked: false, everBlocked: false, available: false, release: null, retry: 0, requesting: false, cleanup: null };
    if (bgm.game) bgmRefresh();
  }
  function setupGameLock(gameId, root) {
    if (typeof window === 'undefined' || !gameId || !root) return;
    if (gameLock.game) releaseGameLockFor();
    const seq = ++gameLockSeq;
    gameLock = { seq: seq, game: gameId, root: root, held: false, ready: false, blocked: false, everBlocked: false, available: false, release: null, retry: 0, requesting: false, cleanup: null };
    /* 延后到微任务再释放：同一轮事件里游戏自己的 onClose / pagehide 落盘还看得到 blocked，
       被占用的窗口关闭或隐藏时就不会用旧状态覆盖正在玩的那个窗口。
       seq 防串台：面板重开后旧面板排队的释放不会再清掉新锁。 */
    const onLeave = function () {
      Promise.resolve().then(function () {
        if (gameLock.seq === seq) releaseGameLockFor(gameId, root);
      });
    };
    window.addEventListener('yanio:panel-close', onLeave);
    window.addEventListener('pagehide', onLeave);
    gameLock.cleanup = function () {
      window.removeEventListener('yanio:panel-close', onLeave);
      window.removeEventListener('pagehide', onLeave);
    };
    bgmRefresh();
    requestGameLock();
  }
  function soundBtnHtml() {
    const doc = readStats();
    const on = doc.sound !== false;
    const label = on ? ('音效已开 · ' + Math.round(doc.vol) + '%') : '音效已关';
    return '<button type="button" class="mg-sound-btn' + (on ? '' : ' is-off') + '" data-mg-sound ' +
      'aria-label="' + label + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-haspopup="dialog" aria-expanded="false" title="' + label + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M4.6 9.3h3.1L12 5.6v12.8l-4.3-3.7H4.6z"/>' +
        '<path class="mg-snd-wave" d="M15.1 9.1a4.2 4.2 0 0 1 0 5.8M17.6 6.8a7.6 7.6 0 0 1 0 10.4"/>' +
        '<path class="mg-snd-x" d="M15.4 9.4l4.4 5.2M19.8 9.4l-4.4 5.2"/>' +
      '</svg>' +
    '</button>';
  }
  function syncSound(root) {
    const doc = readStats();
    const on = doc.sound !== false;
    const label = on ? ('音效已开 · ' + Math.round(doc.vol) + '%') : '音效已关';
    const scope = root && root.querySelectorAll ? root : document;
    const nodes = scope.querySelectorAll('[data-mg-sound]');
    for (let i = 0; i < nodes.length; i++) {
      const b = nodes[i];
      b.classList.toggle('is-off', !on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', label);
      b.title = label;
    }
  }
  function bindSound(root, gameId) {
    if (!root || !root.querySelector) return;
    syncSound(root);
    if (gameId) setupGameLock(gameId, root);
    const btn = root.querySelector('[data-mg-sound]');
    if (!btn || btn.__mgSndBound) return;
    btn.__mgSndBound = true;
    const host = (btn.closest && btn.closest('.mg-stats')) || btn.parentNode;
    const curVol = readStats().vol;
    const pop = document.createElement('div');
    pop.className = 'mg-snd-pop';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '游戏音效设置');
    pop.innerHTML =
      '<div class="mg-snd-row"><span>游戏音效</span>' +
        '<button type="button" class="mg-snd-switch" data-mg-snd-toggle role="switch" aria-checked="true" aria-label="音效开关"><i></i></button>' +
      '</div>' +
      '<div class="mg-snd-row"><span>背景音乐</span>' +
        '<button type="button" class="mg-snd-switch" data-mg-music-toggle role="switch" aria-checked="true" aria-label="背景音乐开关"><i></i></button>' +
      '</div>' +
      '<div class="mg-snd-vol">' +
        '<input type="range" class="mg-snd-range" data-mg-vol-range min="0" max="100" step="1" value="' + curVol + '" aria-label="游戏音量">' +
        '<b class="mg-snd-val" data-mg-snd-val>' + curVol + '%</b>' +
      '</div>' +
      '<div class="mg-snd-levels" role="group" aria-label="音量快捷档">' +
        VOL_LEVELS.map(function (lv) {
          return '<button type="button" class="mg-snd-lv" data-mg-vol="' + lv.v + '" aria-pressed="false">' + lv.label + '</button>';
        }).join('') +
      '</div>';
    if (host && host.appendChild) host.appendChild(pop);
    function paintPop() {
      syncSound(root);
      const doc = readStats();
      const on = doc.sound !== false;
      const sw = pop.querySelector('[data-mg-snd-toggle]');
      if (sw) {
        sw.setAttribute('aria-checked', on ? 'true' : 'false');
        sw.classList.toggle('on', on);
      }
      const msw = pop.querySelector('[data-mg-music-toggle]');
      if (msw) {
        const mon = doc.music !== false;
        msw.setAttribute('aria-checked', mon ? 'true' : 'false');
        msw.classList.toggle('on', mon);
      }
      const rng = pop.querySelector('[data-mg-vol-range]');
      if (rng) rng.value = String(doc.vol);
      const valEl = pop.querySelector('[data-mg-snd-val]');
      if (valEl) valEl.textContent = Math.round(doc.vol) + '%';
      const lvs = pop.querySelectorAll('[data-mg-vol]');
      for (let i = 0; i < lvs.length; i++) {
        const active = Math.round(Number(doc.vol)) === Number(lvs[i].getAttribute('data-mg-vol'));
        lvs[i].classList.toggle('on', active);
        lvs[i].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    function closePop() {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (pop.hidden) {
        paintPop();
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
      } else closePop();
    });
    pop.addEventListener('click', function (e) {
      e.stopPropagation();
      const sw = e.target && e.target.closest ? e.target.closest('[data-mg-snd-toggle]') : null;
      if (sw) {
        const next = !isSoundOn();
        setSound(next);
        paintPop();
        bgmRefresh();
        if (next) sfx('click');
        try { if (typeof window !== 'undefined' && window.Home && typeof window.Home.toast === 'function') window.Home.toast(next ? '游戏音效已开' : '游戏音效已关'); } catch (err) {}
        return;
      }
      const msw = e.target && e.target.closest ? e.target.closest('[data-mg-music-toggle]') : null;
      if (msw) {
        const next = !isMusicOn();
        setMusic(next);
        paintPop();
        bgmRefresh();
        try { if (typeof window !== 'undefined' && window.Home && typeof window.Home.toast === 'function') window.Home.toast(next ? '背景音乐已开' : '背景音乐已关'); } catch (err) {}
        return;
      }
      const lv = e.target && e.target.closest ? e.target.closest('[data-mg-vol]') : null;
      if (lv) {
        const v = Number(lv.getAttribute('data-mg-vol'));
        setSoundVol(v);
        if (!isSoundOn()) setSound(true);
        paintPop();
        bgmRefresh();
        sfx(v <= 35 ? 'tap' : 'select');
      }
    });
    pop.addEventListener('input', function (e) {
      const rng = e.target && e.target.closest ? e.target.closest('[data-mg-vol-range]') : null;
      if (!rng) return;
      const v = clamp(Math.round(Number(rng.value) || 0), 0, 100);
      setSoundVol(v);
      if (v > 0 && !isSoundOn()) setSound(true);
      paintPop();
      bgmRefresh();
    });
    pop.addEventListener('change', function (e) {
      const rng = e.target && e.target.closest ? e.target.closest('[data-mg-vol-range]') : null;
      if (!rng) return;
      const v = clamp(Math.round(Number(rng.value) || 0), 0, 100);
      setSoundVol(v);
      if (v > 0 && !isSoundOn()) setSound(true);
      paintPop();
      bgmRefresh();
      if (v > 0) sfx('select');
    });
    if (!root.__mgSndOutside) {
      root.__mgSndOutside = true;
      root.addEventListener('click', function () {
        const openPop = root.querySelector('.mg-snd-pop:not([hidden])');
        if (!openPop) return;
        openPop.hidden = true;
        const b = root.querySelector('[data-mg-sound]');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    }
    /* 游戏内按钮统一补一声游戏自己的点按音；已有专属 sfx 的按钮不再重复 */
    const app = root.querySelector('.mg-app');
    if (app && !app.__mgTapBound) {
      app.__mgTapBound = true;
      let tapSeq = 0;
      app.addEventListener('click', function () { tapSeq = sfxTick; }, true);
      app.addEventListener('click', function (e) {
        const btn = e.target && e.target.closest ? e.target.closest('button,[role="button"]') : null;
        if (!btn || btn.disabled) return;
        if (sfxTick !== tapSeq) return;
        sfx('click');
      });
    }
    paintPop();
  }

  /* ---------------- 联系人双人模式：纯选子辅助 + 面板控制器（四款游戏轮流一起玩） ---------------- */
  function aiMergeX(balls, tier, width, rng) {
    const W = Number(width) > 0 ? Number(width) : 340;
    const margin = 18;
    const r = typeof rng === 'function' ? rng : Math.random;
    const live = (Array.isArray(balls) ? balls : []).filter(function (b) { return b && !b.dead; });
    const same = live.filter(function (b) { return b.tier === tier; });
    if (same.length) {
      same.sort(function (a, b) { return (a.y || 0) - (b.y || 0); });
      const top = same.slice(0, Math.min(3, same.length));
      const target = top[Math.floor(r() * top.length) % top.length];
      return clamp((Number(target.x) || W / 2) + (r() - 0.5) * 14, margin, W - margin);
    }
    return clamp(W * (0.28 + r() * 0.44), margin, W - margin);
  }
  function eval2048(grid, gain) {
    const g = grid || [];
    const lg = function (v) { return v > 0 ? Math.log2(v) : 0; };
    let empty = 0, smooth = 0, mono = 0, merges = 0, maxV = 0;
    for (let i = 0; i < 16; i++) {
      if (!g[i]) empty++;
      else if (g[i] > maxV) maxV = g[i];
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const i = r * 4 + c;
        if (!g[i]) continue;
        if (c < 3 && g[i + 1]) {
          smooth -= Math.abs(lg(g[i]) - lg(g[i + 1]));
          if (g[i] === g[i + 1]) merges++;
        }
        if (r < 3 && g[i + 4]) {
          smooth -= Math.abs(lg(g[i]) - lg(g[i + 4]));
          if (g[i] === g[i + 4]) merges++;
        }
      }
    }
    for (let r = 0; r < 4; r++) {
      let up = 0, down = 0;
      for (let c = 0; c < 3; c++) {
        const a = lg(g[r * 4 + c]), b = lg(g[r * 4 + c + 1]);
        if (a > b) down += a - b; else up += b - a;
      }
      mono -= Math.min(up, down);
    }
    for (let c = 0; c < 4; c++) {
      let up = 0, down = 0;
      for (let r = 0; r < 3; r++) {
        const a = lg(g[r * 4 + c]), b = lg(g[(r + 1) * 4 + c]);
        if (a > b) down += a - b; else up += b - a;
      }
      mono -= Math.min(up, down);
    }
    let inCorner = false;
    [0, 3, 12, 15].forEach(function (i) { if (maxV > 0 && g[i] === maxV) inCorner = true; });
    const maxLg = lg(maxV);
    return (Number(gain) || 0) + empty * 140 + smooth * 5 + mono * 10 + merges * 14 + (inCorner ? maxLg * 18 : 0);
  }
  function ai2048Move(grid, rng) {
    const dirs = ['left', 'down', 'right', 'up'];
    const r = typeof rng === 'function' ? rng : Math.random;
    let best = null, bestVal = -Infinity;
    for (let i = 0; i < dirs.length; i++) {
      const res = slide2048(grid, dirs[i]);
      if (!res.moved) continue;
      const val = eval2048(res.grid, res.gain);
      if (val > bestVal + 1e-6) { bestVal = val; best = dirs[i]; }
      else if (Math.abs(val - bestVal) <= 1e-6 && r() < 0.35) best = dirs[i];
    }
    return best;
  }
  function popBestGroup(grid, n, rng) {
    const groups = popGroups(grid, n || POP_N);
    if (!groups.length) return null;
    let bestVal = -1, ties = [];
    groups.forEach(function (g) {
      const val = popScore(g.length);
      if (val > bestVal) { bestVal = val; ties = [g]; }
      else if (val === bestVal) ties.push(g);
    });
    const r = typeof rng === 'function' ? rng : Math.random;
    return ties[Math.floor(r() * ties.length) % ties.length];
  }
  function linkBestPair(kinds, rows, cols, rng) {
    const pairs = linkMatches(kinds, rows, cols);
    if (!pairs.length) return null;
    const r = typeof rng === 'function' ? rng : Math.random;
    const start = Math.floor(r() * pairs.length) % pairs.length;
    for (let k = 0; k < pairs.length; k++) {
      const pr = pairs[(start + k) % pairs.length];
      const path = linkFindPath(kinds, rows, cols, pr[0], pr[1]);
      if (path) return { a: pr[0], b: pr[1], path: path };
    }
    return null;
  }

  function contactsApi() {
    try { return (typeof window !== 'undefined' && window.Y && window.Y.contacts) || null; } catch (e) { return null; }
  }
  function contactList() {
    const C = contactsApi();
    if (!C || typeof C.list !== 'function') return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function contactInfo(cid) {
    const id = String(cid || '');
    const C = contactsApi();
    let c = null;
    try { if (C && typeof C.get === 'function') c = C.get(id); } catch (e) {}
    let name = '';
    try { if (C && typeof C.name === 'function') name = C.name(id, 'chat'); } catch (e) {}
    if (!name && c && c.name) name = c.name;
    if (!name) name = '联系人';
    let avatar = '';
    try { if (C && typeof C.avatarSrc === 'function') avatar = C.avatarSrc(id); } catch (e) {}
    if (!avatar && c && c.avatar) avatar = c.avatar;
    if (!avatar) {
      try {
        const H = typeof window !== 'undefined' ? window.Home : null;
        if (H && H.identity && typeof H.identity.avatar === 'function') avatar = H.identity.avatar('peer', 'sms', id) || '';
      } catch (e) {}
    }
    return { id: id, name: name, avatar: avatar || '' };
  }
  function avaHtml(info, cls) {
    const name = info && info.name ? String(info.name) : '?';
    const initial = name.trim().slice(0, 1).toUpperCase() || '?';
    const c = cls || 'mg-ava';
    if (info && info.avatar) {
      return '<span class="' + c + ' has-img" style="background-image:url(\'' + esc(info.avatar) + '\')" role="img" aria-label="' + esc(name) + '"></span>';
    }
    return '<span class="' + c + '" aria-hidden="true">' + esc(initial) + '</span>';
  }
  const DUO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<circle cx="9" cy="8.5" r="3"/><path d="M3.8 19c.4-3 2.5-4.7 5.2-4.7s4.8 1.7 5.2 4.7"/>' +
    '<circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.3 14.9c2.5-.3 4.3 1.1 4.9 3.6"/></svg>';
  function contribHtml(duo, contrib) {
    if (!duo || typeof duo.active !== 'function' || !duo.active()) return '';
    const c = typeof duo.contact === 'function' ? duo.contact() : null;
    const me = Math.max(0, Math.floor(Number(contrib && contrib.me) || 0));
    const ta = Math.max(0, Math.floor(Number(contrib && contrib.ta) || 0));
    return '<span class="mg-over-contrib">你 ' + fmtScore(me) + ' 分 · ' + esc(c && c.name ? c.name : 'TA') + ' ' + fmtScore(ta) + ' 分</span>';
  }
  function sendBtnHtml(id, duo) {
    const c = duo && typeof duo.active === 'function' && duo.active() ? duo.contact() : null;
    if (!c) return '';
    return '<button type="button" class="mg-btn ghost" id="' + esc(id) + '">发给 ' + esc(c.name) + '</button>';
  }
  function sendChatLine(cid, text) {
    if (!cid || !text) return false;
    let ok = false, docSaved = null, keyUsed = '';
    try {
      const Y = (typeof window !== 'undefined' && window.Y) || null;
      const C = Y && Y.contacts;
      if (C && typeof C.chatDoc === 'function' && typeof C.saveChatDoc === 'function') {
        const doc = C.chatDoc(cid);
        if (doc) {
          if (!Array.isArray(doc.messages)) doc.messages = [];
          doc.messages.push({
            id: 'mg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            from: 'ta', kind: 'text', text: String(text), at: Date.now(), viaMinigame: 1
          });
          ok = C.saveChatDoc(cid, doc) !== false;
          docSaved = doc;
          keyUsed = (typeof C.activeId === 'function' && C.activeId() === cid) ? 'yanio.chat.v1' : ('yanio.chat.v1.archive.' + cid);
        }
      }
    } catch (e) { ok = false; }
    if (ok && docSaved) {
      try {
        const cf = typeof document !== 'undefined' ? document.getElementById('chat-frame') : null;
        if (cf && cf.contentWindow) cf.contentWindow.dispatchEvent(new StorageEvent('storage', { key: keyUsed, newValue: JSON.stringify(docSaved) }));
      } catch (e) {}
    }
    return ok;
  }
  function createDuo(opts) {
    opts = opts || {};
    const root = opts.root || null;
    const el = opts.el || (root && root.querySelector ? root.querySelector('.mg-duo') : null);
    const state = {
      mode: 'solo', contact: null, turn: 'me', pending: null, rejected: null,
      timer: 0, taTimer: 0, sheet: null, lastFocus: null, destroyed: false
    };
    const acceptPct = opts.acceptPct == null ? 82 : clamp(Number(opts.acceptPct) || 0, 0, 100);
    const taDelay = opts.delayMs == null ? 720 : Math.max(150, Number(opts.delayMs) || 720);
    const soloHint = opts.soloHint || '自己玩，或邀请一位联系人轮流一起玩';
    const duoHint = opts.duoHint || '轮流操作，分数一起算';
    const sheetSub = opts.sheetSub || '选一位联系人，等 TA 同意后就可以轮流一起玩。';

    function toast(msg) {
      try { if (typeof window !== 'undefined' && window.Home && typeof window.Home.toast === 'function') window.Home.toast(msg); } catch (e) {}
    }
    function clearTimer() { if (state.timer) { clearTimeout(state.timer); state.timer = 0; } }
    function clearTaTimer() { if (state.taTimer) { clearTimeout(state.taTimer); state.taTimer = 0; } }

    function render() {
      if (!el || state.destroyed) return;
      if (state.mode === 'pending' && state.pending) {
        const p = state.pending;
        el.innerHTML = '<div class="mg-duo-card is-pending">' +
          avaHtml(p) +
          '<span class="mg-duo-self"><b>已邀请 ' + esc(p.name) + '</b><em>等 TA 回应…</em></span>' +
          '<button type="button" class="mg-btn sm ghost" data-duo="cancel">取消邀请</button>' +
        '</div>';
      } else if (state.mode === 'rejected' && state.rejected) {
        const p = state.rejected;
        el.innerHTML = '<div class="mg-duo-card is-rejected">' +
          avaHtml(p) +
          '<span class="mg-duo-self"><b>' + esc(p.name) + ' 婉拒了</b><em>可以再邀一次，或换一位联系人</em></span>' +
          '<span class="mg-duo-acts">' +
            '<button type="button" class="mg-btn sm" data-duo="reinvite" data-cid="' + esc(p.id) + '">再邀请</button>' +
            '<button type="button" class="mg-btn sm ghost" data-duo="pick">换一位</button>' +
          '</span>' +
        '</div>';
      } else if (state.mode === 'duo' && state.contact) {
        const c = state.contact;
        const taTurn = state.turn === 'ta';
        el.innerHTML = '<div class="mg-duo-card is-duo' + (taTurn ? ' is-ta-turn' : '') + '">' +
          '<span class="mg-duo-avas">' + avaHtml({ name: opts.meName || '我' }, 'mg-ava me') + avaHtml(c) + '</span>' +
          '<span class="mg-duo-self"><b>和 ' + esc(c.name) + ' 一起玩</b><em>' + esc(duoHint) + '</em></span>' +
          '<span class="mg-duo-turn' + (taTurn ? ' ta' : '') + '"><i></i>' + (taTurn ? '轮到 ' + esc(c.name) : '轮到你了') + '</span>' +
          '<button type="button" class="mg-btn sm ghost" data-duo="exit">自己玩</button>' +
        '</div>';
      } else {
        el.innerHTML = '<div class="mg-duo-card">' +
          '<span class="mg-duo-self"><b>自己玩</b><em>' + esc(soloHint) + '</em></span>' +
          '<button type="button" class="mg-btn sm" data-duo="pick">' + DUO_ICON + '和联系人一起玩</button>' +
        '</div>';
      }
    }
    function closeSheet(restoreFocus) {
      const sheet = state.sheet;
      state.sheet = null;
      if (sheet) sheet.remove();
      if (restoreFocus !== false) {
        const f = state.lastFocus;
        state.lastFocus = null;
        if (f && typeof f.focus === 'function' && document.contains(f)) {
          try { f.focus(); } catch (e) {}
        }
      }
    }
    function sheetFocusables(wrap) {
      if (!wrap) return [];
      const list = wrap.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
      return Array.prototype.filter.call(list, function (el) {
        return !el.disabled && el.getAttribute('aria-hidden') !== 'true';
      });
    }
    function openSheet() {
      closeSheet(false);
      state.lastFocus = document.activeElement;
      const list = contactList();
      let rows;
      if (!list.length) {
        rows = '<div class="mg-sheet-empty">通讯录里还没有联系人。先去桌面「联系人」添加一位，再回来一起玩。</div>';
      } else {
        rows = list.map(function (c) {
          const ci = contactInfo(c.id);
          return '<div class="mg-contact">' + avaHtml(ci) +
            '<span class="mg-contact-main"><b>' + esc(ci.name) + '</b><small>' + esc(duoHint) + '</small></span>' +
            '<button type="button" class="mg-btn sm" data-duo="invite" data-cid="' + esc(ci.id) + '">邀请</button>' +
          '</div>';
        }).join('');
      }
      const wrap = document.createElement('div');
      wrap.className = 'mg-mask';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', '和联系人一起玩');
      wrap.innerHTML =
        '<div class="mg-sheet">' +
          '<div class="mg-sheet-head">' +
            '<div><span class="mg-kicker">PLAY TOGETHER</span><b>和联系人一起玩</b>' +
              '<p class="mg-sheet-sub">' + esc(sheetSub) + '</p></div>' +
            '<button type="button" class="mg-icon-btn" data-duo="sheet-close" aria-label="关闭邀请名单">×</button>' +
          '</div>' +
          '<div class="mg-contact-list">' + rows + '</div>' +
        '</div>';
      wrap.addEventListener('click', function (e) {
        if (e.target === wrap) { closeSheet(); return; }
        const b = e.target && e.target.closest ? e.target.closest('[data-duo]') : null;
        if (!b) return;
        const act = b.getAttribute('data-duo');
        if (act === 'sheet-close') closeSheet();
        else if (act === 'invite') invite(b.getAttribute('data-cid'));
      });
      wrap.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
        if (e.key !== 'Tab') return;
        const items = sheetFocusables(wrap);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !wrap.contains(active)) { e.preventDefault(); try { last.focus(); } catch (err) {} }
        } else if (active === last) {
          e.preventDefault(); try { first.focus(); } catch (err) {}
        }
      });
      const mount = (root && root.querySelector && root.querySelector('.mg-app')) || root || document.body;
      if (mount && mount.appendChild) mount.appendChild(wrap); else document.body.appendChild(wrap);
      state.sheet = wrap;
      const focusBtn = wrap.querySelector('[data-duo="invite"]') || wrap.querySelector('button:not([disabled])');
      if (focusBtn) { try { focusBtn.focus(); } catch (e) {} }
    }
    function resolveInvite() {
      if (state.destroyed || state.mode !== 'pending' || !state.pending) return;
      const ci = state.pending;
      state.pending = null;
      if (Math.random() * 100 < acceptPct) {
        state.mode = 'duo';
        state.contact = ci;
        state.turn = 'me';
        state.rejected = null;
        render();
        sfx('accept');
        toast(ci.name + ' 同意了，和你轮流一起玩');
        if (typeof opts.onStart === 'function') { try { opts.onStart(ci); } catch (e) {} }
      } else {
        state.mode = 'rejected';
        state.rejected = ci;
        state.turn = 'me';
        render();
        sfx('reject');
        toast(ci.name + ' 婉拒了，可以再邀请一次');
      }
    }
    function scheduleInviteResolve(ms) {
      clearTimer();
      state.timer = setTimeout(function () {
        state.timer = 0;
        if (state.destroyed || state.mode !== 'pending' || !state.pending) return;
        if (gameLocked()) { scheduleInviteResolve(400); return; }
        resolveInvite();
      }, Math.max(120, ms));
    }
    function invite(cid) {
      closeSheet(false);
      const ci = contactInfo(cid);
      if (!ci.id) return;
      clearTimer(); clearTaTimer();
      state.mode = 'pending';
      state.pending = ci;
      state.rejected = null;
      render();
      sfx('invite');
      toast('已邀请 ' + ci.name + '，等 TA 回应…');
      scheduleInviteResolve(Math.floor(900 + Math.random() * 1300));
    }
    function cancelInvite() {
      clearTimer();
      state.pending = null;
      state.mode = state.contact ? 'duo' : 'solo';
      render();
      sfx('click');
    }
    function exitDuo() {
      clearTimer(); clearTaTimer();
      state.mode = 'solo';
      state.contact = null;
      state.rejected = null;
      state.turn = 'me';
      render();
      sfx('click');
      if (typeof opts.onExit === 'function') { try { opts.onExit(); } catch (e) {} }
    }
    function setTurn(who, o) {
      o = o || {};
      clearTaTimer();
      if (state.mode !== 'duo') { state.turn = 'me'; render(); return; }
      who = who === 'ta' ? 'ta' : 'me';
      const changed = state.turn !== who;
      state.turn = who;
      render();
      if (changed && o.sound !== false) sfx('turn', { ta: who === 'ta' });
      if (who === 'ta') {
        const delay = o.delay == null ? taDelay : Math.max(150, Number(o.delay) || taDelay);
        scheduleTaTurn(delay);
      }
    }
    function scheduleTaTurn(delay) {
      clearTaTimer();
      if (state.mode !== 'duo' || state.turn !== 'ta') return;
      state.taTimer = setTimeout(function () {
        state.taTimer = 0;
        if (state.destroyed || state.mode !== 'duo' || state.turn !== 'ta') return;
        if (gameLocked()) { scheduleTaTurn(400); return; }
        if (typeof opts.onTaTurn === 'function') { try { opts.onTaTurn(state.contact); } catch (e) {} }
      }, Math.max(120, delay));
    }
    function halt() {
      clearTaTimer();
      if (state.mode === 'duo' && state.turn === 'ta') { state.turn = 'me'; render(); }
    }
    function restore(cid, turn) {
      const id = String(cid || '');
      if (!id) return false;
      const C = contactsApi();
      if (C && typeof C.get === 'function') {
        let found = null;
        try { found = C.get(id); } catch (e) { found = null; }
        if (!found) return false;
      }
      const ci = contactInfo(id);
      if (!ci.id) return false;
      clearTimer(); clearTaTimer();
      state.mode = 'duo';
      state.contact = ci;
      state.pending = null;
      state.rejected = null;
      state.turn = 'me';
      setTurn(turn === 'ta' ? 'ta' : 'me', { sound: false });
      return true;
    }
    function noteHtml() {
      if (!(state.mode === 'duo' && state.contact)) return '';
      return '<span class="mg-over-duo">' + avaHtml(state.contact, 'mg-ava sm') +
        '<em>和 ' + esc(state.contact.name) + ' 一起玩</em></span>';
    }
    function onElClick(e) {
      const b = e.target && e.target.closest ? e.target.closest('[data-duo]') : null;
      if (!b) return;
      const act = b.getAttribute('data-duo');
      if (act === 'pick') { sfx('tap'); openSheet(); }
      else if (act === 'invite') invite(b.getAttribute('data-cid'));
      else if (act === 'reinvite') invite(b.getAttribute('data-cid'));
      else if (act === 'cancel') cancelInvite();
      else if (act === 'exit') exitDuo();
    }
    if (el) el.addEventListener('click', onElClick);
    render();
    return {
      active: function () { return state.mode === 'duo' && !!state.contact; },
      who: function () { return state.mode === 'duo' ? state.turn : 'me'; },
      contact: function () { return state.contact; },
      mode: function () { return state.mode; },
      canPlay: function () { return state.mode === 'solo' || state.mode === 'rejected' || (state.mode === 'duo' && state.turn === 'me'); },
      restore: restore,
      setTurn: setTurn,
      halt: halt,
      noteHtml: noteHtml,
      openSheet: openSheet,
      destroy: function () {
        state.destroyed = true;
        clearTimer(); clearTaTimer(); closeSheet(false);
        if (el) el.removeEventListener('click', onElClick);
      }
    };
  }

  /* ---------------- 合成大西瓜配置 ---------------- */
  const FRUITS = [
    { n: '樱桃', c: ['#e9787a', '#c94d55'], r: 13 },
    { n: '草莓', c: ['#f08d7c', '#d45747'], r: 17 },
    { n: '葡萄', c: ['#ad86d4', '#7c56ae'], r: 22 },
    { n: '橘子', c: ['#f5aa58', '#dd7f2e'], r: 28 },
    { n: '柿子', c: ['#f58d52', '#d4622a'], r: 35 },
    { n: '苹果', c: ['#e66759', '#bc3d32'], r: 43 },
    { n: '桃子', c: ['#f4b9a6', '#dd8774'], r: 52 },
    { n: '菠萝', c: ['#f5cf58', '#d6a72f'], r: 62 },
    { n: '哈密瓜', c: ['#bcde92', '#8fb65e'], r: 73 },
    { n: '柚子', c: ['#f4d574', '#d8ad46'], r: 84 },
    { n: '西瓜', c: ['#63b45f', '#3d8e3f'], r: 96 }
  ];
  const MERGE_SCORE = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];

  /* ---------------- 通用面板骨架 ---------------- */
  function headHtml(o) {
    const stats = (o.stats || []).map(function (s) {
      return '<span class="mg-stat"><b id="' + esc(s.id) + '">' + esc(s.val) + '</b><em>' + esc(s.label) + '</em></span>';
    }).join('');
    return '<div class="mg-head">' +
      '<div class="mg-head-main">' +
        '<span class="mg-kicker">' + esc(o.kicker || '') + '</span>' +
        '<h3 class="mg-title">' + esc(o.title || '') + '</h3>' +
        (o.sub ? '<p class="mg-sub">' + esc(o.sub) + '</p>' : '') +
      '</div>' +
      '<div class="mg-stats">' + soundBtnHtml() + stats + '</div>' +
    '</div>';
  }
  function onClose(root, fn) {
    let done = false;
    const run = function () {
      if (done) return;
      done = true;
      window.removeEventListener('yanio:panel-close', run);
      try { fn(); } catch (e) {}
    };
    window.addEventListener('yanio:panel-close', run);
    return run;
  }

  /* ---------------- 随机玩法：每局模式 + 随机事件 + 联系人触发更换 ----------------
     不写联系人长期性格；所有效果只属于当前这局（g.rand / 本地 rnd.rand）。
     联系人每次关键行动由各游戏调用 randomMaybe，命中后同时换一个模式与事件。 */
  const RANDOM_DEFS = {
    ddz: {
      modes: [
        { id: 'aggro', name: '激进局', desc: 'AI 更爱叫地主、抢地主和加倍' },
        { id: 'steady', name: '稳健局', desc: 'AI 叫地主和加倍更谨慎' },
        { id: 'bomb', name: '炸弹局', desc: 'AI 更爱出炸弹，炸弹倍数再翻倍' }
      ],
      events: [
        { id: 'doubleEnd', name: '翻倍时刻', desc: '本局结算倍数额外 ×2' },
        { id: 'baseUp', name: '底分 +1', desc: '本局底分额外 +1' },
        { id: 'fastTurn', name: '快节奏', desc: '出牌倒计时缩短到 12 秒' }
      ]
    },
    monopoly: {
      modes: [
        { id: 'greedy', name: '囤地热', desc: '联系人更爱买地和升级' },
        { id: 'rentUp', name: '租金高涨', desc: '本局所有租金 ×1.5' },
        { id: 'startUp', name: '起点加成', desc: '本局经过起点额外 +200 元' }
      ],
      events: [
        { id: 'taxFree', name: '免税日', desc: '本局所得税全免' },
        { id: 'rentDown', name: '租金降温', desc: '本局所有租金 ×0.7' },
        { id: 'auctionHeat', name: '拍卖热', desc: '拒绝买地后联系人必定按 8 折接盘' }
      ]
    },
    flychess: {
      modes: [
        { id: 'lucky6', name: '幸运六', desc: '掷出 6 的概率提高到 1/4' },
        { id: 'swift', name: '顺风局', desc: '掷出 5 也能再摇一次' },
        { id: 'fast', name: '快节奏', desc: '掷骰与走子等待缩短' }
      ],
      events: [
        { id: 'startBoost', name: '起步加速', desc: '开局每位玩家各有一架飞机自动起飞' },
        { id: 'rollBonus', name: '骰子加成', desc: '掷出 1、2 时按多 1 点计算' },
        { id: 'extraRoll', name: '幸运连投', desc: '掷出 3 也能再摇一次' }
      ]
    },
    maze: {
      modes: [
        { id: 'swift', name: '快步局', desc: 'TA 自动走子的间隔缩短' },
        { id: 'steady', name: '稳步局', desc: 'TA 不绕路，直奔钥匙与出口' },
        { id: 'wide', name: '明目局', desc: '双方视野扩大 1 格' }
      ],
      events: [
        { id: 'timePlus', name: '时间宽裕', desc: '本局限时 +25%' },
        { id: 'timeTight', name: '争分夺秒', desc: '本局限时 -15%' },
        { id: 'keyGlow', name: '钥匙微光', desc: '开局直接点亮每把钥匙周围一小片' }
      ]
    },
    merge: {
      modes: [
        { id: 'double', name: '双倍果', desc: '合成得分 ×2' },
        { id: 'tiny', name: '小果局', desc: '只掉落前 3 种小水果' },
        { id: 'big', name: '大果局', desc: '开局就掉落 2~5 级水果' }
      ],
      events: [
        { id: 'slow', name: '慢满', desc: '警戒线撑满时间从 2 秒延长到 3.5 秒' },
        { id: 'bonus', name: '开局礼', desc: '新局直接 +120 分' },
        { id: 'giantBonus', name: '大果加赠', desc: '合成 7 级以上水果额外 +30 分' }
      ]
    },
    g2048: {
      modes: [
        { id: 'double', name: '双倍分', desc: '每次合并得分 ×2' },
        { id: 'four', name: '四星局', desc: '新方块出现 4 的概率提高到 35%' },
        { id: 'noUndo', name: '一命局', desc: '禁用「撤销一步」' }
      ],
      events: [
        { id: 'bonus', name: '开局礼', desc: '新局直接 +150 分' },
        { id: 'pure2', name: '纯二局', desc: '新方块只出现 2' },
        { id: 'milestone', name: '里程碑', desc: '每满 500 分额外 +100 分' }
      ]
    },
    pop: {
      modes: [
        { id: 'double', name: '双倍星', desc: '消除得分 ×2' },
        { id: 'calm', name: '轻松局', desc: '每关目标分数降低 20%' },
        { id: 'groupBonus', name: '连片局', desc: '一次消 5 个及以上额外 +25 分' }
      ],
      events: [
        { id: 'bonus', name: '开局礼', desc: '新局直接 +150 分' },
        { id: 'clearPlus', name: '全清大礼', desc: '整盘清空奖励从 2000 提高到 3000' },
        { id: 'levelBonus', name: '过关礼', desc: '每过一关额外 +100 分' }
      ]
    },
    link: {
      modes: [
        { id: 'double', name: '双倍配对', desc: '每次配对得分 ×2' },
        { id: 'combo', name: '连击局', desc: '4 秒内连对额外 +10 分' },
        { id: 'slowCombo', name: '悠长连对', desc: '连对判定时间从 4 秒延长到 6 秒' }
      ],
      events: [
        { id: 'bonus', name: '开局礼', desc: '新局直接 +120 分' },
        { id: 'clearPlus', name: '全清大礼', desc: '整盘连完额外 +100 分' },
        { id: 'shuffleBonus', name: '洗牌补贴', desc: '每次自动洗牌后额外 +30 分' }
      ]
    }
  };

  function randomPick(list, prevId) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length) return null;
    const pool = prevId && arr.length > 1 ? arr.filter(function (x) { return x.id !== prevId; }) : arr;
    return pool[Math.floor(Math.random() * pool.length)] || arr[0];
  }
  function randomRoll(game, prev) {
    const def = RANDOM_DEFS[String(game || '')];
    if (!def) return null;
    const m = randomPick(def.modes, prev && prev.modeId);
    const e = randomPick(def.events, prev && prev.eventId);
    if (!m || !e) return null;
    return {
      modeId: m.id, modeName: m.name, modeDesc: m.desc,
      eventId: e.id, eventName: e.name, eventDesc: e.desc,
      swaps: prev ? (Number(prev.swaps) || 0) + 1 : 0,
      at: Date.now()
    };
  }
  function randomEnsure(game, holder) {
    const def = RANDOM_DEFS[String(game || '')];
    if (!def) return null;
    const cur = holder && holder.rand;
    if (cur && def.modes.some(function (x) { return x.id === cur.modeId; }) &&
        def.events.some(function (x) { return x.id === cur.eventId; })) return cur;
    const r = randomRoll(game, null);
    if (holder) holder.rand = r;
    return r;
  }
  function randomMaybe(game, holder, opts) {
    opts = opts || {};
    const cur = randomEnsure(game, holder);
    if (!cur || !holder) return null;
    const now = Date.now();
    const minGap = opts.minGap == null ? 4500 : Math.max(0, Number(opts.minGap) || 0);
    const p = opts.p == null ? 0.25 : Math.max(0, Math.min(1, Number(opts.p) || 0));
    if (cur.at && now - cur.at < minGap) return null;
    if (Math.random() >= p) return null;
    const next = randomRoll(game, cur);
    if (next) holder.rand = next;
    return next;
  }
  function randomInfo(holder) {
    return holder && holder.rand ? holder.rand : holder;
  }
  function randomModeId(holder) {
    const r = randomInfo(holder);
    return r && r.modeId ? r.modeId : '';
  }
  function randomEventId(holder) {
    const r = randomInfo(holder);
    return r && r.eventId ? r.eventId : '';
  }
  function randomHtml(holder) {
    const r = randomInfo(holder);
    if (!r || !r.modeName) return '';
    return '<div class="yrand-head"><span>随机玩法</span><em>联系人行动会触发随机更换</em></div>' +
      '<div class="yrand-items">' +
        '<span class="yrand-item"><b>模式 · ' + esc(r.modeName) + '</b><em>' + esc(r.modeDesc) + '</em></span>' +
        '<span class="yrand-item"><b>事件 · ' + esc(r.eventName) + '</b><em>' + esc(r.eventDesc) + '</em></span>' +
      '</div>';
  }
  function randomSummary(r) {
    r = randomInfo(r);
    return r ? ('模式「' + r.modeName + '」/ 事件「' + r.eventName + '」') : '';
  }

  return {
    STATS_KEY: STATS_KEY,
    clamp: clamp, esc: esc, fmtScore: fmtScore,
    blankStats: blankStats, parseStats: parseStats, readStats: readStats, writeStats: writeStats,
    stat: stat, record: record, statForDiff: statForDiff, fmtStats: fmtStats, daily: daily, dailyTasks: dailyTasks, achievements: achievements, achievementCount: achievementCount, dailyBarHtml: dailyBarHtml, achText: achText, recordOther: recordOther, todayStr: todayStr, soloLoad: soloLoad, soloSet: soloSet, duoLoad: duoLoad, duoSet: duoSet,
    DIFF_LEVELS: DIFF_LEVELS, DIFF_DEFAULT: DIFF_DEFAULT, normDiff: normDiff, diffOf: diffOf, setDiff: setDiff, diffBarHtml: diffBarHtml, bindDiff: bindDiff,
    DIFF_LEVELS: DIFF_LEVELS, DIFF_DEFAULT: DIFF_DEFAULT, normDiff: normDiff, diffOf: diffOf, setDiff: setDiff, diffBarHtml: diffBarHtml, bindDiff: bindDiff,
    SKIN_DEFS: SKIN_DEFS, SKIN_MAX_SCHEMES: SKIN_MAX_SCHEMES,
    skinMap: skinMap, skinRef: skinRef, skinSrc: skinSrc, skinSlots: skinSlots,
    skinSchemesOf: skinSchemesOf, skinSchemeOn: skinSchemeOn,
    setSkinRef: setSkinRef, clearSkinRef: clearSkinRef, useSkinScheme: useSkinScheme,
    saveSkinScheme: saveSkinScheme, renameSkinScheme: renameSkinScheme, moveSkinScheme: moveSkinScheme, deleteSkinScheme: deleteSkinScheme, resetSkins: resetSkins,
    readSkinImage: readSkinImage, putSkinImage: putSkinImage, mountSkin: mountSkin,
    VOL_LEVELS: VOL_LEVELS, volTier: volTier, volLabel: volLabel, haptic: haptic,
    isSoundOn: isSoundOn, setSound: setSound, setSoundVol: setSoundVol, sfx: sfx,
    isMusicOn: isMusicOn, setMusic: setMusic,
    soundBtnHtml: soundBtnHtml, syncSound: syncSound, bindSound: bindSound,
    MUSIC_TRACKS: MUSIC_TRACKS, bgmFreq: bgmFreq, bgmCompile: bgmCompile,
    bgmPlay: bgmPlay, bgmStop: bgmStop, bgmRefresh: bgmRefresh, bgmWanted: bgmWanted, bgmState: function () { return { game: bgm.game, playing: bgm.playing, step: bgm.step }; },
    gameLocked: gameLocked,
    slide2048: slide2048, spawn2048: spawn2048, new2048: new2048, has2048Move: has2048Move, empty2048: empty2048,
    POP_N: POP_N, POP_CLEAR_BONUS: POP_CLEAR_BONUS, popLevelTarget: popLevelTarget, popLevelColors: popLevelColors,
    popGroups: popGroups, popAfterPop: popAfterPop, popScore: popScore,
    linkFindPath: linkFindPath, linkMatches: linkMatches, newLinkKinds: newLinkKinds, shuffleLinkKinds: shuffleLinkKinds,
    aiMergeX: aiMergeX, eval2048: eval2048, ai2048Move: ai2048Move, popBestGroup: popBestGroup, linkBestPair: linkBestPair,
    contactList: contactList, contactInfo: contactInfo, avaHtml: avaHtml, createDuo: createDuo,
    contribHtml: contribHtml, sendBtnHtml: sendBtnHtml, sendChatLine: sendChatLine,
    FRUITS: FRUITS, MERGE_SCORE: MERGE_SCORE,
    headHtml: headHtml, onClose: onClose,
    RANDOM_DEFS: RANDOM_DEFS, randomRoll: randomRoll, randomEnsure: randomEnsure, randomMaybe: randomMaybe,
    randomHtml: randomHtml, randomSummary: randomSummary, randomModeId: randomModeId, randomEventId: randomEventId
  };
});
