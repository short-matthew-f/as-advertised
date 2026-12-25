// The Quest, rules only: a map of spots and roads, you, and somebody who follows you.
// Solver, maker, bots and view all read this file, so a rule is written down once, here. No graphics, no chance.
export const KIND = {
  empty: {}, //              nothing (any more)
  foe: { fight: 1 }, //      beat it if you are bigger, and its number is yours
  food: { gift: 1 }, //      adds n
  sword: { gift: 1 }, //     multiplies you by n
  key: {}, //                opens one door
  door: {}, //               needs a key; what is behind it (prize) can be seen from outside: food, a sword, or somebody who comes along
  chest: {}, //              coins, no number
  hat: { gift: 1 }, //       a hat makes you a little bigger; but look at one once, and he follows you
  camp: {}, //               choose one of three things to carry, and from now on a fall brings you back here
  gate: {}, //               the bell. Whoever you left alive joins the one behind it
};
export const MAX = 60; // spots on one map: two words of thirty bits

// What you carry and who walks with you. One bit each, all exact, none of them a trap.
export const HAVE = { spoon: 1, two: 2, bait: 4, shield: 8, goose: 16, baker: 32, fisher: 64, book: 128 };
export const GEAR = {
  spoon: ['Big spoon', 'Everyone you beat is worth 15% more'],
  two: ['Two-handed sword', 'The next ×2 is a ×3, in a house too'],
  bait: ['Bait', 'Once, when he gets you, he takes this instead, and chews for three steps'],
  shield: ['Shield', 'Once, push past somebody too big. He goes home, you get nothing for him'],
};
export const MATE = {
  goose: ['Goose', 'Every third step of whoever hunts you, she bites him and he stays put'],
  baker: ['Baker', 'All food is worth half as much again'],
  fisher: ['Fisher', 'She rows you over the water. He cannot swim'],
  book: ['Bookkeeper', 'A coin for everybody you beat'],
};
export const SHORT = { goose: 'bites whoever hunts', baker: 'food +50%', fisher: 'has a boat', book: 'a coin per win' }; // the same in three words, on the house, before the key is spent
export const has = (s, k) => s.g & HAVE[k];

/* A state is everything that can differ between two moments of the same map:
   n your number · at your spot · a, b spots that are done with (two words) · keys · coins · t steps walked · g what you have ·
   p which blockers you have paid · camp where a fall takes you · pend a camp where you still have to choose ·
   hs him: 0 not seen, 1 on the map, 2 gone, 3 asleep (only the second one, see M.nap) · h his spot · m his number · hk steps he has run · and hs2, h2, m2, hk2 for a second one ·
   hold steps they stand still · c steps the goose has counted · two one of them ate the other: whoever catches him now is paid twice ·
   k things you took: the clock of the snow and of the posters. What he eats does not count, and walking about does not, so one tap never costs more than one.
   step() never changes a state, it returns a new one. That is what makes undo free and the solver honest.
   What just happened rides along for the picture: got, ate and bite (a spot he emptied), nab, caught, turned, trip (each with a 2 for the
   second one), met, woke (the second one), won, swal (one of them ate the other), fed (the bait), paid, push (the shield), peck (the goose), cat (biggest catch). */
