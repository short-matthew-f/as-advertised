// The Tower, how levels are made: walk a hidden solution, price every room just under what you would have, then prove it.
import { Rng } from '../core/rng.js';
import { KIND, RELICS, seal, fresh, step, value, cleared, grab, blast, beats, nextOf } from './tower_rules.js';
import { search, bestOf, pathOf, totals, greedy, luck, survey, Solver, work } from './tower_solve.js';

// ---------- which rooms a tower gets ----------
/* Each entry: [kind, first tier, chance at that tier, extra chance per tier]. New kinds arrive one after another. */
const MIX = [['mul', 0, .3, .06], ['mul', 1, .18, .03], ['div', 1, .34, .04], ['grow', 3, .5, 0], ['grow', 5, .3, .06], ['bomb', 4, .3, .06], ['lock', 4, .35, .06], ['twin', 6, .35, .06], ['veil', 6, .35, 0], ['thief', 6, .2, 0], ['door', 10, .22, 0], ['add', 0, .55, 0]];
const PAIR = { lock: ['lock', 'key'], twin: ['twin', 'twin'] };
function recipe(r, size, tier, o, n0) {
  const kinds = [], room = k => kinds.length + (PAIR[k]?.length || 1) <= size - 2, put = k => { if (room(k)) kinds.push(...(PAIR[k] || [k])); }, tw = o.twist;
  if (tw === 'thief') put('thief');
  if (tw === 'doorman') put('door');
  // The twins are there for the wrong turns: with nothing but × about, nearly any order would do.
  if (tw === 'funnel') { put('mul'); put('mul'); put('div'); put('twin'); if (n0 < 4e3) put('mul'); if (r.chance(.4)) put('thief'); }
  const no = { shrink: ['grow', 'thief'], thief: ['thief'], doorman: ['door'], funnel: ['mul', 'door', 'bomb', 'thief'], veil: ['veil'] }[tw]?.slice() || [];
  if (n0 > 2500 && tw !== 'funnel') no.push(tw === 'doorman' ? 'mul' : 'door'); // numbers have to stay short enough to read
  let muls = 0;
  for (const [k, from, p, up] of MIX) if (k === 'mul' && muls++ && n0 > 2500) continue; else if (tier >= from && !no.includes(k) && r.chance(p + up * (tier - from)) && !(PAIR[k] && kinds.includes(k))) put(k);
  while (kinds.length < size) kinds.push('foe');
  r.shuffle(kinds);
  if (tw === 'veil') { let open = 1 + (size > 6 ? 1 : 0); kinds.forEach((k, i) => { if (k === 'foe') { if (open-- <= 0) kinds[i] = 'veil'; } }); r.shuffle(kinds); }
  return kinds;
}
// ---------- one ordinary tower ----------
// Wrong turns per tower (see traps): at least, at most.
const TRAPS = (t, tw) => t < 1 ? [0, 3] : t < 2 ? [.4, 1.8] : t < 3 ? [2, 3.4] : t < 5 ? [3, 4.6] : t < 7 ? [4.8, 6.6] : t < 9 ? [4.6, 6.8] : tw === 'funnel' ? [2.6, 6] : [4.6, 6.6];
const LUCK = t => t < 1 ? .6 : t < 3 ? .38 : t < 5 ? .22 : t < 7 ? .12 : t < 9 ? .07 : .04; // aimless play may finish at most this often
/* Two promises. The last tap in a tower is never a loss you were always going to take: the best way through has the ÷ behind
   it before the end, and so do most others. And there is at least one room that looks good and leads nowhere (survey: real). */
