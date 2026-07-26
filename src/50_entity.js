/* =========================================================
   烬芯回廊 EMBERCORE — 50 实体 / 战斗 / 技能
   ========================================================= */
let G = null;   // 由 80_game.js 赋值

/* ---------- 特效工具 ---------- */
function shake(a) { G.shake = Math.min(14, G.shake + a); }
function hitstop(t) { G.hitstop = Math.max(G.hitstop, t); }

function part(x, y, opt) {
  if (G.particles.length > 900) return;
  G.particles.push(Object.assign({
    x, y, vx: 0, vy: 0, life: .5, max: .5, size: 2, col: '#fff',
    grav: 0, drag: 0.9, glow: true, shape: 'rect', spin: 0, rot: 0, fade: true
  }, opt));
}
function burst(x, y, n, col, opt = {}) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = (opt.spd || 60) * (0.4 + Math.random() * 0.9);
    part(x, y, {
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: (opt.life || .45) * (.6 + Math.random() * .7),
      size: opt.size || (1 + Math.random() * 2 | 0),
      col: Array.isArray(col) ? col[Math.random() * col.length | 0] : col,
      grav: opt.grav || 0, drag: opt.drag || 0.88, glow: opt.glow !== false
    });
  }
}
function ring(x, y, r0, r1, col, life = .3, width = 2) {
  G.rings.push({ x, y, r: r0, r1, col, life, max: life, width });
}
function popText(x, y, txt, col, big) {
  G.texts.push({ x, y, txt: '' + txt, col, life: .8, max: .8, vy: -26, big: !!big });
}
function slashFX(x, y, ang, arc, range, col) {
  G.slashes.push({ x, y, ang, arc, range, col, life: .19, max: .19 });
}

/* ---------- 伤害 ---------- */
function applyStatus(t, key, dur, power) {
  if (!t || t.dead) return;
  if (!STATUS[key]) return;
  t.statuses = t.statuses || {};
  const S = STATUS[key];
  const durMul = 1 + (G.player ? G.player.st.statusDur : 0);
  // 元素反应
  if (!S.stun) {
    for (const k in t.statuses) {
      if (k === key) continue;
      const rk = reactKey(k, key);
      const R = REACTIONS[rk];
      if (R) { triggerReaction(t, R); delete t.statuses[k]; break; }
    }
  }
  const ex = t.statuses[key];
  const d = (dur || S.dur) * durMul;
  if (ex) { ex.t = Math.max(ex.t, d); ex.stacks = Math.min((ex.stacks || 1) + 1, 3); }
  else t.statuses[key] = { t: d, tick: 0, stacks: 1, power: power || 1 };
}

function triggerReaction(t, R) {
  const mul = 1 + (G.player ? G.player.st.reactMul : 0);
  const dmg = R.dmg * mul * (1 + G.depthTotal * 0.08);
  const rad = R.radius * (1 + (G.player ? G.player.st.reactMul * 0.5 : 0));
  ring(t.x, t.y, 4, rad, R.color, .34, 3);
  burst(t.x, t.y, 16, [R.color, '#ffffff'], { spd: 130, life: .5 });
  Audio2.sfx(R.sfx || 'explode');
  shake(3); hitstop(0.04);
  popText(t.x, t.y - 18, R.name, R.color, true);
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (dist(e.x, e.y, t.x, t.y) < rad + e.r) {
      hurtEnemy(e, dmg, { el: 'none', noReact: true, from: G.player });
      if (R.freeze) applyStatus(e, 'freeze', R.freeze);
      if (R.spread) applyStatus(e, 'rot', 3);
      if (R.chain) applyStatus(e, 'shock', 2);
    }
  }
  if (G.boss && !G.boss.dead && dist(G.boss.x, G.boss.y, t.x, t.y) < rad + G.boss.r) {
    if (G.boss !== t) hurtEnemy(G.boss, dmg * 0.7, { el: 'none', noReact: true });
  }
}

function hurtEnemy(e, dmg, opt = {}) {
  if (!e || e.dead || e.invuln > 0) return 0;
  const P = G.player;
  let d = dmg;
  // 护甲 / 破甲
  let armor = e.armor || 0;
  if (e.statuses && e.statuses.rot) armor -= STATUS.rot.armorBreak;
  if (e.shielded) armor += 0.5;
  d *= (1 - clamp(armor, -0.6, 0.85));
  if (e.statuses && e.statuses.shock) d *= (1 + STATUS.shock.ampl);
  if (P && P.st.execHigh && e.hp >= e.maxHp * 0.95) d *= (1 + P.st.execHigh);
  d = Math.max(1, d);
  e.hp -= d;
  e.flash = 0.14;
  e.lastHit = 0;
  if (opt.kb && !e.heavy) {
    const f = (opt.kb.force || 60) * (1 + (P ? P.st.kb : 0));
    e.vx += Math.cos(opt.kb.a) * f; e.vy += Math.sin(opt.kb.a) * f;
  }
  const col = opt.crit ? PAL.embH : '#ffffff';
  popText(e.x + (Math.random() * 10 - 5), e.y - e.r - 6, Math.round(d), opt.crit ? PAL.embH : (opt.el && ELEM[opt.el] ? ELEM[opt.el].icon : '#fff'), opt.crit);
  burst(e.x, e.y - e.r * 0.4, opt.crit ? 9 : 5, [col, opt.el && ELEM[opt.el] ? ELEM[opt.el].color : '#ffd9a0'], { spd: 90, life: .3, size: 1 });
  if (opt.el && ELEM[opt.el] && ELEM[opt.el].status && !opt.noStatus) applyStatus(e, ELEM[opt.el].status);
  Audio2.sfx(opt.crit ? 'crit' : 'hit');
  if (P) {
    if (P.st.lifesteal > 0) P.heal(d * P.st.lifesteal, true);
    if (P.st.hitCdr > 0 && opt.skill) P.reduceCd(P.st.hitCdr);
  }
  if (e.hp <= 0 && !e.dead) killEnemy(e, opt);
  return d;
}

function killEnemy(e, opt = {}) {
  if (e.dead) return;
  if (e.isBoss) { bossDie(e); return; }   // BOSS 走独立的陨落流程
  e.dead = true;
  const P = G.player;
  Audio2.sfx('die');
  burst(e.x, e.y - e.r * .4, 18, [e.col || '#ffffff', '#ffd9a0', PAL.emb], { spd: 130, life: .6, grav: 120 });
  ring(e.x, e.y, 2, e.r * 2.4, '#ffffff', .22, 2);
  shake(1.6);
  // 掉落
  const gold = Math.round((e.gold || 4) * (1 + (P ? P.st.goldMul : 0)) * (1 + G.depthTotal * 0.12));
  for (let i = 0; i < Math.min(6, 1 + (gold / 6 | 0)); i++)
    G.pickups.push(mkPickup(e.x, e.y, 'coin', Math.ceil(gold / Math.min(6, 1 + (gold / 6 | 0)))));
  if (Math.random() < 0.10) G.pickups.push(mkPickup(e.x, e.y, 'heart', 12));
  if (P) {
    if (P.st.killHeal) P.heal(P.st.killHeal);
    if (P.st.explodeOnKill) {
      ring(e.x, e.y, 4, 44, PAL.fire, .3, 3);
      burst(e.x, e.y, 14, [PAL.fire, PAL.fireL], { spd: 140 });
      Audio2.sfx('explode');
      for (const o of G.enemies) if (!o.dead && o !== e && dist(o.x, o.y, e.x, e.y) < 44 + o.r)
        hurtEnemy(o, P.st.explodeOnKill * (1 + G.depthTotal * .1), { el: 'fire' });
    }
    if (P.st.killStack) { P.killStacks = (P.killStacks || 0) + 1; P.recalc(); }
  }
  // 分裂
  if (e.def && e.def.ai === 'splitter' && !e.isSplit) {
    for (let i = 0; i < 2; i++) {
      const c = spawnEnemy('echoform', e.x + (i ? 10 : -10), e.y, true);
      c.isSplit = true; c.maxHp = Math.round(e.maxHp * .4); c.hp = c.maxHp; c.scale = .68; c.r = e.r * .7;
    }
  }
}

