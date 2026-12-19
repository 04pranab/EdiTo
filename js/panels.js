/* ------------------------------------------------------------ control builder */
const updaters = [];
function ctl(parent, spec) {
  const o = spec.obj || (() => P.S), t = spec.t || 'range', g = () => spec.get ? spec.get(o()) : getPath(o(), spec.p), s = v => { if (spec.set) spec.set(o(), v); else setPath(o(), spec.p, v); if (spec.after) spec.after(v); changed(); };
  const row = el('div', { class: 'row' + (t === 'range' ? '' : ' two') }); const lab = el('label', null, spec.l); row.append(lab);
  let inp, upd;
  if (t === 'range') {
    inp = el('input', { type: 'range', min: spec.min, max: spec.max, step: spec.step || 1 }); const v = el('span', { class: 'v' });
    const show = x => { v.textContent = (spec.fmt ? spec.fmt(+x) : (+x).toFixed(spec.step && spec.step < 1 ? (spec.step < .01 ? 3 : 2) : 0)) + (spec.u || ''); };
    inp.oninput = () => { show(inp.value); s(+inp.value); }; upd = () => { const x = g(); inp.value = x; show(x); }; row.append(inp, v);
  } else if (t === 'select') {
    inp = el('select'); for (const k in spec.opts) inp.append(el('option', { value: k }, spec.opts[k])); inp.onchange = () => s(inp.value); upd = () => { inp.value = g(); }; row.append(inp);
  } else if (t === 'color') {
    inp = el('input', { type: 'color' }); inp.oninput = () => s(inp.value); upd = () => { inp.value = g(); }; row.append(el('div', { class: 'inl' }, inp));
  } else if (t === 'check') {
    inp = el('input', { type: 'checkbox' }); inp.onchange = () => s(inp.checked); upd = () => { inp.checked = !!g(); }; row.append(el('div', { class: 'inl' }, inp, spec.hint ? el('span', { class: 'note', style: 'margin:0' }, spec.hint) : null));
  } else if (t === 'num') {
    inp = el('input', { type: 'number', step: spec.step || .1, min: spec.min }); inp.oninput = () => s(+inp.value); upd = () => { inp.value = g(); }; row.append(inp);
  } else if (t === 'area') {
    inp = el('textarea', { placeholder: spec.ph || '', style: 'min-height:80px' }); inp.oninput = () => s(inp.value); upd = () => { inp.value = g(); }; row.className = 'row two'; row.style.alignItems = 'start'; row.append(inp);
  } else if (t === 'text') {
    inp = el('input', { type: 'text' }); inp.oninput = () => s(inp.value); upd = () => { inp.value = g(); }; row.append(inp);
  } else if (t === 'seg') {
    inp = el('div', { class: 'seg' }); const bs = Object.keys(spec.opts).map(k => { const b = el('button', { onclick: () => s(k) }, spec.opts[k]); b.dataset.k = k; inp.append(b); return b; }); upd = () => { const x = String(g()); bs.forEach(b => b.classList.toggle('on', b.dataset.k === x)); }; row.append(inp);
  }
  parent.append(row); const u = () => { try { if (spec.obj && !o()) return; upd(); } catch (e) { } }; updaters.push(u); u(); return row;
}
const sec = (p, t) => p.append(el('div', { class: 'sec' }, t));
const note = (p, html) => p.append(el('div', { class: 'note', html }));

