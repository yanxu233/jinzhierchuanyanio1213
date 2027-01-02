/* yanio · 小游戏：合成
   拖动瞄准松手落果，相同等级的水果碰到一起合成更大一级；
   达到警戒线且停留过久则本局结束。纯 canvas 物理，无外部素材。 */
(function () {
  "use strict";
  const H = window.Home;
  const M = window.YanioMini;
  if (!H || !M) return;
  const W = 340, HGT = 420;
  const FRUITS = M.FRUITS;
  const DIFF_CFG = {
    easy: { line: 46, grace: 4200, tiers: 3, gravity: 0.28 },
    normal: { line: 64, grace: 2200, tiers: 5, gravity: 0.34 },
    hard: { line: 82, grace: 1100, tiers: 6, gravity: 0.42 }
  };
  const DIFF_DESC = {
    easy: '下落更慢，警戒线留出更多空间，只掉前 3 种小水果',
    normal: '标准下落速度，掉落前 5 种水果',
    hard: '下落更快，警戒线收紧，掉落前 6 种水果'
  };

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
          title: '合成',
          sub: '拖动瞄准，松手落果；相同的水果碰到一起会合成更大的。',
          stats: [
            { id: 'mg-merge-best', val: M.fmtScore(st0.best), label: '最高分' },
            { id: 'mg-merge-plays', val: String(st0.plays), label: '局数' }
          ]
        }) +
        M.diffBarHtml('merge', DIFF_DESC) +
        M.dailyBarHtml('merge') +
        '<div class="mg-duo" id="mg-merge-duo"></div>' +
        '<div class="yrand-bar" id="mg-merge-rand"></div>' +
        '<div class="mg-stage mg-merge-stage">' +
          '<div class="mg-merge-wrap"><canvas class="mg-merge-cv" id="mg-merge-cv" tabindex="0" role="application" aria-label="合成画布：左右方向键瞄准，空格或回车落果"></canvas></div>' +
          '<div class="mg-overlay" id="mg-merge-over" hidden></div>' +
        '</div>' +
        '<p class="mg-sr" id="mg-merge-live" aria-live="polite"></p>' +
        '<div class="mg-hud">' +
          '<span class="mg-score-wrap">本局 <b id="mg-merge-score">0</b> 分</span>' +
          '<span class="mg-merge-next" id="mg-merge-next"><i id="mg-merge-next-dot"></i><span>下一颗 · <b id="mg-merge-next-name">草莓</b></span></span>' +
        '</div>' +
        '<div class="mg-actions">' +
          '<button type="button" class="mg-btn primary" id="mg-merge-restart">重新开始</button>' +
        '</div>' +
        '<div class="mg-skin-host" id="mg-merge-skin"></div>' +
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
    const liveEl = root.querySelector('#mg-merge-live');
    function announce(txt) { if (liveEl && !M.gameLocked()) liveEl.textContent = txt; }
    M.bindSound(root, 'merge');

    let balls = [], fx = [];
    let cur = 0, next = 1, score = 0, over = false, dangerT = 0;
    let dropX = W / 2, aim = false, cool = 0;
    let raf = 0, lastTs = 0, acc = 0;
    let forcedEnd = false;
    let savedBest = st0.best;
    let dangerWarned = false, lastBounce = 0;
    let contrib = { me: 0, ta: 0 };
    let lastDropBy = 'me';
    let saveTimer = 0;
    let rnd = { rand: M.randomRoll('merge', null) };
    let diff = M.diffOf('merge');
    const skinSprites = {};
    function diffCfg() { return DIFF_CFG[diff] || DIFF_CFG.easy; }
    M.bindDiff(root, 'merge', DIFF_DESC, function (next) { diff = next; restart(); });
    function clearSkinSprites() {
      Object.keys(skinSprites).forEach(function (k) {
        releaseSprite(skinSprites[k]);
        delete skinSprites[k];
      });
    }
    function releaseSprite(rec) {
      if (!rec) return;
      if (rec.frames) {
        rec.frames.forEach(function (b) { try { if (b && b.close) b.close(); } catch (e) {} });
      }
      rec.frames = []; rec.delays = [];
      if (rec.img) { try { rec.img.onload = null; } catch (e) {} }
    }
    function loadSpriteGif(tier, rec) {
      if (rec.gifTried) return;
      rec.gifTried = true;
      if (typeof ImageDecoder !== 'function' || typeof fetch !== 'function') return;
      (async function () {
        try {
          const res = await fetch(rec.src);
          const buf = await res.arrayBuffer();
          const u8 = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4));
          if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'GIF8') return;
          const dec = new ImageDecoder({ data: buf, type: 'image/gif' });
          try { await dec.tracks.ready; } catch (e) {}
          const track = dec.tracks && dec.tracks.selectedTrack;
          if (!track || track.animated === false || !(track.frameCount > 1)) {
            if (dec.close) dec.close();
            return;
          }
          const count = Math.min(Math.max(1, track.frameCount || 1), 150);
          const frames = [], delays = [];
          for (let i = 0; i < count; i++) {
            const out = await dec.decode({ frameIndex: i });
            const vf = out && out.image;
            if (!vf) break;
            const dur = Number(vf.duration);
            const delay = Math.max(20, Math.round((isFinite(dur) && dur > 0 ? dur : 100000) / 1000));
            let bmp = null;
            try { bmp = await createImageBitmap(vf); } catch (e) { bmp = null; }
            if (vf.close) vf.close();
            if (!bmp) break;
            frames.push(bmp);
            delays.push(delay);
          }
          if (dec.close) dec.close();
          if (!frames.length || skinSprites[tier] !== rec) {
            frames.forEach(function (b) { try { b.close(); } catch (e) {} });
            return;
          }
          rec.frames = frames;
          rec.delays = delays;
          rec.total = delays.reduce(function (a, b) { return a + b; }, 0) || 100;
          rec.t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (root.isConnected && H.current === 'merge') draw();
        } catch (e) {}
      })();
    }
    function skinSprite(tier) {
      const ref = M.skinRef('merge', tier);
      if (!ref) return null;
      const src = M.skinSrc(ref);
      if (!src) return null;
      let rec = skinSprites[tier];
      if (!rec || rec.ref !== ref || rec.src !== src) {
        releaseSprite(rec);
        rec = { ref: ref, src: src, img: null, imgReady: false, frames: [], delays: [], total: 0, t0: 0, gifTried: false };
        skinSprites[tier] = rec;
        const im = new Image();
        im.onload = function () {
          rec.imgReady = true;
          if (root.isConnected && H.current === 'merge') { updateNext(); draw(); }
        };
        im.src = src;
        rec.img = im;
        loadSpriteGif(tier, rec);
      }
      if (rec.frames.length) {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        let t = (now - rec.t0) % rec.total;
        let idx = 0;
        while (idx < rec.frames.length - 1 && t >= rec.delays[idx]) { t -= rec.delays[idx]; idx++; }
        return rec.frames[idx];
      }
      return rec.imgReady ? rec.img : null;
    }
    M.mountSkin(root, 'merge', {
      hostSel: '#mg-merge-skin',
      label: '水果皮肤 · 用自己的图',
      defaultLabel: '默认水果',
      resetLabel: '这套全部恢复默认水果',
      hint: '点哪颗换哪颗，当场就玩（图只存在本机）· 上面整套装成方案，玩着随时切；「一次传一套」按顺序从樱桃铺到西瓜（最多 11 张）',
      slotName: function (slot) { return FRUITS[slot] ? FRUITS[slot].n : String(slot); },
      slotHtml: function (slot) {
        const f = FRUITS[slot] || FRUITS[0];
        return '<i class="mg-skin-face mg-skin-round" style="background:radial-gradient(circle at 34% 30%,' + f.c[0] + ',' + f.c[1] + ')"></i>';
      },
      onChange: function () {
        clearSkinSprites();
        updateNext();
        draw();
      }
    });

    const duo = M.createDuo({
      root: root,
      el: root.querySelector('#mg-merge-duo'),
      game: 'merge',
      soloHint: '自己拖动瞄准落果，或邀请联系人轮流落果',
      duoHint: '轮流落果，分数一起算',
      sheetSub: '选一位联系人，同意后你们轮流往同一个罐子里落果，分数一起算。',
      delayMs: 860,
      onStart: function () {
        M.soloSet('merge', null);
        if (over) { restart(); return; }
        aim = false;
        duo.setTurn('me', { sound: false });
        saveDuo();
      },
      onExit: function () {
        aim = false;
        M.duoSet('merge', null);
        const note = overEl.querySelector('.mg-over-duo');
        if (note) note.remove();
        const cb = overEl.querySelector('.mg-over-contrib');
        if (cb) cb.remove();
        const sb = overEl.querySelector('#mg-merge-send');
        if (sb) sb.remove();
        saveSolo();
      },
      onTaTurn: function () { taDrop(); }
    });
    function canPlay() { return !over && !M.gameLocked() && duo.canPlay(); }
    function syncRand() {
      const el = root.querySelector('#mg-merge-rand');
      if (el) el.innerHTML = M.randomHtml(rnd);
    }
    function randomTier() {
      const m = rnd.rand && rnd.rand.modeId;
      if (m === 'tiny') return Math.floor(Math.random() * 3);
      if (m === 'big') return 1 + Math.floor(Math.random() * 4);
      const tiers = Math.max(3, Math.min(FRUITS.length, diffCfg().tiers));
      return Math.floor(Math.random() * tiers);
    }
    function maybeRandSwap() {
      if (over) return false;
      const next = M.randomMaybe('merge', rnd, { p: 0.32, minGap: 4000 });
      if (!next) return false;
      syncRand();
      const c = duo.contact();
      try { if (H.toast) H.toast((c ? c.name : '联系人') + ' 触发随机更换：' + M.randomSummary(next)); } catch (e) {}
      return true;
    }
    syncRand();
    function clearSaveTimer() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; } }
    function saveDuo() {
      if (M.gameLocked()) return;
      clearSaveTimer();
      if (!duo.active() || over) { M.duoSet('merge', null); return; }
      const c = duo.contact();
      if (!c) { M.duoSet('merge', null); return; }
      M.duoSet('merge', {
        cid: c.id,
        turn: duo.who(),
        at: Date.now(),
        state: {
          balls: balls.filter(function (b) { return b && !b.dead; }).map(function (b) {
            return { x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, vx: Math.round((b.vx || 0) * 1000) / 1000, vy: Math.round((b.vy || 0) * 1000) / 1000, tier: b.tier, born: b.born || Date.now() };
          }),
          cur: cur, next: next, score: score,
          diff: diff,
          rand: rnd.rand,
          contrib: { me: contrib.me, ta: contrib.ta },
          lastDropBy: lastDropBy
        }
      });
    }
    function soloBalls() {
      return balls.filter(function (b) { return b && !b.dead; }).map(function (b) {
        return { x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, vx: Math.round((b.vx || 0) * 1000) / 1000, vy: Math.round((b.vy || 0) * 1000) / 1000, tier: b.tier, born: b.born || Date.now() };
      });
    }
    function saveSolo() {
      if (M.gameLocked()) return;
      if (over) { M.soloSet('merge', null); return; }
      if (duo.active()) { M.soloSet('merge', null); return; }
      M.soloSet('merge', { at: Date.now(), state: { balls: soloBalls(), cur: cur, next: next, score: score, diff: diff, rand: rnd.rand } });
    }
    function queueSave() {
      if (saveTimer) return;
      saveTimer = setTimeout(function () {
        saveTimer = 0;
        if (over) return;
        if (duo.active()) saveDuo(); else saveSolo();
      }, 220);
    }
    function tryRestoreSolo() {
      const saved = M.soloLoad('merge');
      if (!saved) return false;
      const st = saved.state || {};
      if (!Array.isArray(st.balls)) { M.soloSet('merge', null); return false; }
      const restored = [];
      for (let i = 0; i < st.balls.length; i++) {
        const b = st.balls[i];
        if (!b || typeof b !== 'object') continue;
        const t = Number(b.tier);
        if (!(t >= 0 && t < FRUITS.length)) continue;
        const x = Number(b.x), y = Number(b.y);
        if (!isFinite(x) || !isFinite(y)) continue;
        restored.push({
          x: clamp(x, 0, W), y: clamp(y, 0, HGT),
          vx: Number(b.vx) || 0, vy: Number(b.vy) || 0,
          tier: t, born: Number(b.born) || Date.now(),
          sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0
        });
      }
      balls = restored;
      fx = [];
      cur = ((Math.floor(Number(st.cur) || 0) % 5) + 5) % 5;
      next = ((Math.floor(Number(st.next) || 0) % 5) + 5) % 5;
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      if (st.diff && M.normDiff(st.diff)) diff = st.diff;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      contrib = { me: 0, ta: 0 };
      lastDropBy = 'me';
      over = false; dangerT = 0; dangerWarned = false; lastBounce = 0; cool = 0; aim = false; dropX = W / 2;
      forcedEnd = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      updateScore();
      updateNext();
      fit();
      draw();
      startLoop();
      announce('新一局开始，下一颗 ' + FRUITS[cur].n + '；左右方向键瞄准，空格或回车落果');
      try { if (H.toast) H.toast('已恢复上次的合成进度'); } catch (e) {}
      return true;
    }
    function tryRestore() {
      const saved = M.duoLoad('merge');
      if (!saved) return false;
      if (!saved.state || !Array.isArray(saved.state.balls)) { M.duoSet('merge', null); return false; }
      const st = saved.state;
      const restored = [];
      for (let i = 0; i < st.balls.length; i++) {
        const b = st.balls[i];
        if (!b || typeof b !== 'object') continue;
        const t = Number(b.tier);
        if (!(t >= 0 && t < FRUITS.length)) continue;
        const x = Number(b.x), y = Number(b.y);
        if (!isFinite(x) || !isFinite(y)) continue;
        restored.push({
          x: clamp(x, 0, W), y: clamp(y, 0, HGT),
          vx: Number(b.vx) || 0, vy: Number(b.vy) || 0,
          tier: t, born: Number(b.born) || Date.now(),
          sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0
        });
      }
      balls = restored;
      fx = [];
      cur = ((Math.floor(Number(st.cur) || 0) % 5) + 5) % 5;
      next = ((Math.floor(Number(st.next) || 0) % 5) + 5) % 5;
      score = Math.max(0, Math.floor(Number(st.score) || 0));
      contrib = {
        me: Math.max(0, Math.floor(Number(st.contrib && st.contrib.me) || 0)),
        ta: Math.max(0, Math.floor(Number(st.contrib && st.contrib.ta) || 0))
      };
      lastDropBy = st.lastDropBy === 'ta' ? 'ta' : 'me';
      if (st.diff && M.normDiff(st.diff)) diff = st.diff;
      if (st.rand && st.rand.modeId) { rnd.rand = st.rand; syncRand(); }
      over = false; dangerT = 0; dangerWarned = false; lastBounce = 0; cool = 0; aim = false; dropX = W / 2;
      forcedEnd = false;
      overEl.hidden = true;
      overEl.innerHTML = '';
      updateScore();
      updateNext();
      fit();
      if (!duo.restore(saved.cid, saved.turn)) {
        M.duoSet('merge', null);
        balls = [];
        return false;
      }
      draw();
      startLoop();
      return true;
    }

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
      const idx = next % FRUITS.length;
      const f = FRUITS[idx];
      const ref = M.skinRef('merge', idx);
      const src = ref ? M.skinSrc(ref) : '';
      if (src) {
        nextDot.style.background = 'center/cover no-repeat';
        nextDot.style.backgroundImage = 'url("' + src.replace(/"/g, '\\"') + '")';
      } else {
        nextDot.style.backgroundImage = '';
        nextDot.style.background = 'radial-gradient(circle at 34% 30%,' + f.c[0] + ',' + f.c[1] + ')';
      }
      nextName.textContent = f.n;
    }
    function radiusOf(tier) { return FRUITS[tier].r * (W / 340); }

    function spawnBall(x, tier, by) {
      const r = radiusOf(tier);
      lastDropBy = by === 'ta' ? 'ta' : 'me';
      balls.push({
        x: clamp(x, r + 1, W - r - 1), y: 30 + r,
        vx: 0, vy: 0.5, tier: tier, born: Date.now(),
        sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0
      });
      M.sfx('drop');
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
      const now = Date.now();
      if (power >= 1.8 && now - lastBounce > 90) {
        lastBounce = now;
        M.sfx('bounce', { p: power });
      }
      const amt = Math.min(0.32, power * 0.05);
      if (amt > Math.abs(b.sq || 0)) { b.sq = amt; b.sqv = 0; b.sqA = axis; }
    }
    function taDrop() {
      if (over || !duo.active() || duo.who() !== 'ta') return;
      const x = M.aiMergeX(balls, cur, W);
      spawnBall(x, cur, 'ta');
      cur = next;
      next = randomTier();
      cool = Date.now() + 420;
      updateNext();
      if (!over) duo.setTurn('me');
      maybeRandSwap();
      saveDuo();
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
      const cfg = diffCfg();
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        b.gnd = supported(b);
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.sq === undefined) { b.sq = 0; b.sqv = 0; b.sqA = 0; b.rot = 0; b.va = 0; }
        const r = radiusOf(b.tier);
        b.px = b.x;
        b.vy += cfg.gravity;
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
            const contact = rr + 0.4;
            if (dist > contact) continue;
            if (a.tier === b.tier && a.tier < FRUITS.length - 1) {
              a.dead = true; b.dead = true;
              const nt = a.tier + 1;
              const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
              balls.push({ x: mx, y: my, vx: (Math.random() - 0.5) * 1.2, vy: -1, tier: nt, born: Date.now(), sq: 0, sqv: 0, sqA: 0, rot: 0, va: 0 });
              addFxRing(nt, mx, my, radiusOf(nt));
              M.sfx('merge', { tier: nt });
              let pts = M.MERGE_SCORE[nt] || 0;
              if (rnd.rand.modeId === 'double') pts *= 2;
              if (rnd.rand.eventId === 'giantBonus' && nt >= 6) pts += 30;
              score += pts;
              if (lastDropBy === 'ta') contrib.ta += pts; else contrib.me += pts;
              updateScore();
              queueSave();
              continue;
            }
            if (dist >= rr) continue;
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
        if (Date.now() - (b.born || 0) > 1200 && b.y - radiusOf(b.tier) < cfg.line) danger = true;
      }
      if (danger) {
        if (!dangerWarned) { dangerWarned = true; M.sfx('invalid'); }
        dangerT += 16.67;
        const grace = rnd.rand.eventId === 'slow' ? Math.max(cfg.grace, 3500) : cfg.grace;
        if (dangerT > grace && !over) finish();
      } else { dangerT = 0; dangerWarned = false; }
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
      const img = skinSprite(tier);
      const iw = img ? (img.naturalWidth || img.width || 0) : 0;
      const ih = img ? (img.naturalHeight || img.height || 0) : 0;
      if (img && iw && ih) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        const k = Math.max((r * 2) / iw, (r * 2) / ih);
        const dw = iw * k, dh = ih * k;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        const hl = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r);
        hl.addColorStop(0, 'rgba(255,255,255,.4)');
        hl.addColorStop(0.55, 'rgba(255,255,255,.04)');
        hl.addColorStop(1, 'rgba(26,28,34,.12)');
        ctx.fillStyle = hl;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,.38)';
        ctx.lineWidth = Math.max(0.8, r * 0.04);
        ctx.stroke();
      } else {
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
      }
      ctx.restore();
    }
    function draw() {
      const now = Date.now();
      const lineY = diffCfg().line;
      ctx.clearRect(0, 0, W, HGT);
      const danger = dangerT > 0;
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = danger ? 'rgba(190,84,72,.72)' : 'rgba(38,36,31,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(8, lineY);
      ctx.lineTo(W - 8, lineY);
      ctx.stroke();
      ctx.restore();
      ctx.font = '9px sans-serif';
      ctx.fillStyle = danger ? 'rgba(178,72,62,.9)' : 'rgba(38,36,31,.38)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(danger ? '警戒线 · 快满了' : '警戒线', W - 10, lineY - 5);
      if (!over && now >= cool && duo.canPlay() && (!duo.active() || duo.who() === 'me')) {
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
      duo.halt();
      clearSaveTimer();
      M.duoSet('merge', null);
      M.soloSet('merge', null);
      M.sfx('over');
      const rec = M.record('merge', score, 0, { diff: diff });
      announce('罐子满了，本局 ' + score + ' 分，最高 ' + rec.best + ' 分');
      savedBest = rec.best;
      playsEl.textContent = String(rec.plays);
      bestEl.textContent = M.fmtScore(rec.best);
      overEl.innerHTML =
        '<b>罐子满了</b>' +
        duo.noteHtml() +
        M.contribHtml(duo, contrib) +
        '<span>本局 ' + M.fmtScore(score) + ' 分 · 最高 ' + M.fmtScore(rec.best) + ' 分' +
        (rec.newBest ? ' · 新纪录' : '') + ' · 本难度最高 ' + M.fmtScore(rec.diffBest) + ' 分' + M.achText(rec.unlocked) + '</span>' +
        '<div class="mg-over-btns">' +
          '<button type="button" class="mg-btn primary" id="mg-merge-again">再来一罐</button>' +
          M.sendBtnHtml('mg-merge-send', duo) +
        '</div>';
      overEl.hidden = false;
      const again = overEl.querySelector('#mg-merge-again');
      if (again) again.addEventListener('click', function () { M.sfx('click'); restart(); });
      const send = overEl.querySelector('#mg-merge-send');
      if (send) send.addEventListener('click', function () {
        const c = duo.contact();
        const ok = !!(c && M.sendChatLine(c.id,
          '刚才一起玩合成，罐子满了，我们一起拿了 ' + M.fmtScore(score) + ' 分（你 ' +
          M.fmtScore(contrib.me) + ' · 我 ' + M.fmtScore(contrib.ta) + '）～'));
        send.disabled = true;
        send.textContent = ok ? '已发到聊天' : '发送失败';
        try { if (H.toast) H.toast(ok ? '战绩已发到聊天' : '发送失败，稍后再试'); } catch (e) {}
      });
      draw();
    }
    function restart() {
      balls = []; fx = [];
      rnd.rand = M.randomRoll('merge', null);
      syncRand();
      cur = randomTier();
      next = randomTier();
      score = rnd.rand.eventId === 'bonus' ? 120 : 0; over = false; dangerT = 0; cool = 0; aim = false; dropX = W / 2;
      forcedEnd = false; dangerWarned = false; lastBounce = 0;
      contrib = { me: 0, ta: 0 };
      lastDropBy = 'me';
      overEl.hidden = true;
      overEl.innerHTML = '';
      if (duo.active()) {
        duo.setTurn('me', { sound: false });
        saveDuo();
      } else {
        saveSolo();
      }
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
        if (M.gameLocked()) { raf = requestAnimationFrame(loop); return; }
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
      if (over || e.isPrimary === false || !canPlay()) return;
      aim = true;
      setDropX(e);
      try { if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    cv.addEventListener('pointermove', function (e) {
      if (over || !canPlay()) return;
      if (aim || e.pointerType === 'mouse') setDropX(e);
    });
    cv.addEventListener('pointercancel', function () { aim = false; });
    cv.addEventListener('lostpointercapture', function () { aim = false; });
    function dropNow() {
      if (over || Date.now() < cool || !canPlay() || M.gameLocked()) return false;
      const dropped = cur;
      spawnBall(dropX, cur, 'me');
      cur = next;
      next = randomTier();
      cool = Date.now() + 420;
      updateNext();
      announce('落果 ' + FRUITS[dropped].n + '，当前 ' + score + ' 分，下一颗 ' + FRUITS[next].n);
      if (duo.active()) {
        duo.setTurn('ta');
        saveDuo();
      } else {
        queueSave();
      }
      return true;
    }
    cv.addEventListener('pointerup', function (e) {
      if (!aim) return;
      aim = false;
      if (over || Date.now() < cool || !canPlay() || M.gameLocked()) return;
      setDropX(e);
      dropNow();
    });
    cv.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (over || !canPlay() || M.gameLocked()) return;
        e.preventDefault();
        const r = radiusOf(cur);
        const step = e.shiftKey ? 32 : 14;
        dropX = clamp(dropX + (e.key === 'ArrowRight' ? step : -step), r + 1, W - r - 1);
        draw();
        return;
      }
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') {
        if (over || Date.now() < cool || !canPlay() || M.gameLocked()) return;
        e.preventDefault();
        aim = false;
        dropNow();
      }
    });
    restartBtn.addEventListener('click', function () { if (M.gameLocked()) return; M.sfx('click'); restart(); });
    overEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#mg-merge-again')) return;
    });
    function onResize() { if (root.isConnected) { fit(); draw(); } }
    window.addEventListener('resize', onResize);
    function flushSave() {
      clearSaveTimer();
      if (over) return;
      if (duo.active()) saveDuo(); else saveSolo();
    }
    function onVisibility() { if (document.hidden) flushSave(); }
    window.addEventListener('pagehide', flushSave);
    document.addEventListener('visibilitychange', onVisibility);
    M.onClose(root, function () {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', flushSave);
      document.removeEventListener('visibilitychange', onVisibility);
      clearSaveTimer();
      if (!over) {
        if (duo.active()) saveDuo(); else saveSolo();
      } else {
        M.duoSet('merge', null);
        M.soloSet('merge', null);
      }
      duo.destroy();
      stopLoop();
      clearSkinSprites();
    });

    if (!tryRestore() && !tryRestoreSolo()) restart(); else syncRand();
  }

  H.register('merge', { title: '合成', build: build });
})();
