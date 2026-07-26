/* =========================================================
   烬芯回廊 EMBERCORE — 30 数据层：元素/武器/芯核/遗物/敌人
   ========================================================= */

/* ---------- 元素与状态 ---------- */
const ELEM = {
  none: { name: '物理', color: '#b3bdd6', icon: '#dfe6f5' },
  fire: { name: '炽焰', color: PAL.fire, icon: PAL.fireL, status: 'burn' },
  frost: { name: '霜寒', color: PAL.frost, icon: PAL.frostL, status: 'chill' },
  volt: { name: '雷弧', color: PAL.volt, icon: PAL.voltL, status: 'shock' },
  rot: { name: '腐蚀', color: PAL.rot, icon: PAL.rotL, status: 'rot' },
  void: { name: '虚蚀', color: PAL.void_, icon: PAL.voidL, status: 'void' },
  blood: { name: '血契', color: PAL.blood, icon: PAL.bloodL, status: 'bleed' },
};

const STATUS = {
  burn: { name: '灼烧', color: PAL.fire, dur: 3.0, dps: 8, tick: 0.4 },
  chill: { name: '霜缓', color: PAL.frost, dur: 3.2, slow: 0.42, dps: 1.5, tick: 0.5 },
  shock: { name: '感电', color: PAL.volt, dur: 2.6, dps: 3, tick: 0.35, ampl: 0.18 },
  rot: { name: '腐蚀', color: PAL.rot, dur: 4.0, dps: 5, tick: 0.5, armorBreak: 0.3 },
  void: { name: '虚蚀', color: PAL.void_, dur: 2.4, dps: 4, tick: 0.4, slow: 0.2 },
  bleed: { name: '流血', color: PAL.blood, dur: 3.0, dps: 7, tick: 0.35 },
  freeze: { name: '冻结', color: PAL.frostL, dur: 1.4, stun: true },
  stun: { name: '眩晕', color: '#ffffff', dur: 0.9, stun: true },
};

/* 元素反应：同一敌人身上叠加不同状态时触发 */
const REACTIONS = {
  'burn|chill': { name: '蒸爆', dmg: 34, radius: 40, color: '#cfe9ff', sfx: 'explode' },
  'burn|shock': { name: '过载', dmg: 42, radius: 46, color: '#ffd45e', sfx: 'explode' },
  'burn|rot': { name: '腐燃', dmg: 26, radius: 34, color: '#c3e04a', sfx: 'fire', lingering: true },
  'chill|shock': { name: '导电冰', dmg: 22, radius: 56, color: '#9fe8ff', sfx: 'volt', chain: true },
  'chill|rot': { name: '凝滞', dmg: 14, radius: 30, color: '#9dd6c4', sfx: 'ice', freeze: 1.6 },
  'shock|rot': { name: '剧毒扩散', dmg: 20, radius: 60, color: '#b6ff4a', sfx: 'rot', spread: true },
  'void|burn': { name: '湮焰', dmg: 46, radius: 44, color: '#d9a0ff', sfx: 'explode' },
  'void|chill': { name: '虚霜', dmg: 30, radius: 44, color: '#c0c8ff', sfx: 'ice', freeze: 1.2 },
  'void|shock': { name: '溃能', dmg: 38, radius: 50, color: '#e0c8ff', sfx: 'volt', chain: true },
  'void|rot': { name: '侵蚀', dmg: 34, radius: 40, color: '#b98cff', sfx: 'rot', spread: true },
};
function reactKey(a, b) { return [a, b].sort().join('|'); }

