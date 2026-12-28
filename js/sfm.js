// Hareketten yapı: matsız karelerden kamera pozları, ortak odak ve zemin düzlemi.
import { coz, rodrigues, carp, kameraYeri } from './poz.js';

// --- polinom kökleri (artan dereceli katsayılar, gerçek kökler)
export function kokler(p) {
  let n = p.length - 1; const mx = Math.max(...p.map(Math.abs)); while (n > 0 && Math.abs(p[n]) < 1e-13 * mx) n--; if (n < 1) return []; if (n === 1) return [-p[0] / p[1]];
  const d = []; for (let i = 1; i <= n; i++) d.push(p[i] * i); const f = x => { let s = p[n]; for (let i = n - 1; i >= 0; i--) s = s * x + p[i]; return s; };
  let R = 0; for (let i = 0; i < n; i++) R = Math.max(R, Math.pow(Math.abs(p[i] / p[n]), 1 / (n - i))); R = 2 * R + 1e-9;
  const s = [-R, ...kokler(d).filter(x => Math.abs(x) < R).sort((a, b) => a - b), R], out = [];
  for (let i = 0; i + 1 < s.length; i++) { let a = s[i], b = s[i + 1], fa = f(a), fb = f(b); if (fa === 0) { out.push(a); continue; } if (fa * fb > 0) continue; for (let k = 0; k < 90 && b - a > 1e-14 * (Math.abs(a) + 1e-3); k++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } out.push((a + b) / 2); }
  return out;
}

// --- 5 nokta: E matrisleri (Nistér). q, r: normalize [x,y]
const US = []; for (let a = 0; a <= 3; a++) for (let b = 0; a + b <= 3; b++) for (let c = 0; a + b + c <= 3; c++) US.push([a, b, c]);
const SIRA = ['300', '030', '210', '120', '201', '200', '021', '020', '111', '110', '102', '101', '100', '012', '011', '010', '003', '002', '001', '000'];
const MI = Object.fromEntries(SIRA.map((s, i) => [s, i])), CAR = SIRA.map(a => SIRA.map(b => { const k = [0, 1, 2].map(i => +a[i] + +b[i]).join(''); return k in MI ? MI[k] : -1; }));
const D1 = [MI['100'], MI['010'], MI['001'], MI['000']];
function pcarp(a, b, o, k = 1) { for (let i = 0; i < 20; i++) { if (!a[i]) continue; for (let j = 0; j < 20; j++) if (b[j]) o[CAR[i][j]] += k * a[i] * b[j]; } return o; }
export function besNokta(q, r) {
  const A = []; for (let i = 0; i < 5; i++) { const [x, y] = q[i], [u, v] = r[i]; A.push([u * x, u * y, u, v * x, v * y, v, x, y, 1]); }
  // tam pivotlu indirgeme -> 4 boyutlu çekirdek
  const kol = [0, 1, 2, 3, 4, 5, 6, 7, 8]; for (let c = 0; c < 5; c++) { let e = 0, pr = c, pc = c; for (let i = c; i < 5; i++) for (let j = c; j < 9; j++) if (Math.abs(A[i][kol[j]]) > e) { e = Math.abs(A[i][kol[j]]); pr = i; pc = j; } if (e < 1e-12) return []; [A[c], A[pr]] = [A[pr], A[c]]; [kol[c], kol[pc]] = [kol[pc], kol[c]]; const p = A[c][kol[c]]; for (let j = 0; j < 9; j++) A[c][j] /= p; for (let i = 0; i < 5; i++) if (i !== c) { const f = A[i][kol[c]]; if (f) for (let j = 0; j < 9; j++) A[i][j] -= f * A[c][j]; } }
  const N = []; for (let k = 5; k < 9; k++) { const v = new Array(9).fill(0); v[kol[k]] = 1; for (let c = 0; c < 5; c++) v[kol[c]] = -A[c][kol[k]]; for (const u of N) { let s = 0; for (let i = 0; i < 9; i++) s += u[i] * v[i]; for (let i = 0; i < 9; i++) v[i] -= s * u[i]; } const l = Math.hypot(...v); N.push(v.map(x => x / l)); }
  const E = Array.from({ length: 9 }, (_, i) => { const p = new Float64Array(20); for (let k = 0; k < 4; k++) p[D1[k]] = N[k][i]; return p; }), sf = () => new Float64Array(20), M = [];
  const EE = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const p = sf(); for (let k = 0; k < 3; k++) pcarp(E[i * 3 + k], E[j * 3 + k], p); EE.push(p); } const tr = sf(); for (let i = 0; i < 20; i++) tr[i] = (EE[0][i] + EE[4][i] + EE[8][i]) / 2; for (const i of [0, 4, 8]) for (let k = 0; k < 20; k++) EE[i][k] -= tr[k];
  const dt = sf(); for (const [a, b, c, s] of [[0, 4, 8, 1], [0, 5, 7, -1], [1, 5, 6, 1], [1, 3, 8, -1], [2, 3, 7, 1], [2, 4, 6, -1]]) pcarp(pcarp(E[a], E[b], sf()), E[c], dt, s); M.push(dt);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const p = sf(); for (let k = 0; k < 3; k++) pcarp(EE[i * 3 + k], E[k * 3 + j], p); M.push(p); }
  for (let c = 0; c < 10; c++) { let p = c; for (let i = c + 1; i < 10; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; if (Math.abs(M[p][c]) < 1e-14) return []; [M[c], M[p]] = [M[p], M[c]]; const v = M[c][c]; for (let j = c; j < 20; j++) M[c][j] /= v; for (let i = 0; i < 10; i++) if (i !== c) { const f = M[i][c]; if (f) for (let j = c; j < 20; j++) M[i][j] -= f * M[c][j]; } }
  // satır farkları: k = e - z f ; x, y ve 1 için z polinomları (artan)
  const sat = (e, f) => { const a = M[e], b = M[f], x = [a[12], a[11], a[10], 0], y = [a[15], a[14], a[13], 0], o = [a[19], a[18], a[17], a[16], 0]; for (let i = 0; i < 3; i++) { x[i + 1] -= b[12 - i]; y[i + 1] -= b[15 - i]; } for (let i = 0; i < 4; i++) o[i + 1] -= b[19 - i]; return [x, y, o]; }, B = [sat(4, 5), sat(6, 7), sat(8, 9)];
  const cp = (a, b) => { const c = new Array(a.length + b.length - 1).fill(0); a.forEach((u, i) => b.forEach((v, j) => { c[i + j] += u * v; })); return c; }, ck = (a, b) => a.map((v, i) => v - b[i]), P = new Array(11).fill(0);
  for (const [c, a, b] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { const m = ck(cp(B[1][a], B[2][b]), cp(B[1][b], B[2][a])); cp(B[0][c], m).forEach((v, i) => { P[i] += v; }); }
  const dg = (p, z) => { let s = 0; for (let i = p.length - 1; i >= 0; i--) s = s * z + p[i]; return s; }, out = [];
  for (const z of kokler(P)) { const R = B.map(b => b.map(p => dg(p, z))); let en = null, el = 0; for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) { const u = R[a], v = R[b], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.abs(c[2]) / (Math.hypot(...c) + 1e-300) ; if (Math.hypot(...c) > el) { el = Math.hypot(...c); en = c; } } if (!en || Math.abs(en[2]) < 1e-12) continue; const x = en[0] / en[2], y = en[1] / en[2]; out.push(N[0].map((v, i) => x * v + y * N[1][i] + z * N[2][i] + N[3][i])); }
  return out;
}

