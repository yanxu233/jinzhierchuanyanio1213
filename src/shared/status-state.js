/* yanio · 状态存储（多联系人）
   同一个 yanio.status.state.v1 里按联系人分开：
   - 默认联系人 ta 继续用旧结构：all.ta / all.me / all.history / all.statusNote / all.autoAt；
   - 其他联系人存 all.contacts.<cid>.{ta,me}、all.histories.<cid>.{ta,me}、
     all.notes.<cid>、all.autoAts.<cid>。
   这样旧数据零迁移，每位联系人和「我」的在线状态 / 心情 / 历史都各自独立。 */
(function () {
  const Y = window.Y;
  if (!Y) return;
  const KEY = 'yanio.status.state.v1';

  function read() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function write(o) {
    try { localStorage.setItem(KEY, JSON.stringify(o)); return true; }
    catch (e) { return false; }
  }
  function activeId() {
    try { if (Y.contacts && Y.contacts.activeId) return Y.contacts.activeId() || 'ta'; } catch (e) {}
    return 'ta';
  }
  function ensureObj(parent, key, create) {
    if (parent[key] && typeof parent[key] === 'object') return parent[key];
    if (!create) return null;
    parent[key] = {};
    return parent[key];
  }
  /* who: 'ta'（联系人）| 'me'（我） */
  function state(all, cid, who, create) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') {
      if (all[who] && typeof all[who] === 'object') return all[who];
      if (!create) return {};
      all[who] = {};
      return all[who];
    }
    if (!create) {
      const c = all.contacts && all.contacts[cid];
      return (c && c[who] && typeof c[who] === 'object') ? c[who] : {};
    }
    const contacts = ensureObj(all, 'contacts', true);
    const bucket = ensureObj(contacts, cid, true);
    return ensureObj(bucket, who, true);
  }
  /* 历史：who 'ta'|'me'，type 'chat'|'mood' */
  function history(all, cid, who, type, create) {
    all = all || read();
    cid = String(cid || activeId());
    let root;
    if (cid === 'ta') {
      root = ensureObj(all, 'history', create);
    } else {
      if (!create) {
        const hs = all.histories && all.histories[cid];
        if (!hs || typeof hs !== 'object') return [];
      } else {
        const histories = ensureObj(all, 'histories', true);
        root = ensureObj(histories, cid, true);
      }
      if (!root) root = all.histories && all.histories[cid];
    }
    if (!root) return [];
    const w = ensureObj(root, who, create);
    if (!w) return [];
    if (Array.isArray(w[type])) return w[type];
    if (!create) return [];
    w[type] = [];
    return w[type];
  }
  function getNote(all, cid) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') return all.statusNote && typeof all.statusNote === 'object' ? all.statusNote : null;
    const notes = all.notes && typeof all.notes === 'object' ? all.notes : null;
    return notes && notes[cid] && typeof notes[cid] === 'object' ? notes[cid] : null;
  }
  function setNote(all, cid, note) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') { all.statusNote = note; return; }
    const notes = ensureObj(all, 'notes', true);
    notes[cid] = note;
  }
  function clearNote(all, cid) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') { delete all.statusNote; return; }
    if (all.notes && typeof all.notes === 'object') delete all.notes[cid];
  }
  function getAutoAt(all, cid) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') return Number(all.autoAt) || 0;
    const map = all.autoAts && typeof all.autoAts === 'object' ? all.autoAts : null;
    return map ? (Number(map[cid]) || 0) : 0;
  }
  function setAutoAt(all, cid, ts) {
    all = all || read();
    cid = String(cid || activeId());
    if (cid === 'ta') { all.autoAt = Number(ts) || Date.now(); return; }
    const map = ensureObj(all, 'autoAts', true);
    map[cid] = Number(ts) || Date.now();
  }

  Y.statusState = {
    KEY: KEY,
    read: read,
    write: write,
    activeId: activeId,
    state: state,
    history: history,
    getNote: getNote,
    setNote: setNote,
    clearNote: clearNote,
    getAutoAt: getAutoAt,
    setAutoAt: setAutoAt
  };
})();
