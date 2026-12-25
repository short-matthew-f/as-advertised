// The drop, seen: pegs that light up as they ring, cups on a belt, a pot you hold with your thumb, and time that slows for the last coins.
import { T, Kit, C, Crowd, S, sfx, look, callout, voice } from './base.js';
import { X0, X1, PEG, BUMPER, RAIL, RIM, CUP, COIN, LOW } from '../sim/vault_drop.js';
import { COL } from '../core/fx.js';
import { clamp } from '../core/rng.js';
import { chestMesh } from './vault_parts.js';
const CHEST = -11.6; // the chest stands this far under the belt
const FACE = [0x565a66, 0xb98350, 0x2f8f8a, 0x2f8f8a, 0x25b5aa, 0xffb92e], WORD = [0xb9bcc6, 0xffffff, 0xe8fffb, 0xe8fffb, 0xffffff, 0xfff3c0];

// The recorded pegs are F, G, A and C, so a tune on the scale of the music needs the right one each time, not any one of them.
// step 0 is the F an octave below the recording; every fifth step is an octave up.
const PEGS = [['peg_1', 1], ['peg_2', 1], ['peg_3', 1], ['peg_4', 1], ['peg_4', 2 ** (2 / 12)]];
const ring = (step, vol) => { const [n, r] = PEGS[step % 5]; sfx(n, { rate: r * 2 ** (Math.floor(step / 5) - 1), vary: 0, vol, gap: .02 }); };
const RUN = [0, 2, 1, 3]; // small steps up and down on the way up

