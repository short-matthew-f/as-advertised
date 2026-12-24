// The Bridge, one part of the picture per function. Nothing in here changes a rule: V is the view, V.s the rules.
import { T, C, toy, S, sfx, damp } from './base.js';
import { W, STEPS, WEAPONS } from '../sim/bridge.js';
import { LANE } from '../sim/bridge_data.js';
import { toyItem } from './models.js';
import { adTexture } from './bridge_models.js';
import { COL } from '../core/fx.js';
import { clamp, fmt } from '../core/rng.js';

// Everything you fire is some kind of gold. Pink, plum and red are his: nothing of yours may use them.
export const SHOT = { pea: 0xffe27a, scatter: 0xffcf4d, lance: 0xfff3b0, frost: 0xf6ffd2, arc: 0xf4ff7a, twin: 0xffeb9c };
const GOLD = 0xffd45a, NOTE = [0xffe27a, 0xfff6cf, 0xe6ff8a], CONFETTI = [0xffe27a, 0xfff6cf, 0xb9ff7a, 0x7df0dd, 0xffb52e];
const HARM = 0xff3d78;
const HUSK = { grunt: 0x8a3463, runner: 0xa8476a, shield: 0x5b3f7a, brute: 0x6b2447, bomber: 0x3b2a3a, hauler: 0x2f6f7c };
const ICE = [0x86c3dc, 0x78b6d2, 0x97cfe4, 0x80bcd7];
const RISE = .62, TREAD = 1.5; // one stair
const hash = i => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); };

export function drawAll(V, dt, k) {
  const s = V.s;
  V.labels.begin(); V.shade.begin(); V.mk = 0; V.mp = V.PLAIN;
  V.rushK = damp(V.rushK, s.rushT > 0 ? 1 : 0, s.rushT > 0 ? 9 : 4, dt);
  climbing(V, dt); camera(V, dt); deck(V, dt); stairs(V);
  gates(V); jars(V); booths(V); adverts(V, dt); logs(V); coins(V);
  crew(V, dt); foes(V, k); shots(V, dt); hazards(V); boss(V, dt);
  for (let i = V.mk; i < V.PLAIN; i++) V.marks[i].visible = false;
  for (let i = V.mp; i < V.marks.length; i++) V.marks[i].visible = false;
  V.shade.end(); toysDone(V);
}

// ---------- small tools ----------
// A flat mark on the deck. Striped means "do not stand here", plain is only light.
function mark(V, x, z, w, d, color, alpha, plain) {
  const i = plain ? V.mp++ : V.mk++; if (i >= (plain ? V.marks.length : V.PLAIN)) return;
  const m = V.marks[i]; m.visible = true;
  m.position.set(x, plain ? .03 : .05, z); m.scale.set(w, 1, d);
  m.material.color.set(color); m.material.opacity = alpha;
}
// Spinning prizes. The same thing can be on the deck twice, so meshes are handed out by name and number.
function prize(V, id, x, y, z, size, spin) {
  const used = V.toyN ||= {}, n = used[id] = (used[id] || 0) + 1, key = id + n;
  const m = V.toys[key] ||= newToy(V, id);
  m.visible = true; m.position.set(x, y, z); m.rotation.y = spin; m.scale.setScalar(size); m.userData.on = V.frame;
}
function newToy(V, id) {
  const geo = (V.toyG ||= {})[id] ||= toyItem(id), m = new T.Mesh(geo, toy());
  V.scene.add(m); return m; // no shadow: every one of these would be two more draw calls
}
function toysDone(V) {
  for (const k in V.toys) if (V.toys[k].userData.on !== V.frame) V.toys[k].visible = false;
  V.toyN = null; V.frame = (V.frame || 0) + 1;
}
const stretch = (crowd, i, w) => { if (i < crowd.max) crowd.a[i * 16] = w; }; // make one copy wider without making it taller

// ---------- camera ----------
function camera(V, dt) {
  const s = V.s, cam = V.camera, end = V.cheer ? 2 : 0, r = V.rushK;
  const q = V.stairK = damp(V.stairK || 0, s.stairs ? 1 : 0, 2.5, dt);
  V.camX = damp(V.camX, s.stairs ? 0 : s.x * .36, 5, dt);
  cam.position.set(V.camX, 17.6 - end - q * 5 - r * 1.8, 15.4 - end * 2 + r * .6);
  cam.lookAt(V.camX * .8, q * 1.6, -8.4 - r * 1.5);
  V.tilt = damp(V.tilt, clamp((s.tx - s.x) * .02, -.05, .05), 6, dt); cam.rotation.z += V.tilt;
  V.fov0 = 46 + r * 6; // the world stretches while you run
}

