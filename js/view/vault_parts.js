// Everything the Vault is made of: the board, its pins, the pot, the bells, the shaft wall, and small toys for the cards.
import { T, Kit, C } from './base.js';
import { TOYS } from './models.js';
import { THING, lipsOf } from '../sim/vault.js';
export const TINT = { L: 0xff5a14, W: 0x3f96f5, G: 0xffb92e, P: 0x9ad62f, S: 0x77787c };
const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // a tune that cannot sound wrong
export const note = i => 2 ** (NOTE[Math.min(NOTE.length - 1, Math.max(0, i | 0))] / 12);
const KEY = C.prize, STEEL = 0x8fa3ad, SLIDE = 0x9a5fd0;

// ---------- the board ----------
// Returns a group with everything that never moves, plus one mesh for each pin and each cracked wall.
export function boardMesh(B, marked) {
  const G = new T.Group(), k = new Kit(), xs = B.walls.flatMap(w => [w[0], w[2]]), ys = B.walls.flatMap(w => [w[1], w[3]]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), cx = (x0 + x1) / 2, w = x1 - x0;
  k.box(w + 2.4, y1 + 3, .5, marked ? 0x9c2f3c : 0x8a5b3a, { x: cx, y: y1 / 2, z: -1.15, r: .2 });
  k.box(w + 1, y1 + 1.4, .2, marked ? 0xf0c4ac : 0xe7cfa2, { x: cx, y: y1 / 2 + .1, z: -.86, r: .1 });
  for (const x of [x0 - .85, x1 + .85]) for (const y of [-.95, y1 + .95]) k.ball(.26, C.brass, { x, y, z: -.88, seg: 10, rows: 6 });
  const cracked = new Set(B.cracks || []), cracks = {};
  B.walls.forEach((q, i) => { if (!cracked.has(i)) bar(k, q, .56, 1.7, C.stoneD, .14); });
  for (const i in B.slide || {}) rail(k, B.pins[i], B.slide[i]);
  const lips = lipsOf(B); for (const l of lips) if (l.pin < 0) lip(k, l.x, (l.y0 + l.y1) / 2, l.y1 - l.y0, 1, C.stoneD);
  G.add(k.mesh());
  for (const i of cracked) { const m = crackMesh(B.walls[i]); cracks[i] = m; G.add(m); }
  const pins = B.pins.map((p, i) => { const m = B.slide?.[i] ? sliderMesh(p) : pinMesh(p, { x0, x1, y1, mid: cx }, (B.locks || []).includes(i), lips.filter(l => l.pin === i)); G.add(m); return m; });
  return { G, pins, cracks, lips, x0, x1, y1, cx, w };
}
// The raised end that keeps lava on its shelf. On a pin it is made of the same brass, bent up from it: it goes when the pin goes, and should look like it.
function lip(k, x, y, h, up = 1, color = C.brass) { k.box(.4, h, 1.3, color, { x, y, r: .1 }); k.ball(.3, color, { x, y: y + up * h / 2, seg: 10, rows: 6 }); k.box(.9, .34, 1.1, color, { x, y: y - up * h / 2 + up * .12, r: .1 }); }
const len = q => Math.hypot(q[2] - q[0], q[3] - q[1]);
function bar(k, q, h, d, color, r, o = {}) { k.box(len(q) + h, h, d, color, { x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2, rz: Math.atan2(q[3] - q[1], q[2] - q[0]), r, ...o }); }
// A wall that a blast will break: pale plaster with a dark zigzag all the way along.
function crackMesh(q) {
  const k = new Kit(), l = len(q), a = Math.atan2(q[3] - q[1], q[2] - q[0]), cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2; bar(k, q, .56, 1.5, 0xe9dcc0, .1);
  const n = Math.max(3, Math.round(l / .8));
  for (let i = 0; i < n; i++) { const u = -l / 2 + (i + .5) * l / n, s = i % 2 ? 1 : -1; k.box(l / n * 1.25, .12, .06, C.ink, { x: cx + Math.cos(a) * u, y: cy + Math.sin(a) * u, z: .77, rz: a + s * .62, flat: 1 }); }
  return k.mesh();
}
// Where the ring of a pin is. Outside the frame if the pin ends there. Otherwise on the pin itself, in front of everything:
// a ring in the room next door, in somebody else's lava or behind a wall belongs to nobody. dir: which way it comes out.
export function ringAt(p, F) {
  const flat = Math.abs(p[2] - p[0]) > Math.abs(p[3] - p[1]), l = Math.hypot(p[2] - p[0], p[3] - p[1]), left = flat && (p[0] + p[2]) / 2 < F.mid;
  const out = flat ? (left ? Math.min(p[0], p[2]) < F.x0 + .3 : Math.max(p[0], p[2]) > F.x1 - .3) : Math.max(p[1], p[3]) > F.y1 - .3;
  return { flip: left, out, at: out ? l + 2.1 : l / 2 };
}
// A pin with its ring. A locked one is steel and has a padlock instead.
function pinMesh(p, F, locked, lips = []) {
  const q = new Kit(), dx = p[2] - p[0], dy = p[3] - p[1], l = Math.hypot(dx, dy), color = locked ? STEEL : C.brass, { flip, out, at } = ringAt(p, F), z = out ? 0 : 1.05;
  q.cyl(.2, .2, out ? l + 1.7 : l, color, { x: out ? l / 2 + .75 : l / 2, rz: Math.PI / 2, seg: 10 }); if (!out) q.cyl(.3, .3, 1, color, { x: at, z: .5, rx: Math.PI / 2, seg: 12 }); // the stem that carries the ring q.cone(.2, .4, color, { x: -.28, rz: Math.PI / 2, seg: 10 });
  if (locked) { q.box(1.35, 1.25, .7, KEY, { x: at, z: z + .1, r: .16 }); q.ball(.2, C.ink, { x: at, y: .1, z: z + .46, seg: 8, rows: 6 }); q.box(.12, .4, .1, C.ink, { x: at, y: -.16, z: z + .46, flat: 1 }); q.tor(.4, .12, STEEL, { x: at, y: .66, z, seg: 14, tseg: 6, arc: Math.PI }); for (let i = 0; i < 3; i++) q.box(.24, .52, .52, KEY, { x: l * (.25 + i * .25), r: .08 }); }
  else { if (!out) q.cyl(.6, .6, .12, 0x6b4326, { x: at, z: z - .1, rx: Math.PI / 2, seg: 20 }); q.tor(out ? .62 : .66, .17, C.gold, { x: at, z, seg: 18, tseg: 8 }); }
  const s = flip ? -1 : 1; for (const l of lips) lip(q, s * (l.x - (flip ? p[2] : p[0])), s * ((l.y0 + l.y1) / 2 - p[1]), l.y1 - l.y0, s); // pins that carry lava lie flat, and run from left to right
  const m = q.mesh();
  m.position.set(flip ? p[2] : p[0], flip ? p[3] : p[1], .25); m.rotation.z = Math.atan2(dy, dx) + (flip ? Math.PI : 0);
  const a = m.rotation.z; m.userData = { bx: m.position.x, by: m.position.y, dx: Math.cos(a), dy: Math.sin(a), rx: m.position.x + Math.cos(a) * at, ry: m.position.y + Math.sin(a) * at, l, locked, out };
  return m;
}
// A sliding pin never leaves the board. Violet, with a knob in the middle and arrows both ways, on a dark rail that shows where it can go.
function sliderMesh(p) {
  const q = new Kit(), l = len(p); q.box(l - .1, .42, 1.3, SLIDE, { r: .14 }); q.cyl(.62, .62, .5, C.gold, { z: .8, rx: Math.PI / 2, seg: 20 }); q.cyl(.44, .44, .56, SLIDE, { z: .8, rx: Math.PI / 2, seg: 18 });
  for (const s of [-1, 1]) q.cone(.42, .62, C.cream, { x: s * (l / 2 - 1.1), z: .72, rz: -s * Math.PI / 2, seg: 3 });
  const m = q.mesh(); m.position.set((p[0] + p[2]) / 2, (p[1] + p[3]) / 2, .2); m.rotation.z = Math.atan2(p[3] - p[1], p[2] - p[0]); m.userData = { slide: 1, l }; return m;
}
function rail(k, a, b) {
  const x0 = Math.min(a[0], a[2], b[0], b[2]), x1 = Math.max(a[0], a[2], b[0], b[2]), y = a[1]; k.box(x1 - x0, .16, .12, 0x4b3560, { x: (x0 + x1) / 2, y, z: -.72, flat: 1 });
  for (let x = x0 + .7; x < x1 - .3; x += 1.05) k.box(.42, .36, .06, 0x7a5a9c, { x, y, z: -.72, flat: 1 });
}

