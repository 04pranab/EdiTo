/* =====================================================================
 *  PARTICLES — extra effect types (all vector-drawn, no images, no fonts).
 *  Called per particle from Renderer.drawSystem for every type the core doesn't handle.
 * ===================================================================== */
const PARTICLE_GROUPS = {
  'Nature': ['leaves', 'sakura', 'marigold', 'petals', 'feathers', 'dandelion', 'butterflies', 'fireflies'],
  'Weather': ['snow', 'rain', 'mist', 'lightning', 'ash', 'rays', 'aurora'],
  'Magic & light': ['sparkles', 'glitter', 'stars', 'shooting', 'orbs', 'bokeh', 'dust', 'embers'],
  'Celebration': ['fireworks', 'confetti', 'balloons', 'lanterns', 'hearts', 'notes', 'bubbles']
};
const PCOL = { sakura: ['#ffc2d4', '#ffa6c1', '#ffdbe6', '#ff8fb3'], marigold: ['#ff9f1c', '#ffb703', '#fb8500', '#ffd166'], hearts: ['#ff5a7a', '#ff8fab', '#ffb3c6', '#ff4d6d'], balloons: ['#ff5a6e', '#ffc93c', '#4cc9f0', '#7bd389', '#b388ff', '#ff9f43'], butterflies: ['#ffb347', '#7fd1ff', '#ff8fd0', '#c3a6ff'] };

