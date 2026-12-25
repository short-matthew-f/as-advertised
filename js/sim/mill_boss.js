// What each of the five does to the floor. Every trick is announced (windup), happens once in full view, and can be undone by hand.
// step(s, f, dt) is called while he is alive and in sight; true means he stands still for it.
import { SHAPE, makes, arrow } from './mill_data.js';
import { cellsOf } from './mill_floor.js';
import { throwLid } from './mill_lids.js';

const best = (s, skip = () => false) => s.floor.on().filter(p => (makes(p.k) || arrow(p.k)) && !skip(p)).sort((a, b) => (s.st.per.get(b.id)?.rate || 0) - (s.st.per.get(a.id)?.rate || 0));
const NEAR = 5.6; // he comes well into the picture before he does anything
export const REEL = 6; // seconds until he has it, if nobody holds on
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
  // The Battle Pass: five tiers of armour. Every tier puts padlocks on squares: what lies on one stands still until it is moved, and
  // nothing can be put there. Break the tier and its locks are gone.
  tiers(s, f, dt) {
    const F = s.floor, tier = Math.min(5, 6 - Math.ceil(f.hp / f.max * 5));
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .5 && !f.done) {
        f.done = 1; F.off = new Set(f.cells); s.changed(); s.ev.push({ e: 'locks', f, cells: f.cells });
      }
      return true;
    }
    if (f.y > NEAR) return false;
    if (f.tier && tier > f.tier && F.off.size) {
      F.off = new Set(); f.wait = s.L.lines ? 5 : 2.2; f.tier = tier;
      s.changed(); s.ev.push({ e: 'tier', f, tier });
    }
    f.wait = (f.wait ?? 0) - dt; if (f.wait > 0 || F.off.size) return false;
    // one square under the best machine, the others under whatever else is lying about. Fewer where there are lines: one lock stops a whole line
    const n = s.L.lines ? (tier > 3 ? 2 : 1) : tier > 3 ? 4 : tier > 1 ? 3 : 2, L = best(s), cells = new Set(), m = F.map();
    const under = p => { const c = cellsOf(p), [a, b] = s.rng.pick(c); return (p.y + b) * F.w + p.x + a; };
    if (L[0]) cells.add(under(L[0])); if (L[1] && tier > 2) cells.add(under(L[1]));
    for (let i = 0; i < 60 && cells.size < n; i++) cells.add(s.rng.i(0, m.length - 1));
    f.tier = tier; f.did++;
    f.act = 1.6; f.done = 0; f.cells = [...cells];
    s.ev.push({ e: 'windup', f, cells: f.cells }); return true;
  },
  // The Algorithm: he has seen your best machine and reels it in. A thumb on it holds it back until the line snaps. If he gets it he
  // shoots with it, and drops it when he has been hurt enough.
  pull(s, f, dt) {
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .5 && !f.done) {
        f.done = 1; const p = s.floor.get(f.want);
        if (p && (p.at === 'floor' || p.at === 'hand')) { f.line = { id: p.id, t: 1.4 }; s.ev.push({ e: 'hook', f, p }); }
      }
      return true;
    }
    if (f.line) {
      const l = f.line, p = s.floor.get(l.id), held = s.hand === p || s.holding === l.id;
      if (!p || (p.at !== 'floor' && p.at !== 'hand')) { f.line = null; return false; }
      l.t += held ? -dt * 1.5 : dt; l.held = held;
      if (l.t <= 0) {
        f.line = null; f.wait = 8;
        s.hurt(f, f.max * .035); s.ev.push({ e: 'snap', f, p });
      } else if (l.t > REEL) {
        f.line = null; s.lose(p); f.mine = p;
        f.owed = f.hp - f.max * .1; f.shot = 1.2; s.ev.push({ e: 'stolen', f, p });
      }
      return false;
    }
    if (f.mine) {
      if (f.hp <= f.owed) { const p = f.mine; f.mine = null; f.wait = 7; s.ev.push({ e: 'dropped', f, p }); s.give(p); }
      else if ((f.shot -= dt) <= 0) { f.shot = 1.1; s.knock(f, 2); s.ev.push({ e: 'theirs', f }); }
      return false;
    }
    if (f.y > NEAR || s.night) return false;
    f.wait = (f.wait ?? 0) - dt; if (f.wait > 0) return false;
    const p = best(s)[0]; if (!p) return false;
    f.did++; f.act = 1.5; f.done = 0;
    f.want = p.id; s.ev.push({ e: 'windup', f, aim: [p] });
    return true;
  },
  // Terms & Conditions: page after page over your floor, more at a time the worse he does. Swiped off, they fly back at him and hurt.
  pages(s, f, dt) {
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .5 && !f.done) {
        f.done = 1; const n = s.night ? 1 : f.hp < f.max * .75 ? 3 : 2;
        for (let i = 0; i < n; i++) throwLid(s, 'page', SHAPE.box, f);
      }
      return true;
    }
    if (f.y > (s.night ? 9 : NEAR)) return false;
    f.wait = (f.wait ?? 0) - dt; if (f.wait > 0 || s.floor.lids.length > 3) return false;
    f.did++; f.act = 1.3; f.done = 0;
    f.wait = s.night ? 11 : 7.5; s.ev.push({ e: 'windup', f }); return true;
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

