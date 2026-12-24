// Everything on the Quest's map that is not ground: stalls, prizes, blockers, his gate, and the man with the sandwich board.
import { Kit, C } from '../core/kit.js';
import { prism } from './props.js';
export const COAT = 0xb8860f, COATD = 0x8f660c, HAT = 0xcf9c1c, BOARD = 0xf3e6c8, MINE = 0xffc23d, THEIRS = 0xff5fa8;
const F = { flat: 1 }, PI = Math.PI;
export const build = f => { const k = new Kit(); f(k); return k.geo(); };

// ---------- the Retargeter: polite, damp, taking notes ----------
const PLANK = 0xf0dcb8, PLANKD = 0xb98a58, STRAP = 0x7a4a2c, FACE = 0x4a2146;
const board = (k, z, o = {}) => {
  const rx = z > 0 ? -.14 : .14;
  k.box(.7, .74, .06, PLANK, { y: .42, z, rx, r: .03, ...o }).box(.58, .62, .066, 0xfaedd2, { y: .42, z, rx, r: .02, ...o });
  k.box(.74, .045, .075, PLANKD, { y: .79, z: z * .9, rx, r: .02, ...o }).box(.74, .045, .075, PLANKD, { y: .05, z: z * 1.1, rx, r: .02, ...o });
};
export const hunterGeo = sign => build(k => {
  // A mustard raincoat down to the ground, buttoned all the way, collar up. A body you could mistake for a bell.
  k.lathe([[0, 0], [.37, .01], [.39, .06], [.33, .34], [.25, .62], [.21, .76], [0, .8]], COAT, { seg: 16, shade: .28 });
  for (let i = 0; i < 3; i++) k.ball(.035, STRAP, { y: .3 + i * .16, z: .345 - i * .045, seg: 6, rows: 4 });
  k.lathe([[.2, 0], [.31, .13], [.27, .17], [.16, .03]], COATD, { y: .72, seg: 14 });
  // He looks up from under the hat, so that you always see the spectacles.
  k.cyl(.25, .235, .56, FACE, { y: 1.03, z: .03, rx: -.3, seg: 16 }).ball(.245, FACE, { y: 1.27, z: -.05, rx: -.3, sy: .45, seg: 14, rows: 8 });
  k.cyl(.4, .42, .05, 0xa87a10, { y: 1.33, z: -.13, rx: -.62, seg: 22 }).lathe([[.28, 0], [.27, .1], [.19, .2], [0, .23]], HAT, { y: 1.34, z: -.14, rx: -.62, seg: 18 });
  for (const s of [-1, 1]) {
    k.cyl(.092, .092, .014, 0x8d5f86, { x: s * .122, y: 1.13, z: .262, rx: PI / 2 - .3, seg: 16 });
    k.tor(.105, .02, 0xffd257, { x: s * .122, y: 1.13, z: .27, rx: -.3, seg: 18, tseg: 6 });
    k.ball(.056, 0x140a14, { x: s * .122, y: 1.126, z: .27, sz: .4, seg: 9, rows: 6 }).ball(.014, C.white, { x: s * .122 + .02, y: 1.15, z: .294, seg: 5, rows: 4 });
    k.cyl(.07, .09, .4, COAT, { x: s * .31, y: .55, z: .1, rz: s * .32, rx: -.6, seg: 8 }).ball(.075, C.cream, { x: s * .36, y: .37, z: .24, seg: 8, rows: 6 });
  }
  k.box(.07, .022, .03, 0xffd257, { y: 1.14, z: .272, ...F }).box(.12, .026, .03, 0xe9d6cf, { y: .945, z: .325, ...F });
  // The notebook, always to hand.
  k.box(.2, .26, .06, STRAP, { x: -.4, y: .4, z: .33, ry: -.4, r: .02 }).box(.17, .23, .045, C.white, { x: -.385, y: .4, z: .345, ry: -.4, r: .01 });
  if (sign) {
    board(k, .46);
    board(k, -.42);
    for (const s of [-1, 1]) k.box(.06, .035, .8, STRAP, { x: s * .22, y: .84, z: .02, r: .01 });
  }
});
export const signGeo = () => build(k => { board(k, .1); board(k, -.1); for (const s of [-1, 1]) k.box(.06, .035, .24, STRAP, { x: s * .22, y: .82, r: .01 }); });
// Where he sits until you look at a hat: a kiosk with one big eye on the roof.
export const boothGeo = () => build(k => {
  k.box(1.7, .16, 1.3, C.woodD, { y: .08, r: .04 });
  k.box(1.6, 1.25, .1, 0x7d3a5f, { y: .78, z: -.55, r: .03 });
  for (const s of [-1, 1]) k.box(.1, 1.25, 1.1, 0x93466f, { x: s * .76, y: .78, z: -.02, r: .03 }).box(.12, 1.7, .12, C.woodD, { x: s * .78, y: .9, z: .52, r: .03 });
  for (let i = 0; i < 6; i++) k.box(.31, .07, 1.5, i % 2 ? BOARD : THEIRS, { x: -.775 + i * .31, y: 1.66, z: .04, rx: .16, r: .02 });
  k.cyl(.46, .46, .1, BOARD, { y: 2.22, z: -.1, rx: PI / 2, seg: 22 }).tor(.47, .05, 0x7d3a5f, { y: 2.22, z: -.1, seg: 24 });
  k.cyl(.22, .22, .13, 0x7d3a5f, { y: 2.2, z: -.08, rx: PI / 2, seg: 18 }).cyl(.11, .11, .16, C.ink, { y: 2.2, z: -.07, rx: PI / 2, seg: 14 }).ball(.04, C.white, { x: .06, y: 2.27, z: .02, seg: 6, rows: 4 });
  k.box(.1, .3, .1, C.woodD, { y: 1.78, z: -.1, ...F });
});