const QUIET = { got: 0, ate: -1, bite: 0, nab: 0, caught: 0, turned: 0, trip: 0, ate2: -1, bite2: 0, turned2: 0, trip2: 0, met: 0, woke: 0, won: 0, swal: 0, fed: 0, paid: 0, push: 0, peck: 0 };
export const fresh = (M, g = 0) => ({ n: M.n, at: M.start, a: 0, b: 0, keys: 0, coins: M.purse || 0, t: 0, g: g | (M.have || 0), p: 0, k: 0, camp: M.start, pend: -1, hs: 0, h: -1, m: 0, hk: 0, hs2: 0, h2: -1, m2: 0, hk2: 0, hold: 0, c: 0, two: 0, cat: 0, ...QUIET });
// A copy with nothing happened yet. Written out in full because the solver makes hundreds of thousands of them.
const copy = s => ({ n: s.n, at: s.at, a: s.a, b: s.b, keys: s.keys, coins: s.coins, t: s.t, g: s.g, p: s.p, k: s.k, camp: s.camp, pend: -1, hs: s.hs, h: s.h, m: s.m, hk: s.hk, hs2: s.hs2, h2: s.h2, m2: s.m2, hk2: s.hk2, hold: s.hold, c: s.c, two: s.two, cat: s.cat, got: 0, ate: -1, bite: 0, nab: 0, caught: 0, turned: 0, trip: 0, ate2: -1, bite2: 0, turned2: 0, trip2: 0, met: 0, woke: 0, won: 0, swal: 0, fed: 0, paid: 0, push: 0, peck: 0 });
// The names of his part of the state, for the first of them and the second.
const MEN = [{ hs: 'hs', h: 'h', m: 'm', hk: 'hk', ate: 'ate', bite: 'bite', turned: 'turned', trip: 'trip' }, { hs: 'hs2', h: 'h2', m: 'm2', hk: 'hk2', ate: 'ate2', bite: 'bite2', turned: 'turned2', trip: 'trip2' }];
export const him = (s, w) => ({ on: s[MEN[w].hs] === 1, nap: s[MEN[w].hs] === 3, h: s[MEN[w].h], m: s[MEN[w].m], runs: s[MEN[w].hs] === 1 && s.n > s[MEN[w].m] });
export const napping = s => s.hs2 === 3;
export const TWICE = 2; // two of them in one coat: what he pays when he is caught
export const pays = (s, w) => s[MEN[w].m] * (s.two ? TWICE : 1);

export const done = (s, i) => (i < 30 ? s.a >> i : s.b >> i - 30) & 1;
const mark = (o, i) => { if (i < 30) o.a |= 1 << i; else o.b |= 1 << i - 30; };
const bits = x => { x -= x >> 1 & 0x55555555; x = (x & 0x33333333) + (x >> 2 & 0x33333333); return (x + (x >> 4) & 0x0f0f0f0f) * 0x01010101 >> 24; };
export const gone = s => bits(s.a) + bits(s.b);
// Road you can simply walk over: nothing stands there.
export const clear = (M, s, i) => M.spots[i].k === 'empty' || !!done(s, i);
export const value = (M, s, i) => M.spots[i].n || 0;
export const hunting = s => s.hs === 1 && s.n <= s.m || s.hs2 === 1 && s.n <= s.m2; // a tie is his
export const running = s => s.hs === 1 && s.n > s.m || s.hs2 === 1 && s.n > s.m2;
const manAt = (s, i) => s.hs === 1 && s.h === i ? 0 : (s.hs2 === 1 || s.hs2 === 3) && s.h2 === i ? 1 : -1;

// ---------- the rules of the places ----------
export const SNOW = 3; //   snow: after every third thing you take, the next road shuts
export const WANT = 3; //   wanted: after every third thing you take, the next poster
export const shut = (M, s) => M.snow ? Math.min(M.snow.length, s.k / SNOW | 0) : 0; // how many roads are shut
export const toShut = s => SNOW - s.k % SNOW;
export const toPaste = s => WANT - s.k % WANT;
// Who is on the poster now (or d posters on). -1: nobody, or he is gone already.
export function wanted(M, s, d = 0) {
  const i = M.posters?.[(s.k / WANT | 0) + d];
  return i === undefined || done(s, i) ? -1 : i;
}
export const REWARD = 3;
const worth = (M, s, i) => value(M, s, i) * (wanted(M, s) === i ? REWARD : 1);
export const paid = (M, s, i) => M.toll && M.spots[i].across ? s.p >> M.bars.indexOf(i) & 1 : 0;
export const price = s => 1 + bits(s.p); // every bar costs one coin more than the last
// The roads from spot x: for you, and for him (he does not row).
export const near = (M, s, x) => M.you[shut(M, s) * 2 + (s.g & HAVE.fisher ? 1 : 0)][x];
const nearHim = (M, s, x) => M.you[shut(M, s) * 2][x];
// May you walk over it as it is? A bar that is paid for stays up for you.
export const open = (M, s, i) => clear(M, s, i) || !!paid(M, s, i) && s.n <= value(M, s, i);

