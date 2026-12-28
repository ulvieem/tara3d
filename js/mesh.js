// Yüzey çıkarma, sadeleştirme, yumuşatma ve dosya yazma. Mesh: {v:Float32Array(3n), t:Uint32Array(3m)}

// Yürüyen dörtyüzlüler: her zaman kapalı ve manifold yüzey verir
export function yuzeyCikar(iz, F) {
  const { nx, ny, nz, h, o } = iz, xy = nx * ny, v = [], t = [];
  // kenar yönleri: köşe farkı bitleri (1:x 2:y 4:z) -> 7 yön
  let on = new Int32Array(xy * 8).fill(-1), sr = new Int32Array(xy * 8).fill(-1);
  const nok = (i, j, k, k0, a, b) => { // hücre köşeleri a,b (a, b'nin alt kümesi)
    const x = i + (a & 1), y = j + (a >> 1 & 1), z = k + (a >> 2), T = z === k0 ? on : sr, e = (y * nx + x) * 8 + (a ^ b);
    if (T[e] >= 0) return T[e];
    const q = z * xy + y * nx + x, d = a ^ b, r = q + (d & 1) + (d >> 1 & 1) * nx + (d >> 2) * xy; let s = F[q] / (F[q] - F[r]); s = Math.min(0.999, Math.max(0.001, s));
    v.push(o[0] + h * (x + s * (d & 1)), o[1] + h * (y + s * (d >> 1 & 1)), o[2] + h * (z + s * (d >> 2)));
    return T[e] = v.length / 3 - 1;
  };
  // 0-7 köşegeni çevresinde 6 dörtyüzlü; köşeler alt küme zinciri: 0 ⊂ a ⊂ b ⊂ 7
  const TT = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = k * xy + j * nx + i; let ic = 0;
      for (let a = 0; a < 8; a++) { c[a] = F[q + (a & 1) + (a >> 1 & 1) * nx + (a >> 2) * xy]; if (c[a] > 0) ic++; }
      if (ic === 0 || ic === 8) continue;
      for (const T of TT) {
        const I = T.filter(a => c[a] > 0), D = T.filter(a => !(c[a] > 0)); if (!I.length || !D.length) continue;
        const e = (a, b) => (a & b) === a ? nok(i, j, k, k, a, b) : nok(i, j, k, k, b, a);
        // yön: normal dışarı (alanın azaldığı tarafa)
        const kos = a => [a & 1, a >> 1 & 1, a >> 2], ort = L => { const s = [0, 0, 0]; for (const a of L) kos(a).forEach((q, r) => s[r] += q / L.length); return s; };
        const oi = ort(I), od = ort(D), n = [od[0] - oi[0], od[1] - oi[1], od[2] - oi[2]];
        const uc = (A, B, C) => {
          const P = m => [v[m * 3], v[m * 3 + 1], v[m * 3 + 2]], a = P(A), b = P(B), d = P(C), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          const g = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
          if (g >= 0) t.push(A, B, C); else t.push(A, C, B);
        };
        if (I.length === 1) uc(e(I[0], D[0]), e(I[0], D[1]), e(I[0], D[2]));
        else if (I.length === 3) uc(e(I[0], D[0]), e(I[1], D[0]), e(I[2], D[0]));
        else { const p = e(I[0], D[0]), r = e(I[0], D[1]), s = e(I[1], D[1]), u = e(I[1], D[0]); uc(p, r, s); uc(p, s, u); }
      }
    }
    [on, sr] = [sr, on]; sr.fill(-1);
  }
  return { v: Float32Array.from(v), t: Uint32Array.from(t) };
}

// Taubin yumuşatma (hacim korur); taban köşeleri z=0'da kalır
export function yumusat(m, tur) {
  const n = m.v.length / 3, d = new Uint32Array(n); let v = Float32Array.from(m.v); const taban = new Uint8Array(n); for (let i = 0; i < n; i++) taban[i] = v[i * 3 + 2] < 0.01 ? 1 : 0;
  for (const i of m.t) d[i] += 2;
  for (let k = 0; k < tur * 2; k++) {
    const l = k & 1 ? -0.53 : 0.5, s = new Float32Array(v.length);
    for (let q = 0; q < m.t.length; q += 3) for (let a = 0; a < 3; a++) { const i = m.t[q + a] * 3, j = m.t[q + (a + 1) % 3] * 3; for (let c = 0; c < 3; c++) { s[i + c] += v[j + c]; s[j + c] += v[i + c]; } }
    for (let i = 0; i < n; i++) if (d[i]) for (let c = 0; c < (taban[i] ? 2 : 3); c++) v[i * 3 + c] += l * (s[i * 3 + c] / d[i] - v[i * 3 + c]);
  }
  return { v, t: m.t };
}

