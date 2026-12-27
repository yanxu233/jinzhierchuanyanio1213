/* ============================================================
   yanio · 聊天：表情包页面
   - 表情按钮不再插一颗心，而是打开完整表情库
   - 左侧分类 / 右侧网格；内置 emoji + 桌面字卡库的字卡
   - 右侧标题行显示当前分类的全部分组（组多时收成「选分组」）
   - emoji 可切换「小气泡」/「大透明表情」两种发送样式
   ============================================================ */
(function(){
  "use strict";

  /* 真实预览只读：不开表情面板 */
  if(window.YANIO_PREVIEW) return;

  const btn = document.getElementById('emojiBtn');
  if(!btn) return;
  const app = document.getElementById('app') || document.body;

  /* 左侧只放这四类，和桌面「字卡库」的分类保持一致；
     分类里的分组（字卡库的 group）在右侧标题行做 chips，点哪个看哪个 */
  const CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];

  /* 系统预设 emoji / 颜文字已并入字卡库 import.* 内置卡（shared/materials.js），
     这里不再自建一份，统一走 M.pool，字卡库里关掉哪张这里就少哪张。 */

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function materialId(){
    try {
      const d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return (d && d.profile && d.profile.id) || 'ta';
    } catch(e) { return 'ta'; }
  }
  function mediaStore(){
    try {
      if(window.Y && window.Y.store && window.Y.store.media) return window.Y.store.media;
    } catch(e) {}
    try {
      const p = window.parent;
      if(p && p !== window && p.Y && p.Y.store && p.Y.store.media) return p.Y.store.media;
    } catch(e) {}
    return null;
  }
  function directSrc(ref){
    if(!ref) return '';
    if(!/^mref:/.test(ref)) return ref;
    const m = mediaStore();
    try { if(m && m.src) return m.src(ref) || ''; } catch(e) {}
    return '';
  }

  /* 发送样式偏好（小气泡 / 大透明 emoji）存在 yanio.prefs.v1 里，跨刷新记住 */
  function prefStore(){
    try { if(window.Y && window.Y.store && window.Y.store.prefs) return window.Y.store; } catch(e) {}
    try {
      const p = window.parent;
      if(p && p !== window && p.Y && p.Y.store && p.Y.store.prefs) return p.Y.store;
    } catch(e) {}
    return null;
  }
  function readBigPref(){
    try {
      const st = prefStore();
      if(!st) return false;
      const p = st.prefs() || {};
      return !!p.emojiBig;
    } catch(e) { return false; }
  }
  function saveBigPref(on){
    try {
      const st = prefStore();
      if(!st) return;
      const p = st.prefs() || {};
      if(on) p.emojiBig = 1;
      else delete p.emojiBig;
      st.savePrefs(p);
    } catch(e) {}
  }
  /* 发送后自动关闭 / 保持面板手关：三端共用 yanio.prefs.v1 的 stkAutoClose，默认发送后关闭 */
  function readAutoClosePref(){
    try {
      const st = prefStore();
      if(!st) return true;
      const p = st.prefs() || {};
      return p.stkAutoClose !== false && p.stkAutoClose !== 0;
    } catch(e) { return true; }
  }
  function saveAutoClosePref(on){
    try {
      const st = prefStore();
      if(!st) return;
      const p = st.prefs() || {};
      p.stkAutoClose = on ? 1 : 0;
      st.savePrefs(p);
    } catch(e) {}
  }
  /* 表情面板上次停留的位置：三端共用 yanio.stk.v1（不挤占 prefs，互不覆盖）
     字段：字卡来源 book / 分类 cat / 分组 group / 分组卡片指纹 groupKeys / 网格滚动 scroll */
  const STK_POS_KEY = 'yanio.stk.v1';
  let posTimer = 0;
  /* 每个「字卡来源 + 分类」各自记住上次的分组与滚动，切回来仍在原 tag */
  let posCats = {};
  function catPosKey(book, catKey){
    return (book === 'added' ? 'added' : 'preset') + ':' + String(catKey || '');
  }
  function readSaveCats(saved){
    return (saved && saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
  }
  /* 本地存储不可用时（禁用 / 无痕 / 配额满）用本次会话内存兜底，至少面板重开不丢位置 */
  let posMem = null, posMemDirty = false, posWarned = false;
  function warnPosFail(){
    if(posWarned) return;
    posWarned = true;
    try {
      if(window.Y && Y.util && Y.util.saveFail) Y.util.saveFail('本地存储不可用，表情面板位置只在本次打开内记住');
      else console.warn('[yanio] 本地存储不可用，表情面板位置只在本次打开内记住');
    } catch(e) {}
  }
  function readPosState(){
    if(!posMemDirty || !posMem){
      try {
        const raw = localStorage.getItem(STK_POS_KEY);
        if(raw){
          const d = JSON.parse(raw);
          if(d && typeof d === 'object'){ posMem = d; posMemDirty = false; return d; }
        }
      } catch(e) {}
    }
    if(posMem) return posMem;
    /* 旧版曾记在 prefs.stkPos，读到就顺手沿用 */
    try {
      const st = prefStore();
      const legacy = st ? ((st.prefs() || {}).stkPos) : null;
      if(legacy && typeof legacy === 'object'){
        if(legacy.book || legacy.cat || legacy.group) return legacy;
        const pick = legacy.chat || legacy.sms || legacy.dm;
        if(pick && typeof pick === 'object') return pick;
      }
    } catch(e) {}
    return {};
  }
  function itemSig(it){
    return String((it && it.src) || '') + '|' + String((it && it.text) || '');
  }
  function currentGroupKeys(){
    const cat = cats[active];
    const groups = groupsOf(cat);
    if(!cat || activeGroup === 'all') return [];
    const g = groups.filter(function(x){ return x.name === activeGroup; })[0];
    return g ? g.items.slice(0, 20).map(itemSig) : [];
  }
  /* 分组改名后按组内卡片指纹找回；真删掉了才回退「全部」 */
  function resolveSavedGroup(groups, saved){
    const want = saved && saved.group ? String(saved.group) : 'all';
    if(want === 'all') return { name: 'all', ok: true };
    if(groups.some(function(g){ return g.name === want; })) return { name: want, ok: true };
    const sig = saved && Array.isArray(saved.groupKeys) ? saved.groupKeys : [];
    if(sig.length){
      let best = '', bestHit = 0;
      groups.forEach(function(g){
        const keys = {};
        g.items.forEach(function(it){ keys[itemSig(it)] = 1; });
        let hit = 0;
        sig.forEach(function(k){ if(keys[k]) hit++; });
        if(hit > bestHit){ bestHit = hit; best = g.name; }
      });
      if(best && bestHit > 0) return { name: best, ok: true };
    }
    return { name: 'all', ok: false };
  }
  function savePosState(){
    const cat = cats[active];
    const cur = {
      group: activeGroup,
      groupKeys: currentGroupKeys(),
      scroll: gridEl ? Math.max(0, Math.round(gridEl.scrollTop || 0)) : 0
    };
    if(cat) posCats[catPosKey(curBook, cat.key)] = cur;
    const state = {
      book: curBook,
      cat: (cat && cat.key) || '',
      group: cur.group,
      groupKeys: cur.groupKeys,
      scroll: cur.scroll,
      cats: posCats
    };
    posMem = state;
    try {
      localStorage.setItem(STK_POS_KEY, JSON.stringify(state));
      posMemDirty = false;
    } catch(e) {
      posMemDirty = true;
      warnPosFail();
    }
  }
  function scheduleSavePos(){
    clearTimeout(posTimer);
    posTimer = setTimeout(function(){ posTimer = 0; savePosState(); }, 140);
  }
  /* 大表情库（上千张）不能一次全塞进 DOM：分块挂载 + 图片进视口才从 IndexedDB 取。
     否则打开面板就是 1000+ 次事务读取 + 上千张图解码，手机要卡好几秒。 */
  const CHUNK = 72;
  let entries = [];
  let renderPos = 0;
  let gridIO = null;
  /* 图片直接用媒体库的 Blob URL（m.src），不再逐张 getRaw 把大图转 base64：
     后者在手机上会一次性 FileReader 几十张大图，展开 / 收起都跟着掉帧。
     进入视口的图按帧分批启动，避免开合动画期间同时发起几十个读取 / 解码。 */
  const IMG_BATCH = 4;
  let pendingImgs = {};
  let imgQueue = [];
  let imgPumpTimer = 0;
  function applyPendingImgs(ref){
    const m = mediaStore();
    if(!m || !m.src) return;
    const set = pendingImgs[ref];
    if(!set) return;
    const src = m.src(ref);
    if(!src) return;
    set.forEach(function(im){
      if(im && im.isConnected){ im.src = src; im.removeAttribute('data-ref'); }
    });
    delete pendingImgs[ref];
  }
  function flushPendingImgs(e){
    const ref = e && e.detail && e.detail.ref;
    if(ref){ applyPendingImgs(ref); return; }
    Object.keys(pendingImgs).forEach(applyPendingImgs);
  }
  window.addEventListener('yanio-media-loaded', flushPendingImgs);
  window.addEventListener('yanio-media-updated', flushPendingImgs);
  window.addEventListener('yanio-media-ready', function(){ flushPendingImgs(); });
  function gridImgLoad(img){
    if(!img || img.dataset.loading === '1') return;
    img.dataset.loading = '1';
    const ref = img.dataset.ref;
    if(!ref) return;
    const m = mediaStore();
    const fast = m && m.src ? (m.src(ref) || '') : directSrc(ref);
    if(fast){ img.src = fast; img.removeAttribute('data-ref'); return; }
    if(!m || !m.src) return;
    let set = pendingImgs[ref];
    if(!set){ set = new Set(); pendingImgs[ref] = set; }
    set.add(img);
  }
  function pumpImgQueue(){
    imgPumpTimer = 0;
    if(!sheet || sheet.hidden || !sheet.classList.contains('show')){ imgQueue.length = 0; return; }
    let n = 0;
    while(imgQueue.length && n < IMG_BATCH){
      const img = imgQueue.shift();
      if(!img || !img.isConnected || !img.getAttribute('data-ref')) continue;
      gridImgLoad(img);
      n++;
    }
    if(imgQueue.length) imgPumpTimer = setTimeout(pumpImgQueue, 16);
  }
  function queueGridImg(img){
    if(!img || img.dataset.queued === '1') return;
    img.dataset.queued = '1';
    imgQueue.push(img);
    if(!imgPumpTimer) imgPumpTimer = setTimeout(pumpImgQueue, 40);
  }
  function watchGridImgs(imgs){
    if(!imgs || !imgs.length) return;
    if(typeof IntersectionObserver === 'undefined'){
      Array.prototype.forEach.call(imgs, queueGridImg);
      return;
    }
    if(!gridIO){
      gridIO = new IntersectionObserver(function(list){
        list.forEach(function(en){
          if(!en.isIntersecting) return;
          gridIO.unobserve(en.target);
          queueGridImg(en.target);
        });
      }, { root: gridEl, rootMargin: '160px 0px' });
    }
    Array.prototype.forEach.call(imgs, function(img){
      if(img && img.getAttribute('data-ref')) gridIO.observe(img);
    });
  }
  function resetGridIO(){
    if(gridIO){ try { gridIO.disconnect(); } catch(e) {} gridIO = null; }
    if(imgPumpTimer){ clearTimeout(imgPumpTimer); imgPumpTimer = 0; }
    imgQueue.length = 0;
    pendingImgs = {};
  }
  function appendChunk(){
    if(!gridEl || renderPos >= entries.length) return;
    const end = Math.min(entries.length, renderPos + CHUNK);
    let html = '';
    for(let k = renderPos; k < end; k++){
      const e = entries[k];
      if(e.title){
        html += '<div class="stk-gtitle"><b>' + esc(e.name) + '</b><span>' + e.count + '</span></div>';
        continue;
      }
      const it = e.it, i = e.i;
      let inner = '';
      if(it.src){
        const ref = String(it.src);
        inner = /^mref:/.test(ref)
          ? '<img data-ref="' + esc(ref) + '" alt="" loading="lazy">'
          : '<img src="' + esc(ref) + '" alt="" loading="lazy">';
      } else {
        const txt = String(it.text || '');
        const cls = it.kind === 'text' ? ' kao' : (txt.length > 2 && !/^\p{Extended_Pictographic}/u.test(txt) ? ' small' : '');
        inner = '<span class="stk-txt' + cls + '">' + esc(txt) + '</span>';
      }
      html += '<button type="button" class="stk-item" data-i="' + i + '" aria-label="发送表情">' + inner + '</button>';
    }
    renderPos = end;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const imgs = tmp.querySelectorAll('img[data-ref]');
    while(tmp.firstChild) gridEl.appendChild(tmp.firstChild);
    watchGridImgs(imgs);
    if(gridEl.clientHeight > 0 && gridEl.scrollHeight <= gridEl.clientHeight + 40 && renderPos < entries.length) appendChunk();
  }
  function maybeLoadMore(){
    if(!gridEl || !gridEl.clientHeight || renderPos >= entries.length) return;
    if(gridEl.scrollHeight - gridEl.scrollTop - gridEl.clientHeight < 520) appendChunk();
  }
  function ensureRenderedTo(y){
    if(!gridEl || !gridEl.clientHeight) return;
    let guard = 0;
    while(gridEl.scrollHeight < y + gridEl.clientHeight && renderPos < entries.length && guard++ < 80) appendChunk();
  }
  function restoreGridScroll(v){
    if(!gridEl || !(v > 0)) return;
    ensureRenderedTo(v);
    gridEl.scrollTop = v;
    /* 布局在下一帧稳定后再补一次（图片/标题高度变化时仍能贴住） */
    requestAnimationFrame(function(){
      if(!gridEl) return;
      ensureRenderedTo(v);
      gridEl.scrollTop = v;
    });
  }
  /* 切到某分类后，按该分类上次记住的 tag 恢复分组；没有记录就回「全部」 */
  function restoreCatPos(){
    const cat = cats[active];
    if(!cat){ activeGroup = 'all'; return null; }
    const entry = posCats[catPosKey(curBook, cat.key)];
    if(!entry || typeof entry !== 'object'){ activeGroup = 'all'; return null; }
    const gr = resolveSavedGroup(groupsOf(cat), entry);
    activeGroup = gr.name;
    return gr.ok ? entry : null;
  }

  /* 分类 / 分组结果缓存：素材库有更新事件时清空；每次开面板不再重建上千条字卡，
     也不用每次清空 materials 的池缓存（清空后下一次又整份克隆素材库）。 */
  let catsCache = {};
  function clearCatsCache(){ catsCache = {}; }
  window.addEventListener('yanio-materials-updated', clearCatsCache);
  window.addEventListener('yanio-material-ready', clearCatsCache);
  function buildCats(){
    const id = materialId();
    const cacheKey = curBook + '|' + id;
    if(catsCache[cacheKey]) return catsCache[cacheKey];
    const cats = CATS.map(function(c){
      return { key: c.key, name: c.name, kind: c.kind, groups: [], count: 0 };
    });
    const byKey = {};
    cats.forEach(function(c){ byKey[c.key] = c; });

    function add(cat, group, item){
      if(!cat || !item || (!item.text && !item.src)) return;
      const name = String(group || '').trim() || '未分组';
      let bag = null;
      for(let i = 0; i < cat.groups.length; i++){
        if(cat.groups[i].name === name){ bag = cat.groups[i]; break; }
      }
      if(!bag){ bag = { name: name, items: [] }; cat.groups.push(bag); }
      const key = (item.src || '') + '|' + (item.text || '');
      const sk = cat.key + '\n' + name;
      const seen = seenGroups[sk] || (seenGroups[sk] = new Set());
      if(seen.has(key)) return;
      seen.add(key);
      bag.items.push(item);
      cat.count++;
    }
    const seenGroups = {};

    const M = window.Y && window.Y.materials;
    if(M && M.pool){
      CATS.forEach(function(cat){
        let cards = [];
        try { cards = M.pool(id, cat.path, curBook) || []; } catch(e) { cards = []; }
        cards.forEach(function(card){
          if(!card) return;
          const text = String(card.text || card.title || card.name || '').trim();
          const src = String(card.src || '').trim();
          if(!text && !src) return;
          add(byKey[cat.key], card.group, {
            kind: src ? 'image' : cat.kind,
            src: src,
            text: text || (src ? '表情包' : '')
          });
        });
      });
    }

    catsCache[cacheKey] = cats;
    return cats;
  }

  function groupsOf(cat){
    return cat ? cat.groups.filter(function(g){ return g.items.length; }) : [];
  }
  function isEmojiItem(item){
    return !!item && !item.src && (item.kind === 'emoji' || item.kind === 'sticker');
  }
  function catHasEmoji(cat){
    if(!cat) return false;
    return cat.groups.some(function(g){
      return g.items.some(isEmojiItem);
    });
  }

  function emptyHtml(key){
    if(key === 'sticker'){
      return '<div class="stk-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」，选「表情包」上传图片，这里就会出现。</span></div>';
    }
    if(key === 'image'){
      return '<div class="stk-empty"><b>还没有图片</b><span>在字卡库「图片」分类里加的字卡，会出现在这里。</span></div>';
    }
    if(key === 'kao'){
      return '<div class="stk-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里加一张，就会出现在这里。</span></div>';
    }
    return '<div class="stk-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里加一个 emoji，就会出现在这里。</span></div>';
  }

  let sheet = null, packsEl = null, gridEl = null, titleEl = null, countEl = null;
  let groupsEl = null, styleBtn = null, modeBtn = null, gpickEl = null, gpickListEl = null, gpickQEl = null;
  let booksEl = null;
  let cats = [];
  let flat = [];
  let active = 0;
  let activeGroup = 'all';
  let curBook = 'preset';
  let emojiBig = false;
  let autoClose = true;

  function ensure(){
    if(sheet) return;
    sheet = document.createElement('section');
    sheet.className = 'stk-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', '表情包');
    sheet.innerHTML =
      '<header class="stk-head">' +
        '<button type="button" class="stk-mode" aria-pressed="true">发送后关闭</button>' +
        '<b>表 情</b>' +
        '<button type="button" class="stk-x" aria-label="关闭表情包">×</button>' +
      '</header>' +
      '<div class="stk-body">' +
        '<nav class="stk-packs" aria-label="表情分类"></nav>' +
        '<div class="stk-main">' +
          '<div class="stk-books" role="tablist" aria-label="字卡来源">' +
            '<button type="button" class="stk-book" data-book="preset" role="tab">系统预设字卡</button>' +
            '<button type="button" class="stk-book" data-book="added" role="tab">自行添加字卡</button>' +
          '</div>' +
          '<div class="stk-title">' +
            '<div class="stk-title-row">' +
              '<b></b><span class="stk-count"></span>' +
              '<button type="button" class="stk-style" aria-pressed="false">小气泡</button>' +
            '</div>' +
            '<div class="stk-groups" hidden></div>' +
          '</div>' +
          '<div class="stk-grid"></div>' +
          '<div class="stk-gpick" hidden>' +
            '<header class="stk-gpick-head">' +
              '<b>选择分组</b>' +
              '<button type="button" class="stk-gpick-x" aria-label="关闭分组选择">×</button>' +
            '</header>' +
            '<div class="stk-gpick-search">' +
              '<input type="search" class="stk-gpick-q" placeholder="搜索分组名…" autocomplete="off">' +
            '</div>' +
            '<div class="stk-gpick-list"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<p class="stk-foot">点一下直接发送 · 半屏浮层，收起后继续聊天</p>';

    app.appendChild(sheet);
    packsEl = sheet.querySelector('.stk-packs');
    gridEl = sheet.querySelector('.stk-grid');
    gridEl.addEventListener('scroll', function(){
      scheduleSavePos();
      maybeLoadMore();
    }, { passive: true });
    titleEl = sheet.querySelector('.stk-title b');
    countEl = sheet.querySelector('.stk-count');
    groupsEl = sheet.querySelector('.stk-groups');
    booksEl = sheet.querySelector('.stk-books');
    styleBtn = sheet.querySelector('.stk-style');
    modeBtn = sheet.querySelector('.stk-mode');
    gpickEl = sheet.querySelector('.stk-gpick');
    gpickListEl = sheet.querySelector('.stk-gpick-list');
    gpickQEl = sheet.querySelector('.stk-gpick-q');

    packsEl.addEventListener('click', function(e){
      const b = e.target.closest('[data-pack]');
      if(!b) return;
      const i = Number(b.dataset.pack);
      if(!(i >= 0) || i === active) return;
      savePosState();
      active = i;
      closeGpick();
      const entry = restoreCatPos();
      draw();
      if(entry) restoreGridScroll(Number(entry.scroll) || 0);
      savePosState();
    });

    booksEl.addEventListener('click', function(e){
      const b = e.target.closest('[data-book]');
      if(!b) return;
      const book = b.dataset.book === 'added' ? 'added' : 'preset';
      if(book === curBook) return;
      savePosState();
      curBook = book;
      active = 0;
      closeGpick();
      cats = buildCats();
      active = defaultCat();
      const entry = restoreCatPos();
      draw();
      if(entry) restoreGridScroll(Number(entry.scroll) || 0);
      savePosState();
    });

    gridEl.addEventListener('click', function(e){
      const b = e.target.closest('.stk-item');
      if(!b) return;
      const item = flat[Number(b.dataset.i)];
      if(!item) return;
      sendItem(item);
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
      if(autoClose) close();
    });

    groupsEl.addEventListener('click', function(e){
      const more = e.target.closest('[data-gpick-open]');
      if(more){ openGpick(); return; }
      const chip = e.target.closest('[data-gname]');
      if(!chip) return;
      const name = chip.dataset.gname || 'all';
      if(name === activeGroup) return;
      activeGroup = name;
      draw();
      savePosState();
    });

    styleBtn.addEventListener('click', function(){
      emojiBig = !emojiBig;
      saveBigPref(emojiBig);
      updateStyleBtn();
    });

    modeBtn.addEventListener('click', function(){
      autoClose = !autoClose;
      saveAutoClosePref(autoClose);
      updateModeBtn();
    });

    gpickEl.addEventListener('click', function(e){
      if(e.target.closest('.stk-gpick-x')){ closeGpick(); return; }
      const row = e.target.closest('[data-gpick-set]');
      if(!row) return;
      activeGroup = row.dataset.gpickSet || 'all';
      closeGpick();
      draw();
      savePosState();
    });
    gpickQEl.addEventListener('input', function(){
      paintGpickRows(gpickQEl.value);
    });

    sheet.querySelector('.stk-x').addEventListener('click', close);
    document.addEventListener('keydown', function(e){
      if(e.key !== 'Escape') return;
      if(gpickEl && !gpickEl.hidden){ closeGpick(); return; }
      close();
    });
    document.addEventListener('yanio-chat-settings', close);
    document.addEventListener('yanio-voice-mode', function(e){
      if(e && e.detail && e.detail.on) close();
    });
  }

  function updateStyleBtn(){
    if(!styleBtn) return;
    styleBtn.textContent = emojiBig ? '大表情' : '小气泡';
    styleBtn.classList.toggle('on', emojiBig);
    styleBtn.setAttribute('aria-pressed', emojiBig ? 'true' : 'false');
    styleBtn.setAttribute('aria-label', emojiBig
      ? '发送样式：大透明表情，点击切换为小气泡'
      : '发送样式：小气泡，点击切换为大透明表情');
    styleBtn.title = emojiBig ? '当前：大透明表情（点击切回小气泡）' : '当前：小气泡（点击切换大透明表情）';
  }
  function updateModeBtn(){
    if(!modeBtn) return;
    modeBtn.textContent = autoClose ? '发送后关闭' : '发送后保持';
    modeBtn.classList.toggle('on', autoClose);
    modeBtn.setAttribute('aria-pressed', autoClose ? 'true' : 'false');
    modeBtn.setAttribute('aria-label', autoClose
      ? '发送后自动关闭面板，点击切换为保持打开'
      : '发送后保持面板打开手动关闭，点击切换为自动关闭');
    modeBtn.title = autoClose ? '发送后关闭面板（点击切换为保持打开）' : '发送后保持面板打开（点击切换为自动关闭）';
  }

  function renderGroups(cat, groups){
    if(!groupsEl) return;
    if(!groups.length){
      groupsEl.hidden = true;
      groupsEl.innerHTML = '';
      return;
    }
    groupsEl.hidden = false;
    function chip(name, label, count){
      return '<button type="button" class="stk-gchip' + (activeGroup === name ? ' on' : '') +
        '" data-gname="' + esc(name) + '">' + esc(label) + ' · ' + count + '</button>';
    }
    let html;
    if(groups.length > 8){
      html = chip('all', '全部', cat.count);
      if(activeGroup !== 'all'){
        const cur = groups.filter(function(g){ return g.name === activeGroup; })[0];
        if(cur) html += chip(cur.name, cur.name, cur.items.length);
      }
      html += '<button type="button" class="stk-gchip stk-gmore" data-gpick-open="1">选分组 · ' + groups.length + '</button>';
    } else {
      html = chip('all', '全部', cat.count) + groups.map(function(g){
        return chip(g.name, g.name, g.items.length);
      }).join('');
    }
    groupsEl.innerHTML = html;
  }

  function gpickRows(q){
    const cat = cats[active];
    if(!cat) return '';
    const groups = groupsOf(cat);
    const norm = String(q || '').trim().toLowerCase();
    const rows = [{ name: 'all', label: '全部', count: cat.count }].concat(groups.map(function(g){
      return { name: g.name, label: g.name, count: g.items.length };
    })).filter(function(x){
      return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
    });
    if(!rows.length) return '<div class="stk-gempty">没有匹配的分组</div>';
    return rows.map(function(x){
      return '<button type="button" class="stk-grow' + (activeGroup === x.name ? ' on' : '') +
        '" data-gpick-set="' + esc(x.name) + '">' +
        '<span class="stk-grow-nm">' + esc(x.label) + '</span>' +
        '<span class="stk-grow-ct">' + x.count + ' 张</span></button>';
    }).join('');
  }
  function paintGpickRows(q){
    if(gpickListEl) gpickListEl.innerHTML = gpickRows(q);
  }
  function openGpick(){
    const cat = cats[active];
    if(!cat || !gpickEl) return;
    gpickQEl.value = '';
    paintGpickRows('');
    gpickEl.hidden = false;
  }
  function closeGpick(){
    if(!gpickEl) return;
    gpickEl.hidden = true;
    if(gpickQEl) gpickQEl.value = '';
  }

  function draw(){
    const cat = cats[active];
    if(booksEl){
      Array.prototype.forEach.call(booksEl.querySelectorAll('[data-book]'), function(b){
        const on = b.dataset.book === curBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    packsEl.innerHTML = cats.map(function(c, i){
      return '<button type="button" class="stk-pack' + (i === active ? ' on' : '') + '" data-pack="' + i + '">' +
        '<b>' + esc(c.name) + '</b><span>' + c.count + '</span></button>';
    }).join('');

    flat = [];
    entries = [];
    renderPos = 0;
    resetGridIO();
    if(!cat){
      titleEl.textContent = '表情';
      countEl.textContent = '';
      if(groupsEl){ groupsEl.hidden = true; groupsEl.innerHTML = ''; }
      styleBtn.hidden = true;
      gridEl.innerHTML = '<div class="stk-empty"><b>还没有表情</b><span>去桌面「字卡库」上传表情包，这里就会显示。</span></div>';
      return;
    }
    const groups = groupsOf(cat);
    if(activeGroup !== 'all' && !groups.some(function(g){ return g.name === activeGroup; })) activeGroup = 'all';
    titleEl.textContent = cat.name;
    countEl.textContent = cat.count + ' 张';
    renderGroups(cat, groups);
    const showStyle = catHasEmoji(cat) && cat.count > 0;
    styleBtn.hidden = !showStyle;
    updateStyleBtn();
    if(!cat.count){
      gridEl.innerHTML = emptyHtml(cat.key);
      return;
    }

    const shown = activeGroup === 'all' ? groups : groups.filter(function(g){ return g.name === activeGroup; });
    const showGroup = activeGroup === 'all' && groups.length > 1;
    shown.forEach(function(g){
      if(showGroup) entries.push({ title: true, name: g.name, count: g.items.length });
      g.items.forEach(function(it){
        const i = flat.length;
        flat.push(it);
        entries.push({ it: it, i: i });
      });
    });
    gridEl.innerHTML = '';
    appendChunk();
    gridEl.scrollTop = 0;
  }

  function sendItem(item){
    const C = window.YanioChat;
    if(!C || !item) return;
    if(item.src){
      C.sendSticker({ src: item.src, text: item.text || '表情包' });
    } else if(isEmojiItem(item)){
      if(emojiBig) C.sendEmoji(item.text, true);
      else C.sendEmoji(item.text);
    } else {
      C.sendText(item.text);
    }
  }

  /* 默认打开 emoji 分类；没有 emoji 时退回第一个有内容的分类 */
  function defaultCat(){
    for(let i = 0; i < cats.length; i++){
      if(cats[i].key === 'emoji' && cats[i].count) return i;
    }
    for(let i = 0; i < cats.length; i++){
      if(cats[i].count) return i;
    }
    return 0;
  }

  function open(){
    const C = window.YanioChat;
    try { if(C && C.inVoiceMode && C.inVoiceMode()) C.exitVoiceMode(); } catch(e) {}
    ensure();
    emojiBig = readBigPref();
    autoClose = readAutoClosePref();
    updateModeBtn();
    const saved = readPosState();
    curBook = saved.book === 'added' ? 'added' : 'preset';
    posCats = readSaveCats(saved);
    cats = buildCats();
    const catKey = String(saved.cat || '');
    let ci = -1;
    if(catKey){
      for(let i = 0; i < cats.length; i++){
        if(cats[i].key === catKey){ ci = i; break; }
      }
    }
    /* 空分类（字卡被删光）不再停在空页，回退到第一个有内容的分类 */
    const catMatched = ci >= 0 && cats[ci].count > 0;
    active = catMatched ? ci : defaultCat();
    const curCat = cats[active];
    const savedEntry = curCat ? posCats[catPosKey(curBook, curCat.key)] : null;
    const posSrc = savedEntry || (catMatched ? saved : null);
    const gr = resolveSavedGroup(groupsOf(curCat), posSrc || {});
    activeGroup = gr.name;
    closeGpick();
    draw();
    sheet.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    /* 强制一次回流，让 transform/opacity 过渡从收起状态开始；
       不用 rAF：后台标签页里 rAF 会被节流，浮层会一直不出现 */
    void sheet.offsetWidth;
    sheet.classList.add('show');
    if(posSrc && gr.ok) restoreGridScroll(Number(posSrc.scroll) || 0);
    savePosState();
  }

  function close(){
    if(!sheet || sheet.hidden) return;
    clearTimeout(posTimer);
    posTimer = 0;
    if(sheet.classList.contains('show')) savePosState();
    closeGpick();
    resetGridIO();
    sheet.classList.remove('show');
    btn.setAttribute('aria-expanded', 'false');
    setTimeout(function(){
      if(sheet && !sheet.classList.contains('show')) sheet.hidden = true;
    }, 240);
  }

  function toggle(){
    if(sheet && sheet.classList.contains('show')) close();
    else open();
  }

  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', function(e){
    e.preventDefault();
    toggle();
  });

  /* 点到面板外面（聊天区、输入框、空白）就收起；表情按钮本身交给 toggle */
  document.addEventListener('pointerdown', function(e){
    if(!sheet || sheet.hidden || !sheet.classList.contains('show')) return;
    if(sheet.contains(e.target) || btn.contains(e.target)) return;
    close();
  }, true);

  window.YanioEmojiPanel = {
    open: open,
    close: close,
    toggle: toggle,
    isOpen: function(){ return !!(sheet && sheet.classList.contains('show')); }
  };
})();
