/* =========================================================
   烬芯回廊 EMBERCORE — 10 像素美术引擎（全程序化生成，无外部素材）
   授权：本文件所有像素图形均为本作原创生成，等同 CC0
   ========================================================= */

/* ---------- 主调色板 ---------- */
const PAL = {
  ink: '#12131f', ink2: '#1c1e2f',
  // 灰烬行者
  cd: '#2c3150', cm: '#3f4770', cl: '#5a648f', cw: '#8b93b8',
  face: '#0a0c16', emb: '#ff9a3c', embH: '#ffe08a', embD: '#c9541c',
  scf: '#b03b3f', scfL: '#d9615c', skin: '#e0a878',
  steel: '#7a8399', steelL: '#b6bfd0', steelD: '#464d63',
  gold: '#ffc94a', goldD: '#c07a1e',
  // 元素
  fire: '#ff6a2b', fireL: '#ffd45e', frost: '#6fd8f5', frostL: '#d6f8ff',
  volt: '#ffe45e', voltL: '#fffbc9', rot: '#9be04a', rotL: '#e2ff9d',
  blood: '#c8324a', bloodL: '#ff6b7d', void_: '#a06bff', voidL: '#e0c8ff',
  // 生态 1 苔垣
  m1d: '#20342c', m1m: '#31513f', m1l: '#4a7554', m1a: '#7fbf6a', m1s: '#9ff08c',
  st1d: '#2b3140', st1m: '#454e63', st1l: '#69748d',
  // 生态 2 熔渣
  m2d: '#2a1c1c', m2m: '#4a2f26', m2l: '#6f4633', m2a: '#ff7a2b', m2s: '#ffd05e',
  st2d: '#31262b', st2m: '#4f3f42', st2l: '#74605e',
  // 生态 3 霜海
  m3d: '#1c2740', m3m: '#2c4166', m3l: '#456a9b', m3a: '#7fd6f0', m3s: '#d9f6ff',
  st3d: '#232c47', st3m: '#3a4770', st3l: '#5a6b9e',
};

