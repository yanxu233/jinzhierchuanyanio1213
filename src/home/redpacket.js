/* yanio · 桌面第三页：红包
   - 只读汇总聊天 / qchat / vchat 里的红包记录：我发出的、收到的、联系人的红包；
   - 「全部余额」把当前各功能里能看到的余额收在一页：商城余额、红包往来、
     通话话费、vchat 亲属卡、斗地主欢乐豆、大富翁现金；
   - 不新增存储键，点击记录 / 联系人可看详情或跳回来源应用。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const CHAT_KEY = 'yanio.chat.v1';
  const ARCHIVE_PREFIX = 'yanio.chat.v1.archive.';
  const QCHAT_KEY = 'yanio.qchat.v1';
  const VCHAT_KEY = 'yanio.vchat.v1';
  const CREDIT_KEY = 'yanio.call.credit.v1';
  const DDZ_KEY = 'yanio.ddz.v1';
  const MONOPOLY_KEY = 'yanio.monopoly.v1';
  const GIFT_KEY = 'yanio.gift.v1';

  const SRC_NAME = { chat: '聊天', qchat: 'qchat', vchat: 'vchat' };
  const SRC_APP = { chat: 'chat', qchat: 'qchat', vchat: 'vchat' };
  const TABS = [
    { id: 'all', name: '全部记录' },
    { id: 'out', name: '我发出的' },
    { id: 'in', name: '收到的' },
    { id: 'contacts', name: '联系人红包' },
    { id: 'balance', name: '全部余额' }
  ];

  let rootEl = null;
  let state = { tab: 'all', cid: '', detail: '' };

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function contactsApi() {
    try { return window.Y && window.Y.contacts ? window.Y.contacts : null; } catch (e) { return null; }
  }
  function contactsList() {
    const C = contactsApi();
    try {
      const list = C && typeof C.list === 'function' ? (C.list() || []) : [];
      if (list.length) return list;
    } catch (e) {}
    return [{ id: 'ta', name: '联系人' }];
  }
  function activeCid() {
    const C = contactsApi();
    try { if (C && typeof C.activeId === 'function') return String(C.activeId() || 'ta'); } catch (e) {}
    return 'ta';
  }
  function contactName(id) {
    const C = contactsApi();
    try {
      if (C && typeof C.name === 'function') {
        const n = C.name(id, 'chat');
        if (n) return String(n);
      }
    } catch (e) {}
    const hit = contactsList().filter(function (c) { return String(c.id) === String(id); })[0];
    return hit && hit.name ? String(hit.name) : '联系人';
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtTime(ts) {
    const d = new Date(Number(ts) || 0);
    if (!ts || isNaN(d.getTime())) return '时间未知';
    const now = new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (d.toDateString() === now.toDateString()) return '今天 ' + hm;
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  function money(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return '¥' + v.toFixed(2);
  }
  function fenMoney(n) {
    const v = Math.max(0, Math.round(Number(n) || 0)) / 100;
    return '¥' + v.toFixed(2);
  }

  /* ---------------- 汇总红包记录 ---------------- */
  function addRec(out, r) {
    if (!r || !(Number(r.amount) > 0)) return;
    r.id = r.source + '|' + r.cid + '|' + r.mid;
    out.push(r);
  }
  function collect() {
    const out = [];
    const active = activeCid();
    const seenChatCid = {};
    contactsList().forEach(function (c) {
      if (!c || !c.id) return;
      const cid = String(c.id);
      seenChatCid[cid] = 1;
      const key = cid === active ? CHAT_KEY : (ARCHIVE_PREFIX + cid);
      const doc = readJSON(key);
      if (doc && Array.isArray(doc.messages)) {
        doc.messages.forEach(function (m) {
          if (!m || m.recalled || m.kind !== 'packet' || !m.packet) return;
          const from = m.from === 'me' ? 'me' : (m.from === 'ta' ? 'ta' : '');
          if (!from) return;
          addRec(out, {
            source: 'chat', mid: String(m.id || ''), cid: cid,
            from: from, amount: Number(m.packet.amount) || 0,
            bless: String(m.packet.bless || '恭喜发财，大吉大利').slice(0, 40),
            opened: !!m.packet.opened, openedAt: Number(m.packet.openedAt) || 0,
            at: Number(m.at) || 0, viaPhone: !!m.viaPhone
          });
        });
      }
    });
    /* 当前联系人不在通讯录里也尽量收一份 */
    if (!seenChatCid[active]) {
      const doc = readJSON(CHAT_KEY);
      if (doc && Array.isArray(doc.messages)) {
        doc.messages.forEach(function (m) {
          if (!m || m.recalled || m.kind !== 'packet' || !m.packet) return;
          const from = m.from === 'me' ? 'me' : (m.from === 'ta' ? 'ta' : '');
          if (!from) return;
          addRec(out, {
            source: 'chat', mid: String(m.id || ''), cid: active, from: from,
            amount: Number(m.packet.amount) || 0,
            bless: String(m.packet.bless || '恭喜发财，大吉大利').slice(0, 40),
            opened: !!m.packet.opened, openedAt: Number(m.packet.openedAt) || 0,
            at: Number(m.at) || 0, viaPhone: !!m.viaPhone
          });
        });
      }
    }
    const qdoc = readJSON(QCHAT_KEY);
    if (qdoc && qdoc.threads && typeof qdoc.threads === 'object') {
      Object.keys(qdoc.threads).forEach(function (cid) {
        const th = qdoc.threads[cid];
        if (!th || !Array.isArray(th.msgs)) return;
        th.msgs.forEach(function (m) {
          if (!m || m.recalled || m.kind !== 'packet' || !m.packet) return;
          const from = m.from === 'me' ? 'me' : (m.from === 'ta' ? 'ta' : '');
          if (!from) return;
          addRec(out, {
            source: 'qchat', mid: String(m.id || ''), cid: String(cid),
            from: from, amount: Number(m.packet.amount) || 0,
            bless: String(m.packet.bless || '恭喜发财，大吉大利').slice(0, 40),
            opened: !!m.packet.opened, openedAt: Number(m.packet.openedAt) || 0,
            at: Number(m.at) || 0
          });
        });
      });
    }
    const vdoc = readJSON(VCHAT_KEY);
    if (vdoc && vdoc.chats && typeof vdoc.chats === 'object') {
      Object.keys(vdoc.chats).forEach(function (cid) {
        const arr = vdoc.chats[cid];
        if (!Array.isArray(arr)) return;
        arr.forEach(function (m) {
          if (!m || m.kind !== 'packet' || !m.packet) return;
          const from = m.from === 'me' ? 'me' : (m.from === 'them' ? 'ta' : '');
          if (!from) return;
          addRec(out, {
            source: 'vchat', mid: String(m.id || ''), cid: String(cid),
            from: from, amount: Number(m.packet.amount) || 0,
            bless: String(m.packet.bless || '恭喜发财').slice(0, 40),
            opened: !!m.packet.opened, openedAt: Number(m.packet.openedAt) || 0,
            at: Number(m.at) || 0, fromCard: !!m.packet.fromCard
          });
        });
      });
    }
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out;
  }
  function summarize(all) {
    let sentSum = 0, sentN = 0, recvSum = 0, recvN = 0, pendingN = 0, pendingSum = 0, outPending = 0, inPending = 0;
    all.forEach(function (r) {
      if (r.from === 'me') {
        sentSum += r.amount; sentN++;
        if (!r.opened) { outPending++; pendingN++; pendingSum += r.amount; }
      } else {
        if (r.opened) { recvSum += r.amount; recvN++; }
        else { inPending++; pendingN++; pendingSum += r.amount; }
      }
    });
    return { sentSum: sentSum, sentN: sentN, recvSum: recvSum, recvN: recvN, pendingN: pendingN, pendingSum: pendingSum, outPending: outPending, inPending: inPending };
  }
  function statusOf(r) {
    if (r.from === 'me') return r.opened ? { text: '已领取', cls: 'done' } : { text: '待领取', cls: 'wait' };
    return r.opened ? { text: '已收下', cls: 'done' } : { text: '待拆开', cls: 'wait' };
  }

  /* ---------------- 全部余额读取 ---------------- */
  function giftWalletFen() {
    const d = readJSON(GIFT_KEY);
    if (d && d.wallet && d.wallet.me != null && isFinite(Number(d.wallet.me))) {
      return Math.max(0, Math.round(Number(d.wallet.me)));
    }
    return 52000;
  }
  function creditOf(cid) {
    const raw = readJSON(CREDIT_KEY) || {};
    const bucket = cid === 'ta' ? raw : ((raw.byContact && raw.byContact[cid]) || {});
    return {
      me: isFinite(Number(bucket.me)) ? Math.max(0, Math.round(Number(bucket.me))) : 52000,
      ta: isFinite(Number(bucket.ta)) ? Math.max(0, Math.round(Number(bucket.ta))) : 52000
    };
  }
  function familyCards() {
    const v = readJSON(VCHAT_KEY) || {};
    const cards = v.cards && typeof v.cards === 'object' ? v.cards : {};
    const out = [];
    Object.keys(cards).forEach(function (cid) {
      const c = cards[cid];
      if (!c || typeof c !== 'object') return;
      const limit = Math.max(0, Number(c.limit) || 0);
      const used = Math.max(0, Number(c.used) || 0);
      if (!(limit > 0)) return;
      out.push({ cid: cid, limit: limit, used: used, remain: Math.max(0, limit - used), pending: c.state !== 'active' });
    });
    return out;
  }
  function ddzBeans() {
    const d = readJSON(DDZ_KEY);
    const st = d && d.stats && typeof d.stats === 'object' ? d.stats : {};
    return st.beans == null ? 1000 : Math.max(0, Math.round(Number(st.beans) || 0));
  }
  function monopolyCash() {
    const d = readJSON(MONOPOLY_KEY);
    const g = d && d.room && d.room.game;
    if (!g || !Array.isArray(g.players)) return null;
    const me = g.players.filter(function (p) { return p && p.isUser; })[0];
    return me ? Math.max(0, Number(me.cash) || 0) : null;
  }

  /* ---------------- 渲染 ---------------- */
  function rowHtml(r) {
    const st = statusOf(r);
    const mine = r.from === 'me';
    const who = mine ? ('我 → ' + contactName(r.cid)) : (contactName(r.cid) + ' → 我');
    return '<button type="button" class="rpk-row" data-rpk-open="' + esc(r.id) + '">' +
      '<span class="rpk-art ' + (mine ? 'out' : 'in') + '" aria-hidden="true">' + (mine ? '发' : '收') + '</span>' +
      '<span class="rpk-main"><b>' + esc(who) + '</b><em>' + esc(r.bless) + '</em>' +
        '<span class="rpk-meta"><i class="rpk-src">' + esc(SRC_NAME[r.source] || r.source) + (r.fromCard ? ' · 亲属卡' : '') + '</i><time>' + esc(fmtTime(r.at)) + '</time></span></span>' +
      '<span class="rpk-amt"><b>' + esc(money(r.amount)) + '</b><em class="rpk-pill ' + st.cls + '">' + st.text + '</em></span>' +
    '</button>';
  }
  function balanceHtml(all, sum) {
    const cards = familyCards();
    const cash = monopolyCash();
    let html = '<section class="rpk-bal">' +
      '<div class="rpk-bal-card rpk-bal-hero"><div class="rpk-bal-head"><b>商城余额</b><em>商城</em></div>' +
        '<div class="rpk-bal-big">' + esc(fenMoney(giftWalletFen())) + '</div>' +
        '<p class="rpk-bal-note">商城里可用来给联系人挑小礼物，余额不足可在那里充值。</p></div>' +
      '<div class="rpk-bal-card"><div class="rpk-bal-head"><b>红包往来</b><em>本机记录</em></div>' +
        '<div class="rpk-kv"><span>我发出的红包</span><b>' + esc(money(sum.sentSum)) + ' · ' + sum.sentN + ' 个</b></div>' +
        '<div class="rpk-kv"><span>已收到的红包</span><b>' + esc(money(sum.recvSum)) + ' · ' + sum.recvN + ' 个</b></div>' +
        '<div class="rpk-kv"><span>待领取 / 待拆开</span><b>' + sum.pendingN + ' 个 · ' + esc(money(sum.pendingSum)) + '</b></div></div>' +
      '<div class="rpk-bal-card"><div class="rpk-bal-head"><b>通话话费</b><em>模拟话费</em></div>';
    contactsList().forEach(function (c) {
      const cr = creditOf(String(c.id));
      html += '<div class="rpk-kv"><span>' + esc(contactName(String(c.id))) + ' 的话费</span><b>我 ' + esc(fenMoney(cr.me)) + ' · TA ' + esc(fenMoney(cr.ta)) + '</b></div>';
    });
    html += '</div>';
    html += '<div class="rpk-bal-card"><div class="rpk-bal-head"><b>vchat 亲属卡</b><em>可用额度</em></div>';
    if (!cards.length) html += '<div class="rpk-kv"><span>亲属卡</span><b>还没有绑定</b></div>';
    else cards.forEach(function (c) {
      html += '<div class="rpk-kv"><span>' + esc(contactName(c.cid)) + (c.pending ? ' · 待领取' : '') + '</span><b>剩余 ' + esc(money(c.remain)) + ' / ' + esc(money(c.limit)) + '</b></div>';
    });
    html += '</div>';
    html += '<div class="rpk-bal-card"><div class="rpk-bal-head"><b>其它余额</b><em>各功能</em></div>' +
      '<div class="rpk-kv"><span>斗地主欢乐豆</span><b>' + ddzBeans() + ' 豆</b></div>' +
      '<div class="rpk-kv"><span>大富翁现金' + (cash == null ? '' : ' · 进行中') + '</span><b>' + (cash == null ? '当前没有对局' : esc(money(cash))) + '</b></div></div>';
    html += '</section>';
    return html;
  }
  function contactsHtml(all) {
    const rowsById = {};
    all.forEach(function (r) {
      const k = String(r.cid);
      if (!rowsById[k]) rowsById[k] = { out: [], in: [] };
      rowsById[k][r.from === 'me' ? 'out' : 'in'].push(r);
    });
    const ids = {};
    contactsList().forEach(function (c) { if (c && c.id) ids[String(c.id)] = 1; });
    Object.keys(rowsById).forEach(function (k) { ids[k] = 1; });
    const cards = Object.keys(ids).map(function (cid) {
      const b = rowsById[cid] || { out: [], in: [] };
      const outSum = b.out.reduce(function (s, r) { return s + r.amount; }, 0);
      const inSum = b.in.reduce(function (s, r) { return s + r.amount; }, 0);
      const waitIn = b.in.filter(function (r) { return !r.opened; }).length;
      if (!b.out.length && !b.in.length) return '';
      return '<button type="button" class="rpk-cc' + (state.cid === cid ? ' on' : '') + '" data-rpk-cid="' + esc(cid) + '">' +
        '<span class="rpk-cc-main"><b>' + esc(contactName(cid)) + '</b>' +
          '<em>我发给 TA：' + b.out.length + ' 个 · ' + esc(money(outSum)) + (b.out.length && b.out.some(function (r) { return !r.opened; }) ? ' · 待领取' : '') + '</em>' +
          '<em>TA 发给我：' + b.in.length + ' 个 · ' + esc(money(inSum)) + (waitIn ? ' · ' + waitIn + ' 个待拆' : '') + '</em></span>' +
        '<span class="rpk-cc-go">查看 ›</span>' +
      '</button>';
    }).join('');
    return '<div class="rpk-cc-list">' + (cards || '<div class="rpk-empty"><b>还没有联系人的红包</b><span>收到或发出红包后会在这里按联系人归类。</span></div>') + '</div>';
  }
  function paint() {
    if (!rootEl) return;
    const all = collect();
    const sum = summarize(all);
    const byId = {};
    all.forEach(function (r) { byId[r.id] = r; });

    if (state.detail) {
      const r = byId[state.detail];
      if (!r) { state.detail = ''; }
      else {
        const st = statusOf(r);
        const mine = r.from === 'me';
        rootEl.innerHTML = '<div class="rpk-app">' +
          '<button type="button" class="rpk-back" data-rpk-back>‹ 返回红包</button>' +
          '<div class="rpk-detail">' +
            '<span class="rpk-d-art ' + (mine ? 'out' : 'in') + '" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-redpacket"/></svg></span>' +
            '<b class="rpk-d-title">' + (mine ? ('我发给 ' + esc(contactName(r.cid)) + ' 的红包') : (esc(contactName(r.cid)) + ' 发来的红包')) + '</b>' +
            '<div class="rpk-d-amt">' + esc(money(r.amount)) + '</div>' +
            '<p class="rpk-d-bless">' + esc(r.bless) + '</p>' +
            '<div class="rpk-d-status ' + st.cls + '">' + st.text + '</div>' +
            '<div class="rpk-d-rows">' +
              '<div><span>来源</span><b>' + esc(SRC_NAME[r.source] || r.source) + (r.fromCard ? ' · 亲属卡支付' : '') + '</b></div>' +
              '<div><span>联系人</span><b>' + esc(contactName(r.cid)) + '</b></div>' +
              '<div><span>时间</span><b>' + esc(fmtTime(r.at)) + '</b></div>' +
            '</div>' +
            '<button type="button" class="rpk-d-go" data-rpk-go="' + esc(r.id) + '">去' + esc(SRC_NAME[r.source] || '来源') + '看看</button>' +
          '</div></div>';
        return;
      }
    }

    let body = '';
    let list = all;
    if (state.tab === 'out') list = all.filter(function (r) { return r.from === 'me'; });
    else if (state.tab === 'in') list = all.filter(function (r) { return r.from !== 'me'; });
    else if (state.cid) list = all.filter(function (r) { return String(r.cid) === String(state.cid); });

    if (state.tab === 'balance') {
      body = balanceHtml(all, sum);
    } else if (state.tab === 'contacts') {
      body = contactsHtml(all);
    } else {
      const filterBar = state.cid
        ? '<div class="rpk-filter"><span>只看 ' + esc(contactName(state.cid)) + ' 的红包</span><button type="button" data-rpk-clearcid>看全部联系人</button></div>'
        : '';
      body = filterBar + (list.length
        ? '<div class="rpk-list">' + list.map(rowHtml).join('') + '</div>'
        : '<div class="rpk-empty"><b>' + (state.tab === 'in' ? '还没收到红包' : state.tab === 'out' ? '还没发出红包' : '还没有红包记录') + '</b><span>在聊天、qchat 或 vchat 里发 / 收红包后，记录会自动汇总在这里。</span></div>');
    }

    rootEl.innerHTML = '<div class="rpk-app">' +
      H.hero('RED PACKET · 红包', '红包', '汇总聊天、qchat 与 vchat 里发出的红包和收到的红包，也能一页查看全部余额。') +
      '<div class="rpk-sum">' +
        '<div class="rpk-stat"><span>我发出的</span><b>' + esc(money(sum.sentSum)) + '</b><em>' + sum.sentN + ' 个</em></div>' +
        '<div class="rpk-stat"><span>收到的</span><b>' + esc(money(sum.recvSum)) + '</b><em>' + sum.recvN + ' 个</em></div>' +
        '<div class="rpk-stat"><span>待领取 / 待拆</span><b>' + sum.pendingN + '</b><em>' + esc(money(sum.pendingSum)) + '</em></div>' +
      '</div>' +
      '<div class="rpk-tabs" role="group" aria-label="红包分类">' +
        TABS.map(function (t) {
          return '<button type="button" class="rpk-tab' + (state.tab === t.id ? ' on' : '') + '" data-rpk-tab="' + t.id + '" aria-pressed="' + (state.tab === t.id ? 'true' : 'false') + '">' + t.name + '</button>';
        }).join('') +
      '</div>' +
      '<div class="rpk-body">' + body + '</div>' +
    '</div>';
  }

  function build(root) {
    state = { tab: 'all', cid: '', detail: '' };
    root.innerHTML = '<div class="rpk-app"></div>';
    rootEl = root.querySelector('.rpk-app');
    paint();
    root.onclick = function (e) {
      const t = e.target.closest ? e.target.closest('[data-rpk-back],[data-rpk-tab],[data-rpk-open],[data-rpk-cid],[data-rpk-clearcid],[data-rpk-go]') : null;
      if (!t) return;
      if (t.hasAttribute('data-rpk-back')) { state.detail = ''; paint(); return; }
      const tab = t.getAttribute('data-rpk-tab');
      if (tab) {
        state.tab = tab;
        if (tab !== 'contacts') state.cid = '';
        paint();
        return;
      }
      const cid = t.getAttribute('data-rpk-cid');
      if (cid) {
        state.tab = 'all'; state.cid = cid; state.detail = '';
        paint();
        return;
      }
      if (t.hasAttribute('data-rpk-clearcid')) { state.cid = ''; paint(); return; }
      const open = t.getAttribute('data-rpk-open');
      if (open) { state.detail = open; paint(); try { H.panelBody.scrollTop = 0; } catch (err) {} return; }
      const go = t.getAttribute('data-rpk-go');
      if (go) {
        const r = collect().filter(function (x) { return x.id === go; })[0];
        if (!r) return;
        const app = SRC_APP[r.source];
        if (!app) return;
        if (r.source === 'chat') {
          try {
            if (window.Y && Y.contacts && typeof Y.contacts.switchTo === 'function' && String(Y.contacts.activeId()) !== String(r.cid)) {
              Y.contacts.switchTo(r.cid);
            }
          } catch (err) {}
        }
        if (H.openApp) H.openApp(app);
      }
    };
  }

  function refresh() {
    if (H.current !== 'redpacket' || !H.panel || H.panel.hidden) return;
    if (!rootEl || !rootEl.isConnected) return;
    const sc = H.panelBody ? H.panelBody.scrollTop : 0;
    paint();
    if (H.panelBody) H.panelBody.scrollTop = sc;
  }
  let timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = 0; refresh(); }, 120);
  }
  ['yanio:contact-message', 'yanio:contacts-changed', 'yanio:apps-changed'].forEach(function (ev) {
    window.addEventListener(ev, schedule);
  });
  window.addEventListener('yanio-state-write', function (e) {
    const k = e && e.detail && e.detail.key;
    if (!k || k === CHAT_KEY || k.indexOf(ARCHIVE_PREFIX) === 0 || k === QCHAT_KEY || k === VCHAT_KEY ||
      k === CREDIT_KEY || k === DDZ_KEY || k === MONOPOLY_KEY || k === GIFT_KEY) schedule();
  });
  window.addEventListener('storage', function (e) {
    const k = e && e.key ? String(e.key) : '';
    if (!k || k === CHAT_KEY || k.indexOf(ARCHIVE_PREFIX) === 0 || k === QCHAT_KEY || k === VCHAT_KEY ||
      k === CREDIT_KEY || k === DDZ_KEY || k === MONOPOLY_KEY || k === GIFT_KEY) schedule();
  });

  H.register('redpacket', { title: '红包', build: build });
})();