// ---------- the deck, its sides, and what is in the air ----------
function deck(V, dt) {
  const s = V.s, y = V.dy, sc = V.scroll, D = V.deck, tones = V.ice ? ICE : D.plank;
  const foot = s.stairs ? -V.footD - .9 : -999, on = z => z > foot; // no deck where the stairs are
  const edge = V.narrow ? edges(V, dt) : 0, shaking = s.edgeT > 7.8, flash = shaking && Math.sin(V.time * 14) > 0;
  V.planks.begin(); V.edges?.begin();
  for (let i = 0; i < 46; i++) {
    const z = 9 - i * 1.5 + sc % 1.5, id = Math.floor(sc / 1.5) + i, c = tones[id * 7 & 3], h = y + ((id * 7919) % 5) * .012;
    if (!on(z)) continue;
    V.planks.put(0, h, z, 0, 1, c);
    if (V.edges) for (const x of [-4.54, 4.54]) {
      const wob = shaking ? Math.sin(V.time * 40 + id * 2 + x) * .09 : 0;
      V.edges.put(x, h + edge * (1 + hash(id + x) * .6) + wob, z, 0, 1, flash ? 0xff9dae : c, 0, 1, 0, edge * .07 * Math.sign(x));
    }
  }
  V.planks.end(); V.edges?.end();
  V.posts.begin();
  for (let i = 0; i < 16; i++) {
    const z = 8 - i * 4.5 + sc % 4.5; if (on(z)) for (const x of [-1, 1]) V.posts.put(x * (W + .62), y + edge, z, 0, 1, 0xffffff);
  }
  V.posts.end();
  V.paint.begin();
  for (let i = 0; i < 12; i++) { const z = 8 - i * 5 + sc % 5; if (on(z)) for (const x of [-1.68, 1.68]) V.paint.put(x, y, z, 0, 1, D.paint); }
  V.paint.end();
  V.sideA.begin(); V.sideB.begin();
  for (let i = -1; i < 4; i++) {
    const id = Math.floor(sc / 20) + i, z = -14 - i * 20 + sc % 20, side = id & 1 ? 1 : -1;
    if (on(z)) V.sideA.put(side * (W + 1.55), y - .1 + edge, z, side * -.5 + hash(id) * .4, 1.15, 0xffffff);
    if (on(z - 10)) V.sideB.put(-side * (W + .75), y + .1 + edge, z - 10, side > 0 ? Math.PI : 0, 1.2, 0xffffff);
  }
  V.sideA.end(); V.sideB.end();
  V.piers.begin();
  for (let i = 0; i < 6; i++) { const z = 4 - i * 15 + sc % 15; if (on(z)) V.piers.put(0, y, z, 0, 1.4, 0xffffff); }
  V.piers.end();
  V.rails.position.set(0, y + edge, s.stairs ? 81 - V.footD - .9 : 0); V.sea.position.y = -9 + y;
  if (V.motes) motes(V, sc);
}
function motes(V, sc) { // dust, snow, loose pages, embers
  const M = V.motes, rising = V.o.region === 4; M.begin();
  for (let i = 0; i < 24; i++) {
    const u = (hash(i) + V.time * (.05 + hash(i + 50) * .05)) % 1, h = (rising ? u : 1 - u) * 13;
    // never right in front of the lens
    const x = (hash(i + 9) - .5) * 24 + Math.sin(V.time + i) * .8, z = 1 - ((hash(i + 20) * 50 + 50 - (sc * 1.1) % 50) % 50);
    M.put(x, h, z, V.time + i, .5 + hash(i + 3), V.deck.air, 0, 1, V.time * 1.3 + i);
  }
  M.end();
}
function edges(V, dt) { // the outer planks: shake, drop, come back
  const e = V.s.edgeT, down = e > 1.6 && e < 7.8; V.edgeV = down ? (V.edgeV || 0) + 46 * dt : 0;
  return V.edgeY = down ? Math.max(-16, V.edgeY - V.edgeV * dt) : damp(V.edgeY, 0, 5, dt);
}

// ---------- the way out: the stairs come to you, then sink past as the crew climbs ----------
function climbing(V, dt) {
  const st = V.s.stairs, was = V.footD || 0;
  V.climbed = st ? damp(V.climbed, st.i, 14, dt) : 0; V.dy = -V.climbed * RISE;
  if (!st) { V.footD = 0; return; }
  V.footD = st.t < 0 && !st.i ? -st.t * 19 : -V.climbed * TREAD; // how far away the bottom step is
  if (V.footOn) V.scroll += was - V.footD; V.footOn = 1;
}
function ground(V, z) { // how high the floor is under somebody standing at z
  if (!V.s.stairs) return 0;
  return clamp(Math.round((-z - V.footD) / TREAD), 0, STEPS) * RISE + V.dy;
}
function stairs(V) {
  const st = V.s.stairs; if (!st || V.demo) return;
  const L = V.labels, rise = Math.min(0, -V.footD * .28), at = i => [i * RISE + V.dy + rise, -i * TREAD - V.footD];
  V.steps ||= V.make.steps(); V.drum ||= V.make.drum(); V.flag ||= V.make.flag(); const P = V.steps; P.begin();
  for (let i = 1; i <= STEPS + 5; i++) { // the last five are the landing the drum stands on
    const [y, z0] = at(Math.min(i, STEPS)), z = z0 - Math.max(0, i - STEPS) * TREAD; if (z > 13) continue;
    const tone = i > STEPS ? 0xf6d58c : i % 5 === 0 ? 0xffcf4d : i <= st.i ? 0xffe9c4 : i % 2 ? 0xe4d2b8 : 0xf2e4cc;
    P.put(0, y, z, 0, 1, tone, i === st.i ? .35 : 0);
  }
  P.end();
  for (let i = 5; i <= STEPS; i += 5) {
    const [y, z] = at(i), past = i <= st.i;
    const side = -3.3 + .9 * clamp((z + 12) / 12, 0, 1); // the screen is narrower close by
    if (z < 6) L.text('×' + (1 + i * .2).toFixed(0), side, y + .5, z + .4, past ? 1.1 : 1.6, past ? COL.good : 0xffffff);
    // what that step asks for. Gold: you have enough. Pink: you do not
    if (z < -8.5 && !past) { const need = V.s.need(i); L.text(need + ' people', -side * .72, y + .5, z + .4, .85, V.s.foot >= need ? 0xffe27a : COL.bad); }
  }
  const [ty, tz] = at(STEPS); V.drum.position.set(0, ty, tz - 4.4);
  V.drum.rotation.z = V.cheer ? Math.sin(V.time * 30) * .03 : 0; V.drum.scale.setScalar(1 + (V.cheer ? Math.abs(Math.sin(V.time * 9)) * .05 : 0));
  V.flag.visible = V.best > 0 && V.best <= STEPS;
  if (V.flag.visible) { const [y, z] = at(V.best); V.flag.position.set(3.9, y, z); if (z < 5) L.text('Best', 4.2, y + 2.8, z, .6, COL.prize); }
}

