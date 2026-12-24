// Everything the fort is built from that no other game needs.
import * as T from 'three';
import { Kit, C } from '../core/kit.js';
import { building, prism } from './props.js';
import { TOYS } from './models.js';

const THEIRS = 0x6b2447, THEIRD = 0x3d2238, CANVAS = 0x8d4a72, PAPER = 0xfff4dc, EMBER = 0xff8a3c, STRAW = 0xe6c06a, ICE = 0xbfeaff;
const F = { flat: 1 };

// ---------- many models, one draw call ----------
const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s1 = new T.Vector3(), nm = new T.Matrix3();
// parts: { geo, x, y, z, ry, rz, s, sy, grey }. Geometry that is only used here is thrown away afterwards.
export function bake(parts) {
  let np = 0, ni = 0; for (const p of parts) { np += p.geo.attributes.position.count; ni += p.geo.index.count; }
  const P = new Float32Array(np * 3), N = new Float32Array(np * 3), K = new Float32Array(np * 3), A = new Float32Array(np), I = new Uint32Array(ni);
  let a = 0, b = 0;
  for (const p of parts) {
    const g = p.geo, s = p.s ?? 1;
    m4.compose(v.set(p.x || 0, p.y || 0, p.z || 0), q.setFromEuler(e.set(p.rx || 0, p.ry || 0, p.rz || 0)), s1.set(s, s * (p.sy ?? 1), s));
    nm.getNormalMatrix(m4);
    const gp = g.attributes.position, gn = g.attributes.normal, gc = g.attributes.color, n = gp.count;
    for (let i = 0; i < n; i++) {
      const j = (a + i) * 3; v.fromBufferAttribute(gp, i).applyMatrix4(m4);
      P[j] = v.x; P[j + 1] = v.y;
      P[j + 2] = v.z; v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize();
      N[j] = v.x; N[j + 1] = v.y;
      N[j + 2] = v.z;
      let r = gc.getX(i), gr = gc.getY(i), bl = gc.getZ(i);
      if (p.grey) {
        const l = (r * .3 + gr * .5 + bl * .2) * .8 + .06; r += (l * 1.02 - r) * p.grey;
        gr += (l * 1.06 - gr) * p.grey; bl += (l * .98 - bl) * p.grey;
      }
      K[j] = r; K[j + 1] = gr;
      K[j + 2] = bl;
    }
    for (let i = 0; i < g.index.count; i++) I[b + i] = a + g.index.getX(i); a += n; b += g.index.count;
  }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3));
  o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('color', new T.BufferAttribute(K, 3));
  o.setAttribute('aTint', new T.BufferAttribute(A, 1)); o.setIndex(new T.BufferAttribute(I, 1));
  o.computeBoundingSphere();
  return o;
}