Renderer.prototype.drawExtraParticle = function (ctx, type, p, t, alpha, s, W, H, spr) {
  let x, y, a, sz;
  const col = PCOL[type], k = Math.floor(p.ph * 10) % 4;
  switch (type) {
    case 'sakura': case 'marigold': {
      const L = (10 + 14 * (.3 + p.d)) * s * (type === 'marigold' ? .8 : 1), flip = Math.cos(t * p.sp * 1.4 + p.ph);
      x = mod(p.x0 + Math.sin(t * p.sp * .6 + p.ph) * p.sw * 1.8 * s - (6 + 10 * p.d) * s * t, W + 120) - 60; y = mod(p.y0 + (26 + 34 * p.d) * s * t, H + 100) - 50;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * p.sp * .5 + p.ph + Math.sin(t * p.sp) * .6); ctx.scale(.4 + .6 * Math.abs(flip), 1); ctx.globalAlpha = (.6 + .35 * p.d) * alpha; ctx.fillStyle = col[k];
      ctx.beginPath();
      if (type === 'sakura') { ctx.moveTo(0, L); ctx.bezierCurveTo(L * .9, L * .4, L * .7, -L * .8, L * .12, -L); ctx.lineTo(0, -L * .76); ctx.lineTo(-L * .12, -L); ctx.bezierCurveTo(-L * .7, -L * .8, -L * .9, L * .4, 0, L); }
      else ctx.ellipse(0, 0, L * .55, L, 0, 0, TAU);
      ctx.fill(); ctx.restore(); break;
    }
    case 'hearts': {
      const life = ((t * (.045 + .03 * p.d) + p.ph / TAU) % 1 + 1) % 1; x = mod(p.x0, W) + Math.sin(t * .8 + p.ph) * 30 * s; y = H * (1.05 - life * 1.15); sz = (11 + 16 * p.d) * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t + p.ph) * .3); ctx.globalAlpha = Math.min(1, Math.sin(Math.PI * life) * (.75 + .3 * p.d)) * alpha; ctx.fillStyle = col[k];
      ctx.beginPath(); ctx.moveTo(0, sz * .9); ctx.bezierCurveTo(-sz * 1.3, -sz * .1, -sz * .7, -sz, 0, -sz * .35); ctx.bezierCurveTo(sz * .7, -sz, sz * 1.3, -sz * .1, 0, sz * .9); ctx.fill(); ctx.restore(); break;
    }
    case 'sparkles': {
      const per = 1.4 + p.sp * 1.8, tt = t + p.ph * per, cyc = Math.floor(tt / per), ph = (tt % per) / per, seed = cyc * 17 + p.i * 5;
      x = W * rnd(seed, 1); y = H * rnd(seed, 2); a = Math.sin(Math.PI * ph); a *= a; sz = (3 + 7 * p.d) * s * (1 + rnd(seed, 3));
      ctx.globalAlpha = a * alpha; ctx.drawImage(spr.star, x - sz * 2.4, y - sz * 2.4, sz * 4.8, sz * 4.8);
      ctx.strokeStyle = 'rgba(255,250,235,.95)'; ctx.lineWidth = Math.max(1, s); const r = sz * (1.5 + 2.2 * a); ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke(); break;
    }
    case 'glitter': {
      x = mod(p.x0 + (5 + 8 * p.d) * s * t, W); y = mod(p.y0 + (3 + 6 * p.d) * s * t, H); a = Math.pow(Math.max(0, Math.sin(t * (3 + p.sp * 4) + p.ph * 9)), 6); if (a < .02) break; sz = (1.5 + 3 * p.d) * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.globalAlpha = a * (.5 + .5 * p.d) * alpha; ctx.fillStyle = '#fff3c4'; ctx.fillRect(-sz, -sz, sz * 2, sz * 2); ctx.restore(); break;
    }
    case 'shooting': {
      const per = 7 + p.sp * 5, tt = t + p.ph * per, cyc = Math.floor(tt / per), ph = (tt % per) / per; if (ph > .14) break;
      const u = ph / .14, seed = cyc + p.i * 53, sx = rnd(seed, 1) * W * .8 + W * .1, sy = rnd(seed, 2) * H * .4, ang = .5 + rnd(seed, 3) * .4, len = (160 + 200 * p.d) * s, c = Math.cos(ang), n = Math.sin(ang);
      const hx = sx + c * u * W * .35, hy = sy + n * u * W * .35, fade = Math.sin(Math.PI * u), g = ctx.createLinearGradient(hx, hy, hx - c * len, hy - n * len);
      g.addColorStop(0, `rgba(255,255,255,${(.95 * fade).toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha; ctx.strokeStyle = g; ctx.lineWidth = Math.max(1.2, 2 * s); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c * len, hy - n * len); ctx.stroke();
      ctx.globalAlpha = fade * alpha; ctx.drawImage(spr.star, hx - 9 * s, hy - 9 * s, 18 * s, 18 * s); break;
    }
    case 'lanterns': {
      x = mod(p.x0 + Math.sin(t * .35 * p.sp + p.ph) * 50 * s, W + 120) - 60; y = mod(p.y0 - (10 + 18 * p.d) * s * t, H + 160) - 80;
      const w = (14 + 16 * p.d) * s, h = w * 1.3, fade = clamp(y / (H * .18)) * clamp((H + 60 - y) / (H * .12));
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .75 * fade * alpha; ctx.drawImage(spr.embers, x - w * 1.9, y - w * 1.9, w * 3.8, w * 3.8);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .9 * fade * alpha; ctx.fillStyle = '#e8772e'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, w * .25) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
      ctx.fillStyle = '#ffd08a'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w * .32, y - h * .36, w * .64, h * .72, w * .2) : ctx.rect(x - w * .32, y - h * .36, w * .64, h * .72); ctx.fill(); break;
    }
    case 'bubbles': {
      x = mod(p.x0 + Math.sin(t * p.sp + p.ph) * 18 * s, W + 40) - 20; y = mod(p.y0 - (24 + 40 * p.d) * s * t, H + 80) - 40; const r = (5 + 16 * p.d) * s * (1 + .06 * Math.sin(t * 3 + p.ph));
      ctx.globalAlpha = alpha; ctx.fillStyle = 'rgba(200,230,255,.08)'; ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = Math.max(1, s); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(x - r * .3, y - r * .3, r * .5, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke(); break;
    }
    case 'mist': {
      x = mod(p.x0 + (10 + 16 * p.d) * s * t, W + 800) - 400; y = H * (.5 + .45 * (p.y0 / H)); sz = (220 + 300 * p.d) * s;
      ctx.globalAlpha = Math.min(1, (.07 + .08 * (.5 + .5 * Math.sin(t * .2 * p.sp + p.ph))) * alpha * 3.4); ctx.drawImage(spr.mist, x - sz, y - sz * .5, sz * 2, sz); break;
    }
    case 'butterflies': {
      const a1 = t * .31 * p.sp + p.ph, a2 = t * .27 * p.sp + p.ph;
      x = mod(p.x0 + Math.sin(a1) * 160 * s + Math.sin(t * .9 + p.ph * 3) * 30 * s, W); y = mod(p.y0 * .9 + Math.cos(a2) * 110 * s + Math.sin(t * 1.3 + p.ph) * 25 * s, H);
      const vx = Math.cos(a1) * 160 * .31 * p.sp, vy = -Math.sin(a2) * 110 * .27 * p.sp, rot = Math.atan2(vy, vx) * .3, f = Math.abs(Math.cos(t * (9 + p.sp * 3) + p.ph * 5)); sz = (9 + 8 * p.d) * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = (.7 + .3 * p.d) * alpha; ctx.fillStyle = col[k];
      for (const sd of [-1, 1]) { ctx.save(); ctx.scale(sd * (.2 + .8 * f), 1); ctx.beginPath(); ctx.ellipse(sz * .55, -sz * .35, sz * .75, sz * .5, -.5, 0, TAU); ctx.fill(); ctx.globalAlpha *= .85; ctx.beginPath(); ctx.ellipse(sz * .4, sz * .35, sz * .5, sz * .36, .5, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.globalAlpha = .9 * alpha; ctx.fillStyle = '#2a1d16'; ctx.fillRect(-sz * .06, -sz * .55, sz * .12, sz * 1.1); ctx.restore(); break;
    }
    case 'feathers': {
      x = mod(p.x0 + Math.sin(t * p.sp * .5 + p.ph) * p.sw * 2.4 * s, W + 80) - 40; y = mod(p.y0 + (16 + 22 * p.d) * s * t, H + 100) - 50; const L = (14 + 20 * p.d) * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * p.sp * .6 + p.ph) * .9); ctx.globalAlpha = (.55 + .35 * p.d) * alpha; ctx.fillStyle = '#fff7ec';
      ctx.beginPath(); ctx.moveTo(0, -L); ctx.quadraticCurveTo(L * .6, -L * .2, 0, L); ctx.quadraticCurveTo(-L * .3, -L * .1, 0, -L); ctx.fill();
      ctx.strokeStyle = 'rgba(190,175,160,.85)'; ctx.lineWidth = Math.max(1, s * .9); ctx.beginPath(); ctx.moveTo(0, -L); ctx.lineTo(0, L * 1.15); ctx.stroke(); ctx.restore(); break;
    }
    case 'dandelion': {
      x = mod(p.x0 + (14 + 22 * p.d) * s * t + Math.sin(t * .8 + p.ph) * 18 * s, W + 60) - 30; y = mod(p.y0 - (3 + 7 * p.d) * s * t + Math.sin(t * .6 + p.ph * 2) * 22 * s, H + 60) - 30; const L = (6 + 8 * p.d) * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * .4 * p.sp + p.ph); ctx.globalAlpha = (.5 + .4 * p.d) * alpha; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, s * .8); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, L);
      for (let i = 0; i < 8; i++) { const an = -Math.PI * .5 + (i - 3.5) * .32; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an) * L * 1.1, Math.sin(an) * L * 1.1); } ctx.stroke(); ctx.restore(); break;
    }
    case 'ash': {
      x = mod(p.x0 + Math.sin(t * p.sp * .5 + p.ph) * p.sw * s + (10 + 8 * p.d) * s * t, W + 40) - 20; y = mod(p.y0 + (14 + 24 * p.d) * s * t, H + 40) - 20; sz = (1.5 + 3.5 * p.d) * s;
      ctx.globalAlpha = (.35 + .35 * p.d) * alpha; ctx.fillStyle = '#cfc8c0'; ctx.beginPath(); ctx.ellipse(x, y, sz * 1.4, sz * .8, t * p.sp + p.ph, 0, TAU); ctx.fill(); break;
    }
    case 'orbs': {
      x = mod(p.x0 + Math.sin(t * .4 * p.sp + p.ph) * 40 * s, W); y = mod(p.y0 - (14 + 30 * p.d) * s * t, H + 60) - 30; sz = (8 + 22 * p.d) * s * (1 + .2 * Math.sin(t * 2 + p.ph)); a = .3 + .5 * (.5 + .5 * Math.sin(t * p.sp + p.ph));
      ctx.globalAlpha = a * alpha; ctx.drawImage(spr.bokeh, x - sz * 2, y - sz * 2, sz * 4, sz * 4); break;
    }
    case 'balloons': {
      x = mod(p.x0 + Math.sin(t * .4 * p.sp + p.ph) * 28 * s, W + 100) - 50; y = mod(p.y0 - (18 + 26 * p.d) * s * t, H + 260) - 130; const r = (16 + 20 * p.d) * s;
      ctx.globalAlpha = .4 * alpha; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, s * .8); ctx.beginPath(); ctx.moveTo(x, y + r * 1.2); ctx.bezierCurveTo(x + 8 * s * Math.sin(t + p.ph), y + r * 2, x - 8 * s * Math.sin(t + p.ph), y + r * 2.6, x + 3 * s, y + r * 3.4); ctx.stroke();
      ctx.globalAlpha = .88 * alpha; ctx.fillStyle = col[Math.floor(p.ph * 6) % col.length]; ctx.beginPath(); ctx.ellipse(x, y, r * .82, r, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x - r * .12, y + r * 1.2); ctx.lineTo(x + r * .12, y + r * 1.2); ctx.fill();
      ctx.globalAlpha = .3 * alpha; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x - r * .3, y - r * .35, r * .16, r * .3, .5, 0, TAU); ctx.fill(); break;
    }
    case 'fireworks': {
      const per = 5 + p.sp * 2.5, tt = t + p.ph * per, cyc = Math.floor(tt / per), ph = (tt % per) / per, seed = cyc * 31 + p.i * 7;
      const cx = W * (.15 + .7 * rnd(seed, 1)), cy = H * (.14 + .3 * rnd(seed, 2)), hue = Math.floor(rnd(seed, 3) * 360);
      if (ph < .2) { const u = ph / .2, yy = H * 1.02 + (cy - H * 1.02) * (1 - (1 - u) * (1 - u)); ctx.globalAlpha = .9 * alpha; ctx.drawImage(spr.embers, cx - 7 * s, yy - 7 * s, 14 * s, 14 * s); break; }
      const u = (ph - .2) / .8, N = 34, R = (150 + 90 * rnd(seed, 4)) * s; if (u >= 1) break;
      for (let j = 0; j < N; j++) { const an = j / N * TAU + rnd(seed, 5) * 6, spd = .55 + .45 * rnd(seed + j, 6), r = R * spd * (1 - Math.pow(1 - u, 2.2)), a2 = (1 - u) * (1 - u) * (.75 + .25 * Math.sin(t * 14 + j));
        ctx.globalAlpha = a2 * alpha; ctx.fillStyle = `hsl(${(hue + j * 2) % 360},100%,${60 + 20 * (1 - u)}%)`; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * r, cy + Math.sin(an) * r + u * u * 70 * s, (2.2 + 2 * (1 - u)) * s, 0, TAU); ctx.fill(); } break;
    }
    case 'aurora': {
      const cols = [[80, 255, 170], [90, 200, 255], [170, 120, 255], [120, 255, 210]], c = cols[p.i % 4], baseY = H * (.14 + .07 * p.i), amp = (36 + 20 * p.d) * s, step = Math.max(3, Math.round(W / 220));
      for (let X = 0; X <= W; X += step) {
        const wv = Math.sin(X * .0045 * (960 / W) + t * .22 * p.sp + p.ph) * amp + Math.sin(X * .011 * (960 / W) - t * .17 + p.ph * 2) * amp * .45, hh = (90 + 70 * (.5 + .5 * Math.sin(X * .007 * (960 / W) + t * .3 + p.ph))) * s, y0 = baseY + wv;
        const g = ctx.createLinearGradient(0, y0 - hh * .15, 0, y0 + hh); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.25, `rgba(${c},${(.15 * alpha).toFixed(3)})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(Math.floor(X), Math.floor(y0 - hh * .15), Math.ceil(step) + 1, Math.ceil(hh * 1.15));
      } break;
    }
    case 'rays': {
      const ang = .22 + .1 * Math.sin(t * .08 * p.sp + p.ph) + (p.i % 7) * .085 - .1, w0 = (8 + 10 * p.d) * s, w1 = (80 + 160 * p.d) * s, L = H * 1.7, pulse = .5 + .5 * Math.sin(t * .35 * p.sp + p.ph * 3);
      ctx.save(); ctx.translate(W * (.06 + .1 * p.d), -H * .12); ctx.rotate(-ang); const g = ctx.createLinearGradient(0, 0, 0, L); g.addColorStop(0, 'rgba(255,230,190,.22)'); g.addColorStop(1, 'rgba(255,230,190,0)');
      ctx.globalAlpha = (.35 + .65 * pulse) * (.4 + .6 * p.d) * alpha; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w0 / 2, 0); ctx.lineTo(w0 / 2, 0); ctx.lineTo(w1 / 2, L); ctx.lineTo(-w1 / 2, L); ctx.closePath(); ctx.fill(); ctx.restore(); break;
    }
    case 'lightning': {
      const per = 6 + p.sp * 4, tt = t + p.ph * per, cyc = Math.floor(tt / per), ph = (tt % per) / per; if (ph > .07) break;
      const u = ph / .07, fl = u < .25 ? u / .25 : u < .4 ? .2 : u < .55 ? .9 : 1 - (u - .55) / .45, seed = cyc * 13 + p.i;
      ctx.globalAlpha = Math.max(0, fl) * .28 * alpha; ctx.fillStyle = '#dfe8ff'; ctx.fillRect(0, 0, W, H);
      let bx = W * (.15 + .7 * rnd(seed, 1)), by = 0; ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
      const pts = [[bx, by]]; while (by < H * .7) { by += (20 + 30 * rnd(seed + by, 2)) * s; bx += (rnd(seed + by, 3) - .5) * 50 * s; pts.push([bx, by]); }
      for (const [lw, aa] of [[6 * s, .25], [2.2 * s, .95]]) { ctx.globalAlpha = Math.max(0, fl) * aa * alpha; ctx.strokeStyle = '#e8f0ff'; ctx.lineWidth = Math.max(1, lw); ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke(); } break;
    }
  }
};
