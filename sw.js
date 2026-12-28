// Çevrimdışı kullanım. Yayın değişince SURUM artırılır.
const SURUM = 'tara3d-2';
const TEMEL = ['./', 'index.html', 'stil.css', 'manifest.webmanifest', 'mat.pdf', 'ikon/192.png', 'ikon/180.png', 'ornek/kedi.stl',
  ...['uygulama', 'cekim', 'gorucu', 'depo', 'isci', 'yardimci', 'boru', 'mat', 'algila', 'poz', 'kirp', 'maske', 'zemin', 'ozellik', 'sfm', 'hacim', 'mesh'].map(a => `js/${a}.js`),
  'vendor/three.js', 'vendor/ort.wasm.min.mjs', 'vendor/ort-wasm-simd-threaded.mjs', 'vendor/ort-wasm-simd-threaded.wasm', 'model/u2netp.onnx'];
self.addEventListener('install', e => e.waitUntil(caches.open(SURUM).then(c => c.addAll(TEMEL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(a => a.startsWith('tara3d-') && a !== SURUM).map(a => caches.delete(a)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(SURUM).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
