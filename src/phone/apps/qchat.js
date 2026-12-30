/* yanio · 梦角手机应用：qchat（联系人视角）
   读写 yanio.qchat.v1 的 threads.<cid>，不另存一份。 */
(function () {
  const Y = window.Y;
  const B = Y.phoneBoxChat;
  const KEY = 'yanio.qchat.v1';

  function normMsg(m) {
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
      const mu = m.music && typeof m.music === 'object' ? m.music : {};
      vm.music = { title: String(mu.title || ''), artist: String(mu.artist || '') };
      if (mu.invite || mu.inviteId) {
        vm.music.invite = 1;
        vm.music.inviteId = String(mu.inviteId || '');
        vm.music.inviteState = String(mu.inviteState || 'pending');
        vm.music.inviteBy = mu.inviteBy === 'ta' ? 'ta' : 'me';
      }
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

  function ensureThread(cid, create) {
    const doc = B.readDoc(KEY) || {};
    if (!doc.threads || typeof doc.threads !== 'object') doc.threads = {};
    let th = doc.threads[cid];
    if ((!th || typeof th !== 'object') && create) {
      th = doc.threads[cid] = { msgs: [], pending: [], unread: 0, draft: '', updatedAt: 0, lastReadAt: 0 };
    }
    return { doc: doc, th: th };
  }

  B.register({
    key: 'qchat',
    account: 'qchat',
    money: true,
    label: 'qchat',
    title: 'qchat',
    storageKey: KEY,
    load: function (cid) {
      const pair = ensureThread(cid, false);
      const th = pair.th;
      const list = th && Array.isArray(th.msgs) ? th.msgs : [];
      return { msgs: list.map(normMsg).filter(Boolean) };
    },
    readDraft: function (cid) {
      const pair = ensureThread(cid, false);
      return pair.th ? String(pair.th.draft || '') : '';
    },
    writeDraft: function (cid, text) {
      const pair = ensureThread(cid, !!String(text || '').trim());
      if (!pair.th) return true;
      const next = String(text || '').slice(0, 600);
      if (String(pair.th.draft || '') === next) return true;
      pair.th.draft = next;
      return B.writeDoc(KEY, pair.doc);
    },
    send: function (cid, p) {
      const pair = ensureThread(cid, true);
      const doc = pair.doc;
      const th = pair.th;
      if (!Array.isArray(th.msgs)) th.msgs = [];
      const at = Date.now();
      const kind = p.kind === 'emoji' ? 'emoji' : (p.kind === 'image' ? 'image' : 'text');
      const m = { id: B.uid('qm'), from: 'ta', kind: kind, text: '', at: at, read: false, recalled: false, viaPhone: 1 };
      if (kind === 'image') { m.src = String(p.src || ''); m.text = String(p.text || '图片'); }
      else m.text = String(p.text || '');
      if (p.quote && p.quote.text && (kind === 'text' || kind === 'emoji')) {
        m.quote = { from: p.quote.mine ? 'ta' : 'me', text: String(p.quote.text).slice(0, 120) };
      }
      th.msgs.push(m);
      if (th.msgs.length > 240) th.msgs = th.msgs.slice(-240);
      th.updatedAt = at;
      th.draft = '';
      return B.writeDoc(KEY, doc);
    },
    sendMoney: function (cid, type, amountYuan, word) {
      const pair = ensureThread(cid, true);
      const doc = pair.doc;
      const th = pair.th;
      if (!Array.isArray(th.msgs)) th.msgs = [];
      const at = Date.now();
      const cents = Math.max(1, Math.round(Number(amountYuan) * 100));
      const m = { id: B.uid('qm'), from: 'ta', at: at, read: false, recalled: false, viaPhone: 1 };
      if (type === 'transfer') {
        m.kind = 'transfer';
        m.text = '';
        m.transfer = { amount: cents, note: String(word || '').slice(0, 40), accepted: false, acceptedAt: 0 };
      } else {
        m.kind = 'packet';
        m.text = '';
        m.packet = { amount: cents, bless: String(word || '恭喜发财，大吉大利').slice(0, 40), opened: false, openedAt: 0 };
      }
      th.msgs.push(m);
      if (th.msgs.length > 240) th.msgs = th.msgs.slice(-240);
      th.updatedAt = at;
      th.draft = '';
      return B.writeDoc(KEY, doc);
    },
    recall: function (cid, id) {
      const pair = ensureThread(cid, false);
      const arr = pair.th && Array.isArray(pair.th.msgs) ? pair.th.msgs : [];
      const m = arr.filter(function (x) { return x && String(x.id) === String(id); })[0];
      if (!m) return false;
      m.recalled = true;
      m.recalledAt = Date.now();
      return B.writeDoc(KEY, pair.doc);
    },
    remove: function (cid, id) {
      const pair = ensureThread(cid, false);
      const arr = pair.th && Array.isArray(pair.th.msgs) ? pair.th.msgs : null;
      if (!arr) return false;
      const i = arr.findIndex(function (x) { return x && String(x.id) === String(id); });
      if (i < 0) return false;
      arr.splice(i, 1);
      return B.writeDoc(KEY, pair.doc);
    }
  });
})();
