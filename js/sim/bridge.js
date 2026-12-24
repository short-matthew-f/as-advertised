// The Bridge: one doll, one lane, three things you want, one place to stand. Rules only; the view turns s.ev into noise.
import { Rng, clamp } from '../core/rng.js';
import { W, WEAPONS, EVO, FOES, ROOM, MAXSHOT, UPS, BOSSES, RUSH, STEPS } from './bridge_data.js';
import { BEATS, makePlan, withTolls, endlessBeat, usesJar, usesPlus } from './bridge_beats.js';
import { bossStep, bossHit, bossLoad, enterBoss } from './bridge_boss.js';
export { W, WEAPONS, EVO, FOES, UPS, BOSSES, RUSH, STEPS } from './bridge_data.js';
export { bridgeBot } from './bridge_bot.js';

// mastery rungs; the rest is there from the start
const LOCKED = new Set(['bounce', 'arc', 'locksmith', 'toy', 'twin', 'recruiter', 'pickgun', 'third']);
// Difficulty. All of it is measured with tools/sim_bridge.mjs places; change one, run that again.
const HARD0 = .97, HARD1 = .06; // how much harder each tier is
const PACE0 = .4, PACE1 = 1.9; // and how much harder a run gets as it goes on
const PLUS = .6; // size of the plus gates
const JAR = 1.35; // how long a jar holds you in one place
// Rush earned per second of popping. Early pops count for more, or the first Rush would come too late to learn from;
// later tiers have more to pop, and two places have less than the rest.
const CH = .075, CH_EARLY = 2.2, CH_BY = { popups: 1.1 }, CH_FIRST = 1.6;
const EASE = .5, EASE_FOR = .42; // the opening is this much of a full one, and grows to full by this far into the run
const MEET = .9, SHARE = .85; // a weaker island than the tier expects is met below what it really has, and only part of every improvement comes back
const BACK = .8; // how much of your extra strength comes back as a bigger flood. 1 would eat every upgrade
const GOAL = 15; // the crew star, per tier
// some rules leave you with more people than others. Star goals have to fit the level
const GOAL_BY = { popups: 1.2, sale: 1.3, finale: 1.3, fine: .95, narrow: .92 };
const GIANT = 5.6, ANGER = 8.5, BITE = .1; // the first level's giant: seconds of steady fire he takes, how much faster pain makes him, his share of the crew
const NARROW = 3.15; // half width while the edges are gone. Everything on an outer lane can still be reached from here.

export class BridgeSim {
  constructor(o) {
    this.o = o; this.d = o.tier; this.rng = new Rng(o.seed); this.twist = o.twist; this.endless = !!o.endless;
    this.power = o.power ?? 1; this.t = 0; this.x = 0; this.tx = 0; this.vx = 0; this.half = W; this.v = 7;
    this.n = Math.max(1, o.start || 1); this.peak = this.n; this.shield = o.shield || 0; this.toy = null; this.ally = 0;
    this.w = { id: 'pea', lv: o.wlv || 1 }; this.up = {}; this.got = [];
    this.foes = []; this.gates = []; this.jars = []; this.logs = []; this.walls = []; this.shots = []; this.shells = []; this.lava = [];
    this.zones = []; this.frost = []; this.bolts = []; this.boards = []; this.cages = []; this.tolls = []; this.q = []; this.ev = [];
    this.ft = 0; this.at = 0; this.over = 0; this.boss = null; this.bosses = 0; this.frozen = 0; this.sluggish = 0; this.owe = 0;
    this.meter = 0; this.rushT = 0; this.rushes = 0; this.stairs = null; this.closest = null; this.closes = 0; this.recruits = 0;
    this.trail = []; this.idle = 0; this.dice = new Rng((o.seed || 0) + 9001);
    this.jarsOpen = 0; this.jarsAll = 0;
    this.pops = 0; this.coins = 0;
    this.lost = 0; this.dist = 0;
    this.wave = 0; this.beat = -1;
    this.beatId = ''; this.side = this.rng.chance(.5) ? 1 : -1;
    this.trialT = 14; this.edgeT = 0; this.offer = null; this.queue = this.twist === 'finale' ? [3] : []; // bosses that come before the real one
    this.arm(); this.plan = this.endless ? [] : o.plan ? withTolls(o.plan) : makePlan(this); this.total = this.plan.length; this.next = 1.2;
    if (this.has('pickgun') && this.d >= 1 && this.twist !== 'demo') this.offerGun();
  }
  has(id) { if (this.o.demo) return false; return !LOCKED.has(id) || !this.o.un || this.o.un.includes(id); }

  // ---------- how strong you are ----------
  // Everything about the gun in your hands, worked out once each time something changes.
  arm() {
    const b = WEAPONS[this.w.id], u = this.up, evolved = !!u[b.evo], g = this.gun = { ...b, ...(evolved ? { n: 0, twin: 0, ...EVO[this.w.id] } : {}), id: this.w.id, evolved };
    if (evolved && this.w.id === 'arc') g.chain = EVO.arc.chain;
    const k = i => u[i] || 0;
    this.tempo = 1 + .3 * k('quick'); this.mul = (1 + .32 * (this.w.lv - 1)) * (1 + .32 * k('heavy')) * this.power;
    // Some upgrades only shine against a crowd. Against one big thing they are worth a little instead of nothing.
    this.solidMul = (1 + .16 * k('split')) * (1 + .12 * k('bounce')) * (1 + .24 * k('burn')) * (1 + .14 * k('chill'));
    this.crowdMul = (1 + .42 * k('split')) * (1 + .3 * k('bounce')) * (1 + .32 * k('burn')) * (1 + .3 * k('chill')) * (1 + .25 * this.ally);
  }
  get unit() { return this.n * this.tempo * this.mul; } // Rush is left out on purpose: it is yours, nothing is sized against it
  get solid() { return this.unit * this.gun.solid * this.solidMul; } // damage a second into one big thing: gates, jars, bosses
  get dps() { return this.unit * this.gun.crowd * this.crowdMul; } // damage a second into a flood
  get lvMul() { return 1 + .32 * (this.w.lv - 1); }
  get radius() { return Math.min(1.9, .3 + .19 * Math.sqrt(Math.min(this.n, 90))); }
  get rushing() { return this.rushT > 0; }

