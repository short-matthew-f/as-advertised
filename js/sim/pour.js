// The Pour: a cup of balls, a field you build yourself, and somebody upstairs who needs every one of them.
// Rules only; the view turns s.ev into noise. The field (balls, gates, springs) is in pour_field.js.
import { Rng, clamp } from '../core/rng.js';
import { Field, DT } from './pour_field.js';
import { BOARDS, PIECES, FOES, ROOM, BOSSES, CUP, FILL, FLOW, FLOOD, FLOODFLOW, REACH, FENCE, DOOR, SIGHT, DEEP, HOT } from './pour_data.js';
import { bossIn, bossStep, bossHurt } from './pour_boss.js';
export { Field, DT } from './pour_field.js';
export * from './pour_data.js';
export { pourBot } from './pour_bot.js';

// mastery rungs; everything not named here is there from the start
const LOCKED = new Set([]);
// Difficulty. All of it is measured with tools/sim_pour.mjs; change one, run that again.
const SHOULD = [3, 5, 8, 12, 16, 20]; // what one ball should be worth by wave 1, 2, 3 ... for somebody who builds sensibly
const BACK = .55;       // how much of your own building comes back as a bigger horde. 1 would eat every piece you place
const LOAD = [.42, .62, .76, .84, .9, .9]; // share of a competent player's balls that a wave asks for
const CARRY = 1;        // what he has left over draws a crowd of its own: nobody sits on a thousand balls for long
const HARD = t => t <= 1 ? .38 : .9 + t * .04; // the first level anybody plays is for learning; after that each tier asks a little more
const LANES = 6, GAP = .56;

export class PourSim {
  constructor(o) {
    this.o = o; this.d = o.tier || 0; this.rng = new Rng(o.seed); this.twist = o.twist; this.endless = !!o.endless; this.power = o.power ?? 1;
    this.board = BOARDS[o.board ?? 0]; this.f = new Field(this.board); this.f.on = this.listen();
    this.t = 0; this.acc = 0; this.ev = []; this.over = 0;
    this.cup = { x: 0, tx: 0, n: CUP, max: CUP, fill: FILL, big: 0 }; this.hold = false; this.out = 0;
    this.pours = []; this.pour = null; this.pourId = 0; this.best = 0; this.clean = 0; this.cleanest = 0;
    this.stock = 0; this.queue = []; this.gun = 0; this.shots = []; this.hatT = 0;
    this.foes = []; this.q = []; this.wave = 0; this.waves = o.waves ?? 5; this.state = 'rest'; this.rest = 1.1; this.ids = 0;
    this.fence = { hp: 100, max: 100, hit: -9 }; this.boss = null; this.flood = 0; this.flooded = 0;
    this.offer = null; this.place = null; this.picks = 0;
    this.pops = 0; this.coins = 0; this.caught = 0; this.lost = 0; this.poured = 0; this.idle = 0;
    this.value = this.f.worth();
  }
  has(id) { return !LOCKED.has(id) || !this.o.un || this.o.un.includes(id); }
  get busy() { return !!(this.offer || this.place); } // the clock stands still while you choose
  // the third star: one cup of balls that became this many
  get goal() { return this.o.goal ?? 1000; }

  // ---------- the player ----------
  aim(x) { this.cup.tx = clamp(x, -REACH, REACH); }
  get pouring() { return this.flood > 0 || (this.hold && this.cup.n >= 1); }

  // Any step the screen likes; inside, always the same small one.
  update(dt) {
    if (this.over || this.busy) return;
    this.acc += dt;
    while (this.acc > 1e-9 + 2 * DT && !this.over && !this.busy) { this.acc -= 2 * DT; this.tick(); }
  }
  tick() {
    this.t += 2 * DT;
    for (let i = 0; i < 2; i++) { this.tip(); this.f.step(); }
    this.settle(); this.fight(2 * DT); this.shoot(2 * DT); this.course(2 * DT);
  }

