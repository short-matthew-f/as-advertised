// The Quest, rules only: a map of spots and roads, you, and somebody who follows you.
// Solver, maker, bots and view all read this file, so a rule is written down once, here. No graphics, no chance.
export const KIND = {
  empty: {}, //              nothing (any more)
  foe: { fight: 1 }, //      beat it if you are bigger, and its number is yours
  food: { gift: 1 }, //      adds n
  sword: { gift: 1 }, //     multiplies you by n
  key: {}, //                opens one door
  door: {}, //               needs a key; what is behind it (prize) can be seen from outside
  chest: {}, //              coins, no number
  hat: {}, //                look at a hat once, and he follows you
  gate: {}, //               the bell. Whoever you left alive joins the one behind it
};
export const MAX = 60; // spots on one map: two words of thirty bits

/* A state is everything that can differ between two moments of the same map:
   n your number · at your spot · a, b spots that are done with (two words) · keys · coins · t steps walked ·
   hs him: 0 not seen, 1 on the map, 2 caught · h his spot · m his number · hk steps he has run · hold turns he stands still.
   step() never changes a state, it returns a new one. That is what makes undo free and the solver honest.
   What just happened rides along for the picture: got, ate (a spot he emptied), nab, caught, turned, met, won. */
export const fresh = M => ({ n: M.n, at: M.start, a: 0, b: 0, keys: 0, coins: 0, t: 0, hs: 0, h: -1, m: 0, hk: 0, hold: 0, camp: M.start, got: 0, ate: -1, bite: 0, nab: 0, caught: 0, turned: 0, met: 0, won: 0, trip: 0, cat: 0 });

export const done = (s, i) => (i < 30 ? s.a >> i : s.b >> i - 30) & 1;
const mark = (o, i) => { if (i < 30) o.a |= 1 << i; else o.b |= 1 << i - 30; };
// Road you can simply walk over: nothing stands there.
export const clear = (M, s, i) => M.spots[i].k === 'empty' || !!done(s, i);
export const value = (M, s, i) => M.spots[i].n || 0;
export const hunting = s => s.hs === 1 && s.n <= s.m; // a tie is his
export const running = s => s.hs === 1 && s.n > s.m;

// Everyone still standing, and him if he is about: when the bell rings they all walk up to the gate.
export function left(M, s) {
  let v = s.hs === 1 ? s.m : 0;
  for (const i of M.foes) if (!done(s, i)) v += value(M, s, i);
  return v;
}
export const bossNow = (M, s) => M.boss + left(M, s);

// Why you cannot step on spot j from next to it. '' when you can.
export function why(M, s, j) {
  if (s.hs === 1 && s.h === j) return s.n > s.m ? '' : 'him';
  if (clear(M, s, j)) return '';
  const q = M.spots[j];
  if (q.k === 'foe') return s.n > value(M, s, j) ? '' : 'big';
  if (q.k === 'door') return s.keys > 0 ? '' : 'locked';
  if (q.k === 'gate') return s.n > bossNow(M, s) ? '' : 'short';
  return '';
}

// One step along a road, and then his. Returns null if you cannot.
export function step(M, s, j) {
  if (!M.next[s.at].includes(j) || why(M, s, j)) return null;
  const o = { ...s, at: j, t: s.t + 1, got: 0, ate: -1, bite: 0, nab: 0, turned: 0, met: 0, trip: 0 };
  const was = s.hs === 1 && s.n > s.m;
  if (s.hs === 1 && s.h === j) { // got him
    o.n += s.m;
    o.nab = 1;
    o.cat = s.m;
    o.hs = 2;
    o.h = -1;
  }
  if (!clear(M, s, j)) {
    const q = M.spots[j];
    if (q.k === 'gate') { o.won = 1; return o; }
    take(o, q.k === 'door' ? q.prize : q);
    if (q.k === 'door') o.keys--;
    mark(o, j);
    if (q.k === 'hat' && s.hs === 0) { o.hs = 1; o.h = M.him.from; o.m = M.him.n; o.met = 1; }
  }
  o.got = o.n - s.n;
  if (o.hs === 1 && !o.met) {
    const now = o.n > o.m;
    if (now !== was) { o.turned = now ? 1 : -1; o.hk = 0; }
    his(M, o);
  }
  return o;
}
function take(o, q) {
  if (q.k === 'foe' || q.k === 'food') o.n += q.n;
  else if (q.k === 'sword') o.n *= q.n;
  else if (q.k === 'key') o.keys++;
  else if (q.k === 'chest') o.coins += q.n;
}

