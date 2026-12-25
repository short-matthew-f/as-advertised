// The Pour: a cup of balls, a field you build yourself, and somebody upstairs who needs every one of them.
// Rules only; the view turns s.ev into noise. The field (balls, gates, springs) is in pour_field.js, the five bosses in pour_boss.js.
import { Rng, clamp } from '../core/rng.js';
import { Field, DT } from './pour_field.js';
import { BOARDS, PIECES, FOES, ROOM, BOSSES, CUP, FLOW, SWAP, FLOOD, FLOODFLOW, REACH, FENCE, DOOR, SIGHT, DEEP, HOT, MOST, GROWN, SWING, SMASH, BACK, CRASH, OVER, MEND } from './pour_data.js';
import { bossIn, bossStep, bossHurt, bossRoom } from './pour_boss.js';
export { Field, DT } from './pour_field.js';
export * from './pour_data.js';
export { pourBot } from './pour_bot.js';

// These have to be earned first (mastery); everything not named here is there from the start.
const LOCKED = new Set(['funnel', 'hot', 'x5', 'pull']);

// ---------- difficulty. All of it is measured with tools/sim_pour.mjs; change one, run that again ----------
// The horde is not on a timetable: the next lot comes as soon as the last one is nearly gone. But how many come is settled by the level and nothing else:
// PAR is what a decent player's board makes in a second, wave by wave (measured), ASK is how much of that the level wants to see. The same at every try,
// whatever you make: whoever builds better has it easier and may enjoy that, and whoever builds worse is in danger, and is told both numbers.
// Only losing makes it lighter.
// Every wave ends in one moment, and that is where the danger is: runners, who are at the fence in five seconds, so that only what is already
// in the pipe can stop them; or the Wrecker, who has to be shot in one go.
const PAR = [42, 115, 200, 310, 520, 600];        // the last one is him. Endless goes on from there
const ASKS = [[1, .29], [3, .525], [6, .575], [9, .725], [12, .61]]; // (tier, share)
const ASK = d => { let i = 1; while (i < ASKS.length - 1 && d > ASKS[i][0]) i++; const [a, u] = ASKS[i - 1], [b, v] = ASKS[i]; return u + (v - u) * clamp((d - a) / (b - a), 0, 1); };
const RISE = (d, w) => d <= 1 ? [1, .85, .65, .6, .5, .5][Math.min(w, 6) - 1] : [1.15, .74, .65, .84, 1.12, 1.15][Math.min(w, 6) - 1]; // the first level hardly gets harder; the others keep some of it for the end
const EASE = d => d <= 1 ? .7 : .85;              // lighter for every time you lost here, three times at most, and it says so. Nobody should lose the first level twice
const PUNCH = d => d <= 1 ? 1.9 : 1.4;            // the moment asks for more than the rest of the wave does
const DASH = 10, WRECK = 12;                      // seconds of that in the runners, and in him
const WRECK1 = 25, SMASH1 = 8;                    // on the first level everybody has a big heap by now, so he is a big one, comes almost alone, and hits half as hard
const PATCH = d => d <= 1 ? 35 : 0;               // what he hammers back on after a wave, once it is down to two thirds: small bites stay to be seen
const REACHES = 6.2, BEHIND = 5;                  // seconds until runners bite, seconds of husks behind them
const GULP = .1;                                  // a mouth takes this share of a really good cup, then it has to chew
const LAST = 4;                                   // the last few leave by themselves: nobody should be stuck with one ball in a cup that is only filled when it is empty
const STUCK = [4.7, 6.4];                         // on the first level a husk gets stuck in the gun once: so long, less if you pour well. The front of the runners is at the fence by then
const SELL = 1000, SOLD = 15;                     // what is left when it is over: a coin for so many, and no more than this
const LANES = 6, GAP = .56, BEAT = 4.4;

