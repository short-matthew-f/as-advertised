// The Dark House, the building: rooms, walls, doors, furniture, and how anyone finds their way through it.
import { clamp } from '../core/rng.js';
export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const FACE = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // which way furniture looks: down, right, up, left
const WALL = 1, DOOR = 2; // edge values: 0 nothing, 1 wall, 2 + i the door with index i
const queue = new Int16Array(4096);

export class HouseMap {
  // ---------- rooms ----------
  layout(r, names, tries = 0) {
    const { W, H } = this;
    let rs = [{ x: 0, y: 0, w: W, h: H }], guard = 0;
    while (rs.length < this.nRooms && guard++ < 200) {
      rs.sort((a, b) => b.w * b.h - a.w * a.h);
      const k = r.chance(.8) ? 0 : Math.min(1, rs.length - 1), a = rs[k];
      const v = a.w > a.h * 1.1 ? 1 : a.h > a.w * 1.1 ? 0 : r.chance(.5) ? 1 : 0, L = v ? a.w : a.h;
      if (L < 8) { if (guard > 150) break; continue; }
      const c = r.i(4, L - 4);
      rs.splice(k, 1);
      if (v) rs.push({ x: a.x, y: a.y, w: c, h: a.h }, { x: a.x + c, y: a.y, w: a.w - c, h: a.h });
      else rs.push({ x: a.x, y: a.y, w: a.w, h: c }, { x: a.x, y: a.y + c, w: a.w, h: a.h - c });
    }
    // The hall is at the bottom, by the front door. The rest are numbered on the way up.
    rs.sort((a, b) => (b.y + b.h) - (a.y + a.h) || Math.abs(a.x + a.w / 2 - W / 2) - Math.abs(b.x + b.w / 2 - W / 2));
    this.rooms = rs.map((q, i) => ({ ...q, i, type: i ? names[(i - 1) % names.length] : 'hall', done: !i, on: !i, glow: i ? 0 : 1, need: 0, put: 0, links: [], seen: !i, fail: 1e9, fx: { x: q.x + q.w / 2, y: q.y + q.h / 2 } }));
    if (!this.openings(r) && tries < 60) return this.layout(r, names, tries + 1);
    this.roomAt = new Int8Array(W * H).fill(-1);
    for (const q of this.rooms) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) this.roomAt[y * W + x] = q.i;
    this.edges();
  }
  // Walls between neighbours, and enough doors to join every room plus a few extra ways round.
  openings(r) {
    const { W, H } = this, R = this.rooms, cand = [];
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j];
      if (a.x + a.w === b.x || b.x + b.w === a.x) { const c = a.x + a.w === b.x ? b.x : a.x, y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h); if (y1 - y0 >= 1) cand.push({ i, j, v: 1, c, a: y0, b: y1 }); }
      if (a.y + a.h === b.y || b.y + b.h === a.y) { const c = a.y + a.h === b.y ? b.y : a.y, x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w); if (x1 - x0 >= 1) cand.push({ i, j, v: 0, c, a: x0, b: x1 }); }
    }
    const par = R.map((_, i) => i), find = i => par[i] === i ? i : par[i] = find(par[i]);
    let extra = Math.floor(R.length / 3) + 1;
    this.walls = []; this.doors = [];
    for (const c of r.shuffle(cand)) {
      let door = false;
      if (c.b - c.a >= 3) { if (find(c.i) !== find(c.j)) { par[find(c.i)] = find(c.j); door = true; } else if (extra > 0) { extra--; door = true; } }
      if (!door) { this.walls.push({ v: c.v, c: c.c, a: c.a, b: c.b }); continue; }
      const m = c.b - c.a > 4 ? 1 : 0, at = r.i(c.a + m, c.b - 2 - m);
      this.doors.push({ v: c.v, c: c.c, a: at, b: at + 2, i: c.i, j: c.j, n: this.doors.length, st: 0, hp: 1, tough: 1, lock: 0, push: 0, by: 0 }); // st: 0 open, 1 shut, 2 in pieces
      R[c.i].links.push(c.j); R[c.j].links.push(c.i);
      this.walls.push({ v: c.v, c: c.c, a: c.a, b: at }, { v: c.v, c: c.c, a: at + 2, b: c.b });
    }
    this.walls = this.walls.filter(w => w.b - w.a > .01);
    this.walls.push({ v: 1, c: 0, a: 0, b: H, out: 1 }, { v: 1, c: W, a: 0, b: H, out: 1 }, { v: 0, c: 0, a: 0, b: W, out: 1 }, { v: 0, c: H, a: 0, b: W, out: 1 });
    return new Set(R.map((_, i) => find(i))).size === 1;
  }
  edges() {
    const { W, H } = this;
    this.EV = new Uint8Array((W + 1) * H); this.EH = new Uint8Array(W * (H + 1));
    const set = (q, val) => { for (let k = Math.floor(q.a); k < q.b; k++) if (q.v) this.EV[k * (W + 1) + q.c] = val; else this.EH[q.c * W + k] = val; };
    for (const w of this.walls) set(w, WALL);
    for (const D of this.doors) set(D, DOOR + D.n);
  }
  edge(x, y, n) { return n === 0 ? this.EV[y * (this.W + 1) + x + 1] : n === 1 ? this.EV[y * (this.W + 1) + x] : n === 2 ? this.EH[(y + 1) * this.W + x] : this.EH[y * this.W + x]; }

  // ---------- furniture ----------
  furnish(r) {
    const { W, H, d } = this, res = new Uint8Array(W * H);
    const mark = (x, y) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) res[y * W + x] = 1; };
    for (const D of this.doors) for (let k = D.a; k < D.b; k++) for (let q = -2; q < 2; q++) D.v ? mark(D.c + q, k) : mark(k, D.c + q);
    const hall = this.rooms[0];
    for (let q = -1; q <= 1; q++) for (let k = 1; k < 4; k++) mark(hall.x + hall.w / 2 + q, H - k);
    this.solid = new Uint8Array(W * H); this.stuff = []; this.boxes = [];
    for (const q of this.rooms) for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) mark(q.fx.x + a + .5, q.fx.y + b + .5);
    const spotsOf = q => { const s = []; for (let x = q.x; x < q.x + q.w; x++) s.push([x, q.y, 0], [x, q.y + q.h - 1, 2]); for (let y = q.y + 1; y < q.y + q.h - 1; y++) s.push([q.x, y, 1], [q.x + q.w - 1, y, 3]); return r.shuffle(s); };
    // One place per room where the fuse box could hang. Which one it is gets decided when the lights go.
    for (const q of this.rooms) {
      const s = spotsOf(q).filter(([x, y]) => !res[y * W + x]).sort((a, b) => (a[2] === 2 ? 2 : a[2] ? 1 : 0) - (b[2] === 2 ? 2 : b[2] ? 1 : 0))[0];
      if (!s) continue;
      const [x, y, f] = s;
      mark(x, y); mark(x + FACE[f][0], y + FACE[f][1]);
      this.boxes.push({ x: x + .5, y: y + .5, f, room: q.i });
    }
    const put = (k, x, y, f, q) => { res[y * W + x] = 1; this.solid[y * W + x] = 1; const s = { k, x: x + .5, y: y + .5, f, room: q.i, open: 0 }; this.stuff.push(s); return s; };
    for (const q of this.rooms) {
      const want = { drawer: Math.max(1, Math.round(q.w * q.h / (d < 1 ? 19 : 14))), wardrobe: q.i ? 1 : 0, deco: 2 };
      for (const [x, y, f] of spotsOf(q)) {
        if (res[y * W + x]) continue;
        const k = want.drawer > 0 ? 'drawer' : want.wardrobe > 0 ? 'wardrobe' : want.deco > 0 ? 'deco' : null;
        if (!k) break;
        const fx = x + FACE[f][0], fy = y + FACE[f][1];
        if (k !== 'deco') { if (this.solid[fy * W + fx]) continue; res[fy * W + fx] = 1; }
        want[k]--;
        put(k === 'deco' ? r.pick(['shelf', 'plant', 'chair', 'crate']) : k, x, y, f, q);
      }
      if (q.w * q.h > 26 && r.chance(.6)) this.table(r, q, res);
    }
    this.res = res;
  }
  table(r, q, res) {
    const { W } = this, x = q.x + r.i(1, q.w - 3), y = q.y + r.i(1, q.h - 3), c = [[0, 0], [1, 0], [0, 1], [1, 1]];
    if (c.some(([a, b]) => res[(y + b) * W + x + a])) return;
    for (const [a, b] of c) { res[(y + b) * W + x + a] = 1; this.solid[(y + b) * W + x + a] = 1; }
    this.stuff.push({ k: 'table', x: x + 1, y: y + 1, big: 1, room: q.i });
  }
  front(s) { return [s.x + FACE[s.f][0], s.y + FACE[s.f][1]]; }
  // Everything you may need must be reachable on foot from the front door. Shut doors do not count: you can always open one.
  sound() {
    const hall = this.rooms[0], D = this.flow(hall.x + hall.w / 2, this.H - 1.2), W = this.W;
    const at = (x, y, room) => { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < W && y < this.H && D[y * W + x] >= 0 && this.roomAt[y * W + x] === room; };
    const lamp = q => { const { x, y } = q.fx; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (at(x + a, y + b, q.i) && Math.hypot((x + a | 0) + .5 - x, (y + b | 0) + .5 - y) < 1.2) return true; return false; };
    return this.boxes.length === this.rooms.length && this.boxes.every(b => at(b.x, b.y, b.room)) && this.rooms.every(lamp)
      && this.stuff.every(s => !['drawer', 'wardrobe', 'phone'].includes(s.k) || at(...this.front(s), s.room));
  }

  // ---------- questions about the building ----------
  isSolid(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.W || y >= this.H || !!this.solid[y * this.W + x]; }
  room(x, y) { x |= 0; y |= 0; return x < 0 || y < 0 || x >= this.W || y >= this.H ? -1 : this.roomAt[y * this.W + x]; }
  lightAt(x, y) { return !!this.rooms[this.room(x, y)]?.on; } // is this spot in a room whose lamp is burning right now?
  // The doorway you are standing in, if any.
  doorway(x, y, reach = .95) {
    let b = null, bd = reach;
    for (const D of this.doors) { const across = Math.abs((D.v ? x : y) - D.c), along = D.v ? y : x; if (along < D.a - .1 || along > D.b + .1 || across >= bd) continue; bd = across; b = D; }
    return b;
  }
  see(ax, ay, bx, by) {
    const cut = w => { if (w.v) { if ((ax < w.c) === (bx < w.c)) return false; const y = ay + (by - ay) * (w.c - ax) / (bx - ax); return y > w.a && y < w.b; } if ((ay < w.c) === (by < w.c)) return false; const x = ax + (bx - ax) * (w.c - ay) / (by - ay); return x > w.a && x < w.b; };
    for (const w of this.walls) if (cut(w)) return false;
    for (const D of this.doors) if (D.st === 1 && cut(D)) return false;
    return true;
  }
  // Breadth-first distances to a spot. Shut doors count as passable (you push them, they beat them down) unless
  // `closed` is set: somebody merely wandering about turns round at a shut door. `avoid` keeps out of lit rooms.
  // `shun` { x, y, r } is a spot nobody would walk through, such as the one the Landlord is standing on.
  flow(tx, ty, avoid = false, closed = false, shun = null) {
    const { W, H } = this, D = new Int16Array(W * H).fill(-1), s = clamp(ty | 0, 0, H - 1) * W + clamp(tx | 0, 0, W - 1);
    let head = 0, tail = 0;
    D[s] = 0; queue[tail++] = s;
    while (head < tail) {
      const c = queue[head++], x = c % W, y = c / W | 0;
      for (let n = 0; n < 4; n++) {
        const e = this.edge(x, y, n);
        if (e === WALL || (closed && e >= DOOR && this.doors[e - DOOR].st === 1)) continue;
        const q = c + (n === 0 ? 1 : n === 1 ? -1 : n === 2 ? W : -W);
        if (D[q] >= 0 || this.solid[q] || (avoid && this.rooms[this.roomAt[q]].on && this.roomAt[q] !== this.roomAt[s]) || (shun && Math.hypot(q % W + .5 - shun.x, (q / W | 0) + .5 - shun.y) < shun.r)) continue;
        D[q] = D[c] + 1; queue[tail++] = q;
      }
    }
    return D;
  }
  at(D, x, y) { return D[(y | 0) * this.W + (x | 0)]; }
  // The next cell on the way down a distance field, and the door in between if there is one.
  next(x, y, D) {
    const { W } = this, c = D[y * W + x];
    let b = c < 0 ? 1e9 : c, best = null;
    for (let n = 0; n < 4; n++) {
      const e = this.edge(x, y, n);
      if (e === WALL) continue;
      const nx = x + N4[n][0], ny = y + N4[n][1], v = D[ny * W + nx];
      if (v < 0 || v >= b) continue;
      b = v; best = { x: nx, y: ny, door: e >= DOOR ? this.doors[e - DOOR] : null };
    }
    return best;
  }

  // ---------- bodies ----------
  collide(e, r) {
    const { W, H } = this;
    for (let it = 0; it < 2; it++) {
      const cx = Math.floor(e.x), cy = Math.floor(e.y);
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || !this.solid[y * W + x]) continue;
        const dx = e.x - clamp(e.x, x + .17, x + .83), dy = e.y - clamp(e.y, y + .17, y + .83), d = dx * dx + dy * dy;
        if (d >= r * r) continue;
        if (d < 1e-6) { e.y += r; continue; }
        const l = Math.sqrt(d); e.x += dx / l * (r - l); e.y += dy / l * (r - l);
      }
      for (const w of this.walls) this.wall(e, w, r);
      for (const D of this.doors) if (D.st === 1) this.wall(e, D, r);
    }
  }
  wall(e, w, r) {
    const k = clamp(w.v ? e.y : e.x, w.a, w.b), dx = e.x - (w.v ? w.c : k), dy = e.y - (w.v ? k : w.c), d = dx * dx + dy * dy, m = r + .1;
    if (d >= m * m) return;
    const l = Math.sqrt(d) || 1e-4; e.x += dx / l * (m - l); e.y += dy / l * (m - l);
  }
  // Pushing into a wall beside a doorway slides you towards the opening.
  doorHelp(h, ex, ey, sp, dt, r) {
    if (Math.hypot(h.x - ex, h.y - ey) < sp * dt * .45) return;
    const hor = Math.abs(h.mx) > Math.abs(h.my), dir = Math.sign(hor ? h.mx : h.my), across = hor ? h.x : h.y, along = hor ? h.y : h.x;
    let mid = null, bd = 1.75;
    for (const D of this.doors) { if (!!D.v !== hor || (D.c - across) * dir < 0 || Math.abs(D.c - across) > 1.1) continue; const m = (D.a + D.b) / 2, q = Math.abs(along - m); if (q < bd) { bd = q; mid = m; } }
    if (mid == null || bd < .12) return;
    const s = Math.min(bd, sp * .8 * dt);
    if (hor) h.y += Math.sign(mid - h.y) * s; else h.x += Math.sign(mid - h.x) * s;
    this.collide(h, r);
  }
}
