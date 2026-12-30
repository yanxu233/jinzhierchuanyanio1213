(function(){
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const KEY = 'yanio.glass.home.v1';
  const now = Date.now(), DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function uid(p){ return (p || 'x') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  /* 面板页头：和「设置」共用同一套版式（小字标 + 衬线大标题 + 说明） */
  function hero(kicker, title, desc){
    return '<div class="rp-hero"><span class="rp-hero-k">' + kicker + '</span>' +
      '<h3 class="rp-hero-t">' + title + '</h3>' +
      (desc ? '<p class="rp-hero-p">' + desc + '</p>' : '') + '</div>';
  }
  function hm(ts){ const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayLabel(ts){
    const d = new Date(ts), t = new Date();
    /* 昨天按本地日历减一天，不直接减 24 小时：夏令时切换日一天不是正好 86400000 毫秒 */
    const y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
    if(d.toDateString() === t.toDateString()) return '今天 ' + hm(ts);
    if(d.toDateString() === y.toDateString()) return '昨天 ' + hm(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function scenePhoto(sky1, sky2, hill, sun){
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">' +
      '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">' +
      '<stop stop-color="' + sky1 + '"/><stop offset="1" stop-color="' + sky2 + '"/></linearGradient>' +
      '<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".1"/></feComponentTransfer></filter></defs>' +
      '<rect width="400" height="500" fill="url(#s)"/>' +
      '<circle cx="300" cy="110" r="38" fill="' + sun + '" opacity=".65"/>' +
      '<path d="M0 320 L90 230 L170 310 L255 210 L340 300 L400 250 L400 500 L0 500Z" fill="' + hill + '" opacity=".38"/>' +
      '<path d="M0 400 L100 325 L200 400 L300 315 L400 390 L400 500 L0 500Z" fill="' + hill + '" opacity=".62"/>' +
      '<rect width="400" height="500" filter="url(#g)" opacity=".55"/></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  const SEED = {
    profile: { name: '', status: '' },
    cards: [],
    favs: [],
    /* 不再预置任何样例内容：动态 / 相册 / 短信 / 搜索都从空白开始，只来自真实使用 */
    moments: [],
    photos: [],
    photoCats: [],
    sms: [],
    calls: [],
    searches: [],
    /* 桌面小组件：照片墙两侧照片、纪念日；都为空时回落到聊天头像 */
    widgets: { wall: { me: '', peer: '' }, anniv: { start: '' }, weather: { name: '', lat: null, lon: null } }
  };

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch(e) { S = null; }
  if(!S || !Array.isArray(S.cards)) S = JSON.parse(JSON.stringify(SEED));
  if(!S.profile) S.profile = { name: '', status: '' };
  ['cards','favs','moments','photos','sms','calls','searches'].forEach(k => { if(!Array.isArray(S[k])) S[k] = []; });
  if(!Array.isArray(S.photoCats)) S.photoCats = [];

  /* 相册默认样例图（旧版雪景 p1/p2 与后来的 p3/p4）：用户要求删除，老数据一并清掉 */
  (function cleanSeedPhotos(){
    const before = S.photos.length;
    S.photos = S.photos.filter(p => !(p && (/^p[1-4]$/.test(String(p.id || '')) || /^assets\/chat-snow/i.test(String(p.src || '')))));
    if(before !== S.photos.length){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  /* 旧版「字卡」页的 8 张系统预设样例：用户要求删除，老数据一并清掉 */
  (function cleanLegacyCards(){
    const drop = [
      '把话存进纸里，等它自己到。', '白色的猫…蓝色的猫', '柔和的水汽是小猫气味',
      'Neko程序加载中…60%', '信还没到，雪已经到了。', '字卡里没有晚安，只有这一张。',
      '再抽一张，还是同一句话。', '等雪停了，我再回你。'
    ];
    const before = S.cards.length + S.favs.length;
    S.cards = S.cards.filter(c => c && drop.indexOf(String(c.text || '').trim()) < 0);
    const keep = {};
    S.cards.forEach(c => { keep[c.id] = 1; });
    S.favs = S.favs.filter(id => keep[id]);
    if(before !== S.cards.length + S.favs.length){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  /* 桌面「通话」的预设记录：用户没打过，显示出来很怪；老数据一并清掉 */
  (function cleanSeedCalls(){
    const before = S.calls.length;
    S.calls = S.calls.filter(c => !(c && /^k[1-4]$/.test(String(c.id || ''))));
    if(before !== S.calls.length){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  /* 动态的预设样例帖（m1/m2/m3，新旧文案都是种子）：用户没发过，不该有内容；老数据一并清掉 */
  (function cleanSeedMoments(){
    const before = S.moments.length;
    S.moments = S.moments.filter(m => !(m && !m.by && /^m[1-3]$/.test(String(m.id || ''))));
    if(before !== S.moments.length){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  /* 旧版默认短信会话 s1/s2 里的预设对话：清掉（用户后来继续聊的真实消息保留） */
  (function cleanSeedSms(){
    const dropMap = {
      s1: ['降温了，出门加衣服。', '知道啦，你也是。'],
      s2: ['那家店周六还开着吗？', '我路过看看。']
    };
    let changed = false;
    const beforeLen = S.sms.length;
    S.sms = S.sms.filter(function (t) {
      if (!t || (t.id !== 's1' && t.id !== 's2')) return true;
      const drop = dropMap[t.id];
      if (!Array.isArray(t.msgs)) return false;
      const before = t.msgs.length;
      t.msgs = t.msgs.filter(function (m) { return !(m && !m.id && drop.indexOf(String(m.text || '')) >= 0); });
      if (t.msgs.length !== before) changed = true;
      return t.msgs.length > 0;
    });
    if (changed || S.sms.length !== beforeLen) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  /* 旧版默认搜索记录与默认个性签名：没有真实使用痕迹就清空 */
  (function cleanSeedMisc(){
    let changed = false;
    const seedSearches = ['附近有什么好吃的', '周末电影上映时间', '简单家常菜做法'];
    if (S.searches.length === seedSearches.length && seedSearches.every((q, i) => S.searches[i] === q)) {
      S.searches = [];
      changed = true;
    }
    if (S.profile && S.profile.status === '像一条没有发出的消息。') {
      S.profile.status = '';
      changed = true;
    }
    if (changed) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
  })();

  function save(){
    try {
      if (window.Y && window.Y.store && window.Y.store.saveRaw) return window.Y.store.saveRaw(KEY, S) !== false;
      localStorage.setItem(KEY, JSON.stringify(S));
      return true;
    } catch(e) { return false; }
  }
  /* 只改了几个顶层字段（例如 sms 追加一条消息 / moments 多一条动态）时走局部改写，
     不把整个桌面状态（字卡 / 相册 / 其它历史）重新序列化一遍；失败自动退回整份保存。 */
  function saveFields(fields){
    try {
      if (Array.isArray(fields) && fields.length && window.Y && window.Y.store &&
          typeof window.Y.store.patchJsonFields === 'function') {
        const changes = {};
        fields.forEach(function(k){ changes[k] = S[k]; });
        if (window.Y.store.patchJsonFields(KEY, changes)) return true;
      }
    } catch(e) {}
    return save();
  }

  /* ---------------- 照片引用 ----------------
     相机/相册的大图存在 IndexedDB，photos[].src 里只留 mref；
     取地址统一走这里，老的 dataURL 照片照常返回。 */
  function photoSrc(p){
    if(!p) return '';
    const src = String(p.src || '');
    if(src.indexOf('mref:') !== 0) return src;
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M) return '';
    const u = M.src ? (M.src(src) || '') : '';
    if(u) return u;
    return M.raw ? (M.raw(src) || '') : '';
  }

  /* 启动时把内存里的媒体读进来，并把老的 dataURL 大图迁到 IndexedDB，别把 localStorage 撑爆 */
  (function bootMedia(){
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M) return;
    try { M.boot(); } catch(e){}
    const jobs = [];
    S.photos.forEach(p => {
      if(p && /^data:image\//.test(String(p.src || '')) && String(p.src).length > 2000) jobs.push({ obj: p, key: 'src', name: 'photo-' + p.id });
    });
    const wall = S.widgets && S.widgets.wall;
    if(wall){
      ['me', 'peer'].forEach(side => {
        const v = String(wall[side] || '');
        if(/^data:image\//.test(v) && v.length > 2000) jobs.push({ obj: wall, key: side, name: 'wall-' + side + '-' + Date.now() });
      });
      if(wall.peerBy && typeof wall.peerBy === 'object'){
        Object.keys(wall.peerBy).forEach(cid => {
          const v = String(wall.peerBy[cid] || '');
          if(/^data:image\//.test(v) && v.length > 2000) jobs.push({ obj: wall.peerBy, key: cid, name: 'wall-peer-' + cid + '-' + Date.now() });
        });
      }
    }
    if(!jobs.length) return;
    let left = jobs.length, changed = false;
    jobs.forEach(job => {
      const raw = job.obj[job.key];
      M.put(job.name, raw).then(ref => {
        if(M.isRef(ref)){ job.obj[job.key] = ref; changed = true; }
        if(--left === 0 && changed) save();
      }, () => { if(--left === 0 && changed) save(); });
    });
  })();

  /* 别的视图（聊天 iframe）把照片存进桌面相册时，同步一下内存里的数据 */
  window.addEventListener('storage', function(e){
    if(e.key !== KEY || !e.newValue) return;
    try {
      const n = JSON.parse(e.newValue);
      if(n && Array.isArray(n.cards)) S = n;
    } catch(err) {}
  });

  /* ---------------- 面板 ---------------- */
  const panel = $('#panel'), panelTitle = $('#panel-title'), panelBody = $('#panel-body'), panelActs = $('#panel-acts');
  let current = null;
  function clearPanelActs(){ if(panelActs) panelActs.innerHTML = ''; }

  function stopVoice(){
    try { if (window.YanioSystem && typeof window.YanioSystem.stopSpeak === 'function') window.YanioSystem.stopSpeak(); } catch(e) {}
    try { if (window.YanioVoiceUI && typeof window.YanioVoiceUI.stop === 'function') window.YanioVoiceUI.stop(); } catch(e) {}
  }
  function closePanel(){
    stopVoice();
    panel.hidden = true;
    panel.classList.remove('panel-x', 'x-dark', 'x-light');
    panel.removeAttribute('data-app');
    current = null;
    clearPanelActs();
    panelBody.innerHTML = '';
    panelBody.onclick = null;
    panelBody.onpointerdown = null;
    try { window.dispatchEvent(new CustomEvent('yanio:panel-close')); } catch(e) {}
  }

  const apps = {};
  const LAZY_TITLES = { wenxin: '问心', browser: '浏览器', ddz: '斗地主', monopoly: '大富翁', compass: '指南针', reading: '阅读', music: '音乐', vchat: 'vchat', qchat: 'qchat', tchat: 'tchat', calendar: '日历', maze: '迷宫', mailbox: '信箱', divine: '占卜', gift: '商城', weather: '天气', cards: '字卡库', settings: '回复设置', camera: '相机', merge: '合成', g2048: '2048', pop: '消灭星星', link: '连连看' };
  /* 这些应用打开前需要先把带后台挂钩的 settings 加载好（H.identity / 自动换头像等） */
  const LAZY_DEPS = { calls: ['settings'], ddz: ['settings'], monopoly: [], compass: [], reading: [], music: [], vchat: [], qchat: [], tchat: [], calendar: [], maze: [], mailbox: [], browser: ['settings'], camera: ['settings'], wenxin: ['settings'], settings: [], merge: [], g2048: [], pop: [], link: [] };
  let lazyOpening = '';
  function lazyPlan(id){
    const L = window.YanioLazy;
    if(!L || typeof L.load !== 'function') return null;
    const keys = [];
    if(!apps[id]){
      if(!L.has(id)) return null;
      if(L.loaded(id)) return { error: true };
      keys.push(id);
    }
    (LAZY_DEPS[id] || []).forEach(function(k){
      if(L.has(k) && !L.loaded(k)) keys.push(k);
    });
    return keys.length ? { keys: keys } : null;
  }
  function openLazy(id){
    const plan = lazyPlan(id);
    if(!plan) return null;
    if(plan.error){ try { window.Home.toast && window.Home.toast('这个应用没有加载成功，刷新后再试'); } catch(e) {} return true; }
    if(lazyOpening === id && current === id && !panel.hidden) return true;
    lazyOpening = id;
    stopVoice();
    current = id;
    panel.hidden = false;
    panel.dataset.app = id;
    panel.classList.remove('panel-x', 'x-dark', 'x-light');
    panelTitle.textContent = LAZY_TITLES[id] || '';
    clearPanelActs();
    panelBody.scrollTop = 0;
    panelBody.onclick = null;
    panelBody.onpointerdown = null;
    panelBody.innerHTML = '';
    /* 已预热的模块通常 100ms 内就注册完，先不画「正在打开…」避免每次点开闪一下加载；
       超过 160ms 还没好（冷启动 / 弱网 / 正在下载）再显示加载提示。 */
    let loadingTimer = setTimeout(function(){
      loadingTimer = 0;
      if(lazyOpening !== id || current !== id || panel.hidden) return;
      panelBody.innerHTML = '<div class="panel-loading" style="padding:56px 20px;text-align:center;color:#9a968e;' +
        'font:400 12px/1.9 -apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif">正在打开…</div>';
    }, 160);
    const L = window.YanioLazy;
    Promise.all(plan.keys.map(function(k){ return L.load(k); })).then(function(){
      if(loadingTimer){ clearTimeout(loadingTimer); loadingTimer = 0; }
      if(lazyOpening === id) lazyOpening = '';
      if(current !== id || panel.hidden) return;
      if(!apps[id]){
        panelBody.innerHTML = '<div class="panel-loading" style="padding:56px 20px;text-align:center;color:#9a968e;' +
          'font:400 12px/1.9 -apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif">没能打开，刷新后再试</div>';
        return;
      }
      openApp(id);
    }, function(){
      if(loadingTimer){ clearTimeout(loadingTimer); loadingTimer = 0; }
      if(lazyOpening === id) lazyOpening = '';
      if(current !== id || panel.hidden) return;
      panelBody.innerHTML = '<button type="button" class="panel-retry" style="display:block;margin:48px auto;border:0;' +
        'background:none;color:#9a968e;font:400 12px/1.9 -apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif">没打开成功，点这里重试</button>';
      panelBody.onclick = function(){ openApp(id); };
    });
    return true;
  }

  /* 从通知等外部入口直达 qchat / vchat / tchat / 音乐私信 的指定会话或页签：
     懒加载脚本未加载时先记到 Home._chatboxTarget，由对应应用首次 build 消费；
     已经打开时发事件即时切换。opts.view 可带 moments / author / zone / chat 等。 */
  function openChatBoxTarget(box, cid, opts){
    const H = window.Home;
    if(!H) return false;
    const b = String(box || '');
    if(['qchat', 'vchat', 'tchat', 'music'].indexOf(b) < 0) return false;
    const t = Object.assign({ box: b, cid: String(cid || ''), at: Date.now() }, opts || {});
    if(!Number(t.at)) t.at = Date.now();
    H._chatboxTarget = t;
    try { if(window.YanioShell && typeof window.YanioShell.home === 'function') window.YanioShell.home(); } catch(e) {}
    if(H.current === b){
      try { window.dispatchEvent(new CustomEvent('yanio:chatbox-route', { detail: t })); } catch(e) {}
      return true;
    }
    if(typeof H.openApp === 'function'){ H.openApp(b); return true; }
    return false;
  }
  function openVchatTarget(target){
    const t = Object.assign({ view: 'moments' }, target || {});
    return openChatBoxTarget('vchat', t.cid || '', t);
  }

  function openApp(id){
    /* 应用已被卸载：不加载、不打开，提示去应用中心重新下载 */
    if(window.Home && typeof window.Home.appInstalled === 'function' && !window.Home.appInstalled(id)){
      try {
        const nm = typeof window.Home.appName === 'function' ? window.Home.appName(id) : id;
        window.Home.toast && window.Home.toast('「' + nm + '」已卸载，请到应用中心重新下载');
      } catch(e) {}
      return;
    }
    /* 打开任何应用前先退出桌面装修模式，否则装修中的点击拦截会盖在面板上导致无法操作 / 返回 */
    try { if(window.Home && window.Home.decor && typeof window.Home.decor.close === 'function') window.Home.decor.close(); } catch(e) {}
    if(id === 'chat'){ stopVoice(); if(window.YanioShell) window.YanioShell.open('chat'); return; }
    if(id === 'phone'){ stopVoice(); if(window.YanioShell) window.YanioShell.open('phone'); return; }
    if(openLazy(id)) return;
    const def = apps[id];
    if(!def) return;
    stopVoice();
    current = id;
    panel.hidden = false;
    /* 当前面板应用：给 CSS 提供祖先选择依据（旧内核不支持 :has，不靠它） */
    panel.dataset.app = id;
    panel.classList.toggle('panel-x', def.theme === 'x');
    if(def.theme !== 'x') panel.classList.remove('x-dark', 'x-light');
    panelTitle.textContent = def.title;
    clearPanelActs();
    panelBody.innerHTML = '';
    panelBody.onclick = null;
    panelBody.onpointerdown = null;
    panelBody.scrollTop = 0;
    def.build(panelBody);
  }

  $('#panel-back').addEventListener('click', closePanel);
  ['apps','dock'].forEach(function(id){
    const el = document.getElementById(id);
    if(!el) return;
    el.addEventListener('click', function(e){
      const b = e.target.closest('[data-app]');
      if(b) openApp(b.dataset.app);
    });
  });

  /* ---------------- 下拉选择浮层：代替浏览器原生 select ----------------
     dropPick({ anchor, items:[{value,label}], current }) → Promise<value|null>
     纸卡列表贴着 anchor 弹出，下方放不下就翻到上面；点外面 / Esc 取消。 */
  let ddpEl = null;
  function closeDropPick(){
    if(ddpEl){ ddpEl.remove(); ddpEl = null; }
  }
  function dropPick(opts){
    return new Promise(function(resolve){
      closeDropPick();
      const a = opts && opts.anchor;
      const items = (opts && opts.items) || [];
      if(!a || !a.parentNode || !items.length){ resolve(null); return; }
      const el = document.createElement('div');
      el.className = 'ddp' + (opts && opts.className ? ' ' + String(opts.className) : '');
      const list = document.createElement('div');
      list.className = 'ddp-list';
      list.innerHTML = items.map(function(it){
        const on = String(it.value) === String(opts.current);
        const n = Math.max(0, Math.floor(Number(it.badge) || 0));
        const badge = n > 0 ? '<b class="ddp-badge">' + (n > 99 ? '99+' : String(n)) + '</b>' : '';
        return '<button type="button" class="ddp-item' + (on ? ' on' : '') + '" data-ddp-v="' + esc(String(it.value)) + '">' +
          '<span class="ddp-label">' + esc(it.label) + '</span>' +
          ((badge || on) ? '<span class="ddp-end">' + badge + (on ? '<i class="ddp-tick">✓</i>' : '') + '</span>' : '') +
          '</button>';
      }).join('');
      el.appendChild(list);
      const done = function(v){
        document.removeEventListener('keydown', onKey, true);
        window.removeEventListener('resize', place);
        el.remove(); ddpEl = null;
        resolve(v);
      };
      const onKey = function(e){
        if(e.key === 'Escape'){ e.stopPropagation(); done(null); }
      };
      const place = function(){
        const r = a.getBoundingClientRect();
        list.style.minWidth = Math.max(Math.round(r.width), 120) + 'px';
        list.style.visibility = 'hidden';
        el.appendChild(list);
        const lw = list.offsetWidth, lh = list.offsetHeight;
        let x = Math.min(r.left, window.innerWidth - lw - 12);
        let y = r.bottom + 6;
        if(y + lh > window.innerHeight - 12) y = Math.max(12, r.top - lh - 6);
        list.style.left = Math.round(Math.max(12, x)) + 'px';
        list.style.top = Math.round(y) + 'px';
        list.style.visibility = '';
      };
      el.addEventListener('click', function(e){
        const item = e.target.closest('[data-ddp-v]');
        if(item) done(item.dataset.ddpV);
        else if(e.target === el) done(null);
      });
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', place);
      document.body.appendChild(el);
      place();
      ddpEl = el;
    });
  }

  /* 给只有 role=switch 没有可访问名称的开关补 aria-label：
     读屏从同一行（.rp-top / .rp-row / .rp-card / 查岗 .ck-swrow 等）的标签文字取名字；
     优先显式标签，取不到再剥掉控件取整行文本。 */
  function labelSwitches(root){
    (root || document).querySelectorAll('button[role="switch"]:not([aria-label]):not([aria-labelledby])').forEach(function(btn){
      const row = btn.closest('.rp-top,.rp-row,.rp-card,label,li,.ck-master-ctrl,.ck-swrow,.ck-link-head');
      if (!row) return;
      const nm = row.querySelector('.rp-name,.rp-label,.ck-row-name,.ck-master-k,.ck-swrow-t b,.ck-link-head b');
      let txt = nm ? (nm.textContent || '') : '';
      if (!txt) {
        const clone = row.cloneNode(true);
        clone.querySelectorAll('button,input,select,textarea,svg').forEach(function(n){ n.remove(); });
        txt = clone.textContent || '';
      }
      txt = txt.replace(/\s+/g, ' ').trim();
      if (!txt) return;
      btn.setAttribute('aria-label', txt.slice(0, 48));
    });
  }

  window.Home = {
    $,
    get S(){ return S; },
    set S(v){ S = v; },
    SEED,
    save, saveFields, esc, uid, hm, dayLabel, pad, scenePhoto, photoSrc, hero,
    panel, panelBody,
    get current(){ return current; },
    set current(v){ current = v; },
    openApp, closePanel,
    openChatBoxTarget, openVchatTarget,
    apps,
    register(id, def){ apps[id] = def; },
    dropPick, closeDropPick,
    labelSwitches,
    endCall: null
  };
  /* 浏览器模块按需加载：其它模块（链接卡等）随时可能调用 H.openUrl，先接住并加载 browser.js */
  (function(){
    const H = window.Home;
    const placeholder = function(url){
      const u = String(url || '').trim();
      if(!/^https?:\/\//i.test(u)) return;
      const L = window.YanioLazy;
      if(L && typeof L.load === 'function' && L.has('browser') && !L.loaded('browser')){
        L.load('browser').then(function(){
          const fn = H.openUrl;
          if(typeof fn === 'function' && fn !== placeholder) fn(u);
          else H.openApp('browser');
        }, function(){ try { H.toast && H.toast('浏览器没加载成功，检查网络后重试'); } catch(e) {} });
        return;
      }
      if(typeof H.openUrl === 'function' && H.openUrl !== placeholder) H.openUrl(u);
      else H.openApp('browser');
    };
    H.openUrl = placeholder;
  })();
})();