let tohum = 1; const rst = n => { tohum = (Math.imul(tohum, 1664525) + 1013904223) >>> 0; return (tohum / 4294967296 * n) | 0; };
const sec = (n, k) => { const s = []; while (s.length < k) { const i = rst(n); if (!s.includes(i)) s.push(i); } return s; };
function sampson(E, [x, y], [u, v]) { const a = E[0] * x + E[1] * y + E[2], b = E[3] * x + E[4] * y + E[5], c = E[6] * x + E[7] * y + E[8], d = E[0] * u + E[3] * v + E[6], e = E[1] * u + E[4] * v + E[7], s = u * a + v * b + c; return s * s / (a * a + b * b + d * d + e * e); }
export function ozRansac(q, r, es, enCok = 400) {
  const n = q.length; if (n < 12) return null; let en = null, eb = 0, tur = enCok;
  for (let t = 0; t < tur; t++) { const s = sec(n, 5); for (const E of besNokta(s.map(i => q[i]), s.map(i => r[i]))) { let c = 0; for (let i = 0; i < n; i++) if (sampson(E, q[i], r[i]) < es * es) c++; if (c > eb) { eb = c; en = E; tur = Math.min(enCok, Math.ceil(Math.log(0.001) / Math.log(1 - Math.min(0.999, (c / n) ** 5)))) + 5; } } }
  if (!en || eb < 12) return null; const ic = []; for (let i = 0; i < n; i++) if (sampson(en, q[i], r[i]) < es * es) ic.push(i); return { E: en, ic };
}

