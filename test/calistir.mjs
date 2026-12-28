// node test/calistir.mjs : bağımlılıksız çekirdek testleri
import assert from 'node:assert/strict';
import { ISARETLER, dikdortgenler, MERKEZ, SAYFA } from '../js/mat.js';
import { isaretBul } from '../js/algila.js';
import { kalibre, kameraYeri } from '../js/poz.js';
import { meshYap } from '../js/boru.js';
import { sift, eslestir } from '../js/ozellik.js';
import { yapiCoz, zemineOturt } from '../js/sfm.js';
import { stlYaz } from '../js/mesh.js';

// Matı bilinen bir kameradan çiz
const W = 960, H = 1280, F = 0.76, R4 = dikdortgenler();
const IZ = new Uint8Array(1050 * 1485).fill(235); for (const [x, y, w, h] of R4) for (let j = Math.round(y * 5); j < Math.round((y + h) * 5); j++) for (let i = Math.round(x * 5); i < Math.round((x + w) * 5); i++) IZ[j * 1050 + i] = 20;
function ciz(az, el, d) {
  const C = [d * Math.cos(el) * Math.cos(az), d * Math.cos(el) * Math.sin(az), d * Math.sin(el)], z = C.map(v => -v / d), x = [-Math.sin(az), Math.cos(az), 0], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], g = new Uint8Array(W * H).fill(120), f = F * H;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (const [a, b] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) { const u = (i + a - W / 2) / f, v = (j + b - H / 2) / f, r = [0, 1, 2].map(k => x[k] * u + y[k] * v + z[k]), t = -C[2] / r[2], X = C[0] + t * r[0] + MERKEZ.x, Y = MERKEZ.y - C[1] - t * r[1]; s += t > 0 && X >= 0 && Y >= 0 && X < SAYFA.w && Y < SAYFA.h ? IZ[(Y * 5 | 0) * 1050 + (X * 5 | 0)] : 120; } g[j * W + i] = s / 4; }
  return { g, C };
}
const poz = Array.from({ length: 8 }, (_, i) => ciz(i * 0.8, [0.45, 0.8, 1.1][i % 3], 420)), kare = poz.map(p => ({ w: W, h: H, isaretler: isaretBul(p.g, W, H) }));
kare.forEach(k => assert.ok(k.isaretler.length >= 17, `işaret: ${k.isaretler.length}`));
assert.equal(ISARETLER.length, 20);
const r = kalibre(kare); assert.ok(Math.abs(r.K[0] - F) < 0.004, `odak ${r.K[0]}`);
r.pozlar.forEach((p, i) => { const c = kameraYeri(p), e = Math.hypot(...c.map((v, k) => v - poz[i].C[k])); assert.ok(e < 3, `kamera hatası ${e} mm`); });

// Küre + kesim: kapalı yüzey, doğru hacim, düz taban
const n = 60, h = 1, iz = { nx: n, ny: n, nz: n, h, o: [-30, -30, -h / 2] }, A = new Float32Array(n ** 3);
for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) A[(k * n + j) * n + i] = 20 - Math.hypot(i - 30, j - 30, k - .5 - 25);
let m = meshYap(iz, A, { ucgen: 8000 }); assert.ok(m.bilgi.kapali); assert.ok(Math.abs(m.bilgi.hacim / (4 / 3 * Math.PI * 8000) - 1) < 0.02); assert.ok(m.bilgi.ucgen <= 8000);
m = meshYap(iz, A, { ucgen: 8000, kes: 25 }); assert.ok(m.bilgi.kapali); assert.equal(m.bilgi.kutu[2], 0); assert.ok(Math.abs(m.bilgi.hacim / (2 / 3 * Math.PI * 8000) - 1) < 0.04, `yarım küre ${m.bilgi.hacim}`);
const s = new DataView(stlYaz(m.mesh)); assert.equal(s.byteLength, 84 + 50 * s.getUint32(80, true));
// Matsız: bilinen kameralardan izdüşüm -> SfM + zemin
{
  const kam = Array.from({ length: 14 }, (_, i) => { const az = i * 0.45, el = [0.5, 0.9][i % 2], C = [400 * Math.cos(el) * Math.cos(az), 400 * Math.cos(el) * Math.sin(az), 400 * Math.sin(el)], z = C.map(v => -v / 400), x = [-Math.sin(az), Math.cos(az), 0], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], R = [...x, ...y, ...z]; return { C, R }; });
  const P = Array.from({ length: 260 }, (_, i) => [((i * 0.618034) % 1 - .5) * 240, ((i * 0.754878) % 1 - .5) * 240, i % 5 ? 0 : (i * 0.5698) % 1 * 90]);
  const oz = kam.map(({ C, R }) => { const x = [], y = []; for (const p of P) { const d = p.map((v, k) => v - C[k]), q = [0, 1, 2].map(r => R[r * 3] * d[0] + R[r * 3 + 1] * d[1] + R[r * 3 + 2] * d[2]); x.push(360 + 960 * .76 * q[0] / q[2]); y.push(480 + 960 * .76 * q[1] / q[2]); } return { n: P.length, x, y, w: 720, h: 960 }; }), c = [];
  for (let i = 0; i < 14; i++) for (let j = i + 1; j < Math.min(14, i + 4); j++) c.push({ i, j, m: Int32Array.from(P.flatMap((_, k) => [k, k % 9 ? k : (k * 7 + 3) % 260])) });
  const s = yapiCoz(oz, c, { f0: 0.8 }); assert.equal(s.sayi, 14); assert.ok(Math.abs(s.K[0] - .76) < 0.002, `matsız odak ${s.K[0]}`);
  const z = zemineOturt(s), D = z.pozlar.map(kameraYeri), oran = Math.hypot(...D[0].map((v, k) => v - D[7][k])) / Math.hypot(...kam[0].C.map((v, k) => v - kam[7].C[k]));
  D.forEach((d, i) => assert.ok(Math.abs(d[2] / oran - kam[i].C[2]) < 1.5, `matsız yükseklik ${d[2] / oran} ${kam[i].C[2]}`));
}
// SIFT + WASM eşleştirme: 90° dönmüş görüntü
{
  const n = 240, g = new Uint8Array(n * n).fill(128), d = new Uint8Array(n * n); for (let k = 0; k < 140; k++) { const a = (k * 97) % 200 + 10, b = (k * 61) % 200 + 10, w = 5 + k % 13, h = 5 + (k * 7) % 11, v = (k * 53) % 256; for (let j = b; j < b + h; j++) for (let i = a; i < a + w; i++) g[j * n + i] = v; } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[i * n + (n - 1 - j)] = g[j * n + i];
  const A = sift(g, n, n), B = sift(d, n, n), m = eslestir(A, B); let iyi = 0; for (let k = 0; k < m.length; k += 2) if (Math.hypot(n - A.y[m[k]] - B.x[m[k + 1]], A.x[m[k]] - B.y[m[k + 1]]) < 1.5) iyi++;
  assert.ok(m.length > 80 && iyi / (m.length / 2) > 0.9, `eşleşme ${iyi}/${m.length / 2}`);
}
console.log('Tüm testler geçti');
