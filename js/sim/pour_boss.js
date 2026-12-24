// He comes last. Every boss reaches down into the field in his own way, and always shows it once before he can be beaten.
// Two halves: at half he breaks the barrel, and for ten seconds everything you built runs at once.
import { clamp } from '../core/rng.js';
import { BOSSES, FLOOD, FLOODFLOW, FENCE } from './pour_data.js';

const FIRST = 13;    // seconds of ordinary pouring that his first half takes
const SECOND = .62;  // share of a competent flood that his second half takes
const STAG = 1.1, SHOW = 6.2; // how long he reels, and the least his second half lasts after that
const HOLD = 1.7;    // where he stops during the first half

export function bossIn(s) {
  const id = (s.o.boss ?? s.o.region ?? 0) % 5, B = BOSSES[id];
  const hp = s.load(FIRST, s.wave) / s.hard * s.mild * .7, b = { ...B, boss: 1, n: id, type: 'boss', x: 7.4, z: -1.5, hp, max: hp, due: 0, fl: 0, r: 1.1, size: 3, stage: 1, st: 'in', atk: 2.2, adds: 2.6, slam: 0, seen: 0, ph: 0 };
  s.boss = b; s.foes.push(b); s.ev.push({ e: 'boss', b });
}
// 0..1 for the bar: each half of it is one half of the fight, however long that half is.
export const bossBar = b => b.stage === 1 ? .5 + .5 * b.hp / b.max : .5 * b.hp / b.max;

// Gives back what was more than he could feel; that goes on to whoever stands around him.
export function bossHurt(s, b, d) {
  if (b.st === 'in' || b.st === 'stagger' || b.hp <= 0) return d;
  // nobody goes down before we have seen what he does, and the barrel gets its moment however well you have built
  const least = b.stage > 1 ? b.max * (1 - (b.tm - STAG) / SHOW) : b.shown ? 0 : b.max * .4, was = b.hp;
  b.hp = Math.max(Math.min(was, least), was - d); b.fl = 1; d -= was - b.hp;
  if (b.hp > 0) return d;
  if (b.stage === 1) { crack(s, b); return 0; }
  b.hp = 0; b.dead = 1; s.boss = null; s.pops++;
  s.ev.push({ e: 'bossdead', x: b.x, z: b.z, b }); s.q.length = 0; for (const f of s.foes) if (f !== b && !f.dead) s.pop(f);
  for (const q of [...s.f.signs]) s.unsign(q); s.state = 'won'; s.rest = 1.5; return 0;
}
// Halfway. He staggers into the barrel.
function crack(s, b) {
  b.stage = 2; b.st = 'stagger'; b.tm = 0; b.due = 0;
  b.max = b.hp = (s.value * .75) * FLOODFLOW * FLOOD * SECOND * s.mild; for (const q of [...s.f.signs]) s.unsign(q);
  s.flood = FLOOD; s.close(); s.ev.push({ e: 'flood' });
  // and everybody he knows comes with him
  const sec = 1.6, hp = s.value * .75 * FLOODFLOW * sec * s.mild; for (let i = 0; i < 4; i++) s.group('grunt', hp * .55, s.t + .6 + i * 2.1, { most: 34 });
  s.q.sort((a, c) => a.at - c.at);
}

export function bossStep(s, b, dt) {
  b.seen += dt; b.moving = 0; const to = b.stage === 1 ? HOLD : FENCE + 1.35;
  if (b.stage > 1) b.tm += dt;
  if (b.st === 'stagger') { b.x = Math.min(4.2, b.x + 1.2 * dt * Math.max(0, 1 - b.tm)); if (b.tm > STAG) { b.st = 'fight'; s.ev.push({ e: 'roar' }); } return; }
  const sp = b.st === 'in' ? 1.9 : b.stage === 1 ? .12 : clamp((b.x - to) / 9, .3, .55); // he arrives about when the flood runs out
  if (b.x > to) { b.x -= sp * dt; b.moving = 1; }
  if (b.st === 'in') { if (b.x < 3.6) { b.st = 'fight'; s.ev.push({ e: 'roar' }); } return; }
  if (b.x <= FENCE + 1.4 && (b.slam += dt) > 1.3) { b.slam = 0; s.ev.push({ e: 'slam' }); s.gnaw(11, 'boss'); if (s.over) return; }
  if (b.stage > 1) return;
  if ((b.adds -= dt) <= 0) { b.adds = 5.2; const hp = s.load(3.2, s.wave) * .3; s.group(b.i % 2 ? 'runner' : 'grunt', hp, s.t, { most: 20 }); s.q.sort((a, c) => a.at - c.at); }
  if ((b.atk -= dt) <= 0) { b.atk = TRICKS[b.id]?.(s, b) ?? 9; b.i = (b.i || 0) + 1; b.shown = 1; }
}

const TRICKS = {
  // He hangs a sign over your best gate. It is only a sign: enough balls bring it down.
  install(s, b) {
    if (s.f.signs.length) return 2;
    const g = [...s.f.gates].filter(g => g.kind === 'gate' || g.kind === 'split').sort((a, c) => c.seen * (c.n - 1) - a.seen * (a.n - 1))[0]; if (!g) return 5;
    const hp = Math.round(16 + s.value * .6), q = { g: g.i, hp, max: hp, tip: s.rng.chance(.5) ? 1 : -1, t: s.t, hit: -9 };
    s.f.signs.push(q); s.ev.push({ e: 'sign', s: q }); return 8.5;
  },
};
