// Çevrimdışı kullanım. Yayın değişince SURUM artırılır.
const SURUM = 'tara3d-4', AGIR = 'tara3d-agir-1'; // AGIR: büyük, nadiren değişen dosyalar; değişirse numarasını artır
const TEMEL = ['./', 'index.html', 'stil.css', 'manifest.webmanifest', 'mat.pdf', 'ikon/192.png', 'ikon/180.png', 'ornek/kedi.stl',
  ...['uygulama', 'cekim', 'bag', 'gorucu', 'depo', 'isci', 'yardimci', 'boru', 'mat', 'algila', 'poz', 'kirp', 'maske', 'zemin', 'ozellik', 'sfm', 'hacim', 'mesh'].map(a => `js/${a}.js`)];
const BUYUK = ['vendor/three.js', 'vendor/ort.wasm.min.mjs', 'vendor/ort-wasm-simd-threaded.mjs', 'vendor/ort-wasm-simd-threaded.wasm', 'model/u2netp.onnx'];
self.addEventListener('install', e => e.waitUntil((async () => {
  const b = await caches.open(AGIR); for (const u of BUYUK) if (!await b.match(u)) await b.add(new Request(u, { cache: 'reload' }));
  await (await caches.open(SURUM)).addAll(TEMEL.map(u => new Request(u, { cache: 'reload' }))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(a => a.startsWith('tara3d-') && a !== SURUM && a !== AGIR).map(a => caches.delete(a)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => { for (const ad of [SURUM, AGIR]) { const r = await (await caches.open(ad)).match(e.request, { ignoreSearch: true }); if (r) return r; } return fetch(e.request); })());
});
