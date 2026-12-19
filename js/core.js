/* =====================================================================
 *  CORE — state, project model, playback clock, media loading
 * ===================================================================== */
const $ = id => document.getElementById(id);
const P = { S: defaultSettings(), lines: [], backs: [], thumb: null, spec: null, dur: 60, layers: [], texts: [], markers: [], struct: null };
const app = { audio: null, mid: null, peaks: null, region: [0, 0], selLine: -1, selLayer: null, anchors: [], applyTo: 'all', tap: { on: false, idx: 0 }, ripple: true, lyricScope: 'one', names: {}, fonts: [], busy: false, exporting: false };
const aud = $('aud'), pvc = $('pv'), pctx = pvc.getContext('2d'), pr = new Renderer();
const fake = { t: 0, playing: false, t0: 0 };
const FONTS = ['Amita', 'Sahitya', 'Laila', 'Eczar', 'Khand', 'Teko', 'Dancing Script', 'Abril Fatface', 'Oswald', 'Tiro Devanagari Hindi', 'Noto Serif Devanagari', 'Noto Sans Devanagari', 'Hind', 'Yatra One', 'Rozha One', 'Kalam', 'Cinzel', 'Cormorant Garamond', 'Playfair Display', 'Montserrat', 'Bebas Neue', 'Pacifico', 'Lobster', 'Georgia', 'Arial'];
let dirty = true, saveTimer = 0;

/* ------------------------------------------------------------ helpers */
const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
const getPath = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
const pick = (o, keys) => { const r = {}; keys.forEach(k => { if (o[k] !== undefined) r[k] = o[k]; }); return r; };
function toast(msg, ms = 3800) { const e = $('toast'); e.textContent = msg; e.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => e.style.display = 'none', ms); }
function busy(on, txt, frac) { $('busy').classList.toggle('on', on); if (txt) $('busytxt').textContent = txt; if (frac != null) $('busybar').style.width = (frac * 100).toFixed(0) + '%'; }
function el(tag, attrs, ...kids) { const e = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; }
async function saveFile(name, data) {
  try { if (window.claude && claude.use) { const d = await claude.use('downloads'); if (d) { await d.save({ filename: name, data }); return; } } } catch (e) { if (e && e.code === 'declined') return; }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); const a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function changed(opt = {}) {
  dirty = true;
  if (!opt.noDur) updateDur();
  clearTimeout(saveTimer); saveTimer = setTimeout(persist, 600);
  clearTimeout(hist.timer); hist.timer = setTimeout(histCommit, 350);
}
function updateDur() {
  const last = P.lines.reduce((m, l) => isFinite(l.end) ? Math.max(m, l.end) : m, 0);
  P.dur = app.audio ? app.audio.dur : Math.max(30, last + 8);
  $('seek').max = P.dur;
}
const projectJSON = () => ({ format: 'lyric-video-studio', v: 3, S: P.S, lines: P.lines.map(l => ({ text: l.text, start: isFinite(l.start) ? l.start : null, end: isFinite(l.end) ? l.end : null, breakAfter: !!l.breakAfter, ov: l.ov || null, pos: l.pos || null })), layers: P.layers.map(l => pick(l, LAYER_KEYS)), backs: P.backs.map(b => pick(b, BACK_KEYS)), texts: P.texts.map(t => pick(t, TEXT_KEYS)), names: app.names, markers: P.markers || [] });
const lineFromJSON = l => ({ text: l.text, start: l.start == null ? NaN : +l.start, end: l.end == null ? NaN : +l.end, breakAfter: !!l.breakAfter, ov: l.ov || undefined, pos: l.pos || undefined });
function persist() { try { localStorage.setItem('lvs.v3', JSON.stringify(projectJSON())); } catch (e) { } }
function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }
const imgStore = new Map();   // item id -> decoded image (kept so Undo can bring deleted items back)
function restoreItems(j) {
  const img = o => o.img || imgStore.get(o.id) || (o.preset ? makeOverlayCanvas(o.preset) : null);
  if (j.layers) P.layers = j.layers.map(l => { const o = Object.assign(newLayer(null, l.name), l, { img: null }); o.img = img(o); if (o.img) imgStore.set(o.id, o.img); return o; });
  if (j.backs) P.backs = j.backs.map(b => { const o = Object.assign(newBack(null, b.name), b, { img: null }); o.img = img(o); return o; });
  if (j.texts) P.texts = j.texts.map(t => Object.assign(newText(t.name), t));
  P.markers = j.markers ? j.markers.slice() : (P.markers || []);
}
function applyProject(j) {
  if (j.S) { P.S = deepMerge(defaultSettings(), j.S); }
  if (j.lines) P.lines = j.lines.map(lineFromJSON);
  restoreItems(j);
  if (j.names) app.names = j.names;
  app.selLine = -1; app.selLayer = (allItems().filter(([k]) => k !== 'eq')[0] || [0, {}])[1].id || null;
  syncAll(); histCommit();
}

