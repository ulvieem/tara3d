// Bozulması giderilmiş, bilinen sanal kameralı görüntü kırpıntıları.
// kam: {f,cx,cy,w,h,R,t} (piksel; piksel merkezi +0.5)
export function izdusum(k, X, Y, Z) {
  const { R, t } = k, z = R[6] * X + R[7] * Y + R[8] * Z + t[2];
  return [k.f * (R[0] * X + R[1] * Y + R[2] * Z + t[0]) / z + k.cx, k.f * (R[3] * X + R[4] * Y + R[5] * Z + t[1]) / z + k.cy, z];
}

// kutu [x0,y0,z0,x1,y1,z1] mm; görüntüdeki yerini kapsayan en çok `boyut` piksellik kırpıntı kamerası
export function kirpKamera(poz, kutu, boyut, kare = false, pay = 0.06) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const g = { ...poz, f: 1, cx: 0, cy: 0 };
  for (let i = 0; i < 8; i++) {
    const [u, v, z] = izdusum(g, kutu[i & 1 ? 3 : 0], kutu[i & 2 ? 4 : 1], kutu[i & 4 ? 5 : 2]);
    if (z < 10) continue;
    a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); d = Math.max(d, v);
  }
  let W = (c - a) * (1 + 2 * pay), H = (d - b) * (1 + 2 * pay); const mx = (a + c) / 2, my = (b + d) / 2;
  if (kare) W = H = Math.max(W, H);
  const f = boyut / Math.max(W, H), w = Math.max(16, Math.round(W * f)), h = Math.max(16, Math.round(H * f));
  return { R: poz.R, t: poz.t, f, cx: w / 2 - mx * f, cy: h / 2 - my * f, w, h };
}

// K: poz.js kalibrasyonu. Dönen rgb Uint8 (3 kanal) ve gecerli (görüntü dışı=0)
export function kirp(src, W, H, K, kam) {
  const s = Math.max(W, H), { w, h, f, cx, cy } = kam, out = new Uint8ClampedArray(w * h * 3), gec = new Uint8Array(w * h);
  const oran = K[0] * s / f, n = oran > 1.4 ? Math.min(4, Math.ceil(oran)) : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, m = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (x + (i + 0.5) / n - cx) / f, v = (y + (j + 0.5) / n - cy) / f, d = 1 + K[1] * (u * u + v * v);
      const X = (K[0] * u * d + K[2]) * s + W / 2 - 0.5, Y = (K[0] * v * d + K[3]) * s + H / 2 - 0.5;
      if (!(X >= 0 && Y >= 0 && X < W - 1 && Y < H - 1)) continue;
      const xi = X | 0, yi = Y | 0, p = X - xi, q = Y - yi, o = (yi * W + xi) * 4, a = (1 - p) * (1 - q), c = p * (1 - q), e = (1 - p) * q, z = p * q, W4 = W * 4;
      r += src[o] * a + src[o + 4] * c + src[o + W4] * e + src[o + W4 + 4] * z;
      g += src[o + 1] * a + src[o + 5] * c + src[o + W4 + 1] * e + src[o + W4 + 5] * z;
      b += src[o + 2] * a + src[o + 6] * c + src[o + W4 + 2] * e + src[o + W4 + 6] * z; m++;
    }
    const i = (y * w + x) * 3;
    if (m) { out[i] = r / m; out[i + 1] = g / m; out[i + 2] = b / m; gec[y * w + x] = 1; }
  }
  return { rgb: out, gecerli: gec };
}
