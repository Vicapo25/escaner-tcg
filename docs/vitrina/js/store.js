// Lo que es tuyo: cartas, carpetas y ajustes. Vive solo en este móvil (IndexedDB «vitrina»), aparte de la base del escáner.
let p; const open = () => p ??= new Promise((ok, ko) => { const r = indexedDB.open('vitrina', 1); r.onupgradeneeded = () => { r.result.createObjectStore('cartas', { keyPath: 'uid' }); r.result.createObjectStore('carpetas', { keyPath: 'id' }); r.result.createObjectStore('kv'); }; r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => { p = null; ko(r.error); }; });
const run = async (s, mode, fn) => { const d = await open(); return new Promise((ok, ko) => { const t = d.transaction(s, mode), q = fn(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ko(t.error); }); };
export const items = new Map(), binders = new Map(), hist = {}, wish = new Map(), extra = { opens: [], offers: {}, alerts: {}, trades: [] }; export const cfg = { name: '', lang: { pk: 'es', op: 'en' }, cond: 'NM', cols: 3, hide: false, sort: 'nuevo', saved: 0, dirty: 0, rev: 0, id: '', imported: false };
const subs = new Set(); let queued = 0; export const onChange = f => { subs.add(f); return () => subs.delete(f); };
export const emit = () => { if (queued) return; queued = 1; queueMicrotask(() => { queued = 0; for (const f of [...subs]) f(); }); };
let fails = 0; const bad = e => { console.error(e); if (!fails++) dispatchEvent(new CustomEvent('noguarda', { detail: String(e?.message || e) })); };
export const kvGet = k => run('kv', 'readonly', s => s.get(k)).catch(() => undefined), kvSet = (k, v) => run('kv', 'readwrite', s => s.put(v, k)).catch(bad);
export async function load() { const [a, b, c, h, w, x] = await Promise.all([run('cartas', 'readonly', s => s.getAll()), run('carpetas', 'readonly', s => s.getAll()), kvGet('cfg'), kvGet('hist'), kvGet('deseos'), kvGet('extra')]); Object.assign(extra, x); a.forEach(x => items.set(x.uid, x)); b.sort((x, y) => (x.o ?? x.t) - (y.o ?? y.t)).forEach(x => binders.set(x.id, x)); Object.assign(cfg, c); Object.assign(hist, h); for (const [k, v] of w || []) wish.set(k, v); if (!cfg.id) { cfg.id = crypto.randomUUID?.() || newId(); saveCfg(); } }
/** Todo lo guardado, como va en las copias. cfg.rev marca el último cambio y cfg.id, esta base de datos: si el navegador la borra, cambia. */
export const pack = async () => ({ app: 'vitrina', v: 1, at: Date.now(), items: [...items.values()], binders: [...binders.values()], wish: [...wish], hist, phist: await kvGet('phist') || {}, extra });
export const saveCfg = () => kvSet('cfg', { ...cfg });
const dirty = n => { cfg.dirty += n; if (n) cfg.rev = Math.max(cfg.rev + 1, Date.now()); saveCfg(); };
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Guarda y avisa. Las escrituras se encadenan: cada carta queda escrita antes de dar la siguiente orden. */
export function put(list) { list = [].concat(list); for (const x of list) items.set(x.uid, x); emit(); dirty(list.length); return run('cartas', 'readwrite', s => { list.forEach(x => s.put(x)); }).catch(bad); }
export function drop(uids) { uids = [].concat(uids); const was = uids.map(u => items.get(u)).filter(Boolean); uids.forEach(u => items.delete(u)); emit(); dirty(uids.length); run('cartas', 'readwrite', s => { uids.forEach(u => s.delete(u)); }).catch(bad); return was; }
export function putBinder(b) { b.t ??= Date.now(); binders.set(b.id, b); emit(); dirty(1); return run('carpetas', 'readwrite', s => s.put(b)).catch(bad); }
export function dropBinder(id) { const b = binders.get(id); binders.delete(id); emit(); dirty(1); run('carpetas', 'readwrite', s => s.delete(id)).catch(bad); return b; }
/** Deseos: clave → { lang, at, v } (v = lo que valía al apuntarla). */
export function setWish(key, v) { if (v) wish.set(key, v); else if (!wish.delete(key)) return; emit(); dirty(1); kvSet('deseos', [...wish]); }
/** Aperturas, ofertas vistas y avisos de precio. */
export function saveExtra() { emit(); dirty(1); return kvSet('extra', { ...extra }); }
export function putHist(day, v) { hist[day] = v; kvSet('hist', { ...hist }); }
/** Pide al navegador que no borre estos datos cuando le falte espacio. */
export const persist = async () => { try { return await navigator.storage?.persisted?.() || await navigator.storage?.persist?.() || false; } catch { return false; } };
