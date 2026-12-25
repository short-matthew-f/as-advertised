// The Quest: players made of habits. They tap the same spots you do, with only so much patience for undoing.
import { Rng } from '../core/rng.js';
import { open, tapWay, pick, near, him, hunting, running, napping, shut } from './quest_rules.js';

export const PATIENCE = [4, 10, 24], STUBBORN = 3; // undos before they put the phone down, and extra ones for a star
// What there is to tap: every spot at the edge of the cleared road, and him when he runs.
export function options(M, s) {
  const seen = new Set([s.at]), o = new Set();
  for (const y of seen) for (const j of near(M, s, y)) if (open(M, s, j)) seen.add(j); else o.add(j);
  for (const w of [0, 1]) { const q = him(s, w); if (q.runs) o.add(q.h); }
  return [...o].map(i => ({ i, p: tapWay(M, s, i) }));
}
const strolls = (M, s) => near(M, s, s.at).filter(j => open(M, s, j)).map(i => ({ i, p: tapWay(M, s, i) }));
// Steps between you and the nearest one who hunts you, by the road that is open: how close is too close.
function gap(M, s) {
  const men = [him(s, 0), him(s, 1)].filter(q => q.on && !q.runs).map(q => q.h);
  if (!men.length) return 99;
  const d = new Map([[s.at, 0]]);
  for (const [y, n] of d) for (const j of near(M, s, y)) if (!d.has(j) && (open(M, s, j) || men.includes(j))) d.set(j, n + 1);
  return Math.min(...men.map(h => d.get(h) ?? 99));
}
const isHim = (s, i) => s.hs === 1 && s.h === i || s.hs2 === 1 && s.h2 === i;
/* 0 careless: goes for what is near and beatable, rings the bell as soon as it can, taps twice when warned.
   1 competent: sensible habits. Out of his way, big ones first, multiply late, clear up before ringing.
   2 sharp: takes its three best ideas, plays each on in its head for as many taps as a head can hold, compares roughly
     where that leaves it, and minds the star. */
