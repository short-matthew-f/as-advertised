// What can be done with the floor as a whole, and with what there is no place for: everything up one row, a machine for scrap,
// a hook that brings nothing useless, and a floor that waits a moment before it slides.
import { places, alike, cellsOf } from './mill_floor.js';
import { MACHINES, makes, arrow } from './mill_data.js';

const QUIET = 10, PAUSE = 6; // seconds that a slide keeps away from a full floor, and from the moment when armour comes; seconds without any that make the next ones a new group

// Is there a place for it as the floor lies, or a twin that it can join there?
export function roomFor(f, p) {
  if (places(f, p).length) return true;
  return !!f.merge && f.p.some(q => q !== p && alike(p, q) && (q.at === 'tray' || f.grown(p, q).at === 'floor'));
}
// What the hook brings. If there is no room for it, something that joins what is there; if there is no such thing either, nothing.
// The machines with an arrow come in any case: the next waves are made for them.
export function useful(s, k) {
  const f = s.floor, fits = k => roomFor(f, s.probe(k)); if (arrow(k) || fits(k)) return k;
  return [...s.L.makes, ...s.L.helps].filter(q => MACHINES[q] && f.p.some(p => p.k === q)).find(fits) || null;
}
// Those in the tray for which there is a place.
export const spare = s => s.floor.inTray().filter(p => roomFor(s.floor, p));

// Everything up one row, for as long as nothing is in the way there: room at the bottom before the floor slides.
export function canRise(s) {
  const L = s.floor.on(); return !!s.L.scroll && !s.hand && !s.over && L.length > 0 && L.every(p => p.y > 0 && !(p.ice > 0));
}
export function rise(s) {
  if (!canRise(s)) return false;
  for (const p of s.floor.on()) p.y--;
  s.was = s.offs = null; s.changed(); s.ev.push({ e: 'rise' }); s.unpack(); return true;
}

// Not the only one that makes something, nor the only one that gets through armour, nor his last machine.
export function canScrap(s, p) {
  if (!p || p === s.last) return false; const like = arrow(p.k) ? q => arrow(q.k) && !MACHINES[q.k].roll : makes(p.k) ? q => makes(q.k) : null;
  return !like || (arrow(p.k) && MACHINES[p.k].roll) || s.floor.p.some(q => q !== p && like(q));
}
// It is gone, and what it was made of lies on the belt: a bigger Rush. Until Go it can be had back, just as it was.
export function scrap(s, p) {
  if (s.phase !== 'plan' || !canScrap(s, p)) return false;
  const from = s.hand === p ? s.hand.from : null; if (s.hand === p) s.hand = null; s.floor.p = s.floor.p.filter(q => q !== p); s.was = s.offs = null;
  s.binned = { p, from, belt: [...s.belt.slots] };
  const best = Math.max(1, ...s.floor.on().filter(q => q.k === 'press').map(q => s.floor.hit(q))); let n = 3 * p.c.length * p.lv;
  s.belt.slots.forEach((q, i) => { if (!q && n > 0) { n--; s.belt.slots[i] = { k: 'shot', d: best, n: 1, from: 0, fire: 0, air: 0 }; } });
  s.changed(); s.ev.push({ e: 'scrap', p }); s.unpack(); return true;
}

// How everything lies before p, still in the hand, is joined to another one: two that work well apart can be worse as one, and nobody may lose
// a good floor to that. All of it comes back, also what was moved afterwards to make room.
const PARTS = ['at', 'x', 'y', 'r', 'slot', 'lv', 'c', 'hit', 'sharp', 'jam', 'held', 'pin'], HOLDS = ['box', 'outs', 'part'];
export function picture(s, p) {
  const copy = v => (Array.isArray(v) ? [...v] : v && { ...v }), of = q => { const o = {}; for (const k of PARTS) o[k] = q[k]; for (const k of HOLDS) o[k] = copy(q[k]); return o; };
  return { L: s.floor.p.map(q => [q, q === p ? { ...of(q), ...p.from } : of(q)]), parcels: s.parcels.map(q => [q, of(q)]), belt: [...s.belt.slots] };
}
export function unscrap(s) {
  const b = s.binned; if (!b || s.phase !== 'plan' || s.hand) return false;
  if (b.join) {
    s.binned = s.was = s.offs = null; s.floor.p = b.join.L.map(([q, o]) => Object.assign(q, o)); s.parcels = b.join.parcels.map(([q, o]) => Object.assign(q, o));
    s.belt.slots = b.join.belt; s.changed(); s.ev.push({ e: 'undo', p: b.p }); return true;
  }
  const f = s.floor, p = b.p, o = b.from; s.binned = null;
  const back = o?.at === 'floor' && f.clear(f.map(), cellsOf({ ...p, r: o.r }), o.x, o.y); Object.assign(p, back ? { at: 'floor', x: o.x, y: o.y, r: o.r } : { at: 'tray', slot: -1 });
  f.p.push(p); s.belt.slots = b.belt; s.changed(); s.ev.push({ e: 'undo', p }); return true;
}

// At which second of the wave it slides next. Never within ten seconds of "Full floor!" or of the moment when armour comes: it waits. But it
// does come, because the card has said so.
export function slideAt(s) {
  const at = s.L.scroll[s.wave - 1]?.[s.slid]; if (!at) return null;
  let when = Math.max(at, s.st.full && s.fullAt != null ? s.fullAt + QUIET : 0); if (s.slideT <= 0) return when;
  for (const t of armour(s).sort((a, b) => a - b)) if (Math.abs(t - when) < QUIET) when = t + QUIET; return when;
}
// When those in armour come, group by group: the last group that came, and those that are still to come.
function armour(s) {
  const L = s.tinAt == null ? [] : [s.tinAt]; let last = s.tinWas ?? -99;
  for (const g of s.queue) if (g.k === 'tin') { if (g.at - last > PAUSE) L.push(g.at); last = g.at; } return L;
}
export function cameIn(s) { if (s.wt - (s.tinWas ?? -99) > PAUSE) s.tinAt = s.wt; s.tinWas = s.wt; }
