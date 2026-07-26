/* =========================================================
   烬芯回廊 EMBERCORE — 80 主循环 / 渲染 / 流程
   ========================================================= */

const Game = {
  canvas: null, ctx: null, fx: null, fxc: null, scale: 3,

  init() {
    buildArt();
    this.canvas = document.getElementById('game');
    this.canvas.width = VIEW_W; this.canvas.height = VIEW_H;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.fx = document.getElementById('fxlayer');
    this.fxc = this.fx.getContext('2d');
    this.light = makeCanvas(VIEW_W, VIEW_H);
    this.lightc = this.light.getContext('2d');
    this.glow = makeCanvas(VIEW_W >> 1, VIEW_H >> 1);
    this.glowc = this.glow.getContext('2d');
    Input.init(this.canvas);
    UI.init();
    addEventListener('keydown', e => {
      UI.keydown(e);
      if (e.code === 'Escape' && G && G.state === 'play' && !UI.modalOpen) G.togglePause();
      if (e.code === 'KeyM') { Audio2.enabled = !Audio2.enabled; UI.toast(Audio2.enabled ? '音效开启' : '音效关闭'); }
    });
    addEventListener('resize', () => this.resize());
    this.resize();
    G = makeGame();
    G.setState('title');
    let last = performance.now();
    const loop = now => {
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      G.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  resize() {
    const w = innerWidth, h = innerHeight;
    const s = Math.max(1, Math.min(Math.floor(w / VIEW_W), Math.floor(h / VIEW_H)));
    this.scale = s;
    const cw = VIEW_W * s, ch = VIEW_H * s;
    this.canvas.style.width = cw + 'px'; this.canvas.style.height = ch + 'px';
    this.fx.width = cw; this.fx.height = ch;
    this.fx.style.width = cw + 'px'; this.fx.style.height = ch + 'px';
    document.getElementById('stage').style.width = cw + 'px';
    document.getElementById('stage').style.height = ch + 'px';
  }
};

/* =========================================================
   游戏状态对象
   ========================================================= */
function makeGame() {
  const g = {
    state: 'title', paused: false,
    player: null, room: null, floor: null, biome: 0, floorIdx: 0, loop: 0,
    depthTotal: 0, roomsCleared: 0, totalCleared: 0, kills: 0, runTime: 0,
    enemies: [], projectiles: [], particles: [], areas: [], pickups: [],
    rings: [], texts: [], slashes: [], bolts: [], beams: [], afterimages: [],
    telegraphs: [], minions: [], spikes: [], interacts: [],
    boss: null, cam: { x: 0, y: 0 }, shake: 0, hitstop: 0, slowmo: 0,
    hurtFlash: 0, banner: null, closingRing: null,
    doorLock: false, transition: 0, transDir: null, transRoom: null,
    seed: 0, rng: null, tHazard: 0, victory: false,

    setState(s) {
      this.state = s;
      const t = document.getElementById('title');
      const dead = document.getElementById('deadscreen');
      t.style.display = s === 'title' ? 'flex' : 'none';
      document.getElementById('hud').style.display = (s === 'play') ? 'block' : 'none';
      document.getElementById('minimap').style.display = (s === 'play') ? 'block' : 'none';
      if (s === 'dead') { Audio2.sfx('lose'); showDeathScreen(false); }
      if (s === 'win') { showDeathScreen(true); }
    },
    togglePause() {
      this.paused = !this.paused;
      document.getElementById('pausescreen').style.display = this.paused ? 'flex' : 'none';
      if (this.paused) buildPauseInfo();
    },
    frame(dt) { gameFrame(this, dt); },
    onBossDefeated() { onBossDefeated(this); }
  };
  return g;
}

/* =========================================================
   开局 / 关卡流程
   ========================================================= */
function startRun(weaponId, coreId, carry) {
  Audio2.init(); Audio2.resume();
  const g = makeGame();
  G = g;
  g.seed = (Math.random() * 1e9) | 0;
  g.rng = new RNG(g.seed);
  RND = new RNG(g.seed ^ 0x9e37);
  g.loop = carry ? carry.loop : 0;
  g.player = new Player();
  g.player.weapon = WEAPONS.find(w => w.id === weaponId) || WEAPONS[0];
  g.player.cores[0] = coreId;
  g.player.coreLvl[coreId] = 1;
  if (carry) {
    g.player.relics = carry.relics;
    g.player.cores = carry.cores;
    g.player.coreLvl = carry.coreLvl;
    g.player.gold = carry.gold;
  }
  g.player.recalc();
  g.player.hp = g.player.maxHp;
  g.setState('play');
  enterFloor(0);
  UI.banner('第一关 · ' + BIOMES[0].name, BIOMES[0].en);
}

function enterFloor(idx) {
  const g = G;
  g.floorIdx = idx;
  g.biome = idx % 3;
  g.depthTotal = idx + g.loop * 3;
  g.floor = generateFloor(g.biome, idx, g.rng);
  g.roomsCleared = 0;
  Audio2.setBiome(g.biome);
  enterRoom(g.floor.start, null);
}

function enterRoom(room, fromDir) {
  const g = G;
  g.room = room;
  g.enemies = []; g.projectiles = []; g.areas = []; g.pickups = [];
  g.particles = []; g.rings = []; g.slashes = []; g.bolts = []; g.beams = [];
  g.telegraphs = []; g.spikes = []; g.interacts = []; g.boss = null;
  g.pendingWave = null; g.minions = [];
  g.closingRing = null;
  room.seen = true; room.visited = true;
  for (const d in room.links) room.links[d].seen = true;
  if (!room.baked) room.baked = bakeRoom(room, g.biome);

  // 玩家入场位置
  const P = g.player;
  if (fromDir) {
    const d = OPP[fromDir];
    const dd = room.doors[d];
    const off = { N: [0, 26], S: [0, -26], W: [26, 0], E: [-26, 0] }[d];
    P.x = dd.x * TILE + 8 + off[0]; P.y = dd.y * TILE + 8 + off[1];
  } else {
    P.x = room.spawn ? room.spawn.x : (room.w >> 1) * TILE;
    P.y = room.spawn ? room.spawn.y : (room.h >> 1) * TILE;
  }
  P.vx = P.vy = 0;
  g.cam.x = clamp(P.x - VIEW_W / 2, 0, Math.max(0, room.w * TILE - VIEW_W));
  g.cam.y = clamp(P.y - VIEW_H / 2, 0, Math.max(0, room.h * TILE - VIEW_H));

  const rng = new RNG(room.seed ^ 0x1234 ^ (g.loop * 7717));

  if (room.type === 'boss') {
    if (!room.cleared) {
      g.doorLock = true;
      spawnBoss(g.biome, room);
      UI.banner(BOSSES[g.biome].name, BOSSES[g.biome].en);
      G.banner = null;
    } else {
      makePortal(room);
    }
  } else if (room.type === 'combat' || room.type === 'elite') {
    if (!room.cleared) {
      g.doorLock = true;
      const isElite = room.type === 'elite';
      const total = (isElite ? 4 : 5) + rng.int(0, 2) + Math.floor(g.depthTotal * .9);
      const first = Math.min(total, isElite ? 4 : 5);
      const table = SPAWN_TABLE[g.biome];
      for (let i = 0; i < first; i++) {
        const pick = rng.weighted(table);
        const spot = findFloorSpot(room, rng, P, 120);
        const e = spawnEnemy(pick.k, spot.x, spot.y);
        if (isElite && i < 1 + Math.floor(g.depthTotal / 3)) makeElite(e);
      }
      // 增援波：首波打掉一半后登场，改善节奏
      g.pendingWave = [];
      for (let i = first; i < total; i++) g.pendingWave.push(rng.weighted(table).k);
      g.waveTrigger = Math.ceil(first / 2);
      if (isElite) UI.banner('精英房间', '击败全部敌人以获得奖励');
    } else g.doorLock = false;
  } else if (room.type === 'treasure') {
    if (!room.looted) {
      const s = room.spawn;
      g.interacts.push({ x: s.x, y: s.y - 24, kind: 'chest', rarityBoost: 1.6, r: 14 });
    }
    g.doorLock = false;
  } else if (room.type === 'shop') {
    if (!room.shopStock) room.shopStock = rollShop(rng, 4);
    const cx = room.spawn.x, cy2 = room.spawn.y + 18;
    room.shopStock.forEach((it, i) => {
      if (it.sold) return;
      g.interacts.push({ x: cx + (i - 1.5) * 40, y: cy2, kind: 'shop', item: it, r: 13 });
    });
    g.interacts.push({ x: cx, y: cy2 - 44, kind: 'heal', price: 40, r: 13, used: room.healUsed });
    g.doorLock = false;
  } else if (room.type === 'shrine') {
    if (!room.used) {
      g.interacts.push({ x: room.spawn.x, y: room.spawn.y - 20, kind: 'shrine', r: 15 });
    }
    g.doorLock = false;
  } else {
    g.doorLock = false;
  }
  if (room.cleared || room.type === 'start' || room.type === 'shop' || room.type === 'treasure' || room.type === 'shrine')
    g.doorLock = false;
}

function makePortal(room) {
  const s = room.spawn || { x: (room.w >> 1) * TILE, y: (room.h >> 1) * TILE };
  G.interacts.push({ x: s.x, y: s.y + 26, kind: 'portal', r: 16 });
}

function onRoomCleared(g) {
  const room = g.room;
  if (room.cleared) return;
  room.cleared = true;
  g.doorLock = false;
  g.roomsCleared++; g.totalCleared++;
  Audio2.sfx('door');
  UI.toast('房间清空', BIOMES[g.biome].accent2);
  if (g.player.st.roomHeal) g.player.heal(g.player.st.roomHeal);
  const rng = new RNG((room.seed ^ 0x77) >>> 0);
  if (room.type === 'elite') {
    g.interacts.push({ x: g.player.x, y: g.player.y - 30, kind: 'chest', rarityBoost: 2.2, r: 14, auto: true });
  } else if (rng.chance(.34)) {
    g.interacts.push({ x: room.spawn.x, y: room.spawn.y, kind: 'chest', rarityBoost: 1, r: 14 });
  } else {
    for (let i = 0; i < 3; i++) g.pickups.push(mkPickup(g.player.x, g.player.y, 'coin', 8));
  }
}

function onBossDefeated(g) {
  g.room.cleared = true;
  g.doorLock = false;
  g.kills++;
  UI.banner('守关者已陨落', BOSSES[g.biome].en + ' DEFEATED');
  g.interacts.push({ x: g.boss.x, y: g.boss.y, kind: 'chest', rarityBoost: 3.4, r: 14 });
  makePortal(g.room);
}

/* ---------- 奖励生成 ---------- */
function rollRarity(rng, boost) {
  const list = Object.keys(RARITY).map(k => ({ k, w: RARITY[k].w * (k === 'common' ? 1 / (boost || 1) : (boost || 1)) }));
  return rng.weighted(list).k;
}
function rollRelic(rng, boost, owned) {
  for (let i = 0; i < 40; i++) {
    const r = rollRarity(rng, boost);
    const pool = RELICS.filter(x => x.r === r && !owned.includes(x.id));
    if (pool.length) return rng.pick(pool).id;
  }
  const pool = RELICS.filter(x => !owned.includes(x.id));
  return pool.length ? rng.pick(pool).id : RELICS[0].id;
}
function rollCore(rng, P) {
  const pool = CORES.slice();
  return rng.pick(pool).id;
}
function rollShop(rng, n) {
  const out = [];
  const P = G.player;
  for (let i = 0; i < n; i++) {
    if (i === 1) { out.push({ type: 'core', id: rollCore(rng, P), price: 90 + rng.int(0, 30) }); continue; }
    if (i === 3) { out.push({ type: 'weapon', id: rng.pick(WEAPONS).id, price: 110 + rng.int(0, 40) }); continue; }
    const rid = rollRelic(rng, 1.3, P.relics.concat(out.filter(o => o.type === 'relic').map(o => o.id)));
    out.push({ type: 'relic', id: rid, price: Math.round(RARITY[RELIC_BY_ID[rid].r].price * (1 + G.depthTotal * .15)) });
  }
  return out;
}

function cardForRelic(rid) {
  const r = RELIC_BY_ID[rid];
  return { name: r.name, color: RARITY[r.r].color, tag: '遗物 · ' + RARITY[r.r].name, desc: r.desc, icon: UI.relicIcon(rid, 40), kind: 'relic', id: rid };
}
function cardForCore(cid, P) {
  const c = CORE_BY_ID[cid];
  const owned = P.cores.includes(cid);
  return {
    name: c.name, color: ELEM[c.el].color, tag: `芯核 · ${ELEM[c.el].name} · CD ${c.cd}s`,
    desc: c.desc, extra: owned ? `<b style="color:${PAL.embH}">已装备 → 升级至 Lv${Math.min(3, (P.coreLvl[cid] || 1) + 1)}</b>` : `被动：${c.passive}`,
    icon: UI.coreIcon(cid, 40), kind: 'core', id: cid
  };
}
function cardForWeapon(wid) {
  const w = WEAPONS.find(x => x.id === wid);
  return {
    name: w.name, color: PAL.steelL, tag: `武器 · ${w.kind === 'ranged' ? '远程' : '近战'} · ${w.dmg}伤害/${w.rate}s`,
    desc: w.desc, icon: UI.iconCanvas('blade', PAL.steelL, PAL.steel, 40), kind: 'weapon', id: wid
  };
}

function giveReward(card) {
  const P = G.player;
  if (card.kind === 'relic') {
    P.relics.push(card.id); P.recalc();
    UI.toast('获得遗物：' + RELIC_BY_ID[card.id].name, RARITY[RELIC_BY_ID[card.id].r].color);
    Audio2.sfx('pickup');
  } else if (card.kind === 'weapon') {
    P.weapon = WEAPONS.find(w => w.id === card.id);
    UI.toast('装备武器：' + P.weapon.name, PAL.steelL);
    Audio2.sfx('pickup');
  } else if (card.kind === 'core') {
    equipCore(card.id);
  }
}

function equipCore(cid) {
  const P = G.player;
  if (P.cores.includes(cid)) {
    P.coreLvl[cid] = Math.min(3, (P.coreLvl[cid] || 1) + 1);
    UI.toast(`${CORE_BY_ID[cid].name} 提升至 Lv${P.coreLvl[cid]}`, PAL.embH);
    Audio2.sfx('pickup');
    P.recalc();
    return;
  }
  const empty = P.cores.findIndex((c, i) => i < P.slots && !c);
  if (empty >= 0) {
    P.cores[empty] = cid; P.coreLvl[cid] = P.coreLvl[cid] || 1; P.recalc();
    UI.toast('装配芯核：' + CORE_BY_ID[cid].name, ELEM[CORE_BY_ID[cid].el].color);
    Audio2.sfx('pickup');
    return;
  }
  // 需要替换
  const cards = [];
  for (let i = 0; i < P.slots; i++) {
    const old = CORE_BY_ID[P.cores[i]];
    cards.push({
      name: old.name, color: ELEM[old.el].color, tag: `插槽 ${i + 1} · Lv${P.coreLevel(P.cores[i])}`,
      desc: old.desc, extra: `<b>替换为：${CORE_BY_ID[cid].name}</b>`, icon: UI.coreIcon(P.cores[i], 40)
    });
  }
  UI.showCards(`装配 ${CORE_BY_ID[cid].name}`, '选择要替换的插槽', cards, i => {
    if (i < 0) return;
    P.cores[i] = cid; P.coreLvl[cid] = P.coreLvl[cid] || 1; P.recalc();
    UI.toast('装配芯核：' + CORE_BY_ID[cid].name, ELEM[CORE_BY_ID[cid].el].color);
  }, { skip: '放弃这枚芯核' });
}

function openChest(it) {
  const P = G.player;
  const rng = new RNG(((it.x * 31 + it.y * 17) ^ G.room.seed) >>> 0);
  const cards = [];
  const owned = P.relics.slice();
  const nCore = rng.chance(.4) ? 1 : (rng.chance(.25) ? 2 : 0);
  for (let i = 0; i < 3; i++) {
    if (i < nCore) cards.push(cardForCore(rollCore(rng, P), P));
    else { const rid = rollRelic(rng, it.rarityBoost, owned); owned.push(rid); cards.push(cardForRelic(rid)); }
  }
  it.used = true;
  if (G.room.type === 'treasure') G.room.looted = true;
  Audio2.sfx('uiBig');
  UI.showCards('遗骸宝匣', '选择一件战利品', cards, i => { if (i >= 0) giveReward(cards[i]); });
}

function openShrine(it) {
  const P = G.player;
  const rng = new RNG(((G.room.seed * 13) ^ 0x5eed) >>> 0);
  const cards = [];
  const pool = CORES.filter(c => !P.cores.includes(c.id));
  rng.shuffle(pool);
  for (let i = 0; i < 3; i++) cards.push(cardForCore((pool[i] || CORES[i]).id, P));
  it.used = true; G.room.used = true;
  UI.showCards('芯核祭坛', '这里的芯核可自由取用 —— 但只能带走一枚', cards, i => { if (i >= 0) giveReward(cards[i]); }, { skip: '不取（保留当前配置）' });
}

function buyShop(it) {
  const P = G.player;
  const item = it.item;
  const price = Math.round(item.price * (1 - P.st.shopDisc));
  if (P.gold < price) { UI.toast('金币不足', '#ff6b7d'); Audio2.sfx('ui'); return; }
  P.gold -= price;
  item.sold = true; it.used = true;
  if (item.type === 'relic') giveReward(cardForRelic(item.id));
  else if (item.type === 'core') giveReward(cardForCore(item.id, P));
  else giveReward(cardForWeapon(item.id));
}

/* =========================================================
   帧更新
   ========================================================= */
function gameFrame(g, dt) {
  const ctx = Game.ctx;
  if (g.state === 'title') { renderTitle(); Input.endFrame(); return; }
  if (g.paused || UI.modalOpen) { renderWorld(0); renderFloatText(0); Input.endFrame(); return; }
  if (g.state === 'dead' || g.state === 'win') { renderWorld(dt * .3); renderFloatText(dt); Input.endFrame(); return; }

  g.runTime += dt;
  // 时停 / 慢动作
  let sim = dt;
  if (g.hitstop > 0) { g.hitstop -= dt; sim = 0; }
  if (g.slowmo > 0) { g.slowmo -= dt; sim *= .45; }

  const P = g.player, room = g.room;

  if (sim > 0) {
    P.update(sim, room);
    updateChannel(P, sim);
    for (const e of g.enemies) if (!e.dead) updateEnemy(e, sim, room);
    g.enemies = g.enemies.filter(e => !e.dead);
    if (g.boss) updateBoss(g.boss, sim, room);
    for (const m of g.minions) updateMinion(m, sim, room);
    g.minions = g.minions.filter(m => !m.dead);
    updateProjectiles(sim, room);
    updateAreas(sim);
    updatePickups(sim);
    for (const s of g.spikes) s.t -= sim;
    g.spikes = g.spikes.filter(s => s.t > 0);
  }
  updateParticles(dt);
  g.tHazard += dt;
  if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }

  // 增援波
  if (g.pendingWave && g.pendingWave.length && g.enemies.length <= g.waveTrigger) {
    const rw = new RNG((g.room.seed ^ 0xa17) >>> 0);
    for (const k of g.pendingWave) {
      const spot = findFloorSpot(g.room, rw, P, 100);
      spawnEnemy(k, spot.x, spot.y);
      ring(spot.x, spot.y, 2, 22, BIOMES[g.biome].accent2, .4, 2);
    }
    g.pendingWave = null;
    UI.toast('增援出现！', '#ff9a3c');
    Audio2.sfx('door');
  }

  // 房间清空判定
  if (g.doorLock && !g.boss && g.enemies.length === 0 && g.state === 'play') onRoomCleared(g);

  // 交互
  handleInteract(g);

  // 换房
  if (!g.doorLock) checkDoors(g);

  // 相机
  const room2 = g.room;
  let tx = P.x - VIEW_W / 2 + Math.cos(P.aim) * 18;
  let ty = P.y - VIEW_H / 2 + Math.sin(P.aim) * 12;
  const maxX = Math.max(0, room2.w * TILE - VIEW_W), maxY = Math.max(0, room2.h * TILE - VIEW_H);
  tx = clamp(tx, 0, maxX); ty = clamp(ty, 0, maxY);
  if (room2.w * TILE < VIEW_W) tx = (room2.w * TILE - VIEW_W) / 2;
  if (room2.h * TILE < VIEW_H) ty = (room2.h * TILE - VIEW_H) / 2;
  g.cam.x = lerp(g.cam.x, tx, 1 - Math.pow(.0001, dt));
  g.cam.y = lerp(g.cam.y, ty, 1 - Math.pow(.0001, dt));

  g.shake *= Math.pow(.02, dt);
  g.hurtFlash = Math.max(0, g.hurtFlash - dt * 2.5);

  // 音乐强度
  const intensity = clamp((g.enemies.length * .12) + (g.boss ? .9 : 0), 0, 1);
  Audio2.musicTick(dt, intensity);

  renderWorld(dt);
  renderFloatText(dt);
  UI.updateHud(P, g);
  UI.setBossBar(g.boss);
  UI.drawMinimap(g);
  Input.endFrame();
}

function handleInteract(g) {
  const P = g.player;
  let near = null, bd = 1e9;
  for (const it of g.interacts) {
    if (it.used) continue;
    const d = dist(P.x, P.y, it.x, it.y);
    if (d < (it.r + 12) && d < bd) { bd = d; near = it; }
  }
  if (!near) { UI.prompt(null); return; }
  let label = '';
  if (near.kind === 'chest') label = `<b>F</b> 开启宝匣`;
  else if (near.kind === 'portal') label = `<b>F</b> 进入传送门`;
  else if (near.kind === 'shrine') label = `<b>F</b> 使用芯核祭坛`;
  else if (near.kind === 'heal') label = `<b>F</b> 治疗（${near.price} 金币）`;
  else if (near.kind === 'shop') {
    const it = near.item;
    const nm = it.type === 'relic' ? RELIC_BY_ID[it.id].name : (it.type === 'core' ? CORE_BY_ID[it.id].name : WEAPONS.find(w => w.id === it.id).name);
    const price = Math.round(it.price * (1 - P.st.shopDisc));
    label = `<b>F</b> 购买 <i>${nm}</i> — ${price} 金币`;
  }
  UI.prompt(label);
  if (Input.hit('KeyF')) {
    if (near.kind === 'chest') openChest(near);
    else if (near.kind === 'shrine') openShrine(near);
    else if (near.kind === 'shop') buyShop(near);
    else if (near.kind === 'heal') {
      if (P.gold >= near.price) { P.gold -= near.price; P.heal(P.maxHp * .45); near.used = true; g.room.healUsed = true; Audio2.sfx('heal'); }
      else UI.toast('金币不足', '#ff6b7d');
    }
    else if (near.kind === 'portal') {
      near.used = true;
      if (g.floorIdx >= 2) {
        g.victory = true;
        g.setState('win');
      } else {
        Audio2.sfx('door');
        UI.banner(`第 ${g.floorIdx + 2} 关 · ${BIOMES[(g.floorIdx + 1) % 3].name}`, BIOMES[(g.floorIdx + 1) % 3].en);
        enterFloor(g.floorIdx + 1);
      }
    }
    UI.prompt(null);
  }
}

function checkDoors(g) {
  const P = g.player, room = g.room;
  for (const d in room.doors) {
    const dd = room.doors[d];
    const dx = dd.x * TILE + 8, dy = dd.y * TILE + 8;
    if (dist(P.x, P.y, dx, dy) < 13) {
      const next = room.links[d];
      if (!next) continue;
      Audio2.sfx('door');
      enterRoom(next, d);
      return;
    }
  }
}

/* =========================================================
   渲染
   ========================================================= */
function drawSpr(ctx, c, x, y, o = {}) {
  if (!c) return;
  const flip = o.flip, sc = o.scale || 1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (o.rot) ctx.rotate(o.rot);
  if (flip) ctx.scale(-1, 1);
  if (sc !== 1) ctx.scale(sc, sc);
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.drawImage(c, -c.ax, -c.ay);
  ctx.restore();
}
function shadowEllipse(ctx, x, y, w, h, a = .35) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fill(); ctx.restore();
}