// ---------- our buildings ----------
const TRIM = [C.wood, C.teal, C.gold];
function tower(k, l, fork) {
  const h = fork === 'longbow' ? 3.3 : fork === 'firepot' ? 1.75 : 1.7 + l * .35, t = TRIM[l - 1];
  if (fork === 'firepot') { // squat, stone, and on fire on purpose
    k.cyl(.72, .86, h, C.stoneD, { y: h / 2, seg: 9 }).cyl(.84, .84, .2, C.stone, { y: h, seg: 9 });
    for (let i = 0; i < 6; i++) k.box(.24, .3, .2, C.stone, { x: Math.cos(i * 1.047) * .74, z: Math.sin(i * 1.047) * .74, y: h + .22, ry: -i * 1.047, ...F });
    k.lathe([[.2, 0], [.44, .16], [.46, .42], [.4, .44]], C.dark, { y: h + .1, seg: 10 }).ball(.36, EMBER, { y: h + .5, sy: .5, seg: 8, rows: 5 }).cone(.2, .5, 0xffc94a, { y: h + .78, seg: 6 });
    return;
  }
  const w = fork === 'longbow' ? .42 : .5; for (const x of [-w, w]) for (const z of [-w, w]) k.box(.15, h, .15, C.woodD, { x, y: h / 2, z, ...F });
  for (const s of [1, -1]) k.box(w * 2.1, .1, .1, C.wood, { y: h * .45, z: w * s, rz: .5 * s, ...F });
  if (fork) k.box(w * 2.1, .1, .1, C.wood, { y: h * .75, z: w, rz: -.5, ...F });
  const d = w + .25;
  k.box(d * 2, .15, d * 2, C.woodL, { y: h, r: .04 });
  for (const [x, z, a, b] of [[0, d - .05, d * 2, .1], [0, .05 - d, d * 2, .1], [d - .05, 0, .1, d * 2], [.05 - d, 0, .1, d * 2]]) k.box(a, .28, b, t, { x, y: h + .2, z, ...F });
  if (fork) k.box(.06, 1, .06, C.woodD, { x: -d, y: h + .6, z: -d, ...F }).box(.05, .34, .62, C.gold, { x: -d, y: h + .92, z: -d + .32, ...F }).tor(.62, .06, C.goldD, { y: h + .45, z: d, arc: Math.PI, rx: -Math.PI / 2, seg: 10, tseg: 4 });
}
function wall(k, l, fork) { // local +z looks down the road
  if (fork === 'stone') {
    for (let i = -2; i <= 2; i++) k.box(.76, 1.25, .72, i % 2 ? C.stone : 0xaab0b0, { x: i * .74, y: .62, r: .05 });
    for (let i = -2; i <= 2; i++) k.box(.42, .36, .62, C.stone, { x: i * .74, y: 1.42, ...F });
    for (const s of [-1, 1]) k.box(.4, 1.95, .8, C.stoneD, { x: s * 1.95, y: .97, r: .06 }).box(.5, .16, .9, C.gold, { x: s * 1.95, y: 1.98, ...F });
    return;
  }
  const h = .85 + l * .22, c = l > 1 ? C.woodD : C.wood;
  for (let i = -4; i <= 4; i++) k.box(.34, h + (i % 2 ? .12 : 0), .26, c, { x: i * .385, y: h / 2, ...F }).cone(.2, .24, c, { x: i * .385, y: h + (i % 2 ? .22 : .1), seg: 4, ry: .785 });
  k.box(3.5, .14, .12, l > 1 ? C.stoneD : C.woodD, { y: h * .62, z: .18, ...F }); if (l > 1) k.box(3.5, .14, .12, C.stoneD, { y: h * .28, z: .18, ...F });
  for (const s of [-1, 1]) k.box(.24, h + .7, .24, TRIM[Math.min(2, l - 1)], { x: s * 1.78, y: (h + .7) / 2, r: .05 }); if (fork !== 'spikes') return;
  for (let i = -4; i <= 4; i++) k.cone(.1, .95, i % 2 ? C.stone : 0xd9dede, { x: i * .4, y: .55 + (i % 2) * .25, z: .55, rx: 1.15, seg: 5 });
  k.box(3.7, .16, .16, C.red, { y: .4, z: .3, ...F });
}
function barracks(k, l, fork) {
  const rf = fork === 'wild' ? 0xc2452f : fork === 'shields' ? C.tealD : [C.red, C.teal][l - 1];
  k.box(1.5, .85, 1.15, fork === 'wild' ? 0x9b6a48 : C.cream, { y: .42, r: .05 }).add(prism(1.86, .64, 1.43), rf, { y: .85 }).box(.45, .5, .06, C.dark, { y: .25, z: .59, ...F });
  if (l > 1) k.box(.8, .6, .7, C.cream, { x: -.85, y: .3, z: .55, r: .05 }).add(prism(1, .45, .87), rf, { x: -.85, y: .6, z: .55 });
  if (fork === 'shields') for (const x of [-.52, .52]) k.cyl(.27, .27, .09, C.prize, { x, y: .5, z: .62, rx: Math.PI / 2, seg: 8 }).ball(.09, C.gold, { x, y: .5, z: .68, seg: 6, rows: 4 });
  if (fork === 'wild') {
    for (const s of [-1, 1]) k.cone(.12, .7, C.cream, { x: s * .5, y: 1.55, rz: -s * .6, seg: 5 });
    k.cyl(.3, .36, .14, C.stoneD, { x: .95, y: .07, z: .7, seg: 7 }).cone(.24, .6, EMBER, { x: .95, y: .4, z: .7, seg: 6 }).cone(.13, .4, 0xffd257, { x: .95, y: .42, z: .8, seg: 5 });
  } else k.box(.08, 1.2, .08, C.woodD, { x: .8, y: .6, z: .55, ...F }).box(.05, .34, .5, C.gold, { x: .8, y: 1.05, z: .8, ...F });
}
function brazier(k, l) {
  for (let i = 0; i < 3; i++) k.cyl(.05, .07, 1.1, C.dark, { x: Math.cos(i * 2.09) * .3, z: Math.sin(i * 2.09) * .3, y: .5, rz: Math.cos(i * 2.09) * .3, rx: -Math.sin(i * 2.09) * .3, seg: 5 });
  k.lathe([[.14, 0], [.42, .12], [.52, .36], [.44, .38]], l > 1 ? C.brass : C.stoneD, { y: .85, seg: 10 }).ball(.4, EMBER, { y: 1.16, sy: .45, seg: 8, rows: 5 });
  if (l > 1) k.tor(.6, .05, C.gold, { y: .95, rx: Math.PI / 2, seg: 14, tseg: 4 });
}
export function fortBuilding(p, lv = p.lv) {
  const k = new Kit(), own = { tower, wall, barracks, brazier }[p.type]; if (!own) return building(p.type, Math.min(lv, 3)); own(k, lv, p.fork); return k.geo();
}
export const archerY = p => p.fork === 'longbow' ? 3.38 : p.type === 'watch' ? 2.75 : 1.8 + p.lv * .35;
export function ruin(p) { // the same building after twenty years of nobody
  const k = new Kit();
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + p.id; k.box(.3, .2, .24, i % 2 ? C.stone : C.woodD, { x: Math.cos(a) * .9, z: Math.sin(a) * .8, y: .1, ry: a, ...F });
  }
  k.ball(.3, 0x7d9a55, { x: .5, z: .6, y: .06, sy: .5, seg: 7, rows: 4 }).ball(.22, 0x7d9a55, { x: -.6, z: .3, y: .06, sy: .5, seg: 7, rows: 4 });
  return [{ geo: fortBuilding(p, 1), grey: .8, sy: .62, rz: p.id % 2 ? .13 : -.13, ry: (p.id % 3 - 1) * .2, y: -.05 }, { geo: k.geo(), grey: .3 }];
}
// The fence gets better every time the camp does.
export function fence(lv, gaps) {
  const k = new Kit(), R = 8.2, n = lv > 2 ? 44 : lv > 1 ? 66 : 110; for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, x = Math.cos(a) * R, y = Math.sin(a) * R;
    if (gaps.some(g => Math.hypot(x - g.x, y - g.y) < (lv > 1 ? 2.35 : 2.1))) continue;
    const o = { x, z: -y, ry: a + Math.PI / 2, ...F };
    if (lv === 1) { const h = .7 + (i * 37 % 10) * .03; k.box(.18, h, .18, C.wood, { ...o, y: h / 2 }).cone(.13, .2, C.woodL, { ...o, y: h + .08, seg: 4 }); }
    if (lv === 2) {
      k.box(.62, .86, .16, i % 2 ? C.wood : C.woodL, { ...o, y: .43 }).cone(.32, .26, C.woodD, { ...o, y: .97, seg: 4, sz: .4, ry: a + Math.PI / 2 });
      if (i % 6 === 0) k.box(.1, 1.7, .1, C.woodD, { ...o, y: .85 }).box(.5, .3, .04, i % 12 ? C.teal : C.gold, { ...o, y: 1.5, x: x * .99, z: -y * .99 });
    }
    if (lv > 2) {
      k.box(1.22, .95, .42, i % 2 ? C.stone : 0xaab0b0, { ...o, y: .47 });
      k.box(.46, .3, .44, C.stoneD, { ...o, y: 1.08 });
      if (i % 5 === 0) k.cyl(.42, .5, 1.7, C.stone, { ...o, y: .85, seg: 7 }).cone(.58, .7, C.gold, { ...o, y: 2.02, seg: 7 });
    }
  }
  return k.geo();
}

