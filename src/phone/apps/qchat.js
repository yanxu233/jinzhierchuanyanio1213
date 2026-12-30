/* yanio · 梦角手机应用：qchat（联系人视角）
   读写 yanio.qchat.v1 的 threads.<cid>.msgs，不另存一份。 */
(function () {
  const Y = window.Y;
  const B = Y.phoneBoxChat;
  const KEY = 'yanio.qchat.v1';

  function normMsg(m, info) {
    if (!m || typeof m !== 'object') return null;
    const vm = B.viewBase(m);
    if (m.from === 'sys' || m.kind === 'sys') { vm.sys = true; return vm; }
    vm.mine = m.from === 'ta';
    vm.kind = String(m.kind || 'text');
    if (vm.kind === 'image') { vm.src = String(m.src || m.img || ''); vm.text = String(m.text || '表情包'); }
    else if (vm.kind === 'voice') { vm.dur = B.num(m.dur, 3); }
    else if (vm.kind === 'packet') {
      vm.packet = { amount: B.num(m.packet && m.packet.amount, 0), bless: String(m.packet && m.packet.bless || ''), opened: !!(m.packet && m.packet.opened) };
      vm.cents = true;
    } else if (vm.kind === 'transfer') {
      vm.transfer = { amount: B.num(m.transfer && m.transfer.amount, 0), note: String(m.transfer && m.transfer.note || ''), accepted: !!(m.transfer && m.transfer.accepted) };
      vm.cents = true;
    } else if (vm.kind === 'music') {
      vm.music = { title: String(m.music && m.music.title || ''), artist: String(m.music && m.music.artist || '') };
    } else if (vm.kind === 'wenxin') {
      vm.wenxin = { qtext: String(m.wenxin && m.wenxin.qtext || '') };
    } else if (vm.kind === 'poke') {
      vm.text = String(m.text || '戳了戳');
    }
    if (m.quote && (m.quote.text || m.quote.img)) {
      vm.quote = { text: String(m.quote.text || ''), img: String(m.quote.img || '') };
    }
    if (m.react && (m.react.emoji || m.react.img)) vm.react = m.react;
    return vm;
  }

  B.register({
    key: 'qchat',
    account: 'qchat',
    label: 'qchat',
    title: 'qchat',
    storageKey: KEY,
    load: function (cid) {
      const doc = B.readDoc(KEY) || {};
      const th = doc.threads && typeof doc.threads === 'object' ? doc.threads[cid] : null;
      const info = B.contactInfo();
      const list = th && Array.isArray(th.msgs) ? th.msgs : [];
      return { msgs: list.map(function (m) { return normMsg(m, info); }).filter(Boolean) };
    },
    send: function (cid, text) {
      const doc = B.readDoc(KEY) || {};
      if (!doc.threads || typeof doc.threads !== 'object') doc.threads = {};
      let th = doc.threads[cid];
      if (!th || typeof th !== 'object') th = doc.threads[cid] = { msgs: [], pending: [], unread: 0, draft: '', updatedAt: 0, lastReadAt: 0 };
      if (!Array.isArray(th.msgs)) th.msgs = [];
      const at = Date.now();
      th.msgs.push({
        id: B.uid('qm'), from: 'ta', kind: 'text', text: text,
        at: at, read: false, recalled: false, viaPhone: 1
      });
      if (th.msgs.length > 240) th.msgs = th.msgs.slice(-240);
      th.updatedAt = at;
      th.draft = '';
      th.unread = Math.min(999, (B.num(th.unread) || 0) + 1);
      return B.writeDoc(KEY, doc);
    }
  });
})();
