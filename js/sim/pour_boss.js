// He comes last. Every boss reaches down into the field in his own way, and always shows it before he can be beaten.
// Two halves: at half he is knocked into the barrel, and for ten seconds everything you built runs at once.
// How much he takes is settled by the level alone (s.pace), the same at every try: whoever built better is rid of him sooner, and further from the fence.
import { clamp } from '../core/rng.js';
import { BOSSES, FLOODFLOW, FENCE, CUP, FLOW, SWAP } from './pour_data.js';

const FIRST = s => s.d > 1 ? 16 + s.d * .3 : s.endless ? 13 : 58; // seconds of ordinary pouring that his first half takes (on the first level people come to him with ten times what the level asks for)
const SECOND = s => s.d > 1 ? 7.7 : s.endless ? 5 : 18; // and seconds of the barrel for his second: from the second level on it is a near thing
const BARREL = FLOODFLOW / (CUP / (CUP / FLOW + SWAP)) * .8;
const TIRED = 18;
const STAG = 1.1, SHOW = 3; // how long he reels, and the least each half lasts after that: he has to be seen, no more. What he cannot feel in that time is not shot at him, but kept
const WALK = 8, BLOW = 6; // seconds from his roar to the fence once the barrel runs, for somebody who was slow with his first half; and what each blow takes
const PACE = 2.8 / WALK;  // so this is how fast he walks, whoever threw him
const SWIFT = 5, LATE = 20, FAR = 4.7; // and that is what a fast first half is for: whoever has him halfway in so many seconds throws him to the end of the shelf, twice as far from the fence. From LATE on he only reels
export const FLIGHT = .85; // seconds he is in the air
const HOLD = 1.5;    // where he stops during the first half

export function bossIn(s) {
  const id = ((s.o.boss ?? s.o.region ?? 0) + s.round) % 5, B = BOSSES[id];
  const hp = s.pace * FIRST(s) * (B.less || 1), b = { ...B, boss: 1, n: id, type: 'boss', x: 7.4, z: -1.5, hp, max: hp, due: 0, fl: 0, r: 1.1, size: 3, stage: 1, came: s.t, quick: 0, st: 'in', atk: 1, adds: 3, slam: 0, fed: 0, seen: 0, ph: 0, i: 0 };
  s.boss = b; s.foes.push(b); s.ev.push({ e: 'boss', b });
}
// 0..1 for the bar: each half of it is one half of the fight, however long that half is.
export const bossBar = b => b.stage === 1 ? .5 + .5 * b.hp / b.max : .5 * b.hp / b.max;

// Nobody goes down before we have seen what he does.
const least = b => b.max * (1 - (b.stage > 1 ? b.tm - STAG : b.seen) / SHOW);
// What he can feel right now. More than that is not worth shooting at him.
export const bossRoom = b => b.hp - Math.max(0, least(b) - b.max * .06);
// Gives back what was more than he could feel; that goes on to whoever stands around him.
export function bossHurt(s, b, d) {
  if (b.st !== 'fight' || b.hp <= 0) return d;
  if (b.stage === 1 && b.seen > TIRED) d *= 1 + (b.seen - TIRED) / TIRED; // the longer he has stood in it, the more it hurts: nobody wants to watch the same thing for a minute
  const was = b.hp; b.hp = Math.max(Math.min(was, least(b)), was - d); b.fl = 1; d -= was - b.hp;
  if (b.hp > 0) return d;
  if (b.stage === 1) { crack(s, b); return 0; }
  b.hp = 0; b.dead = 1; s.boss = null; s.pops++; calm(s);
  s.ev.push({ e: 'bossdead', x: b.x, z: b.z, b }); s.q.length = 0; for (const f of s.foes) if (f !== b && !f.dead) s.pop(f);
  s.state = 'won'; s.rest = 1.5; s.undo = null; if (!(s.flood > 0)) s.close(); // the barrel runs dry and what is in the air lands: it all counts for the star
  return 0;
}
// Take down everything he hung up, locked, tilted or unrolled.
function calm(s) { for (const q of [...s.f.signs]) s.unsign(q); if (s.toll) { s.toll = null; s.ev.push({ e: 'tollgone' }); } if (s.f.sheet) { s.f.sheet = null; s.ev.push({ e: 'sheetgone' }); } s.tilt = null; s.f.lean = 0; s.cup.lock = 0; }

// Halfway. He is knocked back into the barrel.
function crack(s, b) {
  calm(s); b.stage = 2; b.st = 'stagger'; b.tm = 0; b.due = 0; const gold = s.d <= 1 ? 2.2 : 1, make = s.pace * BARREL * gold; // what the barrel should bring in each second
  b.max = b.hp = make * SECOND(s) * Math.sqrt(b.less || 1); // (less: how much he takes by himself. The Battle Pass eats half of what you make; the Algorithm's field makes the most)
  b.quick = clamp((LATE - (s.t - b.came)) / (LATE - SWIFT), 0, 1); b.x0 = b.x; b.x1 = Math.max(Math.min(4.2, b.x + .6), b.x + .6 + (FAR - b.x - .6) * b.quick);
  s.flood = s.floodFor; s.close(); s.cup.swap = 0; s.ev.push({ e: 'flood' });
  for (let i = 0; i < 4; i++) s.group('grunt', make * .8, s.t + .6 + i * 2, { most: 34 }); // and everybody he knows comes with him
  s.q.sort((a, c) => a.at - c.at);
}

