// Five bosses, five different fights. Each has three stages: at every mark he staggers, drops something for you, and comes back with a new trick.
import { clamp } from '../core/rng.js';
import { BOSSES, LANE } from './bridge_data.js';

const BS = 22; // seconds of your fire a boss is worth, before he staggers
const novice = s => s.d < 1; // the first level anyone plays: the same lessons, at half price
const slamShare = s => novice(s) ? .12 : .22 + Math.min(.2, s.d * .012); // how much of the crew a slam takes
// time to get out of the way; sliding needs more
const warn = s => (novice(s) ? 1.7 : Math.max(.95, 1.45 - s.d * .03)) + (s.twist === 'ice' ? .4 : 0);

export const bossLoad = s => s.load(s.d < 1 ? 13 : BS + s.d * .25, true, .9);
export function enterBoss(s, o = {}) {
  const first = s.queue.length > 0, id = first ? s.queue[0] : (s.o.boss ?? s.o.region ?? 0) % 5, b = BOSSES[id];
  const hp = (s.sized ?? bossLoad(s)) * (first ? .55 : s.twist === 'finale' ? .85 : 1), left = s.bossLeft ?? 1;
  s.sized = null;
  s.boss = {
    ...b, x: 0, y: 48, hold: o.visit ? 17 : 15, visit: o.visit, hp: hp * left, max: hp,
    st: 'in', stage: 1, mark: 0, marks: b.id === 'pass' ? [.8, .6, .4, .2] : [2 / 3, 1 / 3],
    tm: 0, atk: 1.4, i: 0, seen: 0, fl: 0,
  };
  s.ev.push({ e: 'boss', b: s.boss, first: !s.met, again: !!s.met, visit: !!o.visit }); s.met = 1;
}

export function bossHit(s, d) {
  const b = s.boss; if (!b || b.hp <= 0 || b.y > 32 || b.st === 'leave') return; if (b.st === 'stagger') d *= 1.5;
  b.hp -= d; b.fl = 1; b.got = (b.got || 0) + d; s.charge(.024 * d / Math.max(1, s.solid));
  if (b.visit) { b.hp = Math.max(b.hp, b.max * .75); return; } // he only came to look
  const m = b.marks[b.mark];
  if (m != null && b.hp <= b.max * m) { b.hp = b.max * m; b.mark++; stagger(s, b); return; }
  if (b.hp <= 0) { b.hp = 0; s.bossDead(b); }
}

function stagger(s, b) {
  const pass = b.id === 'pass'; b.stage = pass ? 1 + Math.ceil(b.mark / 2) : b.mark + 1;
  b.st = 'stagger'; b.tm = 0;
  b.inst = 0; b.got = 0;
  b.wait = 1; b.atk = 1;
  s.zones = s.zones.filter(z => z.hit || z.owed); s.bolts.length = 0;
  // Five short tiers and a strong crew: the Pass could die without lifting a hand. A tier that did not get its turn drops its stamp as it breaks.
  // Never two of those in the air at once: there must always be ground to run to.
  if (pass) { if (!b.swung && b.mark < 4 && !s.zones.some(z => !z.hit)) { slam(s, b); s.zones.at(-1).owed = 1; } b.swung = 0; }
  s.frost.length = 0; s.ev.push({ e: 'stagger', stage: b.stage, x: b.x, y: b.y, pass, mark: b.mark });
  if (pass) { // a tier unlocked: one is a reward, one is a bill. Both are readable in time.
    const g = s.rng.chance(.5) ? 1 : -1, free = s.rng.chance(.5);
    s.gate(g * 2.5, 4.8, '+', s.plus(.24), .2, { y: 22, wrap: free ? 'Free' : 'Premium' });
    s.gate(-g * 2.5, 4.8, '-', Math.max(1, s.plus(.22)), .2, { y: 22, wrap: free ? 'Premium' : 'Free' });
  } else s.gate(s.rng.pick([-LANE, 0, LANE]), 3, '+', s.plus(.3), .2, { y: 17 });
}

export function bossStep(s, dt) {
  const b = s.boss; b.fl = Math.max(0, b.fl - dt * 8); b.seen += dt; hazards(s, dt); if (s.over || s.boss !== b) return;
  if (b.st === 'leave') { b.y += 13 * dt; if (b.y > 50) { s.bossLeft = b.hp / b.max; s.boss = null; } return; }
  if (b.visit && b.seen > b.visit) { b.st = 'leave'; s.ev.push({ e: 'bossleft' }); return; }
  const hold = Math.max(3.2, (b.id === 'pass' && b.stage === 3 ? 11 : b.hold) - Math.max(0, b.seen - 48) * .6); // wait too long and he comes to you
  if (b.y > hold + .05) b.y -= (b.y > 20 ? 10 : 4) * dt;
  b.x += clamp(Math.sin(b.seen * .7) * 2.5 - b.x, -1.7 * dt, 1.7 * dt);
  if (b.st === 'in') { if (b.y > 20) return; b.st = 'fight'; }
  if (b.y < 3.4 && (b.bt = (b.bt || 0) + dt) > .5) { b.bt = 0; s.lose(2 + s.n * .12, 'boss'); if (s.over) return; }
  if (b.st === 'stagger') { if ((b.tm += dt) > (b.id === 'pass' ? 1.3 : 2)) { b.st = 'fight'; s.ev.push({ e: 'bossmove', m: 'roar' }); } return; }
  if (b.visit) { if (timer(b, dt, 2.6)) { slam(s, b); s.zones.at(-1).soft = 1; } return; }
  TRICKS[b.id](s, b, dt);
}
const timer = (b, dt, every) => (b.atk -= dt) <= 0 ? (b.atk = every, b.i++, true) : false;

