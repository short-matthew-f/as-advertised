// The Quest: players made of habits. They tap the same spots you do, with only so much patience for undoing.
import { Rng } from '../core/rng.js';
import { clear, peek, hunting, running } from './quest_rules.js';

export const PATIENCE = [4, 10, 24], STUBBORN = 3; // undos before they put the phone down, and extra ones for a star
// What there is to tap: every spot at the edge of the cleared road, and him when he runs.
export function options(M, s) {
  const seen = new Set([s.at]), line = [s.at], o = [];
  for (const y of line) for (const j of M.next[y]) {
    if (seen.has(j)) continue;
    seen.add(j);
    if (clear(M, s, j)) line.push(j); else o.push(j);
  }
  if (running(s)) o.push(s.h);
  return o.map(i => ({ i, p: peek(M, s, i) }));
}
const strolls = (M, s) => M.next[s.at].filter(j => clear(M, s, j)).map(i => ({ i, p: peek(M, s, i) }));
// Steps between him and you by the cleared road: how close is too close.
function gap(M, s) {
  if (s.hs !== 1) return 99;
  const d = new Map([[s.at, 0]]), line = [s.at];
  for (const y of line) for (const j of M.next[y]) if (!d.has(j) && (clear(M, s, j) || j === s.h)) { d.set(j, d.get(y) + 1); line.push(j); }
  return d.get(s.h) ?? 99;
}
/* 0 careless: goes for what is near and beatable, rings the bell as soon as it can, taps twice when warned.
   1 competent: sensible habits. Out of his way, big ones first, multiply late, clear up before ringing.
   2 sharp: takes its three best ideas, plays each on in its head by those same habits, compares roughly where they end,
     and minds the star. */
export class QuestBot {
  constructor(skill, seed = 1) {
    this.skill = Math.max(0, Math.min(2, Math.round(skill)));
    this.r = new Rng(seed * 101 + skill);
    this.left = PATIENCE[this.skill];
    this.star = STUBBORN;
    this.bad = new Map();
  }
  where(s) { return [s.a, s.b, s.at, s.h, s.m, s.n].join(); }
  // Returns { do: 'tap' | 'take' | 'undo' | 'quit', i, sure }
  act(g) {
    if (g.offer) return { do: 'take', i: this.r.i(0, g.offer.options.length - 1) };
    const M = g.M, s = g.st, no = this.bad.get(this.where(s)) || [];
    if (this.skill > 0 && g.stuck()) return this.back(g);
    if (this.skill === 2 && this.star > 0 && g.hist.length && g.plan().n < M.goal) { this.star--; return this.back(g); }
    const all = options(M, s).filter(q => !q.p.why && !no.includes(q.i)), can = all.filter(q => !q.p.caught && (q.i !== M.gate || this.ready(M, s)));
    if (this.skill === 0) return this.drift(g, all);
    if (hunting(s)) for (const q of strolls(M, s)) if (!q.p.why && !q.p.caught && !no.includes(q.i)) can.push({ ...q, stroll: 1 });
    if (!can.length) return this.back(g);
    for (const q of can) q.w = this.like(M, s, q) + this.r.r(0, this.skill > 1 ? .25 : .7);
    can.sort((a, b) => b.w - a.w);
    if (this.skill === 2) { can.length = Math.min(can.length, 3); this.dream(M, can); can.sort((a, b) => b.w - a.w); }
    return { do: 'tap', i: can[0].i };
  }
  drift(g, all) {
    const M = g.M, s = g.st, r = this.r;
    if (g.stuck() && r.chance(.5)) return this.back(g); // the game says so, and half the time that is heard
    const go = all.filter(q => (!q.p.caught || r.chance(.12)) && (q.i !== M.gate || r.chance(.75)));
    if (!go.length) {
      const w = strolls(M, s).filter(q => !q.p.why && !q.p.caught);
      if (hunting(s) && w.length && r.chance(.8)) return { do: 'tap', i: r.pick(w).i };
      return this.back(g);
    }
    if (go.some(q => q.i === s.h) && r.chance(.7)) return { do: 'tap', i: s.h };
    go.sort((a, b) => a.p.steps - b.p.steps);
    const q = go[Math.min(go.length - 1, r.i(0, 2))];
    return { do: 'tap', i: q.i, sure: q.p.caught };
  }
  // Ring once nothing else is to be had.
  ready(M, s) { return !options(M, s).some(q => q.i !== M.gate && !q.p.why && M.spots[q.i].k !== 'key' && M.spots[q.i].k !== 'chest'); }
  like(M, s, { i, p, stroll }) {
    if (i === M.gate) return 9;
    if (i === s.h) return 6;
    const q = M.spots[i], g = hunting(p.after) ? gap(M, p.after) : 9, fear = g < 3 ? (3 - g) * 1.6 : 0;
    if (stroll) return .1 + (g > gap(M, s) ? .5 : 0) - fear;
    if (p.after.hs === 1 && running(p.after)) return 3 - (q.k === 'sword' ? 1.2 : 0); // this one turns him round
    if (q.k === 'sword') return (hunting(s) ? .8 : -1.5) - fear;
    if (q.k === 'door') return (hunting(s) ? .6 : .2) - fear;
    if (q.k === 'key') return 1 - fear;
    if (q.k === 'hat') return .2;
    return .9 + p.got / s.n * .8 - p.steps * .05 - fear;
  }
  // Every way on, played to the end by habit. How that ends counts for more than what it looks like now.
  dream(M, can) {
    let top = 1;
    for (const q of can) {
      let s = q.p.after, k = 0;
      while (!s.won && k++ < 40) {
        const o = options(M, s).filter(x => !x.p.why && !x.p.caught && (x.i !== M.gate || this.ready(M, s)));
        if (hunting(s)) for (const x of strolls(M, s)) if (!x.p.why && !x.p.caught) o.push({ ...x, stroll: 1 });
        if (!o.length) break;
        let b = null;
        for (const x of o) { x.w = this.like(M, s, x); if (!b || x.w > b.w) b = x; }
        s = b.p.after;
      }
      q.end = s.won ? s.n : 0;
      top = Math.max(top, q.end);
    }
    for (const q of can) q.w += 4 * q.end / top * this.r.r(.75, 1);
  }
  // What came of a tap, and what an undo says about the tap before it: the same mistake is not made twice.
  note(at, i, r) {
    if (r.r !== 'ok' || r.caught) this.bad.set(at, [...(this.bad.get(at) || []), i]);
    else this.last = { at, i, up: this.last };
  }
  regret() {
    const l = this.last;
    if (!l) return;
    this.bad.set(l.at, [...(this.bad.get(l.at) || []), l.i]);
    this.last = l.up;
  }
  back(g) {
    if (this.left-- <= 0 || !g.hist.length) return { do: 'quit' };
    return { do: 'undo' };
  }
}
// Do what the bot says, without any picture. Returns false when it has given up.
export function playStep(g, b) {
  const a = b.act(g);
  if (a.do === 'quit') return false;
  if (a.do === 'take') g.take(a.i);
  else if (a.do === 'tap') {
    const at = b.where(g.st);
    b.note(at, a.i, g.tap(a.i, a.sure));
  } else {
    g.undo();
    b.regret();
  }
  return true;
}