// ---------- things to have ----------
export const PRIZE = {
  ham: k => { k.ball(.4, 0xd9705a, { y: .4, sx: 1.12, sz: .84, seg: 14, rows: 10 }).ball(.34, 0xf0a48c, { x: .14, y: .44, z: .08, sz: .8, seg: 12, rows: 8 }).cyl(.055, .055, .36, C.cream, { x: -.5, y: .52, rz: 1.25, seg: 8 }).ball(.085, C.cream, { x: -.67, y: .62, seg: 8, rows: 6 }).ball(.085, C.cream, { x: -.65, y: .51, seg: 8, rows: 6 }); },
  pie: k => { k.lathe([[0, 0], [.4, 0], [.5, .22], [0, .24]], 0xd8a23f, { y: .06, seg: 16 }).lathe([[.52, .2], [.46, .28], [.26, .42], [0, .47]], 0xf0c274, { y: .06, seg: 16 }); for (let i = 0; i < 9; i++) k.ball(.075, 0xe0a850, { x: Math.cos(i * .698) * .49, z: Math.sin(i * .698) * .49, y: .29, seg: 6, rows: 4 }); for (let i = 0; i < 3; i++) k.box(.05, .03, .2, 0x8a4a2a, { x: Math.cos(i * 2.09) * .16, z: Math.sin(i * 2.09) * .16, y: .5, ry: -i * 2.09 + PI / 2, ...F }); },
  apple: k => { k.lathe([[0, 0], [.34, .02], [.46, .3], [.4, .32], [0, .26]], C.wood, { seg: 14 }); for (const [x, z, y, c] of [[.16, .1, .36, 0xe04f3f], [-.17, .08, .36, 0xe04f3f], [0, -.18, .36, 0x9ac44a], [.02, .02, .56, 0xe04f3f]]) k.ball(.17, c, { x, y, z, seg: 9, rows: 7 }); k.cyl(.014, .014, .12, C.woodD, { x: .02, y: .75, z: .02, seg: 5 }).ball(.05, C.leaf, { x: .08, y: .77, z: .02, sy: .4, seg: 6, rows: 4 }); },
};
export const swordGeo = () => build(k => {
  k.ball(.46, C.stone, { y: .1, sy: .62, seg: 9, rows: 6 }).ball(.26, C.stoneD, { x: .3, y: .06, z: .14, sy: .7, seg: 7, rows: 5 });
  k.box(.18, 1.02, .06, 0xd8f4f7, { y: .84, r: .02 }).box(.05, .98, .075, 0xffffff, { y: .84, ...F });
  k.box(.56, .11, .15, C.gold, { y: 1.38, r: .03 }).cyl(.055, .055, .28, C.woodD, { y: 1.55, seg: 8 }).ball(.095, C.gold, { y: 1.73, seg: 9, rows: 7 });
});
export const keyGeo = () => build(k => k.tor(.22, .065, C.gold, { y: 1.02, seg: 16, tseg: 7 }).box(.1, .66, .1, C.gold, { y: .5, r: .02 }).box(.24, .1, .1, C.gold, { x: .13, y: .24, r: .02 }).box(.18, .1, .1, C.gold, { x: .1, y: .42, r: .02 }).ball(.07, C.teal, { y: 1.02, seg: 8, rows: 6 }));

