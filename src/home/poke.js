/* ============================================================
   yanio · 桌面：拍一拍浮层（短信 / 私信共用）
   - 短信、私信没有联系人消息头像可点，改用输入栏的矢量「拍」按钮打开
   - 和聊天拍一拍同一套口径：两本书（系统预设 / 自行添加）取字卡库
     import.拍一拍，分组 chips、两列动作卡、第一条固定「只是拍一拍」，
     现写存入、发送效果四档（可分组绑定）、念法实时预览
   - 落库交给调用方传进来的 send(action, fmt, tpl)，浮层只管选卡与拼文案
   ============================================================ */
(function(){
  "use strict";
  const H = window.Home;
  if(!H) return;
  const $ = H.$;
  const esc = H.esc;

  let sheet = null;
  let ctx = null;            // { id, me, peer, send }
  let curBook = 'preset';
  let bookPicked = false;
  let curGroup = '';
  /* 模板草稿：输入时不每次重画面板（避免点击卡片被换掉），离开 / 发送时再落盘 */
  let tplDraft = null;

  function M(){ return window.Y && window.Y.materials; }
  function R(){ return window.Y && window.Y.reply; }

  function toast(msg){
    try { if(H.toast) H.toast(msg); } catch(e) {}
  }

  /* 素材库 / 回复设置的联系人：调用方传 cid 时用那一位（短信 / 私信不一定等于当前聊天联系人） */
  function cidNow(){
    if (ctx && ctx.cid) return String(ctx.cid);
    try {
      const d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return (d && d.profile && d.profile.id) || 'ta';
    } catch(e) { return 'ta'; }
  }
  function matId(){
    return cidNow();
  }

  function names(){
    const me = String((ctx && ctx.me) || '').trim() || '用户';
    const peer = String((ctx && ctx.peer) || '').trim() || '联系人';
    return { me: me, peer: peer };
  }

  function config(){
    const r = R();
    let c = { fmt: 'std', tpl: '' };
    try {
      const all = r && r.load ? r.load(cidNow()) : null;
      const body = (r && r.cfgFor) ? r.cfgFor('chat', all) : all;
      const p = (body && body.poke) || (all && all.poke) || {};
      if (typeof p.fmt === 'string') c.fmt = p.fmt;
      if (typeof p.tpl === 'string') c.tpl = p.tpl;
    } catch(e) {}
    if (tplDraft !== null) c.tpl = tplDraft;
    return c;
  }
  function bookGroupKey(){
    return (curBook === 'added' ? 'added' : 'preset') + '::' + String(curGroup || '');
  }
  function activeCfg(){
    const g = config();
    const r = R();
    if (!curGroup || !r || !r.pokeCfgFor) return g;
    try {
      const c = r.pokeCfgFor(bookGroupKey(), r.load(cidNow()), cidNow());
      return { fmt: c.fmt, tpl: tplDraft !== null ? tplDraft : c.tpl, bound: c.bound || '' };
    } catch(e) { return g; }
  }
  function say(from, action, cfg){
    cfg = cfg || activeCfg();
    const r = R();
    if (r && r.pokeSay) return r.pokeSay(from, action || '', names(), cfg.fmt, cfg.tpl);
    const n = names();
    return (from === 'me' ? n.me : n.peer) + (action ? (' ' + action) : ' 拍了拍你');
  }

  /* 两本书：系统预设走 builtin，自行添加走 imported，都过停用开关（pool 的第 3 参） */
  function readBooks(){
    const m = M();
    const res = { preset: [], added: [] };
    if (!m) return res;
    const id = matId();
    function collect(list, fallback){
      const out = [], seen = {};
      (list || []).forEach(function(x){
        if (!x) return;
        const t = typeof x === 'string' ? x : (x.text || x.title || x.name || '');
        const text = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
        if (!text) return;
        let g = (typeof x === 'object' && x.group) ? String(x.group).trim() : '';
        g = g || fallback;
        const key = g + '\u0000' + text;
        if (seen[key]) return;
        seen[key] = 1;
        out.push({ text: text, group: g });
      });
      return out;
    }
    try {
      if (m.invalidate) m.invalidate();
      res.preset = collect(m.pool ? m.pool(id, 'import.拍一拍', 'preset') : [], '常用');
      res.added  = collect(m.pool ? m.pool(id, 'import.拍一拍', 'added')  : [], '未分组');
    } catch(e) {}
    return res;
  }
  function groupsOf(items){
    const order = [], map = {};
    items.forEach(function(it){
      const g = it.group || '未分组';
      if (!map[g]) { map[g] = []; order.push(g); }
      map[g].push(it);
    });
    return order.map(function(n){ return { name: n, items: map[n] }; });
  }

  function ensure(){
    if (sheet) return;
    sheet = document.createElement('div');
    sheet.className = 'pk-sheet desk-poke-sheet';
    sheet.hidden = true;
    sheet.innerHTML =
      '<div class="st-backdrop" data-poke-close></div>' +
      '<div class="st-panel desk-poke-panel" role="dialog" aria-modal="true" aria-label="拍一拍">' +
        '<div class="pk-hd">' +
          '<div class="pk-title"><b>拍</b><i>·</i><span class="desk-poke-target"></span></div>' +
          '<button class="pk-x" type="button" data-poke-close aria-label="收起">收起</button>' +
        '</div>' +
        '<div class="pk-books" role="tablist" aria-label="字卡来源">' +
          '<button type="button" class="pk-book" data-poke-book="preset" role="tab">系统预设字卡</button>' +
          '<button type="button" class="pk-book" data-poke-book="added" role="tab">自行添加字卡</button>' +
        '</div>' +
        '<div class="pk-chips" hidden></div>' +
        '<div class="pk-body"><div class="pk-list"></div></div>' +
        '<div class="pk-fmt"></div>' +
        '<div class="pk-new">' +
          '<input class="desk-poke-input" type="search" maxlength="40" autocomplete="off" placeholder="写一句：拍了拍你的头">' +
          '<button type="button" data-poke-save>存入</button>' +
          '<button type="button" data-poke-go>拍</button>' +
        '</div>' +
      '</div>';
    (H.overlayRoot || document.body).appendChild(sheet);

    sheet.addEventListener('click', function(e){
      if (e.target.closest('[data-poke-close]')) { closeSheet(); return; }
      const bk = e.target.closest('[data-poke-book]');
      if (bk) {
        bookPicked = true;
        curBook = bk.dataset.pokeBook === 'added' ? 'added' : 'preset';
        curGroup = '';
        renderSheet();
        return;
      }
      const g = e.target.closest('[data-poke-group]');
      if (g) { curGroup = g.dataset.pokeGroup || ''; renderSheet(); return; }
      const act = e.target.closest('[data-poke-action]');
      if (act) { doPoke(act.dataset.pokeAction || ''); return; }
      const fmt = e.target.closest('[data-poke-fmt]');
      if (fmt) { setFmt(fmt.dataset.pokeFmt || 'std'); return; }
      if (e.target.closest('[data-poke-bind]')) {
        const r = R();
        if (r && r.pokeBindFormat && curGroup) r.pokeBindFormat(bookGroupKey(), config().fmt, cidNow());
        renderSheet();
        return;
      }
      if (e.target.closest('[data-poke-unbind]')) {
        const r = R();
        if (r && r.pokeUnbindFormat && curGroup) r.pokeUnbindFormat(bookGroupKey(), cidNow());
        renderSheet();
        return;
      }
      if (e.target.closest('[data-poke-go]')) {
        const inp = sheet.querySelector('.desk-poke-input');
        doPoke(inp ? inp.value.trim() : '');
        return;
      }
      if (e.target.closest('[data-poke-save]')) {
        const inp = sheet.querySelector('.desk-poke-input');
        saveAction(inp ? inp.value.trim() : '');
        return;
      }
    });
    sheet.addEventListener('keydown', function(e){
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      const inp = e.target.closest('.desk-poke-input, .desk-poke-tpl');
      if (!inp) return;
      e.preventDefault();
      if (inp.classList.contains('desk-poke-input')) doPoke(inp.value.trim());
      else saveTpl(inp.value.trim());
    });
    /* 模板输入只更新预览与草稿，不整块重画：刚敲完模板直接点卡片 / 拍时那一下不会丢 */
    sheet.addEventListener('input', function(e){
      const tpl = e.target.closest('.desk-poke-tpl');
      if (!tpl) return;
      tplDraft = tpl.value;
      updateLines(activeCfg());
    });
    sheet.addEventListener('change', function(e){
      const tpl = e.target.closest('.desk-poke-tpl');
      if (tpl) saveTpl(tpl.value);
    });
    document.addEventListener('keydown', function(e){
      if(e.key !== 'Escape' || !sheet || sheet.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeSheet();
    }, true);
  }

  function saveTpl(value){
    const v = String(value == null ? '' : value).slice(0, 120);
    const r = R();
    try { if (r && r.setPokeFormat) r.setPokeFormat(null, v, cidNow()); } catch(e) {}
    tplDraft = v;
    updateLines(activeCfg());
  }

  function updateLines(cfg){
    if (!sheet) return;
    Array.prototype.forEach.call(sheet.querySelectorAll('.pk-list .pk-i'), function(btn){
      const line = btn.querySelector('.pk-line');
      if (line) line.textContent = say('me', btn.dataset.pokeAction || '', cfg);
    });
  }

  function setFmt(fmt, tpl){
    const r = R();
    const fmts = (r && r.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    if (fmts.indexOf(fmt) < 0) fmt = 'std';
    const v = typeof tpl === 'string' ? tpl : (tplDraft !== null ? tplDraft : config().tpl);
    if (typeof tpl === 'string') tplDraft = tpl;
    try {
      if (r && r.setPokeFormat) r.setPokeFormat(fmt, v, cidNow());
    } catch(e) {}
    renderSheet();
  }

  function saveAction(text){
    text = String(text || '').trim();
    if (!text) { toast('先写一句动作'); return; }
    const m = M();
    if (!m || !m.addText) { toast('字卡库还没准备好'); return; }
    /* 现写的卡永远存进「自行添加字卡」，当前停在自行添加的某分组就归那组，
       停在系统预设 / 未分组就保持不分组（与聊天拍一拍一致） */
    const group = curBook === 'added' && curGroup ? curGroup : '';
    try {
      m.addText(matId(), 'import.拍一拍', { text: text, group: group });
    } catch(e) { toast('存入失败'); return; }
    bookPicked = true;
    curBook = 'added';
    if (group) curGroup = group;
    const inp = sheet.querySelector('.desk-poke-input');
    if (inp) inp.value = '';
    renderSheet();
    toast('已存入自行添加字卡');
  }

  function doPoke(action){
    action = String(action || '').trim();
    const tplEl = sheet && sheet.querySelector('.desk-poke-tpl');
    if (tplEl) saveTpl(tplEl.value);
    const cfg = activeCfg();
    const tpl = (cfg.fmt === 'tpl' && cfg.tpl) ? String(cfg.tpl).slice(0, 120) : '';
    if (ctx && typeof ctx.send === 'function') ctx.send(action, cfg.fmt, tpl);
    closeSheet();
  }

  function renderSheet(){
    if (!sheet) return;
    const target = sheet.querySelector('.desk-poke-target');
    if (target) target.textContent = names().peer;

    const books = readBooks();
    if (curBook !== 'preset' && curBook !== 'added') curBook = books.added.length ? 'added' : 'preset';
    if (!bookPicked && books.added.length && curBook !== 'added') {
      curBook = 'added';
      curGroup = '';
    }
    const items = books[curBook] || [];
    const groups = groupsOf(items);
    if (!groups.some(function(g){ return g.name === curGroup; })) curGroup = groups.length ? groups[0].name : '';

    const bookBar = sheet.querySelector('.pk-books');
    if (bookBar) {
      Array.prototype.forEach.call(bookBar.querySelectorAll('[data-poke-book]'), function(b){
        const on = b.dataset.pokeBook === curBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    const chips = sheet.querySelector('.pk-chips');
    if (chips) {
      if (groups.length) {
        chips.hidden = false;
        chips.innerHTML = groups.map(function(g){
          return '<button type="button" class="pk-chip' + (g.name === curGroup ? ' on' : '') +
            '" data-poke-group="' + esc(g.name) + '">' + esc(g.name) + '<i>' + g.items.length + '</i></button>';
        }).join('');
      } else { chips.hidden = true; chips.innerHTML = ''; }
    }

    const list = sheet.querySelector('.pk-list');
    if (list) {
      const cfg = activeCfg();
      let curItems = [];
      groups.forEach(function(g){ if (g.name === curGroup) curItems = g.items; });
      let html = '<button type="button" class="pk-i" data-poke-action="">' +
        '<span class="pk-say">只是拍一拍</span>' +
        '<span class="pk-line">' + esc(say('me', '', cfg)) + '</span></button>';
      if (curItems.length) {
        html += curItems.map(function(it){
          return '<button type="button" class="pk-i" data-poke-action="' + esc(it.text) + '">' +
            '<span class="pk-say">' + esc(it.text) + '</span>' +
            '<span class="pk-line">' + esc(say('me', it.text, cfg)) + '</span></button>';
        }).join('');
      } else {
        html += '<div class="pk-empty"><p>' +
          (curBook === 'added' ? '还没有自行添加的拍一拍。' : '还没有系统预设的拍一拍。') +
          '</p><span>' +
          (curBook === 'added' ? '在下面写一句存进来，或去字卡库「自行添加字卡 → 聊天 → 拍一拍」添几张。' : '字卡库「系统预设字卡」里没有可用的拍一拍。') +
          '</span></div>';
      }
      list.innerHTML = html;
    }

    const fmtBar = sheet.querySelector('.pk-fmt');
    if (fmtBar) {
      const r = R();
      const fmts = (r && r.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
      const fnames = (r && r.POKE_FMT_NAME) || { std: '标准', raw: '原文', subj: '加名字', tpl: '自定义' };
      const acfg = activeCfg();
      const gcfg = config();
      let h = '<div class="pk-fmts" role="group" aria-label="发送效果">';
      fmts.forEach(function(f){
        h += '<button type="button" class="pk-fmt-b' + (acfg.fmt === f ? ' on' : '') +
          '" data-poke-fmt="' + f + '">' + esc(fnames[f] || f) + '</button>';
      });
      h += '</div>';
      if (curGroup) {
        h += acfg.bound
          ? '<button type="button" class="pk-bind on" data-poke-unbind>本组已单独绑定 · 点此恢复跟随</button>'
          : '<button type="button" class="pk-bind" data-poke-bind>把当前效果固定给本组</button>';
      }
      if (acfg.fmt === 'tpl') {
        h += '<input class="desk-poke-tpl" type="search" maxlength="120" value="' + esc(acfg.tpl || gcfg.tpl || '') +
          '" placeholder="模板：{拍} {动作}，可用 {我} {TA} {拍} {被拍} {动作}">';
      }
      fmtBar.innerHTML = h;
    }
  }

  function closeSheet(){
    if (!sheet || sheet.hidden) return;
    const tplEl = sheet.querySelector('.desk-poke-tpl');
    if (tplEl) saveTpl(tplEl.value);
    sheet.classList.remove('show');
    setTimeout(function(){
      if (sheet && !sheet.classList.contains('show')) sheet.hidden = true;
    }, 200);
  }

  /* 公开入口：opts = { me, peer, send(action, fmt, tpl), skin:'sms'|'dm', dark } */
  H.openPoke = function(opts){
    if (!opts || typeof opts.send !== 'function') return;
    ctx = opts;
    ensure();
    /* 查手机里宿主每次进应用都会重写 #phone-body.innerHTML，浮层会被一起清掉；
       重新打开时挂回当前宿主，别继续操作已经脱离文档的旧节点 */
    const host = H.overlayRoot || document.body;
    if (host && sheet.parentNode !== host) host.appendChild(sheet);
    const skin = opts.skin === 'sms' || opts.skin === 'dm' ? opts.skin : '';
    sheet.classList.toggle('skin-sms', skin === 'sms');
    sheet.classList.toggle('skin-dm', skin === 'dm');
    sheet.classList.toggle('x-dark', skin === 'dm' && !!opts.dark);
    const titleEl = sheet.querySelector('.pk-title');
    if (titleEl) {
      titleEl.innerHTML = '<b>' + (skin ? '拍一拍' : '拍') + '</b><i>·</i><span class="desk-poke-target"></span>';
    }
    bookPicked = false;
    curBook = 'preset';
    curGroup = '';
    tplDraft = null;
    sheet.hidden = false;
    renderSheet();
    void sheet.offsetWidth;
    sheet.classList.add('show');
    try { const inp = sheet.querySelector('.desk-poke-input'); if (inp) inp.value = ''; } catch(e) {}
  };
  H.closePoke = closeSheet;
})();
