/* =====================================================================
 *  AUDIO ENGINE — decode, FFT spectrum (all in JS), waveform peaks,
 *  vocal-activity envelope, lyric auto-sync, LRC / SRT import-export
 * ===================================================================== */
const yieldUI = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });

async function decodeAudioFile(file) {
  const arr = await file.arrayBuffer();
  let ac;
  try { ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 }); } catch (e) { ac = new (window.AudioContext || window.webkitAudioContext)(); }
  const buffer = await new Promise((res, rej) => { const p = ac.decodeAudioData(arr.slice(0), res, rej); if (p && p.catch) p.catch(rej); });
  try { ac.close(); } catch (e) { }
  const ch = buffer.numberOfChannels, n = buffer.length, mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  return { buffer, sr: buffer.sampleRate, mono, dur: buffer.duration };
}

function computePeaks(mono, sr, pps = 100) {
  const win = Math.max(1, Math.floor(sr / pps)), n = Math.ceil(mono.length / win), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 0; const e = Math.min(mono.length, (i + 1) * win); for (let j = i * win; j < e; j++) { const v = Math.abs(mono[j]); if (v > m) m = v; } out[i] = m; }
  let mx = 0; for (let i = 0; i < n; i++) if (out[i] > mx) mx = out[i]; if (mx > 0) for (let i = 0; i < n; i++) out[i] /= mx;
  return { peaks: out, pps };
}

function makeFFT(N) {
  const rev = new Uint32Array(N), bits = Math.log2(N), cs = new Float32Array(N / 2), sn = new Float32Array(N / 2);
  for (let i = 0; i < N; i++) { let r = 0, x = i; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  for (let k = 0; k < N / 2; k++) { cs[k] = Math.cos(TAU * k / N); sn[k] = Math.sin(TAU * k / N); }
  return (re, im) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let j = i, k = 0; j < i + half; j++, k += step) {
        const l = j + half, tre = re[l] * cs[k] + im[l] * sn[k], tim = -re[l] * sn[k] + im[l] * cs[k];
        re[l] = re[j] - tre; im[l] = im[j] - tim; re[j] += tre; im[j] += tim;
      }
    }
  };
}

