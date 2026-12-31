/* ============================================================
   yanio · 消息长按操作
   - 长按（触屏 / 鼠标左键）/ 右键（桌面）消息：引用 / 复制 / 朗读 / 多选 / 存相册 / 撤回 / 删除
   - 收藏与转发走多选：底部操作条，可批量转发、批量收藏、批量删除
   - 数据仍写 yanio.chat.v1：fav 表示我收藏，删除即从会话里移除
   - 引用交给 core.js 在下一条发出时带上
   ============================================================ */
(function(){
  "use strict";

  /* 真实预览只读：不挂长按 / 多选 / 删除事件 */
  if(window.YANIO_PREVIEW) return;

  var chat = document.getElementById('chat');
  var app = document.getElementById('app');
  if(!chat || !app) return;

  var KEY = 'yanio.chat.v1';
  var SYSTEM_KEY = 'yanio.system.v1';
  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);
  var CLEARED_KEY = 'yanio.chat.cleared.v1';
  var peerEl = document.querySelector('.peer-name');
  var composerWrap = document.querySelector('.composer-wrap');
  var form = document.getElementById('composer');
  var input = document.getElementById('input');

  /* 朗读只在「MiniMax 已启用 + 填了 Key + 嵌在桌面里」时出现。
     voice_id 可以留空（走官方默认音色），不再要求先挑一枚预设。 */
  function findSys(){
    try {
      var w = window;
      if(w.YanioSystem && typeof w.YanioSystem.speak === 'function') return w.YanioSystem;
      for(var i = 0; i < 5 && w.parent && w.parent !== w; i++){
        w = w.parent;
        if(w.YanioSystem && typeof w.YanioSystem.speak === 'function') return w.YanioSystem;
      }
    } catch(e) {}
    return null;
  }
  function canSpeak(){
    try {
      var s = JSON.parse(localStorage.getItem(SYSTEM_KEY) || 'null');
      var v = s && s.voice;
      if(!v || !v.on || !String(v.key || '').trim()) return false;
    } catch(e) { return false; }
    return !!findSys();
  }
  /* 常驻播放键开着时，长按菜单不再重复出「朗读」；关掉常驻键才走长按朗读 */
  function inlineVoiceBtn(){
    try {
      var s = JSON.parse(localStorage.getItem(SYSTEM_KEY) || 'null');
      var v = s && s.voice;
      return !!v && v.btn !== false;
    } catch(e) { return false; }
  }
  function readMineOn(){
    try {
      var s = JSON.parse(localStorage.getItem(SYSTEM_KEY) || 'null');
      var v = s && s.voice;
      return !!(v && v.readMine);
    } catch(e) { return false; }
  }
  function speakableText(text){
    var sys = findSys();
    if(sys && typeof sys.speakable === 'function'){
      try { return !!sys.speakable(text); } catch(e) {}
    }
    return /[A-Za-z0-9\u4e00-\u9fff]/.test(String(text || ''));
  }

  function peerName(){
    return ((peerEl && peerEl.textContent) || '联系人').replace(/\s+/g, ' ').trim() || '联系人';
  }
  function clean(el){
    return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }
  function fwdToast(msg){
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);z-index:300;' +
      'padding:9px 15px;border-radius:999px;background:rgba(30,30,30,.86);color:#fff;' +
      'font-size:12px;letter-spacing:.05em;pointer-events:none;opacity:0;transition:opacity .18s ease';
    document.body.appendChild(t);
    requestAnimationFrame(function(){ t.style.opacity = '1'; });
    setTimeout(function(){
      t.style.opacity = '0';
      setTimeout(function(){ t.remove(); }, 220);
    }, 1400);
  }

  /* ---------- 存储 ---------- */
  function readDoc(){
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if(d && Array.isArray(d.messages)) return d;
    } catch(e) {}
    return null;
  }
  function writeDoc(d){
    try { localStorage.setItem(KEY, JSON.stringify(d)); return true; }
    catch(e) { return false; }
  }
  function findMsg(id){
    var d = readDoc();
    if(!d || !id) return null;
    for(var i = 0; i < d.messages.length; i++){
      if(d.messages[i] && d.messages[i].id === id) return d.messages[i];
    }
    return null;
  }

  /* ---------- 存进桌面相册：TA 手机相机分享过来的照片 ---------- */
  function savePicToAlbum(item){
    var m = findMsg(item.id);
    var ref = m && (m.img || m.src);
    if(!ref){ fwdToast('这张图片还没准备好'); return; }
    var HOME = 'yanio.glass.home.v1';
    var d = null;
    try { d = JSON.parse(localStorage.getItem(HOME) || 'null'); } catch(e) {}
    if(!d || typeof d !== 'object'){ fwdToast('相册还没有准备好'); return; }
    if(!Array.isArray(d.photos)) d.photos = [];
    var pid = 'from-chat-' + item.id;
    if(d.photos.some(function(p){ return p && p.id === pid; })){ fwdToast('已经在相册里了'); return; }
    var cap = (m.text && m.text !== '[图片]') ? String(m.text) : 'TA 发来的照片';
    d.photos.unshift({ id: pid, src: ref, cap: cap, cat: '', at: Date.now() });
    try {
      localStorage.setItem(HOME, JSON.stringify(d));
      fwdToast('已存入相册');
    } catch(e) {
      fwdToast('这次没存进去，请稍后再试');
    }
  }

  /* ---------- 从 DOM 里读一条消息 ---------- */
  function isMsg(el){
    return !!el && el.tagName === 'ARTICLE' && el.classList.contains('msg') &&
      !el.classList.contains('typing') && !el.classList.contains('blocked-ghost');
  }
  function mediaRefSrc(ref){
    if(!ref) return '';
    if(!/^mref:/.test(String(ref))) return String(ref);
    try {
      var w = window;
      if(w.Y && w.Y.store && w.Y.store.media && w.Y.store.media.src){
        var s = w.Y.store.media.src(ref);
        if(s) return s;
      }
    } catch(e) {}
    try {
      var p = window.parent;
      if(p && p !== window && p.Y && p.Y.store && p.Y.store.media && p.Y.store.media.src){
        var ps = p.Y.store.media.src(ref);
        if(ps) return ps;
      }
    } catch(e) {}
    return '';
  }
  function msgOf(article){
    if(!isMsg(article)) return null;
    var sid = article.dataset.mid || '';
    var stored = sid ? findMsg(sid) : null;
    var kind = 'text', text = '', img = '', thumb = '', stickerImg = false;
    var card = article.querySelector('.bubble.card .card-quote');
    var packet = article.querySelector('.packet-card');
    var pic = article.querySelector('.msg-pic');
    var sticker = article.querySelector('.msg-sticker');
    var voice = article.querySelector('.bubble.voice');
    var emoji = article.querySelector('.bubble.emoji-only');
    var txt = article.querySelector('.bubble .txt');
    if(packet){
      kind = 'packet';
      var pk = (stored && stored.packet) || {};
      text = '[红包] ' + String(pk.bless || clean(packet.querySelector('.packet-bless')) || '恭喜发财，大吉大利') +
        (pk.opened ? '（已领取）' : '');
    }
    else if(card){ kind = 'card'; text = clean(card); }
    else if(pic){
      kind = 'image';
      stickerImg = !!(stored && stored.sticker) || pic.classList.contains('sticker');
      var pImg = pic.querySelector('img');
      var domSrc = pImg ? String(pImg.getAttribute('src') || pImg.currentSrc || '') : '';
      img = (stored && (stored.img || stored.src)) || domSrc || '';
      thumb = mediaRefSrc(img) || domSrc || (img && !/^mref:/.test(img) ? img : '');
      text = stickerImg ? '[表情包]' : '[图片]';
    }
    else if(sticker){ kind = 'sticker'; text = '[表情] ' + clean(sticker); }
    else if(voice){
      kind = 'voice';
      var dur = voice.querySelector('.dur');
      text = '[语音]' + (dur ? ' ' + clean(dur) : '');
    }
    else if(emoji){ kind = 'emoji'; text = clean(emoji); }
    else if(txt){ text = clean(txt); }
    else { text = clean(article.querySelector('.bubble')); }
    var visualFrom = article.classList.contains('right') ? 'me' : 'ta';
    return {
      el: article,
      id: sid,
      from: visualFrom,
      rawFrom: stored && stored.from ? stored.from : visualFrom,
      viaPhone: stored ? !!stored.viaPhone : (article.dataset.viaPhone === '1'),
      fwdVia: stored && stored.fwdVia ? stored.fwdVia : '',
      kind: kind,
      text: text,
      img: img,
      thumb: thumb,
      stickerImg: stickerImg
    };
  }

  /* ---------- 删除 / 收藏 ---------- */
  function deleteMsgs(items){
    var ids = {};
    items.forEach(function(it){ if(it.id) ids[it.id] = 1; });
    var d = readDoc();
    if(d && Object.keys(ids).length){
      d.messages = d.messages.filter(function(m){ return !m || !ids[m.id]; });
      writeDoc(d);
      document.dispatchEvent(new CustomEvent('yanio-chat-persisted'));
    }
    items.forEach(function(it){
      if(it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el);
    });
    tidyEmpty();
  }
  function tidyEmpty(){
    if(chat.querySelector('article.msg:not(.typing)')) return;
    /* 只剩系统提示（撤回/拍一拍）：仍然算有内容，不插空状态 */
    if(chat.querySelector('.sys-line')) return;
    if(chat.querySelector('.chat-empty')) return;
    var empty = document.createElement('div');
    empty.className = 'chat-empty';
    empty.innerHTML = '<b>还没有消息。</b><span>说一句，让ta听见。</span>';
    chat.insertBefore(empty, document.getElementById('typing'));
    try { localStorage.setItem(CLEARED_KEY, '1'); } catch(e) {}
    var jump = document.getElementById('jump');
    if(jump) jump.classList.remove('show');
  }
  /* ---------- 撤回：原地留一行系统话，并落库 recalled 标记（刷新 / 同步后仍在） ---------- */
  function recallMsg(item){
    var d = readDoc();
    if(!d || !item || !item.id) return false;
    var hit = null;
    d.messages.forEach(function(m){ if(m && m.id === item.id) hit = m; });
    if(!hit || hit.recalled) return false;
    hit.recalled = 1;
    hit.recalledAt = Date.now();
    /* 我的撤回不需要留原文：只留一条占位记录，刷新后仍能画出「你撤回了一条消息」 */
    ['text', 'img', 'src', 'audio', 'card', 'packet', 'quote', 'kao', 'url', 'big', 'sticker', 'dur'].forEach(function(k){ delete hit[k]; });
    writeDoc(d);
    document.dispatchEvent(new CustomEvent('yanio-chat-persisted'));
    var art = item.el;
    var sys = document.createElement('div');
    sys.className = 'sys-line recall';
    sys.innerHTML = '<span>你撤回了一条消息</span>';
    sys.dataset.mid = item.id;
    sys.dataset.at = String(Number(hit.at) || Date.now());
    if(art && art.parentNode){
      art.parentNode.insertBefore(sys, art);
      art.parentNode.removeChild(art);
    }
    tidyEmpty();
    fwdToast('已撤回');
    return true;
  }
  function setFav(items, on){
    var d = readDoc();
    if(!d) return false;
    var ids = {};
    items.forEach(function(it){ if(it.id) ids[it.id] = 1; });
    var hit = false;
    d.messages.forEach(function(m){
      if(!m || !ids[m.id]) return;
      if(POV){
        /* 在梦角手机里收藏：存进联系人的手机收藏，记下是谁收藏的；
           联系人收藏自己发的 / 我发的分开记（taSelfFav / taFav） */
        if(m.from === 'me'){
          if(on){ m.taFav = Date.now(); m.taFavBy = 'me'; }
          else { delete m.taFav; delete m.taFavBy; }
        } else {
          if(on){ m.taSelfFav = Date.now(); m.taSelfFavBy = 'me'; }
          else { delete m.taSelfFav; delete m.taSelfFavBy; }
        }
      } else {
        m.fav = on ? Date.now() : false;
      }
      hit = true;
    });
    if(!hit) return false;
    writeDoc(d);
    document.dispatchEvent(new CustomEvent('yanio-chat-persisted'));
    return true;
  }
  /* ---------- 引用：浮在输入栏上方 ---------- */
  var pendingQuote = null;
  var quoteBar = null;
  var quoteText = null;
  var quoteLabel = null;
  var quotePic = null;
  var quotePicImg = null;

  function buildQuoteBar(){
    if(quoteBar) return;
    quoteBar = document.createElement('div');
    quoteBar.className = 'quote-bar';
    quoteBar.hidden = true;
    quoteBar.innerHTML =
      '<span class="qb-label"></span>' +
      '<span class="qb-pic" hidden><img alt=""></span>' +
      '<span class="qb-text"></span>' +
      '<button class="qb-x" type="button" aria-label="取消引用">×</button>';
    quoteLabel = quoteBar.querySelector('.qb-label');
    quoteText = quoteBar.querySelector('.qb-text');
    quotePic = quoteBar.querySelector('.qb-pic');
    quotePicImg = quotePic ? quotePic.querySelector('img') : null;
    quoteBar.querySelector('.qb-x').addEventListener('click', function(){ clearQuote(); });
    if(composerWrap && form) composerWrap.insertBefore(quoteBar, form);
  }
  function quoteViaReal(q){
    var d = readDoc() || {};
    var p = d.profile || {};
    var me = String(p.me || '').trim();
    if(!me || me === '我' || me === '序') me = '用户';
    var ta = String(p.name || '').trim() || '联系人';
    return q && q.from === 'me' ? ta : me;
  }
  function setQuote(q, thumb){
    buildQuoteBar();
    if(!quoteBar) return;
    pendingQuote = q;
    if(q.viaPhone){
      var real = quoteViaReal(q);
      quoteLabel.textContent = '引用 ' + real;
      var badge = document.createElement('i');
      badge.className = 'via-mark qb-via';
      badge.appendChild(document.createTextNode('由 '));
      var b = document.createElement('b');
      b.className = 'via-name';
      b.textContent = real;
      badge.appendChild(b);
      badge.appendChild(document.createTextNode(' 发送'));
      quoteLabel.appendChild(badge);
    } else {
      quoteLabel.textContent = '引用 ' + (q.from === 'me' ? '你' : peerName());
    }
    var picSrc = q.img ? (thumb || mediaRefSrc(q.img) || (/^mref:/.test(String(q.img)) ? '' : q.img)) : '';
    if(quotePic && quotePicImg){
      if(picSrc){
        quotePicImg.src = picSrc;
        quotePicImg.alt = q.sticker ? '表情包' : '图片';
        quotePic.classList.toggle('sticker', !!q.sticker);
        quotePic.hidden = false;
      } else {
        quotePic.hidden = true;
        quotePic.classList.remove('sticker');
        quotePicImg.removeAttribute('src');
      }
    }
    quoteText.textContent = q.text || '（空消息）';
    quoteBar.hidden = false;
    app.classList.add('quoting');
    if(input) input.focus();
  }
  function clearQuote(){
    pendingQuote = null;
    if(quoteBar) quoteBar.hidden = true;
    app.classList.remove('quoting');
  }
  window.YanioMsgActions = {
    takeQuote: function(){
      var q = pendingQuote;
      clearQuote();
      return q;
    },
    clearQuote: clearQuote
  };

  function copyText(text){
    text = String(text == null ? '' : text);
    if(!text){ fwdToast('这条没有可复制的文字'); return; }
    var fallback = function(){
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch(e) {}
      ta.remove();
      fwdToast(ok ? '已复制' : '复制失败');
    };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){ fwdToast('已复制'); }, fallback);
    } else fallback();
  }

  /* ---------- 操作菜单：贴着被按的消息上方弹出（不是整页面板） ---------- */
  var menuPop = null;
  var menuOpenedAt = 0;

  function closeMenu(){
    if(!menuPop) return;
    var host = menuPop.host;
    menuPop = null;
    if(host.parentNode) host.parentNode.removeChild(host);
    document.removeEventListener('keydown', onMenuKey);
    document.removeEventListener('pointerdown', onMenuOutside, true);
    chat.removeEventListener('scroll', closeMenu);
  }
  function onMenuKey(e){
    if(e.key === 'Escape') closeMenu();
  }
  function onMenuOutside(e){
    if(menuPop && !e.target.closest('.ma-pop')) closeMenu();
  }

  /* 小气泡定位：默认在消息上方，顶不下时翻到下方，左右夹在屏幕里 */
  function placePop(host, anchor){
    var card = host.querySelector('.ma-card, .rc-card');
    var arrow = host.querySelector('.ma-arrow');
    var r = anchor.getBoundingClientRect();
    var w = card.offsetWidth, h = card.offsetHeight;
    var left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    var top = r.top - h - 12;
    var below = false;
    if(top < 8){
      top = Math.max(8, Math.min(r.bottom + 12, window.innerHeight - h - 8));
      below = true;
    }
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    if(arrow){
      var ax = Math.max(14, Math.min(r.left + r.width / 2 - left, w - 14));
      arrow.style.left = ax + 'px';
    }
    host.classList.toggle('below', below);
  }

  function openMenu(item){
    if(!item) return;
    closeMenu();
    menuOpenedAt = Date.now();
    var host = document.createElement('div');
    host.className = 'ma-pop';
    host.innerHTML =
      '<div class="ma-card" role="dialog" aria-label="消息操作">' +
        '<button type="button" data-ma="quote"><i>❝</i><span>引用</span></button>' +
        (item.kind === 'text' || item.kind === 'card' || item.kind === 'emoji'
          ? '<button type="button" data-ma="copy"><i>⧉</i><span>复制</span></button>' : '') +
        ((item.from !== 'me' || readMineOn()) && (item.kind === 'text' || item.kind === 'emoji') && canSpeak() && speakableText(item.text) && !inlineVoiceBtn()
          ? '<button type="button" data-ma="speak"><i>♪</i><span>朗读</span></button>' : '') +
        '<button type="button" data-ma="multi"><i>☰</i><span>多选</span></button>' +
        (item.kind === 'image' ? '<button type="button" data-ma="album"><i>▣</i><span>存相册</span></button>' : '') +
        (item.from === 'me' ? '<button type="button" data-ma="recall" class="danger"><i>↺</i><span>撤回</span></button>' : '') +
        '<button type="button" data-ma="del" class="danger"><i>⌫</i><span>删除</span></button>' +
        '<i class="ma-arrow" aria-hidden="true"></i>' +
      '</div>';
    document.body.appendChild(host);
    menuPop = { host: host, anchor: item.el };
    placePop(host, item.el);
    document.addEventListener('keydown', onMenuKey);
    document.addEventListener('pointerdown', onMenuOutside, true);
    chat.addEventListener('scroll', closeMenu, { passive: true });

    host.addEventListener('click', function(e){
      var btn = e.target.closest('[data-ma]');
      if(!btn) return;
      var act = btn.dataset.ma;
      if(act === 'quote'){
        closeMenu();
        var q = {
          from: item.rawFrom || item.from,
          viaPhone: item.viaPhone,
          text: item.text
        };
        if(item.kind === 'image' && item.img){
          q.kind = 'image';
          q.img = item.img;
          if(item.stickerImg) q.sticker = 1;
        }
        setQuote(q, item.thumb);
        return;
      }
      if(act === 'copy'){
        closeMenu();
        copyText(item.text);
        return;
      }
      if(act === 'speak'){
        closeMenu();
        var sys = findSys();
        if(!sys || typeof sys.speak !== 'function'){
          fwdToast('从桌面打开聊天后才能朗读');
          return;
        }
        fwdToast('正在合成语音…');
        var cidSpeak = '';
        /* 优先当前渲染的聊天档案里的联系人，避免切换瞬间 activeId 与档案错位 */
        try {
          var cd = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
          if (cd && cd.profile && cd.profile.id) cidSpeak = String(cd.profile.id);
        } catch(e) {}
        if (!cidSpeak) try { if (window.Y && Y.contacts && typeof Y.contacts.activeId === 'function') cidSpeak = String(Y.contacts.activeId() || ''); } catch(e) {}
        sys.speak(item.text, { contactId: cidSpeak }).then(function(r){
          if(r && r.ok) fwdToast('正在朗读…');
          else if(r && r.msg) fwdToast(r.msg);
        });
        return;
      }
      if(act === 'multi'){
        closeMenu();
        enterMs(item);
        return;
      }
      if(act === 'album'){
        closeMenu();
        savePicToAlbum(item);
        return;
      }
      if(act === 'recall'){
        closeMenu();
        recallMsg(item);
        return;
      }
      if(act === 'del'){
        closeMenu();
        window.Y.util.confirm('删除消息', '删除这条消息？', '删除').then(function(ok){
          if(ok) deleteMsgs([item]);
        });
        return;
      }
    });
  }

  /* ---------- 多选 ---------- */
  var selecting = false;
  var multiBar = null;
  var multiCount = null;
  var selectable = [];

  function buildMultiBar(){
    if(multiBar) return;
    multiBar = document.createElement('div');
    multiBar.className = 'ms-bar';
    multiBar.hidden = true;
    multiBar.innerHTML =
      '<span class="ms-count"><b>0</b> 条已选</span>' +
      '<div class="ms-acts">' +
        '<button type="button" data-ms-act="fwd">转发</button>' +
        '<button type="button" data-ms-act="fav">收藏</button>' +
        '<button type="button" data-ms-act="del" class="danger">删除</button>' +
        '<button type="button" data-ms-act="cancel">取消</button>' +
      '</div>';
    document.getElementById('app').appendChild(multiBar);
    multiCount = multiBar.querySelector('.ms-count b');
    multiBar.addEventListener('click', function(e){
      var btn = e.target.closest('[data-ms-act]');
      if(!btn) return;
      var act = btn.dataset.msAct;
      if(act === 'cancel'){ exitMs(); return; }
      var items = selectedItems();
      if(!items.length) return;
      if(act === 'fwd'){
        var targetWin = window, HM = null, depth = 0;
        while(depth < 5){
          try {
            if(!targetWin.parent || targetWin.parent === targetWin) break;
            targetWin = targetWin.parent;
          } catch(e) { break; }
          depth++;
          try { if(targetWin.Home && (targetWin.Home.msgActions || targetWin.Home.forwardToThread)) { HM = targetWin.Home; break; } } catch(e) {}
        }
        if(!HM) { try { HM = window.Home || (window.parent && window.parent.Home) || null; } catch(e) {} }
        if(!HM || (!HM.msgActions && typeof HM.forwardToThread !== 'function')){
          fwdToast('从桌面打开聊天后才能转发');
          return;
        }
        var payloads = [];
        items.forEach(function(it){
          /* 用存储里的原始消息转发：图片 / 表情包 / 语音 / 网页卡才不会被压成文字 */
          payloads.push(findMsg(it.id) || { kind: it.kind, text: it.text, img: it.img, sticker: it.stickerImg ? 1 : 0 });
        });
        exitMs();
        if(HM.msgActions && typeof HM.msgActions.pickForward === 'function'){
          HM.msgActions.pickForward(payloads, '聊天');
          return;
        }
        var okN = 0;
        payloads.forEach(function(payload){
          if(HM.forwardToThread && HM.forwardToThread(payload, '聊天')) okN++;
        });
        fwdToast(okN ? ('已转发 ' + okN + ' 条到短信 / 私信') : '这些内容转发不了');
        return;
      }
      if(act === 'fav'){
        setFav(items, true);
        exitMs();
        return;
      }
      if(act === 'del'){
        window.Y.util.confirm('删除消息', '删除选中的 ' + items.length + ' 条消息？', '删除').then(function(ok){
          if(ok){
            deleteMsgs(items);
            exitMs();
          }
        });
      }
    });
  }

  function selectedItems(){
    var out = [];
    chat.querySelectorAll('article.msg.ms-sel').forEach(function(a){
      var it = msgOf(a);
      if(it) out.push(it);
    });
    return out;
  }
  function addDots(){
    selectable.forEach(function(a){
      if(a.querySelector(':scope > .ms-dot')) return;
      var dot = document.createElement('span');
      dot.className = 'ms-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = '✓';
      a.appendChild(dot);
    });
  }
  function removeDots(){
    chat.querySelectorAll('article.msg > .ms-dot').forEach(function(d){ d.remove(); });
  }
  function syncMs(){
    var n = chat.querySelectorAll('article.msg.ms-sel').length;
    if(multiCount) multiCount.textContent = String(n);
    if(multiBar){
      multiBar.querySelectorAll('[data-ms-act="fwd"],[data-ms-act="fav"],[data-ms-act="del"]').forEach(function(b){
        b.disabled = n === 0;
      });
    }
  }
  function enterMs(start){
    buildMultiBar();
    selecting = true;
    chat.classList.add('ms-on');
    app.classList.add('ms-on');
    selectable = Array.prototype.slice.call(chat.querySelectorAll('article.msg:not(.typing):not(.blocked-ghost)'));
    selectable.forEach(function(a){ a.classList.remove('ms-sel'); });
    if(start && start.el){
      start.el.classList.add('ms-sel');
      if(start.el.scrollIntoView) start.el.scrollIntoView({ block: 'nearest' });
    }
    addDots();
    if(multiBar) multiBar.hidden = false;
    syncMs();
  }
  function exitMs(){
    selecting = false;
    chat.classList.remove('ms-on');
    app.classList.remove('ms-on');
    removeDots();
    chat.querySelectorAll('article.msg.ms-sel').forEach(function(a){ a.classList.remove('ms-sel'); });
    if(multiBar) multiBar.hidden = true;
  }

  /* 多选状态下点消息 = 勾选，不触发语音/链接等原行为 */
  chat.addEventListener('click', function(e){
    if(!selecting) return;
    var art = e.target.closest('article.msg');
    e.preventDefault();
    e.stopPropagation();
    if(!art || art.classList.contains('typing') || art.classList.contains('blocked-ghost')) return;
    art.classList.toggle('ms-sel');
    syncMs();
  }, true);

  var msEsc = function(e){
    if(e.key === 'Escape' && selecting) exitMs();
  };
  document.addEventListener('keydown', msEsc);

  /* ---------- 长按 / 右键 ---------- */
  var timer = null;
  var pressEl = null;
  var startX = 0, startY = 0;
  var suppressClick = false;
  var suppressTimer = null;
  var lastPointer = 'mouse';

  function pointerKind(e){
    var t = e && e.pointerType ? e.pointerType : '';
    if(!t && e && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) t = 'touch';
    return t || lastPointer || 'mouse';
  }
  function isTouchPointer(e){
    var t = pointerKind(e);
    return t === 'touch' || t === 'pen';
  }
  function hasSelectionIn(el){
    try {
      var sel = window.getSelection();
      if(!sel || sel.isCollapsed || !sel.rangeCount) return false;
      var node = sel.getRangeAt(0).commonAncestorContainer;
      var root = node && node.nodeType === 1 ? node : (node && node.parentNode);
      return !!(root && el && el.contains(root));
    } catch(e) { return false; }
  }
  function releaseSuppressSoon(){
    if(!suppressClick) return;
    if(suppressTimer) clearTimeout(suppressTimer);
    suppressTimer = setTimeout(function(){
      suppressTimer = null;
      suppressClick = false;
    }, 450);
  }

  function cancelPress(){
    if(timer){ clearTimeout(timer); timer = null; }
    pressEl = null;
  }
  chat.addEventListener('pointerdown', function(e){
    lastPointer = pointerKind(e);
    /* 鼠标左键按住也算长按（以前只认触屏，桌面按住没反应）；右键走 contextmenu */
    if(selecting || (e.button && e.button !== 0)) return;
    var art = e.target.closest('article.msg');
    if(!isMsg(art)) return;
    pressEl = art;
    startX = e.clientX;
    startY = e.clientY;
    if(timer) clearTimeout(timer);
    timer = setTimeout(function(){
      timer = null;
      var it = msgOf(pressEl);
      pressEl = null;
      if(!it) return;
      /* contextmenu 已经弹出同一消息的菜单：不再重复弹一次 */
      if(menuPop && menuPop.anchor === it.el && Date.now() - menuOpenedAt < 700) return;
      suppressClick = true;
      try { if(navigator.vibrate) navigator.vibrate(8); } catch(err) {}
      openMenu(it);
    }, 480);
  }, { passive: true });

  chat.addEventListener('pointermove', function(e){
    if(!timer) return;
    if(Math.abs(e.clientX - startX) > 9 || Math.abs(e.clientY - startY) > 9) cancelPress();
  }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev){
    chat.addEventListener(ev, function(){
      cancelPress();
      releaseSuppressSoon();
    }, { passive: true });
  });

  chat.addEventListener('click', function(e){
    if(!suppressClick) return;
    suppressClick = false;
    if(suppressTimer){ clearTimeout(suppressTimer); suppressTimer = null; }
    e.preventDefault();
    e.stopPropagation();
  }, true);

  chat.addEventListener('contextmenu', function(e){
    var art = e.target.closest('article.msg');
    if(!isMsg(art)) return;
    /* 桌面先划选文字再右键 → 放行浏览器原生菜单（复制 / 搜索等），没选区才弹站内菜单；
       触屏长按统一弹站内操作菜单 */
    if(!isTouchPointer(e) && hasSelectionIn(art)) return;
    e.preventDefault();
    /* contextmenu 先到就取消长按计时器；同一消息已开菜单不重开 */
    cancelPress();
    if(menuPop && menuPop.anchor === art && Date.now() - menuOpenedAt < 700) return;
    var it = msgOf(art);
    if(it) openMenu(it);
  });

  /* 引用发出去以后（core 调 takeQuote），引用条已由 takeQuote 清掉 */
  window.addEventListener('storage', function(e){
    if(e.key === KEY && selecting) syncMs();
  });
})();
