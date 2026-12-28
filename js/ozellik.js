// SIFT özellikleri ve SIMD eşleştirme (matsız mod).
const WASM = 'AGFzbQEAAAABCAFgBH9/f38AAwIBAAUFAQFAgBAHCQIBbQIAAWIAAAqMBAGJBAMCfwF7BH8gASEEQX8hCEF/IQlBfyEKAkADQCAFIAJODQH9DAAAAAAAAAAAAAAAAAAAAAAhBiAGIAD9AAQAIAT9AAQA/boB/a4BIQYgBiAA/QAEECAE/QAEEP26Af2uASEGIAYgAP0ABCAgBP0ABCD9ugH9rgEhBiAGIAD9AAQwIAT9AAQw/boB/a4BIQYgBiAA/QAEQCAE/QAEQP26Af2uASEGIAYgAP0ABFAgBP0ABFD9ugH9rgEhBiAGIAD9AARgIAT9AARg/boB/a4BIQYgBiAA/QAEcCAE/QAEcP26Af2uASEGIAYgAP0ABIABIAT9AASAAf26Af2uASEGIAYgAP0ABJABIAT9AASQAf26Af2uASEGIAYgAP0ABKABIAT9AASgAf26Af2uASEGIAYgAP0ABLABIAT9AASwAf26Af2uASEGIAYgAP0ABMABIAT9AATAAf26Af2uASEGIAYgAP0ABNABIAT9AATQAf26Af2uASEGIAYgAP0ABOABIAT9AATgAf26Af2uASEGIAYgAP0ABPABIAT9AATwAf26Af2uASEGIAb9GwAgBv0bAWogBv0bAiAG/RsDamohByAHIAhKBEAgCCEJIAchCCAFIQoFIAcgCUoEQCAHIQkLCyAEQYACaiEEIAVBAWohBQwACwsgAyAKNgIAIAMgCDYCBCADIAk2AggL';
// WASM: b(q, t, n, o) -> q betimleyicisinin n aday içindeki en iyi iki iç çarpımı ([dizin, en iyi, ikinci])

function gauss(a, w, h, s) {
  const r = Math.max(1, Math.ceil(s * 3)), k = new Float32Array(2 * r + 1); let t = 0; for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp(-i * i / (2 * s * s)); for (let i = 0; i < k.length; i++) k[i] /= t;
  const b = new Float32Array(w * h), c = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) { let v = 0; if (x >= r && x < w - r) for (let i = -r; i <= r; i++) v += k[i + r] * a[o + x + i]; else for (let i = -r; i <= r; i++) v += k[i + r] * a[o + Math.min(w - 1, Math.max(0, x + i))]; b[o + x] = v; } }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const q = Math.min(h - 1, Math.max(0, y + i)) * w, o = y * w, g = k[i + r]; for (let x = 0; x < w; x++) c[o + x] += g * b[q + x]; }
  return c;
}

// Yerel kontrast eşitleme: karanlık ve soluk yüzeylerin (siyah örtü, koyu ahşap) dokusunu öne çıkarır
export function esitle(g, w, h) {
  const W = w + 1, S = new Float64Array(W * (h + 1)), K = new Float64Array(W * (h + 1)), r = Math.round(Math.max(w, h) / 40), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0; x < w; x++) { const v = g[y * w + x]; a += v; b += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + a; K[(y + 1) * W + x + 1] = K[y * W + x + 1] + b; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1), n = (c - a) * (d - b), t = A => A[d * W + c] - A[b * W + c] - A[d * W + a] + A[b * W + a], m = t(S) / n, s = Math.sqrt(Math.max(0, t(K) / n - m * m)); o[y * w + x] = Math.max(0, Math.min(255, 128 + 48 * (g[y * w + x] - m) / (s + 5))); }
  return o;
}