  // ---------- how strong they are ----------
  hpk() { return (1 + this.d * .11) * (this.endless ? 1 + this.wave * .05 : 1); }
  get progress() { return this.endless ? Math.min(1, this.wave / 14) : clamp((this.beat + 1) / Math.max(1, this.total), 0, 1); }
  // the crew star: about what a good run arrives with, measured with the places bench
  goal() {
    return this.d < 1 ? 30 : Math.round((45 + this.d * GOAL) * (GOAL_BY[this.twist] || 1) / 5) * 5;
  }
  // how many people an ordinary run has by now; gates and floods are sized from this
  crewAt(p) {
    const a = 3 + this.d * .35; return a * ((33 + this.d * 10) / a) ** p;
  }
  // What your island lends you is expected to grow with the tiers. If yours has not, you are met where you are:
  // the number on the card is a promise that this can be won. Whatever you have beyond it is pure advantage.
  get island() {
    const t = this.o.tier; return Math.min(1 + .055 * t, MEET * this.power ** SHARE) + .055 * (this.d - t);
  }
  // How many people short of an ordinary start you are. The first gate makes that up, so nobody meets the first flood with two.
  behind() { return this.wave > 1 ? 0 : Math.round(this.crewAt(0) - this.n); }
  // Plus gates follow the crew you have AND the crew you should have, so a bad minute can be mended and a good one does not run away.
  plus(f) { return Math.max(2, Math.round(PLUS * f * Math.sqrt(Math.max(2, this.n) * this.crewAt(this.progress)))); }
  // k seconds of firing, for somebody halfway between who you are and who you ought to be.
  // Only part of what your weapon and upgrades add comes back as a bigger flood (`back`): getting stronger has to feel stronger.
  load(k, solid = false, back = BACK) {
    const base = this.n * 4, gain = (solid ? this.solid * (1 + .28 * this.ally) : this.dps) / this.power / base, p = this.progress, should = 1 + (solid ? 2 : 9) * p;
    const own = base * Math.max(.7, gain) ** back, want = this.crewAt(p) * 4 * Math.min(1, EASE + (1 - EASE) * p / EASE_FOR) * should ** back, m = clamp(.25 + this.d * .025, .25, .5);
    return (want * m + own * (1 - m)) * this.island * k * (this.endless ? 1 + this.wave * .035 + Math.max(0, this.wave - 12) * .05 : 1);
  }
  room(type) {
    let c = ROOM[type]; for (const f of this.foes) if (f.type === type) c--; for (const q of this.q) if (q.type === type) c--; return Math.max(0, c);
  }

  // ---------- putting things on the deck ----------
  horde(x, wd, sec, type = 'grunt', delay = 0) {
    if (this.d < 1 && !this.endless && !this.boss) sec *= this.beat < 1 ? .4 : this.beat < 3 ? .6 : .6; // the very first ones are for learning
    // They come twice, and what stops that is Rush or fire. Nobody has either yet when a run begins.
    if (this.twist === 'renew') sec *= .56 + .18 * Math.min(1, this.progress / EASE_FOR);
    if (this.twist === 'ice') sec *= .9; // half your shots go wide while you slide
    if (this.twist === 'narrow') sec *= .85; // and here there is less room to stand
    const f = FOES[type], hp = f.hp * this.hpk(), want = this.load(sec), room = Math.min(this.room(type), type === 'brute' ? 5 : Math.round(5 + this.n * 1.55), 130);
    if (room < 1) return;
    const cnt = Math.min(room, Math.max(3, Math.round(want / hp))), per = Math.max(want / cnt, hp * .7);
    const rows = Math.max(1, Math.floor(wd / (f.r * 2.05)));
    for (let i = 0; i < cnt; i++) {
      const row = Math.floor(i / rows), c = i % rows, px = x + (c - (rows - 1) / 2) * f.r * 2.05 + this.rng.r(-.12, .12);
      this.q.push({ at: this.t + delay + row * .17 * (f.r / .42), k: 'foe', type, x: clamp(px, -W + .3, W - .3), hp: per });
    }
  }
  gate(x, w, op, val, delay = 0, o = {}) { this.q.push({ at: this.t + delay, k: 'gate', x, w, op, val, ...o }); }
  jar(x, sec, delay = 0) { sec *= this.d < 1 && !this.endless ? .9 : JAR; this.jarsAll++; this.q.push({ at: this.t + delay, k: 'jar', x, sec }); }
  log(delay, y = 46) { this.q.push({ at: this.t + delay, k: 'log', y }); }
  board(side, delay = 0) { this.q.push({ at: this.t + delay, k: 'board', side }); }
  cage(x, sec) { this.q.push({ at: this.t, k: 'cage', x, sec }); }
  booths() { this.tolls.push({ y: 44, opts: this.pickUps() }); this.ev.push({ e: 'toll' }); }

  // Three different upgrades, one per lane. At least one makes the gun better, and none of them is useless from here on.
  pickUps() {
    const r = this.rng, later = this.endless ? ['jar', 'gates'] : this.plan.slice(this.beat + 1), jars = later.filter(usesJar).length, plus = later.filter(usesPlus).length;
    let pool = Object.keys(UPS).filter(u => this.has(u) && !this.up[u] && !(u === 'locksmith' && !jars) && !(u === 'greeter' && plus < 2));
    if (pool.length < 5) pool = Object.keys(UPS).filter(u => this.has(u)); // only in endless mode: everything can be stacked
    const of = k => r.shuffle(pool.filter(u => UPS[u].kind === k)), guns = of('gun'), rest = [...of('crew'), ...of('tool')], key = WEAPONS[this.w.id].evo;
    const out = [], add = u => { if (u && !out.includes(u) && out.length < 3) out.push(u); };
    if (!this.gun.evolved && pool.includes(key) && r.chance(this.w.id === 'pea' ? .4 : .85)) add(key);
    add(guns.find(u => u !== key)); add(r.shuffle(rest)[0]); for (const u of r.shuffle([...rest, ...guns])) add(u);
    return r.shuffle(out).map((id, i) => ({ id, x: (i - 1) * 3.35, w: 3.3, tag: id === key && !this.gun.evolved ? EVO[this.w.id].name : '' }));
  }
  giveUp(id) {
    const was = this.gun.evolved; this.up[id] = (this.up[id] || 0) + 1; this.got.push(id); if (id === 'ally') this.ally++;
    this.arm(); this.ev.push({ e: 'up', id }); if (this.gun.evolved && !was) this.ev.push({ e: 'evolve', w: this.w.id });
  }
  setGun(id, lv = this.w.lv) {
    const was = this.gun.evolved && this.w.id === id; this.w = { id, lv };
    this.arm(); if (this.gun.evolved && !was) this.ev.push({ e: 'evolve', w: id });
  }
  guns() { return Object.keys(WEAPONS).filter(i => i !== 'pea' && this.has(i)); }
  offerGun() {
    const L = this.rng.shuffle(this.guns()).slice(0, 3); // never the Pea Shooter: on this card it would be a trap
    this.offer = { kind: 'gun', title: 'Pick your weapon', options: L.map(id => ({ id, name: WEAPONS[id].name, text: WEAPONS[id].blurb })) };
  }
  take(i) {
    const o = this.offer; if (!o) return; this.offer = null; const q = o.options[i] || o.options[0]; if (o.kind === 'gun') this.setGun(q.id);
  }

  prize() {
    const r = this.rng, first = !this.jarsOpen && !this.jars.length, p = first ? 0 : r.n();
    if (p < .6) {
      if (this.gun.evolved || this.twist === 'demo') return { t: 'level' }; // nothing in a jar may make you weaker
      const ids = this.guns(), key = ids.filter(i => i !== this.w.id && this.up[WEAPONS[i].evo]);
      return { t: 'weapon', id: key.length && r.chance(.7) ? r.pick(key) : r.pick(ids) };
    }
    if (p < .76) return { t: 'crew', n: this.plus(.55) + 3 };
    if (p < .9) return this.has('toy') ? { t: 'toy' } : { t: 'shield', n: this.plus(.5) + 6 };
    return { t: 'ally' };
  }

