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

  B.register({
    key: 'music',
    account: 'music',
    label: '音乐私信',
    title: '音乐私信',
    storageKey: KEY,
    load: function (cid) {
      const doc = B.readDoc(KEY) || {};
      const d = doc.dms && doc.dms[cid];
      const list = d && Array.isArray(d.messages) ? d.messages : [];
      return { msgs: list.map(normMsg).filter(Boolean) };
    },
    send: function (cid, text) {
      const doc = B.readDoc(KEY) || {};
      if (!doc.dms || typeof doc.dms !== 'object') doc.dms = {};
      let d = doc.dms[cid];
      if (!d || typeof d !== 'object') d = doc.dms[cid] = { messages: [], unread: 0, draft: '', pending: [], lastAt: 0 };
      if (!Array.isArray(d.messages)) d.messages = [];
      const at = Date.now();
      d.messages.push({
        id: B.uid('md'), from: 'ta', type: 'text', text: text,
        trackId: '', trackTitle: '', trackArtist: '', inviteId: '',
        at: at, read: false, viaPhone: 1
      });
      if (d.messages.length > 200) d.messages = d.messages.slice(-200);
      d.lastAt = at;
      d.unread = Math.min(99, (B.num(d.unread) || 0) + 1);
      return B.writeDoc(KEY, doc);
    }
  });
})();
