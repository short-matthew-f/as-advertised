// The Fort: kill, scoop, spend, grow. Everything is bought by standing on it.
// Rules only. What happened goes into s.ev; the view turns that into noise and sparks.
import { Rng, clamp } from '../core/rng.js';
import { FK, PLOTS, PATHS, FROM, WALLHP, STONEHP, BOSSES } from './fort_data.js';
import { planWave, startWave, spawn, foeAI, hit, ignite, rock, hitBoulder, go, slam } from './fort_foes.js';
import { makeOffer, restock, apply, luck } from './fort_goods.js';
import { startSiege, siegeAI, hitThing, targets, keepIn, REACH } from './fort_siege.js';
export { FK, PLOTS, BOSSES, THEMES } from './fort_data.js';
export { GOODS, PAIRS } from './fort_goods.js';
export { fortBot } from './fort_bot.js';
export { REACH } from './fort_siege.js';

const FIRST = { tower: 1, wall: 1, brazier: 1 };
export const STREAK = { hold: 3.2, x2: 8, x3: 20 };
const FENCE = 8.2, SEEN = 300;

export class FortSim {
  constructor(o) {
    this.o = o; const d = this.d = o.tier, r = this.rng = new Rng(o.seed);
    this.power = o.power ?? 1; this.twist = o.twist;
    this.un = o.un; this.endless = !!o.endless;
    Object.assign(this, { t: 0, ev: [], over: 0, wave: 0, phase: 'calm', tm: 12, pops: 0, earned: 0, low: 1, foes: [], coins: [], arrows: [], shells: [], lobs: [], patches: [], crew: [], porters: [], popups: [], spawnQ: [], plots: [], watch: [] });
    Object.assign(this, { boulder: null, camp: null, tgate: null, tents: [], runner: null, runnerAt: 0, chest: null, decoy: null, rope: null, helper: null, offer: null, on: null, payT: 0, payN: 0, lock: null, leapAt: 0, sale: null });
    this.st = { goods: 0, forks: 0, horns: 0, early: 0, best: 0, taken: 0, chests: 0, deaths: 0 };
    this.goods = {}; this.pairs = {}; this.owed = 0; this.cs = 0; this.R = FENCE;
    this.waves = o.waves ? o.waves : this.endless ? 1e9 : (d < 8 ? 6 : 7) - (o.twist === 'clock' ? 1 : 0); this.every = 30;
    const li = o.lanes ?? (d < 1 ? 0 : d < 3 ? 1 : d < 6 ? r.i(1, 3) : d < 9 ? r.i(3, 5) : r.i(4, 6));
    this.lanes = PATHS[li].map((a, i) => this.path(a * Math.PI / 180, i));
    // You march out by the road that goes most nearly up the screen, where you can see furthest.
    this.out = this.lanes.reduce((b, L, i) => Math.sin(L.a) > Math.sin(this.lanes[b].a) + .01 ? i : b, 0);
    this.hearth = { x: 0, y: 0, hp: 100, max: 100, lv: 1, fl: 0 };
    const hp = 60 * (.7 + .3 * this.power);
    this.h = { x: 0, y: 0, hp, max: hp, face: Math.PI / 2, sp: 5.6 * (o.walk || 1), dmg: 4.6 * this.power, rate: 2.5, range: 6.4, cap: 20 + (d > 3 ? 10 : 0) + (d > 8 ? 10 : 0), stack: 16 + Math.round(d * 2.6) + (o.bank || 0), at: 0, dead: 0, hurt: 0, fl: 0, walk: 0, inv: 0, mv: 0 };
    this.streak = { n: 0, t: 0, best: 0 };
    this.hornNeed = Math.round(15 * (o.horn || 1)); this.hornC = this.hornNeed * .5;
    this.cm = 1 + d * .015;
    this.layOut(r); this.home = this.clearing(); Object.assign(this.h, this.home);
    if (o.gate) { this.build(this.plots.find(p => p.type === 'wall')); this.ev.length = 0; }
    const start = o.crew ? Math.min(6, Math.floor(o.crew / 6)) : 0;
    for (let i = 0; i < start; i++) this.crew.push(this.soldier(r.r(-2, 2), 3 + r.r(0, 1), -1, 1));
    // one wave in the middle has a chest runner in it, sometimes two
    this.runnerIn = this.endless ? [] : [r.i(2, 3), ...(this.waves > 5 ? [r.i(4, this.waves - 1)] : [])];
    this.next = planWave(this, 1); if (this.twist === 'flash') this.newSale();
    if (this.has('peddler') && (!this.un || this.un.includes('head'))) this.bringCart();
  }
  has(k) { return this.endless || this.d >= FROM[k]; }
  good(id) { return this.goods[id] || 0; }
  bossId() { return this.endless ? ((this.o.boss ?? 0) + Math.max(0, Math.floor(this.wave / 5) - 1)) % 5 : (this.o.boss ?? this.o.region ?? 0) % 5; }

