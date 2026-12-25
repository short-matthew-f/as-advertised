// Everything in the Pour that is built rather than drawn: the cabinet, the pieces, the cup, his gun, the barrel.
import { T, Kit, C, toy } from './base.js';
import { TOYS } from './models.js';
import { HALF, TRAY, TOP } from '../sim/pour_data.js';

export const LIP = 12.95; // field height of the shelf's front edge
const GOOD = 0x2fbf8a, GOODD = 0x1c8f68, HOTC = 0xff8a3c;
export const tone = n => n >= 5 ? 0xff9a2e : n >= 3 ? 0xffc23d : 0x46d39a; // the better the gate, the warmer
export const toneD = n => n >= 5 ? 0xb85a10 : n >= 3 ? 0xb87a10 : GOODD;

// A horseshoe, open end down.
const magnet = (k, s) => { for (let i = 0; i < 7; i++) { const a = Math.PI * i / 6; k.box(.36 * s, .42 * s, .5 * s, C.red, { x: Math.cos(a) * .62 * s, y: .15 * s + Math.sin(a) * .62 * s, rz: a, r: .05 }); } for (const e of [-1, 1]) { k.box(.36 * s, .4 * s, .5 * s, C.red, { x: e * .62 * s, y: -.12 * s, r: .05 }); k.box(.38 * s, .3 * s, .52 * s, C.white, { x: e * .62 * s, y: -.44 * s, r: .05 }); } };

// ---------- the pieces as toys, for the cards ----------
const gateToy = (k, n) => {
  for (const s of [-1, 1]) k.box(.2, .8, .3, toneD(n), { x: s * .62, r: .06 });
  k.box(1.1, .5, .1, tone(n), { r: .03 });
  for (let i = 0; i < n; i++) k.ball(.13, C.white, { x: (i - (n - 1) / 2) * .34, y: -.5, z: .1, seg: 10, rows: 8 });
  k.ball(.13, C.white, { y: .5, z: .1, seg: 10, rows: 8 });
};
Object.assign(TOYS, {
  pr_x2: k => gateToy(k, 2), pr_x3: k => gateToy(k, 3), pr_x5: k => { for (const s of [-1, 1]) k.box(.2, .8, .3, toneD(5), { x: s * .4, r: .06 }); k.box(.66, .5, .1, tone(5), { r: .03 }); for (let i = 0; i < 5; i++) k.ball(.12, C.white, { x: (i - 2) * .27, y: -.5 - (i % 2) * .16, z: .1, seg: 9, rows: 7 }); k.ball(.13, C.white, { y: .5, z: .1, seg: 10, rows: 8 }); },
  pr_planks: k => { for (let i = 0; i < 4; i++) { k.box(.26, .95 - (i % 2) * .1, .14, C.woodL, { x: (i - 1.5) * .31, y: -.05, r: .04 }); } for (const y of [-.28, .2]) k.box(1.3, .12, .1, C.gold, { y, z: .1, r: .03 }); k.box(.12, .5, .12, C.woodD, { x: .5, y: .45, z: .3, rz: -.6, r: .03 }); k.box(.34, .18, .18, C.stone, { x: .64, y: .66, z: .3, rz: -.6, r: .04 }); },
  pr_pull: k => { magnet(k, .5); for (const [x, y] of [[-.62, -.3], [.66, -.22], [0, -.62]]) k.ball(.13, C.white, { x, y, z: .12, seg: 10, rows: 8 }); },
  pr_tramp: k => {
    k.box(1.2, .1, .5, C.teal, { y: -.2, rz: -.16, r: .04 }); k.box(1.3, .07, .6, C.cream, { y: -.27, rz: -.16, r: .03 });
    for (const s of [-1, 1]) k.box(.1, .42, .4, C.brass, { x: s * .5, y: -.46 - s * .07, r: .03 });
    k.ball(.16, C.white, { x: .2, y: .42, seg: 12, rows: 9 }); k.cone(.13, .26, C.gold, { x: .1, y: .1, rz: -.2, seg: 8 });
  },
  pr_split: k => {
    for (const s of [-1, 1]) { k.box(.72, .14, .4, GOOD, { x: s * .3, y: 0, rz: -s * .75, r: .04 }); k.ball(.14, C.white, { x: s * .6, y: -.36, z: .1, seg: 10, rows: 8 }); }
    k.ball(.14, C.white, { y: .5, seg: 10, rows: 8 });
  },
  pr_funnel: k => {
    k.lathe([[.6, .5], [.56, .42], [.17, -.1], [.16, -.4]], C.brass, { seg: 18 }); k.lathe([[.16, -.4], [.12, -.1], [.52, .44], [.6, .5]], C.goldD, { seg: 18 });
    k.ball(.22, C.gold, { y: -.55, seg: 12, rows: 9 }); for (const x of [-.25, .05, .28]) k.ball(.13, C.white, { x, y: .5, z: x * .3, seg: 10, rows: 8 });
  },
  pr_hot: k => {
    k.box(1.1, .62, .6, C.stone, { r: .14 }); k.box(.8, .1, .16, HOTC, { y: .3, z: .1, r: .02 }); k.box(.8, .1, .16, HOTC, { y: .3, z: -.12, r: .02 });
    k.box(.1, .2, .1, C.red, { x: .6, y: .05, r: .03 }); k.ball(.16, HOTC, { x: -.1, y: .54, z: .1, seg: 10, rows: 8 }); k.cone(.09, .2, 0xffd45a, { x: -.1, y: .74, z: .1, seg: 7 });
  },
  pr_cup: k => { k.lathe([[0, -.5], [.32, -.5], [.52, .45], [.46, .45], [.3, -.42]], C.cream, { seg: 18 }); k.lathe([[.4, -.1], [.45, .12]], C.gold, { seg: 18 }); for (let i = 0; i < 6; i++) k.ball(.15, C.white, { x: Math.cos(i * 1.05) * .26, z: Math.sin(i * 1.05) * .26, y: .46, seg: 10, rows: 8 }); k.ball(.15, C.white, { y: .6, seg: 10, rows: 8 }); },
});

