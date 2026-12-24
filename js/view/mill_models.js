// Toys for the Mill: machines built over whatever squares they cover, goods for the belt, people with popguns.
import * as T from 'three';
import { Kit, C } from '../core/kit.js';
import { TOYS } from './models.js';
import { MACHINES, SHAPE } from '../sim/mill_data.js';

export const COLOUR = { press: 0xf6ab2e, fletcher: 0x7fae45, oven: 0xf0dcb4, bellows: 0x23a89f, stamp: 0x5c9c48, furnace: 0x5d5358, grease: 0xffe0a0, junk: 0x7a2e57 };
const DARK = { press: 0xb87415, fletcher: 0x4d7a2c, oven: 0xb08a58, bellows: 0x126a66, stamp: 0x35692b, furnace: 0x33292e, grease: 0xc99a3e, junk: 0x4a1a38 };
const STEEL = 0xe9e4d6, BRASS = 0xe9b13c, COPPER = 0xd5703a;

const has = (c, x, y) => c.some(p => p[0] === x && p[1] === y);
export const boxOf = c => ({ w: Math.max(...c.map(p => p[0])) + 1, h: Math.max(...c.map(p => p[1])) + 1 });
// One rounded slab over all the squares, without seams.
function slab(k, c, y, h, size, color, o = {}) {
  const { w, h: d } = boxOf(c), at = (x, z) => ({ x: x + .5 - w / 2, z: z + .5 - d / 2, y: y + h / 2 }), pad = 1 - size;
  for (const [x, z] of c) {
    k.box(size, h, size, color, { ...at(x, z), r: o.r ?? .13, shade: o.shade || 0 });
    if (has(c, x + 1, z)) k.box(.5, h, size, color, { ...at(x + .5, z), r: .02, flat: 1, shade: o.shade || 0 });
    if (has(c, x, z + 1)) k.box(size, h, .5, color, { ...at(x, z + .5), r: .02, flat: 1, shade: o.shade || 0 });
    if (has(c, x + 1, z) && has(c, x, z + 1) && has(c, x + 1, z + 1)) k.box(pad + .5, h, pad + .5, color, { ...at(x + .5, z + .5), flat: 1 });
  }
  return at;
}
const bullet = (k, x, y, z, s = 1, ry = 0) => {
  const c = Math.cos(ry), n = Math.sin(ry);
  k.cyl(.085 * s, .085 * s, .2 * s, BRASS, { x: x - n * .06 * s, y, z: z - c * .06 * s, rx: Math.PI / 2, ry, seg: 8 });
  k.cone(.085 * s, .15 * s, COPPER, { x: x + n * -.235 * s, y, z: z - .235 * s * c, rx: -Math.PI / 2, ry, seg: 8 });
};
// The square with most neighbours carries the part that moves; the others show what the machine is for.
export function heart(c) { return c.slice().sort((a, b) => near(c, b) - near(c, a))[0]; }
const near = (c, [x, y]) => has(c, x + 1, y) + has(c, x - 1, y) + has(c, x, y + 1) + has(c, x, y - 1);