/* ---------- 武器 ---------- */
const WEAPONS = [
  {
    id: 'sword', name: '烬纹断刃', art: 'wSword', kind: 'melee',
    dmg: 15, rate: 0.32, arc: 1.75, range: 30, kb: 90, combo: 3, el: 'none',
    desc: '均衡的连击直剑。第三段挥击造成 180% 伤害并震退。'
  },
  {
    id: 'hammer', name: '碎垣重锤', art: 'wHammer', kind: 'melee',
    dmg: 36, rate: 0.76, arc: 2.4, range: 34, kb: 210, combo: 2, el: 'none', shock: true,
    desc: '沉重缓慢，命中产生冲击波并有几率眩晕。'
  },
  {
    id: 'dagger', name: '双生毒匕', art: 'wDagger', kind: 'melee',
    dmg: 8, rate: 0.15, arc: 1.25, range: 22, kb: 40, combo: 4, el: 'rot', critAdd: 0.15,
    desc: '极快的双持匕首，暴击率极高，附带微量腐蚀。'
  },
  {
    id: 'spear', name: '穿渊长枪', art: 'wSpear', kind: 'thrust',
    dmg: 22, rate: 0.46, arc: 0.5, range: 46, kb: 120, combo: 2, el: 'none', pierce: true,
    desc: '长距离突刺，可贯穿一条直线上的所有敌人。'
  },
  {
    id: 'bow', name: '烬火弩', art: 'wBow', kind: 'ranged',
    dmg: 17, rate: 0.42, arc: 0, range: 200, kb: 60, el: 'fire', pspeed: 260,
    desc: '远程弩箭，附带炽焰。近身时伤害降低 30%。'
  },
  {
    id: 'scythe', name: '噬魂长镰', art: 'wScythe', kind: 'melee',
    dmg: 24, rate: 0.58, arc: 3.1, range: 32, kb: 100, combo: 2, el: 'blood', lifesteal: 0.08,
    desc: '大范围横扫，命中回复少量生命。'
  },
];