// ---------- people ----------
function crew(V, dt) {
  const s = V.s, t = V.time, L = V.labels, c = V.crew, gold = 0xffb92e; c.begin();
  guests(V, dt, gold);
  const n = Math.min(95 - c.n, s.n), R = s.radius, un = R / Math.sqrt(Math.max(1, n)) * 1.02;
  const size = 1 + V.rushK * .1, sc = (.78 + .22 * clamp(1 - n / 60, 0, 1)) * size, going = !s.over || V.cheer;
  const cold = s.frozen > 0, tone = cold ? 0x9fdcf2 : s.sluggish > 0 ? 0xc9e2c8 : V.rushK > .3 ? 0xffe27a : gold;
  V.pulse = Math.max(0, V.pulse - dt * 1.8);
  const face = V.cheer ? t * 3 : Math.PI, lean = V.rushK * -.22, glow = Math.max(V.pulse * .8, V.rushK * (.1 + .06 * Math.sin(t * 24)));
  V.hero.begin();
  for (let i = 0; i < n; i++) {
    const f = V.form[i], tx = s.x + f.x * un, tz = f.z * un; if (i >= (V.shown || 0)) { f.px = tx; f.pz = tz + 1; }
    f.px = damp(f.px, tx, 16, dt); f.pz = damp(f.pz, tz, 9, dt); f.ph += dt * (cold ? 0 : 7.2 + V.rushK * 5);
    const y = ground(V, f.pz);
    if (i === 0) V.hero.hop(f.px, f.pz, face, 1.02 * size, cold ? tone : 0xffc23d, f.ph, going, glow, y, lean);
    else { c.hop(f.px, f.pz, face + (V.cheer ? i : 0), sc, tone, f.ph, going, glow, y, lean); V.shade.hop(f.px, f.pz, 0, sc, 0, f.ph, going, 0, y); }
  }
  V.shown = n; V.hero.end(); c.end();
  crewWords(V, dt, cold);
  // the big toy walks in front, field guns roll along beside
  V.big.begin();
  if (s.toy) {
    V.toyFl = damp(V.toyFl || 0, 0, 7, dt); if (s.toy.hp !== V.toyHp) { V.toyFl = 1; V.toyHp = s.toy.hp; }
    const z = -R * .8 - 1.3; V.big.hop(s.x, z, Math.PI + Math.sin(t * 3) * .15, 1.15, 0xffffff, t * 3.4, true, V.toyFl * .6);
    L.text(s.toy.hp, s.x + 1.9, 2, z, .8, COL.prize);
  }
  V.big.end();
  for (let i = 0; i < Math.min(2, s.ally); i++)
    prize(V, 'ally', s.x + (i ? -1 : 1) * (R + .85), .62 + Math.abs(Math.sin(t * 7 + i)) * .08, .3, .8, Math.PI);
}
// Whoever is in a cage, on the stairs, or running to join. They come out of the same 96 as the crew.
function guests(V, dt, gold) {
  const s = V.s, c = V.crew, t = V.time;
  for (const q of s.cages)
    if (q.st !== 'free')
      for (let i = 0; i < Math.min(5, q.n); i++)
        c.hop(q.x - .8 + (i % 3) * .8, -q.y + (i > 2 ? .5 : -.35), t * 2 + i, .62, gold, t * 5 + i * 1.7, true, 0, .75);
  if (s.stairs) for (let i = 0; i < s.stairs.left.length; i++) {
    const z = -(i + 1) * TREAD - V.footD, m = Math.min(4, s.stairs.left[i]); if (z > 8) continue;
    for (let j = 0; j < m; j++)
      c.hop((j - (m - 1) / 2) * 1.5 + (i % 2) * .5 - .25, z, t * 3 + j, .8, gold, t * 6 + j + i, true, 0, (i + 1) * RISE + V.dy);
  }
  V.runners = V.runners.filter(r => (r.t -= dt) > 0);
  for (const r of V.runners) {
    const u = 1 - r.t / r.T; c.hop(r.x + (s.x - r.x) * u * u, r.z * (1 - u * u), Math.PI, .8, gold, t * 9 + r.x, true, .3);
  }
}
function crewWords(V, dt, cold) { // the number, and what stands between it and trouble
  const s = V.s, L = V.labels, R = s.radius, top = V.numY = 2.5 + R * .5 + (s.toy ? 2.4 : 0); V.show = damp(V.show, s.n, 14, dt);
  // The number ducks down onto its own people while a gate is behind it: what a gate says always comes first.
  const hides = q => q.y > 0 && q.y < s.v * 1.3 + (s.toy ? 4 : 0) && Math.abs(q.x - s.x) < q.w / 2 + 1.5;
  const d = V.duck = damp(V.duck || 0, s.gates.some(hides) || s.tolls.some(q => q.y > 0 && q.y < 13) ? 1 : 0, 12, dt), size = 1.35 + Math.min(.5, s.n / 260);
  if (s.n > 0) L.text(fmt(Math.round(V.show)), s.x, top + (.55 - top) * d, -R * .4 + (R * 1.2 + .5) * d, size * (1 - .2 * d), cold ? 0xbfefff : COL.me);
  if (s.shield) L.text('+' + s.shield, s.toy ? s.x - 1.9 : s.x, s.toy ? 2 : top - 1, s.toy ? -R * .8 - 1.3 : .4, .7, COL.prize);
  if (V.lossT && (V.lt = (V.lt || 0) + dt) > .35) { L.pop('-' + V.lossT, s.x, 2.2, .5, COL.bad, .8); V.lossT = 0; V.lt = 0; }
  if (V.demo) return;
  if (s.twist === 'demo' && s.trialT < 6 && !s.stairs)
    L.text('Trial ends in ' + Math.ceil(s.trialT), s.x, top + 1.7, -R * .4, .62, s.trialT < 3 ? COL.bad : COL.coin);
  if (cold) L.text('Cooldown', s.x, top + 1.7, -R * .4, .7, 0xbfefff);
  if (s.meter >= 1 && s.rushT <= 0 && (V.rg = (V.rg || 0) - dt) < 0) { V.rg = .9; V.rings.add(s.x, 0, R + 1.6, 0xffcf4d, .7, .06, .6); }
}