const SOUR = .34, endsSour = (T, q) => T.rooms[q.i].k === 'div';
// The same for whoever arrives with another number than the one the tower was priced for (also: some of those numbers).
// If every way out had the ÷ last, so would the best one, and that is quick to ask.
const forced = (T, also = []) => T.rooms.some(q => q.k === 'div') && also.some(n => { const b = bestOf(T, fresh(T, n)); return b && endsSour(T, b); });
// A bomb has to earn its room: the best way through keeps it for somebody too big to fight, or for the room he was about to take.
function idleBomb(T, s, q) {
  if (!T.rooms.some(r => r.k === 'bomb')) return false;
  for (const i of pathOf(q)) {
    if (T.rooms[i].k === 'bomb' && blast(T, s, i).some(j => KIND[T.rooms[j].k].fight && !beats(T, s, j) || j === nextOf(T, s))) return false;
    s = step(T, s, i);
  }
  return true;
}
export function makeTower(r, n0, size, tier, o = {}) {
  let spare = null, off = Infinity, looks = o.twist === 'funnel' ? 12 : 700; // spare: the nearest miss that still keeps both promises. A funnel is slow to look through
  const keep = (T, look, path) => withChest(r, Object.assign(T, { start: n0, luck: look.luck, traps: look.traps, path }), n0, o);
  for (let att = 0; att < 700; att++) {
    const T = draft(r, n0, size, tier, o);
    if (!T || !legal(T)) continue;
    const s0 = fresh(T, n0);
    if (tier >= 2 && att < 420 && o.twist !== 'funnel' && greedy(T, s0, rank)) continue;
    const most = o.twist === 'funnel' ? .5 : LUCK(tier);
    if (luck(T, s0, r, 30, 30 * most * 1.3 + 1) > most * 1.3 + .04) continue;
    const best = bestOf(T, s0);
    if (!best || endsSour(T, best)) continue;
    if (spare && looks-- <= 0) break;
    const look = survey(T, s0), [lo, hi] = TRAPS(tier, o.twist);
    if (tier >= 1 && !look.real || look.sour > SOUR) continue;
    const miss = Math.max(0, lo - look.traps, look.traps - hi) + Math.max(0, look.luck - most) * 10;
    if (miss >= off) continue;
    const b = top(search(T, s0, false, true)); // and it must work without guessing what is behind a curtain
    if (!b || endsSour(T, b) || idleBomb(T, s0, b) || forced(T, o.also)) continue;
    if (!miss) return keep(T, look, pathOf(b));
    spare = [T, look, pathOf(b)];
    off = miss;
  }
  if (spare) return keep(...spare);
  return plain(r, n0, size, o);
}
// Nothing clever worked (hardly ever happens): a row of foes that can be climbed one after another, with the rule of the place still on.
function plain(r, n0, size, o) {
  const T = { rooms: [], third: o.twist === 'three', fallback: 1 };
  let n = n0;
  for (let i = 0; i < size; i++) { const v = Math.max(1, Math.floor(n * .7)); T.rooms.push({ k: 'foe', n: v }); n += v; }
  r.shuffle(T.rooms);
  seal(T);
  T.start = n0;
  return T;
}
const top = L => L.reduce((a, q) => !a || q.s.n > a.s.n ? q : a, null);
const rank = (T, s, i) => { const k = T.rooms[i].k; return KIND[k].fight ? value(T, s, i) : { key: -1, div: 1e9, bomb: 1e8, chest: Infinity }[k] ?? -2; };
function draft(r, n0, size, tier, o) {
  const kinds = recipe(r, size, tier, o, n0), T = seal({ rooms: kinds.map(k => ({ k, n: 0 })), third: o.twist === 'three' }), R = T.rooms;
  const tw = R.flatMap((q, i) => q.k === 'twin' ? [i] : []);
  if (tw.length) { R[tw[0]].tw = tw[1]; R[tw[1]].tw = tw[0]; }
  for (const q of R) if (q.k === 'thief') q.g = Math.max(1, Math.round(n0 * r.r(.08, .2)));
  // The order somebody could take them in. Keys come before locks, and a doorman is met while you are still small.
  const ord = r.shuffle([...kinds.keys()]), at = k => ord.findIndex(i => kinds[i] === k);
  if (T.key >= 0 && at('key') > at('lock')) { const a = at('key'), b = at('lock'); [ord[a], ord[b]] = [ord[b], ord[a]]; }
  if (T.picky && at('door') > size - 4) { const a = at('door'), b = r.i(1, Math.max(1, size - 4)); [ord[a], ord[b]] = [ord[b], ord[a]]; }
  while (kinds[ord[size - 1]] === 'div') { const b = r.i(0, size - 2); [ord[size - 1], ord[b]] = [ord[b], ord[size - 1]]; } // see endsSour
  const mul = r.chance(.85) ? 2 : 3;
  let s = fresh(T, n0);
  for (const i of ord) {
    if (s.mask >> i & 1) continue;
    const q = R[i], n = s.n, low = r.chance(.42) ? r.r(.72, .985) : r.r(.07, .4), below = Math.max(1, Math.min(n - 1, Math.round(n * low)));
    if (n < 2) return null;
    if (KIND[q.k].fight) {
      if (q.k === 'grow') q.g = Math.max(1, Math.round(n * r.r(.06, .2)));
      else if (o.twist === 'shrink') q.g = -Math.max(1, Math.round(below * r.r(.07, .12)));
      q.n = below - (q.g || 0) * s.moves;
      if (q.tw >= 0 && s.mask >> q.tw & 1) q.n = Math.floor(q.n / 2);
    } else if (q.k === 'add') q.n = Math.max(1, Math.round(n * r.r(.2, .7)));
    else if (q.k === 'mul') q.n = mul;
    else if (q.k === 'door') { q.n = 2; q.lim = n + Math.max(1, Math.round(n * r.r(.05, .45))); }
    else if (q.k === 'div') q.n = 2;
    else if (q.k === 'bomb') for (const j of blast(T, s, i)) { // whatever is next to it may be far too big: that is what it is for
      if (R[j].n) continue;
      if (R[j].k !== 'foe' && R[j].k !== 'veil') { if (R[j].k === 'key' || R[j].k === 'thief' || PAIR[R[j].k] || R[j].k === 'door') return null; R[j].k = 'foe'; R[j].g = 0; }
      R[j].n = Math.round(n * r.r(1.4, 4));
      if (o.twist === 'shrink') R[j].g = -Math.max(1, Math.round(R[j].n * .09));
    }
    if (q.n < 1 && q.k !== 'key' && q.k !== 'bomb') return null;
    s = step(T, s, i);
    if (!s) return null;
  }
  return cleared(T, s) ? T : null;
}
// No two foes alike, so "the 53" always means one room.
function legal(T) {
  const v = T.rooms.filter(q => KIND[q.k].fight).map(q => q.n);
  return new Set(v).size === v.length;
}
// A chest is an extra room. Its price is a real bite, but never more than you can have on the way.
function withChest(r, T, n0, o) {
  const p = o.twist === 'chests' ? 1 : o.tier >= 2 ? .28 : 0;
  if (!r.chance(p) || T.rooms.length > 7) return T;
  let s = fresh(T, n0), seen = [n0];
  for (const i of T.path) { s = step(T, s, i); if (!cleared(T, s)) seen.push(s.n); }
  const n = seen[Math.floor(seen.length * r.r(.3, .8))], b = T.rooms.findIndex(q => q.k === 'bomb');
  let at = r.i(0, T.rooms.length);
  if (b >= 0 && (at === b || at === b + 1)) at = b > 1 ? 0 : T.rooms.length; // never next to a bomb, which would take it instead of somebody
  const up = i => i >= at ? i + 1 : i, rooms = T.rooms.map(q => q.tw >= 0 ? { ...q, tw: up(q.tw) } : q);
  rooms.splice(at, 0, { k: 'chest', n: Math.max(1, Math.round(n * r.r(.1, .25))), c: r.i(3, 5) });
  const C = seal({ ...T, rooms, path: T.path.map(up) });
  // The way through has to work as before. It may not: the chest can end up next to a bomb after all, once somebody is gone.
  let q = fresh(C, n0);
  for (const i of C.path) q = q && step(C, q, i);
  return q && cleared(C, q) ? C : T;
}
// ---------- a tower with him in it ----------
/* A race that is settled early fizzles out. So the last wrong turn should still be there when no more than two or three rooms are
   left, on the best way through, and also for somebody who walks in a quarter bigger, as a good relic makes you. */