/* ---------- 芯核（可替换技能） ---------- */
const CORES = [
  {
    id: 'flamejet', name: '烈焰喷涌', el: 'fire', icon: 'flame', cd: 6.0, tier: 1,
    desc: '向前方喷射持续 1.2 秒的烈焰锥，灼烧命中的敌人。',
    passive: '装备时炽焰伤害 +18%', mods: { elemDmg: { fire: 0.18 } }
  },
  {
    id: 'meteor', name: '陨火天罚', el: 'fire', icon: 'star', cd: 9.0, tier: 2,
    desc: '在准星处召唤陨石，造成大范围爆炸并留下火海。',
    passive: '装备时爆炸范围 +20%', mods: { blastMul: 0.2 }
  },
  {
    id: 'nova', name: '霜爆新星', el: 'frost', icon: 'shard', cd: 6.5, tier: 1,
    desc: '以自身为中心爆发霜环，冻结附近敌人并击退。',
    passive: '装备时受到伤害 -8%', mods: { armor: 0.08 }
  },
  {
    id: 'icewall', name: '冰晶壁垒', el: 'frost', icon: 'gem', cd: 10.0, tier: 2,
    desc: '在准星方向生成一道冰墙，阻挡敌人与弹幕。',
    passive: '装备时最大生命 +15', mods: { maxHp: 15 }
  },
  {
    id: 'chain', name: '链式雷弧', el: 'volt', icon: 'bolt', cd: 5.5, tier: 1,
    desc: '释放在敌人之间跳跃 6 次的雷弧，每次跳跃伤害递增。',
    passive: '装备时攻击速度 +10%', mods: { atkSpeed: 0.10 }
  },
  {
    id: 'voltdash', name: '雷矛突袭', el: 'volt', icon: 'claw', cd: 4.5, tier: 1,
    desc: '化为雷电向准星方向瞬移，沿途贯穿并感电敌人。',
    passive: '装备时移动速度 +8%', mods: { moveSpeed: 0.08 }
  },
  {
    id: 'sporecloud', name: '腐蚀孢云', el: 'rot', icon: 'vial', cd: 8.0, tier: 1,
    desc: '投掷孢囊生成持续 6 秒的腐蚀云，削甲并持续伤害。',
    passive: '装备时状态持续时间 +25%', mods: { statusDur: 0.25 }
  },
  {
    id: 'boneblades', name: '蚀骨飞刃', el: 'rot', icon: 'blade', cd: 6.0, tier: 1,
    desc: '射出 5 枚自动追踪的骨刃。',
    passive: '装备时暴击率 +7%', mods: { critChance: 0.07 }
  },
  {
    id: 'boomerang', name: '回旋钢刃', el: 'none', icon: 'ring', cd: 5.0, tier: 1,
    desc: '掷出往返的巨型飞刃，去程与回程均可命中。',
    passive: '装备时道具拾取范围 +40%', mods: { pickup: 0.4 }
  },
  {
    id: 'quake', name: '震地裂波', el: 'none', icon: 'horn', cd: 8.0, tier: 2,
    desc: '砸地释放三圈扩散冲击波，击退并眩晕。',
    passive: '装备时击退强度 +30%', mods: { kb: 0.3 }
  },
  {
    id: 'phantom', name: '幻影突刺', el: 'void', icon: 'feather', cd: 4.0, tier: 1,
    desc: '瞬移至准星位置并对周围留下虚蚀斩击。',
    passive: '装备时闪避冷却 -20%', mods: { dashCd: -0.2 }
  },
  {
    id: 'bulwark', name: '守护壁垒', el: 'none', icon: 'book', cd: 12.0, tier: 2,
    desc: '获得可吸收 70 点伤害的护盾，护盾破碎时爆发冲击。',
    passive: '装备时护甲 +12%', mods: { armor: 0.12 }
  },
  {
    id: 'bloodpact', name: '血契献祭', el: 'blood', icon: 'heart', cd: 10.0, tier: 2,
    desc: '献祭 15% 当前生命，8 秒内伤害 +55% 且命中吸血。',
    passive: '装备时吸血 +4%', mods: { lifesteal: 0.04 }
  },
  {
    id: 'emberling', name: '余烬仆从', el: 'fire', icon: 'skull', cd: 14.0, tier: 3,
    desc: '召唤两只余烬仆从，持续 14 秒自动攻击敌人。',
    passive: '装备时每次通关房间恢复 6 点生命', mods: { roomHeal: 6 }
  },
  {
    id: 'timefield', name: '时滞领域', el: 'void', icon: 'hourglass', cd: 16.0, tier: 3,
    desc: '展开领域，其中的敌人与弹幕减速 70%，持续 5 秒。',
    passive: '装备时技能冷却 -10%', mods: { cdr: 0.10 }
  },
  {
    id: 'riftbeam', name: '裂魂射线', el: 'void', icon: 'eye', cd: 9.0, tier: 2,
    desc: '蓄力 0.35 秒后射出贯穿全场的虚蚀射线。',
    passive: '装备时虚蚀伤害 +20%', mods: { elemDmg: { void: 0.20 } }
  },
];
const CORE_BY_ID = {}; CORES.forEach(c => CORE_BY_ID[c.id] = c);

/* ---------- 遗物（道具） ---------- */
const RARITY = {
  common: { name: '常见', color: '#b9c2d6', w: 58, price: 42 },
  rare: { name: '稀有', color: '#5fb8ff', w: 30, price: 78 },
  epic: { name: '史诗', color: '#c084ff', w: 10, price: 128 },
  legend: { name: '传奇', color: '#ffb43c', w: 2.6, price: 210 },
};

