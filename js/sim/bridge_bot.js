// Plays the bridge the way a person would. skill 0 drifts, 1 is competent, 2 is sharp.
import { EVO, UPS } from './bridge_data.js';
import { Rng, clamp } from '../core/rng.js';

const GOOD = { quick: 9, heavy: 9, split: 8, bounce: 8, burn: 8, chill: 7, ally: 7, recruiter: 7, medic: 7, greeter: 6, drum: 8, locksmith: 6 };

export function bridgeBot(s, skill = 1) {
  s._br ||= new Rng(s.o.seed + 77); // its own dice, so watching a bot does not change the level
  if (s.offer) return s.take(skill >= 2 ? 0 : Math.floor(s._br.n() * s.offer.options.length)); // the starting weapon
  if (skill >= 1) rush(s, skill);
  // Reaction time: a new decision only every so often. Time, not frames, so it does not depend on the step.
  if (s.t < (s._bt || 0)) return; s._bt = s.t + (skill >= 1 ? .17 : .42);
  s.tx = steer(s, skill);
}

// Sharp players spend Rush where it pays: on a flood that is nearly here, on a jar and a flood at once, or on a slam they cannot leave.
function rush(s, skill) {
  if (s.meter < 1 || s.rushT > 0) { s._rw = 0; return; }
  if (s.stairs) { if (s.stairs.t > -.6) s.startRush(); return; }
  // Nobody leaves a glowing button alone for long: a few seconds, then on the next wave or row of pluses that comes into view.
  if (s._rw > 4) {
    let seen = 0; for (const f of s.foes) if (!f.cage && f.y < 30) seen++;
    for (const g of s.gates) if (g.val > 1 && g.op !== '-' && g.y < 20) seen += 5;
    if (s.boss || seen > 4) return s.startRush();
  }
  // competent: soon after it is full, with something in front
  if (skill < 2) {
    s._rw = (s._rw || 0) + 1 / 60; const near = s.foes.filter(f => f.y < 16).length; if (s._rw > 2.5 && (near > 4 || s.boss)) s.startRush(); return;
  }
  s._rw = (s._rw || 0) + 1 / 60; // a full meter earns nothing, so do not sit on it
  let press = 0; for (const f of s.foes) if (!f.cage && f.y < 13) press += f.max;
  const secs = press / Math.max(1, s.dps), doomed = s.zones.some(z => !z.hit && z.t > z.T - .16 && Math.abs(s.x - z.x) < z.w / 2 + s.radius * .55);
  const jar = s.jars.some(j => j.y < 14 && Math.abs(j.x - s.x) < 2 && j.hp > s.solid * 1.2);
  let row = 0; // people in the pluses straight ahead: Rush doubles them
  for (const g of s.gates) if (g.y < 30 && g.y > 0 && g.op === '+' && g.val > 0 && Math.abs(g.x - s.x) < 2.2) row += g.val;
  const b = s.boss, finish = b && b.st === 'fight' && b.y < 18 && (b.hp < s.solid * 9 || b.inst > .7), waited = s._rw > 2 && (secs > .25 || b);
  if (doomed || finish || waited || secs > 1.1 || (jar && secs > .7) || row > s.n * .5)
    
    
    
    s.startRush();
}