export class DropView {
  constructor(v, d) {
    this.v = v; this.d = d; const sc = v.scene, G = this.G = new T.Group(), k = new Kit(), top = RAIL + 1.1, cx = 10;
    // back board, posts that hide the ends of the belt, rail, belt
    k.box(X1 - X0 + 3.4, top + 3.6, .5, 0x5a3350, { x: cx, y: top / 2 - 1, z: -1.3, r: .3 }); k.box(X1 - X0 + .4, top + .2, .2, 0x33233f, { x: cx, y: top / 2, z: -1, r: .1 });
    for (const x of [X0 - 1.75, X1 + 1.75]) { k.box(3.1, RIM + 2.6, 3.4, 0x7a4a68, { x, y: 1.1, z: .5, r: .35 }); k.box(.5, top - 2, 1.8, C.brass, { x: x > cx ? X1 + .32 : X0 - .32, y: top / 2 + 2, z: -.2, r: .15 }); k.ball(.6, C.brass, { x: x > cx ? X1 + .32 : X0 - .32, y: top + 1.4, seg: 14, rows: 10 }); }
    k.cyl(.2, .2, X1 - X0 + 1.4, C.brass, { x: cx, y: RAIL + 1, z: -.4, rz: Math.PI / 2, seg: 10 }); k.box(X1 - X0 + 3, .7, 2.6, 0x2b1f35, { x: cx, y: -.35, z: .1, r: .2 });
    G.add(k.mesh());
    this.cups = d.cups.map(q => { const c = new Kit(), w = CUP; c.box(.2, RIM, 1.7, C.brass, { x: 0, y: RIM / 2, r: .08 }); c.box(w - .26, 1.5, .24, FACE[q.v], { x: w / 2, y: .85, z: .78, r: .1 }); const m = c.mesh(undefined, { cast: false }); G.add(m); return { m, q, hot: 0 }; });
    this.arrows = [0, 1, 2].map(i => { const c = new Kit().cone(.52, .9, C.white, { rz: -d.dir * Math.PI / 2, seg: 3, tint: 1 }).geo(); return c; });
    this.arr = new Crowd(sc, this.arrows[0], 3, { cast: false, mat: { glow: 1.1 } }); for (const g of this.arrows.slice(1)) g.dispose();
    this.pegs = new Crowd(sc, new Kit().ball(PEG, C.white, { seg: 12, rows: 8, tint: 1 }).geo(), 70);
    this.dots = new Crowd(sc, new Kit().ball(.12, C.white, { seg: 6, rows: 5, tint: 1 }).geo(), 16, { cast: false, mat: { glow: 1 } });
    this.sacks = new Crowd(sc, new Kit().ball(.55, 0xb98350, { seg: 12, rows: 9, sy: .95 }).cone(.3, .5, 0xb98350, { y: .62, rx: Math.PI, seg: 10 }).tor(.2, .07, C.brass, { y: .48, rx: Math.PI / 2, seg: 12, tseg: 5 }).geo(), 5);
    const f = new Kit(); f.lathe([[1.5, 1.1], [1.55, .9], [.62, -.1], [.6, -.6]], C.brass, { seg: 22 }); this.spout = f.mesh(undefined, { cast: false }); this.spout.material.side = T.DoubleSide; G.add(this.spout);
    this.chest = chestMesh(); this.chest.position.set(10, CHEST, .4); G.add(this.chest); this.rain = [];
    this.heap = Array.from({ length: 70 }, (_, i) => { const l = Math.floor(i / 26), a = (i % 26) * 2.4 + l; return [Math.cos(a) * (5.2 - l * 1.5) * Math.sqrt(((i % 26) + .5) / 26), 2.8 + l * .42 + (i % 3) * .06, Math.sin(a) * (2 - l * .5), a]; });
    sc.add(G); this.show = 0; this.jolt = 0; this.pour = 0; this.told = 0; this.x5 = 0;
    this.how = !S.seen.vdrop; S.seen.vdrop = 1;
  }
  // Which pour this is, and how far it is to the star.
  pill() {
    const d = this.d, v = this.v, n = Math.min(d.hands.length, d.hand + (d.queue || d.coins.length ? 0 : 1)); v.h.set('b', `Pour ${Math.max(1, n)}/${d.hands.length}`);
    const has = Math.round(this.show); v.h.set('goal', `${has}/${v.s.par}`);
    if (has >= v.s.par && !this.star) { this.star = 1; sfx('star'); v.h.p.goal.e.classList.add('got', 'bump'); v.punch(.3); }
  }
  // Until the first pour: how much there is, where the five is right now, and the first time how to pour.
  open(v, d) {
    if (d.hand || v.ride > 0) return;
    const q = d.cups.find(c => c.v === 5), mid = q.x + q.w / 2, there = mid > X0 + .8 && mid < X1 - .8;
    const line = there ? `${v.s.pot} gold, ${d.hands.length < 4 ? 'three' : 'four'} pours. Aim for the five` : `Wait for the five, it comes from the ${d.dir > 0 ? 'left' : 'right'}`;
    v.say(line + (this.how ? '<br>Slide to aim, let go to pour' : ''));
  }
  // ---------- thumb ----------
  control(input) {
    const d = this.d, v = this.v; if (v.ride > 0) { input.taps.length = 0; this.held = false; return; }
    const at = px => this.under(px);
    if (input.down) { d.aim(at(input.px)); this.held = true; this.go = false; }
    else if (this.held) { this.held = false; d.aim(at(input.px)); this.go = d.ready; } // where the thumb left the glass, not where it was a frame before
    else if (input.taps.length) { d.aim(at(input.taps[0].x)); this.go = d.ready; }
    if (this.go && Math.abs(d.x - d.tx) < .02) { this.go = false; d.pour(); }
  }
  // What stands under the thumb, on the plane of the pot. The camera sways a little and looks to the middle, so it has to be asked.
  under(px) {
    const c = this.v.camera, p = (this.ray ||= new T.Vector3()), o = c.position; c.updateMatrixWorld();
    p.set(px * 2 - 1, .55, .5).unproject(c).sub(o); return o.x + p.x * (1 - o.z) / p.z;
  }
  // ---------- camera and pot ----------
  late() { const d = this.d; return d.hand >= d.hands.length && !d.queue && d.coins.length > 0 && d.coins.length <= 4 && d.coins.every(c => c.y < LOW + 5.5); }
  frame() { // wide enough for the pot with its handles at either end
    const f = { cx: 10, w: X1 - X0 + 4.6, top: RAIL + 7, low: CHEST - 2, my: 5.2 };
    if (this.late()) return { ...f, cx: 10 + clamp((this.d.x - 10) * .18, -1.3, 1.3), my: 4.6, zoom: .94, k: 2.6 }; // closer and towards where it falls, but every cup and the whole chest stay in the picture
    return f;
  }
  potX() { return this.d.x; } potY() { return RAIL + 1.5 + (this.v.ride > 0 ? this.v.oy * .0 : 0); } size() { return .8; }
  tip() { return this.pour > 0 ? Math.sin(this.v.time * 40) * .05 : 0; }
  inPot() { const d = this.d, h = d.hands; let g = 0; for (let i = d.hand; i < h.length; i++) g += h[i].n * h[i].each; if (d.queue) g += d.queue * d.cur.each; return g; }
  // ---------- events ----------
  event(e) {
    const v = this.v, d = this.d, L = v.labels, y = v.oy;
    if (e.e === 'pour') { this.pill(); for (const q of d.cups) q.sunk = q.n; // the heap starts again from the bottom of the cup
      sfx('spill', { vol: .5, rate: 1.2 }); this.pour = .7; v.h.hint(''); if (e.free) callout('One on the house', '', 'prize'); this.x5 = 0; }
    if (e.e === 'peg') {
      // it climbs as the handful goes down: two octaves over about two hundred rings
      if (v.time - (this.rang || 0) > .026) { this.rang = v.time; this.beatN = (this.beatN || 0) + 1; ring(Math.min(9, Math.floor(e.n / 20)) + RUN[this.beatN % 4], .5); }
      if (e.gilt) { sfx('coin', { gap: .05, rate: 1.4, vol: .35 }); v.bits.burst(e.x, e.y + y, .5, C.gold, 4, { v: 3, up: 3, floor: -99, life: .5 }); } }
    if (e.e === 'rim') sfx('hit_wood', { rate: 1.5, vol: .5, gap: .05 });
    if (e.e === 'beat') { this.jolt = 1; sfx('snap', { rate: .55, vol: .4 }); }
    if (e.e === 'cup') {
      const c = this.cups.find(c => c.q === e.q); c.hot = 1; this.jump = 1;
      for (let i = 0; i < (e.pay > 0 ? Math.max(1, e.v) : 0); i++) this.rain.push({ x: e.x + (Math.random() - .5) * 1.4, y: -1.2 - i * .75, vy: -3, vx: (10 - e.x) * .16 + (Math.random() - .5) * 1.5, r: Math.random() * 6 });
      if (e.v) { sfx('cup', { gap: .03, rate: [0, .5, 2 ** (-7 / 12), 2 ** (-5 / 12), 2 ** (-5 / 12), 1][e.v], vary: 0, vol: .45 + e.v * .08 }); } else sfx('hit_wood', { rate: .7, vol: .35, gap: .04 });
      if (e.v === 5) { this.x5++; v.bits.burst(e.x, RIM + y, .8, C.gold, 7, { v: 4, up: 8, floor: -99, glow: .5 }); // up to one drop in eight gets this far (one in four with every blessing), and nobody is told twice
        if (!this.praised && this.x5 >= Math.max(5, Math.ceil(d.n * d.lucky))) { this.praised = 1; callout('Right in the five!', `${this.x5} of ${d.n} in the five`, 'prize'); v.punch(.4); } }
      if (e.pay) L.pop('+' + Math.max(1, Math.round(e.pay)), e.x, RIM + .8 + y, 2, e.v === 5 ? COL.coin : e.v > 2 ? COL.prize : COL.white, e.v === 5 ? 1.2 : .8, { life: .8, up: 2.4, jit: 1 });
    }
    if (e.e === 'done') {
      const x = e.total / Math.max(1, v.s.pot); look.flash = .35; v.punch(.7); v.shake.add(.25); sfx(x >= d.jackpot ? 'jackpot' : 'number_big');
      v.bits.burst(10, RAIL + y, 2, C.gold, 80, { v: 12, up: 12, floor: -99, s: 1.5, life: 1.4 });
      callout(x >= d.jackpot ? 'Jackpot!' : `${e.total} gold`, x >= d.jackpot ? `${e.total} gold, x${x.toFixed(1)} the pot` : `x${x.toFixed(1)} what you carried in`, x >= d.jackpot ? 'huge' : ''); if (x >= d.jackpot && Math.random() < .5) voice('ann_33');
    }
  }
  // ---------- drawing ----------
  draw(dt, k) {
    const v = this.v, d = this.d, y = v.oy, L = v.labels, t = v.time; this.G.position.y = y; this.jolt = Math.max(0, this.jolt - dt * 5); this.pour = Math.max(0, this.pour - k);
    if (this.late()) v.slow = Math.max(v.slow, .05);
    this.pegs.begin(); for (const p of d.pegs) { const h = Math.max(0, 1 - (d.t - p.hit) * 4); this.pegs.put(p.x, p.y + y, 0, 0, (p.wall ? BUMPER / PEG : p.gilt ? 1.25 : 1) + h * .22, p.gilt ? 0xffc23d : 0xc98f4a, h * (p.gilt ? .9 : .7)); } this.pegs.end();
    for (const c of this.cups) { const q = c.q; c.hot = Math.max(0, c.hot - dt * 3); c.m.position.set(q.x, c.hot * .12, 0); c.m.scale.x = q.w / CUP; const cx = q.x + q.w / 2, a = clamp((Math.min(cx - X0, X1 - cx) + .2) / 1.3, 0, 1); if (a > 0) L.text('×' + q.v, cx, .95 + y + c.hot * .3, 1.2, (q.v === 5 ? 1.75 : 1.25) + c.hot * .45, WORD[q.v], a); }
    if (d.moves) { // three arrows fill up towards the next step of the belt
      this.arr.begin(); const u = 1 - d.toBeat / d.beat; for (let i = 0; i < 3; i++) { const on = u > (i + 1) / 4 || d.moving, j = d.dir > 0 ? i : 2 - i; this.arr.put(10 + (j - 1) * 1.5, -1.75 + y, 1, 0, 1 + (on ? .15 : 0) + (d.moving ? this.jolt * .4 : 0), on ? 0xffc23d : 0x574a63, d.moving ? .3 : 0); } this.arr.end();
      if (!S.seen.varrow) { if (d.hand > 1) S.seen.varrow = 1; else if (v.ride <= 0 && d.ready) L.text('Arrows full: cups move', 10, -3.1 + y, 2, 1.05, COL.white); }
    }
    const C1 = v.coin; for (const c of d.coins) C1.put(c.x, c.y + y, c.z, c.id + t * 6, 1.8, 0xffffff, 0, 1, 1.45);
    for (const c of d.landed) { // seen for a moment, then they sink through into the chest: a heap that stays in a cup would only raise questions
      const q = c.q, x = q.x + .5 + c.k * (q.w - 1), sink = Math.max(0, d.t - c.t - 1.1) * 5; if (x < X0 + .3 || x > X1 - .3 || sink > 3) continue;
      C1.put(x, .3 + Math.min(1.9, Math.max(0, c.n - 1 - (q.sunk || 0)) * .085) - sink + y, c.z, c.n, 1.8, 0xffffff, Math.max(0, .5 - (d.t - c.t)), 1, .3 + (c.n % 4) * .3); }
    // a x5 pours five coins into the chest, a x1 pours one
    let j = 0; for (const c of this.rain) { c.vy -= 34 * k; c.x += c.vx * k; c.y += c.vy * k; c.r += k * 8; if (c.y < CHEST + 3) { sfx('coin', { gap: .045, vol: .16, rate: 1.1 }); this.jump = Math.max(this.jump, .6); continue; } C1.put(c.x, c.y + y, 1 + Math.sin(c.r) * .5, c.r, 2, 0xffffff, 0, 1, c.r * .8); this.rain[j++] = c; } this.rain.length = j;
    const full = Math.min(70, Math.round(70 * (1 - Math.exp(-this.show / 260)))); for (let i = 0; i < full; i++) { const [hx, hy, hz, a] = this.heap[i]; C1.put(10 + hx, CHEST + hy + y, .4 + hz, a, 2.6, 0xffffff, 0, 1, .4 + (i % 5) * .2, a); }
    // where it would fall: a line of dots from the spout to the first pegs
    this.dots.begin(); if (d.ready && v.ride <= 0) for (let i = 0; i < 7; i++) { const f = (i + (t * 1.6) % 1) / 7; this.dots.put(d.x, RAIL - .6 - f * 6.2 + y, .6, 0, 1.15 - f * .55, 0xfff1c4, .3); } this.dots.end();
    this.spout.position.set(d.x, RAIL + .55, 1); this.spout.scale.setScalar(.82);
    // sacks still to come
    const left = d.hands.length - d.hand; this.sacks.begin(); for (let i = 0; i < left; i++) this.sacks.put(X0 + 1 + i * 1.5, RAIL + 5.7 + y + Math.sin(t * 2 + i) * .06, 1, 0, 1, 0xffffff); this.sacks.end();
    // the number everything is about
    this.pill(); this.open(v, d); const goal = d.total; this.show = Math.abs(goal - this.show) < .6 ? goal : this.show + (goal - this.show) * Math.min(1, dt * 14); this.jump = Math.max(0, (this.jump || 0) - dt * 6);
    if (v.ride <= .3) { L.text(Math.round(this.show), 10, CHEST + 2 + y, 4.6, 3 + this.jump * .35, COL.coin); if (d.hand < d.hands.length) { L.text(Math.max(1, Math.round(d.n * d.hands[d.hand].each)), d.x, RAIL + 2.7 + y, 4, 1.35, COL.white); } }
  }
}
