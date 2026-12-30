/* ============================================================
   yanio · 聊天美化
   昵称 / 聊天壁纸 / 顶栏与输入栏 / 气泡外观，全部存在本机
   壁纸写入沿用 yanio.chat.style.v1，新字段都是可缺省的。
   ============================================================ */
(function(){
  "use strict";
  var KEY = 'yanio.chat.style.v1';
  var CHAT_KEY = 'yanio.chat.v1';
  var NAMES_KEY = 'yanio.chat.names.v2';
  /* 预览容器里跑的是同一个聊天页（?preview=1）。它只读聊天数据，不跑回复与定时写入；
     设置页每次保存后主动刷新这些 iframe，同源 storage 事件也会让它们自己跟上。 */
  var PREVIEW = !!window.YANIO_PREVIEW;
  var liveFrames = [];
  var D = {
    peer: '联系人', me: '用户', bg: '', fit: 'cover',
    bgList: [], bgIdx: -1,
    peerAvatar: '', meAvatar: '',
    avatarShape: 'rounded', avaGlow: true, avaSize: 40,
    fontFile: '',
    bgX: 50, bgY: 50, bgScale: 100,
    barsFull: false, headOp: 100, inputOp: 100, barsV: 3,
    /* 顶栏按钮（yanio / ⋯）的白玻璃遮罩：默认跟原来一样带着；
       关掉后按钮没有底，聊天记录可以直接从按钮底下滚过去（美化里可切）。 */
    pillMask: true,
    /* 顶栏搜索键默认隐藏（美化 → 顶栏 / 输入栏可打开显示；⋯ 设置里也能直接搜索） */
    showSearch: false,
    receipts: true,
    bubbleOn: false,
    inBg: 'rgba(255,255,255,.9)', inInk: '#26241f',
    outBg: 'rgba(240,236,226,.94)', outInk: '#26241f',
    radius: 18, fontSize: 15,
    bubbleAlpha: 100, bubblePad: 18, metaInk: '',
    fontFamily: '', fontCss: '', bubbleCss: '',
    layout: 'inline', groupMin: 5, timeline: true, tlStyle: 'pill', timeFmt: 'hms', msgGap: 19
  };
  var fontCache = {};
  /* 上传字体是十几 MB 的 base64。整串塞进 @font-face 的 url("data:…")，
     改一次字号 / 气泡都要重新拼这么长的字符串，两个预览 iframe 还各存一份，
     手机上是实打实的卡。超过 200 万字符先转 blob: URL（长度几十字节），
     转完把 fontCache 换成 blob 地址，base64 那串就能被回收。 */
  var FONT_INLINE_MAX = 2000000;
  var fontUrls = {};   // ref -> blob: URL
  var fontWait = {};   // ref -> 等着首帧的 applyCustomCss 回调
  var fontDead = {};   // ref -> true，转失败过，别再试
  function fontSrc(ref, data, cb){
    if(!data) return '';
    if(data.indexOf('data:') !== 0) return data;
    if(data.length <= FONT_INLINE_MAX) return data;
    if(fontUrls[ref]) return fontUrls[ref];
    if(fontDead[ref]) return data;
    if(fontWait[ref]){ if(cb) fontWait[ref].push(cb); return ''; }
    if(!(window.fetch && window.Blob && window.URL && window.URL.createObjectURL)){ fontDead[ref] = true; return data; }
    fontWait[ref] = cb ? [cb] : [];
    var finish = function(url){
      var q = fontWait[ref] || [];
      delete fontWait[ref];
      if(url) fontUrls[ref] = url; else fontDead[ref] = true;
      q.forEach(function(fn){ try { fn(url || ''); } catch(e) {} });
    };
    fetch(data).then(function(r){ return r.blob(); }).then(function(b){
      try { finish(URL.createObjectURL(b)); } catch(e) { finish(''); }
    }, function(){ finish(''); });
    return '';
  }
  function dropFontUrl(ref){
    if(!ref) return;
    if(fontUrls[ref]){ try { URL.revokeObjectURL(fontUrls[ref]); } catch(e) {} delete fontUrls[ref]; }
    delete fontWait[ref];
    delete fontDead[ref];
  }
  /* 头像只在「本页真的换过」时才回写。聊天 iframe 常年挂在后台预热，
     它内存里的 st 可能是进站那一刻的旧值；不设闸门的话，随便保存一次外观
     就会把桌面「形象」刚换上的头像覆盖回空 —— 看着就像「头像传不上去」。 */
  var avaTouched = { meAvatar: false, peerAvatar: false };
  /* 气泡 CSS 的类名映射表：必须在顶部先初始化，
     因为下面 var st = load() 后立刻会 applyCustomCss()。 */
  var BC_OUT = [
    'message-sent', 'message-me', 'message-mine', 'chat-me', 'msg-me', 'msg-sent', 'sent',
    'mine', 'me', 'left', 'my-bubble', 'bubble-mine', 'bubble-self', 'self', 'myself', 'sender',
    'bubble-left', 'msg-left', 'message-left', 'chat-left'
  ];
  var BC_IN = [
    'message-received', 'received', 'message-you', 'message-friend', 'chat-you', 'chat-friend',
    'msg-you', 'msg-recv', 'msg-incoming', 'incoming', 'friend', 'other', 'right', 'you',
    'bubble-other', 'partner-bubble', 'them', 'recipient', 'guest', 'receiver',
    'bubble-right', 'msg-right', 'message-right', 'chat-right'
  ];
  var BC_SH = [
    'chat-bubble', 'message-bubble', 'msg-bubble', 'text-bubble', 'word-bubble', 'chat-text', 'bubble'
  ];
  var st = load();
  applyReceipts();
  applyCustomCss();

  /* 桌面【设置 → 形象】改的是同一份昵称 / 头像：嵌在桌面 iframe 里时，
     父页写入 localStorage 会在本页触发 storage，收起来也能即时换掉。
     外观键变化时把壁纸 / 气泡 / 栏位 / 自定义 CSS 也一起重刷，预览 iframe 靠这条路径跟随。 */
  let lastRefreshCid = '';
  function refreshIdentityAll(){
    var nextCid = activeCid();
    if(lastRefreshCid && nextCid && lastRefreshCid !== nextCid){
      /* 联系人切换瞬间先把旧联系人的壁纸删除收尾 / 清掉撤销态，别把 A 的壁纸撤销进 B */
      try { if(typeof finalizeBgDelete === 'function') finalizeBgDelete(); } catch(err) {}
    }
    lastRefreshCid = nextCid;
    st = load();
    applyNames();
    applyAvatars();
    applyBg();
    applyBubbles();
    applyBars();
    applyCustomCss();
    syncBubbleUI();
    applyReceipts();
    applyLayout();
  }
  window.addEventListener('storage', function(e){
    if(!e || (e.key !== KEY && e.key !== CHAT_KEY)) return;
    refreshIdentityAll();
  });
  /* 多联系人切换 / 改名 / 换头像：通讯录注册表同步与聊天档案同步的先后顺序
     不同浏览器 / iframe 可能反过来，统一收到后重读一次，别让顶栏停在旧名片上。 */
  function onContactsEvent(e){
    const d = e && e.detail || {};
    if(e && e.type === 'yanio:contacts-changed' && (d.reason === 'chat' || d.reason === 'add')) return;
    /* 切换联系人前先把旧联系人的壁纸删除收尾 / 清掉撤销态，别让撤销把 A 的壁纸塞进 B */
    try { if(typeof finalizeBgDelete === 'function') finalizeBgDelete(); } catch(err) {}
    try { refreshIdentityAll(); } catch(err) {}
  }
  window.addEventListener('yanio:contact-switched', onContactsEvent);
  window.addEventListener('yanio:contacts-changed', onContactsEvent);
  window.addEventListener('yanio:identity', onContactsEvent);
  /* 旧壁纸迁进 IndexedDB / 媒体库加载完：bgList 里的 mref 这时才解析得出地址 */
  function onMediaSync(){
    st = load();
    applyAvatars();
    applyBg();
  }
  window.addEventListener('yanio-media-ready', onMediaSync);
  window.addEventListener('yanio-media-updated', onMediaSync);

  function $(id){ return document.getElementById(id); }
  var esc = (window.Y && window.Y.util && window.Y.util.esc) || function(s){ return String(s == null ? '' : s); };
  function num(v, def, min, max){
    var n = Number(v);
    if(!isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  function activeCid(){
    try {
      var d = JSON.parse(localStorage.getItem(CHAT_KEY) || 'null');
      if(d && d.profile && d.profile.id) return String(d.profile.id);
    } catch(e) {}
    try { if(window.Y && Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta'); } catch(e) {}
    return 'ta';
  }
  function styleDoc(){
    var raw = null, o = {};
    try {
      raw = localStorage.getItem(KEY);
      o = raw ? JSON.parse(raw) : {};
    } catch(e) { o = {}; raw = null; }
    if(!o || typeof o !== 'object' || Array.isArray(o)){ o = {}; raw = null; }
    return { doc: o, raw: raw };
  }
  function load(){
    var sd = styleDoc(), doc = sd.doc, raw = sd.raw;
    var cid = activeCid();
    var o = doc;
    if(cid !== 'ta'){
      var b = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact[cid] : null;
      o = (b && typeof b === 'object') ? b : {};
      raw = (b && typeof b === 'object') ? '1' : null;
    }
    var hasRecord = !!(raw && Object.keys(o).length);
    var out = {}, k;
    for(k in D) out[k] = D[k];
    /* 只认本页认识的字段：头像库 / 昵称库 / 自动轮换等桌面字段不能被这里写丢 */
    for(k in D) if(o[k] !== undefined) out[k] = o[k];
    out.bgX = num(out.bgX, 50, 0, 100);
    out.bgY = num(out.bgY, 50, 0, 100);
    out.bgScale = num(out.bgScale, 100, 100, 300);
    out.headOp = num(out.headOp, 100, 0, 100);
    out.inputOp = num(out.inputOp, 100, 0, 100);
    /* 栏位默认恢复成不透明纸底（100% / 100%）：
       之前几版的默认组合（0/0、0/100、100/0、92/92）会让聊天记录直接透到顶栏和输入栏后面，
       看着像栏位莫名其妙消失了。这里一次性迁回 100/100，之后用户自己调回任何值都不再覆盖。
       barsV 写进 D 才会随 byContact 存档一起保存，避免多联系人每次加载都重跑迁移。 */
    out.barsV = 3;
    if(!(Number(o.barsV) >= 3)){
      var oh = num(o.headOp, -1, 0, 100), oi = num(o.inputOp, -1, 0, 100);
      if(oh === -1 || oh === 92) oh = D.headOp;
      if(oi === -1 || oi === 92) oi = D.inputOp;
      if((oh === 0 && oi === 0) || (oh === 0 && oi === 100) || (oh === 100 && oi === 0)){
        oh = D.headOp; oi = D.inputOp;
      }
      out.headOp = oh; out.inputOp = oi;
    }
    out.barsFull = !!out.barsFull;
    out.pillMask = !!out.pillMask;
    out.showSearch = out.showSearch === true;
    /* 消息回执默认开；只有明确写过 false 才关闭 */
    out.receipts = out.receipts !== false;
    out.fontSize = num(out.fontSize, 15, 12, 22);
    out.bubbleAlpha = num(out.bubbleAlpha, 100, 0, 100);
    out.bubblePad = num(out.bubblePad, 18, 8, 26);
    out.metaInk = typeof out.metaInk === 'string' ? out.metaInk.slice(0, 24) : '';
    /* 壁纸图库：最多 12 张；老的单张 bg 自动迁进列表，之后只读写 bgList */
    out.bgList = Array.isArray(out.bgList)
      ? out.bgList.filter(function(s){ return typeof s === 'string' && s; }).slice(-12)
      : [];
    if(!out.bgList.length && typeof out.bg === 'string' && out.bg){ out.bgList = [out.bg]; }
    out.bg = '';
    out.bgIdx = num(out.bgIdx, out.bgList.length ? 0 : -1, -1, Math.max(-1, out.bgList.length - 1));
    out.fontFile = typeof out.fontFile === 'string' ? out.fontFile : '';
    out.avatarShape = out.avatarShape === 'circle' ? 'circle' : out.avatarShape === 'square' ? 'square' : 'rounded';
    out.avaGlow = out.avaGlow !== false;
    out.avaSize = num(out.avaSize, 40, 28, 56);
    out.fontFamily = typeof out.fontFamily === 'string' ? out.fontFamily.slice(0, 60) : '';
    out.fontCss = typeof out.fontCss === 'string' ? out.fontCss.slice(0, 4000) : '';
    out.bubbleCss = typeof out.bubbleCss === 'string' ? out.bubbleCss.slice(0, 8000) : '';
    /* 布局 / 时间轴：老数据没有这些字段时全部取默认值 */
    out.layout = out.layout === 'stack' ? 'stack' : 'inline';
    out.groupMin = num(out.groupMin, 5, 0, 60);
    out.timeline = out.timeline !== false;
    out.tlStyle = ['pill', 'plain', 'line'].indexOf(out.tlStyle) >= 0 ? out.tlStyle : 'pill';
    /* 时间精度：新用户默认精确到秒（hms）；老存档没有这个字段时保持原来的时分，不替用户改。
       这里的判断结果顺手写回存档，和 core.js 读到的口径保持一致。 */
    if(o.timeFmt === 'hm' || o.timeFmt === 'hms'){
      out.timeFmt = o.timeFmt;
    }else{
      out.timeFmt = hasRecord ? 'hm' : 'hms';
    }
    if(o.timeFmt !== out.timeFmt){
      try {
        var doc0 = styleDoc().doc;
        var cid0 = activeCid();
        var fmtRaw;
        if(cid0 === 'ta') fmtRaw = hasRecord ? doc0 : {};
        else {
          if(!doc0.byContact || typeof doc0.byContact !== 'object') doc0.byContact = {};
          if(!doc0.byContact[cid0] || typeof doc0.byContact[cid0] !== 'object') doc0.byContact[cid0] = {};
          fmtRaw = doc0.byContact[cid0];
        }
        fmtRaw.timeFmt = out.timeFmt;
        var writeFmt = function(){
          if(cid0 === 'ta') localStorage.setItem(KEY, JSON.stringify(fmtRaw));
          else localStorage.setItem(KEY, JSON.stringify(doc0));
        };
        if(window.Y && window.Y.util && window.Y.util.quiet) window.Y.util.quiet(writeFmt);
        else writeFmt();
      } catch(e) {}
    }
    out.msgGap = num(out.msgGap, 19, 8, 34);
    /* 头像收 dataURL 或媒体库 mref（新版统一存 mref）；别的手写值一律当没设置，避免把页面撑坏 */
    ['peerAvatar', 'meAvatar'].forEach(function(k){
      if(typeof out[k] !== 'string' || !/^(?:data:image\/|mref:)/i.test(out[k]) || out[k].length > 1600000) out[k] = '';
    });
    /* 旧默认的「玻璃」气泡是给深色极光底的（白字半透明），在浅色纸面上看不见；
       只有原封不动没改过的旧默认才迁到浅色玻璃，用户自己调过的颜色不动。 */
    if(out.inBg === 'rgba(255,255,255,.16)' && out.inInk === '#faf7f0'){
      out.inBg = D.inBg; out.inInk = D.inInk;
    }
    if(['cover','contain','tile','stretch'].indexOf(out.fit) < 0) out.fit = 'cover';
    try {
      if(!localStorage.getItem(NAMES_KEY)){
        if(!out.me || out.me === '序' || out.me === '我') out.me = '用户';
        if(!out.peer) out.peer = '联系人';
        localStorage.setItem(NAMES_KEY, '1');
      }
    } catch(e) {}
    /* 默认昵称就是「用户」：外观键里残留的旧默认「序 / 我」在这里统一归位 */
    if(!out.me || out.me === '序' || out.me === '我') out.me = '用户';
    return out;
  }
  function save(){
    try {
      /* 合并写：只覆盖本页管的外观字段，保留桌面「形象」写的头像库 / 昵称库 / 轮换配置。
         每位联系人的聊天外观独立存 byContact.<charId>，默认联系人沿用顶层字段。 */
      var cur = styleDoc().doc;
      var cid = activeCid();
      if(cid === 'ta'){
        for(var k in st){
          if((k === 'meAvatar' || k === 'peerAvatar') && !avaTouched[k]) continue;
          cur[k] = st[k];
        }
      } else {
        if(!cur.byContact || typeof cur.byContact !== 'object') cur.byContact = {};
        var bucket = (cur.byContact[cid] && typeof cur.byContact[cid] === 'object') ? cur.byContact[cid] : {};
        for(var k2 in st){
          if(k2 === 'peer' || k2 === 'me' || k2 === 'peerAvatar' || k2 === 'meAvatar') continue;
          if(!Object.prototype.hasOwnProperty.call(D, k2)) continue;
          bucket[k2] = st[k2];
        }
        cur.byContact[cid] = bucket;
      }
      if(window.Y && window.Y.store && window.Y.store.saveRaw){
        if(!window.Y.store.saveRaw(KEY, cur)) return false;
      } else localStorage.setItem(KEY, JSON.stringify(cur));
      if(!PREVIEW) setTimeout(refreshLive, 0);
      return true;
    }
    catch(e) { return false; }
  }
  function chatData(){
    try {
      var raw = localStorage.getItem(CHAT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch(e) { return null; }
  }
  function writeChat(d){
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(d)); } catch(e) {}
  }
  function identApi(){
    try { return window.Y && window.Y.store && window.Y.store.identity ? window.Y.store.identity : null; }
    catch(e) { return null; }
  }
  function contactsApi(){
    try { return window.Y && Y.contacts ? Y.contacts : null; } catch(e) { return null; }
  }
  function peerName(){
    var C = contactsApi();
    if(C && typeof C.name === 'function'){
      try { var n = C.name(activeCid(), 'chat'); if(n) return String(n); } catch(e) {}
    }
    var ID = identApi();
    if(ID){ var v = ID.get('chat', activeCid()); if(v && v.peer) return v.peer; }
    var d = chatData();
    return (d && d.profile && d.profile.name) || st.peer || '联系人';
  }
  /* 联系人账号昵称：只作聊天账号资料，聊天顶栏和其他页面仍显示通讯录固定昵称 */
  function peerAccountNick(){
    var C = contactsApi();
    if(C && typeof C.accountNick === 'function'){
      try { return String(C.accountNick(activeCid(), 'chat') || ''); } catch(e) {}
    }
    return '';
  }
  function meName(){
    var ID = identApi();
    if(ID){ var w = ID.get('chat', activeCid()); if(w && w.me) return w.me; }
    var d = chatData();
    var v = String((d && d.profile && d.profile.me) || st.me || '').trim();
    /* 默认昵称就是「用户」；旧版写死的「序」属于默认值，不显示成名字 */
    if(!v || v === '我' || v === '序') v = '用户';
    return v;
  }
  function initial(name, fallback){
    var s = String(name || '').trim();
    if(!s) return fallback;
    var ch = Array.from(s)[0];
    return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
  }
  function setVar(k, v){ document.documentElement.style.setProperty(k, v); }
  function setText(id, v){
    var el = $(id);
    if(el && el.textContent !== String(v)) el.textContent = v;
  }

  /* ---------------- 昵称 ---------------- */
  function applyNames(){
    var pn = peerName(), mn = meName(), pi = initial(pn, '联'), mi = initial(mn, '用');
    var nameEl = document.querySelector('.peer-name');
    if(nameEl && nameEl.textContent !== pn) nameEl.textContent = pn;
    setText('csPvName', pn);
    document.querySelectorAll('.avatar-yan i').forEach(function(el){ if(el.textContent !== pi) el.textContent = pi; });
    document.querySelectorAll('.avatar-xu i').forEach(function(el){ if(el.textContent !== mi) el.textContent = mi; });
    document.title = pn + ' · yanio';
    var pe = $('csPeer'), me = $('csMe');
    if(pe && document.activeElement !== pe){
      pe.value = peerAccountNick() || pn;
      pe.placeholder = pn;
    }
    if(me && document.activeElement !== me) me.value = mn;
  }
  function setNames(which, value){
    var rawV = String(value || '').trim();
    var v = rawV;
    if(!v) v = which === 'peer' ? '联系人' : '用户';
    if(which === 'peer'){
      var C = contactsApi();
      if(C && typeof C.setAccountNick === 'function'){
        var pn = peerName();
        var nickVal = (!rawV || rawV === pn) ? '' : rawV;
        if(!C.setAccountNick(activeCid(), 'chat', nickVal)){
          if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('账号昵称这次没保存上，请稍后再试');
          applyNames();
          return;
        }
        applyNames();
        if(!PREVIEW && window.Y && Y.util && Y.util.toast){
          Y.util.toast(nickVal ? '聊天账号昵称已保存；聊天仍显示通讯录昵称「' + pn + '」' : '聊天仍显示通讯录昵称「' + pn + '」');
        }
        return;
      }
    }
    var ID = identApi();
    if(ID && ID.setName){
      /* 写「聊天」这一套（共用池模式会同步三处）；改名同时收进聊天昵称库 */
      if(!ID.setName('chat', which, v, { remember: true, contactId: activeCid() })){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('昵称这次没保存上，请稍后再试');
        applyNames();
        return;
      }
    }else{
      if(which === 'peer') st.peer = v; else st.me = v;
      var d = chatData();
      if(d && d.profile){
        if(which === 'peer') d.profile.name = v; else d.profile.me = v;
        writeChat(d);
      }
      save();
    }
    if(which === 'peer') st.peer = v; else st.me = v;
    if(!PREVIEW) setTimeout(refreshLive, 0);
    applyNames();
  }

  /* ---------------- 头像 ----------------
     图片压成小方图存 dataURL（和壁纸同一个键，字段可缺省）。
     CSS 变量交给 settings.css 铺到顶栏与每条消息头像上。 */
  function avaKey(which){ return which === 'peer' ? 'peerAvatar' : 'meAvatar'; }
  function avaSrc(v){
    if(!v || typeof v !== 'string') return '';
    if(v.indexOf('mref:') === 0){
      try {
        var M = window.Y && window.Y.store && window.Y.store.media;
        if(M){
          var u = M.src ? (M.src(v) || '') : '';
          if(u) return u;
          var raw = M.raw ? (M.raw(v) || '') : '';
          if(raw && /^data:image\//i.test(raw)) return raw;
        }
      } catch(e) {}
      return '';
    }
    return /^(?:data:image\/|blob:)/i.test(v) ? v : '';
  }
  function avaData(which){
    var ID = identApi();
    if(ID){
      try {
        var iv = ID.get('chat', activeCid());
        if(iv){
          var cur = avaSrc(which === 'peer' ? iv.peerAvatar : iv.meAvatar);
          if(cur) return cur;
        }
      } catch(e) {}
    }
    return avaSrc(st[avaKey(which)]);
  }
  function paintThumb(id, data){
    var el = $(id);
    if(!el) return;
    el.classList.toggle('has-img', !!data);
    el.style.backgroundImage = data ? 'url("' + data + '")' : '';
  }
  function applyAvatars(){
    var pa = avaData('peer'), ma = avaData('me');
    var app = $('app');
    if(app){
      app.classList.toggle('ava-peer', !!pa);
      app.classList.toggle('ava-me', !!ma);
    }
    setVar('--cs-ava-peer', pa ? 'url("' + pa + '")' : 'none');
    setVar('--cs-ava-me', ma ? 'url("' + ma + '")' : 'none');
    [['csAvaPeerPrev', 'csAvaPeerVal', 'csAvaPeerDefVal'], ['csFeatAvaPeerPrev', 'csFeatAvaPeerVal', 'csFeatAvaPeerDefVal']].forEach(function(t){
      paintThumb(t[0], pa);
      setText(t[1], pa ? '已设置' : '默认');
      setText(t[2], pa ? '切换' : '当前');
    });
    [['csAvaMePrev', 'csAvaMeVal', 'csAvaMeDefVal'], ['csFeatAvaMePrev', 'csFeatAvaMeVal', 'csFeatAvaMeDefVal']].forEach(function(t){
      paintThumb(t[0], ma);
      setText(t[1], ma ? '已设置' : '默认');
      setText(t[2], ma ? '切换' : '当前');
    });
    var shape = st.avatarShape === 'circle' || st.avatarShape === 'square' ? st.avatarShape : 'rounded';
    document.body.classList.toggle('ava-round', shape === 'circle');
    document.body.classList.toggle('ava-square', shape === 'square');
    document.body.classList.toggle('ava-glow-off', st.avaGlow === false);
    setVar('--cs-ava-size', num(st.avaSize, 40, 28, 56) + 'px');
    document.querySelectorAll('#csAvaShape [data-shape]').forEach(function(b){
      b.classList.toggle('on', b.dataset.shape === shape);
    });
    var glowSw = $('csAvaGlowSw');
    if(glowSw) glowSw.classList.toggle('on', st.avaGlow !== false);
    var glowRow = $('csAvaGlow');
    if(glowRow) glowRow.setAttribute('aria-checked', st.avaGlow !== false ? 'true' : 'false');
    var sz = $('csAvaSize');
    var size = num(st.avaSize, 40, 28, 56);
    if(sz && document.activeElement !== sz) sz.value = size;
    setText('csAvaSizeVal', size + 'px');
  }
  function commitAvatar(which, data){
    var k = avaKey(which), old = st[k];
    var ID = identApi();
    if(ID && ID.setAvatar){
      /* 写「聊天」这一套头像并自动收进聊天头像库；共用池模式下三处一起变 */
      if(!ID.setAvatar('chat', which, data || '', { contactId: activeCid() })) return false;
      /* 身份层会把 dataURL 转成媒体库 mref；重新读一遍，别把旧 dataURL 写回 style */
      st = load();
      avaTouched[k] = false;
      if(!PREVIEW) setTimeout(refreshLive, 0);
      applyAvatars();
      return true;
    }
    st[k] = data;
    avaTouched[k] = true;
    if(save()){ applyAvatars(); return true; }
    st[k] = old;
    avaTouched[k] = false;
    return false;
  }
  function resetAvatar(which){
    var k = avaKey(which);
    var ID = identApi();
    if(ID && ID.setAvatar){
      ID.setAvatar('chat', which, '', { pool: true, contactId: activeCid() });
      st = load();
      avaTouched[k] = false;
      if(!PREVIEW) setTimeout(refreshLive, 0);
      applyAvatars();
      if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('已使用默认头像');
      return;
    }
    st[k] = '';
    avaTouched[k] = true;
    save();
    applyAvatars();
    if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('已使用默认头像');
  }
  function readAvatar(file, which){
    if(!file || (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || ''))) return;
    if(file.size > 12 * 1024 * 1024){ window.Y.util.toast('图片太大，换一张 12MB 以内的吧'); return; }
    var reader = new FileReader();
    reader.onload = function(){
      var img = new Image();
      img.onload = function(){
        /* 头像一律有损小图：以前第一档是 320px PNG，一张 200KB 上下，
           十几张就把 localStorage 顶满，之后开关和上传都会「莫名失败」。 */
        var tries = [[160, .82], [144, .8], [128, .76], [112, .74], [96, .72], [72, .7]];
        for(var i = 0; i < tries.length; i++){
          var data = encodeImg(img, tries[i][0], tries[i][1], false);
          if(data && data.length <= 24000 && commitAvatar(which, data)) return;
        }
        window.Y.util.toast('这张图处理后还是太大，本地放不下，换一张小一点的吧');
      };
      img.onerror = function(){ window.Y.util.toast('这张图片读不出来，换一张试试'); };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- 壁纸 ----------------
     多张壁纸：大图存 IndexedDB（mref 引用），bgList 里不放整段图片；
     老的单张 bg 在 load 时已经迁进 bgList，之后只认 bgList + bgIdx。 */
  var bgCache = {};
  var pendingBgDel = null;

  function mediaStore(){
    try { return window.Y && window.Y.store && window.Y.store.media ? window.Y.store.media : null; }
    catch(e) { return null; }
  }
  function currentBg(){
    var list = st.bgList || [];
    var i = Number(st.bgIdx);
    if(i >= 0 && i < list.length) return list[i];
    return '';
  }
  function resolveRef(ref, cb){
    if(!ref) return cb('');
    if(String(ref).indexOf('mref:') !== 0) return cb(String(ref));
    if(bgCache[ref] !== undefined) return cb(bgCache[ref]);
    var m = mediaStore();
    if(!m) return cb('');
    var sync = '';
    try { sync = m.src(ref) || ''; } catch(e) {}
    if(sync){ bgCache[ref] = sync; return cb(sync); }
    bgCache[ref] = '';
    m.getRaw(m.nameFrom(ref)).then(function(v){
      bgCache[ref] = v || '';
      cb(bgCache[ref]);
    }, function(){ bgCache[ref] = ''; cb(''); });
  }
  function bgSize(){
    var scale = num(st.bgScale, 100, 100, 300);
    if(st.fit === 'contain') return 'contain';
    if(st.fit === 'tile') return 'auto';
    if(st.fit === 'stretch') return '100% 100%';
    return scale === 100 ? 'cover' : scale + '% auto';
  }
  function bgPos(){
    return num(st.bgX, 50, 0, 100) + '% ' + num(st.bgY, 50, 0, 100) + '%';
  }
  function paintBgLayers(src, on){
    var url = on && src ? 'url("' + String(src).replace(/"/g, '%22') + '")' : '';
    var size = bgSize(), pos = bgPos();
    var repeat = st.fit === 'tile' ? 'repeat' : 'no-repeat';
    [ $('userBg'), $('csBgPrev'), $('csPvBg') ].forEach(function(layer){
      if(!layer) return;
      layer.style.backgroundImage = url;
      layer.style.backgroundSize = size;
      layer.style.backgroundRepeat = repeat;
      layer.style.backgroundPosition = pos;
    });
  }
  function applyBg(){
    var active = currentBg();
    var on = !!active;
    var src = active ? (active.indexOf('mref:') === 0 ? (bgCache[active] || '') : active) : '';
    paintBgLayers(src, on);
    if(active && active.indexOf('mref:') === 0 && !bgCache[active]){
      resolveRef(active, function(v){
        if(currentBg() !== active) return;
        paintBgLayers(v, true);
      });
    }
    var bgLayer = $('userBg');
    if(bgLayer) bgLayer.classList.toggle('on', on);
    var app = $('app');
    if(app) app.classList.toggle('has-bg', on);
    setText('csBgCap', on ? '自定义壁纸' : '默认 · 素白');
    setText('csBgVal', on ? '已设置' : '默认');
    var bgCount = (st.bgList || []).length;
    var rm = $('csBgRm');
    if(rm) rm.hidden = !(bgCount || on);
    setText('csBgDefVal', on ? '切换' : '当前');
    document.querySelectorAll('#csFit [data-fit]').forEach(function(b){
      b.classList.toggle('on', b.dataset.fit === st.fit);
    });
    renderBgGallery();
    applyBars();
  }

  /* 图库：横向缩略图；点缩略图切换，点右上角 × 删除（5 秒内可撤销） */
  function renderBgGallery(){
    var gal = $('csBgGal'), grid = $('csBgGalGrid'), count = $('csBgGalCount');
    var list = st.bgList || [];
    /* 删到空也要留意图库，让「撤销删除」还能点到 */
    if(gal) gal.hidden = !list.length && !pendingBgDel;
    if(count) count.textContent = list.length;
    if(!grid) return;
    var curIdx = Number(st.bgIdx);
    var sig = list.map(function(s2){ return s2.length + ':' + s2.slice(0, 36) + ':' + s2.slice(-24); }).join('|') + '#' + curIdx;
    if(grid.dataset.sig === sig){
      grid.querySelectorAll('.cs-bgthumb').forEach(function(cell){
        cell.classList.toggle('on', Number(cell.dataset.i) === curIdx);
      });
      return;
    }
    grid.dataset.sig = sig;
    grid.innerHTML = '';
    /* 默认（无壁纸）永远作为第一格：即使上传过图片，也能随时点回素白默认状态 */
    var def = document.createElement('div');
    def.className = 'cs-bgthumb cs-bgthumb-def' + (curIdx < 0 ? ' on' : '');
    def.dataset.i = '-1';
    def.innerHTML =
      '<button type="button" class="cs-bgthumb-pick" data-bgpick="-1" aria-label="使用默认素白背景（无壁纸）"><span>默认</span></button>';
    grid.appendChild(def);
    list.forEach(function(ref, i){
      var cell = document.createElement('div');
      cell.className = 'cs-bgthumb' + (i === curIdx ? ' on' : '');
      cell.dataset.i = String(i);
      cell.innerHTML =
        '<button type="button" class="cs-bgthumb-pick" data-bgpick="' + i + '" aria-label="使用这张壁纸"></button>' +
        '<button type="button" class="cs-bgthumb-del" data-bgdel="' + i + '" aria-label="删除这张壁纸">×</button>';
      var pick = cell.querySelector('.cs-bgthumb-pick');
      grid.appendChild(cell);
      resolveRef(ref, function(v){
        if(v && pick.isConnected) pick.style.backgroundImage = 'url("' + v.replace(/"/g, '%22') + '")';
      });
    });
  }

  function finalizeBgDelete(){
    if(!pendingBgDel) return;
    clearTimeout(pendingBgDel.timer);
    var ref = pendingBgDel.ref;
    pendingBgDel = null;
    var undo = $('csBgGalUndo');
    if(undo) undo.hidden = true;
    if(ref && ref.indexOf('mref:') === 0 && (st.bgList || []).indexOf(ref) < 0){
      var m = mediaStore();
      if(m && m.remove) m.remove(m.nameFrom(ref));
    }
    renderBgGallery();
  }
  function deleteBgAt(idx){
    var list = (st.bgList || []).slice();
    if(idx < 0 || idx >= list.length) return;
    finalizeBgDelete();
    var ref = list[idx];
    list.splice(idx, 1);
    var cur = Number(st.bgIdx);
    if(cur === idx) st.bgIdx = list.length ? Math.min(idx, list.length - 1) : -1;
    else if(cur > idx) st.bgIdx = cur - 1;
    st.bgList = list;
    pendingBgDel = { ref: ref, index: idx };
    pendingBgDel.timer = setTimeout(finalizeBgDelete, 5000);
    var undo = $('csBgGalUndo');
    if(undo) undo.hidden = false;
    save(); applyBg();
  }
  function undoBgDelete(){
    if(!pendingBgDel) return;
    clearTimeout(pendingBgDel.timer);
    var list = (st.bgList || []).slice();
    var idx = Math.max(0, Math.min(pendingBgDel.index, list.length));
    list.splice(idx, 0, pendingBgDel.ref);
    st.bgList = list;
    st.bgIdx = idx;
    pendingBgDel = null;
    var undo = $('csBgGalUndo');
    if(undo) undo.hidden = true;
    save(); applyBg();
  }

  /* ---------------- 顶栏 / 输入栏 ---------------- */
  function applyBars(){
    var full = !!st.barsFull;
    var head = full ? 0 : num(st.headOp, 100, 0, 100) / 100;
    var input = full ? 0 : num(st.inputOp, 100, 0, 100) / 100;
    /* 整条颜色都拼好再交给 CSS：部分 WebView 不认 color 里的 var() 透明通道 */
    setVar('--cs-head-bg', 'rgba(246,246,245,' + head + ')');
    /* 素白（没壁纸）那条顶栏底色：跟 .sky 顶部的白对齐，别用 246 纸色，
       否则栏下沿会在三颗按钮底下压出一条横向灰边（见 topbar.css）。 */
    setVar('--cs-head-flat', 'rgba(253,253,253,' + head + ')');
    setVar('--cs-head-bg-n', 'rgba(16,17,21,' + head + ')');
    setVar('--cs-input-bg', 'rgba(246,246,245,' + input + ')');
    setVar('--cs-input-bg-mid', 'rgba(246,246,245,' + (input * 0.42).toFixed(3) + ')');
    setVar('--cs-input-bg-n', 'rgba(11,13,16,' + input + ')');
    setVar('--cs-input-bg-mid-n', 'rgba(11,13,16,' + (input * 0.42).toFixed(3) + ')');
    var app = $('app');
    if(app) app.classList.toggle('bars-clear', full || head === 0);
    if(app) app.classList.toggle('pill-mask', !!st.pillMask);
    if(app) app.classList.toggle('no-search-btn', !st.showSearch);
    var pm = $('csPillMask'), pms = $('csPillMaskSw');
    if(pm) { pm.classList.toggle('on', !!st.pillMask); pm.setAttribute('aria-checked', st.pillMask ? 'true' : 'false'); }
    if(pms) pms.classList.toggle('on', !!st.pillMask);
    var ss = $('csShowSearch'), sss = $('csShowSearchSw');
    if(ss) { ss.classList.toggle('on', !!st.showSearch); ss.setAttribute('aria-checked', st.showSearch ? 'true' : 'false'); }
    if(sss) sss.classList.toggle('on', !!st.showSearch);
    var h = $('csHeadOp'), i = $('csInputOp');
    if(h && document.activeElement !== h) h.value = num(st.headOp, 100, 0, 100);
    if(i && document.activeElement !== i) i.value = num(st.inputOp, 100, 0, 100);
    setText('csHeadOpVal', (full ? 0 : num(st.headOp, 100, 0, 100)) + '%');
    setText('csInputOpVal', (full ? 0 : num(st.inputOp, 100, 0, 100)) + '%');
    var sw = $('csBarsFullSw');
    if(sw) sw.classList.toggle('on', full);
    var row = $('csBarsFull');
    if(row){
      row.classList.toggle('on', full);
      row.setAttribute('aria-checked', full ? 'true' : 'false');
    }
    ['csBgX','csBgY','csBgScale'].forEach(function(id){
      var el = $(id);
      if(!el) return;
      var v = id === 'csBgX' ? num(st.bgX, 50, 0, 100)
        : id === 'csBgY' ? num(st.bgY, 50, 0, 100)
        : num(st.bgScale, 100, 100, 300);
      if(document.activeElement !== el) el.value = v;
      setText(id + 'Val', v + '%');
    });
  }

  /* ---------------- 消息回执 ----------------
     只切聊天页的显示：CSS 用 body.no-receipts 把 meta 里的回执段收掉，
     存储里的消息内容完全不动。 */
  function applyReceipts(){
    var on = st.receipts !== false;
    document.body.classList.toggle('no-receipts', !on);
    var sw = $('csReceiptsSw');
    if(sw) sw.classList.toggle('on', on);
    var row = $('csReceipts');
    if(row) row.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  /* ---------------- 消息布局 / 时间轴 ----------------
     这里只负责把存储值同步到控件，并把重排交给 core.js：
     body 上的 layout-stack / no-timeline / tl-* 与 --msg-gap 都由 core 统一写。 */
  function applyLayout(){
    var gap = num(st.msgGap, 19, 8, 34);
    document.body.classList.toggle('layout-stack', st.layout === 'stack');
    document.body.classList.toggle('no-timeline', st.timeline === false);
    document.body.classList.toggle('tl-plain', st.tlStyle === 'plain');
    document.body.classList.toggle('tl-line', st.tlStyle === 'line');
    document.documentElement.style.setProperty('--msg-gap', gap + 'px');
    document.documentElement.style.setProperty('--grp-gap', Math.max(3, Math.round(gap * 0.36)) + 'px');

    document.querySelectorAll('#csLayout [data-layout]').forEach(function(b){
      b.classList.toggle('on', b.dataset.layout === st.layout);
    });
    document.querySelectorAll('#csGroup [data-group]').forEach(function(b){
      b.classList.toggle('on', Number(b.dataset.group) === Number(st.groupMin));
    });
    var gp = $('csMsgGap');
    if(gp && document.activeElement !== gp) gp.value = gap;
    setText('csMsgGapVal', gap + 'px');

    var tOn = st.timeline !== false;
    var tSw = $('csTimelineSw');
    if(tSw) tSw.classList.toggle('on', tOn);
    var tRow = $('csTimeline');
    if(tRow) tRow.setAttribute('aria-checked', tOn ? 'true' : 'false');
    document.querySelectorAll('#csTlStyle [data-tl]').forEach(function(b){
      b.classList.toggle('on', b.dataset.tl === st.tlStyle);
    });
    document.querySelectorAll('#csTimeFmt [data-tf]').forEach(function(b){
      b.classList.toggle('on', b.dataset.tf === st.timeFmt);
    });

    if(window.YanioChatView && window.YanioChatView.applyStyle) window.YanioChatView.applyStyle();
    else document.dispatchEvent(new CustomEvent('yanio-chat-style'));
  }

  /* 恢复默认外观：重置气泡 / 布局 / 时间轴 / 间距 / 字体 / 头像形状与光影，壁纸、头像图片、昵称保留 */
  function resetLook(){
    var apply = function(){
      st.layout = 'inline'; st.groupMin = 5; st.timeline = true;
      st.tlStyle = 'pill'; st.timeFmt = 'hms'; st.msgGap = 19;
      st.bubbleOn = false; st.radius = 18; st.fontSize = 15;
      st.bubbleAlpha = 100; st.bubblePad = 18; st.metaInk = '';
      st.avatarShape = 'rounded'; st.avaGlow = true; st.avaSize = 40;
      st.fontFamily = ''; st.fontCss = ''; st.bubbleCss = '';
      if(st.fontFile) removeFont();
      save();
      applyBubbles();
      applyAvatars();
      applyLayout();
      syncCustomUI();
      window.Y.util.toast('已恢复默认外观');
    };
    var msg = '气泡、布局、时间轴、间距、字体与自定义 CSS 会回到默认；壁纸、头像和昵称保留。';
    if(window.Y.util && window.Y.util.confirm){
      window.Y.util.confirm('恢复默认外观', msg, '恢复').then(function(ok){ if(ok) apply(); });
    }else if(window.confirm(msg)){
      apply();
    }
  }

  /* 恢复默认气泡：颜色 / 圆角 / 浓度 / 内边距 / 字号 / 时间回执色 / 气泡 CSS 全部回默认 */
  function resetBubbles(){
    var apply = function(){
      st.bubbleOn = false;
      st.inBg = D.inBg; st.inInk = D.inInk; st.outBg = D.outBg; st.outInk = D.outInk;
      st.radius = D.radius; st.fontSize = D.fontSize;
      st.bubbleAlpha = D.bubbleAlpha; st.bubblePad = D.bubblePad;
      st.metaInk = ''; st.bubbleCss = '';
      save();
      applyCustomCss();
      applyBubbles();
      syncCustomUI();
      window.Y.util.toast('已恢复默认气泡');
    };
    var msg = '气泡颜色、圆角、浓度、内边距、字号、时间回执色与气泡 CSS 会回到默认；壁纸、头像和布局不动。';
    if(window.Y.util && window.Y.util.confirm){
      window.Y.util.confirm('恢复默认气泡', msg, '恢复').then(function(ok){ if(ok) apply(); });
    }else if(window.confirm(msg)){
      apply();
    }
  }

  /* ---------------- 气泡 ---------------- */
  function hex(c){
    if(!c) return '#ffffff';
    c = String(c).trim();
    if(c.charAt(0) === '#'){
      if(c.length === 4) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      return c.slice(0, 7);
    }
    var m = c.match(/rgba?\(([^)]+)\)/);
    if(!m) return '#ffffff';
    var p = m[1].split(',').map(function(x){ return Math.max(0, Math.min(255, parseInt(x, 10) || 0)); });
    return '#' + p.slice(0, 3).map(function(x){ return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  /* 底色浓度只改背景 alpha，文字始终清晰 */
  function withAlpha(c, a){
    if(a >= .999) return c;
    var r = 255, g = 255, b = 255;
    var m = String(c || '').match(/rgba?\(([^)]+)\)/i);
    if(m){
      var p = m[1].split(',').map(Number);
      r = p[0] || 0; g = p[1] || 0; b = p[2] || 0;
    } else {
      var h = hex(c);
      r = parseInt(h.slice(1, 3), 16) || 0;
      g = parseInt(h.slice(3, 5), 16) || 0;
      b = parseInt(h.slice(5, 7), 16) || 0;
    }
    return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, a)) + ')';
  }

  function applyBubbles(){
    var b = document.body;
    var alpha = num(st.bubbleAlpha, 100, 0, 100) / 100;
    var pad = num(st.bubblePad, 18, 8, 26);
    if(st.bubbleOn){
      b.dataset.bubble = 'on';
      var r = Math.max(6, Math.min(28, Number(st.radius) || 18));
      setVar('--cs-in-bg', withAlpha(st.inBg, alpha));
      setVar('--cs-in-ink', st.inInk);
      setVar('--cs-out-bg', withAlpha(st.outBg, alpha));
      setVar('--cs-out-ink', st.outInk);
      setVar('--cs-r', r + 'px');
      setVar('--cs-tail', Math.min(6, r) + 'px');
      setVar('--cs-fs', (Number(st.fontSize) || 15) + 'px');
      setVar('--cs-pad-x', pad + 'px');
      setVar('--cs-pad-y', Math.max(4, Math.round(pad * 0.66)) + 'px');
    } else {
      delete b.dataset.bubble;
    }
    if(st.metaInk) setVar('--cs-meta', st.metaInk);
    else document.documentElement.style.removeProperty('--cs-meta');
    syncBubbleUI();
  }

  /* ---------------- 自制取色层：色板 + 自由取色 + 色号输入 + 图片吸色 ---------------- */
  var PICK_COLORS = ['#ffffff', '#f6f3ec', '#e9eef2', '#f5e7ea', '#e7efe4', '#f0e6d8', '#dcdcd6', '#8a9a8b', '#d9b24c', '#a8aaa4', '#5c5850', '#2d2c28'];
  var colorSheetEl = null;
  function hexOk(v){ return /^#[0-9a-f]{6}$/i.test(String(v || '')); }
  function normHex(v){
    var h = hex(v).toLowerCase();
    return hexOk(h) ? h : '#ffffff';
  }
  function hexRgb(h){
    h = normHex(h);
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function closeColorPick(){
    if(colorSheetEl){ colorSheetEl.remove(); colorSheetEl = null; }
  }
  function openColorPick(cur, cb){
    closeColorPick();
    cur = normHex(cur);
    var wallOn = !!currentBg();
    var el = document.createElement('div');
    el.className = 'cs-color-sheet';
    el.innerHTML =
      '<div class="cs-color-card" role="dialog" aria-modal="true">' +
        '<div class="cs-color-head"><b>自选颜色</b>' +
          '<button type="button" class="cs-color-x" data-csclose aria-label="关闭">×</button></div>' +
        '<div class="cs-color-show">' +
          '<span class="cs-color-big" aria-hidden="true"></span>' +
          '<div class="cs-color-meta"><b class="cs-color-now-hex"></b><span class="cs-color-now-rgb"></span></div>' +
        '</div>' +
        '<div class="cs-color-tools">' +
          '<label class="cs-color-tool cs-color-tool-native">' +
            '<input type="color" class="cs-color-native" value="' + cur + '" aria-label="自由取色">' +
            '<span>自由取色</span>' +
          '</label>' +
          '<button type="button" class="cs-color-tool" data-cseye="file">图片吸色</button>' +
          (wallOn ? '<button type="button" class="cs-color-tool" data-cseye="wall">壁纸吸色</button>' : '') +
        '</div>' +
        '<div class="cs-color-grid">' +
          PICK_COLORS.map(function(c){
            return '<button type="button" class="cs-color-sw' + (cur === c ? ' on' : '') + '" ' +
              'data-cspick="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
          }).join('') +
        '</div>' +
        '<div class="cs-color-row">' +
          '<input type="search" class="cs-color-hex" maxlength="7" placeholder="#f6f3ec" value="' + esc(cur) + '" spellcheck="false">' +
          '<button type="button" class="cs-color-ok" data-csapply>确定</button>' +
        '</div>' +
        '<div class="cs-color-eye" hidden>' +
          '<div class="cs-color-eye-hd"><span>点图片任意位置吸色</span>' +
            '<button type="button" class="cs-color-eye-x" data-cseyeclose>收起</button></div>' +
          '<div class="cs-color-eye-stage"><canvas class="cs-color-eye-canvas" aria-label="吸色图片"></canvas></div>' +
          '<div class="cs-color-eye-foot"><span class="cs-color-eye-pick" aria-hidden="true"></span>' +
            '<span>轻点或按住拖动取色，可连续比较；按「确定」应用</span></div>' +
        '</div>' +
        '<input type="file" accept="image/*" class="cs-color-eye-file" tabindex="-1" aria-hidden="true" style="position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0">' +
      '</div>';
    document.body.appendChild(el);
    colorSheetEl = el;

    var card = el.querySelector('.cs-color-card');
    var big = el.querySelector('.cs-color-big');
    var hexInp = el.querySelector('.cs-color-hex');
    var native = el.querySelector('.cs-color-native');
    var nowHex = el.querySelector('.cs-color-now-hex');
    var nowRgb = el.querySelector('.cs-color-now-rgb');
    var eye = el.querySelector('.cs-color-eye');
    var canvas = el.querySelector('.cs-color-eye-canvas');
    var eyePick = el.querySelector('.cs-color-eye-pick');
    var eyeFile = el.querySelector('.cs-color-eye-file');
    var draft = cur;

    function paintDraft(v, keepHex){
      draft = normHex(v);
      big.style.background = draft;
      nowHex.textContent = draft.toUpperCase();
      var rgb = hexRgb(draft);
      nowRgb.textContent = 'rgb(' + rgb.join(', ') + ')';
      if(native && native.value.toLowerCase() !== draft) native.value = draft;
      /* 吸色 / 自由取色时要强制回填，避免输入框还留着旧色号；
         只有用户在色号框里自己打字时才不打断输入 */
      if(hexInp && !keepHex) hexInp.value = draft;
      el.querySelectorAll('[data-cspick]').forEach(function(sw){
        sw.classList.toggle('on', String(sw.dataset.cspick).toLowerCase() === draft);
      });
      if(eyePick) eyePick.style.background = draft;
    }
    function applyDraft(){
      var v = String(hexInp && hexInp.value || draft).trim();
      if(!hexOk(v)){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('色号是 # 加六位，例如 #f6f3ec');
        return;
      }
      v = v.toLowerCase();
      closeColorPick();
      cb(v);
    }
    paintDraft(cur);

    /* 图片吸色：把图片画进 canvas，点 / 拖动取像素，结果写回当前自选色 */
    function drawEyeImage(img){
      var iw = img.naturalWidth || img.width || 1;
      var ih = img.naturalHeight || img.height || 1;
      var k = Math.min(1, 720 / iw, 720 / ih);
      var w = Math.max(1, Math.round(iw * k));
      var h = Math.max(1, Math.round(ih * k));
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      if(!ctx) return;
      /* 透明图垫白底，吸到的颜色和聊天里看到的接近 */
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      eye.hidden = false;
      try { card.scrollTop = card.scrollHeight; } catch(_) {}
    }
    function showEyeSrc(src){
      var img = new Image();
      img.onload = function(){ drawEyeImage(img); };
      img.onerror = function(){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('这张图片读不出来，换一张试试');
      };
      img.src = src;
    }
    function sampleAt(ev){
      var rect = canvas.getBoundingClientRect();
      if(!rect.width || !rect.height) return;
      var x = Math.floor((ev.clientX - rect.left) / rect.width * canvas.width);
      var y = Math.floor((ev.clientY - rect.top) / rect.height * canvas.height);
      if(x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
      var ctx = canvas.getContext('2d');
      if(!ctx) return;
      try {
        var d = ctx.getImageData(x, y, 1, 1).data;
        paintDraft('#' + [d[0], d[1], d[2]].map(function(n){
          return ('0' + n.toString(16)).slice(-2);
        }).join(''));
      } catch(err) {
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('这张图片不能吸色，换一张试试');
      }
    }
    var eyeDown = false;
    canvas.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      eyeDown = true;
      try { canvas.setPointerCapture(e.pointerId); } catch(_) {}
      sampleAt(e);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function(e){ if(eyeDown) sampleAt(e); });
    canvas.addEventListener('pointerup', function(){ eyeDown = false; });
    canvas.addEventListener('pointercancel', function(){ eyeDown = false; });

    if(native) native.addEventListener('input', function(){
      if(hexOk(this.value)) paintDraft(this.value);
    });
    if(native) native.addEventListener('change', function(){
      if(!hexOk(this.value)) return;
      paintDraft(this.value);
      applyDraft();
    });
    if(hexInp) hexInp.addEventListener('input', function(){
      var v = String(this.value || '').trim();
      if(hexOk(v)) paintDraft(v, true);
    });
    eyeFile.addEventListener('change', function(){
      var f = this.files && this.files[0];
      this.value = '';
      if(!f) return;
      if(!/^image\//.test(f.type || '') && !/\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(f.name || '')){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('请选择图片文件');
        return;
      }
      if(f.size > 24 * 1024 * 1024){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('图片太大，换一张 24MB 以内的吧');
        return;
      }
      var reader = new FileReader();
      reader.onload = function(){ showEyeSrc(String(reader.result || '')); };
      reader.onerror = function(){
        if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('图片读取失败，请重试');
      };
      reader.readAsDataURL(f);
    });

    el.addEventListener('click', function(e){
      if(e.target === el || e.target.closest('[data-csclose]')){ closeColorPick(); return; }
      var sw = e.target.closest('[data-cspick]');
      if(sw){ closeColorPick(); cb(sw.dataset.cspick); return; }
      if(e.target.closest('[data-csapply]')){ applyDraft(); return; }
      if(e.target.closest('[data-cseyeclose]')){ eye.hidden = true; return; }
      var eyeBtn = e.target.closest('[data-cseye]');
      if(eyeBtn){
        if(eyeBtn.dataset.cseye === 'file'){ eyeFile.click(); return; }
        var ref = currentBg();
        if(!ref){
          if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('当前没有壁纸，先上传一张吧');
          return;
        }
        resolveRef(ref, function(src){
          if(!colorSheetEl) return;
          if(!src){
            if(window.Y && window.Y.util && window.Y.util.toast) window.Y.util.toast('当前壁纸还没加载好，稍后再试');
            return;
          }
          showEyeSrc(src);
        });
      }
    });
    el.addEventListener('keydown', function(e){
      if(e.key === 'Escape'){ closeColorPick(); return; }
      if(e.key === 'Enter' && e.target.classList && e.target.classList.contains('cs-color-hex')){
        e.preventDefault();
        var ok = el.querySelector('[data-csapply]');
        if(ok) ok.click();
      }
    });
  }

  function syncBubbleUI(){
    var map = { csInBg: 'inBg', csInInk: 'inInk', csOutBg: 'outBg', csOutInk: 'outInk' };
    Object.keys(map).forEach(function(id){
      var el = $(id);
      if(el) el.style.background = hex(st[map[id]]);
    });
    var r = $('csRadius'), rv = $('csRadiusVal');
    if(r && document.activeElement !== r) r.value = st.radius;
    if(rv) rv.textContent = Math.round(st.radius) + 'px';
    var ba = $('csBubbleAlpha'), bav = $('csBubbleAlphaVal');
    var alpha = num(st.bubbleAlpha, 100, 0, 100);
    if(ba && document.activeElement !== ba) ba.value = alpha;
    setText('csBubbleAlphaVal', alpha + '%');
    var bp = $('csBubblePad'), bpv = $('csBubblePadVal');
    var pad = num(st.bubblePad, 18, 8, 26);
    if(bp && document.activeElement !== bp) bp.value = pad;
    setText('csBubblePadVal', pad + 'px');
    var mi = $('csMetaInk');
    if(mi) mi.style.background = hex(st.metaInk || 'rgba(60,56,50,.56)');
    var fsEl = $('csFontSize');
    var fs = num(st.fontSize, 15, 12, 22);
    if(fsEl && document.activeElement !== fsEl) fsEl.value = fs;
    setText('csFontSizeVal', fs + 'px');
    paintPreview();
  }

  /* 预览里的气泡：颜色 / 圆角 / 字号直接照当前设置画（顶部预览与气泡区内嵌预览一起） */
  function paintPreview(){
    var r = Math.max(6, Math.min(28, Number(st.radius) || 18));
    var fs = num(st.fontSize, 15, 12, 22);
    var alpha = num(st.bubbleAlpha, 100, 0, 100) / 100;
    var pad = num(st.bubblePad, 18, 8, 26);
    [[document.querySelectorAll('.cs-pv-in'), st.inBg, st.inInk],
     [document.querySelectorAll('.cs-pv-out'), st.outBg, st.outInk]].forEach(function(t){
      Array.prototype.forEach.call(t[0], function(el){
        /* 用 CSS 变量而不是 inline 声明：用户写的气泡 CSS 才能盖过这里的颜色/圆角 */
        el.style.setProperty('--pv-bg', withAlpha(t[1], alpha));
        el.style.setProperty('--pv-ink', t[2]);
        el.style.setProperty('--pv-fs', fs + 'px');
        el.style.setProperty('--pv-r', r + 'px');
        el.style.setProperty('--pv-pad-y', Math.max(4, Math.round(pad * 0.34)) + 'px');
        el.style.setProperty('--pv-pad-x', Math.round(pad * 0.55) + 'px');
      });
    });
  }

  /* 上传字体：文件本体存 media（mref），style 里只留引用 */
  function resolveFont(cb){
    var ref = st.fontFile;
    if(!ref){ cb(''); return; }
    if(fontCache[ref] !== undefined){ cb(fontCache[ref]); return; }
    if(String(ref).indexOf('mref:') !== 0){ fontCache[ref] = String(ref); cb(fontCache[ref]); return; }
    var m = mediaStore();
    if(!m){ fontCache[ref] = ''; cb(''); return; }
    var sync = '';
    try { sync = m.src(ref) || ''; } catch(e) {}
    if(sync){ fontCache[ref] = sync; return cb(sync); }
    fontCache[ref] = '';
    m.getRaw(m.nameFrom(ref)).then(function(v){
      fontCache[ref] = v || '';
      cb(fontCache[ref]);
    }, function(){ fontCache[ref] = ''; cb(''); });
  }

  /* ---------------- 气泡 CSS（兼容 mochi / 网页气泡模板） ----------------
     mochi 的规则：只有声明时套到双方气泡；带选择器时识别 .msg-out/.msg-in、
     .me/.friend/.message-me/.bubble 等常见类名。这里把同样的映射同时套到
     聊天页与设置页预览，粘贴 mochi 的气泡 CSS 就能直接生效。 */

  function bcClean(css){
    return String(css || '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<\/style/gi, '<\\/style')
      .replace(/@import[^;]+;?/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/expression\s*\(/gi, '(')
      .trim();
  }
  function bcImp(decls){
    return String(decls || '').split(';').map(function(x){ return x.trim(); }).filter(Boolean)
      .map(function(x){ return x.replace(/\s*!important\s*$/i, '') + ' !important'; }).join(';');
  }
  function bcName(src, names, rep){
    var r = String(src || '');
    names.forEach(function(n){
      var re = new RegExp('\\.' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\-\\w])', 'g');
      r = r.replace(re, rep);
    });
    return r;
  }
  function bcScope(sel, scope){
    var base = scope.trim();
    return String(sel || '').split(',').map(function(s){
      s = s.trim();
      if(!s) return '';
      /* 只有真正以 scope 开头（后面是空格 / . / : / [ 等边界）才不重复加 */
      if(s.indexOf(base) === 0 && /^[\s.:\[>+~]|$/.test(s.charAt(base.length))) return s;
      if(/^(body|html|:root)\b/.test(s)) return s;
      return scope + s;
    }).filter(Boolean).join(',');
  }
  function mapBubbleCss(css, scope, outRow, inRow, outBub, inBub, bub){
    css = bcClean(css);
    if(!css) return '';
    var chatScope = scope.indexOf('#chat') === 0;
    /* 正在输入是「联系人」专用气泡，不吃用户的普通气泡 CSS：
       否则模板里的 display / 背景 / 间距会把三个点的 flex 布局或颜色打没。 */
    function noTyping(sel){
      if(!chatScope) return sel;
      return sel
        .replace(/\.msg\.(left|right)(?![\w-])(?!:not\(\.typing\))/g, '.msg.$1:not(.typing)')
        .replace(/\.bubble(?![\w-])(?!:not\(\.typing-bubble\))/g, '.bubble:not(.typing-bubble)');
    }
    function wrap(decls){
      var d = bcImp(decls);
      return scope + outBub + '{' + d + '}\n' + scope + inBub + '{' + d + '}';
    }
    if(css.indexOf('{') < 0) return wrap(css);
    var out = '', fallback = [];
    var re = /([^{}]*)\{([^{}]*)\}/g, m;
    while((m = re.exec(css))){
      var sel = m[1].trim(), decls = m[2].trim();
      if(!decls) continue;
      if(!sel){ out += wrap(decls) + '\n'; continue; }
      if(/^(-?\d+\.?\d*%|from|to)$/i.test(sel)) continue;
      /* yanio 原生写法原样保留：.msg.left / .msg.right */
      if(/\.msg\.(left|right)(?![\w-])/.test(sel)){
        out += bcScope(noTyping(sel), scope) + '{' + decls + '}\n';
        continue;
      }
      var hasBub = BC_SH.some(function(n){
        return new RegExp('\\.' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\-\\w])').test(sel);
      });
      /* 先用占位符替换，最后再还原选择器：
         否则 .msg.right 里的 .right 会被下一轮 .right → .msg.left 的映射吃掉。 */
      var TOK = {
        or: '__YANIO_OUT_ROW__', ir: '__YANIO_IN_ROW__',
        ob: '__YANIO_OUT_BUB__', ib: '__YANIO_IN_BUB__', b: '__YANIO_BUB__'
      };
      var mapped = sel;
      mapped = bcName(mapped, ['msg-out'], TOK.or);
      mapped = bcName(mapped, ['msg-in'], TOK.ir);
      mapped = bcName(mapped, ['mb.self'], TOK.ob);
      mapped = bcName(mapped, ['mb.other'], TOK.ib);
      mapped = bcName(mapped, BC_OUT, hasBub ? TOK.or : TOK.ob);
      mapped = bcName(mapped, BC_IN, hasBub ? TOK.ir : TOK.ib);
      mapped = bcName(mapped, BC_SH, TOK.b);
      /* 模板常把气泡直接写成 .message / .msg；没有其他气泡类名时才当作气泡 */
      if(!hasBub && /(^|[^\w-])\.(message|msg)(?![\w-])/.test(sel)){
        mapped = bcName(mapped, ['message', 'msg'], TOK.b);
      }
      var mappedTokens = /__YANIO_(OUT_ROW|IN_ROW|OUT_BUB|IN_BUB|BUB)__/.test(mapped);
      if(!mappedTokens && !/\.bubble|\.msg\.(left|right)|cs-pv-bubble/.test(mapped)){
        if(fallback.indexOf(decls) < 0) fallback.push(decls);
        continue;
      }
      mapped = mapped
        .replace(/__YANIO_OUT_ROW__/g, outRow)
        .replace(/__YANIO_IN_ROW__/g, inRow)
        .replace(/__YANIO_OUT_BUB__/g, outBub)
        .replace(/__YANIO_IN_BUB__/g, inBub)
        .replace(/__YANIO_BUB__/g, bub);
      out += bcScope(noTyping(mapped), scope) + '{' + decls + '}\n';
    }
    if(!out && fallback.length) return wrap(fallback.join(';'));
    return out;
  }

  /* 自定义 CSS：字体 / 气泡各注入一段，同时命中聊天页与预览。
     气泡 CSS 会先按 mochi 规则映射，再同时套到 #chat 与 .cs-pv。 */
  function applyCustomCss(){
    var el = document.getElementById('cs-custom-css');
    if(!el){
      el = document.createElement('style');
      el.id = 'cs-custom-css';
      document.head.appendChild(el);
    }
    var fontRef = st.fontFile;
    var fontData = fontRef ? fontCache[fontRef] : '';
    if(fontRef && fontCache[fontRef] === undefined){
      resolveFont(function(){ applyCustomCss(); });
    }
    var css = '';
    var sel = 'body #chat .msg,body #chat .msg .bubble,body #chat .meta,body .cs-pv-bubble,body .cs-pv-time,body #input,body .cs-pv-composer';
    var fontLink = fontData ? fontSrc(fontRef, fontData, function(url){
      if(url && url !== fontCache[fontRef]) fontCache[fontRef] = url;
      applyCustomCss();
    }) : '';
    if(fontLink){
      css += '@font-face{font-family:"cs-user-font";src:url("' + String(fontLink).replace(/"/g, '%22') + '");font-display:swap;}';
      css += sel + '{font-family:"cs-user-font",var(--sans);}';
    } else {
      var fam = String(st.fontFamily || '').trim().replace(/["\\<>]/g, '');
      if(fam) css += sel + '{font-family:"' + fam + '",var(--sans);}';
    }
    var fcss = String(st.fontCss || '').trim();
    if(fcss){
      css += sel + '{' + fcss + '}';
    }
    var bcss = String(st.bubbleCss || '').trim();
    if(bcss){
      css += mapBubbleCss(bcss, '#chat ',
        '.msg.right:not(.typing)', '.msg.left:not(.typing)',
        '.msg.right .bubble:not(.typing-bubble)', '.msg.left .bubble:not(.typing-bubble)',
        '.bubble:not(.typing-bubble)');
      css += mapBubbleCss(bcss, '.cs-pv ', '.cs-pv-line.out', '.cs-pv-line.in', '.cs-pv-line.out .cs-pv-bubble', '.cs-pv-line.in .cs-pv-bubble', '.cs-pv-bubble');
    }
    el.textContent = css;
  }

  /* 把存储里的字体 / CSS 回填到输入框（正在输入的不覆盖） */
  function syncCustomUI(){
    var ff = $('csFontFamily');
    if(ff && document.activeElement !== ff) ff.value = st.fontFamily || '';
    var fc = $('csFontCss');
    if(fc && document.activeElement !== fc) fc.value = st.fontCss || '';
    var bc = $('csBubbleCss');
    if(bc && document.activeElement !== bc) bc.value = st.bubbleCss || '';
    setText('csFontFileVal', st.fontFile ? '已上传' : '默认');
    var fr = $('csFontRm');
    if(fr) fr.hidden = !st.fontFile;
    applyCustomCss();
  }

  /* ---------------- 真实聊天页实时预览 ----------------
     不再画假的迷你聊天：直接把本页自己（去掉副作用）嵌进设置里。
     顶部一份、气泡区一份，点「全屏预览」再开一份大图；三份都读同一份本机数据。 */
  function previewUrl(mini){
    return location.pathname + '?preview=1' + (mini ? '&mini=' + mini : '');
  }
  function makeLiveFrame(label, mini){
    var f = document.createElement('iframe');
    f.title = label;
    f.src = previewUrl(mini);
    f.setAttribute('loading', 'lazy');
    f.setAttribute('scrolling', 'yes');
    f.setAttribute('allowtransparency', 'true');
    f.style.cssText = 'width:100%;height:100%;border:0;display:block;background:transparent';
    return f;
  }
  function mountLiveFrames(){
    if(PREVIEW) return;
    [['csLiveTop', '真实聊天页实时预览', 'top'], ['csLiveBubble', '气泡实时预览', 'bubble']].forEach(function(t){
      var box = $(t[0]);
      if(!box || box.dataset.live) return;
      box.dataset.live = '1';
      var f = makeLiveFrame(t[1], t[2]);
      box.appendChild(f);
      liveFrames.push(f);
    });
  }
  function refreshLive(){
    if(PREVIEW) return;
    liveFrames.forEach(function(f){
      var w;
      try { w = f.contentWindow; } catch(e) { return; }
      if(w && w.YanioChatSettings && w.YanioChatSettings.refresh){
        try { w.YanioChatSettings.refresh(); } catch(e) {}
      }
    });
  }
  function openFullPreview(){
    if(PREVIEW) return;
    var box = $('csFullFrame'), wrap = $('csFull');
    if(!box || !wrap) return;
    if(!box.firstChild) box.appendChild(makeLiveFrame('真实聊天页全屏预览'));
    wrap.hidden = false;
    document.body.classList.add('cs-full-open');
    refreshLive();
  }
  function closeFullPreview(){
    var wrap = $('csFull');
    if(!wrap) return;
    wrap.hidden = true;
    document.body.classList.remove('cs-full-open');
  }

  /* 预览 iframe 内部也跑这份脚本：只让它应用外观，不挂设置页事件。 */
  window.YanioChatSettings = {
    preview: PREVIEW,
    refresh: function(){
      st = load();
      applyNames();
      applyAvatars();
      applyBg();
      applyBubbles();
      applyBars();
      applyReceipts();
      applyLayout();
      syncCustomUI();
    }
  };

  /* ---------------- 壁纸导入 ----------------
     原则：能原样存就不重编码（画质 1:1）；
     必须缩时用高质量平滑 + WebP/PNG，透明像素保留，绝不铺深色底。 */
  var webpOK = null;
  function canWebp(){
    if(webpOK !== null) return webpOK;
    try {
      var c = document.createElement('canvas');
      c.width = c.height = 1;
      webpOK = c.toDataURL('image/webp', .8).indexOf('data:image/webp') === 0;
    } catch(e) { webpOK = false; }
    return webpOK;
  }

  function encodeImg(img, maxSide, quality, keepAlpha){
    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var k = Math.min(1, maxSide / Math.max(iw, ih));
    var w = Math.max(1, Math.round(iw * k));
    var h = Math.max(1, Math.round(ih * k));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    if(!ctx) return '';
    ctx.imageSmoothingEnabled = true;
    if(ctx.imageSmoothingQuality !== undefined) ctx.imageSmoothingQuality = 'high';
    var url = '';
    try {
      if(keepAlpha){
        ctx.drawImage(img, 0, 0, w, h);
        url = (canWebp() && w * h > 1600000) ? c.toDataURL('image/webp', quality) : c.toDataURL('image/png');
        if(url.indexOf('data:image/webp') !== 0 && url.length > 2600000 && canWebp()){
          url = c.toDataURL('image/webp', quality);
        }
      } else {
        /* 不透明图：铺纸白再画，JPEG/WebP 编码不会把透明区变黑 */
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        url = canWebp() ? c.toDataURL('image/webp', quality) : '';
        if(url.indexOf('data:image/webp') !== 0) url = c.toDataURL('image/jpeg', quality);
      }
    } catch(e) { url = ''; }
    return url;
  }

  function dropBgBlob(ref){
    if(!ref || ref.indexOf('mref:') !== 0) return;
    var m = mediaStore();
    if(m && m.remove) m.remove(m.nameFrom(ref));
  }

  function commitBg(data){
    if(!data) return false;
    var list = (st.bgList || []).slice();
    var dropped = '';
    if(list.length >= 12) dropped = list.shift();
    list.push(data);
    var oldList = st.bgList, oldIdx = st.bgIdx;
    st.bgList = list;
    st.bgIdx = list.length - 1;
    if(save()){
      finalizeBgDelete();
      dropBgBlob(dropped);
      applyBg();
      return true;
    }
    st.bgList = oldList;
    st.bgIdx = oldIdx;
    return false;
  }

  /* 大图走 IndexedDB，只把 mref 放进 style；小图 media 会原样返回 dataURL */
  function addBg(data){
    var m = mediaStore();
    if(!m || !m.put) return Promise.resolve(commitBg(data));
    var name = 'chat-bg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    return m.put(name, data).then(function(ref){
      var ok = commitBg(ref || data);
      if(!ok) dropBgBlob(ref);
      return ok;
    }, function(){ return commitBg(data); });
  }

  function readBg(file){
    if(!file || (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || ''))) return;
    var reader = new FileReader();
    reader.onload = function(){
      var src = String(reader.result || '');
      var img = new Image();
      img.onload = function(){
        var long = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
        var dpr = Math.max(1, window.devicePixelRatio || 1);
        var scrH = (window.screen && window.screen.height) || 1920;
        var maxSide = Math.max(1920, Math.min(3200, Math.round(scrH * dpr)));
        var alpha = /^data:image\/(png|webp|gif)/i.test(src) && file.size <= 6 * 1024 * 1024;
        var cands = [];
        /* 长边够小、体积不大：原图直存，不经过 canvas，画质零损失 */
        if(!/^data:image\/gif/i.test(src) && src.length <= 1600000 && long <= maxSide) cands.push(src);
        [[maxSide, .94], [2200, .92], [1600, .88], [1200, .82]].forEach(function(t){
          var data = encodeImg(img, t[0], t[1], alpha);
          if(data) cands.push(data);
        });
        var i = 0;
        (function next(){
          if(i >= cands.length){ window.Y.util.toast('这张图处理后还是太大，本地放不下，换一张小一点的吧'); return; }
          addBg(cands[i++]).then(function(ok){ if(!ok) next(); });
        })();
      };
      img.onerror = function(){ window.Y.util.toast('这张图片读不出来，换一张试试'); };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- 字体文件 ---------------- */
  function commitFont(ref, dataUrl){
    var old = st.fontFile;
    st.fontFile = ref;
    if(save()){
      fontCache[ref] = dataUrl || '';
      if(old && old !== ref){ dropBgBlob(old); dropFontUrl(old); delete fontCache[old]; }
      syncCustomUI();
      return true;
    }
    st.fontFile = old;
    return false;
  }
  function readFont(file){
    if(!file) return;
    if(!/\.(ttf|otf|woff2?)$/i.test(file.name) && !/^font\//.test(file.type)){
      window.Y.util.toast('请选择 ttf / otf / woff / woff2 字体文件');
      return;
    }
    /* 字体文件本身就大：整套中文字库 16~30MB 是常态，15MB 的线挡掉的多是正常字体。
       上限放到 32MB（base64 后约 43MB，IndexedDB 放得下；显示走 blob: 地址）。 */
    if(file.size > 32 * 1024 * 1024){
      window.Y.util.toast('这个字体 ' + (file.size / 1048576).toFixed(1) + 'MB，超过 32MB 上限了');
      return;
    }
    var reader = new FileReader();
    reader.onload = function(){
      var data = String(reader.result || '');
      if(!data){ window.Y.util.toast('字体文件读取失败，请重试'); return; }
      var m = mediaStore();
      var name = 'chat-font-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      var done = function(ref){
        if(commitFont(ref || data, data)) window.Y.util.toast('字体已换上');
        else window.Y.util.toast('字体保存失败，本机空间可能不够');
      };
      if(m && m.put) m.put(name, data).then(done, function(){ done(data); });
      else done(data);
    };
    reader.onerror = function(){ window.Y.util.toast('字体文件读取失败，请重试'); };
    reader.readAsDataURL(file);
  }
  function removeFont(){
    var old = st.fontFile;
    st.fontFile = '';
    if(!save()){ st.fontFile = old; return; }
    if(old){ dropBgBlob(old); dropFontUrl(old); delete fontCache[old]; }
    syncCustomUI();
  }

  /* ---------------- 面板 ---------------- */
  function open(){
    /* 兜底：任何一个 apply 抛异常都不能拦住面板弹出（否则点按钮像失灵） */
    try {
      mountLiveFrames();
      refreshLive();
      applyNames();
      applyAvatars();
      applyBg();
      applyBubbles();
      applyBars();
      applyReceipts();
      applyLayout();
      syncCustomUI();
    } catch(e) {
      try { console.error('[chat-settings] open 时渲染出错（面板仍打开）', e); } catch(_) {}
    }
    $('csSheet').classList.add('show');
    var body = $('csBody');
    if(body) body.scrollTop = 0;
  }
  function close(){
    var sheet = $('csSheet');
    if(sheet) sheet.classList.remove('show');
    var bd = $('csBackdrop');
    if(bd) bd.classList.remove('show');
  }

  function init(){
    var sheet = $('csSheet');
    if(!sheet){
      setTimeout(init, 120);
      return;
    }
    applyNames();
    applyAvatars();
    applyBg();
    applyBubbles();
    applyBars();
    applyReceipts();
    applyLayout();
    syncCustomUI();

    document.addEventListener('yanio-chat-settings', open);
    document.querySelectorAll('[data-cs-close]').forEach(function(b){ b.addEventListener('click', close); });
    document.addEventListener('keydown', function(e){
      if(e.key !== 'Escape') return;
      if(!$('csFull') || $('csFull').hidden) close();
      else closeFullPreview();
    });
    if($('csPvFull')) $('csPvFull').addEventListener('click', openFullPreview);
    if($('csBubbleFull')) $('csBubbleFull').addEventListener('click', openFullPreview);
    if($('csFullClose')) $('csFullClose').addEventListener('click', closeFullPreview);
    if($('csFull')) $('csFull').addEventListener('click', function(e){
      if(e.target === this) closeFullPreview();
    });

    /* 分页 */
    var tabs = $('csTabs');
    if(tabs){
      tabs.addEventListener('click', function(e){
        var t = e.target.closest('[data-cs-tab]');
        if(!t) return;
        tabs.querySelectorAll('[data-cs-tab]').forEach(function(x){ x.classList.toggle('on', x === t); });
        document.querySelectorAll('.cs-sec').forEach(function(sec){
          sec.classList.toggle('on', sec.dataset.csSec === t.dataset.csTab);
        });
        var body = $('csBody');
        if(body) body.scrollTop = 0;
      });
    }

    /* 外观子页签：布局 / 壁纸 / 气泡 / 头像 / 字体与高级 */
    var subnav = $('csSubnav');
    if(subnav){
      subnav.addEventListener('click', function(e){
        var b = e.target.closest('[data-pane]');
        if(!b || b.classList.contains('on')) return;
        subnav.querySelectorAll('[data-pane]').forEach(function(x){ x.classList.toggle('on', x === b); });
        document.querySelectorAll('[data-cs-pane]').forEach(function(p){
          p.classList.toggle('on', p.dataset.csPane === b.dataset.pane);
        });
        var body = $('csBody');
        if(body) body.scrollTop = 0;
      });
    }

    /* 折叠行：低频项（更多布局 / 壁纸位置 / 气泡配色）默认收起 */
    [['csLayoutMore','csLayoutMoreBox'], ['csBgPosMore','csBgPosBox'], ['csColorMore','csColorBox']].forEach(function(t){
      var btn = $(t[0]), box = $(t[1]);
      if(btn && box) btn.addEventListener('click', function(){
        var open = box.hidden;
        box.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.classList.toggle('open', open);
      });
    });

    /* 数据集操作：交给主聊天菜单执行 */
    document.querySelectorAll('[data-cs-act]').forEach(function(b){
      b.addEventListener('click', function(){
        var act = b.dataset.csAct;
        var target = document.querySelector('#chatMenu [data-chat-act="' + act + '"]');
        if(target){ close(); target.click(); }
      });
    });

    if($('csPeer')) $('csPeer').addEventListener('change', function(){ setNames('peer', this.value); });
    if($('csMe')) $('csMe').addEventListener('change', function(){ setNames('me', this.value); });

    /* 头像：美化「头像」页和功能「头像」区共用同一份文件输入与保存逻辑 */
    [['csAvaPeerUp', 'csAvaPeerFile', 'peer'], ['csFeatAvaPeerUp', 'csAvaPeerFile', 'peer'],
     ['csAvaMeUp', 'csAvaMeFile', 'me'], ['csFeatAvaMeUp', 'csAvaMeFile', 'me']].forEach(function(t){
      var up = $(t[0]);
      if(up) up.addEventListener('click', function(){
        var file = $(t[1]);
        if(file) file.click();
      });
    });
    [['csAvaPeerFile', 'peer'], ['csAvaMeFile', 'me']].forEach(function(t){
      var file = $(t[0]);
      if(file) file.addEventListener('change', function(){
        var f = this.files && this.files[0];
        this.value = '';
        readAvatar(f, t[1]);
      });
    });
    [['csAvaPeerRm', 'peer'], ['csFeatAvaPeerRm', 'peer'],
     ['csAvaMeRm', 'me'], ['csFeatAvaMeRm', 'me']].forEach(function(t){
      var b = $(t[0]);
      if(b) b.addEventListener('click', function(){ resetAvatar(t[1]); });
    });
    if($('csAvaShape')) $('csAvaShape').addEventListener('click', function(e){
      var b = e.target.closest('[data-shape]');
      if(!b) return;
      st.avatarShape = b.dataset.shape === 'circle' ? 'circle' : b.dataset.shape === 'square' ? 'square' : 'rounded';
      save(); applyAvatars();
    });
    if($('csAvaGlow')) $('csAvaGlow').addEventListener('click', function(){
      st.avaGlow = st.avaGlow === false;
      save(); applyAvatars();
    });
    if($('csAvaSize')) $('csAvaSize').addEventListener('input', function(){
      st.avaSize = num(this.value, 40, 28, 56);
      save(); applyAvatars();
    });

    /* 壁纸 */
    if($('csBgUp')) $('csBgUp').addEventListener('click', function(){ $('csBgFile').click(); });
    if($('csBgFile')) $('csBgFile').addEventListener('change', function(){
      var f = this.files && this.files[0];
      this.value = '';
      readBg(f);
    });
    if($('csBgRm')) $('csBgRm').addEventListener('click', function(){
      /* 只是不使用当前壁纸，图库里的还留着 */
      st.bgIdx = -1; save(); applyBg();
    });
    if($('csBgGalGrid')) $('csBgGalGrid').addEventListener('click', function(e){
      var del = e.target.closest('[data-bgdel]');
      if(del){ deleteBgAt(Number(del.dataset.bgdel)); return; }
      var pick = e.target.closest('[data-bgpick]');
      if(!pick) return;
      var idx = Number(pick.dataset.bgpick);
      var list = st.bgList || [];
      st.bgIdx = (isFinite(idx) && idx >= 0 && idx < list.length) ? idx : -1;
      save(); applyBg();
    });
    if($('csBgGalUndo')) $('csBgGalUndo').addEventListener('click', undoBgDelete);
    if($('csFit')) $('csFit').addEventListener('click', function(e){
      var b = e.target.closest('[data-fit]');
      if(!b) return;
      st.fit = b.dataset.fit; save(); applyBg();
    });
    [['csBgX','bgX',0,100], ['csBgY','bgY',0,100], ['csBgScale','bgScale',100,300]].forEach(function(t){
      var el = $(t[0]);
      if(!el) return;
      el.addEventListener('input', function(){
        st[t[1]] = num(this.value, D[t[1]], t[2], t[3]);
        setText(t[0] + 'Val', st[t[1]] + '%');
        save(); applyBg();
      });
    });
    if($('csFontUp')) $('csFontUp').addEventListener('click', function(){ $('csFontFile').click(); });
    if($('csFontFile')) $('csFontFile').addEventListener('change', function(){
      var f = this.files && this.files[0];
      this.value = '';
      readFont(f);
    });
    if($('csFontRm')) $('csFontRm').addEventListener('click', removeFont);

    if($('csBarsFull')) $('csBarsFull').addEventListener('click', function(){
      st.barsFull = !st.barsFull;
      save(); applyBars();
    });
    if($('csPillMask')) $('csPillMask').addEventListener('click', function(){
      st.pillMask = !st.pillMask;
      save(); applyBars();
    });
    if($('csShowSearch')) $('csShowSearch').addEventListener('click', function(){
      st.showSearch = !st.showSearch;
      save(); applyBars();
      if(!PREVIEW) setTimeout(refreshLive, 0);
    });
    if($('csOpenSearch')) $('csOpenSearch').addEventListener('click', function(){
      close();
      document.dispatchEvent(new CustomEvent('yanio-chat-search'));
    });
    if($('csReceipts')) $('csReceipts').addEventListener('click', function(){
      st.receipts = st.receipts === false;
      save(); applyReceipts();
    });

    /* 消息布局 / 时间轴 */
    if($('csLayout')) $('csLayout').addEventListener('click', function(e){
      var b = e.target.closest('[data-layout]');
      if(!b) return;
      st.layout = b.dataset.layout === 'stack' ? 'stack' : 'inline';
      save(); applyLayout();
    });
    if($('csGroup')) $('csGroup').addEventListener('click', function(e){
      var b = e.target.closest('[data-group]');
      if(!b) return;
      st.groupMin = num(b.dataset.group, 5, 0, 60);
      save(); applyLayout();
    });
    if($('csTimeline')) $('csTimeline').addEventListener('click', function(){
      st.timeline = st.timeline === false;
      save(); applyLayout();
    });
    if($('csTlStyle')) $('csTlStyle').addEventListener('click', function(e){
      var b = e.target.closest('[data-tl]');
      if(!b) return;
      st.tlStyle = ['pill', 'plain', 'line'].indexOf(b.dataset.tl) >= 0 ? b.dataset.tl : 'pill';
      save(); applyLayout();
    });
    if($('csTimeFmt')) $('csTimeFmt').addEventListener('click', function(e){
      var b = e.target.closest('[data-tf]');
      if(!b) return;
      st.timeFmt = b.dataset.tf === 'hms' ? 'hms' : 'hm';
      save(); applyLayout();
    });
    if($('csMsgGap')) $('csMsgGap').addEventListener('input', function(){
      st.msgGap = num(this.value, 19, 8, 34);
      save(); applyLayout();
    });
    if($('csResetLook')) $('csResetLook').addEventListener('click', resetLook);
    if($('csBubbleReset')) $('csBubbleReset').addEventListener('click', resetBubbles);
    if($('csHeadOp')) $('csHeadOp').addEventListener('input', function(){
      st.headOp = num(this.value, 100, 0, 100);
      save(); applyBars();
    });
    if($('csInputOp')) $('csInputOp').addEventListener('input', function(){
      st.inputOp = num(this.value, 100, 0, 100);
      save(); applyBars();
    });

    /* 气泡 */
    ['csInBg', 'csInInk', 'csOutBg', 'csOutInk'].forEach(function(id){
      var el = $(id);
      if(!el) return;
      el.addEventListener('click', function(){
        openColorPick(st[{ csInBg: 'inBg', csInInk: 'inInk', csOutBg: 'outBg', csOutInk: 'outInk' }[id]], function(v){
          st.bubbleOn = true;
          st[{ csInBg: 'inBg', csInInk: 'inInk', csOutBg: 'outBg', csOutInk: 'outInk' }[id]] = v;
          save(); applyBubbles(); syncBubbleUI();
        });
      });
    });
    if($('csRadius')) $('csRadius').addEventListener('input', function(){
      st.bubbleOn = true;
      st.radius = Number(this.value) || 18;
      save(); applyBubbles();
    });
    if($('csBubbleAlpha')) $('csBubbleAlpha').addEventListener('input', function(){
      st.bubbleOn = true;
      st.bubbleAlpha = num(this.value, 100, 0, 100);
      save(); applyBubbles();
    });
    if($('csBubblePad')) $('csBubblePad').addEventListener('input', function(){
      st.bubbleOn = true;
      st.bubblePad = num(this.value, 18, 8, 26);
      save(); applyBubbles();
    });
    if($('csMetaInk')) $('csMetaInk').addEventListener('click', function(){
      openColorPick(st.metaInk || 'rgba(60,56,50,.56)', function(v){
        st.metaInk = v;
        save(); applyBubbles(); syncBubbleUI();
      });
    });
    if($('csFontSize')) $('csFontSize').addEventListener('input', function(){
      st.bubbleOn = true;
      st.fontSize = num(this.value, 15, 12, 22);
      save(); applyBubbles();
    });
    var famTimer = 0;
    if($('csFontFamily')) $('csFontFamily').addEventListener('input', function(){
      st.fontFamily = this.value.trim().slice(0, 60);
      save();
      clearTimeout(famTimer);
      famTimer = setTimeout(applyCustomCss, 160);
    });
    var cssTimer = 0;
    [['csFontCss', 'fontCss'], ['csBubbleCss', 'bubbleCss']].forEach(function(t){
      var el = $(t[0]);
      if(!el) return;
      el.addEventListener('input', function(){
        st[t[1]] = this.value.slice(0, t[1] === 'bubbleCss' ? 8000 : 4000);
        save();
        clearTimeout(cssTimer);
        cssTimer = setTimeout(applyCustomCss, 160);
      });
    });

    var chat = $('chat');
    if(chat){
      var paint = function(){
        var pi = initial(peerName(), '联'), mi = initial(meName(), '用');
        document.querySelectorAll('.avatar-yan i').forEach(function(el){ if(el.textContent !== pi) el.textContent = pi; });
        document.querySelectorAll('.avatar-xu i').forEach(function(el){ if(el.textContent !== mi) el.textContent = mi; });
      };
      new MutationObserver(paint).observe(chat, { childList: true, subtree: true });
    }
  }

  /* 聊天记录从 IndexedDB 兜底读回后，设置里的昵称 / 预览再跟一次 */
  window.addEventListener('yanio-chat-hydrated', function(){
    try { st = load(); applyNames(); applyAvatars(); } catch(e) {}
  });

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
