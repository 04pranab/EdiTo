/* =====================================================================
 *  AUTOMATION — song structure, onsets, auto background cuts, palette match, vibes, auto-produce
 * ===================================================================== */

/** Song structure from the already-computed 64-band spectrum.
 *  Sections: Foote's "audio novelty" — a checkerboard kernel slid along the diagonal of a self-similarity matrix
 *  (J. Foote, "Automatic audio segmentation using a measure of audio novelty", IEEE ICME 2000).
 *  Onsets: half-wave-rectified spectral flux with an adaptive local threshold (Bello et al., IEEE Trans. Speech Audio Process. 13(5), 2005). */
function analyzeStructure(spec) {
  const nb = spec.nb, rate = spec.rate, F = spec.frames, d = spec.data;
  // ---- onsets
  const flux = new Float32Array(F);
  for (let f = 1; f < F; f++) { let s = 0; for (let b = 0; b < nb; b++) { const v = d[f * nb + b] - d[(f - 1) * nb + b]; if (v > 0) s += v; } flux[f] = s; }
  const W = Math.round(rate * .5), onsets = []; let last = -1e9;
  const pre = new Float64Array(F + 1); for (let f = 0; f < F; f++) pre[f + 1] = pre[f] + flux[f];
  for (let f = 2; f < F - 2; f++) {
    const a = Math.max(0, f - W), b = Math.min(F, f + W + 1), mean = (pre[b] - pre[a]) / (b - a);
    if (flux[f] > mean * 1.9 + .35 && flux[f] >= flux[f - 1] && flux[f] >= flux[f + 1] && flux[f] >= flux[f - 2] && flux[f] >= flux[f + 2] && f - last > rate * .14) { onsets.push(f / rate); last = f; }
  }
  // ---- section novelty at 4 Hz
  const R = 4, step = Math.round(rate / R), N = Math.floor(F / step); if (N < 40) return { sections: [], onsets, bpm: 0 };
  const X = []; for (let i = 0; i < N; i++) { const v = new Float32Array(nb); for (let k = 0; k < step; k++) for (let b = 0; b < nb; b++) v[b] += d[(i * step + k) * nb + b] / step; X.push(v); }
  const mu = new Float32Array(nb); X.forEach(v => { for (let b = 0; b < nb; b++) mu[b] += v[b] / N; });
  X.forEach(v => { let n = 0; for (let b = 0; b < nb; b++) { v[b] -= mu[b]; n += v[b] * v[b]; } n = Math.sqrt(n) || 1; for (let b = 0; b < nb; b++) v[b] /= n; });
  const K = 16, nov = new Float32Array(N), sim = (i, j) => { let s = 0; const a = X[i], b = X[j]; for (let k = 0; k < nb; k++) s += a[k] * b[k]; return s; };
  const G = []; for (let u = -K; u < K; u++) { const row = []; for (let v = -K; v < K; v++) { const g = Math.exp(-(((u + .5) / K) ** 2 + ((v + .5) / K) ** 2) * 2); row.push(g * (u < 0 === v < 0 ? 1 : -1)); } G.push(row); }
  for (let i = K; i < N - K; i++) { let s = 0; for (let u = -K; u < K; u++) for (let v = -K; v < K; v++) s += G[u + K][v + K] * sim(i + u, i + v); nov[i] = s; }
  let m = 0, sd = 0, c = 0; for (let i = K; i < N - K; i++) { m += nov[i]; c++; } m /= c; for (let i = K; i < N - K; i++) sd += (nov[i] - m) ** 2; sd = Math.sqrt(sd / c);
  const cand = []; for (let i = K; i < N - K; i++) if (nov[i] > m + .7 * sd && nov[i] >= nov[i - 1] && nov[i] >= nov[i + 1]) cand.push([i, nov[i]]);
  cand.sort((a, b) => b[1] - a[1]); const sections = [];
  for (const [i] of cand) if (sections.every(t => Math.abs(t - i) > 10 * R)) sections.push(i);
  sections.sort((a, b) => a - b);
  // ---- tempo (autocorrelation of flux, 60–180 BPM) — informational
  let bestL = 0, bestV = 0; for (let L = Math.round(rate * 60 / 180); L <= Math.round(rate * 60 / 60); L++) { let s = 0; for (let f = L; f < F; f += 1) s += flux[f] * flux[f - L]; s /= (F - L) * (1 + .0015 * Math.abs(L - rate * .5)); if (s > bestV) { bestV = s; bestL = L; } }
  return { sections: sections.map(i => +(i / R).toFixed(2)), onsets, bpm: bestL ? Math.round(60 * rate / bestL) : 0 };
}

