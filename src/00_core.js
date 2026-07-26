/* =========================================================
   烬芯回廊 EMBERCORE — 00 核心工具层
   ========================================================= */
'use strict';

const VIEW_W = 480, VIEW_H = 270, TILE = 16;

/* ---------- 数学 ---------- */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * t; };
const TAU = Math.PI * 2;
const sign = v => v < 0 ? -1 : (v > 0 ? 1 : 0);
const approach = (v, t, s) => v < t ? Math.min(v + s, t) : Math.max(v - s, t);

/* ---------- 随机 ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
class RNG {
  constructor(seed) { this.seed = seed >>> 0; this.f = mulberry32(this.seed); }
  next() { return this.f(); }
  range(a, b) { return a + this.f() * (b - a); }
  int(a, b) { return Math.floor(a + this.f() * (b - a + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
  weighted(items, wkey) {
    let total = 0; for (const it of items) total += (wkey ? it[wkey] : it.w) || 1;
    let r = this.f() * total;
    for (const it of items) { r -= (wkey ? it[wkey] : it.w) || 1; if (r <= 0) return it; }
    return items[items.length - 1];
  }
}
let RND = new RNG(Date.now() & 0xffffffff);

/* ---------- 输入 ---------- */
const Input = {
  keys: {}, pressed: {}, released: {},
  mx: 0, my: 0, wx: 0, wy: 0,
  mdown: false, mpressed: false, rdown: false, rpressed: false,
  _scale: 1, _ox: 0, _oy: 0,
  init(canvas) {
    addEventListener('keydown', e => {
      const k = e.code;
      if (!this.keys[k]) this.pressed[k] = true;
      this.keys[k] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; this.released[e.code] = true; });
    addEventListener('blur', () => { this.keys = {}; this.mdown = false; this.rdown = false; });
    const upd = e => {
      const r = canvas.getBoundingClientRect();
      this.mx = clamp((e.clientX - r.left) / r.width * VIEW_W, 0, VIEW_W);
      this.my = clamp((e.clientY - r.top) / r.height * VIEW_H, 0, VIEW_H);
    };
    canvas.addEventListener('mousemove', upd);
    canvas.addEventListener('mousedown', e => {
      upd(e);
      if (e.button === 0) { if (!this.mdown) this.mpressed = true; this.mdown = true; }
      if (e.button === 2) { if (!this.rdown) this.rpressed = true; this.rdown = true; }
      e.preventDefault();
    });
    addEventListener('mouseup', e => {
      if (e.button === 0) this.mdown = false;
      if (e.button === 2) this.rdown = false;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  },
  down(...ks) { return ks.some(k => this.keys[k]); },
  hit(...ks) { return ks.some(k => this.pressed[k]); },
  endFrame() { this.pressed = {}; this.released = {}; this.mpressed = false; this.rpressed = false; }
};

/* ---------- 存档（安全包装，环境不支持时退回内存） ---------- */
const Store = {
  _mem: {},
  get(k, d) {
    try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { }
    return k in this._mem ? this._mem[k] : d;
  },
  set(k, v) {
    this._mem[k] = v;
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
  }
};

/* ---------- 音频（全程序化合成） ---------- */
const Audio2 = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  enabled: true, _musicTimer: 0, _step: 0, _scaleNotes: [], _root: 55,
  _biome: 0, _intensity: 0,
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 6;
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9;
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.42;
      this.sfxGain.connect(comp); this.musicGain.connect(comp); comp.connect(this.master);
      this._noiseBuf = this._makeNoise();
    } catch (e) { this.enabled = false; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  _makeNoise() {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 1.2, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  },
  noise(dur, freq, q, vol, type = 'bandpass', decay = 1) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this._noiseBuf;
    s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * decay);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(t); s.stop(t + dur + 0.05);
  },
  tone(f0, f1, dur, vol, type = 'square', detune = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (detune) o.detune.value = detune;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },
  sfx(name) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'swing': this.noise(0.13, 2100, 1.1, 0.16, 'bandpass'); break;
      case 'hit': this.noise(0.1, 900, 2.2, 0.3); this.tone(320, 90, 0.09, 0.15, 'square'); break;
      case 'crit': this.noise(0.14, 1500, 2.4, 0.34); this.tone(720, 160, 0.14, 0.19, 'sawtooth'); break;
      case 'hurt': this.tone(220, 60, 0.24, 0.26, 'sawtooth'); this.noise(0.16, 500, 1.0, 0.2); break;
      case 'dash': this.noise(0.2, 1400, 0.7, 0.14, 'lowpass', 0.9); break;
      case 'shoot': this.tone(760, 300, 0.1, 0.13, 'square'); break;
      case 'ebullet': this.tone(420, 260, 0.12, 0.11, 'triangle'); break;
      case 'explode': this.noise(0.5, 260, 0.6, 0.42, 'lowpass', 1); this.tone(150, 34, 0.42, 0.28, 'sawtooth'); break;
      case 'pickup': this.tone(680, 1180, 0.1, 0.16, 'square'); setTimeout(() => this.tone(1180, 1560, 0.09, 0.12, 'square'), 70); break;
      case 'coin': this.tone(1180, 1560, 0.06, 0.1, 'square'); break;
      case 'heal': this.tone(520, 900, 0.3, 0.16, 'sine'); break;
      case 'die': this.noise(0.42, 420, 0.7, 0.3, 'lowpass'); this.tone(300, 50, 0.42, 0.2, 'square'); break;
      case 'skill': this.tone(280, 900, 0.22, 0.18, 'sawtooth'); break;
      case 'ice': this.tone(1500, 900, 0.2, 0.13, 'triangle'); this.noise(0.24, 4200, 3, 0.12); break;
      case 'fire': this.noise(0.34, 700, 0.8, 0.22, 'lowpass'); break;
      case 'volt': this.noise(0.14, 3600, 5, 0.2); this.tone(1500, 420, 0.13, 0.11, 'square'); break;
      case 'rot': this.tone(180, 90, 0.3, 0.16, 'sawtooth'); this.noise(0.3, 340, 1.4, 0.14); break;
      case 'door': this.noise(0.4, 200, 0.5, 0.24, 'lowpass'); break;
      case 'ui': this.tone(900, 900, 0.04, 0.09, 'square'); break;
      case 'uiBig': this.tone(440, 880, 0.14, 0.14, 'square'); break;
      case 'boss': this.tone(90, 60, 1.3, 0.3, 'sawtooth'); this.noise(1.1, 160, 0.5, 0.24, 'lowpass'); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.24, 0.16, 'square'), i * 110)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, f * 0.98, 0.32, 0.16, 'triangle'), i * 160)); break;
    }
  },
  setBiome(i) {
    this._biome = i;
    const scales = [
      [0, 3, 5, 7, 10],   // 苔垣：小调五声
      [0, 1, 5, 7, 8],    // 熔渣：弗里几亚
      [0, 2, 3, 7, 9]     // 霜海：多利亚
    ];
    const roots = [55, 49, 58.27];
    this._scaleNotes = scales[i % 3]; this._root = roots[i % 3];
  },
  musicTick(dt, intensity) {
    if (!this.ctx || !this.enabled) return;
    this._intensity = lerp(this._intensity, intensity, 0.02);
    this._musicTimer -= dt;
    if (this._musicTimer > 0) return;
    const beat = 0.26 - this._intensity * 0.05;
    this._musicTimer = beat;
    this._step++;
    const sc = this._scaleNotes, root = this._root;
    const t = this.ctx.currentTime;
    // 低音脉冲
    if (this._step % 4 === 0) {
      const o = this.ctx.createOscillator(); o.type = 'triangle';
      const g = this.ctx.createGain();
      const f = root * Math.pow(2, (this._step % 16 === 8 ? 5 : 0) / 12);
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.24 + this._intensity * 0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 3.2);
      o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + beat * 3.4);
    }
    // 琶音
    if (this._intensity > 0.12 || this._step % 2 === 0) {
      const deg = sc[(this._step * 3 + Math.floor(this._step / 8)) % sc.length];
      const oct = 2 + ((this._step >> 2) % 2);
      const f = root * Math.pow(2, oct + deg / 12);
      const o = this.ctx.createOscillator(); o.type = this._biome === 1 ? 'square' : 'triangle';
      const g = this.ctx.createGain();
      const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass';
      flt.frequency.value = 900 + this._intensity * 2400;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055 + this._intensity * 0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 1.6);
      o.connect(flt); flt.connect(g); g.connect(this.musicGain);
      o.start(t); o.stop(t + beat * 1.7);
    }
    // 打击
    if (this._intensity > 0.3 && this._step % 4 === 2) {
      this.noise(0.09, 5200, 1.5, 0.05 * this._intensity, 'highpass');
    }
  }
};

/* ---------- 画布工具 ---------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
}
function hex2rgb(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function rgb2hex(r, g, b) {
  return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
function shade(hexc, amt) {
  const [r, g, b] = hex2rgb(hexc);
  if (amt >= 0) return rgb2hex(lerp(r, 255, amt), lerp(g, 255, amt), lerp(b, 255, amt));
  return rgb2hex(lerp(r, 0, -amt), lerp(g, 0, -amt), lerp(b, 0, -amt));
}
function mixHex(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return rgb2hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
