/* =========================================================
   烬芯回廊 EMBERCORE — 60 关底 BOSS
   ========================================================= */

function bossBullet(x, y, ang, spd, dmg, el, size = 4, opt = {}) {
  return mkProj(Object.assign({
    x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    dmg, el, friendly: false, r: size, size, col: ELEM[el].color, life: opt.life || 5, trail: true
  }, opt));
}
function telegraph(x, y, r, t, col, onEnd) {
  G.telegraphs.push({ x, y, r, t, max: t, col, onEnd });
}
function shockAt(x, y, r, dmg, col, el) {
  ring(x, y, 4, r, col, .38, 4);
  burst(x, y, 20, [col, '#ffffff'], { spd: 160, life: .5 });
  shake(6); Audio2.sfx('explode');
  const P = G.player;
  if (dist(P.x, P.y, x, y) < r + P.r) { P.hurt(dmg); if (el && ELEM[el].status) applyStatus(P, ELEM[el].status); }
}

function spawnBoss(idx, room) {
  const D = BOSSES[idx];
  const hpScale = 1 + G.loop * 0.75;
  const b = {
    isBoss: true, id: D.id, name: D.name, en: D.en, subtitle: D.subtitle, idx,
    x: room.w * TILE / 2, y: room.h * TILE * 0.30,
    vx: 0, vy: 0, r: D.r, heavy: true, armor: 0.06,
    maxHp: Math.round(D.hp * hpScale), hp: Math.round(D.hp * hpScale),
    dead: false, flash: 0, invuln: 1.2, statuses: {},
    phase: 1, t: 0, anim: 0, actT: 2.0, attack: null, face: 1,
    gold: D.gold, def: { ai: 'boss' }, scale: 1,
    intro: 2.4, enrage: 0, parts: {}, deathT: 0
  };
  G.boss = b;
  Audio2.sfx('boss');
  return b;
}

function bossPhaseOf(b) {
  const f = b.hp / b.maxHp;
  if (f > 0.65) return 1;
  if (f > 0.3) return 2;
  return 3;
}

function updateBoss(b, dt, room) {
  const P = G.player;
  b.t += dt; b.anim += dt; b.flash -= dt; b.invuln -= dt;
  tickStatuses(b, dt, false);
  if (b.dead) { b.deathT += dt; return; }

  if (b.intro > 0) { b.intro -= dt; return; }

  const np = bossPhaseOf(b);
  if (np !== b.phase) {
    b.phase = np;
    b.attack = null; b.actT = 1.2; b.invuln = 1.0;
    ring(b.x, b.y, 6, 120, '#ffffff', .6, 4);
    burst(b.x, b.y, 40, ['#ffffff', BIOMES[b.idx].accent2], { spd: 200, life: .8 });
    shake(10); Audio2.sfx('boss');
    G.banner = { text: `第 ${np} 阶段`, t: 1.6 };
    // 阶段转换清屏弹幕
    G.projectiles = G.projectiles.filter(p => p.friendly);
  }

  let slowMul = 1;
  if (b.statuses.chill) slowMul *= (1 - STATUS.chill.slow * .5);
  for (const a of G.areas) if (a.kind === 'time' && dist(a.x, a.y, b.x, b.y) < a.r) slowMul *= (1 - a.slow * .6);
  if (b.statuses.freeze || b.statuses.stun) slowMul *= .15;

  const ap = angTo(b.x, b.y, P.x, P.y);
  const dp = dist(b.x, b.y, P.x, P.y);
  if (Math.abs(Math.cos(ap)) > .15) b.face = Math.cos(ap) > 0 ? 1 : -1;

  if (b.attack) {
    BOSS_AI[b.id].run(b, dt * slowMul, room, P, ap, dp);
    if (b.attack && b.attack.t <= 0) b.attack = null;
  } else {
    b.actT -= dt * slowMul;
    // 默认游走
    const want = BOSS_AI[b.id].keep || 70;
    const m = dp < want - 14 ? -.5 : (dp > want + 14 ? .8 : 0);
    b.vx = lerp(b.vx, Math.cos(ap) * BOSS_AI[b.id].spd * m * slowMul, .05);
    b.vy = lerp(b.vy, Math.sin(ap) * BOSS_AI[b.id].spd * m * slowMul, .05);
    if (b.actT <= 0) {
      const list = BOSS_AI[b.id].phases[b.phase - 1];
      const pick = list[(Math.random() * list.length) | 0];
      b.attack = { name: pick, t: 99, step: 0, st: 0 };
      BOSS_AI[b.id].start(b, pick, P, ap, dp);
      b.actT = BOSS_AI[b.id].gap - b.phase * 0.22;
    }
  }

  moveEnt(b, dt, room, false);
  b.vx *= Math.pow(.06, dt); b.vy *= Math.pow(.06, dt);
  b.x = clamp(b.x, TILE * 2.5, (room.w - 2.5) * TILE);
  b.y = clamp(b.y, TILE * 3, (room.h - 2) * TILE);

  if (dp < b.r + P.r - 2) {
    b.touchT = (b.touchT || 0) - dt;
    if (b.touchT <= 0) { b.touchT = .9; P.hurt(14 + G.depthTotal * 3, { from: b }); }
  }

  if (b.hp <= 0 && !b.dead) bossDie(b);
}

