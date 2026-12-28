// İşaret algılama: uyarlamalı eşik -> koyu bileşenler -> dörtgen -> alt piksel köşe -> kod.
import { MODUL, kodCoz } from './mat.js';

export function griYap(rgba, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return g;
}

// 4 noktadan homografi (birim kare köşeleri -> dörtgen)
export function kareH(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const d = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / d, h = (dx1 * dy3 - dx3 * dy1) / d;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function ornek(g, w, h, x, y) {
  if (!(x >= 0 && y >= 0 && x < w - 1 && y < h - 1)) return -1;
  const xi = x | 0, yi = y | 0, a = x - xi, b = y - yi, i = yi * w + xi;
  return (g[i] * (1 - a) + g[i + 1] * a) * (1 - b) + (g[i + w] * (1 - a) + g[i + w + 1] * a) * b;
}

// sRGB -> doğrusal ışık: gamma, bulanık kenarın tepe noktasını koyu tarafa kaydırır
const DOGRUSAL = Float32Array.from({ length: 256 }, (_, i) => 255 * (i / 255) ** 2.2);
function ornekD(g, w, h, x, y) {
  if (!(x >= 0 && y >= 0 && x < w - 1 && y < h - 1)) return -1;
  const xi = x | 0, yi = y | 0, a = x - xi, b = y - yi, i = yi * w + xi, L = DOGRUSAL;
  return (L[g[i]] * (1 - a) + L[g[i + 1]] * a) * (1 - b) + (L[g[i + w]] * (1 - a) + L[g[i + w + 1]] * a) * b;
}

function esikle(g, w, h) {
  const r = Math.max(6, Math.round(Math.max(w, h) / 45)), I = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      out[y * w + x] = g[y * w + x] < m - 7 ? 1 : 0;
    }
  }
  return out;
}

// Kenar boyunca gradyan tepe noktalarına doğru uydur, köşeleri kesişimden bul
function inceltKose(g, w, h, q) {
  const dog = [];
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = q[k], [bx, by] = q[(k + 1) % 4], L = Math.hypot(bx - ax, by - ay);
    const tx = (bx - ax) / L, ty = (by - ay) / L, nx = ty, ny = -tx, R = Math.min(4, Math.max(1.5, L * 0.09));
    const n = Math.max(8, Math.min(40, L / 2 | 0)), P = [];
    for (let i = 0; i < n; i++) {
      const s = L * (0.1 + 0.8 * i / (n - 1)), px = ax + tx * s, py = ay + ty * s;
      let eb = 0, eo = 0; const G = [];
      for (let o = -R; o <= R + 1e-6; o += 0.5) {
        const a = ornekD(g, w, h, px + nx * (o + 0.6), py + ny * (o + 0.6)), b = ornekD(g, w, h, px + nx * (o - 0.6), py + ny * (o - 0.6));
        const d = a < 0 || b < 0 ? 0 : a - b; G.push(d); // dışarısı açık, içerisi koyu
        if (d > eb) { eb = d; eo = G.length - 1; }
      }
      if (eb < 8) continue;
      // tepe etrafında ağırlık merkezi: bulanık kenarda da kararlı
      let sw = 0, so = 0;
      for (let j = Math.max(0, eo - 3); j <= Math.min(G.length - 1, eo + 3); j++) { const v = Math.max(0, G[j] - eb * 0.2); sw += v; so += v * j; }
      const o = -R + so / sw * 0.5;
      P.push([px + nx * o, py + ny * o]);
    }
    if (P.length < 5) return null;
    let A = P, l;
    for (let t = 0; t < 3; t++) {
      let mx = 0, my = 0; for (const p of A) { mx += p[0]; my += p[1]; } mx /= A.length; my /= A.length;
      let xx = 0, xy = 0, yy = 0; for (const p of A) { const u = p[0] - mx, v = p[1] - my; xx += u * u; xy += u * v; yy += v * v; }
      const th = 0.5 * Math.atan2(2 * xy, xx - yy), a = -Math.sin(th), b = Math.cos(th); l = [a, b, -(a * mx + b * my)];
      const e = P.map(p => Math.abs(l[0] * p[0] + l[1] * p[1] + l[2])), se = e.slice().sort((u, v) => u - v)[P.length >> 1];
      const S = P.filter((_, i) => e[i] <= Math.max(0.15, 2.5 * se)); if (S.length < 5) break; A = S;
    }
    dog.push(l);
  }
  const out = [];
  for (let k = 0; k < 4; k++) {
    const a = dog[(k + 3) % 4], b = dog[k], d = a[0] * b[1] - b[0] * a[1];
    if (Math.abs(d) < 1e-6) return null;
    const x = (a[1] * b[2] - b[1] * a[2]) / d, y = (b[0] * a[2] - a[0] * b[2]) / d;
    if (Math.hypot(x - q[k][0], y - q[k][1]) > 6) return null;
    out.push([x, y]);
  }
  return out;
}