  // ---------- the ground ----------
  layOut(r) {
    const L = this.lanes, d = this.d, ruins = this.twist === 'ruins', free = [];
    this.cartAt = null;
    L.forEach((l, i) => {
      const g = l.gate, a = l.a, px = -Math.sin(a), py = Math.cos(a), late = i > 0 && L.length > 2 ? 2 : 1, bx = g.x - Math.cos(a) * 1.3, by = g.y - Math.sin(a) * 1.3;
      // two roads close together share the one between them
      const tower = (x, y, need) => {
        if (this.plots.every(p => p.type !== 'tower' || Math.hypot(p.x - x, p.y - y) > 2.6)) this.addPlot('tower', x, y, need, i);
      };
      tower(bx + px * 2.7, by + py * 2.7, i === 0 ? 1 : late); this.addPlot('wall', g.x, g.y, i === 0 ? 1 : late, i); tower(bx - px * 2.7, by - py * 2.7, 2);
      if (this.twist === 'night') { const b = this.at(l, l.gs - 4.6, i % 2 ? 2.1 : -2.1); this.addPlot('brazier', b.x, b.y, 1, i); }
    });
    for (let k = 0; k < 18; k++) for (const rr of [3.9, 6.6]) {
      const a = k / 18 * 6.283 + .17, x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (this.plots.every(p => (p.x - x) ** 2 + (p.y - y) ** 2 > 6.2) && L.every(l => segDist(x, y, 0, 0, l.gate.x, l.gate.y) > 1.7)) free.push({ x, y, rr });
    }
    this.addPlot('hearth', 0, -2.7, 1);
    // The cart gets its spot first: close to the hearth, on the side the fighting is, and not in front of anything you pay for.
    const g = L[this.out].gate, dg = f => Math.hypot(f.x - g.x, f.y - g.y), front = this.plots.flatMap(p => p.type === 'hearth' ? [p] : [p, ...(p.type === 'brazier' ? [] : [-.98, 0, .98].map(k => { const q = this.fronts(p)[0]; return { x: q.x + q.ux * k, y: q.y + q.uy * k }; }))]);
    const cover = f => front.filter(q => hides(f, q.x, q.y)).length, near = free.filter(f => f.rr < 5 && (f.x ** 2 + (f.y + 2.7) ** 2) > 8).sort((a, b) => cover(a) * 9 + dg(a) - cover(b) * 9 - dg(b))[0];
    this.cartAt = near ? { x: near.x, y: near.y } : { x: 3.4, y: -1.2 };
    r.shuffle(free); free.sort((a, b) => a.y - b.y);
    const kept = [], clear = (x, y, r) => this.plots.every(p => Math.hypot(p.x - x, p.y - y) > r) && Math.hypot(this.cartAt.x - x, this.cartAt.y - y) > r && !hides(this.cartAt, x, y);
    for (const p of this.plots) if (p.type === 'wall' || p.type === 'tower') {
      const a = L[p.lane].a, b = p.type === 'wall' ? 1.55 : 1.95;
      for (const k of [-.98, .98]) kept.push([p.x - Math.cos(a) * b - Math.sin(a) * k, p.y - Math.sin(a) * b + Math.cos(a) * k]);
    }
    const put = (type, need) => {
      const front = f => type === 'barracks' && this.has('fork') ? [[f.x - .98, f.y - 1.45], [f.x + .98, f.y - 1.45]] : [[f.x, f.y - 1.45]];
      for (const strict of [1, 0]) for (let i = 0; i < free.length; i++) { // roomy spots first, anything that fits second
        const f = free[i];
        if (!clear(f.x, f.y, 2.4) || (strict && (kept.some(k => Math.hypot(k[0] - f.x, k[1] - f.y) < 1.55) || front(f).some(q => !clear(q[0], q[1], 1.55) || kept.some(k => Math.hypot(k[0] - q[0], k[1] - q[1]) < 1.55))))) continue;
        free.splice(i, 1); this.addPlot(type, f.x, f.y, need); kept.push(...front(f)); return;
      }
    };
    // No two forts sell the same things. The first one keeps to the plain list.
    let list = [['pack', 1], ['barracks', 2], ['porter', 2], ['bow', 2], ['mill', 2], ['boots', 3], ['mortar', 3], ['frost', 3]];
    if (d >= 1) {
      const early = r.shuffle(['mill', 'porter', 'bow', 'barracks', 'pack', 'boots']), late = r.shuffle(['mortar', 'frost']);
      list = [[early[0], 1], [early[1], 1], [late[0], 2], [early[2], 2], [early[3], 2], [late[1], 3], [early[4], 3]]; // the sixth is simply not for sale here
      if (!list.some(q => q[0] === 'barracks')) list[list.length - 1][0] = 'barracks';
      if (L.length > 2) list.push(['barracks', 3]);
    }
    for (const [t, n] of list) put(t, n);
    this.settle(); this.repark();
    if (ruins) for (const p of this.plots) if (p.type !== 'hearth') { p.ruin = 1; p.need = 1; }
    // these two only need a door: repaired straight to level 2
    if (ruins) r.shuffle(this.plots.filter(p => p.ruin && (p.type === 'tower' || p.type === 'wall'))).slice(0, 2).forEach(p => p.good = 1);
  }
  // In a crowded yard the cart may still stand in front of something. Then it looks for a gap once everything else has its place.
  repark() {
    const all = []; let b = null, bs = 1e9;
    for (const p of this.plots) {
      all.push({ x: p.x, y: p.y, r: 2.1 }); if (p.type === 'hearth') continue;
      const q = p.pad, two = PLOTS[p.type].fork && this.has('fork'); for (const k of two ? [-.98, 0, .98] : [0]) all.push({ x: q.x + q.ux * k, y: q.y + q.uy * k, r: 1.6 });
    }
    const cover = c => all.filter(q => hides(c, q.x, q.y)).length, g = this.lanes[this.out].gate; if (!cover(this.cartAt)) return;
    for (let x = -7; x <= 7; x += .5) for (let y = -7; y <= 7; y += .5) {
      const c = { x, y }, m = Math.hypot(x, y); if (m < 3 || m > 7 || all.some(q => Math.hypot(q.x - x, q.y - y) < q.r)) continue;
      const v = cover(c) * 9 + Math.hypot(g.x - x, g.y - y) * .5 + m; if (v < bs) { bs = v; b = c; }
    }
    if (b && cover(b) < cover(this.cartAt)) this.cartAt = b;
  }
  // A bit of open yard towards the gate. You start here, come back here, and get paid here, so nothing may drink coins within reach of it.
  clearing() {
    const a = this.lanes[this.out].a; let b = null, bs = -1e9;
    for (let i = 0; i < 36; i++) for (const r of [2.7, 3.3, 3.9, 4.5, 5.1]) {
      const q = i * .1745, x = Math.cos(q) * r, y = Math.sin(q) * r; let room = Math.hypot(x - this.cartAt.x, y - this.cartAt.y) - .4;
      for (const p of this.plots) for (const o of [p, ...(p.type === 'hearth' ? [] : this.pads({ ...p, lv: 1 })), ...(PLOTS[p.type].fork ? this.pads({ ...p, lv: 2 }) : [])]) room = Math.min(room, Math.hypot(x - o.x, y - o.y));
      const v = Math.min(room, 2.3) * 3 + Math.cos(q - a) - Math.abs(r - 3.6) * .2;
      if (v > bs) { bs = v; b = { x, y }; }
    }
    return b;
  }
  addPlot(type, x, y, need = 1, lane = 0) {
    const p = { id: this.plots.length, type, x, y, need, lane, lv: 0, paid: 0, hp: 0, max: 0, at: 0, fl: 0, pop: 0, fork: null, popup: null, ice: 0, ruin: 0, born: this.t };
    this.plots.push(p);
    return p;
  }
  path(a, i) {
    const bend = this.rng.r(-.38, .38), pts = [];
    for (const [rad, k] of [[33, 1], [26, .9], [19, .55], [13.5, .15], [8.2, 0], [1.7, 0]]) {
      const b = a + bend * k; pts.push({ x: Math.cos(b) * rad, y: Math.sin(b) * rad });
    }
    const sp = spline(pts), l = [0]; for (let k = 1; k < sp.length; k++) l.push(l[k - 1] + Math.hypot(sp[k].x - sp[k - 1].x, sp[k].y - sp[k - 1].y));
    const L = { a, pts: sp, len: l, total: l[l.length - 1], i }; let gi = 0, si = 0;
    sp.forEach((p, k) => { const q = Math.hypot(p.x, p.y); if (q > FENCE) gi = k; if (q > 24.5) si = k; });
    L.gs = l[gi]; L.gate = sp[gi]; L.s0 = l[si]; return L;
  }
  at(L, s, off = 0) {
    const l = L.len; let lo = 0, hi = l.length - 1;
    s = clamp(s, 0, L.total - .001);
    while (hi - lo > 1) { const m = lo + hi >> 1; l[m] <= s ? lo = m : hi = m; }
    const a = L.pts[lo], b = L.pts[hi], k = (s - l[lo]) / (l[hi] - l[lo] || 1), dx = b.x - a.x, dy = b.y - a.y, q = Math.hypot(dx, dy) || 1;
    return { x: a.x + dx * k - dy / q * off, y: a.y + dy * k + dx / q * off, a: Math.atan2(dy, dx) };
  }
  wallOf(lane) { return this.plots.find(p => p.type === 'wall' && p.lane === lane); }
  soldier(x, y, home, lv = 1, fork) {
    const k = 1 + (lv - 1) * .6, p = this.power ** .5, hp = 26 * k * p * (this.o.crewHp || 1) * (fork === 'shields' ? 2.4 : 1);
    return { x, y, home, lv, fork, hp, max: hp, dmg: 6 * k * p * (fork === 'wild' ? 1.7 : 1), at: 0, fl: 0, ph: this.rng.r(0, 9), face: 0, mv: 0 };
  }
  // spikes, fire and frost keep pace with them, except in endless, where something has to give
  bite() { return this.endless ? Math.min(this.hpk(), 5 + this.wave * .3) : this.hpk(); }
  hpk() { // how tough they are: early waves barely change with the tier, late ones a great deal
    const K = this.o.K || {}, d = this.d, at = this.wave + (this.o.waves ? 1.2 : 0); // the finale's fort is short, so it starts further in
    const w = this.phase === 'push' ? at * (K.p ?? .5) : at, deep = this.endless ? 1 + (w / 7) ** 2 : 1; // endless does have to end
    const late = (K.q ?? .09) * Math.min(1, .1 + d * .35) * (this.endless ? .4 : 1); // the first fort forgives almost anything
    const tier = (K.d ?? .25) * Math.sqrt(d) + Math.max(0, d - 7) * .1; // climbs quickly through the first seas, then levels off, then the last one bites
    // Half price for you, so a fifth more for them. On the clock there is no rest, so they are softer.
    // At night the first waves come before there are braziers, and a small number is held against you less than anywhere else.
    const rule = K.r ?? ({ flash: 1.2, clock: .8, ruins: 2.05, towers: 1.33, night: .92 * Math.min(1, .85 + w * .05) * Math.min(1, this.power / 1.4) ** .6 }[this.twist] || 1);
    return (1 + w * .08 + w * w * late) * (1 + tier * (.4 + .12 * Math.min(w, 8))) * rule * deep;
  }