// ---------- the peddler ----------
export function cart() {
  const k = new Kit();
  k.box(2.3, .16, 1.15, C.woodL, { y: .62, r: .04 }).box(2.3, .3, .1, C.wood, { y: .5, z: .55, ...F }).box(.1, .3, 1.1, C.wood, { x: 1.12, y: .5, ...F }).box(.1, .3, 1.1, C.wood, { x: -1.12, y: .5, ...F });
  for (const s of [-1, 1]) k.cyl(.44, .44, .1, C.woodD, { x: s * .72, y: .44, z: .66, rx: Math.PI / 2, seg: 12 }).cyl(.14, .14, .14, C.gold, { x: s * .72, y: .44, z: .69, rx: Math.PI / 2, seg: 8 });
  for (const x of [-1.05, 1.05]) k.box(.09, 1.9, .09, C.woodD, { x, y: 1.5, z: -.48, ...F }); // awning at the back only, so the goods can be seen from above
  for (let i = 0; i < 6; i++) k.box(.42, .07, .85, i % 2 ? C.cream : 0xb277d6, { x: -1.05 + i * .42, y: 2.4, z: -.62, rx: .35, ...F });
  const x = 1.75, z = -.1;
  k.lathe([[0, 0], [.3, .02], [.33, .1], [.22, .5], [.14, .62], [0, .64]], 0x7a55a5, { x, z, seg: 12 }).ball(.27, 0xf0cfa0, { x, y: .84, z, seg: 12, rows: 9 });
  for (const s of [-1, 1]) k.ball(.036, C.ink, { x: x + s * .09, y: .86, z: z + .245, seg: 6, rows: 4 });
  k.cyl(.46, .46, .05, C.woodD, { x, y: 1.03, z, seg: 14 }).cone(.27, .5, C.woodD, { x, y: 1.28, z, seg: 10, rz: .16 }).box(.2, .05, .04, C.ink, { x, y: .72, z: z + .25, ...F }).ball(.12, C.gold, { x: x - .1, y: 2, z: -.4, seg: 7, rows: 5 });
  return k.geo();
}
export function stock(ids) { return bake(ids.map((id, i) => { const k = new Kit(); (TOYS[id] || TOYS.coins)(k); return { geo: k.geo(), x: (i - 1) * .74, y: 1.18, z: .16, s: .62, rx: -.35 }; })); }
export const chestGeo = () => new Kit().box(1, .5, .7, C.wood, { y: .26, r: .06 }).cyl(.36, .36, 1, C.woodD, { y: .52, rz: Math.PI / 2, seg: 10 }).box(1.06, .1, .74, C.gold, { y: .5, ...F }).box(.24, .3, .1, C.gold, { y: .42, z: .37, r: .04 }).geo();

