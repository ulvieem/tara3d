import { matCiz, matPdf } from './mat.js';
import { olcekle, stlYaz, objYaz } from './mesh.js';
import { Gorucu } from './gorucu.js';
import { Cekim, sensorIzni } from './cekim.js';
import { griYap, isaretBul } from './algila.js';
import * as D from './depo.js';
const $ = i => document.getElementById(i), sayi = (v, n = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: n, maximumFractionDigits: n });
let matsiz = localStorage.getItem('matsiz') !== '0', kareler = [], cekim, gorucu, kapak, isci, yardimcilar = [], model = null, meshNo = 0;

function git(ad) {
  document.querySelectorAll('.ekran').forEach(e => e.classList.toggle('acik', e.id === ad)); scrollTo(0, 0);
  if (ad === 'ana') { kapakBaslat(); listele(); } else kapak?.durdur();
  if (ad !== 'sonuc') gorucu?.durdur(); document.querySelector('meta[name=theme-color]').content = ['matEkran', 'ayar'].includes(ad) ? '#eef2f3' : '#11181c';
}
function sor(m, { evet = 'Tamam', hayir = null } = {}) { const d = $('uyari'); d.querySelector('p').textContent = m; $('uyEvet').textContent = evet; $('uyHayir').hidden = !hayir; if (hayir) $('uyHayir').textContent = hayir; d.returnValue = 'hayir'; d.showModal(); return new Promise(c => d.addEventListener('close', () => c(d.returnValue === 'evet'), { once: true })); }
document.querySelectorAll('[data-git]').forEach(b => b.onclick = () => git(b.dataset.git));

// --- Kapak: örnek tarama katman katman basılıyormuş gibi büyür
function stlOku(buf) { const d = new DataView(buf), n = d.getUint32(80, true), v = new Float32Array(n * 9), t = new Uint32Array(n * 3), H = new Map(), u = []; let m = 0; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const o = 84 + i * 50 + 12 + k * 12, a = [0, 4, 8].map(q => d.getFloat32(o + q, true)), key = a.join(); let j = H.get(key); if (j === undefined) { j = m++; H.set(key, j); u.push(...a); } t[i * 3 + k] = j; } return { v: Float32Array.from(u), t }; }
async function kapakBaslat() {
  try {
    if (!kapak) { const m = stlOku(await (await fetch('ornek/kedi.stl')).arrayBuffer()); kapak = new Gorucu($('kapakTuval'), { etkilesim: false, katmanli: true }); kapak.sigdir(); kapak.yukle(m); }
    if (!$('ana').classList.contains('acik')) return;
    const sakin = matchMedia('(prefers-reduced-motion:reduce)').matches, bas = performance.now(), z = kapak.z.z, et = $('kapakEtiket');
    const kur = o => { const h = Math.min(z, Math.ceil(z * o / 0.2) * 0.2); kapak.duzlem.constant = o >= 1 ? 1e6 : h; et.textContent = `Örnek tarama, ${sayi(h)} mm`; }; kur(sakin ? 1 : 0);
    // kapakta model yazının altında kalsın
    kapak.k.setViewOffset(100, 100, -26, -38, 142, 142); if (sakin) { kapak.konum(); kapak.ciz(); return; }
    kapak.dongu(t => { const s = (t - bas) / 1000; kur(Math.min(1, s / 7)); kapak.az = 0.6 + s * 0.25; kapak.konum(); });
  } catch (e) { console.error(e); }
}

// --- Mat
const cetvel = () => { const v = parseFloat(localStorage.getItem('cetvel')); return v >= 50 && v <= 200 ? v / 100 : 1; };
$('cetvel').value = cetvel() * 100; $('cetvel').onchange = e => { const v = parseFloat(e.target.value); if (v >= 50 && v <= 200) localStorage.setItem('cetvel', v); else e.target.value = cetvel() * 100; };
$('matAc').onclick = () => { matCiz($('matOnizleme').getContext('2d'), 630, 891); git('matEkran'); };
$('matPdf').onclick = () => paylas(new Blob([matPdf()], { type: 'application/pdf' }), 'Tara3D-olcu-mati.pdf');

