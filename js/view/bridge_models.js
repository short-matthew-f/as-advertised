// Everything on the Bridge that is built rather than drawn: booths, adverts, the cage, the stairs, evolved shots, and what each sea does to the deck.
import { T, Kit, C } from './base.js';
import { TOYS } from './models.js';

// ---------- upgrades as toys: read at a glance from the far end of the deck, and reused on cards and the mastery page ----------
Object.assign(TOYS, {
  quick: k => {
    for (const i of [-1, 0, 1]) {
      k.box(.17, .62, .2, i ? C.gold : 0xffe27a, { x: i * .36 + .1, y: .16, rz: .7, r: .04 });
      k.box(.17, .62, .2, i ? C.gold : 0xffe27a, { x: i * .36 + .1, y: -.22, rz: -.7, r: .04 });
    }
  },
  heavy: k => {
    k.lathe([[0, -.55], [.52, -.55], [.58, -.42], [.42, .1], [.3, .2], [0, .2]], C.stoneD, { seg: 18 });
    k.tor(.2, .075, C.brass, { y: .36, seg: 18 });
    k.box(.34, .16, .1, C.gold, { y: -.2, z: .46, r: .02, rx: -.2 });
  },
  split: k => {
    k.cyl(.09, .09, .55, C.woodL, { y: -.38 });
    for (const s of [-1, 1]) {
      k.cyl(.08, .08, .72, C.woodL, { x: s * .24, y: .14, rz: -s * .7 });
      k.cone(.19, .36, C.teal, { x: s * .56, y: .52, rz: -s * .7 });
    }
    k.ball(.13, C.teal, { y: -.1 });
  },
  bounce: k => {
    for (let i = 0; i < 4; i++) k.tor(.3, .05, C.stone, { y: -.5 + i * .15, rx: Math.PI / 2, seg: 16 });
    k.ball(.36, C.red, { y: .36, seg: 16, rows: 12 });
    k.tor(.36, .035, C.white, { y: .36, rx: 1.2, seg: 20 });
  },
  burn: k => {
    k.lathe([[0, -.55], [.3, -.48], [.44, -.18], [.34, .16], [.16, .42], [0, .72]], 0xf0702c, { seg: 14 });
    k.lathe([[0, -.5], [.2, -.42], [.27, -.18], [.18, .1], [0, .34]], 0xffd45a, { seg: 12, z: .22 });
    k.cone(.14, .4, 0xf0702c, { x: .34, y: .1, rz: -.3 });
    k.cone(.12, .34, 0xf0702c, { x: -.34, y: .02, rz: .35 });
  },
  chill: k => {
    k.box(.74, .74, .74, 0xa9e8fb, { ry: .5, rx: .2, r: .1 });
    k.box(.4, .4, .4, 0xe9fbff, { x: .5, y: -.35, z: .2, ry: .9, r: .07 });
    k.box(.1, .5, .05, C.white, { x: -.12, y: .1, z: .45, rz: .5, flat: 1 });
  },
  recruiter: k => {
    k.box(.9, 1.1, .08, C.cream, { r: .03 }); k.box(.62, .13, .04, C.red, { y: .38, z: .05, r: .02 });
    k.lathe([[0, 0], [.24, .01], [.2, .3], [0, .34]], C.gold, { y: -.42, z: .1 });
    k.ball(.17, C.skin, { y: .02, z: .14 }); k.cyl(.05, .05, .5, C.woodD, { y: -.6 });
  },
  medic: k => {
    k.box(.98, .72, .42, C.white, { r: .1 }); k.box(.46, .15, .06, C.red, { z: .22, r: .02 });
    k.box(.15, .46, .06, C.red, { z: .22, r: .02 });
    k.tor(.17, .045, C.dark, { y: .42, seg: 14, arc: Math.PI });
  },
  greeter: k => {
    k.box(.36, 1.1, .3, C.teal, { r: .08 }); k.box(1.1, .36, .3, C.teal, { r: .08 });
    k.box(.2, .8, .34, 0x9ff5ec, { r: .04 }); k.box(.8, .2, .34, 0x9ff5ec, { r: .04 });
  },
  drum: k => {
    k.cyl(.52, .52, .56, C.red, { seg: 20, y: -.1 }); k.cyl(.55, .55, .08, C.gold, { seg: 20, y: .2 });
    k.cyl(.55, .55, .08, C.gold, { seg: 20, y: -.38 }); k.cyl(.47, .47, .05, C.cream, { seg: 20, y: .25 });
    for (const s of [-1, 1]) { k.cyl(.035, .035, .8, C.woodL, { x: s * .2, y: .52, rz: s * 1 }); k.ball(.08, C.cream, { x: -s * .14, y: .33 }); }
  },
  locksmith: k => {
    k.tor(.26, .09, C.gold, { y: .34, seg: 18 }); k.box(.15, .82, .13, C.gold, { y: -.22, r: .03 });
    k.box(.3, .13, .13, C.gold, { x: .15, y: -.54, r: .03 });
    k.box(.24, .13, .13, C.gold, { x: .13, y: -.3, r: .03 });
  },
  level: k => {
    for (const i of [0, 1]) {
      k.box(.2, .66, .2, i ? C.gold : 0xffe27a, { x: .2, y: -.2 + i * .42, rz: .8, r: .05 });
      k.box(.2, .66, .2, i ? C.gold : 0xffe27a, { x: -.2, y: -.2 + i * .42, rz: -.8, r: .05 });
    }
  },
  toy: k => bigDoll(k, .42, -.62),
  third: k => {
    k.box(.16, 1, .16, C.red, { x: -.45, r: .04 }); k.box(.16, 1, .16, C.red, { x: .45, r: .04 });
    k.box(1.25, .3, .5, C.cream, { y: .5, r: .06 }); k.box(1.25, .1, .54, C.red, { y: .66, r: .04 });
    k.ball(.17, C.gold, { y: -.1 });
  },
  pickgun: k => {
    k.cyl(.12, .12, .9, 0xf27a8c, { x: -.3, rz: .35 }); k.cyl(.14, .1, .9, C.brass, { rz: 0 });
    k.cyl(.12, .12, .9, C.teal, { x: .3, rz: -.35 }); k.box(.8, .18, .24, C.woodD, { y: -.48, r: .05 });
  },
});
// A nursery doll the size of a shed. s is its scale, y where its feet are.
export function bigDoll(k, s = 1, y = 0) {
  const p = (v, o) => ({ ...o, x: (o.x || 0) * s, y: y + (o.y || 0) * s, z: (o.z || 0) * s, s: s * v });
  k.lathe([[0, 0], [.62, .02], [.7, .16], [.64, .7], [.42, 1.3], [0, 1.36]], C.teal, p(1, { seg: 18 }));
  k.ball(.58, C.skin, p(1, { y: 1.82, seg: 18, rows: 14 }));
  k.lathe([[.6, 0], [.62, .1], [.5, .42], [.2, .62], [0, .66]], C.red, p(1, { y: 1.94, seg: 18 })); k.ball(.13, C.gold, p(1, { y: 2.66 }));
  for (const q of [-1, 1]) {
    k.ball(.08, C.ink, p(1, { x: q * .2, y: 1.86, z: .53 }));
    k.ball(.12, 0xf0a08c, p(1, { x: q * .34, y: 1.66, z: .43 }));
    k.cyl(.13, .17, .8, C.teal, p(1, { x: q * .74, y: .92, rz: q * .5, seg: 10 }));
    k.ball(.18, C.skin, p(1, { x: q * .95, y: .56 }));
  }
  k.tor(.16, .03, C.ink, p(1, { y: 1.7, z: .52, arc: Math.PI, rz: Math.PI, seg: 10, tseg: 4 }));
  for (let i = 0; i < 3; i++) k.ball(.07, C.gold, p(1, { y: .4 + i * .3, z: .66 - i * .06 }));
  k.cyl(.06, .06, .4, C.brass, p(1, { y: .9, z: -.75, rx: Math.PI / 2 }));
  k.tor(.2, .06, C.brass, p(1, { x: .2, y: .9, z: -.98, seg: 12 }));
  k.tor(.2, .06, C.brass, p(1, { x: -.2, y: .9, z: -.98, seg: 12 }));
}
export const dollGeo = () => { const k = new Kit(); bigDoll(k); return k.geo(); };