// ---------- the other side ----------
export function watchtower(ours) {
  const k = new Kit(), h = 2.6;
  for (const x of [-.5, .5]) for (const z of [-.5, .5]) k.box(.17, h, .17, ours ? C.woodD : THEIRD, { x, y: h / 2, z, ...F });
  k.box(1.2, .1, .1, C.wood, { y: 1.1, z: .5, rz: .55, ...F }).box(1.2, .1, .1, C.wood, { y: 1.1, z: -.5, rz: -.55, ...F });
  k.box(1.6, .16, 1.6, C.woodL, { y: h, r: .04 });
  for (const s of [-1, 1]) k.box(1.6, .3, .1, ours ? C.teal : THEIRS, { y: h + .22, z: s * .76, ...F }).box(.1, .3, 1.6, ours ? C.teal : THEIRS, { x: s * .76, y: h + .22, ...F });
  k.box(.07, 1.9, .07, C.woodD, { x: -.68, y: h + .9, z: -.68, ...F }).box(.06, .5, .85, ours ? C.gold : 0xc2335d, { x: -.68, y: h + 1.55, z: -.24, ...F });
  if (!ours) k.cone(1.05, .8, THEIRS, { y: h + 1.45, seg: 4, ry: .785 });
  return k.geo();
}
export function palisade(c, R, gx, gz) { // round their camp, with a gap where the road comes in
  const k = new Kit(), n = 46;
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R;
    if (Math.hypot(x - gx, z - gz) < 1.9) continue;
    k.box(.72, 1.25 + (i % 3) * .12, .3, i % 2 ? THEIRD : 0x523049, { x, z, y: .6, ry: -a + Math.PI / 2, ...F }).cone(.3, .5, 0x7a4a68, { x, z, y: 1.45 + (i % 3) * .12, seg: 4 });
  }
  return k.geo();
}
export const theirGate = () => { const k = new Kit(); for (const s of [-1, 1]) { k.box(1.35, 1.7, .26, 0x5a3350, { x: s * .7, y: .85, r: .04 }).box(1.3, .16, .1, C.stoneD, { x: s * .7, y: 1.25, z: .17, ...F }).box(1.3, .16, .1, C.stoneD, { x: s * .7, y: .45, z: .17, ...F }).box(.44, 2.5, .5, THEIRD, { x: s * 1.6, y: 1.25, r: .05 }).cone(.36, .7, THEIRS, { x: s * 1.6, y: 2.8, seg: 5 }); } k.ball(.26, C.cream, { y: 1.1, z: .2, seg: 8, rows: 6 }).ball(.07, C.ink, { x: .09, y: 1.12, z: .42, seg: 5, rows: 4 }).ball(.07, C.ink, { x: -.09, y: 1.12, z: .42, seg: 5, rows: 4 }); return k.geo(); };
export const tent = () => new Kit().cone(1.35, 1.9, CANVAS, { y: .95, seg: 7 }).cone(.5, .9, C.ink, { y: .45, z: .82, seg: 3 }).box(.06, .7, .06, C.woodD, { y: 2.1, ...F }).box(.04, .24, .42, 0xc2335d, { y: 2.3, z: .2, ...F }).geo();
export function drumHouse(open) {
  const k = new Kit().cyl(1.9, 2.15, .35, C.stoneD, { y: .17, seg: 12 });
  if (!open) {
    k.box(2.3, 1.45, 2, 0x6b4a5c, { y: 1.05, r: .08 }).cone(2.1, 1.5, THEIRS, { y: 2.5, seg: 4, ry: .785 }).box(.75, .95, .1, C.ink, { y: .8, z: 1.01, ...F }).box(1.2, .14, .14, C.wood, { y: .95, z: 1.08, rz: .5, ...F }).box(1.2, .14, .14, C.wood, { y: .95, z: 1.08, rz: -.5, ...F });
    return k.geo();
  }
  k.cyl(1.35, 1.2, 1.3, 0xb0344f, { y: 1.05, seg: 16 }).cyl(1.36, 1.36, .1, PAPER, { y: 1.74, seg: 16 }).tor(1.36, .1, C.gold, { y: 1.66, rx: Math.PI / 2, seg: 18, tseg: 5 }).tor(1.24, .08, C.gold, { y: .45, rx: Math.PI / 2, seg: 18, tseg: 5 });
  for (let i = 0; i < 8; i++) k.box(.07, 1.2, .07, C.cream, { x: Math.cos(i * .785) * 1.33, z: Math.sin(i * .785) * 1.33, y: 1.05, rz: i % 2 ? .2 : -.2, ...F });
  for (const s of [-1, 1]) k.box(.14, 2.4, .14, C.woodD, { x: s * 1.75, y: 1.2, z: -1, ...F }); return k.geo();
}
export const roller = () => { const k = new Kit().box(1.9, 2.9, 1.7, 0x7d4e3c, { y: 1.85, r: .06 }).box(2, .2, 1.8, THEIRD, { y: 1.3, ...F }).box(2, .2, 1.8, THEIRD, { y: 2.4, ...F }).box(1.5, 1.3, .12, C.woodL, { y: 2.65, z: .95, rx: -.25, ...F }).box(.9, .7, .1, 0xc2335d, { y: 1.85, z: .9, ...F }); for (const s of [-1, 1]) for (const z of [-.6, .6]) k.cyl(.44, .44, .22, C.ink, { x: s * 1.02, y: .44, z, rz: Math.PI / 2, seg: 10 }).cyl(.16, .16, .26, C.stone, { x: s * 1.02, y: .44, z, rz: Math.PI / 2, seg: 6 }); for (const s of [-1, 1]) k.cone(.2, .5, THEIRD, { x: s * .8, y: 3.55, z: .7, seg: 4 }).cone(.2, .5, THEIRD, { x: s * .8, y: 3.55, z: -.7, seg: 4 }); return k.geo(); };
export const ramGeo = () => { const k = new Kit().cyl(.32, .32, 2.2, C.woodD, { y: .75, rx: Math.PI / 2, seg: 9 }).cyl(.4, .34, .5, C.brass, { y: .75, z: 1.2, rx: Math.PI / 2, seg: 9 }).box(.9, .14, 1.7, C.woodL, { y: .42, ...F }); for (const s of [-1, 1]) for (const z of [-.6, .6]) k.cyl(.26, .26, .12, C.wood, { x: s * .52, y: .26, z, rz: Math.PI / 2, seg: 9 }); return k.geo(); };

