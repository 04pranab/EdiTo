/* =====================================================================
 *  ITEMS — backgrounds, overlays, cutouts, text boxes: model helpers, left "Items" panel, right "Inspector"
 * ===================================================================== */
const BLENDS = { 'source-over': 'Normal', screen: 'Screen (light)', lighter: 'Add (glow)', multiply: 'Multiply (darken)', overlay: 'Overlay', 'soft-light': 'Soft light' };
const OV_MOTIONS = { none: 'Still', drift: 'Slow drift', flicker: 'Flicker (film)', pulse: 'Pulse with the beat' };
const KIND_NAME = { back: 'Background', cutout: 'Paper cutout', overlay: 'Overlay', text: 'Text box', eq: 'Equalizer' };
const KIND_COL = { back: '#4f6fa8', cutout: '#b8642f', overlay: '#8a5fc2', text: '#3f9a7a', eq: '#b89a2e' };
const eqItem = () => { const E = P.S.eq; E.id = 'eq'; E.name = 'Equalizer'; E.hidden = !E.on; return E; };
const allItems = () => [...P.backs.map(o => ['back', o]), ...P.layers.map(o => [o.kind === 'overlay' ? 'overlay' : 'cutout', o]), ...P.texts.map(o => ['text', o]), ['eq', eqItem()]];
const toggleHide = o => { if (o === P.S.eq) o.on = !o.on; else o.hidden = !o.hidden; changed({ noDur: true }); };
const kindIcon = (k, o) => k === 'eq' ? '≋' : k === 'back' ? '▦' : k === 'cutout' ? '✂' : k === 'text' ? 'T' : (o && o.cover ? '✨' : '◧');
const selItem = () => { for (const [k, o] of allItems()) if (o.id === app.selLayer) return [k, o]; return [null, null]; };
const selLayer = () => selItem()[1];
const arrOf = k => k === 'back' ? P.backs : k === 'text' ? P.texts : k === 'eq' ? [] : P.layers;
const baseName = f => f.name.replace(/\.[^.]+$/, '').slice(0, 24);
const QUICK = {
  'Classic paper cut': { border: 1.4, borderColor: '#ffffff', rough: .6, shadow: .65, boil: true, boilFps: 8, motion: 'sway', inA: 'pop' },
  'Scrapbook': { border: 2.6, borderColor: '#fff6e0', rough: 1, shadow: .8, boil: true, boilFps: 6, motion: 'stop', inA: 'cut', outA: 'cut' },
  'Clean sticker': { border: 1.8, borderColor: '#ffffff', rough: 0, shadow: .5, boil: false, motion: 'bob', inA: 'pop' },
  'Puppet on strings': { border: 1.0, borderColor: '#ffffff', rough: .4, shadow: .7, boil: true, boilFps: 10, motion: 'puppet', bend: .35, pivot: 'top', inA: 'drop' },
  'Dancer': { border: 1.2, borderColor: '#ffffff', rough: .5, shadow: .6, boil: true, boilFps: 8, motion: 'dance', pivot: 'bottom', inA: 'unfold' },
  'Silhouette': { border: 0, rough: 0, shadow: .9, boil: false, motion: 'breathe', inA: 'fade' }
};
const OVERLAY_PRESETS = { leak: 'Light leak', glow: 'Warm glow', dust: 'Film dust', letterbox: 'Cinema bars' };

/* ---- selection */
function selectItem(id, noTab) { app.selLayer = id; app.selLine = -1; dirty = true; buildItemsPane(); buildInspector(); if (!noTab) showTab('inspector'); }
function selectLine(i, noTab) { app.selLine = i; app.selLayer = null; dirty = true; buildItemsPane(); buildInspector(); if (!noTab) showTab('inspector'); }
function deselect() { app.selLayer = null; app.selLine = -1; dirty = true; buildItemsPane(); buildInspector(); }

