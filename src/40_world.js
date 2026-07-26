/* =========================================================
   烬芯回廊 EMBERCORE — 40 关卡生成
   ========================================================= */

const DIRS = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
const OPP = { N: 'S', S: 'N', W: 'E', E: 'W' };

class Room {
  constructor(gx, gy, seed) {
    this.gx = gx; this.gy = gy; this.seed = seed;
    this.type = 'combat';
    this.links = {};       // dir -> room
    this.cleared = false;
    this.visited = false;
    this.entities = [];
    this.props = [];
    this.baked = null;
  }
}

function generateFloor(biomeIdx, depth, rng) {
  const GW = 7, GH = 7;
  const cells = new Map();
  const key = (x, y) => x + ',' + y;
  let cx = 3, cy = 5;
  const start = new Room(cx, cy, rng.int(0, 1e9));
  start.type = 'start';
  cells.set(key(cx, cy), start);
  const order = [start];

  const targetRooms = 9 + Math.min(3, depth);
  let guard = 0;
  while (order.length < targetRooms && guard++ < 600) {
    const from = rng.pick(order);
    const dirName = rng.pick(['N', 'N', 'S', 'W', 'E']);
    const [dx, dy] = DIRS[dirName];
    const nx = from.gx + dx, ny = from.gy + dy;
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
    if (cells.has(key(nx, ny))) {
      // 偶尔连通已存在的房间形成环
      if (rng.chance(0.12)) {
        const other = cells.get(key(nx, ny));
        from.links[dirName] = other; other.links[OPP[dirName]] = from;
      }
      continue;
    }
    const r = new Room(nx, ny, rng.int(0, 1e9));
    from.links[dirName] = r; r.links[OPP[dirName]] = from;
    cells.set(key(nx, ny), r);
    order.push(r);
  }

  // BFS 距离
  const distMap = new Map([[start, 0]]);
  const q = [start];
  while (q.length) {
    const r = q.shift();
    for (const d in r.links) {
      const n = r.links[d];
      if (!distMap.has(n)) { distMap.set(n, distMap.get(r) + 1); q.push(n); }
    }
  }
  // 最远处为 BOSS
  let boss = start, bd = -1;
  for (const [r, dd] of distMap) if (dd > bd) { bd = dd; boss = r; }
  boss.type = 'boss';

  // 其余特殊房间
  const rest = order.filter(r => r.type === 'combat');
  rng.shuffle(rest);
  const specials = ['shop', 'treasure', 'shrine'];
  if (depth === 0) specials.push('treasure');
  specials.forEach((t, i) => { if (rest[i]) rest[i].type = t; });
  const eliteCount = 1 + Math.floor(depth / 1);
  for (let i = specials.length; i < specials.length + eliteCount && i < rest.length; i++) rest[i].type = 'elite';

  // 生成每间房的地形
  for (const r of order) buildRoomGrid(r, biomeIdx, depth, new RNG(r.seed));

  return { rooms: order, start, boss, biome: biomeIdx, depth, cells, distMap };
}

