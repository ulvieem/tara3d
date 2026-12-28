// Temiz zemin mozaiği: nesne sabit, masa düzlemi (z=0) her karede aynı. Düzlem noktalarının
// kareler arası ortancası nesnesiz zemini verir; kareden farklı görünen piksel nesnedir.
// Nesnenin zemine düşen gölgesi de mozaikte olduğundan ayrıca ayıklamak gerekmez.
import { izdusum } from './kirp.js';
export const ZN = 440, ADIM = 1.25; // 550 mm kare

// Tam kareden düzlem örneği. renk[3i]=0,0,0 ve gec=0: görülmüyor
export function zeminOrnekle(src, W, H, K, poz, mx, my) {
  const rgb = new Uint8Array(ZN * ZN * 3), gec = new Uint8Array(ZN * ZN), s = Math.max(W, H), { R, t } = poz;
  const cz = -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2]);
  for (let j = 0; j < ZN; j++) for (let i = 0; i < ZN; i++) {
    const X = mx + (i + .5 - ZN / 2) * ADIM, Y = my + (j + .5 - ZN / 2) * ADIM, z = R[6] * X + R[7] * Y + t[2]; if (z < 30) continue;
    // çok yatık bakışta tek piksel santimlerce zemini kaplar
    if (z * z / (K[0] * s * cz) > 3) continue;
    const u = (R[0] * X + R[1] * Y + t[0]) / z, v = (R[3] * X + R[4] * Y + t[1]) / z, d = 1 + K[1] * (u * u + v * v); if (Math.abs(u) > 1 || Math.abs(v) > 1) continue;
    const x = Math.round((K[0] * u * d + K[2]) * s + W / 2 - .5), y = Math.round((K[0] * v * d + K[3]) * s + H / 2 - .5);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    const o = (y * W + x) * 4, q = j * ZN + i, W4 = W * 4;
    for (let c = 0; c < 3; c++) rgb[q * 3 + c] = (2 * src[o + c] + src[o + c - 4] + src[o + c + 4] + src[o + c - W4] + src[o + c + W4]) / 6;
    gec[q] = 1;
  }
  return { rgb, gec };
}

const ortanca = (a, n) => { const b = a.subarray(0, n).sort(); return n & 1 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2; };

/* gor[i]: {kam,p,zem} -> mozaik {renk, sap (sapma), n}. Kare kazançları işlenmiş olarak gor[i].kaz'a yazılır. */
export function mozaik(gor, mx, my) {
  const N = ZN * ZN, n = gor.length;
  // nesne olması muhtemel örnekleri at
  for (const g of gor) for (let q = 0; q < N; q++) if (g.zem.gec[q]) {
    const [u, v] = izdusum(g.kam, mx + ((q % ZN) + .5 - ZN / 2) * ADIM, my + (((q / ZN) | 0) + .5 - ZN / 2) * ADIM, 0), x = u | 0, y = v | 0;
    if (u >= 0 && v >= 0 && x < g.kam.w && y < g.kam.h && g.p[y * g.kam.w + x] > 0.25) g.zem.gec[q] = 2;
  }
  const renk = new Float32Array(N * 3), sap = new Float32Array(N), say = new Uint8Array(N), b = new Float32Array(n), kaz = gor.map(() => [1, 1, 1]);
  for (let tur = 0; tur < 2; tur++) {
    for (let q = 0; q < N; q++) {
      let m = 0; for (let g = 0; g < n; g++) if (gor[g].zem.gec[q] === 1) m++; say[q] = m; if (m < 4) continue; let e = 0;
      for (let c = 0; c < 3; c++) { let k = 0; for (let g = 0; g < n; g++) if (gor[g].zem.gec[q] === 1) b[k++] = gor[g].zem.rgb[q * 3 + c] * kaz[g][c]; const o = ortanca(b, k); renk[q * 3 + c] = o; for (let i = 0; i < k; i++) b[i] = Math.abs(b[i] - o); e = Math.max(e, ortanca(b, k)); }
      sap[q] = e;
    }
    // pozlama/beyaz ayarı farkı: kare başına kanal kazancı
    if (!tur) gor.forEach((g, i) => { for (let c = 0; c < 3; c++) { const l = []; for (let q = 0; q < N; q += 7) if (g.zem.gec[q] === 1 && say[q] >= 4) { const v = g.zem.rgb[q * 3 + c]; if (v > 40 && v < 245) l.push(renk[q * 3 + c] / v); } if (l.length > 100) { l.sort((a, d) => a - d); kaz[i][c] = Math.min(1.6, Math.max(0.6, l[l.length >> 1])); } } });
  }
  // yerel aralık: hizalama hatasına (kâğıt/işaret kenarları) dayanıklılık
  const alt = new Float32Array(N * 3), ust = new Float32Array(N * 3), ok = new Uint8Array(N);
  for (let y = 1; y < ZN - 1; y++) for (let x = 1; x < ZN - 1; x++) {
    const q = y * ZN + x; let iyi = true, s = 0;
    for (let c = 0; c < 3; c++) { let a = 1e9, e = -1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const r = q + j * ZN + i; if (say[r] < 4) { iyi = false; continue; } const v = renk[r * 3 + c]; if (v < a) a = v; if (v > e) e = v; if (sap[r] > s) s = sap[r]; } alt[q * 3 + c] = a; ust[q * 3 + c] = e; }
    ok[q] = iyi && s < 22 ? 1 : 0;
  }
  return { alt, ust, sap, ok, kaz, mx, my, renk };
}