// ---------- what bosses do to your things ----------
// A popup, in the original sense. Leans back so it reads from above.
export const popupGeo = () => { const k = new Kit(), t = { rx: -.62 }, at = (y, z = 0) => ({ y: 1.55 + y * .814 + z * .58, z: .35 - y * .58 + z * .814, ...t, ...F }); k.box(2.3, 1.75, .12, C.white, at(0)).box(2.3, .36, .14, 0x3f7fd0, at(.72, .02)).box(1.3, .3, .1, 0x2f9e6b, at(-.55, .07)).box(1.7, .13, .06, 0xb9aea2, at(.3, .07)).box(1.3, .13, .06, 0xb9aea2, at(.06, .07)); for (const s of [-1, 1]) { const o = at(.72, .12); k.box(.36, .09, .06, C.white, { ...o, x: .9, rz: s * .785 }); } return k.geo(); };
export const iceGeo = () => new Kit().box(1.9, 2.3, 1.9, ICE, { y: 1.15, r: .25 }).cone(.35, 1, 0xe9fbff, { x: .8, y: .5, z: .9, seg: 5 }).cone(.3, .8, 0xe9fbff, { x: -.9, y: .4, z: .8, seg: 5 }).geo();
export const scarecrow = () => new Kit().box(.12, 1.9, .12, C.woodD, { y: .95, ...F }).box(1.7, .11, .11, C.woodD, { y: 1.15, ...F }).lathe([[.42, 0], [.3, .4], [.17, .72], [0, .74]], 0x4f7fa8, { y: .5, seg: 9 }).ball(.32, 0xf0913c, { y: 1.55, seg: 10, rows: 7, sy: .85 }).ball(.05, C.ink, { x: .11, y: 1.6, z: .29, seg: 5, rows: 4 }).ball(.05, C.ink, { x: -.11, y: 1.6, z: .29, seg: 5, rows: 4 }).cyl(.44, .44, .05, STRAW, { y: 1.8, seg: 12 }).cone(.24, .4, STRAW, { y: 2, seg: 9 }).cone(.16, .3, STRAW, { x: .85, y: 1.12, rz: 1.57, seg: 5 }).cone(.16, .3, STRAW, { x: -.85, y: 1.12, rz: -1.57, seg: 5 }).geo();
export const saleGeo = () => { const k = new Kit(); for (let i = 0; i < 6; i++) k.box(1.15, 1.15, .1, C.red, { rx: -Math.PI / 2, ry: 0, rz: i * .262, y: i * .004, ...F }); return k.geo(); };

