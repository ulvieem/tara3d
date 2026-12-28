// Kamera pozu ve öz kalibrasyon. Kamera: x sağ, y aşağı, z ileri. X_k = R X + t
import { ISARETLER } from './mat.js';

export function coz(A, b, n) { // Gauss eleme; A satır öncelikli (bozulur)
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r;
    if (Math.abs(A[p * n + c]) < 1e-14) return null;
    if (p !== c) { for (let k = c; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / A[c * n + c]; if (!f) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k]; b[r] -= f * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k]; x[r] = s / A[r * n + r]; }
  return x;
}

// Düzlem -> görüntü homografisi. Görüntü noktaları önce (x-cx)/s ile ölçeklenmiş olmalı.
export function homografi(P, Q) {
  const A = new Float64Array(64), b = new Float64Array(8), S = 100;
  for (let i = 0; i < P.length; i++) {
    const X = P[i][0] / S, Y = P[i][1] / S, [u, v] = Q[i];
    for (const [r, d] of [[[X, Y, 1, 0, 0, 0, -u * X, -u * Y], u], [[0, 0, 0, X, Y, 1, -v * X, -v * Y], v]])
      for (let j = 0; j < 8; j++) { b[j] += r[j] * d; for (let k = 0; k < 8; k++) A[j * 8 + k] += r[j] * r[k]; }
  }
  const h = coz(A, b, 8); if (!h) return null;
  return [h[0] / S, h[1] / S, h[2], h[3] / S, h[4] / S, h[5], h[6] / S, h[7] / S, 1];
}

