// What a card is worth in the hands of somebody: not the best floor that could be laid with it, but the best that a few moves of the thumb
// lead to. Every move here is one that the game would do itself (Floor.put), and they are kept, so that the hand can show them afterwards.
// The numbers on the cards, whether a card is a dud, and the way the hand shows all come from here.
import { CREW, TPS } from './mill_data.js';
import { ways, alike, places } from './mill_floor.js';
import { turnOf } from './mill_flow.js';
import { sharpen } from './mill_waves.js';

export const MOVES = 4; // drags and turns together; one more for a pair
const WIDE = [6, 4, 3, 2], LOOKS = 480, DUD = 1.03; // how many ways are followed up, how many floors are looked at, and less than this is nothing

// What would happen if p, turned to r, were let go with its corner at x, y? The same answer as Floor.plan() gives to a thumb that stays there.
export function letGo(f, p, r, x, y, m = f.map(p)) {
  p.r = r; const c = ways(p)[r], hit = f.hits(m, c, x, y); if (!hit || hit.some(q => q.ice > 0 || (f.merge && alike(p, q)))) return null;
  if (!hit.length) return { type: 'free', moves: [], x, y, r };
  const moves = f.aside(p, c, x, y, hit, m, f.tray - f.p.filter(q => q.at === 'tray' && q !== p).length);
  return moves && !f.stops(p, moves) ? { type: 'swap', moves, x, y, r } : null;
}
// Let go on top of its twin, turned as it is: that is how two become one.
const joined = (f, p, q) => ({ type: 'merge', into: q, moves: [], x: q.x, y: q.y, r: p.r, lay: f.grown(p, q) });
// So many taps until p lies turned to r.
export const taps = (p, r) => { const n = ways(p).length; return (r - p.r % n + n) % n; };
// How the floor lies, for telling whether somebody is still on the way that was found.
export const lies = f => f.p.filter(p => p.at === 'floor').map(p => [p.k, p.lv, p.x, p.y, p.r].join()).sort().join(' ');

// o: a card, or { do: { any: 1 } } for the best that can be done with what is there. A generator, because it takes a few milliseconds and is done bit by bit: every yield says how many floors were looked at.
// Returns { was, v, sorts: [{ k, turn, from, to }], way: [{ k, lv, r, x, y, from, lies }], joins, dud }. sorts is empty where there are no lines.
export function* reach(s, o) {
  if (o.do.power) { const n = s.need(s.next || [], []); return { was: n, v: n, need: [n, n / o.do.power], sorts: [], way: [], looks: 0, laid: s.laid }; } // the same hits are worth more: they need less
  const d = o.do, lines = s.L.lines, ask = lines ? s.census([], s.next || []) : null, start = s.floor.clone(), can = { ...s.cans() }, drum = s.beat(), beat = d.crew === 'drummer' ? drum + .15 : drum;
  if (ask) start.ask = ask; start.can = { ...can };
  const pay = (f, st = f.stats(), t = ask, c = f.can, b = beat) => s.worth(f, st, t, c) * b, was = pay(start, undefined, undefined, undefined, drum);
  const each = (f, c, b, st = f.stats()) => ask.map(t => pay(f, st, [t], c, b)), from = ask && each(start, can, drum), low = ask && Math.min(...from);
  // Good for the wave as a whole, but the number at the top, which is the weakest sort, must not fall: nobody would call that better.
  const value = f => { const st = f.stats(), v = pay(f, st); if (!ask) return v; const l = Math.min(...each(f, f.can, beat, st)); return l < low ? v * l / low : v; };
  if (d.crew && CREW[d.crew].wants) can[CREW[d.crew].wants] += 2 * TPS / CREW[d.crew].every * (d.n || 1); start.can = can;
  if (d.sharp) sharpen(start, d.sharp);
  const mine = new Set(); for (let i = 0; i < (d.machine ? d.n || 1 : 0); i++) { const p = s.probe(d.machine); p.id = -1 - i; start.p.push(p); mine.add(p.id); }
  const most = o.moves || MOVES + (d.n > 1 && d.machine ? 1 : 0); start.tray = Math.max(start.tray, start.inTray().length);
  let best = { f: start, way: [], cost: 0, v: value(start), loose: mine }, beam = d.machine || d.any ? [best] : [], looks = 0, told = 0;
  for (let depth = 0; beam.length && depth < most; depth++) {
    const next = [];
    for (const n of beam) {
      // first what lies about because of this card; when all of that has a place, one of the others may go somewhere better
      const loose = n.f.p.filter(p => p.at === 'tray' && n.loose.has(p.id)), todo = loose.length ? loose : d.any ? n.f.p : depth ? n.f.on() : [];
      for (const p of todo) {
        const T = ways(p), home = p.at === 'floor', from = { at: p.at, x: p.x, y: p.y, r: p.r };
        // one drop: on a floor of its own, so that the next one starts from this one again
        const drop = (cost, x, y, r, twin) => {
          if (looks > LOOKS) return; const f = n.f.clone(), q = f.get(p.id); q.from = from; const g = twin ? joined(f, q, f.get(twin)) : letGo(f, q, r, x, y); if (!g) return; const push = g.moves.length > 0; if (push && ++cost > most) return; // a place that is taken is hard to see as a place: only if it is well worth it
          const pushed = g.moves.filter(v => v.at === 'tray').map(v => v.p.id), o = f.put(q, g), loose = new Set([...n.loose, ...pushed, ...(o.at === 'tray' ? [o.id] : [])]);
          next.push({ f, cost, loose, joins: n.joins || !!twin, v: value(f), way: [...n.way, { k: p.k, lv: p.lv, from, x, y, r, join: twin ? 1 : 0, push, taps: twin ? 0 : taps(p, r), f }] }); looks++;
        };
        if (n.f.merge && n.cost < most) for (const q of n.f.on()) if (q !== p && !(q.ice > 0) && alike(p, q)) drop(n.cost + 1, q.x, q.y, p.r, q.id);
        for (let r = 0; r < T.length; r++) {
          const cost = n.cost + 1 + (r !== p.r ? 1 : 0); if (cost > most || (home && r !== p.r)) continue;
          for (let y = 0; y + T[r].h <= n.f.h; y++) { for (let x = 0; x + T[r].w <= n.f.w; x++) if (!home || x !== p.x || y !== p.y) drop(cost, x, y, r); yield 1 + looks - told; told = looks; }
        }
      }
    }
    next.sort((a, b) => b.v - a.v || a.cost - b.cost); beam = [];
    // two that are worth exactly the same are nearly always the same floor, reached another way
    for (const n of next) { if (beam.length >= WIDE[Math.min(depth, WIDE.length - 1)]) break; const o = beam.at(-1); if (!o || Math.abs(o.v - n.v) > 1e-6 || o.loose.size !== n.loose.size) beam.push(n); }
    for (const n of beam) if (n.v > best.v * 1.02 + .01) best = n;
  }
  const to = ask && each(best.f, can, beat), sorts = ask ? ask.map((t, i) => ({ k: t.k, n: t.n, turn: t.wet ? 'wet' : t.pop ? 'pop' : t.row ? 'row' : '', from: from[i], to: to[i] })) : [];
  return { was, v: best.v, sorts, way: best.way.map(({ f, ...w }) => ({ ...w, lies: lies(f) })), acts: best.way.reduce((a, w) => a + 1 + w.taps, 0), joins: !!best.joins, dud: !d.grow && best.v < was * DUD + .05, looks, laid: s.laid };
}
// All at once, for the rules and the benches.
export function reached(s, o) { const g = reach(s, o); let q; do q = g.next(); while (!q.done); return q.value; }

