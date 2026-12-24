// Everything the Tower builds out of blocks: rooms, what stands in them, and the relics as toys.
import { Kit, C } from '../core/kit.js';
import { TOYS } from './models.js';
export const RW = 3.5, D = 2.1; // width and depth of a room; it is one unit high and stretched to fit
export const PAPERS = [0xe9c98f, 0x9fc7b5, 0xd9a0a0, 0xa9b4d9, 0xe0b5d2, 0xb9cf95, 0xd8c7b0, 0x9bb9c9];
const build = f => { const k = new Kit(); f(k); return k.geo(); };

// A room. mine = gold posts, once you have carried it home.
export function roomGeo(paper, mine, i = 0) {
  return build(k => {
    const post = mine ? C.gold : C.woodL, back = -D / 2;
    k.box(RW, .1, D, mine ? C.goldD : C.woodD, { y: .05, r: .03 });
    k.box(RW - .1, .92, .1, paper, { y: .5, z: back + .05, r: .01 });
    k.box(RW - .1, .16, .04, mine ? C.gold : C.woodL, { y: .18, z: back + .12, flat: 1 }); // skirting
    for (const s of [-1, 1]) k.box(.13, 1, D, post, { x: s * (RW / 2 - .06), y: .5, r: .04 });
    k.box(RW * .5, .02, D * .55, C.red, { y: .11, z: .1, flat: 1 });
    if (i % 3 === 0) { // window
      k.box(.8, .42, .06, C.cream, { x: -1.05, y: .62, z: back + .12, flat: 1 });
      k.box(.68, .32, .07, 0x9fd6e8, { x: -1.05, y: .62, z: back + .13, flat: 1 });
      k.box(.04, .34, .08, C.cream, { x: -1.05, y: .62, z: back + .14, flat: 1 });
    } else if (i % 3 === 1) { // picture
      k.box(.56, .34, .06, C.brass, { x: -1.1, y: .62, z: back + .12, flat: 1 });
      k.box(.44, .25, .07, [C.teal, C.plum, C.lilac][i % 3], { x: -1.1, y: .62, z: back + .13, flat: 1 });
    } else { // shelf
      k.box(.9, .035, .3, C.wood, { x: -1.05, y: .5, z: back + .2, flat: 1 });
      for (let j = 0; j < 4; j++) k.box(.13, .13 + (j % 2) * .04, .16, [C.red, C.teal, C.gold, C.lilac][j], { x: -1.35 + j * .17, y: .59, z: back + .2, flat: 1 });
    }
  });
}
// The one big room at the top of the first towers.
export const hallGeo = () => build(k => {
  k.box(RW + .5, .3, D + .5, C.stoneD, { y: .15, r: .06 });
  k.box(RW, .3, D, C.stone, { y: .42, r: .06 });
  k.box(RW, 4.2, .16, 0x5a4a66, { y: 2.6, z: -D / 2 + .1, r: .03 });
  for (const s of [-1, 1]) { k.cyl(.17, .2, 4.2, C.goldD, { x: s * (RW / 2 - .2), y: 2.6, z: .5, seg: 12 }); k.ball(.26, C.gold, { x: s * (RW / 2 - .2), y: 4.8, z: .5 }); }
  k.box(1.5, 2.4, .06, C.plum, { y: 3, z: -D / 2 + .22, flat: 1 });
  k.box(1.9, .03, D * .8, C.red, { y: .58, flat: 1 });
});
// What is left of a tower you have finished: a small golden copy for the horizon.
export function trophyGeo(papers) {
  return build(k => {
    papers.forEach((p, i) => {
      k.box(1.5, .08, .9, C.goldD, { y: i * .7 + .04, r: .02 });
      k.box(1.4, .62, .06, p, { y: i * .7 + .38, z: -.4, flat: 1 });
      for (const s of [-1, 1]) k.box(.09, .7, .9, C.gold, { x: s * .72, y: i * .7 + .38, r: .02 });
    });
    k.cone(1.05, .55, C.red, { y: papers.length * .7 + .3, seg: 4, ry: .785, sz: .65 });
  });
}
// Glowing frame round a room, one unit high like the room itself.
export const frameGeo = () => build(k => {
  const z = D / 2 + .02;
  for (const y of [.035, .965]) k.box(RW + .1, .055, .07, C.white, { y, z, tint: 1, flat: 1 });
  for (const s of [-1, 1]) k.box(.13, 1, .07, C.white, { x: s * (RW / 2), y: .5, z, tint: 1, flat: 1 });
});