/* ------------------------------------------------------------ playback clock */
const isPlaying = () => app.audio ? !aud.paused : fake.playing;
const getT = () => app.audio ? aud.currentTime : (fake.playing ? Math.min(P.dur, (performance.now() - fake.t0) / 1000) : fake.t);
function setT(t) { t = clamp(t, 0, P.dur); if (app.audio) { try { aud.currentTime = t; } catch (e) { } } else { fake.t = t; fake.t0 = performance.now() - t * 1000; } dirty = true; }
function play() { if (app.audio) { aud.play().catch(() => { }); } else { fake.playing = true; fake.t0 = performance.now() - fake.t * 1000; } dirty = true; }
function pause() { if (app.audio) aud.pause(); else { fake.t = getT(); fake.playing = false; } dirty = true; }
function toggle() { if (isPlaying()) pause(); else { if (getT() >= P.dur - .05) setT(0); play(); } }
$('b-play').onclick = toggle; $('b-start').onclick = () => setT(0);
$('seek').addEventListener('input', e => setT(+e.target.value));
$('rate').onchange = e => { aud.playbackRate = +e.target.value; };

/* ------------------------------------------------------------ fonts */
async function ensureFonts() {
  const S = P.S, txt = P.lines.map(l => l.text).join(' ') + ' ' + (S.intro.titles || '') + ' ' + (S.outro.titles || '') + ' ' + P.texts.map(b => b.text).join(' ') + ' ABC अआ जो रह गया';
  const jobs = [...P.texts.map(b => [b.font, b.weight, b.italic]), [S.text.font, S.text.weight, S.text.italic], [S.intro.titleFont, 400, false], [S.intro.titleFont, 500, false]];
  await Promise.all(jobs.map(([f, w, i]) => document.fonts.load(`${i ? 'italic ' : ''}${w} 40px "${f}"`, txt).catch(() => { })));
  dirty = true; pr.lay.clear();
}

/* ------------------------------------------------------------ media loading */
async function loadImg(file, maxSide = 3000) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)); if (s >= 1) return bmp;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c;
}
async function setAudio(file) {
  busy(true, 'Decoding audio…', .05);
  try {
    const url = URL.createObjectURL(file); aud.src = url; app.names.audio = file.name; mstore.put('audio', file);
    const a = await decodeAudioFile(file); app.audio = a; P.dur = a.dur;
    app.peaks = computePeaks(a.mono, a.sr, 100);
    busy(true, 'Analysing spectrum (FFT in JavaScript)…', .1);
    const t0 = performance.now();
    const an = await analyzeAudio(a.mono, a.sr, f => busy(true, null, .1 + .85 * f));
    P.spec = an.spec; app.mid = an.mid; app.region = detectVocalRegion(an.mid, an.spec.rate).map(v => +v.toFixed(1));
    app.analysisMs = performance.now() - t0; a.mono = null; P.struct = analyzeStructure(an.spec);
    $('seek').max = P.dur; changed(); syncAll(); fitZoom();
    toast(`Audio ready · ${fmt(a.dur)} · spectrum computed in ${(app.analysisMs / 1000).toFixed(1)} s`);
  } catch (e) { console.error(e); toast('Could not decode that audio file: ' + e.message); } finally { busy(false); }
}
async function setThumb(f) { P.thumb = await loadImg(f); mstore.put('thumb', f); app.names.thumb = f.name; pr.cache.thumbBlur = null; changed(); syncMedia(); }
function setLyricsFromText(text, name) {
  const r = importTimedText(name || 'lyrics.txt', text);
  if (r.kind === 'text') mergeTextLines(r.lines);
  else {
    P.lines = r.lines.map(l => ({ text: l.text, start: +l.start, end: +l.end })); if (r.project) { const kl = P.layers, kb = P.backs, kt = P.texts; applyProject(r.project); P.layers = kl; P.backs = kb; P.texts = kt; }
    toast(`Imported ${P.lines.length} timed lines`);
  }
  app.names.lyrics = name || 'pasted'; changed(); buildLines(); syncMedia(); ensureFonts();
}
function mergeTextLines(nl) {
  const old = P.lines; P.lines = nl.map((l, i) => { const o = old[i]; return { text: l.text, breakAfter: l.breakAfter, start: o && o.text === l.text ? o.start : (o ? o.start : NaN), end: o && o.text === l.text ? o.end : (o ? o.end : NaN), ov: o ? o.ov : undefined, pos: o && o.text === l.text ? o.pos : undefined }; });
}

