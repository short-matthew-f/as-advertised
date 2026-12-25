// The night shift. When the boss of the last sea is down to his last third, he breaks the wall. Everybody falls back to the factory
// door, the three best machines go up and become one big gun, and from then on the belt feeds that. The gun goes on making what the
// three made where they stood, so nobody ends up with nothing; what comes on top is up to the floor that is left, and the spare parts.
import { FIELD, makes } from './mill_data.js';
import { turns } from './mill_floor.js';
import { written } from './mill_waves.js';
import { spill } from './mill_lines.js';
import { Rng } from '../core/rng.js';

const EARLY = 13; // about the second at which he breaks the wall: whoever is still to come by then comes at night as well
const DOOR = 60, EVERY = .2; // seconds between two shots of the gun
// The three that he takes, and what the gun that they become does every second.
const three = (f, st) => f.on().filter(p => makes(p.k)).sort((a, b) => (st.per.get(b.id)?.rate || 0) - (st.per.get(a.id)?.rate || 0)).slice(0, 3);
const gun = (s, best, st) => Math.max(4, best.reduce((a, p) => a + (st.per.get(p.id)?.rate || 0), 0) * s.L.gun);
// The night, told before the last wave: what this floor (or f, the one of a drop) would still do to those who come then, and what it takes to hold the door.
// The same two numbers that stand at the top when it gets dark.
export function dusk(s, f = s.floor) {
  const st = f.stats(), best = three(f, st), rate = gun(s, best, st), g = f.clone(), his = s.next?.find(q => q.k === 'boss'); if (!his) return null; for (const p of best) g.p.splice(g.p.indexOf(g.get(p.id)), 1);
  const dark = written({ ease: s.ease, rng: new Rng(7) }, { h: s.L.waves.at(-1).h * s.L.deep, L: s.L.dark }), late = s.next.filter(q => q !== his && q.at > EARLY).map(q => ({ ...q, at: q.at - EARLY })), rest = s.does(s.census([], dark), g.stats()), hp = s.girth(his);
  return { has: rest + rate, need: s.need([...dark, ...late], [], { hp: spare(s, hp, rate + rest), y: 7.6 }) };
}
// What he has left for the night: a third or so of what he came with. If what is left of your floor does more than the level expects of it,
// it is more, but only by the square root: a better floor is through sooner.
const spare = (s, max, does) => Math.min(max, max * .3 * Math.max(1, Math.sqrt(does / s.L.dusk)));
export function nightfall(s, f) {
  // counted without what lies on them just then: a page on the best one at that moment made the gun a quarter as strong for the whole night
  const st = s.bare(), best = three(s.floor, st), rate = gun(s, best, st), lv = Math.max(1, ...best.map(p => p.lv));
  s.back(); s.night = { t: 0, rate, load: 0, wait: 1.6, parts: best };
  for (const p of best) { spill(s, p); s.floor.p.splice(s.floor.p.indexOf(p), 1); }
  f.line = null; if (f.mine) { s.give(f.mine); f.mine = null; }
  s.wall = Math.max(s.wall, DOOR); f.y = Math.max(f.y, 7.6); f.at0 = false; // the door is a fresh start for whoever needs one, and never a loss
  for (const g of s.foes) if (g !== f) { g.y = Math.min(FIELD.len, Math.max(4, g.y + 1)); g.at0 = false; }
  // and he calls everybody he still has
  for (const g of written(s, { h: s.L.waves.at(-1).h * s.L.deep, L: s.L.dark })) s.queue.push({ ...g, at: g.at + s.wt + 2 });
  s.queue.sort((a, b) => a.at - b.at);
  s.shots.length = 0; for (const g of s.foes) g.inc = 0;
  s.changed(); s.ev.push({ e: 'night', f, parts: best, rate });
  f.hp = f.from = spare(s, f.max, rate + s.st.total); // from: what one ball may take is counted from here on
  // spare parts, cut to what is open now: together they close the floor again. One more board to fill, against the clock. The two biggest make
  // something, whatever their size: a floor filled with nothing but helpers fed the gun nothing at all.
  const kinds = ['press', 'press', 'bellows', 'stamp', 'press', 'bellows', 'press'], cuts = cut(s), rank = [...cuts].sort((a, b) => b.length - a.length), hit = Math.max(1, ...best.map(p => s.floor.hit(p))) * .7;
  cuts.forEach(c => {
    const i = rank.indexOf(c), k = i < 2 ? 'press' : c.length === 1 ? 'grease' : c.length === 2 ? 'bellows' : kinds[i % kinds.length], T = turns(c), p = s.machine(k, k === 'press' ? Math.min(2, lv) : Math.min(2, k === 'grease' ? 1 : lv), T[0]);
    if (k === 'press') p.hit = hit;
    p.home = { x: Math.min(...c.map(q => q[0])), y: Math.min(...c.map(q => q[1])), r: 0 };
    p.r = s.rng.i(0, T.length - 1); s.parcels.push(p);
  });
  s.unpack();
}
// The open squares, divided into pieces of three to five.
function cut(s) {
  const free = new Set(s.floor.gaps().flat().map(q => q.join())), out = [], near = ([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(q => free.has(q.join()));
  while (free.size) {
    // begin in a corner, and always take the square with the fewest ways out, so that nothing is left over alone
    const all = [...free].map(k => k.split(',').map(Number)), least = L => L.sort((a, b) => near(a).length - near(b).length)[0];
    const p = [least(all)], size = s.rng.i(3, 5); free.delete(p[0].join());
    while (p.length < size) {
      const q = least(p.flatMap(near)); if (!q) break;
      p.push(q); free.delete(q.join());
    }
    out.push(p);
  }
  // crumbs join a neighbour if that does not get too big
  for (const c of out.filter(c => c.length < 3)) {
    const o = out.find(o => o !== c && o.length && o.length + c.length <= 6 && o.some(([x, y]) => c.some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1)));
    if (o) { o.push(...c); c.length = 0; }
  }
  return out.filter(c => c.length);
}
export function nightStep(s, dt) {
  const N = s.night, B = s.belt; N.t += dt;
  // everything that comes past under the door goes into the gun
  const i = B.index(B.H + B.W / 2);
  for (const k of [0, -1, 1]) {
    const j = (i + k + B.n) % B.n, q = B.slots[j]; if (!q || q.air > 0) continue;
    B.slots[j] = null; N.load += (q.d + (q.fire || 0)) * q.n * ({ bolt: 1.6, pie: 2.2 }[q.k] || 1);
    s.ev.push({ e: 'feed', j, q });
  }
  if (N.blast > 0 && (N.blast -= dt) <= 0) { N.load += s.st.total * 5; s.ev.push({ e: 'volley' }); } // the floor is full: everything at once
  if ((N.wait -= dt) > 0) return;
  const f = s.aim({ x: 0 }); if (!f) return;
  N.wait = EVERY; const d = (N.rate * EVERY + N.load) * s.power * (s.rushing ? 1.5 : 1);
  N.load = 0; f.inc += d;
  s.shots.push({ k: 'gun', x: 0, y: 0, x0: 0, y0: 0, f, d, t: 0, T: Math.hypot(f.x, f.y) / 24 });
  s.ev.push({ e: 'gunshot', d, f, i: s.now });
}
