// The Quest: the end. You ring, everyone you left alive walks up and joins him, and then the two of you find out.
// The numbers say whether he can be beaten at all. What is left to you is his swing: stand in its way at the right moment.
// A blow that lands takes three tenths of your lead; two in a row and he is the bigger one, and you are off the hill.
import { C, input, sfx, big, look, callout, bossCard, theme } from './base.js';
import { done, him, left, bossNow, value } from '../sim/quest.js';
import { COL } from '../core/fx.js';
import { root } from '../ui/ui.js';
import { clamp, lerp, ease, full } from '../core/rng.js';
import { THEIRS } from './quest_models.js';
import { HIM, GOLD, num, fit } from './quest_base.js';
const PI = Math.PI;
export const BLOCK = 2; // coins for every swing you stop the first time
const GRAB = .3; // of your lead, with every blow that lands: he has it then

export const BELL = {
  *bellRing(a, b) {
    const M = this.M, H = this.H, B = this.B, G = this.at[M.gate], bot = !!window.__bot, total = bossNow(M, a), own = b.n, ratio = own / total, b0 = { x: B.x, y: B.y, z: B.z };
    this.ending = true;
    this.hit = -9;
    this.lesson('');
    this.hush();
    this.showMap(false);
    this.h.action('Block', input);
    this.h.box.classList.add('qend');
    if (!this.o.endless) { // the number star is settled by the number he rings with. The other one only a fall can take, and off the hill is a fall
      const got = own >= M.goal, clean = this.g.clean;
      this.sg.classList.toggle('lost', !got);
      this.sg.classList.toggle('won', got);
      if (got) this.sg.querySelector('span').innerHTML = `Rang with <b>${full(own)}</b>`;
      this.cl.classList.toggle('won', clean);
    }
    yield [.22, this.path(H, null, { x: G.x, z: G.z + .5 }, .3)];
    H.r = PI;
    this.aim(G.x, G.y + 1.8, G.z + .6, 28);
    yield [.12, u => { H.sq = 1 - .2 * u; }];
    yield [.16, u => { H.y = G.y + Math.sin(u * PI * .5) * 1.1; H.sq = 1.1; }];
    sfx('gate_bell');
    this.shake.add(.3);
    B.swing = 1;
    yield [.16, u => { H.y = G.y + Math.sin(PI * .5 + u * PI * .5) * 1.1; }];
    H.y = G.y;
    H.sq = 1;
    yield [.4];
    yield* this.gather(a, G);
    theme('duel');
    sfx('boss_roar');
    if (!bot) bossCard({ img: 'por_boss_' + (this.no + 1), name: HIM[this.no], line: ratio > 2 ? 'You rang?' : ratio > 1.25 ? 'Do you have a moment?' : 'You could have waited.', ms: 1700 });
    // Out through his gate, down onto the square of road in front of it. Those who came stand at his sides.
    const bz = B.z, far = G.z + 2.1, close = G.z + 1.15, hz = H.z;
    yield [bot ? .5 : 1.75, u => { const e = ease(clamp(u * 2.4, 0, 1)); B.z = lerp(bz, G.z - .5, e); B.y = Math.abs(Math.sin(e * PI * 2)) * .4; H.z = lerp(hz, far, e); H.y = this.land.y(H.z); }];
    this.aim(G.x, G.y + 1.5, G.z + (root.clientHeight < 650 ? 2.1 : 1.6), 22); // room below for your number, between the ring and the hint
    // Not before his card is gone and the button is there to be seen: both go by the clock on the wall, not by ours.
    if (!bot) for (let k = 0; k < 150 && root.querySelector('.bossin'); k++) yield [.03];
    if (!bot) yield [.35];
    /* Close ones take longer, and are faster. In every round he swings; stop it, and a slice of his number is yours. If it lands, he takes some
       of yours: once, and you are still ahead; twice running, and he throws you off the hill, which is a fall like any other. Not on the first
       map, and not with your last heart: there the third blow stops itself. Nobody loses a map here. */
    // On the last two maps he has learned something: one round more, a little faster, one blow he only pretends, and a double one to end with.
    const sly = M.layout === 'wanted' || M.layout === 'pair', rounds = Math.min(4, (ratio > 2.2 ? 2 : ratio > 1.3 ? 3 : 4) + (sly ? 1 : 0)), tempo = (ratio > 2.2 ? 1.15 : ratio > 1.3 ? 1 : .88) * (sly ? .92 : 1) * (1 + .2 * this.g.tumbles), deep = !this.g.tells && this.g.lives > 1;
    let blocked = 0, mine = own, his = total;
    for (let i = 0; i < rounds; i++) {
      const end = i === rounds - 1, grab = Math.ceil((mine - his) * GRAB);
      let miss = 0;
      while (!(yield* this.blow(i, tempo * (1 + miss * .3), bot || miss > 1, G, sly && !miss && i === 1 && !end, sly && !miss && end))) { // the third time he does it for you
        miss++;
        const off = deep && miss > 1, took = miss > 1 && !deep ? Math.ceil((mine - his) / 4) : grab; // whoever cannot be thrown stays ahead
        this.num = mine -= took;
        this.numB = his += took;
        sfx('hurt');
        sfx('boss_step');
        this.hurtFx = .8;
        this.words.pop('Too ' + (this.early ? 'soon' : 'late'), H.x, H.y + 3, H.z, THEIRS, .9, { life: 1, jit: 0 });
        this.words.pop('-' + num(took), H.x + 1.4, H.y + 1.2, H.z + 1.4, THEIRS, .85 * fit(num(took)), { life: 1.1, jit: 0 });
        B.puff = .8;
        this.bits.burst(H.x, H.y + 1, H.z, C.gold, 26, { v: 7, up: 6 });
        if (off) { yield* this.off(a, own, b0); return; }
        if (deep) { this.h.hint('Miss again: a heart gone'); this.h.he.className = 'hint live strike rest'; }
        const h0 = H.z;
        if (this.early) { // he jumped at a blow that had not come yet, lands on his nose, and is brushed aside
          yield [.2, u => { H.z = lerp(h0, close + .4, u); H.y = this.land.y(H.z) + Math.sin(u * PI) * .9; H.lean = u; }];
          sfx('knock');
          H.sq = .5;
          this.stop(.08);
          yield [.3];
          this.shake.add(.5);
          yield [.45, u => { H.z = lerp(close + .4, far, ease(u)); H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 2)) * .4; H.sq = lerp(.5, 1, u); H.lean = 1 - u; }];
          yield [.2];
        } else {
          this.shake.add(.9);
          this.stop(.1);
          yield [.42, u => { H.z = lerp(h0, far + 3.6, ease(u)); H.y = this.land.y(H.z) + Math.sin(u * PI) * 1.5; H.roll = -u * PI * 2; }];
          H.roll = 0;
          yield [.5, u => { H.z = lerp(far + 3.6, far, ease(u)); H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 3)) * .25; }];
        }
      }
      const slice = end ? his : Math.round(his / (rounds - i));
      if (!miss && !bot) blocked++;
      const k = (i + 1) / rounds;
      sfx('clash', { rate: 1 + i * .12, vary: 0 });
      this.stop(.09 + i * .03);
      this.shake.add(.45 + i * .15);
      this.punch(.4 + i * .1);
      this.rings.add(H.x, H.z, 2.6, GOLD, .45, H.y + .12);
      this.words.pop(miss ? 'Blocked' : 'Blocked!', H.x, H.y + 3.1, H.z, COL.good, .85, { life: .8, jit: 0 });
      // His weight is gone forward, so now it is your turn.
      const h1 = H.z, b1 = B.z;
      yield [.13, u => { B.lean = -.25 * u; H.sq = 1 - .1 * u; }];
      yield [.12, u => { H.z = lerp(h1, close, u * u); B.z = lerp(b1, G.z - .25, u * u); H.lean = .4 * u; H.sq = 1.1; H.y = this.land.y(H.z) + Math.sin(u * PI) * .5; }];
      sfx('sword');
      sfx(end ? 'boom_small' : 'husk_pop');
      this.shake.add(.5);
      this.bits.burst(G.x, G.y + 1.4, G.z + .6, i % 2 ? THEIRS : C.gold, 30, { v: 8, up: 6, glow: .5 });
      this.numB = his -= slice;
      this.num = mine += slice;
      H.puff = miss ? .8 : 1.4;
      this.words.pop('+' + num(slice), H.x + 1.2, H.y + 1.2, H.z + 1.4, COL.good, .85 * fit(num(slice)), { life: 1, jit: 0 });
      sfx(miss ? 'number_up' : 'number_big', { rate: 1 + i * .1, vary: 0 });
      B.puff = -.6;
      this.scatter(k);
      if (!end) yield [.24, u => { H.z = lerp(close, far, ease(u)); B.z = lerp(G.z - .25, G.z - .5, ease(u)); H.lean = .4 * (1 - u); B.lean = -.25 * (1 - u); H.y = this.land.y(H.z); }];
    }
    yield* this.sent(a, b, G, total, own, rounds, blocked, mine);
  },
  /* Off the hill: down the road to where you stood before you rang. It is a fall, so it costs a heart, but your number was only lent to him:
     it comes back, and so do those who had walked up. The next time he swings slower. */
  *off(a, own, b0) {
    const H = this.H, B = this.B, G = this.g, to = this.at[a.at], x0 = H.x, z0 = H.z, star = G.clean && !this.o.endless ? ' and the no-falls star' : '';
    this.h.hint('');
    this.closing = 0;
    this.tumbling = true; // his number alone is on the screen now
    B.puff = 1.6;
    sfx('boss_roar');
    this.shake.add(1);
    this.stop(.16);
    callout('Off the hill', 'He was the bigger one there', 'bad');
    this.aim((x0 + to.x) / 2, 1.5, (z0 + to.z) / 2 + 2, 34);
    yield [1, u => { H.x = lerp(x0, to.x, u); H.z = lerp(z0, to.z, u); H.y = this.land.y(H.z) + Math.sin(u * PI) * 5; H.roll = -u * PI * 4; }];
    sfx('boom_small');
    this.shake.add(.5);
    this.bits.burst(to.x, to.y + .4, to.z, C.gold, 30, { v: 6, up: 5 });
    H.roll = 0;
    H.sq = .45;
    yield [.6];
    G.thrown();
    this.ending = this.tumbling = false;
    this.late = null;
    this.h.ab.remove();
    this.h.box.classList.remove('qend');
    this.goals();
    Object.assign(B, b0, { lean: 0, roll: 0, sq: 1, puff: 0 });
    this.numB = this.M.boss;
    this.tune = '';
    this.settle();
    H.sq = .45;
    yield [.25, u => { H.sq = lerp(.45, 1, u); }];
    this.fallen = false;
    this.lesson(`<b>That cost a heart${star}.</b> Your ${full(own)} is yours again. Ring when you like: he swings slower now.`);
  },
  // Everyone you left alive, one after another, up the road and to his side. His number climbs with every one of them.
  *gather(a, G) {
    const M = this.M, B = this.B, late = M.foes.filter(i => !done(a, i)).sort((i, j) => value(M, a, i) - value(M, a, j)).slice(0, M.shy ? -1 : undefined), all = late.map(i => ({ i, n: value(M, a, i), x: this.at[i].x, z: this.at[i].z }));
    for (const E of this.men) if (him(a, E.w).on) { all.push({ w: E.w, n: him(a, E.w).m, x: E.x, z: E.z }); E.gone = true; }
    if (!all.length) { callout('Nobody came', 'You have beaten everyone he had', 'prize'); yield [.8]; return; }
    const n = all.length, gap = Math.min(.26, 1.5 / n), run = .75, len = run + gap * (n - 1);
    all.forEach((o, k) => { const s = k % 2 ? 1 : -1, r = Math.floor(k / 2); Object.assign(o, { k, tx: G.x + s * (2.3 + (r % 3) * 1.05), tz: G.z - .6 - Math.floor(r / 3) * 1.1 + (r % 3) * .35, px: o.x, pz: o.z, hop: k, in: false }); });
    this.gone2 = new Set(late);
    this.late = all;
    this.aim(G.x, G.y + .9, G.z + 4.6, 37);
    callout('They heard that', `${n === 1 ? 'One' : n} you left alive`, 'bad');
    sfx('horn', { vol: .5 });
    yield [.35];
    let sum = M.boss;
    yield [len, u => {
      for (const o of all) {
        const w = clamp((u * len - o.k * gap) / run, 0, 1);
        o.px = lerp(o.x, o.tx, w);
        o.pz = lerp(o.z, o.tz, w);
        o.hop = this.time * 5 + o.k;
        if (w < 1 || o.in) continue;
        o.in = true;
        sum += o.n;
        this.numB = sum;
        B.puff = Math.min(1.6, B.puff + .7);
        this.words.pop('+' + num(o.n), o.tx, G.y + 3.4, o.tz, THEIRS, .95, { life: 1, jit: 0 });
        sfx('munch', { vol: .4 });
        sfx('number_up', { rate: .7 + o.k * .06, vary: 0 });
      }
    }];
    this.numB = bossNow(M, a);
    sfx('merge');
    this.shake.add(.4);
    this.words.pop('+' + num(left(M, a)), B.x, G.y + 5.8, B.z, THEIRS, 1.2, { life: 1.1, jit: 0 });
    yield [.55];
    this.aim(G.x, G.y + 1.8, G.z + .6, 28);
    yield [.3];
  },
  // One round of his: a blow, or two right after each other, and then both have to be stopped.
  *blow(i, T, auto, G, feint, twice) {
    const B = this.B, H = this.H, b0 = B.z;
    if (!(yield* this.swing(i, T, auto, G, feint))) return false;
    if (!twice) return true;
    sfx('clash');
    this.stop(.07);
    this.shake.add(.4);
    this.words.pop('And again', B.x, B.y + 4.6, B.z, THEIRS, .8, { life: .8, jit: 0 });
    const b1 = B.z;
    yield [.16, u => { B.lean = .43 * (1 - u); B.z = lerp(b1, b0, u); H.lean = .25 * (1 - u); }];
    return yield* this.swing(i, T * .8, auto, G);
  },
  // He leans back, a ring closes round your feet, and it has to be met when it does. Returns whether it was. feint: the first time he only pretends.
  *swing(i, T, auto, G, feint) {
    const H = this.H, B = this.B, b0 = B.z;
    if (!i) { this.lesson(''); this.h.hint('Tap when the ring closes'); this.h.he && (this.h.he.className = 'hint live strike'); }
    this.hit = -9;
    this.early = false;
    let ok = auto, t = 0, out = false, early = false;
    const D = T * .95;
    sfx('horn', { vol: .3, rate: 1.4 });
    while (!out && t < D * 1.16) {
      yield [.02, () => { }];
      t += .02;
      const u = t / D, q = Math.min(1, u);
      this.closing = Math.max(0, 1 - q);
      B.z = b0 - .35 * ease(q);
      B.lean = -.32 * ease(q);
      B.sq = 1 + .07 * q + .02 * Math.sin(t * 40) * q;
      H.lean = -.12 * q;
      H.sq = 1 - .07 * q;
      if (feint && u > .56) { // the ring springs open again: whoever kept looking at it is not fooled
        feint = false;
        sfx('boss_step', { rate: 1.3 });
        this.words.pop('Not yet', B.x, B.y + 4.6, B.z, THEIRS, .8, { life: .7, jit: 0 });
        yield [.16, v => { this.closing = lerp(1 - u, 1, v); B.lean = -.32 * ease(q) * (1 - v); }];
        t = 0;
        this.hit = -9; // a tap at the pretended one is forgiven
        continue;
      }
      if (auto) { if (u >= 1) out = true; }
      else if (this.hit > 0) {
        this.hit = -9;
        if (u < .4) { // left over from the last one, or just impatient: nothing has begun yet, and he says so
          if (!early) { early = true; sfx('tap'); this.words.pop('Wait for it', H.x, H.y + 3, H.z, 0xffffff, .7, { life: .7, jit: 0 }); }
          H.sq = .8;
          continue;
        }
        ok = u > .74;
        this.early = !ok;
        out = true;
      }
    }
    this.closing = 0;
    this.h.hint('');
    // Down it comes.
    const bz = B.z;
    yield [.07, u => { B.lean = -.32 + .75 * u; B.z = lerp(bz, G.z + .1, u); H.lean = ok ? .25 * u : 0; }];
    return ok;
  },
  // The ones at his side fall away as he does.
  scatter(k) {
    const L = this.late || [], out = Math.round(L.length * k);
    for (let i = 0; i < out; i++) {
      const o = L[L.length - 1 - i];
      if (o.out) continue;
      o.out = true;
      const s = Math.sign(o.tx - this.B.x) || 1;
      this.fly.push({ k: o.w === undefined ? this.face[o.i].look : 'bare', x: o.px, y: this.land.y(o.pz) + .4, z: o.pz, vx: s * (7 + i), vy: 10 + i % 3, vz: 2 - i % 4, r: 0, roll: 0, s: this.size(o.n), t: 0, w: o.w });
      this.bits.burst(o.px, this.land.y(o.pz) + 1, o.pz, THEIRS, 14, { v: 5, up: 5 });
    }
  },
  *sent(a, b, G, total, own, rounds, blocked, mine) {
    const H = this.H, B = this.B, spare = own - total, tight = spare / total < .12, r0 = this.g.result(), star = r0.crit?.[2][1];
    sfx('jar_burst');
    sfx('boom_small');
    look.flash = .4;
    this.stop(tight ? .34 : .2);
    this.slow = tight ? .9 : .5;
    this.shake.add(1.2);
    this.rings.add(G.x, G.z, 7, 0xffffff, .8, G.y + .12);
    this.bits.burst(B.x, G.y + 2, B.z, THEIRS, 90, { v: 11, up: 10 });
    H.lean = 0;
    if (tight) { callout(`By ${full(spare)}`, 'You were bigger by that much', 'huge'); sfx('turned'); }
    const bx = B.x, b2 = B.z;
    yield [.8, u => { B.x = lerp(bx, bx + 9, u); B.z = lerp(b2, b2 - 8, u); B.y = Math.sin(Math.min(1, u * 1.1) * PI) * 7 - u * 3; B.roll = -u * PI * 5; }];
    B.gone = true;
    sfx('splash');
    if (tight) yield [.5];
    // And everything he had is yours.
    H.puff = 2;
    sfx('number_big');
    this.words.pop('+' + num(mine - own), G.x, G.y + 3, G.z + 1, COL.good, 1.3 * fit(num(mine - own)), { life: 1.3, jit: 0 });
    const neat = blocked === rounds && !window.__bot;
    const pay = blocked * BLOCK * (this.g.un.includes('steady') ? 2 : 1);
    if (neat) this.g.bonus += pay;
    this.won = true;
    this.h.ab.remove();
    const end = this.o.endless;
    yield [1.15];
    big(end ? 'And on' : 'The hill is yours', (end ? `Map ${this.g.wave + 2} is next` : star ? `Rang with ${full(own)} · star` : `Rang with ${full(own)}`) + (neat ? `<br>Every blow stopped: ${pay} coins` : ''));
    if (neat) sfx('coin');
    if (star && !end) sfx('star');
    for (let i = 0; i < 5; i++) this.bits.burst(G.x - 3 + i * 1.5, G.y + 5, G.z + 1, [C.gold, C.teal, C.red, C.lilac, C.gold][i], 18, { v: 4, up: 5, life: 1.5 });
    if (!end) this.finish(this.g.result(), 2.4);
    yield [1.6, u => { H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 5)) * .6; H.r = PI + ease(Math.min(1, u * 2)) * PI; }];
    if (end) { // the next map is built once you have chosen what to take along
      this.won = this.ending = false;
      this.g.onward();
      this.onward = true;
    }
  },
};