// ---------- the cabinet: a leaning board with the shelf on top of it. Local y is the height on the field ----------
const BLUE = 0x3f8fd0, BLUED = 0x2a679c;
export function cabinet(board, wood, woodD, rule = {}) {
  const k = new Kit(), w = HALF * 2, mid = (LIP - 1.6) / 2;
  k.box(w + .3, LIP + 1.4, .4, board, { y: mid + .1, z: -.72, r: .1 });
  // faint stripes, so that falling reads as falling
  const c = new T.Color(board).multiplyScalar(1.22).getHex();
  for (let i = 0; i < 9; i++) k.box(.5, LIP - .4, .03, c, { x: -4 + i, y: LIP / 2 - .2, z: -.52, flat: 1 });
  for (const s of [-1, 1]) k.box(.34, LIP + 1.5, 1.5, wood, { x: s * (HALF + .17), y: mid, z: -.1, r: .1 });
  // what goes down here is gone: two chutes with teeth
  for (const s of [-1, 1]) {
    const x = s * (TRAY + (HALF - TRAY) / 2 + .02), cw = HALF - TRAY - .1;
    k.box(cw, 1.7, 1.2, 0x5b2044, { x, y: -.85, z: 0, r: .12 }); k.box(cw - .22, .1, .8, 0x1d0a17, { x, y: .02, z: .04, r: .03 });
    for (let i = 0; i < 4; i++) k.cone(.15, .42, C.cream, { x: x + (i - 1.5) * (cw - .3) / 4, y: .2, z: .52, seg: 5 });
    for (const e of [-1, 1]) k.ball(.13, C.white, { x: x + e * .3, y: -.5, z: .6, seg: 9, rows: 7 }), k.ball(.07, C.ink, { x: x + e * .28, y: -.5, z: .72, seg: 7, rows: 5 });
  }
  // the tray
  if (rule.halves) { k.box(TRAY, 1.35, .24, C.gold, { x: -TRAY / 2, y: -.45, z: .82, r: .1 }); k.box(TRAY, 1.35, .24, BLUE, { x: TRAY / 2, y: -.45, z: .82, r: .1 }); k.box(.24, 1.9, 1.3, C.cream, { y: .1, z: .1, r: .08 }); k.cyl(.12, .12, 1.1, C.cream, { y: 1.06, z: .1, rx: Math.PI / 2, seg: 12 }); }
  else k.box(TRAY * 2, 1.35, .24, C.gold, { y: -.45, z: .82, r: .1 }); k.box(TRAY * 2 - .1, .2, 1.4, C.woodD, { y: -.95, z: .1, r: .05 }); k.box(TRAY * 2 - .1, 1.3, .1, 0x8a5a1e, { y: -.35, z: -.46, flat: 1 });
  k.box(TRAY * 2 + .1, .3, .3, C.goldD, { y: .2, z: .84, r: .06 }); k.box(TRAY * 2 - .3, .17, .06, 0x3d2408, { y: .2, z: 1, flat: 1 }); // the groove that fills up towards the star
  for (const s of [-1, 1]) { k.box(.22, 2, 1.3, C.goldD, { x: s * TRAY, y: -.1, z: .1, r: .08 }); k.cyl(.13, .13, 1.1, C.gold, { x: s * TRAY, y: .98, z: .1, rx: Math.PI / 2, seg: 12 }); }
  if (rule.belt) { const y = 2.86; k.box(w - .1, .3, 1.1, 0x2b3a44, { y, z: -.05, r: .1 }); for (const s of [-1, 1]) k.cyl(.27, .27, 1.16, C.brass, { x: s * (HALF - .2), y, z: -.05, rx: Math.PI / 2, seg: 14 }); }
  // the rail the cup hangs from
  k.cyl(.11, .11, w + .2, C.brass, { y: LIP - .35, z: .5, rz: Math.PI / 2, seg: 10 }); k.box(w + 1.5, .62, .7, woodD, { y: LIP - .1, z: -.1, r: .1 });
  return k.geo();
}
// the lawn on top: a path they walk on, and enough garden behind it to stand in front of
export function shelf(R) {
  const k = new Kit(); k.box(26, .7, 11, R.landD, { y: -.38, z: -5.3, r: .12 }); k.box(26, .1, 10.6, R.land, { y: -.02, z: -5.3, flat: 1 });
  k.box(26, .06, 3.5, 0xe6c88e, { y: .03, z: -1.75, flat: 1 });
  for (let i = 0; i < 26; i++) k.box(.5, .05, .24, 0xd2ae70, { x: -12 + i * .97, y: .045, z: -.5 - (i * 1.37 % 2.6), ry: i, flat: 1 });
  return k.geo();
}

