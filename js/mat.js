// Ölçü matı: A4 kâğıdın çevresine dizilmiş 20 kodlu kare işaret.
// Koordinatlar mm; başlangıç noktası matın ortası, x sağa, y yukarı, z kâğıttan dışarı.
export const SAYFA = { w: 210, h: 297 };
export const ISARET = 30;            // işaret kenarı (mm)
export const ADIM = 40;              // işaretler arası merkez mesafesi (mm)
export const SUTUN = 5, SATIR = 7;
export const MODUL = 6;              // 4x4 veri + 1 modül siyah çerçeve
export const MERKEZ = { x: 105, y: 145 }; // sayfanın sol üstüne göre mat merkezi
export const BOS_ALAN = { w: 110, h: 190 }; // ortadaki boş alan

const dondur = (b) => { // 4x4 bit dizisini saat yönünde 90° çevir
  let r = 0;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++)
    if (b >> (15 - ((3 - x) * 4 + y)) & 1) r |= 1 << (15 - (y * 4 + x));
  return r;
};
const fark = (a, b) => { let v = a ^ b, n = 0; while (v) { v &= v - 1; n++; } return n; };

// Her dönüşte birbirinden en az 5 bit farklı kodlar. Üretim belirlenimci: basılı mat hep geçerli kalır.
function sozlukUret(adet) {
  const kodlar = []; let s = 12345;
  while (kodlar.length < adet) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const k = (s >>> 12) & 0xffff;
    const d = [k]; for (let i = 0; i < 3; i++) d.push(dondur(d[i]));
    const bir = fark(k, 0);
    if (bir < 5 || bir > 11) continue;
    if (d.slice(1).some(v => fark(k, v) < 5)) continue;
    if (kodlar.some(m => d.some(v => fark(m, v) < 5))) continue;
    kodlar.push(k);
  }
  return kodlar;
}
export const KODLAR = sozlukUret(20);

// kod -> {id, donus}; 1 bitlik hata düzeltilir
export function kodCoz(bitler) {
  let v = bitler;
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < KODLAR.length; i++) if (fark(KODLAR[i], v) <= 1) return { id: i, donus: r };
    v = dondur(v);
  }
  return null;
}

export const ISARETLER = (() => {
  const l = [];
  for (let r = 0; r < SATIR; r++) for (let c = 0; c < SUTUN; c++) {
    if (r > 0 && r < SATIR - 1 && c > 0 && c < SUTUN - 1) continue;
    const x = (c - (SUTUN - 1) / 2) * ADIM, y = ((SATIR - 1) / 2 - r) * ADIM, h = ISARET / 2;
    // köşeler: sol üst, sağ üst, sağ alt, sol alt
    l.push({ id: l.length, x, y, koseler: [[x - h, y + h], [x + h, y + h], [x + h, y - h], [x - h, y - h]] });
  }
  return l;
})();

// Çizilecek siyah dikdörtgenler: sayfa mm, sol üst köşeden [x,y,w,h]
export function dikdortgenler() {
  const m = ISARET / MODUL, l = [];
  for (const i of ISARETLER) {
    const x0 = MERKEZ.x + i.x - ISARET / 2, y0 = MERKEZ.y - i.y - ISARET / 2;
    for (let y = 0; y < MODUL; y++) {
      let bas = -1;
      for (let x = 0; x <= MODUL; x++) {
        const kenar = x === 0 || y === 0 || x === MODUL - 1 || y === MODUL - 1;
        const siyah = x < MODUL && (kenar || !(KODLAR[i.id] >> (15 - ((y - 1) * 4 + x - 1)) & 1));
        if (siyah && bas < 0) bas = x;
        if (!siyah && bas >= 0) { l.push([x0 + bas * m, y0 + y * m, (x - bas) * m, m]); bas = -1; }
      }
    }
  }
  // 100 mm kontrol cetveli
  l.push([55, 287, 100, 0.5]);
  for (let i = 0; i <= 10; i++) l.push([55 + i * 10 - 0.15, i % 5 ? 285 : 283.5, 0.3, i % 5 ? 2 : 3.5]);
  return l;
}

export function matCiz(ctx, w, h) {
  const s = w / SAYFA.w;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#000';
  for (const [x, y, a, b] of dikdortgenler()) {
    const X = Math.round(x * s), Y = Math.round(y * s);
    ctx.fillRect(X, Y, Math.max(1, Math.round((x + a) * s) - X), Math.max(1, Math.round((y + b) * s) - Y));
  }
}

// Bağımlılıksız, tam ölçekli PDF
export function matPdf() {
  const k = 72 / 25.4, n = v => +v.toFixed(3);
  let c = '0 g\n';
  for (const [x, y, w, h] of dikdortgenler()) c += `${n(x * k)} ${n((SAYFA.h - y - h) * k)} ${n(w * k)} ${n(h * k)} re f\n`;
  c += `BT /F1 7 Tf ${n(158 * k)} ${n(9.6 * k)} Td (100 mm - %100 olcekte basin) Tj ET\n`;
  const nesne = [
    '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(SAYFA.w * k)} ${n(SAYFA.h * k)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${c.length} >>\nstream\n${c}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let p = '%PDF-1.4\n'; const yer = [];
  nesne.forEach((o, i) => { yer.push(p.length); p += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xr = p.length;
  p += `xref\n0 6\n0000000000 65535 f \n${yer.map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return p;
}
