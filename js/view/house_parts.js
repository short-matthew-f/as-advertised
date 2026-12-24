// The Dark House, the props: rooms, furniture, doors, tools and the man who owns it all.
import { T, Kit, C, toy } from './base.js';
import { TOYS } from './models.js';
import { FACE } from '../sim/house.js';

export const HM = { rooms: 1 }, WALL = .74;
const FLOOR = { hall: 0x9a6b45, kitchen: 0xc9c2ae, bedroom: 0x8a6f9e, bath: 0x8fc0c4, workshop: 0x8b7560, study: 0x7a5a44, greenhouse: 0x7fa566, nursery: 0xd9a6b0, boiler: 0x7b7f86, pantry: 0xb99a68, music: 0xa05d5d };
const PAPER = { hall: 0xc9a27a, kitchen: 0xe8d9b0, bedroom: 0xa89ac9, bath: 0xbfe0dc, workshop: 0xb9a28a, study: 0x8fa38a, greenhouse: 0xcfe0a8, nursery: 0xf0c8c0, boiler: 0xa8aab0, pantry: 0xe0c08a, music: 0xd08a7a };
export const yawOf = f => Math.atan2(FACE[f][0], FACE[f][1]);
const each = (n, f) => { for (let i = 0; i < n; i++) f(i); };