  // ---------- plots ----------
  forked(p) { return p.lv === 2 && PLOTS[p.type].fork && this.has('fork'); }
  cost(p) {
    const c = PLOTS[p.type].costs[p.lv] + (p.times || 0) * 8; if (!(c > 0)) return 0;
    return Math.max(3, Math.round(c * this.cm * (p.ruin && !p.lv ? .5 : 1) * (this.sale === p ? .5 : 1)));
  }
  open(p) {
    if (p.popup || p.ice || (p.type === 'ram' && this.tgate?.hp <= 0)) return false;
    // the first thing anyone buys is something that fights. The hearth waits for that, and in the first fort so does the rest
    if (!this.began && !FIRST[p.type] && (p.type === 'hearth' || this.d < 1)) return false;
    if (p.type === 'hire') return this.crew.length < 30 && (this.tgate.hp <= 0 || !this.watch.some(w => !w.lv));
    const H = this.hearth.lv, n = PLOTS[p.type].costs.length; if (p.type === 'hearth') return p.lv < 2;
    if (p.type === 'watch' || p.type === 'ram') return !p.lv;
    return H >= p.need && p.lv < n && (p.lv === 0 || H > p.lv || p.type === 'brazier' || (this.forked(p) && H > 1)) && !(p.lv === 2 && PLOTS[p.type].fork && !this.has('fork'));
  }
  // Where to stand. Upgrades are bought in front of the building, not on it. A fork is two pads side by side with one shared pot.
  pads(p) {
    if (p.px != null) return [{ x: p.px, y: p.py, side: 0 }];
    if (!p.lv || p.type === 'hearth') return [{ x: p.x, y: p.y, side: 0 }];
    const q = p.pad; if (!this.forked(p)) return [{ x: q.x, y: q.y, side: 0 }];
    return [{ x: q.x - q.ux * .98, y: q.y - q.uy * .98, side: 0 }, { x: q.x + q.ux * .98, y: q.y + q.uy * .98, side: 1 }];
  }
  // Finds every building a place in front of it to be paid for, clear of everything else you could be standing on.
  settle() {
    const taken = this.plots.map(p => ({ x: p.x, y: p.y, p })); taken.push({ ...this.cartAt, p: null });
    const order = { wall: 0, tower: 1 }, list = this.plots.filter(p => p.type !== 'hearth').sort((a, b) => (order[a.type] ?? 2) - (order[b.type] ?? 2));
    for (const p of list) {
      const two = PLOTS[p.type].fork && this.has('fork'), ends = q => two ? [[q.x - q.ux * .98, q.y - q.uy * .98], [q.x + q.ux * .98, q.y + q.uy * .98]] : [[q.x, q.y]];
      let best = null, bs = -1;
      for (const q of this.fronts(p)) {
        let room = 1.55;
        for (const [x, y] of ends(q)) {
          for (const o of taken) if (o.p !== p || p.type !== 'wall') room = Math.min(room, Math.hypot(o.x - x, o.y - y) + (o.p === p ? .3 : 0));
          room = Math.min(room, Math.hypot(x, y) - .9); if (hides(this.cartAt, x, y)) room = Math.min(room, 1.42);
        }
        if (room > bs + .02) { bs = room; best = q; } if (room >= 1.55) break;
      }
      p.pad = best; for (const [x, y] of ends(best)) taken.push({ x, y, p });
    }
  }
  fronts(p) { // where the pad could go, best first
    const out = [], add = (x, y, ux, uy) => {
      if (ux < 0) { ux = -ux; uy = -uy; } for (const k of [0, .8, -.8, 1.5, -1.5]) out.push({ x: x + ux * k, y: y + uy * k, ux, uy });
    };
    if (p.type === 'wall' || p.type === 'tower') { // these face the road, so they are paid for from the yard side
      const a = this.lanes[p.lane].a, c = Math.cos(a), n = Math.sin(a), b = p.type === 'wall' ? 1.55 : 1.95 + Math.max(0, -n) * .8;
      if (p.type === 'wall') out.push({ x: p.x - c * b, y: p.y - n * b, ux: n > 0 ? n : -n, uy: n > 0 ? -c : c });
      else for (const k of [b, b + .8, b + 1.5]) add(p.x - c * k, p.y - n * k, -n, c);
    }
    if (p.type !== 'wall') for (const k of [1.45, 1.9, 2.4]) add(p.x, p.y - k, 1, 0);
    return out;
  }
  // Coins only leave your pack while your feet are inside the painted box and you have stopped walking.
  // One stop buys one thing: after that, nothing here takes a coin until you have stepped out of the box.
  boxR(p) { return p.lv && p.type !== 'hearth' ? .78 : 1.04; }
  pay(dt) {
    const h = this.h, K = this.lock; let on = null, bd = 1e9;
    if (K && Math.max(Math.abs(K.x - h.x), Math.abs(K.y - h.y)) > K.r) this.lock = null;
    for (const p of this.plots) {
      if (!this.open(p)) continue;
      const R = this.boxR(p);
      for (const q of this.pads(p)) {
        const v = Math.max(Math.abs(q.x - h.x), Math.abs(q.y - h.y));
        if (v < R && v < bd) { bd = v; on = { p, side: q.side, x: q.x, y: q.y }; }
      }
    }
    const wait = on && this.forked(on.p) ? .7 : .38;
    if (on?.p !== this.on?.p || on?.side !== this.on?.side) { this.on = on; this.payN = 0; this.payT = wait; }
    if (h.mv > .2) this.payT = Math.max(this.payT, this.payN ? .12 : wait); // a step inside the box you are paying at only interrupts it
    if (!on || this.lock || h.stack <= 0 || h.mv > .2) return;
    this.payT -= dt; const p = on.p;
    while (this.payT <= 0 && h.stack > 0) {
      this.payN++; this.payT += Math.max(.016, .1 - this.payN * .006);
      h.stack--; p.paid++;
      this.ev.push({ e: 'pay', p, side: on.side, k: p.paid / this.cost(p) });
      if (p.paid >= this.cost(p)) { this.lock = { p, x: on.x, y: on.y, r: this.boxR(p) + .1 }; this.build(p, on.side); this.on = null; this.payN = 0; break; }
    }
  }
  build(p, side = 0) {
    const h = this.h, F = PLOTS[p.type].fork; if (this.forked(p)) { p.fork = F[side][0]; this.st.forks++; } else if (p.lv === 2 && F) p.fork = F[0][0];
    const fixed = p.ruin && !p.lv; p.lv += fixed && p.good ? 2 : 1;
    p.ruin = 0; p.paid = 0;
    if (p.type === 'hire') { this.hire(p); return; }
    p.pop = 1; if (!this.began) this.begin();
    if (this.sale === p) this.sale = null;
    if (p.type !== 'hearth') this.ev.push({ e: 'build', p, fork: p.lv === 3 ? p.fork : null });
    if (p.type === 'wall') { p.max = p.fork === 'stone' ? STONEHP : WALLHP[p.lv]; p.hp = p.max; }
    if (p.type === 'hearth') this.grow();
    if (p.type === 'pack') h.cap += 20; if (p.type === 'bow') { h.dmg *= 1.42; h.range += .4; } if (p.type === 'boots') h.sp += .9;
    if (p.type === 'porter') this.porters.push({ x: p.x, y: p.y, n: 0, p, tgt: null, ph: 0 });
    if (p.type === 'watch') { this.st.taken++; this.charge(6); this.ev.push({ e: 'taken', p }); }
    if (p.type === 'ram') { p.roll = .55; this.ev.push({ e: 'ram', p }); }
  }
  begin() { // the first building stands, so the rest of the plots drop in
    this.began = 1; let i = 0;
    for (const p of this.plots) if (p.type === 'hearth' || (this.d < 1 && !FIRST[p.type] && p.need < 2)) p.born = Math.max(.01, this.t + .5 + i++ * .3);
  }
  hire(p) { // three of theirs change sides. Each lot asks for more than the last
    p.lv = 0; p.times = (p.times || 0) + 1; this.st.hired = (this.st.hired || 0) + 1;
    for (let i = 0; i < 3; i++) this.crew.push(this.soldier(p.x + i * .7 - .7, p.y - .8, -1, this.d < 4 ? 1 : 2));
    this.charge(3); this.ev.push({ e: 'hired', p });
  }
  // The camp goes up a size. It should feel like the best moment of the fort: everything mends, everyone near is thrown back, new ground opens.
  grow() {
    const H = this.hearth; H.lv++; H.max += 60; H.hp = H.max; let i = 0;
    for (const p of this.plots) { if (p.type === 'wall' && p.lv) p.hp = p.max; if (p.need === H.lv) p.born = this.t + .5 + i++ * .16; }
    for (const f of this.foes) if (!f.dead && Math.hypot(f.x, f.y) < 13 && f.k !== 'roller') {
      this.hit(f, this.h.dmg * 2, { splash: 1 }); if (f.k === 'boss') f.stun = Math.max(f.stun, 1); else f.kb = .55;
    }
    for (const q of [...this.popups]) this.unpop(q); for (const p of this.plots) p.ice = 0;
    this.h.hp = this.h.max; this.hornC = this.hornNeed; this.ev.push({ e: 'tier', lv: H.lv, n: i });
  }
  lower(p) { // a building loses a level; the coins in it are gone, the plot is not
    p.lv = Math.max(0, p.lv - 1); p.paid = 0;
    p.fork = null; p.ice = 0;
    if (p.type === 'wall') { p.max = WALLHP[p.lv]; p.hp = p.max * .5; }
    this.ev.push({ e: 'broke', p });
  }
  popup(p) {
    const hp = this.h.dmg * 4, q = { p, x: p.x, y: p.y, hp, max: hp, fl: 0, kind: 'popup' };
    p.popup = q; this.popups.push(q);
    this.ev.push({ e: 'popup', p });
  }
  unpop(q) {
    q.p.popup = null; q.dead = 1;
    this.popups = this.popups.filter(p => p !== q); this.drop(q.x, q.y - 1, 3);
    this.ev.push({ e: 'popx', x: q.x, y: q.y, p: q.p });
  }
  newSale() {
    const c = this.plots.filter(p => p !== this.sale && this.open(p) && this.cost(p) >= 10);
    if (!c.length) { this.sale = null; return; }
    this.sale = this.rng.pick(c);
    this.ev.push({ e: 'sale', p: this.sale });
  }

