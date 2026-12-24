// The Bridge, in pieces of 5 to 12 seconds. Every beat asks for two or three things at once in different places,
// and `hard` decides how much more they ask for than one crew can fire in that time.
// s.side is where the good thing is. Never two bad choices: a beat with a red gate always has a plain good one beside it.
import { LANE } from './bridge_data.js';

const small = n => Math.max(1, Math.round(n / 22)); // the little +1s in a row

export const BEATS = {
  // ---------- breath ----------
  gates(s, c) {
    const big = Math.max(s.plus(c.r.r(.42, .62)), s.beat < 1 ? s.behind() : 0), little = Math.max(1, Math.round(big * .35)), red = c.d >= 2 && !s.o.demo && s.twist !== 'fine' && c.r.chance(.35);
    const pair = s.pairId = (s.pairId || 0) + 1; // the pair may trade numbers on "Subject to change"
    s.gate(c.side * 2.5, 4.8, '+', big, 0, { pair });
    if (red) s.gate(-c.side * 2.5, 4.8, '-', Math.max(1, Math.round(little * .8)), 0, { pair }); else s.gate(-c.side * 2.5, 4.8, '+', little, 0, { pair });
    s.horde(0, 6, 1.9 * c.hard, 'grunt', 1.7);
    return 5.4;
  },
  logs(s, c) {
    const cnt = 2 + Math.min(3, Math.floor(c.d / 3));
    for (let i = 0; i < cnt; i++) s.log(.4 + i * 2.1);
    s.gate(c.r.pick([-3.3, 3.3]), 2.8, '+', s.plus(.35), 1.4 + cnt * 1.05);
    return 3.6 + cnt * 2.1;
  },
  toll(s) { s.booths(); return 9.2; },
  // ---------- build ----------
  stream(s, c) {
    for (let i = 0; i < 13; i++) s.gate(c.side * LANE, 2.9, '+', small(c.n), .3 + i * .55, { small: 1 });
    s.horde(-c.side * 1.7, 6, 3.2 * c.hard, 'grunt', .6);
    s.horde(-c.side * 1.7, 6, 1.9 * c.hard, 'grunt', 4.6);
    return 9.5;
  },
  jar(s, c) {
    s.jar(c.side * LANE, 3.2 * c.hard);
    s.horde(-c.side * 2, 5, 3.1 * c.hard, 'grunt', 1);
    if (c.d > 2) s.horde(-c.side * 3, 3, .6 * c.hard, 'runner', 5);
    return 10;
  },
  shootgate(s, c) { // one small sure thing, one that pays if you stand there and shoot
    s.gate(c.side * 2.5, 4.8, '±', -Math.max(1, Math.round(s.plus(.6))), 0, { grow: 1 });
    s.gate(-c.side * 2.5, 4.8, '+', Math.max(1, Math.round(s.plus(.12))));
    s.horde(0, 5, 2.4 * c.hard, 'grunt', 3.2);
    return 6.4;
  },
  cage(s, c) { // your people, being carried off
    s.cage(c.side * 1.8, 2.4 * c.hard);
    s.horde(-c.side * 2.6, 4.4, 3 * c.hard, 'grunt', 1.4);
    return 9.5;
  },
  popup(s, c) { // the advert stands in front of the thing you want
    s.board(c.side, .1);
    s.jar(c.side * 3.2, 3 * c.hard, .6);
    s.horde(c.side * 2.2, 4.6, 3.4 * c.hard, 'grunt', 1.4);
    for (let i = 0; i < 8; i++) s.gate(-c.side * LANE, 2.9, '+', small(c.n), 1 + i * .8, { small: 1 });
    return 10.5;
  },
  // ---------- spike ----------
  signature(s, c) { // the advert itself: +1s on one side, a jar on the other, everyone else in the middle
    for (let i = 0; i < 14; i++) s.gate(c.side * 3.5, 2.6, '+', small(c.n), .3 + i * .6, { small: 1 });
    s.jar(-c.side * 3.5, (c.d < 1 && !s.o.demo ? 2.2 : 3) * c.hard);
    s.horde(0, 3.6, 3.6 * c.hard, 'grunt', 1.2);
    if (c.d >= 1) s.horde(0, 3.2, 1.2 * c.hard, 'brute', 5.5);
    return 11.5;
  },
  flood(s, c) { // the whole width of the deck, more than you can shoot: this is what Rush is for
    s.ev.push({ e: 'flood' });
    s.horde(0, 9, 4.4 * c.hard, 'grunt', .8);
    if (c.d < 1 && !s.endless) s.q.push({ at: s.t + 3.4, k: 'giant', x: 0 }); // first level: one big one instead of the second row
    else s.horde(0, 9, 1.4 * c.hard, c.d >= 3 ? 'shield' : 'grunt', 3.4);
    s.gate(c.side * LANE, 2.9, '+', s.plus(.45), 4.2);
    if (c.d < 1 && !s.endless) return 11; // time to get your breath back after him
    return 9.6;
  },
  elite(s, c) {
    s.horde(0, 8, 2.8 * c.hard, 'brute', .3);
    s.horde(0, 8, 1.8 * c.hard, 'grunt', 2.6);
    s.gate(c.side * LANE, 2.8, '+', s.plus(.4), 3.4);
    return 9;
  },
  bombs(s, c) {
    s.horde(0, 8, 4.3 * c.hard, 'grunt', .2);
    s.horde(0, 7, .5, 'bomber', 1);
    s.jar(c.side * LANE, 2.8 * c.hard, 2.6);
    return 10;
  },
  rush(s, c) { // runners
    s.horde(0, 9, 1.7 * c.hard, 'runner', .3);
    s.horde(0, 9, 1.4 * c.hard, 'runner', 3.2);
    s.gate(c.side * LANE, 2.8, '+', s.plus(.42), 2);
    return 7.6;
  },
  squeeze(s, c) {
    s.gate(-c.side * 3.4, 3.2, '×', 2);
    s.gate(c.side * 1.7, 6.2, '-', Math.max(1, s.plus(.25)));
    s.horde(-c.side * 3.3, 3, 2.8 * c.hard, 'shield', .4);
    s.horde(c.side * 1.5, 6, 2.3 * c.hard, 'grunt', 2.5);
    return 8.6;
  },
  // ---------- the big one ----------
  visit(s) { s.startBoss({ visit: 9 }); s.horde(0, 7, 1.6, 'grunt', 1.5); s.gate(s.side * LANE, 2.9, '+', s.plus(.4), 6); return 12; },
  boss(s) { s.startBoss(); return 1e9; },
};
const HAS_JAR = { jar: 1, signature: 1, bombs: 1, popup: 1 }, HAS_PLUS = { gates: 1, stream: 1, signature: 1, shootgate: 1, squeeze: 1, popup: 1, flood: 1, elite: 1, rush: 1 };
export const usesJar = b => !!HAS_JAR[b], usesPlus = b => !!HAS_PLUS[b];