function steer(s, skill) {
  const R = s.radius, lim = s.half - R * .55, sharp = skill >= 2, ok = skill >= 1, lead = s.twist === 'ice' && ok ? s.vx * (sharp ? .3 : .16) : 0, speed = s.twist === 'ice' ? 8 : 13;
  // the edge is shaking
  const toll = s.tolls.find(t => !t.used && t.y < 22), pick = toll && (toll.want ??= choose(s, toll, skill)), soon = s.edgeT > 7.7 ? 3.15 - R * .8 : 99;
  // Will what is coming be dead before it gets here? If not, everything else can wait.
  // Being sharp is choosing better, not choosing more often: a bot that thinks again twenty times a second dithers, and loses more.
  let hp = 0, eta = 9;
  for (const f of s.foes) if (!f.cage && !(f.down > 0) && f.y < 14) { hp += f.hp; eta = Math.min(eta, (f.y - R) / f.sp); }
  const press = ok ? clamp(hp / Math.max(1, s.dps * (s.rushT > 0 ? 1.4 : .7)) - Math.max(0, eta) * .3, 0, 3) : 0;
  let best = 0, bs = -1e9;
  for (let x = -4.4; x <= 4.4; x += .4) {
    if (Math.abs(x) > lim + .2) continue; let v = -Math.abs(x - s.x) * .12;
    if (toll) v += Math.abs(x - pick) < 1.2 ? 30 : 0;
    if (ok && Math.abs(x) > soon) v -= 40;
    for (const g of s.gates) if (g.y < 24 && g.y > -.5 && Math.abs(x - g.x) < g.w / 2) {
      const t = g.y / s.v; if (Math.abs(x - s.x) / speed > t) continue;
      let q = g;
      if (s.twist === 'fine' && sharp && g.pair && !g.swapped) q = s.gates.find(o => o !== g && o.pair === g.pair) || g;
      if (g.wrap && g.y > (sharp ? 15 : 10)) continue; // still wrapped
      const val = q.op === '×' ? s.n : q.op === '-' || q.val < 0 ? (q.val < 0 ? (q.grow && q.y > 8 ? s.n * .15 : q.val * 1.5) : -q.val * 1.5) : q.val;
      v += val / Math.max(3, s.n) * 40 / (1 + t * .5);
    }
    for (const j of s.jars) if (Math.abs(x - j.x) < R + .8) {
      const cheap = s.twist === 'sale' && sharp && (j.price ?? 2) > 1 && j.tm > 4 ? .5 : 1;
      v += (ok ? 11 : 5) * (j.hp < s.solid * (s.rushT > 0 ? 2 : 1) * j.tm ? 1.3 : .2) * cheap / (1 + press) * (sharp && j.y < 14 && j.tm < 5 ? 1.5 : 1);
    }
    let front = 0;
    for (const f of s.foes)
      if (f.y < 26 && !(f.down > 0) && Math.abs(f.x - x) < R + f.r + .2) front += f.cage ? 4 : (f.y < 9 ? 3 : 1) * (f.type === 'brute' ? 5 : 1);
    v += Math.min(24 + press * 10, front * (ok ? 1.1 + press * .6 : .7));
    for (const b of s.boards) if (ok && Math.abs(x - b.xx) < .7 + R * .4) v += sharp ? 17 : 9; // that tiny X
    if (s.boss && Math.abs(s.boss.x - x) < R + 1.4) v += 12;
    if (ok && !(s.rushT > .5)) v -= danger(s, x, R, sharp);
    if (v > bs) { bs = v; best = x; }
  }
  return best - lead;
}
function danger(s, x, R, sharp) {
  let v = 0;
  for (const z of s.zones) if (!z.hit && z.t > (sharp ? -.5 : 0) && !(z.track > .25)) {
    if (Math.abs(x - z.x) < z.w / 2 + R * .6) v += z.t < z.T - .8 && z.t < 0 ? 15 : 60;
  }
  for (const l of s.logs) if (l.y > 0 && l.y < (sharp ? 17 : 12)) v += Math.max(0, Math.abs(x - l.gap) + R * .75 - l.gw / 2) * 60;
  for (const w of s.walls) if (w.y > 0 && w.y < (sharp ? 17 : 11)) {
    const g = w.gaps[0], gx = clamp(g.x + (sharp ? w.sl * w.y / 8 : 0), -w.m, w.m); v += Math.max(0, Math.abs(x - gx) + R * .75 - g.w / 2) * 60;
  }
  for (const f of s.frost) if (f.t > (sharp ? .2 : .7) && Math.abs(x - f.x) < f.w / 2 + .15) v += 26;
  for (const b of s.bolts) {
    const T = b.y / -b.vy + Math.max(0, b.wait);
    if (T > 0 && T < (sharp ? .9 : .5)) { const bx = b.x + b.vx * Math.max(0, b.y / -b.vy); if (Math.abs(x - bx) < R * .62 + b.r + .15) v += 22; }
  }
  for (const b of s.boards) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(x - b.xx) > 1.2) v += 5;
  return v;
}
function choose(s, toll, skill) {
  if (skill < 1) return s.x;
  if (skill < 2) { const o = toll.opts.find(o => o.tag); return o && s._br.chance(.6) ? o.x : toll.opts[Math.floor(s._br.n() * 3)].x; }
  const own = Object.keys(EVO).some(w => s.gun.evolved && w === s.w.id); let b = null, bv = -1;
  for (const o of toll.opts) {
    const v = (o.tag ? 20 : 0) + GOOD[o.id] + (UPS[o.id].kind === 'gun' && own ? 1 : 0) + s._br.n() * 3;
    if (v > bv) { bv = v; b = o; }
  }
  return b.x;
}