/* ---------- 像素缓冲 ---------- */
function pxNew(w, h) { return { w, h, d: new Uint8ClampedArray(w * h * 4) }; }
function pxSet(p, x, y, hexc, a = 255) {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
  const [r, g, b] = hex2rgb(hexc), i = (y * p.w + x) * 4;
  p.d[i] = r; p.d[i + 1] = g; p.d[i + 2] = b; p.d[i + 3] = a;
}
function pxGetA(p, x, y) {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return 0;
  return p.d[(y * p.w + x) * 4 + 3];
}
function pxFromRows(rows, pal) {
  const h = rows.length, w = rows[0].length;
  const p = pxNew(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x];
    if (c === '.' || c === ' ' || c === undefined) continue;
    const col = pal[c];
    if (!col) continue;
    pxSet(p, x, y, col);
  }
  return p;
}
function pxPad(p, n) {
  const q = pxNew(p.w + n * 2, p.h + n * 2);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4, j = ((y + n) * q.w + (x + n)) * 4;
    q.d[j] = p.d[i]; q.d[j + 1] = p.d[i + 1]; q.d[j + 2] = p.d[i + 2]; q.d[j + 3] = p.d[i + 3];
  }
  return q;
}
/** 自动描边：向外扩一圈深色 */
function pxOutline(p, color = PAL.ink) {
  const q = pxPad(p, 1);
  const src = q, out = pxNew(q.w, q.h);
  out.d.set(q.d);
  for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
    if (pxGetA(src, x, y) > 0) continue;
    if (pxGetA(src, x - 1, y) > 0 || pxGetA(src, x + 1, y) > 0 ||
      pxGetA(src, x, y - 1) > 0 || pxGetA(src, x, y + 1) > 0)
      pxSet(out, x, y, color);
  }
  return out;
}
/** 顶部边缘提亮 */
function pxRim(p, amt = 0.22) {
  const out = pxNew(p.w, p.h); out.d.set(p.d);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (pxGetA(p, x, y) === 0) continue;
    if (pxGetA(p, x, y - 1) === 0) {
      const i = (y * p.w + x) * 4;
      out.d[i] = lerp(p.d[i], 255, amt); out.d[i + 1] = lerp(p.d[i + 1], 255, amt); out.d[i + 2] = lerp(p.d[i + 2], 255, amt);
    }
  }
  return out;
}
/** 底部环境遮蔽 */
function pxAO(p, amt = 0.25) {
  const out = pxNew(p.w, p.h); out.d.set(p.d);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (pxGetA(p, x, y) === 0) continue;
    if (pxGetA(p, x, y + 1) === 0) {
      const i = (y * p.w + x) * 4;
      out.d[i] = lerp(p.d[i], 0, amt); out.d[i + 1] = lerp(p.d[i + 1], 0, amt); out.d[i + 2] = lerp(p.d[i + 2], 0, amt);
    }
  }
  return out;
}
function pxToCanvas(p) {
  const c = makeCanvas(p.w, p.h);
  const g = c.getContext('2d');
  const im = g.createImageData(p.w, p.h);
  im.data.set(p.d);
  g.putImageData(im, 0, 0);
  return c;
}
/** 一步到位：行数据 -> 打磨过的 canvas */
function S(rows, pal, opt = {}) {
  let p = pxFromRows(rows, Object.assign({}, PAL, pal));
  if (opt.rim !== false) p = pxRim(p, opt.rim || 0.2);
  if (opt.ao !== false) p = pxAO(p, opt.ao || 0.28);
  if (opt.outline !== false) p = pxOutline(p, opt.outlineColor || PAL.ink);
  const c = pxToCanvas(p);
  c.ax = opt.ax !== undefined ? opt.ax : c.width / 2;   // 锚点
  c.ay = opt.ay !== undefined ? opt.ay : c.height;
  return c;
}
/** 水平镜像 */
function mirror(c) {
  const o = makeCanvas(c.width, c.height);
  const g = o.getContext('2d');
  g.translate(c.width, 0); g.scale(-1, 1);
  g.drawImage(c, 0, 0);
  o.ax = c.width - c.ax; o.ay = c.ay;
  return o;
}
/** 生成染色副本（用于精英/变种敌人） */
function tint(c, color, amt) {
  const o = makeCanvas(c.width, c.height);
  const g = o.getContext('2d');
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = amt;
  g.fillStyle = color; g.fillRect(0, 0, o.width, o.height);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  o.ax = c.ax; o.ay = c.ay;
  return o;
}
/** 纯白剪影（受击闪白） */
function whiteMask(c) {
  const o = makeCanvas(c.width, c.height);
  const g = o.getContext('2d');
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, o.width, o.height);
  o.ax = c.ax; o.ay = c.ay;
  return o;
}

/* =========================================================
   精灵库
   ========================================================= */
const ART = {};

