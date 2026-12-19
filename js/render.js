/* =====================================================================
 *  RENDERER — a pure function of time:  render(ctx, t)
 *  Used by the live preview AND by the MP4 exporter, so preview == export.
 *  Everything is drawn on <canvas> (no DOM text) so export is fast.
 * ===================================================================== */
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const ramp = (t, a, b) => (b <= a ? (t >= a ? 1 : 0) : clamp((t - a) / (b - a)));
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = (i, k = 0) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(k | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const EASE = {
  linear: x => x,
  cubic: x => 1 - Math.pow(1 - x, 3),
  quint: x => 1 - Math.pow(1 - x, 5),
  smooth: smooth,
  back: x => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  elastic: x => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (TAU / 3)) + 1),
  bounce: x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + .75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + .9375; return n * (x -= 2.625 / d) * x + .984375; }
};
const EASE_NAMES = { cubic: 'Smooth out', quint: 'Snappy out', smooth: 'Ease in-out', linear: 'Linear', back: 'Overshoot', elastic: 'Elastic', bounce: 'Bounce' };

/* ---------------------------------------------------------------- text animations
 * Each animation mutates a transform record T for ONE unit (line / word / letter).
 *   p / q = eased progress 0→1 of the in / out animation for that unit
 *   c     = {size,i,n,cxRel,t,r(k)}  (font px, unit index, unit count, x offset from row centre, time, per-unit random)
 */
const IN_ANIMS = {
  fadeRise:   { name: 'Fade & rise',      f: (T, p, c) => { T.a *= p; T.dy += (1 - p) * c.size * .30; } },
  blurFocus:  { name: 'Blur focus',       f: (T, p, c) => { T.a *= clamp(p * 1.6); T.blur = Math.max(T.blur, (1 - p) * c.size * .16); const s = 1 + (1 - p) * .08; T.sx *= s; T.sy *= s; } },
  typewriter: { name: 'Typewriter',       f: (T, p) => { T.a *= p > .02 ? 1 : 0; }, unit: 'char' },
  zoomPop:    { name: 'Zoom pop',         f: (T, p) => { T.a *= clamp(p * 2); const s = lerp(2.1, 1, p); T.sx *= s; T.sy *= s; } },
  slideLeft:  { name: 'Slide from right', f: (T, p, c) => { T.a *= clamp(p * 1.5); T.dx += (1 - p) * c.size * 2.2; } },
  slideRight: { name: 'Slide from left',  f: (T, p, c) => { T.a *= clamp(p * 1.5); T.dx -= (1 - p) * c.size * 2.2; } },
  dropBounce: { name: 'Drop & bounce',    f: (T, p, c) => { T.a *= clamp(p * 6); T.dy -= (1 - p) * c.size * 2.0; } },
  wipe:       { name: 'Wipe reveal',      f: (T, p) => { T.clip = Math.min(T.clip, p); T.clipMode = 'l'; } },
  flip:       { name: 'Card flip',        f: (T, p) => { T.a *= clamp(p * 2); T.sy *= Math.max(.001, p); } },
  tracking:   { name: 'Tracking in',      f: (T, p, c) => { T.a *= p; T.dx += c.cxRel * (1 - p) * .55; }, unit: 'char' },
  scatter:    { name: 'Scatter assemble', f: (T, p, c) => { const q = 1 - p; T.a *= clamp(p * 1.8); T.dx += (c.r(1) - .5) * c.size * 9 * q; T.dy += (c.r(2) - .5) * c.size * 5 * q; T.rot += (c.r(3) - .5) * 3 * q; }, unit: 'char' },
  glitch:     { name: 'Glitch',           f: (T, p, c) => { const fr = Math.floor(c.t * 24), r = rnd(c.i + fr * 31, 7); T.a *= p < 1 ? (r > .25 ? 1 : .15) * clamp(p * 3) : 1; T.dx += (r - .5) * c.size * .5 * (1 - p); T.split = Math.max(T.split, (1 - p) * c.size * .12); } },
  neon:       { name: 'Neon flicker',     f: (T, p, c) => { const fl = p >= 1 ? 1 : (Math.sin(p * 60 + c.i * 5) > -.1 || p > .8 ? 1 : .12); T.a *= fl * clamp(p * 3); } },
  curtain:    { name: 'Curtain split',    f: (T, p) => { T.clip = Math.min(T.clip, p); T.clipMode = 'c'; } },
  liftMask:   { name: 'Lift from mask',   f: (T, p, c) => { T.dy += (1 - p) * c.size * 1.1; T.mask = true; } }
};
const OUT_ANIMS = {
  fadeOut:  { name: 'Fade out',          f: (T, q) => { T.a *= 1 - q; } },
  fadeUp:   { name: 'Float up & fade',   f: (T, q, c) => { T.a *= 1 - q; T.dy -= q * c.size * .3; } },
  blurOut:  { name: 'Blur away',         f: (T, q, c) => { T.a *= 1 - q * q; T.blur = Math.max(T.blur, q * c.size * .16); } },
  shrink:   { name: 'Shrink & fade',     f: (T, q) => { T.a *= 1 - q; const s = 1 - q * .35; T.sx *= s; T.sy *= s; } },
  zoomOut:  { name: 'Grow & fade',       f: (T, q) => { T.a *= 1 - q; const s = 1 + q * .9; T.sx *= s; T.sy *= s; } },
  slideOut: { name: 'Slide away left',   f: (T, q, c) => { T.a *= 1 - q; T.dx -= q * c.size * 2.2; } },
  dissolve: { name: 'Dissolve (letters)', f: (T, q, c) => { const d = c.r(5) * .6, qq = clamp((q - d) / .4); T.a *= 1 - qq; T.dy -= qq * c.size * .15; } },
  dropOut:  { name: 'Fall away',         f: (T, q, c) => { T.a *= 1 - q * q; T.dy += q * q * c.size * 1.6; } },
  wipeOut:  { name: 'Wipe out',          f: (T, q) => { T.clipOut = Math.max(T.clipOut, q); } },
  none:     { name: 'Cut (instant)',     f: (T, q) => { T.a *= q >= 1 ? 0 : 1; } }
};
const IDLE_NAMES = { none: 'Still', float: 'Wave float', breathe: 'Breathe', beat: 'Beat pulse', sway: 'Sway' };
const HILITE_NAMES = { none: 'Off', fill: 'Karaoke sweep', pop: 'Word pop', underline: 'Underline' };

/* 16 one-click looks: they set animation + effect settings, never your colours/fonts */
const LOOKS = [
  { id: 'softRise',  name: 'Soft Rise',        d: 'Words drift up and fade in', p: { inA: 'fadeRise', outA: 'fadeOut', unit: 'word', inDur: .7, outDur: .45, stagger: .09, ease: 'cubic', highlight: 'none', idle: 'none', glow: .15 } },
  { id: 'dreamBlur', name: 'Dreamy Blur',      d: 'Blurred words snap into focus', p: { inA: 'blurFocus', outA: 'blurOut', unit: 'word', inDur: .95, outDur: .55, stagger: .13, ease: 'cubic', highlight: 'none', idle: 'breathe', glow: .45 } },
  { id: 'typer',     name: 'Typewriter',       d: 'Letter by letter', p: { inA: 'typewriter', outA: 'fadeOut', unit: 'char', inDur: .05, outDur: .35, stagger: .04, ease: 'linear', highlight: 'none', idle: 'none', glow: 0 } },
  { id: 'karaoke',   name: 'Karaoke Fill',     d: 'Whole line appears, colour sweeps as it is sung', p: { inA: 'fadeRise', outA: 'fadeOut', unit: 'line', inDur: .5, outDur: .4, stagger: 0, ease: 'cubic', highlight: 'fill', idle: 'none', glow: .25 } },
  { id: 'pop',       name: 'Pop & Punch',      d: 'Words burst in with overshoot', p: { inA: 'zoomPop', outA: 'shrink', unit: 'word', inDur: .55, outDur: .35, stagger: .08, ease: 'back', highlight: 'none', idle: 'beat', glow: .2 } },
  { id: 'cinema',    name: 'Cinema Wipe',      d: 'Lines reveal left to right', p: { inA: 'wipe', outA: 'wipeOut', unit: 'line', inDur: .8, outDur: .6, stagger: .12, ease: 'quint', highlight: 'none', idle: 'none', glow: .1 } },
  { id: 'slide',     name: 'Slide Flow',       d: 'Words glide in from the side', p: { inA: 'slideLeft', outA: 'slideOut', unit: 'word', inDur: .7, outDur: .5, stagger: .07, ease: 'quint', highlight: 'none', idle: 'none', glow: .1 } },
  { id: 'drop',      name: 'Drop Bounce',      d: 'Words fall and bounce', p: { inA: 'dropBounce', outA: 'dropOut', unit: 'word', inDur: .9, outDur: .5, stagger: .1, ease: 'bounce', highlight: 'none', idle: 'none', glow: 0 } },
  { id: 'flip',      name: 'Card Flip',        d: 'Words flip open', p: { inA: 'flip', outA: 'fadeUp', unit: 'word', inDur: .6, outDur: .45, stagger: .09, ease: 'back', highlight: 'none', idle: 'none', glow: .2 } },
  { id: 'tracking',  name: 'Wide Tracking',    d: 'Letters glide together from wide spacing', p: { inA: 'tracking', outA: 'blurOut', unit: 'char', inDur: 1.0, outDur: .5, stagger: .012, ease: 'cubic', highlight: 'none', idle: 'none', glow: .2 } },
  { id: 'scatter',   name: 'Scatter Assemble', d: 'Letters fly in, dissolve out', p: { inA: 'scatter', outA: 'dissolve', unit: 'char', inDur: .9, outDur: .8, stagger: .014, ease: 'cubic', highlight: 'none', idle: 'none', glow: .15 } },
  { id: 'glitch',    name: 'Glitch',           d: 'RGB-split digital jitter', p: { inA: 'glitch', outA: 'none', unit: 'word', inDur: .5, outDur: .1, stagger: .06, ease: 'linear', highlight: 'none', idle: 'none', glow: 0 } },
  { id: 'neon',      name: 'Neon Sign',        d: 'Flickers on with a strong glow', p: { inA: 'neon', outA: 'fadeOut', unit: 'word', inDur: .8, outDur: .4, stagger: .12, ease: 'linear', highlight: 'none', idle: 'none', glow: 1 } },
  { id: 'curtain',   name: 'Curtain Split',    d: 'Opens from the centre', p: { inA: 'curtain', outA: 'wipeOut', unit: 'line', inDur: .8, outDur: .55, stagger: .1, ease: 'quint', highlight: 'none', idle: 'none', glow: .2 } },
  { id: 'lift',      name: 'Lift from Mask',   d: 'Text rises out of an invisible slot', p: { inA: 'liftMask', outA: 'fadeUp', unit: 'line', inDur: .7, outDur: .45, stagger: .14, ease: 'quint', highlight: 'none', idle: 'none', glow: .1 } },
  { id: 'wave',      name: 'Wave Float',       d: 'Letters rise, then ripple gently', p: { inA: 'fadeRise', outA: 'dissolve', unit: 'char', inDur: .6, outDur: .7, stagger: .02, ease: 'cubic', highlight: 'none', idle: 'float', glow: .3 } }
];
const LOOK_KEYS = ['inA', 'outA', 'unit', 'inDur', 'outDur', 'stagger', 'ease', 'highlight', 'idle', 'glow'];