export function rodrigues(r) {
  const t = Math.hypot(r[0], r[1], r[2]);
  if (t < 1e-12) return [1, -r[2], r[1], r[2], 1, -r[0], -r[1], r[0], 1];
  const x = r[0] / t, y = r[1] / t, z = r[2] / t, c = Math.cos(t), s = Math.sin(t), C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
export function carp(A, B) { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; }

function pozH(H, f) { // H: ölçekli görüntü koordinatında
  const a = [H[0] / f, H[3] / f, H[6]], b = [H[1] / f, H[4] / f, H[7]], c = [H[2] / f, H[5] / f, H[8]];
  let L = (Math.hypot(...a) + Math.hypot(...b)) / 2; if (c[2] < 0) L = -L;
  let r1 = a.map(v => v / L), r2 = b.map(v => v / L); const t = c.map(v => v / L);
  const n1 = Math.hypot(...r1), n2 = Math.hypot(...r2); r1 = r1.map(v => v / n1); r2 = r2.map(v => v / n2);
  const p = r1.map((v, i) => v + r2[i]), q = r1.map((v, i) => v - r2[i]), np = Math.hypot(...p) * Math.SQRT2, nq = Math.hypot(...q) * Math.SQRT2;
  r1 = p.map((v, i) => v / np + q[i] / nq); r2 = p.map((v, i) => v / np - q[i] / nq);
  const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  return { R: [r1[0], r2[0], r3[0], r1[1], r2[1], r3[1], r1[2], r2[2], r3[2]], t };
}

// Görüntü başına gözlem: {w,h,isaretler} -> nokta listeleri (ölçek: uzun kenar)
function noktalar(g) {
  const s = Math.max(g.w, g.h), P = [], Q = [];
  for (const m of g.isaretler) for (let k = 0; k < 4; k++) { P.push(ISARETLER[m.id].koseler[k]); Q.push([(m.k[k][0] - g.w / 2) / s, (m.k[k][1] - g.h / 2) / s]); }
  return { P, Q, s };
}

function izdus(K, R, t, X, Y, o) { // K=[f,k1,cx,cy]
  const x = R[0] * X + R[1] * Y + t[0], y = R[3] * X + R[4] * Y + t[1], z = R[6] * X + R[7] * Y + t[2];
  const u = x / z, v = y / z, r = 1 + K[1] * (u * u + v * v);
  o[0] = K[0] * u * r + K[2]; o[1] = K[0] * v * r + K[3];
}

/* Tüm karelerin pozunu ve ortak odak/bozulmayı birlikte çözer (Schur tamamlayıcılı LM).
   Dönen: {K:[f,k1,cx,cy] (uzun kenar=1 ölçeğinde), pozlar:[{R,t,hata}|null]} ; hata piksel */
export function kalibre(goruntuler, { f0 = 0.76, sabitK = null } = {}) {
  const V = goruntuler.map(g => { if (g.isaretler.length < 2) return null; const n = noktalar(g), H = homografi(n.P, n.Q); return H && { ...n, H }; });
  const gecer = V.filter(Boolean); if (!gecer.length) return { K: [f0, 0, 0, 0], pozlar: V };
  let K = sabitK ? [...sabitK] : [f0, 0, 0, 0];
  if (!sabitK) { // düzlemsel homografilerden odak: w = diag(1/f²,1/f²,1)
    let a = 0, b = 0;
    for (const { H, P } of gecer) {
      if (P.length < 16) continue;
      const s = 1 / (H[0] * H[0] + H[3] * H[3] + H[1] * H[1] + H[4] * H[4]);
      const e = [[(H[0] * H[1] + H[3] * H[4]) * s, H[6] * H[7] * s], [(H[0] ** 2 + H[3] ** 2 - H[1] ** 2 - H[4] ** 2) * s, (H[6] ** 2 - H[7] ** 2) * s]];
      for (const [p, q] of e) { a += p * p; b += p * q; }
    }
    const f = Math.sqrt(-a / b); if (f > 0.45 && f < 3) K[0] = f;
  }
  for (const v of gecer) Object.assign(v, pozH(v.H, K[0]));
  const ayni = goruntuler.every(g => g.w === goruntuler[0].w && g.h === goruntuler[0].h);
  const nk = sabitK ? 0 : gecer.length < 6 ? 1 : ayni ? 4 : 2, G = nk;
  const adimlar = [1e-5, 1e-4, 1e-5, 1e-5], o1 = [0, 0], o2 = [0, 0], delta = 1.0;
  const maliyet = (K, Z) => { let c = 0; Z.forEach((v) => { for (let i = 0; i < v.P.length; i++) { izdus(K, v.R, v.t, v.P[i][0], v.P[i][1], o1); const e = Math.hypot(o1[0] - v.Q[i][0], o1[1] - v.Q[i][1]) * v.s; c += e < delta ? e * e : 2 * delta * e - delta * delta; } }); return c + onsel(K); };
  // zayıf ön bilgi: merkez kayması ve bozulma küçüktür
  const wo = [0, 1 / 0.1 ** 2, 1 / 0.01 ** 2, 1 / 0.01 ** 2], onsel = K => wo.reduce((s, w, i) => s + w * K[i] * K[i], 0);
  let lam = 1e-3, eski = maliyet(K, gecer);
  for (let it = 0; it < 40; it++) {
    const U = new Float64Array(G * G), bg = new Float64Array(G);
    for (let i = 0; i < G; i++) { U[i * G + i] += wo[i]; bg[i] -= wo[i] * K[i]; }
    const blok = gecer.map(v => {
      const A = new Float64Array(36), B = new Float64Array(6 * G), b = new Float64Array(6), J = new Float64Array(2 * (6 + G));
      const Rk = []; for (let a = 0; a < 3; a++) { const r = [0, 0, 0]; r[a] = 1e-6; Rk.push(carp(rodrigues(r), v.R)); }
      for (let i = 0; i < v.P.length; i++) {
        const [X, Y] = v.P[i], N = 6 + G; izdus(K, v.R, v.t, X, Y, o1);
        const ex = (v.Q[i][0] - o1[0]) * v.s, ey = (v.Q[i][1] - o1[1]) * v.s, e = Math.hypot(ex, ey), w = e < delta ? 1 : delta / e;
        for (let a = 0; a < N; a++) {
          let h;
          if (a < 3) { h = 1e-6; izdus(K, Rk[a], v.t, X, Y, o2); }
          else if (a < 6) { h = 1e-4; const t = [...v.t]; t[a - 3] += h; izdus(K, v.R, t, X, Y, o2); }
          else { h = adimlar[a - 6]; const k = [...K]; k[a - 6] += h; izdus(k, v.R, v.t, X, Y, o2); }
          J[a] = (o2[0] - o1[0]) / h * v.s; J[N + a] = (o2[1] - o1[1]) / h * v.s;
        }
        for (let a = 0; a < 6; a++) { for (let c = 0; c < 6; c++) A[a * 6 + c] += w * (J[a] * J[c] + J[N + a] * J[N + c]); for (let c = 0; c < G; c++) B[a * G + c] += w * (J[a] * J[6 + c] + J[N + a] * J[N + 6 + c]); b[a] += w * (J[a] * ex + J[N + a] * ey); }
        for (let a = 0; a < G; a++) { for (let c = 0; c < G; c++) U[a * G + c] += w * (J[6 + a] * J[6 + c] + J[N + 6 + a] * J[N + 6 + c]); bg[a] += w * (J[6 + a] * ex + J[N + 6 + a] * ey); }
      }
      return { A, B, b };
    });
    let iyi = false, bitti = false;
    for (let d = 0; d < 8 && !iyi; d++) {
      const S = Float64Array.from(U), sb = Float64Array.from(bg); for (let i = 0; i < G; i++) S[i * G + i] *= 1 + lam;
      const ters = [];
      for (const { A, B, b } of blok) {
        const T = new Float64Array(6 * (G + 1));
        for (let c = 0; c <= G; c++) { const M = Float64Array.from(A), y = new Float64Array(6); for (let i = 0; i < 6; i++) { M[i * 7] *= 1 + lam; y[i] = c < G ? B[i * G + c] : b[i]; } const x = coz(M, y, 6); if (x) for (let i = 0; i < 6; i++) T[i * (G + 1) + c] = x[i]; }
        for (let a = 0; a < G; a++) { for (let c = 0; c < G; c++) for (let i = 0; i < 6; i++) S[a * G + c] -= B[i * G + a] * T[i * (G + 1) + c]; for (let i = 0; i < 6; i++) sb[a] -= B[i * G + a] * T[i * (G + 1) + G]; }
        ters.push(T);
      }
      const dg = G ? coz(S, sb, G) : []; if (!dg) { lam *= 10; continue; }
      const K2 = K.map((k, i) => i < G ? k + dg[i] : k);
      const Z = gecer.map((v, j) => { const T = ters[j], x = []; for (let i = 0; i < 6; i++) { let s = T[i * (G + 1) + G]; for (let c = 0; c < G; c++) s -= T[i * (G + 1) + c] * dg[c]; x.push(s); } return { P: v.P, Q: v.Q, s: v.s, R: carp(rodrigues(x.slice(0, 3)), v.R), t: v.t.map((q, i) => q + x[3 + i]) }; });
      const yeni = maliyet(K2, Z);
      if (yeni < eski) { iyi = true; bitti = (eski - yeni) < 1e-7 * eski; K = K2; gecer.forEach((v, j) => { v.R = Z[j].R; v.t = Z[j].t; }); eski = yeni; lam = Math.max(1e-9, lam / 5); } else lam *= 8;
    }
    if (!iyi || bitti) break;
  }
  return { K, pozlar: V.map(v => {
    if (!v) return null; let e = 0;
    for (let i = 0; i < v.P.length; i++) { izdus(K, v.R, v.t, v.P[i][0], v.P[i][1], o1); e += ((o1[0] - v.Q[i][0]) ** 2 + (o1[1] - v.Q[i][1]) ** 2) * v.s * v.s; }
    return { R: v.R, t: v.t, hata: Math.sqrt(e / v.P.length) };
  }) };
}

export const kameraYeri = ({ R, t }) => [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])];