// Things that stand in rooms instead of somebody.
export const THINGS = {
  add: k => { k.ball(.34, 0x5fd1a8, { y: .36 }); k.cyl(.12, .14, .3, C.glass, { y: .74 }); k.cyl(.15, .13, .12, C.wood, { y: .93 }); },
  mul: k => { k.box(.17, .95, .06, C.glass, { y: .85, r: .02 }); k.cone(.09, .2, C.glass, { y: 1.42, seg: 4 }); k.box(.5, .1, .14, C.gold, { y: .36, r: .03 }); k.cyl(.05, .05, .28, C.woodD, { y: .18 }); },
  div: k => { k.cyl(.62, .62, .06, C.ink, { y: .14 }); for (let i = 0; i < 7; i++) k.cone(.09, .42, C.stone, { x: Math.cos(i * .9) * .4, z: Math.sin(i * .9) * .4, y: .34, seg: 5 }); },
  bomb: k => { k.ball(.4, C.ink, { y: .48 }); k.cyl(.1, .1, .14, C.stoneD, { y: .9 }); k.cyl(.025, .025, .24, C.cream, { y: 1.05, rz: .4 }); k.ball(.08, 0xff9a3c, { x: -.05, y: 1.18 }); },
  key: k => { k.tor(.2, .06, C.gold, { y: .95 }); k.box(.09, .62, .09, C.gold, { y: .48, r: .02 }); k.box(.22, .09, .09, C.gold, { x: .12, y: .26, r: .02 }); k.box(.18, .09, .09, C.gold, { x: .1, y: .42, r: .02 }); },
  chest: k => {
    k.box(1.02, .5, .7, 0x9a5b30, { y: .3, r: .06 });
    for (const x of [-.4, .4]) k.box(.1, .54, .74, C.gold, { x, y: .3, r: .02 });
    k.cyl(.35, .35, 1.02, 0x9a5b30, { y: .72, z: -.22, rz: Math.PI / 2, rx: -.5, seg: 12 });
    for (let i = 0; i < 7; i++) k.cyl(.13, .13, .05, C.gold, { x: -.34 + i * .115, y: .57 + (i % 3) * .045, z: .04 + (i % 2) * .14, rx: .5, rz: (i % 3 - 1) * .4, seg: 9 });
    k.box(.18, .2, .06, C.gold, { y: .34, z: .37, r: .02 });
  },
};
// Bars and curtains go across the front of a room.
export const chainGeo = () => build(k => {
  k.box(RW, .13, .1, C.stoneD, { y: .9, rz: .28, r: .03 }); k.box(RW, .13, .1, C.stoneD, { y: .9, rz: -.28, r: .03 });
  k.box(.6, .52, .24, C.gold, { y: .82, z: .08, r: .08 }); k.tor(.2, .06, C.stone, { y: 1.12, z: .08, arc: Math.PI }); k.cyl(.07, .07, .05, C.ink, { y: .82, z: .22, rx: 1.571 });
});
export const curtainGeo = () => build(k => { // one half; drawn twice and pulled apart
  for (let i = 0; i < 4; i++) k.cyl(.23, .25, 1.5, i % 2 ? 0xb94a78 : 0xa03e68, { x: .22 + i * .43, y: .82, seg: 8 });
});
export const railGeo = () => build(k => k.cyl(.05, .05, RW, C.brass, { y: 1.6, rz: 1.571 }));
// The doorman: red coat, peaked cap, rope across the way in.
export const doormanGeo = () => build(k => {
  k.lathe([[0, 0], [.4, .01], [.43, .1], [.4, .45], [.27, .82], [.17, .95], [0, .97]], 0xb23a3a, { seg: 16, shade: .3 });
  k.ball(.26, 0xf0cfa0, { y: 1.12, seg: 14, rows: 10 });
  for (const s of [-1, 1]) { k.ball(.036, C.ink, { x: s * .09, y: 1.12, z: .235, seg: 7, rows: 5 }); k.box(.12, .03, .03, C.ink, { x: s * .09, y: 1.19, z: .235, rz: -s * .22, flat: 1 }); k.cyl(.08, .11, .5, 0xb23a3a, { x: s * .3, y: .62, z: .16, rz: s * .9, rx: -.5, seg: 8 }); }
  k.box(.2, .05, .06, C.ink, { y: 1.02, z: .24, r: .02 });
  k.cyl(.27, .24, .14, 0x8e2b2b, { y: 1.34, seg: 14 }); k.cyl(.3, .3, .05, C.gold, { y: 1.27, seg: 14 }); k.box(.36, .04, .2, C.ink, { y: 1.25, z: .24, rx: .3, r: .02 });
  for (let i = 0; i < 3; i++) k.ball(.035, C.gold, { y: .36 + i * .16, z: .41 - i * .05, seg: 6, rows: 4 });
});
export const ropeGeo = () => build(k => {
  for (const x of [-1.5, -.15]) { k.cyl(.055, .055, .74, C.gold, { x, y: .42, seg: 8 }); k.ball(.1, C.gold, { x, y: .84, seg: 8, rows: 6 }); k.cyl(.17, .19, .06, C.goldD, { x, y: .08, seg: 10 }); }
  for (let i = 0; i < 7; i++) { const u = (i + .5) / 7; k.box(.21, .1, .1, C.red, { x: -1.5 + 1.35 * u, y: .74 - Math.sin(u * Math.PI) * .2, rz: Math.cos(u * Math.PI) * -.42, r: .04 }); }
});
// A price tag for places where everything must go.
export const tagGeo = () => build(k => { k.box(.44, .3, .05, C.red, { r: .03 }); k.cone(.15, .16, C.red, { x: -.29, rz: 1.571, seg: 4, sz: .2 }); k.ball(.04, C.cream, { x: -.23, z: .03, seg: 6, rows: 4 }); k.box(.2, .05, .02, C.cream, { x: .06, z: .03, rz: .7, flat: 1 }); });

