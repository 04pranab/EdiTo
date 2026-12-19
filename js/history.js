/* =====================================================================
 *  HISTORY (undo / redo) + MEDIA STORE (IndexedDB — keeps your files between visits)
 * ===================================================================== */
const hist = { stack: [], idx: -1, lock: false, timer: 0 };
function histCommit() {
  if (hist.lock) return;
  const s = JSON.stringify(projectJSON());
  if (hist.stack[hist.idx] === s) return;
  hist.stack.splice(hist.idx + 1); hist.stack.push(s); if (hist.stack.length > 150) hist.stack.shift(); hist.idx = hist.stack.length - 1; updHistBtns();
}
function histGo(d) {
  clearTimeout(hist.timer); histCommit();                  // flush pending edit first
  const i = hist.idx + d; if (i < 0 || i >= hist.stack.length) return;
  hist.idx = i; hist.lock = true;
  const j = JSON.parse(hist.stack[i]);
  P.S = deepMerge(defaultSettings(), j.S || {});
  P.lines = (j.lines || []).map(lineFromJSON);
  restoreItems(j); app.names = j.names || app.names;
  if (!allItems().some(([, o]) => o.id === app.selLayer)) app.selLayer = null;
  updateDur(); syncAll(); hist.lock = false; updHistBtns(); persist(); toast(d < 0 ? 'Undo' : 'Redo', 900);
}
const undo = () => histGo(-1), redo = () => histGo(1);
function updHistBtns() { const u = $('b-undo'), r = $('b-redo'); if (u) u.disabled = hist.idx <= 0; if (r) r.disabled = hist.idx >= hist.stack.length - 1; }

const mstore = {
  db: null, ok: true,
  open() {
    if (this.p) return this.p;
    return this.p = new Promise(res => {
      try { const rq = indexedDB.open('lvs-media', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('f'); rq.onsuccess = () => { this.db = rq.result; res(true); }; rq.onerror = () => { this.ok = false; res(false); }; } catch (e) { this.ok = false; res(false); }
    });
  },
  async tx(mode, fn) { if (!(await this.open())) return null; return new Promise(res => { try { const t = this.db.transaction('f', mode), r = fn(t.objectStore('f')); t.oncomplete = () => res(r && 'result' in r ? r.result : true); t.onerror = t.onabort = () => res(null); } catch (e) { res(null); } }); },
  put(k, blob) { return this.tx('readwrite', s => s.put({ blob, name: blob.name || '' }, k)); },
  get(k) { return this.tx('readonly', s => s.get(k)); },
  del(k) { return this.tx('readwrite', s => s.delete(k)); },
  clear() { return this.tx('readwrite', s => s.clear()); }
};
