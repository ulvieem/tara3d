import * as T from '../vendor/three.js';
export class Gorucu {
  constructor(tuval, { etkilesim = true, katmanli = false } = {}) {
    this.t = tuval; this.r = new T.WebGLRenderer({ canvas: tuval, antialias: true, alpha: true, preserveDrawingBuffer: true }); this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.localClippingEnabled = katmanli;
    this.s = new T.Scene(); this.k = new T.PerspectiveCamera(32, 1, 1, 6000); this.k.up.set(0, 0, 1);
    this.s.add(new T.HemisphereLight(0xffffff, 0x34434b, 1.3)); const l = new T.DirectionalLight(0xffffff, 2.6); this.isik = l; this.s.add(l, l.target);
    this.duzlem = new T.Plane(new T.Vector3(0, 0, -1), 1e6); this.mal = new T.MeshStandardMaterial({ color: 0xff7a33, roughness: 0.62, side: katmanli ? T.DoubleSide : 0, clippingPlanes: katmanli ? [this.duzlem] : [] });
    if (etkilesim) { this.c = new T.OrbitControls(this.k, tuval); this.c.enableDamping = true; this.c.enablePan = true; }
    this.boyut = new ResizeObserver(() => this.sigdir()); this.boyut.observe(tuval); this.az = 0.6;
  }
  yukle(m, koru = false) {
    if (this.m) { this.s.remove(this.m, this.izg); this.m.geometry.dispose(); this.izg.geometry.dispose(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.v, 3)); g.setIndex(new T.BufferAttribute(m.t, 1)); g.computeVertexNormals(); g.computeBoundingBox();
    const b = g.boundingBox, o = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()); this.m = new T.Mesh(g, this.mal); this.m.position.set(-o.x, -o.y, -b.min.z); this.z = z;
    const R = Math.ceil(Math.max(z.x, z.y) * 0.8 / 10) * 20; this.izg = new T.GridHelper(R, R / 10, 0x6d8089, 0x3a4a52); this.izg.rotation.x = Math.PI / 2; this.s.add(this.m, this.izg);
    if (!koru) this.bak(); this.ciz();
  }
  bak() { if (!this.z) return; const y = Math.hypot(this.z.x, this.z.y, this.z.z) / 2, en = Math.min(1, this.k.aspect), d = y / Math.sin(16 * Math.PI / 180) / en * 1.02; this.d = d; this.h = this.z.z / 2; this.konum(); if (this.c) { this.c.target.set(0, 0, this.h); this.c.minDistance = y * 0.6; this.c.maxDistance = d * 4; this.c.update(); } }
  konum() { const d = this.d; this.k.position.set(Math.cos(this.az) * d * 0.94, Math.sin(this.az) * d * 0.94, this.h + d * 0.34); this.k.lookAt(0, 0, this.h); }
  sigdir() { const w = this.t.clientWidth, h = this.t.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.k.aspect = w / h; this.k.updateProjectionMatrix(); this.bak(); this.ciz(); }
  ciz() { if (!this.t.clientWidth) return; const p = this.k.position; this.isik.position.set(p.x * 0.6 - p.y * 0.8, p.y * 0.6 + p.x * 0.8, p.z + (this.d || 300) * 0.5); this.r.render(this.s, this.k); }
  dongu(fn) { this.durdur(); const a = t => { this.no = requestAnimationFrame(a); if (fn) fn(t); if (this.c) this.c.update(); this.ciz(); }; this.no = requestAnimationFrame(a); }
  durdur() { cancelAnimationFrame(this.no); }
  resim() { this.ciz(); const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'), w = this.t.width, h = this.t.height, s = Math.min(w, h); x.fillStyle = '#1d282e'; x.fillRect(0, 0, 192, 192); x.drawImage(this.t, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 192, 192); return c.toDataURL('image/jpeg', 0.8); }
}
