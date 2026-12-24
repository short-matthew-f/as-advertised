// The Quest: exact answers. Can this still be won, what is the most you could ring the bell with, and which way is that.
import { fresh, done, clear, value, why, step, peek, hunting, running, bossNow } from './quest_rules.js';

const bits = x => { x -= x >> 1 & 0x55555555; x = (x & 0x33333333) + (x >> 2 & 0x33333333); return (x + (x >> 4) & 0x0f0f0f0f) * 0x01010101 >> 24; };
const depth = s => bits(s.a) + bits(s.b) + (s.hs === 2 ? 1 : 0);

/* While nobody follows you it does not matter where you stand, only what is gone: those states are one per map picture, and the
   biggest number wins. While he hunts, every step counts, so there the two of you are part of the state.
   As soon as you are bigger he is caught at once: it is free, and nothing is ever gained by waiting.
   States are worked off by how much is gone, so each is final when its turn comes. Work can be cut into slices. */
export class Search {
  // o.limit: most states to look at · o.enough: stop at a finish this good · o.ban: spots to leave alone (to compare ways through)
  constructor(M, s, o = {}) {
    this.M = M;
    this.o = o;
    this.layers = [];
    this.seen = new Map();
    this.count = 0;
    this.best = 0;
    this.end = null;
    this.over = false;
    this.full = true; // looked at everything there is
    this.add(s, null, -1);
  }
  key(s) {
    const base = s.a + ',' + s.b + ',' + s.keys + ',' + s.hs;
    return hunting(s) ? base + ',' + s.at + ',' + s.h + ',' + s.hold + ',' + s.m + ',' + s.n : base;
  }
  add(s, from, i) {
    if (running(s)) { // one tap catches him
      const node = from && i < 0 ? from : { s, from, i };
      const p = peek(this.M, s, s.h);
      if (p.after) return this.add(p.after, node, s.h);
    }
    const k = this.key(s), old = this.seen.get(k);
    if (old && old.s.n >= s.n) return;
    const node = { s, from, i };
    this.seen.set(k, node);
    (this.layers[depth(s)] ||= []).push(node);
  }
  // Work for a number of states (default: to the end). Returns true when finished.
  run(slice = Infinity) {
    const { limit = Infinity, enough = Infinity } = this.o;
    while (!this.over && slice-- > 0) {
      let d = 0;
      while (d < this.layers.length && !this.layers[d]?.length) d++;
      if (d >= this.layers.length) { this.over = true; break; }
      const x = this.layers[d].pop();
      if (this.seen.get(this.key(x.s)) !== x) continue; // a bigger one came along
      if (++this.count > limit) { this.over = true; this.full = false; break; }
      this.expand(x);
      if (this.best >= enough) { this.over = true; this.full = false; }
    }
    return this.over;
  }
  ring(x) {
    const M = this.M, s = x.s;
    if (s.n > this.best && !why(M, s, M.gate)) { this.best = s.n; this.end = x; }
  }
  expand(x) {
    const M = this.M, s = x.s, ban = this.o.ban;
    if (hunting(s)) {
      for (const j of M.next[s.at]) {
        if (j === M.gate) { this.ring(x); continue; }
        if (ban?.includes(j) && !clear(M, s, j)) continue;
        const o = step(M, s, j);
        if (o && !o.caught) this.add(o, x, j);
      }
      return;
    }
    // Free to roam: everything at the edge of the cleared road, in one go.
    const seen = new Set([s.at]), line = [s.at];
    for (const y of line) for (const j of M.next[y]) {
      if (seen.has(j)) continue;
      seen.add(j);
      if (clear(M, s, j)) { line.push(j); continue; }
      if (j === M.gate) { this.ring(x); continue; }
      if (ban?.includes(j)) continue;
      const o = step(M, y === s.at ? s : { ...s, at: y }, j);
      if (o) this.add(o, x, j);
    }
  }
  // The taps that lead to the best finish, bell included.
  route() {
    const o = [];
    if (!this.end) return o;
    for (let x = this.end; x.from; x = x.from) if (x.i >= 0) o.push(x.i);
    return [...o.reverse(), this.M.gate];
  }
}
export function solve(M, s = fresh(M), o = {}) {
  const q = new Search(M, s, o);
  q.run();
  return { n: q.best, route: q.route(), states: q.count, full: q.full };
}
// Play a list of taps by the real rules. Returns the last state, or null if one of them does not work.
export function replay(M, route, s = fresh(M)) {
  for (const i of route) {
    const p = peek(M, s, i);
    if (!p.after || p.caught) return null;
    s = p.after;
  }
  return s;
}