  // ---------- the cup ----------
  tip() {
    const c = this.cup, flood = this.flood > 0;
    c.x += clamp(c.tx - c.x, -26 * DT, 26 * DT);
    if (!flood) c.n = Math.min(c.max, c.n + c.fill * DT);
    if (!this.pouring && c.n >= c.max && this.foes.length) this.idle += DT;
    if (!this.pouring) { if (!this.hold && this.pour) this.close(); this.out = 1; return; } // the first ball leaves at once
    this.out += (flood ? FLOODFLOW : FLOW) * DT; if (this.out < 1) return; this.out--;
    if (!this.pour) { this.pour = { id: ++this.pourId, n: 0, in: 0, out: 0, lost: 0, flood, x: c.x }; this.pours.push(this.pour); this.ev.push({ e: 'pour', flood }); }
    const p = this.pour, big = flood ? this.d <= 1 && p.n % 6 === 5 : c.big > 0; // big ones you earned go first; the first barrel anybody breaks has a few of its own
    if (!this.f.drop(c.x, p.n, { v: big ? 10 : 1, pour: p.id, wide: flood ? .7 : 0 })) return;
    if (!flood) big ? c.big-- : c.n--;
    p.n++; p.in += big ? 10 : 1; this.poured += big ? 10 : 1; this.ev.push({ e: 'drop', big });
    if (!flood && p.n >= c.max) this.close(); // a cup is a cup: hold on for longer and the next count begins
  }
  close() { if (this.pour) this.pour.shut = 1; this.pour = null; }
  // A cup is counted once its last ball is down.
  settle() {
    if (!this.pours.length) return;
    const p = this.pours[0]; if (!p.shut) return;
    for (const b of this.f.balls) if (b.pour === p.id) return;
    this.pours.shift(); if (p.flood) { this.flooded = Math.max(this.flooded, p.out); this.ev.push({ e: 'poured', p }); return; }
    const best = p.out > this.best; this.best = Math.max(this.best, p.out);
    if (p.n >= 20) { // a few drops prove nothing either way
      if (p.lost <= p.out * .02) { this.clean++; this.cleanest = Math.max(this.cleanest, this.clean); p.clean = this.clean; this.cup.big = Math.min(5, this.cup.big + Math.min(3, this.clean)); } else this.clean = 0;
    }
    this.ev.push({ e: 'poured', p, best });
  }
  listen() {
    const find = b => this.pours.find(p => p.id === b.pour);
    return {
      catch: b => {
        const p = find(b); if (p) p.out += b.v; this.caught += b.v; this.stock += b.v;
        const q = this.queue.at(-1); if (q && q.k === b.k) q.n += b.v; else this.queue.push({ k: b.k, n: b.v });
        this.ev.push({ e: 'catch', x: b.x, v: b.v, k: b.k, n: p?.out || 0 });
      },
      lose: b => { const p = find(b); if (p) p.lost += b.v; this.lost += b.v; this.ev.push({ e: 'lost', x: b.x, v: b.v }); },
      gate: (g, b, n) => this.ev.push({ e: 'gate', g, x: b.x, y: b.y, n, v: b.v }),
      spring: (s, b) => this.ev.push({ e: 'spring', s, x: b.x }),
      knock: b => this.ev.push({ e: 'knock', x: b.x, y: b.y }),
      sign: (s, b) => { s.hp -= b.v; s.hit = this.t; this.ev.push({ e: 'signhit', s, x: b.x, y: b.y }); if (s.hp <= 0 && !s.dead) this.unsign(s); },
    };
  }
  unsign(s) { s.dead = 1; this.f.signs = this.f.signs.filter(q => q !== s); this.ev.push({ e: 'unsign', s }); }