const settled = q => (q.open <= 2 ? 0 : q.open === 3 ? .1 : q.open === 4 ? .3 : .3 + (q.open - 4) * .25) + Math.max(0, q.edge - 1.3) * .4;
/* Everything in here stands still (no growers, twins or keys), so the room marked as his next one really is. */
export function makeDuel(r, n0, size, tier, o = {}) {
  let keep = null, score = -1;
  for (let att = 0; att < 260; att++) {
    const kinds = ['add', 'mul'];
    if (size > 5 && r.chance(.25 + tier * .05)) kinds.push('mul');
    if (size > 6 && r.chance(.4)) kinds.push('add');
    if (tier >= 6 && size > 6 && r.chance(.35)) kinds.push('bomb');
    while (kinds.length < size) kinds.push('foe');
    r.shuffle(kinds);
    const m0 = Math.max(n0 + 1, Math.round(n0 * r.r(1.12, tier < 3 ? 1.5 : 2.1))), T = { rooms: [], duel: m0, third: o.twist === 'three' };
    let v = n0 * r.r(.35, .8);
    for (const k of kinds) {
      if (k === 'foe') { const q = { k, n: Math.max(1, Math.round(v * r.r(.93, 1.07))) }; if (o.twist === 'shrink') q.g = -Math.max(1, Math.round(q.n * .08)); T.rooms.push(q); v *= r.r(1.12, 1.7); }
      else T.rooms.push({ k, n: k === 'mul' ? 2 : k === 'add' ? Math.max(1, Math.round(n0 * r.r(.3, .9))) : 0 });
    }
    r.shuffle(T.rooms);
    seal(T);
    if (!legal(T)) continue;
    const s0 = fresh(T, n0), look = survey(T, s0), { luck, traps, real, ends } = look;
    if (ends.length < 3 || !real || idleBomb(T, s0, bestOf(T, s0))) continue;
    const hi = o.twist === 'duel' ? .3 : tier < 2 ? .5 : tier < 5 ? .36 : tier < 9 ? .24 : .17, want = o.twist === 'duel' ? (size > 7 ? 3.7 : 2.8) : 1.6 + tier * .16 + (tier > 6 ? 1.8 : 0), eager = greedy(T, s0, (T, s, i) => KIND[T.rooms[i].k].fight ? -value(T, s, i) : -s.n * .9);
    // Best ones: several ways to win, but neither aimless nor plain greedy play is one of them, and it stays open to the end.
    let q = Math.min(ends.length, 8) / 8 - settled(look) - Math.abs(traps - want) - Math.max(0, luck - hi) * 6 - (tier >= 3 && eager ? .5 : 0);
    if (keep && q <= score) continue;
    q -= settled(survey(T, fresh(T, Math.round(n0 * 1.25))));
    if (keep && q <= score) continue;
    score = q;
    keep = T;
    Object.assign(T, { luck, traps, start: n0 });
    if (score > .8) break;
  }
  return keep;
}
// ---------- a whole level ----------
export const DUELS = 2; // from this tier he waits in the last tower instead of on top of it
export function build(o) {
  const r = new Rng(o.seed), tier = o.tier, un = o.un, cnt = tier < 1 ? 2 : 3, L = { towers: [], shelves: [], start: r.i(3, 6), tier, twist: o.twist, bargain: !!(un?.includes('bargain') ?? 1) };
  let n = L.start, also = [];
  for (let i = 0; i < cnt; i++) {
    const last = i === cnt - 1, size = Math.min(8, 4 + (tier < 1 ? i : Math.floor(tier / 3) + Math.min(2, i)));
    const T = (last && tier >= DUELS) || o.twist === 'duel' ? makeDuel(r, n, o.twist === 'duel' ? (i ? 6 + i : r.i(5, 6)) : Math.min(8, size + 1), tier, o) : makeTower(r, n, size, tier + i * .4 | 0, { ...o, tier, also });
    if (!T) return null;
    L.towers.push(T);
    // The next one is priced for a good finish of this one, not only for the very best.
    const all = totals(T, [n], 0, 0);
    n = all[Math.floor((all.length - 1) * (tier < 2 ? .5 : o.twist === 'duel' ? .4 : tier < 6 ? .3 : tier < 9 ? .12 : .05))];
    also = [0, .14, .29, .43, .57, .71, .86, 1].map(q => all[Math.floor((all.length - 1) * q)]).filter(q => q !== n);
    if (!n || all[0] > (o.twist === 'funnel' ? 4e6 : 5e5)) return null;
  }
  return L;
}
// Where everybody starts, and the same level with the relics already chosen.
const START = L => ({ n: L.start, rel: 0, used: 0 });
// How well one choice of relics can end without guessing: an ending that really exists, and with no doorman about the very best one.
const finest = L => L.towers.some(T => T.picky) ? play(L, [0, 0, 0], 4)[0]?.n || 0 : new Solver(L, true).ahead(0, START(L)).n;
// Quick estimate, good enough to say which relics are worth about the same.
const rough = L => { const S = new Solver(L, true); return (S.soft || S).ahead(0, START(L)).n; };
// Play the level through for one fixed choice of relics: every way it can end, best first. Long lists are sampled evenly.
export function play(L, picks, cap = 16, seen = new Map()) { // seen: towers already gone through from the same start
  let at = [START(L)], k = 0;
  L.towers.forEach((T, ti) => {
    const id = L.shelves[ti] ? L.shelves[ti][picks[k++]] : null, out = new Map();
    for (const e of at) {
      const g = id ? grab(e, id, L.bargain) : e;
      const key = `${ti}:${g.n}:${g.rel}:${g.used}`;
      if (!seen.has(key)) seen.set(key, search(T, fresh(T, g.n, g.rel, g.used), true, true));
      for (const q of seen.get(key)) out.set((q.s.used & 3) + 4 * q.s.n, q.s);
    }
    at = [...out.values()].sort((a, b) => b.n - a.n);
    if (at.length > cap && ti < L.towers.length - 1) at = Array.from({ length: cap }, (_, i) => at[Math.round(i * (at.length - 1) / (cap - 1))]);
  });
  return at;
}
// ---------- the shelf: relics that suit what is ahead and are worth about the same ----------
const NEEDS = { wrap: 'add', loupe: 'veil', receipt: 'div', hourglass: ['grow', 'thief'], skeleton: 'lock', shoes: ['mul', 'door'] };
export const RUNGS = ['shoes', 'loupe', 'receipt', 'hourglass', 'skeleton', 'ladder']; // earned on the Tower's own ladder
export const pool = un => RELICS.filter(id => !un || !RUNGS.includes(id) || un.includes(id));
export const ahead = (L, ti, id) => { const k = [].concat(NEEDS[id] || []); return L.towers.slice(ti).reduce((a, T) => a + T.rooms.filter(q => k.includes(q.k)).length, 0); };
/* A relic only goes on the shelf when it changes how the tower behind it can end, for the numbers people walk in with.
   Long arms are no help where everybody can be beaten anyway. */
