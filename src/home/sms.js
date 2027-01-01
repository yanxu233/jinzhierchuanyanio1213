/* yanio · 桌面：短信
   只和联系人的单线会话；发出去之后，联系人按聊天里的节奏回复
   （等一会儿 → 正在输入 → 一到三条），内容从字卡库里取。 */
(function () {
  const H = window.Home;
  const $ = H.$;
  const esc = H.esc, hm = H.hm;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  /* 联系人手机里直接跑同一份短信页（宿主 src/phone/home-host.js 声明 pov='ta'）：
     气泡左右 / 发出账号 / 已读口径按联系人视角镜像，数据字段口径不变。 */
  const POV = !!(H && H.pov === 'ta');
  /* 拿联系人手机发短信：偶尔被联系人发现（和主聊天视角同一套概率 / 提示） */
  function povMaybeCaught() {
    if (!POV) return;
    if (Math.random() > 0.28) return;
    const lines = ['梦角好像看到了…', '手机被拿走了？', '锁屏亮了一下', '有人往这边看了一眼'];
    try { if (H.toast) H.toast(lines[Math.floor(Math.random() * lines.length)]); } catch (e) {}
    try { if (window.Y && Y.phoneData && typeof Y.phoneData.catchUsingPhone === 'function') Y.phoneData.catchUsingPhone('有人用你的手机发了消息'); } catch (e) {}
  }

  /* 短信装修（只属于短信页，全局一份）：背景图 / 气泡颜色 / 引用样式 / 时间轴。
     存在独立数据键 yanio.sms.look.v1；背景图走 media 的 mref。 */
  const SMS_LOOK_KEY = 'yanio.sms.look.v1';
  const SMS_LOOK_DEF = {
    bg: '', bgMask: 24,
    meBg: '', themBg: '',
    quoteStyle: 'bubble',
    quoteLabel: false,
    quoteThumb: true,
    showTime: true
  };
  function normalizeSmsLook(raw) {
    const o = raw && typeof raw === 'object' ? raw : {};
    const out = Object.assign({}, SMS_LOOK_DEF);
    out.bg = typeof o.bg === 'string' ? o.bg.slice(0, 2000000) : '';
    const mask = Number(o.bgMask);
    out.bgMask = isFinite(mask) ? Math.max(0, Math.min(80, Math.round(mask))) : SMS_LOOK_DEF.bgMask;
    const hex = function (v) { return (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) ? v.toLowerCase() : ''; };
    out.meBg = hex(o.meBg);
    out.themBg = hex(o.themBg);
    out.quoteStyle = ['bubble', 'line', 'plain'].indexOf(o.quoteStyle) >= 0 ? o.quoteStyle : 'bubble';
    out.quoteLabel = !!o.quoteLabel;
    out.quoteThumb = o.quoteThumb !== false;
    out.showTime = o.showTime !== false;
    return out;
  }
  function loadSmsLook() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SMS_LOOK_KEY) || 'null'); } catch (e) { raw = null; }
    return normalizeSmsLook(raw);
  }
  function smsLookTextColor(hex) {
    const s = String(hex || '').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(s)) return '#fff';
    const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? '#111' : '#fff';
  }
  let SMS_LOOK = loadSmsLook();
  let smsLookApplier = null;
  let smsDecorCloser = null;
  let smsVoiceCloser = null;
  window.addEventListener('yanio:panel-close', function () {
    if (smsDecorCloser) { try { smsDecorCloser(); } catch (e) {} }
    if (smsVoiceCloser) { try { smsVoiceCloser(); } catch (e) {} }
  });
  function saveSmsLook(patch, repaint) {
    SMS_LOOK = normalizeSmsLook(Object.assign({}, SMS_LOOK, patch || {}));
    try { localStorage.setItem(SMS_LOOK_KEY, JSON.stringify(SMS_LOOK)); } catch (e) {}
    if (smsLookApplier) { try { smsLookApplier(!!repaint); } catch (e) {} }
  }

  const ENV_IC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/>' +
    '<path d="M4.5 7.5 12 13l7.5-5.5"/></svg>';

  /* 拍一拍矢量图：一只手掌 */
  const POKE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M9 12.5V6.2a1.15 1.15 0 0 1 2.3 0v4.6M11.3 10.8V4.6a1.15 1.15 0 0 1 2.3 0v6.2M13.6 11V6.4a1.15 1.15 0 0 1 2.3 0v5.4"/>' +
    '<path d="M15.9 10.5a1.15 1.15 0 0 1 2.3 0v4.9c0 3.2-2.1 5.4-5.3 5.4h-1.2c-1.9 0-3-.8-4-2.4l-2.4-3.8a1.2 1.2 0 0 1 2-1.3L9 16"/>' +
    '</svg>';

  /* 短信输入栏「+」快捷面板：13 项（含真实语音 / 收藏） */
  const SMS_PLUS_IC = {
    album: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3.2"/><circle cx="9" cy="10" r="1.6"/><path d="m5.6 16.6 4.2-4.1 3 2.6 2.7-2.2 2.9 3.7"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.2h3.2l1.3-2h7l1.3 2H20a1.5 1.5 0 0 1 1.5 1.5v8.8A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V9.7A1.5 1.5 0 0 1 4 8.2Z"/><circle cx="12" cy="13.8" r="3.2"/></svg>',
    voice: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3M8.5 21h7"/></svg>',
    packet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="5" width="15" height="15" rx="2.6"/><path d="M4.5 8.5c2.3 2 4.8 3 7.5 3s5.2-1 7.5-3"/><circle cx="12" cy="12.5" r="2.4"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M8.7 9.2 12 6.6l3.3 2.6M12 6.8v10M8.6 12.6h6.8M8.6 15.2h6.8"/></svg>',
    poke: POKE_IC,
    sticker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v9l-5 5H5V5Z"/><path d="M14 19v-5h5"/><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="14" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="M9 13.6c.9.8 1.9 1.2 3 1.2s2.1-.4 3-1.2"/></svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.2" y="9.2" width="15.6" height="10.6" rx="1.8"/><path d="M3.4 9.2h17.2M12 9.2v10.6"/><path d="M12 9.2C10.2 6 8.8 4.8 7.5 5.5 6.2 6.2 7.4 8.4 12 9.2zM12 9.2c1.8-3.2 3.2-4.4 4.5-3.7 1.3.7.1 2.9-4.5 3.7z"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 17.4V6.8l8.2-2v10.6"/><ellipse cx="7.4" cy="17.6" rx="2.4" ry="1.9"/><ellipse cx="15.6" cy="15.4" rx="2.4" ry="1.9"/></svg>',
    snow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4v17.2M4.6 7.6l14.8 8.8M19.4 7.6 4.6 16.4"/><path d="m9.6 5.2 2.4 1.9 2.4-1.9M9.6 18.8l2.4-1.9 2.4 1.9"/></svg>',
    wenxin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.2h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.4l-4.6 3.2v-3.2H5a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"/><path d="M10.3 9.7a2 2 0 1 1 2.9 1.8c-.8.4-1.2.9-1.2 1.7"/><circle cx="12" cy="15.4" r=".8" fill="currentColor" stroke="none"/></svg>',
    touch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 11.2V5.6a1.6 1.6 0 0 1 3.2 0v4.6"/><path d="M12.4 9.8a1.5 1.5 0 0 1 3 0v1.6"/><path d="M15.4 11a1.5 1.5 0 0 1 3 0v3.2c0 3.8-2.4 6.2-5.8 6.2h-1.2c-1.9 0-3.4-1-4.7-2.8l-2.5-4.2a1.5 1.5 0 0 1 2.5-1.7l1.9 2"/></svg>',
    fav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="13" height="13" rx="3"/><path d="M16 10.4 20.6 8v8l-4.6-2.4z"/></svg>'
  };
  const SMS_PLUS_ITEMS = [
    { key: 'image', label: '相册', ic: SMS_PLUS_IC.album },
    { key: 'camera', label: '拍摄', ic: SMS_PLUS_IC.camera },
    { key: 'video', label: '视频', ic: SMS_PLUS_IC.video },
    { key: 'voice', label: '语音', ic: SMS_PLUS_IC.voice },
    { key: 'packet', label: '红包', ic: SMS_PLUS_IC.packet },
    { key: 'transfer', label: '转账', ic: SMS_PLUS_IC.transfer },
    { key: 'poke', label: '拍一拍', ic: SMS_PLUS_IC.poke },
    { key: 'sticker', label: '表情包', ic: SMS_PLUS_IC.sticker },
    { key: 'gift', label: '礼物', ic: SMS_PLUS_IC.gift },
    { key: 'music', label: '音乐', ic: SMS_PLUS_IC.music },
    { key: 'fav', label: '收藏', ic: SMS_PLUS_IC.fav },
    { key: 'snow', label: '雪迹', ic: SMS_PLUS_IC.snow },
    { key: 'wenxin', label: '问心', ic: SMS_PLUS_IC.wenxin },
    { key: 'touch', label: '触碰', ic: SMS_PLUS_IC.touch }
  ];
  function smsMoneyText(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return '¥' + v.toFixed(2);
  }
  function smsParseYuan(v, max) {
    const s = String(v == null ? '' : v).trim().replace(/[¥￥,\s]/g, '');
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return 0;
    const n = Number(s);
    if (!(n >= 0.01) || n > (max || 2000)) return 0;
    return Math.round(n * 100) / 100;
  }
  function smsHoldMedia(dataUrl, prefix) {
    try {
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (m && typeof m.hold === 'function') {
        const r = m.hold(dataUrl, prefix || 'sms');
        if (r) return r;
      }
      if (m && typeof m.put === 'function') {
        const p = m.put((H && H.uid ? H.uid(prefix || 'sms') : (prefix || 'sms') + Date.now()), dataUrl, false);
        if (p && typeof p.then === 'function') p.catch(function () {});
      }
    } catch (e) {}
    return dataUrl;
  }
  function smsCompressFile(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('no file'));
      if (!/^image\//i.test(file.type || '')) return reject(new Error('not image'));
      if (file.size > 24 * 1024 * 1024) return reject(new Error('too big'));
      const fr = new FileReader();
      fr.onerror = function () { reject(new Error('read fail')); };
      fr.onload = function () {
        const src = String(fr.result || '');
        if (!src) return reject(new Error('empty'));
        if (/^data:image\/gif/i.test(src) || /^data:image\/svg/i.test(src)) return resolve(src);
        const img = new Image();
        img.onerror = function () { reject(new Error('decode fail')); };
        img.onload = function () {
          try {
            let w = img.naturalWidth || img.width || 1;
            let h = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, maxSide / Math.max(w, h));
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) return resolve(src);
            ctx.drawImage(img, 0, 0, w, h);
            const out = cv.toDataURL('image/jpeg', quality || 0.82);
            resolve(out && out.length < src.length ? out : src);
          } catch (e) { resolve(src); }
        };
        img.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  function smsQcardBody(m) {
    const k = m && m.kind;
    if (k === 'gift') {
      const g = m.gift && typeof m.gift === 'object' ? m.gift : {};
      const graw = typeof g.img === 'string' && /^(?:data:image\/|mref:)/i.test(g.img) ? g.img : '';
      let gsrc = graw;
      if (gsrc.indexOf('mref:') === 0) gsrc = (H.photoSrc ? H.photoSrc({ src: gsrc }) : '') || '';
      const gart = graw
        ? (gsrc ? '<img src="' + esc(gsrc) + '"' + (graw.indexOf('mref:') === 0 ? ' data-gift-mref="' + esc(graw) + '"' : '') + ' alt="">'
          : '<img data-gift-mref="' + esc(graw) + '" alt="">')
        : esc(String(g.emoji || '🎁').slice(0, 8));
      const gfen = Math.max(0, Math.round(Number(g.fen) || 0));
      const gtag = '礼物' + (gfen > 0 ? ' · ¥' + (gfen / 100).toFixed(2) : '');
      const ga = window.YanioGiftCard && typeof window.YanioGiftCard.attr === 'function' ? window.YanioGiftCard.attr(g) : '';
      return '<span class="sms-qc-row"' + (ga ? ' data-ygift="' + esc(ga) + '" role="button" tabindex="0"' : '') + '>' +
        '<span class="sms-qc-ic sms-qc-gift-art' + (graw ? ' has-img' : '') + '">' + gart + '</span>' +
        '<span class="sms-qc-main"><b>' + esc(g.name || '礼物') + '</b>' +
          (g.note ? '<em>' + esc(String(g.note).slice(0, 80)) + '</em>' : '') + '</span>' +
        '<span class="sms-qc-tag">' + esc(gtag) + '</span></span>';
    }
    if (k === 'music') {
      const CB = H && H.chatBox && H.chatBox.music;
      if (CB && typeof CB.cardHtml === 'function') return CB.cardHtml(m);
      const mu = m.music && typeof m.music === 'object' ? m.music : {};
      return '<span class="sms-qc-row">' +
        '<span class="sms-qc-ic">♪</span>' +
        '<span class="sms-qc-main"><b>' + esc(String(mu.title || '分享音乐')) + '</b>' +
          (mu.artist ? '<em>' + esc(String(mu.artist)) + '</em>' : '') + '</span>' +
        '<span class="sms-qc-tag">音乐</span></span>';
    }
    if (k === 'wenxin') {
      const wq = m.wenxin && typeof m.wenxin === 'object' ? m.wenxin : {};
      const qtext = String(wq.qtext || m.text || '').trim().replace(/^\[问心\]\s*/, '');
      const qtype = String(wq.qtype || '');
      const qlabel = ({ single: '单选', multi: '多选', judge: '判断', vote: '投票', text: '文字', blank: '填空', rquestion: '反问', match: '连线', order: '排序', relay: '接龙' })[qtype] || '题卡';
      const opts = Array.isArray(wq.options) ? wq.options.slice(0, 12) : [];
      const wans = wq.answer && typeof wq.answer === 'object' ? wq.answer : null;
      const wpicks = wans && Array.isArray(wans.picks) ? wans.picks : [];
      const wcid = String(m.wxcid || (contact() || {}).id || '');
      return '<span class="wx-card-hit" data-wxqid="' + esc(String(wq.id || '')) + '" data-wxbox="sms" data-wxcid="' + esc(wcid) + '">' +
        '<span class="sms-qc-top"><span class="sms-qc-badge">?</span><b>问心 · ' + esc(qlabel) + '</b>' + (wans ? '<i class="wx-ans-tag">已答</i>' : '') + '</span>' +
        '<span class="sms-qc-q">' + esc(qtext) + '</span>' +
        (opts.length ? '<span class="sms-qc-opts">' + opts.map(function (o, oi) { return '<span' + (wpicks.indexOf(oi) >= 0 ? ' class="wx-picked"' : '') + '>' + esc(o) + '</span>'; }).join('') + '</span>' : '') +
        (wans ? '<span class="wx-answer">TA 回答：' + esc(String(wans.text || '')) + '</span>' : '') +
      '</span>';
    }
    if (k === 'touch') {
      const tc = m.touch && typeof m.touch === 'object' ? m.touch : {};
      const acts = Array.isArray(tc.actions) ? tc.actions.filter(function (x) { return String(x || '').trim(); }).slice(0, 5) : [];
      const note = String(tc.note || '').trim();
      return '<span class="sms-qc-top"><span class="sms-qc-badge sms-qc-touch-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg></span><b>触碰</b></span>' +
        (acts.length ? '<span class="sms-qc-opts">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</span>' : '') +
        (note ? '<span class="sms-qc-note">「' + esc(note) + '」</span>' : '');
    }
    return '';
  }

  function contact() {
    if (H.contact) return H.contact('sms');
    return { id: 'ta', name: '联系人', me: '用户', digits: '520', number: '520' };
  }
  /* 联系人消息旁的心跳（回复设置 → 聊天框 → 心跳显示 可关 / 可按联系人覆盖） */
  function smsHeartHtml(cid, m) {
    if (POV || !m || m.from !== 'them' || m.viaPhone) return '';
    const Hrt = window.Y && window.Y.heart;
    if (!Hrt || typeof Hrt.forMessage !== 'function' || typeof Hrt.html !== 'function') return '';
    const hr = Hrt.forMessage('sms', cid, {
      id: m.id, at: m.at, from: m.from, kind: m.kind || 'text',
      text: m.text || m.img || m.src || ''
    });
    return hr ? Hrt.html(hr, 'sms-hr') : '';
  }
  function contactsApi() { try { return window.Y && Y.contacts ? Y.contacts : null; } catch (e) { return null; } }
  /* 回复设置「跟随当前聊天框」：我在短信里说话 / 打开会话时记一下 */
  function markSmsActive(cid) {
    if (POV) return;
    try {
      const R = window.Y && window.Y.reply;
      if (R && typeof R.markActiveBox === 'function') R.markActiveBox('sms', cid || (contact() || {}).id);
    } catch (e) {}
  }
  function contactList() {
    const C = contactsApi();
    if (!C) return [];
    try {
      const list = C.list() || [];
      if (typeof C.accountOn !== 'function') return list;
      return list.filter(function (x) { return x && x.id && C.accountOn(x.id, 'sms'); });
    } catch (e) { return []; }
  }
  /* 顶栏头像：桌面读通讯录（短信）联系人头像；联系人手机视角看的是对面（用户），读身份头像 */
  const PERSON_IC = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
  function contactAvatar(c) {
    try {
      if (POV) {
        if (H && H.identity && typeof H.identity.avatar === 'function') {
          const av = H.identity.avatar('peer', 'sms');
          if (av) return av;
        }
        return '';
      }
      const C = contactsApi();
      if (C && typeof C.avatarSrc === 'function') {
        const s = C.avatarSrc(c && c.id);
        if (s) return s;
      }
      const st = window.Y && Y.store && Y.store.identity;
      if (st && typeof st.get === 'function') {
        const v = st.get('sms', c && c.id);
        if (v && v.peerAvatar) return v.peerAvatar;
      }
    } catch (e) {}
    return '';
  }
  /* 贴在消息气泡上的 emoji 贴纸（iMessage Tapback / 贴纸）：常用一组 + 可展开的更多 */
  const REACT_EMOJIS = [
    '❤️', '👍', '👎', '😂', '😮', '😢', '🙏', '❓',
    '🥺', '😭', '😘', '😡', '🤔', '😍', '🥰', '😎',
    '🎉', '✨', '🔥', '💯', '💗', '💔', '👏', '🤗',
    '🌹', '🍀', '☕', '🎵'
  ];
  /* 只认「一个 emoji」：肤色 / ZWJ 组合 / 国旗 / 键帽都算一个，并排多个或夹文字都不算 */
  function isSingleEmoji(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return false;
    let parts = null;
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        parts = [];
        const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s);
        for (const it of seg) parts.push(it.segment);
      }
    } catch (e) { parts = null; }
    if (!parts) {
      parts = s.match(/(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D(?:\p{Extended_Pictographic}|\p{Regional_Indicator})|[\u{E0020}-\u{E007F}])*/gu) || [];
      if (parts.join('') !== s) return false;
    }
    if (parts.length !== 1) return false;
    return /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(parts[0]);
  }
  /* 短信贴纸面板的字卡库内容：全部来自字卡库「短信贴纸」分类（单个 emoji + 上传的透明底图片）；
     不再读取「emoji」分类的内容，避免聊天 emoji 混进短信贴纸 */
  function reactLibrary(cidArg) {
    const out = { emojis: [], stickers: [] };
    const M = window.Y && window.Y.materials;
    if (!M || typeof M.pool !== 'function') return out;
    const cid = cidArg || (contact() || {}).id || 'ta';
    try { if (M.invalidate) M.invalidate(); } catch (e) {}
    try {
      const seenEm = {};
      (M.pool(cid, 'import.短信贴纸') || []).forEach(function (x) {
        if (!x) return;
        if (x.src) {
          const ref = String(x.src);
          if (out.stickers.some(function (s) { return s.src === ref; })) return;
          out.stickers.push({ src: ref, name: String(x.text || x.title || x.name || '贴纸') });
          return;
        }
        const t = String(x.text || x.title || x.name || '').trim();
        if (!t || seenEm[t] || !isSingleEmoji(t)) return;
        seenEm[t] = 1;
        out.emojis.push(t);
      });
    } catch (e) {}
    return out;
  }
  /* 一条消息只贴一枚贴纸（iMessage Tapback 同款）：m.reacts 数组保留兼容，最多一枚并同步到旧字段 m.react；
     旧数据里叠了多枚时只显示最后贴上的那枚 */
  function getReacts(m) {
    if (!m) return [];
    if (Array.isArray(m.reacts)) {
      const list = m.reacts.filter(function (r) { return r && (r.emoji || r.img); });
      return list.length ? [list[list.length - 1]] : [];
    }
    if (m.react && (m.react.emoji || m.react.img)) return [m.react];
    return [];
  }
  function setReacts(m, list) {
    if (!m) return;
    const valid = (list || []).filter(function (r) { return r && (r.emoji || r.img); });
    const one = valid.length ? [valid[valid.length - 1]] : [];
    if (one.length) {
      m.reacts = one;
      m.react = one[0];
    } else {
      delete m.reacts;
      delete m.react;
    }
  }
  function readReactRecent() {
    try {
      const st = window.Y && Y.store;
      const p = st && st.prefs ? (st.prefs() || {}) : {};
      const a = p.smsReactRecent;
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 8) : [];
    } catch (e) { return []; }
  }
  function pushReactRecent(key) {
    if (!key) return;
    try {
      const st = window.Y && Y.store;
      if (!st || !st.savePrefs) return;
      const p = st.prefs() || {};
      const arr = (Array.isArray(p.smsReactRecent) ? p.smsReactRecent : []).filter(function (x) { return x !== key && typeof x === 'string'; });
      arr.unshift(key);
      p.smsReactRecent = arr.slice(0, 8);
      st.savePrefs(p);
    } catch (e) {}
  }
  /* 随机贴纸回应：TA 按「设置 → 回复 → 余韵 → 随机贴纸回应你的消息」概率，
     从字卡库「短信贴纸」里随机挑一枚，贴在我发出的那条消息气泡上。
     只在桌面短信里生效（由 replyTo 在用户发出消息后调用）。 */
  function autoReactPool(cid) {
    const lib = reactLibrary(cid);
    const out = [];
    const seen = {};
    const pushEm = function (em) {
      em = String(em || '').trim();
      if (!em || em.length > 12 || seen['e:' + em]) return;
      seen['e:' + em] = 1;
      out.push({ emoji: em });
    };
    (lib.emojis || []).forEach(pushEm);
    REACT_EMOJIS.forEach(pushEm);
    (lib.stickers || []).forEach(function (st) {
      const src = String((st && st.src) || '');
      if (!src || seen['i:' + src]) return;
      seen['i:' + src] = 1;
      out.push({ img: src });
    });
    return out;
  }
  function scheduleAutoReact(thread, channel, cid, conf) {
    if (POV) return;
    cid = cid || ((contact() || {}).id) || 'ta';
    channel = channel === 'dm' ? 'dm' : 'sms';
    try {
      if (!conf && window.Y && Y.reply && Y.reply.load) {
        const c = Y.reply.load(cid);
        conf = Y.reply.cfgFor ? Y.reply.cfgFor(channel, c) : c;
      }
    } catch (e) {}
    const rc = conf && conf.react;
    if (!rc || rc.on === false) return;
    const pct = Number(rc.pct);
    if (!isFinite(pct) || pct <= 0 || Math.random() * 100 >= pct) return;
    const target = resolveThread(thread) || thread;
    if (!target || !target.id || !Array.isArray(target.msgs)) return;
    let targetMsg = null;
    for (let i = target.msgs.length - 1; i >= 0; i--) {
      const m = target.msgs[i];
      if (m && m.from === 'me' && m.kind !== 'poke') { targetMsg = m; break; }
    }
    if (!targetMsg) return;
    const targetAt = Number(targetMsg.at) || 0;
    const targetText = String(targetMsg.text || '');
    const pool = autoReactPool(cid);
    if (!pool.length) return;
    pushThreadPending(target, [{
      id: smsPendingId(), type: 'react',
      channel: channel, cid: cid,
      targetAt: targetAt, targetText: targetText,
      due: Date.now() + 1100 + Math.random() * 2600
    }]);
  }
  H.smsAutoReact = scheduleAutoReact;
  H.smsReactLibrary = reactLibrary;

  /* 找一条引用消息对应的原消息下标（按时间往前找最近一条文案 / 图片匹配的消息） */
  function findQuoteTargetIndex(replyMsg, list) {
    if (!replyMsg || !replyMsg.quote || !Array.isArray(list)) return -1;
    const q = replyMsg.quote;
    const here = list.indexOf(replyMsg);
    const start = here >= 0 ? here - 1 : list.length - 1;
    const qRef = q.text ? String(q.text) : '';
    const qImg = q.img ? String(q.img) : '';
    for (let i = start; i >= 0; i--) {
      const x = list[i];
      if (!x || x === replyMsg) continue;
      if (here >= 0 && x.at && replyMsg.at && x.at > replyMsg.at) continue;
      if (qImg) {
        if (String(x.img || x.src || '') === qImg) return i;
      } else if (qRef) {
        const tx = smsMsgText(x);
        if (tx && (tx === qRef || tx.slice(0, 90) === qRef || tx === qRef.slice(0, 90))) return i;
      }
    }
    return -1;
  }
  function playSmsSendSound() {
    try { if (window.YanioSystem && typeof window.YanioSystem.play === 'function') window.YanioSystem.play('myMsg'); } catch (e) {}
    try {
      if (navigator.vibrate) {
        const s = window.YanioSystem && typeof window.YanioSystem.settings === 'function' ? window.YanioSystem.settings() : null;
        if (!s || !s.sound || s.sound.on !== false) navigator.vibrate(8);
      }
    } catch (e) {}
  }
  function viaRealName(m, fallback) {
    if (m && m.viaSenderId) {
      const C = contactsApi();
      if (C) { try { const n = C.name(m.viaSenderId, 'sms'); if (n) return n; } catch (e) {} }
    }
    if (m && m.viaSenderName) return m.viaSenderName;
    return fallback;
  }

  /* 短信消息的文字预览（引用 / 复制 / 收藏都用它） */
  function smsMsgText(m){
    if(!m) return '';
    const k = m.kind || 'text';
    if(k === 'image' || k === 'gif') return (m.text && m.text !== '[图片]' && m.text !== '[GIF]') ? String(m.text) : (k === 'gif' ? '[GIF]' : '[图片]');
    if(k === 'video') return '[视频]';
    if(k === 'sticker') return '[表情] ' + (m.text || '');
    if(k === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if(k === 'poke') return m.text || '[拍一拍]';
    if(k === 'packet') return '[红包] ' + String((m.packet && m.packet.bless) || '');
    if(k === 'transfer') return '[转账] ' + smsMoneyText(m.transfer && m.transfer.amount);
    if(k === 'gift' || k === 'music' || k === 'wenxin' || k === 'touch') return String(m.text || '').trim();
    return String(m.text || '').trim();
  }
  /* 引用里的图片 / 表情包：消息对象里保留原图引用，引用条和气泡都显示缩略图 */
  function smsQuoteMedia(m){
    if(!m) return null;
    const k = m.kind || 'text';
    if(k !== 'image' && k !== 'gif' && k !== 'sticker') return null;
    const ref = String(m.img || m.src || '');
    if(!ref) return null;
    return { img: ref, sticker: k === 'sticker' || !!m.sticker };
  }
  function smsQuoteRefSrc(ref){
    if(!ref) return '';
    if(String(ref).indexOf('mref:') !== 0) return String(ref);
    try {
      const M = window.Y && window.Y.store && window.Y.store.media;
      if(M){
        if(M.src){ const s = M.src(ref); if(s) return s; }
        if(M.raw){ const r = M.raw(ref); if(r) return r; }
      }
    } catch(e) {}
    return '';
  }
  function smsResolveQuoteRef(ref, cb){
    if(!ref){ cb(''); return; }
    if(String(ref).indexOf('mref:') !== 0){ cb(String(ref)); return; }
    const M = window.Y && window.Y.store && window.Y.store.media;
    if(!M || !M.getRaw){ cb(''); return; }
    let name = String(ref);
    try { name = M.nameFrom ? M.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch(e) {}
    try { M.getRaw(name).then(function(v){ cb(v || ''); }, function(){ cb(''); }); } catch(e){ cb(''); }
  }
  function smsQuoteImgHtml(q, inBar){
    if(!q || !q.img) return '';
    const ref = String(q.img || '');
    if(!ref) return '';
    const src = smsQuoteRefSrc(ref);
    const tag = inBar ? 'span' : 'div';
    const cls = (inBar ? 'sms-quote-pic' : 'sms-qpic') + (q.sticker ? ' sticker' : '');
    return '<' + tag + ' class="' + cls + '"><img' +
      (src ? ' src="' + esc(src) + '"' : ' data-sms-qref="' + esc(ref) + '"') +
      ' alt="' + (q.sticker ? '表情包' : '图片') + '" decoding="async"></' + tag + '>';
  }
  /* 视频消息：src / 封面是 mref，渲染后异步取回（视频原文件不进内存缓存） */
  function hydrateSmsVideos(root){
    if(!root || !root.querySelectorAll) return;
    const M = window.Y && window.Y.store && window.Y.store.media;
    Array.prototype.forEach.call(root.querySelectorAll('video[data-sms-video]'), function(v){
      const ref = v.getAttribute('data-sms-video');
      if(!ref || v._smsVideoLoading === 1) return;
      v._smsVideoLoading = 1;
      let s = '';
      try { s = M && M.src ? (M.src(ref) || '') : ''; } catch(e) {}
      if(!s && M && M.raw) { try { s = M.raw(ref) || ''; } catch(e) {} }
      if(s){ v.src = s; v.removeAttribute('data-sms-video'); return; }
      if(M && M.getRaw && M.nameFrom && ref.indexOf('mref:') === 0){
        M.getRaw(M.nameFrom(ref)).then(function(b){
          let url = '';
          if(typeof b === 'string') url = b;
          else if(window.URL && b instanceof Blob) url = URL.createObjectURL(b);
          if(url && v.isConnected){ v.src = url; v.removeAttribute('data-sms-video'); }
        }, function(){});
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll('video[data-sms-vposter]'), function(v){
      const ref = v.getAttribute('data-sms-vposter');
      if(!ref || v._smsVposterLoading === 1) return;
      v._smsVposterLoading = 1;
      let s = '';
      try { s = (H.photoSrc ? H.photoSrc({ src: ref }) : '') || ''; } catch(e) {}
      if(!s && M && M.raw) { try { s = M.raw(ref) || ''; } catch(e) {} }
      if(s){ v.setAttribute('poster', s); v.removeAttribute('data-sms-vposter'); }
    });
  }
  function hydrateSmsQuoteImgs(root){
    if(!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-sms-qref]'), function(img){
      const ref = img.getAttribute('data-sms-qref');
      if(!ref || img._smsQrefLoading === 1) return;
      img._smsQrefLoading = 1;
      smsResolveQuoteRef(ref, function(src){
        if(!src) return;
        img.src = src;
        img.removeAttribute('data-sms-qref');
      });
    });
    if (H && typeof H.hydrateGiftImgs === 'function') H.hydrateGiftImgs(root);
  }
  function copyText(text){
    text = String(text == null ? '' : text);
    if(!text){ if(H.toast) H.toast('这条没有可复制的文字'); return; }
    const done = function(){ if(H.toast) H.toast('已复制'); };
    const fallback = function(){
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch(e) {}
      ta.remove();
      if(H.toast) H.toast(ok ? '已复制' : '复制失败');
    };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  /* 收藏状态：普通视角 m.fav 是我收藏；联系人手机视角按发送人分 taFav / taSelfFav */
  function favOn(m, pov){
    if(!m) return false;
    if(pov){
      if(m.from === 'me') return !!m.taFav;
      return !!(m.taSelfFav || m.taFav);
    }
    return !!m.fav;
  }
  function toggleFav(m, pov){
    if(!m) return false;
    if(pov){
      if(m.from === 'me'){
        if(m.taFav){ delete m.taFav; delete m.taFavBy; }
        else { m.taFav = Date.now(); m.taFavBy = 'me'; }
      } else {
        if(m.taSelfFav || m.taFav){ delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
        else { m.taSelfFav = Date.now(); m.taSelfFavBy = 'me'; }
      }
      return favOn(m, pov);
    }
    if(m.fav){ delete m.fav; }
    else { m.fav = Date.now(); }
    return favOn(m, pov);
  }

  /* ---------------- 表情：和聊天页同一套来源与分类 ----------------
     左侧只放 颜文字 / emoji / 表情包 / 图片 四类，字卡库的分组在右侧做小标题 */
  const EMOJI_CATS = [
    { key: 'kao', name: '颜文字', kind: 'text', path: 'import.颜文字' },
    { key: 'emoji', name: 'emoji', kind: 'emoji', path: 'import.emoji' },
    { key: 'sticker', name: '表情包', kind: 'sticker', path: 'import.表情包' },
    { key: 'image', name: '图片', kind: 'image', path: 'import.图片' }
  ];
  /* 系统预设 emoji / 颜文字统一走字卡库 import.* 内置卡（shared/materials.js） */

  /* ---------------- 会话 ---------------- */
  /* 动态私信自 2026-12-14 起独立成 dm-<id>，短信这边只碰 sms-<id> */
  function isDmThread(t) {
    return !!t && (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0);
  }
  /* home 存储被其他窗口同步替换后，旧会话对象会脱离当前 H.S；落消息 / 画页前按 id 取回当前会话 */
  function resolveThread(t) {
    if (!t || !t.id) return t;
    const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : null;
    if (!list) return t;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (x && x.id === t.id) return x;
    }
    return t;
  }
  function threadOf(c) {
    const accApi = contactsApi();
    if (accApi && typeof accApi.accountOn === 'function' && c && c.id && !accApi.accountOn(c.id, 'sms')) return null;
    const id = 'sms-' + c.id;
    if (!Array.isArray(H.S.sms)) H.S.sms = [];
    let t = H.S.sms.find(function (x) { return x && x.id === id && !isDmThread(x); });
    if (!t) {
      const C = contactsApi();
      t = H.S.sms.find(function (x) {
        if (!x || isDmThread(x) || String(x.name || '').trim() !== c.name) return false;
        const m = /^sms-(.+)$/.exec(String(x.id || ''));
        if (m && C && C.get && C.get(m[1])) return m[1] === c.id;
        return true;
      });
    }
    if (t) {
      if (!Array.isArray(t.msgs)) t.msgs = [];
      else {
        /* 旧版新会话会预塞一条「在的，怎么了？」，清掉；真实消息都有 id */
        const before = t.msgs.length;
        t.msgs = t.msgs.filter(function (m) { return !(m && !m.id && m.from === 'them' && m.text === '在的，怎么了？'); });
        if (t.msgs.length !== before) H.save();
      }
      if (t.name !== c.name) t.name = c.name;
      if (t.ch !== 'sms') t.ch = 'sms';
      return t;
    }
    t = {
      id: id,
      ch: 'sms',
      name: c.name,
      msgs: []
    };
    H.S.sms.unshift(t);
    H.save();
    return t;
  }

  /* ---------------- 回话字卡 ----------------
     完全随机：TA 回话时从「字卡库 → 自行添加」的文字 / 表情 / 图片 / 语音卡里等概率抽一张，
     不按关键词挑分类；一张都没加时才从内置聊天字卡里随机抽。
     拍一拍动作卡不走这里（否则会被当成普通文字气泡），由 pickPoke 落成 kind:'poke'。
     表情包/图片里带图的卡直接把图发过去，其余按文字发。 */
  const CARD_PATHS = [
    'import.主字卡', 'import.颜文字', 'import.emoji', 'import.表情包',
    'import.图片', 'import.语音'
  ];
  const FALLBACK_LINES = ['嗯，我在。', '然后呢？', '你说。', '我听着。', '今天怎么样？'];

  function cardPool(paths, cid) {
    const M = window.Y && window.Y.materials;
    if (!M) return [];
    const c = cid ? (H.contact ? H.contact('sms', cid) : contact()) : contact();
    const out = [];
    paths.forEach(function (path) {
      M.pool(c.id, path).forEach(function (x) {
        if (!x) return;
        /* 系统预设表情不参与短信回话，短信仍优先用户自行添加的字卡 */
        if (x.system) return;
        const t = String(x.text || x.title || '').replace(/\s+/g, ' ').trim();
        if (!t) return;
        /* 语音字卡只认真正带音频的；没音频的语音卡不当文字发 */
        const voice = path === 'import.语音';
        const audio = voice ? String(x.audio || x.src || '').trim() : '';
        if (voice && !audio) return;
        out.push({
          text: t,
          src: voice ? '' : (x.src ? String(x.src) : ''),
          audio: audio,
          dur: Math.max(1, Math.round(Number(x.dur) || 4)),
          fromPath: path
        });
      });
    });
    const seen = {};
    return out.filter(function (it) {
      const k = it.text + '\u0000' + it.src + '\u0000' + it.audio;
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  function builtinReplyPaths() {
    const M = window.Y && window.Y.materials;
    const list = (M && M.PATHS) || [];
    return list.filter(function (p) {
      return p && typeof p.path === 'string' && p.path.indexOf('reply.') === 0;
    }).map(function (p) { return p.path; });
  }

  /* TA 发 emoji 时按回复设置里的「大表情」概率决定带不带气泡；短信 / 私信各读各的渠道值 */
  function emojiBigChance(channel, cid) {
    try {
      if (window.Y && window.Y.reply) {
        const c = window.Y.reply.load(cid);
        const rc = window.Y.reply.cfgFor ? window.Y.reply.cfgFor(channel || 'sms', c) : c;
        if (rc && rc.media && rc.media.on === false) return 0;
        const v = rc && rc.media ? Number(rc.media.bigEmoji) : 30;
        if (isFinite(v)) return Math.max(0, Math.min(100, v));
      }
    } catch (e) {}
    return 30;
  }
  const EMOJI_ONLY_RE = /^[\p{Extended_Pictographic}\u200D\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]+$/u;
  function isEmojiText(t) {
    const v = String(t || '').replace(/\s+/g, '');
    return !!v && v.length <= 24 && EMOJI_ONLY_RE.test(v) && /\p{Extended_Pictographic}/u.test(v);
  }
  function cardFor(channel, cid) {
    let pool = cardPool(CARD_PATHS, cid);
    if (!pool.length) {
      pool = cardPool(builtinReplyPaths(), cid).map(function (it) { return it.text; });
    }
    if (!pool.length) pool = FALLBACK_LINES.slice();
    const it = pool[Math.floor(Math.random() * pool.length)];
    if (typeof it === 'string') return it;
    if (it.audio) {
      return { kind: 'voice', dur: Math.max(1, Math.round(Number(it.dur) || 4)), audio: it.audio, text: it.text || '语音' };
    }
    if (it.src) {
      const out = { kind: 'image', src: it.src, text: it.text };
      if (it.fromPath === 'import.表情包') out.sticker = 1;
      return out;
    }
    const fromEmoji = it.fromPath === 'import.emoji' || (it.fromPath === 'import.表情包' && isEmojiText(it.text));
    if (fromEmoji) {
      const out = { kind: 'emoji', text: it.text };
      if (Math.random() * 100 < emojiBigChance(channel, cid)) out.big = 1;
      return out;
    }
    return it.text;
  }
  function cardText(x) {
    return typeof x === 'string' ? x : String((x && x.text) || '');
  }
  /* 动态私信也取同一套字卡（传渠道让大表情概率各自听对应回复设置） */
  H.smsCardFor = function (channel, cid) { return cardFor(channel || 'sms', cid); };
  /* 站内浏览器分享到短信后按正常发消息的节奏回复（不依赖短信页是否已打开） */
  H.smsReplyTo = function (thread, text) { replyTo(String(text || '[消息]'), thread); };
  /* 拍一拍念法：按该分组绑定 / 当前渠道回复设置解析档位（与聊天 pokeCfgFor 同口径） */
  function pokeFormatFor(key, conf) {
    const p = (conf && conf.poke) || {};
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const fmtBy = (p.fmtByGroup && typeof p.fmtByGroup === 'object') ? p.fmtByGroup : {};
    const bound = key && fmts.indexOf(fmtBy[key]) >= 0 ? fmtBy[key] : '';
    const fmt = bound || (fmts.indexOf(p.fmt) >= 0 ? p.fmt : 'std');
    return { fmt: fmt, tpl: typeof p.tpl === 'string' ? p.tpl : '' };
  }
  /* 拍一拍代替回话：从字卡库「拍一拍」抽动作，落成 kind:'poke' 居中系统话，
     不能混进普通文字卡池变成气泡（系统预设 + 自行添加都可抽，跟随停用开关）。
     与聊天同口径：存动作原文 + 发送时档位，并按该分组绑定 / 当前渠道回复设置现拼。 */
  function pickPoke(conf, cid) {
    const M = window.Y && window.Y.materials;
    let out = [];
    try {
      if (M && M.invalidate) M.invalidate();
      if (M && M.pool) out = M.pool(cid || contact().id, 'import.拍一拍') || [];
    } catch (e) { out = []; }
    const x = out.length ? out[Math.floor(Math.random() * out.length)] : null;
    const text = String((x && (x.text || x.title || x.name)) || '').replace(/\s+/g, ' ').trim();
    let key = '';
    if (x) {
      const system = !!(x && typeof x === 'object' && x.system);
      const group = (x && typeof x === 'object' && x.group)
        ? String(x.group).trim() : (system ? '常用' : '未分组');
      key = (system ? 'preset' : 'added') + '::' + group;
    }
    const pf = pokeFormatFor(key, conf);
    const msg = { kind: 'poke', text: text, pokeFmt: pf.fmt };
    if (pf.fmt === 'tpl' && pf.tpl) msg.pokeTpl = pf.tpl.slice(0, 120);
    return msg;
  }
  H.smsPokeFor = function (channel, conf, cid) { return pickPoke(conf, cid); };
  /* 旧版短信 / 私信把自定义拍一拍卡当成普通文字发出（没有 kind:'poke'）。
     历史消息不动存储，渲染时按卡片文案认回来，居中显示成拍一拍系统话。 */
  function legacyPokeMap(cid) {
    const M = window.Y && window.Y.materials;
    const map = Object.create(null);
    if (!M || !M.pool) return map;
    try {
      if (M.invalidate) M.invalidate();
      (M.pool(cid || contact().id, 'import.拍一拍') || []).forEach(function (x) {
        if (!x || x.system) return;
        const t = String(x.text || x.title || x.name || '').replace(/\s+/g, ' ').trim();
        if (!t || map[t]) return;
        const group = (typeof x === 'object' && x.group) ? String(x.group).trim() : '未分组';
        map[t] = { group: group };
      });
    } catch (e) {}
    return map;
  }
  function legacyPokeOf(m, map, conf) {
    if (!m || !map || m.from !== 'them') return null;
    if (m.kind && m.kind !== 'text') return null;
    const t = String(m.text == null ? '' : m.text).replace(/\s+/g, ' ').trim();
    if (!t || !map[t]) return null;
    const pf = pokeFormatFor('added::' + map[t].group, conf);
    const out = { from: 'them', text: t, pokeFmt: pf.fmt };
    if (pf.fmt === 'tpl' && pf.tpl) out.pokeTpl = pf.tpl.slice(0, 120);
    return out;
  }
  H.smsLegacyPokeMap = function (cid) { return legacyPokeMap(cid); };
  H.smsLegacyPoke = function (m, map, channel, conf) {
    return legacyPokeOf(m, map || legacyPokeMap(), conf || cfg(channel || 'sms', contact().id));
  };

  function cfg(channel, cid) {
    try {
      if (window.Y && window.Y.reply) {
        const c = window.Y.reply.load(cid || contact().id);
        /* 分开设置时读该渠道自己的整套 */
        if (window.Y.reply.cfgFor) return window.Y.reply.cfgFor(channel || 'sms', c);
        return c;
      }
    } catch (e) {}
    return { pace: { min: 1, max: 40, bubbles: 2 } };
  }
  function span(a, b) {
    a = Number(a) || 0;
    b = Number(b);
    if (!isFinite(b) || b < a) b = a;
    return a + Math.random() * (b - a);
  }
  function smsDayKey(ts) {
    const d = new Date(Number(ts) || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dayText(ts) {
    const d = new Date(ts || Date.now());
    const n = new Date();
    const key = d.toDateString();
    if (key === n.toDateString()) return '今天';
    const y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (key === y.toDateString()) return '昨天';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /* 当前打开的这一页；换页后旧的 log 会脱离文档，后台回话仍然写进数据 */
  let active = null;
  let smsVoiceAudio = null;
  /* 按住说话：真实录音（MediaRecorder），音频写进媒体库（mref） */
  function smsBlobToDataURL(blob) {
    return new Promise(function (resolve) {
      if (!blob) return resolve('');
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { resolve(''); };
      r.readAsDataURL(blob);
    });
  }
  function smsPickAudioMime() {
    if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (let i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }
  function smsStopStream(stream) {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
  }
  function smsMicErrorText(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
      return '麦克风权限被拒绝，请在浏览器允许麦克风后重试';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
      return '没有找到可用的麦克风';
    if (name === 'NotReadableError' || name === 'TrackStartError')
      return '麦克风被其它应用占用，请稍后再试';
    return '无法打开麦克风，请检查浏览器权限';
  }
  function smsRecSupportError() {
    if (window.isSecureContext === false) return '当前页面不是安全连接，无法录音（请用 HTTPS 或 localhost 打开）';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === 'undefined')
      return '这个浏览器不支持录音';
    return '';
  }
  function playSmsVoice(audioRaw) {
    let src = String(audioRaw || '');
    if (!src) return;
    try {
      if (src.indexOf('mref:') === 0) src = (H.photoSrc && H.photoSrc({ src: src })) || src;
      if (smsVoiceAudio && smsVoiceAudio.src === src && !smsVoiceAudio.paused) { smsVoiceAudio.pause(); return; }
      if (smsVoiceAudio) { try { smsVoiceAudio.pause(); } catch (e) {} }
      smsVoiceAudio = new Audio(src);
      const p = smsVoiceAudio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  /* 「正在输入」按会话保存：换页时 DOM 会被拆掉，状态不能跟着丢。
     id -> { at: 开始时间, token: 本轮标识 }，用于返回时恢复气泡和动画相位、也避免旧回话误收新气泡 */
  const typingBy = Object.create(null);
  let typingSeq = 0;

  /* 分页：一次只铺最近 / 已加载的那么多条，滚到顶再补一页 */
  const SMS_PAGE = 40;

  function loadOlderSms(a) {
    if (!a || !a.log || !a.log.isConnected) return;
    if (!(a.from > 0)) return;
    const prevTop = a.log.scrollTop;
    const prevH = a.log.scrollHeight;
    a.from = Math.max(0, a.from - SMS_PAGE);
    paintActive(true);
    a.log.scrollTop = prevTop + (a.log.scrollHeight - prevH);
  }

  function paintActive(keepScroll) {
    const a = active;
    if (!a || !a.log || !a.log.isConnected) return;
    if (a.selectCtl) { const c = a.selectCtl; a.selectCtl = null; c.stop(); }
    const live = resolveThread(a.thread);
    if (live && live !== a.thread) a.thread = live;
    const t = a.thread;
    const msgs = (t.msgs || []).slice().sort(function (x, y) {
      return (x.at || 0) - (y.at || 0);
    });
    const near = a.log.scrollHeight - a.log.scrollTop - a.log.clientHeight < 140;
    const toBottom = !keepScroll && (near || a.forceBottom);
    const lastMsg = msgs[msgs.length - 1];
    const lastKey = lastMsg ? String(lastMsg.at || '') + '|' + String(lastMsg.text || '') : '';
    /* 首次打开会话不算「新消息」：只有同一条会话里 lastKey 变了才播入场动画 */
    const fresh = a.lastKey != null && a.lastKey !== lastKey;
    a.lastKey = lastKey;
    a.msgs = msgs;

    /* 首次打开只看最后一页；之后新消息只往后接，不把已翻出来的旧消息扔掉 */
    if (a.from == null || a.from > msgs.length) a.from = Math.max(0, msgs.length - SMS_PAGE);
    const start = Math.max(0, Math.min(a.from, msgs.length));
    a.from = start;
    const part = msgs.slice(start);
    /* 引用消息：独立描边引用气泡 + 下方弯钩连线（iMessage 回复样式），不再塞进回复气泡里 */
    const quoteHtml = function(m){
      if(!m || !m.quote || !(m.quote.text || m.quote.img)) return '';
      const q = m.quote;
      let via = '';
      if(q.viaPhone || q.fwdVia){
        const real = q.viaPhone
          ? viaRealName(q, q.from === 'me' ? (a.c.name || '联系人') : (a.c.me || '用户'))
          : (q.fwdVia === 'contact' ? (a.c.name || '联系人') : (a.c.me || '用户'));
        via = '<i class="sq-via">由 <b>' + esc(real) + '</b> 发送</i>';
      }
      const qMine = q.from === (POV ? 'them' : 'me');
      const qWho = qMine ? '你' : (POV ? (a.c.me || '用户') : (a.c.name || '联系人'));
      const label = SMS_LOOK.quoteLabel ? '<span class="sq-label">引用 ' + esc(qWho) + '</span>' : '';
      const showPic = SMS_LOOK.quoteThumb;
      const qText = q.text ? String(q.text).slice(0, 120) : '';
      const textHtml = qText
        ? '<span class="sq-text">' + esc(qText) + '</span>'
        : ((!showPic && q.img) ? '<span class="sq-text">[' + (q.sticker ? '表情包' : '图片') + ']</span>' : '');
      return '<div class="sms-quote-out" role="button" tabindex="0" aria-label="定位到引用的原消息">' +
        label +
        '<div class="sq-bubble">' +
          (showPic ? smsQuoteImgHtml(q, false) : '') +
          textHtml +
          via +
        '</div>' +
      '</div>';
    };
    const favStar = function(m){
      const badge = window.Y && Y.util && Y.util.fwdBadgeHtml ? Y.util.fwdBadgeHtml(m) : '';
      return badge + (favOn(m, POV) ? '<span class="sms-fav-star" title="已收藏" aria-label="已收藏">★</span>' : '');
    };
    const reactHtml = function(m){
      const r = getReacts(m)[0];
      if (!r) return '';
      const freshPop = r.at && (Date.now() - Number(r.at) < 900);
      if (r.img) {
        const ref = String(r.img);
        const src = smsQuoteRefSrc(ref);
        return '<span class="sms-react has-img' + (freshPop ? ' pop' : '') + '" role="button" tabindex="0" aria-label="贴纸">' +
          '<img' + (src ? ' src="' + esc(src) + '"' : ' data-sms-qref="' + esc(ref) + '"') + ' alt="" decoding="async"></span>';
      }
      if (!r.emoji) return '';
      return '<span class="sms-react' + (freshPop ? ' pop' : '') + '" role="button" tabindex="0" aria-label="贴纸 ' + esc(r.emoji) + '">' + esc(r.emoji) + '</span>';
    };
    const reactCls = function(m){
      const list = getReacts(m);
      if (!list.length) return '';
      return ' has-react' + (list.some(function (r) { return r.img; }) ? ' has-react-img' : '');
    };
    const smsCid = (a.c && a.c.id) || '';
    const msgOpen = function(r, ai, extra, isNew) {
      const qHtml = quoteHtml(r.m);
      return '<div class="sms-row' + (extra ? ' ' + extra : '') + ' ' + (r.mine ? 'me' : 'them') +
        (r.firstInGroup ? ' first' : '') + (qHtml ? ' has-quote' : '') + reactCls(r.m) + (isNew || '') + '" data-i="' + ai + '">' +
        '<div class="sms-msg">' + qHtml;
    };
    const msgClose = function(r) { return (r ? smsHeartHtml(smsCid, r.m) : '') + '</div></div>'; };
    const bubOpen = function(r, cls, attrs) {
      return '<div class="sms-bubrow"><div class="sms-stack">' + reactHtml(r.m) +
        '<div class="' + cls + ' ' + (r.mine ? 'me' : 'them') + '"' + (attrs || '') + '>';
    };
    const bubClose = function(r, after) {
      return '</div></div>' + (after || '') + favStar(r.m) + '</div>';
    };
    const legacyPokeCards = legacyPokeMap(a.c && a.c.id);
    const renderConf = cfg('sms', a.c && a.c.id);
    /* 已读回执：最后一条自己发出的消息；对方后续回复过就按回复时间显示「已读 · HH:MM」 */
    let lastMinePos = -1;
    for (let mi = part.length - 1; mi >= 0; mi--) {
      const mm = part[mi];
      if (!mm) continue;
      if (POV ? mm.from === 'them' : mm.from === 'me') { lastMinePos = start + mi; break; }
    }
    let lastMineReadAt = 0;
    if (lastMinePos >= 0) {
      const lm = msgs[lastMinePos];
      lastMineReadAt = Number(lm && lm.readAt) || 0;
      if (!lastMineReadAt) {
        for (let mi = lastMinePos + 1; mi < msgs.length; mi++) {
          const x = msgs[mi];
          if (x && (POV ? x.from === 'me' : x.from === 'them') && (Number(x.at) || 0) > (Number(lm && lm.at) || 0)) {
            lastMineReadAt = Number(x.at) || 0;
            break;
          }
        }
      }
    }
    const receiptFor = function(ai) {
      if (ai !== lastMinePos) return '';
      return '<div class="sms-receipt" data-day="' + esc(smsDayKey(msgs[ai] && msgs[ai].at || 0)) + '">' +
        (lastMineReadAt ? '已读 · ' + esc(hm(lastMineReadAt)) : '已送达') + '</div>';
    };
    let html = '';
    if (start > 0) {
      html += '<button class="sms-more" type="button" data-sms-more>上滑加载更早短信</button>';
    }
    part.forEach(function (m, i) {
      const ai = start + i;
      const at = m.at || Date.now();
      const prev = msgs[ai - 1];
      const next = msgs[ai + 1];
      const prevAt = prev ? (prev.at || 0) : 0;
      const nextAt = next ? (next.at || 0) : 0;
      const day = dayText(at);
      const dayChange = !prev || day !== dayText(prevAt);
      const gap = !prev || at - prevAt > 5 * 60000;
      const firstInGroup = !prev || prev.from !== m.from || dayChange || at - prevAt > 2 * 60000;
      const tail = !next || next.from !== m.from || dayText(nextAt) !== day || nextAt - at > 2 * 60000;
      const r = {
        m: m, at: at, mine: POV ? m.from === 'them' : m.from === 'me',
        showTime: dayChange || gap, dayChange: dayChange,
        firstInGroup: firstInGroup, tail: tail
      };
      const isNew = fresh && i === part.length - 1 ? ' new' : '';
      /* 小标写真实按键人：from:them 是我用梦角手机发的→标我的昵称；
         from:me 是梦角偷用我手机发的→标梦角昵称（同一个被用账号的另一方） */
      const viaMark = (m, center) => {
        if (!m.viaPhone && !m.fwdVia) return '';
        const realName = m.viaPhone
          ? viaRealName(m, m.from === 'me' ? (a.c.name || '联系人') : (a.c.me || '用户'))
          : (m.fwdVia === 'contact' ? (a.c.name || '联系人') : (a.c.me || '用户'));
        return '<div class="sms-via ' + ((POV ? m.from === 'them' : m.from === 'me') ? 'me' : 'them') +
          (center ? ' center' : '') + '" data-day="' + esc(smsDayKey(m && m.at || 0)) + '">由 ' + esc(realName) + ' 发送</div>';
      };
      /* 已加载区间的第一行带一个时间，翻到顶部也知道这些是哪会儿的 */
      if (r.showTime || i === 0) {
        if (i === 0 && start === 0) html += '<div class="sms-imessage-mark">iMessage</div>';
        html += '<div class="sms-time" data-day="' + esc(smsDayKey(r.at)) + '"' + (r.dayChange ? ' data-day-change="1"' : '') + '>' +
          esc((r.dayChange || i === 0) ? day + ' ' + hm(r.at) : hm(r.at)) + '</div>';
      }
      /* 通话记录：居中一行系统话，不套气泡 */
      if (r.m.kind === 'call') {
        html += '<div class="sms-poke-line sms-call-line' + isNew + '" data-i="' + ai + '">' + esc(r.m.text || '') + '</div>';
        return;
      }
      /* 撤回：居中一行系统话，不套气泡；引用它的消息点开会找不到原消息 */
      if (r.m.recalled) {
        const who = r.mine ? '你' : (POV ? (a.c.me || '用户') : (a.c.name || '联系人'));
        html += '<div class="sms-poke-line sms-recalled' + isNew + '" data-i="' + ai + '">' + esc(who + '撤回了一条消息') + '</div>';
        return;
      }
      /* 拍一拍：居中一行系统话，动作原文按发送时的格式现拼；不套气泡 */
      const legacyPoke = r.m.kind === 'poke' ? null : legacyPokeOf(r.m, legacyPokeCards, renderConf);
      if (r.m.kind === 'poke' || legacyPoke) {
        const pm = r.m.kind === 'poke' ? r.m : legacyPoke;
        const R = window.Y && window.Y.reply;
        let line = '';
        if (R && R.pokeSay) {
          line = R.pokeSay(pm.from, pm.text || '', { me: a.c.me || '用户', peer: a.c.name || '联系人' }, pm.pokeFmt || 'std', pm.pokeTpl || '');
        } else {
          line = (pm.from === 'me' ? (a.c.me || '用户') : (a.c.name || '联系人')) + ' 拍了拍你';
          if (pm.text) line = (pm.from === 'me' ? (a.c.me || '用户') : (a.c.name || '联系人')) + ' ' + pm.text;
        }
        html += '<div class="sms-poke-line' + isNew + '" data-i="' + ai + '">' + esc(line) + '</div>';
        html += viaMark(r.m, true);
        return;
      }
      /* 转发过来的红包 / 转账 / 礼物 / 歌曲等卡片：只展示原信息，不带金额与领取状态 */
      if (r.m.fwdCard) {
        const fcHtml = window.Y && Y.util && Y.util.fwdCardHtml ? Y.util.fwdCardHtml(r.m.fwdCard, r.m.fwd) : '';
        html += msgOpen(r, ai, '', isNew) +
          bubOpen(r, 'sms-bubble sms-fwd-card' + (r.tail ? ' tail' : '')) + fcHtml +
          bubClose(r) + msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 快捷红包 / 转账卡片：点开看详情或拆开 / 收款 */
      if (r.m.kind === 'packet') {
        const pk = r.m.packet && typeof r.m.packet === 'object' ? r.m.packet : {};
        html += msgOpen(r, ai, '', isNew) +
          '<div class="sms-bubrow"><div class="sms-stack">' + reactHtml(r.m) +
            '<button type="button" class="sms-card sms-packet-card' + (pk.opened ? ' opened' : '') + '" data-sms-money="packet" data-i="' + ai + '" aria-label="查看红包">' +
              '<span class="sms-card-ic">福</span>' +
              '<span class="sms-card-main"><b>' + esc(pk.bless || '恭喜发财，大吉大利') + '</b>' +
                '<em>' + esc(smsMoneyText(pk.amount)) + (pk.opened ? ' · 已领取' : ' · 红包') + '</em></span>' +
              '<span class="sms-card-st">' + (pk.opened ? '已领' : '開') + '</span>' +
            '</button>' +
          '</div>' + favStar(r.m) + '</div>' +
        msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      if (r.m.kind === 'transfer') {
        const tf = r.m.transfer && typeof r.m.transfer === 'object' ? r.m.transfer : {};
        html += msgOpen(r, ai, '', isNew) +
          '<div class="sms-bubrow"><div class="sms-stack">' + reactHtml(r.m) +
            '<button type="button" class="sms-card sms-transfer-card' + (tf.accepted ? ' accepted' : '') + '" data-sms-money="transfer" data-i="' + ai + '" aria-label="查看转账">' +
              '<span class="sms-card-ic">¥</span>' +
              '<span class="sms-card-main"><b>' + esc(smsMoneyText(tf.amount)) + '</b>' +
                '<em>' + esc(tf.note || '转账') + '</em></span>' +
              '<span class="sms-card-st">' + (tf.accepted ? '已收款' : '待收款') + '</span>' +
            '</button>' +
          '</div>' + favStar(r.m) + '</div>' +
        msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 礼物 / 音乐 / 问心 / 触碰：和 qchat 同款快捷卡片，落在短信气泡里 */
      if (r.m.kind === 'gift' || r.m.kind === 'music' || r.m.kind === 'wenxin' || r.m.kind === 'touch') {
        html += msgOpen(r, ai, '', isNew) +
          bubOpen(r, 'sms-bubble sms-qcard' + (r.m.kind === 'touch' ? ' sms-touch' : '') + (r.tail ? ' tail' : '')) +
            smsQcardBody(r.m) +
          bubClose(r) + msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 表情包 / 贴纸：带图的按图片显示（跨页转发与旧数据可能存成 kind:'sticker' + src/img），
         纯文字贴纸才落到普通文字消息 */
      const stickerImg = r.m.kind === 'sticker' && !!(r.m.img || r.m.src);
      if (r.m.kind === 'sticker' && !stickerImg) {
        if (!r.m.text) return;
      }
      if (r.m.kind === 'video') {
        const vref = r.m.img || '';
        const pref = r.m.poster || '';
        let pv = '';
        try { pv = (H.photoSrc ? H.photoSrc({ src: pref }) : '') || ''; } catch (e) {}
        if (!pv && pref && window.Y && window.Y.store && window.Y.store.media) {
          try { pv = window.Y.store.media.raw(pref) || ''; } catch (e) {}
        }
        const vdur = Number(r.m.dur) || 0;
        const vdurTxt = vdur > 0 ? Math.floor(vdur / 60) + ':' + ('0' + Math.round(vdur % 60)).slice(-2) : '';
        html += msgOpen(r, ai, 'media', isNew) +
          bubOpen(r, 'sms-bubble sms-video') +
            '<video class="sms-video-el" controls playsinline preload="metadata"' +
              (vref ? ' data-sms-video="' + esc(vref) + '"' : '') +
              (pv ? ' poster="' + esc(pv) + '"' : (pref ? ' data-sms-vposter="' + esc(pref) + '"' : '')) +
            '></video>' +
            (vdurTxt ? '<span class="sms-video-dur">' + esc(vdurTxt) + '</span>' : '') +
          bubClose(r) + msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      if (r.m.kind === 'image' || r.m.kind === 'gif' || stickerImg) {
        const ref = r.m.img || r.m.src || '';
        let src = r.m.kind === 'gif' ? ref : (H.photoSrc ? H.photoSrc({ src: ref }) : ref);
        if (!src && ref && window.Y && window.Y.store && window.Y.store.media) {
          src = window.Y.store.media.raw(ref) || '';
        }
        html += msgOpen(r, ai, 'media', isNew) +
          bubOpen(r, 'sms-bubble sms-media') +
            (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : '<span class="sms-media-ph">图片</span>') +
          bubClose(r) + msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 聊天转过来的语音：保留原生语音条，而不是压成一段文字 */
      if (r.m.kind === 'voice') {
        const dur = String(Math.max(0, Number(r.m.dur) || 4)).padStart(2, '0');
        html += msgOpen(r, ai, '', isNew) +
          bubOpen(r, 'sms-bubble sms-voice' + (r.tail ? ' tail' : ''), r.m.audio ? ' data-sms-voice="' + ai + '" role="button" tabindex="0"' : '') +
            '<span class="sms-voice-ic" aria-hidden="true">▶</span>' +
            '<span class="sms-voice-dur">0:' + dur + '</span>' +
          bubClose(r) + msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 大透明 emoji：不套气泡，整条就是一颗大表情（小气泡 emoji 就是普通文字消息） */
      if (r.m.kind === 'emoji' && r.m.big) {
        html += msgOpen(r, ai, '', isNew) +
          '<div class="sms-bubrow"><div class="sms-stack">' + reactHtml(r.m) +
            '<div class="sms-bigemoji">' + esc(r.m.text) + '</div>' +
          '</div>' + favStar(r.m) + '</div>' +
        msgClose(r) + receiptFor(ai);
        html += viaMark(r.m);
        return;
      }
      /* 文字里认出网址：气泡只留文字（去掉重复的原始网址），下面补一张可点的链接卡；整条只发了网址就只留卡片 */
      const L = window.Y && window.Y.links;
      const url = L ? L.first(r.m.text || '') : '';
      const split = (url && L && L.split) ? L.split(r.m.text || '') : { rest: r.m.text || '' };
      const rest = split.rest;
      const onlyLink = !!(url && !rest);
      if (!onlyLink) {
        const shown = rest || r.m.text || '';
        const V = window.YanioVoiceUI;
        const speak = (V && typeof V.btnHTML === 'function' && (!r.mine || (V.allowMine && V.allowMine())))
          ? V.btnHTML(shown, r.mine, a.c && a.c.id) : '';
        html += msgOpen(r, ai, '', isNew) +
          bubOpen(r, 'sms-bubble' + (r.tail ? ' tail' : '')) +
            esc(shown) + speak +
          bubClose(r) + msgClose(r) + (url ? '' : receiptFor(ai));
      }
      if (url) {
        if (onlyLink) {
          html += msgOpen(r, ai, 'lcard-row', isNew) +
            bubOpen(r, 'sms-bubble lcard-bubble', ' data-fwd="' + esc(url) + '"') +
              L.html(url, { title: r.m.linkTitle || '', desc: r.m.linkDesc || '' }) +
            bubClose(r) + msgClose(r) + receiptFor(ai);
        } else {
          html += '<div class="sms-row lcard-row ' + (r.mine ? 'me' : 'them') + isNew + '" data-i="' + ai + '">' +
            '<div class="sms-bubble lcard-bubble ' + (r.mine ? 'me' : 'them') + '" data-fwd="' + esc(url) + '">' +
              L.html(url, { title: r.m.linkTitle || '', desc: r.m.linkDesc || '' }) +
            '</div>' +
          '</div>' + receiptFor(ai);
        }
      }
      html += viaMark(r.m);
    });
    /* 已读回执跟着最后一条自己发出的消息，不再固定贴在列表最底部 */
    if (POV) html += povDraftsHtml();
    html = html.replace(/data-i="(\d+)"/g, function(_, ix){
      var mm = msgs[Number(ix)];
      return 'data-i="' + ix + '" data-day="' + esc(smsDayKey(mm && mm.at || 0)) + '"';
    });
    const finalHtml = html || ('<div class="sms-empty">' +
      '<span class="sms-empty-ic">' + ENV_IC + '</span>' +
      '<b>还没有短信</b>' +
      '<span>给' + esc(POV ? (a.c.me || '用户') : (a.c.name || '联系人')) + '发第一条短信吧。</span>' +
      '</div>');
    /* 增量更新：只替换发生变化的中段节点（新气泡 / 回执 / 贴纸），前后没变的 DOM 原样保留，
       避免贴一条旧消息时把它下面的图片整段重建，造成滚动位置跳动 */
    const tmp = document.createElement('div');
    tmp.innerHTML = finalHtml;
    const oldNodes = Array.prototype.slice.call(a.log.children);
    const newNodes = Array.prototype.slice.call(tmp.children);
    let same = 0;
    const minLen = Math.min(oldNodes.length, newNodes.length);
    while (same < minLen && oldNodes[same].outerHTML === newNodes[same].outerHTML) same++;
    if (same === oldNodes.length && same === newNodes.length) {
      /* 完全一致：什么都不用动 */
    } else {
      let oldEnd = oldNodes.length, newEnd = newNodes.length;
      while (oldEnd > same && newEnd > same &&
        oldNodes[oldEnd - 1].outerHTML === newNodes[newEnd - 1].outerHTML) {
        oldEnd--; newEnd--;
      }
      const hasSuffix = oldEnd < oldNodes.length;
      if (!same && !hasSuffix) {
        a.log.innerHTML = finalHtml;
      } else {
        for (let ri = oldEnd - 1; ri >= same; ri--) a.log.removeChild(oldNodes[ri]);
        const frag = document.createDocumentFragment();
        for (let ai2 = same; ai2 < newEnd; ai2++) frag.appendChild(newNodes[ai2]);
        a.log.insertBefore(frag, hasSuffix ? oldNodes[oldEnd] : null);
      }
    }
    hydrateSmsQuoteImgs(a.log);
    hydrateSmsVideos(a.log);
    if (toBottom) {
      /* 图片 / GIF 是异步解码的：刚渲染完时高度还没撑开，滚底落在旧高度上。
         记下"我们落下的位置"，图片加载完若用户没动过滚动条就再补一次。 */
      const stick = function () {
        if (!a.log.isConnected) return;
        a.log.scrollTop = a.log.scrollHeight;
        a.stickTop = a.log.scrollTop;
      };
      stick();
      requestAnimationFrame(function () {
        if (a.log.isConnected && toBottom) stick();
      });
      a.stick = true;
      Array.prototype.forEach.call(a.log.querySelectorAll('img'), function (im) {
        if (im.complete || im._smsStick) return;
        im._smsStick = 1;
        im.addEventListener('load', function () {
          if (!a.log.isConnected || !a.stick) return;
          if (Math.abs(a.log.scrollTop - a.stickTop) > 8) return; /* 用户上翻过，不抢视野 */
          stick();
        });
      });
      a.forceBottom = false;
    }
  }

  /* 让三个点的动画接着之前的相位走，而不是每次重建 DOM 都从 0 重播 */
  function applyTypingPhase(el, since) {
    if (!el) return;
    const base = [0, .15, .3];
    const elapsed = Math.max(0, (Date.now() - (Number(since) || Date.now())) / 1000);
    const dots = el.querySelectorAll('i');
    for (let i = 0; i < dots.length; i++) {
      dots[i].style.animationDelay = (base[i] - elapsed).toFixed(3) + 's';
    }
  }

  function syncTyping() {
    const a = active;
    if (!a || !a.typing || !a.typing.isConnected) return;
    const state = a.thread && typingBy[a.thread.id];
    const on = !!state;
    a.typing.hidden = !on;
    if (on) {
      applyTypingPhase(a.typing, state.at);
      if (a.log && a.log.scrollHeight - a.log.scrollTop - a.log.clientHeight < 160) {
        /* 正在往上翻旧短信时不把视野拽到底部 */
        a.log.scrollTop = a.log.scrollHeight;
      }
    }
  }

  function showTyping(thread, on) {
    const id = thread && thread.id;
    if (!id) return 0;
    let token = 0;
    if (on) {
      token = ++typingSeq;
      typingBy[id] = { at: Date.now(), token: token };
    } else if (typingBy[id]) {
      delete typingBy[id];
    }
    if (active && active.thread && active.thread.id === id) syncTyping();
    return token;
  }
  /* 只收起自己那一轮的气泡：期间用户又发了一条并开了新一轮时，别把新气泡也收掉 */
  function hideTyping(thread, token) {
    const id = thread && thread.id;
    if (!id) return;
    const state = typingBy[id];
    if (!state) return;
    if (token && state.token !== token) return;
    delete typingBy[id];
    if (active && active.thread && active.thread.id === id) syncTyping();
  }

  function deliver(t, items, i) {
    t = resolveThread(t);
    if (!t || i >= items.length) {
      /* 回完短信后按偷拿手机概率：偷发一条或去动态点赞 */
      if (t && H && typeof H.maybeStealPhone === 'function') {
        H.maybeStealPhone(t, 'sms', function () {
          if (active) paintActive();
        });
      }
      return;
    }
    let token = 0;
    if (i > 0) token = showTyping(t, true);
    setTimeout(function () {
      if (i > 0) hideTyping(t, token);
      t = resolveThread(t);
      if (!t || !Array.isArray(t.msgs)) return;
      const it = items[i];
      const msg = typeof it === 'string' ? { text: it } : Object.assign({}, it);
      msg.from = 'them';
      msg.at = Date.now();
      t.msgs.push(msg);
      /* 对方回消息时把他的已读回执落到我方此前消息上 */
      if (!POV) {
        for (let k = t.msgs.length - 2; k >= 0; k--) {
          const old = t.msgs[k];
          if (old && old.from === 'me' && !old.readAt) old.readAt = msg.at;
        }
      }
      H.saveFields(['sms']);
      try {
        window.dispatchEvent(new CustomEvent('yanio:contact-message', {
          detail: {
            id: t.id, name: t.name, text: msg.text, at: msg.at,
            from: msg.from || 'them', kind: msg.kind || '', sticker: msg.sticker ? 1 : 0,
            pokeFmt: msg.pokeFmt || '', pokeTpl: msg.pokeTpl || '',
            img: String(msg.img || msg.src || '').trim()
          }
        }));
      } catch (e) {}
      if (active && active.thread && active.thread.id === t.id) active.forceBottom = true;
      paintActive();
      deliver(t, items, i + 1);
    }, i === 0 ? 280 : 650 + Math.random() * 700);
  }

  /* 已读不回（短信同款）：上一轮没回，这一轮必回；按联系人各自记，互不串 */
  const smsLastSilentBy = Object.create(null);
  function replyTo(text, thread) {
    let t = resolveThread(thread || (active && active.thread));
    if (!t) return;
    const C0 = contactsApi();
    const cid = (C0 && C0.contactFromThreadId ? (C0.contactFromThreadId(t.id) || {}).id : '') || contact().id;
    try {
      const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
      if (P && typeof P.can === 'function' && !P.can('reply', 'sms', cid)) return;
    } catch (e) {}
    const conf = cfg('sms', cid);
    /* TA 随机给我的消息贴贴纸（已读不回也照贴，和回不回话无关） */
    if (String(text || '') !== '拍了拍你') {
      try { scheduleAutoReact(t, 'sms', cid, conf); } catch (e) {}
    }
    const rn = conf.rn || { on: true, pct: 0 };
    const silentKey = String(cid || 'ta');
    const silent = rn.on && !smsLastSilentBy[silentKey] && Math.random() * 100 < (rn.pct || 0);
    smsLastSilentBy[silentKey] = silent;
    if (silent) return;
    const poke = !!(conf.poke && conf.poke.on && Math.random() * 100 < Number(conf.poke.pct || 0));
    const pace = (window.Y && window.Y.reply && window.Y.reply.paceFor) ? window.Y.reply.paceFor('sms', conf) : conf.pace;
    let wait = Math.max(700, span(pace.min, pace.max) * 1000);
    if (poke) wait = Math.min(wait, 4200);
    const now = Date.now();
    let due = now + wait;
    const items = [];
    const addItem = function (it) {
      const msg = typeof it === 'string' ? { text: it } : Object.assign({}, it);
      due += items.length === 0 ? 280 : (650 + Math.random() * 700);
      items.push({ id: smsPendingId(), type: 'msg', due: Math.round(due), msg: msg });
    };
    if (poke) addItem(pickPoke(conf, cid));
    else {
      const maxB = Math.max(1, Math.min(5, Number(pace.bubbles) || 3));
      const n = 1 + Math.floor(Math.random() * maxB);
      const lines = [];
      for (let i = 0; i < n; i++) {
        let line = cardFor('sms', cid);
        let guard = 0;
        while (lines.some(function (x) { return cardText(x) === cardText(line); }) && guard++ < 6) line = cardFor('sms', cid);
        lines.push(line);
      }
      lines.forEach(addItem);
    }
    if (!items.length) return;
    items[items.length - 1].afterSteal = true;
    const live = resolveThread(t) || t;
    if (!live) return;
    showTyping(live, true);
    pushThreadPending(live, items);
  }

  /* 短信待发队列：存在 thread.replyPending，面板关闭 / 刷新后仍按原定时间补发 */
  function smsThreadAppOff(t) {
    try {
      const app = (t && (t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0)) ? 'moments' : 'sms';
      return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled(app));
    } catch (e) { return false; }
  }
  function smsPendingId() {
    return 'sr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function pushThreadPending(thread, items) {
    if (POV) return false;
    const t = resolveThread(thread) || thread;
    if (!t || !t.id || !items || !items.length) return false;
    const arr = Array.isArray(t.replyPending) ? t.replyPending.slice() : [];
    items.forEach(function (it) { if (it) arr.push(it); });
    arr.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
    t.replyPending = arr.slice(0, 60);
    H.saveFields(['sms']);
    scheduleSmsBg();
    return true;
  }
  let smsBgTimer = 0;
  function smsPendingDue() {
    if (POV || !H.S || !Array.isArray(H.S.sms)) return 0;
    let due = 0;
    H.S.sms.forEach(function (t) {
      if (!t || isDmThread(t) || !Array.isArray(t.replyPending)) return;
      t.replyPending.forEach(function (p) {
        const d = p && Number(p.due);
        if (d > 0 && (!due || d < due)) due = d;
      });
    });
    return due;
  }
  function scheduleSmsBg(soon) {
    if (POV) return;
    if (smsBgTimer) { clearTimeout(smsBgTimer); smsBgTimer = 0; }
    if (H && typeof H.appInstalled === 'function' && !H.appInstalled('sms')) return;
    const due = smsPendingDue();
    if (!due) return;
    let wait = Math.max(120, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 120);
    smsBgTimer = setTimeout(function () {
      smsBgTimer = 0;
      try { smsBgRun(); } catch (e) {}
    }, wait);
  }
  function applyPendingReact(t, p) {
    if (!t || !Array.isArray(t.msgs) || !p) return;
    const targetAt = Number(p.targetAt) || 0;
    const targetText = String(p.targetText || '');
    let m = null;
    for (let i = t.msgs.length - 1; i >= 0; i--) {
      const x = t.msgs[i];
      if (x && x.from === 'me' && x.kind !== 'poke' &&
          (Number(x.at) || 0) === targetAt && String(x.text || '') === targetText) { m = x; break; }
    }
    if (!m || getReacts(m).length) return;
    const pool = autoReactPool(p.cid || ((contact() || {}).id) || 'ta');
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    const rec = { from: 'them', at: Date.now() };
    if (pick.img) rec.img = pick.img; else rec.emoji = pick.emoji;
    setReacts(m, [rec]);
    H.saveFields(['sms']);
    if (active && active.thread && active.thread.id === t.id) paintActive();
  }
  function smsBgRun() {
    if (POV) return;
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('sms', smsBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleSmsBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    smsBgRunLocked();
  }
  function smsBgRunLocked() {
    if (H && typeof H.appInstalled === 'function' && !H.appInstalled('sms')) return;
    if (!H.S || !Array.isArray(H.S.sms)) return;
    const now = Date.now();
    let any = false;
    H.S.sms.slice().forEach(function (t0) {
      if (!t0 || isDmThread(t0) || !Array.isArray(t0.replyPending) || !t0.replyPending.length) return;
      const due = [];
      const rest = [];
      t0.replyPending.forEach(function (p) {
        if (!p) return;
        if ((Number(p.due) || 0) <= now) due.push(p);
        else rest.push(p);
      });
      if (!due.length) return;
      due.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
      const live = resolveThread(t0) || t0;
      if (rest.length) live.replyPending = rest; else delete live.replyPending;
      any = true;
      due.forEach(function (p) {
        if (p.type === 'react') { applyPendingReact(live, p); return; }
        if (!p.msg || !Array.isArray(live.msgs) || smsThreadAppOff(live)) return;
        const msg = Object.assign({}, p.msg);
        msg.from = 'them';
        msg.at = Math.max(0, Math.min(now, Number(p.due) || now));
        const C0 = contactsApi();
        const tcid = (C0 && C0.contactFromThreadId ? (C0.contactFromThreadId(live.id) || {}).id : '') || contact().id;
        if (p.wxqid && p.wxans) {
          try {
            const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
            if (P && typeof P.can === 'function' && !P.can('reply', 'sms', tcid)) return;
          } catch (e) {}
          let target = null;
          for (let xi = live.msgs.length - 1; xi >= 0; xi--) {
            const mm = live.msgs[xi];
            if (mm && mm.kind === 'wenxin' && mm.wenxin && String(mm.wenxin.id || '') === String(p.wxqid)) { target = mm; break; }
          }
          if (target) {
            target.wenxin.answer = Object.assign({ at: msg.at }, p.wxans);
            target.wenxin.answeredAt = msg.at;
            if (!target.wxcid) target.wxcid = tcid;
            H.saveFields(['sms']);
            try {
              window.dispatchEvent(new CustomEvent('yanio:contact-message', {
                detail: {
                  id: live.id, name: live.name, text: String(p.wxans.text || ''), at: msg.at,
                  from: 'them', kind: 'wenxin', sticker: 0, pokeFmt: '', pokeTpl: '', img: ''
                }
              }));
            } catch (e) {}
            try {
              const W = window.YanioWenxinAnswer;
              const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
              if (W && typeof W.record === 'function' && (!P || typeof P.can !== 'function' || P.can('reply', 'sms', tcid))) W.record(tcid, p.wxwq || (target.wenxin || {}), p.wxans);
            } catch (e) {}
            if (active && active.thread && active.thread.id === live.id) {
              active.forceBottom = true;
              paintActive();
            }
            return;
          }
        }
        live.msgs.push(msg);
        if (!POV) {
          for (let k = live.msgs.length - 2; k >= 0; k--) {
            const old = live.msgs[k];
            if (old && old.from === 'me' && !old.readAt) old.readAt = msg.at;
          }
        }
        H.saveFields(['sms']);
        try {
          window.dispatchEvent(new CustomEvent('yanio:contact-message', {
            detail: {
              id: live.id, name: live.name, text: msg.text, at: msg.at,
              from: msg.from || 'them', kind: msg.kind || '', sticker: msg.sticker ? 1 : 0,
              pokeFmt: msg.pokeFmt || '', pokeTpl: msg.pokeTpl || '',
              img: String(msg.img || msg.src || '').trim()
            }
          }));
        } catch (e) {}
        if (active && active.thread && active.thread.id === live.id) {
          active.forceBottom = true;
          paintActive();
        }
        if (p.afterSteal && H && typeof H.maybeStealPhone === 'function') {
          try { H.maybeStealPhone(live, 'sms', function () { if (active) paintActive(); }); } catch (e) {}
        }
      });
      hideTyping(live);
      if (live.replyPending && live.replyPending.length) showTyping(live, true);
    });
    if (any) H.saveFields(['sms']);
    scheduleSmsBg();
  }

  /* 落一条拍一拍：和聊天同口径（动作原文 + 发送那一刻的格式/模板入库），
     TA 按短信节奏回话。系统话居中一行，不从字卡库取回话内容。 */
  function sendPokeMsg(action, fmt, tpl, t){
    t = resolveThread(t || (active && active.thread));
    if (!t) return;
    const fmts = (window.Y && window.Y.reply && window.Y.reply.POKE_FMTS) || ['std', 'raw', 'subj', 'tpl'];
    const f = fmts.indexOf(fmt) >= 0 ? fmt : 'std';
    const msg = { from: POV ? 'them' : 'me', kind: 'poke', text: String(action || '').trim(), pokeFmt: f, at: Date.now() };
    if (POV) msg.viaPhone = 1;
    if (f === 'tpl' && tpl) msg.pokeTpl = String(tpl).slice(0, 120);
    t.msgs.push(msg);
    H.saveFields(['sms']);
    if (active && active.thread === t) active.forceBottom = true;
    paintActive();
    if (POV) povMaybeCaught();
    if (!POV) {
      markSmsActive(t && t.id ? String(t.id).replace(/^sms-/, '') : contact().id);
      replyTo('拍了拍你', t);
    }
  }

  /* 联系人手机里「未发出的短信」草稿（联系人视角保留旧手机功能） */
  function povDraftsHtml() {
    if (!POV) return '';
    let list = [];
    try { if (window.Y && Y.phoneData && Y.phoneData.drafts) list = Y.phoneData.drafts('sms') || []; } catch (e) {}
    if (!list.length) return '';
    const when = function (ts) {
      try { if (window.Y && Y.util && Y.util.dateLabel) return Y.util.dateLabel(ts); } catch (e) {}
      return hm(ts);
    };
    return '<div class="psms-drafts">' +
      '<div class="psms-drafts-head"><b>未发出的短信</b><em>' + list.length + ' 条</em></div>' +
      list.slice(0, 8).map(function (w) {
        return '<div class="psms-draft">' +
          '<div class="psms-draft-meta"><span>' + esc(w.cat || '草稿') + '</span><time>' + esc(when(w.at)) + '</time></div>' +
          '<p>' + esc(w.text || '') + '</p>' +
        '</div>';
      }).join('') +
    '</div>';
  }

  /* ---------------- 页面 ---------------- */
  function buildSms(el) {
    const c = contact();
    const accApi = contactsApi();
    if (accApi && typeof accApi.accountOn === 'function' && c && c.id && !accApi.accountOn(c.id, 'sms')) {
      el.innerHTML = '<div class="sms-app"><div class="sms-empty" style="margin:auto">' +
        '<span class="sms-empty-ic">' + ENV_IC + '</span>' +
        '<b>还没有开通短信</b>' +
        '<span>「' + esc(c.name || '联系人') + '」没有开启短信账号，去联系人详情里可以随时开启。</span>' +
        '</div></div>';
      return;
    }
    let t = threadOf(c);
    const liveT = function () {
      const cur = resolveThread(t);
      if (cur) {
        t = cur;
        if (active && active.thread && active.thread.id === cur.id) active.thread = cur;
      }
      return t;
    };

    const titleEl = document.getElementById('panel-title');
    const psmsTop = document.querySelector('.psms-top');
    const searchBtnHTML = '<button class="rk-inline-search-btn sms-search-btn" id="sms-search-btn" type="button" aria-label="搜索短信" title="搜索短信"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg></button>';
    const hiddenSearchHTML = '<button class="rk-inline-search-btn sms-search-btn" id="sms-search-btn" type="button" aria-label="搜索短信" hidden></button>';
    const callBtnHTML = POV ? '' :
      '<button class="sms-call-btn" type="button" data-sms-call aria-label="视频通话" title="视频通话"><svg viewBox="0 0 28 24" aria-hidden="true"><rect x="2.5" y="5.5" width="16" height="13" rx="4"/><path d="M18.5 10.2 25 6.6v10.8l-6.5-3.6z"/></svg></button>';
    const canSwitch = !POV && contactList().length > 1;
    const switchBtnHTML = canSwitch
      ? '<button class="sms-contact-switch" type="button" data-sms-switch aria-label="联系人与搜索" title="联系人与搜索"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5 15.5 12 9 18.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
      : '';
    const shownName = POV ? (c.me || '用户') : (c.name || '联系人');
    const avaSrc = contactAvatar(c);
    const navHTML =
      '<span class="sms-nav">' +
        '<span class="sms-nav-ava' + (avaSrc ? ' has-img' : '') + '">' +
          (avaSrc ? '<img src="' + esc(avaSrc) + '" alt="" decoding="async">' : PERSON_IC) +
        '</span>' +
        '<span class="sms-nav-line">' +
          '<span class="sms-nav-name">' + esc(shownName) + '</span>' +
          switchBtnHTML +
        '</span>' +
      '</span>';
    let profileCard = null;
    function closeProfileCard() {
      if (profileCard) { profileCard.remove(); profileCard = null; }
      document.removeEventListener('pointerdown', onProfileDown, true);
      document.removeEventListener('keydown', onProfileKey, true);
    }
    function onProfileDown(e) {
      if (profileCard && !profileCard.contains(e.target)) closeProfileCard();
    }
    function onProfileKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeProfileCard(); }
    }
    function openProfileCard(anchor) {
      closeProfileCard();
      if (sheet && !sheet.hidden) hideEmoji();
      const av = contactAvatar(c);
      const num = c.digits || c.number || '520';
      profileCard = document.createElement('div');
      profileCard.className = 'sms-profile-card';
      profileCard.innerHTML = '<div class="spc-top">' +
          '<span class="spc-ava">' + (av ? '<img src="' + esc(av) + '" alt="">' : PERSON_IC) + '</span>' +
          '<div class="spc-who"><b>' + esc(shownName) + '</b><span>' + esc((POV ? '对方 · ' : '号码 · ') + num) + '</span></div>' +
        '</div>' +
        '<div class="spc-acts">' +
          '<button type="button" data-spc-search>搜索短信</button>' +
          (!POV && H.openApp ? '<button type="button" data-spc-edit>编辑联系人</button>' : '') +
        '</div>';
      document.body.appendChild(profileCard);
      const ar = anchor.getBoundingClientRect();
      const w = profileCard.offsetWidth, h = profileCard.offsetHeight;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, ar.left + ar.width / 2 - w / 2));
      let top = ar.bottom + 8;
      if (top + h > window.innerHeight - 8) top = Math.max(8, ar.top - h - 8);
      profileCard.style.left = left + 'px';
      profileCard.style.top = top + 'px';
      profileCard.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (ev.target.closest('[data-spc-search]')) {
          closeProfileCard();
          const sb = el.querySelector('#sms-search-btn') || document.getElementById('sms-search-btn');
          if (sb) { try { sb.click(); } catch (e) {} }
          return;
        }
        if (ev.target.closest('[data-spc-edit]')) {
          closeProfileCard();
          if (typeof H.openContactsHub === 'function') H.openContactsHub(c.id);
          else if (H.openApp) H.openApp('contacts');
        }
      });
      setTimeout(function () {
        document.addEventListener('pointerdown', onProfileDown, true);
        document.addEventListener('keydown', onProfileKey, true);
      }, 0);
    }
    function bindHeader(root) {
      if (!root) return;
      const swBtn = root.querySelector('[data-sms-switch]');
      if (swBtn) swBtn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        openContactSwitch(swBtn);
      });
      const callBtn = root.querySelector('[data-sms-call]');
      if (callBtn) callBtn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (sheet && !sheet.hidden) hideEmoji();
        if (window.YanioChatCall && typeof window.YanioChatCall.choose === 'function') {
          window.YanioChatCall.choose(callBtn, { app: 'sms', cid: c.id, name: c.name });
        } else if (H.toast) H.toast('通话功能还没准备好');
      });
      const avaBtn = root.querySelector('.sms-nav-ava');
      if (avaBtn) {
        avaBtn.setAttribute('role', 'button');
        avaBtn.setAttribute('tabindex', '0');
        avaBtn.setAttribute('aria-label', '短信装修');
        avaBtn.setAttribute('title', '短信装修');
        avaBtn.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          openDecorSheet();
        });
        avaBtn.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDecorSheet(); }
        });
      }
    }
    if (titleEl) {
      titleEl.innerHTML = navHTML + callBtnHTML;
      bindHeader(titleEl);
    } else if (psmsTop) {
      const oldBtn = psmsTop.querySelector('.sms-search-btn');
      if (oldBtn) oldBtn.remove();
      let navHost = psmsTop.querySelector('.psms-nav');
      if (!navHost) {
        const oldName = psmsTop.querySelector('.sms-nav-name');
        if (oldName) oldName.remove();
        navHost = document.createElement('span');
        navHost.className = 'psms-nav';
        psmsTop.appendChild(navHost);
      }
      navHost.innerHTML = navHTML + callBtnHTML;
      bindHeader(psmsTop);
      psmsTop.insertAdjacentHTML('beforeend', searchBtnHTML);
    }
    function openContactSwitch(anchor) {
      const C = contactsApi();
      if (!C) return;
      /* 当前正在看这位联系人的短信：先收掉 TA 的未读，菜单里只给其他联系人显示未读条数 */
      try {
        if (C.markRead && C.lastSmsAt) {
          const at = Number(C.lastSmsAt(c.id)) || 0;
          if (at > (C.readAt ? Number(C.readAt('sms', c.id)) || 0 : 0)) C.markRead('sms', c.id, at);
        }
      } catch (e) {}
      const items = contactList().map(function (x) {
        let n = 0;
        try { n = C.unreadSms ? Math.max(0, Math.floor(Number(C.unreadSms(x.id)) || 0)) : 0; } catch (e) {}
        return { value: x.id, label: C.name(x.id, 'sms') || x.name || '联系人', badge: n };
      });
      items.push({ value: '__sms_search__', label: '搜索短信' });
      const pick = H.dropPick ? H.dropPick({ anchor: anchor, items: items, current: c.id, className: 'sms-ddp' }) : Promise.resolve(null);
      pick.then(function (id) {
        if (!id) return;
        if (id === '__sms_search__') {
          const sb = el.querySelector('#sms-search-btn') || document.getElementById('sms-search-btn');
          if (sb) { try { sb.click(); } catch (e) {} }
          return;
        }
        if (id === c.id) return;
        /* 只切短信页自己的联系人，不换聊天档案、不带动聊天 / 动态私信 */
        const ok = C.setContextId ? C.setContextId('sms', id) : C.switchTo(id);
        if (!ok) return;
        try { if (C.markRead) C.markRead('sms', id, Date.now()); } catch (e) {}
        if (H.badges && typeof H.badges.refresh === 'function') { try { H.badges.refresh(); } catch (e) {} }
        if (H.pov === 'ta') { if (H.openPanel) { const root = el.closest('.phone-native') || el; H.openPanel('sms', root); } }
        else if (typeof H.openApp === 'function') H.openApp('sms');
      });
    }

    el.innerHTML =
      '<div class="sms-app">' +
        (titleEl ? hiddenSearchHTML : (psmsTop ? '' : searchBtnHTML)) +
        '<div class="sms-log" id="sms-log" aria-live="polite"></div>' +
        '<div class="sms-typing" id="sms-typing" hidden>' +
          '<span class="sms-typing-bubble" role="status" aria-label="正在输入"><i></i><i></i><i></i></span>' +
        '</div>' +
        '<div class="sms-dock">' +
        '<div class="sms-emojis" id="sms-emojis" hidden>' +
          '<header class="se-head">' +
            '<button class="se-mode" type="button" id="se-mode" aria-pressed="true">发送后关闭</button>' +
            '<b>表情</b>' +
            '<button class="se-x" type="button" id="se-close" aria-label="关闭表情">×</button>' +
          '</header>' +
          '<div class="se-body">' +
            '<nav class="se-packs" id="se-packs" aria-label="表情分组"></nav>' +
            '<div class="se-main">' +
              '<div class="se-books" id="se-books" role="tablist" aria-label="字卡来源">' +
                '<button class="se-book" type="button" data-book="preset" role="tab">系统预设字卡</button>' +
                '<button class="se-book" type="button" data-book="added" role="tab">自行添加字卡</button>' +
              '</div>' +
              '<div class="se-title">' +
                '<div class="se-title-row"><b id="se-title"></b><span id="se-count"></span>' +
                  '<button class="se-style" type="button" id="se-style" aria-pressed="false">小气泡</button></div>' +
                '<div class="se-groups" id="se-groups" hidden></div>' +
              '</div>' +
              '<div class="se-grid" id="se-grid"></div>' +
              '<div class="se-gpick" id="se-gpick" hidden>' +
                '<header class="se-gpick-head">' +
                  '<b>选择分组</b>' +
                  '<button type="button" class="se-gpick-x" id="se-gpick-x" aria-label="关闭分组选择">×</button>' +
                '</header>' +
                '<div class="se-gpick-search">' +
                  '<input type="search" class="se-gpick-q" id="se-gpick-q" placeholder="搜索分组名…" autocomplete="off">' +
                '</div>' +
                '<div class="se-gpick-list" id="se-gpick-list"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="se-foot">点一下直接发送</p>' +
        '</div>' +
        '<div class="sms-quote-bar" id="sms-quote-bar" hidden>' +
          '<div class="sms-quote-pill">' +
            '<span class="sms-quote-label" id="sms-quote-label">引用</span>' +
            '<span class="sms-quote-pic" id="sms-quote-pic" hidden><img alt=""></span>' +
            '<span class="sms-quote-text" id="sms-quote-text"></span>' +
            '<button class="sms-quote-x" id="sms-quote-x" type="button" aria-label="取消引用">×</button>' +
          '</div>' +
        '</div>' +
        '<form class="sms-compose" id="sms-form" autocomplete="off">' +
          '<button class="sms-plus" id="sms-plus" type="button" aria-label="更多功能" aria-expanded="false">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>' +
          '</button>' +
          '<input class="sms-input" id="sms-text" type="search" maxlength="200" enterkeyhint="send" placeholder="iMessage" value="' + esc((t && t.xDraft) || '') + '">' +
          '<button class="sms-hold" id="sms-hold" type="button" aria-label="按住说话">按住 说话</button>' +
          '<button class="sms-kb" id="sms-kb" type="button" aria-label="切换键盘">键盘</button>' +
          '<button class="sms-send" type="submit" aria-label="发送" disabled>' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18.5V6.4M6.5 11.8 12 6.3l5.5 5.5"/></svg>' +
          '</button>' +
        '</form>' +
        '<div class="sms-plus-panel" id="sms-plus-panel" hidden>' +
          '<div class="sms-plus-grid" role="group" aria-label="更多功能">' +
            (POV ? SMS_PLUS_ITEMS.filter(function (it) {
              return ['image', 'camera', 'video', 'voice', 'packet', 'transfer', 'poke', 'sticker'].indexOf(it.key) >= 0;
            }) : SMS_PLUS_ITEMS).map(function (it) {
              return '<button type="button" class="sms-plus-item" data-sms-plus="' + it.key + '" aria-label="' + it.label + '">' +
                '<span class="sms-plus-ic">' + it.ic + '</span><em>' + it.label + '</em></button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '</div>' +
        '<input type="file" id="sms-file" accept="image/*" hidden>' +
        '<input type="file" id="sms-video" accept="video/*" hidden>' +
        '<input type="file" id="sms-cam" accept="image/*" capture="environment" hidden>' +
      '</div>';
    /* 绑在每次重建的 .sms-app 上，不绑在常驻的 #panel-body，避免反复打开短信页累积 pointerdown 监听 */
    const smsRoot = el.querySelector('.sms-app');

    const log = $('#sms-log', el);
    /* 顶部栏「滚动收起」：停在最新消息时是大头像大字；上翻看旧消息时收成单行小头像 */
    const panelEl = el.closest('.panel');

    /* ---------------- 短信装修 ---------------- */
    const phoneWrap = el.closest ? el.closest('.phone-sms-native') : null;
    const lookHosts = [];
    [panelEl, phoneWrap, el, smsRoot].forEach(function (h) {
      if (h && lookHosts.indexOf(h) < 0) lookHosts.push(h);
    });
    const SMS_ME_SWATCHES = ['#0a84ff', '#34c759', '#ff375f', '#af52de', '#ff9500', '#1f2937'];
    const SMS_THEM_SWATCHES = ['#e5e5ea', '#ffffff', '#ffe4e1', '#e8f0fe', '#e6f4ea', '#2b2f38'];
    let decorSheet = null;
    let bgPending = '';
    function applySmsLookDom() {
      const L = SMS_LOOK = loadSmsLook();
      const bgSrc = L.bg ? smsQuoteRefSrc(L.bg) : '';
      const q = L.quoteStyle || 'bubble';
      lookHosts.forEach(function (h) {
        h.classList.toggle('sms-has-bg', !!bgSrc);
        h.classList.toggle('sms-no-time', !L.showTime);
        h.classList.toggle('sms-q-bubble', q === 'bubble');
        h.classList.toggle('sms-q-line', q === 'line');
        h.classList.toggle('sms-q-plain', q === 'plain');
        h.classList.toggle('sms-q-nothumb', !L.quoteThumb);
        if (bgSrc) h.style.setProperty('--sms-bg-img', 'url("' + String(bgSrc).replace(/"/g, '%22') + '")');
        else h.style.removeProperty('--sms-bg-img');
        h.style.setProperty('--sms-bg-mask', String(Math.max(0, Math.min(80, Number(L.bgMask) || 0)) / 100));
        if (L.meBg) {
          h.style.setProperty('--sms-me-bg', L.meBg);
          h.style.setProperty('--sms-me-fg', smsLookTextColor(L.meBg));
        } else {
          h.style.removeProperty('--sms-me-bg');
          h.style.removeProperty('--sms-me-fg');
        }
        if (L.themBg) {
          h.style.setProperty('--sms-them-bg', L.themBg);
          h.style.setProperty('--sms-them-fg', smsLookTextColor(L.themBg));
        } else {
          h.style.removeProperty('--sms-them-bg');
          h.style.removeProperty('--sms-them-fg');
        }
      });
      if (L.bg && !bgSrc && String(L.bg).indexOf('mref:') === 0 && bgPending !== L.bg) {
        bgPending = L.bg;
        smsResolveQuoteRef(L.bg, function (src) {
          if (bgPending === L.bg) bgPending = '';
          if (!src || SMS_LOOK.bg !== L.bg) return;
          lookHosts.forEach(function (h) {
            h.classList.add('sms-has-bg');
            h.style.setProperty('--sms-bg-img', 'url("' + String(src).replace(/"/g, '%22') + '")');
          });
          syncDecorPreview();
        });
      }
    }
    smsLookApplier = function (repaint) {
      applySmsLookDom();
      syncDecorSheet();
      if (repaint && active && active.log) {
        const st = active.log.scrollTop;
        paintActive(true);
        if (active.log) active.log.scrollTop = st;
      }
    };
    applySmsLookDom();
    function dropSmsBg(ref) {
      const s = String(ref || '');
      if (s.indexOf('mref:smsbg-') !== 0) return;
      try {
        const M = window.Y && window.Y.store && window.Y.store.media;
        if (M && M.remove) M.remove(M.nameFrom ? M.nameFrom(s) : s.slice(5));
      } catch (e) {}
    }
    function decorSheetHtml() {
      const L = SMS_LOOK;
      const meVal = L.meBg || '#0a84ff';
      const themVal = L.themBg || '#e5e5ea';
      const sw = function (kind, arr, cur) {
        return arr.map(function (c) {
          const on = !!(cur && cur.toLowerCase() === c.toLowerCase());
          return '<button type="button" class="sms-decor-swatch' + (on ? ' on' : '') + '" data-decor-swatch="' + kind + '" data-color="' + c + '" style="--c:' + c + '" aria-label="' + (kind === 'me' ? '我的气泡' : '对方气泡') + ' ' + c + '"></button>';
        }).join('');
      };
      const qseg = [['bubble', '气泡'], ['line', '竖线'], ['plain', '极简']].map(function (x) {
        return '<button type="button"' + (L.quoteStyle === x[0] ? ' class="on"' : '') + ' data-decor-quote-style="' + x[0] + '">' + x[1] + '</button>';
      }).join('');
      const swbtn = function (key, label, on, hint) {
        return '<button type="button" class="sms-decor-toggle' + (on ? ' on' : '') + '" data-decor-toggle="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<span>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span><i></i></button>';
      };
      return '<div class="sms-decor-sheet" role="dialog" aria-modal="true" aria-label="短信装修">' +
        '<header class="sms-decor-head"><div><b>短信装修</b><span>背景 · 气泡 · 引用 · 时间轴</span></div>' +
          '<button type="button" class="sms-decor-x" data-decor-close aria-label="关闭装修">×</button></header>' +
        '<div class="sms-decor-body">' +
          '<section class="sms-decor-sec">' +
            '<h5>01 聊天背景</h5>' +
            '<div class="sms-decor-bg-prev" data-decor-bg-prev>' + (L.bg ? '' : '<span>还没有背景图</span>') + '</div>' +
            '<div class="sms-decor-bg-acts">' +
              '<label class="sms-decor-btn">上传背景图<input type="file" accept="image/*" data-decor-bg-file class="x-file-off" tabindex="-1" aria-hidden="true"></label>' +
              '<button type="button" class="sms-decor-btn soft" data-decor-bg-clear' + (L.bg ? '' : ' disabled') + '>移除背景</button>' +
            '</div>' +
            '<label class="sms-decor-range"><span>背景遮罩</span>' +
              '<input type="range" min="0" max="80" step="4" value="' + L.bgMask + '" data-decor-mask aria-label="背景遮罩">' +
              '<em data-decor-mask-val>' + L.bgMask + '%</em></label>' +
          '</section>' +
          '<section class="sms-decor-sec">' +
            '<h5>02 气泡颜色</h5>' +
            '<div class="sms-decor-color-row"><span class="sms-decor-lab">我的气泡</span>' +
              '<input type="color" value="' + meVal + '" data-decor-color="me" aria-label="我的气泡颜色">' +
              '<button type="button" class="sms-decor-mini' + (L.meBg ? '' : ' on') + '" data-decor-color-clear="me">默认</button></div>' +
            '<div class="sms-decor-swatches">' + sw('me', SMS_ME_SWATCHES, L.meBg) + '</div>' +
            '<div class="sms-decor-color-row"><span class="sms-decor-lab">对方气泡</span>' +
              '<input type="color" value="' + themVal + '" data-decor-color="them" aria-label="对方气泡颜色">' +
              '<button type="button" class="sms-decor-mini' + (L.themBg ? '' : ' on') + '" data-decor-color-clear="them">默认</button></div>' +
            '<div class="sms-decor-swatches">' + sw('them', SMS_THEM_SWATCHES, L.themBg) + '</div>' +
          '</section>' +
          '<section class="sms-decor-sec">' +
            '<h5>03 引用格式</h5>' +
            '<div class="sms-decor-seg" role="group" aria-label="引用样式">' + qseg + '</div>' +
            swbtn('quoteLabel', '显示引用署名', L.quoteLabel, '在引用块上方显示「引用 你 / 联系人」') +
            swbtn('quoteThumb', '显示引用缩略图', L.quoteThumb, '引用图片 / 表情包时带上小缩略图') +
          '</section>' +
          '<section class="sms-decor-sec">' +
            '<h5>04 时间轴</h5>' +
            swbtn('showTime', '显示时间与日期分隔', L.showTime, '关闭后只保留消息气泡') +
          '</section>' +
        '</div>' +
        '<footer class="sms-decor-foot">' +
          '<button type="button" class="sms-decor-btn soft" data-decor-reset>恢复默认</button>' +
          '<button type="button" class="sms-decor-btn primary" data-decor-done>完成</button>' +
        '</footer>' +
      '</div>';
    }
    function syncDecorPreview() {
      if (!decorSheet) return;
      const L = SMS_LOOK;
      const prev = decorSheet.querySelector('[data-decor-bg-prev]');
      if (!prev) return;
      const src = L.bg ? smsQuoteRefSrc(L.bg) : '';
      if (src) {
        const a = Math.min(0.55, (Number(L.bgMask) || 0) / 180);
        prev.style.backgroundImage = 'linear-gradient(rgba(0,0,0,' + a + '),rgba(0,0,0,' + a + ')),url("' + String(src).replace(/"/g, '%22') + '")';
        prev.textContent = '';
      } else {
        prev.style.backgroundImage = '';
        prev.innerHTML = L.bg ? '<span>正在载入背景…</span>' : '<span>还没有背景图</span>';
      }
    }
    function syncDecorSheet() {
      if (!decorSheet) return;
      const L = SMS_LOOK;
      Array.prototype.forEach.call(decorSheet.querySelectorAll('[data-decor-quote-style]'), function (b) {
        b.classList.toggle('on', b.dataset.decorQuoteStyle === L.quoteStyle);
      });
      Array.prototype.forEach.call(decorSheet.querySelectorAll('[data-decor-toggle]'), function (b) {
        const on = !!L[b.dataset.decorToggle];
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      ['me', 'them'].forEach(function (kind) {
        const stored = kind === 'me' ? L.meBg : L.themBg;
        const val = stored || (kind === 'me' ? '#0a84ff' : '#e5e5ea');
        const inp = decorSheet.querySelector('[data-decor-color="' + kind + '"]');
        if (inp && String(inp.value).toLowerCase() !== String(val).toLowerCase()) inp.value = val;
        Array.prototype.forEach.call(decorSheet.querySelectorAll('[data-decor-swatch="' + kind + '"]'), function (b) {
          b.classList.toggle('on', !!(stored && stored.toLowerCase() === String(b.dataset.color).toLowerCase()));
        });
        const clr = decorSheet.querySelector('[data-decor-color-clear="' + kind + '"]');
        if (clr) clr.classList.toggle('on', !stored);
      });
      const mask = decorSheet.querySelector('[data-decor-mask]');
      if (mask && Number(mask.value) !== Number(L.bgMask)) mask.value = L.bgMask;
      const mv = decorSheet.querySelector('[data-decor-mask-val]');
      if (mv) mv.textContent = L.bgMask + '%';
      const bgClear = decorSheet.querySelector('[data-decor-bg-clear]');
      if (bgClear) bgClear.disabled = !L.bg;
      syncDecorPreview();
    }
    function handleDecorBgFile(file) {
      if (!file) return;
      if (!(/^image\//i.test(file.type || '') || /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(file.name || ''))) {
        if (H.toast) H.toast('请选择一张图片');
        return;
      }
      if (file.size > 14 * 1024 * 1024) {
        if (H.toast) H.toast('图片太大，换一张 14MB 以内的');
        return;
      }
      if (H.toast) H.toast('正在处理背景…');
      Promise.resolve().then(function () {
        const U = window.Y && window.Y.util;
        if (U && U.compressImage) return U.compressImage(file, 1500, 0.84);
        return new Promise(function (resolve) {
          const r = new FileReader();
          r.onload = function () { resolve(String(r.result || '')); };
          r.onerror = function () { resolve(''); };
          r.readAsDataURL(file);
        });
      }).then(function (data) {
        if (!data) return '';
        const media = window.Y && window.Y.store && window.Y.store.media;
        if (media && media.put) return media.put('smsbg-' + Date.now(), data, true);
        return data;
      }).then(function (ref) {
        if (!ref) { if (H.toast) H.toast('这张图读不出来'); return; }
        const old = SMS_LOOK.bg;
        saveSmsLook({ bg: ref });
        if (old && old !== ref) dropSmsBg(old);
        if (H.toast) H.toast('短信背景已更换');
      }).catch(function () {
        if (H.toast) H.toast('背景图没有换成功，再试一次');
      });
    }
    function onDecorKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeDecorSheet(); }
    }
    function closeDecorSheet() {
      if (decorSheet) { decorSheet.remove(); decorSheet = null; }
      document.removeEventListener('keydown', onDecorKey, true);
    }
    function openDecorSheet() {
      closeDecorSheet();
      SMS_LOOK = loadSmsLook();
      decorSheet = document.createElement('div');
      decorSheet.className = 'sms-decor-mask';
      decorSheet.innerHTML = decorSheetHtml();
      (panelEl || phoneWrap || el).appendChild(decorSheet);
      decorSheet.addEventListener('click', function (ev) {
        const t = ev.target;
        if (t === decorSheet || t.closest('[data-decor-close]') || t.closest('[data-decor-done]')) {
          ev.preventDefault();
          closeDecorSheet();
          return;
        }
        const sw = t.closest('[data-decor-swatch]');
        if (sw) {
          const isThem = sw.dataset.decorSwatch === 'them';
          saveSmsLook(isThem ? { themBg: sw.dataset.color } : { meBg: sw.dataset.color });
          return;
        }
        const clearC = t.closest('[data-decor-color-clear]');
        if (clearC) {
          saveSmsLook(clearC.dataset.decorColorClear === 'them' ? { themBg: '' } : { meBg: '' });
          return;
        }
        const qbtn = t.closest('[data-decor-quote-style]');
        if (qbtn) { saveSmsLook({ quoteStyle: qbtn.dataset.decorQuoteStyle }); return; }
        const tg = t.closest('[data-decor-toggle]');
        if (tg) {
          const key = tg.dataset.decorToggle;
          const next = {};
          next[key] = !SMS_LOOK[key];
          saveSmsLook(next, key === 'quoteLabel' || key === 'quoteThumb');
          return;
        }
        if (t.closest('[data-decor-bg-clear]')) {
          const old = SMS_LOOK.bg;
          if (!old) return;
          saveSmsLook({ bg: '' });
          dropSmsBg(old);
          if (H.toast) H.toast('已移除短信背景');
          return;
        }
        if (t.closest('[data-decor-reset]')) {
          const old = SMS_LOOK.bg;
          saveSmsLook({ bg: '', bgMask: 24, meBg: '', themBg: '', quoteStyle: 'bubble', quoteLabel: false, quoteThumb: true, showTime: true }, true);
          if (old) dropSmsBg(old);
          if (H.toast) H.toast('短信装修已恢复默认');
          return;
        }
      });
      decorSheet.addEventListener('input', function (ev) {
        const t = ev.target;
        if (!t || !t.matches) return;
        if (t.matches('[data-decor-color]')) {
          const val = String(t.value || '').toLowerCase();
          if (!/^#[0-9a-f]{6}$/.test(val)) return;
          saveSmsLook(t.dataset.decorColor === 'them' ? { themBg: val } : { meBg: val });
          return;
        }
        if (t.matches('[data-decor-mask]')) {
          saveSmsLook({ bgMask: Number(t.value) || 0 });
        }
      });
      decorSheet.addEventListener('change', function (ev) {
        const t = ev.target;
        if (t && t.matches && t.matches('[data-decor-bg-file]')) {
          const f = (t.files || [])[0];
          t.value = '';
          if (f) handleDecorBgFile(f);
        }
      });
      document.addEventListener('keydown', onDecorKey, true);
      syncDecorSheet();
    }
    smsDecorCloser = closeDecorSheet;
    let headMini = false;
    function setHeadMini() {
      /* 顶栏固定大号尺寸，不再随滚动收缩（避免滑动时高度一直变化） */
      headMini = false;
      if (panelEl) panelEl.classList.remove('sms-head-mini');
      if (psmsTop) psmsTop.classList.remove('sms-head-mini');
    }
    function syncHeadMini() { setHeadMini(); }
    /* 定位到指定下标的原消息并高亮 */
    function jumpToMessageIndex(hit) {
      if (!active || typeof hit !== 'number' || hit < 0) return;
      const a = active;
      let guard = 0;
      while (hit < a.from && a.from > 0 && guard++ < 60) loadOlderSms(a);
      const row = a.log && a.log.querySelector('.sms-row[data-i="' + hit + '"]');
      if (!row) {
        if (H.toast) H.toast('原消息在更早的地方，上滑加载后再试');
        return;
      }
      if (row.hidden) {
        const dk = row.getAttribute('data-day');
        const head = dk ? a.log.querySelector('[data-day-change][data-day="' + dk + '"]') : null;
        if (head) head.click();
      }
      try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { row.scrollIntoView(); } catch (e2) {} }
      row.classList.add('sms-quote-hit');
      setTimeout(function () { try { row.classList.remove('sms-quote-hit'); } catch (e) {} }, 1600);
    }
    function jumpToQuoted(rm) {
      if (!rm || !rm.quote || !active || !Array.isArray(active.msgs)) return;
      const hit = findQuoteTargetIndex(rm, active.msgs);
      if (hit < 0) { if (H.toast) H.toast('没有找到引用的原消息'); return; }
      jumpToMessageIndex(hit);
    }
    if (panelEl) panelEl.classList.remove('sms-head-mini');
    if (psmsTop) psmsTop.classList.remove('sms-head-mini');
    const typing = $('#sms-typing', el);
    const form = $('#sms-form', el);
    const input = $('#sms-text', el);
    let smsDraftTimer = 0;
    if (input) {
      input.addEventListener('input', function () {
        const cur = resolveThread(active && active.thread ? active.thread : t) || t;
        if (!cur) return;
        cur.xDraft = input.value;
        if (smsDraftTimer) clearTimeout(smsDraftTimer);
        smsDraftTimer = setTimeout(function () { smsDraftTimer = 0; try { H.saveFields(['sms']); } catch (e) {} }, 500);
      });
    }
    const voiceHold = $('#sms-hold', el);
    const voiceKb = $('#sms-kb', el);
    const send = form.querySelector('.sms-send');
    const sheet = $('#sms-emojis', el);
    const packsEl = $('#se-packs', el);
    const gridEl = $('#se-grid', el);
    const seTitle = $('#se-title', el);
    const seCount = $('#se-count', el);
    const seGroups = $('#se-groups', el);
    const seGpick = $('#se-gpick', el);
    const seGpickList = $('#se-gpick-list', el);
    const seGpickQ = $('#se-gpick-q', el);
    const seMode = $('#se-mode', el);
    const seStyle = $('#se-style', el);
    const seBooks = $('#se-books', el);
    const plus = $('#sms-plus', el);
    const plusPanel = $('#sms-plus-panel', el);
    const fileInp = $('#sms-file', el);
    const camInp = $('#sms-cam', el);
    const quoteBar = $('#sms-quote-bar', el);
    const quoteLabel = $('#sms-quote-label', el);
    const quotePic = $('#sms-quote-pic', el);
    const quotePicImg = quotePic ? quotePic.querySelector('img') : null;
    const quoteText = $('#sms-quote-text', el);
    const quoteX = $('#sms-quote-x', el);
    let pendingQuote = null;
    function setQuote(m){
      if(!m) return;
      const txt = smsMsgText(m);
      const media = smsQuoteMedia(m);
      if(!txt && !media){ if(H.toast) H.toast('这条没有可引用的文字'); return; }
      pendingQuote = { from: m.from, viaPhone: !!m.viaPhone, fwdVia: m.fwdVia || '', text: txt.slice(0, 90) };
      if(media){ pendingQuote.kind = 'image'; pendingQuote.img = media.img; if(media.sticker) pendingQuote.sticker = 1; }
      let who;
      if(pendingQuote.viaPhone || pendingQuote.fwdVia){
        const real = pendingQuote.viaPhone
          ? viaRealName(m, pendingQuote.from === 'me' ? (c.name || '联系人') : (c.me || '用户'))
          : (pendingQuote.fwdVia === 'contact' ? (c.name || '联系人') : (c.me || '用户'));
        who = real;
        if(quoteLabel){
          quoteLabel.textContent = '引用 ' + real;
          const badge = document.createElement('i');
          badge.className = 'via-mark qb-via';
          badge.appendChild(document.createTextNode('由 '));
          const b = document.createElement('b');
          b.textContent = real;
          badge.appendChild(b);
          badge.appendChild(document.createTextNode(' 发送'));
          quoteLabel.appendChild(badge);
        }
      } else {
        const mine = POV ? m.from === 'them' : m.from === 'me';
        who = mine ? '你' : (POV ? (c.me || '用户') : (c.name || '联系人'));
        if(quoteLabel) quoteLabel.textContent = '引用 ' + who;
      }
      if(quoteText) quoteText.textContent = pendingQuote.text || '';
      if(quotePic && quotePicImg){
        const src = media ? smsQuoteRefSrc(media.img) : '';
        if(media && media.img){
          quotePic.classList.toggle('sticker', !!media.sticker);
          quotePicImg.alt = media.sticker ? '表情包' : '图片';
          if(src){
            quotePicImg.src = src;
            quotePic.hidden = false;
          } else {
            quotePic.hidden = true;
            quotePicImg.removeAttribute('src');
            const qImg = media.img;
            smsResolveQuoteRef(qImg, function(v){
              if(!v || !pendingQuote || pendingQuote.img !== qImg) return;
              quotePicImg.src = v;
              quotePic.hidden = false;
            });
          }
        } else {
          quotePic.hidden = true;
          quotePic.classList.remove('sticker');
          quotePicImg.removeAttribute('src');
        }
      }
      if(quoteBar) quoteBar.hidden = false;
      if(input) input.focus();
    }
    function clearQuote(){
      pendingQuote = null;
      if(quoteBar) quoteBar.hidden = true;
      if(quoteText) quoteText.textContent = '';
      if(quotePic) quotePic.hidden = true;
      if(quotePicImg) quotePicImg.removeAttribute('src');
    }
    if(quoteX) quoteX.addEventListener('click', clearQuote);
    let emojiCats = [];
    let emojiFlat = [];
    let emojiActive = 0;
    let emojiGroup = 'all';
    let emojiBook = 'preset';
    let emojiAutoClose = true;
    let emojiBig = false;
    /* 大表情库分块挂载 + 图片进视口才取（上千张时不再一次读爆 IndexedDB） */
    const EMOJI_CHUNK = 72;
    let emojiEntries = [];
    let emojiRenderPos = 0;
    let emojiGridIO = null;

    function readEmojiAutoClose() {
      try {
        const st = window.Y && window.Y.store;
        const p = st && st.prefs ? (st.prefs() || {}) : {};
        return p.stkAutoClose !== false && p.stkAutoClose !== 0;
      } catch (e) { return true; }
    }
    function saveEmojiAutoClose(on) {
      try {
        const st = window.Y && window.Y.store;
        if (!st || !st.savePrefs) return;
        const p = st.prefs() || {};
        p.stkAutoClose = on ? 1 : 0;
        st.savePrefs(p);
      } catch (e) {}
    }
    function updateEmojiMode() {
      if (!seMode) return;
      seMode.textContent = emojiAutoClose ? '发送后关闭' : '发送后保持';
      seMode.classList.toggle('on', emojiAutoClose);
      seMode.setAttribute('aria-pressed', emojiAutoClose ? 'true' : 'false');
      seMode.setAttribute('aria-label', emojiAutoClose
        ? '发送后自动关闭面板，点击切换为保持打开'
        : '发送后保持面板打开手动关闭，点击切换为自动关闭');
      seMode.title = emojiAutoClose ? '发送后关闭面板（点击切换为保持打开）' : '发送后保持面板打开（点击切换为自动关闭）';
    }

    /* 发送样式偏好（小气泡 / 大透明 emoji）：和聊天页共用 yanio.prefs.v1 的 emojiBig */
    function readEmojiBig() {
      try {
        const st = window.Y && window.Y.store;
        const p = st && st.prefs ? (st.prefs() || {}) : {};
        return !!p.emojiBig;
      } catch (e) { return false; }
    }
    function saveEmojiBig(on) {
      try {
        const st = window.Y && window.Y.store;
        if (!st || !st.savePrefs) return;
        const p = st.prefs() || {};
        if (on) p.emojiBig = 1;
        else delete p.emojiBig;
        st.savePrefs(p);
      } catch (e) {}
    }
    /* 表情面板上次停留的位置：三端共用 yanio.stk.v1（不挤占 prefs，互不覆盖）
       字段：字卡来源 book / 分类 cat / 分组 group / 分组卡片指纹 groupKeys / 网格滚动 scroll */
    const STK_POS_KEY = 'yanio.stk.v1';
    let emojiPosTimer = 0;
    /* 每个「字卡来源 + 分类」各自记住上次的分组与滚动，切回来仍在原 tag */
    let emojiPosCats = {};
    function emojiCatPosKey(book, catKey) {
      return (book === 'added' ? 'added' : 'preset') + ':' + String(catKey || '');
    }
    function readEmojiSaveCats(saved) {
      return (saved && saved.cats && typeof saved.cats === 'object' && !Array.isArray(saved.cats)) ? saved.cats : {};
    }
    /* 本地存储不可用时（禁用 / 无痕 / 配额满）用本次会话内存兜底，至少面板重开不丢位置 */
    let emojiPosMem = null, emojiPosMemDirty = false, emojiPosWarned = false;
    function warnEmojiPosFail() {
      if (emojiPosWarned) return;
      emojiPosWarned = true;
      try {
        if (window.Y && Y.util && Y.util.saveFail) Y.util.saveFail('本地存储不可用，表情面板位置只在本次打开内记住');
        else console.warn('[yanio] 本地存储不可用，表情面板位置只在本次打开内记住');
      } catch (e) {}
    }
    function readEmojiPos() {
      if (!emojiPosMemDirty || !emojiPosMem) {
        try {
          const raw = localStorage.getItem(STK_POS_KEY);
          if (raw) {
            const d = JSON.parse(raw);
            if (d && typeof d === 'object') { emojiPosMem = d; emojiPosMemDirty = false; return d; }
          }
        } catch (e) {}
      }
      if (emojiPosMem) return emojiPosMem;
      /* 旧版曾记在 prefs.stkPos，读到就顺手沿用 */
      try {
        const st = window.Y && window.Y.store;
        const legacy = st && st.prefs ? ((st.prefs() || {}).stkPos) : null;
        if (legacy && typeof legacy === 'object') {
          if (legacy.book || legacy.cat || legacy.group) return legacy;
          const pick = legacy.sms || legacy.chat || legacy.dm;
          if (pick && typeof pick === 'object') return pick;
        }
      } catch (e) {}
      return {};
    }
    function emojiItemSig(it) {
      return String((it && it.src) || '') + '|' + String((it && it.text) || '');
    }
    function emojiCurrentGroupKeys() {
      const cat = emojiCats[emojiActive];
      const groups = emojiGroupsOf(cat);
      if (!cat || emojiGroup === 'all') return [];
      const g = groups.filter(function (x) { return x.name === emojiGroup; })[0];
      return g ? g.items.slice(0, 20).map(emojiItemSig) : [];
    }
    /* 分组改名后按组内卡片指纹找回；真删掉了才回退「全部」 */
    function resolveEmojiGroup(groups, saved) {
      const want = saved && saved.group ? String(saved.group) : 'all';
      if (want === 'all') return { name: 'all', ok: true };
      if (groups.some(function (g) { return g.name === want; })) return { name: want, ok: true };
      const sig = saved && Array.isArray(saved.groupKeys) ? saved.groupKeys : [];
      if (sig.length) {
        let best = '', bestHit = 0;
        groups.forEach(function (g) {
          const keys = {};
          g.items.forEach(function (it) { keys[emojiItemSig(it)] = 1; });
          let hit = 0;
          sig.forEach(function (k) { if (keys[k]) hit++; });
          if (hit > bestHit) { bestHit = hit; best = g.name; }
        });
        if (best && bestHit > 0) return { name: best, ok: true };
      }
      return { name: 'all', ok: false };
    }
    function saveEmojiPos() {
      const cat = emojiCats[emojiActive];
      const cur = {
        group: emojiGroup,
        groupKeys: emojiCurrentGroupKeys(),
        scroll: gridEl ? Math.max(0, Math.round(gridEl.scrollTop || 0)) : 0
      };
      if (cat) emojiPosCats[emojiCatPosKey(emojiBook, cat.key)] = cur;
      const state = {
        book: emojiBook,
        cat: (cat && cat.key) || '',
        group: cur.group,
        groupKeys: cur.groupKeys,
        scroll: cur.scroll,
        cats: emojiPosCats
      };
      emojiPosMem = state;
      try {
        localStorage.setItem(STK_POS_KEY, JSON.stringify(state));
        emojiPosMemDirty = false;
      } catch (e) {
        emojiPosMemDirty = true;
        warnEmojiPosFail();
      }
    }
    function scheduleSaveEmojiPos() {
      clearTimeout(emojiPosTimer);
      emojiPosTimer = setTimeout(function () { emojiPosTimer = 0; saveEmojiPos(); }, 140);
    }
    function emojiImgLoad(img) {
      if (!img || img.dataset.loading === '1') return;
      img.dataset.loading = '1';
      const ref = img.dataset.ref;
      if (!ref) return;
      const fast = emojiSrc(ref);
      if (fast) { img.src = fast; img.removeAttribute('data-ref'); return; }
      const m = window.Y && window.Y.store && window.Y.store.media;
      if (!m || !m.getRaw) return;
      let name = ref;
      try { name = m.nameFrom ? m.nameFrom(ref) : String(ref).replace(/^mref:/, ''); } catch (e) {}
      m.getRaw(name).then(function (v) {
        if (v && img.isConnected) { img.src = v; img.removeAttribute('data-ref'); }
      }, function () {});
    }
    function watchEmojiImgs(imgs) {
      if (!imgs || !imgs.length) return;
      if (typeof IntersectionObserver === 'undefined') {
        Array.prototype.forEach.call(imgs, emojiImgLoad);
        return;
      }
      if (!emojiGridIO) {
        emojiGridIO = new IntersectionObserver(function (list) {
          list.forEach(function (en) {
            if (!en.isIntersecting) return;
            emojiGridIO.unobserve(en.target);
            emojiImgLoad(en.target);
          });
        }, { root: gridEl, rootMargin: '240px 0px' });
      }
      Array.prototype.forEach.call(imgs, function (img) {
        if (img && img.getAttribute('data-ref')) emojiGridIO.observe(img);
      });
    }
    function resetEmojiGridIO() {
      if (emojiGridIO) { try { emojiGridIO.disconnect(); } catch (e) {} emojiGridIO = null; }
    }
    function appendEmojiChunk() {
      if (!gridEl || emojiRenderPos >= emojiEntries.length) return;
      const end = Math.min(emojiEntries.length, emojiRenderPos + EMOJI_CHUNK);
      let html = '';
      for (let k = emojiRenderPos; k < end; k++) {
        const e = emojiEntries[k];
        if (e.title) {
          html += '<div class="se-gtitle"><b>' + esc(e.name) + '</b><span>' + e.count + '</span></div>';
          continue;
        }
        const it = e.it, i = e.i;
        let inner = '';
        if (it.src) {
          const ref = String(it.src);
          inner = /^mref:/.test(ref)
            ? '<img data-ref="' + esc(ref) + '" alt="" loading="lazy">'
            : '<img src="' + esc(ref) + '" alt="" loading="lazy">';
        } else {
          const txt = String(it.text || '');
          const cls = it.kind === 'text' ? ' kao' : (txt.length > 2 && !/^\p{Extended_Pictographic}/u.test(txt) ? ' small' : '');
          inner = '<span class="se-txt' + cls + '">' + esc(txt) + '</span>';
        }
        html += '<button type="button" class="se-item" data-i="' + i + '" aria-label="发送表情">' + inner + '</button>';
      }
      emojiRenderPos = end;
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const imgs = tmp.querySelectorAll('img[data-ref]');
      while (tmp.firstChild) gridEl.appendChild(tmp.firstChild);
      watchEmojiImgs(imgs);
      if (gridEl.clientHeight > 0 && gridEl.scrollHeight <= gridEl.clientHeight + 40 && emojiRenderPos < emojiEntries.length) appendEmojiChunk();
    }
    function maybeEmojiMore() {
      if (!gridEl || !gridEl.clientHeight || emojiRenderPos >= emojiEntries.length) return;
      if (gridEl.scrollHeight - gridEl.scrollTop - gridEl.clientHeight < 520) appendEmojiChunk();
    }
    function ensureEmojiRenderedTo(y) {
      if (!gridEl || !gridEl.clientHeight) return;
      let guard = 0;
      while (gridEl.scrollHeight < y + gridEl.clientHeight && emojiRenderPos < emojiEntries.length && guard++ < 80) appendEmojiChunk();
    }
    function restoreEmojiScroll(v) {
      if (!gridEl || !(v > 0)) return;
      ensureEmojiRenderedTo(v);
      gridEl.scrollTop = v;
      requestAnimationFrame(function () {
        if (!gridEl) return;
        ensureEmojiRenderedTo(v);
        gridEl.scrollTop = v;
      });
    }
    /* 切到某分类后，按该分类上次记住的 tag 恢复分组；没有记录就回「全部」 */
    function restoreEmojiCatPos(cat) {
      if (!cat) { emojiGroup = 'all'; return null; }
      const entry = emojiPosCats[emojiCatPosKey(emojiBook, cat.key)];
      if (!entry || typeof entry !== 'object') { emojiGroup = 'all'; return null; }
      const gr = resolveEmojiGroup(emojiGroupsOf(cat), entry);
      emojiGroup = gr.name;
      return gr.ok ? entry : null;
    }
    function updateEmojiStyle() {
      if (!seStyle) return;
      seStyle.textContent = emojiBig ? '大表情' : '小气泡';
      seStyle.classList.toggle('on', emojiBig);
      seStyle.setAttribute('aria-pressed', emojiBig ? 'true' : 'false');
      seStyle.setAttribute('aria-label', emojiBig
        ? '发送样式：大透明表情，点击切换为小气泡'
        : '发送样式：小气泡，点击切换为大透明表情');
      seStyle.title = emojiBig ? '当前：大透明表情（点击切回小气泡）' : '当前：小气泡（点击切换大透明表情）';
    }

    function syncSend() { send.disabled = !input.value.trim(); }

    /* 和聊天页「表情」同源：四类分类 + 字卡库导入的表情包/emoji/颜文字/图片 */
    function buildEmojiCats() {
      const cats = EMOJI_CATS.map(function (c) {
        return { key: c.key, name: c.name, kind: c.kind, groups: [], count: 0 };
      });
      const byKey = {};
      cats.forEach(function (c) { byKey[c.key] = c; });

      const seenGroups = {};
      function add(cat, group, item) {
        if (!cat || !item || (!item.text && !item.src)) return;
        const name = String(group || '').trim() || '未分组';
        let bag = null;
        for (let i = 0; i < cat.groups.length; i++) {
          if (cat.groups[i].name === name) { bag = cat.groups[i]; break; }
        }
        if (!bag) { bag = { name: name, items: [] }; cat.groups.push(bag); }
        const key = (item.src || '') + '|' + (item.text || '');
        const sk = cat.key + '\n' + name;
        const seen = seenGroups[sk] || (seenGroups[sk] = new Set());
        if (seen.has(key)) return;
        seen.add(key);
        bag.items.push(item);
        cat.count++;
      }

      const c = contact();
      const M = window.Y && window.Y.materials;
      if (M && M.pool) {
        try { if (M.invalidate) M.invalidate(); } catch (e) {}
        EMOJI_CATS.forEach(function (cat) {
          let cards = [];
          try { cards = M.pool(c.id, cat.path, emojiBook) || []; } catch (e) { cards = []; }
          cards.forEach(function (card) {
            if (!card) return;
            const text = String(card.text || card.title || card.name || '').trim();
            const src = String(card.src || '').trim();
            if (!text && !src) return;
            add(byKey[cat.key], card.group, {
              kind: src ? 'image' : cat.kind,
              src: src,
              text: text || (src ? '表情包' : '')
            });
          });
        });
      }
      return cats;
    }

    function emojiEmpty(key) {
      if (key === 'sticker') {
        return '<div class="se-empty"><b>还没有表情包</b><span>去桌面「字卡库 → 自行添加字卡」，选「表情包」上传图片，这里就会出现。</span></div>';
      }
      if (key === 'image') {
        return '<div class="se-empty"><b>还没有图片</b><span>在字卡库「图片」分类里加的字卡，会出现在这里。</span></div>';
      }
      if (key === 'kao') {
        return '<div class="se-empty"><b>还没有颜文字</b><span>在字卡库「颜文字」分类里加一张，就会出现在这里。</span></div>';
      }
      return '<div class="se-empty"><b>还没有 emoji</b><span>在字卡库「emoji」分类里加一个 emoji，就会出现在这里。</span></div>';
    }

    /* 默认打开 emoji 分类；没有 emoji 时退回第一个有内容的分类 */
    function emojiDefaultCat() {
      for (let i = 0; i < emojiCats.length; i++) {
        if (emojiCats[i].key === 'emoji' && emojiCats[i].count) return i;
      }
      for (let i = 0; i < emojiCats.length; i++) {
        if (emojiCats[i].count) return i;
      }
      return 0;
    }

    function emojiGroupsOf(cat) {
      return cat ? cat.groups.filter(function (g) { return g.items.length; }) : [];
    }
    function renderEmojiGroups(cat, groups) {
      if (!seGroups) return;
      if (!groups.length) {
        seGroups.hidden = true;
        seGroups.innerHTML = '';
        return;
      }
      seGroups.hidden = false;
      function chip(name, label, count) {
        return '<button type="button" class="se-gchip' + (emojiGroup === name ? ' on' : '') +
          '" data-gname="' + esc(name) + '">' + esc(label) + ' · ' + count + '</button>';
      }
      let html;
      if (groups.length > 8) {
        html = chip('all', '全部', cat.count);
        if (emojiGroup !== 'all') {
          const cur = groups.filter(function (g) { return g.name === emojiGroup; })[0];
          if (cur) html += chip(cur.name, cur.name, cur.items.length);
        }
        html += '<button type="button" class="se-gchip se-gmore" data-gpick-open="1">选分组 · ' + groups.length + '</button>';
      } else {
        html = chip('all', '全部', cat.count) + groups.map(function (g) {
          return chip(g.name, g.name, g.items.length);
        }).join('');
      }
      seGroups.innerHTML = html;
    }
    function emojiGpickRows(q) {
      const cat = emojiCats[emojiActive];
      if (!cat) return '';
      const groups = emojiGroupsOf(cat);
      const norm = String(q || '').trim().toLowerCase();
      const rows = [{ name: 'all', label: '全部', count: cat.count }].concat(groups.map(function (g) {
        return { name: g.name, label: g.name, count: g.items.length };
      })).filter(function (x) {
        return !norm || String(x.label).toLowerCase().indexOf(norm) >= 0;
      });
      if (!rows.length) return '<div class="se-gempty">没有匹配的分组</div>';
      return rows.map(function (x) {
        return '<button type="button" class="se-grow' + (emojiGroup === x.name ? ' on' : '') +
          '" data-gpick-set="' + esc(x.name) + '">' +
          '<span class="se-grow-nm">' + esc(x.label) + '</span>' +
          '<span class="se-grow-ct">' + x.count + ' 张</span></button>';
      }).join('');
    }
    function paintEmojiGpick(q) {
      if (seGpickList) seGpickList.innerHTML = emojiGpickRows(q);
    }
    function openEmojiGpick() {
      const cat = emojiCats[emojiActive];
      if (!cat || !seGpick) return;
      seGpickQ.value = '';
      paintEmojiGpick('');
      seGpick.hidden = false;
    }
    function closeEmojiGpick() {
      if (!seGpick) return;
      seGpick.hidden = true;
      if (seGpickQ) seGpickQ.value = '';
    }

    function paintEmojiBooks() {
      if (!seBooks) return;
      Array.prototype.forEach.call(seBooks.querySelectorAll('[data-book]'), function (b) {
        const on = b.dataset.book === emojiBook;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    function drawEmoji() {
      const cat = emojiCats[emojiActive];
      paintEmojiBooks();
      packsEl.innerHTML = emojiCats.map(function (c, i) {
        return '<button type="button" class="se-pack' + (i === emojiActive ? ' on' : '') + '" data-pack="' + i + '">' +
          '<b>' + esc(c.name) + '</b><span>' + c.count + '</span></button>';
      }).join('');

      emojiFlat = [];
      emojiEntries = [];
      emojiRenderPos = 0;
      resetEmojiGridIO();
      if (seStyle) seStyle.hidden = true;
      if (!cat) {
        seTitle.textContent = '表情';
        seCount.textContent = '';
        if (seGroups) { seGroups.hidden = true; seGroups.innerHTML = ''; }
        gridEl.innerHTML = '<div class="se-empty"><b>还没有表情</b><span>去桌面「字卡库」上传表情包，这里就会显示。</span></div>';
        return;
      }
      const groups = emojiGroupsOf(cat);
      if (emojiGroup !== 'all' && !groups.some(function (g) { return g.name === emojiGroup; })) emojiGroup = 'all';
      seTitle.textContent = cat.name;
      seCount.textContent = cat.count + ' 张';
      renderEmojiGroups(cat, groups);
      /* 只有当前分类里真的有 emoji 才显示「小气泡 / 大表情」切换（和聊天页同一口径） */
      if (seStyle) {
        const hasEmoji = cat.groups.some(function (g) {
          return g.items.some(function (it) {
            return !it.src && (it.kind === 'emoji' || it.kind === 'sticker');
          });
        });
        seStyle.hidden = !(hasEmoji && cat.count > 0);
      }
      updateEmojiStyle();
      if (!cat.count) {
        gridEl.innerHTML = emojiEmpty(cat.key);
        return;
      }

      const shown = emojiGroup === 'all' ? groups : groups.filter(function (g) { return g.name === emojiGroup; });
      const showGroup = emojiGroup === 'all' && groups.length > 1;
      shown.forEach(function (g) {
        if (showGroup) emojiEntries.push({ title: true, name: g.name, count: g.items.length });
        g.items.forEach(function (it) {
          const i = emojiFlat.length;
          emojiFlat.push(it);
          emojiEntries.push({ it: it, i: i });
        });
      });
      gridEl.innerHTML = '';
      appendEmojiChunk();
      gridEl.scrollTop = 0;
    }

    function emojiSrc(ref) {
      if (!ref) return '';
      if (!/^mref:/.test(ref)) return ref;
      const m = window.Y && window.Y.store && window.Y.store.media;
      try { if (m && m.src) return m.src(ref) || ''; } catch (e) {}
      return '';
    }

    function hidePlus() {
      if (!plusPanel || plusPanel.hidden) return;
      plusPanel.hidden = true;
      if (sheet.hidden) {
        plus.classList.remove('open');
        plus.setAttribute('aria-expanded', 'false');
      }
    }

    function showPlus() {
      if (!plusPanel) return;
      if (!sheet.hidden) hideEmoji();
      plusPanel.hidden = false;
      plus.classList.add('open');
      plus.setAttribute('aria-expanded', 'true');
      try { input.blur(); } catch (e) {}
      if (active) active.forceBottom = true;
      requestAnimationFrame(paintActive);
    }

    function hideEmoji() {
      clearTimeout(emojiPosTimer);
      emojiPosTimer = 0;
      if (!sheet.hidden) saveEmojiPos();
      closeEmojiGpick();
      sheet.hidden = true;
      if (!plusPanel || plusPanel.hidden) {
        plus.classList.remove('open');
        plus.setAttribute('aria-expanded', 'false');
      }
    }

    function openEmoji(on, forceCat) {
      if (!on) { hideEmoji(); input.focus(); return; }
      hidePlus();
      sheet.hidden = false;
      plus.classList.add('open');
      plus.setAttribute('aria-expanded', 'true');
      input.blur();
      const saved = readEmojiPos();
      emojiBook = saved.book === 'added' ? 'added' : 'preset';
      emojiPosCats = readEmojiSaveCats(saved);
      emojiCats = buildEmojiCats();
      const catKey = forceCat ? String(forceCat) : String(saved.cat || '');
      let ci = -1;
      if (catKey) {
        for (let i = 0; i < emojiCats.length; i++) {
          if (emojiCats[i].key === catKey) { ci = i; break; }
        }
      }
      /* 从快捷面板点「表情包」时，若当前字卡来源没有表情包，自动切到另一份来源 */
      if (forceCat && ci >= 0 && !emojiCats[ci].count) {
        emojiBook = emojiBook === 'preset' ? 'added' : 'preset';
        emojiCats = buildEmojiCats();
      }
      /* 空分类（字卡被删光）不再停在空页，回退到第一个有内容的分类；
         但明确点了「表情包」时留在表情包空页并给出提示 */
      const forcedMatched = !!(forceCat && ci >= 0);
      const catMatched = ci >= 0 && emojiCats[ci].count > 0;
      emojiActive = forcedMatched ? ci : (catMatched ? ci : emojiDefaultCat());
      const curCat = emojiCats[emojiActive];
      const savedEntry = curCat ? emojiPosCats[emojiCatPosKey(emojiBook, curCat.key)] : null;
      const posSrc = savedEntry || (catMatched ? saved : null);
      const gr = resolveEmojiGroup(emojiGroupsOf(curCat), posSrc || {});
      emojiGroup = gr.name;
      emojiAutoClose = readEmojiAutoClose();
      emojiBig = readEmojiBig();
      updateEmojiMode();
      updateEmojiStyle();
      closeEmojiGpick();
      drawEmoji();
      if (posSrc && gr.ok) restoreEmojiScroll(Number(posSrc.scroll) || 0);
      saveEmojiPos();
      if (active) active.forceBottom = true;
      requestAnimationFrame(paintActive);
    }

    function sendEmoji(item) {
      if (!item) return;
      const th = liveT();
      if (item.src) {
        const im = { from: POV ? 'them' : 'me', kind: 'image', img: item.src, text: item.text || '表情包', at: Date.now() };
        if (POV) im.viaPhone = 1;
        th.msgs.push(im);
        H.saveFields(['sms']);
        if (!POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
          try { H.msgActions.autoSaveToAlbum(item.src, im.text || '短信图片'); } catch (e) {}
        }
        if (!POV) playSmsSendSound();
        if (!POV && H.social && H.social.onUserMessage) {
          try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
        }
        if (active) active.forceBottom = true;
        paintActive();
        if (POV) povMaybeCaught();
        if (!POV) {
          markSmsActive(contact().id);
          if (H.relay && H.relay.autoSms) {
            try { H.relay.autoSms('短信', { kind: 'image', img: item.src, text: im.text }, contact().id); } catch (e) {}
          }
          replyTo('表情', th);
        }
        return;
      }
      const text = String(item.text || '').trim();
      if (!text) return;
      /* 小气泡＝普通文字消息（和以前一样）；大表情＝kind:'emoji' + big，渲染成不带气泡的大表情。
         只有 emoji / 纯文字表情包卡受切换影响，颜文字等普通字卡保持原样。 */
      const msg = { from: POV ? 'them' : 'me', text: text, at: Date.now() };
      if (POV) msg.viaPhone = 1;
      if (emojiBig && (item.kind === 'emoji' || item.kind === 'sticker')) { msg.kind = 'emoji'; msg.big = 1; }
      th.msgs.push(msg);
      H.saveFields(['sms']);
      if (!POV) playSmsSendSound();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (POV) povMaybeCaught();
      if (!POV) {
        markSmsActive(contact().id);
        if (H.relay && H.relay.autoSms) {
          try { H.relay.autoSms('短信', { kind: msg.kind === 'emoji' ? 'emoji' : 'text', text: msg.text, big: msg.big }, contact().id); } catch (e) {}
        }
        replyTo(text, th);
      }
    }

    let stkMenu = null;
    function closeStkMenu() {
      if (stkMenu) { stkMenu.remove(); stkMenu = null; }
      document.removeEventListener('pointerdown', onMenuDown, true);
    }
    function onMenuDown(e) {
      if (stkMenu && !e.target.closest('.stk-menu')) closeStkMenu();
    }

    /* 贴在消息上的 emoji 贴纸（iMessage Tapback / 贴纸）：长按菜单或点已有贴纸打开选择 */
    let reactPick = null;
    let reactPickTarget = null;
    let reactPickBub = null;
    function closeReactPick() {
      if (reactPick) { reactPick.remove(); reactPick = null; }
      reactPickTarget = null;
      reactPickBub = null;
      document.removeEventListener('pointerdown', onReactPickDown, true);
    }
    function onReactPickDown(e) {
      if (reactPick && !reactPick.contains(e.target)) closeReactPick();
    }
    function applyReact(m, emoji, img, mode) {
      if (!m) return;
      emoji = String(emoji || '');
      img = String(img || '');
      let list = [];
      let added = false;
      if (mode !== 'clear' && (emoji || img)) {
        const cur = getReacts(m)[0];
        const same = cur && (img ? String(cur.img || '') === img : (!cur.img && String(cur.emoji || '') === emoji));
        if (!same) {
          const rec = { from: POV ? 'them' : 'me', at: Date.now() };
          if (img) rec.img = img;
          else rec.emoji = emoji.slice(0, 12);
          list = [rec];
          added = true;
        }
      }
      setReacts(m, list);
      if (added) pushReactRecent(img ? 'i:' + img : 'e:' + emoji);
      H.save();
      if (active && active.log) {
        const log = active.log;
        const st = log.scrollTop;
        /* 贴纸会给这一行多出 38px 上边距（.sms-row.has-react）：光还原 scrollTop 会让整页
           被往上顶一截。改成盯住被贴的那条消息，重绘后按它的位移补回 scrollTop，
           滚在底部时也保持原视野不跳。 */
        const mIdx = active.msgs ? active.msgs.indexOf(m) : -1;
        const oldRow = mIdx >= 0 ? log.querySelector('.sms-row[data-i="' + mIdx + '"]') : null;
        const anchorTop = oldRow ? oldRow.getBoundingClientRect().top : 0;
        paintActive(true);
        if (!log.isConnected) return;
        const newRow = oldRow ? log.querySelector('.sms-row[data-i="' + mIdx + '"]') : null;
        if (newRow) {
          const delta = newRow.getBoundingClientRect().top - anchorTop;
          if (delta) log.scrollTop += delta;
        } else {
          log.scrollTop = st;
        }
      }
    }
    function openReactPicker(bub, m) {
      if (!bub || !m) return;
      closeStkMenu();
      closeFwdMenu();
      closeReactPick();
      if (window.Y && window.Y.links) window.Y.links.mute(600);
      const curList = getReacts(m);
      const curEmoji = curList.filter(function (r) { return r.emoji; }).map(function (r) { return String(r.emoji); });
      const curImg = curList.filter(function (r) { return r.img; }).map(function (r) { return String(r.img); });
      const isOnEmoji = function (em) { return curEmoji.indexOf(em) >= 0; };
      const isOnImg = function (ref) { return curImg.indexOf(ref) >= 0; };
      const lib = reactLibrary();
      const libEmoji = lib.emojis || [];
      const defaults = REACT_EMOJIS.filter(function (em) { return libEmoji.indexOf(em) < 0; });
      const stickersByRef = {};
      (lib.stickers || []).forEach(function (st) { stickersByRef[st.src] = st; });
      function emojiBtn(em, extraCls) {
        return '<button type="button" class="srp-em' + (isOnEmoji(em) ? ' on' : '') + (extraCls ? ' ' + extraCls : '') +
          '" data-react-em="' + esc(em) + '" data-search="' + esc(String(em).toLowerCase()) +
          '" aria-label="贴 ' + esc(em) + '">' + esc(em) + '</button>';
      }
      function stickerBtn(st, extraCls) {
        const src = smsQuoteRefSrc(st.src);
        const search = (String(st.name || '') + ' ' + String(st.src || '')).toLowerCase();
        return '<button type="button" class="srp-em srp-stk' + (isOnImg(st.src) ? ' on' : '') + (extraCls ? ' ' + extraCls : '') +
          '" data-react-img="' + esc(st.src) + '" data-search="' + esc(search) +
          '" aria-label="贴 ' + esc(st.name) + '" title="' + esc(st.name) + '">' +
          '<img' + (src ? ' src="' + esc(src) + '"' : ' data-sms-qref="' + esc(st.src) + '"') + ' alt="" decoding="async"></button>';
      }
      const recent = readReactRecent();
      const recentEmoji = [];
      const recentStick = [];
      const seenRecent = {};
      const allowedRecentEmoji = {};
      libEmoji.forEach(function (em) { allowedRecentEmoji[em] = 1; });
      defaults.forEach(function (em) { allowedRecentEmoji[em] = 1; });
      recent.forEach(function (key) {
        if (seenRecent[key]) return;
        seenRecent[key] = 1;
        if (key.indexOf('i:') === 0) {
          const ref = key.slice(2);
          const st = stickersByRef[ref];
          if (st) recentStick.push(st);
        } else if (key.indexOf('e:') === 0) {
          const em = key.slice(2);
          if (em && allowedRecentEmoji[em]) recentEmoji.push(em);
        }
      });
      reactPick = document.createElement('div');
      reactPick.className = 'sms-react-pick';
      reactPick.setAttribute('role', 'dialog');
      reactPick.setAttribute('aria-label', '贴表情或贴纸');
      let html = '<div class="srp-head"><b>' + (curList.length ? '换个贴纸（每条一枚）' : '贴个贴纸（每条一枚）') + '</b>' +
        (curList.length ? '<button type="button" class="srp-del" data-react-del>移除</button>' : '') + '</div>' +
        '<div class="srp-search-wrap"><input class="srp-search" type="search" placeholder="搜索 emoji / 贴纸" autocomplete="off" aria-label="搜索 emoji 或贴纸"></div>' +
        '<div class="srp-scroll">';
      function section(label, count, gridCls, body) {
        if (!body) return '';
        return '<div class="srp-sec">' +
          '<div class="srp-sub"><span>' + label + '</span>' + (count ? '<em>' + count + '</em>' : '') + '</div>' +
          '<div class="srp-grid' + (gridCls ? ' ' + gridCls : '') + '">' + body + '</div></div>';
      }
      if (recentEmoji.length || recentStick.length) {
        html += section('最近使用', 0, '',
          recentEmoji.map(function (em) { return emojiBtn(em); }).join('') +
          recentStick.map(function (st) { return stickerBtn(st, ''); }).join(''));
      }
      if (libEmoji.length) html += section('emoji 贴纸', libEmoji.length, '', libEmoji.map(function (em) { return emojiBtn(em); }).join(''));
      if (defaults.length) html += section('常用 emoji', defaults.length, '', defaults.map(function (em) { return emojiBtn(em); }).join(''));
      if (lib.stickers.length) {
        html += section('透明底贴纸', lib.stickers.length, 'srp-stk-grid', lib.stickers.map(function (st) { return stickerBtn(st); }).join(''));
      }
      if (!lib.stickers.length && !libEmoji.length && !POV) {
        html += '<div class="srp-empty">还没有短信贴纸，可在 字卡库 → 聊天 → 短信贴纸 添加单个 emoji 或上传透明底图片。</div>';
      }
      html += '</div>';
      if (!POV) html += '<div class="srp-foot"><button type="button" class="srp-link" data-react-manage>去字卡库添加 emoji / 透明底贴纸</button></div>';
      reactPick.innerHTML = html;
      reactPickTarget = m;
      reactPickBub = bub;
      const searchEl = reactPick.querySelector('.srp-search');
      if (searchEl) {
        searchEl.addEventListener('input', function () {
          const q = String(searchEl.value || '').trim().toLowerCase();
          Array.prototype.forEach.call(reactPick.querySelectorAll('.srp-sec'), function (sec) {
            let any = false;
            Array.prototype.forEach.call(sec.querySelectorAll('.srp-em'), function (btn) {
              const hit = !q || String(btn.dataset.search || '').indexOf(q) >= 0;
              btn.hidden = !hit;
              if (hit) any = true;
            });
            sec.hidden = !any;
          });
        });
        searchEl.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      }
      reactPick.addEventListener('click', function (ev) {
        if (Date.now() - (reactPick._dragEndAt || 0) < 320) return;
        const del = ev.target.closest('[data-react-del]');
        const em = ev.target.closest('[data-react-em]');
        const im = ev.target.closest('[data-react-img]');
        const manage = ev.target.closest('[data-react-manage]');
        if (manage) {
          ev.preventDefault();
          ev.stopPropagation();
          closeReactPick();
          if (H.openApp) H.openApp('cards');
          return;
        }
        if (!del && !em && !im) return;
        ev.preventDefault();
        ev.stopPropagation();
        const target = reactPickTarget;
        if (!target) return;
        const stack = reactPickBub && (reactPickBub.closest('.sms-stack') || reactPickBub.parentElement);
        const oldBadges = stack ? Array.prototype.slice.call(stack.querySelectorAll('.sms-react')) : [];
        if (del) {
          oldBadges.forEach(function (b) { b.classList.add('out'); });
          closeReactPick();
          setTimeout(function () { applyReact(target, '', '', 'clear'); }, 130);
          return;
        }
        const nextEmoji = em ? (em.dataset.reactEm || '') : '';
        const nextImg = im ? (im.dataset.reactImg || '') : '';
        applyReact(target, nextEmoji, nextImg);
        closeReactPick();
      });
      /* 长按选择项 300ms 后可拖到任意消息气泡上贴纸 */
      reactPick.addEventListener('pointerdown', function (ev) {
        if (ev.button) return;
        const btn = ev.target.closest('.srp-em');
        if (!btn) return;
        const startX = ev.clientX, startY = ev.clientY;
        const em = btn.dataset.reactEm || '';
        const img = btn.dataset.reactImg || '';
        let timer = 0, dragging = false, ghost = null;
        const cleanup = function () {
          clearTimeout(timer);
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onCancel);
          if (ghost) { ghost.remove(); ghost = null; }
        };
        const onMove = function (me) {
          const dx = me.clientX - startX, dy = me.clientY - startY;
          if (!dragging) {
            if (Math.abs(dx) > 8 || Math.abs(dy) > 8) cleanup();
            return;
          }
          if (me.cancelable) me.preventDefault();
          if (ghost) { ghost.style.left = me.clientX + 'px'; ghost.style.top = me.clientY + 'px'; }
        };
        const onUp = function (me) {
          if (dragging) {
            const x = me.clientX, y = me.clientY;
            cleanup();
            reactPick._dragEndAt = Date.now();
            let below = null;
            try { below = document.elementFromPoint(x, y); } catch (e) {}
            const row = below && below.closest ? below.closest('.sms-row') : null;
            const tidx = row ? Number(row.dataset.i) : -1;
            const tmsg = (row && window.Home && window.Home && active && active.msgs && active.msgs[tidx]) || reactPickTarget;
            if (tmsg) applyReact(tmsg, em, img);
            closeReactPick();
            return;
          }
          cleanup();
        };
        const onCancel = function () { cleanup(); };
        timer = setTimeout(function () {
          dragging = true;
          try { if (btn.setPointerCapture) btn.setPointerCapture(ev.pointerId); } catch (e) {}
          ghost = document.createElement('div');
          ghost.className = 'srp-drag';
          if (img) {
            const src = smsQuoteRefSrc(img);
            ghost.innerHTML = '<img' + (src ? ' src="' + esc(src) + '"' : '') + ' alt="">';
          } else ghost.textContent = em;
          ghost.style.left = startX + 'px';
          ghost.style.top = startY + 'px';
          document.body.appendChild(ghost);
        }, 300);
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onCancel);
      });
      hydrateSmsQuoteImgs(reactPick);
      el.appendChild(reactPick);
      const box = el.getBoundingClientRect();
      const ar = bub.getBoundingClientRect();
      const w = reactPick.offsetWidth, h = reactPick.offsetHeight;
      let left = ar.left - box.left + ar.width / 2 - w / 2;
      left = Math.max(8, Math.min(box.width - w - 8, left));
      let top = ar.top - box.top - h - 12;
      if (top < 8) top = ar.bottom - box.top + 12;
      top = Math.max(8, Math.min(box.height - h - 8, top));
      reactPick.style.left = left + 'px';
      reactPick.style.top = top + 'px';
      setTimeout(function () { document.addEventListener('pointerdown', onReactPickDown, true); }, 0);
    }

    /* 撤回 / 删除 / 多选（引用 / 复制 / 收藏 / 转发已有） */
    function smsLiveThread() {
      return (active && active.thread && resolveThread(active.thread)) || (active && active.thread) || null;
    }
    function smsRemoveMsg(m) {
      const t = smsLiveThread();
      if (!t || !Array.isArray(t.msgs) || !m) return false;
      let idx = t.msgs.indexOf(m);
      if (idx < 0) {
        idx = t.msgs.findIndex(function (x) {
          return x && x.at === m.at && String(x.text || '') === String(m.text || '') && x.from === m.from;
        });
      }
      if (idx < 0) return false;
      t.msgs.splice(idx, 1);
      H.save();
      return true;
    }
    function smsRecallMsg(m) {
      if (!m) return;
      m.recalled = 1;
      m.recalledAt = Date.now();
      H.save();
      if (active) paintActive(true);
      if (H.toast) H.toast('已撤回');
    }
    function smsDeleteMsg(m) {
      if (!m) return;
      const go = function () {
        if (smsRemoveMsg(m)) {
          if (active) paintActive();
          if (H.toast) H.toast('已删除');
        }
      };
      if (typeof H.confirm === 'function') {
        H.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
      } else if (H.util && typeof H.util.confirm === 'function') {
        H.util.confirm('删除消息', '删除这条消息？', '删除').then(function (ok) { if (ok) go(); });
      } else if (window.confirm && window.confirm('删除这条消息？')) go();
    }
    function smsStartSelect(startMsg) {
      const md = H.msgActions;
      if (!md || !md.startSelect || !active || !log) return;
      if (active.selectCtl) { const old = active.selectCtl; active.selectCtl = null; old.stop(); }
      const ctl = md.startSelect(log, {
        itemSelector: '.sms-row[data-i]',
        onForward: function (els) {
          const picked = [];
          els.forEach(function (el) {
            const m = active && active.msgs && active.msgs[Number(el.dataset.i)];
            if (m) picked.push(m);
          });
          if (!picked.length) return;
          if (md.pickForward) md.pickForward(picked, '短信');
          else {
            let ok = 0;
            picked.forEach(function (m) { if (H.forwardToChat && H.forwardToChat(m, '短信')) ok++; });
            if (H.toast) H.toast(ok ? '已转发到聊天' : '这些内容转发不了');
          }
        },
        onFav: function (els) {
          els.forEach(function (el) {
            const m = active && active.msgs && active.msgs[Number(el.dataset.i)];
            if (m && !favOn(m, POV)) toggleFav(m, POV);
          });
          H.save();
          paintActive(true);
          if (H.toast) H.toast('已收藏');
        },
        onDelete: function (els) {
          const t = smsLiveThread();
          if (!t || !Array.isArray(t.msgs)) return;
          const kill = [];
          els.forEach(function (el) {
            const m = active && active.msgs && active.msgs[Number(el.dataset.i)];
            if (m) kill.push(m);
          });
          kill.forEach(function (m) {
            const idx = t.msgs.indexOf(m);
            if (idx >= 0) t.msgs.splice(idx, 1);
          });
          H.save();
          paintActive();
          if (H.toast) H.toast('已删除');
        },
        onExit: function () { if (active && active.selectCtl === ctl) active.selectCtl = null; }
      });
      if (!ctl) return;
      active.selectCtl = ctl;
      let startEl = null;
      if (startMsg && active.msgs) {
        const idx = active.msgs.indexOf(startMsg);
        if (idx >= 0) startEl = log.querySelector('.sms-row[data-i="' + idx + '"]');
      }
      ctl.start(startEl);
    }

    /* 长按 / 右键短信气泡：引用 / 复制 / 朗读 / 存相册 / 撤回 / 删除 / 多选（收藏、转发走多选底栏） */
    let fwdMenu = null;
    let fwdOpenedAt = 0;
    function closeFwdMenu() {
      if (fwdMenu) { fwdMenu.remove(); fwdMenu = null; }
      document.removeEventListener('pointerdown', onFwdDown, true);
      document.removeEventListener('keydown', onFwdKey, true);
    }
    function onFwdDown(e) {
      if (fwdMenu && !fwdMenu.contains(e.target)) closeFwdMenu();
    }
    function onFwdKey(e) {
      if (!fwdMenu) return;
      const btns = Array.prototype.slice.call(fwdMenu.querySelectorAll('button'));
      if (!btns.length) return;
      if (e.key === 'Escape') { e.preventDefault(); closeFwdMenu(); return; }
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const cur = btns.indexOf(document.activeElement);
      let next = cur;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = cur < 0 ? 0 : (cur + 1) % btns.length;
      else next = cur <= 0 ? btns.length - 1 : cur - 1;
      btns[next].focus();
    }
    function openFwdMenu(bub, x, y) {
      const row = bub && bub.closest('.sms-row');
      const m = row && active && active.msgs && active.msgs[Number(row.dataset.i)];
      if (!m) return;
      /* 长按计时器与浏览器 contextmenu 可能先后各触发一次：同一气泡已弹出就不重开 */
      if (fwdMenu && fwdMenu.__bub === bub) return;
      fwdOpenedAt = Date.now();
      /* 长按菜单弹出来了：松手别顺手把链接卡点开 */
      if (window.Y && window.Y.links) window.Y.links.mute(600);
      closeFwdMenu();
      closeStkMenu();
      closeReactPick();
      fwdMenu = document.createElement('div');
      fwdMenu.className = 'stk-menu sms-act-menu';
      fwdMenu.setAttribute('role', 'menu');
      const addBtn = function (label, fn) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        btn.textContent = label;
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          closeFwdMenu();
          fn();
        });
        fwdMenu.appendChild(btn);
        return btn;
      };
      const bodyText = smsMsgText(m);
      if ((!row || !row.classList.contains('me') || (window.YanioVoiceUI && YanioVoiceUI.allowMine && YanioVoiceUI.allowMine())) &&
          window.YanioVoiceUI && YanioVoiceUI.enabled() && YanioVoiceUI.speakable(m.text || '') &&
          !(YanioVoiceUI.btnOn && YanioVoiceUI.btnOn())) {
        addBtn('朗读', function () { YanioVoiceUI.speak(m.text || '', active && active.c && active.c.id); });
      }
      addBtn(getReacts(m).length ? '换个贴纸' : '贴表情', function () { openReactPicker(bub, m); });
      addBtn('引用', function () { setQuote(m); });
      addBtn('复制', function () { copyText(bodyText); });
      const mediaRef = (m.kind === 'image' || m.kind === 'gif' || m.kind === 'sticker' || m.kind === 'pic')
        ? String(m.img || m.src || '') : '';
      if (mediaRef && H.msgActions) {
        addBtn('存相册', function () { H.msgActions.saveToAlbum(mediaRef, m.text || '短信图片'); });
      }
      addBtn('多选', function () { smsStartSelect(m); });
      if (row && row.classList.contains('me')) {
        addBtn('撤回', function () { smsRecallMsg(m); });
      }
      addBtn('删除', function () { smsDeleteMsg(m); });
      fwdMenu.__bub = bub;
      el.appendChild(fwdMenu);
      const box = el.getBoundingClientRect();
      const w = fwdMenu.offsetWidth, h = fwdMenu.offsetHeight;
      const left = Math.max(8, Math.min(box.width - w - 8, x - box.left - w / 2));
      let top = y - box.top - h - 8;
      if (top < 8) top = y - box.top + 12;
      top = Math.max(8, Math.min(top, box.height - h - 8));
      fwdMenu.style.left = left + 'px';
      fwdMenu.style.top = top + 'px';
      setTimeout(function () { document.addEventListener('pointerdown', onFwdDown, true); document.addEventListener('keydown', onFwdKey, true); }, 0);
    }

    let fwdPress = null;
    function openSmsMediaView(src) {
      if (!src) return;
      const host = (log && log.closest && log.closest('.sms-app')) || document.body;
      let box = host.querySelector('.sms-media-view');
      if (!box) {
        box = document.createElement('div');
        box.className = 'sms-media-view';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', '图片预览');
        box.innerHTML = '<img alt="图片预览"><button type="button" class="sms-media-x" aria-label="关闭">×</button>';
        box.addEventListener('click', function (ev) {
          if (ev.target === box || ev.target.closest('.sms-media-x') || ev.target.tagName === 'IMG') {
            box.hidden = true;
            const im = box.querySelector('img');
            if (im) im.removeAttribute('src');
          }
        });
        host.appendChild(box);
      }
      const im = box.querySelector('img');
      if (im) im.src = src;
      box.hidden = false;
    }
    function fwdCancel() {
      if (fwdPress) { clearTimeout(fwdPress.timer); fwdPress = null; }
      window.removeEventListener('pointermove', fwdMove);
      window.removeEventListener('pointerup', fwdCancel);
      window.removeEventListener('pointercancel', fwdCancel);
    }
    function fwdMove(e) {
      if (!fwdPress) return;
      if (Math.abs(e.clientX - fwdPress.x) > 8 || Math.abs(e.clientY - fwdPress.y) > 8) fwdCancel();
    }
    log.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      if (active && active.selectCtl && active.selectCtl.active()) return;
      const bub = e.target.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img');
      if (!bub || e.target.closest('.sms-bubstk') || e.target.closest('.sms-react')) return;
      fwdCancel();
      fwdPress = {
        x: e.clientX, y: e.clientY,
        timer: setTimeout(function () {
          const p = fwdPress;
          fwdPress = null;
          window.removeEventListener('pointermove', fwdMove);
          window.removeEventListener('pointerup', fwdCancel);
          window.removeEventListener('pointercancel', fwdCancel);
          if (p) openFwdMenu(bub, p.x, p.y);
        }, 480)
      };
      window.addEventListener('pointermove', fwdMove, { passive: true });
      window.addEventListener('pointerup', fwdCancel, { once: true });
      window.addEventListener('pointercancel', fwdCancel);
    });
    log.addEventListener('contextmenu', function (e) {
      if (active && active.selectCtl && active.selectCtl.active()) return;
      const rt = e.target.closest('.sms-react');
      if (rt) {
        e.preventDefault();
        const bub = rt.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img') ||
          (rt.parentElement && rt.parentElement.querySelector('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img'));
        const row = rt.closest('.sms-row');
        const m = row && active && active.msgs && active.msgs[Number(row.dataset.i)];
        if (bub && m) openReactPicker(bub, m);
        return;
      }
      const bub = e.target.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img');
      if (!bub) return;
      e.preventDefault();
      /* contextmenu 先到就取消长按计时器，避免 480ms 后再弹一次；同一气泡已开菜单也不重开 */
      fwdCancel();
      if (fwdMenu && fwdMenu.__bub === bub) return;
      openFwdMenu(bub, e.clientX, e.clientY);
    });
    log.addEventListener('scroll', function () {
      closeFwdMenu();
      closeReactPick();
      syncHeadMini();
    }, { passive: true });
    log.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const qHit = e.target.closest('.sms-quote-out');
      if (!qHit) return;
      e.preventDefault();
      const qrow = qHit.closest('.sms-row');
      const qm = qrow && active && active.msgs && active.msgs[Number(qrow.dataset.i)];
      if (qm) jumpToQuoted(qm);
    });

    /* 滚到顶：下一帧补一页更早的短信，不动当前视野 */
    let moreTimer = 0;
    log.addEventListener('scroll', function () {
      if (!active || active.log !== log) return;
      /* 用户主动上翻离开底部后，别再让异步加载的图片把视野拽回去 */
      if (active.stick && log.scrollHeight - log.scrollTop - log.clientHeight > 160) active.stick = false;
      if (moreTimer) return;
      if (Date.now() - (active && active.openedAt || 0) < 500) return;
      if (log.scrollTop > 150) return;
      moreTimer = setTimeout(function () {
        moreTimer = 0;
        if (log.isConnected && log.scrollTop < 180) loadOlderSms(active);
      }, 40);
    }, { passive: true });
    log.addEventListener('click', function (e) {
      if (e.target.closest('[data-sms-more]')) { loadOlderSms(active); return; }
      const mediaImg = e.target.closest('.sms-bubble.sms-media img');
      if (mediaImg && !(active && active.selectCtl && active.selectCtl.active())) {
        if (Date.now() - fwdOpenedAt > 450) {
          const src = mediaImg.currentSrc || mediaImg.src || '';
          if (src) { e.preventDefault(); openSmsMediaView(src); return; }
        }
      }
      const qHit = e.target.closest('.sms-quote-out');
      if (qHit) {
        e.preventDefault();
        e.stopPropagation();
        const qrow = qHit.closest('.sms-row');
        const qm = qrow && active && active.msgs && active.msgs[Number(qrow.dataset.i)];
        if (qm) jumpToQuoted(qm);
        return;
      }
      const rbadge = e.target.closest('.sms-react');
      if (rbadge) {
        e.preventDefault();
        e.stopPropagation();
        const rbub = rbadge.closest('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img') ||
          (rbadge.parentElement && rbadge.parentElement.querySelector('.sms-bubble, .sms-bigemoji, .sms-sticker, .sms-sticker-img'));
        const rrow = rbadge.closest('.sms-row');
        const rm = rrow && active && active.msgs && active.msgs[Number(rrow.dataset.i)];
        if (rbub && rm) openReactPicker(rbub, rm);
        return;
      }
      const vbtn = e.target.closest('[data-sms-voice]');
      if (vbtn) {
        const vi = Number(vbtn.getAttribute('data-sms-voice'));
        const vm = active && active.msgs && active.msgs[vi];
        if (vm && vm.kind === 'voice' && vm.audio) playSmsVoice(vm.audio);
        return;
      }
      var dayHead = e.target.closest('[data-day-change]');
      if (dayHead && log.contains(dayHead)) {
        var dayKey = dayHead.dataset.day;
        var fold = !dayHead.classList.contains('is-folded');
        log.querySelectorAll('[data-day]').forEach(function (n) {
          if (n === dayHead || n.dataset.day !== dayKey || n.hasAttribute('data-day-change')) return;
          n.hidden = fold;
        });
        dayHead.classList.toggle('is-folded', fold);
        if (fold) {
          if (!dayHead.dataset.orig) dayHead.dataset.orig = dayHead.textContent;
          var cnt = log.querySelectorAll('[data-day="' + dayKey + '"]:not([data-day-change])').length;
          dayHead.textContent = dayHead.dataset.orig + ' · 已折叠 ' + cnt + ' 条';
        } else {
          dayHead.textContent = dayHead.dataset.orig || dayHead.textContent;
        }
      }
    });

    /* ---------- 短信搜索（RecordKit 时间段折叠 + 精确搜索，点击结果定位） ---------- */
    (function initSmsSearchTools(){
      if (!RK || !RK.groupsHtml) return;
      var btn = document.getElementById('sms-search-btn') || $('#sms-search-btn', el);
      if (!btn) return;
      var state = RK.createState();
      var scope = 'all';
      var built = false, sheet = null;
      var SCOPES = [['all', '全部'], ['mine', '我发的'], ['ta', 'TA 发的'], ['pic', '图片/表情'], ['fav', '收藏']];
      var AVA_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5c-4.4 0-8 2.9-8 6.5 0 1.9 1 3.6 2.6 4.8-.2 1.1-.74 2.1-1.58 2.95 1.64-.14 3.12-.7 4.3-1.6.86.24 1.77.35 2.68.35 4.4 0 8-2.9 8-6.5s-3.6-6.5-8-6.5z"/></svg>';
      function isMine(m){ return POV ? m.from === 'them' : m.from === 'me'; }
      function previewOf(m){
        var k = String(m && m.kind || '');
        var pre = k === 'poke' ? '[拍一拍] ' : /^(image|pic|gif)$/.test(k) ? '[图片] ' : k === 'sticker' ? '[表情] ' : k === 'voice' ? '[语音] ' : k === 'card' ? '[字卡] ' : '';
        var txt = String(m && m.text || '');
        if (m && m.quote && m.quote.text) txt += ' 引用：' + String(m.quote.text);
        return (pre + txt).trim() || '[短信]';
      }
      function fieldsOf(m){
        var t = Number(m && m.at) || 0;
        var mine = isMine(m);
        var kind = String(m && m.kind || 'text');
        var kw = kind === 'poke' ? '拍一拍' : /^(image|pic|gif|sticker)$/.test(kind) ? '图片 表情' : kind === 'voice' ? '语音' : '文字';
        return [previewOf(m), mine ? '我 我发的 发送' : 'TA 联系人 对方 收到', kw,
          (m && (m.fav || m.taFav || m.taSelfFav)) ? '收藏 星标' : '',
          dayText(t), hm(t), RK.dayLabel ? RK.dayLabel(t) : ''];
      }
      function allMsgs(){ return (active && Array.isArray(active.msgs)) ? active.msgs : []; }
      function baseList(){
        var arr = allMsgs().slice();
        if (scope === 'mine') arr = arr.filter(function(m){ return m && isMine(m); });
        else if (scope === 'ta') arr = arr.filter(function(m){ return m && !isMine(m); });
        else if (scope === 'pic') arr = arr.filter(function(m){ return m && /^(image|pic|gif|sticker|voice)$/.test(String(m.kind || '')); });
        else if (scope === 'fav') arr = arr.filter(function(m){ return m && (m.fav || m.taFav || m.taSelfFav); });
        return arr;
      }
      function filteredList(){
        return RK.filter(baseList(), { state: state, ts: function(m){ return Number(m && m.at) || 0; }, fields: fieldsOf }).list;
      }
      function listHtml(){
        var list = filteredList().slice().sort(function(a, b){ return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (!list.length) return '<div class="rk-empty">' + (allMsgs().length ? (RK.stateHasFilter(state) || scope !== 'all' ? '没有找到匹配的短信。' : '还没有短信。') : '还没有短信。') + '</div>';
        var parsed = RK.parseQuery(state.query);
        var shown = list.slice(0, 200);
        var groups = RK.groups(shown, { ts: function(m){ return Number(m.at) || 0; }, state: state, sort: false });
        var html = RK.groupsHtml(groups, {
          state: state,
          dayItemsClass: 'sms-search-items',
          renderItem: function(m){
            var idx = allMsgs().indexOf(m);
            var t = Number(m.at) || 0;
            var who = isMine(m) ? '我' : 'TA';
            var snip = previewOf(m);
            if (snip.length > 180) snip = snip.slice(0, 180) + '…';
            return '<button type="button" class="sms-search-hit" data-sms-hit="' + idx + '">' +
              '<span class="sms-search-ava ' + (isMine(m) ? 'me' : 'them') + '" aria-hidden="true">' + AVA_IC + '</span>' +
              '<span class="sms-search-main">' +
                '<span class="sms-search-hit-top"><b>' + who + '</b><time>' + esc(dayText(t) + ' ' + hm(t)) + '</time></span>' +
                '<span class="sms-search-text">' + (parsed ? RK.highlight(snip, parsed) : esc(snip)) + '</span>' +
              '</span>' +
            '</button>';
          }
        });
        if (list.length > 200) html += '<p class="sms-search-note">只显示前 200 条，共 ' + list.length + ' 条匹配。</p>';
        return html;
      }
      function updateScopes(){
        if (!sheet) return;
        sheet.querySelectorAll('[data-sms-scope]').forEach(function(b){
          b.classList.toggle('on', b.dataset.smsScope === scope);
        });
      }
      function refreshSearch(){
        if (!sheet) return;
        var box = sheet.querySelector('#smsSearchList');
        if (box) box.innerHTML = listHtml();
        var cnt = sheet.querySelector('[data-rk-count]');
        if (cnt) cnt.textContent = RK.countText(filteredList().length, allMsgs().length, RK.stateHasFilter(state) || scope !== 'all');
      }
      function closeSearch(){
        if (sheet) sheet.hidden = true;
      }
      function jumpToSms(idx){
        closeSearch();
        var a = active;
        if (!a || !a.log) return;
        var guard = 0;
        while (idx < a.from && a.from > 0 && guard++ < 200) loadOlderSms(a);
        var rows = a.log.querySelectorAll('[data-i="' + Number(idx) + '"]');
        var elx = rows[0];
        if (!elx) return;
        if (elx.hidden) {
          var dk = elx.getAttribute('data-day');
          var head = dk ? a.log.querySelector('[data-day-change][data-day="' + dk + '"]') : null;
          if (head) head.click();
        }
        try { elx.scrollIntoView({ block: 'center' }); } catch (e) {}
        elx.classList.add('rk-jump-hit');
        setTimeout(function(){ try { elx.classList.remove('rk-jump-hit'); } catch (e) {} }, 1600);
      }
      function ensureSheet(){
        if (built) return;
        built = true;
        sheet = document.createElement('section');
        sheet.className = 'sms-search';
        sheet.id = 'smsSearchSheet';
        sheet.hidden = true;
        sheet.setAttribute('role', 'dialog');
        sheet.setAttribute('aria-modal', 'true');
        sheet.setAttribute('aria-label', '搜索短信');
        sheet.innerHTML =
          '<header class="sms-search-top">' +
            '<label class="sms-search-field">' +
              '<svg class="sms-search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.3 4.3"/></svg>' +
              '<input class="sms-search-q" id="sms-q" data-rk-q type="search" autocomplete="off" spellcheck="false" placeholder="搜索短信" aria-label="搜索短信">' +
              '<button type="button" class="sms-search-clear" data-rk-clear aria-label="清除搜索" hidden>×</button>' +
            '</label>' +
            '<button type="button" class="sms-search-cancel" data-sms-search-close>取消</button>' +
          '</header>' +
          '<div class="sms-search-scopes" role="group" aria-label="搜索范围">' +
            SCOPES.map(function(s){ return '<button type="button" data-sms-scope="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
          '</div>' +
          '<div class="sms-search-tools">' +
            '<span class="sms-search-count" data-rk-count></span>' +
            '<span class="sms-search-fold">' +
              '<button type="button" data-rk-openall>展开全部</button>' +
              '<button type="button" data-rk-closeall>收起全部</button>' +
            '</span>' +
            '<span class="sms-search-dates">' +
              '<label><i>从</i><input type="date" data-rk-from aria-label="开始日期"></label>' +
              '<label><i>到</i><input type="date" data-rk-to aria-label="结束日期"></label>' +
              '<button type="button" class="sms-search-reset" data-rk-reset>重置筛选</button>' +
            '</span>' +
          '</div>' +
          '<div id="smsSearchList" class="sms-search-list"></div>';
        smsRoot.appendChild(sheet);
        RK.bind(sheet, { state: state, onChange: refreshSearch });
        sheet.addEventListener('click', function(e){
          if (e.target.closest('[data-sms-search-close]')) { closeSearch(); return; }
          var sc = e.target.closest('[data-sms-scope]');
          if (sc) { scope = sc.dataset.smsScope || 'all'; updateScopes(); refreshSearch(); return; }
          var hit = e.target.closest('[data-sms-hit]');
          if (hit) { jumpToSms(Number(hit.dataset.smsHit)); }
        });
      }
      btn.addEventListener('click', function(e){
        e.preventDefault();
        e.stopPropagation();
        if (typeof openEmoji === 'function') openEmoji(false);
        ensureSheet();
        updateScopes();
        refreshSearch();
        sheet.hidden = false;
        setTimeout(function(){ var i = sheet && sheet.querySelector('[data-rk-q]'); if (i) { try { i.focus(); } catch (e) {} } }, 30);
      });
      smsRoot.addEventListener('keydown', function(e){
        if (e.key === 'Escape' && sheet && !sheet.hidden) {
          e.preventDefault();
          e.stopPropagation();
          closeSearch();
        }
      });
    })();

    input.addEventListener('input', syncSend);
    syncSend();
    let unreadAt = 0;
    if (!POV) {
      try { const C0 = contactsApi(); if (C0 && C0.readAt) unreadAt = Number(C0.readAt('sms', c.id)) || 0; } catch (e) {}
    }
    active = { el: el, log: log, typing: typing, thread: t, c: c, forceBottom: true, from: null, openedAt: Date.now() };
    if (!POV) markSmsActive(c.id);
    paintActive();
    syncTyping();
    setTimeout(syncHeadMini, 0);
    /* 打开会话后把已读水位推到最新来信（未读分割线按打开前的水位保留这一次） */
    if (!POV) {
      try {
        const C0 = contactsApi();
        if (C0 && C0.markRead) {
          let lastIn = 0;
          (t.msgs || []).forEach(function (x) {
            if (x && x.from === 'them' && (Number(x.at) || 0) > lastIn) lastIn = Number(x.at) || 0;
          });
          if (lastIn > unreadAt) {
            C0.markRead('sms', c.id, lastIn);
            if (H.badges && typeof H.badges.refresh === 'function') { try { H.badges.refresh(); } catch (e) {} }
          }
        }
      } catch (e) {}
    }

    /* ---------------- 「+」快捷面板：相册 / 拍摄 / 红包 / 转账 / 拍一拍 / 表情包 / 礼物 / 音乐 / 雪迹 / 问心 / 触碰 ---------------- */
    let smsDlg = null;
    function closeSmsDlg() {
      if (!smsDlg) return;
      const old = smsDlg;
      smsDlg = null;
      try { if (old.parentNode) old.parentNode.removeChild(old); } catch (e) {}
    }
    function openSmsDlg(inner) {
      closeSmsDlg();
      const host = document.createElement('div');
      host.className = 'sms-dlg';
      host.innerHTML = '<div class="sms-dlg-mask" data-sms-dlg-close></div>' + inner;
      smsRoot.appendChild(host);
      smsDlg = host;
      host.addEventListener('click', function (ev) {
        if (ev.target.closest && ev.target.closest('[data-sms-dlg-close]')) {
          ev.preventDefault();
          closeSmsDlg();
        }
      });
      return host;
    }
    function openSmsPoke() {
      if (!H.openPoke) { if (H.toast) H.toast('拍一拍还没准备好'); return; }
      hideEmoji();
      hidePlus();
      const cc = contact();
      H.openPoke({
        skin: 'sms',
        cid: cc.id || '',
        me: POV ? (cc.name || '联系人') : (cc.me || '用户'),
        peer: POV ? (cc.me || '用户') : (cc.name || '联系人'),
        send: function (action, fmt, tpl) { sendPokeMsg(action, fmt, tpl, liveT()); }
      });
    }
    function openSmsQuick(tool) {
      const Q = window.YanioChatQuick;
      const names = { gift: '礼物', music: '音乐', snow: '雪迹', wenxin: '问心', touch: '触碰' };
      if (POV) { if (H.toast) H.toast('请到桌面短信里使用' + (names[tool] || '')); return; }
      if (!Q || typeof Q.open !== 'function') { if (H.toast) H.toast('快捷功能还没准备好'); return; }
      const cc = contact();
      Q.open(tool, { box: 'sms', cid: cc.id || 'ta', name: cc.name || '联系人' });
    }
    function openSmsMoneySend(kind) {
      const isPk = kind === 'packet';
      const cc = contact();
      const who = POV ? (cc.name || '联系人') : (cc.name || '联系人');
      const presets = isPk ? ['5.20', '6.66', '8.88', '13.14', '52.00'] : ['5.20', '13.14', '52.00', '100.00', '520.00'];
      const host = openSmsDlg(
        '<div class="sms-dlg-box" role="dialog" aria-modal="true" aria-label="' + (isPk ? '发红包' : '转账') + '">' +
          '<div class="sms-dlg-head"><b>' + (isPk ? '发红包' : '转账给 ' + esc(who)) + '</b>' +
            '<button type="button" class="sms-dlg-x" data-sms-dlg-close aria-label="关闭">×</button></div>' +
          '<div class="sms-dlg-to">发给 <b>' + esc(who) + '</b></div>' +
          '<label class="sms-dlg-amt"><span>¥</span><input id="sms-dlg-amount" type="text" inputmode="decimal" autocomplete="off" value="' + (isPk ? '5.20' : '52.00') + '" placeholder="0.00" aria-label="金额"></label>' +
          '<div class="sms-dlg-chips">' +
            presets.map(function (v, i) {
              return '<button type="button" class="sms-dlg-chip' + (i === 0 ? ' on' : '') + '" data-sms-amt="' + v + '">' + v + '</button>';
            }).join('') +
          '</div>' +
          '<label class="sms-dlg-field"><input id="sms-dlg-word" type="text" maxlength="30" value="' + (isPk ? '恭喜发财，大吉大利' : '') + '" placeholder="' + (isPk ? '恭喜发财，大吉大利' : '添加转账说明（选填）') + '" aria-label="' + (isPk ? '祝福语' : '转账说明') + '"></label>' +
          '<p class="sms-dlg-hint">金额仅作界面模拟，不会产生真实交易</p>' +
          '<p class="sms-dlg-err" id="sms-dlg-err" hidden></p>' +
          '<button type="button" class="sms-dlg-primary" id="sms-dlg-submit">' + (isPk ? '塞钱进红包' : '转账') + '</button>' +
        '</div>'
      );
      const amtEl = host.querySelector('#sms-dlg-amount');
      const wordEl = host.querySelector('#sms-dlg-word');
      const errEl = host.querySelector('#sms-dlg-err');
      const showErr = function (msg) {
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.hidden = false;
      };
      const submit = function () {
        const yuan = smsParseYuan(amtEl ? amtEl.value : '', isPk ? 2000 : 200000);
        if (!yuan) {
          showErr('请输入 ' + (isPk ? '0.01～2000' : '0.01～200000') + ' 之间的' + (isPk ? '红包' : '转账') + '金额');
          if (amtEl) { try { amtEl.focus(); amtEl.select && amtEl.select(); } catch (e) {} }
          return;
        }
        const word = String(wordEl ? wordEl.value : '').trim().slice(0, 30);
        closeSmsDlg();
        sendMoneyMsg(kind, yuan, word);
      };
      host.addEventListener('click', function (ev) {
        const chip = ev.target.closest ? ev.target.closest('[data-sms-amt]') : null;
        if (chip) {
          if (amtEl) amtEl.value = chip.dataset.smsAmt || '';
          host.querySelectorAll('.sms-dlg-chip').forEach(function (b) { b.classList.toggle('on', b === chip); });
          if (errEl) errEl.hidden = true;
          if (amtEl) { try { amtEl.focus(); } catch (e) {} }
          return;
        }
        if (ev.target.closest && ev.target.closest('#sms-dlg-submit')) {
          ev.preventDefault();
          submit();
        }
      });
      host.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && (ev.target === amtEl || ev.target === wordEl)) {
          ev.preventDefault();
          submit();
        }
      });
      setTimeout(function () {
        if (amtEl) { try { amtEl.focus(); amtEl.select && amtEl.select(); } catch (e) {} }
      }, 40);
    }
    function openSmsCardInfo(ai, kind) {
      const th = liveT();
      const m = active && active.msgs && active.msgs[ai];
      if (!m || !th || !Array.isArray(th.msgs)) return;
      const mine = POV ? m.from === 'them' : m.from === 'me';
      let host, claimBtn = null, stateEl = null;
      if (kind === 'packet') {
        const pk = m.packet && typeof m.packet === 'object' ? m.packet : {};
        pk.amount = Number(pk.amount) || 0;
        const canClaim = !mine && !pk.opened;
        host = openSmsDlg(
          '<div class="sms-dlg-box sms-dlg-info" role="dialog" aria-modal="true" aria-label="红包详情">' +
            '<div class="sms-dlg-head"><b>红包详情</b><button type="button" class="sms-dlg-x" data-sms-dlg-close aria-label="关闭">×</button></div>' +
            '<div class="sms-dlg-infoico packet">福</div>' +
            '<b class="sms-dlg-infolabel">' + esc(pk.bless || '恭喜发财，大吉大利') + '</b>' +
            '<div class="sms-dlg-infoamt">' + esc(smsMoneyText(pk.amount)) + '</div>' +
            '<p class="sms-dlg-infosub" id="sms-dlg-state">' + (pk.opened ? (mine ? '对方已领取' : '已领取') : (mine ? '等待对方领取' : '点开红包看看')) + '</p>' +
            '<button type="button" class="sms-dlg-primary" ' + (canClaim ? 'id="sms-dlg-claim"' : 'data-sms-dlg-close') + '>' + (canClaim ? '拆开红包' : '知道了') + '</button>' +
          '</div>'
        );
        claimBtn = host.querySelector('#sms-dlg-claim');
        stateEl = host.querySelector('#sms-dlg-state');
        if (claimBtn) claimBtn.addEventListener('click', function () {
          pk.opened = true;
          pk.openedAt = Date.now();
          pk.openedBy = POV ? 'ta' : 'me';
          H.saveFields(['sms']);
          if (active && active.thread && active.thread.id === th.id) paintActive();
          closeSmsDlg();
          if (H.toast) H.toast('已拆开红包 ' + smsMoneyText(pk.amount));
        });
      } else {
        const tf = m.transfer && typeof m.transfer === 'object' ? m.transfer : {};
        tf.amount = Number(tf.amount) || 0;
        const canAccept = !mine && !tf.accepted;
        host = openSmsDlg(
          '<div class="sms-dlg-box sms-dlg-info" role="dialog" aria-modal="true" aria-label="转账详情">' +
            '<div class="sms-dlg-head"><b>转账详情</b><button type="button" class="sms-dlg-x" data-sms-dlg-close aria-label="关闭">×</button></div>' +
            '<div class="sms-dlg-infoico transfer">¥</div>' +
            '<b class="sms-dlg-infolabel">' + esc(tf.note || '转账') + '</b>' +
            '<div class="sms-dlg-infoamt">' + esc(smsMoneyText(tf.amount)) + '</div>' +
            '<p class="sms-dlg-infosub" id="sms-dlg-state">' + (tf.accepted ? (mine ? '对方已收款' : '已收款') : (mine ? '等待对方收款' : '待收款')) + '</p>' +
            '<button type="button" class="sms-dlg-primary" ' + (canAccept ? 'id="sms-dlg-claim"' : 'data-sms-dlg-close') + '>' + (canAccept ? '确认收款' : '知道了') + '</button>' +
          '</div>'
        );
        claimBtn = host.querySelector('#sms-dlg-claim');
        stateEl = host.querySelector('#sms-dlg-state');
        if (claimBtn) claimBtn.addEventListener('click', function () {
          tf.accepted = true;
          tf.acceptedAt = Date.now();
          H.saveFields(['sms']);
          if (active && active.thread && active.thread.id === th.id) paintActive();
          closeSmsDlg();
          if (H.toast) H.toast('已收款 ' + smsMoneyText(tf.amount));
        });
      }
    }
    function settleMoneyMsg(threadId, msg, kind) {
      setTimeout(function () {
        const t = resolveThread({ id: threadId });
        if (!t || !Array.isArray(t.msgs)) return;
        let hit = t.msgs.indexOf(msg) >= 0 ? msg : null;
        if (!hit && msg) {
          for (let i = t.msgs.length - 1; i >= 0; i--) {
            const x = t.msgs[i];
            if (x && x.kind === kind && Number(x.at) === Number(msg.at)) { hit = x; break; }
          }
        }
        if (!hit) return;
        let changed = false;
        if (kind === 'packet' && hit.packet && !hit.packet.opened) {
          hit.packet.opened = true; hit.packet.openedAt = Date.now(); hit.packet.openedBy = 'ta'; changed = true;
        } else if (kind === 'transfer' && hit.transfer && !hit.transfer.accepted) {
          hit.transfer.accepted = true; hit.transfer.acceptedAt = Date.now(); changed = true;
        }
        if (!changed) return;
        H.saveFields(['sms']);
        if (active && active.thread && active.thread.id === t.id) paintActive();
      }, 1800 + Math.random() * 2400);
    }
    function sendMoneyMsg(kind, yuan, word) {
      const th = liveT();
      const now = Date.now();
      const msg = { from: POV ? 'them' : 'me', at: now };
      if (POV) msg.viaPhone = 1;
      if (kind === 'packet') {
        msg.kind = 'packet';
        msg.text = '[红包]';
        msg.packet = { amount: yuan, bless: word || '恭喜发财，大吉大利', opened: false, openedAt: 0, openedBy: '' };
      } else {
        msg.kind = 'transfer';
        msg.text = '[转账]';
        msg.transfer = { amount: yuan, note: word || '', accepted: false, acceptedAt: 0 };
      }
      th.msgs.push(msg);
      H.saveFields(['sms']);
      if (!POV) playSmsSendSound();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (POV) povMaybeCaught();
      if (!POV) {
        markSmsActive(contact().id);
        replyTo(kind === 'packet' ? '红包' : '转账', th);
        if (H.relay && H.relay.autoSms) {
          try { H.relay.autoSms('短信', { kind: 'text', text: msg.text }, contact().id); } catch (e) {}
        }
        settleMoneyMsg(th.id, msg, kind);
      }
    }
    let smsVoiceOn = false;
    let smsVoiceRec = null;
    function setSmsVoiceMode(on) {
      on = !!on;
      if (on === smsVoiceOn) return;
      if (!on) finishSmsVoice(false);
      smsVoiceOn = on;
      form.classList.toggle('voice-on', smsVoiceOn);
      if (smsVoiceOn) {
        if (sheet && !sheet.hidden) openEmoji(false);
        if (plusPanel && !plusPanel.hidden) hidePlus();
        try { input.blur(); } catch (e) {}
      } else {
        syncSend();
        try { input.focus(); } catch (e) {}
      }
    }
    function startSmsVoice(e) {
      if (smsVoiceRec) return;
      const bad = smsRecSupportError();
      if (bad) { if (H.toast) H.toast(bad); return; }
      const st = {
        cid: contact().id,
        y: e ? Number(e.clientY) || 0 : 0,
        recStartAt: 0, stream: null, recorder: null, chunks: [], timer: 0, cancelSlide: false
      };
      smsVoiceRec = st;
      if (voiceHold) {
        voiceHold.classList.add('rec');
        voiceHold.textContent = '正在准备…';
      }
      st.timer = setInterval(function () {
        if (smsVoiceRec !== st) return;
        if (st.recStartAt && (Date.now() - st.recStartAt) / 1000 >= 60) finishSmsVoice(false);
      }, 120);
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        if (smsVoiceRec !== st) { smsStopStream(stream); return; }
        st.stream = stream;
        if (st.cancelSlide) { finishSmsVoice(false); return; }
        try {
          const mime = smsPickAudioMime();
          const rec = mime
            ? new window.MediaRecorder(stream, { mimeType: mime })
            : new window.MediaRecorder(stream);
          rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) st.chunks.push(ev.data); };
          rec.start();
          st.recorder = rec;
          st.recStartAt = Date.now();
          if (voiceHold) voiceHold.textContent = st.cancelSlide ? '松开 取消' : '松开 发送';
        } catch (err) {
          finishSmsVoice(false);
          if (H.toast) H.toast('录音没有启动成功，请重试');
        }
      }, function (err) {
        if (smsVoiceRec !== st) return;
        finishSmsVoice(false);
        if (H.toast) H.toast(smsMicErrorText(err));
      });
    }
    function sendSmsVoice(dur, ref) {
      ref = String(ref || '').trim();
      if (!ref) return;
      const th = liveT();
      const msg = {
        from: POV ? 'them' : 'me',
        kind: 'voice',
        dur: Math.max(1, Math.min(60, Math.round(dur))),
        audio: ref,
        text: '语音',
        at: Date.now()
      };
      if (POV) msg.viaPhone = 1;
      if (pendingQuote) {
        msg.quote = { from: pendingQuote.from, text: pendingQuote.text };
        if (pendingQuote.viaPhone) msg.quote.viaPhone = 1;
        if (pendingQuote.fwdVia) msg.quote.fwdVia = pendingQuote.fwdVia;
      }
      th.msgs.push(msg);
      clearQuote();
      H.saveFields(['sms']);
      if (!POV) playSmsSendSound();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', msg, th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (POV) povMaybeCaught();
      if (!POV) {
        markSmsActive(contact().id);
        if (H.relay && H.relay.autoSms) {
          try { H.relay.autoSms('短信', { kind: 'voice', dur: msg.dur, audio: msg.audio, text: '语音' }, contact().id); } catch (e) {}
        }
        replyTo('语音', th);
      }
    }
    function finishSmsVoice(commit) {
      const st = smsVoiceRec;
      if (!st) return;
      smsVoiceRec = null;
      if (st.timer) { clearInterval(st.timer); st.timer = 0; }
      if (voiceHold) {
        voiceHold.classList.remove('rec');
        voiceHold.textContent = '按住 说话';
      }
      const dur = st.recStartAt ? (Date.now() - st.recStartAt) / 1000 : 0;
      const activeRec = st.recorder && st.recorder.state !== 'inactive' ? st.recorder : null;
      const cancel = !commit || st.cancelSlide;
      if (cancel || dur < 0.6 || !activeRec) {
        if (activeRec) { try { activeRec.onstop = null; activeRec.stop(); } catch (e) {} }
        smsStopStream(st.stream);
        if (!cancel && !activeRec) { if (H.toast) H.toast('正在打开麦克风，请按住说话再松开'); }
        else if (!cancel && dur < 0.6) { if (H.toast) H.toast('按住说话，松开发送'); }
        return;
      }
      const sec = Math.min(60, Math.max(1, Math.round(dur)));
      const cid = st.cid;
      const stopped = new Promise(function (resolve) {
        activeRec.onstop = function () {
          const chunks = st.chunks.slice();
          const mime = activeRec.mimeType || 'audio/webm';
          smsStopStream(st.stream);
          resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
        };
        try { activeRec.stop(); } catch (e) { smsStopStream(st.stream); resolve(null); }
      });
      stopped.then(function (blob) {
        if (!blob || !blob.size) { if (H.toast) H.toast('没录到声音，请重试'); return; }
        return smsBlobToDataURL(blob).then(function (data) {
          if (!data) { if (H.toast) H.toast('语音保存失败，请重试'); return; }
          const ref = smsHoldMedia(data, 'sms-voice');
          if (!ref) { if (H.toast) H.toast('语音保存失败，请重试'); return; }
          if (!el.isConnected || contact().id !== cid) return;
          sendSmsVoice(sec, ref);
        });
      });
    }
    if (voiceHold) {
      voiceHold.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        try { if (voiceHold.setPointerCapture && e.pointerId != null) voiceHold.setPointerCapture(e.pointerId); } catch (err) {}
        startSmsVoice(e);
      });
      voiceHold.addEventListener('pointermove', function (e) {
        if (!smsVoiceRec) return;
        const dy = (Number(e.clientY) || 0) - smsVoiceRec.y;
        const cancel = dy < -56;
        if (cancel !== smsVoiceRec.cancelSlide) {
          smsVoiceRec.cancelSlide = cancel;
          voiceHold.textContent = cancel ? '松开 取消' : '松开 发送';
        }
      });
      voiceHold.addEventListener('pointerup', function (e) {
        if (!smsVoiceRec) return;
        e.preventDefault();
        finishSmsVoice(true);
      });
      voiceHold.addEventListener('pointercancel', function () { if (smsVoiceRec) finishSmsVoice(false); });
      voiceHold.addEventListener('contextmenu', function (e) { if (smsVoiceRec) e.preventDefault(); });
    }
    if (voiceKb) voiceKb.addEventListener('click', function () { setSmsVoiceMode(false); });
    smsVoiceCloser = function () { finishSmsVoice(false); };
    function sendImageFile(file) {
      if (!file) return;
      smsCompressFile(file, 1280, 0.82).then(function (dataUrl) {
        const ref = smsHoldMedia(dataUrl, 'sms-img');
        const th = liveT();
        const msg = { from: POV ? 'them' : 'me', kind: 'image', img: ref, text: '图片', at: Date.now() };
        if (POV) msg.viaPhone = 1;
        th.msgs.push(msg);
        H.saveFields(['sms']);
        if (!POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
          try { H.msgActions.autoSaveToAlbum(ref, '短信图片'); } catch (e) {}
        }
        if (!POV) playSmsSendSound();
        if (!POV && H.social && H.social.onUserMessage) {
          try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
        }
        if (active) active.forceBottom = true;
        paintActive();
        if (POV) povMaybeCaught();
        if (!POV) {
          markSmsActive(contact().id);
          if (H.relay && H.relay.autoSms) {
            try { H.relay.autoSms('短信', { kind: 'image', img: ref, text: '图片' }, contact().id); } catch (e) {}
          }
          replyTo('表情', th);
        }
      }, function (err) {
        if (H.toast) H.toast(err && err.message === 'too big' ? '图片太大了，换一张小一点的' : '图片读取失败，换一张试试');
      });
    }
    function sendVideoFile(file) {
      if (!file) return;
      const V = window.Y && window.Y.video;
      if (!V || !V.mimeOk(file)) { if (H.toast) H.toast('请选择视频文件'); return; }
      const th = liveT();
      V.roomNote(file.size).then(function (note) {
        if (note) { if (H.toast) H.toast(note); return null; }
        if (H.toast) H.toast('正在处理视频…', 1200);
        return V.peek(file).then(function (meta) {
          return V.save(file, meta && meta.poster, 'sms-video').then(function (saved) {
            const msg = { from: POV ? 'them' : 'me', kind: 'video', img: saved.video, poster: saved.poster, dur: meta ? (Number(meta.dur) || 0) : 0, text: '视频', at: Date.now() };
            if (POV) msg.viaPhone = 1;
            th.msgs.push(msg);
            H.saveFields(['sms']);
            if (!POV && H.msgActions && H.msgActions.autoSaveToAlbum) {
              try { H.msgActions.autoSaveToAlbum(saved.video, '短信视频', { kind: 'video', thumb: saved.poster }); } catch (e) {}
            }
            if (!POV) playSmsSendSound();
            if (!POV && H.social && H.social.onUserMessage) {
              try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
            }
            if (active) active.forceBottom = true;
            paintActive();
            if (POV) povMaybeCaught();
            if (!POV) {
              markSmsActive(contact().id);
              if (H.relay && H.relay.autoSms) {
                try { H.relay.autoSms('短信', { kind: 'video', img: saved.video, text: '视频' }, contact().id); } catch (e) {}
              }
              replyTo('视频', th);
            }
          });
        });
      }).catch(function () { if (H.toast) H.toast('这段视频没发出去，可能太大或格式不支持'); });
    }
    const videoInp = $('#sms-video', el);
    if (videoInp) {
      videoInp.addEventListener('change', function () {
        const f = videoInp.files && videoInp.files[0];
        try { videoInp.value = ''; } catch (e) {}
        if (f) sendVideoFile(f);
      });
    }
    [fileInp, camInp].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener('change', function () {
        const f = inp.files && inp.files[0];
        try { inp.value = ''; } catch (e) {}
        if (f) sendImageFile(f);
      });
    });
    if (log) log.addEventListener('click', function (e) {
      const card = e.target.closest ? e.target.closest('[data-sms-money]') : null;
      if (!card) return;
      e.preventDefault();
      const ai = Number(card.dataset.i);
      const kind = card.dataset.smsMoney;
      if (kind === 'packet' || kind === 'transfer') openSmsCardInfo(ai, kind);
    });
    if (plusPanel) plusPanel.addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('[data-sms-plus]') : null;
      if (!b) return;
      e.preventDefault();
      const act = b.dataset.smsPlus;
      hidePlus();
      if (act === 'voice') {
        setSmsVoiceMode(true);
        return;
      }
      if (smsVoiceOn) setSmsVoiceMode(false);
      if (act === 'image' || act === 'camera' || act === 'video') {
        const inp = act === 'camera' ? camInp : (act === 'video' ? videoInp : fileInp);
        if (!inp) return;
        try { inp.value = ''; } catch (err) {}
        inp.click();
      } else if (act === 'packet' || act === 'transfer') {
        openSmsMoneySend(act);
      } else if (act === 'poke') {
        openSmsPoke();
      } else if (act === 'sticker') {
        openEmoji(true, 'sticker');
      } else if (act === 'gift' || act === 'music' || act === 'snow' || act === 'wenxin' || act === 'touch') {
        openSmsQuick(act);
      } else if (act === 'fav') {
        const cc = contact();
        if (POV) { if (H.toast) H.toast('请到桌面短信里使用收藏'); }
        else if (typeof H.openFavPicker === 'function') H.openFavPicker({ box: 'sms', cid: cc.id || 'ta', name: cc.name || '联系人' });
        else if (H.toast) H.toast('收藏功能还没准备好');
      }
    });
    plus.addEventListener('click', function () {
      if (plusPanel && plusPanel.hidden) showPlus();
      else if (plusPanel) hidePlus();
      else openEmoji(sheet.hidden);
    });
    $('#se-close', el).addEventListener('click', function () { openEmoji(false); });
    if (seMode) seMode.addEventListener('click', function () {
      emojiAutoClose = !emojiAutoClose;
      saveEmojiAutoClose(emojiAutoClose);
      updateEmojiMode();
    });
    if (seBooks) seBooks.addEventListener('click', function (e) {
      const b = e.target.closest('[data-book]');
      if (!b) return;
      const book = b.dataset.book === 'added' ? 'added' : 'preset';
      if (book === emojiBook) return;
      saveEmojiPos();
      emojiBook = book;
      emojiActive = 0;
      emojiCats = buildEmojiCats();
      emojiActive = emojiDefaultCat();
      const entry = restoreEmojiCatPos(emojiCats[emojiActive]);
      drawEmoji();
      if (entry) restoreEmojiScroll(Number(entry.scroll) || 0);
      saveEmojiPos();
    });
    if (seStyle) seStyle.addEventListener('click', function () {
      emojiBig = !emojiBig;
      saveEmojiBig(emojiBig);
      updateEmojiStyle();
    });
    packsEl.addEventListener('click', function (e) {
      const b = e.target.closest('[data-pack]');
      if (!b) return;
      const i = Number(b.dataset.pack);
      if (!(i >= 0) || i === emojiActive) return;
      saveEmojiPos();
      emojiActive = i;
      closeEmojiGpick();
      const entry = restoreEmojiCatPos(emojiCats[emojiActive]);
      drawEmoji();
      if (entry) restoreEmojiScroll(Number(entry.scroll) || 0);
      saveEmojiPos();
    });
    gridEl.addEventListener('click', function (e) {
      const b = e.target.closest('.se-item');
      if (!b) return;
      const item = emojiFlat[Number(b.dataset.i)];
      if (!item) return;
      sendEmoji(item);
      if (emojiAutoClose) hideEmoji();
    });
    if (seGroups) seGroups.addEventListener('click', function (e) {
      const more = e.target.closest('[data-gpick-open]');
      if (more) { openEmojiGpick(); return; }
      const chip = e.target.closest('[data-gname]');
      if (!chip) return;
      const name = chip.dataset.gname || 'all';
      if (name === emojiGroup) return;
      emojiGroup = name;
      drawEmoji();
      saveEmojiPos();
    });
    if (seGpick) seGpick.addEventListener('click', function (e) {
      if (e.target.closest('.se-gpick-x')) { closeEmojiGpick(); return; }
      const row = e.target.closest('[data-gpick-set]');
      if (!row) return;
      emojiGroup = row.dataset.gpickSet || 'all';
      closeEmojiGpick();
      drawEmoji();
      saveEmojiPos();
    });
    if (seGpickQ) seGpickQ.addEventListener('input', function () {
      paintEmojiGpick(seGpickQ.value);
    });
    gridEl.addEventListener('scroll', function () {
      scheduleSaveEmojiPos();
      maybeEmojiMore();
    }, { passive: true });
    /* 点到表情面板或快捷面板外面（消息区、输入框、空白）就收起；不抢输入焦点。
       输入栏内的点击不在 pointerdown 立刻收面板：面板是流内元素，收起的瞬间输入栏会下移，
       手指抬起时已经不在输入框上，安卓 Chrome 就不给焦点、键盘弹不出来。
       输入栏里的点击改由 focusin / click 接管（焦点先落到输入框，再收起面板）。 */
    smsRoot.addEventListener('pointerdown', function (e) {
      const inComposer = !!(form && form.contains(e.target));
      if (!sheet.hidden && !sheet.contains(e.target) && !plus.contains(e.target) && !inComposer) hideEmoji();
      if (plusPanel && !plusPanel.hidden && !plusPanel.contains(e.target) && !plus.contains(e.target) && !inComposer) hidePlus();
    });
    if (form) {
      form.addEventListener('focusin', function () {
        if (sheet && !sheet.hidden) hideEmoji();
        if (plusPanel && !plusPanel.hidden) hidePlus();
      });
      form.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('#sms-plus')) return;
        if (sheet && !sheet.hidden) hideEmoji();
        if (plusPanel && !plusPanel.hidden) hidePlus();
      });
    }
    /* 个别内核在面板收起 / 布局变化后不把点击算作聚焦：click 里补一次 focus，仍在用户手势内弹键盘 */
    if (input) {
      input.addEventListener('click', function () {
        if (document.activeElement !== input) { try { input.focus(); } catch (e) {} }
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (smsVoiceOn) return;
      const v = input.value.trim();
      if (!v) return;
      if (!sheet.hidden) openEmoji(false);
      if (plusPanel && !plusPanel.hidden) hidePlus();
      input.value = '';
      syncSend();
      const msg = { from: POV ? 'them' : 'me', text: v, at: Date.now() };
      if (POV) msg.viaPhone = 1;
      if (pendingQuote) {
        msg.quote = { from: pendingQuote.from, text: pendingQuote.text };
        if (pendingQuote.kind === 'image' && pendingQuote.img) {
          msg.quote.kind = 'image';
          msg.quote.img = pendingQuote.img;
          if (pendingQuote.sticker) msg.quote.sticker = 1;
        }
        if (pendingQuote.viaPhone) msg.quote.viaPhone = 1;
        if (pendingQuote.fwdVia) msg.quote.fwdVia = pendingQuote.fwdVia;
      }
      const th = liveT();
      th.msgs.push(msg);
      th.xDraft = '';
      clearQuote();
      H.saveFields(['sms']);
      if (!POV) playSmsSendSound();
      if (!POV && H.social && H.social.onUserMessage) {
        try { H.social.onUserMessage('sms', th.msgs[th.msgs.length - 1], th.msgs, contact().id); } catch (e) {}
      }
      if (active) active.forceBottom = true;
      paintActive();
      if (POV) povMaybeCaught();
      if (!POV) {
        markSmsActive(contact().id);
        replyTo(v, th);
        if (H.relay && H.relay.autoSms) H.relay.autoSms('短信', v, contact().id);
      }
      input.focus();
    });

    input.addEventListener('keydown', function (e) {
      const enter = e.key === 'Enter' || e.keyCode === 13;
      if (!enter) return;
      if (e.isComposing) { e.preventDefault(); return; }
      e.preventDefault();
      /* 旧 Safari（iOS < 16）/ 旧 WebView 没有 requestSubmit，
         以前这里的守卫直接跳过导致输入被吞、键盘发送无反应。 */
      if (window.Y && window.Y.util && typeof window.Y.util.submitForm === 'function') {
        window.Y.util.submitForm(form);
      } else if (typeof form.requestSubmit === 'function') {
        try { form.requestSubmit(); } catch (err) {}
      } else {
        const ev = document.createEvent('Event');
        ev.initEvent('submit', true, true);
        form.dispatchEvent(ev);
      }
    });
  }

  /* 联系人主动发来的消息：短信页开着就实时接上 */
  window.addEventListener('yanio:contact-message', function (e) {
    if (!active || !active.thread || !e.detail) return;
    if (e.detail.id !== active.thread.id) return;
    active.forceBottom = true;
    paintActive();
  });

  /* 短信页自己的联系人变了（通知点击 / 删联系人回落 / 多窗口切换）：
     短信面板渲染时会把联系人对象捕获在 active 里，必须重建面板才能让
     显示、发送、截图、转发归属全部换成新联系人，别继续停在旧会话里。 */
  function reloadSmsForContext() {
    if (POV) return;
    if (!H || H.current !== 'sms' || !H.panel || H.panel.hidden) return;
    if (!document.querySelector('.sms-app')) return;
    try { if (typeof H.openApp === 'function') H.openApp('sms'); } catch (e) {}
  }
  window.addEventListener('yanio:context-switched', function (e) {
    if (!e || !e.detail || e.detail.ctx !== 'sms') return;
    setTimeout(reloadSmsForContext, 30);
  });
  window.addEventListener('yanio:contacts-changed', function (e) {
    const r = e && e.detail && e.detail.reason;
    if (r === 'remove' || r === 'sync') setTimeout(reloadSmsForContext, 30);
  });

  /* 聊天快捷面板（礼物 / 音乐 / 雪迹 / 问心 / 触碰）发到短信框 */
  function smsThreadForCid(cid) {
    const accApi = contactsApi();
    if (accApi && typeof accApi.accountOn === 'function' && cid && !accApi.accountOn(cid, 'sms')) return null;
    try {
      if (H.ensureContactThread) return H.ensureContactThread(cid);
    } catch (e) {}
    const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : [];
    const id = 'sms-' + String(cid || (contact() || {}).id || 'ta');
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }
  function scheduleSmsWenxinAnswer(thread, wq, cid) {
    const W = window.YanioWenxinAnswer;
    if (!W || !wq) return;
    try {
      const P = window.YanioChatPerm || (window.Y && Y.chatPerm);
      if (P && typeof P.can === 'function' && !P.can('reply', 'sms', cid)) return;
    } catch (e) {}
    const ans = W.pick(wq, cid, 'sms');
    if (!ans) return;
    const due = W.dueOf(wq);
    pushThreadPending(thread, [{
      id: smsPendingId(), type: 'msg', due: Math.round(due),
      msg: { kind: 'text', text: ans.text || '' },
      wxqid: String(wq.id || ''), wxans: ans,
      wxwq: { id: wq.id, qtype: wq.qtype, qtext: wq.qtext, options: wq.options || [], config: wq.config || {}, sentAt: wq.sentAt || Date.now() }
    }]);
  }
  window.YanioWenxinReschedule = window.YanioWenxinReschedule || {};
  window.YanioWenxinReschedule.sms = {
    get: function (cid, qid) {
      const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t || isDmThread(t) || !Array.isArray(t.replyPending)) continue;
        if (cid && t.id !== 'sms-' + cid) continue;
        for (let k = 0; k < t.replyPending.length; k++) {
          const p = t.replyPending[k];
          if (p && p.wxqid === qid) return Number(p.due) || 0;
        }
      }
      return null;
    },
    set: function (cid, qid, due) {
      const list = H.S && Array.isArray(H.S.sms) ? H.S.sms : [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t || isDmThread(t) || !Array.isArray(t.replyPending)) continue;
        if (cid && t.id !== 'sms-' + cid) continue;
        for (let k = 0; k < t.replyPending.length; k++) {
          const p = t.replyPending[k];
          if (p && p.wxqid === qid) {
            p.due = Math.round(due);
            t.replyPending.sort(function (a, b) { return (Number(a.due) || 0) - (Number(b.due) || 0); });
            H.saveFields(['sms']);
            scheduleSmsBg();
            return true;
          }
        }
      }
      return false;
    }
  };
  function appendSmsQuick(detail) {
    if (!detail || !detail.payload) return false;
    const cid = String(detail.cid || (contact() || {}).id || 'ta');
    const thread = smsThreadForCid(cid);
    if (!thread || !Array.isArray(thread.msgs)) return false;
    const p = detail.payload;
    const from = detail.from === 'ta' ? 'them' : 'me';
    const at = Date.now();
    const msg = { from: from, at: at };
    const kind = String(p.kind || 'text');
    const imgRef = String(p.src || p.img || '');
    if (imgRef) {
      msg.kind = 'image';
      msg.img = /^data:image\//i.test(imgRef) ? (smsHoldMedia(imgRef, 'sms-img') || imgRef) : imgRef;
      msg.text = String(p.text || p.caption || '图片').slice(0, 80) || '图片';
      if (p.snow) msg.snow = 1;
      if (p.sticker) msg.sticker = 1;
    } else if (kind === 'gift') {
      msg.kind = 'gift';
      msg.text = String(p.text || '[礼物]').slice(0, 120);
      if (p.gift && typeof p.gift === 'object') msg.gift = Object.assign({}, p.gift);
    } else if (kind === 'music') {
      msg.kind = 'music';
      msg.text = String(p.text || '[音乐]').slice(0, 160);
      if (p.music && typeof p.music === 'object') msg.music = Object.assign({}, p.music);
    } else if (kind === 'wenxin') {
      msg.kind = 'wenxin';
      msg.text = String(p.text || '[问心]').slice(0, 160);
      msg.wxcid = cid;
      if (p.wenxin && typeof p.wenxin === 'object') msg.wenxin = Object.assign({}, p.wenxin);
    } else if (kind === 'touch') {
      msg.kind = 'touch';
      msg.text = String(p.text || '[触碰]').slice(0, 160);
      if (p.touch && typeof p.touch === 'object') msg.touch = Object.assign({}, p.touch);
    } else if (kind === 'packet' || kind === 'transfer') {
      msg.kind = kind;
      msg.text = String(p.text || (kind === 'packet' ? '[红包]' : '[转账]'));
      if (kind === 'packet' && p.packet) msg.packet = Object.assign({}, p.packet);
      if (kind === 'transfer' && p.transfer) msg.transfer = Object.assign({}, p.transfer);
    } else {
      msg.text = String(p.text || '').trim();
      if (kind === 'emoji') msg.kind = 'emoji';
    }
    if (!msg.text && !msg.img) return false;
    if (from === 'them') {
      for (let k = thread.msgs.length - 1; k >= 0; k--) {
        const old = thread.msgs[k];
        if (old && old.from === 'me' && !old.readAt) old.readAt = at;
      }
    }
    thread.msgs.push(msg);
    H.saveFields(['sms']);
    if (from === 'me') {
      markSmsActive(cid);
      playSmsSendSound();
      if (msg.kind === 'image' && H.msgActions && H.msgActions.autoSaveToAlbum) {
        try { H.msgActions.autoSaveToAlbum(msg.img, msg.text || '短信图片'); } catch (e) {}
      }
      try {
        if (H.social && H.social.onUserMessage) H.social.onUserMessage('sms', msg, thread.msgs, cid);
      } catch (e) {}
      if (msg.kind === 'wenxin') {
        scheduleSmsWenxinAnswer(thread, msg.wenxin, cid);
      } else if (msg.kind === 'music' && msg.music && (msg.music.invite || msg.music.inviteId)) {
        /* 一起听邀请由音乐模块按概率答复并更新卡片状态 */
      } else if (msg.kind !== 'touch' && msg.kind !== 'gift') {
        const replyKey = msg.kind === 'image' ? '表情' : (msg.kind === 'text' ? msg.text : (msg.kind === 'packet' ? '红包' : (msg.kind === 'transfer' ? '转账' : kind)));
        replyTo(replyKey || '消息', thread);
      }
      if (H.relay && H.relay.autoSms) {
        try {
          H.relay.autoSms('短信', msg.kind === 'image' ? { kind: 'image', img: msg.img, text: msg.text } : { kind: msg.kind || 'text', text: msg.text }, cid);
        } catch (e) {}
      }
    }
    if (active && active.thread && active.thread.id === thread.id) {
      active.forceBottom = true;
      paintActive();
    }
    return true;
  }
  window.addEventListener('yanio:sms-quick-send', function (e) {
    const d = e && e.detail;
    if (!d || !d.payload) return;
    if (appendSmsQuick(d)) d.handled = true;
  });
  /* 回复设置改了心跳显示权限：开着的短信会话立即重画（增删心标） */
  let smsHeartRepaint = 0;
  function onSmsHeartPerm() {
    if (POV || !active || !active.log) return;
    const now = Date.now();
    if (now - smsHeartRepaint < 80) return;
    smsHeartRepaint = now;
    try { paintActive(true); } catch (e) {}
  }
  window.addEventListener('storage', function (e) {
    if (e && e.key === 'yanio.chatperm.v1') onSmsHeartPerm();
  });
  document.addEventListener('yanio:chatperm', onSmsHeartPerm);

  /* 后台到点补发：注册在 contacts.js 之后，模块常驻；关面板 / 刷新后按 replyPending 补落到对应线程 */
  if (!POV && typeof window !== 'undefined') {
    try { scheduleSmsBg(); } catch (e) {}
    setTimeout(function () { try { smsBgRun(); } catch (e) {} }, 1200);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { try { smsBgRun(); } catch (e) {} }
    });
    window.addEventListener('focus', function () { try { smsBgRun(); } catch (e) {} });
    window.addEventListener('pageshow', function () { try { smsBgRun(); } catch (e) {} });
    window.addEventListener('storage', function (e) {
      if (e && e.key === 'yanio.glass.home.v1') { try { scheduleSmsBg(); } catch (err) {} }
    });
    window.addEventListener('yanio-state-write', function (e) {
      if (e && e.detail && e.detail.key === 'yanio.glass.home.v1') { try { scheduleSmsBg(true); } catch (err) {} }
    });
  }
  /* 七聊天框通话结束：往对应短信会话补一条居中系统行（当前开着就顺手重画） */
  function appendCallSysLine(cid, text, at) {
    if (!cid || !H.S) return;
    const ts = Number(at) || Date.now();
    if (!Array.isArray(H.S.sms)) H.S.sms = [];
    const id = 'sms-' + String(cid);
    let t = H.S.sms.find(function (x) { return x && x.id === id && !isDmThread(x); });
    if (!t) {
      const C = contactsApi();
      const nm = (C && typeof C.name === 'function' && C.name(cid, 'sms')) || contact().name || '联系人';
      t = { id: id, ch: 'sms', name: nm, msgs: [] };
      H.S.sms.unshift(t);
    }
    if (!Array.isArray(t.msgs)) t.msgs = [];
    t.msgs.push({
      id: 'call-' + ts.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      from: 'sys', kind: 'call', text: String(text || ''), at: ts
    });
    H.saveFields(['sms']);
    if (active && active.thread && active.thread.id === t.id) {
      active.forceBottom = true;
      try { paintActive(); } catch (e) {}
    }
  }
  if (!POV && window.YanioChatCall && typeof window.YanioChatCall.registerLogger === 'function') {
    window.YanioChatCall.registerLogger('sms', function (info) {
      if (info && info.cid) appendCallSysLine(info.cid, info.text, info.at);
    });
  }
  H.register('sms', { title: '短信', build: buildSms });
})();