const RELICS = [
  // —— 常见 ——
  { id: 'r_ember', name: '余烬碎片', r: 'common', icon: 'gem', c: PAL.emb, desc: '伤害 +8%', mods: { dmgMul: .08 } },
  { id: 'r_boot', name: '疾行护胫', r: 'common', icon: 'feather', c: PAL.m1a, desc: '移动速度 +10%', mods: { moveSpeed: .10 } },
  { id: 'r_hearth', name: '温石心', r: 'common', icon: 'heart', c: PAL.blood, desc: '最大生命 +22', mods: { maxHp: 22 } },
  { id: 'r_whet', name: '磨刃石', r: 'common', icon: 'blade', c: PAL.steelL, desc: '攻击速度 +12%', mods: { atkSpeed: .12 } },
  { id: 'r_lens', name: '裂纹镜片', r: 'common', icon: 'eye', c: PAL.frost, desc: '暴击率 +8%', mods: { critChance: .08 } },
  { id: 'r_coinp', name: '锈蚀钱袋', r: 'common', icon: 'coin', c: PAL.gold, desc: '获得金币 +25%', mods: { goldMul: .25 } },
  { id: 'r_magnet', name: '拾荒磁石', r: 'common', icon: 'ring', c: PAL.steel, desc: '拾取范围 +80%，金币 +10%', mods: { pickup: .8, goldMul: .1 } },
  { id: 'r_plate', name: '锻铁胸甲', r: 'common', icon: 'book', c: PAL.steelD, desc: '受到伤害 -10%', mods: { armor: .10 } },
  { id: 'r_wick', name: '长明灯芯', r: 'common', icon: 'flame', c: PAL.fireL, desc: '炽焰伤害 +22%', mods: { elemDmg: { fire: .22 } } },
  { id: 'r_frostc', name: '寒霜结晶', r: 'common', icon: 'shard', c: PAL.frost, desc: '霜寒伤害 +22%', mods: { elemDmg: { frost: .22 } } },
  { id: 'r_coil', name: '静电线圈', r: 'common', icon: 'bolt', c: PAL.volt, desc: '雷弧伤害 +22%', mods: { elemDmg: { volt: .22 } } },
  { id: 'r_spore', name: '孢子囊', r: 'common', icon: 'vial', c: PAL.rot, desc: '腐蚀伤害 +22%', mods: { elemDmg: { rot: .22 } } },
  { id: 'r_stride', name: '风隙靴', r: 'common', icon: 'feather', c: PAL.frostL, desc: '闪避冷却 -18%', mods: { dashCd: -.18 } },
  { id: 'r_focus', name: '凝神符', r: 'common', icon: 'star', c: PAL.void_, desc: '技能冷却 -12%', mods: { cdr: .12 } },

  // —— 稀有 ——
  { id: 'r_fang', name: '嗜血獠牙', r: 'rare', icon: 'claw', c: PAL.blood, desc: '吸血 +6%', mods: { lifesteal: .06 } },
  { id: 'r_twin', name: '双生齿轮', r: 'rare', icon: 'ring', c: PAL.gold, desc: '闪避次数 +1', mods: { dashCharges: 1 } },
  { id: 'r_thorn', name: '荆棘披风', r: 'rare', icon: 'horn', c: PAL.m1a, desc: '受击时对周围反弹 24 点伤害', mods: { thorns: 24 } },
  { id: 'r_pyre', name: '殉火之引', r: 'rare', icon: 'flame', c: PAL.fire, desc: '击杀敌人时引发小型爆炸', mods: { explodeOnKill: 30 } },
  { id: 'r_arc', name: '弧光导管', r: 'rare', icon: 'bolt', c: PAL.voltL, desc: '每 4 次命中触发一次链式雷弧', mods: { chainOnHit: 4 } },
  { id: 'r_hourgl', name: '停滞沙漏', r: 'rare', icon: 'hourglass', c: PAL.void_, desc: '闪避后 1.2 秒内时间减速 40%', mods: { dashSlow: 1.2 } },
  { id: 'r_venom', name: '腐化之种', r: 'rare', icon: 'skull', c: PAL.rot, desc: '状态效果持续 +50%，腐蚀可叠 2 层', mods: { statusDur: .5, rotStack: 1 } },
  { id: 'r_glass', name: '琉璃之骨', r: 'rare', icon: 'shard', c: '#e8f4ff', desc: '伤害 +35%，最大生命 -20', mods: { dmgMul: .35, maxHp: -20 } },
  { id: 'r_sigil', name: '共鸣符印', r: 'rare', icon: 'star', c: PAL.embH, desc: '芯核共鸣效果翻倍', mods: { resonMul: 1 } },
  { id: 'r_mask', name: '亡语面具', r: 'rare', icon: 'skull', c: '#cfd6e8', desc: '击杀敌人回复 4 点生命', mods: { killHeal: 4 } },
  { id: 'r_bulk', name: '巨兽护心', r: 'rare', icon: 'heart', c: PAL.m2a, desc: '最大生命 +45，移动速度 -6%', mods: { maxHp: 45, moveSpeed: -.06 } },
  { id: 'r_prism', name: '折光棱镜', r: 'rare', icon: 'gem', c: PAL.frostL, desc: '远程弹丸数量 +1', mods: { extraProj: 1 } },
  { id: 'r_ledger', name: '亡者账簿', r: 'rare', icon: 'book', c: PAL.gold, desc: '金币 +60%，商店价格 -20%', mods: { goldMul: .6, shopDisc: .2 } },
  { id: 'r_scar', name: '战痕徽记', r: 'rare', icon: 'claw', c: PAL.blood, desc: '生命低于 40% 时伤害 +40%', mods: { lowHpDmg: .4 } },

  // —— 史诗 ——
  { id: 'r_core2', name: '第三插槽', r: 'epic', icon: 'ring', c: PAL.embH, desc: '获得第三个芯核插槽', mods: { coreSlot: 1 } },
  { id: 'r_echo', name: '回响之刃', r: 'epic', icon: 'blade', c: PAL.void_, desc: '18% 几率对同一目标再次触发攻击', mods: { echoHit: .18 } },
  { id: 'r_crown', name: '灰烬冠冕', r: 'epic', icon: 'star', c: PAL.gold, desc: '暴击伤害 +70%，暴击率 +10%', mods: { critMul: .7, critChance: .10 } },
  { id: 'r_ouro', name: '衔尾之环', r: 'epic', icon: 'chain', c: PAL.m1s, desc: '技能命中敌人时冷却 -0.4 秒', mods: { hitCdr: .4 } },
  { id: 'r_aegis', name: '不熄壁障', r: 'epic', icon: 'book', c: PAL.frost, desc: '每 12 秒获得一次 40 点吸收护盾', mods: { autoShield: 40 } },
  { id: 'r_reactor', name: '元素反应堆', r: 'epic', icon: 'vial', c: PAL.rotL, desc: '元素反应伤害与范围 +80%', mods: { reactMul: .8 } },
  { id: 'r_phase', name: '相位残影', r: 'epic', icon: 'feather', c: PAL.voidL, desc: '闪避留下爆炸残影，闪避距离 +30%', mods: { dashEcho: 1, dashLen: .3 } },
  { id: 'r_famine', name: '饥荒之盅', r: 'epic', icon: 'skull', c: PAL.rot, desc: '对满血敌人伤害 +50%', mods: { execHigh: .5 } },

  // —— 传奇 ——
  { id: 'r_phoenix', name: '不死鸟余烬', r: 'legend', icon: 'flame', c: PAL.embH, desc: '死亡时复活并恢复 60% 生命（每局一次）', mods: { revive: 1 } },
  { id: 'r_singular', name: '奇点残核', r: 'legend', icon: 'gem', c: PAL.void_, desc: '所有伤害 +25%，技能冷却 -25%', mods: { dmgMul: .25, cdr: .25 } },
  { id: 'r_worldsp', name: '织界之匙', r: 'legend', icon: 'chain', c: PAL.gold, desc: '双芯核共鸣同时生效，且芯核等级 +1', mods: { bothReson: 1, coreLvl: 1 } },
  { id: 'r_devour', name: '深渊吞噬者', r: 'legend', icon: 'claw', c: PAL.blood, desc: '吸血 +12%，击杀提升 2% 伤害（每层持续本关）', mods: { lifesteal: .12, killStack: .02 } },
];
const RELIC_BY_ID = {}; RELICS.forEach(r => RELIC_BY_ID[r.id] = r);

