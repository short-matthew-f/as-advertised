// The Quest: making maps. Five hand-drawn maps, and numbers that fit how big you probably are by then.
// Places stand on a lattice: column c (left to right), row r (bottom to top), c + r even, roads mostly to the next row left or right.
import { Rng } from '../core/rng.js';
import { fresh, seal, GEAR } from './quest_rules.js';
import { solve } from './quest_solve.js';
import { fair } from './quest_proof.js';
import { CHOSEN as PICKED, BANK } from './quest_bank.js';

/* A map: spots { name: [column, row, kind, how big, how big 2] } and roads 'a-b b-c'.
   area: where each part begins and by how much you grow in it. How big is a share of the number you probably have when you get there.
   ? spots get what is in fill (one list per area), dealt out by chance. him: his share, from and to. share: the boss, of the most anybody could
   ring with. goal: the star, of the same. */
const MAPS = {
  // The advert, honestly. Two ways up from the boat, somebody across the only road, a village to share out with him, one key and two houses.
  first: {
    area: [[0, 13], [4, 8.5], [10, 1]], him: [1.5, 2.5], share: .4, goal: .9,
    spots: {
      s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'food', .9], c: [-2, 2, 'foe', 1.4], m: [0, 2, 'foe', 2.4], d: [2, 2, 'foe', 1.9], x: [1, 3, 'block', 4.6],
      h: [0, 4, 'hat'], l1: [-1, 5, '?'], r1: [1, 5, '?'], l2: [-2, 6, '?'], p: [0, 6, '?'], r2: [2, 6, '?'], l3: [-1, 7, '?'], r3: [1, 7, '?'], z: [-2, 8, 'booth'], t: [0, 8, '?'], e: [2, 8, '?'], y: [1, 9, 'block', 2.9], q: [-1, 9, 'foe', 8.5],
      v: [0, 10, 'foe', .25], d1: [-1, 11, 'door', 'food', 2.6], d2: [1, 11, 'door', 'sword', 2], g: [0, 12, 'gate'],
    },
    roads: 's-a s-b a-c a-m b-m b-d m-x x-h h-l1 h-r1 l1-l2 l1-p r1-p r1-r2 l2-l3 p-l3 p-r3 r2-r3 l3-z l3-t r3-t r3-e t-y y-v v-q v-d1 v-d2 v-g',
    fill: [[], [['sword', 2], ['key'], ['food', .28], ['foe', .36], ['foe', .44], ['foe', .52], ['foe', .6], ['food', .4], ['foe', .75]]],
  },
  // Bars across every road worth having. Two lanes with a bar between them, and he never pays.
  toll: {
    area: [[0, 9], [4, 7], [9, 1]], him: [1.8, 2.8], share: .5, goal: .9, lunch: 2.8,
    spots: {
      s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'food', .9], c: [-2, 2, 'chest', 1], m: [0, 2, 'foe', 1.6], d: [2, 2, 'chest', 1], x: [-1, 3, 'block', 3.4], y: [1, 3, 'block', 7],
      h: [0, 4, 'hat'], k: [-2, 4, '?'], j: [2, 4, '?'], l: [-1, 5, '?'], n: [1, 5, '?'], e: [-2, 6, '?'], o: [0, 6, 'block', 2.6], f: [2, 6, '?'], i: [-1, 7, '?'], q: [1, 7, '?'], z: [-2, 8, 'booth'], t: [0, 8, 'block', 6], w: [2, 8, '?'],
      p: [-1, 9, 'camp'], u: [1, 9, '?'], dc: [-2, 10, 'door', 'book'], v: [0, 10, 'block', 1.6], r: [2, 10, '?'], d1: [-1, 11, 'door', 'food', 2], d2: [1, 11, 'door', 'sword', 2], g: [0, 12, 'gate'],
    },
    roads: 's-a s-b a-c a-m b-m b-d c-x m-x m-y d-y x-h y-h h-l h-n k-l j-n l-e l-o n-o n-f o-i o-q e-i f-q i-z i-t q-t q-w t-p t-u p-dc p-v u-v u-r v-d1 v-d2 v-g',
    fill: [[], [['sword', 2], ['key'], ['chest', 2], ['food', .4], ['foe', .4], ['foe', .55], ['foe', .7], ['foe', .85], ['foe', 1.1]], [['foe', .4], ['key']]],
  },
  // Roads everywhere, and fewer of them all the time.
  snow: {
    area: [[0, 12], [4, 8], [9, 1]], him: [2.2, 3.3], share: .5, goal: .9, shuts: 8, lunch: 2.3,
    spots: {
      s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'food', .9], c: [-2, 2, 'foe', 1.3], m: [0, 2, 'foe', 2.2], d: [2, 2, 'foe', 1.8], x: [-1, 3, 'block', 4.2], y: [1, 3, 'block', 5.6],
      k: [-2, 4, '?'], h: [0, 4, 'hat'], j: [2, 4, '?'], l: [-1, 5, '?'], n: [1, 5, '?'], e: [-2, 6, '?'], o: [0, 6, '?'], f: [2, 6, '?'], i: [-1, 7, '?'], q: [1, 7, '?'], z: [-2, 8, 'booth'], t: [0, 8, '?'], w: [2, 8, 'door', 'fisher'],
      u: [-1, 9, 'block', .8], v: [1, 9, 'block', .55], p: [-2, 10, 'door', 'food', 1.6], r: [0, 10, 'camp'], is: [3.7, 9, 'sword', 2], d1: [1, 11, 'foe', 1.1], d2: [-1, 11, 'foe', .7], g: [0, 12, 'gate'],
    },
    roads: 's-a s-b a-c a-m b-m b-d c-x m-x m-y d-y x-h y-h k-l h-l h-n j-n l-e l-o n-o n-f e-i o-i o-q f-q i-z i-t q-t q-w z-u t-u t-v w-v u-p u-r v-r r-d1 r-d2 d1-g d2-g', ferry: 'w-is',
    fill: [[], [['sword', 2], ['key'], ['food', .3], ['food', .4], ['foe', .36], ['foe', .45], ['foe', .55], ['foe', .65], ['foe', .8], ['foe', 1]]],
  },
  // A square full of people, and a poster with somebody's name on it.
  wanted: {
    area: [[0, 10], [4, 12], [9, 1]], him: [1.8, 3], share: .55, goal: .9, posters: 7, lunch: 1.4,
    spots: {
      s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'foe', .7], c: [-2, 2, 'food', .8], m: [0, 2, 'foe', 1.7], d: [2, 2, 'foe', 1.2], x: [-1, 3, 'block', 3.6],
      h: [-2, 4, 'hat'], o: [0, 4, '?'], l: [-1, 5, '?'], n: [1, 5, '?'], e: [-2, 6, '?'], q: [0, 6, 'camp'], f: [2, 6, '?'], i: [-1, 7, '?'], j: [1, 7, '?'], k: [-2, 8, '?'], t: [0, 8, '?'], z: [2, 8, 'booth'],
      y: [-1, 9, 'block', .5], w: [1, 9, 'door', 'baker'], v: [0, 10, 'foe', .3], p: [-2, 10, 'food', .35], u: [2, 10, 'food', .5], d1: [-1, 11, 'door', 'sword', 2], d2: [1, 11, 'door', 'food', 1.4], g: [0, 12, 'gate'],
    },
    roads: 's-a s-b a-c a-m b-m b-d m-x c-x x-h h-l o-l o-n l-e l-q n-q n-f e-i q-i q-j f-j i-k i-t j-t j-z k-y t-y t-w y-p y-v w-v w-u v-d1 v-d2 v-g',
    fill: [[], [['key'], ['key'], ['sword', 2], ['foe', .3], ['foe', .4], ['foe', .5], ['foe', .6], ['foe', .75], ['foe', .95], ['foe', 1.2]]],
  },
  // Two storeys. One of him follows you downstairs, the other sleeps on the only road up; and up there it all begins again.
  pair: {
    area: [[0, 12], [4, 8], [9, 1]], him: [2.4, 3.5], him2: [7, 10], share: .45, goal: .9, lunch: 1.4,
    spots: {
      s: [0, 0, 'start'], a: [-1, 1, 'foe', .5], b: [1, 1, 'food', .9], c: [-2, 2, 'foe', 1.4], m: [0, 2, 'foe', 2.3], d: [2, 2, 'foe', 1.8], x: [-1, 3, 'block', 4.4],
      h: [0, 4, 'hat'], k: [-2, 4, '?'], w: [2, 4, '?'], l: [-1, 5, '?'], n: [1, 5, '?'], e: [-2, 6, '?'], o: [0, 6, 'camp'], f: [2, 6, '?'], i: [-1, 7, '?'], j: [1, 7, '?'], z: [-2, 8, 'booth'], y: [2, 8, 'door', 'goose'], t: [0, 8, 'booth2'],
      u: [-1, 9, '?'], v: [1, 9, '?'], p: [-2, 10, '?'], r: [0, 10, '?'], q: [2, 10, '?'], a2: [-1, 11, '?'], b2: [1, 11, '?'], d1: [-3, 11, 'door', 'sword', 2], d2: [3, 11, 'door', 'food', 1.2], g: [0, 12, 'gate'],
    },
    roads: 's-a s-b a-c a-m b-m b-d c-x m-x x-h h-l h-n l-k n-w l-e l-o n-o n-f e-i o-i o-j f-j i-z j-y i-t j-t t-u t-v u-p u-r v-r v-q p-a2 r-a2 r-b2 q-b2 p-d1 q-d2 a2-g b2-g',
    fill: [[], [['key'], ['food', .35], ['foe', .3], ['foe', .4], ['foe', .5], ['foe', .65], ['foe', .85], ['foe', 1.1]], [['key'], ['sword', 2], ['food', .3], ['foe', .15], ['foe', .3], ['foe', .45], ['foe', .7]]],
  },
};
export const LAYOUTS = Object.keys(MAPS);

