// The field: balls, gates and springs on a leaning board. Nothing in here knows about husks.
// Balls never touch each other. That is what makes it honest: nothing can jam, and the same pour at the same moment
// always lands the same way. Everything that moves is a plain function of the clock, so a ball can also be followed
// into the future (trace), which is what the dotted line and the bots use.
import { HALF, TOP, TRAY, BALL, HOT, COLD, GILT, PIECES, MOST } from './pour_data.js';

export const DT = 1 / 120;
const G = 21, FASTEST = 11;
const SOFT = 230, HARD = 350; // past SOFT new balls are worth ten and look it; HARD is never passed
const LIFE = 9;               // seconds. Nothing gets near this; a ball that did would fall straight through everything
const PASSES = 2;             // a gate multiplies the same ball at most this often
const CLOTH = 60, CROWD = 18; // so many a second it can throw, and so many at once. Of a real flood the rest slips past
const THROWS = 2;             // a trampoline throws the same ball once, and this many throws are the most in all
const ASIDE = 2.5;            // how hard the swing doors push to either side
const GEAR = 1, GEARS = 3;  // the slider goes up one for this many seconds of unbroken stream, and so often
// A gate you built runs dry while a stream keeps going through it: its number counts down to one. Left alone it fills up again.
// That is what makes the thumb move: the slider is the only thing that gets better while you stay with it.
// One cup empties an upper gate, and refilling takes longer than the slider is away: what you pour through now you will not have in a moment, and that is the question.
const DRIES = 4, LASTS = 9, FILLS = 7, FILLSLOW = 3, REST = 1, DENSE = .12; // seconds from full to dry (the lower row gets everything the slider makes, so it lasts longer) and back, how long it must be left alone first, and how close together balls must come to count as a stream
// How full your gates are on the average while somebody pours through them who moves about. The bigger the gate, the longer people stay on it, and the emptier it is.
const LONG = 1.2, LOW = .8, OFTEN = .4;
const RICH = .55;             // a gate that opens at double does so for this share of the time it lasts, and only when it has rested all the way
const CHEWS = 4;              // seconds a full mouth stays shut; what falls on it hops into the tray
const NAP = 5;                // seconds the pins stay down after they have paid out
const GO = .05;               // a ball falls for about as long as the slider needs to get to the ring, so the ring calls when it leaves and not before
const GRACE = 1.5, COOL = 1.4; // it forgives a gap this long (a new cup, a move), then loses one every half of that
// Where in the mouth of the cup each ball leaves. A fixed table, not dice.
const LIP = [0, .5, -.5, .25, -.25, .75, -.75, .12, -.62, .62, -.12, .88, -.38, .38, -.88, 0];
const WOBBLE = [0, .3, -.2, .1, -.35, .25, -.1, .35, -.28];

const usual = g => Math.min(.95, 2.2 / (g.full + 1.4) * (g.y > 6 ? 1 : LOW) * (g.lasts > 1 ? LONG : 1));

