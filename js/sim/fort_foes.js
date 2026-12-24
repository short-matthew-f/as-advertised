// Who comes, when, by which road, and what they do when they get there.
import { clamp } from '../core/rng.js';
import { FK, THEMES, WALLHP } from './fort_data.js';
import { bossAI } from './fort_boss.js';

const SMALL = { grunt: 1, runner: 1, thief: 1, shield: 1, bomber: 1 };
const d2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

const SNEAK = 4;

// ---------- waves ----------
// Every wave is worked out one ahead, so the sign on the road is always telling the truth.
export function planWave(s, w) {
  const d = s.d, r = s.rng, last = w === s.waves || (s.endless && w % 5 === 0);
  const open = s.twist === 'ruins' ? s.lanes.length : Math.min(s.lanes.length, 1 + Math.floor((w - 1) * .55));
  let id = 'crowd';
  if (last) id = 'boss';
  else if (w > 1) {
    const can = Object.keys(THEMES).filter(k => k !== 'boss' && k !== s.lastTheme && d >= (THEMES[k].d || 0) && (k !== 'brutes' || w > 2) && (k !== 'crowd' || w > 2) && !(s.twist === 'night' && w < 4 && (k === 'shields' || k === 'brutes')));
    // at night the heavy ones wait until there is some light
    id = can.length ? r.pick(can) : 'crowd';
  }
  s.lastTheme = id;
  const T = THEMES[id], main = last ? s.out : w === 1 ? 0 : r.i(0, open - 1), lanes = [main];
  for (let i = 0; i < open; i++) if (i !== main) lanes.push(i);
  const K = s.o.K || {}, base = ((K.n0 ?? 7) + w * (K.n ?? 5)) * (1 + d * (K.nd ?? .03)) * (s.endless ? 1 + w * .06 : 1) * (s.twist === 'clock' ? .74 : s.twist === 'flash' ? 1.14 : 1);
  const n = Math.max(4, Math.min(100, Math.round(base * T.n))), list = [];
  const mix = [['grunt', 6]]; if (w > 1) mix.push(['runner', 2]); if (d >= 1 && w > 2) mix.push(['shield', 1.4]); if (d >= 3 && w > 2) mix.push(['bomber', .8]);
  const tot = mix.reduce((a, m) => a + m[1], 0), pushes = w < 3 ? 3 : 4;
  for (let i = 0; i < n; i++) {
    let k = T.main;
    if (r.n() > T.share) { let q = r.n() * tot; for (const m of mix) if ((q -= m[1]) <= 0) { k = m[0]; break; } }
    // three pushes with a breath between them: something to chain, then a gap to scoop and spend in
    const push = Math.floor(i * pushes / n), lane = lanes.length > 1 && r.chance(.42) ? lanes[1 + r.i(0, lanes.length - 2)] : main;
    list.push({ at: 1 + push * 5.6 + r.r(0, 3), k, lane });
  }
  const big = (T.big || 0) + Math.floor((w - 1) / 2) + (w > 3 ? Math.floor(d / 6) : 0) - (d < 2 ? 1 : 0) + (id === 'brutes' ? Math.floor(w / 3) : 0);
  for (let i = 0; i < big; i++) list.push({ at: 5 + i * 2.6, k: 'brute', lane: lanes[i % lanes.length] });
  if (last) list.push({ at: 8, k: 'boss', lane: main });
  if (s.twist === 'towers' && w > 1) list.push({ at: 3, k: 'roller', lane: lanes[lanes.length > 1 ? 1 : 0] });
  if ((s.o.region ?? 0) >= 1 && s.twist !== 'towers' && s.twist !== 'clock' && (w === s.waves - 1 || (s.endless && w % 4 === 3))) list.push({ at: 4, k: 'boulder', lane: lanes[lanes.length - 1] });
  const count = id === 'brutes' ? list.filter(q => q.k === 'brute').length : list.filter(q => q.k === T.main || T.main === 'grunt').length; // the sign counts what it names
  return { w, id, main, lanes, list, n: count, last };
}
export function startWave(s) {
  const p = s.next; s.wave = p.w; s.cur = p; s.phase = 'wave'; s.waveAt = s.t;
  for (const q of p.list) s.spawnQ.push({ ...q, at: s.t + q.at });
  // The first fort's one scare: while you watch the road, a few come over the back fence and make straight for the hearth.
  if (s.d < 1 && !s.endless && !s.o.waves && s.wave === SNEAK) s.spawnQ.push({ k: 'sneak', at: s.t + 8 });
  s.next = planWave(s, s.wave + 1);
  if (s.good('bounty')) { // price tags
    const want = s.good('bounty') > 1 ? 5 : 3, q = s.rng.shuffle(s.spawnQ.filter(q => SMALL[q.k] && !q.mark)); for (const f of q.slice(0, want)) f.mark = 1;
  }
  if (s.has('runner') && !s.runner && (s.endless ? s.wave % 3 === 2 : s.runnerIn.includes(s.wave))) s.runnerAt = s.t + 7;
  if (s.good('scarecrow')) s.plant();
  s.ev.push({ e: 'wave', w: s.wave, theme: p.id });
}
export function spawn(s, q) {
  const L = s.lanes[q.lane];
  if (q.k === 'boulder') {
    const hp = 32 * s.hpk() ** .72; s.boulder = { lane: q.lane, s: L.s0, v: 0, push: [0, 1, 2].map(i => ({ hp, max: hp, i, fl: 0 })), roll: 0, back: 0 };
    s.ev.push({ e: 'boulder' }); return null;
  }
  if (q.k === 'sneak') { // they wait until you are out by the road, but not for ever
    if (Math.hypot(s.h.x, s.h.y) < 7.5 && s.foes.length > 2 && s.t < s.waveAt + 19) s.spawnQ.push({ k: 'sneak', at: s.t + .3 }); else sneak(s);
    return null;
  }
  const f = FK[q.k], hp = f.hp * s.hpk() * (q.k === 'boss' ? .8 + s.d * .055 + Math.max(0, 1 - s.d / 2) * ((s.o.K || {}).b ?? 1.25) : 1), solo = q.k === 'boss' || q.k === 'roller', p = s.at(L, L.s0);
  const o = { k: q.k, lane: q.lane, s: q.s ?? L.s0 + s.rng.r(0, .6), off: solo ? 0 : s.rng.r(-.95, .95), x: p.x, y: p.y, hp, max: hp, r: f.r, fl: 0, slow: 0, at: 0, st: 'road', ph: s.rng.r(0, 9), face: 0, kb: 0, stun: 0, burn: 0, mark: q.mark || 0 };
  if (q.k === 'roller') { o.inside = 9; o.out = 0; }
  if (q.k === 'boss') { o.boss = s.bossId(); o.next = 5; o.stage = 0; s.ev.push({ e: 'boss', id: o.boss }); }
  s.foes.push(o); return o;
}

