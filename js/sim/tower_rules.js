// The Tower, rules only: what a room does to you, what a relic changes, and what he does after you.
// Solver, maker, bot and view all read these tables, so a new kind of room is described once, here.
export const KIND = {
  foe: { fight: 1 },
  grow: { fight: 1 }, //            gains g with every move
  thief: { fight: 1, steals: 1 }, // takes g from you with every move, into his own bag
  twin: { fight: 1 }, //            doubles once the other one is gone
  lock: { fight: 1 }, //            needs the key
  veil: { fight: 1, hides: 1 }, //  you see the number only after clearing a room next door
  add: { gift: 1 },
  mul: { gift: 1 },
  door: { gift: 1, picky: 1 }, //   a multiplier behind a doorman, who only lets you in below lim
  div: {},
  bomb: { optional: 1 }, //         clears the rooms next to it; a tool, so an unused one never holds you up
  key: {},
  chest: { optional: 1 }, //        coins; costs n to lift; you may leave it behind
};
export const isFight = r => !!KIND[r.k].fight;

// Relics are bits, so a state can say which ones it holds and still be one small number.
export const RELICS = ['ladle', 'umbrella', 'lunch', 'arms', 'wrap', 'gong', 'shoes', 'loupe', 'receipt', 'hourglass', 'skeleton', 'ladder'];
export const REL = Object.fromEntries(RELICS.map((k, i) => [k, 1 << i]));
export const has = (s, id) => (s.rel & REL[id]) > 0;
const USED = { umbrella: 1, shoes: 2, gong: 4 }; // umbrella and shoes work once, the gong once in every tower
export const spent = (s, id) => !!(s.used & USED[id]);

/* A state is where you are inside one tower:
   n your number · mask rooms that are gone · moves you made here · rel relics held · used one-time relics spent ·
   m his number (0 when he is not here) · his rooms he took.
   Steps never change a state, they return a new one. That is what makes undo free and the solver honest. */
export const fresh = (T, n, rel = 0, used = 0) => ({ n: rel & REL.ladder ? n + tenth(n) : n, mask: 0, moves: 0, rel, used: used & 3, m: T.duel || 0, his: 0 });
const tenth = n => Math.ceil(n / 10);

