/* yanio · util */
(function () {
  const Y = window.Y;
  const U = {};

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };

  U.uid = function (p) {
    return (p || 'x') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* 稳定哈希 */
  U.hash = function (str) {
    let h = 2166136261;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  U.rand = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.pick = function (arr, rnd) {
    if (!arr || !arr.length) return null;
    const r = rnd ? rnd() : Math.random();
    return arr[Math.floor(r * arr.length)];
  };

  U.shuffle = function (arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const r = rnd ? rnd() : Math.random();
      const j = Math.floor(r * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  U.randInt = function (a, b, rnd) {
    const r = rnd ? rnd() : Math.random();
    return a + Math.floor(r * (b - a + 1));
  };

  U.oneOf = function (arr) { return U.pick(arr); };

  /* ---------- 时间 ---------- */
  U.dayKey = function (ts) {
    const d = ts == null ? new Date() : new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  U.todayKey = () => U.dayKey(Date.now());
  U.isSameDay = (a, b) => U.dayKey(a) === U.dayKey(b);

  U.hm = function (ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  U.hms = function (ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  };

  U.clock = function () {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  /* 拨号键盘双音（DTMF）：桌面通话与梦角手机共用。
     开关读 yanio.system.v1 的 sound.on / sound.ev.dial.on，音量跟随总音量；
     force 给控制中心试听用，不受开关限制。 */
  const DTMF = {
    '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
    '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
    '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
    '*': [941, 1209], '0': [941, 1336], '#': [941, 1477]
  };
  let toneCtx = null;
  U.dialTone = function (key, force) {
    const pair = DTMF[String(key == null ? '' : key)];
    if (!pair) return false;
    let sys = {};
    try { sys = JSON.parse(localStorage.getItem('yanio.system.v1') || 'null') || {}; } catch (e) {}
    const snd = sys.sound || {};
    if (!force) {
      if (snd.on === false) return false;
      if (snd.ev && snd.ev.dial && snd.ev.dial.on === false) return false;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      if (toneCtx && toneCtx.state === 'closed') toneCtx = null;
      if (!toneCtx) toneCtx = new Ctx();
      if (toneCtx.state === 'suspended') {
        const p = toneCtx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      const vol = Math.max(0, Math.min(100, snd.vol == null ? 55 : Number(snd.vol) || 0)) / 100;
      if (vol <= 0) return false;
      const peak = vol * 0.09;
      const t0 = toneCtx.currentTime + 0.005;
      const dur = 0.085;
      pair.forEach(function (f) {
        const o = toneCtx.createOscillator();
        const g = toneCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
        g.gain.setValueAtTime(peak, t0 + dur - 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(toneCtx.destination);
        o.start(t0); o.stop(t0 + dur + 0.02);
      });
      return true;
    } catch (e) { return false; }
  };

  /* 在用户点击里先把共享 AudioContext 唤醒：通话里联系人的电子音稍后由定时器触发，
     没有这一步，浏览器自动播放策略会让定时器里的合成声一直停在 suspended。 */
  U.audioWake = function () {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      if (toneCtx && toneCtx.state === 'closed') toneCtx = null;
      if (!toneCtx) toneCtx = new Ctx();
      if (toneCtx.state === 'suspended') {
        const p = toneCtx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return true;
    } catch (e) { return false; }
  };

  /* 通话里的「语音」气泡：模拟发送、旧记录或没有麦克风时的模拟声，
     回放时用一段低音量、带音节起伏的合成声代替，长度取当时录下的秒数；
     总开关关掉就只走进度不出声。按住说话的真实录音走 Audio 直接播放。
     opts.mode === 'elec' 时改用本地「电子音」：方波 + 环形调制 + 比特失真 + 音节跳频，
     供通话页的「联系人电子音」设置使用；默认（不传 opts）保持旧模拟声不变。 */
  U.voiceNote = function (dur, opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    const secs = Math.max(0.6, Math.min(15, Number(dur) || 1));
    let sys = {};
    try { sys = JSON.parse(localStorage.getItem('yanio.system.v1') || 'null') || {}; } catch (e) {}
    const snd = sys.sound || {};
    const vol = Math.max(0, Math.min(100, snd.vol == null ? 55 : Number(snd.vol) || 0)) / 100;
    const localVol = opts.vol == null ? 100 : Math.max(0, Math.min(100, Number(opts.vol) || 0));
    const usableVol = vol * (localVol / 100);
    const silent = snd.on === false || usableVol <= 0;
    let stopped = false;
    let ctx = null, master = null;
    const sources = [];
    function stop() {
      if (stopped) return;
      stopped = true;
      if (!ctx || !master) return;
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.02);
        sources.forEach(function (o) { try { o.stop(now + 0.08); } catch (e) {} });
        setTimeout(function () { try { master.disconnect(); } catch (e) {} }, 280);
      } catch (e) {}
    }
    if (silent) return { secs: secs, silent: true, stop: stop };
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return { secs: secs, silent: true, stop: stop };
      if (toneCtx && toneCtx.state === 'closed') toneCtx = null;
      if (!toneCtx) toneCtx = new Ctx();
      if (toneCtx.state === 'suspended') {
        const p = toneCtx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      ctx = toneCtx;
      const t0 = ctx.currentTime + 0.01;
      master = ctx.createGain();
      master.connect(ctx.destination);

      if (opts.mode === 'elec') {
        const clamp = function (v, def, lo, hi) {
          const n = Number(v);
          return !isFinite(n) ? def : Math.max(lo, Math.min(hi, n));
        };
        const pitch = clamp(opts.pitch, 210, 80, 420);
        const speed = clamp(opts.speed, 1.05, 0.5, 2);
        const mod = clamp(opts.mod, 42, 0, 100) / 100;
        const crush = clamp(opts.crush, 30, 0, 100) / 100;
        const vib = clamp(opts.vib, 10, 0, 100) / 100;
        master.gain.value = usableVol * 0.16;

        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0.0001, t0);
        amp.connect(master);

        const carrier = ctx.createOscillator();
        carrier.type = 'square';
        carrier.frequency.setValueAtTime(pitch, t0);
        const vibOsc = ctx.createOscillator();
        vibOsc.type = 'sine';
        vibOsc.frequency.value = 5.6;
        const vibGain = ctx.createGain();
        vibGain.gain.value = pitch * 0.07 * vib;
        vibOsc.connect(vibGain);
        vibGain.connect(carrier.frequency);

        /* 环形调制：电子感 = 调制度，0 时退化成纯净方波 */
        const ring = ctx.createGain();
        ring.gain.value = 1 - mod * 0.5;
        const ringOsc = ctx.createOscillator();
        ringOsc.type = 'sine';
        ringOsc.frequency.value = 44 + pitch * 0.1;
        const ringDepth = ctx.createGain();
        ringDepth.gain.value = mod * 0.5;
        ringOsc.connect(ringDepth);
        ringDepth.connect(ring.gain);

        /* 波形整形：把波形压成台阶，失真越大台阶越粗（比特压缩感） */
        const shaper = ctx.createWaveShaper();
        const levels = Math.max(2, Math.round(2 + Math.pow(1 - crush, 2) * 128));
        const drive = 1 + crush * 2.4;
        const curve = new Float32Array(1024);
        for (let k = 0; k < curve.length; k++) {
          const x = (k / (curve.length - 1)) * 2 - 1;
          curve[k] = Math.round(Math.tanh(x * drive) * levels) / levels;
        }
        shaper.curve = curve;
        shaper.oversample = '2x';

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = Math.max(480, Math.min(2400, pitch * 4.1));
        bp.Q.value = 1.15;

        carrier.connect(ring);
        ring.connect(shaper);
        shaper.connect(bp);
        bp.connect(amp);

        /* 音节包络 + 跳频：像机器人在念听不清内容的短句 */
        const step = [1, 1.07, 0.94, 1.13, 1.02, 0.9, 1.09, 0.98];
        const sp = 1 / speed;
        let t = 0, i = 0;
        while (t < secs) {
          const len = (0.11 + ((i * 7) % 5) * 0.022) * sp;
          const gap = (0.028 + ((i * 3) % 4) * 0.012) * sp;
          const f = Math.max(62, pitch * step[i % step.length] * (0.96 + ((i * 11) % 5) * 0.018));
          carrier.frequency.setValueAtTime(f * 0.96, t0 + t);
          carrier.frequency.exponentialRampToValueAtTime(f, t0 + t + Math.min(0.05, len * 0.45));
          const peak = 0.7 + ((i * 5) % 4) * 0.07;
          amp.gain.setValueAtTime(0.0001, t0 + t);
          amp.gain.exponentialRampToValueAtTime(peak, t0 + t + Math.min(0.02, len * 0.28));
          amp.gain.setValueAtTime(peak * 0.8, t0 + t + len * 0.72);
          amp.gain.exponentialRampToValueAtTime(0.0001, t0 + t + len);
          t += len + gap;
          i++;
        }
        carrier.start(t0);
        vibOsc.start(t0);
        ringOsc.start(t0);
        carrier.stop(t0 + secs + 0.1);
        vibOsc.stop(t0 + secs + 0.1);
        ringOsc.stop(t0 + secs + 0.1);
        sources.push(carrier, vibOsc, ringOsc);
        return { secs: secs, silent: false, stop: stop };
      }

      /* 旧模拟声：低音量锯齿波 + 颤音 + 音节起伏 */
      master.gain.value = usableVol * 0.22;
      const src = ctx.createOscillator();
      src.type = 'sawtooth';
      src.frequency.setValueAtTime(132, t0);
      const vib = ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.value = 5.2;
      const vibGain = ctx.createGain();
      vibGain.gain.value = 15;
      vib.connect(vibGain); vibGain.connect(src.frequency);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 720; lp.Q.value = 0.8;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t0);
      src.connect(lp); lp.connect(amp); amp.connect(master);
      /* 音节包络：短促的起伏，听起来像一段听不清内容的语音 */
      let t = 0, i = 0;
      while (t < secs) {
        const len = 0.15 + ((i * 13) % 7) * 0.018;
        const gap = 0.045 + ((i * 5) % 4) * 0.014;
        amp.gain.setValueAtTime(0.0001, t0 + t);
        amp.gain.exponentialRampToValueAtTime(0.55, t0 + t + 0.025);
        amp.gain.setValueAtTime(0.44, t0 + t + len * 0.72);
        amp.gain.exponentialRampToValueAtTime(0.0001, t0 + t + len);
        t += len + gap;
        i++;
      }
      src.start(t0); vib.start(t0);
      src.stop(t0 + secs + 0.08); vib.stop(t0 + secs + 0.08);
      sources.push(src, vib);
      return { secs: secs, silent: false, stop: stop };
    } catch (e) {
      return { secs: secs, silent: true, stop: stop };
    }
  };

  /* 把真实录音 Audio 接进与联系人电子音同一套滤镜（环形调制 + 比特失真 + 带通），
     保留录音本身的说话内容、只把音色电子化；音量跟随总音效与 voice.vol。
     返回 { stop }，不支持或接不进 Web Audio 时返回 null（调用方直接放原声）。 */
  U.elecAudio = function (audio, opts) {
    opts = opts && typeof opts === 'object' ? opts : {};
    try {
      if (!audio) return null;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      const clamp = function (v, def, lo, hi) {
        const n = Number(v);
        return !isFinite(n) ? def : Math.max(lo, Math.min(hi, n));
      };
      const pitch = clamp(opts.pitch, 210, 80, 420);
      const mod = clamp(opts.mod, 42, 0, 100) / 100;
      const crush = clamp(opts.crush, 30, 0, 100) / 100;
      let sys = {};
      try { sys = JSON.parse(localStorage.getItem('yanio.system.v1') || 'null') || {}; } catch (e) {}
      const snd = sys.sound || {};
      const sysVol = Math.max(0, Math.min(100, snd.vol == null ? 55 : Number(snd.vol) || 0)) / 100;
      const localVol = opts.vol == null ? 100 : Math.max(0, Math.min(100, Number(opts.vol) || 0)) / 100;
      if (toneCtx && toneCtx.state === 'closed') toneCtx = null;
      if (!toneCtx) toneCtx = new Ctx();
      if (toneCtx.state === 'suspended') {
        const p = toneCtx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      const ctx = toneCtx;
      const master = ctx.createGain();
      master.gain.value = snd.on === false ? 0 : sysVol * localVol;
      const ring = ctx.createGain();
      ring.gain.value = 1 - mod * 0.5;
      const ringOsc = ctx.createOscillator();
      ringOsc.type = 'sine';
      ringOsc.frequency.value = 44 + pitch * 0.1;
      const ringDepth = ctx.createGain();
      ringDepth.gain.value = mod * 0.5;
      ringOsc.connect(ringDepth);
      ringDepth.connect(ring.gain);

      const shaper = ctx.createWaveShaper();
      const levels = Math.max(2, Math.round(2 + Math.pow(1 - crush, 2) * 128));
      const drive = 1 + crush * 2.4;
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.round(Math.tanh(x * drive) * levels) / levels;
      }
      shaper.curve = curve;
      shaper.oversample = '2x';

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.max(700, Math.min(2600, pitch * 5));
      bp.Q.value = 0.95;

      ring.connect(shaper);
      shaper.connect(bp);
      bp.connect(master);
      master.connect(ctx.destination);
      let src = null;
      try {
        src = ctx.createMediaElementSource(audio);
      } catch (e) {
        [ring, shaper, bp, master, ringDepth].forEach(function (n) { try { n.disconnect(); } catch (err) {} });
        return null;
      }
      src.connect(ring);
      try { ringOsc.start(); } catch (e) {}
      let stopped = false;
      function stop() {
        if (stopped) return;
        stopped = true;
        try { ringOsc.stop(); } catch (e) {}
        setTimeout(function () {
          [src, ring, shaper, bp, master, ringDepth].forEach(function (n) {
            try { if (n && n.disconnect) n.disconnect(); } catch (e) {}
          });
        }, 0);
      }
      return { stop: stop };
    } catch (e) { return null; }
  };

  U.dateLabel = function (ts, full) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const today = U.dayKey(now);
    const key = U.dayKey(d);
    const yest = U.dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const wd = '日一二三四五六'[d.getDay()];
    if (!full && key === today) return '今天 ' + U.hm(ts);
    if (!full && key === yest) return '昨天 ' + U.hm(ts);
    if (d.getFullYear() === now.getFullYear()) {
      return (d.getMonth() + 1) + '月' + d.getDate() + '日' + (full ? ' · 周' + wd : '');
    }
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  };

  U.dayHead = function (ts) {
    const d = new Date(ts);
    const now = new Date();
    const key = U.dayKey(d);
    if (key === U.dayKey(now)) return '今天';
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (key === U.dayKey(y)) return '昨天';
    const wd = '日一二三四五六'[d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 · 周' + wd;
  };

  U.monthHead = function (ts) {
    const d = new Date(ts);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月';
  };

  U.daysAgoTs = function (days, hh, mm) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(hh == null ? 10 : hh, mm == null ? 0 : mm, 0, 0);
    return d.getTime();
  };

  U.startOfDay = function (ts) {
    const d = new Date(ts == null ? Date.now() : ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };

  U.addDays = function (ts, n) {
    const d = new Date(ts);
    d.setDate(d.getDate() + n);
    return d.getTime();
  };

  U.parseDay = function (key) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(key || '').trim());
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), day = Number(m[3]);
    const d = new Date(y, mo - 1, day);
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d;
  };

  /* ---------- 文本 ---------- */
  U.truncate = function (s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '…' : s;
  };

  U.plain = function (s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  };

  U.debounce = function (fn, ms) {
    let t;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), ms);
    };
  };

  U.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  U.download = function (name, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
  };

  U.readTextFile = function (file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const buf = r.result;
        let text = '';
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch (e) {
          try { text = new TextDecoder('gbk').decode(buf); }
          catch (e2) { text = new TextDecoder('utf-8').decode(buf); }
        }
        resolve(String(text || '').replace(/^\uFEFF/, ''));
      };
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(file);
    });
  };

  U.readDataUrl = function (file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  };

  /* 压缩图片：最长边 max，输出 jpeg/webp 自适应 */
  U.compressImage = function (file, max, quality) {
    return U.readDataUrl(file).then((src) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const m = max || 1400;
        let { width: w, height: h } = img;
        if (!w || !h) return resolve(src);
        const k = Math.min(1, m / Math.max(w, h));
        w = Math.round(w * k); h = Math.round(h * k);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let out;
        try { out = c.toDataURL('image/jpeg', quality == null ? 0.78 : quality); }
        catch (e) { out = src; }
        resolve(out);
      };
      img.onerror = () => resolve(src);
      img.src = src;
    }));
  };

  U.copy = function (text) {
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      else {
        const t = document.createElement('textarea');
        t.value = text; document.body.appendChild(t); t.select();
        document.execCommand('copy'); t.remove();
      }
      U.toast('已复制');
    } catch (e) { U.toast('复制失败'); }
  };

  let failAt = 0;
  /* 写盘失败时的统一兜底：存储 / 空间类提示不再弹 toast，只在控制台记一笔，
     同时广播失败事件（同窗口 CustomEvent + 跨 iframe 发到顶层），让桌面「一键修复」
     能立刻知道原生存储写入失败（退回小缓存时没有 IDB 写入状态可看）。 */
  U.saveFail = function (text) {
    const msg = text || '本地存储写盘失败';
    const now = Date.now();
    if (now - failAt < 2500) return;
    failAt = now;
    try { window.__yanioSaveFailAt = now; window.__yanioSaveFailMsg = msg; } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent('yanio-save-fail', { detail: { at: now, msg: msg } }));
    } catch (e) {}
    try {
      if (window.parent && window.parent !== window && window.top && window.top !== window) {
        window.top.postMessage({ type: 'yanio:save-fail', at: now, msg: msg }, '*');
      }
    } catch (e) {}
    if (/(存储|空间|配额|容量)/.test(msg)) {
      try { console.warn('[yanio] ' + msg); } catch (e) {}
      return;
    }
    U.toast(msg);
  };

  U.toast = function (text) {
    const root = document.getElementById('toast-root');
    if (!root) {
      if (window.Home && typeof window.Home.toast === 'function') window.Home.toast(text, 2400);
      return;
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    root.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 240);
    }, 1800);
  };

  /* ---------------- 已保存提示（全站设置共用） ----------------
     口径同言字卡 / 序字卡：设置改完就在底部给一枚「已保存」。
     不往十几个设置页里挨个插 toast —— 直接挂在存储写入上：只有设置类
     键落盘才响，聊天记录、动态、手机数据这些不响。
     定时任务写盘（自动轮换形象、主动消息记上次时间）也不响：只认
     「刚刚真的有人在动界面」，不然会自动冒出提示。 */
  let savedTimer = null;
  /* 定时任务 / 错误诊断这类不是「用户刚改了设置」的写盘，用 U.quiet 包住，
     别把「已保存」误报成用户操作的结果。 */
  let quietDepth = 0;
  U.quiet = function (fn) {
    quietDepth++;
    try { return fn(); } finally { quietDepth--; }
  };
  /* 防抖写盘要把「这次写是不是静音」带到 setTimeout 里：
     回调执行时 quiet 的作用域已经退出，需要先在安排时记下来 */
  U.isQuiet = function () { return quietDepth > 0; };
  U.saved = function (text) {
    const msg = text || '已保存';
    clearTimeout(savedTimer);
    /* 打字时 input 一秒几十次：合并成一次，改了停手后 320ms 才出 */
    savedTimer = setTimeout(function () {
      const root = document.getElementById('toast-root');
      if (root) {
        /* 已经有一枚明确提示（比如「已恢复默认外观」）亮着时不再叠加通用「已保存」 */
        if (root.querySelector('.toast:not([data-saved]):not(.out)')) return;
        const old = root.querySelector('.toast[data-saved]');
        if (old) old.remove();
        const el = document.createElement('div');
        el.className = 'toast';
        el.setAttribute('data-saved', '1');
        el.textContent = msg;
        root.appendChild(el);
        setTimeout(function () {
          el.classList.add('out');
          setTimeout(function () { el.remove(); }, 240);
        }, 1000);
        return;
      }
      /* 桌面没有 #toast-root，回落桌面那枚 #toast；已有明确提示时不覆盖 */
      const desk = document.getElementById('toast');
      if (desk && desk.classList.contains('show')) return;
      if (window.Home && typeof window.Home.toast === 'function') window.Home.toast(msg, 1200);
    }, 320);
  };
  (function hookSaves() {
    const KEYS = {};
    /* 只认真正的设置键；yanio.prefs.v1 里放的是表情面板停留位置 / 临时样式这类
       顺手记的偏好，不能算「用户改了设置」，不然点开一次表情面板就弹「已保存」。 */
    ['yanio.system.v1', 'yanio.reply.v1', 'yanio.chat.style.v1', 'yanio.x.social.cfg.v1',
      'yanio.relay.v1', 'yanio.decor.v1', 'yanio.status.cfg.v1', 'yanio.sms.look.v1'
    ].forEach(function (k) { KEYS[k] = 1; });
    let lastAct = 0;
    ['pointerdown', 'keydown', 'input', 'change', 'click'].forEach(function (t) {
      document.addEventListener(t, function () { lastAct = Date.now(); }, true);
    });
    /* 写盘当下就判定「这是不是用户刚改设置」，不能等异步 flush 回来再看：
       · U.quiet 只包住同步写入，flush 回调里 quietDepth 已经归零，
         保活计时等后台静默写盘会被误报成「已保存」；
       · 慢设备上 flush 可能晚几秒才回，届时用户随手滚动 / 点一下就会
         把之前旧的后台写盘算成刚发生的操作，提示反复弹出。
       所以 quiet 与最近操作时间都在同步阶段定下来，后面只等写盘成功。 */
    function claimSave(k) {
      if (!KEYS[k]) return false;
      if (quietDepth) return false;
      /* 切后台时（保活写信等）即使后台定时器碰巧推进了，也不该在回前台后补弹 */
      if (document.hidden) return false;
      return Date.now() - lastAct <= 2500;
    }
    function afterWrite(k, asked) {
      if (!asked) return;
      if (window.YanioStorage && typeof window.YanioStorage.flush === 'function') {
        try {
          Promise.resolve(window.YanioStorage.flush()).then(function (ok) {
            if (ok !== false) U.saved();
          }, function () {});
        } catch (e) { U.saved(); }
      } else {
        U.saved();
      }
    }
    let ls = null;
    try { ls = window.localStorage; } catch (e) {}
    if (window.YanioStorage && window.YanioStorage.shim && ls === window.YanioStorage.shim) {
      /* IndexedDB 值层的 localStorage 是普通对象 shim，不经过 Storage.prototype，
         直接包住它的 setItem，保存提示才会照旧出现 */
      if (typeof ls.setItem !== 'function') return;
      const rawShim = ls.setItem;
      ls.setItem = function (k, v) {
        const key = String(k);
        const val = String(v);
        let prev = null;
        try {
          prev = (window.YanioStorage && typeof window.YanioStorage.peek === 'function')
            ? window.YanioStorage.peek(key) : this.getItem(key);
        } catch (e) {}
        /* 同一个值反复写回（定时任务 / pagehide 落盘）不算一次新的保存；
           设置类键等 IndexedDB 真正落盘成功后再弹「已保存」，异步写盘失败时不误报。
           是否静音 / 是否刚有操作必须在 rawShim 调用前就定好，不能让异步回调重新判断。 */
        const asked = prev !== val && claimSave(key);
        const r = rawShim.call(this, k, v);
        if (asked) afterWrite(key, true);
        return r;
      };
      return;
    }
    const proto = window.Storage && window.Storage.prototype;
    if (!proto || typeof proto.setItem !== 'function') return;
    const raw = proto.setItem;
    proto.setItem = function (k, v) {
      const key = String(k);
      const val = String(v);
      let prev = null;
      try { prev = this.getItem(key); } catch (e) {}
      const asked = prev !== val && claimSave(key);
      raw.call(this, k, v);
      if (asked) afterWrite(key, true);
    };
  })();

  U.avatarText = function (name) {
    const s = String(name || '').trim();
    return s ? s.slice(-1) : '·';
  };

  /* 默认头像＝浅底盘 ＋ 一枚中性人形矢量占位。
     口径同序字卡的联系人默认头像（言字卡 PERSON_ICON）：不自创形象、不写字首，
     形状只这一枚，颜色交给 currentColor，由外层 .avatar 的明暗档决定。 */
  U.personIcon = function (cls) {
    return '<svg viewBox="0 0 24 24" class="' + (cls || '') + '" aria-hidden="true">' +
      '<path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>' +
      '</svg>';
  };

  U.svg = function (inner, cls) {
    return '<svg viewBox="0 0 24 24" class="' + (cls || '') + '" aria-hidden="true">' + inner + '</svg>';
  };

  /* ---------- 底部弹层 ---------- */
  let sheetOpen = false;

  function closeSheet() {
    const root = document.getElementById('sheet-root');
    if (!root) return;
    root.hidden = true;
    root.innerHTML = '';
    sheetOpen = false;
    document.body.style.overflow = '';
  }

  const UI = {
    sheet(title, body, note) {
      const root = document.getElementById('sheet-root');
      if (!root) return null;
      root.hidden = false;
      root.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' +
        '<div class="sheet-grip"></div>' +
        '<div class="sheet-head"><b>' + U.esc(title || '') + '</b><button type="button" data-sheet-close aria-label="关闭">×</button></div>' +
        '<div class="sheet-body">' + (body || '') + '</div>' +
        (note ? '<div class="sheet-note">' + U.esc(note) + '</div>' : '') +
        '</div>';
      sheetOpen = true;
      document.body.style.overflow = 'hidden';
      const sheet = root.querySelector('.sheet');
      root.querySelector('[data-sheet-close]').addEventListener('click', closeSheet);
      root.addEventListener('click', (e) => {
        if (e.target === root) closeSheet();
      }, { once: true });
      const onKey = (e) => {
        if (e.key === 'Escape') { closeSheet(); document.removeEventListener('keydown', onKey); }
      };
      document.addEventListener('keydown', onKey);
      return { el: sheet, close: closeSheet };
    },

    close: closeSheet,

    confirm(title, text, okLabel) {
      return new Promise((resolve) => {
        const root = document.getElementById('sheet-root');
        if (!root) return resolve(false);
        const body = '<p class="tiny" style="line-height:1.8;color:var(--ink-2)">' + U.esc(text || '') + '</p>' +
          '<div class="btn-row" style="padding-top:14px"><button class="btn" type="button" data-no>取消</button>' +
          '<button class="btn danger" type="button" data-yes>' + U.esc(okLabel || '确定') + '</button></div>';
        UI.sheet(title || '确认', body, '');
        const onDone = (v) => {
          root.removeEventListener('click', onClick);
          closeSheet();
          resolve(v);
        };
        const onClick = (e) => {
          if (e.target.closest('[data-yes]')) onDone(true);
          else if (e.target.closest('[data-no]') || e.target.closest('[data-sheet-close]') || e.target === root) onDone(false);
        };
        root.addEventListener('click', onClick);
      });
    },

    isOpen() { return sheetOpen; }
  };

  U.ui = UI;
  Y.ui = UI;

  /* ---------- 确认弹层：三视图通用（桌面 / 聊天 / 手机） ----------
     样式自己注入一次，不依赖各视图的 CSS；纸白卡 + 中性灰，返回 Promise<boolean>。 */
  let cfStyleDone = false;
  function cfStyle() {
    if (cfStyleDone) return;
    cfStyleDone = true;
    const s = document.createElement('style');
    s.textContent =
      '.u-cf{position:fixed;inset:0;z-index:96;display:flex;align-items:center;justify-content:center;padding:22px;' +
      'background:rgba(30,30,28,.34);animation:u-cf-in .18s ease both}' +
      '@keyframes u-cf-in{from{opacity:0}to{opacity:1}}' +
      '.u-cf-card{width:min(340px,100%);background:#fbfaf6;border:1px solid rgba(38,36,31,.08);border-radius:16px;' +
      'box-shadow:0 26px 64px -32px rgba(20,24,30,.5);padding:16px 18px 14px;animation:u-cf-pop .18s ease both}' +
      '@keyframes u-cf-pop{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}' +
      '.u-cf-card b{display:block;font-size:13px;font-weight:600;letter-spacing:.08em;color:#26241f}' +
      '.u-cf-text{margin:8px 0 0;font-size:11.5px;line-height:1.8;color:#6d6a62;white-space:pre-line}' +
      '.u-cf-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}' +
      '.u-cf-btns button{appearance:none;border:1px solid rgba(38,36,31,.14);background:#fff;color:#26241f;' +
      'border-radius:999px;padding:6px 16px;font-size:12px;cursor:pointer;font-family:inherit}' +
      '.u-cf-btns button.u-cf-ok{background:#2b2a25;border-color:#2b2a25;color:#fbfaf6}';
    document.head.appendChild(s);
  }

  U.confirm = function (title, text, okLabel) {
    return new Promise((resolve) => {
      cfStyle();
      const root = document.createElement('div');
      root.className = 'u-cf';
      root.innerHTML =
        '<div class="u-cf-card" role="dialog" aria-modal="true">' +
        '<b>' + U.esc(title || '确认') + '</b>' +
        (text ? '<p class="u-cf-text">' + U.esc(text) + '</p>' : '') +
        '<div class="u-cf-btns"><button type="button" data-no>取消</button>' +
        '<button type="button" class="u-cf-ok" data-yes>' + U.esc(okLabel || '确定') + '</button></div>' +
        '</div>';
      const done = (v) => {
        document.removeEventListener('keydown', onKey, true);
        root.remove();
        resolve(v);
      };
      const onKey = (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        done(false);
      };
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-yes]')) done(true);
        else if (e.target.closest('[data-no]') || e.target === root) done(false);
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(root);
      const ok = root.querySelector('[data-yes]');
      if (ok) ok.focus();
    });
  };

  /* ---------- 时间单位（秒 / 分钟 / 小时） ----------
     字段存数值 + 可选 *Unit（'s' | 'min' | 'h'，缺省按分钟兼容旧档）；
     统一按总秒数 1 秒 ~ 48 小时钳制，保留三位小数方便单位互换。 */
  U.TIME_FACTORS = { s: 1, min: 60, h: 3600 };
  U.TIME_LABELS = { s: '秒', min: '分钟', h: '小时' };
  U.TIME_MAX_SEC = 48 * 3600;
  U.timeUnitOf = function (u) {
    return U.TIME_FACTORS[u] ? u : 'min';
  };
  U.timeNorm = function (v, u, def, defUnit, allowZero) {
    const unit = U.timeUnitOf(u);
    const f = U.TIME_FACTORS[unit];
    const cap = U.TIME_MAX_SEC / f;
    const lo = allowZero ? 0 : (1 / f);
    const round = function (x) { return Math.round(x * 1e6) / 1e6; };
    const du = U.timeUnitOf(defUnit);
    let defNum = (Number(def == null ? 1 : def) || 0) * U.TIME_FACTORS[du] / f;
    if (!isFinite(defNum) || defNum < 0) defNum = lo;
    defNum = Math.max(lo, Math.min(cap, defNum));
    defNum = round(defNum);
    let n = (v == null || v === '') ? defNum : Number(v);
    if (!isFinite(n)) n = defNum;
    if (allowZero && n <= 0) return 0;
    n = Math.max(lo, Math.min(cap, n));
    n = round(n);
    if (n < lo) n = Math.ceil(lo * 1e6) / 1e6;
    return n;
  };
  U.timeConvert = function (v, from, to, allowZero) {
    const fu = U.TIME_FACTORS[U.timeUnitOf(from)];
    const tu = U.timeUnitOf(to);
    const f = U.TIME_FACTORS[tu];
    const cap = U.TIME_MAX_SEC / f;
    const lo = allowZero ? 0 : (1 / f);
    let src = Number(v) || 0;
    if (allowZero && src <= 0) return 0;
    if (src <= 0) src = lo * fu;
    let r = src * fu / f;
    if (!isFinite(r) || r < 0) r = lo;
    r = Math.max(lo, Math.min(cap, r));
    r = Math.round(r * 1e6) / 1e6;
    const nr = Math.round(r);
    if (nr >= 1 && Math.abs(r - nr) < 0.01) r = nr;
    if (r < lo) r = Math.ceil(lo * 1e6) / 1e6;
    return r;
  };
  U.timeMs = function (v, u, def, defUnit, allowZero) {
    const unit = U.timeUnitOf(u);
    return U.timeNorm(v, unit, def == null ? 1 : def, defUnit || 'min', allowZero) * U.TIME_FACTORS[unit] * 1000;
  };
  U.timeSec = function (v, u, def, defUnit, allowZero) {
    return U.timeMs(v, u, def, defUnit, allowZero) / 1000;
  };
  U.timeText = function (v, u, def, defUnit, allowZero) {
    const unit = U.timeUnitOf(u);
    const n = U.timeNorm(v, unit, def == null ? 1 : def, defUnit || 'min', allowZero);
    return (Math.round(n * 1000) / 1000) + ' ' + U.TIME_LABELS[unit];
  };

  /* 兼容旧 Safari（iOS < 16）/ 旧 WebView：没有 HTMLFormElement.requestSubmit。
     这些设备上按键盘「发送 / 前往」若只调 requestSubmit 会直接抛错，
     用户输入被拦截却什么也没发出去；统一走这里，没有 requestSubmit 就
     手动派发一个 submit 事件，仍会进表单上的 submit 监听并 preventDefault。 */
  U.submitForm = function (form) {
    if (!form) return false;
    if (typeof form.requestSubmit === 'function') {
      try { form.requestSubmit(); return true; } catch (e) {}
    }
    if (typeof form.dispatchEvent !== 'function') return false;
    let ev = null;
    try {
      if (typeof Event === 'function') ev = new Event('submit', { bubbles: true, cancelable: true });
    } catch (e) {}
    if (!ev) {
      try {
        ev = document.createEvent('Event');
        ev.initEvent('submit', true, true);
      } catch (e) {
        try {
          ev = document.createEvent('HTMLEvents');
          ev.initEvent('submit', true, true);
        } catch (e2) { ev = null; }
      }
    }
    if (!ev) return false;
    try { form.dispatchEvent(ev); return true; } catch (e) { return false; }
  };

  /* ---------- 时间单位分段控件（秒 / 分钟 / 小时） ----------
     视觉是三段纸感胶囊；底下保留原生 select（沿用各页原来的 data-*-unit 属性），
     这样现有 change 处理器和「改完值后再回写单位」的同步逻辑都不用改。 */
  U.unitSegHTML = function (attr, key, unit) {
    const u = U.timeUnitOf(unit);
    const L = U.TIME_LABELS || { s: '秒', min: '分钟', h: '小时' };
    const opts = ['s', 'min', 'h'].map(function (k) {
      return '<option value="' + k + '"' + (u === k ? ' selected' : '') + '>' + L[k] + '</option>';
    }).join('');
    const btns = ['s', 'min', 'h'].map(function (k) {
      const on = u === k;
      return '<button type="button" class="unit-seg-b' + (on ? ' on' : '') + '" data-unit-opt="' + k +
        '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '">' + L[k] + '</button>';
    }).join('');
    return '<span class="unit-seg" role="radiogroup" aria-label="时间单位">' + btns +
      '<select class="unit-seg-sel" ' + attr + '="' + key + '" tabindex="-1" aria-hidden="true">' + opts + '</select></span>';
  };
  U.syncUnitSeg = function (sel) {
    const wrap = sel && sel.parentNode;
    if (!wrap || !wrap.classList || !wrap.classList.contains('unit-seg')) return;
    const u = U.timeUnitOf(sel.value);
    const bs = wrap.querySelectorAll('.unit-seg-b');
    for (let i = 0; i < bs.length; i++) {
      const on = bs[i].getAttribute('data-unit-opt') === u;
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
  };
  (function () {
    if (U.__unitSegBound) return;
    U.__unitSegBound = true;
    document.addEventListener('click', function (e) {
      const b = e.target && e.target.closest ? e.target.closest('.unit-seg-b') : null;
      if (!b) return;
      const wrap = b.closest('.unit-seg');
      const sel = wrap && wrap.querySelector('select.unit-seg-sel');
      if (!sel) return;
      const v = b.getAttribute('data-unit-opt');
      if (!v) return;
      if (sel.value === v) { U.syncUnitSeg(sel); return; }
      sel.value = v;
      U.syncUnitSeg(sel);
      let ev;
      try { ev = new Event('change', { bubbles: true }); }
      catch (err) { ev = document.createEvent('Event'); ev.initEvent('change', true, true); }
      sel.dispatchEvent(ev);
    });
  })();

  /* ---------- 滑杆防误触（全站统一） ----------
     原生 range 在触屏上手指一按到滑轨就会跳到按压位置并触发 input：
     在可滚动页面里上下滑动时擦过滑轨，值被悄悄改掉，接着还会弹「已保存」。
     这里统一把 range 设为 pointer-events:none，改由文档级指针事件接管：
     · 鼠标：按下即落点可拖（和原生一致）
     · 触屏：只有明显横向拖动才调值；纵向滑动 / 轻触都不碰值，交给页面滚动
     · 装修面板的滑杆已有自己的 .dc-slider-ctl 手势，跳过不重复接管 */
  (function installSafeRanges() {
    if (window.__yanioSafeRanges) return;
    window.__yanioSafeRanges = true;
    try {
      const st = document.createElement('style');
      st.id = 'yanio-safe-range-style';
      st.textContent = 'input[type=range]{pointer-events:none}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
    let cur = null;
    function isCustomRange(r) {
      try { return !!(r.closest && r.closest('.dc-slider-ctl')); } catch (e) { return false; }
    }
    function pickRange(x, y) {
      let list;
      try { list = document.querySelectorAll('input[type=range]'); } catch (e) { return null; }
      if (!list || !list.length) return null;
      let best = null;
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (!r || r.disabled) continue;
        if (isCustomRange(r)) continue;
        const b = r.getBoundingClientRect();
        if (b.width < 4 || b.height < 4) continue;
        if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
        /* 被别的弹层盖住的不算：range 自身 pointer-events:none，点到的应是它的祖先 */
        try {
          const top = document.elementFromPoint(x, y);
          if (top && top !== r && !top.contains(r) && !r.contains(top)) continue;
        } catch (e) {}
        best = r;
      }
      return best;
    }
    function emit(r, type) {
      let ev = null;
      try { ev = new Event(type, { bubbles: true }); }
      catch (e) {
        try { ev = document.createEvent('Event'); ev.initEvent(type, true, true); } catch (e2) { ev = null; }
      }
      if (!ev) return;
      try { r.dispatchEvent(ev); } catch (e) {}
    }
    function valFromX(r, x) {
      const b = r.getBoundingClientRect();
      const lo = Number(r.min), hi = Number(r.max);
      const min = isFinite(lo) ? lo : 0;
      const max = isFinite(hi) ? hi : 100;
      const pct = b.width > 0 ? Math.max(0, Math.min(1, (x - b.left) / b.width)) : 0;
      let v = min + pct * (max - min);
      const step = r.step && r.step !== 'any' ? Number(r.step) : 0;
      if (step > 0) v = min + Math.round((v - min) / step) * step;
      v = Math.max(min, Math.min(max, v));
      const dec = step > 0 ? (String(step).split('.')[1] || '').length : 2;
      return String(dec ? Number(v.toFixed(dec)) : Math.round(v));
    }
    function applyX(st, x) {
      const v = valFromX(st.range, x);
      if (String(st.range.value) === String(v)) return;
      st.range.value = v;
      st.changed = true;
      emit(st.range, 'input');
    }
    /* 鼠标 / 触控笔走 pointer 事件；手指走 touch 事件（触屏横向拖动要 preventDefault 才不会被浏览器当成滑动吞掉） */
    document.addEventListener('pointerdown', function (e) {
      if (!e) return;
      const pt = e.pointerType || '';
      const isMouse = pt === 'mouse' || (pt === '' && !('ontouchstart' in window) && !(navigator.maxTouchPoints > 0));
      if (!isMouse && pt !== 'pen') return;
      if (isMouse && e.button) return;
      if (e.isPrimary === false) return;
      const r = pickRange(e.clientX, e.clientY);
      if (!r) return;
      cur = { range: r, kind: isMouse ? 'mouse' : 'pen', id: e.pointerId, x0: e.clientX, y0: e.clientY, dragging: isMouse, changed: false };
      if (isMouse) {
        if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
        try { r.focus({ preventScroll: true }); } catch (err) { try { r.focus(); } catch (e2) {} }
        applyX(cur, e.clientX);
      }
    }, { capture: true, passive: false });
    document.addEventListener('pointermove', function (e) {
      const st = cur;
      if (!st || st.kind === 'touch' || e.pointerId !== st.id) return;
      if (!st.dragging) {
        const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
        if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { cur = null; return; }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.1) st.dragging = true;
        else return;
      }
      if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
      applyX(st, e.clientX);
    }, { capture: true, passive: false });
    function finishPointer(e, cancelled) {
      const st = cur;
      if (!st || st.kind === 'touch' || (e && e.pointerId != null && e.pointerId !== st.id)) return;
      cur = null;
      if (cancelled) return;
      if (st.dragging && st.changed) emit(st.range, 'change');
    }
    document.addEventListener('pointerup', function (e) { finishPointer(e, false); }, { capture: true, passive: true });
    document.addEventListener('pointercancel', function (e) { finishPointer(e, true); }, { capture: true, passive: true });
    function touchById(list, id) {
      if (!list) return null;
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].identifier === id) return list[i];
      }
      return null;
    }
    document.addEventListener('touchstart', function (e) {
      if (!e || !e.changedTouches || !e.changedTouches.length) return;
      if (e.touches && e.touches.length > 1) { if (cur && cur.kind === 'touch') cur = null; return; }
      const t = e.changedTouches[0];
      const r = pickRange(t.clientX, t.clientY);
      if (!r) return;
      cur = { range: r, kind: 'touch', id: t.identifier, x0: t.clientX, y0: t.clientY, dragging: false, changed: false };
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', function (e) {
      const st = cur;
      if (!st || st.kind !== 'touch') return;
      const t = touchById(e.changedTouches, st.id) || touchById(e.touches, st.id);
      if (!t) return;
      if (!st.dragging) {
        const dx = t.clientX - st.x0, dy = t.clientY - st.y0;
        if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { cur = null; return; }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.1) st.dragging = true;
        else return;
      }
      if (e.cancelable) { try { e.preventDefault(); } catch (err) {} }
      applyX(st, t.clientX);
    }, { capture: true, passive: false });
    document.addEventListener('touchend', function (e) {
      const st = cur;
      if (!st || st.kind !== 'touch') return;
      if (!touchById(e.changedTouches, st.id)) return;
      cur = null;
      if (st.dragging && st.changed) emit(st.range, 'change');
    }, { capture: true, passive: true });
    document.addEventListener('touchcancel', function (e) {
      const st = cur;
      if (!st || st.kind !== 'touch') return;
      const list = e.changedTouches;
      if (!list || !list.length || touchById(list, st.id)) cur = null;
    }, { capture: true, passive: true });
    /* range 自身不再接收点击事件：双击（如相机曝光双击归零）转发回 range 本体 */
    document.addEventListener('dblclick', function (e) {
      const t = e && e.target;
      if (!t || !t.matches || t.matches('input[type=range]')) return;
      const r = pickRange(e.clientX, e.clientY);
      if (!r) return;
      try {
        const ev = new MouseEvent('dblclick', {
          bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, button: 0
        });
        r.dispatchEvent(ev);
      } catch (err) {}
    }, { capture: true });
    window.addEventListener('blur', function () { cur = null; });
  })();

  /* 滚轮滑过已聚焦的数字框 / 下拉框时，浏览器会把滚轮当成改值：
     让滚轮先松开焦点，页面正常滚动，值不会被悄悄改掉。 */
  document.addEventListener('wheel', function (e) {
    const t = e && e.target;
    if (!t || !t.matches) return;
    try {
      if (document.activeElement === t && t.matches('input[type=number],select')) t.blur();
    } catch (err) {}
  }, { capture: true, passive: true });

  /* ---------- 转发消息小标 / 转发卡片（七个聊天框共用） ---------- */
  U.fwdCardHtml = function (card, source) {
    if (!card) return '';
    const title = String(card.title || '转发消息').slice(0, 60);
    const sub = String(card.sub || '').slice(0, 160);
    return '<div class="fwd-card" role="note">' +
      '<span class="fwd-card-k">转发 · ' + U.esc(source || '消息') + '</span>' +
      '<b>' + U.esc(title) + '</b>' +
      (sub ? '<em>' + U.esc(sub) + '</em>' : '') +
    '</div>';
  };
  /* 代发消息 / 跨手机操作的真实按键人：优先查通讯录当前昵称，其次落库快照 */
  U.viaSenderName = function (item, fallback) {
    if (item && item.viaSenderId) {
      try {
        const C = Y && Y.contacts;
        if (C && typeof C.name === 'function') {
          const n = C.name(item.viaSenderId, 'sms');
          if (n) return String(n);
        }
        if (C && typeof C.contactName === 'function') {
          const n2 = C.contactName(item.viaSenderId);
          if (n2) return String(n2);
        }
      } catch (e) {}
    }
    if (item && item.viaSenderName) return String(item.viaSenderName);
    return String(fallback || 'TA');
  };
  U.viaMarkHtml = function (item, fallback, cls) {
    if (!item || !item.viaPhone) return '';
    const name = U.viaSenderName(item, fallback);
    return '<i class="via-mark' + (cls ? ' ' + cls : '') + '">由 <b>' + U.esc(name) + '</b> 发送</i>';
  };
  U.fwdBadgeHtml = function (m) {
    if (!m || !m.fwd || m.fwdCard) return '';
    /* 查岗副本 / 旧雪迹消息复用 fwd 当内部标记，不是跨框转发，不显示「转发 · 查岗 / 雪迹」 */
    const fwd = String(m.fwd);
    if (fwd === '查岗' || fwd === '雪迹') return '';
    const txt = String(m.text || '');
    if (txt.indexOf('【转发 · ') === 0) return '';
    return '<span class="fwd-badge">转发 · ' + U.esc(fwd.slice(0, 20)) + '</span>';
  };

  /* 长设置页顶部吸顶分类页签：一次只看一个分类，不用一路下滑找分组。
     按钮带 data-utab="<id>"，被它控制的分组带 data-utab-sec="<id>"；
     tabs 每项 [id, 短标签, 完整名（可选，作 title）]。返回 HTML 字符串。 */
  U.tabBarHtml = function (tabs, active) {
    return '<div class="rp-tabs-bar"><div class="rp-tabs" role="tablist">' +
      (tabs || []).map(function (t) {
        const on = t[0] === active;
        return '<button type="button" role="tab" data-utab="' + U.esc(t[0]) + '"' +
          (on ? ' class="on"' : '') + ' aria-selected="' + (on ? 'true' : 'false') + '"' +
          ' title="' + U.esc(t[2] || t[1]) + '">' + U.esc(t[1]) + '</button>';
      }).join('') +
    '</div></div>';
  };
  U.bindTabs = function (root, tabs, initial, onChange) {
    if (!root || !tabs || !tabs.length) return function () {};
    function apply(key, resetScroll) {
      let hit = null;
      tabs.forEach(function (t) { if (t[0] === key) hit = t; });
      if (!hit) hit = tabs[0];
      root.querySelectorAll('[data-utab]').forEach(function (b) {
        const on = b.getAttribute('data-utab') === hit[0];
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      root.querySelectorAll('[data-utab-sec]').forEach(function (sec) {
        sec.hidden = sec.getAttribute('data-utab-sec') !== hit[0];
      });
      if (resetScroll) {
        try {
          const H = window.Home;
          const sc = (H && H.panelBody && document.contains(H.panelBody)) ? H.panelBody : root;
          sc.scrollTop = 0;
        } catch (e) {}
      }
      if (typeof onChange === 'function') onChange(hit[0]);
      return hit[0];
    }
    if (!root.__yanioTabsBound) {
      root.__yanioTabsBound = true;
      root.addEventListener('click', function (e) {
        const b = e.target && e.target.closest ? e.target.closest('[data-utab]') : null;
        if (!b || !root.contains(b)) return;
        if (root.__yanioTabsApply) root.__yanioTabsApply(b.getAttribute('data-utab'), true);
      });
    }
    root.__yanioTabsApply = apply;
    apply(initial, false);
    return apply;
  };

  Y.util = U;
})();