async function paylas(blob, ad) {
  const f = new File([blob], ad, { type: blob.type }), mobil = matchMedia('(pointer:coarse)').matches;
  if (mobil && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ad; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// --- Çekim
const modYaz = m => { matsiz = m; localStorage.setItem('matsiz', m ? '1' : '0'); document.querySelector(`[name=matVar][value="${m ? 0 : 1}"]`).checked = true; };
document.querySelectorAll('[name=matVar]').forEach(r => { r.onchange = () => modYaz(r.value === '0'); });
const say = () => { $('sayi').textContent = `${kareler.length} kare`; $('bitir').disabled = kareler.length < 12; };
async function ekle(blob) { const id = await D.kareYaz(blob); kareler.push({ id, blob }); say(); }
async function kamera(yeni) {
  if (!navigator.mediaDevices?.getUserMedia) return sor('Bu tarayıcı kameraya erişemiyor. Sayfayı Safari veya Chrome ile, https adresinden aç.');
  cekim ||= new Cekim(ekle); if (yeni) { cekim.sifirla(); kareler = []; await D.kareTemizle(); } cekim.matsiz = matsiz; cekim.uyar = async () => {
    $('oto').checked = false; if (await sor('Son kareler birbirine bağlanamıyor. Böyle devam edersen model çıkmaz. Nesnenin altına ve çevresine gazete ya da desenli bir örtü ser, sonra baştan başla.', { evet: 'Baştan başla', hayir: 'Devam et' })) { cekim.kapat(); $('oto').checked = true; kamera(true); } else $('oto').checked = true;
  }; say(); git('cekim');
  try { await cekim.ac(); } catch (e) { cekim.kapat(); git(kareler.length ? 'ayar' : 'ana'); sor(e.name === 'NotAllowedError' ? 'Kamera izni verilmedi. iPhone\'da: Ayarlar, Uygulamalar, Safari, Kamera bölümünden izin ver.' : 'Kamera açılamadı. Kamerayı kullanan başka uygulama varsa kapatıp yeniden dene.'); }
}
async function basla(m) {
  const izin = m && sensorIzni(); // iPhone izni yalnızca dokunuş anında istenebilir
  if (await D.kareSay().catch(() => 0) && !await sor('Yarım kalan taramanın kareleri silinsin mi?', { evet: 'Sil ve başla', hayir: 'Vazgeç' })) return;
  await izin; modYaz(m); kamera(true);
}
$('basla').onclick = () => basla(true);
$('baslaMat').onclick = () => basla(false);
$('deklansor').onclick = () => cekim.cek();
$('cekKapat').onclick = () => { cekim.kapat(); git('ana'); };
$('bitir').onclick = () => { cekim.kapat(); ayarAc(); };
$('kareEkle').onclick = async () => { if (matsiz) await sensorIzni(); kamera(false); };
$('ayarGeri').onclick = () => git('ana');
$('devam').onclick = async () => { kareler = await D.kareOku(); modYaz(matsiz); ayarAc(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && cekim?.calis) { cekim.kapat(); kareler.length ? ayarAc() : git('ana'); } });

// --- Fotoğraf seçimi ve örnek
$('fotoSec').onclick = () => $('dosya').click();
$('dosya').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; if (!f.length) return; await yeniKareler(f); };
async function yeniKareler(bloblar) {
  try { let v = 0; for (const b of [bloblar[0], bloblar[bloblar.length >> 1]]) { const k = await coz(b); if (isaretBul(griYap(new Uint8ClampedArray(k.rgba), k.w, k.h), k.w, k.h).length >= 4) v++; } modYaz(!v); } catch {}
  cekim?.sifirla(); kareler = []; await D.kareTemizle(); try { for (const b of bloblar) { const id = await D.kareYaz(b); kareler.push({ id, blob: b }); } } catch { kareler = bloblar.map(b => ({ id: null, blob: b })); } ayarAc(); }