// ---------- things they all know ----------
function slam(s, b, two) {
  const T = warn(s), k = slamShare(s), x = clamp(s.x, -3.3, 3.3); s.zones.push({ x, w: 3.6, t: 0, T, k }); s.ev.push({ e: 'bossmove', m: 'slam' });
  if (two) s.zones.push({ x: x > 0 ? x - 3.8 : x + 3.8, w: 3.4, t: -.75, T, k }); // then the place you ran to, later enough to run back
}
const adds = (s, sec, type = 'grunt') => { s.horde(0, 7, novice(s) ? sec * .55 : sec, type); s.ev.push({ e: 'bossmove', m: 'add' }); };

const TRICKS = {
  // A bar over him fills. Hurt him enough and it is cancelled. Do not, and he installs himself on half the deck.
  install(s, b, dt) {
    const every = Math.max(2.1, 3.7 - b.stage * .35 - s.d * .05); b.need = b.max * .13;
    if (b.wait > 0) { b.wait -= dt; b.got = 0; } else {
      b.inst = (b.inst || 0) + dt / [10, 8.5, 7.5][b.stage - 1];
      if (b.got >= b.need) { b.inst = 0; b.wait = 2.6; s.charge(.08); s.ev.push({ e: 'cancel', x: b.x, y: b.y }); } else if (b.inst >= 1) {
        b.inst = 0; b.wait = 3;
        b.atk = 3;
        s.zones.push({ x: s.x >= 0 ? 2.5 : -2.5, w: 5, t: 0, T: warn(s) + .25, k: slamShare(s) * 1.4, big: 1 });
        s.ev.push({ e: 'installed' });
        if (b.stage > 1 || s.twist === 'popups') s.board(s.x >= 0 ? -1 : 1, .9);
      }
    }
    if (timer(b, dt, every)) { if (b.stage > 1 && b.i % 3 === 2) adds(s, 1.1); else slam(s, b, b.stage === 3 && s.d > 0); }
  },
  // He puts your guns on cooldown. Frost covers the deck except for one warm lane, and the warm lane keeps moving.
  cooldown(s, b, dt) {
    if ((b.cy = (b.cy ?? 0) - dt) <= 0) {
      b.cy = 5.8 - b.stage * .5; const L = [-1, 0, 1].filter(i => i !== b.warm), w = b.warm = s.rng.pick(L);
      for (const i of [-1, 0, 1])
        if (i !== w) s.frost.push({ x: i * LANE, w: LANE + .02, t: 0, T: 1.4 + (s.twist === 'ice' ? .4 : 0), life: b.cy + 1.2 });
      s.ev.push({ e: 'bossmove', m: 'frost' });
    }
    b.linger = b.stage > 1 ? 1 : .3;
    if (timer(b, dt, Math.max(2.4, 4 - b.stage * .4 - s.d * .04))) {
      if (b.stage > 1 && b.i % 3 === 0) adds(s, 1.2); else if (b.stage === 3 && b.i % 3 === 1) slam(s, b); else {
        s.logs.push({ y: b.y, gap: clamp(b.warm * 2.9, 1.9 - s.half, s.half - 1.9), gw: 3.6, ice: 1 }); s.ev.push({ e: 'bossmove', m: 'roll' });
      }
    }
  },
  // Five tiers of armour. Every tier that falls off opens a free reward and a premium one.
  pass(s, b, dt) {
    if (!timer(b, dt, Math.max(1.9, 3.7 - b.stage * .5 - s.d * .04))) return;
    b.swung = 1;
    if (b.stage === 3) return slam(s, b, b.i % 2 === 0);
    if (b.i % 3 === 1) {
      s.horde(s.rng.pick([-2.5, 2.5]), 4.6, 1.3, 'shield'); s.ev.push({ e: 'bossmove', m: 'add' });
    } else if (b.stage === 2 && b.i % 3 === 2) adds(s, 1.4, 'runner'); else slam(s, b);
  },
  // It aims at where you are going to be, and it has been watching what you shoot.
  algorithm(s, b, dt) {
    if (!timer(b, dt, Math.max(2, 3.7 - b.stage * .4 - s.d * .04))) return;
    if (b.stage > 1 && b.i % 2 === 0) return copy(s, b);
    const ice = s.twist === 'ice', aim = t => ({ x: s.x, w: 3, t, T: ice ? 1.8 : 1.55, track: ice ? .85 : 1.02, aim: 1, k: slamShare(s) });
    s.zones.push(aim(0)); if (b.stage === 3) s.zones.push(aim(-.95));
    s.ev.push({ e: 'bossmove', m: 'aim' }); if (b.i % 3 === 0) s.horde(0, 7, 1.1, 'grunt');
  },
  // Walls of text with one gap marked Decline. Later the gap wanders, and later still there is a bigger, friendlier gap marked Agree.
  terms(s, b, dt) {
    if (!timer(b, dt, Math.max(2.5, 4.3 - b.stage * .35 - s.d * .035))) return;
    if (b.i % 3 === 0) return b.stage > 1 && b.i % 2 === 0 ? adds(s, 1.3) : slam(s, b);
    const m = s.half - 1.9, x = s.rng.r(-m, m), gaps = [{ x, w: 3.7 - Math.min(.5, s.d * .035), ok: 1 }];
    if (b.stage === 3) {
      gaps[0].x = (x > 0 ? 1 : -1) * Math.max(1.6, Math.abs(x)); gaps[0].x = clamp(gaps[0].x, -m, m);
      gaps.push({ x: gaps[0].x > 0 ? -2.7 : 2.7, w: 3.4 });
    }
    s.walls.push({ y: b.y, gaps, sl: b.stage === 2 ? (x > 0 ? -1.3 : 1.3) : 0, m }); s.ev.push({ e: 'bossmove', m: 'wall' });
  },
};