function buildRoomGrid(room, bi, depth, rng) {
  const isBoss = room.type === 'boss';
  const W = isBoss ? 42 : rng.int(31, 37);
  const H = isBoss ? 25 : rng.int(18, 22);
  room.w = W; room.h = H;
  const g = new Uint8Array(W * H).fill(T_FLOOR);
  const at = (x, y) => g[y * W + x];
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = v; };

  // 外墙（上侧 2 格厚以呈现墙面）
  for (let x = 0; x < W; x++) { set(x, 0, T_WALL); set(x, 1, T_WALL); set(x, H - 1, T_WALL); }
  for (let y = 0; y < H; y++) { set(0, y, T_WALL); set(1, y, T_WALL); set(W - 1, y, T_WALL); set(W - 2, y, T_WALL); }

  if (!isBoss) {
    const style = rng.int(0, 4);
    if (style === 0) { // 四角柱
      for (const [px, py] of [[6, 5], [W - 8, 5], [6, H - 7], [W - 8, H - 7]]) {
        const s = rng.int(1, 2);
        for (let y = 0; y < s + 1; y++) for (let x = 0; x < s + 1; x++) set(px + x, py + y, T_WALL);
      }
    } else if (style === 1) { // 双侧方台（避开正中心，保证中路通行）
      const cw = rng.int(3, 5), ch = rng.int(2, 4);
      const oy = (H >> 1) - (ch >> 1);
      const ox = (W >> 1) - cw - 4;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        set(ox + x, oy + y, T_WALL);
        set(W - 1 - ox - x, oy + y, T_WALL);
      }
    } else if (style === 2) { // 危险地形池
      const n = rng.int(1, 3);
      for (let i = 0; i < n; i++) {
        const px = rng.int(4, W - 8), py = rng.int(3, H - 6);
        const pw = rng.int(3, 6), ph = rng.int(2, 4);
        for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++)
          if (rng.chance(0.85)) set(px + x, py + y, T_HAZARD);
      }
    } else if (style === 3) { // 散布残垣（成簇，避免孤立单砖）
      for (let i = 0; i < rng.int(4, 7); i++) {
        const px = rng.int(4, W - 6), py = rng.int(4, H - 5);
        const cw = rng.int(2, 3), ch = rng.int(2, 3);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++)
          if (rng.chance(.82)) set(px + x, py + y, T_WALL);
      }
    } else { // 对称双翼
      const px = rng.int(4, 7), ph = rng.int(3, 6);
      const oy = (H >> 1) - (ph >> 1);
      for (let y = 0; y < ph; y++) { set(px, oy + y, T_WALL); set(W - 1 - px, oy + y, T_WALL); }
      if (rng.chance(.6)) for (let i = 0; i < 3; i++) { set(px + 1, oy + i, T_HAZARD); set(W - 2 - px, oy + i, T_HAZARD); }
    }
  }

  // 门
  room.doors = {};
  for (const d in room.links) {
    const mx = W >> 1, my = H >> 1;
    let dx, dy;
    if (d === 'N') { dx = mx; dy = 1; set(mx, 0, T_DOOR); set(mx, 1, T_DOOR); set(mx - 1, 1, T_FLOOR); set(mx + 1, 1, T_FLOOR); set(mx, 2, T_FLOOR); set(mx, 3, T_FLOOR); }
    if (d === 'S') { dx = mx; dy = H - 2; set(mx, H - 1, T_DOOR); set(mx, H - 2, T_FLOOR); set(mx, H - 3, T_FLOOR); }
    if (d === 'W') { dx = 1; dy = my; set(0, my, T_DOOR); set(1, my, T_DOOR); set(2, my, T_FLOOR); set(3, my, T_FLOOR); }
    if (d === 'E') { dx = W - 2; dy = my; set(W - 1, my, T_DOOR); set(W - 2, my, T_DOOR); set(W - 3, my, T_FLOOR); set(W - 4, my, T_FLOOR); }
    room.doors[d] = { x: dx, y: dy };
  }

  room.grid = g;

  /* 连通性修复：
     1) 标记所有非墙连通分量
     2) 保留最大分量作为主区域，其余小碎块填成墙
     3) 未连到主区域的门，用 L 形通道打通
     4) 记录一个位于主区域的出生点 */
  const comp = new Int32Array(W * H).fill(-1);
  const sizes = [];
  for (let i0 = 0; i0 < W * H; i0++) {
    if (g[i0] === T_WALL || comp[i0] >= 0) continue;
    const id = sizes.length; let n = 0;
    const st = [i0]; comp[i0] = id;
    while (st.length) {
      const i = st.pop(); n++;
      const x = i % W, y = (i / W) | 0;
      for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ddx, ny = y + ddy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (comp[j] >= 0 || g[j] === T_WALL) continue;
        comp[j] = id; st.push(j);
      }
    }
    sizes.push(n);
  }
  let main = 0;
  for (let i = 1; i < sizes.length; i++) if (sizes[i] > sizes[main]) main = i;
  // 小碎块：太小则填墙，较大则打通到主区域
  for (let id = 0; id < sizes.length; id++) {
    if (id === main) continue;
    if (sizes[id] > 14) continue;               // 稍大的孤岛保留（视觉上是壁龛）
    for (let i = 0; i < W * H; i++) if (comp[i] === id) { g[i] = T_WALL; comp[i] = -1; }
  }
  // 主区域中离房间中心最近的格子作为出生点
  const cxi = W >> 1, cyi = H >> 1;
  let bestI = -1, bestD = 1e9;
  for (let i = 0; i < W * H; i++) {
    if (comp[i] !== main || g[i] !== T_FLOOR) continue;
    const x = i % W, y = (i / W) | 0;
    const d = (x - cxi) * (x - cxi) + (y - cyi) * (y - cyi);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  if (bestI < 0) { bestI = cyi * W + cxi; g[bestI] = T_FLOOR; }
  const sx = bestI % W, sy = (bestI / W) | 0;
  room.spawn = { x: sx * TILE + 8, y: sy * TILE + 8 };

  // 门连通：L 形开路直到踩上主区域
  const carve = (x, y) => { if (g[y * W + x] === T_WALL) { g[y * W + x] = T_FLOOR; comp[y * W + x] = main; } };
  for (const d in room.doors) {
    const dd = room.doors[d];
    if (comp[dd.y * W + dd.x] === main) continue;
    let x = dd.x, y = dd.y;
    let guard2 = 0;
    while (y !== sy && guard2++ < 200) { y += sign(sy - y); carve(x, y); }
    guard2 = 0;
    while (x !== sx && guard2++ < 200) { x += sign(sx - x); carve(x, y); }
  }

  // 装饰道具
  room.props = [];
  const B = BIOMES[bi];
  const propCount = rng.int(9, 17);
  for (let i = 0; i < propCount; i++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 2);
    if (g[y * W + x] !== T_FLOOR) continue;
    // 靠墙优先放火把
    const nearWall = g[(y - 1) * W + x] === T_WALL;
    const kind = nearWall && rng.chance(.55) ? 'torch' : rng.pick(B.props);
    room.props.push({ kind, x: x * TILE + 8, y: y * TILE + 14, seed: rng.int(0, 1e6) });
  }
  // 火把沿上墙均匀分布
  for (let x = 3; x < W - 3; x += rng.int(5, 8)) {
    if (g[2 * W + x] === T_FLOOR && g[1 * W + x] === T_WALL)
      room.props.push({ kind: 'torch', x: x * TILE + 8, y: 2 * TILE + 6, seed: rng.int(0, 1e6), wall: true });
  }
  return room;
}

/* 在房间内找一个合法的地面点 */
function findFloorSpot(room, rng, awayFrom, minDist) {
  for (let i = 0; i < 200; i++) {
    const x = rng.int(3, room.w - 4), y = rng.int(3, room.h - 3);
    if (room.grid[y * room.w + x] !== T_FLOOR) continue;
    const px = x * TILE + 8, py = y * TILE + 8;
    if (awayFrom && dist(px, py, awayFrom.x, awayFrom.y) < (minDist || 70)) continue;
    return { x: px, y: py };
  }
  return { x: (room.w >> 1) * TILE, y: (room.h >> 1) * TILE };
}

function tileAt(room, px, py) {
  const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
  if (x < 0 || y < 0 || x >= room.w || y >= room.h) return T_WALL;
  return room.grid[y * room.w + x];
}
function isSolid(room, px, py) {
  const t = tileAt(room, px, py);
  if (t === T_WALL) return true;
  // 战斗中门被封锁
  if (t === T_DOOR && G && G.doorLock) return true;
  return false;
}
function isHazard(room, px, py) { return tileAt(room, px, py) === T_HAZARD; }