// ---------- things that move ----------
export const bombGeo = () => { const k = new Kit(), r = THING.bomb; k.ball(r, 0x2c2833, { seg: 18, rows: 12 }); k.tor(r * .99, .07, C.red, { rx: Math.PI / 2, seg: 22, tseg: 5 }); k.cyl(.24, .28, .22, C.brass, { y: r + .04, seg: 12 }); k.cyl(.06, .06, .34, C.cream, { y: r + .26, rz: .35, seg: 6 }); k.ball(.13, 0xff7a2a, { x: -.07, y: r + .44, seg: 8, rows: 6 }); k.ball(.13, C.white, { x: -.3, y: .34, z: r * .82, seg: 8, rows: 6 }); return k.geo(); };
export const keyGeo = () => { const k = new Kit(); k.tor(.4, .16, KEY, { x: -.42, seg: 18, tseg: 8 }); k.cyl(.14, .14, 1.15, KEY, { x: .45, rz: Math.PI / 2, seg: 10 }); k.box(.16, .42, .2, KEY, { x: .62, y: -.24, r: .04 }); k.box(.16, .52, .2, KEY, { x: .92, y: -.28, r: .04 }); return k.geo(); };
export const bellGeo = () => { const k = new Kit(); k.lathe([[0, 1], [.3, .97], [.5, .7], [.56, .2], [.8, -.12], [.82, -.24], [0, -.2]], C.white, { seg: 18, tint: 1, shade: .25 }); k.ball(.2, C.ink, { y: -.3, seg: 10, rows: 6 }); k.tor(.16, .06, C.brass, { y: 1.08, seg: 12, tseg: 5 }); return k.geo(); };
// Up to three bells in a row over the board, as near the middle as the rings of the top pins and the two x2 signs allow.
export function bellSpots(bd, n, marked) {
  const rings = bd.pins.map(m => m.userData).filter(u => u.out && u.ry > bd.y1).map(u => u.rx), want = i => bd.cx + (i - (n - 1) / 2) * 2.5, edge = marked ? 3 : .8;
  if (!rings.some(x => Array.from({ length: n }, (_, i) => want(i)).some(q => Math.abs(q - x) < 1.8))) return Array.from({ length: n }, (_, i) => want(i));
  const free = []; for (let x = bd.x0 + edge; x <= bd.x1 - edge; x += .25) if (rings.every(r => Math.abs(r - x) >= 1.8)) free.push(x);
  let best = null, least = 1e9;
  const go = (i, from, list, cost) => { if (cost >= least) return; if (i === n) { best = list; least = cost; return; } for (let k = from; k < free.length; k++) if (!i || free[k] - list[i - 1] >= 2) go(i + 1, k + 1, [...list, free[k]], cost + Math.abs(free[k] - want(i))); };
  go(0, 0, [], 0); return best || Array.from({ length: n }, (_, i) => want(i));
}
// A flame no bigger than a head, orange with a pale heart.
export const flameGeo = () => { const k = new Kit(); k.lathe([[0, -.16], [.3, -.08], [.42, .16], [.36, .42], [.16, .8], [0, 1.15]], 0xff7d1a, { seg: 12 }); k.lathe([[0, -.02], [.2, .14], [.14, .36], [0, .62]], 0xffe88a, { seg: 10, z: .3 }); return k.geo(); };
export function potMesh() { // an iron belly with a brass rim, on two stout handles
  const k = new Kit(); k.lathe([[0, 0], [1.5, .02], [2.2, .55], [2.5, 1.5], [2.42, 2.4], [2.1, 3], [2.16, 3.2]], 0x3b3444, { seg: 28, shade: .25 }); k.tor(2.18, .22, C.brass, { y: 3.2, rx: Math.PI / 2, seg: 30, tseg: 8 }); k.cyl(2.02, 2.02, .1, C.goldD, { y: 2.72, seg: 24 }); k.tor(2.44, .1, C.brass, { y: 2.2, rx: Math.PI / 2, seg: 28, tseg: 6 });
  for (const s of [-1, 1]) { k.tor(.62, .16, C.brass, { x: s * 2.75, y: 2.3, seg: 16, tseg: 7 }); k.box(.4, .5, .5, 0x2b2532, { x: s * 1.3, y: -.1, r: .1 }); }
  return k.mesh();
}
// The wall of the shaft: big riveted plates, one light course in every four so you can feel yourself going down.
export function shaftMesh(R, rows = 20) {
  const k = new Kit(), c = new T.Color(), dark = new T.Color(0x141722), base = new T.Color(R.sea).lerp(new T.Color(R.top), .18);
  for (let r = 0; r < rows; r++) for (let q = -3; q <= 3; q++) {
    const s = ((q * 7 + r * 13) % 5 + 5) % 5; c.copy(base).lerp(dark, .4 + s * .04); if (r % 4 === 0) c.lerp(base, .3);
    k.box(6.8, 5.8, .5, c.getHex(), { x: q * 7 + (r % 2 ? 3.5 : 0), y: r * 6, z: 0, r: .22 });
    for (const u of [-2.9, 2.9]) for (const v of [-2.4, 2.4]) k.box(.34, .34, .2, 0x8a7a52, { x: q * 7 + (r % 2 ? 3.5 : 0) + u, y: r * 6 + v, z: .28, flat: 1 });
  }
  return k.mesh(undefined, { cast: false });
}
// What the pot stands on, and the two ropes the whole lift hangs from.
export function liftMesh() { const k = new Kit(); k.box(9.4, .5, 7, C.wood, { y: -.55, z: -1.5, r: .14 }); k.box(9.8, .3, .5, C.woodD, { y: -.6, z: 2, r: .1 }); for (const s of [-1, 1]) { k.cyl(.12, .12, 60, 0xd9c08a, { x: s * 4.3, y: 29.6, z: -4, seg: 6 }); k.tor(.3, .1, C.brass, { x: s * 4.3, y: -.1, z: -4, seg: 12, tseg: 5 }); } return k.mesh(undefined, { cast: false }); }