// Everyone still standing, and him if he is about: when the bell rings they all walk up to the gate.
export function left(M, s) {
  let v = (s.hs === 1 ? s.m : 0) + (s.hs2 === 1 || s.hs2 === 3 ? s.m2 : 0), top = 0;
  for (const i of M.foes) if (!done(s, i)) { const n = value(M, s, i); v += n; top = Math.max(top, n); }
  return M.shy ? v - top : v; // shy: the biggest of them stays at home (data/mastery.js)
}
export const bossNow = (M, s) => M.boss + left(M, s);

// Why you cannot step on spot j from next to it. '' when you can. 'pay' and 'push': you can, but it is asked about first.
export function why(M, s, j) {
  const w = manAt(s, j);
  if (w >= 0) return s.n > s[MEN[w].m] ? '' : 'him';
  if (open(M, s, j)) return '';
  const q = M.spots[j];
  if (q.k === 'foe') {
    if (s.n > value(M, s, j)) return '';
    if (M.toll && q.across && s.coins >= price(s)) return 'pay';
    return has(s, 'shield') ? 'push' : 'big';
  }
  if (q.k === 'door') return s.keys > 0 ? '' : 'locked';
  if (q.k === 'gate') return s.n > bossNow(M, s) ? '' : 'short';
  return '';
}
export const asks = w => w === 'pay' || w === 'push';

// One step along a road, and then theirs. Returns null if you cannot. ok: yes, pay (or push).
export function step(M, s, j, ok) {
  const w = why(M, s, j);
  if (w && !(ok && asks(w)) || !near(M, s, s.at).includes(j)) return null;
  const o = copy(s), man = manAt(s, j);
  o.at = j;
  o.t++;
  if (man >= 0) { // got him
    o.n += pays(s, man);
    o.nab = man + 1;
    o.cat = Math.max(o.cat, s[MEN[man].m]);
    o[MEN[man].hs] = 2;
    o[MEN[man].h] = -1;
    if (!man && s.hs2 === 3) { o.hs2 = o.woke = 1; o.hold = YAWN; } // and that wakes the other one
  }
  if (w === 'pay') {
    o.coins -= price(s);
    o.p |= 1 << M.bars.indexOf(j);
    o.paid = 1;
  } else if (w === 'push') {
    o.g &= ~HAVE.shield;
    o.push = 1;
    o.k++;
    mark(o, j);
  } else if (!open(M, s, j)) {
    const q = M.spots[j];
    if (q.k === 'gate') { o.won = 1; return o; }
    take(M, s, o, j, q.k === 'door' ? q.prize : q);
    if (q.k === 'door') o.keys--;
    o.k++;
    mark(o, j);
    if (q.k === 'camp') { o.camp = j; o.pend = j; }
    if (q.k === 'hat' && s.hs === 0) {
      o.met = 1;
      M.him.forEach((q, i) => { o[MEN[i].hs] = i && M.nap ? 3 : 1; o[MEN[i].h] = q.from; o[MEN[i].m] = q.n; });
    }
  }
  o.got = o.n - s.n;
  if (!o.met) theirs(M, s, o);
  return o;
}
function take(M, s, o, j, q) {
  if (q.k === 'foe') {
    const v = worth(M, s, j);
    o.n += has(s, 'spoon') ? Math.ceil(v * 1.15) : v;
    if (has(s, 'book')) o.coins++;
  } else if (q.k === 'hat') o.n += q.n || 0;
  else if (q.k === 'food') o.n += has(s, 'baker') ? Math.ceil(q.n * 1.5) : q.n;
  else if (q.k === 'sword') {
    o.n *= has(s, 'two') ? q.n + 1 : q.n;
    o.g &= ~HAVE.two;
  } else if (q.k === 'mate') o.g |= HAVE[q.who];
  else if (q.k === 'key') o.keys++;
  else if (q.k === 'chest') o.coins += q.n;
}
// The cards at a camp. Bait is for him: once he is gone there is a packed lunch in its place, and what it is worth is written on it.
export const cards = (M, s) => M.spots[s.pend].gear.map(g => g === 'bait' && s.hs === 2 && s.hs2 !== 1 ? 'lunch' : g);
export const LUNCH = ['Packed lunch', n => `+${n.toLocaleString('en')}, right now`];
// The choice at a camp. It takes no time.
export function pick(M, s, i) {
  const g = cards(M, s)[i], o = { ...s, ...QUIET, pend: -1 };
  if (g === 'lunch') o.n += M.spots[s.pend].lunch; else o.g |= HAVE[g];
  o.got = o.n - s.n;
  return o;
}

