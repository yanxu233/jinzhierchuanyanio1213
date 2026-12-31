/* yanio · 梦角手机：qchat / vchat / tchat / 音乐私信的通用联系人视角页面
   四个聊天框各自读写桌面同一份存储键；在联系人手机里按联系人视角渲染：
   - 联系人自己发的那一侧在右、用户发的那一侧在左；
   - 用联系人手机发出的消息按联系人账号一侧入库并标 viaPhone:1，
     和短信 / 主聊天的「拿对方手机发消息」口径一致；
   - 联系人账号关闭时显示未开通引导，不发送。
   共享层负责外壳、消息渲染、引用 / 撤回 / 删除 / 收藏、表情字卡、图片、草稿与分页。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PHS = Y.phoneAppsShared;
  const esc = PHS.esc;
  const PAGE = 80;
  const COMMON_EMOJI = ['😀', '😂', '🥰', '😭', '👍', '❤️', '🎉', '🌙', '✨', '🥺', '😘', '🙏'];

  let cleanups = {};

  function contactInfo() {
    let cid = '', name = '';
    try {
      const C = Y.contacts;
      if (C) {
        if (typeof C.activeId === 'function') cid = String(C.activeId() || '');
        if (typeof C.active === 'function') {
          const c = C.active();
          if (c && c.id) { cid = cid || String(c.id); name = String(c.name || ''); }
        }
        if (cid && typeof C.name === 'function') name = String(C.name(cid, 'chat') || name || '');
      }
    } catch (e) {}
    const p = (Y.chat && typeof Y.chat.profile === 'function') ? Y.chat.profile() : null;
    if (!cid) cid = String((p && p.id) || 'ta');
    if (!name) name = String((p && p.name) || '联系人');
    let me = '';
    try {
      const ID = Y.store && Y.store.identity;
      const v = ID && typeof ID.get === 'function' ? ID.get('chat') : null;
      if (v && v.me) me = String(v.me).trim();
    } catch (e) {}
    if (!me && p && p.me) me = String(p.me).trim();
    if (!me || me === '我' || me === '序') me = '用户';
    return { id: cid, name: name, me: me };
  }
  function accountOn(cid, key) {
    try {
      const C = Y.contacts;
      if (C && typeof C.accountOn === 'function') return !!C.accountOn(cid, key);
    } catch (e) {}
    return true;
  }
  function readDoc(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
    } catch (e) { return null; }
  }
  function writeDoc(key, doc) {
    try {
      if (Y.store && typeof Y.store.saveRaw === 'function') return Y.store.saveRaw(key, doc) !== false;
      localStorage.setItem(key, JSON.stringify(doc));
      return true;
    } catch (e) { return false; }
  }
  function uid(p) {
    return (p || 'pb') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function num(v, d) {
    const n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }
  function yuan(v, cents) {
    const n = num(v, 0);
    return '¥' + (cents ? n / 100 : n).toFixed(2);
  }
  function mediaHtml(ref, cls, alt) {
    const s = String(ref || '');
    if (!s) return '';
    if (s.indexOf('mref:') === 0) {
      return '<img class="' + cls + '" data-mref="' + esc(s.slice(5)) + '" alt="' + esc(alt || '图片') + '" loading="lazy">';
    }
    return '<img class="' + cls + '" src="' + esc(s) + '" alt="' + esc(alt || '图片') + '" loading="lazy">';
  }
  function dayText(ts) {
    try { return U.dateLabel(ts, false); } catch (e) {
      const d = new Date(num(ts, Date.now()));
      return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + U.hm(ts);
    }
  }
  function previewText(vm) {
    if (!vm) return '';
    if (vm.sys) return String(vm.text || '');
    if (vm.recalled) return vm.mine ? '你撤回了一条消息' : '对方撤回了一条消息';
    const k = vm.kind || 'text';
    if (k === 'image' || k === 'img' || k === 'sticker') return '[图片]' + (vm.text && vm.text !== '图片' ? ' ' + vm.text : '');
    if (k === 'voice') return '[语音 ' + (vm.dur || 1) + '″]';
    if (k === 'packet') return '[红包] ' + ((vm.packet && vm.packet.bless) || '');
    if (k === 'transfer') return '[转账] ' + ((vm.transfer && vm.transfer.note) || '');
    if (k === 'gift') return '[礼物] ' + ((vm.gift && (vm.gift.name || vm.gift.note)) || '');
    if (k === 'music' || k === 'track' || k === 'invite') return '[音乐] ' + ((vm.music && vm.music.title) || vm.trackTitle || vm.text || '');
    if (k === 'wenxin') return '[问心] ' + ((vm.wenxin && vm.wenxin.qtext) || vm.text || '');
    if (k === 'card') return String((vm.card && (vm.card.quote || vm.card.label)) || vm.text || '[字卡]');
    if (k === 'file') return '[文件] ' + ((vm.file && vm.file.name) || '');
    if (k === 'family') return '[亲属卡]';
    if (k === 'dice') return '[骰子] ' + ((vm.dice && vm.dice.value) || '');
    if (k === 'touch') return '[触碰] ' + (vm.text || '');
    if (k === 'poke') return '[戳一戳] ' + (vm.text || '');
    return String(vm.text || '') || '[消息]';
  }

  /* ---------------- 联系人手机侧收藏（不改桌面「我收藏的」） ---------------- */
  function favStore() {
    try {
      const d = Y.phoneData && typeof Y.phoneData.get === 'function' ? Y.phoneData.get() : null;
      if (!d) return null;
      if (!d.boxFavs || typeof d.boxFavs !== 'object' || Array.isArray(d.boxFavs)) d.boxFavs = {};
      return d;
    } catch (e) { return null; }
  }
  function favKey(def, cid, id) { return String(def.key) + ':' + String(cid) + ':' + String(id); }
  function isFav(def, cid, id) {
    const d = favStore();
    return !!(d && id && d.boxFavs[favKey(def, cid, id)]);
  }
  function toggleFav(def, cid, vm) {
    const d = favStore();
    if (!d || !vm || !vm.id) return false;
    const key = favKey(def, cid, vm.id);
    if (d.boxFavs[key]) delete d.boxFavs[key];
    else {
      d.boxFavs[key] = {
        box: def.key, cid: String(cid), id: String(vm.id),
        at: Date.now(), msgAt: vm.at || Date.now(),
        mine: !!vm.mine, viaPhone: !!vm.viaPhone,
        text: previewText(vm).slice(0, 160)
      };
    }
    try { if (Y.phoneData && Y.phoneData.save) Y.phoneData.save(); } catch (e) {}
    return !!d.boxFavs[key];
  }

  function contentHtml(vm) {
    const k = vm.kind || 'text';
    if (k === 'image' || k === 'img' || k === 'sticker') {
      const ref = String(vm.src || vm.img || '');
      if (ref) return mediaHtml(ref, 'pbox-img' + (k === 'sticker' ? ' sticker' : ''), vm.text || '图片');
      return '<span>' + esc(vm.text || (k === 'sticker' ? '[表情包]' : '[图片]')) + '</span>';
    }
    if (k === 'voice') {
      return '<span class="pbox-voice">▶ ' + esc(String(vm.dur || 1)) + '″</span>';
    }
    if (k === 'emoji') {
      return '<span class="' + (vm.big ? 'pbox-emoji-big' : '') + '">' + esc(vm.text || '') + '</span>';
    }
    if (k === 'packet' || k === 'transfer') {
      const o = vm[k] || {};
      const label = k === 'packet' ? '🧧 红包' : '💸 转账';
      const amt = o.amount != null ? ' ' + yuan(o.amount, vm.cents) : '';
      const sub = k === 'packet' ? (o.bless || '') : (o.note || '');
      const state = o.opened || o.accepted ? ' · 已领取' : '';
      return '<span class="pbox-card-line"><b>' + label + esc(amt) + '</b><em>' + esc(sub + state) + '</em></span>';
    }
    if (k === 'gift') {
      const g = vm.gift || {};
      const nm = g.name || g.note || String(vm.text || '').replace(/^\[礼物\]\s*/, '') || '一份礼物';
      const graw = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
      const art = graw ? mediaHtml(graw, 'pbox-gift-img', nm) : esc(String(g.emoji || '🎁').slice(0, 8));
      const fen = Math.max(0, Math.round(Number(g.fen) || 0));
      const tag = '礼物' + (fen > 0 ? ' · ¥' + (fen / 100).toFixed(2) : '');
      return '<span class="pbox-gift"><span class="pbox-gift-art' + (graw ? ' has-img' : '') + '">' + art + '</span>' +
        '<span class="pbox-gift-main"><b>' + esc(nm) + '</b>' +
          (g.note && g.name ? '<em>' + esc(g.note) + '</em>' : '') + '</span>' +
        '<span class="pbox-gift-tag">' + esc(tag) + '</span></span>';
    }
    if (k === 'file') {
      const f = vm.file || {};
      return '<span class="pbox-card-line"><b>📄 ' + esc(f.name || vm.text || '文件') + '</b></span>';
    }
    if (k === 'dice') {
      return '<span>🎲 ' + esc(String(vm.dice ? vm.dice.value : (vm.text || ''))) + '</span>';
    }
    if (k === 'family') {
      const f = vm.family || {};
      return '<span class="pbox-card-line"><b>亲属卡</b><em>额度 ' + esc(yuan(f.limit, false)) + '</em></span>';
    }
    if (k === 'music' || k === 'track' || k === 'invite') {
      const mu = vm.music || {};
      const title = mu.title || vm.trackTitle || vm.text || '分享音乐';
      const artist = mu.artist || vm.trackArtist || '';
      const tag = (k === 'invite' || mu.invite || mu.inviteId) ? '一起听' : '分享歌曲';
      return '<span class="pbox-card-line"><b>🎵 ' + esc(title) + '</b><em>' + esc(tag + (artist ? ' · ' + artist : '')) + '</em></span>';
    }
    if (k === 'wenxin') {
      const wq = vm.wenxin || {};
      const q = wq.qtext || String(vm.text || '').replace(/^\[问心\]\s*/, '');
      return '<span class="pbox-card-line"><b>问心</b><em>' + esc(q) + '</em></span>';
    }
    if (k === 'touch') {
      return '<span>' + esc(vm.text || '[触碰]') + '</span>';
    }
    if (k === 'poke') {
      return '<span>' + esc(vm.text || '戳了戳') + '</span>';
    }
    if (k === 'card') {
      const c = vm.card || {};
      return '<span class="pbox-card-line"><b>' + esc(c.label || '字卡') + '</b><em>' + esc(c.quote || vm.text || '') + '</em></span>';
    }
    return '<span>' + esc(vm.text || '').replace(/\n/g, '<br>') + '</span>';
  }

  function rowHtml(vm, info, fav) {
    if (vm.sys) return '<div class="pbox-sys">' + esc(vm.text || '') + '</div>';
    if (vm.recalled) {
      const who = vm.mine ? '你' : (info.me || '对方');
      return '<div class="pbox-sys">' + esc(who + '撤回了一条消息') + '</div>';
    }
    const side = vm.mine ? 'mine' : 'other';
    const via = vm.viaPhone && vm.mine ? '<span class="pbox-via">由 ' + esc(info.me || '用户') + ' 发送</span>' : '';
    const fwd = vm.fwd ? '<span class="pbox-fwd">[' + esc(vm.fwd) + ']</span>' : '';
    const quote = vm.quote && vm.quote.text
      ? '<span class="pbox-quote">' + esc(String(vm.quote.text).slice(0, 80)) + '</span>'
      : '';
    const star = fav ? '<span class="pbox-star" aria-label="已收藏">★</span>' : '';
    return '<div class="pbox-row ' + side + (vm.id ? ' has-menu' : '') + '"' + (vm.id ? ' data-mid="' + esc(vm.id) + '"' : '') + '>' +
      '<div class="pbox-bubble">' + fwd + quote + contentHtml(vm) + star + '</div>' +
      via +
    '</div>';
  }

  function gateHtml(def, info) {
    const label = def.gateLabel || def.label;
    return '<div class="pbox-gate" role="status">' +
      '<b>' + esc('「' + info.name + '」没有开通' + label) + '</b>' +
      '<span>去桌面「联系人 → 详情」里可以随时开启这个账号，开启后这里就能收发了。</span>' +
    '</div>';
  }

  function panelItems(def, cid, kind) {
    const out = [];
    const seen = {};
    const push = function (text) {
      const t = String(text || '').replace(/\s+/g, ' ').trim();
      if (!t || seen[t]) return;
      seen[t] = 1;
      out.push(t);
    };
    try {
      const M = Y.materials;
      if (kind === 'emoji') {
        const paths = ['import.emoji', 'import.颜文字'];
        paths.forEach(function (path) {
          (M && typeof M.pool === 'function' ? (M.pool(cid, path) || []) : []).forEach(function (x) {
            if (x && !x.src) push(x.text || x.title || x.name);
          });
        });
        if (!out.length) COMMON_EMOJI.forEach(push);
      } else {
        const paths = ['import.主字卡', 'import.颜文字'];
        paths.forEach(function (path) {
          (M && typeof M.pool === 'function' ? (M.pool(cid, path) || []) : []).forEach(function (x) {
            if (x && !x.src) push(x.text || x.title || x.name);
          });
        });
        if (!out.length) ['你好呀', '想你了', '在干嘛', '晚安'].forEach(push);
      }
    } catch (e) {}
    return out.slice(0, 80);
  }

  function bodyHtml(def, ctx) {
    const info = contactInfo();
    const on = accountOn(info.id, def.account);
    if (!on) return '<div class="pbox-app" data-box="' + esc(def.key) + '">' + gateHtml(def, info) + '</div>';
    const res = def.load ? def.load(info.id) : { msgs: [] };
    const all = Array.isArray(res && res.msgs) ? res.msgs.slice() : [];
    all.sort(function (a, b) { return num(a.at) - num(b.at); });
    const sig = all.length + '|' + (all.length ? (all[all.length - 1].id || '') + ':' + (all[all.length - 1].at || '') + ':' + (all[all.length - 1].recalled ? 1 : 0) : '');
    ctx._sig = sig;
    const limit = Math.max(PAGE, Number(ctx.limit) || PAGE);
    const start = Math.max(0, all.length - limit);
    const msgs = all.slice(start);
    ctx._vms = {};
    let log = '';
    if (start > 0) log += '<button class="pbox-more" type="button" id="pbox-more">加载更早消息（还有 ' + start + ' 条）</button>';
    let lastAt = 0;
    msgs.forEach(function (vm) {
      if (!vm) return;
      if (vm.id) ctx._vms[vm.id] = vm;
      const at = num(vm.at);
      if (!lastAt || at - lastAt > 10 * 60000 || (at && lastAt && U.dayKey && U.dayKey(at) !== U.dayKey(lastAt))) {
        log += '<div class="pbox-time">' + esc(dayText(at || Date.now())) + '</div>';
      }
      if (at) lastAt = at;
      log += rowHtml(vm, info, isFav(def, info.id, vm.id));
    });
    if (!msgs.length) {
      log = '<div class="pbox-empty"><b>和 ' + esc(info.me || '用户') + ' 还没有聊过</b><span>发一条消息，会以「' + esc(info.name) + '」的账号出现在你的桌面里。</span></div>';
    }
    const draft = ctx && ctx.draft != null ? String(ctx.draft) : '';
    const quote = ctx.quote && ctx.quote.text
      ? '<div class="pbox-quote-bar"><span class="pbox-quote-tx">引用 ' + esc(ctx.quote.mine ? '你' : (info.me || '用户')) + '：' + esc(String(ctx.quote.text).slice(0, 80)) + '</span>' +
          '<button class="pbox-quote-x" id="pbox-quote-x" type="button" aria-label="取消引用">×</button></div>'
      : '';
    let panel = '';
    if (ctx.panel === 'emoji' || ctx.panel === 'card') {
      const items = panelItems(def, info.id, ctx.panel);
      panel = '<div class="pbox-panel" id="pbox-panel">' +
        '<div class="pbox-panel-tabs">' +
          '<button type="button" class="' + (ctx.panel === 'emoji' ? 'on' : '') + '" data-pbox-tab="emoji">表情</button>' +
          '<button type="button" class="' + (ctx.panel === 'card' ? 'on' : '') + '" data-pbox-tab="card">字卡</button>' +
        '</div>' +
        '<div class="pbox-panel-grid">' +
          items.map(function (text) {
            return '<button type="button" class="pbox-panel-item' + (ctx.panel === 'card' ? ' is-card' : '') + '" data-pbox-send="' + ctx.panel + '" data-pbox-text="' + esc(text) + '">' + esc(text) + '</button>';
          }).join('') +
        '</div>' +
      '</div>';
    }
    let extraTools = '';
    if (def.money) extraTools += '<button class="pbox-tool" id="pbox-money" type="button" aria-label="红包或转账">红包</button>';
    if (def.shareCurrent) extraTools += '<button class="pbox-tool" id="pbox-share" type="button" aria-label="分享当前歌曲">分享</button>';
    return '<div class="pbox-app" data-box="' + esc(def.key) + '">' +
      '<div class="pbox-log" id="pbox-log">' + log + '</div>' +
      quote + panel +
      '<form class="pbox-form" id="pbox-form" autocomplete="off">' +
        '<button class="pbox-tool" id="pbox-emoji" type="button" aria-label="表情与字卡">表情</button>' +
        '<button class="pbox-tool" id="pbox-img" type="button" aria-label="发送图片">图片</button>' +
        extraTools +
        '<input class="pbox-input" id="pbox-input" type="text" maxlength="500" value="' + esc(draft) + '" placeholder="以 ' + esc(info.name) + ' 的身份发消息…" enterkeyhint="send" aria-label="消息">' +
        '<button class="pbox-send" id="pbox-send" type="submit" aria-label="发送">发送</button>' +
      '</form>' +
      '<input type="file" id="pbox-file" accept="image/*" hidden>' +
    '</div>';
  }

  function shrinkImage(file, cb) {
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const max = 1000;
        const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || max) * scale));
        const h = Math.max(1, Math.round((img.height || max) * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        if (!ctx) { cb(String(reader.result || '')); return; }
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let out = '';
        try { out = cv.toDataURL('image/jpeg', 0.82); } catch (e) { out = String(reader.result || ''); }
        cb(out);
      };
      img.onerror = function () { cb(String(reader.result || '')); };
      img.src = String(reader.result || '');
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }
  function holdMedia(dataUrl) {
    try {
      const M = Y.store && Y.store.media;
      if (M && typeof M.hold === 'function') {
        const r = M.hold(dataUrl, 'pbox');
        if (r) return r;
      }
      if (M && typeof M.put === 'function') {
        const p = M.put(uid('pbox'), dataUrl, false);
        if (p && typeof p.then === 'function') p.catch(function () {});
      }
    } catch (e) {}
    return dataUrl;
  }
  function maybeCaught() {
    if (Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    try { U.toast(lines[Math.floor(Math.random() * lines.length)]); } catch (e) {}
    try { if (Y.phoneData && typeof Y.phoneData.catchUsingPhone === 'function') Y.phoneData.catchUsingPhone('有人用你的手机发了消息'); } catch (e) {}
  }

  function register(def) {
    if (!def || !def.key) return;
    Y.phoneApps.register(def.key, {
      render: function (ctx) {
        ctx = ctx || {};
        const info = contactInfo();
        if (ctx._cid !== info.id) {
          ctx._cid = info.id;
          ctx.draft = undefined;
          ctx.quote = null;
          ctx.panel = '';
          ctx.limit = PAGE;
          ctx.keepScroll = null;
          ctx._vms = {};
        }
        if (ctx.draft === undefined) {
          let d0 = '';
          try { if (def.readDraft) d0 = String(def.readDraft(info.id) || ''); } catch (e) {}
          ctx.draft = d0;
        }
        if (ctx.limit === undefined) ctx.limit = PAGE;
        const on = accountOn(info.id, def.account);
        const title = def.title || def.label || def.key;
        const sub = on ? (info.me || '用户') : (def.label || '');
        const head = '<header class="pbox-top">' +
          '<button class="app-back" type="button" data-app-back aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
          '<span class="pbox-top-main"><b class="pbox-title">' + esc(title) + '</b><small class="pbox-sub">' + esc(sub) + '</small></span>' +
        '</header>';
        return { bare: true, title: title, body: head + bodyHtml(def, ctx) };
      },
      bind: function (ctx, root, rerender) {
        ctx = ctx || {};
        const el = root && root.querySelector ? root : document;
        if (!el) return;
        if (cleanups[def.key]) { try { cleanups[def.key](); } catch (e) {} cleanups[def.key] = null; }
        const info = contactInfo();
        const rerenderKeep = function (opts) {
          const log = el.querySelector('#pbox-log');
          const inp = el.querySelector('#pbox-input');
          const keepFocus = !!(opts && opts.focus) || !!(inp && document.activeElement === inp);
          ctx.keepScroll = {
            top: log ? log.scrollTop : 0,
            height: log ? log.scrollHeight : 0,
            nearBottom: log ? (log.scrollHeight - log.scrollTop - log.clientHeight < 60) : true
          };
          ctx._refocusNext = keepFocus;
          if (typeof rerender === 'function') rerender();
        };
        const sendPayload = function (kind, text, src) {
          const cur = contactInfo();
          if (!accountOn(cur.id, def.account)) return;
          const payload = {
            kind: kind || 'text',
            text: String(text || ''),
            src: String(src || ''),
            quote: ctx.quote && ctx.quote.text ? { mine: !!ctx.quote.mine, text: String(ctx.quote.text).slice(0, 120) } : null
          };
          if (payload.kind === 'emoji' && !payload.text.trim()) return;
          if (payload.kind !== 'image' && !payload.text.trim()) return;
          let ok = false;
          try { ok = def.send ? def.send(cur.id, payload) !== false : false; } catch (err) { ok = false; }
          if (!ok) { try { U.toast('这次没发出去，请稍后再试'); } catch (err) {} return; }
          ctx.draft = '';
          ctx.quote = null;
          ctx.panel = '';
          try { if (def.writeDraft) def.writeDraft(cur.id, ''); } catch (e) {}
          maybeCaught();
          ctx.keepScroll = { nearBottom: true };
          ctx._refocusNext = true;
          if (typeof rerender === 'function') rerender();
        };
        const closeMenu = function () {
          const m = el.querySelector('.pbox-menu-mask');
          if (m) m.remove();
        };
        const openMenu = function (vm) {
          closeMenu();
          if (!vm) return;
          const cid = contactInfo().id;
          const fav = isFav(def, cid, vm.id);
          const items = [];
          if (!vm.sys && !vm.recalled) items.push({ act: 'quote', label: '引用' });
          items.push({ act: 'fav', label: fav ? '取消收藏' : '收藏' });
          if (vm.mine && !vm.recalled) items.push({ act: 'recall', label: '撤回' });
          if (vm.mine) items.push({ act: 'del', label: '删除', danger: true });
          const mask = document.createElement('div');
          mask.className = 'pbox-menu-mask';
          mask.innerHTML = '<div class="pbox-menu" role="menu">' + items.map(function (it) {
            return '<button type="button" role="menuitem" data-pbox-act="' + it.act + '"' + (it.danger ? ' class="danger"' : '') + '>' + esc(it.label) + '</button>';
          }).join('') + '</div>';
          (el.querySelector('.pbox-app') || el).appendChild(mask);
          mask.addEventListener('click', function (e) {
            if (e.target === mask) { closeMenu(); return; }
            const b = e.target.closest('[data-pbox-act]');
            if (!b) return;
            const act = b.dataset.pboxAct;
            closeMenu();
            if (act === 'quote') {
              ctx.quote = { mine: !!vm.mine, text: previewText(vm).slice(0, 120) };
              ctx.panel = '';
              rerenderKeep({ focus: true });
              return;
            }
            if (act === 'fav') {
              const on = toggleFav(def, cid, vm);
              try { U.toast(on ? '已收藏到联系人手机' : '已取消收藏'); } catch (e) {}
              rerenderKeep();
              return;
            }
            if (act === 'recall') {
              let ok = false;
              try { ok = def.recall ? def.recall(cid, vm.id) !== false : false; } catch (e) { ok = false; }
              if (ok) { try { U.toast('已撤回'); } catch (e) {} } else { try { U.toast('撤回失败'); } catch (e) {} }
              rerenderKeep();
              return;
            }
            if (act === 'del') {
              let ok = false;
              try { ok = def.remove ? def.remove(cid, vm.id) !== false : false; } catch (e) { ok = false; }
              if (ok) { try { U.toast('已删除'); } catch (e) {} } else { try { U.toast('删除失败'); } catch (e) {} }
              rerenderKeep();
            }
          });
        };

        const logEl = el.querySelector('#pbox-log');
        if (logEl) {
          if (ctx.keepScroll) {
            const ks = ctx.keepScroll;
            ctx.keepScroll = null;
            if (ks.nearBottom) logEl.scrollTop = logEl.scrollHeight;
            else if (ks.height != null) logEl.scrollTop = Math.max(0, Number(ks.top || 0) + logEl.scrollHeight - Number(ks.height));
            else logEl.scrollTop = Number(ks.top || 0);
          } else {
            logEl.scrollTop = logEl.scrollHeight;
          }
        }
        const inp = el.querySelector('#pbox-input');
        const form = el.querySelector('#pbox-form');
        let draftTimer = 0;
        let shouldFocusNext = !!ctx._refocusNext;
        ctx._refocusNext = false;
        if (inp) {
          inp.addEventListener('input', function () {
            ctx.draft = inp.value;
            if (draftTimer) clearTimeout(draftTimer);
            draftTimer = setTimeout(function () {
              draftTimer = 0;
              try { if (def.writeDraft) def.writeDraft(contactInfo().id, String(ctx.draft || '')); } catch (e) {}
            }, 400);
          });
          inp.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              if (form && typeof form.requestSubmit === 'function') { try { form.requestSubmit(); } catch (err) {} }
              else if (form && form.dispatchEvent) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            }
          });
        }
        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            const text = String(inp ? inp.value : '').trim();
            if (!text) return;
            sendPayload('text', text);
          });
        }
        const emojiBtn = el.querySelector('#pbox-emoji');
        if (emojiBtn) emojiBtn.addEventListener('click', function () {
          ctx.panel = ctx.panel ? '' : 'emoji';
          rerenderKeep();
        });
        const imgBtn = el.querySelector('#pbox-img');
        const fileInp = el.querySelector('#pbox-file');
        if (imgBtn && fileInp) {
          imgBtn.addEventListener('click', function () { try { fileInp.value = ''; } catch (e) {} fileInp.click(); });
          fileInp.addEventListener('change', function () {
            const f = fileInp.files && fileInp.files[0];
            if (!f) return;
            if (f.size > 25e6) { try { U.toast('图片太大了，请选 25MB 以内的'); } catch (e) {} return; }
            shrinkImage(f, function (dataUrl) {
              if (!dataUrl) { try { U.toast('图片读取失败，换一张试试'); } catch (e) {} return; }
              sendPayload('image', '', holdMedia(dataUrl));
            });
          });
        }
        const appEl = el.querySelector('.pbox-app');
        const openMoneyDialog = function () {
          if (!appEl || !def.sendMoney) return;
          const old = appEl.querySelector('.pbox-dlg-mask');
          if (old) old.remove();
          const mask = document.createElement('div');
          mask.className = 'pbox-dlg-mask';
          mask.innerHTML = '<div class="pbox-dlg" role="dialog" aria-label="红包或转账">' +
            '<div class="pbox-dlg-tabs">' +
              '<button type="button" class="on" data-mtype="packet">红包</button>' +
              '<button type="button" data-mtype="transfer">转账</button>' +
            '</div>' +
            '<input id="pbox-dlg-amt" type="text" inputmode="decimal" autocomplete="off" placeholder="金额（元）" value="5.20">' +
            '<input id="pbox-dlg-word" type="text" maxlength="30" autocomplete="off" placeholder="恭喜发财，大吉大利">' +
            '<div class="pbox-dlg-err" id="pbox-dlg-err"></div>' +
            '<div class="pbox-dlg-btns">' +
              '<button type="button" data-dlg-cancel>取消</button>' +
              '<button type="button" class="primary" data-dlg-ok>发送</button>' +
            '</div>' +
          '</div>';
          appEl.appendChild(mask);
          let mtype = 'packet';
          const wordEl = mask.querySelector('#pbox-dlg-word');
          mask.addEventListener('click', function (ev) {
            if (ev.target === mask || ev.target.closest('[data-dlg-cancel]')) { mask.remove(); return; }
            const tb = ev.target.closest('[data-mtype]');
            if (tb) {
              mtype = tb.dataset.mtype === 'transfer' ? 'transfer' : 'packet';
              mask.querySelectorAll('[data-mtype]').forEach(function (b) { b.classList.toggle('on', b === tb); });
              if (wordEl) wordEl.placeholder = mtype === 'transfer' ? '转账说明（选填）' : '恭喜发财，大吉大利';
              return;
            }
            if (!ev.target.closest('[data-dlg-ok]')) return;
            const amtEl = mask.querySelector('#pbox-dlg-amt');
            const raw = String(amtEl ? amtEl.value : '').trim();
            const errEl = mask.querySelector('#pbox-dlg-err');
            if (!/^\d{1,4}(\.\d{1,2})?$/.test(raw) || !(Number(raw) > 0) || Number(raw) > 2000) {
              if (errEl) errEl.textContent = '金额请填 0.01–2000 元，最多两位小数';
              return;
            }
            const cid = contactInfo().id;
            let ok = false;
            try { ok = def.sendMoney(cid, mtype, Number(raw), String(wordEl ? wordEl.value : '').trim()) !== false; } catch (e) { ok = false; }
            if (!ok) { if (errEl) errEl.textContent = '发送失败，请稍后再试'; return; }
            mask.remove();
            ctx.draft = '';
            ctx.quote = null;
            ctx.panel = '';
            try { if (def.writeDraft) def.writeDraft(cid, ''); } catch (e) {}
            maybeCaught();
            ctx.keepScroll = { nearBottom: true };
            if (typeof rerender === 'function') rerender();
          });
        };
        if (appEl) {
          appEl.addEventListener('click', function (e) {
            const qx = e.target.closest('#pbox-quote-x');
            if (qx) { ctx.quote = null; rerenderKeep({ focus: true }); return; }
            const more = e.target.closest('#pbox-more');
            if (more) {
              ctx.limit = Math.max(PAGE, Number(ctx.limit) || PAGE) + PAGE;
              rerenderKeep();
              return;
            }
            if (e.target.closest('#pbox-money')) { openMoneyDialog(); return; }
            if (e.target.closest('#pbox-share')) {
              const cid = contactInfo().id;
              let r = null;
              try { r = def.shareCurrent ? def.shareCurrent(cid) : null; } catch (err) { r = null; }
              if (r && r.ok) {
                try { U.toast('已分享《' + (r.title || '当前歌曲') + '》'); } catch (err) {}
                maybeCaught();
                ctx.keepScroll = { nearBottom: true };
                if (typeof rerender === 'function') rerender();
              } else {
                try { U.toast('当前没有在播的歌'); } catch (err) {}
              }
              return;
            }
            const tab = e.target.closest('[data-pbox-tab]');
            if (tab) { ctx.panel = tab.dataset.pboxTab === 'card' ? 'card' : 'emoji'; rerenderKeep(); return; }
            const sendBtn = e.target.closest('[data-pbox-send]');
            if (sendBtn) {
              const isCard = sendBtn.dataset.pboxSend === 'card';
              const kind = sendBtn.dataset.pboxSend === 'emoji' ? 'emoji' : (isCard ? (def.cardKind || 'text') : 'text');
              const text = sendBtn.dataset.pboxText || '';
              sendPayload(kind, text);
              return;
            }
          });
        }
        /* 长按消息打开引用 / 收藏 / 撤回 / 删除菜单 */
        let lpTimer = 0, lpRow = null, lpX = 0, lpY = 0;
        const clearLp = function () { if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; } lpRow = null; };
        if (logEl) {
          logEl.addEventListener('pointerdown', function (e) {
            if (e.isPrimary === false) return;
            const row = e.target.closest('.pbox-row[data-mid]');
            if (!row) return;
            lpRow = row;
            lpX = e.clientX; lpY = e.clientY;
            if (lpTimer) clearTimeout(lpTimer);
            lpTimer = setTimeout(function () {
              lpTimer = 0;
              if (!lpRow) return;
              const vm = ctx._vms && ctx._vms[lpRow.dataset.mid];
              if (vm) {
                try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) {}
                openMenu(vm);
              }
              lpRow = null;
            }, 480);
          });
          logEl.addEventListener('pointermove', function (e) {
            if (!lpTimer || !lpRow) return;
            if (Math.abs(e.clientX - lpX) > 12 || Math.abs(e.clientY - lpY) > 12) clearLp();
          });
          logEl.addEventListener('pointerup', clearLp);
          logEl.addEventListener('pointercancel', clearLp);
          logEl.addEventListener('pointerleave', clearLp);
          logEl.addEventListener('contextmenu', function (e) {
            const row = e.target.closest('.pbox-row[data-mid]');
            if (!row) return;
            e.preventDefault();
            const vm = ctx._vms && ctx._vms[row.dataset.mid];
            if (vm) openMenu(vm);
          });
        }

        const refreshIfActive = function (force) {
          const cur = Y.phoneUI && Y.phoneUI.state ? Y.phoneUI.state.app : '';
          if (cur !== def.key) return;
          if (!force) {
            try {
              const curInfo = contactInfo();
              const res = def.load ? def.load(curInfo.id) : { msgs: [] };
              const all = Array.isArray(res && res.msgs) ? res.msgs.slice() : [];
              all.sort(function (a, b) { return num(a.at) - num(b.at); });
              const sig = all.length + '|' + (all.length ? (all[all.length - 1].id || '') + ':' + (all[all.length - 1].at || '') + ':' + (all[all.length - 1].recalled ? 1 : 0) : '');
              if (sig === ctx._sig) return;
            } catch (e) {}
          }
          rerenderKeep();
        };
        const onStorage = function (e) {
          if (!e || e.key !== def.storageKey) return;
          refreshIfActive(false);
        };
        const onContacts = function () { refreshIfActive(true); };
        window.addEventListener('storage', onStorage);
        window.addEventListener('yanio:contacts-changed', onContacts);
        window.addEventListener('yanio:contact-switched', onContacts);
        cleanups[def.key] = function () {
          if (draftTimer) {
            clearTimeout(draftTimer);
            draftTimer = 0;
            try { if (def.writeDraft) def.writeDraft(contactInfo().id, String(ctx.draft || '')); } catch (e) {}
          }
          if (lpTimer) clearTimeout(lpTimer);
          window.removeEventListener('storage', onStorage);
          window.removeEventListener('yanio:contacts-changed', onContacts);
          window.removeEventListener('yanio:contact-switched', onContacts);
        };
        if (shouldFocusNext) {
          setTimeout(function () { try { if (inp && inp.isConnected) inp.focus(); } catch (e) {} }, 30);
        }
      },
      stop: function () {
        if (cleanups[def.key]) { try { cleanups[def.key](); } catch (e) {} cleanups[def.key] = null; }
      }
    });
  }

  /* 公共归一：把四种存储的消息映射成联系人视角的渲染数据 */
  function viewBase(m) {
    return {
      id: String(m && m.id || ''),
      at: num(m && m.at, Date.now()),
      viaPhone: !!(m && m.viaPhone),
      recalled: !!(m && m.recalled),
      fwd: m && m.fwd ? String(m.fwd) : '',
      text: String(m && m.text != null ? m.text : ''),
      kind: String(m && (m.kind || m.type) || 'text')
    };
  }

  Y.phoneBoxChat = {
    register: register,
    readDoc: readDoc,
    writeDoc: writeDoc,
    uid: uid,
    num: num,
    yuan: yuan,
    viewBase: viewBase,
    contactInfo: contactInfo,
    accountOn: accountOn,
    isFav: isFav
  };
})();