// gri (Uint8) -> {n, x, y, olcek, d:Uint8Array(n*128)}; koordinatlar tam çözünürlükte, piksel merkezi +0.5. Ölçeğe göre büyükten küçüğe.
export function sift(gri, w, h, enCok = 1800) {
  const S = 3, s0 = 1.6, K = 2 ** (1 / S); let g = gauss(Float32Array.from(gri, v => v / 255), w, h, Math.sqrt(s0 * s0 - 0.25)); const aday = [], piramit = [];
  for (let o = 0, W = w, H = h; Math.min(W, H) > 24; o++) {
    const G = [g]; for (let i = 1; i < S + 3; i++) { const a = s0 * K ** (i - 1); G.push(gauss(G[i - 1], W, H, a * Math.sqrt(K * K - 1))); }
    const D = []; for (let i = 0; i < S + 2; i++) { const d = new Float32Array(W * H), a = G[i], b = G[i + 1]; for (let q = 0; q < d.length; q++) d[q] = b[q] - a[q]; D.push(d); }
    piramit.push({ G, W, H });
    for (let s = 1; s <= S; s++) { const d = D[s], u = D[s + 1], l = D[s - 1];
      for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) {
        const q = y * W + x, v = d[q]; if (Math.abs(v) < 0.006) continue; let en = true;
        if (v > 0) { for (let j = -W; j <= W && en; j += W) for (let i = -1; i <= 1; i++) { const r = q + j + i; if (u[r] >= v || l[r] >= v || (r !== q && d[r] >= v)) { en = false; break; } } }
        else for (let j = -W; j <= W && en; j += W) for (let i = -1; i <= 1; i++) { const r = q + j + i; if (u[r] <= v || l[r] <= v || (r !== q && d[r] <= v)) { en = false; break; } }
        if (!en) continue;
        const dx = (d[q + 1] - d[q - 1]) / 2, dy = (d[q + W] - d[q - W]) / 2, ds = (u[q] - l[q]) / 2, xx = d[q + 1] + d[q - 1] - 2 * v, yy = d[q + W] + d[q - W] - 2 * v, ss = u[q] + l[q] - 2 * v, xy = (d[q + W + 1] - d[q + W - 1] - d[q - W + 1] + d[q - W - 1]) / 4, xs = (u[q + 1] - u[q - 1] - l[q + 1] + l[q - 1]) / 4, ys = (u[q + W] - u[q - W] - l[q + W] + l[q - W]) / 4;
        const tr = xx + yy, dt = xx * yy - xy * xy; if (dt <= 0 || tr * tr / dt > 12.1) continue;
        const det = xx * (yy * ss - ys * ys) - xy * (xy * ss - ys * xs) + xs * (xy * ys - yy * xs); if (Math.abs(det) < 1e-12) continue;
        const a = -(dx * (yy * ss - ys * ys) - xy * (dy * ss - ys * ds) + xs * (dy * ys - yy * ds)) / det, b = -(xx * (dy * ss - ds * ys) - dx * (xy * ss - ys * xs) + xs * (xy * ds - dy * xs)) / det, c = -(xx * (yy * ds - ys * dy) - xy * (xy * ds - dy * xs) + dx * (xy * ys - yy * xs)) / det;
        if (Math.abs(a) > 0.8 || Math.abs(b) > 0.8 || Math.abs(c) > 0.8) continue; const kon = Math.abs(v + (dx * a + dy * b + ds * c) / 2); if (kon < 0.009) continue;
        aday.push({ o, s, x: x + a, y: y + b, sg: s0 * K ** (s + c), kon });
      } }
    const n = G[S], W2 = W >> 1, H2 = H >> 1, y2 = new Float32Array(W2 * H2); for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) y2[y * W2 + x] = n[2 * y * W + 2 * x]; g = y2; W = W2; H = H2;
  }
  // görüntüye yayılmış seçim: 8x8 bölmeden en güçlüler sırayla
  const bol = Array.from({ length: 64 }, () => []); for (const a of aday) { const k = 2 ** a.o; bol[Math.min(7, a.y * k * 8 / h | 0) * 8 + Math.min(7, a.x * k * 8 / w | 0)].push(a); } bol.forEach(b => b.sort((p, q) => q.kon - p.kon));
  const sec = []; for (let i = 0; sec.length < enCok; i++) { let var_ = false; for (const b of bol) if (b[i]) { sec.push(b[i]); var_ = true; } if (!var_) break; }
  const L = [];
  for (const p of sec) {
    const { G, W, H } = piramit[p.o], I = G[p.s], xi = Math.round(p.x), yi = Math.round(p.y), sg = p.sg * 1.5, r = Math.round(sg * 3), hs = new Float32Array(36);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = xi + i, y = yi + j; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || i * i + j * j > r * r) continue; const q = y * W + x, a = I[q + 1] - I[q - 1], b = I[q + W] - I[q - W]; hs[((Math.atan2(b, a) / (2 * Math.PI) + 1) * 36 | 0) % 36] += Math.hypot(a, b) * Math.exp(-(i * i + j * j) / (2 * sg * sg)); }
    for (let t = 0; t < 4; t++) { const c = hs.slice(); for (let i = 0; i < 36; i++) hs[i] = (c[(i + 35) % 36] + c[i] + c[(i + 1) % 36]) / 3; }
    const mx = Math.max(...hs); let adet = 0; for (let i = 0; i < 36 && adet < 2; i++) { const a = hs[(i + 35) % 36], b = hs[i], c = hs[(i + 1) % 36]; if (b < 0.8 * mx || b <= a || b < c) continue; L.push({ p, ac: (i + 0.5 + 0.5 * (a - c) / (a - 2 * b + c)) / 36 * 2 * Math.PI }); adet++; }
  }
  L.sort((a, b) => b.p.sg * 2 ** b.p.o - a.p.sg * 2 ** a.p.o);
  const n = L.length, X = new Float32Array(n), Y = new Float32Array(n), O = new Float32Array(n), D = new Uint8Array(n * 128), f = new Float32Array(128);
  L.forEach(({ p, ac }, m) => {
    const { G, W, H } = piramit[p.o], I = G[p.s], c = Math.cos(ac), s = Math.sin(ac), hw = 3 * p.sg, r = Math.min(Math.round(hw * Math.SQRT2 * 2.5), 60), xi = Math.round(p.x), yi = Math.round(p.y); f.fill(0);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const dx = xi + i - p.x, dy = yi + j - p.y, u = (c * dx + s * dy) / hw, v = (-s * dx + c * dy) / hw, cb = u + 1.5, rb = v + 1.5; if (cb <= -1 || rb <= -1 || cb >= 4 || rb >= 4) continue;
      const x = xi + i, y = yi + j; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      const q = y * W + x, a = I[q + 1] - I[q - 1], b = I[q + W] - I[q - W], mg = Math.hypot(a, b) * Math.exp(-(u * u + v * v) / 8); let ob = ((Math.atan2(b, a) - ac) / (2 * Math.PI) + 2) % 1 * 8;
      const r0 = Math.floor(rb), c0 = Math.floor(cb), o0 = ob | 0, fr = rb - r0, fc = cb - c0, fo = ob - o0;
      for (let A = 0; A < 2; A++) { const R = r0 + A; if (R < 0 || R > 3) continue; const va = mg * (A ? fr : 1 - fr); for (let B = 0; B < 2; B++) { const C = c0 + B; if (C < 0 || C > 3) continue; const vb = va * (B ? fc : 1 - fc), t = (R * 4 + C) * 8; f[t + (o0 & 7)] += vb * (1 - fo); f[t + (o0 + 1 & 7)] += vb * fo; } }
    }
    let t = 0; for (const v of f) t += v * v; t = 0.2 * Math.sqrt(t); let z = 0; for (let i = 0; i < 128; i++) { if (f[i] > t) f[i] = t; z += f[i] * f[i]; } z = 512 / (Math.sqrt(z) || 1); for (let i = 0; i < 128; i++) D[m * 128 + i] = Math.min(255, f[i] * z);
    const k = 2 ** p.o; X[m] = p.x * k + 0.5; Y[m] = p.y * k + 0.5; O[m] = p.sg * k;
  });
  return { n, x: X, y: Y, olcek: O, d: D };
}