function foes(V, k) {
  const s = V.s, F = V.foes, L = V.labels, t = V.time; for (const q in F) F[q].begin();
  for (const f of s.foes) {
    const z = -f.y, far = z > -39 ? 0 : (z + 39) * .5, size = f.big ? 3 : f.type === 'brute' ? 1.95 : f.type === 'hauler' ? 1.12 : 1, m = F[f.type] || F.grunt;
    // lying there, about to renew
    if (f.down > 0) {
      m.put(f.x, .3, z, f.ph, size, f.down < .4 && Math.sin(t * 40) > 0 ? 0xffffff : 0xc9b4e6, 0, 1, -1.45); continue;
    }
    f.ph += k * (f.sp || 5) * (f.big ? .3 : .62); if (f.big) giant(V, f, z);
    const hot = f.burn > 0, tone = hot ? 0xff7a2e : f.slow > 0 ? 0x7da7c9 : HUSK[f.type];
    m.hop(f.x, z, 0, size, tone, f.ph, true, Math.max(f.fl * .8, hot ? .08 + .08 * Math.sin(t * 30 + f.ph) : 0), far, .12);
    if (size < 1.5 && !far && f.type !== 'bomber') V.shade.hop(f.x, z, 0, size, 0, f.ph, true, 0, 0);
    if (!f.big && ((f.type === 'brute' && f.hp < f.max) || (f.type === 'hauler' && f.fl > .1)))
      L.text(Math.ceil(f.hp), f.x, f.type === 'brute' ? 2.6 : 1.9, z, .72, COL.bad);
  }
  for (const q in F) F[q].end();
}

// The first level's one fright: every step shakes the deck, harder as he gets near. No striped ground: here you are meant to stand in front.
function giant(V, f, z) {
  const near = clamp(1 - f.y / 40, 0, 1), step = Math.floor(f.ph);
  if (V.gst !== step) {
    V.gst = step; V.shake.add(.08 + near * .22); sfx('boss_step', { vol: .4 + near * .6 });
    V.bits.burst(f.x, .1, z + .6, 0xc79a6a, 5, { v: 3, up: 2 });
  }

  V.labels.text(Math.max(1, Math.ceil(f.hp)), f.x, 4.2, z, 1.15 + near * .4, COL.bad);
}

