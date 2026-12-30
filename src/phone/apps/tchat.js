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

  function readPair(cid, create) {
    const doc = B.readDoc(KEY) || {};
    if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
    let d = doc.chats[cid];
    if ((!d || typeof d !== 'object') && create) d = doc.chats[cid] = { messages: [] };
    return { doc: doc, d: d && typeof d === 'object' ? d : null };
  }

  B.register({
    key: 'tchat',
    account: 'tchat',
    cardKind: 'card',
    label: 'tchat',
    title: 'tchat',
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
      const next = String(text || '').slice(0, 1000);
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
      const kind = p.kind === 'emoji' ? 'emoji' : (p.kind === 'image' ? 'image' : (p.kind === 'card' ? 'card' : 'text'));
      const m = { id: B.uid('tc'), from: 'ta', kind: kind, text: '', at: at, viaPhone: 1 };
      if (kind === 'image') { m.img = String(p.src || ''); m.src = String(p.src || ''); m.text = String(p.text || '图片'); }
      else if (kind === 'card') { m.text = String(p.text || ''); m.card = { label: '字卡', quote: String(p.text || '') }; }
      else m.text = String(p.text || '');
      if (p.quote && p.quote.text) {
        m.quote = { from: p.quote.mine ? 'ta' : 'me', text: String(p.quote.text).slice(0, 120) };
      }
      d.messages.push(m);
      if (d.messages.length > 600) d.messages = d.messages.slice(-600);
      d.draft = '';
      if (!doc.v) doc.v = 1;
      return B.writeDoc(KEY, doc);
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