export class PourSim {
  constructor(o) {
    this.o = o; this.d = o.tier || 0; this.rng = new Rng(o.seed); this.twist = BOARDS[o.twist] ? o.twist : 'plain'; this.endless = !!o.endless; this.power = o.power ?? 1;
    this.board = BOARDS[this.twist]; this.f = new Field(this.board, 1 + (o.seed || 1) % 9973); this.f.on = this.listen();
    this.t = 0; this.acc = 0; this.ev = []; this.over = 0; const got = id => !o.un || o.un.includes(id);
    this.cup = { x: 0, tx: 0, n: CUP, max: CUP, flow: FLOW, swap: 0, every: got('quick') && o.un ? SWAP * .5 : SWAP, lock: 0, lockT: 0 }; this.hold = false; this.held = false; this.out = 0;
    this.pours = []; this.pour = null; this.pourId = 0; this.best = 0; this.starred = false; this.last = 0;
    this.stock = 0; this.queue = []; this.gun = 0; this.shots = []; this.hatT = 0;
    this.foes = []; this.q = []; this.plan = null; this.wave = 0; this.waves = o.waves ?? 5; this.round = 0; this.state = 'rest'; this.rest = 1.1; this.ids = 0;
    const w = got('spare') && o.un ? 125 : 100; this.fence = { hp: w, max: w, hit: -9, low: 1 }; this.boss = null; this.toll = null; this.flood = 0; this.flooded = 0; this.floodFor = FLOOD; this.rich = got('barrel') && o.un ? 1 : 0;
    this.offer = null; this.place = null; this.picks = 0; this.jam = null; this.spare = null;
    this.pops = 0; this.coins = 0; this.caught = 0; this.lost = 0; this.poured = 0; this.idle = 0; this.gears = 0;
    if (got('start') && o.un) this.set(this.f, 0, 'x2');
    this.value = this.f.worth(); this.makes = 0; this.ease = this.endless ? 1 : EASE(this.d) ** Math.min(3, o.lost || 0); // makes: balls a second in the last wave
  }
  has(id) { return !LOCKED.has(id) || !this.o.un || this.o.un.includes(id); }
  get busy() { return !!(this.offer || this.place); } // the clock stands still while you choose
  // the third star: one cup of balls that became this many, or, for a second chance at the very end, a barrel that did
  get goal() { return this.o.goal ?? (this.d <= 1 ? 2500 : this.board.goal); }
  get keg() { return this.d <= 1 ? 15000 : this.board.keg; }
  get supply() { const c = this.cup; return c.max / (c.max / c.flow + SWAP); } // balls a second, thumb down all the time

  // ---------- the player ----------
  aim(x) { this.cup.tx = clamp(x, -REACH, REACH); }
  get pouring() { const c = this.cup; return this.flood > 0 || ((this.hold || c.n < LAST) && this.state !== 'won' && c.n >= 1 && !(c.swap > 0) && !c.lock); }

  // Any step the screen likes; inside, always the same small one.
  update(dt) {
    if (this.over || this.busy) return;
    this.acc += dt;
    while (this.acc > 1e-9 + 2 * DT && !this.over && !this.busy) { this.acc -= 2 * DT; this.tick(); }
  }
  tick() {
    this.t += 2 * DT; const tap = this.hold && !this.held; this.held = this.hold; if (tap && this.cup.lock) this.skip(1);
    this.f.calm = this.state !== 'wave' && this.state !== 'boss'; // the slider keeps its number while you choose
    for (let i = 0; i < 2; i++) { this.tip(); this.f.step(); }
    this.settle(); this.fight(2 * DT); this.shoot(2 * DT); this.course(2 * DT);
  }

