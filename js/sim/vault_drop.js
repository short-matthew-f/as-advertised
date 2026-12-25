// The drop: everything you carried out goes through a board of brass pegs into cups on a belt.
// You choose where and when. After that nobody touches it: fixed steps, plain physics, no nudging either way.
// Where: about half of a handful lands in the cup right under you, most of the rest next door.
// When: the belt moves on by one cup on a steady beat, so a sharp player pours at where the five is going to be.
import { Rng, clamp, ease } from '../core/rng.js';
const DT = 1 / 120, G = 28, e = .25; // e: how much a coin bounces. Measured: with more or less than this it runs off sideways
// The pegs on the walls are big half rounds. With small ones there was a free lane down each wall: whoever waited until the five stood there got nearly all of a handful in.
// At .9 a pour is worth the same wherever the five stands (devtools/vault_slots.mjs), so there is nothing to wait for.
export const PEG = .3, BUMPER = .9, COIN = .36, X0 = 1, X1 = 19, ROWS = 6, GAP = 1.8, ROW = 1.8, LOW = 5.4; // pegs start at LOW, GAP apart, ROW between rows
export const RAIL = LOW + ROW * (ROWS - 1) + 2.6, RIM = 2.7, CUP = 18 / 7, MOVE = .42; // RIM: height of the cup walls. MOVE: seconds one step of the belt takes
const BELTS = [ // the five has thin company, the four sits in a kinder street
  [1, 5, 0, 2, 4, 1, 0, 0],
  [0, 5, 1, 0, 1, 4, 2, 0],
  [1, 5, 1, 0, 0, 2, 4, 0]];
const STILL = [1, 3, 0, 2, 1, 5, 0]; // the first drop anybody sees stands still. The pot starts in the middle, the five does not: there is something to aim at

