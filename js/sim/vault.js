// The Vault, the board itself: pull the pins in the right order.
// A small, fixed-step grain simulation, so the same pulls always give the same result.
// The heist around it (pot, bells, safe or marked, the bot) is in vault_run.js, the pegs in vault_drop.js.
/* Grains: G gold, L lava, W water, S stone (lava met water), P gas (rises; lava or fire sets it off), F gas on fire.
   Units: board 20 wide x 26 tall, y up. Walls and pins are thick segments.
   A board may also have
     bombs  [[x, y]]                 iron balls, they go off when lava or fire touches them
     cracks [i, ...]                 which walls a blast breaks
     key    [x, y]                   lava melts it
     locks  [i, ...]                 which pins only the key can open
     slide  { i: [x0, y0, x1, y1] }  the other place where pin i can be: tapping moves it there and back
   The 47 first boards have none of these. For them every line of arithmetic runs in the same order as it always did:
   devtools/vault_print.mjs proves that, run it after every change here. */
const R = .34, G = 22, DT = 1 / 60;
const SLIDE = 1 / .3; // a sliding pin needs this long to get across
export const THING = { bomb: .82, key: .7 };

export class VaultSim {
  constructor(L) {
    this.L = L; this.t = 0; this.g = [];
    this.pins = L.pins.map((p, i) => ({ i, a: p.slice(0, 2), b: p.slice(2, 4), out: 0, on: true }));
    this.walls = L.walls;
    this.hero = { x: L.hero[0], y: L.hero[1], vy: 0, dead: 0, gold: 0, w: .75, h: 1.7 };
    this.husks = (L.husks || []).map(h => ({ x: h[0], y: h[1], vy: 0, dead: 0, w: .7, h: 1.5, dir: 0 }));
    this.over = 0; this.ev = []; this.pulls = 0; this.idle = 0; this.need = 0; this.ver = 0;
    let k = 0;
    for (const f of L.fill) {
      const [type, x0, y0, x1, y1] = f;
      for (let y = y0 + R; y <= y1 - R + .01; y += R * 1.86) {
        k++;
        for (let x = x0 + R + (k % 2) * R * .5; x <= x1 - R + .01; x += R * 2.02) this.g.push({ t: type, x, y, px: x, py: y, c: ((x * 13.7 + y * 7.3) % 1 + 1) % 1 });
      }
    }
    this.gold = this.g.filter(p => p.t === 'G').length;
    this.need = Math.ceil(this.gold * (L.need ?? .4));
    // everything below is only there on boards that use it
    this.broken = []; this.things = [];
    for (const b of L.bombs || []) this.things.push({ k: 'bomb', x: b[0], y: b[1], px: b[0], py: b[1], r: THING.bomb });
    if (L.key) this.things.push({ k: 'key', x: L.key[0], y: L.key[1], px: L.key[0], py: L.key[1], r: THING.key });
    for (const i of L.locks || []) this.pins[i].lock = 1;
    for (const i in L.slide || {}) Object.assign(this.pins[i], { home: L.pins[i], alt: L.slide[i], k: 0, to: 0 });
    this.gas = L.fill.some(f => f[0] === 'P');
    this.top = Math.max(...L.walls.flatMap(w => [w[1], w[3]]));
  }

  // A copy that shares nothing that changes. For tools and bots that try a pull before making it.
  clone() {
    const c = Object.create(VaultSim.prototype);
    Object.assign(c, this);
    c.g = this.g.map(p => ({ ...p }));
    c.pins = this.pins.map(p => ({ ...p, a: [...p.a], b: [...p.b] }));
    c.hero = { ...this.hero };
    c.husks = this.husks.map(h => ({ ...h }));
    c.things = this.things.map(b => ({ ...b }));
    c.broken = [...this.broken];
    c.ev = []; c._s = null; c._sp = -1;
    return c;
  }