  // ---------- the cup: forty balls, then the next one swings in ----------
  tip() {
    const c = this.cup, flood = this.flood > 0;
    c.x += clamp(c.tx - c.x, -26 * DT, 26 * DT);
    if (c.lock && !flood) { if ((c.lockT -= DT) <= 0) this.skip(0); }
    if (c.swap > 0 && !flood) { if ((c.swap -= DT) <= 0) { c.swap = 0; c.n = c.max; this.ev.push({ e: 'cup' }); } return; }
    if (!this.pouring) { if (c.n >= c.max && this.foes.length) this.idle += DT; this.out = 1; return; } // the first ball leaves at once
    this.out += (flood ? FLOODFLOW : c.flow) * DT; if (this.out < 1) return; this.out--;
    if (!this.pour) { this.pour = { id: ++this.pourId, n: 0, out: 0, lost: 0, flood }; this.pours.push(this.pour); this.ev.push({ e: 'pour', flood }); }
    const p = this.pour, big = flood && p.n % 6 >= 6 - (this.d <= 1) - this.rich; // the first barrel anybody breaks has some big ones in it, and so has everybody's at the top of the ladder
    if (!this.f.drop(c.x, p.n, { v: big ? 10 : 1, pour: p.id, wide: flood ? .7 : 0 })) return void this.ev.push({ e: 'drop', refused: 1 });
    if (!flood) c.n--; p.n++; this.poured += big ? 10 : 1; this.ev.push({ e: 'drop', flood });
    if (!flood && c.n < 1) { this.close(); c.swap = c.every; if (this.undo && --this.undo.left < 1) this.undo = null; this.ev.push({ e: 'swap' }); }
  }
  close() { if (this.pour) this.pour.shut = 1; this.pour = null; }
  // A cup is counted once its last ball is down. What the tray shows is always the cup that is landing now.
  settle() {
    const p = this.pours[0]; if (!p?.shut) return;
    for (const b of this.f.balls) if (b.pour === p.id) return;
    this.pours.shift(); this.last = p.out; if (p.flood) this.flooded = Math.max(this.flooded, p.out); else this.best = Math.max(this.best, p.out);
    this.ev.push({ e: 'poured', p });
  }
  get landing() { return this.pours[0]; }
  // What made a cup so good, in a few words: the three gates that added most, from the top down.
  recipe(p) { const L = Object.values(p.by || {}).sort((a, b) => b.all - a.all), top = L[0]?.all || 1; return L.slice(0, 3).filter(q => q.all > top * .08).sort((a, b) => b.y - a.y).map(q => q.w || '×' + q.n + (q.again > q.all * .3 ? ' twice' : '')).join(', '); }
  skip(tap) { const c = this.cup; c.lock--; c.lockT = 1.7; this.ev.push({ e: 'skip', left: c.lock, tap }); if (c.lock <= 0) { c.lock = 0; this.ev.push({ e: 'unlock' }); } }
  listen() {
    const find = b => this.pours.find(p => p.id === b.pour);
    return {
      catch: b => {
        const p = find(b), side = b.x > 0 ? 1 : -1;
        if (this.toll?.on && this.toll.side === side) { if (p) p.lost += b.v; this.lost += b.v; const B = this.boss; if (B && B.fed < B.max * .4) { const k = Math.min(b.v * .3 * this.power, B.max - B.hp); B.hp += k; B.fed += k; } return this.ev.push({ e: 'toll', x: b.x, v: b.v }); }
        if (p) p.out += b.v; this.caught += b.v; if (this.jam) this.jam.p += b.v / (100 * this.pace);
        const w = this.fence, mend = this.board.halves && side > 0 && !this.toll && w.hp < w.max * OVER; // beside a booth, and once the fence is as high as it goes, that half shoots too
        if (mend) w.hp = Math.min(w.max * OVER, w.hp + b.v * MEND / (this.cup.max * this.value * .6));
        else { this.stock += b.v; const q = this.queue.at(-1); if (q && q.k === b.k) q.n += b.v; else this.queue.push({ k: b.k, n: b.v }); }
        this.ev.push({ e: 'catch', id: b.pour, x: b.x, v: b.v, k: b.k, n: p?.out || 0, flood: p?.flood, mend });
        if (p && !p.flood) { this.best = Math.max(this.best, p.out); }
        if (p && !this.starred && p.out >= (p.flood ? this.keg : this.goal)) { this.starred = true; this.ev.push({ e: 'star', flood: p.flood }); }
      },
      lose: b => { const p = find(b); if (p) p.lost += b.v; this.lost += b.v; this.ev.push({ e: 'lost', x: b.x, v: b.v }); },
      gate: (g, b, n) => {
        this.ev.push({ e: 'gate', g, x: b.x, y: b.y, n, v: b.v }); const p = find(b); if (!p || g.bad || n < 2 || g.kind === 'big') return;
        const q = (p.by ||= {})[g.key] ||= { y: g.y, n: 0, all: 0, again: 0 }, more = (n - 1) * b.v; q.n = Math.max(q.n, g.kind === 'split' ? n * 2 : n); q.all += more; if (g.kind !== 'split' && Math.floor(b.used / 4 ** g.i) % 4 > 1) q.again += more;
      },
      spring: (s, b) => this.ev.push({ e: 'spring', s, x: b.x }),
      knock: b => this.ev.push({ e: 'knock', x: b.x, y: b.y }),
      dry: (g, d) => this.ev.push({ e: 'dryer', g, d, n: g.n }),
      stuffed: m => this.ev.push({ e: 'stuffed', side: m.side }),
      spit: b => this.ev.push({ e: 'spit', x: b.x, v: b.v }),
      gear: (g, d) => { this.gears = Math.max(this.gears, g.n); this.ev.push({ e: 'gear', g, d, n: g.n }); },
      pin: (p, b) => this.ev.push({ e: 'pin', p, n: this.f.pins.filter(q => q.lit).length }),
      pins: n => { this.ev.push({ e: 'pins', n }); if (n) for (const b of this.f.balls) { const p = find(b); if (p) ((p.by ||= {}).pins ||= { y: 6.4, w: 'nine pins', all: 0, again: 0 }).all += b.v / 2; } },
      sign: (s, b) => { s.hp -= b.v; s.hit = this.t; this.ev.push({ e: 'signhit', s, x: b.x, y: b.y }); if (s.hp <= 0 && !s.dead) this.unsign(s); },
      sheet: (p, b) => { p.hp -= b.v; p.hit = this.t; this.ev.push({ e: 'read', p, x: b.x, y: b.y }); if (p.hp <= 0) { p.hp = 0; this.ev.push({ e: 'torn', p }); } },
    };
  }
  unsign(s) { s.dead = 1; this.f.signs = this.f.signs.filter(q => q !== s); this.ev.push({ e: 'unsign', s }); }