  // ---------- coins, streak, horn ----------
  drop(x, y, n) {
    n = Math.round(n); let big = n >= 12 ? Math.floor((n - 6) / 5) : 0; const count = n - big * 4;
    for (let i = 0; i < count; i++) {
      const a = this.rng.r(0, 6.28), v = this.rng.r(1, 3.4);
      this.coins.push({ x, y, z: .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: this.rng.r(3, 5.5), t: 0, got: 0, v: i < big ? 5 : 1 });
    }
    if (this.coins.length > 260) this.coins.splice(0, this.coins.length - 260);
  }
  mult() { return !this.has('streak') ? 1 : this.streak.n >= STREAK.x3 ? 3 : this.streak.n >= STREAK.x2 ? 2 : 1; }
  chain(f) {
    const k = this.streak;
    if (!this.has('streak')) return;
    k.n++; k.t = STREAK.hold;
    if (k.n > k.best) k.best = this.st.best = k.n;
    if (k.n === STREAK.x2 || k.n === STREAK.x3) this.ev.push({ e: 'streak', m: this.mult(), n: k.n });
  }
  unchain(why) { const k = this.streak; if (k.n >= STREAK.x2) this.ev.push({ e: 'streakend', n: k.n, why }); k.n = 0; k.t = 0; }
  charge(n) {
    const w = this.hornC; this.hornC = Math.min(this.need(), this.hornC + n);
    if (w < this.need() && this.hornC >= this.need()) this.ev.push({ e: 'hornfull' });
  }
  need() { return this.hornNeed * (this.good('loudhorn') > 1 ? .67 : 1); }
  gain(n) {
    const h = this.h, k = Math.min(n, h.cap - h.stack), all = this.camp ? n : k; // on the last march a full pack is no reason to leave coins behind: they go home with you
    h.stack += k; this.earned += all; this.ev.push({ e: 'coin', n: h.stack, v: all, over: all > k });
    const lv = this.good('coinshot');
    if (!lv) return;
    const need = lv > 1 ? 6 : 10; this.cs = Math.min(need * 2, this.cs + n);
    while (this.cs >= need && this.loose()) this.cs -= need;
  }
  loose() { // coin shot: held back until there is somebody to hit
    const h = this.h, n = this.pairs.change ? 10 : 5, T = this.foes.filter(f => !f.dead && this.seen(f) && (f.x - h.x) ** 2 + (f.y - h.y) ** 2 < 110).sort((a, b) => (a.x - h.x) ** 2 + (a.y - h.y) ** 2 - (b.x - h.x) ** 2 - (b.y - h.y) ** 2);
    if (!T.length) return false;
    for (let i = 0; i < n; i++) this.shoot(h, T[i % T.length], h.dmg * 1.15, { me: 1, coin: 1, sp: 17 + i * .6, z: 1 + i * .12 });
    this.ev.push({ e: 'volley' });
    return true;
  }

  // ---------- being hit ----------
  hurtHero(d) {
    const h = this.h;
    if (h.dead > 0 || h.inv > 0) return;
    h.hp -= d; h.hurt = 3;
    if (h.fl <= 0) h.fl = .7;
    h.acc = (h.acc || 0) + d;
    if (this.streak.n) this.unchain('hit');
    if (h.acc > 9 && h.stack > 0) {
      h.acc = 0;
      if (!this.good('pockets')) { const n = Math.ceil(h.stack * .2); h.stack -= n; this.drop(h.x, h.y, n); this.ev.push({ e: 'spill', n }); }
    }
    if (h.hp <= 0) { this.drop(h.x, h.y, h.stack); this.st.deaths++; this.ev.push({ e: 'herodown', x: h.x, y: h.y }); h.stack = 0; h.dead = this.camp ? 3 : 4; }
  }
  hurtHearth(d) {
    const H = this.hearth; H.hp -= d;
    H.fl = 1; this.low = Math.min(this.low, H.hp / H.max);
    this.ev.push({ e: 'hearth' });
    if (H.hp <= 0 && !this.over) { this.over = -1; this.why = 'hearth'; this.ev.push({ e: 'end', win: 0 }); }
  }
  hurtWall(w, d) {
    w.hp -= d; w.fl = Math.max(w.fl, .4);
    w.hit = this.t;
    if (w.hp <= 0) { this.lower(w); if (!w.lv) w.hp = 0; if (!w.lv && this.pairs.hedge) w.regrow = 7; }
  }
  hurtCrew(c, d) { if (this.pairs.band && c.rage > 0) return; c.hp -= d * (this.good('ironcrew') ? .5 : 1); c.fl = Math.max(c.fl, .3); }
  hurtDecoy(d) {
    const D = this.decoy;
    if (!D) return;
    D.hp -= d; D.fl = 1;
    if (D.hp <= 0) {
      this.decoy = null; this.ev.push({ e: 'straw', x: D.x, y: D.y }); if (this.good('scarecrow') > 1) this.boom(D.x, D.y, 2.8, 26 * this.bite());
    }
  }
  plant() {
    const L = this.lanes[this.cur && this.phase === 'wave' ? this.cur.main : this.next.main], p = this.at(L, L.gs - 3.6), hp = 60 * this.bite() * (this.good('scarecrow') > 1 ? 1.8 : 1);
    this.decoy = { x: p.x, y: p.y, lane: L.i, hp, max: hp, fl: 0 };
  }
  hit(f, d, o) { hit(this, f, d, o); }
  boom(x, y, r, d, fire) {
    this.ev.push({ e: 'boom', x, y, r });
    for (const f of this.foes) if (!f.dead && (f.x - x) ** 2 + (f.y - y) ** 2 < (r + f.r * .5) ** 2) hit(this, f, d, { splash: 1, fire });
  }
  lob(x0, y0, x, y, r, T) { this.lobs.push({ x0, y0, x, y, t: 0, T, r }); this.ev.push({ e: 'lob' }); }
  spawn(q) { return spawn(this, q); }