// Everything that never moves becomes one model: one draw call instead of a dozen.
export function solid(list) { // [geometry, matrix]
  const k = new Kit(), v = new T.Vector3(), N = new T.Matrix3(); for (const [g, m] of list) {
    const at = k.p.length / 3, P = g.attributes.position, Q = g.attributes.normal, c = g.attributes.color.array, t = g.attributes.aTint.array; N.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); k.p.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); k.n.push(v.x, v.y, v.z); }
    for (const q of c) k.c.push(q); for (const q of t) k.t.push(q); for (const q of g.index.array) k.ix.push(q + at); g.dispose();
  } return k.geo();
}
// Only the side that looks at the camera: for things nobody ever sees the back of.
export function faceOnly(g) { const I = g.index.array, N = g.attributes.normal, out = []; for (let i = 0; i < I.length; i += 3) if (N.getZ(I[i]) + N.getZ(I[i + 1]) + N.getZ(I[i + 2]) > 1.5) out.push(I[i], I[i + 1], I[i + 2]); g.setIndex(out); return g; }
// ---------- pieces on the board ----------
const post = (k, x, col, h = .82) => k.box(.2, h, .62, col, { x, r: .06 });
export function gateGeo(w, n, rail) {
  const k = new Kit(); for (const s of [-1, 1]) { post(k, s * w / 2, toneD(n)); k.ball(.13, tone(n), { x: s * w / 2, y: .44, z: .05, seg: 8, rows: 6 }); }
  if (rail) { for (const s of [-1, 1]) k.cyl(.17, .17, .16, C.brass, { x: s * (w / 2 - .32), y: -.46, z: -.32, rx: Math.PI / 2, seg: 10 }); } else k.box(w - .18, .62, .05, 0x15323c, { z: -.3, flat: 1 }); // the empty tank behind the pane
  return k.geo();
}
export const paneGeo = w => new Kit().box(w - .18, .6, .08, C.white, { r: .03, tint: 1 }).geo(); // what is left in it: tinted by what it is worth
export const lidGeo = () => new Kit().box(1.5, .16, .9, C.plum, { r: .05 }).box(1.3, .06, .7, 0xffc23d, { y: .09, flat: 1 }).geo(); // a mouth that has had enough
export const railGeo = r => { const k = new Kit(), w = r.far * 2 + r.w; k.cyl(.07, .07, w, C.brass, { rz: Math.PI / 2, y: -.46, z: -.36, seg: 8 }); for (const s of [-1, 1]) k.ball(.17, C.goldD, { x: s * w / 2, y: -.46, z: -.36, seg: 9, rows: 7 }); return k.geo(); };
export function trampGeo(w) {
  const k = new Kit(); k.box(w, .12, .9, C.teal, { r: .05 }); for (let i = 0; i < 3; i++) k.box(.22, .13, .92, C.cream, { x: (i - 1) * w * .3, y: .005, flat: 1 });
  for (const s of [-1, 1]) k.box(.16, .2, 1, C.brass, { x: s * w / 2, r: .06 }); return k.geo();
}
export function domeGeo(w) {
  const k = new Kit(); for (const s of [-1, 1]) { k.box(w / 2 + .05, .12, .9, C.teal, { x: s * w / 4, y: -.02, rz: -s * .13, r: .05 }); k.box(.22, .13, .92, C.cream, { x: s * w * .24, y: -.02, rz: -s * .13, flat: 1 }); k.box(.16, .2, 1, C.brass, { x: s * w / 2, y: -.16, r: .06 }); }
  k.ball(.13, C.gold, { y: .1, z: .42, seg: 8, rows: 6 }); return k.geo();
}
export const coilGeo = () => { const k = new Kit(); for (let i = 0; i < 4; i++) k.tor(.2 - i * .012, .035, C.brass, { y: -.12 - i * .13, rx: Math.PI / 2, seg: 10, tseg: 4 }); k.cyl(.26, .3, .1, C.woodD, { y: -.62, seg: 10 }); return k.geo(); };
export function splitGeo(w) {
  const k = new Kit(); for (const s of [-1, 1]) { k.box(w * .5, .18, .62, 0x46d39a, { x: s * w * .24, y: -.06, rz: -s * .62, r: .05 }); k.cone(.2, .36, GOOD, { x: s * (w / 2 + .12), y: -.52, z: .1, rz: s * -2.2, seg: 7 }); }
  k.cyl(.14, .14, .7, C.brass, { y: .28, rx: Math.PI / 2, seg: 10 }); return k.geo();
}
export function funnelGeo(w) {
  const k = new Kit(), len = Math.hypot(w / 2 - .46, 1.35), a = Math.atan2(1.35, w / 2 - .46);
  for (const s of [-1, 1]) { k.box(len, .16, .84, C.brass, { x: s * (w / 4 + .23), y: .325, rz: s * a, r: .06 }); k.box(.16, .5, .84, C.goldD, { x: s * .5, y: -.55, r: .05 }); k.ball(.15, C.gold, { x: s * w / 2, y: 1, z: .3, seg: 8, rows: 6 }); }
  return k.geo();
}
export function toasterGeo(w) {
  const k = new Kit(); k.box(w, .95, .16, C.stoneD, { z: -.36, r: .08 }); for (const s of [-1, 1]) k.box(.24, 1, .8, C.stone, { x: s * w / 2, r: .09 });
  for (let i = 0; i < 3; i++) k.box(w - .3, .09, .07, HOTC, { y: -.28 + i * .28, z: -.25, flat: 1 }); k.box(.12, .26, .2, C.red, { x: w / 2 + .15, y: .1, r: .04 }); return k.geo();
}
// Not yours: plum, with horns, and it does the opposite.
export function badGeo(w) { const k = new Kit(); for (const s of [-1, 1]) { post(k, s * w / 2, 0x6b2447); k.cone(.17, .5, C.cream, { x: s * w / 2, y: .6, rz: -s * .45, seg: 7 }); k.cyl(.17, .17, .16, C.brass, { x: s * (w / 2 - .32), y: -.46, z: -.32, rx: Math.PI / 2, seg: 10 }); } return k.geo(); }
export const badPane = w => new Kit().box(w - .18, .6, .08, 0xb0406f, { r: .03 }).geo();
export const magnetGeo = () => { const k = new Kit(); magnet(k, .95); return k.geo(); };
// Nine pins. The head takes a tint: brass asleep, bright when lit.
export const pinGeo = () => new Kit().cyl(.09, .12, .6, C.brass, { rx: Math.PI / 2, z: -.2, seg: 6 }).ball(.23, C.white, { z: .12, seg: 8, rows: 6, tint: 1 }).geo();
export const cleatGeo = () => new Kit().box(.16, .1, 1.14, 0x5a7080, { r: .03 }).geo();
export function sheetGeo() { const k = new Kit(); k.box(1.76, 1, .07, 0xfff4da, { r: .03 }); for (let i = 0; i < 6; i++) k.box(1.5 - (i % 3) * .28, .05, .03, 0xa8887c, { x: -(i % 3) * .14, y: .36 - i * .145, z: .045, flat: 1 }); return k.geo(); }
export function boothGeo() { const k = new Kit(), w = TRAY - .1; k.box(w, .34, 1.7, C.plum, { y: .5, z: .1, r: .08 }); for (let i = 0; i < 6; i++) k.box(w / 6 - .02, .3, .12, i % 2 ? 0xffe3ec : 0xd2403f, { x: (i - 2.5) * w / 6, y: .22, z: .92, r: .05 }); k.box(w - .3, .16, 1.2, 0x1d0a17, { y: .7, z: .05, r: .04 }); for (const s of [-1, 1]) k.box(.18, .9, .3, 0x6b2447, { x: s * (w / 2 - .1), y: .1, z: .8, r: .05 }); return k.geo(); }
// The lock on the cup: a hoop, a clock, two bars.
export function lockGeo() { const k = new Kit(); for (const y of [-.25, .3]) k.tor(.74, .07, C.plum, { y, rx: Math.PI / 2, seg: 20, tseg: 6 }); for (let i = 0; i < 6; i++) k.box(.1, .8, .1, C.plum, { x: Math.cos(i * 1.047) * .74, z: Math.sin(i * 1.047) * .74, y: 0, r: .02 }); k.cyl(.52, .52, .16, 0xffe3ec, { z: .86, rx: Math.PI / 2, seg: 22 }); k.tor(.52, .08, 0x6b2447, { z: .88, seg: 22, tseg: 6 }); return k.geo(); }
export const fillGeo = () => new Kit().box(1, .15, .05, C.gold, { flat: 1 }).geo();
// Where something can be built: a raised plate with a plus on it. (It used to be a brass ring with a dark middle, and everybody took it for a hole.)
export const ringGeo = () => new Kit().box(.98, .72, .1, C.brass, { r: .05 }).box(.86, .6, .06, 0x7fae8c, { z: .045, flat: 1 }).box(.4, .11, .05, C.cream, { z: .08, flat: 1 }).box(.11, .4, .05, C.cream, { z: .08, flat: 1 }).geo();
export const ramGeo = () => { const k = new Kit(); k.cyl(.27, .27, 2, 0x8f5c33, { rz: Math.PI / 2, seg: 10 }); for (const x of [-.35, .5]) k.cyl(.3, .3, .16, C.brass, { x, rz: Math.PI / 2, seg: 10 }); k.box(.5, .72, .72, 0x4a4450, { x: -1.15, r: .1 }); k.cone(.3, .4, C.cream, { x: -1.55, rz: Math.PI / 2, seg: 8 }); return k.geo(); }; // points along -x, at the fence
export const haloGeo = () => new Kit().tor(.56, .08, C.white, { seg: 24, tseg: 5, tint: 1 }).geo();
export function signGeo() { // one unit wide, stretched to the gate it hangs in front of
  const k = new Kit(); k.box(1, .86, .16, C.plum, { r: .05 }); k.box(.94, .74, .06, 0xffe3ec, { z: .08, flat: 1 }); return k.geo();
}
export const crossGeo = () => new Kit().cyl(.26, .26, .1, 0xd2403f, { rx: Math.PI / 2, seg: 16 }).box(.32, .07, .06, C.white, { z: .06, rz: .785, flat: 1 }).box(.32, .07, .06, C.white, { z: .06, rz: -.785, flat: 1 }).geo();