// The board itself, flat and sharp, for the card: you may look before you choose.
const hex = c => '#' + c.toString(16).padStart(6, '0');
export function boardPic(B, marked) {
  const xs = B.walls.flatMap(w => [w[0], w[2]]), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...B.walls.flatMap(w => [w[1], w[3]])), Y = y => y1 - y, out = [];
  const line = (q, w, c, o = '') => out.push(`<line x1="${q[0]}" y1="${Y(q[1])}" x2="${q[2]}" y2="${Y(q[3])}" stroke="${hex(c)}" stroke-width="${w}" stroke-linecap="round" ${o}/>`), dot = (x, y, r, c, o = '') => out.push(`<circle cx="${x}" cy="${Y(y)}" r="${r}" fill="${hex(c)}" ${o}/>`);
  const frame = [x0 - 1.7, -1.7, x1 - x0 + 3.4, y1 + 3.4];
  out.push(`<rect x="${frame[0] + .3}" y="${frame[1] + .3}" width="${frame[2] - .6}" height="${frame[3] - .6}" rx="1" fill="${hex(marked ? 0x9c2f3c : 0x8a5b3a)}"/><rect x="${x0 - .4}" y="-.4" width="${x1 - x0 + .8}" height="${y1 + .8}" fill="${hex(marked ? 0xf6d5c2 : 0xf3dfb8)}"/>`);
  for (const f of B.fill) out.push(`<rect x="${f[1]}" y="${Y(f[4])}" width="${f[3] - f[1]}" height="${f[4] - f[2]}" rx=".5" fill="${hex(TINT[f[0]])}" ${f[0] === 'P' ? 'opacity=".75"' : ''}/>`);
  for (const l of lipsOf(B)) line([l.x, l.y0, l.x, l.y1], .5, l.pin < 0 ? C.stoneD : C.goldD);
  B.walls.forEach((w, i) => { const c = (B.cracks || []).includes(i); line(w, .6, c ? 0xcdbb92 : C.stoneD); if (c) line(w, .22, C.ink, 'stroke-dasharray=".5 .7"'); });
  for (const i in B.slide || {}) line(B.slide[i], .3, SLIDE, 'stroke-dasharray=".6 .7" opacity=".8"');
  B.pins.forEach((p, i) => line(p, .5, B.slide?.[i] ? SLIDE : (B.locks || []).includes(i) ? 0x1aa99d : C.goldD));
  for (const b of B.bombs || []) { dot(b[0], b[1], .95, C.ink); dot(b[0] + .3, b[1] + 1.1, .28, 0xff7a2a); }
  if (B.key) { const [x, y] = B.key; out.push(`<circle cx="${x - .5}" cy="${Y(y)}" r=".5" fill="none" stroke="#1aa99d" stroke-width=".35"/>`); line([x, y, x + 1.1, y], .35, 0x1aa99d); line([x + .8, y, x + .8, y - .5], .3, 0x1aa99d); }
  const doll = (x, y, c, h) => { out.push(`<path d="M${x - .75} ${Y(y)}q.1-1.3.75-1.4q.65.1.75 1.400z" fill="${hex(c)}"/>`); dot(x, y + 1.75, .62, h); };
  doll(...B.hero, C.gold, C.skin); for (const h of B.husks || []) doll(...h, C.plum, 0xb45a90);
  return `<svg class="vb" viewBox="${frame.map(v => Math.round(v * 100) / 100).join(' ')}" aria-hidden="true">${out.join('')}</svg>`;
}
// One ring for every pin on the board, the deadly ones red with a cross: how much can go wrong, at a glance.
export function ringRow(n, bad) {
  const one = i => { const x = 12 + i * 22, d = i < bad; return `<circle cx="${x}" cy="12" r="7.500" fill="${d ? '#c8313f' : 'none'}" stroke="${d ? '#8d1f2c' : '#e0a02c'}" stroke-width="3"/>${d ? `<path d="M${x - 3} 9l6 6m0-6l-6 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>` : ''}`; };
  return `<svg class="vr" viewBox="0 0 ${n * 22 + 2} 24" style="width:${n * 22 + 2}px" aria-hidden="true">${Array.from({ length: n }, (_, i) => one(i)).join('')}</svg>`;
}
// The chest at the very bottom: what falls out of the cups is yours.
export function chestMesh() {
  const k = new Kit(); k.box(13, .5, 6, C.woodD, { y: .25, r: .15 }); k.box(13, 4.2, .6, C.wood, { y: 2.2, z: 2.8, r: .2 }); k.box(13, 4.8, .6, C.woodD, { y: 2.5, z: -2.8, r: .2 }); for (const s of [-1, 1]) k.box(.6, 4.2, 5.6, C.wood, { x: s * 6.3, y: 2.2, r: .2 });
  for (const x of [-5, 5]) k.box(.9, 4.4, .3, C.brass, { x, y: 2.2, z: 3.1, r: .08 }); k.box(13.2, .55, .5, C.brass, { y: 4.15, z: 2.9, r: .12 }); k.box(12.2, .3, 5, C.goldD, { y: 2.6, flat: 1 });
  return k.mesh();
}

// ---------- toys ----------
const cup = (k, x, c, h = .5) => { k.box(.05, h, .3, c, { x: x - .2 }); k.box(.05, h, .3, c, { x: x + .2 }); k.box(.45, .05, .3, c, { x, y: -h / 2 }); }, coins = (k, n, x, y, w = .1) => { for (let i = 0; i < n; i++) k.cyl(.15, .15, .06, C.gold, { x: x + ((i * 7) % 3 - 1) * w, y: y + i * .07, rx: .25, seg: 14 }); };
Object.assign(TOYS, { // the eight rungs of the mastery ladder
  handful: k => { for (let i = 0; i < 4; i++) { k.ball(.2, i === 3 ? C.prize : C.woodL, { x: -.45 + i * .3, y: -.1 + (i % 2) * .16, seg: 12, rows: 8 }); k.tor(.1, .035, C.brass, { x: -.45 + i * .3, y: .1 + (i % 2) * .16, rx: 1.57, seg: 10, tseg: 5 }); } },
  kind: k => { cup(k, -.3, C.stone); cup(k, .3, C.prize); coins(k, 3, .3, -.18, .05); },
  net: k => { cup(k, 0, C.stoneD, .7); for (let i = -1; i < 2; i++) { k.box(.03, .4, .03, C.cream, { x: i * .12, z: .1, rz: .7, flat: 1 }); k.box(.03, .4, .03, C.cream, { x: i * .12, z: .1, rz: -.7, flat: 1 }); } coins(k, 2, 0, .06, .05); },
  insure: k => { k.lathe([[0, -.5], [.35, -.45], [.45, -.1], [.36, .16]], 0x3b3444, { seg: 18 }); k.cyl(.42, .42, .08, C.brass, { y: .2, seg: 20 }); k.ball(.09, C.brass, { y: .3 }); k.box(.26, .3, .06, C.prize, { y: -.14, z: .43, r: .04 }); },
  wide: k => { k.box(.06, .55, .3, C.gold, { x: -.55 }); k.box(.06, .55, .3, C.gold, { x: .55 }); k.box(1.15, .07, .3, C.gold, { y: -.27 }); coins(k, 4, 0, -.18, .2); },
  tip: k => { k.cyl(.07, .07, .8, C.brass, { x: -.12, rz: 1.571 }); k.tor(.2, .06, C.gold, { x: .46, seg: 16 }); k.ball(.13, C.prize, { x: -.2, y: .38 }); k.cone(.1, .2, C.prize, { x: -.2, y: .2, rx: Math.PI }); },
  magnet: k => { k.tor(.34, .12, C.red, { arc: Math.PI, seg: 16, tseg: 8, y: .02 }); for (const s of [-1, 1]) k.cyl(.12, .12, .22, C.white, { x: s * .34, y: -.1 }); coins(k, 2, 0, -.46, .1); },
  gold: k => { for (const [x, y] of [[-.4, .3], [0, .3], [.4, .3], [-.2, -.05], [.2, -.05], [0, -.4]]) k.ball(.12, x === 0 ? C.gold : C.brass, { x, y, seg: 12, rows: 8, s: x === 0 ? 1.35 : 1 }); },
});