function mkPickup(x, y, kind, val) {
  const a = Math.random() * TAU, s = 40 + Math.random() * 50;
  return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, kind, val, life: 26, t: Math.random() * 6, r: 4 };
}

/* ---------- 弹丸 ---------- */
function mkProj(o) {
  const p = Object.assign({
    x: 0, y: 0, vx: 0, vy: 0, r: 3, dmg: 10, el: 'none', friendly: true,
    life: 2.4, pierce: 0, hitSet: null, homing: 0, trail: true, col: '#fff',
    size: 3, shape: 'orb', spin: 0, rot: 0, grav: 0, wallBounce: 0, skill: false, kb: 40
  }, o);
  p.hitSet = new Set();
  G.projectiles.push(p);
  return p;
}

/* ---------- 区域效果 ---------- */
function mkArea(o) {
  const a = Object.assign({
    x: 0, y: 0, r: 30, life: 3, max: 3, dps: 10, el: 'fire', friendly: true,
    col: PAL.fire, tick: 0, interval: .35, kind: 'cloud', slow: 0, solid: false
  }, o);
  a.max = a.life;
  G.areas.push(a);
  return a;
}

/* ---------- 通用移动碰撞 ---------- */
function moveEnt(e, dt, room, fly) {
  const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
  if (fly) { e.x = clamp(nx, TILE, room.w * TILE - TILE); e.y = clamp(ny, TILE, room.h * TILE - TILE); return; }
  const r = e.r * 0.8;
  // X
  let bx = false;
  for (const oy of [-r, 0, r]) if (isSolid(room, nx + sign(e.vx) * r, e.y + oy)) bx = true;
  if (!bx) e.x = nx; else e.vx *= -0.15;
  // Y
  let by = false;
  for (const ox of [-r, 0, r]) if (isSolid(room, e.x + ox, ny + sign(e.vy) * r)) by = true;
  if (!by) e.y = ny; else e.vy *= -0.15;
  // 冰墙等实体障碍
  for (const a of G.areas) {
    if (!a.solid) continue;
    const d = dist(e.x, e.y, a.x, a.y);
    if (d < a.r + e.r) {
      const ang = angTo(a.x, a.y, e.x, e.y);
      e.x = a.x + Math.cos(ang) * (a.r + e.r);
      e.y = a.y + Math.sin(ang) * (a.r + e.r);
    }
  }
}

/* =========================================================
   玩家
   ========================================================= */
