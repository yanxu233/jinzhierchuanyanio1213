/* yanio · TA 的手机应用：健康（TA 的心率）
   不落新存储键：以「角色 + 日期」为种子生成当天静息基线，
   再把今天真实的互动时间点（聊天 / 短信 / 私信 / 通话 / 动态 / 察觉被翻手机）
   叠成峰值；同一天里刷新结果稳定，新发一条消息会多一个峰。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const A = Y.art;
  const PD = Y.phoneData;
  const H = Y.phoneAppsShared;
  const Heart = Y.heart || {
    statusOf: function () { return '平静、放松'; },
    seed: function (s) { return U.hash(String(s)); }
  };
  const esc = H.esc;

  const SLOT = 5;               // 基线采样间隔（分钟）
  const HB_MIN = 54;
  const HB_MAX = 164;

  /* 每类互动的峰值区间、回落时长与配色 */
  const EV = {
    chat:    { label: '你发来消息',          min: 92, max: 124, tau: 9,  tone: '#c06f6a', ico: 'chat' },
    sms:     { label: '你发来短信',          min: 88, max: 116, tau: 9,  tone: '#7f95a6', ico: 'sms' },
    dm:      { label: '你发来私信',          min: 90, max: 120, tau: 9,  tone: '#7f95a6', ico: 'moments' },
    call:    { label: '你打来电话',          min: 96, max: 126, tau: 11, tone: '#869878', ico: 'call' },
    missed:  { label: '没接到你的电话',      min: 104, max: 136, tau: 11, tone: '#b08a6a', ico: 'phoneMiss' },
    moment:  { label: '你发了新动态',        min: 80, max: 104, tau: 8,  tone: '#9a8f9f', ico: 'moments' },
    comment: { label: '你评论了 TA 的动态',  min: 86, max: 110, tau: 8,  tone: '#9a8f9f', ico: 'moments' },
    qchat:   { label: '你在 qchat 发来消息', min: 88, max: 118, tau: 9,  tone: '#3a9ad9', ico: 'chat' },
    vchat:   { label: '你在 vchat 发来消息', min: 88, max: 116, tau: 9,  tone: '#5aa86f', ico: 'chat' },
    tchat:   { label: '你在 tchat 发来消息', min: 88, max: 116, tau: 9,  tone: '#b08a4a', ico: 'chat' },
    music:   { label: '你在音乐私信发来消息', min: 88, max: 116, tau: 9, tone: '#b7757a', ico: 'chat' },
    caught:  { label: '察觉到你在翻手机',    min: 128, max: 152, tau: 13, tone: '#bd5f59', ico: 'lock' }
  };
  function accountOn(cid, key) {
    try {
      const C = Y && Y.contacts;
      if (C && typeof C.accountOn === 'function') return !!C.accountOn(cid, key);
    } catch (e) {}
    return true;
  }
  function readBoxDoc(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }

  const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z" fill="currentColor"/></svg>';

  function short(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function preview(m) {
    if (!m) return '';
    if (m.kind === 'pic' || m.kind === 'image') {
      return '[图片]' + (m.text && m.text !== '[图片]' ? ' ' + m.text : '');
    }
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'emoji') return m.text || '[表情]';
    if (m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if (m.kind === 'poke') return '拍了拍你';
    if (m.kind === 'card') return String((m.card && m.card.quote) || m.text || '');
    return String(m.text || '');
  }

  function dayStart(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function beatSec(bpm) {
    return (60 / Math.max(40, Number(bpm) || 68)).toFixed(2) + 's';
  }

  /* ---------------- 今日心率模型 ---------------- */
  function buildModel(d) {
    d = d || (PD && PD.get ? PD.get() : null);
    const p = H.chatProfile();
    const activeChatCid = String(p.id || 'ta');
    /* 手机数据自带联系人 id；若与当前聊天档案不一致，也不能把 A 的手机算成 B 的心跳 */
    const cid = String((d && d.id) || activeChatCid || 'ta');
    let firstContactId = 'ta';
    try { const C = Y && Y.contacts; if (C && C.list) { const l = C.list(); if (l[0] && l[0].id) firstContactId = String(l[0].id); } } catch (e) {}
    const now = Date.now();
    const start = dayStart(now);
    const today = U.todayKey();
    const nowMin = Math.max(0, Math.min(1440, (now - start) / 60000));
    const nextDay = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1).getTime();
    const inToday = (ts) => {
      ts = Number(ts) || 0;
      return ts >= start && ts <= now + 1500 && ts < nextDay;
    };
    const events = [];

    function add(type, at, detail, uid) {
      const spec = EV[type];
      if (!spec || !at) return;
      at = Number(at);
      if (!inToday(at)) return;
      const rnd = U.rand(Heart.seed(cid + '|' + type + '|' + (uid || '') + '|' + Math.round(at)));
      const bpm = U.randInt(spec.min, spec.max, rnd);
      events.push({
        type: type, label: spec.label, detail: detail || '',
        at: at, bpm: bpm, status: Heart.statusOf(bpm),
        tau: spec.tau, tone: spec.tone, ico: spec.ico
      });
    }

    /* 聊天里「你」发出去的消息（只在聊天档案属于这位联系人时读） */
    try {
      if (activeChatCid === cid && accountOn(cid, 'chat')) {
        if (Y.chat && Y.chat.reload) Y.chat.reload();
        const msgs = Y.chat && Y.chat.messages ? Y.chat.messages() : [];
        msgs.forEach((m) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add('chat', m.at, short(preview(m), 20), m.id || '');
        });
      }
    } catch (e) {}

    /* 短信 / 动态私信里「你」发出去的消息（只看这位联系人的会话） */
    try {
      const home = H.home();
      (home.sms || []).forEach((t) => {
        if (!t || !Array.isArray(t.msgs)) return;
        const tm = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
        if (tm && tm[1]) {
          if (cid && tm[1] !== cid) return;
        } else if (cid !== firstContactId && cid !== 'ta') {
          /* 旧版无联系人 id 的会话只算默认联系人，不混进其他联系人 */
          return;
        }
        const isDm = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
        if (!accountOn(cid, isDm ? 'moments' : 'sms')) return;
        t.msgs.forEach((m, i) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add(isDm ? 'dm' : 'sms', m.at, short(preview(m), 20), (m.id || i) + '');
        });
      });
    } catch (e) {}

    /* 桌面通话记录：在 TA 这边都是你打过来的 */
    try {
      if (activeChatCid === cid) {
        H.homeCalls().forEach((c) => {
          if (!c || !inToday(c.at)) return;
          const missed = !Number(c.sec);
          const detail = (c.mode === 'video' ? '视频通话' : '语音通话') +
            (missed ? '' : ' · ' + H.durText(c.sec));
          add(missed ? 'missed' : 'call', c.at, detail, c.id || '');
        });
      }
    } catch (e) {}

    /* 动态：你发的帖子 + 你在 TA 帖子下的评论 */
    try {
      if (activeChatCid === cid && accountOn(cid, 'moments')) {
        H.moments().forEach((m, mi) => {
          if (!m) return;
          if (!m.by && inToday(m.at)) {
            add('moment', m.at, short(m.text || '一条动态', 20), m.id || ('m' + mi));
          }
          (Array.isArray(m.comments) ? m.comments : []).forEach((c, ci) => {
            if (!c || !c.me || !inToday(c.at)) return;
            add('comment', c.at, short(c.text || '', 20), (m.id || ('m' + mi)) + '-' + ci);
          });
        });
      }
    } catch (e) {}

    /* qchat / vchat / tchat / 音乐私信：你从桌面发过去的消息 */
    try {
      if (accountOn(cid, 'qchat')) {
        const doc = readBoxDoc('yanio.qchat.v1');
        const th = doc && doc.threads && doc.threads[cid];
        (Array.isArray(th && th.msgs) ? th.msgs : []).forEach((m, i) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add('qchat', m.at, short(String(m.text || '[消息]'), 20), m.id || ('q' + i));
        });
      }
    } catch (e) {}
    try {
      if (accountOn(cid, 'vchat')) {
        const doc = readBoxDoc('yanio.vchat.v1');
        const arr = doc && doc.chats && Array.isArray(doc.chats[cid]) ? doc.chats[cid] : [];
        arr.forEach((m, i) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add('vchat', m.at, short(String(m.text || '[消息]'), 20), m.id || ('v' + i));
        });
      }
    } catch (e) {}
    try {
      if (accountOn(cid, 'tchat')) {
        const doc = readBoxDoc('yanio.tchat.v1');
        const arr = doc && doc.chats && doc.chats[cid] && Array.isArray(doc.chats[cid].messages) ? doc.chats[cid].messages : [];
        arr.forEach((m, i) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add('tchat', m.at, short(String(m.text || '[消息]'), 20), m.id || ('t' + i));
        });
      }
    } catch (e) {}
    try {
      if (accountOn(cid, 'music')) {
        const doc = readBoxDoc('yanio.music.v1');
        const arr = doc && doc.dms && doc.dms[cid] && Array.isArray(doc.dms[cid].messages) ? doc.dms[cid].messages : [];
        arr.forEach((m, i) => {
          if (!m || m.from !== 'me' || !inToday(m.at)) return;
          add('music', m.at, short(String(m.text || '[消息]'), 20), m.id || ('mu' + i));
        });
      }
    } catch (e) {}

    /* 偷看手机被察觉 */
    try {
      if (d && d.caught && d.caught.day === today && inToday(d.caught.at)) {
        add('caught', d.caught.at, '手机被人动过', 'caught-' + (d.caught.n || 1));
      }
    } catch (e) {}

    events.sort((a, b) => a.at - b.at);

    /* 静息基线：角色 + 日期做种子，同一天刷新不变 */
    const rnd = U.rand(Heart.seed(cid + '|heart|' + today));
    const slots = Math.round(1440 / SLOT);
    const base = new Array(slots + 1);
    for (let i = 0; i <= slots; i++) {
      const min = i * SLOT;
      const wave = Math.sin(((min - 300) / 1440) * Math.PI * 2) * 4.2 +
        Math.sin(((min - 60) / 720) * Math.PI * 2) * 1.3;
      const rest = 67 + wave + (rnd() * 4 - 2);
      base[i] = Math.max(56, Math.min(84, rest));
    }

    function baseAt(min) {
      const x = Math.max(0, Math.min(1440, min)) / SLOT;
      const i = Math.min(slots - 1, Math.floor(x));
      const f = x - i;
      return base[i] * (1 - f) + base[i + 1] * f;
    }

    /* 事件抬升 + 指数回落（多件事挨着会叠在一起） */
    function valueAt(min) {
      let v = baseAt(min);
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        const em = (ev.at - start) / 60000;
        if (min < em) continue;
        const dMin = min - em;
        if (dMin > ev.tau * 7) continue;
        const peak = Math.max(0, ev.bpm - baseAt(em));
        v += peak * Math.exp(-dMin / ev.tau);
      }
      return Math.min(160, Math.max(50, v));
    }

    /* 曲线只画到今天此刻；事件时间点也单独取样，峰值不会被 5 分钟间隔抹平 */
    const minSet = {};
    for (let m = 0; m <= nowMin; m += SLOT) minSet[Math.round(m)] = 1;
    minSet[Math.round(nowMin)] = 1;
    events.forEach((ev) => {
      const em = (ev.at - start) / 60000;
      if (em >= 0 && em <= nowMin + 0.5) minSet[Math.round(em)] = 1;
    });
    const mins = Object.keys(minSet).map(Number).sort((a, b) => a - b);
    if (!mins.length) mins.push(0);
    if (mins.length === 1) mins.push(Math.max(1, Math.round(nowMin)));
    const points = mins.map((min) => ({ min: min, bpm: Math.round(valueAt(min)) }));

    const curBpm = U.clamp(Math.round(valueAt(nowMin)), 50, 160);
    let peak = curBpm;
    points.forEach((pt) => { if (pt.bpm > peak) peak = pt.bpm; });
    let sum = 0, cnt = 0;
    const lastSlot = Math.max(0, Math.floor(nowMin / SLOT));
    for (let i = 0; i <= lastSlot; i++) { sum += base[i]; cnt++; }
    const resting = Math.round(cnt ? sum / cnt : base[0]);

    return {
      now: now, start: start, today: today, charId: cid, nowMin: nowMin,
      events: events, points: points,
      current: { bpm: curBpm, status: Heart.statusOf(curBpm) },
      resting: resting, peak: peak, count: events.length
    };
  }

  /* ---------------- 渲染 ---------------- */
  function chartSvg(m, scope) {
    scope = scope || 'app';
    const W = 320, HT = 112, PT = 8, PB = 12;
    const x = (min) => (Math.max(0, Math.min(1440, min)) / 1440) * W;
    const y = (bpm) => {
      const v = Math.max(HB_MIN, Math.min(HB_MAX, bpm));
      return PT + (1 - (v - HB_MIN) / (HB_MAX - HB_MIN)) * (HT - PT - PB);
    };
    const line = m.points.map((p, i) => (i ? 'L' : 'M') + x(p.min).toFixed(1) + ' ' + y(p.bpm).toFixed(1)).join(' ');
    const first = m.points[0] || { min: 0, bpm: m.current.bpm };
    const last = m.points[m.points.length - 1] || { min: 0, bpm: m.current.bpm };
    const area = line + ' L' + x(last.min).toFixed(1) + ' ' + HT + ' L' + x(first.min).toFixed(1) + ' ' + HT + ' Z';
    const grad = 'pheart-grad-' + scope;
    const dots = m.events.map((ev) => {
      const em = (ev.at - m.start) / 60000;
      if (em < 0 || em > m.nowMin + 1) return '';
      return '<circle cx="' + x(em).toFixed(1) + '" cy="' + y(ev.bpm).toFixed(1) + '" r="3" fill="' + ev.tone + '" stroke="var(--p-paper)" stroke-width="1.4"></circle>';
    }).join('');
    const nowX = x(m.nowMin).toFixed(1);
    const curY = y(m.current.bpm).toFixed(1);
    return '<svg class="pheart-chart" viewBox="0 0 ' + W + ' ' + HT + '" preserveAspectRatio="none" role="img" aria-label="今日心率曲线，当前 ' + m.current.bpm + ' BPM">' +
      '<defs><linearGradient id="' + grad + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#c06f6a" stop-opacity=".24"/>' +
        '<stop offset="1" stop-color="#c06f6a" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#' + grad + ')"/>' +
      '<path d="' + line + '" fill="none" stroke="#c06f6a" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
      dots +
      '<line x1="' + nowX + '" y1="' + PT + '" x2="' + nowX + '" y2="' + (HT - PB) + '" stroke="currentColor" stroke-opacity=".18" stroke-dasharray="2 3"/>' +
      '<circle cx="' + nowX + '" cy="' + curY + '" r="3.6" fill="var(--p-paper)" stroke="#c06f6a" stroke-width="2"/>' +
      '</svg>';
  }

  function axisHtml() {
    return '<div class="pheart-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>';
  }

  function heroHtml(m, compact) {
    const beat = beatSec(m.current.bpm);
    if (compact) {
      return '<div class="pheart-now pheart-now-sm">' +
        '<span class="pheart-heart" style="--beat:' + beat + '">' + HEART_SVG + '</span>' +
        '<div class="pheart-num"><b>' + m.current.bpm + '</b><i>BPM</i></div>' +
        '<div class="pheart-now-side">' +
          '<span class="pheart-status">' + esc(m.current.status) + '</span>' +
          '<span class="pheart-rest">静息 ' + m.resting + ' · 峰值 ' + m.peak + '</span>' +
        '</div>' +
      '</div>';
    }
    return '<div class="pheart-now">' +
      '<span class="pheart-heart" style="--beat:' + beat + '">' + HEART_SVG + '</span>' +
      '<div class="pheart-num"><b>' + m.current.bpm + '</b><i>BPM</i></div>' +
      '<div class="pheart-status">' + esc(m.current.status) + '</div>' +
    '</div>';
  }

  function eventsHtml(m, limit) {
    const list = m.events.slice().sort((a, b) => b.at - a.at).slice(0, limit || 24);
    if (!list.length) {
      return '<div class="pheart-empty"><b>今天还很安静</b>' +
        '<span>你给 TA 发消息、打电话或发动态，这里会记下 TA 的心跳变化。</span></div>';
    }
    return '<div class="pheart-ev-list">' + list.map((ev) =>
      '<div class="pheart-ev">' +
        '<span class="pheart-ev-ico" style="color:' + ev.tone + ';background:color-mix(in srgb,' + ev.tone + ' 13%,transparent)">' + A.icon(ev.ico) + '</span>' +
        '<div class="pheart-ev-main"><b>' + esc(ev.label) + '</b>' +
          '<span>' + esc((ev.detail ? ev.detail + ' · ' : '') + ev.status) + '</span></div>' +
        '<div class="pheart-ev-side"><time>' + U.hm(ev.at) + '</time>' +
          '<em style="color:' + ev.tone + '">' + ev.bpm + '<small> BPM</small></em></div>' +
      '</div>'
    ).join('') + '</div>';
  }

  function appBody(m) {
    const date = new Date();
    const dateText = (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日';
    return '<div class="pheart">' +
      '<section class="pheart-card">' +
        '<div class="pheart-card-top"><span>今日心率</span><span>' + dateText + '</span></div>' +
        heroHtml(m) +
        '<div class="pheart-stats">' +
          '<div><span>静息</span><b>' + m.resting + '<small> BPM</small></b></div>' +
          '<div><span>今日峰值</span><b>' + m.peak + '<small> BPM</small></b></div>' +
          '<div><span>互动</span><b>' + m.count + '<small> 次</small></b></div>' +
        '</div>' +
        '<div class="pheart-chart-wrap">' + chartSvg(m, 'app') + axisHtml() + '</div>' +
      '</section>' +
      '<section class="pheart-events">' +
        '<div class="pheart-sec-head"><b>今天的波动</b><em>' + (m.count ? m.count + ' 次' : '平静') + '</em></div>' +
        eventsHtml(m, 24) +
      '</section>' +
      '<p class="app-note">TA 手机里的健康数据，跟着今天的聊天、短信、通话和动态变化。</p>' +
    '</div>';
  }

  function sheetHtml(m) {
    return '<div class="pheart-sheet-card" role="dialog" aria-label="TA 的心率">' +
      '<div class="pheart-sheet-head"><b>TA 的心率</b>' +
        '<button type="button" class="pheart-sheet-x" data-heart-close aria-label="关闭">×</button></div>' +
      '<div class="pheart-sheet-body">' +
        heroHtml(m, true) +
        '<div class="pheart-chart-wrap">' + chartSvg(m, 'sheet') + axisHtml() + '</div>' +
        '<div class="pheart-sec-head"><b>今天的波动</b><em>' + (m.count ? m.count + ' 次' : '平静') + '</em></div>' +
        eventsHtml(m, 3) +
      '</div>' +
      '<div class="pheart-sheet-foot"><button type="button" class="pheart-sheet-open" data-heart-open>打开健康</button></div>' +
    '</div>';
  }

  function lockPillHtml(d) {
    const m = buildModel(d);
    return '<button class="pheart-pill" type="button" data-lock-heart aria-label="TA 的心率 ' + m.current.bpm + ' BPM，' + esc(m.current.status) + '">' +
      '<span class="pheart-pill-ic" style="--beat:' + beatSec(m.current.bpm) + '">' + HEART_SVG + '</span>' +
      '<span class="pheart-pill-bpm"><b>' + m.current.bpm + '</b><i>BPM</i></span>' +
      '<span class="pheart-pill-status">' + esc(m.current.status) + '</span>' +
      '<span class="pheart-pill-chev" aria-hidden="true">›</span>' +
    '</button>';
  }

  Y.phoneApps.register('health', {
    render() {
      const m = buildModel(PD.get());
      return { title: '健康', sub: 'TA 的心率', body: appBody(m) };
    }
  });

  Y.phoneHeart = {
    model: buildModel,
    chart: chartSvg,
    events: eventsHtml,
    lockPill: lockPillHtml,
    sheet: sheetHtml
  };
})();
