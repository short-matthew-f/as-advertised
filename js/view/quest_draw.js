// The Quest: every frame. Everybody and everything put in its place, and the numbers over their heads.
import { damp, look, sfx, S } from './base.js';
import { clear, done, him, hunting, running, left, bossNow, value, paid, wanted, shut, toShut, has, useful, HAVE, MATE, SHORT, REWARD } from '../sim/quest.js';
import { COL } from '../core/fx.js';
import { clamp, lerp, full, angDiff } from '../core/rng.js';
import { PRIZE, THEIRS, COAT, COAT2, SHADE } from './quest_models.js';
import { OK, GOLD, PINK, CYAN, GREY, NEAR, num, fit } from './quest_base.js';
const PI = Math.PI, FOOD = Object.keys(PRIZE), HUSK = 0x8a3463, ICE = 0xe0f0ff;
const COATS = [COAT, COAT2];

export const DRAW = {
  draw(dt) {
    const L = this.words, t = this.time, M = this.M, s = this.now;
    this.labels.begin();
    L.begin(dt);
    for (const c of this.crowds) c.begin();
    const near1 = (a, b) => Math.abs(a - b) < .6 ? b : damp(a, b, 11, dt);
    this.shownN = near1(this.shownN, this.num);
    this.shownB = near1(this.shownB, this.numB);
    for (const E of this.men) E.shown = near1(E.shown, E.num);
    for (const o of [this.H, this.B, ...this.men]) o.puff = damp(o.puff, 0, 4, dt);
    this.camera1(dt);
    this.mood(dt);
    this.people(L, t, dt);
    this.others(L, t);
    this.spots(L, t);
    this.rules(L, t, dt);
    this.stall(L);
    this.steps(L, t);
    if (this.tip) { this.tip.t -= dt; if (this.tip.t <= 0 || this.script) this.tip = null; }
    this.badges();
    L.end(this.points.row, this.cam.d / NEAR);
    for (const c of this.crowds) c.end();
    this.h.set('n', full(Math.round(this.shownN)));
    this.h.set('l', String(Math.max(0, this.g.lives)));
  },
  // Who matters and is off the edge: the boss, whoever follows you, whoever stands in the way, and a prize you could have now.
  badges() {
    const M = this.M, s = this.now, P = this.points;
    P.begin();
    if (!this.ending && !this.shotAt && !this.held) {
      const G = this.at[M.gate], n = this.shownN;
      P.put('boss', 'boss', this.B.x, G.y + 2.2, this.B.z, num(this.shownB), bossNow(M, s) >= s.n ? 'bad' : 'good');
      if (this.met) for (const E of this.men) if (!E.gone) P.put('him' + E.w, 'him', E.x, E.y + 1, E.z, num(E.shown), him(s, E.w).runs ? 'good' : 'bad');
      const i = M.foes.find(i => M.spots[i].across && !done(s, i) && !paid(M, s, i));
      if (i !== undefined) P.put('block', 'block', this.at[i].x, this.at[i].y + 1, this.at[i].z, num(value(M, s, i)), value(M, s, i) >= n ? 'bad' : 'good');
      if (!this.script) {
        const j = this.see.findIndex((q, j) => q.kind === 'go' && !q.dead && j !== M.gate && this.manOn(s, j) < 0 && ['sword', 'food', 'door', 'camp'].includes(M.spots[j].k)), q = M.spots[j], w = q && (q.prize || q);
        if (q) P.put('prize', 'prize', this.at[j].x, this.at[j].y + 1, this.at[j].z, w.k === 'sword' ? '×' + this.by(w) : w.k === 'food' ? '+' + num(this.meal(w.n)) : w.k === 'mate' ? MATE[w.who][0] : 'Camp', 'mine');
      }
    }
    P.end();
  },
  // Colder and tighter while he is close, golden for a while once it has turned.
  mood(dt) {
    const s = this.now, H = this.H, hunt = hunting(s) && this.met;
    let close = 0;
    if (hunt) for (const E of this.men) { const q = him(s, E.w); if (q.on && !q.runs) close = Math.max(close, clamp(1.25 - Math.hypot(E.x - H.x, E.z - H.z) / 13, .15, 1)); }
    this.scare = damp(this.scare, close, 2.4, dt);
    this.joy = running(s) && !hunt || this.chasing ? damp(this.joy, .55, 1.5, dt) : damp(this.joy, 0, .8, dt);
    look.vig = .28 + .5 * this.scare;
    look.sat = 1.08 - .2 * this.scare + .02 * this.joy;
    look.tint.setRGB(1 + .07 * this.joy - .05 * this.scare, 1 + .02 * this.joy - .08 * this.scare, 1 - .06 * this.joy + .03 * this.scare);
    if (hunt && !this.script) { const b = .85 - .4 * this.scare; if ((this.pulse = (this.pulse || 0) + dt) > b) { this.pulse = 0; sfx('heartbeat', { vol: .15 + .4 * this.scare }); } }
  },
  by(q) { return q.n + (has(this.now, 'two') ? 1 : 0); }, // what a sword does for you, now that you may carry the big one
  meal(n) { return has(this.now, 'baker') ? Math.ceil(n * 1.5) : n; }, // what a pie does for you, with the baker along
  has(i) { // still standing there, in the picture
    if (i === this.gone || this.gone2?.has(i)) return false;
    return !clear(this.M, this.now, i) || this.keep !== -1 && this.keep.includes(i);
  },
  spots(L, t) {
    const M = this.M, s = this.now, idle = !this.script && !this.ended && !this.ending, n = this.shownN, H = this.H, name = wanted(M, s), then = M.posters ? wanted(M, s, 1) : -1;
    M.spots.forEach((q, i) => {
      const p = this.at[i], here = this.has(i), F = this.face[i], see = this.see[i], mine = !here && q.k !== 'empty' && i !== this.gone, ask = idle && see.kind === 'ask', go = idle && see.kind === 'go' || ask, risk = idle && see.kind === 'risk' && !see.quiet, lit = go || risk;
      const far = Math.hypot(p.x - H.x, p.z - H.z), fade = this.held ? 1 : clamp(1.35 - far / 24, .5, 1), side = this.side(p);
      this.pad.put(p.x, p.y, p.z, 0, q.k === 'gate' ? 1.25 : .98, mine ? 0xf2bd4e : 0xe2cfa4);
      if (mine && q.k !== 'hat' && i !== s.at && q.k !== 'door' && q.k !== 'camp') this.flags.put(p.x + .62, p.y + .05, p.z - .35, Math.sin(t * 2 + i) * .15, 1.05, 0xffffff);
      const dead = idle && !!see.dead, wait = idle && !dead && go && !see.known, near1 = idle && see.kind === 'road' && dead;
      if (dead && (go || near1)) this.snap.put(p.x, p.y + .13, p.z, i, near1 ? .95 : 1.16, GREY);
      else if (lit) { const z = 1.12 + Math.sin(t * 5 + i) * .05; this.hoop.put(p.x, p.y + .13, p.z, 0, wait ? z * .86 : z, risk ? THEIRS : wait ? 0xfff1d6 : ask ? CYAN : GOLD); if (risk || this.press?.i === i) this.hoop.put(p.x, p.y + .13, p.z, 0, z * .74, risk ? THEIRS : 0xffffff); }
      else if (idle && see.kind === 'road' && see.p) this.hoop.put(p.x, p.y + .13, p.z, 0, .8, 0xfff1d6); // a safe step to the side, while somebody hunts you
      if (this.tip?.i === i) { this.hoop.put(p.x, p.y + .15, p.z, 0, 1.45 + Math.sin(t * 9) * .1, OK); L.text(this.tip.out ? 'Fall here' : 'This one', p.x, p.y + (here && q.k === 'foe' ? 1.18 * this.tall(i) + 2.1 : 3.3) + Math.sin(t * 6) * .1, p.z, .62, OK, 1, 5) /* above his number */; }
      if (risk) L.text('!', p.x + 1.15, p.y + .5, p.z + .5, 1.05, THEIRS, 1, 2.2);
      // What a tap here does to him, under the ring.
      const tag = dead ? { t: 'dead end', c: GREY } : see.out ? { t: 'fall here', c: GOLD } : see.only ? { t: 'then only a fall', c: PINK } : see.star ? { t: 'star', c: GOLD } : this.press?.i === i && see.full || see.tag;
      if (see.star && !go && idle) this.hoop.put(p.x, p.y + .13, p.z, 0, .95, GOLD); // an empty disc can be the way to it, too
      if ((go || see.kind === 'late' && idle || (see.star || see.out) && idle) && tag && (!tag.he || S.seen[tag.good ? 'q_tagok' : 'q_tag'] || window.__bot) && !this.held && (!this.press || this.press.i === i)) L.text(tag.t, p.x, p.y + .1, p.z + 1.75, .56, tag.c, 1, see.kind === 'late' ? 1.3 : 1.8);
      if (!here) return;
      const text = (str, y, size, c, dx = 0) => i === this.target || this.ending || this.titled || L.text(str, p.x + dx, p.y + y, p.z + .25, size * fit(str) * (lit ? 1 : .86), c, fade, lit ? 2 : 1);
      if (q.k === 'foe') {
        const v = value(M, s, i), can = n > v, aside = paid(M, s, i) ? (p.x > 0 ? 1 : -1) : 0, z = this.tall(i), shy = can && idle ? Math.sin(t * 34 + i * 9) * .02 : 0, up = can ? 0 : Math.abs(Math.sin(t * 2.2 + i)) * .06;
        this.foes[F.look].put(p.x + shy + aside * 1.25, p.y + .08 + up, p.z - Math.abs(aside) * .3, aside ? -aside * .9 : F.yaw, z * (F.look === 'brute' ? .92 : 1), q.across ? 0x7c2750 : HUSK, 0, 1 + up);
        text(Math.round(n) === v ? '=' + num(v) : num(v), 1.18 * z + .42, .98, can ? OK : PINK, aside * 1.25);
        if (i === name || i === then) {
          this.poster.put(p.x - .95, p.y + (i === name ? .55 : .2), p.z + .2, .25, i === name ? 1 : .62, 0xffffff);
          if (i === name) text('×' + REWARD, 1.18 * z + 1.5, .92, GOLD); else text('next', .1, .5, CYAN, -.95);
        }
      } else if (q.k === 'food') {
        this.things[F.food].put(p.x, p.y + .1 + Math.sin(t * 2.4 + i) * .05, p.z, .4, 1.25, 0xffffff);
        text('+' + num(this.meal(q.n)), 1.45, .92, CYAN);
      } else if (q.k === 'sword') {
        this.things.sword.put(p.x, p.y + .08, p.z, .35 + Math.sin(t * .9) * .2, 1.25, 0xffffff);
        text('×' + this.by(q), 2.75, 1.08, CYAN);
      } else if (q.k === 'key') {
        this.things.key.put(p.x, p.y + .12 + Math.sin(t * 2.2) * .08, p.z, t * 1.4, 1.2, 0xffffff);
        text('Key', 1.95, .66, COL.coin);
      } else if (q.k === 'chest') {
        this.things.chest.put(p.x, p.y + .1, p.z, .35, 1.15, 0xffffff);
        text(q.n === 1 ? '1 coin' : q.n + ' coins', 1.5, .62, COL.coin);
      } else if (q.k === 'camp') text('Camp', .5, .66, COL.coin);
      else if (q.k === 'door') {
        const pr = q.prize, X = p.x + side;
        if (this.opened !== i) this.bars.put(X, p.y, p.z - 1.45, 0, 1.05, 0xffffff);
        if (pr.k === 'mate') this.mate.c.put(X, p.y + .4, p.z - 1.35, Math.sin(t * 1.3) * .5, .95, 0xffffff);
        else this.things[pr.k === 'food' ? FOOD[i % FOOD.length] : 'sword'].put(X, p.y + .42, p.z - 1.35, pr.k === 'food' ? .4 : t * .9, pr.k === 'food' ? 1.15 : .72, 0xffffff);
        const str = pr.k === 'mate' ? MATE[pr.who][0] : pr.k === 'food' ? '+' + num(this.meal(pr.n)) : '×' + this.by(pr);
        if (pr.k === 'mate' && !this.ending && far < 11) { const use = useful(M, s, pr.who); L.text(use ? SHORT[pr.who] : 'no use now', X, p.y + 1.5, p.z - .2, .5, use ? COL.white : GREY, fade, 1.9); }
        if (!this.ending) L.text(str, X, p.y + 2.5, p.z - .6, (pr.k === 'mate' ? .72 : 1.02 * fit(str)) * (lit ? 1.08 : .9), CYAN, fade, 2);
      }
    });
    for (const o of this.poles) { o.up = damp(o.up, o.open ? 0 : 1, 7, this.dt); if (o.up > .02) { const y = this.land.y(o.z); this.bar.put(o.x, y - (1 - o.up) * 1.1, o.z, o.r, .92, 0xffffff); } }
  },
  // The stall with the hats. What it gives, and what comes of it, is said before you step up to it.
  stall(L) {
    const M = this.M, p = this.at[M.hat];
    if (!p || this.ending) return;
    if (!done(this.now, M.hat) && Math.abs(p.z - this.H.z) < 14 && Math.hypot(p.x - this.H.x, p.z - this.H.z) > 1.4 && !this.titled) {
      L.text(`Hat +${num(M.spots[M.hat].n)}`, p.x, p.y + 1.5, p.z + .3, .72, CYAN, 1, 2);
      if (!this.held && Math.abs(p.z - this.H.z) < 9) L.text('wakes the Retargeter', p.x, p.y + .5, p.z + .6, .5, PINK, 1, 1.5);
    }
  },
  // The rule of the place, on the ground: which road shuts next, and which are shut.
  rules(L, t, dt) {
    const M = this.M, s = this.now;
    if (!M.snow || this.ending) return;
    const n = shut(M, s);
    this.heaps.forEach((o, i) => {
      const off = i < n, x = lerp(o.a.x, o.b.x, .5), z = lerp(o.a.z, o.b.z, .5), y = this.land.y(z);
      if (off && !o.was && this.time > 2) { sfx('boom_small', { vol: .5, rate: .7 }); this.bits.burst(x, y + .6, z, ICE, 26, { v: 4, up: 5 }); this.words.pop('Shut', x, y + 1.6, z, CYAN, .8, { life: 1.4, jit: 0 }); }
      o.was = off;
      o.up = damp(o.up, off ? 1 : i === n ? .34 : 0, 6, dt);
      if (o.up < .02) return;
      for (let k = -1; k <= 1; k++) this.heap.put(lerp(o.a.x, o.b.x, .5 + k * .17), this.land.y(lerp(o.a.z, o.b.z, .5 + k * .17)) - .1, lerp(o.a.z, o.b.z, .5 + k * .17), i + k, .95 * o.up, ICE);
      if (i !== n) return;
      this.warn.put(x + .95, y, z + .1, 0, .95 + Math.sin(t * 5) * .04, 0xffffff);
      if (!this.held) L.text(`in ${toShut(s)}`, x + .95, y + 1.95, z + .1, .56, PINK, 1, .5); // it gives way to everything else that is written there
    });
  },
  /* Where he goes next. Only ever a promise: footprints without a thumb down mean he goes there whatever you do;
     with a thumb on a place they show his whole way while you go there, and what he eats. */
  steps(L, t) {
    const s = this.now, idle = !this.script && !this.ended && !this.ending, trail = (a, b, runs, j0, mine) => {
      const r = Math.atan2(b.x - a.x, b.z - a.z);
      for (let j = 0; j < 4; j++) { const u = .26 + j * .17, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u), w = .5 + .5 * Math.sin(t * 6 - (j0 * 4 + j) * 1.1); this.prints.put(x, this.land.y(z) + .1, z, r, 1.05 + w * .25, mine ? GOLD : runs ? OK : THEIRS); }
    };
    if (!idle) return;
    const P = this.ahead;
    if (P) for (let k = 1; k < P.path.length; k++) trail(this.at[P.path[k - 1].at], this.at[P.path[k].at], 0, k, 1);
    for (const E of this.men) {
      const q = him(s, E.w), w = E.w;
      if (!q.on) continue;
      if (!P) { if (this.next[w] >= 0) trail(this.at[q.h], this.at[this.next[w]], q.runs, 0); continue; }
      for (let k = 1; k < P.path.length; k++) {
        const a = him(P.path[k - 1], w), b = him(P.path[k], w), x = P.path[k];
        if (a.on && b.on && a.h !== b.h) trail(this.at[a.h], this.at[b.h], b.runs, k);
        for (const e of [x.ate, x.ate2]) if (e >= 0) this.hoop.put(this.at[e].x, this.at[e].y + .14, this.at[e].z, 0, 1.2 + Math.sin(t * 9) * .08, THEIRS);
      }
    }
  },
  people(L, t, dt) {
    const H = this.H, B = this.B, s = this.now, idle = !this.script, G = this.at[this.M.gate], M = this.M;
    H.nope = Math.max(0, (H.nope || 0) - dt);
    const hs = this.size(this.shownN) * 1.08 * (1 + H.puff * .2), bob = idle ? Math.abs(Math.sin(t * 2.4)) * .05 : 0;
    if (idle) this.turnTo(dt);
    this.hero.put(H.x, H.y + .08 + bob, H.z, H.r + (H.nope ? Math.sin(H.nope * 38) * .45 : 0), hs, 0xffc23d, 0, H.sq, H.lean, H.roll);
    const hat = M.hat >= 0 && done(s, M.hat);
    if (hat) this.cap.put(H.x, H.y + .08 + bob, H.z, H.r + (H.nope ? Math.sin(H.nope * 38) * .45 : 0), hs, 0xffffff, 0, H.sq, H.lean, H.roll);
    if (this.rowing) this.boat.put(H.x, -1.02, H.z, H.r, 1, 0xffffff);
    const top = H.y + (hat ? 1.72 : 1.25) * hs + .58, P = !this.script && this.ahead, sum = this.sum || (P && P.got > 0 ? { a: s.n, d: P.got, by: ['sword', 'door'].includes(P.k) && P.got % s.n === 0 ? P.got / s.n + 1 : 0 } : null);
    if (this.ending && !this.tumbling) L.text(num(this.shownN), H.x, H.y + .1, Math.min(H.z, G.z + 2.1) + 2.55, (1.1 + H.puff * .2) * fit(num(this.shownN)), COL.me, 1, 9);
    else if (sum && !this.chasing) L.text(sum.by ? `${num(sum.a)} × ${sum.by}` : `${num(sum.a)} + ${num(sum.d)}`, H.x, top, H.z + .3, .98 * fit(num(sum.a)), COL.me, 1, 9);
    else L.text(num(this.shownN), H.x, top, H.z + .3, (1.16 + H.puff * .22) * fit(num(this.shownN)), COL.me, 1, 9);
    if (this.closing) for (const k of [0, .12]) this.hoop.put(H.x, H.y + .16, H.z, 0, 1.25 + (this.closing + k) * 3.2, k ? GOLD : 0xffffff);
    if (this.closing) this.hoop.put(H.x, H.y + .15, H.z, 0, 1.25, GOLD);
    for (let k = 0; k < s.keys && !this.ending; k++) this.things.key.put(H.x - .5 * hs - k * .4, H.y + .75 * hs, H.z - .1, t * 2 + k, .5, 0xffffff);
    if (this.mate && has(s, this.mate.who)) this.along(this.mate, dt, t);
    for (const k in this.gear) if (s.g & HAVE[k]) {
      const back = k === 'spoon' || k === 'two', a = H.r + (back ? PI - .5 : k === 'shield' ? .9 : -1.3), d = (back ? .3 : .42) * hs;
      this.gear[k].put(H.x + Math.sin(a) * d, H.y + (back ? .3 : .2) * hs, H.z + Math.cos(a) * d, H.r, (k === 'bait' ? .5 : .62) * hs, 0xffffff, 0, 1, 0, back ? .5 : 0);
    }
    if (!B.gone) {
      const z = 3.1 * (1 + B.puff * .1), y = G.y + B.y + (idle ? Math.abs(Math.sin(t * 1.6)) * .06 : 0), more = left(M, s);
      this.boss.put(B.x, y, B.z, B.r + (B.roll || this.closing ? 0 : Math.sin(t * .8) * .12), z, 0xffffff, 0, B.sq, B.lean, B.roll);
      if (!B.roll && this.shownB > 0) {
        const close = this.at[s.at].z < G.z + 8 || this.held;
        L.text(num(this.shownB), B.x, y + 1.32 * z + .7, B.z, 1.5 * fit(num(this.shownB)), (this.ending ? this.shownB >= this.shownN && !this.won : bossNow(M, s) >= s.n) ? PINK : OK, 1, this.ending ? 8.8 : 6.8); // at the bell nothing that pops up may push it away
        if (more && close && !this.ending && !this.shotAt && !this.held) L.text(`+${num(more)} coming`, B.x, G.y + .1, B.z + 2.1, .66, THEIRS, 1, 6); // at his feet, well below his own number
      }
    }
    B.swing = damp(B.swing, 0, .7, dt);
    this.bell.put(G.x, G.y + 2.86, G.z - .5, 0, 1, 0xffffff, 0, 1, 0, Math.sin(t * 9) * .5 * B.swing);
    for (const o of this.late || []) {
      if (o.out) continue;
      const y = this.land.y(o.pz), z = this.size(o.n) * .92;
      if (o.w === undefined) this.foes[this.face[o.i].look].hop(o.px, o.pz, o.in ? 0 : PI, z, HUSK, o.in ? t * .7 + o.k : o.hop, !o.in, 0, y); else this.hunter.put(o.px, y, o.pz, o.in ? 0 : PI, z, COATS[o.w]);
    }
    for (const o of this.come || []) { // the rest, on their way to you with whatever they have
      if (o.in) continue;
      const q = M.spots[o.i], hop = Math.sin(o.w * PI), y = this.land.y(o.z) + hop * 2.2, r = Math.atan2(H.x - o.x0, H.z - o.z0);
      if (q.k === 'foe') this.foes[this.face[o.i].look].put(o.x, y, o.z, r, this.size(q.n) * (1 - .35 * o.w), HUSK, 0, 1 + hop * .12, .3 * hop);
      else this.things[q.k === 'food' ? this.face[o.i].food : q.k].put(o.x, y + .2, o.z, t * 5, 1.1, 0xffffff);
    }
    let j = 0;
    for (const f of this.fly) {
      f.t += dt;
      f.vy -= 24 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.roll -= 12 * dt;
      if (f.y < -1.3) { sfx('splash', { vol: .35, gap: .2 }); this.rings.add(f.x, f.z, 1.3, 0xffffff, .7, -1.2); continue; }
      (this.foes[f.k] || this[f.k]).put(f.x, f.y, f.z, f.r, f.s, f.k === 'bare' ? COATS[f.w || 0] : HUSK, 0, 1, 0, f.roll);
      if (f.t < 2.4) this.fly[j++] = f;
    }
    this.fly.length = j;
  },
  // Him, or both of them: always on a dark disc of their own, so that nobody takes them for you, on the big map either.
  others(L, t) {
    const s = this.now, idle = !this.script;
    for (const E of this.men) {
      if (E.gone) continue;
      const q = him(s, E.w), nap = q.nap && !E.up, run = q.runs && this.met, met = !nap && (s.hs > 0 || E.up), z = this.size(E.shown) * (1 + E.puff * .22), y = E.y + (run && idle ? Math.abs(Math.sin(t * 13 + E.w)) * .09 : 0), tense = this.turning && !this.known;
      const c = tense ? PINK : run || E.shown < this.shownN ? OK : PINK, big1 = this.held ? 1.35 : 1;
      (E.sign ? this.hunter : this.bare).put(E.x + (run && idle ? Math.sin(t * 44) * .025 : 0), y, E.z, E.r, z * (met ? 1 : .92) * (this.held ? 1.12 : 1), COATS[E.w], 0, E.sq, E.lean, E.roll);
      if (met && !E.lean) this.shade.put(E.x, E.y + .07, E.z, 0, 1.12 * big1, SHADE);
      if (this.met && !run && !nap) { this.hoop.put(E.x, E.y + .16, E.z, 0, (1.2 + Math.sin(t * 4) * .06) * big1, THEIRS); this.hoop.put(E.x, E.y + .16, E.z, 0, (.9 + Math.sin(t * 4) * .06) * big1, THEIRS); }
      if (run && idle && ['go', 'ask'].includes(this.see[q.h].kind)) this.hoop.put(E.x, E.y + .16, E.z, 0, 1.25 + Math.sin(t * 8) * .1, GOLD);
      if (this.ending) continue;
      const P = !this.script && this.ahead ? him(this.ahead.after, E.w) : null, str = P?.on && P.m !== q.m ? `${num(q.m)} > ${num(P.m)}` : num(E.shown);
      L.text(str, E.x, y + (met ? 1.62 * z + .55 : 3.6), E.z + .1, (P?.on && P.m !== q.m ? .86 : 1.06) * (1 + E.puff * .15) * fit(num(E.shown)), c, 1, met ? 8 : 2);
      if (nap && this.met && !this.held) L.text('asleep', E.x, E.y + .1, E.z + 1.7, .56, PINK, 1, 1.4);
      if (idle && s.hold > 0 && q.on && !q.runs) L.text(`waits ${s.hold}`, E.x, E.y + .1, E.z + 1.75, .56, OK, 1, 2.5);
    }
    let j = 0;
    for (const q of this.boards) { // the board he dropped lies where it fell
      const floor = this.land.y(q.z) + .1, dt = this.dt;
      q.vy -= 26 * dt;
      q.y += q.vy * dt;
      if (q.y < floor) { q.y = floor; if (q.vy < -4) sfx('hit_wood', { vol: .5 }); q.vy *= -.28; }
      q.rx = Math.min(PI / 2, q.rx + dt * 4.5);
      this.board.put(q.x, q.y, q.z, q.r, 1.7, 0xffffff, 0, 1, q.rx);
      this.boards[j++] = q;
    }
  },
  // Whoever you let out walks a step behind you.
  along(m, dt, t) {
    // At the bell he stands aside, off the ring that is to be watched.
    const H = this.H, G = this.at[this.M.gate], x = this.ending ? G.x - 2.5 : H.x - Math.sin(H.r) * 1.25 + .5, z = this.ending ? G.z + 3.1 : H.z - Math.cos(H.r) * 1.05, d = Math.hypot(x - m.x, z - m.z);
    if (d > .15) m.r += angDiff(m.r, Math.atan2(x - m.x, z - m.z)) * Math.min(1, dt * 8);
    m.x = damp(m.x, x, 5, dt);
    m.z = damp(m.z, z, 5, dt);
    m.c.put(m.x, (this.rowing ? -.9 : this.land.y(m.z) + .08) + Math.abs(Math.sin(t * (d > .5 ? 12 : 2.4))) * (d > .5 ? .22 : .04), m.z, m.r, 1.12, 0xffffff);
  },
  // Standing still, the hero turns to face the camera, or him.
  turnTo(dt) {
    const H = this.H, E = this.E, want = hunting(this.now) && this.met ? Math.atan2(E.x - H.x, E.z - H.z) * .5 : .25;
    H.r += angDiff(H.r, want) * (1 - Math.exp(-5 * dt));
  },
};
