/* =====================================================================
 *  TIMELINE — multi-track: every item is a clip you can drag, trim, split; lyrics and audio below
 * ===================================================================== */
const GUT = 132, RULER = 24, ROW_ITEM = 26, ROW_LINES = 42, ROW_AUDIO = 60;
const tl = { cv: $('tlc'), sc: $('tlscroll'), sp: $('tlspacer'), pps: 40, vs: 0, drag: null, rects: [], contentH: 0, hover: null };
const tctx = tl.cv.getContext('2d'), thumbCache = new WeakMap();
const tx = t => GUT + t * tl.pps - tl.sc.scrollLeft;                       // time → x
const clipEnd = o => (o.to > 0 ? o.to : P.dur);
function thumbOf(img) {
  let c = thumbCache.get(img); if (c) return c; const h = 40, w = Math.max(8, Math.round(h * (img.width || 1) / (img.height || 1))); c = document.createElement('canvas'); c.width = Math.min(w, 160); c.height = h;
  try { c.getContext('2d').drawImage(img, 0, 0, c.width, h); } catch (e) { } thumbCache.set(img, c); return c;
}
function fitZoom() { const w = Math.max(200, tl.cv.clientWidth - GUT - 8); tl.pps = clamp(w / Math.max(5, P.dur), 4, 260); $('zoom').value = tl.pps; tl.sc.scrollLeft = 0; dirty = true; }
$('b-fit').onclick = fitZoom; $('zoom').oninput = e => { const c = getT(); tl.pps = +e.target.value; tl.sc.scrollLeft = c * tl.pps - (tl.cv.clientWidth - GUT) / 2; dirty = true; };
$('ripple').onchange = e => { app.ripple = e.target.checked; };
tl.sc.addEventListener('scroll', () => { dirty = true; });

/* ---- rows */
function buildRows() {
  const rows = [], rev = a => a.slice().reverse();
  rows.push({ k: 'eq', o: eqItem(), h: ROW_ITEM });
  rev(P.texts).forEach(o => rows.push({ k: 'text', o, h: ROW_ITEM }));
  rev(P.layers.filter(l => l.kind === 'overlay')).forEach(o => rows.push({ k: 'overlay', o, h: ROW_ITEM }));
  rev(P.layers.filter(l => l.kind !== 'overlay')).forEach(o => rows.push({ k: 'cutout', o, h: ROW_ITEM }));
  rev(P.backs).forEach(o => rows.push({ k: 'back', o, h: ROW_ITEM }));
  rows.push({ k: 'lines', h: ROW_LINES }, { k: 'audio', h: ROW_AUDIO });
  return rows;
}
function tlTime(e) { const r = tl.cv.getBoundingClientRect(); return Math.max(0, (tl.sc.scrollLeft + e.clientX - r.left - GUT) / tl.pps); }

