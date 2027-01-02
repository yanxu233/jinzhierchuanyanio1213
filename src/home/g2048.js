/* yanio · 小游戏：2048
   滑动合并相同数字，合出 2048；纸白方格 + 暖色数字块，支持滑动 / 方向键与一步撤销。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const esc = M.esc;
  const DIFF_CFG = {
    easy: { p4: 0, undo: 5 },
    normal: { p4: 0.1, undo: 1 },
    hard: { p4: 0.3, undo: 0 }
  };
  const DIFF_DESC = {
    easy: '不会出现 4，可连续撤销 5 步',
    normal: '10% 概率出现 4，可撤销 1 步',
    hard: '30% 概率出现 4，不能撤销'
  };
  const SKIN_COLORS = {
    2: ['#fbf8f0', '#49453b'], 4: ['#f5ecd7', '#49453b'], 8: ['#f1d5a7', '#4e3a24'],
    16: ['#edbd81', '#4a2f18'], 32: ['#e6a46b', '#fffaf1'], 64: ['#de8953', '#fffaf1'],
    128: ['#d67250', '#fffaf1'], 256: ['#c95d47', '#fffaf1'], 512: ['#b94b40', '#fffaf1'],
    1024: ['#9e3942', '#fffaf1'], 2048: ['#7e2a3b', '#fffaf1']
  };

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
        M.diffBarHtml('g2048', DIFF_DESC) +
        M.dailyBarHtml('g2048') +
        '<div class="mg-duo" id="mg-2048-duo"></div>' +
        '<div class="yrand-bar" id="mg-2048-rand"></div>' +
        '<div class="mg-stage mg-2048-stage">' +
          '<div class="mg-2048-grid" id="mg-2048-grid" role="grid" tabindex="0" aria-label="2048 棋盘，使用方向键或滑动合并数字"></div>' +
          '<div class="mg-overlay" id="mg-2048-over" hidden></div>' +
        '</div>' +
        '<p class="mg-sr" id="mg-2048-live" aria-live="polite"></p>' +
        '<div class="mg-hud">' +
          '<span class="mg-score-wrap">本局 <b id="mg-2048-score">0</b> 分</span>' +
          '<span class="mg-pill" id="mg-2048-hint">滑动 / 方向键</span>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn" id="mg-2048-undo" disabled>撤销一步</button>' +
          '<button type="button" class="mg-btn primary" id="mg-2048-restart">重新开始</button>' +
        '</div>' +
        '<div class="mg-skin-host" id="mg-2048-skin"></div>' +
      '</div>';

    const gridEl = root.querySelector('#mg-2048-grid');
    const overEl = root.querySelector('#mg-2048-over');
    const scoreEl = root.querySelector('#mg-2048-score');
    const bestEl = root.querySelector('#mg-2048-best');
    const playsEl = root.querySelector('#mg-2048-plays');
    const undoBtn = root.querySelector('#mg-2048-undo');
    const restartBtn = root.querySelector('#mg-2048-restart');
    const hintEl = root.querySelector('#mg-2048-hint');
    const liveEl = root.querySelector('#mg-2048-live');
    function announce(txt) { if (liveEl && !M.gameLocked()) liveEl.textContent = txt; }
    M.bindSound(root, 'g2048');

    let grid = null, score = 0, over = false, undoStack = [], seen2048 = false;
    let savedBest = st0.best;
    let contrib = { me: 0, ta: 0 };
    let rnd = { rand: M.randomRoll('g2048', null) };
    let milestoneAt = 0;
    let diff = M.diffOf('g2048');
    function diffCfg() { return DIFF_CFG[diff] || DIFF_CFG.easy; }
    function skinSrcFor(v) {
      const ref = M.skinRef('g2048', v);
      return ref ? M.skinSrc(ref) : '';
    }
    M.bindDiff(root, 'g2048', DIFF_DESC, function (next) { diff = next; restart(); });
    M.mountSkin(root, 'g2048', {
      hostSel: '#mg-2048-skin',
      label: '图片皮肤 · 合成到几就变成它',
      defaultLabel: '配色字面',
      resetLabel: '这套全部恢复配色字面',
      hint: '给数字传一张图，合成到它就变成它 · 上面整套装成方案随时切；「一次传一套」按顺序从 2 铺到 2048（最多 11 张）',
      slotName: function (slot) { return String(slot); },
      slotHtml: function (slot) {
        const c = SKIN_COLORS[slot] || ['#fbf8f0', '#49453b'];
        return '<i class="mg-skin-num" style="background:' + c[0] + ';color:' + c[1] + '">' + slot + '</i>';
      },
      onChange: function () { if (grid) render(); }
    });

    const duo = M.createDuo({
      root: root,
      el: root.querySelector('#mg-2048-duo'),
      game: 'g2048',
      soloHint: '自己滑动棋盘，或邀请联系人轮流滑动同一盘',
      duoHint: '轮流滑动，共用棋盘和分数',
      sheetSub: '选一位联系人，同意后你们轮流滑动同一块棋盘，分数一起算。',
      delayMs: 640,
      onStart: function () {
        M.soloSet('g2048', null);
        if (over) { restart(); return; }
        undoStack = [];
        duo.setTurn('me', { sound: false });
        render();
        saveDuo();
      },
      onExit: function () {
        M.duoSet('g2048', null);
        const note = overEl.querySelector('.mg-over-duo');
        if (note) note.remove();
        const cb = overEl.querySelector('.mg-over-contrib');
        if (cb) cb.remove();
        const sb = overEl.querySelector('#mg-2048-send');
        if (sb) sb.remove();
        render();
        saveSolo();
      },
      onTaTurn: function () { taMove(); }
    });
    function saveDuo() {
      if (M.gameLocked()) return;
      if (!duo.active() || over) { M.duoSet('g2048', null); return; }
      const c = duo.contact();
      if (!c) { M.duoSet('g2048', null); return; }
      M.duoSet('g2048', {
        cid: c.id,
        turn: duo.who(),
        at: Date.now(),
        state: {
          grid: grid ? grid.slice() : null,
          score: score,
          seen2048: seen2048,
          diff: diff,
          rand: rnd.rand,
          contrib: { me: contrib.me, ta: contrib.ta }
        }
      });
    }
    function saveSolo() {
      if (M.gameLocked()) return;
      if (over) { M.soloSet('g2048', null); return; }
      if (duo.active()) { M.soloSet('g2048', null); return; }
      if (!grid) return;
      M.soloSet('g2048', { at: Date.now(), state: { grid: grid.slice(), score: score, seen2048: seen2048, diff: diff, rand: rnd.rand } });
    }
    function tryRestoreSolo() {
      const saved = M.soloLoad('g2048');
      if (!saved) return false;
      const st = saved.state || {};
      if (!Array.isArray(st.grid) || st.grid.length !== 16) { M.soloSet('g2048', null); return false; }
      const g = st.grid.map(function (v) { return Math.max(0, Math.floor(Number(v) || 0)); });
      if (!g.some(function (v) { return v > 0; }) || !M.has2048Move(g)) { M.soloSet('g2048', null); return false; }
      grid = g;
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      seen2048 = !!st.seen2048 || grid.indexOf(2048) >= 0;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      milestoneAt = Math.floor(score / 500) * 500;
      contrib = { me: 0, ta: 0 };
      over = false; undoStack = [];
      overEl.hidden = true;
      overEl.innerHTML = '';
      render();
      try { if (H.toast) H.toast('已恢复上次的 2048 进度'); } catch (e) {}
      return true;
    }
    function tryRestore() {
      const saved = M.duoLoad('g2048');
      if (!saved) return false;
      const st = saved.state;
      if (!st || !Array.isArray(st.grid) || st.grid.length !== 16) { M.duoSet('g2048', null); return false; }
      const g = st.grid.map(function (v) { return Math.max(0, Math.floor(Number(v) || 0)); });
      if (!M.has2048Move(g)) { M.duoSet('g2048', null); return false; }
      grid = g;
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      seen2048 = !!st.seen2048 || grid.indexOf(2048) >= 0;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      milestoneAt = Math.floor(score / 500) * 500;
      contrib = {
        me: Math.max(0, Math.floor(Number(st.contrib && st.contrib.me) || 0)),
        ta: Math.max(0, Math.floor(Number(st.contrib && st.contrib.ta) || 0))
      };
      over = false; undoStack = [];
      overEl.hidden = true;
      overEl.innerHTML = '';
      if (!duo.restore(saved.cid, saved.turn)) {
        grid = M.new2048();
        score = 0;
        M.duoSet('g2048', null);
        return false;
      }
      render();
      return true;
    }

    function syncRand() {
      const el = root.querySelector('#mg-2048-rand');
      if (el) el.innerHTML = M.randomHtml(rnd);
    }
    function spawnP4() {
      if (rnd.rand.modeId === 'four') return 0.35;
      if (rnd.rand.eventId === 'pure2') return 0;
      return diffCfg().p4;
    }
    function maybeRandSwap() {
      if (over) return false;
      const next = M.randomMaybe('g2048', rnd, { p: 0.32, minGap: 4000 });
      if (!next) return false;
      syncRand();
      const c = duo.contact();
      try { if (H.toast) H.toast((c ? c.name : '联系人') + ' 触发随机更换：' + M.randomSummary(next)); } catch (e) {}
      return true;
    }
    syncRand();
    function render(newIdx, mergedAt) {
      const merged = Array.isArray(mergedAt) ? mergedAt : [];
      let html = '';
      for (let i = 0; i < 16; i++) {
        const v = grid[i] || 0;
        const rr = Math.floor(i / 4) + 1, cc = i % 4 + 1;
        html += '<div class="mg-2048-cell" role="gridcell" aria-label="第 ' + rr + ' 行第 ' + cc + ' 列，' + (v ? v : '空') + '">';
        if (v) {
          let cls = 'mg-2048-tile';
          if (i === newIdx) cls += ' is-new';
          else if (merged.indexOf(i) >= 0) cls += ' is-merge';
          const src = skinSrcFor(v);
          if (src) {
            cls += ' has-img';
            html += '<span class="' + cls + '" data-v="' + v + '"><img src="' + esc(src) + '" alt="" draggable="false"><em class="mg-2048-num">' + v + '</em></span>';
          } else {
            html += '<span class="' + cls + '" data-v="' + v + '">' + v + '</span>';
          }
        }
        html += '</div>';
      }
      gridEl.innerHTML = html;
      scoreEl.textContent = M.fmtScore(score);
      const shownBest = Math.max(savedBest, score);
      bestEl.textContent = M.fmtScore(shownBest);
      undoBtn.disabled = duo.active() || !undoStack.length || over || rnd.rand.modeId === 'noUndo';
      updateHint();
    }
    function updateHint() {
      if (!hintEl) return;
      if (duo.mode() === 'pending') hintEl.textContent = '等 TA 回应…';
      else if (duo.active()) {
        const c = duo.contact();
        hintEl.textContent = duo.who() === 'ta' ? ((c ? c.name : 'TA') + ' 在滑…') : '轮到你滑';
      } else hintEl.textContent = '滑动 / 方向键';
    }
    function updatePlays() {
      playsEl.textContent = String(M.stat('g2048').plays);
    }
    function showOver() {
      const maxTile = Math.max.apply(null, grid);
      undoBtn.disabled = true;
      duo.halt();
      M.duoSet('g2048', null);
      M.soloSet('g2048', null);
      M.sfx('over');
      announce((maxTile >= 2048 ? '2048 达成！' : '走不动了') + '本局 ' + score + ' 分');
      const rec = M.record('g2048', score, 0, { diff: diff });
      savedBest = rec.best;
      updatePlays();
      bestEl.textContent = M.fmtScore(savedBest);
      overEl.innerHTML =
        '<b>' + (maxTile >= 2048 ? '2048 达成！' : '走不动了') + '</b>' +
        duo.noteHtml() +
        M.contribHtml(duo, contrib) +
        '<span>本局 ' + M.fmtScore(score) + ' 分 · 最高 ' + M.fmtScore(rec.best) + ' 分' +
        (rec.newBest ? ' · 新纪录' : '') + ' · 本难度最高 ' + M.fmtScore(rec.diffBest) + ' 分' + M.achText(rec.unlocked) + '</span>' +
        '<div class="mg-over-btns">' +
          '<button type="button" class="mg-btn primary" id="mg-2048-again">再来一局</button>' +
          M.sendBtnHtml('mg-2048-send', duo) +
        '</div>';
      overEl.hidden = false;
      overEl.setAttribute('role', 'dialog');
      overEl.setAttribute('aria-modal', 'true');
      overEl.setAttribute('aria-label', '2048 结算');
      const again = overEl.querySelector('#mg-2048-again');
      if (again) {
        again.addEventListener('click', function () { M.sfx('click'); restart(); });
        try { again.focus(); } catch (e) {}
      }
      const send = overEl.querySelector('#mg-2048-send');
      if (send) send.addEventListener('click', function () {
        const c = duo.contact();
        const ok = !!(c && M.sendChatLine(c.id,
          '刚才一起玩 2048，走不动啦，一共拿了 ' + M.fmtScore(score) + ' 分（你 ' +
          M.fmtScore(contrib.me) + ' · 我 ' + M.fmtScore(contrib.ta) + '）～'));
        send.disabled = true;
        send.textContent = ok ? '已发到聊天' : '发送失败';
        try { if (H.toast) H.toast(ok ? '战绩已发到聊天' : '发送失败，稍后再试'); } catch (e) {}
      });
    }
    function move(dir, by) {
      if (over || !grid || M.gameLocked()) return;
      if (by !== 'ta' && !duo.canPlay()) return;
      const res = M.slide2048(grid, dir);
      if (!res.moved) {
        if (by !== 'ta') M.sfx('invalid');
        if (!M.has2048Move(grid)) { over = true; showOver(); }
        return;
      }
      /* 撤销步数受难度限制：简单 5 步 / 普通 1 步 / 困难不可撤销 */
      if (!duo.active()) {
        const lim = diffCfg().undo;
        if (lim > 0) {
          undoStack.push({ grid: grid.slice(), score: score, seen2048: seen2048, contrib: { me: contrib.me, ta: contrib.ta } });
          while (undoStack.length > lim) undoStack.shift();
        }
      }
      grid = res.grid;
      let gain = res.gain;
      if (rnd.rand.modeId === 'double') gain *= 2;
      const who = by === 'ta' ? 'ta' : 'me';
      score += gain;
      contrib[who] += gain;
      if (rnd.rand.eventId === 'milestone') {
        while (score >= milestoneAt + 500) {
          milestoneAt += 500;
          score += 100;
          contrib[who] += 100;
        }
      }
      const spawnIdx = M.spawn2048(grid, null, spawnP4());
      if (res.gain > 0) {
        let maxMerged = 0;
        res.mergedAt.forEach(function (i) { if (grid[i] > maxMerged) maxMerged = grid[i]; });
        M.sfx('merge', { tier: Math.max(1, Math.round(Math.log(maxMerged || 4) / Math.LN2) - 1) });
      } else M.sfx('slide');
      render(spawnIdx, res.mergedAt);
      announce('当前 ' + score + ' 分，最大数字 ' + Math.max.apply(null, grid));
      if (!seen2048 && grid.indexOf(2048) >= 0) {
        seen2048 = true;
        M.sfx('win');
        announce('合出 2048 了！当前 ' + score + ' 分');
        try {
          if (H.toast) H.toast(by === 'ta' && duo.contact() ? (duo.contact().name + ' 合出 2048 了！') : '合出 2048 了！');
        } catch (e) {}
      }
      if (!M.has2048Move(grid)) {
        over = true;
        showOver();
        return;
      }
      if (duo.active()) {
        duo.setTurn(by === 'ta' ? 'me' : 'ta');
        saveDuo();
        updateHint();
      } else {
        saveSolo();
      }
    }
    function taMove() {
      if (over || !grid || !duo.active() || duo.who() !== 'ta') return;
      const dir = M.ai2048Move(grid);
      if (!dir) { over = true; showOver(); return; }
      move(dir, 'ta');
      if (!over && maybeRandSwap()) {
        undoBtn.disabled = duo.active() || !undoStack.length || over || rnd.rand.modeId === 'noUndo';
        saveDuo();
      }
    }
    function restart() {
      rnd.rand = M.randomRoll('g2048', null);
      syncRand();
      grid = M.new2048(null, spawnP4());
      score = rnd.rand.eventId === 'bonus' ? 150 : 0;
      milestoneAt = 0;
      contrib = { me: 0, ta: 0 };
      over = false;
      undoStack = [];
      seen2048 = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      if (duo.active()) {
        duo.setTurn('me', { sound: false });
        saveDuo();
      }
      render();
      announce('新一局开始，当前 ' + score + ' 分');
      if (!duo.active()) saveSolo();
    }
    function undo() {
      if (M.gameLocked() || !undoStack.length || duo.active() || over || rnd.rand.modeId === 'noUndo') return;
      const p = undoStack.pop();
      grid = p.grid.slice();
      score = p.score;
      seen2048 = !!p.seen2048;
      if (p.contrib) contrib = { me: p.contrib.me || 0, ta: p.contrib.ta || 0 };
      over = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      M.sfx('undo');
      render();
      saveSolo();
    }

    /* 滑动 */
    let px = 0, py = 0, tracking = false;
    gridEl.addEventListener('pointerdown', function (e) {
      if (over || e.isPrimary === false || !duo.canPlay()) return;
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
    undoBtn.addEventListener('click', undo);
    restartBtn.addEventListener('click', function () { M.sfx('click'); restart(); });
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-2048-again')) return;
    });

    function onKey(e) {
      if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
      if (!root.isConnected) { cleanup(); return; }
      if (H.current !== 'g2048' || M.gameLocked()) return;
      if (!overEl.hidden || document.querySelector('.mg-mask')) return;
      const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
      if (!map[e.key]) return;
      e.preventDefault();
      move(map[e.key]);
    }
    window.addEventListener('keydown', onKey);
    function flushSave() {
      if (over) return;
      if (duo.active()) saveDuo(); else saveSolo();
    }
    function onVisibility() { if (document.hidden) flushSave(); }
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    const cleanup = M.onClose(root, function () {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
      saveDuo();
      saveSolo();
      duo.destroy();
    });

    if (!tryRestore() && !tryRestoreSolo()) restart();
  }

  H.register('g2048', { title: '2048', build: build });
})();
