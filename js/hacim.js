// Görsel kabuk + çok görüntülü derinlik + TSDF birleştirme.
// Izgara: {nx,ny,nz,h,o:[x,y,z]} ; düğüm (i,j,k) = o + h*(i,j,k). Alan: içerisi pozitif (mm).
import { izdusum } from './kirp.js';

export function izgaraYap(kutu, h) { // z=0 düzlemi ilk iki katmanın tam ortasına denk gelir -> düz taban
  const nx = Math.ceil((kutu[3] - kutu[0]) / h) + 1, ny = Math.ceil((kutu[4] - kutu[1]) / h) + 1, nz = Math.ceil(kutu[5] / h) + 2;
  return { nx, ny, nz, h, o: [kutu[0], kutu[1], -h / 2] };
}

function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) { let s; do { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
  k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
}
function edt(m, w, h, deg) {
  const B = 1e9, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < g.length; i++) g[i] = m[i] === deg ? 0 : B;
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) g[y * w + x] = Math.min(1e6, Math.sqrt(d[x])); }
  return g;
}
export function bulanik(a, w, h, r = 1) { // 3x3 binom, r kez
  let s = Float32Array.from(a), t = new Float32Array(a.length);
  for (let k = 0; k < r; k++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (s[x ? i - 1 : i] + 2 * s[i] + s[x < w - 1 ? i + 1 : i]) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; s[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4; }
  }
  return s;
}
// olasılık -> işaretli uzaklık (px, içerisi +), kenarda alt piksel
export function isaretliUzaklik(p, w, h) {
  const m = Uint8Array.from(p, v => v > 0.5 ? 1 : 0), ic = edt(m, w, h, 0), dis = edt(m, w, h, 1), s = new Float32Array(w * h);
  for (let i = 0; i < s.length; i++) s[i] = m[i] ? ic[i] - 0.5 : 0.5 - dis[i];
  return bulanik(s, w, h, 1);
}

// Görsel kabuk: voksel başına görüntülerin k'inci en küçük uzaklığı (birkaç hatalı maskeye dayanıklı)
export function kabuk(iz, gor, tolerans = 0.05) {
  const { nx, ny, nz, h, o } = iz, F = new Float32Array(nx * ny * nz), n = gor.length, kk = Math.max(1, Math.min(24, 1 + Math.floor(n * tolerans))), en = new Float64Array(kk);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const X = o[0] + i * h, Y = o[1] + j * h, Z = o[2] + k * h; en.fill(1e3); let oy = 0;
    for (let g = 0; g < n; g++) {
      const c = gor[g].kam, R = c.R, t = c.t, z = R[6] * X + R[7] * Y + R[8] * Z + t[2];
      const u = c.f * (R[0] * X + R[1] * Y + R[2] * Z + t[0]) / z + c.cx - 0.5, v = c.f * (R[3] * X + R[4] * Y + R[5] * Z + t[1]) / z + c.cy - 0.5;
      if (!(u >= 0 && v >= 0 && u < c.w - 1 && v < c.h - 1)) continue;
      const x = u | 0, y = v | 0, q = y * c.w + x; if (!gor[g].gecerli[q]) continue;
      const a = u - x, b = v - y, s = gor[g].sdf, d = ((s[q] * (1 - a) + s[q + 1] * a) * (1 - b) + (s[q + c.w] * (1 - a) + s[q + c.w + 1] * a) * b) * z / c.f; oy++;
      if (d < en[kk - 1]) { let r = kk - 1; while (r > 0 && en[r - 1] > d) { en[r] = en[r - 1]; r--; } en[r] = d; }
    }
    F[(k * ny + j) * nx + i] = oy < Math.max(2, n * 0.25) ? -h : en[kk - 1];
  }
  return F;
}

/* Çoklu görüntü uzlaşması: gevşek kabuğun siluetinin derinine giren maske deliklerini, arka plan
   olduğuna dair kanıt yoksa doldurur; siluet dışındaki fazlalıkları siler. */
