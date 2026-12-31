/* ============================================================
   yanio · 聊天：输入栏「+」功能面板
   点输入栏右侧加号，在输入框上方弹出功能网格：
   - 添加图片 / 拍一拍 / 红包 / 礼物（表情包走底栏表情键，不在这里重复）
   - 礼物 / 音乐 / 雪迹 / 问心 / 触碰（由桌面父页在当前聊天上弹出快捷面板，直接挑礼物 / 分享歌 / 写雪迹 / 发题卡 / 选触碰动作并发送）
   - 通话：七聊天框统一模拟通话（只发请求给顶层通话层，不接底栏「通话」那套）
   梦角视角保留基础功能；真实预览（?preview=1）不接管加号。
   ============================================================ */
(function () {
  "use strict";
  if (window.YANIO_PREVIEW) return;

  var plusBtn = document.getElementById('plusBtn');
  var app = document.getElementById('app') || document.body;
  if (!plusBtn) return;

  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);

  var ICON_IMAGE = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3" y="4.5" width="18" height="15" rx="3"/>' +
    '<circle cx="8.5" cy="9.5" r="1.4"/>' +
    '<path d="M4.6 16.4 9.4 11.6l3 3 1.9-1.9 4.4 4.4"/></svg>';
  var ICON_PHONE = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M6.8 4.1 9.3 6.6c.3.3.4.8.1 1.2L8.1 9.3c1.1 2 2.6 3.5 4.6 4.6l1.5-1.3c.4-.3.9-.2 1.2.1l2.5 2.5c.4.4.4 1 0 1.4l-1.2 1.1c-.5.4-1.1.5-1.7.4-5.2-.8-9-4.6-9.8-9.8-.1-.6 0-1.2.4-1.7l1.1-1.2c.4-.4 1-.4 1.4-.1Z"/></svg>';
  var ICON_VIDEO = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3.2" y="6.5" width="12.2" height="11" rx="3"/>' +
    '<path d="M15.4 10.6 20.8 7.6v8.8l-5.4-3z"/></svg>';
  var ICON_PACKET = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="6" y="3.5" width="12" height="17" rx="2.6"/>' +
    '<path d="M6.5 7.3c1.9 1.5 3.6 2.3 5.5 2.3s3.6-.8 5.5-2.3"/>' +
    '<circle cx="12" cy="11.4" r="2.1"/></svg>';
  var PK_ICON = ICON_PACKET;
  var ICON_POKE = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/>' +
    '<path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/>' +
    '<path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-2 0-3.5-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>';
  var ICON_GIFT = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="4.2" y="9.2" width="15.6" height="10.6" rx="1.8"/>' +
    '<path d="M3.4 9.2h17.2M12 9.2v10.6"/>' +
    '<path d="M12 9.2C10.2 6 8.8 4.8 7.5 5.5 6.2 6.2 7.4 8.4 12 9.2zM12 9.2c1.8-3.2 3.2-4.4 4.5-3.7 1.3.7.1 2.9-4.5 3.7z"/></svg>';
  var ICON_MUSIC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M9.2 17.4V6.8l8.2-2v10.6"/>' +
    '<ellipse cx="7.4" cy="17.6" rx="2.4" ry="1.9"/>' +
    '<ellipse cx="15.6" cy="15.4" rx="2.4" ry="1.9"/></svg>';
  var ICON_SNOW = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/>' +
    '<path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>';
  var ICON_WENXIN = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/>' +
    '<path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/>' +
    '<circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>';
  var ICON_TOUCH = ICON_POKE;
  var ICON_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z"/></svg>';

  function actHtml(act, icon, label) {
    return '<button class="plus-act" type="button" data-plus-act="' + act + '" aria-label="' + label + '">' +
      '<span class="plus-act-ic">' + icon + '</span>' +
      '<span class="plus-act-lb">' + label + '</span>' +
    '</button>';
  }

  var ICON_VIDEO_MSG = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="2.5" y="5" width="14" height="14" rx="3"/>' +
    '<path d="M16.5 10.2 21 7.6v8.8l-4.5-2.6z"/></svg>';

  var sheet = document.createElement('section');
  sheet.id = 'plusSheet';
  sheet.className = 'plus-sheet' + (POV ? ' single' : '');
  sheet.hidden = true;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', '更多功能');
  sheet.innerHTML = '<div class="plus-row" role="group" aria-label="更多功能">' +
    actHtml('image', ICON_IMAGE, '添加图片') +
    actHtml('video', ICON_VIDEO_MSG, '发视频') +
    actHtml('poke', ICON_POKE, '拍一拍') +
    actHtml('packet', ICON_PACKET, '红包') +
    actHtml('gift', ICON_GIFT, '礼物') +
    actHtml('music', ICON_MUSIC, '音乐') +
    actHtml('fav', ICON_STAR, '收藏') +
    actHtml('snow', ICON_SNOW, '雪迹') +
    actHtml('wenxin', ICON_WENXIN, '问心') +
    actHtml('touch', ICON_TOUCH, '触碰') +
    (POV ? '' : actHtml('call', ICON_VIDEO, '视频通话')) +
  '</div>';
  app.appendChild(sheet);

  var hideTimer = 0;

  function closeEmoji() {
    try {
      if (window.YanioEmojiPanel && typeof window.YanioEmojiPanel.close === 'function') window.YanioEmojiPanel.close();
    } catch (e) {}
  }

  function setBtn(on) {
    plusBtn.classList.toggle('plus-on', on);
    plusBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    plusBtn.setAttribute('aria-label', on ? '收起更多功能' : '更多功能');
    plusBtn.title = on ? '收起更多功能' : '更多功能';
  }

  function open() {
    clearTimeout(hideTimer);
    hideTimer = 0;
    closeEmoji();
    sheet.hidden = false;
    /* 强制一次回流，让过渡从收起态开始（后台标签页事件循环不跑 rAF） */
    void sheet.offsetWidth;
    sheet.classList.add('show');
    setBtn(true);
  }

  function close() {
    if (!sheet || sheet.hidden) return;
    sheet.classList.remove('show');
    setBtn(false);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      hideTimer = 0;
      if (sheet && !sheet.classList.contains('show')) sheet.hidden = true;
    }, 210);
  }

  function toggle() {
    if (sheet.classList.contains('show')) close();
    else open();
  }

  function isOpen() {
    return !!(sheet && sheet.classList.contains('show'));
  }

  /* 当前聊天联系人与显示名（和顶栏同源：默认读联系人注册表，退回聊天档案） */
  function chatCid() {
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if (d && d.profile && d.profile.id) return String(d.profile.id);
    } catch (e) {}
    try {
      if (window.Y && window.Y.contacts && window.Y.contacts.activeId) return String(window.Y.contacts.activeId() || 'ta');
    } catch (e) {}
    return 'ta';
  }
  function chatPeerName(cid) {
    try {
      var C = window.Y && window.Y.contacts;
      if (C && typeof C.name === 'function') {
        var n = C.name(cid, 'chat');
        if (n) return n;
      }
    } catch (e) {}
    var el = document.querySelector('.peer-name');
    return (el && String(el.textContent || '').trim()) || '联系人';
  }
  function openCallChoice() {
    closeCallChoice();
    if (POV) { toast('梦角视角不能发起通话'); return; }
    var ucid = chatCid();
    var uname = chatPeerName(ucid);
    try {
      var host = window.top || window.parent;
      if (host && host !== window) {
        if (host.YanioChatCall && typeof host.YanioChatCall.choose === 'function') {
          host.YanioChatCall.choose(null, { app: 'chat', cid: ucid, name: uname });
          return;
        }
        if (typeof host.postMessage === 'function') {
          host.postMessage({ type: 'yanio:open-call-pick', cid: ucid, name: uname }, '*');
          return;
        }
      }
    } catch (e) {}
    if (window.YanioChatCall && typeof window.YanioChatCall.choose === 'function') {
      window.YanioChatCall.choose(null, { app: 'chat', cid: ucid, name: uname });
      return;
    }
    var layer = document.createElement('div');
    layer.className = 'plus-call-layer';
    layer.innerHTML =
      '<div class="plus-call-mask" data-call-close></div>' +
      '<div class="plus-call-panel" role="dialog" aria-modal="true" aria-label="选择通话方式">' +
        '<button type="button" class="plus-call-btn" data-call-mode="voice">语音通话</button>' +
        '<button type="button" class="plus-call-btn" data-call-mode="video">视频通话</button>' +
        '<button type="button" class="plus-call-btn" data-call-hang="1">挂机通话（只挂小框）</button>' +
      '</div>' +
      '<button type="button" class="plus-call-cancel" data-call-close>取消</button>';
    app.appendChild(layer);
    callChoice = layer;
    layer.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-call-close]')) { closeCallChoice(); return; }
      if (t.closest('[data-call-hang]')) {
        closeCallChoice();
        if (POV) { toast('梦角视角不能发起通话'); return; }
        var hcid = chatCid();
        var hposted = postParent({ type: 'yanio:start-call', mode: 'voice', hang: true, cid: hcid, name: chatPeerName(hcid) });
        if (!hposted) {
          if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
            window.YanioChatCall.start({ app: 'chat', cid: hcid, name: chatPeerName(hcid), mode: 'voice', hang: true });
          } else toast('通话功能还没准备好');
        }
        return;
      }
      var modeBtn = t.closest('[data-call-mode]');
      if (modeBtn) {
        var mode = modeBtn.getAttribute('data-call-mode') === 'video' ? 'video' : 'voice';
        closeCallChoice();
        if (POV) { toast('梦角视角不能发起通话'); return; }
        var cid = chatCid();
        var posted = postParent({ type: 'yanio:start-call', mode: mode, cid: cid, name: chatPeerName(cid) });
        if (!posted) {
          if (window.YanioChatCall && typeof window.YanioChatCall.start === 'function') {
            window.YanioChatCall.start({ app: 'chat', cid: cid, name: chatPeerName(cid), mode: mode });
          } else {
            toast('通话功能还没准备好');
          }
        }
        return;
      }
    });
  }
  function closeCallChoice() {
    if (callChoice && callChoice.parentNode) callChoice.parentNode.removeChild(callChoice);
    callChoice = null;
  }
  var callChoice = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function peerDisplay() {
    if (POV) {
      try {
        var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
        var me = String((d && d.profile && d.profile.me) || '').trim();
        if (me && me !== '序' && me !== '我') return me;
      } catch (e) {}
      return '对方';
    }
    return chatPeerName(chatCid());
  }
  function pkToast(text) {
    try {
      if (window.Y && window.Y.util && typeof window.Y.util.toast === 'function') {
        window.Y.util.toast(text);
        return;
      }
    } catch (e) {}
    var t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);z-index:300;' +
      'padding:9px 15px;border-radius:999px;background:rgba(30,30,30,.86);color:#fff;' +
      'font-size:12px;letter-spacing:.05em;pointer-events:none';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1400);
  }
  function readDoc() {
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if (d && Array.isArray(d.messages)) return d;
    } catch (e) {}
    return null;
  }
  function writeDoc(d) {
    try { localStorage.setItem('yanio.chat.v1', JSON.stringify(d)); return true; } catch (e) { return false; }
  }
  function findPacket(doc, mid) {
    if (!doc || !Array.isArray(doc.messages) || !mid) return null;
    for (var i = 0; i < doc.messages.length; i++) {
      var m = doc.messages[i];
      if (m && m.id === mid && m.kind === 'packet') return m;
    }
    return null;
  }
  function fmtAmount(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return v.toFixed(2);
  }
  function parsePacketAmount(v) {
    var s = String(v == null ? '' : v).trim().replace(/[¥￥,\s]/g, '');
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return 0;
    var n = Number(s);
    if (!(n >= 0.01) || n > 2000) return 0;
    return Math.round(n * 100) / 100;
  }

  /* ---------- 红包弹层 ---------- */
  var packPop = null;
  function closePacketModal() {
    if (!packPop) return;
    var host = packPop.host;
    packPop = null;
    if (host && host.parentNode) host.parentNode.removeChild(host);
    document.removeEventListener('keydown', onPackKey, true);
  }
  function onPackKey(e) {
    if (e.key === 'Escape' && packPop) {
      e.preventDefault();
      e.stopPropagation();
      closePacketModal();
    } else if (e.key === 'Enter' && packPop && e.target && (e.target.id === 'pkAmount' || e.target.id === 'pkBless')) {
      e.preventDefault();
      var sendBtn = packPop.host.querySelector('[data-pk-send]');
      if (sendBtn) sendBtn.click();
    } else if (e.key === 'Enter' && packPop && e.target && e.target.closest && e.target.closest('[data-pk-claim]')) {
      e.preventDefault();
      e.target.closest('[data-pk-claim]').click();
    }
  }
  function showPacketModal(cls, label, inner) {
    closePacketModal();
    var host = document.createElement('div');
    host.className = 'pk-pop';
    host.innerHTML = '<div class="pk-mask" data-pk-close></div>' +
      '<div class="pk-dialog ' + cls + '" role="dialog" aria-modal="true" aria-label="' + label + '">' + inner + '</div>';
    document.body.appendChild(host);
    packPop = { host: host };
    document.addEventListener('keydown', onPackKey, true);
    host.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-pk-close]')) {
        e.preventDefault();
        closePacketModal();
      }
    });
    requestAnimationFrame(function () { host.classList.add('show'); });
    return host;
  }
  function openSendDialog() {
    close();
    closeEmoji();
    var host = showPacketModal('pk-send', '发红包',
      '<div class="pk-head"><b>发红包</b><button type="button" class="pk-x" data-pk-close aria-label="关闭">×</button></div>' +
      '<p class="pk-to">发给 <b>' + esc(peerDisplay()) + '</b></p>' +
      '<label class="pk-amt-field"><span>¥</span><input id="pkAmount" type="text" inputmode="decimal" autocomplete="off" value="5.20" placeholder="0.00" aria-label="红包金额"></label>' +
      '<div class="pk-chips">' +
        ['5.20', '6.66', '8.88', '13.14', '52.00'].map(function (v) {
          return '<button type="button" class="pk-chip' + (v === '5.20' ? ' on' : '') + '" data-pk-amt="' + v + '">' + v + '</button>';
        }).join('') +
      '</div>' +
      '<label class="pk-bless-field"><span>祝福语</span><input id="pkBless" type="text" maxlength="30" value="恭喜发财，大吉大利" placeholder="恭喜发财，大吉大利"></label>' +
      '<p class="pk-hint">红包金额仅作界面模拟，不会产生真实交易</p>' +
      '<p class="pk-err" id="pkErr" hidden></p>' +
      '<button type="button" class="pk-primary" data-pk-send>塞钱进红包</button>'
    );
    var amtEl = host.querySelector('#pkAmount');
    var blessEl = host.querySelector('#pkBless');
    var errEl = host.querySelector('#pkErr');
    function showErr(msg) {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.hidden = false;
    }
    host.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('[data-pk-amt]') : null;
      if (chip) {
        if (amtEl) amtEl.value = chip.dataset.pkAmt;
        host.querySelectorAll('.pk-chip').forEach(function (b) { b.classList.toggle('on', b === chip); });
        if (errEl) errEl.hidden = true;
        if (amtEl) { try { amtEl.focus(); } catch (err) {} }
        return;
      }
      if (e.target.closest && e.target.closest('[data-pk-send]')) {
        var amt = parsePacketAmount(amtEl ? amtEl.value : '');
        if (!amt) {
          showErr('请输入 0.01～2000 之间的红包金额');
          if (amtEl) { try { amtEl.focus(); amtEl.select && amtEl.select(); } catch (err) {} }
          return;
        }
        var bless = String(blessEl ? blessEl.value : '').trim().slice(0, 30) || '恭喜发财，大吉大利';
        if (!window.YanioChat || typeof window.YanioChat.sendPacket !== 'function') {
          showErr('聊天还没准备好，请稍后再试');
          return;
        }
        window.YanioChat.sendPacket(amt, bless);
        closePacketModal();
      }
    });
    setTimeout(function () {
      if (amtEl) { try { amtEl.focus(); } catch (e) {} amtEl.select && amtEl.select(); }
    }, 40);
  }
  function renderPacketDetail(m, mine) {
    var pk = m.packet && typeof m.packet === 'object' ? m.packet : {};
    var opened = !!pk.opened;
    var state = mine ? (opened ? '对方已领取' : '等待对方领取') : '已领取';
    showPacketModal('pk-open', '红包详情',
      '<div class="pk-head"><b>红包详情</b><button type="button" class="pk-x" data-pk-close aria-label="关闭">×</button></div>' +
      '<div class="pk-detail-body">' +
        '<div class="pk-big" aria-hidden="true">' + PK_ICON + '</div>' +
        '<b class="pk-d-bless">' + esc(pk.bless || '恭喜发财，大吉大利') + '</b>' +
        '<div class="pk-d-amt">¥' + fmtAmount(pk.amount) + '</div>' +
        '<p class="pk-d-state">' + state + '</p>' +
      '</div>' +
      '<button type="button" class="pk-primary" data-pk-close>知道了</button>'
    );
  }
  function renderPacketClaim(m) {
    var pk = m.packet && typeof m.packet === 'object' ? m.packet : {};
    var host = showPacketModal('pk-open', '拆红包',
      '<div class="pk-head"><b>红包</b><button type="button" class="pk-x" data-pk-close aria-label="关闭">×</button></div>' +
      '<div class="pk-detail-body">' +
        '<div class="pk-big" aria-hidden="true">' + PK_ICON + '</div>' +
        '<b class="pk-d-bless">' + esc(pk.bless || '恭喜发财，大吉大利') + '</b>' +
        '<p class="pk-d-from">' + esc(peerDisplay()) + ' 发来的红包</p>' +
      '</div>' +
      '<button type="button" class="pk-primary" data-pk-claim="' + esc(m.id) + '">拆开红包</button>'
    );
    host.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-pk-claim]') : null;
      if (!btn) return;
      e.preventDefault();
      claimPacket(btn.dataset.pkClaim);
    });
  }
  function claimPacket(mid) {
    var doc = readDoc();
    var m = findPacket(doc, mid);
    if (!m || !doc) { pkToast('红包不存在'); closePacketModal(); return; }
    if (!m.packet || typeof m.packet !== 'object') m.packet = {};
    if (m.packet.opened) { renderPacketDetail(m, false); return; }
    m.packet.opened = true;
    m.packet.openedAt = Date.now();
    m.packet.openedBy = POV ? 'ta' : 'me';
    writeDoc(doc);
    try { if (window.YanioChat && typeof window.YanioChat.refreshPacket === 'function') window.YanioChat.refreshPacket(mid); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('yanio-chat-persisted')); } catch (e) {}
    renderPacketDetail(m, false);
  }
  function openPacketById(mid) {
    var m = findPacket(readDoc(), mid);
    if (!m) { pkToast('红包不存在'); return; }
    var mine = POV ? m.from === 'ta' : m.from === 'me';
    if (!mine && !(m.packet && m.packet.opened)) renderPacketClaim(m);
    else renderPacketDetail(m, mine);
  }

  /* 点红包卡片：打开红包详情 / 拆红包 */
  document.addEventListener('click', function (e) {
    var card = e.target.closest ? e.target.closest('.packet-card') : null;
    if (!card) return;
    var art = card.closest ? card.closest('article.msg') : null;
    var mid = art && art.dataset ? art.dataset.mid : '';
    if (!mid) return;
    e.preventDefault();
    openPacketById(mid);
  });

  plusBtn.setAttribute('aria-expanded', 'false');
  plusBtn.addEventListener('click', function (e) {
    e.preventDefault();
    toggle();
  });

  sheet.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-plus-act]') : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    var act = b.dataset.plusAct;
    close();
    if (act === 'image') {
      var f = document.getElementById('chatImg');
      if (f) {
        try { f.value = ''; } catch (err) {}
        f.click();
      }
    } else if (act === 'video') {
      var vf = document.getElementById('chatVideo');
      if (vf) {
        try { vf.value = ''; } catch (err) {}
        vf.click();
      }
    } else if (act === 'poke') {
      setTimeout(function () {
        if (window.YanioPokePanel && typeof window.YanioPokePanel.open === 'function') window.YanioPokePanel.open();
      }, 30);
    } else if (act === 'packet') {
      openSendDialog();
    } else if (act === 'gift') {
      postParent({ type: 'yanio:open-gift', cid: chatCid() });
    } else if (act === 'fav') {
      postParent({ type: 'yanio:open-fav-picker', cid: chatCid(), name: POV ? peerDisplay() : chatPeerName(chatCid()) });
    } else if (act === 'music' || act === 'snow' || act === 'wenxin' || act === 'touch') {
      postParent({ type: 'yanio:chat-quick', tool: act, cid: chatCid(), name: POV ? peerDisplay() : chatPeerName(chatCid()) });
    } else if (act === 'call') {
      openCallChoice();
    }
  });

  function postParent(info) {
    try {
      /* 梦角手机里的聊天嵌在 views/phone 的 iframe 里，快捷面板由最外层桌面承载 */
      var host = window.top || window.parent;
      if (host && host !== window) {
        host.postMessage(info, '*');
        return true;
      }
    } catch (e) {}
    return false;
  }

  /* 点面板外（聊天区、输入框、其它按钮）就收起；加号自己交给 toggle */
  document.addEventListener('pointerdown', function (e) {
    if (callChoice && !callChoice.contains(e.target)) closeCallChoice();
    if (!isOpen()) return;
    if (sheet.contains(e.target) || plusBtn.contains(e.target)) return;
    close();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }, true);

  document.addEventListener('yanio-chat-settings', close);
  document.addEventListener('yanio-voice-mode', function (e) {
    if (e && e.detail && e.detail.on) close();
  });
  window.addEventListener('yanio:contact-switched', function () { try { close(); } catch (e) {} closePacketModal(); });
  window.addEventListener('message', function (e) {
    if (e && e.data === 'yanio:hidden') { close(); closePacketModal(); }
  });

  window.YanioChatPlus = { open: open, close: close, toggle: toggle, isOpen: isOpen };
})();