  // ---------- the button ----------
  action() {
    if (this.over || this.offer) return; const h = this.h;
    if (this.phase === 'calm') {
      const b = 2 + this.wave * 2 + Math.floor(this.tm / 3); this.drop(h.x, h.y, b);
      this.st.early++;
      this.ev.push({ e: 'early', n: b, kept: this.streak.n });
      this.kept = 1; startWave(this);
      return;
    }
    if (this.phase === 'muster') { this.march(); return; }
    if (this.hornC < this.need() || h.dead > 0) return;
    this.hornC = 0; this.st.horns++; const loud = this.good('loudhorn'), R = loud ? 8.5 : 5.2; this.ev.push({ e: 'horn', x: h.x, y: h.y, r: R });
    for (const f of this.foes) if (!f.dead && Math.hypot(f.x - h.x, f.y - h.y) < R + f.r) {
      hit(this, f, h.dmg * 2.4, { splash: 1 });
      if (f.k === 'roller') continue;
      if (f.k === 'boss') f.stun = Math.max(f.stun, .5);
      else f.kb = .5;
      if (loud) f.stun = Math.max(f.stun, 1.8);
    }
    for (const c of this.crew) { c.hp = Math.min(c.max, c.hp + c.max * .5); c.rage = 5; } if (this.streak.n) this.streak.t = STREAK.hold;
  }
  march() { this.ev.push({ e: 'march' }); startSiege(this); }

  // ---------- one step ----------
  update(dt) {
    if (this.over || this.offer) return; this.t += dt; const h = this.h;
    if (this.twist === 'night') this.lights = this.glow();
    this.moveHero(dt); this.waves_(dt); if (this.over) return;
    if (this.phase === 'push') siegeAI(this, dt);
    foeAI(this, dt); if (this.over) return;
    this.plotAI(dt); this.crewAI(dt); rock(this, dt); this.runnerAI(dt); this.flying(dt); this.coinAI(dt);
    this.foes = this.foes.filter(f => !f.dead);
    const k = this.streak;
    if (k.n && this.phase !== 'calm' && this.phase !== 'muster') {
      if (this.foes.some(f => this.seen(f) && Math.hypot(f.x - h.x, f.y - h.y) < 13)) k.t -= dt; if (k.t <= 0) this.unchain('slow');
    }
  }
  moveHero(dt) {
    const h = this.h;
    if (h.dead > 0) {
      h.dead -= dt;
      if (h.dead <= 0) { const q = this.rally(); h.x = q.x; h.y = q.y; h.hp = h.max; h.inv = 2.2; this.ev.push({ e: 'back' }); }
      return;
    }
    h.inv = Math.max(0, h.inv - dt); h.fl = Math.max(0, h.fl - dt * 7);
    h.hurt -= dt;
    if (h.hurt < 0) h.hp = Math.min(h.max, h.hp + (Math.hypot(h.x, h.y) < 5 ? 14 : 6) * dt);
    const m = h.mv = Math.hypot(h.mx || 0, h.my || 0);
    if (m > .05) { h.x += h.mx * h.sp * dt; h.y += h.my * h.sp * dt; h.walk += dt * h.sp * m; h.face = Math.atan2(h.my, h.mx); keepIn(this, dt); }
    h.at -= dt; h.aimT = Math.max(0, (h.aimT || 0) - dt);
    if (h.at <= 0) {
      const t = this.aim();
      if (t) {
        h.at = 1 / h.rate;
        this.shoot(h, t, h.dmg, { me: 1, hop: this.good('ricochet') });
        h.aim = Math.atan2(t.y - h.y, t.x - h.x); h.aimT = .3;
        this.ev.push({ e: 'shoot', me: 1 });
      }
    }
    if (this.good('secondbow')) {
      const q = this.helper ||= { x: h.x, y: h.y, at: 0, face: 0, ph: 0, mv: 0 }, bx = h.x - Math.cos(h.face) * 1.2 + .5, by = h.y - Math.sin(h.face) * 1.2, gap = Math.hypot(bx - q.x, by - q.y);
      q.mv = gap > .5 ? 1 : 0;
      if (q.mv) go(q, bx, by, Math.min(9, h.sp + gap), dt);
      q.at -= dt;
      if (q.at <= 0) {
        const t = this.aim(1.2);
        if (t && !t.bp) {
          q.at = this.pairs.duet ? .42 : .8; q.face = Math.atan2(t.y - q.y, t.x - q.x);
          this.shoot(q, t, h.dmg * (this.good('secondbow') > 1 ? 1.1 : .7), { me: 1, hop: this.good('ricochet') });
        }
      }
    }
    if (this.owed > 0 && !this.offer && Math.hypot(h.x - this.cartAt.x, h.y - this.cartAt.y) < 1.75) this.deal('Take one', 'He says they are all free.');
    this.pay(dt); if (this.phase === 'muster' && Math.hypot(h.x, h.y) > 17) this.march();
  }
  bringCart() { this.owed++; if (!this.stock) this.stock = restock(this); this.ev.push({ e: 'cart', first: this.owed === 1 }); }
  deal(title, sub, chest) { this.offer = makeOffer(this, title, sub, chest ? undefined : this.stock); this.offer.chest = chest; this.ev.push({ e: 'offer' }); }
  take(i) {
    const o = this.offer;
    if (!o) return;
    const q = o.options[i] || o.options[0]; this.offer = null;
    if (o.chest) this.st.chests++;
    else { this.owed--; this.stock = null; }
    this.st.goods++; (this.took ||= []).push(q.id);
    this.ev.push({ e: 'take', id: q.id, name: q.name }); apply(this, q.id);
    if (this.owed > 0 && !o.chest) {
      this.stock = restock(this); this.deal('And another', 'You kept him waiting. He kept count.');
    } else if (!this.owed) this.ev.push({ e: 'cartgo' });
  }
  // What the hero shoots at: the nearest thing worth an arrow.
  aim(more = 0) {
    const h = this.h, R = h.range + more; let b = null, bd = 1e9;
    const see = (t, bias = 0, reach = 0) => {
      const q = Math.hypot(t.x - h.x, t.y - h.y);
      if (q < R + reach && q + bias < bd) { bd = q + bias; b = t; }
    };
    for (const f of this.foes) if (!f.dead && this.seen(f)) see(f, (f.mark ? -1.2 : 0) + (f.k === 'roller' ? -.8 : 0) + (f.guard ? 2.5 : 0), f.k === 'roller' || f.k === 'boss' ? .8 : 0);
    for (const q of this.popups) see(q, .6); if (this.runner) see(this.runner, -2, 1.2);
    if (this.boulder && !this.boulder.back && this.boulder.x != null) {
      const p = this.at(this.lanes[this.boulder.lane], Math.max(0, this.boulder.s - 1.2)); see({ x: p.x, y: p.y, bp: 1 }, -.5, 1);
    }
    for (const t of targets(this)) see(t, 1.8, t.r * .7);
    return b;
  }
  shoot(from, t, d, o = {}) {
    this.arrows.push({ x: from.x, y: from.y, z: o.z ?? .8, t: t.bp ? null : t, bp: t.bp || 0, tx: t.x, ty: t.y, d, sp: o.sp || 19, me: o.me || 0, coin: o.coin || 0, hop: o.hop || 0, thru: o.thru || 0, fire: o.fire || 0, done: o.done });
  }
  strike(a) {
    const t = a.t; if (a.bp) return hitBoulder(this, a.d); if (!t) return;
    if (t.kind === 'camp' || t.kind === 'tgate' || t.kind === 'tent') return hitThing(this, t, a.d);
    if (t.kind === 'popup') { if (t.dead) return; t.hp -= a.d; t.fl = 1; if (t.hp <= 0) this.unpop(t); return; }
    if (t.kind === 'runner') { if (t !== this.runner) return; t.hp -= a.d; t.fl = 1; if (t.hp <= 0) this.caught(); return; }
    if (t.dead) return; const F = a.me && this.good('fire'), burn = F ? this.h.dmg * (F > 1 ? .95 : .55) : a.fire; hit(this, t, a.d, { fire: burn });
    if (!a.hop && !a.thru) return;
    // ricochet picks the nearest neighbour; a longbow arrow carries on in the same direction
    const done = a.done || new Set(); done.add(t);
    let b = null, bd = a.thru ? 30 : 15;
    for (const f of this.foes) {
      if (f.dead || done.has(f)) continue;
      const dx = f.x - t.x, dy = f.y - t.y, q = dx * dx + dy * dy;
      if (q < bd && (!a.thru || (dx * Math.cos(a.dir) + dy * Math.sin(a.dir)) > .85 * Math.sqrt(q))) { bd = q; b = f; }
    }
    if (b) {
      this.shoot(t, b, a.d * (a.thru ? .85 : .65), { ...a, hop: Math.max(0, a.hop - 1), thru: Math.max(0, a.thru - 1), done, z: .8 });
      if (a.hop) this.ev.push({ e: 'hop', x: t.x, y: t.y });
    }
  }
  flying(dt) {
    const h = this.h; for (let i = 0; i < this.arrows.length; i++) {
      const a = this.arrows[i];
      if (a.t && !a.t.dead) { a.tx = a.t.x; a.ty = a.t.y; }
      if (a.bp && this.boulder) { const p = this.at(this.lanes[this.boulder.lane], Math.max(0, this.boulder.s - 1.2)); a.tx = p.x; a.ty = p.y; }
      const dx = a.tx - a.x, dy = a.ty - a.y, q = Math.hypot(dx, dy), st = a.sp * dt;
      if (q > .01) a.dir = Math.atan2(dy, dx);
      if (q <= st + .2) { a.dead = 1; this.strike(a); } else { a.x += dx / q * st; a.y += dy / q * st; }
    }
    this.arrows = this.arrows.filter(a => !a.dead);
    for (const s of this.shells) {
      s.t += dt;
      if (s.t < s.T) continue;
      s.dead = 1; this.boom(s.x, s.y, s.r, s.d, s.fire);
      if (s.fire) this.patches.push({ x: s.x, y: s.y, r: s.r * .85, t: 2.6, d: s.fire });
      if (this.boulder?.x != null && Math.hypot(this.boulder.x - s.x, this.boulder.y - s.y) < s.r + 1) hitBoulder(this, s.d * .7);
    }
    this.shells = this.shells.filter(s => !s.dead);
    for (const p of this.patches) {
      p.t -= dt; for (const f of this.foes) if (!f.dead && (f.x - p.x) ** 2 + (f.y - p.y) ** 2 < p.r * p.r) ignite(this, f, p.d);
    }
    this.patches = this.patches.filter(p => p.t > 0);
    for (const s of this.lobs) {
      s.t += dt;
      if (s.by?.dead) s.dead = 1;
      if (s.dead || s.t < s.T) continue;
      s.dead = 1; if (s.pat) this.camp.played = Math.max(this.camp.played || 0, s.pat);
      if (s.by) { slam(this, s); continue; }
      this.ev.push({ e: 'boom', x: s.x, y: s.y, r: s.r, foe: 1 });
      if (h.dead <= 0 && Math.hypot(h.x - s.x, h.y - s.y) < s.r) this.hurtHero(h.max * .3);
      for (const c of this.crew) if (Math.hypot(c.x - s.x, c.y - s.y) < s.r) { this.hurtCrew(c, c.max * .45); c.fl = 1; }
    }
    this.lobs = this.lobs.filter(s => !s.dead);
  }
  coinAI(dt) {
    const h = this.h, P = this.good('pockets'), R = P ? P > 1 ? 24 : 14 : 5.3; for (const c of this.coins) {
      c.t += dt;
      if (c.z > 0 || c.vz > 0) {
        c.vz -= 17 * dt; c.z += c.vz * dt;
        c.x += c.vx * dt; c.y += c.vy * dt;
        if (c.z < 0) { c.z = 0; c.vz = c.vz < -2 ? -c.vz * .35 : 0; c.vx *= .4; c.vy *= .4; }
        // never further out than you can walk
        const far = Math.hypot(c.x, c.y);
        if (!this.camp && far > REACH + .5) { c.x *= (REACH + .5) / far; c.y *= (REACH + .5) / far; }
      }
      if (h.dead <= 0 && c.t > .35 && (h.stack < h.cap || this.camp)) {
        const dx = h.x - c.x, dy = h.y - c.y, q = dx * dx + dy * dy;
        if (q < R) {
          const k = Math.sqrt(q) || .01;
          if (k < .55) { c.got = 1; this.gain(c.v); } else { c.x += dx / k * 13 * dt; c.y += dy / k * 13 * dt; }
        }
      }
      if (c.t > 45) c.got = 1;
    }
    this.coins = this.coins.filter(c => !c.got);
  }