export class DropSim {
  // o: gold (what is in the pot), tier, seed, has(id) for the mastery extras
  constructor(o) {
    this.o = o; const has = o.has || (() => false), r = this.r = new Rng(o.seed * 7 + 3);
    this.t = 0; this.ev = []; this.x = 10; this.tx = 10;
    this.net = has('net') ? .5 : 0;
    // From here on it is a jackpot, and this many in the five are worth a shout: about one drop in ten, whatever has been unlocked.
    this.jackpot = Object.entries({ wide: .35, kind: .35, gold: .6, net: .1, handful: .85 }).reduce((a, [id, more]) => has(id) ? a + more : a, 2.9); this.lucky = has('wide') ? .75 : .6;
    this.moves = o.tier >= 1; this.dir = r.chance(.5) ? 1 : -1; this.beat = clamp(3.9 - o.tier * .06, 3.1, 3.9); this.step = this.moves ? r.i(0, 7) : 0;
    const m = [...(this.moves ? BELTS[r.i(0, BELTS.length - 1)] : STILL)], wide = has('wide') ? .7 : 0;
    if (has('kind')) { const i = m.indexOf(5); m[m[i + 1] ? i - 1 : i + 1] = 2; } // the poorest neighbour of the five
    this.cups = m.map((v, i) => ({ v, i, n: 0, x: 0, w: CUP, wide: v === 5 ? wide : 0 }));
    this.roll();
    // Pegs in staggered rows. Every other row starts on the wall itself: a gap smaller than a coin would hold one for ever.
    this.pegs = [];
    for (let k = 0; k < ROWS; k++) {
      const y = LOW + k * ROW;
      if (k % 2) for (let i = 1; i < 10; i++) this.pegs.push({ x: X0 + GAP * i, y, k, hit: -9, gilt: 0 });
      else { this.pegs.push({ x: X0, y, k, hit: -9, gilt: 0, wall: 1 }, { x: X1, y, k, hit: -9, gilt: 0, wall: 1 }); for (let i = 1; i < 9; i++) this.pegs.push({ x: X0 + GAP * (i + .5), y, k, hit: -9, gilt: 0 }); }
    }
    if (has('gold')) for (const p of r.shuffle(this.pegs.filter(p => p.k > 0 && !p.wall)).slice(0, 8)) p.gilt = 1;
    // three handfuls of the pot, and a fourth on the house
    const n = this.n = Math.max(4, Math.min(24, Math.ceil(o.gold / 3)));
    this.hands = Array.from({ length: 3 + (has('handful') ? 1 : 0) }, (_, i) => ({ n, each: o.gold / 3 / n, free: i > 2 ? 1 : 0, got: 0, left: n }));
    this.hand = 0; this.coins = []; this.landed = []; this.total = 0; this.queue = 0; this.next = 0; this.over = 0; this.hits = 0; this.rest = 0; this.ids = 0;
  }
  // Where the belt is s seconds from now: whole steps, with a short slide on each beat.
  at(s = 0) {
    if (!this.moves) return 0;
    const t = this.t + s, n = Math.floor(t / this.beat), k = t - n * this.beat;
    return this.dir * (this.step + n - 1 + ease(Math.min(1, k / MOVE)));
  }
  // Left edge of cup i on a belt that wraps round behind the posts.
  edge(i, sh) { const n = this.cups.length, p = (((i + sh) % n) + n) % n; return X0 + (this.moves ? p - 1 : p) * CUP; }
  roll() {
    const a = this.at(), v = this.moves && this.t % this.beat < MOVE ? 1 : 0;
    this.moving = v; this.vx = v ? (this.at(DT) - a) * CUP / DT : 0;
    for (const q of this.cups) { q.x = this.edge(q.i, a); q.w = CUP; }
    // a wider five leans on both its neighbours
    for (const q of this.cups) if (q.wide) { const n = this.cups.length, l = this.cups[(q.i + n - 1) % n], r = this.cups[(q.i + 1) % n]; l.w -= q.wide / 2; r.x += q.wide / 2; r.w -= q.wide / 2; q.x -= q.wide / 2; q.w += q.wide; }
  }
  get toBeat() { return this.moves ? this.beat - this.t % this.beat : 9; }
  // May another handful go? Only when most of the last one is down: you should see what it did.
  get ready() { return !this.over && this.hand < this.hands.length && !this.queue && this.coins.length <= 2; }
  aim(x) { this.tx = clamp(x, X0 + 1, X1 - 1); }
  pour() {
    if (!this.ready) return false;
    this.cur = this.hands[this.hand++]; this.queue = this.cur.n; this.next = 0; this.hits = 0;
    this.ev.push({ e: 'pour', i: this.hand - 1, free: this.cur.free }); return true;
  }
  update() { for (let i = 0; i < 2; i++) this.sub(); }
  sub() {
    const b = this.moves ? Math.floor(this.t / this.beat) : 0;
    this.t += DT; this.roll();
    if (this.moves && Math.floor(this.t / this.beat) !== b) this.ev.push({ e: 'beat' });
    if (!this.queue) this.x += clamp(this.tx - this.x, -30 * DT, 30 * DT); // the pot is quick, but it is not on your thumb. While it pours it stands still
    if (this.queue) {
      this.next -= DT;
      if (this.next <= 0) { const r = this.r; this.next = .028; this.queue--; this.coins.push({ x: this.x + r.r(-.3, .3), y: RAIL - .4, vx: r.r(-.4, .4), vy: -2, h: this.cur, v: this.cur.each, id: ++this.ids, last: null, z: r.r(-.3, .3) }); }
    }
    let gone = 0;
    for (const c of this.coins) { this.fly(c); if (c.in) gone = 1; }
    if (gone) this.coins = this.coins.filter(c => !c.in);
    if (!this.coins.length && !this.queue && this.hand >= this.hands.length && !this.over) {
      this.rest += DT;
      if (this.rest > .5) { this.over = 1; this.total = Math.round(this.total); this.ev.push({ e: 'done', total: this.total }); }
    }
  }
  fly(c) {
    c.vy = Math.max(c.vy - G * DT, -16); c.x += c.vx * DT; c.y += c.vy * DT;
    if (c.x < X0 + COIN) { c.x = X0 + COIN; c.vx = Math.abs(c.vx) * .4; }
    if (c.x > X1 - COIN) { c.x = X1 - COIN; c.vx = -Math.abs(c.vx) * .4; }
    if (c.y < LOW - 1) return this.cup(c);
    // nothing may rest up there: a coin that has stopped gets the smallest of pushes
    if (Math.abs(c.vx) + Math.abs(c.vy) < .5) { c.calm = (c.calm || 0) + DT; if (c.calm > .2) { c.vx += c.id % 2 ? 1.6 : -1.6; c.calm = 0; } } else c.calm = 0;
    for (const p of this.pegs) {
      const dx = c.x - p.x, dy = c.y - p.y, m = (p.wall ? BUMPER : PEG) + COIN; if (dy > m || dy < -m || dx > m || dx < -m) continue;
      const d2 = dx * dx + dy * dy; if (d2 >= m * m || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = c.vx * nx + c.vy * ny;
      c.x = p.x + nx * m; c.y = p.y + ny * m;
      if (vn < 0) { c.vx -= (1 + e) * vn * nx; c.vy -= (1 + e) * vn * ny; }
      if (c.last === p) continue; // one ring per peg, however long it rattles there
      c.last = p; this.hits++; p.hit = this.t;
      if (p.gilt) { const w = c.v * .5; this.total += w; c.h.got += w; }
      this.ev.push({ e: 'peg', x: p.x, y: p.y, n: this.hits, k: p.k, gilt: p.gilt });
    }
  }
  // Cup walls ride on the belt. Below the rim a coin belongs to whatever cup it is over.
  cup(c) {
    const m = COIN + .1;
    for (const q of this.cups) {
      const dx = c.x - q.x; if (dx > m || dx < -m) continue;
      if (c.y > RIM) {
        const dy = c.y - RIM, d = Math.hypot(dx, dy); if (d >= m || d < 1e-6) continue;
        const nx = dx / d, ny = dy / d, vn = (c.vx - this.vx) * nx + c.vy * ny;
        c.x = q.x + nx * m; c.y = RIM + ny * m;
        if (vn < 0) { c.vx -= 1.3 * vn * nx; c.vy -= 1.3 * vn * ny; }
        if (!c.rim) { c.rim = 1; this.ev.push({ e: 'rim', x: c.x, y: c.y }); }
      } else { c.x = q.x + Math.sign(dx || 1) * m; c.vx = this.vx; }
    }
    if (c.y > RIM - 1) return;
    const q = this.cups.find(q => c.x >= q.x && c.x < q.x + q.w) || this.cups[0], pay = c.v * (q.v || this.net);
    c.in = 1; q.n++; this.total += pay; c.h.got += pay; c.h.left--; this.landed.push({ q, k: (c.x - q.x) / q.w, n: q.n, z: c.z, t: this.t });
    this.ev.push({ e: 'cup', v: q.v, x: c.x, pay, q });
  }
  best() { return this.cups.find(q => q.v === 5); }
  // Where the middle of a cup will be in s seconds, if it is on show then.
  where(q, s) { const x = this.edge(q.i, this.at(s)) + CUP / 2; return x > X0 && x < X1 ? x : null; }
}
export const FALL = [2, 3.4]; // most of a handful lands between these two moments after you let go

// skill 0 pours anywhere, 1 pours at the five where it is now, 2 pours for where it is going to be, all inside one beat.
export function dropBot(d, skill, rnd = Math.random) {
  if (!d.ready) { d.plan = null; return; }
  if (!d.plan) d.plan = { at: d.t + .5 + rnd() * (skill ? 1 : 3), x: 2 + rnd() * 16, off: (rnd() + rnd() - 1) * (skill > 1 ? .9 : 1.7), lead: skill > 1 ? rnd() < .94 : rnd() < .2 + d.hand * .2 }; // the lead is learnt by watching
  const p = d.plan; if (d.t < p.at) return;
  let x = p.x;
  if (skill) {
    x = d.where(d.best(), p.lead ? 2.7 : 0); if (x == null) return;
    if (skill > 1 && d.moves && p.lead) { const l = FALL[0] - d.toBeat; if (l < 0 && d.toBeat < FALL[1] || l > .9) return; }
    x += p.off;
  }
  d.aim(x); if (Math.abs(d.x - d.tx) < .2) d.pour();
}
