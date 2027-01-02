/* yanio · 小游戏：消灭星星
   10×10 连片消除：点一块 ≥2 的同色星星一起消，上方下落、空列左移；
   每关有目标分，消无可消时结算（全清 +2000），够目标进下一关，不够本局结束。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const N = M.POP_N;
  const GAP = 4;
  const COLORS = [
    { a: '#f7a092', b: '#db6b5d', glyph: '✦', name: '珊瑚红' },
    { a: '#f9c67d', b: '#df983c', glyph: '●', name: '暖橙' },
    { a: '#acdda0', b: '#6caf65', glyph: '◆', name: '青绿' },
    { a: '#9ac9f2', b: '#5d92d0', glyph: '✚', name: '天蓝' },
    { a: '#c5adf2', b: '#8f72d2', glyph: '▲', name: '淡紫' }
  ];
  const DIFF_DESC = {
    easy: '每关目标分数 6 折，颜色最多 4 种',
    normal: '标准目标分数与颜色数量',
    hard: '目标分数提高 35%，开局就有 4 种颜色'
  };

  function build(root) {
    const st0 = M.stat('pop');
    root.innerHTML =
      '<div class="mg-app mg-pop-app">' +
        M.headHtml({
          kicker: 'MATCH & POP',
          title: '消灭星星',
          sub: '点一块星星，相邻同色的会一起消除；消到目标分就能过关。',
          stats: [
            { id: 'mg-pop-best', val: M.fmtScore(st0.best), label: '最高分' },
            { id: 'mg-pop-bestlvl', val: String(st0.lvl || 0), label: '最高关' }
          ]
        }) +
        M.diffBarHtml('pop', DIFF_DESC) +
        M.dailyBarHtml('pop') +
        '<div class="mg-duo" id="mg-pop-duo"></div>' +
        '<div class="yrand-bar" id="mg-pop-rand"></div>' +
        '<div class="mg-stage mg-pop-stage">' +
          '<div class="mg-pop-grid" id="mg-pop-grid" aria-label="消灭星星棋盘"></div>' +
          '<div class="mg-overlay" id="mg-pop-over" hidden></div>' +
        '</div>' +
        '<div class="mg-hud mg-pop-hud">' +
          '<span class="mg-score-wrap">第 <b id="mg-pop-lvl">1</b> 关 · <b id="mg-pop-lvlscore">0</b> <em>/ <span id="mg-pop-target">800</span></em></span>' +
          '<div class="mg-progress"><i id="mg-pop-bar"></i></div>' +
          '<span class="mg-pill">总分 <b id="mg-pop-total">0</b></span>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn primary" id="mg-pop-restart">重新开始</button>' +
        '</div>' +
        '<div class="mg-skin-host" id="mg-pop-skin"></div>' +
      '</div>';

    const gridEl = root.querySelector('#mg-pop-grid');
    const overEl = root.querySelector('#mg-pop-over');
    const lvlEl = root.querySelector('#mg-pop-lvl');
    const lvlScoreEl = root.querySelector('#mg-pop-lvlscore');
    const targetEl = root.querySelector('#mg-pop-target');
    const totalEl = root.querySelector('#mg-pop-total');
    const barEl = root.querySelector('#mg-pop-bar');
    const bestEl = root.querySelector('#mg-pop-best');
    const bestLvlEl = root.querySelector('#mg-pop-bestlvl');
    const restartBtn = root.querySelector('#mg-pop-restart');
    M.bindSound(root, 'pop');

    let diff = M.diffOf('pop');
    let cells = [];
    let nextId = 1;
    let lvl = 1, target = M.popLevelTarget(1, diff), colorN = M.popLevelColors(1, diff);
    let lvlScore = 0, score = 0;
    let over = false, busy = false;
    let tileEls = new Map();
    let cellSize = 28;
    let contrib = { me: 0, ta: 0 };
    let lastBy = 'me';
    let rnd = { rand: M.randomRoll('pop', null) };
    let closed = false;
    const timers = new Set();
    function targetFor(l) {
      let t = M.popLevelTarget(l, diff);
      if (rnd.rand.modeId === 'calm') t = Math.round(t * 0.8 / 10) * 10;
      return t;
    }
    function levelColors(l) { return M.popLevelColors(l, diff); }
    M.bindDiff(root, 'pop', DIFF_DESC, function (next) { diff = next; restart(); });
    M.mountSkin(root, 'pop', {
      hostSel: '#mg-pop-skin',
      label: '星星皮肤 · 用自己的图',
      defaultLabel: '默认星星',
      resetLabel: '这套全部恢复默认星星',
      hint: '点哪一种换哪一种，当场就玩（图只存在本机）· 上面整套装成方案随时切；「一次传一套」按顺序铺 5 种颜色（最多 5 张）',
      slots: [0, 1, 2, 3, 4],
      slotName: function (slot) { return ['红', '橙', '绿', '蓝', '紫'][slot] || String(slot); },
      slotHtml: function (slot) {
        const c = COLORS[slot % COLORS.length];
        return '<i class="mg-skin-face mg-skin-pop" style="background:radial-gradient(circle at 34% 28%,' + c.a + ',' + c.b + ')">' + c.glyph + '</i>';
      },
      onChange: repaintTiles
    });
    function syncRand() {
      const el = root.querySelector('#mg-pop-rand');
      if (el) el.innerHTML = M.randomHtml(rnd);
    }
    function maybeRandSwap() {
      if (over) return false;
      const next = M.randomMaybe('pop', rnd, { p: 0.32, minGap: 4000 });
      if (!next) return false;
      syncRand();
      target = targetFor(lvl);
      updateHud();
      const c = duo.contact();
      try { if (H.toast) H.toast((c ? c.name : '联系人') + ' 触发随机更换：' + M.randomSummary(next)); } catch (e) {}
      return true;
    }
    syncRand();
    function alive() { return !closed && H.current === 'pop'; }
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
      el: root.querySelector('#mg-pop-duo'),
      game: 'pop',
      soloHint: '自己消星星闯关，或邀请联系人轮流点星星',
      duoHint: '轮流消星星，一起闯关算总分',
      sheetSub: '选一位联系人，同意后你们轮流点星星，共用关卡目标和总分。',
      delayMs: 640,
      onStart: function () {
        M.soloSet('pop', null);
        if (over) { restart(); return; }
        duo.setTurn('me', { sound: false });
        saveDuo();
      },
      onExit: function () {
        M.duoSet('pop', null);
        const note = overEl.querySelector('.mg-over-duo');
        if (note) note.remove();
        const cb = overEl.querySelector('.mg-over-contrib');
        if (cb) cb.remove();
        const sb = overEl.querySelector('#mg-pop-send');
        if (sb) sb.remove();
        saveSolo();
      },
      onTaTurn: function () { taMove(); }
    });
    function saveDuo(force) {
      if (M.gameLocked()) return;
      if (!duo.active() || over) { M.duoSet('pop', null); return; }
      if (busy && !force) return;
      const c = duo.contact();
      if (!c) { M.duoSet('pop', null); return; }
      const turn = (force && busy) ? (lastBy === 'ta' ? 'me' : 'ta') : duo.who();
      M.duoSet('pop', {
        cid: c.id,
        turn: turn,
        at: Date.now(),
        state: {
          colors: colorGrid(),
          lvl: lvl,
          lvlScore: lvlScore,
          score: score,
          diff: diff,
          rand: rnd.rand,
          contrib: { me: contrib.me, ta: contrib.ta },
          lastBy: lastBy
        }
      });
    }
    function saveSolo(force) {
      if (M.gameLocked()) return;
      if (over) { M.soloSet('pop', null); return; }
      if (duo.active()) { M.soloSet('pop', null); return; }
      if (busy && !force) return;
      if (!cells.length) return;
      M.soloSet('pop', { at: Date.now(), state: {
        colors: colorGrid(), lvl: lvl, lvlScore: lvlScore, score: score, diff: diff, rand: rnd.rand
      } });
    }
    function tryRestoreSolo() {
      const saved = M.soloLoad('pop');
      if (!saved) return false;
      const st = saved.state || {};
      if (!Array.isArray(st.colors) || st.colors.length !== N * N) { M.soloSet('pop', null); return false; }
      const l = Math.min(99, Math.max(1, Math.floor(Number(st.lvl) || 1)));
      const cn = levelColors(l);
      const colors = st.colors.map(function (v) { return Math.floor(Number(v)); });
      const restored = colors.map(function (c) {
        if (!(c >= 0 && c < COLORS.length)) return null;
        return { id: nextId++, color: c };
      });
      if (!restored.some(function (c) { return !!c; })) { M.soloSet('pop', null); return false; }
      cells = restored;
      lvl = l;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      target = targetFor(lvl);
      colorN = cn;
      lvlScore = Math.max(0, Math.floor(Number(st.lvlScore) || 0));
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      contrib = { me: 0, ta: 0 };
      lastBy = 'me';
      over = false; busy = false;
      tileEls.forEach(function (el) { el.remove(); });
      tileEls.clear();
      overEl.hidden = true;
      overEl.innerHTML = '';
      updateHud();
      render();
      try { if (H.toast) H.toast('已恢复上次的消灭星星进度'); } catch (e) {}
      return true;
    }
    function tryRestore() {
      const saved = M.duoLoad('pop');
      if (!saved) return false;
      const st = saved.state;
      if (!st || !Array.isArray(st.colors) || st.colors.length !== N * N) { M.duoSet('pop', null); return false; }
      const l = Math.min(99, Math.max(1, Math.floor(Number(st.lvl) || 1)));
      const cn = levelColors(l);
      const colors = st.colors.map(function (v) { return Math.floor(Number(v)); });
      const restored = colors.map(function (c) {
        if (!(c >= 0 && c < COLORS.length)) return null;
        return { id: nextId++, color: c };
      });
      if (!restored.some(function (c) { return !!c; })) { M.duoSet('pop', null); return false; }
      cells = restored;
      lvl = l;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      target = targetFor(lvl);
      colorN = cn;
      lvlScore = Math.max(0, Math.floor(Number(st.lvlScore) || 0));
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      contrib = {
        me: Math.max(0, Math.floor(Number(st.contrib && st.contrib.me) || 0)),
        ta: Math.max(0, Math.floor(Number(st.contrib && st.contrib.ta) || 0))
      };
      lastBy = st.lastBy === 'ta' ? 'ta' : 'me';
      over = false; busy = false;
      tileEls.forEach(function (el) { el.remove(); });
      tileEls.clear();
      overEl.hidden = true;
      overEl.innerHTML = '';
      updateHud();
      render();
      if (!duo.restore(saved.cid, saved.turn)) {
        M.duoSet('pop', null);
        cells = [];
        return false;
      }
      return true;
    }

    const GLYPHS = COLORS.map(function (c) { return c.glyph; });

    function colorSkinSrc(color) {
      const ref = M.skinRef('pop', color % COLORS.length);
      return ref ? M.skinSrc(ref) : '';
    }
    function paintTile(el, color) {
      const c = color % COLORS.length;
      const col = COLORS[c];
      const src = colorSkinSrc(c);
      el.dataset.color = String(c);
      if (src) {
        el.classList.add('has-skin');
        el.style.background = 'center/cover no-repeat';
        el.style.backgroundImage = 'url("' + src.replace(/"/g, '\\"') + '")';
        el.innerHTML = '';
      } else {
        el.classList.remove('has-skin');
        el.style.backgroundImage = '';
        el.style.background = 'radial-gradient(circle at 34% 28%,' + col.a + ',' + col.b + ')';
        el.innerHTML = '<i>' + GLYPHS[c] + '</i>';
      }
    }
    function repaintTiles() {
      tileEls.forEach(function (el) {
        const c = Number(el.dataset.color);
        if (isFinite(c)) paintTile(el, c);
      });
    }

    function colorGrid() {
      return cells.map(function (c) { return c ? c.color : -1; });
    }
    function measure() {
      const W = gridEl.clientWidth || 0;
      if (!W) return;
      cellSize = Math.max(12, (W - GAP * (N - 1)) / N);
      tileEls.forEach(function (el) {
        el.style.width = cellSize + 'px';
        el.style.height = cellSize + 'px';
        el.style.fontSize = Math.max(8, Math.round(cellSize * 0.42)) + 'px';
      });
    }
    function place(el, idx) {
      const r = Math.floor(idx / N), c = idx % N;
      el.style.transform = 'translate(' + (c * (cellSize + GAP)).toFixed(2) + 'px,' + (r * (cellSize + GAP)).toFixed(2) + 'px)';
    }
    function settleCells() {
      const cols = [];
      for (let c = 0; c < N; c++) {
        const col = [];
        for (let r = N - 1; r >= 0; r--) {
          const b = cells[r * N + c];
          if (b) col.push(b);
        }
        cols.push(col);
      }
      const live = cols.filter(function (a) { return a.length; });
      const next = new Array(N * N).fill(null);
      live.forEach(function (col, nc) {
        col.forEach(function (b, i) { next[(N - 1 - i) * N + nc] = b; });
      });
      cells = next;
    }
    function render() {
      measure();
      const alive = new Set();
      for (let i = 0; i < N * N; i++) {
        const cell = cells[i];
        if (!cell) continue;
        alive.add(cell.id);
        let el = tileEls.get(cell.id);
        if (!el) {
          el = document.createElement('button');
          el.type = 'button';
          el.className = 'mg-pop-tile';
          paintTile(el, cell.color);
          el.dataset.cid = String(cell.id);
          el.style.width = cellSize + 'px';
          el.style.height = cellSize + 'px';
          el.style.fontSize = Math.max(8, Math.round(cellSize * 0.42)) + 'px';
          gridEl.appendChild(el);
          tileEls.set(cell.id, el);
        }
        el.dataset.pos = String(i);
        const rr = Math.floor(i / N) + 1, cc = i % N + 1;
        el.setAttribute('aria-label', '第 ' + rr + ' 行第 ' + cc + ' 列，' + COLORS[cell.color % COLORS.length].name + '星星');
        place(el, i);
      }
      tileEls.forEach(function (el, id) {
        if (!alive.has(id)) {
          el.remove();
          tileEls.delete(id);
        }
      });
    }
    function updateHud() {
      lvlEl.textContent = String(lvl);
      lvlScoreEl.textContent = M.fmtScore(lvlScore);
      targetEl.textContent = M.fmtScore(target);
      totalEl.textContent = M.fmtScore(score);
      barEl.style.width = Math.max(0, Math.min(100, lvlScore / target * 100)).toFixed(1) + '%';
    }
    function floatText(txt, cx, cy) {
      const f = document.createElement('span');
      f.className = 'mg-float';
      f.textContent = txt;
      f.style.left = cx.toFixed(1) + 'px';
      f.style.top = cy.toFixed(1) + 'px';
      gridEl.appendChild(f);
      later(820, function () { f.remove(); });
    }
    function buildBoard() {
      cells = [];
      for (let i = 0; i < N * N; i++) {
        cells.push({ id: nextId++, color: Math.floor(Math.random() * colorN) % colorN });
      }
      tileEls.forEach(function (el) { el.remove(); });
      tileEls.clear();
      gridEl.querySelectorAll('.mg-float').forEach(function (el) { el.remove(); });
      render();
    }
    function finish() {
      if (over) return;
      over = true;
      busy = false;
      duo.halt();
      M.duoSet('pop', null);
      M.soloSet('pop', null);
      M.sfx('over');
      const rec = M.record('pop', score, lvl, { diff: diff });
      bestEl.textContent = M.fmtScore(rec.best);
      bestLvlEl.textContent = String(rec.lvl || lvl);
      overEl.innerHTML =
        '<b>倒在第 ' + lvl + ' 关</b>' +
        duo.noteHtml() +
        M.contribHtml(duo, contrib) +
        '<span>本关 ' + M.fmtScore(lvlScore) + ' / ' + M.fmtScore(target) + ' · 总分 ' + M.fmtScore(score) + ' · 本难度最高 ' + M.fmtScore(rec.diffBest) + ' 分' + M.achText(rec.unlocked) + '</span>' +
        '<div class="mg-over-btns">' +
          '<button type="button" class="mg-btn primary" id="mg-pop-again">再来一局</button>' +
          M.sendBtnHtml('mg-pop-send', duo) +
        '</div>';
      overEl.hidden = false;
      const again = overEl.querySelector('#mg-pop-again');
      if (again) again.addEventListener('click', function () { M.sfx('click'); restart(); });
      const send = overEl.querySelector('#mg-pop-send');
      if (send) send.addEventListener('click', function () {
        const c = duo.contact();
        const ok = !!(c && M.sendChatLine(c.id,
          '刚才一起玩消灭星星，倒在第 ' + lvl + ' 关，一共拿了 ' + M.fmtScore(score) + ' 分（你 ' +
          M.fmtScore(contrib.me) + ' · 我 ' + M.fmtScore(contrib.ta) + '）～'));
        send.disabled = true;
        send.textContent = ok ? '已发到聊天' : '发送失败';
        try { if (H.toast) H.toast(ok ? '战绩已发到聊天' : '发送失败，稍后再试'); } catch (e) {}
      });
    }
    function nextLevel(doneLvl) {
      if (rnd.rand.eventId === 'levelBonus') { score += 100; contrib[lastBy === 'ta' ? 'ta' : 'me'] += 100; }
      M.record('pop', score, doneLvl, { noPlay: true, diff: diff });
      lvl++;
      target = targetFor(lvl);
      colorN = levelColors(lvl);
      lvlScore = 0;
      over = false;
      busy = false;
      buildBoard();
      updateHud();
      if (duo.active()) {
        duo.setTurn('me', { sound: false });
        saveDuo();
      } else {
        saveSolo(true);
      }
      M.sfx('level');
      bestEl.textContent = M.fmtScore(Math.max(M.stat('pop').best, score));
      bestLvlEl.textContent = String(Math.max(M.stat('pop').lvl || 0, lvl));
      try { if (H.toast) H.toast('第 ' + doneLvl + ' 关通过 · 进入第 ' + lvl + ' 关'); } catch (e) {}
    }
    function resolveLevel() {
      if (over) return;
      duo.halt();
      const cleared = cells.every(function (c) { return !c; });
      if (cleared) {
        const clearGain = rnd.rand.eventId === 'clearPlus' ? 3000 : M.POP_CLEAR_BONUS;
        score += clearGain;
        lvlScore += clearGain;
        contrib[lastBy === 'ta' ? 'ta' : 'me'] += clearGain;
        M.sfx('clear');
        const W = gridEl.clientWidth || 280;
        floatText('全清 +' + clearGain, W / 2, W / 2);
      }
      if (lvlScore >= target) {
        busy = true;
        updateHud();
        later(320, function () {
          if (!alive() || over) return;
          nextLevel(lvl);
        });
      } else {
        updateHud();
        finish();
      }
    }
    function tapCell(idx, by) {
      if (M.gameLocked() || over || busy || !cells[idx]) return;
      const isTa = by === 'ta';
      if (isTa) {
        if (!duo.active() || duo.who() !== 'ta') return;
      } else if (!duo.canPlay()) return;
      const groups = M.popGroups(colorGrid(), N);
      const grp = groups.find(function (g) { return g.indexOf(idx) >= 0; });
      if (!grp) {
        if (isTa) return;
        M.sfx('invalid');
        const cell = cells[idx];
        const el = cell && tileEls.get(cell.id);
        if (el) {
          el.classList.remove('no');
          void el.offsetWidth;
          el.classList.add('no');
          later(320, function () { if (el.isConnected) el.classList.remove('no'); });
        }
        return;
      }
      busy = true;
      const n = grp.length;
      let cx = 0, cy = 0;
      grp.forEach(function (i) {
        cx += (i % N);
        cy += Math.floor(i / N);
      });
      cx = (cx / n) * (cellSize + GAP) + cellSize / 2;
      cy = (cy / n) * (cellSize + GAP) + cellSize / 2;
      let gain = M.popScore(n);
      if (rnd.rand.modeId === 'double') gain *= 2;
      if (rnd.rand.modeId === 'groupBonus' && n >= 5) gain += 25;
      score += gain;
      lvlScore += gain;
      const who = isTa ? 'ta' : 'me';
      contrib[who] += gain;
      lastBy = who;
      M.sfx('pop', { n: n });
      grp.forEach(function (i) {
        const cell = cells[i];
        if (!cell) return;
        const el = tileEls.get(cell.id);
        if (el) {
          tileEls.delete(cell.id);
          el.classList.add('bye');
          el.style.transform += ' scale(.25)';
          later(190, function () { el.remove(); });
        }
        cells[i] = null;
      });
      settleCells();
      render();
      updateHud();
      if (!duo.active()) saveSolo(true);
      floatText('+' + gain, cx, cy);
      later(170, function () {
        busy = false;
        if (!alive() || over) return;
        if (!M.popGroups(colorGrid(), N).length) { resolveLevel(); return; }
        if (duo.active()) {
          duo.setTurn(isTa ? 'me' : 'ta');
          saveDuo();
        }
      });
    }
    function taMove() {
      if (over || busy || !duo.active() || duo.who() !== 'ta') return;
      const grp = M.popBestGroup(colorGrid(), N);
      if (!grp) { resolveLevel(); return; }
      tapCell(grp[0], 'ta');
      if (!over) maybeRandSwap();
    }

    gridEl.addEventListener('click', function (e) {
      if (M.gameLocked() || over || busy) return;
      if (!duo.canPlay()) return;
      const el = e.target && e.target.closest ? e.target.closest('.mg-pop-tile') : null;
      if (!el) return;
      const idx = Number(el.dataset.pos);
      if (isFinite(idx)) tapCell(idx);
    });
    /* 拖动的落点容错：点在格缝附近时按几何找格子 */
    gridEl.addEventListener('pointerup', function (e) {
      if (M.gameLocked() || over || busy) return;
      if (!duo.canPlay()) return;
      if (e.target && e.target.closest && e.target.closest('.mg-pop-tile')) return;
      const r = gridEl.getBoundingClientRect();
      const col = Math.floor((e.clientX - r.left + GAP / 2) / (cellSize + GAP));
      const row = Math.floor((e.clientY - r.top + GAP / 2) / (cellSize + GAP));
      if (col < 0 || col >= N || row < 0 || row >= N) return;
      tapCell(row * N + col);
    });

    function restart() {
      rnd.rand = M.randomRoll('pop', null);
      syncRand();
      lvl = 1;
      target = targetFor(1);
      colorN = levelColors(1);
      lvlScore = 0;
      score = rnd.rand.eventId === 'bonus' ? 150 : 0;
      contrib = { me: 0, ta: 0 };
      lastBy = 'me';
      over = false;
      busy = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      buildBoard();
      updateHud();
      if (duo.active()) {
        duo.setTurn('me', { sound: false });
        saveDuo();
      } else {
        saveSolo(true);
      }
      const st = M.stat('pop');
      bestEl.textContent = M.fmtScore(st.best);
      bestLvlEl.textContent = String(st.lvl || 0);
    }
    restartBtn.addEventListener('click', function () { if (M.gameLocked()) return; M.sfx('click'); restart(); });
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-pop-again')) return;
    });
    function onResize() { if (root.isConnected && cells.length) render(); }
    window.addEventListener('resize', onResize);
    function flushSave() { saveDuo(true); saveSolo(true); }
    function onVisibility() { if (document.hidden) flushSave(); }
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    M.onClose(root, function () {
      closed = true;
      clearLater();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
      saveDuo(true);
      saveSolo(true);
      duo.destroy();
    });

    if (!tryRestore() && !tryRestoreSolo()) restart(); else syncRand();
  }

  H.register('pop', { title: '消灭星星', build: build });
})();