  // ---------- upstairs: he shoots what you catch, in the order it arrived ----------
  shoot(dt) {
    for (const s of this.shots) { s.t += dt; if (s.t >= s.T) this.land(s); }
    this.shots = this.shots.filter(s => s.t < s.T);
    if (this.stock < 1) { this.gun = 0; this.hat(dt); return; }
    // the fuller the tube, the harder it comes out
    const rate = clamp(this.stock / 1.8, 9, 3000); this.rate = rate; this.gun = Math.min(this.gun + rate * dt, rate * .1 + 1);
    const each = Math.max(1, Math.round(rate / 60));
    while (this.gun >= Math.min(each, this.stock) && this.stock >= 1 && this.shots.length < 150) {
      const to = this.target(); if (!to) { this.gun = Math.min(this.gun, 1); return; }
      const q = this.queue[0], v = Math.min(each, q.n), hot = q.k & HOT ? 2 : 1;
      q.n -= v; if (q.n < 1) this.queue.shift(); this.stock -= v; this.gun -= v;
      const D = Math.hypot(to.x - FENCE + 1.5, to.z); to.due += v * hot * this.power;
      this.shots.push({ to, v, k: q.k, t: 0, T: .05 + D / 30, dmg: v * hot * this.power }); this.ev.push({ e: 'fire', v, k: q.k });
    }
  }
  // The nearest first, spread over the front rank, and never more on one than it takes.
  target() {
    let front = 1e9; for (const f of this.foes) if (f.x < SIGHT && f.due < f.hp) front = Math.min(front, f.x - (f.boss ? .8 : 0));
    if (front > 1e8) return null; let n = 0, got = null; this.turn = (this.turn || 0) + 1;
    for (const f of this.foes) if (f.x < SIGHT && f.due < f.hp && f.x - (f.boss ? .8 : 0) < front + 1.3) { n++; if (n === 1 || this.turn % n === 0) got = f; }
    return got;
  }
  hat(dt) { // nothing left to shoot: he throws what he has
    this.hatT -= dt; if (this.hatT > 0) return; const to = this.foes.find(f => f.x < 3.5); if (!to) return;
    this.hatT = 1.2; const dmg = 3 * this.power; to.due += dmg; this.shots.push({ to, v: 1, k: 0, hat: 1, t: 0, T: .35, dmg }); this.ev.push({ e: 'hat' });
  }
  land(s) {
    let d = s.dmg, f = s.to; f.due = Math.max(0, f.due - d);
    for (let i = 0; i < 12 && d > 0; i++) { // what is left over goes on to the next one
      if (f.hp <= 0) { f = this.near(f); if (!f) return; }
      if (f.boss) { d = bossHurt(this, f, d); if (!(d > 0)) return; f = this.foes.find(q => !q.boss && q.hp > 0 && q.x < 5.6); if (!f) return; }
      const h = Math.min(f.hp, d); f.hp -= h; d -= h; f.fl = 1; f.x = Math.min(DOOR, f.x + Math.min(.12, .5 * h / f.max * f.r)); // a hit is also a shove
      if (f.hp <= .001) this.pop(f, s);
    }
  }
  near(a) { let b = null, m = 1e9; for (const f of this.foes) if (f.hp > 0 && f.x < 5.6) { const q = Math.abs(f.x - a.x) + Math.abs(f.z - a.z) * .5; if (q < m) { m = q; b = f; } } return b; }
  pop(f, s) { f.hp = 0; f.dead = 1; this.pops++; this.ev.push({ e: 'pop', f, k: s?.k || 0, v: s?.v || 1 }); }

  // ---------- they walk, they bite ----------
  fight(dt) {
    while (this.q.length && this.q[0].at <= this.t) {
      const g = this.q[0], T = FOES[g.type]; let n = 0; for (const f of this.foes) if (f.type === g.type) n++;
      if (n >= ROOM[g.type]) break; this.q.shift();
      this.foes.push({ id: ++this.ids, type: g.type, lane: g.lane, x: DOOR + (g.back || 0), z: g.z, hp: g.hp, max: g.hp, sp: T.sp * g.pace, r: T.r, size: T.size, bite: T.bite, due: 0, fl: 0, ph: (this.ids % 7) * .3 });
    }
    // Lanes: nobody walks through the one in front. The front of every lane bites.
    const L = this.foes; L.sort((a, b) => a.x - b.x || a.id - b.id); const end = this.ends ||= new Float64Array(LANES + 1); end.fill(-99); let bite = 0;
    for (const f of L) {
      f.fl = Math.max(0, f.fl - dt * 7); if (f.boss) continue;
      const stop = Math.max(FENCE + .25 + f.r, end[f.lane] + (f.type === 'brute' ? 1.1 : GAP));
      f.at = f.x <= FENCE + .32 + f.r; f.moving = f.x > stop + .01;
      if (f.moving) f.x = Math.max(stop, f.x - (f.x > SIGHT - .3 ? Math.max(f.sp, 2.3) : f.sp) * dt); if (f.at) bite += f.bite; end[f.lane] = f.x;
    }
    if (this.boss) bossStep(this, this.boss, dt);
    if (bite) this.gnaw(bite * dt, 'fence');
    if (this.foes.some(f => f.dead)) this.foes = this.foes.filter(f => !f.dead);
  }
  gnaw(k, why) {
    const w = this.fence; w.hp -= k; w.hit = this.t; this.ev.push({ e: 'gnaw', k });
    if (w.hp <= 0) { w.hp = 0; this.why = why; this.because = this.reason(why); this.over = -1; this.ev.push({ e: 'end', win: false }); }
  }

