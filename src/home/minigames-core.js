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

  /* ---------------- 统计：最高分 / 局数 / 最高关 ---------------- */
  function blankStats() {
    return { v: 1, games: { merge: { best: 0, plays: 0 }, g2048: { best: 0, plays: 0 }, pop: { best: 0, plays: 0, lvl: 0 }, link: { best: 0, plays: 0 } } };
  }
  function normStat(raw, id) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {
      best: Math.max(0, Math.floor(Number(src.best) || 0)),
      plays: Math.max(0, Math.floor(Number(src.plays) || 0))
    };
    if (id === 'pop') out.lvl = Math.max(0, Math.floor(Number(src.lvl) || 0));
    return out;
  }
  function parseStats(raw) {
    let d = null;
    try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { d = null; }
    const out = blankStats();
    const gs = d && d.games && typeof d.games === 'object' ? d.games : null;
    if (!gs) return out;
    ['merge', 'g2048', 'pop', 'link'].forEach(function (id) {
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
  function record(id, score, lvl, opts) {
    const doc = readStats();
    const g = doc.games[id] || (doc.games[id] = normStat({}, id));
    const val = Math.max(0, Math.floor(Number(score) || 0));
    const prevBest = g.best;
    if (!(opts && opts.noPlay)) g.plays += 1;
    if (val > g.best) g.best = val;
    if (id === 'pop') {
      const l = Math.max(0, Math.floor(Number(lvl) || 0));
      if (l > (g.lvl || 0)) g.lvl = l;
      if (lvl != null) g.lvl = Math.max(g.lvl || 0, l);
    }
    writeStats(doc);
    return { best: g.best, plays: g.plays, lvl: g.lvl || 0, newBest: val > prevBest };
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
  function spawn2048(grid, rng) {
    const empty = empty2048(grid);
    if (!empty.length) return -1;
    const idx = empty[Math.floor(rnd(rng) * empty.length) % empty.length];
    grid[idx] = rnd(rng) < 0.9 ? 2 : 4;
    return idx;
  }
  function new2048(rng) {
    const g = new Array(16).fill(0);
    spawn2048(g, rng);
    spawn2048(g, rng);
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
  function popLevelTarget(l) { return 800 + (Math.max(1, l | 0) - 1) * 400; }
  function popLevelColors(l) { return Math.min(5, 3 + Math.floor((Math.max(1, l | 0) - 1) / 3)); }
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
        if (kinds[r * cols + c] >= 0) occ[(r + 1) * C + (c + 1)] = 1;
      }
    }
    const ar = Math.floor(a / cols) + 1, ac = a % cols + 1;
    const br = Math.floor(b / cols) + 1, bc = b % cols + 1;
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const best = new Array(R * C).fill(9);
    const queue = [[ar, ac, -1, 0, [[ar, ac]]]];
    best[ar * C + ac] = 0;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const r = cur[0], c = cur[1], dir = cur[2], turns = cur[3], path = cur[4];
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
        if (occ[nr * C + nc] && !(nr === br && nc === bc)) continue;
        const nt = dir === -1 ? turns : (d === dir ? turns : turns + 1);
        if (nt > 2) continue;
        const npath = (dir === -1 || d === dir) ? path : path.concat([[r, c]]);
        if (nr === br && nc === bc) return { turns: nt, pts: npath.concat([[nr, nc]]) };
        if (nt >= best[nr * C + nc]) continue;
        best[nr * C + nc] = nt;
        queue.push([nr, nc, d, nt, npath]);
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
      '<div class="mg-stats">' + stats + '</div>' +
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

  return {
    STATS_KEY: STATS_KEY,
    clamp: clamp, esc: esc, fmtScore: fmtScore,
    blankStats: blankStats, parseStats: parseStats, readStats: readStats, writeStats: writeStats,
    stat: stat, record: record, fmtStats: fmtStats,
    slide2048: slide2048, spawn2048: spawn2048, new2048: new2048, has2048Move: has2048Move, empty2048: empty2048,
    POP_N: POP_N, POP_CLEAR_BONUS: POP_CLEAR_BONUS, popLevelTarget: popLevelTarget, popLevelColors: popLevelColors,
    popGroups: popGroups, popAfterPop: popAfterPop, popScore: popScore,
    linkFindPath: linkFindPath, linkMatches: linkMatches, newLinkKinds: newLinkKinds, shuffleLinkKinds: shuffleLinkKinds,
    FRUITS: FRUITS, MERGE_SCORE: MERGE_SCORE,
    headHtml: headHtml, onClose: onClose
  };
});