function buildArt() {
  /* ---------- 玩家：灰烬行者（部件化） ---------- */
  const P = { d: PAL.cd, m: PAL.cm, l: PAL.cl, w: PAL.cw, k: PAL.face, e: PAL.emb, E: PAL.embH, s: PAL.scf, S: PAL.scfL, t: PAL.skin };

  ART.pHeadS = S([
    '..ddddd..',
    '.ddmmmdd.',
    'ddmmmmwdd',
    'dmmmlkkkd',
    'dmmmkkEkd',
    'dmmmkkkkd',
    '.dmmskkd.',
    '..dsssd..',
  ], P, { ax: 4, ay: 8 });

  ART.pHeadF = S([
    '..ddddd..',
    '.ddmmmdd.',
    'ddmwwwmdd',
    'dmkkkkkmd',
    'dmkEkEkmd',
    'dmkkkkkmd',
    '.dsskssd.',
    '..sssss..',
  ], P, { ax: 4, ay: 8 });

  ART.pHeadB = S([
    '..ddddd..',
    '.ddmmmdd.',
    'ddmwwwmdd',
    'dmmmmmmmd',
    'dmmmlmmmd',
    'dmmmmmmmd',
    '.dsmmmsd.',
    '..sssss..',
  ], P, { ax: 4, ay: 8 });

  ART.pBodyS = S([
    '.dddddd.',
    'ddmmmmdd',
    'dmmmEmmd',
    'dmmEEEmd',
    'dmmmEmmd',
    'dmmmmmld',
    'ddmmmmdd',
    '.dddddd.',
    '.dd..dd.',
  ], P, { ax: 4, ay: 9 });

  ART.pBodyF = S([
    '.dddddd.',
    'ddmmmmdd',
    'dmlmEmld',
    'dmmEEEmd',
    'dmlmEmld',
    'dmmmmmmd',
    'ddmmmmdd',
    '.dddddd.',
    '.dd..dd.',
  ], P, { ax: 4, ay: 9 });

  ART.pLeg = S([
    '.dd.',
    '.dd.',
    'ddd.',
    'dkk.',
  ], P, { ax: 2, ay: 4, rim: 0.1 });

  ART.pArm = S([
    'dmd',
    'dmd',
    'dmd',
    '.t.',
  ], P, { ax: 1, ay: 4, rim: 0.1 });

  /* ---------- 武器 ---------- */
  const W = { a: PAL.steel, b: PAL.steelL, c: PAL.steelD, g: PAL.gold, h: PAL.goldD, w: '#6b4a2e', e: PAL.emb, E: PAL.embH };
  ART.wSword = S([
    '.......ccaab',
    'hhggcaaabbb.',
    '.......ccaab',
  ], W, { ax: 1, ay: 2, rim: 0.3 });
  ART.wHammer = S([
    '........ccca',
    '.......caaab',
    'hhggwwwcaaab',
    '.......caaab',
    '........ccca',
  ], W, { ax: 1, ay: 3, rim: 0.3 });
  ART.wDagger = S([
    '....ccab',
    'hgwcaab.',
    '....ccab',
  ], W, { ax: 1, ay: 2, rim: 0.3 });
  ART.wSpear = S([
    '..............cab',
    'hhwwwwwwwwwcaaaab',
    '..............cab',
  ], W, { ax: 1, ay: 2, rim: 0.3 });
  ART.wBow = S([
    '...cab.',
    '..ca..b',
    'ge.....',
    'gE.....',
    'ge.....',
    '..ca..b',
    '...cab.',
  ], W, { ax: 1, ay: 4, rim: 0.3 });
  ART.wScythe = S([
    '.......cccaab',
    '......caaab..',
    'hhwwwwcaa....',
    '.....hh......',
  ], W, { ax: 1, ay: 3, rim: 0.3 });

  /* ---------- 生态 1：苔垣地宫 敌人 ---------- */
  const E1 = {
    d: PAL.m1d, m: PAL.m1m, l: PAL.m1l, a: PAL.m1a, s: PAL.m1s,
    x: PAL.st1d, y: PAL.st1m, z: PAL.st1l, e: '#ffe27a', b: '#3a2a1c', w: '#c9b48a'
  };
  ART.e_mossguard = S([
    '...aaaa...',
    '..aammaa..',
    '.aammmmaa.',
    '.amdeedma.',
    '.ammmmmma.',
    '..ammmma..',
    '.yyzzzzyy.',
    'yyzzyyzzyy',
    'yzzyyyyzzy',
    '.yzz..zzy.',
    '.yy....yy.',
    '.zz....zz.',
    '.yy....yy.',
  ], E1, { ax: 5, ay: 13 });

  ART.e_sporeling = S([
    '..aassa..',
    '.aasssaa.',
    'aassssaaa',
    'assmmsssa',
    'ammeemmma',
    '.ammmmma.',
    '..lllll..',
    '..l.l.l..',
  ], E1, { ax: 4, ay: 8 });

  ART.e_vinearcher = S([
    '...dddd...',
    '..dmmmmd..',
    '.dmaeeamd.',
    '.dmmmmmmd.',
    '..dmmmmd..',
    '.aammmmaa.',
    'aadmmmmdaa',
    '.a dmmd a.',
    '..dmmmmd..',
    '..dd..dd..',
    '..dd..dd..',
    '..ll..ll..',
  ], E1, { ax: 5, ay: 12 });

  ART.e_stonesentry = S([
    '..zzzzzz..',
    '.zzyyyyzz.',
    'zzyxeexyzz',
    'zyyxxxxyyz',
    'zyyyyyyyyz',
    'yyzzzzzzyy',
    'yzzzzzzzzy',
    'yzzaaaazzy',
    'yzzzzzzzzy',
    '.yzzzzzzy.',
    '.yy....yy.',
    '.zz....zz.',
    '.yy....yy.',
    '.zz....zz.',
  ], E1, { ax: 5, ay: 14 });

  /* ---------- 生态 2：熔渣工房 敌人 ---------- */
  const E2 = {
    d: PAL.m2d, m: PAL.m2m, l: PAL.m2l, a: PAL.m2a, s: PAL.m2s,
    x: PAL.st2d, y: PAL.st2m, z: PAL.st2l, e: '#ffb03c', b: '#20161a', w: '#9aa4b5'
  };
  ART.e_forgehusk = S([
    '..wwwwww..',
    '.wwyyyyww.',
    'wwyaeeaymw',
    'wyyaaaayyw',
    'wyyyyyyyyw',
    '.wwyyyyww.',
    'wwwssssww.',
    'wywsaaswyw',
    'wywsaaswyw',
    'wwwssssww.',
    '.wy....yw.',
    '.wy....yw.',
    '.ww....ww.',
    '.zz....zz.',
  ], E2, { ax: 5, ay: 14 });

  ART.e_slagworm = S([
    '....aaaa....',
    '..aaassaaa..',
    '.aasseessaa.',
    'aasssaassssa',
    'ammmmaammmma',
    '.ammmmmmmma.',
    '..mmmmmmmm..',
    '...mm..mm...',
  ], E2, { ax: 6, ay: 8 });

  ART.e_gunner = S([
    '..wwwww...',
    '.wwyyyww..',
    'wwyeeeyww.',
    'wyyyyyyyw.',
    '.wwyyyww..',
    'wwwmmmwwww',
    'wywmmmwyzz',
    'wywmmmwyzz',
    '.wwmmmww..',
    '.ww...ww..',
    '.wy...yw..',
    '.zz...zz..',
  ], E2, { ax: 5, ay: 12 });

  ART.e_hammerdrone = S([
    '....ss....',
    '...saas...',
    '..saeeas..',
    '.saaeeaas.',
    'wwwaaaawww',
    'wyywwwwyyw',
    '.wwwyywww.',
    '..w.ww.w..',
    '...a..a...',
  ], E2, { ax: 5, ay: 9 });

  /* ---------- 生态 3：霜海圣所 敌人 ---------- */
  const E3 = {
    d: PAL.m3d, m: PAL.m3m, l: PAL.m3l, a: PAL.m3a, s: PAL.m3s,
    x: PAL.st3d, y: PAL.st3m, z: PAL.st3l, e: '#bff4ff', b: '#101828', w: '#cfe6ff'
  };
  ART.e_mirrorstalker = S([
    '...aaaa...',
    '..amssma..',
    '.amsseesma',
    '.ammssmmma',
    '..ammmma..',
    '...mmmm...',
    '..dmmmmd..',
    '.ddmmmmdd.',
    '..dmmmmd..',
    '..dd..dd..',
    '..dd..dd..',
    '..ll..ll..',
  ], E3, { ax: 5, ay: 12 });

  ART.e_cryomancer = S([
    '....s.....',
    '...sss....',
    '..sassa...',
    '.aammmaa..',
    '.ameemma..',
    '.ammmmma..',
    'aammmmmmaa',
    'admmmmmmda',
    '.dmmmmmmd.',
    '..dmmmmd..',
    '..dmmmmd..',
    '...dddd...',
  ], E3, { ax: 5, ay: 12 });

  ART.e_snowmaw = S([
    '..ss....ss..',
    '.saas..saas.',
    'ssaeeaaeeass',
    'saaaaaaaaaas',
    'saammmmmmaas',
    'ssmmmmmmmmss',
    '.smsmsmsms..',
    '.ss.ss.ss.s.',
    '.mm.mm.mm...',
  ], E3, { ax: 6, ay: 9 });

  ART.e_echoform = S([
    '...aaaa...',
    '..assssa..',
    '.asseessa.',
    '.assssssa.',
    'aassssssaa',
    'a.assssa.a',
    '...aaaa...',
    '....aa....',
  ], E3, { ax: 5, ay: 8 });

  /* ---------- 场景道具 ---------- */
  const PR = {
    x: PAL.st1d, y: PAL.st1m, z: PAL.st1l, e: PAL.emb, E: PAL.embH,
    w: '#6b4a2e', W: '#8f6a44', g: PAL.gold, G: PAL.goldD, s: PAL.steel, S: PAL.steelL,
    v: PAL.m1a, r: PAL.blood, b: PAL.frost, B: PAL.frostL, p: PAL.void_, P: PAL.voidL
  };
  ART.torch = S([
    '.wW.',
    '.wW.',
    '.wW.',
    '.wW.',
    'ssSs',
  ], PR, { ax: 2, ay: 5 });

  ART.chest = S([
    '..GGGGGGGG..',
    '.GggggggggG.',
    'GgggWWWWgggG',
    'GggWWWWWWggG',
    'GGGGGgGGGGGG',
    'GwwwwgwwwwwG',
    'GwWWWgWWWWwG',
    'GwWWWWWWWWwG',
    'GwwwwwwwwwwG',
    '.GGGGGGGGGG.',
  ], PR, { ax: 6, ay: 10 });

  ART.chestOpen = S([
    '..GGGGGGGG..',
    '.GggEEEEggG.',
    'GggEEEEEEggG',
    'GGGGGGGGGGGG',
    'GwEEEEEEEEwG',
    'GwWWWWWWWWwG',
    'GwwwwwwwwwwG',
    '.GGGGGGGGGG.',
  ], PR, { ax: 6, ay: 8 });

  ART.shrine = S([
    '...pPp...',
    '..pPPPp..',
    '...pPp...',
    '..ppppp..',
    '.zzzzzzz.',
    '..zyyyz..',
    '..zyyyz..',
    '.zzzzzzz.',
    'zzzzzzzzz',
  ], PR, { ax: 4, ay: 9 });

  ART.anvil = S([
    '..sSSSSss.',
    '.sSSSSSSSs',
    'sSSSSSSSSs',
    '..ssSSss..',
    '...sSSs...',
    '..sSSSSs..',
    '.sSSSSSSs.',
  ], PR, { ax: 5, ay: 7 });

  ART.pillar = S([
    '.zzzzzz.',
    'zyyyyyyz',
    '.zyyyyz.',
    '.zyyyyz.',
    '.zyyyyz.',
    '.zyyyyz.',
    '.zyyyyz.',
    'zyyyyyyz',
    'zzzzzzzz',
  ], PR, { ax: 4, ay: 9 });

  ART.crystal = S([
    '..B..',
    '.BbB.',
    'BbbbB',
    'BbbbB',
    '.BbB.',
    '..b..',
  ], PR, { ax: 2, ay: 6 });

  ART.bones = S([
    '.W..W.',
    'WWWWWW',
    '.W..W.',
  ], PR, { ax: 3, ay: 3, rim: 0.1 });

  ART.mushroom = S([
    '.vvv.',
    'vEEEv',
    '.vvv.',
    '..W..',
    '..W..',
  ], PR, { ax: 2, ay: 5 });

  ART.gear = S([
    '.s.ss.s.',
    'ssSSSSss',
    '.SSssSS.',
    'sSs..sSs',
    'sSs..sSs',
    '.SSssSS.',
    'ssSSSSss',
    '.s.ss.s.',
  ], PR, { ax: 4, ay: 8 });

  ART.portal = S([
    '..pppp..',
    '.pPPPPp.',
    'pPPEEPPp',
    'pPEEEEPp',
    'pPEEEEPp',
    'pPPEEPPp',
    '.pPPPPp.',
    '..pppp..',
  ], PR, { ax: 4, ay: 8 });

  ART.coin = S(['.g.', 'gGg', '.g.'], PR, { ax: 1, ay: 3, rim: 0.4, ao: 0.1 });
  ART.heartPk = S([
    '.r.r.',
    'rrrrr',
    'rrrrr',
    '.rrr.',
    '..r..',
  ], { r: PAL.blood }, { ax: 2, ay: 5, rim: 0.4 });

  /* ---------- 元素/技能 特效精灵 ---------- */
  ART.spark = S(['.e.', 'eEe', '.e.'], { e: PAL.emb, E: PAL.embH }, { outline: false, ax: 1, ay: 3 });

  /* ---------- 敌人索引与元数据 ---------- */
  ART.enemyKeys = {
    mossguard: 'e_mossguard', sporeling: 'e_sporeling', vinearcher: 'e_vinearcher', stonesentry: 'e_stonesentry',
    forgehusk: 'e_forgehusk', slagworm: 'e_slagworm', gunner: 'e_gunner', hammerdrone: 'e_hammerdrone',
    mirrorstalker: 'e_mirrorstalker', cryomancer: 'e_cryomancer', snowmaw: 'e_snowmaw', echoform: 'e_echoform'
  };

  /* ---------- BOSS 部件 ---------- */
  // BOSS1 石髓 · 苔巨像
  const B1 = Object.assign({}, E1);
  ART.b1_head = S([
    '....zzzzzzzz....',
    '..zzzyyyyyyzzz..',
    '.zzyyyyyyyyyyzz.',
    'zzyyxxxxxxxxyyzz',
    'zyyxxeexxeexxyyz',
    'zyyxxeexxeexxyyz',
    'zyyxxxxxxxxxxyyz',
    'zyyyyxxxxxxyyyyz',
    '.zyyyyyyyyyyyyz.',
    '..zzyyyyyyyyzz..',
    '...azzzzzzzza...',
    '..aaa.aaaa.aaa..',
  ], B1, { ax: 8, ay: 12 });
  ART.b1_body = S([
    '..aaaaaaaaaaaa..',
    '.aazzzzzzzzzzaa.',
    'aazzyyyyyyyyzzaa',
    'azzyyyyyyyyyyzza',
    'azzyyaaaaaayyzza',
    'azzyaassssaayzza',
    'azzyaseeeesayzza',
    'azzyaassssaayzza',
    'azzyyaaaaaayyzza',
    'azzyyyyyyyyyyzza',
    'aazzyyyyyyyyzzaa',
    '.aazzzzzzzzzzaa.',
    '..aaaaaaaaaaaa..',
  ], B1, { ax: 8, ay: 13 });
  ART.b1_arm = S([
    '.zzzzzz.',
    'zzyyyyzz',
    'zyyyyyyz',
    'zyyaayyz',
    'zyyyyyyz',
    'zzyyyyzz',
    '.zzzzzz.',
  ], B1, { ax: 4, ay: 7 });
  ART.b1_fist = S([
    '..zzzzzz..',
    '.zzyyyyzz.',
    'zzyyyyyyzz',
    'zyyyaayyyz',
    'zyyaaaayyz',
    'zyyyaayyyz',
    'zzyyyyyyzz',
    '.zzyyyyzz.',
    '..zzzzzz..',
  ], B1, { ax: 5, ay: 9 });

  // BOSS2 铁颚 · 熔炉守卫
  const B2 = Object.assign({}, E2);
  ART.b2_head = S([
    '...wwwwwwwwww...',
    '..wwyyyyyyyyww..',
    '.wwyyyyyyyyyyww.',
    'wwyyaaaaaaaayyww',
    'wyyaaeeaaeeaayyw',
    'wyyaaeeaaeeaayyw',
    'wyyaaaaaaaaaayyw',
    'wwyysssssssyywww',
    '.wwsassassassww.',
    '..wsassassassw..',
    '...wsssssssw....',
  ], B2, { ax: 8, ay: 11 });
  ART.b2_body = S([
    '..wwwwwwwwwwww..',
    '.wwyyyyyyyyyyww.',
    'wwyyyyyyyyyyyyww',
    'wyyyaaaaaaaayyyw',
    'wyyaasseessaayyw',
    'wyyaseeeeeesayyw',
    'wyyaasseessaayyw',
    'wyyyaaaaaaaayyyw',
    'wwyyyyyyyyyyyyww',
    '.wwyyyyyyyyyyww.',
    '..wwwwwwwwwwww..',
    '..zz..zzzz..zz..',
  ], B2, { ax: 8, ay: 12 });
  ART.b2_arm = S([
    '.wwwwww.',
    'wwyyyyww',
    'wyyaayyw',
    'wyyaayyw',
    'wwyyyyww',
    '.wwwwww.',
  ], B2, { ax: 4, ay: 6 });
  ART.b2_hammer = S([
    'wwwwwwww',
    'wyyyyyyw',
    'wyaaaayw',
    'wyaeeayw',
    'wyaaaayw',
    'wyyyyyyw',
    'wwwwwwww',
  ], B2, { ax: 4, ay: 7 });

  // BOSS3 永眠 · 霜海织者
  const B3 = Object.assign({}, E3);
  ART.b3_head = S([
    '.....ssss.....',
    '....sassas....',
    '...saaaaaas...',
    '..saammmmaas..',
    '.saammeemmaas.',
    '.saammeemmaas.',
    '.saammmmmmaas.',
    '..saammmmaas..',
    '...saaaaaas...',
    '....ssaass....',
  ], B3, { ax: 7, ay: 10 });
  ART.b3_body = S([
    '....aaaaaa....',
    '..aaammmmaaa..',
    '.aammmmmmmmaa.',
    'aammmsssmmmmaa',
    'ammmseeesmmmma',
    'ammmseeesmmmma',
    'aammmsssmmmmaa',
    '.aammmmmmmmaa.',
    '..aaammmmaaa..',
    '...aammmmaa...',
    '....aaaaaa....',
    '.....aaaa.....',
  ], B3, { ax: 7, ay: 12 });
  ART.b3_shard = S([
    '..s..',
    '.sas.',
    'saaas',
    '.sas.',
    '..s..',
  ], B3, { ax: 2, ay: 5, rim: 0.4 });

  /* ---------- 生成受击白模 & 镜像缓存 ---------- */
  ART._white = new Map();
  ART._mirror = new Map();
}