// ---------- him ----------
const D = new Int16Array(MAX), Q = new Int16Array(MAX);
// Steps from spot x to everywhere, over spots that pass. Fills D, -1 where there is no way.
function flood(M, s, x, pass) {
  D.fill(-1);
  D[x] = 0;
  Q[0] = x;
  for (let i = 0, n = 1; i < n; i++) for (const y of nearHim(M, s, Q[i])) if (D[y] < 0 && pass(y)) { D[y] = D[Q[i]] + 1; Q[n++] = y; }
}
// He plays by your rules: he goes past anybody smaller than himself, by eating them. Locks and bigger people stop him, and he never pays.
const edible = (M, s, i, m) => { const q = M.spots[i]; return clear(M, s, i) || q.k === 'food' || q.k === 'sword' || q.k === 'hat' || q.k === 'key' || q.k === 'chest' || q.k === 'camp' || q.k === 'foe' && value(M, s, i) < m; };
const morsel = (M, s, i, m) => { if (clear(M, s, i)) return 0; const q = M.spots[i]; return q.k === 'foe' ? worth(M, s, i) : q.k === 'food' ? q.n : q.k === 'sword' ? m * (q.n - 1) : 0; };
// The spot he goes to next: towards you by the shortest road (of two, the one with more to eat), or away from you as far as he can.
export function his1(M, s, w = 0) {
  const at = s[MEN[w].h], m = s[MEN[w].m];
  if (s[MEN[w].hs] !== 1 || s.hold > 0) return at;
  let best = at;
  const o = MEN[1 - w];
  if (s.n <= m) {
    flood(M, s, s.at, y => edible(M, s, y, m) && !(s[o.hs] === 3 && y === s[o.h])); // he goes round whoever sleeps
    let d = 1e4, b = -1;
    for (const y of nearHim(M, s, at)) {
      if (D[y] < 0) continue;
      const v = morsel(M, s, y, m);
      if (D[y] < d || D[y] === d && v > b) { best = y; d = D[y]; b = v; }
    }
    return best;
  }
  if ((s[o.hs] === 1 || s[o.hs] === 3) && s.n <= s[o.m]) { // there is a bigger one who does not run, asleep or not: he runs to him, eating his way as ever, if he can without meeting you
    flood(M, s, s[o.h], y => y !== s.at && edible(M, s, y, m));
    if (D[at] > 0) return nearHim(M, s, at).filter(y => D[y] >= 0).sort((x, y) => D[x] - D[y] || x - y)[0];
  }
  flood(M, s, s.at, y => clear(M, s, y));
  let d = D[at];
  for (const y of nearHim(M, s, at)) if (y !== s.at && clear(M, s, y) && D[y] >= d) { best = y; d = D[y] + .5; }
  return best;
}
export const LEGS = 3; //   running, he falls over his own feet every third step: that is why you always catch him
export const PECK = 3; //   hunting you with the goose about, every third step he stays where he is
export const CHEW = 3; //   steps he stands still after a fall, or over the bait
export const YAWN = 2; //   steps the second one needs to wake up
function theirs(M, s, o) {
  for (let w = 0; w < 2; w++) {
    const q = MEN[w];
    if (o[q.hs] !== 1) continue;
    const was = s.n > s[q.m], now = o.n > o[q.m];
    if (now !== was) { o[q.turned] = now ? 1 : -1; o[q.hk] = 0; }
  }
  if (o.hs !== 1 && o.hs2 !== 1) return;
  if (o.hold > 0) { o.hold--; return; }
  let bitten = false;
  if (has(o, 'goose') && hunting(o)) { o.c = (o.c + 1) % PECK; bitten = !o.c; if (bitten) o.peck = 1; }
  for (let w = 0; w < 2 && !o.caught; w++) if (o[MEN[w].hs] === 1) his(M, o, w, bitten);
}
function his(M, o, w, bitten) {
  const q = MEN[w], from = o[q.h], runs = o.n > o[q.m];
  if (runs) {
    o[q.hk] = (o[q.hk] + 1) % LEGS;
    if (!o[q.hk]) { o[q.trip] = 1; return; }
  } else if (bitten) return;
  const y = his1(M, o, w);
  if (y === from) return;
  const other = MEN[1 - w];
  if ((o[other.hs] === 1 || o[other.hs] === 3) && o[other.h] === y) { // they meet, and the bigger one eats the other
    const [big, small] = o[q.m] >= o[other.m] ? [w, 1 - w] : [1 - w, w], b = MEN[big], ran = o.n > o[b.m];
    o[b.m] += o[MEN[small].m];
    o[b.h] = y;
    o[b.hs] = 1;
    o.two = 1;
    o[MEN[small].hs] = 2;
    o[MEN[small].h] = -1;
    o.swal = big + 1;
    if (ran && o.n <= o[b.m]) { o[b.turned] = -1; o[b.hk] = 0; }
    return;
  }
  if (y !== o.at) {
    const v = morsel(M, o, y, o[q.m]);
    if (v) { o[q.ate] = y; o[q.bite] = v; o[q.m] += v; mark(o, y); }
    if (runs && o.n <= o[q.m]) { o[q.turned] = -1; o[q.hk] = 0; } // on his way to the big one he ate enough to stop running
  }
  if (y === o.at && has(o, 'bait')) { o.g &= ~HAVE.bait; o.fed = w + 1; o.hold = CHEW; return; }
  o[q.h] = y;
  if (y === o.at) o.caught = w + 1;
}
// Caught: a quarter lighter, back to the last camp, while he writes it all down for three steps.
export const fall = (M, s, hold = CHEW) => ({ ...s, ...QUIET, n: Math.max(1, s.n - Math.ceil(s.n / 4)), at: s.camp, hold });
// Can he still get you at all, now or later on? Only then is there anything to be had from a fall.
export const chased = s => s.hs === 0 || s.hs === 1 || s.hs2 === 1 || s.hs2 === 3;

