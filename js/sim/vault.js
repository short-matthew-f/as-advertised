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
   What you see is what is there. Gold he has stays where it lies, in plain sight, and nothing burns it any more; so a heap can stand
   between him and a husk, and never hangs over a hole. Whatever comes to rest in his room is his, coin by coin, wherever in the room it lies.
   The same pulls have to bring the same gold, whether you wait half a second between them or four: devtools/vault_spread.mjs measures that.
   Run it after every change here, and prove every board again (devtools/vault_again.mjs). */
const R = .34, G = 22, DT = 1 / 60;
const SLIP = .02;             // friction of a grain on a wall or a pin
const ROOM = 5.6, REST = 6;   // how high his room is, and how many looks a coin has to lie still before he picks it up
export const COOK = .9; const OVER = 3.4;  // lava lying this close over somebody's head, even on a crust, cooks him after this long
const SLIDE = 1 / .3; // a sliding pin needs this long to get across
const ALIVE = ['empty', 'still', 'nostop', 'burnt', 'fell', 'key', 'dropped']; // ways to lose that leave him standing there
export const THING = { bomb: .82, key: .7 };

// Lava stays on its shelf until somebody pulls the pin that carries it. Where its pile has an open side there is a lip: a plate standing on the shelf,
// a little higher than what lies on either side of it. A pin takes its lips along. They only hold what is loose: a husk steps over them, he reaches over them.
export function lipsOf(L) {
  const out = [], flat = q => Math.abs(q[1] - q[3]) < .01, inside = (v, a, b) => v > Math.min(a, b) - .1 && v < Math.max(a, b) + .1;
  const all = [...L.walls.map(q => ({ q, pin: -1 })), ...L.pins.map((q, pin) => ({ q, pin, moves: !!L.slide?.[pin] }))];
  for (const f of L.fill) {
    if (f[0] !== 'L') continue;
    const y = f[2] - .4, mid = (f[1] + f[3]) / 2, under = all.find(o => flat(o.q) && Math.abs(o.q[1] - y) < .3 && inside(mid, o.q[0], o.q[2])); if (!under || under.moves) continue; // a slope is meant to pour, and what lies on a sliding pin goes when that goes
    for (const [x, side] of [[f[1] - .45, -1], [f[3] + .45, 1]]) {
      if (all.some(o => !flat(o.q) && Math.abs((o.q[0] + o.q[2]) / 2 - x) < .5 && inside(y + .8, o.q[1], o.q[3]))) continue; // a wall or a standing pin is there already
      const beside = L.fill.filter(g => g !== f && Math.abs(g[2] - f[2]) < .5 && inside(x + side, g[1], g[3])).map(g => g[4]), top = Math.max(f[4], ...beside) + .35;
      out.push({ pin: under.pin, x: x - side * .08, y0: y, y1: top });
    }
  }
  return out;
}

export class VaultSim {
  constructor(L) {
    this.L = L; this.t = 0; this.g = [];
    this.pins = L.pins.map((p, i) => ({ i, a: p.slice(0, 2), b: p.slice(2, 4), out: 0, on: true }));
    this.walls = L.walls; this.lips = lipsOf(L);
    this.hero = { x: L.hero[0], y: L.hero[1], vy: 0, dead: 0, gold: 0, w: .75, h: 1.7 };
    this.husks = (L.husks || []).map(h => ({ x: h[0], y: h[1], vy: 0, dead: 0, w: .7, h: 1.5, dir: 0 }));
    this.over = 0; this.ev = []; this.pulls = 0; this.idle = 0; this.need = 0; this.ver = 0; this.n = 0; this.burnt = 0; this.fell = 0;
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
    c.ev = []; c._s = c._l = null; c._sp = -1;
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
    this._sp = this.ver; this._l = this.lips.filter(l => l.pin < 0 || this.pins[l.pin].on).map(l => seg([l.x, l.y0], [l.x, l.y1], .1));
    const walls = this.broken.length ? this.walls.filter((_, i) => !this.broken.includes(i)) : this.walls;
    return this._s = [...walls.map(w => seg([w[0], w[1]], [w[2], w[3]], .28)), ...this.pins.filter(p => p.on).map(p => seg(p.a, p.b, .2))];
  }