function getMirror(c) {
  if (!ART._mirror.has(c)) ART._mirror.set(c, mirror(c));
  return ART._mirror.get(c);
}
function getWhite(c) {
  if (!ART._white.has(c)) ART._white.set(c, whiteMask(c));
  return ART._white.get(c);
}

/* =========================================================
   道具图标：由形状原语程序化组合（36+ 遗物各不相同）
   ========================================================= */
const ICON_SHAPES = {
  gem: g => { g.poly([[6, 1], [10, 5], [6, 11], [2, 5]]); g.hi([[6, 3], [8, 5], [6, 7], [4, 5]]); },
  ring: g => { g.circle(6, 6, 4.4); g.cut(6, 6, 2.3); g.hi([[5, 2], [7, 2], [7, 3], [5, 3]]); },
  vial: g => { g.rect(4, 4, 5, 7); g.rect(5, 1, 3, 3); g.hi([[5, 7], [8, 7], [8, 10], [5, 10]]); },
  blade: g => { g.poly([[6, 0], [8, 4], [8, 9], [4, 9], [4, 4]]); g.rect(3, 9, 7, 2); g.hi([[6, 1], [7, 4], [7, 8], [6, 8]]); },
  heart: g => { g.poly([[2, 4], [4, 2], [6, 4], [8, 2], [10, 4], [6, 11]]); g.hi([[4, 4], [5, 4], [5, 6], [4, 6]]); },
  skull: g => { g.circle(6, 5, 4); g.rect(4, 8, 5, 3); g.cutRect(4, 4, 2, 2); g.cutRect(7, 4, 2, 2); },
  eye: g => { g.poly([[1, 6], [6, 2], [11, 6], [6, 10]]); g.cut(6, 6, 2.2); g.dot(6, 6, 1.2); },
  feather: g => { g.poly([[9, 1], [10, 4], [5, 11], [3, 10], [4, 5]]); g.hi([[7, 3], [8, 4], [5, 9], [4, 8]]); },
  coin: g => { g.circle(6, 6, 4.6); g.hi([[4, 4], [8, 4], [8, 5], [4, 5]]); g.cutRect(5, 5, 2, 3); },
  claw: g => { g.poly([[2, 10], [4, 1], [6, 3], [7, 1], [9, 3], [10, 1], [11, 10]]); },
  book: g => { g.rect(2, 2, 9, 9); g.hi([[3, 3], [5, 3], [5, 10], [3, 10]]); g.cutRect(5, 3, 1, 8); },
  bolt: g => { g.poly([[7, 0], [3, 6], [6, 6], [4, 12], [10, 5], [6, 5]]); },
  flame: g => { g.poly([[6, 0], [9, 5], [8, 8], [6, 12], [4, 8], [3, 5]]); g.hi([[6, 4], [7, 7], [6, 10], [5, 7]]); },
  shard: g => { g.poly([[6, 0], [9, 6], [6, 12], [3, 6]]); g.hi([[6, 2], [8, 6], [6, 9], [5, 6]]); },
  horn: g => { g.poly([[2, 11], [3, 4], [7, 1], [10, 2], [6, 4], [5, 11]]); },
  hourglass: g => { g.poly([[2, 1], [10, 1], [7, 6], [10, 11], [2, 11], [5, 6]]); g.hi([[4, 2], [8, 2], [6, 5], [5, 5]]); },
  chain: g => { g.circle(4, 4, 2.6); g.cut(4, 4, 1.2); g.circle(8, 8, 2.6); g.cut(8, 8, 1.2); },
  star: g => { g.poly([[6, 0], [7.4, 4.4], [12, 4.6], [8.3, 7.4], [9.6, 12], [6, 9.2], [2.4, 12], [3.7, 7.4], [0, 4.6], [4.6, 4.4]]); },
};
const ICON_NAMES = Object.keys(ICON_SHAPES);