// ---------- toll booths: three stalls across the deck. Awnings are tinted, so the one that evolves your gun can shine ----------
export function boothGeo() {
  const k = new Kit(), w = 3.3;
  for (const s of [-1, 1]) {
    k.box(.2, 3.3, .2, C.woodL, { x: s * (w / 2 - .1), y: 1.65, r: .05 }); k.ball(.2, C.gold, { x: s * (w / 2 - .1), y: 3.42 });
  }
  k.box(w - .1, .62, .16, C.cream, { y: 2.5, z: .1, r: .06 }); // the sign: the name is written on it every frame
  for (let i = 0; i < 6; i++)
    k.box(w / 6 - .01, .12, 1.3, i % 2 ? C.cream : C.white, { x: -w / 2 + (i + .5) * w / 6, y: 3.12, z: .12, rx: .42, r: .02, tint: i % 2 ? 0 : 1 });
  k.box(w - .3, .03, 3.4, C.white, { y: .02, z: 1.2, tint: 1, flat: 1 }); // carpet
  return k.geo();
}

// ---------- the advert that stands in your way ----------
export function boardGeo() {
  const k = new Kit(), w = 5, h = 3.1;
  for (const s of [-1, 1]) {
    k.box(.22, h + .5, .22, C.dark, { x: s * (w / 2 - .1), y: h / 2 + .1, r: .04 });
    k.box(.16, 1.4, .16, C.dark, { x: s * (w / 2 - .1), y: .6, z: -.55, rx: -.7, r: .03 });
  }
  k.box(w, .2, .26, C.dark, { y: .42, r: .05 }); k.box(w, .2, .26, C.dark, { y: h + .3, r: .05 });
  k.box(w - .1, h, .1, C.dark, { y: h / 2 + .35, z: -.04, flat: 1 }); return k.geo();
}
// line(x, words, size, y): never wider than the board, whatever the font turns out to be
const line = (x, t, size, y, c = '#fff', weight = 900) => {
  x.fillStyle = c; x.font = `${weight} ${size}px system-ui`; const w = x.measureText(t).width;
  if (w > 440) x.font = `${weight} ${Math.floor(size * 440 / w)}px system-ui`; x.fillText(t, 256, y);
};
const paper = (x, c) => { x.fillStyle = c; x.fillRect(0, 0, 512, 320); };
const ADS = [
  x => {
    paper(x, '#ffcf3f'); line(x, 'YOU WON!', 92, 108, '#d2403f');
    line(x, '(terms: you did not)', 38, 178, '#2b1626', 800); pill(x, 256, 256, 'CLAIM', '#1f9e63');
  },
  x => {
    paper(x, '#7a3fc0'); line(x, 'HUSKS NEAR YOU', 62, 90);
    line(x, 'want to chat', 80, 170, '#ffd45a'); pill(x, 256, 258, 'NO THANKS, YES', '#ff5a7d');
  },
  x => {
    paper(x, '#19a3d6'); line(x, '99% OFF', 92, 104); line(x, 'of something, somewhere', 40, 178, '#fff', 800); pill(x, 256, 256, 'HURRY', '#ff8a1f');
  },
  x => { paper(x, '#ff6f61'); line(x, 'Your bridge has', 66, 86); line(x, '3 VIRUSES', 88, 168); pill(x, 256, 258, 'SCAN BRIDGE', '#2b1626'); },
];
function pill(x, cx, cy, t, c) {
  x.font = '900 40px system-ui'; const w = x.measureText(t).width + 60;
  x.fillStyle = c; x.beginPath();
  x.roundRect(cx - w / 2, cy - 34, w, 68, 34); x.fill();
  x.fillStyle = '#fff'; x.fillText(t, cx, cy + 2);
}
const adCache = [];
export function adTexture(i) {
  i %= ADS.length; if (adCache[i]) return adCache[i];
  const cv = document.createElement('canvas'); cv.width = 512;
  cv.height = 320; const x = cv.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  ADS[i](x);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return adCache[i] = t;
}