export class Field {
  constructor(board, seed = 1) {
    this.t = 0; this.balls = []; this.ids = 0; this.board = board; this.seed = seed;
    this.gates = []; this.springs = []; this.solids = []; this.pulls = []; this.signs = []; this.sheet = null;
    this.mouths = [{ side: -1, fed: 0, shut: 0 }, { side: 1, fed: 0, shut: 0 }]; this.gulp = 1e9; // what a mouth can take before it has to chew
    this.nap = 0; this.calm = 0; this.slip = 0; this.still = 0; this.lean = 0; // sideways pull, for a boss who tilts the board
    this.on = { catch() { }, lose() { }, gate() { }, spring() { }, knock() { }, sign() { }, gear() { }, dry() { }, pin() { }, pins() { }, sheet() { }, spit() { }, stuffed() { } };
    this.sockets = board.sockets.map(([x, y, ride], i) => ({ i, x, y, far: ride?.far || 0, beat: ride?.beat || 1, id: null, n: 0, grow: 0, fresh: 0, got() { return [this.id, this.n, this.grow, this.fresh]; }, put(was) { [this.id, this.n, this.grow, this.fresh] = was; } })); // grow: more after every wave. fresh: opens at double when it has rested
    this.rails = board.rails.map((r, k) => {
      if (!r.stops) return { ...r }; const seq = []; let a = 1, z = seed * 7919 + k * 104729 + 13;
      let was = -1, back = 1; // it may turn back now and then, but only from one side straight to the other, and never twice running: so neither side ever waits for more than two stops
      for (let i = 0; i < 60; i++) { seq.push(r.stops[a]); z = (z * 48271 + 11) % 2147483647; const third = 3 - a - was, turn = was < 0 || (!back && a !== 1 && was !== 1 && z % 10 < 5); const to = was < 0 ? (z % 2 ? 0 : 2) : turn ? was : third; back = turn; was = a; a = to; }
      const seam = x => seq.length - seq.lastIndexOf(x) + seq.indexOf(x) > 3; // it starts over some day, and the promise holds there too
      while (seq.at(-1) === seq[0] || seam(r.stops[0]) || seam(r.stops[2])) seq.pop(); return { ...r, x: 0, seq, far: Math.max(...r.stops) };
    });
    this.fixed = [];
    for (const s of [-1, 1]) this.fixed.push(bar(s * TRAY, .15, s * TRAY, 1.05, .13, .35)); // lips of the tray
    if (board.halves) this.fixed.push(bar(0, .1, 0, 1.1, .12, .35));
    this.pins = (board.pins || []).map(([x, y], i) => ({ i, x, y, lit: 0, hit: -9 }));
    for (const p of this.pins) { const b = bar(p.x, p.y, p.x, p.y, .2, .5); b.pin = p; this.fixed.push(b); }
    this.build();
  }
  // Work the pieces on the sockets out into gates, springs and solids.
  build() {
    const old = new Map(this.gates.map(g => [g.key, g]));
    this.gates = []; this.springs = []; this.pulls = []; this.solids = [...this.fixed];
    const gate = (key, o) => {
      const was = old.get(key);
      this.gates.push({ key, i: this.gates.length, far: 0, beat: 1, kind: 'gate', debt: was?.debt || 0, seen: was?.seen || 0, heat: was?.heat || 0, wear: was?.wear ?? (o.fresh ? -RICH : 0), rich: was ? was.rich : 1, busy: was?.busy ?? -9, last: was?.last ?? -9, odd: was?.odd || 0, n0: was?.n0 || 0, ...o });
    };
    this.rails.forEach((r, i) => { gate('rail' + i, { ...r, base: r.n, rail: 1 }); const g = this.gates.at(-1); if (g.heats) g.n = g.base + Math.floor(g.heat); });
    for (const s of this.sockets) {
      const p = s.id && PIECES[s.id]; if (!p) continue;
      const key = 'socket' + s.i, at = { x: s.x, y: s.y, w: p.w, socket: s.i, far: s.far, beat: s.beat };
      if (p.kind === 'gate') { gate(key, { ...at, n: s.n, full: s.n, lasts: p.lasts || 1, quick: p.quick || 1, fresh: s.fresh, top: Math.min(MOST, s.n + s.fresh) }); this.drain(this.gates.at(-1)); }
      if (p.kind === 'split') gate(key, { ...at, n: s.n, kind: 'split' });
      if (p.kind === 'hot') gate(key, { ...at, n: 1, kind: 'hot' });
      if (p.kind === 'pull') { this.pulls.push({ ...at }); gate(key, { ...at, n: 2, pull: 1 }); }
      if (p.kind === 'tramp') {
        // It leans towards the middle of the board. The one in the middle is a dome: left half left, right half right.
        const side = Math.abs(s.x) < .6 ? 0 : -Math.sign(s.x);
        this.springs.push({ ...at, i: this.springs.length, side, seen: 0, level: s.n || 1 });
      }
      if (p.kind === 'funnel') {
        for (const q of [-1, 1]) this.solids.push(bar(s.x + q * p.w / 2, s.y + 1, s.x + q * .46, s.y - .35, .1, .12, s.i));
        gate(key, { ...at, w: 1.2, y: s.y - .6, n: 1, kind: 'big', every: 8 });
      }
    }
  }
  // The same field without its balls, for trying things out.
  twin() {
    const f = new Field(this.board, this.seed); f.t = this.t; f.slip = this.slip; f.gates = this.gates.map(g => ({ ...g })); f.sockets.forEach((q, i) => q.put(this.sockets[i].got()));
    f.nap = this.nap; f.pins.forEach((p, i) => p.lit = this.pins[i].lit); f.build(); return f;
  }
  // The slider has a clock of its own: under a sheet of small print it stands still until there is a hole over it.
  clock(g, t) { return g.heats ? (this.still ? Math.min(t, this.t) : t) - this.slip : t; }
  turn(g) { return Math.floor(this.clock(g, this.t) / (g.stay + g.move)); }
  gx(g, t = this.t) {
    if (g.seq) { t = this.clock(g, t); const P = g.stay + g.move, k = Math.floor(t / P), u = t - k * P, L = g.seq.length, a = g.seq[k % L]; if (u <= g.stay) return a; const q = (u - g.stay) / g.move; return a + (g.seq[(k + 1) % L] - a) * q * q * (3 - 2 * q); }
    return g.far ? g.x + g.far * Math.sin(t * 6.2832 / g.beat) : g.x;
  }
  // Where the slider goes next and after that, and in how many seconds it leaves. go: a ball poured on the next ring now lands in it.
  next(g, t = this.t) { t = this.clock(g, t); const P = g.stay + g.move, k = Math.floor(t / P), u = t - k * P; return { x: g.seq[(k + 1) % g.seq.length], then: g.seq[(k + 2) % g.seq.length], in: g.stay - u, go: g.stay - u < GO }; }
  get live() { return this.balls.length; }