class Player {
  constructor() {
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.r = 6;
    this.baseHp = 100; this.maxHp = 100; this.hp = 100;
    this.weapon = WEAPONS[0];
    this.cores = [null, null];
    this.coreCd = [0, 0, 0];
    this.coreLvl = {};
    this.relics = [];
    this.gold = 60;
    this.face = 1; this.aim = 0;
    this.dashT = 0; this.dashCd = 0; this.dashCharge = 1; this.dashMax = 1; this.dashRegen = 0;
    this.atkCd = 0; this.comboIdx = 0; this.comboT = 0;
    this.invuln = 0; this.flash = 0;
    this.shield = 0; this.shieldMax = 0; this.autoShieldT = 0;
    this.statuses = {};
    this.anim = 0; this.walkT = 0;
    this.buffs = {};
    this.killStacks = 0;
    this.usedRevive = false;
    this.st = {};
    this.recalc();
    this.hp = this.maxHp;
  }
  recalc() {
    const s = {
      dmgMul: 0, atkSpeed: 0, moveSpeed: 0, maxHp: 0, critChance: 0.05, critMul: 1.6,
      dashCd: 0, dashCharges: 0, cdr: 0, lifesteal: 0, armor: 0, pickup: 0, goldMul: 0,
      thorns: 0, statusDur: 0, elemDmg: { fire: 0, frost: 0, volt: 0, rot: 0, void: 0, blood: 0, none: 0 },
      explodeOnKill: 0, chainOnHit: 0, killHeal: 0, extraProj: 0, blastMul: 0, kb: 0,
      reactMul: 0, resonMul: 0, coreSlot: 0, echoHit: 0, hitCdr: 0, autoShield: 0,
      dashSlow: 0, dashEcho: 0, dashLen: 0, lowHpDmg: 0, execHigh: 0, revive: 0,
      shopDisc: 0, roomHeal: 0, coreLvl: 0, bothReson: 0, killStack: 0, rotStack: 0
    };
    const add = mods => {
      if (!mods) return;
      for (const k in mods) {
        if (k === 'elemDmg') { for (const e in mods.elemDmg) s.elemDmg[e] = (s.elemDmg[e] || 0) + mods.elemDmg[e]; }
        else s[k] = (s[k] || 0) + mods[k];
      }
    };
    for (const rid of this.relics) add(RELIC_BY_ID[rid] && RELIC_BY_ID[rid].mods);
    for (const c of this.cores) if (c) add(CORE_BY_ID[c].mods);
    // 共鸣
    const eq = this.cores.filter(Boolean).map(id => CORE_BY_ID[id]);
    this.reson = null;
    if (eq.length >= 2) {
      const m = 1 + s.resonMul;
      if (eq[0].el === eq[1].el) {
        s.elemDmg[eq[0].el] += 0.25 * m;
        this.reson = { type: 'same', text: `${ELEM[eq[0].el].name}共鸣：该元素伤害 +${Math.round(25 * m)}%`, col: ELEM[eq[0].el].color };
        if (s.bothReson) { s.dmgMul += .08; s.cdr += .10; }
      } else {
        s.dmgMul += 0.08 * m; s.cdr += 0.10 * m;
        this.reson = { type: 'mix', text: `异元共鸣：全伤害 +${Math.round(8 * m)}%，冷却 -${Math.round(10 * m)}%`, col: PAL.embH };
        if (s.bothReson) s.elemDmg[eq[0].el] += .25;
      }
    }
    if (s.killStack) s.dmgMul += s.killStack * (this.killStacks || 0);
    this.st = s;
    this.maxHp = Math.max(20, this.baseHp + s.maxHp);
    this.hp = Math.min(this.hp, this.maxHp);
    this.dashMax = 1 + s.dashCharges;
    this.slots = 2 + s.coreSlot;
    if (this.cores.length < this.slots) while (this.cores.length < this.slots) this.cores.push(null);
  }
  coreLevel(id) { return Math.min(3, (this.coreLvl[id] || 1) + this.st.coreLvl); }
  heal(v, silent) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + v);
    if (!silent && this.hp > before) { popText(this.x, this.y - 20, '+' + Math.round(this.hp - before), '#6fe08a'); }
  }
  reduceCd(v) { for (let i = 0; i < this.coreCd.length; i++) this.coreCd[i] = Math.max(0, this.coreCd[i] - v); }
  dmgOut(base, el) {
    let d = base * (1 + this.st.dmgMul) * (1 + (this.st.elemDmg[el] || 0));
    if (this.buffs.bloodpact) d *= 1.55;
    if (this.st.lowHpDmg && this.hp < this.maxHp * .4) d *= (1 + this.st.lowHpDmg);
    return d;
  }
  rollCrit() {
    const c = clamp(this.st.critChance + (this.weapon.critAdd || 0), 0, 0.95);
    return Math.random() < c;
  }

  update(dt, room) {
    // 计时器
    this.atkCd -= dt; this.invuln -= dt; this.flash -= dt;
    this.comboT -= dt; if (this.comboT <= 0) this.comboIdx = 0;
    for (let i = 0; i < this.coreCd.length; i++) this.coreCd[i] = Math.max(0, this.coreCd[i] - dt);
    for (const k in this.buffs) { this.buffs[k] -= dt; if (this.buffs[k] <= 0) delete this.buffs[k]; }
    if (this.dashCharge < this.dashMax) {
      this.dashRegen -= dt;
      if (this.dashRegen <= 0) { this.dashCharge++; this.dashRegen = 0.85 * (1 + this.st.dashCd); }
    }
    if (this.st.autoShield) {
      this.autoShieldT -= dt;
      if (this.autoShieldT <= 0) { this.autoShieldT = 12; this.addShield(this.st.autoShield); }
    }
    // 状态
    tickStatuses(this, dt, true);

    // 瞄准
    this.aim = angTo(this.x - G.cam.x, this.y - G.cam.y, Input.mx, Input.my);
    if (Math.abs(Math.cos(this.aim)) > 0.25) this.face = Math.cos(this.aim) > 0 ? 1 : -1;

    // 移动
    let mx = 0, my = 0;
    if (Input.down('KeyA', 'ArrowLeft')) mx--;
    if (Input.down('KeyD', 'ArrowRight')) mx++;
    if (Input.down('KeyW', 'ArrowUp')) my--;
    if (Input.down('KeyS', 'ArrowDown')) my++;
    const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    let spd = 92 * (1 + this.st.moveSpeed);
    const chill = this.statuses.chill; if (chill) spd *= (1 - STATUS.chill.slow * .6);
    if (this.statuses.freeze || this.statuses.stun) { mx = my = 0; }

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.invuln = Math.max(this.invuln, 0.02);
      const dspd = 300 * (1 + this.st.dashLen);
      this.vx = Math.cos(this.dashAng) * dspd; this.vy = Math.sin(this.dashAng) * dspd;
      if (Math.random() < .7) part(this.x, this.y - 4, { vx: RND.range(-10, 10), vy: RND.range(-16, -4), life: .35, col: PAL.cl, size: 2, glow: false });
    } else {
      this.vx = lerp(this.vx, mx * spd, 1 - Math.pow(0.0008, dt));
      this.vy = lerp(this.vy, my * spd, 1 - Math.pow(0.0008, dt));
      if (mx || my) {
        this.walkT += dt * 10;
        if (Math.random() < .12) part(this.x + RND.range(-3, 3), this.y, { vx: 0, vy: -6, life: .3, col: '#6a6f8a', size: 1, glow: false });
      } else this.walkT = lerp(this.walkT, 0, .2);
    }
    moveEnt(this, dt, room, false);

    // 冲刺
    if (Input.hit('Space') && this.dashCharge > 0 && this.dashT <= 0) {
      this.dashCharge--;
      this.dashRegen = 0.85 * (1 + this.st.dashCd);
      this.dashT = 0.17;
      this.dashAng = (mx || my) ? Math.atan2(my, mx) : this.aim;
      this.invuln = 0.30;
      Audio2.sfx('dash');
      burst(this.x, this.y, 10, [PAL.cl, PAL.cw], { spd: 60, life: .4 });
      if (this.st.dashSlow) G.slowmo = Math.max(G.slowmo, this.st.dashSlow);
      if (this.st.dashEcho) {
        const px = this.x, py = this.y;
        setTimeout(() => {
          if (!G || !G.player) return;
          ring(px, py, 3, 34, PAL.void_, .3, 2);
          for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, px, py) < 34 + e.r)
            hurtEnemy(e, this.dmgOut(26 + G.depthTotal * 4, 'void'), { el: 'void', kb: { a: angTo(px, py, e.x, e.y), force: 70 } });
        }, 220);
      }
    }

    // 攻击
    if ((Input.mdown) && this.atkCd <= 0 && !this.statuses.freeze && !this.statuses.stun) this.attack();

    // 芯核
    const keys = [['KeyE'], ['KeyQ'], ['KeyR']];
    for (let i = 0; i < this.slots; i++) {
      const trigger = Input.hit(...keys[i]) || (i === 0 && Input.rpressed);
      if (trigger) this.useCore(i);
    }

    // 危险地形
    if (isHazard(room, this.x, this.y) && this.dashT <= 0) {
      this.hazT = (this.hazT || 0) - dt;
      if (this.hazT <= 0) {
        this.hazT = .5;
        const H = BIOMES[G.biome].hazard;
        this.hurt(H.dmg, { el: H.type, ignoreIfr: true });
      }
    }
  }

  attack() {
    const w = this.weapon;
    const rate = w.rate / (1 + this.st.atkSpeed);
    this.atkCd = rate;
    this.comboT = rate * 2.6;
    const combo = w.combo || 1;
    this.comboIdx = (this.comboIdx % combo) + 1;
    const last = this.comboIdx === combo && combo > 1;
    const el = w.el || 'none';
    const crit = this.rollCrit();
    let dmg = this.dmgOut(w.dmg * (last ? 1.8 : 1), el);
    if (crit) dmg *= this.st.critMul;

    if (w.kind === 'ranged') {
      Audio2.sfx('shoot');
      const n = 1 + this.st.extraProj;
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * 0.14;
        mkProj({
          x: this.x + Math.cos(this.aim) * 8, y: this.y - 4 + Math.sin(this.aim) * 8,
          vx: Math.cos(this.aim + spread) * w.pspeed, vy: Math.sin(this.aim + spread) * w.pspeed,
          dmg, el, crit, friendly: true, col: ELEM[el].color, size: 3, r: 4, life: 1.6, kb: w.kb,
          ox: this.x, oy: this.y, nearNerf: 0.7
        });
      }
      this.recoil = 0.1;
    } else {
      Audio2.sfx('swing');
      const arc = w.arc * (last ? 1.25 : 1), range = w.range + (last ? 6 : 0);
      slashFX(this.x, this.y - 4, this.aim, arc, range, last ? PAL.embH : (el === 'none' ? '#dfe6ff' : ELEM[el].color));
      this.swingT = 0.18; this.swingDir = this.comboIdx % 2 ? 1 : -1;
      const hitAny = [];
      const targets = G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []);
      for (const e of targets) {
        if (e.dead) continue;
        const d = dist(this.x, this.y - 4, e.x, e.y);
        if (d > range + e.r) continue;
        const a = angTo(this.x, this.y - 4, e.x, e.y);
        let da = Math.abs(((a - this.aim + Math.PI * 3) % TAU) - Math.PI);
        if (w.kind === 'thrust') { if (da > arc / 2) continue; }
        else if (da > arc / 2) continue;
        hitAny.push(e);
        if (!w.pierce && hitAny.length > 6) break;
      }
      for (const e of hitAny) {
        hurtEnemy(e, dmg, { el, crit, kb: { a: angTo(this.x, this.y, e.x, e.y), force: w.kb } });
        if (w.lifesteal) this.heal(dmg * w.lifesteal, true);
        if (w.shock && Math.random() < .25) applyStatus(e, 'stun', .7);
        this.onHitProc(e, dmg, el);
      }
      if (hitAny.length) { hitstop(last ? 0.055 : 0.03); shake(last ? 3 : 1.2); }
      if (last && w.shock) {
        ring(this.x, this.y, 6, 46, PAL.embH, .3, 3);
        for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, this.x, this.y) < 46 + e.r)
          hurtEnemy(e, dmg * .5, { el: 'none', kb: { a: angTo(this.x, this.y, e.x, e.y), force: 140 } });
      }
    }
  }

  onHitProc(e, dmg, el) {
    if (this.st.echoHit && Math.random() < this.st.echoHit) {
      setTimeout(() => { if (e && !e.dead && G) hurtEnemy(e, dmg * .6, { el, noStatus: true }); }, 90);
    }
    if (this.st.chainOnHit) {
      this.hitCount = (this.hitCount || 0) + 1;
      if (this.hitCount >= this.st.chainOnHit) {
        this.hitCount = 0;
        chainLightning(e.x, e.y, this.dmgOut(18 + G.depthTotal * 4, 'volt'), 3, new Set([e]));
      }
    }
  }

  useCore(slot) {
    const id = this.cores[slot];
    if (!id) return;
    if (this.coreCd[slot] > 0) { Audio2.sfx('ui'); return; }
    const core = CORE_BY_ID[id];
    const lvl = this.coreLevel(id);
    const cd = core.cd * (1 - clamp(this.st.cdr, 0, .7)) * (1 - (lvl - 1) * 0.12);
    this.coreCd[slot] = cd;
    this.coreCdMax = this.coreCdMax || {};
    this.coreCdMax[slot] = cd;
    castCore(core, lvl, this);
  }

  addShield(v) {
    this.shield = Math.max(this.shield, v);
    this.shieldMax = Math.max(this.shieldMax, v);
    ring(this.x, this.y - 6, 4, 20, PAL.frostL, .3, 2);
  }

  hurt(amount, opt = {}) {
    if (this.dead) return;
    if (this.invuln > 0 && !opt.ignoreIfr) return;
    let d = amount * (1 - clamp(this.st.armor, 0, .8));
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, d);
      this.shield -= absorbed; d -= absorbed;
      ring(this.x, this.y - 6, 6, 22, PAL.frostL, .25, 2);
      if (this.shield <= 0) {
        ring(this.x, this.y - 6, 4, 50, PAL.frostL, .4, 3);
        for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, this.x, this.y) < 50 + e.r)
          hurtEnemy(e, 40, { el: 'frost', kb: { a: angTo(this.x, this.y, e.x, e.y), force: 120 } });
      }
      if (d <= 0) return;
    }
    this.hp -= d;
    this.invuln = opt.ignoreIfr ? 0.2 : 0.7;
    this.flash = .3;
    shake(4); hitstop(.05);
    Audio2.sfx('hurt');
    G.hurtFlash = 1;
    popText(this.x, this.y - 22, '-' + Math.round(d), '#ff6b7d');
    burst(this.x, this.y - 6, 10, [PAL.blood, PAL.bloodL], { spd: 90, life: .4, grav: 160 });
    if (this.st.thorns && opt.from) {
      for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, this.x, this.y) < 46 + e.r)
        hurtEnemy(e, this.st.thorns, { el: 'none' });
      ring(this.x, this.y, 4, 46, PAL.m1a, .28, 2);
    }
    if (this.hp <= 0) {
      if (this.st.revive && !this.usedRevive) {
        this.usedRevive = true;
        this.hp = this.maxHp * .6; this.invuln = 2.2;
        ring(this.x, this.y, 4, 90, PAL.embH, .7, 4);
        burst(this.x, this.y, 40, [PAL.emb, PAL.embH], { spd: 180, life: 1 });
        popText(this.x, this.y - 30, '不死鸟余烬！', PAL.embH, true);
        Audio2.sfx('win');
        for (const e of G.enemies) if (!e.dead) hurtEnemy(e, 80, { el: 'fire' });
      } else {
        this.hp = 0; this.dead = true;
        G.setState('dead');
      }
    }
  }
}

