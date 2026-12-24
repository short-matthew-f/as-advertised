// The picture of the Pour: what is on the board, what is on the shelf, and everything that is only for show.
import { T, Kit, C, toy, Crowd, damp, look } from './base.js';
import { HALF, TRAY, TOP, BALL, HOT, COLD, GILT, PIECES, FENCE, DEEP } from '../sim/pour.js';
import { COL } from '../core/fx.js';
import { clamp, fmt, ease } from '../core/rng.js';
import { doll, bossGeo } from './models.js';
import { huskGeo, shadeGeo } from './bridge_models.js';
import { husk } from '../core/kit.js';
import { scenery } from './props.js';
import * as M from './pour_models.js';
import { LEAN } from './pour.js';

export const FC = { grunt: 0x8a3463, runner: 0xb0486f, brute: 0x6b2447 };
const GUN = [-3.2, 1.02, -1.35], HERO = [-4.25, -1.15], TUBEX = -5.02;
const GOLD = 0xffb92e, BIG = 0xffc845, HUGE = 0xff9a2e;
const BOARDC = [0x17525e, 0x5a3a34, 0x2f5470, 0x43355f, 0x3a2530];

export function build(v) {
  const sc = v.scene, r = v.reg = v.o.region ?? 0, R = v.R, crowd = (geo, max, o) => new Crowd(sc, geo, max, o), flat = { cast: false };
  // the cabinet and the lawn
  const G = v.G = new T.Group(); G.rotation.x = -LEAN; G.position.set(...v.at(0, 0, 0)); sc.add(G);
  const still = [], mat = (x, y, z, ry = 0, k = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(k, k, k)); G.updateMatrix(); still.push([M.cabinet(BOARDC[r], [0xc98f55, 0xc98a4c, 0xa99a92, 0x8b6a90, 0x5b4a56][r], [0x8f5c33, 0x9c6a3c, 0x7f7280, 0x5c4468, 0x35242f][r]), G.matrix], [M.shelf(R), new T.Matrix4()], [M.standGeo(), mat(GUN[0] - .25, 0, GUN[2])]);
  const D = [[0, -6.1, -4.6, 1.5], [0, -3.2, -5.6, 1.7], [0, .1, -5.1, 1.4], [0, 2.4, -5.9, 1.8], [0, 5.2, -5, 1.5], [1, -1.6, -4.5, 1.2], [1, 3.9, -4.3, 1.1], [2, -4.4, -3.9, 1.3], [2, 1.2, -4.1, 1.2], [2, 3, -3.95, 1.3], [2, -.6, -4, 1.1], [2, 5.4, -4, 1.2]];
  for (const [i, x, z, k] of D) still.push([scenery(r, i), mat(x, .02, z, x * 2.1, k)]);
  for (const q of v.s.f.rails) still.push([M.railGeo(q), G.matrix.clone().multiply(mat(q.x, q.y, 0))]);
  const all = new T.Mesh(M.solid(still), toy()); all.castShadow = all.receiveShadow = true; sc.add(all);
  // on the board
  v.balls = crowd(new Kit().ball(BALL, C.white, { seg: 8, rows: 6, tint: 1 }).geo(), 720, flat);
  v.shads = crowd(new Kit().cyl(BALL * 1.05, BALL * 1.05, .01, 0x08191c, { rx: Math.PI / 2, seg: 7 }).geo(), 360, { cast: false, mat: { alpha: .34 } });
  v.dots = crowd(new Kit().ball(.085, C.white, { seg: 6, rows: 4, tint: 1 }).geo(), 40, { cast: false, mat: { glow: 1.15 } });
  v.rings2 = crowd(M.ringGeo(), 8, flat); v.halos = crowd(M.haloGeo(), 8, { cast: false, mat: { glow: 1.2 } });
  v.parts = new Map(); // pieces, one crowd per shape, made when first needed
  v.part = (key, geo, max = 6, o) => { let c = v.parts.get(key); if (!c) { v.parts.set(key, c = crowd(geo(), max, o)); c.begin(); } return c; };
  v.cup = new T.Mesh(M.cupGeo(), toy({ double: 1 })); v.cup.castShadow = true; G.add(v.cup); v.cupA = 0;
  const hook = new Kit().tor(.2, .05, C.brass, { seg: 12, tseg: 5 }).box(.1, .5, .1, C.brass, { y: -.32 }).geo(); v.hook = new T.Mesh(hook, toy()); G.add(v.hook);
  // the pipe from the tray up to his gun
  const up = [[-TRAY + .1, -.55, .55], [-4.1, -.95, 1], [TUBEX, -.2, .75], [TUBEX, 2, .35], [TUBEX, 7, .35], [TUBEX, LIPY - 1.2, .4]].map(p => v.at(...p)); up.push([TUBEX + .05, .55, -.35], [-4.6, .85, -.75], [GUN[0] - .45, GUN[1], GUN[2]]);
  v.tube = M.tube(up); v.tube.m.renderOrder = 4; sc.add(v.tube.m); v.path = Array.from({ length: 121 }, (_, i) => v.tube.c.getPointAt(i / 120)); v.flowT = 0;
  // upstairs
  v.hero = crowd(doll('hero', false), 1); v.gun = new T.Mesh(M.gunGeo(), toy()); v.gun.castShadow = true; v.gun.position.set(...GUN); sc.add(v.gun);
  v.barrel = new T.Mesh(M.barrelGeo(), toy()); v.barrel.castShadow = true; v.barrel.position.set(-4.3, .5, -2.75); sc.add(v.barrel);
  v.keg = new T.Mesh(v.barrel.geometry, v.barrel.material); v.keg.castShadow = true; v.keg.visible = false; sc.add(v.keg);
  v.planks = crowd(M.plankGeo(), 8); v.fallen = [];
  v.foes = { grunt: crowd(huskGeo('grunt'), 150, flat), runner: crowd(huskGeo('runner'), 60, flat), brute: crowd(husk('brute'), 8) };
  v.shade = crowd(shadeGeo(), 200); v.shade.m.material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // seen only by the sun
  v.hats = crowd(new Kit().cone(.26, .3, 0xfaf1dc, { seg: 4 }).geo(), 3);
  v.heap = Array.from({ length: 96 }, (_, i) => { const l = Math.floor(i / 34), a = i * 2.399, q = Math.sqrt((i % 34 + .5) / 34); return [Math.cos(a) * (TRAY - .3) * q * (1 - l * .22), .12 + l * .26 + (i % 3) * .05, .12 + Math.sin(a) * .42 * q, i]; });
}
const LIPY = M.LIP;
const kindTint = (k, v) => k & HOT ? 0xff8f45 : k & COLD ? 0xa9e8fb : k & GILT ? 0xffd23d : v >= 100 ? HUGE : v >= 10 ? BIG : 0xfffaf0;
const size = v => v >= 100 ? 2.6 : v >= 10 ? 1.75 : 1;

