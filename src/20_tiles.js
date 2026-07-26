/* =========================================================
   烬芯回廊 EMBERCORE — 20 地形瓦片生成（三生态）
   ========================================================= */

const T_FLOOR = 0, T_WALL = 1, T_HAZARD = 2, T_VOID = 3, T_DOOR = 4;

const BIOMES = [
  {
    id: 0, name: '苔垣地宫', en: 'VERDANT CRYPT',
    floor: [PAL.st1d, PAL.st1m, PAL.st1l],
    wall: ['#1a2130', '#2b3446', '#414d66'],
    accent: PAL.m1a, accent2: PAL.m1s,
    hazard: { name: '孢沼', a: '#25452f', b: '#4a7d43', glow: '#8fdc78', dmg: 6, type: 'rot' },
    ambient: '#48605a', light: '#a8e8bc', fogA: 0.30,
    props: ['mushroom', 'bones', 'pillar', 'torch'],
    enemies: ['mossguard', 'sporeling', 'vinearcher', 'stonesentry'],
    music: 0
  },
  {
    id: 1, name: '熔渣工房', en: 'CINDER FOUNDRY',
    floor: [PAL.st2d, PAL.st2m, PAL.st2l],
    wall: ['#241a1e', '#3b2c2e', '#59433f'],
    accent: PAL.m2a, accent2: PAL.m2s,
    hazard: { name: '熔渣池', a: '#5c1c0c', b: '#d9591d', glow: '#ffb44a', dmg: 12, type: 'fire' },
    ambient: '#5c463c', light: '#ffc48a', fogA: 0.26,
    props: ['gear', 'anvil', 'pillar', 'torch'],
    enemies: ['forgehusk', 'slagworm', 'gunner', 'hammerdrone'],
    music: 1
  },
  {
    id: 2, name: '霜海圣所', en: 'FROSTSEA SANCTUM',
    floor: [PAL.st3d, PAL.st3m, PAL.st3l],
    wall: ['#161d33', '#26304f', '#3b4a72'],
    accent: PAL.m3a, accent2: PAL.m3s,
    hazard: { name: '裂冰渊', a: '#132a45', b: '#3673a3', glow: '#9fe0f5', dmg: 9, type: 'frost' },
    ambient: '#3e4c6e', light: '#bfe6ff', fogA: 0.32,
    props: ['crystal', 'pillar', 'bones', 'torch'],
    enemies: ['mirrorstalker', 'cryomancer', 'snowmaw', 'echoform'],
    music: 2
  }
];

const TS = {}; // 瓦片图集缓存：TS[biome] = {floor:[canvas], wallTop:[], wallFace:[], hazard:[], edge:{...}}

