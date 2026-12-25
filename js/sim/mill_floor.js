// The floor of the Mill: where machines lie, what touches what, and what a drop would do. No clock, no graphics.
// The thumb, the bots, the forecast and the search all ask the same questions here, so they always get the same answers.
import { MACHINES, SHAPE, TPS, FULL_TEMPO, TRAY, maxLv, makes, helps, arrow } from './mill_data.js';
import { flow, against } from './mill_flow.js';

// ---------- shapes ----------
const cache = new Map();
const norm = c => {
  const mx = Math.min(...c.map(p => p[0])), my = Math.min(...c.map(p => p[1]));
  return c.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
const key = c => c.map(p => p.join()).join(';');
// The different ways a shape can lie: 1 for a box, 2 for a bar, 4 for a corner.
export function turns(c) {
  const k = key(c); let t = cache.get(k);
  if (t) return t;
  t = []; const seen = new Set();
  let q = norm(c);
  for (let i = 0; i < 4; i++) {
    const kk = key(q);
    if (!seen.has(kk)) {
      seen.add(kk);
      t.push(Object.assign(q, { w: Math.max(...q.map(p => p[0])) + 1, h: Math.max(...q.map(p => p[1])) + 1 }));
    }
    q = norm(q.map(([x, y]) => [-y, x]));
  }
  cache.set(k, t); return t;
}
export const base = (k, lv = 1) => MACHINES[k].lv[lv - 1].c;
// The ways a machine can lie. One with an arrow always has four, whatever its shape, because it matters which end is which:
// then every way also knows its tail square, its head square and where that looks.
export function ways(p) {
  if (p.cut || !arrow(p.k)) return turns(p.c);
  const k = p.k + p.lv; let t = cache.get(k); if (t) return t;
  const L = MACHINES[p.k].lv[p.lv - 1]; let c = L.c, [tail, head, dir] = L.at; t = [];
  for (let i = 0; i < 4; i++) {
    const mx = Math.min(...c.map(q => q[0])), my = Math.min(...c.map(q => q[1])), at = ([x, y]) => [x - mx, y - my], q = norm(c);
    t.push(Object.assign(q, { w: Math.max(...q.map(p => p[0])) + 1, h: Math.max(...q.map(p => p[1])) + 1, tail: at(tail), head: at(head), dir }));
    const spin = ([x, y]) => [-y, x]; c = c.map(spin); tail = spin(tail); head = spin(head); dir = spin(dir);
  }
  cache.set(k, t); return t;
}
export const cellsOf = p => { const t = ways(p); return t[p.r % t.length]; };
// Not working just now, and why does not matter here: jammed, frozen or locked.
export const halted = p => p.jam > 0 || p.ice > 0 || !!p.lock;
export const alike = (a, b) => a.k === b.k && a.lv === b.lv && a.lv < maxLv(a.k) && !a.cut && !b.cut && !(a.ice > 0 || b.ice > 0);
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Floor {
  // off: squares nobody can use just now
  constructor(w = 4, h = 4) {
    this.w = w; this.h = h;
    this.p = []; this.off = new Set();
    this.lids = []; this.lid = new Set(); // things lying on top, and the squares under them. A clone has none: plans look underneath
    this.ask = this.can = null; // who is coming, and how many pieces of each kind the crew can fire in a second. Then the floor is measured against that
  }
  clone() {
    const f = new Floor(this.w, this.h); f.p = this.p.map(p => ({ ...p }));
    f.off = new Set(this.off); f.merge = this.merge;
    f.ask = this.ask; f.can = this.can;
    f.tray = this.tray; return f;
  }
  get(id) { return this.p.find(p => p.id === id); }
  on() { return this.p.filter(p => p.at === 'floor'); }
  inTray() { return this.p.filter(p => p.at === 'tray'); }
  // Who lies where: an array with the machine in every square.
  map(skip) {
    const m = new Array(this.w * this.h).fill(null);
    for (const p of this.p) if (p.at === 'floor' && p !== skip) for (const [x, y] of cellsOf(p)) m[(p.y + y) * this.w + p.x + x] = p;
    return m;
  }
  inside(c, x, y) {
    return x >= 0 && y >= 0 && x + c.w <= this.w && y + c.h <= this.h && (!this.off.size && !this.lid.size || c.every(([a, b]) => !this.shut((y + b) * this.w + x + a)));
  }
  shut(i) { return this.off.has(i) || this.lid.has(i); }
  cover() { this.lid = new Set(this.lids.filter(q => q.on).flatMap(q => cellsOf(q).map(([a, b]) => (q.y + b) * this.w + q.x + a))); }
  // Everyone in the way of shape c at x, y. null if it would stick out.
  hits(m, c, x, y) {
    if (!this.inside(c, x, y)) return null; const o = [];
    for (const [a, b] of c) { const q = m[(y + b) * this.w + x + a]; if (q && !o.includes(q)) o.push(q); }
    return o;
  }
  clear(m, c, x, y) {
    if (!this.inside(c, x, y)) return false;
    for (const [a, b] of c) if (m[(y + b) * this.w + x + a]) return false; return true;
  }
  free(m = this.map()) {
    let n = 0; for (let i = 0; i < m.length; i++) if (!m[i] && !this.off.has(i)) n++;
    return n;
  }
  gaps(m = this.map()) {
    // the empty squares, in connected groups, biggest first
    const seen = new Set(), out = [];
    for (let i = 0; i < m.length; i++) {
      if (m[i] || seen.has(i) || this.off.has(i)) continue; const g = [], q = [i];
      seen.add(i);
      while (q.length) {
        const j = q.pop(), x = j % this.w, y = (j - x) / this.w; g.push([x, y]);
        for (const [a, b] of N4) {
          const u = x + a, v = y + b, k = v * this.w + u;
          if (u >= 0 && v >= 0 && u < this.w && v < this.h && !m[k] && !seen.has(k) && !this.off.has(k)) {
            seen.add(k); q.push(k);
          }
        }
      }
      out.push(g);
    }
    return out.sort((a, b) => b.length - a.length);
  }

  // ---------- what the floor makes ----------
  // For every machine: how fast, how many at a time, and hits a second. links: who helps whom.
  stats() {
    const m = this.map(), W = this.w, near = new Map(), links = [];
    for (let i = 0; i < m.length; i++) {
      const a = m[i]; if (!a) continue;
      const x = i % W;
      for (const j of [x + 1 < W ? i + 1 : -1, i + W < m.length ? i + W : -1]) {
        const b = j >= 0 && m[j]; if (!b || a === b) continue;
        const k = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id, y = (i - x) / W;
        if (!near.has(k)) near.set(k, { a, b, e: [] });
        near.get(k).e.push(j === i + 1 ? [x + 1, y + .5] : [x + .5, y + 1]);
      }
    }
    const per = new Map();
    for (const p of this.p) p.lock = p.at === 'floor' && this.off.size + this.lid.size > 0 && cellsOf(p).some(([a, b]) => this.shut((p.y + b) * W + p.x + a));
    for (const p of this.p) if (p.at === 'floor') per.set(p.id, { speed: 1, n: 1, rate: 0, by: 0 });
    for (const { a, b, e } of near.values()) for (const [h, g] of [[a, b], [b, a]]) {
      const H = MACHINES[h.k]; if (!helps(h.k) || !(makes(g.k) || arrow(g.k))) continue;
      const q = per.get(g.id), v = H.lv[h.lv - 1].k;
      links.push({ from: h, to: g, at: e[e.length >> 1] }); per.get(h.id).by++;
      if (halted(h)) continue;
      if (H.step) q.speed += v; if (H.twin) q.n += v;
    }
    let total = 0, made = 0;
    for (const p of this.p) {
      if (p.at !== 'floor' || !makes(p.k) || halted(p)) continue;
      const M = MACHINES[p.k], q = per.get(p.id);
      q.goes = TPS / M.base * q.speed;
      q.rate = q.goes * q.n * this.hit(p) * WORTH[M.make]; total += q.rate;
      made += q.goes * q.n;
    }
    if (this.ask) return this.real(m, per, links);
    const left = this.free(m), full = !left && !this.lid.size && !this.p.some(p => p.lock);
    return { per, links, left, full, base: total, total: total * (full ? FULL_TEMPO : 1), made };
  }
  // Where there are lines: goods may go through machines with an arrow first, and what counts is what they do to the ones who are coming.
  // base: the plain sum of all hits a second. total: what is really done to this horde by this crew.
  real(m, per, links) {
    const F = flow(this, m, per), left = this.free(m), full = !left && !this.lid.size && !this.p.some(p => p.lock), k = full ? FULL_TEMPO : 1;
    const st = { per, links, left, full, ...F };
    st.base = F.goods.reduce((a, q) => a + q.n * (q.d + q.fire) * WORTH[q.k], 0);
    st.made = F.goods.reduce((a, q) => a + q.n, 0);
    st.total = against(F.goods, this.ask, this.can) * k; return st;
  }
  // Where the next size of q would lie if nothing were in its way: as little on top of others as possible. For showing why it cannot.
  nearly(p, q) {
    const c = base(q.k, q.lv + 1), m = this.map(p), t0 = cellsOf(q); let b = null;
    for (let i = 0; i < m.length; i++) if (m[i] === q) m[i] = null;
    ways({ k: q.k, lv: q.lv + 1, c }).forEach((t, r) => {
      for (let y = 0; y + t.h <= this.h; y++) for (let x = 0; x + t.w <= this.w; x++) {
        const d = t.filter(([u, v]) => m[(y + v) * this.w + x + u]).length * 3 + Math.hypot(x + t.w / 2 - q.x - t0.w / 2, y + t.h / 2 - q.y - t0.h / 2);
        if (!b || d < b.d) b = { d, x, y, r, c };
      }
    });
    return b;
  }
  hit(p) { return (p.hit ?? MACHINES[p.k].lv[p.lv - 1].hit) * (p.sharp || 1); } // sharp: a card made it hit harder, and that stays when it joins
  rate() { return this.stats().total; }

  // ---------- what would happen if you let go here ----------
  // fx, fy: where the top left corner of the held shape hovers, in squares. Returns what a drop would do, or null for "back it goes".
  // A drop looks for the nearest place that is free. Only when the thumb has stayed over a machine on purpose (o.deep) does that one
  // make room, and the last machine that makes anything is never thrown out for one that makes nothing.
  // moves: what else has to go where. The view draws exactly this, and put() does exactly this.
  plan(p, fx, fy, o = {}) {
    const c = cellsOf(p), m = this.map(p), over = 1.5;
    const mx = this.w - c.w, my = this.h - c.h; if (mx < 0 || my < 0) return null;
    if (fx < -over || fy < -over || fx > mx + over || fy > my + .95) return null; // clearly off the floor
    const X = Math.min(mx, Math.max(0, fx)), Y = Math.min(my, Math.max(0, fy));
    let free = null, pair = null, swap = null, near = null, room;
    for (let y = 0; y <= my; y++) for (let x = 0; x <= mx; x++) {
      const d = Math.hypot(x - X, y - Y) - (o.keep && o.keep.x === x && o.keep.y === y ? .2 : 0);
      if (d > 1.75) continue; // further away than that is somewhere else
      const hit = this.hits(m, c, x, y), at = { x, y, r: p.r, cost: d };
      if (!hit) continue;
      if (!hit.length) {
        if (!free || d < free.cost) free = { type: 'free', moves: [], ...at };
        continue;
      }
      if (hit.some(q => q.ice > 0)) continue; // ice holds
      // Two alike join when one is let go right on top of the other; not quite on top only if there is nothing else that this could mean.
      // In a wave (o.fight) not if the bigger one, which has another shape, has no room: it would leave the floor in the middle of the
      // fight. They never change places: that would be nothing.
      const q = this.merge && hit.find(q => alike(p, q)), right = q && hit.length === 1 && d < .6 && Math.hypot(x - q.x, y - q.y) < 1.2;
      if (q) {
        const lay = (right ? !pair || d < pair.cost : d < 1.3 && !near) && this.grown(p, q, x, y);
        if (lay && (lay.at === 'floor' || !o.fight)) { const j = { type: 'merge', into: q, moves: [], lay, ...at }; if (right) pair = j; else near = j; }
        if (hit.length === 1) continue;
      }
      if (!o.deep || d > .85) continue;
      const cost = d + .15 * hit.length; if (swap && cost >= swap.cost) continue;
      room ??= (this.tray ?? TRAY) - this.p.filter(q => q.at === 'tray' && q !== p).length;
      const mv = this.aside(p, c, x, y, hit, m, room);
      if (mv && !this.stops(p, mv)) swap = { type: 'swap', moves: mv, ...at, cost };
    }
    if (pair && (!free || pair.cost < free.cost)) return pair;
    if (swap && (!free || free.cost > .5)) return swap;
    return free || near;
  }
  // Would this leave the floor with nothing that makes anything?
  stops(p, moves) {
    if (makes(p.k)) return false;
    const out = new Set(moves.filter(v => v.at === 'tray').map(v => v.p));
    return out.size > 0 && !this.p.some(q => q.at === 'floor' && makes(q.k) && !out.has(q));
  }
  // Those in the way move over: a step to the side if there is room, else where the held one came from, else into the tray.
  aside(p, c, x, y, hit, m, room) {
    const g = m.slice(), out = [];
    for (let i = 0; i < g.length; i++) if (hit.includes(g[i])) g[i] = null;
    for (const [a, b] of c) g[(y + b) * this.w + x + a] = p;
    const home = p.from?.at === 'floor' ? turnAt(p, p.from) : null;
    for (const q of hit.slice().sort((a, b) => b.c.length - a.c.length)) {
      const T = ways(q), cq = cellsOf(q), ox = q.x + cq.w / 2, oy = q.y + cq.h / 2;
      let b = null;
      T.forEach((t, r) => {
        for (let v = 0; v + t.h <= this.h; v++) for (let u = 0; u + t.w <= this.w; u++) {
          const cx = u + t.w / 2, cy = v + t.h / 2, same = r === q.r % T.length, step = Math.hypot(cx - ox, cy - oy), back = home ? Math.hypot(cx - home[0], cy - home[1]) : 9;
          const d = Math.min(same ? step : 9, back + (same ? 0 : .5));
          if (d > 1.3 || (b && d >= b.d) || !this.clear(g, t, u, v)) continue;
          b = { d, x: u, y: v, r, t };
        }
      });
      if (b) {
        for (const [a, e] of b.t) g[(b.y + e) * this.w + b.x + a] = q;
        out.push({ p: q, at: 'floor', x: b.x, y: b.y, r: b.r });
      }
        else {
        if (--room < 0) return null; out.push({ p: q, at: 'tray' });
      }
    }
    return out;
  }
  // Where the next size lies once two are pushed together: over the two of them if it can, else at the nearest place that is free, else in the tray.
  grown(p, q, x, y) {
    const c = base(q.k, q.lv + 1), m = this.map(p), T = ways({ k: q.k, lv: q.lv + 1, c }), t0 = cellsOf(q), cx = q.x + t0.w / 2, cy = q.y + t0.h / 2;
    for (let i = 0; i < m.length; i++) if (m[i] === q) m[i] = null;
    let b = null;
    T.forEach((t, r) => {
      for (let v = 0; v + t.h <= this.h; v++) for (let u = 0; u + t.w <= this.w; u++) {
        const d = Math.hypot(u + t.w / 2 - cx, v + t.h / 2 - cy) + r * .01;
        if ((!b || d < b.d) && this.clear(m, t, u, v)) b = { d, x: u, y: v, r };
      }
    });
    return b ? { at: 'floor', x: b.x, y: b.y, r: b.r, c } : { at: 'tray', c, r: 0 };
  }
  // Do what plan() said. Returns the machine that lies there afterwards.
  put(p, q) {
    if (q.type === 'merge') {
      const o = q.into; this.p.splice(this.p.indexOf(p), 1);
      o.lv++; o.c = base(o.k, o.lv);
      o.r = q.lay.r; delete o.hit;
      o.jam = 0; if (p.sharp > (o.sharp || 1)) o.sharp = p.sharp;
      Object.assign(o, q.lay.at === 'floor' ? { at: 'floor', x: q.lay.x, y: q.lay.y } : { at: 'tray' });
      return o;
    }
    for (const v of q.moves) Object.assign(v.p, v.at === 'floor' ? { at: 'floor', x: v.x, y: v.y, r: v.r } : { at: 'tray' });
    Object.assign(p, { at: 'floor', x: q.x, y: q.y, r: q.r }); return p;
  }
  // A quarter turn where it lies. It may shuffle one square over to make room, and skips a turn that cannot be done.
  // Turns one after another go round the point where the first began: otherwise four taps would walk it across the floor.
  turned(p) {
    const T = ways(p), n = T.length; if (n < 2) return null;
    const c = cellsOf(p), m = this.map(p), pin = p.pin?.at === [p.x, p.y, p.r].join() ? p.pin : { x: p.x + c.w / 2, y: p.y + c.h / 2 };
    for (let i = 1; i < n; i++) {
      const r = (p.r + i) % n, t = T[r]; let b = null;
      for (let y = 0; y + t.h <= this.h; y++) for (let x = 0; x + t.w <= this.w; x++) {
        const d = Math.hypot(x + t.w / 2 - pin.x - .01, y + t.h / 2 - pin.y - .02);
        if (d < 1.2 && (!b || d < b.d) && this.clear(m, t, x, y)) b = { d, x, y, r };
      }
      if (b) return { ...b, pin: { x: pin.x, y: pin.y, at: [b.x, b.y, b.r].join() } };
    }
    return null;
  }
  // First place a shape fits as things are. Used for "is there room at all".
  fits(c, m = this.map()) {
    const T = turns(c);
    for (let r = 0; r < T.length; r++) for (let y = 0; y + T[r].h <= this.h; y++) for (let x = 0; x + T[r].w <= this.w; x++) if (this.clear(m, T[r], x, y)) return { x, y, r };
    return null;
  }
}
const turnAt = (p, f) => {
  const T = ways(p), t = T[f.r % T.length]; return [f.x + t.w / 2, f.y + t.h / 2];
};

// ---------- looking for better floors ----------
// Can all these shapes lie on the floor together? Returns places, or null. Gives up after a while: "not that I can see".
export function pack(f, list, budget = 4000) {
  const W = f.w, n = W * f.h, g = new Array(n).fill(0); f.off.forEach(i => g[i] = -1);
  const todo = list.slice().sort((a, b) => b.c.length - a.c.length), need = todo.reduce((a, p) => a + p.c.length, 0), room = g.filter(v => !v).length;
  if (need > room) return null;
  let spare = room - need, left = budget; const out = new Map();
  const go = i => {
    // fill the first open square with something, or leave it open while there are squares to spare
    if (--left < 0) return false; if (out.size === todo.length) return true;
    while (i < n && g[i]) i++; if (i >= n) return false;
    const x = i % W, y = (i - x) / W, tried = new Set();
    for (const p of todo) {
      if (out.has(p) || tried.has(p.k + p.lv + p.c.length)) continue;
      if (!p.cut) tried.add(p.k + p.lv + p.c.length);
      const T = ways(p);
      for (let r = 0; r < T.length; r++) {
        const t = T[r], ax = x - t[0][0], ay = y;
        if (ax < 0 || ax + t.w > W || ay + t.h > f.h || t.some(([a, b]) => g[(ay + b) * W + ax + a])) continue;
        for (const [a, b] of t) g[(ay + b) * W + ax + a] = 1;
        out.set(p, { x: ax, y: ay, r }); if (go(i + 1)) return true; if (left < 0) return false; // looked long enough
        out.delete(p); for (const [a, b] of t) g[(ay + b) * W + ax + a] = 0;
      }
    }
    if (spare > 0) {
      spare--; g[i] = 2;
      if (go(i + 1)) return true; g[i] = 0;
      spare++;
    }
    return false;
  };
  return go(0) ? out : null;
}
// What would be left if everything alike were joined. Changes the floor it is given, so give it a clone.
export function joinAll(f) {
  for (let again = true; again;) {
    again = false;
    for (const p of f.p) {
      const q = f.p.find(q => q !== p && alike(p, q)); if (!q) continue;
      f.p.splice(f.p.indexOf(p), 1); q.lv++;
      q.c = base(q.k, q.lv); q.at = 'tray';
      again = true; break;
    }
  }
}
// The best floor a search can find with these machines (they may all move). Same rng, same answer.
export function search(f, rng, o) { const g = searching(f, rng, o); let q; do q = g.next(); while (!q.done); return q.value; }
// The same a little at a time: it says how many floors it has looked at since the last time.
export function* searching(f, rng, o = {}) {
  const work = f.clone(), mine = work.p.filter(p => p.at === 'floor' || p.at === 'tray');
  let best = null; const worth = o.worth || (f => f.rate()), score = () => worth(work) + work.on().length * .02;
  for (let run = 0; run < (o.runs ?? 6); run++) {
    if (run || o.fresh) for (const p of mine) p.at = 'tray';
    const lay = (p, q) => Object.assign(p, { at: 'floor', x: q.x, y: q.y, r: q.r });
    if (run % 2 && mine.length) {
      const s = pack(work, mine, 1500); if (s) for (const [p, q] of s) lay(p, q);
    }
    let cur = score(), T = o.hot ?? 1.2; const N = o.steps ?? 500;
    for (let i = 0; i < N; i++) {
      if (i % 8 === 0) yield 8;
      T *= .992; const p = rng.pick(mine), was = mine.map(q => [q, q.at, q.x, q.y, q.r]);
      p.at = 'tray'; const t = ways(p), r = Math.floor(rng.n() * t.length), c = t[r];
      if (c.w > work.w || c.h > work.h) { undo(was); continue; }
      const x = rng.i(0, work.w - c.w), y = rng.i(0, work.h - c.h), m = work.map(), hit = work.hits(m, c, x, y);
      if (!hit) { undo(was); continue; }
      for (const q of hit) q.at = 'tray'; lay(p, { x, y, r });
      for (const q of [...hit, ...mine.filter(q => q.at === 'tray' && !hit.includes(q))]) {
        const spots = places(work, q); if (spots.length) lay(q, rng.pick(spots));
      }
      const v = score();
      if (v >= cur || rng.n() < Math.exp((v - cur) / Math.max(.02, T))) cur = v; else {
        undo(was); continue;
      }
      if (!best || cur > best.v + 1e-9) best = { v: cur, rate: worth(work), at: mine.map(q => ({ id: q.id, at: q.at, x: q.x, y: q.y, r: q.r })) };
    }
    if (!best || cur > best.v) best = { v: cur, rate: worth(work), at: mine.map(q => ({ id: q.id, at: q.at, x: q.x, y: q.y, r: q.r })) };
  }
  return best;
}
const undo = w => { for (const [q, at, x, y, r] of w) Object.assign(q, { at, x, y, r }); };
export function places(f, p, m = f.map(p)) {
  const T = ways(p), o = [];
  T.forEach((t, r) => {
    for (let y = 0; y + t.h <= f.h; y++) for (let x = 0; x + t.w <= f.w; x++) if (f.clear(m, t, x, y)) o.push({ x, y, r });
  });
  return o;
}

// ---------- a machine cut to the last gap ----------
// Looks at the gaps this floor really has and returns the shape that would close them all: straight away if the gaps are one piece,
// otherwise after moving a machine or two. So "the last awkward piece" fits for everybody, however they built.
// moves counts the machines that have to change places first. null: no such shape was found.
export function lastPiece(f, rng, min = 3, max = 6) {
  const g = f.clone(), all = g.p.filter(p => p.at === 'floor' || p.at === 'tray'), loose = all.filter(p => p.at === 'tray'), k = f.w * f.h - f.off.size - all.reduce((a, p) => a + p.c.length, 0);
  if (k < min || k > max) return null;
  const one = () => { const q = g.gaps(); return q.length === 1 && q[0].length === k ? norm(q[0]) : null; };
  if (!loose.length) { const c = one(); if (c) return { c, moves: 0 }; }
  const home = all.map(p => [p, p.at, p.x, p.y, p.r]), reset = () => {
    for (const [p, at, x, y, r] of home) Object.assign(p, { at, x, y, r });
  };
  let b = null;
  const weigh = n => {
    const c = one(); if (!c) return;
    let v = n;
    for (const [p, at, x, y, r] of home) if (at === 'floor' && (p.x !== x || p.y !== y || p.r !== r)) v += .1 * Math.hypot(p.x - x, p.y - y) + (p.r !== r ? .05 : 0);
    if (!b || v < b.v) b = { c, v, moves: n };
  };
  // one machine, every place it could go
  if (!loose.length) for (const p of all) {
    for (const q of places(g, p)) { Object.assign(p, q); weigh(1); }
    reset();
  }
  for (let n = loose.length ? 0 : 2; !b && n < 4 && n <= all.length; n++) for (let i = 0; i < 500; i++) {
    // two or three at random
    const mv = [...loose, ...rng.shuffle(all.filter(p => !loose.includes(p))).slice(0, n)];
    for (const p of mv) p.at = 'tray';
    if (mv.every(p => {
      const L = places(g, p); if (!L.length) return false;
      Object.assign(p, { at: 'floor' }, rng.pick(L)); return true;
    })) weigh(n + loose.length);
    reset();
  }
  return b;
}
// How to get everything that is still in the tray onto the floor, touching as little as possible. A list of places in the order to do them,
// or null. For the drawn hand, when somebody is stuck, and for the bots.
export function solve(f, rng) {
  const g = f.clone(), loose = g.p.filter(p => p.at !== 'floor'), on = g.on();
  if (!loose.length) return null;
  const home = g.p.map(p => [p, p.at, p.x, p.y, p.r]), reset = () => {
    for (const [p, at, x, y, r] of home) Object.assign(p, { at, x, y, r });
  };
  const lay = L => L.every(p => {
    const c = places(g, p); if (!c.length) return false;
    Object.assign(p, { at: 'floor' }, rng.pick(c)); return true;
  });
  for (let n = 0; n <= Math.min(3, on.length); n++) for (let i = 0; i < [40, 260, 700, 900][n]; i++) {
    const mv = rng.shuffle(on.slice()).slice(0, n);
    for (const p of [...mv, ...loose]) p.at = 'tray';
    if (lay(rng.shuffle([...mv, ...loose]).sort((a, b) => b.c.length - a.c.length))) {
      const out = [...mv, ...loose].map(p => ({ id: p.id, x: p.x, y: p.y, r: p.r }));
      reset(); return out;
    }
    reset();
  }
  const all = pack(f, f.p, 20000);
  return all && [...all].map(([q, s]) => ({ id: q.id, ...s })).filter(s => {
    const q = f.get(s.id);
    return q.at !== 'floor' || q.x !== s.x || q.y !== s.y || q.r !== s.r;
  });
}
export const WORTH = { shot: 1, bolt: 1.6, pie: 2.2 }; // a bolt goes through more than one, a pie lands on several
