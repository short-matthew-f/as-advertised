// Toys for the lines: machines with an arrow, what comes out of them, and the two sorts of husks they are for.
// Every machine with an arrow says the same thing with the same three shapes, whatever it does: a dark hole (in), a lane, a nose that
// sticks out over the edge (out). Seen from above a square is about 52 pixels wide, so there is room for nothing else.
import * as T from 'three';
import { Kit, C } from '../core/kit.js';
import { TOYS, husk } from './models.js';
import { MACHINES, arrow } from '../sim/mill_data.js';
import { base, ways } from '../sim/mill_floor.js';
import { slab, boxOf, join, COLOUR, DARK } from './mill_models.js';

const INK = 0x2b1626, LANE = 0xfff1d6, HOLE = 0x140b12, IRON = 0xb9c2c8, TOP = .46;
// The squares from the hole to the nose, in order. c: one of ways().
export function route(c) {
  const at = q => q.join(), from = new Map([[at(c.tail), null]]), todo = [c.tail];
  for (const q of todo) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = c.find(p => p[0] === q[0] + d[0] && p[1] === q[1] + d[1]);
    if (n && !from.has(at(n))) { from.set(at(n), q); todo.push(n); }
  }
  const L = []; for (let q = c.head; q; q = from.get(at(q))) L.unshift(q);
  return L;
}
export function arrowGeo(kind, lv = 1) {
  const c = ways({ k: kind, lv, c: base(kind, lv) })[0], { w, h } = boxOf(c), k = new Kit(), R = route(c), mid = ([x, y]) => [x + .5 - w / 2, y + .5 - h / 2];
  slab(k, c, 0, .2, .94, DARK[kind], { r: .1 });
  if (lv > 1) slab(k, c, .1, .12, .955, C.gold, { r: .04 }); // the bigger ones have a golden rim, a broad one in the end
  slab(k, c, .12, .34, lv > 2 ? .76 : .84, COLOUR[kind], { shade: .12 });
  // the lane, with a dark edge
  for (const [wide, high, col] of [[.46, .05, INK], [.3, .09, LANE]]) for (let i = 1; i < R.length; i++) {
    const [ax, az] = mid(R[i - 1]), [bx, bz] = mid(R[i]), over = ax !== bx;
    k.box(over ? 1 + wide : wide, high, over ? wide : 1 + wide, col, { x: (ax + bx) / 2, y: TOP + high / 2, z: (az + bz) / 2, flat: 1 });
  }
  // the nose: a big wedge, a little over the edge, with a rim in the colour of the body: that is whose nose it is
  const [hx, hz] = mid(c.head), [dx, dz] = c.dir, ry = Math.atan2(dx, dz);
  k.cyl(.62, .62, .1, INK, { x: hx + dx * .05, z: hz + dz * .05, y: TOP + .04, ry, seg: 3 });
  k.cyl(.56, .56, .14, DARK[kind], { x: hx + dx * .05, z: hz + dz * .05, y: TOP + .08, ry, seg: 3 });
  k.cyl(.4, .43, .24, LANE, { x: hx + dx * .05, z: hz + dz * .05, y: TOP + .12, ry, seg: 3 });
  // the hole. The Packer's is an open crate, so one can watch it fill up. The Barrel maker's is square: only crates go in there
  const [tx, tz] = mid(c.tail);
  if (kind === 'packer') {
    k.box(.74, .16, .74, C.woodD, { x: tx, z: tz, y: TOP + .06, r: .03 });
    k.box(.5, .02, .5, HOLE, { x: tx, z: tz, y: TOP + .15, flat: 1 });
    for (const s of [-1, 1]) {
      k.box(.8, .16, .13, C.woodL, { x: tx, z: tz + s * .33, y: TOP + .15, r: .02 });
      k.box(.13, .16, .6, C.woodL, { x: tx + s * .33, z: tz, y: TOP + .13, r: .02 });
    }
  } else if (kind === 'cooper') {
    k.box(.8, .12, .8, DARK[kind], { x: tx, z: tz, y: TOP + .05, flat: 1 }); k.box(.62, .02, .62, HOLE, { x: tx, z: tz, y: TOP + .115, flat: 1 });
    for (const s of [-1, 1]) { k.box(.78, .1, .09, IRON, { x: tx, z: tz + s * .345, y: TOP + .13, flat: 1 }); k.box(.09, .1, .6, IRON, { x: tx + s * .345, z: tz, y: TOP + .13, flat: 1 }); }
  } else {
    k.cyl(.38, .42, .12, DARK[kind], { x: tx, z: tz, y: TOP + .05, seg: 16 });
    k.cyl(.3, .3, .02, HOLE, { x: tx, z: tz, y: TOP + .115, seg: 16 });
    k.tor(.33, .065, 0xe9b13c, { x: tx, z: tz, y: TOP + .12, rx: Math.PI / 2, seg: 18, tseg: 5 });
  }
  if (kind === 'packer') { // a wooden gate with two iron straps over the lane: in there the lid goes on
    const [ax, az] = mid(R[0]), [bx, bz] = mid(R[1]), over = ax !== bx, x = ax + (bx - ax) * .58, z = az + (bz - az) * .58, bar = (l, w, h, y, col, o = 0) => k.box(over ? l : w, h, over ? w : l, col, { x: x + (over ? o : 0), y: TOP + y, z: z + (over ? 0 : o), flat: 1 });
    bar(.34, .86, .24, .13, INK); bar(.28, .8, .1, .27, C.woodL);
    for (const o of [-.08, .08]) bar(.05, .84, .12, .28, DARK.packer, o);
  }
  if (kind === 'cooper') { const [x, z] = mid(R[R.length >> 1]); barrel(k, .36, .66, { x, z, y: TOP + .36, rz: Math.PI / 2, ry: Math.PI / 4 }); } // one lies across the lane, for all to see
  if (kind === 'kiln') { // a grille over the fire, on the way
    const [x, z] = mid(R[R.length >> 1]);
    k.box(.72, .1, .72, HOLE, { x, z, y: TOP + .07, r: .03 }); k.box(.54, .04, .54, 0xff7a1e, { x, z, y: TOP + .12, flat: 1 });
    for (const i of [-1, 0, 1]) k.box(Math.abs(dz) ? .6 : .07, .06, Math.abs(dz) ? .07 : .6, 0x3a2b30, { x: x + (dz ? 0 : i * .19), z: z + (dz ? i * .19 : 0), y: TOP + .15, flat: 1 });
  }
  return k.geo();
}
// Which of its squares has the fire, for the flames over it. In the coordinates of ways().
export const fireplace = c => { const R = route(c); return R[R.length >> 1]; };