export function draw(v, dt, k) {
  const s = v.s, f = v.ghost || s.f, t = v.time, L = v.labels;
  for (const c of v.parts.values()) c.begin(); L.begin(); v.balls.begin(); v.shads.begin(); v.dots.begin(); v.halos.begin(); v.rings2.begin();
  if (v.ghost && !v.paused) try2(v, dt);
  board(v, f, dt, t); cup(v, dt, t); line(v, f, t); balls(v, f, k); tray(v, dt, t); pipe(v, dt); upstairs(v, dt, k, t);
  for (const c of v.parts.values()) c.end(); for (const c of [v.balls, v.shads, v.dots, v.halos, v.rings2]) c.end();
}

// The trickle that shows what a piece would do. A field of its own: nothing here counts.
function try2(v, dt) {
  const g = v.ghost; v.gt += Math.min(dt, .05); while (v.gt > 1 / 120) { v.gt -= 1 / 120; g.step(); if (++v.gn % 18 === 0 && g.live < 60) g.drop(v.s.cup.x, v.gn / 18 | 0); }
  v.s.cup.x += clamp(v.s.cup.tx - v.s.cup.x, -20 * dt, 20 * dt); // the cup may be moved about while the clock stands still
}

// ---------- the field ----------
function board(v, f, dt, t) {
  const L = v.labels, s = v.s, B = (c, x, y, d, sc = 1, fl = 0, roll = 0, col = 0xffffff, sy = 1) => { const q = v.at(x, y, d); c.put(q[0], q[1], q[2], 0, sc, col, fl, sy, -LEAN, roll); };
  v.newT = Math.max(0, (v.newT || 0) - dt * 2); const hits = v.road?.hits || [];
  for (const g of f.gates) {
    g.hot = Math.max(0, (g.hot || 0) - dt * 6); const x = f.gx(g), w = g.w, aim = hits.includes(g.key) && !v.ghost, pop = 1 + g.hot * .07 + (g.socket === v.newest ? v.newT * .35 : 0), y = g.y;
    const here = s.place && g.socket === s.place.at, glow = g.hot * (g.kind === 'hot' ? .03 : .05) + (aim ? .03 : 0) + (here ? .05 + .05 * Math.sin(t * 6) : 0);
    if (g.kind === 'gate') {
      const id = w + '_' + Math.min(g.n, 5) + (g.rail ? 'r' : ''); B(v.part('g' + id, () => M.gateGeo(w, g.n, g.rail)), x, y, 0, pop, glow);
      B(v.part('p' + id, () => M.paneGeo(w, g.n), 6, { cast: false, mat: { alpha: .82, glow: 1.15 } }), x, y, .02, pop, glow * 1.3);
      tag(v, '×' + g.n, x, y, .8 + g.hot * .14 + (aim ? .06 : 0));
    }
    if (g.kind === 'split') { B(v.part('split', () => M.splitGeo(w)), x, y, .1, pop, glow); tag(v, '×' + g.n, x, y + .62, .62 + g.hot * .1); }
    if (g.kind === 'hot') B(v.part('hot', () => M.toasterGeo(w)), x, y, 0, pop, glow);
    if (g.kind === 'big') {
      const q = f.sockets[g.socket]; B(v.part('funnel', () => M.funnelGeo(PIECES.funnel.w)), q.x, q.y, 0, 1 + (g.socket === v.newest ? v.newT * .2 : 0), glow * .7);
      if (!v.ghost) for (let i = 0; i < g.every; i++) { const on = i < (g.n0 || 0); v.dots.put(...v.at(q.x + (i - (g.every - 1) / 2) * .19, q.y - .55, .62), 0, on ? 1.05 : .6, on ? BIG : 0x6b4a1c); } // nine small lights, then a big one drops
    }
  }
  for (const q of f.springs) {
    q.hot = Math.max(0, (q.hot || 0) - dt * 7); const dip = q.hot * -.14, dome = !q.side, here = s.place && q.socket === s.place.at, gl = q.hot * .1 + (here ? .06 + .06 * Math.sin(t * 6) : 0);
    B(v.part(dome ? 'dome' : 'tramp', () => dome ? M.domeGeo(q.w) : M.trampGeo(q.w)), q.x, q.y + dip, .1, 1 + (q.socket === v.newest ? v.newT * .3 : 0), gl, dome ? 0 : -q.side * .217);
    for (const e of [-1, 1]) B(v.part('coil', () => M.coilGeo(), 12), q.x + e * q.w * .36, q.y - (dome ? .12 : e * q.side * .22 * q.w * .36) + dip * .5, 0, 1, 0, 0, 0xffffff, 1 + dip * 1.2);
  }
  for (const q of f.sockets) {
    const lit = s.place?.spots.includes(q.i); if (!q.id || (lit && q.i !== s.place.at)) B(v.rings2, q.x, q.y, q.id ? .7 : -.42);
    if (lit) { const on = q.i === s.place.at, p = .5 + .5 * Math.sin(t * 5 + q.i); if (!on) B(v.halos, q.x, q.y, .6, 1 + p * .16, 0, 0, 0xffd45a); }
  }
  for (const q of v.s.f.signs) {
    const g = f.gates[q.g], x = f.gx(g), h = clamp(1 - (s.f.t - q.hit) * 6, 0, 1), arrive = ease(clamp((s.t - q.t) * 5, 0, 1)), w = g.w + .3, y = g.y + .3 + (1 - arrive) * 1.6;
    const m = v.signM ||= (() => { const m = new T.Mesh(M.signGeo(), toy()); m.castShadow = true; v.G.add(m); return m; })(); m.visible = true; m.position.set(x, y, .75); m.scale.set(w, 1 + h * .05, 1); m.rotation.z = q.tip * .1 + Math.sin(t * 40) * h * .05; v.signX = 1;
    B(v.part('cross', () => M.crossGeo(), 3), x + w / 2 - .05, y + .42, .9, 1, h * .4); const p = v.at(x, y, .95); L.text(String(Math.max(1, Math.ceil(q.hp))), p[0], p[1], p[2], .85 + h * .15, 0xff9dbb);
  }
  if (!v.s.f.signs.length && v.signM) v.signM.visible = false;
  // a sign that has been knocked off tumbles away
  let j = 0; for (const q of v.toss) { q.vy -= 18 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.d += 2.5 * dt; q.r += q.w * dt; if (q.y < -4) continue; B(v.part('flying', () => new Kit().box(2.6, .86, .16, C.plum, { r: .05 }).box(2.46, .74, .06, 0xffe3ec, { z: .08, flat: 1 }).geo(), 3), q.x, q.y, q.d, 1, 0, q.r); v.toss[j++] = q; } v.toss.length = j;
}
function tag(v, str, x, y, size) { const p = v.at(x, y, .55); v.labels.text(str, p[0], p[1], p[2], size, 0xfff8e6); }