// ---------- a tap ----------
const where = s => { const k = s.at + 64 * (s.h + 1) + 4096 * s.hk + 16384 * s.hold + 65536 * s.c + 262144 * s.m; return s.hs2 ? k + '/' + s.h2 + ',' + s.hk2 + ',' + s.m2 : k; };
/* Everything a tap on spot i would do, before it is done: the one source for the sum in the preview, the ring round the spot,
   the warning and the film. why: '' or the reason it cannot be; ask: 'pay' or 'push'; path: the states you go through;
   caught: he gets you on the way. pass: whoever has your coins already and is smaller than you by now is beaten in passing. off: how far every spot is from there; then only steps that bring you nearer are looked at. */
export function peek(M, s, i, pass, off) {
  const man = manAt(s, i), q = M.spots[i];
  if (man >= 0 && s.n <= s[MEN[man].m]) return { why: 'him', by: s[MEN[man].m] - s.n + 1 };
  if (i === s.at) return { why: 'here' };
  const w0 = why(M, s, i), ask = asks(w0) ? w0 : '', w = ask ? '' : w0, goal = man >= 0 ? o => o.nab === man + 1 : (o, j) => j === i;
  // The shortest way there that he does not spoil; failing that, the shortest way.
  const seen = new Set([where(s)]);
  let line = [{ s, from: null }], bad = null, close = 0;
  for (let d = 0; line.length && d < 60; d++) {
    const next = [];
    for (const x of line) for (const j of near(M, x.s, x.s.at)) {
      if (off && off.get(j) !== off.get(x.s.at) - 1) continue;
      const last = man < 0 && j === i;
      if (last) { close = 1; if (w && why(M, x.s, j)) continue; }
      if (!last && !open(M, x.s, j) && !(pass && paid(M, x.s, j) && x.s.n > value(M, x.s, j))) continue;
      const o = step(M, x.s, j, last && ask);
      if (!o) continue;
      const y = { s: o, from: x };
      if (o.caught) { bad ||= y; continue; }
      if (goal(o, j)) return { why: '', ask, path: trail(y), after: o, steps: d + 1, got: o.n - s.n, k: q.k };
      const key = where(o);
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(y);
    }
    line = next;
  }
  if (w) return close ? { why: w, by: w === 'big' ? value(M, s, i) - s.n + 1 : w === 'short' ? bossNow(M, s) - s.n + 1 : 0 } : { why: 'far' };
  if (bad) return { why: '', ask, path: trail(bad), after: bad.s, steps: 0, caught: 1, k: q.k };
  return { why: close || man >= 0 ? 'blocked' : 'far' }; // blocked: he stands in the way
}
const trail = y => { const p = []; for (; y; y = y.from) p.push(y.s); return p.reverse(); };