// A run has a shape: build, spike, breath, three times over, then him. New sights arrive one tier at a time.
export function makePlan(s) {
  const d = s.d, r = s.rng, T = s.twist;
  if (s.o.demo) return ['gates', 'signature', 'gates', 'signature', 'gates'];
  if (d < 1) return ['gates', 'stream', 'jar', 'gates', 'flood', 'signature', 'gates', 'boss'];
  const build = ['stream', 'jar', 'shootgate'], spike = ['signature', 'flood'], breath = ['gates'];
  if (d >= 2) { spike.push('elite'); breath.push('logs'); }
  if (d >= 3) { build.push('cage'); spike.push('bombs'); }
  if (d >= 4) { build.push('popup'); spike.push('rush'); }
  if (d >= 6) spike.push('squeeze');
  let last = '';
  const from = pool => { let b; do b = r.pick(pool); while (b === last && pool.length > 1); last = b; return b; };
  const tolls = s.has('third') ? 3 : 2, L = ['gates'];
  for (let act = 0; act < 3; act++) {
    if (T === 'early' && act < 2) L.push('visit'); else L.push(T === 'popups' && act < 2 ? 'popup' : from(build));
    if (act && d >= 7) L.push(from(build));
    L.push(act === 1 ? 'signature' : from(spike.filter(b => b !== 'signature')));
    L.push(act < tolls ? 'toll' : from(breath));
    if (act === 1 && d >= 2) L.push(from(breath));
  }
  if (L.filter(usesJar).length < 2) L.splice(2, 0, 'jar'); // at least two jars, or the second star means nothing
  L.push('gates', 'boss');
  return L;
}
// A plan written by hand (the climb up his arm) still gets booths, or nobody there would ever evolve anything.
// It is short, so `hard` is gentler for it: there is less time to grow into tier 11.
export function withTolls(plan) {
  if (plan.includes('toll') || plan.length < 5) return [...plan];
  return [...plan.slice(0, 2), 'toll', ...plan.slice(2, 4), 'toll', ...plan.slice(4)];
}
// Without an end: the same shape every seven waves, with him as the seventh.
export function endlessBeat(s) {
  const r = s.rng, k = s.wave % 7;
  if (k === 0) return 'boss';
  if (k === 3) return 'toll';
  if (s.wave < 3) return s.wave === 1 ? 'gates' : 'stream';
  if (k === 1 || k === 4) return r.pick(['jar', 'cage', 'stream', 'popup', 'shootgate']);
  if (k === 5) return r.pick(['gates', 'logs', 'signature']);
  return r.pick(['flood', 'elite', 'signature', 'rush', 'bombs', 'squeeze']);
}