// ---------- along the road ----------
export const stallGeo = () => build(k => { // the hat stall
  k.box(1.8, .5, .6, C.woodL, { y: .3, r: .05 }).box(1.9, .08, .74, C.wood, { y: .58, r: .03 });
  for (const s of [-1, 1]) k.box(.09, 1.7, .09, C.woodD, { x: s * .86, y: .85, z: -.22, r: .02 });
  for (let i = 0; i < 6; i++) k.box(.33, .06, 1.15, i % 2 ? C.cream : C.gold, { x: -.825 + i * .33, y: 1.74, z: .06, rx: .22, r: .02 });
  k.cyl(.17, .18, .24, C.ink, { x: -.55, y: .74, seg: 12 }).cyl(.28, .28, .03, C.ink, { x: -.55, y: .64, seg: 14 }); // a tall black one
  k.lathe([[.2, 0], [.19, .1], [.1, .19], [0, .2]], C.brass, { x: 0, y: .63, seg: 12 }).cyl(.27, .27, .03, C.goldD, { x: 0, y: .64, seg: 14 });
  k.cone(.2, .4, 0xb277d6, { x: .55, y: .83, seg: 12 }).ball(.06, C.cream, { x: .55, y: 1.05, seg: 7, rows: 5 }).cyl(.25, .25, .03, 0x8f55b0, { x: .55, y: .64, seg: 12 });
});
// A pole across the road. Whoever stands in front of it is in the way.
export const barGeo = () => build(k => {
  for (const s of [-1, 1]) k.box(.2, .95, .2, 0x5b2044, { x: s * 1.02, y: .47, r: .04 }).ball(.14, THEIRS, { x: s * 1.02, y: 1.02, seg: 8, rows: 6 });
  for (let i = 0; i < 7; i++) k.box(.275, .17, .13, i % 2 ? C.cream : 0xc23b77, { x: -.825 + i * .275, y: .7, r: .02 });
});
// A locked house with a shop window: the prize stands in it, behind bars.
export const shopGeo = roof => build(k => {
  k.box(1.9, .14, 1.5, C.stoneD, { y: .07, r: .04 });
  k.box(1.8, 1.7, .12, 0xf1dcb4, { y: .95, z: -.62, r: .03 });
  for (const s of [-1, 1]) k.box(.14, 1.7, 1.3, 0xe5c995, { x: s * .84, y: .95, r: .03 });
  k.add(prism(2.3, 1, 1.8), roof, { y: 1.78, shade: .12 }).box(.24, .6, .24, C.stoneD, { x: .55, y: 2.45, z: -.3, r: .03 });
  k.box(1.6, .3, 1, 0x4a2f3d, { y: .24, z: .02, r: .03 });
});
export const barsGeo = () => build(k => {
  for (let i = 0; i < 6; i++) k.cyl(.036, .036, 1.55, C.stoneD, { x: -.65 + i * .26, y: .92, z: .62, seg: 6 });
  k.box(1.62, .1, .1, C.stoneD, { y: 1.68, z: .62, r: .02 }).box(1.62, .1, .1, C.stoneD, { y: .22, z: .62, r: .02 });
  k.tor(.15, .045, C.stone, { y: 1, z: .74, arc: PI, seg: 12 }).box(.42, .36, .18, C.gold, { y: .82, z: .74, r: .05 }).cyl(.055, .055, .04, C.ink, { y: .85, z: .84, rx: PI / 2, seg: 10 }).box(.04, .1, .04, C.ink, { y: .78, z: .84, ...F });
});
// His gate, with a bell in it.
export const gateGeo = () => build(k => {
  for (const s of [-1, 1]) {
    k.box(.8, 3, .8, 0x5b4a66, { x: s * 1.75, y: 1.5, r: .1 }).box(1, .3, 1, 0x7a6788, { x: s * 1.75, y: 3.05, r: .06 }).cone(.62, .9, 0xa8315f, { x: s * 1.75, y: 3.65, seg: 4, ry: PI / 4 });
    k.box(.5, 1.1, .06, THEIRS, { x: s * 1.75, y: 1.75, z: .43, r: .02 }).box(.24, .24, .08, C.cream, { x: s * 1.75, y: 1.85, z: .45, rz: PI / 4, r: .02 });
    for (let i = 0; i < 5; i++) k.box(.42, 1.7 + (i % 2) * .16, .36, 0x6d4038, { x: s * (2.42 + i * .43), y: .85, z: -.08 * i, r: .06 }).cone(.24, .3, 0x6d4038, { x: s * (2.42 + i * .43), y: 1.84 + (i % 2) * .16, z: -.08 * i, seg: 4, ry: PI / 4 });
  }
  k.box(4.3, .3, .5, 0x7a6788, { y: 2.92, r: .06 });
  for (let i = 0; i < 5; i++) k.box(.62, .08, 2, i % 2 ? 0x8f3560 : 0xa8406f, { x: 0, y: .05 + i * .001, z: 1 - i * .5, ...F, sx: 2.2 });
});
export const bellGeo = () => build(k => k.cyl(.03, .03, .34, C.dark, { y: -.15, seg: 6 }).lathe([[.5, -.95], [.4, -.82], [.3, -.42], [.16, -.28], [0, -.26]], C.brass, { seg: 16 }).tor(.47, .05, C.goldD, { y: -.93, rx: PI / 2, seg: 18 }).ball(.12, C.dark, { y: -1.02, seg: 8, rows: 6 }));
export const boatGeo = () => build(k => { k.lathe([[0, 0], [.7, .06], [1, .5], [.9, .52], [.62, .16], [0, .12]], C.wood, { seg: 18, sz: 1.9, sx: .85 }).box(1.5, .08, .34, C.woodL, { y: .4, z: .3, r: .02 }).cyl(.05, .05, 1.9, C.woodD, { x: .5, y: .62, z: .1, rx: 1.35, seg: 6 }); });

