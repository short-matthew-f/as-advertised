// Plays the Pour the way a person would. skill 0 pours anywhere, 1 is competent, 2 is sharp. 3 is the parker: builds sensibly,
// looks once for the best place after building, puts the thumb down there and never moves it again. He has to do clearly worse than 1.
// (4 is the competent one of 0.20, who looked at the board now and then but never at the rings. People turned out to be better than that.)
// The dotted line on the screen is the same trace the bot reads, so it knows nothing a player cannot see.
import { Rng } from '../core/rng.js';
import { REACH, HALF, PIECES } from './pour_data.js';

const SLOPPY = .45; // how far off the thumb lands, at most

export function pourBot(s, skill = 1) {
  const r = s._br ||= new Rng(s.o.seed + 77); // its own dice, so watching a bot does not change the level
  if (s.offer) return s.take(pickOne(s, skill, r));
  if (s.place) { s.spot(where(s, skill, r)); return s.put(); }
  if (s.cup.lock && !(s.flood > 0)) { if (s.t > (s._tap || 0)) { s._tap = s.t + [.45, .28, .16, .28, .28][skill]; s.hold = false; } else s.hold = s.t > (s._tap || 0) - .08; return; } // tap, tap, tap
  if (skill === 3) return park(s);
  if (s.t < (s._bt || 0)) return; s._bt = s.t + [.5, .1, .13, 0, .3][skill];
  if (skill < 1) { // wanders about with the thumb down, and forgets to put it down now and then
    if (s.t > (s._w || 0)) { s._w = s.t + r.r(1.2, 3.5); s.aim(r.r(-REACH, REACH)); s._nap = r.chance(.2); }
    s.hold = !s._nap; return;
  }
  if (skill === 1) return follow(s, r);
  if (skill === 2) return keen(s);
  // goes where the line looks best right now, a little off, and changes his mind slowly.
  if (s.t > (s._w || 0) || !s._on) {
    s._w = s.t + r.r(.7, 1.3); const off = (r.n() + r.n() - 1) * .6; let b = { v: -1 };
    for (let x = -4; x <= 4; x += .5) { const v = like(s, x, 0) * r.r(.75, 1.25) - Math.abs(x - s.cup.x) * .05; if (v > b.v) b = { x, v }; }
    s._on = b.x + off;
  }
  s.aim(s._on); s.hold = Math.abs(s.cup.x - s.cup.tx) < .5;
}
// Competent: goes from ring to ring with the slider, now a little early, now a little late, never quite in the middle; and looks again
// halfway through each stop, because a gate may have run dry. The thumb stays down.
function follow(s, r) {
  const g = s.f.gates.find(q => q.heats), n = s.f.next(g), k = Math.floor(s.f.t / (g.stay + g.move)), look = wait => {
    const off = (r.n() + r.n() - 1) * SLOPPY; let b = { v: -1 };
    for (let x = -4; x <= 4; x += .5) { const v = like(s, x, wait) * r.r(.8, 1.2) - Math.abs(x - s.cup.x) * .05; if (v > b.v) b = { x, v }; }
    s._on = b.x + off; s._w = s.t + r.r(1.1, 1.9);
  };
  if (s._k !== k) { s._k = k; s._late = r.r(-.35, .15); s._went = 0; } // when he sets off, measured from the moment the slider does
  if (!s._went && n.in < s._late) { s._went = 1; look(.3); } else if (s._on == null || s.t > s._w) look(0);
  s.aim(s._on); s.hold = Math.abs(s.cup.x - s.cup.tx) < .5;
}
function park(s) {
  if (s._pk !== s.picks) { s._pk = s.picks; let b = { v: -1 }; for (let x = -4; x <= 4; x += .5) { let v = 0; for (let w = 0; w < 12; w += 1.5) v += like(s, x, w); if (v > b.v) b = { x, v }; } s._at = b.x; }
  s.aim(s._at); s.hold = true;
}
// Sharp: keeps the stream on the best road while the gates move, and holds back only when it is really worth it.
function keen(s) {
  const c = s.cup, at = wait => { let b = { v: -1 }; for (let x = -4; x <= 4; x += .5) { const v = like(s, x, wait) - Math.abs(x - c.x) * .03; if (v > b.v) b = { x, v }; } return b; };
  const now = at(0), soon = at(.5), go = now.v > soon.v * .45 || s.foes.some(f => f.x < 0); s.aim((go ? now : soon).x); s.hold = go && Math.abs(c.x - c.tx) < .4;
}
// How good this place looks to somebody who has understood the level.
function like(s, x, wait) {
  const q = s.f.trace(x, { wait }), w = s.fence, L = s.f.sheet;
  if (q.stopped && L) { const p = q.stopped; s.f.sheet = null; const v = s.f.trace(x, { wait }).got; s.f.sheet = L; return v * (.35 + .4 * (1 - p.hp / p.max)); } // still paper: tear it where the hole will be worth most
  let v = q.got - q.lost * .2; const left = q.got - q.right;
  if (s.board.halves) v = left + q.right * (w.hp < w.max * .55 ? 1.5 : w.hp < w.max ? .7 : .25);
  if (s.toll) v -= (s.toll.side > 0 ? q.right : left) * 1.1;
  if (s.f.pins.length) v += q.pins * .12;
  if (q.hits.includes('rail0')) v *= 1.3; // it gets better while you stay on it
  return v;
}

// ---------- what to build and where ----------
// What the field would be worth with this piece on that spot.
function tryOut(s, id, i) { const f = s.f, q = f.sockets[i], was = [q.id, q.n]; s.set(f, i, id); const v = f.worth(9); [q.id, q.n] = was; f.build(); return v; }
function best(s, id) { let b = { i: 0, v: -1 }; for (const i of s.spots(id)) { const v = tryOut(s, id, i); if (v > b.v) b = { i, v }; } return b; }
function pickOne(s, skill, r) {
  const O = s.offer.options; if (s.o.like) { const i = O.findIndex(q => q.id === s.o.like); if (i >= 0) return i; }
  if (skill !== 2 && skill !== 1) return r.i(0, O.length - 1); // (a competent person knows roughly what is good, and likes some things for no reason)
  const e = skill > 1 ? [.8, 1.25] : [.5, 1.5]; let bi = 0, bv = -1; O.forEach((q, i) => { const k = PIECES[q.id].kind, v = (k === 'cup' ? s.value * 1.3 : k === 'planks' ? s.value * (s.fence.hp < s.fence.max * .5 ? 2 : .9) : best(s, q.id).v) * r.r(...e); if (v > bv) { bv = v; bi = i; } }); return bi;
}
function where(s, skill, r) {
  s.lift(); const P = s.place.spots; if (skill < 1) return r.pick(P); if (skill === 2) return best(s, s.place.id).i;
  const a = r.pick(P), b = r.pick(P); return tryOut(s, s.place.id, a) > tryOut(s, s.place.id, b) ? a : b; // looks at two places and takes the better
}