export function uzlas(iz, gor, oran, payMm) {
  const F = kabuk(iz, gor, oran); temizle(iz, F);
  for (const g of gor) {
    const { w, h, f } = g.kam, D = kabukDerinlik(iz, F, g.kam), ss = isaretliUzaklik(D, w, h);
    let oz = 0, n = 0; for (const d of D) if (d) { oz += d; n++; } if (!n) continue;
    const pay = payMm * f / (oz / n), p = g.p, et = new Uint8Array(w * h), yig = new Int32Array(w * h), aday = q => ss[q] > 0 && p[q] <= 0.5 && g.kan[q] > -0.9;
    for (let i = 0; i < p.length; i++) if (ss[i] < -pay && p[i] > 0) p[i] = 0;
    for (let b = 0; b < p.length; b++) {
      if (et[b] || !aday(b) || !g.gecerli[b]) continue;
      let c = 0, i = 0, enD = 0; yig[c++] = b; et[b] = 1;
      while (i < c) { const q = yig[i++], x = q % w; if (ss[q] > enD) enD = ss[q]; for (const r of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < p.length && !et[r] && aday(r)) { et[r] = 1; yig[c++] = r; } }
      if (enD > pay) for (let k = 0; k < c; k++) p[yig[k]] = 1;
    }
    g.sdf = isaretliUzaklik(p, w, h);
  }
}

// En büyük parçayı bırak, içteki kapalı boşlukları doldur
export function temizle(iz, F, esikMm3 = 0) {
  const { nx, ny, nz, h } = iz, N = F.length, et = new Int32Array(N), yig = new Int32Array(N), xy = nx * ny; let no = 0, eb = 0, ebn = 0;
  const yay = (b, tur, id) => {
    let n = 0, i = 0; yig[n++] = b; et[b] = id;
    while (i < n) {
      const p = yig[i++], x = p % nx, y = ((p / nx) | 0) % ny, z = (p / xy) | 0;
      const git = q => { if (!et[q] && (F[q] > 0) === tur) { et[q] = id; yig[n++] = q; } };
      if (x) git(p - 1); if (x < nx - 1) git(p + 1); if (y) git(p - nx); if (y < ny - 1) git(p + nx); if (z) git(p - xy); if (z < nz - 1) git(p + xy);
    }
    return n;
  };
  for (let i = 0; i < N; i++) if (F[i] > 0 && !et[i]) { const n = yay(i, true, ++no); if (n > ebn) { ebn = n; eb = no; } }
  const disId = no + 1;
  for (let i = 0; i < N; i++) { const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / xy) | 0; if ((x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) && !et[i] && F[i] <= 0) yay(i, false, disId); }
  for (let i = 0; i < N; i++) if (F[i] > 0 ? et[i] !== eb : et[i] !== disId) F[i] = F[i] > 0 ? -Math.max(F[i], h * 0.5) : Math.max(-F[i], h * 0.5);
  return ebn * h ** 3;
}

export function sinirKutusu(iz, F) {
  const { nx, ny, nz, h, o } = iz, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) if (F[q] > 0) {
    const p = [o[0] + i * h, o[1] + j * h, o[2] + k * h]; for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], p[c]); b[c + 3] = Math.max(b[c + 3], p[c]); }
  }
  return b[0] > b[3] ? null : b;
}

function alanOku(iz, F, X, Y, Z) {
  const { nx, ny, nz, h, o } = iz, x = (X - o[0]) / h, y = (Y - o[1]) / h, z = (Z - o[2]) / h;
  if (!(x >= 0 && y >= 0 && z >= 0 && x < nx - 1 && y < ny - 1 && z < nz - 1)) return -1e3;
  const i = x | 0, j = y | 0, k = z | 0, a = x - i, b = y - j, c = z - k, q = (k * ny + j) * nx + i, xy = nx * ny;
  const s = r => (F[r] * (1 - a) + F[r + 1] * a) * (1 - b) + (F[r + nx] * (1 - a) + F[r + nx + 1] * a) * b;
  return s(q) * (1 - c) + s(q + xy) * c;
}
// Kabuğun bir kameradan derinlik haritası (0 = yok). Derinlik: kamera z'si.
export function kabukDerinlik(iz, F, kam) {
  const { w, h: H, R, t, f, cx, cy } = kam, D = new Float32Array(w * H), { h, o, nx, ny, nz } = iz;
  const C = [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])];
  const alt = o, ust = [o[0] + h * (nx - 1), o[1] + h * (ny - 1), o[2] + h * (nz - 1)];
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5 - cx) / f, v = (y + .5 - cy) / f, d = [R[0] * u + R[3] * v + R[6], R[1] * u + R[4] * v + R[7], R[2] * u + R[5] * v + R[8]];
    let a = 1, b = 1e9;
    for (let c = 0; c < 3; c++) { const p = (alt[c] - C[c]) / d[c], q = (ust[c] - C[c]) / d[c]; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
    if (a >= b) continue; const L = Math.hypot(u, v, 1), ad = h * 0.7 / L; let on = -1, s = a;
    while (s < b) {
      const g = alanOku(iz, F, C[0] + d[0] * s, C[1] + d[1] * s, C[2] + d[2] * s);
      if (g > 0) { if (on <= 0 && on > -900 && s > a) s -= ad * g / (g - on); D[y * w + x] = s; break; }
      on = g; s += g < -900 ? ad : Math.max(ad, -g * 0.7 / L);
    }
  }
  return D;
}