/* ---------- 敌人 ---------- */
const ENEMIES = {
  // 生态 1
  mossguard: { name: '苔卫兵', art: 'e_mossguard', hp: 46, spd: 44, dmg: 11, ai: 'charger', r: 7, gold: 5, el: 'none', chargeSpd: 130 },
  sporeling: { name: '孢囊虫', art: 'e_sporeling', hp: 24, spd: 58, dmg: 20, ai: 'exploder', r: 6, gold: 4, el: 'rot', fuse: 0.9, blast: 34 },
  vinearcher: { name: '藤射手', art: 'e_vinearcher', hp: 34, spd: 32, dmg: 9, ai: 'shooter', r: 6, gold: 6, el: 'rot', shotCd: 1.9, pspd: 110, keep: 110 },
  stonesentry: { name: '石守卫', art: 'e_stonesentry', hp: 96, spd: 26, dmg: 16, ai: 'shielder', r: 8, gold: 10, el: 'none', armor: .45 },
  // 生态 2
  forgehusk: { name: '锻炉傀儡', art: 'e_forgehusk', hp: 72, spd: 40, dmg: 14, ai: 'charger', r: 7, gold: 8, el: 'fire', chargeSpd: 150 },
  slagworm: { name: '熔渣虫', art: 'e_slagworm', hp: 52, spd: 70, dmg: 13, ai: 'burrower', r: 7, gold: 7, el: 'fire' },
  gunner: { name: '铳械兵', art: 'e_gunner', hp: 44, spd: 36, dmg: 8, ai: 'burst', r: 6, gold: 8, el: 'none', shotCd: 2.4, burst: 3, pspd: 150, keep: 130 },
  hammerdrone: { name: '飞锤浮械', art: 'e_hammerdrone', hp: 38, spd: 74, dmg: 12, ai: 'orbiter', r: 6, gold: 7, el: 'volt', fly: true },
  // 生态 3
  mirrorstalker: { name: '霜镜刺客', art: 'e_mirrorstalker', hp: 48, spd: 62, dmg: 15, ai: 'blinker', r: 6, gold: 10, el: 'frost' },
  cryomancer: { name: '冰棱术士', art: 'e_cryomancer', hp: 54, spd: 30, dmg: 10, ai: 'caster', r: 6, gold: 11, el: 'frost', shotCd: 2.6, pspd: 105, keep: 120 },
  snowmaw: { name: '雪噬兽', art: 'e_snowmaw', hp: 88, spd: 52, dmg: 18, ai: 'biter', r: 8, gold: 12, el: 'frost', chargeSpd: 190 },
  echoform: { name: '回响体', art: 'e_echoform', hp: 40, spd: 48, dmg: 11, ai: 'splitter', r: 6, gold: 9, el: 'void', fly: true },
};