/* ---------- 状态更新（玩家与敌人通用） ---------- */
function tickStatuses(e, dt, isPlayer) {
  if (!e.statuses) return;
  for (const k in e.statuses) {
    const s = e.statuses[k], S = STATUS[k];
    s.t -= dt;
    if (S.dps) {
      s.tick -= dt;
      if (s.tick <= 0) {
        s.tick = S.tick;
        const d = S.dps * S.tick * (s.stacks || 1) * (isPlayer ? 0.7 : (1 + G.depthTotal * .1));
        if (isPlayer) { e.hp -= d; if (e.hp <= 0 && !e.dead) { e.hp = 0; e.dead = true; G.setState('dead'); } }
        else { e.hp -= d; e.flash = Math.max(e.flash, .06); if (e.hp <= 0) killEnemy(e); }
        part(e.x + RND.range(-5, 5), e.y - 6, { vx: 0, vy: -22, life: .5, col: S.color, size: 2 });
      }
    }
    if (s.t <= 0) delete e.statuses[k];
  }
}

/* =========================================================
   技能实现
   ========================================================= */
function chainLightning(x, y, dmg, jumps, visited) {
  visited = visited || new Set();
  let cur = { x, y };
  for (let j = 0; j < jumps; j++) {
    let best = null, bd = 1e9;
    const cand = G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []);
    for (const e of cand) {
      if (e.dead || visited.has(e)) continue;
      const d = dist(cur.x, cur.y, e.x, e.y);
      if (d < 120 && d < bd) { bd = d; best = e; }
    }
    if (!best) break;
    visited.add(best);
    G.bolts.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y - 4, life: .18, max: .18, col: PAL.voltL });
    hurtEnemy(best, dmg * (1 + j * 0.15), { el: 'volt', skill: true });
    Audio2.sfx('volt');
    cur = { x: best.x, y: best.y };
  }
}

