// Ana işçi: işlem hattını yürütür, ağır işleri yardımcı işçilere dağıtır.
import { islet, matsizPoz, meshYap, UCGEN, TaramaHatasi } from './boru.js';
import { griYap, isaretBul } from './algila.js';
let sonAlan = null, sonKalite = 'normal', sayac = 0; const bekleyen = new Map();

function iste(port, tur, a, aktar = []) { return new Promise((c, r) => { const no = ++sayac; bekleyen.set(no, [c, r]); port.postMessage({ no, tur, a }, aktar); }); }
const yanit = ({ data }) => { const b = bekleyen.get(data.no); if (!b) return; bekleyen.delete(data.no); data.hata ? b[1](new Error(data.hata)) : b[0](data.y); };
// Boştaki yardımcıyı seç
function havuz(portlar) {
  const bos = [...portlar], kuyruk = [];
  return async is => { const p = bos.pop() || await new Promise(c => kuyruk.push(c)); try { return await is(p); } finally { const k = kuyruk.shift(); k ? k(p) : bos.push(p); } };
}

// Alan ortalamasıyla küçült (uzun kenar en çok u)
function kucult(g, W, H, u) {
  const s = Math.max(W, H) / u; if (s <= 1) return { gri: g, w: W, h: H }; const w = Math.round(W / s), h = Math.round(H / s), o = new Uint8Array(w * h), n = Math.max(2, Math.ceil(s) + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let j = 0; j < n; j++) { const Y = Math.max(0, Math.min(H - 1.001, (y + (j + .5) / n) * H / h - .5)), yi = Y | 0, b = Y - yi; for (let i = 0; i < n; i++) { const X = Math.max(0, Math.min(W - 1.001, (x + (i + .5) / n) * W / w - .5)), xi = X | 0, a = X - xi, q = yi * W + xi; t += (g[q] * (1 - a) + g[q + 1] * a) * (1 - b) + (g[q + W] * (1 - a) + g[q + W + 1] * a) * b; } } o[y * w + x] = t / (n * n) + .5; }
  return { gri: o, w, h };
}

self.onmessage = async ({ data }) => {
  if (data.tur === 'kare') { const y = bekleyen.get(data.no); bekleyen.delete(data.no); data.hata ? y[1](new Error(data.hata)) : y[0](data); return; }
  try {
    if (data.tur === 'isle') {
      const { portlar, adet, kalite, detay, matsiz } = data; portlar.forEach(p => { p.onmessage = yanit; });
      const al = havuz(portlar), kareIste = i => new Promise((c, r) => { const no = ++sayac; bekleyen.set(no, [c, r]); self.postMessage({ tur: 'kare', no, i }); });
      const kareler = [], ozIs = [], say = matsiz ? 0.12 : 0.06; let nOz = 0; const ilerle = (o, m) => self.postMessage({ tur: 'ilerleme', o, m });
      for (let i = 0; i < adet; i++) {
        const k = await kareIste(i), rgba = new Uint8ClampedArray(k.rgba), kare = { w: k.w, h: k.h, isaretler: [], oku: async () => new Uint8ClampedArray((await kareIste(i)).rgba) }; kareler.push(kare);
        if (matsiz) {
          const g = kucult(griYap(rgba, k.w, k.h), k.w, k.h, 1280);
          const is = al(p => iste(p, 'sift', g, [g.gri.buffer])).then(o => { ilerle(say * ++nOz / adet, 'Ortak noktalar aranıyor'); return o; }); is.catch(() => {}); ozIs.push(is);
          if (ozIs.length > portlar.length) await ozIs[ozIs.length - portlar.length - 1]; // bellekte kare yığma
        } else { kare.isaretler = isaretBul(griYap(rgba, k.w, k.h), k.w, k.h); ilerle(say * (i + 1) / adet, 'Mat işaretleri okunuyor'); }
      }
      let hazirPoz = null, bas = say;
      if (matsiz) {
        const oz = await Promise.all(ozIs); await Promise.all(portlar.map(p => iste(p, 'ozellikler', oz)));
        hazirPoz = await matsizPoz(oz.map(({ x, y, n, w, h }) => ({ x, y, n, w, h })), async (L, enCok, oran) => {
          const B = []; for (let i = 0; i < L.length; i += 12) B.push(L.slice(i, i + 12)); return (await Promise.all(B.map(l => al(p => iste(p, 'eslestir', { L: l, enCok, oran }))))).flat();
        }, o => ilerle(say + 0.13 * o, 'Kamera konumları hesaplanıyor')); bas = 0.25;
        await Promise.all(portlar.map(p => iste(p, 'bosalt')));
      }
      const r = await islet(kareler, {
        kalite, detay, hazirPoz, esZaman: portlar.length, ilerleme: (o, m) => ilerle(bas + (1 - bas) * o, m),
        ayir: (rgb, w, h) => al(p => iste(p, 'ayir', { rgb, w, h })),
        derinlikHavuz: async ({ gor, kom, d0s, enDerin }, har, say) => {
          const v = { gor: gor.map(g => ({ kam: g.kam, gri: g.gri, disarda: g.disarda })), kom, enDerin };
          await Promise.all(portlar.map(p => iste(p, 'veri', v)));
          await Promise.all(gor.map((_, r) => al(async p => { har[r] = await iste(p, 'derinlik', { r, d0: d0s[r] }, [d0s[r].buffer]); say(); })));
          await Promise.all(portlar.map(p => iste(p, 'bosalt')));
        },
      });
      sonAlan = { iz: r.iz, F: r.F }; sonKalite = kalite;
      self.postMessage({ tur: 'bitti', mesh: r.mesh, bilgi: r.bilgi, merkez: r.merkez, kullanilan: r.kullanilan, toplam: r.toplam });
    } else if (data.tur === 'mesh') {
      const r = meshYap(sonAlan.iz, sonAlan.F, { ucgen: data.ucgen || UCGEN[sonKalite], kes: data.kes, yumusat: data.yumusat });
      self.postMessage({ tur: 'mesh', no: data.no, mesh: r.mesh, bilgi: r.bilgi, merkez: r.merkez });
    }
  } catch (e) { console.error(e); self.postMessage({ tur: 'hata', no: data.no, m: e instanceof TaramaHatasi ? e.message : 'Beklenmeyen hata: ' + (e && e.message || e) }); }
};