function bossDie(b) {
  b.dead = true; b.deathT = 0;
  G.projectiles = G.projectiles.filter(p => p.friendly);
  G.telegraphs = [];
  Audio2.sfx('win');
  shake(14);
  for (let i = 0; i < 18; i++) setTimeout(() => {
    if (!G) return;
    const a = Math.random() * TAU, d = Math.random() * b.r * 2.2;
    const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
    ring(x, y, 2, 26, '#ffffff', .3, 2);
    burst(x, y, 12, ['#ffffff', BIOMES[b.idx].accent2, PAL.embH], { spd: 130, life: .7 });
    Audio2.sfx('explode');
    shake(4);
  }, i * 110);
  setTimeout(() => {
    if (!G || !G.boss) return;
    for (let i = 0; i < 22; i++) G.pickups.push(mkPickup(b.x, b.y, 'coin', Math.ceil(b.gold / 22 * (1 + G.player.st.goldMul))));
    for (let i = 0; i < 3; i++) G.pickups.push(mkPickup(b.x, b.y, 'heart', 18));
    G.onBossDefeated();
  }, 2100);
}

/* =========================================================
   BOSS 1 —— 石髓 · 苔巨像
   ========================================================= */
const BOSS_AI = {};

BOSS_AI.stonemarrow = {
  spd: 42, keep: 60, gap: 1.5,
  phases: [
    ['slam', 'rockthrow', 'sweep'],
    ['slam3', 'rockthrow', 'spikes', 'summon'],
    ['roll', 'spikes', 'slam3', 'summon', 'rockthrow']
  ],
  start(b, name, P) {
    b.attack.t = 3;
    b.armSwing = 0;
    if (name === 'slam' || name === 'slam3') {
      b.attack.hits = name === 'slam3' ? 3 : 1;
      b.attack.t = 1.1 + b.attack.hits * .75;
      b.attack.st = 0;
    } else if (name === 'rockthrow') { b.attack.t = 2.2; b.attack.st = .5; }
    else if (name === 'sweep') { b.attack.t = 1.6; b.attack.st = .6; }
    else if (name === 'spikes') { b.attack.t = 2.6; b.attack.st = .35; b.attack.n = 0; }
    else if (name === 'summon') { b.attack.t = 1.6; b.attack.st = .5; }
    else if (name === 'roll') {
      b.attack.t = 3.4; b.attack.st = .8;
      b.attack.ang = angTo(b.x, b.y, P.x, P.y);
      b.attack.rolling = false;
    }
    G.banner = null;
  },
  run(b, dt, room, P, ap, dp) {
    const A = b.attack; A.t -= dt; A.st -= dt;
    b.vx *= .9; b.vy *= .9;
    switch (A.name) {
      case 'slam': case 'slam3': {
        if (A.st <= 0 && A.hits > 0) {
          A.hits--; A.st = .78;
          const tx = P.x, ty = P.y;
          b.armSwing = 1;
          telegraph(tx, ty, 44, .55, PAL.m1a, () => {
            shockAt(tx, ty, 46, 22 + G.depthTotal * 4, PAL.m1s, 'none');
            for (let i = 0; i < 8; i++) bossBullet(tx, ty, i / 8 * TAU + Math.random() * .2, 90, 12 + G.depthTotal * 2, 'none', 3);
          });
        }
        break;
      }
      case 'rockthrow': {
        if (A.st <= 0) {
          A.st = .34;
          const n = b.phase >= 2 ? 3 : 2;
          for (let i = 0; i < n; i++) {
            const a = ap + (i - (n - 1) / 2) * .26 + RND.range(-.05, .05);
            bossBullet(b.x, b.y - 10, a, 120, 16 + G.depthTotal * 3, 'none', 5, { grav: 0, wallBounce: 1 });
          }
          Audio2.sfx('ebullet');
        }
        break;
      }
      case 'sweep': {
        if (A.st <= 0 && !A.done) {
          A.done = true;
          b.armSwing = 1;
          slashFX(b.x, b.y - 6, ap, 2.4, 70, PAL.m1s);
          shake(6);
          if (dp < 74 + P.r) { P.hurt(24 + G.depthTotal * 4, { from: b }); }
          const a2 = angTo(b.x, b.y, P.x, P.y);
          for (let i = 0; i < 5; i++) bossBullet(b.x, b.y - 6, a2 + (i - 2) * .3, 130, 12, 'none', 4);
        }
        break;
      }
      case 'spikes': {
        if (A.st <= 0 && A.n < 6) {
          A.st = .3; A.n++;
          const cx = A.n === 1 ? P.x : RND.range(TILE * 3, (room.w - 3) * TILE);
          const cy = A.n === 1 ? P.y : RND.range(TILE * 3, (room.h - 3) * TILE);
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * TAU, d = i * 26;
            const x = clamp(cx + Math.cos(a) * d, TILE * 2, (room.w - 2) * TILE);
            const y = clamp(cy + Math.sin(a) * d, TILE * 2, (room.h - 2) * TILE);
            telegraph(x, y, 20, .6, PAL.m1a, () => {
              G.spikes.push({ x, y, t: .6, max: .6 });
              if (dist(G.player.x, G.player.y, x, y) < 22) { G.player.hurt(18 + G.depthTotal * 3); applyStatus(G.player, 'rot', 2.5); }
              burst(x, y, 8, [PAL.m1a, PAL.m1s], { spd: 90 });
            });
          }
        }
        break;
      }
      case 'summon': {
        if (A.st <= 0 && !A.done) {
          A.done = true;
          for (let i = 0; i < 3 + b.phase; i++) {
            const a = Math.random() * TAU, d = 40 + Math.random() * 30;
            const x = clamp(b.x + Math.cos(a) * d, TILE * 2, (room.w - 2) * TILE);
            const y = clamp(b.y + Math.sin(a) * d, TILE * 2, (room.h - 2) * TILE);
            const e = spawnEnemy('sporeling', x, y);
            burst(x, y, 10, [PAL.m1a], { spd: 80 });
          }
          Audio2.sfx('rot');
        }
        break;
      }
      case 'roll': {
        if (!A.rolling) {
          if (A.st <= 0) {
            A.rolling = true; A.ang = angTo(b.x, b.y, P.x, P.y);
            Audio2.sfx('explode');
          } else { b.vx = -Math.cos(ap) * 30; b.vy = -Math.sin(ap) * 30; }
        } else {
          b.vx = Math.cos(A.ang) * 210; b.vy = Math.sin(A.ang) * 210;
          b.rollSpin = (b.rollSpin || 0) + dt * 14;
          if (Math.random() < .6) burst(b.x, b.y + 8, 3, [PAL.m1m, PAL.st1m], { spd: 60, life: .4 });
          if (dp < b.r + P.r + 6) { P.hurt(28 + G.depthTotal * 4, { from: b }); }
          if (isSolid(room, b.x + Math.cos(A.ang) * b.r, b.y + Math.sin(A.ang) * b.r)) {
            A.rolling = false; A.t = Math.min(A.t, .7);
            shockAt(b.x, b.y, 60, 20, PAL.m1s);
            for (let i = 0; i < 12; i++) bossBullet(b.x, b.y, i / 12 * TAU, 110, 12, 'none', 4);
          }
        }
        break;
      }
    }
  }
};