function makeIcon(shapeName, colA, colB, seed) {
  const SZ = 13, sc = 1;
  const p = pxNew(SZ, SZ);
  // 简易矢量->像素栅格化
  const ops = [];
  const g = {
    poly(pts) { ops.push({ t: 'poly', pts, c: colA }); },
    hi(pts) { ops.push({ t: 'poly', pts, c: colB }); },
    rect(x, y, w, h) { ops.push({ t: 'poly', pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c: colA }); },
    cutRect(x, y, w, h) { ops.push({ t: 'poly', pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c: null }); },
    circle(x, y, r) { ops.push({ t: 'circ', x, y, r, c: colA }); },
    cut(x, y, r) { ops.push({ t: 'circ', x, y, r, c: null }); },
    dot(x, y, r) { ops.push({ t: 'circ', x, y, r, c: colB }); },
  };
  ICON_SHAPES[shapeName](g);
  const inPoly = (px, py, pts) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  for (const op of ops) {
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let hit = false;
      if (op.t === 'poly') hit = inPoly(cx, cy, op.pts);
      else hit = (cx - op.x) * (cx - op.x) + (cy - op.y) * (cy - op.y) <= op.r * op.r;
      if (!hit) continue;
      if (op.c === null) { const i = (y * SZ + x) * 4; p.d[i + 3] = 0; }
      else pxSet(p, x, y, op.c);
    }
  }
  let q = pxRim(p, 0.25);
  q = pxAO(q, 0.3);
  q = pxOutline(q, PAL.ink);
  return pxToCanvas(q);
}
