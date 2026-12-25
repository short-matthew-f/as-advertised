// The Quest: exact answers. Can this still be won, what is the most you could ring the bell with, and which way is that.
import { fresh, clear, open, why, asks, step, pick, peek, near, him, has, done, gone, wanted, bossNow, REWARD, hunting, running, napping, TWICE, fall, CHEW } from './quest_rules.js';

const depth = s => gone(s) + (s.p ? Math.clz32(0) - Math.clz32(s.p) : 0) + (s.hs === 2 ? 1 : 0) + (s.hs2 === 2 ? 1 : 0);
// Step by step: while somebody hunts you, and while there are two of them, because two who run may still meet, and then one of them is big again.
// The same while the second one sleeps: whether the first is caught or gets to him makes all the difference.
const tight = s => hunting(s) || s.hs === 1 && (s.hs2 === 1 || napping(s));
// Can this still be found somewhere on the map?
const to = (M, s, g) => !has(s, g) && M.spots.some((q, i) => !done(s, i) && (q.gear?.includes(g) || q.prize?.who === g));
// The one time that staying small can pay: walk past a bar for a coin, fetch the big spoon, and only then eat whoever holds the bar.
const slim = (M, s) => M.toll && to(M, s, 'spoon');
// In a list of taps: a choice at a camp, and catching whoever runs, wherever he is by then.
export const PICK = i => -2 - i, CATCH = w => -20 - w;

/* While nobody follows you it does not matter where you stand, only what is gone: those states are one per map picture, and the
   biggest number wins. While he is about, every step counts, so there you and he are part of the state.
   When everybody runs, they are caught at once: it is free, and nothing is gained by waiting (but see slim). If something is still in the way they are
   simply there to be had later: he cannot get away for good, so it does not matter where he runs meanwhile.
   Everything the rules of a place look at (gear, bars paid for, coins, which side of the snow) has to be in the key.
   Of the rest, whatever could not beat the best finish so far even with everything still standing (most) is left out.
   Work can be cut into slices. */
