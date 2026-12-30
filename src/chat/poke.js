/* ============================================================
   拍一拍：点聊天里左侧（联系人）消息头像打开拍一拍面板
   按序字卡口径：
   - 字卡是一句动作（「拍了拍你的头」），不是后缀；面板同时预览发出去的样子
   - 第一条永远是「只是拍一拍」（空动作，不靠库）
   - 分组 chips + 两列动作卡；没有字卡时面板也还在，给去字卡库的入口
   - 底部现写一句：存入当前组 / 拍（动作原文入库，主语名字现拼）
   - 发送效果：标准 / 原文 / 加名字 / 自定义模板，记在每条拍一拍消息上
   - 梦角视角（?pov=ta）：头像翻边后左侧是用户，点头像同样开面板，以联系人身份拍用户
   ============================================================ */
(function(){
  "use strict";

  if(window.YANIO_PREVIEW) return;
  var POV = /(?:^|[?&])pov=ta(?:&|$)/.test(location.search);

  var sheet = null;
  var curBook = '';
  var bookPicked = false;
  var curGroup = '';

  function readChatDoc(){
    try {
      var d = JSON.parse(localStorage.getItem('yanio.chat.v1') || 'null');
      return d && typeof d === 'object' ? d : null;
    } catch(e) { return null; }
  }
  function names(){
    var d = readChatDoc();
    var p = (d && d.profile) || {};
    var me = String(p.me || '').trim();
    if(!me || me === '序' || me === '我') me = '用户';
    var top = document.querySelector('.peer-name');
    var peer = String(p.name || '').trim() ||
      (top ? String(top.textContent || '').replace(/\s+/g, ' ').trim() : '') || '联系人';
    return { me: me, peer: peer };
  }
  function peerName(){
    if(POV){
      /* 梦角视角顶栏已经翻成用户；拍一拍目标是用户 */
      var d = readChatDoc();
      var p = (d && d.profile) || {};
      var top = document.querySelector('.peer-name');
      var topName = top ? String(top.textContent || '').replace(/\s+/g, ' ').trim() : '';
      var me = String(p.me || '').trim();
      if(!me || me === '序' || me === '我') me = '用户';
      return topName || me;
    }
    return names().peer;
  }
  function matId(){
    var d = readChatDoc();
    return (d && d.profile && d.profile.id) || 'ta';
  }
  function escHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg){
    try { if(window.Y && Y.util && Y.util.toast) Y.util.toast(msg); } catch(e) {}
  }
  function replyApi(){ return window.Y && window.Y.reply; }
  function pokeCfg(){
    var R = replyApi();
    if(!R || !R.load) return { fmt: 'std', tpl: '' };
    try {
      var all = R.load();
      var c = R.cfgFor ? R.cfgFor('chat', all) : all;
      var p = (c && c.poke) || (all && all.poke) || {};
      return {
        fmt: typeof p.fmt === 'string' ? p.fmt : 'std',
        tpl: typeof p.tpl === 'string' ? p.tpl : ''
      };
    } catch(e) { return { fmt: 'std', tpl: '' }; }
  }
  function say(from, action, cfg){
    cfg = cfg || activeCfg();
    /* 读法口径：from='me' 是我拍 TA / 'ta' 是 TA 拍我；
       梦角视角里本机是联系人，所以预览与发送都按 TA 拍我那一套念 */
    if(POV && from === 'me') from = 'ta';
    if(window.YanioChat && typeof window.YanioChat.pokeSay === 'function'){
      return window.YanioChat.pokeSay(from, action, cfg.fmt, cfg.tpl);
    }
    var R = replyApi();
    if(R && R.pokeSay) return R.pokeSay(from, action, names(), cfg.fmt, cfg.tpl);
    return String(action == null ? '' : action).trim();
  }
  function bookGroupKey(){
    return (curBook === 'added' ? 'added' : 'preset') + '::' + String(curGroup || '');
  }
  /* 当前选中分组实际用的念法：组里绑过就听组的，否则跟全局默认 */
  function activeCfg(){
    var g = pokeCfg();
    var R = replyApi();
    if(!curGroup || !R || !R.pokeCfgFor) return g;
    try {
      var c = R.pokeCfgFor(bookGroupKey(), R.load());
      return { fmt: c.fmt, tpl: c.tpl, bound: c.bound || '' };
    } catch(e) { return g; }
  }

  /* 面板浏览口径（「我发」）：和字卡库同一套两本书 —— 系统预设字卡 / 自行添加字卡。
     书里的拍一拍全部端出来，哪怕在字卡库里停用了也还能挑出来发；
     TA 主动拍你时抽卡仍走 materials.pool（尊重开关）。
     同一本书同一组同名去重；不同组同文案保留各自那张。 */
  function readPokeBooks(){
    var M = window.Y && window.Y.materials;
    var res = { preset: [], added: [] };
    if(!M) return res;
    var id = matId();
    function collect(list, fallbackGroup, custom){
      var out = [], seen = {};
      (list || []).forEach(function(x){
        if(!x) return;
        var t = typeof x === 'string' ? x : (x.text || x.title || x.name || '');
        t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
        if(!t) return;
        var group = typeof x === 'object' && x.group ? String(x.group).trim() : '';
        group = group || fallbackGroup;
        var key = group + '\u0000' + t;
        if(seen[key]) return;
        seen[key] = 1;
        out.push({ text: t, group: group, custom: !!custom });
      });
      return out;
    }
    try {
      if(M.invalidate) M.invalidate();
      res.preset = collect(M.builtin ? (M.builtin('import.拍一拍') || []) : [], '常用', false);
      res.added = collect(M.imported ? (M.imported(id, 'import.拍一拍') || []) : [], '未分组', true);
    } catch(e) {}
    return res;
  }
  function groupsOf(items){
    var order = [], map = {};
    items.forEach(function(it){
      var g = it.group || '未分组';
      if(!map[g]){ map[g] = []; order.push(g); }
      map[g].push(it);
    });
    return order.map(function(n){ return { name: n, items: map[n] }; });
  }

  /* ---------- 面板 ---------- */
  function buildSheet(){
    var el = document.createElement('div');
    el.className = 'st-sheet poke-sheet';
    el.hidden = true;
    el.innerHTML =
      '<div class="st-backdrop" data-poke-close></div>' +
      '<div class="st-panel pk-panel" role="dialog" aria-modal="true" aria-label="拍一拍">' +
        '<div class="pk-hd">' +
          '<div class="pk-title"><b>拍</b><i>·</i><span id="poke-target"></span></div>' +
          '<button class="pk-x" type="button" data-poke-close aria-label="收起">收起</button>' +
        '</div>' +
        '<div class="pk-books" id="poke-books" role="tablist" aria-label="字卡来源">' +
          '<button type="button" class="pk-book" data-poke-book="preset" role="tab">系统预设字卡</button>' +
          '<button type="button" class="pk-book" data-poke-book="added" role="tab">自行添加字卡</button>' +
        '</div>' +
        '<div class="pk-chips" id="poke-chips" hidden></div>' +
        '<div class="pk-body">' +
          '<div class="pk-list" id="poke-list"></div>' +
          '<div class="pk-fmt" id="poke-fmt"></div>' +
        '</div>' +
        '<div class="pk-new">' +
          '<input id="poke-input" type="search" maxlength="40" autocomplete="off" placeholder="写一句：拍了拍你的头">' +
          '<button type="button" data-poke-save>存入</button>' +
          '<button type="button" data-poke-go>拍</button>' +
        '</div>' +
      '</div>';

    el.addEventListener('click', function(e){
      if(e.target.closest('[data-poke-close]')){ closeSheet(); return; }
      var bk = e.target.closest('[data-poke-book]');
      if(bk){
        bookPicked = true;
        curBook = bk.dataset.pokeBook === 'added' ? 'added' : 'preset';
        curGroup = '';
        renderSheet();
        return;
      }
      var g = e.target.closest('[data-poke-group]');
      if(g){ curGroup = g.dataset.pokeGroup || ''; renderSheet(); return; }
      var act = e.target.closest('[data-poke-action]');
      if(act){ doPoke(act.dataset.pokeAction || ''); return; }
      var fmt = e.target.closest('[data-poke-fmt]');
      if(fmt){ setFmt(fmt.dataset.pokeFmt || 'std', null); return; }
      if(e.target.closest('[data-poke-bind]')){
        var RB = replyApi();
        if(RB && RB.pokeBindFormat && curGroup) RB.pokeBindFormat(bookGroupKey(), pokeCfg().fmt);
        renderSheet();
        return;
      }
      if(e.target.closest('[data-poke-unbind]')){
        var RU = replyApi();
        if(RU && RU.pokeUnbindFormat && curGroup) RU.pokeUnbindFormat(bookGroupKey());
        renderSheet();
        return;
      }
      if(e.target.closest('[data-poke-go]')){
        var inp = el.querySelector('#poke-input');
        doPoke(inp ? inp.value.trim() : '');
        return;
      }
      if(e.target.closest('[data-poke-save]')){
        var inp2 = el.querySelector('#poke-input');
        saveAction(inp2 ? inp2.value.trim() : '');
        return;
      }
      if(e.target.closest('[data-poke-cards]')){
        closeSheet();
        if(window.parent && window.parent !== window){
          try { window.parent.postMessage('yanio:cards', '*'); } catch(e2) {}
        } else {
          location.href = 'index.html';
        }
        return;
      }
    });
    el.addEventListener('keydown', function(e){
      if(e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      var inp = e.target.closest('#poke-input, #poke-tpl');
      if(!inp) return;
      e.preventDefault();
      if(inp.id === 'poke-input'){
        doPoke(inp.value.trim());
      } else {
        saveTpl(inp.value);
      }
    });
    /* 模板输入只在本地更新预览，不整块重画：重画会把输入框连同正在点的按钮换掉，
       刚敲完模板直接点「拍」/卡片时那一下会丢掉。离开输入框时再落盘。 */
    el.addEventListener('input', function(e){
      var tpl = e.target.closest('#poke-tpl');
      if(!tpl) return;
      var c = activeCfg();
      c.tpl = tpl.value;
      updatePreviewLines(c);
    });
    el.addEventListener('change', function(e){
      var tpl = e.target.closest('#poke-tpl');
      if(tpl) saveTpl(tpl.value);
    });
    (document.getElementById('app') || document.body).appendChild(el);
    return el;
  }

  function setFmt(fmt, tpl){
    var R = replyApi();
    if(!R || !R.setPokeFormat) return;
    R.setPokeFormat(fmt, tpl == null ? undefined : tpl);
    renderSheet();
  }
  function saveTpl(value){
    var v = String(value == null ? '' : value);
    var R = replyApi();
    /* 模板输入只管模板本身，不动当前默认档 / 分组绑定 */
    if(R && R.setPokeFormat) R.setPokeFormat(null, v);
    var c = activeCfg();
    c.tpl = v;
    updatePreviewLines(c);
  }
  function updatePreviewLines(cfg){
    if(!sheet) return;
    Array.prototype.forEach.call(sheet.querySelectorAll('#poke-list .pk-i'), function(btn){
      var line = btn.querySelector('.pk-line');
      if(!line) return;
      line.textContent = say('me', btn.dataset.pokeAction || '', cfg);
    });
  }

  function renderSheet(){
    if(!sheet) return;
    var target = sheet.querySelector('#poke-target');
    if(target) target.textContent = peerName();

    var books = readPokeBooks();
    if(curBook !== 'preset' && curBook !== 'added'){
      curBook = books.added.length ? 'added' : 'preset';
    }
    /* 还没手动切过书时，自行添加的卡异步读完或刚导入进来，自动切到那边 */
    if(!bookPicked && books.added.length && curBook !== 'added'){
      curBook = 'added';
      curGroup = '';
    }
    var items = books[curBook] || [];
    var groups = groupsOf(items);
    if(!groups.some(function(g){ return g.name === curGroup; })){
      curGroup = groups.length ? groups[0].name : '';
    }
    var cfg = activeCfg();
    var gcfg = pokeCfg();
    var R = replyApi();
    var acfg = cfg;

    var bookBar = sheet.querySelector('#poke-books');
    if(bookBar){
      Array.prototype.forEach.call(bookBar.querySelectorAll('.pk-book'), function(b){
        var on = b.dataset.pokeBook === curBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    var chips = sheet.querySelector('#poke-chips');
    if(chips){
      if(groups.length){
        chips.hidden = false;
        chips.innerHTML = groups.map(function(g){
          return '<button type="button" class="pk-chip' + (g.name === curGroup ? ' on' : '') +
            '" data-poke-group="' + escHtml(g.name) + '">' + escHtml(g.name) +
            '<i>' + g.items.length + '</i></button>';
        }).join('');
      } else {
        chips.hidden = true;
        chips.innerHTML = '';
      }
    }

    var list = sheet.querySelector('#poke-list');
    if(list){
      var curItems = [];
      groups.forEach(function(g){ if(g.name === curGroup) curItems = g.items; });
      var html =
        '<button type="button" class="pk-i" data-poke-action="">' +
          '<span class="pk-say">只是拍一拍</span>' +
          '<span class="pk-line">' + escHtml(say('me', '', cfg)) + '</span>' +
        '</button>';
      if(curItems.length){
        html += curItems.map(function(it){
          return '<button type="button" class="pk-i" data-poke-action="' + escHtml(it.text) + '">' +
            '<span class="pk-say">' + escHtml(it.text) + '</span>' +
            '<span class="pk-line">' + escHtml(say('me', it.text, cfg)) + '</span>' +
          '</button>';
        }).join('');
      } else {
        html += '<div class="pk-empty">' +
          '<p>' + (curBook === 'added' ? '还没有自行添加的拍一拍。' : '还没有系统预设的拍一拍。') + '</p>' +
          '<span>' + (curBook === 'added'
            ? '写一句动作存进来，或去字卡库「自行添加字卡 → 聊天 → 拍一拍」添几张。'
            : '字卡库「系统预设字卡」里没有可用的拍一拍。') + '</span>' +
          (curBook === 'added' ? '<button class="pk-go-cards" type="button" data-poke-cards>去字卡库</button>' : '') +
        '</div>';
      }
      list.innerHTML = html;
    }

    var fmtBar = sheet.querySelector('#poke-fmt');
    if(fmtBar){
      var fmts = (R && R.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
      var fnames = (R && R.POKE_FMT_NAME) || { std: '标准', raw: '原文', subj: '加名字', tpl: '自定义' };
      var tplDef = (R && R.POKE_TPL_DEF) || '{拍} {动作}';
      var showTpl = gcfg.fmt === 'tpl' || acfg.fmt === 'tpl';
      var gName = fnames[gcfg.fmt] || gcfg.fmt;
      var bound = acfg.bound || '';
      var bindRow = '';
      if(curGroup){
        bindRow = '<div class="pk-fmt-row pk-fmt-bind">' +
          '<span class="pk-fmt-lb">本组</span>' +
          '<span class="pk-fmt-st">' + (bound
            ? ('单独用「' + escHtml(fnames[bound] || bound) + '」')
            : ('跟随默认（' + escHtml(gName) + '）')) + '</span>' +
          '<button type="button" class="pk-fmt-b" data-poke-bind>' +
            (bound ? ('改为默认「' + escHtml(gName) + '」') : ('固定为「' + escHtml(gName) + '」')) +
          '</button>' +
          (bound ? '<button type="button" class="pk-fmt-b" data-poke-unbind>跟随默认</button>' : '') +
        '</div>';
      }
      fmtBar.innerHTML =
        '<div class="pk-fmt-row"><span class="pk-fmt-lb">发送效果</span>' +
          fmts.map(function(k){
            return '<button type="button" class="pk-fmt-b' + (k === gcfg.fmt ? ' on' : '') +
              '" data-poke-fmt="' + escHtml(k) + '">' + escHtml(fnames[k] || k) + '</button>';
          }).join('') +
        '</div>' +
        bindRow +
        '<div class="pk-fmt-tpl"' + (showTpl ? '' : ' hidden') + '>' +
          '<input id="poke-tpl" type="search" maxlength="120" autocomplete="off" placeholder="' +
            escHtml(tplDef) + '" value="' + escHtml(gcfg.tpl) + '">' +
          '<span class="pk-fmt-tip">' + (POV
            ? escHtml('{我} ' + names().me + ' · {TA} ' + names().peer + ' · {拍} 谁拍的 · {被拍} 被拍的人 · {动作} 卡上原文')
            : '{我} 我的称呼 · {TA} 对方 · {拍} 谁拍的 · {被拍} 被拍的人 · {动作} 卡上原文') + '</span>' +
        '</div>';
    }
  }

  function focusInput(){
    if(!sheet) return;
    var inp = sheet.querySelector('#poke-input');
    if(inp){ try { inp.focus(); } catch(e) {} }
  }

  function doPoke(action){
    var act = String(action == null ? '' : action).trim();
    closeSheet();   /* 先收起（顺带把还没提交的模板落盘），再读当前分组的念法 */
    var cfg = activeCfg();
    if(window.YanioChat && typeof window.YanioChat.sendPoke === 'function'){
      window.YanioChat.sendPoke(act, cfg.fmt, cfg.tpl);
      return;
    }
    /* 兜底：core 没加载时也落一行系统话 */
    var chat = document.getElementById('chat');
    var typing = document.getElementById('typing');
    if(!chat || !typing) return;
    var line = document.createElement('div');
    line.className = 'sys-line poke';
    var span = document.createElement('span');
    span.textContent = say('me', act, cfg);
    line.appendChild(span);
    chat.insertBefore(line, typing);
    chat.scrollTop = chat.scrollHeight;
    setTimeout(function(){
      if(window.YanioChat && window.YanioChat.pokeReply) window.YanioChat.pokeReply();
    }, 620);
  }

  function saveAction(text){
    var t = String(text == null ? '' : text).trim();
    if(!t){ toast('先写一句要做的事，比如「拍了拍你的头」。'); focusInput(); return; }
    var M = window.Y && window.Y.materials;
    if(!M || !M.addText){ toast('字卡库还没准备好'); return; }
    var added = readPokeBooks().added;
    var groups = groupsOf(added);
    /* 现写的卡永远存进「自行添加字卡」：当前停在自行添加的某个分组就归那组；
       停在系统预设就落进常用；停在「未分组」就保持不分组 */
    var gname = curBook === 'added' ? (curGroup || '常用') : '常用';
    var dup = groups.some(function(g){
      return g.name === gname && g.items.some(function(it){ return it.text === t; });
    });
    if(dup){
      toast('这句已经在「' + gname + '」里了');
      return;
    }
    try {
      if(M.invalidate) M.invalidate();
      var item = { text: t };
      if(gname !== '未分组') item.group = gname;
      M.addText(matId(), 'import.拍一拍', item);
      if(M.invalidate) M.invalidate();
    } catch(e) {}
    bookPicked = true;
    curBook = 'added';
    curGroup = gname;
    var inp = sheet && sheet.querySelector('#poke-input');
    if(inp) inp.value = '';
    toast('存进「' + gname + '」，下次从上面挑。');
    renderSheet();
  }

  function refreshIfOpen(){
    if(!sheet || sheet.hidden) return;
    var M = window.Y && window.Y.materials;
    try { if(M && M.invalidate) M.invalidate(); } catch(e) {}
    renderSheet();
  }
  /* 大字卡库在 IndexedDB 里是异步读进内存的；字卡库那边刚导入完也会推事件。
     面板开着时收到就重画，之前已经打开的面板不会停在空的「常用」上。 */
  window.addEventListener('yanio-material-ready', refreshIfOpen);
  window.addEventListener('yanio-materials-updated', refreshIfOpen);

  function openSheet(){
    if(!sheet) sheet = buildSheet();
    try { if(window.YanioChat && YanioChat.inVoiceMode && YanioChat.inVoiceMode()) YanioChat.exitVoiceMode(); } catch(e) {}
    var chatInput = document.getElementById('input');
    if(chatInput && document.activeElement === chatInput){ try { chatInput.blur(); } catch(e) {} }
    if(!bookPicked){
      /* 还没手动切过书：有自行添加的拍一拍就先落在「自行添加字卡」，否则看系统预设 */
      curBook = readPokeBooks().added.length ? 'added' : 'preset';
    }
    sheet.hidden = false;
    renderSheet();
    var inp = sheet.querySelector('#poke-input');
    if(inp) inp.value = '';
    /* 第一次打开时素材库可能还在从 IndexedDB 读：读完再补一次 */
    try {
      var S = window.Y && window.Y.store;
      if(S && S.materialsReady && typeof S.materialsReady.then === 'function'){
        S.materialsReady.then(refreshIfOpen, function(){});
      }
    } catch(e) {}
  }
  function closeSheet(){
    /* 模板敲到一半直接点外面收起：离开输入框前先把这行落盘 */
    if(sheet && !sheet.hidden){
      var tpl = sheet.querySelector('#poke-tpl');
      var cur = pokeCfg();
      if(tpl && String(tpl.value) !== String(cur.tpl)) saveTpl(tpl.value);
    }
    if(sheet) sheet.hidden = true;
  }

  /* ---------- 点聊天左侧（联系人）消息头像打开 ----------
     消息是动态插的，挂 #chat 事件委托；顶栏头像归状态面板（status.js）
     只开不关：面板已经开着时再点头像保持原样（点头像的意图是「拍他」） */
  (function bindMsgAvatar(){
    var chat = document.getElementById('chat');
    if(!chat) return;
    chat.addEventListener('click', function(e){
      var ava = e.target.closest('.avatar');
      if(!ava) return;
      var msg = ava.closest('.msg.left');
      if(!msg || msg.id === 'typing') return;
      e.stopPropagation();
      if(sheet && !sheet.hidden) return;
      openSheet();
    });
  })();
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && sheet && !sheet.hidden){
      e.stopPropagation();
      closeSheet();
    }
  }, true);
  /* 点到面板外面（聊天区、输入框、空白）就收起；
     联系人头像交给 click 处理（否则按下先收、松手又开） */
  document.addEventListener('pointerdown', function(e){
    if(!sheet || sheet.hidden) return;
    if(e.target.closest('.poke-sheet .st-panel, .msg.left .avatar')) return;
    closeSheet();
  }, true);

  /* 切换联系人：收起面板并丢掉旧的选书 / 模板草稿，
     别让 A 的专属字卡列表留在界面上、下一次点击按 B 的素材库发送 */
  window.addEventListener('yanio:contact-switched', function () {
    if (sheet) sheet.hidden = true;
    bookPicked = false;
    curGroup = '';
    tplDraft = null;
  });

  window.YanioPokePanel = {
    open: function(){ openSheet(); },
    close: function(){ closeSheet(); },
    isOpen: function(){ return !!(sheet && !sheet.hidden); }
  };
})();