function kutuToplam(a, w, h, r, out, tmp) { // ayrılabilir kutu toplamı
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = 0; x < Math.min(r, w); x++) s += a[o + x]; for (let x = 0; x < w; x++) { if (x + r < w) s += a[o + x + r]; if (x - r - 1 >= 0) s -= a[o + x - r - 1]; tmp[o + x] = s; } }
  const s = new Float32Array(w);
  for (let y = 0; y < Math.min(r, h); y++) for (let x = 0; x < w; x++) s[x] += tmp[y * w + x];
  for (let y = 0; y < h; y++) { const e = (y + r) * w, c = (y - r - 1) * w, o = y * w; for (let x = 0; x < w; x++) { if (y + r < h) s[x] += tmp[e + x]; if (y - r - 1 >= 0) s[x] -= tmp[c + x]; out[o + x] = s[x]; } }
}

export function komsuSec(kamlar, r, adet = 4, hedef = 14) {
  const yer = k => { const { R, t } = k; return [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])]; };
  const a = yer(kamlar[r]), l = [];
  kamlar.forEach((k, i) => { if (i === r) return; const b = yer(k), g = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))) * 180 / Math.PI; if (hedef ? g > 4 && g < 45 : g < 50) l.push([Math.abs(g - hedef), i]); });
  return l.sort((p, q) => p[0] - q[0]).slice(0, adet).map(p => p[1]);
}

/* Kabuk yüzeyinden içeri doğru süpürme + ZNCC + 4 yönlü SGM.
   gor[i]: {kam, gri(Uint8), disarda(Uint8: silüetin >2,5 px dışı)}. Dönen: {D (mm, 0=yok), G (0..1 güven)} */