function renderWorld(dt) {
  const g = G, ctx = Game.ctx, room = g.room;
  const B = BIOMES[g.biome];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05060c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!room) return;

  const sh = g.shake;
  const ox = -Math.round(g.cam.x + (Math.random() - .5) * sh);
  const oy = -Math.round(g.cam.y + (Math.random() - .5) * sh);
  ctx.save();
  ctx.translate(ox, oy);

  // 地形
  ctx.drawImage(room.baked, 0, 0);

  // 危险地形动画
  const ts = getTS(g.biome);
  const frame = (g.tHazard * 6 | 0) % 4;
  const x0 = Math.max(0, (g.cam.x / TILE | 0) - 1), x1 = Math.min(room.w, x0 + 32);
  const y0 = Math.max(0, (g.cam.y / TILE | 0) - 1), y1 = Math.min(room.h, y0 + 20);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (room.grid[y * room.w + x] !== T_HAZARD) continue;
    ctx.drawImage(ts.hazard[frame], x * TILE, y * TILE);
  }

  // 门
  for (const d in room.doors) {
    const dd = room.doors[d];
    const dx = dd.x * TILE, dy = dd.y * TILE;
    ctx.save();
    if (g.doorLock) {
      ctx.fillStyle = '#1a1020';
      ctx.fillRect(dx - 2, dy - 2, TILE + 4, TILE + 4);
      ctx.strokeStyle = PAL.blood; ctx.globalAlpha = .55 + Math.sin(g.runTime * 5) * .2;
      ctx.lineWidth = 2; ctx.strokeRect(dx - 1, dy - 1, TILE + 2, TILE + 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PAL.blood;
      for (let i = 0; i < 3; i++) ctx.fillRect(dx + 2 + i * 5, dy + 6, 3, 4);
    } else {
      ctx.globalAlpha = .5 + Math.sin(g.runTime * 3 + dd.x) * .15;
      ctx.fillStyle = B.accent;
      ctx.fillRect(dx + 2, dy + 2, TILE - 4, TILE - 4);
      ctx.globalAlpha = 1;
      ctx.fillStyle = shade(B.accent2, .3);
      ctx.fillRect(dx + 5, dy + 5, TILE - 10, TILE - 10);
    }
    ctx.restore();
  }

  // 区域效果（地面层）
  for (const a of g.areas) {
    ctx.save();
    const lf = clamp(a.life / a.max, 0, 1);
    if (a.kind === 'wall') {
      ctx.globalAlpha = .85 * clamp(lf * 3, 0, 1);
      ctx.fillStyle = PAL.frost;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.fill();
      ctx.fillStyle = PAL.frostL; ctx.globalAlpha *= .6;
      ctx.beginPath(); ctx.arc(a.x, a.y - 2, a.r * .6, 0, TAU); ctx.fill();
    } else {
      const base = (a.kind === 'time' ? .20 : .34) * clamp(lf * 3, 0, 1);
      const gr = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.r);
      const [cr, cg2, cb] = hex2rgb(a.col);
      gr.addColorStop(0, `rgba(${cr},${cg2},${cb},${base})`);
      gr.addColorStop(.62, `rgba(${cr},${cg2},${cb},${base * .72})`);
      gr.addColorStop(1, `rgba(${cr},${cg2},${cb},0)`);
      ctx.globalAlpha = 1; ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.fill();
      // 边缘噪点，避免「纯色圆盘」感
      ctx.globalAlpha = base * 1.5; ctx.fillStyle = a.col;
      const seed = (a.x * 7 + a.y * 13) | 0;
      for (let i = 0; i < 22; i++) {
        const an = (i * 2.399 + seed) % TAU;
        const rr = a.r * (.55 + ((i * 37 + seed) % 45) / 100);
        ctx.fillRect((a.x + Math.cos(an) * rr) | 0, (a.y + Math.sin(an) * rr * .92) | 0, 2, 2);
      }
      ctx.globalAlpha = base * 2.1; ctx.strokeStyle = a.col; ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // 预警圈
  for (const t of g.telegraphs) {
    const k = 1 - t.t / t.max;
    ctx.save();
    ctx.globalAlpha = .28 + k * .3;
    ctx.fillStyle = t.col;
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r * k, 0, TAU); ctx.fill();
    ctx.globalAlpha = .85; ctx.strokeStyle = t.col; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // 收缩安全圈
  if (g.closingRing) {
    ctx.save();
    ctx.strokeStyle = PAL.frostL; ctx.lineWidth = 2;
    ctx.globalAlpha = .8;
    ctx.beginPath(); ctx.arc(g.closingRing.x, g.closingRing.y, g.closingRing.r, 0, TAU); ctx.stroke();
    ctx.globalAlpha = .12; ctx.fillStyle = PAL.frost;
    ctx.beginPath();
    ctx.rect(0, 0, room.w * TILE, room.h * TILE);
    ctx.arc(g.closingRing.x, g.closingRing.y, g.closingRing.r, 0, TAU, true);
    ctx.fill();
    ctx.restore();
  }

  // 深度排序绘制
  const drawList = [];
  for (const p of room.props) drawList.push({ y: p.y, kind: 'prop', o: p });
  for (const it of g.interacts) if (!it.used) drawList.push({ y: it.y, kind: 'inter', o: it });
  for (const e of g.enemies) if (!e.dead) drawList.push({ y: e.y, kind: 'enemy', o: e });
  for (const m of g.minions) drawList.push({ y: m.y, kind: 'minion', o: m });
  for (const pk of g.pickups) drawList.push({ y: pk.y, kind: 'pickup', o: pk });
  for (const s of g.spikes) drawList.push({ y: s.y, kind: 'spike', o: s });
  if (g.boss) drawList.push({ y: g.boss.y, kind: 'boss', o: g.boss });
  drawList.push({ y: g.player.y, kind: 'player', o: g.player });
  drawList.sort((a, b) => a.y - b.y);

  for (const d of drawList) {
    switch (d.kind) {
      case 'prop': drawProp(ctx, d.o); break;
      case 'inter': drawInteract(ctx, d.o); break;
      case 'enemy': drawEnemy(ctx, d.o); break;
      case 'boss': drawBoss(ctx, d.o); break;
      case 'minion': drawMinion(ctx, d.o); break;
      case 'pickup': drawPickup(ctx, d.o); break;
      case 'player': drawPlayer(ctx, g.player); break;
      case 'spike': drawSpike(ctx, d.o); break;
    }
  }

  // 弹丸
  for (const p of g.projectiles) drawProj(ctx, p);
  // 斩击 / 雷弧 / 射线 / 环
  drawEffects(ctx);
  // 粒子
  for (const p of g.particles) {
    const a = p.fade ? clamp(p.life / p.max, 0, 1) : 1;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // 光照
  renderLighting(ox, oy);
  // 辉光
  renderBloom(ox, oy);

  // 受伤红闪
  if (g.hurtFlash > 0) {
    ctx.save();
    ctx.globalAlpha = g.hurtFlash * .35;
    ctx.fillStyle = '#c8324a'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
  // 暗角
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * .3, VIEW_W / 2, VIEW_H / 2, VIEW_H * .82);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 低血预警
  const P = g.player;
  if (P && P.hp / P.maxHp < .3 && g.state === 'play') {
    ctx.save();
    ctx.globalAlpha = .12 + Math.sin(g.runTime * 6) * .07;
    ctx.fillStyle = '#c8324a'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
}

function renderLighting(ox, oy) {
  const g = G, lc = Game.lightc, B = BIOMES[g.biome];
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = B.ambient;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'lighter';
  const addLight = (x, y, r, col, a = 1) => {
    const sx = x + ox, sy = y + oy;
    if (sx < -r || sy < -r || sx > VIEW_W + r || sy > VIEW_H + r) return;
    const gr = lc.createRadialGradient(sx, sy, 0, sx, sy, r);
    const [cr, cg, cb] = hex2rgb(col);
    gr.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    gr.addColorStop(.55, `rgba(${cr},${cg},${cb},${a * .42})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = gr;
    lc.fillRect(sx - r, sy - r, r * 2, r * 2);
  };
  const P = g.player;
  addLight(P.x, P.y - 4, 128, B.light, 1.0);
  addLight(P.x, P.y - 4, 44, '#ffe0b4', .55);
  for (const p of g.room.props) {
    if (p.kind === 'torch') addLight(p.x, p.y - 6, 76 + Math.sin(g.runTime * 8 + p.seed) * 6, PAL.emb, .95);
    if (p.kind === 'crystal') addLight(p.x, p.y - 4, 44, PAL.frostL, .55);
    if (p.kind === 'mushroom') addLight(p.x, p.y - 3, 30, PAL.m1s, .5);
  }
  for (const a of g.areas) addLight(a.x, a.y, a.r * 1.2, a.col, .55);
  for (const pr of g.projectiles) addLight(pr.x, pr.y, 15 + pr.size * 1.5, pr.col, .34);
  for (const m of g.minions) addLight(m.x, m.y, 40, PAL.emb, .7);
  for (const t of g.telegraphs) addLight(t.x, t.y, t.r * 1.1, t.col, .35);
  for (const r of g.rings) addLight(r.x, r.y, r.r1 * 1.1, r.col, .5 * (r.life / r.max));
  for (const it of g.interacts) if (!it.used) addLight(it.x, it.y - 6, 40, it.kind === 'portal' ? PAL.void_ : PAL.gold, .6);
  // 危险地形辉光
  const x0 = Math.max(0, (g.cam.x / TILE | 0)), x1 = Math.min(g.room.w, x0 + 31);
  const y0 = Math.max(0, (g.cam.y / TILE | 0)), y1 = Math.min(g.room.h, y0 + 19);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++)
    if (g.room.grid[y * g.room.w + x] === T_HAZARD) addLight(x * TILE + 8, y * TILE + 8, 26, B.hazard.glow, .45);
  if (g.boss && !g.boss.dead) addLight(g.boss.x, g.boss.y, 90, BIOMES[g.biome].accent2, .5);

  const ctx = Game.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(Game.light, 0, 0);
  ctx.restore();
}

function renderBloom(ox, oy) {
  const g = G, gc = Game.glowc;
  const W = Game.glow.width, H = Game.glow.height;
  gc.setTransform(1, 0, 0, 1, 0, 0);
  gc.clearRect(0, 0, W, H);
  gc.save();
  gc.scale(.5, .5);
  gc.translate(ox, oy);
  gc.globalCompositeOperation = 'lighter';
  for (const p of g.particles) {
    if (!p.glow) continue;
    gc.globalAlpha = clamp(p.life / p.max, 0, 1) * .45;
    gc.fillStyle = p.col;
    gc.fillRect(p.x - p.size * .6, p.y - p.size * .6, p.size * 1.5, p.size * 1.5);
  }
  for (const pr of g.projectiles) {
    gc.globalAlpha = .34; gc.fillStyle = pr.col;
    gc.beginPath(); gc.arc(pr.x, pr.y, pr.size * 1.25, 0, TAU); gc.fill();
  }
  for (const r of g.rings) {
    gc.globalAlpha = clamp(r.life / r.max, 0, 1) * .55;
    gc.strokeStyle = r.col; gc.lineWidth = r.width * 2;
    const k = 1 - r.life / r.max;
    gc.beginPath(); gc.arc(r.x, r.y, lerp(r.r, r.r1, k), 0, TAU); gc.stroke();
  }
  for (const b of g.bolts) {
    gc.globalAlpha = clamp(b.life / b.max, 0, 1) * .9;
    gc.strokeStyle = b.col; gc.lineWidth = (b.w || 2) * 2.4;
    gc.beginPath(); gc.moveTo(b.x1, b.y1); gc.lineTo(b.x2, b.y2); gc.stroke();
  }
  for (const b of g.beams) {
    gc.globalAlpha = clamp(b.life / b.max, 0, 1) * .8;
    gc.strokeStyle = b.col; gc.lineWidth = b.w * 2.2;
    gc.beginPath(); gc.moveTo(b.x, b.y);
    gc.lineTo(b.x + Math.cos(b.ang) * b.len, b.y + Math.sin(b.ang) * b.len); gc.stroke();
  }
  gc.restore();
  const ctx = Game.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = .40;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(Game.glow, 0, 0, VIEW_W, VIEW_H);
  ctx.imageSmoothingEnabled = false;
  ctx.restore();
}

/* ---------- 各类实体绘制 ---------- */
function drawProp(ctx, p) {
  const g = G;
  const art = ART[p.kind];
  if (!art) return;
  shadowEllipse(ctx, p.x, p.y + 1, art.width * .35, 2.5, .3);
  drawSpr(ctx, art, p.x, p.y);
  if (p.kind === 'torch') {
    const t = g.runTime * 9 + p.seed;
    for (let i = 0; i < 3; i++) {
      const fy = p.y - 8 - i * 3 + Math.sin(t + i) * .8;
      const fw = 3 - i * .6;
      ctx.fillStyle = i === 0 ? PAL.embH : (i === 1 ? PAL.emb : PAL.embD);
      ctx.globalAlpha = .9 - i * .2;
      ctx.fillRect(p.x - fw / 2 + Math.sin(t * 1.7 + i) * .6, fy, fw, 3);
    }
    ctx.globalAlpha = 1;
    if (Math.random() < .15) part(p.x, p.y - 12, { vx: RND.range(-6, 6), vy: -RND.range(10, 24), life: .7, col: PAL.emb, size: 1 });
  }
  if (p.kind === 'crystal' && Math.random() < .04)
    part(p.x, p.y - 6, { vx: RND.range(-4, 4), vy: -8, life: .9, col: PAL.frostL, size: 1 });
}

function drawInteract(ctx, it) {
  const g = G;
  const bob = Math.sin(g.runTime * 2.6 + it.x) * 1.5;
  if (it.kind === 'chest') {
    shadowEllipse(ctx, it.x, it.y + 1, 8, 3);
    drawSpr(ctx, ART.chest, it.x, it.y + bob * .3);
  } else if (it.kind === 'portal') {
    shadowEllipse(ctx, it.x, it.y + 1, 9, 3);
    ctx.save();
    ctx.globalAlpha = .5 + Math.sin(g.runTime * 4) * .2;
    ctx.strokeStyle = PAL.voidL; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const r = 10 + i * 5 + Math.sin(g.runTime * 3 + i) * 2;
      ctx.beginPath(); ctx.arc(it.x, it.y - 8, r, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    drawSpr(ctx, ART.portal, it.x, it.y - 2 + bob);
    if (Math.random() < .35) part(it.x + RND.range(-10, 10), it.y + RND.range(-4, 4), { vx: 0, vy: -26, life: .8, col: PAL.voidL, size: 2 });
  } else if (it.kind === 'shrine') {
    shadowEllipse(ctx, it.x, it.y + 1, 8, 3);
    drawSpr(ctx, ART.shrine, it.x, it.y + bob * .4);
    if (Math.random() < .25) part(it.x + RND.range(-6, 6), it.y - 10, { vx: 0, vy: -18, life: .9, col: PAL.voidL, size: 1 });
  } else if (it.kind === 'heal') {
    shadowEllipse(ctx, it.x, it.y + 1, 7, 3);
    drawSpr(ctx, ART.anvil, it.x, it.y);
    drawSpr(ctx, ART.heartPk, it.x, it.y - 12 + bob);
  } else if (it.kind === 'shop') {
    shadowEllipse(ctx, it.x, it.y + 1, 8, 3);
    drawSpr(ctx, ART.pillar, it.x, it.y);
    const item = it.item;
    let icon;
    if (item.type === 'relic') icon = UI.iconCanvas ? null : null;
    // 用画布图标（缓存于 ART）
    const key = 'shopicon_' + item.type + item.id;
    if (!ART[key]) {
      if (item.type === 'relic') { const r = RELIC_BY_ID[item.id]; ART[key] = makeIcon(r.icon, r.c, shade(r.c, .45)); }
      else if (item.type === 'core') { const c = CORE_BY_ID[item.id]; ART[key] = makeIcon(c.icon, ELEM[c.el].color, ELEM[c.el].icon); }
      else ART[key] = makeIcon('blade', PAL.steelL, PAL.steel);
      ART[key].ax = ART[key].width / 2; ART[key].ay = ART[key].height / 2;
    }
    drawSpr(ctx, ART[key], it.x, it.y - 18 + bob);
  }
}

function drawPickup(ctx, p) {
  const bob = Math.sin(p.t * 6) * 1.4;
  if (p.kind === 'coin') drawSpr(ctx, ART.coin, p.x, p.y + bob);
  else drawSpr(ctx, ART.heartPk, p.x, p.y + bob);
}

function drawSpike(ctx, s) {
  const k = 1 - s.t / s.max;
  const h = 14 * Math.sin(Math.min(1, k * 2) * Math.PI / 2);
  ctx.save();
  ctx.fillStyle = PAL.m1l;
  ctx.beginPath();
  ctx.moveTo(s.x - 5, s.y); ctx.lineTo(s.x, s.y - h); ctx.lineTo(s.x + 5, s.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.m1s;
  ctx.beginPath();
  ctx.moveTo(s.x - 2, s.y); ctx.lineTo(s.x, s.y - h); ctx.lineTo(s.x + 1, s.y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawStatusIcons(ctx, e) {
  if (!e.statuses) return;
  let i = 0;
  for (const k in e.statuses) {
    ctx.fillStyle = STATUS[k].color;
    ctx.globalAlpha = .9;
    ctx.fillRect(e.x - 6 + i * 5, e.y - e.r * 2 - 12, 3, 3);
    i++;
  }
  ctx.globalAlpha = 1;
}

function drawEnemy(ctx, e) {
  const art = e.art;
  const sc = e.scale || 1;
  const bob = Math.sin(e.anim * 7) * (e.def.ai === 'orbiter' || e.fly ? 2.2 : .8);
  shadowEllipse(ctx, e.x, e.y + 1, e.r * 1.1 * sc, e.r * .38 * sc, .34);
  if (e.spawnT > 0) {
    ctx.save();
    ctx.globalAlpha = .6;
    ctx.strokeStyle = BIOMES[G.biome].accent2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(e.x, e.y - 6, 14 * (e.spawnT / .45), 0, TAU); ctx.stroke();
    ctx.restore();
    return;
  }
  let squash = 1, stretch = 1;
  if (e.state === 'wind') { squash = 1.12; stretch = .9; }
  if (e.state === 'charge') { squash = .9; stretch = 1.14; }
  const yoff = (e.fly ? -6 : 0) + bob;
  ctx.save();
  ctx.translate(e.x, e.y + yoff);
  ctx.scale((e.face < 0 ? -1 : 1) * stretch * sc, squash * sc);
  const img = (e.flash > 0) ? getWhite(art) : art;
  ctx.drawImage(img, -art.ax, -art.ay);
  ctx.restore();
  if (e.elite) {
    ctx.save(); ctx.globalAlpha = .8; ctx.fillStyle = PAL.voidL;
    ctx.fillRect(e.x - 5, e.y - art.height * sc - 4, 2, 2);
    ctx.fillRect(e.x - 1, e.y - art.height * sc - 6, 2, 3);
    ctx.fillRect(e.x + 3, e.y - art.height * sc - 4, 2, 2);
    ctx.restore();
  }
  // 血条
  if (e.hp < e.maxHp) {
    const w = Math.max(12, e.r * 2.2);
    const f = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = '#000'; ctx.globalAlpha = .55;
    ctx.fillRect(e.x - w / 2 - 1, e.y - art.height * sc - 3, w + 2, 3);
    ctx.globalAlpha = 1;
    ctx.fillStyle = e.elite ? PAL.void_ : '#e8455c';
    ctx.fillRect(e.x - w / 2, e.y - art.height * sc - 2, w * f, 1);
  }
  drawStatusIcons(ctx, e);
  if (e.state === 'fuse') {
    ctx.globalAlpha = .5 + Math.sin(e.t * 30) * .5;
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x - 1, e.y - e.r * 2 - 6, 2, 2);
    ctx.globalAlpha = 1;
  }
}

function drawMinion(ctx, m) {
  const bob = Math.sin(m.anim * 8) * 2;
  shadowEllipse(ctx, m.x, m.y + 4, 4, 1.6, .25);
  ctx.save();
  ctx.globalAlpha = clamp(m.life, 0, 1);
  ctx.fillStyle = PAL.embD;
  ctx.beginPath(); ctx.arc(m.x, m.y + bob, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.emb;
  ctx.beginPath(); ctx.arc(m.x, m.y + bob - 1, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.embH;
  ctx.fillRect(m.x - 2, m.y + bob - 2, 1, 1); ctx.fillRect(m.x + 1, m.y + bob - 2, 1, 1);
  ctx.restore();
}

function drawProj(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.shape === 'disc') {
    ctx.rotate(p.rot);
    ctx.fillStyle = PAL.steelD;
    ctx.fillRect(-p.size, -1.5, p.size * 2, 3);
    ctx.fillRect(-1.5, -p.size, 3, p.size * 2);
    ctx.fillStyle = PAL.steelL;
    ctx.fillRect(-p.size + 1, -1, p.size * 2 - 2, 1);
  } else if (p.shape === 'blade' || p.shape === 'lance') {
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.moveTo(p.size * 2, 0); ctx.lineTo(-p.size, -p.size * .7); ctx.lineTo(-p.size, p.size * .7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.globalAlpha = .55;
    ctx.fillRect(-p.size * .5, -.5, p.size * 1.6, 1);
  } else {
    ctx.fillStyle = p.friendly ? 'rgba(10,12,20,.85)' : 'rgba(30,6,10,.9)';
    ctx.beginPath(); ctx.arc(0, 0, p.size + 1.2, 0, TAU); ctx.fill();
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.globalAlpha = .6;
    ctx.beginPath(); ctx.arc(-p.size * .28, -p.size * .28, p.size * .38, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawEffects(ctx) {
  const g = G;
  for (const s of g.slashes) {
    const k = 1 - s.life / s.max;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.globalAlpha = (1 - k) * .95;
    ctx.strokeStyle = s.col;
    ctx.lineWidth = 3.2 * (1 - k * .5);
    ctx.beginPath();
    const a0 = -s.arc / 2 + s.arc * k * .55, a1 = a0 + s.arc * .62;
    ctx.arc(0, 0, s.range * (.72 + k * .34), a0, a1);
    ctx.stroke();
    ctx.globalAlpha *= .6; ctx.lineWidth = 1; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, s.range * (.72 + k * .34), a0, a1); ctx.stroke();
    ctx.restore();
  }
  for (const r of g.rings) {
    const k = 1 - r.life / r.max;
    ctx.save();
    ctx.globalAlpha = (1 - k) * .9;
    ctx.strokeStyle = r.col; ctx.lineWidth = r.width * (1 - k * .6);
    ctx.beginPath(); ctx.arc(r.x, r.y, lerp(r.r, r.r1, k), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  for (const b of g.bolts) {
    ctx.save();
    ctx.globalAlpha = clamp(b.life / b.max, 0, 1);
    ctx.strokeStyle = b.col; ctx.lineWidth = b.w || 2;
    ctx.beginPath();
    const segs = 6;
    ctx.moveTo(b.x1, b.y1);
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      ctx.lineTo(lerp(b.x1, b.x2, t) + RND.range(-4, 4), lerp(b.y1, b.y2, t) + RND.range(-4, 4));
    }
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.restore();
  }
  for (const b of g.beams) {
    const k = clamp(b.life / b.max, 0, 1);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.strokeStyle = b.col; ctx.lineWidth = b.w * k;
    ctx.beginPath(); ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(b.ang) * b.len, b.y + Math.sin(b.ang) * b.len);
    ctx.stroke();
    ctx.globalAlpha = k * .7; ctx.strokeStyle = '#fff'; ctx.lineWidth = b.w * k * .4;
    ctx.beginPath(); ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(b.ang) * b.len, b.y + Math.sin(b.ang) * b.len);
    ctx.stroke();
    ctx.restore();
  }
  for (const a of g.afterimages) {
    ctx.save();
    ctx.globalAlpha = clamp(a.life / a.max, 0, 1) * .5;
    ctx.translate(a.x, a.y);
    ctx.scale(a.face < 0 ? -1 : 1, 1);
    ctx.drawImage(getWhite(ART.pBodyS), -ART.pBodyS.ax, -ART.pBodyS.ay - 4);
    ctx.restore();
  }
}

/* ---------- 玩家绘制（部件动画） ---------- */
function drawPlayer(ctx, P) {
  const g = G;
  if (P.dead) return;
  const sideness = Math.abs(Math.cos(P.aim));
  const up = Math.sin(P.aim) < -0.35 && sideness < .78;
  const bob = Math.sin(P.walkT) * 1.1;
  const moving = Math.hypot(P.vx, P.vy) > 12;
  shadowEllipse(ctx, P.x, P.y + 1, 6.5, 2.6, .38);

  if (P.invuln > 0 && Math.floor(g.runTime * 24) % 2 === 0 && P.flash > 0) { }
  ctx.save();
  ctx.translate(P.x, P.y);
  const flip = P.face < 0;
  ctx.scale(flip ? -1 : 1, 1);
  const wh = P.flash > 0;
  const put = (c, x, y, o) => {
    const img = wh ? getWhite(c) : c;
    ctx.save();
    ctx.translate(x, y);
    if (o && o.rot) ctx.rotate(o.rot);
    ctx.drawImage(img, -c.ax, -c.ay);
    ctx.restore();
  };
  // 腿
  const legPhase = moving ? Math.sin(P.walkT) : 0;
  put(ART.pLeg, -2.5, 0 + Math.max(0, legPhase) * -1.4);
  put(ART.pLeg, 2.5, 0 + Math.max(0, -legPhase) * -1.4);
  // 身体
  const body = sideness > .5 ? ART.pBodyS : ART.pBodyF;
  put(body, 0, -3 + bob);
  // 头
  const head = up ? ART.pHeadB : (sideness > .5 ? ART.pHeadS : ART.pHeadF);
  put(head, 0.5, -11 + bob);
  ctx.restore();

  // 武器（不翻转，按瞄准角旋转）
  const w = P.weapon;
  const wart = ART[w.art];
  if (wart) {
    let ang = P.aim;
    let dd = 8;
    if (P.swingT > 0) {
      P.swingT -= 1 / 60;
      const k = clamp(1 - P.swingT / .18, 0, 1);
      ang = P.aim + (P.swingDir || 1) * (w.arc / 2) * (1 - k * 2);
      dd = 10 + Math.sin(k * Math.PI) * 8;
    } else if (P.channel && P.channel.type === 'flame') {
      ang = P.channel.ang;
    }
    ctx.save();
    ctx.translate(P.x + Math.cos(ang) * 3, P.y - 7 + Math.sin(ang) * 2 + bob);
    ctx.rotate(ang);
    if (Math.cos(P.aim) < 0) ctx.scale(1, -1);
    ctx.translate(dd - 8, 0);
    const img = wh ? getWhite(wart) : wart;
    ctx.drawImage(img, -wart.ax, -wart.ay + 2);
    ctx.restore();
  }

  // 护盾
  if (P.shield > 0) {
    ctx.save();
    ctx.globalAlpha = .35 + Math.sin(g.runTime * 5) * .1;
    ctx.strokeStyle = PAL.frostL; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(P.x, P.y - 7, 13, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (P.buffs.bloodpact) {
    ctx.save(); ctx.globalAlpha = .5;
    ctx.strokeStyle = PAL.bloodL; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(P.x, P.y - 7, 11 + Math.sin(g.runTime * 8) * 1.5, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  drawStatusIcons(ctx, P);
}

/* ---------- BOSS 绘制 ---------- */
const BOSS_SCALE = { stonemarrow: 2.3, ironjaw: 2.1, stilling: 1.95 };

function drawBoss(ctx, b) {
  const g = G;
  const dying = b.dead;
  const t = b.anim;
  const wh = b.flash > 0;
  const BS = BOSS_SCALE[b.id] || 2;
  // put 使用「以 BOSS 脚下为原点」的局部坐标
  const put = (c, x, y, o = {}) => {
    if (!c) return;
    const img = wh ? getWhite(c) : c;
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.sc) ctx.scale(o.sc * (o.flip ? -1 : 1), o.sc); else if (o.flip) ctx.scale(-1, 1);
    if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
    ctx.drawImage(img, -c.ax, -c.ay);
    ctx.restore();
  };
  const alpha = dying ? clamp(1 - b.deathT / 2.2, 0, 1) : 1;
  shadowEllipse(ctx, b.x, b.y + 2, b.r * 1.35, b.r * .44, .42);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(b.x, b.y);
  ctx.scale(BS, BS);

  if (b.id === 'stonemarrow') {
    const bob = Math.sin(t * 2.2) * .9;
    const spin = b.attack && b.attack.name === 'roll' && b.attack.rolling ? (b.rollSpin || 0) : 0;
    if (spin) {
      put(ART.b1_body, 0, -8, { rot: spin, sc: 1.1 });
      put(ART.b1_head, 0, -8, { rot: -spin * .6, sc: .85 });
    } else {
      const sw = b.armSwing > 0 ? Math.sin((1 - b.armSwing) * Math.PI) : 0;
      b.armSwing = Math.max(0, (b.armSwing || 0) - .04);
      put(ART.b1_arm, -10, -12 + bob, { rot: -0.35 - sw * 1.1 });
      put(ART.b1_arm, 10, -12 + bob, { rot: 0.35 + sw * 1.1, flip: true });
      put(ART.b1_fist, -13, -4 + bob + sw * 5);
      put(ART.b1_fist, 13, -4 + bob + sw * 5);
      put(ART.b1_body, 0, bob * .5);
      put(ART.b1_head, 0, -10 + bob);
      if (b.phase >= 2) {
        ctx.save();
        ctx.globalAlpha = .85 + Math.sin(t * 6) * .15;
        ctx.fillStyle = PAL.m1s;
        ctx.beginPath(); ctx.arc(0, -7 + bob * .5, 2.4 + Math.sin(t * 5) * .6, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  } else if (b.id === 'ironjaw') {
    const bob = Math.sin(t * 3) * .8;
    const sw = b.armSwing > 0 ? Math.sin((1 - b.armSwing) * Math.PI) : 0;
    b.armSwing = Math.max(0, (b.armSwing || 0) - .04);
    put(ART.b2_arm, -9, -13 + bob, { rot: -.3 - sw });
    put(ART.b2_hammer, -14, -6 + bob + sw * 5, { rot: -sw * 1.4 });
    put(ART.b2_arm, 9, -13 + bob, { rot: .3 + sw, flip: true });
    put(ART.b2_body, 0, bob * .4);
    put(ART.b2_head, 0, -9 + bob);
    ctx.save();
    ctx.globalAlpha = .6 + Math.sin(t * 8) * .25;
    ctx.fillStyle = b.phase >= 3 ? PAL.fireL : PAL.fire;
    ctx.beginPath(); ctx.arc(0, -6 + bob * .4, 2.6 + Math.sin(t * 7) * .6, 0, TAU); ctx.fill();
    ctx.restore();
    if (Math.random() < .3) part(b.x + RND.range(-14, 14), b.y - 30, { vx: 0, vy: -22, life: .7, col: PAL.fire, size: 2 });
  } else {
    const bob = Math.sin(t * 1.8) * 1.6;
    put(ART.b3_body, 0, -4 + bob);
    put(ART.b3_head, 0, -14 + bob);
    const n = 4 + b.phase * 2;
    for (let i = 0; i < n; i++) {
      const a = t * (b.phase >= 3 ? 1.6 : .9) + i / n * TAU;
      const rr = 17 + Math.sin(t * 2 + i) * 3;
      put(ART.b3_shard, Math.cos(a) * rr, -9 + Math.sin(a) * rr * .55 + bob, { rot: a });
    }
    if (Math.random() < .2) part(b.x + RND.range(-20, 20), b.y - 18 + RND.range(-12, 12), { vx: 0, vy: -14, life: .9, col: PAL.frostL, size: 1 });
  }
  ctx.restore();

  if (b.intro > 0) {
    ctx.save();
    ctx.globalAlpha = .6;
    ctx.strokeStyle = BIOMES[g.biome].accent2; ctx.lineWidth = 1.5;
    const r = 60 * (b.intro / 2.4);
    ctx.beginPath(); ctx.arc(b.x, b.y - 10, 60 - r, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  drawStatusIcons(ctx, b);
}

/* ---------- 浮动文字（高分辨率层） ---------- */
function renderFloatText(dt) {
  const g = G, c = Game.fxc, s = Game.scale;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, Game.fx.width, Game.fx.height);
  c.save();
  c.scale(s, s);
  c.translate(-g.cam.x, -g.cam.y);
  c.textAlign = 'center';
  for (const t of g.texts) {
    const k = clamp(t.life / t.max, 0, 1);
    c.globalAlpha = k;
    c.font = (t.big ? 'bold 11px' : 'bold 8px') + ' "Segoe UI", system-ui, sans-serif';
    c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.85)';
    c.strokeText(t.txt, t.x, t.y);
    c.fillStyle = t.col;
    c.fillText(t.txt, t.x, t.y);
  }
  c.restore();
  // 中央横幅
  if (g.banner) {
    const k = clamp(g.banner.t / 1.6, 0, 1);
    c.save();
    c.globalAlpha = Math.min(1, k * 2);
    c.textAlign = 'center';
    c.font = 'bold ' + (16 * s) + 'px "Segoe UI", system-ui, sans-serif';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.8)';
    c.strokeText(g.banner.text, Game.fx.width / 2, Game.fx.height * .3);
    c.fillStyle = '#ffe9b0';
    c.fillText(g.banner.text, Game.fx.width / 2, Game.fx.height * .3);
    c.restore();
  }
}

/* ---------- 标题 / 结算界面 ---------- */
function renderTitle() {
  const ctx = Game.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const t = performance.now() / 1000;
  const gr = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  gr.addColorStop(0, '#0a0d1a'); gr.addColorStop(1, '#1a1220');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 背景余烬
  for (let i = 0; i < 60; i++) {
    const x = (i * 97 % VIEW_W + Math.sin(t * .3 + i) * 12);
    const y = (VIEW_H - ((t * (12 + i % 9) + i * 37) % (VIEW_H + 40)));
    ctx.globalAlpha = .25 + (i % 5) * .1;
    ctx.fillStyle = i % 3 === 0 ? PAL.embH : PAL.emb;
    ctx.fillRect(x | 0, y | 0, 1 + (i % 2), 1 + (i % 2));
  }
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 40, VIEW_W / 2, VIEW_H / 2, VIEW_H);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.75)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  Game.fxc.setTransform(1, 0, 0, 1, 0, 0);
  Game.fxc.clearRect(0, 0, Game.fx.width, Game.fx.height);
}

function showDeathScreen(win) {
  const g = G;
  const el = document.getElementById('deadscreen');
  el.style.display = 'flex';
  const mins = Math.floor(g.runTime / 60), secs = Math.floor(g.runTime % 60);
  el.innerHTML = `
    <div class="panel">
      <div class="ptitle" style="color:${win ? PAL.embH : '#ff6b7d'}">${win ? '回廊尽头' : '烬灭'}</div>
      <div class="psub">${win ? '你熄灭了三位守关者，芯火归于寂静。' : '你的余烬散落在' + BIOMES[g.biome].name + '。'}</div>
      <div class="stats">
        <div><b>${g.floorIdx + 1}</b><span>抵达关卡</span></div>
        <div><b>${g.totalCleared}</b><span>清空房间</span></div>
        <div><b>${g.player.gold}</b><span>剩余金币</span></div>
        <div><b>${mins}:${String(secs).padStart(2, '0')}</b><span>用时</span></div>
      </div>
      <div class="loadout" id="deadloadout"></div>
      <div class="btnrow">
        <div class="btn" id="againbtn">再来一局</div>
        ${win ? `<div class="btn alt" id="loopbtn">进入轮回 ${g.loop + 2}（更强的敌人）</div>` : ''}
      </div>
    </div>`;
  const lo = document.getElementById('deadloadout');
  const P = g.player;
  let html = `<div class="lorow"><span>武器</span><b>${P.weapon.name}</b></div>`;
  html += `<div class="lorow"><span>芯核</span><b>${P.cores.filter(Boolean).map(c => CORE_BY_ID[c].name + ' Lv' + P.coreLevel(c)).join(' / ') || '无'}</b></div>`;
  html += `<div class="lorow"><span>遗物 ${P.relics.length}</span><b>${P.relics.map(r => RELIC_BY_ID[r].name).join('、') || '无'}</b></div>`;
  lo.innerHTML = html;
  document.getElementById('againbtn').onclick = () => { el.style.display = 'none'; G.setState('title'); showTitleMenu(); };
  if (win) document.getElementById('loopbtn').onclick = () => {
    el.style.display = 'none';
    const P0 = g.player;
    startRun(P0.weapon.id, P0.cores[0] || CORES[0].id, {
      loop: g.loop + 1, relics: P0.relics.slice(), cores: P0.cores.slice(),
      coreLvl: Object.assign({}, P0.coreLvl), gold: P0.gold
    });
    UI.banner('轮回 ' + (g.loop + 2), '敌人更强，奖励更丰厚');
  };
}

function buildPauseInfo() {
  const P = G.player;
  const el = document.getElementById('pausescreen');
  let html = `<div class="panel"><div class="ptitle">暂停</div>
  <div class="ctrlgrid">
    <div><b>WASD</b> 移动</div><div><b>鼠标</b> 瞄准</div>
    <div><b>左键</b> 攻击</div><div><b>空格</b> 闪避（无敌帧）</div>
    <div><b>E / 右键</b> 芯核 1</div><div><b>Q</b> 芯核 2</div>
    <div><b>R</b> 芯核 3</div><div><b>F</b> 交互</div>
    <div><b>ESC</b> 暂停</div><div><b>M</b> 静音</div>
  </div>
  <div class="psub" style="margin-top:14px">当前配置</div>
  <div class="loadout">
    <div class="lorow"><span>武器</span><b>${P.weapon.name}</b> — ${P.weapon.desc}</div>
    ${P.cores.filter(Boolean).map(c => `<div class="lorow"><span>芯核 Lv${P.coreLevel(c)}</span><b style="color:${ELEM[CORE_BY_ID[c].el].color}">${CORE_BY_ID[c].name}</b> — ${CORE_BY_ID[c].desc}</div>`).join('')}
    ${P.reson ? `<div class="lorow"><span>共鸣</span><b style="color:${P.reson.col}">${P.reson.text}</b></div>` : ''}
    ${P.relics.map(r => `<div class="lorow"><span style="color:${RARITY[RELIC_BY_ID[r].r].color}">${RARITY[RELIC_BY_ID[r].r].name}</span><b>${RELIC_BY_ID[r].name}</b> — ${RELIC_BY_ID[r].desc}</div>`).join('')}
  </div>
  <div class="btnrow"><div class="btn" id="resumebtn">继续</div><div class="btn alt" id="quitbtn">放弃本局</div></div>
  </div>`;
  el.innerHTML = html;
  document.getElementById('resumebtn').onclick = () => G.togglePause();
  document.getElementById('quitbtn').onclick = () => { G.togglePause(); G.setState('title'); showTitleMenu(); };
}

/* ---------- 开局选择界面 ---------- */
function showTitleMenu() {
  const t = document.getElementById('title');
  t.style.display = 'flex';
  t.innerHTML = `
    <div class="tinner">
      <div class="logo">烬芯回廊</div>
      <div class="logo2">E M B E R C O R E</div>
      <div class="tagline">元素共鸣 · 芯核替换 · 三重回廊 · 三位守关者</div>
      <div class="pickwrap">
        <div class="picktitle">选择起始武器</div>
        <div class="pickrow" id="wpick"></div>
        <div class="picktitle">选择起始芯核</div>
        <div class="pickrow" id="cpick"></div>
      </div>
      <div class="btn big" id="startbtn">潜入回廊</div>
      <div class="hint">WASD 移动 · 鼠标瞄准 · 左键攻击 · 空格闪避 · E/右键 与 Q 释放芯核 · F 交互 · ESC 暂停</div>
    </div>`;
  let selW = 'sword', selC = 'chain';
  const wp = document.getElementById('wpick'), cp = document.getElementById('cpick');
  WEAPONS.forEach(w => {
    const d = document.createElement('div');
    d.className = 'pick' + (w.id === selW ? ' on' : '');
    d.innerHTML = `<b>${w.name}</b><span>${w.desc}</span>`;
    d.onclick = () => { selW = w.id; Audio2.init(); Audio2.sfx('ui'); [...wp.children].forEach(c => c.classList.remove('on')); d.classList.add('on'); };
    wp.appendChild(d);
  });
  const starters = ['chain', 'flamejet', 'nova', 'boomerang', 'phantom', 'sporecloud'];
  starters.forEach(id => {
    const c = CORE_BY_ID[id];
    const d = document.createElement('div');
    d.className = 'pick' + (id === selC ? ' on' : '');
    d.style.setProperty('--ac', ELEM[c.el].color);
    d.innerHTML = `<b style="color:${ELEM[c.el].color}">${c.name}</b><span>${c.desc}</span>`;
    d.onclick = () => { selC = id; Audio2.init(); Audio2.sfx('ui'); [...cp.children].forEach(x => x.classList.remove('on')); d.classList.add('on'); };
    cp.appendChild(d);
  });
  document.getElementById('startbtn').onclick = () => {
    t.style.display = 'none';
    startRun(selW, selC);
  };
}

addEventListener('load', () => {
  Game.init();
  showTitleMenu();
});