export function cageGeo() {
  const k = new Kit(); k.box(2.5, .22, 2, C.woodD, { y: .62, r: .05 });
  k.box(2.5, .2, 2, C.woodD, { y: 2.35, r: .05 }); k.cone(.5, .5, C.brass, { y: 2.65, seg: 4 });
  k.tor(.2, .06, C.brass, { y: 2.98, seg: 12 });
  for (let i = 0; i < 6; i++) for (const z of [-.92, .92]) k.cyl(.05, .05, 1.6, C.brass, { x: -1.15 + i * .46, y: 1.5, z, seg: 6 });
  for (const x of [-1.15, 1.15]) for (const z of [-.45, 0, .45]) k.cyl(.05, .05, 1.6, C.brass, { x, y: 1.5, z, seg: 6 });
  for (const x of [-.9, .9]) k.cyl(.07, .07, 3.2, C.woodL, { x, y: .55, rx: Math.PI / 2, seg: 6 }); return k.geo();
}

// ---------- what flies. One rule for the whole deck: gold with a tail is yours, pink with spikes is his ----------
export function cometGeo() { // 1.5 long, flying towards -z
  const k = new Kit(); k.box(.21, .21, .42, C.white, { z: -.54, tint: 1, flat: 1 });
  k.cone(.12, 1.08, 0xb4b4b4, { z: .21, rx: Math.PI / 2, seg: 4, tint: 1 }); return k.geo();
}
export function harmGeo() {
  const k = new Kit(); k.ball(.24, C.white, { seg: 8, rows: 6, tint: 1 });
  for (let i = 0; i < 6; i++) k.cone(.09, .24, 0xd0d0d0, { x: Math.cos(i * 1.047) * .3, y: Math.sin(i * 1.047) * .3, rz: i * 1.047 - Math.PI / 2, seg: 5, tint: 1 });
  return k.geo();
}
export function poleGeo() { // one unit wide between the ends; the view stretches it to the crew. The thinner bars behind it are its tail
  const k = new Kit(); k.cyl(.12, .12, 1, C.white, { rz: Math.PI / 2, seg: 8, tint: 1 });
  [[.5, .09], [.95, .06], [1.4, .035]].forEach(([z, h], i) => k.box(.94 - i * .12, .02, h, 0xe0e0e0, { z, tint: 1, flat: 1 })); return k.geo();
}
export function poleArmGeo() {
  const k = new Kit(); k.box(.1, .1, 1.3, C.white, { tint: 1, flat: 1 });
  for (const z of [-.52, .52]) k.cyl(.08, .1, .24, 0x9ff5ec, { y: .15, z, seg: 6 }); return k.geo();
}
export function noteGeo() {
  const k = new Kit();
  k.tor(1, .1, C.white, { rx: -Math.PI / 2, arc: Math.PI * .62, rz: 0, ry: 0, seg: 16, tseg: 5, tint: 1 });
  const g = k.geo(); g.rotateY(Math.PI * .19);
  return g;
}
export const flakeGeo = () => {
  const k = new Kit(); for (let i = 0; i < 3; i++) k.box(.09, .56, .07, C.white, { rz: i * Math.PI / 3, tint: 1, flat: 1 }); return k.geo();
};
export const discGeo = () => new Kit().cyl(1, 1.08, .06, C.white, { seg: 18, y: .04, tint: 1 }).geo();

