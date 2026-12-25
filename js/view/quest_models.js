// Everything on the Quest's map that is not ground: stalls, prizes, blockers, his gate, and the man with the sandwich board.
import { Kit, C } from '../core/kit.js';
import { prism } from './props.js';
import { TOYS } from './models.js';
export const COAT = 0xb8860f, COAT2 = 0x5f7f8c, HEM = 0x6e1f4c, SHADE = 0x2b1020, BOARD = 0xf3e6c8, MINE = 0xffc23d, THEIRS = 0xff5fa8;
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
  // A raincoat down to the ground, buttoned all the way, collar up. A body you could mistake for a bell. The coat takes the colour of
  // whoever wears it (mustard, or grey for the other one); the wide plum hem with its pink piping is what tells him from you at any distance.
  k.lathe([[0, 0], [.37, .01], [.39, .06], [.33, .34], [.25, .62], [.21, .76], [0, .8]], C.white, { seg: 16, shade: .28, tint: 1 });
  k.lathe([[0, -.01], [.4, .0], [.425, .05], [.375, .3], [.33, .31]], HEM, { seg: 18 }).tor(.372, .026, THEIRS, { y: .3, rx: PI / 2, seg: 22, tseg: 5 });
  for (let i = 0; i < 3; i++) k.ball(.035, STRAP, { y: .3 + i * .16, z: .345 - i * .045, seg: 6, rows: 4 });
  k.lathe([[.2, 0], [.31, .13], [.27, .17], [.16, .03]], HEM, { y: .72, seg: 14 });
  // He looks up from under the hat, so that you always see the spectacles.
  k.cyl(.25, .235, .56, FACE, { y: 1.03, z: .03, rx: -.3, seg: 16 }).ball(.245, FACE, { y: 1.27, z: -.05, rx: -.3, sy: .45, seg: 14, rows: 8 });
  k.cyl(.41, .43, .05, HEM, { y: 1.33, z: -.13, rx: -.62, seg: 22 }).lathe([[.28, 0], [.27, .1], [.19, .2], [0, .23]], C.white, { y: 1.34, z: -.14, rx: -.62, seg: 18, tint: 1 }).tor(.275, .03, THEIRS, { y: 1.365, z: -.125, rx: PI / 2 - .62, seg: 20, tseg: 5 });
  for (const s of [-1, 1]) {
    k.cyl(.092, .092, .014, 0x8d5f86, { x: s * .122, y: 1.13, z: .262, rx: PI / 2 - .3, seg: 16 });
    k.tor(.105, .02, 0xffd257, { x: s * .122, y: 1.13, z: .27, rx: -.3, seg: 18, tseg: 6 });
    k.ball(.056, 0x140a14, { x: s * .122, y: 1.126, z: .27, sz: .4, seg: 9, rows: 6 }).ball(.014, C.white, { x: s * .122 + .02, y: 1.15, z: .294, seg: 5, rows: 4 });
    k.cyl(.07, .09, .4, HEM, { x: s * .31, y: .55, z: .1, rz: s * .32, rx: -.6, seg: 8 }).ball(.075, C.cream, { x: s * .36, y: .37, z: .24, seg: 8, rows: 6 });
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
const PRIZE_HAM = PRIZE.ham;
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
// The hat you get there, at the height of your head: it is drawn in the same place and with the same turns as the hero.
export const capGeo = () => build(k => { k.cyl(.4, .4, .04, C.tealD || C.teal, { y: 1.13, z: -.02, rx: -.1, seg: 20 }).lathe([[.27, 0], [.27, .14], [.2, .26], [0, .3]], C.teal, { y: 1.13, z: -.02, rx: -.1, seg: 16 }).tor(.27, .032, C.cream, { y: 1.17, z: -.02, rx: PI / 2 - .1, seg: 18, tseg: 5 }); });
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
  // the toll town
  mill: k => { k.cyl(.42, .6, 1.5, C.cream, { y: .75, seg: 10 }).cone(.56, .5, 0x3f7f8a, { y: 1.74, seg: 10 }); for (let i = 0; i < 4; i++) k.box(.16, 1.05, .05, C.woodL, { x: Math.sin(i * PI / 2 + .5) * .52, y: 1.45 + Math.cos(i * PI / 2 + .5) * .52, z: .56, rz: -(i * PI / 2 + .5), r: .01 }); k.ball(.09, C.woodD, { y: 1.45, z: .58, seg: 7, rows: 5 }); },
  coins: k => { for (const [x, z, n] of [[0, 0, 7], [.42, .1, 4], [-.36, .2, 5], [.1, .42, 2]]) for (let i = 0; i < n; i++) k.cyl(.2, .2, .07, i % 2 ? C.gold : C.goldD, { x: x + (i % 3 - 1) * .02, y: .04 + i * .075, z, seg: 12 }); },
  // the snow
  snowman: k => { k.ball(.42, C.white, { y: .36, seg: 12, rows: 8 }).ball(.3, C.white, { y: .92, seg: 12, rows: 8 }).cone(.05, .28, 0xf08a2c, { y: .94, z: .38, rx: PI / 2, seg: 6 }).cyl(.2, .2, .26, C.ink, { y: 1.28, seg: 12 }).cyl(.31, .31, .03, C.ink, { y: 1.16, seg: 14 }); for (const s of [-1, 1]) k.ball(.035, C.ink, { x: s * .1, y: 1, z: .27, seg: 5, rows: 4 }).cyl(.02, .02, .6, C.woodD, { x: s * .5, y: .7, rz: s * -1, seg: 5 }); },
  logs: k => { for (const [x, y] of [[-.26, .2], [.26, .2], [0, .55]]) k.cyl(.2, .2, 1.2, C.wood, { x, y, rx: PI / 2, seg: 10 }).cyl(.15, .15, 1.22, C.woodL, { x, y, rx: PI / 2, seg: 10 }); k.ball(.3, C.white, { y: .74, sy: .3, sz: 1.7, seg: 10, rows: 5 }); },
  // the square with the posters
  board: k => { for (const s of [-1, 1]) k.box(.1, 1.5, .1, C.woodD, { x: s * .72, y: .75, r: .02 }); k.box(1.6, 1, .08, C.wood, { y: 1.05, r: .02 }); for (const [x, y, c] of [[-.42, 1.2, C.cream], [.08, 1.02, 0xf7e7c0], [.5, 1.2, C.cream], [-.3, .78, 0xf7e7c0]]) k.box(.36, .4, .04, c, { x, y, z: .06, rz: x * .2, ...F }).ball(.09, HEM, { x, y: y + .03, z: .085, sz: .2, seg: 8, rows: 5 }); },
  barrels: k => { for (const [x, z] of [[-.3, 0], [.32, .1], [.02, .5]]) k.lathe([[.22, 0], [.29, .28], [.22, .58], [0, .58]], C.wood, { x, z, seg: 12 }).tor(.27, .02, C.stoneD, { x, y: .18, z, rx: PI / 2, seg: 14, tseg: 4 }).tor(.27, .02, C.stoneD, { x, y: .42, z, rx: PI / 2, seg: 14, tseg: 4 }); },
  // the works
  sign: k => { for (const s of [-1, 1]) k.box(.1, 1.1, .1, 0x4a3a58, { x: s * .7, y: .55, r: .02 }); k.box(1.9, .95, .1, 0x32264a, { y: 1.45, r: .03 }).box(1.7, .75, .12, 0xfff1d6, { y: 1.45, r: .02 }).ball(.22, THEIRS, { x: -.45, y: 1.45, z: .06, sz: .2, seg: 12, rows: 6 }).box(.7, .12, .14, 0x32264a, { x: .3, y: 1.6, ...F }).box(.7, .12, .14, 0x32264a, { x: .3, y: 1.32, ...F }); },
  flag: k => { k.cyl(.04, .05, 1.7, C.woodD, { y: .85, seg: 6 }).box(.7, .42, .05, THEIRS, { x: .37, y: 1.42, r: .02 }).box(.16, .16, .06, C.cream, { x: .37, y: 1.42, rz: PI / 4, ...F }); },
};
export const padGeo = () => build(k => k.cyl(1, 1.06, .1, C.white, { y: .03, seg: 26, tint: 1 }).cyl(.8, .8, .115, 0xe9e2d2, { y: .032, seg: 24, tint: 1 }));
export const printGeo = () => build(k => { for (const s of [-1, 1]) k.cyl(.11, .11, .03, C.white, { x: s * .14, z: s * .12, sz: 1.7, seg: 9, tint: 1 }); });
// ---------- what you pick up, and who comes along ----------
export const chestGeo = () => build(k => {
  k.box(.86, .42, .56, C.wood, { y: .22, r: .04 }).cyl(.28, .28, .86, C.woodL, { y: .43, rz: PI / 2, seg: 14 });
  for (const s of [-1, 1]) k.tor(.285, .035, C.brass, { x: s * .3, y: .43, rz: PI / 2, ry: PI / 2, seg: 16, tseg: 5 }).box(.07, .42, .6, C.brass, { x: s * .3, y: .21, r: .01 });
  k.box(.18, .2, .08, C.gold, { y: .4, z: .3, r: .03 });
});
export const GEARS = {
  spoon: k => { k.cyl(.05, .065, 1.15, C.woodL, { y: .58, seg: 8 }).ball(.24, C.woodL, { y: 1.28, sy: 1.25, sz: .45, seg: 12, rows: 8 }).ball(.17, C.woodD, { y: 1.29, z: .07, sy: 1.25, sz: .3, seg: 10, rows: 7 }); },
  two: k => { k.box(.26, 1.25, .07, 0xd8f4f7, { y: 1, r: .02 }).box(.07, 1.2, .09, 0xffffff, { y: 1, ...F }).box(.8, .13, .17, C.gold, { y: .38, r: .03 }).cyl(.06, .06, .42, C.woodD, { y: .16, seg: 8 }).ball(.11, C.gold, { y: -.06, seg: 9, rows: 7 }); },
  bait: PRIZE_HAM,
  lunch: PRIZE.pie,
  shield: k => { k.cyl(.52, .5, .1, C.wood, { y: .6, rx: PI / 2, seg: 20 }).tor(.52, .06, C.stone, { y: .6, seg: 22, tseg: 6 }).ball(.17, C.brass, { y: .6, z: .07, sz: .5, seg: 12, rows: 8 }); for (const s of [-1, 1]) k.box(.09, .92, .04, C.teal, { x: s * .22, y: .6, z: .06, ...F }); },
};
export const MATES = {
  goose: k => { k.ball(.34, C.white, { y: .4, sz: 1.3, seg: 12, rows: 8 }).cone(.16, .36, C.white, { y: .5, z: -.48, rx: -1.9, seg: 8 }).cyl(.07, .1, .55, C.white, { y: .82, z: .3, rx: .18, seg: 8 }).ball(.13, C.white, { y: 1.1, z: .36, seg: 9, rows: 7 }).cone(.07, .24, 0xf08a2c, { y: 1.08, z: .55, rx: PI / 2, seg: 7 }); for (const s of [-1, 1]) k.ball(.025, C.ink, { x: s * .09, y: 1.14, z: .45, seg: 5, rows: 4 }).cyl(.03, .03, .2, 0xf08a2c, { x: s * .12, y: .06, seg: 5 }).ball(.2, 0xe6ecee, { x: s * .28, y: .44, z: -.05, sx: .4, sz: 1.3, seg: 9, rows: 6 }); },
  baker: k => { person(k, 0xf3e9da, 0xd98a5a); k.lathe([[.2, 0], [.21, .16], [.31, .24], [.27, .4], [0, .44]], C.white, { y: 1.2, seg: 14 }).cyl(.055, .055, .6, C.woodL, { x: .42, y: .62, rz: .5, seg: 8 }); },
  fisher: k => { person(k, 0xe0b52c, 0x2f7f86); k.cyl(.36, .4, .05, 0xe0b52c, { y: 1.18, seg: 16 }).lathe([[.23, 0], [.2, .16], [0, .22]], 0xe0b52c, { y: 1.19, seg: 14 }).cyl(.022, .03, 1.9, C.woodD, { x: .4, y: 1.05, rz: -.22, seg: 6 }).ball(.06, C.red, { x: .6, y: 1.98, seg: 7, rows: 5 }); },
  book: k => { person(k, 0x46506e, C.cream); k.cyl(.25, .27, .07, 0x3f9a6a, { y: 1.17, seg: 14 }).box(.4, .03, .22, 0x3f9a6a, { y: 1.15, z: .27, r: .01 }).box(.34, .42, .1, C.red, { x: -.36, y: .58, z: .16, ry: .4, r: .02 }).box(.3, .38, .06, C.white, { x: -.34, y: .58, z: .22, ry: .4, r: .01 }); },
};
function person(k, coat, trim) {
  k.lathe([[0, 0], [.3, .02], [.31, .1], [.24, .5], [.17, .72], [0, .76]], coat, { seg: 14, shade: .2 }).tor(.2, .055, trim, { y: .74, rx: PI / 2, seg: 16, tseg: 6 }).ball(.25, 0xf3cfa6, { y: .98, seg: 14, rows: 10 });
  for (const s of [-1, 1]) k.ball(.034, C.ink, { x: s * .09, y: 1, z: .235, seg: 6, rows: 5 }).ball(.07, 0xf3cfa6, { x: s * .28, y: .5, z: .1, seg: 7, rows: 5 });
}
// ---------- what the places do ----------
export const mateGeo = who => build(MATES[who]), gearGeo = id => build(GEARS[id]);
export const campGeo = () => build(k => { // a tent, and a fire that is still warm
  k.add(prism(1.9, 1.35, 1.7), 0xd9704a, { y: 0, shade: .16 }).add(prism(.8, .95, .06), 0x5b2a2a, { y: .01, z: .87 });
  for (const s of [-1, 1]) k.cyl(.035, .035, 1.6, C.woodD, { x: s * .12, y: .74, z: .9, rz: s * .62, seg: 6 });
  for (let i = 0; i < 6; i++) k.ball(.11, C.stoneD, { x: 1.35 + Math.cos(i * 1.047) * .3, y: .06, z: .75 + Math.sin(i * 1.047) * .3, seg: 6, rows: 4 });
  k.cone(.17, .5, 0xffa63d, { x: 1.35, y: .3, z: .75, seg: 7 }).cone(.09, .34, 0xffe27a, { x: 1.35, y: .3, z: .84, seg: 6 });
});
export const heapGeo = () => build(k => { for (const [x, z, s] of [[0, 0, .72], [-.6, .12, .5], [.62, -.08, .54], [.2, .42, .4], [-.3, -.4, .42]]) k.ball(s, C.white, { x, y: s * .25, z, sy: .72, seg: 11, rows: 7, tint: 1 }); });
export const warnGeo = () => build(k => { k.cyl(.05, .06, 1.1, C.woodD, { y: .55, seg: 6 }).cone(.56, .9, THEIRS, { y: 1.45, sz: .16, seg: 3, ry: 0 }).box(.09, .34, .1, C.white, { y: 1.42, z: .07, ...F }).box(.09, .09, .1, C.white, { y: 1.16, z: .07, ...F }); });
export const posterGeo = () => build(k => { k.box(1.05, 1.3, .05, 0xf7e7c0, { y: .65, r: .02 }).box(.92, .16, .06, HEM, { y: 1.14, r: .01 }).ball(.27, 0x8a3463, { y: .66, sz: .16, sy: 1.1, seg: 14, rows: 8 }); for (const s of [-1, 1]) k.ball(.06, C.white, { x: s * .1, y: .72, z: .05, sz: .3, seg: 7, rows: 5 }); k.box(.7, .07, .06, HEM, { y: .24, ...F }).box(.5, .07, .06, HEM, { y: .12, ...F }); });
export const buoyGeo = () => build(k => k.cyl(.2, .26, .3, C.red, { y: .1, seg: 10 }).cyl(.12, .2, .22, C.white, { y: .34, seg: 10 }).ball(.08, C.gold, { y: .5, seg: 7, rows: 5 }));
export const ringGeo = () => build(k => k.cyl(1.02, 1.1, .07, C.white, { y: .02, seg: 26, tint: 1 }));
export const flagGeo = () => build(k => k.cyl(.025, .03, .8, C.woodD, { y: .4, seg: 5 }).box(.36, .22, .03, MINE, { x: .19, y: .67, r: .01 }));

