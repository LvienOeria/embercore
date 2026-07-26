/* =========================================================
   烬芯回廊 EMBERCORE — 70 界面层（DOM 叠加，支持中文字形）
   ========================================================= */
const UI = {
  el: {}, modalOpen: false, _iconCache: new Map(),

  q(id) { return document.getElementById(id); },

  init() {
    ['hud', 'overlay', 'banner', 'bossbar', 'title', 'toast', 'minimap', 'prompt'].forEach(k => this.el[k] = this.q(k));
    this.buildHud();
  },

  iconCanvas(shape, colA, colB, size = 26) {
    const key = shape + colA + colB;
    let src = this._iconCache.get(key);
    if (!src) { src = makeIcon(shape, colA, colB); this._iconCache.set(key, src); }
    // 每次返回全新画布（canvas.cloneNode 不复制位图内容）
    const c = makeCanvas(src.width * 3, src.height * 3);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0, c.width, c.height);
    c.style.width = size + 'px'; c.style.height = size + 'px';
    c.className = 'ic';
    return c;
  },

  coreIcon(coreId, size = 26) {
    const c = CORE_BY_ID[coreId];
    return this.iconCanvas(c.icon, ELEM[c.el].color, ELEM[c.el].icon, size);
  },
  relicIcon(rid, size = 26) {
    const r = RELIC_BY_ID[rid];
    return this.iconCanvas(r.icon, r.c, shade(r.c, .45), size);
  },

  buildHud() {
    this.el.hud.innerHTML = `
      <div class="hud-left">
        <div class="hpwrap">
          <div class="hpbar"><div id="hpfill"></div><div id="shfill"></div><div id="hptext"></div></div>
        </div>
        <div class="row">
          <div class="chip" id="goldchip"><span class="cg">◆</span> <b id="goldnum">0</b></div>
          <div class="chip" id="wpnchip">武器</div>
        </div>
        <div class="relicrow" id="relicrow"></div>
      </div>
      <div class="hud-right">
        <div class="floorinfo"><b id="floorname"></b><span id="roominfo"></span></div>
        <div id="dashdots" class="dashdots"></div>
      </div>
      <div class="corebar" id="corebar"></div>`;
    this.hp = this.q('hpfill'); this.sh = this.q('shfill'); this.hpt = this.q('hptext');
  },

  updateHud(P, G) {
    const pct = clamp(P.hp / P.maxHp, 0, 1) * 100;
    this.hp.style.width = pct + '%';
    this.sh.style.width = clamp(P.shield / P.maxHp, 0, 1) * 100 + '%';
    this.hpt.textContent = Math.ceil(P.hp) + ' / ' + Math.round(P.maxHp) + (P.shield > 0 ? '  +' + Math.round(P.shield) : '');
    this.q('goldnum').textContent = P.gold;
    this.q('wpnchip').textContent = P.weapon.name;
    this.q('floorname').innerHTML = `<span style="color:${BIOMES[G.biome].accent}">${BIOMES[G.biome].name}</span> <span class="dim">${G.floorIdx + 1}-${G.roomsCleared}</span>` + (G.loop > 0 ? ` <span class="loop">轮回 ${G.loop + 1}</span>` : '');
    this.q('roominfo').textContent = G.room ? ({ start: '入口', combat: '战斗', elite: '精英', shop: '商栈', treasure: '宝藏', shrine: '祭坛', boss: '守关者' })[G.room.type] : '';

    // 冲刺点
    let dd = '';
    for (let i = 0; i < P.dashMax; i++) dd += `<i class="${i < P.dashCharge ? 'on' : ''}"></i>`;
    this.q('dashdots').innerHTML = dd;

    // 芯核栏
    const cb = this.q('corebar');
    const keys = ['E / 右键', 'Q', 'R'];
    let html = '';
    for (let i = 0; i < P.slots; i++) {
      const id = P.cores[i];
      const cd = P.coreCd[i], cdm = (P.coreCdMax && P.coreCdMax[i]) || 1;
      const ratio = cd > 0 ? clamp(cd / cdm, 0, 1) : 0;
      if (id) {
        const c = CORE_BY_ID[id], lv = P.coreLevel(id);
        html += `<div class="coreslot ${cd > 0 ? 'cool' : 'ready'}" data-core="${id}">
          <div class="cov" style="height:${ratio * 100}%"></div>
          <div class="ci" id="coreicon${i}"></div>
          <div class="cn">${c.name}<em>Lv${lv}</em></div>
          <div class="ck">${keys[i]}</div>
          ${cd > 0 ? `<div class="cdnum">${cd.toFixed(1)}</div>` : ''}
        </div>`;
      } else {
        html += `<div class="coreslot empty"><div class="cn">空插槽</div><div class="ck">${keys[i]}</div></div>`;
      }
    }
    if (P.reson) html += `<div class="reson" style="color:${P.reson.col}">${P.reson.text}</div>`;
    cb.innerHTML = html;
    for (let i = 0; i < P.slots; i++) {
      const id = P.cores[i];
      if (!id) continue;
      const host = this.q('coreicon' + i);
      if (host) host.appendChild(this.coreIcon(id, 22));
    }

    // 遗物
    const rr = this.q('relicrow');
    if (rr._n !== P.relics.length) {
      rr._n = P.relics.length;
      rr.innerHTML = '';
      for (const rid of P.relics) {
        const r = RELIC_BY_ID[rid];
        const d = document.createElement('div');
        d.className = 'relic'; d.style.borderColor = RARITY[r.r].color;
        d.appendChild(this.relicIcon(rid, 18));
        d.title = r.name + '：' + r.desc;
        const tip = document.createElement('span'); tip.className = 'rtip';
        tip.innerHTML = `<b style="color:${RARITY[r.r].color}">${r.name}</b><br>${r.desc}`;
        d.appendChild(tip);
        rr.appendChild(d);
      }
    }
  },

  setBossBar(b) {
    if (!b || b.dead && b.deathT > 1.6) { this.el.bossbar.style.display = 'none'; return; }
    this.el.bossbar.style.display = 'block';
    const f = clamp(b.hp / b.maxHp, 0, 1);
    this.el.bossbar.innerHTML = `
      <div class="bname">${b.name} <em>${b.en}</em></div>
      <div class="bbar"><div class="bfill" style="width:${f * 100}%"></div>
        <div class="bseg" style="left:65%"></div><div class="bseg" style="left:30%"></div></div>
      <div class="bsub">${b.subtitle} · 第 ${b.phase} 阶段</div>`;
  },

  banner(text, sub) {
    const b = this.el.banner;
    b.innerHTML = `<div class="bg1">${text}</div>${sub ? `<div class="bg2">${sub}</div>` : ''}`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  },

  toast(text, col) {
    const t = document.createElement('div');
    t.className = 'toastmsg'; t.style.color = col || '#fff'; t.textContent = text;
    this.el.toast.appendChild(t);
    setTimeout(() => t.classList.add('out'), 1600);
    setTimeout(() => t.remove(), 2300);
  },

  prompt(text) {
    this.el.prompt.style.display = text ? 'block' : 'none';
    if (text) this.el.prompt.innerHTML = text;
  },

  /* ---- 通用弹窗 ---- */
  closeModal() {
    this.el.overlay.innerHTML = '';
    this.el.overlay.classList.remove('on');
    this.modalOpen = false;
    this._keyHandler = null;
  },

  showCards(title, sub, cards, onPick, opt = {}) {
    this.modalOpen = true;
    const ov = this.el.overlay;
    ov.classList.add('on');
    let html = `<div class="panel"><div class="ptitle">${title}</div><div class="psub">${sub || ''}</div><div class="cards">`;
    cards.forEach((c, i) => {
      html += `<div class="card ${c.disabled ? 'dis' : ''}" data-i="${i}" style="--ac:${c.color}">
        <div class="cardtop"><div class="cicon" id="cardic${i}"></div></div>
        <div class="cname" style="color:${c.color}">${c.name}</div>
        <div class="ctag">${c.tag || ''}</div>
        <div class="cdesc">${c.desc}</div>
        ${c.extra ? `<div class="cextra">${c.extra}</div>` : ''}
        <div class="ckey">${i + 1}</div>
      </div>`;
    });
    html += `</div>`;
    if (opt.skip) html += `<div class="skipbtn" id="skipbtn">${opt.skip}</div>`;
    html += `</div>`;
    ov.innerHTML = html;
    cards.forEach((c, i) => {
      const host = this.q('cardic' + i);
      if (host && c.icon) host.appendChild(c.icon);
    });
    const pick = i => {
      if (cards[i] && cards[i].disabled) { Audio2.sfx('ui'); return; }
      Audio2.sfx('uiBig');
      this.closeModal();
      onPick(i);
    };
    ov.querySelectorAll('.card').forEach(el => el.onclick = () => pick(+el.dataset.i));
    if (opt.skip) this.q('skipbtn').onclick = () => { Audio2.sfx('ui'); this.closeModal(); onPick(-1); };
    this._keyHandler = e => {
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (n >= 0 && n < cards.length) pick(n);
      if (e.code === 'Escape' && opt.skip) { this.closeModal(); onPick(-1); }
    };
  },

  keydown(e) { if (this._keyHandler) this._keyHandler(e); },

  drawMinimap(G) {
    const mm = this.el.minimap;
    const rooms = G.floor.rooms;
    let minx = 9, maxx = -9, miny = 9, maxy = -9;
    for (const r of rooms) { minx = Math.min(minx, r.gx); maxx = Math.max(maxx, r.gx); miny = Math.min(miny, r.gy); maxy = Math.max(maxy, r.gy); }
    const cw = 15, gap = 3;
    const W = (maxx - minx + 1) * (cw + gap), H = (maxy - miny + 1) * (cw + gap);
    let html = `<div class="mmwrap" style="width:${W}px;height:${H}px">`;
    for (const r of rooms) {
      if (!r.visited && !r.seen) continue;
      const x = (r.gx - minx) * (cw + gap), y = (r.gy - miny) * (cw + gap);
      const cls = ['mmr'];
      if (r === G.room) cls.push('cur');
      if (!r.visited) cls.push('unk');
      const mark = { boss: '☠', shop: '$', treasure: '▣', shrine: '♦', elite: '✦', start: '⌂' }[r.type] || '';
      html += `<div class="${cls.join(' ')}" style="left:${x}px;top:${y}px;width:${cw}px;height:${cw}px">${r.visited || r.type === 'boss' ? mark : '?'}</div>`;
    }
    html += '</div>';
    mm.innerHTML = html;
  }
};