function castCore(core, lvl, P) {
  const L = lvl, dep = G.depthTotal;
  const S = v => v * (1 + (L - 1) * 0.3) * (1 + dep * 0.10);
  const aim = P.aim;
  const tx = G.cam.x + Input.mx, ty = G.cam.y + Input.my;
  Audio2.sfx('skill');
  switch (core.id) {
    case 'flamejet': {
      P.channel = { type: 'flame', t: 1.2, dmg: S(26), ang: aim };
      Audio2.sfx('fire');
      break;
    }
    case 'meteor': {
      const r = 52 * (1 + P.st.blastMul);
      G.telegraphs.push({
        x: tx, y: ty, r, t: .7, max: .7, col: PAL.fire, onEnd: () => {
          ring(tx, ty, 6, r, PAL.fireL, .4, 4);
          burst(tx, ty, 34, [PAL.fire, PAL.fireL, '#fff'], { spd: 200, life: .7 });
          shake(7); Audio2.sfx('explode');
          for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []))
            if (!e.dead && dist(e.x, e.y, tx, ty) < r + e.r)
              hurtEnemy(e, P.dmgOut(S(95), 'fire'), { el: 'fire', skill: true, kb: { a: angTo(tx, ty, e.x, e.y), force: 130 } });
          mkArea({ x: tx, y: ty, r: r * .8, life: 4, dps: S(22), el: 'fire', col: PAL.fire });
        }
      });
      break;
    }
    case 'nova': {
      const r = 76 * (1 + P.st.blastMul);
      ring(P.x, P.y, 6, r, PAL.frostL, .42, 4);
      burst(P.x, P.y, 30, [PAL.frost, PAL.frostL], { spd: 170, life: .6 });
      Audio2.sfx('ice'); shake(4);
      for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []))
        if (!e.dead && dist(e.x, e.y, P.x, P.y) < r + e.r) {
          hurtEnemy(e, P.dmgOut(S(58), 'frost'), { el: 'frost', skill: true, kb: { a: angTo(P.x, P.y, e.x, e.y), force: 150 } });
          if (L >= 2) applyStatus(e, 'freeze', 0.8 + L * .25);
        }
      break;
    }
    case 'icewall': {
      const d = 40;
      for (let i = -1; i <= 1; i++) {
        const a = aim + i * 0.38;
        mkArea({
          x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, r: 13, life: 6 + L, dps: 0,
          el: 'frost', col: PAL.frost, kind: 'wall', solid: true
        });
      }
      Audio2.sfx('ice');
      break;
    }
    case 'chain': {
      chainLightning(P.x, P.y, P.dmgOut(S(38), 'volt'), 4 + L * 2);
      break;
    }
    case 'voltdash': {
      const d = 110 + L * 15;
      const ex = P.x + Math.cos(aim) * d, ey = P.y + Math.sin(aim) * d;
      G.bolts.push({ x1: P.x, y1: P.y - 4, x2: ex, y2: ey - 4, life: .22, max: .22, col: PAL.voltL, w: 3 });
      for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : [])) {
        if (e.dead) continue;
        const t = clamp(((e.x - P.x) * Math.cos(aim) + (e.y - P.y) * Math.sin(aim)) / d, 0, 1);
        const px = P.x + Math.cos(aim) * d * t, py = P.y + Math.sin(aim) * d * t;
        if (dist(px, py, e.x, e.y) < 18 + e.r) hurtEnemy(e, P.dmgOut(S(52), 'volt'), { el: 'volt', skill: true });
      }
      let nx = P.x, ny = P.y;
      for (let s = 0; s <= d; s += 4) {
        const cx2 = P.x + Math.cos(aim) * s, cy2 = P.y + Math.sin(aim) * s;
        if (isSolid(G.room, cx2, cy2)) break;
        nx = cx2; ny = cy2;
      }
      P.x = nx; P.y = ny; P.invuln = Math.max(P.invuln, .25);
      burst(nx, ny, 16, [PAL.volt, PAL.voltL], { spd: 140 });
      Audio2.sfx('volt');
      break;
    }
    case 'sporecloud': {
      const p = mkProj({
        x: P.x, y: P.y - 4, vx: Math.cos(aim) * 170, vy: Math.sin(aim) * 170, dmg: P.dmgOut(S(18), 'rot'),
        el: 'rot', col: PAL.rot, size: 4, r: 5, life: .55, skill: true, grav: 60,
        onEnd: (pr) => {
          mkArea({ x: pr.x, y: pr.y, r: 46 + L * 6, life: 6, dps: P.dmgOut(S(20), 'rot'), el: 'rot', col: PAL.rot, slow: .3 });
          burst(pr.x, pr.y, 20, [PAL.rot, PAL.rotL], { spd: 90 });
          Audio2.sfx('rot');
        }
      });
      break;
    }
    case 'boneblades': {
      const n = 4 + L;
      for (let i = 0; i < n; i++) {
        const a = aim + (i - (n - 1) / 2) * 0.34;
        mkProj({
          x: P.x, y: P.y - 4, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190,
          dmg: P.dmgOut(S(26), 'rot'), el: 'rot', col: PAL.rotL, size: 3, r: 4, life: 2.2,
          homing: 3.2, shape: 'blade', skill: true, pierce: 1
        });
      }
      break;
    }
    case 'boomerang': {
      mkProj({
        x: P.x, y: P.y - 4, vx: Math.cos(aim) * 230, vy: Math.sin(aim) * 230,
        dmg: P.dmgOut(S(44), 'none'), el: 'none', col: PAL.steelL, size: 6, r: 8, life: 2.6,
        shape: 'disc', spin: 22, pierce: 99, boomerang: 0.5, skill: true, kb: 80
      });
      break;
    }
    case 'quake': {
      shake(9); Audio2.sfx('explode');
      for (let k = 0; k < 3; k++) {
        setTimeout(() => {
          if (!G || !G.player) return;
          const r = 44 + k * 30;
          ring(P.x, P.y, r - 26, r, PAL.embH, .34, 3);
          for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []))
            if (!e.dead && Math.abs(dist(e.x, e.y, P.x, P.y) - r) < 26)
              hurtEnemy(e, P.dmgOut(S(40), 'none'), { el: 'none', skill: true, kb: { a: angTo(P.x, P.y, e.x, e.y), force: 190 } });
        }, k * 130);
      }
      break;
    }
    case 'phantom': {
      const ang2 = aim;
      let d = Math.min(dist(P.x, P.y, tx, ty), 130);
      let nx = P.x, ny = P.y;
      for (let s = 0; s <= d; s += 4) {
        const cx2 = P.x + Math.cos(ang2) * s, cy2 = P.y + Math.sin(ang2) * s;
        if (isSolid(G.room, cx2, cy2)) break;
        nx = cx2; ny = cy2;
      }
      G.afterimages.push({ x: P.x, y: P.y, life: .4, max: .4, face: P.face });
      P.x = nx; P.y = ny; P.invuln = Math.max(P.invuln, .3);
      ring(nx, ny, 3, 44, PAL.void_, .3, 3);
      burst(nx, ny, 18, [PAL.void_, PAL.voidL], { spd: 130 });
      for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []))
        if (!e.dead && dist(e.x, e.y, nx, ny) < 44 + e.r)
          hurtEnemy(e, P.dmgOut(S(46), 'void'), { el: 'void', skill: true });
      break;
    }
    case 'bulwark': {
      P.addShield(S(70));
      popText(P.x, P.y - 26, '壁垒', PAL.frostL);
      break;
    }
    case 'bloodpact': {
      const cost = P.hp * .15;
      P.hp = Math.max(1, P.hp - cost);
      P.buffs.bloodpact = 8;
      burst(P.x, P.y, 24, [PAL.blood, PAL.bloodL], { spd: 120 });
      popText(P.x, P.y - 26, '血契！', PAL.bloodL, true);
      break;
    }
    case 'emberling': {
      for (let i = 0; i < 1 + L; i++) {
        G.minions.push({
          x: P.x + RND.range(-14, 14), y: P.y + RND.range(-10, 10), vx: 0, vy: 0, r: 5,
          life: 14, t: 0, atkCd: 0, dmg: P.dmgOut(S(20), 'fire'), anim: Math.random() * 6
        });
      }
      Audio2.sfx('fire');
      break;
    }
    case 'timefield': {
      mkArea({ x: P.x, y: P.y, r: 96, life: 5, dps: 0, el: 'void', col: PAL.void_, kind: 'time', slow: .7 });
      Audio2.sfx('ui');
      popText(P.x, P.y - 26, '时滞领域', PAL.voidL, true);
      break;
    }
    case 'riftbeam': {
      P.channel = { type: 'beam', t: .35, charge: true, dmg: S(150), ang: aim };
      break;
    }
  }
}

/* ---------- 通道类技能（喷火/射线）逐帧处理 ---------- */
function updateChannel(P, dt) {
  if (!P.channel) return;
  const ch = P.channel;
  ch.t -= dt;
  if (ch.type === 'flame') {
    ch.ang = angLerp(ch.ang, P.aim, .18);
    const len = 74;
    for (let i = 0; i < 3; i++) {
      const a = ch.ang + RND.range(-.3, .3), d = RND.range(10, len);
      part(P.x + Math.cos(a) * d, P.y - 4 + Math.sin(a) * d, {
        vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 10, life: .4, size: RND.int(2, 4),
        col: RND.chance(.5) ? PAL.fire : PAL.fireL, drag: .93
      });
    }
    ch.tick = (ch.tick || 0) - dt;
    if (ch.tick <= 0) {
      ch.tick = .16;
      for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : [])) {
        if (e.dead) continue;
        const d = dist(P.x, P.y, e.x, e.y);
        if (d > len + e.r) continue;
        const da = Math.abs(((angTo(P.x, P.y, e.x, e.y) - ch.ang + Math.PI * 3) % TAU) - Math.PI);
        if (da > .45) continue;
        hurtEnemy(e, P.dmgOut(ch.dmg * .16, 'fire'), { el: 'fire', skill: true });
      }
    }
    if (ch.t <= 0) P.channel = null;
  } else if (ch.type === 'beam') {
    if (ch.charge) {
      part(P.x + RND.range(-20, 20), P.y - 4 + RND.range(-20, 20), { vx: 0, vy: 0, life: .2, col: PAL.voidL, size: 2 });
      if (ch.t <= 0) {
        ch.charge = false; ch.t = .3;
        ch.ang = P.aim;
        const len = 600;
        G.beams.push({ x: P.x, y: P.y - 4, ang: ch.ang, len, life: .3, max: .3, col: PAL.voidL, w: 7 });
        Audio2.sfx('explode'); shake(6);
        for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : [])) {
          if (e.dead) continue;
          const t = ((e.x - P.x) * Math.cos(ch.ang) + (e.y - P.y) * Math.sin(ch.ang));
          if (t < 0) continue;
          const px = P.x + Math.cos(ch.ang) * t, py = P.y + Math.sin(ch.ang) * t;
          if (dist(px, py, e.x, e.y) < 16 + e.r) hurtEnemy(e, P.dmgOut(ch.dmg, 'void'), { el: 'void', skill: true });
        }
      }
    } else if (ch.t <= 0) P.channel = null;
  }
}