// The Algorithm's version of your own weapon.
function copy(s, b) {
  const id = s.gun.id, X = s.x, y = b.y, aimed = (x, sp, o = {}) => {
    const T = y / sp; s.bolts.push({ x: b.x, y, vx: (x - b.x) / T, vy: -sp, r: .35, w: id, wait: 0, ...o });
  };
  s.ev.push({ e: 'copy', w: id });
  if (id === 'mortar') {
    for (const i of [0, 1, 2]) s.zones.push({ x: clamp(X + (i - 1) * 3.6, -4, 4), w: 2.3, t: -i * .5, T: warn(s), k: slamShare(s) * .7 }); return;
  }
  if (id === 'pea') for (let i = 0; i < 4; i++) aimed(X, 13, { wait: i * .25 });
  if (id === 'scatter') for (const i of [-1, 0, 1]) aimed(X + i * 3.5, 12);
  if (id === 'lance') aimed(X, 24, { wait: .55, r: .5, big: 1 });
  if (id === 'frost') for (let i = 0; i < 3; i++) aimed(X + (i - 1) * 1.8, 11, { wait: i * .3 });
  if (id === 'arc') for (const i of [-1, 1]) aimed(X + i * 1.9, 11, { zig: i });
  if (id === 'twin') for (const i of [-1, 1]) { aimed(X + i * 2.3, 13); aimed(X + i * 2.3, 13, { wait: .5 }); }
}

function hazards(s, dt) {
  const R = s.radius;
  for (const f of s.frost) f.t += dt; s.frost = s.frost.filter(f => f.t < f.life);
  if (!(s.rushT > 0) && s.frost.some(f => f.t > f.T && Math.abs(s.x - f.x) < f.w / 2)) {
    if (!(s.frozen > 0)) s.ev.push({ e: 'freeze' }); s.frozen = Math.max(s.frozen, s.boss?.linger || .3);
  }
  for (const b of s.bolts) {
    if (b.wait > 0) { b.wait -= dt; continue; } b.x += b.vx * dt;
    b.y += b.vy * dt; b.age = (b.age || 0) + dt;
    const x = b.x + (b.zig ? Math.sin(b.age * 5) * 1.3 * b.zig : 0); b.px = x;
    if (b.y < R * .6 && b.y > -R && !b.done && Math.abs(x - s.x) < R * .62 + b.r) {
      b.done = 1; s.lose(Math.max(1, s.n * (b.big ? .16 : .07) + 1), 'bolt');
      if (b.w === 'frost') s.sluggish = 1.6; s.ev.push({ e: 'bolted', x });
      if (s.over) return;
    }
  }
  s.bolts = s.bolts.filter(b => !b.done && b.y > -5);
  for (const w of s.walls) {
    const p = w.y; w.y -= 8 * dt;
    if (w.sl) { const g = w.gaps[0]; g.x += w.sl * dt; if (Math.abs(g.x) > w.m) { g.x = clamp(g.x, -w.m, w.m); w.sl *= -1; } }
    if (!(p > 0 && w.y <= 0)) continue;
    const by = g => Math.abs(s.x - g.x) + R * .75 - g.w / 2, over = by(w.gaps[0]), yes = w.gaps[1] && by(w.gaps[1]) < .5;
    if (over <= 0) { s.ev.push({ e: 'declined' }); if (over > -.2) s.close(-over); } else {
      s.lose(Math.max(1, s.n * (yes ? .25 : clamp(over / (R * 1.5), .06, 1) * .5)), yes ? 'agree' : 'terms');
      if (yes) s.ev.push({ e: 'agreed' }); if (s.over) return;
    }
  }
  s.walls = s.walls.filter(w => w.y > -7);
}