// Tüm karelerin ortak renk modeli: log(nesne/arka plan) tablosu. Kazançla eşitlenmiş RGB, 24 bölme.
const RB = 24, rk = (r, g, b) => (Math.min(RB - 1, r * RB / 256 | 0) * RB + Math.min(RB - 1, g * RB / 256 | 0)) * RB + Math.min(RB - 1, b * RB / 256 | 0);
export function renkModeli(gor, kaz) {
  let A = new Float32Array(RB ** 3), B = new Float32Array(RB ** 3);
  gor.forEach((g, i) => { const k = kaz[i]; for (let q = 0; q < g.p.length; q++) { const p = g.p[q]; if (!g.gecerli[q] || (p > 0.1 && p < 0.9)) continue; (p >= 0.9 ? A : B)[rk(g.ham[q * 3] * k[0], g.ham[q * 3 + 1] * k[1], g.ham[q * 3 + 2] * k[2])]++; } });
  const yay = H => { for (const ad of [1, RB, RB * RB]) { const Y = new Float32Array(H.length); for (let i = 0; i < H.length; i++) { const c = (i / ad | 0) % RB; Y[i] = H[i] * .5 + (c ? H[i - ad] : H[i]) * .25 + (c < RB - 1 ? H[i + ad] : H[i]) * .25; } H = Y; } let t = 0; for (const v of H) t += v; return H.map(v => v / t); };
  A = yay(A); B = yay(B); const e = 2e-5;
  return Float32Array.from(A, (a, i) => Math.max(-2.5, Math.min(2.5, Math.log((a + e) / (B[i] + e)))));
}

// g.kan: zemin + renk kanıtı (log olasılık oranı, ayırıcıdan bağımsız)
export function kanitla(g, i, M, renk) {
  const { kam, ham } = g, { w, h, f, cx, cy, R, t } = kam, L = new Float32Array(w * h), kaz = M.kaz[i];
  const C = [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, u = (x + .5 - cx) / f, v = (y + .5 - cy) / f, dz = R[2] * u + R[5] * v + R[8], c0 = ham[q * 3] * kaz[0], c1 = ham[q * 3 + 1] * kaz[1], c2 = ham[q * 3 + 2] * kaz[2];
    const re = renk[rk(c0, c1, c2)]; let e = re * 0.8;
    if (dz < -1e-3) {
      const s = -C[2] / dz, X = C[0] + s * (R[0] * u + R[3] * v + R[6]), Y = C[1] + s * (R[1] * u + R[4] * v + R[7]);
      const a = Math.floor((X - M.mx) / ADIM + ZN / 2), b = Math.floor((Y - M.my) / ADIM + ZN / 2);
      if (a >= 0 && b >= 0 && a < ZN && b < ZN && M.ok[b * ZN + a]) {
        const o = (b * ZN + a) * 3, fark = Math.max(0, M.alt[o] - c0, c0 - M.ust[o]) + Math.max(0, M.alt[o + 1] - c1, c1 - M.ust[o + 1]) + Math.max(0, M.alt[o + 2] - c2, c2 - M.ust[o + 2]);
        const k = fark / (14 + 3 * M.sap[o / 3]); // ~1: belirsiz
        // zemine benzemek, ancak nesne zeminden ayırt edilebilir renkteyse arka plan kanıtıdır
        e += k > 1 ? Math.min(5, (k - 1) * 2.2) : (k - 1) * 2 * Math.max(0, Math.min(1, -re / 1.2));
      }
    }
    L[q] = e;
  }
  g.kan = kenarliYumusat(L, g.rgb, w, h);
}
export function birlesikP(g) {
  const L = Float32Array.from(g.p, (p, q) => Math.log((p + .02) / (1.02 - p)) + g.kan[q]);
  return kenarliYumusat(L, g.rgb, g.kam.w, g.kam.h).map(v => 1 / (1 + Math.exp(-v)));
}

