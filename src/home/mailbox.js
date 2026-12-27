/* yanio · 桌面：信箱
   参考 mochi 的信箱，按 yanio 纸白信笺重新设计：
   收件 / 寄出 / 星标，多联系人各自一份信箱，写信可选信纸，
   寄出后 TA 会按字卡库慢慢回一封；不接 AI、不读写站内聊天。
   数据存 yanio.mailbox.v1（byContact.<charId>，多联系人独立）。 */
(function () {
  "use strict";
  const H = (typeof window !== 'undefined' && window.Home) || null;
  const esc = H && typeof H.esc === 'function' ? H.esc : function (v) { return String(v == null ? '' : v); };
  const uid = H && typeof H.uid === 'function' ? H.uid : function (p) { return (p || 'ml') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  const Y = (typeof window !== 'undefined' && window.Y) || {};
  const KEY = 'yanio.mailbox.v1';
  const REPLY_MIN = 6000, REPLY_MAX = 12000;

  const PAPERS = [
    { id: 'ivory', name: '纸白' },
    { id: 'mist', name: '晨雾' },
    { id: 'rose', name: '暮粉' },
    { id: 'night', name: '夜墨' }
  ];
  const CARD_FALLBACK = [
    '见字如面。', '信里的每句话我都读完了。', '今天也记得好好吃饭。',
    '等下一次再慢慢写给你。', '想你的时候，就把信拿出来看一遍。',
    '最近天气变了，出门记得添件衣服。', '不用急着回信，我一直在。'
  ];
  const GREET = ['展信佳。', '信收到了。', '见字如面。', '读完了，想了很久才提笔。', '收到你的信，今天忽然就慢下来了。'];

  function activeCid() {
    try { if (Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function contactList() {
    try { return (Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function contactName(cid) {
    try {
      if (Y.contacts && Y.contacts.contactName) return Y.contacts.contactName(cid) || '联系人';
      if (Y.contacts && Y.contacts.name) return Y.contacts.name(cid, 'sms') || '联系人';
    } catch (e) {}
    return '联系人';
  }
  function contactAvatar(cid) {
    try { if (Y.contacts && Y.contacts.avatarSrc) return Y.contacts.avatarSrc(cid) || ''; } catch (e) {}
    return '';
  }
  function myName() {
    try {
      if (H.identity && H.identity.get) {
        const v = H.identity.get('sms');
        if (v && v.me) return String(v.me);
      }
    } catch (e) {}
    return '我';
  }
  function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateLabel(ts) {
    const d = new Date(Number(ts) || Date.now());
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return '今天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    const y = new Date(now.getTime() - 86400000);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  /* ---------------- 数据 ---------------- */
  function readDoc() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') raw = { v: 1, byContact: {} };
    if (!raw.byContact || typeof raw.byContact !== 'object') raw.byContact = {};
    return raw;
  }
  function saveDoc(doc) {
    try {
      localStorage.setItem(KEY, JSON.stringify(doc));
      try { window.dispatchEvent(new CustomEvent('yanio-state-write', { detail: { key: KEY } })); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  function boxOf(doc, cid) {
    let b = doc.byContact[cid];
    if (!b || typeof b !== 'object') b = doc.byContact[cid] = { letters: [], draft: null, seeded: false };
    if (!Array.isArray(b.letters)) b.letters = [];
    b.letters = b.letters.filter(function (x) { return x && typeof x === 'object' && x.id; });
    if (b.draft && typeof b.draft !== 'object') b.draft = null;
    return b;
  }
  function seedBox(doc, cid) {
    const b = boxOf(doc, cid);
    if (b.seeded) return false;
    b.seeded = true;
    if (!b.letters.length) {
      const name = contactName(cid);
      b.letters.push({
        id: uid('ml'),
        from: 'contact',
        title: '见字如面',
        body: '第一次把话写进信里。\n\n这里没有已读，也不催你回。想到了就写一封，我会慢慢回。\n\n——' + name,
        at: Date.now() - 2 * 60000,
        paper: 'ivory',
        read: false,
        fav: false,
        replyTo: ''
      });
      saveDoc(doc);
      return true;
    }
    saveDoc(doc);
    return false;
  }
  function replyPaths(keyword) {
    const paths = [];
    const t = String(keyword || '');
    if (/晚安|睡/.test(t)) paths.push('reply.晚安');
    else if (/早/.test(t)) paths.push('reply.早安');
    else if (/吃|饭/.test(t)) paths.push('reply.吃饭');
    else if (/累|忙|辛苦/.test(t)) paths.push('reply.累了');
    else if (/想你|想我|想念/.test(t)) paths.push('reply.想你');
    else if (/天气|雨|雪|降温|冷/.test(t)) paths.push('reply.天气');
    else if (/照片|图/.test(t)) paths.push('reply.照片');
    else if (/谢谢|感谢/.test(t)) paths.push('reply.感谢');
    paths.push('import.主字卡', 'reply.通用', 'reply.导入');
    return paths;
  }
  function cardsFor(cid, keyword) {
    const M = typeof window !== 'undefined' && window.Y && window.Y.materials;
    if (!M || typeof M.pool !== 'function') return [];
    const paths = replyPaths(keyword);
    for (let i = 0; i < paths.length; i++) {
      let list = [];
      try {
        if (M.invalidate) M.invalidate();
        list = M.pool(cid, paths[i]) || [];
      } catch (e) { list = []; }
      const out = [];
      list.forEach(function (x) {
        if (!x || x.src) return;
        if (x.kind === 'voice' || x.media === '语音') return;
        const txt = String(x.text || x.title || x.name || '').trim();
        if (txt && txt.length <= 180) out.push(txt);
      });
      if (out.length) return out;
    }
    return [];
  }
  function makeReplyBody(cid, orig, opts) {
    opts = opts || {};
    const rnd = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const pickFrom = function (arr) { return arr[Math.floor(rnd() * arr.length)]; };
    const pool = Array.isArray(opts.pool) ? opts.pool : cardsFor(cid, (orig && orig.title || '') + ' ' + (orig && orig.body || ''));
    const lines = [];
    const used = {};
    const source = pool.length ? pool.slice() : CARD_FALLBACK.slice();
    for (let i = 0; i < source.length && lines.length < 2; i++) {
      const t = pickFrom(source);
      if (!t || used[t]) continue;
      used[t] = 1;
      lines.push(String(t).trim());
    }
    if (!lines.length) lines.push(pickFrom(CARD_FALLBACK));
    const greet = pickFrom(GREET);
    const name = opts.name != null ? String(opts.name) : contactName(cid);
    return greet + '\n\n' + lines.join('\n') + '\n\n——' + name;
  }
  function makeReply(doc, cid, orig) {
    const b = boxOf(doc, cid);
    const letter = {
      id: uid('ml'),
      from: 'contact',
      title: '回信 · ' + (String(orig.title || '').trim() || '无题'),
      body: makeReplyBody(cid, orig),
      at: Date.now(),
      paper: orig.paper || 'ivory',
      read: false,
      fav: false,
      replyTo: orig.id
    };
    b.letters.push(letter);
    orig.replied = true;
    orig.replyId = letter.id;
    orig.repliedAt = letter.at;
    orig.replyDue = 0;
    saveDoc(doc);
    return letter;
  }
  function processDue(doc) {
    let changed = false;
    const now = Date.now();
    Object.keys(doc.byContact).forEach(function (cid) {
      const b = boxOf(doc, cid);
      b.letters.forEach(function (l) {
        if (!l || l.from !== 'me' || l.replied) return;
        const due = Number(l.replyDue) || 0;
        if (!due || due > now) return;
        makeReply(doc, cid, l);
        changed = true;
      });
    });
    return changed;
  }
  function nextDueAt(doc) {
    let due = 0;
    Object.keys((doc && doc.byContact) || {}).forEach(function (k) {
      const b = doc.byContact[k];
      if (!b || !Array.isArray(b.letters)) return;
      b.letters.forEach(function (l) {
        if (!l || l.from !== 'me' || l.replied) return;
        const t = Number(l.replyDue) || 0;
        if (t > 0 && (!due || t < due)) due = t;
      });
    });
    return due;
  }
  const MailboxCore = {
    KEY: KEY, REPLY_MIN: REPLY_MIN, REPLY_MAX: REPLY_MAX, PAPERS: PAPERS,
    replyPaths: replyPaths, boxOf: boxOf, nextDueAt: nextDueAt,
    makeReplyBody: makeReplyBody, makeReply: makeReply, processDue: processDue
  };
  if (typeof module === 'object' && module.exports) module.exports = MailboxCore;
  if (typeof window !== 'undefined') window.MailboxCore = MailboxCore;

  /* ---------------- 视图 ---------------- */
  function build(root) {
    let cid = activeCid();
    const state = {
      view: 'list',
      tab: 'in',
      openId: '',
      paper: 'ivory',
      composeReplyTo: ''
    };
    let draftTimer = 0;
    let dueTimer = 0;
    let rootEl = root;

    function currentBox(doc) { return boxOf(doc || readDoc(), cid); }
    function lettersOf(doc) {
      return boxOf(doc, cid).letters.slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    }
    function findLetter(id) {
      const b = boxOf(readDoc(), cid);
      return b.letters.filter(function (l) { return l.id === id; })[0] || null;
    }

    function flushDraft() {
      if (state.view !== 'compose') return;
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const t = rootEl.querySelector('#mb-title');
      const body = rootEl.querySelector('#mb-body');
      const val = {
        title: String((t && t.value) || '').slice(0, 40),
        body: String((body && body.value) || '').slice(0, 1600),
        paper: state.paper,
        replyTo: state.composeReplyTo || ''
      };
      if (val.title || val.body) b.draft = val;
      else b.draft = null;
      saveDoc(doc);
    }

    function openCompose(replyTo) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const draft = b.draft || {};
      state.view = 'compose';
      state.composeReplyTo = replyTo || '';
      const useDraft = String(draft.replyTo || '') === String(state.composeReplyTo);
      state.paper = (useDraft && draft.paper) || 'ivory';
      state.openId = '';
      let title = useDraft ? (draft.title || '') : '';
      if (replyTo) {
        const orig = findLetter(replyTo);
        if (orig) title = '回信 · ' + (orig.title || '无题');
      }
      paint(true);
      const t = rootEl.querySelector('#mb-title');
      if (t) t.value = title || '';
      const body = rootEl.querySelector('#mb-body');
      if (body) body.value = useDraft ? (draft.body || '') : '';
      updateCounter();
    }

    function updateCounter() {
      const body = rootEl.querySelector('#mb-body');
      const c = rootEl.querySelector('#mb-count');
      if (c) c.textContent = String(body ? body.value.length : 0) + ' / 1600';
    }

    function sendLetter() {
      const t = rootEl.querySelector('#mb-title');
      const body = rootEl.querySelector('#mb-body');
      const title = String((t && t.value) || '').trim().slice(0, 40) || '无题';
      const text = String((body && body.value) || '').trim().slice(0, 1600);
      if (!text) { H.toast && H.toast('先写一点想说的话吧'); if (body) body.focus(); return; }
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const now = Date.now();
      const letter = {
        id: uid('ml'),
        from: 'me',
        title: title,
        body: text,
        at: now,
        paper: state.paper || 'ivory',
        read: true,
        fav: false,
        replyTo: state.composeReplyTo || '',
        replied: false,
        replyDue: now + REPLY_MIN + Math.floor(Math.random() * (REPLY_MAX - REPLY_MIN))
      };
      b.letters.push(letter);
      b.draft = null;
      saveDoc(doc);
      scheduleDue();
      state.view = 'read';
      state.tab = 'out';
      state.openId = letter.id;
      state.composeReplyTo = '';
      paint(true);
      H.toast && H.toast('信已经寄出了');
    }

    function openLetter(id) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      if (l.from === 'contact' && !l.read) {
        l.read = true;
        saveDoc(doc);
      }
      state.view = 'read';
      state.openId = id;
      paint(true);
    }

    function toggleFav(id, on) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      l.fav = !!on;
      saveDoc(doc);
      paint(false);
    }

    function removeLetter(id) {
      const doc = readDoc();
      const b = boxOf(doc, cid);
      const l = b.letters.filter(function (x) { return x.id === id; })[0];
      if (!l) return;
      const run = function () {
        const idx = b.letters.indexOf(l);
        if (idx >= 0) b.letters.splice(idx, 1);
        b.letters.forEach(function (x) {
          if (x.replyId === id) { x.replied = false; x.replyId = ''; x.repliedAt = 0; }
          if (x.replyTo === id) x.replyTo = '';
        });
        saveDoc(doc);
        state.view = 'list';
        state.openId = '';
        paint(true);
        H.toast && H.toast('信已删除');
      };
      if (H.confirm) {
        H.confirm('删除这封信', '删除后不能恢复。', '删除').then(function (ok) { if (ok) run(); });
      } else run();
    }

    function tabCounts(doc) {
      const list = boxOf(doc, cid).letters;
      let inN = 0, outN = 0, favN = 0, unread = 0, pending = 0;
      list.forEach(function (l) {
        if (!l) return;
        if (l.from === 'contact') { inN++; if (!l.read) unread++; }
        else { outN++; if (!l.replied) pending++; }
        if (l.fav) favN++;
      });
      return { inN: inN, outN: outN, favN: favN, unread: unread, pending: pending };
    }

    function contactBar(active) {
      const list = contactList();
      if (list.length < 2) return '';
      return '<div class="mb-contacts" role="group" aria-label="选择信箱联系人">' +
        '<span class="mb-contacts-k">看谁的信箱</span>' +
        list.map(function (c) {
          const nm = contactName(c.id) || c.name || '联系人';
          const doc = readDoc();
          const b = boxOf(doc, c.id);
          const un = b.letters.filter(function (l) { return l && l.from === 'contact' && !l.read; }).length;
          return '<button type="button" class="mb-chip' + (String(c.id) === String(active) ? ' on' : '') +
            '" data-mb-cid="' + esc(c.id) + '">' + esc(nm) + (un ? '<i>' + un + '</i>' : '') + '</button>';
        }).join('') +
      '</div>';
    }

    function avatarHtml(cid2, cls) {
      const src = contactAvatar(cid2);
      const nm = contactName(cid2);
      let ghost = esc(nm.slice(0, 1));
      try {
        if (window.Y && Y.util && typeof Y.util.personIcon === 'function') ghost = Y.util.personIcon('mb-ghost');
      } catch (e) {}
      return '<span class="' + (cls || 'mb-ava') + (src ? ' has-img' : '') + '"' +
        (src ? ' style="background-image:url(\'' + esc(src) + '\')"' : '') + '>' +
        (src ? '' : ghost) + '</span>';
    }

    /* ---------------- 列表视图 ---------------- */
    function listHtml() {
      const doc = readDoc();
      const cnt = tabCounts(doc);
      let list = lettersOf(doc);
      if (state.tab === 'in') list = list.filter(function (l) { return l.from === 'contact'; });
      else if (state.tab === 'out') list = list.filter(function (l) { return l.from === 'me'; });
      else list = list.filter(function (l) { return l.fav; });

      const items = list.length ? list.map(function (l) {
        const mine = l.from === 'me';
        const who = mine ? '寄给 ' + contactName(cid) : contactName(cid);
        const unread = !mine && !l.read;
        return '<button type="button" class="mb-item' + (unread ? ' is-unread' : '') + '" data-mb-open="' + esc(l.id) + '">' +
          '<span class="mb-env' + (mine ? ' out' : '') + '" aria-hidden="true"><i></i></span>' +
          '<span class="mb-item-main">' +
            '<span class="mb-item-top"><b>' + esc(who) + '</b><em>' + esc(dateLabel(l.at)) + '</em></span>' +
            '<span class="mb-item-title">' + esc(l.title || '无题') + '</span>' +
            '<span class="mb-item-prev">' + esc(String(l.body || '').replace(/\s+/g, ' ').trim().slice(0, 64)) + '</span>' +
            '<span class="mb-item-tags">' +
              (unread ? '<i class="mb-tag new">未读</i>' : '') +
              (l.fav ? '<i class="mb-tag fav">★ 星标</i>' : '') +
              (mine ? (l.replied ? '<i class="mb-tag ok">已回信</i>' : '<i class="mb-tag wait">等回信</i>') : '') +
            '</span>' +
          '</span>' +
        '</button>';
      }).join('') : '';

      const emptyText = state.tab === 'in'
        ? '还没有来信。<br>写一封过去，等 TA 慢慢回。'
        : (state.tab === 'out' ? '还没有寄出的信。<br>把想说的话折进信里吧。' : '还没有星标的信。<br>读信时点右上角的星，就能收藏在这里。');

      return '<div class="mb-app">' +
        '<div class="mb-head">' +
          '<div class="mb-head-row">' +
            '<div><span class="mb-kicker">MAILBOX</span><h3>信箱</h3></div>' +
            '<button type="button" class="mb-write" data-mb-compose>写一封信</button>' +
          '</div>' +
          '<p class="mb-sub">把想说的话折进信里，慢一点也没关系。</p>' +
          contactBar(cid) +
        '</div>' +
        '<div class="mb-summary">' +
          '<div class="mb-sum-ava">' + avatarHtml(cid, 'mb-ava') + '</div>' +
          '<div class="mb-sum-main"><b>' + esc(contactName(cid)) + ' 的信箱</b>' +
            '<em>' + (cnt.unread ? '有 ' + cnt.unread + ' 封未读来信' : (cnt.pending ? '有 ' + cnt.pending + ' 封信在路上' : '信都读完了，安安静静的')) + '</em></div>' +
          '<span class="mb-sum-mark" aria-hidden="true">✉</span>' +
        '</div>' +
        '<div class="mb-tabs" role="tablist" aria-label="信箱分类">' +
          '<button type="button" class="' + (state.tab === 'in' ? 'on' : '') + '" data-mb-tab="in">收件' + (cnt.inN ? '<em>' + cnt.inN + '</em>' : '') + '</button>' +
          '<button type="button" class="' + (state.tab === 'out' ? 'on' : '') + '" data-mb-tab="out">寄出' + (cnt.outN ? '<em>' + cnt.outN + '</em>' : '') + '</button>' +
          '<button type="button" class="' + (state.tab === 'fav' ? 'on' : '') + '" data-mb-tab="fav">星标' + (cnt.favN ? '<em>' + cnt.favN + '</em>' : '') + '</button>' +
        '</div>' +
        '<div class="mb-list">' + (items || '<div class="mb-empty"><span class="mb-empty-ico">✉</span><b>信箱里空空的</b><em>' + emptyText + '</em></div>') + '</div>' +
        '<p class="mb-note">信只存在本机；收件人与回信按当前联系人分开保存，不会写进聊天或短信。</p>' +
      '</div>';
    }

    /* ---------------- 读信视图 ---------------- */
    function readHtml() {
      const l = findLetter(state.openId);
      if (!l) { state.view = 'list'; return listHtml(); }
      const mine = l.from === 'me';
      const paper = PAPERS.some(function (p) { return p.id === l.paper; }) ? l.paper : 'ivory';
      const backLabel = state.tab === 'out' ? '寄出' : (state.tab === 'fav' ? '星标' : '收件');
      let thread = '';
      if (mine) {
        if (l.replied && l.replyId) {
          const r = findLetter(l.replyId);
          if (r) {
            thread = '<div class="mb-reply-card">' +
              '<div class="mb-reply-head"><span class="mb-reply-k">TA 的回信</span><em>' + esc(dateLabel(r.at)) + '</em></div>' +
              '<b class="mb-reply-title">' + esc(r.title || '回信') + '</b>' +
              '<p class="mb-reply-body">' + esc(r.body || '') + '</p>' +
              '<button type="button" class="mb-link" data-mb-jump="' + esc(r.id) + '">展开读这封回信 →</button>' +
            '</div>';
          }
        } else {
          thread = '<div class="mb-waiting">' +
            '<span class="mb-waiting-dot"></span>' +
            '<div><b>信正在路上</b><em>TA 读到后会回一封。等不及的话可以轻轻催一下。</em></div>' +
            '<button type="button" class="mb-mini" data-mb-nudge="' + esc(l.id) + '">让 TA 回信</button>' +
          '</div>';
        }
      }
      return '<div class="mb-app mb-read-app">' +
        '<div class="mb-read-top">' +
          '<button type="button" class="mb-back" data-mb-back>‹ ' + backLabel + '</button>' +
          '<div class="mb-read-acts">' +
            '<button type="button" class="mb-mini' + (l.fav ? ' on' : '') + '" data-mb-fav="' + esc(l.id) + '" data-mb-fav-on="' + (l.fav ? '0' : '1') + '">' + (l.fav ? '★ 已星标' : '☆ 星标') + '</button>' +
            '<button type="button" class="mb-mini danger" data-mb-del="' + esc(l.id) + '">删除</button>' +
          '</div>' +
        '</div>' +
        '<article class="mb-letter paper-' + paper + '">' +
          '<div class="mb-letter-head">' +
            '<span class="mb-letter-from">' + (mine ? '寄信人 · ' + esc(myName()) : '来信 · ' + esc(contactName(cid))) + '</span>' +
            '<span class="mb-stamp" aria-hidden="true"><b>yanio</b><i>邮</i></span>' +
          '</div>' +
          '<div class="mb-letter-to">' + (mine ? '致 · ' + esc(contactName(cid)) : '致 · ' + esc(myName())) + '</div>' +
          '<h4 class="mb-letter-title">' + esc(l.title || '无题') + '</h4>' +
          '<p class="mb-letter-body">' + esc(l.body || '') + '</p>' +
          '<div class="mb-letter-foot"><span>' + esc(dateLabel(l.at)) + '</span><span>' + (mine ? '已寄出' : '已读') + '</span></div>' +
        '</article>' +
        thread +
        '<div class="mb-read-bottom">' +
          '<button type="button" class="mb-btn" data-mb-reply="' + esc(l.id) + '">' + (mine ? '再写一封' : '回信') + '</button>' +
          '<button type="button" class="mb-btn ghost" data-mb-back>回信箱</button>' +
        '</div>' +
      '</div>';
    }

    /* ---------------- 写信视图 ---------------- */
    function composeHtml() {
      const draft = boxOf(readDoc(), cid).draft || {};
      const replyOrig = state.composeReplyTo ? findLetter(state.composeReplyTo) : null;
      /* 草稿只在同一回复对象下恢复，避免给 A 写的半封信突然跑进给 B 的回信里 */
      const useDraft = String(draft.replyTo || '') === String(state.composeReplyTo || '');
      const titleVal = replyOrig ? '回信 · ' + (replyOrig.title || '无题') : (useDraft ? draft.title || '' : '');
      const bodyVal = useDraft ? (draft.body || '') : '';
      const paper = PAPERS.some(function (p) { return p.id === state.paper; }) ? state.paper : 'ivory';
      return '<div class="mb-app mb-compose-app">' +
        '<div class="mb-read-top">' +
          '<button type="button" class="mb-back" data-mb-back>‹ 取消</button>' +
          '<span class="mb-compose-k">写给 ' + esc(contactName(cid)) + '</span>' +
          '<button type="button" class="mb-mini" data-mb-save-draft>存草稿</button>' +
        '</div>' +
        (replyOrig ? '<div class="mb-quote">回复「' + esc(replyOrig.title || '无题') + '」</div>' : '') +
        '<div class="mb-papers" role="group" aria-label="选择信纸">' +
          PAPERS.map(function (p) {
            return '<button type="button" class="mb-paper-pick paper-' + p.id + (p.id === paper ? ' on' : '') + '" data-mb-paper="' + p.id + '"><i></i><span>' + p.name + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="mb-compose paper-' + paper + '">' +
          '<input type="search" id="mb-title" class="mb-title-input" maxlength="40" placeholder="信的主题（可留空）" value="' + esc(titleVal) + '" autocomplete="off">' +
          '<textarea id="mb-body" class="mb-body-input" maxlength="1600" rows="9" placeholder="想对 ' + esc(contactName(cid)) + ' 说些什么…">' + esc(bodyVal) + '</textarea>' +
          '<div class="mb-compose-foot"><span>来自 ' + esc(myName()) + '</span><em id="mb-count">0 / 1600</em></div>' +
        '</div>' +
        '<div class="mb-read-bottom">' +
          '<button type="button" class="mb-btn" data-mb-send>寄出这封信</button>' +
          '<button type="button" class="mb-btn ghost" data-mb-back>再想想</button>' +
        '</div>' +
        '<p class="mb-note">寄出后 TA 会读信并按字卡库回一封，回信会在几秒到十几秒后落到收件箱。</p>' +
      '</div>';
    }

    function render() {
      if (state.view === 'read') return readHtml();
      if (state.view === 'compose') return composeHtml();
      return listHtml();
    }

    function paint(resetScroll) {
      const top = rootEl.scrollTop || 0;
      rootEl.innerHTML = render();
      rootEl.scrollTop = resetScroll ? 0 : top;
      if (state.view === 'compose') {
        const body = rootEl.querySelector('#mb-body');
        if (body) updateCounter();
      }
    }

    /* ---------------- 交互 ---------------- */
    rootEl.onclick = function (e) {
      const t = e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      const cidBtn = t.dataset && t.dataset.mbCid;
      if (cidBtn) {
        flushDraft();
        cid = cidBtn;
        state.view = 'list';
        state.openId = '';
        const doc = readDoc();
        seedBox(doc, cid);
        paint(true);
        return;
      }
      const tab = t.dataset && t.dataset.mbTab;
      if (tab) {
        state.tab = tab;
        state.view = 'list';
        state.openId = '';
        paint(true);
        return;
      }
      if (t.hasAttribute('data-mb-compose')) {
        openCompose('');
        return;
      }
      const open = t.dataset && t.dataset.mbOpen;
      if (open) { openLetter(open); return; }
      if (t.hasAttribute('data-mb-back')) {
        if (state.view === 'compose') flushDraft();
        state.view = 'list';
        state.openId = '';
        paint(true);
        return;
      }
      const jump = t.dataset && t.dataset.mbJump;
      if (jump) { openLetter(jump); return; }
      const fav = t.dataset && t.dataset.mbFav;
      if (fav) { toggleFav(fav, t.dataset.mbFavOn === '1'); return; }
      const del = t.dataset && t.dataset.mbDel;
      if (del) { removeLetter(del); return; }
      const reply = t.dataset && t.dataset.mbReply;
      if (reply) {
        const l = findLetter(reply);
        if (l) openCompose(l.from === 'contact' ? l.id : '');
        return;
      }
      const paper = t.dataset && t.dataset.mbPaper;
      if (paper) {
        state.paper = paper;
        flushDraft();
        const d2 = readDoc();
        const b2 = boxOf(d2, cid);
        if (b2.draft) { b2.draft.paper = paper; saveDoc(d2); }
        const tEl = rootEl.querySelector('#mb-title');
        const bEl = rootEl.querySelector('#mb-body');
        const title = tEl ? tEl.value : '';
        const body = bEl ? bEl.value : '';
        rootEl.innerHTML = render();
        const nt = rootEl.querySelector('#mb-title'), nb = rootEl.querySelector('#mb-body');
        if (nt) nt.value = title;
        if (nb) nb.value = body;
        updateCounter();
        return;
      }
      if (t.hasAttribute('data-mb-save-draft')) {
        flushDraft();
        H.toast && H.toast('草稿已保存');
        return;
      }
      if (t.hasAttribute('data-mb-send')) { sendLetter(); return; }
      const nudge = t.dataset && t.dataset.mbNudge;
      if (nudge) {
        const doc = readDoc();
        const b = boxOf(doc, cid);
        const l = b.letters.filter(function (x) { return x.id === nudge; })[0];
        if (l && !l.replied) {
          l.replyDue = Date.now();
          saveDoc(doc);
          processDue(readDoc());
          scheduleDue();
          paint(false);
          const r = findLetter(l.replyId);
          if (r) { openLetter(r.id); H.toast && H.toast('收到 TA 的回信了'); }
        }
      }
    };

    rootEl.oninput = function (e) {
      if (state.view !== 'compose') return;
      const id = e.target && e.target.id;
      if (id === 'mb-body') updateCounter();
      if (id === 'mb-title' || id === 'mb-body') {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(flushDraft, 350);
      }
    };

    rootEl.onkeydown = function (e) {
      const active = e.target;
      if (state.view === 'compose' && active && active.id === 'mb-title' && e.key === 'Enter') {
        e.preventDefault();
        const body = rootEl.querySelector('#mb-body');
        if (body) body.focus();
      }
    };

    function onStateChange() {
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      scheduleDue();
      if (state.view === 'compose') return;
      /* 别的标签 / 页面改了同一份信箱：简单重画，保持当前视图 */
      paint(false);
    }
    function onStorage(e) {
      if (!rootEl.isConnected) { window.removeEventListener('storage', onStorage); return; }
      if (e && e.key === KEY) onStateChange();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('yanio:contacts-changed', onStateChange);
    const onClose = function () {
      flushDraft();
      clearTimeout(draftTimer);
      clearDueTimer();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('yanio:contacts-changed', onStateChange);
    };
    window.addEventListener('yanio:panel-close', onClose, { once: true });

    function clearDueTimer() {
      if (dueTimer) { clearTimeout(dueTimer); dueTimer = 0; }
    }
    /* 自动处理到点的回信：只按最近一封的 replyDue 挂一次定时器，没有待回信就不跑 */
    function scheduleDue() {
      clearDueTimer();
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const due = nextDueAt(readDoc());
      if (!due) return;
      dueTimer = setTimeout(tickDue, Math.max(200, due - Date.now()));
    }
    function tickDue() {
      dueTimer = 0;
      if (!rootEl.isConnected || H.current !== 'mailbox') return;
      const doc = readDoc();
      const before = boxOf(doc, cid).letters.filter(function (l) { return l.from === 'contact' && !l.read; }).length;
      const changed = processDue(doc);
      if (changed) {
        const after = boxOf(doc, cid).letters.filter(function (l) { return l.from === 'contact' && !l.read; }).length;
        if (after > before) {
          H.toast && H.toast('信箱里有新的回信');
        }
        if (state.view !== 'compose') paint(false);
      }
      scheduleDue();
    }

    /* 初始化：补种子信、补到点回信 */
    const doc0 = readDoc();
    seedBox(doc0, cid);
    processDue(doc0);
    paint(true);
    scheduleDue();
  }

  if (H && typeof window !== 'undefined') H.register('mailbox', { title: '信箱', build: build });
})();
