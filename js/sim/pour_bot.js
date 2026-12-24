// Plays the Pour the way a person would. skill 0 pours anywhere, 1 is competent, 2 is sharp.
// The dotted line on the screen is the same trace the bot reads, so it knows nothing a player cannot see.
import { Rng } from '../core/rng.js';
import { REACH, PIECES } from './pour_data.js';

export function pourBot(s, skill = 1) {
  const r = s._br ||= new Rng(s.o.seed + 77); // its own dice, so watching a bot does not change the level
  if (s.offer) return s.take(pickOne(s, skill, r));
  if (s.place) { s.spot(where(s, skill, r)); return s.put(); }
  if (s.t < (s._bt || 0)) return; s._bt = s.t + [.5, .3, .13][skill];
  if (skill < 1) { // wanders, and pours whenever there is something in the cup
    if (s.t > (s._w || 0)) { s._w = s.t + r.r(1.2, 3.5); s.aim(r.r(-REACH, REACH)); }
    s.hold = s.cup.n > (s.hold ? 1 : 12); return;
  }
  const sharp = skill > 1, danger = s.foes.some(f => f.x < .2) && s.stock < 30;
  if (sharp) return keen(s, danger);
  // Competent: goes where the line looks best right now, a little off, and changes his mind slowly.
  if (s.t > (s._w || 0) || !s._on) {
    s._w = s.t + r.r(.7, 1.3); s._off = (r.n() + r.n() - 1) * .6; let bv = -1;
    for (let x = -4; x <= 4; x += .5) { const q = s.f.trace(x), v = q.got * r.r(.75, 1.25) - Math.abs(x - s.cup.x) * .05; if (v > bv) { bv = v; s._on = { x, v }; } }
    s._on.x += s._off;
  }
  s.aim(s._on.x); s.hold = Math.abs(s.cup.x - s.cup.tx) < .4 && s.cup.n > (s.hold ? 1 : danger ? 4 : 16);
}
// Sharp: compares now with a moment from now, and keeps the stream on the best road while the gates move.
function keen(s, danger) {
  const c = s.cup, at = wait => { let b = { v: -1 }; for (let x = -4; x <= 4; x += .5) { const q = s.f.trace(x, { wait }), v = (q.got - q.lost * .3) * (danger ? 1 / (.6 + q.land) : 1) - Math.abs(x - c.x) * .03; if (v > b.v) b = { x, v }; } return b; };
  const now = at(.08), later = [.6, 1.5].map(at), soon = Math.max(...later.map(q => q.v)), full = c.n > c.max * .93;
  const go = danger || full || now.v >= soon * .8; s.aim((go ? now : later.sort((a, b) => b.v - a.v)[0]).x);
  s.hold = go && Math.abs(c.x - c.tx) < .35 && c.n > (s.hold ? 1 : 6);
}

// ---------- what to build and where ----------
// What the field would be worth with this piece on that spot.
function tryOut(s, id, i) {
  const f = s.f, q = f.sockets[i], was = [q.id, q.n]; s.set(f, i, id); const v = f.worth(9); [q.id, q.n] = was; f.build(); return v;
}
function best(s, id) { let b = { i: 0, v: -1 }; for (const i of s.spots(id)) { const v = tryOut(s, id, i); if (v > b.v) b = { i, v }; } return b; }
function pickOne(s, skill, r) {
  const O = s.offer.options; if (s.o.like) { const i = O.findIndex(q => q.id === s.o.like); if (i >= 0) return i; }
  if (skill < 2) return r.i(0, O.length - 1);
  let bi = 0, bv = -1; O.forEach((q, i) => { const v = (PIECES[q.id].kind === 'cup' ? s.value * 1.35 : best(s, q.id).v) * r.r(.8, 1.25); if (v > bv) { bv = v; bi = i; } }); return bi;
}
function where(s, skill, r) {
  s.lift(); const P = s.place.spots; if (skill < 1) return r.pick(P); if (skill > 1) return best(s, s.place.id).i;
  const a = r.pick(P), b = r.pick(P); return tryOut(s, s.place.id, a) > tryOut(s, s.place.id, b) ? a : b; // looks at two places and takes the better
}