// The dotted line: where the next ball would go, as far as the first bounce or two.
function line(v, f, t) {
  const s = v.s; v.road = null; if (s.over || s.state === 'won' || v.choosing) return;
  const c = s.cup, r = v.road = f.trace(c.x, { road: 1, time: 2.6 }), P = r.road, n = Math.min(P.length / 2, 26), gone = r.got < r.lost;
  for (let i = 1; i < n; i++) { const u = (i + (t * 7) % 1), a = Math.floor(u) * 2, q = u % 1; if (a + 3 >= P.length) break; const x = P[a] + (P[a + 2] - P[a]) * q, y = P[a + 1] + (P[a + 3] - P[a + 1]) * q; if (y > TOP - .5) continue; v.dots.put(...v.at(x, y, .35), 0, 1.1 - i * .024, gone ? 0xff7fa6 : 0xffe9a8); }
}

function balls(v, f, k) {
  const a = v.ghost ? 0 : v.s.acc, dim = v.ghost;
  for (const b of f.balls) {
    const x = b.x + b.vx * a, y = b.y + b.vy * a, z = ((b.id * 7) % 9 - 4) * .05, sc = size(b.v), p = v.at(x, y, .08 + z); // a little in front of or behind each other, so a crowd looks deep
    v.balls.put(p[0], p[1], p[2], 0, sc, dim ? 0x9fd8c8 : kindTint(b.k, b.v), clamp(.5 - b.age * 0 - (f.t - b.born) * 5, 0, .5) + (b.k & HOT ? .12 : 0));
    const q = v.at(x + .13, y - .16, -.48); v.shads.put(q[0], q[1], q[2], 0, sc, 0, 0, 1, -LEAN);
  }
}