/* ------------------------------------------------------------ tabs / panes */
const TABS = [['inspector', 'Item', '◩'], ['media', 'Media', '▤'], ['lyrics', 'Lyrics', '♪'], ['look', 'Looks', '✦'], ['scene', 'Scene', '❄'], ['eq', 'Equalizer', '≋'], ['export', 'Export', '⇪']];
const panes = {};
function buildTabs() {
  const tb = $('tabs'), pn = $('panes');
  TABS.forEach(([id, name, ic]) => { const b = el('button', { onclick: () => showTab(id), title: name }, el('i', {}, ic), el('span', {}, name)); b.dataset.t = id; tb.append(b); panes[id] = el('div', { class: 'pane' }); pn.append(panes[id]); });
  panes.items = $('itemspane');
  showTab('media');
}
function showTab(id) { $('tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === id)); for (const k in panes) if (k !== 'items') panes[k].classList.toggle('on', k === id); app.tab = id; if (id === 'look') buildLookGallery(); }

/* ---- MEDIA */
function dropZone(parent, title, sub, accept, onFile, key) {
  const z = el('div', { class: 'drop' }, el('b', null, title), el('small', null, sub)); const inp = el('input', { type: 'file', accept, style: 'display:none' });
  z.onclick = () => inp.click(); inp.onchange = () => { if (inp.files[0]) onFile(inp.files[0]); inp.value = ''; };
  z.ondragover = e => { e.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over');
  z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); };
  z.dataset.key = key; parent.append(z, inp); return z;
}
function syncMedia() {
  const set = (k, ok, txt) => { const z = panes.media.querySelector(`[data-key="${k}"]`); if (!z) return; z.classList.toggle('ok', ok); z.querySelector('small').textContent = txt; };
  set('thumb', !!P.thumb, P.thumb ? `✓ ${app.names.thumb || ''} · ${P.thumb.width}×${P.thumb.height}` : 'Shown at the start and end, transitions into the main art');
  const nb = P.backs.filter(b => b.img).length; set('art', nb > 0, nb ? `✓ ${nb} background${nb > 1 ? 's' : ''} — add more with ＋ Background` : 'The scene behind the lyrics (wallpaper / illustration). Add as many as you like');
  set('audio', !!app.audio, app.audio ? `✓ ${app.names.audio || ''} · ${fmt(app.audio.dur)}` : 'MP3 / WAV / M4A / OGG — decoded in your browser');
  set('lyrics', P.lines.length > 0, P.lines.length ? `✓ ${P.lines.length} lines (${P.lines.filter(l => isFinite(l.start)).length} timed)` : 'Plain text (one line per lyric) — or .lrc / .srt / .json with timings');
  const r = $('auto-btn'); if (r) r.disabled = !(app.audio && P.lines.length);
}
function buildMedia() {
  const p = panes.media; p.innerHTML = '';
  sec(p, '1 · Your files');
  dropZone(p, 'Thumbnail', '', 'image/*', setThumb, 'thumb'); dropZone(p, 'Background art (add several)', '', 'image/*', f => addBack(f), 'art');
  dropZone(p, 'Song audio', '', 'audio/*,video/mp4', setAudio, 'audio');
  dropZone(p, 'Lyrics — text only', '', '.txt,.lrc,.srt,.json,text/plain', async f => setLyricsFromText(await f.text(), f.name), 'lyrics');
  p.append(el('div', { class: 'row two' }, el('label'), el('button', { id: 'auto-btn', class: 'pri', onclick: autoBuild }, '⚡ Auto-build timing from audio + lyrics')));
  note(p, 'Lyrics can also be typed in <b>Lyrics &amp; timing</b>. After auto-build, fine-tune with <b>Tap-sync</b> or by dragging blocks on the timeline.');
  note(p, '<b>Tip:</b> Chrome or Edge on a computer gives the fastest, most reliable MP4 export (WebCodecs).');
  if (P.struct) note(p, `<b>Song analysis:</b> ${P.struct.sections.length} sections detected at ${P.struct.sections.map(fmt).join(' · ') || '—'} · ${P.struct.onsets.length} onsets (used for snapping and automatic cuts).`);
  sec(p, 'Saved in this browser');
  note(p, 'Your project and files are kept automatically in this browser, so a refresh does not lose your work. Use <b>Save</b> (top bar) to keep a project file; images and audio are not inside it.');
  p.append(el('div', { class: 'chips' }, el('button', { onclick: newProject }, 'Start a new empty project')));
  syncMedia();
}
async function autoBuild() {
  if (!app.audio || !P.lines.length) return toast('Load the audio and lyrics first.');
  runAutoSync(); showTab('lyrics'); toast('Estimated timings placed. Play it, then correct with Tap-sync / dragging.');
}

/* ---- LYRICS & TIMING */
function linesToText() { return P.lines.map(l => l.text + (l.breakAfter ? '\n' : '')).join('\n'); }
function buildLyricsPane() {
  const p = panes.lyrics; p.innerHTML = '';
  sec(p, 'Lyrics text');
  const ta = el('textarea', { id: 'lyr-ta', placeholder: 'One lyric line per row.\nBlank line = pause / new section.\nUse | inside a line to force a line break.' });
  p.append(ta, el('div', { class: 'chips', style: 'margin-top:6px' }, el('button', { class: 'pri', onclick: () => { mergeTextLines(parseLyricsText(ta.value)); changed(); buildLines(); syncMedia(); ensureFonts(); } }, 'Apply text'),
    el('button', { onclick: () => { ta.value = linesToText(); } }, 'Reload from lines')));
  sec(p, 'Sync');
  const reg = el('div', { class: 'row two' }, el('label', null, 'Singing starts / ends'), el('div', { class: 'inl' },
    el('input', { type: 'number', step: .1, id: 'rg0', style: 'width:72px', oninput: e => { app.region[0] = +e.target.value; } }), el('button', { onclick: () => { app.region[0] = +getT().toFixed(2); $('rg0').value = app.region[0]; } }, '← now'),
    el('input', { type: 'number', step: .1, id: 'rg1', style: 'width:72px', oninput: e => { app.region[1] = +e.target.value; } }), el('button', { onclick: () => { app.region[1] = +getT().toFixed(2); $('rg1').value = app.region[1]; } }, '← now')));
  p.append(reg);
  p.append(el('div', { id: 'anchors' }));
  p.append(el('div', { class: 'chips' }, el('button', { class: 'pri', onclick: runAutoSync }, 'Auto-sync (estimate)'), el('button', { onclick: startTap }, '● Tap-sync'), el('button', { onclick: () => shiftAll(-.1) }, '−0.1 s all'), el('button', { onclick: () => shiftAll(.1) }, '+0.1 s all'), el('button', { onclick: clearTimes }, 'Clear times')));
  note(p, '<b>Tap-sync is the accurate way</b>: play, press <b>Space</b> when each line starts, <b>E</b> when it ends. <b>Auto-sync</b> is only an estimate (loudness gaps + line lengths; browsers cannot do speech recognition on singing). For better estimates, mark where each section (blank-line block) sings above — the lines are spread inside those windows.');
  p.append(el('div', { class: 'row two' }, el('label', null, 'Tap latency'), el('div', { class: 'inl' }, el('input', { type: 'number', id: 'taplat', step: .01, value: -.12, style: 'width:80px' }), el('span', { class: 'note', style: 'margin:0' }, 's (negative = earlier; humans tap late)'))));
  sec(p, 'Lines');
  p.append(el('div', { class: 'chips' }, el('button', { onclick: () => exportText('lrc') }, 'Export .lrc'), el('button', { onclick: () => exportText('srt') }, 'Export .srt')));
  p.append(el('div', { class: 'lines', id: 'lines' }));
  buildLines();
}
function syncLyricsPane() { const ta = $('lyr-ta'); if (ta && document.activeElement !== ta) { const sg = linesToText(); if (ta._sg !== sg) { ta._sg = sg; ta.value = sg; } } if ($('rg0')) { $('rg0').value = app.region[0]; $('rg1').value = app.region[1]; } }
function buildLines() {
  const c = $('lines'); if (!c) return; c.innerHTML = '';
  const looks = { '': 'Global look', ...Object.fromEntries(LOOKS.map(l => [l.id, l.name])) };
  P.lines.forEach((l, i) => {
    const r = el('div', { class: 'ln', 'data-i': i }); r.dataset.i = i;
    const mk = (k) => el('input', { type: 'number', step: .05, 'data-k': k, value: isFinite(l[k]) ? (+l[k].toFixed(2)) : '' });
    const sel = el('select', { 'data-k': 'look', title: 'Per-line look override' }); for (const k in looks) sel.append(el('option', { value: k }, looks[k]));
    sel.value = l.ov && l.ov._look ? l.ov._look : '';
    r.append(el('span', { class: 'ix', title: hasPos(l) ? 'This line has its own position' : '' }, i + 1 + (hasPos(l) ? '·' : '')), mk('start'), mk('end'), el('input', { type: 'text', 'data-k': 'text', value: l.text }),
      el('button', { 'data-a': 'go', title: 'Jump here' }, '▶'), el('button', { 'data-a': 'ss', title: 'start = now' }, '⇥s'), el('button', { 'data-a': 'se', title: 'end = now' }, '⇥e'), el('button', { 'data-a': 'del', title: 'delete' }, '✕'));
    r.append(el('div', { class: 'lk' }, sel)); c.append(r);
  });
  buildAnchors(); refreshLines();
}
function buildAnchors() {
  const c = $('anchors'); if (!c) return; c.innerHTML = ''; const sec = sectionIndex(P.lines), n = P.lines.length ? sec[sec.length - 1] + 1 : 0;
  while (app.anchors.length < n) app.anchors.push({ s: NaN, e: NaN }); app.anchors.length = n;
  if (n > 1 || n === 1) c.append(el('div', { class: 'note', style: 'margin-bottom:2px' }, 'Section windows (optional) — seconds where singing of each block begins / ends:'));
  for (let k = 0; k < n; k++) {
    const first = P.lines[sec.indexOf(k)], A = app.anchors[k];
    const mkn = key => el('input', { type: 'number', step: .1, style: 'width:70px', value: isFinite(A[key]) ? A[key] : '', oninput: e => { A[key] = e.target.value === '' ? NaN : +e.target.value; } });
    const si = mkn('s'), ei = mkn('e');
    const nowb = (inp, key) => el('button', { title: 'set to playhead', onclick: () => { A[key] = +getT().toFixed(2); inp.value = A[key]; } }, '←');
    c.append(el('div', { class: 'row two', style: 'margin:3px 0' }, el('label', { title: first.text }, `§${k + 1} ` + first.text.slice(0, 14)), el('div', { class: 'inl' }, si, nowb(si, 's'), ei, nowb(ei, 'e'))));
  }
  if (n) c.append(el('div', { class: 'chips', style: 'margin:4px 0 6px' }, el('button', { onclick: () => { const sc = sectionIndex(P.lines); for (let k = 0; k < n; k++) { const ls = P.lines.filter((l, i) => sc[i] === k && isFinite(l.start) && isFinite(l.end)); if (ls.length) { app.anchors[k] = { s: Math.min(...ls.map(l => l.start)), e: Math.max(...ls.map(l => l.end)) }; } } buildAnchors(); } }, 'Fill windows from current timings')));
}
function refreshLines() {
  const c = $('lines'); if (!c) return; const t = getT();
  c.querySelectorAll('.ln').forEach(r => {
    const i = +r.dataset.i, l = P.lines[i]; if (!l) return;
    r.classList.toggle('sel', i === app.selLine); r.classList.toggle('nosync', !isFinite(l.start) || !isFinite(l.end)); r.classList.toggle('act', t >= l.start && t <= l.end);
    for (const k of ['start', 'end']) { const inp = r.querySelector(`[data-k=${k}]`); if (inp !== document.activeElement) inp.value = isFinite(l[k]) ? (+l[k].toFixed(2)) : ''; }
  });
}
document.addEventListener('input', e => {
  const t = e.target, r = t.closest && t.closest('.ln'); if (!r) return; const i = +r.dataset.i, l = P.lines[i], k = t.dataset.k; if (!l) return;
  if (k === 'text') { l.text = t.value; } else if (k === 'start' || k === 'end') { l[k] = t.value === '' ? NaN : +t.value; }
  else if (k === 'look') { if (!t.value) delete l.ov; else l.ov = Object.assign(pick(LOOKS.find(x => x.id === t.value).p, LOOK_KEYS), { _look: t.value }); }
  changed();
});
document.addEventListener('click', e => {
  const r = e.target.closest && e.target.closest('.ln'); if (!r) return; const i = +r.dataset.i, l = P.lines[i], a = e.target.dataset.a;
  selectLine(i, true);
  if (a === 'go') setT(Math.max(0, l.start - .5)); else if (a === 'ss') { l.start = +getT().toFixed(2); } else if (a === 'se') { l.end = +getT().toFixed(2); }
  else if (a === 'del') { P.lines.splice(i, 1); app.selLine = -1; buildLines(); changed(); syncMedia(); return; }
  if (!e.target.dataset.k) { refreshLines(); changed(); }
});
function runAutoSync() {
  if (!app.mid) return toast('Load the audio first.'); if (!P.lines.length) return toast('Add lyrics first.');
  const [t0, t1] = (app.region[1] > app.region[0] + 3) ? app.region : [0, P.dur];
  const r = autoSyncSections(P.lines, app.mid, P.spec.rate, app.anchors, [t0, t1]);
  P.lines.forEach((l, i) => { if (r[i]) { l.start = r[i].start; l.end = r[i].end; } }); changed(); refreshLines(); syncMedia();
}
function shiftAll(d) { P.lines.forEach(l => { if (isFinite(l.start)) { l.start = +(l.start + d).toFixed(3); l.end = +(l.end + d).toFixed(3); } }); changed(); refreshLines(); }
function clearTimes() { P.lines.forEach(l => { l.start = NaN; l.end = NaN; }); changed(); refreshLines(); syncMedia(); }
function exportText(kind) {
  const ls = P.lines.filter(l => isFinite(l.start) && isFinite(l.end)).sort((a, b) => a.start - b.start); if (!ls.length) return toast('No timed lines yet.');
  const txt = kind === 'lrc' ? ls.map(l => fmtLRC(l.start) + l.text).join('\n') : ls.map((l, i) => `${i + 1}\n${fmtSRT(l.start)} --> ${fmtSRT(l.end)}\n${l.text}\n`).join('\n');
  saveFile('lyrics.' + kind, new Blob([txt], { type: 'text/plain' }));
}

/* ---- tap sync */
function startTap() {
  if (!P.lines.length) return toast('Add lyrics first.');
  let i = app.selLine >= 0 ? app.selLine : P.lines.findIndex(l => !isFinite(l.start)); if (i < 0) i = 0;
  app.tap = { on: true, idx: i }; $('tapbox').classList.add('on'); updTap();
  const prev = i > 0 && isFinite(P.lines[i - 1].end) ? P.lines[i - 1].end : (app.region[0] || 0); setT(Math.max(0, prev - 2)); play();
}
function stopTap() { app.tap.on = false; $('tapbox').classList.remove('on'); }
function updTap() { const l = P.lines[app.tap.idx]; $('tapnext').textContent = l ? `${app.tap.idx + 1}/${P.lines.length}  ${l.text}` : 'All lines tapped'; }
function tap() {
  if (!app.tap.on) return; const i = app.tap.idx, l = P.lines[i]; if (!l) return stopTap();
  const lat = +($('taplat').value || 0), t = Math.max(0, +(getT() + lat).toFixed(2));
  l.start = t; if (!(l.end > t + .2)) l.end = +(t + 3).toFixed(2);
  const pv = P.lines[i - 1]; if (pv && (!isFinite(pv.end) || pv.end > t - .05)) pv.end = +Math.max(pv.start + .2, t - .08).toFixed(2);
  app.tap.idx++; updTap(); changed(); refreshLines(); if (app.tap.idx >= P.lines.length) { toast('Last line tapped — adjust its end if needed.'); stopTap(); }
}
function tapEnd() { const i = app.tap.idx - 1, l = P.lines[i]; if (!l) return; l.end = +Math.max(l.start + .2, getT() + (+($('taplat').value || 0)) * .5).toFixed(2); changed(); refreshLines(); }
$('b-tap').onclick = tap; $('b-tapend').onclick = tapEnd; $('b-tapstop').onclick = stopTap; $('b-tapback').onclick = () => { if (app.tap.idx > 0) { app.tap.idx--; updTap(); } };

/* ---- LOOK */
let galleryItems = [];
function lookTarget() { return app.applyTo === 'sel' && P.lines[app.selLine] ? P.lines[app.selLine] : null; }
function applyLook(l) {
  const keys = pick(l.p, LOOK_KEYS), sl = lookTarget();
  if (sl) { sl.ov = Object.assign(keys, { _look: l.id }); }
  else { P.S.look = l.id; Object.assign(P.S.anim, keys); P.lines.forEach(x => delete x.ov); }
  changed(); syncAll();
}
function buildLookPane() {
  const p = panes.look; p.innerHTML = '';
  sec(p, 'Apply a look to');
  const seg = el('div', { class: 'seg' }); [['all', 'All lines'], ['sel', 'Selected line only']].forEach(([k, n]) => { const b = el('button', { onclick: () => { app.applyTo = k; upd(); } }, n); b.dataset.k = k; seg.append(b); });
  const upd = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === app.applyTo)); upd(); p.append(seg);
  note(p, 'Click a look: it is applied to <b>every line</b> instantly (or only the line you picked in the timeline / list). Per-line overrides can also be set in the Lyrics list.');
  const g = el('div', { class: 'looks', id: 'looks' }); p.append(g);
  sec(p, 'Animation (all lines)');
  const A = { obj: () => P.S };
  ctl(p, { l: 'Text in', t: 'select', p: 'anim.inA', opts: Object.fromEntries(Object.entries(IN_ANIMS).map(([k, v]) => [k, v.name])) });
  ctl(p, { l: 'Text out', t: 'select', p: 'anim.outA', opts: Object.fromEntries(Object.entries(OUT_ANIMS).map(([k, v]) => [k, v.name])) });
  ctl(p, { l: 'Animate by', t: 'seg', p: 'anim.unit', opts: { line: 'Line', word: 'Word', char: 'Letter' } });
  ctl(p, { l: 'In duration', p: 'anim.inDur', min: .05, max: 2.5, step: .05, u: ' s' }); ctl(p, { l: 'Out duration', p: 'anim.outDur', min: .05, max: 2, step: .05, u: ' s' });
  ctl(p, { l: 'Stagger', p: 'anim.stagger', min: 0, max: .4, step: .005, u: ' s' });
  ctl(p, { l: 'Easing', t: 'select', p: 'anim.ease', opts: EASE_NAMES });
  ctl(p, { l: 'Appear early', p: 'anim.lead', min: 0, max: 1.5, step: .05, u: ' s' }); ctl(p, { l: 'Stay after', p: 'anim.hold', min: 0, max: 2, step: .05, u: ' s' });
  ctl(p, { l: 'Sing highlight', t: 'select', p: 'anim.highlight', opts: HILITE_NAMES });
  ctl(p, { l: 'While shown', t: 'select', p: 'anim.idle', opts: IDLE_NAMES }); ctl(p, { l: 'Beat strength', p: 'anim.beatText', min: 0, max: 1, step: .05 });
  ctl(p, { l: 'Glow', p: 'anim.glow', min: 0, max: 1, step: .05 });
  sec(p, 'Text style');
  ctl(p, { l: 'Font', t: 'select', p: 'text.font', opts: Object.fromEntries([...FONTS, ...app.fonts].map(f => [f, f])), after: ensureFonts });
  p.append(el('div', { class: 'row two' }, el('label', null, 'Own font file'), el('button', { onclick: () => pickFile('.ttf,.otf,.woff,.woff2', addFont) }, 'Upload .ttf / .otf / .woff2')));
  ctl(p, { l: 'Size', p: 'text.size', min: 30, max: 220, u: ' px' }); ctl(p, { l: 'Weight', t: 'select', p: 'text.weight', opts: { 300: 'Light', 400: 'Regular', 500: 'Medium', 700: 'Bold' }, after: ensureFonts });
  ctl(p, { l: 'Italic', t: 'check', p: 'text.italic', after: ensureFonts }); ctl(p, { l: 'UPPERCASE', t: 'check', p: 'text.upper' });
  ctl(p, { l: 'Colour', t: 'color', p: 'text.color' }); ctl(p, { l: 'Accent / glow', t: 'color', p: 'text.accent' });
  ctl(p, { l: 'Gradient fill', t: 'check', p: 'text.gradient' }); ctl(p, { l: 'Gradient end', t: 'color', p: 'text.color2' });
  ctl(p, { l: 'Height', p: 'text.y', min: .1, max: .95, step: .005, fmt: v => Math.round(v * 100) + '%' }); ctl(p, { l: 'Shift', p: 'text.x', min: -600, max: 600, u: ' px' });
  ctl(p, { l: 'Max width', p: 'text.maxW', min: .3, max: .98, step: .01, fmt: v => Math.round(v * 100) + '%' }); ctl(p, { l: 'Line height', p: 'text.lineH', min: .9, max: 2, step: .01 });
  ctl(p, { l: 'Letter spacing', p: 'text.letter', min: -.05, max: .5, step: .005, u: ' em' }); ctl(p, { l: 'Alignment', t: 'seg', p: 'text.align', opts: { left: 'Left', center: 'Centre', right: 'Right' } });
  ctl(p, { l: 'Drop shadow', t: 'check', p: 'text.shadow' }); ctl(p, { l: 'Outline', p: 'text.stroke', min: 0, max: 14, step: .5, u: ' px' }); ctl(p, { l: 'Outline colour', t: 'color', p: 'text.strokeColor' });
  ctl(p, { l: 'Text plate', p: 'text.plate', min: 0, max: .9, step: .02 }); ctl(p, { l: 'Plate colour', t: 'color', p: 'text.plateColor' });
  if (app.tab === 'look') buildLookGallery(); updGalleryActive();
}
function buildLookGallery() {
  const g = $('looks'); if (!g || g.dataset.built) return; g.dataset.built = 1; galleryItems = [];
  LOOKS.forEach(l => {
    const cv = el('canvas', { width: 320, height: 180 }), b = el('button', { class: 'look', onclick: () => applyLook(l) }, cv, el('span', null, el('b', null, l.name), el('i', null, l.d))); b.dataset.id = l.id; g.append(b);
    galleryItems.push({ look: l, cv, ctx: cv.getContext('2d'), line: { text: '', start: 1.0, end: 2.9 }, btn: b });
  });
}
function updGalleryActive() { document.querySelectorAll('.look').forEach(b => { const sl = lookTarget(); const cur = sl && sl.ov ? sl.ov._look : P.S.look; b.classList.toggle('on', b.dataset.id === cur); }); }
let galleryClock = 0; const gr = new Renderer();
function drawGallery(now) {
  if (app.tab !== 'look' || !galleryItems.length || now - galleryClock < 45) return; galleryClock = now;
  const tt = (now / 1000) % 4.2, sample = (P.lines.find(l => l.text) || { text: 'जो रह गया' }).text.split(/\s+/).slice(0, 4).join(' ');
  for (const it of galleryItems) {
    const S = Object.assign({}, P.S, { text: Object.assign({}, P.S.text, { y: .5, size: 150, maxW: .92, plate: 0 }), anim: Object.assign({}, P.S.anim, it.look.p) });
    const line = it.line; line.text = sample; gr.W = 1920; gr.H = 1080; gr.s = 1; gr.S = S; const win = { a: .25, b: 3.7, line, A: Object.assign({}, S.anim) };
    const c = it.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0a0710'; c.fillRect(0, 0, 320, 180); const g = c.createRadialGradient(160, 90, 10, 160, 90, 200); g.addColorStop(0, '#2a1a22'); g.addColorStop(1, '#07050a'); c.fillStyle = g; c.fillRect(0, 0, 320, 180);
    c.save(); c.scale(320 / 1920, 320 / 1920); try { gr.drawLyric(c, win, tt, .4 + .3 * Math.sin(tt * 6)); } catch (e) { } c.restore();
  }
}
function pickFile(accept, cb, multiple) { const f = $('f-any'); f.accept = accept; f.multiple = !!multiple; f.onchange = () => { [...f.files].forEach(x => cb(x)); f.value = ''; }; f.click(); }
async function addFont(file) {
  const name = 'Custom ' + file.name.replace(/\.[^.]+$/, '').slice(0, 20); const ff = new FontFace(name, await file.arrayBuffer()); await ff.load(); document.fonts.add(ff);
  app.fonts.push(name); P.S.text.font = name; buildLookPane(); toast('Font loaded: ' + name); changed(); dirty = true;
}