function sneak(s) {
  const a = s.lanes[s.out].a + Math.PI, r = 12.8;
  ['brute', 'grunt', 'grunt', 'grunt', 'grunt'].forEach((k, i) => {
    const f = spawn(s, { k, lane: s.out, s: s.lanes[s.out].total - 6 }), b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .075;
    f.sneak = f.did = 1; f.st = 'free'; f.x = Math.cos(b) * (r + (i > 2 ? 1.2 : 0)); f.y = Math.sin(b) * (r + (i > 2 ? 1.2 : 0));
  });
  s.ev.push({ e: 'sneak' });
}

// ---------- damage ----------
export function hit(s, f, dmg, o = {}) {
  if (f.dead) return;
  if (f.k === 'shield' && !o.splash) dmg *= .55;
  if (f.k === 'boss' && f.guard > 0) dmg *= .35; // guards first
  f.hp -= dmg; if (!o.quiet) f.fl = 1;
  if (f.k === 'brute' && !f.did && !o.crush) f.hp = Math.max(f.hp, f.max * FLOOR);
  if (o.fire) ignite(s, f, o.fire);
  if (f.hp <= 0) kill(s, f);
}
export function ignite(s, f, dps) { if (f.k === 'roller' && !f.burn) s.ev.push({ e: 'ignite', x: f.x, y: f.y }); f.burn = 3; f.bd = Math.max(f.bd || 0, dps); }
function kill(s, f) {
  f.dead = 1; s.pops++; const K = FK[f.k], h = s.h;
  const near = h.dead <= 0 && d2(f.x, f.y, h.x, h.y) < 90;
  if (near) s.chain(f);
  let c = K.coin + (f.loot || 0) + (f.mark ? 9 : 0); if (f.k === 'boss') c = s.endless ? 30 : 12; else if (near) c *= s.mult();
  s.drop(f.x, f.y, c); s.charge(K.horn + (f.mark && s.pairs.hunter ? 6 : 0));
  s.ev.push({ e: 'pop', x: f.x, y: f.y, k: f.k, mark: f.mark, m: near ? s.mult() : 1 });
  if (f.k === 'bomber') s.boom(f.x, f.y, 2.3, 18 * s.bite());
  if (f.burn > 0 && s.pairs.wildfire) for (const g of s.foes) if (!g.dead && g !== f && d2(g.x, g.y, f.x, f.y) < 6) ignite(s, g, f.bd);
  if (f.k === 'boss') { s.popups.length = 0; s.rope = null; for (const p of s.plots) p.ice = 0; }
}