/* 房间敌人配置权重 */
const SPAWN_TABLE = [
  [{ k: 'mossguard', w: 40 }, { k: 'sporeling', w: 26 }, { k: 'vinearcher', w: 24 }, { k: 'stonesentry', w: 14 }],
  [{ k: 'forgehusk', w: 34 }, { k: 'slagworm', w: 26 }, { k: 'gunner', w: 26 }, { k: 'hammerdrone', w: 22 }],
  [{ k: 'mirrorstalker', w: 30 }, { k: 'cryomancer', w: 26 }, { k: 'snowmaw', w: 24 }, { k: 'echoform', w: 24 }],
];

/* ---------- BOSS 数据 ---------- */
const BOSSES = [
  {
    id: 'stonemarrow', name: '石髓 · 苔巨像', en: 'STONEMARROW', biome: 0,
    hp: 1250, r: 22, gold: 120,
    subtitle: '沉睡于苔垣之下的守墓构装体'
  },
  {
    id: 'ironjaw', name: '铁颚 · 熔炉守卫', en: 'IRONJAW', biome: 1,
    hp: 1650, r: 20, gold: 160,
    subtitle: '被自身炉火熔铸的失控工头'
  },
  {
    id: 'stilling', name: '永眠 · 霜海织者', en: 'THE STILLING', biome: 2,
    hp: 2050, r: 18, gold: 220,
    subtitle: '将时间冻结成海的织命者'
  },
];