/* ---- SCENE */
function buildScenePane() {
  const p = panes.scene; p.innerHTML = '';
  sec(p, 'Background motion');
  ctl(p, { l: 'Camera move', t: 'select', p: 'art.motion', opts: ART_MOTIONS }); ctl(p, { l: 'Move amount', p: 'art.amount', min: 0, max: .3, step: .005 });
  ctl(p, { l: 'Beat zoom', p: 'art.beat', min: 0, max: 1.5, step: .05 }); ctl(p, { l: 'Darken', p: 'art.dim', min: 0, max: .8, step: .01 });
  ctl(p, { l: 'Vignette', p: 'art.vignette', min: 0, max: 1, step: .01 }); ctl(p, { l: 'Reading band', p: 'art.band', min: 0, max: .9, step: .01 }); ctl(p, { l: 'Film grain', p: 'art.grain', min: 0, max: .3, step: .005 });
  sec(p, 'Colour grade (backgrounds)');
  ctl(p, { l: 'Saturation', p: 'art.sat', min: 0, max: 2, step: .01 }); ctl(p, { l: 'Contrast', p: 'art.contrast', min: .5, max: 1.6, step: .01 }); ctl(p, { l: 'Brightness', p: 'art.bright', min: .5, max: 1.5, step: .01 }); ctl(p, { l: 'Hue shift', p: 'art.hue', min: -180, max: 180, step: 1, u: '°' });
  p.append(el('div', { class: 'row two' }, el('label'), el('button', { onclick: () => { Object.assign(P.S.art, { sat: 1, contrast: 1, bright: 1, hue: 0 }); changed(); updaters.forEach(u => u()); } }, 'Reset grade')));
  sec(p, 'Particles');
  ctl(p, { l: 'Effect', t: 'select', p: 'art.particles', opts: PARTICLES }); ctl(p, { l: 'Amount', p: 'art.pAmount', min: .1, max: 3, step: .05 });
  ctl(p, { l: '+ Second effect', t: 'select', p: 'art.particles2', opts: PARTICLES }); ctl(p, { l: 'Amount', p: 'art.pAmount2', min: .1, max: 3, step: .05 });
  ctl(p, { l: 'Speed', p: 'art.pSpeed', min: .2, max: 3, step: .05, fmt: v => '×' + v.toFixed(2) }); ctl(p, { l: 'Size', p: 'art.pSize', min: .4, max: 2.5, step: .05, fmt: v => '×' + v.toFixed(2) });
  ctl(p, { l: 'Opacity', p: 'art.pAlpha', min: .1, max: 1, step: .05 }); ctl(p, { l: 'React to the beat', p: 'art.pBeat', min: 0, max: 1.5, step: .05 });
  note(p, 'Mix two effects — for example <b>Cherry blossom + Sparkles</b> or <b>Fireworks + Sky lanterns</b>. Speed, size, opacity and beat reaction apply to both.');
  sec(p, 'Opening — thumbnail → art');
  ctl(p, { l: 'Thumbnail hold', p: 'intro.hold', min: 0, max: 20, step: .1, u: ' s' }); ctl(p, { l: 'Transition', t: 'select', p: 'intro.trans', opts: TRANSITIONS }); ctl(p, { l: 'Transition time', p: 'intro.transDur', min: .3, max: 4, step: .05, u: ' s' });
  ctl(p, { l: 'Dim for titles', p: 'intro.dim', min: 0, max: .9, step: .02 }); ctl(p, { l: 'Titles appear', p: 'intro.titleIn', min: 0, max: 10, step: .1, u: ' s' });
  ctl(p, { l: 'Title font', t: 'select', p: 'intro.titleFont', opts: Object.fromEntries(FONTS.map(f => [f, f])), after: ensureFonts });
  ctl(p, { l: 'Intro titles', t: 'area', p: 'intro.titles', ph: '~ ORVETH PRESENTS\n# JO REH GAYA\nजो रह गया', after: ensureFonts });
  note(p, 'Title lines: start with <b># </b> for big, <b>~ </b> for small spaced caps, otherwise medium.');
  sec(p, 'Ending — art → thumbnail');
  ctl(p, { l: 'Ending length', p: 'outro.dur', min: 0, max: 40, step: .5, u: ' s' }); ctl(p, { l: 'Transition', t: 'select', p: 'outro.trans', opts: TRANSITIONS }); ctl(p, { l: 'Transition time', p: 'outro.transDur', min: .3, max: 5, step: .05, u: ' s' });
  ctl(p, { l: 'Dim for titles', p: 'outro.dim', min: 0, max: .9, step: .02 });
  ctl(p, { l: 'Ending titles', t: 'area', p: 'outro.titles', ph: '# JO REH GAYA\n~ A SONG BY ORVETH', after: ensureFonts });
  sec(p, 'Fades'); ctl(p, { l: 'Fade in', p: 'fade.in', min: 0, max: 4, step: .1, u: ' s' }); ctl(p, { l: 'Fade to black', p: 'fade.out', min: 0, max: 8, step: .1, u: ' s' });
}
function eqControls(p, O, keep) {
  const pct = v => Math.round(v * 100) + '%', E = { obj: () => P.S.eq };
  sec(p, 'Equalizer'); ctl(p, { ...E, l: 'Show', t: 'check', p: 'on', after: () => { buildItemsPane(); } }); ctl(p, { ...E, l: 'Style', t: 'select', p: 'style', opts: EQ_STYLES });
  ctl(p, { ...E, l: 'Colour top', t: 'color', p: 'color' }); ctl(p, { ...E, l: 'Colour bottom', t: 'color', p: 'color2' });
  ctl(p, { ...E, l: 'Glow', p: 'glow', min: 0, max: 1.5, step: .05 }); ctl(p, { ...E, l: 'Opacity', p: 'opacity', min: .1, max: 1, step: .05 }); ctl(p, { ...E, l: 'Sensitivity', p: 'gain', min: .4, max: 2.5, step: .05 });
  ctl(p, { ...E, l: 'Bars', p: 'bars', min: 8, max: 64, step: 1 }); ctl(p, { ...E, l: 'Bass in the middle', t: 'check', p: 'mirrorX' }); ctl(p, { ...E, l: 'Flip upside-down', t: 'check', p: 'flipY' });
  sec(p, 'Placement — or just drag it in the preview');
  ctl(p, { ...E, l: 'Left ↔ right', p: 'x', min: -.1, max: 1.1, step: .005, fmt: pct }); ctl(p, { ...E, l: 'Up ↕ down', p: 'y', min: -.1, max: 1.1, step: .005, fmt: pct });
  ctl(p, { ...E, l: 'Width', p: 'w', min: .05, max: 1.2, step: .01, fmt: pct }); ctl(p, { ...E, l: 'Height', p: 'h', min: .02, max: .6, step: .005, fmt: pct }); ctl(p, { ...E, l: 'Rotate', p: 'rot', min: -180, max: 180, step: 1, u: '°' });
  ctl(p, { ...E, l: 'Layer', t: 'seg', p: 'z', opts: { back: 'Behind lyrics', front: 'In front' } });
  p.append(el('div', { class: 'chips' }, ...[['Bottom', .5, .93], ['Centre', .5, .5], ['Top', .5, .08], ['Left', .14, .5], ['Right', .86, .5]].map(([n, x, y]) => el('button', { onclick: () => { Object.assign(P.S.eq, { x, y }); changed(); updaters.forEach(u => u()); } }, n))));
  sec(p, 'Timing'); ctl(p, { ...E, l: 'Starts at', t: 'num', p: 'from', step: .5, min: 0 }); ctl(p, { ...E, l: 'Ends at (0 = end)', t: 'num', p: 'to', step: .5, min: 0 });
  note(p, 'The spectrum is computed once (FFT in JavaScript, about a second for a full song) and reused for preview and export.');
  if (keep != null) p.scrollTop = keep;
}
function buildEqPane() { const p = panes.eq; p.innerHTML = ''; eqControls(p, null, null); }