const top3 = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]], nok = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vek = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], brm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, dvr = A => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
// E -> 4 aday (R,t): SVD yerine Horn'un kapalı çözümü
function eAyir(E) {
  const k = [[E[0], E[3], E[6]], [E[1], E[4], E[7]], [E[2], E[5], E[8]]], c = [vek(k[0], k[1]), vek(k[1], k[2]), vek(k[2], k[0])]; let b = c[0]; for (const v of c) if (Math.hypot(...v) > Math.hypot(...b)) b = v;
  let T = 0; for (const v of E) T += v * v; const l = Math.sqrt(T / 2); b = brm(b).map(v => v * l); const kof = [vek([E[3], E[4], E[5]], [E[6], E[7], E[8]]), vek([E[6], E[7], E[8]], [E[0], E[1], E[2]]), vek([E[0], E[1], E[2]], [E[3], E[4], E[5]])].flat(), out = [];
  for (const s of [1, -1]) { const t = b.map(v => v * s), X = [0, -t[2], t[1], t[2], 0, -t[0], -t[1], t[0], 0], P = carp(X, E), R = kof.map((v, i) => (v - P[i]) / (l * l)); for (const y of [1, -1]) out.push({ R, t: brm(t.map(v => v * y)) }); }
  return out;
}
function ucgenle(a, p, b, q) { // orta nokta; {X, aci} ya da null (kamera arkası)
  const da = brm(top3(dvr(a.R), [p[0], p[1], 1])), db = brm(top3(dvr(b.R), [q[0], q[1], 1])), ca = kameraYeri(a), cb = kameraYeri(b), w = ca.map((v, i) => v - cb[i]), k = nok(da, db), d = nok(da, w), e = nok(db, w), m = 1 - k * k; if (m < 1e-7) return null;
  const s = (k * e - d) / m, t = (e - k * d) / m; if (s <= 0 || t <= 0) return null; return { X: ca.map((v, i) => (v + s * da[i] + cb[i] + t * db[i]) / 2), aci: Math.acos(Math.min(1, k)) * 57.2958 };
}
function goreli(E, q, r, ic) {
  let en = null, eb = -1; const O = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }; for (const c of eAyir(E)) { let n = 0; const ac = []; for (const i of ic) { const u = ucgenle(O, q[i], c, r[i]); if (u) { n++; ac.push(u.aci); } } if (n > eb) { eb = n; ac.sort((a, b) => a - b); en = { ...c, aci: ac[ac.length >> 1] || 0, on: n }; } } return en;
}

// --- P3P (Grunert)
export function p3p(X, j) {
  const [u1, u2, u3] = j.map(p => brm([p[0], p[1], 1])), uz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), a = uz(X[1], X[2]), b = uz(X[0], X[2]), c = uz(X[0], X[1]); if (Math.min(a, b, c) < 1e-9) return [];
  const ca = nok(u2, u3), cb = nok(u1, u3), cg = nok(u1, u2), a2 = a * a, b2 = b * b, c2 = c * c, m = (a2 - c2) / b2, p = (a2 + c2) / b2;
  const P = [(1 + m) ** 2 - 4 * a2 / b2 * cg * cg, 4 * (-m * (1 + m) * cb + 2 * a2 / b2 * cg * cg * cb - (1 - p) * ca * cg), 2 * (m * m - 1 + 2 * m * m * cb * cb + 2 * (b2 - c2) / b2 * ca * ca - 4 * p * ca * cb * cg + 2 * (b2 - a2) / b2 * cg * cg), 4 * (m * (1 - m) * cb - (1 - p) * ca * cg + 2 * c2 / b2 * ca * ca * cb), (m - 1) ** 2 - 4 * c2 / b2 * ca * ca], out = [];
  const cer = (A, B, C) => { const x = brm(B.map((v, i) => v - A[i])), w = C.map((v, i) => v - A[i]), z = brm(vek(x, w)), y = vek(z, x); return [x, y, z]; }, W = cer(...X);
  for (const v of kokler(P)) { if (v <= 0) continue; const pd = 2 * (cg - v * ca); if (Math.abs(pd) < 1e-9) continue; const u = ((m - 1) * v * v - 2 * m * cb * v + 1 + m) / pd; if (u <= 0) continue; const s1 = Math.sqrt(b2 / (1 + v * v - 2 * v * cb)), Q = [u1.map(q => q * s1), u2.map(q => q * s1 * u), u3.map(q => q * s1 * v)], C = cer(...Q), R = new Array(9); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) R[i * 3 + k] = C[0][i] * W[0][k] + C[1][i] * W[1][k] + C[2][i] * W[2][k]; const d = top3(R, X[0]); out.push({ R, t: Q[0].map((q, i) => q - d[i]) }); }
  return out;
}