  // ---------- the shape of the day ----------
  waves_(dt) {
    if (this.phase === 'calm') { this.tm -= dt; if (this.tm <= 0) { this.unchain('calm'); startWave(this); } }
    for (let i = 0; i < this.spawnQ.length;) { if (this.spawnQ[i].at <= this.t) { spawn(this, this.spawnQ[i]); this.spawnQ.splice(i, 1); } else i++; }
    if (this.phase !== 'wave') return; const more = this.wave < this.waves;
    if (this.twist === 'clock' && more) { this.tm = this.every - (this.t - this.waveAt); if (this.tm <= 0) { this.rest(); startWave(this); } return; }
    if (this.spawnQ.length || this.foes.length || this.boulder) return;
    this.ev.push({ e: 'clear', w: this.wave }); this.rest(); this.phase = more ? 'calm' : 'muster'; this.tm = 9;
  }
  rest() { // between waves: pay, mend, and the cart comes round
    const h = this.h, w = this.wave, H = this.hearth;
    this.drop(this.home.x, this.home.y, 11 + w * 3 + (this.twist === 'clock' ? 7 : 0)); H.hp = Math.min(H.max, H.hp + (this.d < 1 ? 16 : 6));
    for (const p of this.plots) if (p.type === 'wall' && p.lv) p.hp = Math.min(p.max, p.hp + p.max * .35);
    const I = this.good('interest');
    if (I && h.dead <= 0) {
      const n = Math.min(60, Math.max(8, Math.round(h.stack * .2)) * I * (this.pairs.compound ? 2 : 1));
      this.drop(h.x, h.y, n);
      this.ev.push({ e: 'interest', n });
    }
    if (this.luck) { this.luck = 0; luck(this); }
    const V = this.good('ironcrew') * 2;
    for (let n = this.crew.filter(c => c.home === -2).length; n < V; n++) this.crew.push(this.soldier(this.rng.r(-1, 1), 2.4, -2, 2));
    if (this.has('peddler') && this.owed < 3) this.bringCart(); if (this.twist === 'flash') this.newSale();
  }
  rally() {
    const w = this.watch.filter(w => w.lv).pop();
    if (w) return { x: w.px, y: w.py };
    if (this.camp) { const L = this.lanes[this.out], p = this.at(L, L.gs + 1.4); return { x: p.x, y: p.y }; }
    return this.home;
  }

