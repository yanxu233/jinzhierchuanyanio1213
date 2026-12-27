/* yanio · 小游戏：2048
   滑动合并相同数字，合出 2048；纸白方格 + 暖色数字块，支持滑动 / 方向键 / 屏幕方向键与一步撤销。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const esc = M.esc;

  function build(root) {
    const st0 = M.stat('g2048');
    root.innerHTML =
      '<div class="mg-app mg-2048-app">' +
        M.headHtml({
          kicker: 'NUMBER PUZZLE',
          title: '2048',
          sub: '滑动棋盘或按方向键，把相同数字合成更大的数字。',
          stats: [
            { id: 'mg-2048-best', val: M.fmtScore(st0.best), label: '最高分' },
            { id: 'mg-2048-plays', val: String(st0.plays), label: '局数' }
          ]
        }) +
        '<div class="mg-stage mg-2048-stage">' +
          '<div class="mg-2048-grid" id="mg-2048-grid" aria-label="2048 棋盘"></div>' +
          '<div class="mg-overlay" id="mg-2048-over" hidden></div>' +
        '</div>' +
        '<div class="mg-hud">' +
          '<span class="mg-score-wrap">本局 <b id="mg-2048-score">0</b> 分</span>' +
          '<span class="mg-pill" id="mg-2048-hint">滑动 / 方向键</span>' +
        '</div>' +
        '<div class="mg-dpad" aria-label="方向键">' +
          '<button type="button" data-dir="up" aria-label="向上"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>' +
          '<button type="button" data-dir="left" aria-label="向左"><svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button>' +
          '<button type="button" data-dir="down" aria-label="向下"><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>' +
          '<button type="button" data-dir="right" aria-label="向右"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn" id="mg-2048-undo" disabled>撤销一步</button>' +
          '<button type="button" class="mg-btn primary" id="mg-2048-restart">重新开始</button>' +
        '</div>' +
      '</div>';

    const gridEl = root.querySelector('#mg-2048-grid');
    const overEl = root.querySelector('#mg-2048-over');
    const scoreEl = root.querySelector('#mg-2048-score');
    const bestEl = root.querySelector('#mg-2048-best');
    const playsEl = root.querySelector('#mg-2048-plays');
    const undoBtn = root.querySelector('#mg-2048-undo');
    const restartBtn = root.querySelector('#mg-2048-restart');

    let grid = null, score = 0, over = false, prev = null, seen2048 = false;
    let savedBest = st0.best;

    function render(newIdx, mergedAt) {
      const merged = Array.isArray(mergedAt) ? mergedAt : [];
      let html = '';
      for (let i = 0; i < 16; i++) {
        const v = grid[i] || 0;
        html += '<div class="mg-2048-cell">';
        if (v) {
          let cls = 'mg-2048-tile';
          if (i === newIdx) cls += ' is-new';
          else if (merged.indexOf(i) >= 0) cls += ' is-merge';
          html += '<span class="' + cls + '" data-v="' + v + '">' + v + '</span>';
        }
        html += '</div>';
      }
      gridEl.innerHTML = html;
      scoreEl.textContent = M.fmtScore(score);
      const shownBest = Math.max(savedBest, score);
      bestEl.textContent = M.fmtScore(shownBest);
      undoBtn.disabled = !prev;
    }
    function updatePlays() {
      playsEl.textContent = String(M.stat('g2048').plays);
    }
    function showOver() {
      const maxTile = Math.max.apply(null, grid);
      const rec = M.record('g2048', score);
      savedBest = rec.best;
      updatePlays();
      bestEl.textContent = M.fmtScore(savedBest);
      overEl.innerHTML =
        '<b>' + (maxTile >= 2048 ? '2048 达成！' : '走不动了') + '</b>' +
        '<span>本局 ' + M.fmtScore(score) + ' 分 · 最高 ' + M.fmtScore(rec.best) + ' 分' +
        (rec.newBest ? ' · 新纪录' : '') + '</span>' +
        '<button type="button" class="mg-btn primary" id="mg-2048-again">再来一局</button>';
      overEl.hidden = false;
      const again = overEl.querySelector('#mg-2048-again');
      if (again) again.addEventListener('click', restart);
    }
    function move(dir) {
      if (over || !grid) return;
      const res = M.slide2048(grid, dir);
      if (!res.moved) {
        if (!M.has2048Move(grid)) { over = true; showOver(); }
        return;
      }
      prev = { grid: grid.slice(), score: score };
      grid = res.grid;
      score += res.gain;
      const spawnIdx = M.spawn2048(grid);
      render(spawnIdx, res.mergedAt);
      if (!seen2048 && grid.indexOf(2048) >= 0) {
        seen2048 = true;
        try { if (H.toast) H.toast('合出 2048 了！'); } catch (e) {}
      }
      if (!M.has2048Move(grid)) {
        over = true;
        showOver();
      }
    }
    function restart() {
      grid = M.new2048();
      score = 0;
      over = false;
      prev = null;
      seen2048 = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      render();
    }
    function undo() {
      if (!prev) return;
      grid = prev.grid.slice();
      score = prev.score;
      prev = null;
      over = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      render();
    }

    /* 滑动 */
    let px = 0, py = 0, tracking = false;
    gridEl.addEventListener('pointerdown', function (e) {
      if (e.isPrimary === false) return;
      px = e.clientX; py = e.clientY; tracking = true;
      try { if (gridEl.setPointerCapture) gridEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    gridEl.addEventListener('pointerup', function (e) {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - px, dy = e.clientY - py;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
      else move(dy > 0 ? 'down' : 'up');
    });
    gridEl.addEventListener('pointercancel', function () { tracking = false; });

    gridEl.addEventListener('click', function () {});
    root.querySelectorAll('.mg-dpad [data-dir]').forEach(function (b) {
      b.addEventListener('click', function () { move(b.getAttribute('data-dir')); });
    });
    undoBtn.addEventListener('click', undo);
    restartBtn.addEventListener('click', restart);
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-2048-again')) return;
    });

    function onKey(e) {
      if (!root.isConnected) { cleanup(); return; }
      if (H.current !== 'g2048') return;
      const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
      if (!map[e.key]) return;
      e.preventDefault();
      move(map[e.key]);
    }
    window.addEventListener('keydown', onKey);
    const cleanup = M.onClose(root, function () {
      window.removeEventListener('keydown', onKey);
    });

    restart();
  }

  H.register('g2048', { title: '2048', build: build });
})();