/* ---- procedural overlays (no image needed) */
function makeOverlayCanvas(kind) {
  const W = 1280, H = 720, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  if (kind !== 'letterbox') { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  const blob = (cx, cy, r, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  if (kind === 'leak') { blob(W * .05, H * .15, 520, 'rgba(255,140,60,.9)'); blob(W * .95, H * .9, 460, 'rgba(255,70,120,.75)'); blob(W * .55, -60, 380, 'rgba(255,210,120,.55)'); }
  else if (kind === 'glow') { const g = x.createLinearGradient(0, H, 0, H * .25); g.addColorStop(0, 'rgba(255,170,90,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  else if (kind === 'dust') { const r = mulberry32(77); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${.15 + r() * .6})`; x.beginPath(); x.arc(r() * W, r() * H, .6 + r() * r() * 2.6, 0, TAU); x.fill(); } for (let i = 0; i < 6; i++) { x.strokeStyle = `rgba(255,255,255,${.12 + r() * .25})`; x.lineWidth = 1; const px = r() * W; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (r() - .5) * 30, H); x.stroke(); } }
  else if (kind === 'letterbox') { x.fillStyle = '#000'; x.fillRect(0, 0, W, H * .115); x.fillRect(0, H * .885, W, H * .115); }
  return c;
}

/* ---- adding things */
const keepMedia = (o, f) => { if (o.img) imgStore.set(o.id, o.img); if (f && f.name !== undefined) mstore.put(o.id, f); };
async function addBack(f, attachTo) {
  const img = await loadImg(f, 3000);
  if (attachTo) { attachTo.img = img; keepMedia(attachTo, f); }
  else {
    const b = newBack(img, baseName(f)); if (P.backs.length) { const last = P.backs[P.backs.length - 1]; b.from = +(Math.min(P.dur - 3, Math.max(0, (last.from || 0) + Math.max(10, P.dur / (P.backs.length + 1))))).toFixed(1); }
    P.backs.push(b); keepMedia(b, f); app.selLayer = b.id; app.selLine = -1; app.names.art = f.name;
  }
  changed(); buildItemsPane(); buildInspector(); syncMedia();
}
async function addCutout(f, attachTo, at) {
  const img = await loadImg(f, 1600);
  if (attachTo) { attachTo.img = img; attachTo._bk = null; keepMedia(attachTo, f); }
  else { const L = newLayer(img, baseName(f)); L.x = at ? at.x : .5 + (P.layers.length % 3 - 1) * .22; if (at) L.y = at.y; P.layers.push(L); keepMedia(L, f); app.selLayer = L.id; app.selLine = -1; }
  changed(); buildItemsPane(); buildInspector();
}
function overlayDefaults(L) { return Object.assign(L, { kind: 'overlay', z: 'front', scene: 'both', border: 0, shadow: 0, boil: false, motion: 'none', inA: 'fade', outA: 'fade', inDur: .8, outDur: .8, h: .5, y: .5 }); }
async function addOverlayImage(f, attachTo, at) {
  const img = await loadImg(f, 2400);
  if (attachTo) { attachTo.img = img; attachTo._bk = null; keepMedia(attachTo, f); }
  else { const L = overlayDefaults(newLayer(img, baseName(f))); L.cover = false; L.blend = 'source-over'; L.x = at ? at.x : .5; if (at) L.y = at.y; P.layers.push(L); keepMedia(L, f); app.selLayer = L.id; app.selLine = -1; }
  changed(); buildItemsPane(); buildInspector();
}
function addOverlayFx(kind) {
  const L = overlayDefaults(newLayer(makeOverlayCanvas(kind), OVERLAY_PRESETS[kind])); Object.assign(L, { preset: kind, cover: true, blend: kind === 'letterbox' ? 'source-over' : 'screen', motion: kind === 'dust' ? 'flicker' : kind === 'letterbox' ? 'none' : 'drift', opacity: kind === 'letterbox' ? 1 : kind === 'dust' ? .55 : .5, beat: .3 });
  P.layers.push(L); keepMedia(L); app.selLayer = L.id; app.selLine = -1; changed(); buildItemsPane(); buildInspector(); showTab('inspector');
}
function addText(at) {
  const T = newText('Text ' + (P.texts.length + 1)); T.y = at ? at.y : .12 + (P.texts.length % 4) * .1; if (at) T.x = at.x; P.texts.push(T); app.selLayer = T.id; app.selLine = -1;
  changed(); ensureFonts(); buildItemsPane(); buildInspector(); showTab('inspector');
}
function dupItem(k, o) {
  if (k === 'eq') return toast('There is one equalizer — move it, resize it, or turn it off.');
  let c;
  if (k === 'back') { c = newBack(o.img, o.name + ' copy'); Object.assign(c, pick(o, BACK_KEYS), { id: c.id, name: o.name + ' copy' }); c.from = (o.from || 0) + 5; }
  else if (k === 'text') { c = newText(o.name + ' copy'); Object.assign(c, pick(o, TEXT_KEYS), { id: c.id, name: o.name + ' copy' }); c.x = Math.min(.95, o.x + .04); c.y = Math.min(.95, o.y + .06); }
  else { c = newLayer(o.img, o.name + ' copy'); Object.assign(c, pick(o, LAYER_KEYS), { id: c.id, name: o.name + ' copy', seed: Math.random() }); c.x = Math.min(.95, o.x + .06); c.y = Math.min(.95, o.y + .04); }
  c.img = o.img; if (c.img) imgStore.set(c.id, c.img); arrOf(k).push(c); app.selLayer = c.id; changed(); buildItemsPane(); buildInspector(); return c;
}
function deleteItem(id) {
  if (id === 'eq') { P.S.eq.on = false; if (app.selLayer === 'eq') app.selLayer = null; changed(); buildItemsPane(); buildInspector(); return toast('Equalizer hidden. Turn it on again from the Audio FX tab or its eye icon.'); }
  for (const [k, o] of allItems()) if (o.id === id) { const a = arrOf(k); a.splice(a.indexOf(o), 1); break; }
  if (app.selLayer === id) app.selLayer = null; changed(); buildItemsPane(); buildInspector();
}
function splitItem() {
  const [k, o] = selItem(); if (!o) return toast('Select a clip on the timeline first.'); if (k === 'eq') return toast('Use “Starts at / Ends at” to time the equalizer.');
  const t = getT(), end = o.to > 0 ? o.to : P.dur; if (t <= (o.from || 0) + .1 || t >= end - .1) return toast('Move the playhead inside the clip to split it.');
  const c = dupItem(k, o); c.name = o.name + ' (2)'; c.x = o.x; c.y = o.y; c.from = +t.toFixed(2); c.to = o.to; o.to = +t.toFixed(2); changed(); buildItemsPane(); buildInspector();
}
function moveInList(k, o, d) { if (k === 'eq') return; const a = arrOf(k), i = a.indexOf(o), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; changed(); buildItemsPane(); }

/* ---- LEFT: items panel */
function buildItemsPane() {
  const p = panes.items; if (!p) return; const keep = p.scrollTop; p.innerHTML = '';
  sec(p, 'Add to the scene');
  p.append(el('div', { class: 'addgrid' },
    el('button', { onclick: () => pickFile('image/*', f => addBack(f), true), title: 'Wallpaper / illustration behind everything. Add several — they cross-fade.' }, el('i', null, '▦'), 'Background'),
    el('button', { onclick: () => pickFile('image/png,image/webp,image/*', f => addCutout(f), true), title: 'Transparent PNG of a person / puppet with a paper-cut border' }, el('i', null, '✂'), 'Cutout'),
    el('button', { onclick: () => pickFile('image/*', f => addOverlayImage(f), true), title: 'Any picture you can place anywhere: logo, frame, sticker, texture' }, el('i', null, '◧'), 'Overlay image'),
    el('button', { onclick: () => addText(), title: 'Free text with its own font and animation' }, el('i', null, 'T'), 'Text box')));
  p.append(el('div', { class: 'note', style: 'margin-bottom:4px' }, 'Light effects (no image needed):'));
  p.append(el('div', { class: 'chips' }, ...Object.keys(OVERLAY_PRESETS).map(k => el('button', { onclick: () => addOverlayFx(k) }, OVERLAY_PRESETS[k]))));
  note(p, '<b>Tip:</b> drag an image file straight onto the preview — it lands exactly where you drop it.');
  sec(p, 'Items on the timeline');
  const list = el('div', { class: 'layerlist' }); p.append(list);
  const all = allItems().slice().reverse();
  if (!all.length) list.append(el('div', { class: 'note' }, 'Nothing yet — add something above.'));
  all.forEach(([k, o]) => {
    const missing = k !== 'text' && k !== 'eq' && !o.img;
    list.append(el('div', { class: 'lyr' + (o.id === app.selLayer ? ' on' : ''), onclick: () => selectItem(o.id) },
      el('i', { style: `color:${KIND_COL[k]}` }, kindIcon(k, o)), el('span', { title: KIND_NAME[k] }, (missing ? '⚠ ' : '') + o.name),
      el('button', { title: 'show / hide', onclick: e => { e.stopPropagation(); toggleHide(o); buildItemsPane(); } }, o.hidden ? '🙈' : '👁'),
      el('button', { title: 'bring forward (draw later = on top)', onclick: e => { e.stopPropagation(); moveInList(k, o, 1); } }, '↑'),
      el('button', { title: 'send backward', onclick: e => { e.stopPropagation(); moveInList(k, o, -1); } }, '↓'),
      el('button', { title: 'delete', onclick: e => { e.stopPropagation(); deleteItem(o.id); } }, '✕')));
  });
  sec(p, 'Automatic');
  const col = el('div', { style: 'display:flex;flex-direction:column;gap:6px' });
  col.append(el('button', { class: 'magic', onclick: autoProduce, title: 'Times lyrics (if untimed), cuts backgrounds at song sections, matches colours, sets an intro title' }, '✨ Auto-produce everything'),
    el('button', { onclick: autoBuild, title: 'Estimate lyric timing from the audio (correct it with Tap-sync)' }, '⚡ Time lyrics from audio'),
    el('button', { onclick: autoBackgrounds, title: 'Spread backgrounds over the song, cutting at detected sections' }, '✂ Cut backgrounds at song sections'),
    el('button', { onclick: () => applyPalette(), title: 'Text, glow and equalizer colours from the artwork' }, '🎨 Match colours to artwork'),
    el('button', { onclick: suggestVibeApply, title: 'Picks a mood (colour grade, particles, look, equalizer) from the artwork colours' }, '🎭 Suggest a vibe from artwork'));
  const lay = el('select', { title: 'Give lyric lines different positions automatically', onchange: () => { if (lay.value) autoLayoutLyrics(lay.value); lay.value = ''; } }, el('option', { value: '' }, '↔ Auto-place lyrics…'), ...Object.entries(LAYOUT_MODES).map(([k, v]) => el('option', { value: k }, v)));
  col.append(lay);
  p.append(col);
  const vd = el('details', { class: 'fold' }); vd.open = !!app.vibesOpen; vd.append(el('summary', null, `Vibes — one-click mood (${VIBES.length})`));
  vd.ontoggle = () => { app.vibesOpen = vd.open; };
  const vg = el('div', { class: 'vibes' }); VIBES.forEach(v => vg.append(el('button', { class: 'vibe', onclick: () => applyVibe(v), title: v.d }, el('b', null, v.name), el('small', null, v.d)))); vd.append(vg); p.append(vd);
  p.scrollTop = keep;
}

/* ---- RIGHT: inspector for the selected item / lyric line */
function buildInspector() {
  const p = panes.inspector; if (!p) return;
  if (app.inspMark == null || app.inspMark > updaters.length) app.inspMark = updaters.length; updaters.length = app.inspMark;
  const keep = p.scrollTop; p.innerHTML = '';
  if (app.selLine >= 0 && P.lines[app.selLine]) return buildLineInspector(p, keep);
  const [kind, L] = selItem();
  if (!L) { sec(p, 'Inspector'); note(p, 'Select something to edit it: <b>click a clip on the timeline</b>, click an item in the preview, or pick it in the Items list on the left.'); note(p, 'Nothing selected? Use the tabs above for project-wide settings: <b>Looks</b> for lyric style, <b>Scene</b> for camera, particles and colour grade, <b>Audio FX</b> for the equalizer.'); return; }
  const O = { obj: selLayer }, pct = v => Math.round(v * 100) + '%';
  p.append(el('div', { class: 'chips', style: 'margin-bottom:6px' },
    el('span', { style: `align-self:center;color:${KIND_COL[kind]};font-weight:600` }, `${kindIcon(kind, L)} ${KIND_NAME[kind]}`),
    el('button', { onclick: () => dupItem(kind, L), title: 'Ctrl+D' }, '⧉ Duplicate'), el('button', { onclick: splitItem, title: 'S' }, '✂ Split'), el('button', { onclick: () => deleteItem(L.id), title: 'Del' }, '🗑 Delete')));
  if (kind !== 'text' && kind !== 'eq' && !L.img) p.append(el('div', { class: 'row two' }, el('label', { class: 'warn' }, 'Image missing'), el('button', { onclick: () => pickFile('image/*', f => kind === 'back' ? addBack(f, L) : kind === 'overlay' ? addOverlayImage(f, L) : addCutout(f, L)) }, 'Re-attach image')));
  const timing = (withOut = true) => { ctl(p, { ...O, l: 'Starts at', t: 'num', p: 'from', step: .5, min: 0, after: () => dirty = true }); ctl(p, { ...O, l: 'Ends at (0 = end)', t: 'num', p: 'to', step: .5, min: 0 }); };
  if (kind === 'eq') { eqControls(p, O, keep); return; }
  if (kind === 'back') {
    sec(p, 'Background'); ctl(p, { ...O, l: 'Name', t: 'text', p: 'name' }); timing();
    ctl(p, { ...O, l: 'Transition in', t: 'select', p: 'trans', opts: BACK_TRANS }); ctl(p, { ...O, l: 'Transition time', p: 'fade', min: .05, max: 6, step: .05, u: ' s' }); ctl(p, { ...O, l: 'Extra zoom', p: 'zoom', min: 1, max: 1.6, step: .01 });
    note(p, 'The first background shows from the start; later ones come in on top at “Starts at”. <b>Cut backgrounds at song sections</b> (left panel) places them for you. Colour grade, camera move and particles are in the <b>Scene</b> tab.');
    p.scrollTop = keep; return;
  }
  if (kind === 'text') {
    sec(p, 'Text'); ctl(p, { ...O, l: 'Name', t: 'text', p: 'name' }); ctl(p, { ...O, l: 'Words', t: 'area', p: 'text', ph: 'Type here — a new line makes a new row' });
    sec(p, 'Look — one click');
    const ch = el('div', { class: 'chips' }); LOOKS.forEach(lk => ch.append(el('button', { onclick: () => { Object.assign(selLayer(), pick(lk.p, LOOK_KEYS)); changed(); buildInspector(); }, title: lk.d }, lk.name))); p.append(ch);
    sec(p, 'Font & colour');
    ctl(p, { ...O, l: 'Font', t: 'select', p: 'font', opts: Object.fromEntries([...FONTS, ...app.fonts].map(f => [f, f])), after: ensureFonts });
    p.append(el('div', { class: 'row two' }, el('label', null, 'Own font file'), el('button', { onclick: () => pickFile('.ttf,.otf,.woff,.woff2', async f => { await addFont(f); buildInspector(); }) }, 'Upload .ttf / .otf / .woff2')));
    ctl(p, { ...O, l: 'Size', p: 'size', min: 16, max: 320, u: ' px' }); ctl(p, { ...O, l: 'Weight', t: 'select', p: 'weight', opts: { 300: 'Light', 400: 'Regular', 500: 'Medium', 700: 'Bold', 900: 'Black' }, after: ensureFonts });
    ctl(p, { ...O, l: 'Italic', t: 'check', p: 'italic', after: ensureFonts }); ctl(p, { ...O, l: 'UPPERCASE', t: 'check', p: 'upper' });
    ctl(p, { ...O, l: 'Colour', t: 'color', p: 'color' }); ctl(p, { ...O, l: 'Accent / glow', t: 'color', p: 'accent' }); ctl(p, { ...O, l: 'Gradient fill', t: 'check', p: 'gradient' }); ctl(p, { ...O, l: 'Gradient end', t: 'color', p: 'color2' });
    ctl(p, { ...O, l: 'Alignment', t: 'seg', p: 'align', opts: { left: 'Left', center: 'Centre', right: 'Right' } }); ctl(p, { ...O, l: 'Max width', p: 'maxW', min: .1, max: 1, step: .01, fmt: pct });
    ctl(p, { ...O, l: 'Line height', p: 'lineH', min: .9, max: 2, step: .01 }); ctl(p, { ...O, l: 'Letter spacing', p: 'letter', min: -.05, max: .5, step: .005, u: ' em' });
    ctl(p, { ...O, l: 'Drop shadow', t: 'check', p: 'shadow' }); ctl(p, { ...O, l: 'Outline', p: 'stroke', min: 0, max: 14, step: .5, u: ' px' }); ctl(p, { ...O, l: 'Outline colour', t: 'color', p: 'strokeColor' });
    ctl(p, { ...O, l: 'Plate', p: 'plate', min: 0, max: .9, step: .02 }); ctl(p, { ...O, l: 'Plate colour', t: 'color', p: 'plateColor' });
    sec(p, 'Placement');
    ctl(p, { ...O, l: 'Left ↔ right', p: 'x', min: -.1, max: 1.1, step: .005, fmt: pct }); ctl(p, { ...O, l: 'Up ↕ down', p: 'y', min: -.1, max: 1.1, step: .005, fmt: pct });
    ctl(p, { ...O, l: 'Rotate', p: 'rot', min: -180, max: 180, step: 1, u: '°' }); ctl(p, { ...O, l: 'Opacity', p: 'opacity', min: 0, max: 1, step: .02 });
    ctl(p, { ...O, l: 'Layer', t: 'seg', p: 'z', opts: { back: 'Behind lyrics', front: 'In front' } });
    ctl(p, { ...O, l: 'Shown on', t: 'select', p: 'scene', opts: { art: 'Main art scene', thumb: 'Thumbnail scenes', both: 'Both' } });
    sec(p, 'Timing & animation'); timing();
    ctl(p, { ...O, l: 'Text in', t: 'select', p: 'inA', opts: Object.fromEntries(Object.entries(IN_ANIMS).map(([k, v]) => [k, v.name])) });
    ctl(p, { ...O, l: 'Text out', t: 'select', p: 'outA', opts: Object.fromEntries(Object.entries(OUT_ANIMS).map(([k, v]) => [k, v.name])) });
    ctl(p, { ...O, l: 'Animate by', t: 'seg', p: 'unit', opts: { line: 'Line', word: 'Word', char: 'Letter' } });
    ctl(p, { ...O, l: 'In duration', p: 'inDur', min: .05, max: 3, step: .05, u: ' s' }); ctl(p, { ...O, l: 'Out duration', p: 'outDur', min: .05, max: 3, step: .05, u: ' s' });
    ctl(p, { ...O, l: 'Stagger', p: 'stagger', min: 0, max: .4, step: .005, u: ' s' }); ctl(p, { ...O, l: 'Easing', t: 'select', p: 'ease', opts: EASE_NAMES });
    ctl(p, { ...O, l: 'Sweep highlight', t: 'select', p: 'highlight', opts: HILITE_NAMES }); ctl(p, { ...O, l: 'While shown', t: 'select', p: 'idle', opts: IDLE_NAMES }); ctl(p, { ...O, l: 'Glow', p: 'glow', min: 0, max: 1, step: .05 });
    p.scrollTop = keep; return;
  }
  const ov = kind === 'overlay';
  if (!ov) { sec(p, 'Quick paper-cut styles'); const ch = el('div', { class: 'chips' }); for (const k in QUICK) ch.append(el('button', { onclick: () => { Object.assign(selLayer(), QUICK[k]); selLayer()._bk = null; changed(); buildInspector(); } }, k)); p.append(ch); }
  sec(p, ov ? 'Overlay' : 'Placement'); ctl(p, { ...O, l: 'Name', t: 'text', p: 'name' });
  if (ov) ctl(p, { ...O, l: 'Fill whole frame', t: 'check', p: 'cover', after: buildInspector });
  ctl(p, { ...O, l: 'Blend', t: 'select', p: 'blend', opts: BLENDS });
  if (!ov || !L.cover) { ctl(p, { ...O, l: 'Left ↔ right', p: 'x', min: -.1, max: 1.1, step: .005, fmt: pct }); ctl(p, { ...O, l: 'Up ↕ down', p: 'y', min: -.1, max: 1.2, step: .005, fmt: pct }); ctl(p, { ...O, l: 'Size (height)', p: 'h', min: .05, max: 1.6, step: .005, fmt: pct }); ctl(p, { ...O, l: 'Rotate', p: 'rot', min: -180, max: 180, step: 1, u: '°' }); ctl(p, { ...O, l: 'Flip', t: 'check', p: 'flip' }); }
  ctl(p, { ...O, l: 'Opacity', p: 'opacity', min: 0, max: 1, step: .02 });
  ctl(p, { ...O, l: 'Layer', t: 'seg', p: 'z', opts: { back: 'Behind lyrics', front: 'In front' } });
  ctl(p, { ...O, l: 'Shown on', t: 'select', p: 'scene', opts: { art: 'Main art scene', thumb: 'Thumbnail scenes', both: 'Both' } });
  if (!ov) ctl(p, { ...O, l: 'Depth parallax', p: 'parallax', min: 0, max: 1.5, step: .05 });
  sec(p, 'Timing'); timing();
  ctl(p, { ...O, l: 'Entrance', t: 'select', p: 'inA', opts: ov ? { fade: 'Fade', none: 'None' } : LAYER_IN }); ctl(p, { ...O, l: 'Entrance time', p: 'inDur', min: .1, max: 3, step: .05, u: ' s' });
  ctl(p, { ...O, l: 'Exit', t: 'select', p: 'outA', opts: ov ? { fade: 'Fade', none: 'None' } : LAYER_OUT }); ctl(p, { ...O, l: 'Exit time', p: 'outDur', min: .1, max: 3, step: .05, u: ' s' });
  if (ov) { sec(p, 'Motion'); ctl(p, { ...O, l: 'Motion', t: 'select', p: 'motion', opts: OV_MOTIONS }); ctl(p, { ...O, l: 'Speed', p: 'mSpeed', min: .2, max: 3, step: .05 }); ctl(p, { ...O, l: 'Beat pump', p: 'beat', min: 0, max: 2, step: .05 }); p.scrollTop = keep; return; }
  sec(p, 'Puppet motion');
  ctl(p, { ...O, l: 'Motion', t: 'select', p: 'motion', opts: { ...LAYER_MOTIONS, flicker: 'Flicker', pulse: 'Pulse with the beat' } }); ctl(p, { ...O, l: 'Amount', p: 'mAmt', min: 0, max: 3, step: .05 }); ctl(p, { ...O, l: 'Speed', p: 'mSpeed', min: .2, max: 3, step: .05 });
  ctl(p, { ...O, l: 'Pivot', t: 'select', p: 'pivot', opts: PIVOTS }); ctl(p, { ...O, l: 'Body bend', p: 'bend', min: 0, max: 1, step: .02 }); ctl(p, { ...O, l: 'Beat pump', p: 'beat', min: 0, max: 2, step: .05 });
  sec(p, 'Paper cut look');
  ctl(p, { ...O, l: 'Cut border', p: 'border', min: 0, max: 5, step: .1, fmt: v => v.toFixed(1) + '%' }); ctl(p, { ...O, l: 'Border colour', t: 'color', p: 'borderColor' }); ctl(p, { ...O, l: 'Rough edge', p: 'rough', min: 0, max: 1.5, step: .05 });
  ctl(p, { ...O, l: 'Shadow', p: 'shadow', min: 0, max: 1.5, step: .05 }); ctl(p, { ...O, l: 'Stop-motion jitter', t: 'check', p: 'boil' }); ctl(p, { ...O, l: 'Jitter fps', p: 'boilFps', min: 3, max: 15, step: 1 });
  p.scrollTop = keep;
}
function buildLineInspector(p, keep) {
  const i = app.selLine, l = P.lines[i], O = { obj: () => P.lines[i] };
  p.append(el('div', { class: 'chips', style: 'margin-bottom:6px' }, el('span', { style: 'align-self:center;color:var(--ac);font-weight:600' }, `♪ Lyric line ${i + 1}`)));
  ctl(p, { ...O, l: 'Words', t: 'area', p: 'text', after: () => { buildLines(); } });
  const tm = (lab, key) => ctl(p, { ...O, l: lab, t: 'num', get: o => isFinite(o[key]) ? +o[key].toFixed(2) : '', set: (o, v) => { o[key] = v === '' ? NaN : +v; }, step: .1, min: 0, after: refreshLines });
  tm('Starts at', 'start'); tm('Ends at', 'end');
  p.append(el('div', { class: 'chips' }, el('button', { onclick: () => { l.start = +getT().toFixed(2); changed(); buildInspector(); refreshLines(); } }, 'Start = playhead'), el('button', { onclick: () => { l.end = +getT().toFixed(2); changed(); buildInspector(); refreshLines(); } }, 'End = playhead'),
    el('button', { onclick: () => setT(Math.max(0, (l.start || 0) - .5)) }, '▶ Go here'), el('button', { onclick: () => { l.start = NaN; l.end = NaN; changed(); buildInspector(); refreshLines(); } }, 'Clear timing')));
  sec(p, 'Position in the video');
  note(p, 'Drag this line in the preview, or use the sliders. Every line can sit somewhere different — set what a change applies to:');
  ctl(p, { obj: () => app, l: 'Changes apply to', t: 'seg', p: 'lyricScope', opts: LYR_SCOPES, after: () => { buildInspector(); } });
  const lp = (lab, key, min, max, step, fmtf, dflt) => ctl(p, { ...O, l: lab, p: key, min, max, step, fmt: fmtf, get: o => { const v = o.pos && o.pos[key]; return v != null ? v : dflt(o); }, set: (o, v) => setLinePos(o, { [key]: v }) });
  const pc = v => Math.round(v * 100) + '%';
  lp('Left ↔ right', 'x', -.1, 1.1, .005, pc, o => lyricProxy(o).x); lp('Up ↕ down', 'y', -.1, 1.1, .005, pc, o => lyricProxy(o).y);
  lp('Size', 'size', .3, 3, .01, v => '×' + v.toFixed(2), () => 1); lp('Rotate', 'rot', -180, 180, 1, v => Math.round(v) + '°', () => 0);
  ctl(p, { ...O, l: 'Alignment', t: 'seg', p: 'align', opts: { '': 'Project', left: 'Left', center: 'Centre', right: 'Right' }, get: o => (o.pos && o.pos.align) || '', set: (o, v) => setLinePos(o, { align: v || undefined }) });
  const spot = ([n, x, y]) => el('button', { onclick: () => { setLinePos(l, { x, y }); buildInspector(); } }, n);
  p.append(el('div', { class: 'chips' }, ...[['↖', .22, .2], ['⬆ Top', .5, .2], ['↗', .78, .2], ['◀ Left', .24, .5], ['● Centre', .5, .5], ['Right ▶', .76, .5], ['↙', .22, .8], ['⬇ Bottom', .5, .8], ['↘', .78, .8]].map(spot)));
  p.append(el('div', { class: 'chips' },
    el('button', { onclick: () => { clearLinePos(l); buildInspector(); }, title: 'Back to the project position' }, '↺ Reset position'),
    el('button', { onclick: () => { if (!hasPos(l)) return toast('Place this line first.'); const src = Object.assign({}, l.pos); P.lines.forEach(x => { x.pos = Object.assign({}, src); }); changed({ noDur: true }); toast('Same position given to all lines.'); }, title: 'Copy this line’s placement to every line' }, '⇉ Copy to all'),
    el('button', { onclick: () => { if (!hasPos(l)) return toast('Place this line first.'); const src = Object.assign({}, l.pos), n = sectionLines(l); n.forEach(x => { x.pos = Object.assign({}, src); }); changed({ noDur: true }); toast(`Copied to ${n.length} line${n.length > 1 ? 's' : ''} in this song section.`); }, title: 'Copy to the lines in the same song section (needs audio analysis)' }, '⇉ Copy to this section')));
  sec(p, 'Style for this line'); note(p, l.ov && l.ov._look ? 'This line has its own look.' : 'This line uses the project look.');
  p.append(el('div', { class: 'chips' }, el('button', { onclick: () => { app.applyTo = 'sel'; showTab('look'); } }, 'Pick a look for this line only…'), el('button', { onclick: () => { delete l.ov; changed(); buildInspector(); } }, 'Reset to project look')));
  p.scrollTop = keep;
}