function oku(g, w, h, q) {
  const H = kareH(q), v = [];
  for (let y = 0; y < MODUL; y++) for (let x = 0; x < MODUL; x++) {
    let s = 0;
    for (const [dx, dy] of [[.5, .5], [.3, .3], [.7, .3], [.3, .7], [.7, .7]]) {
      const u = (x + dx) / MODUL, t = (y + dy) / MODUL, z = H[6] * u + H[7] * t + 1;
      const o = ornek(g, w, h, (H[0] * u + H[1] * t + H[2]) / z, (H[3] * u + H[4] * t + H[5]) / z);
      if (o < 0) return null; s += o;
    }
    v.push(s / 5);
  }
  // Çerçevenin dışındaki beyaz bölge
  let dis = 0, nd = 0;
  for (const [u, t] of [[.5, -.1], [.5, 1.1], [-.1, .5], [1.1, .5]]) {
    const z = H[6] * u + H[7] * t + 1, o = ornek(g, w, h, (H[0] * u + H[1] * t + H[2]) / z, (H[3] * u + H[4] * t + H[5]) / z);
    if (o >= 0) { dis += o; nd++; }
  }
  const kn = Math.min(...v), kx = Math.max(nd ? dis / nd : 0, ...v);
  if (kx - kn < 25) return null;
  const es = (kn + kx) / 2; let hata = 0, bit = 0;
  for (let y = 0; y < MODUL; y++) for (let x = 0; x < MODUL; x++) {
    const ak = v[y * MODUL + x] > es;
    if (x === 0 || y === 0 || x === 5 || y === 5) hata += ak; else if (ak) bit |= 1 << (15 - ((y - 1) * 4 + x - 1));
  }
  return hata > 1 ? null : kodCoz(bit);
}

