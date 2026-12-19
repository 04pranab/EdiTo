/* =====================================================================
 *  EQUALIZER — a free item: place it anywhere, resize, rotate, time it, 12 styles.
 *  Replaces the old fixed-position drawEQ. The spectrum (64 log bands) comes from audio.js.
 * ===================================================================== */
const EQ_STYLES = {
  mirror: 'Mirrored bars', bars: 'Bars (from the floor)', capsule: 'Rounded capsules', blocks: 'LED blocks', spikes: 'Spikes',
  line: 'Smooth wave', mountain: 'Filled mountain', ribbon: 'Layered ribbons', radial: 'Radial burst', ring: 'Dotted ring', pulse: 'Pulse rings', dots: 'Dots'
};
const EQ_DEFAULTS = { on: true, style: 'mirror', color: '#ffd6aa', color2: '#ff9a5a', x: .5, y: .93, w: .36, h: .07, rot: 0, bars: 48, opacity: .85, gain: 1, glow: 0, mirrorX: true, flipY: false, z: 'front', from: 0, to: 0, name: 'Equalizer', id: 'eq' };
const eqBox = (E, W, H) => ({ w: Math.max(12, E.w * W), h: Math.max(12, E.h * H * 1.7) });

Renderer.prototype.drawEQ = function (ctx, t, alpha, sp, layer) {
  const E = this.S.eq; if (!E.on || alpha < .01 || (E.z || 'front') !== layer) return;
  if (E.from > 0 && t < E.from) return; if (E.to > 0 && t > E.to) return;
  // soft appearance / disappearance at the ends of its clip
  let a = alpha; if (E.from > 0) a *= smooth(ramp(t, E.from, E.from + .4)); if (E.to > 0) a *= 1 - smooth(ramp(t, E.to - .4, E.to));
  const W = this.W, H = this.H, B = eqBox(E, W, H), bw = B.w, bh = B.h, N = Math.round(E.bars), nb = sp.length, s = this.s;
  const v = new Float32Array(N);
  for (let i = 0; i < N; i++) { const f = i / (N - 1) * (nb - 1), i0 = Math.floor(f), u = f - i0; v[i] = Math.pow(clamp(lerp(sp[i0], sp[Math.min(nb - 1, i0 + 1)], u) * E.gain), 1.3); }
  // mirrored layout puts the bass in the middle; otherwise low → high, left → right
  const M = E.mirrorX ? N * 2 : N, val = i => E.mirrorX ? v[i < N ? N - 1 - i : i - N] : v[i];
  ctx.save(); ctx.translate(E.x * W, E.y * H); ctx.rotate((E.rot || 0) * Math.PI / 180); if (E.flipY) ctx.scale(1, -1);
  ctx.globalAlpha = E.opacity * a;
  const g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2); g.addColorStop(0, E.color); g.addColorStop(1, E.color2);
  ctx.fillStyle = g; ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (E.glow > 0) { ctx.shadowColor = E.color; ctx.shadowBlur = E.glow * 28 * s; }
  const slot = bw / M, x0 = -bw / 2, gap = Math.max(1, slot * .28);
  switch (E.style) {
    case 'bars': for (let i = 0; i < M; i++) { const h = Math.max(2 * s, val(i) * bh); ctx.fillRect(x0 + i * slot, bh / 2 - h, slot - gap, h); } break;
    case 'mirror': for (let i = 0; i < M; i++) { const h = Math.max(2 * s, val(i) * bh); ctx.fillRect(x0 + i * slot, -h / 2, slot - gap, h); } break;
    case 'capsule': for (let i = 0; i < M; i += 2) { const w = Math.max(3, slot * 2 - gap * 2), h = Math.max(w, val(i) * bh); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 + i * slot, -h / 2, w, h, w / 2) : ctx.rect(x0 + i * slot, -h / 2, w, h); ctx.fill(); } break;
    case 'blocks': { const rows = 12, rh = bh / rows; for (let i = 0; i < M; i++) { const n = Math.round(val(i) * rows); for (let k = 0; k < Math.max(1, n); k++) { ctx.globalAlpha = E.opacity * a * (.55 + .45 * k / rows); ctx.fillRect(x0 + i * slot, bh / 2 - (k + 1) * rh + rh * .15, slot - gap, rh * .7); } } break; }
    case 'spikes': for (let i = 0; i < M; i++) { const h = Math.max(2 * s, val(i) * bh), x = x0 + i * slot; ctx.beginPath(); ctx.moveTo(x, bh / 2); ctx.lineTo(x + slot / 2, bh / 2 - h); ctx.lineTo(x + slot, bh / 2); ctx.closePath(); ctx.fill(); } break;
    case 'dots': for (let i = 0; i < M; i += 2) { const n = Math.min(Math.floor(bh / (slot * 4.2)) + 1, Math.round(val(i) * 9) + 1), r = Math.max(1.5, slot * .85); for (let k = 0; k < n; k++) { ctx.beginPath(); ctx.arc(x0 + i * slot + slot, bh / 2 - r - k * r * 2.5, r, 0, TAU); ctx.fill(); } } break;
    case 'line': case 'mountain': {
      const top = i => [x0 + i / (M - 1) * bw, bh / 2 - val(i) * bh]; ctx.lineWidth = Math.max(1.5, 2.4 * s); ctx.beginPath();
      if (E.style === 'line') { for (let i = 0; i < M; i++) { const [x, y] = top(i), yb = -val(i) * bh / 2 + 0; i ? ctx.lineTo(x, -val(i) * bh / 2) : ctx.moveTo(x, -val(i) * bh / 2); } for (let i = M - 1; i >= 0; i--) ctx.lineTo(x0 + i / (M - 1) * bw, val(i) * bh / 2 * .6); ctx.closePath(); ctx.globalAlpha = E.opacity * a * .25; ctx.fill(); ctx.globalAlpha = E.opacity * a; ctx.stroke(); }
      else { ctx.moveTo(x0, bh / 2); let [px, py] = top(0); ctx.lineTo(px, py); for (let i = 1; i < M; i++) { const [x, y] = top(i), mx = (px + x) / 2, my = (py + y) / 2; ctx.quadraticCurveTo(px, py, mx, my); px = x; py = y; } ctx.lineTo(px, py); ctx.lineTo(x0 + bw, bh / 2); ctx.closePath(); ctx.globalAlpha = E.opacity * a * .8; ctx.fill(); }
      break;
    }
    case 'ribbon': {
      for (let r = 0; r < 3; r++) {
        ctx.globalAlpha = E.opacity * a * (.9 - r * .27); ctx.lineWidth = Math.max(1.4, (3.2 - r) * s); ctx.beginPath();
        for (let i = 0; i < M; i++) { const x = x0 + i / (M - 1) * bw, y = Math.sin(i * .22 * (r + 1) + this.t_eq_ph(r)) * val(i) * bh * (.5 - r * .1) * (E.mirrorX ? 1 : 1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      } break;
    }
    case 'radial': { const R = Math.min(bw, bh) / 2, r0 = R * .42; ctx.lineWidth = Math.max(2, 2 * Math.PI * r0 / M * .55); for (let i = 0; i < M; i++) { const an = i / M * TAU - Math.PI / 2, r1 = r0 + Math.max(2, val(i) * (R - r0)); ctx.beginPath(); ctx.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); ctx.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); ctx.stroke(); } break; }
    case 'ring': { const R = Math.min(bw, bh) / 2, r0 = R * .55; for (let i = 0; i < M; i++) { const an = i / M * TAU - Math.PI / 2, r1 = r0 + val(i) * (R - r0) * .8, rr = Math.max(1.5, 2.6 * s * (.6 + val(i))); ctx.beginPath(); ctx.arc(Math.cos(an) * r1, Math.sin(an) * r1, rr, 0, TAU); ctx.fill(); } break; }
    case 'pulse': {
      const R = Math.min(bw, bh) / 2; let lo = 0, hi = 0, mid = 0; const q = Math.max(1, Math.floor(N / 3));
      for (let i = 0; i < q; i++) lo += v[i] / q; for (let i = q; i < 2 * q; i++) mid += v[i] / q; for (let i = 2 * q; i < N; i++) hi += v[i] / Math.max(1, N - 2 * q);
      ctx.lineWidth = Math.max(2, 4 * s); [[lo, .45, 1], [mid, .7, .7], [hi, .95, .45]].forEach(([e, rad, al]) => { ctx.globalAlpha = E.opacity * a * al; ctx.beginPath(); ctx.arc(0, 0, R * rad * (.7 + .3 * e), 0, TAU); ctx.stroke(); });
      ctx.globalAlpha = E.opacity * a * .5; ctx.beginPath(); ctx.arc(0, 0, R * .22 * (.8 + .5 * lo), 0, TAU); ctx.fill(); break;
    }
  }
  ctx.restore();
};
Renderer.prototype.t_eq_ph = function (r) { return (this._t || 0) * (1.6 + r * .7) + r * 2; };