export function derinlik(gor, r, kom, D0, enDerin) {
  const { kam, gri } = gor[r], { w, h, f, cx, cy, R, t } = kam, n = w * h, WR = 3, WN = (2 * WR + 1) ** 2;
  let oz = 0, on = 0; for (let i = 0; i < n; i++) if (D0[i]) { oz += D0[i]; on++; }
  const D = new Float32Array(n), G = new Float32Array(n); if (on < 50 || !kom.length) return { D, G };
  oz /= on;
  // bağıl dönüşümler
  const bag = kom.map(j => { const k = gor[j].kam, A = k.R, Q = new Array(9), tt = [0, 0, 0]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) Q[a * 3 + b] = A[a * 3] * R[b * 3] + A[a * 3 + 1] * R[b * 3 + 1] + A[a * 3 + 2] * R[b * 3 + 2]; for (let a = 0; a < 3; a++) tt[a] = k.t[a] - (Q[a * 3] * t[0] + Q[a * 3 + 1] * t[1] + Q[a * 3 + 2] * t[2]); return { Q, tt, k, I: gor[j].gri, D: gor[j].disarda }; });
  // adım: ~14° tabanda 0,6 piksel
  let adim = 0.6 * oz / f / Math.sin(14 * Math.PI / 180); const once = 3, S = Math.max(16, Math.min(72, Math.ceil(enDerin / adim) + once)); adim = Math.max(adim, enDerin / (S - once) * 0.7);
  const dx0 = new Float32Array(n), dy0 = new Float32Array(n);
  for (let i = 0; i < n; i++) { dx0[i] = ((i % w) + .5 - cx) / f; dy0[i] = (((i / w) | 0) + .5 - cy) / f; }
  const mas = new Float32Array(n); for (let i = 0; i < n; i++) mas[i] = D0[i] ? 1 : 0;
  // yakındaki kabuk derinliğiyle dış pikselleri doldurma yok: pencere yalnız maskeli pikselleri sayar
  const tmp = new Float32Array(n), sN = new Float32Array(n), sA = new Float32Array(n), sAA = new Float32Array(n), a1 = new Float32Array(n), b1 = new Float32Array(n), ab = new Float32Array(n), bb = new Float32Array(n), sB = new Float32Array(n), sAB = new Float32Array(n), sBB = new Float32Array(n), gm = new Float32Array(n);
  const px = []; for (let i = 0; i < n; i++) if (mas[i]) px.push(i); const PX = Int32Array.from(px);
  const C = new Uint8Array(n * S).fill(200), en1 = new Float32Array(n), en2 = new Float32Array(n), dis = new Uint8Array(n);
  for (let s = 0; s < S; s++) {
    en1.fill(-1); en2.fill(-1); dis.fill(0);
    for (const { Q, tt, k, I, D: S2 } of bag) {
      a1.fill(0); b1.fill(0); ab.fill(0); bb.fill(0); gm.fill(0);
      for (let q = 0; q < PX.length; q++) {
        const i = PX[q], d = D0[i] + (s - once) * adim, X = dx0[i] * d, Y = dy0[i] * d;
        const z = Q[6] * X + Q[7] * Y + Q[8] * d + tt[2], u = k.f * (Q[0] * X + Q[1] * Y + Q[2] * d + tt[0]) / z + k.cx - .5, v = k.f * (Q[3] * X + Q[4] * Y + Q[5] * d + tt[1]) / z + k.cy - .5;
        if (!(u >= 0 && v >= 0 && u < k.w - 1 && v < k.h - 1)) continue;
        const x = u | 0, y = v | 0, a = u - x, b = v - y, o = y * k.w + x;
        if (S2[o]) dis[i]++;
        const B = (I[o] * (1 - a) + I[o + 1] * a) * (1 - b) + (I[o + k.w] * (1 - a) + I[o + k.w + 1] * a) * b, A = gri[i];
        gm[i] = 1; a1[i] = A; b1[i] = B; ab[i] = A * B; bb[i] = B * B; tmp[i] = 0;
      }
      kutuToplam(gm, w, h, WR, sN, tmp); kutuToplam(a1, w, h, WR, sA, tmp); kutuToplam(b1, w, h, WR, sB, tmp); kutuToplam(ab, w, h, WR, sAB, tmp); kutuToplam(bb, w, h, WR, sBB, tmp);
      for (let q = 0; q < PX.length; q++) { const i = PX[q]; a1[i] *= a1[i]; } kutuToplam(a1, w, h, WR, sAA, tmp);
      for (let q = 0; q < PX.length; q++) {
        const i = PX[q], N = sN[i]; if (N < WN * 0.5 || !gm[i]) continue;
        const va = sAA[i] / N - (sA[i] / N) ** 2, vb = sBB[i] / N - (sB[i] / N) ** 2;
        // düz (dokusuz) bölgede gürültü sabiti ZNCC'yi sıfıra çeker
        const c = (sAB[i] / N - sA[i] * sB[i] / N / N) / Math.sqrt((Math.max(0, va) + 6) * (Math.max(0, vb) + 6));
        if (c > en1[i]) { en2[i] = en1[i]; en1[i] = c; } else if (c > en2[i]) en2[i] = c;
      }
    }
    for (let q = 0; q < PX.length; q++) {
      const i = PX[q]; let c = en2[i] > -1 ? (en1[i] * 0.55 + en2[i] * 0.45) : en1[i] - 0.25;
      let m = (1 - Math.max(0, c)) * 150; if (dis[i]) m += 40 * dis[i]; // başka bir silüetin dışına düşüyor
      C[i * S + s] = Math.min(255, m);
    }
  }
  // SGM
  const T = new Uint16Array(n * S), P1 = 7, P2 = 45, L0 = new Uint16Array(w * S), son = new Uint16Array(S);
  const adimla = (i, p, Lp, lo, Lc, co) => { // Lp: önceki yolun maliyeti (null: başlangıç)
    if (!Lp) { for (let s = 0; s < S; s++) { const v = C[i * S + s]; Lc[co + s] = v; T[i * S + s] += v; } return; }
    let m = 65535; for (let s = 0; s < S; s++) if (Lp[lo + s] < m) m = Lp[lo + s];
    // kabuk derinlikleri komşu piksellerde farklı: kaydırarak gerçek derinliği karşılaştır
    const kay = Math.max(-S, Math.min(S, Math.round((D0[i] - D0[p]) / adim)));
    for (let s = 0; s < S; s++) {
      const q = s + kay; let e = m + P2, v;
      if (q >= 0 && q < S) { v = Lp[lo + q]; if (v < e) e = v; }
      if (q > 0 && q <= S) { v = Lp[lo + q - 1] + P1; if (v < e) e = v; }
      if (q >= -1 && q < S - 1) { v = Lp[lo + q + 1] + P1; if (v < e) e = v; }
      const c = C[i * S + s] + e - m; Lc[co + s] = c; T[i * S + s] += c;
    }
  };
  const bir = [new Uint16Array(S), son];
  for (let yon = 0; yon < 2; yon++) {
    for (let y = 0; y < h; y++) { let c = 0, var_ = false; for (let xx = 0; xx < w; xx++) { const x = yon ? w - 1 - xx : xx, i = y * w + x; if (!mas[i]) { var_ = false; continue; } const p = yon ? i + 1 : i - 1; adimla(i, p, var_ ? bir[c] : null, 0, bir[c ^ 1], 0); c ^= 1; var_ = true; } }
    let A = L0.slice(), B = L0.slice();
    for (let yy = 0; yy < h; yy++) { const y = yon ? h - 1 - yy : yy; for (let x = 0; x < w; x++) { const i = y * w + x; if (!mas[i]) continue; const p = yon ? i + w : i - w; adimla(i, p, yy && mas[p] ? A : null, x * S, B, x * S); } [A, B] = [B, A]; }
  }
  for (let q = 0; q < PX.length; q++) {
    const i = PX[q], o = i * S; let e = 65535, b = 0; for (let s = 0; s < S; s++) if (T[o + s] < e) { e = T[o + s]; b = s; }
    if (b === 0 || b === S - 1) continue;
    let e2 = 65535; for (let s = 0; s < S; s++) if (Math.abs(s - b) > 2 && T[o + s] < e2) e2 = T[o + s];
    const p = T[o + b - 1], r2 = T[o + b + 1], pay = p + r2 - 2 * e, ince = pay > 0 ? (p - r2) / (2 * pay) : 0;
    const uy = 1 - C[o + b] / 150, tek = (e2 - e) / 60; if (uy < 0.45 || tek < 0.12) continue;
    D[i] = D0[i] + (b - once + ince) * adim; G[i] = Math.min(1, (uy - 0.35) * 1.8) * Math.min(1, tek);
  }
  return { D, G, adim };
}

