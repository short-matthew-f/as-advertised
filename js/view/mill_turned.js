// The waves that turn the floor round (js/sim/mill_turns.js), to be told apart at a glance at the size of a phone, and not by colour alone:
// a raining cloud over every head and a puddle under it, as many balloons as hits are left, or a ribbon from hand to hand.
import { Kit, C, Crowd } from './base.js';

const RAIN = 0x4fb4ff, PUDDLE = 0x2f8fe0, BALLOON = [0xff4f86, 0x9a5be0, 0xff9a4a], RIBBON = 0xc2185b;
function cloudGeo() {
  const k = new Kit(), w = { flat: 1 };
  k.ball(.24, 0x9fb6d2, { x: -.14, y: .1, seg: 8, rows: 6, ...w }); k.ball(.29, 0xb4c8df, { x: .1, y: .16, seg: 8, rows: 6, ...w }); k.ball(.19, 0x879fc0, { x: .34, y: .07, seg: 8, rows: 5, ...w });
  for (const [x, y] of [[-.2, -.26], [.06, -.34], [.3, -.24]]) k.box(.07, .2, .07, RAIN, { x, y, flat: 1 });
  return k.geo();
}
function balloonGeo() {
  const k = new Kit(), t = { tint: 1, flat: 1 };
  k.ball(.2, C.white, { y: .72, seg: 9, rows: 7, ...t }); k.box(.05, .05, .05, C.white, { y: .5, ...t }); k.box(.022, .48, .022, 0xfff4e0, { y: .25, flat: 1 });
  return k.geo();
}
function ribbonGeo() { const k = new Kit(), t = { tint: 1, flat: 1 }; k.box(.74, .1, .05, C.white, t); k.box(.13, .2, .08, C.white, { x: .37, ...t }); return k.geo(); }

export class Turned {
  constructor(v) { this.v = v; this.c = {}; }
  crowd(k, geo, max) { return this.c[k] ||= new Crowd(this.v.scene, geo(), max, { cast: false }); }
  begin() { for (const k in this.c) this.c[k].begin(); }
  end() { for (const k in this.c) this.c[k].end(); }
  puddle(f) { return f.wet ? PUDDLE : 0; }
  // up: how high he is in the air just now
  draw(f, up = 0) {
    const t = this.v.time, him = f.k === 'boss', s = f.s, z = -f.y;
    if (f.wet) this.crowd('wet', cloudGeo, 48).put(f.x, up + s * (him ? 1.12 : 1.3) + Math.sin(t * 2 + f.w * 9) * .04, z + .1, 0, him ? s * .5 : 1, 0xffffff);
    if (f.pop) {
      const n = Math.min(3, Math.ceil(f.hp / f.pop - .01));
      for (let i = 0; i < n; i++) this.crowd('pop', balloonGeo, 260).put(f.x + (i - (n - 1) / 2) * .2, s * .62, z - .05, 0, 1, BALLOON[i], 0, 1, 0, (i - (n - 1) / 2) * -.42 + Math.sin(t * 2.4 + f.w * 7 + i) * .09);
    }
    if (f.row) { const p = (f.walk || 0) * Math.PI, j = f.mv || f.idle ? Math.abs(Math.sin(p)) * .26 * s : 0; this.crowd('row', ribbonGeo, 130).put(f.x + .33, j + s * .56, z + .06, 0, .9, RIBBON); }
  }
}
