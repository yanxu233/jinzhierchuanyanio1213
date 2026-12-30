/* 聊天 · 梦角视角（?pov=ta）
   不复制一套聊天 UI：直接复用原生聊天页，把左右、顶栏换边；
   保留原生输入栏（发出去算梦角说的），右上角「草稿」打开字卡库抽出的未发送内容。 */
(function () {
  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);
  if (!POV || window.YANIO_PREVIEW) return;

  document.body.classList.add('pov-ta');

  var profile = null;
  try {
    if (window.Y && window.Y.chat && window.Y.chat.profile) profile = window.Y.chat.profile();
    /* 聊天视图自己没加载 chat-data，直接读聊天档案补上「我」和联系人 */
    if (!profile) {
      var doc = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if (doc && doc.profile) profile = doc.profile;
    }
  } catch (e) {}
  /* 默认昵称是「用户」；旧档里写死的「序 / 我」按默认值处理，不当成名字显示 */
  var myName = String((profile && profile.me) || '').trim();
  if (!myName || myName === '我' || myName === '序') myName = '用户';
  var phoneId = (profile && profile.id) ? String(profile.id) : 'ta';
  /* 切换联系人时重读当前聊天档案的「我」和联系人 id，草稿 / 顶栏别停在上一位 */
  function refreshPovProfile() {
    try {
      var p = window.Y && window.Y.chat && window.Y.chat.profile ? window.Y.chat.profile() : null;
      if (!p) {
        var doc = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
        if (doc && doc.profile) p = doc.profile;
      }
      if (p) {
        var n = String(p.me || '').trim();
        myName = (!n || n === '我' || n === '序') ? '用户' : n;
        phoneId = p.id ? String(p.id) : 'ta';
      }
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 顶栏：从梦角这边看，顶栏是梦女 ---------- */
  function applyTopbar() {
    var nameEl = document.querySelector('.topbar .peer-name');
    if (nameEl) nameEl.textContent = myName;

    var ava = document.querySelector('.topbar .peer .avatar');
    if (ava) {
      ava.classList.remove('avatar-yan');
      ava.classList.add('avatar-xu');
    }

    var backSpan = document.querySelector('a.back span');
    if (backSpan) backSpan.textContent = '手机';

    var meta = document.querySelector('.peer-meta');
    if (meta && !meta.querySelector('.pov-status')) {
      var st = document.createElement('div');
      st.className = 'pov-status';
      meta.appendChild(st);
    }
    renderPovStatus();
    ensureDraftsBtn();
  }

  /* 我的状态 / 心情：直接用聊天状态模块里的同一份数据 */
  function renderPovStatus() {
    var el = document.querySelector('.pov-status');
    if (!el) return;
    if (window.YanioStatus && typeof window.YanioStatus.renderMe === 'function') {
      window.YanioStatus.renderMe(el);
    } else {
      el.innerHTML = '<i class="st-dot tone-online"></i><span>在线</span>';
    }
    if (!el.dataset.bound) {
      el.dataset.bound = '1';
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', '查看联系人和我的状态');
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (window.YanioStatus && window.YanioStatus.open) window.YanioStatus.open();
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (window.YanioStatus && window.YanioStatus.open) window.YanioStatus.open();
        }
      });
    }
  }

  /* ---------- 消息换边 ----------
     viaPhone（拿对方手机发）也按数据账号摆位：from:ta 存的是联系人账号，
     在联系人手机里就是本机发的 → 翻到右边（联系人侧）、联系人头像；
     from:me 存的是我账号 → 翻到左边。小标「由谁发送」在 core 里按真实按键人写好，
     这里不再改，避免把「由用户发送」错写成顶栏名字。 */
  function flipMessage(el) {
    if (!el || el.nodeType !== 1 || !el.classList || !el.classList.contains('msg')) return;
    if (el.dataset.povFlipped === '1') return;
    var wasRight = el.classList.contains('right');
    el.classList.toggle('right', !wasRight);
    el.classList.toggle('left', wasRight);
    if (el.classList.contains('right')) el.dataset.own = 'true';
    else delete el.dataset.own;
    var receipt = el.querySelector('.receipt');
    if (receipt && !el.classList.contains('blocked-ghost')) {
      receipt.textContent = el.classList.contains('right') ? '已送达' : '已读';
    }
    el.dataset.povFlipped = '1';
  }

  function flipAll() {
    var list = document.querySelectorAll('#chat .msg');
    for (var i = 0; i < list.length; i++) flipMessage(list[i]);
  }

  function observe() {
    var chat = document.getElementById('chat');
    if (!chat || typeof MutationObserver === 'undefined') return;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        for (var i = 0; i < m.addedNodes.length; i++) {
          var n = m.addedNodes[i];
          if (n.nodeType !== 1) continue;
          if (n.classList.contains('msg')) flipMessage(n);
          else if (n.querySelectorAll) n.querySelectorAll('.msg').forEach(flipMessage);
        }
      });
    }).observe(chat, { childList: true });
  }

  /* ---------- 草稿：字卡库 -> 手机数据里的 whispers ---------- */
  function readDrafts() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem('yanio.phone.v1.' + phoneId) || 'null'); } catch (e) {}
    if (!d || !Array.isArray(d.whispers)) return [];
    return d.whispers.filter(function (w) {
      return w && (!w.app || w.app === 'chat') && w.text;
    }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }

  function when(ts) {
    var d = new Date(Number(ts) || Date.now());
    var now = new Date();
    var hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (d.toDateString() === now.toDateString()) return '今天 ' + hm;
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + hm;
  }

  function ensureDraftsBtn() {
    if (document.getElementById('povDraftsBtn')) return;
    var more = document.getElementById('moreBtn');
    if (!more || !more.parentNode) return;
    var b = document.createElement('button');
    b.id = 'povDraftsBtn';
    b.className = 'pill more pov-drafts-btn';
    b.type = 'button';
    b.setAttribute('aria-label', '打开未发送的草稿');
    b.innerHTML = '<span>草稿</span><em id="povDraftCount">0</em>';
    more.parentNode.replaceChild(b, more);
    b.addEventListener('click', openSheet);
  }

  function refreshCount() {
    var el = document.getElementById('povDraftCount');
    if (el) el.textContent = String(readDrafts().length);
  }

  function ensureSheet() {
    var el = document.getElementById('povDraftSheet');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'povDraftSheet';
    el.className = 'pov-sheet';
    el.hidden = true;
    el.innerHTML =
      '<div class="pov-sheet-backdrop" data-pov-close></div>' +
      '<div class="pov-sheet-card" role="dialog" aria-label="未发送的草稿">' +
        '<div class="pov-sheet-head"><b>未发送的草稿</b><em id="povSheetCount"></em>' +
        '<button class="pov-sheet-x" type="button" data-pov-close aria-label="关闭">×</button></div>' +
        '<div class="pov-sheet-list" id="povDraftList"></div>' +
      '</div>';
    var app = document.getElementById('app') || document.body;
    app.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-pov-close]')) closeSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.hidden) closeSheet();
    });
    return el;
  }

  function renderSheet() {
    var sheet = ensureSheet();
    var list = readDrafts();
    var count = sheet.querySelector('#povSheetCount');
    if (count) count.textContent = list.length + ' 条 · 来自字卡库';
    var box = sheet.querySelector('#povDraftList');
    if (!box) return;
    box.innerHTML = list.length
      ? list.slice(0, 30).map(function (w) {
          return '<div class="pov-draft">' +
            '<div class="pov-draft-meta"><span>' + esc(w.cat || '草稿') + '</span><time>' + esc(when(w.at)) + '</time></div>' +
            '<p>' + esc(w.text) + '</p></div>';
        }).join('')
      : '<p class="pov-drafts-empty">梦角打了字，又删掉了。</p>';
  }

  function openSheet() {
    var sheet = ensureSheet();
    renderSheet();
    sheet.hidden = false;
  }

  function closeSheet() {
    var sheet = document.getElementById('povDraftSheet');
    if (sheet) sheet.hidden = true;
  }

  /* ---------- 初始化 ---------- */
  applyTopbar();
  flipAll();
  observe();
  refreshCount();

  var input = document.getElementById('input');
  if (input) input.placeholder = '以梦角身份发消息…';

  setTimeout(function () { applyTopbar(); flipAll(); refreshCount(); }, 260);
  setTimeout(flipAll, 900);

  document.addEventListener('yanio-status-me', renderPovStatus);
  /* 聊天记录从 IndexedDB 兜底读回后，重新取梦女的昵称 / 手机档案 */
  window.addEventListener('yanio-chat-hydrated', function () {
    try {
      var p = window.Y && window.Y.chat && window.Y.chat.profile ? window.Y.chat.profile() : null;
      if (!p) {
        var doc = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
        if (doc && doc.profile) p = doc.profile;
      }
      if (p) {
        var n = String(p.me || '').trim();
        myName = (!n || n === '我' || n === '序') ? '用户' : n;
        phoneId = p.id ? String(p.id) : 'ta';
      }
    } catch (e) {}
    applyTopbar();
    flipAll();
    refreshCount();
  });
  window.addEventListener('yanio:contact-switched', function () {
    refreshPovProfile();
    applyTopbar();
    refreshCount();
    setTimeout(function () { flipAll(); renderPovStatus(); }, 60);
  });
  window.addEventListener('storage', function (e) {
    if (!e.key) return;
    if (e.key === 'yanio.status.state.v1') { renderPovStatus(); return; }
    if (e.key.indexOf('yanio.phone.v1.') === 0) {
      refreshCount();
      var sheet = document.getElementById('povDraftSheet');
      if (sheet && !sheet.hidden) renderSheet();
      return;
    }
    if (e.key === 'yanio.chat.v1' || e.key === 'yanio.chat.style.v1' || e.key === 'yanio.contacts.v1') {
      refreshPovProfile();
      applyTopbar();
      refreshCount();
      setTimeout(function () { flipAll(); renderPovStatus(); }, 60);
    }
  });
})();