// --- demet ayarlaması. kam: [{R,t}|null], nk: [{X, g:[[kamera, x, y]]}] (x,y: merkezden, uzun kenar=1), K=[f,k1]; olcek: piksel
function demet(kam, nk, K, olcek, tur, { sabitK = false, sabit = null } = {}) {
  const ak = [], ix = new Map(); kam.forEach((k, i) => { if (k && !(sabit && sabit.has(i))) { ix.set(i, ak.length); ak.push(i); } }); const G = sabitK ? 0 : 2, N = ak.length * 6 + G, hub = 1.5; let lam = 1e-4;
  const hata = (kam, nk, K) => { let c = 0; for (const p of nk) for (const [i, x, y] of p.g) { const k = kam[i], [a, b, z] = top3(k.R, p.X).map((v, q) => v + k.t[q]), u = a / z, v = b / z, d = K[0] * (1 + K[1] * (u * u + v * v)), e = Math.hypot(u * d - x, v * d - y) * olcek; c += e < hub ? e * e : 2 * hub * e - hub * hub; } return c + (G ? (K[1] / 0.1) ** 2 : 0); };
  let eski = hata(kam, nk, K);
  for (let it = 0; it < tur; it++) {
    const H = new Float64Array(N * N), g = new Float64Array(N), pt = [];
    if (G) { H[N * N - 1] += 100; g[N - 1] -= 100 * K[1]; }
    for (const p of nk) {
      const V = new Float64Array(9), bp = [0, 0, 0], sut = [], W = new Map();
      for (const [i, x, y] of p.g) {
        const k = kam[i], R = k.R, q = top3(R, p.X), z = 1 / (q[2] + k.t[2]), u = (q[0] + k.t[0]) * z, v = (q[1] + k.t[1]) * z, r2 = u * u + v * v, f = K[0], d = 1 + K[1] * r2, ex = (x - f * d * u) * olcek, ey = (y - f * d * v) * olcek, e = Math.hypot(ex, ey), w = Math.sqrt(e < hub ? 1 : hub / e), s = olcek * w;
        const uu = f * (d + 2 * K[1] * u * u) * s, uv = f * 2 * K[1] * u * v * s, vv = f * (d + 2 * K[1] * v * v) * s, ax = uu * z, ay = uv * z, az = -(uu * u + uv * v) * z, bx = uv * z, by = vv * z, bz = -(uv * u + vv * v) * z;
        const JX = [ax * R[0] + ay * R[3] + az * R[6], ax * R[1] + ay * R[4] + az * R[7], ax * R[2] + ay * R[5] + az * R[8], bx * R[0] + by * R[3] + bz * R[6], bx * R[1] + by * R[4] + bz * R[7], bx * R[2] + by * R[5] + bz * R[8]], rx = ex * w, ry = ey * w;
        for (let a = 0; a < 3; a++) { bp[a] += JX[a] * rx + JX[a + 3] * ry; for (let b = 0; b < 3; b++) V[a * 3 + b] += JX[a] * JX[b] + JX[a + 3] * JX[b + 3]; }
        const J = [], idx = []; const kk = ix.get(i);
        if (kk !== undefined) { const [X, Y, Z] = q; J.push([-ay * Z + az * Y, -by * Z + bz * Y], [ax * Z - az * X, bx * Z - bz * X], [-ax * Y + ay * X, -bx * Y + by * X], [ax, bx], [ay, by], [az, bz]); for (let a = 0; a < 6; a++) idx.push(kk * 6 + a); }
        if (G) { J.push([d * u * s, d * v * s], [f * r2 * u * s, f * r2 * v * s]); idx.push(N - 2, N - 1); }
        for (let a = 0; a < J.length; a++) { g[idx[a]] += J[a][0] * rx + J[a][1] * ry; for (let b = 0; b < J.length; b++) H[idx[a] * N + idx[b]] += J[a][0] * J[b][0] + J[a][1] * J[b][1]; let r = W.get(idx[a]); if (!r) W.set(idx[a], r = [0, 0, 0]); for (let b = 0; b < 3; b++) r[b] += J[a][0] * JX[b] + J[a][1] * JX[b + 3]; }
      }
      pt.push({ V, bp, W: [...W] });
    }
    let iyi = false;
    for (let dn = 0; dn < 6 && !iyi; dn++) {
      const S = H.slice(), b = g.slice(); for (let i = 0; i < N; i++) S[i * N + i] = S[i * N + i] * (1 + lam) + 1e-9;
      const T = pt.map(({ V, bp, W }) => {
        const v = V.slice(); v[0] = v[0] * (1 + lam) + 1e-9; v[4] = v[4] * (1 + lam) + 1e-9; v[8] = v[8] * (1 + lam) + 1e-9; const c0 = v[4] * v[8] - v[5] * v[7], c1 = v[5] * v[6] - v[3] * v[8], c2 = v[3] * v[7] - v[4] * v[6], dd = 1 / (v[0] * c0 + v[1] * c1 + v[2] * c2), I = [c0 * dd, (v[2] * v[7] - v[1] * v[8]) * dd, (v[1] * v[5] - v[2] * v[4]) * dd, c1 * dd, (v[0] * v[8] - v[2] * v[6]) * dd, (v[2] * v[3] - v[0] * v[5]) * dd, c2 * dd, (v[1] * v[6] - v[0] * v[7]) * dd, (v[0] * v[4] - v[1] * v[3]) * dd];
        for (const [a, w] of W) { const y0 = w[0] * I[0] + w[1] * I[3] + w[2] * I[6], y1 = w[0] * I[1] + w[1] * I[4] + w[2] * I[7], y2 = w[0] * I[2] + w[1] * I[5] + w[2] * I[8]; b[a] -= y0 * bp[0] + y1 * bp[1] + y2 * bp[2]; const o = a * N; for (const [c, q] of W) S[o + c] -= y0 * q[0] + y1 * q[1] + y2 * q[2]; } return I; });
      const x = N ? coz(S, b, N) : []; if (!x) { lam *= 10; continue; }
      const K2 = G ? [K[0] + x[N - 2], K[1] + x[N - 1]] : K, kam2 = kam.map((k, i) => { const q = ix.get(i); return q === undefined ? k : { R: carp(rodrigues([x[q * 6], x[q * 6 + 1], x[q * 6 + 2]]), k.R), t: k.t.map((v, a) => v + x[q * 6 + 3 + a]) }; });
      const nk2 = nk.map((p, i) => { const r = [...pt[i].bp]; for (const [a, w] of pt[i].W) for (let c = 0; c < 3; c++) r[c] -= w[c] * x[a]; const d = top3(T[i], r); return { X: p.X.map((v, c) => v + d[c]), g: p.g }; }), yeni = hata(kam2, nk2, K2);
      if (yeni < eski) { iyi = true; const oran = (eski - yeni) / eski; eski = yeni; K[0] = K2[0]; K[1] = K2[1]; kam2.forEach((k, i) => { if (k) { kam[i].R = k.R; kam[i].t = k.t; } }); nk2.forEach((p, i) => { nk[i].X = p.X; }); lam = Math.max(1e-9, lam / 5); if (oran < 1e-4) return; } else lam *= 8;
    }
    if (!iyi) return;
  }
}