/* =========================================================
   敌人
   ========================================================= */
function spawnEnemy(key, x, y, immediate) {
  const def = ENEMIES[key];
  const scale = 1 + G.depthTotal * 0.22 + G.floorIdx * 0.06;
  const e = {
    key, def, art: ART[def.art], name: def.name,
    x, y, vx: 0, vy: 0, r: def.r, col: BIOMES[G.biome].accent,
    maxHp: Math.round(def.hp * scale), hp: Math.round(def.hp * scale),
    dmg: def.dmg * (1 + G.depthTotal * 0.16),
    spd: def.spd, armor: def.armor || 0, gold: def.gold,
    dead: false, flash: 0, invuln: immediate ? 0 : .3, statuses: {},
    t: Math.random() * 10, state: 'idle', stateT: 0, anim: Math.random() * 6,
    face: 1, scale: 1, spawnT: immediate ? 0 : .45, heavy: !!def.heavy, fly: !!def.fly
  };
  G.enemies.push(e);
  return e;
}

function makeElite(e) {
  e.elite = true;
  e.maxHp = Math.round(e.maxHp * 2.6); e.hp = e.maxHp;
  e.dmg *= 1.5; e.scale = 1.32; e.r *= 1.25; e.armor += .15;
  e.gold = Math.round(e.gold * 3);
  e.art = tint(e.art, PAL.void_, .38);
  return e;
}