// ---------- everything that flies ----------
function shots(V, dt) {
  const s = V.s, t = V.time, B = V.balls, A = V.shots, all = [A, B, V.harm, V.poles, V.arms, V.notes, V.flakes, V.lava];
  for (const q of all) q.begin();
  for (const b of s.shots) shot(V, b, t); zaps(V, dt);
  // while you run, the air is drawn in lines
  if (V.rushK > .1) for (let j = 0; j < 18; j++) {
    const z = 9 - ((hash(j) * 46 + 46 - (t * 62) % 46) % 46), x = (j % 2 ? 1 : -1) * (1.8 + hash(j + 7) * 4.6);
    A.put(x, .4 + hash(j + 3) * 2.2, z, 0, .9 * V.rushK, 0xffd98a, .1);
  }
  for (const q of s.shells) {
    if (q.t < 0) continue;
    for (let i = 0; i < 3; i++) { // the shell and two sparks behind it
      const u = q.t / q.T - i * .07; if (u < 0) break;
      B.put(q.x0 + (q.x - q.x0) * u, .8 + Math.sin(u * Math.PI) * 5, -(q.y * u), 0, 1.25 - i * .38, q.lava ? 0xffb52e : GOLD, i ? 0 : .25);
    }
  }
  for (const b of s.bolts) { // the Algorithm's copies of your gun
    if (b.wait > 0) continue; const x = b.px ?? b.x;
    V.harm.put(x, .85, -b.y, 0, b.r / .3 * (b.big ? 1.7 : 1.35), HARM, .12 + .12 * Math.sin(t * 20), 1, 0, t * 6);
  }
  for (const l of s.lava) V.lava.put(l.x, 0, -l.y, 0, l.r * .72 * Math.min(1, l.t * .7), Math.sin(t * 9 + l.x) > 0 ? 0xffb52e : 0xffd45a);
  if (V.rushK > .1) V.lava.put(s.x, 0, 0, t * 2, (s.radius + .7) * V.rushK, 0xffa51f); // the ground under you is lit
  for (const q of all) q.end();
}
function shot(V, b, t) { // each evolved weapon has its own silhouette
  const z = -b.y, yaw = -Math.atan2(b.vx, b.vy), A = V.shots, grow = Math.min(1, .4 + b.y * .1); // small while it is still among your people
  const own = V.deck.gold; // a pale deck needs a deeper gold
  if (b.pole) {
    const P = V.poles, j = P.n, w = b.r * 2; P.put(b.x, .8, z, 0, 1.3 * grow, own || GOLD, own ? 0 : .15); stretch(P, j, w);
    for (const x of [-.36, .36]) V.arms.put(b.x + x * w, .8, z, 0, 1.1 * grow, 0xffeb9c, .1, 1, t * 9);
  } else if (b.ball) { // still a pea
    V.balls.put(b.x, .85, z, t * 6, b.r / .3 * grow, 0xb4ee3c, .06, 1, t * 8);
    A.put(b.x, .85, z + 1.3, yaw, 1.5 * grow, 0xe6ff8a);
  } else if (b.note) {
    for (const q of [0, .9])
      V.notes.put(b.x, .7 + q * .3, z + q, yaw, (.75 + b.r * .75) * (1 - q * .22) * grow, own || NOTE[Math.floor(b.y * .3 + q) % 3] || GOLD, own ? 0 : .25);
  }
  else if (b.flake) { V.flakes.put(b.x, .9, z, 0, 1.25, own || 0xfff6cf, own ? .1 : .5, 1, .5, t * 7 + b.x * 3); A.put(b.x, .8, z + .7, yaw, .8, own || SHOT.frost); }
  else if (b.paper) {
    const i = Math.floor(Math.abs(b.vx * 9)) % 5; A.put(b.x, .8, z, yaw + t * 9 + b.vx, .55, own && i < 2 ? own : CONFETTI[i], 0, 1, t * 11 + b.vx);
  }
  else A.put(b.x, .75, z, yaw, b.kid ? .6 : b.w === 'lance' ? 1.6 : .9, own || SHOT[b.w] || SHOT.pea);
}
// Every jump is two thick strokes with a kink, drawn with the same bars as the shots.
function zaps(V, dt) {
  const A = V.shots, stroke = (x0, z0, x1, z1, wide) => {
    const dx = x1 - x0, dz = z1 - z0, i = A.n; if (i >= A.max) return;
    A.put((x0 + x1) / 2, .95, (z0 + z1) / 2, Math.atan2(-dx, -dz), wide, SHOT.arc, .35);
    const k = (Math.hypot(dx, dz) + .1) / (1.5 * wide); for (let q = 8; q < 11; q++) A.a[i * 16 + q] *= k;
  };
  for (const z of V.zaps) {
    if ((z.t -= dt) <= 0) continue; z.k ??= (Math.random() < .5 ? -1 : 1) * (.25 + Math.random() * .3);
    const mx = (z.a.x + z.b.x) / 2 + z.k, mz = -(z.a.y + z.b.y) / 2 + z.k, w = .5 + z.t * 5;
    stroke(z.a.x, -z.a.y, mx, mz, w); stroke(mx, mz, z.b.x, -z.b.y, w);
  }
  V.zaps = V.zaps.filter(z => z.t > 0);
}