  // ---------- upstairs: he shoots what you catch, in the order it arrived ----------
  shoot(dt) {
    for (const s of this.shots) { s.t += dt; if (s.t >= s.T) this.land(s); }
    this.shots = this.shots.filter(s => s.t < s.T);
    const j = this.jam; if (j) { // he pulls and pulls. Balls pile up behind the one who is stuck, until they shoot him out
      j.t += dt; j.p += dt / STUCK[1]; if (j.t < STUCK[0] || j.p < 1) return; this.jam = null; this.ev.push({ e: 'unjam', stock: this.stock });
    }
    if (this.stock < 1) { this.gun = 0; this.hat(dt); return; }
    // the fuller the pipe, the harder it comes out
    const rate = clamp(this.stock / 1.8, 9, 3e4); this.rate = rate; this.gun = Math.min(this.gun + rate * dt, rate * .1 + 1);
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
    const can = f => f.boss ? f.st === 'fight' && f.due < bossRoom(f) : f.x < SIGHT && f.due < f.hp, X = f => f.x - (f.boss ? .8 : 0);
    let front = 1e9; for (const f of this.foes) if (can(f)) front = Math.min(front, X(f));
    if (front > 1e8) return null; let n = 0, got = null; this.turn = (this.turn || 0) + 1;
    for (const f of this.foes) if (can(f) && X(f) < front + 1.3) { n++; if (n === 1 || this.turn % n === 0) got = f; }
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
    if (this.state === 'wave') this.feed();
    while (this.q.length && this.q[0].at <= this.t) {
      const g = this.q[0], T = FOES[g.type]; let n = 0; for (const f of this.foes) if (f.type === g.type) n++;
      if (n >= ROOM[g.type]) break; this.q.shift();
      this.foes.push({ id: ++this.ids, type: g.type, lane: g.lane, x: DOOR + (g.back || 0), z: g.z, hp: g.hp, max: g.hp, sp: T.sp * g.pace, r: T.r, size: T.size, bite: T.bite, leap: g.leap, due: 0, fl: 0, ph: (this.ids % 7) * .3 });
    }
    // Lanes: nobody walks through the one in front. The front of every lane bites.
    const L = this.foes; L.sort((a, b) => a.x - b.x || a.id - b.id); const end = this.ends ||= new Float64Array(LANES + 1); end.fill(-99); let bite = 0;
    for (const f of L) {
      f.fl = Math.max(0, f.fl - dt * 7); if (f.boss) continue;
      const stop = Math.max(FENCE + .25 + f.r, f.leap ? -9 : end[f.lane] + (f.type === 'brute' || f.type === 'wreck' ? 1.1 : GAP));
      f.at = f.x <= FENCE + .32 + f.r; f.moving = f.x > stop + .01;
      if (f.moving) f.x = Math.max(stop, f.x - (f.x > SIGHT - .3 ? Math.max(f.sp, 2.5) : f.sp) * dt); if (f.at) bite += f.bite; if (!f.leap) end[f.lane] = f.x; // (leap: over everybody's head)
      if (f.at && f.type === 'wreck' && (f.swing = (f.swing || 0) + dt) > SWING) { f.swing = 0; f.x += BACK; f.hits = (f.hits || 0) + 1; const k = this.d <= 1 && !this.endless ? SMASH1 : SMASH; this.ev.push({ e: 'smash', f, k }); this.gnaw(k, 'wreck'); if (this.over) return; }
      if (f.at && f.type === 'runner' && (f.swing = (f.swing || 0) + dt) > CRASH) { this.ev.push({ e: 'crash', f }); this.pop(f); this.gnaw(FOES.runner.crash, 'fence'); if (this.over) return; }
    }
    if (this.boss) bossStep(this, this.boss, dt);
    if (bite) this.gnaw(bite * dt, 'fence');
    if (this.foes.some(f => f.dead)) this.foes = this.foes.filter(f => !f.dead);
  }
  gnaw(k, why) {
    const w = this.fence; w.hp -= k; w.hit = this.t; w.low = Math.min(w.low, Math.max(0, w.hp) / w.max); this.ev.push({ e: 'gnaw', k });
    if (w.hp <= 0) { w.hp = 0; this.why = why; [this.because, this.advice] = this.reason(why); this.over = -1; this.ev.push({ e: 'end', win: false }); }
  }
  // Why it really went wrong, in one line, and what to do about just that.
  reason(why) {
    let left = 0; for (const f of this.foes) left += f.hp; const all = this.lost + this.caught, n = q => Math.max(1, Math.round(q)).toLocaleString('en-US');
    if (this.idle > this.t * .3) return [`The cup stood full for ${n(this.idle)} seconds`, 'Keep your thumb down, and slide while you pour.'];
    if (all > 60 && this.lost > all * .33) return [`${n(this.lost)} of ${n(all)} balls went into the mouths`, 'Where the dotted line turns pink, the mouths get most of it.'];
    if (this.jam) return ['It fell while a husk was stuck in the gun', 'Pour on: the more lands, the sooner it shoots him out.'];
    const p = this.plan, need = (this.coming - p.stock) / (p.n * BEAT + (p.kind === 'wreck' ? 14 : 5)), made = (this.caught - p.had) / (this.t - p.t); // what the wave took on top of what was in the pipe, from its first to its last at the fence, and what came
    if (!this.boss && made < need * .8) return [`Wave ${this.wave} took ${n(need)} a second. You made ${n(made)}`, this.gears < 6 ? 'Stay on the slider: it climbs from ×3 to ×6.' : 'Ring 1 is where the slider goes next. Pour there as it leaves.'];
    if (why === 'boss') return ['He reached it before you were done with him', 'Pour through your fullest gates while the barrel runs.'];
    if (why === 'wreck') return [`The Wrecker needed ${n(this.foes.find(f => f.type === 'wreck')?.hp || 1)} more balls`, 'He always comes last. Leave one gate alone until you see him.'];
    return [left > this.stock + 1 ? `He was ${n(left - this.stock)} balls short` : 'He could not shoot them fast enough', p.kind === 'run' && p.i >= p.n ? 'Runners come last, and all at once. Have balls in the pipe by then.' : 'Your gates run dry while you pour on them. Move, and they fill up.'];
  }

