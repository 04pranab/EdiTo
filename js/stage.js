/* =====================================================================
 *  STAGE — preview interactions: select, drag, resize / rotate handles, snap guides, drop files
 * ===================================================================== */
const stage = { drag: null, hover: null, guides: { x: null, y: null } };
(function () {
  const hint = $('pvhint'), wrap = $('pvwrap');
  const active = (o, t) => !o.hidden && t >= (o.from || 0) && (!(o.to > 0) || t <= o.to);
  function itemBox(k, o) {            // un-rotated size in canvas pixels, or null if it has no box (backgrounds, full-frame overlays)
    const W = pvc.width, H = pvc.height;
    if (k === 'eq') return eqBox(o, W, H);
    if (k === 'lyric') return lyricBox(o);
    if (k === 'text') { if (!o.text || !o.text.trim()) return null; const ln = o._line || (o._line = { text: '', start: 0, end: 0 }); ln.text = o.text.replace(/\n/g, '|'); const lay = pr.layoutLine(ln, o); return { w: lay.widest + o.size * pr.s * .6, h: lay.totalH + o.size * pr.s * .3 }; }
    if (!o.img || (k === 'overlay' && o.cover)) return null; const asp = (o.img.width || 1) / (o.img.height || 1); return { w: o.h * H * asp, h: o.h * H };
  }
  stage.itemBox = itemBox;
  const order = () => { const a = allItems().filter(([k]) => k !== 'back'), ly = liveLyric(); return [...a.filter(([, o]) => o.z === 'back'), ...(ly ? [['lyric', ly]] : []), ...a.filter(([, o]) => o.z !== 'back')]; };
  const isTxt = k => k === 'text' || k === 'lyric';
  function selObj() {                // the selected item, or the selected lyric line when it is on screen
    const [k, o] = selItem(); if (o) return [k, o];
    if (app.selLine >= 0) { const l = P.lines[app.selLine], w = l && curWindow(getT()); if (w && w.line === l) return ['lyric', lyricProxy(l)]; }
    return [null, null];
  }
  const toLocal = (o, mx, my) => { const dx = mx * pvc.width - o.x * pvc.width, dy = my * pvc.height - o.y * pvc.height, a = (o.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [dx * c + dy * s, -dx * s + dy * c]; };
  const fromLocal = (o, lx, ly) => { const a = (o.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [o.x * pvc.width + lx * c - ly * s, o.y * pvc.height + lx * s + ly * c]; };
  function hitItem(mx, my) {
    const t = getT(), a = order();
    for (let i = a.length - 1; i >= 0; i--) { const [k, o] = a[i]; if (!active(o, t)) continue; const b = itemBox(k, o); if (!b) continue; const [lx, ly] = toLocal(o, mx, my); if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return [k, o]; }
    return null;
  }
  const scl = () => pvc.width / Math.max(1, pvc.clientWidth);
  function handleAt(mx, my) {          // handles of the selected item
    const [k, o] = selObj(); if (!o || o.hidden) return null; const b = itemBox(k, o); if (!b) return null;
    const px = mx * pvc.width, py = my * pvc.height, r = 11 * scl();
    for (const [name, lx, ly] of [['rot', 0, -b.h / 2 - 26 * scl()], ['se', b.w / 2, b.h / 2], ['sw', -b.w / 2, b.h / 2], ['ne', b.w / 2, -b.h / 2], ['nw', -b.w / 2, -b.h / 2]]) { const [hx, hy] = fromLocal(o, lx, ly); if (Math.hypot(px - hx, py - hy) <= r) return { name, k, o, b }; }
    return null;
  }
  const pos = e => { const r = pvc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const SNAPX = [.5, 1 / 3, 2 / 3, .05, .95], SNAPY = [.5, 1 / 3, 2 / 3, .05, .95];
  function snap(v, list, tol) { for (const c of list) if (Math.abs(v - c) < tol) return c; return null; }

  pvc.addEventListener('pointerdown', e => {
    const [mx, my] = pos(e); $('dropmenu').style.display = 'none';
    const h = handleAt(mx, my);
    if (h) { const d = Math.hypot(mx * pvc.width - h.o.x * pvc.width, my * pvc.height - h.o.y * pvc.height) || 1; stage.drag = { mode: h.name === 'rot' ? 'rot' : 'scale', o: h.o, k: h.k, d0: d, s0: isTxt(h.k) ? h.o.size : h.k === 'eq' ? { w: h.o.w, h: h.o.h } : h.o.h }; pvc.setPointerCapture(e.pointerId); return; }
    const hit = hitItem(mx, my);
    if (!hit) { deselect(); return; }
    const o = hit[1]; if (hit[0] === 'lyric') { const i = lineIdx(o.line); if (app.selLine !== i) selectLine(i, app.tab !== 'inspector' ? false : true); } else if (app.selLayer !== o.id) selectItem(o.id, app.tab !== 'inspector' ? false : true);
    stage.drag = { mode: 'move', o, dx: o.x - mx, dy: o.y - my }; pvc.setPointerCapture(e.pointerId);
  });
  pvc.addEventListener('pointermove', e => {
    const [mx, my] = pos(e), d = stage.drag;
    if (d) {
      const o = d.o;
      if (d.mode === 'move') {
        let x = mx + d.dx, y = my + d.dy; stage.guides = { x: null, y: null };
        if (!e.altKey) { const sx = snap(x, SNAPX, .008), sy = snap(y, SNAPY, .008); if (sx != null) { x = sx; stage.guides.x = sx; } if (sy != null) { y = sy; stage.guides.y = sy; } }
        o.x = +x.toFixed(4); o.y = +y.toFixed(4);
      } else if (d.mode === 'scale') {
        const f = (Math.hypot(mx * pvc.width - o.x * pvc.width, my * pvc.height - o.y * pvc.height) || 1) / d.d0;
        if (isTxt(d.k)) o.size = Math.round(clamp(d.s0 * f, 16, 320)); else if (d.k === 'eq') { o.w = +clamp(d.s0.w * f, .05, 1.4).toFixed(4); o.h = +clamp(d.s0.h * f, .02, .7).toFixed(4); } else o.h = +clamp(d.s0 * f, .03, 2).toFixed(4);
      } else if (d.mode === 'rot') {
        let a = Math.atan2(my * pvc.height - o.y * pvc.height, mx * pvc.width - o.x * pvc.width) * 180 / Math.PI + 90; if (a > 180) a -= 360; if (e.shiftKey || Math.abs(a % 15) < 3 || Math.abs(Math.abs(a % 15) - 15) < 3) a = Math.round(a / 15) * 15; o.rot = Math.round(a);
      }
      changed({ noDur: true }); syncLayerCtl(); return;
    }
    const h = handleAt(mx, my), hit = h ? null : hitItem(mx, my), hv = hit ? hit[1].id : null;
    if (hv !== stage.hover) { stage.hover = hv; dirty = true; }
    pvc.style.cursor = h ? (h.name === 'rot' ? 'alias' : 'nwse-resize') : hit ? 'move' : 'default';
    hint.style.opacity = hit ? 1 : 0; hint.textContent = hit ? `${hit[0] === 'lyric' ? 'Lyric line — moves ' + LYR_SCOPES[app.lyricScope].toLowerCase() : hit[1].name} — drag to move · corners resize · wheel = size · Shift+wheel = rotate` : '';
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pvc.addEventListener(ev, () => { stage.drag = null; stage.guides = { x: null, y: null }; dirty = true; });
  pvc.addEventListener('pointerleave', () => { hint.style.opacity = 0; if (stage.hover) { stage.hover = null; dirty = true; } });
  pvc.addEventListener('dblclick', e => { const [mx, my] = pos(e), h = hitItem(mx, my); if (h && h[0] === 'lyric') { selectLine(lineIdx(h[1].line)); setTimeout(() => { const ta = panes.inspector.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); } }, 30); } else if (h && h[0] === 'text') { selectItem(h[1].id); setTimeout(() => { const ta = panes.inspector.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); } }, 30); } });
  pvc.addEventListener('wheel', e => {
    const [mx, my] = pos(e), h = hitItem(mx, my); if (!h) return; const [k, o] = h; e.preventDefault();
    if (e.shiftKey) o.rot = Math.round((o.rot || 0) + (e.deltaY > 0 ? 3 : -3)); else if (isTxt(k)) o.size = Math.round(clamp(o.size * (e.deltaY > 0 ? .96 : 1.04), 16, 320)); else if (k === 'eq') { const f = e.deltaY > 0 ? .96 : 1.04; o.w = clamp(o.w * f, .05, 1.4); o.h = clamp(o.h * f, .02, .7); } else o.h = clamp(o.h * (e.deltaY > 0 ? .96 : 1.04), .03, 2);
    changed({ noDur: true }); syncLayerCtl();
  }, { passive: false });

  /* overlay drawn on the preview only (never exported) */
  window.drawSelection = function (ctx) {
    if (app.exporting) return; const W = ctx.canvas.width, H = ctx.canvas.height, sc = scl();
    if ($('b-grid') && $('b-grid').checked) { ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = sc; ctx.setLineDash([4 * sc, 4 * sc]); for (const f of [1 / 3, 2 / 3]) { ctx.beginPath(); ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); ctx.stroke(); } ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.strokeRect(W * .05, H * .05, W * .9, H * .9); ctx.restore(); }
    const g = stage.guides; if (g.x != null || g.y != null) { ctx.save(); ctx.strokeStyle = '#43e0ff'; ctx.lineWidth = sc; if (g.x != null) { ctx.beginPath(); ctx.moveTo(g.x * W, 0); ctx.lineTo(g.x * W, H); ctx.stroke(); } if (g.y != null) { ctx.beginPath(); ctx.moveTo(0, g.y * H); ctx.lineTo(W, g.y * H); ctx.stroke(); } ctx.restore(); }
    const outline = (k, o, col, handles) => {
      const b = itemBox(k, o); if (!b || o.hidden) return; ctx.save(); ctx.translate(o.x * W, o.y * H); ctx.rotate((o.rot || 0) * Math.PI / 180);
      ctx.strokeStyle = col; ctx.lineWidth = 1.5 * sc; if (!handles) ctx.setLineDash([5 * sc, 4 * sc]); ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.setLineDash([]);
      if (handles) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#e8a15a'; const hs = 4.5 * sc; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.rect(x * b.w / 2 - hs, y * b.h / 2 - hs, hs * 2, hs * 2); ctx.fill(); ctx.stroke(); } const ry = -b.h / 2 - 26 * sc; ctx.beginPath(); ctx.moveTo(0, -b.h / 2); ctx.lineTo(0, ry); ctx.stroke(); ctx.beginPath(); ctx.arc(0, ry, 5 * sc, 0, TAU); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    };
    const [sk, so] = selObj(); if (stage.hover && stage.hover !== (so && so.id)) { const ly = liveLyric(); if (stage.hover === 'lyric' && ly) outline('lyric', ly, 'rgba(255,255,255,.55)', false); else for (const [k, o] of allItems()) if (o.id === stage.hover) outline(k, o, 'rgba(255,255,255,.55)', false); }
    if (so && sk !== 'back') outline(sk, so, '#e8a15a', true);
  };

  /* drop files on the preview: lands where you drop it */
  wrap.addEventListener('dragover', e => { e.preventDefault(); });
  wrap.addEventListener('drop', async e => {
    e.preventDefault(); const files = [...e.dataTransfer.files]; if (!files.length) return;
    const r = pvc.getBoundingClientRect(), at = { x: +((e.clientX - r.left) / r.width).toFixed(3), y: +((e.clientY - r.top) / r.height).toFixed(3) };
    const imgs = files.filter(f => f.type.startsWith('image/'));
    for (const f of files) { if (f.type.startsWith('audio/')) await setAudio(f); else if (/\.(txt|lrc|srt)$/i.test(f.name)) setLyricsFromText(await f.text(), f.name); }
    if (!imgs.length) return;
    const m = $('dropmenu'); m.innerHTML = ''; m.append(el('b', null, `${imgs.length} image${imgs.length > 1 ? 's' : ''} — add as:`));
    const go = fn => async () => { m.style.display = 'none'; for (let i = 0; i < imgs.length; i++) await fn(imgs[i], { x: Math.min(.95, at.x + i * .08), y: at.y }); };
    m.append(el('button', { onclick: go((f) => addBack(f)) }, '▦ Background'), el('button', { onclick: go((f, p) => addCutout(f, null, p)) }, '✂ Paper cutout'), el('button', { onclick: go((f, p) => addOverlayImage(f, null, p)) }, '◧ Overlay image'));
    m.style.display = 'flex'; m.style.left = Math.min(r.width - 190, Math.max(4, e.clientX - r.left)) + 'px'; m.style.top = Math.min(r.height - 130, Math.max(4, e.clientY - r.top)) + 'px';
  });
})();
function syncLayerCtl() { updaters.forEach(u => u()); }