export function machineGeo(kind, c, lv = 1) {
  const k = new Kit(); slab(k, c, 0, .2, .94, DARK[kind], { r: .1 });
  const at = slab(k, c, .12, .34, .84, COLOUR[kind], { shade: .12 }), top = .46, H = heart(c), Y = { y: top };
  for (const q of c) {
    const p = at(q[0], q[1]), main = q === H, { x, z } = p;
    if (kind === 'press') {
      if (main) {
        k.cyl(.33, .35, .1, DARK.press, { x, z, y: top + .03, seg: 16 });
        k.cyl(.27, .27, .03, 0x4a3420, { x, z, y: top + .085, seg: 16 });
      } else for (const i of [-1, 1]) bullet(k, x + i * .16, top + .06, z + .08, 1.35);
    }
    if (kind === 'fletcher') {
      if (main) k.tor(.27, .06, C.woodD, { x, z, y: top + .05, rx: Math.PI / 2, seg: 16 }); else for (const i of [-1, 0, 1]) {
        k.cyl(.025, .025, .5, C.woodL, { x: x + i * .17, z, y: top + .05, rx: Math.PI / 2, seg: 5 });
        k.cone(.06, .14, STEEL, { x: x + i * .17, z: z - .3, y: top + .05, rx: -Math.PI / 2, seg: 6 });
      }
    }
    if (kind === 'oven') {
      if (main) k.cyl(.34, .38, .14, 0xb9603a, { x, z, y: top + .05, seg: 14 }); else {
        k.cyl(.27, .2, .12, 0xd9a05a, { x, z, y: top + .05, seg: 12 });
        k.ball(.2, 0xf3d28a, { x, z, y: top + .1, sy: .4, seg: 10, rows: 6 });
      }
    }
    if (kind === 'bellows') {
      if (main) { k.box(.72, .06, .72, DARK.bellows, { x, z, y: top + .02, r: .02 }); } else {
        k.cone(.22, .5, BRASS, { x, z, y: top + .08, rz: q[0] > H[0] ? -Math.PI / 2 : q[0] < H[0] ? Math.PI / 2 : 0, rx: q[1] > H[1] ? Math.PI / 2 : q[1] < H[1] ? -Math.PI / 2 : 0, seg: 10 });
        k.tor(.17, .045, C.cream, { x: x + (q[0] < H[0] ? -.12 : q[0] > H[0] ? .12 : 0), z: z + (q[1] > H[1] ? .12 : q[1] < H[1] ? -.12 : 0), y: top + .08, ry: q[0] !== H[0] ? Math.PI / 2 : 0, seg: 12 });
      }
    }
    if (kind === 'stamp') {
      if (main) k.box(.7, .05, .7, C.cream, { x, z, y: top + .02, r: .02 }); else {
        k.box(.6, .05, .5, C.cream, { x, z, y: top + .02, r: .02 });
        for (const i of [-1, 1]) bullet(k, x + i * .14, top + .08, z + .06, .95);
      }
    }
    if (kind === 'furnace') {
      k.box(.62, .06, .62, 0x241b20, { x, z, y: top + .01, r: .02 });
      k.box(.46, .05, .46, 0xff8a2e, { x, z, y: top + .04, r: .02 });
      for (const i of [-1, 0, 1]) k.box(.06, .06, .62, 0x241b20, { x: x + i * .17, z, y: top + .07, flat: 1 });
    }
    if (kind === 'grease') { k.cyl(.22, .28, .16, DARK.grease, { x, z, y: top + .06, seg: 14 }); }
    if (kind === 'junk') {
      k.box(.62, .2, .5, 0x9c4a78, { x, z, y: top + .06, ry: q[0] * .7 + .3, r: .05 });
      k.cyl(.12, .12, .3, 0xc9899f, { x: x + .1, z: z - .1, y: top + .2, rx: 1.1, seg: 8 });
    }
  }
  for (let i = 1; i < lv; i++) {
    const p = at(H[0], H[1]);
    k.tor(.36 + i * .02, .035, C.gold, { x: p.x, z: p.z, y: top + .02 + i * .05, rx: Math.PI / 2, seg: 18, tseg: 5 });
  }
  return k.geo();
}
// The part that goes up and down, breathes or burns. Standing at the heart of the machine, resting on its top.
export function moverGeo(kind, c, lv = 1) {
  const k = new Kit(), { w, h } = boxOf(c), H = heart(c), x = H[0] + .5 - w / 2, z = H[1] + .5 - h / 2;
  if (kind === 'press') {
    k.cyl(.24, .24, .16, STEEL, { x, z, y: .1, seg: 16 });
    k.cyl(.12, .12, .42, 0xbdb6a6, { x, z, y: .34, seg: 10 });
    k.cyl(.3, .27, .17, C.red, { x, z, y: .6, seg: 16 });
    k.cyl(.19, .19, .03, C.cream, { x, z, y: .69, seg: 14 });
  }
  if (kind === 'fletcher') {
    k.box(.12, .34, .5, STEEL, { x, z, y: .22, r: .03 });
    k.box(.16, .12, .58, C.woodD, { x, z, y: .43, r: .04 });
  }
  if (kind === 'oven') {
    k.cyl(.1, .13, .4, 0x8a4a30, { x, z, y: .24, seg: 9 });
    k.cyl(.16, .12, .08, 0x5a3020, { x, z, y: .46, seg: 9 });
  }
  if (kind === 'bellows') {
    for (let i = 0; i < 4; i++) {
      k.box(.68 - i * .015, .075, .68 - i * .015, i % 2 ? 0xf6e2b8 : 0x2cc0b4, { x, z, y: .05 + i * .085, r: .03 });
    }
    k.box(.62, .07, .62, DARK.bellows, { x, z, y: .4, r: .03 });
    k.ball(.12, BRASS, { x, z, y: .48, seg: 10, rows: 7 });
  }
  if (kind === 'stamp') {
    k.box(.56, .12, .56, 0x3a2b30, { x, z, y: .08, r: .03 });
    k.lathe([[.2, .14], [.1, .26], [.1, .4], [.21, .5], [.21, .6], [.1, .68], [0, .7]], 0xd2503f, { x, z, seg: 14 });
  }
  if (kind === 'furnace') {
    for (const [a, b, s] of [[0, 0, 1], [.14, .1, .6], [-.13, -.08, .7]]) k.cone(.14 * s, .5 * s, s === 1 ? 0xffb347 : 0xff7a2e, { x: x + a, z: z + b, y: .25 * s, seg: 7 });
  }
  if (kind === 'grease') {
    k.cyl(.16, .2, .26, C.cream, { x, z, y: .18, seg: 14 });
    k.cone(.13, .34, C.gold, { x, z, y: .46, seg: 10 });
  }
  if (kind === 'junk') k.box(.05, .05, .05, C.plumD, { x, z, flat: 1 });
  return k.geo();
}
export const goodsGeo = { // lying down, nose first, about .4 long
  shot: () => {
  const k = new Kit(); k.cyl(.105, .105, .24, BRASS, { z: .04, rx: Math.PI / 2, seg: 8 });
  k.cyl(.12, .12, .04, 0xb8801f, { z: .16, rx: Math.PI / 2, seg: 8 });
  k.cone(.105, .17, COPPER, { z: -.165, rx: -Math.PI / 2, seg: 8 }); return k.geo();
},
  bolt: () => {
  const k = new Kit(); k.cyl(.03, .03, .42, C.woodL, { rx: Math.PI / 2, seg: 5 });
  k.cone(.08, .15, STEEL, { z: -.25, rx: -Math.PI / 2, seg: 6 });
  k.box(.16, .02, .12, C.grass, { z: .19, flat: 1 }); return k.geo();
},
  pie: () => {
  const k = new Kit(); k.cyl(.19, .14, .1, 0xc98a46, { seg: 10 });
  k.ball(.15, 0xf6dd9a, { y: .05, sy: .45, seg: 9, rows: 5 });
  k.ball(.04, C.red, { y: .13, seg: 6, rows: 4 }); return k.geo();
},
};
// A block of ice over one square, with a few spikes.
export function iceGeo() {
  const k = new Kit(), w = { tint: 1, flat: 1 };
  k.box(.98, .74, .98, C.white, { y: .37, r: .1, tint: 1 });
  for (const [x, z, h, a] of [[-.28, .2, .4, .2], [.25, -.22, .5, -.15], [.1, .3, .28, .3]]) k.cone(.14, h, C.white, { x, z, y: .7 + h / 2, rz: a, seg: 5, ...w });
  return k.geo();
}
// His padlock: a plate over the whole square, so that it reads as "not here" even in black and white.
export function lockGeo() {
  const k = new Kit();
  k.box(.94, .08, .94, 0x5a2348, { y: .04, r: .08 });
  for (const a of [Math.PI / 4, -Math.PI / 4]) k.box(1.1, .05, .12, 0xd0567f, { y: .1, ry: a, flat: 1 });
  k.box(.46, .3, .2, 0xe0688f, { y: .34, z: .06, r: .06, rx: -.5 });
  k.tor(.15, .045, 0xf4d9e2, { y: .52, z: -.04, rx: -.5, seg: 12, tseg: 6 });
  k.box(.08, .14, .06, 0x3a1630, { y: .36, z: .17, rx: -.5, flat: 1 });
  return k.geo();
}
// What they throw on the floor. A comment is a speech bubble over two or three squares, a page is a sheet of small print over four.
export function lidGeo(kind, c) {
  const { w, h } = boxOf(c), k = new Kit(), at = (x, y) => ({ x: x + .5 - w / 2, z: y + .5 - h / 2 });
  if (kind === 'page') {
    k.box(w * .96, .07, h * .96, 0xfff6e6, { y: .62, r: .04, rx: .03, rz: -.03 });
    k.box(w * .96, .05, h * .96, 0xe9d3da, { y: .55, r: .04, ry: .05 });
    for (let i = 0; i < 6; i++) k.box(w * (i === 5 ? .4 : .74), .02, .07, 0x8f7f8d, { x: i === 5 ? -w * .17 : 0, y: .67, z: -h * .3 + i * .19, flat: 1 });
    k.box(w * .8, .025, .16, 0xd0386c, { y: .67, z: -h * .4, flat: 1 });
    return k.geo();
  }
  // one bubble without seams: a slab on every square and a bridge where two meet
  for (const [x, y] of c) {
    const p = at(x, y); k.box(.96, .16, .96, 0xd0457a, { ...p, y: .62, r: .12 });
    k.box(.84, .05, .84, 0xe66a98, { ...p, y: .71, r: .1 });
    for (const [a, b] of [[1, 0], [0, 1]]) if (c.some(q => q[0] === x + a && q[1] === y + b)) {
      const q = at(x + a / 2, y + b / 2); k.box(a ? .5 : .96, .16, b ? .5 : .96, 0xd0457a, { ...q, y: .62, r: .02 });
      k.box(a ? .5 : .84, .05, b ? .5 : .84, 0xe66a98, { ...q, y: .71, r: .01 });
    }
  }
  const t = at(...c[c.length - 1]); k.cyl(.0, .2, .4, 0xd0457a, { x: t.x + .2, y: .5, z: t.z + .5, rx: 1.9, seg: 4 }); // the tail of the bubble
  return k.geo();
}
// Your people: a marigold body, a teal scarf, and a face. Seen from behind when they fire, from the front when they have nothing to fire.
export function gunnerGeo() {
  const k = new Kit();
  k.lathe([[0, 0], [.27, .01], [.3, .06], [.285, .2], [.2, .5], [.13, .6], [0, .62]], 0xd9d9d9, { seg: 12, tint: 1 });
  k.ball(.25, 0xf6d3a4, { y: .8, seg: 12, rows: 9 });
  for (const s of [-1, 1]) k.ball(.036, C.ink, { x: s * .09, y: .81, z: .228, seg: 7, rows: 5, sy: 1.25 });
  k.tor(.17, .05, C.teal, { y: .585, rx: Math.PI / 2, seg: 12, tseg: 5 });
  k.lathe([[.255, 0], [.262, .05], [.2, .16], [.08, .21], [0, .215]], C.tealD, { y: .87, seg: 12 });
  k.box(.24, .035, .16, C.tealD, { y: .9, z: .27, r: .012 });
  k.box(.3, .3, .14, C.woodD, { y: .36, z: -.27, r: .05 }); return k.geo();
}
export function gunGeo() {
  const k = new Kit(); k.cyl(.075, .06, .52, C.woodD, { z: .2, rx: Math.PI / 2, seg: 8 });
  k.cyl(.1, .1, .1, BRASS, { z: .45, rx: Math.PI / 2, seg: 9 });
  k.box(.1, .2, .14, C.wood, { y: -.1, z: -.02, r: .03 }); return k.geo();
}
export function cannonGeo() {
  const k = new Kit();
  k.cyl(.3, .4, .95, 0x5b6468, { z: -.25, y: .42, rx: -1.25, seg: 14 });
  k.tor(.31, .06, BRASS, { z: -.7, y: .57, rx: .32, seg: 14 });
  for (const s of [-1, 1]) k.cyl(.3, .3, .12, C.wood, { x: s * .4, y: .3, rz: Math.PI / 2, seg: 12 });
  return k.geo();
}