// ---------- the village ----------
export const DECO = {
  hut: (k, c = C.red) => { k.box(1.25, .85, 1.1, C.cream, { y: .42, r: .06 }).add(prism(1.65, .8, 1.5), c, { y: .84, shade: .14 }).box(.34, .56, .06, C.dark, { x: -.22, y: .28, z: .56, r: .02 }).box(.3, .28, .06, 0x9fd6e8, { x: .3, y: .48, z: .56, ...F }).box(.2, .42, .2, C.stoneD, { x: .36, y: 1.42, z: -.18, r: .03 }); },
  well: k => { k.cyl(.44, .48, .46, C.stone, { y: .23, seg: 12 }).cyl(.34, .34, .02, 0x2a6f80, { y: .47, seg: 12 }); for (const s of [-1, 1]) k.box(.08, .85, .08, C.woodD, { x: s * .42, y: .72, r: .02 }); k.add(prism(1.2, .4, .8), C.teal, { y: 1.12 }).cyl(.03, .03, .8, C.wood, { y: .98, rz: PI / 2, seg: 6 }).cyl(.1, .08, .16, C.wood, { y: .74, seg: 8 }); },
  field: k => { k.box(1.9, .06, 1.5, 0x8a5a36, { y: .03, r: .02 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.ball(.13, (i + j) % 3 ? 0x7fb04a : 0xe8a04c, { x: -.68 + i * .45, z: -.5 + j * .34, y: .13, seg: 6, rows: 4 }); },
  crates: k => { k.box(.55, .5, .5, C.wood, { y: .25, r: .04 }).box(.46, .42, .42, C.woodL, { x: .5, y: .21, z: .16, ry: .4, r: .04 }).box(.4, .36, .38, C.woodL, { x: .1, y: .68, ry: .3, r: .04 }).cyl(.24, .24, .5, C.woodD, { x: -.5, y: .25, z: .14, seg: 10 }).tor(.245, .02, C.brass, { x: -.5, y: .36, z: .14, rx: PI / 2, seg: 12 }); },
  fence: k => { for (let i = 0; i < 5; i++) k.box(.1, .5, .1, C.woodD, { x: -.8 + i * .4, y: .25, r: .02 }); k.box(1.8, .08, .06, C.wood, { y: .36, ...F }).box(1.8, .08, .06, C.wood, { y: .18, ...F }); },
  hay: k => { k.cyl(.34, .34, .62, 0xe6c06a, { y: .34, rz: PI / 2, seg: 12 }).cyl(.35, .35, .1, 0xd0a550, { y: .34, rz: PI / 2, seg: 12 }).cyl(.3, .3, .5, 0xe6c06a, { x: .66, y: .3, z: .2, rz: PI / 2, ry: .5, seg: 12 }); },
  lamp: k => { k.cyl(.06, .09, 1.5, 0x4a3a58, { y: .75, seg: 7 }).box(.28, .34, .28, 0xffdf90, { y: 1.62, r: .05 }).cone(.26, .2, 0x4a3a58, { y: 1.88, seg: 4, ry: PI / 4 }); },
  flag: k => { k.cyl(.04, .05, 1.7, C.woodD, { y: .85, seg: 6 }).box(.7, .42, .05, THEIRS, { x: .37, y: 1.42, r: .02 }).box(.16, .16, .06, C.cream, { x: .37, y: 1.42, rz: PI / 4, ...F }); },
};
export const padGeo = () => build(k => k.cyl(1, 1.06, .1, C.white, { y: .03, seg: 26, tint: 1 }).cyl(.8, .8, .115, 0xe9e2d2, { y: .032, seg: 24, tint: 1 }));
export const printGeo = () => build(k => { for (const s of [-1, 1]) k.cyl(.11, .11, .03, C.white, { x: s * .14, z: s * .12, sz: 1.7, seg: 9, tint: 1 }); });
export const flagGeo = () => build(k => k.cyl(.025, .03, .8, C.woodD, { y: .4, seg: 5 }).box(.36, .22, .03, MINE, { x: .19, y: .67, r: .01 }));