// ---------- the one thing a big one does ----------
// He jumps at you, and where the red circle is he comes down hard. Step out of it.
// With a gate between you, nobody in reach or another one already in the air, he stamps where he stands.
// Until he has done it he stays on his feet, however hard you hit him.
const AIR = .62, FLOOR = .2;
const sameSide = (h, f) => { const a = Math.hypot(h.x, h.y), b = Math.hypot(f.x, f.y); return (a > 8.9 && b > 8.9) || (a < 7.7 && b < 7.7); };
const atGate = (s, f) => { const w = s.wallOf(f.lane), L = s.lanes[f.lane]; return f.st === 'road' && w?.lv && w.hp > 0 && f.s > L.gs - f.r - .75 && f.s < L.gs + .4 ? w : null; };
const crewBy = (s, f, r) => s.crew.some(c => d2(c.x, c.y, f.x, f.y) < (f.r + r) ** 2);
function wind(s, f, x, y, r, T, wall) {
  f.leap = { by: f, x0: f.x, y0: f.y, x, y, t: 0, T, r, wall }; s.lobs.push(f.leap); s.ev.push({ e: 'wind', x, y, k: f.k, jump: Math.hypot(x - f.x, y - f.y) > .5 });
}
function bigOne(s, f) { // true while he is busy with it
  const J = f.leap, h = s.h;
  if (J) {
    const u = clamp((J.t - J.T + AIR) / AIR, 0, 1), far = Math.hypot(J.x - J.x0, J.y - J.y0);
    f.x = J.x0 + (J.x - J.x0) * u; f.y = J.y0 + (J.y - J.y0) * u;
    f.z = Math.sin(u * Math.PI) * (.7 + far * .3); if (far > .5) f.face = Math.atan2(J.y - J.y0, J.x - J.x0);
    return true;
  }
  if (f.did) return false;
  const q = d2(h.x, h.y, f.x, f.y), low = f.hp <= f.max * FLOOR * 1.01;
  if (h.dead <= 0 && q < 42 && q > 3 && (f.hp < f.max || q < 20) && s.t > s.leapAt && s.seen(f) && sameSide(h, f)) {
    s.leapAt = s.t + 1.6; wind(s, f, h.x, h.y, 1.9, 1.15); f.st = 'free';
    return true;
  }
  const w = atGate(s, f); if (!w && !low && !(f.hp < f.max && crewBy(s, f, .75))) return false;
  wind(s, f, f.x, f.y, 1.9, 1.05, w);
  return true;
}
// The boss does the same on the spot, again and again, to whoever crowds him.
function stamp(s, f, dt) {
  if (f.leap) { const u = clamp((f.leap.t - f.leap.T + AIR) / AIR, 0, 1); f.z = Math.sin(u * Math.PI) * 1.1; return true; }
  f.stamp = (f.stamp ?? 1.2) - dt; if (f.stamp > 0) return false;
  const h = s.h; if (!(h.dead <= 0 && d2(h.x, h.y, f.x, f.y) < 12) && !crewBy(s, f, .75)) return false;
  f.stamp = 5; wind(s, f, f.x, f.y, 3.3, 1.15); return true;
}
// Hits about as hard as the seconds he spent on it would have, so it changes how a fight looks and not who wins it.
export function slam(s, l) {
  const f = l.by, K = FK[f.k], h = s.h, boss = f.k === 'boss', in2 = (q, r = l.r) => d2(q.x, q.y, l.x, l.y) < r * r, near = s.crew.filter(c => in2(c));
  f.leap = null; f.z = 0; f.did = 1; if (!boss) f.stun = Math.max(f.stun, .5);
  const hero = h.dead <= 0 && h.inv <= 0 && in2(h); if (hero) s.hurtHero(K.dps * (boss ? .5 : .7) * (1 + s.d * .05));
  for (const c of near) {
    s.hurtCrew(c, K.dps * l.T * (1 + s.d * .03) / near.length);
    if (boss) { const q = Math.hypot(c.x - f.x, c.y - f.y) || 1; c.vx = (c.x - f.x) / q * 5; c.vy = (c.y - f.y) / q * 5; c.thrown = .9; } // out of his way: he walks on while they get up
  }
  if (l.wall?.lv) s.hurtWall(l.wall, K.dps * l.T * (1 + s.d * .035));
  for (const c of s.coins) if (c.z <= .05 && in2(c, l.r + 1.2)) c.vz = 4.5; // loose change hops
  s.ev.push({ e: 'slam', x: l.x, y: l.y, r: l.r, big: boss ? 1 : 0, hero });
}
const calmed = f => { f.leap.dead = 1; f.leap = null; f.z = 0; f.did = 1; if (f.st === 'road') return; f.st = 'free'; }; // the horn talks him out of it