// Diğer derinlik haritalarıyla tutarlı olmayan pikselleri ele
export function tutarlilik(gor, har, r, kom, tol) {
  const { kam } = gor[r], { D, G } = har[r], { w, h, f, cx, cy, R, t } = kam, Y = new Float32Array(D.length);
  for (let i = 0; i < D.length; i++) {
    const d = D[i]; if (!d) continue;
    const x = ((i % w) + .5 - cx) / f * d - t[0], y = (((i / w) | 0) + .5 - cy) / f * d - t[1], z = d - t[2];
    const X = R[0] * x + R[3] * y + R[6] * z, Yy = R[1] * x + R[4] * y + R[7] * z, Z = R[2] * x + R[5] * y + R[8] * z; let uy = 0, ters = 0;
    for (const j of kom) {
      const k = gor[j].kam, [u, v, zz] = izdusum(k, X, Yy, Z), q = (v | 0) * k.w + (u | 0); if (u < 0 || v < 0 || u >= k.w || v >= k.h) continue;
      const e = har[j].D[q]; if (!e) continue; if (Math.abs(e - zz) < tol) uy++; else if (e > zz + 2 * tol) ters++;
    }
    if (uy >= 2 && uy > ters) Y[i] = G[i] * Math.min(1, 0.4 + 0.2 * uy);
  }
  return Y;
}

