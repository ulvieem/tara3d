// Canlı çekim: mat takibi, açı kadranı ve otomatik kare alma
import { griYap, isaretBul, netlik } from './algila.js';
import { kalibre, kameraYeri } from './poz.js';
import { ISARETLER } from './mat.js';
export const HALKA = [{ alt: 8, ust: 33, n: 16 }, { alt: 33, ust: 53, n: 14 }, { alt: 53, ust: 82, n: 10 }]; // yükseliş açısı bantları
export const HEDEF = HALKA.reduce((s, h) => s + h.n, 0);
const $ = i => document.getElementById(i);

// Telefonun yönelimi -> arka kameranın bakış doğrultusu (dünya: z yukarı). iPhone izin ister; düğme dokunuşunda çağrılmalı.
let yon = null, dinliyor = false;
const yonDinle = e => {
  if (e.alpha == null || e.beta == null) return; const r = Math.PI / 180, a = e.alpha * r, b = e.beta * r, g = e.gamma * r, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  const d = [-(ca * sg + sa * sb * cg), -(sa * sg - ca * sb * cg), -(cb * cg)], t = performance.now(); // -z ekseni
  let hiz = 0; if (yon) { const dt = (t - yon.t) / 1000; hiz = Math.acos(Math.min(1, d[0] * yon.d[0] + d[1] * yon.d[1] + d[2] * yon.d[2])) / r / Math.max(dt, 0.008); hiz = yon.hiz * 0.7 + hiz * 0.3; } yon = { d, t, hiz };
};
export async function sensorIzni() {
  try { if (typeof DeviceOrientationEvent === 'undefined') return false; if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false; if (!dinliyor) { addEventListener('deviceorientation', yonDinle); dinliyor = true; } return true; } catch { return false; }
}