  // ---------- Rush ----------
  charge(k) {
    if (this.rushT > 0 || this.meter >= 1 || this.over) return;
    this.meter = Math.min(1, this.meter + k * (1 + (this.up.drum || 0))); if (this.meter >= 1) this.ev.push({ e: 'ready' });
  }
  get perPop() {
    const tier = this.o.tier, few = (CH_BY[this.twist] || 1) * (tier < 1 && !this.endless ? CH_FIRST : 1);
    return CH / (HARD0 + tier * HARD1) * (1 + CH_EARLY * (1 - this.progress)) * few;
  }
  startRush() {
    if (this.meter < 1 || this.rushT > 0 || this.over || this.offer) return false;
    this.meter = 0; this.rushes++; this.ev.push({ e: 'rush' });
    if (this.stairs) this.stairs.free = 5; else { this.rushT = RUSH + (this.up.drum ? 1.5 : 0); this.rushL = this.rushT; this.frozen = 0; }
    return true;
  }
  close(gap) { // missed by a hair
    const cm = Math.max(1, Math.round(gap * 12)); this.closes++;
    this.closest = Math.min(this.closest ?? 999, cm); this.charge(.16);
    this.ev.push({ e: 'close', cm });
  }

  // ---------- people come and go ----------
  lose(k, why) {
    if (this.over || k <= 0) return; if (this.rushT > 0) { this.ev.push({ e: 'shrug' }); return; }
    if (this.up.medic) k *= .5 ** this.up.medic;
    this.owe += k; k = Math.floor(this.owe + 1e-6); if (!k) return; this.owe = Math.max(0, this.owe - k); k = Math.min(this.n, k);
    if (this.toy) {
      const s = Math.min(this.toy.hp, k); this.toy.hp -= s;
      this.toy.fl = 1; k -= s;
      if (this.toy.hp <= 0) { this.toy = null; this.ev.push({ e: 'toydead' }); } if (!k) return;
    }
    if (this.shield > 0) { const s = Math.min(this.shield, k); this.shield -= s; k -= s; this.ev.push({ e: 'block', n: s }); if (!k) return; }
    this.n -= k; this.lost += k; this.ev.push({ e: 'lose', n: k, why });
    if (this.n <= 0) { this.n = 0; this.over = -1; this.why = why; this.ev.push({ e: 'end', win: 0 }); }
  }
  gain(k) { this.n = Math.min(999, this.n + k); this.peak = Math.max(this.peak, this.n); }

  // ---------- hitting things ----------
  hurt(f, dmg, how) {
    if (f.dead || f.down > 0) return false;
    if (f.slow > 0 && this.up.chill) dmg *= 1.25;
    f.hp -= dmg; f.fl = Math.max(f.fl, how === 'fire' ? .25 : 1); // fire ticks all the time; flashing white all the time would hide them
    return f.hp > 0 ? false : this.kill(f, how);
  }
  kill(f, how) {
    if (this.twist === 'renew' && !f.again && !f.cage && how !== 'fire' && !this.rushT) {
      f.again = 1; f.down = 1.3; f.hp = f.max * .5; f.burn = 0; this.ev.push({ e: 'down', x: f.x, y: f.y }); return true;
    }
    f.dead = 1; this.pops++; this.ev.push({ e: 'pop', x: f.x, y: f.y, type: f.type, big: f.big, fire: how === 'fire' });
    this.charge(this.perPop * f.max / Math.max(1, this.load(1)));
    if (this.rng.chance(.07)) this.coins++;
    if (this.up.recruiter && ++this.recruits >= 30 / this.up.recruiter) {
      this.recruits = 0; this.gain(1); this.ev.push({ e: 'recruit', x: f.x, y: f.y });
    }
    if (f.burn > 0) for (const o of this.foes) if (!o.dead && o !== f && (o.x - f.x) ** 2 + (o.y - f.y) ** 2 < 1.7) this.ignite(o, f.max * .5);
    if (f.type === 'bomber') this.boom(f.x, f.y, 3, 14 * this.hpk() + this.dps * .3);
    if (f.cage && --f.cage.left <= 0) this.free(f.cage);
    return true;
  }
  ignite(f, total) { if (!f.dead && !(f.burn > 0 && f.burnD > total / 2)) { f.burn = 2; f.burnD = total / 2; } }
  free(c) { if (c.st === 'free') return; c.st = 'free'; c.tm = .9; this.charge(.12); this.ev.push({ e: 'freed', x: c.x, y: c.y, n: c.n }); }
  // A blast has a fixed amount to give: up to `full` people get all of it, a bigger crowd shares. Otherwise area weapons are worth ten of the others.
  blast(x, y, r, dmg, full, how, skip) {
    const L = this.foes.filter(f => !f.dead && !(f.down > 0) && f !== skip && (f.x - x) ** 2 + (f.y - y) ** 2 < (r + f.r) ** 2), d = dmg * Math.min(1, full / (L.length || 1));
    for (const f of L) { this.touch(f, d); this.hurt(f, d, how); }
  }
  boom(x, y, r, dmg) {
    this.ev.push({ e: 'boom', x, y, r }); const r2 = r * r, wide = (r + 1) ** 2;
    for (const f of this.foes) if (!f.dead && (f.x - x) ** 2 + (f.y - y) ** 2 < r2) this.hurt(f, dmg);
    if (this.boss && (this.boss.x - x) ** 2 + (this.boss.y - y) ** 2 < wide) this.hitBoss(dmg * .5);
    for (const j of this.jars) if ((j.x - x) ** 2 + (j.y - y) ** 2 < wide) this.hitJar(j, dmg * .5);
    for (const b of this.boards) if (Math.abs(b.y - y) < r) this.hitBoard(b, dmg);
    if (y < 3 && Math.abs(x - this.x) < r) this.lose(3 + this.n * .05, 'bomb');
  }
  hitBoss(d) { bossHit(this, d); }
  bossDead(b) {
    this.ev.push({ e: 'bossdead', x: b.x, y: b.y });
    for (const f of this.foes) if (!f.dead) { f.dead = 1; this.ev.push({ e: 'pop', x: f.x, y: f.y, type: f.type }); }
    this.foes = [];
    this.q.length = 0;
    this.zones.length = this.logs.length = this.walls.length = this.bolts.length = this.frost.length = this.trail.length = 0;
    for (const g of this.boards) g.tm = 0;
    this.boss = null; this.bosses++; this.coins += 10;
    if (this.endless) { this.next = this.t + 2.4; return; }
    if (this.queue.length) {
      this.queue.shift(); this.gate(this.side * 2.5, 4.8, '+', this.plus(.4), .8);
      this.gate(-this.side * 2.5, 4.8, '+', this.plus(.2), .8); this.plan.push('boss');
      this.total = this.plan.length; this.next = this.t + 7;
      return;
    }
    // the fight is over, and nothing moves from here on but you: whatever is still out there goes now
    this.shots.length = this.shells.length = this.lava.length = 0; this.rushT = this.frozen = 0;
    for (const g of this.gates) if (g.y > 0) this.ev.push({ e: 'swept', x: g.x, y: g.y });
    for (const g of this.boards) this.ev.push({ e: 'adgone', b: g });
    this.gates.length = this.tolls.length = this.jars.length = this.cages.length = this.boards.length = 0;
    this.foot = this.n; this.stairs = { t: -2.1, i: 0, left: [], free: 0, cost: stairCosts(this.goal()), done: 0 }; this.ev.push({ e: 'stairs' });
  }
  hitJar(j, d) {
    if (j.dead) return; j.hp -= d * (1 + .6 * (this.up.locksmith || 0)); j.fl = 1;
    if (j.hp > 0) { if (this.rng.chance(.08)) this.ev.push({ e: 'crack', j }); return; }
    j.dead = 1; this.jarsOpen++; this.charge(.12); const p = j.prize;
    // it evolved while the jar was on its way
    if (p.t === 'weapon' && this.gun.evolved && this.w.id !== p.id && !this.up[WEAPONS[p.id].evo]) p.t = 'level';
    this.ev.push({ e: 'jar', j });
    if (p.t === 'level') this.setGun(this.w.id, this.w.lv + 1);
    if (p.t === 'weapon') this.setGun(p.id, this.w.id === p.id ? this.w.lv + 1 : this.w.lv);
    if (p.t === 'crew') this.gain(p.n);
    if (p.t === 'ally') { this.ally++; this.arm(); }
    if (p.t === 'shield') this.shield += p.n;
    if (p.t === 'toy') { const hp = this.plus(.8) + 10; this.toy = { hp: (this.toy?.hp || 0) + hp, max: (this.toy?.hp || 0) + hp, fl: 0 }; }
  }
  // Any red gate reaches zero in about 1.7 seconds of steady fire, however big the crew. Rush does it twice as fast.
  hitGate(g, d) {
    if (g.op === '×' || (!g.grow && g.op !== '-')) return false;
    g.acc = (g.acc || 0) + d; g.top ??= Math.max(12, this.plus(.75));
    const need = Math.max(.05, Math.min(this.solid * .085, g.v0 < 0 ? this.solid * 1.7 / -g.v0 : 1e9));
    while (g.acc >= need && (g.op === '-' || g.val < g.top)) { // the cap is for pluses. A minus can always be shot away
      g.acc -= need; g.val++; g.fl = 1; if (g.op === '-') { g.val -= 2; if (g.val <= 0) { g.op = '+'; g.val = 1; g.grow = 1; } }
    }
    return true;
  }
  hitBoard(b, d) {
    if (b.dead || b.drop > 0) return; b.hp -= d; b.fl = 1; if (b.hp > 0) return;
    b.dead = 1; this.coins += 2; this.charge(.2); this.ev.push({ e: 'adclosed', b });
  }

