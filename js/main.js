/* =====================================================================
 *  MAIN — render loop, shortcuts, layout, project buttons, boot
 * ===================================================================== */
function fitPreview() {
  const box = $('pvbox'), w = $('pvwrap'), bw = box.clientWidth - 2, bh = box.clientHeight - 2; if (bw < 50 || bh < 50) return;
  let ww = bw, hh = bw * 9 / 16; if (hh > bh) { hh = bh; ww = bh * 16 / 9; } w.style.width = Math.floor(ww) + 'px'; w.style.height = Math.floor(hh) + 'px'; dirty = true;
}
new ResizeObserver(fitPreview).observe($('pvbox'));
window.addEventListener('resize', () => { fitPreview(); dirty = true; });

function frame(now) {
  requestAnimationFrame(frame);
  const t = getT();
  if (isPlaying() || dirty) {
    if (P.dur !== pr.dur || dirty) pr.prepare(P, pvc.width, pvc.height);
    pr.editing = !isPlaying() && !app.exporting;   // paused: show the frame, not the black fade
    try { pr.render(pctx, t); drawSelection(pctx); } catch (e) { console.error(e); }
    $('tm').textContent = `${fmt(t)} / ${fmt(P.dur)}`; const sk = $('seek'); if (document.activeElement !== sk) sk.value = t;
    $('b-play').textContent = isPlaying() ? '❚❚ Pause' : '▶ Play'; drawTL(); refreshLines(); syncLyricsPane();
    if (!isPlaying()) dirty = false;
    if (app.tab === 'look') updGalleryActive();
  }
  if (fake.playing && t >= P.dur) { fake.playing = false; fake.t = P.dur; }
  drawGallery(now);
}
aud.addEventListener('seeked', () => { dirty = true; }); aud.addEventListener('ended', () => { dirty = true; });
document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { pr.lay.clear(); dirty = true; });

/* ---- transport */
$('b-play').onclick = toggle; $('b-start').onclick = () => setT(0);
$('seek').addEventListener('input', e => setT(+e.target.value));
$('rate').onchange = e => { aud.playbackRate = +e.target.value; };
$('b-grid').onchange = () => { dirty = true; };

/* ---- keyboard */
// A clicked button must not keep keyboard focus: Space would re-press it and also toggle play.
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail > 0) b.blur(); });
// Never leave the app locked: show errors and drop the busy overlay.
window.addEventListener('error', e => { try { $('busy').classList.remove('on'); toast('Something went wrong: ' + (e.message || 'unknown error')); } catch (_) { } });
window.addEventListener('unhandledrejection', e => { try { $('busy').classList.remove('on'); toast('Something went wrong: ' + ((e.reason && e.reason.message) || e.reason)); } catch (_) { } });
document.addEventListener('keydown', e => {
  const tg = e.target.tagName, typing = /INPUT|TEXTAREA|SELECT|BUTTON/.test(tg) && e.target.type !== 'checkbox' ? (tg !== 'BUTTON' || e.code === 'Enter') : false;
  if ((e.ctrlKey || e.metaKey) && !typing) {
    if (e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (e.code === 'KeyY') { e.preventDefault(); redo(); return; }
    if (e.code === 'KeyD') { e.preventDefault(); const [k, o] = selItem(); if (o) dupItem(k, o); return; }
  }
  if (typing) return;
  if (app.tap.on && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); tap(); return; }
  if (app.tap.on && e.code === 'KeyE') { tapEnd(); return; }
  if (app.tap.on && e.code === 'Backspace') { e.preventDefault(); $('b-tapback').click(); return; }
  if (e.altKey && /^Arrow/.test(e.code)) { const [, o] = selItem(); if (o && 'x' in o) { e.preventDefault(); const d = e.shiftKey ? .01 : .002; if (e.code === 'ArrowLeft') o.x -= d; if (e.code === 'ArrowRight') o.x += d; if (e.code === 'ArrowUp') o.y -= d; if (e.code === 'ArrowDown') o.y += d; changed({ noDur: true }); syncLayerCtl(); } return; }
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if (e.code === 'ArrowLeft') { e.preventDefault(); setT(getT() - (e.shiftKey ? 1 : 1 / 30)); } else if (e.code === 'ArrowRight') { e.preventDefault(); setT(getT() + (e.shiftKey ? 1 : 1 / 30)); }
  else if (e.code === 'Home') setT(0); else if (e.code === 'End') setT(P.dur);
  else if (e.code === 'KeyS') splitItem(); else if (e.code === 'KeyM') addMarker();
  else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.code === 'Escape') deselect();
});