// Kuadrik hata ile kenar çökertme (manifoldluğu koruyan bağ koşulu ile)
export function sadelestir(m, hedef) {
  const nv = m.v.length / 3, V = Float64Array.from(m.v), T = Uint32Array.from(m.t), nt = T.length / 3; let kalan = nt; if (kalan <= hedef) return m;
  const Q = new Float64Array(nv * 10), sil = new Uint8Array(nt), nor = new Float64Array(nt * 3), kom = Array.from({ length: nv }, () => []);
  const nhes = i => { const a = T[i * 3] * 3, b = T[i * 3 + 1] * 3, c = T[i * 3 + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2]; const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z) || 1e-12; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; return l / 2; };
  for (let i = 0; i < nt; i++) {
    const s = nhes(i), [a, b, c] = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], p = T[i * 3] * 3, d = -(a * V[p] + b * V[p + 1] + c * V[p + 2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let k = 0; k < 3; k++) { const j = T[i * 3 + k]; kom[j].push(i); for (let r = 0; r < 10; r++) Q[j * 10 + r] += q[r] * s; }
  }
  const hata = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const q = new Float64Array(10), en = [0, 0, 0];
  const maliyet = (a, b) => {
    for (let r = 0; r < 10; r++) q[r] = Q[a * 10 + r] + Q[b * 10 + r];
    const A = V.subarray(a * 3, a * 3 + 3), B = V.subarray(b * 3, b * 3 + 3), M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], ad = [A, B, M];
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    const L = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
    if (Math.abs(det) > 1e-6) {
      const x = -(q[3] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[6] * q[7] - q[5] * q[8]) + q[2] * (q[6] * q[5] - q[4] * q[8])) / det, y = -(q[0] * (q[6] * q[7] - q[8] * q[5]) - q[3] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[8] - q[6] * q[2])) / det, z = -(q[0] * (q[4] * q[8] - q[5] * q[6]) - q[1] * (q[1] * q[8] - q[6] * q[2]) + q[3] * (q[1] * q[5] - q[4] * q[2])) / det;
      if (Math.hypot(x - M[0], y - M[1], z - M[2]) < L * 1.5) ad.push([x, y, z]);
    }
    let e = 1e30; for (const p of ad) { const z = Math.max(0, p[2]), h = hata(q, p[0], p[1], z); if (h < e) { e = h; en[0] = p[0]; en[1] = p[1]; en[2] = z; } }
    return Math.max(0, e) + 1e-7 * L * L;
  };
  const cevrilir = (a, b, p) => { for (const i of kom[a]) { if (sil[i]) continue; let k = -1, hasB = false; for (let c = 0; c < 3; c++) { if (T[i * 3 + c] === a) k = c; if (T[i * 3 + c] === b) hasB = true; } if (hasB) continue;
    const u = T[i * 3 + (k + 1) % 3] * 3, w = T[i * 3 + (k + 2) % 3] * 3, ax = V[u] - p[0], ay = V[u + 1] - p[1], az = V[u + 2] - p[2], bx = V[w] - p[0], by = V[w + 1] - p[1], bz = V[w + 2] - p[2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z), en2 = Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz);
    if (l < 0.03 * en2 || (x * nor[i * 3] + y * nor[i * 3 + 1] + z * nor[i * 3 + 2]) < 0.3 * l) return true; } return false; };
  const isr = new Int32Array(nv); let im = 0;
  const bag = (a, b) => { // ortak komşu tam 2 olmalı
    im++; for (const i of kom[a]) if (!sil[i]) for (let c = 0; c < 3; c++) isr[T[i * 3 + c]] = im; let n = 0; const g = new Set();
    for (const i of kom[b]) if (!sil[i]) for (let c = 0; c < 3; c++) { const j = T[i * 3 + c]; if (j !== a && j !== b && isr[j] === im && !g.has(j)) { g.add(j); n++; } } return n === 2; };
  const kirli = new Int32Array(nv).fill(-1), ok = new Uint8Array(nv);
  let esik = 1e-6;
  for (let tur = 0; tur < 120 && kalan > hedef; tur++) {
    ok.fill(0);
    for (let i = 0; i < nt && kalan > hedef; i++) {
      if (sil[i]) continue;
      for (let k = 0; k < 3; k++) {
        const a = T[i * 3 + k], b = T[i * 3 + (k + 1) % 3]; if (ok[a] || ok[b]) continue;
        if (maliyet(a, b) > esik) continue; const p = [...en];
        if (!bag(a, b) || cevrilir(a, b, p) || cevrilir(b, a, p)) continue;
        V[a * 3] = p[0]; V[a * 3 + 1] = p[1]; V[a * 3 + 2] = p[2]; for (let r = 0; r < 10; r++) Q[a * 10 + r] += Q[b * 10 + r];
        for (const j of kom[b]) { if (sil[j]) continue; const o = j * 3; if (T[o] === a || T[o + 1] === a || T[o + 2] === a) { sil[j] = 1; kalan--; } else { for (let c = 0; c < 3; c++) if (T[o + c] === b) T[o + c] = a; kom[a].push(j); } }
        kom[b] = []; kom[a] = kom[a].filter(j => !sil[j]); for (const j of kom[a]) nhes(j); ok[a] = 1; break;
      }
    }
    esik *= 1.6;
  }
  const yeni = new Int32Array(nv).fill(-1), v = [], t = [];
  for (let i = 0; i < nt; i++) if (!sil[i]) for (let c = 0; c < 3; c++) { const j = T[i * 3 + c]; if (yeni[j] < 0) { yeni[j] = v.length / 3; v.push(V[j * 3], V[j * 3 + 1], V[j * 3 + 2]); } t.push(yeni[j]); }
  return { v: Float32Array.from(v), t: Uint32Array.from(t) };
}

