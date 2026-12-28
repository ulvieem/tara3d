// Nesne ayırma: U2Net-p (ONNX) + matın bilinen kısımları + renk modeli.
import { ISARETLER, ISARET, MODUL, KODLAR } from './mat.js';
import { izdusum } from './kirp.js';
let ort, oturum;
export async function modelYukle(ortMod, yol) {
  ort = ortMod; oturum = await ort.InferenceSession.create(yol, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
const N = 320;

// Dörtgen maskesi (mm dikdörtgeni görüntüye izdüşür)
function dortgenDoldur(kam, x0, y0, x1, y1, fn) {
  const q = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]].map(p => izdusum(kam, p[0], p[1], 0)); if (q.some(p => p[2] < 5)) return;
  const ya = Math.max(0, Math.floor(Math.min(...q.map(p => p[1])))), yb = Math.min(kam.h - 1, Math.ceil(Math.max(...q.map(p => p[1]))));
  for (let y = ya; y <= yb; y++) {
    let a = 1e9, b = -1e9; const Y = y + 0.5;
    for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; if ((p[1] <= Y) !== (r[1] <= Y)) { const x = p[0] + (Y - p[1]) / (r[1] - p[1]) * (r[0] - p[0]); a = Math.min(a, x); b = Math.max(b, x); } }
    for (let x = Math.max(0, Math.round(a)); x < Math.min(kam.w, Math.round(b)); x++) fn(y * kam.w + x);
  }
}

// Görünen işaretleri kâğıt rengine boya: ayırıcının dikkatini dağıtmasın. Kesin arka plan maskesi döner.
export function isaretleriSil(rgb, kam, gorunen) {
  const kesin = new Uint8Array(kam.w * kam.h), gor = new Set(gorunen);
  const kagit = [0, 0, 0], murekkep = [0, 0, 0]; let nk = 0;
  for (const id of gorunen) {
    const m = ISARETLER[id], h = ISARET / 2 + 2.5, renk = [0, 0, 0]; let n = 0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const [u, v] = izdusum(kam, m.x + dx * (h + .5), m.y + dy * (h + .5), 0), i = (v | 0) * kam.w + (u | 0);
      if (u < 0 || v < 0 || u >= kam.w || v >= kam.h) continue;
      for (let c = 0; c < 3; c++) renk[c] += rgb[i * 3 + c]; n++;
    }
    if (!n) continue;
    { const [u, v] = izdusum(kam, m.x - 12.5, m.y, 0), i = (v | 0) * kam.w + (u | 0);
      if (u >= 0 && v >= 0 && u < kam.w && v < kam.h) { for (let c = 0; c < 3; c++) { kagit[c] += renk[c] / n; murekkep[c] += rgb[i * 3 + c]; } nk++; } }
    dortgenDoldur(kam, m.x - h, m.y - h, m.x + h, m.y + h, i => { for (let c = 0; c < 3; c++) rgb[i * 3 + c] = renk[c] / n; });
    dortgenDoldur(kam, m.x - 15, m.y - 15, m.x + 15, m.y + 15, i => { kesin[i] = 1; });
  }
  // Nesnenin kısmen kapattığı işaretler: yalnız siyah olması gereken ve mürekkep renginde görünen pikseller
  if (nk) for (const m of ISARETLER) {
    if (gor.has(m.id)) continue;
    const b = ISARET / MODUL, tas = 0.4;
    for (let y = 0; y < MODUL; y++) for (let x = 0; x < MODUL; x++) {
      const kenar = x === 0 || y === 0 || x === 5 || y === 5;
      if (!kenar && KODLAR[m.id] >> (15 - ((y - 1) * 4 + x - 1)) & 1) continue;
      const X = m.x - 15 + x * b, Y = m.y + 15 - y * b;
      dortgenDoldur(kam, X - tas, Y - b - tas, X + b + tas, Y + tas, i => {
        const r = rgb[i * 3], g = rgb[i * 3 + 1], l = rgb[i * 3 + 2], k = (r + g + l) / 3, mk = (murekkep[0] + murekkep[1] + murekkep[2]) / 3 / nk, pk = (kagit[0] + kagit[1] + kagit[2]) / 3 / nk;
        if (k < mk + (pk - mk) * 0.3 && Math.max(r, g, l) - Math.min(r, g, l) < 28) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = kagit[c] / nk;
      });
    }
  }
  return kesin;
}

export async function ayir(rgb, w, h) { // -> Float32 olasılık (w*h)
  const t = new Float32Array(3 * N * N); let enb = 1;
  for (let i = 0; i < rgb.length; i++) if (rgb[i] > enb) enb = rgb[i];
  const ort_ = [.485, .456, .406], std = [.229, .224, .225], L = Math.max(w, h), ox = (L - w) / 2, oy = (L - h) / 2;
  const al = (x, y, c) => rgb[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 3 + c];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x + .5) * L / N - .5 - ox, Y = (y + .5) * L / N - .5 - oy, xi = Math.floor(X), yi = Math.floor(Y), a = X - xi, b = Y - yi;
    for (let c = 0; c < 3; c++) t[c * N * N + y * N + x] = (((al(xi, yi, c) * (1 - a) + al(xi + 1, yi, c) * a) * (1 - b) + (al(xi, yi + 1, c) * (1 - a) + al(xi + 1, yi + 1, c) * a) * b) / enb - ort_[c]) / std[c];
  }
  const g = new ort.Tensor('float32', t, [1, 3, N, N]), r = await oturum.run({ [oturum.inputNames[0]]: g }, [oturum.outputNames[0]]), p = r[oturum.outputNames[0]].data;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = Math.max(0, Math.min(N - 1.001, (x + .5 + ox) * N / L - .5)), Y = Math.max(0, Math.min(N - 1.001, (y + .5 + oy) * N / L - .5)), xi = X | 0, yi = Y | 0, a = X - xi, b = Y - yi, i = yi * N + xi;
    out[y * w + x] = (p[i] * (1 - a) + p[i + 1] * a) * (1 - b) + (p[i + N] * (1 - a) + p[i + N + 1] * a) * b;
  }
  return out;
}