// ---------- furniture, built facing +z ----------
const chest = (k, c) => k.box(.82, .74, .55, c, { y: .39, z: -.14, r: .05 });
export const PIECE = {
  drawer: k => { chest(k, C.wood); each(2, i => { k.box(.68, .26, .06, C.woodL, { y: .24 + i * .32, z: .15, flat: 1 }); k.ball(.045, C.brass, { y: .24 + i * .32, z: .2, seg: 5, rows: 3 }); }); },
  open: k => { chest(k, C.wood); k.box(.68, .26, .06, C.woodL, { y: .24, z: .15, r: .02 }); k.box(.68, .24, .34, C.woodL, { y: .56, z: .22, r: .02 }); k.box(.56, .05, .26, C.dark, { y: .67, z: .22, flat: 1 }); },
  wardrobe: k => { k.box(.94, 1.42, .62, C.woodD, { y: .72, z: -.12, r: .06 }); for (const s of [-1, 1]) { k.box(.38, 1.18, .05, C.wood, { x: s * .21, y: .72, z: .21, flat: 1 }); k.ball(.045, C.brass, { x: s * .06, y: .72, z: .26, seg: 5, rows: 3 }); } },
  wardopen: k => { k.box(.94, 1.42, .1, C.woodD, { y: .72, z: -.38, r: .03 }); k.box(.94, .1, .62, C.woodD, { y: 1.39, z: -.12, r: .03 }); for (const s of [-1, 1]) { k.box(.08, 1.42, .62, C.woodD, { x: s * .44, y: .72, z: -.12, r: .03 }); k.box(.05, 1.18, .38, C.wood, { x: s * .47, y: .72, z: .36, r: .02 }); } k.box(.8, .05, .5, C.dark, { y: .08, z: -.1, flat: 1 }); },
  shelf: k => { k.box(.86, 1.1, .3, C.woodD, { y: .55, z: -.28, r: .03 }); each(3, i => each(4, j => k.box(.13, .22, .16, [C.red, C.teal, C.gold, C.lilac][(i + j) % 4], { x: -.28 + j * .18, y: .22 + i * .33, z: -.14, flat: 1 }))); },
  plant: k => { k.cyl(.24, .18, .34, 0xb8623c, { y: .17, seg: 10 }); each(5, i => k.ball(.2, C.leaf, { x: Math.cos(i * 1.26) * .18, y: .55 + (i % 2) * .16, z: Math.sin(i * 1.26) * .18, seg: 7, rows: 5 })); },
  chair: k => { k.box(.5, .09, .5, C.wood, { y: .4, r: .03 }); k.box(.5, .55, .08, C.wood, { y: .7, z: -.22, r: .03 }); for (const x of [-.2, .2]) for (const z of [-.2, .2]) k.box(.07, .4, .07, C.woodD, { x, y: .2, z, flat: 1 }); },
  crate: k => { k.box(.7, .6, .7, C.wood, { y: .3, r: .04 }); for (const y of [.12, .5]) k.box(.74, .08, .74, C.woodD, { y, r: .02 }); },
  table: k => { k.box(1.7, .12, 1.5, C.wood, { y: .62, r: .05 }); for (const x of [-.7, .7]) for (const z of [-.6, .6]) k.box(.13, .6, .13, C.woodD, { x, y: .3, z, flat: 1 }); k.cyl(.16, .14, .22, C.cream, { x: .3, y: .79, z: .1, seg: 10 }); k.cyl(.26, .2, .06, C.cream, { x: -.3, y: .71, seg: 10 }); },
  phone: k => { k.cyl(.3, .34, .06, C.woodD, { y: .03, seg: 12 }); k.cyl(.07, .07, .6, C.woodD, { y: .33, seg: 8 }); k.cyl(.36, .36, .07, C.wood, { y: .64, seg: 14 }); k.box(.4, .16, .3, C.red, { y: .76, r: .05 }); k.cyl(.09, .09, .05, C.cream, { y: .86, z: .05, seg: 10 }); k.box(.5, .09, .12, 0xa63a2c, { y: .95, z: -.04, r: .04 }); for (const s of [-1, 1]) k.box(.13, .13, .15, 0xa63a2c, { x: s * .22, y: .9, z: -.04, r: .04 }); },
  // The same chest of drawers, with its mind made up.
  mimic: k => { chest(k, 0x8a4a5a); k.box(.7, .16, .06, 0xb06a72, { y: .18, z: .16, r: .02 }); k.box(.7, .3, .1, 0x2b1019, { y: .47, z: .13, flat: 1 }); k.box(.84, .2, .62, 0x8a4a5a, { y: .82, z: -.08, rx: -.34, r: .05 }); each(5, i => { k.cone(.06, .17, C.cream, { x: -.27 + i * .135, y: .36, z: .2, seg: 4 }); k.cone(.055, .15, C.cream, { x: -.24 + i * .12, y: .62, z: .24, rx: Math.PI, seg: 4 }); }); for (const s of [-1, 1]) { k.ball(.1, C.white, { x: s * .2, y: .98, z: .16, seg: 9, rows: 7 }); k.ball(.05, C.ink, { x: s * .2, y: .99, z: .25, seg: 7, rows: 5 }); k.box(.12, .1, .2, 0x5b2034, { x: s * .28, y: .05, z: .1, r: .03 }); k.box(.12, .1, .2, 0x5b2034, { x: s * .28, y: .05, z: -.34, r: .03 }); } }
};
export const pieceGeo = n => { const k = new Kit(); PIECE[n](k); return k.geo(); };
export const bulbGeo = () => { const k = new Kit(); k.ball(.21, 0xffe9a0, { y: .36, seg: 12, rows: 9 }); k.cyl(.12, .1, .16, C.stoneD, { y: .12, seg: 10 }); k.cyl(.05, .05, .06, C.dark, { y: .02, seg: 8 }); return k.geo(); };
export const lampGeo = () => { const k = new Kit(); k.cyl(.26, .3, .08, C.dark, { y: .04 }); k.cyl(.04, .04, 1.25, C.brass, { y: .65, seg: 6 }); k.lathe([[.36, 0], [.2, .34], [0, .35]], 0xf0d9a8, { y: 1.18, seg: 12 }); return k.geo(); };
// Half of a double door, hinged at x = 0. The second one has been through a lot.
export const leafGeo = broken => {
  const k = new Kit(), w = .86, wood = broken ? 0x9a6a44 : 0xb9814d;
  if (!broken) { k.box(w, .84, .11, wood, { x: w / 2, y: .43, r: .03 }); for (const y of [.24, .62]) k.box(w - .24, .26, .14, C.woodL, { x: w / 2, y, flat: 1 }); } else { k.box(.3, .84, .11, wood, { x: .16, y: .43, r: .02 }); k.box(.24, .6, .11, wood, { x: .45, y: .33, rz: .06, r: .02 }); k.box(.22, .74, .11, wood, { x: .72, y: .42, rz: -.05, r: .02 }); k.box(w, .12, .13, C.woodD, { x: w / 2, y: .2, rz: .05, r: .02 }); k.box(.5, .1, .13, C.woodD, { x: .5, y: .68, rz: -.25, r: .02 }); }
  for (const z of [.09, -.09]) k.ball(.055, C.brass, { x: w - .1, y: .45, z, seg: 5, rows: 3 });
  return k.geo();
};
export const torchGeo = () => new Kit().cyl(.07, .06, .3, C.ink, { rz: -Math.PI / 2 }).cyl(.13, .08, .13, C.gold, { rz: -Math.PI / 2, x: .19 }).cyl(.11, .11, .03, C.white, { rz: -Math.PI / 2, x: .26 }).geo();
export const wedgeGeo = () => new Kit().box(.5, .16, .3, 0xffc23d, { y: .08, rz: .16, r: .02 }).geo();
export const boxGeo = () => { const k = new Kit(); k.box(1.24, 1.02, .3, C.stoneD, { y: .72, z: -.3, r: .05 }); k.box(1.06, .84, .06, 0x3b4248, { y: .72, z: -.14, r: .02 }); k.box(1.34, .1, .36, 0xffc23d, { y: 1.27, z: -.3, r: .03 }); each(5, i => k.box(.13, .12, .37, C.ink, { x: -.5 + i * .25, y: 1.27, z: -.3, rz: .5, flat: 1 })); return k.geo(); };
export const leverGeo = () => new Kit().box(.12, .34, .1, C.white, { y: .15, tint: 1, r: .03 }).ball(.085, C.white, { y: .34, tint: 1, seg: 8, rows: 6 }).geo();
export const listenerGeo = () => { const g = new Kit(); g.lathe([[0, 0], [.27, .01], [.3, .06], [.285, .2], [.2, .5], [.13, .6], [0, .62]], C.white, { seg: 14, tint: 1, shade: .35 }); g.ball(.235, 0xcbb5ae, { y: .76, seg: 14 }); g.box(.44, .13, .44, C.cream, { y: .8, r: .05 }); for (const s of [-1, 1]) g.cone(.17, .34, 0xcbb5ae, { x: s * .34, y: .84, rz: s * -1.35, seg: 10 }); return g.geo(); };
// Long coat, bowler hat, a ring of keys and a lantern. He has come about the electricity.
export function landlordGeo() {
  const k = new Kit(), coat = 0x3a2c48, coatL = 0x54406a, skin = 0xcdb9ae;
  k.lathe([[0, 0], [.44, .02], [.46, .08], [.36, .42], [.26, .74], [.2, .86], [0, .88]], coat, { seg: 18, shade: .25 });
  k.box(.09, .74, .06, coatL, { y: .44, z: .37, rx: -.2, r: .02 }); each(3, i => k.ball(.035, C.gold, { x: .09, y: .3 + i * .17, z: .4 - i * .055, seg: 6, rows: 4 }));
  for (const s of [-1, 1]) { k.box(.2, .1, .18, coatL, { x: s * .2, y: .83, r: .04 }); k.cyl(.075, .1, .56, coat, { x: s * .42, y: .56, rz: s * .5, z: .06, seg: 9 }); k.ball(.1, skin, { x: s * .57, y: .32, z: .08, seg: 9, rows: 7 }); }
  k.ball(.27, skin, { y: 1.06, seg: 18, rows: 12 });
  for (const s of [-1, 1]) { k.ball(.062, 0xffd23d, { x: s * .1, y: 1.09, z: .22, seg: 9, rows: 7 }); k.ball(.03, C.ink, { x: s * .1, y: 1.09, z: .275, seg: 6, rows: 5 }); k.box(.15, .035, .04, C.ink, { x: s * .1, y: 1.175, z: .235, rz: s * .42, flat: 1 }); k.cone(.05, .2, C.ink, { x: s * .09, y: .97, z: .27, rz: s * 1.75, seg: 6 }); }
  k.lathe([[.25, 0], [.24, .14], [.15, .25], [0, .28]], C.ink, { y: 1.2, seg: 16 }); k.cyl(.38, .38, .035, C.ink, { y: 1.21, seg: 18 }); k.cyl(.252, .252, .05, C.plum, { y: 1.25, seg: 16 });
  k.tor(.12, .02, C.gold, { x: -.58, y: .16, z: .12, seg: 14, tseg: 5 }); each(3, i => k.box(.035, .17, .02, C.brass, { x: -.64 + i * .06, y: .02, z: .12, rz: (i - 1) * -.3, flat: 1 }));
  k.cyl(.09, .11, .05, C.dark, { x: .6, y: .02, z: .12, seg: 9 }); k.cyl(.07, .07, .15, 0xffb84d, { x: .6, y: .11, z: .12, seg: 9 }); k.cone(.11, .08, C.dark, { x: .6, y: .23, z: .12, seg: 9 });
  return k.geo();
}