// ---------- gates, jars, booths, adverts ----------
function gates(V) {
  const s = V.s, t = V.time, L = V.labels, gp = V.gp, ga = V.gpan; gp.begin(); ga.begin();
  for (const g of s.gates) {
    const bad = g.op === '-' || g.val < 0, z = -g.y, bob = 1 + g.fl * .12, sm = g.small ? .72 : 1;
    const col = g.wrap ? (g.wrap === 'Free' ? 0x2f9e6b : 0xd9a02c) : bad ? 0xc23d6e : g.op === '×' ? 0xffb52e : 0x24b7ae;
    // about to trade numbers
    const swap = g.pair && s.twist === 'fine' && !g.swapped && g.y < 30, blink = swap && Math.sin(t * (g.y < 22 ? 26 : 14)) > .2;
    for (const x of [-1, 1]) gp.put(g.x + x * (g.w / 2 - .1), 0, z, 0, sm, blink ? 0xfff1d6 : col);
    const i = ga.n; ga.put(g.x, 0, z, 0, 1, blink ? 0x9f7be0 : col, g.fl * .4, sm * bob);
    if (i < ga.max) { stretch(ga, i, g.w - .3); ga.a[i * 16 + 10] = 1; }
    const two = s.rushT > 0 && !bad && g.op !== '×'; // Rush doubles every plus, and the sign says so
    const v = g.op === '×' ? '×' + g.val : g.op === '-' ? '-' + g.val : g.val < 0 ? g.val : '+' + s.worth(g);
    L.text(v, g.x, 1.18 * sm, z + .1, (g.small ? .95 : 1.35) * bob * (two ? 1.2 : 1), g.wrap && bad ? COL.bad : two ? 0xffcf4d : COL.white);
    if (g.wrap) L.text(g.wrap, g.x, 2.75, z + .1, .8, g.wrap === 'Free' ? 0xbdf5d2 : 0xffe27a);
    else if (swap) L.text('Subject to change', g.x, 2.7, z + .1, .46, 0xe0ccff);
    else if (bad && !g.small && (g.grow || g.op === '-') && g.y > 3 && g.y < 38) L.text('Shoot it', g.x, 2.75 + Math.sin(t * 6) * .1, z + .1, .72, COL.coin);
  }
  gp.end(); ga.end();
}
function jars(V) {
  const s = V.s, t = V.time, L = V.labels; V.jl.begin(); V.jg.begin();
  for (const j of s.jars) {
    const z = -j.y, w = 1.08 * (1 + j.fl * .05 * Math.sin(t * 60)), x = j.x + j.fl * Math.sin(t * 70) * .07, low = j.hp / j.max < .35;
    V.jl.put(x, 0, z, 0, w, 0xffffff, j.fl * .3); V.jg.put(x, 0, z, 0, w, 0xffffff, j.fl * .35);
    prize(V, j.prize.t === 'weapon' ? j.prize.id : j.prize.t, x, 1.42 + Math.sin(t * 2) * .1, z, 1.15, t * 1.3);
    L.text(Math.ceil(j.hp), x, 1, z + 1.2, low ? 1.35 + Math.sin(t * 14) * .08 : 1.15, low ? 0xffe27a : COL.white);
    if (j.y > 13.1) continue;
    const price = j.price ?? 2;
    // the price, falling
    if (s.twist === 'sale' && j.tm > 0) L.text(Math.round(price * 100) + '%', x, 3.5 + Math.sin(t * 5) * .06, z, .85, price < 1 ? 0xffe27a : COL.bad);
    else if (j.tm < 4 && j.tm > 0) L.text(Math.ceil(j.tm), x, 3.4, z, .7, COL.bad);
    if (!V.demo && !S.seen.jar && !s.jarsOpen) L.text('Shoot', x, 4.3 + Math.sin(t * 5) * .12, z, .8, COL.prize);
  }
  V.jl.end(); V.jg.end();
}
function booths(V) {
  const s = V.s, t = V.time, L = V.labels, B = V.booth; B.begin();
  for (const q of s.tolls) for (const o of q.opts) {
    const z = -q.y, here = Math.abs(s.x - o.x) < o.w / 2, evo = !!o.tag, won = q.used === o.id; if (q.used && !won && z > 1) continue;
    B.put(o.x, 0, z, 0, 1, evo ? 0xffc23d : here ? 0x3ad6c6 : 0x1f8f8a, won ? .2 : evo ? .18 + .14 * Math.sin(t * 7) : here ? .12 : 0);
    if (won) continue; prize(V, o.id, o.x, 1.12 + Math.sin(t * 2.4 + o.x) * .1, z + .7, here ? 1.2 : 1, t * 1.4 + o.x);
    if (q.y > 38) continue; const u = V.UPS[o.id];
    L.text(u.name, o.x, 2.5, z + .35, .64, COL.white);
    if (evo) { L.text('evolves your', o.x, 4.72, z, .46, 0xffe27a); L.text(WEAPONS[s.w.id].name, o.x, 4.1, z, .54, 0xffe27a); }
    else L.text(u.text, o.x, 4.1, z, .42, COL.white);
  }
  B.end();
}
function adverts(V, dt) {
  const s = V.s, t = V.time, L = V.labels, F = V.frames, X = V.exes; F.begin(); X.begin(); let i = 0;
  const face = (b, y, lean) => {
    const m = V.faces[i] ||= V.make.face(); i++;
    m.visible = true; m.material.map = adTexture(b.ad || 0);
    m.position.set(b.x, y, -b.y); m.rotation.x = lean;
  };
  for (const b of s.boards) {
    const fall = b.drop > 0 ? (b.drop / .5) ** 2 * 13 : 0, x = b.x + b.fl * Math.sin(t * 60) * .04, z = -b.y;
    F.put(x, fall, z, 0, 1, 0xffffff, b.fl * .15); face(b, fall, 0);
    X.put(b.xx, 3.2 + fall, z + .22, Math.sin(t * 3) * .1, 1 + b.fl * .15 + .05 * Math.sin(t * 6), 0xffffff, b.fl * .5); if (fall) continue;
    L.text('×', b.xx, 3.2, z + .5, .85, COL.white); L.text(Math.ceil(b.hp), b.xx, 4.25, z + .3, .72, COL.coin);
    mark(V, b.xx, z + 3.4, 1.7, 6, 0xffe27a, .16 + .08 * Math.sin(t * 6), 1); // where to stand to hit it
  }
  V.falling = V.falling.filter(q => (q.t += dt) < .75);
  for (const q of V.falling) {
    const lean = -1.5 * Math.min(1, (q.t / .6) ** 2); F.put(q.b.x, -q.t * .4, -q.b.y, 0, 1, 0xffffff, 0, 1, lean); face(q.b, -q.t * .4, lean);
  }
  for (; i < V.faces.length; i++) V.faces[i].visible = false;
  F.end(); X.end(); V.cages.begin();
  for (const c of s.cages) {
    if (c.st === 'free') continue; V.cages.put(c.x, Math.abs(Math.sin(t * 5)) * .12, -c.y, 0, 1, 0xffffff);
    L.text('+' + c.n, c.x, 3.9, -c.y, 1.15, COL.good);
    if (c.st === 'stay' && c.tm < 4) L.text(Math.ceil(c.tm), c.x, 4.9, -c.y, .7, COL.bad);
  }
  V.cages.end();
}
function logs(V) {
  const s = V.s, G = V.logs; G.begin();
  for (const l of s.logs) {
    const z = -l.y;
    for (const [a, b] of [[-W - .4, l.gap - l.gw / 2], [l.gap + l.gw / 2, W + .4]]) {
      if (b - a < .3) continue; const i = G.n;
      G.put((a + b) / 2, .56, z, 0, 1, 0xf08a86, 0, 1, l.y * 1.8); stretch(G, i, b - a);
      if (l.y < 32) mark(V, (a + b) / 2, z + .2, b - a, 1.9, 0xff3d66, .55); // striped means the same thing everywhere
    }

    if (l.y < 26) mark(V, l.gap, z, l.gw - .4, 1.5, 0xffe27a, .22, 1);
  }
  G.end();
}