$('ornek').onclick = async e => { const b = e.target, y = b.textContent; b.disabled = true; try { const L = []; for (let i = 0; i < 42; i++) { b.textContent = `Örnek indiriliyor, ${i} / 42`; const r = await fetch(`ornek/${String(i).padStart(2, '0')}.jpg`); if (!r.ok) throw 0; L.push(await r.blob()); } await yeniKareler(L); } catch { sor('Örnek indirilemedi. Bağlantını kontrol edip yeniden dene.'); } b.textContent = y; b.disabled = false; };

let adresler = [];
function ayarAc() {
  adresler.forEach(URL.revokeObjectURL); adresler = []; const k = $('kareler'); k.replaceChildren();
  kareler.forEach((q, i) => { const b = document.createElement('button'), r = new Image(); r.src = URL.createObjectURL(q.blob); adresler.push(r.src); r.loading = 'lazy'; r.alt = `${i + 1}. kare`; b.append(r); b.setAttribute('aria-label', `${i + 1}. kareyi sil`); b.onclick = async () => { kareler = kareler.filter(x => x !== q); if (q.id != null) await D.kareSil(q.id); ayarAc(); }; k.append(b); });
  const n = kareler.length; $('kareNot').textContent = n < 12 ? `${n} kare var. En az 12 kare gerekli, 30 ve üzeri önerilir.` : n < 28 ? `${n} kare var. 30 ve üzerinde sonuç belirgin biçimde iyileşir.` : `${n} kare hazır.`; $('olustur').disabled = n < 12; git('ayar');
}

// --- Hesaplama
const cozTuval = document.createElement('canvas');
async function coz(blob) { // en çok 2048 px, EXIF yönü uygulanmış
  const u = URL.createObjectURL(blob); try { const r = new Image(); r.src = u; await r.decode(); const s = Math.min(1, 2048 / Math.max(r.naturalWidth, r.naturalHeight)), w = Math.round(r.naturalWidth * s), h = Math.round(r.naturalHeight * s); cozTuval.width = w; cozTuval.height = h; const x = cozTuval.getContext('2d', { willReadFrequently: true }); x.drawImage(r, 0, 0, w, h); return { w, h, rgba: x.getImageData(0, 0, w, h).data.buffer }; } finally { URL.revokeObjectURL(u); }
}
function isciKapat() { isci?.terminate(); yardimcilar.forEach(y => y.terminate()); isci = null; yardimcilar = []; }
function ilerleme(o, m) { $('yuzde').textContent = Math.floor(o * 100); $('asama').textContent = m; const c = $('katman'), x = c.getContext('2d'); x.clearRect(0, 0, 480, 480); const n = 24; for (let i = 0; i < n; i++) { const t = i / (n - 1), w = 90 + 110 * Math.sin(Math.PI * (0.18 + t * 0.8)) + 26 * Math.sin(t * 9), y = 440 - i * 17; x.fillStyle = i < o * n ? '#ff6a1a' : 'rgba(255,255,255,.13)'; x.beginPath(); x.roundRect ? x.roundRect(240 - w / 2, y, w, 12, 6) : x.rect(240 - w / 2, y, w, 12); x.fill(); } }
let ekranKilidi;
$('olustur').onclick = async () => {
  const kalite = document.querySelector('[name=kalite]:checked').value, detay = document.querySelector('[name=yuzey]:checked').value === '1', liste = kareler.map(k => k.blob);
  isciKapat(); git('islem'); ilerleme(0, 'Hazırlanıyor'); try { ekranKilidi = await navigator.wakeLock?.request('screen'); } catch {}
  isci = new Worker(new URL('./isci.js', import.meta.url), { type: 'module' }); const portlar = [], n = matchMedia('(pointer:coarse)').matches ? 2 : Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
  const hata = async m => { ekranKilidi?.release?.(); isciKapat(); ayarAc(); sor(m); };
  for (let i = 0; i < n; i++) { const y = new Worker(new URL('./yardimci.js', import.meta.url), { type: 'module' }), c = new MessageChannel(); y.onerror = e => hata('Hesap işçisi açılamadı. Sayfayı yenileyip yeniden dene.'); y.postMessage({ port: c.port1 }, [c.port1]); portlar.push(c.port2); yardimcilar.push(y); }
  isci.onerror = () => hata('Hesap yarıda kesildi. Bellek yetmemiş olabilir; daha düşük kaliteyle dene.');
  let sira = Promise.resolve(); const bu = isci;
  isci.onmessage = ({ data }) => {
    if (data.tur === 'kare') sira = sira.then(async () => { try { const k = await coz(liste[data.i]); bu.postMessage({ tur: 'kare', no: data.no, ...k }, [k.rgba]); } catch { bu.postMessage({ tur: 'kare', no: data.no, hata: `${data.i + 1}. fotoğraf açılamadı. Listeden silip yeniden dene.` }); } });
    else if (data.tur === 'ilerleme') ilerleme(data.o, data.m);
    else if (data.tur === 'hata') { if (model && data.no) { $('mesgul').hidden = true; sor(data.m); } else hata(data.m); }
    else if (data.tur === 'bitti') { ekranKilidi?.release?.(); yardimcilar.forEach(y => y.terminate()); yardimcilar = []; bitti(data, kalite); }
    else if (data.tur === 'mesh' && data.no === meshNo) { $('mesgul').hidden = true; const o = model.olcek; Object.assign(model, { mesh: data.mesh, bilgi: data.bilgi, merkez: data.merkez, olcek: o, degisti: true }); goster(true); }
  };
  model = null; isci.postMessage({ tur: 'isle', portlar, adet: liste.length, kalite, detay, matsiz }, portlar);
};
$('iptal').onclick = () => { ekranKilidi?.release?.(); isciKapat(); ayarAc(); };

