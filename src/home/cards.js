/* yanio · 桌面：字卡库 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, uid = H.uid, hm = H.hm, dayLabel = H.dayLabel, pad = H.pad;
  /* ---------------- 字卡库 ---------------- */
  /* 状态字卡与聊天页共用同一份本地数据：系统预设 + 自行添加 */
  const STATUS_CHAT_KEY = 'yanio.status.chat.cards.v1';
  const STATUS_MOOD_KEY = 'yanio.status.mood.cards.v1';
  const STATUS_CHAT_PRESETS = [
    { text: '在线', tone: 'online', weight: 50 },
    { text: '刚刚在线', tone: 'justnow', weight: 5 },
    { text: '正在上线', tone: 'connecting', weight: 0 },
    { text: '重新连接中', tone: 'connecting', weight: 0 },
    { text: '忙碌', tone: 'busy', weight: 10 },
    { text: '请勿打扰', tone: 'dnd', weight: 5 },
    { text: '暂时离开', tone: 'away', weight: 10 },
    { text: '稍后回复', tone: 'later', weight: 5 },
    { text: '休息中', tone: 'rest', weight: 8 },
    { text: '隐身', tone: 'invisible', weight: 3 },
    { text: '离线', tone: 'offline', weight: 4 }
  ].map((c, i) => { c.id = 'sys-chat-' + i; c.system = true; return c; });
  const STATUS_MOOD_GROUPS = [
    ['开心愉快', [['😊','开心'], ['😄','高兴'], ['🥰','愉快'], ['🤩','兴奋'], ['😆','快乐'], ['💕','满足'], ['🎉','惊喜'], ['☀️','幸福']]],
    ['甜蜜心动', [['💗','心动'], ['🥰','甜蜜'], ['☺️','害羞'], ['💭','想念'], ['💓','期待'], ['💞','温柔'], ['❤️','眷恋'], ['💘','爱意满满']]],
    ['平静放松', [['😌','平静'], ['🌷','安心'], ['🍃','放松'], ['☕','悠闲'], ['💤','慵懒'], ['🌤️','惬意'], ['🤍','宁静'], ['🌙','安稳']]],
    ['活泼有趣', [['😏','调皮'], ['⚡','活跃'], ['🤔','好奇'], ['✨','兴致勃勃'], ['😜','淘气'], ['😎','得意'], ['🐾','俏皮'], ['🌟','精神不错']]],
    ['低落情绪', [['😔','失落'], ['😢','难过'], ['🥺','委屈'], ['🌧️','低落'], ['😕','郁闷'], ['🌫️','惆怅'], ['💧','伤心'], ['🫥','孤单']]],
    ['疲惫状态', [['😴','疲惫'], ['🥱','困倦'], ['💤','想睡'], ['😪','没精神'], ['🛌','懒洋洋'], ['😵','迷迷糊糊'], ['🌙','有些累']]],
    ['其他情绪', [['😳','紧张'], ['🙈','害羞'], ['🤷','犹豫'], ['😮','惊讶'], ['😑','无聊'], ['🫧','发呆'], ['😣','烦躁'], ['📖','专注']]]
  ];
  const STATUS_MOOD_PRESETS = [];
  STATUS_MOOD_GROUPS.forEach((group, gi) => {
    group[1].forEach((m, mi) => {
      STATUS_MOOD_PRESETS.push({ id: 'sys-mood-' + gi + '-' + mi, text: m[1], emoji: m[0], group: group[0], system: true });
    });
  });
  /* 自行添加状态 / 心情时可选的状态点图标与心情 emoji（取自系统预设） */
  const ADD_TONES = [
    { tone: 'online', label: '在线' },
    { tone: 'justnow', label: '刚刚在线' },
    { tone: 'connecting', label: '正在上线' },
    { tone: 'busy', label: '忙碌' },
    { tone: 'dnd', label: '请勿打扰' },
    { tone: 'away', label: '暂时离开' },
    { tone: 'later', label: '稍后回复' },
    { tone: 'rest', label: '休息中' },
    { tone: 'invisible', label: '隐身' },
    { tone: 'offline', label: '离线' }
  ];
  const ADD_EMOJIS = [];
  STATUS_MOOD_PRESETS.forEach(p => {
    if(p.emoji && ADD_EMOJIS.indexOf(p.emoji) < 0) ADD_EMOJIS.push(p.emoji);
  });

  function statusRead(key){
    try {
      const raw = localStorage.getItem(key);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(c => c && typeof c.text === 'string' && c.text.trim()) : [];
    } catch(e) { return []; }
  }
  function statusWrite(key, list){
    try { localStorage.setItem(key, JSON.stringify(list)); } catch(e) {}
  }
  function statusUid(){
    return 'cus-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }
  /* 顶部栏字卡权重：0–100，越大越常被抽到；0 不参与随机。聊天状态默认 5，心情默认 1。 */
  function weightNum(v, def){
    const fallback = def == null ? 5 : def;
    if(v == null || v === '') return fallback;
    const n = Number(v);
    if(!isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }
  function topCardWeight(SD, kind, c, added){
    const id = String(c.id);
    if(kind === 'chat'){
      if(!added){
        const map = (SD && SD.chatWeights) || {};
        if(Object.prototype.hasOwnProperty.call(map, id)) return weightNum(map[id], weightNum(c.weight, 5));
        return weightNum(c.weight, 5);
      }
      return weightNum(c.weight, 5);
    }
    if(!added){
      const map = (SD && SD.moodWeights) || {};
      if(Object.prototype.hasOwnProperty.call(map, id)) return weightNum(map[id], 1);
      return 1;
    }
    return c.weight == null ? 1 : weightNum(c.weight, 1);
  }
  function presetCardWeight(kind, id){
    if(kind === 'chat'){
      const hit = STATUS_CHAT_PRESETS.find(function(c){ return String(c.id) === String(id); });
      return hit ? weightNum(hit.weight, 5) : 5;
    }
    return 1;
  }
  function statusChatCards(key){
    const out = STATUS_CHAT_PRESETS.slice();
    const seen = {};
    STATUS_CHAT_PRESETS.forEach(c => { seen[c.text] = 1; });
    statusRead(key || STATUS_CHAT_KEY).forEach((c, i) => {
      const text = String(c.text).trim().slice(0, 12);
      if(!text || seen[text]) return;
      seen[text] = 1;
      out.push({ id: c.id || ('cus-chat-' + i), text: text, tone: c.tone || 'online', weight: weightNum(c.weight, 5), custom: true });
    });
    return out;
  }
  function statusMoodCards(key){
    const out = STATUS_MOOD_PRESETS.slice();
    const seen = {};
    STATUS_MOOD_PRESETS.forEach(c => { seen[c.emoji + '|' + c.text] = 1; });
    statusRead(key || STATUS_MOOD_KEY).forEach((c, i) => {
      const text = String(c.text).trim().slice(0, 8);
      const emoji = String(c.emoji || '💬').trim().slice(0, 4) || '💬';
      if(!text || seen[emoji + '|' + text]) return;
      seen[emoji + '|' + text] = 1;
      out.push({ id: c.id || ('cus-mood-' + i), text: text, emoji: emoji, group: c.group || '自定义', weight: weightNum(c.weight, 1), custom: true });
    });
    return out;
  }

  const STATUS_DISABLED_KEY = 'yanio.status.disabled.v1';

  function statusDisabledState(){
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STATUS_DISABLED_KEY) || '{}'); } catch(e) { d = {}; }
    if(!d || typeof d !== 'object') d = {};
    d.chatCards = d.chatCards && typeof d.chatCards === 'object' ? d.chatCards : {};
    d.moodCards = d.moodCards && typeof d.moodCards === 'object' ? d.moodCards : {};
    d.chatOn = d.chatOn && typeof d.chatOn === 'object' ? d.chatOn : {};
    d.moodOn = d.moodOn && typeof d.moodOn === 'object' ? d.moodOn : {};
    d.chatWeights = d.chatWeights && typeof d.chatWeights === 'object' ? d.chatWeights : {};
    d.moodWeights = d.moodWeights && typeof d.moodWeights === 'object' ? d.moodWeights : {};
    d.chatGroup = !!d.chatGroup;
    d.moodGroup = !!d.moodGroup;
    return d;
  }
  function saveStatusDisabled(d){
    try { localStorage.setItem(STATUS_DISABLED_KEY, JSON.stringify(d)); } catch(e) {}
  }
  function materialId(){
    try {
      const c = JSON.parse(localStorage.getItem('yanio.chat.v1'));
      return (c && c.profile && c.profile.id) || 'ta';
    } catch(e) { return 'ta'; }
  }
  function cardText(it){
    if(it == null) return '';
    if(typeof it === 'string') return it;
    return it.text || it.title || it.name || it.note || '';
  }
  /* 顶部栏状态 / 心情字卡的批量管理路径（与分类药丸的 id 一致） */
  function statusKindOfPath(path){
    if(path === 'status.心情') return 'mood';
    if(path === 'status.聊天状态') return 'chat';
    return '';
  }
  function statusPathOfKind(kind){
    return kind === 'mood' ? 'status.心情' : 'status.聊天状态';
  }
  function batchKeyOf(it){
    if(it && typeof it === 'object' && it.id) return String(it.id);
    return 't:' + String(cardText(it) || '').trim();
  }
  function readTextFile(file){
    const U = window.Y && window.Y.util;
    if(U && U.readTextFile) return U.readTextFile(file);
    return new Promise(function(resolve, reject){
      const r = new FileReader();
      r.onload = function(){ resolve(String(r.result || '')); };
      r.onerror = function(){ reject(r.error); };
      r.readAsText(file, 'utf-8');
    });
  }

  function buildCards(el){
    const MAT = window.Y && window.Y.materials;
    let contactMid = materialId();
    /* 字卡库里点「专属联系人」只在字卡库内切换查看对象，不改全站当前聊天联系人 */
    let contactPinned = false;
    const wrap = document.createElement('div');
    el.appendChild(wrap);

    const init = (H.cardsInit && typeof H.cardsInit === 'object') ? H.cardsInit : null;
    if (H.cardsInit) H.cardsInit = null;
    let src = init && init.src === 'added' ? 'added' : 'preset';
    let grp = init && ['cards', 'touch', 'top', 'phone'].indexOf(init.grp) >= 0 ? init.grp : 'cards';
    let app = init && init.app ? String(init.app) : 'all';
    let catFilter = init && init.catFilter ? String(init.catFilter) : 'all';
    let query = '';
    /* 自行添加字卡分「公用字卡 / 专属字卡」：公用存 materials.public，专属存当前联系人自己的库 */
    let scope = (init && init.scope === 'exclusive') ? 'exclusive' : 'public';
    function curMatId(){
      return (src === 'added' && scope === 'exclusive') ? contactMid : ((MAT && MAT.PUBLIC_ID) ? MAT.PUBLIC_ID : contactMid);
    }
    function contactNameOf(cid){
      let nm = '当前联系人';
      try { if(window.Y && Y.contacts) nm = Y.contacts.contactName(cid || contactMid) || nm; } catch(e) {}
      return nm;
    }
    function scopeLabel(){
      if(scope === 'exclusive') return '专属 · ' + contactNameOf(contactMid);
      return '公用';
    }
    function statusScopeKey(kind){
      const base = kind === 'chat' ? STATUS_CHAT_KEY : STATUS_MOOD_KEY;
      return (src === 'added' && scope === 'exclusive') ? base + '.' + contactMid : base;
    }
    let addOpen = !!(init && init.addOpen);
    /* 单个字卡权重默认收起，列表保持干净；点底部「调整权重」才展开输入框 */
    let weightMode = false;
    let SD = statusDisabledState();
    /* 添加状态 / 心情时选中的图标（状态点 tone / 心情 emoji） */
    let addTone = 'online';
    let addMoodPick = '😊';
    /* 添加面板里选中的分组（跟随分类）；分组管理弹层当前分类 */
    let addGrp = '';
    /* 添加面板是否用小字（一行一张批量粘贴时一屏能看更多行） */
    let addSmall = false;
    /* 添加面板的输入草稿：切分类 / 开关 / 切换联系人重绘后不丢已写内容 */
    const addDraft = { card: '', phone: '', chat: '', mood: '', chatWeight: '5', moodWeight: '1', emoji: '' };
    /* 查手机添加面板选中的分类 / 分组（跨重绘保留） */
    let addPhoneV = '';
    /* 短信贴纸分类的添加方式：一个 emoji / 透明底图片 */
    let stickerAddMode = 'emoji';
    let gmPath = '';
    let editingAct = null;
    let editingMsg = null;
    let editingGen = null;
    let editingStatus = null;
    let cardEditReturnFocus = null;
    /* 批量管理：勾选键 = path::(id 或 t:文本) */
    let batchOn = false;
    let batchSel = {};
    /* 弹层引用：统一处理焦点 / Esc / 背景 inert */
    let fullAddOv = null;
    let groupModalOv = null;
    let groupPickOv = null;
    let searchTimer = 0;
    /* 长按单张自行添加字卡进入批量管理并勾选该张 */
    let cardPress = null;
    let cardPressSuppress = false;
    let cardPressSuppressTimer = 0;
    /* 折叠 / 分组筛选 / 分批显示：只是界面状态，不落存储 */
    const folded = {};
    const groupFilter = {};
    const limits = {};
    const PAGE = 80;
    const PAGE_STEP = 120;
    let renderTotal = 0;

    wrap.innerHTML =
      '<div class="rp-sec rp-page pg-cards">' +
        H.hero('CARDS', '所有会说的话',
          '系统预设与自行添加的字卡都在这里。关掉的字卡不会出现在聊天、顶部栏、查手机和动态配文里。') +
        '<div class="rp-seg set-tabs" id="lib-src-tabs">' +
          '<button type="button" data-libsrc="preset">系统预设字卡</button>' +
          '<button type="button" data-libsrc="added">自行添加字卡</button>' +
        '</div>' +
        '<div class="lib-scope" id="lib-scope-tabs" hidden>' +
          '<div class="rp-seg lib-scope-seg" role="group" aria-label="公用字卡或专属字卡">' +
            '<button type="button" data-libscope="public">公用字卡</button>' +
            '<button type="button" data-libscope="exclusive">专属字卡</button>' +
          '</div>' +
          '<p class="rp-hint lib-tiny" id="lib-scope-hint"></p>' +
          '<div class="lib-contact" id="lib-contact-tabs" hidden></div>' +
        '</div>' +
        '<div class="rp-jump" id="lib-grp-tabs">' +
          '<button type="button" data-libgrp="cards">聊天</button>' +
          '<button type="button" data-libgrp="touch">触碰</button>' +
          '<button type="button" data-libgrp="top">顶部栏</button>' +
          '<button type="button" data-libgrp="phone">查手机</button>' +
        '</div>' +
        '<div class="lib-apps" id="lib-apps" hidden></div>' +
        '<div class="lib-apps lib-cats" id="lib-cats" hidden></div>' +
        '<div class="lib-search"><input type="search" class="id-input" id="lib-q" placeholder="搜一张字卡…" autocomplete="off"><span class="lib-count" id="lib-count"></span></div>' +
        '<div id="lib-body"></div>' +
        '<div class="lib-tools" id="lib-tools"></div>' +
      '</div>';

    const body = $('#lib-body', wrap);
    const tools = $('#lib-tools', wrap);
    const appBar = $('#lib-apps', wrap);
    const catBar = $('#lib-cats', wrap);

    /* IndexedDB 里的图片读完后再画一次，避免刚进页面时缩略图是空的 */
    (function waitMedia(){
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(!M || !M.ready) return;
      M.ready.then(function(){ if(wrap.isConnected) draw(); }, function(){});
    })();
    /* 切换联系人 / 改名后，专属字卡标签和内容跟着刷新 */
    function contactStillExists(){
      try {
        const list = (window.Y && Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : [];
        return list.some(function(c){ return c && String(c.id) === String(contactMid); });
      } catch(e) { return true; }
    }
    window.addEventListener('yanio:contacts-changed', function(){
      if(!wrap.isConnected) return;
      if(!contactPinned || !contactStillExists()){ contactMid = materialId(); contactPinned = false; }
      draw();
    });
    window.addEventListener('yanio:contact-switched', function(){
      if(!wrap.isConnected) return;
      /* 用户在字卡库手动挑了别的联系人看专属字卡时，不被全局切换顺手改掉 */
      if(!contactPinned) contactMid = materialId();
      draw();
    });
    /* 素材库在 IndexedDB 兜底时，启动读取完再画一次 */
    window.addEventListener('yanio-material-ready', function(){
      if(!wrap.isConnected) return;
      if(MAT && MAT.invalidate) MAT.invalidate();
      draw();
    }, { once: true });

    function statusGroupOff(kind){ return kind === 'chat' ? SD.chatGroup : SD.moodGroup; }
    function statusCardOff(kind, id){ return !!(kind === 'chat' ? SD.chatCards[id] : SD.moodCards[id]); }
    function statusCardOn(kind, id){ return !!(kind === 'chat' ? SD.chatOn[id] : SD.moodOn[id]); }
    /* 整组关闭时看例外启用白名单；预设与自行添加同规则 */
    function statusOff(kind, c){
      if(statusGroupOff(kind)) return !statusCardOn(kind, c.id);
      return statusCardOff(kind, c.id);
    }
    function match(text){ return !query || String(text == null ? '' : text).toLowerCase().indexOf(query) >= 0; }
    function statusSearchText(kind, c){
      if(!c) return '';
      return [c.text || '', c.group || '', c.emoji || '', kind === 'chat' ? (c.tone || '') : ''].join(' ');
    }
    function itemSearchText(path, it){
      let s = cardText(it) || '';
      if(it && typeof it === 'object'){
        if(it.text) s += ' ' + it.text;
        if(it.name) s += ' ' + it.name;
        if(it.group) s += ' ' + it.group;
        if(it.note) s += ' ' + it.note;
      }
      if(path === 'readno.已读不回原因'){
        const qd = quietDisplay(it);
        s += ' ' + qd.me + ' ' + qd.ta;
      }
      return s;
    }
    function catShort(path){ return MAT ? String(MAT.pathLabel(path) || path).split(' · ').pop() : path; }
    function isChatStickerCat(path){ return path === 'import.短信贴纸'; }
    function isChatImageCat(path){ return path === 'import.图片' || path === 'import.表情包' || isChatStickerCat(path); }
    function isChatVoiceCat(path){ return path === 'import.语音'; }
    function isPhoneImageCat(path){ return String(path || '').indexOf('photos.') === 0; }
    /* 上传的图片存在 IndexedDB（mref:），列表里要先换成可显示的地址 */
    function imgSrc(ref){
      const src = String(ref || '');
      if(src.indexOf('mref:') !== 0) return src;
      const M = window.Y && window.Y.store && window.Y.store.media;
      return M ? (M.src(src) || '') : '';
    }
    function urlName(raw){
      if(/^data:image\//i.test(raw)) return '粘贴的图片';
      try {
        const u = new URL(raw, location.href);
        const seg = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || '').replace(/\.[a-z0-9]{1,6}$/i, ''));
        return (seg || u.hostname || '网络图片').slice(0, 40);
      } catch(e){ return '网络图片'; }
    }
    function linkUrls(raw){
      const out = [];
      let dups = 0;
      String(raw || '').split(/[\s，、]+/).forEach(function(x){
        const u = x.trim().replace(/^[<"'（(]+|[>"'）)]+$/g, '');
        if(!u || !/^(https?:\/\/|data:image\/)/i.test(u)) return;
        if(out.indexOf(u) >= 0){ dups++; return; }
        out.push(u);
      });
      const list = out.slice(0, 200);
      return { list: list, dups: dups + Math.max(0, out.length - list.length) };
    }
    function linkBoxHtml(scope){
      return '<div class="link-import" data-link-box data-link-scope="' + scope + '" hidden>' +
        '<h4>批量链接导入图片</h4>' +
        '<textarea class="id-input" data-link-urls rows="3" spellcheck="false" placeholder="每行一个图片链接，支持 http(s) 与 data:image"></textarea>' +
        '<div class="add-row"><span class="rp-hint add-note">链接会保存成图片字卡，聊天和查手机里直接显示。</span>' +
        '<button class="id-btn" type="button" data-add="links" data-link-scope="' + scope + '">导入链接</button></div></div>';
    }
    function syncLinkBoxes(){
      wrap.querySelectorAll('[data-link-box]').forEach(function(box){
        const scope = box.dataset.linkScope;
        const sel = $('#' + (scope === 'cards' ? 'add-card-cat' : 'add-phone-cat'), wrap);
        const path = sel ? (scope === 'cards' && cardPick() ? cardPick().path : selV(sel)) : '';
        box.hidden = !(scope === 'cards'
          ? (isChatStickerCat(path) ? stickerAddMode === 'image' : isChatImageCat(path))
          : isPhoneImageCat(path));
      });
      wrap.querySelectorAll('[data-img-tools]').forEach(function(box){
        const pick = cardPick();
        const path = pick && pick.path;
        const stickerEmoji = isChatStickerCat(path) && stickerAddMode !== 'image';
        box.hidden = !(pick && isChatImageCat(path) && !stickerEmoji);
      });
      wrap.querySelectorAll('[data-voice-tools]').forEach(function(box){
        const pick = cardPick();
        box.hidden = !(pick && isChatVoiceCat(pick.path));
      });
    }
    async function importLinks(scope){
      if(!MAT) return;
      const sel = $('#' + (scope === 'cards' ? 'add-card-cat' : 'add-phone-cat'), wrap);
      const box = wrap.querySelector('[data-link-box][data-link-scope="' + scope + '"]');
      const ta = box ? box.querySelector('[data-link-urls]') : null;
      if(!sel || !ta) return;
      const pick = scope === 'cards' ? cardPick() : null;
      const path = scope === 'cards' ? (pick ? pick.path : '') : selV(sel);
      const group = scope === 'cards' && pick ? pick.group : '';
      const got = linkUrls(ta.value);
      const urls = got.list;
      if(!(scope === 'cards' ? isChatImageCat(path) : isPhoneImageCat(path))){ H.toast('先选一个图片分类'); return; }
      if(!urls.length){ H.toast('没有识别到图片链接'); ta.focus(); return; }
      const store = window.Y && window.Y.store;
      const media = store && store.media ? store.media : null;
      const fpOf = function(s){
        const raw = String(s || '');
        if(!raw) return '';
        if(MAT.mediaFingerprint) return MAT.mediaFingerprint(raw);
        return raw;
      };
      /* 已存在的链接 / 图片内容指纹：重复链接、重复粘贴的 data:image 都跳过 */
      const seen = {};
      const existList = MAT.importedRaw(curMatId(), path);
      for(let i = 0; i < existList.length; i++){
        const x = existList[i];
        if(!x) continue;
        if(scope === 'cards'){
          const src = String(x.src || '');
          if(!src) continue;
          if(src.indexOf('mref:') !== 0){ seen[fpOf(src)] = 1; continue; }
          seen[src] = 1;
          let raw = '';
          try { if(media && media.raw) raw = media.raw(src) || ''; } catch(e) {}
          if(!raw && media && media.getRaw){
            try { raw = await media.getRaw(media.nameFrom ? media.nameFrom(src) : src.slice(5)) || ''; } catch(e) {}
          }
          if(raw) seen[fpOf(raw)] = 1;
        } else if(x.src) {
          seen[String(x.src)] = 1;
          seen[fpOf(x.src)] = 1;
        }
      }
      const batch = [];
      const rawSeen = {};
      for(let ui = 0; ui < urls.length; ui++){
        const raw = urls[ui];
        if(rawSeen[raw]) continue;
        rawSeen[raw] = 1;
        let u = raw;
        const name = urlName(raw);
        /* 粘贴的 data:image 内嵌图先放进 IndexedDB，字卡里只留 mref，避免以后发动态把大串数据写进动态记录。
           名字按内容哈希（refFor）：同一张图再次导入还是同一个 mref，能认出来不重复。 */
        if(/^data:image\//i.test(raw) && media && media.put){
          try{
            let nm = '';
            if(media.refFor){
              const ref = media.refFor('card', raw);
              if(ref && ref.indexOf('mref:') === 0) nm = ref.slice(5);
            }
            if(!nm) nm = 'card-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
            const ref = await media.put(nm, raw, true);
            if(ref) u = ref;
          }catch(e){}
        }
        const key = scope === 'cards' ? (u.indexOf('mref:') === 0 ? u : fpOf(raw)) : String(u);
        if(seen[key] || seen[u] || seen[raw]) continue;
        seen[key] = 1;
        seen[u] = 1;
        if(/^data:image\//i.test(raw)) seen[fpOf(raw)] = 1;
        let item;
        if(scope === 'cards'){
          item = { text: name, src: u, media: path.split('.')[1] || '图片' };
          if(group) item.group = group;
        } else {
          item = { name: name, note: '', src: u };
        }
        batch.push({ path: path, item: item });
      }
      const added = batch.length;
      let saved = true;
      if(added){
        const wr = await MAT.addTextBatchAsync(curMatId(), batch, { name: MAT.pathLabel(path) + ' · 链接图片', count: added });
        saved = !!(wr && wr.saved);
      }
      const dups = got.dups + (urls.length - added);
      catFilter = path;
      draw();
      if(added && !saved){
        H.toast('这次没有保存，请稍后再试', 4200);
        return;
      }
      if(added){
        H.toast('已导入 ' + added + ' 张图片' + (dups ? '，自动去重跳过 ' + dups + ' 张重复链接' : ''), dups ? 3000 : 1800);
      } else {
        H.toast('已导入 0 张图片：' + dups + ' 张重复链接已自动去重跳过', 3000);
      }
    }
    /* 触屏命中区：外层用真实 44×40 按钮，视觉药丸放内层。
       只靠伪元素扩边在部分手机浏览器上不生效，点开关边角会落空。 */
    function switchHtml(on, attrs, label){
      return '<button class="lib-switch" type="button" ' + attrs +
        ' role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '">' +
        '<span class="rp-switch small' + (on ? ' on' : '') + '"><i></i></span></button>';
    }
    /* 分组头：跟「设置」的分组标题同一套（编号 + 衬线小标题 + 细线 + 开关） */
    let secNo = 0;
    function secHead(label, count, ctrl){
      secNo += 1;
      return '<header class="rp-gt lib-gt"><i class="lib-chev"></i>' +
        '<span>' + pad(secNo) + '</span><b>' + esc(label) + '</b>' +
        '<em class="lib-gcount">' + esc(count) + '</em>' +
        '<i class="lib-hair"></i>' + (ctrl || '') + '</header>';
    }
    /* 分组 / 折叠 / 分批：超大分类（几千张）先只画一页，避免卡顿 */
    function groupOfItem(it){
      return it && typeof it === 'object' && it.group ? String(it.group).trim() : '';
    }
    function groupBuckets(list){
      const map = {};
      const order = [];
      list.forEach(function(it){
        const name = groupOfItem(it) || '未分组';
        if(!map[name]){ map[name] = 0; order.push(name); }
        map[name]++;
      });
      return order.map(function(name){ return { name: name, count: map[name] }; });
    }
    /* 把登记过的空分组也排进分组条，新建的分组能直接看到 */
    function unionBuckets(path, buckets){
      let out = buckets;
      MAT.groupList(curMatId(), path).forEach(function(g){
        if(!out.some(function(b){ return b.name === g; })) out = out.concat([{ name: g, count: 0 }]);
      });
      return out;
    }
    function groupChips(path, buckets, total, current, manage){
      if(buckets.length < 2 && !(manage && buckets.length)) return '';
      function chip(b){
        return '<button class="lib-app' + ((current || 'all') === b.name ? ' on' : '') + '" type="button" ' +
          'data-gpath="' + esc(path) + '" data-gname="' + esc(b.name) + '">' +
          esc(b.name === 'all' ? '全部' : b.name) + ' · ' + b.count + '</button>';
      }
      /* 分组很多时不再铺开全部药丸（铺满几行反而找不到目标）：只留 全部 + 当前组 + 搜索入口 */
      if(manage && buckets.length > 8){
        const all = { name: 'all', count: total };
        const cur = (current && current !== 'all') ? buckets.filter(function(b){ return b.name === current; })[0] : null;
        return '<div class="lib-apps lib-groups"><span class="lib-gtag">分组</span>' + chip(all) +
          (cur ? chip(cur) : '') +
          '<button class="lib-app lib-gmbtn" type="button" data-gpick="' + esc(path) + '">选分组 · ' + buckets.length + '</button>' +
          '<button class="lib-app lib-gmbtn" type="button" data-gmanage="' + esc(path) + '">管理</button>' +
          '</div>';
      }
      return '<div class="lib-apps lib-groups"><span class="lib-gtag">分组</span>' +
        [{ name: 'all', count: total }].concat(buckets).map(chip).join('') +
        (manage ? '<button class="lib-app lib-gmbtn" type="button" data-gmanage="' + esc(path) + '">管理</button>' : '') +
        '</div>';
    }
    function shownLimit(path){ return limits[path] || PAGE; }
    function notifyStatus(){
      try { if(window.YanioStatus) window.YanioStatus.render(); } catch(e) {}
      try {
        const cf = document.getElementById('chat-frame');
        if(cf && cf.contentWindow && cf.contentWindow.YanioStatus) cf.contentWindow.YanioStatus.render();
      } catch(e) {}
    }

    /* 删除字卡后清理不再被任何地方引用的图片 / 语音媒体 */
    function collectMatMediaRefs(){
      const refs = {};
      const collectDoc = function(doc){
        if(!doc || !doc.text || typeof doc.text !== 'object') return;
        Object.keys(doc.text).forEach(function(path){
          const arr = doc.text[path];
          if(!Array.isArray(arr)) return;
          arr.forEach(function(it){
            if(!it || typeof it !== 'object') return;
            const src = String(it.src || '');
            const aud = String(it.audio || '');
            if(src.indexOf('mref:') === 0) refs[src] = 1;
            if(aud.indexOf('mref:') === 0) refs[aud] = 1;
          });
        });
      };
      try {
        if(!MAT) return refs;
        collectDoc(MAT.load(MAT.PUBLIC_ID));
        const ids = [];
        try {
          (window.Y && Y.contacts && Y.contacts.list ? (Y.contacts.list() || []) : []).forEach(function(c){ if(c && c.id) ids.push(String(c.id)); });
        } catch(e) {}
        if(contactMid && ids.indexOf(String(contactMid)) < 0) ids.push(String(contactMid));
        ids.forEach(function(id){ if(id !== MAT.PUBLIC_ID) collectDoc(MAT.load(id)); });
      } catch(e) {}
      return refs;
    }
    function mediaRefUsedInStorage(ref){
      try {
        for(let i = 0; i < localStorage.length; i++){
          const k = localStorage.key(i);
          if(!k || k.indexOf('yanio.') !== 0) continue;
          if(k.indexOf('yanio.media.') === 0) continue;
          const v = localStorage.getItem(k) || '';
          if(v.indexOf(ref) >= 0) return true;
        }
      } catch(e) {}
      try {
        const contacts = window.Y && window.Y.contacts;
        if(contacts && contacts.list && contacts.chatDoc){
          const list = contacts.list() || [];
          for(let i = 0; i < list.length; i++){
            const id = list[i] && String(list[i].id || '');
            if(!id) continue;
            const doc = contacts.chatDoc(id);
            if(doc && JSON.stringify(doc).indexOf(ref) >= 0) return true;
          }
        }
      } catch(e) {}
      return false;
    }
    function cleanupOrphanMedia(items){
      if(!Array.isArray(items) || !items.length) return;
      const media = window.Y && window.Y.store && window.Y.store.media;
      if(!media || !media.remove) return;
      const refs = collectMatMediaRefs();
      const names = {};
      items.forEach(function(it){
        if(!it || typeof it !== 'object') return;
        const src = String(it.src || '');
        const aud = String(it.audio || '');
        if(src.indexOf('mref:') === 0) names[src] = 1;
        if(aud.indexOf('mref:') === 0) names[aud] = 1;
      });
      Object.keys(names).forEach(function(ref){
        if(refs[ref]) return;
        if(mediaRefUsedInStorage(ref)) return;
        const nm = media.nameFrom ? media.nameFrom(ref) : ref.slice(5);
        if(!nm) return;
        try { Promise.resolve(media.remove(nm)).catch(function(){}); } catch(e) {}
      });
    }

    /* ---------------- 图片大图 / 语音试听 ---------------- */
    let previewAudio = null;
    let previewAudioBtn = null;
    let previewAudioSeq = 0;
    let audioWatch = 0;
    function audioBtnPaint(btn, playing){
      if(!btn) return;
      btn.classList.toggle('playing', !!playing);
      btn.textContent = playing ? '■' : '▶';
      btn.setAttribute('aria-label', playing ? '停止试听' : '试听语音');
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
    function stopPreviewAudio(){
      previewAudioSeq++;
      if(audioWatch){ clearInterval(audioWatch); audioWatch = 0; }
      if(previewAudio){
        try { previewAudio.pause(); previewAudio.currentTime = 0; } catch(e) {}
        previewAudio = null;
      }
      audioBtnPaint(previewAudioBtn, false);
      previewAudioBtn = null;
    }
    function playCardAudio(btn, ref){
      if(!btn || !ref) return;
      if(previewAudio && previewAudioBtn === btn){
        stopPreviewAudio();
        return;
      }
      stopPreviewAudio();
      const seq = previewAudioSeq;
      const start = function(srcUrl){
        if(seq !== previewAudioSeq || !btn.isConnected) return;
        if(!srcUrl){ H.toast('这条语音没有可播放的音频'); return; }
        let a = null;
        try { a = new Audio(srcUrl); } catch(e) { a = null; }
        if(!a){ H.toast('这条语音没有可播放的音频'); return; }
        previewAudio = a;
        previewAudioBtn = btn;
        if(!audioWatch) audioWatch = setInterval(function(){
          if(!wrap.isConnected || (previewAudioBtn && !previewAudioBtn.isConnected)) stopPreviewAudio();
        }, 500);
        audioBtnPaint(btn, true);
        a.onended = function(){ if(previewAudio === a) stopPreviewAudio(); };
        a.onerror = function(){
          if(previewAudio === a) stopPreviewAudio();
          H.toast('语音播放失败');
        };
        try {
          const p = a.play();
          if(p && p.catch) p.catch(function(){
            if(previewAudio === a) stopPreviewAudio();
            H.toast('请再点一次试听语音');
          });
        } catch(e) {
          if(previewAudio === a) stopPreviewAudio();
          H.toast('请再点一次试听语音');
        }
      };
      if(String(ref).indexOf('mref:') !== 0){ start(String(ref)); return; }
      const media = window.Y && window.Y.store && window.Y.store.media;
      if(!media){ H.toast('这条语音没有可播放的音频'); return; }
      const direct = media.src ? media.src(ref) : '';
      if(direct){ start(direct); return; }
      const nm = media.nameFrom ? media.nameFrom(ref) : String(ref).slice(5);
      if(media.getRaw){
        media.getRaw(nm).then(function(v){ start(v || ''); }, function(){ start(''); });
      } else start('');
    }
    function openLightbox(src, name){
      if(!src) return;
      const prev = document.activeElement;
      const ov = document.createElement('div');
      ov.className = 'lib-modal lib-lightbox';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', '查看图片');
      ov.innerHTML = '<div class="lib-lightbox-inner">' +
        '<button type="button" class="lib-lightbox-x" data-lb-close aria-label="关闭大图">×</button>' +
        '<img class="lib-lightbox-img" src="' + esc(src) + '" alt="' + esc(name || '') + '">' +
        (name ? '<div class="lib-lightbox-cap">' + esc(name) + '</div>' : '') +
        '</div>';
      const onDocEsc = function(ev){
        if(ev.key !== 'Escape' || !ov.isConnected) return;
        if(document.querySelector('.ddp, .u-cf-card, .ask-card')) return;
        ev.preventDefault(); ev.stopPropagation();
        close();
      };
      const close = function(){
        document.removeEventListener('keydown', onDocEsc, true);
        ov.removeEventListener('keydown', onKey);
        setCardModalBg(ov, false);
        if(ov.parentNode) ov.parentNode.removeChild(ov);
        if(prev && prev.isConnected && typeof prev.focus === 'function'){
          setTimeout(function(){ try { prev.focus(); } catch(e) {} }, 0);
        }
      };
      const onKey = function(ev){
        if(ev.key === 'Tab'){ ev.preventDefault(); const x = ov.querySelector('[data-lb-close]'); if(x) x.focus(); }
      };
      ov.addEventListener('click', function(ev){
        if(ev.target === ov || ev.target.closest('[data-lb-close]')){ ev.stopPropagation(); close(); }
      });
      wrap.appendChild(ov);
      setCardModalBg(ov, true);
      document.addEventListener('keydown', onDocEsc, true);
      ov.addEventListener('keydown', onKey);
      const x = ov.querySelector('[data-lb-close]');
      if(x) setTimeout(function(){ try { x.focus(); } catch(e) {} }, 0);
    }
    window.addEventListener('yanio:panel-close', function(){ stopPreviewAudio(); clearModalScroll(true); });

    /* ---------------- 顶部栏 ---------------- */
    function statusRow(kind, c, added){
      const off = statusOff(kind, c);
      const bkey = statusPathOfKind(kind) + '::' + batchKeyOf(c);
      const chk = (batchOn && added)
        ? '<input type="checkbox" class="lib-check" data-bkey="' + esc(bkey) + '"' + (batchSel[bkey] ? ' checked' : '') + ' aria-label="选中这张字卡">'
        : '';
      const lead = kind === 'chat'
        ? '<i class="st-dot tone-' + esc(c.tone || 'online') + '"></i>'
        : '<span class="st-emoji">' + esc(c.emoji || '💬') + '</span>';
      const w = topCardWeight(SD, kind, c, added);
      const badge = added
        ? (kind === 'mood' ? (c.group || '自定义') : '自定义')
        : (kind === 'chat'
          ? (w > 0 ? w + '%' : '过渡')
          : (c.group || '自定义'));
      const weightUi = weightMode
        ? '<label class="st-weight" title="权重 0–100，越大越常被抽到；0 不参与随机">' +
            '<input type="number" inputmode="numeric" min="0" max="100" value="' + w +
            '" data-stweight="' + esc(c.id) + '" data-stkind="' + kind + '" data-stadded="' + (added ? '1' : '0') +
            '" aria-label="' + (kind === 'chat' ? '聊天状态' : '心情') + '字卡权重">' +
            '<span>权重</span></label>'
        : '<span class="st-badge">' + esc(badge) + '</span>';
      const editBtn = added
        ? '<button class="st-edit" type="button" data-editstatus="1" data-kind="' + kind + '" data-id="' + esc(c.id) + '" aria-label="编辑这张字卡">✎</button>'
        : '';
      const action = switchHtml(!off, 'data-libsc="' + esc(c.id) + '" data-kind="' + kind + '"', off ? '启用这张字卡' : '关闭这张字卡') +
        editBtn +
        (added ? '<button class="st-del" type="button" data-delstatus="' + esc(c.id) + '" data-kind="' + kind + '" aria-label="删除这张字卡">×</button>' : '');
      return '<div class="rp-card lib-card st-card' + (off ? ' off' : '') + '" data-bkey="' + esc(bkey) + '">' + chk + lead +
        '<p>' + esc(c.text) + '</p>' + weightUi + action + '</div>';
    }

    function statusSection(kind, label, list, added){
      /* 旧版自行添加的心情字卡可能缺 group：统一按「自定义」显示，避免徽章和分组筛选对不上 */
      const viewList = kind === 'mood'
        ? list.map(function(c){ return (c && !c.group) ? Object.assign({}, c, { group: '自定义' }) : c; })
        : list;
      const gOff = added ? (viewList.length > 0 && viewList.every(function(c){ return statusOff(kind, c); })) : statusGroupOff(kind);
      const key = 'status:' + kind;
      /* 心情卡带分组（预设七个组 / 导入保留的组），和分类一样可以按组筛 */
      const buckets = kind === 'mood' ? groupBuckets(viewList) : [];
      let gf = kind === 'mood' ? (groupFilter[key] || 'all') : 'all';
      if(kind === 'mood' && gf !== 'all' && !buckets.some(function(b){ return b.name === gf; })) gf = 'all';
      const scoped = gf !== 'all'
        ? viewList.filter(function(c){ return (c.group || '未分组') === gf; })
        : viewList;
      const items = scoped.filter(function(c){ return match(statusSearchText(kind, c)); });
      const on = viewList.filter(function(c){ return !statusOff(kind, c); }).length;
      const rows = items.map(function(c){ return statusRow(kind, c, added); }).join('');
      let count;
      if(query) count = items.length + ' 张';
      else if(!viewList.length) count = '0 张';
      else if(gOff) count = added ? '已关闭' : (on ? '整组已关 · ' + on + ' 张例外' : '已关闭');
      else count = on + ' / ' + viewList.length + ' 启用';
      renderTotal += items.length;
      const switchAttr = added ? 'data-libsg-custom="' + kind + '"' : 'data-libsg="' + kind + '"';
      return '<section class="rp-group lib-cat' + (gOff ? ' off' : '') + (folded[key] ? ' folded' : '') + '" data-fold="' + key + '">' +
        secHead(label, count, viewList.length ? switchHtml(!gOff, switchAttr, gOff ? '启用整组' : '关闭整组') : '') +
        (weightMode && viewList.length ? '<p class="rp-hint st-weight-tip">' + (kind === 'chat'
          ? '聊天状态权重（0–100，默认 5）：系统预设与自行添加都可单独调，数字越大越常被抽到，填 0 不随机出现；按相对比例计算。'
          : '心情权重（0–100，默认 1）：系统预设与自行添加都可单独调，数字越大越常被抽到，填 0 不随机出现；按相对比例计算。') + '</p>' : '') +
        (kind === 'mood' ? groupChips(key, buckets, viewList.length, gf) : '') +
        '<div class="lib-cat-list">' + (rows || '<div class="lib-empty">还没有字卡。</div>') + '</div>' +
        '</section>';
    }

    function addTopHtml(){
      const toneBtns = ADD_TONES.map(function(t){
        const on = addTone === t.tone;
        return '<button class="add-icon' + (on ? ' on' : '') + '" type="button" data-addtone="' + esc(t.tone) +
          '" aria-label="' + esc(t.label) + '" title="' + esc(t.label) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<i class="st-dot tone-' + esc(t.tone) + '"></i></button>';
      }).join('');
      const emojiBtns = ADD_EMOJIS.map(function(em){
        const on = addMoodPick === em;
        return '<button class="add-emoji-btn' + (on ? ' on' : '') + '" type="button" data-addemoji="' + esc(em) +
          '" aria-label="' + esc(em) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(em) + '</button>';
      }).join('');
      return '<div class="rp-card add-card">' +
        '<div class="rp-top"><span class="rp-name">添加字卡</span><span class="rp-badge">状态 / 心情</span></div>' +
        '<div class="rp-fields">' +
          '<textarea class="id-input add-multi' + (addSmall ? ' is-small' : '') + '" id="add-chat" rows="2" spellcheck="false" placeholder="例如：开会中（可贴多行，一行一个）">' + esc(addDraft.chat) + '</textarea>' +
          '<div class="add-ta-meta"><span class="add-lines" id="add-chat-count" aria-live="polite"></span>' +
          '<button class="id-btn add-small-btn' + (addSmall ? ' on' : '') + '" type="button" data-add-small aria-pressed="' + (addSmall ? 'true' : 'false') + '">小字</button></div>' +
          '<div class="add-row"><span class="rp-hint add-note">一行一个，自动去重。</span>' +
          '<button class="id-btn" type="button" data-add="chat">添加状态</button></div>' +
          (weightMode ? '<div class="rp-line"><span class="rp-k">权重<small>0–100，越大越常被抽到；0 不参与随机</small></span>' +
            '<div class="rp-num"><input class="rp-input" type="number" inputmode="numeric" id="add-chat-weight" min="0" max="100" value="' + esc(addDraft.chatWeight) + '"></div></div>' : '') +
          '<div class="add-picker">' +
            '<div class="add-picker-lab"><span>状态图标</span><em id="add-tone-name">' + esc(toneLabel()) + '</em></div>' +
            '<div class="add-icons" role="group" aria-label="选择状态图标">' + toneBtns + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rp-line col">' +
          '<span class="rp-k">心情<small>一个 emoji + 一个词，可一行一条粘贴</small></span>' +
          '<div class="add-row"><input type="search" class="id-input st-emoji-input" id="add-emoji" maxlength="4" placeholder="😊" value="' + esc(addDraft.emoji) + '">' +
          '<span class="rp-hint add-note">每行开头可写 emoji（如 😊 开心），不写就用左边这个。</span></div>' +
          '<textarea class="id-input add-multi' + (addSmall ? ' is-small' : '') + '" id="add-mood" rows="2" spellcheck="false" placeholder="例如：放空（一行一条）">' + esc(addDraft.mood) + '</textarea>' +
          '<div class="add-ta-meta"><span class="add-lines" id="add-mood-count" aria-live="polite"></span>' +
          '<button class="id-btn add-small-btn' + (addSmall ? ' on' : '') + '" type="button" data-add-small aria-pressed="' + (addSmall ? 'true' : 'false') + '">小字</button></div>' +
          '<div class="add-row"><span class="rp-hint add-note">一行一条，自动去重。</span>' +
          '<button class="id-btn" type="button" data-add="mood">添加</button></div>' +
          (weightMode ? '<div class="rp-line"><span class="rp-k">心情权重<small>0–100，默认 1；越大越常被抽到，0 不参与随机</small></span>' +
            '<div class="rp-num"><input class="rp-input" type="number" inputmode="numeric" id="add-mood-weight" min="0" max="100" value="' + esc(addDraft.moodWeight) + '"></div></div>' : '') +
          '<div class="add-picker">' +
            '<div class="add-picker-lab"><span>心情图标</span><em>点选预设 emoji，也可直接输入</em></div>' +
            '<div class="add-emoji-grid" role="group" aria-label="选择心情图标">' + emojiBtns + '</div>' +
          '</div>' +
        '</div>' +
        '</div>';
    }

    function toneLabel(){
      for(let i = 0; i < ADD_TONES.length; i++){
        if(ADD_TONES[i].tone === addTone) return ADD_TONES[i].label;
      }
      return '在线';
    }
    function syncAddPickers(){
      wrap.querySelectorAll('[data-addtone]').forEach(function(b){
        const on = b.dataset.addtone === addTone;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      wrap.querySelectorAll('[data-addemoji]').forEach(function(b){
        const on = b.dataset.addemoji === addMoodPick;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      const tn = $('#add-tone-name', wrap);
      if(tn) tn.textContent = toneLabel();
    }

    function statusWanted(kind){
      const path = kind === 'chat' ? 'status.聊天状态' : 'status.心情';
      return !!query || catFilter === 'all' || catFilter === path;
    }

    function topHtml(){
      const chat = statusWanted('chat')
        ? statusSection('chat', '聊天状态', src === 'added' ? statusRead(statusScopeKey('chat')) : STATUS_CHAT_PRESETS, src === 'added')
        : '';
      const mood = statusWanted('mood')
        ? statusSection('mood', '心情', src === 'added' ? statusRead(statusScopeKey('mood')) : STATUS_MOOD_PRESETS, src === 'added')
        : '';
      return (src === 'added' && addOpen ? addTopHtml() : '') + chat + mood;
    }

    /* ---------------- 查手机 ---------------- */
    function phoneCats(){
      return MAT ? MAT.categories('phone') : [];
    }

    /* 系统预设聊天页：回复预设按关键词存在 reply.* 里，界面统一归到「主字卡」展示；
       底层仍按各自分类记录开关状态，聊天关键词匹配不受影响。 */
    function presetMainPaths(){
      if(!MAT) return ['import.主字卡'];
      const out = ['import.主字卡'];
      MAT.categories('chat').forEach(function(c){
        if(c && c.path && out.indexOf(c.path) < 0) out.push(c.path);
      });
      return out;
    }
    /* 整组开关只作用于回复预设所在的 reply.*：import.主字卡 里还放着用户自行添加的主字卡，
       不能因为关了「系统预设」就把自建字卡一起关掉。 */
    function presetMainGroupPaths(){
      if(!MAT) return [];
      const out = [];
      MAT.categories('chat').forEach(function(c){
        if(c && c.path && out.indexOf(c.path) < 0) out.push(c.path);
      });
      return out;
    }
    function isPresetMain(path){
      return src === 'preset' && grp === 'cards' && path === 'import.主字卡';
    }
    function presetMainItems(){
      if(!MAT) return [];
      const out = [];
      const byText = {};
      presetMainPaths().forEach(function(p){
        (MAT.builtin(p) || []).forEach(function(it){
          const text = cardText(it);
          if(!text) return;
          if(!byText[text]){
            const obj = (it && typeof it === 'object') ? Object.assign({}, it) : { text: text };
            obj._paths = [p];
            byText[text] = obj;
            out.push(obj);
          } else if(byText[text]._paths.indexOf(p) < 0){
            byText[text]._paths.push(p);
          }
        });
      });
      return out;
    }
    function itemPaths(path, it, added){
      if(!added && it && typeof it === 'object' && Array.isArray(it._paths) && it._paths.length) return it._paths;
      return [path];
    }
    function cardOffAt(path, it, added){
      return itemPaths(path, it, added).every(function(p){ return MAT.isCardDisabled(curMatId(), p, it); });
    }

    /* 已读不回原因字卡：显示用户侧文案 + 联系人手机侧文案 + 是否信号阻挡 */
    function quietDisplay(it){
      const raw = cardText(it);
      let s = String(raw || '').trim();
      let ta = it && typeof it === 'object' ? String(it.ta || it.taText || '').trim() : '';
      let block = !!(it && typeof it === 'object' && (it.block || it.quietBlock));
      const blk = /\s*(?:[\[【(（]\s*阻挡\s*[\]】)）]|[|｜]\s*阻挡)\s*$/;
      if(blk.test(s)){ block = true; s = s.replace(blk, '').trim(); }
      let me = s;
      if(!ta){
        const m = s.match(/^(.*?)\s*(?:→|->|｜|\|)\s*(.*)$/);
        if(m){ me = m[1].trim(); ta = m[2].trim(); }
      }
      return { me: me || raw, ta: ta || '', block: block };
    }
    function phoneRow(path, it, added){
      const text = cardText(it);
      const qd = path === 'readno.已读不回原因' ? quietDisplay(it) : null;
      const paths = itemPaths(path, it, added);
      const off = cardOffAt(path, it, added);
      const group = it && typeof it === 'object' && it.group ? it.group : '';
      const thumbSrc = (it && typeof it === 'object' && it.src) ? imgSrc(it.src) : '';
      const thumb = (it && typeof it === 'object' && it.src)
        ? '<button type="button" class="lib-thumb-btn" data-img-preview="1" data-src="' + esc(thumbSrc) + '" data-name="' + esc(text) + '" aria-label="查看大图「' + esc(text) + '」" title="点击查看大图">' +
            '<img class="lib-thumb' + (path === 'import.短信贴纸' ? ' sticker' : '') + '" src="' + esc(thumbSrc) + '" alt="" loading="lazy" decoding="async">' +
          '</button>'
        : '';
      const bkey = path + '::' + MAT.batchKey(it);
      const chk = (batchOn && added)
        ? '<input type="checkbox" class="lib-check" data-bkey="' + esc(bkey) + '"' + (batchSel[bkey] ? ' checked' : '') + ' aria-label="选中这张字卡">'
        : '';
      const editLabel = path === 'moments.截图配文' ? '编辑配文'
        : path === 'import.触碰留言' ? '编辑留言'
        : path === 'import.触碰动作' ? '编辑动作模板' : '编辑这张字卡';
      const editBtn = added
        ? '<button class="st-edit" type="button" data-editcard="1" data-path="' + esc(path) + '" data-id="' + esc(it && it.id || '') + '" data-text="' + esc(text) + '" aria-label="' + editLabel + '">✎</button>'
        : '';
      const action = switchHtml(!off, 'data-libpc="1" data-path="' + esc(path) + '" data-paths="' + esc(paths.join('|')) + '" data-text="' + esc(text) + '"', off ? '启用这张字卡' : '关闭这张字卡') +
        editBtn +
        (added ? '<button class="st-del" type="button" data-delphone="1" data-path="' + esc(path) + '" data-id="' + esc(it && it.id || '') + '" data-text="' + esc(text) + '" aria-label="删除这张字卡">×</button>' : '');
      const voiceRef = (path === 'import.语音' && it && typeof it === 'object') ? String(it.audio || it.src || '') : '';
      const voiceBadge = voiceRef
        ? '<button type="button" class="lib-voice-play" data-play-audio="1" data-audio="' + esc(voiceRef) + '" aria-label="试听语音" aria-pressed="false">▶</button>' +
          '<span class="st-badge lib-group">语音 0:' + String(Math.min(59, Math.max(1, Math.round(Number(it.dur) || 4)))).padStart(2, '0') + '</span>'
        : '';
      const quietBadge = qd && qd.block ? '<span class="st-badge lib-group">信号阻挡</span>' : '';
      const quietTa = qd && qd.ta && qd.ta !== qd.me
        ? '<span class="lib-quiet-ta">联系人手机：' + esc(qd.ta) + '</span>'
        : '';
      return '<div class="rp-card lib-card' + (off ? ' off' : '') + '" data-bkey="' + esc(bkey) + '">' + chk + thumb +
        (group ? '<span class="st-badge lib-group">' + esc(group) + '</span>' : '') + voiceBadge + quietBadge +
        '<p>' + esc(qd ? qd.me : text) + quietTa + '</p>' + action + '</div>';
    }

    function phoneSection(cat, added, showEmpty){
      const mainPreset = !added && isPresetMain(cat.path);
      const all = added ? MAT.importedRaw(curMatId(), cat.path)
        : (mainPreset ? presetMainItems() : (MAT.builtin(cat.path) || []));
      const buckets = added ? unionBuckets(cat.path, groupBuckets(all)) : [];
      let gf = added ? (groupFilter[cat.path] || 'all') : 'all';
      if(added && gf !== 'all' && !buckets.some(function(b){ return b.name === gf; })){
        gf = 'all';
        groupFilter[cat.path] = 'all';
      }
      const scoped = (added && gf !== 'all')
        ? all.filter(function(it){ return (groupOfItem(it) || '未分组') === gf; })
        : all;
      const items = scoped.filter(function(it){ return match(itemSearchText(cat.path, it)); });
      if(!items.length && !showEmpty && gf === 'all') return '';
      const key = cat.path;
      const mainGroupPaths = mainPreset ? presetMainGroupPaths() : [];
      const groupPaths = mainGroupPaths.length ? mainGroupPaths : [cat.path];
      const gOff = groupPaths.every(function(p){ return MAT.isGroupDisabled(curMatId(), p); });
      const on = all.filter(function(it){ return !cardOffAt(cat.path, it, added); }).length;
      let count;
      if(!all.length) count = '0 张';
      else if(query) count = items.length + ' 张';
      else if(gOff) count = on ? '整组已关 · ' + on + ' 张例外' : '已关闭';
      else if(added && gf !== 'all') count = items.length + ' / ' + all.length + ' 张';
      else count = on + ' / ' + all.length + ' 启用';
      const limit = shownLimit(key);
      const shown = items.slice(0, limit);
      const more = items.length - shown.length;
      const rows = shown.map(function(it){ return phoneRow(cat.path, it, added); }).join('');
      const moreHtml = more > 0
        ? '<button class="id-btn lib-more" type="button" data-more="' + esc(key) + '">显示更多（还有 ' + more + ' 张）</button>'
        : '';
      renderTotal += items.length;
      const pgAttr = 'data-libpg="' + esc(cat.path) + '"' +
        (groupPaths.length > 1 ? ' data-libpg-paths="' + esc(groupPaths.join('|')) + '"' : '');
      return '<section class="rp-group lib-cat' + (gOff ? ' off' : '') + (folded[key] ? ' folded' : '') + '" data-fold="' + esc(key) + '">' +
        secHead(catShort(cat.path), count, all.length ? switchHtml(!gOff, pgAttr, gOff ? '启用整组' : '关闭整组') : '') +
        (added ? groupChips(cat.path, buckets, all.length, gf, true) : '') +
        '<div class="lib-cat-list">' + (rows || '<div class="lib-empty">还没有字卡。</div>') + moreHtml + '</div></section>';
    }

    function addPhoneHtml(cats){
      if(!cats.length) return '';
      let cur = cats.find(function(c){ return c.path === catFilter; }) || cats[0];
      let curV = cur.path;
      if(addPhoneV){
        const pi = addPhoneV.indexOf('|');
        const ppath = pi < 0 ? addPhoneV : addPhoneV.slice(0, pi);
        if(cats.some(function(c){ return c.path === ppath; })) curV = addPhoneV;
        else addPhoneV = '';
      }
      const ci = curV.indexOf('|');
      const curPath = ci < 0 ? curV : curV.slice(0, ci);
      const curGroup = ci < 0 ? '' : curV.slice(ci + 1);
      cur = cats.find(function(c){ return c.path === curPath; }) || cur;
      const isCheck = cur.path === 'check.查岗文案';
      const ph = cur.path === 'readno.已读不回原因'
        ? '写原因，如 对方正在想怎么回复 → 正在组织语言…（可贴多行，一行一张）'
        : (isCheck ? '写一句查岗文案，如 怎么还不理我…（可贴多行，一行一张）' : '写一条内容…（可贴多行，一行一张）');
      const curLabel = MAT.pathLabel(cur.path) + (curGroup ? ' · ' + curGroup : '');
      return '<div class="rp-card add-card"><div class="rp-top"><span class="rp-name">' +
          (cats.length === 1 && cats[0].path === 'check.查岗文案' ? '添加查岗文案' : '添加查手机字卡') +
        '</span>' +
        '<span class="rp-badge">' + cats.length + ' 个分类</span></div>' +
        '<div class="rp-fields">' +
          '<button class="id-input" type="button" id="add-phone-cat" data-v="' + esc(curV) + '">' +
            esc(curLabel) + '</button>' +
          '<textarea class="id-input add-multi' + (addSmall ? ' is-small' : '') + '" id="add-phone-text" rows="3" spellcheck="false" placeholder="' + esc(ph) + '">' + esc(addDraft.phone) + '</textarea>' +
          '<div class="add-ta-meta"><span class="add-lines" id="add-phone-count" aria-live="polite"></span>' +
          '<button class="id-btn add-small-btn' + (addSmall ? ' on' : '') + '" type="button" data-add-small aria-pressed="' + (addSmall ? 'true' : 'false') + '">小字</button></div>' +
          '<div class="add-row"><span class="rp-hint add-note" id="add-phone-hint"></span>' +
          '<button class="id-btn" type="button" data-add="phone">添加</button></div>' +
        '</div>' + linkBoxHtml('phone') + '</div>';
    }

    function phoneHtml(){
      if(!MAT) return '<div class="lib-empty">字卡数据模块没有加载。</div>';
      let cats = phoneCats();
      if(app !== 'all') cats = cats.filter(function(c){ return MAT.appOf(c.path) === app; });
      const formCats = cats.slice();
      /* 搜索时跨全部分类，不搜索才按选中的分类单开一节 */
      if(!query && catFilter !== 'all') cats = cats.filter(function(c){ return c.path === catFilter; });
      let html = '';
      if(src === 'added'){
        if(addOpen) html += addPhoneHtml(formCats);
        cats.forEach(function(c){ html += phoneSection(c, true); });
        if(!html) html = '<div class="lib-empty">还没有导入的字卡。<br>支持导入 mochi / 言字卡 / 序字卡 与本机导出的 JSON。<br>点下面的「导入 JSON」试试。</div>';
      } else {
        cats.forEach(function(c){ html += phoneSection(c, false); });
        if(!html) html = '<div class="lib-empty">这个应用下还没有字卡。</div>';
      }
      return html;
    }

    /* ---------------- 聊天字卡 ---------------- */
    /* 两个页签都只展示七个聊天分类；系统预设里的 reply.* 回复卡统一归到「主字卡」下展示 */
    function cardCats(){
      if(!MAT) return [];
      return MAT.categories('cards');
    }
    /* 顶部「触碰」页签只放触碰动作 / 触碰留言两张卡 */
    function touchCats(){
      if(!MAT) return [];
      return MAT.categories('touch');
    }
    /* 当前在「聊天」还是「触碰」分类组里；两组共用同一套列表 / 添加 / 批量逻辑 */
    function listCats(){
      return grp === 'touch' ? touchCats() : cardCats();
    }

    /* 下拉的值是「分类路径|分组」：空分组名＝加进分类不分组，__manage__ 打开分组管理 */
    function selV(sel){ return sel ? String(sel.dataset.v || '') : ''; }
    function cardPickLabel(v){
      const s = String(v || '');
      const i = s.indexOf('|');
      if(i < 0) return s ? MAT.pathLabel(s) : '';
      const tail = s.slice(i + 1);
      return tail === '__manage__' ? '分组管理…' : '└ ' + tail;
    }
    function phoneCatGroupList(path){
      const out = [];
      if(path !== 'check.查岗文案') return out;
      (MAT.builtin(path) || []).forEach(function(it){
        const g = it && typeof it === 'object' && it.group ? String(it.group).trim() : '';
        if(g && out.indexOf(g) < 0) out.push(g);
      });
      MAT.groupList(curMatId(), path).forEach(function(g){ if(g && out.indexOf(g) < 0) out.push(g); });
      return out;
    }
    function phoneCatItems(){
      let cats = phoneCats();
      if(app !== 'all') cats = cats.filter(function(c){ return MAT.appOf(c.path) === app; });
      const out = [];
      cats.forEach(function(c){
        out.push({ value: c.path, label: MAT.pathLabel(c.path) });
        phoneCatGroupList(c.path).forEach(function(g){
          out.push({ value: c.path + '|' + g, label: '└ ' + g });
        });
      });
      return out;
    }
    function phonePick(){
      const sel = $('#add-phone-cat', wrap);
      const v = addPhoneV || (sel ? selV(sel) : '');
      const i = v.indexOf('|');
      return { path: i < 0 ? v : v.slice(0, i), group: i < 0 ? '' : v.slice(i + 1) };
    }
    function cardCatItems(){
      const out = [];
      listCats().forEach(function(c){
        out.push({ value: c.path, label: MAT.pathLabel(c.path) });
        MAT.groupList(curMatId(), c.path).forEach(function(g){
          out.push({ value: c.path + '|' + g, label: '└ ' + g });
        });
        out.push({ value: c.path + '|__manage__', label: '分组管理…' });
      });
      return out;
    }
    function cardPick(){
      const sel = $('#add-card-cat', wrap);
      if(!sel) return null;
      const v = selV(sel);
      const i = v.indexOf('|');
      return {
        path: i < 0 ? v : v.slice(0, i),
        group: i < 0 || v.slice(i + 1) === '__manage__' ? '' : v.slice(i + 1)
      };
    }

    function addCardsHtml(cats){
      if(!cats.length) return '';
      /* 每个分类下面直接列出它已有的分组，选哪行就加进哪个分组 */
      let curV = '';
      if(cats.some(function(c){ return c.path === catFilter; })) curV = catFilter + (addGrp ? '|' + addGrp : '');
      else curV = cats[0].path;
      const curPath = curV.split('|')[0];
      const isActCat = curPath === 'import.触碰动作';
      const isVoiceCat = isChatVoiceCat(curPath);
      const isStickerCat = isChatStickerCat(curPath);
      const isStickerImage = isStickerCat && stickerAddMode === 'image';
      const isEmojiCat = curPath === 'import.emoji';
      const isTouch = grp === 'touch';
      const ph = isVoiceCat ? '语音字卡请在下方上传音频文件…'
        : (isStickerCat
          ? (isStickerImage ? '透明底图片请用下方上传（PNG / WebP 最佳）…' : '写一个 emoji（如 😊，一行一个）…')
          : (isEmojiCat ? '写一个 emoji（如 😊，一行一个）…'
            : (isActCat ? '写动作名，如 捏捏脸…（可贴多行，一行一张）' : '写一张字卡…（可贴多行，一行一张）')));
      const note = isVoiceCat
        ? '选到「└ 分组」就把语音加进分组；只写文字不会发给联系人，真实语音请在下方上传音频。'
        : (isStickerCat
          ? (isStickerImage
            ? '透明底图片：每张图算一枚短信贴纸，下方可多选 PNG / WebP（保留透明通道）；emoji 请切到「一个 emoji」。'
            : '一个 emoji：一行一个（如 😊 / ❤️），只收单个 emoji；短信贴纸面板只显示这里添加的 emoji 和上传的透明底图片，不读取「emoji」分类。')
          : (isEmojiCat
            ? 'emoji 分类只收单个 emoji（如 😊 / ❤️），一行一个；不会显示在短信贴纸面板里，短信贴纸请到「短信贴纸」分类添加。'
            : (isActCat
              ? '选到「└ 分组」就把动作字卡加进分组；一行一个动作名（如 捏捏脸），会自动拼成触碰句和申请问法；想自定义说法，保存后点 ✎ 再改。'
              : '选到「└ 分组」就把字卡加进分组；可整段粘贴，一行一张自动去重；「分组管理…」可新建 / 改名 / 删除。')));
      const modeSwitch = isStickerCat
        ? '<div class="add-row add-stk-switch"><span class="rp-hint add-note">添加类型</span>' +
            '<button class="lib-app' + (isStickerImage ? '' : ' on') + '" type="button" data-stk-mode="emoji">一个 emoji</button>' +
            '<button class="lib-app' + (isStickerImage ? ' on' : '') + '" type="button" data-stk-mode="image">透明底图片</button>' +
          '</div>'
        : '';
      return '<div class="rp-card add-card"><div class="rp-top"><span class="rp-name">' + (isTouch ? '添加触碰字卡' : '添加聊天字卡') + '</span>' +
        '<span class="rp-top-r"><button class="id-btn fs-btn" type="button" data-add-full>全屏批量</button>' +
        '<span class="rp-badge">' + (isTouch ? '动作 / 留言' : '文字 / 图片 / 语音') + '</span></span></div>' +
        '<div class="rp-fields">' +
          '<button class="id-input" type="button" id="add-card-cat" data-v="' + esc(curV) + '">' +
            esc(cardPickLabel(curV)) + '</button>' +
          modeSwitch +
          (isStickerImage
            ? '<div class="add-row"><span class="rp-hint add-note">' + note + '</span></div>'
            : '<textarea class="id-input add-multi' + (addSmall ? ' is-small' : '') + '" id="add-card-text" rows="3" spellcheck="false" placeholder="' + ph + '">' + esc(addDraft.card) + '</textarea>' +
              '<div class="add-ta-meta"><span class="add-lines" id="add-card-count" aria-live="polite"></span>' +
              '<button class="id-btn add-small-btn' + (addSmall ? ' on' : '') + '" type="button" data-add-small aria-pressed="' + (addSmall ? 'true' : 'false') + '">小字</button></div>' +
              '<div class="add-row"><span class="rp-hint add-note">' + note + '</span>' +
              '<button class="id-btn" type="button" data-add="cards">添加</button></div>') +
        '</div>' +
        '<div class="add-row img-tools" data-img-tools hidden>' +
          '<label class="id-btn">' + (isStickerCat ? '上传透明底图片' : '上传图片') + '<input type="file" id="add-card-file" accept="image/*" multiple data-srcmenu="1" class="x-file-off" tabindex="-1" aria-hidden="true"></label>' +
          '<span class="rp-hint add-note">' + (isStickerCat
            ? '每张图算一枚贴纸，可多选透明底 PNG / WebP（保留透明通道）；上传后点短信消息长按「贴表情」即可贴到气泡上。'
            : '可多选，图片会压缩后存在本机；手机上可点「文件管理」按文件夹批量选。') + '</span>' +
        '</div>' +
        '<div class="add-row img-tools" data-voice-tools hidden>' +
          '<label class="id-btn">上传语音<input type="file" id="add-card-audio-file" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.oga,.opus,.flac,.webm,.weba,.amr,.aiff,.aif,.caf,.m4b,.m4r" multiple class="x-file-off" tabindex="-1" aria-hidden="true"></label>' +
          '<span class="rp-hint add-note">可多选音频文件（mp3 / m4a / wav 等），只存在本机；联系人只会发这里上传的真实语音。</span>' +
        '</div>' +
        linkBoxHtml('cards') + '</div>';
    }

    function cardsHtml(){
      if(!MAT) return '<div class="lib-empty">字卡数据模块没有加载。</div>';
      const allCats = listCats();
      const cats = (query || catFilter === 'all') ? allCats : allCats.filter(function(c){ return c.path === catFilter; });
      const showEmpty = !query;
      let html = '';
      if(src === 'added'){
        if(addOpen) html += addCardsHtml(allCats);
        cats.forEach(function(c){ html += phoneSection(c, true, showEmpty); });
      } else {
        cats.forEach(function(c){ html += phoneSection(c, false, showEmpty); });
      }
      return html;
    }

    /* ---------------- 应用筛选 ---------------- */
    function drawAppBar(){
      if(!MAT || grp !== 'phone'){ appBar.hidden = true; appBar.innerHTML = ''; return; }
      appBar.hidden = false;
      const cats = phoneCats();
      const apps = MAT.APP_ORDER.filter(function(a){
        return cats.some(function(c){ return MAT.appOf(c.path) === a; });
      });
      if(app !== 'all' && apps.indexOf(app) < 0) app = 'all';
      appBar.innerHTML = ['all'].concat(apps).map(function(a){
        const label = a === 'all' ? '全部' : MAT.appLabel(a);
        return '<button class="lib-app' + (app === a ? ' on' : '') + '" type="button" data-libapp="' + a + '">' + esc(label) + '</button>';
      }).join('');
    }

    function catChips(){
      if(grp === 'cards' || grp === 'touch'){
        return listCats().map(function(c){ return { id: c.path, label: catShort(c.path) }; });
      }
      if(grp === 'top'){
        return [
          { id: 'status.聊天状态', label: '聊天状态' },
          { id: 'status.心情', label: '心情' }
        ];
      }
      if(grp === 'phone'){
        if(app === 'all') return [];
        return phoneCats()
          .filter(function(c){ return MAT.appOf(c.path) === app; })
          .map(function(c){ return { id: c.path, label: catShort(c.path) }; });
      }
      return [];
    }

    /* 分类药丸上的计数：显示「启用/总数」（全开时只显示总数）；搜索时显示命中数 */
    function catCounts(path){
      if(grp === 'top'){
        const kind = path === 'status.心情' ? 'mood' : 'chat';
        const list = src === 'added'
          ? statusRead(statusScopeKey(kind))
          : (kind === 'chat' ? STATUS_CHAT_PRESETS : STATUS_MOOD_PRESETS);
        const on = list.filter(function(c){ return !statusOff(kind, c); }).length;
        return on === list.length ? String(list.length) : on + '/' + list.length;
      }
      if(!MAT) return '0';
      const list = src === 'added' ? MAT.importedRaw(curMatId(), path)
        : (isPresetMain(path) ? presetMainItems() : (MAT.builtin(path) || []));
      const on = list.filter(function(it){ return !cardOffAt(path, it, src === 'added'); }).length;
      return on === list.length ? String(list.length) : on + '/' + list.length;
    }
    function catHits(path){
      if(grp === 'top'){
        const kind = path === 'status.心情' ? 'mood' : 'chat';
        const list = src === 'added'
          ? statusRead(statusScopeKey(kind))
          : (kind === 'chat' ? STATUS_CHAT_PRESETS : STATUS_MOOD_PRESETS);
        return list.filter(function(c){ return match(statusSearchText(kind, c)); }).length;
      }
      if(!MAT) return 0;
      const list = src === 'added' ? MAT.importedRaw(curMatId(), path)
        : (isPresetMain(path) ? presetMainItems() : (MAT.builtin(path) || []));
      return list.filter(function(it){ return match(itemSearchText(path, it)); }).length;
    }

    function drawCatBar(){
      if(!MAT && grp !== 'top'){ catBar.hidden = true; catBar.innerHTML = ''; return; }
      const chips = catChips();
      if(!chips.length){
        catBar.hidden = true;
        catBar.innerHTML = '';
        catFilter = 'all';
        return;
      }
      if(!query && (catFilter === 'all' || !chips.some(function(c){ return c.id === catFilter; }))){
        /* 默认落在第一类有卡片的分类上，别一进来就是空分类（导入表情包后尤其明显） */
        let pick = chips[0];
        const hit = chips.find(function(c){ return catHits(c.id) > 0; });
        if(hit) pick = hit;
        catFilter = pick ? pick.id : 'all';
      }
      catBar.hidden = false;
      catBar.innerHTML = chips.map(function(c){
        const n = query ? catHits(c.id) : catCounts(c.id);
        return '<button class="lib-app' + (!query && catFilter === c.id ? ' on' : '') + '" type="button" data-libcat="' + esc(c.id) + '">' +
          esc(c.label) + '<em class="lib-cn">' + esc(n) + '</em></button>';
      }).join('');
    }

    /* ---------------- 整体绘制 ---------------- */
    /* 批量管理作用在当前可见的分类上（跟筛选 / 应用 / 搜索一致） */
    function currentPaths(){
      if(grp === 'top'){
        const out = [];
        if(statusWanted('chat')) out.push('status.聊天状态');
        if(statusWanted('mood')) out.push('status.心情');
        return out;
      }
      if(!MAT) return [];
      if(grp === 'cards' || grp === 'touch'){
        return (query || catFilter === 'all') ? listCats().map(function(c){ return c.path; }) : [catFilter];
      }
      if(grp === 'phone'){
        let cats = phoneCats();
        if(app !== 'all') cats = cats.filter(function(c){ return MAT.appOf(c.path) === app; });
        if(!query && catFilter !== 'all') cats = cats.filter(function(c){ return c.path === catFilter; });
        return cats.map(function(c){ return c.path; });
      }
      return [];
    }
    function batchBarHtml(paths){
      const n = Object.keys(batchSel).length;
      /* 聊天状态字卡没有分组概念，只显示聊天状态时藏掉移动控件 */
      const canMove = (paths || []).some(function(p){
        const sk = statusKindOfPath(p);
        return !sk || sk === 'mood';
      });
      return '<div class="batch-bar">' +
        '<b>已选 ' + n + ' 张</b>' +
        (canMove
          ? '<button class="id-input" type="button" id="batch-move" aria-label="移动到分组" data-v="">移动到分组…</button>' +
            '<button class="id-btn" type="button" data-batch-move>移动</button>'
          : '') +
        '<button class="id-btn danger" type="button" data-batch-del>删除所选</button>' +
        '<button class="id-btn" type="button" data-batch-all>全选</button>' +
        '<button class="id-btn" type="button" data-batch-exit>退出批量</button>' +
        '</div>';
    }
    /* 勾选键里出现的分类（path::键），移动 / 删除按分类逐个处理 */
    function selPaths(){
      const out = [];
      Object.keys(batchSel).forEach(function(k){
        const i = k.indexOf('::');
        const p = i > 0 ? k.slice(0, i) : '';
        if(p && out.indexOf(p) < 0) out.push(p);
      });
      return out;
    }
    function captureFocusControl(){
      const ae = document.activeElement;
      if(!ae || !wrap.contains(ae) || (ae.closest && ae.closest('.lib-modal'))) return null;
      const simple = ['data-libsrc', 'data-libgrp', 'data-libcat', 'data-libapp', 'data-libscope', 'data-libcid', 'data-gname', 'data-gpick', 'data-gmanage', 'data-libweight', 'data-more'];
      for(let i = 0; i < simple.length; i++){
        if(ae.hasAttribute && ae.hasAttribute(simple[i])) return { attr: simple[i], val: ae.getAttribute(simple[i]) };
      }
      if(ae.hasAttribute && ae.hasAttribute('data-libsc')) return { attr: 'data-libsc', val: ae.getAttribute('data-libsc'), kind: ae.getAttribute('data-kind') || '' };
      if(ae.hasAttribute && ae.hasAttribute('data-libpc')) return { attr: 'data-libpc', val: ae.getAttribute('data-path') || '', text: ae.getAttribute('data-text') || '' };
      if(ae.hasAttribute && ae.hasAttribute('data-libsg')) return { attr: 'data-libsg', val: ae.getAttribute('data-libsg') };
      if(ae.hasAttribute && ae.hasAttribute('data-libsg-custom')) return { attr: 'data-libsg-custom', val: ae.getAttribute('data-libsg-custom') };
      if(ae.hasAttribute && ae.hasAttribute('data-libpg')) return { attr: 'data-libpg', val: ae.getAttribute('data-libpg') || '' };
      return null;
    }
    function restoreFocusControl(f){
      if(!f) return;
      let hit = null;
      const list = wrap.querySelectorAll('[' + f.attr + ']');
      for(let i = 0; i < list.length; i++){
        const el = list[i];
        if(f.attr === 'data-libsc'){
          if((el.getAttribute('data-libsc') || '') === f.val && (el.getAttribute('data-kind') || '') === f.kind){ hit = el; break; }
        } else if(f.attr === 'data-libpc'){
          if((el.getAttribute('data-path') || '') === f.val && (el.getAttribute('data-text') || '') === f.text){ hit = el; break; }
        } else if((el.getAttribute(f.attr) || '') === f.val){ hit = el; break; }
      }
      if(hit){
        setTimeout(function(){
          if(hit.isConnected){ try { hit.focus({ preventScroll: true }); } catch(e) { try { hit.focus(); } catch(er) {} } }
        }, 0);
      }
    }

    function draw(){
      const focusInfo = captureFocusControl();
      wrap.querySelectorAll('[data-libsrc]').forEach(function(b){ b.classList.toggle('on', b.dataset.libsrc === src); });
      wrap.querySelectorAll('[data-libgrp]').forEach(function(b){ b.classList.toggle('on', b.dataset.libgrp === grp); });
      const scopeBox = $('#lib-scope-tabs', wrap);
      if(scopeBox){
        scopeBox.hidden = src !== 'added';
        scopeBox.querySelectorAll('[data-libscope]').forEach(function(b){ b.classList.toggle('on', b.dataset.libscope === scope); });
        const hint = $('#lib-scope-hint', wrap);
        if(hint){
          let nm = '当前联系人';
          try { if(window.Y && Y.contacts) nm = Y.contacts.contactName(contactMid) || nm; } catch(e) {}
          hint.textContent = scope === 'public'
            ? '公用字卡：所有联系人都能抽到；切到「专属字卡」可给当前联系人单独添加。'
            : '专属字卡：只给「' + nm + '」使用，其他联系人看不到也抽不到。';
        }
        const contactBox = $('#lib-contact-tabs', wrap);
        if(contactBox){
          let list = [];
          try { list = (window.Y && Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch(e) { list = []; }
          const show = src === 'added' && scope === 'exclusive' && list.length > 1;
          contactBox.hidden = !show;
          if(show){
            contactBox.innerHTML = '<span class="lib-tiny lib-contact-k">专属联系人</span>' + list.map(function(c){
              let nm = c.name || c.id || '联系人';
              try { if(window.Y && Y.contacts && Y.contacts.name) nm = Y.contacts.name(c.id, 'sms') || nm; } catch(e) {}
              return '<button type="button" class="contact-switch-chip' + (c.id === contactMid ? ' on' : '') + '" data-libcid="' + esc(c.id) + '">' + esc(nm) + '</button>';
            }).join('');
          }
        }
      }
      drawAppBar();
      drawCatBar();
      renderTotal = 0;
      secNo = 0;
      let inner = (grp === 'cards' || grp === 'touch') ? cardsHtml() : grp === 'top' ? topHtml() : phoneHtml();
      if(batchOn && src === 'added') inner = batchBarHtml(currentPaths()) + inner;
      body.innerHTML = inner;
      if(previewAudioBtn && !previewAudioBtn.isConnected) stopPreviewAudio();
      if(grp === 'top') syncAddPickers();
      if(src === 'added' && addOpen) updateAddCounts();
      const lc = $('#lib-count', wrap);
      if(lc) lc.textContent = renderTotal + ' 张';
      const weightBtn = grp === 'top'
        ? '<button class="id-btn' + (weightMode ? ' dark' : '') + '" type="button" data-libweight>' + (weightMode ? '隐藏权重' : '调整权重') + '</button>'
        : '';
      if(src === 'added'){
        tools.innerHTML = '<button class="id-btn" type="button" data-add-toggle>' + (addOpen ? '收起添加' : '＋ 添加字卡') + '</button>' +
          '<button class="id-btn' + (batchOn ? ' dark' : '') + '" type="button" data-batch-toggle>' + (batchOn ? '退出批量' : '批量管理') + '</button>' +
          '<button class="id-btn" type="button" data-import-json title="支持 mochi / 言字卡 / 序字卡 与本机导出的 JSON">导入 JSON</button>' +
          '<button class="id-btn" type="button" data-import-txt>导入 TXT</button>' +
          '<button class="id-btn" type="button" data-export-json' + (exporting ? ' disabled' : '') + '>' + (exporting ? '导出中…' : '导出 JSON') + '</button>' +
          '<button class="id-btn danger" type="button" data-clear-custom>清空全部</button>' +
          weightBtn +
          '<span class="rp-hint lib-tiny">当前：' + (scope === 'exclusive' ? '专属字卡' : '公用字卡') + '。导出的是当前范围（' + (scope === 'exclusive' ? '专属 · ' + esc(contactNameOf(contactMid)) : '公用') + '）的全部自行添加字卡与开关 / 权重设置；导入 JSON 支持 mochi / 言字卡 / 序字卡 以及本机导出的 JSON，预览里可切换导入到公用或专属；TXT 一行一张，可【分类】；导入前可预览分组</span>';
      } else {
        tools.innerHTML = '<span class="rp-hint lib-tiny">' + (grp === 'top'
          ? '关闭的预设字卡不会出现在聊天顶部栏。'
          : grp === 'cards'
            ? '关闭的预设字卡不会参与聊天。'
            : grp === 'touch'
              ? '关闭的预设字卡不会出现在触碰应用里。'
              : '关闭的预设字卡不会再出现在查手机内容 / 发圈配文 / 查岗里。') + '</span>' + weightBtn;
      }
      if(grp === 'phone' && src === 'added') updatePhoneHint();
      syncLinkBoxes();
      restoreFocusControl(focusInfo);
    }

    function updatePhoneHint(){
      if(!MAT) return;
      const sel = $('#add-phone-cat', wrap);
      const hint = $('#add-phone-hint', wrap);
      if(!sel || !hint) return;
      const pick = phonePick();
      const cat = MAT.PATHS.find(function(p){ return p.path === pick.path; }) || { kind: 'text' };
      if(cat.path === 'check.查岗文案'){
        hint.textContent = '写一句查岗文案；分组决定用在哪：开场查岗 / 未回追问 / 收网反馈；不选分组默认算开场。可多行，一行一张。';
        return;
      }
      if(cat.path === 'readno.已读不回原因'){
        hint.textContent = '写原因；可用「你看到的 → 联系人手机看到的」分开两边，句末加 | 阻挡 会真的挡下消息。可多行，一行一张。';
        return;
      }
      const map = {
        text: '一句话，一行一张，可整段粘贴。会进入对应应用的随机池。',
        photo: '格式：名字|备注（一行一张）'
      };
      hint.textContent = map[cat.kind] || map.text;
    }

    /* ---------------- 添加 / 删除 ---------------- */
    function addChatStatus(){
      const input = $('#add-chat', wrap);
      const lines = addLines(input ? input.value : '').map(function(x){ return x.slice(0, 12); }).filter(Boolean);
      if(!lines.length) return;
      const weightInput = $('#add-chat-weight', wrap);
      const weight = weightNum(weightInput && weightInput.value, 5);
      const seen = {};
      statusChatCards(statusScopeKey('chat')).forEach(function(c){ seen[c.text] = 1; });
      const list = statusRead(statusScopeKey('chat'));
      const added = [];
      lines.forEach(function(text){
        if(seen[text]) return;
        seen[text] = 1;
        const item = { id: statusUid(), text: text, tone: addTone || 'online', weight: weight, system: false };
        list.push(item);
        added.push(item);
      });
      const dups = lines.length - added.length;
      if(!added.length){
        if(lines.length === 1) H.toast('已经有这张字卡了');
        else H.toast('已添加 0 个聊天状态：' + dups + ' 个重复已自动去重跳过', 3000);
        return;
      }
      statusWrite(statusScopeKey('chat'), list);
      notifyStatus();
      addDraft.chat = '';
      if(input && typeof input.blur === 'function') input.blur();
      draw();
      if(added.length === 1 && !dups) H.toast('已添加聊天状态');
      else H.toast('已添加 ' + added.length + ' 个聊天状态' +
        (dups ? '，自动去重跳过 ' + dups + ' 个重复' : ''), dups ? 3000 : 1800);
    }

    function parseMoodLine(raw, fallbackEmoji){
      const s = String(raw || '').trim();
      if(!s) return null;
      let emoji = '', text = '';
      const m = s.match(/^(\S+?)\s*[|｜]\s*(.+)$/);
      if(m){ emoji = m[1]; text = m[2]; }
      else {
        const pe = s.match(/^([^\sA-Za-z0-9\u4e00-\u9fff]+)\s*([\s\S]+)$/);
        if(pe){ emoji = pe[1]; text = pe[2]; }
        else { emoji = fallbackEmoji; text = s; }
      }
      emoji = (emoji || fallbackEmoji || '💬').trim().slice(0, 4) || '💬';
      text = text.replace(/\s+/g, ' ').trim().slice(0, 8);
      return text ? { emoji: emoji, text: text } : null;
    }

    function addMood(){
      const input = $('#add-mood', wrap);
      const emojiInput = $('#add-emoji', wrap);
      const fallbackEmoji = ((emojiInput && emojiInput.value.trim()) || addMoodPick || '💬').slice(0, 4) || '💬';
      const lines = addLines(input ? input.value : '');
      if(!lines.length) return;
      const weightInput = $('#add-mood-weight', wrap);
      const weight = weightNum(weightInput && weightInput.value, 1);
      const seen = {};
      statusMoodCards(statusScopeKey('mood')).forEach(function(c){ seen[c.emoji + '|' + c.text] = 1; });
      const list = statusRead(statusScopeKey('mood'));
      const added = [];
      let valid = 0;
      lines.forEach(function(raw){
        const parsed = parseMoodLine(raw, fallbackEmoji);
        if(!parsed) return;
        valid++;
        const key = parsed.emoji + '|' + parsed.text;
        if(seen[key]) return;
        seen[key] = 1;
        const item = { id: statusUid(), text: parsed.text, emoji: parsed.emoji, group: '自定义', weight: weight, system: false };
        list.push(item);
        added.push(item);
      });
      if(!valid){ H.toast('先写一个心情'); if(input) input.focus(); return; }
      const dups = valid - added.length;
      if(!added.length){
        if(valid === 1) H.toast('已经有这张字卡了');
        else H.toast('已添加 0 个心情：' + dups + ' 个重复已自动去重跳过', 3000);
        return;
      }
      statusWrite(statusScopeKey('mood'), list);
      notifyStatus();
      addDraft.mood = '';
      if(input && typeof input.blur === 'function') input.blur();
      draw();
      if(added.length === 1 && !dups) H.toast('已添加心情');
      else H.toast('已添加 ' + added.length + ' 个心情' +
        (dups ? '，自动去重跳过 ' + dups + ' 个重复' : ''), dups ? 3000 : 1800);
    }

    /* 一个 emoji 判定：组合 emoji 算一个，并排多个或夹其他文字不算 */
    function isSingleEmoji(raw){
      const s = String(raw == null ? '' : raw).trim();
      if(!s) return false;
      let parts = null;
      try {
        if(typeof Intl !== 'undefined' && Intl.Segmenter){
          parts = [];
          const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s);
          for(const it of seg) parts.push(it.segment);
        }
      } catch(e) { parts = null; }
      if(!parts){
        parts = s.match(/(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D(?:\p{Extended_Pictographic}|\p{Regional_Indicator})|[\u{E0020}-\u{E007F}])*/gu) || [];
        if(parts.join('') !== s) return false;
      }
      if(parts.length !== 1) return false;
      return /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(parts[0]);
    }
    /* 添加面板的「一行一张」：整段粘贴后按换行拆开，空行忽略 */
    function addLines(raw){
      return String(raw || '').split(/\r?\n/).map(function(x){ return x.trim(); }).filter(Boolean);
    }
    function updateAddCounts(){
      [
        ['#add-card-text', '#add-card-count'],
        ['#add-phone-text', '#add-phone-count'],
        ['#add-chat', '#add-chat-count'],
        ['#add-mood', '#add-mood-count']
      ].forEach(function(pair){
        const ta = $(pair[0], wrap), c = $(pair[1], wrap);
        if(!ta || !c) return;
        const n = addLines(ta.value).length;
        c.textContent = n ? ('一行一张 · 已写 ' + n + ' 行') : '';
      });
    }
    function syncAddSmall(){
      wrap.querySelectorAll('textarea.add-multi').forEach(function(ta){ ta.classList.toggle('is-small', addSmall); });
      wrap.querySelectorAll('[data-add-small]').forEach(function(b){
        b.classList.toggle('on', addSmall);
        b.setAttribute('aria-pressed', addSmall ? 'true' : 'false');
      });
    }
    async function addPhone(){
      if(!MAT || committing) return;
      const sel = $('#add-phone-cat', wrap);
      const ta = $('#add-phone-text', wrap);
      if(!sel || !ta) return;
      const pick = phonePick();
      const cat = MAT.PATHS.find(function(p){ return p.path === pick.path; }) || { path: pick.path, kind: 'text' };
      const lines = addLines(ta.value).map(function(x){ return x.slice(0, 180); }).filter(Boolean);
      if(!lines.length){ H.toast('先写一点内容'); ta.focus(); return; }
      const seen = {};
      MAT.importedRaw(curMatId(), cat.path).forEach(function(it){
        const t = String(cardText(it) || '').trim();
        if(t) seen[t] = 1;
        const raw = it && typeof it === 'object' && it.text ? String(it.text).trim() : '';
        if(raw) seen[raw] = 1;
      });
      const batch = [];
      lines.forEach(function(text){
        const parsed = MAT.parseLine(cat.kind, { text: text }) || { text: text };
        const key = cardText(parsed) || text;
        if(seen[key] || seen[text]) return;
        seen[key] = 1;
        seen[text] = 1;
        if(pick.group) parsed.group = pick.group;
        batch.push({ path: cat.path, item: parsed });
      });
      const dups = lines.length - batch.length;
      if(!batch.length){
        if(lines.length === 1) H.toast('这个分类里已经有一张一样的字卡了');
        else H.toast('已添加 0 张字卡：' + dups + ' 张重复字卡已自动去重跳过', 3000);
        return;
      }
      committing = true;
      try {
        const wr = await MAT.addTextBatchAsync(curMatId(), batch);
        if(!wr || !wr.saved){
          H.toast('这次没有保存，请稍后再试', 4200);
          return;
        }
        if(typeof ta.blur === 'function') ta.blur();
        ta.value = '';
        addDraft.phone = '';
        draw();
        if(batch.length === 1 && !dups){
          H.toast(pick.group ? '已添加到「' + pick.group + '」' : '已添加字卡');
        } else {
          H.toast('已添加 ' + batch.length + ' 张字卡' +
            (dups ? '，自动去重跳过 ' + dups + ' 张重复' : ''), dups ? 3000 : 1800);
        }
      } catch(e) {
        H.toast('字卡保存出错了，这次没有添加', 3200);
      } finally {
        committing = false;
      }
    }

    /* ---------------- 全屏批量添加聊天字卡 ----------------
       一行一张字卡：把大段文本粘贴进来，一次写进选中的分类 / 分组。 */
    function fsPick(){
      const sel = $('#fs-add-cat', wrap);
      const v = sel ? selV(sel) : '';
      const i = v.indexOf('|');
      return { path: i < 0 ? v : v.slice(0, i), group: i < 0 || v.slice(i + 1) === '__manage__' ? '' : v.slice(i + 1) };
    }
    function fsCount(){
      const ta = $('#fs-add-text', wrap);
      const n = ta ? ta.value.split('\n').filter(function(x){ return x.trim(); }).length : 0;
      const c = $('#fs-add-count', wrap);
      const isAct = fsPick().path === 'import.触碰动作';
      const tipAct = '一行一个动作名即可';
      if(c) c.textContent = n
        ? ('已写 ' + n + ' 行 · 每行一张' + (isAct ? ' · ' + tipAct : ''))
        : (isAct ? '一行一张 · ' + tipAct : '一行一张，空行忽略');
    }
    function openFullAdd(){
      if(!MAT) return;
      const pick0 = cardPick();
      const cats = listCats();
      const curV = pick0 && pick0.path ? pick0.path + (pick0.group ? '|' + pick0.group : '')
        : (cats.length ? cats[0].path : '');
      closeFullAdd();
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card fs-add">' +
        '<header><b>全屏批量添加</b><span>每行一张字卡 · 重复自动跳过</span></header>' +
        '<div class="fs-body">' +
          '<button class="id-input" type="button" id="fs-add-cat" data-v="' + esc(curV) + '">' +
            esc(cardPickLabel(curV)) + '</button>' +
          '<textarea class="id-input add-multi' + (addSmall ? ' is-small' : '') + '" id="fs-add-text" spellcheck="false" placeholder="一行一张字卡…&#10;把批量文本整段贴进来，点右下角「添加」"></textarea>' +
        '</div>' +
        '<footer><span class="rp-hint" id="fs-add-count">一行一张，空行忽略</span>' +
        '<button class="id-btn add-small-btn' + (addSmall ? ' on' : '') + '" type="button" data-add-small aria-pressed="' + (addSmall ? 'true' : 'false') + '">小字</button>' +
        '<button class="id-btn" type="button" data-fs-cancel>关闭</button>' +
        '<button class="id-btn pv-ok" type="button" data-fs-add>添加</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      fullAddOv = ov;
      fsCount();
      bindOverlay(ov, closeFullAdd, { initialFocus: function(){ return $('#fs-add-text', ov); } });
    }
    function closeFullAdd(){
      if(fullAddOv){ unbindOverlay(fullAddOv); fullAddOv = null; }
    }
    async function commitFullAdd(){
      if(!MAT || committing) return;
      const pick = fsPick();
      const ta = $('#fs-add-text', wrap);
      if(!pick || !pick.path || !ta) return;
      const lines = ta.value.split('\n').map(function(x){ return x.trim().slice(0, 180); }).filter(Boolean);
      if(isChatVoiceCat(pick.path)){ H.toast('语音字卡请回到添加面板上传音频文件'); return; }
      if(pick.path === 'import.表情包' || pick.path === 'import.图片'){ H.toast('表情包 / 图片字卡需要上传图片或导入图片链接，这里只能添加文字卡', 3600); return; }
      if(!lines.length){ H.toast('先写几张字卡，一行一张'); ta.focus(); return; }
      if(isChatStickerCat(pick.path) && lines.some(function(t){ return !isSingleEmoji(t); })){
        H.toast('短信贴纸批量添加只支持一行一个 emoji；透明底图片请回到添加面板上传', 3600);
        return;
      }
      if(pick.path === 'import.emoji' && lines.some(function(t){ return !isSingleEmoji(t); })){
        H.toast('emoji 分类一行只能写一个 emoji（多个 emoji 或文字不行）', 3000);
        return;
      }
      if(pick.path === 'import.触碰动作'){
        const builtinLabels = {};
        (MAT.builtin(pick.path) || []).forEach(function(it){ builtinLabels[cardText(it)] = 1; });
        const overrides = [];
        lines.forEach(function(t){
          const label = String(t || '').trim();
          if(label && builtinLabels[label] && overrides.indexOf(label) < 0) overrides.push(label);
        });
        if(overrides.length && H.confirm){
          let go = false;
          try {
            go = await H.confirm('覆盖系统预设动作', '这些动作会覆盖系统预设模板：' + overrides.join('、') + '。确定继续吗？', '覆盖');
          } catch(e) { go = false; }
          if(!go) return;
        }
      }
      const seen = {};
      MAT.importedRaw(curMatId(), pick.path).forEach(function(it){ seen[String(cardText(it) || '').trim()] = 1; });
      const batch = [];
      const isActPath = pick.path === 'import.触碰动作';
      lines.forEach(function(t){
        const label = isActPath ? String(t || '').trim().slice(0, 180) : t;
        if(!label || seen[label]) return;
        seen[label] = 1;
        const item = { text: label };
        if(pick.group) item.group = pick.group;
        batch.push({ path: pick.path, item: item });
      });
      const dups = lines.length - batch.length;
      /* 收起批量输入框时键盘跟着落下，避免提示被键盘挡住 */
      if(typeof ta.blur === 'function') ta.blur();
      if(!batch.length){
        H.toast('已添加 0 张字卡：' + dups + ' 张重复字卡已自动去重跳过', 3000);
        return;
      }
      committing = true;
      try {
        const wr = await MAT.addTextBatchAsync(curMatId(), batch);
        if(!wr || !wr.saved){
          H.toast('这次没有保存，请稍后再试', 4200);
          return;
        }
        catFilter = pick.path;
        closeFullAdd();
        draw();
        H.toast('已添加 ' + batch.length + ' 张字卡' +
          (dups ? '，自动去重跳过 ' + dups + ' 张重复' : ''), dups ? 3000 : 1800);
      } catch(e) {
        H.toast('字卡保存出错了，这次没有添加', 3200);
      } finally {
        committing = false;
      }
    }

    async function addChatCard(){
      if(!MAT || committing) return;
      const pick = cardPick();
      const ta = $('#add-card-text', wrap);
      if(!pick || !ta) return;
      const path = pick.path;
      if(isChatVoiceCat(path)){ H.toast('语音字卡请在下方上传音频文件'); ta.focus(); return; }
      if(isChatStickerCat(path) && stickerAddMode === 'image'){ H.toast('透明底图片请用下方「上传透明底图片」添加'); ta.focus(); return; }
      const lines = addLines(ta.value);
      if(!lines.length){ H.toast(isChatStickerCat(path) ? '写一个 emoji' : '先写一张字卡'); ta.focus(); return; }
      if(isChatStickerCat(path) && lines.some(function(t){ return !isSingleEmoji(t); })){
        H.toast('短信贴纸 emoji 只能写一个 emoji（多个 emoji 或文字不行）', 3000);
        ta.focus();
        return;
      }
      if(path === 'import.emoji' && lines.some(function(t){ return !isSingleEmoji(t); })){
        H.toast('emoji 分类只能写一个 emoji（多个 emoji 或文字不行）', 3000);
        ta.focus();
        return;
      }
      const isActPath = path === 'import.触碰动作';
      const parsedLines = [];
      lines.forEach(function(t){
        /* 触碰动作只写动作名即可；详细模板（对我的说法 / 对TA的说法 / 申请问法）保存后点 ✎ 再改 */
        const text = String(t || '').trim().slice(0, 180);
        if(text) parsedLines.push({ label: text, item: { text: text } });
      });
      if(!parsedLines.length){ H.toast('先写一张字卡'); ta.focus(); return; }
      if(isActPath){
        const builtinLabels = {};
        (MAT.builtin(path) || []).forEach(function(it){ builtinLabels[cardText(it)] = 1; });
        const overrides = [];
        parsedLines.forEach(function(x){
          if(builtinLabels[x.label] && overrides.indexOf(x.label) < 0) overrides.push(x.label);
        });
        if(overrides.length && H.confirm){
          let go = false;
          try {
            go = await H.confirm('覆盖系统预设动作', '这些动作会覆盖系统预设模板：' + overrides.join('、') + '。确定继续吗？', '覆盖');
          } catch(e) { go = false; }
          if(!go) return;
        }
      }
      const seen = {};
      MAT.importedRaw(curMatId(), path).forEach(function(it){ seen[String(cardText(it) || '').trim()] = 1; });
      const batch = [];
      parsedLines.forEach(function(x){
        if(seen[x.label]) return;
        seen[x.label] = 1;
        const item = Object.assign({}, x.item);
        if(pick.group) item.group = pick.group;
        batch.push({ path: path, item: item });
      });
      const dups = lines.length - batch.length;
      if(!batch.length){
        if(lines.length === 1) H.toast('这个分类里已经有一张一样的字卡了');
        else H.toast('已添加 0 张字卡：' + dups + ' 张重复字卡已自动去重跳过', 3000);
        return;
      }
      committing = true;
      try {
        const wr = await MAT.addTextBatchAsync(curMatId(), batch);
        if(!wr || !wr.saved){
          H.toast('这次没有保存，请稍后再试', 4200);
          return;
        }
        if(typeof ta.blur === 'function') ta.blur();
        ta.value = '';
        addDraft.card = '';
        draw();
        if(batch.length === 1 && !dups){
          H.toast(pick.group ? '已添加到「' + pick.group + '」' : '已添加字卡');
        } else {
          H.toast('已添加 ' + batch.length + ' 张字卡' +
            (dups ? '，自动去重跳过 ' + dups + ' 张重复' : ''), dups ? 3000 : 1800);
        }
      } catch(e) {
        H.toast('字卡保存出错了，这次没有添加', 3200);
      } finally {
        committing = false;
      }
    }

    /* 本地上传：表情包 / 图片。图存 IndexedDB，字卡里只留 mref 地址。
       · 同一次选择 / 两次触发重复投递、以及库里已有的同一张图，按内容指纹跳过；
       · 整批一次 addTextBatchAsync 落盘：以前逐张 addText，素材库一超过
         localStorage 阈值就会在异步落盘的空隙读到旧副本，前面的图被覆盖丢失。 */
    /* 透明底贴纸：保留透明通道（不能走 compressImage 的 JPEG），小图原样存，大图等比缩到 512 内再导出 WebP / PNG */
    function readStickerData(file){
      return new Promise(function(resolve){
        const r = new FileReader();
        r.onload = function(){
          const src = String(r.result || '');
          if(!src){ resolve(''); return; }
          const type = String((file && file.type) || '').toLowerCase();
          if(type === 'image/svg+xml' || type === 'image/gif' || (Number(file && file.size) || 0) <= 180 * 1024){
            resolve(src);
            return;
          }
          const img = new Image();
          img.onload = function(){
            try {
              const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
              const k = Math.min(1, 512 / Math.max(iw, ih));
              const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
              const cv = document.createElement('canvas');
              cv.width = w; cv.height = h;
              const ctx = cv.getContext('2d');
              ctx.imageSmoothingEnabled = true;
              if(ctx.imageSmoothingQuality !== undefined) ctx.imageSmoothingQuality = 'high';
              ctx.clearRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              let out = '';
              try { out = cv.toDataURL('image/webp', 0.92); } catch(e) { out = ''; }
              if(!out || out.indexOf('data:image/webp') !== 0){
                try { out = cv.toDataURL('image/png'); } catch(e) { out = ''; }
              }
              resolve(out && out.length < src.length ? out : src);
            } catch(e) { resolve(src); }
          };
          img.onerror = function(){ resolve(src); };
          img.src = src;
        };
        r.onerror = function(){ resolve(''); };
        r.onabort = function(){ resolve(''); };
        r.readAsDataURL(file);
      });
    }
    let uploadBusy = false;
    async function uploadCardImages(files){
      if(!MAT || !files || !files.length) return;
      const pick = cardPick();
      if(!pick) return;
      const path = pick.path;
      const stickerCat = isChatStickerCat(path);
      if(!isChatImageCat(path)){ H.toast('先选「表情包」「图片」或「短信贴纸」分类'); return; }
      if(uploadBusy){ H.toast('上一批图片还在导入，请稍等'); return; }
      uploadBusy = true;
      const U = window.Y && window.Y.util;
      const store = window.Y && window.Y.store;
      const media = store && store.media;
      const addedRefs = [];
      let savedOk = false;
      const dropRefs = function(){
        if(!addedRefs.length || !media || !media.remove) return;
        addedRefs.forEach(function(nm){ try { media.remove(nm); } catch(e) {} });
      };
      try {
        const fpOf = function(s){
          const raw = String(s || '');
          if(!raw) return '';
          if(MAT.mediaFingerprint) return MAT.mediaFingerprint(raw);
          return raw;
        };
        /* 已有图片的内容指纹：mref 尽量换成原始 dataURL 再算，旧随机 mref 也能认出来 */
        const seen = {};
        const existing = MAT.importedRaw(curMatId(), path);
        for(let i = 0; i < existing.length; i++){
          const it = existing[i];
          let raw = String(it && it.src || '');
          if(raw.indexOf('mref:') === 0 && media){
            let v = '';
            try { if(media.raw) v = media.raw(raw) || ''; } catch(e) {}
            if(!v && media.getRaw){
              try {
                const nm = media.nameFrom ? media.nameFrom(raw) : raw.slice(5);
                v = await media.getRaw(nm) || '';
              } catch(e) {}
            }
            if(v) raw = v;
          }
          const fp = fpOf(raw);
          if(fp) seen[fp] = 1;
        }
        const fileSeen = {};
        const batch = [];
        const pendingUpload = [];
        let skipped = 0;
        let accepted = 0;
        for(let i = 0; i < files.length; i++){
          let f = files[i];
          if(!f) continue;
          /* iOS「文件」选图也常给 octet-stream / 空 type：按扩展名认图并补正 MIME */
          const YI = window.YanioImgSource;
          if(YI && YI.fixMime) f = YI.fixMime(f);
          if(!(String(f.type || '').toLowerCase().indexOf('image/') === 0 ||
            /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|apng|svg|tiff?)$/i.test(String(f.name || '')))) continue;
          /* 同一文件被系统选择器 / 重复 change 投递两次：只当一张 */
          const sig = String(f.name || '') + '\u0000' + (Number(f.size) || 0) + '\u0000' + (Number(f.lastModified) || 0);
          if(fileSeen[sig]){ skipped++; continue; }
          fileSeen[sig] = 1;
          try {
            let data = '';
            if(stickerCat) data = await readStickerData(f);
            else if(U && U.compressImage) data = await U.compressImage(f, 1000, 0.82);
            else data = await new Promise(function(resolve){
              const r = new FileReader();
              r.onload = function(){ resolve(String(r.result || '')); };
              r.onerror = function(){ resolve(''); };
              r.readAsDataURL(f);
            });
            if(!data) continue;
            const fp = fpOf(data);
            if(fp && seen[fp]){ skipped++; continue; }
            if(fp) seen[fp] = 1;
            const baseName = path === 'import.表情包' ? '表情包' : (stickerCat ? '贴纸' : '图片');
            const title = String(f.name || '').replace(/\.[^.]+$/, '').trim().slice(0, 60) ||
              (baseName + ' ' + (existing.length + accepted + 1));
            accepted++;
            const item = { text: title, src: data, media: path.split('.')[1] || (stickerCat ? '短信贴纸' : '图片') };
            if(pick.group) item.group = pick.group;
            if(media && media.putMany){
              let name = '';
              try {
                if(media.refFor){
                  const ref = media.refFor('card', data);
                  if(ref && ref.indexOf('mref:') === 0) name = ref.slice(5);
                }
              } catch(e) {}
              if(!name) name = 'card-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
              pendingUpload.push({ name: name, data: data, item: item });
            } else {
              batch.push({ path: path, item: item });
            }
          } catch(e) {}
        }
        if(pendingUpload.length){
          let refs = [];
          try {
            refs = await media.putMany(pendingUpload.map(function(x){ return { name: x.name, dataUrl: x.data }; }), { force: true });
          } catch(e) {
            dropRefs();
            H.toast('图片没能存进本地，这次上传没有保存', 4200);
            return;
          }
          for(let j = 0; j < pendingUpload.length; j++){
            const ref = refs[j];
            if(!ref || (media.isRef && !media.isRef(ref))) continue;
            const nm = media.nameFrom ? media.nameFrom(ref) : pendingUpload[j].name;
            addedRefs.push(nm);
            pendingUpload[j].item.src = ref;
            batch.push({ path: path, item: pendingUpload[j].item });
          }
        }
        if(!batch.length){
          if(skipped) H.toast('没有新' + (stickerCat ? '贴纸' : '图片') + '：' + skipped + ' 张重复已跳过');
          else H.toast((stickerCat ? '贴纸' : '图片') + '没有添加成功');
          return;
        }
        const wr = await MAT.addTextBatchAsync(curMatId(), batch, { name: stickerCat ? '上传短信贴纸' : '上传图片', count: batch.length });
        if(!wr || !wr.saved){
          /* 写盘失败：清掉这次刚存进 IndexedDB 的图，避免留孤儿 */
          dropRefs();
          H.toast((stickerCat ? '贴纸' : '图片') + '没能存进本地，这次上传没有保存', 4200);
          return;
        }
        savedOk = true;
        catFilter = path;
        draw();
        H.toast('已添加 ' + batch.length + ' 张' + (stickerCat ? '短信贴纸' : '图片') + (skipped ? '，跳过 ' + skipped + ' 张重复' : ''));
      } catch(e) {
        dropRefs();
        H.toast((stickerCat ? '贴纸' : '图片') + '没有添加成功');
      } finally {
        uploadBusy = false;
      }
    }

    /* 本地上传语音字卡：音频存 IndexedDB（mref:），字卡里留 audio / dur / 标题。
       联系人发语音只从这里取，没上传就绝不发空白语音。
       iOS 的「文件」选音频时常给 application/octet-stream / video/mp4 甚至空 type，
       不能只看 MIME：扩展名认得出音频就按扩展名补正 MIME，避免被静默丢掉。 */
    const AUDIO_MIME = {
      mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
      ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
      webm: 'audio/webm', weba: 'audio/webm', amr: 'audio/amr', aif: 'audio/aiff',
      aiff: 'audio/aiff', caf: 'audio/x-caf', m4b: 'audio/mp4', m4r: 'audio/mp4',
      wma: 'audio/x-ms-wma'
    };
    function audioMimeOf(f){
      const t = String((f && f.type) || '').toLowerCase();
      if(t.indexOf('audio/') === 0) return t;
      const m = /\.([a-z0-9]+)$/i.exec(String((f && f.name) || ''));
      return (m && AUDIO_MIME[m[1].toLowerCase()]) || '';
    }
    function fixAudioFile(f){
      const mime = audioMimeOf(f);
      if(!mime) return f;
      const cur = String((f && f.type) || '').toLowerCase();
      if(cur.indexOf('audio/') === 0) return f;
      try {
        return new File([f], f.name || ('audio.' + (mime.split('/')[1] || 'mp3')), {
          type: mime,
          lastModified: f.lastModified || Date.now()
        });
      } catch(e) { return f; }
    }
    function audioFileDur(src){
      return new Promise(function(resolve){
        let done = false;
        const finish = function(v){ if(done) return; done = true; resolve(Number(v) || 0); };
        try {
          const a = new Audio();
          a.preload = 'metadata';
          a.onloadedmetadata = function(){ finish(a.duration); };
          a.onerror = function(){ finish(0); };
          setTimeout(function(){ finish(a.duration || 0); }, 2500);
          a.src = src;
        } catch(e) { finish(0); }
      });
    }
    function readCardAudio(f){
      return new Promise(function(resolve){
        try {
          const r = new FileReader();
          r.onload = function(){ resolve(String(r.result || '')); };
          r.onerror = function(){ resolve(''); };
          r.onabort = function(){ resolve(''); };
          r.readAsDataURL(f);
        } catch(e) { resolve(''); }
      });
    }
    let audioBusy = false;
    async function uploadCardAudios(files){
      if(!MAT || !files || !files.length) return;
      const pick = cardPick();
      if(!pick) return;
      const path = pick.path;
      if(!isChatVoiceCat(path)){ H.toast('先选「语音」分类'); return; }
      if(audioBusy){ H.toast('上一批语音还在导入，请稍等'); return; }
      audioBusy = true;
      const store = window.Y && window.Y.store;
      const media = store && store.media;
      const addedRefs = [];
      const dropRefs = function(){
        if(!addedRefs.length || !media || !media.remove) return;
        addedRefs.forEach(function(nm){ try { media.remove(nm); } catch(e) {} });
      };
      try {
        const fileSeen = {};
        const batch = [];
        const pendingUpload = [];
        let skipped = 0, badType = 0, unreadable = 0;
        for(let i = 0; i < files.length; i++){
          const rawF = files[i];
          if(!rawF) continue;
          const f = fixAudioFile(rawF);
          if(!audioMimeOf(f)){ badType++; continue; }
          /* 同一文件被系统选择器 / 重复 change 投递两次：只当一条 */
          const sig = String(f.name || '') + '\u0000' + (Number(f.size) || 0) + '\u0000' + (Number(f.lastModified) || 0);
          if(fileSeen[sig]){ skipped++; continue; }
          fileSeen[sig] = 1;
          try {
            /* 优先直接以原始 Blob 落 IndexedDB：不把整段音频转成大串 base64，
               手机上次内存更省，也不会因为 dataURL 过大被 Safari 丢掉。 */
            if(media && media.putMany && media.isRef){
              let url = '';
              try { url = URL.createObjectURL(f); } catch(e) { url = ''; }
              let dur = 0;
              if(url){
                dur = await audioFileDur(url);
                try { URL.revokeObjectURL(url); } catch(e) {}
              }
              const title = String(f.name || '语音').replace(/\.[^.]+$/, '').slice(0, 60) || '语音';
              const item = {
                text: title,
                audio: '',
                dur: Math.max(1, Math.round(dur || 4)),
                media: '语音'
              };
              if(pick.group) item.group = pick.group;
              const name = 'card-audio-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
              pendingUpload.push({ name: name, blob: f, item: item });
              continue;
            }
            /* 本机媒体库不可用时的兜底：内联 dataURL（MIME 不对就按扩展名改回 audio/） */
            let data = await readCardAudio(f);
            if(!data){ unreadable++; continue; }
            if(data.indexOf('data:audio/') !== 0){
              const comma = data.indexOf(',');
              if(comma > 0) data = 'data:' + (audioMimeOf(f) || 'audio/mpeg') + ';base64,' + data.slice(comma + 1);
            }
            const dur = await audioFileDur(data);
            const title = String(f.name || '语音').replace(/\.[^.]+$/, '').slice(0, 60) || '语音';
            const item = {
              text: title,
              audio: data,
              dur: Math.max(1, Math.round(dur || 4)),
              media: '语音'
            };
            if(pick.group) item.group = pick.group;
            batch.push({ path: path, item: item });
          } catch(e) { unreadable++; }
        }
        if(pendingUpload.length){
          let refs = [];
          try {
            refs = await media.putMany(pendingUpload.map(function(x){
              return { name: x.name, blob: x.blob };
            }), { force: true });
          } catch(e) {
            dropRefs();
            H.toast('语音没能存进本地，这次上传没有保存', 4200);
            return;
          }
          for(let j = 0; j < pendingUpload.length; j++){
            const ref = refs[j];
            if(!ref || (media.isRef && !media.isRef(ref))) continue;
            const nm = media.nameFrom ? media.nameFrom(ref) : pendingUpload[j].name;
            addedRefs.push(nm);
            pendingUpload[j].item.audio = ref;
            batch.push({ path: path, item: pendingUpload[j].item });
          }
        }
        if(!batch.length){
          if(badType) H.toast('没有识别到音频文件，请选 mp3 / m4a / wav 等格式');
          else if(unreadable) H.toast('这些音频读取失败，换一个文件再试');
          else if(skipped) H.toast('没有新语音：' + skipped + ' 条重复已跳过');
          else H.toast('语音没有添加成功');
          return;
        }
        const wr = await MAT.addTextBatchAsync(curMatId(), batch, { name: '上传语音', count: batch.length });
        if(!wr || !wr.saved){
          dropRefs();
          H.toast('语音没能存进本地，这次上传没有保存', 4200);
          return;
        }
        catFilter = path;
        draw();
        H.toast('已添加 ' + batch.length + ' 条语音' + (skipped ? '，跳过 ' + skipped + ' 条重复' : ''));
      } catch(e) {
        dropRefs();
        H.toast('语音没有添加成功');
      } finally {
        audioBusy = false;
      }
    }

    function removeStatus(kind, id){
      const key = statusScopeKey(kind);
      const cur = statusRead(key).find(function(c){ return String(c.id) === String(id); });
      if(!cur){ H.toast('这张字卡已经不在了'); return; }
      const doDel = function(){
        statusWrite(key, statusRead(key).filter(function(c){ return c.id !== id; }));
        delete batchSel[statusPathOfKind(kind) + '::' + String(id || '')];
        notifyStatus();
        draw();
        H.toast('已删除这张字卡');
      };
      if(H.confirm){
        H.confirm('删除字卡', '删除「' + String(cur.text || '').slice(0, 20) + '」？删除后不能恢复。', '删除')
          .then(function(ok){ if(ok) doDel(); }, function(){});
      } else doDel();
    }

    function removePhone(path, id, text){
      if(!MAT) return;
      const entry = MAT.importedRaw(curMatId(), path).find(function(x){ return (id && x.id === id) || (!id && cardText(x) === text); });
      if(!entry) return;
      const label = String(cardText(entry) || '').slice(0, 20);
      const doDel = function(){
        const fresh = MAT.importedRaw(curMatId(), path).find(function(x){ return (x.id && x.id === (entry.id || id)) || (!x.id && cardText(x) === cardText(entry)); });
        if(!fresh){ H.toast('这张字卡已经不在了'); return; }
        MAT.removeText(curMatId(), path, fresh.id || id, cardText(fresh));
        delete batchSel[path + '::' + batchKeyOf(fresh)];
        cleanupOrphanMedia([fresh]);
        draw();
        H.toast('已删除这张字卡');
      };
      if(H.confirm){
        H.confirm('删除字卡', '删除「' + (label || '这张字卡') + '」？删除后不能恢复。', '删除')
          .then(function(ok){ if(ok) doDel(); }, function(){});
      } else doDel();
    }

    /* ---------------- 编辑动作 / 留言字卡 ---------------- */
    /* 弹层滚动隔离：.lib-modal 挂在 wrap（#panel-body 内）且是 position:fixed，
       手指在弹层上滑动时部分内核（iOS Safari / 部分 Android）会把滚动链传给背后的
       #panel-body，表现为「弹层没动、底下页面在滚」。按能力叠加三层，不依赖单一内核特性：
       1) 弹层打开期间锁住背后滚动容器，关闭后恢复原滚动位置；
       2) 弹层内只在可滚区域放行手势，其余区域拦掉 touchmove；
       3) CSS 的 overscroll-behavior:contain 负责现代内核边界不回传。 */
    const modalScrollOvs = new Set();
    let modalBgLock = null;
    let modalBgObserver = null;
    function modalScrollable(target, stopEl){
      let n = target && target.nodeType === 1 ? target : null;
      while(n && n !== stopEl){
        const tag = String(n.tagName || '').toLowerCase();
        if(tag === 'input' || tag === 'textarea' || tag === 'select') return true;
        let cs = null;
        try { cs = getComputedStyle(n); } catch(e) {}
        if(cs){
          const oy = cs.overflowY;
          if((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && n.scrollHeight > n.clientHeight + 1) return true;
        }
        n = n.parentElement;
      }
      return false;
    }
    function lockModalScroll(ov){
      if(!ov || modalScrollOvs.has(ov)) return;
      modalScrollOvs.add(ov);
      if(!ov._modalTouchMove){
        const onMove = function(e){
          if(!e.cancelable) return;
          if(modalScrollable(e.target, ov)) return;
          try { e.preventDefault(); } catch(err) {}
        };
        ov._modalTouchMove = onMove;
        ov.addEventListener('touchmove', onMove, { passive: false });
      }
      if(!modalBgLock){
        const locked = [];
        let n = ov.parentElement;
        while(n && n !== document.documentElement){
          if(n.nodeType === 1){
            let cs = null;
            try { cs = getComputedStyle(n); } catch(e) {}
            if(cs){
              const oy = cs.overflowY, ox = cs.overflowX;
              const freeY = oy === 'auto' || oy === 'scroll' || oy === 'overlay';
              const freeX = ox === 'auto' || ox === 'scroll' || ox === 'overlay';
              if(freeY || freeX){
                locked.push({ el: n, top: n.scrollTop, left: n.scrollLeft, oy: n.style.overflowY, ox: n.style.overflowX });
                if(freeY) n.style.overflowY = 'hidden';
                if(freeX) n.style.overflowX = 'hidden';
              }
            }
          }
          n = n.parentElement;
        }
        modalBgLock = { locked: locked };
        /* 面板被其它入口直接换掉时，别把 overflow:hidden 留在容器上 */
        const host = wrap.parentElement;
        if(host && window.MutationObserver){
          modalBgObserver = new MutationObserver(function(){
            if(!wrap.isConnected) clearModalScroll(true);
          });
          modalBgObserver.observe(host, { childList: true });
        }
      }
    }
    function unlockModalScroll(ov, skipRestore){
      if(ov){
        modalScrollOvs.delete(ov);
        if(ov._modalTouchMove){
          try { ov.removeEventListener('touchmove', ov._modalTouchMove); } catch(e) {}
          ov._modalTouchMove = null;
        }
      }
      if(modalScrollOvs.size) return;
      if(modalBgObserver){ try { modalBgObserver.disconnect(); } catch(e) {} modalBgObserver = null; }
      if(!modalBgLock) return;
      const locked = modalBgLock.locked;
      modalBgLock = null;
      locked.forEach(function(it){
        try {
          it.el.style.overflowY = it.oy;
          it.el.style.overflowX = it.ox;
        } catch(e) {}
        if(skipRestore) return;
        const restore = function(){
          try {
            if(Math.abs(it.el.scrollTop - it.top) > 0.5) it.el.scrollTop = it.top;
            if(Math.abs(it.el.scrollLeft - it.left) > 0.5) it.el.scrollLeft = it.left;
          } catch(e) {}
        };
        restore();
        requestAnimationFrame(restore);
      });
    }
    function clearModalScroll(skipRestore){
      Array.from(modalScrollOvs).forEach(function(ov){ unlockModalScroll(ov, skipRestore); });
    }
    function setCardModalBg(ov, on){
      if(on) lockModalScroll(ov);
      else unlockModalScroll(ov);
      Array.prototype.forEach.call(wrap.children, function(ch){
        if(ch === ov) return;
        if(on){ ch.setAttribute('aria-hidden', 'true'); if('inert' in ch) ch.inert = true; }
        else { ch.removeAttribute('aria-hidden'); if('inert' in ch) ch.inert = false; }
      });
    }
    function restoreCardFocus(){
      const el = cardEditReturnFocus;
      cardEditReturnFocus = null;
      if(!el) return;
      setTimeout(function(){
        if(el.isConnected){ try { el.focus(); } catch(e) {} }
      }, 0);
    }
    function bindCardModal(ov, hideFn){
      setCardModalBg(ov, true);
      ov.addEventListener('keydown', function(ev){
        if(ev.key === 'Escape'){ ev.preventDefault(); ev.stopPropagation(); hideFn(); return; }
        if(ev.key === 'Tab'){
          const nodes = Array.prototype.filter.call(
            ov.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href]'),
            function(el){ return el.offsetParent !== null; }
          );
          if(!nodes.length){ ev.preventDefault(); return; }
          const first = nodes[0], last = nodes[nodes.length - 1], active = document.activeElement;
          if(!ov.contains(active)){ ev.preventDefault(); first.focus(); return; }
          if(ev.shiftKey && active === first){ ev.preventDefault(); last.focus(); return; }
          if(!ev.shiftKey && active === last){ ev.preventDefault(); first.focus(); return; }
        }
      });
    }
    /* 通用弹层：焦点圈定、Esc 关闭、背景 inert、关闭后归还焦点 */
    function overlayFocusables(ov){
      return Array.prototype.filter.call(
        ov.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'),
        function(el){ return el.offsetParent !== null; }
      );
    }
    function bindOverlay(ov, hideFn, opts){
      opts = opts || {};
      if(!ov.getAttribute('role')) ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      setCardModalBg(ov, true);
      const ae = document.activeElement;
      ov._ovPrev = (!opts.noPrev && ae && ae !== document.body && ae.isConnected && typeof ae.focus === 'function') ? ae : null;
      const onEsc = function(ev){
        if(!ov.isConnected || ev.key !== 'Escape') return;
        /* 下拉 / 确认弹层打开时先让它们处理 Esc */
        if(document.querySelector('.ddp, .u-cf-card, .ask-card')) return;
        ev.preventDefault(); ev.stopPropagation();
        hideFn();
      };
      document.addEventListener('keydown', onEsc, true);
      ov._ovEsc = onEsc;
      ov.addEventListener('keydown', function(ev){
        if(ev.key !== 'Tab') return;
        if(document.querySelector('.ddp')) return;
        const nodes = overlayFocusables(ov);
        if(!nodes.length){ ev.preventDefault(); return; }
        const first = nodes[0], last = nodes[nodes.length - 1], active = document.activeElement;
        if(!ov.contains(active)){ ev.preventDefault(); first.focus(); return; }
        if(ev.shiftKey && active === first){ ev.preventDefault(); last.focus(); return; }
        if(!ev.shiftKey && active === last){ ev.preventDefault(); first.focus(); return; }
      });
      if(!opts.noAutoFocus){
        setTimeout(function(){
          if(!ov.isConnected) return;
          const nodes = overlayFocusables(ov);
          const f = opts.initialFocus && opts.initialFocus() || nodes[0];
          if(f && f.focus){ try { f.focus(); } catch(e) {} }
        }, 0);
      }
    }
    function unbindOverlay(ov){
      if(!ov) return;
      const prev = ov._ovPrev || null;
      ov._ovPrev = null;
      if(ov._ovEsc){ try { document.removeEventListener('keydown', ov._ovEsc, true); } catch(e) {} ov._ovEsc = null; }
      setCardModalBg(ov, false);
      if(ov.parentNode) ov.parentNode.removeChild(ov);
      if(prev && prev.isConnected && typeof prev.focus === 'function'){
        setTimeout(function(){ try { prev.focus(); } catch(e) {} }, 0);
      }
    }
    function removeActEditModal(){
      const prevFocus = cardEditReturnFocus;
      wrap.querySelectorAll('.lib-modal .act-edit-card, .lib-modal .msg-edit-card, .lib-modal .gen-edit-card, .lib-modal .st-edit-card').forEach(function(m){
        setCardModalBg(m.parentElement, false);
        m.parentElement.remove();
      });
      editingAct = null;
      editingMsg = null;
      editingGen = null;
      editingStatus = null;
      cardEditReturnFocus = null;
      if(prevFocus){
        setTimeout(function(){
          if(prevFocus.isConnected){ try { prevFocus.focus(); } catch(e) {} }
        }, 0);
      }
    }
    function hideActEdit(){ removeActEditModal(); }
    function hideMsgEdit(){ removeActEditModal(); }
    function prepareCardEditModal(){
      const prev = document.activeElement;
      removeActEditModal();
      if(prev && prev !== document.body && typeof prev.focus === 'function' && prev.isConnected) cardEditReturnFocus = prev;
      else if(!cardEditReturnFocus) {
        const ae = document.activeElement;
        if(ae && ae !== document.body && typeof ae.focus === 'function') cardEditReturnFocus = ae;
      }
    }
    function openActEdit(path, id, text){
      if(!MAT) return;
      const list = MAT.importedRaw(curMatId(), path);
      const it = list.find(function(x){ return (id && x.id === id) || (!id && cardText(x) === text); });
      if(!it) return;
      prepareCardEditModal();
      editingAct = { path: path, id: it.id || id || '', text: cardText(it) };
      const val = function(k){ return it[k] != null ? String(it[k]) : ''; };
      const hasAdv = !!(val('touchToUser') || val('touchToPeer') || val('ask') || val('askCore'));
      const advBtnLabel = hasAdv ? '收起高级模板' : '高级模板（可选）';
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card act-edit-card">' +
        '<header><b>编辑动作字卡</b><span>同名会覆盖系统预设 · 只改动作名即可，高级模板可选</span></header>' +
        '<div class="pv-list act-edit-list">' +
          '<label class="act-edit-field"><span>动作名</span><input class="id-input" id="edit-act-text" maxlength="180" value="' + esc(cardText(it)) + '"></label>' +
          '<div class="act-adv-head"><button class="id-btn act-adv-btn" type="button" data-act-adv aria-expanded="' + (hasAdv ? 'true' : 'false') + '">' + advBtnLabel + '</button>' +
            '<span class="rp-hint">不展开就按动作名自动拼句</span></div>' +
          '<div class="act-edit-adv" data-act-adv-fields' + (hasAdv ? '' : ' hidden') + '>' +
            '<label class="act-edit-field"><span>对我的说法</span><input class="id-input" id="edit-act-user" maxlength="120" value="' + esc(val('touchToUser')) + '" placeholder="如 轻轻捏了捏你的脸"></label>' +
            '<label class="act-edit-field"><span>对TA的说法（可用 {peer}）</span><input class="id-input" id="edit-act-peer" maxlength="120" value="' + esc(val('touchToPeer')) + '" placeholder="如 轻轻捏了捏{peer}的脸"></label>' +
            '<label class="act-edit-field"><span>申请核心短语（组合时用）</span><input class="id-input" id="edit-act-core" maxlength="120" value="' + esc(val('askCore')) + '" placeholder="如 捏一下你的脸"></label>' +
            '<label class="act-edit-field"><span>申请问法</span><input class="id-input" id="edit-act-ask" maxlength="120" value="' + esc(val('ask')) + '" placeholder="如 可以捏一下你的脸吗？"></label>' +
          '</div>' +
        '</div>' +
        '<footer><span class="rp-hint">清空模板字段会回退到动作名拼句</span>' +
        '<button class="id-btn" type="button" data-act-edit-cancel>取消</button>' +
        '<button class="id-btn pv-ok" type="button" data-act-edit-save>保存</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      bindCardModal(ov, hideActEdit);
      const first = $('#edit-act-text', ov) || $('#edit-act-text', wrap);
      if(first) first.focus();
    }
    function saveActEdit(){
      if(!MAT || !editingAct) return;
      const path = editingAct.path;
      const list = MAT.importedRaw(curMatId(), path);
      const current = list.find(function(x){ return (editingAct.id && x.id === editingAct.id) || cardText(x) === editingAct.text; });
      if(!current){ H.toast('这张字卡已经不在了'); hideActEdit(); return; }
      const val = function(sel){
        const el = $(sel, wrap);
        return el ? String(el.value || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
      };
      const text = val('#edit-act-text');
      if(!text){ H.toast('动作名不能为空'); return; }
      const dup = list.some(function(x){ return x !== current && cardText(x) === text; });
      if(dup){ H.toast('「' + text + '」已经有一张同名动作字卡了'); return; }
      const patch = {
        text: text,
        touchToUser: val('#edit-act-user') || undefined,
        touchToPeer: val('#edit-act-peer') || undefined,
        askCore: val('#edit-act-core') || undefined,
        ask: val('#edit-act-ask') || undefined
      };
      const isOverride = (MAT.builtin(path) || []).some(function(it){ return cardText(it) === text; });
      const doSave = function(){
        const ok = MAT.updateText ? MAT.updateText(curMatId(), path, current.id || editingAct.id, editingAct.text, patch) : false;
        if(!ok){ H.toast('保存失败，请稍后再试'); return; }
        removeActEditModal();
        draw();
        H.toast(isOverride ? '已保存，并会覆盖同名系统预设' : '已保存动作模板');
      };
      if(isOverride && text !== editingAct.text && H.confirm){
        H.confirm('覆盖系统预设动作', '「' + text + '」是系统预设动作，确定用这个模板覆盖它吗？', '覆盖')
          .then(function(ok){ if(ok) doSave(); }, function(){});
        return;
      }
      doSave();
    }
    function openMsgEdit(path, id, text){
      if(!MAT) return;
      const list = MAT.importedRaw(curMatId(), path);
      const it = list.find(function(x){ return (id && x.id === id) || (!id && cardText(x) === text); });
      if(!it) return;
      const isCaption = path === 'moments.截图配文';
      prepareCardEditModal();
      editingMsg = { path: path, id: it.id || id || '', text: cardText(it) };
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card act-edit-card msg-edit-card">' +
        '<header><b>' + (isCaption ? '编辑截图配文' : '编辑留言字卡') + '</b><span>' +
          (isCaption ? '「动态 · 截图配文」分类 · 保存后用于之后的截图动态' : '「触碰留言」分类 · 只影响之后抽取') + '</span></header>' +
        '<div class="pv-list act-edit-list">' +
          '<label class="act-edit-field"><span>' + (isCaption ? '配文内容' : '留言内容') + '</span><input class="id-input" id="edit-msg-text" maxlength="180" value="' + esc(cardText(it)) + '"></label>' +
        '</div>' +
        '<footer><span class="rp-hint">' +
          (isCaption ? '只改这条自行添加的配文；系统预设请到「系统预设字卡」里开关' : '旧记录里已保存的留言文字不会跟着变') + '</span>' +
        '<button class="id-btn" type="button" data-msg-edit-cancel>取消</button>' +
        '<button class="id-btn pv-ok" type="button" data-msg-edit-save>保存</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      bindCardModal(ov, hideMsgEdit);
      const first = $('#edit-msg-text', ov) || $('#edit-msg-text', wrap);
      if(first) first.focus();
    }
    function saveMsgEdit(){
      if(!MAT || !editingMsg) return;
      const isCaption = editingMsg.path === 'moments.截图配文';
      const noun = isCaption ? '截图配文' : '留言字卡';
      const list = MAT.importedRaw(curMatId(), editingMsg.path);
      const current = list.find(function(x){ return (editingMsg.id && x.id === editingMsg.id) || cardText(x) === editingMsg.text; });
      if(!current){ H.toast('这张字卡已经不在了'); hideMsgEdit(); return; }
      const el = $('#edit-msg-text', wrap);
      const text = el ? String(el.value || '').replace(/\s+/g, ' ').trim().slice(0, 180) : '';
      if(!text){ H.toast((isCaption ? '配文内容' : '留言内容') + '不能为空'); return; }
      const dup = list.some(function(x){ return x !== current && cardText(x) === text; });
      if(dup){ H.toast('「' + text + '」已经有一张一样的' + noun + '了'); return; }
      const ok = MAT.updateText ? MAT.updateText(curMatId(), editingMsg.path, current.id || editingMsg.id, editingMsg.text, { text: text }) : false;
      if(!ok){ H.toast('保存失败，请稍后再试'); return; }
      removeActEditModal();
      draw();
      H.toast('已保存' + noun);
    }

    /* ---------------- 通用单卡编辑（所有自行添加字卡） ---------------- */
    function modalText(sel, max){
      const el = $(sel, wrap);
      if(!el) return '';
      const s = String(el.value == null ? '' : el.value).replace(/\s+/g, ' ').trim();
      return max ? s.slice(0, max) : s;
    }
    function genEditMeta(path){
      if(String(path).indexOf('photos.') === 0) return ['编辑相册字卡', '只改名称与备注'];
      if(path === 'import.语音') return ['编辑语音字卡', '音频不变，只改显示名称'];
      if(path === 'import.图片') return ['编辑图片字卡', '图片不变，只改名称与分组'];
      if(path === 'import.表情包') return ['编辑表情包', '图片不变，只改名称与分组'];
      if(path === 'import.短信贴纸') return ['编辑短信贴纸', '透明底贴纸不变，只改名称与分组'];
      if(path === 'check.查岗文案') return ['编辑查岗文案', '分组决定用在哪：开场 / 追问 / 收网'];
      if(path === 'readno.已读不回原因') return ['编辑已读不回原因', '可分别设置你与联系人手机看到的文案'];
      if(path === 'import.拍一拍') return ['编辑拍一拍字卡', '只改这一张动作文案'];
      return ['编辑字卡', '只改这一张，不影响其他字卡'];
    }
    function normCheckEditGroup(g){
      const s = String(g == null ? '' : g).trim();
      if(!s) return '开场查岗';
      if(s === '开场查岗' || /开场|先开口|open/i.test(s)) return '开场查岗';
      if(s === '未回追问' || /追问|催|nudge/i.test(s)) return '未回追问';
      if(s === '收网反馈' || /收网|反馈|抓到|close/i.test(s)) return '收网反馈';
      return '开场查岗';
    }
    function openGenEdit(path, id, text){
      if(!MAT) return;
      const list = MAT.importedRaw(curMatId(), path);
      const it = list.find(function(x){ return (id && x.id === id) || (!id && cardText(x) === text); });
      if(!it) return;
      const isPhoto = String(path).indexOf('photos.') === 0;
      const isQuiet = path === 'readno.已读不回原因';
      const isCheck = path === 'check.查岗文案';
      const isVoice = path === 'import.语音';
      const isImage = path === 'import.图片' || path === 'import.表情包' || path === 'import.短信贴纸';
      const isStickerEmoji = path === 'import.短信贴纸' && !it.src;
      prepareCardEditModal();
      editingGen = {
        path: path,
        id: it.id || id || '',
        text: cardText(it),
        group: isCheck ? normCheckEditGroup(groupOfItem(it)) : ''
      };
      const meta = isStickerEmoji ? ['编辑短信贴纸 emoji', '只改这一个 emoji'] : genEditMeta(path);
      const grpHtml = isCheck
        ? '<div class="act-edit-field"><span>分组</span><div class="edit-chips" role="group" aria-label="查岗分组">' +
            ['开场查岗', '未回追问', '收网反馈'].map(function(g){
              return '<button class="lib-app' + (editingGen.group === g ? ' on' : '') + '" type="button" data-editgrp="' + esc(g) + '">' + esc(g) + '</button>';
            }).join('') +
          '</div></div>'
        : (isQuiet ? ''
          : '<label class="act-edit-field"><span>分组（可留空）</span>' +
            '<input class="id-input" id="edit-gen-group" maxlength="24" value="' + esc(groupOfItem(it)) + '" placeholder="留空 = 未分组"></label>');
      let fields = '';
      if(isPhoto){
        const nm = (it.name != null && it.name !== '') ? String(it.name) : cardText(it);
        fields = '<label class="act-edit-field"><span>名称</span><input class="id-input" id="edit-gen-name" maxlength="80" value="' + esc(nm) + '"></label>' +
          '<label class="act-edit-field"><span>备注（可选）</span><input class="id-input" id="edit-gen-note" maxlength="120" value="' + esc(it.note || '') + '" placeholder="如 傍晚在楼下拍的"></label>';
      } else if(isQuiet){
        const qd = quietDisplay(it);
        fields = '<label class="act-edit-field"><span>我看到的</span><input class="id-input" id="edit-gen-text" maxlength="180" value="' + esc(qd.me) + '"></label>' +
          '<label class="act-edit-field"><span>联系人手机看到的（可留空）</span><input class="id-input" id="edit-gen-ta" maxlength="180" value="' + esc(qd.ta && qd.ta !== qd.me ? qd.ta : '') + '" placeholder="留空则两边显示相同"></label>' +
          '<label class="pv-opt"><input type="checkbox" id="edit-gen-block"' + (qd.block ? ' checked' : '') + '><span>信号阻挡（真的挡下消息，对方收不到）</span></label>';
      } else if(isCheck){
        fields = '<label class="act-edit-field"><span>查岗文案</span><textarea class="id-input edit-text-area" id="edit-gen-text" rows="3" maxlength="180" spellcheck="false">' + esc(cardText(it)) + '</textarea></label>';
      } else {
        const single = isVoice || isImage;
        fields = '<label class="act-edit-field"><span>' + (isStickerEmoji ? 'emoji' : (isVoice ? '显示名称' : isImage ? '名称' : '内容')) + '</span>' +
          (single
            ? '<input class="id-input" id="edit-gen-text" maxlength="180" value="' + esc(cardText(it)) + '">'
            : '<textarea class="id-input edit-text-area" id="edit-gen-text" rows="3" maxlength="180" spellcheck="false">' + esc(cardText(it)) + '</textarea>') +
          '</label>';
      }
      if(!isQuiet && grpHtml) fields += grpHtml;
      const thumb = ((isImage || isPhoto) && it.src)
        ? '<div class="gen-edit-thumb-wrap"><img class="gen-edit-thumb" src="' + esc(imgSrc(it.src)) + '" alt=""></div>'
        : '';
      const hint = isQuiet ? '留空联系人侧时两边显示相同' : '只改这一张自行添加的字卡';
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card act-edit-card gen-edit-card">' +
        '<header><b>' + esc(meta[0]) + '</b><span>' + esc(meta[1]) + '</span></header>' +
        '<div class="pv-list act-edit-list">' + thumb + fields + '</div>' +
        '<footer><span class="rp-hint">' + esc(hint) + '</span>' +
        '<button class="id-btn" type="button" data-gen-edit-cancel>取消</button>' +
        '<button class="id-btn pv-ok" type="button" data-gen-edit-save>保存</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      bindCardModal(ov, hideActEdit);
      const first = $('#edit-gen-text', ov) || $('#edit-gen-name', ov) || $('.id-input', ov);
      if(first) first.focus();
    }
    function saveGenEdit(){
      if(!MAT || !editingGen) return;
      const path = editingGen.path;
      const isPhoto = String(path).indexOf('photos.') === 0;
      const isQuiet = path === 'readno.已读不回原因';
      const isCheck = path === 'check.查岗文案';
      const list = MAT.importedRaw(curMatId(), path);
      const current = list.find(function(x){ return (editingGen.id && x.id === editingGen.id) || (!editingGen.id && cardText(x) === editingGen.text); });
      if(!current){ H.toast('这张字卡已经不在了'); hideActEdit(); return; }
      const patch = {};
      let newText = '';
      let noun = '字卡';
      if(isPhoto){
        noun = '相册字卡';
        const name = modalText('#edit-gen-name', 80);
        if(!name){ H.toast('名称不能为空'); return; }
        newText = name;
        patch.name = name;
        patch.text = name;
        patch.note = modalText('#edit-gen-note', 120) || undefined;
        const gEl = $('#edit-gen-group', wrap);
        if(gEl) patch.group = String(gEl.value || '').trim().slice(0, 24) || undefined;
      } else if(isQuiet){
        const me = modalText('#edit-gen-text', 180);
        if(!me){ H.toast('「我看到的」不能为空'); return; }
        newText = me;
        const ta = modalText('#edit-gen-ta', 180);
        const blk = $('#edit-gen-block', wrap);
        patch.text = me;
        patch.ta = ta || undefined;
        patch.block = blk && blk.checked ? true : undefined;
        patch.ev = undefined;
        patch.event = undefined;
        patch.quietBlock = undefined;
      } else if(isCheck){
        const text = modalText('#edit-gen-text', 180);
        if(!text){ H.toast('查岗文案不能为空'); return; }
        newText = text;
        patch.text = text;
        patch.group = editingGen.group || '开场查岗';
      } else {
        const text = modalText('#edit-gen-text', 180);
        if(!text){ H.toast('字卡内容不能为空'); return; }
        if(path === 'import.emoji' && !isSingleEmoji(text)){ H.toast('emoji 分类只能保留一个 emoji（多个 emoji 或文字不行）', 3000); return; }
        if(path === 'import.短信贴纸' && !current.src && !isSingleEmoji(text)){ H.toast('短信贴纸 emoji 只能保留一个 emoji（多个 emoji 或文字不行）', 3000); return; }
        newText = text;
        patch.text = text;
        const gEl = $('#edit-gen-group', wrap);
        if(gEl) patch.group = String(gEl.value || '').trim().slice(0, 24) || undefined;
      }
      const dup = list.some(function(x){ return x !== current && cardText(x) === newText; });
      if(dup){ H.toast('「' + newText + '」已经有一张一样的' + noun + '了'); return; }
      const ok = MAT.updateText ? MAT.updateText(curMatId(), path, current.id || editingGen.id, editingGen.text, patch) : false;
      if(!ok){ H.toast('保存失败，请稍后再试'); return; }
      removeActEditModal();
      draw();
      H.toast('已保存' + noun);
    }

    /* ---------------- 编辑顶部栏状态 / 心情字卡 ---------------- */
    function openStatusEdit(kind, id){
      const key = statusScopeKey(kind);
      const list = statusRead(key);
      const card = list.find(function(c){ return String(c.id) === String(id); });
      if(!card) return;
      prepareCardEditModal();
      editingStatus = {
        kind: kind,
        id: card.id,
        tone: card.tone || 'online',
        emoji: card.emoji || '💬'
      };
      const isChat = kind === 'chat';
      const weight = weightNum(card.weight, isChat ? 5 : 1);
      let fields = '';
      if(isChat){
        fields += '<label class="act-edit-field"><span>状态文案</span><input class="id-input" id="edit-st-text" maxlength="12" value="' + esc(card.text) + '"></label>' +
          '<div class="act-edit-field"><span>状态图标</span><div class="add-icons edit-chips" role="group" aria-label="状态图标">' +
            ADD_TONES.map(function(t){
              return '<button class="add-icon' + (editingStatus.tone === t.tone ? ' on' : '') + '" type="button" data-edittone="' + esc(t.tone) + '" aria-label="' + esc(t.label) + '" title="' + esc(t.label) + '"><i class="st-dot tone-' + esc(t.tone) + '"></i></button>';
            }).join('') +
          '</div></div>';
      } else {
        fields += '<label class="act-edit-field"><span>心情文案</span><input class="id-input" id="edit-st-text" maxlength="8" value="' + esc(card.text) + '"></label>' +
          '<div class="act-edit-field"><span>心情图标</span><div class="edit-emoji-row">' +
            '<input class="id-input st-emoji-input" id="edit-st-emoji" maxlength="4" value="' + esc(card.emoji || '💬') + '">' +
            '<div class="add-emoji-grid edit-emoji-grid" role="group" aria-label="选择心情图标">' +
              ADD_EMOJIS.map(function(em){
                return '<button class="add-emoji-btn' + ((card.emoji || '💬') === em ? ' on' : '') + '" type="button" data-editmoodemoji="' + esc(em) + '" aria-label="' + esc(em) + '">' + esc(em) + '</button>';
              }).join('') +
            '</div></div></div>' +
          '<label class="act-edit-field"><span>分组（可留空）</span><input class="id-input" id="edit-st-group" maxlength="20" value="' + esc(card.group || '') + '" placeholder="默认为 自定义"></label>';
      }
      fields += '<label class="act-edit-field"><span>' + (isChat ? '聊天状态' : '心情') + '权重（0–100）</span>' +
        '<input class="id-input" type="number" inputmode="numeric" id="edit-st-weight" min="0" max="100" value="' + weight + '"></label>';
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card act-edit-card st-edit-card">' +
        '<header><b>' + (isChat ? '编辑聊天状态' : '编辑心情') + '</b><span>只改这一张自行添加的字卡</span></header>' +
        '<div class="pv-list act-edit-list">' + fields + '</div>' +
        '<footer><span class="rp-hint">权重 0 表示不参与随机抽取</span>' +
        '<button class="id-btn" type="button" data-st-edit-cancel>取消</button>' +
        '<button class="id-btn pv-ok" type="button" data-st-edit-save>保存</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      bindCardModal(ov, hideActEdit);
      const first = $('#edit-st-text', ov) || $('#edit-st-text', wrap);
      if(first) first.focus();
    }
    function saveStatusEdit(){
      if(!editingStatus) return;
      const kind = editingStatus.kind;
      const key = statusScopeKey(kind);
      const list = statusRead(key);
      const card = list.find(function(c){ return String(c.id) === String(editingStatus.id); });
      if(!card){ H.toast('这张字卡已经不在了'); hideActEdit(); return; }
      const text = modalText('#edit-st-text', 180);
      if(!text){ H.toast('文案不能为空'); return; }
      const weightEl = $('#edit-st-weight', wrap);
      if(kind === 'chat'){
        const t = text.slice(0, 12);
        const dup = list.some(function(c){ return c !== card && String(c.text) === t; }) ||
          STATUS_CHAT_PRESETS.some(function(c){ return c.text === t; });
        if(dup){ H.toast('「' + t + '」已经有一张一样的状态字卡了'); return; }
        card.text = t;
        card.tone = editingStatus.tone || card.tone || 'online';
        card.weight = weightNum(weightEl ? weightEl.value : card.weight, 5);
      } else {
        const t = text.slice(0, 8);
        const emojiEl = $('#edit-st-emoji', wrap);
        const groupEl = $('#edit-st-group', wrap);
        const emoji = ((emojiEl && emojiEl.value.trim()) || editingStatus.emoji || '💬').slice(0, 4) || '💬';
        const group = groupEl ? (String(groupEl.value || '').trim().slice(0, 20) || '自定义') : (card.group || '自定义');
        const dup = list.some(function(c){ return c !== card && String(c.emoji || '💬') === emoji && String(c.text) === t; }) ||
          STATUS_MOOD_PRESETS.some(function(c){ return c.emoji === emoji && c.text === t; });
        if(dup){ H.toast('「' + emoji + ' ' + t + '」已经有一张一样的心情字卡了'); return; }
        card.text = t;
        card.emoji = emoji;
        card.group = group;
        card.weight = weightNum(weightEl ? weightEl.value : card.weight, 1);
      }
      statusWrite(key, list);
      notifyStatus();
      removeActEditModal();
      draw();
      H.toast('已保存' + (kind === 'chat' ? '聊天状态' : '心情'));
    }

    /* ---------------- 清空自行添加 ---------------- */
    function customContactIds(){
      const ids = ['public', contactMid];
      try {
        if(window.Y && Y.contacts && Y.contacts.list) {
          Y.contacts.list().forEach(function(c){ if(c && c.id && ids.indexOf(c.id) < 0) ids.push(c.id); });
        }
      } catch(e) {}
      return ids;
    }
    function countCustom(){
      let chat = 0, mood = 0, mats = 0;
      const ids = customContactIds();
      ids.forEach(function(id){
        chat += statusRead(id === 'public' ? STATUS_CHAT_KEY : STATUS_CHAT_KEY + '.' + id).length;
        mood += statusRead(id === 'public' ? STATUS_MOOD_KEY : STATUS_MOOD_KEY + '.' + id).length;
        if(MAT){
          const d = MAT.load(id);
          Object.keys(d.text || {}).forEach(function(k){ mats += (d.text[k] || []).length; });
        }
      });
      return { chat: chat, mood: mood, mats: mats, total: chat + mood + mats };
    }

    /* 只删自己添加的：聊天字卡 + 聊天状态 + 心情，系统预设与图片素材库不动 */
    function clearCustomCards(){
      const n = countCustom();
      if(!n.total){ H.toast('还没有自行添加的字卡'); return; }
      const parts = [];
      if(n.mats) parts.push('聊天字卡 ' + n.mats + ' 张');
      if(n.chat) parts.push('聊天状态 ' + n.chat + ' 个');
      if(n.mood) parts.push('心情 ' + n.mood + ' 个');
      H.confirm('清空字卡', '清空所有自行添加的字卡（公用 + 各联系人专属）？\n\n' + parts.join('、') + '。\n\n系统预设字卡不受影响，清空后不能恢复。', '清空').then(function(ok){
        if(!ok) return;
        const ids = customContactIds();
        const removedItems = [];
        if(MAT){
          ids.forEach(function(id){
            const d = MAT.load(id);
            Object.keys(d.text || {}).forEach(function(path){
              const arr = d.text[path];
              if(!Array.isArray(arr)) return;
              arr.forEach(function(it){ if(it && typeof it === 'object') removedItems.push(it); });
            });
          });
        }
        ids.forEach(function(id){
          statusWrite(id === 'public' ? STATUS_CHAT_KEY : STATUS_CHAT_KEY + '.' + id, []);
          statusWrite(id === 'public' ? STATUS_MOOD_KEY : STATUS_MOOD_KEY + '.' + id, []);
          if(MAT){
            const d = MAT.load(id);
            d.text = {};
            d.imports = [];
            MAT.save(id);
          }
        });
        if(MAT) MAT.invalidate();
        cleanupOrphanMedia(removedItems);
        notifyStatus();
        draw();
        H.toast('已清空自行添加的字卡');
      });
    }

    /* ---------------- 导出 JSON ----------------
       把本机自行添加的字卡导出成可再次导入的 JSON：
       保留分类 path、分组、权重，并把 mref 图片 / 语音还原成 dataURL 一起带走。 */
    let exporting = false;
    async function exportJson(){
      if(!MAT || exporting) return;
      exporting = true;
      wrap.querySelectorAll('[data-export-json]').forEach(function(b){ b.disabled = true; b.textContent = '导出中…'; });
      try {
        const store = window.Y && window.Y.store;
        const media = store && store.media;
        const d = MAT.load(curMatId());
        const paths = [];
        MAT.PATHS.forEach(function(p){
          if(Array.isArray(d.text[p.path]) && d.text[p.path].length) paths.push(p.path);
        });
        Object.keys(d.text || {}).forEach(function(p){
          if(MAT.isLegacyHiddenPath && MAT.isLegacyHiddenPath(p)) return;
          if(paths.indexOf(p) < 0 && Array.isArray(d.text[p]) && d.text[p].length) paths.push(p);
        });
        const cards = [];
        let missingMedia = 0;
        for(const path of paths){
          for(const rawIt of d.text[path]){
            let obj;
            if(rawIt && typeof rawIt === 'object'){
              obj = {};
              Object.keys(rawIt).forEach(function(k){
                if(k === 'id' || k === 'at' || k === 'system') return;
                obj[k] = rawIt[k];
              });
            } else {
              obj = { text: String(rawIt == null ? '' : rawIt) };
            }
            for(const field of ['src', 'audio']){
              const val = obj[field];
              if(typeof val === 'string' && val.indexOf('mref:') === 0){
                let raw = '';
                try {
                  if(media){
                    const nm = media.nameFrom ? media.nameFrom(val) : val.slice(5);
                    raw = await media.getRaw(nm) || '';
                    if(!raw && media.raw) raw = media.raw(val) || '';
                  }
                } catch(e) { raw = ''; }
                if(raw) obj[field] = raw;
                else { delete obj[field]; missingMedia++; }
              }
            }
            cards.push(Object.assign({ path: path }, obj));
          }
        }
        statusRead(statusScopeKey('chat')).forEach(function(c){
          const text = String(c.text || '').trim().slice(0, 12);
          if(!text) return;
          cards.push({
            path: 'status.聊天状态',
            text: text,
            tone: c.tone || 'online',
            weight: weightNum(c.weight, 5)
          });
        });
        statusRead(statusScopeKey('mood')).forEach(function(c){
          const text = String(c.text || '').trim().slice(0, 8);
          if(!text) return;
          cards.push({
            path: 'status.心情',
            text: text,
            emoji: String(c.emoji || '💬').trim().slice(0, 4) || '💬',
            group: String(c.group || '').trim().slice(0, 20),
            weight: weightNum(c.weight, 1)
          });
        });
        if(!cards.length){ H.toast('还没有可导出的字卡'); return; }
        const U = window.Y && window.Y.util;
        const nowD = new Date();
        const localDay = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
        const day = (U && U.todayKey) ? U.todayKey() : localDay;
        const sdNow = statusDisabledState();
        const pickKeys = function(map, test){
          const out = {};
          Object.keys(map || {}).forEach(function(k){ if(test(k)) out[k] = map[k]; });
          return out;
        };
        const isPresetStatusKey = function(k){ return /^sys-(chat|mood)-/.test(String(k)); };
        const matDisabled = (d.disabled && typeof d.disabled === 'object') ? JSON.parse(JSON.stringify(d.disabled)) : { cards: {}, groups: {}, on: {} };
        const payload = {
          app: 'yanio-cards',
          version: 2,
          scope: scope,
          contactId: scope === 'exclusive' ? String(contactMid || '') : '',
          contactName: scope === 'exclusive' ? contactNameOf(contactMid) : '',
          exportedAt: new Date().toISOString(),
          prefs: {
            matDisabled: matDisabled,
            status: {
              chatGroup: !!sdNow.chatGroup,
              moodGroup: !!sdNow.moodGroup,
              chatWeights: pickKeys(sdNow.chatWeights, isPresetStatusKey),
              moodWeights: pickKeys(sdNow.moodWeights, isPresetStatusKey),
              chatCards: pickKeys(sdNow.chatCards, isPresetStatusKey),
              moodCards: pickKeys(sdNow.moodCards, isPresetStatusKey),
              chatOn: pickKeys(sdNow.chatOn, isPresetStatusKey),
              moodOn: pickKeys(sdNow.moodOn, isPresetStatusKey)
            }
          },
          cards: cards
        };
        const text = JSON.stringify(payload, null, 2);
        if(U && U.download) U.download('yanio-cards-' + day + '.json', text, 'application/json;charset=utf-8');
        else {
          const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'yanio-cards-' + day + '.json';
          document.body.appendChild(a);
          a.click();
          setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1200);
        }
        H.toast('已导出 ' + cards.length + ' 张字卡' +
          (missingMedia ? '（' + missingMedia + ' 个图片 / 语音未能读出，已只导出文字）' : ''), missingMedia ? 3600 : 1800);
      } catch(e) {
        H.toast('导出失败，再试一次');
      } finally {
        exporting = false;
        wrap.querySelectorAll('[data-export-json]').forEach(function(b){ b.disabled = false; b.textContent = '导出 JSON'; });
      }
    }

    /* ---------------- 导入 JSON ---------------- */
    function addCustomStatus(kind, item){
      const text = String(item.text || '').slice(0, kind === 'chat' ? 12 : 8);
      if(!text) return false;
      const key = statusScopeKey(kind);
      const list = statusRead(key);
      if(kind === 'chat'){
        if(statusChatCards(key).some(function(c){ return c.text === text; })) return false;
        list.push({ id: statusUid(), text: text, tone: item.tone || 'online', weight: weightNum(item.weight, 5), system: false });
      } else {
        const emoji = String(item.emoji || '💬').slice(0, 4) || '💬';
        if(statusMoodCards(key).some(function(c){ return c.text === text && c.emoji === emoji; })) return false;
        list.push({ id: statusUid(), text: text, emoji: emoji, group: String(item.group || '').trim().slice(0, 20) || '导入', weight: weightNum(item.weight, 1), system: false });
      }
      statusWrite(key, list);
      return true;
    }

    function importJson(){
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      inp.multiple = true;
      inp.style.display = 'none';
      inp.onchange = function(){
        const files = Array.from(inp.files || []);
        inp.remove();
        if(files.length) runImport(files);
      };
      /* 挂到 DOM 再点：分离节点的文件选择弹窗在部分浏览器 / 自动化场景不触发 */
      wrap.appendChild(inp);
      inp.click();
    }

    /* ---------------- 导入 TXT ----------------
       一行一张字卡；单独一行【分组名】可切换分组，后面的字卡都进入该分组。
       预览里可取消勾选「把【】当作分组名」，此时【】行按普通字卡导入。
       没有分组时使用当前分类（添加面板开着时带上选中的分组），
       解析后走与 JSON 同一套预览和确认导入。 */
    function importTxt(){
      const target0 = txtImportTarget();
      const blocked0 = txtTargetBlockedMsg(target0.path);
      if(blocked0){ H.toast(blocked0, 3600); return; }
      txtTargetOverride = null;
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.txt,text/plain';
      inp.multiple = true;
      inp.style.display = 'none';
      inp.onchange = function(){
        const files = Array.from(inp.files || []);
        inp.remove();
        if(files.length) runTxtImport(files);
      };
      wrap.appendChild(inp);
      inp.click();
    }
    function txtTargetAllowed(path){
      const p = String(path || '');
      return !(p === 'import.语音' || p === 'import.表情包' || p === 'import.图片');
    }
    function txtTargetBlockedMsg(path){
      if(path === 'import.语音') return '语音字卡不能从 TXT 导入，请到添加面板上传音频文件';
      if(path === 'import.表情包' || path === 'import.图片') return '表情包 / 图片字卡需要上传图片或导入图片链接，TXT 只能导入文字类字卡';
      return '';
    }
    function txtTargetItems(){
      if(grp === 'top'){
        return [
          { value: 'status.聊天状态', label: MAT.pathLabel('status.聊天状态') },
          { value: 'status.心情', label: MAT.pathLabel('status.心情') }
        ];
      }
      if(grp === 'phone') return phoneCatItems();
      return cardCatItems().filter(function(it){
        const v = String(it && it.value || '');
        const p = v.indexOf('|') < 0 ? v : v.slice(0, v.indexOf('|'));
        return txtTargetAllowed(p) && String(it.value || '').indexOf('__manage__') < 0;
      });
    }
    function txtImportTarget(){
      if(txtTargetOverride && txtTargetOverride.path){
        return { path: txtTargetOverride.path, group: txtTargetOverride.group || '' };
      }
      if(grp === 'top'){
        return { path: catFilter === 'status.心情' ? 'status.心情' : 'status.聊天状态', group: '' };
      }
      if(grp === 'phone'){
        if(addOpen && $('#add-phone-cat', wrap)){
          const p = phonePick();
          if(p && p.path) return p;
        }
        const cats = phoneCats();
        const hit = cats.find(function(c){ return c.path === catFilter; });
        return { path: hit ? hit.path : (cats[0] ? cats[0].path : ''), group: '' };
      }
      if(addOpen && $('#add-card-cat', wrap)){
        const p = cardPick();
        if(p && p.path) return p;
      }
      const cats = listCats();
      const hit = cats.find(function(c){ return c.path === catFilter; });
      return { path: hit ? hit.path : (cats[0] ? cats[0].path : 'import.主字卡'), group: '' };
    }
    function txtItemFor(path, rawItem, group){
      const meta = MAT.PATHS.find(function(p){ return p.path === path; }) || { path: path, kind: 'text' };
      const raw = String(rawItem && (rawItem.text != null && rawItem.text !== '' ? rawItem.text : rawItem.title) || '').trim();
      if(!raw) return null;
      if(!txtTargetAllowed(path)) return null;
      let item;
      if(path === 'import.触碰动作'){
        const parts = raw.split(/\s*[|｜]\s*/);
        const label = String(parts[0] || '').trim().slice(0, 180);
        if(!label) return null;
        item = { text: label };
        if(parts[1]) item.touchToUser = parts[1].slice(0, 120);
        if(parts[2]) item.touchToPeer = parts[2].slice(0, 120);
        if(parts[3]) item.ask = parts[3].slice(0, 120);
        if(parts[4]) item.askCore = parts[4].slice(0, 120);
      } else if(meta.kind === 'status'){
        const text = raw.replace(/\s+/g, ' ').trim().slice(0, 12);
        if(!text) return null;
        item = { text: text, tone: 'online', weight: 5 };
      } else if(meta.kind === 'mood'){
        const m = parseMoodLine(raw, '💬');
        if(!m) return null;
        item = { text: m.text, emoji: m.emoji, weight: 1 };
      } else if(meta.kind === 'photo'){
        const parts = raw.split(/\s*[|｜]\s*/);
        const name = String(parts[0] || '').trim().slice(0, 60);
        if(!name) return null;
        item = { name: name, note: String(parts[1] || '').trim().slice(0, 120) };
      } else {
        item = { text: raw.slice(0, 180) };
      }
      if(path === 'status.心情') item.group = group || '导入';
      else if(group && path !== 'status.聊天状态') item.group = group;
      return item;
    }
    function parseTxtCards(raw, fileName, target, bracketAsGroup){
      const path = target.path;
      const items = [];
      const seen = {};
      let dups = 0;
      let invalid = 0;
      let curGroup = '';
      const needSingleEmoji = path === 'import.emoji' || path === 'import.短信贴纸';
      String(raw || '').replace(/\r\n?/g, '\n').split('\n').forEach(function(line){
        const s = line.trim();
        if(!s) return;
        if(bracketAsGroup){
          const m = s.match(/^【([^】]*)】$/);
          if(m){
            curGroup = m[1].trim().slice(0, 24);
            return;
          }
        }
        const item = txtItemFor(path, { text: s }, curGroup || target.group || '');
        if(!item){ invalid++; return; }
        if(needSingleEmoji && !isSingleEmoji(String(item.text || ''))){
          invalid++;
          return;
        }
        const key = path + '\u0000' + MAT.cardDedupeKey(path, item);
        if(seen[key]){ dups++; return; }
        seen[key] = 1;
        items.push({ path: path, item: item });
      });
      if(!items.length && !invalid) return null;
      return { name: fileName || 'TXT 字卡', items: items, dups: dups, invalid: invalid, kind: 'txt' };
    }
    function parseTxtRawFiles(rawFiles){
      const target = txtImportTarget();
      if(!target.path) return [];
      const parsed = [];
      rawFiles.forEach(function(f){
        const p = parseTxtCards(f.raw, f.name, target, txtBracketAsGroup);
        if(p && (p.items.length || p.invalid)) parsed.push(p);
      });
      return parsed;
    }
    async function runTxtImport(files){
      if(!MAT){ H.toast('导入模块没有加载'); return; }
      const target0 = txtImportTarget();
      const blocked0 = txtTargetBlockedMsg(target0.path);
      if(blocked0){ H.toast(blocked0, 3600); return; }
      const rawFiles = [];
      for(const f of files){
        try {
          rawFiles.push({ name: f.name || 'TXT 字卡', raw: await readTextFile(f) });
        } catch(e) {}
      }
      if(!rawFiles.length){ H.toast('这些 TXT 文件读不出来'); return; }
      pendingTxtRaw = rawFiles;
      const parsed = parseTxtRawFiles(rawFiles);
      const hasItems = parsed.some(function(p){ return p.items.length > 0; });
      if(!hasItems){
        const inv = parsed.reduce(function(s, p){ return s + (Number(p.invalid) || 0); }, 0);
        pendingTxtRaw = null;
        H.toast(inv ? 'TXT 里没有可导入的字卡：' + inv + ' 行不符合所选分类（emoji / 短信贴纸只收单个 emoji）' : '这些 TXT 里没有可导入的字卡', 3600);
        return;
      }
      showPreview(parsed);
    }

    /* 先解析、弹预览（每个文件按分类 / 分组列数量），确认后才写库 */
    let pendingParsed = null;
    let pendingTxtRaw = null;
    let txtBracketAsGroup = true;
    let txtTargetOverride = null;
    let previewOv = null;
    let committing = false;
    function hidePreview(){
      if(previewOv){ unbindOverlay(previewOv); previewOv = null; }
    }
    function showPreview(parsedList){
      const keepPrev = previewOv && previewOv._ovPrev ? previewOv._ovPrev : null;
      hidePreview();
      pendingParsed = parsedList;
      let total = 0;
      let dupTotal = 0;
      let invalidTotal = 0;
      const blocks = parsedList.map(function(p){
        const byPath = {};
        p.items.forEach(function(x){
          if(!byPath[x.path]) byPath[x.path] = { total: 0, groups: {} };
          byPath[x.path].total++;
          const gn = (x.item && x.item.group ? String(x.item.group).trim() : '') || '未分组';
          byPath[x.path].groups[gn] = (byPath[x.path].groups[gn] || 0) + 1;
        });
        total += p.items.length;
        dupTotal += Number(p.dups) || 0;
        invalidTotal += Number(p.invalid) || 0;
        const rows = Object.keys(byPath).map(function(k){
          const v = byPath[k];
          const names = Object.keys(v.groups);
          const chips = (names.length > 1 || names[0] !== '未分组')
            ? '<div class="pv-groups">' + names.map(function(n){
                return '<span class="pv-g">' + esc(n) + ' ×' + v.groups[n] + '</span>';
              }).join('') + '</div>'
            : '';
          const label = MAT ? String(MAT.pathLabel(k) || k) : k;
          return '<div class="pv-row"><b>' + esc(label) + '</b><i>' + v.total + ' 张</i>' + chips + '</div>';
        }).join('');
        const dupNote = p.dups ? ' · 自动去重 ' + p.dups + ' 张' : '';
        const invNote = p.invalid ? ' · 跳过不符合格式 ' + p.invalid + ' 行' : '';
        return '<div class="pv-file"><h5>' + esc(p.name || '外部字卡') + '<small>' + p.items.length + ' 张' + dupNote + invNote + '</small></h5>' + rows + '</div>';
      }).join('');
      const destName = scope === 'exclusive' ? ('专属 · ' + contactNameOf(contactMid)) : '公用字卡';
      const ownFiles = parsedList.filter(function(p){ return p && p.fromOwn && p.scope; });
      let mismatch = '';
      if(ownFiles.length){
        const seenScopes = {};
        ownFiles.forEach(function(p){
          const lab = p.scope === 'exclusive' ? ('专属 · ' + contactNameOf(p.contactId || contactMid)) : '公用字卡';
          seenScopes[lab] = 1;
        });
        const expLabel = Object.keys(seenScopes).join('、');
        if(expLabel !== destName){
          mismatch = '<p class="pv-dest-warn">文件导出时为「' + esc(expLabel) + '」，当前选择「' + esc(destName) + '」；可在上面切换导入目标。</p>';
        }
      }
      const destHtml = '<div class="pv-dest">' +
        '<div class="pv-dest-row"><span class="pv-dest-k">导入到</span>' +
          '<button class="lib-app' + (scope === 'public' ? ' on' : '') + '" type="button" data-pv-scope="public">公用字卡</button>' +
          '<button class="lib-app' + (scope === 'exclusive' ? ' on' : '') + '" type="button" data-pv-scope="exclusive">专属 · ' + esc(contactNameOf(contactMid)) + '</button>' +
        '</div>' + mismatch +
        '<p class="pv-dest-hint">' + (scope === 'exclusive'
          ? '只导入到「' + esc(contactNameOf(contactMid)) + '」的专属字卡，其他联系人不共用。'
          : '导入后所有联系人都能抽到。') + '</p>' +
      '</div>';
      const txtMode = !!(pendingTxtRaw && pendingTxtRaw.length && parsedList.some(function(p){ return p.kind === 'txt'; }));
      let txtTip = '';
      if(txtMode){
        const target = txtImportTarget();
        const targetLabel = MAT ? String(MAT.pathLabel(target.path) || target.path) : target.path;
        txtTip = '<div class="pv-txt-tip">' +
          '<b>TXT 导入说明</b>' +
          '<p>一行一张字卡；单独一行的【分组名】会切换分组，后面的字卡都会放进这个分组。</p>' +
          '<div class="pv-txt-target"><span>导入分类</span>' +
            '<button class="id-btn pv-target-btn" type="button" data-pv-txt-target>' +
              esc(targetLabel) + (target.group ? ' · ' + esc(target.group) : '') +
            '</button>' +
          '</div>' +
          '<label class="pv-opt"><input type="checkbox" id="pv-txt-bracket"' + (txtBracketAsGroup ? ' checked' : '') + '> 把【】当作分组名</label>' +
          '<span class="pv-txt-sub">取消勾选后，带【】的行会当作普通字卡文字导入。</span>' +
          '</div>';
      }
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card">' +
        '<header><b>导入预览</b><span>' + parsedList.length + ' 个文件 · 共 ' + total + ' 张' +
          (dupTotal ? ' · 自动去重 ' + dupTotal + ' 张' : '') +
          (invalidTotal ? ' · 跳过 ' + invalidTotal + ' 行' : '') + '</span></header>' +
        '<div class="pv-list">' + destHtml + txtTip + blocks + '</div>' +
        '<footer><span class="rp-hint">' +
          (dupTotal ? '文件内重复已自动跳过 ' + dupTotal + ' 张，与已有字卡重复的也会自动跳过' : '重复的字卡会自动跳过') +
        '</span>' +
        '<button class="id-btn" type="button" data-pv-cancel>取消</button>' +
        '<button class="id-btn pv-ok" type="button" data-pv-ok>确认导入 ' + total + ' 张</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      previewOv = ov;
      bindOverlay(ov, function(){
        pendingParsed = null;
        pendingTxtRaw = null;
        hidePreview();
      });
      if(keepPrev && !ov._ovPrev) ov._ovPrev = keepPrev;
    }

    async function runImport(files){
      if(!MAT){ H.toast('导入模块没有加载'); return; }
      const parsed = [];
      for(const f of files){
        try {
          const text = await readTextFile(f);
          const p = MAT.parseCardsJson(text);
          if(p && p.items.length){
            try {
              const root = JSON.parse(text);
              if(root && typeof root === 'object' && root.app === 'yanio-cards'){
                p.fromOwn = true;
                p.scope = root.scope === 'exclusive' ? 'exclusive' : 'public';
                p.contactId = String(root.contactId || '');
                p.prefs = root.prefs && typeof root.prefs === 'object' ? root.prefs : null;
              }
            } catch(e) {}
            parsed.push(p);
          }
        } catch(e) {}
      }
      if(!parsed.length){ H.toast('这些文件里没有可识别的字卡'); return; }
      pendingTxtRaw = null;
      txtTargetOverride = null;
      showPreview(parsed);
    }

    /* 让出主线程，让进度动画能画出来 */
    function nextFrame(){
      return new Promise(function(r){ requestAnimationFrame(function(){ setTimeout(r, 0); }); });
    }
    function showProgress(total){
      hidePreview();
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card pv-run">' +
        '<header><b>正在导入</b><span class="pv-run-count">0 / ' + total + '</span></header>' +
        '<div class="pv-run-body"><div class="pv-run-bar"><i></i></div>' +
        '<div class="pv-run-tip">准备中…</div></div>' +
        '</div>';
      wrap.appendChild(ov);
      return {
        set(n, tip){
          const c = $('.pv-run-count', ov); if(c) c.textContent = n + ' / ' + total;
          const bar = $('.pv-run-bar i', ov); if(bar) bar.style.width = (total ? Math.round(n / total * 100) : 100) + '%';
          const t = $('.pv-run-tip', ov); if(t && tip) t.textContent = tip;
        },
        done(){ ov.remove(); }
      };
    }

    /* ---------------- 分组管理弹层 ----------------
       新建 / 改名 / 删除分组；删除不删字卡，里面的字卡回到未分组。 */
    function hideGroupModal(){
      if(groupModalOv){ unbindOverlay(groupModalOv); groupModalOv = null; }
    }
    function renderGroupModal(){
      const keepPrev = groupModalOv && groupModalOv._ovPrev ? groupModalOv._ovPrev : null;
      hideGroupModal();
      if(!gmPath || !MAT) return;
      const cards = MAT.importedRaw(curMatId(), gmPath);
      const groups = MAT.groupList(curMatId(), gmPath);
      const ungrouped = cards.filter(function(it){ return !(it && typeof it === 'object' && it.group); }).length;
      const rows = groups.map(function(g){
        const n = cards.filter(function(it){ return it && typeof it === 'object' && it.group === g; }).length;
        return '<div class="gm-row">' +
          '<input type="search" class="id-input gm-name" maxlength="24" value="' + esc(g) + '" aria-label="分组名">' +
          '<span class="gm-count">' + n + ' 张</span>' +
          '<button class="id-btn" type="button" data-gm-rename="' + esc(g) + '">改名</button>' +
          '<button class="id-btn danger" type="button" data-gm-del="' + esc(g) + '">删除</button>' +
          '</div>';
      }).join('');
      const label = MAT.pathLabel(gmPath) || gmPath;
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card gm-card">' +
        '<header><b>分组管理</b><span>' + esc(label) + ' · ' + groups.length + ' 个分组</span></header>' +
        '<div class="pv-list">' +
          (rows || '<div class="lib-empty">还没有分组，在下面建一个。</div>') +
          '<div class="gm-row gm-new">' +
            '<input type="search" class="id-input" id="gm-new-name" maxlength="24" placeholder="新分组名">' +
            '<button class="id-btn" type="button" data-gm-new>新建</button>' +
          '</div>' +
          '<p class="rp-hint gm-hint">删除分组不会删字卡，里面的字卡回到未分组；分组名会同步到聊天表情面板等处。</p>' +
        '</div>' +
        '<footer><span class="rp-hint">这个分类共 ' + cards.length + ' 张，未分组 ' + ungrouped + ' 张</span>' +
        '<button class="id-btn" type="button" data-gm-close>完成</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      groupModalOv = ov;
      bindOverlay(ov, function(){ gmPath = ''; hideGroupModal(); draw(); }, {
        initialFocus: function(){ return groups.length ? ov.querySelector('.gm-name') : $('#gm-new-name', ov); }
      });
      if(keepPrev && !ov._ovPrev) ov._ovPrev = keepPrev;
    }

    /* ---------------- 分组选择弹层（组多时：可搜索的精准定位） ---------------- */
    let gpPath = '';
    function hideGroupPick(){
      if(groupPickOv){ unbindOverlay(groupPickOv); groupPickOv = null; }
    }
    function closeGroupPick(){ gpPath = ''; hideGroupPick(); }
    function groupPickRows(path, q){
      if(!MAT) return '';
      const all = MAT.importedRaw(curMatId(), path);
      const buckets = unionBuckets(path, groupBuckets(all));
      const cur = groupFilter[path] || 'all';
      const norm = String(q || '').trim().toLowerCase();
      const rows = [{ name: 'all', label: '全部', count: all.length }].concat(buckets.map(function(b){
        return { name: b.name, label: b.name, count: b.count };
      })).filter(function(x){ return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0; });
      if(!rows.length) return '<div class="lib-empty">没有匹配的分组</div>';
      return rows.map(function(x){
        return '<button class="gp-row' + (x.name === cur ? ' on' : '') + '" type="button" ' +
          'data-gpick-path="' + esc(path) + '" data-gpick-set="' + esc(x.name) + '">' +
          '<span class="gp-nm">' + esc(x.label) + '</span><span class="gp-ct">' + x.count + ' 张</span></button>';
      }).join('');
    }
    function paintGroupPickList(q){
      const list = $('.gp-list', wrap);
      if(list) list.innerHTML = groupPickRows(gpPath, q);
    }
    function openGroupPick(path){
      if(!MAT) return;
      gpPath = path;
      hideGroupPick();
      const all = MAT.importedRaw(curMatId(), path);
      const buckets = unionBuckets(path, groupBuckets(all));
      const label = MAT.pathLabel(path) || path;
      const ov = document.createElement('div');
      ov.className = 'lib-modal';
      ov.innerHTML = '<div class="pv-card gp-card">' +
        '<header><b>选择分组</b><span>' + esc(label) + ' · ' + buckets.length + ' 个分组</span></header>' +
        '<div class="gp-search"><input type="search" class="id-input" id="gp-q" placeholder="搜索分组名…" autocomplete="off"></div>' +
        '<div class="pv-list gp-list">' + groupPickRows(path, '') + '</div>' +
        '<footer><span class="rp-hint">分组多时直接搜名字</span><button class="id-btn" type="button" data-gpick-close>取消</button></footer>' +
        '</div>';
      wrap.appendChild(ov);
      groupPickOv = ov;
      bindOverlay(ov, closeGroupPick, { initialFocus: function(){ return $('#gp-q', ov); } });
      const inp = $('#gp-q', ov);
      if(inp) inp.addEventListener('input', function(){ paintGroupPickList(inp.value); });
    }

    async function applyImportPrefs(parsed){
      if(!MAT || !Array.isArray(parsed)) return;
      const list = parsed.filter(function(p){ return p && p.prefs && typeof p.prefs === 'object'; });
      if(!list.length) return;
      const id = curMatId();
      const d = MAT.load(id);
      if(!d.disabled || typeof d.disabled !== 'object') d.disabled = { cards: {}, groups: {}, on: {} };
      let matChanged = false;
      let statusChanged = false;
      list.forEach(function(p){
        const md = p.prefs.matDisabled;
        if(md && typeof md === 'object'){
          ['cards', 'groups', 'on'].forEach(function(bucket){
            const src = md[bucket];
            if(!src || typeof src !== 'object') return;
            if(!d.disabled[bucket] || typeof d.disabled[bucket] !== 'object') d.disabled[bucket] = {};
            Object.keys(src).forEach(function(k){
              if(src[k]){ d.disabled[bucket][k] = 1; matChanged = true; }
            });
          });
        }
        const st = p.prefs.status;
        if(st && typeof st === 'object'){
          SD = statusDisabledState();
          if(typeof st.chatGroup === 'boolean'){ SD.chatGroup = st.chatGroup; statusChanged = true; }
          if(typeof st.moodGroup === 'boolean'){ SD.moodGroup = st.moodGroup; statusChanged = true; }
          ['chatWeights', 'moodWeights', 'chatCards', 'moodCards', 'chatOn', 'moodOn'].forEach(function(bucket){
            const src = st[bucket];
            if(!src || typeof src !== 'object') return;
            if(!SD[bucket] || typeof SD[bucket] !== 'object') SD[bucket] = {};
            Object.keys(src).forEach(function(k){
              if(!/^sys-(chat|mood)-/.test(String(k))) return;
              SD[bucket][k] = src[k];
              statusChanged = true;
            });
          });
        }
      });
      if(matChanged){
        const ok = await MAT.saveAsync(id);
        if(!ok){
          const d2 = MAT.load(id);
          if(d2 && d2.disabled) d2.disabled = { cards: {}, groups: {}, on: {} };
          MAT.invalidate();
        }
      }
      if(statusChanged){
        saveStatusDisabled(SD);
        notifyStatus();
      }
    }

    async function commitImport(parsed){
      const store = window.Y && window.Y.store;
      const importName = parsed.some(function(p){ return p.kind === 'txt'; }) ? '字卡 TXT 导入' : '字卡 JSON 导入';
      const total = parsed.reduce(function(s, p){ return s + p.items.length; }, 0);
      const prog = showProgress(total);
      committing = true;
      try {
      let added = 0;
      let dupSkipped = 0;
      let emptySkipped = 0;
      let done = 0;
      const intraDups = parsed.reduce(function(s, p){ return s + (Number(p.dups) || 0); }, 0);
      const batch = [];
      const addedKeys = {};
      /* 去重集合：每个 path 建一次 Set（按 cardDedupeKey：图片/语音认内容，
         文字认文案）；旧卡里的 mref 先从 IndexedDB 取回原图再算指纹，
         这样同一份文件重复导入时同图能认出来，同名不同图也不会被误吞。 */
      const existing = {};
      const mediaStore = store && store.media ? store.media : null;
      async function existingKeysFor(path){
        if(existing[path]) return existing[path];
        const s = new Set();
        const list = MAT.importedRaw(curMatId(), path);
        const mediaPath = path === 'import.表情包' || path === 'import.图片' || path === 'import.语音' || path === 'import.短信贴纸';
        for(const it of list){
          let keyItem = it;
          if(mediaPath && it && typeof it === 'object' && mediaStore && mediaStore.getRaw){
            let copy = null;
            for(const field of ['src', 'audio']){
              const v = String(it[field] || '');
              if(v.indexOf('mref:') !== 0) continue;
              let raw = '';
              try {
                const nm = mediaStore.nameFrom ? mediaStore.nameFrom(v) : v.slice(5);
                raw = await mediaStore.getRaw(nm) || '';
              } catch(e) { raw = ''; }
              if(!raw) continue;
              if(!copy) copy = Object.assign({}, it);
              copy[field] = raw;
            }
            if(copy) keyItem = copy;
          }
          s.add(MAT.cardDedupeKey(path, keyItem));
        }
        existing[path] = s;
        return s;
      }
      /* 状态字卡不逐条读写 localStorage：循环里先攒进缓冲，最后一次性落盘 */
      const pendingStatus = { chat: [], mood: [] };
      const statusSeen = {
        chat: new Set(statusChatCards(STATUS_CHAT_KEY).concat(statusChatCards(statusScopeKey('chat'))).map(function(c){ return c.text; })),
        mood: new Set(statusMoodCards(STATUS_MOOD_KEY).concat(statusMoodCards(statusScopeKey('mood'))).map(function(c){ return c.emoji + '|' + c.text; }))
      };
      function queueStatus(kind, item){
        const text = String(item.text || '').slice(0, kind === 'chat' ? 12 : 8);
        if(!text) return 'empty';
        const emoji = String(item.emoji || '💬').slice(0, 4) || '💬';
        const k = kind === 'chat' ? text : (emoji + '|' + text);
        if(statusSeen[kind].has(k)) return 'dup';
        statusSeen[kind].add(k);
        pendingStatus[kind].push(kind === 'chat'
          ? { id: statusUid(), text: text, tone: item.tone || 'online', weight: weightNum(item.weight, 5), system: false }
          : { id: statusUid(), text: text, emoji: emoji, group: String(item.group || '').trim().slice(0, 20) || '导入', weight: weightNum(item.weight, 1), system: false });
        return 'added';
      }
      let lastYieldAt = { done: 0, ts: 0 };
      let mediaFail = false;
      const pendingMedia = [];
      for(const p of parsed){
        for(const x of p.items){
          const item = x.item || {};
          const hadImg = !!(item.src && /^data:/i.test(item.src));
          const hadAudio = !!(item.audio && /^data:/i.test(item.audio));
          done++;
          if(x.path === 'status.聊天状态' || x.path === 'status.心情'){
            const qs = queueStatus(x.path === 'status.心情' ? 'mood' : 'chat', item);
            if(qs === 'added') added++;
            else if(qs === 'dup') dupSkipped++;
            else emptySkipped++;
          } else {
            const text = cardText(item);
            const isMedia = x.path === 'import.表情包' || x.path === 'import.图片' || x.path === 'import.语音' || x.path === 'import.短信贴纸';
            const itemKey = (text || (isMedia && (item.src || item.audio))) ? MAT.cardDedupeKey(x.path, item) : '';
            const key = x.path + '\u0000' + itemKey;
            if(!itemKey){
              emptySkipped++;
            } else if(addedKeys[key] || (await existingKeysFor(x.path)).has(itemKey)){
              dupSkipped++;
            } else {
              /* 备份里的 data: 图片一律转存 IndexedDB，字卡只留 mref，不撑爆 localStorage。
                 必须 force：小图以前会内联 dataURL 留在字卡 JSON 里，几千张就把配额顶满，
                 整次 save 失败 → 显示「已导入 N 张」但列表 0 张、刷新即空。
                 文件名按内容哈希（refFor）：同图复用同一 mref，下次导入也认得出重复。
                 IDB 不可用/写失败时不能把 dataURL 原样塞回去，直接中止并如实报错。 */
              if(hadImg || hadAudio){
                if(!(store && store.media && store.media.putMany && store.media.isRef)){ mediaFail = true; break; }
                try {
                  if(hadImg){
                    const rawImg = item.src;
                    let name = '';
                    if(store.media.refFor){
                      const ref = store.media.refFor('card', rawImg);
                      if(ref && ref.indexOf('mref:') === 0) name = ref.slice(5);
                    }
                    if(!name) name = 'card-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
                    item.src = 'mref:' + name;
                    pendingMedia.push({ name: name, dataUrl: rawImg });
                  }
                  if(hadAudio){
                    const rawAudio = item.audio;
                    let name = '';
                    if(store.media.refFor){
                      const ref = store.media.refFor('card-audio', rawAudio);
                      if(ref && ref.indexOf('mref:') === 0) name = ref.slice(5);
                    }
                    if(!name) name = 'card-audio-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
                    item.audio = 'mref:' + name;
                    pendingMedia.push({ name: name, dataUrl: rawAudio });
                  }
                } catch(e){ mediaFail = true; break; }
              }
              addedKeys[key] = 1;
              batch.push({ path: x.path, item: item });
              added++;
            }
          }
          /* 进度条不必逐条等帧：每 25 张或超过 50ms 才让出一次主线程。
             之前每张都 rAF + setTimeout，大 JSON 逐卡一帧是导入慢的主因。 */
          const now = performance.now();
          if(hadImg || hadAudio || done - (lastYieldAt.done || 0) >= 25 || !lastYieldAt.ts || now - lastYieldAt.ts > 50){
            prog.set(done, hadImg ? '转存图片中…' : (hadAudio ? '转存语音中…' : '写入字卡中…'));
            await nextFrame();
            lastYieldAt = { done: done, ts: performance.now() };
          }
        }
        if(mediaFail) break;
      }
      if(!mediaFail && pendingMedia.length){
        try {
          prog.set(done, '写入图片中…');
          await store.media.putMany(pendingMedia, { force: true });
        } catch(e) { mediaFail = true; }
      }
      if(mediaFail){
        MAT.invalidate();
        throw new Error('MEDIA_FAIL');
      }
      if(pendingStatus.chat.length) statusWrite(statusScopeKey('chat'), statusRead(statusScopeKey('chat')).concat(pendingStatus.chat));
      if(pendingStatus.mood.length) statusWrite(statusScopeKey('mood'), statusRead(statusScopeKey('mood')).concat(pendingStatus.mood));
      let saved = true;
      if(batch.length){
        const wr = await MAT.addTextBatchAsync(curMatId(), batch, { name: importName, count: added });
        saved = !!(wr && wr.saved);
      } else if(added && MAT){
        const d = MAT.load(curMatId());
        d.imports.push({ name: importName, count: added, at: Date.now() });
        d.imports = d.imports.slice(-40);
        saved = await MAT.saveAsync(curMatId());
        if(!saved) MAT.invalidate();
      }
      if(saved) await applyImportPrefs(parsed);
      notifyStatus();
      src = 'added';
      if(parsed.some(function(p){ return p.items.some(function(x){ return x.path.indexOf('status.') === 0; }); })) grp = 'top';
      else if(parsed.some(function(p){ return p.items.some(function(x){ return x.path.indexOf('import.') === 0; }); })) grp = 'cards';
      else grp = 'phone';
      /* 导入后回到自动挑选：哪个分类有新导入的卡就落在哪个分类，不再停在主字卡显示 0 张 */
      catFilter = 'all';
      draw();
      if(!saved){
        H.toast('这次导入没有保存（刷新后会丢），请稍后再试', 4200);
        return;
      }
      const deduped = dupSkipped + intraDups;
      if(added){
        H.toast('已导入 ' + added + ' 张字卡' +
          (deduped ? '，自动去重跳过 ' + deduped + ' 张重复' : ''), deduped ? 3000 : 1800);
      } else if(deduped){
        H.toast('已导入 0 张字卡：' + deduped + ' 张重复已自动去重跳过', 3000);
      } else {
        H.toast(emptySkipped ? '没有可导入的字卡' : '没有新的字卡');
      }
      } catch(e) {
        H.toast(e && e.message === 'MEDIA_FAIL'
          ? '图片没能存进本地，这次导入没有保存'
          : '导入出错了，请重试', 4200);
      } finally {
        prog.done();
        committing = false;
      }
    }

    /* ---------------- 事件 ---------------- */
    function clearCardPress(){
      if(cardPress && cardPress.timer) clearTimeout(cardPress.timer);
      cardPress = null;
    }
    function releaseCardPressSuppress(){
      if(!cardPressSuppress) return;
      if(cardPressSuppressTimer) clearTimeout(cardPressSuppressTimer);
      cardPressSuppressTimer = setTimeout(function(){
        cardPressSuppressTimer = 0;
        cardPressSuppress = false;
      }, 450);
    }
    function enterCardBatch(bkey){
      if(!bkey || src !== 'added') return;
      clearCardPress();
      cardPressSuppress = true;
      try { if(navigator.vibrate) navigator.vibrate(8); } catch(err) {}
      batchOn = true;
      batchSel = {};
      batchSel[bkey] = 1;
      draw();
    }
    function isCardPressTarget(e){
      if(!e || !e.target || !e.target.closest) return null;
      const card = e.target.closest('.lib-card[data-bkey]');
      if(!card) return null;
      if(e.target.closest('button, input, select, textarea, a, label')) return null;
      return card;
    }
    wrap.addEventListener('pointerdown', function(e){
      /* 新手势开始：上一发长按留下的 click 屏蔽作废，避免吞掉下一次点击 */
      if(cardPressSuppress){
        cardPressSuppress = false;
        if(cardPressSuppressTimer){ clearTimeout(cardPressSuppressTimer); cardPressSuppressTimer = 0; }
      }
      if(e.button && e.button !== 0) return;
      if(batchOn || src !== 'added' || committing) return;
      const card = isCardPressTarget(e);
      if(!card) return;
      const bkey = card.dataset.bkey || '';
      if(!bkey) return;
      clearCardPress();
      cardPress = {
        x: e.clientX, y: e.clientY, key: bkey,
        timer: setTimeout(function(){
          const press = cardPress;
          cardPress = null;
          if(!press) return;
          enterCardBatch(press.key);
        }, 480)
      };
    }, { passive: true });
    wrap.addEventListener('pointermove', function(e){
      if(!cardPress) return;
      if(Math.abs(e.clientX - cardPress.x) > 9 || Math.abs(e.clientY - cardPress.y) > 9) clearCardPress();
    }, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(ev){
      wrap.addEventListener(ev, function(){
        clearCardPress();
        releaseCardPressSuppress();
      }, { passive: true });
    });
    wrap.addEventListener('contextmenu', function(e){
      if(src !== 'added') return;
      const card = isCardPressTarget(e);
      if(!card) return;
      e.preventDefault();
      clearCardPress();
      if(batchOn) return;
      enterCardBatch(card.dataset.bkey || '');
    });
    wrap.addEventListener('click', function(e){
      if(cardPressSuppress){
        cardPressSuppress = false;
        if(cardPressSuppressTimer){ clearTimeout(cardPressSuppressTimer); cardPressSuppressTimer = 0; }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      /* 弹层蒙版：点空白处关闭（导入进行中不允许关） */
      if(e.target.classList && e.target.classList.contains('lib-modal')){
        if(e.target === groupModalOv){ gmPath = ''; hideGroupModal(); draw(); return; }
        if(e.target === groupPickOv){ closeGroupPick(); return; }
        if(e.target === fullAddOv){ closeFullAdd(); return; }
        if(e.target === previewOv){
          if(!committing){ pendingParsed = null; pendingTxtRaw = null; hidePreview(); }
          return;
        }
        if(e.target.querySelector('.act-edit-card, .msg-edit-card, .gen-edit-card, .st-edit-card')) hideActEdit();
        return;
      }
      if(committing) return;

      const pvImg = e.target.closest('[data-img-preview]');
      if(pvImg){
        if(pvImg.dataset.src) openLightbox(pvImg.dataset.src, pvImg.dataset.name || '');
        else H.toast('图片还没加载完，请稍后再试');
        return;
      }
      const playBtn = e.target.closest('[data-play-audio]');
      if(playBtn){
        playCardAudio(playBtn, playBtn.dataset.audio || '');
        return;
      }
      if(e.target.closest('[data-lb-close]')) return;

      /* 自制下拉：添加表单的分类 / 分组选择与批量移动（代替原生 select） */
      if(e.target.id === 'add-phone-cat'){
        H.dropPick({ anchor: e.target, items: phoneCatItems(), current: selV(e.target) }).then(function(v){
          if(v === null) return;
          addPhoneV = v || '';
          e.target.dataset.v = addPhoneV;
          const i = addPhoneV ? addPhoneV.indexOf('|') : -1;
          e.target.textContent = !addPhoneV ? '' : (i < 0 ? MAT.pathLabel(addPhoneV) : (MAT.pathLabel(addPhoneV.slice(0, i)) + ' · ' + addPhoneV.slice(i + 1)));
          updatePhoneHint();
          syncLinkBoxes();
        });
        return;
      }
      if(e.target.id === 'add-card-cat'){
        H.dropPick({ anchor: e.target, items: cardCatItems(), current: selV(e.target) }).then(function(v){
          if(v === null) return;
          const i = v.indexOf('|');
          const path = i < 0 ? v : v.slice(0, i);
          const grpName = i < 0 ? '' : v.slice(i + 1);
          if(grpName === '__manage__'){
            /* 选「分组管理…」只开弹层，不改当前选择 */
            addGrp = '';
            gmPath = path;
            renderGroupModal();
            return;
          }
          addGrp = grpName;
          if(path){ catFilter = path; batchSel = {}; }
          draw();
        });
        return;
      }
      if(e.target.id === 'fs-add-cat'){
        H.dropPick({ anchor: e.target, items: cardCatItems(), current: selV(e.target) }).then(function(v){
          if(v === null) return;
          const i = v.indexOf('|');
          if(i > 0 && v.slice(i + 1) === '__manage__'){
            addGrp = '';
            gmPath = v.slice(0, i);
            renderGroupModal();
            return;
          }
          e.target.dataset.v = v;
          e.target.textContent = cardPickLabel(v);
          /* 全屏里的选择同步回小面板，两边保持一致 */
          const small = $('#add-card-cat', wrap);
          if(small){ small.dataset.v = v; small.textContent = cardPickLabel(v); }
          fsCount();
        });
        return;
      }
      if(e.target.closest('[data-add-small]')){
        addSmall = !addSmall;
        syncAddSmall();
        return;
      }
      const stkModeBtn = e.target.closest('[data-stk-mode]');
      if(stkModeBtn){
        stickerAddMode = stkModeBtn.dataset.stkMode === 'image' ? 'image' : 'emoji';
        draw();
        return;
      }
      if(e.target.closest('[data-add-full]')){ openFullAdd(); return; }
      if(e.target.closest('[data-fs-cancel]')){ closeFullAdd(); return; }
      if(e.target.closest('[data-fs-add]')){ commitFullAdd(); return; }
      if(e.target.id === 'batch-move'){
        const gs = [];
        selPaths().forEach(function(p){
          if(statusKindOfPath(p) === 'mood'){
            statusRead(statusScopeKey('mood')).forEach(function(c){
              const g = c && c.group ? String(c.group).trim() : '';
              if(g && gs.indexOf(g) < 0) gs.push(g);
            });
            return;
          }
          if(statusKindOfPath(p) || !MAT) return;
          MAT.groupList(curMatId(), p).forEach(function(g){ if(gs.indexOf(g) < 0) gs.push(g); });
        });
        const items = [{ value: '__ungrouped__', label: '未分组' }].concat(
          gs.map(function(g){ return { value: g, label: g }; })
        );
        H.dropPick({ anchor: e.target, items: items, current: selV(e.target) }).then(function(v){
          if(v === null) return;
          e.target.dataset.v = v;
          e.target.textContent = v === '__ungrouped__' ? '未分组' : v;
        });
        return;
      }

      const pvScope = e.target.closest('[data-pv-scope]');
      if(pvScope){
        const next = pvScope.dataset.pvScope === 'exclusive' ? 'exclusive' : 'public';
        if(next !== scope){
          scope = next;
          batchSel = {};
          const list = pendingParsed;
          draw();
          if(list) showPreview(list);
        }
        return;
      }
      const pvTarget = e.target.closest('[data-pv-txt-target]');
      if(pvTarget){
        const cur = txtImportTarget();
        const curV = cur.path + (cur.group ? '|' + cur.group : '');
        const items = txtTargetItems();
        if(!items.length){ H.toast('没有可选的分类'); return; }
        H.dropPick({ anchor: pvTarget, items: items, current: curV }).then(function(v){
          if(v === null || !v) return;
          const i = v.indexOf('|');
          const next = { path: i < 0 ? v : v.slice(0, i), group: i < 0 || v.slice(i + 1) === '__manage__' ? '' : v.slice(i + 1) };
          const prev = txtTargetOverride;
          txtTargetOverride = next;
          const raw = pendingTxtRaw;
          if(!raw) return;
          const parsed = parseTxtRawFiles(raw);
          if(parsed.some(function(p){ return p.items.length > 0; })){
            showPreview(parsed);
          } else {
            txtTargetOverride = prev;
            const inv = parsed.reduce(function(sum, p){ return sum + (Number(p.invalid) || 0); }, 0);
            H.toast(inv ? '这个分类里没有可导入的字卡（' + inv + ' 行不符合格式）' : '这个分类里没有可导入的字卡', 3000);
          }
        });
        return;
      }
      if(e.target.closest('[data-pv-cancel]')){ pendingParsed = null; pendingTxtRaw = null; hidePreview(); return; }
      const pv = e.target.closest('[data-pv-ok]');
      if(pv){
        const list = pendingParsed;
        pendingParsed = null;
        pendingTxtRaw = null;
        hidePreview();
        if(list) commitImport(list);
        return;
      }

      /* 分组选择弹层（组多时） */
      const gpo = e.target.closest('[data-gpick]');
      if(gpo){ openGroupPick(gpo.dataset.gpick); return; }
      if(e.target.closest('[data-gpick-close]')){ closeGroupPick(); return; }
      const gps = e.target.closest('[data-gpick-set]');
      if(gps){
        const path = gps.dataset.gpickPath;
        groupFilter[path] = gps.dataset.gpickSet;
        limits[path] = 0;
        batchSel = {};
        closeGroupPick();
        draw();
        return;
      }

      /* 分组管理弹层 */
      const gmb = e.target.closest('[data-gmanage]');
      if(gmb){ gmPath = gmb.dataset.gmanage; renderGroupModal(); return; }
      if(e.target.closest('[data-gm-close]')){ gmPath = ''; hideGroupModal(); draw(); return; }
      const gmr = e.target.closest('[data-gm-rename]');
      if(gmr && MAT){
        const row = gmr.closest('.gm-row');
        const input = row ? row.querySelector('.gm-name') : null;
        const oldName = gmr.dataset.gmRename || '';
        const neu = input ? input.value.trim() : '';
        if(!neu){ H.toast('分组名不能为空'); return; }
        if(neu === oldName){ H.toast('分组名没有变'); return; }
        const exists = MAT.groupList(curMatId(), gmPath).some(function(g){ return g === neu; });
        if(exists){ H.toast('已经有同名分组「' + neu + '」了'); return; }
        if(MAT.renameGroup(curMatId(), gmPath, oldName, neu)){
          if(addGrp === oldName) addGrp = neu;
          if(groupFilter[gmPath] === oldName) groupFilter[gmPath] = neu;
          renderGroupModal();
          draw();
          H.toast('已改名为「' + neu + '」');
        } else {
          H.toast('改名失败，请稍后再试');
        }
        return;
      }
      const gmd = e.target.closest('[data-gm-del]');
      if(gmd && MAT){
        const gname = gmd.dataset.gmDel || '';
        const inGroup = MAT.importedRaw(curMatId(), gmPath).filter(function(it){ return it && typeof it === 'object' && it.group === gname; }).length;
        H.confirm('删除分组', '删除分组「' + gname + '」？' +
          (inGroup ? '里面的 ' + inGroup + ' 张字卡会回到未分组，字卡本身不会删除。' : '这个分组里没有字卡。'), '删除')
          .then(function(ok){
            if(!ok) return;
            const moved = MAT.dropGroup(curMatId(), gmPath, gname);
            if(addGrp === gname) addGrp = '';
            if(groupFilter[gmPath] === gname) groupFilter[gmPath] = 'all';
            batchSel = {};
            renderGroupModal();
            draw();
            H.toast(moved ? '已删除分组，' + moved + ' 张字卡回到未分组' : '已删除空分组');
          }, function(){});
        return;
      }
      const gmn = e.target.closest('[data-gm-new]');
      if(gmn && MAT){
        const input = $('#gm-new-name', wrap);
        const name = input ? input.value.trim() : '';
        if(!name){ H.toast('先写一个分组名'); return; }
        if(MAT.addGroup(curMatId(), gmPath, name)){
          if(input) input.value = '';
          renderGroupModal();
          draw();
          H.toast('已新建分组「' + name + '」');
        } else {
          H.toast('这个分组名已经存在');
        }
        return;
      }

      /* 批量管理 */
      const bt = e.target.closest('[data-batch-toggle]');
      if(bt){
        batchOn = !batchOn;
        batchSel = {};
        draw();
        return;
      }
      const bx = e.target.closest('[data-batch-exit]');
      if(bx){ batchOn = false; batchSel = {}; draw(); return; }
      const ba = e.target.closest('[data-batch-all]');
      if(ba){
        currentPaths().forEach(function(p){
          const sk = statusKindOfPath(p);
          if(sk){
            statusRead(statusScopeKey(sk)).forEach(function(it){ batchSel[p + '::' + batchKeyOf(it)] = 1; });
            return;
          }
          if(!MAT) return;
          MAT.importedRaw(curMatId(), p).forEach(function(it){ batchSel[p + '::' + MAT.batchKey(it)] = 1; });
        });
        draw();
        return;
      }
      const bm = e.target.closest('[data-batch-move]');
      if(bm){
        const selOpt = $('#batch-move', wrap);
        const v = selV(selOpt);
        if(!v){ H.toast('先在左边选一个分组'); return; }
        if(!Object.keys(batchSel).length){ H.toast('先勾选要移动的字卡'); return; }
        const group = v === '__ungrouped__' ? '' : v;
        const paths = selPaths();
        let n = 0;
        paths.forEach(function(p){
          const sk = statusKindOfPath(p);
          if(sk){
            /* 只有心情字卡带分组；聊天状态字卡没有分组概念，跳过 */
            if(sk !== 'mood') return;
            const key = statusScopeKey('mood');
            const list = statusRead(key);
            let changed = false;
            list.forEach(function(c){
              if(!batchSel[p + '::' + batchKeyOf(c)]) return;
              if(group) c.group = group;
              else delete c.group;
              n++;
              changed = true;
            });
            if(changed){ statusWrite(key, list); notifyStatus(); }
            return;
          }
          if(MAT) n += MAT.moveCards(curMatId(), p, batchSel, group);
        });
        batchSel = {};
        draw();
        if(!n && paths.length && paths.every(function(p){ return statusKindOfPath(p) === 'chat'; })){
          H.toast('聊天状态字卡没有分组，可直接批量删除');
          return;
        }
        H.toast(n ? (group ? '已移动 ' + n + ' 张到「' + group + '」' : '已把 ' + n + ' 张移出分组') : '没有可移动的字卡');
        return;
      }
      const bd = e.target.closest('[data-batch-del]');
      if(bd){
        const n = Object.keys(batchSel).length;
        if(!n){ H.toast('先勾选要删除的字卡'); return; }
        H.confirm('删除字卡', '删除选中的 ' + n + ' 张字卡？删除后不能恢复。', '删除').then(function(ok){
          if(!ok) return;
          let done = 0;
          const touched = {};
          const removedItems = [];
          selPaths().forEach(function(p){
            const sk = statusKindOfPath(p);
            if(sk){
              const key = statusScopeKey(sk);
              const list = statusRead(key);
              const kept = list.filter(function(c){ return !batchSel[p + '::' + batchKeyOf(c)]; });
              const removed = list.length - kept.length;
              if(removed){ statusWrite(key, kept); done += removed; touched[sk] = 1; }
              return;
            }
            if(MAT){
              const selForPath = {};
              Object.keys(batchSel).forEach(function(k){ if(k.indexOf(p + '::') === 0) selForPath[k] = 1; });
              if(Object.keys(selForPath).length){
                MAT.importedRaw(curMatId(), p).forEach(function(it){
                  if(selForPath[p + '::' + MAT.batchKey(it)]) removedItems.push(it);
                });
                done += MAT.removeCards(curMatId(), p, batchSel);
              }
            }
          });
          cleanupOrphanMedia(removedItems);
          if(Object.keys(touched).length) notifyStatus();
          batchSel = {};
          draw();
          H.toast(done ? '已删除 ' + done + ' 张字卡' : '没有可删除的字卡');
        });
        return;
      }

      const s = e.target.closest('[data-libsrc]');
      if(s){
        const next = s.dataset.libsrc;
        /* 系统预设没有批量管理，切走时顺手退出，避免切回来残留勾选 */
        if(next !== src && next !== 'added'){ batchOn = false; batchSel = {}; }
        else if(next !== src) batchSel = {};
        src = next;
        draw();
        return;
      }
      const scBtn = e.target.closest('[data-libscope]');
      if(scBtn){ scope = scBtn.dataset.libscope === 'exclusive' ? 'exclusive' : 'public'; catFilter = 'all'; batchSel = {}; draw(); return; }
      const cidBtn = e.target.closest('[data-libcid]');
      if(cidBtn){
        const id = cidBtn.dataset.libcid || '';
        if(id && String(id) !== String(contactMid)){
          /* 只切换字卡库正在查看的专属联系人，不动全站当前聊天联系人 */
          contactMid = id;
          contactPinned = true;
          catFilter = 'all';
          batchSel = {};
          draw();
        }
        return;
      }
      if(e.target.closest('[data-libweight]')){ weightMode = !weightMode; draw(); return; }
      const g = e.target.closest('[data-libgrp]');
      if(g){ grp = g.dataset.libgrp; app = 'all'; catFilter = 'all'; addPhoneV = ''; batchSel = {}; draw(); return; }
      const a = e.target.closest('[data-libapp]');
      if(a){ app = a.dataset.libapp; catFilter = 'all'; addPhoneV = ''; batchSel = {}; draw(); return; }
      const c = e.target.closest('[data-libcat]');
      if(c){
        clearTimeout(searchTimer);
        catFilter = c.dataset.libcat;
        addPhoneV = '';
        batchSel = {};
        /* 搜索中点分类＝退出跨类搜索、单看这一类 */
        if(query){ query = ''; const q = $('#lib-q', wrap); if(q) q.value = ''; }
        draw();
        return;
      }
      const at = e.target.closest('[data-add-toggle]');
      if(at){
        addOpen = !addOpen;
        draw();
        if(addOpen){
          const f = $('.add-card', wrap);
          if(f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' });
        }
        return;
      }

      const sgc = e.target.closest('[data-libsg-custom]');
      if(sgc){
        const kind = sgc.dataset.libsgCustom;
        SD = statusDisabledState();
        const offMap = kind === 'chat' ? SD.chatCards : SD.moodCards;
        const onMap = kind === 'chat' ? SD.chatOn : SD.moodOn;
        const list = statusRead(statusScopeKey(kind));
        if(list.length){
          const allOff = list.every(function(c){ return statusOff(kind, c); });
          list.forEach(function(c){
            const id = String(c.id);
            if(allOff){
              if(statusGroupOff(kind)) onMap[id] = 1;
              else delete offMap[id];
            } else {
              if(statusGroupOff(kind)) delete onMap[id];
              else offMap[id] = 1;
            }
          });
          saveStatusDisabled(SD);
          notifyStatus();
          draw();
        }
        return;
      }
      const sg = e.target.closest('[data-libsg]');
      if(sg){
        const kind = sg.dataset.libsg;
        SD = statusDisabledState();
        if(kind === 'chat') SD.chatGroup = !SD.chatGroup; else SD.moodGroup = !SD.moodGroup;
        saveStatusDisabled(SD);
        notifyStatus();
        draw();
        return;
      }
      const sc = e.target.closest('[data-libsc]');
      if(sc){
        const kind = sc.dataset.kind;
        const id = sc.dataset.libsc;
        SD = statusDisabledState();
        const offMap = kind === 'chat' ? SD.chatCards : SD.moodCards;
        const onMap = kind === 'chat' ? SD.chatOn : SD.moodOn;
        const off = statusOff(kind, { id: id });
        if(off){
          /* 现在是关的 → 开：整组关着就进例外白名单，否则取消单卡关闭 */
          if(statusGroupOff(kind)) onMap[id] = 1;
          else delete offMap[id];
        } else {
          if(statusGroupOff(kind)) delete onMap[id];
          else offMap[id] = 1;
        }
        saveStatusDisabled(SD);
        notifyStatus();
        draw();
        return;
      }
      const pg = e.target.closest('[data-libpg]');
      if(pg && MAT){
        const paths = String(pg.dataset.libpgPaths || pg.dataset.libpg || '').split('|').filter(Boolean);
        if(!paths.length) return;
        const allOff = paths.every(function(p){ return MAT.isGroupDisabled(curMatId(), p); });
        paths.forEach(function(p){ MAT.setGroupDisabled(curMatId(), p, !allOff); });
        draw();
        return;
      }
      const pc = e.target.closest('[data-libpc]');
      if(pc && MAT){
        const paths = String(pc.dataset.paths || pc.dataset.path || '').split('|').filter(Boolean);
        const text = pc.dataset.text;
        if(!paths.length) return;
        const allOff = paths.every(function(p){ return MAT.isCardDisabled(curMatId(), p, { text: text }); });
        paths.forEach(function(p){ MAT.setCardDisabled(curMatId(), p, { text: text }, !allOff); });
        draw();
        return;
      }
      const ds = e.target.closest('[data-delstatus]');
      if(ds){ removeStatus(ds.dataset.kind, ds.dataset.delstatus); return; }
      const dp = e.target.closest('[data-delphone]');
      if(dp){ removePhone(dp.dataset.path, dp.dataset.id, dp.dataset.text); return; }
      const ec = e.target.closest('[data-editcard]');
      if(ec){
        if(ec.dataset.path === 'import.触碰动作') openActEdit(ec.dataset.path, ec.dataset.id, ec.dataset.text);
        else if(ec.dataset.path === 'import.触碰留言' || ec.dataset.path === 'moments.截图配文') openMsgEdit(ec.dataset.path, ec.dataset.id, ec.dataset.text);
        else openGenEdit(ec.dataset.path, ec.dataset.id, ec.dataset.text);
        return;
      }
      const es = e.target.closest('[data-editstatus]');
      if(es){ openStatusEdit(es.dataset.kind, es.dataset.id); return; }
      if(e.target.closest('[data-act-adv]')){
        const btn = e.target.closest('[data-act-adv]');
        const box = btn.closest('.act-edit-card');
        const fields = box && box.querySelector('[data-act-adv-fields]');
        if(fields){
          const open = !!fields.hidden;
          fields.hidden = !open;
          btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          btn.textContent = open ? '收起高级模板' : '高级模板（可选）';
        }
        return;
      }
      if(e.target.closest('[data-act-edit-cancel]')){ hideActEdit(); return; }
      if(e.target.closest('[data-act-edit-save]')){ saveActEdit(); return; }
      if(e.target.closest('[data-msg-edit-cancel]')){ hideMsgEdit(); return; }
      if(e.target.closest('[data-msg-edit-save]')){ saveMsgEdit(); return; }
      if(e.target.closest('[data-gen-edit-cancel]')){ hideActEdit(); return; }
      if(e.target.closest('[data-gen-edit-save]')){ saveGenEdit(); return; }
      if(e.target.closest('[data-st-edit-cancel]')){ hideActEdit(); return; }
      if(e.target.closest('[data-st-edit-save]')){ saveStatusEdit(); return; }
      const egrp = e.target.closest('[data-editgrp]');
      if(egrp && editingGen){
        editingGen.group = egrp.dataset.editgrp || '开场查岗';
        const box = egrp.closest('.gen-edit-card');
        if(box) box.querySelectorAll('[data-editgrp]').forEach(function(b){
          b.classList.toggle('on', (b.dataset.editgrp || '') === editingGen.group);
        });
        return;
      }
      const etone = e.target.closest('[data-edittone]');
      if(etone && editingStatus){
        editingStatus.tone = etone.dataset.edittone || 'online';
        const box = etone.closest('.st-edit-card');
        if(box) box.querySelectorAll('[data-edittone]').forEach(function(b){
          b.classList.toggle('on', (b.dataset.edittone || '') === editingStatus.tone);
        });
        return;
      }
      const eemoji = e.target.closest('[data-editmoodemoji]');
      if(eemoji && editingStatus){
        editingStatus.emoji = eemoji.dataset.editmoodemoji || '💬';
        const box = eemoji.closest('.st-edit-card');
        if(box){
          const inp = $('#edit-st-emoji', box);
          if(inp) inp.value = editingStatus.emoji;
          box.querySelectorAll('[data-editmoodemoji]').forEach(function(b){
            b.classList.toggle('on', (b.dataset.editmoodemoji || '') === editingStatus.emoji);
          });
        }
        return;
      }

      const gm = e.target.closest('[data-gname]');
      if(gm){
        const path = gm.dataset.gpath;
        groupFilter[path] = gm.dataset.gname;
        limits[path] = 0;
        batchSel = {};
        draw();
        return;
      }
      const more = e.target.closest('[data-more]');
      if(more){
        const path = more.dataset.more;
        limits[path] = shownLimit(path) + PAGE_STEP;
        draw();
        return;
      }
      /* 点分组标题折叠 / 展开；标题里的开关按钮走各自的处理 */
      const fh = e.target.closest('.lib-cat > header');
      if(fh && !e.target.closest('button, input, select, textarea')){
        const sec = fh.parentElement;
        const key = sec && sec.dataset ? sec.dataset.fold : '';
        if(key){ folded[key] = !folded[key]; draw(); return; }
      }

      const add = e.target.closest('[data-add]');
      if(add){
        if(add.dataset.add === 'chat') addChatStatus();
        else if(add.dataset.add === 'mood') addMood();
        else if(add.dataset.add === 'phone') addPhone();
        else if(add.dataset.add === 'cards') addChatCard();
        else if(add.dataset.add === 'links') importLinks(add.dataset.linkScope || 'cards');
        return;
      }
      const toneBtn = e.target.closest('[data-addtone]');
      if(toneBtn){
        addTone = toneBtn.dataset.addtone || 'online';
        syncAddPickers();
        return;
      }
      const emojiBtn = e.target.closest('[data-addemoji]');
      if(emojiBtn){
        addMoodPick = emojiBtn.dataset.addemoji || '😊';
        addDraft.emoji = addMoodPick;
        const eInp = $('#add-emoji', wrap);
        if(eInp) eInp.value = addMoodPick;
        syncAddPickers();
        return;
      }
      if(e.target.closest('[data-import-json]')) importJson();
      if(e.target.closest('[data-import-txt]')) importTxt();
      if(e.target.closest('[data-export-json]')) exportJson();
      if(e.target.closest('[data-clear-custom]')) clearCustomCards();
    });

    wrap.addEventListener('input', function(e){
      const tid = e.target && e.target.id;
      if(tid === 'add-card-text') addDraft.card = e.target.value;
      else if(tid === 'add-phone-text') addDraft.phone = e.target.value;
      else if(tid === 'add-chat') addDraft.chat = e.target.value;
      else if(tid === 'add-mood') addDraft.mood = e.target.value;
      else if(tid === 'add-chat-weight') addDraft.chatWeight = e.target.value;
      else if(tid === 'add-mood-weight') addDraft.moodWeight = e.target.value;
      if(tid === 'lib-q'){
        const nextQ = e.target.value.trim().toLowerCase();
        clearTimeout(searchTimer);
        if(nextQ === query) return;
        searchTimer = setTimeout(function(){
          query = nextQ;
          batchSel = {};
          draw();
        }, 110);
        return;
      }
      if(e.target.id === 'add-emoji'){
        addDraft.emoji = e.target.value;
        addMoodPick = e.target.value.trim() || '😊';
        syncAddPickers();
      }
      if(e.target.id === 'edit-st-emoji' && editingStatus){
        editingStatus.emoji = e.target.value.trim().slice(0, 4) || '💬';
        const box = e.target.closest('.st-edit-card');
        if(box) box.querySelectorAll('[data-editmoodemoji]').forEach(function(b){
          b.classList.toggle('on', (b.dataset.editmoodemoji || '') === editingStatus.emoji);
        });
      }
      if(e.target.id === 'fs-add-text') fsCount();
      if(e.target.id === 'add-card-text' || e.target.id === 'add-phone-text' ||
         e.target.id === 'add-chat' || e.target.id === 'add-mood') updateAddCounts();
    });
    wrap.addEventListener('keydown', function(e){
      /* 分组管理弹层里回车＝改名 / 新建 */
      if(e.key !== 'Enter') return;
      if(e.target.id === 'gm-new-name'){
        e.preventDefault();
        const btn = wrap.querySelector('[data-gm-new]');
        if(btn) btn.click();
      } else if(e.target.classList && e.target.classList.contains('gm-name')){
        e.preventDefault();
        const row = e.target.closest('.gm-row');
        const btn = row ? row.querySelector('[data-gm-rename]') : null;
        if(btn) btn.click();
      } else if(e.target.dataset && e.target.dataset.stweight){
        e.preventDefault();
        e.target.blur();
      }
    });
    wrap.addEventListener('change', function(e){
      if(e.target && e.target.id === 'pv-txt-bracket'){
        const prev = txtBracketAsGroup;
        txtBracketAsGroup = !!e.target.checked;
        if(pendingTxtRaw && pendingTxtRaw.length){
          const parsed = parseTxtRawFiles(pendingTxtRaw);
          if(parsed.length) showPreview(parsed);
          else {
            txtBracketAsGroup = prev;
            e.target.checked = prev;
            H.toast('这个 TXT 里没有可导入的字卡');
          }
        }
        return;
      }
      if(e.target.classList && e.target.classList.contains('lib-check')){
        const k = e.target.dataset.bkey || '';
        if(k){
          if(e.target.checked) batchSel[k] = 1;
          else delete batchSel[k];
          const bb = $('.batch-bar b', wrap);
          if(bb) bb.textContent = '已选 ' + Object.keys(batchSel).length + ' 张';
        }
        return;
      }
      if(e.target.dataset && e.target.dataset.stweight){
        const id = e.target.dataset.stweight;
        const kind = e.target.dataset.stkind === 'mood' ? 'mood' : 'chat';
        const isAdded = e.target.dataset.stadded === '1';
        const def = kind === 'chat' ? 5 : 1;
        const raw = String(e.target.value || '').trim();
        if(raw === ''){
          e.target.value = e.target.defaultValue || presetCardWeight(kind, id) || def;
          return;
        }
        const w = weightNum(raw, def);
        if(isAdded){
          const key = statusScopeKey(kind);
          const list = statusRead(key);
          const card = list.find(function(c){ return String(c.id) === String(id); });
          if(!card) return;
          card.weight = w;
          statusWrite(key, list);
        } else {
          SD = statusDisabledState();
          const mapKey = kind === 'chat' ? 'chatWeights' : 'moodWeights';
          if(!SD[mapKey] || typeof SD[mapKey] !== 'object') SD[mapKey] = {};
          SD[mapKey][id] = w;
          saveStatusDisabled(SD);
        }
        e.target.value = w;
        notifyStatus();
        return;
      }
      if(e.target.id === 'add-card-file'){
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if(files.length) uploadCardImages(files);
      }
      if(e.target.id === 'add-card-audio-file'){
        const inp = e.target;
        const files = Array.from(inp.files || []);
        /* 等听完 / 落盘后再清空：iOS Safari 上过早清掉 value 可能让还在读的文件失效 */
        const reset = function(){ try { inp.value = ''; } catch(er) {} };
        if(files.length) uploadCardAudios(files).then(reset, reset);
        else reset();
      }
    });

    draw();
  }
  H.register('cards', { title: '字卡库', build: buildCards });
})();