  // ---------- the horde, cut to size ----------
  // Balls a second that a wave is measured by. A wave past the last one is for endless, which has to end some time.
  par(w = this.wave) { return PAR[clamp(w, 1, 6) - 1] * 1.18 ** Math.max(0, w - 6) * (this.board.par || 1); }
  get pace() { const w = this.wave + (this.state === 'boss'); return this.par(w) * ASK(this.hard) * RISE(this.hard, w) * this.ease * this.climb; }
  get climb() { const w = Math.max(0, this.wave - 3); return this.endless ? Math.min(1, .3 + .15 * this.wave) + .04 * w + .008 * w * w : 1; } // endless begins gently
  get hard() { return this.endless ? Math.max(3, this.d) : this.d; }
  // How many are coming is settled before the first of them shows, and it is said out loud, next to what you make. Nothing you do during the wave changes it.
  start() {
    const w = this.wave++, v = w + 1, easy = this.d <= 1; this.state = 'wave'; const pace = this.pace, own = pace * PUNCH(this.d);
    const kind = this.kind(v), big = kind === 'wreck' && easy && !this.endless, n = big ? 3 : easy ? Math.min(5, 3 + (w > 0) + (w > 2)) : [2, 3, 4, 4, 5][Math.min(w, 4)], lots = Array.from({ length: n - 1 }, (_, i) => pace * (i ? 4.8 : easy || w ? 4 : 3));
    const rush = kind === 'wreck' ? { wreck: own * (big ? WRECK1 : easy ? 8 : WRECK), grunt: own * (big ? 1 : 2.5) } : kind && !easy ? { runner: own * DASH, grunt: own * 2, brute: v > 3 ? own * 2 : 0 } : kind ? { runner: own * REACHES * (v < 3 ? .9 : 1.12), grunt: own * BEHIND, brute: v > 3 ? own * 2 : 0 } : { grunt: own * (easy ? 7.5 : 3.8) };
    this.coming = Math.round(lots.reduce((a, b) => a + b, 0) + Object.values(rush).reduce((a, b) => a + b, 0)); this.plan = { lots, rush, kind, jam: easy && !this.endless && v === 4, n, i: 0, at: this.t, since: this.t - 3.5, crowd: 1, t: this.t, had: this.caught, stock: this.stock };
    this.f.gulp = Math.max(25, GULP * this.value * this.cup.max); this.ev.push({ e: 'wave', n: this.wave, size: this.coming, makes: this.makes, kind, last: !this.endless && this.wave === this.waves });
  }
  // How a wave ends: with runners, or with him who has the ram.
  kind(v) { return v < 2 ? '' : (this.d <= 1 ? v === 5 : v % 2) ? 'wreck' : 'run'; }
  get left() { let n = 0; for (const f of this.foes) if (!f.boss) n += f.hp; for (const g of this.q) n += g.hp; return n; }
  feed() {
    const p = this.plan; if (p.i >= p.n) return; if (this.t < p.at && !(this.left < p.crowd * .3 && this.t > p.since + 1)) return; // never stand about waiting for the next lot
    const last = p.i === p.n - 1, w = this.wave;
    if (last) this.rush(w); else {
      const hp = p.lots[p.i];
      if (w > 2 && p.i % 3 === 2) { const b = Math.min(.5, .12 * w); this.group('brute', hp * b, this.t); this.group('grunt', hp * (1 - b), this.t + .5); }
      else if (w > 1 && p.i % 3 === 1) { this.group('runner', hp * .4, this.t + .4); this.group('grunt', hp * .6, this.t); } else this.group('grunt', hp, this.t);
    }
    this.q.sort((a, b) => a.at - b.at); p.i++; p.since = this.t; p.at = this.t + BEAT; p.crowd = this.left;
  }
  // The moment. The first wave only gets close; after that the front of it gets to the fence, unless you were ready.
  rush(w) {
    const { rush: r, kind, jam } = this.plan, t = this.t; if (jam) { this.jam = { t: 0, p: 0 }; this.ev.push({ e: 'jam' }); } else this.ev.push({ e: 'rush', w, kind });
    if (r.wreck) this.group('wreck', r.wreck, t, { most: 1 });
    if (r.runner) this.group('runner', r.runner, t, jam ? { most: 10, leap: 1 } : { most: 24 }); this.group('grunt', r.grunt, t + (r.wreck ? 1.6 : w < 2 ? 0 : .5));
    if (r.brute) this.group('brute', r.brute, t + 1);
  }
  // A crowd worth hp balls, walking in as a block.
  group(type, hp, at, o = {}) {
    const T = FOES[type], most = type === 'brute' ? 2 : type === 'runner' ? 18 : 60, n = clamp(Math.round(hp / T.hp), 1, o.most || most), each = Math.max(hp / n, T.hp * .6);
    for (let i = 0; i < n; i++) {
      const lane = type === 'wreck' ? 3 : type === 'brute' ? [2, 4][i % 2] : i % LANES, row = type === 'brute' ? i * 1.2 : Math.floor(i / LANES);
      this.q.push({ at: at + (type === 'brute' ? i * .5 : 0), type, lane, back: row * GAP * 1.08 + this.rng.r(0, .16), z: -DEEP + .3 + (lane + .5) * DEEP / LANES + this.rng.r(-.07, .07), hp: each, pace: 1, leap: o.leap });
    }
  }

