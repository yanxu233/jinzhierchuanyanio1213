/* yanio · 桌面：日历
   月历 + 按联系人分别保存的纪念日 + 当日回顾。
   纪念日存桌面小组件 widgets.anniv.by.<charId>（旧 widgets.anniv.start 首次迁到当前联系人）；
   当日回顾只读取现有相册 / 动态 / 通话 / 短信 / 当前选中联系人的聊天记录。 */
(function () {
  "use strict";
  const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
  const DAY = 86400000;

  function pad2(n) { return String(n).padStart(2, '0'); }
  function keyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function startOf(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parseKey(k) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
    if (!m) return null;
    const y = +m[1], mo = +m[2], day = +m[3];
    const d = new Date(y, mo - 1, day);
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d;
  }
  function dayRange(k) {
    const d = parseKey(k) || startOf(new Date());
    const a = d.getTime();
    /* 下一天按本地日历 +1 天取零点，不用 a + 24h：夏令时切换日一天可能是 23 / 25 小时 */
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    return { a: a, b: next, d: d };
  }
  function validDay(k) {
    return k >= '2000-01-01' && k <= '2100-12-31';
  }
  function monthInfo(y, m) {
    const first = new Date(y, m, 1);
    return { off: (first.getDay() + 6) % 7, days: new Date(y, m + 1, 0).getDate() };
  }
  function annivMeta(annivKey, now) {
    const d = parseKey(annivKey);
    if (!d) return { together: 0, next100: 0 };
    const base = startOf(now || new Date());
    const together = Math.round((base - startOf(d)) / DAY) + 1;
    const next100 = together > 0 ? Math.max(100, Math.ceil(together / 100) * 100) : 0;
    return { together: together, next100: next100 };
  }
  const CalendarCore = {
    WEEK: WEEK, DAY: DAY, pad2: pad2, keyOf: keyOf, startOf: startOf,
    parseKey: parseKey, dayRange: dayRange, validDay: validDay,
    monthInfo: monthInfo, annivMeta: annivMeta
  };
  if (typeof module === 'object' && module.exports) module.exports = CalendarCore;
  if (typeof window !== 'undefined') window.CalendarCore = CalendarCore;

  const H = (typeof window !== 'undefined' && window.Home) || null;
  if (!H) return;
  const esc = H.esc;
  const pad = H.pad;

  function contactList() {
    const C = window.Y && Y.contacts;
    if (!C || typeof C.list !== 'function') return [];
    try { return C.list() || []; } catch (e) { return []; }
  }
  function activeContactId() {
    const C = window.Y && Y.contacts;
    if (C && typeof C.activeId === 'function') {
      try { const id = C.activeId(); if (id) return String(id); } catch (e) {}
    }
    return 'ta';
  }
  function contactName(id) {
    const C = window.Y && Y.contacts;
    if (C && typeof C.contactName === 'function') {
      try { return C.contactName(id) || '联系人'; } catch (e) {}
    }
    return '联系人';
  }
  function contactAvatar(id) {
    const C = window.Y && Y.contacts;
    if (C && typeof C.avatarSrc === 'function') {
      try { return C.avatarSrc(id) || ''; } catch (e) {}
    }
    return '';
  }
  function resolveCid(cid, list) {
    list = list || contactList();
    if (cid && list.some(function (c) { return c && c.id === cid; })) return cid;
    if (list.length && list[0] && list[0].id) return list[0].id;
    return cid || activeContactId();
  }

  /* 每位联系人各自的纪念日：读写统一走桌面小组件的接口，旧档由 widgets 首次迁移 */
  function annivStart(cid) {
    cid = cid || activeContactId();
    try {
      if (H.widgets && typeof H.widgets.annivStart === 'function') {
        const v = H.widgets.annivStart(cid);
        return validDay(v) ? v : '';
      }
    } catch (e) {}
    const w = (H.S && H.S.widgets) || {};
    const by = w.anniv && w.anniv.by;
    const s = by && by[cid] ? String(by[cid]) : '';
    return validDay(s) ? s : '';
  }
  function saveAnniv(cid, v) {
    cid = cid || activeContactId();
    v = validDay(v) ? v : '';
    try {
      if (H.widgets && typeof H.widgets.setAnniv === 'function') {
        H.widgets.setAnniv(cid, v);
        return;
      }
    } catch (e) {}
    if (!H.S.widgets || typeof H.S.widgets !== 'object') H.S.widgets = {};
    if (!H.S.widgets.anniv || typeof H.S.widgets.anniv !== 'object') H.S.widgets.anniv = {};
    if (!H.S.widgets.anniv.by || typeof H.S.widgets.anniv.by !== 'object') H.S.widgets.anniv.by = {};
    if (v) H.S.widgets.anniv.by[cid] = v;
    else delete H.S.widgets.anniv.by[cid];
    H.save();
    try { if (H.widgets && typeof H.widgets.refresh === 'function') H.widgets.refresh(); } catch (e) {}
  }

  function chatMessages(cid) {
    try {
      const C = window.Y && window.Y.contacts;
      if (C && typeof C.chatDoc === 'function') {
        const d = C.chatDoc(cid);
        /* 有联系人档案接口就不回落 active 的根聊天，避免把当前联系人的消息画到别的名字下 */
        return d && Array.isArray(d.messages) ? d.messages.filter(function (m) { return m && m.kind !== 'call'; }) : [];
      }
    } catch (e) { return []; }
    try {
      if (window.Y && Y.store && typeof Y.store.chat === 'function') {
        const d = Y.store.chat();
        if (d && Array.isArray(d.messages)) return d.messages.filter(function (m) { return m && m.kind !== 'call'; });
      }
    } catch (e) {}
    try {
      const d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return d && Array.isArray(d.messages) ? d.messages.filter(function (m) { return m && m.kind !== 'call'; }) : [];
    } catch (e) { return []; }
  }
  function previewMsg(m) {
    if (!m) return '';
    if (m.kind === 'pic' || m.kind === 'image' || m.kind === 'gif') return '[图片]' + (m.text ? ' ' + m.text : '');
    if (m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if (m.kind === 'voice') return '[语音]';
    if (m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    return String(m.text || '').slice(0, 46);
  }

  /* 当日回顾也只取当前选中联系人的记录：动态按 byId（旧数据归默认联系人）、
     通话按 contactId（旧数据按姓名）、短信 / 私信线程按 sms-<cid> / dm-<cid>；相册照片全站共用无归属 */
  function defaultContactId() {
    const list = contactList();
    const hit = list.filter(function (c) { return c && c.id === 'ta'; })[0] || list[0];
    return hit && hit.id ? String(hit.id) : 'ta';
  }
  function sameName(a, b) {
    a = String(a || '').trim(); b = String(b || '').trim();
    return !!a && !!b && a === b;
  }
  function momentOwnerCid(m) {
    if (!m || !m.by) return '';
    if (m.byId) return String(m.byId);
    return defaultContactId();
  }
  function momentBelongs(m, cid) {
    const owner = momentOwnerCid(m);
    return owner === '' || owner === String(cid);
  }
  function callOwnerCid(c) {
    if (!c) return '';
    if (c.contactId) return String(c.contactId);
    const nm = String(c.name || c.contactName || '').trim();
    if (!nm) return '';
    const list = contactList();
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (x && x.id && sameName(x.name, nm)) return String(x.id);
    }
    return '';
  }
  function threadOwnerCid(t) {
    if (!t) return '';
    const m = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
    if (m) return m[1];
    const nm = String(t.name || '').trim();
    if (!nm) return '';
    const list = contactList();
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (x && x.id && sameName(x.name, nm)) return String(x.id);
    }
    return '';
  }

  function eventsOn(k, allMsgs, cid) {
    const r = dayRange(k);
    const out = [];
    const S = H.S || {};
    const selCid = String(cid || activeContactId());
    const photos = (Array.isArray(S.photos) ? S.photos : []).filter(function (p) {
      const at = Number(p && p.at) || 0;
      return at >= r.a && at < r.b;
    });
    if (photos.length) {
      out.push({
        kind: 'photo', icon: 'photo', title: '相册 · ' + photos.length + ' 张',
        text: photos.slice(0, 3).map(function (p) { return p.cap || '照片'; }).join(' / '),
        at: photos[0].at
      });
    }
    const moments = (Array.isArray(S.moments) ? S.moments : []).filter(function (m) {
      const at = Number(m && m.at) || 0;
      return at >= r.a && at < r.b && momentBelongs(m, selCid);
    });
    if (moments.length) {
      out.push({
        kind: 'moment', icon: 'moment', title: '动态 · ' + moments.length + ' 条',
        text: moments.slice(0, 2).map(function (m) { return String(m.text || (m.shot ? '截图动态' : '动态')).slice(0, 40); }).join(' / '),
        at: moments[0].at
      });
    }
    const calls = (Array.isArray(S.calls) ? S.calls : []).filter(function (c) {
      const at = Number(c && c.at) || 0;
      return at >= r.a && at < r.b && callOwnerCid(c) === selCid;
    });
    if (calls.length) {
      const sec = calls.reduce(function (n, c) { return n + (Number(c.sec) || 0); }, 0);
      out.push({
        kind: 'call', icon: 'call', title: '通话 · ' + calls.length + ' 次',
        text: '共 ' + (sec >= 60 ? Math.round(sec / 60) + ' 分钟' : sec + ' 秒') + ' · 最近 ' + String(calls[0].name || '联系人'),
        at: calls[0].at
      });
    }
    const msgs = (allMsgs || chatMessages()).filter(function (m) {
      const at = Number(m && m.at) || 0;
      return at >= r.a && at < r.b;
    });
    if (msgs.length) {
      const last = msgs[msgs.length - 1];
      out.push({
        kind: 'chat', icon: 'chat', title: '和 ' + contactName(selCid) + ' 聊天 · ' + msgs.length + ' 条',
        text: (last && last.from === 'me' ? '我：' : 'TA：') + previewMsg(last),
        at: last.at
      });
    }
    let smsN = 0;
    (Array.isArray(S.sms) ? S.sms : []).forEach(function (t) {
      if (!t || !Array.isArray(t.msgs)) return;
      if (threadOwnerCid(t) !== selCid) return;
      t.msgs.forEach(function (m) {
        const at = Number(m && m.at) || 0;
        if (at >= r.a && at < r.b) smsN++;
      });
    });
    if (smsN) out.push({ kind: 'sms', icon: 'sms', title: '短信 · ' + smsN + ' 条', text: '这一天收到或发出的短信', at: r.a });
    out.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    return out;
  }

  function eventDots(k, allMsgs, cid) {
    const r = dayRange(k);
    const S = H.S || {};
    const selCid = String(cid || activeContactId());
    let n = 0;
    function has(list) {
      return (Array.isArray(list) ? list : []).some(function (x) { const at = Number(x && x.at) || 0; return at >= r.a && at < r.b; });
    }
    if (has(S.photos)) n++;
    if (has((Array.isArray(S.moments) ? S.moments : []).filter(function (m) { return momentBelongs(m, selCid); }))) n++;
    if (has((Array.isArray(S.calls) ? S.calls : []).filter(function (c) { return callOwnerCid(c) === selCid; }))) n++;
    if (has(allMsgs || chatMessages())) n++;
    let sms = false;
    (Array.isArray(S.sms) ? S.sms : []).forEach(function (t) {
      if (sms || !t || !Array.isArray(t.msgs)) return;
      if (threadOwnerCid(t) !== selCid) return;
      if (t.msgs.some(function (m) { const at = Number(m && m.at) || 0; return at >= r.a && at < r.b; })) sms = true;
    });
    if (sms) n++;
    return n;
  }

  function iconSvg(name) {
    const d = {
      photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.4"/><path d="M5 17l5-5 3 3 2-2 4 4"/>',
      moment: '<path d="M5 4.5 19 19.5M19 4.5 5 19.5"/>',
      call: '<path d="M6.2 3.8l3.1 3.1-1.6 3c1.4 3 3.3 4.9 6.4 6.4l3-1.6 3.1 3.1-2.2 2.8c-6.2.8-12.6-5.6-13.4-11.8z"/>',
      chat: '<path d="M4.5 5.5h15v10h-8l-4 3v-3h-3z"/>',
      sms: '<path d="M4 5.5h16v11H9l-5 4z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (d[name] || d.moment) + '</svg>';
  }

  function build(root) {
    const st = {
      y: new Date().getFullYear(),
      m: new Date().getMonth(),
      selected: keyOf(new Date()),
      editAnniv: false,
      cid: activeContactId()
    };
    let rootEl = root;

    function paint() {
      const top = rootEl.scrollTop || 0;
      const list = contactList();
      st.cid = resolveCid(st.cid, list);
      rootEl.innerHTML = render(chatMessages(st.cid), list);
      rootEl.scrollTop = top;
    }

    function render(allMsgs, list) {
      const now = new Date();
      const todayKey = keyOf(now);
      const cid = st.cid;
      const who = contactName(cid);
      const anniv = annivStart(cid);
      /* 其他联系人的纪念日也在月历上标一个小圈，方便分辨谁是哪天 */
      const otherAnnivs = {};
      (list || []).forEach(function (c) {
        if (!c || !c.id || c.id === cid) return;
        const v = annivStart(c.id);
        if (!v) return;
        (otherAnnivs[v] || (otherAnnivs[v] = [])).push(contactName(c.id));
      });
      const selD = parseKey(st.selected) || startOf(now);
      const selKey = keyOf(selD);
      const am = annivMeta(anniv, now);
      const together = am.together;
      const next100 = am.next100;

      const chips = (list && list.length > 1)
        ? '<div class="cal-contacts" role="group" aria-label="选择联系人">' +
            '<span class="cal-contacts-k">看谁</span>' +
            list.map(function (c) {
              if (!c || !c.id) return '';
              const n = contactName(c.id);
              const av = contactAvatar(c.id);
              const avHtml = av ? '<img src="' + esc(av) + '" alt="">' : '<i>' + esc(String(n || 'TA').slice(0, 1) || 'T') + '</i>';
              const has = annivStart(c.id);
              return '<button type="button" class="cal-chip' + (c.id === cid ? ' on' : '') + '" data-cal-cid="' + esc(c.id) + '">' +
                avHtml + '<span>' + esc(n) + '</span>' + (has ? '<em aria-hidden="true"></em>' : '') + '</button>';
            }).join('') +
          '</div>'
        : '';

      const mi = monthInfo(st.y, st.m);
      const off = mi.off;
      const days = mi.days;
      let cells = '';
      for (let i = 0; i < off; i++) cells += '<i class="cal-pad"></i>';
      for (let d = 1; d <= days; d++) {
        const k = st.y + '-' + pad2(st.m + 1) + '-' + pad2(d);
        const dots = eventDots(k, allMsgs, cid);
        const isToday = k === todayKey;
        const isSel = k === selKey;
        const isAnniv = anniv && k === anniv;
        const otherWho = otherAnnivs[k];
        const annivNote = isAnniv ? '，' + who + '纪念日' : (otherWho ? '，' + otherWho.join('、') + '纪念日' : '');
        cells += '<button type="button" class="cal-day' + (isToday ? ' today' : '') + (isSel ? ' on' : '') + (isAnniv ? ' anniv' : '') + (otherWho ? ' anniv-other' : '') +
          '" data-cal-day="' + k + '" aria-label="' + (st.m + 1) + '月' + d + '日' + (isToday ? '，今天' : '') + esc(annivNote) + '">' +
          '<span>' + d + '</span>' +
          (dots ? '<i class="cal-dots">' + new Array(Math.min(3, dots) + 1).join('•') + '</i>' : '') +
          '</button>';
      }

      const evs = eventsOn(selKey, allMsgs, cid);
      const evHtml = evs.length ? evs.map(function (ev) {
        return '<div class="cal-ev">' +
          '<span class="cal-ev-ic">' + iconSvg(ev.icon) + '</span>' +
          '<span class="cal-ev-main"><b>' + esc(ev.title) + '</b><em>' + esc(ev.text) + '</em></span>' +
          '</div>';
      }).join('') : '<div class="cal-ev-empty">这一天还没有留下记录。<br>聊几句、拍张照，或者发一条动态。</div>';

      const selLabel = (selD.getMonth() + 1) + ' 月 ' + selD.getDate() + ' 日 · ' + ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][selD.getDay()];
      const rel = Math.round((startOf(selD) - startOf(now)) / DAY);

      let annivBlock = '';
      if (anniv && !st.editAnniv) {
        const started = together > 0;
        annivBlock = '<div class="cal-anniv-card">' +
          '<span class="cal-anniv-k">' + esc(who) + ' · 在一起</span>' +
          '<b class="cal-anniv-num">' + (started ? together : (1 - together)) + '<em>' + (started ? '天' : '天后') + '</em></b>' +
          '<span class="cal-anniv-sub">' + esc(anniv) + ' 开始 · ' +
            (started
              ? (next100 > together ? '距 ' + next100 + ' 天还有 ' + (next100 - together) + ' 天' : '刚好 ' + next100 + ' 天')
              : '还没到那一天') +
          '</span>' +
          '<div class="cal-anniv-acts">' +
            '<button type="button" class="cal-btn ghost" data-cal-anniv-edit>改纪念日</button>' +
            '<button type="button" class="cal-btn ghost" data-cal-anniv-clear>清除</button>' +
          '</div>' +
        '</div>';
      } else {
        annivBlock = '<div class="cal-anniv-card is-edit">' +
          '<span class="cal-anniv-k">' + esc(who) + ' · 纪念日</span>' +
          '<b class="cal-anniv-title">' + (anniv ? '改一下和 ' + esc(who) + ' 在一起的那天' : '选和 ' + esc(who) + ' 在一起的那一天') + '</b>' +
          '<span class="cal-anniv-sub">每位联系人的纪念日单独保存；桌面日历卡会显示当前联系人。</span>' +
          '<div class="cal-anniv-form">' +
            '<input type="date" id="cal-anniv-input" value="' + esc(anniv || todayKey) + '" aria-label="' + esc(who) + '的纪念日日期">' +
            '<button type="button" class="cal-btn" data-cal-anniv-save>保存</button>' +
            (st.editAnniv && anniv ? '<button type="button" class="cal-btn ghost" data-cal-anniv-cancel>取消</button>' : '') +
          '</div>' +
        '</div>';
      }

      return '<div class="cal-app">' +
        '<div class="cal-hero"><span class="cal-kicker">CALENDAR</span><h3>日历</h3>' +
          '<p>把和每位联系人在一起的日子、留下的照片和说过的话，放在同一张月历上。</p></div>' +
        chips +
        annivBlock +
        '<div class="cal-card cal-month">' +
          '<div class="cal-month-head">' +
            '<button type="button" class="cal-nav" data-cal-prev aria-label="上个月">‹</button>' +
            '<div class="cal-month-title"><b>' + st.y + ' 年 ' + (st.m + 1) + ' 月</b><em>点日期看当天回顾</em></div>' +
            '<button type="button" class="cal-nav" data-cal-next aria-label="下个月">›</button>' +
          '</div>' +
          '<div class="cal-week">' + WEEK.map(function (w) { return '<i>' + w + '</i>'; }).join('') + '</div>' +
          '<div class="cal-grid">' + cells + '</div>' +
          '<div class="cal-month-foot">' +
            '<span class="cal-dot-key"><i></i> 有记录' + (otherAnnivs && Object.keys(otherAnnivs).length ? ' · 空心点＝其他联系人纪念日' : '') + '</span>' +
            '<button type="button" class="cal-today-btn" data-cal-today>回到今天</button>' +
          '</div>' +
        '</div>' +
        '<div class="cal-card cal-detail">' +
          '<div class="cal-detail-head">' +
            '<div><span class="cal-detail-k">' + esc(who) + ' · 当日回顾</span><b>' + esc(selLabel) + '</b></div>' +
            '<span class="cal-rel">' + (rel === 0 ? '今天' : (rel > 0 ? rel + ' 天后' : (-rel) + ' 天前')) + '</span>' +
          '</div>' +
          evHtml +
        '</div>' +
        '<p class="cal-foot-note">纪念日按联系人分别保存；当日回顾按当前选中联系人过滤聊天、动态、通话与短信（相册照片全站共用），只读现有数据，不会新写一份相册或聊天数据。</p>' +
      '</div>';
    }

    function setMonth(y, m) {
      const d = new Date(y, m, 1);
      st.y = d.getFullYear();
      st.m = d.getMonth();
      paint();
    }
    function pickDay(k) {
      if (!parseKey(k)) return;
      st.selected = k;
      const d = parseKey(k);
      if (d.getFullYear() !== st.y || d.getMonth() !== st.m) { st.y = d.getFullYear(); st.m = d.getMonth(); }
      paint();
    }

    rootEl.onclick = function (e) {
      const t = e.target.closest ? e.target.closest('button,input') : null;
      if (!t) return;
      const chipCid = t.dataset && t.dataset.calCid;
      if (chipCid) {
        if (chipCid !== st.cid) {
          st.cid = chipCid;
          st.editAnniv = false;
          paint();
        }
        return;
      }
      if (t.hasAttribute('data-cal-prev')) {
        const d = new Date(st.y, st.m - 1, 1);
        setMonth(d.getFullYear(), d.getMonth());
        return;
      }
      if (t.hasAttribute('data-cal-next')) {
        const d = new Date(st.y, st.m + 1, 1);
        setMonth(d.getFullYear(), d.getMonth());
        return;
      }
      if (t.hasAttribute('data-cal-today')) {
        const now = new Date();
        st.y = now.getFullYear();
        st.m = now.getMonth();
        st.selected = keyOf(now);
        paint();
        return;
      }
      const day = t.dataset && t.dataset.calDay;
      if (day) { pickDay(day); return; }
      if (t.hasAttribute('data-cal-anniv-edit')) {
        st.editAnniv = true;
        paint();
        return;
      }
      if (t.hasAttribute('data-cal-anniv-cancel')) {
        st.editAnniv = false;
        paint();
        return;
      }
      if (t.hasAttribute('data-cal-anniv-clear')) {
        const who = contactName(st.cid);
        saveAnniv(st.cid, '');
        st.editAnniv = false;
        paint();
        H.toast && H.toast('已清除 ' + who + ' 的纪念日');
        return;
      }
      if (t.hasAttribute('data-cal-anniv-save')) {
        const inp = rootEl.querySelector('#cal-anniv-input');
        const v = String((inp && inp.value) || '').trim();
        if (!validDay(v)) { H.toast && H.toast('请选择有效日期'); return; }
        const who = contactName(st.cid);
        saveAnniv(st.cid, v);
        st.editAnniv = false;
        if (v.slice(0, 7) === (st.y + '-' + pad2(st.m + 1))) {
          const d = parseKey(v);
          if (d) st.selected = v;
        }
        paint();
        H.toast && H.toast('已保存 ' + who + ' 的纪念日');
      }
    };

    paint();
    if (H.widgets && typeof H.widgets.refresh === 'function') {
      /* 面板打开时同步一次桌面小组件，避免别处改过纪念日后显示旧值 */
      try { H.widgets.refresh(); } catch (e) {}
    }
  }

  H.register('calendar', { title: '日历', build: build });
})();