/* ---------------------------------------------------------------- defaults */
const FONT_FALLBACK = '"Noto Sans Devanagari","Noto Serif Devanagari","Nirmala UI","Mangal","Kohinoor Devanagari","Segoe UI",system-ui,sans-serif';
function defaultSettings() {
  return {
    look: 'softRise',
    text: { font: 'Tiro Devanagari Hindi', size: 84, weight: 400, italic: false, color: '#f6e9d6', color2: '#ffd2a0', gradient: false, accent: '#ffb36b',
      y: .78, x: 0, align: 'center', maxW: .84, lineH: 1.35, upper: false, letter: 0, shadow: true, stroke: 0, strokeColor: '#000000', plate: 0, plateColor: '#000000' },
    anim: { inA: 'fadeRise', outA: 'fadeOut', unit: 'word', inDur: .7, outDur: .45, stagger: .09, ease: 'cubic', lead: .3, hold: .5, highlight: 'none', idle: 'none', glow: .15, beatText: 0 },
    art: { motion: 'zoomIn', amount: .08, dim: .18, vignette: .55, grain: .05, band: .45, particles: 'dust', pAmount: 1, particles2: 'none', pAmount2: 1, pSpeed: 1, pSize: 1, pAlpha: 1, pBeat: 0, beat: .5, sat: 1, contrast: 1, bright: 1, hue: 0 },
    intro: { hold: 4, trans: 'blurDissolve', transDur: 1.4, dim: .45, titles: '', titleIn: 1.0, titleFont: 'Cinzel' },
    outro: { dur: 12, trans: 'blurDissolve', transDur: 1.8, dim: .45, titles: '' },
    eq: Object.assign({}, EQ_DEFAULTS),
    fade: { in: 1, out: 2 }
  };
}
const ART_MOTIONS = { zoomIn: 'Slow zoom in', zoomOut: 'Slow zoom out', breathe: 'Breathing zoom', panLR: 'Pan left → right', panRL: 'Pan right → left', drift: 'Floating drift', static: 'Static' };
const TRANSITIONS = { crossfade: 'Crossfade', blurDissolve: 'Blur dissolve', zoomThrough: 'Zoom through', wipe: 'Wipe', iris: 'Iris circle', flash: 'Light flash', slide: 'Slide push' };
const PARTICLES = { none: 'None', dust: 'Golden dust', snow: 'Snow', embers: 'Embers', petals: 'Petals', bokeh: 'Bokeh', leaves: 'Falling leaves', fireflies: 'Fireflies', rain: 'Rain', confetti: 'Confetti', stars: 'Twinkling stars', notes: 'Music notes',
  sakura: 'Cherry blossom', marigold: 'Marigold petals', hearts: 'Floating hearts', sparkles: 'Sparkles', glitter: 'Glitter', shooting: 'Shooting stars', lanterns: 'Sky lanterns', bubbles: 'Bubbles', mist: 'Drifting mist',
  butterflies: 'Butterflies', feathers: 'Feathers', dandelion: 'Dandelion seeds', fireworks: 'Fireworks', aurora: 'Aurora', rays: 'Light rays', ash: 'Ash & soot', lightning: 'Lightning', orbs: 'Rising orbs', balloons: 'Balloons' };

/* ---------------------------------------------------------------- paper-cut cutout layers (person / puppet PNGs) */
const LAYER_MOTIONS = { none: 'Still', sway: 'Gentle sway', bob: 'Bob up & down', breathe: 'Breathe (squash & stretch)', float: 'Float drift', swing: 'Pendulum swing', puppet: 'Puppet bend', dance: 'Beat dance', stop: 'Stop-motion wobble' };
const LAYER_IN = { pop: 'Pop up', slideL: 'Slide from left', slideR: 'Slide from right', drop: 'Drop in & bounce', unfold: 'Unfold from ground', spin: 'Spin in', cut: 'Paper cut-in (stop-motion)', fade: 'Fade', none: 'None' };
const LAYER_OUT = { fade: 'Fade', shrink: 'Shrink away', slideL: 'Slide to left', slideR: 'Slide to right', fall: 'Fall away', cut: 'Paper cut-out (stop-motion)', none: 'None' };
const PIVOTS = { bottom: 'Feet (bottom)', center: 'Centre', top: 'Top (hanging puppet)' };
let _layerId = 1;
function newLayer(img, name) {
  return { id: 'L' + (_layerId++) + '_' + Math.floor(Math.random() * 1e5), kind: 'cutout', blend: 'source-over', cover: false, name: name || 'Cutout', img, seed: Math.random(), hidden: false,
    x: .78, y: .58, h: .72, rot: 0, flip: false, opacity: 1, z: 'back', scene: 'art', from: 0, to: 0, parallax: .3,
    inA: 'pop', inDur: .8, outA: 'fade', outDur: .6, motion: 'sway', mAmt: 1, mSpeed: 1, pivot: 'bottom', bend: 0, beat: .5,
    border: 1.4, borderColor: '#ffffff', rough: .6, shadow: .65, boil: true, boilFps: 8 };
}
let _itemId = 1;
function newBack(img, name) { return { id: 'B' + (_itemId++) + '_' + Math.floor(Math.random() * 1e5), name: name || 'Background', img, from: 0, to: 0, fade: 1.5, zoom: 1, trans: 'fade', hidden: false }; }
const BACK_KEYS = ['id', 'name', 'from', 'to', 'fade', 'zoom', 'trans', 'hidden'];
const BACK_TRANS = { fade: 'Cross-fade', blur: 'Blur dissolve', slideL: 'Push from right', slideR: 'Push from left', zoom: 'Zoom in', wipe: 'Wipe', flash: 'Light flash' };
function newText(name) {
  return { id: 'T' + (_itemId++) + '_' + Math.floor(Math.random() * 1e5), name: name || 'Text', text: 'Your text', hidden: false, x: .5, y: .2, rot: 0, opacity: 1, z: 'front', scene: 'art', from: 0, to: 0,
    font: 'Tiro Devanagari Hindi', size: 70, weight: 500, italic: false, color: '#fff3df', color2: '#f0b36a', gradient: false, accent: '#f5a95c', align: 'center', maxW: .8, lineH: 1.25, upper: false, letter: 0,
    shadow: true, stroke: 0, strokeColor: '#000000', plate: 0, plateColor: '#000000',
    inA: 'fadeRise', outA: 'fadeOut', unit: 'word', inDur: .8, outDur: .6, stagger: .08, ease: 'cubic', glow: 0, idle: 'none', highlight: 'none' };
}
const TEXT_KEYS = ['id', 'name', 'text', 'hidden', 'x', 'y', 'rot', 'opacity', 'z', 'scene', 'from', 'to', 'font', 'size', 'weight', 'italic', 'color', 'color2', 'gradient', 'accent', 'align', 'maxW', 'lineH', 'upper', 'letter', 'shadow', 'stroke', 'strokeColor', 'plate', 'plateColor', 'inA', 'outA', 'unit', 'inDur', 'outDur', 'stagger', 'ease', 'glow', 'idle', 'highlight'];
const LAYER_KEYS = ['id', 'preset', 'fromVibe', 'kind', 'blend', 'cover', 'name', 'hidden', 'x', 'y', 'h', 'rot', 'flip', 'opacity', 'z', 'scene', 'from', 'to', 'parallax', 'inA', 'inDur', 'outA', 'outDur', 'motion', 'mAmt', 'mSpeed', 'pivot', 'bend', 'beat', 'border', 'borderColor', 'rough', 'shadow', 'boil', 'boilFps', 'seed'];