function noiseTile(g, w, h, base, mid, light, rng, opts = {}) {
  // 基色
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // 大块斑
  const blobs = opts.blobs !== undefined ? opts.blobs : 5;
  for (let i = 0; i < blobs; i++) {
    const x = Math.floor(rng.range(0, w)), y = Math.floor(rng.range(0, h));
    const r = Math.floor(rng.range(1, 4));
    g.fillStyle = rng.chance(0.6) ? mid : light;
    g.globalAlpha = 0.5 + rng.next() * 0.4;
    g.fillRect(x, y, r, Math.max(1, r - 1));
  }
  g.globalAlpha = 1;
  // 细噪点
  for (let i = 0; i < (opts.grain !== undefined ? opts.grain : 26); i++) {
    const x = Math.floor(rng.range(0, w)), y = Math.floor(rng.range(0, h));
    g.fillStyle = rng.chance(0.5) ? mid : base;
    g.globalAlpha = 0.35 + rng.next() * 0.4;
    g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
}

function buildTileset(bi) {
  const B = BIOMES[bi];
  const rng = new RNG(1337 + bi * 977);
  const out = { floor: [], wallTop: [], wallFace: [], hazard: [], deco: [] };

  // 地面：8 种变体
  for (let v = 0; v < 8; v++) {
    const c = makeCanvas(TILE, TILE); const g = c.getContext('2d');
    noiseTile(g, TILE, TILE, B.floor[0], B.floor[1], B.floor[2], rng, { blobs: 4, grain: 30 });
    // 石缝
    g.globalAlpha = 0.5;
    g.fillStyle = shade(B.floor[0], -0.35);
    if (v % 4 === 0) { g.fillRect(0, 0, TILE, 1); g.fillRect(0, 0, 1, TILE); }
    else if (v % 4 === 1) { g.fillRect(0, 0, TILE, 1); }
    else if (v % 4 === 2) { g.fillRect(0, 0, 1, TILE); }
    g.globalAlpha = 1;
    // 生态特征装饰
    if (v >= 5) {
      if (bi === 0) { // 苔藓
        g.fillStyle = PAL.m1m; g.globalAlpha = 0.7;
        for (let i = 0; i < 8; i++) g.fillRect(Math.floor(rng.range(0, TILE)), Math.floor(rng.range(0, TILE)), rng.chance(.5) ? 2 : 1, 1);
        g.fillStyle = PAL.m1l; for (let i = 0; i < 3; i++) g.fillRect(Math.floor(rng.range(0, TILE)), Math.floor(rng.range(0, TILE)), 1, 1);
      } else if (bi === 1) { // 铆钉/热裂
        g.fillStyle = '#8a3a14'; g.globalAlpha = 0.6;
        for (let i = 0; i < 5; i++) g.fillRect(Math.floor(rng.range(1, TILE - 1)), Math.floor(rng.range(1, TILE - 1)), 1, 1);
        g.fillStyle = PAL.steelD; g.globalAlpha = 0.9;
        g.fillRect(2, 2, 1, 1); g.fillRect(TILE - 3, TILE - 3, 1, 1);
      } else { // 冰裂
        g.strokeStyle = '#7fb5d9'; g.globalAlpha = 0.35; g.lineWidth = 1;
        g.beginPath();
        let x = rng.range(0, TILE), y = 0;
        g.moveTo(x, y);
        for (let s = 0; s < 3; s++) { x += rng.range(-4, 4); y += TILE / 3; g.lineTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    out.floor.push(c);
  }

  // 墙顶：4 变体
  for (let v = 0; v < 4; v++) {
    const c = makeCanvas(TILE, TILE); const g = c.getContext('2d');
    noiseTile(g, TILE, TILE, B.wall[0], B.wall[1], shade(B.wall[0], -0.2), rng, { blobs: 3, grain: 18 });
    out.wallTop.push(c);
  }

  // 墙面（正面）：4 变体，带砖缝+顶部高光+底部AO
  for (let v = 0; v < 4; v++) {
    const c = makeCanvas(TILE, TILE); const g = c.getContext('2d');
    noiseTile(g, TILE, TILE, B.wall[1], B.wall[2], B.wall[0], rng, { blobs: 4, grain: 22 });
    // 砖缝
    g.fillStyle = shade(B.wall[0], -0.25); g.globalAlpha = 0.75;
    g.fillRect(0, 7, TILE, 1);
    const off = v % 2 ? 4 : 11;
    g.fillRect(off, 0, 1, 7); g.fillRect((off + 8) % TILE, 8, 1, 8);
    g.globalAlpha = 1;
    // 顶部高光
    g.fillStyle = shade(B.wall[2], 0.25); g.globalAlpha = 0.9; g.fillRect(0, 0, TILE, 1); g.globalAlpha = 1;
    // 底部阴影
    g.fillStyle = '#000'; g.globalAlpha = 0.35; g.fillRect(0, TILE - 2, TILE, 2); g.globalAlpha = 1;
    // 生态点缀
    if (v === 3) {
      if (bi === 0) { g.fillStyle = PAL.m1m; g.globalAlpha = .8; for (let i = 0; i < 10; i++) g.fillRect(Math.floor(rng.range(0, TILE)), Math.floor(rng.range(0, 5)), 2, 1); }
      if (bi === 1) { g.fillStyle = '#ff7a2b'; g.globalAlpha = .5; g.fillRect(3, 9, 2, 1); g.fillRect(9, 3, 3, 1); }
      if (bi === 2) { g.fillStyle = PAL.m3a; g.globalAlpha = .45; g.fillRect(5, 2, 1, 5); g.fillRect(10, 8, 1, 4); }
      g.globalAlpha = 1;
    }
    out.wallFace.push(c);
  }

  // 危险地形：4 帧动画
  for (let f = 0; f < 4; f++) {
    const c = makeCanvas(TILE, TILE); const g = c.getContext('2d');
    const H = B.hazard;
    g.fillStyle = H.a; g.fillRect(0, 0, TILE, TILE);
    const r2 = new RNG(99 + bi * 31);
    for (let i = 0; i < 22; i++) {
      const x = (Math.floor(r2.range(0, TILE)) + f * (i % 3)) % TILE;
      const y = (Math.floor(r2.range(0, TILE)) + f) % TILE;
      g.fillStyle = r2.chance(0.55) ? H.b : H.glow;
      g.globalAlpha = 0.4 + r2.next() * 0.5;
      g.fillRect(x, y, r2.chance(.4) ? 2 : 1, 1);
    }
    g.globalAlpha = 1;
    out.hazard.push(c);
  }
  return out;
}

function getTS(bi) {
  if (!TS[bi]) TS[bi] = buildTileset(bi);
  return TS[bi];
}

/* ---------- 把房间烘焙成一张位图 ---------- */
function bakeRoom(room, bi) {
  const ts = getTS(bi), B = BIOMES[bi];
  const W = room.w * TILE, H = room.h * TILE;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rng = new RNG(room.seed);
  g.fillStyle = '#05060c'; g.fillRect(0, 0, W, H);

  const at = (x, y) => (x < 0 || y < 0 || x >= room.w || y >= room.h) ? T_WALL : room.grid[y * room.w + x];

  for (let y = 0; y < room.h; y++) {
    for (let x = 0; x < room.w; x++) {
      const t = at(x, y), px = x * TILE, py = y * TILE;
      if (t === T_VOID) continue;
      if (t === T_WALL) {
        const below = at(x, y + 1);
        if (below === T_FLOOR || below === T_HAZARD || below === T_DOOR) {
          g.drawImage(ts.wallFace[(x * 7 + y * 3) % 4], px, py);
        } else {
          g.drawImage(ts.wallTop[(x * 5 + y * 11) % 4], px, py);
        }
        // 顶盖：上方无墙时补一条亮边，让残垣呈现体块感
        if (at(x, y - 1) !== T_WALL) {
          g.fillStyle = shade(B.wall[2], .18); g.globalAlpha = .95;
          g.fillRect(px, py, TILE, 3);
          g.fillStyle = shade(B.wall[2], .45); g.globalAlpha = .8;
          g.fillRect(px, py, TILE, 1);
          g.globalAlpha = 1;
        }
        continue;
      }
      // 地板
      g.drawImage(ts.floor[(x * 13 + y * 7 + (rng.next() * 3 | 0)) % 8], px, py);
      if (t === T_HAZARD) { /* 危险地形逐帧绘制，此处留底 */ }
    }
  }
  // 墙脚投影（地板上贴一层）
  g.globalAlpha = 0.42; g.fillStyle = '#000';
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
    if (at(x, y) !== T_WALL) continue;
    if (at(x, y + 1) === T_FLOOR || at(x, y + 1) === T_HAZARD) {
      g.fillRect(x * TILE, (y + 1) * TILE, TILE, 4);
    }
  }
  g.globalAlpha = 0.22;
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
    if (at(x, y) !== T_WALL) continue;
    if (at(x + 1, y) === T_FLOOR) g.fillRect((x + 1) * TILE, y * TILE, 3, TILE);
    if (at(x - 1, y) === T_FLOOR) g.fillRect(x * TILE - 3, y * TILE, 3, TILE);
  }
  g.globalAlpha = 1;

  // 地面细节：裂缝、碎石
  const d = new RNG(room.seed ^ 0x5bf03);
  for (let i = 0; i < room.w * room.h * 0.12; i++) {
    const x = d.int(1, room.w - 2), y = d.int(1, room.h - 2);
    if (at(x, y) !== T_FLOOR) continue;
    g.globalAlpha = 0.35 + d.next() * 0.3;
    g.fillStyle = d.chance(.5) ? shade(B.floor[0], -0.4) : shade(B.floor[2], 0.15);
    const px = x * TILE + d.int(0, 12), py = y * TILE + d.int(0, 12);
    g.fillRect(px, py, d.int(1, 3), 1);
  }
  g.globalAlpha = 1;
  return c;
}
