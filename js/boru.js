// İşlem hattı: kareler -> pozlar -> maskeler -> kabuk -> derinlik -> mesh. Tarayıcıda ve Node'da çalışır.
import { kalibre, kameraYeri } from './poz.js';
import { kirpKamera, kirp } from './kirp.js';
import { ayir as yerelAyir, isaretleriSil } from './maske.js';
import * as H from './hacim.js';
import * as M from './mesh.js';
import { zeminOrnekle, mozaik, renkModeli, kanitla, birlesikP } from './zemin.js';

export class TaramaHatasi extends Error {}
const KALITE = { hizli: { voksel: 110, kirp: 320 }, normal: { voksel: 160, kirp: 448 }, ince: { voksel: 220, kirp: 576 } };

// Kısmen kapalı/yanlış okunan işaretleri atarak kalibre et
export function pozCoz(kareler) {
  let r = kalibre(kareler);
  for (let tur = 0; tur < 2; tur++) {
    let at = 0;
    kareler.forEach((k, i) => {
      const p = r.pozlar[i]; if (!p || k.isaretler.length < 5) return;
      const s = Math.max(k.w, k.h), kam = { ...p, f: r.K[0], cx: 0, cy: 0 };
      const e = k.isaretler.map(m => isaretHatasi(m, kam, r.K, s, k)), ort = e.slice().sort((a, b) => a - b)[e.length >> 1], sinir = Math.max(s * 0.0006, ort * 3.5);
      const kal = k.isaretler.filter((_, j) => e[j] < sinir); if (kal.length >= 4 && kal.length < k.isaretler.length) { at += k.isaretler.length - kal.length; k.isaretler = kal; }
    });
    if (!at) break; r = kalibre(kareler);
  }
  return r;
}
import { ISARETLER } from './mat.js';
function isaretHatasi(m, kam, K, s, k) {
  let e = 0; const { R, t } = kam;
  for (let c = 0; c < 4; c++) { const [X, Y] = ISARETLER[m.id].koseler[c], z = R[6] * X + R[7] * Y + t[2], u = (R[0] * X + R[1] * Y + t[0]) / z, v = (R[3] * X + R[4] * Y + t[1]) / z, d = 1 + K[1] * (u * u + v * v); e = Math.max(e, Math.hypot((K[0] * u * d + K[2]) * s + k.w / 2 - m.k[c][0], (K[0] * v * d + K[3]) * s + k.h / 2 - m.k[c][1])); }
  return e;
}

// En çok `adet` işi aynı anda yürüt, sırayı koru
async function paralel(liste, adet, is) {
  const out = new Array(liste.length); let s = 0;
  await Promise.all(Array.from({ length: Math.min(adet, liste.length) }, async () => { while (s < liste.length) { const i = s++; out[i] = await is(liste[i], i); } }));
  return out;
}

/* kareler: [{w,h,isaretler, oku: async()=>rgba}]
   ayir(rgb,w,h) ve derinlikHavuz(veri,har,say) verilirse işler yardımcı işçilere dağıtılır. */
