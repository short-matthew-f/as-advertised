// The way out: two watchtowers that work for whoever pays, a gate of theirs, then a camp in two stages:
// first the two tents people keep coming out of, then the drum house in the middle.
import { hit, spawn } from './fort_foes.js';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const CAMP_R = 7.6; // their fence
export const REACH = 21; // how far out you can walk before the last march. The view paints a line there

export function startSiege(s) {
  const L = s.lanes[s.out], c = L.pts[0], K = (s.o.K || {}).c ?? 1; s.phase = 'push'; s.pushAt = s.t;
  // Sized by what you built, but only half: a good build is still a quick siege.
  const h = s.h, mine = h.dmg * h.rate * (1 + .45 * s.good('secondbow') + .22 * s.good('ricochet') + .25 * s.good('fire')) + s.crew.length * 3.4 * s.power ** .5, u = (mine * .7 + 5 + s.d * .5) * K;
  s.camp = { x: c.x, y: c.y, hp: u * 13, max: u * 13, r: 2, fl: 0, gun: 3, sp: 3, stage: 1, n: 0, kind: 'camp', dead: 0 };
  let gs = 0; L.pts.forEach((p, k) => { if (dist(p, c) < CAMP_R) gs = L.len[k]; });
  const g = s.at(L, gs); s.tgate = { x: g.x, y: g.y, a: g.a, s: gs, hp: u * 7, max: u * 7, r: 1.2, fl: 0, kind: 'tgate' };
  s.tents = [1, -1].map(side => { const p = s.at(L, 1.6, side * 4.1); return { x: p.x, y: p.y, hp: u * 5, max: u * 5, r: 1.2, fl: 0, kind: 'tent', side }; });
  s.watch = [];
  if (s.has('watch')) [[gs + 3.6, 1], [gs + 8.6, -1]].forEach(([q, side], i) => {
    const p = s.at(L, q, side * 3.1), pad = s.at(L, q, side * 1.75), w = s.addPlot('watch', p.x, p.y, 1, s.out);
    w.px = pad.x; w.py = pad.y;
    w.gun = 1.5 + i * 1.2; w.at = 0;
    s.watch.push(w);
    for (let k = 0; k < 3 + (s.d > 6 ? 1 : 0); k++) {
      const f = spawn(s, { k: k === 1 && s.d > 1 ? 'shield' : 'grunt', lane: s.out, s: q + .6 });
      f.st = 'guard'; const z = s.at(L, q + (k - 1.2) * 1.1, side * (1.3 + (k % 2) * .6));
      f.x = z.x; f.y = z.y;
    }
  });
  else for (let k = 0; k < 4; k++) {
    const f = spawn(s, { k: 'grunt', lane: s.out, s: gs + 3 });
    f.st = 'guard'; const z = s.at(L, gs + 2.5 + (k >> 1) * 1.2, k % 2 ? .8 : -.8);
    f.x = z.x; f.y = z.y;
  }
  if (s.has('ram')) { const p = s.at(L, gs + 7.4, 2.3), w = s.addPlot('ram', p.x, p.y, 1, s.out); w.px = p.x; w.py = p.y; }
  { const p = s.at(L, gs + 4.4, -1.95), w = s.addPlot('hire', p.x, p.y, 1, s.out); w.px = p.x; w.py = p.y; }
  // whoever still owes you something comes along, and parks beside the road
  if (s.owed) { const p = s.at(L, gs + 13.5, -3); s.cartAt = { x: p.x, y: p.y }; }
  s.ev.push({ e: 'push' });
}
// What there is to knock down right now, in order.
export function targets(s) { return !s.camp || s.camp.dead ? [] : s.tgate.hp > 0 ? [s.tgate] : s.camp.stage === 1 ? s.tents.filter(t => t.hp > 0) : [s.camp]; }
export function siegeAI(s, dt) {
  const c = s.camp, h = s.h, G = s.tgate; for (const q of [c, G, ...s.tents]) q.fl = Math.max(0, q.fl - dt * 6);
  // towers still theirs: slow, marked shots at you. Right under one, it cannot aim.
  for (const w of s.watch) {
    if (w.lv) continue; w.gun -= dt; const q = Math.hypot(h.x - w.px, h.y - w.py);
    if (w.gun <= 0 && h.dead <= 0 && q < 10.5) {
      w.gun = Math.max(2, 3 - s.d * .06); if (q > 1.7) s.lob(w.x, w.y, h.x + lead(h, 'x'), h.y + lead(h, 'y'), 1.7, 1.2);
    }
  }
  c.sp -= dt; // people keep coming until nobody is left to send them
  if (c.sp <= 0 && s.foes.length < 24) {
    const tired = 1 + Math.max(0, s.t - s.pushAt - 50) / 30; // they do run out of people, so a slow siege still ends
    c.sp = Math.max(.9, 2.3 - s.d * .08) * (c.stage > 1 ? .85 : 1) * tired; c.n++;
    const up = s.tents.filter(t => t.hp > 0), t = up.length ? up[c.n % up.length] : null;
    const f = spawn(s, { k: c.n % 9 === 0 ? 'brute' : c.n % 4 === 0 ? 'runner' : c.n % 6 === 0 && s.d > 1 ? 'shield' : 'grunt', lane: s.out, s: G.hp > 0 ? G.s + .4 : 2.6 });
    if (G.hp <= 0 && t) { f.x = t.x; f.y = t.y; f.st = 'free'; }
    // someone always tries the yard while you are out, but never enough to undo the whole defence
    if (s.d >= 4 && s.lanes.length > 1 && c.n % 5 === 0) spawn(s, { k: 'runner', lane: (s.out + 1) % s.lanes.length });
    // take too long and they come for the hearth instead
    const late = s.t - s.pushAt - 75;
    if (late > 0 && c.n % 2 === 0) for (let i = 0; i <= late / 30; i++) spawn(s, { k: i % 3 === 2 ? 'brute' : 'runner', lane: (s.out + i) % s.lanes.length });
  }
  const near = dist(h, c); if (h.dead > 0 || near > (c.stage > 1 ? 15 : 12) || (G.hp > 0 && near > CAMP_R + 6)) return;
  c.gun -= dt; if (c.gun > (c.held ? 1.7 : 0)) return; c.held = 0; // nothing left to hit until the next pattern has landed: then it comes sooner
  if (c.stage === 1) {
    c.gun = Math.max(1.7, 2.6 - s.d * .06); s.lob(c.x, c.y, h.x + lead(h, 'x'), h.y + lead(h, 'y'), 1.8, Math.max(1, 1.3 - s.d * .02)); return;
  }
  // Stage two: three patterns in turn. Each has one obvious answer.
  c.gun = Math.max(2.4, 3.2 - s.d * .07); c.pat = ((c.pat ?? 0) + 1) % 3; const T = Math.max(1.15, 1.45 - s.d * .02);
  // a line first, because it is the one that makes you move. Then a scatter, then the ring
  const from = s.lobs.length; c.rounds = (c.rounds || 0) + 1;
  // a ring: stand still
  if (c.pat === 0) for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + s.t; s.lob(c.x, c.y, h.x + Math.cos(a) * 3.1, h.y + Math.sin(a) * 3.1, 1.6, T);
  }
  // a line: step aside
  if (c.pat === 1) {
    const a = Math.atan2(h.y - c.y, h.x - c.x);
    for (let i = 0; i < 4; i++) s.lob(c.x, c.y, c.x + Math.cos(a) * (3.4 + i * 2.5), c.y + Math.sin(a) * (3.4 + i * 2.5), 1.5, T + i * .1);
  }
  // a scatter: keep moving
  if (c.pat === 2) for (let i = 0; i < 3; i++) s.lob(c.x, c.y, h.x + s.rng.r(-3.4, 3.4) * (i ? 1 : 0), h.y + s.rng.r(-3.4, 3.4) * (i ? 1 : 0), 1.8, T);
  for (const l of s.lobs.slice(from)) l.pat = c.rounds;
}
const lead = (h, k) => h.mv > .3 ? (k === 'x' ? Math.cos(h.face) : Math.sin(h.face)) * 1.5 : 0;
export function hitThing(s, t, d) {
  const c = s.camp; if (t.hp <= 0 || (t === c && c.stage === 1)) return; t.hp -= d; t.fl = 1;
  if (t === c && s.t - c.at2 < 10) { // the drum gets two rounds in before it can burst
    const n = c.played || 0, floor = c.max * (n > 1 ? 0 : n ? .12 : .4); if (n < 2 && t.hp <= floor) { t.hp = floor; c.held = 1; }
  }
  if (t.hp > 0) return;
  if (t.kind === 'tgate') { s.ev.push({ e: 'tgate', x: t.x, y: t.y }); s.drop(t.x, t.y, 8); for (const p of s.plots) if (p.type === 'ram') p.lv = 1; }
  if (t.kind === 'tent') {
    s.ev.push({ e: 'tent', x: t.x, y: t.y }); s.drop(t.x, t.y, 8); if (s.tents.some(q => q.hp > 0)) return;
    c.stage = 2; c.gun = .8; c.at2 = s.t; c.sp = 1; s.ev.push({ e: 'stage2', x: c.x, y: c.y }); // the roof comes off and there is a very large drum under it
    spawn(s, { k: 'brute', lane: s.out, s: 2.6 });
  }
  if (t === c) {
    c.dead = 1; for (const f of s.foes) { f.dead = 1; s.ev.push({ e: 'pop', x: f.x, y: f.y, k: f.k, m: 1 }); }
    s.lobs.length = 0; s.over = 1; s.ev.push({ e: 'end', win: 1 });
  }
}
// Where you may walk once the gate is open: the yard, the road out, and their camp when its gate is down.
export function keepIn(s, dt = 0) {
  const h = s.h, q = Math.hypot(h.x, h.y), push = (x, y, r) => {
    const dx = h.x - x, dy = h.y - y, m = Math.hypot(dx, dy) || 1;
    if (m >= r) return;
    let ux = dx / m, uy = dy / m; // walking dead straight into something round slides you past it instead of leaving you stuck
    const into = -(h.mx * ux + h.my * uy), k = into > .3 ? (h.mx * -uy + h.my * ux < 0 ? -1 : 1) * h.sp * .7 * dt * into / r : 0;
    if (k) { const c = Math.cos(k), n = Math.sin(k), t = ux * c - uy * n; uy = ux * n + uy * c; ux = t; }
    h.x = x + ux * r; h.y = y + uy * r;
  };
  if (!s.camp) { if (q > REACH) { h.x *= REACH / q; h.y *= REACH / q; } } else {
    const c = s.camp, G = s.tgate, dc = dist(h, c); if (G.hp > 0) push(c.x, c.y, CAMP_R + 1.1);
    if (Math.hypot(h.x, h.y) > 22.6 && dc > CAMP_R - .4) { // on the neck of land between the two: stay near the road, and go in by the gap in the fence
      const L = s.lanes[s.out]; let b = null, bd = 1e9; for (const p of L.pts) { const v = (p.x - h.x) ** 2 + (p.y - h.y) ** 2; if (v < bd) { bd = v; b = p; } }
      const lim = dc < CAMP_R + 1.2 ? 1.5 : 4.4, m = Math.sqrt(bd); if (m > lim) { h.x = b.x + (h.x - b.x) * lim / m; h.y = b.y + (h.y - b.y) * lim / m; }
    }
    push(c.x, c.y, 1.9); for (const t of s.tents) if (t.hp > 0) push(t.x, t.y, 1.3);
  }
  push(0, 0, 1.5);
}
