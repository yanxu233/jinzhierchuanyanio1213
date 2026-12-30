/* yanio · 梦角手机应用：音乐私信（联系人视角）
   读写 yanio.music.v1 的 dms.<cid>.messages，不另存一份。 */
(function () {
  const Y = window.Y;
  const B = Y.phoneBoxChat;
  const KEY = 'yanio.music.v1';

  function normMsg(m) {
    if (!m || typeof m !== 'object') return null;
    const vm = B.viewBase(m);
    vm.kind = String(m.type || m.kind || 'text');
    if (m.from === 'sys' || vm.kind === 'sys') { vm.sys = true; vm.text = String(m.text || ''); return vm; }
    vm.mine = m.from === 'ta';
    if (vm.kind === 'img') {
      vm.src = String(m.img || '');
      vm.text = String(m.text || '图片');
    } else if (vm.kind === 'track') {
      vm.trackTitle = String(m.trackTitle || m.text || '分享歌曲');
      vm.trackArtist = String(m.trackArtist || '');
      vm.text = '[音乐] ' + vm.trackTitle;
    } else if (vm.kind === 'invite') {
      vm.trackTitle = String(m.trackTitle || m.text || '一起听');
      vm.trackArtist = String(m.trackArtist || '');
      vm.text = '[一起听] ' + vm.trackTitle;
    } else if (vm.kind === 'wenxin') {
      vm.wenxin = Object.assign({}, m.wenxin || {});
    }
    if (m.quote && (m.quote.text || m.quote.img)) {
      vm.quote = { text: String(m.quote.text || ''), img: String(m.quote.img || '') };
    }
    return vm;
  }

  function readPair(cid, create) {
    const doc = B.readDoc(KEY) || {};
    if (!doc.dms || typeof doc.dms !== 'object') doc.dms = {};
    let d = doc.dms[cid];
    if ((!d || typeof d !== 'object') && create) d = doc.dms[cid] = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
    return { doc: doc, d: d && typeof d === 'object' ? d : null };
  }

  B.register({
    key: 'music',
    account: 'music',
    shareCurrent: true,
    label: '音乐私信',
    title: '音乐私信',
    storageKey: KEY,
    load: function (cid) {
      const pair = readPair(cid, false);
      const list = pair.d && Array.isArray(pair.d.messages) ? pair.d.messages : [];
      return { msgs: list.map(normMsg).filter(Boolean) };
    },
    readDraft: function (cid) {
      const pair = readPair(cid, false);
      return pair.d ? String(pair.d.draft || '') : '';
    },
    writeDraft: function (cid, text) {
      const pair = readPair(cid, !!String(text || '').trim());
      if (!pair.d) return true;
      const next = String(text || '').slice(0, 500);
      if (String(pair.d.draft || '') === next) return true;
      pair.d.draft = next;
      return B.writeDoc(KEY, pair.doc);
    },
    send: function (cid, p) {
      const pair = readPair(cid, true);
      const doc = pair.doc;
      const d = pair.d;
      if (!Array.isArray(d.messages)) d.messages = [];
      const at = Date.now();
      const type = p.kind === 'image' ? 'img' : 'text';
      const m = {
        id: B.uid('md'), from: 'ta', type: type, text: String(p.text || ''),
        trackId: '', trackTitle: '', trackArtist: '', inviteId: '',
        at: at, read: false, viaPhone: 1
      };
      if (type === 'img') { m.img = String(p.src || ''); m.text = String(p.text || '图片'); }
      if (p.quote && p.quote.text) {
        m.quote = { from: p.quote.mine ? 'ta' : 'me', text: String(p.quote.text).slice(0, 120) };
      }
      d.messages.push(m);
      if (d.messages.length > 200) d.messages = d.messages.slice(-200);
      d.lastAt = at;
      d.draft = '';
      return B.writeDoc(KEY, doc);
    },
    shareCurrent: function (cid) {
      const doc = B.readDoc(KEY) || {};
      const curId = String(doc.currentId || '');
      const tracks = Array.isArray(doc.tracks) ? doc.tracks : [];
      const cur = tracks.filter(function (t) { return t && String(t.id) === curId; })[0];
      if (!cur) return { ok: false };
      const pair = readPair(cid, true);
      const d = pair.d;
      if (!Array.isArray(d.messages)) d.messages = [];
      const at = Date.now();
      d.messages.push({
        id: B.uid('md'), from: 'ta', type: 'track', text: '',
        trackId: String(cur.id || ''), trackTitle: String(cur.title || '分享歌曲'),
        trackArtist: String(cur.artist || ''), inviteId: '',
        at: at, read: false, viaPhone: 1
      });
      if (d.messages.length > 200) d.messages = d.messages.slice(-200);
      d.lastAt = at;
      const ok = B.writeDoc(KEY, pair.doc);
      return ok ? { ok: true, title: String(cur.title || '') } : { ok: false };
    },
    recall: function (cid, id) {
      const pair = readPair(cid, false);
      const arr = pair.d && Array.isArray(pair.d.messages) ? pair.d.messages : [];
      const m = arr.filter(function (x) { return x && String(x.id) === String(id); })[0];
      if (!m) return false;
      m.recalled = 1;
      m.recalledAt = Date.now();
      return B.writeDoc(KEY, pair.doc);
    },
    remove: function (cid, id) {
      const pair = readPair(cid, false);
      const arr = pair.d && Array.isArray(pair.d.messages) ? pair.d.messages : null;
      if (!arr) return false;
      const i = arr.findIndex(function (x) { return x && String(x.id) === String(id); });
      if (i < 0) return false;
      arr.splice(i, 1);
      return B.writeDoc(KEY, pair.doc);
    }
  });
})();
