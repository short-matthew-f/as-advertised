// The ground an island battle is fought on.
// The player's real island can be 1 square or 170, so the fight always uses a patch of it near the seam, about as big
// as the other island. The map is also turned so that their island is always "up": a phone is tall, and so is the fight.
export const CELL = 4;
export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => x + ',' + y;
// turns that bring each docking direction (same order as N4) round to "up"
const TURN = [(x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [x, y], (x, y) => [-x, -y]];

// Which way did they hit us? Count the touching sides, and let the middle of each island break a tie.
export function sideOf(mine, theirs) {
  const own = new Set(mine.map(c => key(c.x, c.y))), n = [0, 0, 0, 0];
  let sx = 0, sy = 0, mx = 0, my = 0, k = 0;
  for (const b of theirs) N4.forEach(([dx, dy], i) => {
    if (!own.has(key(b.x - dx, b.y - dy))) return;
    n[i]++; mx += b.x - dx; my += b.y - dy; k++;
  });
  for (const b of theirs) { sx += b.x; sy += b.y; }
  const cx = sx / theirs.length - mx / (k || 1), cy = sy / theirs.length - my / (k || 1);
  let best = 2, bs = -1e9;
  N4.forEach(([dx, dy], i) => { const v = n[i] + (cx * dx + cy * dy) * .6 + (n[i] ? 2 : 0); if (v > bs) { bs = v; best = i; } });
  return best;
}

export class Field {
  constructor(mine, theirs) {
    const turn = this.turn = sideOf(mine, theirs), T = TURN[turn];
    this.sq = []; this.map = new Map();
    // squares are our own objects: the player's save holds the originals and must never change here
    const add = (c, home) => {
      const [x, y] = T(c.x, c.y), id = key(x, y);
      if (this.map.has(id)) return;
      const q = { i: this.sq.length, x, y, home, side: home, zone: home ? 'theirs' : 'back', b: c.b ? { t: c.b.t, l: c.b.l || 1 } : null, p: c.p, nb: [], cap: 0, at: 0, aim: Math.PI / 2, tt: 0, done: 0 };
      this.sq.push(q); this.map.set(id, q);
    };
    for (const c of mine) add(c, 0);
    for (const c of theirs) add(c, 1);
    const M = this.sq.filter(q => !q.home), E = this.theirs = this.sq.filter(q => q.home === 1);
    const front = M.filter(q => N4.some(([a, b]) => this.get(q.x + a, q.y + b)?.home === 1));
    // not touching: should not happen, must not crash
    if (!front.length) front.push(M.reduce((b, q) => Math.hypot(q.x - E[0].x, q.y - E[0].y) < Math.hypot(b.x - E[0].x, b.y - E[0].y) ? q : b));
    const touch = E.filter(q => N4.some(([a, b]) => this.get(q.x + a, q.y + b)?.home === 0));
    const mean = (a, k) => a.reduce((s, q) => s + q[k], 0) / (a.length || 1);
    this.sx = (mean(front, 'x') + mean(touch.length ? touch : E, 'x')) / 2; this.sy = (mean(front, 'y') + mean(touch.length ? touch : E, 'y')) / 2;
    // our patch: the squares closest to the seam, walking
    const want = Math.max(3, Math.min(11, Math.round(E.length * .75) + 1)), dist = new Map(front.map(q => [q, 0])), line = [...front];
    for (let i = 0; i < line.length; i++) for (const [a, b] of N4) {
      const q = this.get(line[i].x + a, line[i].y + b);
      if (q && !q.home && !dist.has(q)) { dist.set(q, dist.get(line[i]) + 1); line.push(q); }
    }
    const near = q => dist.get(q) * 1.1 + Math.abs(q.x - this.sx) * .9;
    this.mine = [...line].sort((a, b) => near(a) - near(b)).slice(0, want);
    for (const q of this.mine) q.zone = 'mine';
    this.wreck();
    this.index();
    const far = (list, f) => list.reduce((b, q) => { const v = f(q); return v > b.v ? { v, q } : b; }, { v: -1e9 }).q;
    // flags stand as far from the seam as the patch allows, close to the middle
    this.f0 = far(this.mine, q => -q.y * 1.2 - Math.abs(q.x - this.sx) * .5 - (q.b ? .8 : 0));
    this.f1 = far(this.theirs, q => q.y * 1.2 + Math.abs(q.x - this.sx) * .35 - (q.b ? .8 : 0));
    this.start = this.mine.reduce((b, q) => near(q) < near(b) ? q : b);
  }
  get(x, y) { return this.map.get(key(x, y)); }
  // The crash throws up sand and planks: a few neutral squares, so the front is never one square wide
  // and holes in the shore can be walked over. They belong to nobody and are gone after the battle.
  wreck() {
    const put = (x, y) => {
      if (this.get(x, y)) return;
      const q = { i: this.sq.length, x, y, home: 2, side: 2, zone: 'wreck', b: null, nb: [], cap: 0, at: 0, aim: 0, tt: 0, done: 0 };
      this.sq.push(q); this.map.set(key(x, y), q);
    };
    const c = Math.round(this.sx), lo = Math.floor(this.sy), hi = Math.ceil(this.sy + .01);
    for (const y of new Set([lo, hi])) for (const x of [c, c + 1, c - 1]) {
      if (!this.get(x, y) && N4.some(([a, b]) => { const q = this.get(x + a, y + b); return q; })) put(x, y);
    }
    const box = [...this.theirs, ...this.mine], holes = [];
    for (const q of box) for (const [a, b] of N4) {
      const x = q.x + a, y = q.y + b;
      if (this.get(x, y)) continue;
      if (N4.filter(([d, e]) => { const o = this.get(x + d, y + e); return o && o.zone !== 'back'; }).length >= 3) holes.push([x, y]);
    }
    for (const [x, y] of holes) put(x, y);
    this.wrecks = this.sq.filter(q => q.zone === 'wreck');
  }
  // integer lookup table and neighbours, so that walking costs no strings
  index() {
    const xs = this.sq.map(q => q.x), ys = this.sq.map(q => q.y);
    this.x0 = Math.min(...xs) - 1; this.y0 = Math.min(...ys) - 1;
    this.w = Math.max(...xs) - this.x0 + 2; this.hh = Math.max(...ys) - this.y0 + 2;
    this.g = new Int16Array(this.w * this.hh).fill(-1);
    for (const q of this.sq) this.g[(q.y - this.y0) * this.w + q.x - this.x0] = q.i;
    for (const q of this.sq) q.nb = N4.map(([a, b]) => this.get(q.x + a, q.y + b)).filter(Boolean).map(n => n.i);
    this.flow = new Map();
  }
  cell(cx, cy) {
    const x = cx - this.x0, y = cy - this.y0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.hh) return null;
    const i = this.g[y * this.w + x];
    return i < 0 ? null : this.sq[i];
  }
  at(x, y) { return this.cell(Math.round(x / CELL), Math.round(y / CELL)); }
  // next square on the way from a to b (breadth first from b, remembered)
  next(a, b) {
    let f = this.flow.get(b.i);
    if (!f) {
      f = new Int16Array(this.sq.length).fill(-1); const q = [b.i]; f[b.i] = b.i;
      for (let i = 0; i < q.length; i++) for (const n of this.sq[q[i]].nb) if (f[n] < 0) { f[n] = q[i]; q.push(n); }
      this.flow.set(b.i, f);
    }
    return f[a.i] < 0 ? null : this.sq[f[a.i]];
  }
  // is there land all the way along a straight line?
  clear(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.2);
    for (let i = 1; i <= n; i++) if (!this.at(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  // keep somebody on dry land, a little in from the edge
  keep(e, M = CELL / 2 - .42) {
    const kx = Math.round(e.x / CELL), ky = Math.round(e.y / CELL);
    if (this.cell(kx, ky)) {
      const ox = e.x - kx * CELL, oy = e.y - ky * CELL;
      if (ox > M && !this.cell(kx + 1, ky)) e.x = kx * CELL + M; else if (ox < -M && !this.cell(kx - 1, ky)) e.x = kx * CELL - M;
      if (oy > M && !this.cell(kx, ky + 1)) e.y = ky * CELL + M; else if (oy < -M && !this.cell(kx, ky - 1)) e.y = ky * CELL - M;
      return;
    }
    let bx = 0, by = 0, bd = 1e9;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
      if (!this.cell(kx + a, ky + c)) continue;
      const qx = Math.max((kx + a - .5) * CELL + .05, Math.min((kx + a + .5) * CELL - .05, e.x)), qy = Math.max((ky + c - .5) * CELL + .05, Math.min((ky + c + .5) * CELL - .05, e.y));
      const d = (qx - e.x) ** 2 + (qy - e.y) ** 2;
      if (d < bd) { bd = d; bx = qx; by = qy; }
    }
    if (bd < 1e9) { e.x = bx; e.y = by; return; }
    const q = this.sq.reduce((b, c) => Math.hypot(c.x * CELL - e.x, c.y * CELL - e.y) < Math.hypot(b.x * CELL - e.x, b.y * CELL - e.y) ? c : b);
    e.x = q.x * CELL; e.y = q.y * CELL;
  }
}

export function growIsland(r, n) {
  const c = [{ x: 0, y: 0 }], s = new Set(['0,0']);
  while (c.length < n) {
    const b = r.pick(c), [dx, dy] = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), k = key(b.x + dx, b.y + dy);
    if (s.has(k)) continue;
    const nb = N4.filter(([a, d]) => s.has(key(b.x + dx + a, b.y + dy + d))).length;
    if (nb < 2 && r.chance(.45)) continue;
    s.add(k); c.push({ x: b.x + dx, y: b.y + dy });
  }
  return c;
}
// Slide `theirs` until it touches `mine` from a given direction.
export function dock(mine, theirs, dir) {
  const A = new Set(mine.map(c => key(c.x, c.y))), [dx, dy] = dir;
  const hits = k => theirs.some(c => A.has(key(c.x + dx * k, c.y + dy * k)));
  let k = 60;
  while (k > -60 && !hits(k - 1)) k--;
  return theirs.map(c => ({ ...c, x: c.x + dx * k, y: c.y + dy * k }));
}