/* =========================================================
   BOSS 2 —— 铁颚 · 熔炉守卫
   ========================================================= */
BOSS_AI.ironjaw = {
  spd: 54, keep: 70, gap: 1.35,
  phases: [
    ['hammer', 'dash', 'volley'],
    ['laser', 'hammer', 'summon', 'lavalane'],
    ['firerain', 'laser', 'dash', 'lavalane', 'volley']
  ],
  start(b, name, P, ap) {
    b.attack.t = 3;
    if (name === 'hammer') { b.attack.t = 2.0; b.attack.st = .6; b.attack.n = 0; }
    else if (name === 'dash') { b.attack.t = 2.6; b.attack.st = .55; b.attack.n = 0; b.attack.rolling = false; }
    else if (name === 'volley') { b.attack.t = 2.2; b.attack.st = .4; b.attack.n = 0; }
    else if (name === 'laser') { b.attack.t = 3.6; b.attack.st = .8; b.attack.ang = ap; b.attack.dir = Math.random() < .5 ? 1 : -1; }
    else if (name === 'summon') { b.attack.t = 1.6; b.attack.st = .5; }
    else if (name === 'lavalane') { b.attack.t = 2.4; b.attack.st = .5; b.attack.n = 0; }
    else if (name === 'firerain') { b.attack.t = 3.6; b.attack.st = .3; b.attack.n = 0; }
  },
  run(b, dt, room, P, ap, dp) {
    const A = b.attack; A.t -= dt; A.st -= dt;
    b.vx *= .9; b.vy *= .9;
    switch (A.name) {
      case 'hammer': {
        if (A.st <= 0 && A.n < 2) {
          A.n++; A.st = .8;
          b.armSwing = 1;
          const tx = P.x, ty = P.y;
          telegraph(tx, ty, 40, .5, PAL.m2a, () => {
            shockAt(tx, ty, 42, 24 + G.depthTotal * 4, PAL.m2s, 'fire');
            mkArea({ x: tx, y: ty, r: 26, life: 4.5, dps: 14 + G.depthTotal * 2, el: 'fire', col: PAL.fire, friendly: false });
          });
        }
        break;
      }
      case 'dash': {
        if (!A.rolling) {
          if (A.st <= 0) { A.rolling = true; A.ang = angTo(b.x, b.y, P.x, P.y); Audio2.sfx('dash'); }
        } else {
          b.vx = Math.cos(A.ang) * 260; b.vy = Math.sin(A.ang) * 260;
          if (Math.random() < .8) part(b.x, b.y + 6, { vx: RND.range(-20, 20), vy: -20, life: .5, col: PAL.fire, size: 3 });
          if (dp < b.r + P.r + 6) { P.hurt(26 + G.depthTotal * 4, { from: b }); applyStatus(P, 'burn', 2); }
          if (isSolid(room, b.x + Math.cos(A.ang) * (b.r + 4), b.y + Math.sin(A.ang) * (b.r + 4))) {
            A.rolling = false; A.n++;
            shockAt(b.x, b.y, 50, 18, PAL.m2s, 'fire');
            if (A.n < 2 && b.phase >= 2) { A.st = .45; } else A.t = Math.min(A.t, .5);
          }
        }
        break;
      }
      case 'volley': {
        if (A.st <= 0 && A.n < 3) {
          A.n++; A.st = .42;
          const n = 5 + b.phase;
          const off = Math.random() * .4;
          for (let i = 0; i < n; i++)
            bossBullet(b.x, b.y - 6, ap + (i - (n - 1) / 2) * .2 + off, 150, 12 + G.depthTotal * 2, 'fire', 4);
          Audio2.sfx('ebullet');
        }
        break;
      }
      case 'laser': {
        if (A.st > 0) {
          A.ang = angLerp(A.ang, ap, .05);
          if (Math.random() < .5) part(b.x + Math.cos(A.ang) * 20, b.y + Math.sin(A.ang) * 20, { vx: 0, vy: 0, life: .3, col: PAL.m2s, size: 2 });
        } else {
          A.ang += A.dir * dt * 1.5;
          G.beams.push({ x: b.x, y: b.y - 6, ang: A.ang, len: 400, life: .06, max: .06, col: PAL.m2s, w: 6 });
          const t = ((P.x - b.x) * Math.cos(A.ang) + (P.y - b.y) * Math.sin(A.ang));
          if (t > 0) {
            const px = b.x + Math.cos(A.ang) * t, py = b.y - 6 + Math.sin(A.ang) * t;
            if (dist(px, py, P.x, P.y) < 10 + P.r) { P.hurt(16 + G.depthTotal * 3, { ignoreIfr: false }); applyStatus(P, 'burn', 2); }
          }
        }
        break;
      }
      case 'summon': {
        if (A.st <= 0 && !A.done) {
          A.done = true;
          for (let i = 0; i < 2 + b.phase; i++) {
            const a = Math.random() * TAU, d = 50;
            const x = clamp(b.x + Math.cos(a) * d, TILE * 2, (room.w - 2) * TILE);
            const y = clamp(b.y + Math.sin(a) * d, TILE * 2, (room.h - 2) * TILE);
            spawnEnemy(Math.random() < .5 ? 'forgehusk' : 'hammerdrone', x, y);
            burst(x, y, 10, [PAL.m2a], { spd: 80 });
          }
        }
        break;
      }
      case 'lavalane': {
        if (A.st <= 0 && A.n < 3) {
          A.n++; A.st = .55;
          const horiz = Math.random() < .5;
          const pos = horiz ? P.y : P.x;
          const cells = [];
          for (let i = 3; i < (horiz ? room.w : room.h) - 3; i++) {
            const x = horiz ? i * TILE + 8 : pos, y = horiz ? pos : i * TILE + 8;
            cells.push([x, y]);
          }
          for (const [x, y] of cells) telegraph(x, y, 12, .7, PAL.m2a, () => {
            mkArea({ x, y, r: 13, life: 3.4, dps: 16 + G.depthTotal * 2, el: 'fire', col: PAL.fire, friendly: false });
          });
          Audio2.sfx('fire');
        }
        break;
      }
      case 'firerain': {
        if (A.st <= 0 && A.n < 14) {
          A.n++; A.st = .2;
          const x = RND.range(TILE * 3, (room.w - 3) * TILE), y = RND.range(TILE * 3, (room.h - 3) * TILE);
          telegraph(x, y, 24, .8, PAL.m2s, () => {
            shockAt(x, y, 26, 16 + G.depthTotal * 3, PAL.fireL, 'fire');
          });
        }
        break;
      }
    }
  }
};

