// What a hit did, for all to see: small shots bounce off armour, a crate goes through it, a crate on a paper husk is
// a waste, and a barrel rolls on for as long as they fall.
// One word at most, and only the first few times.
import { sfx } from './base.js';

const STEEL = 0xd3dce2, SPARK = 0xffe9a8, WOOD = 0xc98f55, PAPER = 0xffe3ea;
export class Hits {
  constructor(v) { this.v = v; this.fly = []; this.said = {}; }
  // A word right there, a few times and never two of them at once.
  word(key, text, x, y, z, color, most = 3) {
    const v = this.v, n = this.said[key] || 0; if (n >= most || v.time < (this.next || 0) || v.shouting) return;
    this.said[key] = n + 1; this.next = v.time + 2.6; v.labels.pop(text, x, y, z, color, .5, { life: 1.1, up: .7, jit: 0 });
  }
  tick(e) {
    const v = this.v, f = e.f, q = e.q, z = -e.y, top = f ? f.s * .8 : .6; if (!f) return;
    if (f.wet && q.fire) { v.bits.burst(f.x, top, z + .3, 0xe8f4ff, 3, { v: 1, up: 3, s: .8, life: .6, g: -1 }); this.word('fizzle', 'fizzled', f.x, f.s * 1.35, z, 0xbfe4ff); }
    if (f.pop) {
      v.bits.burst(f.x, f.s * 1.5, z, 0xff4f86, 5, { v: 3, up: 2, s: .6, life: .35 }); sfx('husk_pop', { vol: .3, rate: 1.8, gap: .05 });
      if (q.crate) this.word('one', 'just one', f.x, f.s * 1.9, z, 0xff9dbb, 3);
    } else if (e.lost > .3 && !q.crate) {
      // up and away it goes, spinning
      const side = Math.random() < .5 ? -1 : 1; if (this.fly.length < 24) this.fly.push({ x: f.x, y: top, z: z + .3, vx: side * (1.6 + Math.random() * 1.6), vy: 4 + Math.random() * 1.5, vz: 2.2 + Math.random(), t: 0, fire: q.fire });
      v.bits.burst(f.x, top, z + .32, SPARK, 2, { v: 2, up: 2, s: .45, life: .2, glow: 1 }); f.clang = 1;
      sfx('jar_crack', { vol: .16, rate: 2.3, gap: .09 }); this.word('bounce', 'bounced', f.x, f.s * 1.35, z, 0xdfe8ee);
    } else if (q.crate === 2) {
      // on and on, until one of them stays on his feet
      f.clang = 0; const up = f.hp <= 0, n = q.n || 0; v.bits.burst(f.x, .5, z, up ? PAPER : WOOD, up ? 4 : 14, { v: 3.4, up: up ? 5 : 3.6, s: .8, life: .6 });
      sfx(up ? 'knock' : 'door_bang', { vol: up ? .22 : .3, rate: up ? 1.1 + n * .07 : 1.4, gap: .05 });
      if (up && n === 4) this.word('strike', 'strike!', f.x, f.s * 1.5, z, 0xffcf4d, 3); else if (!up && f.a && !n) this.word('stop', 'stopped', f.x, f.s * 1.35, z, 0xff9dbb, 2);
    } else if (q.crate) {
      f.clang = 0;
      v.bits.burst(e.x, .5, z, WOOD, 9, { v: 3.4, up: 3.6, s: .8, life: .5 });
      if (f.a) { v.bits.burst(e.x, top, z, STEEL, 9, { v: 4, up: 5, s: 1, life: .7 }); v.rings.add(e.x, z, 1.1, 0xffffff, .3); v.shake.add(.05); sfx('door_bang', { vol: .3, rate: 1.7, gap: .1 }); this.word('through', 'cracked!', f.x, f.s * 1.35, z, 0xffcf4d, 2); }
      else if (e.spare > 3) { v.bits.burst(e.x, .5, z, PAPER, 3, { v: 1.5, up: 2, s: .7, life: .8, g: 3 }); this.word('waste', 'wasted', f.x, f.s * 1.35, z, 0xff9dbb); }
    } else v.bits.burst(e.x, .6, z, 0xffc65a, 1, { v: 2, up: 2, s: .5, life: .25, glow: .7 });
  }
  // Shots that bounced, drawn with the crowd of the others. put: like Crowd.put.
  draw(dt, put) {
    let j = 0;
    for (const q of this.fly) {
      q.t += dt; q.vy -= 15 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.t > .7 || q.y < 0) continue; this.fly[j++] = q;
      put(q.x, q.y, q.z, q.t * 9 + q.vx, .75, q.fire ? 0xff9a4a : SPARK, 0, 1, q.t * 14);
    }
    this.fly.length = j;
  }
}
