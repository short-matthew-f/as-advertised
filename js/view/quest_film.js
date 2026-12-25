// The Quest: what you see happen. Everything here is a generator that yields [seconds, u => ...] and only plays what the rules have already decided.
import { C, S, sfx, big, look, callout, bossCard, theme, drive } from './base.js';
import { clear, him, hunting, running, value, MATE, wanted, napping, pays } from '../sim/quest.js';
import { COL } from '../core/fx.js';
import { clamp, lerp, ease, full, angDiff } from '../core/rng.js';
import { root } from '../ui/ui.js';
import { music } from '../core/audio.js';
import { TWISTS } from '../data/world.js';
import { THEIRS, MINE } from './quest_models.js';
import { OK, PINK, CYAN, NEAR, TWO, HIM, num, fit, say } from './quest_base.js';
const PI = Math.PI;
const NAMES = [['The Retargeter', 'He takes a step for every step of yours.'], ['The Lookalike', 'Same coat. Same questions.']];

export const FILM = {
  play(dt) {
    while (this.script && dt > 0) {
      if (!this.beat) {
        const n = this.script.next();
        if (n.done) { this.script = null; this.after(); return; }
        this.beat = { d: n.value[0], f: n.value[1], t: 0 };
      }
      const b = this.beat, use = Math.min(dt, b.d - b.t);
      b.t += use;
      dt -= use;
      if (b.f) b.f(b.d ? b.t / b.d : 1);
      if (b.t >= b.d - 1e-6) this.beat = null;
    }
  },
  // The whole promise first: him at the top and his bell, then all the way down to you.
  *intro() {
    const top = this.at[this.M.gate], H = this.H, y0 = top.y, rule = TWISTS.quest?.[this.M.twist], known = S.seen['q_rule_' + this.M.twist];
    this.cam = { x: top.x, y: y0 + 1.6, z: top.z + .4, d: 27 };
    this.aim(top.x, y0 + 1.6, top.z + .4, 27);
    if (this.demo) { this.shotAt = null; return; }
    this.skip = false;
    big(HIM[this.no], `Get bigger than ${full(this.M.boss)}, then ring his bell`);
    sfx('boss_roar', { vol: .6 });
    this.B.swing = .6;
    this.titled = true; // the words stand where the people on the road below him have their numbers
    for (let t = 0; t < 1.9 && !this.skip; t += .05) yield [.05, () => { this.B.sq = 1 + Math.sin(this.time * 9) * .03; }];
    root.querySelectorAll('.big').forEach(e => e.remove());
    this.titled = false;
    const n = 40;
    for (let k = 1; k <= n && !this.skip; k++) yield [.048, () => { const u = ease(k / n); this.aim(lerp(top.x, H.x, u) + Math.sin(u * PI * 2) * 1.2, lerp(y0 + 1.6, H.y + .6, u), lerp(top.z + .4, H.z - 2.6, u), 27 + 12 * u); }];
    this.shotAt = null;
    H.puff = .8;
    sfx('number_up');
    if (rule && !window.__bot) { // the rule of the place gets a name, and one line
      if (!known) this.once('rule_' + this.M.twist, `<b>${rule[0]}.</b> ${rule[1]}`);
      else big(rule[0], rule[1]);
      if (this.M.toll) say('ann_39');
    }
    yield [.5];
    if (!S.seen.quest) this.lesson('Tap somebody smaller. Beat them and their number is yours.');
  },
  // One plain step: you and they at the same time.
  *stride(a, b, d) {
    const H = this.H, p = this.at[a.at], q = this.at[b.at], mine = this.path(H, p, q, .34, this.byBoat(a.at, b.at)), his = this.hisPath(a, b);
    sfx(this.byBoat(a.at, b.at) ? 'splash' : 'step_road', { vol: .5, rate: .95 + (b.t % 2) * .12, vary: .04 });
    if (this.byBoat(a.at, b.at)) d = .9;
    yield [d, u => { mine(u); his(u); }];
    this.now = b;
    this.rowing = false;
    this.bits.burst(H.x, H.y + .1, H.z + .2, 0xe8d3a6, 3, { v: 1.4, up: 1.6, s: .5, life: .35 });
    yield* this.bite(a, b);
  },
  byBoat(i, j) { return !!this.M.ferry?.some(([x, y]) => x === i && y === j || x === j && y === i); },
  path(P, p, q, up, boat) {
    const x0 = P.x, z0 = P.z, r0 = P.r, r1 = r0 + angDiff(r0, Math.atan2(q.x - x0, q.z - z0));
    return u => {
      P.x = lerp(x0, q.x, u);
      P.z = lerp(z0, q.z, u);
      P.r = lerp(r0, r1, Math.min(1, u * 3));
      if (boat && P === this.H && u > .3 && u < .8) { P.y = -1.02 + Math.sin(this.time * 6) * .05; P.lean = 0; P.sq = 1; this.rowing = true; return; }
      if (P === this.H) this.rowing = false;
      P.y = this.land.y(P.z) + Math.abs(Math.sin(u * PI)) * up;
      P.lean = .12 * Math.sin(u * PI);
      P.sq = 1 + .1 * Math.sin(u * PI);
    };
  },
  // Where each of them goes meanwhile. A trip is a trip, and a goose is a goose.
  hisPath(a, b) {
    const all = this.men.map((E, w) => {
      const p = him(a, w), q = him(b, w), eaten = p.on && b.swal === 2 - w && !q.on;
      if (!p.on || !q.on && !eaten) return null;
      const to = eaten ? him(b, 1 - w).h : q.h;
      if (to !== p.h) return this.path(E, this.at[p.h], this.at[to], q.runs ? .5 : .16);
      if (b['trip' + TWO[w]]) { const r = E.r; return u => { E.lean = Math.sin(Math.min(1, u * 1.4) * PI) * 1.25; E.y = this.land.y(E.z) + .05; E.r = r + Math.sin(u * 30) * .1; if (u > .3 && E.fell !== b) { E.fell = b; sfx('hit_wood', { vol: .5 }); this.bits.burst(E.x, E.y + .3, E.z, 0xfff4dc, 7, { v: 3, up: 4 }); } }; }
      if (b.peck && !q.runs) return u => { E.sq = 1 - .16 * Math.sin(Math.min(1, u * 2) * PI); if (E.pecked !== b) { E.pecked = b; sfx('goose'); this.words.pop('Honk', E.x, E.y + 3.2, E.z, OK, .7, { life: .9, jit: 0 }); } };
      return null;
    });
    return u => { for (const f of all) if (f) f(u); };
  },
  // They eat what they pass, and you see the number go up. And if they meet, one eats the other.
  *bite(a, b) {
    for (const E of this.men) {
      const k = TWO[E.w], i = b['ate' + k];
      if (i < 0) continue;
      const p = this.at[i], first = !this.fedOnce, m = him(b, E.w).m || b['m' + k], sword = this.M.spots[i].k === 'sword';
      this.fedOnce = true;
      sfx('munch');
      this.bits.burst(p.x, p.y + .7, p.z, THEIRS, 18, { v: 4, up: 5 });
      E.num = m;
      E.puff = 1.3;
      this.words.pop('+' + num(b['bite' + k]), p.x, p.y + 2.2 * this.size(m) * .8, p.z, THEIRS, .95, { life: 1.2, jit: 0 });
      this.shake.add(.12);
      if (first) { this.slow = .35; yield [.32]; }
      if (sword) { callout('He took the sword', `×${this.M.spots[i].n} for him`, 'bad'); sfx('gate_bad'); yield [.4]; }
      else if (wanted(this.M, a) === i) { callout('He got the poster', `+${full(b['bite' + k])} for him`, 'bad'); yield [.3]; }
    }
    if (b.swal) yield* this.swallow(b);
    if (b.fed) {
      const E = this.men[b.fed - 1];
      sfx('munch');
      E.puff = .6;
      callout('He took the bait', 'Three steps of chewing', 'prize');
      yield [.4];
    }
  },
  *swallow(b) {
    const w = b.swal - 1, E = this.men[w], O = this.men[1 - w], q = him(b, w);
    if (E.y > this.land.y(E.z) + .1) E.y = this.land.y(E.z); // up from his chair
    this.aim(E.x, E.y + 1.4, E.z, 27, 9);
    yield [.3];
    this.stop(.12);
    this.shake.add(.6);
    sfx('munch');
    sfx('merge');
    this.bits.burst(O.x, O.y + 1, O.z, THEIRS, 44, { v: 7, up: 8 });
    this.fly.push({ k: 'bare', x: O.x, y: O.y + .6, z: O.z, vx: O.x > 0 ? 8 : -8, vy: 11, vz: 2, r: O.r, roll: 0, s: this.size(O.num) * .9, t: 0, w: 1 - w });
    O.gone = true;
    E.num = q.m;
    E.puff = 2;
    E.sign = !q.runs;
    callout('Two in one coat', `${full(q.m)}, and he pays double`, q.runs ? 'prize' : 'bad');
    yield [.7, u => { E.sq = 1 + Math.sin(u * PI) * .25; }];
    this.shotAt = null;
    if (hunting(b)) theme('hunted');
  },
  *walk(res) {
    const P = res.path, chase = running(P[0]) && P.at(-1).nab, n = P.length - 1, G = this.g, gave = G.gave, given = G.given;
    this.walking = true;
    if (chase) { this.chasing = true; drive(1); if (!window.__bot && !(this.time - this.cheered < 2.4)) say('ann_36'); }
    for (let k = 1; k <= n; k++) {
      const a = P[k - 1], b = P[k];
      if (b.nab) yield* this.nab(a, b, n);
      else if (b.a !== a.a || b.b !== a.b || b.won || b.paid) {
        if (b.won) { yield* this.bellRing(a, b); return; }
        if (b.paid || !clear(this.M, a, b.at)) yield* this.deal(a, b); else yield* this.stride(a, b, hunting(a) ? .3 : .2);
      } else yield* this.stride(a, b, chase ? Math.max(.13, .2 - k * .008) : hunting(a) ? (k > 3 ? .17 : .3) : running(a) ? .22 : Math.max(.1, .17 - n * .006));
    }
    this.chasing = false;
    if (res.caught) yield* this.grabbed(P.at(-1), res.after);
    if (given) { // only one thing here was still of any use, so there is nothing to choose
      sfx('join');
      callout(given.name, given.text, 'prize');
      const n = (gave ? gave.from : G.st).n, more = n - P.at(-1).n; // a packed lunch is eaten on the spot
      if (more > 0) {
        this.num = n;
        this.H.puff = 1.4;
        sfx('munch');
        this.words.pop('+' + num(more), this.H.x, this.H.y + 3.4, this.H.z, COL.good, 1, { life: 1.2, jit: 0 });
      }
      yield [.9];
    }
    if (gave) yield* this.giveUp(gave);
  },
  // He is gone, and nobody wants to be next. Everybody smaller comes running and hands it over, one after another, faster and faster.
  *giveUp(gave) {
    const M = this.M, H = this.H, L = gave.who, n = L.length, gap = Math.min(.17, 1.4 / n), run = .5, len = run + gap * (n - 1), of = k => L.filter(q => M.spots[q.i].k === k), men = of('foe').length, keys = of('key').length, coins = gave.s.coins - gave.from.coins, more = gave.s.n - gave.from.n;
    this.gone2 = new Set(L.map(q => q.i));
    this.come = L.map(({ i, sum, n }, k) => { const p = this.at[i]; return { i, k, n, sum, x0: p.x, z0: p.z, x: p.x, z: p.z, w: 0, in: false }; });
    for (const o of this.poles) if (this.gone2.has(o.i)) o.open = 1;
    this.aim(H.x * .85, H.y + .7, H.z - 2.2, NEAR * 1.12, 6);
    if (root.querySelector('.callout')) yield [.7]; // let the last thing that was shouted be read
    callout(men ? 'The rest give up' : 'He is gone, all yours', [more ? '+' + full(more) : '', keys ? `${keys} key${keys > 1 ? 's' : ''}` : '', coins ? `${coins} coin${coins > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '), 'prize');
    sfx('horn', { vol: .35 });
    yield [.25];
    yield [len, u => {
      for (const o of this.come || []) {
        o.w = clamp((u * len - o.k * gap) / run, 0, 1);
        const a = o.k * 2.4, e = ease(o.w); // from where they stood to a place around you
        o.x = lerp(o.x0, H.x + Math.sin(a) * .7, e);
        o.z = lerp(o.z0, H.z + Math.cos(a) * .5, e);
        if (o.w < 1 || o.in) continue;
        o.in = true;
        const q = M.spots[o.i];
        this.num = o.sum;
        H.puff = Math.min(1.6, H.puff + .35);
        this.bits.burst(H.x, H.y + 1, H.z, q.k === 'foe' ? C.plum : C.gold, 12, { v: 4.5, up: 6 });
        if (o.n) this.words.pop('+' + num(o.n), H.x + (o.k % 2 ? 1.6 : -1.6), H.y + 2.6, H.z, COL.good, .85, { life: .8, jit: 0 });
        sfx(q.k === 'foe' ? 'husk_pop' : q.k === 'food' ? 'munch' : 'coin', { vol: .5 });
        sfx('number_up', { rate: .8 + o.k * .07, vary: 0 });
      }
    }];
    this.num = gave.s.n;
    this.come = null;
    this.now = gave.s;
    this.punch(.4);
    yield [.35];
    this.shotAt = null;
  },
  // Somebody or something stands on the spot: up to it, deal with it, then onto its place, and only then do they move.
  *deal(a, b) {
    const H = this.H, q = this.M.spots[b.at], p = this.at[b.at], x0 = H.x, z0 = H.z, close = q.k === 'foe' ? .62 : .72, half = { x: lerp(x0, p.x, close), z: lerp(z0, p.z, close) };
    const mid = { ...b, hs: a.hs, h: a.h, m: a.m, hs2: a.hs2, h2: a.h2, m2: a.m2, hold: a.hold };
    this.keep = [b.ate, b.ate2]; // still there until he gets to it
    const turns = b.turned > 0 || b.turned2 > 0;
    this.turning = turns; // his number stays pink until he has worked it out
    sfx('step_road', { vol: .5 });
    yield [.17, this.path(H, null, half, .3)];
    H.y = this.land.y(H.z);
    H.sq = 1;
    if (b.paid) yield* this.pay(a, b, q, p);
    else if (q.k === 'foe') yield* this.fight(a, b, q, p);
    else yield* this.use(a, b, q, p);
    this.now = mid;
    if (turns) yield* this.turn(a, b);
    this.turning = false;
    if (b.turned < 0 || b.turned2 < 0) this.sour(b);
    const mine = this.path(H, null, p, .2), his = this.hisPath(a, b), slow = !b.met && (him(b, 0).on && b.h !== a.h || him(b, 1).on && b.h2 !== a.h2);
    yield [slow ? .28 : .13, u => { mine(Math.min(1, u * (slow ? 1.6 : 1))); his(u); }];
    H.y = this.land.y(H.z);
    H.sq = 1;
    H.lean = 0;
    this.keep = -1;
    this.now = b;
    yield* this.bite(a, b);
    if (b.met) yield* this.meet(b);
  },
  *fight(a, b, q, p) {
    const H = this.H, big1 = q.across, x0 = H.x, z0 = H.z, dx = p.x - x0, dz = p.z - z0;
    yield [.08, u => { H.sq = 1 - .18 * u; H.x = x0 - dx * .12 * u; H.z = z0 - dz * .12 * u; }];
    yield [.07, u => { H.sq = 1 + .14 * u; H.lean = .4 * u; H.x = x0 + dx * .45 * u; H.z = z0 + dz * .45 * u; }];
    const w = q.n / Math.max(1, a.n), s = this.tall(q.id), name = wanted(this.M, a) === q.id;
    this.stop(big1 || name ? .11 : .05);
    this.punch(big1 || name ? .5 : .14);
    this.shake.add(big1 ? .55 : .2 + w * .15);
    sfx('sword', { vol: .8 });
    sfx(big1 ? 'boom_small' : 'husk_pop');
    this.bits.burst(p.x, p.y + .8, p.z, C.plum, big1 ? 34 : 16, { v: big1 ? 7 : 4.5, up: big1 ? 7 : 5 });
    this.gone = q.id;
    const l = Math.hypot(dx, dz) || 1, v = big1 ? 8 : 6;
    this.fly.push({ k: this.face[q.id].look, x: p.x, y: p.y + .3, z: p.z, vx: dx / l * v + (dx > 0 ? 2 : -2), vy: 9, vz: dz / l * v * .5, r: 0, roll: 0, s, t: 0 });
    if (big1) { const o = this.poles.find(o => o.i === q.id); if (o && !o.open) { o.open = 1; sfx('drawbridge', { vol: .5 }); if (!(b.turned > 0) && !b.push) callout('Road open', '', 'prize'); } this.rings.add(p.x, p.z, 3.4, MINE, .6, p.y + .12); }
    if (b.push) callout('Pushed past', 'The shield is gone, and so is he', 'prize');
    else if (name) { callout('Wanted, and got', `×3: +${full(b.n - a.n)}`, 'huge'); sfx('jackpot', { vol: .6 }); this.bits.burst(p.x, p.y + 1, p.z, C.gold, 34, { v: 6, up: 8 }); }
    this.gain(b, a, p);
    yield [.1, u => { H.lean = .4 * (1 - u); H.sq = 1; }];
  },
  // The coins go over, the bar goes up, and he steps aside. He will remember you.
  *pay(a, b, q, p) {
    const H = this.H, n = a.coins - b.coins;
    H.lean = 0;
    for (let i = 0; i < Math.min(6, n); i++) this.bits.burst(lerp(H.x, p.x, .5), p.y + 1.2, lerp(H.z, p.z, .5), C.gold, 5, { v: 2.6, up: 5 });
    sfx('coin');
    this.words.pop(`-${n} ${n === 1 ? 'coin' : 'coins'}`, H.x, H.y + 3.2, H.z, COL.coin, .8, { life: 1.2, jit: 0 });
    yield [.25];
    const o = this.poles.find(o => o.i === q.id);
    if (o) o.open = 1;
    sfx('lever');
    say('ann_37');
    yield [.2];
  },
  *use(a, b, q, p) {
    const H = this.H, B = this.bits, prize = q.k === 'door' ? q.prize : q, k = prize.k;
    H.lean = 0;
    if (q.k === 'door') {
      sfx('unlock');
      this.opened = q.id;
      B.burst(p.x + this.side(p), p.y + 1, p.z - .7, C.stone, 16, { v: 4 });
      this.shake.add(.2);
      yield [.28];
    }
    this.gone = q.id;
    if (k === 'key' || k === 'chest') {
      const t = k === 'key' ? 'Key' : `${q.n} ${q.n === 1 ? 'coin' : 'coins'}`;
      sfx(k === 'key' ? 'confirm' : 'coin');
      B.burst(p.x, p.y + .8, p.z, C.gold, 14, { v: 3 });
      this.words.pop(t, H.x, H.y + 2.4 * this.size(a.n) * .8, H.z, COL.coin, .8, { life: 1.1, jit: 0 });
      yield [.08];
      return;
    }
    if (k === 'hat') { sfx('flip'); yield* this.hats(b); this.gain(b, a, p); yield [.35]; return; }
    if (k === 'camp') { sfx('confirm'); this.words.pop('Camp', H.x, H.y + 3, H.z, COL.coin, .8, { life: 1.1, jit: 0 }); yield [.15]; return; }
    if (k === 'mate') {
      const [name, what] = MATE[prize.who];
      sfx(prize.who === 'goose' ? 'goose' : 'join');
      Object.assign(this.mate, { x: p.x + this.side(p), z: p.z - .9 });
      B.burst(p.x + this.side(p), p.y + 1.2, p.z - .8, 0xffffff, 26, { v: 5, up: 6 });
      callout(`${name} comes along`, what, 'prize');
      yield [.5];
      return;
    }
    if (k === 'sword') {
      const by = Math.round(b.n / a.n);
      sfx('evolve');
      look.flash = .25;
      this.punch(.7);
      this.stop(.08);
      this.slow = .3;
      B.burst(p.x, p.y + 1, p.z, C.glass, 36, { v: 6, up: 7, glow: .5 });
      this.rings.add(H.x, H.z, 3.6, CYAN, .7, H.y + .1);
      callout(`×${by}`, `${full(a.n)} becomes ${full(b.n)}`, 'huge');
    } else { sfx('gate_good', { vol: .8 }); sfx('munch', { vol: .4 }); B.burst(p.x, p.y + .6, p.z, 0xffc98a, 14, { v: 3.5 }); }
    this.gain(b, a, p);
    yield [.1];
  },
  // Your number goes up, and so do you.
  gain(b, a, p, said) {
    const d = b.n - a.n, H = this.H;
    if (!d) return;
    this.num = b.n;
    this.sum = null;
    H.puff = clamp(.45 + d / Math.max(1, a.n) * .7, .45, 1.7);
    if (!said) this.words.pop('+' + num(d), p.x, p.y + 1.5, p.z, COL.good, clamp(.85 + d / a.n * .3, .85, 1.35) * fit(d), { life: 1.05, jit: 0, up: 2 });
    sfx(d > a.n * .8 ? 'number_big' : 'number_up', { rate: .85 + Math.min(.7, b.t * .012), vary: 0 });
  },

  // ---------- him ----------
  *hats() {
    const H = this.H, r0 = H.r;
    this.words.pop('Nice hat', H.x, H.y + 3.4, H.z, COL.white, .62, { life: 1.3, jit: 0 });
    this.bits.burst(H.x, H.y + 1.6, H.z, C.teal, 16, { v: 3, up: 5 });
    yield [.55, u => { H.r = r0 + Math.sin(u * PI * 2) * .5; H.sq = 1 + Math.sin(u * PI * 3) * .06; }];
    H.r = r0;
  },
  // He has seen you. Over to his booth, one look, his card, and back. The second one gets the same, when his turn comes.
  *meet(b) {
    const H = this.H;
    music(null);
    yield [.12];
    for (const E of this.men) {
      if (!him(b, E.w).on) continue;
      const p = E.home, again = S.seen['q_met' + E.w];
      sfx('spotted');
      this.aim(p.x, p.y + 1.1, p.z + .4, 25);
      yield [E.w ? .4 : .5];
      E.up = 1;
      E.puff = 1;
      sfx('spotted', { rate: 1.25 });
      const r0 = E.r, r1 = r0 + angDiff(r0, Math.atan2(H.x - E.x, H.z - E.z));
      this.words.pop('!', E.x, E.y + 3.4, E.z, PINK, 1.6, { life: 1.1, jit: 0, up: .5 });
      yield [.22, u => { E.r = lerp(r0, r1, ease(u)); E.sq = 1 + Math.sin(u * PI) * .22; }];
      if (!E.w || hunting(b)) theme('hunted');
      this.met = true;
      if (!window.__bot) { bossCard({ img: 'por_hunter', name: NAMES[E.w][0], line: NAMES[E.w][1], ms: again ? 1300 : 2200 }); if (!E.w) say('ann_35'); S.seen['q_met' + E.w] = 1; }
      this.skip = false;
      for (let t = 0; t < (window.__bot ? .3 : again ? 1.1 : 2) && !this.skip; t += .1) yield [.1];
      root.querySelectorAll('.bossin').forEach(e => e.classList.add('out'));
      E.up = 0;
    }
    this.shotAt = null;
    const m = Math.max(...[0, 1].map(w => him(b, w)).filter(q => q.on).map(q => q.m));
    if (b.woke) this.once('woke', `That woke the other one. He has <b>${num(m)}</b>, you <b>${num(b.n)}</b>${b.n > m ? ': catch him, too.' : `, and he needs ${b.hold + 1} steps to get going. Get past him.`}`);
    else this.once('him', `He has <b>${num(m)}</b>, you <b>${num(b.n)}</b>, and he eats what he passes. Get bigger than him.`);
    yield [.25];
  },
  // The heart of it: you have just become bigger than the man who follows you. You, then him, then both.
  *turn(a, b) {
    const H = this.H, W = this.words, who = this.men.filter(e => b['turned' + TWO[e.w]] > 0), E = who[0], m = him(a, E.w).m, dx = E.x - H.x, dz = E.z - H.z, last = !this.men.some(e => him(a, e.w).on && b.n <= him(a, e.w).m);
    this.lesson('');
    this.hush();
    this.turning = true;
    music(null); // his tune stops dead, and yours comes in when the sign is down
    sfx('turned');
    this.stop(.12);
    look.flash = .22;
    this.shake.add(.3);
    H.puff = 2.3;
    this.joy = 1;
    this.scare = 0;
    this.bits.burst(H.x, H.y + 1, H.z, C.gold, 48, { v: 6, up: 9, glow: .5 });
    this.aim(H.x * .94, H.y + 2.1, H.z, 25, 9);
    const h0 = H.r, h1 = h0 + angDiff(h0, Math.atan2(dx, dz)), e0 = E.r, e1 = e0 + angDiff(e0, Math.atan2(-dx, -dz)), front = e1 + angDiff(e1, Math.sign(-dx || 1) * .5);
    let ring = 0;
    yield [.62, u => { if (u > ring * .3 && ring < 3) { this.rings.add(H.x, H.z, 2.6 + ring * 1.4, MINE, .6 + ring * .12, H.y + .12); ring++; } H.r = lerp(h0, h1, ease(Math.min(1, u * 1.6))); H.sq = 1 + Math.sin(u * PI) * .34; H.y = this.land.y(H.z) + Math.sin(u * PI) * .35; }];
    // Him. He has just worked it out.
    this.aim(E.x * .94, E.y + 2.5, E.z, 24, 11);
    yield [.26, u => { E.r = lerp(e0, front, ease(u)); }];
    this.known = true;
    E.puff = 1;
    W.pop('!', E.x + 1.5, E.y + 1.1 * this.size(m), E.z, COL.white, 1.8, { life: .9, up: .5 });
    yield [.34, u => { E.sq = 1 + Math.sin(u * PI) * .2; E.x += Math.sin(this.time * 70) * .014; }];
    // Down goes the sign.
    for (const e of who) {
      e.sign = false;
      this.boards.push({ w: e.w, x: e.x + Math.sin(e.r) * .5, y: e.y + .5, z: e.z + Math.cos(e.r) * .5, vy: 6, rx: 0, r: e.r });
    }
    sfx('sign_drop');
    yield [.3, u => { E.lean = -.3 * ease(u); }];
    this.shake.add(.35);
    this.bits.burst(E.x, E.y + .2, E.z + .7, 0xe8d3a6, 18, { v: 5, up: 3 });
    const both = who.length > 1;
    if (last) theme('chase'); else theme('hunted');
    callout(both ? 'Now they run' : 'Now he runs', last && !napping(b) ? `${num(b.n)} against ${num(m)}` : `to the other one. Together: ${num(b.m + b.m2)}`, 'huge');
    if (!window.__bot) { say('ann_40'); this.cheered = this.time; }
    const r1 = E.r, r2 = e1 + PI;
    this.shotAt = null;
    yield [.42, u => { E.lean = -.3 * (1 - u); E.r = r1 + angDiff(r1, r2) * ease(u); E.y = this.land.y(E.z) + Math.abs(Math.sin(u * PI * 2)) * .35; H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 2)) * .4; }];
    this.turning = this.known = false;
    this.turned = true;
  },
  // And back again: somebody has eaten, and is bigger than you once more.
  sour(b) {
    theme('hunted');
    for (const E of this.men) if (b['turned' + TWO[E.w]] < 0) { E.sign = true; this.boards = this.boards.filter(q => q.w !== E.w); }
  },
  // Caught him. The biggest prize on the map, so it is allowed to take a second.
  *nab(a, b, n) {
    const H = this.H, E = this.men[b.nab - 1], p = { x: E.x, y: E.y, z: E.z }, m = him(a, E.w).m, got = pays(a, E.w), x0 = H.x, z0 = H.z, y0 = H.y;
    this.aim(p.x, p.y + 1, p.z, 25);
    this.slow = .4;
    yield [.26, u => { H.x = lerp(x0, p.x, u * .86); H.z = lerp(z0, p.z, u * .86); H.y = lerp(y0, p.y, u) + Math.sin(u * PI) * 1.7; H.r = Math.atan2(p.x - x0, p.z - z0); H.lean = .5 * u; E.sq = 1 - .25 * u; }];
    this.stop(.16);
    look.flash = .28;
    this.punch(1);
    this.shake.add(.9);
    sfx('sword');
    sfx('husk_pop');
    sfx('jackpot');
    this.bits.burst(p.x, p.y + .8, p.z, C.gold, 60, { v: 8, up: 10, glow: .4 });
    this.bits.burst(p.x, p.y + 1, p.z, 0xfff4dc, 26, { v: 6, up: 8 });
    this.rings.add(p.x, p.z, 5, 0xffffff, .7, p.y + .12);
    E.gone = true;
    const dx = p.x - x0 || .5, l = Math.hypot(dx, p.z - z0) || 1;
    this.fly.push({ k: 'bare', x: p.x, y: p.y + .4, z: p.z, vx: dx / l * 7, vy: 13, vz: (p.z - z0) / l * 5, r: E.r, roll: 0, s: this.size(m), t: 0, w: E.w });
    this.now = b;
    this.chasing = false;
    callout(got > m ? 'Got them both' : 'Got him', got > m ? `${full(m)}, twice: +${full(got)}` : `+${full(m)}`, 'huge');
    this.gain(b, a, p, true);
    H.puff = 1.8;
    const his = this.hisPath(a, b); // the other one does not wait
    yield [.3, u => { H.lean = .5 * (1 - u); his(u); }];
    yield [.3];
    H.x = p.x;
    H.z = p.z;
    H.y = this.land.y(H.z);
    this.shotAt = null;
    yield* this.bite(a, b);
    if (b.woke) { yield [.35]; yield* this.meet(b); if (running(b)) theme('chase'); return; }
    if (b.turned > 0 || b.turned2 > 0) yield* this.turn(a, b);
    if (hunting(b)) theme('hunted'); else if (!running(b)) music('quest');
    drive(.45);
  },
  // Caught you: a tap on the shoulder, a note, and you are back at the last camp, a quarter lighter.
  *grabbed(b, s2) {
    const H = this.H, E = this.men[(b.caught || 1) - 1], lost = b.n - s2.n, p = this.at[s2.at];
    sfx('hurt');
    sfx('boss_step');
    this.hurtFx = 1;
    this.shake.add(.7);
    this.stop(.08);
    callout('He got you', `-${num(lost)}, back to the ${s2.at === this.M.start ? 'boat' : 'camp'}`, 'bad');
    this.bits.burst(H.x, H.y + 1, H.z, C.gold, 30, { v: 6, up: 7 });
    this.num = s2.n;
    H.puff = -.5;
    E.up = 1;
    const x0 = H.x, z0 = H.z;
    yield [.3, u => { E.sq = 1 + Math.sin(u * PI) * .12; H.roll = u * .6; }];
    yield [.8, u => { const e = ease(u); H.x = lerp(x0, p.x, e); H.z = lerp(z0, p.z, e); H.y = this.land.y(H.z) + Math.sin(u * PI) * 6; H.roll = u * PI * 4; }];
    H.roll = 0;
    H.y = p.y;
    sfx('splash', { vol: .4 });
    this.now = s2;
    this.shake.add(.3);
    E.up = 0;
    this.fallen = true;
  },
};
