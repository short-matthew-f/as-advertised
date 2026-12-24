// Somebody who has never been told how to Charge. Copied from a real first-timer's hands: short holds, half of them on the
// move, let go before the gather is full, no stepping aside. He learns only what the lesson at the button tells him:
// a second or two to read it, then he does it, clumsily, and from then on now and then by himself.
import { CELL } from './rival_field.js';
const hyp = Math.hypot;

export function noviceBot(s, deaf = false) {
  const h = s.h, B = s.bs ||= { t: 0, left: 1, act: 'wait', a: 0, read: 0, knows: 0, next: 0 };
  if (s.offer) { s.take(s.r.i(0, s.offer.options.length - 1)); return; }
  const dt = Math.max(0, s.t - B.t); B.t = s.t;
  if (h.dead > 0) { h.held = false; h.mx = h.my = 0; B.left = 0; return; }
  const foes = s.units.filter(u => u.side && !u.dead);
  // the lesson is up: read it, then do as it says
  const step = deaf ? '' : s.lesson?.() || '';
  if (step) B.read += dt; else if (B.act !== 'charge') B.read = 0;
  if (B.act !== 'charge' && (step && B.read > 1.6 || !step && B.knows && s.t > B.next && foes.reduce((n, u) => n + (hyp(u.x - h.x, u.y - h.y) < 8 && !s.stone(u) ? (u.boss ? 2 : 1) : 0), 0) > 1)) { B.act = 'charge'; B.off = s.r.r(-.4, .4); B.full = 0; }
  if (B.act === 'charge') {
    h.held = true; h.mx = h.my = 0;
    if (s.rally < 1) return;
    B.full += dt; if (B.full < .35) return; // sees that it is full
    const T = s.target?.(foes) || foes.reduce((a, b) => !a || hyp(b.x - h.x, b.y - h.y) < hyp(a.x - h.x, a.y - h.y) ? b : a, null) || s.flags[1];
    const d = hyp(T.x - h.x, T.y - h.y), a = Math.atan2(T.y - h.y, T.x - h.x) + B.off; h.mx = Math.cos(a) * .9; h.my = Math.sin(a) * .9;
    if (d > s.chargeLen && B.full < 4) return; // too far: he walks there with everybody round him
    h.held = false; B.act = 'wait'; B.left = .8; B.read = 0; B.knows++; B.next = s.t + s.r.r(5, 9); return;
  }
  B.left -= dt;
  if (B.left <= 0) { // the next thing his thumbs do
    const q = s.r.n(), full = s.gatherT * .9;
    B.act = q < .4 ? 'hold' : q < .75 ? 'drag' : q < .9 ? 'walk' : 'wait';
    B.left = B.act === 'hold' || B.act === 'drag' ? Math.min(full, s.r.r(.6, 1.2)) : s.r.r(.6, 1.2); B.up = .12;
  }
  h.held = (B.act === 'hold' || B.act === 'drag') && (B.up -= dt) <= 0;
  h.mx = h.my = 0; if (B.act !== 'drag' && B.act !== 'walk') return;
  // towards their flag when it is open, else the nearest square of theirs
  let x = s.flags[1].x, y = s.flags[1].y;
  if (s.locked) {
    const q = s.squares.filter(q => q.side).sort((a, b) => hyp(a.x * CELL - h.x, a.y * CELL - h.y) - hyp(b.x * CELL - h.x, b.y * CELL - h.y))[0];
    if (q) { x = q.x * CELL; y = q.y * CELL; }
  }
  if (!s.f.clear(h.x, h.y, x, y)) {
    const a = s.f.at(h.x, h.y), b = s.f.at(x, y), n = a && b && a !== b ? s.f.next(a, b) : null; if (n) { x = n.x * CELL; y = n.y * CELL; }
  }
  const l = hyp(x - h.x, y - h.y); if (l > .8) { h.mx = (x - h.x) / l; h.my = (y - h.y) / l; }
}