export const AHEAD = 7;
export class QuestBot {
  constructor(skill, seed = 1) {
    this.skill = Math.max(0, Math.min(2, Math.round(skill)));
    this.r = new Rng(seed * 101 + skill);
    this.left = PATIENCE[this.skill];
    this.star = STUBBORN;
    this.bad = new Map();
    this.paced = 0; // steps up and down in a row, without getting anything
  }
  where(s) { return [s.a, s.b, s.p, s.g, s.at, s.h, s.m, s.h2, s.m2, s.n].join(); }
  // Returns { do: 'tap' | 'take' | 'undo' | 'quit', i, sure }
  act(g) {
    if (g.offer) return { do: 'take', i: this.choose(g) };
    const M = g.M, s = g.st, no = this.bad.get(this.where(s)) || [];
    if (this.skill > 0 && g.stuck()) return this.back(g);
    if (this.skill === 2 && !g.o.endless && this.star > 0 && g.hist.length && g.plan().n < M.goal) { this.star--; return this.back(g); }
    const all = options(M, s).filter(q => !q.p.why && !no.includes(q.i)), can = all.filter(q => !q.p.caught && (q.i !== M.gate || this.ready(M, s)));
    if (this.skill === 0) return this.drift(g, all);
    if (hunting(s) || this.skill > 1 && running(s) && napping(s)) for (const q of strolls(M, s)) if (!q.p.why && !q.p.caught && !no.includes(q.i)) can.push({ ...q, stroll: 1 });
    if (!can.length) return this.back(g);
    for (const q of can) q.w = this.like(M, s, q) + this.r.r(0, this.skill > 1 ? .25 : .7) - (q.stroll ? .15 * this.paced : 0); // nobody paces up and down for ever
    can.sort((a, b) => b.w - a.w);
    if (this.skill === 2) { can.length = Math.min(can.length, 3); this.dream(M, can); can.sort((a, b) => b.w - a.w); }
    this.paced = can[0].stroll ? this.paced + 1 : 0;
    return { do: 'tap', i: can[0].i, sure: !g.warns(can[0].p) };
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
    const him = go.find(q => isHim(s, q.i));
    if (him && r.chance(.7)) return { do: 'tap', i: him.i };
    go.sort((a, b) => a.p.steps - b.p.steps);
    const q = go[Math.min(go.length - 1, r.i(0, 2))];
    return { do: 'tap', i: q.i, sure: q.p.caught || q.p.ask || q.p.round || M.spots[q.i].k === 'door' || r.chance(.5) }; // told that it is a dead end, he listens half the time
  }
  // Ring once nothing else is to be had.
  ready(M, s) { return !options(M, s).some(q => q.i !== M.gate && !q.p.why && M.spots[q.i].k !== 'key' && M.spots[q.i].k !== 'chest'); }
  like(M, s, { i, p, stroll }) {
    if (i === M.gate) return 9;
    if (isHim(s, i)) return napping(s) && this.skill > 1 ? 1.5 : 6; // the sharp one thinks about letting him run to the other: together they pay twice
    const q = M.spots[i], g = hunting(p.after) ? gap(M, p.after) : 9, fear = g < 3 ? (3 - g) * 1.6 : 0;
    if (stroll) return .1 + (g > gap(M, s) ? .5 : 0) - fear;
    if (running(p.after) && !hunting(p.after)) return 3 - (q.k === 'sword' ? 1.2 : 0); // this one turns him round
    if (p.ask) return (p.ask === 'pay' ? .5 - .12 * s.p : -.9) + (hunting(s) ? .2 : 0) - fear; // the cheap bars first, and the shield late
    if (q.k === 'camp') return .8 - fear;
    if (q.k === 'sword') return (hunting(s) ? .8 : -1.5) - fear;
    if (q.k === 'door') return (hunting(s) ? .6 : .2) - fear;
    if (q.k === 'key') return 1 - fear;
    if (q.k === 'hat') return .2;
    return .9 + p.got / s.n * .8 - p.steps * .05 - fear;
  }
  // At a camp the sharp one plays each of the three on to the end, the others take what they like the look of.
  choose(g) {
    const all = g.offer.options.map((o, i) => ({ i, p: { after: g.offer.next?.(i) }, w: this.r.r(0, 1) }));
    if (g.offer.next && g.told && (this.skill > 0 || this.r.chance(.5))) for (const q of all) if (g.fate(q.p.after) === 0) q.w -= 9; // it is written on the card
    if (this.skill > 1 && g.offer.next) this.dream(g.M, all);
    all.sort((a, b) => b.w - a.w);
    return all[0].i;
  }
  // Every way on, played ahead by habit. Where that leads counts for more than what it looks like now. A bell rung with the lot is worth most.
  dream(M, can) {
    let top = 1;
    for (const q of can) {
      let s = q.p.after, k = 0;
      if (s.pend >= 0) s = pick(M, s, 0);
      while (!s.won && k++ < AHEAD) {
        const o = options(M, s).filter(x => !x.p.why && !x.p.caught && (x.i !== M.gate || this.ready(M, s)));
        if (hunting(s)) for (const x of strolls(M, s)) if (!x.p.why && !x.p.caught) o.push({ ...x, stroll: 1 });
        if (!o.length) break;
        let b = null;
        for (const x of o) { x.w = this.like(M, s, x); if (!b || x.w > b.w) b = x; }
        s = b.p.after;
        if (s.pend >= 0) s = pick(M, s, 0);
      }
      q.end = s.won ? s.n : s.n * (hunting(s) ? .8 : 1);
      top = Math.max(top, q.end);
    }
    for (const q of can) q.w += 4 * q.end / top * this.r.r(.75, 1);
  }
  // What came of a tap, and what an undo says about the tap before it: the same mistake is not made twice.
  note(at, i, r) {
    if (r.r !== 'ok' || r.caught) this.bad.set(at, [...(this.bad.get(at) || []), i]);
    else this.last = { at, i, up: this.last };
  }
  regret(taps = 1) { // the game says at once when something is lost, so it was the last tap; but an undo takes back all of them since the last thing taken
    const l = this.last;
    if (!l) return;
    this.bad.set(l.at, [...(this.bad.get(l.at) || []), l.i]);
    while (taps-- > 0 && this.last) this.last = this.last.up;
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
    b.regret(g.undo());
  }
  return true;
}