let ws; const wasm = () => ws ||= new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(WASM), c => c.charCodeAt(0)))).exports;
// Karşılıklı en iyi + oran testi. enCok: yalnız en büyük ölçekli ilk özellikler
export function eslestir(A, B, enCok = 1e9, oran = 0.8) {
  const W = wasm(), na = Math.min(A.n, enCok), nb = Math.min(B.n, enCok), gerek = 64 + (na + nb) * 256; if (!na || nb < 2) return new Int32Array(0); if (W.m.buffer.byteLength < gerek) W.m.grow(Math.ceil((gerek - W.m.buffer.byteLength) / 65536));
  const M = new Int16Array(W.m.buffer), I = new Int32Array(W.m.buffer), pa = 64, pb = 64 + na * 256; M.set(A.d.subarray(0, na * 128), pa / 2); M.set(B.d.subarray(0, nb * 128), pb / 2);
  const out = [], uz = v => Math.acos(Math.min(1, v / 262144)), kos = oran;
  for (let i = 0; i < na; i++) { W.b(pa + i * 256, pb, nb, 0); const j = I[0]; if (uz(I[1]) > kos * uz(I[2])) continue; W.b(pb + j * 256, pa, na, 0); if (I[0] === i) out.push(i, j); }
  return Int32Array.from(out);
}
