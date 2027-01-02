/* yanio · 收藏
   桌面：只放我收藏的（聊天 / 短信 / 私信 / 动态）；
   查手机（H.pov==='ta'）：放联系人的收藏，按「TA 收藏我发的 / TA 收藏自己的」分开，
   消息和动态都分开显示。消息 / 动态字段：
     fav       我收藏的（聊天 / 短信 / 私信 / 动态共用）
     taFav     联系人收藏我发的（消息 / 动态）
     taSelfFav 联系人收藏自己发的（消息 / 动态）
   旧数据只有 taFav 的：联系人发的旧消息算进「TA 收藏自己的」，展示时兼容。 */
(function () {
  const H = window.Home;
  const esc = H.esc, dayLabel = H.dayLabel;
  const Y = window.Y || {};
  const RK = Y.recordkit || {};
  const CHAT_KEY = 'yanio.chat.v1';
  const HOME_KEY = 'yanio.glass.home.v1';
  const POV = !!(H && H.pov === 'ta');
  let favState = RK.createState();
  let favFlat = [];

  /* 收藏聚合结果缓存：每次打开都遍历所有聊天 / 短信 / 私信 / 动态很贵；
     按存储键版本号判有没有变，数据没变就直接复用上一次的聚合结果。 */
  let favDataCache = null;
  function favKeyRev(key) {
    try {
      const S = window.YanioStorage;
      if (S && typeof S.rev === 'function') {
        const r = S.rev(key);
        if (r != null) return r;
      }
    } catch (e) {}
    let raw = '';
    try { raw = localStorage.getItem(key) || ''; } catch (e) { raw = ''; }
    return raw.length + ':' + raw.slice(0, 24) + ':' + raw.slice(-32);
  }
  function favDataSig() {
    const parts = [favKeyRev(HOME_KEY), favKeyRev(CHAT_KEY), favKeyRev('yanio.contacts.v1'),
      favKeyRev('yanio.qchat.v1'), favKeyRev('yanio.vchat.v1'), favKeyRev('yanio.tchat.v1'), favKeyRev('yanio.music.v1')];
    if (POV) {
      try {
        const cid = window.Y && Y.contacts && Y.contacts.activeId ? Y.contacts.activeId() : '';
        if (cid) parts.push(favKeyRev('yanio.phone.v1.' + cid));
      } catch (e) {}
    }
    try {
      if (window.Y && Y.contacts && Y.contacts.list) {
        (Y.contacts.list() || []).forEach(function (c) {
          if (c && c.id) parts.push(c.id + ':' + favKeyRev('yanio.chat.v1.archive.' + c.id));
        });
      }
    } catch (e) {}
    return parts.join('|');
  }
  function readJsonKey(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function writeJsonKey(key, doc) {
    try {
      const raw = JSON.stringify(doc);
      localStorage.setItem(key, raw);
      try {
        window.dispatchEvent(new StorageEvent('storage', { key: key, newValue: raw, oldValue: null, storageArea: localStorage, url: location.href }));
      } catch (e) {}
      return true;
    } catch (e) { return false; }
  }

  function chatStore(){
    try {
      /* 走 store 的解析缓存：大聊天记录打开收藏 / 筛选时不再重新 JSON.parse */
      if (window.Y && Y.store && typeof Y.store.chat === 'function') {
        const d = Y.store.chat();
        if (d && typeof d === 'object') return d;
      }
    } catch (e) {}
    try { return JSON.parse(localStorage.getItem(CHAT_KEY)); } catch(e){ return null; }
  }
  function chatSave(d, cid, isRoot){
    try {
      const C = window.Y && Y.contacts;
      if (!isRoot && cid && C && C.saveChatDoc) return C.saveChatDoc(cid, d) !== false;
      localStorage.setItem(CHAT_KEY, JSON.stringify(d));
      return true;
    } catch(e){ return false; }
  }
  function allChatDocs(){
    const out = [];
    const root = chatStore();
    if (root && Array.isArray(root.messages)) out.push({ doc: root, cid: String((root.profile && root.profile.id) || ''), root: true });
    if (!POV && window.Y && Y.contacts && Y.contacts.list) {
      Y.contacts.list().forEach(function(c){
        if (!c || !c.id) return;
        if (root && root.profile && String(root.profile.id || '') === String(c.id)) return;
        let d = null;
        try { d = Y.contacts.chatDoc ? Y.contacts.chatDoc(c.id) : null; } catch(e) {}
        if (d && Array.isArray(d.messages)) out.push({ doc: d, cid: c.id, root: false });
      });
    }
    return out;
  }
  function readHome(){
    try {
      if (H && H.S && Array.isArray(H.S.sms)) return H.S;
      const d = JSON.parse(localStorage.getItem(HOME_KEY) || 'null');
      if (d && typeof d === 'object') {
        if (!Array.isArray(d.sms)) d.sms = [];
        if (!Array.isArray(d.moments)) d.moments = [];
        return d;
      }
    } catch(e) {}
    return { sms: [], moments: [] };
  }
  function saveHome(){
    try {
      if (H && H.S && typeof H.save === 'function') { H.save(); return true; }
      localStorage.setItem(HOME_KEY, JSON.stringify(readHome()));
      return true;
    } catch(e) { return false; }
  }

  function msgText(m){
    if(!m) return '[消息]';
    if(m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    if(m.kind === 'pic' || m.kind === 'image') return m.text ? '[图片] ' + m.text : '[图片]';
    if(m.kind === 'video') return '[视频]' + (m.dur ? ' ' + Math.floor(m.dur / 60) + ':' + ('0' + Math.round(m.dur % 60)).slice(-2) : '');
    if(m.kind === 'gif') return '[GIF]' + (m.text && m.text !== '[GIF]' ? ' ' + m.text : '');
    if(m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]' + (m.text && m.text !== '（语音）' ? ' ' + m.text : '');
    if(m.kind === 'sticker') return '[表情] ' + (m.text || '');
    if(m.kind === 'card') return String((m.card && m.card.quote) || m.text || '').replace(/\n/g, ' ');
    return m.text || '[消息]';
  }
  function postText(m){
    if(!m) return '[动态]';
    let out = '';
    if(m.shot) out += '[截图] ';
    else if(m.video) out += '[视频] ';
    else if(m.photo) out += '[图片] ';
    out += String(m.text || '').trim();
    return out.trim() || '[动态]';
  }

  function names(chat){
    const p = (chat && chat.profile) || {};
    const taName = String(p.name || '').trim() || '联系人';
    const me = String(p.me || '').trim();
    const meName = (!me || me === '我' || me === '序') ? '用户' : me;
    return { taName, meName, cid: String(p.id || '') };
  }
  function contactNameOf(cid, fallback){
    try { if(cid && window.Y && Y.contacts && Y.contacts.name){ const n = Y.contacts.name(cid, 'sms'); if(n) return n; } } catch(e){}
    return fallback || '';
  }

  /* 收集四个来源的收藏候选（联系人手机视角只看当前联系人的会话 / 动态） */
  function collect(chat, home, skipHome){
    const items = [];
    const n = names(chat);
    let activeCid = '';
    try {
      if (POV && window.Y && Y.contacts) activeCid = String(Y.contacts.activeId() || '');
      else if (POV && chat && chat.profile) activeCid = String(chat.profile.id || '');
    } catch (e) {}
    function legacyOwnerForName(name) {
      const nm = String(name || '').trim();
      try {
        const C = window.Y && Y.contacts;
        const list = C && C.list ? (C.list() || []) : [];
        if (!list.length) return activeCid;
        const defaultId = String((list[0] && list[0].id) || '');
        const hits = list.filter(function (c) {
          return c && c.id && (String(c.name || '') === nm || (C.name && (String(C.name(c.id, 'moments') || '') === nm || String(C.name(c.id, 'sms') || '') === nm || String(C.name(c.id, 'chat') || '') === nm)));
        });
        if (hits.length === 1) return String(hits[0].id);
        if (hits.length > 1) {
          return hits.some(function (c) { return String(c.id) === defaultId; }) ? defaultId : '';
        }
        return defaultId;
      } catch (e) { return activeCid; }
    }
    function threadOwned(t) {
      if (!POV || !activeCid) return true;
      const m = /^(?:sms|dm)-(.+)$/.exec(String(t && t.id || ''));
      return !m || m[1] === activeCid;
    }
    function pushMsg(m, store, source, thread, idx, cname, cid){
      if(!m) return;
      const senderUser = m.from === 'me';
      const favAtUser = Number(m.fav) || 0;
      const favAtTaMine = senderUser ? (Number(m.taFav) || 0) : 0;
      const favAtTaSelf = !senderUser ? (Number(m.taSelfFav) || Number(m.taFav) || 0) : 0;
      /* 收藏页只展示有收藏标记的消息：普通消息不建对象，大存档下省掉几百次分配 / 排序 */
      if (!favAtUser && !favAtTaMine && !favAtTaSelf) return;
      items.push({
        type: 'msg', store: store, source: source,
        ref: m, thread: thread, idx: idx,
        contactName: cname || n.taName, cid: cid || '', 
        senderUser: senderUser, viaPhone: !!m.viaPhone,
        at: Number(m.at) || 0,
        text: msgText(m),
        favAtUser: favAtUser,
        favAtTaMine: favAtTaMine,
        favAtTaSelf: favAtTaSelf,
        byUser: m.taFavBy === 'me' || m.taSelfFavBy === 'me'
      });
    }
    (chat && Array.isArray(chat.messages) ? chat.messages : []).forEach(function(m){
      if(m) pushMsg(m, 'chat', '聊天', null, -1, n.taName, n.cid);
    });
    if (skipHome) return { items: items, names: n };
    (home.sms || []).forEach(function(t){
      if(!t || !Array.isArray(t.msgs)) return;
      if(!/^(sms|dm)-/.test(String(t.id || ''))) return;
      if(!threadOwned(t)) return;
      const isDm = t.ch === 'dm' || String(t.id || '').indexOf('dm-') === 0;
      const tm = /^(?:sms|dm)-(.+)$/.exec(String(t.id || ''));
      const cname = contactNameOf(tm && tm[1], t.name || n.taName);
      t.msgs.forEach(function(m, idx){
        if(m) pushMsg(m, isDm ? 'dm' : 'sms', isDm ? '私信' : '短信', t, idx, cname, tm && tm[1] || '');
      });
    });
    (home.moments || []).forEach(function(m){
      if(!m) return;
      if(POV && activeCid && m.by){
        /* 有 byId 就只认 byId；旧动态没有 byId 才按默认/唯一名字归属，避免同名联系人互相串收藏 */
        const okOwn = m.byId ? String(m.byId) === String(activeCid) : legacyOwnerForName(m.by) === String(activeCid);
        if(!okOwn) return;
      }
      const contactOwn = !!m.by;
      let favMineVal = Number(m.taFav) || 0;
      if (POV && activeCid && !contactOwn) {
        const map = m.taFavByContact && typeof m.taFavByContact === 'object' ? m.taFavByContact : null;
        if (map && map[activeCid]) favMineVal = Number(map[activeCid]) || 0;
        else if (activeCid !== 'ta') favMineVal = 0;
      }
      const favAtUser = Number(m.fav) || 0;
      const favAtTaMine = !contactOwn ? favMineVal : 0;
      const favAtTaSelf = contactOwn ? (Number(m.taSelfFav) || Number(m.taFav) || 0) : 0;
      if (!favAtUser && !favAtTaMine && !favAtTaSelf) return;
      items.push({
        type: 'post', store: 'moment', source: '动态',
        contactName: m.by ? contactNameOf(m.byId, m.by || n.taName) : (POV && activeCid ? contactNameOf(activeCid, n.taName) : n.taName),
        cid: m.byId ? String(m.byId) : (POV && activeCid ? activeCid : ''),
        ref: m, at: Number(m.at) || 0,
        senderUser: !contactOwn,
        viaPhone: !!m.viaPhone,
        viaSender: m.viaSender || '',
        text: postText(m),
        favAtUser: favAtUser,
        favAtTaMine: favAtTaMine,
        favAtTaSelf: favAtTaSelf,
        byUser: m.taFavBy === 'me' || m.taSelfFavBy === 'me'
      });
    });
    return { items: items, names: n };
  }

  function speakerName(it, nm){
    const contactN = it.contactName || nm.taName;
    /* viaPhone：账号不是按键人，实际说话的是对方；动态内容按 viaSender 写真实操作人 */
    if(it.viaPhone && it.viaSender){
      if(it.viaSender === 'user') return nm.meName;
      if(it.viaSender === 'contact') return contactNameOf(it.ref && it.ref.viaSenderId, it.ref && it.ref.viaSenderName || contactN);
    }
    const userAccount = it.senderUser;
    const actualUser = it.viaPhone ? !userAccount : userAccount;
    return actualUser ? nm.meName : contactN;
  }
  function favAtOf(it, mode){
    if(mode === 'user') return it.favAtUser;
    if(mode === 'mine') return it.favAtTaMine;
    return it.favAtTaSelf;
  }

  function byFav(mode){
    return function(a, b){ return favAtOf(b, mode) - favAtOf(a, mode); };
  }

  function cardHtml(it, i, mode, nm, parsed){
    const favAt = favAtOf(it, mode);
    const who = speakerName(it, nm);
    const seal = (mode === 'user' ? nm.meName : nm.taName).slice(0, 1);
    const label = mode === 'user'
      ? it.source
      : it.source + (mode === 'mine' ? ' · TA 收藏我发的' : ' · TA 收藏自己的');
    const byBit = mode !== 'user' && it.byUser ? ' · 由 ' + nm.meName + ' 收藏' : '';
    const viaBit = it.viaPhone ? '<i class="favc-via">由 ' + esc(who) + ' 发送</i>' : '';
    const jump = it.type === 'post' ? 'post:' + String(it.ref.id || '') : it.ref.id ? 'chat:' + it.ref.id : '';
    const hi = function (v) { return parsed ? RK.highlight(v, parsed) : esc(v); };
    return '<div class="rp-card favc">' +
      '<button class="favc-main" type="button" data-fjump="' + esc(jump) + '" data-fkey="' + i + '">' +
        '<span class="favc-top"><span class="favc-tag">' + hi(label) + '</span><span class="favc-no">NO.' + String(i + 1).padStart(3, '0') + '</span></span>' +
        '<span class="favc-quote">「' + hi(it.text) + '」</span>' +
        '<span class="favc-foot"><span>' + hi(who) + (it.type === 'post' ? ' 发的' : ' 说的') + ' · ' + esc(dayLabel(favAt || it.at)) + esc(byBit) + '</span>' + viaBit + '<span class="favc-seal">' + esc(seal) + '</span></span>' +
      '</button>' +
      '<button class="favc-star" type="button" data-unfav="' + i + '" data-mode="' + mode + '" aria-label="取消收藏" title="取消收藏">★</button>' +
    '</div>';
  }

  /* 清掉一条收藏；返回是否成功 */
  function clearFav(it, mode){
    if(!it) return false;
    if (POV && it.phoneFavKey) {
      try {
        const d = window.Y && Y.phoneData && typeof Y.phoneData.get === 'function' ? Y.phoneData.get() : null;
        if (d && d.boxFavs && typeof d.boxFavs === 'object') {
          delete d.boxFavs[it.phoneFavKey];
          try { if (typeof Y.phoneData.save === 'function') Y.phoneData.save(); } catch (e) {}
          return true;
        }
      } catch (e) {}
      return false;
    }
    if(it.store === 'tchat'){
      const doc = readJsonKey('yanio.tchat.v1');
      const arr = doc && doc.chats && doc.chats[it.cid] && doc.chats[it.cid].messages;
      if(!Array.isArray(arr)) return false;
      const m = arr.filter(function(x){ return x && x.id === it.ref.id; })[0];
      if(!m) return false;
      if(mode === 'user') delete m.fav;
      else { delete m.taFav; delete m.taFavBy; delete m.taSelfFav; delete m.taSelfFavBy; }
      return writeJsonKey('yanio.tchat.v1', doc);
    }
    if(it.store === 'qchat' || it.store === 'vchat' || it.store === 'music'){
      const key = it.store === 'qchat' ? 'yanio.qchat.v1' : (it.store === 'vchat' ? 'yanio.vchat.v1' : 'yanio.music.v1');
      const doc = readJsonKey(key);
      let arr = null;
      if(it.store === 'qchat') arr = doc && doc.threads && doc.threads[it.cid] && doc.threads[it.cid].msgs;
      else if(it.store === 'vchat') arr = doc && doc.chats && doc.chats[it.cid];
      else arr = doc && doc.dms && doc.dms[it.cid] && doc.dms[it.cid].messages;
      if(!Array.isArray(arr)) return false;
      const m = arr.filter(function(x){ return x && x.id === it.ref.id; })[0];
      if(!m) return false;
      if(mode === 'user') delete m.fav;
      else { delete m.taFav; delete m.taFavBy; delete m.taSelfFav; delete m.taSelfFavBy; }
      return writeJsonKey(key, doc);
    }
    if(it.store === 'chat'){
      const docs = allChatDocs();
      let hitDoc = null, hitMsg = null;
      for (let i = 0; i < docs.length; i++) {
        const m = (docs[i].doc.messages || []).filter(function(x){ return x && x.id === it.ref.id; })[0];
        if (m) { hitDoc = docs[i]; hitMsg = m; break; }
      }
      if(!hitDoc || !hitMsg) return false;
      const m = hitMsg;
      if(mode === 'user') delete m.fav;
      else if(mode === 'mine') { delete m.taFav; delete m.taFavBy; }
      else { delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
      return chatSave(hitDoc.doc, hitDoc.cid, hitDoc.root);
    }
    const home = readHome();
    if(it.store === 'moment'){
      const m = (home.moments || []).filter(function(x){ return x && x.id === it.ref.id; })[0];
      if(!m) return false;
      if(mode === 'user') delete m.fav;
      else if(mode === 'mine') {
        if (m.taFavByContact && typeof m.taFavByContact === 'object' && it.cid) delete m.taFavByContact[it.cid];
        if (!it.cid || it.cid === 'ta') { delete m.taFav; delete m.taFavBy; }
        if (!m.byId && !it.cid) { delete m.taFav; delete m.taFavBy; }
      }
      else { delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
      return saveHome();
    }
    const t = (home.sms || []).filter(function(x){ return x && x.id === it.thread.id; })[0];
    if(!t || !Array.isArray(t.msgs)) return false;
    let m = t.msgs[it.idx];
    if(!m || m.at !== it.at || (m.text || '') !== (it.ref.text || '')){
      /* 索引变了就按内容回找 */
      m = t.msgs.filter(function(x){
        if(!x) return false;
        return (x.at || 0) === it.at && String(x.text || '') === String(it.ref.text || '') && x.from === it.ref.from;
      })[0];
    }
    if(!m) return false;
    if(mode === 'user') delete m.fav;
    else if(mode === 'mine') { delete m.taFav; delete m.taFavBy; }
    else { delete m.taSelfFav; delete m.taSelfFavBy; delete m.taFav; delete m.taFavBy; }
    return saveHome();
  }

  /* qchat / vchat / 音乐私信 里收藏的消息：各自存自己的本地库，这里汇总进桌面收藏 */
  function qchatText(m){
    if(!m || m.recalled) return '';
    if(m.kind === 'video') return '[视频]' + (m.dur ? ' ' + Math.floor(m.dur / 60) + ':' + ('0' + Math.round(m.dur % 60)).slice(-2) : '');
    if(m.kind === 'image') return m.text ? '[图片] ' + m.text : '[图片]';
    if(m.kind === 'voice') return '[语音 ' + (m.dur || 4) + '″]';
    if(m.kind === 'poke') return '[拍一拍] ' + (m.text || '');
    if(m.kind === 'packet') return '[红包] ' + ((m.packet && m.packet.bless) || m.text || '');
    if(m.kind === 'transfer') return '[转账] ' + ((m.transfer && m.transfer.note) || m.text || '');
    return String(m.text || '').trim() || '[消息]';
  }
  function vchatText(m){
    if(!m || m.recalled) return '';
    if(m.kind === 'video') return '[视频]';
    if(m.kind === 'img') return m.text ? '[图片] ' + m.text : '[图片]';
    if(m.kind === 'voice') return '[语音 ' + ((m.voice && m.voice.dur) || 1) + '″]';
    if(m.kind === 'packet') return '[红包] ' + ((m.packet && m.packet.bless) || '');
    if(m.kind === 'transfer') return '[转账] ' + ((m.transfer && m.transfer.note) || '');
    if(m.kind === 'family') return '[亲属卡]';
    if(m.kind === 'gift') return '[礼物] ' + ((m.gift && m.gift.note) || '');
    if(m.kind === 'file') return '[文件] ' + ((m.file && m.file.name) || '');
    return String(m.text || '').trim() || '[消息]';
  }
  function tchatText(m){
    if(!m || m.recalled || m.from === 'sys') return '';
    if(m.kind === 'video') return '[视频]' + (m.dur ? ' ' + Math.floor(m.dur / 60) + ':' + ('0' + Math.round(m.dur % 60)).slice(-2) : '');
    if(m.kind === 'image') return m.text ? '[图片] ' + m.text : '[图片]';
    if(m.kind === 'sticker') return m.text ? '[表情] ' + m.text : '[表情包]';
    if(m.kind === 'voice') return '[语音 ' + ((m.dur) || (m.voice && m.voice.dur) || 1) + '″]';
    if(m.kind === 'emoji') return '[表情] ' + (m.text || '');
    if(m.kind === 'packet') return '[红包] ' + ((m.packet && m.packet.bless) || '');
    if(m.kind === 'gift') return '[礼物] ' + ((m.gift && m.gift.name) || m.text || '');
    if(m.kind === 'music') return '[音乐] ' + ((m.music && m.music.title) || m.text || '');
    if(m.kind === 'wenxin') return '[问心] ' + ((m.wenxin && m.wenxin.qtext) || m.text || '');
    if(m.kind === 'touch') return '[触碰] ' + (m.text || '');
    return String(m.text || '').trim() || '[消息]';
  }
  function musicDmText(m){
    if(!m || m.from === 'sys' || m.type === 'sys') return '';
    if(m.type === 'track') return '[分享歌曲] ' + (m.trackTitle || m.text || '');
    if(m.type === 'invite') return '[一起听] ' + (m.trackTitle || m.text || '');
    if(m.type === 'video') return '[视频]' + (m.dur ? ' ' + Math.floor(m.dur / 60) + ':' + ('0' + Math.round(m.dur % 60)).slice(-2) : '');
    if(m.type === 'img') return m.text ? '[图片] ' + m.text : '[图片]';
    return String(m.text || '').trim() || '[消息]';
  }
  function collectOtherBoxes(all, nm){
    if (POV) return;
    const defaultName = (nm && nm.taName) || '联系人';
    function add(store, source, m, cid, text, fallbackName){
      if(!m || !m.fav || !text) return;
      const cname = contactNameOf(cid, '') || fallbackName || defaultName;
      all.push({
        type: 'msg', store: store, source: source,
        ref: m, thread: store + ':' + cid, idx: -1,
        contactName: cname, cid: cid || '',
        senderUser: m.from === 'me', viaPhone: false,
        at: Number(m.at) || 0, text: text,
        favAtUser: Number(m.fav) || 0, favAtTaMine: 0, favAtTaSelf: 0, byUser: false
      });
    }
    try {
      const q = readJsonKey('yanio.qchat.v1');
      const threads = q && q.threads && typeof q.threads === 'object' ? q.threads : {};
      Object.keys(threads).forEach(function(cid){
        const th = threads[cid];
        if(!th || !Array.isArray(th.msgs)) return;
        const remark = q.contacts && q.contacts[cid] && q.contacts[cid].remark;
        th.msgs.forEach(function(m){
          if(!m || !m.fav || m.recalled) return;
          add('qchat', 'qchat', m, cid, qchatText(m), remark);
        });
      });
    } catch(e) {}
    try {
      const t = readJsonKey('yanio.tchat.v1');
      const chats = t && t.chats && typeof t.chats === 'object' ? t.chats : {};
      Object.keys(chats).forEach(function(cid){
        const th = chats[cid];
        if(!th || !Array.isArray(th.messages)) return;
        th.messages.forEach(function(m){
          if(!m || !m.fav || m.recalled || m.from === 'sys') return;
          add('tchat', 'tchat', m, cid, tchatText(m));
        });
      });
    } catch(e) {}
    try {
      const v = readJsonKey('yanio.vchat.v1');
      const chats = v && v.chats && typeof v.chats === 'object' ? v.chats : {};
      Object.keys(chats).forEach(function(cid){
        const arr = chats[cid];
        if(!Array.isArray(arr)) return;
        arr.forEach(function(m){
          if(!m || !m.fav || m.recalled || m.kind === 'sys') return;
          add('vchat', 'vchat', m, cid, vchatText(m));
        });
      });
    } catch(e) {}
    try {
      const u = readJsonKey('yanio.music.v1');
      const dms = u && u.dms && typeof u.dms === 'object' ? u.dms : {};
      Object.keys(dms).forEach(function(cid){
        const th = dms[cid];
        if(!th || !Array.isArray(th.messages)) return;
        th.messages.forEach(function(m){
          if(!m || !m.fav || m.from === 'sys' || m.type === 'sys' || m.recalled) return;
          add('music', '音乐私信', m, cid, musicDmText(m));
        });
      });
    } catch(e) {}
  }

  /* 查手机里联系人收藏 qchat / vchat / tchat / 音乐私信的消息：存在联系人手机 boxFavs 快照里 */
  function collectPhoneFavoriteBoxes(all, nm){
    if(!POV) return;
    let d = null;
    try { d = window.Y && Y.phoneData && typeof Y.phoneData.get === 'function' ? Y.phoneData.get() : null; } catch (e) {}
    const map = d && d.boxFavs && typeof d.boxFavs === 'object' ? d.boxFavs : null;
    if(!map) return;
    const labels = { qchat: 'qchat', vchat: 'vchat', tchat: 'tchat', music: '音乐私信' };
    Object.keys(map).forEach(function(key){
      const e = map[key];
      if(!e || !e.box || !e.id) return;
      const senderUser = !e.mine;
      const atFav = Number(e.at) || 0;
      all.push({
        type: 'msg', store: e.box, source: labels[e.box] || e.box,
        ref: { id: String(e.id), text: String(e.text || ''), from: senderUser ? 'me' : 'ta', at: Number(e.msgAt) || 0 },
        thread: e.box + ':' + (e.cid || ''), idx: -1,
        contactName: contactNameOf(e.cid, nm.taName), cid: e.cid ? String(e.cid) : '',
        senderUser: senderUser, viaPhone: !!e.viaPhone,
        at: Number(e.msgAt) || 0,
        text: String(e.text || '[消息]'),
        favAtUser: 0,
        favAtTaMine: senderUser ? atFav : 0,
        favAtTaSelf: senderUser ? 0 : atFav,
        byUser: false,
        phoneFavKey: key
      });
    });
  }

  function favGroupsData(){
    const sig = favDataSig();
    if (favDataCache && favDataCache.sig === sig) return favDataCache.data;
    const home = readHome();
    const docs = allChatDocs();
    if (!docs.length) docs.push({ doc: {}, cid: '', root: true });
    if (!POV && docs.length) docs[0].skipHome = false;
    const all = [];
    let nm = null;
    docs.forEach(function(x, i){
      const col = collect(x.doc, home, i === 0 ? false : true);
      if (i === 0) nm = col.names;
      col.items.forEach(function(it){ all.push(it); });
    });
    if (!nm) nm = names(chatStore() || {});
    collectOtherBoxes(all, nm);
    collectPhoneFavoriteBoxes(all, nm);
    const myItems = all.filter(function(it){ return it.favAtUser > 0; }).sort(byFav('user'));
    const taMineMsgs = all.filter(function(it){ return it.type === 'msg' && it.senderUser && it.favAtTaMine > 0; }).sort(byFav('mine'));
    const taSelfMsgs = all.filter(function(it){ return it.type === 'msg' && !it.senderUser && it.favAtTaSelf > 0; }).sort(byFav('self'));
    const taMinePosts = all.filter(function(it){ return it.type === 'post' && it.senderUser && it.favAtTaMine > 0; }).sort(byFav('mine'));
    const taSelfPosts = all.filter(function(it){ return it.type === 'post' && !it.senderUser && it.favAtTaSelf > 0; }).sort(byFav('self'));
    const groups = POV ? [
      { key: 'g-fav-mine', no: '01', title: 'TA 收藏我发的消息', list: taMineMsgs, mode: 'mine', empty: '还没有收藏你发的消息。' },
      { key: 'g-fav-self', no: '02', title: 'TA 收藏自己的消息', list: taSelfMsgs, mode: 'self', empty: '还没有收藏 TA 自己发的消息。' },
      { key: 'g-fav-mine-post', no: '03', title: 'TA 收藏我的动态', list: taMinePosts, mode: 'mine', empty: '还没有收藏你发的动态。' },
      { key: 'g-fav-self-post', no: '04', title: 'TA 收藏自己的动态', list: taSelfPosts, mode: 'self', empty: '还没有收藏 TA 自己发的动态。' }
    ] : [
      { key: 'g-fav-user', no: '01', title: '我收藏的', list: myItems, mode: 'user', empty: '还没有我收藏的消息。<br>在聊天 / 短信 / 动态私信 / qchat / vchat / 音乐私信里长按消息进入多选再点「收藏」，或在动态里点星就会出现在这里。' }
    ];
    const data = { nm: nm, groups: groups };
    favDataCache = { sig: sig, data: data };
    return data;
  }
  function favFields(it, mode, nm){
    const favAt = favAtOf(it, mode) || it.at || 0;
    return [
      it.text || '', speakerName(it, nm), it.source || '', dayLabel(favAt),
      RK.dayLabel ? RK.dayLabel(favAt) : '', it.type === 'post' ? '动态' : '消息'
    ];
  }
  function favFilterList(list, mode, nm){
    return RK.filter(list, {
      state: favState,
      ts: function (it) { return favAtOf(it, mode) || it.at || 0; },
      fields: function (it) { return favFields(it, mode, nm); }
    }).list;
  }
  function favTotalAndMatched(d){
    let total = 0, matched = 0;
    d.groups.forEach(function(g){
      total += g.list.length;
      matched += favFilterList(g.list, g.mode, d.nm).length;
    });
    return { total: total, matched: matched };
  }
  function renderFavGroups(el, d){
    favFlat = [];
    const parsed = RK.parseQuery(favState.query);
    const hasFilter = RK.stateHasFilter(favState);
    let out = '';
    d.groups.forEach(function(g){
      const list = favFilterList(g.list, g.mode, d.nm);
      let body;
      if (list.length) {
        const groups = RK.groups(list, {
          ts: function (it) { return favAtOf(it, g.mode) || it.at || 0; },
          state: favState
        });
        body = RK.groupsHtml(groups, {
          state: favState,
          dayItemsClass: 'fav-msgs',
          renderItem: function (it) {
            const idx = favFlat.push({ it: it, mode: g.mode }) - 1;
            return cardHtml(it, idx, g.mode, d.nm, parsed);
          }
        });
      } else if (hasFilter) {
        body = '<div class="id-empty">没有符合条件的收藏。</div>';
      } else {
        body = '<div class="id-empty">' + g.empty + '</div>';
      }
      out += '<div class="rp-group" data-fav-group="' + esc(g.key) + '">' +
        '<h4 class="rp-gt"><span>' + g.no + '</span>' + g.title + (g.list.length ? ' · ' + g.list.length + ' 条' : '') +
          (hasFilter && list.length !== g.list.length ? ' <em>命中 ' + list.length + '</em>' : '') + '</h4>' +
        body +
      '</div>';
    });
    return out;
  }
  function refreshFavs(el){
    if (!el || !el.isConnected) return;
    const d = favGroupsData();
    const box = el.querySelector('#fav-groups');
    if (!box) return;
    box.innerHTML = renderFavGroups(el, d);
    const c = favTotalAndMatched(d);
    const cnt = el.querySelector('.pg-favs [data-rk-count]');
    if (cnt) cnt.textContent = RK.countText(c.matched, c.total, RK.stateHasFilter(favState));
  }
  function buildFavs(el){
    if (!el || !el.isConnected || H.current !== 'favorites') return;
    try { if(window.Y && Y.fav && Y.fav.scan) Y.fav.scan(); } catch(e) {}
    const d = favGroupsData();
    const counts = favTotalAndMatched(d);
    let html = '<div class="rp-sec rp-page pg-favs">';
    if(POV){
      html += H.hero('FAVORITES', esc(d.nm.taName + ' 收藏的句子'),
        '联系人的收藏按「TA 收藏我发的 / TA 收藏自己的」分开显示，聊天、短信、私信和动态都在这里。');
    } else {
      html += H.hero('FAVORITES', '我收藏的句子',
        '在聊天、短信、动态私信、qchat、vchat、音乐私信里长按消息进入多选再点「收藏」，或在动态里点星，就会落在这里；只保存在这台设备上。');
    }
    html += RK.barHtml({
      id: 'fav-q',
      state: favState,
      total: counts.total,
      shown: counts.matched,
      placeholder: '搜收藏的句子、说话人、来源或日期… 多词/“短语”/-排除'
    });
    html += '<div id="fav-groups">' + renderFavGroups(el, d) + '</div>';
    if(POV){
      html += '<div class="rp-line col fav-foot">' +
        '<span class="rp-hint">这些收藏留在联系人手机里（也有你从聊天 / 短信 / 私信 / 动态标星的）；点卡片可以回去看上下文。</span>' +
      '</div>';
    } else {
      html += '<div class="rp-line col fav-foot">' +
        '<span class="rp-hint">TA 收藏的聊天不在这里，去「查手机 → 收藏」就能看到。</span>' +
        '<button class="id-btn" type="button" data-checkphone>去查手机看 TA 的收藏</button>' +
      '</div>';
    }
    html += '</div>';
    el.innerHTML = html;
    const favRoot = el.querySelector('.pg-favs');
    if (RK.bind && favRoot) RK.bind(favRoot, { state: favState, onChange: function(){ refreshFavs(el); } });

    function jumpTo(it){
      if(POV){
        try {
          if(window.Y && Y.phoneUI && typeof Y.phoneUI.go === 'function'){
            if(it.store === 'chat') Y.phoneUI.go('chat');
            else if(it.store === 'sms') Y.phoneUI.go('sms');
            else if(it.store === 'qchat' || it.store === 'vchat' || it.store === 'tchat' || it.store === 'music') Y.phoneUI.go(it.store);
            else Y.phoneUI.go('moments');
            return;
          }
        } catch(e) {}
      }
      if(it.store === 'chat'){
        try {
          if (it.cid && window.Y && Y.contacts && Y.contacts.switchTo && String(Y.contacts.activeId() || '') !== String(it.cid)) {
            Y.contacts.switchTo(it.cid);
            try { if (H.ensureContactThread) H.ensureContactThread(); if (H.ensureDmThread) H.ensureDmThread(); } catch (e) {}
          }
        } catch (e) {}
        if(window.YanioShell) window.YanioShell.open('chat');
        else location.href = 'index.html';
        return;
      }
      if(it.store === 'qchat' || it.store === 'vchat' || it.store === 'tchat' || it.store === 'music'){
        try {
          if (it.store === 'tchat') H._chatboxTarget = { box: 'tchat', cid: it.cid, at: Date.now(), view: 'chat' };
          else H._hubAccountTarget = { app: it.store, cid: it.cid, at: Date.now() };
        } catch (e) {}
        if(H.closePanel) H.closePanel();
        if(H.openApp) H.openApp(it.store);
        return;
      }
      if((it.store === 'sms' || it.store === 'dm') && it.cid){
        try {
          const C = window.Y && Y.contacts;
          if (C) {
            /* 短信 / 私信收藏只切各自页面的联系人选择，不换聊天档案、不带动聊天页 */
            const ctx = it.store === 'sms' ? 'sms' : 'dm';
            if (C.setContextId) C.setContextId(ctx, it.cid);
            else if (C.switchTo && String(C.activeId() || '') !== String(it.cid)) C.switchTo(it.cid);
            if (it.store === 'sms') {
              if (H.ensureContactThread) H.ensureContactThread(it.cid);
            } else if (H.ensureDmThread) {
              H.ensureDmThread(it.cid);
            }
          }
        } catch (e) {}
      }
      if(H.closePanel) H.closePanel();
      if(it.store === 'sms'){
        if(H.openApp) H.openApp('sms');
      } else if(it.store === 'dm'){
        if(H.openMomentsDms) H.openMomentsDms();
        else if(H.openApp) H.openApp('moments');
      } else {
        if(H.openApp) H.openApp('moments');
      }
    }

    el.onclick = function(e){
      const phone = e.target.closest('[data-checkphone]');
      if(phone){
        H.closePanel();
        if(window.YanioShell) window.YanioShell.open('phone');
        return;
      }
      const unfav = e.target.closest('[data-unfav]');
      if(unfav){
        const rec = favFlat[Number(unfav.dataset.unfav)];
        if(!rec) return;
        if(clearFav(rec.it, rec.mode)){
          H.toast('已取消收藏');
          buildFavs(el);
        }
        return;
      }
      const jump = e.target.closest('[data-fjump]');
      if(jump){
        const rec = favFlat[Number(jump.dataset.fkey)];
        if(rec) jumpTo(rec.it);
      }
    };
  }
  /* 给聊天加号「收藏」用：把「我收藏的」摊平成轻量列表（来源 / 发言人 / 文本 / 图片） */
  H.favPickItems = function(){
    let data = null;
    try {
      if (window.Y && Y.fav && Y.fav.scan) Y.fav.scan();
      data = favGroupsData();
    } catch(e){ return []; }
    if (!data || !Array.isArray(data.groups)) return [];
    const safeImg = function(v){ const s = String(v || ''); return /^(?:data:image\/|mref:|https?:\/\/)/i.test(s) ? s : ''; };
    const out = [], seen = {};
    data.groups.forEach(function(g){
      if (g.mode !== 'user') return;
      (g.list || []).forEach(function(it){
        if (!it) return;
        const ref = it.ref || {};
        const st = it.store || '';
        let img = '';
        let gift = null;
        if (it.type === 'msg') {
          const gsrc = (st === 'music' && (ref.type === 'gift' || ref.kind === 'gift')) ? ref.gift
            : (ref.kind === 'gift' ? ref.gift : null);
          if (gsrc && typeof gsrc === 'object') {
            const gimg = safeImg(gsrc.img);
            gift = {
              gid: String(gsrc.gid || '').slice(0, 40),
              name: String(gsrc.name || '').slice(0, 20),
              emoji: String(gsrc.emoji || '🎁').slice(0, 8) || '🎁',
              fen: Math.max(0, Math.round(Number(gsrc.fen) || 0)),
              cat: String(gsrc.cat || '').slice(0, 12),
              wish: String(gsrc.wish || '').slice(0, 60),
              note: String(gsrc.note || '').slice(0, 120),
              recordId: String(gsrc.recordId || '').slice(0, 40)
            };
            if (gimg && (gimg.indexOf('mref:') === 0 || gimg.length <= 400000)) gift.img = gimg;
          }
        }
        if (it.type === 'msg' && !gift) {
          if (st === 'vchat' && ref.kind === 'img') img = safeImg(ref.img);
          else if (st === 'qchat' && ref.kind === 'image') img = safeImg(ref.src || ref.img);
          else if (st === 'chat' && (ref.kind === 'image' || ref.kind === 'pic' || ref.kind === 'sticker')) img = safeImg(ref.img || ref.src);
          else if ((st === 'sms' || st === 'dm') && ref.kind === 'image') img = safeImg(ref.img);
          else if (st === 'tchat' && (ref.kind === 'image' || ref.kind === 'sticker')) img = safeImg(ref.img || ref.src);
          else if (st === 'music' && ref.type === 'img') img = safeImg(ref.img || ref.src);
        }
        let text = String(it.text || '').trim();
        if (it.type === 'msg' && (ref.kind === 'text' || ref.kind === 'emoji' || !ref.kind)) {
          const t = String(ref.text == null ? '' : ref.text).trim();
          if (t) text = t;
        }
        const at = Number(it.favAtUser) > 100000 ? Number(it.favAtUser) : (Number(it.at) || 0);
        const key = [it.type, st, it.source, it.contactName, img, text, at, gift ? (gift.recordId || gift.gid || gift.name || 'gift') : ''].join('|');
        if (seen[key]) return;
        seen[key] = 1;
        const gname = gift ? String(gift.name || '').trim() : '';
        if (!text && gname) text = '[礼物] ' + gname;
        if (!img && !text) return;
        out.push({
          source: it.source || '', who: it.contactName || '', at: at,
          preview: String(it.text || text || '[图片]').slice(0, 160),
          text: text, img: img,
          gift: gift || undefined,
          sticker: !gift && (st === 'chat' || st === 'qchat' || st === 'sms' || st === 'dm' || st === 'vchat' || st === 'tchat') && (ref.sticker || ref.kind === 'sticker') ? 1 : 0
        });
      });
    });
    out.sort(function(a, b){ return (Number(b.at) || 0) - (Number(a.at) || 0); });
    return out;
  };
  /* 统一「收藏」发送面板：7 个聊天框的加号 / 快捷菜单都走这里挑收藏并投递 */
  var fvpHost = null;
  function fvpStyle() {
    if (document.getElementById('fvp-style')) return;
    var st = document.createElement('style');
    st.id = 'fvp-style';
    st.textContent =
      '.fvp-mask{position:fixed;inset:0;z-index:480;background:rgba(20,22,26,.42);display:flex;align-items:flex-end;justify-content:center;padding:12px 10px calc(12px + env(safe-area-inset-bottom,0px));box-sizing:border-box}' +
      '.fvp-panel{width:min(460px,100%);max-height:min(82vh,640px);display:flex;flex-direction:column;background:#fff;color:#26241f;border-radius:18px;overflow:hidden;box-shadow:0 24px 60px -24px rgba(0,0,0,.45)}' +
      'body.night .fvp-panel,html.night .fvp-panel{background:#24262c;color:#ece9e1}' +
      '.fvp-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px 8px}' +
      '.fvp-head b{font-size:15px;font-weight:600}.fvp-head span{font-size:12px;opacity:.55;margin-left:6px}' +
      '.fvp-x{width:32px;height:32px;border:0;border-radius:50%;background:rgba(0,0,0,.06);color:inherit;font-size:18px;line-height:1;cursor:pointer}' +
      'body.night .fvp-x,html.night .fvp-x{background:rgba(255,255,255,.1)}' +
      '.fvp-search{margin:0 14px 8px;display:flex;align-items:center;gap:6px;padding:8px 11px;border-radius:12px;background:rgba(0,0,0,.05)}' +
      'body.night .fvp-search,html.night .fvp-search{background:rgba(255,255,255,.08)}' +
      '.fvp-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:inherit;font-family:inherit;font-size:14px}' +
      '.fvp-list{flex:1;min-height:0;overflow-y:auto;padding:0 10px 10px;display:flex;flex-direction:column;gap:6px}' +
      '.fvp-item{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border:0;border-radius:12px;background:rgba(0,0,0,.035);color:inherit;font-family:inherit;text-align:left;cursor:pointer}' +
      'body.night .fvp-item,html.night .fvp-item{background:rgba(255,255,255,.06)}' +
      '.fvp-item:active{background:rgba(0,0,0,.08)}' +
      '.fvp-thumb{flex:0 0 42px;width:42px;height:42px;border-radius:9px;overflow:hidden;background:rgba(0,0,0,.07);display:grid;place-items:center;font-size:18px}' +
      '.fvp-thumb img{width:100%;height:100%;object-fit:cover;display:block}' +
      '.fvp-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}' +
      '.fvp-meta{font-style:normal;font-size:11px;opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.fvp-text{font-size:13px;line-height:1.5;word-break:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
      '.fvp-go{flex:0 0 auto;font-size:12px;padding:4px 9px;border-radius:99px;background:rgba(79,124,255,.12);color:#4f7cff}' +
      '.fvp-empty{padding:26px 16px;text-align:center;font-size:13px;opacity:.6;line-height:1.7}' +
      '.fvp-cancel{margin:0 14px 12px;height:42px;border:0;border-radius:12px;background:rgba(0,0,0,.05);color:inherit;font-family:inherit;font-size:14px;cursor:pointer}' +
      'body.night .fvp-cancel,html.night .fvp-cancel{background:rgba(255,255,255,.08)}';
    try { (document.head || document.documentElement).appendChild(st); } catch (e) {}
  }
  function fvpImg(v) {
    var s = String(v || '');
    if (/^mref:/i.test(s)) {
      try { var m = window.Y && Y.store && Y.store.media; return (m && m.src && m.src(s)) || ''; } catch (e) { return ''; }
    }
    return /^(?:data:image\/|https?:\/\/)/i.test(s) ? s : '';
  }
  function fvpClose() {
    if (fvpHost && fvpHost.parentNode) fvpHost.parentNode.removeChild(fvpHost);
    fvpHost = null;
    document.removeEventListener('keydown', fvpKey, true);
  }
  function fvpKey(e) {
    if (e && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fvpClose(); }
  }
  function fvpSend(box, cid, it) {
    if (!it) return false;
    var payload = null;
    if (it.gift) {
      var gg = it.gift;
      payload = {
        kind: 'gift', text: '[礼物] ' + String(gg.name || '一份礼物'),
        gift: {
          gid: gg.gid || '', name: gg.name || '', emoji: gg.emoji || '🎁', fen: gg.fen || 0,
          cat: gg.cat || '', wish: gg.wish || '', note: gg.note || '', recordId: gg.recordId || ''
        }
      };
      if (gg.img && /^(?:mref:|data:image\/)/i.test(gg.img)) payload.gift.img = gg.img;
    } else if (it.img) payload = { kind: 'image', src: it.img, img: it.img, text: String(it.text || it.preview || '收藏图片').slice(0, 60), sticker: it.sticker ? 1 : 0 };
    else {
      var text = String(it.text || it.preview || '').trim();
      if (!text) return false;
      payload = { kind: 'text', text: text.slice(0, 500) };
    }
    try {
      if (box === 'chat') {
        var f = document.getElementById('chat-frame');
        if (f && f.contentWindow) {
          f.contentWindow.postMessage({ type: 'yanio:chat-quick-send', payload: payload, from: 'me' }, '*');
          return true;
        }
        if (H.chatBox && typeof H.chatBox.deliver === 'function') {
          return !!H.chatBox.deliver('chat', cid, payload, { from: 'me' });
        }
        return false;
      }
      window.dispatchEvent(new CustomEvent('yanio:' + box + '-quick-send', { detail: { cid: cid, payload: payload, from: 'me' } }));
      return true;
    } catch (e) { return false; }
  }
  function openFavPicker(opts) {
    opts = opts || {};
    var box = String(opts.box || 'chat');
    var cid = String(opts.cid || '');
    if (!cid) { try { cid = String((Y.contacts && Y.contacts.activeId && Y.contacts.activeId()) || 'ta'); } catch (e) { cid = 'ta'; } }
    var name = String(opts.name || '');
    fvpStyle();
    fvpClose();
    var items = [];
    try { items = (typeof H.favPickItems === 'function' ? H.favPickItems() : []) || []; } catch (e) { items = []; }
    var host = document.createElement('div');
    host.className = 'fvp-mask';
    host.setAttribute('data-box', box || 'chat');
    try {
      var darkCtx = false;
      var nightOn = document.documentElement.classList.contains('night') || document.body.classList.contains('night');
      if (box === 'vchat') {
        var vp = H && H.panel;
        darkCtx = !!(vp && vp.classList && (vp.classList.contains('vchat-dark') || (nightOn && !vp.classList.contains('vchat-light'))));
      } else if (box === 'dm') {
        darkCtx = !!document.querySelector('.panel-x.x-dark');
      } else if (box !== 'tchat') {
        darkCtx = nightOn;
      }
      host.setAttribute('data-theme', darkCtx ? 'dark' : 'light');
      if (box === 'qchat') {
        var qapp = document.querySelector('.qc-app');
        if (qapp) {
          var qcs = getComputedStyle(qapp);
          var qa = (qcs.getPropertyValue(darkCtx ? '--t-accent-night' : '--t-accent') || qcs.getPropertyValue('--t-accent') || '').trim();
          if (qa) host.style.setProperty('--fv-accent', qa);
        }
      } else if (box === 'sms') {
        var sapp = document.querySelector('.sms-app');
        if (sapp) {
          var scs = getComputedStyle(sapp);
          var sm = (scs.getPropertyValue('--sms-me-bg') || '').trim();
          var sf = (scs.getPropertyValue('--sms-me-fg') || '').trim();
          if (sm) host.style.setProperty('--fv-accent', sm);
          if (sf) host.style.setProperty('--fv-accent-ink', sf);
        }
      } else if (box === 'music') {
        var mapp = document.querySelector('.mu-app');
        if (mapp) {
          var mcs = getComputedStyle(mapp);
          var ma = (mcs.getPropertyValue('--mu-accent') || '').trim();
          var mo = (mcs.getPropertyValue('--mu-on-accent') || '').trim();
          if (ma) host.style.setProperty('--fv-accent', ma);
          if (mo) host.style.setProperty('--fv-accent-ink', mo);
        }
      }
    } catch (e) {}
    host.innerHTML =
      '<section class="fvp-panel" role="dialog" aria-modal="true" aria-label="发送收藏内容">' +
        '<div class="fvp-head"><b>收藏' + (name ? '<span>发给 ' + esc(name) + '</span>' : '') + '</b><button type="button" class="fvp-x" data-fvp-close aria-label="关闭">×</button></div>' +
        '<label class="fvp-search"><input type="search" data-fvp-q placeholder="搜索收藏的文字 / 来源 / 联系人" maxlength="50" autocomplete="off"></label>' +
        '<div class="fvp-list" data-fvp-list></div>' +
        '<button type="button" class="fvp-cancel" data-fvp-close>取消</button>' +
      '</section>';
    function renderList() {
      var inp = host.querySelector('[data-fvp-q]');
      var q = String((inp && inp.value) || '').trim().toLowerCase();
      var shown = items.filter(function (it) {
        if (!q) return true;
        return ((it.preview || '') + ' ' + (it.text || '') + ' ' + (it.source || '') + ' ' + (it.who || '')).toLowerCase().indexOf(q) >= 0;
      });
      var list = host.querySelector('[data-fvp-list]');
      if (!shown.length) {
        list.innerHTML = '<div class="fvp-empty">' + (items.length && q ? '没有匹配的收藏内容' : '还没有收藏的内容<br>长按消息 → 多选 → 收藏后就会出现在这里') + '</div>';
        return;
      }
      list.innerHTML = shown.map(function (it, i) {
        var src = fvpImg(it.img);
        var thumb = it.img
          ? '<span class="fvp-thumb">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : (it.sticker ? '表情' : '图')) + '</span>'
          : '<span class="fvp-thumb">文</span>';
        var meta = [it.source || '', it.who || ''].filter(Boolean).join(' · ');
        return '<button type="button" class="fvp-item" data-fvp-send="' + i + '">' + thumb +
          '<span class="fvp-main"><em class="fvp-meta">' + esc(meta || '收藏') + '</em>' +
          '<span class="fvp-text">' + esc(String(it.preview || it.text || '').slice(0, 160)) + '</span></span>' +
          '<span class="fvp-go">发送</span></button>';
      }).join('');
      list._shown = shown;
    }
    host.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest && t.closest('[data-fvp-close]')) { e.preventDefault(); fvpClose(); return; }
      if (t === host) { fvpClose(); return; }
      var send = t.closest && t.closest('[data-fvp-send]');
      if (send) {
        e.preventDefault();
        var list = host.querySelector('[data-fvp-list]');
        var shown = list && list._shown;
        var it = shown && shown[Number(send.getAttribute('data-fvp-send'))];
        if (!it) return;
        if (fvpSend(box, cid, it)) {
          fvpClose();
          try { if (typeof H.toast === 'function') H.toast('已发送收藏内容'); } catch (err) {}
        } else {
          try { if (typeof H.toast === 'function') H.toast('发送失败，请重试'); } catch (err) {}
        }
      }
    });
    host.addEventListener('input', function (e) {
      if (e.target && e.target.hasAttribute('data-fvp-q')) renderList();
    });
    document.body.appendChild(host);
    fvpHost = host;
    renderList();
    document.addEventListener('keydown', fvpKey, true);
    setTimeout(function () { try { host.querySelector('[data-fvp-q]').focus(); } catch (e) {} }, 40);
  }
  H.openFavPicker = openFavPicker;
  window.addEventListener('yanio:open-fav-picker', function (e) {
    var d = e && e.detail || {};
    openFavPicker({ box: d.box || 'chat', cid: d.cid, name: d.name });
  });
  H.register('favorites', { title: '收藏', build: buildFavs });
  /* 联系人的自动标星到点时，正开着收藏页就刷新一下 */
  window.addEventListener('yanio:fav-updated', function(){
    try {
      if (!H || H.current !== 'favorites') return;
      const el = H.panelBody || (H.panel && H.panel.querySelector && H.panel);
      if (el && el.querySelector && el.querySelector('.pg-favs')) buildFavs(el);
    } catch(e) {}
  });
  window.addEventListener('yanio:contacts-changed', function(e){
    if (!e || !e.detail || e.detail.reason !== 'switch') return;
    try {
      if (!H || H.current !== 'favorites') return;
      const el = H.panelBody || (H.panel && H.panel.querySelector && H.panel);
      if (el && el.querySelector && el.querySelector('.pg-favs')) buildFavs(el);
    } catch(err) {}
  });
})();