// ---------- the cup, the barrel, his gun ----------
export function cupGeo() {
  const k = new Kit(); k.lathe([[0, -.6], [.38, -.6], [.42, -.55], [.66, .6], [.7, .66], [.64, .66], [.6, .58], [.36, -.48], [0, -.48]], C.cream, { seg: 22 });
  k.lathe([[.505, -.16], [.6, .28]], C.gold, { seg: 22 }); k.lathe([[.45, -.42], [.48, -.3]], C.gold, { seg: 22 }); return k.geo();
}
export function barrelGeo() {
  const k = new Kit(); k.lathe([[0, 0], [.62, 0], [.78, .5], [.78, .95], [.62, 1.5], [.54, 1.5], [.54, 1.4], [0, 1.4]], C.wood, { seg: 14, shade: .2 });
  for (const y of [.22, 1.26]) k.tor(.72, .06, C.brass, { y, rx: Math.PI / 2, seg: 18, tseg: 5 }); k.tor(.8, .06, C.brass, { y: .74, rx: Math.PI / 2, seg: 18, tseg: 5 });
  for (let i = 0; i < 9; i++) k.ball(.2, C.white, { x: Math.cos(i * 2.4) * .33 * (i ? 1 : 0), z: Math.sin(i * 2.4) * .33 * (i ? 1 : 0), y: 1.5 + (i % 3) * .05, seg: 8, rows: 6 });
  for (const s of [-1, 1]) k.box(.2, .5, 1.3, C.woodD, { x: s * .45, y: -.24, r: .05 }); return k.geo();
}
export function gunGeo() { // points along +x, turns about its own middle
  const k = new Kit(); k.lathe([[.2, 0], [.24, .3], [.2, .9], [.24, 1.15], [.4, 1.42], [.44, 1.44], [.34, 1.36], [.16, 1.1]], C.brass, { seg: 16, rz: -Math.PI / 2, x: -.35 });
  k.tor(.25, .05, C.gold, { x: .1, ry: Math.PI / 2, seg: 14, tseg: 5 }); k.tor(.25, .05, C.gold, { x: .52, ry: Math.PI / 2, seg: 14, tseg: 5 }); k.ball(.32, C.goldD, { x: -.35, seg: 14, rows: 10 }); return k.geo();
}
export const standGeo = () => { const k = new Kit(); for (let i = 0; i < 3; i++) k.cyl(.055, .075, 1, C.woodD, { x: Math.cos(i * 2.09 + .5) * .24, z: Math.sin(i * 2.09 + .5) * .24, y: .44, rz: -Math.cos(i * 2.09 + .5) * .42, rx: Math.sin(i * 2.09 + .5) * .42, seg: 7 }); k.cyl(.16, .18, .16, C.brass, { y: .88, seg: 10 }); return k.geo(); };
export const plankGeo = () => new Kit().box(.2, 1.15, .46, C.woodL, { y: .56, r: .06, tint: 0 }).box(.24, .12, .5, C.gold, { y: .86, r: .03 }).geo();
export function tube(points) { const c = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'catmullrom', .2); const g = new T.TubeGeometry(c, 60, .25, 8, false), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([.62, .88, .92], i * 3); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aTint', new T.Float32BufferAttribute(new Float32Array(n), 1)); return { c, m: new T.Mesh(g, toy({ alpha: .3 })) }; }
