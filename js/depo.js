// IndexedDB: yarım kalan çekimin kareleri ve bitmiş modeller
let vt; const ac = () => vt ||= new Promise((c, r) => { const q = indexedDB.open('tara3d', 1); q.onupgradeneeded = () => { q.result.createObjectStore('kareler', { autoIncrement: true }); q.result.createObjectStore('modeller', { keyPath: 'id' }); }; q.onsuccess = () => c(q.result); q.onerror = () => r(q.error); });
async function is(ad, mod, fn) { const d = await ac(); return new Promise((c, r) => { const t = d.transaction(ad, mod), q = fn(t.objectStore(ad)); t.oncomplete = () => c(q && q.result); t.onerror = t.onabort = () => r(t.error); }); }
const veri = async b => ({ t: b.type || 'image/jpeg', a: await b.arrayBuffer() }); // Safari'de Blob saklamak güvenilmez
export const kareYaz = async (blob) => { const k = await veri(blob); return is('kareler', 'readwrite', s => s.add(k)); };
export const kareSil = id => is('kareler', 'readwrite', s => s.delete(id));
export const kareTemizle = () => is('kareler', 'readwrite', s => s.clear());
export const kareSay = () => is('kareler', 'readonly', s => s.count());
export async function kareOku() { const id = await is('kareler', 'readonly', s => s.getAllKeys()), v = await is('kareler', 'readonly', s => s.getAll()); return v.map((k, i) => ({ id: id[i], blob: new Blob([k.a], { type: k.t }) })); }
export const modelYaz = m => is('modeller', 'readwrite', s => s.put(m));
export const modelSil = id => is('modeller', 'readwrite', s => s.delete(id));
export const modeller = () => is('modeller', 'readonly', s => s.getAll());
