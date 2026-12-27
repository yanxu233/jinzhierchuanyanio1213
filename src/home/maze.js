/* yanio · 桌面第四页：迷宫（和联系人合作逃出）
   - 开房间 → 邀请通讯录联系人（对方同意 / 婉拒）→ 开始行动
   - 你从左上出发，TA 从右下出发，出口在迷宫中央；两人都到出口才算逃出
   - TA 会自己按最短路找出口（岔路偶尔会绕一下）；TA 走过一步后可以申请接管方向，
     同意后方向键 / WASD / 滑动 / 点相邻格控制 TA，也可以随时还回给 TA 自己走
   - 房间 / 对局 / 战绩写 yanio.maze.v1；纯前端 classic script，不引依赖 */
(function () {
  "use strict";

  /* ================= 纯规则（浏览器挂 window.MazeCore，Node 单测直接 require） ================= */
  function core() {
    const MAPS = {
      small: { id: 'small', n: 15, name: '小径', sub: '15 × 15', tag: '轻松', desc: '林间小径，先熟悉怎么配合', braid: 0.18, rooms: 1 },
      medium: { id: 'medium', n: 21, name: '回廊', sub: '21 × 21', tag: '标准', desc: '有环路和空厅，岔路变多', braid: 0.24, rooms: 2 },
      large: { id: 'large', n: 25, name: '深宫', sub: '25 × 25', tag: '挑战', desc: '大迷宫，最好申请接管一起走', braid: 0.30, rooms: 3 }
    };
    const MAP_ORDER = ['small', 'medium', 'large'];
    const DEFAULT_MAP = 'medium';

    function mapInfo(id) {
      return MAPS[id] || MAPS[DEFAULT_MAP];
    }
    function normalizeMap(id) {
      return MAPS[id] ? id : DEFAULT_MAP;
    }
    function randInt(a, b, rand) {
      const r = typeof rand === 'function' ? rand : Math.random;
      return a + Math.floor(r() * (b - a + 1));
    }
    function shuffle(list, rand) {
      const r = typeof rand === 'function' ? rand : Math.random;
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const t = list[i]; list[i] = list[j]; list[j] = t;
      }
      return list;
    }

    /* 递归回溯生成完美迷宫 → 挖几块空厅 → 打通部分夹在两段通道之间的墙形成环路 */
    function makeMaze(n, opts) {
      opts = opts || {};
      const rand = typeof opts.rand === 'function' ? opts.rand : Math.random;
      const size = Math.max(5, Math.trunc(Number(n) || 15));
      const g = Array.from({ length: size }, function () { return Array(size).fill(1); });
      const stack = [{ x: 1, y: 1 }];
      g[1][1] = 0;
      const steps = [[0, 2], [0, -2], [2, 0], [-2, 0]];
      while (stack.length) {
        const cur = stack[stack.length - 1];
        const cand = [];
        for (let i = 0; i < steps.length; i++) {
          const nx = cur.x + steps[i][0], ny = cur.y + steps[i][1];
          if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && g[ny][nx] === 1) {
            cand.push({ x: nx, y: ny, wx: cur.x + steps[i][0] / 2, wy: cur.y + steps[i][1] / 2 });
          }
        }
        if (!cand.length) { stack.pop(); continue; }
        const pick = cand[Math.floor(rand() * cand.length)];
        g[pick.wy][pick.wx] = 0;
        g[pick.y][pick.x] = 0;
        stack.push({ x: pick.x, y: pick.y });
      }

      /* 空厅：3×3 或 5×5 的开阔区，保留外圈墙 */
      const roomCount = Math.max(0, Math.min(6, Math.trunc(opts.rooms == null ? 0 : opts.rooms)));
      for (let i = 0; i < roomCount; i++) {
        const rw = 3 + 2 * Math.floor(rand() * 2);
        const rh = 3 + 2 * Math.floor(rand() * 2);
        const maxX = size - 1 - rw;
        const maxY = size - 1 - rh;
        if (maxX < 2 || maxY < 2) break;
        const x0 = 2 + Math.floor(rand() * Math.max(1, maxX - 1));
        const y0 = 2 + Math.floor(rand() * Math.max(1, maxY - 1));
        for (let y = y0; y < y0 + rh && y < size - 1; y++) {
          for (let x = x0; x < x0 + rw && x < size - 1; x++) g[y][x] = 0;
        }
      }

      /* 环路：把左右 / 上下都通的墙打通一部分，不再只有唯一路径 */
      const braid = Math.max(0, Math.min(0.6, opts.braid == null ? 0 : (Number(opts.braid) || 0)));
      if (braid > 0) {
        const cand = [];
        for (let y = 1; y < size - 1; y++) {
          for (let x = 1; x < size - 1; x++) {
            if (g[y][x] !== 1) continue;
            if (g[y][x - 1] === 0 && g[y][x + 1] === 0) cand.push({ x: x, y: y });
            else if (g[y - 1][x] === 0 && g[y + 1][x] === 0) cand.push({ x: x, y: y });
          }
        }
        shuffle(cand, rand);
        const removeN = Math.min(cand.length, Math.round(cand.length * braid));
        for (let i = 0; i < removeN; i++) g[cand[i].y][cand[i].x] = 0;
      }

      g[1][1] = 0;
      g[size - 2][size - 2] = 0;
      return g;
    }

    function bfs(g, sx, sy, tx, ty) {
      const n = g.length;
      if (!n || sx < 0 || sy < 0 || tx < 0 || ty < 0 || sx >= n || sy >= n || tx >= n || ty >= n) return [];
      if (g[sy][sx] !== 0 || g[ty][tx] !== 0) return [];
      const q = [{ x: sx, y: sy, prev: null }];
      const seen = new Set([sx + ',' + sy]);
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        if (cur.x === tx && cur.y === ty) {
          const p = [];
          let node = cur;
          while (node) { p.push({ x: node.x, y: node.y }); node = node.prev; }
          return p.reverse();
        }
        const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        for (let i = 0; i < dirs.length; i++) {
          const nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1];
          const k = nx + ',' + ny;
          if (nx >= 0 && nx < n && ny >= 0 && ny < n && g[ny][nx] === 0 && !seen.has(k)) {
            seen.add(k);
            q.push({ x: nx, y: ny, prev: cur });
          }
        }
      }
      return [];
    }

    function neighbors(g, x, y) {
      const n = g.length;
      const out = [];
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let i = 0; i < dirs.length; i++) {
        const nx = x + dirs[i][0], ny = y + dirs[i][1];
        if (nx >= 0 && nx < n && ny >= 0 && ny < n && g[ny][nx] === 0) out.push({ x: nx, y: ny });
      }
      return out;
    }

    function findExit(g) {
      const n = g.length;
      const tx = Math.floor(n / 2), ty = Math.floor(n / 2);
      let best = null, bestDist = Infinity;
      for (let y = 1; y < n - 1; y++) {
        for (let x = 1; x < n - 1; x++) {
          if (g[y][x] !== 0) continue;
          if ((x === 1 && y === 1) || (x === n - 2 && y === n - 2)) continue;
          const dist = Math.abs(x - tx) + Math.abs(y - ty);
          if (dist < bestDist) { bestDist = dist; best = { x: x, y: y }; }
        }
      }
      if (best) return best;
      return { x: tx, y: ty };
    }

    function startSpots(g) {
      const n = g.length;
      return {
        me: { x: 1, y: 1 },
        ta: { x: n - 2, y: n - 2 },
        exit: findExit(g)
      };
    }

    /* TA 自动走一步：大致沿最短路，多岔路口偶尔往别的通道探头（不立刻回头） */
    function autoStep(g, pos, target, prev, rand) {
      if (!g || !pos || !target) return null;
      if (pos.x === target.x && pos.y === target.y) return null;
      const r = typeof rand === 'function' ? rand : Math.random;
      const path = bfs(g, pos.x, pos.y, target.x, target.y);
      if (path.length < 2) return null;
      const next = path[1];
      const nbs = neighbors(g, pos.x, pos.y);
      if (nbs.length > 2 && r() < 0.14) {
        const alt = nbs.filter(function (c) {
          if (prev && c.x === prev.x && c.y === prev.y) return false;
          return !(c.x === next.x && c.y === next.y);
        });
        if (alt.length) return alt[Math.floor(r() * alt.length)];
      }
      return { x: next.x, y: next.y };
    }

    function takeoverChance(isActive) {
      return isActive ? 0.86 : 0.76;
    }
    function rollTakeover(isActive, rand) {
      const r = typeof rand === 'function' ? rand : Math.random;
      return r() < takeoverChance(!!isActive);
    }

    function fmtTime(ms) {
      const s = Math.max(0, Number(ms) || 0) / 1000;
      const mm = Math.floor(s / 60);
      const ss = Math.floor(s % 60);
      const d = Math.floor((s - Math.floor(s)) * 10);
      return (mm ? mm + ':' : '') + String(ss).padStart(2, '0') + '.' + d;
    }

    return {
      MAPS: MAPS, MAP_ORDER: MAP_ORDER, DEFAULT_MAP: DEFAULT_MAP,
      mapInfo: mapInfo, normalizeMap: normalizeMap, randInt: randInt,
      makeMaze: makeMaze, bfs: bfs, neighbors: neighbors,
      findExit: findExit, startSpots: startSpots, autoStep: autoStep,
      takeoverChance: takeoverChance, rollTakeover: rollTakeover,
      fmtTime: fmtTime
    };
  }
  const MC = core();
  if (typeof window !== 'undefined') window.MazeCore = MC;
  if (typeof module === 'object' && module.exports) module.exports = MC;

  const H = (typeof window !== 'undefined' && window.Home) || null;
  if (!H) return;
  const Y = window.Y || {};
  const S = Y.store || {};
  const esc = H.esc || function (s) { return String(s == null ? '' : s); };

  const KEY = 'yanio.maze.v1';
  const DIRS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 }
  };
  const KEYS = {
    arrowup: 'up', w: 'up',
    arrowdown: 'down', s: 'down',
    arrowleft: 'left', a: 'left',
    arrowright: 'right', d: 'right'
  };
  const ACCEPT_LINES = ['好呀，一起出去。', '行，我跟着你走。', '收到，我把方向交给你。', '可以，别把我带进死胡同～'];
  const REJECT_LINES = ['我先自己找找看。', '再让我自己走走嘛。', '我认得路，等我一下～'];
  const TAKE_ACCEPT_LINES = ['好，你来带路。', '行，听你指挥。', '交给你啦，我们快出去。'];
  const TAKE_REJECT_LINES = ['我再自己找找看。', '等等，我好像快找到路了。', '让我再试一小段嘛。'];
  const RULES_TEXT = '你和联系人分别从左上、右下出发，一起走到中央出口；TA 会自己找路，TA 走过一步后你可以申请接管 TA 的方向。两个人都到出口就算逃出成功。';

  let DB = null;
  const UI = {
    root: null, canvas: null, ctx: null, cssSize: 0, swipe: null,
    inviteOpen: false, confirmDissolve: false
  };
  let inviteTimer = 0, tickTimer = 0, taTimer = 0, takeoverTimer = 0, retryTimer = 0;
  let resizeTimer = 0, flashTimer = 0;
  let avaCache = { src: '', img: null, ready: false };

  function toast(msg) {
    try { if (typeof H.toast === 'function') H.toast(msg, 2200); } catch (e) {}
  }
  function randInt(a, b) { return MC.randInt(a, b); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function genCode() { return String(100000 + Math.floor(Math.random() * 900000)); }
  function initialOf(name) {
    const s = String(name || '').trim();
    return s ? s.slice(0, 1).toUpperCase() : '?';
  }

  /* ---------------- 联系人 ---------------- */
  function contactList() {
    try { return (Y.contacts && Y.contacts.list) ? (Y.contacts.list() || []) : []; } catch (e) { return []; }
  }
  function activeContactId() {
    try { if (Y.contacts && Y.contacts.activeId) return String(Y.contacts.activeId() || ''); } catch (e) {}
    return '';
  }
  function contactName(id, fallback) {
    try {
      if (Y.contacts && Y.contacts.name) {
        const n = Y.contacts.name(id, 'chat');
        if (n) return n;
      }
    } catch (e) {}
    try {
      const c = (Y.contacts && Y.contacts.get) ? Y.contacts.get(id) : null;
      if (c && c.name) return c.name;
    } catch (e) {}
    return fallback || '联系人';
  }
  function contactAvatar(id) {
    try {
      const C = Y.contacts;
      const c = (C && C.get) ? C.get(id) : null;
      if (C && C.avatarSrc) {
        const u = C.avatarSrc(id);
        if (u) return u;
      } else if (c && c.avatar) return c.avatar;
    } catch (e) {}
    try {
      if (H.identity && typeof H.identity.avatar === 'function') {
        const a = H.identity.avatar('peer', 'sms', id);
        if (a) return a;
      }
    } catch (e) {}
    return '';
  }
  function myAvatar() {
    try {
      if (H.identity && typeof H.identity.avatar === 'function') {
        const a = H.identity.avatar('me', 'sms');
        if (a) return a;
      }
    } catch (e) {}
    return '';
  }
  function myName() {
    try {
      if (H.identity && typeof H.identity.name === 'function') {
        const n = H.identity.name('me', 'sms');
        if (n) return n;
      }
    } catch (e) {}
    return '我';
  }
  function seatName(seat) {
    if (!seat) return '';
    if (seat.kind === 'contact') {
      const nm = contactName(seat.contactId, seat.name);
      if (nm) seat.name = nm;
      return nm || '联系人';
    }
    return '';
  }
  function taName(r) {
    return (r && r.seat && r.seat.kind === 'contact') ? seatName(r.seat) : 'TA';
  }
  function avaHtml(name, src, extra) {
    const cls = 'mz-ava' + (extra ? ' ' + extra : '') + (src ? ' has-img' : '');
    if (src) return '<span class="' + cls + '" style="background-image:url(\'' + esc(src) + '\')" role="img" aria-label="' + esc(name || '头像') + '"></span>';
    return '<span class="' + cls + '" aria-hidden="true">' + esc(initialOf(name)) + '</span>';
  }

  /* ---------------- 存储 ---------------- */
  function defaultData() {
    return {
      v: 1, map: MC.DEFAULT_MAP,
      stats: { games: 0, escapes: 0, bestTime: 0, bestSteps: 0 },
      room: null
    };
  }
  function normLog(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (x) { return x && typeof x === 'object' && x.text; }).slice(-12).map(function (x) {
      return { at: Number(x.at) || Date.now(), text: String(x.text).slice(0, 180) };
    });
  }
  function normSeat(raw) {
    if (!raw || typeof raw !== 'object' || raw.kind !== 'contact' || !raw.contactId) return null;
    const state = ['pending', 'accepted', 'rejected'].indexOf(raw.state) >= 0 ? raw.state : 'pending';
    return {
      kind: 'contact', contactId: String(raw.contactId),
      name: String(raw.name || '联系人').slice(0, 24),
      state: state, due: Number(raw.due) || 0, invitedAt: Number(raw.invitedAt) || Date.now()
    };
  }
  function normGrid(raw, mapId) {
    const info = MC.mapInfo(mapId);
    if (!Array.isArray(raw) || raw.length !== info.n) return null;
    const out = [];
    for (let y = 0; y < info.n; y++) {
      const row = raw[y];
      if (!Array.isArray(row) || row.length !== info.n) return null;
      const nr = [];
      for (let x = 0; x < info.n; x++) nr.push(row[x] ? 1 : 0);
      out.push(nr);
    }
    return out;
  }
  function normTrail(raw, fallback, grid) {
    const n = grid.length;
    const out = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (p) {
        if (!p || typeof p !== 'object') return;
        const x = Math.trunc(Number(p.x)), y = Math.trunc(Number(p.y));
        if (x >= 0 && x < n && y >= 0 && y < n && grid[y][x] === 0) out.push({ x: x, y: y });
      });
    }
    if (!out.length) out.push({ x: fallback.x, y: fallback.y });
    return out.slice(-180);
  }
  function normActor(raw, fallback, grid, exit) {
    const n = grid.length;
    let x = fallback.x, y = fallback.y;
    if (raw && typeof raw === 'object') {
      const rx = Math.trunc(Number(raw.x)), ry = Math.trunc(Number(raw.y));
      if (rx >= 0 && rx < n && ry >= 0 && ry < n && grid[ry][rx] === 0) { x = rx; y = ry; }
    }
    const steps = Math.max(0, Math.min(99999, Math.trunc(Number(raw && raw.steps) || 0)));
    const done = !!(raw && raw.done) || (x === exit.x && y === exit.y);
    const trail = normTrail(raw && raw.trail, { x: x, y: y }, grid);
    if (trail[trail.length - 1].x !== x || trail[trail.length - 1].y !== y) trail.push({ x: x, y: y });
    let prev = null;
    if (raw && raw.prev && typeof raw.prev === 'object') {
      const px = Math.trunc(Number(raw.prev.x)), py = Math.trunc(Number(raw.prev.y));
      if (px >= 0 && px < n && py >= 0 && py < n && grid[py][px] === 0) prev = { x: px, y: py };
    }
    return { x: x, y: y, steps: steps, trail: trail, done: done, prev: prev };
  }
  function normGame(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const mapId = MC.normalizeMap(raw.map);
    const grid = normGrid(raw.grid, mapId);
    if (!grid) return null;
    const n = grid.length;
    const spots = MC.startSpots(grid);
    let exit = spots.exit;
    if (raw.exit && typeof raw.exit === 'object') {
      const ex = Math.trunc(Number(raw.exit.x)), ey = Math.trunc(Number(raw.exit.y));
      if (ex >= 0 && ex < n && ey >= 0 && ey < n && grid[ey][ex] === 0) exit = { x: ex, y: ey };
    }
    const me = normActor(raw.me, spots.me, grid, exit);
    const ta = normActor(raw.ta, spots.ta, grid, exit);
    me.prev = null;
    const tRaw = raw.takeover && typeof raw.takeover === 'object' ? raw.takeover : {};
    let tState = ['none', 'pending', 'accepted', 'rejected'].indexOf(tRaw.state) >= 0 ? tRaw.state : 'none';
    const overAtBoth = me.done && ta.done;
    const over = !!raw.over || overAtBoth;
    if (over || ta.done) {
      if (tState === 'pending') tState = 'none';
      if (ta.done && tState === 'accepted') tState = 'none';
    }
    const takeover = {
      state: tState,
      tries: Math.max(0, Math.min(99, Math.trunc(Number(tRaw.tries) || 0))),
      due: Number(tRaw.due) || 0,
      retryAt: Number(tRaw.retryAt) || 0,
      acceptedAt: Number(tRaw.acceptedAt) || 0
    };
    let control = raw.control === 'ta' ? 'ta' : 'me';
    if (takeover.state !== 'accepted' || ta.done) control = 'me';
    const startedAt = Number(raw.startedAt) || Date.now();
    const endedAt = Number(raw.endedAt) || 0;
    const duration = over ? Math.max(0, Number(raw.duration) || ((endedAt || startedAt) - startedAt)) : 0;
    return {
      map: mapId, n: n, grid: grid, exit: exit,
      me: me, ta: ta, control: control, takeover: takeover,
      startedAt: startedAt, endedAt: over ? (endedAt || startedAt + duration) : 0,
      duration: duration, over: over, result: over ? 'win' : '',
      settled: !!raw.settled
    };
  }
  function normRoom(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      code: String(raw.code || genCode()).slice(0, 8),
      createdAt: Number(raw.createdAt) || Date.now(),
      map: MC.normalizeMap(raw.map),
      seat: normSeat(raw.seat),
      log: normLog(raw.log),
      game: normGame(raw.game)
    };
  }
  function load() {
    if (DB) return DB;
    let raw = '';
    try { raw = localStorage.getItem(KEY) || ''; } catch (e) { raw = ''; }
    let v = null;
    try { v = raw ? JSON.parse(raw) : null; } catch (e) { v = null; }
    const out = defaultData();
    if (v && typeof v === 'object') {
      out.map = MC.normalizeMap(v.map);
      const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
      out.stats = {
        games: Math.max(0, Math.trunc(Number(st.games) || 0)),
        escapes: Math.max(0, Math.trunc(Number(st.escapes) || 0)),
        bestTime: Math.max(0, Math.trunc(Number(st.bestTime) || 0)),
        bestSteps: Math.max(0, Math.trunc(Number(st.bestSteps) || 0))
      };
      out.room = normRoom(v.room);
      if (out.room) out.room.map = MC.normalizeMap(out.room.map || out.map);
    }
    DB = out;
    return DB;
  }
  function save() {
    if (!DB) return false;
    try {
      if (S && typeof S.saveRaw === 'function') return S.saveRaw(KEY, DB) !== false;
      localStorage.setItem(KEY, JSON.stringify(DB));
      return true;
    } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify(DB)); return true; } catch (e2) { return false; }
    }
  }
  function pushLog(r, text) {
    if (!r) return;
    r.log = Array.isArray(r.log) ? r.log : [];
    r.log.push({ at: Date.now(), text: String(text || '').slice(0, 180) });
    if (r.log.length > 12) r.log = r.log.slice(-12);
  }
  function roomReady(r) {
    return !!(r && r.seat && r.seat.kind === 'contact' && r.seat.state === 'accepted');
  }
  function settle(d, g) {
    if (!g || g.settled) return;
    g.settled = true;
    const st = d.stats || (d.stats = { games: 0, escapes: 0, bestTime: 0, bestSteps: 0 });
    st.games = (Number(st.games) || 0) + 1;
    st.escapes = (Number(st.escapes) || 0) + 1;
    const total = (Number(g.me.steps) || 0) + (Number(g.ta.steps) || 0);
    if (!st.bestTime || g.duration < st.bestTime) st.bestTime = g.duration;
    if (!st.bestSteps || total < st.bestSteps) st.bestSteps = total;
  }
  function finishWin(d, g) {
    if (!g || g.over) return;
    g.over = true;
    g.result = 'win';
    g.endedAt = Date.now();
    g.duration = Math.max(0, g.endedAt - (g.startedAt || g.endedAt));
    g.takeover.state = 'none';
    g.control = 'me';
    settle(d, g);
    const r = d.room;
    if (r) {
      pushLog(r, '你们一起走出了「' + MC.mapInfo(g.map).name + '」！用时 ' + MC.fmtTime(g.duration) +
        '，你 ' + g.me.steps + ' 步，' + taName(r) + ' ' + g.ta.steps + ' 步。');
    }
  }

  /* ---------------- 房间动作 ---------------- */
  function createRoom() {
    const d = load();
    const map = MC.normalizeMap(d.map);
    d.room = {
      code: genCode(), createdAt: Date.now(), map: map, seat: null,
      log: [], game: null
    };
    pushLog(d.room, '房间已创建，邀请一位联系人一起走吧。');
    save();
    UI.confirmDissolve = false;
    UI.inviteOpen = contactList().length > 0;
    render();
  }
  function dissolveRoom() {
    const d = load();
    if (!d.room) return;
    d.room = null;
    UI.confirmDissolve = false;
    UI.inviteOpen = false;
    save();
    render();
  }
  function inviteContact(cid) {
    const d = load();
    const r = d.room;
    if (!r || r.game) return false;
    if (!cid) return false;
    const name = contactName(cid, '联系人');
    if (r.seat && r.seat.kind === 'contact') {
      if (r.seat.state === 'accepted') {
        toast(name + ' 已经在房间里了');
        return false;
      }
      if (r.seat.state === 'pending') {
        if (r.seat.contactId === cid) toast('正在等待 ' + name + ' 回应');
        else toast('先等 ' + seatName(r.seat) + ' 回应，或取消后再邀请');
        return false;
      }
    }
    const now = Date.now();
    r.seat = {
      kind: 'contact', contactId: String(cid), name: name,
      state: 'pending', invitedAt: now, due: now + randInt(1300, 2700)
    };
    pushLog(r, '已向 ' + name + ' 发出邀请，等待回应…');
    save();
    UI.inviteOpen = false;
    toast('已邀请 ' + name);
    render();
    return true;
  }
  function cancelInvite() {
    const d = load();
    const r = d.room;
    if (!r || !r.seat || r.seat.state !== 'pending') return;
    const name = seatName(r.seat);
    r.seat = null;
    pushLog(r, '你取消了邀请。');
    save();
    toast('已取消邀请 ' + name);
    render();
  }
  function removeSeat() {
    const d = load();
    const r = d.room;
    if (!r || !r.seat) return;
    const name = seatName(r.seat);
    r.seat = null;
    pushLog(r, name + ' 离开了房间。');
    save();
    render();
  }
  function reinviteSeat() {
    const d = load();
    const r = d.room;
    if (!r || !r.seat || r.seat.kind !== 'contact' || r.seat.state !== 'rejected') return;
    const name = seatName(r.seat);
    const now = Date.now();
    r.seat.state = 'pending';
    r.seat.invitedAt = now;
    r.seat.due = now + randInt(1300, 2700);
    pushLog(r, '再次邀请 ' + name + '，等待回应…');
    save();
    toast('已重新邀请 ' + name);
    render();
  }
  function resolveSeat(r) {
    const seat = r && r.seat;
    if (!seat || seat.kind !== 'contact' || seat.state !== 'pending') return false;
    const now = Date.now();
    if ((seat.due || 0) > now) return false;
    const name = seatName(seat);
    const chance = MC.takeoverChance(seat.contactId === activeContactId());
    if (Math.random() < chance) {
      seat.state = 'accepted';
      pushLog(r, name + ' 同意了：' + pick(ACCEPT_LINES));
      toast(name + ' 同意加入，可以开始行动了');
    } else {
      seat.state = 'rejected';
      pushLog(r, name + ' 婉拒了：' + pick(REJECT_LINES));
      toast(name + ' 婉拒了邀请');
    }
    return true;
  }
  function startGame() {
    const d = load();
    const r = d.room;
    if (!r) { toast('先开一个房间'); return false; }
    if (!roomReady(r)) { toast('先邀请一位联系人并等 TA 同意'); return false; }
    const mapId = MC.normalizeMap(r.map);
    const info = MC.mapInfo(mapId);
    const grid = MC.makeMaze(info.n, { braid: info.braid, rooms: info.rooms });
    const spots = MC.startSpots(grid);
    const now = Date.now();
    r.game = {
      map: mapId, n: grid.length, grid: grid, exit: spots.exit,
      me: { x: spots.me.x, y: spots.me.y, steps: 0, trail: [{ x: spots.me.x, y: spots.me.y }], done: false },
      ta: { x: spots.ta.x, y: spots.ta.y, steps: 0, trail: [{ x: spots.ta.x, y: spots.ta.y }], prev: null, done: false },
      control: 'me',
      takeover: { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 },
      startedAt: now, endedAt: 0, duration: 0, over: false, result: '', settled: false
    };
    pushLog(r, '开始行动：你们进入「' + info.name + '」（' + info.sub + '），各自出发。');
    save();
    UI.inviteOpen = false;
    UI.confirmDissolve = false;
    toast('开始行动，TA 也开始找路了');
    render();
    return true;
  }
  function leaveGame(ask) {
    const d0 = load();
    if (!d0.room || !d0.room.game) return;
    const go = function () {
      const d = load();
      if (!d.room || !d.room.game) return;
      d.room.game = null;
      pushLog(d.room, '回到房间，准备下一次出发。');
      save();
      render();
    };
    if (ask && !d0.room.game.over && typeof H.confirm === 'function') {
      H.confirm('回到房间', '当前这局进度会清空，回到房间重新准备？', '回房间').then(function (ok) { if (ok) go(); });
    } else go();
  }
  function restartGame(ask) {
    const d = load();
    if (!d.room || !d.room.game) return;
    if (ask && !d.room.game.over && typeof H.confirm === 'function') {
      H.confirm('重开这一局', '当前进度会清空，重新生成一座迷宫？', '重开').then(function (ok) { if (ok) startGame(); });
    } else startGame();
  }

  /* ---------------- 对局动作 ---------------- */
  function activeWhoOf(g) {
    if (!g || g.over) return '';
    if (g.takeover.state === 'accepted') return g.control === 'ta' && !g.ta.done ? 'ta' : 'me';
    return 'me';
  }
  function moveActive(dir) {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over) return;
    const who = activeWhoOf(g) || 'me';
    const a = g[who];
    const name = who === 'ta' ? taName(r) : '我';
    if (a.done) {
      flashStatus(who === 'ta' ? name + ' 已经在出口了' : '你已经到出口了，等 ' + taName(r) + ' 吧');
      return;
    }
    const delta = DIRS[dir];
    if (!delta) return;
    const nx = a.x + delta.dx, ny = a.y + delta.dy;
    if (nx < 0 || ny < 0 || nx >= g.n || ny >= g.n || g.grid[ny][nx] === 1) {
      flashStatus('撞墙了，换个方向');
      return;
    }
    a.x = nx;
    a.y = ny;
    a.steps += 1;
    a.trail.push({ x: nx, y: ny });
    if (a.trail.length > 180) a.trail = a.trail.slice(-180);
    if (who === 'ta' && g.takeover.state === 'accepted') a.prev = null;
    if (nx === g.exit.x && ny === g.exit.y) {
      a.done = true;
      if (who === 'ta') {
        if (g.control === 'ta') g.control = 'me';
        pushLog(r, name + ' 走到了出口，等你一起出去。');
      } else pushLog(r, '你走到了出口，等 ' + taName(r) + ' 过来。');
    }
    if (g.me.done && g.ta.done) {
      finishWin(d, g);
      clearTakeoverTimer();
      clearRetryTimer();
    }
    save();
    render();
  }
  function taAutoTick() {
    taTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.ta.done || g.takeover.state === 'accepted') return;
    const old = { x: g.ta.x, y: g.ta.y };
    const next = MC.autoStep(g.grid, old, g.exit, g.ta.prev, Math.random);
    if (!next) return;
    g.ta.prev = old;
    g.ta.x = next.x;
    g.ta.y = next.y;
    g.ta.steps += 1;
    g.ta.trail.push({ x: next.x, y: next.y });
    if (g.ta.trail.length > 180) g.ta.trail = g.ta.trail.slice(-180);
    if (next.x === g.exit.x && next.y === g.exit.y) {
      g.ta.done = true;
      if (g.takeover.state === 'pending') {
        g.takeover.state = 'none';
        clearTakeoverTimer();
      }
      pushLog(r, taName(r) + ' 自己走到了出口，在等你一起出去。');
    } else if (g.ta.steps === 1) {
      pushLog(r, taName(r) + ' 先迈出了一步，开始自己找路了。');
      toast('TA 走了一步，现在可以申请接管 TA 的方向了');
    }
    if (g.me.done && g.ta.done) finishWin(d, g);
    save();
    render();
  }
  function requestTakeover() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over) return;
    if (g.ta.done) { toast('TA 已经自己到出口了，不用接管'); return; }
    if (g.takeover.state === 'accepted') return;
    if (g.takeover.state === 'pending') return;
    if (g.ta.steps < 1) { toast('等 TA 先走一步再申请接管'); return; }
    const now = Date.now();
    if (g.takeover.state === 'rejected' && now < g.takeover.retryAt) {
      toast('让 TA 再走一小段，稍后再问');
      return;
    }
    g.takeover.state = 'pending';
    g.takeover.tries = (g.takeover.tries || 0) + 1;
    g.takeover.due = now + randInt(650, 1150);
    pushLog(r, '你向 ' + taName(r) + ' 申请接管方向，等 TA 回应…');
    save();
    render();
  }
  function resolveTakeoverTick() {
    takeoverTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.takeover.state !== 'pending') return;
    if ((g.takeover.due || 0) > Date.now()) return;
    const name = taName(r);
    const isActive = !!(r.seat && r.seat.contactId === activeContactId());
    if (MC.rollTakeover(isActive, Math.random)) {
      g.takeover.state = 'accepted';
      g.takeover.acceptedAt = Date.now();
      g.control = 'ta';
      pushLog(r, name + ' 同意了：' + pick(TAKE_ACCEPT_LINES));
      toast(name + ' 同意由你接管方向');
      clearTaTimer();
    } else {
      g.takeover.state = 'rejected';
      g.takeover.retryAt = Date.now() + 3000;
      pushLog(r, name + ' 想再自己走走：' + pick(TAKE_REJECT_LINES));
      toast(name + ' 想再自己走走');
    }
    save();
    render();
  }
  function handBack() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.takeover.state !== 'accepted') return;
    g.takeover.state = 'none';
    g.control = 'me';
    g.takeover.retryAt = 0;
    pushLog(r, '你把方向还给了 ' + taName(r) + '，TA 继续自己找路。');
    save();
    toast('已还回方向，TA 继续自己找路');
    render();
  }
  function setControl(who) {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.takeover.state !== 'accepted') return;
    if (who === 'ta' && g.ta.done) return;
    if (who === 'me' && g.me.done) return;
    g.control = who === 'ta' ? 'ta' : 'me';
    save();
    render();
  }
  function tickInvites() {
    if (!alive()) return;
    const d = load();
    const r = d.room;
    if (!r || r.game || !r.seat || r.seat.state !== 'pending') return;
    if ((r.seat.due || 0) > Date.now()) return;
    if (!resolveSeat(r)) return;
    save();
    render();
  }
  function flashStatus(msg) {
    const el = UI.root && UI.root.querySelector('#mz-status');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('flash');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      flashTimer = 0;
      const cur = UI.root && UI.root.querySelector('#mz-status');
      if (!cur || !cur.isConnected) return;
      cur.classList.remove('flash');
      cur.textContent = statusText(load());
    }, 850);
  }

  /* ---------------- 渲染：头部与大厅 ---------------- */
  function heroHtml(d) {
    const inGame = !!(d.room && d.room.game);
    return '<header class="mz-hero">' +
      '<div class="mz-hero-top">' +
        '<div>' +
          '<span class="mz-kicker">DESKTOP · PAGE 4 · CO-OP MAZE</span>' +
          '<h2>迷宫</h2>' +
        '</div>' +
        '<div class="mz-hero-acts">' +
          (inGame ? '<button type="button" class="mz-btn sm ghost" data-mz-to-room>回房间</button>' : '') +
          '<button type="button" class="mz-btn sm ghost" data-mz-rules>玩法</button>' +
        '</div>' +
      '</div>' +
      '<p class="mz-sub">和联系人从迷宫两端各自出发，TA 会自己找路；一起走到中央出口，才算逃出去。</p>' +
    '</header>';
  }
  function welcomeSvg() {
    return '<svg class="mz-illus" viewBox="0 0 320 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<g class="mz-illus-wall" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="7">' +
        '<path d="M18 28h92v34H58v38h52"/>' +
        '<path d="M122 16v46h68v30h46"/>' +
        '<path d="M302 28h-44v38h-30v50"/>' +
        '<path d="M206 116v-34h56"/>' +
        '<path d="M18 100h30V82"/>' +
        '<path d="M84 100h-18"/>' +
      '</g>' +
      '<path class="mz-illus-path" d="M40 52h74v22h58v28h50" fill="none" stroke-dasharray="2 7" stroke-linecap="round" stroke-width="2.4"/>' +
      '<circle cx="40" cy="52" r="11" fill="#c05d4d" stroke="#fff" stroke-width="2.5"/>' +
      '<text x="40" y="56.5" text-anchor="middle" font-size="10" fill="#fff" font-weight="700" font-family="-apple-system,sans-serif">我</text>' +
      '<circle cx="222" cy="102" r="11" fill="#47769a" stroke="#fff" stroke-width="2.5"/>' +
      '<text x="222" y="106" text-anchor="middle" font-size="8" fill="#fff" font-weight="700" font-family="-apple-system,sans-serif">TA</text>' +
      '<circle cx="160" cy="66" r="12" fill="rgba(180,134,60,.18)" stroke="#b4863c" stroke-width="2"/>' +
      '<text x="160" y="70.5" text-anchor="middle" font-size="11" fill="#8a642c" font-weight="700" font-family="serif">出</text>' +
    '</svg>';
  }
  function welcomeHtml() {
    return '<section class="mz-panel mz-welcome">' +
      '<div class="mz-welcome-art">' + welcomeSvg() + '</div>' +
      '<div class="mz-welcome-copy">' +
        '<span class="mz-kicker">CO-OP ESCAPE</span>' +
        '<h3>和 TA 一起走出迷宫</h3>' +
        '<p>开一个房间邀请联系人。你们分别从左上和右下出发，TA 会自己找路；等 TA 走过一步，你还可以申请接管 TA 的方向，两个人都到出口就赢了。</p>' +
        '<button type="button" class="mz-btn primary big" data-mz-create>开房间</button>' +
      '</div>' +
    '</section>';
  }
  function mapGlyphSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 4v8h4V8h4v8h4M8 16v4M4 12h4M16 4v4"/></svg>';
  }
  function mapPickerHtml(d) {
    const selected = (d.room && d.room.game) ? d.room.game.map : (d.room ? d.room.map : d.map);
    return '<section class="mz-panel mz-map-card">' +
      '<div class="mz-panel-head"><span class="mz-kicker">迷宫地图</span><span class="mz-panel-meta">MAP</span></div>' +
      '<div class="mz-maps" role="group" aria-label="选择迷宫地图">' +
        MC.MAP_ORDER.map(function (id) {
          const m = MC.MAPS[id];
          const on = id === selected;
          return '<button type="button" class="mz-map' + (on ? ' on' : '') + '" data-mz-map="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            '<span class="mz-map-glyph">' + mapGlyphSvg() + '</span>' +
            '<b>' + esc(m.name) + '</b>' +
            '<em>' + esc(m.sub) + ' · ' + esc(m.tag) + '</em>' +
            '<small>' + esc(m.desc) + '</small>' +
            (on ? '<span class="mz-map-check" aria-hidden="true">✓</span>' : '') +
          '</button>';
        }).join('') +
      '</div>' +
    '</section>';
  }
  function statsHtml(d) {
    const st = d.stats;
    return '<section class="mz-panel mz-stats-card">' +
      '<div class="mz-panel-head"><span class="mz-kicker">一起逃出的记录</span><span class="mz-panel-meta">RECORD</span></div>' +
      '<div class="mz-stats-grid">' +
        '<div><span>成功逃出</span><b>' + st.escapes + '<small>次</small></b></div>' +
        '<div><span>最快用时</span><b>' + (st.bestTime ? MC.fmtTime(st.bestTime) : '—') + '</b></div>' +
        '<div><span>最少步数</span><b>' + (st.bestSteps ? st.bestSteps : '—') + '</b></div>' +
      '</div>' +
    '</section>';
  }
  function rulesHtml() {
    const items = [
      ['开房间邀请 TA', '在通讯录里选一位联系人，TA 会同意或婉拒。'],
      ['各自出发', '你从左上出发，TA 从右下出发，出口在迷宫中央。'],
      ['申请接管', 'TA 自己找路，走过一步后你可以申请接管 TA 的方向。'],
      ['一起出来', '两个人都到达出口才算逃出成功，还能刷新纪录。']
    ];
    return '<section class="mz-rules" aria-label="玩法">' +
      items.map(function (it, i) {
        return '<div class="mz-rule"><i>' + (i + 1) + '</i><p><b>' + esc(it[0]) + '</b><span>' + esc(it[1]) + '</span></p></div>';
      }).join('') +
    '</section>';
  }
  function seatCardsHtml(r) {
    const meAva = myAvatar();
    const meCard = '<div class="mz-seat me">' +
      avaHtml(myName(), meAva, 'me') +
      '<div class="mz-seat-main"><span class="mz-seat-no">座位 1</span><b>' + esc(myName()) + '</b><em>红色棋子 · 从左上出发</em></div>' +
      '<span class="mz-badge host">房主</span>' +
    '</div>';
    const s = r.seat;
    if (!s) {
      return meCard + '<div class="mz-seat empty">' +
        '<span class="mz-ava empty" aria-hidden="true">+</span>' +
        '<div class="mz-seat-main"><span class="mz-seat-no">座位 2</span><b>还没有联系人</b><em>邀请一位联系人一起逃出去</em></div>' +
        '<button type="button" class="mz-btn sm primary" data-mz-invite-open>邀请</button>' +
      '</div>';
    }
    const nm = seatName(s);
    const src = contactAvatar(s.contactId);
    let badge = '', btns = '';
    if (s.state === 'pending') {
      badge = '<span class="mz-badge wait">等待回应<i class="mz-dots" aria-hidden="true"><i></i><i></i><i></i></i></span>';
      btns = '<button type="button" class="mz-btn sm ghost" data-mz-cancel-invite>取消</button>';
    } else if (s.state === 'accepted') {
      badge = '<span class="mz-badge ok">已就位</span>';
      btns = '<button type="button" class="mz-btn sm ghost" data-mz-remove-seat>换下</button>';
    } else {
      badge = '<span class="mz-badge no">婉拒了</span>';
      btns = '<button type="button" class="mz-btn sm primary" data-mz-reinvite>再邀一次</button>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-remove-seat>换下</button>';
    }
    return meCard + '<div class="mz-seat' + (s.state === 'rejected' ? ' rejected' : '') + '">' +
      avaHtml(nm, src, 'ta') +
      '<div class="mz-seat-main"><span class="mz-seat-no">座位 2</span><b>' + esc(nm) + '</b>' +
        '<em>' + (s.state === 'accepted' ? '蓝色棋子 · 会自己找路' : (s.state === 'pending' ? '正在等 TA 回应…' : '婉拒了这次邀请')) + '</em></div>' +
      badge +
      '<span class="mz-seat-btns">' + btns + '</span>' +
    '</div>';
  }
  function roomCardHtml(d) {
    const r = d.room;
    const ready = roomReady(r);
    const seat = r.seat;
    let actions;
    if (UI.confirmDissolve) {
      actions = '<div class="mz-confirm"><span>解散房间？房间与当前对局进度都会清空。</span>' +
        '<span class="mz-confirm-btns"><button type="button" class="mz-btn sm ghost" data-mz-confirm-cancel>取消</button>' +
        '<button type="button" class="mz-btn sm primary" data-mz-dissolve-confirm>确定解散</button></span></div>';
    } else {
      actions = '<button type="button" class="mz-btn primary big" data-mz-start' + (ready ? '' : ' disabled') + '>' +
          (ready ? '开始行动' : (seat && seat.state === 'pending' ? '等待联系人回应…' : '先邀请一位联系人')) + '</button>' +
        '<div class="mz-room-sub">' +
          ((!seat || seat.state === 'rejected') ? '<button type="button" class="mz-btn sm ghost" data-mz-invite-open>邀请联系人</button>' : '') +
          '<button type="button" class="mz-btn sm ghost danger" data-mz-dissolve>解散房间</button>' +
        '</div>';
    }
    return '<section class="mz-panel mz-room-card">' +
      '<div class="mz-room-head">' +
        '<div><span class="mz-kicker">我的房间</span><b class="mz-room-code">#' + esc(r.code) + '</b></div>' +
        '<span class="mz-room-count">' + (ready ? '2 / 2 已就位' : (seat && seat.state === 'pending' ? '1 / 2 · 等回应' : '1 / 2 已就位')) + '</span>' +
      '</div>' +
      '<div class="mz-seats">' + seatCardsHtml(r) + '</div>' +
      '<div class="mz-room-actions">' + actions + '</div>' +
    '</section>';
  }
  function roomLogHtml(r) {
    const list = (r.log || []).slice(-4).reverse();
    if (!list.length) return '';
    return '<section class="mz-panel mz-room-log">' +
      '<div class="mz-panel-head"><span class="mz-kicker">房间动态</span><span class="mz-panel-meta">LOG</span></div>' +
      list.map(function (x) {
        const t = new Date(Number(x.at) || Date.now());
        const hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
        return '<div class="mz-log-row"><time>' + hm + '</time><span>' + esc(x.text) + '</span></div>';
      }).join('') +
    '</section>';
  }
  function lobbyHtml(d) {
    const r = d.room;
    return '<div class="mz-view mz-lobby">' +
      (r ? roomCardHtml(d) + roomLogHtml(r) : welcomeHtml()) +
      mapPickerHtml(d) +
      statsHtml(d) +
      rulesHtml() +
    '</div>';
  }

  /* ---------------- 渲染：对局 ---------------- */
  function statusText(d) {
    const r = d && d.room;
    const g = r && r.game;
    if (!g) return '';
    const ta = taName(r);
    if (g.over) return '你们一起走出了迷宫！';
    if (g.me.done && g.ta.done) return '一起到出口了';
    if (g.takeover.state === 'accepted') {
      if (g.me.done && g.control === 'me') return '你已经到出口了，切换到 ' + ta + ' 继续走';
      if (g.ta.done) return ta + ' 已经在出口等你，走完最后一段';
      if (g.control === 'ta') return '你正在接管 ' + ta + '，用方向键带 TA 走向出口';
      return '你正在接管方向：现在移动的是「我」';
    }
    if (g.takeover.state === 'pending') return '已向 ' + ta + ' 申请接管，等 TA 回应…';
    if (g.me.done) return '你已经到出口了，等 ' + ta + ' 自己走出来';
    if (g.ta.done) return ta + ' 已经在出口等你，走完最后一段';
    if (g.takeover.state === 'rejected') return ta + ' 还想自己走走；过一会儿可以再申请接管';
    if (g.ta.steps < 1) return '你走一步，' + ta + ' 也在自己找路；TA 走过一步后可以申请接管';
    return '你走一步，' + ta + ' 也在自己找路，也可以申请接管 TA';
  }
  function playerCardHtml(who, actor, name, avaSrc, g) {
    const active = activeWhoOf(g) === who && !actor.done && !g.over;
    const status = actor.done ? '已到出口'
      : (g.over ? '一起出来了'
        : (who === 'ta'
          ? (g.takeover.state === 'accepted' ? (g.control === 'ta' ? '你接管中' : '已接管 · 待切换') : '自己找路中')
          : (g.takeover.state === 'accepted' && g.control === 'ta' ? '等你切换' : '你来走')));
    const cls = 'mz-player ' + who + (active ? ' active' : '') + (actor.done ? ' done' : '');
    return '<div class="' + cls + '">' +
      avaHtml(name, avaSrc, who) +
      '<div class="mz-player-main"><b>' + esc(name) + '</b><em>' + esc(status) +
        (who === 'ta' && !actor.done && !g.over && g.takeover.state !== 'accepted' ? '<i class="mz-dots" aria-hidden="true"><i></i><i></i><i></i></i>' : '') +
      '</em></div>' +
      '<span class="mz-player-steps"><b>' + actor.steps + '</b><em>步</em></span>' +
    '</div>';
  }
  function resultHtml(d) {
    const g = d.room.game;
    const ta = taName(d.room);
    return '<div class="mz-result win" role="dialog" aria-label="游戏结果">' +
      '<span class="mz-result-kicker">ESCAPED TOGETHER</span>' +
      '<b>一起走出迷宫！</b>' +
      '<em>用时 ' + MC.fmtTime(g.duration) + ' · 你 ' + g.me.steps + ' 步 · ' + esc(ta) + ' ' + g.ta.steps + ' 步</em>' +
      '<div class="mz-result-acts">' +
        '<button type="button" class="mz-btn primary" data-mz-again>再来一局</button>' +
        '<button type="button" class="mz-btn ghost" data-mz-to-room>回房间</button>' +
      '</div>' +
    '</div>';
  }
  function controlsHtml(d) {
    const g = d.room.game;
    const ta = taName(d.room);
    const accepted = g.takeover.state === 'accepted';
    const who = activeWhoOf(g) || 'me';
    const token = g[who];
    const now = Date.now();
    let takeHtml = '';
    if (!g.over) {
      if (g.ta.done) {
        takeHtml = '<div class="mz-take-note ok">' + esc(ta) + ' 已经自己到出口了，不用接管。</div>';
      } else if (accepted) {
        takeHtml = '<div class="mz-take-row"><span class="mz-take-state">已接管 ' + esc(ta) + ' 的方向</span>' +
          '<button type="button" class="mz-btn sm ghost" data-mz-handback>还回 TA 自己走</button></div>';
      } else if (g.takeover.state === 'pending') {
        takeHtml = '<button type="button" class="mz-btn gold big" disabled><span class="mz-spin" aria-hidden="true"></span>等 ' + esc(ta) + ' 回应接管申请…</button>';
      } else if (g.ta.steps < 1) {
        takeHtml = '<button type="button" class="mz-btn gold big" disabled>等 ' + esc(ta) + ' 先走一步，就能申请接管</button>';
      } else if (g.takeover.state === 'rejected' && now < g.takeover.retryAt) {
        takeHtml = '<button type="button" class="mz-btn gold big" disabled>' + esc(ta) + ' 想再自己走走，稍后再问</button>';
      } else {
        const label = g.takeover.state === 'rejected' ? '再申请接管 ' + ta : '申请接管 ' + ta;
        takeHtml = '<button type="button" class="mz-btn gold big" data-mz-takeover>' + esc(label) + '</button>';
      }
    }
    let switchHtml = '';
    if (accepted && !g.over) {
      switchHtml = '<div class="mz-switch" role="group" aria-label="选择要移动的棋子">' +
        '<button type="button" class="mz-seg' + (g.control === 'me' ? ' on' : '') + '" data-mz-control="me" aria-pressed="' + (g.control === 'me' ? 'true' : 'false') + '"' + (g.me.done ? ' disabled' : '') + '>' +
          '<i class="mz-dot me"></i>我</button>' +
        '<button type="button" class="mz-seg' + (g.control === 'ta' ? ' on' : '') + '" data-mz-control="ta" aria-pressed="' + (g.control === 'ta' ? 'true' : 'false') + '"' + (g.ta.done ? ' disabled' : '') + '>' +
          '<i class="mz-dot ta"></i>' + esc(ta) + '</button>' +
      '</div>';
    }
    const padDisabled = g.over || token.done;
    const dirs = [['up', '↑', '向上'], ['left', '←', '向左'], ['down', '↓', '向下'], ['right', '→', '向右']];
    return '<section class="mz-panel mz-controls">' +
      takeHtml + switchHtml +
      '<div class="mz-pad-wrap">' +
        '<div class="mz-pad-label"><span>移动</span><b>' + (accepted ? esc(g.control === 'ta' ? ta : '我') : '我') + '</b><em>' + (accepted ? '控制中' : '红色棋子') + '</em></div>' +
        '<div class="mz-pad" role="group" aria-label="方向键">' +
          dirs.map(function (x) {
            return '<button type="button" class="mz-key ' + x[0] + '" data-mz-dir="' + x[0] + '" aria-label="' + x[2] + '"' + (padDisabled ? ' disabled' : '') + '>' + x[1] + '</button>';
          }).join('') +
        '</div>' +
        '<span class="mz-pad-hint">方向键 / WASD / 滑动或点相邻格</span>' +
      '</div>' +
      '<div class="mz-actions">' +
        '<button type="button" class="mz-btn sm ghost" data-mz-restart>重开这一局</button>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-to-room>回房间</button>' +
      '</div>' +
    '</section>';
  }
  function gameHtml(d) {
    const r = d.room;
    const g = r.game;
    const m = MC.mapInfo(g.map);
    const ta = taName(r);
    const timeMs = g.over ? g.duration : Math.max(0, Date.now() - g.startedAt);
    return '<div class="mz-view mz-game">' +
      '<section class="mz-panel mz-hud">' +
        '<div class="mz-hud-top">' +
          '<div class="mz-hud-map"><span class="mz-kicker">' + esc(m.name) + ' · ' + esc(m.sub) + '</span>' +
            '<em>房间 #' + esc(r.code) + '</em></div>' +
          '<div class="mz-hud-right">' +
            '<button type="button" class="mz-mini-btn" data-mz-rules>玩法</button>' +
            '<div class="mz-timer"><span>用时</span><b id="mz-time">' + MC.fmtTime(timeMs) + '</b></div>' +
          '</div>' +
        '</div>' +
        '<div class="mz-players">' +
          playerCardHtml('me', g.me, '我', myAvatar(), g) +
          playerCardHtml('ta', g.ta, ta, contactAvatar(r.seat.contactId), g) +
        '</div>' +
      '</section>' +
      '<div class="mz-board-card">' +
        '<div class="mz-board" id="mz-board">' +
          '<canvas id="mz-canvas" class="mz-canvas" aria-label="迷宫棋盘"></canvas>' +
          (g.over ? resultHtml(d) : '') +
        '</div>' +
        '<div class="mz-legend">' +
          '<span><i class="mz-dot me"></i>你</span>' +
          '<span><i class="mz-dot ta"></i>' + esc(ta) + '</span>' +
          '<span><i class="mz-dot exit"></i>出口</span>' +
        '</div>' +
      '</div>' +
      '<div class="mz-status" id="mz-status" aria-live="polite">' + esc(statusText(d)) + '</div>' +
      controlsHtml(d) +
    '</div>';
  }

  /* ---------------- 邀请浮层 ---------------- */
  function inviteModalHtml(d) {
    if (!UI.inviteOpen) return '';
    const r = d.room;
    if (!r || r.game) return '';
    const list = contactList();
    const active = activeContactId();
    const sorted = list.slice().sort(function (a, b) {
      const aa = a && a.id === active ? 0 : 1;
      const bb = b && b.id === active ? 0 : 1;
      return aa - bb;
    });
    let rows;
    if (!sorted.length) {
      rows = '<div class="mz-sheet-empty">通讯录里还没有联系人，先去通讯录添加一位再回来邀请吧。</div>';
    } else {
      const seat = r.seat;
      rows = sorted.map(function (c) {
        if (!c || !c.id) return '';
        const id = String(c.id);
        const nm = contactName(id, c.name);
        const src = contactAvatar(id);
        const same = seat && seat.kind === 'contact' && seat.contactId === id;
        let status = '', locked = false;
        if (same && seat.state === 'accepted') { status = '已就位'; locked = true; }
        else if (same && seat.state === 'pending') { status = '等待回应…'; locked = true; }
        else if (seat && (seat.state === 'accepted' || seat.state === 'pending')) { locked = true; }
        const btnLabel = same && seat.state === 'rejected' ? '再邀' : '邀请';
        return '<div class="mz-contact' + (locked ? ' is-disabled' : '') + '">' +
          avaHtml(nm, src, 'sm' + (same ? ' ta' : '')) +
          '<div class="mz-contact-main"><b>' + esc(nm) + '</b>' +
            '<small>' + (id === active ? '当前联系人' : (c.number ? '手机 ' + esc(c.number) : '联系人')) + '</small></div>' +
          (locked
            ? '<span class="mz-contact-state">' + esc(status || '先处理当前邀请') + '</span>'
            : '<button type="button" class="mz-btn sm primary" data-mz-invite="' + esc(id) + '">' + btnLabel + '</button>') +
        '</div>';
      }).join('') || '<div class="mz-sheet-empty">通讯录里还没有可邀请的联系人。</div>';
    }
    return '<div class="mz-mask" data-mz-invite-mask role="dialog" aria-modal="true" aria-labelledby="mz-sheet-title">' +
      '<div class="mz-sheet">' +
        '<div class="mz-sheet-head">' +
          '<div><span class="mz-kicker">INVITE</span><b id="mz-sheet-title">邀请联系人</b></div>' +
          '<button type="button" class="mz-icon-btn" data-mz-invite-close aria-label="关闭邀请面板">×</button>' +
        '</div>' +
        '<div class="mz-contact-list">' + rows + '</div>' +
        '<p class="mz-sheet-tip">联系人收到邀请后会同意或婉拒；被婉拒可以再邀一次。房间只有 1 个同伴座位。</p>' +
      '</div>' +
    '</div>';
  }

  function alive() {
    return !!(UI.root && UI.root.isConnected && H.current === 'maze');
  }
  function render() {
    if (!UI.root) return;
    const d = load();
    if (d.room && d.room.game && d.room.game.over && !d.room.game.settled) {
      settle(d, d.room.game);
      save();
    }
    const inGame = !!(d.room && d.room.game);
    UI.root.innerHTML = (inGame ? '' : heroHtml(d)) + (inGame ? gameHtml(d) : lobbyHtml(d)) + inviteModalHtml(d);
    UI.canvas = UI.root.querySelector('#mz-canvas');
    UI.ctx = UI.canvas ? UI.canvas.getContext('2d') : null;
    if (UI.canvas) bindCanvas();
    layoutCanvas();
    draw();
    syncTimers();
  }

  /* ---------------- 画布 ---------------- */
  function night() {
    return !!(document.body && document.body.classList.contains('night'));
  }
  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function layoutCanvas() {
    const canvas = UI.canvas;
    if (!canvas) { UI.cssSize = 0; return; }
    const host = canvas.parentElement || canvas;
    let padX = 0;
    try {
      const cs = window.getComputedStyle(host);
      padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    } catch (e) {}
    const maxW = host.clientWidth - padX;
    const maxH = window.innerHeight * 0.5;
    const avail = Math.max(190, Math.min(460, Math.floor(Math.min(maxW, maxH))));
    UI.cssSize = avail;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.style.width = avail + 'px';
    canvas.style.height = avail + 'px';
    canvas.width = Math.round(avail * dpr);
    canvas.height = Math.round(avail * dpr);
    if (UI.ctx) UI.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function getAvaImg(src) {
    if (!src) return null;
    if (avaCache.src !== src) {
      const img = new Image();
      avaCache = { src: src, img: img, ready: false };
      img.onload = function () {
        if (avaCache.img === img) {
          avaCache.ready = true;
          if (alive()) draw();
        }
      };
      img.onerror = function () {
        if (avaCache.img === img) avaCache.ready = false;
      };
      img.src = src;
    }
    return avaCache.ready ? avaCache.img : null;
  }
  function drawToken(ctx, cx, cy, cs, o) {
    const rad = Math.max(4, cs * 0.34);
    ctx.save();
    if (o.active && !o.done) {
      ctx.strokeStyle = o.isTa ? 'rgba(71,118,154,.38)' : 'rgba(192,93,77,.38)';
      ctx.lineWidth = Math.max(1.4, cs * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, rad + Math.max(1.8, cs * 0.14), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = o.shadow;
    ctx.shadowBlur = Math.max(3, cs * 0.35);
    ctx.shadowOffsetY = Math.max(1, cs * 0.1);
    ctx.fillStyle = o.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    if (o.img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.clip();
      const iw = o.img.width || 1, ih = o.img.height || 1;
      const s = Math.min(iw, ih);
      const sx = (iw - s) / 2, sy = (ih - s) / 2;
      ctx.drawImage(o.img, sx, sy, s, s, cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = o.text;
      ctx.font = '700 ' + Math.max(8, cs * (String(o.label || '').length > 1 ? 0.28 : 0.38)) +
        'px "Songti SC","Noto Serif SC",-apple-system,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label || '', cx, cy + cs * 0.02);
    }
    ctx.strokeStyle = o.ring;
    ctx.lineWidth = Math.max(1.4, cs * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    if (o.done) {
      const br = Math.max(3, cs * 0.15);
      const bx = cx + rad * 0.72, by = cy + rad * 0.72;
      ctx.fillStyle = '#4f8a63';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1.1, br * 0.28);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - br * 0.42, by);
      ctx.lineTo(bx - br * 0.08, by + br * 0.34);
      ctx.lineTo(bx + br * 0.46, by - br * 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }
  function draw() {
    const canvas = UI.canvas, ctx = UI.ctx;
    const size = UI.cssSize;
    if (!canvas || !ctx || !size) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g) return;
    const n = g.n, cs = size / n, dark = night();
    const pal = dark ? {
      bg: '#17191d', floor: '#22252b', wall: '#3b3f48', wallHi: 'rgba(255,255,255,.06)',
      exitBg: 'rgba(199,154,79,.18)', exitRing: 'rgba(230,190,120,.9)', exitText: '#f0d19a',
      trailMe: 'rgba(232,138,123,.38)', trailTa: 'rgba(127,176,216,.38)',
      meFill: '#de7e6f', meText: '#26130f', taFill: '#6fa6d6', taText: '#0d1b28',
      ring: 'rgba(255,255,255,.82)', shadow: 'rgba(0,0,0,.45)', border: 'rgba(255,255,255,.08)'
    } : {
      bg: '#efe9dd', floor: '#fbf9f4', wall: '#d6cfc0', wallHi: 'rgba(255,255,255,.55)',
      exitBg: 'rgba(180,134,60,.17)', exitRing: 'rgba(150,108,40,.85)', exitText: '#7e5a23',
      trailMe: 'rgba(192,93,77,.34)', trailTa: 'rgba(71,118,154,.34)',
      meFill: '#c05d4d', meText: '#ffffff', taFill: '#47769a', taText: '#ffffff',
      ring: 'rgba(255,255,255,.92)', shadow: 'rgba(39,32,20,.26)', border: 'rgba(38,36,31,.08)'
    };
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    const corner = Math.min(18, size * 0.06);
    roundRect(ctx, 0, 0, size, size, corner);
    ctx.clip();
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, size, size);

    /* 墙与通道 */
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const px = x * cs, py = y * cs;
        if (g.grid[y] && g.grid[y][x] === 1) {
          ctx.fillStyle = pal.wall;
          roundRect(ctx, px + cs * 0.06, py + cs * 0.06, cs * 0.88, cs * 0.88, Math.max(1.5, cs * 0.22));
          ctx.fill();
          if (cs >= 9) {
            ctx.fillStyle = pal.wallHi;
            roundRect(ctx, px + cs * 0.17, py + cs * 0.13, cs * 0.66, cs * 0.16, cs * 0.07);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = pal.floor;
          roundRect(ctx, px + cs * 0.06, py + cs * 0.06, cs * 0.88, cs * 0.88, Math.max(1.2, cs * 0.16));
          ctx.fill();
        }
      }
    }

    /* 出口 */
    const ex = g.exit;
    if (ex) {
      const px = ex.x * cs, py = ex.y * cs;
      const ecx = px + cs / 2, ecy = py + cs / 2;
      ctx.fillStyle = pal.exitBg;
      roundRect(ctx, px + cs * 0.04, py + cs * 0.04, cs * 0.92, cs * 0.92, Math.max(2, cs * 0.24));
      ctx.fill();
      ctx.strokeStyle = pal.exitRing;
      ctx.lineWidth = Math.max(1.2, cs * 0.07);
      ctx.beginPath();
      ctx.arc(ecx, ecy, cs * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.exitText;
      ctx.font = '700 ' + Math.max(7, cs * 0.48) + 'px "Songti SC","Noto Serif SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('出', ecx, ecy + cs * 0.02);
    }

    /* 足迹：柔和连线 + 小点 */
    function trail(list, color) {
      if (!Array.isArray(list) || list.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.2, cs * 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const cx = list[i].x * cs + cs / 2, cy = list[i].y * cs + cs / 2;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.fillStyle = color;
      for (let i = 0; i < list.length - 1; i++) {
        const cx = list[i].x * cs + cs / 2, cy = list[i].y * cs + cs / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1, cs * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    trail(g.ta.trail, pal.trailTa);
    trail(g.me.trail, pal.trailMe);

    /* 棋子 */
    const same = g.me.x === g.ta.x && g.me.y === g.ta.y;
    const off = same ? cs * 0.2 : 0;
    const activeWho = activeWhoOf(g);
    const ta = taName(r);
    const taImg = getAvaImg(r.seat ? contactAvatar(r.seat.contactId) : '');
    drawToken(ctx, g.ta.x * cs + cs / 2 + (same ? off : 0), g.ta.y * cs + cs / 2, cs, {
      fill: pal.taFill, text: pal.taText, label: initialOf(ta), img: taImg,
      ring: pal.ring, shadow: pal.shadow,
      active: !g.over && activeWho === 'ta', done: g.ta.done, isTa: true
    });
    drawToken(ctx, g.me.x * cs + cs / 2 - (same ? off : 0), g.me.y * cs + cs / 2, cs, {
      fill: pal.meFill, text: pal.meText, label: '我',
      ring: pal.ring, shadow: pal.shadow,
      active: !g.over && activeWho === 'me', done: g.me.done, isTa: false
    });

    ctx.restore();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    roundRect(ctx, 0.5, 0.5, size - 1, size - 1, corner);
    ctx.stroke();
  }
  function bindCanvas() {
    const canvas = UI.canvas;
    if (!canvas) return;
    canvas.addEventListener('pointerdown', function (e) {
      if (UI.inviteOpen) return;
      if (e.isPrimary === false) return;
      UI.swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointerup', function (e) {
      const sw = UI.swipe;
      UI.swipe = null;
      if (!sw) return;
      if (sw.id !== undefined && e.pointerId !== undefined && sw.id !== e.pointerId) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width) return;
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
        const d = load();
        const r = d.room;
        const g = r && r.game;
        if (!g || g.over) return;
        const who = activeWhoOf(g) || 'me';
        const a = g[who];
        if (a.done) return;
        const cs = rect.width / g.n;
        const gx = Math.floor((e.clientX - rect.left) / cs);
        const gy = Math.floor((e.clientY - rect.top) / cs);
        const ox = gx - a.x, oy = gy - a.y;
        if (Math.abs(ox) + Math.abs(oy) === 1) {
          moveActive(ox === 1 ? 'right' : ox === -1 ? 'left' : oy === 1 ? 'down' : 'up');
        }
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) moveActive(dx > 0 ? 'right' : 'left');
      else moveActive(dy > 0 ? 'down' : 'up');
    });
    canvas.addEventListener('pointercancel', function () { UI.swipe = null; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---------------- 定时器 ---------------- */
  function clearInviteTimer() { if (inviteTimer) { clearInterval(inviteTimer); inviteTimer = 0; } }
  function clearTickTimer() { if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; } }
  function clearTaTimer() { if (taTimer) { clearTimeout(taTimer); taTimer = 0; } }
  function clearTakeoverTimer() { if (takeoverTimer) { clearTimeout(takeoverTimer); takeoverTimer = 0; } }
  function clearRetryTimer() { if (retryTimer) { clearTimeout(retryTimer); retryTimer = 0; } }
  function clearTimers() {
    clearInviteTimer();
    clearTickTimer();
    clearTaTimer();
    clearTakeoverTimer();
    clearRetryTimer();
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = 0; }
  }
  function paintTime() {
    if (!alive()) return;
    const el = UI.root.querySelector('#mz-time');
    if (!el) return;
    const d = load();
    const g = d.room && d.room.game;
    if (!g) return;
    const ms = g.over ? g.duration : Math.max(0, Date.now() - g.startedAt);
    el.textContent = MC.fmtTime(ms);
  }
  function syncTimers() {
    if (!UI.root) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!alive()) return;
    /* 邀请回应倒计时 */
    const needInvite = !!(r && !g && r.seat && r.seat.kind === 'contact' && r.seat.state === 'pending');
    if (needInvite && !inviteTimer) inviteTimer = setInterval(tickInvites, 250);
    if (!needInvite) clearInviteTimer();
    /* 计时 */
    const needClock = !!(g && !g.over);
    if (needClock && !tickTimer) tickTimer = setInterval(paintTime, 100);
    if (!needClock) clearTickTimer();
    /* TA 自动走 */
    const autoTa = !!(g && !g.over && !g.ta.done && g.takeover.state !== 'accepted');
    if (autoTa && !taTimer) taTimer = setTimeout(taAutoTick, 680 + Math.floor(Math.random() * 180));
    if (!autoTa) clearTaTimer();
    /* 接管申请回应 */
    const pending = !!(g && !g.over && g.takeover.state === 'pending');
    if (pending && !takeoverTimer) {
      const delay = Math.max(40, (g.takeover.due || (Date.now() + 800)) - Date.now());
      takeoverTimer = setTimeout(resolveTakeoverTick, delay);
    }
    if (!pending) clearTakeoverTimer();
    /* 婉拒后的冷却结束重新渲染按钮 */
    const rejectedWait = !!(g && !g.over && g.takeover.state === 'rejected' && Date.now() < g.takeover.retryAt);
    if (rejectedWait && !retryTimer) {
      retryTimer = setTimeout(function () {
        retryTimer = 0;
        if (alive()) render();
      }, Math.max(40, g.takeover.retryAt - Date.now() + 20));
    }
    if (!rejectedWait) clearRetryTimer();
  }

  /* ---------------- 事件 ---------------- */
  function onClick(e) {
    const t = e.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-mz-invite-mask') !== null) {
      UI.inviteOpen = false;
      render();
      return;
    }
    const b = t.closest ? t.closest('button') : null;
    if (!b || !UI.root || !UI.root.contains(b)) return;
    if (b.disabled) return;
    const dir = b.dataset && b.dataset.mzDir;
    if (dir) { moveActive(dir); return; }
    if (b.hasAttribute('data-mz-create')) { createRoom(); return; }
    if (b.hasAttribute('data-mz-invite-open')) {
      UI.inviteOpen = true;
      render();
      return;
    }
    if (b.hasAttribute('data-mz-invite-close')) {
      UI.inviteOpen = false;
      render();
      return;
    }
    if (b.dataset && b.dataset.mzInvite) {
      inviteContact(b.dataset.mzInvite);
      return;
    }
    if (b.hasAttribute('data-mz-cancel-invite')) { cancelInvite(); return; }
    if (b.hasAttribute('data-mz-remove-seat')) { removeSeat(); return; }
    if (b.hasAttribute('data-mz-reinvite')) { reinviteSeat(); return; }
    if (b.hasAttribute('data-mz-start')) { startGame(); return; }
    if (b.hasAttribute('data-mz-dissolve')) {
      UI.confirmDissolve = true;
      render();
      return;
    }
    if (b.hasAttribute('data-mz-confirm-cancel')) {
      UI.confirmDissolve = false;
      render();
      return;
    }
    if (b.hasAttribute('data-mz-dissolve-confirm')) { dissolveRoom(); return; }
    if (b.hasAttribute('data-mz-takeover')) { requestTakeover(); return; }
    if (b.hasAttribute('data-mz-handback')) { handBack(); return; }
    if (b.dataset && b.dataset.mzControl) { setControl(b.dataset.mzControl); return; }
    if (b.hasAttribute('data-mz-restart')) { restartGame(true); return; }
    if (b.hasAttribute('data-mz-again')) { restartGame(false); return; }
    if (b.hasAttribute('data-mz-to-room')) { leaveGame(true); return; }
    if (b.hasAttribute('data-mz-rules')) { toast(RULES_TEXT); return; }
    if (b.dataset && b.dataset.mzMap) {
      const id = MC.normalizeMap(b.dataset.mzMap);
      const d = load();
      if (d.room && d.room.game) return;
      d.map = id;
      if (d.room) d.room.map = id;
      save();
      render();
    }
  }
  function onKey(e) {
    if (!alive()) return;
    if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName || '')) return;
    if (e.key === 'Escape' && UI.inviteOpen) {
      e.preventDefault();
      UI.inviteOpen = false;
      render();
      return;
    }
    if (UI.inviteOpen) return;
    const k = String(e.key || '').toLowerCase();
    const dir = KEYS[k];
    if (!dir) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = load();
    if (!d.room || !d.room.game) return;
    e.preventDefault();
    moveActive(dir);
  }
  function onResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      if (!alive()) return;
      layoutCanvas();
      draw();
    }, 80);
  }
  function teardown() {
    clearTimers();
    window.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.removeEventListener('yanio:panel-close', teardown);
    window.removeEventListener('pagehide', teardown);
    UI.root = null;
    UI.canvas = null;
    UI.ctx = null;
    UI.cssSize = 0;
    UI.swipe = null;
    UI.inviteOpen = false;
    UI.confirmDissolve = false;
    avaCache = { src: '', img: null, ready: false };
  }
  function build(el) {
    teardown();
    UI.root = document.createElement('div');
    UI.root.className = 'mz-app';
    el.appendChild(UI.root);
    UI.root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('yanio:panel-close', teardown);
    window.addEventListener('pagehide', teardown);
    render();
    requestAnimationFrame(function () {
      if (!alive()) return;
      layoutCanvas();
      draw();
    });
  }

  H.register('maze', { title: '迷宫', build: build });
})();
