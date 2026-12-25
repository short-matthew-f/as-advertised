// The Mill, where the waves are drawn (endless, and once in the daily one): waves that turn the floor round. What was best against everybody
// is worth little against them, and something else that lies there is worth a lot. One sort of turn at a time, never two such waves running,
// and it stands on the card two waves ahead. How strong they are is settled at that moment: up to half as much again as anybody else in that
// place, but never more than the best floor could deal with that can be laid with what you have then (and two more cards come before they do).
import { Rng } from '../core/rng.js';
import { MACHINES, FULL_TEMPO, arrow } from './mill_data.js';
import { searching } from './mill_floor.js';
import { against } from './mill_flow.js';
import { written, canFit } from './mill_waves.js';

// n: its name. t: four words at most, for the card and for the first of them on the field.
// ease: how many times over the best floor can deal with them.
export const TURNS = {
  wet: { n: 'Rained on', t: 'fire goes out', ease: 1.5 }, // a cloud over every head. Fire does nothing to them: crates and plain hits do
  row: { n: 'Hand in hand', t: 'a barrel rolls them over', ease: 1.5 }, // long rows of big paper people. A barrel goes from one to the next
  pop: { n: 'Balloons', t: 'one hit, one pop', ease: 1.5 }, // however hard it was. Three bullets are worth more than the crate made of them
};
const PER = 3, ACROSS = 8, MORE = 1.5; // balloons for each of them; how many hold hands; how much more than a plain wave they may be
const ease = (k, i) => Math.max(1.1, TURNS[k].ease - (i - 5) * .05); // the first ones leave room for a floor that is far from the best
const has = (s, k) => s.floor.p.some(p => p.k === k);
const can = {
  wet: s => has(s, 'kiln'), // else it would be no turn at all
  pop: s => s.floor.p.some(p => arrow(p.k)),
  row: s => has(s, 'packer') && (has(s, 'cooper') || canFit(s, 'cooper')), // if there is no Barrel maker yet, one comes down the hook in the wave before
};

// Which of the waves (counted from 0) are turned: drawn from the seed with dice of their own, so the other waves stay what they always were.
function when(s) {
  const r = new Rng((s.o.seed ?? 1) * 13 + 5), T = new Set(); if (!s.endless) return { r, T: new Set([4]) }; // the daily one: the last before the boss
  for (let b = 5; b < s.waves.length; b += 5) { T.add(b + (b > 5) + r.i(0, 1)); if (r.n() < .75) T.add(b + 4); } // one in the middle, and often he himself brings them
  return { r, T };
}
// Those who come. boss: he walks in front of them, and in the rain he gets wet as well.
function crowd(kind, w, hit) {
  const h = w.h, him = w.L.find(g => g[0] === 'boss'), two = him ? 2 : 1, L = him ? [[him[0], 1, 0, { ...him[3], ...(kind === 'wet' ? { wet: 1 } : {}) }]] : [];
  for (let i = 0; i < two; i++) {
    const at = him ? 2 + i * 40 : i * 20;
    if (kind === 'wet') L.push(['tin', 22, at, { cols: 3, gap: 2.4, wide: .92, wet: 1, a: (w.a || 0) * .3 }], ['shield', 14, at + 19, { cols: 2, gap: 2, wide: 1.4, wet: 1 }]);
    if (kind === 'pop') L.push(['paper', 60 * MORE, at, { cols: 5, gap: 1.5, wide: .95, much: 3, pop: PER, big: 1.2 }]);
    if (kind === 'row') L.push(['paper', ACROSS * 6, at, { cols: ACROSS, gap: 3.6, wide: .66, neat: 1, much: 5, row: 1, big: 1.25 }]);
  }
  return { ...w, h, L };
}
// What the best floor that can be laid with f could do to them, of what it would take.
function* best(s, f, L, r) {
  for (const p of f.p) p.ice = p.jam = 0; f.off = new Set(); f.can = s.cans(); const ask = f.ask = s.census([], L);
  const pay = f => { const st = f.stats(); return against(st.goods, ask, f.can) * (st.full ? FULL_TEMPO : 1); }; return (yield* searching(f, r, { runs: 2, steps: 130, worth: pay })).rate / s.need(L, []);
}
function scale(k, L, far) { if (k === 'pop') fewer(L, far); else for (const g of L) { g.hp *= far; if (g.a) g.a *= far; } }
// Called whenever a wave has been dealt with: settles the one after the next, if it is one of these.
// Bit by bit as well: it is through long before the cards are there.
export function* turnAhead(s) {
  if (!s.L.all) return; const i = s.wave + 1, W = (s.turns ||= when(s)), now = s.waves[i - 1];
  // Now they come. Whoever has joined or thrown away since then what would have beaten them still gets a fair fight: they may only get weaker
  // (a third to spare: the next card may be a bigger floor, and then it is not full any more)
  if (now?.turn) { const v = yield* best(s, s.floor.clone(), now, W.r); if (v < 1.35) scale(now.turn, now, v / 1.35); return; }
  if (!W.T.has(i) || !s.plain?.[i] || s.waves[i]?.turn) return;
  // In the daily one everybody gets the same: rain or balloons, and it does not matter what they have.
  const L = s.endless ? W.r.shuffle(Object.keys(TURNS)).filter(k => k !== W.last && can[k](s)) : [W.r.n() < .5 ? 'wet' : 'pop']; if (!L.length) return;
  const was = s.need(s.waves[i], []), k = W.last = L[0], q = written(s, crowd(k, s.plain[i])), f = s.floor.clone();
  if (k === 'row' && !has(s, 'cooper')) { (s.sends ||= {})[s.wave + 1] = 'cooper'; const p = s.machine('cooper'); s.ids--; p.id = -1; p.at = 'tray'; f.p.push(p); }
  const v = yield* best(s, f, q, W.r), far = Math.min(k === 'pop' ? 1 : MORE, v / ease(k, i)); scale(k, q, far);
  q.turn = k; q.best = v / far; q.share = s.need(q, []) / was; s.waves[i] = q;
}
// With balloons it is not how much each of them takes but how many there are.
function fewer(q, far) { const n = q.filter(g => g.pop).length, keep = Math.max(8, Math.round(n * far)); let i = 0; for (let j = q.length - 1; j >= 0; j--) if (q[j].pop && (i++ * (n - keep)) % n < n - keep && n > keep) q.splice(j, 1); }