// ---------- goods as toys, for the cards and for the cart ----------
const arrow = (k, col, o = {}) => k.box(.09, 1.1, .09, C.woodL, { ...F, ...o }).cone(.17, .32, col, { ...o, y: (o.y || 0) + .62 * Math.cos(o.rz || 0), x: (o.x || 0) - .62 * Math.sin(o.rz || 0), seg: 5 });
Object.assign(TOYS, {
  ricochet: k => { arrow(k, C.stoneD, { x: -.25, rz: .5 }); arrow(k, C.teal, { x: .25, rz: -.5 }); k.cyl(.14, .14, .1, C.gold, { y: -.55, rx: 1.57, seg: 8 }); },
  fire: k => { arrow(k, C.red, { y: -.1 }); k.ball(.3, EMBER, { y: .45, sy: 1.3, seg: 9, rows: 7 }).cone(.24, .5, 0xffd257, { y: .85, seg: 7 }); },
  coinshot: k => { for (let i = 0; i < 3; i++) arrow(k, C.goldD, { x: (i - 1) * .3, rz: (1 - i) * .3 }); k.cyl(.36, .36, .12, C.gold, { y: -.25, z: .16, rx: 1.57, seg: 14 }).cyl(.22, .22, .15, C.goldD, { y: -.25, z: .17, rx: 1.57, seg: 12 }); },
  loudhorn: k => k.lathe([[.08, 0], [.12, .5], [.24, .85], [.52, 1.1]], C.brass, { y: -.5, rz: .55, seg: 14 }).tor(.5, .06, C.goldD, { x: -.55, y: .42, rz: .55, rx: 1.57, seg: 14, tseg: 5 }),
  pockets: k => k.box(.85, .8, .5, 0xb0683c, { r: .16 }).box(.9, .28, .56, C.wood, { y: .3, r: .1 }).box(.4, .34, .12, C.woodD, { y: -.12, z: .28, r: .05 }).cyl(.2, .2, .08, C.gold, { x: .15, y: .5, z: .1 }).cyl(.2, .2, .08, C.gold, { x: -.12, y: .56 }),
  ironcrew: k => k.lathe([[.5, 0], [.48, .2], [.3, .42], [0, .48]], C.stone, { seg: 12 }).cyl(.56, .56, .08, C.stoneD, { seg: 12 }).box(.12, .3, .5, C.red, { y: .5, r: .04 }).cyl(.4, .4, .12, C.teal, { y: -.35, z: .2, rx: 1.4, seg: 8 }),
  repair: k => k.box(.12, 1.1, .12, C.woodL, { rz: .5, ...F }).box(.55, .26, .26, C.stoneD, { x: -.27, y: .5, rz: .5, r: .05 }).box(.12, .9, .06, C.wood, { x: .3, y: -.05, rz: -.4, ...F }),
  bounty: k => k.box(.85, 1.1, .06, PAPER, { r: .02 }).ball(.22, 0x8a3463, { y: .12, z: .06, seg: 10, rows: 8 }).box(.6, .1, .05, C.red, { y: .42, z: .03, ...F }).cyl(.16, .16, .06, C.gold, { x: 0, y: -.33, z: .06, rx: 1.57, seg: 10 }),
  sprint: k => { for (const x of [-.22, .26]) k.box(.26, .5, .3, C.red, { x, y: .15, r: .08 }).box(.28, .24, .56, C.red, { x, y: -.15, z: .13, r: .08 }).box(.3, .08, .6, C.cream, { x, y: -.3, z: .13, ...F }); for (let i = 0; i < 3; i++) k.box(.06, .06, .4, C.cream, { x: -.5, y: .2 - i * .2, z: -.2, ...F }); },
  thorns: k => { k.tor(.42, .1, 0x5d8a55, { seg: 16, tseg: 6 }); for (let i = 0; i < 9; i++) k.cone(.08, .34, 0x86b84f, { x: Math.cos(i * .698) * .58, y: Math.sin(i * .698) * .58, rz: i * .698 - 1.57, seg: 5 }); },
  secondbow: k => { for (const x of [-.26, .3]) k.tor(.5, .06, x < 0 ? C.woodD : C.teal, { x, arc: Math.PI, rz: -Math.PI / 2, seg: 12, tseg: 5 }).box(.03, 1, .03, C.cream, { x, ...F }); k.box(.9, .06, .06, C.woodL, F); },
  tar: k => k.cyl(.42, .5, .75, C.woodD, { y: -.05, seg: 12 }).tor(.47, .05, C.stoneD, { y: .12, rx: 1.57, seg: 14, tseg: 4 }).cyl(.36, .36, .06, C.ink, { y: .34, seg: 12 }).ball(.2, C.ink, { x: .38, y: -.32, z: .3, sy: .4, seg: 8, rows: 5 }).ball(.14, C.ink, { x: .3, y: .1, z: .33, sy: 1.6, seg: 7, rows: 5 }),
  interest: k => { for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) k.cyl(.17, .17, .1, C.gold, { x: -.45 + i * .3, y: -.4 + j * .13, seg: 10 }); k.box(1, .08, .08, C.teal, { x: 0, y: .32, z: .1, rz: .4, ...F }).cone(.14, .26, C.teal, { x: .5, y: .54, z: .1, rz: -1.17, seg: 4 }); },
  volley: k => { for (let i = 0; i < 5; i++) arrow(k, i % 2 ? C.teal : C.stoneD, { x: (i - 2) * .2, y: (i % 2) * .12, rz: (2 - i) * .12 }); },
  lucky: k => k.box(1, .5, .7, 0x2f9e6b, { y: -.12, r: .06 }).cyl(.36, .36, 1, 0x257d55, { y: .14, rz: 1.57, seg: 10 }).box(1.06, .1, .74, C.gold, { y: .12, ...F }).ball(.12, C.gold, { x: 0, y: .05, z: .4, seg: 8, rows: 6 }).cone(.12, .3, C.gold, { y: .66, seg: 4 }).cone(.12, .3, C.gold, { y: .66, rz: 1.57, seg: 4 }),
  scarecrow: k => k.box(.1, 1.2, .1, C.woodD, { y: -.1, ...F }).box(1, .09, .09, C.woodD, { y: .05, ...F }).box(.5, .5, .24, 0x4f7fa8, { y: -.08, r: .08 }).ball(.27, 0xf0913c, { y: .42, seg: 9, rows: 7 }).ball(.045, C.ink, { x: .1, y: .46, z: .24, seg: 5, rows: 4 }).ball(.045, C.ink, { x: -.1, y: .46, z: .24, seg: 5, rows: 4 }).cone(.36, .4, STRAW, { y: .74, seg: 9 }),
  sack: k => k.lathe([[0, 0], [.45, .04], [.5, .3], [.25, .62], [.16, .7], [.24, .84]], 0xb98a5c, { y: -.45, seg: 12 }).tor(.18, .04, C.red, { y: .23, rx: 1.57, seg: 10, tseg: 4 }).cyl(.2, .2, .07, C.gold, { y: -.1, z: .46, rx: 1.4, seg: 10 }),
  whet: k => k.box(1, .32, .42, C.stone, { y: -.2, r: .06 }).box(.9, .06, .3, C.stoneD, { y: -.02, ...F }).cone(.16, .8, 0xd9dede, { y: .25, rz: 1.2, seg: 4 }),
  log: k => k.cyl(.2, .2, 1, C.woodD, { x: -.15, y: -.25, rx: 1.57, rz: .3, seg: 8 }).cyl(.2, .2, 1, C.wood, { x: .2, y: -.25, rx: 1.57, rz: -.3, seg: 8 }).cone(.34, .8, EMBER, { y: .25, seg: 7 }).cone(.2, .5, 0xffd257, { y: .2, z: .14, seg: 6 }),
  head: k => { TOYS.lucky(k); },
});
