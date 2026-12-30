/* yanio · 梦角手机：qchat / vchat / tchat / 音乐私信的通用联系人视角页面
   四个聊天框各自读写桌面同一份存储键；在联系人手机里按联系人视角渲染：
   - 联系人自己发的那一侧在右、用户发的那一侧在左；
   - 用联系人手机发出的消息按联系人账号一侧入库并标 viaPhone:1，
     和短信 / 主聊天的「拿对方手机发消息」口径一致；
   - 联系人账号关闭时显示未开通引导，不发送。
   共享层只负责外壳与消息渲染，具体读写由四个 app 文件注册。 */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const PHS = Y.phoneAppsShared;
  const esc = PHS.esc;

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
      const nm = g.name || g.note || vm.text || '一份礼物';
      return '<span class="pbox-card-line"><b>🎁 ' + esc(nm) + '</b>' + (g.note && g.name ? '<em>' + esc(g.note) + '</em>' : '') + '</span>';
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
      const tag = k === 'invite' ? '一起听' : '分享歌曲';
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

  function rowHtml(vm, info) {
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
    return '<div class="pbox-row ' + side + '">' +
      '<div class="pbox-bubble">' + fwd + quote + contentHtml(vm) + '</div>' +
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

  function bodyHtml(def, ctx) {
    const info = contactInfo();
    const on = accountOn(info.id, def.account);
    if (!on) return '<div class="pbox-app" data-box="' + esc(def.key) + '">' + gateHtml(def, info) + '</div>';
    const res = def.load ? def.load(info.id) : { msgs: [] };
    const msgs = Array.isArray(res && res.msgs) ? res.msgs.slice() : [];
    msgs.sort(function (a, b) { return num(a.at) - num(b.at); });
    let log = '';
    let lastAt = 0;
    msgs.forEach(function (vm) {
      if (!vm) return;
      const at = num(vm.at);
      if (!lastAt || at - lastAt > 10 * 60000 || (at && lastAt && U.dayKey && U.dayKey(at) !== U.dayKey(lastAt))) {
        log += '<div class="pbox-time">' + esc(dayText(at || Date.now())) + '</div>';
      }
      if (at) lastAt = at;
      log += rowHtml(vm, info);
    });
    if (!msgs.length) {
      log = '<div class="pbox-empty"><b>和 ' + esc(info.me || '用户') + ' 还没有聊过</b><span>发一条消息，会以「' + esc(info.name) + '」的账号出现在你的桌面里。</span></div>';
    }
    const draft = ctx && ctx.draft != null ? String(ctx.draft) : '';
    return '<div class="pbox-app" data-box="' + esc(def.key) + '">' +
      '<div class="pbox-log" id="pbox-log">' + log + '</div>' +
      '<form class="pbox-form" id="pbox-form" autocomplete="off">' +
        '<input class="pbox-input" id="pbox-input" type="text" maxlength="500" value="' + esc(draft) + '" placeholder="以 ' + esc(info.name) + ' 的身份发消息…" enterkeyhint="send" aria-label="消息">' +
        '<button class="pbox-send" id="pbox-send" type="submit" aria-label="发送">发送</button>' +
      '</form>' +
    '</div>';
  }

  function register(def) {
    if (!def || !def.key) return;
    Y.phoneApps.register(def.key, {
      render: function (ctx) {
        ctx = ctx || {};
        const info = contactInfo();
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
        const log = el.querySelector('#pbox-log');
        if (log) log.scrollTop = log.scrollHeight;
        const input = el.querySelector('#pbox-input');
        const form = el.querySelector('#pbox-form');
        if (input) {
          input.addEventListener('input', function () {
            ctx.draft = input.value;
          });
          input.addEventListener('keydown', function (e) {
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
            const info = contactInfo();
            if (!accountOn(info.id, def.account)) return;
            const text = String(input ? input.value : '').trim();
            if (!text) return;
            let ok = false;
            try { ok = def.send ? def.send(info.id, text) !== false : false; } catch (err) { ok = false; }
            if (!ok) { try { U.toast('这次没发出去，请稍后再试'); } catch (err) {} return; }
            ctx.draft = '';
            if (input) input.value = '';
            if (typeof rerender === 'function') rerender();
          });
        }
        const refreshIfActive = function () {
          const cur = Y.phoneUI && Y.phoneUI.state ? Y.phoneUI.state.app : '';
          if (cur !== def.key) return;
          if (typeof rerender === 'function') rerender();
        };
        const onStorage = function (e) {
          if (!e || e.key !== def.storageKey) return;
          refreshIfActive();
        };
        window.addEventListener('storage', onStorage);
        window.addEventListener('yanio:contacts-changed', refreshIfActive);
        window.addEventListener('yanio:contact-switched', refreshIfActive);
        cleanups[def.key] = function () {
          window.removeEventListener('storage', onStorage);
          window.removeEventListener('yanio:contacts-changed', refreshIfActive);
          window.removeEventListener('yanio:contact-switched', refreshIfActive);
        };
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
    accountOn: accountOn
  };
})();