// Doğrulanmış ikili eşleşmelerin kaçı ortak çözümün epipolar geometrisine uyuyor? Düşükse çözüm yanlıştır.
// (Dönüşleri karşılaştırmak yetmez: düz masada iki kareden çıkan dönüş iki anlamlıdır.)
function uyumOlc(C, kam, nrm, es) {
  let a = 0, b = 0; for (const c of C) { const p = kam[c.i], q = kam[c.j]; if (!p || !q) continue; const R = carp(q.R, dvr(p.R)), d = top3(R, p.t), t = q.t.map((v, i) => v - d[i]), l = Math.hypot(...t); if (l < 1e-6) continue; const E = carp([0, -t[2], t[1], t[2], 0, -t[0], -t[1], t[0], 0].map(v => v / l), R);
    let iyi = 0; for (const [i, j] of c.m) if (sampson(E, nrm(c.i, i), nrm(c.j, j)) < es * es) iyi++; b++; if (iyi > c.m.length * 0.6) a++; } return b ? a / b : 0;
}

/* oz: [{n,x,y,w,h}] , ciftler: [{i,j,m:Int32Array(çiftler)}]. Dönen {K:[f,k1,0,0], pozlar, noktalar} (ölçek keyfi) */
export function yapiCoz(oz, ciftler, { f0 = 0.76, ilerleme = () => {} } = {}) {
  tohum = 1; const n = oz.length, K = [f0, 0], olcek = Math.max(oz[0].w, oz[0].h);
  const nx = oz.map(o => { const s = Math.max(o.w, o.h), a = new Float64Array(o.n * 2); for (let i = 0; i < o.n; i++) { a[2 * i] = (o.x[i] - o.w / 2) / s; a[2 * i + 1] = (o.y[i] - o.h / 2) / s; } return a; });
  const nrm = (i, k) => { const x = nx[i][2 * k] / K[0], y = nx[i][2 * k + 1] / K[0]; let d = 1; for (let q = 0; q < 3; q++) d = 1 + K[1] * (x * x + y * y) / (d * d); return [x / d, y / d]; };
  // geometrik doğrulama
  const es = 1.6 / olcek / f0, C = []; ciftler.forEach(({ i, j, m }, c) => { const q = [], r = []; for (let k = 0; k < m.length; k += 2) { q.push(nrm(i, m[k])); r.push(nrm(j, m[k + 1])); } const e = ozRansac(q, r, es); if (e && e.ic.length >= 18) { const g = goreli(e.E, q, r, e.ic); if (g && g.on > e.ic.length * 0.6) C.push({ i, j, m: e.ic.map(k => [m[2 * k], m[2 * k + 1]]), aci: g.aci, R: g.R, t: g.t }); } ilerleme(0.4 * (c + 1) / ciftler.length); });
  if (!C.length) return null;
  // izler
  const bas = [0]; for (const o of oz) bas.push(bas.at(-1) + o.n); const ata = Int32Array.from({ length: bas[n] }, (_, i) => i), bul = a => { while (ata[a] !== a) a = ata[a] = ata[ata[a]]; return a; }; for (const c of C) for (const [a, b] of c.m) { const p = bul(bas[c.i] + a), q = bul(bas[c.j] + b); if (p !== q) ata[p] = q; }
  const kum = new Map(); for (let i = 0; i < n; i++) for (let k = 0; k < oz[i].n; k++) { const r = bul(bas[i] + k); let l = kum.get(r); if (!l) kum.set(r, l = []); l.push([i, k]); }
  const iz = []; for (const l of kum.values()) { if (l.length < 2) continue; const say = new Map(); for (const [i] of l) say.set(i, (say.get(i) || 0) + 1); const t = l.filter(([i]) => say.get(i) === 1); if (t.length >= 2 && t.length >= l.length * 0.6) iz.push({ g: t, X: null }); }
  const kareIz = oz.map(() => []); iz.forEach((t, a) => t.g.forEach(([i, k]) => kareIz[i].push([a, k])));
  const kam = new Array(n).fill(null), at = new Set(); // at: "iz*4096+kare" aykırı gözlem
  const goz = (i, k) => [nx[i][2 * k], nx[i][2 * k + 1]];
  const sapma = (c, X, i, k) => { const q = top3(c.R, X).map((v, a) => v + c.t[a]); if (q[2] <= 0) return 1e9; const u = q[0] / q[2], v = q[1] / q[2], d = K[0] * (1 + K[1] * (u * u + v * v)), [x, y] = goz(i, k); return Math.hypot(u * d - x, v * d - y) * olcek; };
  const cogalt = es => { let y = 0; iz.forEach((t, a) => { if (t.X) return; const g = t.g.filter(([i]) => kam[i]); if (g.length < 2) return; let en = null; for (let p = 0; p < g.length; p++) for (let q = p + 1; q < g.length && q < p + 6; q++) { const u = ucgenle(kam[g[p][0]], nrm(...g[p]), kam[g[q][0]], nrm(...g[q])); if (u && (!en || u.aci > en.aci)) en = u; } if (!en || en.aci < 2) return; const iyi = g.filter(([i, k]) => sapma(kam[i], en.X, i, k) < es); if (iyi.length < 2 || iyi.length < g.length * 0.6) return; t.X = en.X; g.forEach(([i, k]) => { const s = a * 4096 + i; if (sapma(kam[i], en.X, i, k) < es) at.delete(s); else at.add(s); }); y++; }); return y; };
  const ayarla = (tur, es, sec_) => { const L = [], kay = []; iz.forEach((t, a) => { if (!t.X) return; const g = t.g.filter(([i]) => kam[i] && !at.has(a * 4096 + i)); if (g.length < 2) { t.X = null; return; } L.push({ X: t.X, g: g.map(([i, k]) => [i, ...goz(i, k)]) }); kay.push(a); });
    demet(kam, L, K, olcek, tur, sec_); L.forEach((p, q) => { iz[kay[q]].X = p.X; }); let sil = 0; iz.forEach((t, a) => { if (!t.X) return; let iyi = 0; for (const [i, k] of t.g) if (kam[i]) { const s = a * 4096 + i; if (sapma(kam[i], t.X, i, k) > es) { if (!at.has(s)) sil++; at.add(s); } else { at.delete(s); iyi++; } } if (iyi < 2) t.X = null; }); return sil; };
  // başlangıç çifti: çok eşleşme ve yeterli açı
  const bs = C.filter(c => c.aci > 5 && c.aci < 45).sort((a, b) => b.m.length * Math.min(b.aci, 16) - a.m.length * Math.min(a.aci, 16)).slice(0, 5); if (!bs.length) return null;
  const dene = c => { kam.fill(null); at.clear(); iz.forEach(t => { t.X = null; }); K[0] = f0; K[1] = 0; kam[c.i] = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }; kam[c.j] = { R: [...c.R], t: [...c.t] }; cogalt(5); ayarla(12, 4, { sabitK: true, sabit: new Set([c.i]) }); return iz.reduce((s, t) => s + (t.X ? 1 : 0), 0); };
  let en = null; for (const c of bs) {
    if (en && en.sayi > n * 0.9 && en.uyum > 0.8) break; if (dene(c) < 15) continue;
    // sıradaki kareler
    const atla = new Map(); let kay = 2, son = 2;
    for (;;) {
      const s = kareIz.map((l, i) => kam[i] || atla.get(i) === kay ? -1 : l.reduce((t, [a]) => t + (iz[a].X ? 1 : 0), 0)), i = s.indexOf(Math.max(...s)); if (s[i] < 12) break;
      const X = [], P = [], kk = []; for (const [a, k] of kareIz[i]) if (iz[a].X) { X.push(iz[a].X); P.push(nrm(i, k)); kk.push(k); }
      let eb = 0, ep = null, tur = 400; for (let t = 0; t < tur; t++) { const q = sec(X.length, 3); for (const c of p3p(q.map(v => X[v]), q.map(v => P[v]))) { let d = 0; for (let v = 0; v < X.length; v++) if (sapma(c, X[v], i, kk[v]) < 5) d++; if (d > eb) { eb = d; ep = c; tur = Math.min(400, Math.ceil(Math.log(0.001) / Math.log(1 - Math.min(0.999, (d / X.length) ** 3))) + 5); } } }
      if (eb < 12 || eb < X.length * 0.25) { atla.set(i, kay); continue; }
      kam[i] = ep; kay++; const L = []; for (let v = 0; v < X.length; v++) if (sapma(ep, X[v], i, kk[v]) < 5) L.push({ X: X[v], g: [[i, ...goz(i, kk[v])]] });
      pozInce(kam[i], L, K, olcek); for (const [a, k] of kareIz[i]) if (iz[a].X) { const s = a * 4096 + i; sapma(kam[i], iz[a].X, i, k) < 4 ? at.delete(s) : at.add(s); }
      cogalt(4); if (kay - son >= Math.max(1, kay * 0.2) || kay < 6) { ayarla(kay < 6 ? 8 : 5, 3.5, { sabitK: kay < 5 }); son = kay; } ilerleme(0.4 + 0.5 * kay / n);
    }
    for (let t = 0; t < 3; t++) { ayarla(12, t ? 2.2 : 3); cogalt(2.5); } ayarla(20, 2);
    const sayi = kam.filter(Boolean).length, uyum = uyumOlc(C, kam, nrm, 3 / olcek / K[0]); if (!en || sayi * uyum > en.sayi * en.uyum) en = { sayi, uyum, kam: kam.map(k => k && { R: [...k.R], t: [...k.t] }), K: [...K], nk: iz.map((t, a) => t.X && { X: [...t.X], g: t.g.filter(([i]) => kam[i] && !at.has(a * 4096 + i)).map(g => g[0]) }).filter(Boolean) };
  }
  ilerleme(1); return en && { K: [en.K[0], en.K[1], 0, 0], pozlar: en.kam, noktalar: en.nk, sayi: en.sayi, uyum: en.uyum, cift: C.length };
}
function pozInce(k, L, K, olcek) { // noktalar sabit, tek kamera (Huber)
  for (let it = 0; it < 12; it++) { const A = new Float64Array(36), b = new Float64Array(6);
    for (const { X, g: [[, x, y]] } of L) { const q = top3(k.R, X), z = 1 / (q[2] + k.t[2]), u = (q[0] + k.t[0]) * z, v = (q[1] + k.t[1]) * z, f = K[0] * (1 + K[1] * (u * u + v * v)), ex = (x - f * u) * olcek, ey = (y - f * v) * olcek, e = Math.hypot(ex, ey), w = e < 1.5 ? 1 : 1.5 / e, s = f * z * olcek, a = [s, 0, -s * u], c = [0, s, -s * v], J = [[-a[1] * q[2] + a[2] * q[1], -c[1] * q[2] + c[2] * q[1]], [a[0] * q[2] - a[2] * q[0], c[0] * q[2] - c[2] * q[0]], [-a[0] * q[1] + a[1] * q[0], -c[0] * q[1] + c[1] * q[0]], [a[0], c[0]], [a[1], c[1]], [a[2], c[2]]];
      for (let i = 0; i < 6; i++) { b[i] += w * (J[i][0] * ex + J[i][1] * ey); for (let j = 0; j < 6; j++) A[i * 6 + j] += w * (J[i][0] * J[j][0] + J[i][1] * J[j][1]); } }
    for (let i = 0; i < 6; i++) A[i * 7] *= 1 + 1e-6; const x = coz(A, b, 6); if (!x) return; k.R = carp(rodrigues([x[0], x[1], x[2]]), k.R); k.t = k.t.map((v, i) => v + x[3 + i]); if (Math.hypot(...x) < 1e-7) return; }
}