  // Why it really went wrong, in one line.
  reason(why) {
    let need = 0; for (const f of this.foes) need += f.hp; const all = this.lost + this.caught, n = q => Math.max(1, Math.round(q)).toLocaleString('en-US');
    if (this.idle > this.t * .3) return `The cup stood full for ${n(this.idle)} seconds`;
    if (all > 60 && this.lost > all * .33) return `${n(this.lost)} of ${n(all)} balls went down the chutes`;
    if (why === 'boss') return 'He reached it before he ran out of health';
    return need > this.stock + 1 ? `He was ${n(need - this.stock)} balls short` : 'He could not shoot them fast enough';
  }

  // ---------- the shape of a run: wave, choose, place, wave ... him ----------
  course(dt) {
    if (this.flood > 0) { this.flood -= dt; if (this.flood <= 0) { this.flood = 0; this.close(); this.cup.n = this.cup.max; this.ev.push({ e: 'dry' }); } }
    if (this.state === 'rest') { this.rest -= dt; if (this.rest <= 0) { if (this.wave >= this.waves && !this.endless) { this.state = 'boss'; bossIn(this); } else this.start(); } return; }
    if (this.state === 'wave') {
      let left = 0; for (const f of this.foes) left += f.hp; if (left > this.crowd * .6) return;
      if (this.q.length) { const early = this.q[0].at - this.t - .5; if (early > 0) for (const g of this.q) g.at -= early; return; } // never stand about waiting for the next lot
      if (left) return;
      this.state = 'clear'; this.rest = .9; this.fence.hp = Math.min(this.fence.max, this.fence.hp + 25); this.ev.push({ e: 'clear', wave: this.wave }); return;
    }
    if (this.state === 'clear') { this.rest -= dt; if (this.rest <= 0) this.choose(); }
    if (this.state === 'won') { this.rest -= dt; if (this.rest <= 0) { this.over = 1; this.ev.push({ e: 'end', win: true }); } }
  }
  should(w) { const i = Math.min(w, SHOULD.length - 1); return SHOULD[i] * 1.18 ** Math.max(0, w - i); }
  get hard() { return HARD(this.d); }
  get mild() { return this.hard * (this.d <= 1 ? .72 : 1); } // he goes easier on somebody who has never met him
  // Balls' worth of trouble that somebody competent can deal with in sec seconds.
  load(sec, w = this.wave) {
    const own = this.value, want = this.should(w); this.mark = own ** BACK * want ** (1 - BACK);
    return (this.cup.max * .5 + this.cup.fill * sec) * this.mark * this.hard;
  }
  start() {
    const w = this.wave++, sec = 19 + w * 2, n = Math.min(6, 3 + w), hp = this.load(sec, w) * LOAD[Math.min(w, LOAD.length - 1)] + this.stock * this.power * CARRY; this.crowd = hp / n;
    this.state = 'wave'; this.ev.push({ e: 'wave', n: this.wave, last: this.wave === this.waves });
    for (let i = 0; i < n; i++) {
      const share = hp * (1 + i * .35) / (n * (1 + (n - 1) * .175)), at = this.t + i * sec / n, last = i === n - 1;
      if (last && w > 1) { this.group('brute', share * .5, at); this.group('grunt', share * .5, at + .6); } else if (w > 0 && i % 3 === 1) this.group('runner', share, at); else this.group('grunt', share, at);
    }
    this.q.sort((a, b) => a.at - b.at);
  }
  // A crowd worth hp balls, walking in as a block.
  group(type, hp, at, o = {}) {
    const T = FOES[type], most = type === 'brute' ? 2 : type === 'runner' ? 18 : 46, n = clamp(Math.round(hp / T.hp), 1, o.most || most), each = Math.max(hp / n, T.hp * .6);
    for (let i = 0; i < n; i++) {
      const lane = type === 'brute' ? [2, 4][i % 2] : i % LANES, row = type === 'brute' ? i * 1.2 : Math.floor(i / LANES);
      this.q.push({ at: at + (type === 'brute' ? i * .5 : 0), type, lane, back: row * GAP * 1.08 + this.rng.r(0, .16), z: -DEEP + .3 + (lane + .5) * DEEP / LANES + this.rng.r(-.07, .07), hp: each, pace: 1 });
    }
  }