// How many steps every spot is away from spot i: by the open road, or (drawn) by every road on the map, whatever stands there or has shut it.
function away(M, s, i, drawn, pass) {
  const d = new Map([[i, 0]]), free = j => drawn || j === s.at || open(M, s, j) || pass && paid(M, s, j) && s.n > value(M, s, j);
  for (const [y, n] of d) for (const j of drawn ? M.you[has(s, 'fisher') ? 1 : 0][y] : near(M, s, y)) if (!d.has(j) && free(j)) d.set(j, n + 1);
  return d;
}
/* What a tap on spot i does, in the game and for its players: he walks the shortest way there, and nothing else. He never dodges for you: if somebody
   gets you on every shortest way, then he gets you, and the dodging is yours to do, disc by disc. Only somebody who runs is chased, until he is caught.
   round: while you are hunted, a way longer than the roads make it look, because of what still stands in between. why 'late': he eats it before you are there. */
function way(M, s, i, pass) {
  if (!hunting(s) || manAt(s, i) >= 0) return peek(M, s, i, pass);
  const off = away(M, s, i, false, pass), n = off.get(s.at), p = peek(M, s, i, pass, n && off);
  if (!p.path || p.caught) return p;
  const o = p.path.find(x => x.ate === i || x.ate2 === i);
  if (o) return { why: 'late', by: p.after };
  return n > away(M, s, i, true).get(s.at) ? { ...p, round: n } : p;
}
export function tapWay(M, s, i) {
  const q = way(M, s, i), p = M.toll && (q.why === 'blocked' || q.why === 'far') ? way(M, s, i, true) : q;
  // Judged by the number you have now, not by what you might pick up on the way: otherwise there is a gold ring round somebody who is plainly too big.
  if (p.after && !p.ask && !p.caught && manAt(s, i) < 0) {
    const big = i === M.gate ? bossNow(M, s) : M.spots[i].k === 'foe' && !open(M, s, i) ? value(M, s, i) : 0; // (a bar that is paid for is open)
    if (big && s.n <= big) return { why: i === M.gate ? 'short' : 'big', by: big - s.n + 1 };
  }
  return p;
}
// Who or what is in the way to spot i: the first closed place on the shortest road there, of two the one you can deal with. -1: nothing.
export function between(M, s, i) {
  const edge = new Set(), seen = new Set([s.at]), d = new Map([[i, 0]]);
  for (const y of seen) for (const j of near(M, s, y)) if (open(M, s, j)) seen.add(j); else edge.add(j);
  for (const [y, n] of d) for (const j of near(M, s, y)) if (!d.has(j)) d.set(j, n + 1);
  return [...edge].filter(j => j !== i && d.has(j)).sort((a, b) => d.get(a) - d.get(b) || !!why(M, s, a) - !!why(M, s, b))[0] ?? -1;
}
// ---------- after him ----------
/* He is gone, and nobody wants to be next: whoever is smaller than you and has an open road to you gives up, and what lies about comes along.
   The same as walking there and taking it, one after another, only without the walking. kinds: what of all that. */