// ---------- bosses' props ----------
export function plateGeo() {
  const k = new Kit(); k.tor(.47, .07, C.white, { rx: Math.PI / 2, seg: 16, tseg: 5, tint: 1 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    k.box(.17, .15, .07, C.gold, { x: Math.cos(a) * .52, z: Math.sin(a) * .52, ry: -a + 1.57, flat: 1 });
  }
  return k.geo();
}
export function paperGeo() { // a block of small print, one unit wide
  const k = new Kit(); k.box(1, 2.1, .16, C.cream, { y: 1.1, r: .02 });
  for (let i = 0; i < 9; i++) k.box(i % 4 === 3 ? .5 : .9, .055, .02, 0x9a8a80, { x: i % 4 === 3 ? -.2 : 0, y: 1.98 - i * .2, z: .09, flat: 1 });
  return k.geo();
}
export function shardGeo() {
  const k = new Kit(); k.cone(.16, .62, 0xcdf4ff, { y: .3, seg: 5, rz: .12 });
  k.cone(.11, .4, 0xe9fbff, { x: .2, y: .2, seg: 5, rz: -.4 });
  k.cone(.09, .3, 0xcdf4ff, { x: -.17, y: .14, z: .06, seg: 5, rz: .5 }); return k.geo();
}

// a coin on the road. It stands up and spins
export function coinGeo() {
  const k = new Kit(); k.cyl(.36, .36, .1, C.gold, { rx: Math.PI / 2, seg: 14 });
  k.cyl(.25, .25, .13, 0xffe88f, { rx: Math.PI / 2, seg: 12 }); return k.geo();
}

// ---------- the way out ----------
export function stepGeo() {
  const k = new Kit(); k.box(9.2, .8, 1.56, C.white, { y: -.4, r: .05, tint: 1 });
  k.box(9.24, .1, .2, C.gold, { y: -.02, z: .68, r: .03 }); return k.geo();
}
export function bigDrumGeo() {
  const k = new Kit(); k.cyl(2, 2, 1.9, C.red, { y: 2.3, rx: Math.PI / 2, seg: 30 });
  for (const z of [-.95, .95]) {
    k.tor(2.02, .16, C.gold, { y: 2.3, z, seg: 30 });
    k.cyl(1.86, 1.86, .06, C.cream, { y: 2.3, z: z * 1.02, rx: Math.PI / 2, seg: 30 });
  }
  k.box(.4, 1.6, 2.2, C.woodD, { x: -1.7, y: .6, rz: -.35, r: .08 });
  k.box(.4, 1.6, 2.2, C.woodD, { x: 1.7, y: .6, rz: .35, r: .08 }); return k.geo();
}
export function flagGeo() {
  const k = new Kit(); k.cyl(.05, .05, 2.4, C.woodL, { y: 1.2, seg: 7 });
  k.box(1, .6, .05, C.teal, { x: .52, y: 2.02, r: .02 }); k.ball(.1, C.gold, { y: 2.44 });
  return k.geo();
}

// ---------- five seas, five decks. Same bridge, different day ----------
export const DECKS = [ // planks, lane paint (quiet: it must never look like a shot), what floats in the air
  { plank: [0xa97646, 0x9d6d40, 0xb27d4b, 0xa3723f], paint: 0xc7935a, air: null },
  { plank: [0xc4ab88, 0xb79d7a, 0xcfb794, 0xbda380], paint: 0xa98c68, air: 0xffd9a0 },
  { plank: [0xaebcc6, 0xa1b0bb, 0xbac7cf, 0xa7b6c0], paint: 0x5fa6c8, air: 0xffffff, gold: 0xf59a14 },
  { plank: [0x8d74a6, 0x80689a, 0x9a82b2, 0x866da0], paint: 0xb39ccb, air: 0xfff1d6 },
  { plank: [0x6f5560, 0x644c57, 0x7a5f69, 0x695059], paint: 0x97757c, air: 0xff8a3c },
];
export function sideA(r) { // the bigger thing that stands beside the rail now and then
  const k = new Kit();
  if (r === 0) {
    k.box(.8, .7, .8, C.wood, { y: .35, r: .05 }); k.box(.84, .1, .84, C.woodD, { y: .62, r: .02 });
    k.box(.84, .1, .84, C.woodD, { y: .1, r: .02 });
    k.box(.46, .4, .46, C.woodL, { x: .1, y: .92, z: .1, ry: .4, r: .04 });
  }
  if (r === 1) {
    k.box(.9, 2.2, .9, 0xd9a56b, { y: 1.1, r: .1, shade: .3 });
    k.box(1.1, .25, 1.1, 0xf0cf97, { y: 2.25, r: .06 }); k.cyl(.04, .04, 1.5, C.woodD, { y: 3, seg: 6 });
    k.box(.9, .5, .04, 0xd2503f, { x: .46, y: 3.45, r: .02 });
  }
  if (r === 2) {
    k.ball(.62, C.white, { y: .5 }); k.ball(.44, C.white, { y: 1.3 });
    k.ball(.3, C.white, { y: 1.9 }); k.cone(.08, .4, 0xf0862e, { y: 1.9, z: .4, rx: Math.PI / 2, seg: 6 });
    k.box(.62, .12, .62, 0x3a6f92, { y: 1.52, r: .04 }); k.ball(.05, C.ink, { x: .1, y: 2, z: .27 });
    k.ball(.05, C.ink, { x: -.1, y: 2, z: .27 });
  }
  if (r === 3) {
    for (let i = 0; i < 9; i++)
      k.box(.95 - (i % 3) * .06, .2, 1.1, i % 4 === 2 ? C.lilac : C.cream, { x: Math.sin(i * 2.3) * .1, y: .1 + i * .21, ry: Math.sin(i * 1.7) * .25, flat: 1 });
    k.box(.5, .1, .14, C.red, { y: 2.03, ry: .4, r: .03 });
  }
  if (r === 4) {
    k.box(.2, 3, .2, C.dark, { x: -.8, y: 1.4, rz: .1, r: .03 });
    k.box(.2, 2.2, .2, C.dark, { x: .8, y: 1, rz: -.16, r: .03 });
    k.box(2, 1.1, .1, 0x5b4a56, { y: 2.2, rz: .16, r: .03 });
    k.box(1.2, .16, .12, C.red, { y: 2.35, z: .02, rz: .16, r: .02 });
  }
  return k.geo();
}
export function sideB(r) { // the light
  const k = new Kit(), glow = [0xffe2a0, 0xffd27a, 0xcdf4ff, 0xd9b8ff, 0xff9a4a][r];
  if (r === 4) {
    k.cyl(.1, .14, 1.4, C.dark, { y: .7, seg: 7 });
    k.lathe([[.1, 0], [.45, .1], [.52, .4], [.4, .4], [.36, .16], [0, .14]], C.dark, { y: 1.35, seg: 12 });
    k.lathe([[0, 0], [.32, .06], [.26, .3], [.1, .62], [0, .8]], glow, { y: 1.55, seg: 9 }); return k.geo();
  }
  k.cyl(.09, .12, 2.1, r === 2 ? 0x6d86a0 : C.dark, { y: 1.05, seg: 8 });
  k.box(.7, .09, .09, C.dark, { x: -.3, y: 2.05 }); k.box(.34, .42, .34, glow, { x: -.58, y: 1.76, r: .05 });
  k.cone(.3, .2, r === 2 ? C.white : C.dark, { x: -.58, y: 2.04, seg: 4, ry: .785 });
  if (r === 2) for (const x of [-.4, -.1, .15]) k.cone(.05, .3, 0xcdf4ff, { x, y: 1.86, rx: Math.PI, seg: 5 });
  return k.geo();
}
export function postGeo(r) {
  const k = new Kit();
  k.box(.4, 1.1, .4, [C.woodD, 0xb27a48, 0x7c8b9c, 0x6a4d70, 0x5b4a56][r], { y: .4, flat: 1 });
  if (r === 2) k.ball(.33, C.white, { y: 1.02, sy: .7, seg: 8, rows: 5 })
  else if (r === 4) k.cone(.24, .5, 0x7a5a5c, { y: 1.16, seg: 4, ry: .785 });
  else k.ball(.27, [C.cream, C.gold, 0, C.lilac][r], { y: 1.06, seg: 8, rows: 5 });
  return k.geo();
}
// What comes down on the red ground: somebody's enormous rubber stamp.
export function stampGeo() {
  const k = new Kit(); k.box(3.5, .5, 3.5, 0x7a1f3c, { y: .25, r: .1 });
  k.box(3.7, .5, 3.7, C.wood, { y: .72, r: .14 });
  k.lathe([[1.1, 0], [.5, .5], [.42, 1.5], [.8, 2.1], [.85, 2.6], [.5, 3], [0, 3.1]], C.woodD, { y: .9, seg: 18 });
  k.tor(.8, .1, C.gold, { y: 1.15, rx: Math.PI / 2, seg: 20 }); return k.geo();
}
// Hazard ground: stripes and a hard edge, so it reads as "not here" even at a glance.
export function stripes(dark = '#0000') {
  const cv = document.createElement('canvas'); cv.width = 128;
  cv.height = 256; const x = cv.getContext('2d');
  x.fillStyle = '#ffffff88'; x.fillRect(0, 0, 128, 256);
  x.strokeStyle = '#ffffff'; x.lineWidth = 15;
  for (let i = -6; i < 10; i++) { x.beginPath(); x.moveTo(-20, i * 48); x.lineTo(148, i * 48 + 84); x.stroke(); } x.lineWidth = 12;
  x.strokeRect(5, 5, 118, 246); const t = new T.CanvasTexture(cv);
  t.colorSpace = T.NoColorSpace; return t;
}

// ---------- cheap people ----------
// A flood is 300 husks and a crew is 96. The dolls used elsewhere cost 466 triangles each and as many again for the shadow,
// so this deck has its own: same shape and size, flat eyes, and one plain cone (`shadeGeo`) to throw everybody's shadow.
const BODY = [[.27, 0], [.3, .07], [.2, .5], [.1, .62]];
export function crewGeo() {
  const k = new Kit(); k.lathe(BODY, 0xd9d9d9, { seg: 8, tint: 1 }); k.ball(.25, C.white, { y: .8, seg: 8, rows: 6, tint: 1 });
  k.cyl(.18, .21, .1, C.teal, { y: .57, seg: 8 }); k.box(.08, .5, .08, C.woodD, { x: .31, y: .42, z: .1, rx: .5, flat: 1 });
  for (const s of [-1, 1]) k.box(.06, .085, .03, C.ink, { x: s * .09, y: .82, z: .235, flat: 1 });
  return k.geo();
}
export function huskGeo(kind) {
  const k = new Kit(); k.lathe(BODY, 0xcfcfcf, { seg: 7, tint: 1, shade: .35 }); k.ball(.235, C.white, { y: .76, seg: 7, rows: 5, tint: 1 });
  for (const [s, r] of [[1, .12], [-1, .1]]) k.box(r, r, .05, C.ink, { x: s * .092, y: .785, z: .205, rz: .78, flat: 1 });
  if (kind === 'grunt') k.box(.12, .03, .04, C.ink, { y: .665, z: .215, flat: 1 });
  if (kind === 'runner') k.cone(.2, .34, C.white, { y: 1.02, rx: -.5, z: -.08, seg: 6, tint: 1 });
  if (kind === 'shield') {
    k.box(.58, .64, .09, C.woodD, { y: .4, z: .36, flat: 1 }); k.box(.22, .22, .1, C.white, { y: .4, z: .39, tint: 1, flat: 1 });
  }
  return k.geo();
}
export const shadeGeo = () => new Kit().cyl(.2, .29, 1, C.white, { y: .5, seg: 5, flat: 1 }).geo();