const about = (r, x, j = .16) => Math.max(1, Math.round(x * r.r(1 - j, 1 + j)));
function lay(name, rng, n0) {
  const P = MAPS[name], M = { layout: name, n: n0, spots: [], roads: [], him: [], areas: [] }, ids = {}, flip = rng.chance(.5) ? -1 : 1, fill = P.fill.map(f => rng.shuffle([...f]));
  let e = n0;
  P.area.forEach(([r0, gives]) => { M.areas.push({ r0, e: Math.round(e) }); e *= gives; });
  for (const [key, [c, r, kind, big, big2]] of Object.entries(P.spots)) {
    const area = P.area.filter(q => q[0] <= r).length - 1, e = M.areas[area].e, [k, b] = kind === '?' ? fill[area].pop() : [kind, big];
    const q = { id: M.spots.length, c: c * flip, r, k, area };
    if (k === 'start') { q.k = 'empty'; q.start = 1; }
    if (k === 'block') { q.k = 'foe'; q.across = 1; }
    if (k === 'booth' || k === 'booth2') { q.k = 'empty'; q.booth = 1; M.him.push({ from: q.id, n: Math.round(e * rng.r(...k === 'booth' ? P.him : P.him2)) }); }
    if (q.k === 'foe' || k === 'food') q.n = about(rng, e * b);
    if (k === 'sword' || k === 'chest') q.n = b;
    if (k === 'hat') q.n = Math.max(2, Math.round(e * .12)); // no chance in this one, so everything else on the map stays as it was
    if (k === 'camp') q.gear = rng.shuffle(Object.keys(GEAR)).slice(0, 3);
    if (k === 'door') q.prize = big === 'food' ? { k: big, n: about(rng, e * big2, .25) } : big === 'sword' ? { k: big, n: big2 } : { k: 'mate', who: big };
    ids[key] = q.id;
    M.spots.push(q);
  }
  // A packed lunch is worth about as much as the big sword would be, a little more or a little less: that has to be worked out.
  for (const q of M.spots) if (q.gear) q.lunch = tenths((M.areas[q.area + 1]?.e || e) * (P.lunch || 1.6) * (.75 + .5 * (M.spots.reduce((a, x) => a + (x.n || 0), 0) * .618 % 1)));
  const roads = t => t ? t.split(' ').map(w => w.split('-').map(x => ids[x])) : [];
  M.roads = roads(P.roads);
  M.ferry = roads(P.ferry);
  return M;
}
const tenths = (n, half = 1) => { n = Math.floor(n); const p = 10 ** Math.max(0, String(n).length - 2) / half; return Math.floor(n / p) * p; }; // 1384 -> 1300 or 1350: a goal you can remember