// Everybody whom this floor still has to deal with: the rest of this wave, or the whole of the next one.
const coming = s => (s.phase === 'wave' ? s.left || [] : s.census([], s.next || []));
// Does a drop make the floor clearly weaker where it is weakest? was, st: what it does before and after. Then: against whom, and the two numbers.
export function ruins(s, was, st, much = .1) {
  const ask = coming(s); if (!ask.length || !was?.goods) return null; const least = Math.min(...ask.map(t => s.does([t], was)));
  const [to, t] = ask.map(t => [s.does([t], st), t]).sort((a, b) => a[0] - b[0])[0]; return to < least * (1 - much) - .05 ? { k: t.k, turn: turnOf(t), from: s.does([t], was), to } : null;
}
// The first machine of each sort with an arrow: where it has something to do and does some good. asks: who it should be good for, one list or
// two. The hand points there, so it may cost nothing that shows: not where the floor is weakest, and the number at the top only a little.
export function lesson(s, p, asks) {
  const g = s.floor.clone(), c = g.get(p.id), at = c.at; c.at = 'tray'; const bare = g.stats(), base = asks.map(a => s.does(a, bare)), top = s.worst && coming(s).find(t => t.k === s.worst.k), high = top && s.does([top], bare); c.at = at;
  // the bottom row is no place while it is about to slide away, and before a wave with a slide only if there is no other
  const slip = s.phase === 'wave' ? s.slideT < 12 : false, soon = s.phase !== 'wave' && s.L.scroll?.[s.wave]; let best = null, some = false;
  for (const q of places(g, c)) {
    Object.assign(c, { at: 'floor', ...q }); const low = q.y + ways(c)[q.r].h >= g.h; if (slip && low) continue; const st = g.stats(); if (!st.per.get(c.id).by) continue; some = true;
    const up = Math.max(...asks.map((a, i) => s.does(a, st) - base[i])); if (up < .1 || ruins(s, bare, st, .03) || (top && s.does([top], st) < high * .8)) continue;
    const v = up - (q.r === p.r ? 0 : .3) - Math.hypot(q.x - g.w / 2, q.y - g.h / 2) * .02 - (soon && low ? 1e3 : 0); if (!best || v > best.v) best = { v, ...q };
  }
  return { best, some };
}