  // ---------- the shape of a run: wave, choose, place, wave ... him ----------
  course(dt) {
    if (this.flood > 0) { this.flood -= dt; if (this.flood <= 0) { this.flood = 0; this.close(); this.cup.n = this.cup.max; this.cup.swap = 0; if (this.boss) this.ev.push({ e: 'dry' }); } }
    if (this.state === 'rest') { this.rest -= dt; if (this.rest <= 0) { if (this.wave >= this.waves * (this.round + 1)) { this.state = 'boss'; bossIn(this); } else this.start(); } return; }
    if (this.state === 'wave' && this.plan.i >= this.plan.n && !this.foes.length && !this.q.length) { this.state = 'clear'; this.rest = .75;
      this.makes = (this.caught - this.plan.had) / (this.t - this.plan.t); this.undo = null;
      const grew = this.f.sockets.filter(q => q.grow && q.n < GROWN); for (const q of grew) q.n++; this.f.build(); this.ev.push({ e: 'clear', wave: this.wave, grew });
      const w = this.fence, k = Math.min(PATCH(this.d), w.max - w.hp); if (k >= 1 && w.hp < w.max * .66) { w.hp += k; this.ev.push({ e: 'patch', k }); } return; }
    if (this.state === 'clear') { this.rest -= dt; if (this.rest <= 0) this.choose(); }
    if (this.state === 'won') {
      this.rest -= dt; if (this.sale) this.stock = Math.max(0, this.stock - this.sale * dt);
      const full = this.starred && !this.endless && (this.spare || this.stock >= SOLD * SELL); if (full) { this.flood = Math.min(this.flood, 1.5); this.lap = this.flood > 0 ? 0 : (this.lap || 0) + dt; } // nothing more to be had out of the barrel, so a lap of honour and no longer
      if (this.flood > 0 || this.rest > 0 || (this.rest > -9 && this.pours.length && !(full && this.lap > 3.6))) return; // what is still in the air is counted first
      if (!this.endless && !this.spare) { // and what he did not need is sold
        const n = Math.floor(this.stock), coins = Math.min(SOLD, Math.floor(n / SELL)); this.spare = { n, coins }; if (coins) { this.rest = 1.5; this.sale = n / 1.2; this.ev.push({ e: 'sell', n, coins }); return; }
      }
      if (this.endless) { this.round++; this.flood = 0; this.close(); this.cup.n = this.cup.max; this.cup.swap = 0; this.fence.hp = this.fence.max; this.choose(); } else { this.over = 1; this.ev.push({ e: 'end', win: true }); }
    }
  }