  // One ball leaves the cup. i: how many left before it in this pour.
  drop(x, i, o = {}) {
    if (this.balls.length >= HARD) return false;
    const b = this.ball(x + LIP[i % 16] * (o.wide || .3), TOP, WOBBLE[i % 9] * .5, -3.2);
    b.v = o.v || 1; b.k = o.k || 0; b.pour = o.pour || 0;
    this.balls.push(b); return true;
  }
  ball(x, y, vx, vy) { return { id: ++this.ids, x, y, py: y, vx, vy, v: 1, k: 0, pour: 0, used: 0, sprung: 0, throws: 0, age: 0, calm: 0, last: null, gone: 0, born: this.t }; }

  step() {
    this.t += DT; this.waits(); const list = this.balls; let j = 0;
    for (let i = 0; i < list.length; i++) { // the list grows while we walk it: balls made by a gate fly on in the same step
      const b = list[i]; this.fly(b, this.t, 1); if (b.gone) continue;
      if (this.through(b)) continue;
      if (b.y < .7) { if (Math.abs(b.x) < TRAY) { b.gone = 1; this.on.catch(b); } else if (b.y < -.2) { const m = this.mouths[b.x > 0 ? 1 : 0]; if (m.shut > 0) { b.y = -.2; b.vy = 9; b.vx = b.x > 0 ? -2.7 : 2.7; b.last = null; b.spat = 1; this.on.spit(b); } else { b.gone = 2; m.fed += b.v; if (m.fed >= this.gulp) { m.fed = 0; m.shut = CHEWS; this.on.stuffed(m); } this.on.lose(b); } } }
    }
    for (const m of this.mouths) { if (m.shut > 0) m.shut -= DT; else m.fed = Math.max(0, m.fed - this.gulp * DT / 8); }
    for (const b of list) if (!b.gone) list[j++] = b; list.length = j;
    this.gears(); if (this.full) this.double(); if (this.nap > 0 && (this.nap -= DT) <= 0) this.on.pins(0);
  }
  // Is there paper over the slider? Then it waits there, and stays its full time once you are through.
  waits() {
    this.still = 0; const g = this.sheet && this.gates.find(q => q.heats); if (!g) return;
    const t = this.t - this.slip, P = g.stay + g.move, u = t - Math.floor(t / P) * P, L = this.sheet.panels; if (u > g.stay) return;
    if (L[Math.floor((this.gx(g) + HALF) / (2 * HALF) * L.length)].hp > 0) { this.still = 1; this.slip += u - .001; }
  }
  // Keep the stream on the slider and it gets better, one at a time. Leave it and it cools, a step at a time and never without a warning.
  gears() {
    for (const g of this.gates) {
      if (g.full) { const was = g.n, idle = this.t - g.busy; if (idle < DENSE) g.wear = Math.min(1, g.wear + DT / (g.y > 6 ? DRIES : LASTS) / g.lasts); else if (idle > REST) g.wear = Math.max(g.fresh ? -RICH : 0, g.wear - DT / (g.y > 6 ? FILLS : FILLSLOW) * g.quick); this.drain(g); if (g.n !== was) this.on.dry(g, g.n - was); continue; }
      if (!g.heats) continue; if ((this.calm || this.still) && this.t - g.last > .3) { g.last += DT; continue; } const gap = this.t - g.last, was = Math.floor(g.heat + 1e-9);
      if (gap < .3) g.heat = Math.min(GEARS, g.heat + DT / GEAR); else if (gap > GRACE) g.heat = Math.max(0, g.heat - DT / COOL);
      const now = Math.floor(g.heat + 1e-9); if (now !== was) { g.n = g.base + now; if (now < was) g.heat = now + .5; this.on.gear(g, now - was); }
    }
  }
  drain(g) {
    const n = g.full - 1, w = Math.max(0, g.wear); if (g.fresh && g.wear <= -RICH + 1e-9) g.rich = 1; else if (g.wear >= 0) g.rich = 0;
    g.charge = Math.min(1, Math.max(0, -g.wear / RICH)); g.n = g.fresh && g.rich ? g.top : g.full - Math.min(n, Math.floor(w * (n + 1) + 1e-9));
  }
  // Every pin is lit: whatever is in the air becomes two.
  double() {
    this.full = 0; this.nap = NAP; const L = this.balls, n = L.length; for (const p of this.pins) p.lit = 0;
    for (let i = 0; i < n; i++) { const b = L[i]; if (L.length < SOFT) L.push({ ...b, id: ++this.ids, vx: b.vx + (i % 2 ? 1.2 : -1.2), vy: Math.max(b.vy, 0) + 2.4, last: null, born: this.t }); else b.v = b.v >= 100 ? b.v : b.v * 2; }
    this.on.pins(n);
  }
  // Move one ball. Shared by real balls and by the ones we only imagine (real = 0).
  fly(b, t, real) {
    b.age += DT; b.py = b.y;
    b.vy = Math.max(b.vy - G * DT, -FASTEST); b.vx += this.lean * DT;
    for (const p of this.pulls) { const dx = this.gx(p, t) - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy); if (d < 2.3 && dy < .5) b.vx += Math.sign(dx) * Math.min(1, Math.abs(dx) * 3) * (1 - d / 2.4) * 34 * DT; }
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (b.x < BALL - HALF) { b.x = BALL - HALF; b.vx = Math.abs(b.vx) * .45; }
    if (b.x > HALF - BALL) { b.x = HALF - BALL; b.vx = -Math.abs(b.vx) * .45; }
    if (b.age > LIFE) return; // no walls for the very old
    for (const s of this.solids) this.hit(b, s, real);
    for (const s of this.signs) this.hit(b, this.plate(s, t), real, s);
    if (this.sheet && b.vy < 0 && b.py >= this.sheet.y && b.y < this.sheet.y) this.paper(b, real);
    if (b.vy < 0) for (const s of this.springs) this.bounce(b, s, real, t);
    // nothing may rest up here: a ball that has stopped gets a small push, always the same way
    if (Math.abs(b.vx) + Math.abs(b.vy) < .5) { b.calm += DT; if (b.calm > .15) { b.vx += b.x > 0 ? -1.5 : 1.5; b.vy += 1; b.calm = 0; } } else b.calm = 0;
  }
  hit(b, s, real, sign) {
    if (b.x < s.x0 || b.x > s.x1 || b.y < s.y0 || b.y > s.y1 || (s.pin && this.nap > 0)) return;
    const ex = s.bx - s.ax, ey = s.by - s.ay, l2 = ex * ex + ey * ey;
    const u = l2 ? Math.max(0, Math.min(1, ((b.x - s.ax) * ex + (b.y - s.ay) * ey) / l2)) : 0;
    const dx = b.x - s.ax - ex * u, dy = b.y - s.ay - ey * u, m = s.r + BALL, d2 = dx * dx + dy * dy;
    if (d2 >= m * m || d2 < 1e-10) return;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
    b.x += nx * (m - d); b.y += ny * (m - d); if (vn >= 0) return;
    b.vx -= (1 + s.e) * vn * nx; b.vy -= (1 + s.e) * vn * ny;
    if (!real) { if (sign) b.stopped = sign; if (s.pin && !s.pin.lit) b.pins = (b.pins || 0) + 1; return; }
    if (s.pin) { const p = s.pin; p.hit = this.t; if (!p.lit) { p.lit = 1; this.on.pin(p, b); if (this.pins.every(q => q.lit)) this.full = 1; } return; }
    if (sign && b.sign !== sign) { b.sign = sign; this.on.sign(sign, b); } else if (vn < -1.5 && b.last !== s) { b.last = s; this.on.knock(b); }
  }
  // A sheet of small print across the whole board, in panels. It swallows what lands on it until a panel tears.
  paper(b, real) {
    const L = this.sheet.panels, i = Math.max(0, Math.min(L.length - 1, Math.floor((b.x + HALF) / (2 * HALF) * L.length))), p = L[i]; if (p.hp <= 0) return;
    b.gone = 3; if (real) this.on.sheet(p, b); else b.stopped = p;
  }
  // Springs do not reflect, they throw: always the same height, so the next bounce can be learnt.
  bounce(b, s, real, t) {
    const X = this.gx(s, t); if (b.y > s.y + .5 || b.y < s.y - .35 || Math.abs(b.x - X) > s.w / 2) return;
    const dx = b.x - X, side = s.side || (dx < 0 ? -1 : 1), at = 4 ** s.i, n = Math.floor(b.sprung / at) % 4;
    if (b.y - BALL > s.y + dx * s.side * -.22) return; // still above the cloth
    if (n || b.throws >= THROWS) return; // enough: it slips past the front of the cloth, so nothing can bounce about for ever
    if (real) { if (s.free > t + CROWD / CLOTH) return; s.free = Math.max(s.free || 0, t) + 1 / CLOTH; }
    b.sprung += at; b.throws++; b.vx = side * 2.3 + dx * .35; b.vy = 12.1;
    b.last = null; if (real) { s.seen += b.v; this.on.spring(s, b); }
  }
  // Gates: crossing the line either way counts. Returns true if the ball itself is used up.
  through(b) {
    for (const g of this.gates) {
      if ((b.py - g.y) * (b.y - g.y) > 0 || b.py === b.y) continue;
      const x = this.gx(g); if (Math.abs(b.x - x) > g.w / 2) continue;
      const at = 4 ** g.i, n = Math.floor(b.used / at) % 4; if (n >= PASSES) continue;
      b.used += at; g.seen += b.v; if (this.t - g.last < DENSE) g.busy = this.t; g.last = this.t; // (a stray now and then is not a stream)
      if (g.bad) { g.odd ^= 1; if (b.v > 1) b.v = Math.ceil(b.v / 2); else if (g.odd) { b.gone = 4; this.on.gate(g, b, g.n); return true; } this.on.gate(g, b, g.n); continue; }
      if (g.kind === 'hot') { b.k |= HOT; this.on.gate(g, b, 1); continue; }
      if (g.kind === 'big') { g.n0 = (g.n0 || 0) + 1; if (g.n0 >= g.every && b.v < 100) { g.n0 = 0; b.v *= 10; this.on.gate(g, b, 10); } continue; }
      this.on.gate(g, b, g.n); this.copy(g, b);
    }
    return false;
  }
  copy(g, b) {
    const k = g.n, up = b.vy > 0, vy = b.vy, vx = b.vx, live = this.balls.length;
    const fan = i => g.kind === 'split' ? (i % 2 ? 1 : -1) * (ASIDE + (i >> 1) * .5) : (i - (k - 1) / 2) * (k > 4 ? 4 / k : 1.05);
    const give = (i, v) => {
      const c = this.ball(b.x + fan(i) * .05, b.y, (g.kind === 'split' ? 0 : vx * .6) + fan(i) + WOBBLE[(b.id + i) % 9] * .5, 0);
      // new balls hop a little, each a bit later than the last, like popcorn
      c.vy = up ? vy * (1 - i * .05) : g.kind === 'split' ? 1.5 : Math.min(-1.2, vy * (.55 - i * .06));
      c.v = v; c.k = b.k; c.pour = b.pour; c.used = b.used; c.sprung = b.sprung; c.throws = b.throws; c.age = b.age; c.made = g.i; this.balls.push(c);
    };
    if (live + k - 1 <= SOFT) {
      for (let i = 1; i < k; i++) give(i, b.v);
      if (g.debt >= 1 && live + k <= SOFT) { const v = g.debt >= 100 ? 100 : g.debt >= 10 ? 10 : 1; g.debt -= v; give(k, v); }
    } else { // too many to draw: the gate saves them up and lets out one worth ten, or a hundred
      g.debt += (k - 1) * b.v; const v = g.debt >= 600 ? 100 : 10;
      for (let i = 1; i < 3 && g.debt >= v && this.balls.length < HARD; i++) { g.debt -= v; give(i, v); }
    }
    b.vx = (g.kind === 'split' ? 0 : vx * .6) + fan(0) + WOBBLE[b.id % 9] * .5; if (g.kind === 'split') b.vy = 1.5;
  }
  // A sign over a gate: a plate that rides along with it, tipped so that balls roll off.
  plate(s, t) {
    const g = this.gates[s.g], x = this.gx(g, t), w = g.w / 2 + .15, y = g.y + .55, q = s.p ||= bar(0, 0, 0, 0, .12, .3), d = s.tip * .28;
    q.ax = x - w; q.bx = x + w; q.ay = y - d; q.by = y + d; return box(q);
  }

  // Follow one ball from the cup into the future. Gates multiply what it stands for instead of making more balls.
  // Returns what arrives in the tray, when, and the road it took.
  trace(x, o = {}) {
    const T = o.time || 4.5, t0 = this.t + (o.wait || 0), road = o.road ? [] : null, fork = [], hits = []; let from = 0;
    let got = 0, lost = 0, lostR = 0, land = 0, right = 0, pins = 0, first = null;
    const list = [{ ...this.ball(x, TOP, 0, -3.2), w: 1 }]; this.ids--;
    for (let n = 0; n < list.length && n < 24; n++) {
      const b = list[n];
      for (let t = t0 + b.age; b.age < T;) {
        t += DT; this.fly(b, t, 0); if (b.gone) break;
        if (road && n < 2 && Math.round(b.age / DT) % 5 === 0) (n ? fork : road).push(b.x, b.y); // (the second one is what the first swing doors throw to the other side)
        for (const g of this.gates) {
          if ((b.py - g.y) * (b.y - g.y) > 0 || b.py === b.y || Math.abs(b.x - this.gx(g, t)) > g.w / 2) continue;
          const at = 4 ** g.i, u = Math.floor(b.used / at) % 4; if (u >= PASSES) continue;
          b.used += at; if (!hits.includes(g.key)) hits.push(g.key); first ||= b.stopped ? null : g;
          if (g.kind === 'hot') { if (!(b.k & HOT)) { b.k |= HOT; b.w *= 2; } continue; }
          if (g.kind === 'big') { b.w *= 1 + 9 / g.every; continue; }
          if (g.kind === 'split') { const d = b.to || -1, c = { ...b, to: -d, vx: -d * ASIDE, vy: 1.5, w: b.w * g.n / 2 }; b.vx = d * ASIDE; b.vy = 1.5; /* the first one always goes left, the second always right */ b.w *= g.n / 2; list.push(c); if (road && !n) from ||= road.length / 2; continue; }
          b.w *= g.n; if (!g.bad) b.vx *= .6;
        }
        if (b.y < .7) { if (Math.abs(b.x) < TRAY) { got += b.w; if (b.x > 0) right += b.w; land = Math.max(land, b.age); break; } if (b.y < -.2) { lost += b.w; if (b.x > 0) lostR += b.w; break; } }
      }
      pins += (b.pins || 0) * b.w;
    }
    return { got, lost, lostR, land, right, pins, road, fork, from, hits, first, stopped: list[0].stopped };
  }
  // What this field is worth to somebody who aims well: the best third of all places to stand, over a few moments. The slider counts one gear up, and your gates are as full as they usually are.
  worth(n = 13, times = [.4, 4.1, 8.2, 12.6, 16.1]) {
    const all = [], S = this.signs, P = this.sheet, L = this.lean; this.signs = []; this.sheet = null; this.lean = 0; for (const g of this.gates) { g.keep = g.n; g.n = g.heats ? g.base + 1 : g.full ? 1 + (g.full - 1) * usual(g) + (g.fresh && g.top - g.full) * OFTEN : g.n; }
    for (const at of times) {
      const row = []; for (let i = 0; i < n; i++) row.push(this.trace(-REACHX + i * 2 * REACHX / (n - 1), { wait: at }).got);
      row.sort((a, b) => b - a); all.push((row[0] + row[1] + row[2]) / 3);
    }
    for (const g of this.gates) g.n = g.keep; this.signs = S; this.sheet = P; this.lean = L;
    return Math.max(1, Math.exp(all.reduce((a, b) => a + Math.log(Math.max(1, b)), 0) / all.length)); // the middle of them: one lucky moment is not what a board is worth
  }
}
const REACHX = 4;
function bar(ax, ay, bx, by, r, e, socket) { return box({ ax, ay, bx, by, r, e, socket }); }
function box(s) {
  const m = s.r + BALL;
  s.x0 = Math.min(s.ax, s.bx) - m; s.x1 = Math.max(s.ax, s.bx) + m; s.y0 = Math.min(s.ay, s.by) - m; s.y1 = Math.max(s.ay, s.by) + m;
  return s;
}
export { HOT, COLD, GILT };