export class Search {
  // o.limit: most states to look at · o.enough: stop at a finish this good · o.ban: spots to leave alone (to compare ways through) · o.apart: they must never meet
  // o.falls: how many times he may still get you on the way (o.hold: and how long he then stands still). Without it a way through is one on which he never does.
  // o.over: only finishes of at least so much count · o.rough: of all the ways to stand somewhere only the one with the biggest number. Finds a way sooner, but if it finds none that proves nothing
  constructor(M, s, o = {}) {
    this.M = M;
    this.o = o;
    this.layers = [];
    this.seen = new Map();
    this.count = 0;
    this.best = (o.over || 1) - 1;
    this.end = null;
    this.over = false;
    this.full = true; // looked at everything there is
    this.turn = 0;
    this.add(s, null, -1);
  }
  key(s, f = 0) {
    let k = `${s.a},${s.b},${s.keys},${s.hs}${s.hs2},${s.g}`;
    if (this.o.falls) k += `,f${f},${s.camp}`;
    if (this.M.snow || this.M.posters) k += `,${s.k}`;
    if (this.M.toll) k += `,${s.p},${s.coins}` + (slim(this.M, s) ? `,${s.n}` : '');
    if (tight(s)) return `${k},${s.at + 64 * (s.h + 1) + 4096 * s.hk + 16384 * s.hold + 65536 * s.c},${s.m},${this.o.rough ? 0 : s.n}` + (s.hs2 ? `,${s.h2},${s.m2},${s.hk2},${s.two}` : '');
    if (running(s)) k += `,${s.m},${s.m2},${s.two}` + (this.M.snow ? `,${s.h}` : '');
    return this.M.snow ? k + ',' + this.side(s) : k;
  }
  // Which part of the map you are on, now that some of the roads are shut: the lowest spot you can walk to.
  side(s) {
    let low = s.at;
    const seen = new Set([s.at]);
    for (const y of seen) { low = Math.min(low, y); for (const j of near(this.M, s, y)) if (open(this.M, s, j)) seen.add(j); }
    return low;
  }
  add(s, from, i, f = from?.f || 0) { // f: falls so far
    const M = this.M;
    if (s.pend >= 0) {
      const node = { s, from, i, f };
      M.spots[s.pend].gear.forEach((g, k) => this.add(pick(M, s, k), node, PICK(k)));
      return;
    }
    if (running(s) && !hunting(s) && !napping(s)) {
      const node = from && i === -1 ? from : { s, from, i, f };
      let got = false;
      for (const w of [0, 1]) {
        const q = him(s, w), p = q.runs && peek(M, s, q.h);
        if (p && p.after && !p.caught) { got = true; this.add(p.after, node, CATCH(w)); }
      }
      if (got && !slim(M, s)) return;
    }
    if (this.most(s) <= Math.max(this.best, M.boss)) return;
    const k = this.key(s, f), old = this.seen.get(k);
    if (old && old.s.n >= s.n) return;
    const node = { s, from, i, f };
    this.seen.set(k, node);
    (this.layers[depth(s)] ||= []).push(node);
  }
  // Work for a number of states (default: to the end). Returns true when finished.
  run(slice = Infinity) {
    const { limit = Infinity, enough = Infinity } = this.o;
    while (!this.over && slice-- > 0) {
      // From the front, so that every state is final when its turn comes; but now and then the furthest one, to have a good finish to compare with early on.
      const L = this.layers, deep = ++this.turn < 200 || this.turn % 4 === 0;
      let d = deep ? L.length - 1 : 0;
      while (d >= 0 && d < L.length && !L[d]?.length) d += deep ? -1 : 1;
      if (d < 0 || d >= L.length) { this.over = true; break; }
      const x = L[d].pop();
      if (this.most(x.s) <= Math.max(this.best, this.M.boss)) continue;
      if (this.seen.get(this.key(x.s, x.f)) !== x) continue; // a bigger one came along
      if (++this.count > limit) { this.over = true; this.full = false; break; }
      this.expand(x);
      if (this.best >= enough) { this.over = true; this.full = false; }
    }
    return this.over;
  }
  // More than anybody could make of it from here: everything still standing, in the best order, with as many doors as there are keys.
  most(s) {
    const M = this.M, S = M.spots;
    let men = (s.hs === 1 ? s.m : s.hs === 0 ? M.him.reduce((a, q) => a + q.n, 0) : 0) + (s.hs2 === 1 || s.hs2 === 3 ? s.m2 : 0), n = s.n, foe = 0, food = 0, by = 1, two = has(s, 'two'), spoon = has(s, 'spoon'), baker = has(s, 'baker'), keys = s.keys, name = 0;
    const doors = [], swords = [];
    for (let i = 0; i < S.length; i++) {
      const q = S[i];
      if (q.k === 'empty' || done(s, i)) continue;
      if (q.k === 'foe') foe += q.n;
      else if (q.k === 'food') food += q.n;
      else if (q.k === 'hat') n += q.n || 0;
      else if (q.k === 'sword') by *= q.n;
      else if (q.k === 'key') keys++;
      else if (q.k === 'camp') { food += q.gear.includes('bait') ? q.lunch : 0; two ||= q.gear.includes('two'); spoon ||= q.gear.includes('spoon'); }
      else if (q.k === 'door') { if (q.prize.k === 'food') doors.push(q.prize.n); else if (q.prize.k === 'sword') swords.push(q.prize.n); else baker ||= q.prize.who === 'baker'; }
    }
    if (M.posters) for (let d = 0, i; d < M.posters.length; d++) if ((i = wanted(M, s, d)) >= 0) name += S[i].n * (REWARD - 1);
    doors.sort((a, b) => b - a).slice(0, keys).forEach(v => { food += v; });
    swords.sort((a, b) => b - a).slice(0, keys).forEach(v => { by *= v; });
    // Two in one coat pay twice, and that counts for whatever he eats before he is caught.
    const twice = s.two || M.him.length > 1 && (s.hs === 0 || s.hs === 1 && (s.hs2 === 1 || napping(s)));
    n += twice ? men * TWICE + foe + name + food : men;
    n += (foe + name) * (spoon ? 1.15 : 1) + food * (baker ? 1.5 : 1) + S.length;
    return n * by * (two && by > 1 ? 1.5 : 1);
  }
  ring(x) {
    const M = this.M, s = x.s;
    if (s.n > this.best && !why(M, s, M.gate)) { this.best = s.n; this.end = x; }
  }
  // Every way to step on spot j: a bar can be paid, or beaten if you are big enough, and then it is not asked about.
  go(x, s, j) {
    if (j === this.M.gate) { this.ring(x); return; }
    if (this.o.ban?.includes(j) && !clear(this.M, s, j)) return;
    const o = step(this.M, s, j, asks(why(this.M, s, j)));
    if (!o || o.swal && this.o.apart) return;
    if (!o.caught) this.add(o, x, j);
    else if (x.f < (this.o.falls || 0)) this.add(fall(this.M, o, this.o.hold || CHEW), x, j, x.f + 1);
  }
  /* With nobody after you and no clock running, what only ever helps is taken at once, whatever the order: that leaves the swords, the doors and
     the bars to think about. People wait as long as the big spoon or the Bookkeeper may still turn up, food waits for the Baker, and coins wait while
     there is a shield about: whoever can pay a bar is asked to pay, not to push, and somebody paid still walks up to the bell. */
  sure(s) {
    const M = this.M;
    if (s.hs === 0 || M.snow || M.posters) return null;
    const spoon = to(M, s, 'spoon'), foe = !spoon && !(M.toll && to(M, s, 'book')), food = !to(M, s, 'baker') && !(M.toll && spoon), chest = !M.toll || !has(s, 'shield') && !to(M, s, 'shield');
    return k => k === 'key' || k === 'chest' && chest || k === 'camp' || k === 'foe' && foe || k === 'food' && food;
  }
  expand(x) {
    const M = this.M, s = x.s;
    if (tight(s)) {
      for (const j of near(M, s, s.at)) this.go(x, s, j);
      return;
    }
    // Free to roam: everything at the edge of the cleared road, in one go.
    const seen = new Set([s.at]), sure = this.sure(s);
    if (sure) for (const y of seen) for (const j of near(M, s, y)) {
      if (open(M, s, j)) seen.add(j);
      else if (!this.o.ban?.includes(j) && sure(M.spots[j].k) && !why(M, s, j)) { this.go(x, { ...s, at: y }, j); return; }
    }
    seen.clear();
    seen.add(s.at);
    for (const y of seen) for (const j of near(M, s, y)) {
      if (open(M, s, j)) { seen.add(j); continue; }
      this.go(x, y === s.at ? s : { ...s, at: y }, j);
    }
  }
  // The taps that lead to the best finish, bell included.
  route() {
    const o = [];
    if (!this.end) return o;
    for (let x = this.end; x.from; x = x.from) if (x.i !== -1) o.push(x.i);
    return [...o.reverse(), this.M.gate];
  }
}
/* How close can you still get, from a place where nobody can win? Everything that is left is looked at, and the nearest miss is kept, with both numbers
   from the same moment: against him while he is about (as: 'him'), and otherwise against the boss with everyone left alive (as: 'boss').
   as: 'road' is somebody big enough whom nothing lets through to the bell. */