// -> [{id, k:[[x,y]x4]}]  köşeler mat.js sırasıyla
export function isaretBul(g, w, h) {
  const ikili = esikle(g, w, h), gez = new Uint8Array(w * h), yig = new Int32Array(w * h), son = new Map();
  const enAz = Math.max(10, Math.max(w, h) / 90), enCok = Math.max(w, h) * 0.6;
  for (let b0 = 0; b0 < ikili.length; b0++) {
    if (!ikili[b0] || gez[b0]) continue;
    let n = 0, i = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; yig[n++] = b0; gez[b0] = 1;
    while (i < n) {
      const p = yig[i++], x = p % w, y = (p / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && ikili[p - 1] && !gez[p - 1]) { gez[p - 1] = 1; yig[n++] = p - 1; }
      if (x < w - 1 && ikili[p + 1] && !gez[p + 1]) { gez[p + 1] = 1; yig[n++] = p + 1; }
      if (y > 0 && ikili[p - w] && !gez[p - w]) { gez[p - w] = 1; yig[n++] = p - w; }
      if (y < h - 1 && ikili[p + w] && !gez[p + w]) { gez[p + w] = 1; yig[n++] = p + w; }
    }
    const bw = x1 - x0, bh = y1 - y0;
    if (Math.max(bw, bh) < enAz || Math.min(bw, bh) < 5 || Math.max(bw, bh) > enCok || n < bw * bh * 0.15) continue;
    if (x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2) continue;
    // dış sınır: her satırın ve sütunun uç noktaları
    const sol = new Int32Array(bh + 1).fill(1e9), sag = new Int32Array(bh + 1).fill(-1), ust = new Int32Array(bw + 1).fill(1e9), alt = new Int32Array(bw + 1).fill(-1);
    for (let j = 0; j < n; j++) {
      const x = yig[j] % w, y = (yig[j] / w) | 0;
      if (x < sol[y - y0]) sol[y - y0] = x; if (x > sag[y - y0]) sag[y - y0] = x;
      if (y < ust[x - x0]) ust[x - x0] = y; if (y > alt[x - x0]) alt[x - x0] = y;
    }
    const S = [];
    for (let y = 0; y <= bh; y++) S.push([sol[y], y + y0], [sag[y], y + y0]);
    for (let x = 0; x <= bw; x++) S.push([x + x0, ust[x]], [x + x0, alt[x]]);
    const uzak = (f) => { let e = -1e18, p; for (const s of S) { const v = f(s); if (v > e) { e = v; p = s; } } return [p, e]; };
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const [a] = uzak(s => (s[0] - cx) ** 2 + (s[1] - cy) ** 2), [c] = uzak(s => (s[0] - a[0]) ** 2 + (s[1] - a[1]) ** 2);
    const yan = s => (c[0] - a[0]) * (s[1] - a[1]) - (c[1] - a[1]) * (s[0] - a[0]);
    const [b, eb] = uzak(yan), [d, ed] = uzak(s => -yan(s));
    if (eb <= 0 || ed <= 0) continue;
    // ekranda saat yönünde sırala
    const q0 = [a, b, c, d], q = [a, b, c, d];
    let alan = 0; for (let k = 0; k < 4; k++) alan += q0[k][0] * q0[(k + 1) % 4][1] - q0[(k + 1) % 4][0] * q0[k][1];
    if (alan < 0) q.reverse(); alan = Math.abs(alan) / 2;
    if (alan < enAz * enAz * 0.2) continue;
    let kisa = 1e9; for (let k = 0; k < 4; k++) kisa = Math.min(kisa, Math.hypot(q[k][0] - q[(k + 1) % 4][0], q[k][1] - q[(k + 1) % 4][1]));
    if (kisa < 7) continue;
    // sınır noktaları dörtgenin kenarlarına oturmalı
    const tol = Math.max(1.6, Math.sqrt(alan) * 0.05); let kotu = 0;
    for (const s of S) {
      let e = 1e9;
      for (let k = 0; k < 4; k++) { const [ax, ay] = q[k], [bx, by] = q[(k + 1) % 4], L = Math.hypot(bx - ax, by - ay); e = Math.min(e, Math.abs((bx - ax) * (s[1] - ay) - (by - ay) * (s[0] - ax)) / L); }
      if (e > tol) kotu++;
    }
    if (kotu > S.length * 0.06) continue;
    const kk = inceltKose(g, w, h, q); if (!kk) continue;
    const kod = oku(g, w, h, kk); if (!kod) continue;
    const k = [0, 1, 2, 3].map(j => kk[(j + 4 - kod.donus) % 4]).map(p => [p[0] + 0.5, p[1] + 0.5]); // piksel merkezi = +0.5
    if (!son.has(kod.id) || son.get(kod.id).alan < alan) son.set(kod.id, { id: kod.id, k, alan });
  }
  return [...son.values()];
}

// Netlik: Laplace varyansı (yalnız işaretlerin çevrelediği bölge verilirse daha adil)
export function netlik(g, w, h) {
  let s = 0, s2 = 0, n = 0;
  for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) {
    const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; s += l; s2 += l * l; n++;
  }
  return s2 / n - (s / n) ** 2;
}
