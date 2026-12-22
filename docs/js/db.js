// IndexedDB: colección, caché de precios y sets descargados después de publicar la app.
let p;
const open = () => p ??= new Promise((ok, ko) => {
  const r = indexedDB.open('escaner-tcg', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('coleccion', { keyPath: 'uid' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; ko(r.error); };
});
const run = async (store, mode, fn) => {
  const db = await open();
  return new Promise((ok, ko) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => ko(t.error); });
};
export const kvGet = k => run('kv', 'readonly', s => s.get(k)).catch(() => undefined);
export const kvSet = (k, v) => run('kv', 'readwrite', s => s.put(v, k)).catch(() => {});
export const colAll = () => run('coleccion', 'readonly', s => s.getAll());
export const colPut = c => run('coleccion', 'readwrite', s => s.put(c));
export const colDel = uid => run('coleccion', 'readwrite', s => s.delete(uid));
export const colPutAll = l => run('coleccion', 'readwrite', s => { l.forEach(c => s.put(c)); });