  // ---------- one of three, and where to put it ----------
  // An empty ring, or a gate on a gate: a three on a three is a six.
  spots(id) {
    const p = PIECES[id]; if (p.kind === 'cup' || p.kind === 'planks') return [];
    return this.f.sockets.filter(s => (!s.id && !(p.low && s.y > 6) && !(p.still && s.far) && !(p.alone && this.f.sockets.some(q => q.id === id && Math.abs(q.y - s.y) < 1))) || (s.id && p.kind === 'gate' && PIECES[s.id].kind === 'gate' && s.n + p.n <= MOST)).map(s => s.i);
  }
  useful(id) { if (id === 'x2' && !this.endless && this.wave >= this.waves) return false; /* no wave left to grow in */ return this.has(id) && (id === 'cup' ? this.picks > 0 && this.cup.max < 100 : id === 'planks' ? this.picks > 0 && (this.fence.hp < this.fence.max * .75 || (this.endless && this.picks > 3)) : this.spots(id).length > 0); }
  choose() {
    const r = this.rng, pool = Object.keys(PIECES).filter(id => this.useful(id)), out = [];
    const add = id => { if (id && pool.includes(id) && !out.includes(id) && out.length < 3) out.push(id); };
    if (!this.picks) for (const id of ['x3', 'tramp', 'x2']) add(id); // the first choice anybody gets shows what this game is
    if (this.fence.hp < this.fence.max * .45) add('planks');
    add(r.pick(['x2', 'x3', 'x5'].filter(id => pool.includes(id)))); add(r.pick(pool.filter(id => PIECES[id].kind !== 'gate'))); for (const id of r.shuffle([...pool])) add(id);
    this.picks++; this.state = 'pick'; this.undo = null;
    this.offer = { kind: 'piece', title: 'Build your field', sub: this.picks < 2 ? 'Pick one. Then you put it where you like.' : this.wave >= this.waves * (this.round + 1) ? `Next: ${BOSSES[((this.o.boss ?? this.o.region ?? 0) + this.round) % 5].name}` : this.kind(this.wave + 1) === 'wreck' ? 'Next wave: the Wrecker comes last.' : 'Next wave: runners come last.', options: r.shuffle(out).map(id => ({ id, name: PIECES[id].name, text: PIECES[id].text, toy: 'pr_' + id })) };
    this.ev.push({ e: 'offer' });
  }
  take(i) {
    const o = this.offer; if (!o) return; this.offer = null; const id = (o.options[i] || o.options[0]).id, c = this.cup, w = this.fence; this.took = id; this.ev.push({ e: 'took', id });
    if (id === 'cup') { c.max += 30; c.flow += 12; c.n = c.max; c.swap = 0; this.close(); }
    if (id === 'planks') { w.max += 25; w.hp = Math.max(w.hp, w.max); }
    if (id === 'cup' || id === 'planks') { this.ev.push({ e: 'built', id }); return this.go(); }
    const spots = this.spots(id), free = spots.filter(i => !this.f.sockets[i].id);
    this.place = { id, spots, at: -1 }; this.spot(this.fit(id, free.length ? free : spots).i);
  }
  // The best of these places for it: a good one to begin with, wherever it goes in the end.
  fit(id, spots = this.spots(id), n = 7, times) {
    let b = { i: 0, v: -1 }; for (const i of spots) { const q = this.f.sockets[i], was = q.got(); this.set(this.f, i, id); if (PIECES[id].grow) { q.n += clamp((this.waves - this.wave) / 2, 0, 2); this.f.build(); } const v = this.f.worth(n, times); q.put(was); this.f.build(); if (v > b.v) b = { i, v }; }
    return b;
  }
  // Until the cup is empty it can still be moved: only the balls show whether it was a good place.
  back() {
    const u = this.undo; if (!u || this.busy || this.over || this.flood > 0 || this.f.signs.length) return; this.undo = null; this.f.sockets[u.at].put(u.was); this.f.build();
    this.place = { id: u.id, spots: u.spots, at: -1, again: 1 }; this.spot(u.at);
  }
  // It goes straight onto the board, so you see it standing there; until you say so it can still go somewhere else.
  spot(i) {
    const p = this.place; if (!p?.spots.includes(i)) return false; this.lift();
    p.at = i; p.was = this.f.sockets[i].got(); this.set(this.f, i, p.id); return true;
  }
  lift() { const p = this.place; if (p.at < 0) return; this.f.sockets[p.at].put(p.was); p.at = -1; this.f.build(); }
  put() {
    const p = this.place; if (!p) return; this.place = null; this.ev.push({ e: 'built', id: p.id, at: p.at, stacked: !!p.was[0], again: p.again }); this.undo = { id: p.id, spots: p.spots, at: p.at, was: p.was, left: this.cup.n < this.cup.max / 2 ? 2 : 1 };
    if (p.again) this.value = this.f.worth(); else this.go();
  }
  set(f, i, id) { const s = f.sockets[i], p = PIECES[id]; if (s.id) s.n += p.n; else { s.id = id; s.n = p.n || 1; } s.grow = Math.max(s.grow, p.grow || 0); s.fresh = Math.max(s.fresh, p.fresh || 0); f.build(); }
  go() { this.value = this.f.worth(); this.state = 'rest'; this.rest = .5; }

  result() {
    const win = this.over > 0, b = BOSSES[(this.o.boss ?? this.o.region ?? 0) % 5], half = this.fence.low >= .5,  rich = this.starred, N = n => Math.round(n).toLocaleString('en-US');
    return {
      win, stars: win ? 1 + half + rich : 0, wave: this.wave, pops: this.pops, coins: this.coins, because: win ? '' : this.because, tip: win ? '' : this.advice,
      crit: [['Beat ' + b.name, win], ['Never lose half the fence', win && half], [`Make ${N(this.goal)} out of one cup, or ${N(this.keg)} out of the barrel`, win && rich]],
      facts: [{ k: 'pour', t: 'Best cup', v: Math.round(this.best) }, { k: 'flood', t: 'The barrel', v: Math.round(Math.max(this.flooded, ...this.pours.filter(p => p.flood).map(p => p.out))) || null }, ...(win && this.spare?.coins ? [{ k: 'spare', t: 'Left over', v: this.spare.n, s: N(this.spare.n) + ', sold' }] : [])],
      bonus: Math.round((rich ? 8 : 0) + 8 * clamp(this.fence.hp / this.fence.max, 0, 1)) + (win && this.spare?.coins || 0),
    };
  }
}
