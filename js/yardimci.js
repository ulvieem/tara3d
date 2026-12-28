// Yardımcı işçi: nesne ayırma (ONNX) ve derinlik çözümü. İşler ana işçiden MessagePort ile gelir.
import { modelYukle, ayir } from './maske.js';
import { derinlik } from './hacim.js';
import { sift, eslestir, esitle } from './ozellik.js';
let hazir = null, veri = null, oz = null;
const model = () => hazir ||= (async () => {
  const ort = await import('../vendor/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
  const y = await fetch(new URL('../model/u2netp.onnx', import.meta.url)); if (!y.ok) throw new Error('Model indirilemedi');
  await modelYukle(ort, new Uint8Array(await y.arrayBuffer()));
})();
self.onmessage = ({ data }) => {
  const port = data.port;
  port.onmessage = async ({ data: { no, tur, a } }) => {
    try {
      if (tur === 'ayir') { await model(); const p = await ayir(a.rgb, a.w, a.h); port.postMessage({ no, y: p }, [p.buffer]); }
      else if (tur === 'veri') { veri = a; port.postMessage({ no, y: 1 }); }
      else if (tur === 'derinlik') { const { D, G } = derinlik(veri.gor, a.r, veri.kom[a.r], a.d0, veri.enDerin); port.postMessage({ no, y: { D, G } }, [D.buffer, G.buffer]); }
      else if (tur === 'sift') { const r = sift(esitle(a.gri, a.w, a.h), a.w, a.h); port.postMessage({ no, y: { ...r, w: a.w, h: a.h } }, [r.x.buffer, r.y.buffer, r.olcek.buffer, r.d.buffer]); }
      else if (tur === 'ozellikler') { oz = a; port.postMessage({ no, y: 1 }); }
      else if (tur === 'eslestir') port.postMessage({ no, y: a.L.map(([i, j]) => eslestir(oz[i], oz[j], a.enCok, a.oran)) });
      else if (tur === 'bosalt') { veri = oz = null; port.postMessage({ no, y: 1 }); }
    } catch (e) { port.postMessage({ no, hata: String(e && e.message || e) }); }
  };
};