/* Dünyayı zemine oturt: z=0 baskın düzlem, z yukarı, merkez bakış eksenlerinin buluştuğu yer,
   ortanca kamera uzaklığı 350 birim. Gerçek ölçü bilinmez. */
export function zemineOturt({ pozlar, noktalar }) {
  tohum = 7; const kam = pozlar.filter(Boolean), C = kam.map(kameraYeri), A = new Float64Array(9), b = new Float64Array(3);
  kam.forEach((k, q) => { const d = [k.R[6], k.R[7], k.R[8]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const m = (i === j ? 1 : 0) - d[i] * d[j]; A[i * 3 + j] += m; b[i] += m * C[q][j]; } }); const O = [...coz(A, b, 3)];
  const uz = C.map(c => Math.hypot(c[0] - O[0], c[1] - O[1], c[2] - O[2])).sort((p, q) => p - q)[C.length >> 1], P = noktalar.filter(p => p.g.length >= 2 && Math.hypot(...p.X.map((v, i) => v - O[i])) < uz * 0.9).map(p => p.X); if (P.length < 30) return null;
  const es = uz * 0.006; let en = null, eb = 0;
  for (let t = 0; t < 1500; t++) { const [a, c, d] = sec(P.length, 3).map(i => P[i]); let nn = vek(c.map((v, i) => v - a[i]), d.map((v, i) => v - a[i])); if (Math.hypot(...nn) < 1e-9) continue; nn = brm(nn); let h = nok(nn, a), us = 0; for (const c of C) if (nok(nn, c) > h) us++; if (us < C.length / 2) { nn = nn.map(v => -v); h = -h; us = C.length - us; } if (us < C.length * 0.95) continue; let k = 0, alt = 0; for (const p of P) { const s = nok(nn, p) - h; if (Math.abs(s) < es) k++; else if (s < -2 * es) alt++; } k -= 2 * alt; if (k > eb) { eb = k; en = [nn, h]; } }
  if (!en) return null; let [nn, h] = en;
  for (let t = 0; t < 5; t++) { // en küçük kareler
    const I = P.filter(p => Math.abs(nok(nn, p) - h) < es * (t < 3 ? 1 : 0.6)), m = [0, 1, 2].map(i => I.reduce((s, p) => s + p[i], 0) / I.length), e1 = brm(vek(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), e2 = vek(nn, e1); let xx = 1e-12, xy = 0, yy = 1e-12, xz = 0, yz = 0; for (const p of I) { const d = p.map((v, i) => v - m[i]), x = nok(d, e1), y = nok(d, e2), z = nok(d, nn); xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z; } const D = xx * yy - xy * xy, a = (xz * yy - yz * xy) / D, c = (yz * xx - xz * xy) / D; nn = brm(nn.map((v, i) => v - a * e1[i] - c * e2[i])); h = nok(nn, m); }
  const x = brm(vek(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), y = vek(nn, x), Q = [...x, ...y, ...nn], s = 350 / uz, M = O.map((v, i) => v - (nok(nn, O) - h) * nn[i]); // merkezin düzleme izdüşümü
  const tas = X => top3(Q, X.map((v, i) => (v - M[i]) * s));
  return { pozlar: pozlar.map(k => { if (!k) return null; const R = carp(k.R, dvr(Q)), c = tas(kameraYeri(k)); return { R, t: top3(R, c).map(v => -v), hata: 0 }; }), noktalar: noktalar.map(p => tas(p.X)), duzlem: eb / P.length, donusum: { Q, M, s } };
}
