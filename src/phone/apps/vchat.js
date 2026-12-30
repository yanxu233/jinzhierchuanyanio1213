/* yanio · 梦角手机应用：vchat（联系人视角）
   读写 yanio.vchat.v1 的 chats.<cid>，不另存一份。 */
(function () {
  const Y = window.Y;
  const B = Y.phoneBoxChat;
  const KEY = 'yanio.vchat.v1';

  function normMsg(m) {
    if (!m || typeof m !== 'object') return null;
    const vm = B.viewBase(m);
    if (m.kind === 'sys' || m.from === 'sys') { vm.sys = true; vm.text = String(m.text || ''); return vm; }
    vm.mine = m.from === 'them';
    vm.kind = String(m.kind || 'text');
    if (vm.kind === 'img') { vm.src = String(m.img || ''); vm.text = String(m.text || '图片'); }
    else if (vm.kind === 'voice') { vm.dur = B.num(m.voice && m.voice.dur, 1); }
    else if (vm.kind === 'packet') {
      vm.packet = { amount: B.num(m.packet && m.packet.amount, 0), bless: String(m.packet && m.packet.bless || ''), opened: !!(m.packet && m.packet.opened) };
      vm.cents = false;
    } else if (vm.kind === 'transfer') {
      vm.transfer = { amount: B.num(m.transfer && m.transfer.amount, 0), note: String(m.transfer && m.transfer.note || ''), accepted: !!(m.transfer && m.transfer.accepted) };
      vm.cents = false;
    } else if (vm.kind === 'family') {
      vm.family = { limit: B.num(m.family && m.family.limit, 0), claimed: !!(m.family && m.family.claimed) };
    } else if (vm.kind === 'gift') {
      vm.gift = Object.assign({}, m.gift || {});
    } else if (vm.kind === 'file') {
      vm.file = Object.assign({}, m.file || {});
    } else if (vm.kind === 'dice') {
      vm.dice = Object.assign({}, m.dice || {});
    } else if (vm.kind === 'music') {
      vm.music = Object.assign({}, m.music || {});
    } else if (vm.kind === 'wenxin') {
      vm.wenxin = Object.assign({}, m.wenxin || {});
    } else if (vm.kind === 'touch') {
      vm.text = String(m.text || '');
    }
    if (m.quote && (m.quote.text || m.quote.img)) {
      vm.quote = { text: String(m.quote.text || ''), img: String(m.quote.img || '') };
    }
    return vm;
  }

  B.register({
    key: 'vchat',
    account: 'vchat',
    label: 'vchat',
    title: 'vchat',
    storageKey: KEY,
    load: function (cid) {
      const doc = B.readDoc(KEY) || {};
      const list = doc.chats && Array.isArray(doc.chats[cid]) ? doc.chats[cid] : [];
      return { msgs: list.map(normMsg).filter(Boolean) };
    },
    send: function (cid, text) {
      const doc = B.readDoc(KEY) || {};
      if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
      if (!Array.isArray(doc.chats[cid])) doc.chats[cid] = [];
      const at = Date.now();
      doc.chats[cid].push({
        id: B.uid('vm'), from: 'them', kind: 'text', text: text, img: '', at: at, viaPhone: 1
      });
      if (doc.chats[cid].length > 500) doc.chats[cid] = doc.chats[cid].slice(-500);
      if (!doc.unread || typeof doc.unread !== 'object') doc.unread = {};
      doc.unread[cid] = Math.min(999, (B.num(doc.unread[cid]) || 0) + 1);
      doc.v = B.num(doc.v, 4) || 4;
      return B.writeDoc(KEY, doc);
    }
  });
})();
