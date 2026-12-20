/* yanio · 桌面第三页斗地主：纯规则 / 牌型 / 候选出牌 / AI 评估
   浏览器挂在 window.DDZCore；Node 测试用 module.exports。无 DOM、无存储依赖。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DDZCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  const RANK_LABEL = { 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
  const SUITS = ['♠', '♥', '♣', '♦'];
const COMBO_LABEL = {
  single: '单张', pair: '对子', triple: '三张', triple_single: '三带一', triple_pair: '三带一对',
  straight: '顺子', pair_straight: '连对', plane: '飞机', plane_single: '飞机带单', plane_pair: '飞机带对',
  four_two_single: '四带二', four_two_pair: '四带两对', bomb: '炸弹', rocket: '王炸'
};
function combo(type, len, main) { return { type: type, len: len, main: main, label: COMBO_LABEL[type] || type }; }
function makeDeck() {
  const deck = [];
  for (let r = 3; r <= 15; r++) {
    for (let s = 0; s < 4; s++) deck.push({ id: r + '-' + s, r: r, s: s });
  }
  deck.push({ id: '16-0', r: 16, s: 0 });
  deck.push({ id: '17-0', r: 17, s: 0 });
  return deck;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function sortHand(hand) {
  hand.sort(function (a, b) { return a.r - b.r || a.s - b.s; });
  return hand;
}
function rankLabel(r) { return r === 16 ? '小' : r === 17 ? '大' : (RANK_LABEL[r] || String(r)); }
function cardName(c) {
  if (c.r === 16) return '小王';
  if (c.r === 17) return '大王';
  return (SUITS[c.s] || '') + (RANK_LABEL[c.r] || c.r);
}

function analyzePlane(cnt, ranks, n) {
  const baseRanks = ranks.filter(function (r) { return r <= 14 && cnt[r] >= 3; });
  let i = 0;
  while (i < baseRanks.length) {
    let j = i;
    while (j + 1 < baseRanks.length && baseRanks[j + 1] === baseRanks[j] + 1) j++;
    const run = baseRanks.slice(i, j + 1);
    for (let len = run.length; len >= 2; len--) {
      for (let s = 0; s + len <= run.length; s++) {
        const win = run.slice(s, s + len);
        const pure = n === len * 3;
        const single = n === len * 4;
        const pair = n === len * 5;
        if (!pure && !single && !pair) continue;
        let baseOk = true;
        win.forEach(function (r) { if (cnt[r] !== 3) baseOk = false; });
        if (!baseOk) continue;
        const rem = {};
        ranks.forEach(function (r) { if (win.indexOf(r) < 0) rem[r] = cnt[r]; });
        let remCount = 0;
        Object.keys(rem).forEach(function (k) { remCount += rem[k]; });
        if (remCount !== n - len * 3) continue;
        if (pure && remCount === 0) return combo('plane', len, win[len - 1]);
        if (single && remCount === len) {
          const ok = Object.keys(rem).every(function (k) { return rem[k] <= 2; });
          if (ok) return combo('plane_single', len, win[len - 1]);
        }
        if (pair && remCount === len * 2) {
          const ok = Object.keys(rem).every(function (k) { return rem[k] === 2; });
          if (ok) return combo('plane_pair', len, win[len - 1]);
        }
      }
    }
    i = j + 1;
  }
  return null;
}
function analyze(cards) {
  if (!Array.isArray(cards) || !cards.length) return null;
  const n = cards.length;
  const cnt = {};
  cards.forEach(function (c) { const r = Number(c.r); cnt[r] = (cnt[r] || 0) + 1; });
  const ranks = Object.keys(cnt).map(Number).sort(function (a, b) { return a - b; });
  const maxR = ranks[ranks.length - 1];
  const consec = ranks.every(function (r, i) { return i === 0 || r === ranks[i - 1] + 1; });
  const noWide = maxR <= 14;
  if (n === 2 && cnt[16] === 1 && cnt[17] === 1) return combo('rocket', 1, 17);
  if (n === 4 && ranks.length === 1) return combo('bomb', 1, ranks[0]);
  if (n === 1) return combo('single', 1, ranks[0]);
  if (n === 2 && ranks.length === 1) return combo('pair', 1, ranks[0]);
  if (n === 3 && ranks.length === 1) return combo('triple', 1, ranks[0]);
  if (n === 4) {
    const t = ranks.find(function (r) { return cnt[r] === 3; });
    if (t != null) return combo('triple_single', 1, t);
  }
  if (n === 5) {
    const t = ranks.find(function (r) { return cnt[r] === 3; });
    const p = ranks.find(function (r) { return cnt[r] === 2; });
    if (t != null && p != null) return combo('triple_pair', 1, t);
  }
  if (n >= 5 && ranks.length === n && noWide && consec) return combo('straight', n, maxR);
  if (n >= 6 && n % 2 === 0 && ranks.length === n / 2 && noWide && consec && ranks.every(function (r) { return cnt[r] === 2; })) {
    return combo('pair_straight', ranks.length, maxR);
  }
  if (n === 6) {
    const q = ranks.find(function (r) { return cnt[r] === 4; });
    if (q != null) return combo('four_two_single', 1, q);
  }
  if (n === 8) {
    const q = ranks.find(function (r) { return cnt[r] === 4; });
    if (q != null) {
      const rest = ranks.filter(function (r) { return r !== q; });
      if (rest.length === 2 && rest.every(function (r) { return cnt[r] === 2; })) return combo('four_two_pair', 1, q);
    }
  }
  return analyzePlane(cnt, ranks, n);
}
function beats(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.type === 'rocket') return b.type !== 'rocket';
  if (b.type === 'rocket') return false;
  if (a.type === 'bomb') {
    if (b.type === 'bomb') return a.main > b.main;
    return true;
  }
  if (b.type === 'bomb') return false;
  if (a.type !== b.type) return false;
  if (a.len !== b.len) return false;
  return a.main > b.main;
}

function cardsByRank(hand) {
  const map = {};
  hand.forEach(function (c) { (map[c.r] = map[c.r] || []).push(c); });
  Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return a.s - b.s; }); });
  return map;
}
function addRuns(sortedRanks, minLen, cb) {
  let i = 0;
  while (i < sortedRanks.length) {
    let j = i;
    while (j + 1 < sortedRanks.length && sortedRanks[j + 1] === sortedRanks[j] + 1) j++;
    if (j - i + 1 >= minLen) {
      for (let start = i; start <= j - minLen + 1; start++) {
        for (let end = start + minLen - 1; end <= j; end++) {
          cb(sortedRanks.slice(start, end + 1));
        }
      }
    }
    i = j + 1;
  }
}
function pickWings(by, ranks, exclude, count, group) {
  const ex = {};
  exclude.forEach(function (r) { ex[r] = 1; });
  const picked = [];
  if (group === 2) {
    let got = 0;
    for (let i = 0; i < ranks.length; i++) {
      const r = ranks[i];
      if (ex[r] || by[r].length < 2) continue;
      picked.push(by[r][0], by[r][1]);
      got++;
      if (got >= count) return picked;
    }
    return null;
  }
  for (let i = 0; i < ranks.length; i++) {
    const r = ranks[i];
    if (ex[r]) continue;
    const take = Math.min(by[r].length, 2);
    for (let k = 0; k < take && picked.length < count; k++) picked.push(by[r][k]);
    if (picked.length >= count) return picked;
  }
  return null;
}
function genMoves(hand) {
  const out = [];
  const seen = {};
  function add(cards) {
    if (!cards || !cards.length) return;
    const ids = cards.map(function (c) { return c.id; }).sort().join(',');
    if (seen[ids]) return;
    const cb = analyze(cards);
    if (!cb) return;
    seen[ids] = 1;
    out.push({ cards: cards.slice(), combo: cb });
  }
  const by = cardsByRank(hand);
  const ranks = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
  ranks.forEach(function (r) {
    add([by[r][0]]);
    if (by[r].length >= 2) add(by[r].slice(0, 2));
    if (by[r].length >= 3) add(by[r].slice(0, 3));
    if (by[r].length >= 4) add(by[r].slice(0, 4));
  });
  if (by[16] && by[17]) add([by[16][0], by[17][0]]);
  ranks.forEach(function (r) {
    if (by[r].length < 3) return;
    const base = by[r].slice(0, 3);
    ranks.forEach(function (k) {
      if (k === r) return;
      add(base.concat([by[k][0]]));
      if (by[k].length >= 2) add(base.concat(by[k].slice(0, 2)));
    });
  });
  const singleRanks = ranks.filter(function (r) { return r <= 14 && by[r].length >= 1; });
  addRuns(singleRanks, 5, function (run) { add(run.map(function (r) { return by[r][0]; })); });
  const pairRanks = ranks.filter(function (r) { return r <= 14 && by[r].length >= 2; });
  addRuns(pairRanks, 3, function (run) {
    let arr = [];
    run.forEach(function (r) { arr = arr.concat(by[r].slice(0, 2)); });
    add(arr);
  });
  const tripleRanks = ranks.filter(function (r) { return r <= 14 && by[r].length >= 3; });
  addRuns(tripleRanks, 2, function (run) {
    let base = [];
    run.forEach(function (r) { base = base.concat(by[r].slice(0, 3)); });
    add(base);
    const w1 = pickWings(by, ranks, run, run.length, 1);
    if (w1) add(base.concat(w1));
    const w2 = pickWings(by, ranks, run, run.length, 2);
    if (w2) add(base.concat(w2));
  });
  ranks.forEach(function (r) {
    if (by[r].length < 4) return;
    const quad = by[r].slice(0, 4);
    const w1 = pickWings(by, ranks, [r], 2, 1);
    if (w1) add(quad.concat(w1));
    const w2 = pickWings(by, ranks, [r], 2, 2);
    if (w2) add(quad.concat(w2));
  });
  return out;
}
function legalMoves(hand, g) {
  const all = genMoves(hand);
  if (!g || !g.last || g.last.seat === g.turn) return all;
  return all.filter(function (m) { return beats(m.combo, g.last.combo); });
}

function handStrength(cards) {
  let score = 0;
  const cnt = {};
  cards.forEach(function (c) { cnt[c.r] = (cnt[c.r] || 0) + 1; });
  if (cnt[17]) score += 2.2;
  if (cnt[16]) score += 1.6;
  for (let r = 3; r <= 15; r++) {
    const n = cnt[r] || 0;
    if (n === 4) score += 2.0;
    if (n === 3) score += 0.7;
    if (r >= 14 && n) score += n * 0.35;
    if (r === 15 && n) score += n * 0.45;
  }
  return score;
}

function shapeScore(hand, cntAll) {
  const rest = {};
  hand.forEach(function (c) { rest[c.r] = (rest[c.r] || 0) + 1; });
  let singles = 0, pairs = 0, triples = 0, quads = 0;
  Object.keys(rest).forEach(function (k) {
    const n = rest[k];
    if (n === 1) singles++;
    else if (n === 2) pairs++;
    else if (n === 3) triples++;
    else if (n === 4) quads++;
  });
  let sc = forEachRun(rest, 1) * 7 + forEachRun(rest, 2) * 5;
  sc += pairs * 1.5 + triples * 3 + quads * 9 - singles * 6;
  return sc;
}
function forEachRun(cnt, need) {
  const rs = Object.keys(cnt).map(Number).filter(function (r) { return r <= 14 && cnt[r] >= need; }).sort(function (a, b) { return a - b; });
  let runs = 0, len = 0, prev = -99;
  rs.forEach(function (r) {
    if (r === prev + 1) len++;
    else { if (len >= (need === 1 ? 5 : 3)) runs++; len = 1; }
    prev = r;
  });
  if (len >= (need === 1 ? 5 : 3)) runs++;
  return runs;
}

  return {
    RANK_LABEL: RANK_LABEL, SUITS: SUITS,
    makeDeck: makeDeck, shuffle: shuffle, sortHand: sortHand,
    rankLabel: rankLabel, cardName: cardName,
    analyze: analyze, beats: beats, genMoves: genMoves, legalMoves: legalMoves,
    handStrength: handStrength, shapeScore: shapeScore
  };
});