// Renge duyarlı yumuşatma (yönlendirilmiş ağırlıklı ortalama, 2 tur)
export function kenarliYumusat(L, rgb, w, h) {
  let A = L, B = new Float32Array(L.length); const lut = Float32Array.from({ length: 766 }, (_, i) => Math.exp(-i / 28));
  for (let tur = 0; tur < 3; tur++) {
    const ad = tur === 0 ? 2 : 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = y * w + x; let s = A[q], W = 1;
      for (let j = -ad; j <= ad; j += ad) for (let i = -ad; i <= ad; i += ad) { if ((!i && !j) || x + i < 0 || x + i >= w || y + j < 0 || y + j >= h) continue; const r = q + j * w + i, k = lut[Math.abs(rgb[q * 3] - rgb[r * 3]) + Math.abs(rgb[q * 3 + 1] - rgb[r * 3 + 1]) + Math.abs(rgb[q * 3 + 2] - rgb[r * 3 + 2]) | 0]; s += k * A[r]; W += k; }
      B[q] = s / W;
    }
    [A, B] = [B, A];
  }
  return A;
}

/* Matsız mod: kırpıntıdaki hangi pikseller zemin düzleminin kendisi? Mozaik kareye izdüşürülür, küçük
   kaymalara izin veren yama farkı alınır (kâğıt kıvrılması). Dönen: 0 bilinmiyor, 1 zemin, 2 zemin değil. */
export function zeminBul(rgb, kam, M, gecerli) {
  const { w, h, f, cx, cy, R, t } = kam, n = w * h, Z = new Float32Array(n * 3), var_ = new Uint8Array(n), snr = new Float32Array(n), kaz = [1, 1, 1];
  const C = [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, u = (x + .5 - cx) / f, v = (y + .5 - cy) / f, dz = R[2] * u + R[5] * v + R[8]; if (dz > -1e-3 || !gecerli[q]) continue;
    const s = -C[2] / dz, X = (C[0] + s * (R[0] * u + R[3] * v + R[6]) - M.mx) / ADIM + ZN / 2 - .5, Y = (C[1] + s * (R[1] * u + R[4] * v + R[7]) - M.my) / ADIM + ZN / 2 - .5, a = Math.floor(X), b = Math.floor(Y);
    if (a < 0 || b < 0 || a >= ZN - 1 || b >= ZN - 1) continue; const o = b * ZN + a; if (!M.ok[o] || !M.ok[o + 1] || !M.ok[o + ZN] || !M.ok[o + ZN + 1]) continue;
    const e = X - a, g = Y - b; var_[q] = 1; snr[q] = M.sap[o]; for (let c = 0; c < 3; c++) Z[q * 3 + c] = (M.renk[o * 3 + c] * (1 - e) + M.renk[o * 3 + 3 + c] * e) * (1 - g) + (M.renk[(o + ZN) * 3 + c] * (1 - e) + M.renk[(o + ZN) * 3 + 3 + c] * e) * g;
  }
  for (let c = 0; c < 3; c++) { const l = []; for (let q = 0; q < n; q += 5) if (var_[q] && rgb[q * 3 + c] > 30 && rgb[q * 3 + c] < 245) l.push(Z[q * 3 + c] / rgb[q * 3 + c]); if (l.length > 80) { l.sort((a, b) => a - b); kaz[c] = Math.min(1.7, Math.max(0.6, l[l.length >> 1])); } }
  // yerel ortalama (kutu) farkları
  const r = 3, en = new Float32Array(n).fill(1e9), D = new Float32Array(n), S = new Float64Array((w + 1) * (h + 1)), A = new Float64Array((w + 1) * (h + 1));
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const q = y * w + x, X = x + dx, Y = y + dy, o = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && var_[o]) { a += Math.abs(rgb[q * 3] * kaz[0] - Z[o * 3]) + Math.abs(rgb[q * 3 + 1] * kaz[1] - Z[o * 3 + 1]) + Math.abs(rgb[q * 3 + 2] * kaz[2] - Z[o * 3 + 2]); b++; } const i = (y + 1) * (w + 1) + x + 1; S[i] = S[i - w - 1] + a; A[i] = A[i - w - 1] + b; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1), W = w + 1, m = A[d * W + c] - A[b * W + c] - A[d * W + a] + A[b * W + a]; if (m < 12) continue; const v = (S[d * W + c] - S[b * W + c] - S[d * W + a] + S[b * W + a]) / m, q = y * w + x; if (v < en[q]) en[q] = v; }
  }
  // yazılı zeminde bulanıklık farkı kaçınılmaz: eşik mozaiğin yerel oynaklığıyla büyür
  const out = new Uint8Array(n); for (let q = 0; q < n; q++) if (gecerli[q] && en[q] < 1e8) out[q] = en[q] < 34 + 3 * Math.min(12, snr[q]) ? 1 : 2; return out;
}
// Zemin olduğu bilinen pikselleri tek renge boya
export function zemineBoya(rgb, sinif) { const o = [0, 0, 0]; let n = 0; for (let q = 0; q < sinif.length; q++) if (sinif[q] === 1) { for (let c = 0; c < 3; c++) o[c] += rgb[q * 3 + c]; n++; } if (n) for (let q = 0; q < sinif.length; q++) if (sinif[q] === 1) for (let c = 0; c < 3; c++) rgb[q * 3 + c] = o[c] / n; }