export class Cekim {
  constructor(kareAlindi) { this.v = $('video'); this.al = kareAlindi; this.k = document.createElement('canvas'); this.x = this.k.getContext('2d', { willReadFrequently: true }); this.tam = document.createElement('canvas'); this.sifirla(); }
  sifirla() { this.dolu = HALKA.map(h => new Uint8Array(h.n)); this.adet = 0; this.K = null; this.gozlem = []; this.net = []; this.sonKare = null; this.sonAn = 0; this.matsiz = false; this.kopuk = 0; this.bagli = 0; this.bagIsci?.terminate(); this.bagIsci = null; $('bag').hidden = true; yon = null; }
  async ac() {
    this.akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
    this.v.srcObject = this.akis; await this.v.play(); this.calis = true; this.onceki = null; this.dur = 0; this.kadran(null);
    try { this.kilit = await navigator.wakeLock?.request('screen'); } catch {}
    const don = () => { if (!this.calis) return; const t = performance.now(); try { this.tik(); } catch (e) { console.error(e); } setTimeout(don, Math.max(30, 110 - (performance.now() - t))); }; don();
  }
  kapat() { this.calis = false; this.akis?.getTracks().forEach(t => t.stop()); this.v.srcObject = null; this.kilit?.release?.().catch(() => {}); }
  // Kareyi arka planda öncekilerle eşleştir, sonucu hemen göster
  bagla(g, V, H) {
    if (!this.bagIsci) { this.bagIsci = new Worker(new URL('./bag.js', import.meta.url), { type: 'module' }); this.bagIsci.onmessage = ({ data }) => this.bagSonuc(data); this.bagIsci.onerror = e => { console.error(e.message); $('bag').hidden = true; }; }
    const s = Math.max(1, Math.max(V, H) / 960), w = Math.round(V / s), h = Math.round(H / s), k = document.createElement('canvas'); k.width = w; k.height = h; const x = k.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(this.tam, 0, 0, w, h); const gri = griYap(x.getImageData(0, 0, w, h).data, w, h); this.bagIsci.postMessage({ gri, w, h }, [gri.buffer]);
  }
  bagSonuc({ ilk, bag, nokta }) {
    const b = $('bag'); b.hidden = false; const iyi = bag >= 14, az = nokta < 150;
    if (ilk ? !az : iyi) { this.kopuk = 0; if (!ilk) this.bagli++; b.className = 'iyi'; b.textContent = ilk ? 'Zemin uygun' : 'Kare bağlandı'; }
    else { this.kopuk++; b.className = 'kotu'; b.textContent = az || this.kopuk > 3 ? 'Zeminde desen yetersiz, altına gazete ser' : 'Bu kare bağlanmadı, bir adım geri dön'; navigator.vibrate?.([60, 60, 60]); }
    if (this.kopuk === 4) this.uyar?.();
  }
  yaz(m) { if (this.son !== m) { this.son = m; $('yonerge').textContent = m; } }
  tik() {
    const V = this.v.videoWidth, H = this.v.videoHeight; if (!V || this.mesgul) return;
    const s = 720 / Math.max(V, H), w = Math.round(V * s), h = Math.round(H * s); if (this.k.width !== w || this.k.height !== h) { this.k.width = w; this.k.height = h; }
    if (this.matsiz) return this.tikMatsiz(V, H);
    this.x.drawImage(this.v, 0, 0, w, h); const g = griYap(this.x.getImageData(0, 0, w, h).data, w, h), m = isaretBul(g, w, h); this.ciz(m, w, h);
    if (m.length < 4) { this.onceki = null; this.yaz(m.length ? 'Matın daha çoğu görünsün' : 'Kamerayı mata doğrult'); this.kadran(null); return; }
    const r = kalibre([{ w, h, isaretler: m }], { sabitK: this.K || [0.76, 0, 0, 0] }).pozlar[0]; if (!r) return;
    const c = kameraYeri(r), uz = Math.hypot(...c), el = Math.asin(c[2] / uz) * 180 / Math.PI, az = (Math.atan2(c[1], c[0]) * 180 / Math.PI + 360) % 360; this.az = az;
    const hb = HALKA.findIndex(q => el >= q.alt && el < q.ust), ds = hb < 0 ? -1 : Math.floor(az / 360 * HALKA[hb].n) % HALKA[hb].n; this.kadran(az, hb, ds);
    // sarsıntı: ortak işaretlerin ekranda kayması
    let kay = 99; if (this.onceki) { let t = 0, n = 0; for (const a of m) { const b = this.onceki.get(a.id); if (b) { t += Math.hypot(a.k[0][0] - b[0][0], a.k[0][1] - b[0][1]); n++; } } if (n) kay = t / n; } this.onceki = new Map(m.map(a => [a.id, a.k]));
    const kosul = m.length < 6 ? 'Matın daha çoğu görünsün' : hb < 0 ? (el < 8 ? 'Biraz yukarı kaldır' : 'Çok tepeden, biraz alçal') : uz > 750 ? 'Yaklaş' : uz < 170 ? 'Biraz uzaklaş' : null;
    if (kosul) { this.yaz(kosul); this.dur = 0; return; }
    if (this.dolu[hb][ds]) { this.dur = 0; this.yaz(this.oneri(hb, ds)); return; }
    if (kay > 5) { this.dur = 0; this.yaz('Yavaşla'); return; }
    this.dur++; this.yaz('Sabit tut'); if ($('oto').checked && this.dur >= 2) this.cek(hb, ds);
  }
  // Matsız: açı hareket sensöründen, sabitlik sensör ve görüntü farkından
  tikMatsiz(V, H) {
    const c = $('kaplama'), W = c.clientWidth, Y = c.clientHeight, x = c.getContext('2d'); if (c.width !== W || c.height !== Y) { c.width = W; c.height = Y; } x.clearRect(0, 0, W, Y);
    const s0 = Math.min(W / V, Y / H), r = Math.min(V, H) * s0 * 0.34; x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2; x.setLineDash([10, 10]); x.beginPath(); x.arc(W / 2, Y / 2, r, 0, 7); x.stroke(); x.setLineDash([]);
    const k = this.kucuk ||= document.createElement('canvas'); k.width = 48; k.height = Math.max(8, Math.round(48 * H / V)); const kx = k.getContext('2d', { willReadFrequently: true }); kx.drawImage(this.v, 0, 0, k.width, k.height); const g = griYap(kx.getImageData(0, 0, k.width, k.height).data, k.width, k.height);
    const fark = a => { if (!a || a.length !== g.length) return 99; let t = 0; for (let i = 0; i < g.length; i++) t += Math.abs(g[i] - a[i]); return t / g.length; }, oy = fark(this.onceki), sn = fark(this.sonKare); this.onceki = g; this.simdi = g; const t = performance.now();
    if (yon && t - yon.t < 1000) {
      const d = yon.d, el = Math.asin(-d[2]) * 57.2958, az = (Math.atan2(-d[1], -d[0]) * 57.2958 + 360) % 360, hb = HALKA.findIndex(q => el >= q.alt && el < q.ust), ds = hb < 0 ? -1 : Math.floor(az / 360 * HALKA[hb].n) % HALKA[hb].n; this.kadran(az, hb, ds);
      if (hb < 0) { this.dur = 0; return this.yaz(el < 8 ? 'Nesneye yukarıdan bak' : 'Çok tepeden, biraz alçal'); }
      if (this.dolu[hb][ds]) { this.dur = 0; return this.yaz(this.adet_() < 3 ? 'Nesneyi çemberde tut, çevresinde dön' : this.oneri(hb, ds)); }
      if (yon.hiz > 14 || oy > 9) { this.dur = 0; return this.yaz('Yavaşla'); }
      this.dur++; this.yaz('Sabit tut'); if ($('oto').checked && this.dur >= 3) this.cek(hb, ds); return;
    }
    // sensör yok: görüntü yeterince değişip durunca çek
    this.kadran(null); if (oy > 7) { this.dur = 0; return this.yaz('Yavaşla'); }
    if (sn < 7 || t - this.sonAn < 900) return this.yaz('Nesneyi çemberde tut, çevresinde dön'); this.dur++; this.yaz('Sabit tut'); if ($('oto').checked && this.dur >= 3) this.cek();
  }
  adet_() { return this.dolu.reduce((s, d) => s + d.reduce((a, b) => a + b, 0), 0); }
  oneri(hb, ds) { // en yakın boş dilime yönlendir
    const n = HALKA[hb].n; for (let i = 1; i <= n / 2; i++) { const s = !this.dolu[hb][(ds + i) % n], t = !this.dolu[hb][(ds - i + n) % n]; if (s || t) return s ? 'Sağa doğru dön' : 'Sola doğru dön'; }
    const bos = this.dolu.findIndex(d => d.some(v => !v)); return bos < 0 ? 'Bütün açılar tamam, Bitir\'e bas' : bos < hb ? 'Bu yükseklik tamam, alçal' : 'Bu yükseklik tamam, yüksel';
  }
  async cek(hb = -1, ds = -1) {
    if (this.mesgul || !this.v.videoWidth) return; this.mesgul = true;
    try {
      const V = this.v.videoWidth, H = this.v.videoHeight; this.tam.width = V; this.tam.height = H; const x = this.tam.getContext('2d', { willReadFrequently: true }); x.drawImage(this.v, 0, 0);
      const g = griYap(x.getImageData(0, 0, V, H).data, V, H), m = this.matsiz ? [] : isaretBul(g, V, H);
      if (!this.matsiz && m.length < 5) { this.yaz('Kare net değil, sabit tut'); this.dur = 0; return; }
      // netlik: yalnız işaretlerin kapladığı bölge
      let a = V, b = H, c = 0, d = 0; if (this.matsiz) { a = V * 0.25; b = H * 0.25; c = V * 0.75; d = H * 0.75; } for (const q of m) for (const [u, v] of q.k) { a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); }
      const w = (c - a) | 0, h = (d - b) | 0, p = new Uint8Array(w * h); for (let y = 0; y < h; y++) p.set(g.subarray(((b | 0) + y) * V + (a | 0), ((b | 0) + y) * V + (a | 0) + w), y * w); const n = netlik(p, w, h), o = this.net.slice().sort((q, r) => q - r)[this.net.length >> 1];
      if (hb >= 0 && this.net.length > 3 && n < o * 0.4) { this.yaz('Bulanık çıktı, sabit tut'); this.dur = 0; return; } this.net.push(n);
      const blob = await new Promise(r => this.tam.toBlob(r, 'image/jpeg', 0.93)); if (!blob) throw new Error('Kare kaydedilemedi');
      if (!this.matsiz) this.gozlem.push({ w: V, h: H, isaretler: m }); if (!this.matsiz && (this.gozlem.length === 8 || this.gozlem.length === 20)) { const K = kalibre(this.gozlem).K; if (K[0] > 0.5 && K[0] < 1.6) this.K = K; }
      if (this.matsiz && hb < 0 && yon && performance.now() - yon.t < 1000) { const d = yon.d, el = Math.asin(-d[2]) * 57.2958; hb = HALKA.findIndex(q => el >= q.alt && el < q.ust); if (hb >= 0) ds = Math.floor((Math.atan2(-d[1], -d[0]) * 57.2958 + 360) % 360 / 360 * HALKA[hb].n) % HALKA[hb].n; }
      this.sonKare = this.simdi; this.sonAn = performance.now(); if (!this.matsiz && hb < 0) { const r = kalibre([{ w: V, h: H, isaretler: m }], { sabitK: this.K || [0.76, 0, 0, 0] }).pozlar[0]; if (r) { const c = kameraYeri(r), el = Math.asin(c[2] / Math.hypot(...c)) * 57.3, az = (Math.atan2(c[1], c[0]) * 57.3 + 360) % 360; hb = HALKA.findIndex(q => el >= q.alt && el < q.ust); if (hb >= 0) ds = Math.floor(az / 360 * HALKA[hb].n) % HALKA[hb].n; } }
      if (hb >= 0) this.dolu[hb][ds] = 1; const f = $('flas'); f.classList.remove('yan'); void f.offsetWidth; f.classList.add('yan'); navigator.vibrate?.(20);
      if (this.matsiz) this.bagla(g, V, H);
      await this.al(blob);
    } catch (e) { console.error(e); this.yaz('Kare kaydedilemedi. Depolama dolu olabilir.'); } finally { this.mesgul = false; }
  }
  ciz(m, w, h) { // object-fit: contain ile aynı yerleşim
    const c = $('kaplama'), W = c.clientWidth, H = c.clientHeight; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'), s = Math.min(W / w, H / h), ox = (W - w * s) / 2, oy = (H - h * s) / 2; x.clearRect(0, 0, W, H); x.strokeStyle = '#2fd18b'; x.lineWidth = 2; for (const q of m) { x.beginPath(); q.k.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](ox + u * s, oy + v * s)); x.closePath(); x.stroke(); }
  }
  kadran(az, hb = -1, ds = -1) { // üstten görünüş; kameranın bulunduğu yön aşağıda
    const c = $('kadran'), x = c.getContext('2d'), R = 200; x.clearRect(0, 0, 400, 400); if (az != null) this.sonAz = az; const don = Math.PI / 2 + (this.sonAz ?? 270) * Math.PI / 180;
    x.save(); x.translate(R, R); const r0 = [148, 100, 52], kal = 40;
    HALKA.forEach((q, i) => { for (let j = 0; j < q.n; j++) { const a = -(j / q.n * 2 * Math.PI) + don, b = -((j + 1) / q.n * 2 * Math.PI) + don, p = 2.5 / (r0[i] + 20); x.beginPath(); x.arc(0, 0, r0[i] + kal, a - p, b + p, true); x.arc(0, 0, r0[i], b + p, a - p, false); x.closePath(); x.fillStyle = this.dolu[i][j] ? '#2fd18b' : i === hb && j === ds ? '#ff6a1a' : 'rgba(255,255,255,.26)'; x.fill(); } });
    x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill(); x.restore();
  }
}