/* ---------------------------------------------------------------- spectrum helpers */
function sampleSpec(spec, t, out) {
  if (!spec) { out.fill(0); return out; }
  const f = t * spec.rate, i0 = Math.min(spec.frames - 1, Math.max(0, Math.floor(f))), i1 = Math.min(spec.frames - 1, i0 + 1), u = f - Math.floor(f), nb = spec.nb, d = spec.data;
  for (let b = 0; b < nb; b++) out[b] = lerp(d[i0 * nb + b], d[i1 * nb + b], u);
  return out;
}

/* ---------------------------------------------------------------- per-line placement
 * line.pos = { x, y (0..1 of the frame), rot (deg), size (multiplier), align } — every field optional.
 * Anything not set follows the project-wide position in Settings.text.                                  */
function lyricPlace(line, S, W, H, s) {
  const p = line.pos, T0 = S.text; if (!p) return { y: T0.y * H, opts: {} };
  const T = (p.size || p.align) ? Object.assign({}, T0, p.size ? { size: T0.size * p.size } : {}, p.align ? { align: p.align } : {}) : T0;
  const ox = p.x != null ? p.x * W : W / 2 + T0.x * s, oy = p.y != null ? p.y * H : T0.y * H;
  return { y: oy, opts: { T, ox, oy, rot: (p.rot || 0) * Math.PI / 180 } };
}
/* ---------------------------------------------------------------- lyric windows (no two lines at once) */
function buildWindows(lines, S) {
  const A = S.anim;
  const ok = lines.filter(l => l.text && l.text.trim() && isFinite(l.start) && isFinite(l.end) && l.end > l.start).sort((a, b) => a.start - b.start);
  const W = ok.map(l => ({ line: l, a: Math.max(0, l.start - A.lead), b: l.end + A.hold }));
  for (let i = 0; i < W.length; i++) {
    const nx = W[i + 1];
    if (nx) {
      const gap = Math.max(0, nx.line.start - W[i].line.end);
      W[i].b = W[i].line.end + Math.min(A.hold, gap * .45);
      nx.a = Math.max(nx.line.start - A.lead, W[i].b);
      if (nx.a > nx.line.start) nx.a = nx.line.start;
    }
  }
  for (const w of W) { w.b = Math.max(w.b, w.line.end + .04); w.A = Object.assign({}, S.anim, S.text.glow !== undefined ? {} : {}, w.line.ov || {}); }
  return W;
}

/* ---------------------------------------------------------------- the Renderer */
class Renderer {
  constructor() {
    this.mc = document.createElement('canvas').getContext('2d');
    this.lay = new Map(); this.W = 0; this.H = 0; this.P = null; this.sp = null; this.spb = 0;
    this.cache = {};
  }