export class Miss extends Search {
  constructor(M, s, o = { limit: 6000 }) { super(M, s, o); }
  most() { return Infinity; }
  ring() { }
  add(s, from, i, f) {
    if (hunting(s)) {
      const m = Math.max(...[0, 1].map(w => him(s, w)).filter(q => q.on && !q.runs).map(q => q.m));
      if (!this.near || s.n - m > this.near.n - this.near.m) this.near = { as: 'him', n: s.n, m };
    } else {
      const m = bossNow(this.M, s);
      if (!this.last || s.n - m > this.last.n - this.last.m) this.last = { as: s.n > m ? 'road' : 'boss', n: s.n, m };
    }
    super.add(s, from, i, f);
  }
  get found() { return this.last || this.near; }
}
export function solve(M, s = fresh(M), o = {}) {
  const q = new Search(M, s, o);
  q.run();
  return { n: q.best, route: q.route(), states: q.count, full: q.full };
}
// Play a list of taps by the real rules. each(peek, state before) sees every tap, and stops it by saying true. Returns the last state, or null if one does not work.
export function walk(M, route, each = () => { }, s = fresh(M)) {
  for (const i of route) {
    const w = CATCH(0) - i;
    if (i <= PICK(0) && w !== 0 && w !== 1) {
      if (s.pend < 0) return null;
      s = pick(M, s, PICK(0) - i);
      continue;
    }
    if (i < 0 && !him(s, w).on) continue; // ran into him on the way already
    const p = peek(M, s, i < 0 ? him(s, w).h : i);
    if (!p.after || p.caught) return null;
    const was = s;
    s = p.after;
    if (each(p, was)) return s;
  }
  return s;
}
export const replay = (M, route, s) => walk(M, route, undefined, s);
// The same answer by brute force: every step there is, with nothing left out and nothing thought away. Slow, and only here to check the search above.
// falls: how many times he may get you on the way. bound: what nobody can beat, to leave out what is lost anyway.
export function brute(M, s = fresh(M), limit = 2e6, { falls = 0, hold = CHEW, bound = null, over = 1 } = {}) {
  const seen = new Set(), line = [s], key = s => [s.f || 0, s.n, s.at, s.a, s.b, s.keys, s.coins, s.g, s.p, s.camp, s.pend, s.hs, s.h, s.m, s.hk, s.hs2, s.h2, s.m2, s.hk2, s.hold, s.c, s.k, s.two].join();
  let best = 0;
  seen.add(key(s));
  while (line.length) {
    const x = line.pop(), on = x.pend >= 0 ? M.spots[x.pend].gear.map((g, i) => pick(M, x, i)) : near(M, x, x.at).map(j => step(M, x, j, asks(why(M, x, j))));
    for (let o of on) {
      if (!o) continue;
      if (x.f) o.f = x.f;
      if (o.caught) {
        if ((x.f || 0) >= falls) continue;
        o = fall(M, o, hold);
        o.f = (x.f || 0) + 1;
      }
      if (bound && !o.won && bound(o) < over) continue;
      if (o.won) { best = Math.max(best, o.n); continue; }
      const k = key(o);
      if (seen.has(k)) continue;
      seen.add(k);
      line.push(o);
      if (seen.size > limit) return { n: best, states: seen.size, full: false };
    }
  }
  return { n: best, states: seen.size, full: true };
}
