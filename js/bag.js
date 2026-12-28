// Çekim sırasında çalışan işçi: yeni kare öncekilere bağlanıyor mu?
import { sift, eslestir, esitle } from './ozellik.js';
import { ozRansac } from './sfm.js';
const L = [], F = 0.76;
self.onmessage = ({ data: { no, gri, w, h } }) => {
  const o = { ...sift(esitle(gri, w, h), w, h, 1100), w, h }, s = Math.max(w, h) * F, nok = (o, i) => [(o.x[i] - w / 2) / s, (o.y[i] - h / 2) / s]; let en = 0;
  // yeni karelerden geriye; yeterince güçlü bağ bulununca dur
  for (let k = L.length - 1; k >= 0 && en < 60; k--) { const m = eslestir(L[k], o); if (m.length < 30) continue; const q = [], r = []; for (let i = 0; i < m.length; i += 2) { q.push(nok(L[k], m[i])); r.push(nok(o, m[i + 1])); } const e = ozRansac(q, r, 2 / s, 80); if (e) en = Math.max(en, e.ic.length); }
  L.push(o); self.postMessage({ no, ilk: L.length === 1, bag: en, nokta: o.n });
};