  update() {
    this.t += DT;
    for (const p of this.pins) if (!p.on) p.out = Math.min(1, p.out + DT * 4);
    for (const p of this.pins) if (p.alt && p.k !== p.to) this.slideTo(p);
    const S = this.segs(), gs = this.g, n = gs.length; let mv = 0;
    // The grains live in flat arrays while they are being pushed about, that is three times as fast as poking at objects.
    for (let i = 0; i < n; i++) { const p = gs[i]; X[i] = p.x; Y[i] = p.y; PX[i] = p.px; PY[i] = p.py; AIR[i] = p.t === 'P' ? 1 : p.t === 'F' ? 2 : 0; }
    const SUB = 2, h = DT / SUB, fallen = G * h * h;
    for (let s = 0; s < SUB; s++) {
      for (let i = 0; i < n; i++) {
        if (AIR[i]) { drift(i, h); continue; }
        let vx = (X[i] - PX[i]) * .996, vy = (Y[i] - PY[i]) * .996; const l2 = vx * vx + vy * vy;
        if (l2 > .0676) { const l = Math.sqrt(l2); vx *= .26 / l; vy *= .26 / l; }
        PX[i] = X[i]; PY[i] = Y[i]; X[i] += vx; Y[i] += vy - fallen;
      }
      sortIn(n);
      if (this.things.length) for (const b of this.things) fall(b, h);
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < n; i++) {
          const at = cellOf(X[i], Y[i]);
          for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) {
            for (let j = head[at + ax * GH + ay]; j >= 0; j = next[j]) {
              if (j <= i) continue;
              const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
              if (d2 >= C * C || d2 < 1e-9) continue;
              const p = gs[i], q = gs[j];
              if (p.t !== q.t && (AIR[i] || AIR[j])) { this.whiff(p, q); continue; }
              const d = Math.sqrt(d2), k = (C - d) / d * .5;
              X[i] -= dx * k; Y[i] -= dy * k; X[j] += dx * k; Y[j] += dy * k;
              if (p.t !== q.t) this.meet(p, q, X[i], Y[i]);
            }
          }
        }
        for (const w of S) hitAll(w, n);
        for (const w of this._l) hitAll(w, n);
        if (this.things.length) this.bump([...S, ...this._l]);
      }
    }
    for (let i = 0; i < n; i++) { const p = gs[i]; p.x = X[i]; p.y = Y[i]; p.px = PX[i]; p.py = PY[i]; }
    for (const p of gs) { const v = Math.abs(p.x - p.px) + Math.abs(p.y - p.py); if (v > .012) mv++; if (p.y < -2) { p.gone = 1; if (p.t === 'G' && !p.got) this.fell++; } }
    if (this.gas) mv += this.fire(S);
    if (this.things.length) mv += this.touch(S);
    if (gs.some(p => p.gone)) this.g = gs.filter(p => !p.gone);
    if (this.over && this.hero.dead) return; // a blast can end it halfway through a step
    this.body(this.hero, S, true);
    for (const k of this.husks) if (!k.dead) { this.body(k, S, false); if (k.dir) mv += 99; } // nothing is at rest while somebody is on the march
    this.idle = mv < Math.max(2, gs.length * .02) ? this.idle + DT : 0;
    const H = this.hero;
    if (!H.dead) {
      let got = 0, wave = 0;
      const look = this.n++ % 2 === 0;
      for (const p of this.g) {
        const dx = Math.abs(p.x - H.x), dy = p.y - H.y;
        if (dx < H.w + R + .1 && dy > -.3 && dy < H.h + .2) {
          if (p.t === 'L') return this.lose('lava');
          if (p.t === 'G' && !p.got) { this.take(p); got++; }
        } else if (look && p.t === 'G' && !p.got) {
          if (Math.abs(p.x - p.px) + Math.abs(p.y - p.py) > .012 || dy < -.6 || dy > ROOM) { p.calm = 0; continue; }
          p.calm = (p.calm || 0) + 1;
          if (p.calm <= REST + dx || wave > 2) continue;
          if (S.some(w => cross(H.x, H.y + .8, p.x, p.y, w))) { p.calm = -20; continue; } // not in his room. Look again in a while
          this.take(p); got++; wave++; // near ones first, a few at a time: you see it go along the floor
        }
      }
      if (got) { H.gold += got; this.tg = this.t; }
      if (this.cook(H, S)) return this.lose('cook');
      for (const k of this.husks) if (!k.dead && Math.abs(k.x - H.x) < 1.2 && Math.abs(k.y - H.y) < 1.2) return this.lose('husk');
    }
    for (const k of this.husks) if (!k.dead) for (const p of this.g) if ((p.t === 'L' || (p.t === 'S' && !p.burnt && p.y - p.py < -.06)) && Math.abs(p.x - k.x) < k.w + R && p.y > k.y - .3 && p.y < k.y + k.h) { this.pop(k); break; }
    for (const k of this.husks) if (!k.dead && this.cook(k, S)) this.pop(k);
    if (!H.dead && !this.over && H.gold >= this.need && this.husks.every(k => k.dead || !this.L.kill)) {
      this.hold = (this.hold || 0) + DT;
      if (this.hold > .7) { if (!this.stay) this.leave(); else if (!this.open) { this.open = 1; this.sure = this.pulls; this.ev.push({ e: 'open' }); } }
    } else this.hold = 0;
    if (!this.over && this.pins.every(p => !p.on || p.alt || p.lock) && (this.idle > 1.2 || (this.t - this.tp > 5 && this.t - (this.tg || 0) > 1.5))) this.empty(); // not while gold is still coming in
  }

  // Two different grains touch.
  meet(p, q, x, y) {
    if ((p.t === 'L' && q.t === 'W') || (p.t === 'W' && q.t === 'L')) { p.t = q.t = 'S'; this.ev.push({ e: 'hiss', x, y }); return; }
    const gold = p.t === 'L' && q.t === 'G' ? q : p.t === 'G' && q.t === 'L' ? p : null;
    if (gold && !gold.got) { gold.t = 'S'; gold.burnt = 1; this.burnt++; }
  }
  // The door is open and you go. (stay = 1 means nobody goes until they say so: there may be more gold up there.)
  leave() { if (this.over) return; this.over = 1; this.ev.push({ e: 'end', win: 1 }); }
  empty() {
    if (this.open) return this.leave();
    if (this.hold > 0) return; // it is enough, the door is about to open
    // With a sliding pin there is always one more thing to try, unless the gold itself has run out.
    if (this.pins.some(p => p.alt) && this.left() >= this.need && !this.hopeless()) return;
    this.lose(this.reason());
  }
  // Why it cannot be won any more. still: enough gold, but a husk stands. nostop: more gold could come, but nothing is left that stops the husk.
  reason() {
    if (this.hero.gold >= this.need) return 'still';
    if (this.left() < this.need) return this.fell > this.burnt ? 'fell' : 'burnt';
    return this.hopeless() && this.pins.some(p => p.on && !p.lock) ? 'nostop' : 'empty';
  }
  // Nothing on the board could win it now: too little gold left, or a husk standing and nothing left that stops one.
  hopeless() {
    if (this.left() < this.need) return true;
    if (!this.L.kill || this.husks.every(k => k.dead)) return false;
    // Lava, gas and bombs stop one, so does something heavy falling on him, and so does the floor going from under him.
    if (this.things.length || this.g.some(p => p.t === 'L' || p.t === 'P' || p.t === 'F' || (p.t === 'S' && !p.burnt && p.y > 5))) return false;
    const under = (w, x, y) => Math.min(w[0], w[2]) < x + .3 && Math.max(w[0], w[2]) > x - .3 && Math.abs((w[1] + w[3]) / 2 - y) < .8;
    // A pit on his way: anywhere between the two where the floor is a pin, or not there at all.
    const pit = k => { for (let x = Math.min(k.x, this.hero.x) + 1; x < Math.max(k.x, this.hero.x) - 1; x += .5) if (!this.walls.some(w => under(w, x, k.y))) return true; return false; };
    return !this.husks.some(k => !k.dead && (pit(k) || this.pins.some(p => p.on && under([...p.a, ...p.b], k.x, k.y))));
  }
  lose(why) {
    if (this.over) return;
    if (this.open && this.pulls === this.sure) { this.close = 1; return this.leave(); } // the door was open and you touched nothing more: you were out in time
    this.over = -1; this.why = why; this.hero.dead = ALIVE.includes(why) ? 0 : 1; this.ev.push({ e: 'end', win: 0, why });
  }
  // close: he was already on his way, and this is how far he still had to go
  pop(k) { k.dead = 1; this.ev.push({ e: 'pop', x: k.x, y: k.y + .8, close: k.walk > .25 ? Math.abs(k.x - this.hero.x) : 0 }); }
  // Gold that could still come home: what he has plus what is not burnt.
  left() { let n = this.hero.gold; for (const p of this.g) if (p.t === 'G' && !p.got) n++; return n; }
  take(p) { p.got = 1; this.ev.push({ e: 'got', x: p.x, y: p.y }); }
  // Lava does not have to touch: lying over somebody's head it cooks him, and a crust of burnt gold is no roof.
  // A wall is one, a pin is one, and so is real stone, the grey kind that water makes.
  cook(b, S) {
    let lava = 0, stone = 0;
    for (const p of this.g) {
      if (p.y < b.y || p.y > b.y + b.h + OVER || Math.abs(p.x - b.x) > b.w + R + .3) continue;
      if (p.t === 'L') { if (!this.shut(S, b.x, b.y + .8, p.x, p.y)) lava++; } else if (p.t === 'W' || (p.t === 'S' && !p.burnt)) stone++;
    }
    b.warm = lava > 1 && stone < 3 ? (b.warm || 0) + DT : Math.max(0, (b.warm || 0) - DT);
    return b.warm > COOK;
  }

  body(b, S, hero) { // standing figures: fall until something solid is under the feet
    if (!hero) {
      const H = this.hero;
      const clearLine = Math.abs(H.y - b.y) < 1.2 && !S.some(w => {
        const lo = Math.min(H.x, b.x), hi = Math.max(H.x, b.x), y = b.y + .7;
        const y0 = Math.min(w.a[1], w.b[1]), y1 = Math.max(w.a[1], w.b[1]), mx = (w.a[0] + w.b[0]) / 2;
        return mx > lo && mx < hi && y0 - .2 < y && y1 + .2 > y;
      }); // only a wall or a pin stops him. He wades through coins, water and stone, and straight into lava
      if (clearLine) { b.x += Math.sign(H.x - b.x) * 2.6 * DT; b.dir = Math.sign(H.x - b.x); b.ph = (b.ph || 0) + DT * 5; b.walk = (b.walk || 0) + DT; } else b.dir = 0;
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
    if (b.y < -3 && !b.dead) { if (hero) { if (!this.over) this.lose('fall'); } else this.pop(b); }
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
      this.flame ??= { x: now[0].x, y: now[0].y, hits: this.hits || 0 };
      this.ev.push({ e: 'burn', x: now[0].x, y: now[0].y, n: now.length });
      for (const f of now) {
        for (const p of this.g) {
          const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
          if (d > 1.9 || d < 1e-6 || this.shut(S, f.x, f.y, p.x, p.y)) continue;
          if (p.t === 'P') { if (d < 1.5) p.lit ??= this.t + .045; } else if (p.t !== 'F') { p.px -= dx / d * .035; if (p.t !== 'L') p.py -= dy / d * .035; } // lava is never thrown up: over a wall it would come out of nowhere
        }
        for (const b of this.things) if (b.k === 'bomb' && Math.hypot(b.x - f.x, b.y - f.y) < b.r + 1.1 && !this.shut(S, f.x, f.y, b.x, b.y)) b.lit = 1;
        this.scorch(S, f.x, f.y, 1);
      }
    } else if (!on && this.flame) { this.spent(this.flame.x, this.flame.y, this.flame.hits); this.flame = null; }
    return on;
  }
  // A fire is over, or a bomb. Did it take anybody, or a wall? Only told, nothing depends on it.
  spent(x, y, before) { this.ev.push({ e: 'spent', x, y, hit: (this.hits || 0) - before }); }
  // Who would be gone if it went off right now, gas and bombs as they lie there: the rule of scorch(), asked beforehand. For the flames over their heads.
  // Returns { hero, husks: [...], cracks: [...] }.
  reach() {
    const S = this.segs(), fires = this.things.filter(b => b.k === 'bomb').map(b => ({ at: [b], heat: 9, far: 6 })), free = this.g.filter(p => p.t === 'P');
    while (free.length) { // one grain lights the next one: every cloud burns as a whole, but only that cloud
      const at = [free.pop()];
      for (let k = 0; k < at.length; k++) for (let i = free.length - 1; i >= 0; i--) {
        const p = at[k], q = free[i]; if (Math.hypot(p.x - q.x, p.y - q.y) < 1.5 && !this.shut(S, p.x, p.y, q.x, q.y)) { at.push(q); free.splice(i, 1); }
      }
      if (at.length > 3) fires.push({ at, heat: 1, far: 2.6 });
    }
    const hit = sees => fires.some(f => { let heat = 0; for (const p of f.at) if (sees(p, f.far) && (heat += f.heat) >= 4) return true; return false; });
    const body = b => !b.dead && hit(p => this.scorches(S, p.x, p.y, b));
    return { hero: body(this.hero), husks: this.husks.map(body), cracks: (this.L.cracks || []).map(i => !this.broken.includes(i) && hit((p, far) => this.licks(S, p.x, p.y, this.walls[i], far))) };
  }
  scorches(S, x, y, b) { return Math.hypot(b.x - x, b.y + .8 - y) <= 6.6 && !this.shut(S, x, y, b.x, b.y + .8); }
  licks(S, x, y, w, far) { // it has to see the wall itself, not just be near it
    return [.1, .3, .5, .7, .9].some(q => { const qx = w[0] + (w[2] - w[0]) * q - x, qy = w[1] + (w[3] - w[1]) * q - y, d = Math.hypot(qx, qy), f = 1 - .45 / Math.max(.5, d); return d < far && !this.shut(S, x, y, x + qx * f, y + qy * f); });
  }
  // Whoever can see enough of the fire is gone. One rule for gas and for bombs: a blast fills its room and stops at walls and pins.
  scorch(S, x, y, heat) {
    for (const b of [this.hero, ...this.husks]) {
      if (b.dead || !this.scorches(S, x, y, b)) continue;
      b.heat = (b.heat || 0) + heat;
      if (b.heat < 4) continue;
      this.hits = (this.hits || 0) + 1;
      if (b === this.hero) this.lose(heat > 3 ? 'boom' : 'gas'); else this.pop(b);
    }
    for (const i of this.L.cracks || []) {
      if (this.broken.includes(i)) continue;
      const w = this.walls[i]; if (!this.licks(S, x, y, w, heat > 3 ? 6 : 2.6)) continue;
      const k = (this.cr ||= {}); k[i] = (k[i] || 0) + heat;
      if (k[i] < 4) continue;
      this.hits = (this.hits || 0) + 1; this.broken = [...this.broken, i]; this.ver++; this.ev.push({ e: 'crack', i, x: (w[0] + w[2]) / 2, y: (w[1] + w[3]) / 2 });
    }
  }
  shut(S, x0, y0, x1, y1) { return S.some(w => cross(x0, y0, x1, y1, w)); }

  // ---------- bombs and the key ----------
  bump(S) { // heavy round things among small ones
    const T = this.things;
    for (const b of T) {
      for (let i = 0; i < this.g.length; i++) {
        if (AIR[i]) continue;
        const dx = X[i] - b.x, dy = Y[i] - b.y, d2 = dx * dx + dy * dy, m = b.r + R;
        if (d2 >= m * m || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), k = (m - d) / d;
        b.x -= dx * k * .1; b.y -= dy * k * .1; X[i] += dx * k * .9; Y[i] += dy * k * .9;
        if (this.g[i].t === 'L') b.hot = 1;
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
      if (b.y < -2) { b.gone = 1; if (b.k === 'key' && this.pins.some(p => p.lock)) this.lose('dropped'); }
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
    const before = this.hits || 0; this.ev.push({ e: 'boom', x: b.x, y: b.y });
    for (const p of this.g) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (d > 5 || d < 1e-6 || this.shut(S, b.x, b.y, p.x, p.y)) continue;
      if (p.t === 'P') p.lit ??= this.t + .03;
      else if (p.t === 'L' && d < 3.4) { p.t = 'S'; p.burnt = 1; } // lava this close is blown to cinders
      else { const k = .2 * (1 - d / 5); p.px -= dx / d * k; if (p.t !== 'L') p.py -= dy / d * k + k * .3; }
    }
    for (const q of this.things) if (q !== b && q.k === 'bomb' && Math.hypot(q.x - b.x, q.y - b.y) < 5 && !this.shut(S, b.x, b.y, q.x, q.y)) q.lit = 1;
    this.scorch(S, b.x, b.y, 9); this.spent(b.x, b.y, before);
  }
}