/* ---- drawing */
function drawTL() {
  const cv = tl.cv, w = cv.clientWidth, h = cv.clientHeight, dpr = window.devicePixelRatio || 1; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = tctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.fillStyle = '#0a080d'; c.fillRect(0, 0, w, h);
  const pps = tl.pps, sl = tl.sc.scrollLeft, T = P.dur, vw = w - GUT; tl.sp.style.width = Math.max(vw, T * pps + 60) + 'px';
  const rows = buildRows(); tl.contentH = rows.reduce((a, r) => a + r.h, 0); tl.vs = clamp(tl.vs, 0, Math.max(0, tl.contentH - (h - RULER - 14)));
  tl.rects = []; const t = getT();
  // ---- content (scrolls vertically)
  c.save(); c.beginPath(); c.rect(0, RULER, w, h - RULER); c.clip();
  let y = RULER - tl.vs;
  rows.forEach((r, ri) => {
    const y0 = y, y1 = y + r.h; y = y1; if (y1 < RULER || y0 > h) return;
    c.fillStyle = ri % 2 ? '#0d0b11' : '#100d14'; c.fillRect(0, y0, w, r.h); c.fillStyle = '#1d1824'; c.fillRect(0, y1 - 1, w, 1);
    // gutter label
    c.fillStyle = '#14111a'; c.fillRect(0, y0, GUT, r.h); c.fillStyle = '#241f2c'; c.fillRect(GUT - 1, y0, 1, r.h);
    c.font = '11px system-ui'; c.textBaseline = 'middle';
    if (r.o) {
      const sel = r.o.id === app.selLayer; c.fillStyle = r.o.hidden ? '#5a5160' : KIND_COL[r.k]; c.fillText(kindIcon(r.k, r.o), 8, y0 + r.h / 2); c.fillStyle = sel ? '#ffd6aa' : r.o.hidden ? '#6a6070' : '#cfc3b3';
      c.save(); c.beginPath(); c.rect(24, y0, GUT - 48, r.h); c.clip(); c.fillText(r.o.name, 26, y0 + r.h / 2); c.restore();
      c.fillStyle = r.o.hidden ? '#5a5160' : '#9a8f84'; c.fillText(r.o.hidden ? '○' : '●', GUT - 16, y0 + r.h / 2);
      tl.rects.push({ x0: 0, x1: GUT, y0, y1, type: 'gutter', k: r.k, o: r.o });
    } else { c.fillStyle = '#9a8f84'; c.fillText(r.k === 'lines' ? '♪ Lyrics' : '♫ Audio', 10, y0 + r.h / 2); }
    // lane content
    c.save(); c.beginPath(); c.rect(GUT, y0, vw, r.h); c.clip();
    if (r.o) drawClip(c, r, y0, w);
    else if (r.k === 'lines') drawLines(c, y0, w, t);
    else drawAudio(c, y0, w, r.h);
    c.restore();
  });
  c.restore();
  // ---- global overlays: sections, markers, playhead
  c.save(); c.beginPath(); c.rect(GUT, 0, vw, h - 14); c.clip();
  if (P.struct) { c.strokeStyle = 'rgba(120,180,255,.35)'; c.setLineDash([3, 4]); P.struct.sections.forEach(s => { const x = tx(s); if (x > GUT && x < w) { c.beginPath(); c.moveTo(x + .5, RULER); c.lineTo(x + .5, h - 14); c.stroke(); } }); c.setLineDash([]); }
  (P.markers || []).forEach(m => { const x = tx(m); if (x < GUT - 6 || x > w) return; c.strokeStyle = 'rgba(255,200,90,.45)'; c.beginPath(); c.moveTo(x + .5, RULER); c.lineTo(x + .5, h - 14); c.stroke(); c.fillStyle = '#ffc95a'; c.beginPath(); c.moveTo(x, 5); c.lineTo(x + 9, 9); c.lineTo(x, 13); c.closePath(); c.fill(); c.fillRect(x, 3, 1.5, 17); });
  c.restore();
  // ruler
  c.fillStyle = '#14111a'; c.fillRect(0, 0, w, RULER); c.fillStyle = '#241f2c'; c.fillRect(0, RULER - 1, w, 1);
  c.save(); c.beginPath(); c.rect(GUT, 0, vw, RULER); c.clip();
  if (P.thumb) { c.fillStyle = 'rgba(232,161,90,.18)'; const a = tx(0), b = tx(P.S.intro.hold + P.S.intro.transDur); c.fillRect(a, RULER - 5, b - a, 4); const a2 = tx(T - P.S.outro.dur); c.fillRect(a2, RULER - 5, tx(T) - a2, 4); }
  const steps = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300], step = steps.find(s => s * pps >= 70) || 300; c.fillStyle = '#8b8092'; c.font = '10px system-ui'; c.textBaseline = 'alphabetic'; c.strokeStyle = '#3a3142'; c.lineWidth = 1;
  for (let tt = Math.floor(sl / pps / step) * step; tx(tt) < w; tt += step) { const x = Math.round(tx(tt)) + .5; c.beginPath(); c.moveTo(x, RULER - 9); c.lineTo(x, RULER - 1); c.stroke(); c.fillText(fmt(tt).replace(/\.00$/, ''), x + 3, 12); }
  (P.markers || []).forEach(m => { const x = tx(m); if (x < GUT - 6 || x > w) return; c.fillStyle = '#ffc95a'; c.beginPath(); c.moveTo(x, 5); c.lineTo(x + 9, 9); c.lineTo(x, 13); c.closePath(); c.fill(); c.fillRect(x, 3, 1.5, 17); });
  c.restore();
  c.fillStyle = '#14111a'; c.fillRect(0, 0, GUT, RULER); c.fillStyle = '#6f6578'; c.font = '10px system-ui'; c.fillText('drag here to scrub →', 10, 15);
  // playhead
  const px = tx(t); if (px >= GUT && px <= w) { c.strokeStyle = '#ff5a6e'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px, 0); c.lineTo(px, h - 14); c.stroke(); c.fillStyle = '#ff5a6e'; c.beginPath(); c.moveTo(px - 6, 0); c.lineTo(px + 6, 0); c.lineTo(px, 9); c.fill(); }
  if (isPlaying() && !tl.drag && (px > w * .9 || px < GUT)) tl.sc.scrollLeft = t * pps - vw * .15;
}
function drawClip(c, r, y0, w) {
  const o = r.o, from = o.from || 0, end = clipEnd(o), x0 = tx(from), x1 = tx(end); if (x1 < GUT - 2 || x0 > w + 2) { return; }
  const sel = o.id === app.selLayer, hov = tl.hover && tl.hover.o === o, col = o.hidden ? '#3b3441' : KIND_COL[r.k], ww = Math.max(3, x1 - x0), yy = y0 + 3, hh = r.h - 6;
  c.fillStyle = col; c.globalAlpha = o.hidden ? .55 : (sel ? 1 : hov ? .95 : .82); c.beginPath(); c.roundRect ? c.roundRect(x0, yy, ww, hh, 5) : c.rect(x0, yy, ww, hh); c.fill(); c.globalAlpha = 1;
  if (o.img && ww > 40 && r.k !== 'text') { c.save(); c.beginPath(); c.rect(x0 + 1, yy + 1, ww - 2, hh - 2); c.clip(); c.globalAlpha = .55; const tc = thumbOf(o.img), th = hh - 2, tw = tc.width * th / tc.height; for (let xx = x0 + 1; xx < Math.min(x1, x0 + 1 + (r.k === 'back' ? ww : tw)); xx += tw) c.drawImage(tc, xx, yy + 1, tw, th); c.restore(); }
  c.fillStyle = '#fff'; c.font = '11px system-ui'; c.textBaseline = 'middle'; c.save(); c.beginPath(); c.rect(x0 + 6, yy, Math.max(0, ww - 12), hh); c.clip(); c.shadowColor = '#000'; c.shadowBlur = 3; c.fillText((r.k === 'text' ? o.text.replace(/\n/g, ' ') : o.name), x0 + 7, yy + hh / 2 + .5); c.restore();
  if (!(o.to > 0)) { c.fillStyle = 'rgba(255,255,255,.7)'; c.fillText('▸', Math.min(x1 - 9, w - 10), yy + hh / 2); }
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x0, yy + 3, 2, hh - 6); c.fillRect(x1 - 2, yy + 3, 2, hh - 6);
  if (sel) { c.strokeStyle = '#ffd6aa'; c.lineWidth = 1.5; c.beginPath(); c.roundRect ? c.roundRect(x0 + .5, yy + .5, ww - 1, hh - 1, 5) : c.rect(x0 + .5, yy + .5, ww - 1, hh - 1); c.stroke(); }
  tl.rects.push({ x0, x1, y0: yy, y1: yy + hh, type: 'item', k: r.k, o });
}
function drawLines(c, y0, w, t) {
  if (app.region[1] > app.region[0]) { c.fillStyle = 'rgba(120,180,255,.05)'; c.fillRect(tx(app.region[0]), y0, (app.region[1] - app.region[0]) * tl.pps, ROW_LINES); }
  P.lines.forEach((l, i) => {
    if (!isFinite(l.start) || !isFinite(l.end)) return; const x0 = tx(l.start), x1 = tx(l.end); if (x1 < GUT - 2 || x0 > w + 2) return;
    const sel = i === app.selLine && app.selLayer == null, act = t >= l.start && t <= l.end, yy = y0 + 4, hh = ROW_LINES - 8;
    c.fillStyle = sel ? '#e8a15a' : act ? '#a86f3a' : ((l.ov && l.ov._look) ? '#6a4f86' : '#4a3a5a'); c.beginPath(); c.roundRect ? c.roundRect(x0, yy, Math.max(2, x1 - x0), hh, 5) : c.rect(x0, yy, Math.max(2, x1 - x0), hh); c.fill();
    c.fillStyle = sel ? '#241505' : '#efe3d2'; c.font = '12px "Noto Sans Devanagari","Nirmala UI",system-ui'; c.textBaseline = 'middle'; c.save(); c.beginPath(); c.rect(x0 + 3, yy, Math.max(0, x1 - x0 - 6), hh); c.clip(); c.fillText(`${i + 1}. ${l.text}`, x0 + 6, yy + hh / 2 + 1); c.restore();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x0, yy, 2, hh); c.fillRect(x1 - 2, yy, 2, hh);
    tl.rects.push({ x0, x1, y0: yy, y1: yy + hh, type: 'line', i });
  });
  if (!P.lines.some(l => isFinite(l.start))) { c.fillStyle = '#5a5160'; c.font = '11px system-ui'; c.fillText(P.lines.length ? 'Lyrics are not timed yet — use “Time lyrics from audio” or Tap-sync' : 'Add lyrics in the Lyrics tab', GUT + 10, y0 + ROW_LINES / 2); }
}
function drawAudio(c, y0, w, h) {
  const pps = tl.pps, sl = tl.sc.scrollLeft, mid = y0 + h / 2, amp = h / 2 - 6;
  if (app.peaks) {
    c.fillStyle = '#6a5a74'; const pk = app.peaks.peaks, pp = app.peaks.pps;
    for (let x = GUT; x < w; x++) { const a = Math.floor((sl + x - GUT) / pps * pp), b = Math.max(a + 1, Math.ceil((sl + x - GUT + 1) / pps * pp)); let m = 0; for (let k = a; k < b && k < pk.length; k++) if (pk[k] > m) m = pk[k]; if (m > 0) { const hh = Math.max(1, m * amp); c.fillRect(x, mid - hh, 1, hh * 2); } }
  } else { c.fillStyle = '#3a3140'; c.font = '11px system-ui'; c.fillText('Load audio to see the waveform', GUT + 10, mid); }
  if (P.struct && pps >= 14) { c.fillStyle = 'rgba(255,210,150,.5)'; for (const o of P.struct.onsets) { const x = tx(o); if (x < GUT) continue; if (x > w) break; c.fillRect(x, y0 + h - 7, 1, 6); } }
  tl.rects.push({ x0: GUT, x1: w, y0, y1: y0 + h, type: 'audio' });
}

