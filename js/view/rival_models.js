// Models that only the island battles use: a few foes, the things that lie about, and a toy for every tactic.
import { Kit, C } from '../core/kit.js';
import { TOYS, husk, doll } from './models.js';
export { husk, doll };

const cloak = [[0, 0], [.27, .01], [.3, .06], [.285, .2], [.2, .5], [.13, .6], [0, .62]];
export function archer() {
  const k = new Kit(), seg = 8; k.lathe(cloak, 0xcfcfcf, { seg, tint: 1, shade: .35 }); k.ball(.235, C.white, { y: .76, seg, rows: 6, tint: 1 });
  k.ball(.062, C.ink, { x: .092, y: .775, z: .185, seg: 6, rows: 4 }); k.ball(.05, C.ink, { x: -.092, y: .775, z: .185, seg: 6, rows: 4 });
  k.cone(.27, .4, 0x3f7f78, { y: 1.06, seg });
  k.tor(.36, .035, C.woodL, { x: .3, y: .5, z: .2, arc: Math.PI, rz: -Math.PI / 2, ry: Math.PI / 2, tseg: 4, seg: 8 });
  k.box(.02, .7, .02, C.cream, { x: .3, y: .5, z: .2, flat: 1 });
  return k.geo();
}
export const PROP = {
  decoy: k => {
    k.box(.95, 1.25, .1, C.gold, { y: .85, r: .1 });
    k.box(1.02, 1.32, .06, C.cream, { y: .85, z: -.04, r: .1 });
    k.ball(.33, 0xf0cfa0, { y: 1.55, sz: .3 });
    k.box(.11, .11, .05, C.ink, { x: .12, y: 1.6, z: .1, flat: 1 });
    k.box(.11, .11, .05, C.ink, { x: -.12, y: 1.6, z: .1, flat: 1 });
    k.box(.5, .12, .06, C.teal, { y: 1.27, z: .06, r: .03 });
    k.box(.12, .9, .5, C.woodD, { y: .4, z: -.28, rx: .3 });
  },
  chest: k => {
    k.box(1, .55, .7, C.wood, { y: .3, r: .06 });
    k.cyl(.35, .35, 1, C.woodL, { y: .56, rz: Math.PI / 2, seg: 12 });
    for (const x of [-.36, .36]) k.box(.12, .74, .76, C.brass, { x, y: .37, r: .02 });
    k.box(.22, .26, .1, C.gold, { y: .5, z: .36, r: .03 });
  },
  ticket: k => {
    k.box(.78, .05, .44, 0xffd0dc, { y: .3, rx: .5, r: .02 });
    k.box(.5, .06, .1, 0xe2557f, { y: .32, z: .02, rx: .5, flat: 1 });
    k.box(.06, .07, .44, C.cream, { x: .24, y: .31, rx: .5, flat: 1 });
  },
  paper: k => {
    k.box(.16, 2.3, .16, C.woodD, { y: 1.1 });
    k.box(1.5, 1.7, .08, C.cream, { y: 1.75, z: .1, r: .03 });
    for (let i = 0; i < 6; i++) k.box(i === 5 ? .5 : 1.15, .07, .03, 0x8a7a70, { x: i === 5 ? -.32 : 0, y: 2.35 - i * .2, z: .16, flat: 1 });
    k.cyl(.2, .2, .06, C.red, { x: .42, y: 1.2, z: .17, rx: Math.PI / 2 });
    k.cyl(.5, .6, .24, C.stoneD, { y: .1 });
  },
  clock: k => {
    k.cyl(.9, .9, .16, C.brass, { y: .1, seg: 24 });
    k.cyl(.76, .76, .18, C.cream, { y: .11, seg: 24 });
    for (let i = 0; i < 12; i++) k.box(.06, .02, .16, C.ink, { x: Math.sin(i * .5236) * .62, z: Math.cos(i * .5236) * .62, y: .21, ry: i * .5236, flat: 1 });
  },
  star: k => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566; k.cone(.2, .62, C.white, { x: Math.sin(a) * .36, y: .6 + Math.cos(a) * .36, rz: -a, seg: 4, sz: .6, tint: 1 });
    }
    k.ball(.3, C.white, { y: .6, sz: .6, tint: 1, seg: 8, rows: 6 });
  },
  chair: k => {
    k.box(.9, .14, .8, C.woodL, { y: .6, r: .04 });
    k.box(.9, 1.1, .14, C.woodL, { y: 1.1, z: -.38, r: .05 });
    for (const x of [-.36, .36]) for (const z of [-.3, .3]) k.box(.12, .6, .12, C.woodD, { x, y: .3, z });
    k.box(.66, .4, .05, C.cream, { y: 1.15, z: -.29, r: .02 });
    k.box(.4, .06, .03, C.red, { y: 1.2, z: -.25, flat: 1 });
    k.box(.3, .06, .03, C.ink, { y: 1.08, z: -.25, flat: 1 });
  },
};
export const propGeo = id => { const k = new Kit(); PROP[id](k); return k.geo(); };

