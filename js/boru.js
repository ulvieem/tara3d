// İşlem hattı: kareler -> pozlar -> maskeler -> kabuk -> derinlik -> mesh. Tarayıcıda ve Node'da çalışır.
import { kalibre, kameraYeri } from './poz.js';
import { izdusum, kirpKamera, kirp } from './kirp.js';
import { ayir as yerelAyir, isaretleriSil } from './maske.js';
import * as H from './hacim.js';
import { yapiCoz, zemineOturt } from './sfm.js';
import * as M from './mesh.js';
import { zeminOrnekle, mozaik, renkModeli, kanitla, birlesikP, zeminBul, zemineBoya, ZN, ADIM } from './zemin.js';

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

/* Matsız mod: ortak noktalardan kamera pozları. ozellikler: [{n,x,y,olcek,d,w,h}] ;
   eslestirToplu(ciftler, enCok, oran) -> [Int32Array]. Ölçek gerçek değildir. */
export async function matsizPoz(oz, eslestirToplu, ilerleme = () => {}) {
  const n = oz.length, hep = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) hep.push([i, j]);
  const kaba = await eslestirToplu(hep, 500, 0.85), say = hep.map((c, k) => [c, kaba[k].length]); ilerleme(0.15);
  const sec = new Set(); for (let i = 0; i < n; i++) say.filter(([c]) => c[0] === i || c[1] === i).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(s => sec.add(s[0]));
  hep.forEach(c => { if (c[1] - c[0] <= 2) sec.add(c); }); // art arda çekilenler hep denenir
  const L = [...sec], m = await eslestirToplu(L, 1e9, 0.8); ilerleme(0.4);
  const C = L.map(([i, j], k) => ({ i, j, m: m[k] })).filter(c => c.m.length >= 36), r = C.length ? yapiCoz(oz, C, { ilerleme: o => ilerleme(0.4 + 0.6 * o) }) : null;
  const yardim = ' Nesnenin altına gazete ya da desenli bir örtü serin, kareler arasında küçük adımlarla ilerleyin.';
  if (!r || r.sayi < Math.max(8, n * 0.4)) throw new TaramaHatasi(`${n} karenin yalnızca ${r ? r.sayi : 0} tanesi birbirine bağlanabildi.` + yardim);
  if (r.uyum < 0.6) throw new TaramaHatasi('Kareler tutarlı biçimde birleştirilemedi.' + yardim);
  const z = zemineOturt(r); if (!z) throw new TaramaHatasi('Zemin düzlemi bulunamadı.' + yardim);
  return { K: r.K, pozlar: z.pozlar, sayi: r.sayi, duzlem: z.duzlem, uyum: r.uyum };
}

// En çok `adet` işi aynı anda yürüt, sırayı koru
async function paralel(liste, adet, is) {
  const out = new Array(liste.length); let s = 0;
  await Promise.all(Array.from({ length: Math.min(adet, liste.length) }, async () => { while (s < liste.length) { const i = s++; out[i] = await is(liste[i], i); } }));
  return out;
}

/* kareler: [{w,h,isaretler, oku: async()=>rgba}]
   ayir(rgb,w,h) ve derinlikHavuz(veri,har,say) verilirse işler yardımcı işçilere dağıtılır. */