/** n-1 cut times for n backgrounds: equal spacing, nudged to the nearest detected section (or onset). */
function autoBackgroundTimes(n) {
  const T = P.dur, st = P.struct, out = []; if (n < 2) return out;
  for (let i = 1; i < n; i++) {
    const ideal = i * T / n, tol = T / n * .45; let best = ideal, bd = 1e9;
    if (st) {
      for (const t of st.sections) { const dd = Math.abs(t - ideal); if (dd < tol && dd < bd) { bd = dd; best = t; } }
      if (bd === 1e9) for (const t of st.onsets) { const dd = Math.abs(t - ideal); if (dd < bd && dd < 3) { bd = dd; best = t; } }
    }
    out.push(+Math.max(out.length ? out[out.length - 1] + 5 : 5, best).toFixed(2));
  }
  return out;
}
function autoBackgrounds() {
  const bs = P.backs.filter(b => b.img); if (bs.length < 2) return toast('Add at least two backgrounds first.');
  const ts = autoBackgroundTimes(bs.length), trans = ['fade', 'blur', 'zoom', 'slideL', 'wipe', 'slideR', 'flash'];
  bs.forEach((b, i) => { b.from = i ? ts[i - 1] : 0; b.to = 0; b.fade = i ? 1.8 : 1; b.trans = i ? trans[(i - 1) % trans.length] : 'fade'; });
  changed(); buildItemsPane(); buildInspector(); toast(P.struct ? `Backgrounds placed at detected song sections (${bs.length - 1} cuts).` : 'Backgrounds spread evenly (load audio for section-aware cuts).');
}

/** Dominant-colour palette (deterministic k-means on a 64×36 thumbnail) → readable text / accent / equalizer colours. */
function extractPalette(img) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 64, 36);
  const d = x.getImageData(0, 0, 64, 36).data, px = []; for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  const k = 5, cen = []; for (let i = 0; i < k; i++) cen.push(px[Math.floor((i + .5) / k * px.length)].slice());
  let asg = new Int32Array(px.length);
  for (let it = 0; it < 10; it++) {
    const sum = Array.from({ length: k }, () => [0, 0, 0, 0]);
    px.forEach((p, i) => { let b = 0, bd = 1e9; for (let j = 0; j < k; j++) { const e = (p[0] - cen[j][0]) ** 2 + (p[1] - cen[j][1]) ** 2 + (p[2] - cen[j][2]) ** 2; if (e < bd) { bd = e; b = j; } } asg[i] = b; const s = sum[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    for (let j = 0; j < k; j++) if (sum[j][3]) cen[j] = [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]];
  }
  const cnt = new Int32Array(k); asg.forEach(a => cnt[a]++);
  const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn; let h = 0, s = 0; if (dd) { s = dd / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / dd + 6) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; } return [h, s, l]; };
  const hex = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const kk = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  let best = null, bs = -1; cen.forEach((c2, j) => { const [h, s, l] = hsl(c2); const score = s * .7 + (1 - Math.abs(l - .55)) * .4 + Math.sqrt(cnt[j] / px.length) * .35; if (cnt[j] && score > bs) { bs = score; best = [h, s, l]; } });
  const [h, s0] = best; const s = Math.max(.55, Math.min(.95, s0 * 1.2));
  return { accent: hex(h, s, .66), text: hex(h, .45, .93), text2: hex(h, .75, .78), eq1: hex(h, .7, .85), eq2: hex(h, s, .6), hue: Math.round(h) };
}
function applyPalette(silent) {
  const src = (P.backs.find(b => b.img) || {}).img || P.thumb; if (!src) return toast('Add a background or thumbnail first.');
  const c = extractPalette(src), S = P.S;
  Object.assign(S.text, { color: c.text, color2: c.text2, accent: c.accent }); Object.assign(S.eq, { color: c.eq1, color2: c.eq2 });
  P.texts.forEach(t => { t.accent = c.accent; t.color = c.text; t.color2 = c.text2; });
  changed(); syncAll(); if (!silent) toast('Text, glow and equalizer colours matched to your artwork.');
}