// The number written in a room right now.
export function value(T, s, i) {
  const r = T.rooms[i];
  let v = r.n;
  if (r.g && !(s.rel & REL.hourglass)) v = Math.max(1, v + r.g * s.moves);
  if (r.tw >= 0 && s.mask >> r.tw & 1) v *= 2;
  return v;
}
// The third room you enter counts double, when that is this place's rule.
export const doubles = (T, s) => T.third && s.moves === 2;
// How big a foe you can beat: smaller than this.
export const might = s => s.rel & REL.arms ? s.n + Math.ceil(s.n / 4) : s.n;
export const beats = (T, s, i) => might(s) > value(T, s, i);
// The umbrella wins one fight you should lose, against somebody up to twice your size.
export const shelter = (T, s, i, v = value(T, s, i)) => (s.rel & REL.umbrella) > 0 && !(s.used & USED.umbrella) && might(s) <= v && v <= s.n * 2;
// What you get for beating a room worth v.
export function spoils(T, s, i, v = value(T, s, i)) {
  let g = v;
  if (s.rel & REL.ladle) g += tenth(v);
  if (s.rel & REL.loupe && T.rooms[i].k === 'veil') g += Math.ceil(v / 4);
  if (s.rel & REL.gong && !(s.used & USED.gong)) g += Math.ceil(v / 2);
  return doubles(T, s) ? g * 2 : g;
}
// The sign on a multiplier, adder or divider, with everything that changes it.
export function sign(T, s, i) {
  const r = T.rooms[i];
  let k = r.n;
  if (r.k === 'mul' || r.k === 'door') k += s.rel & REL.shoes && !(s.used & USED.shoes) ? 1 : 0;
  if (r.k === 'add' && s.rel & REL.wrap) k *= 2;
  return doubles(T, s) ? k * 2 : k;
}
// A curtain opens once a room next to it is cleared (or with the loupe).
export const hidden = (T, s, i) => T.rooms[i].k === 'veil' && !(s.rel & REL.loupe) && !(s.mask >> i + 1 & 1) && !(i && s.mask >> i - 1 & 1);
// Why you cannot go in at all: '' when you can. (Being beaten is another matter: see step.)
export function barred(T, s, i) {
  const r = T.rooms[i];
  if (!r || s.mask >> i & 1) return 'gone';
  if (r.k === 'lock' && !(s.mask >> T.key & 1) && !(s.rel & REL.skeleton)) return 'locked';
  if (r.k === 'door' && s.n >= r.lim && !r.soft) return 'toobig';
  if (r.k === 'chest' && s.n <= r.n) return 'heavy';
  return '';
}
// What he takes next: whatever makes him biggest. -1 when there is nothing for him.
export function eyes(T, s) {
  let best = -1, most = 0;
  T.rooms.forEach((r, i) => {
    if (s.mask >> i & 1) return;
    const v = value(T, s, i);
    const g = KIND[r.k].fight ? (r.k !== 'lock' && v < s.m ? v : 0) : r.k === 'add' ? r.n : r.k === 'mul' ? s.m * (r.n - 1) : 0;
    if (g > most) { most = g; best = i; }
  });
  return best;
}
// The room he goes for once you have moved, unless you take it first.
export const nextOf = (T, s) => T.duel ? eyes(T, { ...s, moves: s.moves + 1 }) : -1;
// Nothing left that he can take, now or later (somebody who shrinks may still come within his reach).
export const isDone = (T, s) => T.duel > 0 && !T.rooms.some((r, k) => eyes(T, { ...s, moves: s.moves + k + 1 }) >= 0);
// The rooms a bomb takes with it: the nearest ones still standing above and below, exactly as you see them.
export function blast(T, s, i) {
  const o = [];
  for (const d of [-1, 1]) {
    let j = i + d;
    while (T.rooms[j] && s.mask >> j & 1) j += d;
    if (T.rooms[j]) o.push(j);
  }
  return o;
}
// Go into room i. Returns the new state, or null if you cannot, or would be beaten.
export function step(T, s, i) {
  if (barred(T, s, i)) return null;
  const r = T.rooms[i];
  let n = s.n, used = s.used, mask = s.mask | 1 << i;
  if (KIND[r.k].fight) {
    const v = value(T, s, i);
    if (might(s) <= v) {
      if (!shelter(T, s, i, v)) return null;
      used |= USED.umbrella;
      n -= Math.ceil(n / 4);
    }
    n += spoils(T, s, i, v);
    if (s.rel & REL.gong) used |= USED.gong;
  } else if (r.k === 'add') n += sign(T, s, i);
  else if (r.k === 'mul' || r.k === 'door') {
    n += (r.soft ? Math.min(n, r.lim - 1) : n) * (sign(T, s, i) - 1); // soft: only in the solver's estimates
    if (s.rel & REL.shoes) used |= USED.shoes;
  } else if (r.k === 'div') {
    const lost = n - Math.floor(n / sign(T, s, i));
    n = Math.max(1, n - lost + (s.rel & REL.receipt ? Math.floor(lost / 2) : 0));
  } else if (r.k === 'chest') n -= r.n;
  else if (r.k === 'bomb') for (const j of blast(T, s, i)) mask |= 1 << j;
  const got = n; // yours before anybody else moves; only the picture needs it
  // Then everybody else moves: the thief first, then him.
  if (T.thief && !(s.rel & REL.hourglass)) T.rooms.forEach((q, j) => { if (q.k === 'thief' && !(mask >> j & 1)) n = Math.max(1, n - q.g); });
  const o = { n, mask, moves: s.moves + 1, rel: s.rel, used, m: s.m, his: s.his, got, took: -1 };
  if (T.duel) rival(T, o);
  return o;
}
function rival(T, o) {
  const j = eyes(T, o);
  if (j < 0) return;
  const r = T.rooms[j];
  o.m += r.k === 'mul' ? o.m * (r.n - 1) : r.k === 'add' ? r.n : value(T, o, j);
  o.mask |= 1 << j;
  o.his |= 1 << j;
  o.took = j;
}
// A tower is finished when nothing but chests and unused bombs is left.
export const cleared = (T, s) => (s.mask & T.req) === T.req;
export const won = (T, s) => cleared(T, s) && (!T.duel || s.n > s.m);
// Fill in what the rules look up all the time.
export function seal(T) {
  T.req = 0;
  T.key = -1;
  T.thief = T.picky = false;
  T.rooms.forEach((r, i) => {
    if (!KIND[r.k].optional) T.req |= 1 << i;
    if (r.k === 'key') T.key = i;
    if (r.k === 'thief') T.thief = true;
    if (r.k === 'door') T.picky = true;
  });
  return T;
}
// Picking a relic. bargain: every relic also makes you a tenth bigger.
export function grab(s, id, bargain) {
  let n = s.n;
  if (id === 'lunch') n += Math.ceil(n / 4);
  if (bargain) n += tenth(n);
  return { ...s, n, rel: s.rel | (REL[id] || 0) };
}