export async function islet(kareler, { kalite = 'normal', detay = true, ilerleme = () => {}, derinlikHavuz = null, ayir = yerelAyir, esZaman = 1, hataAyikla = false, hazirPoz = null } = {}) {
  const Q = KALITE[kalite]; ilerleme(0, 'Kamera konumları hesaplanıyor');
  const { K, pozlar } = hazirPoz || pozCoz(kareler); // hazirPoz: matsız mod
  const iyi = []; pozlar.forEach((p, i) => { const s = Math.max(kareler[i].w, kareler[i].h); if (p && (hazirPoz || kareler[i].isaretler.length >= 4) && p.hata < s * 0.0016 && kameraYeri(p)[2] > 20) iyi.push(i); });
  if (iyi.length < 8) throw new TaramaHatasi(`Yalnızca ${iyi.length} karenin konumu bulunabildi. ${hazirPoz ? 'Kareleri birbirine daha yakın açılardan' : 'Matın çoğu görünecek şekilde'}, net ve en az 20 kare çekin.`);

  // 1. geçiş: seyrek ve kaba, nesnenin yerini bul
  const nk = Math.min(iyi.length, 12), kaba = Array.from({ length: nk }, (_, i) => iyi[Math.floor(i * iyi.length / nk)]);
  let zemM = null; // matsız: ön zemin mozaiği
  const maskele = async (i, kutu, boyut, kare, pay, zm) => {
    const g = kareler[i], tam = await g.oku(), kam = kirpKamera(pozlar[i], kutu, boyut, kare, pay), c = kirp(tam, g.w, g.h, K, kam), zem = zm && zeminOrnekle(tam, g.w, g.h, K, pozlar[i], zm[0], zm[1]), ham = c.rgb.slice();
    const kesin = hazirPoz ? new Uint8Array(kam.w * kam.h) : isaretleriSil(c.rgb, kam, g.isaretler.map(m => m.id)); if (zemM) zemineBoya(c.rgb, zeminBul(c.rgb, kam, zemM, c.gecerli));
    const p = await ayir(c.rgb, kam.w, kam.h);
    for (let q = 0; q < p.length; q++) if (kesin[q]) p[q] = 0;
    return { kam, rgb: ham, ham, zem, kesin, p, gecerli: c.gecerli, sdf: H.isaretliUzaklik(p, kam.w, kam.h) };
  };
  const bul = async (kutu, bas, oran) => { let n = 0; const G = await paralel(kaba, esZaman, async i => { const g = await maskele(i, kutu, 320, true, 0.02); ilerleme(bas + oran * ++n / nk, 'Nesne aranıyor'); return g; }); const iz = H.izgaraYap(kutu, 3), F = H.kabuk(iz, G, 0.2); for (let q = 0; q < F.length; q++) F[q] += 3; /* ince uzantılar kaybolmasın */ const hac = H.temizle(iz, F); return { kb: H.sinirKutusu(iz, F), hac }; };
  // Matsız: nesneyi önce ağ kullanmadan, zemin düzlemine uymayan bölge olarak bul
  const geoBul = async kutu => {
    let n = 0; const G = await paralel(kaba, 1, async i => { const g = kareler[i], tam = await g.oku(), kam = kirpKamera(pozlar[i], kutu, 320, true, 0.02), c = kirp(tam, g.w, g.h, K, kam); ilerleme(0.03 + 0.07 * ++n / nk, 'Nesne aranıyor'); return { kam, rgb: c.rgb, gecerli: c.gecerli, p: new Float32Array(kam.w * kam.h), zem: zeminOrnekle(tam, g.w, g.h, K, pozlar[i], 0, 0) }; });
    zemM = mozaik(G, 0, 0);
    for (const g of G) { g.zem = null; g.s = zeminBul(g.rgb, g.kam, zemM, g.gecerli); }
    // oylama: zemini gören ışın hacmi boşaltır; duvar gibi zemin dışı yönler çekimserdir
    const iz = H.izgaraYap(kutu, 3); let F = new Float32Array(iz.nx * iz.ny * iz.nz), q = 0;
    for (let z = 0; z < iz.nz; z++) for (let y = 0; y < iz.ny; y++) for (let x = 0; x < iz.nx; x++, q++) {
      let bos = 0, dolu = 0; for (const { kam, s, gecerli } of G) { const [u, v] = izdusum(kam, iz.o[0] + x * iz.h, iz.o[1] + y * iz.h, iz.o[2] + z * iz.h), i = (v | 0) * kam.w + (u | 0); if (u < 0 || v < 0 || u >= kam.w || v >= kam.h || !gecerli[i]) continue; if (s[i] === 1) bos++; else if (s[i] === 2) dolu++; }
      F[q] = dolu >= Math.max(3, nk * 0.4) && bos <= 0.2 * (bos + dolu) ? 1 : -1;
    }
    // ince sızıntıları kes: aşındır, en büyük parçayı al, geri büyüt
    const ko = (A, enk) => { const B = A.slice(), { nx, ny, nz } = iz; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const o = (z * ny + y) * nx + x; for (const [i, v, n] of [[1, x, nx], [nx, y, ny], [nx * ny, z, nz]]) { if (v > 0 && enk(A[o - i], B[o])) B[o] = A[o - i]; if (v < n - 1 && enk(A[o + i], B[o])) B[o] = A[o + i]; } } return B; };
    const kuc = (a, b) => a < b, buy = (a, b) => a > b, F0 = F; F = ko(ko(F, kuc), kuc); if (!F.some(v => v > 0)) F = F0; const bos = H.temizle(iz, F); if (F !== F0) { F = ko(ko(ko(F, buy), buy), buy).map((v, q) => Math.min(v, F0[q])); }
    const hac = bos && H.temizle(iz, F), kb = H.sinirKutusu(iz, F); if (hataAyikla) hataAyikla.geo = { G, zemM };
    if (hataAyikla) console.log('geo', kb, hac);
    // nesnenin oturduğu yer hiçbir karede görünmez; mozaik orada nesnenin rengini taşır, güvenme
    if (kb) for (let z = 0; z < iz.nz; z++) for (let y = 0; y < iz.ny; y++) for (let x = 0; x < iz.nx; x++) if (F[(z * iz.ny + y) * iz.nx + x] > 0) { const a = Math.round((iz.o[0] + x * iz.h) / ADIM + ZN / 2), b = Math.round((iz.o[1] + y * iz.h) / ADIM + ZN / 2); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (a + i >= 0 && b + j >= 0 && a + i < ZN && b + j < ZN) zemM.ok[(b + j) * ZN + a + i] = 0; }
    return { kb, hac };
  };
  let geo = null; if (hazirPoz) { geo = await geoBul([-150, -150, 0, 150, 150, 300]); if (geo.kb && (geo.hac < 400 || Math.max(-geo.kb[0], -geo.kb[1], geo.kb[3], geo.kb[4]) > 140)) geo = null; }
  const gk = geo?.kb; if (gk) { const e = 12 + 0.15 * Math.max(gk[3] - gk[0], gk[4] - gk[1]); geo.kutu = [gk[0] - e, gk[1] - e, 0, gk[3] + e, gk[4] + e, Math.min(300, gk[5] * 1.3 + 15)]; }
  let { kb, hac } = gk ? await bul(geo.kutu, 0.1, 0.1) : await bul(hazirPoz ? [-105, -105, 0, 105, 105, 190] : [-65, -105, 0, 65, 105, 170], 0.03, 0.17);
  if (!gk && kb && (kb[5] > (hazirPoz ? 175 : 155) || (hazirPoz && Math.max(-kb[0], -kb[1], kb[3], kb[4]) > 100))) ({ kb, hac } = await bul(hazirPoz ? [-150, -150, 0, 150, 150, 300] : [-75, -115, 0, 75, 115, 300], 0.1, 0.1));
  if (!kb || hac < 400) throw new TaramaHatasi(hazirPoz ? 'Nesne bulunamadı. Nesne karelerin ortasında ve tümüyle görünür olmalı, zeminden farklı renkte durmalı.' : 'Matın ortasında nesne bulunamadı. Nesneyi boş alana koyun; zemine benziyorsa altına farklı renkte bir kâğıt serin.');
  if (hazirPoz && [0, 1, 3, 4].filter(i => Math.abs(kb[i] - (gk ? geo.kutu : [-150, -150, 0, 150, 150])[i]) < 5 || Math.abs(kb[i]) > 144).length >= 3) throw new TaramaHatasi('Nesne zeminden ayırt edilemedi. Zeminden farklı renkte durmalı; altına başka desende bir örtü serip yeniden çekin.');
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