/** Spectrum for the equalizer + a "mid-band" envelope used by auto-sync. ~0.3 s for a 3-minute song. */
async function analyzeAudio(mono, sr, onProgress) {
  const N = 2048, rate = 60, hop = Math.round(sr / rate), nfr = Math.floor(mono.length / hop) + 1, nb = 64, fft = makeFFT(N);
  const hann = new Float32Array(N); for (let i = 0; i < N; i++) hann[i] = .5 - .5 * Math.cos(TAU * i / (N - 1));
  const fmin = 45, fmax = Math.min(15000, sr / 2 * .95), edges = [];
  for (let b = 0; b <= nb; b++) edges.push(fmin * Math.pow(fmax / fmin, b / nb) * N / sr);
  const lo = new Int32Array(nb), hi = new Int32Array(nb), tilt = new Float32Array(nb);
  for (let b = 0; b < nb; b++) { lo[b] = Math.max(1, Math.floor(edges[b])); hi[b] = Math.max(lo[b] + 1, Math.ceil(edges[b + 1])); if (b && lo[b] < hi[b - 1] - 1) lo[b] = hi[b - 1] - 1; tilt[b] = 2.5 * Math.log2((fmin * Math.pow(fmax / fmin, (b + .5) / nb)) / 1000); }
  const mlo = Math.round(250 * N / sr), mhi = Math.round(4000 * N / sr);
  const raw = new Float32Array(nfr * nb), midDb = new Float32Array(nfr), re = new Float32Array(N), im = new Float32Array(N), pw = new Float32Array(N / 2);
  const sample = [];
  for (let f = 0; f < nfr; f++) {
    const st = f * hop - N / 2;
    for (let i = 0; i < N; i++) { const j = st + i; re[i] = (j >= 0 && j < mono.length ? mono[j] : 0) * hann[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) pw[k] = (re[k] * re[k] + im[k] * im[k]) / ((N / 4) * (N / 4));
    for (let b = 0; b < nb; b++) { let s = 0; for (let k = lo[b]; k < hi[b]; k++) s += pw[k]; const db = 10 * Math.log10(s / (hi[b] - lo[b]) + 1e-12) + tilt[b]; raw[f * nb + b] = db; if ((f + b) % 7 === 0) sample.push(db); }
    let ms = 0; for (let k = mlo; k < mhi; k++) ms += pw[k]; midDb[f] = 10 * Math.log10(ms / (mhi - mlo) + 1e-12);
    if (f % 300 === 0) { if (onProgress) onProgress(f / nfr); await yieldUI(); }
  }
  sample.sort((a, b) => a - b);
  const ceil = sample[Math.floor(sample.length * .995)] + 1, floor = ceil - 58;
  const data = new Float32Array(nfr * nb);
  for (let b = 0; b < nb; b++) { let prev = 0; for (let f = 0; f < nfr; f++) { let v = clamp((raw[f * nb + b] - floor) / (ceil - floor)); v = Math.pow(v, 1.15); prev = v > prev ? prev + (v - prev) * .7 : prev + (v - prev) * .16; data[f * nb + b] = prev; } }
  // mid envelope normalised 0..1
  const ms = Array.from(midDb).sort((a, b) => a - b), p5 = ms[Math.floor(ms.length * .05)], p95 = ms[Math.floor(ms.length * .95)];
  const mid = new Float32Array(nfr); for (let f = 0; f < nfr; f++) mid[f] = clamp((midDb[f] - p5) / Math.max(1, p95 - p5));
  if (onProgress) onProgress(1);
  return { spec: { nb, rate, frames: nfr, data }, mid };
}

/* ---------------------------------------------------------------- lyric text parsing */
const graphemeCount = s => (typeof Intl !== 'undefined' && Intl.Segmenter) ? Array.from(new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(s)).length : Array.from(s).length;
function parseLyricsText(text) {
  const raw = text.replace(/\r/g, '').split('\n'); const out = [];
  for (const r of raw) {
    const l = r.trim();
    if (!l) { if (out.length) out[out.length - 1].breakAfter = true; continue; }
    if (/^\[[^\]\d][^\]]*\]$/.test(l) || /^\(.*\)$/.test(l) && l.length < 24) { if (out.length) out[out.length - 1].breakAfter = true; continue; }
    out.push({ text: l, breakAfter: false });
  }
  return out;
}
const fmtLRC = t => { const m = Math.floor(t / 60), s = t - m * 60; return `[${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}]`; };
const fmtSRT = t => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = Math.floor(t % 60), ms = Math.round((t - Math.floor(t)) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`; };
function parseLRC(text) {
  const items = [];
  for (const row of text.replace(/\r/g, '').split('\n')) {
    const stamps = [...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)]; if (!stamps.length) continue;
    const txt = row.replace(/\[[^\]]*\]/g, '').trim(); if (!txt) continue;
    for (const m of stamps) items.push({ text: txt, start: (+m[1]) * 60 + parseFloat(m[2].replace(':', '.')) });
  }
  items.sort((a, b) => a.start - b.start);
  items.forEach((it, i) => { const nx = items[i + 1]; it.end = nx ? Math.max(it.start + .3, nx.start - .08) : it.start + 4; });
  return items;
}
function parseSRT(text) {
  const out = [], blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
  const tt = s => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000 : NaN; };
  for (const b of blocks) { const ls = b.split('\n').filter(Boolean); const i = ls.findIndex(l => l.includes('-->')); if (i < 0) continue; const [a, c] = ls[i].split('-->'); const txt = ls.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim(); if (txt) out.push({ text: txt, start: tt(a), end: tt(c) }); }
  return out;
}
function importTimedText(name, text) {
  const n = name.toLowerCase();
  if (n.endsWith('.json')) {
    const j = JSON.parse(text);
    if (j.lines && Array.isArray(j.lines)) return { kind: 'lines', lines: j.lines.filter(l => l.text && (l.enabled !== false)).map(l => ({ text: String(l.text), start: +l.start, end: +l.end })), project: j.format === 'lyric-video-studio' ? j : null };
  }
  if (n.endsWith('.srt')) return { kind: 'lines', lines: parseSRT(text) };
  if (n.endsWith('.lrc') || (text.match(/\[\d+:\d+(?:[.:]\d+)?\]/g) || []).length >= 3) return { kind: 'lines', lines: parseLRC(text) };
  return { kind: 'text', lines: parseLyricsText(text) };
}

/* ---------------------------------------------------------------- vocal region + auto-sync
 * Estimates line timings from text + audio only (no ASR / forced aligner, which would need
 * a large model). Idea: dynamic programming picks the sequence of line boundaries that
 *   (a) keeps each line's duration close to its text-length share of the sung region, and
 *   (b) prefers boundaries that sit in valleys of the 250–4000 Hz energy envelope
 *       (breaths / phrase gaps).  It is an estimate — fix the rest with Tap-sync or drag.
 */
function smoothEnv(env, rate, sec) {
  const w = Math.max(1, Math.round(sec * rate)), n = env.length, out = new Float32Array(n), cs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + env[i];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - (w >> 1)), b = Math.min(n, i + (w >> 1) + 1); out[i] = (cs[b] - cs[a]) / (b - a); }
  return out;
}
function detectVocalRegion(mid, rate) {
  const e = smoothEnv(mid, rate, .5), thr = .42, need = Math.round(1.5 * rate); let t0 = 0, t1 = mid.length / rate;
  for (let i = 0; i < e.length - need; i++) { let ok = true; for (let k = 0; k < need; k += 6) if (e[i + k] < thr) { ok = false; break; } if (ok) { t0 = i / rate; break; } }
  for (let i = e.length - 1; i > need; i--) { let ok = true; for (let k = 0; k < need; k += 6) if (e[i - k] < thr) { ok = false; break; } if (ok) { t1 = i / rate; break; } }
  if (t1 - t0 < 5) { t0 = 0; t1 = mid.length / rate; }
  return [t0, t1];
}
function autoSync(lines, mid, rate, t0, t1, opts = {}) {
  const n = lines.length; if (!n) return [];
  const env = smoothEnv(mid, rate, .25), dt = .25, M = Math.floor((t1 - t0) / dt) + 1, lam = opts.lambda ?? .8;
  if (M < n + 1) { const d = (t1 - t0) / n; return lines.map((l, i) => ({ start: t0 + i * d, end: t0 + (i + 1) * d - .1 })); }
  const ct = new Float32Array(M), depth = new Float32Array(M);
  for (let j = 0; j < M; j++) {
    ct[j] = t0 + j * dt; const f = Math.round(ct[j] * rate), a = Math.max(0, f - Math.round(dt / 2 * rate)), b = Math.min(env.length - 1, f + Math.round(dt / 2 * rate));
    let mn = 9; for (let k = a; k <= b; k++) mn = Math.min(mn, env[k]);
    let L = 0, R = 0; for (let k = Math.max(0, f - Math.round(1.2 * rate)); k <= f; k++) L = Math.max(L, env[k]); for (let k = f; k <= Math.min(env.length - 1, f + Math.round(1.2 * rate)); k++) R = Math.max(R, env[k]);
    depth[j] = Math.max(0, Math.min(L, R) - mn);
  }
  const w = lines.map(l => graphemeCount(l.text) + 3), slot = lines.map((l, i) => w[i] + (l.breakAfter ? 6 : 0)), SW = slot.reduce((a, b) => a + b, 0), span = t1 - t0;
  const target = slot.map(s => s / SW * span);
  const INF = 1e18, D = Array.from({ length: n + 1 }, () => new Float32Array(M).fill(INF)), B = Array.from({ length: n + 1 }, () => new Int32Array(M).fill(-1));
  D[0][0] = 0;
  for (let i = 1; i <= n; i++) {
    const tg = target[i - 1], minD = Math.max(.8, tg * .35), maxD = tg * 2.6 + 2;
    for (let j = i; j < M; j++) {
      if (i === n && j !== M - 1) continue;
      let best = INF, bk = -1;
      const kLo = Math.max(i - 1, Math.floor(j - maxD / dt)), kHi = Math.min(j - 1, Math.ceil(j - minD / dt));
      for (let k = kLo; k <= kHi; k++) {
        const prev = D[i - 1][k]; if (prev >= INF) continue;
        const dur = (j - k) * dt, r = (dur - tg) / tg, c = prev + r * r;
        if (c < best) { best = c; bk = k; }
      }
      if (bk >= 0) { D[i][j] = best - (i < n ? lam * depth[j] : 0); B[i][j] = bk; }
    }
  }
  if (D[n][M - 1] >= INF) { const d = span / n; return lines.map((l, i) => ({ start: t0 + i * d, end: t0 + (i + 1) * d - .1 })); }
  const bnd = new Array(n + 1); bnd[n] = M - 1; for (let i = n; i >= 1; i--) bnd[i - 1] = B[i][bnd[i]];
  return lines.map((l, i) => {
    const s = ct[bnd[i]], nominal = w[i] / SW * span * 1.25; let e = ct[bnd[i + 1]] - .1;
    if (l.breakAfter) e = Math.min(e, s + Math.max(2, nominal * 1.5));
    return { start: +s.toFixed(2), end: +Math.max(s + .3, e).toFixed(2) };
  });
}

/* Section-aware sync: blank lines in the lyric sheet split it into sections. If the user marks where a
 * section starts / ends (anchors), the DP runs inside that window only; unanchored sections share the gaps. */
function sectionIndex(lines) { let s = 0; return lines.map(l => { const r = s; if (l.breakAfter) s++; return r; }); }
function autoSyncSections(lines, mid, rate, anchors, region) {
  const sec = sectionIndex(lines), nSec = lines.length ? sec[sec.length - 1] + 1 : 0, out = new Array(lines.length);
  const ok = k => { const a = anchors[k]; return a && isFinite(a.s) && isFinite(a.e) && a.e > a.s + 1; };
  const run = (k0, k1, t0, t1) => {
    const idx = []; sec.forEach((q, i) => { if (q >= k0 && q <= k1) idx.push(i); });
    if (!idx.length) return; if (t1 - t0 < idx.length * .8) t1 = t0 + idx.length * 2.5;
    const r = autoSync(idx.map(i => lines[i]), mid, rate, t0, t1); idx.forEach((i, n) => { out[i] = r[n]; });
  };
  let k = 0;
  while (k < nSec) {
    if (ok(k)) { run(k, k, anchors[k].s, anchors[k].e); k++; continue; }
    let j = k; while (j + 1 < nSec && !ok(j + 1)) j++;
    const t0 = k > 0 && ok(k - 1) ? anchors[k - 1].e + .5 : region[0], t1 = j + 1 < nSec && ok(j + 1) ? anchors[j + 1].s - .5 : region[1];
    run(k, j, t0, t1); k = j + 1;
  }
  return out;
}