  // ---------- one of three, and where to put it ----------
  spots(id) {
    const p = PIECES[id]; if (p.kind === 'cup') return [];
    return this.f.sockets.filter(s => (!s.id && !(p.low && s.y > 6) && !(p.alone && this.f.sockets.some(q => q.id === id && Math.abs(q.y - s.y) < 1))) || (s.id && p.kind === 'gate' && PIECES[s.id].kind === 'gate' && s.n + p.n <= 7)).map(s => s.i);
  }
  choose() {
    const r = this.rng, pool = Object.keys(PIECES).filter(id => this.has(id) && (id === 'cup' ? this.picks > 0 : this.spots(id).length)), out = [];
    const add = id => { if (id && pool.includes(id) && !out.includes(id) && out.length < 3) out.push(id); };
    if (!this.picks) for (const id of ['x3', 'tramp', 'x2']) add(id); // the first choice anybody gets shows what this game is
    add(r.pick(['x2', 'x3'])); add(r.pick(pool.filter(id => PIECES[id].kind !== 'gate'))); for (const id of r.shuffle([...pool])) add(id);
    this.picks++; this.state = 'pick';
    this.offer = { kind: 'piece', title: 'Build your field', sub: 'Pick one. Then you put it where you like.', options: r.shuffle(out).map(id => ({ id, name: PIECES[id].name, text: PIECES[id].text, toy: 'pr_' + id })) };
    this.ev.push({ e: 'offer' });
  }
  take(i) {
    const o = this.offer; if (!o) return; this.offer = null; const id = (o.options[i] || o.options[0]).id; this.took = id; this.ev.push({ e: 'took', id });
    if (id === 'cup') { this.cup.max += 15; this.cup.fill += 2.5; this.cup.n = this.cup.max; this.ev.push({ e: 'built', id }); return this.go(); }
    const spots = this.spots(id), free = spots.filter(i => !this.f.sockets[i].id);
    this.place = { id, spots, at: -1 }; this.spot((free.length ? free : spots)[0]);
  }
  // It goes straight onto the board, so you see it standing there; until you say so it can still go somewhere else.
  spot(i) {
    const p = this.place; if (!p?.spots.includes(i)) return false; this.lift();
    p.at = i; p.was = [this.f.sockets[i].id, this.f.sockets[i].n]; this.set(this.f, i, p.id); return true;
  }
  lift() { const p = this.place; if (p.at < 0) return; const q = this.f.sockets[p.at]; [q.id, q.n] = p.was; p.at = -1; this.f.build(); }
  put() {
    const p = this.place; if (!p) return; this.place = null; this.ev.push({ e: 'built', id: p.id, at: p.at, stacked: !!p.was[0] }); this.go();
  }
  // Two gates in one place add up: a two on a three is a five.
  set(f, i, id) { const s = f.sockets[i], p = PIECES[id]; if (s.id) s.n += p.n; else { s.id = id; s.n = p.n || 1; } f.build(); }
  go() { this.value = this.f.worth(); this.state = 'rest'; this.rest = .8; }

  result() {
    const win = this.over > 0, b = BOSSES[(this.o.boss ?? this.o.region ?? 0) % 5], half = this.fence.hp >= this.fence.max / 2, rich = this.best >= this.goal;
    return {
      win, stars: win ? 1 + half + rich : 0, wave: this.wave, pops: this.pops, coins: this.coins, why: this.why,
      crit: [['Beat ' + b.name, win], ['Keep half the fence', win && half], [`One cup worth ${this.goal.toLocaleString('en-US')}, barrel not included (best ${Math.round(this.best).toLocaleString('en-US')})`, win && rich]],
      facts: [{ k: 'pour', t: 'Best cup', v: Math.round(this.best) }, { k: 'flood', t: 'The flood', v: Math.round(Math.max(this.flooded, ...this.pours.filter(p => p.flood).map(p => p.out))) || null }, { k: 'clean', t: 'Clean cups in a row', v: this.cleanest || null }],
      bonus: Math.min(18, 3 * this.cleanest + (rich ? 5 : 0)),
    };
  }
}