// ---------- behaviour ----------
export function foeAI(s, dt) {
  // in endless they hit harder and harder, or a good gate would hold for ever
  const h = s.h, fury = s.endless ? 1 + s.wave / 6 : 1, wallHurt = (1 + s.d * .035) * fury;
  for (const f of s.foes) {
    if (f.dead) continue;
    const K = FK[f.k], L = s.lanes[f.lane]; f.fl = Math.max(0, f.fl - dt * 7); f.mv = 0; f.at -= dt; f.tr = Math.max(0, (f.tr || 0) - dt);
    if (f.burn > 0) { f.burn -= dt; hit(s, f, f.bd * dt, { quiet: 1, splash: 1 }); if (f.dead) continue; if (f.burn <= 0) f.bd = 0; }
    if (f.slow > 0) f.slow -= dt;
    let sp = K.sp * (f.slow > 0 ? .5 : 1) * (s.endless ? 1 + Math.min(.35, s.wave * .008) : 1);
    if (s.good('tar') && f.k !== 'boss' && f.st === 'road' && f.s > L.gs - 8 && f.s < L.gs - .6) {
      sp *= s.good('tar') > 1 ? .5 : .66; f.tar = .2;
      if (s.pairs.flambe && f.k !== 'roller') ignite(s, f, h.dmg * .4);
    } else f.tar = 0;
    if (f.k === 'roller') { roller(s, f, L, sp, dt); continue; }
    if (f.leap && (f.kb > 0 || f.stun > 0)) calmed(f);
    if (f.kb > 0 && f.st !== 'road') { // thrown off the road: straight back from you
      f.kb -= dt; const q = Math.hypot(f.x - h.x, f.y - h.y) || 1; f.x += (f.x - h.x) / q * 9 * dt; f.y += (f.y - h.y) / q * 9 * dt; if (f.st === 'hero') f.st = 'free'; continue;
    }
    if (f.kb > 0) { f.kb -= dt; f.s = Math.max(0, f.s - 9 * dt); const p = s.at(L, f.s, f.off); f.x = p.x; f.y = p.y; f.st = 'road'; continue; }
    if (f.stun > 0) { f.stun -= dt; continue; }
    if (f.k === 'boss' && s.d < 2 && f.s < L.gs - 3) sp *= 1.7; // the first one walks in briskly, so that he gets as far as the gate
    if (f.k === 'boss' && !f.leap && bossAI(s, f, L, sp, dt)) { if (s.over) return; continue; }
    if (f.k === 'boss' ? stamp(s, f, dt) : f.k === 'brute' && bigOne(s, f)) continue;
    if (f.k === 'thief' && thief(s, f, L, sp, dt)) continue;
    const hq = d2(h.x, h.y, f.x, f.y), aggro = h.dead > 0 ? 0 : f.st === 'hero' ? 12 : f.st === 'guard' ? 40 : 5.5;
    if (hq < (f.r + .7) ** 2 && SMALL[f.k] && s.good('sprint') && h.mv > .8 && !f.tr && h.dead <= 0) {
      f.tr = .9; f.kb = .2; hit(s, f, h.dmg * (s.good('sprint') > 1 ? 2 : 1.1), { splash: 1 }); s.ev.push({ e: 'bump', x: f.x, y: f.y }); continue;
    }
    const D = s.decoy;
    if (D && D.lane === f.lane && f.k !== 'thief' && f.k !== 'boss' && d2(D.x, D.y, f.x, f.y) < 36) {
      if (d2(D.x, D.y, f.x, f.y) > (f.r + .6) ** 2) go(f, D.x, D.y, sp, dt);
      else if (f.k === 'bomber') { f.hp = 0; kill(s, f); s.hurtDecoy(20); }
      else {
        f.face = Math.atan2(D.y - f.y, D.x - f.x); s.hurtDecoy(K.dps * dt * wallHurt);
        if (s.pairs.cactus) hit(s, f, 7 * s.bite() * dt, { quiet: 1, splash: 1 });
      }
      f.st = 'free'; continue;
    }
    let foe = null; for (const c of s.crew) if (d2(c.x, c.y, f.x, f.y) < (f.r + .75) ** 2) { foe = c; break; }
    if (foe && f.k !== 'bomber') { f.face = Math.atan2(foe.y - f.y, foe.x - f.x); s.hurtCrew(foe, K.dps * dt * (1 + s.d * .03) * fury); continue; }
    if (hq < aggro && f.k !== 'bomber' && f.k !== 'thief') {
      f.st = 'hero';
      if (hq > (f.r + .55) ** 2) go(f, h.x, h.y, sp * 1.08, dt);
      else if (!f.tr) s.hurtHero(K.dps * dt * 1.6 * (1 + s.d * .05) * Math.sqrt(fury));
      continue;
    }
    if (f.st === 'guard') continue;
    if (f.sneak) { // over the back fence and straight at the hearth
      if (Math.hypot(f.x, f.y) > 1.5 + f.r) { f.st = 'free'; go(f, 0, 0, (f.k === 'brute' ? 2.4 : 3.2) * (f.slow > 0 ? .5 : 1), dt); continue; }
      f.face = Math.atan2(-f.y, -f.x); f.at2 = (f.at2 || 0) + dt; if (f.at2 > 1) { f.at2 = 0; s.hurtHearth(K.dps * (s.hearth.hp > s.hearth.max * .4 ? .55 : .15)); } if (s.over) return; continue; // a scare, not a trap: they lose heart before you lose the hearth
    }
    if (f.st !== 'road' && !rejoin(s, f, L, sp, dt)) continue;
    const wall = s.wallOf(f.lane);
    if (wall?.lv && wall.hp > 0 && f.s > L.gs - f.r - .75 && f.s < L.gs + .4) {
      f.face = L.a + Math.PI;
      if (f.k === 'bomber') {
        f.dead = 1; s.hurtWall(wall, FK.bomber.boom * (1 + s.d * .08) * (wall.fork === 'stone' ? .35 : 1)); s.boom(f.x, f.y, 2.2, 12 * s.bite());
      } else {
        s.hurtWall(wall, K.dps * dt * wallHurt); let b = 0;
        if (wall.fork === 'spikes') { b += 9; f.slow = .3; }
        if (s.good('thorns')) b += s.good('thorns') * 4;
        if (b) hit(s, f, b * s.bite() * dt, { quiet: 1, splash: 1 });
      }
      continue;
    }
    if (f.s >= L.total - .7 - f.r) {
      if (f.k === 'bomber') { f.dead = 1; s.boom(f.x, f.y, 2.2, 5); s.hurtHearth(8); } else {
        f.face = L.a + Math.PI; f.at2 = (f.at2 || 0) + dt; if (s.good('thorns')) hit(s, f, s.good('thorns') * 4 * s.bite() * dt, { quiet: 1, splash: 1 });
        if (f.at2 > 1) { f.at2 = 0; s.hurtHearth(K.dps * (s.d < 1 ? .55 : .8) * (1 + s.d * .03) * fury); }
      }
      if (s.over) return; continue;
    }
    walk(s, f, L, sp, dt);
  }
  // keep the crowd from overlapping: a cheap sideways push between random neighbours
  const n = s.foes.length;
  for (let i = 0; i < n; i++) {
    const a = s.foes[i], b = s.foes[(i * 7 + (s.t * 60 | 0)) % n]; if (a === b || a.lane !== b.lane || a.k === 'roller' || b.k === 'roller') continue;
    if (d2(a.x, a.y, b.x, b.y) < .5) { a.off = clamp(a.off + (a.off > b.off ? 1 : -1) * dt * 2, -1.3, 1.3); if (a.s > b.s) b.s = Math.max(0, b.s - dt * 1.5); }
  }
}
export function walk(s, f, L, sp, dt) { f.s += sp * dt; f.mv = 1; f.ph += sp * dt * 1.5; const p = s.at(L, f.s, f.off); f.x = p.x; f.y = p.y; f.face = p.a; }
export function go(f, x, y, sp, dt) {
  const dx = x - f.x, dy = y - f.y, q = Math.hypot(dx, dy) || 1; f.x += dx / q * sp * dt;
  f.y += dy / q * sp * dt; f.face = Math.atan2(dy, dx);
  f.mv = 1; f.ph += sp * dt * 1.5;
}
export function rejoin(s, f, L, sp, dt) { // find the nearest bit of road again; true once back on it
  let bs = f.s, bd = 1e9;
  for (let q = Math.max(0, f.s - 5); q < Math.min(L.total, f.s + 7); q += 1) {
    const p = s.at(L, q, f.off), v = d2(p.x, p.y, f.x, f.y);
    if (v < bd) { bd = v; bs = q; }
  }
  if (bd > .5) { const p = s.at(L, bs, f.off); go(f, p.x, p.y, sp, dt); return false; }
  f.s = bs; f.st = 'road'; return true;
}
function thief(s, f, L, sp, dt) {
  let c = null, bd = 90; if (!(f.loot >= 5)) for (const o of s.coins) { const q = d2(o.x, o.y, f.x, f.y); if (o.z <= .05 && q < bd) { bd = q; c = o; } }
  if (c) { go(f, c.x, c.y, sp, dt); if (bd < .5) { c.got = 1; f.loot = (f.loot || 0) + c.v; } f.st = 'free'; return true; }
  if (f.loot >= 5) {
    const p = s.at(L, L.s0); go(f, p.x, p.y, sp, dt);
    if (Math.hypot(p.x - f.x, p.y - f.y) < 1) { f.dead = 1; s.ev.push({ e: 'stolen', n: f.loot }); }
    return true;
  }
  return false;
}
// A siege tower: slow and tough on the road, and a stair over your gate once it gets there.
function roller(s, f, L, sp, dt) {
  if (f.s < L.gs - 1.35) { walk(s, f, L, sp, dt); return; }
  if (!f.dock) { f.dock = 1; s.ev.push({ e: 'dock', x: f.x, y: f.y }); }
  f.out -= dt; if (f.out > 0) return; f.out = .95;
  if (f.inside-- <= 0) { f.dead = 1; s.ev.push({ e: 'emptied', x: f.x, y: f.y }); return; }
  const g = spawn(s, { k: s.rng.chance(.3) ? 'runner' : 'grunt', lane: f.lane, s: L.gs + .9 }), p = s.at(L, g.s, g.off); g.x = p.x; g.y = p.y;
  s.ev.push({ e: 'over', x: g.x, y: g.y });
}

