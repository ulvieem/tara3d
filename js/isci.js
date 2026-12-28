// Ana işçi: işlem hattını yürütür, ağır işleri yardımcı işçilere dağıtır.
import { islet, meshYap, UCGEN, TaramaHatasi } from './boru.js';
import { griYap, isaretBul } from './algila.js';
let sonAlan = null, sonKalite = 'normal', sayac = 0; const bekleyen = new Map();

function iste(port, tur, a, aktar = []) { return new Promise((c, r) => { const no = ++sayac; bekleyen.set(no, [c, r]); port.postMessage({ no, tur, a }, aktar); }); }
const yanit = ({ data }) => { const b = bekleyen.get(data.no); if (!b) return; bekleyen.delete(data.no); data.hata ? b[1](new Error(data.hata)) : b[0](data.y); };
// Boştaki yardımcıyı seç
function havuz(portlar) {
  const bos = [...portlar], kuyruk = [];
  return async is => { const p = bos.pop() || await new Promise(c => kuyruk.push(c)); try { return await is(p); } finally { const k = kuyruk.shift(); k ? k(p) : bos.push(p); } };
}

self.onmessage = async ({ data }) => {
  if (data.tur === 'kare') { const y = bekleyen.get(data.no); bekleyen.delete(data.no); data.hata ? y[1](new Error(data.hata)) : y[0](data); return; }
  try {
    if (data.tur === 'isle') {
      const { portlar, adet, kalite, detay } = data; portlar.forEach(p => { p.onmessage = yanit; });
      const al = havuz(portlar), kareIste = i => new Promise((c, r) => { const no = ++sayac; bekleyen.set(no, [c, r]); self.postMessage({ tur: 'kare', no, i }); });
      const kareler = [];
      for (let i = 0; i < adet; i++) {
        const k = await kareIste(i), rgba = new Uint8ClampedArray(k.rgba);
        kareler.push({ w: k.w, h: k.h, isaretler: isaretBul(griYap(rgba, k.w, k.h), k.w, k.h), oku: async () => new Uint8ClampedArray((await kareIste(i)).rgba) });
        self.postMessage({ tur: 'ilerleme', o: 0.06 * (i + 1) / adet, m: 'Mat işaretleri okunuyor' });
      }
      const r = await islet(kareler, {
        kalite, detay, esZaman: portlar.length, ilerleme: (o, m) => self.postMessage({ tur: 'ilerleme', o: 0.06 + 0.94 * o, m }),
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