// ---------- pictures for the cards ----------
const shape = { press: SHAPE.corner, fletcher: SHAPE.three, oven: SHAPE.box, bellows: SHAPE.two, stamp: SHAPE.tee, furnace: SHAPE.box, grease: SHAPE.one };
const join = (k, g) => {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, t = g.attributes.aTint, b = k.p.length / 3;
  k.p.push(...p.array); k.n.push(...n.array);
  k.c.push(...c.array); k.t.push(...t.array);
  for (const i of g.index.array) k.ix.push(b + i); g.dispose();
};
for (const id of Object.keys(shape)) TOYS['mill_' + id] = k => {
  join(k, machineGeo(id, shape[id])); const m = moverGeo(id, shape[id]);
  m.translate(0, .46, 0); join(k, m);
};
TOYS.mill_crew = k => {
  for (const s of [-1, 1]) {
    const g = gunnerGeo(); const c = g.attributes.color, t = g.attributes.aTint;
    for (let i = 0; i < c.count; i++) if (t.getX(i)) c.setXYZ(i, 1, .48, .03);
    g.translate(s * .34, 0, s * .1); join(k, g);
  }
};
TOYS.mill_grow = k => {
  for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) k.box(.44, .12, .44, x === 2 ? C.gold : 0x8a6244, { x: x * .5, z: z * .5, r: .04 });
};
export { T };