const WORTH = 1.02;
function helps(L, ti) {
  const all = totals(L.towers[ti - 1], [L.towers[ti - 1].start]), T = L.towers[ti], finish = e => bestOf(T, fresh(T, e.n, e.rel))?.s.n || 0;
  const at = [...new Set([.05, .4].map(q => all[Math.floor((all.length - 1) * q)]))].map(n => { const e = { n, rel: 0, used: 0 }; return { e, bare: finish(e) }; }).filter(q => q.bare);
  return id => at.every(q => finish(grab(q.e, id)) > q.bare * WORTH);
}
function stock(L, r, un) {
  const cnt = L.towers.length, size = un && !un.includes('four') ? 3 : un ? 4 : 3, held = new Set(), where = cnt < 3 ? [] : L.tier < DUELS ? [1] : [1, cnt - 1];
  L.shelves = [];
  const fit = [];
  for (const ti of where) {
    const good = helps(L, ti), ids = pool(un).filter(id => (!NEEDS[id] || ahead(L, ti, id)) && !(id === 'ladder' && ti > 1) && good(id));
    if (ids.length < 2) return false;
    fit.push(ids);
  }
  for (const [k, ti] of where.entries()) {
    const later = fit[k + 1], c = fit[k].filter(id => !held.has(id)).map(id => {
      const t = { ...L, shelves: [] };
      t.shelves[ti] = [id];
      return { id, w: rough(t) };
    }).filter(q => q.w);
    // Any set of neighbours in this list is worth about the same.
    c.sort((a, b) => a.w - b.w);
    let sets = [];
    // As many cards as there are good ones (two good cards beat three with a blank), without robbing the next shelf.
    for (const [now, rest] of [[size, size], [size, 3], [3, 3], [size, 2], [3, 2], [2, 3], [2, 2]]) {
      const take = Math.min(now, Math.max(2, c.length));
      sets = c.slice(0, Math.max(0, c.length - take + 1)).map((q, i) => ({ ids: c.slice(i, i + take).map(q => q.id), gap: c[i + take - 1].w / q.w })).filter(q => !later || later.filter(id => !q.ids.includes(id)).length >= rest);
      if (sets.length) break;
    }
    if (!sets.length) return false;
    // Take one of the closest sets, not always the closest.
    sets.sort((a, b) => a.gap - b.gap);
    const near = sets.filter(q => q.gap < 1.12);
    L.shelves[ti] = r.shuffle(r.pick(near.length ? near : sets.slice(0, 1)).ids);
    L.worth = [...(L.worth || []), Object.fromEntries(c.map(q => [q.id, q.w]))];
    for (const id of L.shelves[ti]) held.add(id);
  }
  return true;
}
/* The third star. For every choice of relics, list numbers the level can really end on without guessing. The goal is one of
   those numbers: hard enough that only a small share of all endings reach it, but never more than the weakest choice of
   relics can still get to. So it always fits this very level, and no relic on the shelf puts it out of reach. */
