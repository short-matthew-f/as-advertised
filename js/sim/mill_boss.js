// What each of the five does to the floor. Every trick is announced (windup), happens once in full view, and can be undone by hand.
// step(s, f, dt) is called while he is alive and in sight; true means he stands still for it.
import { makes } from './mill_data.js';
import { cellsOf } from './mill_floor.js';

const best = (s, skip = () => false) => s.floor.on().filter(p => makes(p.k) && !skip(p)).sort((a, b) => (s.st.per.get(b.id)?.rate || 0) - (s.st.per.get(a.id)?.rate || 0));
const NEAR = 5.6; // he comes well into the picture before he does anything
export const TRICKS = {
  // Mister Install: one stamp of his foot and the belt is bare. Once when he arrives, once more at half health.
  stomp(s, f, dt) {
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .55 && !f.done) { f.done = 1; s.stomp(f); }
      return true;
    }
    if ((f.did === 0 && f.y < 5.4) || (f.did === 1 && f.hp < f.max * .5 && (s.flooded || !s.first))) {
      f.did++; f.act = 1.5;
      f.done = 0; s.ev.push({ e: 'windup', f });
      return true;
    }
    return false;
  },
  // The Cooldown: ice on whatever makes the most. Three taps break it, a golden Rush melts all of it, and what is left alone creeps on.
  freeze(s, f, dt) {
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .5 && !f.done) {
        f.done = 1;
        for (const id of f.aim) { const p = s.floor.get(id); if (p?.at === 'floor') ice(s, p, 3, f); }
        f.aim = [];
      }
      return true;
    }
    if (f.y > NEAR) return false;
    f.wait = (f.wait ?? 0) - dt; if (f.wait > 0) return false;
    const L = best(s, p => p.ice > 0).slice(0, f.hp < f.max * .5 ? 2 : 1); if (!L.length) return false;
    f.did++; f.act = 1.5; f.done = 0;
    f.wait = 9.5; f.aim = L.map(p => p.id);
    s.ev.push({ e: 'windup', f, aim: L }); return true;
  },
};
export function ice(s, p, n, f) {
  p.ice = n; p.creep = 0; p.held = null;
  s.changed(); s.ev.push({ e: 'ice', p, f });
}
// Ice that nobody breaks reaches for a neighbour.
export function creep(s, dt) {
  for (const p of s.floor.on()) if (p.ice > 0 && (p.creep = (p.creep || 0) + dt) > 6) {
    p.creep = 0; const m = s.floor.map(), W = s.floor.w, near = new Set();
    for (const [a, b] of cellsOf(p)) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = p.x + a + u, y = p.y + b + v, q = x >= 0 && y >= 0 && x < W && y < s.floor.h && m[y * W + x];
      if (q && q !== p && !(q.ice > 0)) near.add(q);
    }
    const q = [...near][0]; if (q) ice(s, q, 2);
  }
}
export function thaw(s) {
  const L = s.floor.p.filter(p => p.ice > 0); if (!L.length) return 0;
  for (const p of L) { p.ice = 0; s.ev.push({ e: 'thaw', p, all: 1 }); }
  s.changed(); return L.length;
}