// ---------- the building ----------
export function shell(s, mat) {
  const out = [], F = new Kit(), cx = s.W / 2, cz = s.H / 2;
  F.box(s.W + 26, .4, s.H + 26, 0x24343a, { x: cx, y: -.52, z: cz, flat: 1 }); F.box(s.W + .5, .3, s.H + .5, C.woodD, { x: cx, y: -.2, z: cz, r: .05 });
  for (const q of s.rooms) {
    const x = q.x + q.w / 2, z = q.y + q.h / 2, dark = new T.Color(FLOOR[q.type]).multiplyScalar(.82).getHex();
    F.box(q.w - .04, .1, q.h - .04, FLOOR[q.type], { x, y: -.04, z, flat: 1 });
    if (['kitchen', 'bath', 'boiler'].includes(q.type)) { for (let b = 0; b < q.h; b++) for (let a = b % 2; a < q.w; a += 2) F.box(.96, .02, .96, dark, { x: q.x + a + .5, y: .012, z: q.y + b + .5, flat: 1 }); } else for (let b = 1; b < q.h; b++) F.box(q.w - .1, .02, .035, dark, { x, y: .01, z: q.y + b, flat: 1 });
    if (['bedroom', 'nursery', 'study', 'hall', 'music'].includes(q.type)) { F.box(Math.min(3.2, q.w - 1.6), .03, Math.min(2.6, q.h - 1.6), PAPER[q.type], { x: q.fx.x, y: .02, z: q.fx.y, flat: 1 }); F.box(Math.min(2.7, q.w - 2.1), .035, Math.min(2.1, q.h - 2.1), dark, { x: q.fx.x, y: .025, z: q.fx.y, flat: 1 }); }
  }
  out.push(F.mesh(mat, { cast: false }));
  const W = new Kit(), paper = (x, y) => { const q = s.rooms[s.room(x, y)]; return q ? PAPER[q.type] : 0x5a4a44; };
  for (const w of s.walls) {
    const L = w.b - w.a, m = (w.a + w.b) / 2, h = WALL * (w.out && !w.v && w.c === s.H ? .4 : 1);
    const slab = (a, b, c, o) => { const u = o.r ? { r: o.r } : { flat: 1 }; w.v ? W.box(a, b, L + o.e, c, { x: w.c + (o.d || 0), y: o.y, z: m, ...u }) : W.box(L + o.e, b, a, c, { z: w.c + (o.d || 0), y: o.y, x: m, ...u }); };
    slab(.09, h, w.v ? paper(w.c - .5, m) : paper(m, w.c - .5), { e: .2, d: -.05, y: h / 2 });
    slab(.09, h, w.v ? paper(w.c + .5, m) : paper(m, w.c + .5), { e: .2, d: .05, y: h / 2 });
    slab(.24, .1, C.cream, { e: .24, y: h, r: .03 });
  }
  for (const D of s.doors) for (const e of [D.a, D.b]) D.v ? W.box(.36, WALL + .22, .24, C.cream, { x: D.c, y: (WALL + .22) / 2, z: e, r: .05 }) : W.box(.24, WALL + .22, .36, C.cream, { x: e, y: (WALL + .22) / 2, z: D.c, r: .05 });
  const hx = s.rooms[0].x + s.rooms[0].w / 2;
  W.box(1.3, .62, .12, C.red, { x: hx, y: .3, z: s.H + .06, r: .04 }); W.box(1.7, .16, .8, C.stone, { x: hx, y: -.05, z: s.H + .6, r: .05 });
  // everything that never moves, in with the walls
  const m4 = new T.Matrix4();
  const still = s.stuff.filter(f => ['shelf', 'plant', 'chair', 'crate', 'table'].includes(f.k)).map(f => pieceGeo(f.k).applyMatrix4(m4.makeRotationY(f.big ? 0 : yawOf(f.f)).setPosition(f.x, 0, f.y)));
  out.push(W.mesh(mat), new T.Mesh(merge(still), mat)); out[2].castShadow = out[2].receiveShadow = true;
  const M = new Kit(); for (const D of s.doors) { const m = (D.a + D.b) / 2; D.v ? M.box(.5, .03, 1.7, 0x5e6fb8, { x: D.c, y: .035, z: m, flat: 1 }) : M.box(1.7, .03, .5, 0x5e6fb8, { x: m, y: .035, z: D.c, flat: 1 }); }
  out.push(M.mesh(toy({ glow: .5 }), { cast: false, recv: false })); // door mats glow a little, so a way out can always be found
  return out;
}
function merge(list) {
  const g = new T.BufferGeometry(), ix = []; let base = 0; const A = { position: 3, normal: 3, color: 3, aTint: 1 }, buf = Object.fromEntries(Object.keys(A).map(k => [k, []]));
  for (const q of list) { for (const k in A) for (const v of q.attributes[k].array) buf[k].push(v); for (const i of q.index.array) ix.push(base + i); base += q.attributes.position.count; q.dispose(); }
  for (const k in A) g.setAttribute(k, new T.Float32BufferAttribute(buf[k], A[k])); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

// ---------- toys: the porch, and the mastery ladder ----------
const slipper = (k, x) => { k.box(.34, .16, .8, 0xe88fa6, { x, y: -.1, r: .07 }); k.box(.36, .26, .4, 0xf0b6c4, { x, y: .02, z: .18, r: .1 }); k.ball(.1, C.white, { x, y: .19, z: .26, seg: 8, rows: 6 }); };
Object.assign(TOYS, {
  flare: k => { k.cyl(.13, .13, .8, C.red, { rz: .7, y: -.1 }); k.cyl(.14, .14, .12, C.cream, { rz: .7, x: .2, y: -.27 }); k.ball(.24, 0xffe27a, { x: -.32, y: .3 }); each(6, i => k.cone(.08, .3, 0xffa63d, { x: -.32 + Math.cos(i * 1.05) * .32, y: .3 + Math.sin(i * 1.05) * .32, rz: i * 1.05 - 1.57, seg: 5 })); },
  radio: k => { k.box(1.05, .7, .36, C.teal, { r: .1 }); k.cyl(.24, .24, .06, C.cream, { x: -.24, z: .19, rx: 1.571 }); k.cyl(.17, .17, .08, C.dark, { x: -.24, z: .19, rx: 1.571 }); k.box(.34, .14, .05, 0xffe27a, { x: .26, y: .14, z: .19, flat: 1 }); for (const x of [.16, .36]) k.cyl(.06, .06, .08, C.brass, { x, y: -.13, z: .2, rx: 1.571, seg: 9 }); k.cyl(.02, .02, .6, C.stone, { x: .38, y: .6, rz: -.4, seg: 6 }); k.tor(.13, .03, C.brass, { x: .62, y: -.05, ry: 1.57, seg: 12 }); },
  camera: k => { k.box(1, .66, .34, C.dark, { r: .08 }); k.box(1.02, .2, .36, C.stone, { y: .16, r: .04 }); k.cyl(.24, .26, .24, C.stoneD, { z: .26, y: -.06, rx: 1.571 }); k.cyl(.16, .16, .26, 0x7fd6e8, { z: .27, y: -.06, rx: 1.571 }); k.cyl(.22, .15, .16, C.white, { x: .3, y: .5, z: .08, rx: .5 }); k.ball(.13, 0xffe27a, { x: .3, y: .55, z: .14, seg: 8, rows: 6 }); },
  wedge: k => { k.box(1.1, .34, .5, C.gold, { y: -.12, rz: .3, r: .04 }); k.box(1.2, .1, .56, C.woodD, { y: -.44, r: .03 }); k.box(.16, .8, .5, C.wood, { x: .5, y: .1, r: .04 }); },
  night: k => { k.box(.42, .46, .16, C.white, { y: -.36, r: .05 }); k.ball(.4, 0xffe9a0, { y: .16 }); for (const s of [-1, 1]) k.ball(.16, 0xffe9a0, { x: s * .3, y: .5, seg: 8, rows: 6 }); k.ball(.045, C.ink, { x: .13, y: .2, z: .37, seg: 6 }); k.ball(.045, C.ink, { x: -.13, y: .2, z: .37, seg: 6 }); },
  pockets: k => { k.box(.9, .9, .2, C.teal, { r: .1 }); k.box(.62, .5, .14, C.tealD, { y: -.12, z: .12, r: .06 }); k.box(.62, .08, .16, C.cream, { y: .14, z: .13, r: .02 }); k.cyl(.07, .07, .4, C.red, { x: .1, y: .3, z: .12, rz: .2 }); },
  slippers: k => { slipper(k, -.24); slipper(k, .24); },
  bell: k => { k.lathe([[.44, 0], [.36, .1], [.27, .42], [.12, .56], [0, .58]], C.gold, { y: -.3 }); k.ball(.1, C.goldD, { y: -.34 }); k.tor(.1, .03, C.brass, { y: .36, seg: 12 }); },
  bulbs: k => { k.ball(.38, 0xffe9a0, { y: .16 }); k.cyl(.2, .16, .28, C.stoneD, { y: -.3 }); k.cyl(.08, .08, .1, C.dark, { y: -.48 }); },
  hinges: k => { for (const s of [-1, 1]) k.box(.46, .8, .08, C.brass, { x: s * .3, r: .04 }); k.cyl(.09, .09, .96, C.goldD, { z: .04 }); for (const s of [-1, 1]) for (const y of [-.24, .24]) k.cyl(.05, .05, .1, C.dark, { x: s * .34, y, z: .03, rx: 1.571, seg: 8 }); },
  two: k => { k.cyl(.11, .11, .8, C.red, { x: -.28, rz: .3 }); k.ball(.17, 0xffe27a, { x: -.4, y: .44 }); k.box(.56, .44, .24, C.teal, { x: .28, y: -.12, r: .07 }); k.cyl(.12, .12, .06, C.cream, { x: .2, y: -.12, z: .13, rx: 1.571 }); }
});