  pull(i) {
    const p = this.pins[i];
    if (!p?.on || this.over) return false;
    if (p.lock) { this.ev.push({ e: 'locked', i }); return false; }
    if (p.alt) { p.to = 1 - p.to; this.ev.push({ e: 'slide', i, to: p.to }); } else { p.on = false; this.ev.push({ e: 'pull', i }); }
    this.tp = this.t; this.pulls++; this.ver++; this.idle = 0;
    return true;
  }

  // Everything solid right now: walls first, then pins, always in this order.
  segs() {
    if (this._s && this._sp === this.ver) return this._s;
    this._sp = this.ver;
    const walls = this.broken.length ? this.walls.filter((_, i) => !this.broken.includes(i)) : this.walls;
    return this._s = [...walls.map(w => seg([w[0], w[1]], [w[2], w[3]], .28)), ...this.pins.filter(p => p.on).map(p => seg(p.a, p.b, .2))];
  }

  update() {
    this.t += DT;
    for (const p of this.pins) if (!p.on) p.out = Math.min(1, p.out + DT * 4);
    for (const p of this.pins) if (p.alt && p.k !== p.to) this.slideTo(p);
    const S = this.segs(), gs = this.g; let mv = 0;
    const SUB = 2, h = DT / SUB;
    for (let s = 0; s < SUB; s++) {
      for (const p of gs) {
        if (p.t === 'P' || p.t === 'F') { drift(p, h); continue; }
        let vx = (p.x - p.px) * .996, vy = (p.y - p.py) * .996; const l = Math.hypot(vx, vy);
        if (l > .26) { vx *= .26 / l; vy *= .26 / l; }
        p.px = p.x; p.py = p.y; p.x += vx; p.y += vy - G * h * h;
      }
      sortIn(gs);
      if (this.things.length) for (const b of this.things) fall(b, h);
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < gs.length; i++) {
          const p = gs[i], at = cellOf(p);
          for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) {
            for (let j = head[at + ax * GH + ay]; j >= 0; j = next[j]) {
              if (j <= i) continue;
              const q = gs[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy, m = R * 2;
              if (d2 >= m * m || d2 < 1e-9) continue;
              if (p.t !== q.t && (airy(p) || airy(q))) { this.whiff(p, q); continue; }
              const d = Math.sqrt(d2), k = (m - d) / d * .5;
              p.x -= dx * k; p.y -= dy * k; q.x += dx * k; q.y += dy * k;
              if (p.t !== q.t) {
                if ((p.t === 'L' && q.t === 'W') || (p.t === 'W' && q.t === 'L')) { p.t = q.t = 'S'; this.ev.push({ e: 'hiss', x: p.x, y: p.y }); }
                else if (p.t === 'L' && q.t === 'G') { q.t = 'S'; q.burnt = 1; }
                else if (p.t === 'G' && q.t === 'L') { p.t = 'S'; p.burnt = 1; }
              }
            }
          }
        }
        for (const p of gs) for (const w of S) hitSeg(p, w);
        if (this.things.length) this.bump(S);
      }
    }
    for (const p of gs) { const v = Math.abs(p.x - p.px) + Math.abs(p.y - p.py); if (v > .012) mv++; if (p.y < -2) p.gone = 1; }
    if (this.gas) mv += this.fire(S);
    if (this.things.length) mv += this.touch(S);
    if (gs.some(p => p.gone)) this.g = gs.filter(p => !p.gone);
    if (this.over && this.hero.dead) return; // a blast can end it halfway through a step
    this.body(this.hero, S, true);
    for (const k of this.husks) if (!k.dead) this.body(k, S, false);
    this.idle = mv < Math.max(2, gs.length * .02) ? this.idle + DT : 0;
    const H = this.hero;
    if (!H.dead) {
      let gold = 0;
      for (const p of this.g) {
        const dx = Math.abs(p.x - H.x), dy = p.y - H.y;
        if (dx < H.w + R + .1 && dy > -.3 && dy < H.h + .2) {
          if (p.t === 'L') return this.lose('lava');
          if (p.t === 'G' && !p.got) { p.got = 1; }
        } else if (p.t === 'G' && !p.got && this.idle > .15 && dx < 4.2 && dy > -.6 && dy < 3 && !S.some(w => cross(H.x, H.y + .8, p.x, p.y, w))) p.got = 1;
        if (p.got) gold++;
      }
      if (gold > H.gold) this.tg = this.t;
      H.gold = gold;
      for (const k of this.husks) if (!k.dead && Math.abs(k.x - H.x) < 1.2 && Math.abs(k.y - H.y) < 1.2) return this.lose('husk');
    }
    for (const k of this.husks) if (!k.dead) for (const p of this.g) if ((p.t === 'L' || (p.t === 'S' && !p.burnt && p.y - p.py < -.06)) && Math.abs(p.x - k.x) < k.w + R && p.y > k.y - .3 && p.y < k.y + k.h) { this.pop(k); break; }
    if (!H.dead && !this.over && H.gold >= this.need && this.husks.every(k => k.dead || !this.L.kill)) {
      this.hold = (this.hold || 0) + DT;
      if (this.hold > .7) { if (!this.stay) this.leave(); else if (!this.open) { this.open = 1; this.sure = this.pulls; this.ev.push({ e: 'open' }); } }
    } else this.hold = 0;
    if (!this.over && this.pins.every(p => !p.on || p.alt || p.lock) && (this.idle > 1.2 || (this.t - this.tp > 5 && this.t - (this.tg || 0) > 1.5))) this.empty(); // not while gold is still coming in
  }

  // The door is open and you go. (stay = 1 means nobody goes until they say so: there may be more gold up there.)
  leave() { if (this.over) return; this.over = 1; this.ev.push({ e: 'end', win: 1 }); }
  empty() {
    if (this.open) return this.leave();
    if (this.hold > 0) return; // it is enough, the door is about to open
    // With a sliding pin there is always one more thing to try, unless the gold itself has run out.
    if (this.pins.some(p => p.alt) && this.left() >= this.need) return;
    this.lose('empty');
  }
  lose(why) {
    if (this.over) return;
    if (this.open && this.pulls === this.sure) { this.close = 1; return this.leave(); } // the door was open and you touched nothing more: you were out in time
    this.over = -1; this.why = why; this.hero.dead = why === 'empty' ? 0 : 1; this.ev.push({ e: 'end', win: 0, why });
  }
  pop(k) { k.dead = 1; this.ev.push({ e: 'pop', x: k.x, y: k.y + .8 }); }
  // Gold that could still come home: what he has plus what is not burnt.
  left() { let n = 0; for (const p of this.g) if (p.got || p.t === 'G') n++; return n; }

  body(b, S, hero) { // standing figures: fall until something solid is under the feet
    if (!hero) {
      const H = this.hero;
      const clearLine = Math.abs(H.y - b.y) < 1.2 && !S.some(w => {
        const lo = Math.min(H.x, b.x), hi = Math.max(H.x, b.x), y = b.y + .7;
        const y0 = Math.min(w.a[1], w.b[1]), y1 = Math.max(w.a[1], w.b[1]), mx = (w.a[0] + w.b[0]) / 2;
        return mx > lo && mx < hi && y0 - .2 < y && y1 + .2 > y;
      }) && !this.g.some(p => p.t !== 'W' && p.t !== 'P' && p.y > b.y + .2 && p.y < b.y + 1.4 && p.x > Math.min(H.x, b.x) + 1 && p.x < Math.max(H.x, b.x) - 1);
      if (clearLine) { b.x += Math.sign(H.x - b.x) * 2.6 * DT; b.dir = Math.sign(H.x - b.x); b.ph = (b.ph || 0) + DT * 5; } else b.dir = 0;
    }
    b.vy -= G * .6 * DT; let ny = b.y + b.vy * DT, sup = -99;
    for (const w of S) {
      const x0 = Math.min(w.a[0], w.b[0]) - .1, x1 = Math.max(w.a[0], w.b[0]) + .1;
      if (b.x < x0 || b.x > x1 || x1 - x0 < .5) continue;
      const k = clamp01((b.x - w.a[0]) / (w.b[0] - w.a[0] || 1e-6)), y = w.a[1] + (w.b[1] - w.a[1]) * k + w.r;
      if (y <= b.y + .35 && y > sup) sup = y;
    }
    if (ny < sup) { ny = sup; b.vy = 0; }
    b.y = ny;
    if (b.y < -3 && !b.dead) { if (hero) { if (!this.over) this.lose('fall'); } else b.dead = 1; }
  }

  // ---------- sliding pins ----------
  slideTo(p) {
    const s = Math.sign(p.to - p.k);
    p.k = s > 0 ? Math.min(p.to, p.k + SLIDE * DT) : Math.max(p.to, p.k - SLIDE * DT);
    const at = i => p.home[i] + (p.alt[i] - p.home[i]) * p.k;
    p.a = [at(0), at(1)]; p.b = [at(2), at(3)]; this.ver++;
  }

  // ---------- gas and fire ----------
  // Gas slips through gold, water and stone. Lava sets it off.
  whiff(p, q) { const P = airy(p) ? p : q, o = P === p ? q : p; if (P.t === 'P' && o.t === 'L') P.lit ??= this.t; }
  fire(S) {
    let on = 0; const now = [];
    for (const p of this.g) {
      if (p.t === 'P' && p.lit != null && this.t >= p.lit) { p.t = 'F'; p.end = this.t + .3; now.push(p); }
      if (p.t === 'F') { on++; if (this.t > p.end) p.gone = 1; }
      if (p.t === 'P' && p.y > this.top + 2) p.gone = 1; // out of the top and away
    }
    if (now.length) {
      this.ev.push({ e: 'burn', x: now[0].x, y: now[0].y, n: now.length });
      for (const f of now) {
        for (const p of this.g) {
          const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
          if (d > 1.9 || d < 1e-6 || this.shut(S, f.x, f.y, p.x, p.y)) continue;
          if (p.t === 'P') { if (d < 1.5) p.lit ??= this.t + .045; } else if (p.t !== 'F') { p.px -= dx / d * .035; p.py -= dy / d * .035; }
        }
        for (const b of this.things) if (b.k === 'bomb' && Math.hypot(b.x - f.x, b.y - f.y) < b.r + 1.1 && !this.shut(S, f.x, f.y, b.x, b.y)) b.lit = 1;
        this.scorch(S, f.x, f.y, 1);
      }
    }
    return on;
  }
  // Whoever can see enough of the fire is gone. One rule for gas and for bombs: a blast fills its room and stops at walls and pins.
  scorch(S, x, y, heat) {
    for (const b of [this.hero, ...this.husks]) {
      if (b.dead || Math.hypot(b.x - x, b.y + .8 - y) > 6.6 || this.shut(S, x, y, b.x, b.y + .8)) continue;
      b.heat = (b.heat || 0) + heat;
      if (b.heat < 4) continue;
      if (b === this.hero) this.lose('boom'); else this.pop(b);
    }
    for (const i of this.L.cracks || []) {
      if (this.broken.includes(i)) continue;
      // it has to see the wall itself, not just be near it
      const w = this.walls[i], far = heat > 3 ? 6 : 2.6;
      if (![.1, .3, .5, .7, .9].some(q => { const qx = w[0] + (w[2] - w[0]) * q - x, qy = w[1] + (w[3] - w[1]) * q - y, d = Math.hypot(qx, qy), f = 1 - .45 / Math.max(.5, d); return d < far && !this.shut(S, x, y, x + qx * f, y + qy * f); })) continue;
      const k = (this.cr ||= {}); k[i] = (k[i] || 0) + heat;
      if (k[i] < 4) continue;
      this.broken = [...this.broken, i]; this.ver++; this.ev.push({ e: 'crack', i, x: (w[0] + w[2]) / 2, y: (w[1] + w[3]) / 2 });
    }
  }
  shut(S, x0, y0, x1, y1) { return S.some(w => cross(x0, y0, x1, y1, w)); }

  // ---------- bombs and the key ----------
  bump(S) { // heavy round things among small ones
    const T = this.things;
    for (const b of T) {
      for (const p of this.g) {
        if (airy(p)) continue;
        const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy, m = b.r + R;
        if (d2 >= m * m || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), k = (m - d) / d;
        b.x -= dx * k * .1; b.y -= dy * k * .1; p.x += dx * k * .9; p.y += dy * k * .9;
        if (p.t === 'L') b.hot = 1;
      }
      for (const q of T) {
        if (q === b) continue;
        const dx = q.x - b.x, dy = q.y - b.y, d = Math.hypot(dx, dy), m = b.r + q.r;
        if (d >= m || d < 1e-9) continue;
        const k = (m - d) / d * .5; b.x -= dx * k; b.y -= dy * k; q.x += dx * k; q.y += dy * k;
      }
      for (const w of S) hitSeg(b, w, b.r, .03);
    }
  }
  touch(S) { // what the heavy things do when they meet something
    let mv = 0;
    for (const b of this.things) {
      const v = Math.abs(b.x - b.px) + Math.abs(b.y - b.py); if (v > .012) mv += 3;
      if (b.y < -2) b.gone = 1;
      for (const k of this.husks) if (!k.dead && b.y - b.py < -.06 && Math.abs(b.x - k.x) < k.w + b.r && b.y > k.y && b.y < k.y + k.h + b.r) this.pop(k);
      if (b.k === 'bomb' && (b.hot || b.lit)) { b.gone = 1; this.blast(S, b); }
      if (b.k === 'key') {
        if (b.hot) { b.gone = 1; this.ev.push({ e: 'melt', x: b.x, y: b.y }); if (this.pins.some(p => p.lock)) this.lose('key'); }
        else for (const p of this.pins) if (p.lock && p.on) {
          const [qx, qy] = near(b.x, b.y, [...p.a, ...p.b]);
          if (Math.hypot(qx - b.x, qy - b.y) > b.r + .2 + .12) continue;
          p.lock = 0; p.on = false; b.gone = 1; this.ver++; this.idle = 0; this.tp = this.t;
          this.ev.push({ e: 'unlock', i: p.i, x: qx, y: qy }); break;
        }
      }
    }
    if (this.things.some(b => b.gone)) this.things = this.things.filter(b => !b.gone);
    return mv;
  }
  blast(S, b) {
    this.ev.push({ e: 'boom', x: b.x, y: b.y });
    for (const p of this.g) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (d > 5 || d < 1e-6 || this.shut(S, b.x, b.y, p.x, p.y)) continue;
      if (p.t === 'P') p.lit ??= this.t + .03;
      else if (p.t === 'L' && d < 3.4) { p.t = 'S'; p.burnt = 1; } // lava this close is blown to cinders
      else { const k = .2 * (1 - d / 5); p.px -= dx / d * k; p.py -= dy / d * k + k * .3; }
    }
    for (const q of this.things) if (q !== b && q.k === 'bomb' && Math.hypot(q.x - b.x, q.y - b.y) < 5 && !this.shut(S, b.x, b.y, q.x, q.y)) q.lit = 1;
    this.scorch(S, b.x, b.y, 9);
  }
}