export function denetle(m) { // kapalı mı, hacim (mm³), alan, ölçüler
  const E = new Map(), n = m.v.length / 3; let hacim = 0, alan = 0, acik = 0; const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], v = m.v;
  for (let i = 0; i < m.t.length; i += 3) {
    const [a, c, d] = [m.t[i], m.t[i + 1], m.t[i + 2]]; for (const [p, q] of [[a, c], [c, d], [d, a]]) { const k = p * n + q; E.set(k, (E.get(k) || 0) + 1); }
    const A = a * 3, B = c * 3, C = d * 3; hacim += (v[A] * (v[B + 1] * v[C + 2] - v[B + 2] * v[C + 1]) - v[A + 1] * (v[B] * v[C + 2] - v[B + 2] * v[C]) + v[A + 2] * (v[B] * v[C + 1] - v[B + 1] * v[C])) / 6;
    const ux = v[B] - v[A], uy = v[B + 1] - v[A + 1], uz = v[B + 2] - v[A + 2], wx = v[C] - v[A], wy = v[C + 1] - v[A + 1], wz = v[C + 2] - v[A + 2]; alan += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
  }
  for (const [k, s] of E) { const p = Math.floor(k / n), q = k % n; if (s !== 1 || E.get(q * n + p) !== 1) acik++; }
  for (let i = 0; i < v.length; i++) { const c = i % 3; if (v[i] < b[c]) b[c] = v[i]; if (v[i] > b[c + 3]) b[c + 3] = v[i]; }
  return { kapali: acik === 0, acik, hacim, alan, kutu: b, ucgen: m.t.length / 3 };
}

// Ölçekle ve isteğe bağlı olarak x/y'de ortala
export function olcekle(m, s, [ox, oy] = [0, 0]) { return { v: Float32Array.from(m.v, (x, i) => (x - (i % 3 === 0 ? ox : i % 3 === 1 ? oy : 0)) * s), t: m.t }; }

export function stlYaz(m) {
  const n = m.t.length / 3, b = new ArrayBuffer(84 + n * 50), d = new DataView(b), v = m.v, ad = 'Tara3D - birim mm'; for (let i = 0; i < ad.length; i++) d.setUint8(i, ad.charCodeAt(i)); d.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const A = m.t[i * 3] * 3, B = m.t[i * 3 + 1] * 3, C = m.t[i * 3 + 2] * 3, ux = v[B] - v[A], uy = v[B + 1] - v[A + 1], uz = v[B + 2] - v[A + 2], wx = v[C] - v[A], wy = v[C + 1] - v[A + 1], wz = v[C + 2] - v[A + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z) || 1;
    [x / l, y / l, z / l, v[A], v[A + 1], v[A + 2], v[B], v[B + 1], v[B + 2], v[C], v[C + 1], v[C + 2]].forEach((f, k) => d.setFloat32(o + k * 4, f, true));
  }
  return b;
}
export function objYaz(m) {
  const s = ['# Tara3D - mm']; for (let i = 0; i < m.v.length; i += 3) s.push(`v ${m.v[i].toFixed(3)} ${m.v[i + 1].toFixed(3)} ${m.v[i + 2].toFixed(3)}`); for (let i = 0; i < m.t.length; i += 3) s.push(`f ${m.t[i] + 1} ${m.t[i + 1] + 1} ${m.t[i + 2] + 1}`); return s.join('\n') + '\n';
}