/* ---- top bar */
$('b-undo').onclick = undo; $('b-redo').onclick = redo; $('b-auto').onclick = autoProduce;
$('b-help').onclick = () => $('help').classList.add('on'); $('help-x').onclick = () => $('help').classList.remove('on'); $('help').onclick = e => { if (e.target === $('help')) $('help').classList.remove('on'); };
$('b-save').onclick = () => saveFile('edito-project.json', new Blob([JSON.stringify(projectJSON(), null, 1)], { type: 'application/json' }));
$('b-load').onclick = () => pickFile('.json', async f => { try { const j = JSON.parse(await f.text()); if (j.format !== 'lyric-video-studio') { setLyricsFromText(JSON.stringify(j), f.name); return; } applyProject(j); toast('Project loaded. Images you added earlier in this browser come back automatically; otherwise re-attach them.'); await restoreMedia(); } catch (e) { toast('Could not read that project: ' + e.message); } });
$('b-new').onclick = newProject;
async function newProject() {
  if (!confirm('Start a new empty project? Your current project and saved files in this browser will be cleared.')) return;
  app.vibeDone = false; await mstore.clear(); try { localStorage.removeItem('lvs.v3'); } catch (e) { }
  location.reload();
}
function syncAll() {
  updaters.length = 0; app.inspMark = null;
  buildMedia(); buildLyricsPane(); buildLookPane(); buildScenePane(); buildEqPane(); buildExportPane();
  app.inspMark = updaters.length; buildItemsPane(); buildInspector(); ensureFonts(); dirty = true;
}

/* ---- restore saved files (IndexedDB) */
async function restoreMedia() {
  const asFile = r => r && r.blob ? new File([r.blob], r.name || 'file', { type: r.blob.type }) : null;
  try {
    if (!P.thumb) { const f = asFile(await mstore.get('thumb')); if (f) { P.thumb = await loadImg(f); app.names.thumb = f.name; } }
    for (const [k, o] of allItems()) if (k !== 'text' && k !== 'eq' && !o.img) { const f = asFile(await mstore.get(o.id)); if (f) { o.img = await loadImg(f, k === 'back' ? 3000 : k === 'cutout' ? 1600 : 2400); imgStore.set(o.id, o.img); o._bk = null; } }
    if (!app.audio) { const f = asFile(await mstore.get('audio')); if (f) await setAudio(f); }
  } catch (e) { console.warn('restore', e); }
  syncAll(); dirty = true;
}

/* ---- boot */
function boot() {
  buildTabs();
  try {
    const s = localStorage.getItem('lvs.v3') || localStorage.getItem('lvs.v2');
    if (s) { const j = JSON.parse(s); if (j && j.format === 'lyric-video-studio') { P.S = deepMerge(defaultSettings(), j.S || {}); if (j.lines) P.lines = j.lines.map(lineFromJSON); restoreItems(j); app.names = j.names || {}; } }
  } catch (e) { }
  app.selLayer = null; syncAll(); updateDur(); histCommit(); showTab(allItems().length ? 'inspector' : 'media');
  fitPreview(); fitZoom(); requestAnimationFrame(frame);
  restoreMedia().then(() => { updateDur(); fitZoom(); histCommit(); });
}
window.__lvs = { P, app, pr, hist, stage, tl, setT, play, pause, ex, exportMP4, startExport, runAutoSync, setLyricsFromText, setAudio, setThumb, addBack, addCutout, addOverlayImage, addOverlayFx, addText, newBack, newText, newLayer, getT, applyLook, changed, undo, redo, autoProduce, autoBackgrounds, applyPalette, applyVibe, VIBES, splitItem, selectItem, selectLine, dupItem, deleteItem, extractPalette, analyzeStructure, mstore, imgStore, drawTL, showTab };
boot();
