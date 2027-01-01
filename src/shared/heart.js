/* yanio · 心率 / 消息心跳
   聊天里联系人消息旁的小心跳，和 TA 手机「健康」应用共用同一套区间与状态文案。
   恒定区间 / 权重 / 文案，别在两处各写一份，不然同一条消息两边数字会打架。
   七个聊天框（聊天 / 短信 / 动态私信 / qchat / vchat / tchat / 音乐私信）共用这里的
   概率与渲染；是否允许触发由 yanio.chatperm.v1 的 heart 权限按聊天框 / 联系人控制。 */
(function (root) {
  const Y = root.Y = root.Y || {};
  const U = Y.util || {};
  const H = {};

  H.ranges = [
    [60, 75, .15, '平静、放松'],
    [76, 90, .25, '日常陪伴、轻微心动'],
    [91, 105, .25, '害羞、紧张、心动'],
    [106, 120, .20, '明显激动、亲密互动'],
    [121, 135, .09, '强烈心动、情绪兴奋'],
    [136, 150, .05, '非常激动、强烈情绪波动'],
    [151, 160, .01, '短暂的高峰状态']
  ];
  /* 每条联系人消息带心跳的概率（按消息内容 / 时间做稳定散列，刷新不变） */
  H.CHANCE = .3;

  /* 按 bpm 找状态文案（健康页事件峰值也走这一份） */
  H.statusOf = function (bpm) {
    const n = Math.max(40, Math.min(180, Math.round(Number(bpm) || 68)));
    for (let i = 0; i < H.ranges.length; i++) {
      if (n <= H.ranges[i][1]) return H.ranges[i][3];
    }
    return H.ranges[H.ranges.length - 1][3];
  };

  /* 按区间权重随机抽一个；rnd 可注入稳定随机源 */
  H.draw = function (rnd) {
    const rf = typeof rnd === 'function' ? rnd : Math.random;
    let r = rf();
    for (let i = 0; i < H.ranges.length; i++) {
      const row = H.ranges[i];
      if (r < row[2]) {
        const bpm = row[0] + Math.floor(rf() * (row[1] - row[0] + 1));
        return { bpm: bpm, status: row[3] };
      }
      r -= row[2];
    }
    return { bpm: 68, status: H.ranges[0][3] };
  };

  H.seed = function (str) {
    return U.hash ? U.hash(String(str)) : 1;
  };

  function hash32(str) {
    let h = 2166136261 >>> 0;
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  H.rng = function (str) {
    return mulberry32(hash32(str));
  };

  function chatPermApi() {
    try {
      if (Y.chatPerm) return Y.chatPerm;
      if (root.YanioChatPerm) return root.YanioChatPerm;
      const p = root.parent;
      if (p && p !== root) {
        if (p.YanioChatPerm) return p.YanioChatPerm;
        if (p.Y && p.Y.chatPerm) return p.Y.chatPerm;
      }
    } catch (e) {}
    return null;
  }

  /* 是否允许在该聊天框显示联系人消息心跳（heart 权限；缺省全开） */
  H.allowed = function (box, cid) {
    if (!box) return true;
    const P = chatPermApi();
    if (!P || typeof P.can !== 'function') return true;
    try {
      if (Array.isArray(P.BOX_IDS) && P.BOX_IDS.indexOf(box) < 0) return false;
      return !!P.can('heart', box, cid);
    } catch (e) { return true; }
  };

  /* 给一条联系人消息决定是否带心跳：
     - box：'chat' | 'sms' | 'dm' | 'qchat' | 'vchat' | 'tchat' | 'music'
     - cid：联系人 id（用于按联系人权限）
     - m：至少带 id / at / kind / text 的消息对象（调用方保证是联系人发来的）
     以聊天框 + 联系人 + 消息身份做稳定散列，同一消息每次渲染结果一致，不闪不跳。 */
  H.forMessage = function (box, cid, m, opts) {
    if (!m) return null;
    if (!H.allowed(box, cid)) return null;
    const o = opts || {};
    const parts = [
      'hr-v1', box || '', cid == null ? '' : String(cid),
      m.id || m.mid || '', Number(m.at) || 0,
      m.from || '', m.kind || m.type || '',
      String(m.text || m.img || m.src || m.quote && m.quote.text || '').slice(0, 80)
    ];
    const rnd = H.rng(parts.join('|'));
    const chance = o.chance == null ? H.CHANCE : Number(o.chance);
    if (!(chance > 0)) return null;
    if (rnd() >= chance) return null;
    return H.draw(rnd);
  };

  function escAttr(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  H.svg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3c-4.8-2.9-8-5.6-9.1-8.4A4.8 4.8 0 0 1 12 6.9a4.8 4.8 0 0 1 9.1 5c-1.1 2.8-4.3 5.5-9.1 8.4Z"/></svg>';

  /* HTML 字符串版（短信 / 私信 / qchat / vchat / tchat / 音乐私信） */
  H.html = function (hr, extra) {
    if (!hr || !(Number(hr.bpm) > 0)) return '';
    const bpm = Math.round(Number(hr.bpm));
    const status = String(hr.status || H.statusOf(bpm));
    const label = '心率 ' + bpm + ' BPM，' + status;
    const cls = 'hr' + (extra ? ' ' + String(extra).trim() : '');
    return '<span class="' + escAttr(cls) + '" role="img" aria-label="' + escAttr(label) +
      '" title="' + escAttr(bpm + ' BPM · ' + status) + '" style="--beat:' + (60 / bpm).toFixed(2) + 's">' +
      H.svg + '<b>' + bpm + '</b></span>';
  };

  /* DOM 节点版（聊天视图） */
  H.node = function (hr, extra) {
    const el = root.document ? root.document.createElement('span') : null;
    if (!el) return null;
    const bpm = Math.max(1, Math.round(Number(hr && hr.bpm) || 68));
    const status = String((hr && hr.status) || H.statusOf(bpm));
    el.className = 'hr' + (extra ? ' ' + String(extra).trim() : '');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', '心率 ' + bpm + ' BPM，' + status);
    el.title = bpm + ' BPM · ' + status;
    el.style.setProperty('--beat', (60 / bpm).toFixed(2) + 's');
    el.innerHTML = H.svg + '<b>' + bpm + '</b>';
    return el;
  };

  Y.heart = H;
  if (typeof module === 'object' && module.exports) module.exports = H;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