// Scratch space shared by every board: the grains of the one being stepped right now, and a plain grid that knows which are near which,
// each cell a chain of grains in ascending order.
const MAX = 2048, X = new Float64Array(MAX), Y = new Float64Array(MAX), PX = new Float64Array(MAX), PY = new Float64Array(MAX), AIR = new Uint8Array(MAX);
const C = R * 2, GW = 160, GH = 160, head = new Int32Array(GW * GH).fill(-1), tail = new Int32Array(GW * GH), next = new Int32Array(MAX), used = [];
const cellOf = (x, y) => { const a = Math.floor(x / C) + 60, b = Math.floor(y / C) + 20; return (a < 1 ? 1 : a > GW - 2 ? GW - 2 : a) * GH + (b < 1 ? 1 : b > GH - 2 ? GH - 2 : b); };
function sortIn(n) {
  for (const k of used) head[k] = -1;
  used.length = 0;
  for (let i = 0; i < n; i++) {
    const k = cellOf(X[i], Y[i]); next[i] = -1;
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
function drift(i, h) { // gas goes up, not fast, and does not bounce about
  if (AIR[i] === 2) { PX[i] = X[i]; PY[i] = Y[i]; return; }
  const vx = (X[i] - PX[i]) * .95, vy = (Y[i] - PY[i]) * .98;
  PX[i] = X[i]; PY[i] = Y[i]; X[i] += vx; Y[i] += vy + G * .5 * h * h;
}
function hitAll(w, n) { // all grains against one wall or pin
  const ax = w.a[0], ay = w.a[1], dx = w.b[0] - ax, dy = w.b[1] - ay, len2 = dx * dx + dy * dy || 1e-9, m = R + w.r, x0 = w.x0 - R, x1 = w.x1 + R, y0 = w.y0 - R, y1 = w.y1 + R;
  for (let i = 0; i < n; i++) {
    const x = X[i], y = Y[i]; if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const k = clamp01(((x - ax) * dx + (y - ay) * dy) / len2), qx = x - ax - dx * k, qy = y - ay - dy * k, d2 = qx * qx + qy * qy;
    if (d2 >= m * m || d2 < 1e-9) continue;
    const d = Math.sqrt(d2), s = (m - d) / d; X[i] += qx * s; Y[i] += qy * s;
    PX[i] += (X[i] - PX[i]) * SLIP * Math.abs(qy / d) * .35;
  }
}
function fall(b, h) {
  let vx = (b.x - b.px) * .996, vy = (b.y - b.py) * .996; const l = Math.hypot(vx, vy);
  if (l > .26) { vx *= .26 / l; vy *= .26 / l; }
  b.px = b.x; b.py = b.y; b.x += vx; b.y += vy - G * h * h;
}
function hitSeg(p, w, r = R, f = SLIP) {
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