// Which grains are near which: a plain grid, each cell a chain of grains in ascending order. Scratch space shared by every board.
const C = R * 2, GW = 160, GH = 160, head = new Int32Array(GW * GH).fill(-1), tail = new Int32Array(GW * GH), next = new Int32Array(4096), used = [];
const cellOf = p => { const x = Math.floor(p.x / C) + 60, y = Math.floor(p.y / C) + 20; return (x < 1 ? 1 : x > GW - 2 ? GW - 2 : x) * GH + (y < 1 ? 1 : y > GH - 2 ? GH - 2 : y); };
function sortIn(gs) {
  for (const k of used) head[k] = -1;
  used.length = 0;
  for (let i = 0; i < gs.length; i++) {
    const k = cellOf(gs[i]); next[i] = -1;
    if (head[k] < 0) { head[k] = i; used.push(k); } else next[tail[k]] = i;
    tail[k] = i;
  }
}
const airy = p => p.t === 'P' || p.t === 'F';
const cross = (ax, ay, bx, by, w) => { const d = (p, q, r, s, t, u) => (r - p) * (u - q) - (s - q) * (t - p); const a = d(ax, ay, bx, by, w.a[0], w.a[1]), b = d(ax, ay, bx, by, w.b[0], w.b[1]), c = d(w.a[0], w.a[1], w.b[0], w.b[1], ax, ay), e = d(w.a[0], w.a[1], w.b[0], w.b[1], bx, by); return a * b < 0 && c * e < 0; };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const near = (x, y, w) => { const dx = w[2] - w[0], dy = w[3] - w[1], k = clamp01(((x - w[0]) * dx + (y - w[1]) * dy) / (dx * dx + dy * dy || 1e-9)); return [w[0] + dx * k, w[1] + dy * k]; };
// x0 to y1 are a box around it, only used to say no quickly
const seg = (a, b, r) => ({ a, b, r, x0: Math.min(a[0], b[0]) - r, x1: Math.max(a[0], b[0]) + r, y0: Math.min(a[1], b[1]) - r, y1: Math.max(a[1], b[1]) + r });
function drift(p, h) { // gas goes up, not fast, and does not bounce about
  if (p.t === 'F') { p.px = p.x; p.py = p.y; return; }
  const vx = (p.x - p.px) * .95, vy = (p.y - p.py) * .98;
  p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G * .5 * h * h;
}
function fall(b, h) {
  let vx = (b.x - b.px) * .996, vy = (b.y - b.py) * .996; const l = Math.hypot(vx, vy);
  if (l > .26) { vx *= .26 / l; vy *= .26 / l; }
  b.px = b.x; b.py = b.y; b.x += vx; b.y += vy - G * h * h;
}
function hitSeg(p, w, r = R, f = .25) {
  if (p.x < w.x0 - r || p.x > w.x1 + r || p.y < w.y0 - r || p.y > w.y1 + r) return;
  const ax = w.a[0], ay = w.a[1], dx = w.b[0] - ax, dy = w.b[1] - ay, k = clamp01(((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1e-9)), qx = p.x - ax - dx * k, qy = p.y - ay - dy * k, d2 = qx * qx + qy * qy, m = r + w.r;
  if (d2 >= m * m || d2 < 1e-9) return;
  const d = Math.sqrt(d2), s = (m - d) / d; p.x += qx * s; p.y += qy * s;
  p.px += (p.x - p.px) * f * Math.abs(qy / d) * .35;
}

// Plays an order of pulls. wait: seconds between taps. rush: taps on the clock without waiting for things to settle. jit: uneven hands.
export function playOrder(L, order, wait = 2.6, o = {}) {
  const s = new VaultSim(L); let next = .3, k = 0, j = o.jit || 0;
  const wob = () => { if (!o.jit) return 1; j = (j * 9301 + 49297) % 233280; return .6 + j / 233280 * .9; };
  while (!s.over && s.t < 45) {
    if (k < order.length && s.t > next && (o.rush || s.idle > .35 || s.t > next + 3.5)) { s.pull(order[k++]); next = s.t + wait * wob(); }
    s.update(); s.ev.length = 0;
  }
  return { win: s.over > 0, why: s.why, gold: s.hero.gold, need: s.need, t: s.t, n: s.g.length, pulls: s.pulls };
}