// ---------- him ----------
const D = new Int16Array(MAX), Q = new Int16Array(MAX);
// Steps from spot x to everywhere, over spots that pass. Fills D, -1 where there is no way.
function flood(M, x, pass) {
  D.fill(-1);
  D[x] = 0;
  Q[0] = x;
  for (let i = 0, n = 1; i < n; i++) for (const y of M.next[Q[i]]) if (D[y] < 0 && pass(y)) { D[y] = D[Q[i]] + 1; Q[n++] = y; }
}
// He plays by your rules: he goes past anybody smaller than himself, by eating them. Locks and bigger people stop him.
const edible = (M, s, i) => { const q = M.spots[i]; return clear(M, s, i) || q.k === 'food' || q.k === 'sword' || q.k === 'hat' || q.k === 'key' || q.k === 'chest' || q.k === 'foe' && value(M, s, i) < s.m; };
const morsel = (M, s, i) => { if (clear(M, s, i)) return 0; const q = M.spots[i]; return q.k === 'foe' || q.k === 'food' ? value(M, s, i) : q.k === 'sword' ? s.m * (q.n - 1) : 0; };
// The spot he goes to next: towards you by the shortest road (of two, the one with more to eat), or away from you as far as he can.
export function his1(M, s) {
  if (s.hs !== 1 || s.hold > 0) return s.h;
  if (s.n <= s.m) {
    flood(M, s.at, y => edible(M, s, y));
    let best = s.h, d = 1e4, b = -1;
    for (const y of M.next[s.h]) {
      if (D[y] < 0) continue;
      const v = morsel(M, s, y);
      if (D[y] < d || D[y] === d && v > b) { best = y; d = D[y]; b = v; }
    }
    return best;
  }
  flood(M, s.at, y => clear(M, s, y));
  let best = s.h, d = D[s.h];
  for (const y of M.next[s.h]) if (y !== s.at && clear(M, s, y) && D[y] >= d) { best = y; d = D[y] + .5; }
  return best;
}
export const LEGS = 3; // running, he falls over his own feet every third step: that is why you always catch him
function his(M, o) {
  if (o.hold > 0) { o.hold--; return; }
  if (o.n > o.m) {
    o.hk = (o.hk + 1) % LEGS;
    if (!o.hk) { o.trip = 1; return; }
    o.h = his1(M, o);
    return;
  }
  const y = his1(M, o);
  if (y === o.h) return;
  if (y !== o.at) {
    const v = morsel(M, o, y);
    if (v) { o.ate = y; o.bite = v; o.m += v; mark(o, y); }
  }
  o.h = y;
  if (y === o.at) o.caught = 1;
}
// Caught: a quarter lighter, back to the last camp, while he writes it all down for three turns.
export const FALL_HOLD = 3;
export const fall = (M, s) => ({ ...s, n: Math.max(1, s.n - Math.ceil(s.n / 4)), at: s.camp, caught: 0, hold: FALL_HOLD, got: 0, ate: -1, bite: 0, turned: 0, nab: 0, met: 0, trip: 0 });

// ---------- a tap ----------
const where = s => s.at + 64 * (s.h + 1) + 4096 * s.hk + 16384 * s.hold + 65536 * s.m;
/* Everything a tap on spot i would do, before it is done: the one source for the sum in the preview, the ring round the spot,
   the warning and the film. why: '' or the reason it cannot be; path: the states you go through; caught: he gets you on the way. */
export function peek(M, s, i) {
  const him = s.hs === 1 && s.h === i, q = M.spots[i];
  if (him && s.n <= s.m) return { why: 'him', by: s.m - s.n + 1 };
  if (i === s.at) return { why: 'here' };
  const w = why(M, s, i), goal = him ? o => o.nab : (o, j) => j === i;
  // The shortest way there that he does not spoil; failing that, the shortest way.
  const seen = new Set([where(s)]);
  let line = [{ s, from: null }], bad = null, near = 0;
  for (let d = 0; line.length && d < 60; d++) {
    const next = [];
    for (const x of line) for (const j of M.next[x.s.at]) {
      if (!him && j === i) { near = 1; if (w && why(M, x.s, j)) continue; }
      if (j !== i && !clear(M, x.s, j)) continue;
      const o = step(M, x.s, j);
      if (!o) continue;
      const y = { s: o, from: x };
      if (o.caught) { bad ||= y; continue; }
      if (goal(o, j)) return { why: '', path: trail(y), after: o, steps: d + 1, got: o.n - s.n, k: q.k };
      const key = where(o);
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(y);
    }
    line = next;
  }
  if (w) return near ? { why: w, by: w === 'big' ? value(M, s, i) - s.n + 1 : w === 'short' ? bossNow(M, s) - s.n + 1 : 0 } : { why: 'far' };
  if (bad) return { why: '', path: trail(bad), after: bad.s, steps: 0, caught: 1, k: q.k };
  return { why: near || him ? 'blocked' : 'far' }; // blocked: he stands in the way
}
const trail = y => { const p = []; for (; y; y = y.from) p.push(y.s); return p.reverse(); };

// Fill in what the rules look up all the time.
export function seal(M) {
  if (M.spots.length > MAX) throw new Error('too many spots');
  M.next = M.spots.map(() => []);
  for (const [x, y] of M.roads) { M.next[x].push(y); M.next[y].push(x); }
  M.foes = M.spots.filter(q => q.k === 'foe').map(q => q.id);
  M.start = M.spots.findIndex(q => q.start);
  M.gate = M.spots.findIndex(q => q.k === 'gate');
  M.hat = M.spots.findIndex(q => q.k === 'hat');
  return M;
}