// --- Sonuç
async function bitti(d, kalite) {
  const t = new Date(); model = { id: t.getTime(), ad: 'Tarama ' + t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ' ' + t.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), mesh: d.mesh, bilgi: d.bilgi, merkez: d.merkez, olcek: matsiz ? 1 : cetvel(), olcusuz: matsiz, canli: true };
  $('kes').value = 0; $('yum').value = 4; $('ucg').value = { hizli: 60, normal: 140, ince: 250 }[kalite]; $('kes').max = Math.floor(d.bilgi.kutu[5] * 0.6); sonucAc(); await kaydet(); D.kareTemizle().catch(() => {});
  if (d.kullanilan < d.toplam * 0.8) sor(`${d.toplam} karenin ${d.kullanilan} tanesi kullanılabildi. ${matsiz ? 'Öbürleri diğer karelerle eşleşmedi.' : 'Öbürlerinde mat yeterince görünmüyor ya da kare bulanık.'}`);
}
function sonucAc() { git('sonuc'); $('duzen').hidden = !model.canli; $('ad').value = model.ad; gorucu ||= new Gorucu($('tuval')); gorucu.sigdir(); goster(); gorucu.dongu(); }
function kaydiricilar() { $('kesD').textContent = model.olcusuz ? `%${Math.round($('kes').value / (model.tamBoy ||= model.bilgi.kutu[5]) * 100)}` : `${sayi($('kes').value * model.olcek)} mm`; $('yumD').textContent = $('yum').value; $('ucgD').textContent = `${$('ucg').value} bin`; }
function goster(koru = false) {
  gorucu.yukle(model.mesh, koru); const b = model.bilgi.kutu, o = model.olcek, e = [0, 1, 2].map(i => (b[i + 3] - b[i]) * o); $('boy').value = model.olcusuz ? '' : e[2].toFixed(1); $('olcuGir').hidden = !model.olcusuz;
  kaydiricilar();
  const cm3 = model.bilgi.hacim * o ** 3 / 1000, L = [['En, boy, yükseklik', e.map(v => sayi(v)).join(' × ') + ' mm'], ['Hacim', `${sayi(cm3)} cm³`], ['Dolu baskıda PLA', `${sayi(cm3 * 1.24, 0)} g`], ['Yüzey', model.bilgi.kapali ? 'Kapalı, basılabilir' : 'Açık kenar var']];
  if (model.olcusuz) L.splice(0, 3, ['En, boy, yükseklik', 'Yükseklik girilince hesaplanır']);
  $('bilgi').replaceChildren(...L.map(([a, c]) => { const d = document.createElement('div'), t = document.createElement('dt'), y = document.createElement('dd'); t.textContent = a; y.textContent = c; d.append(t, y); return d; }));
}
async function kaydet() { if (!model) return; const { canli, degisti, ...k } = model; k.resim = gorucu.resim(); try { await D.modelYaz(k); model.degisti = false; } catch { sor('Model kitaplığa kaydedilemedi, depolama dolu olabilir. STL dosyasını şimdi dışa aktar.'); } }
$('boy').onchange = e => { const v = parseFloat(e.target.value.replace(',', '.')), b = model.bilgi.kutu; if (v >= 1 && v <= 2000) { model.olcek = v / (b[5] - b[2]); model.olcusuz = false; model.degisti = true; } goster(true); };
$('ad').onchange = e => { model.ad = e.target.value.trim() || model.ad; e.target.value = model.ad; model.degisti = true; };
let gec; for (const i of ['kes', 'yum', 'ucg']) { $(i).oninput = kaydiricilar; $(i).onchange = () => { clearTimeout(gec); $('mesgul').hidden = false; gec = setTimeout(() => isci.postMessage({ tur: 'mesh', no: ++meshNo, kes: +$('kes').value, yumusat: +$('yum').value, ucgen: +$('ucg').value * 1000 }), 60); }; }
// yazıcı ekranları ve SD kartlar için yalın ASCII ad
const dosyaAdi = u => (model.ad.replace(/ı/g, 'i').replace(/İ/g, 'I').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model') + u;
const son = () => olcekle(model.mesh, model.olcek, model.merkez);
const olculu = async () => !model.olcusuz || (await sor('Yükseklik girilmedi, dosyanın ölçüsü gerçek boyutla tutmaz. Yine de kaydedilsin mi?', { evet: 'Yine de kaydet', hayir: 'Ölçü gir' })) || ($('boy').focus(), false);
$('stl').onclick = async () => await olculu() && paylas(new Blob([stlYaz(son())], { type: 'model/stl' }), dosyaAdi('.stl'));
$('obj').onclick = async () => await olculu() && paylas(new Blob([objYaz(son())], { type: 'text/plain' }), dosyaAdi('.obj'));
$('sonucGeri').onclick = async () => { if (model.degisti) await kaydet(); isciKapat(); model = null; git('ana'); };
$('sil').onclick = async () => { if (!await sor(`"${model.ad}" silinsin mi? Bu geri alınamaz.`, { evet: 'Sil', hayir: 'Vazgeç' })) return; await D.modelSil(model.id); isciKapat(); model = null; git('ana'); };

async function listele() {
  const [m, n] = await Promise.all([D.modeller().catch(() => []), D.kareSay().catch(() => 0)]); $('devam').hidden = !n; $('devam').textContent = `Yarım kalan taramaya devam et, ${n} kare`; $('kitaplikBolum').hidden = !m.length;
  $('kitaplik').replaceChildren(...m.sort((a, b) => b.id - a.id).map(k => { const l = document.createElement('li'), b = document.createElement('button'), r = new Image(), s = document.createElement('span'), a = document.createElement('b'), o = document.createElement('small'), q = k.bilgi.kutu; r.src = k.resim; r.alt = ''; a.textContent = k.ad; o.textContent = k.olcusuz ? 'Ölçü girilmedi' : [0, 1, 2].map(i => sayi((q[i + 3] - q[i]) * k.olcek, 0)).join(' × ') + ' mm'; s.append(a, o); b.append(r, s); b.onclick = () => { model = { ...k }; sonucAc(); }; l.append(b); return l; }));
}
git('ana');
navigator.storage?.persist?.();
// Yeni sürüm hazır olunca ana ekrandayken kendiliğinden yenile; tarama ya da sonuç ekranını bölme
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  let bekliyor = false; const eski = !!navigator.serviceWorker.controller, yenile = () => { if (bekliyor && $('ana').classList.contains('acik')) { bekliyor = false; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', () => { bekliyor = eski; yenile(); });
  new MutationObserver(yenile).observe($('ana'), { attributes: true, attributeFilter: ['class'] });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(console.error);
}
