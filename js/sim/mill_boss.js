// What each of the five does to the floor. Every trick is announced (windup), happens once in full view, and can be undone by hand.
// step(s, f, dt) is called while he is alive and in sight; true means he stands still for it.
import { SHAPE, makes, arrow } from './mill_data.js';
import { cellsOf, places } from './mill_floor.js';
import { throwLid } from './mill_lids.js';

const best = (s, skip = () => false) => s.floor.on().filter(p => (makes(p.k) || arrow(p.k)) && !skip(p)).sort((a, b) => (s.st.per.get(b.id)?.rate || 0) - (s.st.per.get(a.id)?.rate || 0));
// Where a padlock hurts, but does not kill: the square that costs this floor the most against those who are there, as long as half of
// what it does is left. A line of one Press and one Packer would otherwise stop altogether.
function sore(s, not) {
  const F = s.floor, does = st => s.L.lines ? s.does(F.ask, st) : st.total, now = does(s.st); let b = null, low = null;
  for (const p of F.on()) {
    if (p.id === not && F.on().length > 1) continue; // never the same one twice running
    const [x, y] = s.rng.pick(cellsOf(p)), i = (p.y + y) * F.w + p.x + x, g = F.clone(); g.off = new Set([i]);
    const v = does(g.stats()); if (v >= now * .5 && (!b || v < b.v)) b = { v, i }; if (!low || v > low.v) low = { v, i };
  }
  return (b || low)?.i;
}
const NEAR = 5.6; // he comes well into the picture before he does anything
export const LOCK = 8, SHORT = 4.5; // seconds after which his padlock opens by itself, and where the machine on it has nowhere to go: a full floor is what the star asks for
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
  // The Battle Pass: five tiers of armour. Every tier brings one padlock on a square: what lies there stands still until it is moved,
  // and nothing can be put there. It opens by itself after a while, or at once when the tier breaks. One at a time: two of them and a
  // full tray took a floor that did 34 down to 5, and there was nothing to be done about it.
  tiers(s, f, dt) {
    const F = s.floor, tier = Math.min(5, 6 - Math.ceil(f.hp / f.max * 5));
    if (f.act > 0) {
      f.act -= dt;
      if (f.act <= .5 && !f.done) {
        f.done = 1; F.off = new Set(f.cells); s.changed(); const p = F.on().find(p => p.lock); f.last = p?.id; f.open = p && !places(F, p).length ? SHORT : LOCK; s.ev.push({ e: 'locks', f, cells: f.cells });
      }
      return true;
    }
    if (f.y > NEAR) return false;
    if (f.tier && tier > f.tier && F.off.size) {
      F.off = new Set(); f.wait = 5; f.tier = tier;
      s.changed(); s.ev.push({ e: 'tier', f, tier });
    }
    if (F.off.size && (f.open -= dt) <= 0) { F.off = new Set(); f.wait = 5; s.changed(); s.ev.push({ e: 'opened', f }); }
    f.wait = (f.wait ?? 0) - dt; if (f.wait > 0 || F.off.size) return false;
    const cell = sore(s, f.last); if (cell == null) return false;
    f.tier = tier; f.did++; f.act = 1.6;
    f.done = 0; f.cells = [cell];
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
        f.line = null; f.was = s.st.total; s.lose(p); f.mine = p;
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

