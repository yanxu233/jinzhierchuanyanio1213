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

  function readPair(cid, create) {
    const doc = B.readDoc(KEY) || {};
    if (!doc.chats || typeof doc.chats !== 'object') doc.chats = {};
    if (create && !Array.isArray(doc.chats[cid])) doc.chats[cid] = [];
    return { doc: doc, arr: Array.isArray(doc.chats[cid]) ? doc.chats[cid] : null };
  }

  B.register({
    key: 'vchat',
    account: 'vchat',
    money: true,
    label: 'vchat',
    title: 'vchat',
    storageKey: KEY,
    load: function (cid) {
      const pair = readPair(cid, false);
      return { msgs: (pair.arr || []).map(normMsg).filter(Boolean) };
    },
    readDraft: function (cid) {
      const doc = B.readDoc(KEY) || {};
      return doc.drafts && typeof doc.drafts === 'object' ? String(doc.drafts[cid] || '') : '';
    },
    writeDraft: function (cid, text) {
      const doc = B.readDoc(KEY) || {};
      if (!doc.drafts || typeof doc.drafts !== 'object' || Array.isArray(doc.drafts)) doc.drafts = {};
      const next = String(text || '').slice(0, 1000);
      if (next) doc.drafts[cid] = next; else delete doc.drafts[cid];
      return B.writeDoc(KEY, doc);
    },
    send: function (cid, p) {
      const pair = readPair(cid, true);
      const doc = pair.doc;
      const arr = pair.arr;
      const at = Date.now();
      const kind = p.kind === 'emoji' ? 'emoji' : (p.kind === 'image' ? 'img' : 'text');
      const m = { id: B.uid('vm'), from: 'them', kind: kind, text: '', img: '', at: at, viaPhone: 1 };
      if (kind === 'img') { m.img = String(p.src || ''); m.text = String(p.text || ''); }
      else m.text = String(p.text || '');
      if (p.quote && p.quote.text) {
        m.quote = { from: p.quote.mine ? 'them' : 'me', text: String(p.quote.text).slice(0, 120) };
      }
      arr.push(m);
      if (arr.length > 500) doc.chats[cid] = arr.slice(-500);
      if (!doc.v) doc.v = B.num(doc.v, 4) || 4;
      if (doc.drafts && typeof doc.drafts === 'object') delete doc.drafts[cid];
      return B.writeDoc(KEY, doc);
    },
    sendMoney: function (cid, type, amountYuan, word) {
      const pair = readPair(cid, true);
      const doc = pair.doc;
      const arr = pair.arr;
      const at = Date.now();
      const amount = Math.round((Number(amountYuan) || 0) * 100) / 100;
      const m = { id: B.uid('vm'), from: 'them', kind: type === 'transfer' ? 'transfer' : 'packet', text: '', img: '', at: at, viaPhone: 1 };
      if (type === 'transfer') m.transfer = { amount: amount, note: String(word || '').slice(0, 40), accepted: false, acceptedAt: 0 };
      else m.packet = { amount: amount, bless: String(word || '恭喜发财，大吉大利').slice(0, 30), opened: false, openedAt: 0, fromCard: '', cardId: '', openedBy: '' };
      arr.push(m);
      if (arr.length > 500) doc.chats[cid] = arr.slice(-500);
      if (!doc.v) doc.v = B.num(doc.v, 4) || 4;
      if (doc.drafts && typeof doc.drafts === 'object') delete doc.drafts[cid];
      return B.writeDoc(KEY, doc);
    },
    recall: function (cid, id) {
      const pair = readPair(cid, false);
      const arr = pair.arr || [];
      const m = arr.filter(function (x) { return x && String(x.id) === String(id); })[0];
      if (!m) return false;
      m.recalled = 1;
      m.recalledAt = Date.now();
      return B.writeDoc(KEY, pair.doc);
    },
    remove: function (cid, id) {
      const pair = readPair(cid, false);
      const arr = pair.arr;
      if (!arr) return false;
      const i = arr.findIndex(function (x) { return x && String(x.id) === String(id); });
      if (i < 0) return false;
      arr.splice(i, 1);
      return B.writeDoc(KEY, pair.doc);
    }
  });
})();