/* =========================================================
   BOSS 3 —— 永眠 · 霜海织者
   ========================================================= */
BOSS_AI.stilling = {
  spd: 60, keep: 90, gap: 1.25,
  phases: [
    ['spiral', 'icelance', 'mirror'],
    ['closing', 'spiral', 'shards', 'mirror'],
    ['timestop', 'closing', 'shards', 'icelance', 'spiral']
  ],
  start(b, name, P, ap) {
    b.attack.t = 3;
    if (name === 'spiral') { b.attack.t = 3.0; b.attack.st = .55; b.attack.a = Math.random() * TAU; }
    else if (name === 'icelance') { b.attack.t = 2.4; b.attack.st = .6; b.attack.n = 0; }
    else if (name === 'mirror') { b.attack.t = 1.4; b.attack.st = .5; }
    else if (name === 'closing') { b.attack.t = 4.6; b.attack.st = .8; b.attack.rad = 200; }
    else if (name === 'shards') { b.attack.t = 4.0; b.attack.st = .5; b.attack.n = 0; }
    else if (name === 'timestop') { b.attack.t = 4.2; b.attack.st = .9; b.attack.n = 0; }
  },
  run(b, dt, room, P, ap, dp) {
    const A = b.attack; A.t -= dt; A.st -= dt;
    b.vx *= .92; b.vy *= .92;
    switch (A.name) {
      case 'spiral': {
        if (A.st <= 0) {
          A.st = .1;
          A.a += .42;
          const arms = 2 + b.phase;
          for (let i = 0; i < arms; i++)
            bossBullet(b.x, b.y, A.a + i / arms * TAU, 88, 11 + G.depthTotal * 2, 'frost', 4);
          Audio2.sfx('ice');
        }
        break;
      }
      case 'icelance': {
        if (A.st <= 0 && A.n < 3) {
          A.n++; A.st = .5;
          const a0 = angTo(b.x, b.y, P.x, P.y);
          for (let i = 0; i < 3; i++) {
            const a = a0 + (i - 1) * .18;
            const p = bossBullet(b.x, b.y, a, 210, 18 + G.depthTotal * 3, 'frost', 5, { shape: 'lance' });
          }
          Audio2.sfx('ebullet');
        }
        break;
      }
      case 'mirror': {
        if (A.st <= 0 && !A.done) {
          A.done = true;
          const n = b.phase >= 3 ? 3 : 2;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU, d = 70;
            const x = clamp(b.x + Math.cos(a) * d, TILE * 3, (room.w - 3) * TILE);
            const y = clamp(b.y + Math.sin(a) * d, TILE * 3, (room.h - 3) * TILE);
            const e = spawnEnemy('mirrorstalker', x, y);
            e.maxHp = Math.round(e.maxHp * 1.5); e.hp = e.maxHp;
            e.art = tint(e.art, PAL.frostL, .3);
            burst(x, y, 14, [PAL.frostL], { spd: 100 });
          }
          Audio2.sfx('ice');
        }
        break;
      }
      case 'closing': {
        if (A.st <= 0) {
          A.rad = Math.max(46, A.rad - 46 * dt);
          G.closingRing = { x: b.x, y: b.y, r: A.rad };
          A.tick = (A.tick || 0) - dt;
          if (A.tick <= 0) {
            A.tick = .5;
            if (dist(P.x, P.y, b.x, b.y) > A.rad) {
              P.hurt(13 + G.depthTotal * 3, { ignoreIfr: true }); applyStatus(P, 'chill', 2);
            }
          }
          if (A.t <= 0.1) G.closingRing = null;
        }
        break;
      }
      case 'shards': {
        if (A.st <= 0 && A.n < 3) {
          A.n++; A.st = 1.1;
          const n = 12;
          for (let i = 0; i < n; i++) {
            const a = i / n * TAU + A.n * .3;
            const x = b.x + Math.cos(a) * 90, y = b.y + Math.sin(a) * 90;
            telegraph(x, y, 14, .7, PAL.frost, () => {
              const aa = angTo(x, y, G.player.x, G.player.y);
              bossBullet(x, y, aa, 150, 14 + G.depthTotal * 2, 'frost', 4);
            });
          }
        }
        break;
      }
      case 'timestop': {
        if (A.st <= 0 && A.n === 0) {
          A.n = 1;
          G.slowmo = Math.max(G.slowmo, 2.4);
          G.banner = { text: '时之停滞', t: 1.4 };
          ring(b.x, b.y, 6, 240, PAL.voidL, .8, 4);
          Audio2.sfx('boss'); shake(8);
          const n = 26;
          for (let i = 0; i < n; i++) {
            const a = i / n * TAU;
            bossBullet(b.x, b.y, a, 46, 15 + G.depthTotal * 3, 'void', 4, { life: 7 });
          }
          setTimeout(() => {
            if (!G || !G.boss || G.boss.dead) return;
            for (const p of G.projectiles) if (!p.friendly) {
              const a = angTo(p.x, p.y, G.player.x, G.player.y);
              const s = 190;
              p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
            }
            Audio2.sfx('volt');
          }, 1600);
        }
        break;
      }
    }
  }
};
