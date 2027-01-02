/* yanio · 小游戏：连连看
   8×10 牌面，两张同图案的牌能用不超过两次转折的线连起来就能消除；
   每对 +10、4 秒内连对 +5、整盘清空 +100；死局自动洗牌。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const esc = M.esc;
  const ROWS = 8, COLS = 10;
  const PAIR_PT = 10, COMBO_PT = 5, CLEAR_PT = 100;
  const DIFF_CFG = {
    easy: { kinds: 5, comboMs: 5000 },
    normal: { kinds: 8, comboMs: 4000 },
    hard: { kinds: 12, comboMs: 3000 }
  };
  const DIFF_DESC = {
    easy: '只用 5 种图案，连对判定延长到 5 秒',
    normal: '8 种图案，连对判定 4 秒',
    hard: '12 种图案，连对判定缩短到 3 秒'
  };
  const FACES = [
    { a: '#f5a39d', b: '#d8655b', svg: '<path d="M12 20S4.8 15.2 2.9 10.8A5.1 5.1 0 0 1 12 6.2a5.1 5.1 0 0 1 9.1 4.6C19.2 15.2 12 20 12 20Z"/>' },
    { a: '#f7c88e', b: '#de9a4c', svg: '<path d="M5 19C5 10.5 11.5 5 19 5c0 8-5.5 14-14 14Z"/><path d="M5 19c2.5-5 6-8 10-10"/>' },
    { a: '#f5dc8a', b: '#d8b54b', svg: '<path d="M7 18.5h10a3.5 3.5 0 0 0 .5-6.9A5.5 5.5 0 0 0 6.5 12 3.4 3.4 0 0 0 7 18.5Z"/>' },
    { a: '#aee0a6', b: '#72b86b', svg: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>' },
    { a: '#98d6cf', b: '#5caa9f', svg: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/>' },
    { a: '#a4d8ec', b: '#68a8cd', svg: '<path d="M12 3.5c3.5 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2.5-6 6-10Z"/>' },
    { a: '#aecbf2', b: '#7397d6', svg: '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8C10.5 8 10.5 5 12 3.8c1.5 1.2 1.5 4.2 0 6ZM14.2 12c1.8-1.5 4.8-1.5 6 0-1.2 1.5-4.2 1.5-6 0ZM12 14.2c1.5 1.8 1.5 4.8 0 6-1.5-1.2-1.5-4.2 0-6ZM9.8 12c-1.8 1.5-4.8 1.5-6 0 1.2-1.5 4.2-1.5 6 0Z"/>' },
    { a: '#ccb8f3', b: '#9a7fd9', svg: '<path d="M6.5 4h11L21 9l-9 11L3 9Z"/><path d="M3 9h18M9 4l-1.5 5L12 20l4.5-11L15 4"/>' },
    { a: '#f2b3d1', b: '#d985ad', svg: '<path d="M5 6h11v6a5.5 5.5 0 0 1-11 0Z"/><path d="M16 8h1.8a2.2 2.2 0 0 1 0 4.4H16M4.5 20h12"/>' },
    { a: '#ecb99e', b: '#cf8c69', svg: '<path d="M6 16.5v-5a6 6 0 0 1 12 0v5l1.8 2.5H4.2Z"/><path d="M10 21.5a2.2 2.2 0 0 0 4 0"/>' },
    { a: '#cbd59f', b: '#9dad6f', svg: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M13.5 9.5 16 12"/>' },
    { a: '#b7c5cf', b: '#8798a6', svg: '<path d="M4 5.5c2.7-.9 5.4-.8 8 .6 2.6-1.4 5.3-1.5 8-.6v12.6c-2.7-.9-5.4-.8-8 .6-2.6-1.4-5.3-1.5-8-.6z"/><path d="M12 6.1v12.6"/>' }
  ];

  function build(root) {
    const st0 = M.stat('link');
    root.innerHTML =
      '<div class="mg-app mg-link-app">' +
        M.headHtml({
          kicker: 'LINK & PAIR',
          title: '连连看',
          sub: '点两张相同的牌，连线转折不超过两次就能消除。',
          stats: [
            { id: 'mg-link-best', val: M.fmtScore(st0.best), label: '最高分' },
            { id: 'mg-link-plays', val: String(st0.plays), label: '局数' }
          ]
        }) +
        M.diffBarHtml('link', DIFF_DESC) +
        M.dailyBarHtml('link') +
        '<div class="mg-duo" id="mg-link-duo"></div>' +
        '<div class="yrand-bar" id="mg-link-rand"></div>' +
        '<div class="mg-stage mg-link-stage">' +
          '<div class="mg-link-grid" id="mg-link-grid" aria-label="连连看棋盘"></div>' +
          '<div class="mg-overlay" id="mg-link-over" hidden></div>' +
        '</div>' +
        '<div class="mg-hud">' +
          '<span class="mg-score-wrap">本局 <b id="mg-link-score">0</b> 分</span>' +
          '<span class="mg-pill" id="mg-link-left">剩 80 块</span>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn primary" id="mg-link-restart">重新开始</button>' +
        '</div>' +
        '<div class="mg-skin-host" id="mg-link-skin"></div>' +
      '</div>';

    const gridEl = root.querySelector('#mg-link-grid');
    const overEl = root.querySelector('#mg-link-over');
    const scoreEl = root.querySelector('#mg-link-score');
    const leftEl = root.querySelector('#mg-link-left');
    const bestEl = root.querySelector('#mg-link-best');
    const playsEl = root.querySelector('#mg-link-plays');
    const restartBtn = root.querySelector('#mg-link-restart');
    M.bindSound(root, 'link');

    let kinds = [];
    let score = 0, left = ROWS * COLS, sel = null, over = false, busy = false;
    let streakAt = 0, reshuffles = 0;
    let contrib = { me: 0, ta: 0 };
    let lastBy = 'me';
    let rnd = { rand: M.randomRoll('link', null) };
    let diff = M.diffOf('link');
    function diffCfg() { return DIFF_CFG[diff] || DIFF_CFG.easy; }
    let closed = false;
    const timers = new Set();
    function syncRand() {
      const el = root.querySelector('#mg-link-rand');
      if (el) el.innerHTML = M.randomHtml(rnd);
    }
    M.bindDiff(root, 'link', DIFF_DESC, function (next) { diff = next; restart(); });
    M.mountSkin(root, 'link', {
      hostSel: '#mg-link-skin',
      label: '图腾皮肤 · 用自己的图',
      defaultLabel: '设计图腾',
      resetLabel: '这套全部恢复默认图腾',
      hint: '12 个固定图案槽位，点哪格换哪格，当场就玩（图只存在本机）· 上面整套装成方案随时切；「一次传一套」按顺序铺满 12 格',
      slots: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      slotName: function (slot) { return '第 ' + (Number(slot) + 1) + ' 格'; },
      slotHtml: function (slot) {
        const f = FACES[slot % FACES.length];
        return '<i class="mg-skin-face mg-skin-link" style="background:linear-gradient(155deg,' + f.a + ',' + f.b + ')"><svg viewBox="0 0 24 24" aria-hidden="true">' + f.svg + '</svg></i>';
      },
      onChange: repaintTiles
    });
    function maybeRandSwap() {
      if (over) return false;
      const next = M.randomMaybe('link', rnd, { p: 0.32, minGap: 4000 });
      if (!next) return false;
      syncRand();
      const c = duo.contact();
      try { if (H.toast) H.toast((c ? c.name : '联系人') + ' 触发随机更换：' + M.randomSummary(next)); } catch (e) {}
      return true;
    }
    syncRand();
    function alive() { return !closed && H.current === 'link'; }
    function later(ms, fn) {
      const id = setTimeout(function () {
        timers.delete(id);
        if (!alive()) return;
        if (M.gameLocked()) { later(260, fn); return; }
        fn();
      }, ms);
      timers.add(id);
      return id;
    }
    function clearLater() { timers.forEach(function (id) { clearTimeout(id); }); timers.clear(); }

    const duo = M.createDuo({
      root: root,
      el: root.querySelector('#mg-link-duo'),
      game: 'link',
      soloHint: '自己连牌，或邀请联系人轮流连对',
      duoHint: '轮流连牌，共用棋盘和分数',
      sheetSub: '选一位联系人，同意后你们轮流连同一盘牌，分数一起算。',
      delayMs: 620,
      onStart: function () {
        M.soloSet('link', null);
        if (over) { restart(); return; }
        sel = null;
        renderGrid();
        duo.setTurn('me', { sound: false });
        saveDuo();
      },
      onExit: function () {
        M.duoSet('link', null);
        const note = overEl.querySelector('.mg-over-duo');
        if (note) note.remove();
        const cb = overEl.querySelector('.mg-over-contrib');
        if (cb) cb.remove();
        const sb = overEl.querySelector('#mg-link-send');
        if (sb) sb.remove();
        sel = null;
        renderGrid();
        saveSolo();
      },
      onTaTurn: function () { taMove(); }
    });
    function saveDuo(force) {
      if (M.gameLocked()) return;
      if (!duo.active() || over) { M.duoSet('link', null); return; }
      if (busy && !force) return;
      const c = duo.contact();
      if (!c) { M.duoSet('link', null); return; }
      const turn = (force && busy) ? (lastBy === 'ta' ? 'me' : 'ta') : duo.who();
      M.duoSet('link', {
        cid: c.id,
        turn: turn,
        at: Date.now(),
        state: {
          kinds: kinds.map(function (k) { return (k == null || k < 0) ? -1 : k; }),
          score: score,
          diff: diff,
          rand: rnd.rand,
          left: left,
          streakAt: streakAt,
          reshuffles: reshuffles,
          contrib: { me: contrib.me, ta: contrib.ta },
          lastBy: lastBy
        }
      });
    }
    function saveSolo(force) {
      if (M.gameLocked()) return;
      if (over) { M.soloSet('link', null); return; }
      if (duo.active()) { M.soloSet('link', null); return; }
      if (busy && !force) return;
      if (!kinds.length) return;
      M.soloSet('link', { at: Date.now(), state: {
        kinds: kinds.map(function (k) { return (k == null || k < 0) ? -1 : k; }),
        score: score, diff: diff, left: left, streakAt: streakAt, reshuffles: reshuffles, rand: rnd.rand
      } });
    }
    function tryRestoreSolo() {
      const saved = M.soloLoad('link');
      if (!saved) return false;
      const st = saved.state || {};
      if (!Array.isArray(st.kinds) || st.kinds.length !== ROWS * COLS) { M.soloSet('link', null); return false; }
      const ks = st.kinds.map(function (v) {
        const n = Math.floor(Number(v));
        return (v == null || !(n >= 0 && n < FACES.length)) ? -1 : n;
      });
      const live = ks.filter(function (k) { return k >= 0; }).length;
      if (!live) { M.soloSet('link', null); return false; }
      kinds = M.linkMatches(ks, ROWS, COLS).length ? ks : M.shuffleLinkKinds(ks, ROWS, COLS);
      left = live;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      streakAt = Math.max(0, Number(st.streakAt) || 0);
      reshuffles = Math.max(0, Math.floor(Number(st.reshuffles) || 0));
      contrib = { me: 0, ta: 0 };
      lastBy = 'me';
      sel = null;
      over = false;
      busy = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      renderGrid();
      updateHud();
      try { if (H.toast) H.toast('已恢复上次的连连看进度'); } catch (e) {}
      return true;
    }
    function tryRestore() {
      const saved = M.duoLoad('link');
      if (!saved) return false;
      const st = saved.state;
      if (!st || !Array.isArray(st.kinds) || st.kinds.length !== ROWS * COLS) { M.duoSet('link', null); return false; }
      const ks = st.kinds.map(function (v) {
        const n = Math.floor(Number(v));
        return (v == null || !(n >= 0 && n < FACES.length)) ? -1 : n;
      });
      const live = ks.filter(function (k) { return k >= 0; }).length;
      if (!live) { M.duoSet('link', null); return false; }
      kinds = M.linkMatches(ks, ROWS, COLS).length ? ks : M.shuffleLinkKinds(ks, ROWS, COLS);
      left = live;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      streakAt = Math.max(0, Number(st.streakAt) || 0);
      reshuffles = Math.max(0, Math.floor(Number(st.reshuffles) || 0));
      contrib = {
        me: Math.max(0, Math.floor(Number(st.contrib && st.contrib.me) || 0)),
        ta: Math.max(0, Math.floor(Number(st.contrib && st.contrib.ta) || 0))
      };
      lastBy = st.lastBy === 'ta' ? 'ta' : 'me';
      sel = null;
      over = false;
      busy = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      renderGrid();
      updateHud();
      if (!duo.restore(saved.cid, saved.turn)) {
        M.duoSet('link', null);
        kinds = [];
        return false;
      }
      return true;
    }

    function updateHud() {
      scoreEl.textContent = M.fmtScore(score);
      leftEl.textContent = '剩 ' + left + ' 块';
    }
    function skinSrcForKind(k) {
      const ref = M.skinRef('link', k % FACES.length);
      return ref ? M.skinSrc(ref) : '';
    }
    function tileHtml(i) {
      const k = kinds[i];
      if (k == null || k < 0) return '<span class="mg-link-slot"></span>';
      const f = FACES[k % FACES.length];
      const src = skinSrcForKind(k);
      return '<span class="mg-link-slot">' +
        '<button type="button" class="mg-link-tile' + (sel === i ? ' sel' : '') + (src ? ' has-img' : '') + '" data-lidx="' + i + '" ' +
        'aria-label="第 ' + (i + 1) + ' 格牌" aria-pressed="' + (sel === i ? 'true' : 'false') + '"' +
        (src ? '' : ' style="background:linear-gradient(155deg,' + f.a + ',' + f.b + ')"') + '>' +
        (src ? '<img src="' + esc(src) + '" alt="" draggable="false">' : '<svg viewBox="0 0 24 24" aria-hidden="true">' + f.svg + '</svg>') +
        '</button></span>';
    }
    function repaintTiles() {
      const tiles = gridEl.querySelectorAll('.mg-link-tile');
      for (let n = 0; n < tiles.length; n++) {
        const btn = tiles[n];
        const i = Number(btn.getAttribute('data-lidx'));
        if (!isFinite(i)) continue;
        const k = kinds[i];
        if (k == null || k < 0) continue;
        const f = FACES[k % FACES.length];
        const src = skinSrcForKind(k);
        btn.classList.toggle('has-img', !!src);
        if (src) {
          btn.removeAttribute('style');
          btn.innerHTML = '<img src="' + esc(src) + '" alt="" draggable="false">';
        } else {
          btn.style.background = 'linear-gradient(155deg,' + f.a + ',' + f.b + ')';
          btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + f.svg + '</svg>';
        }
      }
    }
    function renderGrid() {
      let html = '';
      for (let i = 0; i < ROWS * COLS; i++) html += tileHtml(i);
      gridEl.innerHTML = html;
    }
    function geometry() {
      const W = gridEl.clientWidth || 0;
      const H = gridEl.clientHeight || 0;
      const cs = getComputedStyle(gridEl);
      const gap = parseFloat(cs.columnGap || cs.gap || '0') || 4;
      const cell = (W - gap * (COLS - 1)) / COLS;
      return { W: W, H: H, gap: gap, cell: cell };
    }
    function drawLine(pts, color) {
      const g = geometry();
      if (!g.W || !g.H || !pts || pts.length < 2) return;
      let svg = gridEl.querySelector('.mg-link-lines');
      if (!svg) {
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'mg-link-lines');
        gridEl.appendChild(svg);
      }
      svg.setAttribute('viewBox', '0 0 ' + g.W + ' ' + g.H);
      const cx = function (p) { return Math.max(2, Math.min(g.W - 2, (p[1] - 1) * (g.cell + g.gap) + g.cell / 2)); };
      const cy = function (p) { return Math.max(2, Math.min(g.H - 2, (p[0] - 1) * (g.cell + g.gap) + g.cell / 2)); };
      const d = pts.map(function (p, idx) {
        return (idx ? 'L' : 'M') + cx(p).toFixed(1) + ' ' + cy(p).toFixed(1);
      }).join(' ');
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', d);
      el.setAttribute('class', 'mg-link-line');
      el.setAttribute('pathLength', '100');
      if (color) el.style.stroke = color;
      svg.appendChild(el);
      later(320, function () { if (el.parentNode) el.parentNode.removeChild(el); });
    }
    function floatText(txt, a, b) {
      const g = geometry();
      const ax = (a % COLS), ay = Math.floor(a / COLS);
      const bx = (b % COLS), by = Math.floor(b / COLS);
      const f = document.createElement('span');
      f.className = 'mg-float';
      f.textContent = txt;
      f.style.left = (((ax + bx) / 2) * (g.cell + g.gap) + g.cell / 2).toFixed(1) + 'px';
      f.style.top = (((ay + by) / 2) * (g.cell + g.gap) + g.cell / 2).toFixed(1) + 'px';
      gridEl.appendChild(f);
      later(820, function () { f.remove(); });
    }
    function finish() {
      if (over) return;
      over = true;
      busy = false;
      duo.halt();
      M.duoSet('link', null);
      M.soloSet('link', null);
      const clearGain = CLEAR_PT + (rnd.rand.eventId === 'clearPlus' ? 100 : 0);
      score += clearGain;
      contrib[lastBy === 'ta' ? 'ta' : 'me'] += clearGain;
      M.sfx('win');
      updateHud();
      const g = geometry();
      if (g.W) floatText('全清 +' + clearGain, 0, ROWS * COLS - 1);
      const rec = M.record('link', score, 0, { cleared: true, diff: diff });
      bestEl.textContent = M.fmtScore(rec.best);
      playsEl.textContent = String(rec.plays);
      overEl.innerHTML =
        '<b>整盘连完了！</b>' +
        duo.noteHtml() +
        M.contribHtml(duo, contrib) +
        '<span>本局 ' + M.fmtScore(score) + ' 分 · 最高 ' + M.fmtScore(rec.best) + ' 分' +
        (rec.newBest ? ' · 新纪录' : '') + ' · 本难度最高 ' + M.fmtScore(rec.diffBest) + ' 分' + (reshuffles ? ' · 洗牌 ' + reshuffles + ' 次' : '') + M.achText(rec.unlocked) + '</span>' +
        '<div class="mg-over-btns">' +
          '<button type="button" class="mg-btn primary" id="mg-link-again">再来一局</button>' +
          M.sendBtnHtml('mg-link-send', duo) +
        '</div>';
      overEl.hidden = false;
      const again = overEl.querySelector('#mg-link-again');
      if (again) again.addEventListener('click', function () { M.sfx('click'); restart(); });
      const send = overEl.querySelector('#mg-link-send');
      if (send) send.addEventListener('click', function () {
        const c = duo.contact();
        const ok = !!(c && M.sendChatLine(c.id,
          '刚才一起把连连看连完了！一共拿了 ' + M.fmtScore(score) + ' 分（你 ' +
          M.fmtScore(contrib.me) + ' · 我 ' + M.fmtScore(contrib.ta) + '）～'));
        send.disabled = true;
        send.textContent = ok ? '已发到聊天' : '发送失败';
        try { if (H.toast) H.toast(ok ? '战绩已发到聊天' : '发送失败，稍后再试'); } catch (e) {}
      });
    }
    function doMatch(a, b, path, by) {
      if (M.gameLocked()) return;
      const isTa = by === 'ta';
      if (isTa) {
        if (!duo.active() || duo.who() !== 'ta') return;
      } else if (!duo.canPlay()) return;
      busy = true;
      sel = null;
      const kind = kinds[a];
      kinds[a] = null;
      kinds[b] = null;
      left -= 2;
      const now = Date.now();
      const comboMs = diffCfg().comboMs;
      const chained = now - streakAt < (rnd.rand.modeId === 'slowCombo' ? Math.max(6000, comboMs) : comboMs);
      streakAt = now;
      let pairGain = PAIR_PT + (chained ? (rnd.rand.modeId === 'combo' ? 10 : COMBO_PT) : 0);
      if (rnd.rand.modeId === 'double') pairGain *= 2;
      score += pairGain;
      const who = isTa ? 'ta' : 'me';
      contrib[who] += pairGain;
      lastBy = who;
      M.sfx('match', { chained: chained });
      drawLine(path.pts, FACES[kind % FACES.length] && FACES[kind % FACES.length].b);
      const ea = gridEl.querySelector('.mg-link-tile[data-lidx="' + a + '"]');
      const eb = gridEl.querySelector('.mg-link-tile[data-lidx="' + b + '"]');
      if (ea) { ea.classList.remove('sel'); ea.classList.add('bye'); }
      if (eb) { eb.classList.remove('sel'); eb.classList.add('bye'); }
      updateHud();
      floatText((chained ? '连对 +' : '+') + pairGain, a, b);
      later(290, function () {
        if (!alive() || over) return;
        const g = gridEl.querySelector('.mg-link-lines');
        if (g) g.remove();
        if (left <= 0) { renderGrid(); finish(); return; }
        if (!M.linkMatches(kinds, ROWS, COLS).length) {
          kinds = M.shuffleLinkKinds(kinds, ROWS, COLS);
          reshuffles++;
          if (rnd.rand.eventId === 'shuffleBonus') { score += 30; contrib[lastBy === 'ta' ? 'ta' : 'me'] += 30; updateHud(); }
          M.sfx('shuffle');
          try { if (H.toast) H.toast('没有能连的了，自动洗了一轮牌'); } catch (e) {}
        }
        busy = false;
        renderGrid();
        if (duo.active()) {
          duo.setTurn(isTa ? 'me' : 'ta');
          saveDuo();
        } else {
          saveSolo(true);
        }
      });
    }
    function taMove() {
      if (over || busy || !duo.active() || duo.who() !== 'ta') return;
      let pair = M.linkBestPair(kinds, ROWS, COLS);
      if (!pair) {
        const any = kinds.some(function (k) { return k != null && k >= 0; });
        if (!any) { renderGrid(); finish(); return; }
        kinds = M.shuffleLinkKinds(kinds, ROWS, COLS);
        reshuffles++;
        if (rnd.rand.eventId === 'shuffleBonus') { score += 30; contrib[lastBy === 'ta' ? 'ta' : 'me'] += 30; updateHud(); }
        M.sfx('shuffle');
        try { if (H.toast) H.toast('没有能连的了，自动洗了一轮牌'); } catch (e) {}
        renderGrid();
        pair = M.linkBestPair(kinds, ROWS, COLS);
        if (!pair) { duo.setTurn('me'); return; }
      }
      doMatch(pair.a, pair.b, pair.path, 'ta');
      if (!over) maybeRandSwap();
    }
    function syncSel() {
      const tiles = gridEl.querySelectorAll('.mg-link-tile');
      for (let k = 0; k < tiles.length; k++) {
        const el = tiles[k];
        const on = Number(el.dataset.lidx) === sel;
        el.classList.toggle('sel', on);
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    function tap(i) {
      if (M.gameLocked() || over || busy || kinds[i] == null || kinds[i] < 0) return;
      if (!duo.canPlay()) return;
      if (sel === i) { sel = null; M.sfx('tap'); syncSel(); return; }
      if (sel == null) { sel = i; M.sfx('select'); syncSel(); return; }
      const a = sel;
      if (kinds[a] === kinds[i]) {
        const path = M.linkFindPath(kinds, ROWS, COLS, a, i);
        if (path) { doMatch(a, i, path); return; }
      }
      M.sfx('invalid');
      sel = i;
      syncSel();
      const el = gridEl.querySelector('.mg-link-tile[data-lidx="' + i + '"]');
      if (el) {
        el.classList.remove('no');
        void el.offsetWidth;
        el.classList.add('no');
        later(320, function () { if (el.isConnected) el.classList.remove('no'); });
      }
    }
    function restart() {
      rnd.rand = M.randomRoll('link', null);
      syncRand();
      kinds = M.newLinkKinds(ROWS, COLS, diffCfg().kinds);
      if (!M.linkMatches(kinds, ROWS, COLS).length) kinds = M.shuffleLinkKinds(kinds, ROWS, COLS);
      score = rnd.rand.eventId === 'bonus' ? 120 : 0;
      left = ROWS * COLS;
      sel = null;
      over = false;
      busy = false;
      streakAt = 0;
      reshuffles = 0;
      contrib = { me: 0, ta: 0 };
      lastBy = 'me';
      overEl.hidden = true;
      overEl.innerHTML = '';
      if (duo.active()) duo.setTurn('me', { sound: false });
      renderGrid();
      updateHud();
      if (duo.active()) saveDuo(); else saveSolo(true);
      const st = M.stat('link');
      bestEl.textContent = M.fmtScore(st.best);
      playsEl.textContent = String(st.plays);
    }

    gridEl.addEventListener('click', function (e) {
      const b = e.target && e.target.closest ? e.target.closest('.mg-link-tile') : null;
      if (!b) return;
      const i = Number(b.dataset.lidx);
      if (isFinite(i)) tap(i);
    });
    restartBtn.addEventListener('click', function () { if (M.gameLocked()) return; M.sfx('click'); restart(); });
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-link-again')) return;
    });
    function flushSave() { saveDuo(true); saveSolo(true); }
    function onVisibility() { if (document.hidden) flushSave(); }
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    M.onClose(root, function () {
      closed = true;
      clearLater();
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
      saveDuo(true);
      saveSolo(true);
      duo.destroy();
    });

    if (!tryRestore() && !tryRestoreSolo()) restart(); else syncRand();
  }

  H.register('link', { title: '连连看', build: build });
})();