// ---------- relics as toys ----------
const stick = (k, len, o = {}) => k.cyl(.05, .05, len, C.woodD, { seg: 8, ...o });
Object.assign(TOYS, {
  ladle: k => { stick(k, .95, { x: .2, y: .22, rz: -.62 }); k.lathe([[0, -.3], [.24, -.24], [.34, -.05], [.35, .02], [.3, .02], [.2, -.16], [0, -.2]], C.stone, { x: -.2, y: -.2, seg: 16 }); k.ball(.2, 0xe8a04c, { x: -.2, y: -.26, sy: .5 }); },
  umbrella: k => {
    k.lathe([[.6, -.06], [.54, .06], [.32, .25], [0, .34]], C.red, { y: .2, seg: 16 }); k.lathe([[0, .3], [.3, .21], [.52, .03], [.6, -.06]], 0x9a3428, { y: .2, seg: 16 });
    k.tor(.59, .035, C.cream, { y: .14, rx: 1.571, seg: 18 });
    k.cyl(.03, .03, 1, C.woodD, { y: -.15, seg: 8 }); k.tor(.1, .03, C.woodD, { x: .1, y: -.63, rz: Math.PI, arc: Math.PI, seg: 10 }); k.cone(.04, .14, C.gold, { y: .58, seg: 6 });
  },
  lunch: k => { k.box(.95, .62, .42, C.teal, { y: -.1, r: .1 }); k.box(.97, .07, .44, C.tealD, { y: .02, r: .02 }); k.tor(.18, .04, C.gold, { y: .24, arc: Math.PI, seg: 12 }); k.box(.16, .14, .06, C.gold, { y: .02, z: .22, r: .02 }); k.ball(.13, C.red, { x: .38, y: .3, z: .04 }); k.cyl(.012, .012, .1, C.leaf, { x: .38, y: .45, z: .04, seg: 5 }); },
  arms: k => { for (const s of [-1, 1]) { k.cyl(.085, .1, .95, 0xffb92e, { x: s * .24, y: -.05, rz: s * -.32, seg: 10 }); k.ball(.17, 0xf0cfa0, { x: s * .42, y: .46 }); for (let i = 0; i < 3; i++) k.cyl(.04, .04, .16, 0xf0cfa0, { x: s * .42 + (i - 1) * .08, y: .62, rz: (1 - i) * .3, seg: 6 }); } k.box(.5, .2, .24, 0xffb92e, { y: -.48, r: .08 }); },
  wrap: k => { k.box(.78, .7, .7, 0xe2557f, { y: -.1, r: .06 }); k.box(.16, .73, .73, C.cream, { y: -.1, r: .02 }); k.box(.8, .73, .16, C.cream, { y: -.1, r: .02 }); for (const s of [-1, 1]) k.tor(.15, .055, C.cream, { x: s * .16, y: .38, rz: s * .5, seg: 12 }); k.ball(.08, C.gold, { y: .3 }); },
  gong: k => { for (const s of [-1, 1]) k.box(.09, 1.1, .12, C.woodD, { x: s * .56, y: -.02, r: .03 }); k.box(1.32, .1, .14, C.woodD, { y: .54, r: .03 }); k.cyl(.4, .4, .07, C.gold, { rx: Math.PI / 2, seg: 22 }); k.cyl(.12, .12, .1, C.goldD, { rx: Math.PI / 2, seg: 14 }); for (const s of [-1, 1]) k.cyl(.015, .015, .2, C.cream, { x: s * .22, y: .44, seg: 5 }); stick(k, .5, { x: .3, y: -.42, z: .22, rz: 1.1 }); k.ball(.11, C.red, { x: .08, y: -.53, z: .22 }); },
  shoes: k => { for (const s of [-1, 1]) { k.lathe([[0, 0], [.28, 0], [.3, .08], [.24, .2], [0, .24]], C.red, { x: s * .32, y: -.4, z: .16, sz: 1.45, seg: 14 }); k.cyl(.14, .17, .34, C.red, { x: s * .32, y: -.12, z: -.14, seg: 12 }); k.tor(.14, .035, C.cream, { x: s * .32, y: .05, z: -.14, rx: 1.571, seg: 12 }); k.box(.6, .07, .92, C.cream, { x: s * .32, y: -.43, z: .12, r: .03, sx: .95 }); } },
  loupe: k => { k.tor(.34, .07, C.brass, { x: -.12, y: .16, seg: 22, tseg: 8 }); k.cyl(.32, .32, .03, C.glass, { x: -.12, y: .16, rx: Math.PI / 2, seg: 20 }); stick(k, .55, { x: .32, y: -.32, rz: .75 }); k.ball(.07, C.white, { x: -.22, y: .28, z: .03, sz: .4 }); },
  receipt: k => { k.box(.62, 1.1, .04, C.white, { r: .015 }); for (let i = 0; i < 5; i++) k.box(i === 4 ? .22 : .42 - (i % 2) * .1, .045, .02, i === 4 ? C.red : C.stoneD, { x: i === 4 ? .12 : -.03, y: .36 - i * .16, z: .03, flat: 1 }); for (let i = 0; i < 6; i++) k.cone(.055, .09, C.white, { x: -.26 + i * .104, y: -.58, rz: Math.PI, seg: 4, sz: .3 }); k.box(.3, .12, .02, C.gold, { x: -.08, y: -.42, z: .03, flat: 1 }); },
  hourglass: k => { for (const y of [-.52, .52]) k.cyl(.36, .36, .1, C.woodD, { y, seg: 16 }); k.lathe([[.28, -.47], [.28, -.3], [.05, 0], [.28, .3], [.28, .47]], C.glass, { seg: 16 }); k.lathe([[0, -.46], [.25, -.46], [.22, -.32], [0, -.22]], C.gold, { seg: 14 }); for (let i = 0; i < 3; i++) k.cyl(.035, .035, 1, C.wood, { x: Math.cos(i * 2.09) * .31, z: Math.sin(i * 2.09) * .31, seg: 6 }); },
  skeleton: k => { k.ball(.27, C.cream, { y: .38 }); k.box(.26, .16, .22, C.cream, { y: .16, z: .04, r: .05 }); for (const s of [-1, 1]) k.ball(.075, C.ink, { x: s * .1, y: .38, z: .22 }); k.cyl(.06, .06, .75, C.cream, { y: -.22, seg: 8 }); k.box(.3, .1, .1, C.cream, { x: .17, y: -.52, r: .03 }); k.box(.22, .1, .1, C.cream, { x: .13, y: -.33, r: .03 }); },
  ladder: k => { for (const s of [-1, 1]) k.cyl(.035, .035, 1.2, C.cream, { x: s * .26, seg: 6, rz: s * .03 }); for (let i = 0; i < 5; i++) k.box(.62, .08, .1, C.wood, { y: -.48 + i * .24, r: .03 }); },
  plaster: k => { k.box(1.05, .36, .08, 0xf0b58c, { rz: .6, r: .16 }); k.box(.36, .32, .1, C.cream, { rz: .6, r: .04 }); for (let i = 0; i < 4; i++) k.ball(.025, C.brass, { x: (i % 2 ? .07 : -.07) * .82 - (i > 1 ? .04 : -.04), y: (i % 2 ? .05 : -.04) + (i > 1 ? .06 : -.06), z: .06, seg: 5, rows: 4 }); },
  bargain: k => { k.lathe([[.3, -.5], [.44, .12], [.48, .14], [.46, .2], [.4, .18], [.27, -.44], [0, -.45]], C.teal, { seg: 16 }); k.ball(.2, C.red, { x: -.16, y: .22 }); k.box(.26, .26, .26, C.gold, { x: .16, y: .24, rz: .4, r: .04 }); k.cyl(.06, .06, .5, C.cream, { x: .04, y: .4, z: -.1, rz: .2, seg: 8 }); },
  four: k => { k.box(1.2, .08, .4, C.wood, { y: -.3, r: .03 }); for (let i = 0; i < 4; i++) k.box(.2, .34, .2, [C.red, C.teal, C.gold, C.lilac][i], { x: -.42 + i * .28, y: -.09, r: .04 }); for (const s of [-1, 1]) k.box(.08, .3, .3, C.woodD, { x: s * .45, y: -.46, r: .02 }); },
});