// ---------- goods ----------
// Three things in one box. The lid takes the colour of what is inside.
export function crateGeo() {
  const k = new Kit(); k.box(.46, .26, .46, C.woodD, { y: .05, flat: 1 });
  k.box(.34, .03, .34, C.white, { y: .185, flat: 1, tint: 1 });
  for (const s of [-1, 1]) { k.box(.46, .05, .07, C.woodL, { z: s * .195, y: .19, flat: 1 }); k.box(.07, .05, .46, C.woodL, { x: s * .195, y: .19, flat: 1 }); }
  k.box(.07, .03, .5, C.woodL, { y: .2, ry: Math.PI / 4, flat: 1 }); return k.geo();
}
// A barrel round the y axis, r thick and h long, with its middle at o.
function barrel(k, r, h, o) {
  const g = new Kit(), e = h / 2; g.lathe([[0, -e], [r * .78, -e], [r, 0], [r * .78, e], [0, e]], C.wood, { seg: 10 });
  for (const s of [-1, 1]) g.cyl(r * .95, r * .95, h * .12, IRON, { y: s * h * .24, seg: 10 });
  const q = g.geo(); q.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(0, 0, o.rz || 0))); q.applyMatrix4(new T.Matrix4().makeRotationY(o.ry || 0)); q.translate(o.x || 0, o.y || 0, o.z || 0); join(k, q);
}
// Lying across its way, its middle where it is put, so that it can roll.
export function barrelGeo() { const k = new Kit(); barrel(k, .24, .5, { rz: Math.PI / 2 }); return k.geo(); }
export function flameGeo() {
  const k = new Kit(), w = { tint: 1, flat: 1 };
  k.cone(.12, .34, C.white, { y: .17, seg: 6, ...w }); k.cone(.07, .22, 0xfff0a0, { x: .07, z: .05, y: .12, seg: 5 });
  return k.geo();
}
// ---------- husks ----------
// A bucket over the head and a tray in front of the chest: grey and square where the others are soft.
export function tinGeo() {
  const k = new Kit(), S = 0xd3dce2, D = 0x8996a0; join(k, husk('grunt'));
  k.cyl(.27, .31, .36, S, { y: .87, seg: 9 }); k.cyl(.33, .33, .06, D, { y: .7, seg: 9 });
  k.box(.36, .07, .06, INK, { y: .84, z: .27, flat: 1 });
  k.box(.6, .42, .1, S, { y: .36, z: .3, flat: 1 }); k.box(.44, .07, .12, D, { y: .36, z: .31, flat: 1 });
  return k.geo();
}
// Cut out of paper with one pair of scissors, dozens at a time.
export function paperGeo() {
  const k = new Kit(), t = { tint: 1 };
  k.cyl(.24, .24, .035, C.white, { y: .86, rx: Math.PI / 2, seg: 10, ...t });
  k.add(cut(), C.white, t);
  for (const s of [-1, 1]) k.box(.075, .1, .02, INK, { x: s * .09, y: .88, z: .025, flat: 1 });
  k.box(.02, .5, .02, 0xd79aae, { y: .36, z: .02, flat: 1 }); return k.geo();
}
// The body of the paper one: shoulders with stubs of arms, and a skirt.
function cut() {
  const s = new T.Shape([[-.3, 0], [.3, 0], [.16, .42], [.44, .5], [.44, .62], [-.44, .62], [-.44, .5], [-.16, .42]].map(p => new T.Vector2(...p)));
  return new T.ExtrudeGeometry(s, { depth: .035, bevelEnabled: false }).translate(0, .04, -.0175);
}
// ---------- pictures for the cards ----------
for (const id in MACHINES) if (arrow(id)) TOYS['mill_' + id] = k => join(k, arrowGeo(id));