// ---------- the cup ----------
function cup(v, dt, t) {
  const s = v.s, c = s.cup, on = s.pouring || (s.hold && c.n > .2), fl = s.flood > 0; v.cupA = damp(v.cupA, on ? 2.75 : 0, on ? 26 : 9, dt); v.cupT = Math.max(0, (v.cupT || 0) - dt * 2);
  const wob = on ? Math.sin(t * 46) * (fl ? .09 : .035) : 0, big = (fl ? 1.2 : 1) * (1 + (c.max - 40) * .004) * (1 + v.cupT * .3), y = TOP + .72 - Math.max(0, big - 1) * .3; v.keg.visible = fl; v.cup.visible = !fl;
  if (fl) { // it flies over from behind him, and from there on it is the cup
    const u = clamp((10 - s.flood) / .35, 0, 1), a = v.at(c.x, y - .15, .6), q = .5 + .5 * u, w = Math.sin(t * 38) * .07; v.keg.position.set(-4.3 + (a[0] + 4.3) * u, .5 + (a[1] - .5) * u + Math.sin(u * 3.1) * 2.2, -2.75 + (a[2] + 2.75) * u);
    v.keg.rotation.set(-LEAN * u, 0, u * 9.2 + w); v.keg.scale.setScalar(.8 + q * .45);
  }
  v.cup.position.set(c.x, y, .5); v.cup.rotation.z = v.cupA + wob; v.cup.scale.setScalar(big); v.hook.position.set(c.x, LIPY - .35, .5);
  // what is in it: a heap you can see shrink
  if (v.cupA < .5) { const n = Math.min(13, Math.round(c.n / c.max * 13)); for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? .4 * Math.sqrt((i % 7 + .5) / 7) : 0, p = v.at(c.x + Math.cos(a) * r, y + .5 + (i > 6 ? .2 : 0), .5 + Math.sin(a) * r); v.balls.put(p[0], p[1], p[2], 0, 1.05, 0xfffaf0); } }
  for (let i = 0; i < c.big; i++) { const p = v.at(c.x + (i - (c.big - 1) / 2) * .5, y + 1.02 + Math.sin(t * 5 + i) * .05, .9); v.balls.put(p[0], p[1], p[2], 0, 1.75, BIG, .1); }
  if (!v.panel) { const p = v.at(c.x, y - .02, 1.35); if (fl) v.labels.text(Math.ceil(s.flood) + 's', p[0], p[1], p[2], .8, COL.coin); else v.labels.text(String(Math.floor(c.n)), p[0], p[1], p[2], .72, c.n < 3 ? COL.bad : COL.white); }
}