// A fight nobody is winning has to end: after a while he comes to the fence himself, and hits harder the longer he stands there.
export function bossStep(s, b, dt) {
  if (b.stage === 1 && !b.late && b.seen > (s.endless ? 60 : 110)) { b.late = 1; s.ev.push({ e: 'late' }); }
  b.moving = 0; const to = b.stage === 1 && !b.late ? HOLD : FENCE + 1.35; if (b.stage > 1) b.tm += dt;
  if (b.st === 'stagger') { const u = Math.min(1, b.tm / (b.quick ? FLIGHT : 1)); b.x = b.x0 + (b.x1 - b.x0) * u * (2 - u); if (b.quick > 0 && !b.down && u === 1) { b.down = 1; s.ev.push({ e: 'thud', b }); } if (b.tm > STAG) { b.st = 'fight'; b.from = b.x; s.ev.push({ e: 'roar' }); } return; }
  if (b.st === 'fight') b.seen += dt;
  const sp = b.stage === 1 && b.x > 3.6 ? 1.9 : b.late && b.stage === 1 ? .4 : b.stage === 1 ? .12 : Math.min(PACE, Math.max(.2, (b.from - to) / WALK));
  if (b.x > to) { b.x -= sp * dt; b.moving = 1; }
  if (b.st === 'in') { if (b.x < 5) { b.st = 'fight'; s.ev.push({ e: 'roar' }); } return; }
  if (b.x <= FENCE + 1.4 && (b.slam += dt) > 1.3) { b.slam = 0; s.ev.push({ e: 'slam' }); b.slams = (b.slams || 0) + 1; s.gnaw(BLOW * 1.15 ** Math.max(0, b.slams - 8), 'boss'); if (s.over) return; }
  if (b.stage > 1) return;
  if ((b.adds -= dt) <= 0) { b.adds = 5; // his tricks cost you balls; those who come with him know that
    s.group(b.i % 2 ? 'runner' : 'grunt', s.pace * 1.3, s.t, { most: 24 }); s.q.sort((a, c) => a.at - c.at); }
  STEPS[b.id]?.(s, b, dt); if ((b.atk -= dt) <= 0) { b.atk = TRICKS[b.id](s, b); b.i++; }
}

// What he does, and how long until he does it again.
const TRICKS = {
  // He hangs a sign over your best gate. It is only a sign: enough balls bring it down.
  install(s, b) {
    if (s.f.signs.length) return 2;
    const g = [...s.f.gates].filter(g => (g.kind === 'gate' || g.kind === 'split') && !g.bad).sort((a, c) => c.seen * (c.n - 1) - a.seen * (a.n - 1))[0]; if (!g) return 5;
    const hp = Math.round(16 + s.value * .6), q = { g: g.i, hp, max: hp, tip: s.rng.chance(.5) ? 1 : -1, t: s.t, hit: -9 };
    s.f.signs.push(q); s.undo = null; s.ev.push({ e: 'sign', s: q }); return 8.5;
  },
  // He puts a clock on your cup. It runs by itself, but tapping is quicker, as always.
  cooldown(s, b) { if (s.cup.lock) return 2; s.cup.lock = 4; s.cup.lockT = 1.7; s.ev.push({ e: 'lock' }); return 8; },
  // He sets up a booth over one half of the tray, and changes sides.
  pass(s, b) { s.toll = { side: s.toll ? -s.toll.side : s.rng.chance(.5) ? 1 : -1, on: false, t: 0 }; s.ev.push({ e: 'booth', side: s.toll.side }); return 6; },
  // The whole board leans to where you pour. It takes a moment to tip, and he looks there first.
  algorithm(s, b) { const side = Math.abs(s.cup.x) < .4 ? (s.rng.chance(.5) ? 1 : -1) : Math.sign(s.cup.x); s.tilt = { side, t: 0 }; s.ev.push({ e: 'lean', side }); return 7.5; },
  // Small print, rolled out over the whole field. Tear a hole in it where you want one.
  terms(s, b) {
    const up = s.f.sockets.filter(q => q.y > 7 && q.id).reduce((a, q) => Math.max(a, q.n), 1), hp = Math.round(12 + 1.5 * up); // (your upper gate is rarely full, and he knows)
    s.f.sheet = { y: 7.05, t: s.t, panels: Array.from({ length: 5 }, (_, i) => ({ i, hp, max: hp, hit: -9 })) }; s.ev.push({ e: 'unroll' }); return 10.5;
  },
};
const STEPS = {
  pass(s, b, dt) { const q = s.toll; if (q && !q.on && (q.t += dt) > 1.2) { q.on = true; s.ev.push({ e: 'boothdown', side: q.side }); } },
  algorithm(s, b, dt) { const q = s.tilt; if (!q) return; q.t += dt; const want = q.t > 1 && q.t < 5.6 ? q.side * 5.2 : 0; s.f.lean += clamp(want - s.f.lean, -9 * dt, 9 * dt); if (q.t > 6.4) s.tilt = null; },
};
