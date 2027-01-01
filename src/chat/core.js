(function(){
  "use strict";

  const chat = document.getElementById('chat');
  const typing = document.getElementById('typing');
  const status = document.getElementById('status');
  let statusText = status.querySelector('span');
  const form = document.getElementById('composer');
  const input = document.getElementById('input');
  const jump = document.getElementById('jump');
  const POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);
  const RK = (window.Y && window.Y.recordkit) || {};
  /* 真实预览容器：只 hydrate / 排版 / 应用外观，不响应任何会写数据的操作 */
  const PREVIEW = !!window.YANIO_PREVIEW;
  /* 桌面应用中心卸载「聊天」后：即使聊天 iframe 已在后台预热，也停止自动回复与领取红包 */
  function appOffChat(){
    try {
      var top = window.top || window.parent || window;
      var H = top && top.Home;
      return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('chat'));
    } catch(e) { return false; }
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 背景：细雪 ---------- */
  const snow = document.getElementById('snow');
  if(!reduced){
    for(let i = 0; i < 24; i++){
      const flake = document.createElement('i');
      const size = (Math.random() * 1.7 + 0.9).toFixed(1);
      flake.style.left = (Math.random() * 100).toFixed(2) + '%';
      flake.style.width = size + 'px';
      flake.style.height = size + 'px';
      flake.style.opacity = (Math.random() * .4 + .18).toFixed(2);
      flake.style.animationDuration = (Math.random() * 16 + 14).toFixed(1) + 's';
      flake.style.animationDelay = (-Math.random() * 30).toFixed(1) + 's';
      snow.appendChild(flake);
    }
  }

  /* ---------- 背景：轻微视差 ---------- */
  if(!reduced && window.matchMedia('(hover:hover)').matches){
    const layers = Array.from(document.querySelectorAll('[data-depth]'));
    let raf = null, px = 0, py = 0;
    window.addEventListener('pointermove', function(e){
      px = (e.clientX / window.innerWidth - .5) * 2;
      py = (e.clientY / window.innerHeight - .5) * 2;
      if(raf) return;
      raf = requestAnimationFrame(function(){
        layers.forEach(function(el){
          const d = Number(el.dataset.depth) || 0;
          el.style.translate = (px * d).toFixed(2) + 'px ' + (py * d).toFixed(2) + 'px';
        });
        raf = null;
      });
    }, {passive:true});
  }

  /* ---------- 语音波形 ---------- */
  const heights = [38,62,88,52,74,100,58,34,80,94,56,30,68,86,46,28,62,84,50,26,42,20];
  function fillWave(wave){
    heights.forEach(function(h, i){
      const bar = document.createElement('i');
      bar.style.height = (4 + h * 0.17).toFixed(1) + 'px';
      bar.style.setProperty('--i', i);
      wave.appendChild(bar);
    });
  }
  document.querySelectorAll('.wave').forEach(fillWave);

  /* ---------- 工具 ---------- */
  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  function clock(ts){
    const d = ts ? new Date(ts) : new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }

  /* ---------- 外观设置 ----------
     聊天美化页写 yanio.chat.style.v1；这里只读布局 / 时间轴 / 时间格式，
     设置页改完派发 yanio-chat-style，本页立即重排，不需要刷新。 */
  const STYLE_KEY = 'yanio.chat.style.v1';
  let styleCid = '';
  function currentChatCid(){
    /* 先看根聊天档案：切换联系人时 storage 事件可能先到聊天文档、后到联系人注册表 */
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      if(d && d.profile && d.profile.id) return String(d.profile.id);
    } catch(e) {}
    try {
      if(window.Y && Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || 'ta');
    } catch(e) {}
    return 'ta';
  }
  /* 回复设置「跟随当前聊天框」：我在这边发消息时记一下当前联系人正在聊天框 */
  function markChatActive(){
    if(POV || PREVIEW) return;
    try {
      var R = window.Y && window.Y.reply;
      if(R && typeof R.markActiveBox === 'function') R.markActiveBox('chat', currentChatCid());
    } catch(e) {}
  }
  function readStyleCfg(){
    try {
      var raw = localStorage.getItem(STYLE_KEY);
      var doc = raw ? JSON.parse(raw) : null;
      if(!doc || typeof doc !== 'object' || Array.isArray(doc)) { styleCid = currentChatCid(); return { timeFmt: 'hms' }; }
      var cid = currentChatCid();
      styleCid = cid;
      var o = doc;
      if(cid !== 'ta'){
        var b = doc.byContact && typeof doc.byContact === 'object' ? doc.byContact[cid] : null;
        o = (b && typeof b === 'object') ? Object.assign({}, b) : {};
        if(o.timeFmt !== 'hm' && o.timeFmt !== 'hms') o.timeFmt = 'hms';
        return o;
      }
      /* 新用户没有外观存档 → 精确到秒；旧存档没写 timeFmt → 沿用旧默认的时分 */
      if(o.timeFmt !== 'hm' && o.timeFmt !== 'hms') o.timeFmt = Object.keys(o).length ? 'hm' : 'hms';
      return o;
    } catch(e) { styleCid = currentChatCid(); return { timeFmt: 'hms' }; }
  }
  let chatStyle = readStyleCfg();
  function cfgNum(v, def, min, max){
    const n = Number(v);
    if(!isFinite(n)) return def;
    return Math.max(min, Math.min(max, Math.round(n)));
  }
  function pad2(n){ return String(n).padStart(2, '0'); }
  function timeText(ts){
    const d = ts ? new Date(ts) : new Date();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return chatStyle.timeFmt === 'hm' ? hm : hm + ':' + pad2(d.getSeconds());
  }

  function scrollBottom(smooth){
    chat.scrollTo({top: chat.scrollHeight, behavior: (smooth && !reduced) ? 'smooth' : 'auto'});
  }

  function setStatus(text, isTyping){
    if(isTyping){
      /* 「正在输入…」只属于聊天里的气泡，不进顶栏。
         顶栏状态行保持原样（圆点 / 在线状态 / 心情都不动），
         这里只记一个标记，让状态模块在自己的重画时机里别把它冲掉 */
      status.classList.add('st-typing');
      return;
    }
    status.classList.remove('st-typing');
    if(window.YanioStatus && window.YanioStatus.render){
      window.YanioStatus.render();
    }else{
      status.innerHTML = '<i class="st-dot tone-online"></i><span>在线</span>';
      statusText = status.querySelector('span');
    }
  }

  function nearBottom(){
    return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 130;
  }


  /* ---------- 心率 ----------
     只出现在联系人发来的消息里（左侧 .msg.left），与昵称无关。
     是否允许显示先看「回复设置 → 聊天框 → 心跳显示」里聊天框的权限；
     允许后再按 shared/heart.js 的稳定概率为每条消息抽一次，刷新 / 重画结果不变。
     区间与状态文案统一走 shared/heart.js，和 TA 手机「健康」共用一份。 */
  const HEART = window.Y && window.Y.heart;

  function hrNode(hr){
    if(HEART && HEART.node){
      const node = HEART.node(hr);
      if(node) return node;
    }
    const el = document.createElement('span');
    el.className = 'hr';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', '心率 ' + hr.bpm + ' BPM，' + hr.status);
    el.title = hr.bpm + ' BPM · ' + hr.status;
    el.style.setProperty('--beat', (60 / hr.bpm).toFixed(2) + 's');
    el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg><b>' + hr.bpm + '</b>';
    return el;
  }

  /* 按当前消息 / 权限同步一条联系人消息上的心跳；权限关掉或缺席时把旧心跳摘掉 */
  function applyHr(article, m, cid){
    if(!article || !article.querySelector) return;
    const meta = article.querySelector('.meta');
    const old = article.querySelector('.hr');
    let hr = null;
    if(!POV && m && m.from === 'ta' && !m.viaPhone &&
       !article.classList.contains('right') && HEART && HEART.forMessage){
      const id = cid == null ? (renderedCid || currentChatCid()) : cid;
      hr = HEART.forMessage('chat', id, m);
    }
    if(!hr){
      if(old && old.parentNode) old.parentNode.removeChild(old);
      if(meta) meta.classList.remove('has-hr');
      return;
    }
    if(old) return;
    const time = article.querySelector('.meta .mtime') || (meta && meta.firstElementChild);
    if(!time) return;
    time.after(hrNode(hr));
    /* 给 CSS 一个不依赖 :has() 的标记（旧安卓 / 微信内核不支持 :has） */
    if(meta) meta.classList.add('has-hr');
  }

  /* 聊天框权限变化 / 刷新重画时按当前权限重新贴一遍心跳 */
  function refreshChatHearts(){
    if(POV) return;
    const cid = renderedCid || currentChatCid();
    const nodes = chat.querySelectorAll('article.msg[data-mid]');
    Array.prototype.forEach.call(nodes, function(el){
      let m = null;
      if(Array.isArray(chatList)){
        for(let i = chatList.length - 1; i >= 0; i--){
          if(chatList[i] && chatList[i].id === el.dataset.mid){ m = chatList[i]; break; }
        }
      }
      /* 刚发出的消息还没并进 chatList：用 DOM 上记的原文 / 时间还原同一把心跳钥匙 */
      if(!m && el.__yanioItem){
        const it = el.__yanioItem || {};
        m = {
          id: el.dataset.mid || '', at: Number(el.dataset.at) || Number(it.at) || 0,
          from: 'ta', kind: it.kind || 'text', text: it.text || '',
          img: it.img || it.src || '', viaPhone: it.viaPhone ? 1 : 0
        };
      }
      applyHr(el, m, cid);
    });
  }

  /* ---------- 语音播放 ----------
     聊天语音只播放真实录音：用户按住说话录下来的 audio 存在 IndexedDB（mref），
     TA 的语音也只来自字卡库上传的真实音频卡。没有音频文件的旧记录只标失效，
     不再用波形动画假装播放。 */
  let voiceAudio = null;
  let voicePlaySeq = 0;

  function voiceToast(msg){
    try {
      if(window.Y && window.Y.util && window.Y.util.toast){ window.Y.util.toast(msg); return; }
    } catch(e) {}
    try {
      if(window.parent && window.parent !== window && window.parent.Y &&
         window.parent.Y.util && window.parent.Y.util.toast){
        window.parent.Y.util.toast(msg);
      }
    } catch(e) {}
  }
  function resetVoiceUi(){
    Array.prototype.forEach.call(chat.querySelectorAll('.bubble.voice.playing'), function(v){
      v.classList.remove('playing');
      const p = v.querySelector('.play');
      if(p){
        p.setAttribute('aria-pressed', 'false');
        p.setAttribute('aria-label', v.dataset.audio ? '播放语音' : '语音文件已丢失');
      }
    });
  }
  function stopVoicePlay(){
    voicePlaySeq++;
    if(voiceAudio){
      try { voiceAudio.pause(); } catch(e) {}
      voiceAudio = null;
    }
    resetVoiceUi();
  }
  async function playVoice(voice, play){
    if(!voice || !play) return;
    const wasPlaying = voice.classList.contains('playing');
    stopVoicePlay();
    if(wasPlaying) return;
    const ref = voice.dataset.audio || '';
    if(!ref){
      voiceToast('这条语音没有音频文件');
      return;
    }
    const seq = voicePlaySeq;
    voice.classList.add('playing');
    play.setAttribute('aria-pressed', 'true');
    play.setAttribute('aria-label', '暂停语音');
    const src = await camSrc({ src: ref });
    if(seq !== voicePlaySeq || !voice.classList.contains('playing')) return;
    if(!src){
      stopVoicePlay();
      voiceToast('语音文件读取失败');
      return;
    }
    let audio = null;
    try {
      audio = new Audio(src);
      voiceAudio = audio;
      audio.onended = function(){ if(voiceAudio === audio) stopVoicePlay(); };
      audio.onerror = function(){
        if(voiceAudio !== audio) return;
        stopVoicePlay();
        voiceToast('语音播放失败');
      };
      const pr = audio.play();
      if(pr && pr.catch) pr.catch(function(){
        if(voiceAudio !== audio || seq !== voicePlaySeq) return;
        stopVoicePlay();
        voiceToast('语音播放失败，请点一下重试');
      });
    } catch(e) {
      if(voiceAudio === audio) stopVoicePlay();
      voiceToast('语音播放失败');
    }
  }

  /* 点聊天里的图片 / 表情包看大图（预览层挂在 body 上，Esc / 点空白关闭） */
  function closeImageView(){
    const box = document.getElementById('chat-img-view');
    if(!box) return;
    box.hidden = true;
    const img = box.querySelector('img');
    if(img) img.removeAttribute('src');
  }
  function openImageView(src){
    if(!src) return;
    let box = document.getElementById('chat-img-view');
    if(!box){
      box = document.createElement('div');
      box.id = 'chat-img-view';
      box.className = 'chat-img-view';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', '图片预览');
      box.innerHTML = '<img alt="图片预览"><button type="button" class="chat-img-x" aria-label="关闭">×</button>';
      box.addEventListener('click', function(ev){
        if(ev.target === box || ev.target.closest('.chat-img-x') || ev.target.tagName === 'IMG') closeImageView();
      });
      document.body.appendChild(box);
    }
    const img = box.querySelector('img');
    if(img) img.src = src;
    box.hidden = false;
  }
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape') return;
    const box = document.getElementById('chat-img-view');
    if(box && !box.hidden){ e.preventDefault(); e.stopImmediatePropagation(); closeImageView(); }
  }, true);

  /* 点聊天里的视频看播放层（挂在 body 上，Esc / 点空白关闭） */
  function closeVideoView(){
    const box = document.getElementById('chat-video-view');
    if(!box) return;
    const v = box.querySelector('video');
    if(v){ try { v.pause(); } catch(e) {} v.removeAttribute('src'); try { v.load(); } catch(e) {} }
    box.hidden = true;
  }
  function openVideoView(fig){
    if(!fig) return;
    let box = document.getElementById('chat-video-view');
    if(!box){
      box = document.createElement('div');
      box.id = 'chat-video-view';
      box.className = 'chat-video-view';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', '视频播放');
      box.innerHTML = '<video controls playsinline preload="metadata"></video><button type="button" class="chat-img-x" aria-label="关闭">×</button>';
      box.addEventListener('click', function(ev){
        if(ev.target === box || ev.target.closest('.chat-img-x')) closeVideoView();
      });
      document.body.appendChild(box);
    }
    const v = box.querySelector('video');
    /* videoref 记在整条消息（article.dataset）上：新发的和从记录渲染的都在那里 */
    const art = fig.closest ? fig.closest('article.msg') : null;
    const ref = String((art && art.dataset.videoref) || fig.dataset.videoref || '');
    if(v){
      const sync = mediaSrcSync(ref);
      if(sync){ v.src = sync; try { v.play(); } catch(e) {} }
      else if(ref && /^mref:/.test(ref)){
        camSrc({ src: ref }).then(function(src){
          if(box.hidden || !src) return;
          v.src = src;
          try { v.play(); } catch(e) {}
        });
      }
    }
    box.hidden = false;
  }
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape') return;
    const box = document.getElementById('chat-video-view');
    if(box && !box.hidden){ e.preventDefault(); e.stopImmediatePropagation(); closeVideoView(); }
  }, true);

  document.addEventListener('click', function(e){
    if(PREVIEW) return;
    const mAns = e.target.closest('[data-music-inv-answer]');
    if(mAns){
      e.preventDefault();
      e.stopPropagation();
      if(mAns.disabled) return;
      const mCard = mAns.closest('[data-invite-id]');
      const mId = mAns.getAttribute('data-invite-id') || (mCard && mCard.getAttribute('data-invite-id')) || '';
      postMusicHost({ type: 'yanio:music-inv-answer', inviteId: mId, answer: mAns.getAttribute('data-music-inv-answer') || '' });
      return;
    }
    const mPlay = e.target.closest('[data-music-play]');
    if(mPlay){
      if(mPlay.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      postMusicHost({ type: 'yanio:music-play', id: mPlay.getAttribute('data-music-play') || '' });
      return;
    }
    const recall = e.target.closest('.sys-line.can-open');
    if(recall){
      openRecall(recall.__yanioItem, recall);
      return;
    }
    const ghost = e.target.closest('.msg.blocked-ghost');
    if(ghost){
      openBlocked(ghost.__yanioItem, ghost);
      return;
    }
    const picFig = e.target.closest('.msg-pic');
    if(picFig){
      const img = picFig.querySelector('img');
      const src = img ? (img.currentSrc || img.getAttribute('src') || '') : '';
      if(src){ openImageView(src); return; }
    }
    const vfig = e.target.closest('.msg-video');
    if(vfig){
      openVideoView(vfig);
      return;
    }
    const play = e.target.closest('.voice .play');
    if(play){
      playVoice(play.closest('.voice'), play);
    }
  });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const recall = e.target.closest('.sys-line.can-open');
    if(recall){
      e.preventDefault();
      openRecall(recall.__yanioItem, recall);
      return;
    }
    const ghost = e.target.closest('.msg.blocked-ghost');
    if(ghost){
      e.preventDefault();
      openBlocked(ghost.__yanioItem, ghost);
    }
  });

  /* ============================================================
     回复设置：参考序字卡的回话规则，参数从桌面「设置」读
     ============================================================ */
  const FALLBACK = {
    pace: { min: 2, max: 10, bubbles: 3 },
    name: { on: true, mode: 'fast' },
    rn: { on: true, pct: 20, tipOn: true, tipPct: 35 },
    multi: { on: true, pct: 38, min: 2, max: 5, rand: true, syms: ['，', '。', '！', '？', '……', '——'] },
    poke: { on: true, pct: 10, fmt: 'std', tpl: '' },
    media: { on: true, sticker: 10, image: 5, voice: 5, emoji: 8 },
    kao: { on: true, pct: 5 },
    quote: { on: true, pct: 30, selfPct: 15 },
    recall: { on: true, pct: 25, refixPct: 35, afterPct: 8 },
    steal: { on: true, pct: 18, cool: 20, coolUnit: 'min', cards: true, mine: true, fwd: true, timerOn: false, timerMin: 30, timerMinUnit: 'min', timerPct: 8 }
  };
  function replyCfg(cid){
    try {
      if(window.Y && window.Y.reply){
        const cfg = window.Y.reply.load(cid);
        /* 分开设置时读聊天渠道自己的整套（节奏/回不回/怎么说话/余韵） */
        if(window.Y.reply.cfgFor) return window.Y.reply.cfgFor('chat', cfg);
        return cfg;
      }
    } catch(e) {}
    return FALLBACK;
  }
  /* 聊天渠道自己的回复节奏：设置里切到「分开」时读 channels.chat */
  function paceOf(cfg){
    try {
      if(window.Y && window.Y.reply && window.Y.reply.paceFor) return window.Y.reply.paceFor('chat', cfg);
    } catch(e) {}
    return (cfg && cfg.pace) || FALLBACK.pace;
  }
  function roll(p){ return p > 0 && Math.random() * 100 < p; }
  function span(a, b){
    a = Number(a) || 0;
    b = Number(b);
    if(!isFinite(b) || b < a) b = a;
    return a + Math.random() * (b - a);
  }
  function pickOne(list){ return list[Math.floor(Math.random() * list.length)]; }
  function escHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  /* ---------- 字卡库：桌面「字卡库 → 自行添加字卡 → 聊天」 ----------
     联系人优先用字卡库里的卡回话（含用户自己加的）；字卡库模块没加载时才退回内置短句。 */
  function matId(cid){
    try {
      if(cid){
        const id = String(cid);
        if(id !== activeCid()) return id;
      }
      const d = JSON.parse(localStorage.getItem('yanio.chat.v1'));
      return (d && d.profile && d.profile.id) || 'ta';
    } catch(e) { return 'ta'; }
  }
  function dedupe(list){
    const seen = {};
    return list.filter(function(t){
      const s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
      if(!s || seen[s]) return false;
      seen[s] = 1;
      return true;
    }).map(function(t){ return String(t).replace(/\s+/g, ' ').trim(); });
  }
  function matPool(paths, cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool) return [];
    let out = [];
    try {
      /* 桌面刚添加的字卡，聊天页（iframe 常驻）立刻能读到 */
      if(M.invalidate) M.invalidate();
      const id = matId(cid);
      (Array.isArray(paths) ? paths : [paths]).forEach(function(path){
        M.pool(id, path).forEach(function(x){
          const t = x && (x.text || x.title || x.name);
          if(t) out.push(String(t));
        });
      });
    } catch(e) { out = []; }
    return dedupe(out);
  }
  /* 字卡库里的整组 / 全卡被用户关掉时：别再拿内置池兜底，否则「关掉颜文字 / emoji」
     之后内置随机字卡还会继续冒出来。
     系统预设与公用自行添加的开关存在公用池 public，联系人专属卡存在自己的库：
     两边都要按各自的停用状态检查，不能只看当前联系人的 id（多联系人后公用池独立了）。 */
  function matMuted(path, cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool || !path) return false;
    path = Array.isArray(path) ? path[0] : path;
    if(!path) return false;
    try {
      if(M.invalidate) M.invalidate();
      const id = matId(cid);
      const pubId = M.PUBLIC_ID || 'public';
      const rawOf = function(sid){
        if(typeof M.importedRaw === 'function') return M.importedRaw(sid, path) || [];
        try {
          const d = typeof M.load === 'function' ? M.load(sid) : null;
          return d && d.text && Array.isArray(d.text[path]) ? d.text[path] : [];
        } catch(e) { return []; }
      };
      const anyEnabled = function(sid, list){
        if(!list || !list.length) return false;
        if(typeof M.isCardDisabled !== 'function') return true;
        for(let i = 0; i < list.length; i++){
          if(!M.isCardDisabled(sid, path, list[i])) return true;
        }
        return false;
      };
      const built = typeof M.builtin === 'function' ? (M.builtin(path) || []) : [];
      const pubImp = rawOf(pubId);
      const ownImp = (id && id !== pubId) ? rawOf(id) : [];
      const all = built.length + pubImp.length + ownImp.length;
      if(!all) return false;
      if(anyEnabled(pubId, built)) return false;
      if(anyEnabled(pubId, pubImp)) return false;
      if(id && id !== pubId && anyEnabled(id, ownImp)) return false;
      return true;
    } catch(e) {}
    return false;
  }
  function cardOr(paths, fallback, cid){
    const pool = matPool(paths, cid);
    if(pool.length) return pickOne(pool);
    if(paths && matMuted(Array.isArray(paths) ? paths[0] : paths, cid)) return '';
    return fallback;
  }
  /* 取字卡对象：导入的图片字卡带 src 时，聊天里直接发真实图片 */
  function pickMatItem(paths, cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool) return null;
    let out = [];
    try {
      if(M.invalidate) M.invalidate();
      const id = matId(cid);
      (Array.isArray(paths) ? paths : [paths]).forEach(function(path){
        M.pool(id, path).forEach(function(x){ if(x) out.push(x); });
      });
    } catch(e) { out = []; }
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  }
  /* 只取真正带图片地址的字卡：字卡库里没有图，就不发图（不再生成占位风景图） */
  function pickImageCard(paths, cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool) return null;
    let out = [];
    try {
      if(M.invalidate) M.invalidate();
      const id = matId(cid);
      (Array.isArray(paths) ? paths : [paths]).forEach(function(path){
        M.pool(id, path).forEach(function(x){ if(x && x.src) out.push(x); });
      });
    } catch(e) { out = []; }
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  }
  /* 只取真正带音频的语音字卡：字卡库里没上传语音卡，或者卡里没有音频，就不发语音
     （不再随机生成只有波形、没有声音的空白语音） */
  function pickVoiceCard(cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool) return null;
    let out = [];
    try {
      if(M.invalidate) M.invalidate();
      M.pool(matId(cid), 'import.语音').forEach(function(x){
        if(!x || typeof x !== 'object') return;
        const audio = String(x.audio || x.src || x.url || '').trim();
        if(!audio) return;
        const d = x.dur != null ? x.dur : (x.duration != null ? x.duration : x.sec);
        out.push({
          kind: 'voice',
          dur: Math.max(1, Math.round(Number(d) || 4)),
          audio: audio,
          text: String(x.text || x.title || x.name || '语音').trim() || '语音'
        });
      });
    } catch(e) { out = []; }
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  }
  /* TA 主动拍你时抽一张拍一拍，并把所在分组的念法一起带出来
     （面板里可按分组单独绑定，TA 抽到那一组的卡也按那一组念） */
  function pickPokeCard(cid){
    const M = window.Y && window.Y.materials;
    if(!M || !M.pool) return { action: '', cfg: null };
    let out = [];
    try {
      if(M.invalidate) M.invalidate();
      out = M.pool(matId(cid), 'import.拍一拍') || [];
    } catch(e) { out = []; }
    if(!out.length) return { action: '', cfg: null };
    const x = pickOne(out);
    const t = String((x && (x.text || x.title || x.name)) || '').replace(/\s+/g, ' ').trim();
    if(!t) return { action: '', cfg: null };
    const system = !!(x && typeof x === 'object' && x.system);
    const group = (x && typeof x === 'object' && x.group) ? String(x.group).trim() : (system ? '常用' : '未分组');
    const key = (system ? 'preset' : 'added') + '::' + group;
    let cfg = null;
    try {
      const R = window.Y && window.Y.reply;
      if(R && R.pokeCfgFor) cfg = R.pokeCfgFor(key);
    } catch(e) {}
    return { action: t, cfg: cfg };
  }

  /* 短句字卡池：拼句、引用、媒体都从这里取 */
  const BANKS = {
    idle: ['嗯，我在。', '你说。', '我听着。', '刚刚在想事情。', '慢慢说，不着急。', '在的。'],
    warm: ['记得吃点东西。', '别熬太晚。', '出门加件衣服。', '手冷就揣兜里。', '今晚早点睡。', '照顾好自己。'],
    snow: ['窗外又下雪了。', '风比昨天大。', '路上慢一点。', '雪落在窗台上。', '天色暗得早。', '回来暖一暖。'],
    miss: ['我也想你。', '今天也想过你。', '你在，我就在。', '再靠近一点。', '别走太远。', '有点想见你。'],
    food: ['吃了吗。', '别只喝咖啡。', '楼下那家还开着。', '给你留了热的。', '记得吃饱。', '去吃点东西。'],
    work: ['先把手头的事做完。', '累了就歇一会儿。', '别跟自己较劲。', '我等你。', '下班再说。', '不差这一会儿。'],
    mood: ['不开心就说出来。', '我在听。', '不用一个人扛。', '先深呼吸。', '会好一点的。', '我陪着你。'],
    night: ['晚安。', '早点睡。', '梦里见。', '灯我给你留着。', '明天再说也可以。', '睡吧，我在。'],
    photo: ['好看。', '拍得真好。', '这张像你。', '我也看到了。', '存下来了。', '再多发一张。'],
    poetic: ['把今天记下来。', '一天一页，慢慢写。', '想到就随手记。', '写下来的不会丢。', '日子会自己翻页。', '不赶，慢慢来。'],
    thank: ['收到了，谢谢。', '破费了。', '怎么突然发红包。', '领啦，谢谢你。', '谢谢，我收下了。']
  };
  const RULES = [
    { k: ['红包', '打赏'], b: 'thank' },
    { k: ['晚安', '睡了', '困', '睡觉', '好梦'], b: 'night' },
    { k: ['累', '忙', '加班', '辛苦', '烦'], b: 'work' },
    { k: ['想', '喜欢', '爱', '心动', '贴贴'], b: 'miss' },
    { k: ['冷', '降温', '下雨', '天气', '风', '雪'], b: 'snow' },
    { k: ['吃', '饿', '饭', '咖啡', '奶茶'], b: 'food' },
    { k: ['照片', '图', '拍', '好看'], b: 'photo' },
    { k: ['难受', '不开心', '生气', '难过', '哭'], b: 'mood' },
    { k: ['谢谢', '感谢', '在吗', '在干嘛', '干嘛'], b: 'idle' }
  ];
  const KAOMOJI = ['(｡･ω･｡)', '(￣▽￣)', '(*/ω＼*)', '(・ω・)', '(｡ì _ í｡)', '(´-ω-`)', '(๑•̀ㅂ•́)و✧', '(´,,•ω•,,)'];
  const EMOJIS = ['🌙', '☕️', '❄️', '🐈', '🫧', '🌿', '🍂', '💭'];
  /* 静默事件池：默认值挂在字卡库「查手机 → 已读不回原因」（readno.已读不回原因），
     系统预设与自行添加都从字卡库读取，可开关 / 可增删；这里保留一份默认池做兜底与旧记录归一。
     每条同时写用户侧（me）和联系人手机视角（ta）的文案；联系人靠抽字卡回话、不一定 100% 控制回复，
     所以联系人侧不写「你决定 / 你开启」这类主动操作，而是信号、网络、字卡抽取出的意外；
     block: true 的事件是真的信号被阻挡（消息暂存在门外，联系人手机收不到内容） */
  const QUIET_CARD_PATH = 'readno.已读不回原因';
  const QUIET_EVENTS = [
    { id: 'unread', me: '对方未读', ta: '消息已读 · 暂未回复' },
    { id: 'unseen', me: '对方还没有看到', ta: '这条消息暂未被查看' },
    { id: 'quiet', me: '那头安静了下来', ta: '聊天安静了一会儿' },
    { id: 'busy', me: '对方正忙 · 晚点再看', ta: '暂时没有回复 · 晚点再看' },
    { id: 'away', me: '对方暂时离开了', ta: '聊天窗口暂时安静着' },
    { id: 'dnd', me: '消息到达时对方在免打扰', ta: '免打扰时段 · 消息暂未提醒' },
    { id: 'pause', me: '回复在路上慢了一拍', ta: '字卡翻页停了一下 · 稍后再回' },
    { id: 'alone', me: '字卡没抽到合适的 · 稍后再看', ta: '这一轮字卡没抽到合适的回复' },
    { id: 'draw', me: '这一轮字卡还没抽出来', ta: '字卡抽取慢了半拍 · 回复稍后到' },
    { id: 'deck', me: '字卡库翻页中 · 等一下', ta: '字卡库翻页中 · 暂未抽出回复' },
    { id: 'door', me: '消息在门口停了一会儿', ta: '消息到达时卡了一下' },
    { id: 'think', me: '对方正在想怎么回复 · 等一下', ta: '正在想怎么回复这条消息…' },
    { id: 'draft', me: '对方打了几个字又删掉了', ta: '打了几个字 · 又删掉了' },
    { id: 'reread', me: '对方又看了一遍你的消息', ta: '重读了一遍这条消息 · 正在想怎么回' },
    { id: 'cardthink', me: '字卡还在斟酌 · 不是不想回', ta: '字卡斟酌中 · 不是不回' },
    { id: 'blocked', me: '消息被阻挡 · 需要静心等待', ta: '信号被阻挡 · 一条消息暂未送达', block: true },
    { id: 'barrier', me: '消息被信号拦下 · 稍后再试', ta: '信号传输中断 · 有一条消息暂存门外', block: true },
    { id: 'wifi', me: '信号掉了 · 消息还没送出去', ta: '网络波动 · 一条消息被挡在半路', block: true },
    { id: 'jam', me: '消息卡在半路 · 等待信号恢复', ta: '信号受到干扰 · 一条消息未送达', block: true },
    { id: 'blind', me: '对方好像进了信号盲区', ta: '信号盲区 · 有消息暂存在门外', block: true }
  ];
  /* 信号阻挡按条数：触发那条 + 后续 1–2 条（共 2–3 条）挡完自动恢复；
     没继续发消息时 6–10 秒兜底恢复（也可在联系人手机点「恢复信号」），不再按分钟硬挡 */
  const QUIET_BARRIER_TOTAL_MIN = 2;
  const QUIET_BARRIER_TOTAL_MAX = 3;
  const QUIET_BARRIER_AUTO_MIN = 6000;
  const QUIET_BARRIER_AUTO_MAX = 10000;
  /* 自行添加的原因字卡支持：「你看到的 → 联系人手机看到的」，句末加 [阻挡] / | 阻挡 会真的挡消息 */
  function parseQuietCardText(raw){
    let s = String(raw || '').trim();
    if(!s) return null;
    let block = false;
    const blk = /\s*(?:[\[【(（]\s*阻挡\s*[\]】)）]|[|｜]\s*阻挡)\s*$/;
    if(blk.test(s)){ block = true; s = s.replace(blk, '').trim(); }
    let me = s, ta = '';
    const m = s.match(/^(.*?)\s*(?:→|->|｜|\|)\s*(.*)$/);
    if(m){ me = m[1].trim(); ta = m[2].trim(); }
    if(!me) return null;
    return { id: '', me: me, ta: ta || me, block: block };
  }
  function quietCardToEvent(x, idx){
    if(!x) return null;
    if(typeof x === 'object'){
      const evId = String(x.ev || x.event || '').trim();
      if(evId){
        for(let i = 0; i < QUIET_EVENTS.length; i++){
          if(QUIET_EVENTS[i].id === evId) return QUIET_EVENTS[i];
        }
      }
    }
    if(typeof x === 'string') return parseQuietCardText(x);
    let me = String(x.text || x.title || x.name || '').trim();
    if(!me) return null;
    let ta = String(x.ta || x.taText || '').trim();
    let block = !!(x.block || x.quietBlock);
    const p = parseQuietCardText(me);
    if(p){
      if(p.block) block = true;
      if(p.me) me = p.me;
      if(!ta) ta = p.ta;
    }
    if(!ta) ta = me;
    return { id: '', me: me, ta: ta, block: block };
  }
  function quietEventOf(m){
    if(!m) return null;
    const id = String(m.event || '');
    if(id){
      for(let i = 0; i < QUIET_EVENTS.length; i++){
        if(QUIET_EVENTS[i].id === id) return QUIET_EVENTS[i];
      }
    }
    const text = String(m.text || '').trim();
    for(let i = 0; i < QUIET_EVENTS.length; i++){
      if(QUIET_EVENTS[i].me === text) return QUIET_EVENTS[i];
    }
    return null;
  }
  function quietIsBlock(m){
    if(m && m.quietBlock) return true;
    const ev = quietEventOf(m);
    return !!(ev && ev.block);
  }
  function quietLineText(m){
    if(!m) return '';
    const ev = quietEventOf(m);
    /* 事件文案以事件池为准（旧记录里的「你开启静心屏障」等旧文案也顺手归一） */
    if(ev) return POV ? ev.ta : ev.me;
    if(POV){
      if(m.taText) return String(m.taText);
      return String(m.text || '');
    }
    return String(m.text || '');
  }
  function quietPool(cid){
    const M = window.Y && window.Y.materials;
    if(M && M.pool){
      try {
        if(M.invalidate) M.invalidate();
        const list = M.pool(matId(cid), QUIET_CARD_PATH) || [];
        const out = [];
        list.forEach(function(x, i){
          const ev = quietCardToEvent(x, i);
          if(ev) out.push(ev);
        });
        return out;
      } catch(e) {}
    }
    return QUIET_EVENTS.slice();
  }

  function bankFor(text){
    const s = String(text || '');
    for(let i = 0; i < RULES.length; i++){
      if(RULES[i].k.some(function(k){ return s.indexOf(k) >= 0; })) return RULES[i].b;
    }
    return Math.random() < .35 ? 'poetic' : 'idle';
  }
  /* 内置短句 → 字卡库里的对应分类（自行添加的卡也挂在同一路径下） */
  const BANK_PATHS = {
    night: ['reply.晚安'],
    work: ['reply.工作', 'reply.累了'],
    miss: ['reply.想你'],
    snow: ['reply.天气'],
    food: ['reply.吃饭'],
    photo: ['reply.照片'],
    mood: ['reply.难过'],
    idle: ['reply.疑问', 'reply.闲聊', 'reply.通用'],
    poetic: ['reply.通用'],
    warm: ['reply.通用'],
    thank: ['reply.感谢']
  };
  function cardSource(bank, cid){
    /* 「字卡库 → 自行添加字卡 → 聊天」里的主字卡就是 TA 回话用的卡，有就优先用 */
    const main = matPool(['import.主字卡'], cid);
    if(main.length) return main;
    return matPool(BANK_PATHS[bank] || BANK_PATHS.idle, cid);
  }
  function pickCards(bank, n, cid){
    const base = cardSource(bank, cid);
    let pool;
    if(base.length){
      pool = base.slice();
    } else {
      const bankPaths = BANK_PATHS[bank] || BANK_PATHS.idle;
      /* 字卡库里这一组系统预设被整组或全卡关掉时，不再拿内置池兜底 */
      if((bankPaths || []).length && bankPaths.every(function(p){ return matMuted(p, cid); })) return [];
      pool = (BANKS[bank] || BANKS.idle).slice();
    }
    const out = [];
    let bag = pool.slice();
    while(out.length < n){
      if(!bag.length) bag = pool.slice();
      const i = Math.floor(Math.random() * bag.length);
      out.push(bag.splice(i, 1)[0]);
    }
    return out;
  }
  function joinCards(parts, cfg){
    const list = parts.filter(function(x){ return x !== '' && x != null; });
    if(list.length <= 1) return list.join('');
    const ends = '，。！？…—、；：';
    let out = String(list[0]);
    for(let i = 1; i < list.length; i++){
      let sym = ' ';
      if(cfg.multi.rand && cfg.multi.syms.length) sym = pickOne(cfg.multi.syms);
      const prev = out.slice(-1);
      if(sym !== ' ' && sym !== '\n' && ends.indexOf(prev) >= 0) sym = ' ';
      out += sym + String(list[i]);
    }
    return out;
  }
  function chooseQuote(cfg, mine, ta){
    if(!cfg.quote.on || !roll(cfg.quote.pct)) return null;
    if(ta && roll(cfg.quote.selfPct)) return { from: 'ta', text: String(ta).slice(0, 60) };
    if(mine) return { from: 'me', text: String(mine).slice(0, 60) };
    return null;
  }
  function rollMedia(cfg, cid){
    if(!cfg.media.on) return null;
    const m = cfg.media;
    if(roll(m.sticker)){
      const card = pickMatItem('import.表情包', cid);
      if(card && card.src) return { kind: 'image', src: String(card.src), text: card.text || '表情', sticker: 1 };
      if(card && card.text) return { kind: 'sticker', text: card.text };
      return null;
    }
    if(roll(m.image)){
      const card = pickImageCard('import.图片', cid);
      if(card) return { kind: 'image', src: String(card.src), text: card.text || '' };
      return null;
    }
    if(roll(m.voice)){
      /* 只发字卡库「语音」分类里带音频的真实语音；没有就跳过，继续看后面的 emoji */
      const voice = pickVoiceCard(cid);
      if(voice) return voice;
    }
    if(roll(m.emoji)){
      const emo = cardOr('import.emoji', pickOne(EMOJIS), cid);
      if(!emo) return null;
      const out = { kind: 'emoji', text: emo };
      /* 按设置的「大表情」概率发成不带气泡的大透明 emoji */
      if(roll(m.bigEmoji)) out.big = 1;
      return out;
    }
    return null;
  }
  function composeOne(cfg, bank, quote, cid){
    const med = rollMedia(cfg, cid);
    if(med) return med;
    const n = (cfg.multi.on && roll(cfg.multi.pct))
      ? cfg.multi.min + Math.floor(Math.random() * Math.max(1, cfg.multi.max - cfg.multi.min + 1))
      : 1;
    const cards = pickCards(bank, n, cid);
    if(!cards.length) return null;
    const item = { kind: 'text', text: joinCards(cards, cfg) };
    if(quote) item.quote = quote;
    if(cfg.kao.on && roll(cfg.kao.pct)){
      const kao = cardOr('import.颜文字', pickOne(KAOMOJI), cid);
      if(kao) item.kao = kao;
    }
    return item;
  }
  function composeBatch(cfg, job, sess){
    const pace = paceOf(cfg);
    let count = 1 + Math.floor(Math.random() * Math.max(1, pace.bubbles));
    if(job.cap) count = Math.min(count, job.cap);
    const cid = sess && sess.cid;
    const bank = bankFor(job.text || (sess ? sess.lastMineText : ''));
    const quote = chooseQuote(cfg, sess ? sess.lastMineQuote : '', sess ? sess.lastTaQuote : '');
    const out = [];
    for(let i = 0; i < count; i++){
      const it = composeOne(cfg, bank, i === 0 ? quote : null, cid);
      if(it) out.push(it);
    }
    return out;
  }

  /* ---------- 每个联系人独立会话状态 ----------
     切联系人不再打断正在等待的回复：各联系人的队列 / 字卡记忆 / 输入状态 /
     信号阻挡计时都按联系人 id 各自保存；异步回复写进各自聊天档案，
     只有当前正在看的联系人更新 DOM 与「正在输入…」。 */
  const SESSIONS = Object.create(null);
  function newSession(cid){
    return {
      cid: cid,
      queue: [],
      draining: false,
      drainToken: 0,
      /* 清空当前这个联系人聊天时 +1：等待中的回复 / 定时器发现代次变了就中止 */
      epoch: 0,
      turnSeq: 0,
      lastMineText: '',
      lastTaText: '',
      lastMineQuote: '',
      lastTaQuote: '',
      silentRun: 0,
      silentCount: 0,
      barrierHeld: false,
      barrierTimer: 0,
      typing: false,
      typingSince: 0,
      seenJobs: {}
    };
  }
  function activeCid(){
    try {
      const d = readChatDoc();
      if(d && d.profile && d.profile.id) return String(d.profile.id);
    } catch(e) {}
    try {
      if(window.Y && window.Y.contacts && window.Y.contacts.activeId) {
        return String(window.Y.contacts.activeId() || 'ta');
      }
    } catch(e) {}
    return 'ta';
  }
  function sessionFor(cid){
    cid = String(cid || activeCid() || 'ta');
    let s = SESSIONS[cid];
    if(!s) s = SESSIONS[cid] = newSession(cid);
    return s;
  }
  function activeSession(){ return sessionFor(activeCid()); }
  function isActiveCid(cid){
    return !cid || String(cid) === activeCid();
  }

  function quoteName(quote, cid){
    var from = typeof quote === 'string' ? quote : (quote && quote.from);
    /* 用手机发（viaPhone）的消息：引用署名写真实按键人，不是被用账号 */
    if(quote && typeof quote === 'object' && quote.viaPhone) return viaSenderName(from === 'me' ? 'me' : 'ta', quote, cid);
    if(from === 'me') return '你';
    return chatNames(cid).peer || 'TA';
  }

  function peerLabel(cid){
    return chatNames(cid).peer || '对方';
  }
  /* 用手机发消息的「真实按键人」昵称：
     viaPhone 消息存的是被用账号（from），按键的却是另一方。
     from==='ta'（我用联系人手机发的）→ 写我的昵称；
     from==='me'（梦角偷用我手机发的）→ 写联系人昵称。
     不读顶栏 .peer-name：那个在梦角视角会被换成梦女，来源不稳。 */
  function chatNames(cid){
    var doc = cid ? readChatDocFor(cid) : readChatDoc();
    var p = (doc && doc.profile) || {};
    var me = String(p.me || '').trim();
    if(!me || me === '序' || me === '我') me = '用户';
    var peer = String(p.name || '').trim() || '联系人';
    try {
      var C = window.Y && Y.contacts;
      if(C && typeof C.contactName === 'function'){
        var pid = p.id ? String(p.id) : (cid ? String(cid) : '');
        var cn = C.contactName(pid);
        if(cn) peer = String(cn);
      }
    } catch(e) {}
    return { me: me, peer: peer };
  }
  function pokeFmtOf(cfg){
    var p = (cfg && cfg.poke) || FALLBACK.poke;
    var fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    return {
      fmt: fmts.indexOf(p.fmt) >= 0 ? p.fmt : 'std',
      tpl: typeof p.tpl === 'string' ? p.tpl : ''
    };
  }
  /* 拍一拍念法：卡上写的是动作原文，主语与名字在这里现拼（对齐序字卡） */
  function pokeSayText(from, action, fmt, tpl, cid){
    var R = window.Y && window.Y.reply;
    if(R && R.pokeSay) return R.pokeSay(from, action, chatNames(cid), fmt, tpl);
    var n = chatNames(cid);
    var a = String(action == null ? '' : action).trim();
    if(!a) return from === 'me' ? (n.me + '拍了拍' + n.peer) : (n.peer + ' 拍了拍' + n.me);
    if(fmt === 'raw') return a;
    var act = a.replace(/^我/, '');
    if(fmt === 'subj') return (from === 'me' ? n.me : n.peer) + ' ' + act;
    if(fmt === 'tpl'){
      var t = String(tpl || '').trim() || '{拍} {动作}';
      return t.replace(/\{我\}/g, n.me).replace(/\{TA\}/g, n.peer)
        .replace(/\{拍\}/g, from === 'me' ? n.me : n.peer)
        .replace(/\{被拍\}/g, from === 'me' ? n.peer : n.me)
        .replace(/\{动作\}/g, act);
    }
    return from === 'me' ? (n.me + act.replace(/你(?!们)/g, n.peer)) : (n.peer + ' ' + act.replace(/你(?!们)/g, n.me));
  }
  function viaSenderName(from, item, cid){
    /* 多联系人：抢手机消息带 viaSenderId（联系人 id），按通讯录昵称动态显示 */
    if(item && item.viaSenderId && window.Y && Y.contacts && Y.contacts.name){
      try {
        var cn = Y.contacts.name(item.viaSenderId, 'sms');
        if(cn) return cn;
      } catch(e) {}
    }
    if(item && item.viaSenderName) return item.viaSenderName;
    var n = chatNames(cid);
    return from === 'me' ? n.peer : n.me;
  }
  function makeViaMark(from, item, cid){
    var mark = document.createElement('i');
    mark.className = 'via-mark';
    var who = document.createElement('b');
    who.className = 'via-name';
    mark.appendChild(document.createTextNode('由 '));
    mark.appendChild(who);
    mark.appendChild(document.createTextNode(' 发送'));
    var name = mark.querySelector('.via-name');
    if(name) name.textContent = viaSenderName(from === 'me' ? 'me' : 'ta', item, cid);
    return mark;
  }
  function addViaMark(el, from, item, cid){
    if(!el) return;
    var meta = el.querySelector('.meta');
    if(!meta) return;
    var mark = el.querySelector('.via-mark');
    if(!mark){
      mark = makeViaMark(from, item, cid);
      meta.insertBefore(mark, meta.firstChild);
      mark = meta.querySelector('.via-mark');
    }
    var name = mark && mark.querySelector('.via-name');
    if(name) name.textContent = viaSenderName(from === 'me' ? 'me' : 'ta', item, cid);
    /* 同段合并时靠这个类让带「由 xx 发送」的 meta 仍然显示，不依赖 :has() */
    meta.classList.add('has-mark');
  }
  /* 拍一拍这类居中系统话没有 .meta，小标直接挂在胶囊旁边 */
  function addSysVia(el, from, item, cid){
    if(!el) return;
    var old = el.querySelector('.via-mark');
    if(old) old.remove();
    var mark = makeViaMark(from, item, cid);
    mark.classList.add('sys-via');
    el.appendChild(mark);
  }
  /* 转发来的消息：原消息是跨手机发的，补一个「由 用户 / 联系人 发送」小标 */
  function addFwdVia(el, role, cid){
    if(!el) return;
    var meta = el.querySelector('.meta');
    if(!meta) return;
    var old = el.querySelector('.fwd-via');
    if(old) old.remove();
    var n = chatNames(cid);
    var mark = document.createElement('i');
    mark.className = 'via-mark fwd-via';
    var who = document.createElement('b');
    who.className = 'via-name';
    who.textContent = role === 'contact' ? n.peer : n.me;
    mark.appendChild(document.createTextNode('由 '));
    mark.appendChild(who);
    mark.appendChild(document.createTextNode(' 发送'));
    meta.insertBefore(mark, meta.firstChild);
    meta.classList.add('has-mark');
  }

  function makeMine(text, at, quote, cid){
    const now = timeText(at);
    const article = document.createElement('article');
    article.className = 'msg right enter';
    article.dataset.own = 'true';
    article.innerHTML =
      AVA_ME +
      '<div class="body">' +
        '<div class="bubble"></div>' +
        '<div class="meta"><span class="mtime">' + now + '</span><span class="receipt">已送达</span></div>' +
      '</div>';
    const bubble = article.querySelector('.bubble');
    if(quote && (quote.text || quote.img)){
      const q = document.createElement('div');
      q.className = 'msg-quote';
      q.innerHTML = quoteHead(quote, cid) + quotePicHtml(quote) +
        (quote.text ? '<span class="mq-text">' + escHtml(quote.text) + '</span>' : '');
      bubble.appendChild(q);
      hydrateQuoteImgs(q);
      const body = document.createElement('span');
      body.className = 'txt';
      body.textContent = text;
      bubble.appendChild(body);
    }else{
      /* 整条只有表情：和联系人那边（makeMsg → textInner）判同一套，字号才对得上 */
      if(isEmojiOnly(text)) bubble.classList.add('emoji-only');
      bubble.textContent = text;
    }
    decorateLink(article, text);
    return article;
  }

  /* 梦角手机发出去的文字：数据算联系人账号（from:ta）。
     左右交给 pov.js 统一翻转（联系人手机里翻到右边、联系人头像），
     小标由 makeMsg 里的 addViaMark 按真实按键人写「由用户发送」。 */
  function makePovText(text, at, quote, cid){
    const item = { kind: 'text', text: text, at: at, viaPhone: 1 };
    if(quote) item.quote = quote;
    return makeMsg('ta', item, cid);
  }

  /* 文字里有网址：补一张可点的链接卡。只做渲染，消息文字照旧存，链接仍在 text 里 */
  function decorateLink(article, text){
    const L = window.Y && window.Y.links;
    if(!L || !text) return;
    const url = L.first(text);
    if(!url) return;
    const body = article.querySelector('.body');
    const meta = body && body.querySelector('.meta');
    if(!body || !meta) return;
    const card = L.html(url);
    if(!card) return;
    meta.insertAdjacentHTML('beforebegin', card);
    /* 整条只发了网址：文字气泡收起来，只留卡片（和微信一样） */
    if(!L.split(text).rest){
      const b = body.querySelector('.bubble');
      if(b && !b.querySelector('.msg-quote')) b.classList.add('bubble-link-only');
    }
  }

  const AVA_TA = '<span class="avatar avatar-yan" aria-hidden="true"><svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="translate(5 5) scale(1.25)" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></g></svg></span>';
  const AVA_ME = '<span class="avatar avatar-xu" aria-hidden="true"><svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="translate(5 5) scale(1.25)" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></g></svg></span>';

  function voiceInner(dur, audio){
    const n = Math.max(1, Math.round(Number(dur) || 4));
    const has = !!audio;
    return '<div class="bubble voice' + (has ? '' : ' missing') + '" data-dur="' + n + '"' +
        (has ? ' data-audio="' + escHtml(audio) + '"' : '') + '>' +
      '<button class="play" type="button" aria-label="' + (has ? '播放语音' : '语音文件已丢失') + '" aria-pressed="false"' +
        (has ? '' : ' title="语音文件已丢失"') + '>' +
        '<svg class="ic-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>' +
        '<svg class="ic-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z"/></svg>' +
      '</button>' +
      '<span class="wave" aria-hidden="true"></span>' +
      '<span class="dur">0:' + String(Math.min(59, n)).padStart(2, '0') + '</span>' +
    '</div>';
  }

  function quoteHead(quote, cid){
    var name = quoteName(quote, cid);
    var badge = (quote && typeof quote === 'object' && quote.viaPhone)
      ? '<i class="via-mark quote-via">由 <b class="via-name">' + escHtml(name) + '</b> 发送</i>'
      : '';
    return '<div class="mq-head"><b>' + escHtml(name) + '</b>' + badge + '</div>';
  }
  /* 引用的图片 / 表情包缩略图：img 存的是媒体引用（mref）或 dataURL，
     和消息图片同一套解析，取不到地址时先留 data-mref 等异步补上。 */
  function quotePicHtml(quote){
    if(!quote || !quote.img) return '';
    var ref = String(quote.img || '');
    if(!ref) return '';
    var direct = /^mref:/.test(ref) ? mediaSrcSync(ref) : ref;
    var sticker = !!quote.sticker;
    return '<div class="mq-pic' + (sticker ? ' sticker' : '') + '">' +
      '<img' + (direct ? ' src="' + escHtml(direct) + '"' : ' data-mref="' + escHtml(ref) + '"') +
      ' decoding="async" alt="' + (sticker ? '表情包' : '图片') + '"></div>';
  }
  function hydrateQuoteImgs(root){
    if(!root || !root.querySelectorAll) return;
    var imgs = root.querySelectorAll('.msg-quote img[data-mref], .rc-quote img[data-mref]');
    for(var i = 0; i < imgs.length; i++){
      (function(img){
        var ref = img.getAttribute('data-mref');
        if(!ref || img.dataset.qLoading === '1') return;
        img.dataset.qLoading = '1';
        camSrc({ img: ref }).then(function(src){
          if(!src) return;
          img.src = src;
          img.removeAttribute('data-mref');
        });
      })(imgs[i]);
    }
  }
  function textInner(item, cid){
    var quote = '';
    if(item.quote){
      quote = '<div class="msg-quote">' + quoteHead(item.quote, cid) + quotePicHtml(item.quote) +
        (item.quote.text ? '<span class="mq-text">' + escHtml(item.quote.text) + '</span>' : '') +
        '</div>';
    }
    /* 整条只有表情：和表情面板发出的走同一档字号；带引用 / 带颜文字时保持普通气泡 */
    var pureEmoji = !quote && !item.kao && isEmojiOnly(item.text);
    return '<div class="bubble' + (pureEmoji ? ' emoji-only' : '') + '">' + quote +
      '<span class="txt">' + escHtml(item.text) + '</span>' +
      (item.kao ? '<span class="kao">' + escHtml(item.kao) + '</span>' : '') +
    '</div>';
  }

  /* 整条只有一个 / 几个表情时，和表情面板发出去的用同一档字号（27px）。
     以前只有「表情面板」发的是 kind:'emoji'，输入框里打出来的表情是 kind:'text'，
     走普通气泡的 15px —— 于是同一个人发的表情，两边一大一小。
     判定只认 Extended_Pictographic（附肤色 / ZWJ / 变体符 / 键帽），
     数字和字母不放行，「12345」这种不会被撑成大字号。 */
  const EMOJI_ONLY_RE = /^[\p{Extended_Pictographic}\u200D\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]+$/u;
  function isEmojiOnly(text){
    const t = String(text || '').replace(/\s+/g, '');
    if(!t || t.length > 24) return false;
    if(!EMOJI_ONLY_RE.test(t)) return false;
    return /\p{Extended_Pictographic}/u.test(t);
  }

  function fmtPacketAmount(n){
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return v.toFixed(2);
  }
  function packetCardHtml(pk){
    pk = pk && typeof pk === 'object' ? pk : {};
    var op = !!pk.opened;
    var bless = String(pk.bless || '恭喜发财，大吉大利');
    return '<span class="packet-ic" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24"><rect x="6" y="3.5" width="12" height="17" rx="2.6"/><path d="M6.5 7.3c1.9 1.5 3.6 2.3 5.5 2.3s3.6-.8 5.5-2.3"/><circle cx="12" cy="11.4" r="2.1"/></svg>' +
      '</span>' +
      '<span class="packet-info">' +
        '<b class="packet-bless">' + escHtml(bless) + '</b>' +
        '<span class="packet-sub">' + (op ? '已领取 · ¥' + fmtPacketAmount(pk.amount) : '红包') + '</span>' +
      '</span>' +
      '<span class="packet-state" aria-hidden="true">' + (op ? '已领' : '開') + '</span>';
  }

  /* 表情包：图片解码后把原始比例写进 aspect-ratio。
     容器尺寸本来就由这张图撑出来，极端内核会把「父宽→子宽」的互相依赖
     解成方框再 cover 裁一刀；有了确定比例，任何内核都只会等比缩放。
     先挂 load 再判断 complete，src 稍后才补上（mref）的情况也能吃到。 */
  function lockStickerAR(img){
    if(!img) return;
    const apply = function(){
      if(img.naturalWidth && img.naturalHeight){
        img.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
      }
    };
    img.addEventListener('load', apply, { once: true });
    if(img.complete && img.naturalWidth) apply();
  }

  /* 音乐卡片 / 一起听邀请：和桌面其他聊天框共用一套结构（.mc-* 样式） */
  function readMusicInviteList(){
    try {
      var d = JSON.parse(localStorage.getItem('yanio.music.v1') || 'null');
      return d && Array.isArray(d.invites) ? d.invites : [];
    } catch(e) { return []; }
  }
  function musicInviteView(mu){
    if(!mu || typeof mu !== 'object' || !(mu.invite || mu.inviteId)) return null;
    var inv = null;
    if(mu.inviteId){
      var arr = readMusicInviteList();
      for(var i = 0; i < arr.length; i++){ if(arr[i] && String(arr[i].id) === String(mu.inviteId)){ inv = arr[i]; break; } }
    }
    var state = inv ? String(inv.state || 'pending') : String(mu.inviteState || 'pending');
    if(['pending','accepted','later','rejected'].indexOf(state) < 0) state = 'pending';
    var by = inv ? (inv.by === 'ta' ? 'ta' : 'me') : (mu.inviteBy === 'ta' ? 'ta' : 'me');
    return {
      id: String(mu.inviteId || (inv && inv.id) || ''),
      state: state, by: by,
      trackId: String((inv && inv.trackId) || mu.id || '')
    };
  }
  function musicInviteStatus(v){
    if(!v) return '';
    if(v.state === 'accepted') return '已答应，正在一起听';
    if(v.state === 'later') return v.by === 'me' ? 'TA 说等会儿再听' : '你说等会儿';
    if(v.state === 'rejected') return v.by === 'me' ? 'TA 婉拒了' : '已婉拒';
    return v.by === 'me' ? '已邀请 TA 一起听' : 'TA 邀你一起听';
  }
  function musicCardInner(item){
    var mu = item && item.music && typeof item.music === 'object' ? item.music : {};
    var title = String(mu.title || '').trim() || '分享音乐';
    var artist = String(mu.artist || '').trim();
    var id = String(mu.id || mu.trackId || '').trim();
    var view = musicInviteView(mu);
    if(!view){
      return '<button type="button" class="mc-card mc-song" data-music-play="' + escHtml(id) + '"' + (id ? '' : ' disabled') + ' aria-label="播放 ' + escHtml(title) + '">' +
        '<span class="mc-ic" aria-hidden="true">♪</span>' +
        '<span class="mc-main"><b>' + escHtml(title) + '</b>' + (artist ? '<em>' + escHtml(artist) + '</em>' : '') + '</span>' +
        '<span class="mc-tag">音乐</span>' +
      '</button>';
    }
    var status = musicInviteStatus(view);
    var canAnswer = view.by === 'ta' && view.state === 'pending';
    var acts = canAnswer
      ? '<button type="button" data-music-inv-answer="accepted" data-invite-id="' + escHtml(view.id) + '">答应</button>' +
        '<button type="button" data-music-inv-answer="later" data-invite-id="' + escHtml(view.id) + '">等会儿</button>' +
        '<button type="button" data-music-inv-answer="rejected" data-invite-id="' + escHtml(view.id) + '">婉拒</button>'
      : '';
    return '<div class="mc-card mc-invite" data-invite-id="' + escHtml(view.id) + '" data-invite-state="' + escHtml(view.state) + '">' +
      '<button type="button" class="mc-hit" data-music-play="' + escHtml(id || view.trackId) + '"' + ((id || view.trackId) ? '' : ' disabled') + ' aria-label="播放 ' + escHtml(title) + '">' +
        '<span class="mc-ic mc-ic-inv" aria-hidden="true">♫</span>' +
        '<span class="mc-main"><b>' + escHtml(title) + '</b>' + (artist ? '<em>' + escHtml(artist) + '</em>' : '') + '</span>' +
        '<span class="mc-tag">一起听</span>' +
      '</button>' +
      '<div class="mc-state' + (view.state === 'accepted' ? ' live' : '') + '"><i></i><span data-mc-state>' + escHtml(status) + '</span></div>' +
      '<div class="mc-acts"' + (canAnswer ? '' : ' hidden') + '>' + acts + '</div>' +
    '</div>';
  }
  function refreshMusicInviteCards(){
    if(!chat) return;
    var arr = readMusicInviteList();
    var nodes = chat.querySelectorAll('.mc-invite[data-invite-id]');
    for(var i = 0; i < nodes.length; i++){
      var el = nodes[i];
      var id = el.getAttribute('data-invite-id');
      var inv = null;
      for(var j = 0; j < arr.length; j++){ if(arr[j] && String(arr[j].id) === String(id)){ inv = arr[j]; break; } }
      if(!inv) continue;
      var state = ['pending','accepted','later','rejected'].indexOf(inv.state) >= 0 ? inv.state : 'pending';
      var view = { id: id, state: state, by: inv.by === 'ta' ? 'ta' : 'me' };
      el.setAttribute('data-invite-state', state);
      var txt = el.querySelector('[data-mc-state]');
      if(txt) txt.textContent = musicInviteStatus(view);
      var st = el.querySelector('.mc-state');
      if(st) st.classList.toggle('live', state === 'accepted');
      var acts = el.querySelector('.mc-acts');
      if(acts){
        var canAnswer = view.by === 'ta' && state === 'pending';
        acts.hidden = !canAnswer;
        acts.innerHTML = canAnswer
          ? '<button type="button" data-music-inv-answer="accepted" data-invite-id="' + escHtml(id) + '">答应</button>' +
            '<button type="button" data-music-inv-answer="later" data-invite-id="' + escHtml(id) + '">等会儿</button>' +
            '<button type="button" data-music-inv-answer="rejected" data-invite-id="' + escHtml(id) + '">婉拒</button>'
          : '';
      }
    }
  }
  function postMusicHost(msg){
    try {
      var h = window.top || window.parent;
      if(h && h !== window){ h.postMessage(msg, '*'); return true; }
    } catch(e) {}
    return false;
  }

  function makeMsg(side, item, cid){
    const at = Number(item.at) || Date.now();
    const now = timeText(at);
    const article = document.createElement('article');
    article.className = 'msg ' + (side === 'me' ? 'right' : 'left') + ' enter';
    if(side === 'me') article.dataset.own = 'true';
    /* 图片 / 表情包 / 视频不写进收藏数据层（那边只认文字/字卡/语音，空条目会亮成一片空白） */
    if(item.kind === 'image' || item.kind === 'sticker' || item.kind === 'packet' || item.kind === 'video') article.dataset.yfReady = '1';
    let inner = '';
    let pendingImg = '';
    if(item.fwdCard){
      const fc = item.fwdCard || {};
      inner = '<div class="bubble fwd-card" role="note">' +
        '<span class="fwd-card-k">转发 · ' + escHtml(item.fwd || '消息') + '</span>' +
        '<b>' + escHtml(fc.title || '转发消息') + '</b>' +
        (fc.sub ? '<em>' + escHtml(fc.sub) + '</em>' : '') +
      '</div>';
    } else if(item.kind === 'image'){
      /* 地址还没取到（IndexedDB 里的 mref）时先不写 src，避免 <img src=""> 请求当前页 */
      const raw = String(item.src || '');
      const pic = /^mref:/.test(raw) ? mediaSrcSync(raw) : raw;
      if(raw && !pic && /^mref:/.test(raw)) pendingImg = raw;
      inner = '<figure class="msg-pic' + (item.sticker ? ' sticker' : '') + (item.snow ? ' snowwork' : '') + '"><img' + (pic ? ' src="' + escHtml(pic) + '"' : '') +
        (item.lazy ? ' loading="lazy"' : '') + ' decoding="async" alt="图片"></figure>';
    } else if(item.kind === 'video'){
      /* 视频消息：封面（首帧小图）+ 播放角标 + 时长；点开走独立播放层 */
      const raw = String(item.src || item.poster || '');
      const pic = /^mref:/.test(raw) ? mediaSrcSync(raw) : raw;
      const dur = Number(item.dur) || 0;
      const durTxt = dur > 0 ? (Math.floor(dur / 60) + ':' + ('0' + Math.round(dur % 60)).slice(-2)) : '';
      inner = '<figure class="msg-video" role="button" tabindex="0" aria-label="播放视频">' +
        '<img' + (pic ? ' src="' + escHtml(pic) + '"' : '') + ' decoding="async" alt="视频封面">' +
        '<span class="msg-video-play" aria-hidden="true">▶</span>' +
        (durTxt ? '<span class="msg-video-dur">' + escHtml(durTxt) + '</span>' : '') +
      '</figure>';
    } else if(item.kind === 'sticker'){
      inner = '<div class="msg-sticker" role="img" aria-label="表情">' + escHtml(item.text) + '</div>';
    } else if(item.kind === 'emoji'){
      inner = '<div class="bubble emoji-only' + (item.big ? ' big' : '') + '">' + escHtml(item.text) + '</div>';
    } else if(item.kind === 'voice'){
      inner = voiceInner(item.dur, item.audio);
    } else if(item.kind === 'packet'){
      inner = '<button type="button" class="bubble packet-card' + (item.packet && item.packet.opened ? ' opened' : '') + '" data-packet-open="1" aria-label="打开红包">' + packetCardHtml(item.packet) + '</button>';
    } else if(item.kind === 'card'){
      const c = item.card || {};
      const note = c.note ? '<div class="card-note">' + escHtml(c.note) + '</div>' : '';
      const pic = (c.pic && /^https?:\/\//i.test(String(c.pic)))
        ? '<div class="card-pic"><img src="' + escHtml(c.pic) + '" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" onerror="this.parentNode.style.display=\'none\'"></div>' : '';
      const desc = c.desc ? '<div class="card-desc">' + escHtml(c.desc) + '</div>' : '';
      const by = c.by ? '<div class="card-by">' + escHtml(c.by) + '</div>' : '';
      const body =
        '<div class="card-top"><span class="card-label">' + escHtml(c.label || '随机字卡 · 抽取') + '</span>' +
          '<span class="card-no">' + escHtml(c.no || '') + '</span></div>' +
        pic +
        '<div class="card-quote">' + escHtml(c.quote || item.text || '').replace(/\n/g, '<br>') + '</div>' +
        desc + by + note +
        '<div class="card-foot"><span>' + escHtml(c.foot || '') + '</span>' +
          '<span class="card-seal" aria-hidden="true">' + escHtml(c.seal || '言') + '</span></div>';
      /* 浏览器分享来的网页：整张卡就是链接，点开在站内浏览器打开 */
      if(item.url && /^https?:\/\//i.test(String(item.url))){
        inner = '<a class="bubble card link" data-lcard="' + escHtml(item.url) + '" href="' + escHtml(item.url) + '" target="_blank" rel="noopener noreferrer">' + body + '</a>';
      } else {
        inner = '<div class="bubble card">' + body + '</div>';
      }
    } else if(item.kind === 'gift'){
      const gf = item.gift && typeof item.gift === 'object' ? item.gift : {};
      const gname = String(gf.name || '').trim() || String(item.text || '').replace(/^\[礼物\]\s*/, '').trim() || '一份礼物';
      const gnote = String(gf.note || gf.wish || '').trim();
      const gemoji = String(gf.emoji || '🎁').trim() || '🎁';
      const graw = typeof gf.img === 'string' && /^(?:data:image\/|mref:)/i.test(gf.img) ? gf.img : '';
      const gsync = graw.indexOf('mref:') === 0 ? mediaSrcSync(graw) : graw;
      const gimg = !!(gsync || graw.indexOf('mref:') === 0);
      const gart = gsync ? '<img src="' + escHtml(gsync) + '" alt="">'
        : (graw.indexOf('mref:') === 0 ? '<img data-gift-mref="' + escHtml(graw) + '" alt="">' : escHtml(gemoji));
      const gfen = Math.max(0, Math.round(Number(gf.fen) || 0));
      const gtag = '礼物' + (gfen > 0 ? ' · ¥' + (gfen / 100).toFixed(2) : '');
      let gattr = '';
      try { gattr = encodeURIComponent(JSON.stringify({ name: gname, emoji: gemoji, fen: gfen, cat: String(gf.cat || ''), wish: String(gf.wish || ''), note: gnote, img: (graw && (graw.indexOf('mref:') === 0 || graw.length <= 20000)) ? graw : '' })); } catch (e) {}
      inner = '<div class="bubble qk-card qk-gift" data-ygift="' + escHtml(gattr) + '" role="button" tabindex="0">' +
        '<span class="qk-ic qk-gift-art' + (gimg ? ' has-img' : '') + '" aria-hidden="true">' + gart + '</span>' +
        '<span class="qk-main"><b>' + escHtml(gname) + '</b>' + (gnote ? '<em>' + escHtml(gnote) + '</em>' : '') + '</span>' +
        '<span class="qk-tag">' + escHtml(gtag) + '</span>' +
      '</div>';
    } else if(item.kind === 'music'){
      inner = musicCardInner(item);
    } else if(item.kind === 'wenxin'){
      const wq = item.wenxin && typeof item.wenxin === 'object' ? item.wenxin : {};
      const qtext = String(wq.qtext || item.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      inner = '<div class="bubble qk-card qk-wenxin" data-wxqid="' + escHtml(String(wq.id || '')) + '" data-wxbox="chat" data-wxcid="' + escHtml(String(cid || '')) + '">' +
        '<span class="qk-top"><span class="qk-ic" aria-hidden="true">?</span><b>问心 · ' + escHtml(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
        '<span class="qk-q">' + escHtml(qtext) + '</span>' +
        (opts.length ? '<span class="qk-opts">' + opts.map(function(o, oi){ return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + escHtml(o) + '</span>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + escHtml(String(wans.text || '')) + '</span>' : '') +
      '</div>';
    } else if(item.kind === 'touch'){
      const tc = item.touch && typeof item.touch === 'object' ? item.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function(x){ return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      inner = '<div class="bubble qk-card qk-touch">' +
        '<span class="qk-top"><span class="qk-ic" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></span><b>触碰</b></span>' +
        (acts.length ? '<span class="qk-acts">' + acts.map(function(a){ return '<span>' + escHtml(a) + '</span>'; }).join('') + '</span>' : '') +
        (note ? '<span class="qk-note">「' + escHtml(note) + '」</span>' : '') +
      '</div>';
    } else {
      inner = textInner(item, cid);
    }
    /* 查岗 / 旧雪迹消息也带 fwd 当内部标记（拦未读 / 通知 / 回复匹配），不是转发来源，不显示小标 */
    const _fwdSource = !item.fwdCard && (item.fwd === '查岗' || item.fwd === '雪迹') ? '' : item.fwd;
    const fwdTag = (_fwdSource && !item.fwdCard && !/^【转发 · /.test(String(item.text || '')))
      ? '<span class="fwd-badge">转发 · ' + escHtml(_fwdSource) + '</span>' : '';
    const meta = '<div class="meta">' + fwdTag + '<span class="mtime">' + now + '</span>' +
      (side === 'me' ? '<span class="receipt">已送达</span>' : '<span class="receipt">已读</span>') + '</div>';
    article.innerHTML = (side === 'me' ? AVA_ME : AVA_TA) +
      '<div class="body">' + inner + meta + '</div>';
    hydrateQuoteImgs(article);
    const giftImgEl = article.querySelector('img[data-gift-mref]');
    if(giftImgEl && !giftImgEl.getAttribute('src')){
      const giftRef = giftImgEl.getAttribute('data-gift-mref') || '';
      const MM = mediaStore();
      if(MM && MM.getRaw && giftRef){
        const nm = MM.nameFrom ? MM.nameFrom(giftRef) : String(giftRef).replace(/^mref:/, '');
        MM.getRaw(nm).then(function(v){ if(v && giftImgEl.isConnected) giftImgEl.src = v; }, function(){});
      }
    }
    /* 普通文字里的网址：自动补链接卡（存进记录以后再进页面也照样出） */
    if(!item.kind || item.kind === 'text') decorateLink(article, item.text);
    if(item.sticker) lockStickerAR(article.querySelector('.msg-pic.sticker img'));
    if(pendingImg){
      camSrc({ src: pendingImg }).then(function(src){
        if(!src) return;
        const img = article.querySelector('.msg-pic img');
        if(img) img.src = src;
      });
    }
    if(item.kind === 'voice') fillWave(article.querySelector('.wave'));
    if(item.viaPhone){
      article.dataset.viaPhone = '1';
      addViaMark(article, side, item, cid);
    }
    if(item.fwdVia){
      article.dataset.fwdVia = item.fwdVia;
      addFwdVia(article, item.fwdVia, cid);
    }
    return article;
  }

  function makeReply(item, cid){
    if(typeof item === 'string') item = { kind: 'text', text: item };
    return makeMsg('ta', item, cid);
  }

  function makeMineImage(src, at, cid){
    return makeMsg('me', { kind: 'image', src: src, at: at }, cid);
  }

  function sysEl(text, cls){
    const el = document.createElement('div');
    el.className = 'sys-line' + (cls ? ' ' + cls : '');
    el.innerHTML = '<span>' + escHtml(text) + '</span>';
    return el;
  }

  /* 回执按「读到哪儿」算：TA 读到最新一条，就等于读完了它前面的全部消息。
     以前只翻最后一条，才会出现下面已读、上面还挂着未读的对不上。 */
  function markPending(text){
    /* dataset.viaPhone 写出来的是 data-via-phone；写成 [data-viaPhone] 匹配不上，
       会把「由 TA 发送」的代发消息也一起标成未读 / 已读 */
    const receipts = chat.querySelectorAll('.msg.right[data-own="true"]:not([data-via-phone="1"]) .receipt');
    for(let i = 0; i < receipts.length; i++){
      const r = receipts[i];
      if(r.textContent === '已送达' || r.textContent === '未读' || r.textContent === '未送达') r.textContent = text;
    }
  }
  /* 被信号挡下的自己消息：回执挂「未送达」，别再显示成「已送达 / 未读」 */
  function markLastBlockedReceipt(mid){
    let target = null;
    if(mid){
      const list = chat.querySelectorAll('article.msg[data-mid]');
      for(let i = 0; i < list.length; i++){
        if(list[i].dataset.mid === mid){ target = list[i]; break; }
      }
    }
    if(!target){
      const mine = chat.querySelectorAll('.msg.right[data-own="true"]:not([data-via-phone="1"])');
      if(mine.length) target = mine[mine.length - 1];
    }
    if(!target) return;
    const r = target.querySelector('.receipt');
    if(r && r.textContent !== '已读') r.textContent = '未送达';
  }
  /* 静默提示（已读不回）现在作为系统消息落库：TA 之后回复也不再收掉，
     刷新 / 联系人手机里都按同一份聊天记录显示 */
  function markLastRead(cid){
    if(cid && !isActiveCid(cid)) return;
    markPending('已读');
  }
  function markLastUnread(cid){
    if(cid && !isActiveCid(cid)) return;
    markPending('未读');
  }

  /* 聊天页藏在桌面后面时是 display:none，CSS 动画会被取消、回来从头开始；
     记下这一轮何时开始，重新显示时把三个点的时间轴拨回原来的相位。
     每个联系人各自记自己的 typingSince：切走再切回来继续原来的相位。 */
  function applyTypingPhase(sess){
    if(!typing.classList.contains('show')) return;
    const s = sess && sess.cid ? sess : activeSession();
    const since = Number(s && s.typingSince) || 0;
    const base = [0, .16, .32];
    const elapsed = since ? Math.max(0, (Date.now() - since) / 1000) : 0;
    const dots = typing.querySelectorAll('.bubble span');
    for(let i = 0; i < dots.length; i++){
      dots[i].style.animationDelay = (base[i] - elapsed).toFixed(3) + 's';
    }
  }
  function showTyping(sess){
    const s = sess && sess.cid ? sess : activeSession();
    if(!s.typing) s.typingSince = Date.now();
    s.typing = true;
    if(!isActiveCid(s.cid)) return;
    if(!typing.classList.contains('show')) typing.classList.add('show');
    typing.setAttribute('aria-hidden', 'false');
    applyTypingPhase(s);
    setStatus('正在输入…', true);
    if(nearBottom()) scrollBottom(true);
  }
  function hideTyping(sess){
    const s = sess && sess.cid ? sess : activeSession();
    s.typing = false;
    s.typingSince = 0;
    if(!isActiveCid(s.cid)) return;
    typing.classList.remove('show');
    typing.setAttribute('aria-hidden', 'true');
  }
  /* 切到某位联系人 / 首次渲染时，把这位联系人自己的「正在输入…」状态铺回页面 */
  function syncTypingUi(){
    const s = activeSession();
    if(s.typing){
      typing.classList.add('show');
      typing.setAttribute('aria-hidden', 'false');
      applyTypingPhase(s);
      /* 切联系人时顶栏状态要先按新联系人重画，再挂上 typing 标记；
         否则状态模块看到 st-typing 早退会留下上一位联系人的顶栏 */
      status.classList.remove('st-typing');
      if(window.YanioStatus && window.YanioStatus.render) window.YanioStatus.render();
      setStatus('正在输入…', true);
    }else{
      typing.classList.remove('show');
      typing.setAttribute('aria-hidden', 'true');
      setStatus('', false);
    }
  }
  function clearReplyStatus(sess){
    if(!sess || !sess.cid || isActiveCid(sess.cid)) setStatus('', false);
  }

  function shouldSilent(cfg, sess){
    const s = sess || activeSession();
    return !!(cfg.rn.on && s.silentRun === 0 && roll(cfg.rn.pct));
  }

  function deliverItem(item, sess){
    if(appOffChat()) return null;
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const active = isActiveCid(cid);
    let stick = false;
    let el = null;
    if(active){
      stick = nearBottom();
      el = makeReply(item, cid);
      chat.insertBefore(el, typing);
      el.__yanioItem = item;
    }
    /* 收到的每条都写进该联系人的聊天档案：当前联系人写主键，切走时写存档，
       切回来 / 刷新 / 手机端 / 桌面收藏读的是同一份 */
    const m = recordMessage('ta', item, el, null, cid);
    if(m && m.id) item.__mid = m.id;
    if(item.kind === 'text' || item.kind === 'emoji'){
      s.lastTaText = item.text;
      s.lastTaQuote = item.text;
    }
    if(active && stick) scrollBottom(true);
    if(active) return el;
    return { __virtual: true, __yanioItem: item, dataset: { mid: (m && m.id) || '', at: String((m && m.at) || item.at || Date.now()) }, isConnected: false };
  }

  /* 撤回要落库：给那条消息打 recalled 标记，刷新后仍渲染成可点开看原文的系统话。
     若撤回时那条消息挂着心率，一并记下，原文弹层里跟着那条消息显示。 */
  function markRecalled(mid, hr, cid){
    if(!mid) return;
    cid = String(cid || activeCid());
    const active = isActiveCid(cid);
    try {
      const doc = readChatDocFor(cid);
      if(doc && Array.isArray(doc.messages)){
        const m = doc.messages.find(function(x){ return x && x.id === mid; });
        if(m && !m.recalled){
          m.recalled = 1;
          if(hr) m.hr = hr;
          writeChatDocFor(cid, doc);
          dispatchChatPersisted(cid);
        }
      }
    } catch(e) {}
    if(active && Array.isArray(chatList)){
      const mm = chatList.find(function(x){ return x && x.id === mid; });
      if(mm){
        mm.recalled = 1;
        if(hr) mm.hr = hr;
      }
    }
  }

  /* 撤回前先把那条消息上的心率读出来，随后放进原文弹层 */
  function readHr(el){
    const n = el && el.querySelector('.hr');
    if(!n) return null;
    const b = n.querySelector('b');
    const bpm = Number(b && b.textContent);
    if(!bpm) return null;
    const label = n.getAttribute('aria-label') || n.title || '';
    const m = /，(.+)$/.exec(label);
    return { bpm: bpm, status: m ? m[1] : '' };
  }

  /* 撤回：TA 按设置里的概率把刚回的那条收回去，点系统话可以看原文。 */
  function dropRecall(target, item, seq, again, sess){
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const active = isActiveCid(cid);
    if(seq !== s.turnSeq) return;
    if(active && (!target || !target.isConnected)) return;
    const payload = item || (target && target.__yanioItem) || null;
    const mid = (target && target.dataset && target.dataset.mid) || (item && (item.__mid || item.id)) || '';
    if(!mid) return;
    const at = (target && target.dataset && target.dataset.at) || String(msgAt(item) || Date.now());
    const hr = active ? readHr(target) : null;
    markRecalled(mid, hr, cid);
    if(active && target && target.isConnected && target.parentNode){
      const sys = sysEl('对方撤回了一条消息', 'recall');
      if(mid) sys.dataset.mid = mid;
      sys.dataset.at = at;
      sys.__yanioItem = hr ? Object.assign({}, payload || {}, { hr: hr }) : payload;
      sys.classList.add('can-open');
      sys.setAttribute('role', 'button');
      sys.setAttribute('tabindex', '0');
      sys.setAttribute('title', '点击查看撤回的消息');
      sys.setAttribute('aria-label', '对方撤回了一条消息，点击查看');
      target.parentNode.replaceChild(sys, target);
    }
    if(!again) return;
    const epoch = s.epoch;
    setTimeout(function(){
      if(appOffChat() || seq !== s.turnSeq || epoch !== s.epoch) return;
      const now = replyCfg(cid);
      const one = composeOne(now, bankFor(s.lastMineText), null, cid);
      if(!one) return;
      deliverItem(one, s);
    }, 600 + Math.random() * 1200);
  }

  function maybeRecall(cfg, batch, seq, sess){
    if(!cfg.recall.on || !roll(cfg.recall.pct)) return;
    const again = roll(cfg.recall.refixPct);
    if(!batch.length) return;
    const s = sess && sess.cid ? sess : activeSession();
    const target = batch[batch.length - 1];
    const item = (target && target.__yanioItem) || null;
    setTimeout(function(){
      dropRecall(target, item, seq, again, s);
    }, 1500 + Math.random() * 2000);
  }

  /* 你回复之后，TA 再按概率把之前那条撤回：
     目标是「你正在回的那条」——你这句之前 TA 最近发的一条（已撤回 / 被挡 / 无原文时跳过）。
     撤回后不额外补发（TA 本来就要回你这句）；点系统话仍可查看原文。 */
  function msgElByMid(mid){
    if(!mid) return null;
    const list = chat.querySelectorAll('article.msg[data-mid]');
    for(let i = 0; i < list.length; i++){
      if(list[i].dataset.mid === mid) return list[i];
    }
    return null;
  }
  function replyRecallTarget(userMid, cid){
    const doc = cid ? readChatDocFor(cid) : readChatDoc();
    if(!doc || !Array.isArray(doc.messages)) return null;
    const list = doc.messages.filter(function(m){ return m && m.id; }).sort(byAt);
    let idx = -1;
    for(let i = 0; i < list.length; i++){
      if(list[i].id === userMid){ idx = i; break; }
    }
    if(idx < 0) return null;
    for(let i = idx - 1; i >= 0; i--){
      const m = list[i];
      if(!m || m.from !== 'ta') continue;
      if(m.kind === 'poke' || m.kind === 'quiet' || m.kind === 'call' || m.sys) continue;
      if(m.recalled || m.blocked) return null;
      if(!recallHasBody(m)) return null;
      return m;
    }
    return null;
  }
  function maybeRecallAfterReply(cfg, userMid, sess){
    if(POV || PREVIEW) return;
    if(!cfg || !cfg.recall || !cfg.recall.on) return;
    if(!userMid) return;
    if(!roll(cfg.recall.afterPct == null ? 8 : cfg.recall.afterPct)) return;
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const target = replyRecallTarget(userMid, cid);
    if(!target) return;
    const mid = target.id;
    const epoch = s.epoch;
    setTimeout(function(){
      if(epoch !== s.epoch) return;
      const doc = readChatDocFor(cid);
      if(!doc || String((doc.profile && doc.profile.id) || '') !== cid) return;
      const cur = Array.isArray(doc.messages)
        ? doc.messages.find(function(x){ return x && x.id === mid; }) : null;
      if(!cur || cur.recalled) return;
      const active = isActiveCid(cid);
      const node = active ? msgElByMid(mid) : null;
      if(!node){
        /* 已经翻到未加载的旧页里：只落库，翻上去时按撤回渲染 */
        markRecalled(mid, null, cid);
        return;
      }
      dropRecall(node, Object.assign({}, cur), s.turnSeq, false, s);
    }, 900 + Math.random() * 1800);
  }

  /* ============================================================
     联系人偷偷拿我的手机发消息
     · 落在右边（我的气泡），但标「由 联系人昵称 发送」
     · 内容来自字卡库 / 我以前发过的文字 / 转发现成消息
     ============================================================ */
  function dndOn(){
    try {
      const w = (window.parent && window.parent !== window) ? window.parent : window;
      return !!(w.Y && w.Y.system && w.Y.system.isDnd && w.Y.system.isDnd());
    } catch(e) { return false; }
  }
  function stealCfg(cfg){ return (cfg && cfg.steal) || FALLBACK.steal; }
  function stealCool(s){
    try { if(window.Y && window.Y.util && window.Y.util.timeMs) return window.Y.util.timeMs(s && s.cool, s && s.coolUnit, 20, 'min'); } catch(e){}
    return Math.max(1, Number(s && s.cool) || 20) * 60e3;
  }

  function deliverSteal(item, sess, cidOverride){
    const s = sess && sess.cid ? sess : activeSession();
    const cid = String(cidOverride || s.cid || activeCid());
    const doc = readChatDocFor(cid);
    if(!doc) return;
    const cfg = stealCfg(replyCfg(cid));
    if(!cfg.on || dndOn()) return;
    const last = Number(doc.meta && doc.meta.lastStealAt) || 0;
    if(last && Date.now() - last < stealCool(cfg)) return;
    const at = Date.now();
    let cname = String((doc.profile && doc.profile.name) || '联系人');
    try {
      if(window.Y && Y.contacts && cid){ var cn = Y.contacts.contactName(cid); if(cn) cname = cn; }
    } catch(e) {}
    const payload = Object.assign({}, item, {
      at: at, viaPhone: 1, viaSender: 'contact', viaSenderId: cid, viaSenderName: cname
    });
    const active = isActiveCid(cid);
    const stick = active && nearBottom();
    let el = null;
    if(active){
      el = makeMsg('me', payload, cid);
      el.__yanioItem = payload;
      chat.insertBefore(el, typing);
    }
    recordMessage('me', payload, el, at, cid);
    const d2 = readChatDocFor(cid);
    if(d2){
      if(!d2.meta) d2.meta = {};
      d2.meta.lastStealAt = at;
      writeChatDocFor(cid, d2);
    }
    if(active && stick) scrollBottom(true);
  }

  function maybeSteal(cfg, sess){
    if(POV) return;
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const epoch = s.epoch;
    const st = stealCfg(cfg);
    if(!st.on || dndOn()) return;
    const doc = readChatDocFor(cid) || readChatDoc();
    if(!doc) return;
    const last = Number(doc.meta && doc.meta.lastStealAt) || 0;
    if(last && Date.now() - last < stealCool(st)) return;
    if(!roll(st.pct)) return;
    let parentHome = null;
    try {
      parentHome = (window.parent && window.parent !== window) ? window.parent.Home : null;
    } catch(e) { parentHome = null; }
    const canMoment = !!(parentHome && (
      (typeof parentHome.stealMomentReady === 'function' && parentHome.stealMomentReady(cid)) ||
      (st.like !== false && typeof parentHome.stealLikeReady === 'function' && parentHome.stealLikeReady(cid))
    ));
    let picked = null;
    try {
      picked = window.Y && window.Y.reply && window.Y.reply.pickSteal
        ? window.Y.reply.pickSteal(doc, cfg) : null;
    } catch(e) { picked = null; }
    const canMsg = !!(picked && picked.item);
    const momentPct = isFinite(Number(st.momentPct)) ? Number(st.momentPct) : 50;
    if(canMoment && (!canMsg || Math.random() * 100 < momentPct)){
      setTimeout(function(){
        if(epoch !== s.epoch) return;
        try {
          const ph = (window.parent && window.parent !== window) ? window.parent.Home : null;
          if(ph && typeof ph.stealMomentFromPhone === 'function') ph.stealMomentFromPhone({ contactId: cid });
          else if(ph && typeof ph.stealLikeFromPhone === 'function') ph.stealLikeFromPhone({ contactId: cid });
        } catch(e) {}
      }, 1200 + Math.random() * 2400);
      return;
    }
    if(!canMsg) return;
    setTimeout(function(){ if(epoch !== s.epoch) return; deliverSteal(picked.item, s, cid); }, 1200 + Math.random() * 2400);
  }

  /* ---------- 撤回的消息：点系统话看原文 ---------- */
  function recallBody(item){
    if(!item) return '<p class="rc-empty">这条内容已经取不回来了。</p>';
    /* 图片 / 表情包：字卡库的图存 IndexedDB（mref），这里不能把引用直接塞给 img。
       能同步取就取；取不到留给 openRecall 异步补，并标出是否表情包（小图样式）。 */
    if(item.kind === 'pic' || item.kind === 'image'){
      const raw = String(item.src || item.img || '');
      let src = raw;
      let mref = '';
      if(/^mref:/.test(raw)){
        src = mediaSrcSync(raw);
        if(!src) mref = raw;
      }
      const sticker = !!(item.sticker || (raw && isStickerImage({ kind: 'image', img: raw })));
      if(!raw && item.art){
        return '<figure class="rc-pic' + (sticker ? ' sticker' : '') + '">' + artPhoto(item.art) + '</figure>';
      }
      if(!src && !mref) return '<p class="rc-empty">这条图片已经取不回来了。</p>';
      return '<figure class="rc-pic' + (sticker ? ' sticker' : '') + '"><img' +
        (src ? ' src="' + escHtml(src) + '"' : '') +
        (mref ? ' data-mref="' + escHtml(mref) + '"' : '') +
        ' decoding="async" alt="撤回的图片"></figure>';
    }
    if(item.kind === 'sticker'){
      return '<div class="rc-sticker" role="img" aria-label="撤回的表情">' + escHtml(item.text) + '</div>';
    }
    if(item.kind === 'emoji'){
      return '<div class="rc-emoji' + (item.big ? ' big' : '') + '">' + escHtml(item.text) + '</div>';
    }
    if(item.kind === 'voice'){
      return '<div class="rc-voice"><span class="rc-voice-ic">▶</span><b>语音</b><em>0:' +
        String(item.dur || 4).padStart(2, '0') + '</em></div>';
    }
    if(item.kind === 'packet'){
      var rpk = item.packet || {};
      return '<div class="rc-bubble"><span class="rc-text">[红包] ' + escHtml(rpk.bless || '恭喜发财，大吉大利') +
        (Number(rpk.amount) ? ' · ¥' + fmtPacketAmount(rpk.amount) : '') + '</span></div>';
    }
    var quote = '';
    if(item.quote){
      quote = '<div class="rc-quote">' + quoteHead(item.quote, renderedCid) + quotePicHtml(item.quote) +
        (item.quote.text ? '<span class="mq-text">' + escHtml(item.quote.text) + '</span>' : '') +
        '</div>';
    }
    return '<div class="rc-bubble">' + quote +
      '<span class="rc-text">' + escHtml(item.text) + '</span>' +
      (item.kao ? '<span class="kao">' + escHtml(item.kao) + '</span>' : '') +
    '</div>';
  }

  /* 撤回的消息：贴着那行系统话上方弹出小气泡，不再铺一整页 */
  function openRecall(item, anchor){
    openPeek(item, anchor, {
      title: '撤回的消息',
      note: '对方撤回了一条消息，你还是看到了。'
    });
  }
  /* 被信号挡下的消息：联系人视角里点占位气泡查看原文（不恢复信号、不算送达） */
  function openBlocked(item, anchor){
    openPeek(item, anchor, {
      title: '被挡下的消息',
      note: '信号恢复后，这条消息才会送达到这里。'
    });
  }
  function openPeek(item, anchor, opts){
    if(!item || document.querySelector('.rc-pop')) return;
    opts = opts || {};
    const title = opts.title || '撤回的消息';
    const note = opts.note || '对方撤回了一条消息，你还是看到了。';
    const host = document.createElement('div');
    host.className = 'rc-pop';
    host.innerHTML =
      '<div class="rc-card" role="dialog" aria-label="' + escHtml(title) + '">' +
        '<div class="rc-head"><b>' + escHtml(title) + '</b>' +
          '<span class="rc-tools">' +
            '<button type="button" class="rc-x" data-rc-close aria-label="关闭">×</button>' +
          '</span></div>' +
        '<div class="rc-body">' + recallBody(item) + '</div>' +
        '<p class="rc-note">' + escHtml(note) + '</p>' +
        '<i class="rc-arrow" aria-hidden="true"></i>' +
      '</div>';
    document.body.appendChild(host);
    const rcBody = host.querySelector('.rc-body');
    if(rcBody){
      rcBody.querySelectorAll('img[data-mref]').forEach(function(img){
        const ref = img.getAttribute('data-mref');
        if(!ref) return;
        img.addEventListener('load', function(){
          if(host.isConnected) placeRecall(host, anchor || chat);
        }, { once: true });
        camSrc({ img: ref }).then(function(src){
          if(!src || !img.isConnected) return;
          img.src = src;
          img.removeAttribute('data-mref');
          if(host.isConnected) placeRecall(host, anchor || chat);
        });
      });
    }
    if(rcBody && item.hr && item.hr.bpm){
      const hrMeta = document.createElement('div');
      hrMeta.className = 'rc-hr';
      hrMeta.appendChild(hrNode({ bpm: item.hr.bpm, status: item.hr.status || '' }));
      rcBody.appendChild(hrMeta);
    }
    const card = host.querySelector('.rc-card');
    card.style.maxHeight = Math.min(window.innerHeight - 24, 380) + 'px';
    placeRecall(host, anchor || chat);
    requestAnimationFrame(function(){ host.classList.add('show'); });
    const x = host.querySelector('.rc-x');
    if(x) x.focus();

    function onKey(e){
      if(e.key === 'Escape') close();
    }
    function outside(e){
      if(!e.target.closest('.rc-pop')) close();
    }
    function close(){
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', outside, true);
      chat.removeEventListener('scroll', close);
      if(host.parentNode) host.parentNode.removeChild(host);
    }
    host.addEventListener('click', function(e){
      if(e.target.closest('[data-rc-close]')){ close(); return; }
    });
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', outside, true);
    chat.addEventListener('scroll', close, { passive: true });
  }
  function placeRecall(host, anchor){
    const card = host.querySelector('.rc-card');
    const arrow = host.querySelector('.rc-arrow');
    const r = anchor.getBoundingClientRect();
    const w = card.offsetWidth, h = card.offsetHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    let top = r.top - h - 12;
    let below = false;
    if(top < 8){
      top = Math.max(8, Math.min(r.bottom + 12, window.innerHeight - h - 8));
      below = true;
    }
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    if(arrow){
      const ax = Math.max(14, Math.min(r.left + r.width / 2 - left, w - 14));
      arrow.style.left = ax + 'px';
    }
    host.classList.toggle('below', below);
  }

  function chatCidForPerm(){
    try {
      const d = readChatDoc();
      if(d && d.profile && d.profile.id) return String(d.profile.id);
    } catch(e) {}
    try {
      const w = (window.parent && window.parent !== window) ? window.parent : window;
      if(w.Y && w.Y.contacts && w.Y.contacts.activeId) return String(w.Y.contacts.activeId() || 'ta');
    } catch(e) {}
    return '';
  }
  function chatReplyAllowed(cid){
    try {
      const P = (window.YanioChatPerm) || (window.Y && window.Y.chatPerm) || (window.parent && window.parent.YanioChatPerm);
      if(!P || typeof P.can !== 'function') return true;
      return P.can('reply', 'chat', cid || chatCidForPerm() || undefined);
    } catch(e) { return true; }
  }

  async function respond(sess, job){
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const epoch = s.epoch;
    if(appOffChat()){ hideTyping(s); clearReplyStatus(s); return; }
    const cfg = replyCfg(cid);
    /* 桌面设置 → 聊天框：关闭「聊天」自动回复后，TA 不再接话 */
    if(!POV && !PREVIEW && !chatReplyAllowed(cid)){ hideTyping(s); clearReplyStatus(s); return; }
    const isName = job.type === 'name';
    if(isName && !cfg.name.on){ hideTyping(s); clearReplyStatus(s); return; }
    /* 信号被阻挡期间：这条消息也被挡下，不回复；消息会暂存在门外，恢复后统一补送达 */
    if(barrierActive(cid)){
      s.barrierHeld = true;
      const done = markLastMineBlocked(job.mid, cid);
      if(isActiveCid(cid)) markLastBlockedReceipt(job.mid);
      clearReplyStatus(s);
      if(done) releaseBarrier(cid);
      return;
    }
    /* 阻挡已经到期但定时器还没跑到：先清掉过期状态（回执与联系人手机一起恢复），
       这一轮正常回复会覆盖被挡下的消息，不再重复触发补回话 */
    s.barrierHeld = false;
    {
      const oldDoc = readChatDocFor(cid);
      if(oldDoc && oldDoc.meta && oldDoc.meta.block) releaseBarrier(cid);
    }
    const fast = isName && cfg.name.mode === 'fast';

    const pace = paceOf(cfg);
    let waitMs = fast ? 260 + Math.random() * 520 : span(pace.min, pace.max) * 1000;
    const silent = !isName && !fast && shouldSilent(cfg, s);
    const poke = !isName && !fast && !silent && cfg.poke.on && roll(cfg.poke.pct);
    if(silent || poke) waitMs = Math.min(waitMs, 4200);
    /* 先去「正在输入…」，第一条也带输入动画（已读不回不显示输入） */
    if(!silent) showTyping(s);
    await wait(Math.max(220, waitMs));
    if(epoch !== s.epoch){ hideTyping(s); clearReplyStatus(s); return; }
    /* 昵称回复在等待中被关掉：收掉气泡，同时把顶栏的 typing 态一起撤销，
       否则 .typing 会一直挂在 #status 上，状态模块的 render() 永远早退 */
    if(isName && !replyCfg(cid).name.on){ hideTyping(s); clearReplyStatus(s); return; }

    if(silent){
      /* 已读不回：不出现「正在输入…」，回执转未读后直接落一行静默提示 */
      markLastUnread(cid);
      await wait(760 + Math.random() * 620);
      if(epoch !== s.epoch) return;
      const pool = quietPool(cid);
      let ev = null;
      if(pool.length){
        if(cfg.rn.tipOn && roll(cfg.rn.tipPct)){
          ev = pool[Math.floor(Math.random() * pool.length)];
        }else{
          for(let i = 0; i < pool.length; i++){
            if(!pool[i].block){ ev = pool[i]; break; }
          }
          if(!ev) ev = pool[0];
        }
      }
      /* 字卡库里「已读不回原因」整组被关掉时不显示提示，仍按已读不回处理 */
      if(!ev){
        s.silentRun = 1;
        s.silentCount++;
        clearReplyStatus(s);
        return;
      }
      const line = ev.me;
      const active = isActiveCid(cid);
      const stick = active && nearBottom();
      const at = Date.now();
      let el = null;
      if(active){
        el = sysEl(line, 'quiet');
        chat.insertBefore(el, typing);
      }
      /* 落库（from:'sys'）：两边视角各存一份文案；挡消息的事件同时落信号阻挡状态 */
      recordQuietEvent(ev, el, at, job.mid, cid);
      if(ev.block){
        s.barrierHeld = true;
        if(active) markLastBlockedReceipt(job.mid);
        scheduleBarrier(cid);
      }
      if(active && stick) scrollBottom(true);
      s.silentRun = 1;
      s.silentCount++;
      clearReplyStatus(s);
      return;
    }

    if(poke){
      markLastRead(cid);
      await typingFor(420, 420, s);
      if(epoch !== s.epoch) return;
      const pk = pickPokeCard(cid);
      const pcfg = pk.cfg || pokeFmtOf(cfg);
      pushPokeMessage('ta', pk.action, pcfg.fmt, pcfg.tpl, false, s);
      s.silentRun = 0;
      clearReplyStatus(s);
      return;
    }

    s.silentRun = 0;
    markLastRead(cid);

    /* 我这边提到「红包」：TA 也会回一个红包卡片（不触发自动领取，等我手动拆） */
    if(!POV && !fast && job.type === 'text' && /红包/.test(String(job.text || '')) && Math.random() < 0.85){
      await wait(420 + Math.random() * 560);
      if(epoch !== s.epoch){ hideTyping(s); clearReplyStatus(s); return; }
      hideTyping(s);
      const amtPool = [5.20, 6.66, 8.88, 13.14, 20.00, 52.00];
      const blessPool = ['恭喜发财，大吉大利', '给你发个小红包', '买点好吃的', '拿去喝奶茶', '点开看看'];
      deliverItem({
        kind: 'packet',
        text: '红包',
        packet: {
          amount: amtPool[Math.floor(Math.random() * amtPool.length)],
          bless: blessPool[Math.floor(Math.random() * blessPool.length)],
          opened: false, openedAt: 0, openedBy: ''
        }
      }, s);
      clearReplyStatus(s);
      return;
    }

    let items, doneBefore = 0;
    if(Array.isArray(job.items) && job.items.length){
      items = job.items;
      doneBefore = Math.max(0, Math.min(items.length, Math.floor(Number(job.done) || 0)));
    }else{
      items = composeBatch(cfg, { text: job.text || s.lastMineText, cap: fast ? 1 : 0 }, s);
      if(items.length){
        try { job.items = JSON.parse(JSON.stringify(items)).slice(0, 12); job.done = 0; persistReplyJob(cid, job); } catch(e) {}
      }
    }
    if(!items.length){
      hideTyping(s);
      clearReplyStatus(s);
      return;
    }
    const batch = [];
    for(let i = doneBefore; i < items.length; i++){
      if(i > doneBefore) showTyping(s);
      await wait(i === doneBefore ? 480 + Math.random() * 620 : 420 + Math.random() * 620);
      if(epoch !== s.epoch){ hideTyping(s); return; }
      hideTyping(s);
      batch.push(deliverItem(items[i], s));
      job.done = i + 1;
      persistReplyJob(cid, job);
    }
    clearReplyStatus(s);
    if(epoch !== s.epoch) return;
    if(!fast) maybeRecall(cfg, batch, job.seq, s);
    if(!fast) maybeSteal(cfg, s);
  }

  async function typingFor(base, extra, sess){
    const s = sess && sess.cid ? sess : activeSession();
    showTyping(s);
    await wait(base + Math.random() * extra);
    hideTyping(s);
  }

  /* 问心题卡：到约定的回答时间由 TA 选答案写回题卡（不阻塞其他消息的回复队列） */
  const wenxinTimers = Object.create(null);
  const wenxinTimerMeta = Object.create(null);
  function rootWenxinApi(){
    try {
      if(window.YanioWenxinAnswer) return window.YanioWenxinAnswer;
      if(window.parent && window.parent !== window && window.parent.YanioWenxinAnswer) return window.parent.YanioWenxinAnswer;
    } catch(e) {}
    return null;
  }
  function answerWenxinCard(cid, mid, wq, ans) {
    let updated = false;
    try {
      const doc = readChatDocFor(cid);
      if(doc && Array.isArray(doc.messages)){
        const m = doc.messages.filter(function(x){ return x && x.id === mid; })[0];
        if(m && m.wenxin && typeof m.wenxin === 'object'){
          m.wenxin.answer = {
            text: String(ans && ans.text || ''), picks: (ans && ans.picks) || [],
            pairs: (ans && ans.pairs) || [], order: (ans && ans.order) || [],
            cards: (ans && ans.cards) || [], blanks: (ans && ans.blanks) || [], at: Date.now()
          };
          m.wenxin.answeredAt = Date.now();
          writeChatDocFor(cid, doc);
          dispatchChatPersisted(cid);
          updated = true;
          if(isActiveCid(cid)){
            const oldEl = msgElByMid(mid);
            if(oldEl && oldEl.parentNode){
              try {
                const fresh = makeMsg('me', m, cid);
                oldEl.parentNode.replaceChild(fresh, oldEl);
              } catch(e) {}
            }
          }
        }
      }
    } catch(e) {}
    return updated;
  }
  function armWenxinAnswer(job, sess){
    if(!job || !job.id || !job.wenxin) return;
    if(wenxinTimers[job.id]) return;
    const s = sess && sess.cid ? sess : activeSession();
    const cid = String(s.cid || activeCid());
    const W = rootWenxinApi();
    const wq = job.wenxin;
    const due = W && W.dueOf ? W.dueOf(wq) : (Number(wq.dueAt) || (Date.now() + Math.max(0, Number(wq.delayMs) || 1200)));
    const waitMs = Math.max(0, due - Date.now());
    wenxinTimerMeta[job.id] = { cid: cid, qid: String(wq.id || '') };
    const fire = function(){
      delete wenxinTimers[job.id];
      delete wenxinTimerMeta[job.id];
      if(appOffChat() || POV || PREVIEW){ removeReplyJob(cid, job.id); return; }
      if(!chatReplyAllowed(cid)){ removeReplyJob(cid, job.id); return; }
      const ss = sessionFor(cid);
      const epoch = ss.epoch;
      const ans = W && W.pick ? W.pick(wq, cid, 'chat') : { text: (Array.isArray(wq.options) && wq.options[0]) || '嗯，我想想。', picks: [] };
      hideTyping(ss);
      if(epoch !== ss.epoch){ removeReplyJob(cid, job.id); return; }
      markLastRead(cid);
      ss.silentRun = 0;
      const updated = answerWenxinCard(cid, job.mid, wq, ans);
      if(!updated) deliverItem({ kind: 'text', text: String(ans.text || '嗯，我想想。'), wenxinAnsFor: job.mid || job.id }, ss);
      if(W && typeof W.record === 'function'){ try { W.record(cid, wq, ans); } catch(e) {} }
      clearReplyStatus(ss);
      removeReplyJob(cid, job.id);
    };
    if(waitMs <= 1500){
      if(isActiveCid(cid)) showTyping(sessionFor(cid));
      wenxinTimers[job.id] = setTimeout(fire, Math.max(60, waitMs));
    } else {
      wenxinTimers[job.id] = setTimeout(function(){
        if(wenxinTimers[job.id] === undefined) return;
        if(isActiveCid(cid)) showTyping(sessionFor(cid));
        wenxinTimers[job.id] = setTimeout(fire, 900);
      }, waitMs - 900);
    }
  }
  function rescheduleWenxinAnswer(cid, qid, dueAt) {
    let found = false;
    updateReplyJobsMeta(cid, function(arr){
      return arr.map(function(x){
        if(x && x.type === 'wenxin' && x.wenxin && String(x.wenxin.id || '') === String(qid)){
          x.wenxin = Object.assign({}, x.wenxin, { dueAt: dueAt, delayMs: Math.max(0, dueAt - Date.now()) });
          found = true;
        }
        return x;
      });
    });
    Object.keys(wenxinTimerMeta).forEach(function(jid){
      const meta = wenxinTimerMeta[jid];
      if(!meta || meta.cid !== cid || meta.qid !== String(qid)) return;
      if(wenxinTimers[jid]) clearTimeout(wenxinTimers[jid]);
      delete wenxinTimers[jid];
      delete wenxinTimerMeta[jid];
      const doc = readChatDocFor(cid);
      const jobs = doc && doc.meta && Array.isArray(doc.meta.replyJobs) ? doc.meta.replyJobs : [];
      const job = jobs.filter(function(x){ return x && x.id === jid; })[0];
      if(job){ armWenxinAnswer(Object.assign({}, job), sessionFor(cid)); found = true; }
    });
    return found;
  }
  window.__yanioWenxinHasPending = function(cid, qid){
    try {
      const doc = readChatDocFor(String(cid || '') || activeCid());
      const jobs = doc && doc.meta && Array.isArray(doc.meta.replyJobs) ? doc.meta.replyJobs : [];
      return jobs.some(function(j){ return j && j.type === 'wenxin' && j.wenxin && String(j.wenxin.id || '') === String(qid || ''); });
    } catch(e) { return false; }
  };
  window.__yanioWenxinSetDue = function(cid, qid, due){
    return rescheduleWenxinAnswer(String(cid || ''), String(qid || ''), Number(due) || Date.now());
  };
  window.addEventListener('message', function(e){
    const d = e && e.data;
    if(!d || typeof d !== 'object') return;
    if(d.type === 'yanio:wx-reschedule-apply'){
      const ok = rescheduleWenxinAnswer(String(d.cid || ''), String(d.qid || ''), Number(d.dueAt) || Date.now());
      try { if(e.source) e.source.postMessage({ type: 'yanio:wx-reschedule-ack', req: d.req, ok: ok }, '*'); } catch(err) {}
    }
  });
  document.addEventListener('click', function(e){
    const card = e.target && e.target.closest ? e.target.closest('[data-wxqid]') : null;
    if(!card) return;
    const qid = card.getAttribute('data-wxqid');
    if(!qid) return;
    const cid = card.getAttribute('data-wxcid') || activeCid();
    try { if(window.parent && window.parent !== window) window.parent.postMessage({ type: 'yanio:wx-reschedule', cid: cid, qid: qid }, '*'); } catch(err) {}
  }, true);

  function enqueue(job, sess){
    const s = sess && sess.cid ? sess : activeSession();
    if(job && !job.id) job.id = 'rj' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if(job && !job.enqueuedAt) job.enqueuedAt = Date.now();
    if(job){
      if(!s.seenJobs) s.seenJobs = {};
      s.seenJobs[job.id] = 1;
      persistReplyJob(s.cid, job);
    }
    s.queue.push(job);
    if(!s.draining) drainQueue(s);
  }
  async function drainQueue(sess){
    const s = sess && sess.cid ? sess : activeSession();
    const token = ++s.drainToken;
    s.draining = true;
    while(s.queue.length && token === s.drainToken){
      const job = s.queue.shift();
      if(job && job.type === 'wenxin' && job.wenxin){ armWenxinAnswer(job, s); continue; }
      try { await respond(s, job); }
      catch(e){
        console.warn('[yanio] reply error', e);
        hideTyping(s);
        clearReplyStatus(s);
      }
      if(job && job.id) removeReplyJob(s.cid, job.id);
    }
    if(token === s.drainToken) s.draining = false;
  }

  form.addEventListener('submit', function(e){
    e.preventDefault();
    if(PREVIEW) return;
    const text = input.value.trim();
    if(!text) return;
    dropEmpty();

    const at = Date.now();
    const sess = activeSession();
    const cid = sess.cid;
    /* 长按消息点「引用」后，下一条发出去的会带上引用块 */
    const pendingQuote = (window.YanioMsgActions && window.YanioMsgActions.takeQuote)
      ? window.YanioMsgActions.takeQuote() : null;
    const mine = POV ? makePovText(text, at, pendingQuote) : makeMine(text, at, pendingQuote, cid);
    chat.insertBefore(mine, typing);
    const payload = { kind: 'text', text: text };
    if(pendingQuote) payload.quote = pendingQuote;
    if(POV) payload.viaPhone = 1;
    const rec = recordMessage(POV ? 'ta' : 'me', payload, mine, at, cid);
    input.value = '';
    saveDraftNow();
    scrollBottom(true);

    if(POV){
      if(barrierActive(cid)) releaseBarrier(cid);
      setTimeout(povCaught, 1200);
      return;
    }
    markChatActive();
    sess.lastMineText = text;
    sess.lastMineQuote = text;
    sess.turnSeq++;
    enqueue({ type: 'text', text: text, seq: sess.turnSeq, mid: rec && rec.id }, sess);
    maybeRecallAfterReply(replyCfg(cid), rec && rec.id, sess);
  });

  input.addEventListener('keydown', function(e){
    if(PREVIEW) return;
    /* 旧 Safari（iOS < 16）/ 旧 WebView 没有 requestSubmit，也不能只靠表单隐式提交：
       键盘上的「发送 / 前往」实际只派发 Enter 键，拦截后必须自己走兼容提交。 */
    const enter = e.key === 'Enter' || e.keyCode === 13;
    if(enter && !e.isComposing){
      e.preventDefault();
      if(window.Y && window.Y.util && typeof window.Y.util.submitForm === 'function'){
        window.Y.util.submitForm(form);
      }else if(typeof form.requestSubmit === 'function'){
        try { form.requestSubmit(); } catch(err) {}
      }else{
        var ev;
        try { ev = new Event('submit', { bubbles: true, cancelable: true }); }
        catch(err) { ev = document.createEvent('Event'); ev.initEvent('submit', true, true); }
        form.dispatchEvent(ev);
      }
    }
  });
  input.addEventListener('input', function(){
    scheduleDraftSave();
  });
  input.addEventListener('blur', function(){
    if(!POV && !PREVIEW) saveDraftNow();
  });
  window.addEventListener('pagehide', function(){
    if(!POV && !PREVIEW) saveDraftNow();
  });

  /* ============================================================
     发一条非输入框消息：表情包 / emoji / 颜文字 / 语音共用一条链路
     （落库、回执、进入 TA 回复队列，和手动打字完全一样）
     ============================================================ */
  /* 用梦角的手机发消息：偶尔被梦角抓包，随机互动 */
  function povCaught(){
    if(!POV) return;
    if(Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    const text = lines[Math.floor(Math.random() * lines.length)];
    try { if(window.Y && window.Y.util) window.Y.util.toast(text); } catch(e) {}
    try {
      const line = sysEl('梦角好像发现了你在用他的手机', 'pov-caught');
      if(line) chat.insertBefore(line, typing);
    } catch(e) {}
    try {
      var pv = null;
      try { pv = (window.Y && Y.chat && Y.chat.profile) ? Y.chat.profile() : (readChatDoc() && readChatDoc().profile); } catch (e0) {}
      window.parent.postMessage({ type: 'yanio:phone-caught', text: '有人用你的手机发了消息', contactId: String((pv && pv.id) || '') }, '*');
    } catch(e) {}
    scrollBottom(false);
  }

  function makePovSent(item, cid){
    return makeMsg('ta', Object.assign({}, item, { viaPhone: 1 }), cid);
  }

  /* 我在聊天里发出的图片自动收进桌面相册：优先走父页 Home.msgActions，保证写的是同一份 H.S */
  function autoAlbumAdd(ref, caption){
    ref = String(ref || '').trim();
    if(!ref) return;
    try {
      var w = window;
      for(var i = 0; i < 5 && w.parent && w.parent !== w; i++){
        w = w.parent;
        try {
          var PH = w.Home;
          if(PH && PH.msgActions && typeof PH.msgActions.autoSaveToAlbum === 'function'){
            PH.msgActions.autoSaveToAlbum(ref, caption || '聊天图片');
            return;
          }
        } catch(err){}
      }
    } catch(e) {}
    try {
      var doc = JSON.parse(localStorage.getItem('yanio.glass.home.v1') || 'null');
      if(!doc || typeof doc !== 'object') return;
      if(!Array.isArray(doc.photos)) doc.photos = [];
      if(doc.photos.some(function(p){ return p && p.src === ref; })) return;
      doc.photos.unshift({
        id: 'from-chat-sent-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        src: ref, cap: caption || '聊天图片', cat: '', at: Date.now()
      });
      localStorage.setItem('yanio.glass.home.v1', JSON.stringify(doc));
    } catch(e) {}
  }

  function sendCustom(payload, sessArg){
    if(!payload || !payload.kind) return;
    const sess = sessArg && sessArg.cid ? sessArg : activeSession();
    const cid = sess.cid;
    const active = isActiveCid(cid);
    if(active) dropEmpty();
    const at = Date.now();
    const item = Object.assign({ at: at }, payload);
    if(!POV && !PREVIEW && item.kind === 'image'){
      const albumRef = String(item.src || item.img || '');
      if(albumRef) autoAlbumAdd(albumRef, item.text || '聊天图片');
    }
    if(POV) item.viaPhone = 1;
    let el = null;
    if(active){
      el = POV ? makePovSent(item, cid) : makeMsg('me', item, cid);
      chat.insertBefore(el, typing);
    }
    const rec = recordMessage(POV ? 'ta' : 'me', item, el, at, cid);
    if(active) scrollBottom(true);
    if(POV){
      if(barrierActive(cid)) releaseBarrier(cid);
      if(active) setTimeout(povCaught, 1200);
      return rec;
    }
    if(active) markChatActive();
    sess.turnSeq++;
    const label = payload.kind === 'text' ? String(payload.text || '')
      : payload.kind === 'emoji' ? '表情'
      : payload.kind === 'sticker' ? '表情包'
      : payload.kind === 'voice' ? '语音'
      : payload.kind === 'packet' ? '红包'
      : payload.kind === 'gift' ? '礼物'
      : payload.kind === 'music' ? '音乐'
      : payload.kind === 'wenxin' ? '问心'
      : payload.kind === 'touch' ? '触碰'
      : payload.kind === 'card' ? '字卡' : '图片';
    sess.lastMineText = label;
    sess.lastMineQuote = payload.kind === 'text' ? label : '';
    const qjob = { type: payload.kind, text: label, seq: sess.turnSeq, mid: rec && rec.id };
    if(payload.kind === 'wenxin' && payload.wenxin && typeof payload.wenxin === 'object') qjob.wenxin = payload.wenxin;
    /* 触碰的同意 / 婉拒 / 反撩由触碰模块按概率判定后投递；一起听邀请由音乐模块判定，都不重复走普通回复 */
    const musicInvite = payload.kind === 'music' && payload.music && (payload.music.invite || payload.music.inviteId);
    if(payload.kind !== 'touch' && payload.kind !== 'gift' && !musicInvite){
      enqueue(qjob, sess);
      if(payload.kind === 'packet' && rec && rec.id) schedulePacketOpen(rec.id, sess);
      maybeRecallAfterReply(replyCfg(cid), rec && rec.id, sess);
    }
    return rec;
  }

  /* ---------- 红包：发出去后 TA 隔一会儿领取，卡片就地换成「已领取」 ---------- */
  function refreshPacketCard(mid, cid){
    if(!mid) return;
    cid = String(cid || activeCid());
    var active = isActiveCid(cid);
    var doc = readChatDocFor(cid);
    var m = null;
    if(doc && Array.isArray(doc.messages)){
      for(var i = 0; i < doc.messages.length; i++){
        if(doc.messages[i] && doc.messages[i].id === mid){ m = doc.messages[i]; break; }
      }
    }
    if(!m || m.kind !== 'packet') return;
    if(active && Array.isArray(chatList)){
      for(var j = 0; j < chatList.length; j++){
        if(chatList[j] && chatList[j].id === mid) chatList[j].packet = m.packet;
      }
    }
    if(!active) return;
    var nodes = chat.querySelectorAll('article.msg[data-mid]');
    for(var k = 0; k < nodes.length; k++){
      if(nodes[k].dataset.mid !== mid) continue;
      var card = nodes[k].querySelector('.packet-card');
      if(!card) break;
      card.classList.toggle('opened', !!(m.packet && m.packet.opened));
      card.innerHTML = packetCardHtml(m.packet);
      break;
    }
  }
  function schedulePacketOpen(mid, sess){
    if(!mid || POV || PREVIEW) return;
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    var epoch = s.epoch;
    setTimeout(function(){
      if(appOffChat() || epoch !== s.epoch) return;
      var doc = readChatDocFor(cid);
      if(!doc || !Array.isArray(doc.messages)) return;
      var m = null;
      for(var i = doc.messages.length - 1; i >= 0; i--){
        if(doc.messages[i] && doc.messages[i].id === mid){ m = doc.messages[i]; break; }
      }
      if(!m || m.kind !== 'packet' || m.recalled) return;
      if(!m.packet || typeof m.packet !== 'object') m.packet = {};
      if(m.packet.opened) return;
      m.packet.opened = true;
      m.packet.openedAt = Date.now();
      m.packet.openedBy = 'ta';
      writeChatDocFor(cid, doc);
      refreshPacketCard(mid, cid);
      dispatchChatPersisted(cid);
    }, 1200 + Math.random() * 1600);
  }
  function sendPacket(amount, bless){
    if(PREVIEW) return;
    var amt = Math.round((Number(amount) || 0) * 100) / 100;
    if(!(amt > 0)) return;
    amt = Math.min(2000, amt);
    var b = String(bless == null ? '' : bless).trim().slice(0, 30) || '恭喜发财，大吉大利';
    return sendCustom({
      kind: 'packet',
      text: '红包',
      packet: { amount: amt, bless: b, opened: false, openedAt: 0, openedBy: '' }
    });
  }
  function sendVoice(sec, audio, sess){
    /* 只发带真实音频的语音：没有录到声音就不落一条空波形假消息 */
    audio = String(audio || '').trim();
    if(!audio) return false;
    const payload = { kind: 'voice', dur: Math.max(1, Math.round(Number(sec) || 1)), text: '语音', audio: audio };
    sendCustom(payload, sess);
    return true;
  }

  /* 表情包页面 / 聊天设置等外部模块通过它发消息 */
  window.YanioChat = {
    sendSticker: function(card){
      if(!card) return;
      const src = String(card.src || '').trim();
      const text = String(card.text || '').trim() || '表情包';
      if(src) sendCustom({ kind: 'image', src: src, text: text, sticker: 1 });
      else sendCustom({ kind: 'sticker', text: text });
    },
    sendEmoji: function(text, opts){
      text = String(text || '').trim();
      if(!text) return;
      var payload = { kind: 'emoji', text: text };
      if(opts === true || (opts && opts.big)) payload.big = 1;
      sendCustom(payload);
    },
    sendText: function(text){
      text = String(text || '').trim();
      if(text) sendCustom({ kind: 'text', text: text });
    },
    sendImageUrl: function(src, text){
      src = String(src || '').trim();
      if(src) sendCustom({ kind: 'image', src: src, text: String(text || '图片') });
    },
    sendVoice: sendVoice,
    sendPacket: sendPacket,
    refreshPacket: refreshPacketCard,
    inVoiceMode: function(){ return form.classList.contains('voice-on'); },
    exitVoiceMode: function(){ setVoiceMode(false); },
    /* 拍一拍：面板预览与发送都走这一套（动作原文入库，主语名字现拼） */
    pokeSay: function(from, action, fmt, tpl){
      return pokeSayText(from, action, fmt, tpl);
    },
    sendPoke: function(action, fmt, tpl){
      if(PREVIEW) return;
      var sess = activeSession();
      var p = pokeFmtOf(replyCfg(sess.cid));
      var f = fmt || p.fmt;
      var t = tpl != null ? tpl : p.tpl;
      if(POV){
        /* 联系人手机里拍用户：存联系人账号（from:ta）+ viaPhone，不触发我的自动回话 */
        pushPokeMessage('ta', action, f, t, true, sess);
        setTimeout(povCaught, 1200);
        return;
      }
      pushPokeMessage('me', action, f, t, false, sess);
      /* 拍完 TA 走同一套回复队列，按回复设置回话 */
      setTimeout(function(){
        if(PREVIEW) return;
        sess.turnSeq++;
        enqueue({ type: 'poke', text: sess.lastMineText, seq: sess.turnSeq }, sess);
      }, 620);
    },
    /* 兼容旧调用：只触发 TA 回话，不落拍一拍 */
    pokeReply: function(){
      var sess = activeSession();
      sess.turnSeq++;
      enqueue({ type: 'poke', text: sess.lastMineText, seq: sess.turnSeq }, sess);
    },
    /* 快捷功能（音乐 / 雪迹 / 问心 / 触碰）发消息：from='ta' 时直接落成对方发来 */
    sendQuick: function(payload, from){
      if(!payload || !payload.kind) return;
      if(from !== 'ta') return sendCustom(payload);
      if(PREVIEW) return;
      dropEmpty();
      const at = Date.now();
      const item = Object.assign({ at: at }, payload);
      const sess = activeSession();
      const cid = sess.cid;
      const el = makeMsg('ta', item, cid);
      chat.insertBefore(el, typing);
      const rec = recordMessage('ta', item, el, at, cid);
      scrollBottom(true);
      return rec;
    }
  };
  document.addEventListener('click', function(e){
    const el = e.target && e.target.closest ? e.target.closest('[data-ygift]') : null;
    if(!el) return;
    let g = null;
    try { g = JSON.parse(decodeURIComponent(el.getAttribute('data-ygift') || '')); } catch(err) { g = null; }
    if(!g) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    try { window.parent.postMessage({ type: 'yanio:gift-detail', gift: g }, '*'); } catch(err) {}
  }, true);
  window.addEventListener('message', function(e){
    var d = e && e.data;
    if(!d || typeof d !== 'object' || d.type !== 'yanio:chat-quick-send') return;
    try {
      if(window.YanioChat && typeof window.YanioChat.sendQuick === 'function') window.YanioChat.sendQuick(d.payload, d.from);
    } catch(err) {}
  });
  window.addEventListener('message', function(e){
    var d = e && e.data;
    if(!d || typeof d !== 'object' || d.type !== 'yanio:music-invite') return;
    try { refreshMusicInviteCards(); } catch(err) {}
    /* 跨 iframe 的本地存储同步可能晚一拍，补刷一次 */
    setTimeout(function(){ try { refreshMusicInviteCards(); } catch(err) {} }, 80);
  });

  /* ============================================================
     语音输入：按住真实录音（MediaRecorder）
     · 录音存进 IndexedDB（mref），消息里带 audio，刷新后还能播放
     · 只发送真实录到的音频：麦克风不可用 / 被拒绝 / 没录到声音就提示并放弃，
       不退回模拟语音，也不发只有波形的空消息
     ============================================================ */
  const voiceBtn = document.getElementById('voiceBtn');
  const voiceHold = document.getElementById('voiceHold');
  const MIC_ICON = voiceBtn ? voiceBtn.innerHTML : '';
  const KEYBOARD_ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="2.8" y="6" width="18.4" height="12" rx="3.2"/><path d="M6.6 9.8h.01M10.2 9.8h.01M13.8 9.8h.01M17.4 9.8h.01M6.6 13.2h.01M10.2 13.2h.01M13.8 13.2h.01M17.4 13.2h.01M8.4 16h7.2"/></svg>';
  const MAX_REC_SECONDS = 30;
  const mic = { stream: null, pending: null, error: '' };
  let recording = null;
  let recHud = null;

  function blobToDataURL(blob){
    return new Promise(function(resolve){
      if(!blob) return resolve('');
      const r = new FileReader();
      r.onload = function(){ resolve(String(r.result || '')); };
      r.onerror = function(){ resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function pickAudioMime(){
    if(typeof window.MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for(let i = 0; i < list.length; i++){
      try { if(MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch(e) {}
    }
    return '';
  }
  /* 录完 / 取消就立刻关掉麦克风轨道：一直挂着麦克风会让浏览器保持录音状态，
     Android 会把整页音频当成通话中（音效跑到通话音量通道），也白白亮着麦克风指示。 */
  function stopMicStream(stream){
    if(!stream) return;
    try { stream.getTracks().forEach(function(t){ try { t.stop(); } catch(e) {} }); } catch(e) {}
  }
  function releaseMic(){
    const stream = mic.stream;
    mic.stream = null;
    mic.pending = null;
    stopMicStream(stream);
  }
  function voiceSupportError(){
    if(window.isSecureContext === false)
      return '当前页面不是安全连接，无法录音（请用 HTTPS 或 localhost 打开）';
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined')
      return '这个浏览器不支持录音';
    return '';
  }
  function micErrorText(err){
    const name = (err && err.name) || '';
    if(name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
      return '麦克风权限被拒绝，请在浏览器允许麦克风后重试';
    if(name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return '没有找到可用的麦克风';
    if(name === 'NotReadableError' || name === 'TrackStartError')
      return '麦克风被其它应用占用，请稍后再试';
    return '无法打开麦克风，请检查浏览器权限';
  }
  function ensureMic(){
    if(mic.stream) return Promise.resolve(true);
    if(mic.pending) return mic.pending;
    const bad = voiceSupportError();
    if(bad){ mic.error = bad; return Promise.resolve(false); }
    mic.error = '';
    let pending = null;
    try {
      pending = navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream){
        if(mic.pending !== pending){
          stopMicStream(stream);
          return false;
        }
        mic.pending = null;
        mic.stream = stream;
        return true;
      }).catch(function(err){
        if(mic.pending === pending){
          mic.pending = null;
          mic.error = micErrorText(err);
        }
        return false;
      });
    } catch(err){
      mic.error = micErrorText(err);
      return Promise.resolve(false);
    }
    mic.pending = pending;
    return pending;
  }
  /* 进语音模式时先要一次权限（拿到就立即释放轨道）：这样第一次按住说话时
     不会因为权限弹窗打断手势而没录到声音 */
  function warmMic(){
    if(mic.stream || mic.pending) return;
    const bad = voiceSupportError();
    if(bad){ mic.error = bad; voiceToast(bad); return; }
    ensureMic().then(function(ok){
      if(!ok){
        if(!recording) voiceToast(mic.error || '无法打开麦克风');
        return;
      }
      if(!recording) releaseMic();
    });
  }
  function recHudEl(){
    if(recHud) return recHud;
    recHud = document.createElement('div');
    recHud.className = 'rec-hud';
    recHud.hidden = true;
    recHud.innerHTML =
      '<div class="rec-card" role="status" aria-live="polite">' +
        '<div class="rec-bars" aria-hidden="true">' + Array(13).join('<i></i>') + '</div>' +
        '<b class="rec-time">0:00</b>' +
        '<span class="rec-hint">松开发送 · 上滑取消</span>' +
      '</div>';
    (document.getElementById('app') || document.body).appendChild(recHud);
    return recHud;
  }
  function showRecHud(){
    const h = recHudEl();
    h.hidden = false;
    h.classList.remove('cancel');
    return h;
  }
  function setRecTime(sec){
    if(!recHud) return;
    const b = recHud.querySelector('.rec-time');
    if(b) b.textContent = '0:' + String(Math.min(59, Math.floor(sec))).padStart(2, '0');
  }
  function setRecHint(text){
    if(!recHud) return;
    const s = recHud.querySelector('.rec-hint');
    if(s) s.textContent = text;
  }
  function tickRecord(){
    const st = recording;
    if(!st || !st.startedAt) return;
    const sec = (Date.now() - st.startedAt) / 1000;
    setRecTime(sec);
    if(sec >= MAX_REC_SECONDS) finishRecord(false);
  }
  function beginRecord(e){
    if(recording) return;
    if(e && e.cancelable) e.preventDefault();
    const st = {
      at: Date.now(),
      startedAt: 0,
      y: e ? Number(e.clientY) || 0 : 0,
      chunks: [],
      recorder: null,
      cancelled: false,
      timer: null
    };
    recording = st;
    const h = showRecHud();
    setRecTime(0);
    setRecHint(mic.stream ? '松开发送 · 上滑取消' : '正在打开麦克风…');
    if(voiceHold){
      voiceHold.classList.add('rec');
      voiceHold.textContent = mic.stream ? '松开 发送' : '正在准备…';
    }
    document.body.classList.add('recording');
    st.timer = setInterval(tickRecord, 120);

    ensureMic().then(function(ok){
      if(recording !== st) return;
      if(!ok){
        const msg = mic.error || '无法打开麦克风';
        finishRecord(true);
        voiceToast(msg);
        return;
      }
      if(!mic.stream || typeof window.MediaRecorder === 'undefined'){
        finishRecord(true);
        voiceToast('这个浏览器不支持录音');
        return;
      }
      try {
        const mime = pickAudioMime();
        const rec = mime ? new MediaRecorder(mic.stream, { mimeType: mime }) : new MediaRecorder(mic.stream);
        rec.ondataavailable = function(ev){
          if(ev.data && ev.data.size) st.chunks.push(ev.data);
        };
        rec.start();
        st.recorder = rec;
        st.startedAt = Date.now();
        st.at = st.startedAt;
      } catch(err) {
        finishRecord(true);
        voiceToast('录音没有启动成功，请重试');
        return;
      }
      if(recording !== st) return;
      setRecHint(st.cancelled ? '松开 取消发送' : '松开发送 · 上滑取消');
      if(voiceHold) voiceHold.textContent = st.cancelled ? '松开 取消' : '松开 发送';
    });
  }
  function finishRecord(cancelled){
    const st = recording;
    if(!st) return;
    recording = null;
    clearInterval(st.timer);
    if(voiceHold){
      voiceHold.classList.remove('rec');
      voiceHold.textContent = '按住 说话';
    }
    document.body.classList.remove('recording');
    if(recHud) recHud.hidden = true;
    const elapsed = st.startedAt ? (Date.now() - st.startedAt) / 1000 : 0;
    const cancel = !!cancelled || st.cancelled;
    const rec = st.recorder && st.recorder.state !== 'inactive' ? st.recorder : null;

    if(cancel || elapsed < 0.6 || !rec){
      if(rec){ try { rec.onstop = null; rec.stop(); } catch(e) {} }
      releaseMic();
      /* 还没真正开始录（权限未通过 / 刚松手）：提示重新按住，绝不发空语音 */
      if(!cancel && !rec && elapsed < 0.6){
        voiceToast(mic.error || '请按住说话，录到声音后再松开');
      }
      return;
    }
    const sec = Math.max(1, Math.round(elapsed));
    const sess = activeSession();
    const stopped = new Promise(function(resolve){
      rec.onstop = function(){
        const chunks = st.chunks.slice();
        const mime = rec.mimeType || 'audio/webm';
        releaseMic();
        resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      };
      try { rec.stop(); } catch(e) { releaseMic(); resolve(null); }
    });
    stopped.then(function(blob){
      if(!blob || !blob.size){ voiceToast('没录到声音，请重试'); return; }
      blobToDataURL(blob).then(function(data){
        if(!data){ voiceToast('语音保存失败，请重试'); return; }
        putMedia(data).then(function(ref){
          const audio = String(ref || '').trim();
          if(!audio){ voiceToast('语音保存失败，请重试'); return; }
          sendVoice(sec, audio, sess);
        }, function(){ voiceToast('语音保存失败，请重试'); });
      });
    });
  }
  function setVoiceMode(on){
    if(!voiceHold || !voiceBtn) return;
    on = !!on;
    if(on){
      const bad = voiceSupportError();
      if(bad){ mic.error = bad; voiceToast(bad); return; }
    }
    form.classList.toggle('voice-on', on);
    voiceBtn.innerHTML = on ? KEYBOARD_ICON : MIC_ICON;
    voiceBtn.setAttribute('aria-label', on ? '切换到键盘' : '语音');
    voiceBtn.title = on ? '切换到键盘' : '语音';
    if(on){
      setTimeout(function(){
        try { voiceHold.focus({ preventScroll: true }); } catch(e) {}
      }, 30);
      warmMic();
    } else {
      finishRecord(true);
      releaseMic();
    }
    document.dispatchEvent(new CustomEvent('yanio-voice-mode', { detail: { on: on } }));
  }

  if(voiceBtn){
    voiceBtn.addEventListener('click', function(){
      setVoiceMode(!form.classList.contains('voice-on'));
    });
  }
  if(voiceHold){
    voiceHold.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      beginRecord(e);
    });
    voiceHold.addEventListener('pointerup', function(e){
      if(!recording) return;
      e.preventDefault();
      finishRecord(false);
    });
    voiceHold.addEventListener('pointercancel', function(){
      if(recording) finishRecord(true);
    });
    voiceHold.addEventListener('keydown', function(e){
      if((e.key === ' ' || e.key === 'Enter') && !e.repeat && !recording){
        e.preventDefault();
        beginRecord(null);
      }
    });
    voiceHold.addEventListener('keyup', function(e){
      if((e.key === ' ' || e.key === 'Enter') && recording){
        e.preventDefault();
        finishRecord(false);
      }
    });
  }
  window.addEventListener('pointermove', function(e){
    const st = recording;
    if(!st) return;
    const dy = (Number(e.clientY) || 0) - st.y;
    const cancel = dy < -70;
    if(cancel === st.cancelled) return;
    st.cancelled = cancel;
    if(recHud) recHud.classList.toggle('cancel', cancel);
    setRecHint(cancel ? '松开 取消发送' : '松开发送 · 上滑取消');
    if(voiceHold) voiceHold.textContent = cancel ? '松开 取消' : '松开 发送';
  }, { passive: true });
  window.addEventListener('pointerup', function(){
    if(recording) finishRecord(false);
  });
  window.addEventListener('pointercancel', function(){
    if(recording) finishRecord(true);
  });
  /* 离开页面 / 切到后台时如果还在录音，立刻收尾并释放麦克风，
     别让浏览器的录音状态挂在后台（Android 会因此把音频切到通话通道） */
  window.addEventListener('pagehide', function(){
    stopVoicePlay();
    if(recording) finishRecord(true);
    releaseMic();
  });
  document.addEventListener('visibilitychange', function(){
    if(!document.hidden) return;
    stopVoicePlay();
    if(recording) finishRecord(true);
    releaseMic();
  });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape') return;
    if(recording){ finishRecord(true); return; }
    if(form.classList.contains('voice-on')){ setVoiceMode(false); return; }
    if(window.YanioEmojiPanel && window.YanioEmojiPanel.close) window.YanioEmojiPanel.close();
  });

  function compressImage(file){
    return new Promise(function(resolve, reject){
      if(!file || (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || ''))){ reject(new Error('not image')); return; }
      const reader = new FileReader();
      reader.onerror = function(){ reject(reader.error); };
      reader.onload = function(){
        const img = new Image();
        img.onerror = function(){ reject(new Error('bad image')); };
        img.onload = function(){
          const max = 1200;
          let w = img.width, h = img.height;
          const k = Math.min(1, max / Math.max(w || 1, h || 1));
          w = Math.round(w * k); h = Math.round(h * k);
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          let out = reader.result;
          try { out = c.toDataURL('image/jpeg', .8); } catch(e) {}
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function sendImage(file){
    const sess = activeSession();
    const cid = sess.cid;
    try {
      const src = await compressImage(file);
      const ref = await putMedia(src);
      const at = Date.now();
      const show = mediaSrcSync(ref) || src;
      const viewItem = { kind: 'image', src: show, at: at };
      const stored = { kind: 'pic', img: ref, text: '', at: at };
      if(POV){ viewItem.viaPhone = 1; stored.viaPhone = 1; }
      const active = isActiveCid(cid);
      const el = active ? (POV ? makePovSent(viewItem, cid) : makeMineImage(show, at, cid)) : null;
      if(el){
        dropEmpty();
        chat.insertBefore(el, typing);
      }
      const rec = recordMessage(POV ? 'ta' : 'me', stored, el, at, cid);
      if(!POV && !PREVIEW) autoAlbumAdd(ref, '聊天图片');
      if(active) scrollBottom(true);
      if(POV){
        if(barrierActive(cid)) releaseBarrier(cid);
        setTimeout(povCaught, 1200);
        return;
      }
      markChatActive();
      sess.lastMineText = '图片';
      sess.turnSeq++;
      enqueue({ type: 'image', text: '图片', seq: sess.turnSeq, mid: rec && rec.id }, sess);
      maybeRecallAfterReply(replyCfg(cid), rec && rec.id, sess);
    } catch(e) {
      console.warn('[yanio] image error', e);
      try { if(window.Y && window.Y.util) window.Y.util.toast('这张图片打不开，换一张试试'); } catch(err) {}
    }
  }

  const imgInput = document.getElementById('chatImg');
  if(imgInput){
    imgInput.addEventListener('change', function(){
      const file = imgInput.files && imgInput.files[0];
      imgInput.value = '';
      if(file) sendImage(file);
    });
  }

  /* ---------- 发视频：文件进媒体库换 mref，消息里只留封面与时长 ---------- */
  function chatToast(t){
    try { if(window.Y && window.Y.util) window.Y.util.toast(t); } catch(e) {}
  }
  function autoAlbumAddVideo(videoRef, thumb, dur){
    videoRef = String(videoRef || '').trim();
    if(!videoRef) return;
    try {
      var w = window;
      for(var i = 0; i < 5 && w.parent && w.parent !== w; i++){
        w = w.parent;
        try {
          var PH = w.Home;
          if(PH && PH.msgActions && typeof PH.msgActions.autoSaveToAlbum === 'function'){
            PH.msgActions.autoSaveToAlbum(videoRef, '聊天视频', { kind: 'video', thumb: String(thumb || '') });
            return;
          }
        } catch(err){}
      }
    } catch(e) {}
    try {
      var doc = JSON.parse(localStorage.getItem('yanio.glass.home.v1') || 'null');
      if(!doc || typeof doc !== 'object') return;
      if(!Array.isArray(doc.photos)) doc.photos = [];
      if(doc.photos.some(function(p){ return p && p.src === videoRef; })) return;
      doc.photos.unshift({
        id: 'from-chat-sent-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        src: videoRef, thumb: String(thumb || ''), kind: 'video',
        cap: '聊天视频', cat: '', at: Date.now()
      });
      localStorage.setItem('yanio.glass.home.v1', JSON.stringify(doc));
    } catch(e) {}
  }
  async function sendVideo(file){
    const V = window.Y && window.Y.video;
    const sess = activeSession();
    const cid = sess.cid;
    try {
      if(!V || !V.mimeOk(file)){ chatToast('请选择视频文件'); return; }
      const note = await V.roomNote(file.size);
      if(note){ chatToast(note); return; }
      chatToast('正在处理视频…', 1200);
      const meta = await V.peek(file);
      const saved = await V.save(file, meta && meta.poster, 'chat-video');
      const at = Date.now();
      const dur = meta ? Number(meta.dur) || 0 : 0;
      const posterShow = mediaSrcSync(saved.poster) || (meta && meta.poster) || '';
      const viewItem = { kind: 'video', src: posterShow, dur: dur, at: at };
      const stored = { kind: 'video', img: saved.video, poster: saved.poster, dur: dur, text: '', at: at };
      if(POV){ viewItem.viaPhone = 1; stored.viaPhone = 1; }
      const active = isActiveCid(cid);
      let el = null;
      if(active){
        el = POV ? makePovSent(viewItem, cid) : makeMsg('me', viewItem, cid);
        el.dataset.videoref = String(saved.video);
        if(el){
          dropEmpty();
          chat.insertBefore(el, typing);
          const vimg = el.querySelector('.msg-video img');
          const vpref = String(saved.poster || '');
          if(vpref.indexOf('mref:') === 0 && vimg && !vimg.getAttribute('src')){
            camSrc({ src: vpref }).then(function(src){
              if(el.isConnected && vimg && src) vimg.src = src;
            });
          }
        }
      }
      const rec = recordMessage(POV ? 'ta' : 'me', stored, el, at, cid);
      if(!POV && !PREVIEW) autoAlbumAddVideo(saved.video, saved.poster, dur);
      if(active) scrollBottom(true);
      if(POV){
        if(barrierActive(cid)) releaseBarrier(cid);
        setTimeout(povCaught, 1200);
        return;
      }
      markChatActive();
      sess.lastMineText = '视频';
      sess.turnSeq++;
      enqueue({ type: 'image', text: '视频', seq: sess.turnSeq, mid: rec && rec.id }, sess);
      maybeRecallAfterReply(replyCfg(cid), rec && rec.id, sess);
    } catch(e) {
      console.warn('[yanio] video error', e);
      chatToast('这段视频没发出去，可能太大或格式不支持');
    }
  }
  const videoInput = document.getElementById('chatVideo');
  if(videoInput){
    videoInput.addEventListener('change', function(){
      const file = videoInput.files && videoInput.files[0];
      videoInput.value = '';
      if(file) sendVideo(file);
    });
  }

  /* ---------- 点名字，让 TA 接着说 ---------- */
  const nameEl = document.querySelector('.peer-name');
  function nameState(){
    if(!nameEl) return;
    const on = !!replyCfg().name.on;
    nameEl.classList.toggle('name-on', on);
    if(!on) nameEl.classList.remove('pulse');
    nameEl.setAttribute('role', 'button');
    nameEl.setAttribute('tabindex', '0');
    nameEl.title = on ? '点一下，让 TA 接着说' : '';
  }
  if(nameEl){
    nameEl.addEventListener('click', function(){
      if(PREVIEW || !replyCfg().name.on) return;
      nameEl.classList.remove('pulse');
      void nameEl.offsetWidth;
      nameEl.classList.add('pulse');
      const sess = activeSession();
      sess.turnSeq++;
      enqueue({ type: 'name', text: sess.lastMineText, seq: sess.turnSeq }, sess);
    });
    nameEl.addEventListener('animationend', function(){
      nameEl.classList.remove('pulse');
    });
    nameEl.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        nameEl.click();
      }
    });
    nameState();
    window.addEventListener('storage', function(e){
      if(!e.key || e.key === 'yanio.reply.v1') nameState();
    });
  }

  /* ---------- 回到最新 ---------- */
  function hasMessages(){
    return !!chat.querySelector('.msg:not(.typing)');
  }
  let moreTimer = 0;
  chat.addEventListener('scroll', function(){
    jump.classList.toggle('show', hasMessages() && !nearBottom());
    /* 滚到顶：40ms 后再补一页更早的消息（不阻塞滚动本身） */
    if(olderReady && loadFrom > 0 && chat.scrollTop < 150 && !moreTimer){
      moreTimer = setTimeout(function(){
        moreTimer = 0;
        if(chat.scrollTop < 180) loadOlder();
      }, 40);
    }
  }, {passive:true});

  jump.addEventListener('click', function(){
    scrollBottom(true);
  });


  /* ---------- 清空 / 恢复聊天 ---------- */
  const moreBtn = document.getElementById('moreBtn');
  const chatMenu = document.getElementById('chatMenu');

  function closeChatMenu(){
    chatMenu.hidden = true;
    moreBtn.classList.remove('on');
  }
  function dropEmpty(){
    const e = chat.querySelector('.chat-empty');
    if(e) e.remove();
  }
  function showChatEmpty(){
    [...chat.childNodes].forEach(function(ch){ if(ch !== typing) ch.remove(); });
    dropMoreChip();
    chatList = [];
    loadFrom = 0;
    typing.classList.remove('show');
    typing.setAttribute('aria-hidden', 'true');
    if(!chat.querySelector('.chat-empty')){
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.innerHTML = '<b>还没有消息。</b><span>说一句，让ta听见。</span>';
      chat.insertBefore(empty, typing);
    }
    jump.classList.remove('show');
    chat.scrollTop = 0;
  }
  function clearChat(){
    const cid = renderedCid || activeCid();
    const sess = sessionFor(cid);
    sess.epoch++;
    sess.turnSeq++;
    sess.drainToken++;
    sess.draining = false;
    sess.queue.length = 0;
    sess.silentRun = 0;
    sess.silentCount = 0;
    sess.barrierHeld = false;
    if(sess.barrierTimer){ clearTimeout(sess.barrierTimer); sess.barrierTimer = 0; }
    hideTyping(sess);
    setStatus('', false);
    showChatEmpty();
    if(draftTimer){ clearTimeout(draftTimer); draftTimer = 0; }
    if(input) input.value = '';
    localStorage.setItem('yanio.chat.cleared.v1', '1');
    /* 会话本身清空（含相机照片 / 这个联系人的输入草稿）；只清当前渲染的那位，避免切换中清到另一位 */
    try {
      var d = readChatDocFor(cid) || readChatDoc();
      if(d && Array.isArray(d.messages)){
        d.messages = [];
        if(d.meta){ delete d.meta.block; delete d.meta.draft; delete d.meta.replyJobs; }
        writeChatDocFor(cid, d);
      }
    } catch(e) {}
    try { document.dispatchEvent(new CustomEvent('yanio-chat-cleared')); } catch(e) {}
    closeChatMenu();
  }

  /* ---------- 会话持久化 ----------
     聊天视图以前是写死在 HTML 里的示例，刷新就回到那几条。
     现在以 yanio.chat.v1 为准：进来先按存储渲染，之后发出 / 收到的每条都写回去，
     桌面收藏与 TA 的手机读的也是同一份。 */
  const CHAT_KEY = 'yanio.chat.v1';
  const ARCHIVE_PREFIX = 'yanio.chat.v1.archive.';
  const CLEARED_KEY = 'yanio.chat.cleared.v1';

  function readChatDoc(){
    try {
      const d = JSON.parse(localStorage.getItem(CHAT_KEY) || 'null');
      if(d && Array.isArray(d.messages)) return d;
    } catch(e) {}
    return null;
  }
  /* 按联系人读写聊天档案：当前联系人直接读写 yanio.chat.v1（保持旧模块兼容），
     其它联系人的后台回复写进各自的存档键，切回去时由 contacts.switchTo 换到主键。
     切联系人不会打断等待中的回复，也不会把 A 的回复写进 B 的聊天记录。 */
  function readChatDocFor(cid){
    cid = String(cid || '');
    if(!cid || cid === activeCid()) return readChatDoc();
    try {
      const d = JSON.parse(localStorage.getItem(ARCHIVE_PREFIX + cid) || 'null');
      if(d && Array.isArray(d.messages)) return d;
    } catch(e) {}
    return null;
  }
  function writeChatDoc(d, opts){
    try {
      const raw = JSON.stringify(d);
      if (opts && opts.quiet && window.YanioStorage && typeof window.YanioStorage.setItemQuiet === 'function') {
        window.YanioStorage.setItemQuiet(CHAT_KEY, raw);
      } else {
        localStorage.setItem(CHAT_KEY, raw);
      }
      return true;
    }
    catch(e){
      try { console.warn('[yanio] chat save failed'); } catch(_) {}
      return false;
    }
  }
  function writeChatDocFor(cid, d, opts){
    cid = String(cid || '');
    if(!cid || cid === activeCid()) return writeChatDoc(d, opts);
    try {
      localStorage.setItem(ARCHIVE_PREFIX + cid, JSON.stringify(d));
      return true;
    } catch(e){
      try { console.warn('[yanio] chat save failed'); } catch(_) {}
      return false;
    }
  }
  function dispatchChatPersisted(cid){
    if(cid && !isActiveCid(cid)) return;
    try { document.dispatchEvent(new CustomEvent('yanio-chat-persisted')); } catch(e) {}
  }

  /* ---------- 追加式写入 ----------
     新增一条消息时不再整份 JSON.parse + JSON.stringify：
     扫描出顶层 messages 数组末尾 / meta 对象位置（只做一次，之后按插入长度增量更新缓存），
     直接把新消息的 JSON 拼到数组末尾并只重写很小的 meta 对象。
     任何结构对不上（其它模块刚改过存档、字段被删、非标准 JSON）自动退回原来的整份读写。 */
  const chatAppendCache = new Map(); // key -> { raw, msgStart, msgEnd, hasItems, metaStart, metaEnd }
  function chatKeyFor(cid){
    cid = String(cid || '');
    return (!cid || cid === activeCid()) ? CHAT_KEY : (ARCHIVE_PREFIX + cid);
  }
  function findJsonStringEnd(s, i){
    i++;
    while(i < s.length){
      const c = s.charCodeAt(i);
      if(c === 92){ i += 2; continue; }
      if(c === 34) return i + 1;
      i++;
    }
    return -1;
  }
  function findJsonValueEnd(s, i){
    while(i < s.length){
      const c = s.charCodeAt(i);
      if(c === 32 || c === 9 || c === 10 || c === 13){ i++; continue; }
      break;
    }
    if(i >= s.length) return -1;
    const first = s[i];
    if(first === '"') return findJsonStringEnd(s, i);
    if(first === '{' || first === '['){
      let depth = 0;
      while(i < s.length){
        const ch = s[i];
        if(ch === '"'){
          i = findJsonStringEnd(s, i);
          if(i < 0) return -1;
          continue;
        }
        if(ch === '{' || ch === '[') depth++;
        else if(ch === '}' || ch === ']'){
          depth--;
          if(depth === 0) return i + 1;
        }
        i++;
      }
      return -1;
    }
    while(i < s.length && s[i] !== ',' && s[i] !== '}' && s[i] !== ']' && s[i] !== ' ' && s[i] !== '\n' && s[i] !== '\r' && s[i] !== '\t') i++;
    return i;
  }
  function scanChatLayout(raw){
    if(typeof raw !== 'string' || !raw.length) return null;
    let i = 0;
    function skipWs(){
      while(i < raw.length){
        const c = raw[i];
        if(c === ' ' || c === '\n' || c === '\r' || c === '\t') i++;
        else break;
      }
    }
    skipWs();
    if(raw[i] !== '{') return null;
    i++;
    const out = { raw: raw, msgStart: -1, msgEnd: -1, hasItems: false, metaStart: -1, metaEnd: -1 };
    while(i < raw.length){
      skipWs();
      if(raw[i] === '}') break;
      if(raw[i] === ','){ i++; skipWs(); }
      if(raw[i] !== '"') return null;
      const kEnd = findJsonStringEnd(raw, i);
      if(kEnd < 0) return null;
      let key;
      try { key = JSON.parse(raw.slice(i, kEnd)); } catch(e) { return null; }
      i = kEnd;
      skipWs();
      if(raw[i] !== ':') return null;
      i++;
      skipWs();
      const vStart = i;
      const vEnd = findJsonValueEnd(raw, i);
      if(vEnd < 0) return null;
      if(key === 'messages' && raw[vStart] === '['){
        out.msgStart = vStart;
        out.msgEnd = vEnd - 1;
        let p = vStart + 1;
        while(p < out.msgEnd && (raw[p] === ' ' || raw[p] === '\n' || raw[p] === '\r' || raw[p] === '\t')) p++;
        out.hasItems = p < out.msgEnd;
      } else if(key === 'meta' && raw[vStart] === '{'){
        out.metaStart = vStart;
        out.metaEnd = vEnd;
      }
      i = vEnd;
    }
    if(out.msgEnd < 0 || out.msgStart < 0 || raw[out.msgEnd] !== ']') return null;
    return out;
  }
  function appendChatMessageFast(cid, m, ts){
    try {
      const key = chatKeyFor(cid);
      const raw = localStorage.getItem(key);
      if(!raw) return false;
      let layout = chatAppendCache.get(key);
      if(!layout || layout.raw !== raw){
        layout = scanChatLayout(raw);
        if(!layout || layout.metaStart < 0) return false;
      }
      const meta = JSON.parse(raw.slice(layout.metaStart, layout.metaEnd));
      if(!meta || typeof meta !== 'object' || Array.isArray(meta)) return false;
      meta.lastReplyAt = ts;
      const metaNew = JSON.stringify(meta);
      const insert = (layout.hasItems ? ',' : '') + JSON.stringify(m);
      let out, next;
      if(layout.msgEnd < layout.metaStart){
        /* 常见结构：messages 在 meta 前，插入数组末尾后 meta 整体后移 */
        out = raw.slice(0, layout.msgEnd) + insert + raw.slice(layout.msgEnd, layout.metaStart) +
          metaNew + raw.slice(layout.metaEnd);
        const metaStart = layout.metaStart + insert.length;
        next = {
          raw: out, msgStart: layout.msgStart, msgEnd: layout.msgEnd + insert.length,
          hasItems: true, metaStart: metaStart, metaEnd: metaStart + metaNew.length
        };
      } else {
        /* meta 在 messages 前：替换 meta 会改变后续索引 */
        const delta = metaNew.length - (layout.metaEnd - layout.metaStart);
        out = raw.slice(0, layout.metaStart) + metaNew + raw.slice(layout.metaEnd, layout.msgEnd) +
          insert + raw.slice(layout.msgEnd);
        next = {
          raw: out, msgStart: layout.msgStart + delta,
          msgEnd: layout.msgEnd + delta + insert.length, hasItems: true,
          metaStart: layout.metaStart, metaEnd: layout.metaStart + metaNew.length
        };
      }
      writeChatRawKey(key, out, null);
      chatAppendCache.set(key, next);
      return true;
    } catch(e) {
      return false;
    }
  }
  function writeChatRawKey(key, raw, opts){
    try {
      if (opts && opts.quiet && window.YanioStorage && typeof window.YanioStorage.setItemQuiet === 'function') {
        window.YanioStorage.setItemQuiet(key, raw);
      } else {
        localStorage.setItem(key, raw);
      }
      return true;
    } catch(e) {
      try { console.warn('[yanio] chat save failed'); } catch(_) {}
      return false;
    }
  }
  /* 只改 meta 字段（草稿等）时也走轻量改写：只重写 meta 这一小段 JSON，不动 messages */
  function patchChatMetaFast(cid, mutate, opts){
    try {
      const key = chatKeyFor(cid);
      const raw = localStorage.getItem(key);
      if(!raw) return false;
      let layout = chatAppendCache.get(key);
      if(!layout || layout.raw !== raw){
        layout = scanChatLayout(raw);
        if(!layout || layout.metaStart < 0) return false;
      }
      const meta = JSON.parse(raw.slice(layout.metaStart, layout.metaEnd));
      if(!meta || typeof meta !== 'object' || Array.isArray(meta)) return false;
      const changed = !!mutate(meta);
      if(!changed){ chatAppendCache.set(key, layout); return true; }
      const metaNew = JSON.stringify(meta);
      const delta = metaNew.length - (layout.metaEnd - layout.metaStart);
      const out = raw.slice(0, layout.metaStart) + metaNew + raw.slice(layout.metaEnd);
      const next = {
        raw: out, msgStart: layout.msgStart, msgEnd: layout.msgEnd,
        hasItems: layout.hasItems, metaStart: layout.metaStart,
        metaEnd: layout.metaStart + metaNew.length
      };
      if(layout.msgStart > layout.metaEnd){
        next.msgStart += delta;
        next.msgEnd += delta;
      }
      if(!writeChatRawKey(key, out, opts)) return false;
      chatAppendCache.set(key, next);
      return true;
    } catch(e) {
      return false;
    }
  }
  /* 输入草稿按联系人存进各自聊天文档的 meta.draft：切换联系人再回来还能接着打 */
  let draftTimer = 0;
  function saveDraftNow(){
    if(draftTimer){ clearTimeout(draftTimer); draftTimer = 0; }
    if(POV || PREVIEW || !input) return;
    /* 绑定到「当前渲染出来的联系人」：若在打字后、落盘前主键已切到另一位，
       草稿仍写回刚才那位联系人的档案，不会串进新联系人 */
    const cid = renderedCid || String((readChatDoc() && readChatDoc().profile && readChatDoc().profile.id) || '') || activeCid();
    const val = String(input.value || '');
    const handled = patchChatMetaFast(cid, function(meta){
      if(val){
        if(meta.draft === val) return false;
        meta.draft = val.slice(0, 4000);
        return true;
      }
      if(!('draft' in meta)) return false;
      delete meta.draft;
      return true;
    }, { quiet: true });
    if(handled) return;
    const doc = readChatDocFor(cid) || readChatDoc();
    if(!doc) return;
    if(!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
    if(val){
      if(doc.meta.draft === val) return;
      doc.meta.draft = val.slice(0, 4000);
    } else {
      if(!('draft' in doc.meta)) return;
      delete doc.meta.draft;
    }
    /* 草稿只影响本聊天输入框，安静写入：不广播整份聊天，也不触发其它页面整份解析 / 重画 */
    writeChatDocFor(cid, doc, { quiet: true });
  }
  function scheduleDraftSave(){
    if(POV || PREVIEW) return;
    if(draftTimer) clearTimeout(draftTimer);
    /* 聊天档案可能有 1~2MB：草稿停顿 1.5s 再落盘，别边打字边反复重写整份聊天；
       失焦 / 切后台 / 离开页面时都会立刻补存，不会丢。 */
    draftTimer = setTimeout(saveDraftNow, 1500);
  }
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'hidden' && !POV && !PREVIEW) saveDraftNow();
  });
  /* ---------- 信号阻挡（真正挡下消息的事件） ---------- */
  /* 兜底时限按阻挡开始算，最多 6–10 秒；旧版按分钟存的阻挡进来也会被收短 */
  function barrierUntil(b){
    if(!b) return 0;
    const at = Number(b.at) || 0;
    const until = Number(b.until) || 0;
    return at ? Math.min(until, at + QUIET_BARRIER_AUTO_MAX) : until;
  }
  function barrierActive(cid){
    const d = cid ? readChatDocFor(cid) : readChatDoc();
    const b = d && d.meta && d.meta.block;
    return !!(b && barrierUntil(b) > Date.now());
  }
  function scheduleBarrier(cid){
    cid = String(cid || activeCid());
    const s = sessionFor(cid);
    if(s.barrierTimer){ clearTimeout(s.barrierTimer); s.barrierTimer = 0; }
    const d = readChatDocFor(cid);
    const b = d && d.meta && d.meta.block;
    if(!b) return;
    const now = Date.now();
    let fixed = false;
    if(b.left == null){ b.left = 1; fixed = true; }
    const until = barrierUntil(b);
    if(Number(b.until) !== until){ b.until = until; fixed = true; }
    if(fixed) writeChatDocFor(cid, d);
    const wait = until - now;
    if(wait <= 0){ releaseBarrier(cid); return; }
    s.barrierTimer = setTimeout(function(){ s.barrierTimer = 0; releaseBarrier(cid); }, Math.max(50, wait));
  }
  function releaseBarrier(cid){
    cid = String(cid || activeCid());
    const s = sessionFor(cid);
    if(s.barrierTimer){ clearTimeout(s.barrierTimer); s.barrierTimer = 0; }
    const d = readChatDocFor(cid);
    if(!d) return false;
    let changed = false;
    if(d.meta && d.meta.block){ delete d.meta.block; changed = true; }
    if(Array.isArray(d.messages)){
      d.messages.forEach(function(m){ if(m && m.blocked){ delete m.blocked; changed = true; } });
    }
    if(!changed){ deliverHeldIfAny(cid); return false; }
    writeChatDocFor(cid, d);
    dispatchChatPersisted(cid);
    if(POV && isActiveCid(cid)) hydrateChat();
    deliverHeldIfAny(cid);
    return true;
  }
  /* 信号恢复（到期 / 联系人手机点「恢复信号」）后，把被挡下的消息补送达：
     回执统一转已读，再让联系人顺着最后一条消息回话。
     以前这里只删掉 blocked / meta.block，被挡下的消息既不标已读也不回复，
     阻挡期间连着发的十几条会一直沉默。 */
  function deliverHeldIfAny(cid){
    cid = String(cid || activeCid());
    const s = sessionFor(cid);
    if(!s.barrierHeld) return;
    if(POV || PREVIEW){ s.barrierHeld = false; return; }
    if(barrierActive(cid)) return;
    const doc = readChatDocFor(cid);
    if(!doc || !Array.isArray(doc.messages) || !doc.messages.length){ s.barrierHeld = false; return; }
    s.barrierHeld = false;
    markLastRead(cid);
    let text = s.lastMineText;
    for(let i = doc.messages.length - 1; i >= 0; i--){
      const m = doc.messages[i];
      if(!m || m.from !== 'me' || m.viaPhone) continue;
      if((!m.kind || m.kind === 'text' || m.kind === 'emoji') && m.text) text = String(m.text);
      break;
    }
    s.turnSeq++;
    enqueue({ type: 'text', text: text, seq: s.turnSeq }, s);
  }
  /* 把这条被挡下的消息落 blocked，并扣 1 条阻挡额度；扣完返回 true 立即恢复信号 */
  function markLastMineBlocked(mid, cid){
    cid = String(cid || activeCid());
    const d = readChatDocFor(cid);
    if(!d) return false;
    let hit = null;
    if(Array.isArray(d.messages)){
      if(mid){
        for(let i = 0; i < d.messages.length; i++){
          const x = d.messages[i];
          if(x && x.id === mid){ hit = x; break; }
        }
      }
      if(!hit){
        for(let i = d.messages.length - 1; i >= 0; i--){
          const m = d.messages[i];
          if(m && m.from === 'me' && !m.viaPhone){ hit = m; break; }
        }
      }
    }
    let changed = false;
    let done = false;
    if(hit && !hit.blocked){
      hit.blocked = 1;
      changed = true;
      const b = d.meta && d.meta.block;
      if(b){
        const left = Math.max(0, Number(b.left == null ? 1 : b.left) - 1);
        b.left = left;
        done = left <= 0;
      }
    }
    if(changed){
      writeChatDocFor(cid, d);
      dispatchChatPersisted(cid);
    }
    return done;
  }
  function recordQuietEvent(ev, el, at, mid, cid){
    cid = String(cid || activeCid());
    const doc = readChatDocFor(cid) || {
      v: 1,
      profile: { id: cid, name: '联系人', me: '用户', status: 'yanio · 在线' },
      messages: [],
      meta: {}
    };
    const ts = Number(at) || Date.now();
    const m = { id: newMsgId(), from: 'sys', kind: 'quiet', text: String(ev.me || ''), taText: String(ev.ta || ''), at: ts };
    if(ev.id) m.event = ev.id;
    if(ev.block) m.quietBlock = 1;
    doc.messages.push(m);
    if(!doc.meta) doc.meta = {};
    doc.meta.lastReplyAt = ts;
    if(ev.block){
      let hit = null;
      if(mid){
        for(let i = doc.messages.length - 1; i >= 0; i--){
          const x = doc.messages[i];
          if(x && x.id === mid){ hit = x; break; }
        }
      }
      if(!hit){
        for(let i = doc.messages.length - 1; i >= 0; i--){
          const x = doc.messages[i];
          if(x && x.from === 'me' && !x.viaPhone){ hit = x; break; }
        }
      }
      if(hit) hit.blocked = 1;
      const total = QUIET_BARRIER_TOTAL_MIN + Math.floor(Math.random() * (QUIET_BARRIER_TOTAL_MAX - QUIET_BARRIER_TOTAL_MIN + 1));
      const auto = QUIET_BARRIER_AUTO_MIN + Math.floor(Math.random() * (QUIET_BARRIER_AUTO_MAX - QUIET_BARRIER_AUTO_MIN + 1));
      /* 触发那条已记 blocked，left 是后面还会再挡几条（总条数 2–3） */
      doc.meta.block = { at: ts, until: ts + auto, event: ev.id || '', left: Math.max(0, total - 1) };
    }
    writeChatDocFor(cid, doc);
    if(el){
      el.dataset.mid = m.id;
      el.dataset.at = String(ts);
      el.dataset.yfReady = '1';
    }
    dispatchChatPersisted(cid);
    return m;
  }
  function pruneBarrierDoc(doc){
    if(!doc || !doc.meta || !doc.meta.block) return doc;
    if(barrierUntil(doc.meta.block) > Date.now()) return doc;
    delete doc.meta.block;
    if(Array.isArray(doc.messages)){
      doc.messages.forEach(function(m){ if(m && m.blocked) delete m.blocked; });
    }
    writeChatDoc(doc);
    return doc;
  }
  function newMsgId(){
    return 'msg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }
  function parentStore(){
    try {
      /* 嵌在桌面里时优先用父页的 store：雪迹等 mref 刚由桌面 hold 进内存，父页能同步解析；
         独立打开聊天页时再回退到自己的 store。 */
      if(window.parent && window.parent !== window && window.parent.Y && window.parent.Y.store) return window.parent.Y.store;
      if(window.Y && window.Y.store) return window.Y.store;
      return null;
    } catch(e) { return null; }
  }
  function mediaStore(){
    const st = parentStore();
    return st && st.media ? st.media : null;
  }
  function mediaSrcSync(ref){
    if(!ref) return '';
    if(!/^mref:/.test(ref)) return ref;
    const m = mediaStore();
    try { if(m) return m.src(ref) || ''; } catch(e) {}
    return '';
  }
  async function putMedia(dataUrl){
    const m = mediaStore();
    if(!m || !m.put) return dataUrl;
    try {
      if(m.ready) await m.ready;
      const name = 'chat-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      return await m.put(name, dataUrl);
    } catch(e) { return dataUrl; }
  }

  /* 一条消息落库：id / 时间 / 类型 / 引用 / 字卡都带上 */
  function recordMessage(from, item, el, at, cid){
    cid = String(cid || activeCid());
    const ts = Number(at || item.at) || Date.now();
    const m = { id: newMsgId(), from: from, kind: item.kind || 'text', text: item.text || '', at: ts };
    if(item.dur) m.dur = item.dur;
    if(item.audio) m.audio = item.audio;
    if(item.img) m.img = item.img;
    if(item.src) m.img = item.src;
    if(item.poster) m.poster = item.poster;
    if(item.quote) m.quote = item.quote;
    if(item.kao) m.kao = item.kao;
    if(item.card) m.card = item.card;
    if(item.packet && typeof item.packet === 'object') m.packet = item.packet;
    if(item.gift && typeof item.gift === 'object') m.gift = item.gift;
    if(item.music && typeof item.music === 'object') m.music = item.music;
    if(item.wenxin && typeof item.wenxin === 'object') m.wenxin = item.wenxin;
    if(item.wenxinAnsFor) m.wenxinAnsFor = item.wenxinAnsFor;
    if(item.touch && typeof item.touch === 'object') m.touch = item.touch;
    if(item.url) m.url = item.url;
    if(item.snow) m.snow = 1;
    if(item.pokeFmt) m.pokeFmt = item.pokeFmt;
    if(item.pokeTpl) m.pokeTpl = item.pokeTpl;
    if(item.viaPhone) m.viaPhone = 1;
    if(item.sticker) m.sticker = 1;
    if(item.big) m.big = 1;
    /* 联系人什么时候标星不在这里定：favorites.js 会按时间区间安排，
       过一阵（或 TA 事后翻聊天记录时）才写 taFav 亮星。 */
    if(!appendChatMessageFast(cid, m, ts)){
      const doc = readChatDocFor(cid) || {
        v: 1,
        profile: { id: cid, name: '联系人', me: '用户', status: 'yanio · 在线' },
        messages: [],
        meta: {}
      };
      doc.messages.push(m);
      if(!doc.meta) doc.meta = {};
      doc.meta.lastReplyAt = ts;
      writeChatDocFor(cid, doc);
    }
    if(el){
      el.dataset.mid = m.id;
      el.dataset.at = String(ts);
      el.dataset.yfReady = '1';
      if(el.classList && el.classList.contains('msg')) applyHr(el, m, cid);
    }
    dispatchChatPersisted(cid);
    return m;
  }

  /* 落一条拍一拍：系统话居中一行（与序字卡同口径），动作原文入库、刷新后还在。
     记录发送那一刻的格式与模板，之后改设置不会把已经拍出去的那句重新排版。 */
  function pushPokeMessage(from, action, fmt, tpl, viaPhone, sess){
    const s = sess && sess.cid ? sess : activeSession();
    const cid = s.cid;
    const active = isActiveCid(cid);
    const ts = Date.now();
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const f = fmts.indexOf(fmt) >= 0 ? fmt : 'std';
    const item = { kind: 'poke', text: String(action == null ? '' : action).trim(), pokeFmt: f, at: ts };
    if(viaPhone) item.viaPhone = 1;
    if(f === 'tpl' && tpl) item.pokeTpl = String(tpl).slice(0, 120);
    const stick = active && nearBottom();
    let line = null;
    if(active){
      dropEmpty();
      line = sysEl(pokeSayText(from, item.text, f, item.pokeTpl || '', cid), 'poke');
      if(viaPhone) addSysVia(line, from, item, cid);
      chat.insertBefore(line, typing);
    }
    recordMessage(from, item, line, ts, cid);
    if(active && stick) scrollBottom(true);
    return line;
  }

  /* ---------- 进页面时按存储渲染 ---------- */
  function dayStamp(ts){
    const d = new Date(ts);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function dayLabel(ts){
    const d = new Date(ts), n = new Date();
    const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    const diff = Math.round((b - a) / 86400000);
    if(diff <= 0) return '今天';
    if(diff === 1) return '昨天';
    if(diff === 2) return '前天';
    if(diff > 2 && diff < 7) return '周' + '日一二三四五六'.charAt(d.getDay());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function dayChip(ts){
    const el = document.createElement('div');
    el.className = 'date-chip';
    el.dataset.at = String(ts);
    el.textContent = dayLabel(ts) + ' ' + timeText(ts);
    return el;
  }
  function artPhoto(art){
    try {
      const p = window.parent && window.parent !== window && window.parent.Y;
      if(p && p.art && p.art.photo) return p.art.photo(art || 1);
    } catch(e) {}
    return '';
  }

  /* ---------- 存储记录 → 消息节点 ----------
     相机照片（cam-）和浏览器分享的网页卡（web-）都是聊天记录的一部分，
     统一按 at 时间渲染，不再各自「补在末尾」。 */
  function msgAt(m){ return Number(m && m.at) || 0; }
  function byAt(a, b){ return msgAt(a) - msgAt(b); }

  /* 旧消息没带 sticker 标记：图片源能在「字卡库 → 表情包」里找到，就按表情包渲染 */
  function isStickerImage(m, cid){
    if(!m) return false;
    if(m.sticker) return true;
    if(m.kind !== 'image') return false;
    const ref = String(m.img || m.src || '');
    if(!ref) return false;
    try {
      const M = window.Y && window.Y.materials;
      if(!M || !M.pool) return false;
      const id = matId(cid);
      const list = M.pool(id, 'import.表情包') || [];
      /* 字卡里可能是 mref:xxx，消息里可能被转存成 mref:yyy 或已解析的 dataURL，
         字符串全等经常对不上，就退化成普通图片（大图 + cover 裁一圈）。这里连媒体名一起比。 */
      const refName = /^mref:/.test(ref) ? ref.slice(5) : '';
      for(let i = 0; i < list.length; i++){
        const s = String((list[i] && list[i].src) || '');
        if(!s) continue;
        if(s === ref) return true;
        if(refName && /^mref:/.test(s) && s.slice(5) === refName) return true;
      }
    } catch(e) {}
    return false;
  }

  function imageEl(side, m, ts, lazy, cid){
    const fast = mediaSrcSync(m.img || m.src);
    const sticker = isStickerImage(m, cid);
    /* 表情包不懒加载：图还没加载时容器是 0×0，懒加载会一直不触发 */
    const el = makeMsg(side, { kind: 'image', src: fast, at: ts, lazy: lazy && !sticker, viaPhone: m.viaPhone, fwdVia: m.fwdVia, sticker: sticker, snow: m.snow, fwd: m.fwd }, cid);
    if(!fast){
      /* 大图在 IndexedDB：先留一条消息占位，取到地址再补；取不到也保留消息，不整条删掉 */
      camSrc(m).then(function(src){
        if(!el.isConnected || !src) return;
        const img = el.querySelector('img');
        if(img) img.src = src;
      });
    }
    return el;
  }

  function pokeLineEl(m, cid){
    const sys = sysEl(pokeSayText(m.from, m.text || '', m.pokeFmt || 'std', m.pokeTpl || '', cid), 'poke');
    if(m.viaPhone) addSysVia(sys, m.from, m, cid);
    const ts = msgAt(m) || Date.now();
    sys.dataset.mid = m.id;
    sys.dataset.at = String(ts);
    return sys;
  }

  /* 被信号挡下的消息在联系人视角里显示成占位气泡：不露出内容，
     点开可以查看是哪条消息；信号恢复后 hydrateChat / syncNewMessages 会换成真实消息。 */
  function blockedGhostEl(m, cid){
    const side = m.from === 'me' ? 'me' : 'ta';
    const ts = msgAt(m) || Date.now();
    const el = makeMsg(side, { kind: 'text', text: '消息未送达 · 点击查看', at: ts }, cid);
    el.classList.add('blocked-ghost');
    el.dataset.mid = m.id;
    el.dataset.at = String(ts);
    const receipt = el.querySelector('.receipt');
    if(receipt) receipt.textContent = '未送达';
    el.__yanioItem = m;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('title', '点击查看被挡下的消息');
    el.setAttribute('aria-label', '这条消息未送达，点击查看原消息');
    return el;
  }

  function msgEl(m, lazy, cid){
    const side = m.from === 'me' ? 'me' : 'ta';
    const ts = msgAt(m) || Date.now();
    /* 被信号阻挡拦下的消息：用户侧照常显示自己发出的；联系人手机里显示占位气泡 */
    if(POV && m.blocked) return blockedGhostEl(m, cid);
    if(m.kind === 'quiet'){
      const sys = sysEl(quietLineText(m), 'quiet');
      if(POV && quietIsBlock(m) && barrierActive(cid)){
        sys.classList.add('can-release');
        sys.setAttribute('role', 'button');
        sys.setAttribute('tabindex', '0');
        sys.setAttribute('title', '恢复信号');
        sys.setAttribute('aria-label', '恢复信号，让挡下的消息进来');
      }
      return sys;
    }
    if(m.kind === 'call'){
      const sys = sysEl(m.text || '通话', 'call');
      sys.dataset.mid = m.id || '';
      sys.dataset.at = String(ts);
      return sys;
    }
    if(m.kind === 'poke') return pokeLineEl(m, cid);
    if(m.kind === 'pic' || m.kind === 'image'){
      if(!m.img && !m.src){
        /* 只有素材编号的示例图（TA 手机里那些）；拿不到素材就不渲染空图 */
        const art = artPhoto(m.art);
        if(!art) return null;
        const el = makeMsg(side, { kind: 'image', src: '', at: ts, viaPhone: m.viaPhone, fwdVia: m.fwdVia, fwd: m.fwd }, cid);
        const fig = el.querySelector('.msg-pic');
        if(fig) fig.innerHTML = art;
        return el;
      }
      return imageEl(side, m, ts, lazy, cid);
    }
    if(m.kind === 'video'){
      /* 视频消息：封面 mref 异步补；点开播放层按 mref 取原文件 */
      const el = makeMsg(side, { kind: 'video', src: m.poster || '', dur: m.dur, at: ts, viaPhone: m.viaPhone, fwdVia: m.fwdVia, fwd: m.fwd }, cid);
      el.dataset.videoref = String(m.img || '');
      const img = el.querySelector('.msg-video img');
      const pref = String(m.poster || '');
      if(pref && pref.indexOf('mref:') === 0 && img && !img.getAttribute('src')){
        camSrc({ src: pref }).then(function(src){
          if(el.isConnected && img && src) img.src = src;
        });
      }
      return el;
    }
    const el = makeMsg(side, {
      kind: m.kind || 'text', text: m.text || '', dur: m.dur, audio: m.audio,
      quote: m.quote, kao: m.kao, card: m.card, packet: m.packet, gift: m.gift, url: m.url, big: m.big, at: ts,
      music: m.music, wenxin: m.wenxin, touch: m.touch, snow: m.snow,
      viaPhone: m.viaPhone, fwdVia: m.fwdVia, fwd: m.fwd, fwdCard: m.fwdCard
    }, cid);
    if(!POV && m.blocked && m.from === 'me'){
      const r = el.querySelector('.receipt');
      if(r) r.textContent = '未送达';
    }
    return el;
  }

  /* 撤回原文是否还在（我撤回时会清掉内容，只留占位） */
  function recallHasBody(m){
    if(!m) return false;
    if(m.kind === 'pic' || m.kind === 'image') return !!(m.img || m.src || m.art);
    if(m.kind === 'video') return !!m.img;
    if(m.kind === 'voice') return !!(m.dur || m.audio);
    if(m.kind === 'packet') return !!(m.packet && (Number(m.packet.amount) || m.packet.bless));
    if(m.kind === 'gift') return !!(String(m.text || '').trim() || (m.gift && m.gift.name));
    if(m.kind === 'music') return !!(String(m.text || '').trim() || (m.music && m.music.title));
    if(m.kind === 'wenxin') return !!(String(m.text || '').trim() || (m.wenxin && m.wenxin.qtext));
    if(m.kind === 'touch') return !!(String(m.text || '').trim() || (m.touch && ((m.touch.actions && m.touch.actions.length) || m.touch.note)));
    return !!(String(m.text || '').trim() || m.card || m.url || m.audio || m.quote || m.kao);
  }

  /* 存储里的撤回消息：按当前视角分「你 / 对方」——普通聊天 from:'me' 是我，
     查手机（联系人视角）里 from:'ta' 才是本机主人；只有对方撤回且原文还在时才能点开 */
  function recallLineEl(m){
    const mine = POV ? m.from === 'ta' : m.from === 'me';
    const sys = sysEl(mine ? '你撤回了一条消息' : '对方撤回了一条消息', 'recall');
    if(!mine && recallHasBody(m)){
      sys.classList.add('can-open');
      sys.setAttribute('role', 'button');
      sys.setAttribute('tabindex', '0');
      sys.setAttribute('title', '点击查看撤回的消息');
      sys.setAttribute('aria-label', '对方撤回了一条消息，点击查看');
      sys.__yanioItem = m;
    }
    const ts = msgAt(m) || Date.now();
    sys.dataset.mid = m.id;
    sys.dataset.at = String(ts);
    return sys;
  }

  function stampEl(el, m){
    const ts = msgAt(m) || Date.now();
    el.dataset.mid = m.id;
    el.dataset.at = String(ts);
    el.dataset.yfReady = '1';
    if(m.viaPhone){ el.dataset.viaPhone = '1'; addViaMark(el, m.from, m); }
    if(m.fwdVia){ el.dataset.fwdVia = m.fwdVia; addFwdVia(el, m.fwdVia); }
    el.classList.remove('enter');
    if(m.from === 'ta') applyHr(el, m, renderedCid || currentChatCid());
    return el;
  }

  /* ---------- 布局 / 同段合并 / 时间轴 ----------
     设置存在 yanio.chat.style.v1：layout=inline|stack，groupMin=合并窗口（0 关闭），
     timeline=日期胶囊显隐，tlStyle=pill|plain|line，timeFmt=hm|hms，msgGap=消息间距。 */
  function styleBody(){
    const layout = chatStyle.layout === 'stack' ? 'stack' : 'inline';
    const timeline = chatStyle.timeline !== false;
    const tlStyle = chatStyle.tlStyle === 'plain' || chatStyle.tlStyle === 'line' ? chatStyle.tlStyle : 'pill';
    const b = document.body;
    b.classList.toggle('layout-stack', layout === 'stack');
    b.classList.toggle('no-timeline', !timeline);
    b.classList.toggle('tl-plain', tlStyle === 'plain');
    b.classList.toggle('tl-line', tlStyle === 'line');
    const gap = cfgNum(chatStyle.msgGap, 19, 8, 34);
    document.documentElement.style.setProperty('--msg-gap', gap + 'px');
    document.documentElement.style.setProperty('--grp-gap', Math.max(3, Math.round(gap * 0.36)) + 'px');
  }

  /* 相邻、同侧、同一天、间隔在窗口内的两条消息算同一组。
     日期胶囊 / 系统话 / typing 会把 DOM 相邻关系断开，自然打断分组。 */
  function sameGroup(a, b){
    if(!a || !b) return false;
    if(a.nextElementSibling !== b) return false;
    if(a.classList.contains('right') !== b.classList.contains('right')) return false;
    const ta = Number(a.dataset.at) || 0;
    const tb = Number(b.dataset.at) || 0;
    if(!ta || !tb) return false;
    if(dayStamp(ta) !== dayStamp(tb)) return false;
    const win = cfgNum(chatStyle.groupMin, 5, 0, 60) * 60000;
    return win > 0 && tb - ta >= 0 && tb - ta <= win;
  }

  function applyGrouping(){
    const list = Array.prototype.slice.call(chat.querySelectorAll('article.msg[data-at]'))
      .filter(function(el){ return el.id !== 'typing'; });
    list.forEach(function(el){
      el.classList.remove('grp-first', 'grp-has-next', 'grp-cont', 'grp-last');
    });
    if(cfgNum(chatStyle.groupMin, 5, 0, 60) <= 0) return;
    list.forEach(function(el, i){
      const next = list[i + 1];
      const linked = sameGroup(el, next);
      if(i > 0 && sameGroup(list[i - 1], el)){
        el.classList.add('grp-cont');
        if(!linked) el.classList.add('grp-last');
      }else{
        el.classList.add('grp-first');
        if(linked) el.classList.add('grp-has-next');
      }
    });
  }

  function applyChatStyle(){
    chatStyle = readStyleCfg();
    styleBody();
    chat.querySelectorAll('article.msg .meta .mtime').forEach(function(el){
      const ts = Number(el.closest('article') && el.closest('article').dataset.at);
      if(ts) el.textContent = timeText(ts);
    });
    chat.querySelectorAll('.date-chip[data-at]').forEach(function(el){
      const ts = Number(el.dataset.at);
      if(ts) el.textContent = dayLabel(ts) + ' ' + timeText(ts);
    });
    applyGrouping();
  }
  window.YanioChatView = { applyStyle: applyChatStyle };

  /* ---------- 分页：首屏只铺最近一页，滚到顶再补更早的 ----------
     老聊天记录几百上千条时，整块 innerHTML 渲染会卡住手机；
     这里只保留「已加载区间」[loadFrom, end)，向上翻再一页一页补。 */
  const CHAT_PAGE = 40;
  let chatList = [];
  let loadFrom = 0;
  let loadingOlder = false;
  let lastTaAt = 0;
  let moreChip = null;
  /* 首屏定位还没落定时（脚本比布局跑得快，scrollTop 暂时是 0），
     滚到顶的自动翻页会误判成一口气加载全部；等布局稳定再开。 */
  let olderReady = false;
  let renderedCid = '';
  /* 切换联系人时只清理界面上的临时输入 / 引用 / 菜单；
     每个联系人的等待回复队列、字卡记忆、信号阻挡与「正在输入…」都各自保留，
     不会因为切走再切回来就中断或消失。 */
  function resetForContactSwitch(){
    try { closeChatMenu(); } catch(e) {}
    try { if(window.YanioMsgActions && YanioMsgActions.clearQuote) YanioMsgActions.clearQuote(); } catch(e) {}
    if(draftTimer){ clearTimeout(draftTimer); draftTimer = 0; }
    if(input) input.value = '';
  }

  function firstListNode(){
    let n = chat.firstChild;
    while(n && (n === moreChip || n.nodeType === 3)) n = n.nextSibling;
    return n || typing;
  }
  function dropMoreChip(){
    if(moreChip && moreChip.parentNode) moreChip.parentNode.removeChild(moreChip);
    moreChip = null;
  }
  function ensureMoreChip(){
    if(loadFrom <= 0){ dropMoreChip(); return; }
    if(moreChip && moreChip.isConnected) return;
    moreChip = document.createElement('button');
    moreChip.type = 'button';
    moreChip.className = 'chat-more';
    moreChip.textContent = '上滑加载更早消息';
    moreChip.addEventListener('click', function(){ loadOlder(); });
    chat.insertBefore(moreChip, chat.firstChild);
  }

  /* 按完整消息数组算日期分隔线：跨页拼接也不会重复或漏掉日期。
     topChip：已加载区间的第一天永远带一颗日期头，滚动到顶也知道这是哪天。 */
  function buildRange(from, to, refNode, topChip){
    let drawn = 0;
    for(let i = from; i < to; i++){
      const m = chatList[i];
      if(!m) continue;
      const el = m.recalled ? recallLineEl(m) : msgEl(m, true, renderedCid);
      if(!el) continue;
      const ts = msgAt(m) || Date.now();
      const prev = chatList[i - 1];
      if((topChip && i === from) || !prev || dayStamp(ts) !== dayStamp(msgAt(prev) || 0)){
        chat.insertBefore(dayChip(ts), refNode);
      }
      /* 历史消息 / 系统话直接落定，不再逐条播放入场动画 */
      el.classList.add('no-anim');
      if(!m.recalled){
        stampEl(el, m);
        if(m.from === 'me' && lastTaAt && ts < lastTaAt){
          const r = el.querySelector('.receipt');
          if(r) r.textContent = '已读';
        }
      }
      chat.insertBefore(el, refNode);
      drawn++;
    }
    return drawn;
  }

  function loadOlder(){
    if(loadingOlder || loadFrom <= 0) return;
    loadingOlder = true;
    const prevTop = chat.scrollTop;
    const prevH = chat.scrollHeight;
    const next = Math.max(0, loadFrom - CHAT_PAGE);
    const ref = firstListNode();
    /* 补进来的第一天和原来顶部那天是同一天：把旧日期头收掉，只留新的 */
    let oldChip = null;
    if(ref && ref.classList && ref.classList.contains('date-chip') &&
       dayStamp(msgAt(chatList[loadFrom]) || 0) === dayStamp(msgAt(chatList[next]) || 0)){
      oldChip = ref;
    }
    buildRange(next, loadFrom, ref, true);
    if(oldChip && oldChip.parentNode) oldChip.parentNode.removeChild(oldChip);
    loadFrom = next;
    if(loadFrom <= 0) dropMoreChip();
    /* 补在上面的内容不能把视野顶走：把新增高度补进 scrollTop */
    chat.scrollTop = prevTop + (chat.scrollHeight - prevH);
    loadingOlder = false;
  }

  /* 待回复 job 持久化：刷新 / 重载聊天 iframe 后，未开始吐出的自动回复仍接着回。
     job 存在聊天文档 meta.replyJobs，完成或发现已吐出过 TA 消息后清掉，避免重复。 */
  function updateReplyJobsMeta(cid, mutate) {
    cid = String(cid || '');
    if(!cid) return false;
    let ok = false;
    try {
      ok = patchChatMetaFast(cid, function(meta){
        const arr = Array.isArray(meta.replyJobs) ? meta.replyJobs.slice() : [];
        const next = mutate(arr, meta);
        if(next === false) return false;
        if(Array.isArray(next)) {
          if(next.length) meta.replyJobs = next;
          else delete meta.replyJobs;
        }
        return true;
      });
    } catch(e) { ok = false; }
    if(ok) return true;
    try {
      const doc = readChatDocFor(cid);
      if(!doc) return false;
      if(!doc.meta || typeof doc.meta !== 'object') doc.meta = {};
      const arr = Array.isArray(doc.meta.replyJobs) ? doc.meta.replyJobs.slice() : [];
      const next = mutate(arr, doc.meta);
      if(next === false) return false;
      if(Array.isArray(next)) {
        if(next.length) doc.meta.replyJobs = next;
        else delete doc.meta.replyJobs;
      }
      return writeChatDocFor(cid, doc);
    } catch(e) { return false; }
  }
  function persistReplyJob(cid, job) {
    if(POV || PREVIEW || !cid || !job || !job.id) return;
    const snap = {
      id: String(job.id), type: String(job.type || 'text').slice(0, 12),
      text: String(job.text == null ? '' : job.text).slice(0, 1000),
      seq: Number(job.seq) || 0, mid: String(job.mid || '').slice(0, 80),
      at: Number(job.at) || Date.now(), enqueuedAt: Number(job.enqueuedAt) || Number(job.at) || Date.now()
    };
    if (Array.isArray(job.items) && job.items.length) {
      try { snap.items = JSON.parse(JSON.stringify(job.items)).slice(0, 12); snap.done = Math.max(0, Math.floor(Number(job.done) || 0)); } catch(e) {}
    }
    if (job.wenxin && typeof job.wenxin === 'object') {
      try { snap.wenxin = JSON.parse(JSON.stringify(job.wenxin)); } catch(e) {}
    }
    updateReplyJobsMeta(cid, function(arr){
      const out = arr.filter(function(x){ return x && x.id !== snap.id; });
      out.push(snap);
      return out.slice(-8);
    });
  }
  function removeReplyJob(cid, jobId) {
    if(POV || PREVIEW || !cid || !jobId) return;
    updateReplyJobsMeta(cid, function(arr){
      const out = arr.filter(function(x){ return x && x.id !== jobId; });
      return out.length === arr.length ? false : out;
    });
  }
  function resumePendingReplies(cid) {
    if(POV || PREVIEW || !cid || appOffChat()) return;
    const doc = readChatDocFor(cid);
    const jobs = doc && doc.meta && Array.isArray(doc.meta.replyJobs) ? doc.meta.replyJobs.slice() : [];
    if(!jobs.length) return;
    const s = sessionFor(cid);
    if(!s.seenJobs) s.seenJobs = {};
    const msgs = Array.isArray(doc.messages) ? doc.messages : [];
    const keep = [];
    let queued = false;
    jobs.forEach(function(job){
      if(!job || !job.id) return;
      const enq = Number(job.enqueuedAt) || Number(job.at) || 0;
      const hasPlan = Array.isArray(job.items) && job.items.length > 0;
      const done = Math.max(0, Math.min(hasPlan ? job.items.length : 0, Math.floor(Number(job.done) || 0)));
      if(hasPlan){
        if(done >= job.items.length) return;
      } else if(job.type === 'wenxin' && job.mid){
        let delivered = false;
        for(let i = 0; i < msgs.length; i++){
          const m = msgs[i];
          if(m && m.from === 'ta' && m.wenxinAnsFor === job.mid){ delivered = true; break; }
        }
        if(delivered) return;
      } else {
        let delivered = false;
        if(enq > 0){
          for(let i = 0; i < msgs.length; i++){
            const m = msgs[i];
            if(m && m.from === 'ta' && !m.viaPhone && (Number(m.at) || 0) > enq){ delivered = true; break; }
          }
        }
        if(delivered) return;
      }
      keep.push(job);
      if(s.seenJobs[job.id]) return;
      s.seenJobs[job.id] = 1;
      const qjob = {
        id: job.id, type: job.type || 'text', text: String(job.text == null ? '' : job.text),
        seq: Number(job.seq) || 0, mid: String(job.mid || ''),
        at: Number(job.at) || Date.now(), enqueuedAt: enq || Date.now()
      };
      if(hasPlan){ qjob.items = job.items; qjob.done = done; }
      if(job.wenxin && typeof job.wenxin === 'object') qjob.wenxin = job.wenxin;
      s.queue.push(qjob);
      queued = true;
    });
    if(keep.length !== jobs.length) {
      updateReplyJobsMeta(cid, function(arr){
        const ids = {};
        keep.forEach(function(j){ ids[j.id] = 1; });
        return arr.filter(function(j){ return j && ids[j.id]; });
      });
    }
    if(queued && !s.draining) drainQueue(s);
  }

  /* 进页面：存储里有记录就按记录分页渲染（含相机照片、网页卡）。
     没有记录（含首次访问和清空过）一律显示空状态。 */
  function hydrateChat(){
    /* 触发共享层的一次性示例残留清理（readChatDoc 直读 localStorage，不走 S.chat）；
       老访客存储里已经写进去的示例对话在这里被清掉 */
    try { const ps = parentStore(); if(ps && ps.chat) ps.chat(); } catch(e) {}
    const preDoc = readChatDoc();
    const nextCid = String((preDoc && preDoc.profile && preDoc.profile.id) || '');
    const switchedContact = !!(renderedCid && nextCid && renderedCid !== nextCid);
    const firstHydrate = !renderedCid;
    if(switchedContact) resetForContactSwitch();
    renderedCid = nextCid;
    const sess = sessionFor(nextCid);
    sess.barrierHeld = false;
    if(!POV && preDoc && Array.isArray(preDoc.messages)){
      for(let i = 0; i < preDoc.messages.length; i++){
        if(preDoc.messages[i] && preDoc.messages[i].blocked){ sess.barrierHeld = true; break; }
      }
    }
    const doc = pruneBarrierDoc(preDoc);
    /* 恢复这个联系人自己的输入草稿（仅首屏 / 切换联系人时恢复，避免覆盖正在输入的内容） */
    if(!POV && input && (switchedContact || firstHydrate)){
      const draft = doc && doc.meta && typeof doc.meta.draft === 'string' ? doc.meta.draft : '';
      if(input.value !== draft) input.value = draft;
    }
    chatList = doc && Array.isArray(doc.messages)
      ? doc.messages.filter(function(m){ return m && m.id; }).sort(byAt)
      : [];
    lastTaAt = 0;
    chatList.forEach(function(m){
      if(m.from !== 'ta') return;
      const t = msgAt(m);
      if(t > lastTaAt) lastTaAt = t;
    });
    [...chat.childNodes].forEach(function(ch){ if(ch !== typing) ch.remove(); });
    dropMoreChip();
    if(!chatList.length){
      /* 首次访问也是空状态：不再有任何预置的示例消息 */
      showChatEmpty();
      syncTypingUi();
      markChatHydrated();
      resumePendingReplies(nextCid);
      return;
    }
    loadFrom = Math.max(0, chatList.length - CHAT_PAGE);
    ensureMoreChip();
    const drawn = buildRange(loadFrom, chatList.length, typing, true);
    /* 记录在、但一条都画不出来（素材丢了之类）：别留一片空白 */
    if(!drawn) showChatEmpty();
    chat.scrollTop = chat.scrollHeight;
    olderReady = false;
    setTimeout(function(){ olderReady = true; }, 420);
    syncTypingUi();
    markChatHydrated();
    scheduleBarrier(nextCid);
    deliverHeldIfAny(nextCid);
    resumePendingReplies(nextCid);
  }
  /* 首屏铺好 / 空状态铺好都通知父页：父页不用只靠 load + 轮询窗口判断聊天是否可打开，
     慢设备上初始化超过轮询窗口时也能自动收掉「没能打开」层并按需掀开。 */
  function markChatHydrated(){
    if(window.YanioChat) window.YanioChat.hydrated = true;
    /* 样式没真正生效就绝不亮正文 / 不向父页报就绪：这里是 yanio-chat-ready 的第二道门，
       必须与三入口 __yanioStylesOk 同源，避免切联系人重绘时绕过样式门禁露出裸 HTML。 */
    try { if(window.__yanioStylesOk && !window.__yanioStylesOk()) return; } catch(e) { return; }
    /* 首屏铺好且延迟脚本也全部就绪后亮出页面（views/chat 头部 boot-guard 在就绪前藏正文） */
    try { if(window.__yanioChatScriptsDone) document.documentElement.classList.add('yanio-chat-ready'); } catch(e) {}
    /* 预热时聊天页停在桌面后面（yanio-view-idle）：首屏铺完后立刻释放可重建缓存，降低 iOS 常驻内存 */
    try { if(document.documentElement.classList.contains('yanio-view-idle')) releaseIdleCaches(); } catch(e) {}
    try {
      if(window.parent && window.parent !== window){
        window.parent.postMessage({ type: 'yanio:view-ready', kind: 'chat' }, '*');
      }
    } catch(e) {}
  }
  function releaseIdleCaches(){
    try {
      if(window.Y && Y.store){
        if(typeof Y.store.dropChatCache === 'function') Y.store.dropChatCache();
        if(Y.store.media && typeof Y.store.media.releaseMemory === 'function') Y.store.media.releaseMemory();
      }
    } catch(err) {}
  }
  function runHydrate(){
    try { hydrateChat(); }
    catch(e) {
      try { console.error('[yanio] 聊天首屏渲染失败', e); } catch(e2) {}
      try { if(!chat.childNodes.length) showChatEmpty(); } catch(e2) {}
      markChatHydrated();
    }
  }
  applyChatStyle();
  /* 等聊天记录的 IndexedDB 兜底读回再铺首屏：localStorage 满时最新记录只在 IDB 里，
     直接同步读 localStorage 会拿到旧存档（看起来像今天聊的都没了）。 */
  (function bootHydrate(){
    const cs = window.Y && window.Y.chatStore;
    if(cs && cs.ready && typeof cs.ready.then === 'function') cs.ready.then(runHydrate, runHydrate);
    else runHydrate();
  })();

  /* 新消息、撤回、补历史都会改动 #chat 的子节点：rAF 去抖后重排分组 */
  if(window.MutationObserver){
    let grpRaf = 0;
    new MutationObserver(function(){
      if(grpRaf) return;
      grpRaf = requestAnimationFrame(function(){
        grpRaf = 0;
        applyGrouping();
      });
    }).observe(chat, { childList: true });
  }
  /* 设置页 / 父页写入外观后（同页走事件，跨页走 storage）立即生效 */
  document.addEventListener('yanio-chat-style', applyChatStyle);
  window.addEventListener('storage', function(e){
    if(e && e.key === STYLE_KEY) applyChatStyle();
    else if(e && e.key === CHAT_KEY){
      try {
        var d = JSON.parse(e.newValue || 'null');
        var cid = d && d.profile && d.profile.id ? String(d.profile.id) : '';
        if(cid && cid !== styleCid) applyChatStyle();
      } catch(err) {}
    }
  });
  /* 回复设置 → 聊天框 → 心跳显示 开关后，已渲染的聊天记录立即增删心跳 */
  function onChatPermChanged(){
    try { refreshChatHearts(); } catch(e) {}
  }
  document.addEventListener('yanio:chatperm', onChatPermChanged);
  window.addEventListener('storage', function(e){
    if(e && e.key === 'yanio.chatperm.v1') onChatPermChanged();
  });
  window.addEventListener('yanio:contact-switched', function(){
    try {
      var d = readChatDoc();
      var cid = String((d && d.profile && d.profile.id) || '');
      if(!cid || cid !== styleCid) applyChatStyle();
    } catch(e) { try { applyChatStyle(); } catch(e2) {} }
  });
  /* favorites.js 等后续脚本会给示例消息补 data-at，等这一轮脚本跑完再排一次 */
  setTimeout(applyChatStyle, 0);

  moreBtn.addEventListener('click', function(e){
    if(PREVIEW) return;
    e.stopPropagation();
    closeChatMenu();
    document.dispatchEvent(new CustomEvent('yanio-chat-settings'));
  });
  chatMenu.addEventListener('click', function(e){
    if(PREVIEW) return;
    const b = e.target.closest('[data-chat-act]');
    if(!b) return;
    if(b.dataset.chatAct === 'clear'){
      window.Y.util.confirm('清空聊天', '清空聊天？聊天内容会一起清掉。', '清空').then(function(ok){
        if(ok) clearChat();
      });
    }
  });
  document.addEventListener('click', function(e){
    if(chatMenu.hidden) return;
    if(e.target.closest('#chatMenu') || e.target.closest('#moreBtn')) return;
    closeChatMenu();
  });
  /* 「清空聊天」剩下的空状态由 hydrateChat 判断：存储里还有消息就不再抹掉 */

  /* ---------- 别处刚写进 yanio.chat.v1 的消息 ----------
     桌面「相机 → 发送给 TA」（id 以 cam- 开头）、「浏览器 → 发给 TA」（id 以 web- 开头）
     都是直接写存储的；聊天页开着时靠 storage 事件补进来，并插回它自己的时间位置。 */
  function camStore(){
    return parentStore();
  }
  /* mref 存在 IndexedDB：桌面没 boot 也能用 getRaw 直接读出来 */
  function camSrc(m){
    var ref = m.img || m.src || '';
    var st = camStore();
    if(!st || !st.media) return Promise.resolve(/^mref:/.test(ref) ? '' : ref);
    var direct = '';
    try { direct = st.media.src(ref) || ''; } catch(e) {}
    if(direct) return Promise.resolve(direct);
    if(st.media.isRef(ref) && st.media.getRaw){
      return st.media.getRaw(st.media.nameFrom(ref)).then(function(v){ return v || ''; }, function(){ return ''; });
    }
    return Promise.resolve('');
  }
  function isDrawn(mid){
    if(!mid) return true;
    var items = chat.querySelectorAll('article.msg[data-mid], .sys-line.poke[data-mid], .sys-line.recall[data-mid], .sys-line.quiet[data-mid], .sys-line.call[data-mid]');
    for(var i = 0; i < items.length; i++){
      if(items[i].dataset.mid === mid) return true;
    }
    return false;
  }
  function insertByTime(el, ts){
    var at = Number(ts) || Date.now();
    var items = chat.querySelectorAll('article.msg[data-at], .sys-line.status-note[data-at], .sys-line.call[data-at]');
    for(var i = 0; i < items.length; i++){
      var t = Number(items[i].dataset.at);
      if(t && t > at){ chat.insertBefore(el, items[i]); return; }
    }
    chat.insertBefore(el, typing);
  }
  function syncNewMessages(){
    var doc = readChatDoc();
    if(!doc) return;
    if(String((doc.profile && doc.profile.id) || '') !== renderedCid){
      try { hydrateChat(); } catch(e) {}
      return;
    }
    var docCid = String((doc.profile && doc.profile.id) || renderedCid || '');
    if(!POV && sessionFor(docCid).barrierHeld && !(doc.meta && doc.meta.block && barrierUntil(doc.meta.block) > Date.now())) deliverHeldIfAny(docCid);
    var stick = nearBottom();
    var added = false;
    var all = doc.messages.filter(function(m){ return m && m.id; }).sort(byAt);
    /* 联系人手机视角：刚被信号阻挡拦下的消息换成占位气泡；已经恢复的消息换回真实消息；
       信号恢复后事件条不再可点 */
    if(POV){
      var blockedIds = {};
      var byId = {};
      all.forEach(function(m){
        if(!m || !m.id) return;
        byId[m.id] = m;
        if(m.blocked) blockedIds[m.id] = 1;
      });
      /* 新被挡下的真实消息先收掉，下面会按 blocked 重新补成占位气泡 */
      Array.prototype.slice.call(chat.querySelectorAll('article.msg[data-mid]:not(.blocked-ghost)')).forEach(function(el){
        if(blockedIds[el.dataset.mid] && el.parentNode) el.parentNode.removeChild(el);
      });
      /* 已经恢复信号 / 消息被删的占位气泡收掉，下面按真实消息补回来 */
      Array.prototype.slice.call(chat.querySelectorAll('article.msg.blocked-ghost[data-mid]')).forEach(function(el){
        var bm = byId[el.dataset.mid];
        if((!bm || !bm.blocked) && el.parentNode) el.parentNode.removeChild(el);
      });
      if(!(doc.meta && doc.meta.block && barrierUntil(doc.meta.block) > Date.now())){
        Array.prototype.slice.call(chat.querySelectorAll('.sys-line.quiet.can-release')).forEach(function(el){
          el.classList.remove('can-release');
          el.removeAttribute('role');
          el.removeAttribute('tabindex');
          el.removeAttribute('title');
          el.removeAttribute('aria-label');
        });
      }
    }
    /* 另一侧撤回后同步过来：已画出的气泡要换成撤回系统话（查手机里联系人自己撤回的按本机视角显示） */
    Array.prototype.slice.call(chat.querySelectorAll('article.msg[data-mid]')).forEach(function(el){
      var id = el.dataset.mid;
      if(!id) return;
      var rm = null;
      for(var i = 0; i < all.length; i++){
        if(all[i].id === id){ rm = all[i]; break; }
      }
      if(!rm || !rm.recalled) return;
      var rl = recallLineEl(rm);
      if(!rl || !el.parentNode) return;
      rl.classList.add('no-anim');
      el.parentNode.replaceChild(rl, el);
    });
    /* 先一次性收齐已画出的消息 id：以前每条消息都 isDrawn() 调一次 querySelectorAll，
       存档几百条时一次同步要扫几百遍整棵 DOM，后台来一条消息就能把其它页面卡住 */
    var drawnIds = Object.create(null);
    Array.prototype.forEach.call(chat.querySelectorAll('article.msg[data-mid], .sys-line.poke[data-mid], .sys-line.recall[data-mid], .sys-line.quiet[data-mid], .sys-line.call[data-mid]'), function(el){
      var id = el.dataset.mid;
      if(id) drawnIds[id] = 1;
    });
    /* 当前已加载区间的第一条：比它更早的消息属于「上滑加载更早消息」的旧页，
       不能因为一次 storage / 广播同步就被补进 DOM，否则时间轴里会突然冒出旧消息 */
    var anchor = (chatList && loadFrom < chatList.length) ? chatList[loadFrom] : null;
    var anchorId = anchor ? anchor.id : '';
    var anchorAt = anchor ? msgAt(anchor) : 0;
    all.forEach(function(m){
      if(drawnIds[m.id]) return;
      var t = msgAt(m);
      if(loadFrom > 0 && anchorAt && t < anchorAt) return;
      var el = m.recalled ? recallLineEl(m) : msgEl(m, false, renderedCid);
      if(!el) return;
      dropEmpty();
      if(m.recalled) el.classList.add('no-anim');
      else stampEl(el, m);
      insertByTime(el, t);
      drawnIds[m.id] = 1;
      added = true;
    });
    /* 同步 chatList 并保持已加载区间锚在同一条消息上，后续 loadOlder 不重不漏 */
    if(chatList && chatList.length){
      var nextFrom = loadFrom;
      if(anchorId){
        for(var i = 0; i < all.length; i++){
          if(all[i].id === anchorId){ nextFrom = i; break; }
        }
      }else if(loadFrom > 0){
        nextFrom = all.length === chatList.length ? 0 : Math.max(0, all.length - (chatList.length - loadFrom));
      }
      chatList = all;
      loadFrom = Math.max(0, Math.min(nextFrom, chatList.length));
      if(loadFrom > 0) ensureMoreChip(); else dropMoreChip();
    }else{
      chatList = all;
      loadFrom = Math.max(0, chatList.length - CHAT_PAGE);
      if(loadFrom > 0) ensureMoreChip();
    }
    if(added && stick) scrollBottom(false);
  }
  /* 联系人手机视角：点信号阻挡事件条，恢复信号让挡下的消息进来 */
  chat.addEventListener('click', function(e){
    if(!POV) return;
    const rel = e.target.closest && e.target.closest('.sys-line.quiet.can-release');
    if(!rel) return;
    e.preventDefault();
    releaseBarrier();
  });
  /* 桌面把聊天 iframe 藏在后面预热时：新消息先记一笔，掀开时一次性同步，
     不在后台每来一条消息就扫一遍聊天 DOM */
  var pendingSync = false;
  function parentViewHidden(){
    try {
      var fe = window.frameElement;
      if(!fe || fe.id !== 'chat-frame') return false;
      var vc = window.parent.document.getElementById('view-chat');
      return !!(vc && vc.hidden);
    } catch(e) { return false; }
  }
  window.addEventListener('storage', function(e){
    if(e.key !== CHAT_KEY) return;
    if(parentViewHidden()){ pendingSync = true; return; }
    syncNewMessages();
  });
  window.addEventListener('yanio:contact-switched', function(){
    try {
      var d0 = readChatDoc();
      var nextCid = String((d0 && d0.profile && d0.profile.id) || '');
      /* 切联系人时 CHAT_KEY 的 storage 回调可能已经先 hydrate 过一次（避免重复整页重绘） */
      if(!nextCid || nextCid !== renderedCid) hydrateChat();
    } catch(e) { try { hydrateChat(); } catch(e2) {} }
    var pn = document.querySelector('.peer-name');
    if(pn){
      try {
        var d = readChatDoc();
        var nm = (window.Y && Y.contacts && Y.contacts.contactName ? Y.contacts.contactName() : '') || (d && d.profile && d.profile.name) || '';
        if(nm) pn.textContent = nm;
      } catch(e) {}
    }
  });

  /* ---------- 初始定位 ---------- */
  /* 从桌面重新掀开聊天时回到底部，新分享的网页卡不会停在输入框后面 */
  window.addEventListener('message', function(e){
    if(e && e.data && e.data.type === 'yanio:chat-sync'){
      var doChatSync = function(){
        if(parentViewHidden()) pendingSync = true;
        else { try { syncNewMessages(); } catch(err) {} }
      };
      doChatSync();
      setTimeout(doChatSync, 90);
      return;
    }
    if(e && e.data === 'yanio:shown'){
      if(pendingSync){
        pendingSync = false;
        try { syncNewMessages(); } catch(err) {}
      }
      applyTypingPhase();
      setTimeout(function(){ scrollBottom(false); applyTypingPhase(); }, 30);
      return;
    }
    if(e && e.data && e.data.type === 'yanio:idle'){
      if(e.data.idle) releaseIdleCaches();
      return;
    }
    if(e && e.data === 'yanio:hidden'){
      stopVoicePlay();
      if(recording) finishRecord(true);
      releaseMic();
      releaseIdleCaches();
    }
  });
  function initScroll(){
    chat.scrollTop = chat.scrollHeight;
  }
  requestAnimationFrame(initScroll);
  window.addEventListener('load', initScroll);
  setTimeout(initScroll, 300);

  /* ---------- 聊天记录搜索 + 日期折叠（RecordKit） ---------- */
  (function initChatRecordTools(){
    if(!RK || !RK.groupsHtml) return;
    function escS(v){
      var U = window.Y && window.Y.util;
      if(U && typeof U.esc === 'function') return U.esc(v == null ? '' : v);
      return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){
        return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
      });
    }
    function msgPreviewText(m){
      if(!m) return '';
      var k = String(m.kind || '');
      var pre = '';
      if(k === 'packet'){
        var qpk = m.packet || {};
        return '[红包] ' + String(qpk.bless || '恭喜发财，大吉大利') + (qpk.opened ? '（已领取）' : '');
      }
      if(k === 'poke') pre = '[拍一拍] ';
      else if(k === 'image' || k === 'pic' || k === 'gif') pre = '[图片] ';
      else if(k === 'sticker') pre = '[表情] ';
      else if(k === 'voice') pre = '[语音] ';
      else if(k === 'card') pre = '[字卡] ';
      else if(k === 'link') pre = '[网页] ';
      var txt = String(m.text || '');
      if(k === 'card' && m.card && m.card.quote) txt += ' ' + String(m.card.quote);
      if(m.quote && m.quote.text) txt += ' 引用：' + String(m.quote.text);
      return (pre + txt).trim() || '[消息]';
    }
    function isMineSearch(m){ return POV ? m.from === 'ta' : m.from === 'me'; }
    function fieldsOf(m){
      var t = msgAt(m);
      var who = isMineSearch(m) ? '我 我发的 发送' : 'TA 联系人 对方 对方发的 收到';
      var kind = String(m.kind || 'text');
      var kindWords = kind === 'poke' ? '拍一拍' : /^(image|pic|gif)$/.test(kind) ? '图片' : kind === 'video' ? '视频' : kind === 'sticker' ? '表情包 表情' : kind === 'voice' ? '语音' : kind === 'packet' ? '红包' : kind === 'card' ? '字卡' : kind === 'link' ? '网页卡 链接' : '文字';
      var fav = (m.fav || m.taFav || m.taSelfFav) ? '收藏 星标' : '';
      return [msgPreviewText(m), who, kindWords, fav, dayLabel(t), timeText(t), RK.dayLabel ? RK.dayLabel(t) : ''];
    }
    var state = RK.createState();
    var scope = 'all';
    var built = false, sheet = null;
    var SCOPES = [
      ['all', '全部'], ['mine', '我发的'], ['ta', 'TA 发的'], ['pic', '图片/表情'],
      ['fav', '收藏'], ['sys', '拍一拍/系统']
    ];
    function baseList(){
      var arr = (chatList || []).slice();
      if(scope === 'mine') arr = arr.filter(function(m){ return m && isMineSearch(m); });
      else if(scope === 'ta') arr = arr.filter(function(m){ return m && !isMineSearch(m); });
      else if(scope === 'pic') arr = arr.filter(function(m){ return m && /^(image|pic|gif|sticker|voice|video)$/.test(String(m.kind || '')); });
      else if(scope === 'fav') arr = arr.filter(function(m){ return m && (m.fav || m.taFav || m.taSelfFav); });
      else if(scope === 'sys') arr = arr.filter(function(m){
        return m && (m.from === 'sys' || m.from === 'system' || m.kind === 'sys' || m.kind === 'poke' || m.recalled || m.sys);
      });
      return arr;
    }
    function filteredList(){
      return RK.filter(baseList(), {
        state: state,
        ts: function(m){ return msgAt(m); },
        fields: fieldsOf
      }).list;
    }
    function listHtml(){
      var list = filteredList().slice().sort(function(a, b){ return msgAt(b) - msgAt(a); });
      if(!list.length){
        return '<div class="rk-empty">' + ((chatList && chatList.length) ? (RK.stateHasFilter(state) || scope !== 'all' ? '没有找到匹配的消息。' : '还没有聊天记录。') : '还没有聊天记录。') + '</div>';
      }
      var parsed = RK.parseQuery(state.query);
      var shown = list.slice(0, 200);
      var groups = RK.groups(shown, { ts: function(m){ return msgAt(m); }, state: state, sort: false });
      var html = RK.groupsHtml(groups, {
        state: state,
        dayItemsClass: 'chat-search-items',
        renderItem: function(m){
          var t = msgAt(m);
          var mine = isMineSearch(m);
          var who = mine ? '我' : 'TA';
          var snip = msgPreviewText(m);
          if(snip.length > 200) snip = snip.slice(0, 200) + '…';
          var text = parsed ? RK.highlight(snip, parsed) : escS(snip);
          return '<button type="button" class="chat-search-item" data-chat-hit="' + escS(m.id) + '">' +
            '<span class="chat-search-meta"><i class="' + (mine ? 'me' : 'ta') + '">' + who + '</i><span>' + escS(dayLabel(t) + ' ' + timeText(t)) + '</span></span>' +
            '<span class="chat-search-text">' + text + '</span>' +
          '</button>';
        }
      });
      if(list.length > 200){
        html += '<p class="chat-search-note">只显示前 200 条，共 ' + list.length + ' 条匹配；再加关键词可以缩小范围。</p>';
      }
      return html;
    }
    function updateScopes(){
      if(!sheet) return;
      sheet.querySelectorAll('[data-chat-scope]').forEach(function(b){
        b.classList.toggle('on', b.dataset.chatScope === scope);
      });
    }
    function refreshSearch(){
      if(!sheet) return;
      var box = sheet.querySelector('#chatSearchList');
      if(box) box.innerHTML = listHtml();
      var cnt = sheet.querySelector('[data-rk-count]');
      if(cnt){
        var list = filteredList();
        cnt.textContent = RK.countText(list.length, (chatList || []).length, RK.stateHasFilter(state) || scope !== 'all');
      }
    }
    function ensureSheet(){
      if(built) return;
      built = true;
      sheet = document.createElement('section');
      sheet.className = 'chat-search';
      sheet.id = 'chatSearchSheet';
      sheet.hidden = true;
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', '搜索聊天记录');
      sheet.innerHTML =
        '<header class="chat-search-head">' +
          '<button type="button" class="chat-search-back" data-chat-search-close aria-label="关闭搜索">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>' +
          '</button>' +
          '<b>搜索聊天记录</b>' +
        '</header>' +
        '<div class="chat-search-body">' +
          '<label class="chat-search-field">' +
            '<svg class="chat-search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg>' +
            '<input class="chat-search-q" id="chat-search-q" data-rk-q type="search" autocomplete="off" spellcheck="false" placeholder="搜消息、发送人、类型或日期…" aria-label="搜索聊天记录" value="' + escS(state.query || '') + '">' +
            '<button type="button" class="chat-search-clear" data-rk-clear aria-label="清除搜索"' + (String(state.query || '') ? '' : ' hidden') + '>×</button>' +
          '</label>' +
          '<div class="chat-search-tools">' +
            '<span class="chat-search-count" data-rk-count></span>' +
            '<span class="chat-search-fold">' +
              '<button type="button" data-rk-openall>展开全部</button>' +
              '<button type="button" data-rk-closeall>收起全部</button>' +
            '</span>' +
            '<span class="chat-search-dates">' +
              '<label><i>从</i><input type="date" data-rk-from aria-label="开始日期" value="' + escS(state.from || '') + '"></label>' +
              '<label><i>到</i><input type="date" data-rk-to aria-label="结束日期" value="' + escS(state.to || '') + '"></label>' +
              '<button type="button" class="chat-search-reset" data-rk-reset>重置筛选</button>' +
            '</span>' +
          '</div>' +
          '<div class="chat-search-scopes" role="group" aria-label="搜索范围">' +
            SCOPES.map(function(s){ return '<button type="button" data-chat-scope="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
          '</div>' +
          '<div id="chatSearchList" class="chat-search-list"></div>' +
        '</div>';
      document.body.appendChild(sheet);
      RK.bind(sheet, { state: state, onChange: refreshSearch });
      sheet.addEventListener('click', function(e){
        if(e.target.closest('[data-chat-search-close]')){ closeSearch(); return; }
        var sc = e.target.closest('[data-chat-scope]');
        if(sc){ scope = sc.dataset.chatScope || 'all'; updateScopes(); refreshSearch(); return; }
        var hit = e.target.closest('[data-chat-hit]');
        if(hit){ jumpToMessage(hit.dataset.chatHit); }
      });
    }
    function openSearch(){
      ensureSheet();
      updateScopes();
      refreshSearch();
      sheet.hidden = false;
      setTimeout(function(){
        var inp = sheet && sheet.querySelector('[data-rk-q]');
        if(inp){ try{ inp.focus(); }catch(e){} }
      }, 30);
    }
    function closeSearch(){
      if(sheet) sheet.hidden = true;
    }
    function findMid(mid){
      var nodes = chat.querySelectorAll('[data-mid]');
      for(var i = 0; i < nodes.length; i++) if(nodes[i].dataset.mid === mid) return nodes[i];
      return null;
    }
    function expandHiddenAncestor(el){
      if(!el || !el.hidden) return;
      var p = el.previousElementSibling;
      while(p){
        if(p.classList && p.classList.contains('date-chip') && p.classList.contains('is-folded')){
          dayFoldToggle(p);
          break;
        }
        p = p.previousElementSibling;
      }
    }
    function jumpToMessage(mid){
      var idx = -1;
      for(var i = 0; i < chatList.length; i++){ if(chatList[i] && chatList[i].id === mid){ idx = i; break; } }
      if(idx < 0) return;
      closeSearch();
      var el = findMid(mid);
      var guard = 0;
      while(!el && idx < loadFrom && loadFrom > 0 && guard++ < 150){
        loadOlder();
        el = findMid(mid);
      }
      if(!el) return;
      expandHiddenAncestor(el);
      try { el.scrollIntoView({ block: 'center' }); } catch(e){}
      el.classList.add('rk-jump-hit');
      setTimeout(function(){ try{ el.classList.remove('rk-jump-hit'); }catch(e){} }, 1600);
    }
    function dayFoldToggle(chip){
      var wasFolded = chip.classList.contains('is-folded');
      if(!wasFolded){
        if(!chip.dataset.orig) chip.dataset.orig = chip.textContent;
      }
      var n = chip.nextSibling, count = 0;
      while(n && n !== typing && n !== moreChip){
        if(n.nodeType === 1){
          if(n.classList && n.classList.contains('date-chip')) break;
          if(n.classList && (n.classList.contains('msg') || n.classList.contains('sys-line') || n.classList.contains('recall-line'))){
            n.hidden = !wasFolded;
            if(!wasFolded) count++;
          }
        }
        n = n.nextSibling;
      }
      chip.classList.toggle('is-folded', !wasFolded);
      if(!wasFolded){
        chip.textContent = (chip.dataset.orig || '') + ' · 已折叠 ' + count + ' 条';
      } else {
        chip.textContent = chip.dataset.orig || chip.textContent;
      }
    }
    chat.addEventListener('click', function(e){
      var chip = e.target.closest && e.target.closest('.date-chip');
      if(chip){ dayFoldToggle(chip); }
    });
    var btn = document.getElementById('chatSearchBtn');
    if(btn) btn.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      openSearch();
    });
    /* 顶栏搜索键隐藏时，从聊天设置（⋯）里的「搜索聊天记录」直接打开搜索 */
    document.addEventListener('yanio-chat-search', openSearch);
    document.addEventListener('keydown', function(e){
      if(e.key !== 'Escape') return;
      if(sheet && !sheet.hidden){
        e.preventDefault();
        e.stopPropagation();
        closeSearch();
      }
    }, true);
    window.addEventListener('yanio:contact-switched', function(){
      closeSearch();
      state.query = '';
      state.from = '';
      state.to = '';
      state.open = {};
      scope = 'all';
      if(sheet){
        var q = sheet.querySelector('[data-rk-q]');
        if(q) q.value = '';
        sheet.querySelectorAll('[data-rk-from],[data-rk-to]').forEach(function(inp){ inp.value = ''; });
        var cl = sheet.querySelector('[data-rk-clear]');
        if(cl) cl.hidden = true;
        updateScopes();
      }
    });
  })();
})();