/* The boss is a share of the most anybody could ring with, and always the biggest number on the map.
   The goal is about nine tenths of that same best way, which was really walked, step by step, by the search. */
export function makeMap(o) {
  const name = o.layout || (MAPS[o.twist] ? o.twist : 'first'), P = MAPS[name], twist = o.twist || '', rng = new Rng(o.seed), M = lay(name, rng, 3);
  Object.assign(M, { tier: o.tier || 0, twist, seed: o.seed, boss: 0, have: o.have || 0 });
  if (twist === 'toll') M.toll = 1;
  if (twist === 'pair') M.nap = 1; // the second one sleeps until the first is caught, or gets to him
  // Which roads go, and in which order: any road from the hat on, but never the last ones to his gate.
  if (twist === 'snow') M.snow = rng.shuffle(M.roads.filter(([x, y]) => M.spots[x].r >= 3 && M.spots[y].r <= 10)).slice(0, P.shuts || 5);
  if (twist === 'wanted') { const top = M.spots.filter(q => q.k === 'foe'); M.posters = rng.shuffle(top.map(q => q.id)).slice(0, P.posters || 6).sort((a, b) => M.spots[a].area - M.spots[b].area); }
  if (o.set) (M.spots[o.set[0]].prize || M.spots[o.set[0]]).n = o.set[1];
  seal(M);
  // o.best: worked out before, when the map was picked (tools/sim_quest.mjs checks that it still holds). The phone need not do it again.
  const top = o.best ? { n: o.best, full: true } : solve(M, fresh(M), { limit: o.limit || 40000 });
  M.best = top.full ? top.n : 0;
  M.route = top.route;
  M.boss = Math.max(Math.min(about(rng, M.best * (o.share || P.share), .06), Math.floor(M.best * .97)), 1 + Math.max(...M.spots.map(q => q.k === 'foe' ? q.n : 0)));
  M.goal = tenths(M.best * (o.goal || P.goal), o.goal ? 2 : 1);
  M.work = top.states;
  return M;
}
export const CHOSEN = globalThis.__QCHOSEN || PICKED;
const made = new Map();
const keep = (k, f) => { if (!made.has(k)) { if (made.size > 20) made.clear(); made.set(k, f()); } return made.get(k); };
// The map of a place: of every kind one was picked, and that is the one, whatever the seed. Only with nothing picked (tests) are seeds tried until one passes the proofs.
const HOME = { first: 1035, toll: 1142, snow: 1214, wanted: 1335, pair: 1414 };
export function mapOf(o) {
  return keep([o.tier, o.seed, o.twist, o.layout].join(), () => {
    const seed = HOME[o.layout || o.twist || 'first'], c = CHOSEN[seed]; // by kind and never by seed: the seed of one kind may happen to be the number of another
    if (c) return makeMap({ ...o, seed: seed + c[0] * 104729, best: c[1], share: c[2], goal: c[3], set: c[4] });
    let M, i = 0;
    do M = makeMap({ ...o, seed: o.seed + i++ * 104729, limit: 5000 }); while (!fair(M) && i < 60 || !M.best);
    return M;
  });
}
// Maps for the endless road and the map of the day: all of them proven and played beforehand. k counts through them, hard makes him bigger.
export const bankSize = name => BANK[name].length;
export function bankMap(name, k, hard = 0) {
  const [seed, best, share = MAPS[name].share, goal] = BANK[name][k % BANK[name].length];
  return keep(['bank', name, seed, hard].join(), () => makeMap({ layout: name, twist: name === 'first' ? '' : name, seed, best, share: Math.min(.95, share + hard), goal }));
}
