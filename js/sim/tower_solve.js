// The Tower, exact answers: what can still be reached from here, and how.
import { step, cleared, won, fresh, grab, hidden } from './tower_rules.js';
/* Search one tower move by move. All states in a layer have made the same number of moves, so for the same rooms gone,
   the same relics spent and the same number on him, a bigger number of yours is never worse, and only the best is kept.
   One thing breaks that: a doorman who has not let you in yet wants you small. Until he has, every number is kept.
   `every` keeps all finishing numbers too, for when a later tower has a doorman (or when somebody wants the list).
   fair = never walk through a curtain that is still drawn, so nothing has to be guessed.
   devtools/bench_exact.mjs checks all this against trying every order. */
// How much looking has been done. The level maker sets a limit and throws away levels that take too long to prove:
// counting states instead of time keeps every phone on the same level.
export const work = { n: 0, max: Infinity };
const pickyLeft = (T, s) => T.picky && T.rooms.some((r, i) => r.k === 'door' && !(s.mask >> i & 1));
export function search(T, s0, every = false, fair = false) {
  const outs = new Map();
  if (cleared(T, s0)) {
    if (won(T, s0)) outs.set(0, { s: s0, up: null, i: -1 });
    return [...outs.values()];
  }
  let layer = new Map([[0, { s: s0, up: null, i: -1 }]]);
  while (layer.size) {
    const next = new Map();
    if ((work.n += layer.size) > work.max) throw work;
    for (const q of layer.values()) for (let i = 0; i < T.rooms.length; i++) {
      const s = fair && hidden(T, q.s, i) ? null : step(T, q.s, i);
      if (!s) continue;
      const done = cleared(T, s);
      if (done && !won(T, s)) continue;
      const all = every || (!done && pickyLeft(T, s)), box = done ? outs : next;
      let key = s.used + 8 * (done ? 0 : s.mask);
      if (T.duel && !done) key += ':' + s.m + (all ? ':' + s.n : '');
      else if (all) key += 8192 * s.n;
      const old = box.get(key);
      if (!old || s.n > old.s.n) box.set(key, { s, up: q, i });
    }
    layer = next;
  }
  return [...outs.values()];
}
export function pathOf(q) {
  const p = [];
  for (; q && q.up; q = q.up) p.unshift(q.i);
  return p;
}
const top = L => L.reduce((a, q) => !a || q.s.n > a.s.n ? q : a, null);
export const bestOf = (T, s) => top(search(T, s));

/* The whole level: towers, the shelf of relics in front of some of them, and what waits at the top.
   ahead() = the best number you can finish with when you walk up to tower ti in state e, shelf not chosen yet.
   With a doorman further up, every way to finish a tower counts, not just the biggest. To stay quick, bound() asks what
   the rest would give with soft doormen, who let everybody in but only multiply what they would have allowed. That is
   never less than the truth and grows with your number, so once it falls short the rest of the list can be skipped. */
