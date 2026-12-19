/* =====================================================================
 *  LYRIC PLACEMENT — each line can sit anywhere in the frame (position, size, rotation, alignment).
 *  A line without its own placement follows the project default (Looks tab → Placement).
 *  Drag scope decides what a drag in the preview changes: this line only, every line, or this line onward.
 * ===================================================================== */
const LYR_SCOPES = { one: 'This line', from: 'This line → end', all: 'All lines' };
const lineIdx = l => P.lines.indexOf(l);
const lineTargets = l => { const i = lineIdx(l); return app.lyricScope === 'all' ? P.lines : app.lyricScope === 'from' ? P.lines.slice(Math.max(0, i)) : [l]; };
const sectionLines = l => {   // lines that share a song section with `l`
  const b = (P.struct && P.struct.sections) || [], sec = t => b.filter(x => x <= t).length, s0 = sec(isFinite(l.start) ? l.start : 0);
  return P.lines.filter(x => isFinite(x.start) && sec(x.start) === s0);
};
const defaultPos = () => ({ x: .5 + (P.S.text.x * pr.s) / pvc.width, y: P.S.text.y });
/** A stand-in "item" for a lyric line, so the preview's move / scale / rotate handles work on it like on any item. */
const _lp = new WeakMap();
function lyricProxy(line) {
  let o = _lp.get(line); if (o) return o;
  const ens = () => line.pos || (line.pos = {}), d = defaultPos;
  const set = (key, v) => { for (const l of lineTargets(line)) (l.pos || (l.pos = {}))[key] = v; };
  o = { id: 'lyric', name: 'Lyric line', hidden: false, from: 0, to: 0, z: 'front', line,
    get x() { return line.pos && line.pos.x != null ? line.pos.x : d().x; }, set x(v) { set('x', v); },
    get y() { return line.pos && line.pos.y != null ? line.pos.y : d().y; }, set y(v) { set('y', v); },
    get rot() { return (line.pos && line.pos.rot) || 0; }, set rot(v) { set('rot', v); },
    get size() { return P.S.text.size * ((line.pos && line.pos.size) || 1); }, set size(v) { set('size', +(v / P.S.text.size).toFixed(3)); } };
  _lp.set(line, o); return o;
}
const curWindow = t => pr.windows && pr.windows.find(w => t >= w.a && t < w.b);
/** the lyric that is on screen now (if any) */
const liveLyric = () => { const w = curWindow(getT()); return w ? lyricProxy(w.line) : null; };
function lyricBox(o) {
  const p = lyricPlace(o.line, P.S, pvc.width, pvc.height, pr.s), lay = pr.layoutLine(o.line, p.opts.T || P.S.text);
  return { w: lay.widest + lay.size * .6, h: lay.totalH + lay.size * .3 };
}
function setLinePos(l, patch) { for (const x of lineTargets(l)) x.pos = Object.assign(x.pos || {}, patch); changed({ noDur: true }); }
function clearLinePos(l) { for (const x of lineTargets(l)) delete x.pos; changed({ noDur: true }); }
const hasPos = l => !!(l.pos && Object.keys(l.pos).length);
