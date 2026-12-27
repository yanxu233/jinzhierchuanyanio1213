/* yanio · 小游戏：合成大西瓜
   拖动瞄准松手落果，相同等级的水果碰到一起合成更大一级；
   达到警戒线且停留过久则本局结束。纯 canvas 物理，无外部素材。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const W = 340, HGT = 420;
  const LINE_Y = 64;
  const FRUITS = M.FRUITS;

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function easeBack(k) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  }

  function build(root) {
    const st0 = M.stat('merge');
    root.innerHTML =
      '<div class="mg-app mg-merge-app">' +
        M.headHtml({
          kicker: 'MERGE & DROP',
          title: '合成大西瓜',
          sub: '拖动瞄准，松手落果；相同的水果碰到一起会合成更大的。',
          stats: [
            { id: 'mg-merge-best', val: M.fmtScore(st0.best), label: '最高分' },
            { id: 'mg-merge-plays', val: String(st0.plays), label: '局数' }
          ]
        }) +
        '<div class="mg-stage mg-merge-stage">' +
          '<div class="mg-merge-wrap"><canvas class="mg-merge-cv" id="mg-merge-cv" aria-label="合成大西瓜画布"></canvas></div>' +
          '<div class="mg-overlay" id="mg-merge-over" hidden></div>' +
        '</div>' +
        '<div class="mg-hud">' +
          '<span class="mg-score-wrap">本局 <b id="mg-merge-score">0</b> 分</span>' +
          '<span class="mg-merge-next" id="mg-merge-next"><i id="mg-merge-next-dot"></i><span>下一颗 · <b id="mg-merge-next-name">草莓</b></span></span>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn primary" id="mg-merge-restart">重新开始</button>' +
        '</div>' +
      '</div>';

    const cv = root.querySelector('#mg-merge-cv');
    const ctx = cv.getContext('2d');
    const overEl = root.querySelector('#mg-merge-over');
    const scoreEl = root.querySelector('#mg-merge-score');
    const bestEl = root.querySelector('#mg-merge-best');
    const playsEl = root.querySelector('#mg-merge-plays');
    const nextDot = root.querySelector('#mg-merge-next-dot');
    const nextName = root.querySelector('#mg-merge-next-name');
    const restartBtn = root.querySelector('#mg-merge-restart');

    let balls = [], fx = [];
    let cur = 0, next = 1, score = 0, over = false, dangerT = 0;
    let dropX = W / 2, aim = false, cool = 0;
    let raf = 0, lastTs = 0, acc = 0;
    let forcedEnd = false;
    let savedBest = st0.best;

    function fit() {
      const cssW = Math.max(180, cv.clientWidth || 300);
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const cssH = cssW * HGT / W;
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
      ctx.setTransform(cv.width / W, 0, 0, cv.height / HGT, 0, 0);
    }
    function updateScore() {
      scoreEl.textContent = M.fmtScore(score);
      bestEl.textContent = M.fmtScore(Math.max(savedBest, score));
    }
    function updateNext() {
      const f = FRUITS[cur % FRUITS.length];
      nextDot.style.background = 'radial-gradient(circle at 34% 30%,' + f.c[0] + ',' + f.c[1] + ')';
      nextName.textContent = FRUITS[next % FRUITS.length].n;
    }
    function radiusOf(tier) { return FRUITS[tier].r * (W / 340); }

    function spawnBall(x, tier) {
      const r = radiusOf(tier);
      balls.push({
        x: clamp(x, r + 1, W - r - 1), y: 30 + r,
        vx: 0, vy: 0.5, tier: tier, born: Date.now(),
        sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0
      });
    }
    function addFxRing(tier, x, y, r) {
      const big = tier === 10;
      fx.push({ type: 'ring', x: x, y: y, r: r, life: big ? 480 : 360, t: 0, c: FRUITS[tier].c[1] });
      const n = big ? 24 : 9;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (big ? 2.1 : 1.3) + Math.random() * (big ? 3 : 1.9);
        fx.push({
          type: 'drop', x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
          r: 1.4 + Math.random() * 2, life: 420 + Math.random() * 260, t: 0,
          c: [FRUITS[tier].c[0], FRUITS[tier].c[1], '#fff8ee'][i % 3]
        });
      }
      fx.push({ type: 'txt', x: x, y: y - r - 10, val: FRUITS[tier].n + '！', life: 900, t: 0, c: '#4b3a28', big: big });
    }
    function hitSquash(b, axis, power) {
      if (power < 1.4) return;
      const amt = Math.min(0.32, power * 0.05);
      if (amt > Math.abs(b.sq || 0)) { b.sq = amt; b.sqv = 0; b.sqA = axis; }
    }
    function supported(b) {
      const rb = radiusOf(b.tier);
      if (b.y > HGT - rb - 0.8) return true;
      for (let i = 0; i < balls.length; i++) {
        const o = balls[i];
        if (o === b || o.y <= b.y + 0.01) continue;
        if (Math.hypot(o.x - b.x, o.y - b.y) < rb + radiusOf(o.tier) + 1.2) return true;
      }
      return false;
    }
    function physicsStep() {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        b.gnd = supported(b);
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.sq === undefined) { b.sq = 0; b.sqv = 0; b.sqA = 0; b.rot = 0; b.va = 0; }
        const r = radiusOf(b.tier);
        b.px = b.x;
        b.vy += 0.34;
        b.x += b.vx; b.y += b.vy;
        if (!b.gnd) {
          b.rot += b.va;
          b.va *= 0.985;
          if (Math.abs(b.va) < 0.002) b.va = 0;
        }
        if (b.x < r) {
          b.x = r;
          if (b.vx < 0) {
            const v = -b.vx;
            hitSquash(b, 0, v);
            b.vx = v * 0.45;
            if (v > 1.4) b.va += Math.min(0.06, v * 0.02);
          }
        }
        if (b.x > W - r) {
          b.x = W - r;
          if (b.vx > 0) {
            const v = b.vx;
            hitSquash(b, 0, v);
            b.vx = -v * 0.45;
            if (v > 1.4) b.va -= Math.min(0.06, v * 0.02);
          }
        }
        if (b.y > HGT - r) {
          b.y = HGT - r;
          if (b.vy > 0) { hitSquash(b, Math.PI / 2, Math.abs(b.vy)); b.vy = -Math.abs(b.vy) * 0.24; }
          b.vx *= 0.86;
          b.gnd = true;
        }
        if (b.y < r + 2) { b.y = r + 2; if (b.vy < 0) b.vy = 0; }
        b.sqv += -0.22 * b.sq;
        b.sqv *= 0.8;
        b.sq += b.sqv;
        if (Math.abs(b.sq) < 0.003 && Math.abs(b.sqv) < 0.003) { b.sq = 0; b.sqv = 0; }
      }
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < balls.length; i++) {
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i], b = balls[j];
            if (a.dead || b.dead) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const rr = radiusOf(a.tier) + radiusOf(b.tier);
            const dist = Math.hypot(dx, dy) || 0.01;
            if (dist >= rr) continue;
            if (a.tier === b.tier && a.tier < FRUITS.length - 1 && dist < rr - 1) {
              a.dead = true; b.dead = true;
              const nt = a.tier + 1;
              const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
              balls.push({ x: mx, y: my, vx: (Math.random() - 0.5) * 1.2, vy: -1, tier: nt, born: Date.now(), sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0 });
              addFxRing(nt, mx, my, radiusOf(nt));
              score += M.MERGE_SCORE[nt] || 0;
              updateScore();
              continue;
            }
            const push = (rr - dist) / 2;
            const nx = dx / dist, ny = dy / dist;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
            const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = vn * 0.38;
              a.vx += nx * imp; a.vy += ny * imp;
              b.vx -= nx * imp; b.vy -= ny * imp;
              const axis = Math.atan2(ny, nx);
              hitSquash(a, axis, Math.abs(vn) * 0.6);
              hitSquash(b, axis, Math.abs(vn) * 0.6);
              const spin = Math.abs(vn) > 1.4 ? (rvx * ny - rvy * nx) * 0.004 : 0;
              a.va -= spin; b.va += spin;
            }
          }
        }
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b.gnd) continue;
        const roll = (b.x - b.px) / radiusOf(b.tier);
        if (Math.abs(roll) < 0.0008) { b.va = 0; continue; }
        b.rot += roll; b.va = roll;
      }
      for (let i = 0; i < fx.length; i++) {
        const p = fx[i];
        p.t += 16.67;
        if (p.type === 'drop') { p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; }
        else if (p.type === 'txt') p.y -= 0.7;
      }
      fx = fx.filter(function (p) { return p.t < p.life; });
      balls = balls.filter(function (b) { return !b.dead; });
      let danger = false;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (Date.now() - (b.born || 0) > 1200 && b.y - radiusOf(b.tier) < LINE_Y) danger = true;
      }
      if (danger) {
        dangerT += 16.67;
        if (dangerT > 2000 && !over) finish();
      } else dangerT = 0;
    }

    function drawFruit(tier, x, y, r, rot, sq, sqA, born) {
      const f = FRUITS[tier] || FRUITS[0];
      let s = 1;
      if (born) {
        const age = (Date.now() - born) / 280;
        if (age < 1) s = Math.max(0.05, easeBack(clamp(age, 0, 1)));
      }
      ctx.save();
      ctx.translate(x, y);
      if (sq) {
        ctx.rotate(sqA);
        ctx.scale(1 - sq, 1 + sq * 0.8);
        ctx.rotate(-sqA);
      }
      ctx.rotate(rot || 0);
      ctx.scale(s, s);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.12, 0, 0, r);
      g.addColorStop(0, f.c[0]);
      g.addColorStop(1, f.c[1]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.38)';
      ctx.lineWidth = Math.max(0.8, r * 0.04);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.26, r * 0.15, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.34)';
      ctx.fill();
      if (r >= 15) {
        ctx.rotate(-(rot || 0));
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.font = '600 ' + Math.max(9, Math.min(15, r * 0.28)) + 'px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.n, 0, r * 0.04);
      }
      ctx.restore();
    }
    function draw() {
      const now = Date.now();
      ctx.clearRect(0, 0, W, HGT);
      const danger = dangerT > 0;
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = danger ? 'rgba(190,84,72,.72)' : 'rgba(38,36,31,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(8, LINE_Y);
      ctx.lineTo(W - 8, LINE_Y);
      ctx.stroke();
      ctx.restore();
      ctx.font = '9px sans-serif';
      ctx.fillStyle = danger ? 'rgba(178,72,62,.9)' : 'rgba(38,36,31,.38)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(danger ? '警戒线 · 快满了' : '警戒线', W - 10, LINE_Y - 5);
      if (!over && now >= cool) {
        const r = radiusOf(cur);
        const x = clamp(dropX, r, W - r);
        const y = 30 + r;
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(38,36,31,.35)';
        ctx.beginPath();
        ctx.moveTo(x, y + r + 4);
        ctx.lineTo(x, HGT - 8);
        ctx.stroke();
        ctx.restore();
        drawFruit(cur, x, y, r, 0, 0, 0);
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        drawFruit(b.tier, b.x, b.y, radiusOf(b.tier), b.rot, b.sq, b.sqA, b.born);
      }
      for (let i = 0; i < fx.length; i++) {
        const p = fx[i];
        const k = p.t / p.life;
        ctx.save();
        if (p.type === 'drop') {
          ctx.globalAlpha = Math.max(0, 1 - k);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.3, p.r * (1 - k * 0.5)), 0, Math.PI * 2);
          ctx.fillStyle = p.c;
          ctx.fill();
        } else if (p.type === 'ring') {
          ctx.globalAlpha = Math.max(0, (1 - k) * 0.7);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.6 + k * 1.1), 0, Math.PI * 2);
          ctx.strokeStyle = p.c;
          ctx.lineWidth = 2.5 * (1 - k) + 0.5;
          ctx.stroke();
        } else if (p.type === 'txt') {
          ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, (1 - k) / 0.3);
          ctx.fillStyle = p.c;
          ctx.font = (p.big ? '600 17px ' : '600 13px ') + 'Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText(p.val, p.x, p.y);
        }
        ctx.restore();
      }
    }
    function finish() {
      if (over) return;
      over = true;
      const rec = M.record('merge', score);
      savedBest = rec.best;
      playsEl.textContent = String(rec.plays);
      bestEl.textContent = M.fmtScore(rec.best);
      overEl.innerHTML =
        '<b>罐子满了</b>' +
        '<span>本局 ' + M.fmtScore(score) + ' 分 · 最高 ' + M.fmtScore(rec.best) + ' 分' +
        (rec.newBest ? ' · 新纪录' : '') + '</span>' +
        '<button type="button" class="mg-btn primary" id="mg-merge-again">再来一罐</button>';
      overEl.hidden = false;
      const again = overEl.querySelector('#mg-merge-again');
      if (again) again.addEventListener('click', restart);
      draw();
    }
    function restart() {
      balls = []; fx = [];
      cur = Math.floor(Math.random() * 5);
      next = Math.floor(Math.random() * 5);
      score = 0; over = false; dangerT = 0; cool = 0; aim = false; dropX = W / 2;
      forcedEnd = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      updateScore();
      updateNext();
      fit();
      draw();
      startLoop();
    }
    function startLoop() {
      if (raf) return;
      lastTs = 0; acc = 0;
      const loop = function (ts) {
        raf = 0;
        if (!root.isConnected || H.current !== 'merge') { stopLoop(); return; }
        if (!lastTs) lastTs = ts;
        const dt = Math.min(52, Math.max(0, ts - lastTs));
        lastTs = ts;
        if (!over) {
          acc += dt;
          let steps = 0;
          while (acc >= 16.67 && steps < 3) {
            physicsStep();
            acc -= 16.67;
            steps++;
            if (over) break;
          }
        }
        draw();
        if (over) { raf = 0; return; }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    function stopLoop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function setDropX(e) {
      const rect = cv.getBoundingClientRect();
      if (!rect.width) return;
      const r = radiusOf(cur);
      dropX = clamp((e.clientX - rect.left) / rect.width * W, r + 1, W - r - 1);
    }
    cv.addEventListener('pointerdown', function (e) {
      if (over || e.isPrimary === false) return;
      aim = true;
      setDropX(e);
      try { if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    cv.addEventListener('pointermove', function (e) {
      if (over) return;
      if (aim || e.pointerType === 'mouse') setDropX(e);
    });
    cv.addEventListener('pointercancel', function () { aim = false; });
    cv.addEventListener('lostpointercapture', function () { aim = false; });
    cv.addEventListener('pointerup', function (e) {
      if (!aim) return;
      aim = false;
      if (over || Date.now() < cool) return;
      setDropX(e);
      spawnBall(dropX, cur);
      cur = next;
      next = Math.floor(Math.random() * 5);
      cool = Date.now() + 420;
      updateNext();
    });
    restartBtn.addEventListener('click', restart);
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-merge-again')) return;
    });
    function onResize() { if (root.isConnected) { fit(); draw(); } }
    window.addEventListener('resize', onResize);
    M.onClose(root, function () {
      window.removeEventListener('resize', onResize);
      stopLoop();
    });

    restart();
  }

  H.register('merge', { title: '合成大西瓜', build: build });
})();