/* ---- snapping */
function snapPoints(skip) {
  const pts = [getT(), 0, P.dur, ...(P.markers || [])];
  P.lines.forEach(l => { if (isFinite(l.start)) pts.push(l.start, l.end); });
  allItems().forEach(([, o]) => { if (o !== skip) { pts.push(o.from || 0); if (o.to > 0) pts.push(o.to); } });
  if (P.struct && $('snapbeat').checked) { pts.push(...P.struct.sections); if (tl.pps >= 18) pts.push(...P.struct.onsets); }
  return pts;
}
function snapDelta(target, pts) { let best = null; for (const s of pts) { const d = s - target; if (Math.abs(d) * tl.pps < 7 && (best == null || Math.abs(d) < Math.abs(best))) best = d; } return best; }

/* ---- interaction */
function rectAt(x, y) { for (let i = tl.rects.length - 1; i >= 0; i--) { const r = tl.rects[i]; if (r.type !== 'audio' && x >= r.x0 - 3 && x <= r.x1 + 3 && y >= r.y0 && y <= r.y1) return r; } return null; }
const evXY = e => { const r = tl.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
tl.cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) { const [x] = evXY(e), tt = (tl.sc.scrollLeft + x - GUT) / tl.pps; tl.pps = clamp(tl.pps * (e.deltaY < 0 ? 1.15 : .87), 4, 260); $('zoom').value = tl.pps; tl.sc.scrollLeft = tt * tl.pps - (x - GUT); }
  else if (e.shiftKey) tl.sc.scrollLeft += e.deltaY + e.deltaX; else { tl.vs += e.deltaY; if (e.deltaX) tl.sc.scrollLeft += e.deltaX; }
  dirty = true;
}, { passive: false });
tl.cv.addEventListener('pointerdown', e => {
  const [x, y] = evXY(e); tl.cv.setPointerCapture(e.pointerId); const t = tlTime(e);
  if (y < RULER) {
    if (x >= GUT) { const m = (P.markers || []).findIndex(m => Math.abs(tx(m) - x) < 8); if (m >= 0 && e.altKey) { P.markers.splice(m, 1); changed({ noDur: true }); return; } tl.drag = { mode: 'seek' }; setT(t); }
    return;
  }
  const r = rectAt(x, y);
  if (r && r.type === 'gutter') { if (x > GUT - 24) { toggleHide(r.o); buildItemsPane(); } else selectItem(r.o.id, true); return; }
  if (r && r.type === 'item') {
    const o = r.o; if (app.selLayer !== o.id) selectItem(o.id, true);
    const mode = x - r.x0 < 7 ? 'l' : r.x1 - x < 7 ? 'r' : 'move';
    tl.drag = { mode, kind: 'item', o, t0: t, of: o.from || 0, ot: o.to || 0, moved: false }; return;
  }
  if (r && r.type === 'line') {
    const l = P.lines[r.i]; if (app.selLine !== r.i || app.selLayer != null) selectLine(r.i, true);
    const order = P.lines.map((_, i) => i).filter(i => isFinite(P.lines[i].start)).sort((a, b) => P.lines[a].start - P.lines[b].start), later = order.filter(i => P.lines[i].start > l.start && i !== r.i).map(i => [i, P.lines[i].start, P.lines[i].end]);
    tl.drag = { mode: x - r.x0 < 7 ? 'l' : r.x1 - x < 7 ? 'r' : 'move', kind: 'line', i: r.i, t0: t, os: l.start, oe: l.end, later }; return;
  }
  if (app.selLayer || app.selLine >= 0) deselect();
  tl.drag = { mode: 'seek' }; setT(t);
});
tl.cv.addEventListener('pointermove', e => {
  const [x, y] = evXY(e), d = tl.drag, t = tlTime(e);
  if (!d) {
    const r = rectAt(x, y); const hv = r && r.type === 'item' ? r : null; if ((hv && hv.o) !== (tl.hover && tl.hover.o)) { tl.hover = hv; dirty = true; }
    tl.cv.style.cursor = y < RULER ? 'col-resize' : r && (r.type === 'item' || r.type === 'line') ? (x - r.x0 < 7 || r.x1 - x < 7 ? 'ew-resize' : 'grab') : r && r.type === 'gutter' ? 'pointer' : 'default';
    const info = r && r.type === 'item' ? `${KIND_NAME[r.k]} “${r.o.name}” · ${fmt(r.o.from || 0)} → ${r.o.to > 0 ? fmt(r.o.to) : 'end'}` : r && r.type === 'line' ? `Lyric ${r.i + 1} · ${fmt(P.lines[r.i].start)} → ${fmt(P.lines[r.i].end)}` : '';
    $('tlstat').textContent = info; return;
  }
  if (d.mode === 'seek') { setT(t); return; }
  let dt = t - d.t0; const snapOn = $('snap').checked && !e.altKey;
  if (d.kind === 'item') {
    const o = d.o, endOld = d.ot > 0 ? d.ot : P.dur; d.moved = true; const pts = snapOn ? snapPoints(o) : [];
    if (d.mode === 'move') {
      let nf = Math.max(0, d.of + dt), len = endOld - d.of; if (snapOn) { const a = snapDelta(nf, pts), b = snapDelta(nf + len, pts), s = a != null && (b == null || Math.abs(a) <= Math.abs(b)) ? a : b; if (s != null) nf += s; }
      nf = Math.max(0, +nf.toFixed(3)); o.from = nf; if (d.ot > 0) o.to = +(nf + len).toFixed(3);
    } else if (d.mode === 'l') { let nf = d.of + dt; if (snapOn) { const s = snapDelta(nf, pts); if (s != null) nf += s; } o.from = +clamp(nf, 0, endOld - .2).toFixed(3); }
    else { let ne = endOld + dt; if (snapOn) { const s = snapDelta(ne, pts); if (s != null) ne += s; } ne = Math.max((o.from || 0) + .2, ne); o.to = ne >= P.dur - .02 ? 0 : +ne.toFixed(3); }
    changed({ noDur: true }); syncLayerCtl(); return;
  }
  const l = P.lines[d.i], pts = snapOn ? snapPoints(null).filter(s => !(Math.abs(s - d.os) < 1e-6 || Math.abs(s - d.oe) < 1e-6)) : [];
  if (snapOn) { const target = d.mode === 'r' ? d.oe + dt : d.os + dt; const s = snapDelta(target, pts); if (s != null) dt += s; else if (d.mode === 'move') { const s2 = snapDelta(d.oe + dt, pts); if (s2 != null) dt += s2; } }
  if (d.mode === 'move') { dt = Math.max(dt, -d.os); l.start = +(d.os + dt).toFixed(3); l.end = +(d.oe + dt).toFixed(3); if (app.ripple) d.later.forEach(([i, s, en]) => { P.lines[i].start = +(s + dt).toFixed(3); P.lines[i].end = +(en + dt).toFixed(3); }); }
  else if (d.mode === 'l') l.start = +Math.max(0, Math.min(d.os + dt, l.end - .15)).toFixed(3); else l.end = +Math.max(d.oe + dt, l.start + .15).toFixed(3);
  changed(); refreshLines(); if (app.selLine === d.i) syncLayerCtl();
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) tl.cv.addEventListener(ev, () => { tl.drag = null; });
tl.cv.addEventListener('dblclick', e => { const [x, y] = evXY(e); if (y < RULER && x >= GUT) { addMarker(tlTime(e)); } else { const r = rectAt(x, y); if (r && r.type === 'item') setT(r.o.from || 0); } });
function addMarker(t) { (P.markers = P.markers || []).push(+(t == null ? getT() : t).toFixed(2)); P.markers.sort((a, b) => a - b); changed({ noDur: true }); }
$('t-split').onclick = splitItem; $('t-mark').onclick = () => addMarker();
$('t-dup').onclick = () => { const [k, o] = selItem(); if (o) dupItem(k, o); else toast('Select a clip first.'); };
$('t-del').onclick = deleteSelected;
function deleteSelected() {
  if (app.selLayer) { deleteItem(app.selLayer); return; }
  if (app.selLine >= 0 && P.lines[app.selLine]) { const l = P.lines[app.selLine]; l.start = NaN; l.end = NaN; changed(); refreshLines(); buildInspector(); toast('Timing cleared for that lyric line.'); }
}
/* resize the timeline panel */
(function () { const h = $('tlresize'); let d = null; h.addEventListener('pointerdown', e => { d = { y: e.clientY, h: $('tlwrap').offsetHeight }; h.setPointerCapture(e.pointerId); }); h.addEventListener('pointermove', e => { if (!d) return; const nh = clamp(d.h + d.y - e.clientY, 150, Math.round(innerHeight * .7)); document.documentElement.style.setProperty('--tlh', nh + 'px'); dirty = true; fitPreview(); }); h.addEventListener('pointerup', () => { d = null; }); })();