  /** call after ANY project change (cheap) */
  prepare(P, W, H) {
    this.P = P; this.S = P.S;
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.lay.clear(); this.cache = {}; }
    this.s = H / 1080;
    this.windows = buildWindows(P.lines, P.S);
    this.dur = P.dur || 60;
    const n = P.spec ? P.spec.nb : 64;
    if (!this.sp || this.sp.length !== n) { this.sp = new Float32Array(n); }
    const A0 = P.S.art, key = [A0.particles, A0.pAmount, A0.particles2, A0.pAmount2, W].join('|');
    if (this.cache.pkey !== key) { this.cache.pkey = key; this.makeParticles(); }
    if (!this.cache.vig) this.bakeStatic();
    return this;
  }

  bakeStatic() {
    const W = this.W, H = this.H, c = this.cache;
    c.vig = document.createElement('canvas'); c.vig.width = W; c.vig.height = H;
    const v = c.vig.getContext('2d'), g = v.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * 1.0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.6, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,.95)');
    v.fillStyle = g; v.fillRect(0, 0, W, H);
    c.grain = document.createElement('canvas'); c.grain.width = c.grain.height = 256;
    const gx = c.grain.getContext('2d'), id = gx.createImageData(256, 256), r = mulberry32(11);
    for (let i = 0; i < id.data.length; i += 4) { const n = 128 + (r() - .5) * 160; id.data[i] = id.data[i + 1] = id.data[i + 2] = n; id.data[i + 3] = 255; }
    gx.putImageData(id, 0, 0);
    c.grainPat = this.mc.createPattern(c.grain, 'repeat');
    const mk = (col) => { const s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, col.replace('A', '1')); gr.addColorStop(.35, col.replace('A', '.45')); gr.addColorStop(1, col.replace('A', '0')); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return s; };
    c.sprites = { mist: (() => { const m = document.createElement('canvas'); m.width = m.height = 128; const x = m.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(235,240,250,.55)'); g.addColorStop(.5, 'rgba(235,240,250,.2)'); g.addColorStop(1, 'rgba(235,240,250,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return m; })(), dust: mk('rgba(255,214,160,A)'), snow: mk('rgba(255,255,255,A)'), embers: mk('rgba(255,140,60,A)'), bokeh: mk('rgba(255,236,210,A)'), firefly: mk('rgba(205,255,120,A)'), star: mk('rgba(235,240,255,A)') };
    c.thumbBlur = null; c.thumbBlurSrc = null;
  }

  makeParticles() {
    const A = this.S.art, W = this.W, H = this.H;
    const base = { dust: 70, snow: 90, embers: 45, petals: 36, bokeh: 16, leaves: 40, fireflies: 34, rain: 170, confetti: 90, stars: 90, notes: 16,
      sakura: 44, marigold: 40, hearts: 18, sparkles: 46, glitter: 70, shooting: 5, lanterns: 16, bubbles: 34, mist: 9, butterflies: 9, feathers: 18, dandelion: 28,
      fireworks: 5, aurora: 4, rays: 7, ash: 70, lightning: 2, orbs: 24, balloons: 9, none: 0 };
    const mk = (type, amt, seed) => { const R = mulberry32(seed), n = Math.round((base[type] || 0) * amt);
      return { type, parts: Array.from({ length: n }, (_, i) => { const d = R(); return { i, x0: R() * W, y0: R() * H, d, ph: R() * TAU, sp: .5 + R() * 1.5, sw: 10 + R() * 40 }; }) }; };
    this.systems = [mk(A.particles, A.pAmount, 2024), mk(A.particles2 || 'none', A.pAmount2 || 1, 777)].filter(x => x.parts.length);
    this.parts = this.systems.length ? this.systems[0].parts : [];
  }

  /* ---------- text layout (cached) */
  fontStr(T, px, family) { return `${T.italic ? 'italic ' : ''}${T.weight} ${px.toFixed(2)}px "${family || T.font}",${FONT_FALLBACK}`; }
  layoutLine(line, T0) {
    const T = T0 || this.S.text, s = this.s;
    const sig = [line.text, T.font, T.size, T.weight, T.italic, T.maxW, T.upper, T.letter, T.align, T.lineH, this.W].join('|');
    const hit = this.lay.get(line);
    if (hit && hit.sig === sig) return hit;
    const m = this.mc; let size = T.size * s, k = 1, L = null;
    const maxPx = T.maxW * this.W;
    for (let pass = 0; pass < 3; pass++) {
      m.font = this.fontStr(T, size); if ('letterSpacing' in m) m.letterSpacing = (T.letter * size).toFixed(2) + 'px';
      const spaceW = m.measureText(' ').width;
      let txt = line.text.trim(); if (T.upper) txt = txt.toUpperCase();
      const segs = txt.split('|').map(x => x.trim()).filter(Boolean);
      const rows = [], words = [];
      let wi = 0;
      for (const seg of segs) {
        const ws = seg.split(/\s+/).filter(Boolean);
        let cur = [], curW = 0;
        for (const w of ws) {
          const ww = m.measureText(w).width;
          if (cur.length && curW + spaceW + ww > maxPx) { rows.push(cur); cur = []; curW = 0; }
          const wd = { text: w, w: ww, wi: wi++ }; cur.push(wd); words.push(wd); curW += (cur.length > 1 ? spaceW : 0) + ww;
        }
        if (cur.length) rows.push(cur);
      }
      const rowW = rows.map(r => r.reduce((a, w, i) => a + w.w + (i ? spaceW : 0), 0));
      const widest = Math.max(1, ...rowW);
      if (widest > maxPx * 1.001 && pass < 2) { size *= maxPx / widest * .98; continue; }
      const lh = T.lineH * size, nr = rows.length;
      const asc = m.measureText('Mg').fontBoundingBoxAscent, desc = m.measureText('Mg').fontBoundingBoxDescent;
      const boff = (asc !== undefined && desc !== undefined) ? (asc - desc) / 2 : size * .35;
      const items = { line: [], word: [], char: [] };
      let cs = 0;
      rows.forEach((r, ri) => {
        const rw = rowW[ri], x0 = T.align === 'left' ? -maxPx / 2 : T.align === 'right' ? maxPx / 2 - rw : -rw / 2;
        const cy = (ri - (nr - 1) / 2) * lh, rcx = x0 + rw / 2;
        let x = x0;
        items.line.push({ text: r.map(w => w.text).join(' '), x: x0, w: rw, cy, cxRel: 0, row: ri });
        r.forEach(w => {
          w.x = x; w.cy = cy; w.row = ri; w.cxRel = x + w.w / 2 - rcx;
          items.word.push({ text: w.text, x, w: w.w, cy, cxRel: w.cxRel, row: ri, wi: w.wi });
          const segm = (typeof Intl !== 'undefined' && Intl.Segmenter) ? Array.from(new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(w.text), g => [g.index, g.segment.length]) : Array.from(w.text).map((ch, i) => [i, ch.length]);
          w.chars = segm.map(([idx, len]) => {
            const x1 = idx === 0 ? 0 : m.measureText(w.text.slice(0, idx)).width, x2 = m.measureText(w.text.slice(0, idx + len)).width;
            const ch = { text: w.text.slice(idx, idx + len), x: x + x1, w: Math.max(1, x2 - x1), cy, cxRel: x + x1 + (x2 - x1) / 2 - rcx, row: ri, wi: w.wi, ci: cs++ };
            items.char.push(ch); return ch;
          });
          x += w.w + spaceW;
        });
      });
      const nchars = words.reduce((a, w) => a + w.chars.length, 0);
      L = { sig, size, items, words, rows: nr, lh, boff, totalH: nr * lh, widest: Math.max(...rowW), nchars };
      break;
    }
    if ('letterSpacing' in m) m.letterSpacing = '0px';
    this.lay.set(line, L); return L;
  }

  /* ---------- draw one lyric block. win = {a,b,line,A}; returns visibility 0..1 */
  drawLyric(ctx, win, t, bass, opts = {}) {
    const S = this.S, T = opts.T || S.text, A = win.A, line = win.line, s = this.s, W = this.W, H = this.H;
    const lay = this.layoutLine(line, T), size = lay.size;
    const inE = EASE[A.ease] || EASE.cubic, inDef = IN_ANIMS[A.inA] || IN_ANIMS.fadeRise, outDef = OUT_ANIMS[A.outA] || OUT_ANIMS.fadeOut;
    const unit = inDef.unit === 'char' ? 'char' : (A.unit || 'word');
    const list = lay.items[unit], n = list.length;
    // timing
    const dur = Math.max(.2, line.end - line.start);
    const maxIn = Math.max(A.inDur + .05, (line.start - win.a) + dur * .5);
    const stag = n > 1 ? Math.min(A.stagger, (maxIn - A.inDur) / (n - 1)) : 0;
    const inTotal = A.inDur + stag * (n - 1);
    const outDur = Math.min(A.outDur, Math.max(.12, win.b - line.end + .1));
    const ostag = n > 1 ? Math.min(A.stagger * .35, Math.max(0, (outDur * .8)) / (n - 1)) : 0;
    const tOut0 = win.b - outDur - ostag * (n - 1);
    const vis = smooth(ramp(t, win.a, win.a + .35)) * (1 - smooth(ramp(t, win.b - Math.min(.3, outDur), win.b)));
    const ox = opts.ox !== undefined ? opts.ox : W / 2 + T.x * s, oy = opts.oy !== undefined ? opts.oy : T.y * H;
    // idle (whole-block) modifiers
    let blockS = 1, blockR = opts.rot || 0;
    if (A.idle === 'breathe') blockS = 1 + .018 * Math.sin(t * 1.3);
    else if (A.idle === 'beat') blockS = 1 + (.05 + .05 * (S.anim.beatText || 0)) * bass;
    else if (A.idle === 'sway') blockR += .012 * Math.sin(t * 1.1);
    // plate
    if (T.plate > 0 && vis > .01) {
      const pw = lay.widest + size * 1.2, ph = lay.totalH + size * .5, r = size * .35;
      ctx.save(); ctx.globalAlpha = T.plate * vis; ctx.fillStyle = T.plateColor;
      ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(ox - pw / 2, oy - ph / 2, pw, ph, r) : ctx.rect(ox - pw / 2, oy - ph / 2, pw, ph)); ctx.fill(); ctx.restore();
    }
    const font = this.fontStr(T, size);
    ctx.save(); ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (T.letter * size).toFixed(2) + 'px';
    ctx.translate(ox, oy); if (blockS !== 1 || blockR) { ctx.rotate(blockR); ctx.scale(blockS, blockS); }
    let grad = null; if (T.gradient) { grad = ctx.createLinearGradient(0, -size * .55, 0, size * .65); grad.addColorStop(0, T.color); grad.addColorStop(1, T.color2); }
    const fillCol = grad || T.color;
    const glow = A.glow || 0;
    const tr = { a: 1, dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, blur: 0, clip: 1, clipMode: 'l', clipOut: 0, mask: false, split: 0 };
    for (let i = 0; i < n; i++) {
      const it = list[i];
      tr.a = 1; tr.dx = 0; tr.dy = 0; tr.sx = 1; tr.sy = 1; tr.rot = 0; tr.blur = 0; tr.clip = 1; tr.clipMode = 'l'; tr.clipOut = 0; tr.mask = false; tr.split = 0;
      const c = { size, i, n, cxRel: it.cxRel, t, r: k => rnd(i + 17, k) };
      const p = inE(clamp((t - win.a - i * stag) / A.inDur));
      if (p < 1) inDef.f(tr, p, c);
      const q = clamp((t - tOut0 - i * ostag) / outDur);
      if (q > 0) { const qe = A.outA === 'none' ? q : smooth(q); outDef.f(tr, qe, c); }
      if (A.idle === 'float' && p >= .999) tr.dy += Math.sin(t * 2.4 + i * .55) * size * .035;
      if (tr.a <= .003) continue;
      const w = it.w, cy = it.cy;
      ctx.save();
      ctx.translate(it.x + w / 2, cy);
      const padX = size * .8, bh = size * 1.25;
      if (tr.mask) { ctx.beginPath(); ctx.rect(-w / 2 - padX, -bh / 2, w + padX * 2, bh); ctx.clip(); }
      if (tr.clip < 1) { ctx.beginPath(); if (tr.clipMode === 'c') ctx.rect(-w * tr.clip / 2 - 1, -size * 1.2, w * tr.clip + 2, size * 2.4); else ctx.rect(-w / 2 - padX * (tr.clip > 0 ? 0 : 0), -size * 1.2, w * tr.clip + 1, size * 2.4); ctx.clip(); }
      if (tr.clipOut > 0) { ctx.beginPath(); ctx.rect(-w / 2 + w * tr.clipOut, -size * 1.2, w + padX, size * 2.4); ctx.clip(); }
      ctx.translate(tr.dx, tr.dy); if (tr.rot) ctx.rotate(tr.rot); if (tr.sx !== 1 || tr.sy !== 1) ctx.scale(tr.sx, tr.sy);
      if (tr.blur > .2) ctx.filter = `blur(${tr.blur.toFixed(2)}px)`;
      const baseA = tr.a, bx = -w / 2, by = lay.boff;
      if (tr.split > .3) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = baseA * .7;
        ctx.fillStyle = '#ff2a55'; ctx.fillText(it.text, bx - tr.split, by); ctx.fillStyle = '#22e6ff'; ctx.fillText(it.text, bx + tr.split, by);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (T.shadow) { ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = size * .28; ctx.shadowOffsetY = size * .035; ctx.globalAlpha = baseA; ctx.fillStyle = fillCol; ctx.fillText(it.text, bx, by); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }
      if (glow > 0) { ctx.shadowColor = hexA(T.accent, Math.min(1, .5 + glow * .5)); ctx.shadowBlur = size * (.2 + .6 * glow); ctx.globalAlpha = baseA * (.35 + .5 * glow); ctx.fillStyle = fillCol; ctx.fillText(it.text, bx, by); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; }
      if (T.stroke > 0) { ctx.globalAlpha = baseA; ctx.lineWidth = T.stroke * s * 2; ctx.strokeStyle = T.strokeColor; ctx.strokeText(it.text, bx, by); }
      ctx.globalAlpha = baseA * (A.highlight === 'fill' ? .82 : 1); ctx.fillStyle = fillCol; ctx.fillText(it.text, bx, by);
      ctx.restore();
    }
    // karaoke-style highlight (uses word positions; gated until the line has settled)
    if (A.highlight && A.highlight !== 'none' && vis > .02) {
      const settled = smooth(ramp(t, win.a + inTotal * .6, win.a + inTotal)) * (1 - ramp(t, tOut0, tOut0 + .18));
      if (settled > .01) {
        const ws = lay.words, tot = ws.reduce((a, w) => a + w.chars.length + .6, 0);
        let acc = 0; const span = dur * .94;
        for (const w of ws) {
          const w0 = line.start + (acc / tot) * span; acc += w.chars.length + .6; const w1 = line.start + (acc / tot) * span;
          const prog = clamp((t - w0) / Math.max(.05, w1 - w0)); if (prog <= 0) continue;
          ctx.save(); ctx.translate(w.x + w.w / 2, w.cy);
          if (A.highlight === 'pop') { const sc = 1 + .12 * Math.sin(Math.PI * clamp((t - w0) / .35)); ctx.scale(sc, sc); }
          ctx.globalAlpha = settled * vis;
          if (A.highlight === 'underline') { ctx.fillStyle = T.accent; ctx.fillRect(-w.w / 2, lay.boff + size * .48, w.w * prog, Math.max(2, size * .05)); }
          else {
            if (A.highlight === 'fill') { ctx.beginPath(); ctx.rect(-w.w / 2 - 2, -size * 1.2, w.w * prog + 2, size * 2.4); ctx.clip(); }
            ctx.shadowColor = hexA(T.accent, .8); ctx.shadowBlur = size * .3; ctx.fillStyle = T.accent; ctx.fillText(w.text, -w.w / 2, lay.boff);
          }
          ctx.restore();
        }
      }
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
    return vis;
  }

  /* ---------- any number of backgrounds, cross-faded in list order */
  drawBacks(ctx, t, z, fx, fy, alpha) {
    const bs = (this.P.backs || []).filter(b => b.img), A = this.S.art, W = this.W, H = this.H;
    ctx.save();
    const g = []; if (A.sat !== 1) g.push(`saturate(${A.sat})`); if (A.contrast !== 1) g.push(`contrast(${A.contrast})`); if (A.bright !== 1) g.push(`brightness(${A.bright})`); if (A.hue) g.push(`hue-rotate(${A.hue}deg)`);
    const grade = g.join(' ');
    bs.forEach((b, i) => {
      const fd = Math.max(.01, b.fade == null ? 1.5 : b.fade), first = (i === 0 && !(b.from > 0));
      const p = first ? 1 : ramp(t, b.from || 0, (b.from || 0) + fd), e = smooth(p), tr = first ? 'fade' : (b.trans || 'fade');
      let a = e; if (b.to > 0) a *= 1 - smooth(ramp(t, b.to - fd, b.to));
      if (a < .003) return;
      const zz = z * (b.zoom || 1), done = p >= .999;
      ctx.save(); ctx.filter = grade || 'none';
      if (done || tr === 'fade') this.cover(ctx, b.img, zz, fx, fy, alpha * a);
      else if (tr === 'blur') { ctx.filter = (grade + ` blur(${((1 - e) * 16 * this.s).toFixed(1)}px)`).trim(); this.cover(ctx, b.img, zz * (1 + (1 - e) * .04), fx, fy, alpha * a); }
      else if (tr === 'slideL' || tr === 'slideR') { ctx.translate((tr === 'slideL' ? 1 : -1) * (1 - EASE.cubic(p)) * W, 0); this.cover(ctx, b.img, zz, fx, fy, alpha); }
      else if (tr === 'zoom') this.cover(ctx, b.img, zz * (1 + (1 - EASE.cubic(p)) * .35), fx, fy, alpha * clamp(p * 2));
      else if (tr === 'wipe') { const x = EASE.cubic(p) * W; ctx.beginPath(); ctx.rect(0, 0, x, H); ctx.clip(); this.cover(ctx, b.img, zz, fx, fy, alpha); }
      else if (tr === 'flash') { this.cover(ctx, b.img, zz, fx, fy, alpha * (p > .5 ? 1 : 0)); ctx.filter = 'none'; ctx.fillStyle = `rgba(255,244,225,${Math.sin(Math.PI * p) * .9 * alpha})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    });
    ctx.restore();
  }

  /* ---------- free text boxes (own font / colours / animation) */
  drawTextBoxes(ctx, t, zone, u, bass) {
    const P = this.P; if (!P.texts || !P.texts.length) return;
    const W = this.W, H = this.H, T = this.dur;
    for (const box of P.texts) {
      if (box.z !== zone || box.hidden || !box.text || !box.text.trim()) continue;
      const a0 = box.from || 0, b0 = box.to > 0 ? box.to : T; if (t < a0 || t >= b0) continue;
      let g = box.scene === 'art' ? u : box.scene === 'thumb' ? 1 - u : 1;
      if (!P.thumb || !this.hasArt) g = box.scene === 'thumb' ? 0 : 1;
      if (g < .01) continue;
      const line = box._line || (box._line = { text: '', start: 0, end: 0 });
      line.text = box.text.replace(/\n/g, '|'); line.start = a0; line.end = Math.max(a0 + .3, b0 - Math.min(box.outDur, (b0 - a0) * .5));
      ctx.save(); ctx.globalAlpha = g * (box.opacity == null ? 1 : box.opacity);
      this.drawLyric(ctx, { a: a0, b: b0, line, A: box }, t, bass, { T: box, ox: box.x * W, oy: box.y * H, rot: (box.rot || 0) * Math.PI / 180 });
      ctx.restore();
    }
  }

  /* ---------- background art */
  cover(ctx, im, z, fx, fy, alpha = 1) {
    const W = this.W, H = this.H, iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight;
    const sc = Math.max(W / iw, H / ih) * z, w = iw * sc, h = ih * sc, mx = Math.max(0, (w - W) / 2), my = Math.max(0, (h - H) / 2);
    ctx.globalAlpha = alpha; ctx.drawImage(im, (W - w) / 2 - fx * mx, (H - h) / 2 - fy * my, w, h); ctx.globalAlpha = 1;
  }
  artMotion(t) {
    const A = this.S.art, u = clamp(t / this.dur), a = A.amount; let z = 1, fx = 0, fy = 0;
    switch (A.motion) {
      case 'zoomIn': z = 1 + a * u; break;
      case 'zoomOut': z = 1 + a * (1 - u); break;
      case 'breathe': z = 1 + a * (.5 - .5 * Math.cos(TAU * t / 26)); break;
      case 'panLR': z = 1 + a; fx = lerp(-1, 1, u); break;
      case 'panRL': z = 1 + a; fx = lerp(1, -1, u); break;
      case 'drift': z = 1 + a * .8; fx = Math.sin(t * .11) * .8; fy = Math.cos(t * .083) * .6; break;
    }
    return { z, fx, fy };
  }
  drawParticles(ctx, t, alpha) {
    if (alpha < .01 || !this.systems) return; const A = this.S.art;
    const al = alpha * (A.pAlpha == null ? 1 : A.pAlpha) * Math.min(2.2, 1 + (this.bass || 0) * (A.pBeat || 0) * 1.5);
    for (const sy of this.systems) this.drawSystem(ctx, t * (A.pSpeed || 1), al, sy.type, sy.parts);
  }
  drawSystem(ctx, t, alpha, type, parts) {
    const W = this.W, H = this.H, s = this.s * (this.S.art.pSize || 1), spr = this.cache.sprites;
    const additive = { dust: 1, snow: 1, embers: 1, bokeh: 1, fireflies: 1, stars: 1, orbs: 1, sparkles: 1, glitter: 1, shooting: 1, fireworks: 1, aurora: 1, rays: 1, lightning: 1 }[type];
    ctx.save(); ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
    if (type === 'notes') { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
    for (const p of parts) {
      let x, y, a, sz;
      if (type === 'dust') { x = mod(p.x0 + (6 + 10 * p.d) * t, W + 40) - 20; y = mod(p.y0 - (4 + 9 * p.d) * t, H + 40) - 20; sz = (6 + 14 * p.d) * s; a = (.25 + .45 * (.5 + .5 * Math.sin(t * p.sp + p.ph))) * (.4 + p.d); ctx.globalAlpha = a * alpha; ctx.drawImage(spr.dust, x - sz, y - sz, sz * 2, sz * 2); }
      else if (type === 'snow') { x = mod(p.x0 + Math.sin(t * .6 + p.ph) * p.sw * s + 4 * t, W + 40) - 20; y = mod(p.y0 + (22 + 40 * p.d) * s * t, H + 40) - 20; sz = (3 + 7 * p.d) * s; ctx.globalAlpha = (.3 + .5 * p.d) * alpha; ctx.drawImage(spr.snow, x - sz, y - sz, sz * 2, sz * 2); }
      else if (type === 'embers') { x = mod(p.x0 + Math.sin(t * .8 + p.ph) * p.sw * s, W + 40) - 20; y = mod(p.y0 - (28 + 50 * p.d) * s * t, H + 40) - 20; sz = (4 + 9 * p.d) * s; a = (.35 + .6 * Math.abs(Math.sin(t * p.sp * 2 + p.ph))) * (.4 + p.d); ctx.globalAlpha = a * alpha; ctx.drawImage(spr.embers, x - sz, y - sz, sz * 2, sz * 2); }
      else if (type === 'bokeh') { x = mod(p.x0 + (5 + 8 * p.d) * t, W + 300) - 150; y = mod(p.y0 - (3 + 6 * p.d) * t, H + 300) - 150; sz = (36 + 90 * p.d) * s; ctx.globalAlpha = (.14 + .22 * (.5 + .5 * Math.sin(t * .5 + p.ph))) * alpha; ctx.drawImage(spr.bokeh, x - sz, y - sz, sz * 2, sz * 2); }
      else if (type === 'leaves') {
        const k = Math.floor(p.ph * 10) % 5, cols = ['#d9822b', '#b5392b', '#e3b13a', '#7a9a3a', '#a4551f'];
        x = mod(p.x0 + Math.sin(t * p.sp * .7 + p.ph) * p.sw * 2.2 * s - (8 + 14 * p.d) * s * t, W + 160) - 80; y = mod(p.y0 + (34 + 46 * p.d) * s * t, H + 120) - 60;
        const flip = Math.cos(t * p.sp * 1.3 + p.ph), L = (11 + 17 * (.3 + p.d)) * s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * p.sp * .8 + p.ph) * 1.1 + p.ph); ctx.scale(.35 + .65 * Math.abs(flip), 1); ctx.globalAlpha = (.55 + .4 * p.d) * alpha;
        ctx.fillStyle = cols[k]; ctx.beginPath(); ctx.moveTo(0, -L); ctx.bezierCurveTo(L * .95, -L * .45, L * .75, L * .55, 0, L); ctx.bezierCurveTo(-L * .75, L * .55, -L * .95, -L * .45, 0, -L); ctx.fill();
        ctx.strokeStyle = 'rgba(60,25,10,.55)'; ctx.lineWidth = Math.max(1, L * .07); ctx.beginPath(); ctx.moveTo(0, -L * .9); ctx.lineTo(0, L * 1.1); ctx.stroke(); ctx.restore();
      }
      else if (type === 'fireflies') {
        x = p.x0 + Math.sin(t * .23 * p.sp + p.ph) * 120 * s + Math.sin(t * .61 + p.ph * 3) * 40 * s; y = p.y0 + Math.cos(t * .19 * p.sp + p.ph) * 90 * s + Math.cos(t * .53 + p.ph * 2) * 30 * s;
        x = mod(x, W); y = mod(y, H); sz = (10 + 14 * p.d) * s; a = Math.pow(.5 + .5 * Math.sin(t * (1.2 + p.sp) + p.ph * 5), 2.2);
        ctx.globalAlpha = (.15 + .85 * a) * alpha; ctx.drawImage(spr.firefly, x - sz, y - sz, sz * 2, sz * 2);
      }
      else if (type === 'rain') {
        x = mod(p.x0 - 160 * s * t * (.5 + p.d) * .35, W + 100) - 50; y = mod(p.y0 + (900 + 700 * p.d) * s * t, H + 120) - 60; const len = (22 + 40 * p.d) * s;
        ctx.globalAlpha = (.16 + .3 * p.d) * alpha; ctx.strokeStyle = '#cfe0ff'; ctx.lineWidth = Math.max(1, (.8 + 1.1 * p.d) * s); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * .22, y - len); ctx.stroke();
      }
      else if (type === 'confetti') {
        const cols = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c']; const k = Math.floor(p.ph * 7) % 6;
        x = mod(p.x0 + Math.sin(t * p.sp + p.ph) * p.sw * 1.4 * s, W + 40) - 20; y = mod(p.y0 + (70 + 90 * p.d) * s * t, H + 60) - 30; sz = (5 + 8 * p.d) * s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 * p.sp + p.ph); ctx.scale(1, Math.cos(t * 4 * p.sp + p.ph)); ctx.globalAlpha = (.7 + .3 * p.d) * alpha; ctx.fillStyle = cols[k]; ctx.fillRect(-sz, -sz * .5, sz * 2, sz); ctx.restore();
      }
      else if (type === 'stars') {
        x = mod(p.x0 + 3 * t * p.d, W); y = p.y0 * .85; sz = (2 + 5 * p.d) * s; a = .25 + .75 * Math.pow(.5 + .5 * Math.sin(t * (.8 + p.sp * 1.6) + p.ph * 4), 1.5);
        ctx.globalAlpha = a * (.4 + .6 * p.d) * alpha; ctx.drawImage(spr.star, x - sz * 2.4, y - sz * 2.4, sz * 4.8, sz * 4.8);
        if (p.d > .55) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(1, s); const r = sz * (2.5 + 2 * a); ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke(); }
      }
      else if (type === 'notes') {
        const life = ((t * (.05 + .03 * p.d) + p.ph / TAU) % 1 + 1) % 1; x = mod(p.x0, W) + Math.sin(t * .9 + p.ph) * 34 * s; y = H * (1.05 - life * 1.15);
        sz = (10 + 14 * p.d) * s; const kind = Math.floor(p.ph * 3) % 3;   // vector notes: no font needed
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * .8 + p.ph) * .3); ctx.globalAlpha = Math.sin(Math.PI * life) * (.4 + .5 * p.d) * alpha; ctx.fillStyle = ctx.strokeStyle = this.S.text.accent; ctx.lineWidth = Math.max(1.5, sz * .16); ctx.lineCap = 'round';
        const head = (hx, hy) => { ctx.beginPath(); ctx.ellipse(hx, hy, sz * .62, sz * .44, -.45, 0, TAU); ctx.fill(); };
        if (kind === 0) { head(0, 0); ctx.beginPath(); ctx.moveTo(sz * .52, -sz * .1); ctx.lineTo(sz * .52, -sz * 2.3); ctx.quadraticCurveTo(sz * 1.6, -sz * 1.8, sz * 1.1, -sz * 1.0); ctx.stroke(); }
        else { head(0, 0); head(sz * 1.5, -sz * .35); ctx.beginPath(); ctx.moveTo(sz * .52, -sz * .1); ctx.lineTo(sz * .52, -sz * 2.2); ctx.lineTo(sz * 2.02, -sz * 2.55); ctx.lineTo(sz * 2.02, -sz * .45); ctx.stroke(); ctx.lineWidth = sz * .42; ctx.beginPath(); ctx.moveTo(sz * .5, -sz * 2.2); ctx.lineTo(sz * 2.0, -sz * 2.55); ctx.stroke(); }
        ctx.restore();
      }
      else if (type === 'petals') {
        x = mod(p.x0 - (14 + 26 * p.d) * s * t + Math.sin(t * .5 + p.ph) * p.sw * s, W + 160) - 80; y = mod(p.y0 + (18 + 26 * p.d) * s * t, H + 120) - 60;
        const flip = Math.cos(t * p.sp + p.ph); sz = (8 + 15 * (.35 + p.d)) * s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * .35 * p.sp + p.ph); ctx.scale(1, .35 + .65 * Math.abs(flip)); ctx.globalAlpha = (.25 + .5 * p.d) * alpha; ctx.fillStyle = flip > 0 ? '#e0536a' : '#a82e48'; ctx.beginPath(); ctx.ellipse(0, 0, sz, sz * .55, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      else this.drawExtraParticle(ctx, type, p, t, alpha, s, W, H, spr);
    }
    ctx.restore();
  }

  /* ---------- equalizer */
  /* ---------- paper-cut cutouts: bake border, then draw with puppet motion */
  bakeLayer(L) {
    const im = L.img, key = [L.border, L.borderColor, L.rough].join('|');
    if (L._bk && L._bk.key === key) return L._bk;
    const iw = im.width, ih = im.height, b = Math.round(L.border / 100 * ih), pad = b + 3;
    const c = document.createElement('canvas'); c.width = iw + 2 * pad; c.height = ih + 2 * pad; const x = c.getContext('2d');
    if (b > 0) {
      const sil = document.createElement('canvas'); sil.width = iw; sil.height = ih; const sx = sil.getContext('2d');
      sx.drawImage(im, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = L.borderColor; sx.fillRect(0, 0, iw, ih);
      const R = mulberry32(Math.floor(L.seed * 1e6)), steps = Math.min(40, Math.max(16, Math.round(b * 1.1)));
      for (const ring of [1, .66, .33]) for (let k = 0; k < steps; k++) { const a = k / steps * TAU, rr = b * ring * (1 + L.rough * (R() - .5) * .9); x.drawImage(sil, pad + Math.cos(a) * rr, pad + Math.sin(a) * rr); }
      x.drawImage(sil, pad, pad);
    }
    x.drawImage(im, pad, pad);
    L._bk = { key, canvas: c, pad, iw, ih, w: c.width, h: c.height, scratch: null };
    return L._bk;
  }
  layerMotion(L, t, bass, dispH) {
    const W = this.W, H = this.H, sp = L.mSpeed, A = L.mAmt, ph = L.seed * TAU;
    const m = { rot: 0, dx: 0, dy: 0, sx: 1, sy: 1, bend: 0 };
    switch (L.motion) {
      case 'sway': m.rot = Math.sin(t * 1.1 * sp + ph) * .05 * A; m.dx = Math.sin(t * .55 * sp + ph) * .004 * W * A; break;
      case 'bob': m.dy = Math.sin(t * 2 * sp + ph) * .012 * dispH * A * 3; break;
      case 'breathe': m.sy = 1 + Math.sin(t * 1.6 * sp + ph) * .028 * A; m.sx = 1 - (m.sy - 1) * .6; break;
      case 'float': m.dx = Math.sin(t * .5 * sp + ph) * .015 * W * A; m.dy = Math.cos(t * .7 * sp + ph) * .012 * H * A; m.rot = Math.sin(t * .4 * sp + ph) * .02 * A; break;
      case 'swing': m.rot = Math.sin(t * 1.5 * sp + ph) * .14 * A; break;
      case 'puppet': m.rot = Math.sin(t * .9 * sp + ph) * .025 * A; m.dy = -Math.abs(Math.sin(t * 2.6 * sp + ph)) * .012 * dispH * A; break;
      case 'dance': m.dy = -bass * .035 * dispH * A; m.rot = Math.sin(t * 3 * sp + ph) * .06 * A * (.3 + bass); m.sy = 1 - .05 * bass * A; m.sx = 1 + .05 * bass * A; break;
      case 'stop': { const f = Math.floor(t * 8 * sp); m.rot = (rnd(f, 1) - .5) * .09 * A; m.dy = (rnd(f, 2) - .5) * .01 * dispH * A; m.dx = (rnd(f, 3) - .5) * .006 * W * A; break; }
    }
    const bendAmt = L.bend + (L.motion === 'puppet' ? .8 * A : 0);
    m.bend = bendAmt * Math.sin(t * 1.3 * sp + ph);
    return m;
  }
  drawLayers(ctx, t, zone, u, bass, mo) {
    const P = this.P; if (!P.layers || !P.layers.length) return;
    const W = this.W, H = this.H, s = this.s, T = this.dur;
    for (const L of P.layers) {
      if (L.z !== zone || !L.img || L.hidden) continue;
      const from = L.from, to = L.to > 0 ? L.to : T; if (t < from || t > to) continue;
      let sceneA = L.scene === 'art' ? u : L.scene === 'thumb' ? 1 - u : 1;
      if (!P.thumb || !this.hasArt) sceneA = L.scene === 'thumb' ? 0 : 1;
      if (sceneA < .01) continue;
      const bk = this.bakeLayer(L), dispH = L.h * H, sc = dispH / bk.ih;
      const mt = this.layerMotion(L, t, bass, dispH);
      // entrance / exit
      const pin = clamp((t - from) / Math.max(.01, L.inDur)), pout = clamp((t - (to - L.outDur)) / Math.max(.01, L.outDur));
      let a = 1, dx = 0, dy = 0, sx = 1, sy = 1, rot = 0;
      if (pin < 1) switch (L.inA) {
        case 'pop': { const e = EASE.back(pin); sx = sy = Math.max(.001, e); a = clamp(pin * 4); break; }
        case 'slideL': dx = -(1 - EASE.cubic(pin)) * W * .7; break;
        case 'slideR': dx = (1 - EASE.cubic(pin)) * W * .7; break;
        case 'drop': dy = -(1 - EASE.bounce(pin)) * H * 1.1; a = clamp(pin * 8); break;
        case 'unfold': sy = Math.max(.001, EASE.back(pin)); a = clamp(pin * 4); break;
        case 'spin': { const e = EASE.cubic(pin); rot = (1 - e) * TAU; sx = sy = Math.max(.001, e); a = clamp(pin * 3); break; }
        case 'cut': { const st = Math.floor(pin * 5) / 5; sx = sy = .75 + .25 * st; rot = (rnd(Math.floor(pin * 5), 4) - .5) * .12 * (1 - st); a = pin > .01 ? 1 : 0; break; }
        case 'fade': a = pin; break;
      }
      if (pout > 0) switch (L.outA) {
        case 'fade': a *= 1 - pout; break;
        case 'shrink': { const e = 1 - EASE.cubic(pout); sx *= Math.max(.001, e); sy *= Math.max(.001, e); a *= 1 - pout * pout; break; }
        case 'slideL': dx -= EASE.cubic(pout) * W * .7; break;
        case 'slideR': dx += EASE.cubic(pout) * W * .7; break;
        case 'fall': dy += pout * pout * H * 1.1; a *= 1 - pout * pout; break;
        case 'cut': { const st = Math.floor(pout * 5) / 5; sx *= 1 - .25 * st; sy *= 1 - .25 * st; a *= pout < .99 ? 1 : 0; rot += (rnd(Math.floor(pout * 5), 6) - .5) * .12 * st; break; }
        case 'none': a *= pout >= 1 ? 0 : 1; break;
      }
      a *= L.opacity * sceneA;
      let flick = 1; if (L.motion === 'flicker') flick = .75 + .25 * rnd(Math.floor(t * 12 * L.mSpeed), 21 + (L.seed * 50 | 0)); else if (L.motion === 'pulse') flick = .8 + .2 * Math.sin(t * 2 * L.mSpeed) + .25 * bass * L.beat;
      if (L.kind !== 'overlay' || !L.cover) a *= flick;
      if (a < .004) continue;
      if (L.kind === 'overlay' && L.cover) {   // full-frame overlay (light leaks, dust, frames…)
        const dr = L.motion === 'drift' ? Math.sin(t * .25 * L.mSpeed + L.seed * 6) : 0;
        ctx.save(); ctx.globalCompositeOperation = L.blend || 'source-over'; this.cover(ctx, L.img, 1.06 + L.h * 0 , dr * .6, dr * .3, clamp(a * flick)); ctx.restore(); continue;
      }
      // stop-motion "boil": tiny quantised jitter, like real cut-paper animation
      let jx = 0, jy = 0, jr = 0, js = 1;
      if (L.boil) { const f = Math.floor(t * L.boilFps); jx = (rnd(f, 11 + (L.seed * 100 | 0)) - .5) * 3.2 * s; jy = (rnd(f, 12) - .5) * 3.2 * s; jr = (rnd(f, 13) - .5) * .014; js = 1 + (rnd(f, 14) - .5) * .012; }
      const px = -(mo.fx) * L.parallax * .05 * W, pz = 1 + (mo.z - 1) * L.parallax * .8;
      const pump = 1 + L.beat * .04 * bass;
      const pivY = L.pivot === 'bottom' ? bk.h / 2 - bk.pad : L.pivot === 'top' ? -(bk.h / 2 - bk.pad) : 0;
      const cx = L.x * W + px + dx + mt.dx + jx, cy = L.y * H + dy + mt.dy + jy;
      let src = bk.canvas, srcW = bk.w, srcH = bk.h;
      if (Math.abs(mt.bend) > .01) {
        const m = Math.round(bk.h * .14), N = 26; if (!bk.scratch) { bk.scratch = document.createElement('canvas'); bk.scratch.width = bk.w + 2 * m; bk.scratch.height = bk.h; bk.m = m; }
        const sx2 = bk.scratch.getContext('2d'); sx2.clearRect(0, 0, bk.scratch.width, bk.scratch.height);
        const sh = bk.h / N, top = L.pivot === 'top';
        for (let k = 0; k < N; k++) { const fr = top ? (k + .5) / N : 1 - (k + .5) / N, off = mt.bend * bk.h * .1 * Math.pow(fr, 1.5); sx2.drawImage(bk.canvas, 0, k * sh, bk.w, sh + 1, bk.m + off, k * sh, bk.w, sh + 1); }
        src = bk.scratch; srcW = bk.scratch.width;
      }
      ctx.save();
      ctx.globalAlpha = a; ctx.globalCompositeOperation = L.blend || 'source-over';
      ctx.translate(cx, cy + pivY * sc);
      ctx.rotate(rot + mt.rot + jr + L.rot * Math.PI / 180);
      ctx.scale(sx * mt.sx * js * pump * pz * (L.flip ? -1 : 1), sy * mt.sy * js * pump * pz);
      ctx.translate(0, -pivY * sc);
      if (L.shadow > 0) { ctx.shadowColor = `rgba(0,0,0,${.55 * L.shadow})`; ctx.shadowBlur = 22 * s * L.shadow; ctx.shadowOffsetX = 7 * s * L.shadow; ctx.shadowOffsetY = 12 * s * L.shadow; }
      ctx.drawImage(src, -srcW * sc / 2, -srcH * sc / 2, srcW * sc, srcH * sc);
      ctx.restore();
    }
  }

  /* ---------- titles on thumbnail */
  drawTitles(ctx, text, t0, t1, t, font, accent) {
    const lines = (text || '').split('\n').map(x => x.trim()).filter(Boolean); if (!lines.length) return;
    const W = this.W, H = this.H, s = this.s, m = ctx;
    const defs = lines.map(l => { if (l.startsWith('# ')) return { t: l.slice(2), sz: 118, ls: .22, w: 500, col: '#f6e9d6' }; if (l.startsWith('~ ')) return { t: l.slice(2), sz: 34, ls: .55, w: 400, col: '#e6d2b6' }; return { t: l, sz: 62, ls: .12, w: 400, col: '#f0c58f' }; });
    const gap = 26 * s, total = defs.reduce((a, d) => a + d.sz * s * 1.1, 0) + gap * (defs.length - 1);
    let y = H / 2 - total / 2;
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    defs.forEach((d, i) => {
      const a0 = t0 + i * .6, p = EASE.cubic(clamp((t - a0) / 1.3)), out = smooth(ramp(t, t1 - .6, t1));
      const alpha = p * (1 - out); const size = d.sz * s; y += size * .55;
      if (alpha > .005) {
        const ls = lerp(d.ls + .25, d.ls, p) * size;
        ctx.font = `${d.w} ${size}px "${font}",${FONT_FALLBACK}`; if ('letterSpacing' in ctx) ctx.letterSpacing = ls.toFixed(2) + 'px';
        const w = ctx.measureText(d.t).width - ls;
        ctx.globalAlpha = alpha; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = size * .4; ctx.fillStyle = d.col;
        ctx.fillText(d.t, W / 2 - w / 2, y + (1 - p) * size * .2 + size * .3);
      }
      y += size * .55 + gap;
    });
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  }

  /* ---------- thumbnail ⇄ art transition. u: 0 = thumbnail fully shown, 1 = art fully shown */
  drawThumbMix(ctx, t, u, kind, thumb, zt, drawArtFn) {
    const W = this.W, H = this.H;
    if (u >= .999 || !thumb) { drawArtFn(1, 1, 0, 0); return; }
    const art = (a = 1, zz = 1, fx = 0, fy = 0) => drawArtFn(a, zz, fx, fy);
    const th = (alpha, z = 1, dx = 0) => { ctx.save(); ctx.translate(dx, 0); this.cover(ctx, thumb, zt * z, 0, 0, alpha); ctx.restore(); };
    switch (kind) {
      case 'crossfade': art(); th(1 - smooth(u)); break;
      case 'blurDissolve': {
        art(); const b = this.thumbBlurred(thumb), e = smooth(u);
        th((1 - e) * (1 - smooth(u * 1.6)) + 0); // sharp fades first
        ctx.globalAlpha = (1 - e) * Math.min(1, u * 2.5); this.cover(ctx, b, zt * (1 + u * .05), 0, 0); ctx.globalAlpha = 1; break;
      }
      case 'zoomThrough': { const e = smooth(u); art(1, 1 + (1 - e) * .0, 0, 0); ctx.save(); this.cover(ctx, thumb, zt * (1 + e * .5), 0, 0, 1 - smooth(clamp(u * 1.3))); ctx.restore(); break; }
      case 'wipe': { art(); ctx.save(); const x = u * (W + 60) - 30; ctx.beginPath(); ctx.rect(x, 0, W - x, H); ctx.clip(); this.cover(ctx, thumb, zt, 0, 0); ctx.restore(); const g = ctx.createLinearGradient(x - 30, 0, x + 30, 0); g.addColorStop(0, 'rgba(255,220,170,0)'); g.addColorStop(.5, 'rgba(255,220,170,.55)'); g.addColorStop(1, 'rgba(255,220,170,0)'); ctx.fillStyle = g; ctx.fillRect(x - 30, 0, 60, H); break; }
      case 'iris': { art(); ctx.save(); const r = u * Math.hypot(W, H) / 2 * 1.05; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, r, 0, TAU, true); ctx.clip('evenodd'); this.cover(ctx, thumb, zt, 0, 0); ctx.restore(); ctx.strokeStyle = 'rgba(255,225,180,.5)'; ctx.lineWidth = 2 * this.s; ctx.beginPath(); ctx.arc(W / 2, H / 2, r, 0, TAU); ctx.stroke(); break; }
      case 'flash': { const e = u < .5; if (e) th(1); else art(); ctx.fillStyle = `rgba(255,244,225,${Math.sin(Math.PI * u) * .95})`; ctx.fillRect(0, 0, W, H); break; }
      case 'slide': { const e = smooth(u); art(1, 1.05 - .05 * e, 0, 0); ctx.save(); ctx.translate(-e * W, 0); this.cover(ctx, thumb, zt, 0, 0); ctx.restore(); break; }
      default: art(); th(1 - u);
    }
  }
  thumbBlurred(thumb) {
    const c = this.cache; if (c.thumbBlurSrc === thumb && c.thumbBlur) return c.thumbBlur;
    const sw = 96, sh = Math.round(96 * (thumb.height || thumb.naturalHeight) / (thumb.width || thumb.naturalWidth));
    const a = document.createElement('canvas'); a.width = sw; a.height = sh; const x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(thumb, 0, 0, sw, sh);
    const b = document.createElement('canvas'); b.width = 480; b.height = Math.round(480 * sh / sw); const y = b.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, b.width, b.height);
    c.thumbBlur = b; c.thumbBlurSrc = thumb; return b;
  }

  /* ================= THE frame function ================= */
  render(ctx, t) {
    const P = this.P, S = this.S, W = this.W, H = this.H, T = this.dur;
    const backs = (P.backs || []).filter(b => b.img), hasArt = this.hasArt = backs.length > 0;
    const art = hasArt ? backs[0].img : P.thumb, thumb = P.thumb && hasArt ? P.thumb : null;
    t = clamp(t, 0, T);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const sp = sampleSpec(P.spec, t, this.sp);
    let bass = 0; { const k = Math.max(2, Math.round(sp.length * .1)); for (let i = 0; i < k; i++) bass += sp[i]; bass /= k; }
    const I = S.intro, O = S.outro;
    // thumbnail visibility k (1 = thumbnail only)
    const outroStart = T - O.dur;
    let u = 1, which = 'in'; // u: art progress
    if (thumb) {
      if (t < I.hold + I.transDur && I.hold > 0) { u = ramp(t, I.hold, I.hold + I.transDur); which = 'in'; }
      if (O.dur > 0 && t >= outroStart) { u = 1 - ramp(t, outroStart, outroStart + O.transDur); which = 'out'; }
      if (I.hold <= 0 && t < outroStart) u = 1;
    }
    const mo = this.artMotion(t), bz = 1 + S.art.beat * .03 * bass;
    const kind = which === 'in' ? I.trans : O.trans;
    const drawArt = (alpha, zz, fx, fy) => {
      ctx.save(); if (hasArt) this.drawBacks(ctx, t, mo.z * bz * (zz || 1), mo.fx + (fx || 0), mo.fy + (fy || 0), alpha);
      if (S.art.dim > 0) { ctx.globalAlpha = S.art.dim * alpha; ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, W, H); }
      ctx.globalAlpha = 1; this.bass = bass; this.drawParticles(ctx, t, alpha); ctx.restore();
    };
    const zt = 1 + .05 * clamp(which === 'in' ? t / Math.max(1, I.hold + I.transDur) : (t - outroStart) / Math.max(1, O.dur));
    if (thumb && u < .999) {
      // dim thumbnail while titles are visible
      const dimK = which === 'in' ? (I.titles ? smooth(ramp(t, I.titleIn - .3, I.titleIn + .6)) * (1 - smooth(ramp(t, I.hold - .6, I.hold))) : 0) : (O.titles ? smooth(ramp(t, outroStart + O.transDur * .6, outroStart + O.transDur + 1)) : 0);
      const dimAmt = (which === 'in' ? I.dim : O.dim) * dimK;
      const thumbOnly = (a, z, fx, fy) => { drawArt(a, z, fx, fy); };
      this.drawThumbMix(ctx, t, u, kind, thumb, zt, thumbOnly);
      if (dimAmt > 0.003 && u < .5) { ctx.globalAlpha = dimAmt * (1 - u * 2); ctx.fillStyle = '#05020a'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    } else if (!thumb && P.thumb && !hasArt) {
      this.cover(ctx, P.thumb, mo.z, mo.fx, mo.fy);
    } else drawArt(1, 1, 0, 0);
    const kThumb = thumb ? 1 - u : 0;
    // vignette
    if (S.art.vignette > 0) { ctx.globalAlpha = S.art.vignette; ctx.drawImage(this.cache.vig, 0, 0); ctx.globalAlpha = 1; }
    // paper-cut cutouts placed behind the lyrics
    this.drawLayers(ctx, t, 'back', u, bass, mo);
    this.drawTextBoxes(ctx, t, 'back', u, bass);
    const eqA = clamp(1 - kThumb * 1.4) * smooth(ramp(t, 0, 1.2)); this._t = t; this.drawEQ(ctx, t, eqA, sp, 'back');
    // lyrics
    let cur = null; for (const w of this.windows) { if (t >= w.a && t < w.b) { cur = w; break; } }
    const lyricGate = clamp(1 - kThumb * 1.4);
    if (cur && lyricGate > .01) {
      const lp = lyricPlace(cur.line, S, W, H, this.s);
      if (S.art.band > 0) {
        const cy = lp.y, bh = 260 * this.s * (S.text.size / 84), g = ctx.createLinearGradient(0, cy - bh, 0, cy + bh), vv = smooth(ramp(t, cur.a, cur.a + .4)) * (1 - smooth(ramp(t, cur.b - .3, cur.b)));
        g.addColorStop(0, 'rgba(4,1,6,0)'); g.addColorStop(.5, `rgba(4,1,6,${S.art.band * vv * lyricGate})`); g.addColorStop(1, 'rgba(4,1,6,0)'); ctx.fillStyle = g; ctx.fillRect(0, cy - bh, W, bh * 2);
      }
      ctx.save(); ctx.globalAlpha = lyricGate; this.drawLyric(ctx, cur, t, bass, lp.opts); ctx.restore();
    }
    // cutouts placed in front of the lyrics
    this.drawLayers(ctx, t, 'front', u, bass, mo);
    this.drawTextBoxes(ctx, t, 'front', u, bass);
    // equalizer
    this.drawEQ(ctx, t, eqA, sp, 'front');
    // titles on the thumbnail
    if (thumb) {
      if (I.titles && t < I.hold + I.transDur) this.drawTitles(ctx, I.titles, I.titleIn, I.hold, t, I.titleFont, S.text.accent);
      if (O.titles && t >= outroStart) this.drawTitles(ctx, O.titles, outroStart + O.transDur * .7, T + 5, t, I.titleFont, S.text.accent);
    }
    // grain
    if (S.art.grain > 0) {
      const fr = Math.floor(t * 24), ox = Math.floor(rnd(fr, 3) * 256), oy = Math.floor(rnd(fr, 9) * 256);
      ctx.save(); ctx.globalAlpha = S.art.grain; ctx.globalCompositeOperation = 'overlay'; ctx.translate(-ox, -oy); ctx.fillStyle = this.cache.grainPat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
    }
    // master fades
    const black = Math.max(1 - smooth(ramp(t, 0, Math.max(.01, S.fade.in))), smooth(ramp(t, T - Math.max(.01, S.fade.out), T - .05)));
    if (black > .001 && !this.editing) { ctx.globalAlpha = black; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }
}
function mod(a, n) { return ((a % n) + n) % n; }
function hexA(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
