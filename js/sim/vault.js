// The Vault: pull the pins in the right order. A small, fixed-step grain simulation, so the same pulls always give the same result.
/* Grains: G gold, L lava, W water, S stone (made when lava meets water), P poison gas is left out on purpose: three materials are enough to be cruel.
   Units: board 20 wide x 26 tall, y up. Walls and pins are thick segments. */
const R = .34, G = 22, DT = 1 / 60;
export class VaultSim {
  constructor(L) {
    this.L = L; this.t = 0; this.g = []; this.pins = L.pins.map((p, i) => ({ i, a: p.slice(0, 2), b: p.slice(2, 4), out: 0, on: true })); this.walls = L.walls; this.hero = { x: L.hero[0], y: L.hero[1], vy: 0, dead: 0, gold: 0, w: .75, h: 1.7 }; this.husks = (L.husks || []).map(h => ({ x: h[0], y: h[1], vy: 0, dead: 0, w: .7, h: 1.5, dir: 0 })); this.over = 0; this.ev = []; this.pulls = 0; this.idle = 0; this.need = 0;
    let k = 0; for (const f of L.fill) { const [type, x0, y0, x1, y1] = f; for (let y = y0 + R; y <= y1 - R + .01; y += R * 1.86) { k++; for (let x = x0 + R + (k % 2) * R * .5; x <= x1 - R + .01; x += R * 2.02) this.g.push({ t: type, x, y, px: x, py: y, c: ((x * 13.7 + y * 7.3) % 1 + 1) % 1 }); } } this.gold = this.g.filter(p => p.t === 'G').length; this.need = Math.ceil(this.gold * (L.need ?? .4)); this.cell = new Map();
  }
  pull(i) { const p = this.pins[i]; if (!p?.on || this.over) return false; p.on = false; this.pulls++; this.idle = 0; this.ev.push({ e: 'pull', i }); return true; }
  segs() { if (this._s && this._sp === this.pulls) return this._s; this._sp = this.pulls; return this._s = [...this.walls.map(w => ({ a: [w[0], w[1]], b: [w[2], w[3]], r: .28 })), ...this.pins.filter(p => p.on).map(p => ({ a: p.a, b: p.b, r: .2 }))]; }
  update() {
    this.t += DT; for (const p of this.pins) if (!p.on) p.out = Math.min(1, p.out + DT * 4); const S = this.segs(), gs = this.g; let mv = 0;
    const SUB = 2, h = DT / SUB; for (let s = 0; s < SUB; s++) {
      for (const p of gs) { let vx = (p.x - p.px) * .996, vy = (p.y - p.py) * .996; const l = Math.hypot(vx, vy); if (l > .26) { vx *= .26 / l; vy *= .26 / l; } p.px = p.x; p.py = p.y; p.x += vx; p.y += vy - G * h * h; }
      const cell = this.cell; cell.clear(); const C = R * 2; for (let i = 0; i < gs.length; i++) { const k = (Math.floor(gs[i].x / C) + 512) * 4096 + Math.floor(gs[i].y / C) + 512; let a = cell.get(k); a ? a.push(i) : cell.set(k, [i]); }
      for (let it = 0; it < 2; it++) { for (let i = 0; i < gs.length; i++) { const p = gs[i], cx = Math.floor(p.x / C) + 512, cy = Math.floor(p.y / C) + 512; for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) { const a = cell.get((cx + ax) * 4096 + cy + ay); if (a) for (const j of a) { if (j <= i) continue; const q = gs[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy, m = R * 2; if (d2 >= m * m || d2 < 1e-9) continue; const d = Math.sqrt(d2), k = (m - d) / d * .5; p.x -= dx * k; p.y -= dy * k; q.x += dx * k; q.y += dy * k;
          if (p.t !== q.t) { if ((p.t === 'L' && q.t === 'W') || (p.t === 'W' && q.t === 'L')) { p.t = q.t = 'S'; this.ev.push({ e: 'hiss', x: p.x, y: p.y }); } else if (p.t === 'L' && q.t === 'G') { q.t = 'S'; q.burnt = 1; } else if (p.t === 'G' && q.t === 'L') { p.t = 'S'; p.burnt = 1; } } } } }
        for (const p of gs) for (const w of S) hitSeg(p, w); }
    }
    for (const p of gs) { const v = Math.abs(p.x - p.px) + Math.abs(p.y - p.py); if (v > .012) mv++; if (p.y < -2) p.gone = 1; } if (gs.some(p => p.gone)) this.g = gs.filter(p => !p.gone);
    this.body(this.hero, S, true); for (const k of this.husks) if (!k.dead) this.body(k, S, false); this.idle = mv < Math.max(2, gs.length * .02) ? this.idle + DT : 0;
    const H = this.hero; if (!H.dead) { let gold = 0; for (const p of this.g) { const dx = Math.abs(p.x - H.x), dy = p.y - H.y; if (dx < H.w + R + .1 && dy > -.3 && dy < H.h + .2) { if (p.t === 'L') return this.lose('lava'); if (p.t === 'G' && !p.got) { p.got = 1; } } else if (p.t === 'G' && !p.got && this.idle > .15 && dx < 4.2 && dy > -.6 && dy < 3 && !S.some(w => cross(H.x, H.y + .8, p.x, p.y, w))) p.got = 1; if (p.got) gold++; } H.gold = gold; for (const k of this.husks) if (!k.dead && Math.abs(k.x - H.x) < 1.2 && Math.abs(k.y - H.y) < 1.2) return this.lose('husk'); }
    for (const k of this.husks) if (!k.dead) for (const p of this.g) if ((p.t === 'L' || (p.t === 'S' && !p.burnt && p.y - p.py < -.06)) && Math.abs(p.x - k.x) < k.w + R && p.y > k.y - .3 && p.y < k.y + k.h) { k.dead = 1; this.ev.push({ e: 'pop', x: k.x, y: k.y + .8 }); break; }
    if (!H.dead && !this.over && H.gold >= this.need && this.husks.every(k => k.dead || !this.L.kill)) { this.hold = (this.hold || 0) + DT; if (this.hold > .7) { this.over = 1; this.ev.push({ e: 'end', win: 1 }); } } else this.hold = 0;
    if (!this.over && this.pins.every(p => !p.on) && this.idle > 1.2) this.lose('empty');
  }
  lose(why) { this.over = -1; this.why = why; this.hero.dead = why === 'empty' ? 0 : 1; this.ev.push({ e: 'end', win: 0, why }); }
  body(b, S, hero) { // standing figures: fall until something solid is under the feet
    if (!hero) { const H = this.hero; const clearLine = Math.abs(H.y - b.y) < 1.2 && !S.some(w => { const lo = Math.min(H.x, b.x), hi = Math.max(H.x, b.x), y = b.y + .7; const y0 = Math.min(w.a[1], w.b[1]), y1 = Math.max(w.a[1], w.b[1]), mx = (w.a[0] + w.b[0]) / 2; return mx > lo && mx < hi && y0 - .2 < y && y1 + .2 > y; }) && !this.g.some(p => p.t !== 'W' && p.y > b.y + .2 && p.y < b.y + 1.4 && p.x > Math.min(H.x, b.x) + 1 && p.x < Math.max(H.x, b.x) - 1); if (clearLine) { b.x += Math.sign(H.x - b.x) * 2.6 * DT; b.dir = Math.sign(H.x - b.x); b.ph = (b.ph || 0) + DT * 5; } else b.dir = 0; }
    b.vy -= G * .6 * DT; let ny = b.y + b.vy * DT, sup = -99; for (const w of S) { const x0 = Math.min(w.a[0], w.b[0]) - .1, x1 = Math.max(w.a[0], w.b[0]) + .1; if (b.x < x0 || b.x > x1 || x1 - x0 < .5) continue; const k = clamp01((b.x - w.a[0]) / (w.b[0] - w.a[0] || 1e-6)), y = w.a[1] + (w.b[1] - w.a[1]) * k + w.r; if (y <= b.y + .35 && y > sup) sup = y; } if (ny < sup) { ny = sup; b.vy = 0; } b.y = ny; if (b.y < -3 && !b.dead) { if (hero) { if (!this.over) this.lose('fall'); } else b.dead = 1; }
  }
}
const cross = (ax, ay, bx, by, w) => { const d = (p, q, r, s, t, u) => (r - p) * (u - q) - (s - q) * (t - p); const a = d(ax, ay, bx, by, w.a[0], w.a[1]), b = d(ax, ay, bx, by, w.b[0], w.b[1]), c = d(w.a[0], w.a[1], w.b[0], w.b[1], ax, ay), e = d(w.a[0], w.a[1], w.b[0], w.b[1], bx, by); return a * b < 0 && c * e < 0; };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
function hitSeg(p, w) { const ax = w.a[0], ay = w.a[1], dx = w.b[0] - ax, dy = w.b[1] - ay, k = clamp01(((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1e-9)), qx = p.x - ax - dx * k, qy = p.y - ay - dy * k, d2 = qx * qx + qy * qy, m = R + w.r; if (d2 >= m * m || d2 < 1e-9) return; const d = Math.sqrt(d2), s = (m - d) / d; p.x += qx * s; p.y += qy * s; const f = .25; p.px += (p.x - p.px) * f * Math.abs(qy / d) * .35; }
export function playOrder(L, order, wait = 2.6) { const s = new VaultSim(L); let next = .3, k = 0; while (!s.over && s.t < 60) { if (k < order.length && s.t > next && (s.idle > .35 || s.t > next + 6)) { s.pull(order[k++]); next = s.t + wait; } s.update(); s.ev.length = 0; } return { win: s.over > 0, why: s.why, gold: s.hero.gold, need: s.need, t: s.t, n: s.g.length, pulls: s.pulls }; }