function coins(V) { // they fall in one after the other, bounce once, and wait for you
  const G = V.coins; G.begin();
  for (const c of V.s.trail) {
    if (c.t < 0) continue;
    const u = Math.min(1, c.t / .34), hop = u < 1 ? (1 - u * u) * 9 : Math.abs(Math.sin((c.t - .34) * 9)) * Math.max(0, .7 - c.t) * 1.2;
    G.put(c.x, .62 + hop, -c.y, V.time * 4 + c.i * .5, 1, 0xffffff);
  }
  G.end();
}

// ---------- his ground ----------
function hazards(V) {
  const s = V.s, t = V.time, L = V.labels, b = s.boss; V.stamps.begin(); V.shards.begin(); V.paper.begin();
  for (const z of s.zones) {
    if (z.t <= 0) continue;
    const u = clamp(z.t / z.T, 0, 1), aiming = z.aim && z.track > 0, left = z.T - z.t, beat = .75 + .25 * Math.sin(t * (12 + u * 22));
    mark(V, z.x, -.6, z.w * (aiming ? .7 + .3 * u : 1), 9, aiming ? 0xffa03c : 0xff3d66, z.hit ? .95 : (aiming ? .4 : .42 + .4 * u) * beat);
    if (left < .32) V.stamps.put(z.x, Math.max(0, left / .32) ** 1.3 * 15, -1, 0, z.w / 3.6, 0xffffff);
    if (z.aim && !z.hit) L.text(aiming ? 'aiming' : 'here', z.x, .3, -8.6, .62, aiming ? 0xffd9a0 : COL.bad);
  }
  for (const f of s.frost) {
    const on = f.t > f.T, end = clamp((f.life - f.t) * 3, 0, 1);
    mark(V, f.x, -4, f.w, 16, on ? 0xbdf0ff : 0x7fd4ff, (on ? .8 : .22 + .3 * (f.t / f.T) * (.6 + .4 * Math.sin(t * 18))) * end);
    if (on)
      for (let i = 0; i < 6; i++)
        V.shards.put(f.x + (hash(i + f.x) - .5) * 2.8, 0, 2.6 - i * 2.5, i * 2, Math.min(1, (f.t - f.T) * 6) * end * (.9 + hash(i) * .5), 0xffffff, .1);
  }
  if (b?.id === 'cooldown' && s.frost.length && b.warm != null) {
    mark(V, b.warm * LANE, -4, LANE - .2, 16, 0xffb03c, .3 + .1 * Math.sin(t * 6), 1); L.text('warm', b.warm * LANE, .4, -9.5, .8, 0xffe27a);
  }
  for (const w of s.walls) wall(V, w);
  V.stamps.end(); V.shards.end(); V.paper.end();
}
function wall(V, w) { // small print with a way through it
  const P = V.paper, L = V.labels, z = -w.y, holes = [...w.gaps].sort((a, c) => a.x - c.x); let x = -W - .4;
  const block = to => {
    if (to - x < .25) return; const n = Math.max(1, Math.round((to - x) / 1.4)), q = (to - x) / n;
    for (let i = 0; i < n; i++) { const j = P.n; P.put(x + q * (i + .5), 0, z, 0, 1, 0xffffff, 0, 1 + ((i * 7) % 3) * .09); stretch(P, j, q - .05); }
  };
  for (const g of holes) { block(g.x - g.w / 2); x = g.x + g.w / 2; } block(W + .4);
  for (const g of w.gaps) { // the wrong way out is bigger and friendlier, as usual
    mark(V, g.x, z + 1.2, g.w - .3, 3, g.ok ? 0x9ff5ec : 0x4be08a, .3, 1);
    L.text(g.ok ? 'Decline' : 'Agree', g.x, g.ok ? 1.1 : 1.5, z, g.ok ? .72 : 1.1, g.ok ? COL.prize : 0x8dffb4);
  }
}