export async function islet(kareler, { kalite = 'normal', detay = true, ilerleme = () => {}, derinlikHavuz = null, ayir = yerelAyir, esZaman = 1, hataAyikla = false } = {}) {
  const Q = KALITE[kalite]; ilerleme(0, 'Kamera konumları hesaplanıyor');
  const { K, pozlar } = pozCoz(kareler);
  const iyi = []; pozlar.forEach((p, i) => { const s = Math.max(kareler[i].w, kareler[i].h); if (p && kareler[i].isaretler.length >= 4 && p.hata < s * 0.0016 && kameraYeri(p)[2] > 20) iyi.push(i); });
  if (iyi.length < 8) throw new TaramaHatasi(`Yalnızca ${iyi.length} karenin konumu bulunabildi. Matın çoğu görünecek şekilde, net ve en az 20 kare çekin.`);

  // 1. geçiş: seyrek ve kaba, nesnenin yerini bul
  const nk = Math.min(iyi.length, 12), kaba = Array.from({ length: nk }, (_, i) => iyi[Math.floor(i * iyi.length / nk)]);
  const maskele = async (i, kutu, boyut, kare, pay, zm) => {
    const g = kareler[i], tam = await g.oku(), kam = kirpKamera(pozlar[i], kutu, boyut, kare, pay), c = kirp(tam, g.w, g.h, K, kam), zem = zm && zeminOrnekle(tam, g.w, g.h, K, pozlar[i], zm[0], zm[1]), ham = c.rgb.slice();
    const kesin = isaretleriSil(c.rgb, kam, g.isaretler.map(m => m.id)), p = await ayir(c.rgb, kam.w, kam.h);
    for (let q = 0; q < p.length; q++) if (kesin[q]) p[q] = 0;
    return { kam, rgb: ham, ham, zem, kesin, p, gecerli: c.gecerli, sdf: H.isaretliUzaklik(p, kam.w, kam.h) };
  };
  const bul = async (kutu, bas, oran) => { let n = 0; const G = await paralel(kaba, esZaman, async i => { const g = await maskele(i, kutu, 320, true, 0.02); ilerleme(bas + oran * ++n / nk, 'Nesne aranıyor'); return g; }); const iz = H.izgaraYap(kutu, 3), F = H.kabuk(iz, G, 0.2); for (let q = 0; q < F.length; q++) F[q] += 3; /* ince uzantılar kaybolmasın */ const hac = H.temizle(iz, F); return { kb: H.sinirKutusu(iz, F), hac }; };
  let { kb, hac } = await bul([-65, -105, 0, 65, 105, 170], 0.03, 0.17);
  if (kb && kb[5] > 155) ({ kb, hac } = await bul([-75, -115, 0, 75, 115, 300], 0.1, 0.1));
  if (!kb || hac < 400) throw new TaramaHatasi('Matın ortasında nesne bulunamadı. Nesneyi boş alana koyun; zemine benziyorsa altına farklı renkte bir kâğıt serin.');
  const b = [kb[0] - 4, kb[1] - 4, 0, kb[3] + 4, kb[4] + 4, kb[5] + 5];

  // 2. geçiş: sıkı kırpıntı, tüm kareler
  const zm = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2]; let nm = 0;
  const gor = await paralel(iyi, esZaman, async i => {
    const g = await maskele(i, b, Q.kirp, false, 0.1, zm); g.gri = new Uint8Array(g.kam.w * g.kam.h);
    for (let q = 0; q < g.gri.length; q++) g.gri[q] = g.rgb[q * 3] * 0.35 + g.rgb[q * 3 + 1] * 0.45 + g.rgb[q * 3 + 2] * 0.2;
    ilerleme(0.2 + 0.4 * ++nm / iyi.length, 'Nesne arka plandan ayrılıyor'); return g;
  });
  ilerleme(0.6, 'Zemin karşılaştırılıyor');
  const moz = mozaik(gor, ...zm), renk = renkModeli(gor, moz.kaz);
  gor.forEach((g, i) => { g.zem = null; kanitla(g, i, moz, renk); g.p = birlesikP(g); for (let q = 0; q < g.p.length; q++) if (g.kesin[q]) g.p[q] = 0; g.sdf = H.isaretliUzaklik(g.p, g.kam.w, g.kam.h); });
  const enk = Math.max(b[3] - b[0], b[4] - b[1], b[5]), iz = H.izgaraYap(b, enk / Q.voksel);
  ilerleme(0.61, 'Hacim oyuluyor');
  { const izk = H.izgaraYap(b, enk / 80); H.uzlas(izk, gor, 0.2, enk * 0.03); H.uzlas(izk, gor, 0.12, enk * 0.025); }
  if (!hataAyikla) for (const g of gor) g.kan = g.p = g.rgb = g.ham = g.kesin = null;
  let F = H.kabuk(iz, gor, 0.05); H.temizle(iz, F);
  const kabukF = F, kapsam = { har: null };
  if (detay) {
    // kaba ızgara: derinlik başlangıcı
    const iz2 = H.izgaraYap(b, enk / Math.min(110, Q.voksel)), F2 = H.kabuk(iz2, gor, 0.05); H.temizle(iz2, F2);
    // maskeleri uzlaşılmış kabuğun siluetleriyle değiştir (komşu denetiminde kullanılır)
    const d0s = gor.map(g => { const D = H.kabukDerinlik(iz2, F2, g.kam); const s = H.isaretliUzaklik(D, g.kam.w, g.kam.h); g.disarda = Uint8Array.from(s, v => v < -2.5 ? 1 : 0); g.sdf = null; return D; });
    const kam = gor.map(g => g.kam), kom = kam.map((_, r) => H.komsuSec(kam, r, 4)), enDerin = Math.min(45, enk * 0.4), har = new Array(gor.length); let n = 0;
    const biri = r => { return H.derinlik(gor, r, kom[r], d0s[r], enDerin); }, say = () => ilerleme(0.65 + 0.25 * ++n / gor.length, 'Yüzey ayrıntıları çözülüyor');
    if (derinlikHavuz) await derinlikHavuz({ gor, kom, d0s, enDerin }, har, say); else for (let r = 0; r < gor.length; r++) { har[r] = biri(r); say(); }
    const tol = Math.max(0.8, enk * 0.012);
    for (let r = 0; r < gor.length; r++) har[r].Y = H.tutarlilik(gor, har, r, H.komsuSec(kam, r, 8), tol);
    ilerleme(0.92, 'Yüzeyler birleştiriliyor');
    F = H.birlestir(iz, F, gor, har, Math.max(1.5, 3.2 * iz.h)); kapsam.har = har;
  }
  F = H.alanYumusat(iz, F, 1);
  ilerleme(0.95, 'Mesh oluşturuluyor');
  const son = meshYap(iz, F, { ucgen: UCGEN[kalite] }); ilerleme(1, 'Bitti');
  return { ...son, iz, F, kullanilan: iyi.length, toplam: kareler.length, K, pozlar, _: { iz, kabukF, gor, har: kapsam.har } };
}

export const UCGEN = { hizli: 60000, normal: 140000, ince: 250000 };
// Hacim alanından baskıya hazır mesh. kes: alttan kesilecek yükseklik (mm)
export function meshYap(iz0, F0, { ucgen = 140000, kes = 0, yumusat = 4 } = {}) {
  // kesim: alttan k katman atılır; yeni ilk iki katmanın ortası z=0 olur, taban düz kalır
  const k = Math.max(0, Math.min(iz0.nz - 4, Math.round(kes / iz0.h))), iz = { ...iz0, nz: iz0.nz - k }, F = F0.slice(k * iz0.nx * iz0.ny);
  H.kapat(iz, F); H.temizle(iz, F); H.kapat(iz, F);
  let m = M.yuzeyCikar(iz, F); if (!m.t.length) throw new TaramaHatasi('Yüzey oluşturulamadı.');
  for (let i = 2; i < m.v.length; i += 3) if (m.v[i] < 1e-3) m.v[i] = 0;
  if (yumusat) m = M.yumusat(m, yumusat); m = M.sadelestir(m, ucgen);
  const d = M.denetle(m), ox = (d.kutu[0] + d.kutu[3]) / 2, oy = (d.kutu[1] + d.kutu[4]) / 2;
  return { mesh: m, bilgi: d, merkez: [ox, oy] };
}