const SHARE = [.5, .32, .2, .18, .15, .11, .1, .08, .08, .1, .11, .13, .12, .08];
export function judge(L) {
  let combos = [[]];
  for (const s of L.shelves) if (s) combos = combos.flatMap(c => s.map((_, i) => [...c, i]));
  const lists = [], seen = new Map();
  L.ends = [];
  for (const c of combos) {
    const l = [...new Set(play(L, c, L.tier < 9 ? 10 : 4, seen).map(s => s.n))].sort((a, b) => b - a);
    if (!l.length) return false;
    lists.push(l);
    L.ends.push({ c, n: l[0], l });
  }
  L.ends.sort((a, b) => a.n - b.n);
  const weak = L.ends[0], best = weak.n;
  L.boss = L.towers.at(-1).duel ? 0 : Math.max(2, Math.floor(best * .45));
  const own = weak.l.filter(n => n > L.boss), all = lists.flat().filter(n => n > L.boss).sort((a, b) => b - a), hard = all[Math.floor(all.length * (SHARE[L.tier] ?? .06))];
  L.goal = own.find(n => n <= hard) ?? own.at(-1);
  L.ways = own.length;
  L.spread = 1 - own.at(-1) / best;
  L.share = all.filter(n => n >= L.goal).length / all.length;
  L.solver = new Solver(L);
  L.best = L.solver.ahead(0, START(L)).n;
  for (const e of L.ends) delete e.l;
  return true;
}
/* The towers come from the seed alone, so today's tower is the same one for everybody. What you have earned only changes
   what is on the shelves between them, and with that the goal. */
