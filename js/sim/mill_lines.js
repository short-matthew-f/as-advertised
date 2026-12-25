// Lines, for real: goods that wait in machines with an arrow, get packed or lit, and move on. Same rules as mill_flow.js.
// Nothing is ever lost in here: what cannot go on is held, and whoever is lifted throws what is inside onto the belt.
import { MACHINES, TPS, arrow } from './mill_data.js';
import { halted } from './mill_floor.js';
import { takes } from './mill_flow.js';

export const PASS = .45; // seconds from the hole to the belt
const WAIT = 36; // ticks after which a crate that is not full goes out as it is
const room = a => Math.max(6, MACHINES[a.k].lv[a.lv - 1].cap);
export const inside = p => (p.box || []).reduce((n, q) => n + q.n, 0);
// No sort of goods may crowd the others off the belt: with two Bolt cutters and one Archer it filled up with bolts that nobody could take, and the gunners
// stood there empty beside a Press that had no room. So where there are two sorts, one gets this much of it at most, and of three, the second number.
const SHARE = [1, 1, .6, .45];
export function crowds(s, k) {
  if (s.night) return false; const kinds = new Set(s.st?.goods?.map(g => g.k)).size; if (kinds < 2) return false;
  let n = 0; for (const q of s.belt.slots) if (q?.k === k) n++; return n >= s.belt.n * SHARE[kinds];
}
// p hands q over: into a line or onto the belt. False: it has to keep it for now.
export function send(s, p, q) {
  const to = (p.to || []).filter(a => !q.via?.includes(a.id) && takes(a, q)); if (!to.length) return !crowds(s, q.k) && !!s.belt.put(p.out, q) && land(p, q);
  const i = p.whose = (p.whose || 0) + 1;
  for (let k = 0; k < to.length; k++) {
    const a = to[(i + k) % to.length]; a.box ||= [];
    if (halted(a) || (a.box.length && inside(a) + q.n > room(a))) continue;
    a.box.push(q); a.got = s.now; (q.via ||= []).push(a.id);
    s.ev.push({ e: 'into', p, a, q }); return true;
  }
  return false;
}
// q lies on the belt and came out of p. Through an arrow machine it takes a moment longer, so that one can see it come out at the nose.
function land(p, q) { q.sx = p.id; if (arrow(p.k)) q.air = PASS; return true; }
// One tick of one machine with an arrow.
export function work(s, a, i) {
  a.box ||= []; a.part ||= {}; a.outs ||= [];
  empty(s, a); if (a.outs.length) return;
  const M = MACHINES[a.k], L = M.lv[a.lv - 1], one = a.rate; // pieces a tick
  a.did = Math.min((a.did || 0) + one, Math.max(1, a.box[0]?.n || 0) + one);
  while (a.box.length && a.did >= a.box[0].n && !a.outs.length) {
    const q = a.box.shift(); a.did -= q.n;
    if (!M.pack) { a.outs.push(M.roll ? { ...q, d: q.d * L.k, fire: (q.fire || 0) * L.k, crate: 2, from: a.id } : { ...q, fire: (q.fire || 0) + L.burn }); empty(s, a); continue; }
    for (let j = 0; j < q.n; j++) {
      const c = a.part[q.k] ||= { n: 0, d: 0, fire: 0, w: 0, via: [] };
      c.n++; c.d += q.d; c.fire += q.fire || 0; c.w += q.w || 1; c.via = [...new Set([...c.via, ...q.via])];
      if (c.n >= L.pack) crate(a, q.k, L);
    }
    empty(s, a);
  }
  if (M.pack && !a.box.length && i - (a.got || 0) > WAIT) for (const k in a.part) crate(a, k, L); // not full, but nothing more is coming
}
function crate(a, k, L) {
  const c = a.part[k]; delete a.part[k];
  a.outs.push({ k, n: 1, d: c.d * L.k, fire: c.fire, crate: 1, w: c.w, via: c.via, from: a.id });
}
function empty(s, a) {
  while (a.outs.length) {
    const q = a.outs[0];
    if (!send(s, a, q)) { if (!a.stuck) { a.stuck = 1; s.ev.push({ e: 'block', p: a }); } return; }
    a.stuck = 0; a.outs.shift(); s.ev.push({ e: 'pass', p: a, q });
  }
}
// Lifted, stolen or taken away: everything inside goes onto the belt. What finds no place there stays inside and comes out later.
export function spill(s, p) {
  const out = q => { q.sx = p.id; return s.belt.put(p.out ?? 0, q); };
  if (p.held && out(p.held)) p.held = null;
  if (!arrow(p.k)) return; const L = [...(p.outs || []), ...Object.entries(p.part || {}).map(([k, c]) => ({ k, d: c.d / c.n, fire: c.fire / c.n, n: c.n, w: c.w / c.n, via: c.via })), ...(p.box || [])];
  p.outs = []; p.part = {}; p.box = L.filter(q => !out(q));
}
// Joined into o: what was left inside goes with it.
export function pour(p, o) {
  if (arrow(o.k)) { (o.box ||= []).push(...(p.box || [])); return; }
  if (!p.held) return; const a = o.held, b = p.held;
  o.held = a ? { ...a, n: a.n + b.n, d: (a.d * a.n + b.d * b.n) / (a.n + b.n) } : b;
}
