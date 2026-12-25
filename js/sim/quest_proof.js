// The Quest: is this a good map? What the best way through is like, where it can go wrong, and why. Used to pick the five places, and by
// every map that is made on the spot (the endless road, the map of the day).
import { fresh, open, near, tapWay, him, hunting, running } from './quest_rules.js';
import { Search, walk } from './quest_solve.js';

// Steps between you and the nearest one who hunts you, by any road.
export function gapTo(M, s) {
  const d = new Map([[s.at, 0]]);
  for (const [y, n] of d) for (const j of near(M, s, y)) if (!d.has(j)) d.set(j, n + 1);
  let g = 99;
  for (const w of [0, 1]) { const q = him(s, w); if (q.on && !q.runs) g = Math.min(g, d.get(q.h) ?? 99); }
  return g;
}
// The way through, as a story: how long he hunts you, how near he comes, how often he eats, when it turns, how long the chase.
export function story(M, route = M.route) {
  let hunt = 0, close = 9, fed = 0, turn = 0, chase = 0, taps = 0, pays = 0, swal = 0;
  const end = walk(M, route, p => {
    taps++;
    for (const x of p.path.slice(1)) {
      if (hunting(x)) { hunt++; close = Math.min(close, gapTo(M, x)); }
      if (x.ate >= 0) fed++;
      if (x.ate2 >= 0) fed++;
      if (x.turned > 0 || x.turned2 > 0) turn ||= x.t;
      if (running(x) || x.nab) chase++;
      pays += x.paid;
      if (x.swal) swal++;
    }
  });
  return end && { hunt, close, fed, turn, chase, taps, pays, swal, steps: end.t, cat: end.cat, end };
}
export function fair(M) {
  if (!M.best) return false;
  const q = story(M);
  return !!q && q.hunt >= 4 && q.close <= 3 && q.turn > 0 && q.cat > 0;
}
// Everything lit: what one tap can do now, apart from the bell and from being caught.
export function lit(M, s) {
  const o = [], seen = new Set([s.at]);
  for (const y of seen) for (const j of near(M, s, y)) if (open(M, s, j)) seen.add(j); else o.push(j);
  for (const w of [0, 1]) { const q = him(s, w); if (q.runs) o.push(q.h); }
  return [...new Set(o)].filter(i => i !== M.gate).map(i => ({ i, p: tapWay(M, s, i) })).filter(q => q.p.after && !q.p.caught);
}
const alive = (M, s) => { const q = new Search(M, s, { enough: 1 }); q.run(); return q.best > 0; };
// After the hat: is there any row of so many taps that leaves you with nothing? Returns the shortest of them, or 0.
export function trap(M, taps = 3) {
  let s = fresh(M);
  walk(M, M.route, p => p.after.met && ((s = p.after), true));
  let line = [s];
  for (let d = 1; d <= taps; d++) {
    const next = new Map();
    for (const x of line) for (const { p } of lit(M, x)) {
      const o = p.after;
      if (o.pend >= 0) continue;
      const k = [o.at, o.a, o.b, o.h, o.m, o.n, o.hs, o.k].join();
      if (next.has(k)) continue;
      if (!alive(M, o)) return d;
      next.set(k, o);
    }
    line = [...next.values()];
  }
  return 0;
}
/* Why there is no way on: the true reason, found by taking one thing after another out of the way and asking again.
   fed: with his number from the beginning it could be won, so he has eaten too much · him: only with him gone, so he stands between you and what you need · snow: with the roads open · coins: with a full purse · key: with one more key · small: nothing helps. */
export function reason(M, s) {
  if (hunting(s) && alive(M, { ...s, hs: 2, h: -1, hs2: s.hs2 && 2, h2: -1 })) {
    const m = Math.min(s.m, M.him[0].n), m2 = s.hs2 === 1 ? Math.min(s.m2, M.him[1].n) : s.m2;
    return (m < s.m || m2 < s.m2) && alive(M, { ...s, m, m2 }) ? 'fed' : 'him';
  }
  if (M.snow && alive({ ...M, snow: null, you: [M.you[0], M.you[1]] }, s)) return 'snow';
  if (M.toll && alive(M, { ...s, coins: s.coins + 9 })) return 'coins';
  if (alive(M, { ...s, keys: s.keys + 1 })) return 'key';
  return 'small';
}
