// Everything that is on its way: goods on the belt, goods going from machine to machine and changing there, what waits in front of a
// machine that is too slow, and the line that a drop or a turn would make.
import { Crowd } from './base.js';
import { FULL_TEMPO, arrow, makes } from '../sim/mill_data.js';
import { cellsOf, halted } from '../sim/mill_floor.js';
import { PASS } from '../sim/mill_lines.js';
import { goodsGeo } from './mill_models.js';
import { crateGeo, barrelGeo, flameGeo, route, fireplace } from './mill_arrow_models.js';

const LID = { shot: 0xffd27a, bolt: 0xb9e08a, pie: 0xffffff }, FIRE = 0xff8a2a, LINE = 0xffe08a, BAD = 0xff7a9c, ME = 0xfff4d8;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], HOP = .3; // seconds from a maker to the belt
export class Goods {
  constructor(v) {
    this.v = v; this.sets = {}; this.trips = [];
    this.flames = new Crowd(v.G, flameGeo(), 160, { cast: false, mat: { glow: 1.5 } });
  }
  set(k) {
    let c = this.sets[k]; if (c) return c;
    c = this.sets[k] = new Crowd(this.v.G, k === 'crate' ? crateGeo() : k === 'barrel' ? barrelGeo() : goodsGeo[k](), 240, { cast: false }); c.begin(); return c;
  }
  // One piece, wherever it is just now, in the coordinates of the factory.
  piece(q, x, y, z, r = 0, s = 1, hot = 0) {
    if (q.crate === 2) this.set('barrel').put(x, y + .12, z, r, s * 1.1, 0xffffff, hot); else if (q.crate) this.set('crate').put(x, y, z, r, s * 1.05, LID[q.k], hot); else this.set(q.k).put(x, y, z, r, s * (q.d > 2 ? 1.4 : 1.12), 0xffffff, hot);
    if (q.fire > 0) { const t = this.v.time * 13 + x * 9 + z * 7; this.flames.put(x, y + .05, z, t, s * (1 + .2 * Math.sin(t)), FIRE, .1, 1.1 + .25 * Math.sin(t * 1.7)); }
  }
  // From the hole of p to the tip of its nose.
  lane(p) {
    const c = cellsOf(p), L = route(c).map(([a, b]) => [p.x + a + .5, p.y + b + .5]), n = L[L.length - 1];
    L.push([n[0] + c.dir[0] * .6, n[1] + c.dir[1] * .6]); return L;
  }
  hole(p) { const t = cellsOf(p).tail; return [p.x + t[0] + .5, p.y + t[1] + .5]; }
  into(e) {
    if (this.trips.length > 80 || e.a.at !== 'floor' || e.p.at !== 'floor') return;
    const to = this.hole(e.a); let L;
    if (arrow(e.p.k)) L = [...this.lane(e.p), to]; else {
      const from = cellsOf(e.p).map(([a, b]) => [e.p.x + a + .5, e.p.y + b + .5]).sort((a, b) => Math.hypot(a[0] - to[0], a[1] - to[1]) - Math.hypot(b[0] - to[0], b[1] - to[1]))[0];
      L = [from, to];
    }
    this.trips.push({ q: { ...e.q }, L, t: 0, T: .13 + .09 * L.length });
  }
  begin() { for (const c of Object.values(this.sets)) c.begin(); this.flames.begin(); }
  end() { for (const c of Object.values(this.sets)) c.end(); this.flames.end(); }
  // ---------- the belt ----------
  belt() {
    const v = this.v, s = v.s, f = s.floor, B = s.belt, S1 = v.slats, half = f.w / 2;
    // cut the corners a little: goods swing round, they do not snap
    const U = u => {
      const a = B.at(u - .22), b = B.at(u + .22);
      return [(a[0] + b[0]) / 2 - half, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1])];
    };
    S1.begin();
    for (let i = 0; i < B.n; i++) {
      const [x, z, r] = U(B.u(i)), q = B.slots[i];
      S1.put(x, -.035, z, r, 1, s.st.full ? 0xa07a3a : v.LK.slat);
      if (!q) continue;
      let px = x, pz = z, up = 0, turn = r + Math.PI; const w = q.air > 0 && f.get(q.sx);
      if (w && w.at === 'floor' && arrow(w.k)) {
        // along the lane, out at the nose, and over to its place
        const a = 1 - q.air / PASS, [lx, lz, lr] = along(this.lane(w), Math.min(1, a / .6)), u = Math.max(0, (a - .6) / .4);
        px = (lx - half) * (1 - u) + x * u; pz = lz * (1 - u) + z * u; up = .52 * (1 - u) + Math.sin(u * Math.PI) * .5; if (!u) turn = lr;
      } else if (w) { const a = Math.min(1, q.air / HOP), o = v.disp(w); px += (o.x - half - x) * a; pz += (o.z - z) * a; up = Math.sin(a * Math.PI) * .9; }
      const n = Math.min(4, q.n);
      for (let j = 0; j < n; j++) {
        const o = (j - (n - 1) / 2) * .19;
        this.piece(q, px + Math.cos(r) * o, .08 + up, pz - Math.sin(r) * o, turn, 1, up ? .05 : 0);
      }
    }
    S1.end();
  }
  // ---------- from machine to machine ----------
  under(dt) {
    const half = this.v.s.floor.w / 2, k = this.v.s.tempo(); let j = 0;
    for (const o of this.trips) {
      o.t += dt * k; if (o.t >= o.T) continue; this.trips[j++] = o;
      const u = o.t / o.T, [x, z, r] = along(o.L, u), n = Math.min(3, o.q.n);
      for (let i = 0; i < n; i++) this.piece(o.q, x - half + (i - (n - 1) / 2) * .17, .6 + Math.sin(u * Math.PI) * .3, z, r);
    }
    this.trips.length = j;
  }
  // What lies in the hole, what the crate has in it so far, and who makes whom wait.
  waiting() {
    const v = this.v, s = v.s, f = s.floor, half = f.w / 2, slow = new Set(), said = []; this.idle = new Set();
    for (const p of f.p) if (p.at === 'floor' && arrow(p.k)) {
      const q = s.st.per.get(p.id), [x, z] = this.hole(p), d = v.disp(p), y = .62; if (!q) continue;
      const late = halted(p) || (q.load > 0 && q.pass < .93); if (late) slow.add(p);
      if (p.k === 'kiln') this.hearth(p, d);
      let n = 0; const lay = (g, m) => { for (let i = 0; i < m && n < 6; i++, n++) this.piece(g, x - half + (n % 3 - 1) * .16, y + (n > 2 ? .13 : 0), z + (n > 2 ? .03 : 0), Math.PI, .82); };
      for (const k in p.part || {}) lay({ k, d: p.part[k].d / p.part[k].n, fire: p.part[k].fire }, p.part[k].n);
      if (late) for (const g of p.box || []) lay(g, g.n);
      if (!halted(p) && late && !v.hand.held) { // the slow one says so itself, and it shakes
        d.wob = Math.max(d.wob, .35); const a = v.centre(p, 1.1 + .05 * Math.sin(v.time * 9)); v.labels.text('SLOW', a.x, a.y, a.z, .34, BAD); said.push(v.onScreen(p)); // beside the hole, so that the pile in it can be seen
      }
    }
    // whoever stands behind a slow one, or behind one that waits itself, waits
    const waits = p => (p.to || []).some(a => slow.has(a) || (arrow(a.k) && a !== p && !a.seen && (a.seen = 1, waits(a))));
    if (slow.size) for (const p of f.p) if (p.at === 'floor' && !slow.has(p) && !halted(p) && (makes(p.k) || arrow(p.k))) {
      const w = waits(p); for (const a of f.p) a.seen = 0; if (!w) continue;
      this.idle.add(p);
      // over the one of its squares that is clear of what the others say; if there is none, the word is left out
      const c = cellsOf(p), at = c.map(([a, b]) => [p.x + a + .5, p.y + b + .5]), clear = ([x, y]) => { const q = v.toPx(x, y, .9); return said.every(o => Math.abs(o.x - q.x) > v.px.cell * 1.25 || Math.abs(o.y - q.y) > v.px.cell * .5); };
      const [x, y] = [[p.x + c.w / 2, p.y + c.h / 2], ...at].find(clear) || []; if (x == null) continue;
      said.push(v.toPx(x, y, .9)); const a = v.world(x, .95, y); v.labels.text('waits', a.x, a.y, a.z, .32, ME);
    }
  }
  hearth(p, d) {
    const c = cellsOf(p), [a, b] = fireplace(c), on = !halted(p), half = this.v.s.floor.w / 2, t = this.v.time;
    const x = d.x - half + (a + .5 - c.w / 2) * d.s, z = d.z + (b + .5 - c.h / 2) * d.s, k = on ? .8 + .5 * (d.kick || 0) : .4;
    for (const i of [-1, 1]) this.flames.put(x + i * .13 * d.s, d.y + .56 * d.s, z + i * .06, t * 5 + i, d.s * k * (1 + .15 * Math.sin(t * 11 + i)), i < 0 ? 0xffb347 : 0xff7a2e, .1, 1.2);
  }
  // ---------- who feeds whom ----------
  // Three little arrows over the edge at x, y, going dx, dy.
  chase(x, y, dx, dy, big, col, up) {
    const v = this.v, half = v.s.floor.w / 2;
    for (let j = 0; j < 3; j++) {
      const u = (v.time * 1.7 + j / 3) % 1, q = u - .5;
      v.chev.put(x - half + dx * q * .8, up, y + dy * q * .8, dx ? (dx > 0 ? 0 : Math.PI) : (dy > 0 ? -Math.PI / 2 : Math.PI / 2), big * Math.min(1, 4 * u, 4 * (1 - u)), col);
    }
  }
  // st: a forecast, f: the floor it is about, mine: the machine somebody has in hand or has just turned; then its whole line is shown.
  links(st, f, mine, up = .66) {
    const m = f.map(), line = mine && this.lineOf(st, f, mine), blink = this.v.time % .8 < .5;
    for (const a of f.p) {
      if (a.at !== 'floor' || !arrow(a.k)) continue;
      const c = cellsOf(a), [hx, hy] = this.hole(a), on = line?.has(a), big = on ? 2.1 : 1.3, free = []; let fed = 0;
      for (const [dx, dy] of N4) {
        const x = Math.floor(hx + dx), y = Math.floor(hy + dy), q = x >= 0 && y >= 0 && x < f.w && y < f.h && m[y * f.w + x];
        const gives = q && q !== a && st.per.get(q.id)?.to?.includes(a) && (!arrow(q.k) || (q.x + cellsOf(q).head[0] === x && q.y + cellsOf(q).head[1] === y));
        if (gives) { fed++; this.chase(hx + dx / 2, hy + dy / 2, -dx, -dy, big, LINE, up); } else if (q !== a && x >= 0 && y >= 0 && x < f.w && y < f.h) free.push([dx, dy]);
      }
      if (!mine) continue;
      // nothing goes in yet: this is where it wants something
      if (!fed && blink) for (const [dx, dy] of free) this.chase(hx + dx * .62, hy + dy * .62, -dx, -dy, on ? 1.9 : 1.4, on ? BAD : ME, up);
      if (on && !st.per.get(a.id).to?.length) this.chase(a.x + c.head[0] + .5 + c.dir[0] * .85, a.y + c.head[1] + .5 + c.dir[1] * .85, ...c.dir, 2.1, LINE, up);
    }
    if (line) this.product(st, f, line, mine, up);
  }
  // Everybody in the same line as p: on from here, and whoever feeds one of those.
  lineOf(st, f, p) {
    const to = q => st.per.get(q.id)?.to || [], L = new Set([p]);
    for (const q of L) for (const a of to(q)) L.add(a);
    for (const q of L) if (arrow(q.k)) for (const b of f.p) if (to(b).includes(q)) L.add(b);
    return L;
  }
  // What comes out at the end of it, and how many every second.
  product(st, f, line, mine, up) {
    const v = this.v, half = f.w / 2, k = st.full ? FULL_TEMPO : 1;
    for (const p of line) if (p !== mine && makes(p.k)) v.outline(cellsOf(p), p.x, p.y, LINE, 0, .55);
    for (const a of line) {
      const G = arrow(a.k) ? st.goods.filter(g => g.last === a.id) : [], n = G.reduce((q, g) => q + g.n, 0) * k; if (!n) continue;
      const g = G.sort((a, b) => b.n - a.n)[0], c = cellsOf(a), x = a.x + c.head[0] + .5 + c.dir[0], y = a.y + c.head[1] + .5 + c.dir[1];
      this.piece(g, x - half, up, y, Math.PI, 1.5, .1);
      const w = v.world(Math.min(f.w - .1, Math.max(.1, x)), up + .1, y + .46); // over the belt at the side it would be cut off by the edge of the screen
      v.labels.text((n < 9.95 ? Math.round(n * 10) / 10 : Math.round(n)) + '/s', w.x, w.y, w.z, .42, LINE);
    }
  }
}
// The point at u (0 to 1) of a path, and which way it goes there.
export function along(L, u) {
  const D = [0]; for (let i = 1; i < L.length; i++) D.push(D[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
  const d = u * D[D.length - 1]; let i = 1; while (i < L.length - 1 && D[i] < d) i++;
  const [a, b] = [L[i - 1], L[i]], k = Math.min(1, Math.max(0, (d - D[i - 1]) / Math.max(1e-6, D[i] - D[i - 1])));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI];
}
