import { C } from '../core/kit.js'; import { S } from '../core/save.js';
// Hats do nothing. That is the point of hats. Each builder works in doll space: head centre 0.8 high, radius 0.25.
export const HATS = {
  none: ['Bare wood', 0, () => { }], paper: ['Paper hat', 0, 60, 'Reach 60'], pot: ['Brass pot', 0, 2600, 'Reach 2,600'], crown: ['Crown and cape', 0, 46000, 'Reach 46,000'], regal: ['The works', 0, 720000, 'Reach 720,000'],
  cone: ['Traffic cone', 120, k => { k.box(.5, .05, .5, 0xe8662c, { y: 1.0, r: .02 }); k.cone(.2, .5, 0xe8662c, { y: 1.27, seg: 14 }); k.cyl(.115, .14, .1, C.white, { y: 1.24, seg: 14 }); }],
  lamp: ['Lampshade', 160, k => { k.lathe([[.36, 0], [.2, .34], [0, .35]], 0xf0d9a8, { y: .9, seg: 14 }); k.tor(.355, .018, C.brass, { y: .91, rx: Math.PI / 2, seg: 18, tseg: 4 }); k.ball(.045, C.brass, { y: 1.28 }); }],
  prop: ['Propeller cap', 220, k => { k.lathe([[.262, 0], [.24, .1], [.13, .2], [0, .23]], C.red, { y: .9, seg: 14 }); k.box(.3, .03, .2, C.teal, { y: .92, z: .3, r: .01 }); k.cyl(.014, .014, .12, C.dark, { y: 1.17 }); k.box(.62, .02, .1, C.gold, { y: 1.24, ry: .5, r: .008 }); }],
  cactus: ['Small cactus', 300, k => { k.cyl(.15, .12, .13, 0xb8623c, { y: 1.08 }); k.cyl(.1, .1, .3, 0x5d8a55, { y: 1.28, seg: 9 }); k.ball(.1, 0x5d8a55, { y: 1.43, seg: 9 }); k.cyl(.045, .045, .14, 0x5d8a55, { x: .15, y: 1.32, seg: 7 }); k.ball(.05, C.pink, { y: 1.53 }); }],
  tea: ['Teapot', 420, k => { k.ball(.22, C.cream, { y: 1.2, sy: .85, seg: 14, rows: 10 }); k.cyl(.11, .13, .05, C.teal, { y: 1.37 }); k.ball(.045, C.teal, { y: 1.42 }); k.cyl(.035, .06, .24, C.cream, { x: .27, y: 1.24, rz: -.9, seg: 8 }); k.tor(.1, .025, C.cream, { x: -.24, y: 1.2, seg: 12 }); }],
  halo: ['Halo', 600, k => { k.tor(.24, .035, 0xffe9a0, { y: 1.28, rx: Math.PI / 2 - .15, seg: 22, tseg: 6 }); }],
  gull: ['Gull, asleep', 800, k => { k.ball(.17, C.white, { y: 1.12, sx: .85, sy: .75, sz: 1.35, seg: 12 }); k.ball(.095, C.white, { y: 1.26, z: .2, seg: 10 }); k.cone(.03, .1, C.gold, { y: 1.25, z: .32, rx: 1.57, seg: 6 }); for (const s of [-1, 1]) k.box(.05, .1, .32, 0xc9ced2, { x: s * .14, y: 1.13, z: -.03, r: .02 }); }],
  jar: ['Empty jar', 1100, k => { k.cyl(.3, .3, .5, C.glass, { y: 1.18, seg: 16 }); k.cyl(.31, .31, .08, C.brass, { y: 1.46, seg: 16 }); }],
  advert: ['Popup', 1600, k => { k.box(.62, .4, .07, C.white, { y: 1.28, r: .03 }); k.box(.5, .15, .08, 0x1677ff, { y: 1.21, z: .005, r: .02 }); k.box(.07, .07, .08, 0x888888, { x: .24, y: 1.41, z: .005, r: .02 }); k.cyl(.02, .02, .12, C.dark, { y: 1.06 }); }],
  kevin: ['Kevin', 2400, k => { k.lathe([[0, 0], [.13, .005], [.15, .04], [.14, .1], [.1, .25], [.065, .3], [0, .31]], C.gold, { y: 1.02, seg: 12 }); k.ball(.12, 0xffd257, { y: 1.42, seg: 12, rows: 9 }); for (const s of [-1, 1]) k.ball(.017, C.ink, { x: s * .042, y: 1.43, z: .108, seg: 6, rows: 4 }); }],
  tower: ['Everybody', 6000, k => { for (let i = 0; i < 4; i++) { k.lathe([[0, 0], [.13, .005], [.15, .04], [.14, .1], [.1, .25], [.065, .3], [0, .31]], [C.gold, C.teal, C.plum, C.lilac][i], { y: 1.02 + i * .5, seg: 10 }); k.ball(.12, 0xf0cfa0, { y: 1.42 + i * .5, seg: 10, rows: 8 }); for (const s of [-1, 1]) k.ball(.017, C.ink, { x: s * .042, y: 1.43 + i * .5, z: .108, seg: 6, rows: 4 }); } }],
};
export const RANKED = ['none', 'paper', 'pot', 'crown', 'regal'];
export const owns = h => RANKED.includes(h) ? (S.maxNumber || S.number) >= (typeof HATS[h][2] === 'number' ? HATS[h][2] : 0) : (S.hats || []).includes(h);
export const rankFor = n => n >= 720000 ? 4 : n >= 46000 ? 3 : n >= 2600 ? 2 : n >= 60 ? 1 : 0;