export class Solver {
  constructor(L, fair = false) {
    this.L = L;
    this.fair = fair;
    this.memo = new Map();
    this.picky = L.towers.map((_, i) => L.towers.slice(i).some(T => T.picky)); // a doorman waits at tower i or later
    if (this.picky[0]) this.soft = new Solver({ ...L, towers: L.towers.map(T => T.picky ? { ...T, picky: false, rooms: T.rooms.map(r => r.k === 'door' ? { ...r, soft: 1 } : r) } : T) }, fair);
  }
  bound(ti, e) { return this.picky[ti] ? this.soft.ahead(ti, e).n : Infinity; }
  ahead(ti, e) {
    const L = this.L;
    if (ti >= L.towers.length) return { n: e.n, pick: -1 };
    const key = ti + 4 * ((e.used & 3) + 4 * (e.rel + 4096 * e.n)); // stays under 2^53 up to ten digits
    let r = this.memo.get(key);
    if (r) return r;
    r = { n: 0, pick: -1 };
    const shelf = L.shelves[ti];
    (shelf || [null]).forEach((id, k) => {
      const g = id ? grab(e, id, L.bargain) : e, n = this.from(ti, fresh(L.towers[ti], g.n, g.rel, g.used)).n;
      if (n > r.n) r = { n, pick: shelf ? k : -1 };
    });
    this.memo.set(key, r);
    return r;
  }
  // From the middle of tower ti: the best finish, and the first room on the way there.
  from(ti, s) {
    const picky = !!this.picky[ti + 1], done = new Set();
    let best = 0, end = null;
    for (const q of search(this.L.towers[ti], s, picky, this.fair).sort((a, b) => b.s.n - a.s.n)) {
      if (done.has(q.s.used)) continue;
      if (picky && this.bound(ti + 1, q.s) <= best) { done.add(q.s.used); continue; }
      const n = this.ahead(ti + 1, q.s).n;
      if (n > best) { best = n; end = q; }
    }
    return { n: best, i: end ? pathOf(end)[0] ?? -1 : -1 };
  }
}
// Every number a tower can really end on, starting from any of the given numbers. cap keeps an even sample of long lists.
export function totals(T, ns, rel = 0, used = 0, cap = 1e9) {
  const o = new Set();
  for (const n of ns) for (const q of search(T, fresh(T, n, rel, used), true)) o.add(q.s.n);
  const v = [...o].sort((a, b) => b - a);
  return v.length <= cap ? v : Array.from({ length: cap }, (_, i) => v[Math.round(i * (v.length - 1) / (cap - 1))]);
}
// What a hurried player does: gifts on sight, then always the smallest one that can be beaten.
export function greedy(T, s, rank) {
  for (let g = 0; g < 20 && !cleared(T, s); g++) {
    let b = null, bv = Infinity;
    for (let i = 0; i < T.rooms.length; i++) {
      const v = rank(T, s, i);
      if (v < bv) { const q = step(T, s, i); if (q) { b = q; bv = v; } }
    }
    if (!b) return null;
    s = b;
  }
  return won(T, s) ? s : null;
}
// A quick feel for how often aimless play gets out: enough to throw most towers away before looking closely.
export function luck(T, s0, rng, tries, enough) {
  let w = 0;
  for (let t = 0; t < tries && w <= enough; t++) {
    let s = s0;
    for (let i = 0, k = 0; !cleared(T, s); k++) {
      // from a random room on, the first one that can be entered
      const at = Math.floor(rng.n() * T.rooms.length);
      let q = null;
      for (i = 0; i < T.rooms.length && !q; i++) q = step(T, s, (at + i) % T.rooms.length);
      if (!q) break;
      s = q;
    }
    if (won(T, s)) w++;
  }
  return w / tries;
}
// The chance that aimless play gets out by way of a ÷ in the very last room.
function soured(layers) {
  for (let d = layers.length - 1; d >= 0; d--) for (const q of layers[d].values()) q.sour = !q.done && q.to.length ? q.to.reduce((a, o, i) => a + (o.done ? o.ok && q.div[i] : o.sour), 0) / q.to.length : 0;
  return layers[0].get('').sour;
}
/* Look at every situation a tower can get into, once, and read off what the level maker wants to know:
   luck   how often aimless play gets out
   traps  how many wrong turns there are: at every room on the best way through, how many bad guesses somebody would make
          on average before hitting on a room that still leads out. This is what being hard means here.
   real   on that same way, how often a room that makes you bigger right now leads nowhere: a wrong turn that looks like a good idea
   sour   of all the ways out, the share that has to take a ÷ last, when nothing is left to win it back
   open   in a tower with him: rooms still standing at the last moment on that way where it can be thrown away. Few = close to the end
   edge   and by what factor that way beats him
   ends   every number it can end on, best first */
export function survey(T, s0) {
  const layers = [new Map([['', { s: s0, to: [], div: [] }]])], ends = new Set();
  let top = null;
  while (layers.at(-1).size) {
    const next = new Map();
    for (const q of layers.at(-1).values()) {
      if (q.done = cleared(T, q.s)) { q.ok = won(T, q.s) ? 1 : 0; if (q.ok) { ends.add(q.s.n); if (!top || q.s.n > top.s.n) top = q; } continue; }
      for (let i = 0; i < T.rooms.length; i++) {
        const s = step(T, q.s, i);
        if (!s) continue;
        const key = s.used + 8 * (s.mask + 1024 * s.n) + (T.duel ? ':' + s.m : '');
        let o = next.get(key);
        if (!o) next.set(key, o = { s, to: [], div: [], up: q });
        q.to.push(o);
        q.div.push(T.rooms[i].k === 'div' ? 1 : 0); // which way in matters: the same state can be reached by a gain or by a loss
      }
    }
    layers.push(next);
  }
  for (let d = layers.length - 1; d >= 0; d--) for (const q of layers[d].values()) if (!q.done) q.ok = q.to.length ? q.to.reduce((a, o) => a + o.ok, 0) / q.to.length : 0;
  const left = s => T.rooms.filter((_, i) => T.req >> i & 1 && !(s.mask >> i & 1)).length;
  let traps = 0, real = 0, open = 0;
  for (let q = top?.up; q; q = q.up) {
    const good = q.to.filter(o => o.ok).length;
    traps += (q.to.length - good) / (good + 1);
    if (!open && good < q.to.length) open = left(q.s); // the way is walked from its end
    if (q.to.some(o => !o.ok && o.s.n > q.s.n)) real++;
  }
  const luck = layers[0].get('').ok;
  return { luck, traps, real, open: open || T.rooms.length, edge: top ? top.s.n / Math.max(1, top.s.m) : 0, sour: luck ? soured(layers) / luck : 0, ends: [...ends].sort((a, b) => b - a) };
}