function updateEnemy(e, dt, room) {
  const P = G.player;
  e.t += dt; e.anim += dt;
  e.flash -= dt; e.invuln -= dt;
  if (e.spawnT > 0) { e.spawnT -= dt; return; }
  tickStatuses(e, dt, false);
  if (e.dead) return;

  let slowMul = 1;
  if (e.statuses.chill) slowMul *= (1 - STATUS.chill.slow);
  if (e.statuses.void) slowMul *= (1 - STATUS.void.slow);
  for (const a of G.areas) if (a.kind === 'time' && dist(a.x, a.y, e.x, e.y) < a.r) slowMul *= (1 - a.slow);
  for (const a of G.areas) if (a.slow && a.kind === 'cloud' && dist(a.x, a.y, e.x, e.y) < a.r) slowMul *= (1 - a.slow);
  const frozen = e.statuses.freeze || e.statuses.stun;

  const dp = dist(e.x, e.y, P.x, P.y);
  const ap = angTo(e.x, e.y, P.x, P.y);
  if (Math.abs(Math.cos(ap)) > .2) e.face = Math.cos(ap) > 0 ? 1 : -1;

  const ai = e.def.ai;
  const seek = (mul = 1) => {
    e.vx = lerp(e.vx, Math.cos(ap) * e.spd * mul * slowMul, .12);
    e.vy = lerp(e.vy, Math.sin(ap) * e.spd * mul * slowMul, .12);
  };
  const keepDist = (want) => {
    const m = dp < want ? -1 : (dp > want + 26 ? 1 : 0);
    e.vx = lerp(e.vx, Math.cos(ap) * e.spd * m * slowMul, .1);
    e.vy = lerp(e.vy, Math.sin(ap) * e.spd * m * slowMul, .1);
    // 侧移
    e.vx += Math.cos(ap + Math.PI / 2) * e.spd * .35 * Math.sin(e.t * 1.3) * slowMul * .1;
    e.vy += Math.sin(ap + Math.PI / 2) * e.spd * .35 * Math.sin(e.t * 1.3) * slowMul * .1;
  };
  const shoot = (spd, dmgMul = 1, ang = ap, el) => {
    mkProj({
      x: e.x, y: e.y - 4, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      dmg: e.dmg * dmgMul, el: el || e.def.el, friendly: false, r: 4, size: 3,
      col: ELEM[el || e.def.el].color, life: 3.2
    });
    Audio2.sfx('ebullet');
  };

  if (frozen) { e.vx *= .8; e.vy *= .8; }
  else switch (ai) {
    case 'charger': {
      if (e.state === 'idle') {
        seek(1);
        if (dp < 74) { e.state = 'wind'; e.stateT = .45; }
      } else if (e.state === 'wind') {
        e.vx *= .82; e.vy *= .82; e.stateT -= dt;
        e.chargeAng = ap;
        if (e.stateT <= 0) { e.state = 'charge'; e.stateT = .48; Audio2.sfx('swing'); }
      } else if (e.state === 'charge') {
        e.stateT -= dt;
        e.vx = Math.cos(e.chargeAng) * (e.def.chargeSpd || 130) * slowMul;
        e.vy = Math.sin(e.chargeAng) * (e.def.chargeSpd || 130) * slowMul;
        if (dp < e.r + P.r + 4) { P.hurt(e.dmg, { from: e }); e.state = 'rest'; e.stateT = .7; }
        if (e.stateT <= 0) { e.state = 'rest'; e.stateT = .55; }
      } else { e.vx *= .86; e.vy *= .86; e.stateT -= dt; if (e.stateT <= 0) e.state = 'idle'; }
      break;
    }
    case 'biter': {
      if (e.state === 'idle') {
        seek(1);
        if (dp < 100) { e.state = 'wind'; e.stateT = .38; }
      } else if (e.state === 'wind') {
        e.vx *= .8; e.vy *= .8; e.stateT -= dt; e.chargeAng = ap;
        if (e.stateT <= 0) { e.state = 'charge'; e.stateT = .55; }
      } else if (e.state === 'charge') {
        e.stateT -= dt;
        e.vx = Math.cos(e.chargeAng) * (e.def.chargeSpd || 180) * slowMul;
        e.vy = Math.sin(e.chargeAng) * (e.def.chargeSpd || 180) * slowMul;
        if (dp < e.r + P.r + 5) { P.hurt(e.dmg, { from: e }); applyStatus(P, 'chill', 1.6); e.state = 'rest'; e.stateT = .8; }
        if (e.stateT <= 0) { e.state = 'rest'; e.stateT = .6; }
      } else { e.vx *= .85; e.vy *= .85; e.stateT -= dt; if (e.stateT <= 0) e.state = 'idle'; }
      break;
    }
    case 'exploder': {
      seek(1.25);
      if (dp < 34 && e.state !== 'fuse') { e.state = 'fuse'; e.stateT = e.def.fuse; }
      if (e.state === 'fuse') {
        e.stateT -= dt;
        e.scale = 1 + Math.sin(e.t * 30) * .16;
        if (e.stateT <= 0) {
          ring(e.x, e.y, 4, 46, PAL.rotL, .34, 3);
          burst(e.x, e.y, 24, [PAL.rot, PAL.rotL], { spd: 150 });
          Audio2.sfx('explode'); shake(4);
          if (dp < 46 + P.r) { P.hurt(e.def.blast, { from: e }); applyStatus(P, 'rot', 3); }
          mkArea({ x: e.x, y: e.y, r: 34, life: 3, dps: 8, el: 'rot', col: PAL.rot, friendly: false });
          killEnemy(e);
        }
      }
      break;
    }
    case 'shooter': {
      keepDist(e.def.keep);
      e.shotT = (e.shotT || RND.range(0, 1)) - dt;
      if (e.shotT <= 0 && dp < 200) { e.shotT = e.def.shotCd; shoot(e.def.pspd); }
      break;
    }
    case 'burst': {
      keepDist(e.def.keep);
      e.shotT = (e.shotT || RND.range(0, 1.4)) - dt;
      if (e.shotT <= 0 && dp < 220) {
        e.shotT = e.def.shotCd;
        for (let i = 0; i < e.def.burst; i++) setTimeout(() => { if (!e.dead && G) shoot(e.def.pspd, 1, angTo(e.x, e.y, P.x, P.y)); }, i * 130);
      }
      break;
    }
    case 'caster': {
      keepDist(e.def.keep);
      e.shotT = (e.shotT || RND.range(0, 1.6)) - dt;
      if (e.shotT <= 0 && dp < 240) {
        e.shotT = e.def.shotCd;
        const n = 5;
        for (let i = 0; i < n; i++) shoot(e.def.pspd, .8, ap + (i - (n - 1) / 2) * .22, 'frost');
      }
      break;
    }
    case 'shielder': {
      e.shielded = Math.abs(((ap - Math.atan2(e.vy, e.vx) + Math.PI * 3) % TAU) - Math.PI) < 1.0;
      seek(1);
      if (dp < e.r + P.r + 6) {
        e.atkT = (e.atkT || 0) - dt;
        if (e.atkT <= 0) { e.atkT = 1.1; P.hurt(e.dmg, { from: e }); slashFX(e.x, e.y - 4, ap, 1.6, 24, '#ff9a9a'); }
      }
      break;
    }
    case 'burrower': {
      if (e.state === 'idle') {
        e.stateT -= dt;
        seek(.55);
        if (e.stateT <= 0) { e.state = 'under'; e.stateT = 1.1; burst(e.x, e.y, 12, [BIOMES[G.biome].accent], { spd: 70 }); }
      } else if (e.state === 'under') {
        e.stateT -= dt; e.vx = Math.cos(ap) * 130 * slowMul; e.vy = Math.sin(ap) * 130 * slowMul;
        if (Math.random() < .3) part(e.x, e.y, { vx: 0, vy: -10, life: .4, col: BIOMES[G.biome].accent, size: 2, glow: false });
        if (e.stateT <= 0 || dp < 20) {
          e.state = 'burst'; e.stateT = .5;
          ring(e.x, e.y, 3, 34, BIOMES[G.biome].accent2, .3, 3);
          if (dp < 34 + P.r) P.hurt(e.dmg, { from: e });
          Audio2.sfx('explode');
        }
      } else { e.vx *= .85; e.vy *= .85; e.stateT -= dt; if (e.stateT <= 0) { e.state = 'idle'; e.stateT = 1.6; } }
      break;
    }
    case 'orbiter': {
      const want = 44;
      const orbit = ap + Math.PI / 2 * (e.dirSign || (e.dirSign = Math.random() < .5 ? 1 : -1));
      const rad = dp < want ? ap + Math.PI : ap;
      e.vx = lerp(e.vx, (Math.cos(rad) * .6 + Math.cos(orbit) * .9) * e.spd * slowMul, .09);
      e.vy = lerp(e.vy, (Math.sin(rad) * .6 + Math.sin(orbit) * .9) * e.spd * slowMul, .09);
      e.atkT = (e.atkT || RND.range(0, 2)) - dt;
      if (e.atkT <= 0 && dp < 70) {
        e.atkT = 2.2;
        e.state = 'slam'; e.stateT = .4;
        ring(e.x, e.y, 2, 30, PAL.volt, .3, 2);
        setTimeout(() => {
          if (e.dead || !G) return;
          if (dist(e.x, e.y, P.x, P.y) < 32 + P.r) { P.hurt(e.dmg, { from: e }); applyStatus(P, 'shock', 2); }
          burst(e.x, e.y, 10, [PAL.volt], { spd: 90 });
        }, 380);
      }
      break;
    }
    case 'blinker': {
      e.blinkT = (e.blinkT || RND.range(.5, 2)) - dt;
      if (e.state === 'strike') {
        e.stateT -= dt; e.vx *= .8; e.vy *= .8;
        if (e.stateT <= 0) e.state = 'idle';
      } else if (e.blinkT <= 0) {
        e.blinkT = RND.range(2.2, 3.4);
        const a = Math.random() * TAU, d = 30;
        const nx = clamp(P.x + Math.cos(a) * d, TILE * 2, (room.w - 2) * TILE);
        const ny = clamp(P.y + Math.sin(a) * d, TILE * 2, (room.h - 2) * TILE);
        if (!isSolid(room, nx, ny)) {
          burst(e.x, e.y, 12, [PAL.frost, PAL.frostL], { spd: 90 });
          e.x = nx; e.y = ny;
          burst(e.x, e.y, 12, [PAL.frostL], { spd: 90 });
          e.state = 'strike'; e.stateT = .5;
          setTimeout(() => {
            if (e.dead || !G) return;
            slashFX(e.x, e.y - 4, angTo(e.x, e.y, P.x, P.y), 1.5, 28, PAL.frostL);
            if (dist(e.x, e.y, P.x, P.y) < 30 + P.r) P.hurt(e.dmg, { from: e });
          }, 320);
        }
      } else keepDist(60);
      break;
    }
    case 'splitter': {
      seek(.85);
      e.atkT = (e.atkT || RND.range(0, 2)) - dt;
      if (e.atkT <= 0 && dp < 150) {
        e.atkT = 2.6;
        for (let i = 0; i < 3; i++) shoot(90, .7, ap + (i - 1) * .5, 'void');
      }
      if (dp < e.r + P.r + 2) { e.hitT = (e.hitT || 0) - dt; if (e.hitT <= 0) { e.hitT = 1; P.hurt(e.dmg * .6, { from: e }); } }
      break;
    }
    default: seek(1);
  }

  // 分离（避免堆叠）
  for (const o of G.enemies) {
    if (o === e || o.dead) continue;
    const d = dist(e.x, e.y, o.x, o.y);
    if (d < e.r + o.r && d > 0.01) {
      const a = angTo(o.x, o.y, e.x, e.y), push = (e.r + o.r - d) * 2.2;
      e.vx += Math.cos(a) * push; e.vy += Math.sin(a) * push;
    }
  }

  moveEnt(e, dt, room, e.fly);
  e.vx *= Math.pow(.02, dt); e.vy *= Math.pow(.02, dt);
  e.x = clamp(e.x, TILE + e.r, (room.w - 1) * TILE - e.r);
  e.y = clamp(e.y, TILE + e.r, (room.h - 1) * TILE - e.r);

  // 接触伤害（冲锋类以外）
  if (['shielder', 'charger', 'biter', 'exploder', 'burrower'].indexOf(ai) < 0 && dp < e.r + P.r) {
    e.touchT = (e.touchT || 0) - dt;
    if (e.touchT <= 0) { e.touchT = .8; P.hurt(e.dmg * .5, { from: e }); }
  }
}

/* =========================================================
   仆从
   ========================================================= */
function updateMinion(m, dt, room) {
  const P = G.player;
  m.life -= dt; m.t += dt; m.anim += dt;
  if (m.life <= 0) { m.dead = true; burst(m.x, m.y, 10, [PAL.emb], { spd: 60 }); return; }
  let target = null, bd = 1e9;
  for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : [])) {
    if (e.dead) continue;
    const d = dist(m.x, m.y, e.x, e.y);
    if (d < bd) { bd = d; target = e; }
  }
  if (target && bd < 170) {
    const a = angTo(m.x, m.y, target.x, target.y);
    m.vx = lerp(m.vx, Math.cos(a) * 120, .1); m.vy = lerp(m.vy, Math.sin(a) * 120, .1);
    m.atkCd -= dt;
    if (bd < 18 && m.atkCd <= 0) {
      m.atkCd = .7;
      hurtEnemy(target, m.dmg, { el: 'fire', kb: { a, force: 20 } });
      burst(m.x, m.y, 6, [PAL.emb, PAL.fireL], { spd: 70 });
    }
  } else {
    const a = angTo(m.x, m.y, P.x, P.y), d = dist(m.x, m.y, P.x, P.y);
    const s = d > 34 ? 110 : 0;
    m.vx = lerp(m.vx, Math.cos(a) * s, .08); m.vy = lerp(m.vy, Math.sin(a) * s, .08);
  }
  moveEnt(m, dt, room, true);
  if (Math.random() < .4) part(m.x + RND.range(-3, 3), m.y + RND.range(-3, 3), { vx: 0, vy: -14, life: .4, col: RND.chance(.5) ? PAL.emb : PAL.embH, size: 2 });
}

