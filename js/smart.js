/* =====================================================================
 *  SMART — the automatic helpers that sit on top of the editor:
 *   • suggestVibe()      pick a mood from the artwork's colour (brightness, hue, saturation)
 *   • autoLayoutLyrics() give lines different positions (alternate, zig-zag, four corners, per song section)
 *   • preflight()        check the project for problems before exporting
 *  Everything stays editable afterwards; nothing here is hidden state.
 * ===================================================================== */
function artworkStats() {
  const img = (P.backs.find(b => b.img) || {}).img || P.thumb; if (!img) return null;
  const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d', { willReadFrequently: true });
  try { x.drawImage(img, 0, 0, 32, 18); } catch (e) { return null; }
  const d = x.getImageData(0, 0, 32, 18).data; let r = 0, g = 0, b = 0, n = d.length / 4, sat = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); sat += mx ? (mx - mn) / mx : 0; }
  r /= n * 255; g /= n * 255; b /= n * 255; sat /= n;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn; let h = 0;
  if (dd) { h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h = (h * 60 + 360) % 360; }
  return { h, s: sat, l };
}
function suggestVibe() {
  const a = artworkStats(); if (!a) return null; const { h, s, l } = a;
  const warm = h < 55 || h > 335, green = h >= 80 && h < 170, cool = h >= 170 && h < 290, pink = h >= 290 && h <= 345;
  let id, why;
  if (s < .22) [id, why] = l > .55 ? ['winter', 'pale, low-colour artwork'] : ['monsoon', 'dark, muted artwork'];
  else if (l < .3 && warm) [id, why] = ['diwali', 'dark, warm artwork'];
  else if (l < .3 && cool) [id, why] = ['magic', 'dark, cool artwork'];
  else if (green) [id, why] = [l < .45 ? 'fireflies' : 'sakura', 'green-toned artwork'];
  else if (pink) [id, why] = [l > .45 ? 'sakura' : 'love', 'pink / magenta artwork'];
  else if (cool) [id, why] = [l > .5 ? 'winter' : 'aurora', 'cool-toned artwork'];
  else if (h < 28) [id, why] = ['autumn', 'red-orange artwork'];
  else [id, why] = ['golden', 'warm, golden artwork'];
  return { vibe: VIBES.find(v => v.id === id), why };
}
function suggestVibeApply() {
  const s = suggestVibe(); if (!s) return toast('Add the main art or thumbnail first — the mood is chosen from its colours.');
  applyVibe(s.vibe); app.vibeDone = true; toast(`Suggested “${s.vibe.name}” from ${s.why}. Pick another in Vibes if you prefer.`, 5000);
}

const LAYOUT_MODES = {
  alternate: 'Alternate left / right', zigzag: 'Zig-zag up / down', corners: 'Cycle four corners', sections: 'Different spot per song section', reset: 'Reset all (project position)'
};
function autoLayoutLyrics(mode) {
  if (!P.lines.length) return toast('Add lyrics first.');
  const sp = { alternate: [[.3, null], [.7, null]], zigzag: [[.5, .3], [.5, .72]], corners: [[.28, .3], [.72, .3], [.72, .72], [.28, .72]], sections: [[null, null], [.3, .5], [.7, .5], [.5, .3]] }[mode];
  if (mode === 'reset') { P.lines.forEach(l => delete l.pos); }
  else {
    const secs = (P.struct && P.struct.sections) || [], secOf = t => secs.filter(x => x <= t).length;
    let k = 0, lastSec = -1;
    P.lines.forEach((l, i) => {
      let idx = i; if (mode === 'sections') { const sc = isFinite(l.start) ? secOf(l.start) : lastSec; idx = sc; lastSec = sc; }
      const [x, y] = sp[idx % sp.length]; if (x == null && y == null) { delete l.pos; return; }
      l.pos = Object.assign({}, l.pos, x != null ? { x } : {}, y != null ? { y } : {}); k++;
    });
  }
  changed({ noDur: true }); buildInspector(); if (typeof buildLines === 'function') buildLines();
  toast(mode === 'reset' ? 'All lines follow the project position again.' : `Lyrics placed: ${LAYOUT_MODES[mode].toLowerCase()}. Drag any line to fine-tune it.`);
}

/** Returns [{level:'error'|'warn'|'ok', text}] */
function preflight() {
  const out = [], add = (level, text) => out.push({ level, text });
  if (!P.backs.some(b => b.img) && !P.thumb) add('error', 'No artwork yet — add a background or the thumbnail.');
  if (!(P.dur > 0)) add('error', 'No duration — add the audio file (or lyrics with timings).');
  if (!app.audio) add('warn', 'No audio loaded — the MP4 will be silent.');
  const lines = P.lines.filter(l => l.text && l.text.trim());
  if (!lines.length) add('warn', 'No lyrics.');
  else {
    const un = lines.filter(l => !isFinite(l.start) || !isFinite(l.end)).length; if (un) add('warn', `${un} lyric line${un > 1 ? 's have' : ' has'} no timing and will not show (use “Time lyrics from audio” or Tap-sync).`);
    const t = lines.filter(l => isFinite(l.start) && isFinite(l.end)).sort((a, b) => a.start - b.start);
    const bad = t.filter(l => l.end <= l.start).length; if (bad) add('error', `${bad} line${bad > 1 ? 's end' : ' ends'} before ${bad > 1 ? 'they start' : 'it starts'}.`);
    let ov = 0; for (let i = 1; i < t.length; i++) if (t[i].start < t[i - 1].end - .05) ov++; if (ov) add('warn', `${ov} line${ov > 1 ? 's overlap' : ' overlaps'} the previous one — the earlier line is cut short.`);
    const late = t.filter(l => P.dur && l.start > P.dur).length; if (late) add('warn', `${late} line${late > 1 ? 's start' : ' starts'} after the end of the song.`);
  }
  const miss = [...P.backs, ...P.layers].filter(o => !o.img && o.kind !== 'overlay' || (!o.img && o.kind === 'overlay' && !o.preset)).length; if (miss) add('warn', `${miss} image item${miss > 1 ? 's are' : ' is'} missing its picture (they are skipped).`);
  if (P.S.eq.on && !P.spec) add('warn', 'Equalizer is on but there is no audio analysis — it will stay flat.');
  if (P.S.eq.on && P.S.eq.to > 0 && P.S.eq.to <= P.S.eq.from) add('warn', 'Equalizer ends before it starts.');
  if (!out.length) add('ok', 'Everything looks good — ready to export.');
  return out;
}
function preflightUI(p) {
  const box = el('div', { class: 'preflight' });
  const run = () => { box.innerHTML = ''; for (const r of preflight()) box.append(el('div', { class: 'pf ' + r.level }, (r.level === 'ok' ? '✓ ' : r.level === 'error' ? '✕ ' : '! ') + r.text)); };
  p.append(el('button', { onclick: run, title: 'Look for problems before you spend time exporting' }, '🔍 Check project'), box); run();
  app.pfRefresh = run;
}