// ---------- the tray: this cup's count, and a heap that overflows ----------
function tray(v, dt, t) {
  const s = v.s, L = v.labels; v.bump = Math.max(0, v.bump - dt * 3.2); v.jolt = Math.max(0, (v.jolt || 0) - dt * 9); v.show = v.count < v.show ? v.count : v.show + (v.count - v.show) * Math.min(1, dt * 18); if (v.count - v.show < .6) v.show = v.count;
  const full = clamp(1 - Math.exp(-s.stock / 210), 0, 1), n = Math.round(96 * full);
  for (let i = 0; i < n; i++) { const [x, y, d, id] = v.heap[i], p = v.at(x, y + v.jolt * .03 * ((id * 5) % 3), d); v.balls.put(p[0], p[1], p[2], 0, 1.12, id % 11 === 0 && s.stock > 300 ? BIG : 0xfff6e2); }
  let j = 0; for (const b of v.spill) { b.vy -= 21 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.d += b.vd * dt; if (b.y < -4) continue; const p = v.at(b.x, b.y, b.d); v.balls.put(p[0], p[1], p[2], 0, b.big ? 1.75 : 1.05, b.big ? BIG : 0xfffaf0); v.spill[j++] = b; } v.spill.length = j;
  const p = v.at(0, -.5, 1.15), k = clamp(Math.log10(Math.max(1, v.show)) / 4, 0, 1); if (!v.panel) L.text(fmt(Math.round(v.show)), p[0], p[1], p[2], 1 + k * .45 + v.bump * .4 + v.jolt * .05, v.show >= s.goal && !(s.flood > 0) ? 0xfff0a0 : 0xffffff);
}
// ---------- the pipe: what he has left, topmost first ----------
function pipe(v, dt) {
  const s = v.s, P = v.path, full = clamp(1 - Math.exp(-s.stock / 130), 0, 1), rate = s.stock >= 1 && s.foes.length ? clamp((s.rate || 9) / 60, .25, 3) : .06; v.flowT = (v.flowT + dt * rate * 4) % 1;
  const n = Math.round(62 * full); let run = 0, left = s.queue[0]?.n || 0; const per = Math.max(1, s.stock / Math.max(1, n));
  for (let i = 0; i < n; i++) { // from his end downwards, in the order he will fire them
    while (left < i * per && run < s.queue.length - 1) left += s.queue[++run].n; const u = 1 - (i + 1 - v.flowT) / 63; if (u < 0) break; const q = P[Math.floor(u * 120)], r = P[Math.min(120, Math.floor(u * 120) + 1)], m = u * 120 % 1;
    v.balls.put(q.x + (r.x - q.x) * m, q.y + (r.y - q.y) * m, q.z + (r.z - q.z) * m, 0, 1.12, kindTint(s.queue[run]?.k || 0, 1));
  }
}