/* ---- EXPORT */
const RES = { '1280x720': '1280 × 720 (HD)', '1920x1080': '1920 × 1080 (Full HD)', '2560x1440': '2560 × 1440 (2K)', '3840x2160': '3840 × 2160 (4K)' };
const ex = { res: '1920x1080', fps: 30, mbps: 10, cancel: false, url: null };
function buildExportPane() {
  const p = panes.export; p.innerHTML = '';
  sec(p, 'Before you export'); preflightUI(p);
  sec(p, 'MP4 export — rendered in your browser');
  const O = { obj: () => ex };
  ctl(p, { ...O, l: 'Resolution', t: 'select', p: 'res', opts: RES, after: v => { ex.mbps = { '1280x720': 6, '1920x1080': 10, '2560x1440': 16, '3840x2160': 30 }[v]; updEx(); } });
  ctl(p, { ...O, l: 'Frame rate', t: 'seg', p: 'fps', opts: { 24: '24', 30: '30', 60: '60' }, set: (o, v) => { o.fps = +v; } , after: updEx });
  ctl(p, { ...O, l: 'Bitrate', p: 'mbps', min: 2, max: 40, step: 1, u: ' Mbps', after: updEx });
  p.append(el('div', { class: 'note', id: 'exinfo' }));
  p.append(el('div', { class: 'chips' }, el('button', { class: 'pri', id: 'b-ex', onclick: startExport }, '▶ Render MP4'), el('button', { id: 'b-excancel', onclick: () => { ex.cancel = true; }, disabled: true }, 'Cancel')));
  p.append(el('div', { class: 'prog' }, el('i', { id: 'exbar' })), el('div', { class: 'note', id: 'exstat' }));
  p.append(el('div', { id: 'exres' }));
  note(p, 'Keep this tab in the foreground while rendering. Frames are drawn offline (not real-time), so a 3-minute song usually renders in a few minutes, mostly limited by the video encoder.');
  updEx();
}
function updEx() { const i = $('exinfo'); if (!i) return; const [w, h] = ex.res.split('x').map(Number); const mb = ex.mbps * P.dur / 8 + 192e3 * P.dur / 8e6; i.innerHTML = `${w}×${h} @ ${ex.fps} fps · ${fmt(P.dur)} · ${Math.round(P.dur * ex.fps)} frames · about <b>${mb.toFixed(0)} MB</b>. ${typeof VideoEncoder === 'undefined' ? '<span class="warn">This browser lacks WebCodecs — use desktop Chrome or Edge.</span>' : ''}`; }
async function startExport() {
  if (app.exporting) return; if (!P.backs.some(b => b.img) && !P.thumb) return toast('Add at least the main art or the thumbnail.');
  { const pf = preflight(), er = pf.filter(r => r.level === 'error'); if (app.pfRefresh) app.pfRefresh(); if (er.length) { showTab('export'); return toast('Fix first: ' + er[0].text, 6000); } const w = pf.filter(r => r.level === 'warn'); if (w.length) toast('Heads-up: ' + w[0].text + (w.length > 1 ? ` (+${w.length - 1} more in “Check project”)` : ''), 6000); }
  pause(); await ensureFonts(); ex.cancel = false; app.exporting = true; $('b-ex').disabled = true; $('b-excancel').disabled = false; $('exres').innerHTML = '';
  const [W, H] = ex.res.split('x').map(Number);
  try {
    const res = await exportMP4({ P, W, H, fps: ex.fps, mbps: ex.mbps, audio: app.audio, onStatus: s => { $('exstat').textContent = s; },
      onProgress: (i, n, ms) => { $('exbar').style.width = (i / n * 100).toFixed(1) + '%'; const fps = i / (ms / 1000), eta = (n - i) / Math.max(.1, fps); $('exstat').textContent = `Frame ${i}/${n} · ${fps.toFixed(0)} fps · about ${fmt(eta).replace(/\.\d+/, '')} left`; }, isCancelled: () => ex.cancel });
    if (ex.url) URL.revokeObjectURL(ex.url); ex.url = URL.createObjectURL(res.blob);
    const name = (app.names.audio ? app.names.audio.replace(/\.[^.]+$/, '') : 'lyric_video').replace(/[^\p{L}\p{N} ._-]/gu, '') + '_lyric_video.mp4';
    $('exstat').textContent = `Done in ${(res.ms / 1000).toFixed(0)} s · ${(res.blob.size / 1e6).toFixed(1)} MB · ${res.codec} + ${res.audio}`;
    const v = el('video', { src: ex.url, controls: '', style: 'width:100%;border-radius:8px;margin-top:8px;background:#000' });
    $('exres').append(el('button', { class: 'pri', onclick: () => saveFile(name, res.blob) }, '⬇ Save ' + name), v);
    saveFile(name, res.blob);
  } catch (e) { console.error(e); $('exstat').textContent = e.message === 'cancelled' ? 'Cancelled.' : 'Export failed: ' + (e.message || e); if (e.message !== 'cancelled') toast('Export failed: ' + e.message, 7000); }
  app.exporting = false; $('b-ex').disabled = false; $('b-excancel').disabled = true;
}
$('b-export-go').onclick = () => showTab('export');