const man = (k, x, y, s, col = C.gold) => {
  k.lathe([[0, -.5], [.3, -.48], [.28, -.2], [.16, .06], [0, .08]].map(p => [p[0] * s, p[1] * s]), col, { x, y });
  k.ball(.24 * s, C.skin, { x, y: y + .22 * s });
};
const toys = {
  rv_drum: k => {
    k.cyl(.48, .42, .5, C.red, { y: -.1 });
    k.cyl(.5, .5, .08, C.cream, { y: .18 });
    k.cyl(.5, .5, .07, C.gold, { y: -.36 });
    for (const s of [-1, 1]) {
      k.cyl(.035, .035, .8, C.woodL, { x: s * .22, y: .48, rz: s * .7 }); k.ball(.09, C.woodD, { x: s * .02 - s * .02, y: .24 });
    }
  },
  rv_lunch: k => {
    k.box(1, .5, .7, C.wood, { y: -.2, r: .06 });
    k.box(1.04, .1, .74, C.woodL, { y: .06, r: .03 });
    k.ball(.3, 0xe8a04c, { x: -.18, y: .24, sy: .7 });
    k.ball(.19, C.red, { x: .28, y: .22 });
    k.cyl(.02, .02, .14, C.woodD, { x: .28, y: .44 });
  },
  rv_boats: k => {
    k.lathe([[0, -.1], [.62, .06], [.72, .2], [.66, .2], [.5, .08]], C.wood, { y: -.45, sz: .6 });
    man(k, -.28, .1, .7);
    man(k, .28, .1, .7, C.teal);
    man(k, 0, .22, .8);
  },
  rv_crowbar: k => {
    k.cyl(.07, .07, 1.2, 0x5b6c78, { rz: -.7 });
    k.tor(.2, .07, 0x5b6c78, { x: .5, y: .36, arc: 2.4, rz: -.4 });
    k.box(.4, .34, .16, C.gold, { x: -.24, y: .3, r: .05 });
    k.tor(.13, .045, C.goldD, { x: -.24, y: .5, arc: Math.PI, rz: .3 });
  },
  rv_decoy: k => {
    k.box(.7, .85, .08, C.gold, { y: -.12, r: .08 });
    k.box(.78, .93, .05, C.cream, { y: -.12, z: -.04, r: .08 });
    k.ball(.25, 0xf0cfa0, { y: .42, sz: .35 });
    k.box(.08, .08, .04, C.ink, { x: .09, y: .45, z: .09, flat: 1 });
    k.box(.08, .08, .04, C.ink, { x: -.09, y: .45, z: .09, flat: 1 });
    k.box(.4, .1, .06, C.teal, { y: .2, z: .05, r: .03 });
    k.box(.1, .7, .4, C.woodD, { y: -.3, z: -.25, rx: .35 });
  },
  rv_soap: k => {
    k.box(.95, .4, .6, 0xf29ab2, { y: -.25, r: .16 });
    k.box(.6, .04, .3, 0xffd0dc, { y: -.03, r: .02 });
    for (const [x, y, r] of [[-.4, .2, .2], [.05, .36, .26], [.42, .15, .16], [.3, .58, .12]]) k.ball(r, 0xdff6fb, { x, y, z: .1 });
  },
  shields: k => {
    for (const x of [-.4, 0, .4]) {
      k.box(.42, .78, .1, x ? C.woodL : C.gold, { x, z: x ? -.05 : .1, r: .06 }); k.ball(.1, C.brass, { x, y: .06, z: x ? .02 : .17 });
    }
  },
  bombard: k => {
    k.cyl(.36, .3, .7, C.stoneD, { rz: .4, y: 0, x: .1 });
    k.cyl(.26, .26, .06, C.ink, { x: -.05, y: .35, rz: .4 });
    k.box(.9, .16, .5, C.woodD, { y: -.42, r: .05 });
    k.ball(.17, C.ink, { x: -.42, y: .5 });
  },
  fast: k => {
    for (const s of [-1, 1]) {
      k.box(.4, .5, .22, C.cream, { x: s * .3, y: -.05, r: .1 });
      for (let i = 0; i < 3; i++) k.box(.1, .34, .16, C.cream, { x: s * .3 + (i - 1) * .13, y: .32, r: .05 });
      k.box(.44, .16, .26, C.teal, { x: s * .3, y: -.34, r: .05 });
    }
  },
  ambush: k => {
    k.ball(.46, C.leaf, { x: -.2, y: -.12, seg: 9, rows: 7 });
    k.ball(.36, C.grass, { x: .3, y: -.2, seg: 8, rows: 6 });
    man(k, 0, .36, .62);
    k.ball(.4, C.grassD, { y: -.34, x: .05, z: .25, seg: 8, rows: 6 });
  },
  medic: k => {
    k.box(.95, .7, .4, C.cream, { r: .1 });
    k.box(.46, .15, .05, C.red, { z: .21, flat: 1 });
    k.box(.15, .46, .05, C.red, { z: .215, flat: 1 });
    k.tor(.2, .05, C.woodD, { y: .36, arc: Math.PI });
  },
  veterans: k => {
    man(k, 0, -.05, 1.1);
    k.lathe([[.28, 0], [.275, .1], [.16, .22], [0, .24]], C.brass, { y: .28 });
    k.cyl(.12, .12, .04, C.gold, { x: .12, y: -.22, z: .26, rx: 1.4 });
  },
  banner: k => {
    k.cyl(.05, .06, 1.4, C.woodD, { x: -.4 });
    k.box(.85, .6, .06, C.gold, { x: .06, y: .34, r: .04 });
    k.ball(.1, C.cream, { x: .06, y: .36, z: .04 });
    k.box(.3, .1, .05, C.cream, { x: .06, y: .2, z: .04, r: .02 });
    k.ball(.09, C.brass, { x: -.4, y: .74 });
  },
  titan: k => {
    man(k, .12, -.05, 1.15); man(k, -.45, -.36, .4, C.teal); k.lathe([[.29, 0], [.285, .1], [.17, .22], [0, .24]], C.brass, { x: .12, y: .29 });
  },
};
for (const [id, f] of Object.entries(toys)) TOYS[id] ??= f; // the last eight double as pictures on the mastery ladder
for (const id of ['shields', 'bombard', 'ambush', 'banner']) TOYS['rv_' + id] = toys[id];