// ---------- him ----------
function boss(V, dt) {
  const s = V.s, b = s.boss, m = V.bm; V.bl = damp(V.bl || 0, 0, 4, dt);
  V.plates.begin(); V.barB.begin(); V.barF.begin(); m?.begin(); if (m && b) him(V, b, m, dt);
  m?.end(); V.plates.end(); V.barB.end(); V.barF.end();
}
function him(V, b, m, dt) {
  const L = V.labels, t = V.time, z = -b.y, hurt = b.st === 'stagger', size = 3.6 + (b.stage - 1) * .22; // bigger every stage
  const hop = hurt ? 0 : Math.abs(Math.sin(t * (b.y > 16 ? 6 : 3 + b.stage * .6))) * .35;
  const yaw = Math.sin(t * 1.5) * .12 + (hurt ? Math.sin(t * 9) * .3 : 0), roll = hurt ? Math.sin(t * 7) * .16 : Math.sin(t * 3) * .05;
  m.put(b.x, hop, z, yaw, size, 0xffffff, b.fl * .07, 1 + V.bl * .14 - (hurt ? .12 : 0), hurt ? -.22 : V.bl * .25, roll);
  if (Math.floor(t * 1.9) !== V.bst && b.y > 16) { V.bst = Math.floor(t * 1.9); sfx('boss_step', { vol: .6 }); V.shake.add(.12); }
  if (b.fl > .8 && Math.random() < .25) V.bits.burst(b.x, 2.5, z + 1, C.plum, 1);
  // he is starting to smoke
  if (b.stage > 1 && Math.random() < dt * 7 * (b.stage - 1))
    V.bits.burst(b.x + (Math.random() - .5) * 2, 3.8, z, 0x5b4a56, 1, { v: .6, up: 3, g: -3, life: 1.1, s: 1.5 });
  // one ring per tier still shut
  if (b.id === 'pass')
    for (let i = b.mark; i < 4; i++)
      V.plates.put(b.x, .9 + (i - b.mark) * .95 + hop, z, t * (i % 2 ? .6 : -.6), 3.9, [0xb87a4a, 0xc8d2da, 0xffc23d, 0x7de0ff][i], hurt ? .4 : 0);
  if (!(V.busy && V.wordR > 2)) { // while something big is being said there, his bar at the top is enough
    L.text(fmt(Math.ceil(b.hp)), b.x, 5.6, z, 1.7, COL.bad); if (hurt) L.text('now!', b.x, 7, z, .9 + Math.sin(t * 16) * .06, 0xffe27a);
  }
  if (b.id === 'install' && b.st === 'fight' && b.inst > 0) installBar(V, b, z, t);
}
function installBar(V, b, z0, t) { // at his feet, where you are looking anyway
  const z = z0 + 3;
  const w = 5.2, u = Math.min(1, b.inst), hot = u > .6, y = .7, B = V.barB, F = V.barF;
  B.put(b.x, y, z, 0, 1.15, 0xffffff); stretch(B, B.n - 1, w + .25);
  F.put(b.x - w / 2 * (1 - u), y, z + .06, 0, 1.15, !hot ? 0x4be08a : Math.sin(t * 16) > 0 ? 0xff5a7d : 0xffb03c, .2); stretch(F, F.n - 1, w * u);
  V.labels.text('Installing ' + Math.floor(u * 100) + '%', b.x, y + 1, z, .72, hot ? COL.bad : COL.white);
}