  // ---------- firing ----------
  shot(o) { if (this.shots.length < MAXSHOT) this.shots.push({ vx: 0, p: 1, r: 0, hit: null, end: 44, w: this.gun.id, ...o }); }
  fire(dt) {
    if (this.frozen > 0) { this.frozen -= dt; return; }
    const w = this.gun; this.ft -= dt * this.tempo * (this.rushT > 0 ? 2 : 1);
    if (this.ft <= 0) {
      this.ft = Math.max(this.ft + 1 / w.rate, 0); const R = this.radius, all = this.n * w.dmg * this.mul, r = this.rng, sp = w.sp;
      const at = (dx, a, d, o) => this.shot({ x: this.x + dx, y: r.r(0, .8), vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, d, ...o });
      const row = (B, f) => { for (let i = 0; i < B; i++) f(B === 1 ? 0 : ((i + .5) / B - .5) * 2 * R * .92, all / B); };
      if (w.arc) this.lob(all, w.splash, false, w.lava ? 3 : 1);
      else if (w.pole) at(0, 0, all, { r: R + .8, p: w.pierce, pole: 1 });
      // only the middle note reaches a gate far away, so it does most of that work
      else if (w.choir) for (const a of [-.17, 0, .17]) at(0, a, all, { r: .75 + R * .35, p: w.pierce, note: 1, firm: a ? .5 : 2 });
      else if (w.ball) row(Math.min(this.n, 3), (dx, d) => at(dx, 0, d, { r: w.r, blast: w.blast, ball: 1 }));
      else if (w.storm) row(Math.min(this.n, 4), (dx, d) => at(dx + r.r(-.6, .6), r.r(-.12, .12), d, { blast: w.blast, flake: 1 }));
      else if (w.n) {
        row(Math.min(this.n, 4), (dx, d) => {
          for (let k = 0; k < w.n; k++) {
            const u = (k / (w.n - 1) - .5) * 2; // -1 to 1 across the fan, crowded in the middle
            at(dx, Math.sign(u) * Math.abs(u) ** 1.7 * w.fan, d, { end: w.range, paper: w.paper, p: 2 });
          }
        });
      }
      else if (w.twin) row(Math.min(this.n, 8), (dx, d) => { at(dx - w.twin, 0, d, { p: 2 }); at(dx + w.twin, 0, d, { p: 2 }); });
      else row(Math.min(this.n, w.pierce ? 5 : 9), (dx, d) => at(dx + r.r(-.08, .08), 0, d, { p: w.pierce || 1 }));
      this.ev.push({ e: 'fire', w: w.id });
    }
    if (this.ally) {
      this.at -= dt * (this.rushT > 0 ? 2 : 1); if (this.at <= 0) { this.at = 1.5 / this.ally; this.lob(this.unit * 4 * .4, 2.2, true); }
    }
  }
  // A shell picks the nearest thing in front of the crew that is worth a shell. Everything that can be shot has to be in this list.
  lob(d, r, ally, shells = 1) {
    let best = null, bd = 1e9, drift = 0; const reach = ally ? 9 : this.radius + 1.3;
    const see = (o, x, y, k = 1, dr = 0) => {
      const dx = Math.abs(x - this.x); if (y < (ally ? 3 : 1) || y > 34 || dx > reach) return;
      const s = (y + dx * 2) * k; if (s < bd) { bd = s; best = o; drift = dr; }
    };
    for (const f of this.foes) if (!f.dead && !(f.down > 0)) see(f, f.x, f.y);
    // it slides in and parks at 13
    for (const j of this.jars) if (!j.dead) see(j, j.x, j.y, .9, j.y > 13 ? Math.min(this.v * 1.5, (j.y - 13) / .45) : 0);
    for (const b of this.boards) if (!b.dead && !(b.drop > 0)) see({ x: b.xx, y: b.y }, b.xx, b.y, .8);
    if (this.boss) see(this.boss, this.boss.x, this.boss.y);
    if (!ally) for (const g of this.gates) if ((g.op === '-' || (g.grow && g.val < (g.top ?? 1e9))) && g.y > 2 && g.y < 34 && Math.abs(g.x - this.x) < g.w / 2) {
      // gates come with the deck: without this every shell lands behind them
      const s = g.y * .8;
      if (s < bd && !(best && best.y < 7)) { bd = s; best = g; drift = this.v; }
    }
    if (!best) { if (ally) return; best = { x: this.x, y: 24, sp: 0 }; }
    const fl = .3 + best.y * .009, x = best.w ? this.x : best.x, y = Math.max(1, best.y - (drift || best.sp || 0) * fl);
    for (let i = 0; i < shells; i++) {
      const a = shells > 1 ? (i - 1) * 2.1 : 0;
      this.shells.push({ ally, x0: this.x, x: clamp(x + a, -W, W), y: y + (i === 1 ? 0 : 1.6 * (shells > 1)), t: -i * .06, T: fl, d: shells > 1 ? d / 2 : d, r, lava: !ally && this.gun.lava });
    }
    this.ev.push({ e: 'fire', w: 'mortar' });
  }
  land(s) {
    this.ev.push({ e: 'boom', x: s.x, y: s.y, r: s.r, small: 1 });
    const near = (x, y, m) => Math.abs(x - s.x) < s.r + m && Math.abs(y - s.y) < s.r + m;
    this.blast(s.x, s.y, s.r - .4, s.d * .8, s.lava ? 4 : 5, this.up.burn ? 'fire' : '');
    if (!s.ally) for (const g of this.gates) if (near(this.x, g.y, 0) && Math.abs(g.x - s.x) < g.w / 2 + .3) this.hitGate(g, s.d * this.solidMul);
    for (const j of this.jars) if (!j.dead && near(j.x, j.y, 0)) this.hitJar(j, s.d * this.solidMul);
    for (const b of this.boards) if (!b.dead && near(b.xx, b.y, 0)) this.hitBoard(b, s.d);
    if (this.boss && near(this.boss.x, this.boss.y, 1)) this.hitBoss(s.d * this.solidMul);
    if (s.lava && !this.stairs) this.lava.push({ x: s.x, y: s.y, r: s.r * .8, t: 2.6, d: s.d * .16 });
  }
  // What an upgrade does to anyone who is hit.
  touch(f, d) {
    if (this.gun.slow) f.slow = Math.max(f.slow, this.gun.slow);
    if (this.up.chill) f.slow = Math.max(f.slow, 1); if (this.up.burn) this.ignite(f, d * .55 * this.up.burn);
  }
  chain(f, d, n) {
    let from = f; const seen = new Set([f]), reach = this.gun.evolved ? 16 : 9;
    for (let k = 0; k < n; k++) {
      let b = null, bd = reach;
      for (const o of this.foes) {
        if (o.dead || o.down > 0 || seen.has(o)) continue; const q = (o.x - from.x) ** 2 + (o.y - from.y) ** 2; if (q < bd) { bd = q; b = o; }
      }
      if (!b) break; seen.add(b);
      this.ev.push({ e: 'zap', a: { x: from.x, y: from.y }, b: { x: b.x, y: b.y } }); this.touch(b, d);
      this.hurt(b, d); from = b;
      d *= .87;
    }
  }
  spent(s, f) { // a shot has just hit somebody: split it, or let it skip on
    if (s.kid) return;
    if (this.up.split)
      for (const a of [-.55, .55])
        this.shot({ x: s.x, y: s.y, vx: Math.sin(a) * 34, vy: Math.cos(a) * 34, d: s.d * .32 * this.up.split, hit: new Set([f]), end: s.y + 7, kid: 1, w: s.w });
    if (this.up.bounce && s.p <= 0) {
      let b = null, bd = 30;
      for (const o of this.foes) {
        if (o.dead || o === f || o.down > 0) continue; const q = (o.x - f.x) ** 2 + (o.y - f.y) ** 2; if (q < bd) { bd = q; b = o; }
      }
      if (b) {
        const l = Math.sqrt(bd) || 1;
        this.shot({ x: f.x, y: f.y, vx: (b.x - f.x) / l * 38, vy: (b.y - f.y) / l * 38, d: s.d * .6 * this.up.bounce, hit: new Set([f]), end: 44, life: .22, kid: 1, w: s.w });
      }
    }
  }
  fly(dt) {
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; if (s.life != null && (s.life -= dt) < 0) s.dead = 1;
      if (s.dead || s.y > s.end || s.y < -1 || Math.abs(s.x) > W + 1.4) { s.dead = 1; continue; }
      const back = Math.min(s.y, s.y - s.vy * dt) - .3, top = Math.max(s.y, s.y - s.vy * dt), r = s.r;
      // an advert stops everything except on its X
      for (const b of this.boards) if (!b.dead && !(b.drop > 0) && top > b.y - .25 && back < b.y + .25 && Math.abs(s.x - b.x) < b.w / 2 + r) {
        const on = Math.abs(s.x - b.xx) < 1 + r; this.hitBoard(b, s.d * (on ? 1 : .06));
        s.dead = 1; this.ev.push({ e: 'adhit', on, x: s.x, y: b.y });
        break;
      }
      if (s.dead) continue;
      for (const f of this.foes) {
        if (f.dead || f.down > 0 || f.y > top + f.r + r * .3 || f.y < back - f.r || Math.abs(f.x - s.x) > f.r + .16 + r || s.hit?.has(f)) continue;
        this.touch(f, s.d); this.hurt(f, s.d);
        if (s.blast) this.blast(f.x, f.y, s.blast, s.d * .6, s.flake ? 3 : 5, '', f);
        if (this.gun.chain && !s.kid) this.chain(f, s.d * .6, this.gun.chain);
        s.p--; if (s.pole) s.d *= .85; this.spent(s, f); if (s.p <= 0) { s.dead = 1; break; } (s.hit ||= new Set()).add(f);
      }
      // a pole ploughs on through
      if (s.dead) continue;
      const solid = s.d * (s.firm || 1) * (s.kid ? 1 : this.solidMul), once = o => {
        if (!s.pole) { s.dead = 1; return true; } if (s.hit?.has(o)) return false; (s.hit ||= new Set()).add(o); return true;
      };
      for (const j of this.jars) if (!j.dead && top > j.y - .9 && back < j.y + .9 && Math.abs(s.x - j.x) < 1.25 + r) {
        if (once(j)) this.hitJar(j, solid);
        if (s.dead) break;
      }
      if (s.dead) continue; const b = this.boss;
      if (b && top > b.y - 1 && back < b.y + 1.2 && Math.abs(s.x - b.x) < 1.9 + r) {
        if (once(b)) this.hitBoss(solid); if (this.over || this.stairs) return; if (s.dead) continue;
      }
      for (const g of this.gates) if (top > g.y - .2 && back < g.y + .2 && Math.abs(s.x - g.x) < g.w / 2 + r * .5 && (g.op === '-' || g.grow)) {
        if (once(g)) this.hitGate(g, solid);
        if (s.dead) break;
      }
    }
    this.shots = this.shots.filter(s => !s.dead);
    for (const s of this.shells) { s.t += dt; if (s.t >= s.T) { s.dead = 1; this.land(s); if (this.over || this.stairs) return; } }
    this.shells = this.shells.filter(s => !s.dead);
    for (const l of this.lava) {
      l.t -= dt; l.y -= this.v * .7 * dt;
      for (const f of this.foes) if (!f.dead && !(f.down > 0) && (f.x - l.x) ** 2 + (f.y - l.y) ** 2 < l.r * l.r) this.hurt(f, l.d * dt, 'fire');
    }
    this.lava = this.lava.filter(l => l.t > 0 && l.y > 1.5);
    if (this.gun.storm && !(this.frozen > 0)) for (const f of this.foes) if (f.y < 22 && Math.abs(f.x - this.x) < 4.5) f.slow = Math.max(f.slow, .3);
  }

  // ---------- arriving ----------
  spawn(s) {
    // off: each heads for its own bit of your crowd, so a flood stays a flood
    if (s.k === 'foe')
      this.foes.push({ type: s.type, x: s.x, y: 46, hp: s.hp, max: s.hp, r: FOES[s.type].r, sp: FOES[s.type].sp, slow: 0, burn: 0, fl: 0, ph: this.rng.r(0, 9), off: this.rng.r(-1, 1) });
    if (s.k === 'giant') { // the first level's one fright: sized on your own fire, so he falls close to you, but he falls
      const hp = this.solid * GIANT;
      this.foes.push({ type: 'brute', big: 1, x: s.x, y: 46, hp, max: hp, r: 1.2, sp: 5.6, slow: 0, burn: 0, fl: 0, ph: 0, off: 0 });
      this.ev.push({ e: 'big' });
    }
    if (s.k === 'gate') {
      if (s.small) s.val = Math.max(s.val, Math.round(this.n / 26));
      this.gates.push({ x: s.x, w: s.w, op: s.op, val: s.val, y: s.y ?? 46, small: s.small, grow: s.grow, wrap: s.wrap, pair: s.pair, v0: s.op === '-' ? -s.val : s.val, fl: 0 });
    }
    if (s.k === 'jar') {
      // half of it is always "this many seconds of YOUR fire"
      const hp = Math.max(6, this.load(s.sec * .5, true) + this.solid / this.power * s.sec * .4), up = this.twist === 'sale' ? 2 : 1;
      this.jars.push({ x: s.x, y: 46, hp: hp * up, max: hp * up, base: hp, prize: this.prize(), tm: 11 + 5 * Math.min(1, this.up.locksmith || 0), fl: 0 });
    }
    if (s.k === 'log') {
      const m = Math.min(3.2, this.half - 1.9); this.logs.push({ y: s.y, gap: this.rng.r(-m, m), gw: 3.6 - Math.min(.9, this.d * .07) });
    }
    if (s.k === 'board') {
      if (this.boards.some(b => !b.dead && Math.sign(b.x) === s.side)) return; const x = s.side * 2.5, xx = x + this.rng.pick([-1.7, 1.7]);
      const hp = this.solid / this.power * .8;
      this.boards.push({ x, w: 5, y: 9.5, xx, hp, max: hp, tm: 9, drop: .5, fl: 0, ad: this.rng.i(0, 3) });
      this.ev.push({ e: 'popup', x });
    }
    if (s.k === 'cage') {
      const hp = this.load(s.sec, true) / 4, c = { x: s.x, x0: s.x, y: 46, tm: 8.5, n: this.plus(.55), left: 4, st: 'in', t: 0 }; this.cages.push(c);
      for (const [ox, oy] of [[-1.15, -.8], [1.15, -.8], [-1.15, .9], [1.15, .9]])
        this.foes.push({ type: 'hauler', x: c.x + ox, y: 46 + oy, ox, oy, cage: c, hp, max: hp, r: .5, sp: 0, slow: 0, burn: 0, fl: 0, ph: this.rng.r(0, 9) });
      this.ev.push({ e: 'cage' });
    }
  }

  // ---------- time ----------
  update(dt) { const k = Math.ceil(dt / .021); for (let i = 0; i < k && !this.over; i++) this.step(dt / k); }
  step(dt) {
    if (this.over || this.offer) return; this.t += dt; if (this.stairs) return this.climb(dt);
    if (this.rushT > 0) { this.rushT -= dt; if (this.rushT <= 0) { this.rushT = 0; this.ev.push({ e: 'calm' }); } }
    this.v = 7 + (this.rushT > 0 ? 2.5 : 0); this.dist += this.v * dt; this.move(dt); this.beats(dt); this.twists(dt);
    for (let i = 0; i < this.q.length;) {
      if (this.q[i].at <= this.t) { const s = this.q[i]; this.q[i] = this.q[this.q.length - 1]; this.q.pop(); this.spawn(s); } else i++;
    }
    this.fire(dt); this.walkThrough(dt); this.sprinkle(dt);
    this.fly(dt); if (this.over || this.stairs) return;
    this.dodge(dt); if (this.over) return;
    this.crowd(dt); if (this.over) return;
    if (this.boss) bossStep(this, dt); this.foes = this.foes.filter(f => !f.dead && f.y > -7);
  }
  move(dt) {
    const lim = this.half - this.radius * .55, to = clamp(this.tx, -lim, lim), x0 = this.x;
    if (this.sluggish > 0) this.sluggish -= dt;
    if (this.twist === 'ice') {
      this.vx += (clamp((to - this.x) * 24, -70, 70) - this.vx * 3.3) * dt; this.x += this.vx * dt;
      if (Math.abs(this.x) > lim) { this.x = clamp(this.x, -lim, lim); this.vx *= -.3; } return;
    }
    const m = (this.sluggish > 0 ? 6.5 : 15) * dt; this.x += clamp(to - this.x, -m, m);
    this.vx += ((this.x - x0) / dt - this.vx) * Math.min(1, dt * 9);
  }
  beats() {
    const gates = () => this.gates.some(g => g.y > -1) || this.q.some(q => q.k === 'gate');
    if (this.waiting) { if (!gates()) { const b = this.waiting; this.waiting = null; this.begin(b); } return; }
    if (this.t < this.next || (this.boss && !this.boss.visit)) return;
    let b; this.beat++;
    if (this.endless) { this.wave++; this.d = this.o.tier + this.wave * .22; b = endlessBeat(this); } else b = this.plan[this.beat];
    if (!BEATS[b]) return;
    // He never walks in while a gate is on its way to you: his card would cover it. He is sized now, so waiting costs you nothing.
    if ((b === 'boss' || b === 'visit') && gates()) { this.waiting = b; this.sized = bossLoad(this); } else this.begin(b);
  }
  begin(b) {
    this.side = this.rng.chance(.68) ? -this.side : this.side;
    const n = Math.max(this.n, 2), c = { r: this.rng, d: this.d, n, side: this.side, hard: this.hard };
    this.beatId = b; this.ev.push({ e: 'beat', b });
    const len = BEATS[b](this, c); if (len < 1e8) this.next = this.t + len;
    if (this.twist === 'popups' && !this.o.demo) {
      const where = { stream: -this.side, jar: this.side, flood: -this.side, signature: -this.side, elite: -this.side }[b];
      if (where) this.board(where, b === 'jar' ? .4 : 1.2);
    }
    if (this.twist === 'narrow' && ['flood', 'stream', 'elite', 'bombs', 'jar', 'rush', 'signature'].includes(b) && this.edgeT <= 0) this.edgeT = 9.6;
  }
  // a run gets harder as well as a sea
  get hard() {
    return (this.o.plan ? .62 : this.d < 2 && !this.endless ? .86 : 1) * (HARD0 + this.d * HARD1) * (PACE0 + .5 * this.progress + PACE1 * this.progress ** 2);
  }
  twists(dt) {
    if (this.twist === 'narrow') { // shake for 1.8 s, gone for 6, back again
      if (this.boss && this.edgeT <= 0 && this.boss.st === 'fight' && (this.edgeW = (this.edgeW || 0) + dt) > 7) { this.edgeT = 9.6; this.edgeW = 0; }
      const was = this.half;
      if (this.edgeT > 0) { if (this.edgeT === 9.6) this.ev.push({ e: 'edgewarn' }); this.edgeT -= dt; }
      this.half = this.edgeT > 1.6 && this.edgeT < 7.8 ? NARROW : W;
      if (was > this.half) {
        const out = Math.abs(this.x) + this.radius * .8 - this.half; this.ev.push({ e: 'edge' });
        if (out > 0) this.lose(Math.max(1, this.n * clamp(out / (this.radius * 1.6), .05, 1) * .4), 'edge'); else if (out > -.5) this.close(-out);
      }
    }
    if (this.twist === 'demo') {
      this.trialT -= dt;
      if (this.trialT <= 0) {
        this.trialT = 14; const L = ['pea', ...this.guns()], i = L.indexOf(this.w.id);
        this.trials = (this.trials || 0) + 1;
        this.setGun(L[(i + 1 + this.rng.i(0, L.length - 2)) % L.length], this.w.lv + (this.trials % 2));
        this.ev.push({ e: 'trial', w: this.w.id });
      }
    }
    if (this.twist === 'fine') for (const g of this.gates) if (g.pair && !g.swapped && g.y < 17) {
      const o = this.gates.find(q => q !== g && q.pair === g.pair); g.swapped = 1;
      if (o) {
        o.swapped = 1; for (const k of ['op', 'val', 'v0', 'grow', 'acc', 'top']) [g[k], o[k]] = [o[k], g[k]]; this.ev.push({ e: 'swap', y: g.y });
      }
    }
  }
  // what a plus really gives you now. Its sign says the same number
  worth(g, luck = 0) { return Math.round(g.val * (this.rushT > 0 ? 2 : 1) * (1 + .5 * (this.up.greeter || 0)) + luck); }
  walkThrough(dt) { // gates and booths
    for (const g of this.gates) {
      g.fl = Math.max(0, g.fl - dt * 6); const py = g.y;
      g.y -= this.v * dt; if (!(py > 0 && g.y <= 0)) continue;
      // Touching a plus that stands alone with the edge of the crowd is enough. Of two side by side, your middle decides.
      const lone = g.op === '+' && g.val > 0 && !this.gates.some(o => o !== g && Math.abs(o.y - g.y) < 1);
      if (Math.abs(this.x - g.x) > g.w / 2 + Math.max(.15, lone ? this.radius * .8 : 0)) continue;
      g.used = 1; const b = this.n; let twice = 0;
      if (g.op === '×') this.gain(this.n * (g.val - 1));
      // a gate can gut you but never finish you: you cannot always go round
      else if (g.op === '-' || g.val < 0) this.lose(Math.min(Math.abs(g.val), this.n - 1), 'gate');
      else {
        twice = this.rushT > 0;
        this.gain(this.worth(g, g.small && this.up.greeter ? this.rng.n() * .5 - .25 : 0));
        this.charge(g.small ? .012 : .05);
      }
      this.ev.push({ e: 'gate', x: g.x, good: this.n >= b, d: this.n - b, small: g.small, twice, op: g.op });
    }
    this.gates = this.gates.filter(g => g.y > -6 && !g.used);
    for (const t of this.tolls) {
      t.y -= 6 * dt;
      if (t.y <= 0 && !t.used) {
        const o = t.opts.reduce((a, b) => Math.abs(b.x - this.x) < Math.abs(a.x - this.x) ? b : a);
        t.used = o.id; this.giveUp(o.id);
      }
    }
    this.tolls = this.tolls.filter(t => t.y > -7);
  }
  // ---------- an empty road ----------
  // Between two beats there can be five seconds with nothing to do. A line of coins drops in: something to steer for, worth next to nothing.
  // It leads towards the better gate if one is coming. It has its own dice, so nothing else about a run changes.
  sprinkle(dt) {
    if (this.o.demo) return; // the advert at the very start stays exactly as it was
    const R = this.radius;
    for (const c of this.trail) {
      c.y -= this.v * dt; c.t += dt; if (c.t < .3 || Math.abs(c.y) > R || Math.abs(c.x - this.x) > R + .5) continue;
      c.got = 1; this.coins += .3; this.ev.push({ e: 'coin', x: c.x, y: c.y, i: c.i });
    }
    if (this.trail.length) this.trail = this.trail.filter(c => !c.got && c.y > -6);
    const here = q => q.y > 0 && q.y < 30, busy = this.boss || this.jars.length || this.boards.length || this.cages.length || this.foes.some(here) || this.gates.some(here) || this.logs.some(here) || this.tolls.some(here);
    this.idle = busy ? 0 : this.idle + dt; if (this.idle < .3 || this.trail.length) return;
    const best = this.gates.filter(g => g.y > 0 && g.op !== '-' && g.val > 0).sort((a, b) => b.val - a.val)[0], to = best ? clamp(best.x, -3, 3) : (this.dice.chance(.5) ? 1 : -1) * this.dice.r(1.6, 3);
    for (let i = 0; i < 7; i++) { const u = i / 6; this.trail.push({ i, t: -i * .06, x: this.x + (to - this.x) * u * u * (3 - 2 * u), y: 13 + i * 1.7 }); }
    this.ev.push({ e: 'trail' });
  }
  dodge(dt) { // everything you get out of the way of
    const R = this.radius;
    for (const j of this.jars) { // jars park just out of reach, then slide away
      j.fl = Math.max(0, j.fl - dt * 8);
      if (j.y > 13) j.y = Math.max(13, j.y - this.v * 1.5 * dt);
      else if ((j.tm -= dt) < 0) {
        j.y -= this.v * dt; if (j.y < 1.2 && Math.abs(j.x - this.x) < R + .9 && !j.bump) { j.bump = 1; this.lose(2 + this.n * .12, 'jar'); }
      }
      else if (this.twist === 'sale' && j.hp > j.base * .3) {
        const c = j.base * .17 * dt; j.hp = Math.max(j.base * .3, j.hp - c); j.price = Math.max(.3, (j.price ?? 2) - .17 * dt);
      }
    }
    this.jars = this.jars.filter(j => { if (j.y < -5 && !j.dead) this.ev.push({ e: 'missed', j }); return !j.dead && j.y > -5; });
    for (const l of this.logs) {
      const p = l.y; l.y -= 9.5 * dt; if (!(p > 0 && l.y <= 0)) continue; const over = Math.abs(this.x - l.gap) + R * .75 - l.gw / 2;
      if (over > 0) this.lose(Math.max(1, this.n * clamp(over / (R * 1.5), .05, 1) * .5), 'log'); else if (over > -.22) this.close(-over); else this.ev.push({ e: 'dodge' });
    }
    this.logs = this.logs.filter(l => l.y > -8);
    for (const z of this.zones) {
      // the Algorithm aims at where you are going to be, then commits
      z.t += dt;
      if (z.track > 0 && z.t > 0) { z.track -= dt; z.x = clamp(this.x + this.vx * .5, -3.6, 3.6); } if (z.t < z.T || z.hit) continue;
      z.hit = 1; this.ev.push({ e: 'slam', z }); const gap = Math.abs(this.x - z.x) - z.w / 2 - R * .55;
      if (gap < 0) this.lose(z.soft ? Math.min(this.n - 1, this.n * .3) : Math.max(2, this.n * (z.k || .3)), 'slam'); else if (gap < .55) this.close(gap);
    }
    this.zones = this.zones.filter(z => z.t < z.T + .25);
    for (const b of this.boards) {
      b.fl = Math.max(0, b.fl - dt * 6);
      if (b.drop > 0) b.drop -= dt; else if ((b.tm -= dt) <= 0 && !b.dead) { b.dead = 1; this.ev.push({ e: 'adgone', b }); }
    }
    this.boards = this.boards.filter(b => !b.dead);
    for (const c of this.cages) {
      c.t += dt;
      if (c.st === 'in') {
        c.y -= 11 * dt; if (c.y <= 15) c.st = 'stay';
      } else if (c.st === 'stay') {
        if ((c.tm -= dt) < 0) c.st = 'away';
      } else if (c.st === 'away') {
        c.y += 9 * dt;
        if (c.y > 47) {
          c.st = 'gone'; this.ev.push({ e: 'taken' });
          for (const f of this.foes) if (f.cage === c) f.dead = 1;
        }
      } else if (c.st === 'free' && (c.tm -= dt) < 0) {
        c.st = 'gone'; this.gain(c.n); this.ev.push({ e: 'joined', n: c.n });
      }
      if (c.st !== 'free') c.x = clamp(c.x0 + Math.sin(c.t * .8) * 1.9, -3.4, 3.4);
    }
    this.cages = this.cages.filter(c => c.st !== 'gone');
  }
  crowd(dt) { // the flood itself
    const R = this.radius, rush = this.rushT > 0, front = R * .8 + (this.toy ? 1.7 : 0) + (rush ? .8 : 0), wide = R + (this.toy ? .5 : 0) + (rush ? .5 : 0);
    for (const f of this.foes) {
      if (f.dead) continue; f.fl = Math.max(0, f.fl - dt * 8);
      if (f.down > 0) {
        f.down -= dt; f.y -= 1.5 * dt; if (f.down <= 0) this.ev.push({ e: 'getup', x: f.x, y: f.y }); if (f.y > .5) continue; f.down = 0;
      }
      if (f.burn > 0) { f.burn -= dt; this.hurt(f, f.burnD * dt, 'fire'); if (f.dead) continue; }
      if (f.slow > 0) f.slow -= dt;
      if (f.cage) { f.x = f.cage.x + f.ox; f.y = f.cage.y + f.oy; continue; }
      if (f.big) f.sp = 4.4 + ANGER * (1 - f.hp / f.max); // the more it hurts, the faster he comes: close for a good shot, slow for a poor one
      f.y -= f.sp * (f.slow > 0 ? .5 : 1) * dt;
      if (f.y < 17) f.x += clamp(this.x + f.off * (R + .5) - f.x, -1, 1) * (f.type === 'runner' ? 3.2 : 1.9) * (f.slow > 0 ? .6 : 1) * dt;
      if (!(f.y < front + f.r && f.y > -front - .5 && Math.abs(f.x - this.x) < wide + f.r)) continue;
      if (rush) { this.kill(f, 'rush'); this.ev.push({ e: 'trample', x: f.x, y: f.y }); continue; }
      f.dead = 1; this.ev.push({ e: 'clash', x: f.x, y: Math.max(.2, f.y), type: f.type });
      if (f.type === 'bomber') this.lose(3 + this.n * .06, 'bomb');
      else if (f.big) this.lose(Math.min(this.n - 1, 2 + this.n * BITE), 'giant'); // he takes a bite, never the lot
      else this.lose(FOES[f.type].bite * Math.max(.75, this.n / 140) * (1 + this.d * .02), f.type);
      if (this.over) return;
    }
  }
  startBoss(o = {}) { enterBoss(this, o); }

  // ---------- the stairs: whoever is left buys coins with company ----------
  climb(dt) {
    const c = this.stairs; c.t += dt; this.x += clamp(-this.x, -5 * dt, 5 * dt); this.tx = this.x; // up the middle
    if (c.done) { if (c.t > 1.5) { this.over = 1; this.ev.push({ e: 'end', win: 1 }); } return; }
    if (c.t < 0) return; const cost = c.free > 0 ? 0 : c.cost[c.i];
    if (c.i >= STEPS || this.n - cost < 1) { c.done = 1; c.t = 0; this.ev.push({ e: 'top', i: c.i, mult: this.mult }); return; }
    c.t -= Math.max(.15, .32 - c.i * .012); if (c.free > 0) c.free--;
    this.n -= cost; c.left.push(cost);
    c.i++; this.ev.push({ e: 'stair', i: c.i, n: cost, whole: c.i % 5 === 0 });
  }
  get mult() { return 1 + .2 * (this.stairs?.i || 0); }
  need(step) { let k = 1; for (let i = 0; i < step; i++) k += this.stairs.cost[i]; return k; } // people it takes to stand on that step

  result() {
    const win = this.over > 0, n = this.foot ?? this.n, goal = this.goal(), jars = this.jarsOpen >= this.jarsAll, steps = this.stairs?.i || 0;
    const facts = [{ k: 'peak', t: 'Biggest crowd', v: this.peak }];
    if (steps) facts.push({ k: 'stairs', t: 'Stairs', v: steps, s: '×' + this.mult.toFixed(1) + (steps < STEPS ? ' (×5 takes ' + this.need(STEPS) + ')' : '') });
    if (this.closest != null) facts.push({ k: 'close', t: 'Closest call', v: this.closest, s: this.closest + ' cm', low: 1 });
    return {
      win, n, peak: this.peak, jars: this.jarsOpen, jarsAll: this.jarsAll, stars: win ? 1 + (jars ? 1 : 0) + (n >= goal ? 1 : 0) : 0,
      crit: [['Reach the far side', win], ['Open every jar (' + this.jarsOpen + ' of ' + this.jarsAll + ')', jars], ['Reach the stairs with ' + goal + ' or more (' + n + ')', n >= goal]],
      pops: this.pops, coins: this.coins, why: this.why, wave: this.wave, dist: Math.round(this.dist), rushes: this.rushes, bonus: win ? Math.round(3 + 22 * steps / STEPS) : 0, facts,
    };
  }
}
// The first steps cost a person or two, the last ones a dozen. Reaching the star goal exactly gets you a bit past the middle.
function stairCosts(goal) {
  const tot = goal * 2.1, sum = STEPS * 8 + STEPS * (STEPS + 1) / 2;
  return Array.from({ length: STEPS }, (_, i) => Math.max(1, Math.round(tot * (9 + i) / sum)));
}
