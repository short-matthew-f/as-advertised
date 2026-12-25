// The Comments Section: things that lie on top of the floor. What is under one stands still, and nothing can be put there. A swipe
// sends it back to whoever wrote it. Comments come from the horde while a wave is on, pages from Terms & Conditions.
// Planning (the bots, the forecast, the last piece) looks underneath: a lid is only ever a moment.
import { SHAPE, makes } from './mill_data.js';
import { cellsOf, turns } from './mill_floor.js';

export const FALL = 1.15; // seconds in the air, with its shadow on the squares it is going to cover
export function throwLid(s, kind, c, from) {
  const F = s.floor, taken = new Set(F.lids.flatMap(q => cellsAt(F, q))), T = turns(c), spots = [], best = new Map();
  for (const p of F.on()) if (makes(p.k)) best.set(p, s.st.per.get(p.id)?.rate || 0);
  const top = Math.max(1, ...best.values()), m = F.map();
  T.forEach((t, r) => {
    for (let y = 0; y + t.h <= F.h; y++) for (let x = 0; x + t.w <= F.w; x++) {
      const at = t.map(([a, b]) => (y + b) * F.w + x + a); if (at.some(i => taken.has(i))) continue;
      // they like to lie where something is being made
      const hit = new Set(at.map(i => m[i]).filter(Boolean)); let v = s.rng.n() * .8 + hit.size * .3;
      for (const p of hit) v += (best.get(p) || 0) / top;
      spots.push({ x, y, r, v });
    }
  });
  if (!spots.length) return null;
  const b = spots.sort((a, b) => b.v - a.v)[s.rng.i(0, Math.min(2, spots.length - 1))];
  const q = { id: s.ids++, kind, c, x: b.x, y: b.y, r: b.r, t: FALL, on: false, say: s.rng.i(0, 99), from };
  F.lids.push(q); s.ev.push({ e: 'thrown', q, from }); return q;
}
export const cellsAt = (F, q) => cellsOf(q).map(([a, b]) => (q.y + b) * F.w + q.x + a);
export function lidStep(s, dt) {
  const F = s.floor, J = s.L.junk;
  for (const q of F.lids) if (!q.on && (q.t -= dt) <= 0) {
    q.on = true; F.cover(); s.changed(1);
    s.ev.push({ e: 'landed', q });
  }
  if (!J || s.phase !== 'wave' || s.night) return;
  // the horde writes: the later, the more often, never more than a few at once
  const every = J.every[Math.min(J.every.length, s.wave) - 1];
  s.postT = (s.postT ?? every * .6) - dt;
  if (s.postT > 0 || F.lids.filter(q => q.kind === 'post').length >= J.most) return;
  const by = s.foes.filter(f => f.k !== 'boss' && f.y < 9); if (!by.length) return;
  s.postT = every * s.rng.r(.8, 1.2);
  throwLid(s, 'post', s.rng.n() < (s.wave > 3 ? .45 : .15) ? SHAPE.corner : SHAPE.two, s.rng.pick(by));
}
// Off it goes, back where it came from. Comments knock down the thickest bunch, pages hit the one who wrote them.
export function toss(s, id) {
  const F = s.floor, i = F.lids.findIndex(q => q.id === id && q.on); if (i < 0) return null;
  const q = F.lids.splice(i, 1)[0]; F.cover(); s.changed(1); s.tossed = (s.tossed || 0) + 1;
  const page = q.kind === 'page' && s.boss, h = s.L.waves?.[Math.max(0, s.wave - 1)]?.h || 2; // about two small ones' worth
  s.balls.push({ junk: 1, kind: q.kind, say: q.say, x: page ? s.boss.x : s.thick(), y: .2, r: .95, pow: page ? s.boss.max * .012 : h * 2.2 * s.power, hit: new Set() });
  s.ev.push({ e: 'tossed', q }); return q;
}
