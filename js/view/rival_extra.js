// The parts of the picture that belong to one place or one captain.
import { T, Kit, C, toy } from './base.js';
export class Extras {
  constructor(v) { this.v = v; this.s = v.s; this.G = new Map(); }
  geo(k, make) { let g = this.G.get(k); if (!g) this.G.set(k, g = make(k)); return g; }
  lock() { const k = new Kit(); k.box(1.15, .95, .42, C.brass, { r: .12 }); k.tor(.36, .1, C.stoneD, { y: .5, arc: Math.PI, seg: 14, tseg: 6 }); const m = new T.Mesh(k.geo(), toy()); this.v.scene.add(m); return m; }
  bossFor(u) { return u.id === this.s.bossId ? this.v.capM : null; }
  place(p, m, t) { m.position.set(p.x, .06 + (p.fl || 0) * .08, -p.y); m.rotation.set(0, 0, Math.sin(t * 30) * .05 * (p.fl || 0)); }
  over() { }
  event() { return false; }
  draw() { }
}