// What practice earns, as little pictures for the menus (data/mastery.js), about 1.2 across and centred on 0. There is a shield in the common ones already.
Object.assign(TOYS, {
  purse: k => { for (const [x, y, z] of [[-.2, -.12, 0], [.2, .14, .16]]) k.cyl(.36, .36, .1, C.gold, { x, y, z, rx: PI / 2 - .25, ry: .2, seg: 22 }).cyl(.24, .24, .13, C.goldD, { x, y, z, rx: PI / 2 - .25, ry: .2, seg: 18 }); },
  steady: k => { k.lathe([[0, .5], [.16, .48], [.25, .3], [.3, -.1], [.48, -.36], [.44, -.38], [0, -.3]], C.gold, { seg: 20 }).ball(.11, C.goldD, { y: -.42, seg: 9, rows: 7 }).tor(.1, .035, C.goldD, { y: .58, seg: 14, tseg: 6 }); },
  deep: k => { k.box(.8, .84, .46, 0xd9704a, { y: -.06, r: .16 }).box(.84, .34, .5, 0xb65334, { y: .26, r: .14 }).box(.46, .3, .14, 0xb65334, { y: -.2, z: .26, r: .06 }).box(.1, .16, .06, C.brass, { y: .1, z: .28, r: .02 }).cyl(.13, .13, .9, C.cream, { y: .55, rz: PI / 2, seg: 14 }); },
  slow: k => { k.box(.72, .92, .12, 0x7a4a2c, { rz: .12, r: .04 }).box(.62, .82, .14, C.white, { rz: .12, z: .02, r: .02 }); for (const y of [.2, .02, -.16]) k.box(.4, .045, .02, 0x9a84b0, { x: -.02, y, z: .1, rz: .12, ...F }); k.cyl(.05, .05, .8, C.gold, { x: .32, y: -.05, z: .2, rz: -.5, seg: 8 }); },
  shy: k => { k.box(.98, .68, .1, C.cream, { rz: -.08, r: .04 }).ball(.17, C.red, { y: -.04, z: .07, sz: .4, seg: 12, rows: 8 }); for (const s of [-1, 1]) k.box(.56, .04, .02, C.woodL, { x: s * .23, y: .13, z: .06, rz: s * .62 - .08, ...F }); },
  whisper: k => { k.ball(.46, C.white, { y: .1, sx: 1.25, sz: .45, seg: 18, rows: 12 }).cone(.16, .4, C.white, { x: -.3, y: -.4, rz: 2.7, sz: .6, seg: 8 }).box(.09, .3, .08, 0xff9d2e, { y: .2, z: .2, r: .03 }).box(.1, .1, .08, 0xff9d2e, { y: -.08, z: .2, r: .03 }); },
  long: k => { const at = d => ({ x: d * .7, y: d * .7, rz: -PI / 4 }); k.box(.22, 1.1, .07, 0xd8f4f7, { ...at(.2), r: .02 }).box(.06, 1.05, .09, 0xffffff, { ...at(.2), ...F }).box(.6, .12, .16, C.gold, { ...at(-.42), r: .03 }).cyl(.055, .055, .34, C.woodD, { ...at(-.62), seg: 8 }).ball(.1, C.gold, { ...at(-.82), rz: 0, seg: 9, rows: 7 }); },
});