// What it takes to be rid of them, in balls, over their heads: the number to compare his with.
function horde(v, dt) {
  const s = v.s; let hp = 0, x = 9, n = 0, top = 0; for (const f of s.foes) if (!f.boss && f.x < 5.6) { hp += f.hp; n++; x = Math.min(x, f.x); if (f.type === 'brute') top = 1; }
  v.need = hp; if (n < 1) { v.hx = null; return; } const X = Math.max(-1, Math.min(4.05, x + 1.1)); v.hx = v.hx == null ? X : damp(v.hx, X, 5, dt); v.hy = damp(v.hy ?? 2.2, top ? 3.3 : 2.35, 5, dt);
  v.hn = v.hn > hp ? Math.max(hp, v.hn - Math.max(20, (v.hn - hp) * 9) * dt) : hp; if (!v.panel && !(s.boss && Math.abs(s.boss.x - v.hx) < 1.6)) v.labels.text(fmt(Math.ceil(v.hn)), v.hx, v.hy, -1.2, .62 + clamp(hp / 1500, 0, .3), 0xff9dbb);
}
// ---------- upstairs ----------
function upstairs(v, dt, k, t) {
  const s = v.s, L = v.labels, F = v.foes, w = s.fence, tick = Math.floor(t * 18); for (const c of Object.values(F)) c.begin(); v.shade.begin(); v.hats.begin(); v.hero.begin(); v.planks.begin();
  for (const f of s.foes) {
    if (f.boss) continue; const c = F[f.type], bite = f.at ? Math.abs(Math.sin(t * 9 + f.id)) * .3 : 0, col = FC[f.type];
    c.hop(f.x - bite, f.z, -1.0, f.size, col, f.moving ? t * (f.type === 'runner' ? 4.4 : 2.6) + f.ph * 3 : t * 2 + f.ph, f.moving, f.fl > .3 && (tick + f.id) % 2 ? f.type === 'brute' ? .22 : .5 : 0, 0, bite);
    if (f.type !== 'brute') v.shade.put(f.x, 0, f.z, 0, f.size, 0);
  }
  horde(v, dt);
  let j = 0; for (const q of v.fly) { // popped ones leave the shelf in style
    q.t += dt; q.vy -= 19 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt; if (q.y < -.6 || q.t > 1.3) continue; F[q.type].put(q.x, q.y, q.z, q.ph * 5, q.s * Math.min(1, (1.4 - q.t) * 2), FC[q.type], clamp(.8 - q.t * 4, 0, .8), 1, q.r, q.r * .6); v.fly[j++] = q;
  } v.fly.length = j;
  // him
  const b = s.boss; if (b) { if (!v.bossC) v.bossC = new Crowd(v.scene, bossGeo(b.n), 1); v.bossC.begin(); v.roarT = Math.max(0, (v.roarT || 0) - dt); const sh = v.roarT > 0 ? Math.sin(t * 50) * .05 : 0; v.bossC.hop(b.x + sh, b.z, -.85, b.size * (1 + v.roarT * .12), 0xffffff, t * 1.7, b.moving, b.fl > .3 && tick % 2 ? .16 : 0, 0, b.st === 'stagger' ? -.35 : b.slam > 1.05 ? .3 : 0); v.bossC.end(); } else if (v.bossC) { v.bossC.begin(); v.bossC.end(); }
  // the fence: six planks, and it loses them one at a time
  const up = Math.ceil(6 * w.hp / w.max), hit = clamp(1 - (s.t - w.hit) * 3, 0, 1); if (v.up == null) v.up = up; if (up < v.up) for (let i = up; i < v.up; i++) v.fallen.push({ i, t: 0 }); if (up > v.up) v.fallen = v.fallen.filter(q => q.i >= up); v.up = up; v.fix = Math.max(0, v.fix - dt * 1.6);
  for (let i = 0; i < 6; i++) { const z = -.18 - i * DEEP / 6; if (i < up) v.planks.put(FENCE - .12 + i * .1, 0, z - .1, 0, 1.12, 0xffffff, hit * .5 * ((i * 3 + Math.floor(t * 12)) % 2) + v.fix * .4, 1, 0, Math.sin(t * 34 + i * 2) * .1 * hit); }
  for (const q of v.fallen) { q.t += dt; const a = Math.min(1.5, q.t * 5); v.planks.put(FENCE - .12 + q.i * .1 - .2, .06, -.28 - q.i * DEEP / 6, 0, 1.05, 0xffffff, 0, 1, 0, a); }
  // Nobody, and the thing he fires
  v.recoil = Math.max(0, v.recoil - dt * 12); const hose = s.stock > 120, tgt = s.shots.at(-1)?.to, aim = tgt ? Math.atan2(-(tgt.z - GUN[2]), tgt.x - GUN[0]) : 0; v.aimA = damp(v.aimA || 0, clamp(aim, -.6, .6), 14, dt);
  v.gun.rotation.set(0, v.aimA, .06 + v.recoil * .1); v.gun.position.set(GUN[0] - v.recoil * (hose ? .16 : .1), GUN[1], GUN[2]); v.gun.scale.setScalar(1.45 + (hose ? .12 * Math.abs(Math.sin(t * 30)) : 0));
  v.hatT = Math.max(0, (v.hatT || 0) - dt); const won = v.cheer && !v.gone2, dead = s.over < 0, jump = won ? Math.abs(Math.sin(t * 7)) * .7 : 0;
  v.hero.put(HERO[0] - v.recoil * .06, jump, HERO[1], won ? .15 : dead ? .2 : .85, 2.05, 0xffc23d, 0, hose && s.shots.length ? 1 + Math.sin(t * 38) * .03 : 1 + Math.sin(t * 2.4) * .015, dead ? -1.2 : v.hatT > .3 ? .35 : -.05 * v.recoil);
  if (!v.panel && !dead) L.text(s.stock < 1 ? 'Empty' : fmt(s.stock), HERO[0] + .1, 2.95, HERO[1], s.stock < 1 ? .52 + .05 * Math.sin(t * 9) : .66, s.stock < 1 ? COL.bad : COL.white);
  // shots: the very balls you caught
  const mx = GUN[0] + 1.75 * Math.cos(v.aimA), mz = GUN[2] - 1.75 * Math.sin(v.aimA);
  for (const q of s.shots) { const u = clamp(q.t / q.T, 0, 1), to = q.to, h = to.boss ? 2.6 : .6 * (to.size || 1), x = mx + (to.x - mx) * u, z = mz + (to.z - mz) * u, y = 1.2 + (h - 1.2) * u + Math.sin(u * Math.PI) * (.3 + (q.j ??= Math.random()) * .5), zz = z + (q.j - .5) * 1.1 * Math.sin(u * Math.PI); if (q.hat) v.hats.put(x, y + .4, z, t * 16, 1.5, 0xffffff); else v.balls.put(x, y, zz, 0, q.v >= 10 ? 1.7 : 1.05, kindTint(q.k, q.v), .12); }
  if (v.recoil > .7) v.bits.burst(mx, 1.25, mz, 0xffe27a, 1, { v: 1.5, up: 1.5, vx: 3, life: .25, s: hose ? 1.3 : .7, glow: .8 });
  // the barrel that feeds the cup, until it does not
  v.barrel.visible = !(s.flood > 0 || (s.boss?.stage > 1) || s.state === 'won' || (s.over && s.f.balls.length > 60));
  for (const c of [v.shade, v.hats, v.hero, v.planks, ...Object.values(F)]) c.end();
}