  // ---------- the chest runner ----------
  runnerAI(dt) {
    if (this.runnerAt && this.t >= this.runnerAt && this.phase === 'wave') { // straight across, close enough to the fence to be worth leaving it
      this.runnerAt = 0;
      const a = this.rng.r(0, 6.283), side = this.rng.chance(.5) ? 1 : -1, m = 10.8, e = Math.sqrt(21 * 21 - m * m), nx = Math.cos(a), ny = Math.sin(a), hp = this.h.dmg * this.h.rate * 3.1;
      this.runner = { kind: 'runner', x: nx * m - ny * e * side, y: ny * m + nx * e * side, tx: nx * m + ny * e * side, ty: ny * m - nx * e * side, hp, max: hp, fl: 0, ph: 0, face: 0, crumb: 0, r: .6 };
      this.ev.push({ e: 'runner' });
    }
    const q = this.runner; if (q) {
      q.fl = Math.max(0, q.fl - dt * 7); go(q, q.tx, q.ty, 2.9, dt); q.crumb -= dt; if (q.crumb <= 0) { q.crumb = .9; this.drop(q.x, q.y, 1); }
      if (Math.hypot(q.tx - q.x, q.ty - q.y) < .6) { this.runner = null; this.ev.push({ e: 'gone' }); }
    }
    const c = this.chest;
    if (c && this.h.dead <= 0 && Math.hypot(c.x - this.h.x, c.y - this.h.y) < 1.3) {
      this.chest = null; this.deal('His chest', 'He will not be needing it.', 1);
    }
  }
  caught() {
    const q = this.runner; q.dead = 1;
    this.runner = null;
    this.chest = { x: q.x, y: q.y, t: 0 };
    const k = Math.hypot(q.x, q.y);
    if (k > REACH) { this.chest.x *= REACH / k; this.chest.y *= REACH / k; }
    this.drop(q.x, q.y, 6); this.charge(4);
    this.ev.push({ e: 'caught', x: q.x, y: q.y });
  }

  // ---------- night ----------
  glow() {
    const h = this.h, G = [{ x: h.x, y: h.y, r: h.dead > 0 ? 0 : 5.2 }, { x: 0, y: 0, r: 7 + this.hearth.lv }];
    for (const p of this.plots) if (p.lv) {
      if (p.type === 'brazier') G.push({ x: p.x, y: p.y, r: p.lv > 1 ? 9 : 6.6, fire: 1 });
      else if (p.type === 'tower' || p.type === 'watch') G.push({ x: p.x, y: p.y, r: 4.2 });
    }
    if (this.camp) { G.push({ x: this.camp.x, y: this.camp.y, r: 9 }); for (const w of this.watch) if (!w.lv) G.push({ x: w.x, y: w.y, r: 3.6 }); }
    for (const p of this.patches) G.push({ x: p.x, y: p.y, r: p.r + 1.2 }); return G;
  }
  lit(x, y) { return !this.lights || this.lights.some(g => (g.x - x) ** 2 + (g.y - y) ** 2 < g.r * g.r); }
  // Nothing can be shot while it is still far out in the haze, or in the dark. What stands right in front of you is never far out.
  seen(f) { return (this.camp || f.x * f.x + f.y * f.y < SEEN || (f.x - this.h.x) ** 2 + (f.y - this.h.y) ** 2 < (this.h.range + 1) ** 2) && (!this.lights || f.burn > 0 || this.lit(f.x, f.y)); }

  // ---------- buildings ----------
  near(p, R, min = 0) {
    let b = null, bs = -1e9;
    for (const f of this.foes) {
      if (f.dead || !this.seen(f)) continue;
      const q = (f.x - p.x) ** 2 + (f.y - p.y) ** 2, v = f.s + (f.guard ? -30 : 0);
      if (q < R * R && q > min * min && v > bs) { bs = v; b = f; }
    }
    return b;
  }
  towerShot(p) {
    const B = this.boulder;
    if (B && !B.back && B.x != null && p.fork !== 'firepot' && Math.hypot(B.x - p.x, B.y - p.y) < 9.5) {
      p.aim = Math.atan2(B.y - p.y, B.x - p.x);
      this.shoot(p, { x: B.x, y: B.y, bp: 1 }, [0, 4.4, 7.4, 15][p.lv] * this.power ** .5, { z: 2.6, sp: 21 });
      this.ev.push({ e: 'shoot' });
      return .6;
    }
    const lv = p.lv, pw = this.power ** .5, V = this.good('volley'), fire = this.pairs.drill ? 4 * this.bite() : 0;
    p.n = (p.n || 0) + 1; const twice = V && p.n % (V > 1 ? 2 : 3) === 0;
    if (p.fork === 'firepot') {
      const f = this.near(p, 9.6, 1.5);
      if (!f) return .15;
      for (let i = 0; i <= (twice ? 1 : 0); i++) this.pot(p, f, 11 * pw, 1.9, 4.2 * this.bite(), i * .22);
      this.ev.push({ e: 'shoot' });
      return 1.25;
    }
    const long = p.fork === 'longbow', f = this.near(p, long ? 15 : 8.4 + lv * .6); if (!f) return .15;
    p.aim = Math.atan2(f.y - p.y, f.x - p.x);
    for (let i = 0; i <= (twice ? 1 : 0); i++) this.shoot(p, f, (long ? 19 : [0, 4.4, 7.4, 11][lv]) * pw, { z: 2.6 + i * .3, sp: (long ? 27 : 21) - i * 4, thru: long ? 3 : 0, fire });
    this.ev.push({ e: 'shoot' });
    return long ? .62 : [0, .75, .55, .42][lv];
  }
  pot(p, f, d, r, fire, late = 0) {
    const T = .75 + late, K = FK[f.k], q = this.at(this.lanes[f.lane], f.s + (f.st === 'road' && f.mv ? K.sp * T * .8 : 0), f.off), on = f.st === 'road';
    this.shells.push({ x0: p.x, y0: p.y, x: on ? q.x : f.x, y: on ? q.y : f.y, t: 0, T, d, r, fire });
  }
  // A popup switches a building off, and while it is up it bills you. A coin at a time, but it does not stop.
  billing(dt) {
    for (const q of this.popups) {
      q.bill = (q.bill ?? .9) - dt; if (q.bill > 0) continue;
      q.bill = 2.4; if (this.h.dead > 0 || !this.h.stack) continue;
      this.h.stack--; this.ev.push({ e: 'bill', x: q.x, y: q.y });
    }
  }
  plotAI(dt) {
    this.billing(dt);
    for (const p of this.plots) {
      p.fl = Math.max(0, p.fl - dt * 5); p.pop = Math.max(0, p.pop - dt * 2.2); if (p.regrow > 0 && (p.regrow -= dt) <= 0 && !p.lv) this.build(p);
      if (p.ice && Math.hypot(p.x - this.h.x, p.y - this.h.y) < 2.3 && this.h.dead <= 0) { p.ice = 0; this.ev.push({ e: 'thaw', p }); } if (!p.lv) continue;
      if (p.type === 'wall') { const R = this.good('repair'); if (R && p.hp < p.max) p.hp = Math.min(p.max, p.hp + p.max * .035 * R * dt); continue; }
      if (p.roll > 0 && (p.roll -= dt) <= 0) hitThing(this, this.tgate, 1e9);
      if (p.popup || p.ice) continue;
      p.at -= dt; const lv = p.lv;
      if (p.type === 'tower' && p.at <= 0) p.at = this.towerShot(p) * (1.12 - .12 * this.hearth.lv); // a bigger camp has quicker hands
      if (p.type === 'watch' && p.at <= 0) {
        const t = this.near(p, 11) || targets(this).find(t => Math.hypot(t.x - p.x, t.y - p.y) < 13);
        p.at = t ? .55 : .2;
        if (t) {
          p.aim = Math.atan2(t.y - p.y, t.x - p.x);
          this.shoot(p, t, 9 * this.power ** .5 * (1 + this.d * .03), { z: 2.6, sp: 21 });
          this.ev.push({ e: 'shoot' });
        }
      }
      if (p.type === 'mortar' && p.at <= 0) {
        const f = this.near(p, 15, 4);
        if (f) { p.at = lv > 1 ? 1.7 : 2.5; this.pot(p, f, lv > 1 ? 34 : 19, 2.5, 0, .05); this.ev.push({ e: 'mortar' }); } else p.at = .3;
      }
      if (p.type === 'frost') {
        const R = 6.5 + lv * 1.6;
        for (const f of this.foes) if (!f.dead && (f.x - p.x) ** 2 + (f.y - p.y) ** 2 < R * R) {
          f.slow = .3; if (lv > 1) hit(this, f, dt * 1.5 * this.bite(), { quiet: 1, splash: 1 });
        }
      }
      if (p.type === 'mill' && p.at <= 0 && (this.phase === 'wave' || this.phase === 'push')) {
        p.at = [0, 2.6, 1.6, 1][lv]; const a = Math.atan2(-p.y, -p.x) + this.rng.r(-.7, .7);
        this.coins.push({ x: p.x, y: p.y, z: 1, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2, vz: 4, t: 0, got: 0, v: 1 });
      }
      if (p.type === 'barracks') {
        const want = lv > 2 ? p.fork === 'wild' ? 7 : 5 : 1 + lv * 2, mine = this.crew.filter(c => c.home === p.id).length;
        if (mine < want && p.at <= 0) {
          const q = this.phase === 'push' ? this.rally() : p; p.at = this.phase === 'push' ? 3 : 5.5 - lv;
          this.crew.push(this.soldier(q.x, q.y, p.id, lv, p.fork));
          this.ev.push({ e: 'recruit', p });
        }
      }
    }
    this.porterAI(dt);
  }
  porterAI(dt) {
    for (const w of this.porters) {
      const cap = 6 + w.p.lv * 6, sp = (3.4 + w.p.lv * .6) * dt;
      if (w.n < cap && (!w.tgt || w.tgt.got)) {
        let b = null, bd = 260;
        for (const c of this.coins) {
          if (c.z > .1 || c.tk) continue;
          const q = (c.x - w.x) ** 2 + (c.y - w.y) ** 2;
          if (q < bd && c.x * c.x + c.y * c.y < 300) { bd = q; b = c; }
        }
        w.tgt = b;
        if (b) b.tk = 1;
      }
      const back = w.n >= cap || !w.tgt, tx = back ? this.h.x : w.tgt.x, ty = back ? this.h.y : w.tgt.y;
      if (back && (w.n === 0 || this.h.dead > 0)) { w.mv = 0; continue; }
      const dx = tx - w.x, dy = ty - w.y, q = Math.hypot(dx, dy) || 1; w.x += dx / q * Math.min(sp, q);
      w.y += dy / q * Math.min(sp, q); w.face = Math.atan2(dy, dx);
      w.mv = 1; w.ph += sp * 1.5;
      if (q >= .7) continue;
      if (!back) { if (!w.tgt.got) { w.tgt.got = 1; w.n += w.tgt.v; w.tgt = null; } continue; }
      const n = Math.min(w.n, this.h.cap - this.h.stack);
      if (n > 0) { w.n -= n; this.gain(n); }
    }
  }