// Derinlikleri kabukla birleştir
export function birlestir(iz, F, gor, har, mu) {
  const { nx, ny, nz, h, o } = iz, out = new Float32Array(F.length), xy = nx * ny;
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
    const f0 = F[q]; if (f0 < -mu) { out[q] = -mu; continue; }
    const X = o[0] + i * h, Y = o[1] + j * h, Z = Math.max(0.01, o[2] + k * h); let W = 0, S = 0;
    for (let g = 0; g < gor.length; g++) {
      const c = gor[g].kam, R = c.R, t = c.t, z = R[6] * X + R[7] * Y + R[8] * Z + t[2];
      const u = c.f * (R[0] * X + R[1] * Y + R[2] * Z + t[0]) / z + c.cx - .5, v = c.f * (R[3] * X + R[4] * Y + R[5] * Z + t[1]) / z + c.cy - .5;
      if (!(u >= 0 && v >= 0 && u < c.w - 1 && v < c.h - 1)) continue;
      const x = u | 0, y = v | 0, p = y * c.w + x, D = har[g].D, A = har[g].Y, a = u - x, b = v - y; let ws = 0, ds = 0, as = 0, mn = 1e9, mx = 0;
      for (const [r, m] of [[p, (1 - a) * (1 - b)], [p + 1, a * (1 - b)], [p + c.w, (1 - a) * b], [p + c.w + 1, a * b]]) if (A[r] > 0) { ws += m; ds += m * D[r]; as += m * A[r]; if (D[r] < mn) mn = D[r]; if (D[r] > mx) mx = D[r]; }
      if (ws < 0.4 || mx - mn > mu) continue;
      const s = z - ds / ws; // + : gözlenen yüzeyin arkasında (içeride)
      if (s > mu) continue;
      // yüzeyin uzak önünden geçen ışın zayıf kanıttır: tek yanlış derinlik ince duvarı delmesin
      const w = as / ws * (s < -mu ? 0.35 : 1); W += w; S += w * Math.max(-mu, s);
    }
    const kab = Math.min(mu, f0), w0 = 0.35; let v = (S + w0 * kab) / (W + w0);
    out[q] = Math.min(v, f0 + 0.3 * h);
  }
  return out;
}

export function alanYumusat(iz, F, tur) { // 3B binom; z'de taban katmanı ayrı ele alınır
  const { nx, ny, nz } = iz, xy = nx * ny; let A = F, B = new Float32Array(F.length);
  for (let t = 0; t < tur; t++) for (const [ad, n, adim] of [[0, nx, 1], [1, ny, nx], [2, nz, xy]]) {
    for (let q = 0; q < A.length; q++) { const c = ad === 0 ? q % nx : ad === 1 ? ((q / nx) | 0) % ny : (q / xy) | 0; B[q] = (A[c > (ad === 2 ? 1 : 0) ? q - adim : q] + 2 * A[q] + A[c < n - 1 ? q + adim : q]) / 4; }
    [A, B] = [B, A];
  }
  return A;
}
// Kenarları kapat: taban z=0'da düz, diğer yüzler dış
export function kapat(iz, F) {
  const { nx, ny, nz, h } = iz, xy = nx * ny;
  for (let i = 0; i < xy; i++) { F[i] = F[i + xy] > 0 ? -F[i + xy] : Math.min(F[i + xy], -1e-3); F[(nz - 1) * xy + i] = Math.min(F[(nz - 1) * xy + i], -h / 2); }
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) for (const i of [0, nx - 1]) { const q = (k * ny + j) * nx + i; F[q] = Math.min(F[q], -h / 2); } for (let i = 0; i < nx; i++) for (const j of [0, ny - 1]) { const q = (k * ny + j) * nx + i; F[q] = Math.min(F[q], -h / 2); } }
  return F;
}