/** Ready-made moods: colour grade + particles + text look + equalizer + light overlay in one click. */
const VIBES = [
  { id: 'golden', name: 'Golden hour', d: 'Warm dust, soft light leak', look: 'softRise', art: { particles: 'dust', sat: 1.15, contrast: 1.05, bright: 1, hue: 0, vignette: .55, dim: .16 }, eq: { color: '#ffd6aa', color2: '#ff9a5a', style: 'mirror' }, text: { color: '#fff1da', accent: '#ffb36b' }, fx: ['leak'] },
  { id: 'autumn', name: 'Autumn leaves', d: 'Falling leaves, amber glow', look: 'dreamBlur', art: { particles: 'leaves', sat: 1.2, contrast: 1.05, bright: 1, hue: -6, vignette: .6, dim: .18 }, eq: { color: '#ffcf9a', color2: '#e5702f', style: 'line' }, text: { color: '#fff0dc', accent: '#ff9f55' }, fx: ['glow'] },
  { id: 'winter', name: 'Winter snow', d: 'Cool tones, drifting snow', look: 'softRise', art: { particles: 'snow', sat: .85, contrast: 1.02, bright: 1.05, hue: 10, vignette: .45, dim: .12 }, eq: { color: '#e9f4ff', color2: '#8cc4ff', style: 'bars' }, text: { color: '#f2f8ff', accent: '#9fd0ff' }, fx: [] },
  { id: 'neon', name: 'Neon night', d: 'Punchy colour, bokeh, glitch text', look: 'neon', art: { particles: 'bokeh', sat: 1.4, contrast: 1.15, bright: .95, hue: 0, vignette: .7, dim: .25 }, eq: { color: '#46f2ff', color2: '#ff4fd8', style: 'bars' }, text: { color: '#ffffff', accent: '#ff4fd8' }, fx: ['leak'] },
  { id: 'rain', name: 'Rainy mood', d: 'Muted colour, rain, film dust', look: 'cinema', art: { particles: 'rain', sat: .7, contrast: 1.1, bright: .92, hue: 6, vignette: .65, dim: .22 }, eq: { color: '#d8e6f2', color2: '#7fa5c4', style: 'line' }, text: { color: '#eef3f8', accent: '#9bc3e6' }, fx: ['dust'] },
  { id: 'fireflies', name: 'Firefly evening', d: 'Dark teal, fireflies, glow', look: 'dreamBlur', art: { particles: 'fireflies', sat: 1.1, contrast: 1.1, bright: .92, hue: 12, vignette: .7, dim: .24 }, eq: { color: '#e6ffb8', color2: '#7bd36a', style: 'radial' }, text: { color: '#f4ffe6', accent: '#c6f26b' }, fx: ['glow'] },
  { id: 'festive', name: 'Festive', d: 'Confetti, bright and saturated', look: 'pop', art: { particles: 'confetti', sat: 1.3, contrast: 1.05, bright: 1.03, hue: 0, vignette: .4, dim: .1 }, eq: { color: '#fff2b3', color2: '#ff7a59', style: 'dots' }, text: { color: '#ffffff', accent: '#ffcf4d' }, fx: [] },
  { id: 'sakura', name: 'Sakura spring', d: 'Cherry blossom, soft sparkle', look: 'dreamBlur', art: { particles: 'sakura', particles2: 'sparkles', pAmount2: .6, sat: 1.1, contrast: 1, bright: 1.05, hue: 8, vignette: .4, dim: .1 }, eq: { color: '#ffe3ec', color2: '#ff9fbe', style: 'capsule' }, text: { color: '#fff5f8', accent: '#ff9fbe' }, fx: ['glow'] },
  { id: 'diwali', name: 'Diwali night', d: 'Sky lanterns, fireworks, marigold', look: 'softRise', art: { particles: 'lanterns', particles2: 'fireworks', pAmount2: .5, sat: 1.25, contrast: 1.12, bright: .95, hue: -4, vignette: .65, dim: .22 }, eq: { color: '#ffd36a', color2: '#ff6a2b', style: 'spikes' }, text: { color: '#fff0cf', accent: '#ffb02e' }, fx: ['leak'] },
  { id: 'love', name: 'Love song', d: 'Floating hearts, warm bokeh', look: 'dreamBlur', art: { particles: 'hearts', particles2: 'bokeh', pAmount2: .6, sat: 1.15, contrast: 1.04, bright: 1, hue: 0, vignette: .55, dim: .16 }, eq: { color: '#ffd1dc', color2: '#ff4d6d', style: 'pulse' }, text: { color: '#fff0f3', accent: '#ff7a96' }, fx: ['glow'] },
  { id: 'monsoon', name: 'Monsoon storm', d: 'Heavy rain, lightning, mist', look: 'cinema', art: { particles: 'rain', particles2: 'lightning', pAmount: 1.6, pAmount2: .6, sat: .6, contrast: 1.15, bright: .9, hue: 8, vignette: .75, dim: .28 }, eq: { color: '#dce8ff', color2: '#5c7fb5', style: 'mountain' }, text: { color: '#eef3ff', accent: '#8fb2e8' }, fx: ['dust'] },
  { id: 'magic', name: 'Magic night', d: 'Shooting stars, orbs, glitter', look: 'neon', art: { particles: 'shooting', particles2: 'orbs', pAmount2: .7, sat: 1.25, contrast: 1.12, bright: .92, hue: 10, vignette: .72, dim: .26 }, eq: { color: '#b9a6ff', color2: '#4de1ff', style: 'ring' }, text: { color: '#f4f0ff', accent: '#9b7bff' }, fx: [] },
  { id: 'aurora', name: 'Northern lights', d: 'Aurora ribbons, falling snow', look: 'softRise', art: { particles: 'aurora', particles2: 'snow', pAmount2: .7, sat: 1.15, contrast: 1.1, bright: .95, hue: 0, vignette: .6, dim: .2 }, eq: { color: '#9bffd0', color2: '#5aa8ff', style: 'ribbon' }, text: { color: '#effff8', accent: '#7bf0c0' }, fx: [] },
  { id: 'birthday', name: 'Celebration', d: 'Balloons, confetti, sparkles', look: 'pop', art: { particles: 'balloons', particles2: 'confetti', pAmount: .7, pAmount2: .8, sat: 1.3, contrast: 1.05, bright: 1.04, hue: 0, vignette: .35, dim: .08 }, eq: { color: '#fff1a8', color2: '#ff6e7f', style: 'blocks' }, text: { color: '#ffffff', accent: '#ffd23f' }, fx: [] }
];
function applyVibe(v) {
  P.layers = P.layers.filter(l => !l.fromVibe);
  Object.assign(P.S.art, { particles2: 'none', pAmount2: 1, pSpeed: 1, pSize: 1, pAlpha: 1, pBeat: 0 }, v.art); Object.assign(P.S.eq, v.eq); Object.assign(P.S.text, v.text);
  const L = LOOKS.find(l => l.id === v.look); if (L) { P.S.look = L.id; Object.assign(P.S.anim, pick(L.p, LOOK_KEYS)); P.lines.forEach(x => delete x.ov); }
  v.fx.forEach(k => { const o = newLayer(makeOverlayCanvas(k), OVERLAY_PRESETS[k]); Object.assign(o, { kind: 'overlay', preset: k, fromVibe: true, cover: true, blend: 'screen', z: 'front', scene: 'both', border: 0, shadow: 0, boil: false, motion: k === 'dust' ? 'flicker' : 'drift', inA: 'fade', outA: 'fade', inDur: 1.2, outDur: 1.2, opacity: k === 'dust' ? .55 : .45 }); imgStore.set(o.id, o.img); P.layers.push(o); });
  changed(); syncAll(); toast(`Vibe “${v.name}” applied. Everything stays editable.`);
}

/** One button: do every automatic step that has the material it needs. */
function autoProduce() {
  const done = [];
  if (app.audio && P.lines.length && !P.lines.some(l => isFinite(l.start))) { runAutoSync(); done.push('lyrics timed'); }
  if (P.backs.filter(b => b.img).length > 1) { autoBackgrounds(); done.push('backgrounds scheduled'); }
  if (P.S.art.particles === 'none' && !app.vibeDone && typeof suggestVibe === 'function' && suggestVibe()) { const s = suggestVibe(); applyVibe(s.vibe); app.vibeDone = true; done.push('mood “' + s.vibe.name + '”'); }
  if (P.backs.some(b => b.img) || P.thumb) { applyPalette(true); done.push('colours matched'); }
  if (app.names.audio && !P.S.intro.titles && P.thumb) { const nm = app.names.audio.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); if (nm) { P.S.intro.titles = '# ' + nm; done.push('intro title'); } }
  changed(); syncAll();
  toast(done.length ? 'Auto-produce: ' + done.join(' · ') : 'Nothing to automate yet — add audio, lyrics and artwork first.');
}
