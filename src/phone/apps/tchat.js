/* yanio · 梦角手机应用：tchat（联系人视角）
   读写 yanio.tchat.v1 的 chats.<cid>.messages，不另存一份。 */
(function () {
  const Y = window.Y;
  const B = Y.phoneBoxChat;
  const KEY = 'yanio.tchat.v1';

  function normMsg(m) {
    if (!m || typeof m !== 'object') return null;
    const vm = B.viewBase(m);
    if (m.from === 'sys' || m.kind === 'sys' || m.kind === 'quiet' || m.kind === 'recall') {
      vm.sys = true;
      vm.text = String(m.text || (m.kind === 'recall' ? '消息已撤回' : ''));
      return vm;
    }
    vm.mine = m.from === 'ta';
    vm.kind = String(m.kind || 'text');
    if (vm.kind === 'image' || vm.kind === 'sticker') {
      vm.src = String(m.img || m.src || '');
      vm.text = String(m.text || (vm.kind === 'sticker' ? '表情包' : '图片'));
    } else if (vm.kind === 'voice') {
      vm.dur = B.num(m.dur || (m.voice && m.voice.dur), 1);
    } else if (vm.kind === 'packet') {
      vm.packet = { amount: m.packet && m.packet.amount != null ? B.num(m.packet.amount) : null, bless: String(m.packet && m.packet.bless || ''), opened: !!(m.packet && m.packet.opened) };
      vm.cents = false;
    } else if (vm.kind === 'card') {
      vm.card = Object.assign({}, m.card || {});
    } else if (vm.kind === 'gift') {
      vm.gift = Object.assign({}, m.gift || {});
    } else if (vm.kind === 'music') {
      vm.music = Object.assign({}, m.music || {});
    } else if (vm.kind === 'wenxin') {
      vm.wenxin = Object.assign({}, m.wenxin || {});
    }
    if (m.quote && m.quote.text) vm.quote = { text: String(m.quote.text) };
    return vm;
  }

  B.register({
    key: 'tchat',
    account: 'tchat',
    label: 'tchat',
    title: 'tchat',
    storageKey: KEY,
    load: function (cid) {
      const doc = B.readDoc(KEY) || {};
      const d = doc.chats && doc.chats[cid];
      const list = d && Array.isArray(d.messages) ? d.messages : [];
      return { msgs: list.map(normMsg).filter(Boolean) };
    },
    send: function (cid, text) {
      const doc = B.readDoc(KEY) || {};
      if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
      let d = doc.chats[cid];
      if (!d || typeof d !== 'object') d = doc.chats[cid] = { messages: [] };
      if (!Array.isArray(d.messages)) d.messages = [];
      const at = Date.now();
      d.messages.push({ id: B.uid('tc'), from: 'ta', kind: 'text', text: text, at: at, viaPhone: 1 });
      if (d.messages.length > 600) d.messages = d.messages.slice(-600);
      d.unread = Math.min(999, (B.num(d.unread) || 0) + 1);
      if (!doc.v) doc.v = 1;
      return B.writeDoc(KEY, doc);
    }
  });
})();
