// The field: balls, gates and springs on a leaning board. Nothing in here knows about husks.
// Balls never touch each other. That is what makes it honest: nothing can jam, and the same pour at the same moment
// always lands the same way. Everything that moves is a plain function of the clock, so a ball can also be followed
// into the future (trace), which is what the dotted line and the bots use.
import { HALF, TOP, TRAY, BALL, HOT, COLD, GILT, PIECES } from './pour_data.js';

export const DT = 1 / 120;
const G = 21, FASTEST = 11;
const SOFT = 230, HARD = 350; // past SOFT new balls are worth ten and look it; HARD is never passed
const LIFE = 9;               // seconds. Nothing gets near this; a ball that did would fall straight through everything
const PASSES = 2;             // a gate multiplies the same ball at most this often, a trampoline throws it as often
const THROWS = 3;             // and this many throws in all
// Where in the mouth of the cup each ball leaves. A fixed table, not dice.
const LIP = [0, .5, -.5, .25, -.25, .75, -.75, .12, -.62, .62, -.12, .88, -.38, .38, -.88, 0];
const WOBBLE = [0, .3, -.2, .1, -.35, .25, -.1, .35, -.28];

export class Field {
  constructor(board) {
    this.t = 0; this.balls = []; this.ids = 0;
    this.gates = []; this.springs = []; this.solids = []; this.signs = [];
    this.pegs = board.pegs || []; this.lean = 0; // sideways pull, for a boss who tilts the board
    this.on = { catch() { }, lose() { }, gate() { }, spring() { }, knock() { }, sign() { } };
    this.sockets = board.sockets.map(([x, y], i) => ({ i, x, y, id: null, n: 0 }));
    this.rails = board.rails.map(r => ({ ...r }));
    this.fixed = [];
    for (const s of [-1, 1]) this.fixed.push(bar(s * TRAY, .15, s * TRAY, 1.05, .13, .35)); // lips of the tray
    for (const [x, y, r] of board.pegs || []) this.fixed.push(bar(x, y, x, y, r, .4));
    this.build();
  }
  // Work the pieces on the sockets out into gates, springs and solids.
  build() {
    const old = new Map(this.gates.map(g => [g.key, g]));
    this.gates = []; this.springs = []; this.solids = [...this.fixed];
    const gate = (key, o) => {
      const was = old.get(key);
      this.gates.push({ key, i: this.gates.length, far: 0, beat: 1, kind: 'gate', debt: was?.debt || 0, seen: was?.seen || 0, ...o });
    };
    this.rails.forEach((r, i) => gate('rail' + i, { ...r, rail: 1 }));
    for (const s of this.sockets) {
      const p = s.id && PIECES[s.id]; if (!p) continue;
      const key = 'socket' + s.i, at = { x: s.x, y: s.y, w: p.w, socket: s.i };
      if (p.kind === 'gate') gate(key, { ...at, n: s.n });
      if (p.kind === 'split') gate(key, { ...at, n: s.n, kind: 'split' });
      if (p.kind === 'hot') gate(key, { ...at, n: 1, kind: 'hot' });
      if (p.kind === 'tramp') {
        // It leans towards the middle of the board. The one in the middle is a dome: left half left, right half right.
        const side = Math.abs(s.x) < .6 ? 0 : -Math.sign(s.x);
        this.springs.push({ ...at, i: this.springs.length, side, seen: 0, level: s.n || 1 });
      }
      if (p.kind === 'funnel') {
        for (const q of [-1, 1]) this.solids.push(bar(s.x + q * p.w / 2, s.y + 1, s.x + q * .46, s.y - .35, .1, .12, s.i));
        gate(key, { ...at, w: 1.2, y: s.y - .6, n: 1, kind: 'big', every: s.n > 1 ? 5 : 10 });
      }
    }
  }
  // The same field without its balls, for trying things out.
  twin() { const f = new Field({ sockets: this.sockets.map(q => [q.x, q.y]), rails: this.rails, pegs: this.pegs }); f.t = this.t; f.sockets.forEach((q, i) => { q.id = this.sockets[i].id; q.n = this.sockets[i].n; }); f.build(); return f; }
  gx(g, t = this.t) { return g.far ? g.x + g.far * Math.sin(t * 6.2832 / g.beat) : g.x; }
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
    this.t += DT; const list = this.balls; let j = 0;
    for (let i = 0; i < list.length; i++) { // the list grows while we walk it: balls made by a gate fly on in the same step
      const b = list[i]; this.fly(b, this.t, 1); if (b.gone) continue;
      if (this.through(b)) continue;
      if (b.y < .7) { if (Math.abs(b.x) < TRAY) { b.gone = 1; this.on.catch(b); } else if (b.y < -.2) { b.gone = 2; this.on.lose(b); } }
    }
    for (const b of list) if (!b.gone) list[j++] = b; list.length = j;
  }
  // Move one ball. Shared by real balls and by the ones we only imagine (real = 0).
  fly(b, t, real) {
    b.age += DT; b.py = b.y;
    b.vy = Math.max(b.vy - G * DT, -FASTEST); b.vx += this.lean * DT;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (b.x < BALL - HALF) { b.x = BALL - HALF; b.vx = Math.abs(b.vx) * .45; }
    if (b.x > HALF - BALL) { b.x = HALF - BALL; b.vx = -Math.abs(b.vx) * .45; }
    if (b.age > LIFE) return; // no walls for the very old
    for (const s of this.solids) this.hit(b, s, real);
    for (const s of this.signs) this.hit(b, this.plate(s, t), real, s);
    if (b.vy < 0) for (const s of this.springs) this.bounce(b, s, real);
    // nothing may rest up here: a ball that has stopped gets a small push, always the same way
    if (Math.abs(b.vx) + Math.abs(b.vy) < .5) { b.calm += DT; if (b.calm > .15) { b.vx += b.x > 0 ? -1.5 : 1.5; b.vy += 1; b.calm = 0; } } else b.calm = 0;
  }
  hit(b, s, real, sign) {
    if (b.x < s.x0 || b.x > s.x1 || b.y < s.y0 || b.y > s.y1) return;
    const ex = s.bx - s.ax, ey = s.by - s.ay, l2 = ex * ex + ey * ey;
    const u = l2 ? Math.max(0, Math.min(1, ((b.x - s.ax) * ex + (b.y - s.ay) * ey) / l2)) : 0;
    const dx = b.x - s.ax - ex * u, dy = b.y - s.ay - ey * u, m = s.r + BALL, d2 = dx * dx + dy * dy;
    if (d2 >= m * m || d2 < 1e-10) return;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
    b.x += nx * (m - d); b.y += ny * (m - d); if (vn >= 0) return;
    b.vx -= (1 + s.e) * vn * nx; b.vy -= (1 + s.e) * vn * ny;
    if (!real) { if (sign) b.stopped = sign; return; }
    if (sign && b.sign !== sign) { b.sign = sign; this.on.sign(sign, b); } else if (vn < -1.5 && b.last !== s) { b.last = s; this.on.knock(b); }
  }
  // Springs do not reflect, they throw: always the same height, so the next bounce can be learnt.
  bounce(b, s, real) {
    if (b.y > s.y + .5 || b.y < s.y - .35 || Math.abs(b.x - s.x) > s.w / 2) return;
    const dx = b.x - s.x, side = s.side || (dx < 0 ? -1 : 1), at = 4 ** s.i, n = Math.floor(b.sprung / at) % 4;
    if (b.y - BALL > s.y + dx * s.side * -.22) return; // still above the cloth
    if (n >= PASSES || b.throws >= THROWS) return; // enough: it slips past the front of the cloth, so nothing can bounce about for ever
    b.sprung += at; b.throws++; b.vx = side * 2.3 + dx * .35; b.vy = 12.1;
    b.last = null; if (real) { s.seen += b.v; this.on.spring(s, b); }
  }
  // Gates: crossing the line either way counts. Returns true if the ball itself is used up.
  through(b) {
    for (const g of this.gates) {
      if ((b.py - g.y) * (b.y - g.y) > 0 || b.py === b.y) continue;
      const x = this.gx(g); if (Math.abs(b.x - x) > g.w / 2) continue;
      const at = 4 ** g.i, n = Math.floor(b.used / at) % 4; if (n >= PASSES) continue;
      b.used += at; g.seen += b.v;
      if (g.kind === 'hot') { b.k |= HOT; this.on.gate(g, b, 1); continue; }
      if (g.kind === 'big') { g.n0 = (g.n0 || 0) + 1; if (g.n0 >= g.every && b.v < 100) { g.n0 = 0; b.v *= 10; this.on.gate(g, b, 10); } continue; }
      this.on.gate(g, b, g.n); this.copy(g, b);
    }
    return false;
  }
  copy(g, b) {
    const k = g.n, up = b.vy > 0, vy = b.vy, vx = b.vx, live = this.balls.length;
    const fan = i => g.kind === 'split' ? (i % 2 ? 1 : -1) * (3.1 + (i >> 1) * .5) : (i - (k - 1) / 2) * 1.05;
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
    const T = o.time || 4.5, t0 = this.t + (o.wait || 0), road = o.road ? [] : null, hits = [];
    let got = 0, lost = 0, land = 0, first = null;
    const list = [{ ...this.ball(x, TOP, 0, -3.2), w: 1 }]; this.ids--;
    for (let n = 0; n < list.length && n < 24; n++) {
      const b = list[n];
      for (let t = t0 + b.age; b.age < T;) {
        t += DT; this.fly(b, t, 0);
        if (road && !n && Math.round(b.age / DT) % 5 === 0) road.push(b.x, b.y);
        for (const g of this.gates) {
          if ((b.py - g.y) * (b.y - g.y) > 0 || b.py === b.y || Math.abs(b.x - this.gx(g, t)) > g.w / 2) continue;
          const at = 4 ** g.i, u = Math.floor(b.used / at) % 4; if (u >= PASSES) continue;
          b.used += at; if (!hits.includes(g.key)) hits.push(g.key); first ||= b.stopped ? null : g;
          if (g.kind === 'hot') { if (!(b.k & HOT)) { b.k |= HOT; b.w *= 2; } continue; }
          if (g.kind === 'big') { b.w *= 1 + 9 / g.every; continue; }
          if (g.kind === 'split') { const c = { ...b, vx: 3.1, vy: 1.5, w: b.w * g.n / 2 }; b.vx = -3.1; b.vy = 1.5; b.w *= g.n / 2; list.push(c); continue; }
          b.w *= g.n; b.vx *= .6;
        }
        if (b.y < .7) { if (Math.abs(b.x) < TRAY) { got += b.w; land = Math.max(land, b.age); break; } if (b.y < -.2) { lost += b.w; break; } }
      }
    }
    return { got, lost, land, road, hits, first, stopped: list[0].stopped };
  }
  // What this field is worth to somebody who aims well: the best third of all places to stand, over one swing of the rails.
  worth(n = 13) {
    const all = [];
    for (const wait of [.4, 1.7, 3, 4.3, 5.6]) {
      const row = []; for (let i = 0; i < n; i++) row.push(this.trace(-REACHX + i * 2 * REACHX / (n - 1), { wait }).got);
      row.sort((a, b) => b - a); all.push((row[0] + row[1] + row[2]) / 3);
    }
    return Math.max(1, all.reduce((a, b) => a + b) / all.length);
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