const EVERYONE = []; // what is on offer to somebody who has earned nothing
function restock(L, un, seed) {
  if (!un.length || !L.shelves.some(Boolean)) return L;
  for (let k = 0; k < 4; k++) { // some choices make you too big for a doorman: then try another shelf
    const own = { ...L, shelves: [], worth: undefined, bargain: un.includes('bargain') };
    if (stock(own, new Rng(seed ^ 0x5bd1 + k), un) && judge(own)) return own;
  }
  return L;
}
/* Two towers made to the same recipe can still be far apart, and the first one a place shows is the one everybody meets. So
   those were chosen: these numbers pick, per tier, one that competent play gets through about as often as it should there
   (devtools/tower_choose.mjs finds them). Every new try brings another tower of the same kind.
   They belong to the seeds in data/world.js and to the recipes above: change either, and choose again. */
const CHOSEN = { 2: 31, 3: 108, 5: 44, 7: 82, 9: 587, 10: 179, 11: 241, 13: 185 };
const EFFORT = 5e4; // states looked at per try: about 70 ms on a PC
// Try a few and keep the one with the most to be good at: many different endings, not all on top of each other.
export function makeLevel(o) {
  const un = o.un || [...RUNGS, 'bargain']; // no list given: everything there is
  let pick = null, score = -1, from = 0;
  const w0 = work.n, first = o.seed + (CHOSEN[o.tier] || 0) * 104729;
  for (let k = 0; k < 40 && !(pick && (k > 7 || work.n - w0 > EFFORT)); k++) {
    const seed = first + k * 7919;
    let L = null;
    work.max = work.n + (k < 20 ? EFFORT : EFFORT * 4);
    try {
      L = build({ ...o, seed, un: EVERYONE });
      if (L && !(stock(L, new Rng(seed ^ 0x5bd1), EVERYONE) && judge(L))) L = null;
    } catch (e) { if (e !== work) throw e; L = null; }
    work.max = Infinity;
    if (!L) continue;
    const q = Math.min(L.ways, 6) / 6 + Math.min(L.spread, .15) / .15 - L.towers.filter(T => T.fallback).length - L.shelves.filter(c => c?.length < 3).length * .2;
    if (q > score) { score = q; pick = L; from = seed; }
    if (L.ways >= 5 && L.spread >= .1 && score > 1.4 - k * .1) break; // less picky with every try
  }
  return pick && restock(pick, un, from);
}
