// Comments and pages on the floor: they come flying with their shadow ahead of them, lie on what they cover, follow the thumb
// that swipes them off, and go back where they came from.
import { T, Crowd, sfx, callout, damp } from './base.js';
import { view } from '../core/engine.js';
import { cellsOf, turns } from '../sim/mill_floor.js';
import { SHAPE } from '../sim/mill_data.js';
import { FALL } from '../sim/mill_lids.js';
import { lidGeo } from './mill_models.js';

// what people write under an advert
const SAY = ['FAKE', 'FIRST', 'SCAM?', '1 STAR', 'LOL', 'BOT', 'SKIP', 'NOT THE GAME', 'WHERE IS PIN', 'UNINSTALLED'], RED = 0xff7a9c, V = new T.Vector3();
const AWAY = 26; // px a thumb has to pull before it counts
export class Lids {
  constructor(v) { this.v = v; this.crowds = new Map(); this.d = new Map(); }
  crowd(q) {
    const k = q.kind + q.c.map(c => c.join('')).join('_'); let c = this.crowds.get(k);
    if (!c) { c = new Crowd(this.v.G, lidGeo(q.kind, q.c), 8, { cast: true }); this.crowds.set(k, c); }
    return c;
  }
  disp(q) {
    let d = this.d.get(q.id);
    if (!d) { d = { dx: 0, dy: 0, sq: 0, r: 0 }; this.d.set(q.id, d); }
    return d;
  }
  middle(q) { const c = cellsOf(q); return [q.x + c.w / 2, q.y + c.h / 2]; }
  // ---------- the thumb ----------
  under(x, y) {
    const F = this.v.s.floor, g = this.v.toGrid(x, y, .6); let b = null, bs = .62;
    for (const q of F.lids) if (q.on) for (const [a, c] of cellsOf(q)) {
      const d = Math.max(Math.abs(g[0] - q.x - a - .5), Math.abs(g[1] - q.y - c - .5));
      if (d < bs) { bs = d; b = q; }
    }
    return b;
  }
  pull(q, dx, dy) {
    const d = this.disp(q); d.dx = dx; d.dy = dy; d.held = true;
    return Math.hypot(dx, dy) > AWAY;
  }
  let(q) { const d = this.disp(q); d.held = false; }
  nudge(q) {
    this.disp(q).sq = 1; sfx('tap', { vol: .3 });
    this.v.teach.once('swipe', '<b>Swipe it off.</b> It flies back at them', 3);
  }
  // ---------- what happens ----------
  thrown(e) { sfx('back', { vol: .35, rate: e.q.kind === 'page' ? .7 : 1.1 }); }
  landed(e) {
    const v = this.v, q = e.q, d = this.disp(q), [x, y] = this.middle(q), a = v.world(x, .5, y); d.sq = 1;
    sfx('sign_drop', { vol: .45, rate: 1.2 }); v.shake.add(.12);
    v.bits.burst(a.x, a.y, a.z, 0xe66a98, 9, { v: 2.6, up: 2, s: .7, glow: .7, floor: -99 });
    if (!this.told) { this.told = 1; callout('Not helpful!', 'swipe it off the floor', 'bad'); }
  }
  tossed(e) {
    this.d.delete(e.q.id); sfx('flip', { vol: .6, rate: .8 }); sfx('shot_arc', { vol: .5 });
    this.v.shake.add(.1);
    if (!this.good) { this.good = 1; callout('Sent back!', 'it hits them', 'prize'); }
  }
  draw(dt) {
    const v = this.v, F = v.s.floor, half = F.w / 2, t = v.time, k = v.px.cell; for (const c of this.crowds.values()) c.begin();
    for (const q of F.lids) {
      const d = this.disp(q), [x, y] = this.middle(q), C1 = this.crowd(q), T1 = turns(q.c);
      const yaw = -(q.r % T1.length) * Math.PI / 2;
      if (!d.held) { d.dx = damp(d.dx, 0, 14, dt); d.dy = damp(d.dy, 0, 14, dt); }
      d.sq = damp(d.sq, 0, 9, dt);
      if (!q.on) {
        // on its way: first the squares it means, then the thing itself out of the crowd
        const u = 1 - q.t / FALL, f = q.from, a = v.G.worldToLocal(V.set(f?.x || 0, 1, -(f?.y || 8)));
        v.outline(cellsOf(q), q.x, q.y, RED, t % .24 < .12);
        const X = a.x + (x - half - a.x) * u, Z = a.z + (y - a.z) * u;
        C1.put(X, a.y * (1 - u) + Math.sin(u * Math.PI) * 3.2, Z, yaw + (1 - u) * 7, .5 + .5 * u, 0xffffff);
        continue;
      }
      const px = d.dx / k, pz = d.dy / v.px.cellY, up = Math.min(1, Math.hypot(d.dx, d.dy) / AWAY) * .5;
      C1.put(x - half + px, .06 + up, y + pz, yaw + px * .3, 1, 0xffffff, 0, 1 - .3 * d.sq * Math.cos(d.sq * 6), up * .5);
      const a = v.world(x + px, .95 + up, y + pz), say = q.kind === 'page' ? 'I AGREE' : SAY[q.say % SAY.length], size = q.kind === 'page' ? .34 : q.c.length > 2 ? .3 : .27, side = Math.max(.2, view.w / 2 / k - .12 - v.labels.wide(say) * size / 2); // never over the edge of the screen
      v.labels.text(say, Math.max(-side, Math.min(side, a.x)), a.y, a.z, size, q.kind === 'page' ? 0xd0386c : 0xffffff);
    }
    for (const c of this.crowds.values()) c.end();
    // the ones on their way back, spinning
    this.back ||= { post: new Crowd(v.scene, lidGeo('post', SHAPE.two), 6), page: new Crowd(v.scene, lidGeo('page', SHAPE.box), 6) };
    for (const c of Object.values(this.back)) c.begin();
    for (const b of v.s.balls) if (b.junk) this.back[b.kind].put(b.x, .9 + b.y * .06, -b.y, t * 11, .95, 0xffffff, .1, 1, -.5);
    for (const c of Object.values(this.back)) c.end();
  }
}