export function yields(M, s, kinds) {
  const who = [];
  let o = s;
  for (;;) {
    const seen = new Set([o.at]), can = [];
    for (const y of seen) for (const j of near(M, o, y)) {
      if (open(M, o, j)) seen.add(j);
      else if (kinds.includes(M.spots[j].k) && !why(M, o, j) && !can.includes(j)) can.push(j);
    }
    if (!can.length) break;
    // Whoever is on the poster comes first, whoever will be on a later one comes last.
    const i0 = wanted(M, o), late = j => j === i0 ? 0 : M.posters?.includes(j) ? 2 : 1, j = can.reduce((a, b) => late(b) < late(a) ? b : a), x = copy(o);
    take(M, o, x, j, M.spots[j]);
    x.k++;
    mark(x, j);
    who.push({ i: j, n: x.n - o.n, sum: x.n });
    o = x;
  }
  return who.length ? { s: { ...o, got: o.n - s.n }, who } : null;
}
// Does a clock run that every single thing taken moves on? Snow still to come, or names still to be wanted.
// Only as far as there is enough left to take for that ever to happen.
export function clock(M, s) {
  const last = s.k + M.spots.filter((q, i) => q.k !== 'gate' && !clear(M, s, i)).length - 1; // what the count is when the last thing is taken
  if (M.snow && shut(M, s) < M.snow.length && s.k + toShut(s) <= last) return true;
  return !!M.posters && M.posters.some((q, d) => d * WANT <= last && (d + 1) * WANT > s.k && !done(s, q));
}
// Can this still be of any use? Bait needs somebody who hunts, a big sword another sword, a spoon somebody to beat, a shield somebody too big.
export function useful(M, s, g) {
  const rest = M.spots.filter((q, i) => q.k !== 'empty' && !done(s, i)), foes = rest.filter(q => q.k === 'foe');
  if (g === 'bait') return s.hs !== 2 || s.hs2 === 1;
  if (g === 'two') return rest.some(q => (q.prize || q).k === 'sword');
  if (g === 'spoon') return foes.length > 0;
  if (g === 'shield') return foes.some(q => q.n >= s.n);
  if (g === 'goose') return s.hs !== 2 || s.hs2 === 1;
  if (g === 'baker') return rest.some(q => (q.prize || q).k === 'food');
  if (g === 'book') return foes.length > 0;
  return true;
}

// Fill in what the rules look up all the time.
export function seal(M) {
  const N = M.spots.length, net = (shutN, ferry) => {
    const o = M.spots.map(() => []), off = (M.snow || []).slice(0, shutN);
    for (const [x, y] of [...M.roads, ...(ferry ? M.ferry || [] : [])]) if (!off.some(([p, q]) => p === x && q === y)) { o[x].push(y); o[y].push(x); }
    return o;
  };
  if (N > MAX) throw new Error('too many spots');
  M.you = [];
  for (let k = 0; k <= (M.snow?.length || 0); k++) M.you.push(net(k, 0), net(k, 1));
  M.next = M.you[0];
  M.foes = M.spots.filter(q => q.k === 'foe').map(q => q.id);
  M.bars = M.spots.filter(q => q.across).map(q => q.id);
  M.start = M.spots.findIndex(q => q.start);
  M.gate = M.spots.findIndex(q => q.k === 'gate');
  M.hat = M.spots.findIndex(q => q.k === 'hat');
  return M;
}