  // ---------- crew ----------
  crewAI(dt) {
    const push = this.phase === 'push', h = this.h; this.crew.forEach((c, i) => {
      c.fl = Math.max(0, c.fl - dt * 5); c.at -= dt;
      c.rage = Math.max(0, (c.rage || 0) - dt); c.lun = Math.max(0, (c.lun || 0) - dt * 5);
      c.mv = 0;
      if (this.pairs.union) c.hp = Math.min(c.max, c.hp + c.max * .05 * dt);
      if (c.hp <= 0) { c.dead = 1; this.ev.push({ e: 'crewdown', x: c.x, y: c.y }); return; }
      if (c.thrown > 0) { c.thrown -= dt; const k = Math.max(0, c.thrown - .5) * 2.5; c.x += c.vx * k * dt; c.y += c.vy * k * dt; return; }
      let b = null, bd = push ? 60 : c.fork === 'wild' ? 70 : c.fork === 'shields' ? 16 : 34;
      for (const f of this.foes) {
        if (f.dead || !this.seen(f)) continue;
        const q = (f.x - c.x) ** 2 + (f.y - c.y) ** 2;
        if (q < bd) { bd = q; b = f; }
      }
      if (!b && this.camp) b = targets(this).find(t => Math.hypot(t.x - c.x, t.y - c.y) < 9);
      const sp = 3 * (c.rage ? 1.5 : 1) * (c.fork === 'wild' ? 1.35 : 1);
      if (b) {
        const rr = (b.r || 1.8) + .55, q = Math.hypot(b.x - c.x, b.y - c.y);
        if (q > rr) go(c, b.x, b.y, sp, dt);
        else {
          c.face = Math.atan2(b.y - c.y, b.x - c.x);
          if (c.at <= 0) {
            c.at = c.rage ? .4 : .7; c.lun = 1;
            b.kind ? hitThing(this, b, c.dmg) : hit(this, b, c.dmg, { splash: 1 });
            this.ev.push({ e: 'clang' });
          }
        }
        return;
      }
      let x, y;
      if (push) {
        const a = i * 2.4; x = h.x + Math.cos(a) * (1.4 + i * .09); y = h.y + Math.sin(a) * (1.4 + i * .09);
      } else { // hold the road the sign points at
        const pl = this.plots[c.home], main = (this.phase === 'wave' ? this.cur : this.next).main, L = this.lanes[pl ? (main + (pl.id % 2 && i % 3 === 0 ? 1 : 0)) % this.lanes.length : main], p = this.at(L, L.gs - (c.fork === 'wild' ? 4 : 1.6) - (i % 3) * .8, ((i * .7) % 2.4) - 1.2);
        x = p.x; y = p.y;
        }
      if (Math.hypot(x - c.x, y - c.y) > .5) go(c, x, y, sp * (push ? 1.5 : 1), dt);
    });
    this.crew = this.crew.filter(c => !c.dead); const C = this.crew;
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j], dx = a.x - b.x, dy = a.y - b.y, q = dx * dx + dy * dy;
      if (q < .4 && q > 0) { const k = (.63 - Math.sqrt(q)) * .5 / Math.sqrt(q); a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k; }
    }
  }

  // ---------- how it went ----------
  // The time two good runs in three beat. Fitted with devtools/bench_fort.mjs (skill 2, un=real); fit it again if the waves change.
  par() { return 50 + this.waves * 35 + this.d * 3.5 + ({ ruins: 32, clock: 5, flash: 14, towers: 18, night: 6 }[this.twist] || 0) + (this.o.waves ? 65 : 0) - (this.d < 1 ? 12 : 0); }
  result() {
    const win = this.over > 0, par = this.par(), ok = this.low >= .75, quick = this.t <= par;
    const S = this.st, best = Math.round(S.best), facts = [{ k: 'earned', t: 'Coins earned', v: this.earned }];
    if (this.has('streak')) facts.unshift({ k: 'streak', t: 'Best streak', v: best });
    if (win && !this.endless) facts.push({ k: 'time', t: 'Time', v: Math.round(this.t), s: time(this.t), low: 1 });
    // Extra for a great run only: a long streak, every chest runner caught, all three stars. An ordinary win gets nothing or next to it.
    const all = ok && quick, caught = S.chests > 0 && S.chests >= this.runnerIn.length;
    const bonus = win ? Math.min(25, Math.round(Math.max(0, best - 14) * .6) + (caught ? 5 : 0) + (all ? 7 : 0)) : 0;
    const crew = win && S.taken > 1 ? (all ? 1 : 0) + (all && best >= 24 ? 1 : 0) : 0; // the archers from both their towers, if you made it look worth joining
    return { win, facts, bonus, crew, stars: win ? 1 + (ok ? 1 : 0) + (quick ? 1 : 0) : 0, crit: [['Hold the hearth and take their camp', win], ['Hearth never below 75%', ok], ['Done within ' + time(par) + ' (' + time(this.t) + ')', quick]], pops: this.pops, coins: Math.round(this.earned * (this.twist === 'ruins' ? .75 : 1)), wave: this.wave, why: this.why, low: this.low };
  }
}
const time = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
// Does something standing at c, as tall as the peddler's cart, cover this spot on the screen? The camera looks down from the south.
const hides = (c, x, y) => x - c.x > -1.5 && x - c.x < 2.4 && y - c.y > -1 && y - c.y < 3;
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}
function spline(p) {
  const o = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      o.push({ x: f('x'), y: f('y') });
    }
  }
  o.push(p[p.length - 1]);
  return o;
}