// ---------- the boulder ----------
export function hitBoulder(s, d) {
  const b = s.boulder; if (!b || b.back) return; const p = b.push.find(p => p.hp > 0); if (!p) return; p.hp -= d; p.fl = 1;
  if (p.hp <= 0) {
    s.pops++; const q = s.at(s.lanes[b.lane], Math.max(0, b.s - 1.3));
    s.drop(q.x, q.y, 6); s.charge(3);
    s.ev.push({ e: 'pop', x: q.x, y: q.y, k: 'brute', m: 1 });
  }
  if (b.push.every(p => p.hp <= 0)) { b.back = 1; b.v = 0; s.ev.push({ e: 'rollback' }); }
}
export function rock(s, dt) {
  const b = s.boulder; if (!b) return; const L = s.lanes[b.lane]; for (const p of b.push) p.fl = Math.max(0, p.fl - dt * 6);
  if (!b.back) {
    const v = .75 + b.push.filter(p => p.hp > 0).length * .17; b.s += v * dt; b.roll += v * dt; const wall = s.wallOf(b.lane);
    if (wall?.lv && b.s > L.gs - 1.4 && b.s < L.gs + .5) {
      if (wall.fork === 'stone') {
        s.boulder = null; s.drop(wall.x, wall.y, 12);
        s.ev.push({ e: 'smash', x: wall.x, y: wall.y });
        s.hurtWall(wall, WALLHP[3]);
        return;
      }
      wall.lv = 0; wall.hp = 0; wall.paid = 0; wall.fork = null; s.ev.push({ e: 'broke', p: wall, big: 1 });
    }
    if (b.s > L.total - 2) { s.boulder = null; s.ev.push({ e: 'rockhit' }); s.hurtHearth(s.hearth.max * .3); return; }
  } else {
    b.v += 7 * dt; b.s -= b.v * dt; b.roll -= b.v * dt; const q = s.at(L, Math.max(0, b.s));
    for (const f of s.foes) if (!f.dead && d2(f.x, f.y, q.x, q.y) < 4) hit(s, f, f.k === 'boss' ? f.max * 1.2 * dt : 1e5, { splash: 1, crush: 1 });
    if (b.s < L.s0 - 3) { s.boulder = null; return; }
  }
  const q = s.at(L, clamp(b.s, 0, L.total)); b.x = q.x; b.y = q.y; b.a = q.a;
}
