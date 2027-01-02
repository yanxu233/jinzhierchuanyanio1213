/* yanio · 桌面第四页：迷宫（和联系人合作逃出）
   - 开房间 → 邀请通讯录联系人（对方同意 / 婉拒）→ 开始行动
   - 你从左上出发，TA 从右下出发，出口在迷宫中央；两人都到出口才算逃出
   - TA 会自己按最短路找出口（岔路偶尔会绕一下）；TA 走过一步后可以申请接管方向，
     同意后方向键 / WASD / 滑动 / 点相邻格控制 TA，也可以随时还回给 TA 自己走
   - 房间 / 对局 / 战绩写 yanio.maze.v1；纯前端 classic script，不引依赖 */
(function () {
  "use strict";
  const RAND = (typeof window !== 'undefined' && window.YanioMini) || {};

  /* ================= 纯规则（浏览器挂 window.MazeCore，Node 单测直接 require） ================= */
  function core() {
    const MAPS = {
      small: { id: 'small', n: 15, sizes: [13, 15, 17], name: '小径', sub: '13–17 格', tag: '轻松', desc: '1 把钥匙 · 迷雾 · 限时逃出', braid: 0.18, rooms: 1, fog: 2.6, keys: 1, timeLimit: 120000 },
      medium: { id: 'medium', n: 21, sizes: [19, 21, 23, 25], name: '回廊', sub: '19–25 格', tag: '标准', desc: '2 把钥匙 · 迷雾 · 限时逃出', braid: 0.24, rooms: 2, fog: 2.2, keys: 2, timeLimit: 180000 },
      large: { id: 'large', n: 25, sizes: [25, 27, 29], name: '深宫', sub: '25–29 格', tag: '挑战', desc: '3 把钥匙 · 迷雾 · 限时逃出', braid: 0.30, rooms: 3, fog: 2.0, keys: 3, timeLimit: 240000 }
    };
    const MAP_ORDER = ['small', 'medium', 'large'];
    const DEFAULT_MAP = 'medium';
    /* 21 种地貌 × 随机尺寸 × 4 种基础生成算法 × 随机地标/额外通道，每局都是新地图 */
    const STYLES = {
      forest: { id: 'forest', name: '密林', desc: '死路多、绕路长的经典迷宫', gen: 'dfs', braid: 0.02, rooms: 0, pattern: '' },
      bush: { id: 'bush', name: '灌木', desc: '分叉密集、到处是小岔口', gen: 'prim', braid: 0.04, rooms: 0, pattern: '' },
      kruskal: { id: 'kruskal', name: '疏林', desc: '均匀分叉的随机密林', gen: 'kruskal', braid: 0.03, rooms: 0, pattern: '' },
      division: { id: 'division', name: '厅堂', desc: '长方形厅室用门洞串起来', gen: 'division', braid: 0.04, rooms: 0, pattern: '' },
      loops: { id: 'loops', name: '回廊', desc: '环路多，容易绕回原地', gen: 'dfs', braid: 0.26, rooms: 0, pattern: '' },
      courtyard: { id: 'courtyard', name: '庭院', desc: '开阔小院夹在密道之间', gen: 'dfs', braid: 0.08, rooms: 3, pattern: '' },
      pillars: { id: 'pillars', name: '立柱阵', desc: '小广场里立着成排石柱', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'pillars' },
      rings: { id: 'rings', name: '回字', desc: '一圈圈断续的回形长廊', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'rings' },
      cross: { id: 'cross', name: '十字', desc: '中央十字大道贯穿迷宫', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'cross' },
      canyon: { id: 'canyon', name: '峡谷', desc: '几条长峡道切开密林', gen: 'dfs', braid: 0.08, rooms: 0, pattern: 'canyon' },
      garden: { id: 'garden', name: '枯山水', desc: '散落的小空地和石组', gen: 'dfs', braid: 0.08, rooms: 0, pattern: 'garden' },
      comb: { id: 'comb', name: '梳齿', desc: '一侧长街伸出成排齿道', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'comb' },
      web: { id: 'web', name: '蛛网', desc: '斜向交织的网格通道', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'web' },
      snake: { id: 'snake', name: '回旋', desc: '蛇形长廊来回折返', gen: 'dfs', braid: 0.04, rooms: 0, pattern: 'snake' },
      spiral: { id: 'spiral', name: '螺旋', desc: '一圈圈向内收的螺旋长廊', gen: 'dfs', braid: 0.05, rooms: 0, pattern: 'spiral' },
      checker: { id: 'checker', name: '棋盘', desc: '棋盘格般交错的小广场', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'checker' },
      ladder: { id: 'ladder', name: '梯田', desc: '横向长道用竖梯连起来', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'ladder' },
      arena: { id: 'arena', name: '斗兽场', desc: '中央大广场立着石柱群', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'arena' },
      island: { id: 'island', name: '孤岛', desc: '密道之间散落着几座小岛', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'island' },
      cavern: { id: 'cavern', name: '溶洞', desc: '不规则的大洞室蜿蜒相连', gen: 'dfs', braid: 0.05, rooms: 0, pattern: 'cavern' },
      twin: { id: 'twin', name: '双心', desc: '对角两个小广场遥遥相望', gen: 'dfs', braid: 0.06, rooms: 0, pattern: 'twin' }
    };
    const STYLE_ORDER = ['forest', 'bush', 'kruskal', 'division', 'loops', 'courtyard', 'pillars', 'rings', 'cross', 'canyon', 'garden', 'comb', 'web', 'snake', 'spiral', 'checker', 'ladder', 'arena', 'island', 'cavern', 'twin'];
    const DEFAULT_STYLE = 'forest';

    function mapInfo(id) {
      return MAPS[id] || MAPS[DEFAULT_MAP];
    }
    function normalizeMap(id) {
      return MAPS[id] ? id : DEFAULT_MAP;
    }
    function styleInfo(id) {
      return STYLES[id] || STYLES[DEFAULT_STYLE];
    }
    function hashSeed(seed) {
      let x = (Number(seed) >>> 0) || 1;
      x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15;
      x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
      return x >>> 0;
    }
    function seeded(seed) {
      let a = hashSeed(seed);
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function pickStyle(seed) {
      const r = seeded((hashSeed(seed) ^ 0x9e3779b9) >>> 0);
      return STYLE_ORDER[Math.floor(r() * STYLE_ORDER.length)];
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

    function carveDfs(g, size, rand) {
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
    }
    function carvePrim(g, size, rand) {
      const seen = Array.from({ length: size }, function () { return Array(size).fill(false); });
      const frontier = [];
      function addFront(x, y) {
        const steps = [[0, 2], [0, -2], [2, 0], [-2, 0]];
        for (let i = 0; i < steps.length; i++) {
          const nx = x + steps[i][0], ny = y + steps[i][1];
          if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && !seen[ny][nx]) {
            frontier.push({ x: nx, y: ny, wx: x + steps[i][0] / 2, wy: y + steps[i][1] / 2 });
          }
        }
      }
      g[1][1] = 0; seen[1][1] = true; addFront(1, 1);
      while (frontier.length) {
        const i = Math.floor(rand() * frontier.length);
        const f = frontier.splice(i, 1)[0];
        if (seen[f.y][f.x]) continue;
        g[f.wy][f.wx] = 0; g[f.y][f.x] = 0; seen[f.y][f.x] = true;
        addFront(f.x, f.y);
      }
    }
    function carveKruskal(g, size, rand) {
      const cells = [];
      const id = {};
      for (let y = 1; y < size - 1; y += 2) {
        for (let x = 1; x < size - 1; x += 2) {
          id[x + ',' + y] = cells.length;
          cells.push({ x: x, y: y });
          g[y][x] = 0;
        }
      }
      const parent = cells.map(function (_, i) { return i; });
      function find(a) {
        while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
        return a;
      }
      const edges = [];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c.x + 2 < size - 1) edges.push({ a: i, b: id[(c.x + 2) + ',' + c.y], x: c.x + 1, y: c.y });
        if (c.y + 2 < size - 1) edges.push({ a: i, b: id[c.x + ',' + (c.y + 2)], x: c.x, y: c.y + 1 });
      }
      shuffle(edges, rand);
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const ra = find(e.a), rb = find(e.b);
        if (ra === rb) continue;
        parent[ra] = rb;
        g[e.y][e.x] = 0;
        const cb = cells[e.b];
        g[cb.y][cb.x] = 0;
      }
    }
    function carveDivision(g, size, rand) {
      for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) g[y][x] = 0;
      function divide(x0, y0, x1, y1, depth) {
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        if (w < 3 || h < 3 || depth > 64) return;
        const canH = h >= 3, canV = w >= 3;
        const horizontal = canH && (!canV || h > w || (h === w && rand() < 0.5));
        if (horizontal) {
          /* 墙只落在偶数坐标，门只开在奇数坐标，避免垂直墙把门堵死 */
          const wallN = Math.floor((y1 - y0) / 2);
          const wy = y0 + 1 + 2 * Math.floor(rand() * wallN);
          const gapN = Math.floor((x1 - x0) / 2) + 1;
          const gap = x0 + 2 * Math.floor(rand() * gapN);
          for (let x = x0; x <= x1; x++) if (x !== gap) g[wy][x] = 1;
          divide(x0, y0, x1, wy - 1, depth + 1);
          divide(x0, wy + 1, x1, y1, depth + 1);
        } else {
          const wallN = Math.floor((x1 - x0) / 2);
          const wx = x0 + 1 + 2 * Math.floor(rand() * wallN);
          const gapN = Math.floor((y1 - y0) / 2) + 1;
          const gap = y0 + 2 * Math.floor(rand() * gapN);
          for (let y = y0; y <= y1; y++) if (y !== gap) g[y][wx] = 1;
          divide(x0, y0, wx - 1, y1, depth + 1);
          divide(wx + 1, y0, x1, y1, depth + 1);
        }
      }
      divide(1, 1, size - 2, size - 2, 0);
      g[1][1] = 0;
      g[size - 2][size - 2] = 0;
    }
    function carveRoom(g, size, x0, y0, w, h) {
      for (let y = Math.max(1, y0); y < Math.min(size - 1, y0 + h); y++) {
        for (let x = Math.max(1, x0); x < Math.min(size - 1, x0 + w); x++) g[y][x] = 0;
      }
    }
    function carveRooms(g, size, count, rand) {
      const roomCount = Math.max(0, Math.min(6, Math.trunc(count || 0)));
      for (let i = 0; i < roomCount; i++) {
        const rw = 3 + 2 * Math.floor(rand() * 2);
        const rh = 3 + 2 * Math.floor(rand() * 2);
        const maxX = size - 1 - rw, maxY = size - 1 - rh;
        if (maxX < 2 || maxY < 2) break;
        const x0 = 2 + Math.floor(rand() * Math.max(1, maxX - 1));
        const y0 = 2 + Math.floor(rand() * Math.max(1, maxY - 1));
        carveRoom(g, size, x0, y0, rw, rh);
      }
    }
    function applyPattern(g, size, pattern, rand) {
      if (!pattern) return;
      const mid = Math.floor(size / 2);
      if (pattern === 'pillars') {
        const plazas = 2 + (rand() < 0.5 ? 1 : 0);
        for (let i = 0; i < plazas; i++) {
          const w = 5 + 2 * Math.floor(rand() * 2);
          const h = 5 + 2 * Math.floor(rand() * 2);
          const x0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - w));
          const y0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - h));
          carveRoom(g, size, x0, y0, w, h);
          for (let ly = 1; ly < h - 1; ly += 2) {
            for (let lx = 1; lx < w - 1; lx += 2) {
              const px = x0 + lx, py = y0 + ly;
              if (px > 1 && py > 1 && px < size - 2 && py < size - 2) g[py][px] = 1;
            }
          }
        }
      } else if (pattern === 'rings') {
        for (let r = 2; r <= mid; r += 3) {
          for (let y = mid - r; y <= mid + r; y++) {
            for (let x = mid - r; x <= mid + r; x++) {
              if (x <= 0 || y <= 0 || x >= size - 1 || y >= size - 1) continue;
              if (Math.max(Math.abs(x - mid), Math.abs(y - mid)) !== r) continue;
              if (rand() < 0.64) g[y][x] = 0;
            }
          }
        }
      } else if (pattern === 'cross') {
        for (let i = 1; i < size - 1; i++) {
          g[mid][i] = 0; g[i][mid] = 0;
        }
      } else if (pattern === 'canyon') {
        const horizontal = rand() < 0.5;
        const lines = 2 + Math.floor(rand() * 2);
        for (let k = 0; k < lines; k++) {
          const pos = Math.max(2, Math.min(size - 3, 3 + k * 5 + Math.floor(rand() * 2)));
          for (let i = 1; i < size - 1; i++) {
            if (horizontal) g[pos][i] = 0; else g[i][pos] = 0;
          }
        }
      } else if (pattern === 'garden') {
        const patches = 4 + Math.floor(rand() * 3);
        for (let i = 0; i < patches; i++) {
          const w = 2 + Math.floor(rand() * 2), h = 2 + Math.floor(rand() * 2);
          const x0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - w));
          const y0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - h));
          carveRoom(g, size, x0, y0, w, h);
        }
      } else if (pattern === 'comb') {
        const vertical = rand() < 0.5;
        const spine = 2;
        for (let i = 1; i < size - 1; i++) {
          if (vertical) g[i][spine] = 0; else g[spine][i] = 0;
        }
        for (let t = 3; t < size - 2; t += 4) {
          for (let i = spine; i < size - 1; i++) {
            if (vertical) g[t][i] = 0; else g[i][t] = 0;
          }
        }
      } else if (pattern === 'web') {
        for (let y = 1; y < size - 1; y++) {
          for (let x = 1; x < size - 1; x++) {
            if ((x + y) % 7 === 0 || ((x - y + size * 4) % 9) === 0) g[y][x] = 0;
          }
        }
      } else if (pattern === 'snake') {
        let prevRow = -1;
        for (let y = 2; y < size - 2; y += 4) {
          for (let x = 1; x < size - 1; x++) g[y][x] = 0;
          if (prevRow >= 0) {
            const col = (Math.floor(y / 4) % 2 === 0) ? size - 2 : 1;
            for (let yy = prevRow; yy <= y; yy++) g[yy][col] = 0;
          }
          prevRow = y;
        }
      } else if (pattern === 'spiral') {
        let left = 1, right = size - 2, top = 1, bottom = size - 2;
        while (right - left >= 4 && bottom - top >= 4) {
          for (let x = left; x <= right; x++) g[top][x] = 0;
          for (let y = top; y <= bottom; y++) g[y][right] = 0;
          for (let x = right; x >= left; x--) g[bottom][x] = 0;
          for (let y = bottom; y >= top + 2; y--) g[y][left] = 0;
          left += 2; top += 2; right -= 2; bottom -= 2;
        }
      } else if (pattern === 'checker') {
        let row = 0;
        for (let y = 2; y < size - 3; y += 4, row++) {
          let col = 0;
          for (let x = 2; x < size - 3; x += 4, col++) {
            if ((row + col) % 2 === 0) {
              const w = 2 + (rand() < 0.35 ? 1 : 0);
              const h = 2 + (rand() < 0.35 ? 1 : 0);
              carveRoom(g, size, x, y, w, h);
            }
          }
        }
      } else if (pattern === 'ladder') {
        const vertical = rand() < 0.4;
        if (!vertical) {
          for (let y = 3; y < size - 2; y += 5) for (let x = 1; x < size - 1; x++) g[y][x] = 0;
          for (let y = 3; y + 5 < size - 2; y += 5) {
            const off = 2 + Math.floor(rand() * 4);
            for (let x = off; x < size - 2; x += 7) {
              for (let yy = y; yy <= y + 5 && yy < size - 1; yy++) g[yy][x] = 0;
            }
          }
        } else {
          for (let x = 3; x < size - 2; x += 5) for (let y = 1; y < size - 1; y++) g[y][x] = 0;
          for (let x = 3; x + 5 < size - 2; x += 5) {
            const off = 2 + Math.floor(rand() * 4);
            for (let y = off; y < size - 2; y += 7) {
              for (let xx = x; xx <= x + 5 && xx < size - 1; xx++) g[y][xx] = 0;
            }
          }
        }
      } else if (pattern === 'arena') {
        const w = Math.max(5, Math.min(size - 4, 7 + 2 * Math.floor(rand() * 2)));
        const x0 = Math.max(2, Math.floor((size - w) / 2));
        const y0 = Math.max(2, Math.floor((size - w) / 2));
        carveRoom(g, size, x0, y0, w, w);
        for (let ly = 1; ly < w - 1; ly += 2) {
          for (let lx = 1; lx < w - 1; lx += 2) {
            const px = x0 + lx, py = y0 + ly;
            if (px > 1 && py > 1 && px < size - 2 && py < size - 2) g[py][px] = 1;
          }
        }
      } else if (pattern === 'island') {
        const count = 4 + Math.floor(rand() * 3);
        for (let i = 0; i < count; i++) {
          const w = 3 + 2 * Math.floor(rand() * 2), h = 3 + 2 * Math.floor(rand() * 2);
          const x0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - w));
          const y0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - h));
          carveRoom(g, size, x0, y0, w, h);
          if (w >= 5 && h >= 5 && rand() < 0.5) g[y0 + 2][x0 + 2] = 1;
        }
      } else if (pattern === 'cavern') {
        const blobs = 3 + Math.floor(rand() * 3);
        for (let i = 0; i < blobs; i++) {
          let cx = 2 + Math.floor(rand() * Math.max(1, size - 4));
          let cy = 2 + Math.floor(rand() * Math.max(1, size - 4));
          const steps = 4 + Math.floor(rand() * 6);
          for (let st = 0; st <= steps; st++) {
            const w = 2 + Math.floor(rand() * 2), h = 2 + Math.floor(rand() * 2);
            carveRoom(g, size, cx, cy, w, h);
            const dir = Math.floor(rand() * 4);
            if (dir === 0) cx = Math.min(size - 4, cx + 1);
            else if (dir === 1) cx = Math.max(2, cx - 1);
            else if (dir === 2) cy = Math.min(size - 4, cy + 1);
            else cy = Math.max(2, cy - 1);
          }
        }
      } else if (pattern === 'twin') {
        const off = Math.max(4, Math.floor(size / 3));
        const centers = [
          { x: Math.min(size - 4, off), y: Math.min(size - 4, off) },
          { x: Math.max(3, size - 1 - off), y: Math.max(3, size - 1 - off) }
        ];
        for (let i = 0; i < centers.length; i++) {
          const c = centers[i];
          carveRoom(g, size, c.x - 1, c.y - 1, 3, 3);
          const arm = 2 + Math.floor(rand() * 2);
          for (let d = -arm; d <= arm; d++) {
            const px = c.x + d, py = c.y + d;
            if (px > 1 && py > 1 && px < size - 2 && py < size - 2) {
              g[c.y][px] = 0;
              g[py][c.x] = 0;
            }
          }
        }
      }
    }
    function cleanupOpen(g, size) {
      if (g[1][1] !== 0) g[1][1] = 0;
      const seen = Array.from({ length: size }, function () { return Array(size).fill(false); });
      const q = [{ x: 1, y: 1 }]; seen[1][1] = true;
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let h = 0; h < q.length; h++) {
        const cur = q[h];
        for (let i = 0; i < 4; i++) {
          const nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1];
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          if (g[ny][nx] === 0 && !seen[ny][nx]) { seen[ny][nx] = true; q.push({ x: nx, y: ny }); }
        }
      }
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (g[y][x] === 0 && !seen[y][x]) g[y][x] = 1;
        }
      }
    }

    /* 每局再随机叠 1–2 个地标 / 额外通道，同地貌也不会长得一模一样 */
    function applyRandomFeatures(g, size, rand) {
      const picks = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < picks; i++) {
        const kind = Math.floor(rand() * 4);
        if (kind === 0) {
          const w = 2 + Math.floor(rand() * 2), h = 2 + Math.floor(rand() * 2);
          const x0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - w));
          const y0 = 2 + Math.floor(rand() * Math.max(1, size - 4 - h));
          carveRoom(g, size, x0, y0, w, h);
        } else if (kind === 1) {
          const maxLen = Math.max(2, Math.floor(size / 3));
          const len = 3 + Math.floor(rand() * maxLen);
          if (rand() < 0.5) {
            const y = 2 + Math.floor(rand() * Math.max(1, size - 4));
            const x = 2 + Math.floor(rand() * Math.max(1, size - 3 - Math.min(len, size - 5)));
            for (let k = 0; k < len && x + k < size - 1; k++) g[y][x + k] = 0;
          } else {
            const x = 2 + Math.floor(rand() * Math.max(1, size - 4));
            const y = 2 + Math.floor(rand() * Math.max(1, size - 3 - Math.min(len, size - 5)));
            for (let k = 0; k < len && y + k < size - 1; k++) g[y + k][x] = 0;
          }
        } else if (kind === 2) {
          const cx = 2 + Math.floor(rand() * Math.max(1, size - 4));
          const cy = 2 + Math.floor(rand() * Math.max(1, size - 4));
          for (let d = -1; d <= 1; d++) {
            if (cx + d > 0 && cx + d < size - 1) g[cy][cx + d] = 0;
            if (cy + d > 0 && cy + d < size - 1) g[cy + d][cx] = 0;
          }
        } else {
          const loops = 1 + Math.floor(rand() * 3);
          for (let k = 0; k < loops; k++) {
            const x = 1 + Math.floor(rand() * Math.max(1, size - 2));
            const y = 1 + Math.floor(rand() * Math.max(1, size - 2));
            if (x > 0 && y > 0 && x < size - 1 && y < size - 1) g[y][x] = 0;
          }
        }
      }
    }

    /* 生成：支持旧参数 { braid, rooms, rand }，也支持新地貌 { style, rand } */
    function makeMaze(n, opts) {
      opts = opts || {};
      const rand = typeof opts.rand === 'function' ? opts.rand : Math.random;
      const size = Math.max(5, Math.trunc(Number(n) || 15));
      const g = Array.from({ length: size }, function () { return Array(size).fill(1); });
      const style = opts.style && STYLES[opts.style] ? STYLES[opts.style] : null;
      if (style && style.gen === 'prim') carvePrim(g, size, rand);
      else if (style && style.gen === 'kruskal') carveKruskal(g, size, rand);
      else if (style && style.gen === 'division') carveDivision(g, size, rand);
      else carveDfs(g, size, rand);
      const roomN = opts.rooms != null ? opts.rooms : (style ? style.rooms : 0);
      carveRooms(g, size, roomN, rand);
      if (style && style.pattern) applyPattern(g, size, style.pattern, rand);
      if (style) applyRandomFeatures(g, size, rand);
      const braid = Math.max(0, Math.min(0.6, opts.braid != null ? opts.braid : (style ? style.braid : 0)));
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
      cleanupOpen(g, size);
      return g;
    }

    function distMap(g, sx, sy) {
      const n = g.length;
      const dist = Array.from({ length: n }, function () { return Array(n).fill(-1); });
      if (!n || sx < 0 || sy < 0 || sx >= n || sy >= n || g[sy][sx] !== 0) return dist;
      const q = [{ x: sx, y: sy }];
      dist[sy][sx] = 0;
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let h = 0; h < q.length; h++) {
        const cur = q[h];
        for (let i = 0; i < 4; i++) {
          const nx = cur.x + dirs[i][0], ny = cur.y + dirs[i][1];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n || g[ny][nx] !== 0 || dist[ny][nx] >= 0) continue;
          dist[ny][nx] = dist[cur.y][cur.x] + 1;
          q.push({ x: nx, y: ny });
        }
      }
      return dist;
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

    /* 出口在迷宫深处随机（每次位置不同），不再固定正中央 */
    function findExit(g, rand) {
      const n = g.length;
      const r = typeof rand === 'function' ? rand : Math.random;
      if (!n) return { x: 0, y: 0 };
      const dm = distMap(g, 1, 1);
      const dt = distMap(g, n - 2, n - 2);
      const cand = [];
      let maxScore = -1;
      for (let y = 1; y < n - 1; y++) {
        for (let x = 1; x < n - 1; x++) {
          if (g[y][x] !== 0 || dm[y][x] < 3) continue;
          if ((x === 1 && y === 1) || (x === n - 2 && y === n - 2)) continue;
          const dtv = dt[y][x] >= 0 ? dt[y][x] : 0;
          const score = Math.min(dm[y][x], dtv) * 2 + dm[y][x] + dtv;
          cand.push({ x: x, y: y, score: score });
          if (score > maxScore) maxScore = score;
        }
      }
      if (!cand.length) return { x: Math.floor(n / 2), y: Math.floor(n / 2) };
      const pool = cand.filter(function (c) { return c.score >= maxScore * 0.82; });
      const pick = pool[Math.floor(r() * pool.length)];
      return { x: pick.x, y: pick.y };
    }
    function startSpots(g, rand) {
      const n = g.length;
      return {
        me: { x: 1, y: 1 },
        ta: { x: n - 2, y: n - 2 },
        exit: findExit(g, rand)
      };
    }
    function placeKeys(g, spots, count, rand) {
      const n = g.length;
      const want = Math.max(0, Math.trunc(Number(count) || 0));
      if (!want || !spots) return [];
      const r = typeof rand === 'function' ? rand : Math.random;
      const dm = distMap(g, spots.me.x, spots.me.y);
      const dt = distMap(g, spots.ta.x, spots.ta.y);
      const de = distMap(g, spots.exit.x, spots.exit.y);
      const cand = [];
      for (let y = 1; y < n - 1; y++) {
        for (let x = 1; x < n - 1; x++) {
          if (g[y][x] !== 0 || dm[y][x] < 0) continue;
          if ((x === spots.me.x && y === spots.me.y) || (x === spots.ta.x && y === spots.ta.y) ||
              (x === spots.exit.x && y === spots.exit.y)) continue;
          const dtv = dt[y][x] >= 0 ? dt[y][x] : dm[y][x];
          const dev = de[y][x] >= 0 ? de[y][x] : 0;
          const minStart = Math.min(dm[y][x], dtv);
          if (minStart < 4 || dev < 2) continue;
          const dead = neighbors(g, x, y).length === 1 ? 1 : 0;
          const score = dead * 20 + dev * 0.5 + minStart * 0.4 + r() * 8;
          cand.push({ x: x, y: y, score: score });
        }
      }
      cand.sort(function (a, b) { return b.score - a.score; });
      const picked = [];
      const gap = Math.max(3, Math.floor(n / 4));
      for (let i = 0; i < cand.length && picked.length < want; i++) {
        const c = cand[i];
        if (picked.every(function (p) { return Math.abs(p.x - c.x) + Math.abs(p.y - c.y) >= gap; })) picked.push(c);
      }
      for (let i = 0; i < cand.length && picked.length < want; i++) {
        const c = cand[i];
        if (!picked.some(function (p) { return p.x === c.x && p.y === c.y; })) picked.push(c);
      }
      return picked.map(function (p) { return { x: p.x, y: p.y, taken: false }; });
    }
    function emptySeen(n) {
      return Array.from({ length: n }, function () { return Array(n).fill(0); });
    }
    function reveal(seen, x, y, radius) {
      const n = seen.length;
      const r = Math.max(0.5, Number(radius) || 2);
      const r2 = r * r;
      const lim = Math.ceil(r);
      let changed = 0;
      for (let dy = -lim; dy <= lim; dy++) {
        for (let dx = -lim; dx <= lim; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          if (!seen[ny][nx]) { seen[ny][nx] = 1; changed++; }
        }
      }
      return changed;
    }
    function inSight(n, x, y, me, ta, radius) {
      const r = Math.max(0.5, Number(radius) || 2);
      const r2 = r * r;
      if (me) {
        const dx = x - me.x, dy = y - me.y;
        if (dx * dx + dy * dy <= r2) return true;
      }
      if (ta) {
        const dx = x - ta.x, dy = y - ta.y;
        if (dx * dx + dy * dy <= r2) return true;
      }
      return false;
    }
    function remainingKeys(keys) {
      if (!Array.isArray(keys)) return 0;
      let n = 0;
      for (let i = 0; i < keys.length; i++) if (keys[i] && !keys[i].taken) n++;
      return n;
    }
    function unlocked(g) {
      return !g || remainingKeys(g.keys) === 0;
    }
    /* AI 目标：先找最近未拿的钥匙，全部拿齐后再去出口 */
    function pickTarget(g, fromX, fromY, keys, exit) {
      let best = null;
      let bestLen = Infinity;
      if (Array.isArray(keys)) {
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (!k || k.taken) continue;
          const path = bfs(g, fromX, fromY, k.x, k.y);
          if (path.length > 1 && path.length < bestLen) { bestLen = path.length; best = { x: k.x, y: k.y }; }
        }
      }
      return best || exit;
    }

    /* TA 自动走一步：大致沿最短路，多岔路口偶尔往别的通道探头（不立刻回头） */
    function autoStep(g, pos, target, prev, rand, opts) {
      if (!g || !pos || !target) return null;
      if (pos.x === target.x && pos.y === target.y) return null;
      const r = typeof rand === 'function' ? rand : Math.random;
      const o = opts || {};
      const path = bfs(g, pos.x, pos.y, target.x, target.y);
      if (path.length < 2) return null;
      const next = path[1];
      const nbs = neighbors(g, pos.x, pos.y);
      if (!o.noWander && nbs.length > 2 && r() < 0.14) {
        const seen = {};
        if (Array.isArray(o.recent)) {
          for (let i = 0; i < o.recent.length; i++) {
            const p = o.recent[i];
            if (p) seen[p.x + ',' + p.y] = 1;
          }
        }
        const alt = nbs.filter(function (c) {
          if (prev && c.x === prev.x && c.y === prev.y) return false;
          if (c.x === next.x && c.y === next.y) return false;
          return !seen[c.x + ',' + c.y];
        });
        if (alt.length) return alt[Math.floor(r() * alt.length)];
      }
      return { x: next.x, y: next.y };
    }

    /* 最短路线（先走完所有钥匙再去出口），用来按迷宫实际难度算限时 */
    function routeLen(g, start, exit, keys) {
      const ks = Array.isArray(keys) ? keys.filter(function (k) { return k && typeof k === 'object'; }) : [];
      if (!ks.length) return Math.max(0, bfs(g, start.x, start.y, exit.x, exit.y).length - 1);
      let best = Infinity;
      const used = ks.map(function () { return false; });
      function walk(x, y, left, len) {
        if (len >= best) return;
        if (!left) {
          const tail = bfs(g, x, y, exit.x, exit.y);
          if (tail.length > 1) best = Math.min(best, len + tail.length - 1);
          return;
        }
        for (let i = 0; i < ks.length; i++) {
          if (used[i]) continue;
          const p = bfs(g, x, y, ks[i].x, ks[i].y);
          if (p.length < 2) continue;
          used[i] = true;
          walk(ks[i].x, ks[i].y, left - 1, len + p.length - 1);
          used[i] = false;
        }
      }
      if (ks.length <= 6) walk(start.x, start.y, ks.length, 0);
      if (!isFinite(best)) best = g.length * g.length;
      return best;
    }
    function coopRouteLen(g, spots, keys) {
      const ks = Array.isArray(keys) ? keys.filter(function (k) { return k && !k.taken && typeof k.x === 'number' && typeof k.y === 'number'; }) : [];
      const points = [spots.me, spots.ta].concat(ks).concat([spots.exit]);
      const n = points.length;
      const D = [];
      for (let i = 0; i < n; i++) {
        D.push(new Array(n).fill(Infinity));
        D[i][i] = 0;
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const p = bfs(g, points[i].x, points[i].y, points[j].x, points[j].y);
          const d = p.length > 1 ? p.length - 1 : Infinity;
          D[i][j] = D[j][i] = d;
        }
      }
      const k = ks.length;
      if (!k) return Math.max(D[0][n - 1], D[1][n - 1]);
      if (k > 8) return Math.max(routeLen(g, spots.me, spots.exit, keys), routeLen(g, spots.ta, spots.exit, keys));
      const exitIdx = n - 1;
      function minRoute(startIdx, list) {
        if (!list.length) return D[startIdx][exitIdx];
        let best = Infinity;
        const used = {};
        (function walk(cur, left, len) {
          if (len >= best) return;
          if (!left) { best = Math.min(best, len + D[cur][exitIdx]); return; }
          for (let i = 0; i < list.length; i++) {
            if (used[i]) continue;
            const nd = D[cur][list[i]];
            if (!isFinite(nd)) continue;
            used[i] = true;
            walk(list[i], left - 1, len + nd);
            used[i] = false;
          }
        })(startIdx, list.length, 0);
        return best;
      }
      let best = Infinity;
      for (let mask = 0; mask < (1 << k); mask++) {
        const me = [], ta = [];
        for (let i = 0; i < k; i++) {
          if (mask & (1 << i)) me.push(2 + i); else ta.push(2 + i);
        }
        const lm = minRoute(0, me), lt = minRoute(1, ta);
        if (!isFinite(lm) || !isFinite(lt)) continue;
        best = Math.min(best, Math.max(lm, lt));
      }
      if (!isFinite(best)) return Math.max(routeLen(g, spots.me, spots.exit, keys), routeLen(g, spots.ta, spots.exit, keys));
      return best;
    }
    function estimateLimitMs(g, spots, keys, opts) {
      const o = opts || {};
      const coop = coopRouteLen(g, spots, keys);
      let ms = Math.round(coop * 1150 + 28000);
      const tl = Number(o.timeLimit) || 0;
      if (tl > 0) {
        const baseN = Number(o.baseN) || 0;
        const n = g.length || baseN || 0;
        const scale = (baseN && n) ? Math.max(0.75, Math.min(1.45, n / baseN)) : 1;
        const target = tl * scale;
        ms = Math.max(Math.round(target * 0.62), Math.min(Math.round(target * 1.45), ms));
      }
      return Math.max(35000, Math.min(600000, ms));
    }
    function makeLevel(mapId, opts) {
      opts = opts || {};
      const info = mapInfo(mapId);
      const seed = opts.seed != null ? (Number(opts.seed) >>> 0) : ((Math.random() * 0xFFFFFFFF) >>> 0);
      const sizes = Array.isArray(info.sizes) && info.sizes.length ? info.sizes.slice() : [info.n];
      let sizePool = sizes;
      if (opts.avoidSize) {
        const without = sizes.filter(function (v) { return v !== Number(opts.avoidSize); });
        if (without.length) sizePool = without;
      }
      const sr = seeded((hashSeed(seed) ^ 0x27d4eb2f) >>> 0);
      const size = (opts.size && sizes.indexOf(Number(opts.size)) >= 0)
        ? Number(opts.size)
        : sizePool[Math.floor(sr() * sizePool.length)];
      let style = (opts.style && STYLES[opts.style]) ? opts.style : pickStyle(seed);
      if (!opts.style && opts.avoidStyle && style === opts.avoidStyle && STYLE_ORDER.length > 1) {
        const idx = STYLE_ORDER.indexOf(style);
        const er = seeded((hashSeed(seed) ^ 0x5bd1e995) >>> 0);
        style = STYLE_ORDER[(idx + 1 + Math.floor(er() * (STYLE_ORDER.length - 1))) % STYLE_ORDER.length];
      }
      const rand = seeded((hashSeed(seed) ^ 0x9e3779b9) >>> 0);
      const grid = makeMaze(size, { style: style, rand: rand });
      const spots = startSpots(grid, rand);
      const keys = placeKeys(grid, spots, info.keys, rand);
      const seen = emptySeen(size);
      reveal(seen, spots.me.x, spots.me.y, info.fog);
      reveal(seen, spots.ta.x, spots.ta.y, info.fog);
      return {
        map: info.id, style: style, styleName: styleInfo(style).name, seed: seed, size: size,
        grid: grid, exit: spots.exit, spots: spots, keys: keys, seen: seen,
        fog: info.fog, limitMs: estimateLimitMs(grid, spots, keys, { timeLimit: info.timeLimit, baseN: info.n })
      };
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
      STYLES: STYLES, STYLE_ORDER: STYLE_ORDER, DEFAULT_STYLE: DEFAULT_STYLE,
      mapInfo: mapInfo, normalizeMap: normalizeMap, styleInfo: styleInfo,
      pickStyle: pickStyle, seeded: seeded, hashSeed: hashSeed,
      randInt: randInt, makeMaze: makeMaze, makeLevel: makeLevel,
      bfs: bfs, distMap: distMap, neighbors: neighbors,
      findExit: findExit, startSpots: startSpots, placeKeys: placeKeys,
      emptySeen: emptySeen, reveal: reveal, inSight: inSight,
      remainingKeys: remainingKeys, unlocked: unlocked, pickTarget: pickTarget,
      routeLen: routeLen, coopRouteLen: coopRouteLen, estimateLimitMs: estimateLimitMs, autoStep: autoStep,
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
  const LEND_ACCEPT_LINES = ['好，这次换我带你走。', '交给我吧，跟紧我。', '你歇一会儿，我带你找钥匙。'];
  const LEND_REJECT_LINES = ['你先自己走两步嘛，我陪着你。', '再试一小段，实在不行我再带你。', '别急，我在这儿给你看着路。'];
  const LEND_OFFER_LINES = ['是不是绕晕了？要不我来带你走一段？', '看你停在这儿，要不要把方向交给我？', '这迷宫有点绕，我带你走吧？'];
  const RULE_ITEMS = [
    ['开房间邀请 TA', '在通讯录里选一位联系人，TA 会同意或婉拒。'],
    ['随机迷雾地图', '每局从 21 种地貌里随机抽一种、随机尺寸和新种子，还会叠加随机地标；地图藏在迷雾里，走过才会点亮。'],
    ['找钥匙开出口', '按地图大小找齐 1–3 把钥匙出口才会打开，限时内两人都到出口才算逃出。'],
    ['双向接管', 'TA 走过一步后你可以申请接管 TA；也能请 TA 接管你，TA 看你停久了还会主动提出。']
  ];
  const ZOOM_STEPS = [1, 1.5, 2, 2.6];

  let DB = null;
  const UI = {
    root: null, canvas: null, ctx: null, cssSize: 0, swipe: null,
    inviteOpen: false, confirmDissolve: false, hideAt: 0, idleCheckAt: 0,
    rulesOpen: false, zoom: 1, panX: 0, panY: 0, zoomKey: '', zoomPending: false, focusKey: '',
    viewKey: '', modalSig: '', controlsSig: '', lastKeyAt: 0
  };
  let inviteTimer = 0, tickTimer = 0, taTimer = 0, takeoverTimer = 0, retryTimer = 0;
  let lendAskTimer = 0, lendAutoTimer = 0;
  let resizeTimer = 0, flashTimer = 0;
  let avaCache = { src: '', img: null, ready: false };

  /* ---------------- 游戏音效（迷宫独立一套，和页面点按音分开） ---------------- */
  let AC = null, sfxTick = 0;
  function sysSound() {
    try {
      if (window.YanioSystem && typeof window.YanioSystem.get === 'function') {
        const sys = window.YanioSystem.get();
        if (sys && sys.sound) {
          return { on: sys.sound.on !== false, vol: Math.max(0, Math.min(100, Number(sys.sound.vol) || 0)) };
        }
      }
    } catch (e) {}
    return { on: true, vol: 65 };
  }
  function localVol() {
    return DB && DB.vol != null ? Math.max(0, Math.min(100, Number(DB.vol) || 0)) : 70;
  }
  function soundOn() {
    if (DB && DB.sound === false) return false;
    if (!(localVol() > 0)) return false;
    const sys = sysSound();
    return sys.on && sys.vol > 0;
  }
  function soundVol() {
    const sys = sysSound();
    if (!sys.on || !(sys.vol > 0) || !(localVol() > 0)) return 0;
    return Math.min(1.2, ((sys.vol || 65) / 65) * (localVol() / 70));
  }
  function ac() {
    if (!soundOn()) return null;
    try {
      const sys = window.YanioSystem;
      if (sys && typeof sys.audioCtx === 'function') {
        const shared = sys.audioCtx();
        if (shared) { AC = shared; return shared; }
      }
      if (!AC) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        AC = new C();
      }
      if (AC.state === 'suspended') {
        try { const p = AC.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      return AC;
    } catch (e) { return null; }
  }
  function tone(freq, dur, opts) {
    opts = opts || {};
    if (!soundOn()) return;
    const ctx = AC || ac();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + (opts.at || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
      const peak = Math.max(0.001, (opts.vol == null ? 0.08 : opts.vol) * soundVol() * 2.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, opts) {
    opts = opts || {};
    if (!soundOn()) return;
    const ctx = AC || ac();
    if (!ctx) return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filter || 'lowpass';
      flt.frequency.value = opts.freq || 1500;
      const g = ctx.createGain();
      g.gain.value = Math.max(0.001, (opts.vol == null ? 0.08 : opts.vol) * soundVol() * 2.8);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(ctx.currentTime + (opts.at || 0));
    } catch (e) {}
  }
  function sfx(kind) {
    if (!alive()) return;
    sfxTick++;
    if (!soundOn() || soundVol() <= 0) return;
    const ctx = ac();
    if (!ctx) return;
    switch (kind) {
      case 'click':
        noise(0.025, { filter: 'bandpass', freq: 2100, q: 1.1, vol: 0.03 });
        tone(390, 0.045, { type: 'triangle', to: 320, vol: 0.028 });
        break;
      case 'open':
        tone(392, 0.11, { type: 'triangle', vol: 0.055 });
        tone(523, 0.15, { type: 'triangle', vol: 0.05, at: 0.08 });
        break;
      case 'close':
        tone(392, 0.12, { type: 'triangle', to: 294, vol: 0.05 });
        break;
      case 'start':
        [392, 523, 659].forEach(function (f, i) { tone(f, 0.16, { type: 'triangle', vol: 0.06, at: i * 0.08 }); });
        break;
      case 'step':
        noise(0.045, { filter: 'lowpass', freq: 480, vol: 0.045 });
        tone(190, 0.06, { type: 'triangle', to: 155, vol: 0.03 });
        break;
      case 'taStep':
        noise(0.035, { filter: 'lowpass', freq: 420, vol: 0.024 });
        tone(165, 0.05, { type: 'sine', to: 140, vol: 0.018 });
        break;
      case 'bump':
        noise(0.09, { filter: 'lowpass', freq: 260, vol: 0.1 });
        tone(105, 0.12, { type: 'sine', to: 68, vol: 0.05 });
        break;
      case 'locked':
        tone(260, 0.09, { type: 'sine', vol: 0.04 });
        tone(220, 0.12, { type: 'sine', vol: 0.04, at: 0.1 });
        break;
      case 'key':
        [784, 1047, 1319].forEach(function (f, i) { tone(f, 0.16, { type: 'sine', vol: 0.06, at: i * 0.055 }); });
        break;
      case 'unlock':
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.05, at: 0.3 + i * 0.06 }); });
        break;
      case 'ask':
        tone(587, 0.11, { type: 'sine', vol: 0.045 });
        tone(740, 0.13, { type: 'sine', vol: 0.04, at: 0.09 });
        break;
      case 'offer':
        tone(659, 0.12, { type: 'sine', vol: 0.04 });
        tone(523, 0.16, { type: 'sine', vol: 0.035, at: 0.11 });
        break;
      case 'invite':
        tone(620, 0.1, { type: 'sine', vol: 0.055 });
        tone(820, 0.12, { type: 'sine', vol: 0.05, at: 0.09 });
        break;
      case 'accept':
        tone(587, 0.11, { type: 'triangle', vol: 0.06 });
        tone(880, 0.16, { type: 'triangle', vol: 0.055, at: 0.1 });
        break;
      case 'reject':
        tone(330, 0.15, { type: 'sine', to: 230, vol: 0.055 });
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.075, at: i * 0.095 }); });
        break;
      case 'lose':
        [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.22, { type: 'triangle', vol: 0.06, at: i * 0.12 }); });
        break;
      case 'item':
        [659, 880, 1175].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', vol: 0.055, at: i * 0.06 }); });
        noise(0.05, { filter: 'highpass', freq: 4200, vol: 0.025, at: 0.02 });
        break;
    }
  }
  function soundBtnHtml(cls, compact) {
    const on = !(DB && DB.sound === false);
    return '<button type="button" class="' + cls + '" data-mz-sound aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '关闭迷宫音效' : '开启迷宫音效') + '" title="' + (on ? '关闭迷宫音效' : '开启迷宫音效') + '">' +
      '<span aria-hidden="true">' + (on ? '♪' : '×') + '</span>' + (compact ? '' : (on ? '音效开' : '音效关')) + '</button>';
  }
  function musicBtnHtml(cls, compact) {
    const on = !!(DB && DB.music !== false);
    const sys = sysSound();
    const audible = on && DB.sound !== false && sys.on && sys.vol > 0;
    let label = '音乐开';
    if (!on) label = '音乐关';
    else if (!sys.on || !(sys.vol > 0) || DB.sound === false) label = '静音';
    return '<button type="button" class="' + cls + ' mz-music-btn' + (audible ? ' on' : '') + '" data-mz-music aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? '关闭迷宫背景音乐' : '开启迷宫背景音乐') + '" title="' + (on ? '关闭迷宫背景音乐' : '开启迷宫背景音乐') + '">' +
      '<span aria-hidden="true">♫</span>' + (compact ? '' : label) + '</button>';
  }
  /* 背景音乐：走八款游戏共用的 YanioMini.bgmPlay 合成曲库 */
  function musicOpts() {
    return {
      active: function () { return alive(); },
      enabled: function () { return !!(DB && DB.sound !== false && DB.music !== false && localVol() > 0); },
      vol: function () { return localVol(); }
    };
  }
  function syncMusic() {
    if (!RAND || typeof RAND.bgmPlay !== 'function') return;
    if (alive() && DB && DB.music !== false && DB.sound !== false) RAND.bgmPlay('maze', musicOpts());
    else if (typeof RAND.bgmStop === 'function') RAND.bgmStop('maze');
  }
  function refreshMusic() {
    if (RAND && typeof RAND.bgmRefresh === 'function') RAND.bgmRefresh();
  }

  function toast(msg) {
    try { if (window.YanioGamePrefs && window.YanioGamePrefs.say) window.YanioGamePrefs.say(msg); } catch (e) {}
    if (!alive()) return;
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
  const DIFFS = {
    easy: { label: '简单', timeMul: 1.7, fogPlus: 0.6 },
    normal: { label: '普通', timeMul: 1, fogPlus: 0 },
    hard: { label: '困难', timeMul: 0.8, fogPlus: -0.35 }
  };
  const GP = window.YanioGamePrefs || null;
  const SPEEDS = (GP && GP.SPEEDS) || { slow: { label: '慢', mul: 1.7 }, normal: { label: '正常', mul: 1 }, fast: { label: '快', mul: 0.45 } };
  function diffId(id) { return DIFFS[id] ? id : 'easy'; }
  function normSpeed(id) { return SPEEDS[id] ? id : 'slow'; }
  function speedMul() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    return GP ? GP.speedMul(sp) : SPEEDS[sp].mul;
  }
  function speedCls() {
    const sp = DB && SPEEDS[DB.speed] ? DB.speed : 'slow';
    return ' mz-speed-' + sp;
  }
  function refreshSpeedUi() {
    if (!DB) return;
    const sp = SPEEDS[DB.speed] ? DB.speed : 'slow';
    const lbl = SPEEDS[sp].label;
    const scope = (UI && UI.root) || document;
    if (scope && scope.querySelectorAll) {
      const views = scope.querySelectorAll('.mz-view');
      for (let i = 0; i < views.length; i++) {
        views[i].classList.remove('mz-speed-slow', 'mz-speed-normal', 'mz-speed-fast');
        views[i].classList.add('mz-speed-' + sp);
      }
    }
    const labels = document.querySelectorAll('[data-mz-speed-label]');
    for (let i = 0; i < labels.length; i++) labels[i].textContent = lbl;
    if (GP && GP.syncSeg) GP.syncSeg('data-mzopt-speed-opt', sp, scope);
  }
  /* 对局中改速度：剩余限时按新 / 旧速度倍率等比换算，保持难度比例不变 */
  let speedSyncing = false;
  function applyMazeSpeed(next) {
    const d = load();
    next = normSpeed(next);
    const prev = normSpeed(d.speed);
    if (prev === next) return false;
    const g = d.room && d.room.game;
    if (g && !g.over && g.limitMs) {
      const elapsed = Math.max(0, Date.now() - g.startedAt);
      const left = Math.max(0, g.limitMs - elapsed);
      g.limitMs = Math.round(elapsed + left * (SPEEDS[next].mul / SPEEDS[prev].mul));
    }
    speedSyncing = true;
    if (GP) GP.setSpeed(next);
    speedSyncing = false;
    d.speed = next;
    save();
    return true;
  }
  window.addEventListener('yanio-board-speed', function (e) {
    const sp = e && e.detail && SPEEDS[e.detail.speed] ? e.detail.speed : '';
    if (!sp || !DB || speedSyncing) return;
    DB.speed = sp;
    if (!alive()) return;
    save();
    refreshSpeedUi();
    if (DB.room && DB.room.game && !DB.room.game.over) {
      clearTaTimer();
      clearLendAutoTimer();
      syncTimers();
      paintTime();
    }
  });
  function fogOf(g) {
    if (!g) return 2;
    const info = MC.mapInfo(g.map);
    return Math.max(1.2, info.fog + DIFFS[diffId(g.diff)].fogPlus + (randMode(g) === 'wide' ? 1 : 0));
  }
  function defaultData() {
    return {
      v: 1, map: MC.DEFAULT_MAP, lastStyle: '', lastSize: 0, sound: true, music: true, vol: 70,
      diff: 'easy', speed: 'slow',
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
  function normGrid(raw) {
    if (!Array.isArray(raw)) return null;
    const n = raw.length;
    if (n < 9 || n > 35 || n % 2 === 0) return null;
    const out = [];
    for (let y = 0; y < n; y++) {
      const row = raw[y];
      if (!Array.isArray(row) || row.length !== n) return null;
      const nr = [];
      for (let x = 0; x < n; x++) nr.push(row[x] ? 1 : 0);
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
    return out.slice(-240);
  }
  function normActor(raw, fallback, grid, exit, exitOpen) {
    const n = grid.length;
    let x = fallback.x, y = fallback.y;
    if (raw && typeof raw === 'object') {
      const rx = Math.trunc(Number(raw.x)), ry = Math.trunc(Number(raw.y));
      if (rx >= 0 && rx < n && ry >= 0 && ry < n && grid[ry][rx] === 0) { x = rx; y = ry; }
    }
    const steps = Math.max(0, Math.min(99999, Math.trunc(Number(raw && raw.steps) || 0)));
    const done = !!exitOpen && ((!!(raw && raw.done)) || (x === exit.x && y === exit.y));
    const trail = normTrail(raw && raw.trail, { x: x, y: y }, grid);
    if (trail[trail.length - 1].x !== x || trail[trail.length - 1].y !== y) trail.push({ x: x, y: y });
    let prev = null;
    if (raw && raw.prev && typeof raw.prev === 'object') {
      const px = Math.trunc(Number(raw.prev.x)), py = Math.trunc(Number(raw.prev.y));
      if (px >= 0 && px < n && py >= 0 && py < n && grid[py][px] === 0) prev = { x: px, y: py };
    }
    return { x: x, y: y, steps: steps, trail: trail, done: done, prev: prev };
  }
  function normKeys(raw, grid, exit) {
    const n = grid.length;
    const out = [];
    const used = {};
    if (Array.isArray(raw)) {
      raw.forEach(function (k) {
        if (!k || typeof k !== 'object' || out.length >= 6) return;
        const x = Math.trunc(Number(k.x)), y = Math.trunc(Number(k.y));
        if (x < 0 || y < 0 || x >= n || y >= n || grid[y][x] !== 0) return;
        if (exit && x === exit.x && y === exit.y) return;
        const key = x + ',' + y;
        if (used[key]) return;
        used[key] = 1;
        out.push({ x: x, y: y, taken: !!k.taken });
      });
    }
    return out;
  }
  function normSeen(raw, grid, me, ta, fog) {
    const n = grid.length;
    let out = null;
    if (Array.isArray(raw) && raw.length === n) {
      out = [];
      for (let y = 0; y < n; y++) {
        const row = raw[y];
        if (!Array.isArray(row) || row.length !== n) { out = null; break; }
        const nr = [];
        for (let x = 0; x < n; x++) nr.push(row[x] ? 1 : 0);
        out.push(nr);
      }
    }
    if (!out) out = MC.emptySeen(n);
    MC.reveal(out, me.x, me.y, fog);
    MC.reveal(out, ta.x, ta.y, fog);
    return out;
  }
  function sanitizeGameStates(g) {
    if (!g) return g;
    if (!g.takeover || typeof g.takeover !== 'object') g.takeover = { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 };
    if (!g.lend || typeof g.lend !== 'object') g.lend = { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 };
    const over = !!g.over;
    const taDone = !!(g.ta && g.ta.done);
    const meDone = !!(g.me && g.me.done);
    if (over || taDone) {
      if (g.takeover.state === 'pending') g.takeover.state = 'none';
      if (taDone && g.takeover.state === 'accepted') g.takeover.state = 'none';
    }
    if (over || meDone) {
      if (g.lend.state === 'asking' || g.lend.state === 'offering') g.lend.state = 'none';
      if (meDone && g.lend.state === 'accepted') g.lend.state = 'none';
    }
    if (g.takeover.state === 'accepted' && g.lend.state === 'accepted') {
      if ((g.lend.acceptedAt || 0) > (g.takeover.acceptedAt || 0)) g.takeover.state = 'none';
      else g.lend.state = 'none';
    }
    if (g.takeover.state !== 'accepted') g.control = 'me';
    else if (g.control === 'ta' && taDone) g.control = 'me';
    return g;
  }
  function ensureRand(g) {
    if (!g) return null;
    if (!g.rand && RAND.randomEnsure) g.rand = RAND.randomEnsure('maze');
    return g.rand || null;
  }
  function randMode(g) { const r = ensureRand(g); return r ? r.modeId : ''; }
  function randEvent(g) { const r = ensureRand(g); return r ? r.eventId : ''; }
  function maybeRandSwap(r, g) {
    if (!g || !RAND.randomMaybe) return false;
    if (!r || !r.seat || r.seat.kind !== 'contact') return false;
    const holder = { rand: ensureRand(g) };
    const next = RAND.randomMaybe('maze', holder, { p: 0.24, minGap: 6000 });
    if (!next) return false;
    g.rand = holder.rand;
    const nm = taName(r);
    const txt = nm + ' 触发随机更换：' + RAND.randomSummary(next);
    pushLog(r, txt);
    try { toast(nm + ' 随机更换：' + RAND.randomSummary(next)); } catch (e) {}
    return true;
  }
  function normGame(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const mapId = MC.normalizeMap(raw.map);
    const grid = normGrid(raw.grid);
    if (!grid) return null;
    const n = grid.length;
    const info = MC.mapInfo(mapId);
    const fixtures = { me: { x: 1, y: 1 }, ta: { x: n - 2, y: n - 2 } };
    let exit = null;
    if (raw.exit && typeof raw.exit === 'object') {
      const ex = Math.trunc(Number(raw.exit.x)), ey = Math.trunc(Number(raw.exit.y));
      if (ex >= 0 && ex < n && ey >= 0 && ey < n && grid[ey][ex] === 0) exit = { x: ex, y: ey };
    }
    if (!exit) exit = MC.findExit(grid);
    const keys = normKeys(raw.keys, grid, exit);
    const exitOpen = MC.remainingKeys(keys) === 0;
    const me = normActor(raw.me, fixtures.me, grid, exit, exitOpen);
    const ta = normActor(raw.ta, fixtures.ta, grid, exit, exitOpen);
    const style = (raw.style && MC.STYLES[raw.style]) ? raw.style : (raw.seed != null ? MC.pickStyle(raw.seed) : MC.DEFAULT_STYLE);
    const seed = raw.seed != null ? (Number(raw.seed) >>> 0) : 0;
    const gdiff = diffId(raw.diff);
    const seen = normSeen(raw.seen, grid, me, ta, info.fog + DIFFS[gdiff].fogPlus + (raw.rand && raw.rand.modeId === 'wide' ? 1 : 0));
    const tRaw = raw.takeover && typeof raw.takeover === 'object' ? raw.takeover : {};
    let tState = ['none', 'pending', 'accepted', 'rejected'].indexOf(tRaw.state) >= 0 ? tRaw.state : 'none';
    const lRaw = raw.lend && typeof raw.lend === 'object' ? raw.lend : {};
    let lState = ['none', 'asking', 'offering', 'accepted', 'rejected'].indexOf(lRaw.state) >= 0 ? lRaw.state : 'none';
    const overAtBoth = me.done && ta.done;
    const over = !!raw.over || overAtBoth;
    let result = '';
    if (over) result = (raw.result === 'lose' && !overAtBoth) ? 'lose' : 'win';
    if (overAtBoth) result = 'win';
    if (over || ta.done) {
      if (tState === 'pending') tState = 'none';
      if (ta.done && tState === 'accepted') tState = 'none';
    }
    if (over || me.done) {
      if (lState === 'asking' || lState === 'offering') lState = 'none';
      if (me.done && lState === 'accepted') lState = 'none';
    }
    const takeover = {
      state: tState,
      tries: Math.max(0, Math.min(99, Math.trunc(Number(tRaw.tries) || 0))),
      due: Number(tRaw.due) || 0,
      retryAt: Number(tRaw.retryAt) || 0,
      acceptedAt: Number(tRaw.acceptedAt) || 0
    };
    const lend = {
      state: lState,
      tries: Math.max(0, Math.min(99, Math.trunc(Number(lRaw.tries) || 0))),
      due: Number(lRaw.due) || 0,
      retryAt: Number(lRaw.retryAt) || 0,
      acceptedAt: Number(lRaw.acceptedAt) || 0
    };
    if (takeover.state === 'accepted' && lend.state === 'accepted') {
      if ((lend.acceptedAt || 0) > (takeover.acceptedAt || 0)) takeover.state = 'none';
      else lend.state = 'none';
    }
    let control = raw.control === 'ta' ? 'ta' : 'me';
    if (takeover.state !== 'accepted') control = 'me';
    else if (control === 'ta' && ta.done) control = 'me';
    const startedAt = Number(raw.startedAt) || Date.now();
    const endedAt = Number(raw.endedAt) || 0;
    const duration = over ? Math.max(0, Number(raw.duration) || ((endedAt || startedAt) - startedAt)) : 0;
    const limitRaw = Number(raw.limitMs);
    const limitMs = limitRaw > 0 ? limitRaw : Math.max(25000, Math.round(MC.estimateLimitMs(grid, { me: fixtures.me, ta: fixtures.ta, exit: exit }, keys, { timeLimit: mapInfo(mapId).timeLimit, baseN: mapInfo(mapId).n }) * DIFFS[gdiff].timeMul));
    return sanitizeGameStates({
      map: mapId, style: style, diff: gdiff, seed: seed, n: n, grid: grid, exit: exit, keys: keys, seen: seen,
      rand: raw.rand && typeof raw.rand === 'object' ? raw.rand : null,
      me: me, ta: ta, control: control, takeover: takeover, lend: lend,
      startedAt: startedAt, endedAt: over ? (endedAt || startedAt + duration) : 0,
      duration: duration, limitMs: limitMs,
      pickups: (function () {
        const out = [];
        if (Array.isArray(raw.pickups)) raw.pickups.forEach(function (q) {
          if (!q || typeof q !== 'object' || out.length >= 6) return;
          const x = Math.trunc(Number(q.x)), y = Math.trunc(Number(q.y));
          if (x < 0 || y < 0 || x >= n || y >= n || grid[y][x] !== 0) return;
          const item = ['torch', 'freeze', 'relay'].indexOf(q.item) >= 0 ? q.item : 'torch';
          out.push({ x: x, y: y, item: item, taken: !!q.taken });
        });
        return out;
      })(),
      items: {
        torch: raw.items && raw.items.torch != null ? Math.max(0, Math.min(1, Math.trunc(Number(raw.items.torch)) || 0)) : 1,
        freeze: raw.items && raw.items.freeze != null ? Math.max(0, Math.min(1, Math.trunc(Number(raw.items.freeze)) || 0)) : 1,
        relay: raw.items && raw.items.relay != null ? Math.max(0, Math.min(1, Math.trunc(Number(raw.items.relay)) || 0)) : 1
      },
      daily: !!raw.daily, dailyKey: String(raw.dailyKey || ''),
      lastMoveAt: Number(raw.lastMoveAt) || startedAt,
      lastSeenAt: Number(raw.lastSeenAt) || 0,
      over: over, result: result, settled: !!raw.settled
    });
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
      out.lastStyle = (v.lastStyle && MC.STYLES[v.lastStyle]) ? v.lastStyle : '';
      out.lastSize = Math.max(0, Math.trunc(Number(v.lastSize) || 0));
      out.sound = v.sound !== false;
      out.music = v.music !== false;
      out.vol = Math.max(0, Math.min(100, v.vol == null ? 70 : Number(v.vol) || 0));
      out.diff = diffId(v.diff);
      out.speed = GP ? GP.getSpeed(v.speed, null) : normSpeed(v.speed);
      const st = v.stats && typeof v.stats === 'object' ? v.stats : {};
      out.stats = {
        games: Math.max(0, Math.trunc(Number(st.games) || 0)),
        escapes: Math.max(0, Math.trunc(Number(st.escapes) || 0)),
        bestTime: Math.max(0, Math.trunc(Number(st.bestTime) || 0)),
        bestSteps: Math.max(0, Math.trunc(Number(st.bestSteps) || 0)),
        byDiff: {}
      };
      if (st.byDiff && typeof st.byDiff === 'object') {
        ['easy', 'normal', 'hard'].forEach(function (id) {
          const b = st.byDiff[id];
          if (!b || typeof b !== 'object') return;
          out.stats.byDiff[id] = {
            games: Math.max(0, Math.trunc(Number(b.games) || 0)),
            escapes: Math.max(0, Math.trunc(Number(b.escapes) || 0)),
            bestTime: Math.max(0, Math.trunc(Number(b.bestTime) || 0)),
            bestSteps: Math.max(0, Math.trunc(Number(b.bestSteps) || 0))
          };
        });
      }
      out.room = normRoom(v.room);
      if (out.room) out.room.map = MC.normalizeMap(out.room.map || out.map);
    }
    DB = out;
    return DB;
  }
  function save() {
    if (!DB) return false;
    try {
      if (DB.room && DB.room.game && !DB.room.game.over) DB.room.game.lastSeenAt = Date.now();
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
    const gdiff = diffId(g.diff);
    if (!st.byDiff || typeof st.byDiff !== 'object') st.byDiff = {};
    const dst = st.byDiff[gdiff] || (st.byDiff[gdiff] = { games: 0, escapes: 0, bestTime: 0, bestSteps: 0 });
    st.games = (Number(st.games) || 0) + 1;
    dst.games = (Number(dst.games) || 0) + 1;
    if (g.result === 'lose') {
      if (RAND.recordOther) RAND.recordOther('maze', 0, { ach: [] });
      return;
    }
    if (RAND.recordOther) {
      const ach = [{ id: 'win', label: '首次一起逃出' }];
      if (g.daily) ach.push({ id: 'daily', label: '每日迷宫挑战' });
      if (gdiff !== 'easy' && (Number(g.limitMs) || 0) && g.duration && g.duration < g.limitMs * 0.5) ach.push({ id: 'fast', label: '快速逃出' });
      const rec = RAND.recordOther('maze', Math.max(0, 100000 - Math.floor((g.duration || 0) / 1000)), { ach: ach });
      if (rec && rec.unlocked && rec.unlocked.length) try { toast('成就解锁：' + rec.unlocked.join('、')); } catch (e) {}
    }
    st.escapes = (Number(st.escapes) || 0) + 1;
    dst.escapes = (Number(dst.escapes) || 0) + 1;
    const total = (Number(g.me.steps) || 0) + (Number(g.ta.steps) || 0);
    if (!st.bestTime || g.duration < st.bestTime) st.bestTime = g.duration;
    if (!st.bestSteps || total < st.bestSteps) st.bestSteps = total;
    if (!dst.bestTime || g.duration < dst.bestTime) dst.bestTime = g.duration;
    if (!dst.bestSteps || total < dst.bestSteps) dst.bestSteps = total;
  }
  function levelLabel(g) {
    if (!g) return '';
    const st = MC.styleInfo(g.style);
    const m = MC.mapInfo(g.map);
    return st.name + ' · ' + m.name + (g.seed ? ' #' + String(g.seed % 100000).padStart(5, '0') : '');
  }
  function finishWin(d, g) {
    if (!g || g.over) return;
    g.over = true;
    g.result = 'win';
    g.endedAt = Date.now();
    g.duration = Math.max(0, g.endedAt - (g.startedAt || g.endedAt));
    g.takeover.state = 'none';
    if (g.lend) g.lend.state = 'none';
    g.control = 'me';
    settle(d, g);
    if (g.daily) {
      const today = g.dailyKey || dailyKey();
      const oldD = d.daily && d.daily.lastDate ? d.daily : null;
      let streak = 1;
      if (oldD && oldD.lastDate === today) streak = Math.max(1, Number(oldD.streak) || 1);
      else if (oldD) {
        const yd = new Date(); yd.setDate(yd.getDate() - 1);
        const ykey = yd.getFullYear() + '-' + String(yd.getMonth() + 1).padStart(2, '0') + '-' + String(yd.getDate()).padStart(2, '0');
        if (oldD.lastDate === ykey) streak = Math.max(1, Number(oldD.streak) || 1) + 1;
      }
      const prev = d.daily && d.daily.date === today ? d.daily : { best: 0, wins: 0 };
      d.daily = {
        date: today, lastDate: today, wins: (prev.wins || 0) + 1,
        best: prev.best ? Math.min(prev.best, g.duration) : g.duration,
        streak: streak
      };
    }
    const r = d.room;
    if (r) {
      pushLog(r, '你们一起走出了「' + levelLabel(g) + '」！用时 ' + MC.fmtTime(g.duration) +
        '，你 ' + g.me.steps + ' 步，' + taName(r) + ' ' + g.ta.steps + ' 步。');
    }
    sfx('win');
  }
  function finishLose(d, g) {
    if (!g || g.over) return;
    g.over = true;
    g.result = 'lose';
    g.endedAt = Date.now();
    g.duration = Math.max(0, Math.min(Number(g.limitMs) || 0, g.endedAt - (g.startedAt || g.endedAt)));
    g.takeover.state = 'none';
    if (g.lend) g.lend.state = 'none';
    g.control = 'me';
    settle(d, g);
    const r = d.room;
    if (r) {
      pushLog(r, '时间到了，没能走出「' + levelLabel(g) + '」。');
      toast('时间到了，这次没能一起出去');
    }
    sfx('lose');
  }

  function startDaily() {
    const d = load();
    const list = contactList();
    const cid = list.length ? (list[0] && list[0].id) : '';
    if (!cid) { toast('先在通讯录添加一位联系人，再开始每日挑战'); return false; }
    const name = contactName(cid, '联系人');
    d.room = {
      code: genCode(), createdAt: Date.now(), map: d.map,
      seat: { kind: 'contact', contactId: String(cid), name: name, state: 'accepted', due: 0, invitedAt: Date.now() },
      log: [], game: null
    };
    pushLog(d.room, '每日挑战：固定种子 ' + dailyKey() + '，和 ' + name + ' 一起逃出。');
    UI.confirmDissolve = false; UI.inviteOpen = false;
    save();
    return startGame({ daily: true });
  }
  function useMazeItem(item) {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over) return false;
    if (!g.items) g.items = { torch: 1, freeze: 1, relay: 1 };
    item = String(item || '');
    if (!g.items[item]) { toast('这个道具已经用过了'); return false; }
    if (item === 'torch') {
      (g.keys || []).forEach(function (k) { if (k && !k.taken) MC.reveal(g.seen, k.x, k.y, 2); });
      MC.reveal(g.seen, g.exit.x, g.exit.y, 2);
      g.items.torch = 0;
      pushLog(r, '使用「火把」：照亮了所有钥匙与出口附近。');
      toast('火把点亮：钥匙和出口位置已在地图上显现');
    } else if (item === 'freeze') {
      g.limitMs = (Number(g.limitMs) || 0) + 20000;
      g.items.freeze = 0;
      pushLog(r, '使用「沙漏」：限时增加 20 秒。');
      toast('沙漏：限时 +20 秒');
    } else if (item === 'relay') {
      if (g.ta.done) { toast('TA 已经在出口了'); return false; }
      const old = { x: g.ta.x, y: g.ta.y };
      const target = MC.pickTarget(g.grid, old.x, old.y, g.keys, g.exit);
      const next = MC.autoStep(g.grid, old, target, g.ta.prev, Math.random, { noWander: true, recent: g.ta.trail });
      if (!next) { toast('TA 现在无路可走'); return false; }
      g.items.relay = 0;
      const moved = stepActor(d, r, g, 'ta', next.x, next.y, { quiet: false });
      if (!moved) { g.items.relay = 1; return false; }
      pushLog(r, '使用「接力」：让 TA 立刻朝钥匙 / 出口走了一步。');
      toast('接力：TA 立刻走了一步');
    } else return false;
    sfx('item');
    save();
    render();
    return true;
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
    sfx('open');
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
    sfx('close');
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
      state: 'pending', invitedAt: now, due: now + Math.round(randInt(1300, 2700) * speedMul())
    };
    pushLog(r, '已向 ' + name + ' 发出邀请，等待回应…');
    sfx('invite');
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
    r.seat.due = now + Math.round(randInt(1300, 2700) * speedMul());
    pushLog(r, '再次邀请 ' + name + '，等待回应…');
    sfx('invite');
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
      sfx('accept');
    } else {
      seat.state = 'rejected';
      pushLog(r, name + ' 婉拒了：' + pick(REJECT_LINES));
      toast(name + ' 婉拒了邀请');
      sfx('reject');
    }
    return true;
  }
  function dailyKey() { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }
  function hashStr(str) { let h = 2166136261; str = String(str || ''); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function dailySeed() { return hashStr('maze:' + dailyKey()); }
  function startGame(opts) {
    opts = opts || {};
    const d = load();
    const r = d.room;
    if (!r) { toast('先开一个房间'); return false; }
    if (!roomReady(r)) { toast('先邀请一位联系人并等 TA 同意'); return false; }
    const daily = !!opts.daily;
    const dseed = daily ? dailySeed() : null;
    const mapId = daily ? MC.MAP_ORDER[dseed % MC.MAP_ORDER.length] : MC.normalizeMap(r.map);
    const info = MC.mapInfo(mapId);
    const prev = r.game;
    const lv = MC.makeLevel(mapId, daily ? { seed: dseed } : {
      avoidStyle: (prev && prev.style) || d.lastStyle,
      avoidSize: (prev && prev.n) || d.lastSize
    });
    d.lastStyle = lv.style;
    d.lastSize = lv.size;
    const now = Date.now();
    const gdiff = diffId(d.diff);
    r.game = {
      map: mapId, style: lv.style, diff: gdiff, seed: lv.seed, n: lv.grid.length, grid: lv.grid,
      exit: lv.exit, keys: lv.keys, seen: lv.seen,
      me: { x: lv.spots.me.x, y: lv.spots.me.y, steps: 0, trail: [{ x: lv.spots.me.x, y: lv.spots.me.y }], prev: null, done: false },
      ta: { x: lv.spots.ta.x, y: lv.spots.ta.y, steps: 0, trail: [{ x: lv.spots.ta.x, y: lv.spots.ta.y }], prev: null, done: false },
      control: 'me',
      takeover: { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 },
      lend: { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 },
      startedAt: now, endedAt: 0, duration: 0, limitMs: lv.limitMs,
      items: { torch: 1, freeze: 1, relay: 1 }, daily: daily, dailyKey: daily ? dailyKey() : '',
      lastMoveAt: now, lastSeenAt: now,
      over: false, result: '', settled: false
    };
    if (RAND.randomRoll) r.game.rand = RAND.randomRoll('maze', null);
    ensureRand(r.game);
    r.game.seen = MC.emptySeen(lv.grid.length);
    MC.reveal(r.game.seen, r.game.me.x, r.game.me.y, fogOf(r.game));
    MC.reveal(r.game.seen, r.game.ta.x, r.game.ta.y, fogOf(r.game));
    try {
      const pr = MC.seeded((Number(lv.seed || 1) ^ 0x51f15e) >>> 0);
      const taken = {};
      taken[(r.game.me.x) + ',' + (r.game.me.y)] = 1;
      taken[(r.game.ta.x) + ',' + (r.game.ta.y)] = 1;
      taken[(r.game.exit.x) + ',' + (r.game.exit.y)] = 1;
      (r.game.keys || []).forEach(function (k) { taken[k.x + ',' + k.y] = 1; });
      const cand = [];
      for (let y = 1; y < lv.grid.length - 1; y++) {
        for (let x = 1; x < lv.grid.length - 1; x++) {
          if (lv.grid[y][x] !== 0 || taken[x + ',' + y]) continue;
          cand.push({ x: x, y: y });
        }
      }
      const picks = [];
      const keys = ['torch', 'freeze', 'relay'];
      for (let i = 0; i < 2 && cand.length; i++) {
        const idx = Math.floor(pr() * cand.length) % cand.length;
        const cell = cand.splice(idx, 1)[0];
        picks.push({ x: cell.x, y: cell.y, item: keys[(Math.floor(pr() * 3) + i) % 3], taken: false });
      }
      r.game.pickups = picks;
    } catch (e) { r.game.pickups = []; }
    if (randEvent(r.game) === 'timePlus') r.game.limitMs = Math.round(r.game.limitMs * 1.25);
    else if (randEvent(r.game) === 'timeTight') r.game.limitMs = Math.round(r.game.limitMs * 0.85);
    const dcfg = DIFFS[gdiff];
    r.game.limitMs = Math.max(25000, Math.round(r.game.limitMs * dcfg.timeMul * speedMul()));
    if (randEvent(r.game) === 'keyGlow') (r.game.keys || []).forEach(function (k) { if (k) MC.reveal(r.game.seen, k.x, k.y, 1.5); });
    pushLog(r, '本局随机玩法：' + RAND.randomSummary(r.game.rand));
    pushLog(r, '难度：' + dcfg.label + ' · 速度：' + SPEEDS[normSpeed(d.speed)].label);
    pushLog(r, '开始行动：进入「' + levelLabel(r.game) + '」（' + lv.size + ' × ' + lv.size + '），找齐 ' + info.keys + ' 把钥匙再一起到出口。');
    sfx('start');
    save();
    UI.inviteOpen = false;
    UI.confirmDissolve = false;
    toast('开始行动：' + MC.styleInfo(lv.style).name + '地图 · ' + lv.size + '×' + lv.size + '，找齐钥匙再出去');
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
      H.confirm('重开这一局', '当前进度会清空，随机换一张新地图？', '重开').then(function (ok) { if (ok) startGame(); });
    } else startGame();
  }

  /* ---------------- 对局动作 ---------------- */
  function activeWhoOf(g) {
    if (!g || g.over) return '';
    if (g.lend && g.lend.state === 'accepted' && !g.me.done) return 'me';
    if (g.takeover.state === 'accepted') return (g.control === 'ta' && !g.ta.done) ? 'ta' : (g.me.done ? '' : 'me');
    return g.me.done ? '' : 'me';
  }
  function manualWhoOf(g) {
    if (!g || g.over) return '';
    if (g.lend && g.lend.state === 'accepted') return '';
    if (g.takeover.state === 'accepted') return (g.control === 'ta' && !g.ta.done) ? 'ta' : (g.me.done ? '' : 'me');
    return g.me.done ? '' : 'me';
  }
  function revealActor(g, actor) {
    const info = MC.mapInfo(g.map);
    if (!g.seen) g.seen = MC.emptySeen(g.n);
    MC.reveal(g.seen, actor.x, actor.y, fogOf(g));
  }
  function collectKeysAt(r, g, who, x, y, quiet) {
    if (!Array.isArray(g.keys)) return false;
    let got = 0;
    for (let i = 0; i < g.keys.length; i++) {
      const k = g.keys[i];
      if (k && !k.taken && k.x === x && k.y === y) { k.taken = true; got++; }
    }
    if (!got) return false;
    const left = MC.remainingKeys(g.keys);
    const nm = who === 'ta' ? taName(r) : '你';
    if (left > 0) pushLog(r, nm + ' 捡到钥匙，还差 ' + left + ' 把。');
    else pushLog(r, nm + ' 捡到最后一把钥匙，出口打开了！');
    if (!quiet) {
      toast(left > 0 ? ('捡到钥匙，还差 ' + left + ' 把') : '钥匙齐了，出口打开了');
      sfx('key');
      if (left <= 0) sfx('unlock');
    }
    return true;
  }
  function collectPickupAt(r, g, who, x, y, quiet) {
    if (!Array.isArray(g.pickups)) return false;
    let picked = null;
    for (let i = 0; i < g.pickups.length; i++) {
      const q = g.pickups[i];
      if (q && !q.taken && q.x === x && q.y === y) { q.taken = true; picked = q; break; }
    }
    if (!picked) return false;
    if (!g.items) g.items = { torch: 0, freeze: 0, relay: 0 };
    g.items[picked.item] = Math.max(0, Number(g.items[picked.item]) || 0) + 1;
    const label = { torch: '火把', freeze: '沙漏', relay: '接力' }[picked.item] || '道具';
    const nm = who === 'ta' ? taName(r) : '你';
    pushLog(r, nm + ' 捡到合作道具「' + label + '」。');
    if (!quiet && who === 'me') { toast('捡到道具「' + label + '」'); sfx('item'); }
    return true;
  }
  function refreshDone(d, r, g, who, opts) {
    opts = opts || {};
    const open = MC.unlocked(g);
    if (open) {
      ['me', 'ta'].forEach(function (w) {
        const a = g[w];
        if (a.done) return;
        if (a.x !== g.exit.x || a.y !== g.exit.y) return;
        a.done = true;
        if (w === 'ta') {
          if (g.takeover.state === 'accepted') { g.takeover.state = 'none'; g.control = 'me'; }
          pushLog(r, taName(r) + ' 走到了出口，等你一起出去。');
        } else {
          if (g.lend && g.lend.state === 'accepted') g.lend.state = 'none';
          pushLog(r, (opts.byAI && who === 'me' ? taName(r) + ' 把你带到了出口，等你一起出去。' : '你走到了出口，等 ' + taName(r) + ' 过来。'));
        }
      });
    }
    sanitizeGameStates(g);
    if (g.me.done && g.ta.done) {
      finishWin(d, g);
      clearTakeoverTimer();
      clearRetryTimer();
      clearLendAskTimer();
    }
  }
  function stepActor(d, r, g, who, nx, ny, opts) {
    opts = opts || {};
    const a = g[who];
    if (!a || a.done) return false;
    if (nx < 0 || ny < 0 || nx >= g.n || ny >= g.n || g.grid[ny][nx] === 1) return false;
    const old = { x: a.x, y: a.y };
    a.prev = old;
    a.x = nx;
    a.y = ny;
    a.steps = (Number(a.steps) || 0) + 1;
    a.trail.push({ x: nx, y: ny });
    if (a.trail.length > 240) a.trail = a.trail.slice(-240);
    revealActor(g, a);
    collectKeysAt(r, g, who, nx, ny, opts.quiet);
    collectPickupAt(r, g, who, nx, ny, opts.quiet);
    refreshDone(d, r, g, who, opts);
    return true;
  }
  function moveActive(dir) {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over) return;
    if (g.lend && g.lend.state === 'accepted') {
      flashStatus(taName(r) + ' 正在接管你，先点「拿回方向」');
      return;
    }
    const who = manualWhoOf(g);
    const name = who === 'ta' ? taName(r) : '我';
    if (!who) { flashStatus(g.me.done ? '你已经到出口了，等 ' + taName(r) + ' 吧' : '现在没有可移动的棋子'); return; }
    const a = g[who];
    if (a.done) {
      flashStatus(who === 'ta' ? name + ' 已经在出口了' : '你已经到出口了，等 ' + taName(r) + ' 吧');
      return;
    }
    const delta = DIRS[dir];
    if (!delta) return;
    const nx = a.x + delta.dx, ny = a.y + delta.dy;
    if (nx < 0 || ny < 0 || nx >= g.n || ny >= g.n || g.grid[ny][nx] === 1) {
      sfx('bump');
      flashStatus('撞墙了，换个方向');
      return;
    }
    const moved = stepActor(d, r, g, who, nx, ny, { quiet: false });
    if (!moved) return;
    sfx('step');
    g.lastMoveAt = Date.now();
    const lockedAtExit = !a.done && a.x === g.exit.x && a.y === g.exit.y && !MC.unlocked(g);
    save();
    render();
    if (lockedAtExit) {
      sfx('locked');
      flashStatus('出口还锁着，先找齐 ' + MC.remainingKeys(g.keys) + ' 把钥匙');
    }
  }
  function taAutoTick() {
    taTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.ta.done || g.takeover.state === 'accepted') return;
    const old = { x: g.ta.x, y: g.ta.y };
    const target = MC.pickTarget(g.grid, old.x, old.y, g.keys, g.exit);
    const autoOpts = { recent: g.ta.trail };
    if (randMode(g) === 'steady') autoOpts.noWander = true;
    const next = MC.autoStep(g.grid, old, target, g.ta.prev, Math.random, autoOpts);
    if (!next) return;
    const beforeSteps = g.ta.steps || 0;
    const moved = stepActor(d, r, g, 'ta', next.x, next.y, { quiet: false });
    if (!moved) return;
    sfx('taStep');
    if (beforeSteps === 0 && !g.ta.done && !g.over) {
      pushLog(r, taName(r) + ' 先迈出了一步，开始自己找钥匙和路了。');
      toast(taName(r) + ' 走了一步，现在可以申请接管 TA，也可以请 TA 接管你');
    }
    maybeRandSwap(r, g);
    save();
    render();
  }
  function lendAutoTick() {
    lendAutoTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || g.me.done || !g.lend || g.lend.state !== 'accepted') return;
    const old = { x: g.me.x, y: g.me.y };
    const target = MC.pickTarget(g.grid, old.x, old.y, g.keys, g.exit);
    const next = MC.autoStep(g.grid, old, target, g.me.prev, Math.random, { noWander: true, recent: g.me.trail });
    if (!next) return;
    const moved = stepActor(d, r, g, 'me', next.x, next.y, { quiet: false, byAI: true });
    if (!moved) return;
    sfx('taStep');
    if (g.me.done && g.lend.state === 'accepted') g.lend.state = 'none';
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
    if (g.lend && (g.lend.state === 'accepted' || g.lend.state === 'asking' || g.lend.state === 'offering')) {
      toast(g.lend.state === 'accepted' ? '先拿回自己的方向，再接管 TA' : '先等 TA 接管你的事回应');
      return;
    }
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
    sfx('ask');
    save();
    render();
  }
  function resolveTakeoverTick() {
    takeoverTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g) return;
    sanitizeGameStates(g);
    if (g.over || g.takeover.state !== 'pending') return;
    if ((g.takeover.due || 0) > Date.now()) return;
    const name = taName(r);
    const isActive = !!(r.seat && r.seat.contactId === activeContactId());
    if (MC.rollTakeover(isActive, Math.random)) {
      g.takeover.state = 'accepted';
      g.takeover.acceptedAt = Date.now();
      g.takeover.retryAt = 0;
      g.control = 'ta';
      if (g.lend) g.lend.state = 'none';
      pushLog(r, name + ' 同意了：' + pick(TAKE_ACCEPT_LINES));
      toast(name + ' 同意由你接管方向');
      sfx('accept');
      clearTaTimer();
      clearLendAutoTimer();
    } else {
      g.takeover.state = 'rejected';
      g.takeover.retryAt = Date.now() + 3000;
      pushLog(r, name + ' 想再自己走走：' + pick(TAKE_REJECT_LINES));
      toast(name + ' 想再自己走走');
      sfx('reject');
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
  function requestLend() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over) return;
    const name = taName(r);
    if (g.me.done) { toast('你已经到出口了'); return; }
    if (!g.lend) g.lend = { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 };
    if (g.lend.state === 'accepted') return;
    if (g.lend.state === 'asking') return;
    if (g.lend.state === 'offering') { toast('先回应 ' + name + ' 的提议'); return; }
    if (g.takeover.state === 'accepted') { toast('先还回 TA 的方向，再请 TA 接管你'); return; }
    if (g.takeover.state === 'pending') { toast('先等 TA 回应接管申请，再请 TA 接管你'); return; }
    const now = Date.now();
    if (g.lend.state === 'rejected' && now < (g.lend.retryAt || 0)) {
      toast(name + ' 想先看你走一段，稍后再问');
      return;
    }
    g.lend.state = 'asking';
    g.lend.tries = (g.lend.tries || 0) + 1;
    g.lend.due = now + randInt(650, 1150);
    pushLog(r, '你请 ' + name + ' 接管你的方向，等 TA 回应…');
    sfx('ask');
    save();
    render();
  }
  function resolveLendAskTick() {
    lendAskTimer = 0;
    if (!alive()) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g) return;
    sanitizeGameStates(g);
    if (g.over || !g.lend || g.lend.state !== 'asking') return;
    if ((g.lend.due || 0) > Date.now()) return;
    const name = taName(r);
    const isActive = !!(r.seat && r.seat.contactId === activeContactId());
    if (MC.rollTakeover(isActive, Math.random)) {
      g.lend.state = 'accepted';
      g.lend.acceptedAt = Date.now();
      g.lend.retryAt = 0;
      g.takeover.state = 'none';
      g.control = 'me';
      pushLog(r, name + ' 接过你的方向：' + pick(LEND_ACCEPT_LINES));
      toast(name + ' 开始接管你，带你找钥匙和出口');
      sfx('accept');
    } else {
      g.lend.state = 'rejected';
      g.lend.retryAt = Date.now() + 4000;
      pushLog(r, name + ' 想先看你走一段：' + pick(LEND_REJECT_LINES));
      toast(name + ' 想先看你走一段');
      sfx('reject');
    }
    save();
    render();
  }
  function acceptLendOffer() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || !g.lend || g.lend.state !== 'offering') return;
    const name = taName(r);
    g.lend.state = 'accepted';
    g.lend.acceptedAt = Date.now();
    g.lend.retryAt = 0;
    g.takeover.state = 'none';
    g.control = 'me';
    pushLog(r, '你同意让 ' + name + ' 接管：TA 接过你的方向，带你往出口走。');
    toast(name + ' 开始接管你');
    sfx('accept');
    save();
    render();
  }
  function declineLendOffer() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || !g.lend || g.lend.state !== 'offering') return;
    g.lend.state = 'rejected';
    g.lend.retryAt = Date.now() + 25000;
    pushLog(r, '你摆摆手，自己继续找路。');
    sfx('reject');
    save();
    render();
  }
  function reclaimLend() {
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || !g.lend || g.lend.state !== 'accepted') return;
    g.lend.state = 'none';
    g.lend.retryAt = 0;
    g.control = 'me';
    g.lastMoveAt = Date.now();
    pushLog(r, '你拿回了自己的方向，继续自己走。');
    toast('已拿回方向');
    save();
    render();
  }
  function maybeOfferLend(d) {
    const r = d.room;
    const g = r && r.game;
    if (!g || g.over || !alive()) return;
    if (!g.lend) g.lend = { state: 'none', tries: 0, due: 0, retryAt: 0, acceptedAt: 0 };
    const now = Date.now();
    if (g.lend.state === 'offering') {
      if (now > (g.lend.due || 0)) {
        g.lend.state = 'none';
        g.lend.retryAt = now + 12000;
        pushLog(r, taName(r) + ' 收回了接管的提议。');
        save();
        render();
      }
      return;
    }
    if (g.lend.state === 'rejected' && now >= (g.lend.retryAt || 0)) {
      g.lend.state = 'none';
      g.lend.retryAt = 0;
      save();
    }
    if (g.lend.state !== 'none' || g.me.done) return;
    if (g.takeover.state === 'accepted' || g.takeover.state === 'pending') return;
    if (now < (g.lend.retryAt || 0)) return;
    const idle = now - (g.lastMoveAt || g.startedAt || now);
    if (idle < 10000) return;
    if (Math.random() > 0.45) {
      g.lend.retryAt = now + 3500;
      save();
      return;
    }
    g.lend.state = 'offering';
    g.lend.due = now + 15000;
    const name = taName(r);
    sfx('offer');
    pushLog(r, name + ' 看你停了一会儿：' + pick(LEND_OFFER_LINES));
    toast(name + ' 想接管你的方向');
    save();
    render();
  }
  function tickInvitesCore() {
    const d = load();
    const r = d.room;
    if (!r || r.game || !r.seat || r.seat.state !== 'pending') return false;
    if ((r.seat.due || 0) > Date.now()) return false;
    if (!resolveSeat(r)) return false;
    save();
    return true;
  }
  function tickInvites() {
    if (!alive()) return;
    if (tickInvitesCore()) render();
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
          soundBtnHtml('mz-btn sm ghost', false) +
          musicBtnHtml('mz-btn sm ghost', false) +
          (inGame ? '<button type="button" class="mz-btn sm ghost" data-mz-to-room>回房间</button>' : '') +
          '<button type="button" class="mz-btn sm ghost" data-mz-rules>玩法</button>' +
        '</div>' +
      '</div>' +
      '<p class="mz-sub">和联系人从两端出发，在迷雾里找齐钥匙、限时走到出口；可以互相接管方向。</p>' +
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
  function dailyLabel() {
    const d = load();
    const day = d.daily;
    if (!day || !day.lastDate) return '';
    const today = dailyKey();
    const yd = new Date(); yd.setDate(yd.getDate() - 1);
    const ykey = yd.getFullYear() + '-' + String(yd.getMonth() + 1).padStart(2, '0') + '-' + String(yd.getDate()).padStart(2, '0');
    if (day.lastDate === today) return ' · 今日已过' + (day.streak > 1 ? ' · 连续 ' + day.streak + ' 天' : '');
    if (day.lastDate === ykey) return ' · 连续 ' + (Number(day.streak) || 1) + ' 天，今天继续';
    return '';
  }
  function prefRowsHtml(d) {
    const diff = diffId(d && d.diff);
    const speed = normSpeed(d && d.speed);
    const diffSeg = GP ? GP.segHtml('mzopt', 'diff', diff, null, '挑战难度') : '';
    const speedSeg = GP ? GP.segHtml('mzopt', 'speed', speed, null, '游戏速度') : '';
    return '<div class="mz-pref-row"><span class="mz-pref-label">挑战难度</span>' + diffSeg + '</div>' +
      '<div class="mz-pref-row"><span class="mz-pref-label">游戏速度</span>' + speedSeg + '</div>' +
      '<div class="mz-pref-row"><span class="mz-pref-label">游戏音量</span>' +
        '<button type="button" class="mz-btn sm ghost mz-vol-btn" data-mz-vol aria-label="切换游戏音量，当前 ' + localVol() + '%" title="游戏音量：' + localVol() + '%（点击切换 40 / 70 / 100）">音量 ' + localVol() + '%</button></div>' +
      '<p class="mz-tip">简单：限时 +70%、视野更宽；困难：限时 -20%、视野更窄。速度四款桌游共用，影响 TA 走子、接管和邀请回应节奏；对局中切换速度时剩余限时按比例同步换算。</p>' +
      '<button class="mz-reset-btn" type="button" data-mz-reset-prefs>恢复默认：简单 · 慢</button>';
  }
  function welcomeHtml() {
    return '<section class="mz-panel mz-welcome">' +
      '<div class="mz-welcome-art">' + welcomeSvg() + '</div>' +
      '<div class="mz-welcome-copy">' +
        '<span class="mz-kicker">CO-OP ESCAPE</span>' +
        '<h3>和 TA 一起走出迷宫</h3>' +
        '<p>开一个房间邀请联系人。每局都会从 21 种地貌和多种尺寸里随机长出一张新地图：迷雾探索、找齐钥匙开出口、限时逃出；你还能和 TA 互相接管对方的方向。</p>' +
        '<div class="mz-welcome-acts"><button type="button" class="mz-btn primary big" data-mz-create>开房间</button>' +
        '<button type="button" class="mz-btn big ghost" data-mz-daily>每日挑战' + (dailyLabel()) + '</button></div>' +
      '</div>' +
    '</section>';
  }
  function mapGlyphSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 4v8h4V8h4v8h4M8 16v4M4 12h4M16 4v4"/></svg>';
  }
  function mapPickerHtml(d) {
    const selected = (d.room && d.room.game) ? d.room.game.map : (d.room ? d.room.map : d.map);
    return '<section class="mz-panel mz-map-card">' +
      '<div class="mz-panel-head"><span class="mz-kicker">迷宫地图 · 每局随机地貌与尺寸</span><span class="mz-panel-meta">21 STYLES</span></div>' +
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
    const dd = d.daily && d.daily.lastDate === dailyKey() ? d.daily : null;
    const dailyLine = dd ? '<p class="mz-tip">每日挑战：今日最佳 ' + (dd.best ? MC.fmtTime(dd.best) : '—') + ' · 连续 ' + (Number(dd.streak) || 1) + ' 天</p>' : (d.daily && d.daily.streak ? '<p class="mz-tip">每日挑战已连续 ' + d.daily.streak + ' 天，今天再来一次吧。</p>' : '');
    return '<section class="mz-panel mz-stats-card">' + (RAND.dailyBarHtml ? RAND.dailyBarHtml('maze') : '') + dailyLine +
      '<div class="mz-panel-head"><span class="mz-kicker">一起逃出的记录</span><span class="mz-panel-meta">RECORD</span></div>' +
      '<div class="mz-stats-grid">' +
        '<div><span>成功逃出</span><b>' + st.escapes + '<small>次</small></b></div>' +
        '<div><span>最快用时</span><b>' + (st.bestTime ? MC.fmtTime(st.bestTime) : '—') + '</b></div>' +
        '<div><span>最少步数</span><b>' + (st.bestSteps ? st.bestSteps : '—') + '</b></div>' +
      '</div>' +
      (function () {
        const cur = diffId(d.diff);
        const ds = st.byDiff && st.byDiff[cur];
        return '<p class="mz-tip">当前难度（' + esc(DIFFS[cur].label) + '）：' +
          (ds && ds.games ? '逃出 ' + (ds.escapes || 0) + ' / ' + ds.games + ' 局' + (ds.bestTime ? ' · 最快 ' + MC.fmtTime(ds.bestTime) : '') : '还没有战绩') + '</p>';
      })() +
    '</section>';
  }
  function ruleRowsHtml() {
    return RULE_ITEMS.map(function (it, i) {
      return '<div class="mz-rule"><i>' + (i + 1) + '</i><p><b>' + esc(it[0]) + '</b><span>' + esc(it[1]) + '</span></p></div>';
    }).join('');
  }
  function rulesHtml() {
    return '<section class="mz-rules" aria-label="玩法">' + ruleRowsHtml() + '</section>';
  }
  function rulesSheetHtml() {
    if (!UI.rulesOpen) return '';
    return '<div class="mz-mask" data-mz-rules-mask role="dialog" aria-modal="true" aria-labelledby="mz-rules-title">' +
      '<div class="mz-sheet mz-rules-sheet">' +
        '<div class="mz-sheet-head">' +
          '<div><span class="mz-kicker">HOW TO PLAY</span><b id="mz-rules-title">怎么玩迷宫</b></div>' +
          '<button type="button" class="mz-icon-btn" data-mz-rules-close aria-label="关闭玩法说明">×</button>' +
        '</div>' +
        '<div class="mz-rules">' + ruleRowsHtml() + '</div>' +
        '<p class="mz-sheet-tip">操作：方向键 / WASD / 滑动棋盘 / 点相邻格移动；放大棋盘后可拖动查看。</p>' +
        '<button type="button" class="mz-btn primary big" data-mz-rules-close>知道了</button>' +
      '</div>' +
    '</div>';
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
        '<em>' + (s.state === 'accepted' ? '蓝色棋子 · 自己找路 / 也会接管你' : (s.state === 'pending' ? '正在等 TA 回应…' : '婉拒了这次邀请')) + '</em></div>' +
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
      '<div class="mz-config"><span class="mz-kicker">挑战难度与速度</span>' + prefRowsHtml(d) + '</div>' +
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
    return '<div class="mz-view mz-lobby' + speedCls() + '">' +
      (r ? roomCardHtml(d) + roomLogHtml(r) : welcomeHtml()) +
      mapPickerHtml(d) +
      (r ? '' : '<section class="mz-panel mz-config-card">' +
        '<div class="mz-panel-head"><span class="mz-kicker">挑战难度与速度</span><span class="mz-panel-meta">OPTIONS</span></div>' +
        '<div class="mz-config">' + prefRowsHtml(d) + '</div>' +
      '</section>') +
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
    const leftKeys = MC.remainingKeys(g.keys);
    if (g.over) return g.result === 'lose' ? '时间到了，这次没能一起出去。' : '你们一起走出了迷宫！';
    if (g.me.done && g.ta.done) return '一起到出口了';
    if (g.takeover.state === 'accepted') {
      if (g.me.done && g.control === 'me') return '你已经到出口了，切换到 ' + ta + ' 继续走';
      if (g.ta.done) return ta + ' 已经在出口等你，走完最后一段';
      if (g.control === 'ta') return '你正在接管 ' + ta + '，用方向键带 TA 找钥匙 / 走向出口';
      return '你正在接管方向：现在移动的是「我」';
    }
    if (g.lend && g.lend.state === 'accepted') {
      return ta + ' 正在接管你，带你往' + (leftKeys > 0 ? '钥匙' : '出口') + '走…';
    }
    if (g.lend && g.lend.state === 'asking') return '已请 ' + ta + ' 接管你，等 TA 回应…';
    if (g.lend && g.lend.state === 'offering') return ta + ' 想接管你的方向，同意就让 TA 带你走。';
    if (g.takeover.state === 'pending') return '已向 ' + ta + ' 申请接管，等 TA 回应…';
    if (g.me.done) return '你已经到出口了，等 ' + ta + (leftKeys > 0 ? ' 找齐钥匙' : ' 自己走出来');
    if (g.ta.done) return ta + ' 已经在出口等你，走完最后一段' + (leftKeys > 0 ? '并找齐钥匙' : '');
    if (leftKeys > 0) return '还差 ' + leftKeys + ' 把钥匙，出口才会打开（' + ta + ' 也在找）。';
    if (g.takeover.state === 'rejected') return ta + ' 还想自己走走；过一会儿可以再申请接管';
    if (g.ta.steps < 1) return '你走一步，' + ta + ' 也在自己找路；TA 走过一步后可以申请接管';
    return '你走一步，' + ta + ' 也在找钥匙和出口；可以申请接管 TA，或请 TA 接管你';
  }
  function playerCardHtml(who, actor, name, avaSrc, g) {
    const active = activeWhoOf(g) === who && !actor.done && !g.over;
    let status = '你来走';
    if (actor.done) status = '已到出口';
    else if (g.over) status = g.result === 'lose' ? '时间到了' : '一起出来了';
    else if (who === 'ta') {
      if (g.lend && g.lend.state === 'accepted') status = '带着你走';
      else if (g.takeover.state === 'accepted') status = g.control === 'ta' ? '你接管中' : '已接管 · 待切换';
      else status = '自己找路中';
    } else {
      if (g.lend && g.lend.state === 'accepted') status = 'TA 接管中';
      else if (g.lend && g.lend.state === 'asking') status = '等 TA 回应';
      else if (g.takeover.state === 'accepted' && g.control === 'ta') status = '等你切换';
      else status = '你来走';
    }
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
    const r = d.room;
    const g = r.game;
    const ta = taName(r);
    const win = g.result !== 'lose';
    const totalKeys = Array.isArray(g.keys) ? g.keys.length : 0;
    const gotKeys = totalKeys - MC.remainingKeys(g.keys);
    const sub = win
      ? '用时 ' + MC.fmtTime(g.duration) + ' · 你 ' + g.me.steps + ' 步 · ' + esc(ta) + ' ' + g.ta.steps + ' 步'
      : '限时内没能一起走到出口' + (totalKeys ? ' · 已找到 ' + gotKeys + '/' + totalKeys + ' 把钥匙' : '');
    return '<div class="mz-result ' + (win ? 'win' : 'lose') + '" role="dialog" aria-label="游戏结果">' +
      '<span class="mz-result-kicker">' + (win ? 'ESCAPED TOGETHER' : 'TIME UP') + '</span>' +
      '<b>' + (win ? '一起走出迷宫！' : '时间到了…') + '</b>' +
      '<em>' + sub + '</em>' +
      '<div class="mz-result-acts">' +
        '<button type="button" class="mz-btn primary" data-mz-again>' + (win ? '再来一局' : '再试一次') + '</button>' +
        '<button type="button" class="mz-btn ghost" data-mz-to-room>回房间</button>' +
      '</div>' +
    '</div>';
  }
  function controlsHtml(d) {
    const r = d.room;
    const g = r.game;
    const ta = taName(r);
    if (g.over) {
      return '<section class="mz-panel mz-controls"><div class="mz-actions">' +
        '<button type="button" class="mz-btn sm ghost" data-mz-restart>换一张地图</button>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-to-room>回房间</button>' +
      '</div></section>';
    }
    const accepted = g.takeover.state === 'accepted';
    const lend = g.lend || { state: 'none', retryAt: 0 };
    const lendAccepted = lend.state === 'accepted';
    const now = Date.now();
    let offerHtml = '';
    if (lend.state === 'offering') {
      offerHtml = '<div class="mz-lend-offer">' +
        '<div class="mz-lend-offer-copy"><b>' + esc(ta) + ' 想接管你的方向</b>' +
          '<em>TA 看你停了一会儿，可以带你找钥匙和出口。</em></div>' +
        '<div class="mz-lend-offer-acts">' +
          '<button type="button" class="mz-btn sm primary" data-mz-lend-accept>让 TA 接管</button>' +
          '<button type="button" class="mz-btn sm ghost" data-mz-lend-decline>我自己走</button>' +
        '</div>' +
      '</div>';
    }
    let takeHtml = '';
    if (lendAccepted) {
      takeHtml = '<div class="mz-take-note">' + esc(ta) + ' 正在接管你，先拿回方向再操作。</div>';
    } else if (accepted) {
      takeHtml = '<div class="mz-take-row"><span class="mz-take-state">你正在接管 ' + esc(ta) + ' 的方向</span>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-handback>还回 TA 自己走</button></div>';
    } else if (g.takeover.state === 'pending') {
      takeHtml = '<button type="button" class="mz-btn gold big" disabled><span class="mz-spin" aria-hidden="true"></span>等 ' + esc(ta) + ' 回应接管申请…</button>';
    } else if (g.ta.done) {
      takeHtml = '<div class="mz-take-note ok">' + esc(ta) + ' 已经到出口了，不用接管。</div>';
    } else if (g.ta.steps < 1) {
      takeHtml = '<button type="button" class="mz-btn gold big" disabled>等 ' + esc(ta) + ' 先走一步，就能申请接管</button>';
    } else if (g.takeover.state === 'rejected' && now < g.takeover.retryAt) {
      takeHtml = '<button type="button" class="mz-btn gold big" disabled>' + esc(ta) + ' 想再自己走走，稍后再问</button>';
    } else {
      const label = g.takeover.state === 'rejected' ? '再申请接管 ' + ta : '申请接管 ' + ta;
      takeHtml = '<button type="button" class="mz-btn gold big" data-mz-takeover>' + esc(label) + '</button>';
    }
    let lendHtml = '';
    if (lend.state === 'offering') {
      lendHtml = '';
    } else if (lendAccepted) {
      lendHtml = '<div class="mz-take-row lend"><span class="mz-take-state">' + esc(ta) + ' 正在接管你，带你找钥匙和出口</span>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-lend-reclaim>拿回方向</button></div>';
    } else if (lend.state === 'asking') {
      lendHtml = '<button type="button" class="mz-btn ghost big" disabled>等 ' + esc(ta) + ' 回应「接管你」…</button>';
    } else if (g.me.done) {
      lendHtml = '<div class="mz-take-note">你已经到出口了，不用请 TA 接管。</div>';
    } else if (accepted) {
      lendHtml = '<div class="mz-take-note">你正在接管 ' + esc(ta) + '，先还回方向才能请 TA 接管你。</div>';
    } else if (g.takeover.state === 'pending') {
      lendHtml = '<button type="button" class="mz-btn ghost big" disabled>先等接管 TA 的回应</button>';
    } else if (lend.state === 'rejected' && now < (lend.retryAt || 0)) {
      lendHtml = '<button type="button" class="mz-btn ghost big" disabled>' + esc(ta) + ' 想先看你走一段，稍后再问</button>';
    } else {
      const label = lend.state === 'rejected' ? '再请 ' + ta + ' 接管我' : '请 ' + ta + ' 接管我';
      lendHtml = '<button type="button" class="mz-btn ghost big" data-mz-lend-req>' + esc(label) + '</button>';
    }
    const duo = takeHtml.indexOf('data-mz-takeover') >= 0 && lendHtml.indexOf('data-mz-lend-req') >= 0;
    const takeBlock = duo ? '<div class="mz-take-duo">' + takeHtml + lendHtml + '</div>' : takeHtml + lendHtml;
    let switchHtml = '';
    if (accepted && !g.over) {
      switchHtml = '<div class="mz-switch" role="group" aria-label="选择要移动的棋子">' +
        '<button type="button" class="mz-seg' + (g.control === 'me' ? ' on' : '') + '" data-mz-control="me" aria-pressed="' + (g.control === 'me' ? 'true' : 'false') + '"' + (g.me.done ? ' disabled' : '') + '>' +
          '<i class="mz-dot me"></i>我</button>' +
        '<button type="button" class="mz-seg' + (g.control === 'ta' ? ' on' : '') + '" data-mz-control="ta" aria-pressed="' + (g.control === 'ta' ? 'true' : 'false') + '"' + (g.ta.done ? ' disabled' : '') + '>' +
          '<i class="mz-dot ta"></i>' + esc(ta) + '</button>' +
      '</div>';
    }
    const manualWho = manualWhoOf(g);
    const padWho = manualWho || 'me';
    const token = g[padWho];
    const padDisabled = g.over || !manualWho || token.done;
    let padLabel;
    if (lendAccepted) padLabel = '<b>' + esc(ta) + '</b><em>接管你 · 自动走</em>';
    else if (accepted) padLabel = '<b>' + esc(g.control === 'ta' ? ta : '我') + '</b><em>控制中</em>';
    else padLabel = '<b>我</b><em>红色棋子</em>';
    const dirs = [['up', '↑', '向上'], ['left', '←', '向左'], ['down', '↓', '向下'], ['right', '→', '向右']];
    let itemBar = '';
    if (g.items) {
      itemBar = '<div class="mz-items" role="group" aria-label="合作技能道具">' +
        '<button type="button" class="mz-item" data-mz-item="torch"' + (g.items.torch ? '' : ' disabled') + '>火把 · 照亮钥匙' + (g.items.torch ? '' : '（已用）') + '</button>' +
        '<button type="button" class="mz-item" data-mz-item="freeze"' + (g.items.freeze ? '' : ' disabled') + '>沙漏 · +20 秒' + (g.items.freeze ? '' : '（已用）') + '</button>' +
        '<button type="button" class="mz-item" data-mz-item="relay"' + (g.items.relay ? '' : ' disabled') + '>接力 · TA 走一步' + (g.items.relay ? '' : '（已用）') + '</button>' +
      '</div>';
    }
    return '<section class="mz-panel mz-controls">' +
      offerHtml + itemBar + takeBlock + switchHtml +
      '<div class="mz-pad-wrap">' +
        '<div class="mz-pad-label"><span>移动</span>' + padLabel + '</div>' +
        '<div class="mz-pad" role="group" aria-label="方向键">' +
          dirs.map(function (x) {
            return '<button type="button" class="mz-key ' + x[0] + '" data-mz-dir="' + x[0] + '" aria-label="' + x[2] + '"' + (padDisabled ? ' disabled' : '') + '>' + x[1] + '</button>';
          }).join('') +
        '</div>' +
        '<span class="mz-pad-hint">方向键 / WASD / 滑动或点相邻格 · 棋盘可放大</span>' +
      '</div>' +
      '<div class="mz-actions">' +
        '<button type="button" class="mz-btn sm ghost" data-mz-restart>换一张地图</button>' +
        '<button type="button" class="mz-btn sm ghost" data-mz-to-room>回房间</button>' +
      '</div>' +
    '</section>';
  }
  function zoomHtml(g) {
    if (!g || g.over) return '';
    const zoom = Math.max(1, Number(UI.zoom) || 1);
    const maxZoom = ZOOM_STEPS[ZOOM_STEPS.length - 1];
    return '<div class="mz-zoom" role="group" aria-label="棋盘缩放">' +
      '<button type="button" class="mz-zoom-btn" data-mz-zoom="out" aria-label="缩小棋盘"' + (zoom <= 1 ? ' disabled' : '') + '>缩小</button>' +
      '<button type="button" class="mz-zoom-pct" data-mz-zoom="reset" aria-label="恢复整张地图">' + Math.round(zoom * 100) + '%</button>' +
      '<button type="button" class="mz-zoom-btn" data-mz-zoom="in" aria-label="放大棋盘"' + (zoom >= maxZoom ? ' disabled' : '') + '>放大</button>' +
      '<span class="mz-zoom-hint">' + (zoom > 1 ? '拖动棋盘查看局部' : '可放大看清格子') + '</span>' +
    '</div>';
  }
  function hudHtml(d) {
    const r = d.room;
    const g = r.game;
    const m = MC.mapInfo(g.map);
    const si = MC.styleInfo(g.style);
    const ta = taName(r);
    const totalKeys = Array.isArray(g.keys) ? g.keys.length : 0;
    const leftKeys = MC.remainingKeys(g.keys);
    const gotKeys = totalKeys - leftKeys;
    const over = g.over;
    const timeMs = over ? g.duration : (g.limitMs ? Math.max(0, g.limitMs - Math.max(0, Date.now() - g.startedAt)) : Math.max(0, Date.now() - g.startedAt));
    const danger = !over && g.limitMs && timeMs <= 20000;
    const seedTag = g.seed ? String(g.seed % 100000).padStart(5, '0') : '-----';
    return '<section class="mz-panel mz-hud">' +
      '<div class="mz-hud-top">' +
        '<div class="mz-hud-map"><span class="mz-kicker">' + esc(si.name) + ' · ' + esc(m.name) + ' · ' + g.n + ' × ' + g.n + '</span>' +
          '<em>房间 #' + esc(r.code) + ' · 图 #' + seedTag + ' · 难度 ' + esc((DIFFS[diffId(g.diff)] || DIFFS.normal).label) + (totalKeys ? ' · 钥匙 ' + gotKeys + '/' + totalKeys : '') + '</em></div>' +
        '<div class="mz-hud-right">' +
          '<button type="button" class="mz-mini-btn" data-mz-speed-cycle>速度·<span data-mz-speed-label>' + esc(SPEEDS[normSpeed(d.speed)].label) + '</span></button>' +
          soundBtnHtml('mz-mini-btn', true) +
          musicBtnHtml('mz-mini-btn', true) +
          '<button type="button" class="mz-mini-btn" data-mz-rules>玩法</button>' +
          '<div class="mz-timer' + (danger ? ' danger' : '') + '" id="mz-timer"><span>' + (over ? '用时' : '剩余') + '</span><b id="mz-time">' + MC.fmtTime(timeMs) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="mz-players">' +
        playerCardHtml('me', g.me, '我', myAvatar(), g) +
        playerCardHtml('ta', g.ta, ta, contactAvatar(r.seat.contactId), g) +
      '</div>' +
      (RAND.randomHtml ? '<div class="yrand-bar">' + RAND.randomHtml(ensureRand(g)) + '</div>' : '') +
    '</section>';
  }
  function gameHtml(d) {
    const r = d.room;
    const g = r.game;
    const ta = taName(r);
    const totalKeys = Array.isArray(g.keys) ? g.keys.length : 0;
    const over = g.over;
    return '<div class="mz-view mz-game' + speedCls() + '">' +
      hudHtml(d) +
      '<div class="mz-board-card">' +
        '<div class="mz-board" id="mz-board">' +
          '<canvas id="mz-canvas" class="mz-canvas" aria-label="迷宫棋盘"></canvas>' +
          (over ? resultHtml(d) : '') +
        '</div>' +
        zoomHtml(g) +
        '<div class="mz-legend">' +
          '<span><i class="mz-dot me"></i>你</span>' +
          '<span><i class="mz-dot ta"></i>' + esc(ta) + '</span>' +
          (totalKeys ? '<span><i class="mz-dot key"></i>钥匙</span>' : '') +
          '<span><i class="mz-dot exit"></i>出口</span>' +
        '</div>' +
      '</div>' +
      '<div class="mz-status" id="mz-status" aria-live="polite">' + esc(statusText(d)) + '</div>' +
      controlsHtml(d) +
    '</div>';
  }
  function controlsSig(d) {
    const r = d.room;
    const g = r && r.game;
    if (!g) return '';
    const now = Date.now();
    const tRej = !!(g.takeover && g.takeover.state === 'rejected' && now < g.takeover.retryAt);
    const lRej = !!(g.lend && g.lend.state === 'rejected' && now < (g.lend.retryAt || 0));
    return [
      g.over ? 1 : 0, g.result || '', g.takeover && g.takeover.state, tRej ? 1 : 0, g.control || '',
      g.me && g.me.done ? 1 : 0, g.ta && g.ta.done ? 1 : 0, g.ta && !g.ta.steps ? 0 : 1,
      g.lend && g.lend.state, lRej ? 1 : 0
    ].join('|');
  }
  function patchGame(d) {
    const g = d.room && d.room.game;
    const gameEl = UI.root && UI.root.querySelector('.mz-game');
    if (!gameEl || !g) return false;
    const oldHud = gameEl.querySelector('.mz-hud');
    if (oldHud) oldHud.outerHTML = hudHtml(d);
    const oldZoom = gameEl.querySelector('.mz-zoom');
    const nextZoom = zoomHtml(g);
    if (oldZoom) {
      if (nextZoom) oldZoom.outerHTML = nextZoom;
      else oldZoom.remove();
    } else if (nextZoom) {
      const legend = gameEl.querySelector('.mz-legend');
      const boardCard = gameEl.querySelector('.mz-board-card');
      if (legend) legend.insertAdjacentHTML('beforebegin', nextZoom);
      else if (boardCard) boardCard.insertAdjacentHTML('beforeend', nextZoom);
    }
    const statusEl = gameEl.querySelector('#mz-status');
    if (statusEl && !flashTimer) {
      const txt = statusText(d);
      if (statusEl.textContent !== txt) statusEl.textContent = txt;
      statusEl.classList.remove('flash');
    }
    const sig = controlsSig(d);
    if (sig !== UI.controlsSig) {
      UI.controlsSig = sig;
      const oldCtl = gameEl.querySelector('.mz-controls');
      if (oldCtl) oldCtl.outerHTML = controlsHtml(d);
    }
    const board = gameEl.querySelector('.mz-board');
    if (board) {
      const oldRes = board.querySelector('.mz-result');
      if (g.over) {
        if (!oldRes) board.insertAdjacentHTML('beforeend', resultHtml(d));
      } else if (oldRes) oldRes.remove();
    }
    return true;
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
    const g = d.room && d.room.game;
    const zkey = g ? [g.seed, g.n, g.startedAt].join('|') : '';
    if (zkey !== UI.zoomKey) {
      UI.zoomKey = zkey;
      UI.zoom = 1;
      UI.panX = 0;
      UI.panY = 0;
      UI.focusKey = '';
      UI.zoomPending = false;
    }
    const inGame = !!g;
    const modals = inviteModalHtml(d) + rulesSheetHtml();
    const viewKey = inGame ? ['game', g.seed, g.n, g.startedAt].join(':') : 'lobby';
    if (inGame && UI.viewKey === viewKey && UI.modalSig === modals && UI.root.querySelector('.mz-game')) {
      patchGame(d);
      if (UI.canvas) {
        layoutCanvas();
        syncCanvasFocus(d);
        draw();
      }
      syncTimers();
      return;
    }
    UI.viewKey = viewKey;
    UI.modalSig = modals;
    UI.controlsSig = '';
    UI.root.innerHTML = (inGame ? '' : heroHtml(d)) + (inGame ? gameHtml(d) : lobbyHtml(d)) + modals;
    UI.canvas = UI.root.querySelector('#mz-canvas');
    UI.ctx = UI.canvas ? UI.canvas.getContext('2d') : null;
    if (UI.canvas) bindCanvas();
    layoutCanvas();
    syncCanvasFocus(d);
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
  function clampPan() {
    const size = UI.cssSize;
    if (!size) return;
    const zoom = Math.max(1, Number(UI.zoom) || 1);
    if (zoom <= 1) { UI.panX = 0; UI.panY = 0; return; }
    const max = size * (zoom - 1);
    UI.panX = Math.max(0, Math.min(max, Number(UI.panX) || 0));
    UI.panY = Math.max(0, Math.min(max, Number(UI.panY) || 0));
  }
  function activeTokenKey(g) {
    if (!g) return '';
    const who = activeWhoOf(g) || 'me';
    const a = g[who];
    if (!a) return who;
    return who + ':' + a.x + ',' + a.y;
  }
  function centerOnToken(g) {
    const size = UI.cssSize;
    const zoom = Math.max(1, Number(UI.zoom) || 1);
    if (!size || !g || zoom <= 1) { UI.panX = 0; UI.panY = 0; return; }
    const who = activeWhoOf(g) || 'me';
    const a = g[who];
    if (!a) { UI.panX = 0; UI.panY = 0; return; }
    const cs = (size / g.n) * zoom;
    UI.panX = (a.x + 0.5) * cs - size / 2;
    UI.panY = (a.y + 0.5) * cs - size / 2;
    clampPan();
  }
  function syncCanvasFocus(d) {
    const g = d && d.room && d.room.game;
    const zoom = Math.max(1, Number(UI.zoom) || 1);
    if (!g || zoom <= 1) {
      UI.panX = 0;
      UI.panY = 0;
      UI.zoomPending = false;
      UI.focusKey = activeTokenKey(g);
      return;
    }
    const key = activeTokenKey(g);
    if (UI.zoomPending || key !== UI.focusKey) {
      UI.focusKey = key;
      centerOnToken(g);
    }
    UI.zoomPending = false;
    clampPan();
  }
  function setZoomStep(dir) {
    const d = load();
    const g = d.room && d.room.game;
    if (!g || g.over) return;
    if (dir === 'reset') {
      UI.zoom = 1;
    } else {
      let idx = 0, best = Infinity;
      for (let i = 0; i < ZOOM_STEPS.length; i++) {
        const diff = Math.abs(ZOOM_STEPS[i] - (Number(UI.zoom) || 1));
        if (diff < best) { best = diff; idx = i; }
      }
      idx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + (dir === 'in' ? 1 : -1)));
      UI.zoom = ZOOM_STEPS[idx];
    }
    UI.focusKey = '';
    UI.zoomPending = true;
    render();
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
    const maxH = Math.max(220, window.innerHeight * 0.58);
    const avail = Math.max(190, Math.min(540, Math.floor(Math.min(maxW, maxH))));
    UI.cssSize = avail;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const px = Math.round(avail * dpr);
    if (canvas.style.width !== avail + 'px') canvas.style.width = avail + 'px';
    if (canvas.style.height !== avail + 'px') canvas.style.height = avail + 'px';
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
      if (UI.ctx) UI.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    clampPan();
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
    const rad = Math.max(6.2, cs * 0.42);
    ctx.save();
    if (o.active && !o.done) {
      ctx.strokeStyle = o.isTa ? 'rgba(71,118,154,.55)' : 'rgba(192,93,77,.55)';
      ctx.lineWidth = Math.max(2, cs * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, rad + Math.max(2.2, cs * 0.16), 0, Math.PI * 2);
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
      const len = String(o.label || '').length;
      ctx.font = '700 ' + Math.max(9.5, cs * (len > 1 ? 0.34 : 0.5)) +
        'px "Songti SC","Noto Serif SC",-apple-system,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label || '', cx, cy + cs * 0.02);
    }
    ctx.strokeStyle = o.ring;
    ctx.lineWidth = Math.max(1.8, cs * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    if (o.done) {
      const br = Math.max(3.6, cs * 0.18);
      const bx = cx + rad * 0.72, by = cy + rad * 0.72;
      ctx.fillStyle = '#4f8a63';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1.2, br * 0.28);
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
    const n = g.n, dark = night();
    const zoom = Math.max(1, Number(UI.zoom) || 1);
    clampPan();
    const cs = (size / n) * zoom;
    const info = MC.mapInfo(g.map);
    const fogR = fogOf(g);
    const seen = g.seen || MC.emptySeen(n);
    const pal = dark ? {
      bg: '#101216', floor: '#2c313a', wall: '#525a68', wallHi: 'rgba(255,255,255,.12)',
      fog: '#181b20', fogDim: 'rgba(12,14,17,.5)',
      exitBg: 'rgba(199,154,79,.22)', exitRing: 'rgba(230,190,120,.92)', exitText: '#f0d19a',
      keyFill: '#e2b76a', keyRing: 'rgba(250,224,172,.95)',
      trailMe: 'rgba(232,138,123,.42)', trailTa: 'rgba(127,176,216,.42)',
      meFill: '#de7e6f', meText: '#26130f', taFill: '#6fa6d6', taText: '#0d1b28',
      ring: 'rgba(255,255,255,.88)', shadow: 'rgba(0,0,0,.5)', border: 'rgba(255,255,255,.1)'
    } : {
      bg: '#e7e0d2', floor: '#fffefb', wall: '#b7ab95', wallHi: 'rgba(255,255,255,.45)',
      fog: '#d7cfbf', fogDim: 'rgba(215,207,191,.55)',
      exitBg: 'rgba(180,134,60,.2)', exitRing: 'rgba(150,108,40,.9)', exitText: '#754f18',
      keyFill: '#c08f39', keyRing: 'rgba(122,84,24,.95)',
      trailMe: 'rgba(192,93,77,.42)', trailTa: 'rgba(71,118,154,.42)',
      meFill: '#c05d4d', meText: '#ffffff', taFill: '#47769a', taText: '#ffffff',
      ring: 'rgba(255,255,255,.94)', shadow: 'rgba(39,32,20,.3)', border: 'rgba(38,36,31,.1)'
    };
    function seenAt(x, y) {
      return !!(seen[y] && seen[y][x]);
    }
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    const corner = Math.min(18, size * 0.06);
    roundRect(ctx, 0, 0, size, size, corner);
    ctx.clip();
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, size, size);
    ctx.translate(-UI.panX, -UI.panY);

    /* 墙与通道：未探索的格子藏在迷雾里，探索过但不在视线内的变暗 */
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const px = x * cs, py = y * cs;
        if (!seenAt(x, y)) {
          ctx.fillStyle = pal.fog;
          roundRect(ctx, px + cs * 0.06, py + cs * 0.06, cs * 0.88, cs * 0.88, Math.max(1.4, cs * 0.2));
          ctx.fill();
          continue;
        }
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
        if (!MC.inSight(n, x, y, g.me, g.ta, fogR)) {
          ctx.fillStyle = pal.fogDim;
          roundRect(ctx, px + cs * 0.06, py + cs * 0.06, cs * 0.88, cs * 0.88, Math.max(1.4, cs * 0.18));
          ctx.fill();
        }
      }
    }

    /* 出口（探索到才显示） */
    const ex = g.exit;
    if (ex && seenAt(ex.x, ex.y)) {
      const px = ex.x * cs, py = ex.y * cs;
      const ecx = px + cs / 2, ecy = py + cs / 2;
      const sight = MC.inSight(n, ex.x, ex.y, g.me, g.ta, fogR);
      ctx.save();
      if (!sight) ctx.globalAlpha = 0.62;
      ctx.fillStyle = pal.exitBg;
      roundRect(ctx, px + cs * 0.04, py + cs * 0.04, cs * 0.92, cs * 0.92, Math.max(2, cs * 0.24));
      ctx.fill();
      ctx.strokeStyle = pal.exitRing;
      ctx.lineWidth = Math.max(1.6, cs * 0.08);
      ctx.beginPath();
      ctx.arc(ecx, ecy, cs * 0.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.exitText;
      ctx.font = '700 ' + Math.max(9.5, cs * 0.54) + 'px "Songti SC","Noto Serif SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('出', ecx, ecy + cs * 0.02);
      ctx.restore();
    }

    /* 钥匙（探索到才显示，已捡起消失） */
    if (Array.isArray(g.keys)) {
      for (let i = 0; i < g.keys.length; i++) {
        const k = g.keys[i];
        if (!k || k.taken || !seenAt(k.x, k.y)) continue;
        const kx = k.x * cs + cs / 2, ky = k.y * cs + cs / 2;
        const sight = MC.inSight(n, k.x, k.y, g.me, g.ta, fogR);
        ctx.save();
        if (!sight) ctx.globalAlpha = 0.62;
        const kr = Math.max(4.2, cs * 0.3);
        ctx.fillStyle = pal.keyFill;
        ctx.beginPath();
        ctx.arc(kx, ky, kr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.keyRing;
        ctx.lineWidth = Math.max(1.3, cs * 0.08);
        ctx.stroke();
        ctx.fillStyle = dark ? '#1b1916' : '#fffdf7';
        ctx.beginPath();
        ctx.arc(kx + kr * 0.18, ky - kr * 0.16, Math.max(1.2, kr * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    /* 合作道具（探索到才显示） */
    if (Array.isArray(g.pickups)) {
      for (let i = 0; i < g.pickups.length; i++) {
        const p = g.pickups[i];
        if (!p || p.taken || !seenAt(p.x, p.y)) continue;
        const px = p.x * cs + cs / 2, py = p.y * cs + cs / 2;
        const sight = MC.inSight(n, p.x, p.y, g.me, g.ta, fogR);
        const ch = { torch: '火', freeze: '沙', relay: '接' }[p.item] || '道';
        ctx.save();
        if (!sight) ctx.globalAlpha = 0.62;
        const rr = Math.max(4.5, cs * 0.32);
        ctx.fillStyle = dark ? '#3b4d5c' : '#5d7f8d';
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 ' + Math.max(7, cs * 0.34) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, px, py + cs * 0.02);
        ctx.restore();
      }
    }

    /* 足迹：柔和连线 + 小点（只看探索过的格子） */
    function trail(list, color) {
      if (!Array.isArray(list) || !list.length) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.8, cs * 0.14);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p || !seenAt(p.x, p.y)) continue;
        const cx = p.x * cs + cs / 2, cy = p.y * cs + cs / 2;
        if (i > 0) {
          const q = list[i - 1];
          if (q && seenAt(q.x, q.y)) {
            ctx.beginPath();
            ctx.moveTo(q.x * cs + cs / 2, q.y * cs + cs / 2);
            ctx.lineTo(cx, cy);
            ctx.stroke();
          }
        }
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, cs * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    trail(g.ta.trail, pal.trailTa);
    trail(g.me.trail, pal.trailMe);

    /* 棋子 */
    const same = g.me.x === g.ta.x && g.me.y === g.ta.y;
    const off = same ? cs * 0.24 : 0;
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
      if (UI.inviteOpen || UI.rulesOpen) return;
      if (e.isPrimary === false) return;
      UI.swipe = {
        x: e.clientX, y: e.clientY, id: e.pointerId,
        panX: UI.panX, panY: UI.panY, moved: false
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      const sw = UI.swipe;
      if (!sw) return;
      if (sw.id !== undefined && e.pointerId !== undefined && sw.id !== e.pointerId) return;
      if ((Number(UI.zoom) || 1) <= 1) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.moved && Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      sw.moved = true;
      UI.panX = sw.panX - dx;
      UI.panY = sw.panY - dy;
      clampPan();
      draw();
    });
    canvas.addEventListener('pointerup', function (e) {
      const sw = UI.swipe;
      UI.swipe = null;
      if (!sw) return;
      if (sw.id !== undefined && e.pointerId !== undefined && sw.id !== e.pointerId) return;
      if (sw.moved) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 16) {
        if ((Number(UI.zoom) || 1) <= 1) {
          if (Math.abs(dx) > Math.abs(dy)) moveActive(dx > 0 ? 'right' : 'left');
          else moveActive(dy > 0 ? 'down' : 'up');
        }
        return;
      }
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
      const zoom = Math.max(1, Number(UI.zoom) || 1);
      const cs = (rect.width / g.n) * zoom;
      const gx = Math.floor((e.clientX - rect.left + UI.panX) / cs);
      const gy = Math.floor((e.clientY - rect.top + UI.panY) / cs);
      const ox = gx - a.x, oy = gy - a.y;
      if (Math.abs(ox) + Math.abs(oy) === 1) {
        moveActive(ox === 1 ? 'right' : ox === -1 ? 'left' : oy === 1 ? 'down' : 'up');
      }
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
  function clearLendAskTimer() { if (lendAskTimer) { clearTimeout(lendAskTimer); lendAskTimer = 0; } }
  function clearLendAutoTimer() { if (lendAutoTimer) { clearTimeout(lendAutoTimer); lendAutoTimer = 0; } }
  function clearTimers() {
    clearInviteTimer();
    clearTickTimer();
    clearTaTimer();
    clearTakeoverTimer();
    clearRetryTimer();
    clearLendAskTimer();
    clearLendAutoTimer();
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = 0; }
  }
  function paintTime() {
    if (!alive()) return;
    const el = UI.root.querySelector('#mz-time');
    if (!el) return;
    const d = load();
    const r = d.room;
    const g = r && r.game;
    if (!g) return;
    const now = Date.now();
    if (!g.over) {
      if (g.limitMs) {
        const left = Math.max(0, g.limitMs - Math.max(0, now - g.startedAt));
        if (left <= 0) {
          finishLose(d, g);
          save();
          render();
          return;
        }
        el.textContent = MC.fmtTime(left);
        const timerEl = UI.root.querySelector('#mz-timer');
        if (timerEl) timerEl.classList.toggle('danger', left <= 20000);
      } else {
        el.textContent = MC.fmtTime(Math.max(0, now - g.startedAt));
      }
      if (!UI.idleCheckAt || now - UI.idleCheckAt >= 1000) {
        UI.idleCheckAt = now;
        maybeOfferLend(d);
      }
    } else {
      el.textContent = MC.fmtTime(g.duration);
    }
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
    /* 计时 / 限时 / 空闲时 TA 主动提议接管 */
    const needClock = !!(g && !g.over);
    if (needClock && !tickTimer) tickTimer = setInterval(paintTime, 100);
    if (!needClock) clearTickTimer();
    /* TA 自动走 */
    const autoTa = !!(g && !g.over && !g.ta.done && g.takeover.state !== 'accepted');
    if (autoTa && !taTimer) {
      const base = (randMode(g) === 'swift' ? 380 : 680) + Math.floor(Math.random() * (randMode(g) === 'swift' ? 100 : 180));
      taTimer = setTimeout(taAutoTick, Math.max(120, Math.round(base * speedMul())));
    }
    if (!autoTa) clearTaTimer();
    /* TA 接管我：自动走 */
    const autoLend = !!(g && !g.over && !g.me.done && g.lend && g.lend.state === 'accepted');
    if (autoLend && !lendAutoTimer) lendAutoTimer = setTimeout(lendAutoTick, Math.max(120, Math.round((620 + Math.floor(Math.random() * 170)) * speedMul())));
    if (!autoLend) clearLendAutoTimer();
    /* 接管申请回应 */
    const pending = !!(g && !g.over && g.takeover.state === 'pending');
    if (pending && !takeoverTimer) {
      const delay = Math.max(40, (g.takeover.due || (Date.now() + 800)) - Date.now());
      takeoverTimer = setTimeout(resolveTakeoverTick, delay);
    }
    if (!pending) clearTakeoverTimer();
    /* 请 TA 接管我的回应 */
    const lendAsking = !!(g && !g.over && g.lend && g.lend.state === 'asking');
    if (lendAsking && !lendAskTimer) {
      const delay = Math.max(40, (g.lend.due || (Date.now() + 800)) - Date.now());
      lendAskTimer = setTimeout(resolveLendAskTick, delay);
    }
    if (!lendAsking) clearLendAskTimer();
    /* 婉拒后的冷却结束重新渲染按钮 */
    const tRej = !!(g && !g.over && g.takeover.state === 'rejected' && Date.now() < g.takeover.retryAt);
    const lRej = !!(g && !g.over && g.lend && g.lend.state === 'rejected' && Date.now() < (g.lend.retryAt || 0));
    const rejectedWait = tRej || lRej;
    if (rejectedWait && !retryTimer) {
      const until = Math.max(tRej ? g.takeover.retryAt : 0, lRej ? g.lend.retryAt : 0);
      retryTimer = setTimeout(function () {
        retryTimer = 0;
        if (alive()) render();
      }, Math.max(40, until - Date.now() + 20));
    }
    if (!rejectedWait) clearRetryTimer();
  }

  /* ---------------- 离开/回来时暂停限时 ---------------- */
  function stampLeave() {
    if (DB && DB.room && DB.room.game && !DB.room.game.over) {
      DB.room.game.lastSeenAt = Date.now();
      save();
    }
  }
  function resumeAway() {
    const d = load();
    const g = d.room && d.room.game;
    if (!g || g.over) return;
    const now = Date.now();
    if (g.lastSeenAt > 0 && now > g.lastSeenAt) g.startedAt += now - g.lastSeenAt;
    g.lastSeenAt = now;
    save();
  }
  function onVisibility() {
    if (document.hidden) {
      UI.hideAt = Date.now();
      stampLeave();
      clearTickTimer();
      clearTaTimer();
      clearLendAutoTimer();
      clearLendAskTimer();
      clearTakeoverTimer();
      clearRetryTimer();
    } else if (UI.hideAt) {
      const now = Date.now();
      const d = load();
      const g = d.room && d.room.game;
      if (g && !g.over) {
        g.startedAt += Math.max(0, now - UI.hideAt);
        g.lastSeenAt = now;
        save();
      }
      UI.hideAt = 0;
      if (alive()) render();
    }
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
    if (t.getAttribute && t.getAttribute('data-mz-rules-mask') !== null) {
      UI.rulesOpen = false;
      render();
      return;
    }
    const b = t.closest ? t.closest('button') : null;
    if (!b || !UI.root || !UI.root.contains(b)) return;
    if (b.disabled) return;
    if (b.hasAttribute('data-mz-sound')) {
      const d = load();
      d.sound = !(d.sound !== false);
      save();
      refreshMusic();
      render();
      if (d.sound !== false) sfx('click');
      return;
    }
    if (b.hasAttribute('data-mz-vol')) {
      const d = load();
      const levels = [40, 70, 100];
      const idx = levels.indexOf(Number(d.vol == null ? 70 : d.vol));
      d.vol = levels[(idx + 1) % levels.length];
      save();
      refreshMusic();
      sfx('click');
      toast('迷宫音量：' + d.vol + '%');
      render();
      return;
    }
    if (b.hasAttribute('data-mz-music')) {
      const d = load();
      d.music = !(d.music !== false);
      save();
      refreshMusic();
      render();
      if (d.music !== false && d.sound !== false) sfx('click');
      return;
    }
    if (b.dataset && b.dataset.mzResetPrefs != null) {
      const d = load();
      if (d.room && d.room.game) { toast('对局进行中，结束本局后可恢复默认'); return; }
      d.diff = 'easy';
      if (GP) GP.setSpeed('slow');
      d.speed = 'slow';
      save();
      toast('已恢复默认：挑战难度简单 · 速度慢');
      sfx('click');
      render();
      return;
    }
    if (b.dataset && b.dataset.mzoptDiffOpt) {
      const d = load();
      const next = diffId(b.dataset.mzoptDiffOpt);
      if (d.room && d.room.game) { toast('对局进行中，结束本局后可改难度'); return; }
      if (d.diff !== next) {
        d.diff = next;
        save();
        toast('挑战难度：' + DIFFS[next].label);
        sfx('click');
        render();
      }
      return;
    }
    if (b.dataset && b.dataset.mzoptSpeedOpt) {
      const d = load();
      const next = normSpeed(b.dataset.mzoptSpeedOpt);
      if (applyMazeSpeed(next)) {
        const g = d.room && d.room.game;
        toast('游戏速度：' + SPEEDS[next].label + (g && !g.over ? '（剩余限时已按比例换算）' : ''));
        sfx('click');
        refreshSpeedUi();
        if (g && !g.over) { clearTaTimer(); clearLendAutoTimer(); syncTimers(); paintTime(); }
      }
      return;
    }
    if (b.dataset && b.dataset.mzSpeedCycle != null) {
      const d = load();
      const order = ['slow', 'normal', 'fast'];
      const cur = normSpeed(d.speed);
      const next = order[(order.indexOf(cur) + 1) % order.length];
      if (applyMazeSpeed(next)) {
        const g = d.room && d.room.game;
        toast('游戏速度：' + SPEEDS[next].label + (g && !g.over ? '（剩余限时已按比例换算）' : ''));
        sfx('click');
        refreshSpeedUi();
        if (g && !g.over) { clearTaTimer(); clearLendAutoTimer(); syncTimers(); paintTime(); }
      }
      return;
    }
    const dir = b.dataset && b.dataset.mzDir;
    if (dir) { moveActive(dir); return; }
    if (b.hasAttribute('data-mz-create')) { createRoom(); return; }
    if (b.hasAttribute('data-mz-daily')) { startDaily(); return; }
    if (b.dataset && b.dataset.mzItem) { useMazeItem(b.dataset.mzItem); return; }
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
    if (b.hasAttribute('data-mz-lend-req')) { requestLend(); return; }
    if (b.hasAttribute('data-mz-lend-accept')) { acceptLendOffer(); return; }
    if (b.hasAttribute('data-mz-lend-decline')) { declineLendOffer(); return; }
    if (b.hasAttribute('data-mz-lend-reclaim')) { reclaimLend(); return; }
    if (b.dataset && b.dataset.mzControl) { setControl(b.dataset.mzControl); return; }
    if (b.hasAttribute('data-mz-restart')) { restartGame(true); return; }
    if (b.hasAttribute('data-mz-again')) { restartGame(false); return; }
    if (b.hasAttribute('data-mz-to-room')) { leaveGame(true); return; }
    if (b.hasAttribute('data-mz-rules')) {
      UI.rulesOpen = true;
      render();
      return;
    }
    if (b.hasAttribute('data-mz-rules-close')) {
      UI.rulesOpen = false;
      render();
      return;
    }
    if (b.dataset && b.dataset.mzZoom) { setZoomStep(b.dataset.mzZoom); return; }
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
  function onRootClick(e) {
    const seq = sfxTick;
    onClick(e);
    if (sfxTick !== seq) return;
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (b && !b.disabled) sfx('click');
  }
  function onKey(e) {
    if (!alive()) return;
    if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName || '')) return;
    if (e.key === 'Escape' && UI.rulesOpen) {
      e.preventDefault();
      UI.rulesOpen = false;
      render();
      return;
    }
    if (e.key === 'Escape' && UI.inviteOpen) {
      e.preventDefault();
      UI.inviteOpen = false;
      render();
      return;
    }
    if (UI.inviteOpen || UI.rulesOpen) return;
    const k = String(e.key || '').toLowerCase();
    const dir = KEYS[k];
    if (!dir) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = load();
    if (!d.room || !d.room.game) return;
    const now = Date.now();
    if (e.repeat && now - (UI.lastKeyAt || 0) < 90) return;
    UI.lastKeyAt = now;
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
    const had = !!UI.root;
    if (had) stampLeave();
    clearTimers();
    window.removeEventListener('click', onRootClick);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.removeEventListener('yanio:panel-close', teardown);
    window.removeEventListener('pagehide', teardown);
    document.removeEventListener('visibilitychange', onVisibility);
    UI.root = null;
    UI.canvas = null;
    UI.ctx = null;
    UI.cssSize = 0;
    UI.swipe = null;
    UI.inviteOpen = false;
    UI.confirmDissolve = false;
    UI.hideAt = 0;
    UI.idleCheckAt = 0;
    UI.rulesOpen = false;
    UI.zoom = 1;
    UI.panX = 0;
    UI.panY = 0;
    UI.zoomKey = '';
    UI.zoomPending = false;
    UI.focusKey = '';
    UI.viewKey = '';
    UI.modalSig = '';
    UI.controlsSig = '';
    UI.lastKeyAt = 0;
    avaCache = { src: '', img: null, ready: false };
    if (RAND && typeof RAND.bgmStop === 'function') RAND.bgmStop('maze');
  }
  function build(el) {
    teardown();
    resumeAway();
    UI.root = document.createElement('div');
    UI.root.className = 'mz-app';
    el.appendChild(UI.root);
    UI.root.addEventListener('click', onRootClick);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('yanio:panel-close', teardown);
    window.addEventListener('pagehide', teardown);
    document.addEventListener('visibilitychange', onVisibility);
    render();
    syncMusic();
    requestAnimationFrame(function () {
      if (!alive()) return;
      layoutCanvas();
      draw();
    });
  }

  /* 邀请到点后台处理：关掉迷宫面板后也按 due 决定同意 / 婉拒，重开直接看到结果 */
  function mazeAppOff() { try { return !!(H && typeof H.appInstalled === 'function' && !H.appInstalled('maze')); } catch (e) { return false; } }
  let mazeInviteBgTimer = 0;
  function mazeInviteDue() {
    try {
      const d = load(); const r = d && d.room;
      if (!r || r.game || !r.seat || r.seat.kind !== 'contact' || r.seat.state !== 'pending') return 0;
      return Number(r.seat.due) || 0;
    } catch (e) { return 0; }
  }
  function scheduleMazeInviteBg(soon) {
    if (mazeInviteBgTimer) { clearTimeout(mazeInviteBgTimer); mazeInviteBgTimer = 0; }
    if (mazeAppOff() || alive()) return;
    const due = mazeInviteDue();
    if (!due) return;
    let wait = Math.max(150, due - Date.now());
    if (wait > 30000) wait = 30000;
    if (soon) wait = Math.min(wait, 150);
    mazeInviteBgTimer = setTimeout(function () {
      mazeInviteBgTimer = 0;
      try { mazeInviteBgRun(); } catch (e) {}
    }, wait);
  }
  function mazeInviteBgRun() {
    const L = window.YanioBgLock;
    if (L && typeof L.run === 'function') {
      L.run('maze-invite', mazeInviteBgRunLocked).then(function (ran) { if (ran === false) setTimeout(function () { try { scheduleMazeInviteBg(); } catch (e) {} }, 900); }, function () {});
      return;
    }
    mazeInviteBgRunLocked();
  }
  function mazeInviteBgRunLocked() {
    if (mazeAppOff() || alive()) { scheduleMazeInviteBg(); return; }
    try { tickInvitesCore(); } catch (e) {}
    scheduleMazeInviteBg();
  }
  try { scheduleMazeInviteBg(); } catch (e) {}
  setTimeout(function () { try { mazeInviteBgRun(); } catch (e) {} }, 1200);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { try { mazeInviteBgRun(); } catch (e) {} } });
  window.addEventListener('focus', function () { try { mazeInviteBgRun(); } catch (e) {} });
  window.addEventListener('pageshow', function () { try { mazeInviteBgRun(); } catch (e) {} });
  window.addEventListener('storage', function (e) { if (e && e.key === KEY) { try { scheduleMazeInviteBg(true); } catch (err) {} } });
  window.addEventListener('yanio-state-write', function (e) { if (e && e.detail && e.detail.key === KEY) { try { scheduleMazeInviteBg(); } catch (err) {} } });
  window.addEventListener('yanio:panel-close', function () { setTimeout(function () { try { scheduleMazeInviteBg(true); } catch (e) {} }, 0); });

  H.register('maze', { title: '迷宫', build: build });
})();
