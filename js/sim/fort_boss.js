// Five bosses, five fights. bossAI returns true when the boss did something other than walk the road this frame.
import { FK, PLOTS } from './fort_data.js';
import { go, walk } from './fort_foes.js';

const WORKS = { tower: 1, mortar: 1, frost: 1, barracks: 1, mill: 1 }; // buildings that do something on their own
const worth = p => PLOTS[p.type].costs.slice(0, p.lv).reduce((a, b) => a + b, 0);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function bossAI(s, f, L, sp, dt) {
  f.age = (f.age || 0) + dt; f.next -= dt; f.throwT = (f.throwT ?? 4) - dt; f.guard = 0;
  const k = f.hp / f.max, marks = f.boss === 2 ? [.75, .5, .25] : [.66, .33];
  if (f.stage < marks.length && k < marks[f.stage]) { // he staggers, drops something, and gets worse
    f.stage++; f.stun = 1.1; f.next = Math.min(f.next, 2); s.drop(f.x, f.y, 6); s.ev.push({ e: 'stagger', x: f.x, y: f.y, stage: f.stage, id: f.boss });
    if (f.boss === 2) guards(s, f, L);
  }
  if (!s.seen(f)) return false;
  // Something heavy lands where you stand. You always get a second to leave.
  if (f.throwT <= 0 && s.d >= 1 && s.h.dead <= 0 && dist(f, s.h) < 10) { f.throwT = 4.6 - f.stage * .6; s.lob(f.x, f.y, s.h.x, s.h.y, 2, 1.15); }
  return [install, cooldown, pass, algorithm, terms][f.boss](s, f, L, sp, dt);
}

// Mister Install: a popup lands on something useful. It does nothing until the popup is shot.
function install(s, f) {
  if (f.next > 0 || s.popups.length >= 3) return false;
  f.next = 8 - f.stage * 1.6;
  const free = s.plots.filter(p => !p.popup && !p.ice), work = free.filter(p => p.lv && WORKS[p.type]);
  const p = work.length ? work.sort((a, b) => worth(b) - worth(a) || dist(a, f) - dist(b, f))[s.rng.i(0, Math.min(1, work.length - 1))] : s.rng.pick(free.filter(p => s.open(p)));
  if (p) s.popup(p);
  return false;
}
// The Cooldown: your best tower stops until you run to it.
function cooldown(s, f) {
  if (f.next > 0) return false;
  const p = s.plots.filter(p => p.lv && !p.ice && !p.popup && WORKS[p.type]).sort((a, b) => (b.type === 'tower') - (a.type === 'tower') || worth(b) - worth(a))[0];
  if (!p) { f.next = 3; return false; } // nothing worth freezing yet
  f.next = 9 - f.stage * 2; p.ice = 1; s.ev.push({ e: 'freeze', p });
  return false;
}
// The Battle Pass: while his guards stand, he hardly feels a thing.
function guards(s, f, L) {
  const n = 3 + Math.min(2, Math.floor(s.d / 4));
  for (let i = 0; i < n; i++) {
    const g = s.spawn({ k: i % 3 === 2 ? 'runner' : 'shield', lane: f.lane, s: Math.max(0, f.s + 1.2 - (i % 2) * 2.4) });
    if (g) { g.off = (i - (n - 1) / 2) * .8; g.guards = 1; const p = s.at(L, g.s, g.off); g.x = p.x; g.y = p.y; }
  }
}
function pass(s, f) { for (const g of s.foes) if (g.guards && !g.dead && dist(g, f) < 9) f.guard++; return false; }
// The Algorithm: ignores you, your gates and the road. Walks to whatever you spent most on, and takes a level off it.
function algorithm(s, f, L, sp, dt) {
  if (Math.hypot(f.x, f.y) > 15) { // he has already chosen by the time you can see him
    if (!f.tgt) { f.tgt = s.plots.filter(p => p.lv && (WORKS[p.type] || p.type === 'wall')).sort((a, b) => worth(b) - worth(a))[0]; if (f.tgt) s.ev.push({ e: 'target', p: f.tgt }); }
    return false;
  }
  const good = s.plots.filter(p => p.lv && (WORKS[p.type] || p.type === 'wall'));
  if (!f.tgt?.lv || f.done) {
    const had = f.tgt; f.done = 0; f.tgt = good.sort((a, b) => worth(b) - worth(a) || dist(a, f) - dist(b, f))[0];
    if (f.tgt || had || f.smash == null) f.smash = 0; // with nothing left to flatten he keeps count, and it is the hearth he is counting on
    if (f.tgt) s.ev.push({ e: 'target', p: f.tgt });
  }
  const q = f.tgt || { x: 0, y: 0 };
  f.st = 'free';
  if (dist(f, q) > (f.tgt ? 1.7 : 2.4)) { go(f, q.x, q.y, sp * 1.12, dt); return true; }
  f.smash += dt; f.face = Math.atan2(q.y - f.y, q.x - f.x);
  if (f.tgt) {
    if (f.smash >= 5) { f.done = 1; s.lower(f.tgt); } else f.tgt.fl = Math.max(f.tgt.fl, .5);
  } else if (f.smash > 1) { f.smash = 0; s.hurtHearth(FK.boss.dps * .7); }
  return true;
}
// Terms & Conditions: a rope from him to your gate. Run through it, or lose the gate.
function terms(s, f, L, sp, dt) {
  const R = s.rope, h = s.h;
  if (R) {
    R.t += dt; f.face = Math.atan2(R.p.y - f.y, R.p.x - f.x); R.x = f.x; R.y = f.y; R.p.fl = Math.max(R.p.fl, .4);
    const dx = R.p.x - f.x, dy = R.p.y - f.y, l2 = dx * dx + dy * dy, u = ((h.x - f.x) * dx + (h.y - f.y) * dy) / l2, off = Math.hypot(h.x - f.x - dx * u, h.y - f.y - dy * u);
    if (h.dead <= 0 && u > .1 && u < .93 && off < .7) {
      s.rope = null; f.stun = 2.2;
      f.next = 7 - f.stage; s.drop(h.x, h.y, 5);
      s.ev.push({ e: 'cut', x: h.x, y: h.y });
      return true;
    }
    if (!R.p.lv) { s.rope = null; f.next = 5; return true; }
    if (R.t >= R.T) { s.rope = null; f.next = 6; s.lower(R.p); }
    return true;
  }
  if (f.next > 0 || f.s < L.gs - 11.5 || f.st !== 'road') return false;
  const wall = s.wallOf(f.lane), p = wall?.lv ? wall : s.plots.filter(p => p.lv && WORKS[p.type] && dist(p, f) < 15 && dist(p, f) > 3.5).sort((a, b) => dist(a, f) - dist(b, f))[0];
  if (!p || dist(p, f) < 3) { f.next = 2; return false; }
  s.rope = { p, t: 0, T: 8 - f.stage, x: f.x, y: f.y }; s.ev.push({ e: 'rope', p });
  return true;
}
