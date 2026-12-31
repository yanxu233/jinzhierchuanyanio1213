/* ============================================================
   yanio · 收藏
   - 消息下方只显示联系人的星标：★ 表示这条被联系人收藏了
   - 不再显示「我收藏」的额外星星，聊天里只用来回看联系人收藏
   - 联系人主要收藏我说的话，偶尔给自己的话标星强调
   - 收藏不秒回：按消息排一个 30 秒～5 分钟后的时间点，到点才亮星；
     开着聊天时 TA 也会偶尔翻回旧消息，事后补星
   - 和桌面「收藏」、TA 手机「TA 收藏」共用 yanio.chat.v1
   ============================================================ */
(function(){
  "use strict";

  /* 真实预览只读：不排收藏定时器、不给示例消息补写入 */
  if(window.YANIO_PREVIEW) return;

  var KEY = 'yanio.chat.v1';
  var chat = document.getElementById('chat');
  if(!chat) return;

  /* 等聊天记录从 IndexedDB 兜底读回、core.js 铺完首屏再接管收藏；
     否则会把旧存档当成唯一数据 mergeWrite 写回去。 */
  function boot(){
  var peerName = ((document.querySelector('.peer-name') || {}).textContent || '').trim() || '联系人';
  var meName = '用户';

  function read(){
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch(e){ return null; }
  }
  function write(){
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch(e){}
  }

  /* ---------- 时间 ---------- */
  function parseChip(chip){
    var now = new Date();
    var s = String(chip || '');
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if(s.indexOf('前天') >= 0) base.setDate(base.getDate() - 2);
    else if(s.indexOf('昨天') >= 0) base.setDate(base.getDate() - 1);
    else if(s.indexOf('今天') >= 0) { /* 今天 */ }
    else {
      var m = s.match(/(\d{1,2})\s*月\s*(\d{1,2})/);
      /* 直接用年月日构造，别先 setMonth 再 setDate：今天 31 号遇到 2 月 / 4 月会先溢出到 3 月 / 5 月；
         跨年时（1 月看到去年 12 月）往前退一年，别算成今年年底 */
      if(m){
        var mm = Number(m[1]) - 1, dd = Number(m[2]), yy = now.getFullYear();
        var cand = new Date(yy, mm, dd);
        if(cand.getTime() > base.getTime()) cand = new Date(yy - 1, mm, dd);
        base = cand;
      }
    }
    return base.getTime();
  }
  function parseAt(chip, time, fallback){
    var base = parseChip(chip) || fallback || Date.now();
    var m = String(time || '').match(/(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?/);
    if(!m) return base;
    var d = new Date(base);
    d.setHours(Number(m[1]), Number(m[2]), Number(m[3] || 0), 0);
    return d.getTime();
  }
  function timeOf(article){
    var meta = article.querySelector('.meta');
    var span = meta && meta.querySelector('span');
    return span ? span.textContent.trim() : '';
  }

  /* ---------- 内容 ---------- */
  function kindOf(article){
    if(article.querySelector('.packet-card')) return 'packet';
    if(article.querySelector('.bubble.card')) return 'card';
    if(article.querySelector('.bubble.voice')) return 'voice';
    return 'text';
  }
  function textOf(article){
    var pkt = article.querySelector('.packet-card');
    if(pkt){
      var bless = pkt.querySelector('.packet-bless');
      return '[红包] ' + ((bless && bless.textContent.trim()) || '恭喜发财，大吉大利');
    }
    var card = article.querySelector('.bubble.card .card-quote');
    if(card) return (card.textContent || '').replace(/\s+/g, ' ').trim();
    var voice = article.querySelector('.bubble.voice');
    if(voice){
      var dur = voice.querySelector('.dur');
      return '[语音]' + (dur ? ' ' + dur.textContent.trim() : '');
    }
    var b = article.querySelector('.bubble');
    return b ? (b.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  /* ---------- 先接上已有会话 ---------- */
  var saved = read();
  var savedById = {}, savedByText = {};
  if(saved && Array.isArray(saved.messages)){
    saved.messages.forEach(function(m){
      if(!m || !m.id) return;
      savedById[m.id] = m;
      var k = (m.from || 'ta') + '|' + String(m.text || '');
      if(!savedByText[k]) savedByText[k] = m;
    });
  }

  var data = saved || { v: 1, profile: {} };
  var msgs = [];
  var used = {};
  var chip = '';
  var idx = 0;
  Array.prototype.slice.call(chat.children).forEach(function(node){
    if(!node || node.nodeType !== 1) return;
    if(node.classList.contains('date-chip')){ chip = node.textContent.trim(); return; }
    if(node.tagName !== 'ARTICLE' || !node.classList.contains('msg') || node.classList.contains('typing')) return;
    var mid = node.dataset.mid || '';
    /* core.js 已按存储渲染出来的消息：原样保留，只补一次时间，别冲掉卡片/图片/语音字段 */
    if(mid && savedById[mid]){
      if(!savedById[mid].at) savedById[mid].at = parseAt(chip, timeOf(node), Date.now());
      used[mid] = 1;
      msgs.push(savedById[mid]);
      if(!node.dataset.at) node.dataset.at = String(savedById[mid].at || '');
      return;
    }
    /* 图片消息（相机照片等）没有存储记录时不要按文字重写，免得丢掉 img 字段 */
    if(node.querySelector('.msg-pic') || node.querySelector('.packet-card')) return;
    var from = node.classList.contains('right') ? 'me' : 'ta';
    var text = textOf(node);
    var id = mid || ('seed-' + idx);
    var old = savedById[id] || savedByText[from + '|' + text];
    var m = old ? Object.assign({}, old) : {};
    m.id = id;
    m.from = from;
    m.kind = old && old.card ? 'card' : kindOf(node);
    m.text = text;
    m.at = old && old.at ? old.at : parseAt(chip, timeOf(node), Date.now() - (40 - idx) * 60000);
    m.fav = !!(old && old.fav);
    m.taFav = old && old.taFav ? old.taFav : 0;
    if(old && old.taSelfFav) m.taSelfFav = old.taSelfFav;
    if(m.kind === 'voice' && !m.dur){
      var dEl = node.querySelector('.bubble.voice .dur');
      m.dur = (dEl && Number((dEl.textContent.split(':')[1] || '').trim())) || 4;
    }
    if(m.kind === 'card'){
      var q = node.querySelector('.card-quote');
      var lab = node.querySelector('.card-label');
      var no = node.querySelector('.card-no');
      var foot = node.querySelector('.card-foot span');
      var seal = node.querySelector('.card-seal');
      m.card = {
        label: lab ? lab.textContent.trim() : '随机字卡 · 抽取',
        no: no ? no.textContent.trim() : '',
        quote: q ? String(q.innerText || q.textContent).replace(/\s*\n\s*/g, '\n').trim() : text,
        foot: foot ? foot.textContent.trim() : '',
        seal: seal ? seal.textContent.trim() : '言'
      };
    }
    used[id] = 1;
    msgs.push(m);
    node.dataset.mid = id;
    node.dataset.at = String(m.at || '');
    node.dataset.yfReady = '1';
    idx++;
  });

  /* 星标完全由 TA 自己的行为产生，不再预置任何示例星标 */

  data.v = data.v || 1;
  data.profile = data.profile || {};
  data.profile.id = data.profile.id || 'ta';
  data.meta = data.meta || {};
  /* 旧版把“我”写死成「序」，并且每次加载都覆盖已保存的昵称；这里只补默认值 */
  if(!data.meta.namesV2){
    if(!data.profile.name || data.profile.name === 'TA' || data.profile.name === '言' || data.profile.name === '梦角') data.profile.name = '联系人';
    if(!data.profile.me || data.profile.me === '序' || data.profile.me === '我') data.profile.me = '用户';
    data.meta.namesV2 = true;
  }
  data.profile.name = data.profile.name || '联系人';
  data.profile.me = data.profile.me || '用户';
  data.meta.cardSeeded = true;
  data.meta.taFavSeeded = true;
  if(!data.meta.used) data.meta.used = {};
  /* 存储里有、这页 DOM 里没有的消息（别处刚写入 / 这页没渲染到的）也不能丢；
     相机照片和网页卡都按它们自己的顺序留着，不再统一挪到会话末尾 */
  if(saved && Array.isArray(saved.messages)){
    saved.messages.forEach(function(m){
      if(!m || !m.id || used[m.id]) return;
      msgs.push(m);
    });
  }
  data.messages = msgs;

  /* 合并写：只补自己知道的字段，别用一份旧快照把别处刚写的消息冲掉
     （桌面「发给 TA」、手机端、聊天页自己都在写同一个键）。 */
  function mergeWrite(){
    var now = read();
    if(!now || !Array.isArray(now.messages)) now = data;
    if(!Array.isArray(now.messages)) now.messages = [];
    var index = {};
    now.messages.forEach(function(m){ if(m && m.id) index[m.id] = m; });
    data.messages.forEach(function(m){
      if(!m || !m.id) return;
      var cur = index[m.id];
      if(!cur){ now.messages.push(m); return; }
      cur.fav = !!m.fav;
      if(m.taFav) cur.taFav = m.taFav;
      if(m.taSelfFav) cur.taSelfFav = m.taSelfFav;
      if(!cur.at && m.at) cur.at = m.at;
      if(!cur.card && m.card) cur.card = m.card;
      if(!cur.dur && m.dur) cur.dur = m.dur;
      if(!cur.img && m.img) cur.img = m.img;
      if(!cur.text && m.text) cur.text = m.text;
    });
    now.v = now.v || 1;
    now.profile = now.profile || data.profile || {};
    now.meta = now.meta || data.meta || {};
    data = now;
    write();
  }
  mergeWrite();

  /* ---------- 星标 ---------- */
  function byId(id){
    for(var i = 0; i < data.messages.length; i++){
      if(data.messages[i].id === id) return data.messages[i];
    }
    return null;
  }
  function paint(article, m){
    var meta = article.querySelector('.meta');
    if(!meta) return;
    var hadTa = !!meta.querySelector('.yf-ta');
    var old = meta.querySelectorAll('.yf-star,.yf-ta,.yf-mine');
    for(var i = 0; i < old.length; i++) old[i].remove();
    /* 我收藏的（长按 → 收藏 / 多选收藏）：浅金空心星 */
    if(m.fav){
      var mine = document.createElement('span');
      mine.className = 'yf-mine';
      mine.setAttribute('title', '我收藏的');
      mine.setAttribute('aria-label', '我收藏的');
      mine.textContent = '☆';
      meta.appendChild(mine);
    }
    if(m.taFav || m.taSelfFav){
      var s = document.createElement('span');
      s.className = 'yf-ta' + (hadTa ? '' : ' is-new');
      s.setAttribute('title', m.taSelfFav && !m.taFav ? '联系人收藏了自己的话' : '联系人收藏');
      s.setAttribute('aria-label', '联系人收藏');
      s.textContent = '★';
      meta.appendChild(s);
    }
    /* 同段合并时让带收藏星 / 发送标识的 meta 仍然显示（不依赖 :has()） */
    meta.classList.toggle('has-mark', !!meta.querySelector('.via-mark,.yf-ta,.yf-mine'));
  }
  function paintAll(){
    Array.prototype.slice.call(chat.querySelectorAll('article.msg')).forEach(function(a){
      var m = a.dataset.mid ? byId(a.dataset.mid) : null;
      if(m) paint(a, m);
    });
  }
  paintAll();

  /* ---------- 联系人什么时候收藏 ----------
     不是消息一落地就亮星：按消息算一个「过一会儿再翻到」的时间点，
     30 秒到 5 分钟之间。到点才把 taFav 写进存储并亮星；
     时间点由消息 id 决定，所以刷新、重开聊天后仍然对得上。 */
  var FAV_MIN = 30 * 1000;
  var FAV_MAX = 5 * 60 * 1000;
  /* 超过这个时长的旧消息不在进页面时补星，留给 reviewOld 慢慢翻，
     免得一打开旧会话就亮一整排星 */
  var FAV_WINDOW = 10 * 60 * 1000;
  var favTimers = {};

  function hash32(str){
    var s = String(str || '');
    var h = 2166136261;
    for(var i = 0; i < s.length; i++){
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function favable(m){
    return !!m && (m.kind === 'text' || m.kind === 'card') && !!(m.text && String(m.text).trim());
  }
  /* 0 = 这条不会被收藏；否则是计划收藏的时间戳 */
  function favCfg(){
    try {
      var cid = data && data.profile && data.profile.id ? String(data.profile.id) : '';
      if(window.Y && Y.fav && Y.fav.cfg) return Y.fav.cfg(cid || undefined);
      if(window.Y && Y.reply && Y.reply.load){
        var f = (Y.reply.load(cid || undefined) || {}).fav || {};
        return {
          on: f.on !== false,
          msgMinePct: isFinite(Number(f.msgMinePct)) ? Number(f.msgMinePct) : 55,
          msgSelfPct: isFinite(Number(f.msgSelfPct)) ? Number(f.msgSelfPct) : 12
        };
      }
    } catch(e) {}
    return { on: true, msgMinePct: 55, msgSelfPct: 12 };
  }
  function favFieldOf(m){ return m && m.from === 'me' ? 'taFav' : 'taSelfFav'; }
  /* 这条消息按配置与概率是否会被联系人收藏（不看时间窗口，供旧消息回翻复用） */
  function favRoll(m, c){
    if(!c || !c.on) return false;
    if(!favable(m) || m.taFav || m.taSelfFav) return false;
    var seed = hash32(String(m.id || '') + '|fav');
    var pct = m.from === 'me' ? c.msgMinePct : c.msgSelfPct;
    return (seed % 100) < pct;
  }
  function planAt(m){
    var c = favCfg();
    if(!c.on) return 0;
    if(!favable(m) || m.taFav || m.taSelfFav) return 0;
    var at = Number(m.at) || 0;
    if(!at || Date.now() - at > FAV_WINDOW) return 0;
    if(!favRoll(m, c)) return 0;
    var jitter = hash32(String(m.id || '') + '|when') % 1000;
    return at + FAV_MIN + Math.floor(jitter / 1000 * (FAV_MAX - FAV_MIN));
  }
  /* 到点：按发送人写 taFav / taSelfFav 并只给这一条补星 */
  function starNow(id, when){
    var doc = read();
    if(!doc || !Array.isArray(doc.messages)) return;
    var hit = null;
    doc.messages.forEach(function(m){ if(m && m.id === id && !m.taFav && !m.taSelfFav) hit = m; });
    if(!hit) return;
    hit[favFieldOf(hit)] = Number(when) || Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch(e){}
    data = doc;
    var el = chat.querySelector('article.msg[data-mid="' + id + '"]');
    if(el) paint(el, hit);
  }
  function viewIdle(){
    return document.documentElement.classList.contains('yanio-view-idle');
  }
  function armFav(id, delay){
    if(favTimers[id]) return;
    delay = Math.max(60, Math.min(delay, 10 * 60 * 1000));
    favTimers[id] = setTimeout(function(){
      delete favTimers[id];
      if(viewIdle()) return;
      var m = byId(id);
      if(!m || m.taFav || m.taSelfFav) return;
      var c = favCfg();
      if(!c.on || !favRoll(m, c)) return;
      var at = planAt(m);
      if(at && at > Date.now()){ armFav(id, at - Date.now()); return; }
      starNow(id, at || Date.now());
    }, delay);
  }
  /* 已经到点的补上，还没到点的排定时器 */
  function scheduleFavs(){
    if(viewIdle() || document.hidden) return;
    var now = Date.now();
    var due = {};
    var changed = false;
    var list = (data && Array.isArray(data.messages)) ? data.messages : [];
    list.forEach(function(m){
      if(!m || m.taFav || m.taSelfFav) return;
      var at = planAt(m);
      if(!at) return;
      if(at <= now){ due[m.id] = { at: at, field: favFieldOf(m) }; changed = true; return; }
      armFav(m.id, at - now);
    });
    if(!changed) return;
    var doc = read();
    if(doc && Array.isArray(doc.messages)){
      doc.messages.forEach(function(m){
        var d = m && due[m.id];
        if(d && !m.taFav && !m.taSelfFav) m[d.field] = d.at;
      });
      try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch(e){}
      data = doc;
    }
    paintAll();
  }
  scheduleFavs();
  setInterval(scheduleFavs, 30000);
  document.addEventListener('visibilitychange', function(){
    if(!document.hidden) scheduleFavs();
  });

  /* 事后翻聊天记录：开着聊天时偶尔翻回旧消息，隔一会儿补一颗星；
     同样遵守收藏总开关与概率设置，关掉 / 概率 0 时绝不补星 */
  var reviewTimer = null;
  function reviewOld(){
    if(viewIdle() || document.hidden) return;
    if(Math.random() > 0.35) return;
    var c = favCfg();
    if(!c.on) return;
    var now = Date.now();
    var pool = (data.messages || []).filter(function(m){
      if(!favRoll(m, c)) return false;
      return m.at && now - m.at > 90 * 1000;
    });
    if(!pool.length) return;
    var mine = pool.filter(function(m){ return m.from === 'me'; });
    var bag = (mine.length && Math.random() < 0.8) ? mine : pool;
    var pick = bag[Math.floor(Math.random() * bag.length)];
    if(!pick || !pick.id) return;
    var docCid = String((data && data.profile && data.profile.id) || '');
    if(reviewTimer) clearTimeout(reviewTimer);
    reviewTimer = setTimeout(function(){
      reviewTimer = null;
      /* 定时期间切了联系人：别拿旧联系人的消息 id 去给新联系人补星 */
      var curCid = String((data && data.profile && data.profile.id) || '');
      if(docCid && curCid && docCid !== curCid) return;
      starNow(pick.id, Date.now());
    }, 4000 + Math.random() * 12000);
  }
  setInterval(reviewOld, 100000);

  /* 桌面把聊天 iframe 藏在后面预热时定时器不干活；掀开时一次性补齐到点的星标 */
  window.addEventListener('message', function(e){
    if(!e || e.data !== 'yanio:shown' || viewIdle()) return;
    try {
      var s = read();
      if(s && Array.isArray(s.messages)) data = s;
      paintAll();
      scheduleFavs();
    } catch(err){}
  });

  /* core.js 把新消息写进存储后，重读一遍再补星标（它写的字段原样保留） */
  document.addEventListener('yanio-chat-persisted', function(){
    var s = read();
    if(s && Array.isArray(s.messages)) data = s;
    paintAll();
    scheduleFavs();
  });

  /* ---------- 新消息：写入同一份收藏数据 ---------- */
  var seq = 0;
  function newId(){ return 'dyn-' + Date.now().toString(36) + '-' + (seq++); }

  function handleNew(article){
    if(!article || article.classList.contains('typing')) return;
    if(article.dataset.yfReady){
      /* 分页翻出来的旧消息：存储里已经有它，补一下星标就行，不再重复入库 */
      var old = article.dataset.mid ? byId(article.dataset.mid) : null;
      if(old) paint(article, old);
      return;
    }
    var from = article.classList.contains('right') ? 'me' : 'ta';
    var m = {
      id: newId(),
      from: from,
      kind: kindOf(article),
      text: textOf(article),
      at: Date.now(),
      fav: false,
      taFav: 0
    };
    article.dataset.mid = m.id;
    article.dataset.yfReady = '1';
    data.messages.push(m);
    mergeWrite();
    paint(article, m);
    /* 星标交给 scheduleFavs 按时间区间排，不再落地就点亮 */
    scheduleFavs();
  }

  var mo = new MutationObserver(function(list){
    list.forEach(function(mu){
      Array.prototype.slice.call(mu.addedNodes).forEach(function(node){
        if(!node || node.nodeType !== 1) return;
        if(node.matches && node.matches('article.msg')) handleNew(node);
        else if(node.querySelectorAll){
          Array.prototype.slice.call(node.querySelectorAll('article.msg')).forEach(handleNew);
        }
      });
    });
  });
  mo.observe(chat, { childList: true });

  /* 桌面收藏 / TA 手机改了星标，这里跟着亮起来 */
  window.addEventListener('storage', function(e){
    if(e.key !== KEY) return;
    var s = read();
    if(!s || !Array.isArray(s.messages)) return;
    /* 切换联系人：根聊天档案换成另一位，整份收藏数据跟着换成新联系人的，旧定时器作废 */
    if(String((s.profile && s.profile.id) || '') !== String((data && data.profile && data.profile.id) || '')){
      Object.keys(favTimers).forEach(function(id){ clearTimeout(favTimers[id]); });
      favTimers = {};
      if(reviewTimer){ clearTimeout(reviewTimer); reviewTimer = null; }
      data = s;
      paintAll();
      scheduleFavs();
      return;
    }
    var map = {};
    s.messages.forEach(function(m){
      if(!m || !m.id) return;
      map[m.id] = m;
      /* 新发来的相机照片也并入聊天记录，避免下次写回时把它冲掉 */
      if(String(m.id).indexOf('cam-') === 0 && !byId(m.id)) data.messages.push(m);
    });
    data.messages.forEach(function(m){
      var n = map[m.id];
      if(n){ m.fav = !!n.fav; m.taFav = n.taFav || 0; m.taSelfFav = n.taSelfFav || 0; }
    });
    paintAll();
    scheduleFavs();
  });

  /* 清空聊天：内存里也一起清空，别在下次写入时复活 */
  document.addEventListener('yanio-chat-cleared', function(){
    data.messages = [];
  });
  }
  var cs = window.Y && window.Y.chatStore;
  if(cs && cs.ready && typeof cs.ready.then === 'function') cs.ready.then(boot);
  else boot();
})();