/* =========================================================
   弹丸 / 区域 更新
   ========================================================= */
function updateProjectiles(dt, room) {
  const P = G.player;
  for (const p of G.projectiles) {
    if (p.dead) continue;
    let sm = 1;
    for (const a of G.areas) if (a.kind === 'time' && dist(a.x, a.y, p.x, p.y) < a.r) sm *= (1 - a.slow);
    p.life -= dt;
    if (p.homing) {
      let t = null, bd = 1e9;
      const cand = p.friendly ? G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []) : [P];
      for (const e of cand) { if (e.dead) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; t = e; } }
      if (t && bd < 200) {
        const a = angTo(p.x, p.y, t.x, t.y), sp = Math.hypot(p.vx, p.vy);
        const cur = Math.atan2(p.vy, p.vx), na = angLerp(cur, a, p.homing * dt);
        p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp;
      }
    }
    if (p.boomerang !== undefined) {
      p.boomerang -= dt;
      if (p.boomerang <= 0) {
        const a = angTo(p.x, p.y, P.x, P.y), sp = 250;
        p.vx = lerp(p.vx, Math.cos(a) * sp, .12); p.vy = lerp(p.vy, Math.sin(a) * sp, .12);
        if (dist(p.x, p.y, P.x, P.y) < 12) p.dead = true;
        p.hitSet.clear();
      }
    }
    if (p.grav) p.vy += p.grav * dt;
    p.x += p.vx * dt * sm; p.y += p.vy * dt * sm;
    p.rot += (p.spin || 0) * dt;
    if (p.trail && Math.random() < .5)
      part(p.x, p.y, { vx: 0, vy: 0, life: .22, col: p.col, size: Math.max(1, p.size - 1), drag: 1 });

    if (isSolid(room, p.x, p.y)) {
      if (p.wallBounce > 0) { p.wallBounce--; p.vx *= -1; p.vy *= -1; }
      else { p.dead = true; burst(p.x, p.y, 5, [p.col], { spd: 50, life: .25 }); }
    }
    // 冰墙阻挡
    for (const a of G.areas) if (a.solid && dist(a.x, a.y, p.x, p.y) < a.r + p.r && !p.friendly) {
      p.dead = true; burst(p.x, p.y, 6, [PAL.frostL], { spd: 60 });
    }

    if (p.friendly) {
      const cand = G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []);
      for (const e of cand) {
        if (e.dead || p.hitSet.has(e)) continue;
        if (dist(p.x, p.y, e.x, e.y) > e.r + p.r) continue;
        p.hitSet.add(e);
        let pd = p.dmg;
        if (p.nearNerf && dist(p.ox, p.oy, e.x, e.y) < 42) pd *= p.nearNerf;
        hurtEnemy(e, pd, { el: p.el, crit: p.crit, skill: p.skill, kb: { a: Math.atan2(p.vy, p.vx), force: p.kb } });
        if (P) P.onHitProc(e, p.dmg, p.el);
        if (p.pierce > 0) p.pierce--;
        else if (p.boomerang === undefined) { p.dead = true; break; }
      }
    } else {
      if (!P.dead && P.invuln <= 0 && dist(p.x, p.y, P.x, P.y) < P.r + p.r) {
        P.hurt(p.dmg, { from: null });
        if (p.el && ELEM[p.el] && ELEM[p.el].status) applyStatus(P, ELEM[p.el].status);
        p.dead = true;
        burst(p.x, p.y, 8, [p.col], { spd: 70 });
      }
    }
    if (p.life <= 0) { p.dead = true; if (p.onEnd) p.onEnd(p); }
    if (p.dead && p.onDeath) p.onDeath(p);
  }
  G.projectiles = G.projectiles.filter(p => !p.dead);
}

function updateAreas(dt) {
  const P = G.player;
  for (const a of G.areas) {
    a.life -= dt;
    a.tick -= dt;
    if (a.kind === 'cloud' || a.kind === 'time') {
      if (Math.random() < .5) {
        const ang = Math.random() * TAU, rr = Math.sqrt(Math.random()) * a.r;
        part(a.x + Math.cos(ang) * rr, a.y + Math.sin(ang) * rr, { vx: 0, vy: -8, life: .6, col: a.col, size: 2 });
      }
    }
    if (a.tick <= 0 && a.dps > 0) {
      a.tick = a.interval;
      if (a.friendly) {
        for (const e of G.enemies.concat(G.boss && !G.boss.dead ? [G.boss] : []))
          if (!e.dead && dist(e.x, e.y, a.x, a.y) < a.r + e.r) hurtEnemy(e, a.dps * a.interval, { el: a.el, skill: true });
      } else {
        if (dist(P.x, P.y, a.x, a.y) < a.r + P.r) P.hurt(a.dps * a.interval, { ignoreIfr: true });
      }
    }
    if (a.life <= 0) a.dead = true;
  }
  G.areas = G.areas.filter(a => !a.dead);
}

function updatePickups(dt) {
  const P = G.player;
  const range = 26 * (1 + P.st.pickup);
  for (const p of G.pickups) {
    p.life -= dt; p.t += dt;
    const d = dist(p.x, p.y, P.x, P.y);
    if (d < range) {
      const a = angTo(p.x, p.y, P.x, P.y), s = 200 * (1 - d / range) + 60;
      p.vx = lerp(p.vx, Math.cos(a) * s, .2); p.vy = lerp(p.vy, Math.sin(a) * s, .2);
    }
    p.vx *= Math.pow(.02, dt); p.vy *= Math.pow(.02, dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (d < 9) {
      p.dead = true;
      if (p.kind === 'coin') { P.gold += p.val; Audio2.sfx('coin'); }
      else if (p.kind === 'heart') { P.heal(p.val); Audio2.sfx('heal'); }
    }
    if (p.life <= 0) p.dead = true;
  }
  G.pickups = G.pickups.filter(p => !p.dead);
}

function updateParticles(dt) {
  for (const p of G.particles) {
    p.life -= dt;
    p.vy += p.grav * dt;
    p.vx *= Math.pow(p.drag, dt * 60); p.vy *= Math.pow(p.drag, dt * 60);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }
  G.particles = G.particles.filter(p => p.life > 0);
  for (const r of G.rings) r.life -= dt;
  G.rings = G.rings.filter(r => r.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= .92; }
  G.texts = G.texts.filter(t => t.life > 0);
  for (const s of G.slashes) s.life -= dt;
  G.slashes = G.slashes.filter(s => s.life > 0);
  for (const b of G.bolts) b.life -= dt;
  G.bolts = G.bolts.filter(b => b.life > 0);
  for (const b of G.beams) b.life -= dt;
  G.beams = G.beams.filter(b => b.life > 0);
  for (const a of G.afterimages) a.life -= dt;
  G.afterimages = G.afterimages.filter(a => a.life > 0);
  for (const t of G.telegraphs) {
    t.t -= dt;
    if (t.t <= 0 && !t.done) { t.done = true; if (t.onEnd) t.onEnd(); }
  }
  G.telegraphs = G.telegraphs.filter(t => !t.done);
}
