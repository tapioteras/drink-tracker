// Tiny IndexedDB key-value store (the Alko catalog is too big for localStorage).
let dbp;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('tikka', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(mode, f) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction('kv', mode);
    const req = f(t.objectStore('kv'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  }));
}
export const idbGet = (k) => tx('readonly', (s) => s.get(k)).catch(() => null);
export const idbSet = (k, v) => tx('readwrite', (s) => s.put(v, k));
