// The Quest: making maps. Hand-made pieces of road, stacked from the beach to his gate, and numbers that fit how big you are by then.
// Places stand on a lattice: column c (left to right), row r (bottom to top), c + r even, roads mostly to the next row left or right.
import { Rng } from '../core/rng.js';
import { fresh, seal } from './quest_rules.js';
import { solve } from './quest_solve.js';

/* A piece: spots { name: [column, row, kind, how big] } and roads 'a-b b-c'. "in" stands at 0,0; the last piece's "out" leads to it.
   How big is a share of the number you probably have on arrival. fill: kinds and sizes dealt out over the ? spots, by chance. */
const PIECE = {
  // Two ways up from the boat, both of them short, and somebody across the only road.
  beach: {
    spots: { s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'food', .9], c: [-2, 2, 'foe', 1.4], d: [2, 2, 'foe', 1.9], m: [0, 2, 'foe', 2.4], x: [1, 3, 'block', 4.6] },
    roads: 's-a s-b a-c a-m b-m b-d m-x', in: 's', out: 'x', gives: 13,
  },
  /* A hat stall, then a village of crossing roads. He sits in his booth on the far side, and gets up when you look at the hat:
     he comes the shortest way, straight through whatever is there. So the two of you share it out, and you both know it. */
  village: {
    spots: { h: [0, 0, 'hat'], l1: [-1, 1, '?'], r1: [1, 1, '?'], l2: [-2, 2, '?'], p: [0, 2, '?'], r2: [2, 2, '?'], l3: [-1, 3, '?'], r3: [1, 3, '?'], t: [0, 4, '?'], z: [-2, 4, 'booth'], d: [2, 4, '?'], y: [1, 5, 'block', 2.9], q: [-1, 5, 'foe', 8.5] },
    roads: 'h-l1 h-r1 l1-l2 l1-p r1-p r1-r2 l2-l3 p-l3 p-r3 r2-r3 l3-z l3-t r3-t r3-d t-y', in: 'h', out: 'y', gives: 8.5,
    fill: [['sword', 2], ['key'], ['food', .28], ['foe', .36], ['foe', .44], ['foe', .52], ['foe', .6], ['food', .4], ['foe', .75]],
  },
  // The square in front of his gate: one key, two locked houses, both prizes in the window.
  square: {
    spots: { v: [0, 0, 'foe', .25], d1: [-1, 1, 'door', 'food', 2.6], d2: [1, 1, 'door', 'sword', 2], g: [0, 2, 'gate'] },
    roads: 'v-d1 v-d2 v-g v-q', in: 'v', out: 'g', gives: 1,
  },
};
const PLANS = { first: ['beach', 'village', 'square'] };

const near = (r, x, j = .16) => Math.max(1, Math.round(x * r.r(1 - j, 1 + j)));
function lay(plan, rng, n0) {
  const M = { n: n0, spots: [], roads: [], him: null, areas: [] };
  const ids = {}; // names are kept from piece to piece: the square has a road to somebody in the village
  let e = n0, end = null;
  plan.forEach((name, area) => {
    const P = PIECE[name], flip = rng.chance(.5) ? -1 : 1, fill = P.fill && rng.shuffle([...P.fill]);
    // The next piece leans back towards the middle, so the whole thing winds upwards and stays narrow.
    const c0 = end ? end.c + (end.c > 0 ? -1 : end.c < 0 ? 1 : flip) : 0, r0 = end ? end.r + 1 : 0;
    for (const [key, [c, r, kind, big, big2]] of Object.entries(P.spots)) {
      const [k, b] = kind === '?' ? fill.pop() : [kind, big], q = { id: M.spots.length, c: c0 + c * flip, r: r0 + r, k, area };
      if (k === 'start') { q.k = 'empty'; q.start = 1; }
      if (k === 'block') { q.k = 'foe'; q.across = 1; }
      if (k === 'booth') { q.k = 'empty'; q.booth = 1; M.him = { from: q.id, n: Math.round(e * rng.r(1.7, 2.8)) }; }
      if (q.k === 'foe' || k === 'food') q.n = near(rng, e * b);
      if (k === 'sword') q.n = b;
      if (k === 'door') q.prize = big === 'food' ? { k: big, n: near(rng, e * big2, .25) } : { k: big, n: big2 };
      ids[key] = q.id;
      M.spots.push(q);
    }
    for (const w of P.roads.split(' ')) M.roads.push(w.split('-').map(x => ids[x]));
    if (end) M.roads.push([end.id, ids[P.in]]);
    M.areas.push({ name, r0, e: Math.round(e) });
    end = M.spots[ids[P.out]];
    e *= P.gives;
  });
  return M;
}
const tenths = n => { n = Math.floor(n); const p = 10 ** Math.max(0, String(n).length - 2); return Math.floor(n / p) * p; }; // 1384 -> 1300: a goal you can remember
/* The boss is a share of the most anybody could ring with, and always the biggest number on the map.
   The goal is about nine tenths of that same best way, which was really walked, step by step, by the search. */
export function makeMap(o) {
  const rng = new Rng(o.seed), M = seal(lay(PLANS[o.plan || 'first'], rng, 3));
  Object.assign(M, { tier: o.tier || 0, twist: o.twist, seed: o.seed, boss: 0 });
  const top = solve(M, fresh(M));
  M.best = top.n;
  M.route = top.route;
  M.boss = Math.max(near(rng, M.best * (o.share || .4), .06), 1 + Math.max(...M.spots.map(q => q.k === 'foe' ? q.n : 0)));
  M.goal = tenths(M.best * .9);
  M.work = top.states;
  return M;
}
// The seeds that were picked for the real places (devtools/quest_choose.mjs): added to the seed of the place.
export const CHOSEN = globalThis.__QCHOSEN || { 1: 331 };
const made = new Map();
export function mapOf(o) {
  const k = [o.tier, o.seed, o.twist].join();
  if (!made.has(k)) {
    if (made.size > 20) made.clear();
    let i = CHOSEN[o.tier] || 0, M;
    do M = makeMap({ ...o, seed: o.seed + i * 104729 }); while (!M.best && ++i % 60); // a map nobody has looked at: at least one that can be won
    made.set(k, M);
  }
  return made.get(k);
}
