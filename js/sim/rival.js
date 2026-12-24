// Island battles. Two crews, one seam, two flags.
// Hold the button to gather your crew round you, let go to Charge the way you face.
// Stand on a square with more people than them and it becomes yours, buildings and all.
// Their flag stays locked until about half their land is gone.
import { Rng, clamp } from '../core/rng.js';
import { Field, CELL, growIsland, dock } from './rival_field.js';
import { FOE, FROM, SHARE, TACTICS, CAPTAIN, HARD, E, K, EASE, LATE, GOAL, FEWER, BLAME, odds, helpers, foeCount, facing } from './rival_data.js';
import { TWIST } from './rival_twists.js';
import { CAPT } from './rival_caps.js';
export { rivalBot } from './rival_bot.js';
export { CELL, growIsland, dock, foeCount, odds, facing };

export const STEP = 1 / 60;   // the rules always move in these steps, whatever the screen does
export const RAM = .5;        // seconds until the islands meet
export const REACH = 4.4;     // how far round you a Charge picks people up
const ROUT = 9;               // seconds they keep away after a last stand
const REST = 14;              // and this long before anybody new comes to help them
const FALL = [34, 15, 6];     // seconds your own flag stands at the very least, however many are at it: while you have people, after, and once it is lost
const LAST = 120;             // seconds until nobody else turns up, on either side
const SHOCK = 5.5;            // seconds their people stand empty-handed when the owner goes down
const MOST = 3;               // people one cannonball can take. Whoever would be the fourth gets away with a bruise
const NEAR = 7, NEAR_BIG = 5.5; // how far from you your people will go for somebody, and for the big one
const CALLS = 3;              // how often people can be called up from home
const size = lv => 1 + (lv - 1) * .34;
export const radius = u => u.boss ? u.r : .32 * size(u.lv);
const people = u => 2 ** (Math.min(u.lv, 5) - 1);
const hyp = Math.hypot;

export class RivalSim {
  // o.mine / o.theirs: [{ x, y, b? }] in shared grid coordinates, already touching. b = { t: 'cannon', l: 1 }
  constructor(o) {
    this.o = o; this.d = o.tier; this.r = this.rng = new Rng(o.seed);
    this.power = o.power ?? 1; this.foe = o.foe || 1; this.twist = o.twist;
    // the first one is fun for everybody, however early they sail at it
    if (this.d < 1) { this.foe = Math.min(this.foe, 1.25); this.power = Math.max(this.power, .9); }
    this.capI = CAPTAIN[o.twist] ?? (o.cap ? o.region ?? 0 : -1);
    this.isCap = this.capI >= 0;
    this.foe *= this.isCap ? EASE[this.capI] : LATE[this.twist] || 1;
    // how they size you up: 1 for a usual crew of this tier, less for a smaller one
    const w = this.odds = odds({ ...o, power: this.power });
    this.foe *= w ** FEWER.foe(this.d, this.twist); this.few = w ** FEWER.n; this.big = w ** FEWER.big;
    this.un = o.un ? new Set(o.un) : null;
    this.t = 0; this.acc = 0; this.over = 0; this.ev = []; this.offer = null; this.nid = 1; this.chId = 0;
    this.units = []; this.by = new Map(); this.balls = []; this.arrows = []; this.slams = []; this.props = [];
    this.tac = {}; this.picks = 0; this.asleep = 0; this.stood = 0; this.rout = 0;
    this.learnt = o.learnt || 0; this.good = 0; this.goodT = 0; this.why = ''; // Charges that hit something: ever, and today
    this.calls = 0; this.low = 0; this.doomed = 0; this.closed = false;
    this.st = { pops: 0, merges: 0, flips: 0, best: 0, sea: 0, earned: 0, broke: 0, down: 0, lost: 0, by: {} }; // by: how many people each kind of trouble took
    this.f = new Field(o.mine, o.theirs);
    this.setLand(); this.setFlags(); this.setHero(); this.setCrew();
    this.rule = TWIST[o.twist] || {}; this.cap = this.isCap ? CAPT[this.capI] : null;
    this.setFoes(); this.count();
    this.rule.setup?.(this); this.cap?.setup?.(this);
    for (const u of this.units) u.born = 0;
    this.count(); this.unlock(true);
    this.first = this.d > 1 || this.isCap; // a tactic to pick, once the dust of the crash has settled
  }
  get keeper() { return this.isCap || !!this.rule?.keeper; } // the flag also needs the big one beaten
  has(id) { return this.un ? this.un.has(id) : true; }

  // ---------- setting up ----------
  setLand() {
    const F = this.f, d = this.d, sum = {}; this.sum = sum;
    for (const q of F.sq) if (q.b && q.home === 0) sum[q.b.t] = (sum[q.b.t] || 0) + E[q.b.l];
    const k = t => Math.sqrt(sum[t] || 0);
    // the whole island helps, however far back a building stands, but each kind only up to a point
    this.help = { ram: Math.min(.5, .16 * k('sail')), heal: Math.min(.05, .016 * k('mess')), ...helpers(F.sq.filter(q => !q.home)), wall: Math.min(.5, .14 * k('mason')) };
    this.helpT = 15; this.waveT = 16;
    this.squares = [...F.mine, ...F.theirs]; this.goal = F.theirs.length;
    for (const q of this.squares) { q.at = this.r.r(1.5, 3); q.tt = this.r.r(4, 9); }
    // guns further back can still reach the fight; only the three nearest bother
    const back = F.sq.filter(q => q.zone === 'back' && q.b?.t === 'cannon');
    back.sort((a, b) => hyp(a.x - F.sx, a.y - F.sy) - hyp(b.x - F.sx, b.y - F.sy));
    this.shore = back.slice(0, 3); for (const q of this.shore) q.at = this.r.r(3, 6);
    // enough to matter, not all of it
    const n = this.goal; this.need = Math.max(1, Math.round(n * (this.isCap ? .6 : .7)));
    this.flipT = d < 1 ? 2.4 : 4.8;
  }
  setFlags() {
    const d = this.d, F = this.f, hp1 = this.big * HARD.push(d) * (this.isCap || this.twist === 'one' ? 6 : d < 1 ? 4 : 8 * K.flag), hp0 = 220 + d * 60;
    this.flags = [{ x: F.f0.x * CELL, y: F.f0.y * CELL, hp: hp0, max: hp0, fl: 0 }, { x: F.f1.x * CELL, y: F.f1.y * CELL, hp: hp1, max: hp1, fl: 0 }];
    this.locked = true; this.opened = false; this.give = 0;
  }
  setHero() {
    const p = this.power, q = this.f.start, hp = 125 * (.6 + .4 * p) * (1 + this.d * .05);
    this.h = { x: q.x * CELL, y: q.y * CELL, hp, max: hp, dmg: 8 * p ** .8, at: 0, face: Math.PI / 2, dead: 0, fl: 0, sp: 5.4, walk: 0, inv: 1, mx: 0, my: 0, mv: 0, held: false, ch: 0, cx: 0, cy: 1, aim: 0, aimT: 0 };
    this.rally = 0; this.was = false; this.full = 0;
  }
  setCrew() {
    const n0 = this.n0 = clamp(Math.round(this.o.crew || 4), 4, 60), S = this.f.mine.filter(q => q !== this.f.f0 || this.f.mine.length < 2);
    let left = n0; const slots = Math.min(28, n0);
    for (let i = 0; i < slots; i++) {
      const q = S[i % S.length], two = left > slots - i;
      this.crew(q.x * CELL + this.r.r(-1.3, 1.3), q.y * CELL + this.r.r(-1.3, 1.3), two ? 2 : 1); left -= two ? 2 : 1;
    }
    // dojos and practice turn some of them into veterans
    const v = this.help.vets + (this.has('veterans') ? 2 : 0);
    for (const u of this.units.filter(u => u.lv < 3).slice(0, v)) this.grow(u, u.lv + 1);
  }
  setFoes() {
    const d = this.d, F = this.f, n = foeCount(d, this.twist, this.isCap, this.odds), f1 = this.flags[1];
    this.foeCap = Math.round(clamp(n * .8, 6, 32)); this.n1 = n;
    const S = F.theirs;
    if (this.twist !== 'one') for (let i = 0; i < n; i++) {
      const q = S[i % S.length], kind = this.twist === 'idle' ? 'idle' : this.kind(i), lv = this.lv(kind);
      const u = this.enemy(kind, lv, q.x * CELL + this.r.r(-1.4, 1.4), q.y * CELL + this.r.r(-1.4, 1.4));
      u.post = q.i; u.push = i % 5 < 2 ? 1 : 0;
    }
    if (this.o.captain !== false) { this.boss(f1.x + (this.f.at(f1.x + 1.3, f1.y) ? 1.3 : 0), f1.y - .9); }
  }
  // the owner of the island: a big one who stands by the flag. Captains are bigger, and have their own tricks
  boss(x, y) {
    const d = this.d;
    const u = this.enemy('boss', 3, x, y); u.boss = 1; u.r = this.isCap ? .95 : .75;
    u.hp = u.max = HARD.push(d) * (this.isCap ? 8.8 * K.cap : d < 1 ? 2 : 8.5 * K.boss) * this.foe * this.big;
    u.dmg = HARD.dmg(d) * 2.1 * this.foe * this.big;
    u.post = this.f.f1.i;
    this.bossId = u.id; this.slT = 5; return u;
  }
  lv(kind) { return this.rule.lv ? this.rule.lv(this, kind) : kind === 'brute' ? (this.d > 7 && this.r.chance(.3) ? 3 : 2) : 1; }
  kind(i) {
    const d = this.d; let q = this.r.n();
    for (const k in SHARE) { if (d < FROM[k]) continue; if (q < SHARE[k]) return k; q -= SHARE[k]; }
    return 'grunt';
  }
  crew(x, y, lv = 1) {
    const hp = 30 * 2.35 ** (lv - 1) * this.power ** .6 * (this.o.crewHp || 1) * (this.tac.lunch ? 1.34 : 1), dmg = 6 * 2.12 ** (lv - 1) * this.power ** .6 * (this.o.crewDmg || 1);
    return this.unit(0, 'crew', lv, x, y, hp, dmg, 3.1);
  }
  enemy(kind, lv, x, y) {
    const d = this.d, K = FOE[kind], hp = HARD.hp(d) * 2.15 ** (lv - 1) * K.hp * this.foe, dmg = HARD.dmg(d) * 1.95 ** (lv - 1) * K.dmg * this.foe;
    const u = this.unit(1, kind, lv, x, y, hp, dmg, K.sp); u.sh = K.shield ? 1 : 0; this.meet(kind); return u;
  }
  unit(side, kind, lv, x, y, hp, dmg, sp) {
    const u = { id: this.nid++, side, kind, lv, x, y, hp, max: hp, dmg, sp, at: this.r.r(0, .6), ti: this.r.r(0, .3), tk: 0, tid: 0, face: side ? -Math.PI / 2 : Math.PI / 2, fl: 0, ph: this.r.r(0, 9), mv: 0, lun: 0, born: 1, kx: 0, ky: 0, stun: 0, ch: 0, cx: 0, cy: 0, cg: 0, hitc: 0, hb: 0, sh: 0, slp: 0, boss: 0, r: 0, post: -1, push: 0, fuse: 0, dead: 0, ox: this.r.r(-1.1, 1.1), oy: this.r.r(-1.1, 1.1) };
    this.f.keep(u); this.units.push(u); this.by.set(u.id, u); return u;
  }
  grow(u, lv) { const fr = u.hp / u.max, n = this.crew(u.x, u.y, lv); n.hp = n.max * fr; n.born = u.born; this.drop(u); return n; }
  drop(u) { u.dead = 1; this.by.delete(u.id); }
  meet(kind) { if (FROM[kind] && kind !== 'brute' && !(this.met ||= {})[kind]) { this.met[kind] = 1; this.ev.push({ e: 'meet', kind }); } }
  get bossU() { return this.by.get(this.bossId); }

  // ---------- tactics: one of three ----------
  // on the later islands a second one, once a third of the land that opens their flag is yours. Only after a quiet second: never with
  // the button down, in a Charge or a fight, and never when the flag is about to open. No such second, no second tactic
  halfway() {
    const h = this.h; if (this.half || this.d < 5 || this.isCap || this.opened || this.doomed) return false;
    // a square that is half gold counts as taken: it will be in a second or two
    const togo = this.f.theirs.reduce((n, q) => n - (q.side && q.cap > .5 ? 1 : 0), this.need - this.taken); if (this.taken * 3 < this.need || togo < 2) return false;
    if (h.held || this.was || h.ch > 0 || h.dead > 0 || this.last && !this.last.done) return false;
    return !this.units.some(u => u.side && !u.dead && !u.slp && hyp(u.x - h.x, u.y - h.y) < 4);
  }
  deal(title, sub) {
    const pool = Object.keys(TACTICS).filter(k => !this.tac[k] && !(k === 'bombard' && this.bossDown) && (!TACTICS[k].need || this.has(k)));
    if (pool.length < 3) return;
    const ids = this.r.shuffle(pool).slice(0, 3);
    this.offer = { title, sub, options: ids.map(id => ({ id, name: TACTICS[id].name, text: TACTICS[id].text, toy: 'rv_' + id })) };
  }
  take(i) {
    const q = this.offer?.options[i]; if (!q) return; this.offer = null; this.learn(q.id);
  }
  learn(id) {
    this.tac[id] = 1; this.picks++; const F = this.f, s = F.start;
    if (id === 'lunch') for (const u of this.units) if (!u.side) { u.max *= 1.34; u.hp *= 1.34; }
    if (id === 'crowbar') { // works on both flags
      this.need = Math.max(1, this.need - (this.need > 4 ? 2 : 1));
      for (const f of this.flags) { f.hp *= .65; f.max *= .65; }
    }
    if (id === 'decoy') this.decoyT = 0;
    if (id === 'bombard') this.shellT = 3;
    if (id === 'ambush') {
      const q = F.theirs.filter(q => q !== F.f1).sort((a, b) => b.y - a.y)[0] || F.f1;
      for (let i = 0; i < 6; i++) {
        const u = this.crew(q.x * CELL + this.r.r(-1.3, 1.3), q.y * CELL + this.r.r(-1.3, 1.3), this.d > 6 ? 2 : 1); u.stun = 0;
      }
      this.ev.push({ e: 'land', x: q.x * CELL, y: q.y * CELL });
    }
    this.ev.push({ e: 'tactic', id, x: s.x * CELL, y: s.y * CELL });
  }

  // ---------- the clock ----------
  update(dt) {
    if (this.over || this.offer) return;
    this.acc += dt;
    while (this.acc >= STEP - 1e-9) { this.acc -= STEP; this.step(STEP); if (this.over || this.offer) { this.acc = 0; return; } }
  }
  step(dt) {
    if (this.rew) return this.cap.rewinding(this, dt);
    const before = this.t; this.t += dt; this.n = (this.n || 0) + 1;
    const h = this.h; h.fl = Math.max(0, h.fl - dt * 6); h.inv = Math.max(0, h.inv - dt);
    if (before < RAM && this.t >= RAM) this.crash();
    // The first thing a new player does is press the button. He sees his first Charge through before any cards come, and they
    // never come over a thumb that is holding. Somebody who presses nothing gets them after a few seconds
    const idle = !this.h.held && !this.was && this.h.ch <= 0, ready = this.learnt > 1 || (idle && (this.went || this.t > RAM + 5));
    if (this.first && this.t > RAM + .8 && ready) {
      this.first = false;
      this.deal('Choose a tactic', 'It lasts the whole battle.');
      if (this.offer) return;
    }
    this.calmT = this.halfway() ? (this.calmT || 0) + dt : 0;
    if (this.calmT > .7) { this.half = 1; this.deal('A second tactic', 'You keep the first one too.'); if (this.offer) return; }
    this.hero(dt); this.hold(dt);
    if (this.t >= RAM) { for (const u of this.units) if (!u.dead) this.act(u, dt); if (this.over) return; }
    this.shove(); this.impacts();
    this.shots(dt); if (this.over) return;
    if (this.n % 6 === 0) this.presence(.1);
    this.buildings(dt); this.tricks(dt);
    this.rule.step?.(this, dt); this.cap?.step?.(this, dt); if (this.over) return;
    this.stages();
    for (const f of this.flags) f.fl = Math.max(0, f.fl - dt * 5);
    const own = this.flags[0]; this.give = Math.min(own.max / 30, this.give + own.max / (FALL[this.doomed ? 2 : this.alone ? 1 : 0] * (this.tac.crowbar ? .8 : 1)) * dt);
    if (this.units.some(u => u.dead)) this.units = this.units.filter(u => !u.dead);
    if (this.props.some(p => p.dead)) this.props = this.props.filter(p => !p.dead);
    if (this.d > 0 && !this.stood && this.t > RAM && this.left() <= Math.max(1, Math.round(this.n0 * .1))) this.lastStand();
    this.alone = this.doomed > 0 || !this.units.some(u => !u.side); // then all of them come for your flag. Only when that falls is it over
    this.fate(dt);
    if (!this.closed && this.t > LAST && this.d > 0) { this.closed = true; this.due = []; this.ev.push({ e: 'closed' }); }
    if (this.closed && this.locked && !this.units.some(u => u.side)) { this.need = this.taken; this.unlock(); } // nobody left to stop you
  }
  // everybody has turned out once, and again there is next to nobody left: then it is lost, and it does not drag on
  fate(dt) {
    if (this.doomed) { this.hitFlag(0, this.flags[0].max); return; }
    if (!this.stood || this.t < this.stood + 5) return;
    const us = this.left(), them = this.awake();
    // a handful against three times as many: that is what no hope looks like. Next to nobody left counts for more
    const lost = us < this.n0 * .2 && them >= Math.max(3, us * 3);
    this.low = lost ? this.low + dt * (us <= Math.max(1, this.n0 * .1) ? 1.5 : 1) : Math.max(0, this.low - dt * 2);
    if (this.low > 8.5) { this.doomed = this.t; this.ev.push({ e: 'doomed' }); }
  }
  awake() { return this.units.reduce((n, u) => n + (u.side && !u.slp && !u.dead && !u.ball ? 1 : 0), 0); }
  // How many more of them there can be: as many as the land they hold will feed, and never more than the job needs.
  // Five, and three for every two of you: whoever is few is met by few
  room() {
    const held = this.squares.reduce((n, q) => n + q.side, 0) / this.goal, due = (this.due || []).reduce((n, w) => n + w.n, 0);
    // by the land they hold, but never an empty island for a big crew, and never a flood against a small one
    const n = Math.max(this.foeCap * clamp(.25 + .75 * held, .35, 1.2), Math.min(this.foeCap, this.left() * .45));
    return Math.round(Math.min(n, 5 + 1.6 * this.left())) - this.awake() - due;
  }
  // the islands meet: whoever stands at the edge is thrown back
  crash() {
    const F = this.f, x = F.sx * CELL, y = F.sy * CELL, k = this.help.ram; let n = 0;
    for (const u of this.units) if (u.side) {
      const q = hyp(u.x - x, u.y - y); if (q > 6.5 + k * 6) continue;
      u.ky += 3 + (6 + k * 8) * (1 - q / 11); u.stun = Math.max(u.stun, .7 + k * 2); if (!u.boss) u.hp -= u.max * (.12 + k * .7); n++;
      if (u.hp <= 0) this.pop(u);
    }
    this.ev.push({ e: 'ram', n, k, x, y });
  }

  // ---------- you ----------
  hero(dt) {
    const h = this.h;
    if (h.dead > 0) {
      h.dead -= dt; h.held = false;
      if (h.dead <= 0) {
        const q = this.f.f0; h.x = q.x * CELL; h.y = q.y * CELL; h.hp = h.max; h.inv = 2.5; h.dead = 0; this.ev.push({ e: 'back', x: h.x, y: h.y });
      }
      return;
    }
    const m = Math.min(1, hyp(h.mx || 0, h.my || 0));
    if (h.ch > 0) { // you lead the Charge
      h.ch -= dt; const s = 11.5 * dt; h.x += h.cx * s; h.y += h.cy * s; h.walk += s; h.mv = 1; h.rest = 0; this.f.keep(h); h.inv = Math.max(h.inv, .15);
      if (h.ch <= 0) this.bring();
    } else {
      h.mv = m; h.rest = m > .1 ? 0 : (h.rest || 0) + dt; // how long you have been standing
      if (m > .05) {
        const sp = h.sp * (h.held ? .72 : 1);
        h.x += h.mx * sp * dt;
        h.y += h.my * sp * dt;
        h.walk += dt * sp * m;
        h.face = Math.atan2(h.my, h.mx);
        this.f.keep(h);
      }
    }
    h.hp = Math.min(h.max, h.hp + dt * h.max * .025);
    h.at -= dt; h.aimT = Math.max(0, h.aimT - dt);
    if (h.at <= 0 && !this.quiet() && this.t > RAM) {
      let b = null, bd = 6.2 ** 2;
      for (const u of this.units) if (u.side && !u.dead && !u.slp && !this.stone(u)) {
        const q = (u.x - h.x) ** 2 + (u.y - h.y) ** 2; if (q < bd) { bd = q; b = { tk: 1, tid: u.id, x: u.x, y: u.y }; }
      }
      if (!b) for (const p of this.props) if (p.foe && hyp(p.x - h.x, p.y - h.y) < 5.5) b = { tk: 5, tid: p.id, x: p.x, y: p.y };
      const f = this.flags[1]; if (!b && !this.locked && this.d > 0 && hyp(f.x - h.x, f.y - h.y) < 5.5) b = { tk: 3, tid: 1, x: f.x, y: f.y };
      if (b) {
        h.at = .42;
        this.arrows.push({ x: h.x, y: h.y, side: 0, tk: b.tk, tid: b.tid, d: h.dmg, tx: b.x, ty: b.y });
        h.aim = Math.atan2(b.y - h.y, b.x - h.x);
        h.aimT = .3;
        this.ev.push({ e: 'shoot' });
      }
    }
  }
  // the cardboard you keeps up with you: after a Charge it stands in front of you again
  bring() {
    const h = this.h, p = this.tac.decoy && this.props.find(p => p.k === 'decoy' && !p.dead); if (!p || hyp(p.x - h.x, p.y - h.y) < 4) return;
    p.x = h.x + h.cx * 2; p.y = h.y + h.cy * 2; this.f.keep(p); this.ev.push({ e: 'decoy', x: p.x, y: p.y });
  }
  get gatherT() { return (this.has('fast') ? .66 : .85) * (this.tac.drum ? .67 : 1); }
  hold(dt) {
    const h = this.h, on = h.held && h.dead <= 0 && h.ch <= 0;
    if (on) {
      if (!this.was) this.ev.push({ e: 'gather' });
      const b = this.rally; this.rally = Math.min(1, this.rally + dt / this.gatherT);
      if (b < 1 && this.rally >= 1) { this.ev.push({ e: 'full' }); this.mt = .12; this.stragglers(); }
      if (this.rally >= 1) { this.full += dt; this.mt -= dt; if (this.mt <= 0) this.mt = this.merge() ? .2 : .1; }
    } else if (this.was && h.dead <= 0 && this.rally >= 1) { if (this.ahead()) this.charge(); else this.ev.push({ e: 'ease' }); }
    if (!on) { this.rally = 0; this.full = 0; }
    this.was = on;
  }
  // a full gather is heard a long way off: when most of your crew is gone, a few more turn up
  stragglers() {
    if (!this.callable() || this.left() >= this.n0 * .5) return;
    this.strT = this.t + 6 + 3 * ++this.calls; const f = this.f.f0, n = 2 + Math.floor(this.d / 4);
    for (let i = 0; i < n; i++) this.crew(f.x * CELL + this.r.r(-1.2, 1.2), f.y * CELL + this.r.r(-1.2, 1.2), this.d > 7 ? 2 : 1);
    this.ev.push({ e: 'help', side: 0, x: f.x * CELL, y: f.y * CELL, n, call: 1 });
  }
  callable() { return this.d > 0 && !this.closed && !this.doomed && this.calls < CALLS && this.t >= (this.strT || 0); }
  // ---------- learning the one move that matters ----------
  // Hold, keep holding, face them, let go: the next of these for somebody who does not Charge yet, or has stopped. '' when
  // there is nothing to teach. One place for the words at the button and for the bot that is new to it. why: what it is for
  lesson() {
    const h = this.h; this.why = '';
    if (this.over || this.offer || this.rew || this.doomed || this.t < RAM + .6 || h.dead > 0 || h.ch > 0) return '';
    if (this.left() <= Math.max(2, this.n0 * .2) && this.callable()) this.why = 'call'; else this.why = this.unsure();
    if (!this.why) return '';
    return !h.held ? 'hold' : this.rally < 1 ? 'keep' : this.why === 'call' ? '' : this.ahead() ? 'go' : 'face';
  }
  unsure() {
    const h = this.h, B = this.bossU, near = (o, R) => hyp(o.x - h.x, o.y - h.y) < R;
    if (B?.ball && !this.locked) return B.bound == null && !B.stir ? 'kevin' : ''; // nothing else will bring this flag down
    if (!this.left()) return '';
    if (!this.locked && near(this.flags[1], 9) && this.t - this.goodT > 8) return 'flag';
    const n = this.units.reduce((n, u) => n + (u.side && !u.dead && !u.ball && !this.stone(u) && near(u, 9) ? (u.boss ? 2 : 1) : 0), 0);
    if (n < 2) return '';
    if (this.d < 5 && this.learnt + this.good < 2) return 'foe';
    // he knows, or did it once by accident: not once today and people are going down, or not for a good while and it shows
    const gone = 1 - this.left() / this.n0; return this.good ? (this.t - this.goodT > 16 && gone > .35 ? 'foe' : '') : this.t > 14 || gone > .15 ? 'foe' : '';
  }
  // once in a battle, when next to nobody of your crew is left: everybody on your island turns out, and they are thrown back
  lastStand() {
    this.stood = this.t; const h = this.h, f = this.f.f0, x = f.x * CELL, y = f.y * CELL, n = Math.round(4 + 1.6 * this.d); // as many for a small crew as for a big one
    for (const u of this.units) if (u.side && !u.slp) {
      const q = Math.min(hyp(u.x - x, u.y - y), h.dead > 0 ? 99 : hyp(u.x - h.x, u.y - h.y)); u.stun = Math.max(u.stun, u.boss ? .6 : 1.6);
      if (q < 9 && !u.boss) { const a = Math.atan2(u.y - y, u.x - x), v = 9 * (1 - q / 12); u.kx += Math.cos(a) * v; u.ky += Math.sin(a) * v; }
    }
    for (let left = n; left > 0;) { const two = this.d > 3 && left > 1; this.crew(x + this.r.r(-1.7, 1.7), y + this.r.r(-1.7, 1.7), two ? 2 : 1); left -= two ? 2 : 1; }
    if (h.dead > .4) h.dead = .4;
    this.rout = this.t + ROUT; this.waveT = Math.max(this.waveT, REST); this.rest = this.t + REST;
    const B = this.bossU; if (B?.lone) this.rule.fall(this, B);
    this.ev.push({ e: 'stand', n, x, y });
  }
  near(R) { const h = this.h; return this.units.filter(u => !u.side && !u.dead && hyp(u.x - h.x, u.y - h.y) < R); }
  merge() {
    const top = this.has('titan') ? 5 : 4, c = this.near(3.3).filter(u => u.lv < top);
    for (let lv = 1; lv < top; lv++) {
      const s = c.filter(u => u.lv === lv); if (s.length < 2) continue;
      const [a, b] = s, fr = (a.hp / a.max + b.hp / b.max) / 2; this.drop(a); this.drop(b);
      const u = this.crew((a.x + b.x) / 2, (a.y + b.y) / 2, lv + 1); u.hp = u.max * Math.min(1, fr + .25); u.ti = 0;
      this.st.merges++; this.ev.push({ e: 'merge', x: u.x, y: u.y, lv: lv + 1 }); return true;
    }
    return false;
  }
  // where a Charge would go: the stick, or the way you face, leaning a little towards a crowd
  aimDir() {
    const h = this.h, m = hyp(h.mx, h.my), a = m > .2 ? Math.atan2(h.my, h.mx) : h.face; let sx = Math.cos(a) * 2.2, sy = Math.sin(a) * 2.2;
    for (const u of this.units) if (u.side && !u.dead) {
      const dx = u.x - h.x, dy = u.y - h.y, q = hyp(dx, dy); if (q > 9.5 || q < .1) continue;
      const c = (dx * Math.cos(a) + dy * Math.sin(a)) / q; if (c > .82) { const w = (u.boss ? 2 : 1) * .5; sx += dx / q * w; sy += dy / q * w; }
    }
    return Math.atan2(sy, sx);
  }
  // is there anything of theirs in the way of a Charge? If not, letting go is just letting go
  ahead() {
    const h = this.h, a = this.aimDir(), c = Math.cos(a), s = Math.sin(a), L = this.chargeLen + 1.4;
    const hit = o => { const dx = o.x - h.x, dy = o.y - h.y, f = dx * c + dy * s; return f > -.8 && f < L && Math.abs(dy * c - dx * s) < 2.4; };
    return !this.locked && hit(this.flags[1]) || this.units.some(u => u.side && !u.dead && hit(u)) || this.props.some(p => p.foe && !p.dead && hit(p));
  }
  get chargeLen() { return (3.6 + 5 * this.rally) * (this.tac.drum ? 1.3 : 1); }
  // where a full Charge would leave you: the same steps the Charge takes, along the edge of the island where there is one
  landing() {
    const h = this.h, a = this.aimDir(), s = 11.5 * STEP, p = { x: h.x, y: h.y };
    for (let t = 8.6 * (this.tac.drum ? 1.3 : 1) / 11.5; t > 0; t -= STEP) { p.x += Math.cos(a) * s; p.y += Math.sin(a) * s; this.f.keep(p); }
    return p;
  }
  charge() {
    const h = this.h, g = this.rally, a = this.aimDir(), cx = Math.cos(a), cy = Math.sin(a), id = ++this.chId, T = this.chargeLen / 11.5, us = this.near(REACH);
    for (const u of us) { u.ch = T + .04; u.cx = cx; u.cy = cy; u.cg = g; u.cid = id; u.hb = 0; u.stun = 0; u.tk = 0; }
    h.ch = T;
    h.cx = cx;
    h.cy = cy;
    h.face = a;
    this.last = { id, g, n: 0, sea: 0, broke: 0, t: 0, T: T + .75, done: 0, size: us.reduce((s, u) => s + people(u), 0) };
    this.went = 1; this.ev.push({ e: 'charge', g, n: us.length, x: h.x, y: h.y, a }); this.cap?.noise?.(this, .3);
  }
  // one of yours, at a run, meets one of theirs
  bowl(u, e) {
    const g = u.cg, mass = e.boss || e.lv > 3, L = this.last;
    if (mass) { if (u.hb === e.id) return; u.hb = e.id; } else { if (e.hitc === u.cid) return; e.hitc = u.cid; }
    if (e.slp && !this.dozing(e)) this.wake(e, 5);
    if (e.ball) { L.any = 1; return this.rule.kick(this, e, u, g); }
    const sh = e.sh; let d = K.ch * 1.7 * u.dmg * (.7 + 1.1 * g) * (this.tac.shields ? 1.4 : 1) * (e.boss ? .45 : 1);
    if (sh) { e.sh = 0; d *= .35; L.broke++; this.st.broke++; this.ev.push({ e: 'shield', x: e.x, y: e.y }); }
    const v = (5 + 6.5 * g) * (this.tac.soap ? 1.7 : 1) / (e.boss ? 7 : e.lv ** .55), side = (e.x - u.x) * -u.cy + (e.y - u.y) * u.cx, a = Math.atan2(u.cy, u.cx) + clamp(side, -1, 1) * .5;
    e.kx += Math.cos(a) * v;
    e.ky += Math.sin(a) * v;
    e.stun = Math.max(e.stun, e.boss ? (e.hard ? 0 : .25) : (.7 + .8 * g) * (this.tac.soap ? 1.6 : 1));
    if (!e.boss) { L.n++; e.fuse = e.fuse ? Math.max(e.fuse, .5) : 0; }
    L.any = 1; if (e.lone) this.rule.tip(this, e, u, L);
    this.ev.push({ e: 'bowl', x: e.x, y: e.y, n: L.n, big: !!mass }); this.cap?.struck?.(this, e, d, 1); this.hit(e, d);
  }

  // ---------- everyone else ----------
  tough() { return this.isCap && this.taken < this.need; }
  // a captain stands as long as his land does: every third of it you take lets you hurt him one stage further
  gate() { return Math.floor(this.taken / this.need * 3 + .001); }
  floor() { return !this.isCap || this.taken >= this.need ? 0 : [.675, .34, .1][Math.max(0, this.gate())]; }
  firm() { const B = this.bossU; return !!B && this.isCap && B.hp <= B.max * this.floor() + .01; }
  stone(u) { return u.id === this.bossId && !(u.cast > 0) && this.firm(); } // hitting him now does nothing at all
  toShake() { return Math.ceil((this.gate() + 1) * this.need / 3 - .001) - this.taken; }
  quiet() { return this.asleep > 0 && this.locked && !this.units.some(u => u.side && !u.slp && !u.dead); } // nobody on your side starts it while they all sleep
  wake(u, R) { // R 0: all of them
    if (u && this.rule.rouse && u.post >= 0) return this.rule.rouse(this, u);
    let n = 0;
    for (const e of this.units) if (e.slp && !e.dead && !e.ball && (!R || hyp(e.x - u.x, e.y - u.y) < R)) {
      e.slp = 0; if (!e.boss) e.stun = Math.max(e.stun, this.r.r(.3, 1.1)); n++;
    }
    if (n) { this.asleep = this.units.filter(e => e.slp && !e.dead && !e.ball).length; this.ev.push({ e: 'awake', n, left: this.asleep }); }
  }
  dozing(u) { return u.boss && this.isCap; } // a sleeping captain is woken by noise, not by a tap on the shoulder
  act(u, dt) {
    u.fl = Math.max(0, u.fl - dt * 6); u.born = Math.max(0, u.born - dt * 2.5); u.lun = Math.max(0, u.lun - dt * 5); u.at -= dt; u.mv = 0;
    if (u.ball) return this.rule.roll(this, u, dt);
    if (Math.abs(u.kx) + Math.abs(u.ky) > .15) this.slide(u, dt);
    if (u.dead) return;
    if (u.ch > 0) {
      u.ch -= dt;
      const s = 11.5 * dt;
      u.x += u.cx * s;
      u.y += u.cy * s;
      u.face = Math.atan2(u.cy, u.cx);
      u.mv = 1;
      u.ph += s;
      this.f.keep(u);
      if (u.ch <= 0) { u.ti = 0; u.at = 0; }
      return;
    }
    if (u.stun > 0) { u.stun -= dt; return; }
    if (u.slp) return;
    if (u.fuse > 0) { u.fuse -= dt; if (u.fuse <= 0) return this.burst(u); }
    const h = this.h, R = radius(u);
    if (!u.side && this.was) { // called in: run to the hero, but do not turn your back on somebody already hitting you
      const q = hyp(h.x - u.x, h.y - u.y), e = this.closest(u, R + .95);
      if (!e || q > 3.4) { if (q > .9 + R + this.n0 * .012) this.walk(u, h.x, h.y, 6.6, dt); return; }
      u.tk = 1; u.tid = e.id;
    } else { u.ti -= dt; if (u.ti <= 0 || !this.spot(u)) { u.ti = .28 + this.r.n() * .12; if (u.side) this.thinkFoe(u); else this.thinkCrew(u); } }
    const T = this.spot(u); if (!T) return;
    const dx = T.x - u.x, dy = T.y - u.y, q = hyp(dx, dy);
    if (u.tk === 4) { if (q > .35) this.walk(u, T.x, T.y, u.sp * (this.fury(u)), dt); return; }
    if (u.kind === 'archer') { // shoots from a distance, backs away from trouble
      if (q > 6.6) return this.walk(u, T.x, T.y, u.sp, dt);
      u.face = Math.atan2(dy, dx); if (q < 2.4 && this.r.n() < .9) this.walk(u, u.x - dx, u.y - dy, u.sp * .55, dt);
      if (u.at <= 0) {
        u.at = 1.7;
        u.lun = 1;
        this.arrows.push({ x: u.x, y: u.y, side: 1, tk: u.tk, tid: u.tid, d: u.dmg * 1.5, tx: T.x, ty: T.y });
        this.ev.push({ e: 'twang' });
      }
      return;
    }
    if (u.kind === 'bomber' && q < 1.5 && !u.fuse) { u.fuse = 1.15; this.ev.push({ e: 'fuse', x: u.x, y: u.y }); }
    if (u.fuse) { if (q > .8) this.walk(u, T.x, T.y, u.sp * .6, dt); return; }
    const rr = R + T.r + .25;
    if (q > rr) return this.walk(u, T.x, T.y, u.sp * this.fury(u) * (1 - (u.lv - 1) * .05), dt);
    u.face = Math.atan2(dy, dx); if (u.at > 0) return;
    u.at = .75 / this.fury(u); u.lun = 1; this.ev.push({ e: 'clang' });
    const d = u.dmg * (u.side ? this.hot1 : this.hot0);
    if (u.tk === 1) {
      const e = this.by.get(u.tid); this.cap?.struck?.(this, e, d, 0); const why = u.boss ? this.isCap ? 'captain' : 'big' : 'fight'; this.hit(e, d, why);
      if (u.lv > 2 && !u.lone) for (const o of this.units) if (o.side !== u.side && !o.dead && o !== e && hyp(o.x - T.x, o.y - T.y) < 1.4) this.hit(o, d * .4, why);
    } else if (u.tk === 2) this.ouch(d);
    else if (u.tk === 3) this.hitFlag(u.tid, d * .8);
    else if (u.tk === 5) this.hitProp(T.p, d);
  }
  fury(u) { return u.boss ? u.fury || 1 : 1; }
  closest(u, R) {
    let b = null, bd = R * R;
    for (const e of this.units) if (e.side !== u.side && !e.dead && !e.slp) {
      const q = (e.x - u.x) ** 2 + (e.y - u.y) ** 2; if (q < bd) { bd = q; b = e; }
    }
    return b;
  }
  // where the thing you are after is now
  spot(u) {
    const P = this.sp ||= { x: 0, y: 0, r: 0, p: null }; P.p = null;
    if (u.tk === 1) {
      const e = this.by.get(u.tid);
      if (!e || e.dead || (e.slp && !u.side && !this.dozing(e))) return null;
      P.x = e.x;
      P.y = e.y;
      P.r = radius(e);
      return P;
    }
    if (u.tk === 2) { if (this.h.dead > 0) return null; P.x = this.h.x; P.y = this.h.y; P.r = .35; return P; }
    if (u.tk === 3) { const f = this.flags[u.tid]; if (u.tid && this.locked) return null; P.x = f.x; P.y = f.y; P.r = .7; return P; }
    if (u.tk === 4) { const q = this.f.sq[u.tid]; P.x = q.x * CELL + u.ox; P.y = q.y * CELL + u.oy; P.r = 0; return P; }
    if (u.tk === 5) {
      const p = this.props.find(p => p.id === u.tid && !p.dead); if (!p) return null; P.x = p.x; P.y = p.y; P.r = p.r || .5; P.p = p; return P;
    }
    return null;
  }
  thinkCrew(u) {
    const h = this.h, up = h.dead <= 0; let b = null, bs = 1e9; u.tk = 0;
    if (this.quiet()) { if (up && hyp(h.x - u.x, h.y - u.y) > 3.5) { const q = this.f.at(h.x, h.y); if (q) { u.tk = 4; u.tid = q.i; } } return; }
    // They stay with you. While you stand, nobody sets out for something that is not near you: they fight what comes to them.
    // While you walk they finish the fight they are in, or they would be hit in the back.
    const stand = up && h.rest > .3;
    const B = this.bossU, big = up && B && !this.isCap && !B.dead && !B.slp && !(B.stun > .3) && hyp(B.x - h.x, B.y - h.y) > NEAR_BIG ? B : null;
    // that was the big one, up and awake, and not near you: standing or walking, nobody goes to him or to whoever is beside him.
    // Dazed he hurts nobody, and a captain has his own rule below
    // whoever comes for your flag is everybody's business, wherever you are
    const own = this.flags[0], away = e => !(e.side && hyp(e.x - own.x, e.y - own.y) < 8) && ((stand && hyp(e.x - h.x, e.y - h.y) > NEAR) || (big && hyp(e.x - big.x, e.y - big.y) < 3.5));
    const doze = this.isCap && (this.taken >= this.need || this.stage > 1);
    for (const e of this.units) if (e.side && !e.dead && (!e.slp || (e.boss && doze))) {
      // nobody goes looking for a captain while he is still strong, and nobody hits one who does not feel it
      const q = hyp(e.x - u.x, e.y - u.y); if (q > 7.5 || (e.boss && this.tough() && q > 2.4) || this.stone(e) || ((e.boss || q > 2.4) && away(e))) continue;
      const s = q + (up ? .22 * hyp(e.x - h.x, e.y - h.y) : 0) + (e.sh ? 1.2 : 0) + (e.boss ? 1 : 0); if (s < bs) { bs = s; b = e; }
    }
    const f = this.flags[1], fq = hyp(f.x - u.x, f.y - u.y);
    for (const p of this.props) if (p.foe) {
      const q = hyp(p.x - u.x, p.y - u.y); if (q < 6 && q < bs) { bs = q - 1; u.tk = 5; u.tid = p.id; b = null; }
    }
    if (u.tk === 5 && bs < 1e9) return;
    if (!this.locked && this.d > 0 && fq < 11 && !away(f) && (!b || (fq < 3 && bs > 2.2))) { u.tk = 3; u.tid = 1; return; }
    if (b) { u.tk = 1; u.tid = b.id; return; }
    // nobody to fight: take land near the hero, spreading out
    let c = null, cs = 1e9;
    for (const q of this.squares) if (q.side) {
      const x = q.x * CELL, y = q.y * CELL, dh = up ? hyp(x - h.x, y - h.y) : 0; if (dh > (stand ? 6.5 : 8.5) || (stand && dh > 4 && q.p1 > 0) || (dh > 2 && big && hyp(x - big.x, y - big.y) < 6.5)) continue; // somebody is on it, or the big one is next to it: not without you
      const s = hyp(x - u.x, y - u.y) + dh * .5 + (q.want || 0) * 1.6; if (s < cs) { cs = s; c = q; }
    }
    if (c) { c.want = (c.want || 0) + people(u); u.tk = 4; u.tid = c.i; return; }
    if (up && hyp(h.x - u.x, h.y - u.y) > 3.2) { const q = this.f.at(h.x, h.y); if (q) { u.tk = 4; u.tid = q.i; } }
  }
  thinkFoe(u) {
    if (this.t < this.rout && !u.boss) { u.tk = 4; u.tid = u.post >= 0 ? u.post : this.f.f1.i; return; } // back to where they came from
    if (this.cap?.think?.(this, u) || this.rule.think?.(this, u)) return;
    const h = this.h, F = this.f, post = u.post >= 0 ? F.sq[u.post] : null, px = post ? post.x * CELL : u.x, py = post ? post.y * CELL : u.y;
    u.tk = 0;
    for (const p of this.props) if (p.k === 'decoy' && hyp(p.x - u.x, p.y - u.y) < 7.5) { u.tk = 5; u.tid = p.id; return; }
    if (u.kind === 'raider') {
      const f = this.flags[0], e = this.closest(u, 1.6);
      if (e) { u.tk = 1; u.tid = e.id; } else { u.tk = 3; u.tid = 0; }
      if (hyp(f.x - u.x, f.y - u.y) < 3) { u.tk = 3; u.tid = 0; }
      return;
    }
    // the big one stays by his flag until enough of his land is gone
    const out = u.boss && !u.tired && this.taken >= this.need, guard = u.boss ? !out && !u.loose : !u.push, room = u.boss ? 6 : 9, see = u.boss ? (out ? 15 : 7.5) : u.push ? 9 : 7.5;
    // nobody left to stop them: straight for your flag, unless you stand in the way
    if (this.alone && !this.over) { if (h.dead <= 0 && hyp(h.x - u.x, h.y - u.y) < 1.8) u.tk = 2; else { u.tk = 3; u.tid = 0; } return; }
    let b = null, bs = 1e9;
    for (const e of this.units) if (!e.side && !e.dead) {
      const q = hyp(e.x - u.x, e.y - u.y); if (q > see || (guard && hyp(e.x - px, e.y - py) > room)) continue;
      const s = u.kind === 'bomber' ? q - people(e) * 1.5 : q; if (s < bs) { bs = s; b = e; }
    }
    if (h.dead <= 0 && !(guard && hyp(h.x - px, h.y - py) > room)) {
      const q = hyp(h.x - u.x, h.y - u.y); if (q < see && q * 1.35 < bs) { u.tk = 2; return; }
    }
    if (b) { u.tk = 1; u.tid = b.id; return; }
    if (u.boss) { u.tk = 4; u.tid = u.post; return; }
    if (this.over) return;
    if (this.opened && !this.locked) { u.tk = 4; u.tid = F.f1.i; return; } // everybody home, theirs is about to fall
    // take back what was theirs, then what never was
    let c = null, cs = 1e9;
    for (const q of this.squares) if (!q.side && !q.done && (q.home || u.push)) {
      const s = hyp(q.x * CELL - u.x, q.y * CELL - u.y) + (q.home ? 0 : 3) + (q.want1 || 0) * 2.2; if (s < cs) { cs = s; c = q; }
    }
    // those who set out for your side end up at your flag, unless there is land to win back on the way
    const f = this.flags[0]; if (u.push && hyp(f.x - u.x, f.y - u.y) + 3 < cs) { u.tk = 3; u.tid = 0; return; }
    if (c && (u.push || cs < 9)) { c.want1 = (c.want1 || 0) + 1; u.tk = 4; u.tid = c.i; return; }
    if (post) { u.tk = 4; u.tid = post.i; }
  }
  // walking over land only: straight if there is land all the way, else square by square
  walk(e, tx, ty, sp, dt) {
    const F = this.f; let gx = tx, gy = ty;
    if (!F.clear(e.x, e.y, tx, ty)) {
      const a = F.at(e.x, e.y), b = F.at(tx, ty);
      if (a && b && a !== b) {
        const p = F.next(a, b);
        if (p) {
          gx = p.x * CELL + clamp(e.x - p.x * CELL, -1.1, 1.1);
          gy = p.y * CELL + clamp(e.y - p.y * CELL, -1.1, 1.1);
          if (hyp(gx - e.x, gy - e.y) < .3) { gx = p.x * CELL; gy = p.y * CELL; }
        }
      }
    }
    const ax = gx - e.x, ay = gy - e.y, m = hyp(ax, ay) || 1, s = Math.min(m, sp * dt);
    e.x += ax / m * s; e.y += ay / m * s; e.face = Math.atan2(ay, ax); e.mv = 1; e.ph += s * 1.6; F.keep(e);
  }
  // knocked flying. Off the edge is off the edge
  slide(u, dt) {
    const v = hyp(u.kx, u.ky), k = Math.exp(-(this.tac.soap && u.side ? 2.8 : 4.2) * dt);
    u.x += u.kx * dt;
    u.y += u.ky * dt;
    u.kx *= k;
    u.ky *= k;
    if (v < .6) u.kx = u.ky = 0;
    if (this.f.at(u.x, u.y)) { if (v < 3.4 || u.boss) this.f.keep(u); return; }
    if (u.side && !u.boss && u.lv < 4 && v > 3.6) {
      this.st.sea++;
      if (this.last && u.hitc === this.last.id) this.last.sea++;
      this.ev.push({ e: 'splash', x: u.x, y: u.y, lv: u.lv, n: this.last?.sea || 0 });
      this.pop(u, 1);
      return;
    }
    u.kx = u.ky = 0; this.f.keep(u);
  }
  shove() {
    const U = this.units;
    for (let i = 0; i < U.length; i++) { const a = U[i]; if (a.dead) continue; const ra = radius(a);
      for (let j = i + 1; j < U.length; j++) { const b = U[j]; if (b.dead) continue; const dx = a.x - b.x, dy = a.y - b.y; if (dx > 3 || dx < -3 || dy > 3 || dy < -3) continue;
        const m = (ra + radius(b)) * .94, q = dx * dx + dy * dy; if (q >= m * m || q < 1e-6) continue;
        const l = Math.sqrt(q), k = (m - l) / l * .35, wa = a.ball ? 0 : b.boss ? 1.7 : a.boss ? .3 : a.slp ? .2 : 1, wb = b.ball ? 0 : a.boss ? 1.7 : b.boss ? .3 : b.slp ? .2 : 1;
        a.x += dx * k * wa;
        a.y += dy * k * wa;
        b.x -= dx * k * wb;
        b.y -= dy * k * wb;
        } }
    for (const u of U) if (!u.dead && !(hyp(u.kx, u.ky) > 3.4)) this.f.keep(u);
  }
  impacts() {
    let any = 0; const h = this.h;
    for (const u of this.units) if (!u.side && u.ch > 0 && !u.dead) {
      any = 1;
      const R = radius(u) + .5;
      for (const e of this.units) if (e.side && !e.dead && hyp(e.x - u.x, e.y - u.y) < R + radius(e)) this.bowl(u, e);
      for (const p of this.props) if (p.foe && u.hb !== 'p' + p.id && hyp(p.x - u.x, p.y - u.y) < R + .7) {
        u.hb = 'p' + p.id; this.hitProp(p, u.dmg * (1 + 1.9 * u.cg));
      }
    }
    if (h.ch > 0) {
      const fake = this.hu ||= { id: -1, dmg: 0, cg: 0, x: 0, y: 0 };
      fake.x = h.x;
      fake.y = h.y;
      fake.cx = h.cx;
      fake.cy = h.cy;
      fake.cg = this.last.g;
      fake.cid = this.last.id;
      fake.dmg = h.dmg * 1.2;
      if (this.hbc !== this.last.id) { this.hbc = this.last.id; fake.hb = 0; }
      for (const e of this.units) if (e.side && !e.dead && hyp(e.x - h.x, e.y - h.y) < .85 + radius(e)) this.bowl(fake, e);
    }
    const L = this.last;
    // a Charge into the open flag is worth several blows, and everybody lands one
    if (any && !this.locked && !this.over && L.flag !== L.id) {
      const f = this.flags[1], us = this.units.filter(u => !u.side && u.ch > 0 && !u.dead && hyp(u.x - f.x, u.y - f.y) < 2.2);
      if (us.length) {
        L.flag = L.id; this.ev.push({ e: 'crack', x: f.x, y: f.y, n: us.length });
        L.any = 1; this.hitFlag(1, Math.min(us.reduce((s, u) => s + u.dmg, 0) * 4 * this.hot0, f.max * (this.d < 1 ? .3 : 1))); if (this.over) return any;
      }
    }
    if (L && !L.done) {
      L.t += STEP;
      if (L.t > L.T) {
        L.done = 1; if (L.any) { this.good++; this.goodT = this.t; }
        this.st.best = Math.max(this.st.best, L.n);
        this.ev.push({ e: 'strike', n: L.n, sea: L.sea, broke: L.broke, g: L.g, any: L.any, x: h.x, y: h.y });
      }
    }
    return any;
  }

  banner(x, y) { const h = this.h; return !!this.tac.banner && h.dead <= 0 && hyp(x - h.x, y - h.y) < 5.5; } // is this spot under it?

  // ---------- getting hurt ----------
  // why: what to put on the bill if somebody of yours does not get up again
  hit(u, d, why) {
    if (!u || u.dead || u.hp <= 0 || u.ball) return;
    if (u.slp && !this.dozing(u)) this.wake(u, 4.5);
    if (u.sh) { d *= .2; this.ev.push({ e: 'tink', x: u.x, y: u.y }); }
    if (u.ch > 0) d *= this.tac.shields ? 0 : .5;
    if (!u.side && this.banner(u.x, u.y)) d *= .86; // faster land also means more of them at once, so the banner has to help with that
    if (u.boss && u.guard) { d = 0; this.ev.push({ e: 'tink', x: u.x, y: u.y }); }
    if (u.boss && u.open) d *= u.open;
    if (u.soft) d *= u.soft; else if (u.boss && !u.fake && this.tough()) d *= .6;
    if (this.isCap && u.id === this.bossId && u.hp - d < u.max * this.floor()) {
      d = Math.max(0, u.hp - u.max * this.floor()); if (u.stun < 1.2 && !u.cast) this.ev.push({ e: 'firm', x: u.x, y: u.y });
    }
    u.hp -= d; u.fl = 1; if (u.hp <= 0) this.pop(u, 0, why);
  }
  pop(u, sea, why = 'fight') {
    if (u.dead) return;
    u.hp = 0;
    this.drop(u);
    if (u.side) this.st.pops++;
    else { this.st.lost += people(u); this.st.by[why] = (this.st.by[why] || 0) + people(u); }
    if (!sea) this.ev.push({ e: 'pop', x: u.x, y: u.y, side: u.side, lv: u.lv, kind: u.kind, boss: u.boss });
    if (u.kind === 'bomber' && !sea) this.blast(u.x, u.y, 1.9, 26 * (1 + this.d * .08), -1, 'bomb');
    this.rule.popped?.(this, u); this.cap?.popped?.(this, u);
    if (u.side && u.boss && u.id === this.bossId) {
      this.bossDown = 1; const n = this.spoils(u); this.ev.push({ e: 'bossdown', x: u.x, y: u.y, cap: this.isCap, n }); this.unlock();
    }
  }
  // the owner is down: everybody else drops what he is holding, a few think again and join you, and the flag hangs by less land
  spoils(B) {
    const all = this.units.filter(u => u.side && !u.boss && !u.dead && !u.slp).sort((a, b) => hyp(a.x - B.x, a.y - B.y) - hyp(b.x - B.x, b.y - B.y));
    const n = Math.min(Math.ceil(all.length * .3), 2 + Math.floor(this.d / 3)), f = this.flags[1];
    all.forEach((u, i) => {
      if (i < n) { this.drop(u); this.crew(u.x, u.y, Math.min(u.lv, 3)).born = .5; this.ev.push({ e: 'join', x: u.x, y: u.y }); return; }
      u.stun = Math.max(u.stun, SHOCK); u.limp = this.t + SHOCK; u.sh = 0; u.fuse = 0; u.guardOf = 0;
    });
    this.waveT = Math.max(this.waveT, SHOCK + 4); f.hp = Math.max(f.max * .2, f.hp - f.max * .25);
    this.need = Math.max(1, Math.min(this.need, Math.max(this.taken, this.need - 1)));
    return n;
  }
  burst(u) { u.fuse = 0; this.drop(u); this.st.pops++; this.blast(u.x, u.y, 2.3, 26 * (1 + this.d * .08) * this.foe, -1, 'bomb'); }
  // a blast hurts one side, or both
  blast(x, y, r, d, side = 0, why = 'bomb') {
    this.ev.push({ e: 'boom', x, y, r }); let room = why === 'cannon' || why === 'shore' ? MOST : 99;
    for (const u of this.units) if (!u.dead && (side < 0 || u.side === side) && hyp(u.x - x, u.y - y) < r + radius(u) * .5) {
      if (u.side) {
        const a = Math.atan2(u.y - y, u.x - x), v = u.boss ? 1 : 5;
        u.kx += Math.cos(a) * v;
        u.ky += Math.sin(a) * v;
        if (!u.boss) u.stun = Math.max(u.stun, .5);
        u.sh = 0;
      }
      let f = u.side ? d : Math.min(d, u.max * .6);
      if (!u.side && u.hp <= f) { if (people(u) > room) f = Math.max(0, u.hp - u.max * .06); else room -= people(u); }
      this.hit(u, f, why); // one blast hurts, it never kills somebody healthy: no crew is gone in a single bang
    }
    if (side < 1 && hyp(this.h.x - x, this.h.y - y) < r) this.ouch(d * .8);
  }
  ouch(d) {
    const h = this.h; if (h.dead > 0 || h.inv > 0 || h.ch > 0) return;
    h.hp -= d; if (h.fl <= 0) h.fl = .7; this.ev.push({ e: 'ouch' });
    if (h.hp <= 0) { h.dead = 5; h.hp = 0; this.rally = 0; this.was = false; this.st.down++; this.ev.push({ e: 'herodown', x: h.x, y: h.y }); }
  }
  hitFlag(s, d) {
    const f = this.flags[s]; if (this.over) return;
    if (s && this.locked) { this.ev.push({ e: 'clank', x: f.x, y: f.y }); return; }
    if (s && this.asleep) this.wake(null, 0);
    if (!s) { d = Math.min(d, f.max * .03, this.give); this.give -= d; } // your own flag always leaves you time to come back for it
    f.hp -= d; f.fl = 1; this.ev.push({ e: 'flag', s }); if (f.hp <= 0) { f.hp = 0; this.end(s); }
  }
  hitProp(p, d) {
    if (!p || p.dead) return;
    p.hp -= d;
    p.fl = 1;
    this.ev.push({ e: 'prop', k: p.k, x: p.x, y: p.y });
    if (p.hp <= 0) { p.dead = 1; this.ev.push({ e: 'propdown', k: p.k, x: p.x, y: p.y }); this.cap?.propDown?.(this, p); }
  }
  end(win) {
    if (this.over) return; this.over = win ? 1 : -1; this.offer = null; this.rew = null;
    if (win) for (const u of this.units) if (u.side && !u.dead && !u.ball) {
      u.dead = 1; this.ev.push({ e: 'pop', x: u.x, y: u.y, side: 1, lv: u.lv, kind: u.kind });
    }
    this.units = this.units.filter(u => !u.dead); // nothing steps any more, so nobody else would clear them away
    this.ev.push({ e: 'end', win });
  }

  // ---------- land ----------
  presence(dt) {
    for (const q of this.squares) { q.p0 = q.p1 = 0; q.want = q.want1 = 0; }
    for (const u of this.units) {
      if (u.dead || u.slp || u.ch > 0 || u.born > .9) continue;
      const q = this.f.at(u.x, u.y);
      if (!q || q.home === 2 || q.zone === 'back') continue;
      if (u.stun > 0 && u.side) continue;
      const w = u.boss ? 4 : Math.min(4, people(u));
      if (u.side) q.p1 += w;
      else q.p0 += w;
      if (u.tk === 4) { const c = this.f.sq[u.tid]; if (u.side) c.want1 = (c.want1 || 0) + 1; else c.want = (c.want || 0) + people(u); }
    }
    const h = this.h; if (h.dead <= 0) { const q = this.f.at(h.x, h.y); if (q && q.home !== 2) q.p0 += 1.5; }
    const slow = this.rule.flipT || 1;
    for (const q of this.squares) {
      if (q.done) { q.cap = 0; continue; }
      const a = q.side ? q.p0 : q.p1, d = q.side ? q.p1 : q.p0;
      if (a > d) {
        let k = .6 + .4 * Math.min(1, (a - d) / 4);
        if (!q.side) k *= .62 * (1 - this.help.wall);
        else if (this.banner(q.x * CELL, q.y * CELL)) k *= 1.15;
        q.cap += k * dt / (this.flipT * slow); q.hot = 1; if (q.cap >= 1) this.flip(q, 1 - q.side);
      } else if (q.cap > 0) { if (!a || d > a) q.cap = Math.max(0, q.cap - dt * (d ? .5 : .18)); q.hot = a ? 1 : 0; }
    }
    this.count();
  }
  count() {
    let n = 0; for (const q of this.f.theirs) if (!q.side) n++; this.taken = n;
    let m = 0; for (const q of this.f.mine) if (q.side) m++; this.lostLand = m;
    const hot = side => 1 + .18 * Math.min(2, this.f.theirs.filter(q => q.side === side && q.b?.t === 'forge').length);
    this.hot0 = hot(0);
    this.hot1 = hot(1);
  }
  flip(q, side) {
    q.side = side; q.cap = 0; q.at = 2.2; q.tt = side ? 7 : 3; const first = !side && q.home && !q.paid;
    if (!side && q.home) this.st.flips++;
    if (first) q.paid = 1;
    this.ev.push({ e: 'flip', q: q.i, x: q.x * CELL, y: q.y * CELL, side, b: q.b?.t, home: q.home, first });
    if (first && this.tac.boats) for (let i = 0; i < 3; i++) this.crew(q.x * CELL + this.r.r(-1, 1), q.y * CELL + this.r.r(-1, 1), this.d > 7 ? 2 : 1);
    if (first && !this.asleep) this.answer(q);
    const g = this.gate(); this.count(); this.rule.flip?.(this, q, side, first); this.unlock();
    const B = this.bossU;
    if (this.isCap && B && !side && this.gate() > g && this.gate() > (this.shook || 0)) {
      this.shook = this.gate(); if (!B.slp) B.stun = Math.max(B.stun, 1.4);
      this.ev.push({ e: 'shaken', n: this.shook, x: B.x, y: B.y });
    }
  }
  // taking a square brings people running from whatever they still hold
  send(k, wait, horn, home) {
    const from = home ? this.f.f1 : this.f.theirs.filter(c => c.side).sort((a, b) => (b.b?.t === 'tent' ? 3 : 0) + (b === this.f.f1 ? 1 : 0) - (a.b?.t === 'tent' ? 3 : 0) - (a === this.f.f1 ? 1 : 0))[0] || this.f.f1;
    const n = Math.min(this.room(), Math.floor(k) + (this.r.n() < k % 1 ? 1 : 0)); if (n < 1 || this.closed || this.doomed || !home && this.t < (this.rest || 0)) return;
    (this.due ||= []).push({ t: this.t + wait, n, i: from.i });
    this.ev.push({ e: 'coming', n, horn, x: from.x * CELL, y: from.y * CELL });
  }
  answer(q) {
    this.send(HARD.answer(this.d) * (this.rule.answer ?? 1) * this.few, 1.8);
  }
  arrive() {
    const w = this.due?.find(w => this.t >= w.t); if (!w) return;
    const q = this.f.sq[w.i].side ? this.f.sq[w.i] : this.f.f1;
    if (this.units.length < 96) {
      const k = this.kind(0), u = this.enemy(k, this.lv(k), q.x * CELL + this.r.r(-1.2, 1.2), q.y * CELL + this.r.r(-1.2, 1.2));
      u.push = this.r.chance(.7) ? 1 : 0;
      u.post = q.i;
      this.ev.push({ e: 'arrive', x: u.x, y: u.y });
    }
    w.t = this.t + .14; if (--w.n <= 0) this.due = this.due.filter(e => e !== w);
  }
  // their flag opens when enough land has changed hands (and, for captains, when he is beaten)
  unlock(quiet) {
    const ok = this.taken >= this.need - (this.opened ? 1 : 0) && (!this.keeper || this.bossDown), was = this.locked; this.locked = !ok;
    if (quiet || was === this.locked) return;
    this.ev.push({ e: ok ? 'open' : 'lock', x: this.flags[1].x, y: this.flags[1].y });
    if (ok && !this.opened) {
      this.opened = true;
      if (this.d > 0) this.send((3 + this.d * .8) * (this.rule.answer ?? 1) * this.few, this.bossDown && this.keeper ? SHOCK - 1 : 1.2, 1, 1); // the last defence
    }
  }
  // tents send people, guns fire, kitchens mend, for whoever holds the square
  buildings(dt) {
    if (this.t < RAM) return; this.arrive();
    if (this.d > 0 && !this.asleep && !this.rule.nowaves) {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.waveT = 21 - this.d * .3; this.send(HARD.wave(this.d) * (this.rule.wave || 1) * this.few, 2.6, 1);
      }
    }
    const mine = this.left(), awake = !this.asleep, open = awake && !this.closed && !this.doomed;
    for (const q of this.squares) {
      if (!q.b) continue;
      if (q.b.t === 'tent' && open) {
        q.tt -= dt; if (q.tt > 0) continue; const x = q.x * CELL, y = q.y * CELL - .9;
        if (q.side) {
          q.tt = Math.max(6.5, 11 - this.d * .3) / this.few;
          if (this.room() > 0) {
            const k = this.kind(0), u = this.enemy(k, this.lv(k), x, y);
            u.push = this.r.chance(.55) ? 1 : 0;
            u.post = q.i;
            this.ev.push({ e: 'help', side: 1, x, y });
          }
        }
        else {
          q.tt = q.home ? 9 : 14; if (mine < this.n0 * 1.05 + 1) { this.crew(x, y, this.d > 7 ? 2 : 1); this.ev.push({ e: 'help', side: 0, x, y }); }
        }
      }
      if (q.b.t === 'cannon' && awake && !(q.side && this.d < 1)) this.gun(q, dt, 9.5, 3.4 - .4 * Math.min(3, q.b.l));
    }
    if (awake) for (const q of this.shore) this.gun(q, dt, 34, 7.5);
    // tents further back: people walk in
    const send = this.help.tents;
    if (send && open) {
      this.helpT -= dt;
      if (this.helpT <= 0) {
        this.helpT = 15;
        if (mine < this.n0 * 1.05 + 1) {
          const f = this.f.f0;
          for (let i = 0; i < send; i++) this.crew(f.x * CELL + this.r.r(-1.2, 1.2), f.y * CELL + this.r.r(-1.2, 1.2), this.d > 7 ? 2 : 1);
          this.ev.push({ e: 'help', side: 0, x: f.x * CELL, y: f.y * CELL, n: send });
        }
      }
    }
    const heal = this.help.heal + (this.has('medic') ? .02 : 0);
    if (heal) for (const u of this.units) if (!u.side && u.hp < u.max && !u.dead) {
      const q = this.f.at(u.x, u.y); if (q && q.side === 0) u.hp = Math.min(u.max, u.hp + u.max * heal * dt);
    }
  }
  gun(q, dt, reach, wait) {
    q.at -= dt; if (q.at > 0) return; const x = q.x * CELL, y = q.y * CELL; let b = null, bd = reach * reach; const h = this.h;
    for (const u of this.units) if (u.side !== q.side && !u.dead && !u.slp) {
      const d = (u.x - x) ** 2 + (u.y - y) ** 2; if (d < bd && d > 5) { bd = d; b = u; } // nobody fires at his own feet
    }
    if (!b) { q.at = .4; return; }
    q.at = wait; q.aim = Math.atan2(b.y - y, b.x - x); const l = Math.min(3, q.b.l);
    this.balls.push({ x0: x, y0: y, x: b.x, y: b.y, t: 0, T: reach > 20 ? 1.2 : .85, d: 10 * l ** .8 * (q.side ? (1 + this.d * .07) * this.foe : this.power ** .7), r: 1.8, side: q.side });
    this.ev.push({ e: 'cannon', x, y, side: q.side });
    this.cap?.noise?.(this, .06);
  }
  shots(dt) {
    for (const b of this.balls) { b.t += dt; if (b.t >= b.T) { b.dead = 1; this.blast(b.x, b.y, b.r, b.d, 1 - b.side, b.T > 1 ? 'shore' : 'cannon'); } }
    if (this.balls.length) this.balls = this.balls.filter(b => !b.dead);
    for (const a of this.arrows) {
      const T = a.tk === 1 ? this.by.get(a.tid) : a.tk === 2 ? (this.h.dead > 0 ? null : this.h) : a.tk === 3 ? this.flags[a.tid] : this.props.find(p => p.id === a.tid);
      if (T && !T.dead) { a.tx = T.x; a.ty = T.y; }
      const dx = a.tx - a.x, dy = a.ty - a.y, l = hyp(dx, dy), s = (a.side ? 13 : 20) * dt; a.dir = Math.atan2(dy, dx);
      if (l > s + .3) { a.x += dx / l * s; a.y += dy / l * s; continue; }
      a.dead = 1; if (!T) continue;
      if (a.tk === 1) { this.cap?.struck?.(this, T, a.d, 0); this.hit(T, a.d, 'arrow'); } else if (a.tk === 2) this.ouch(a.d);
      else if (a.tk === 3) this.hitFlag(a.tid, a.d * .7);
      else this.hitProp(T, a.d);
      if (this.over) return;
    }
    if (this.arrows.length) this.arrows = this.arrows.filter(a => !a.dead);
  }
  // red rings on the ground: everyone inside when they close is hurt
  slam(x, y, r, T, d, kind) { this.slams.push({ x, y, r, t: 0, T, d, kind }); this.ev.push({ e: 'wind', x, y, kind }); }
  tricks(dt) {
    const B = this.bossU;
    if (B && this.d > 0 && !B.slp && !B.stun && !this.asleep && B.slam !== 0) { // Kevin just stands there
      this.slT -= dt * this.fury(B);
      if (this.slT <= 0) {
        this.slT = Math.max(3, (this.isCap ? 5 : 6.4) - this.d * .13);
        const near = this.units.filter(e => !e.side && !e.dead && hyp(e.x - B.x, e.y - B.y) < 7.5), h = this.h;
        if (near.length || (h.dead <= 0 && hyp(h.x - B.x, h.y - B.y) < 7.5)) {
          const n = q => near.reduce((s, e) => s + (hyp(e.x - q.x, e.y - q.y) < 2.4 ? people(e) : 0), 0), t = near.length ? near.reduce((a, b) => n(b) > n(a) ? b : a) : h;
          this.slam(t.x, t.y, 2.5, Math.max(.9, 1.35 - this.d * .025), .42);
        }
      }
    }
    for (const s of this.slams) {
      s.t += dt; if (s.hit || s.t < s.T) continue; s.hit = 1; if (s.soft) continue; // only a warning
      this.ev.push({ e: 'slam', x: s.x, y: s.y, r: s.r, kind: s.kind });
      for (const u of this.units) if (!u.side && !u.dead && hyp(u.x - s.x, u.y - s.y) < s.r) this.hit(u, Math.max(16 * (1 + this.d * .05), u.max * s.d), 'slam');
      if (hyp(this.h.x - s.x, this.h.y - s.y) < s.r) this.ouch(this.h.max * .45);
    }
    if (this.slams.length) this.slams = this.slams.filter(s => s.t < s.T + .3);
    if (this.tac.decoy) {
      this.decoyT -= dt;
      if (this.decoyT <= 0 && !this.props.some(p => p.k === 'decoy')) {
        this.decoyT = 22;
        const h = this.h, a = h.face, x = h.x + Math.cos(a) * 2, y = h.y + Math.sin(a) * 2, p = { id: this.nid++, k: 'decoy', x, y, r: .5, hp: 95 * (1 + this.d * .16), fl: 0 };
        p.max = p.hp;
        this.f.keep(p);
        this.props.push(p);
        this.ev.push({ e: 'decoy', x: p.x, y: p.y });
      }
    }
    for (const p of this.props) p.fl = Math.max(0, (p.fl || 0) - dt * 6);
    if (this.tac.bombard && !this.asleep) {
      this.shellT -= dt;
      if (this.shellT <= 0) {
        this.shellT = 5;
        const e = this.units.filter(u => u.side && !u.dead && !(u.id === this.bossId && this.firm())).sort((a, b) => b.hp - a.hp)[0];
        if (e) this.balls.push({ x0: this.f.f0.x * CELL, y0: this.f.f0.y * CELL - 14, x: e.x, y: e.y, t: 0, T: 1.1, d: 20 * (1 + this.d * .13) * this.power ** .4, r: 2.3, side: 0 });
      }
    }
  }
  // captains fight in three stages: at two thirds and one third he staggers, and the next trick starts
  stages() {
    const B = this.bossU; if (!this.isCap || !B) return; this.stage ||= 1;
    const want = B.hp < B.max / 3 ? 3 : B.hp < B.max * 2 / 3 ? 2 : 1; if (want <= this.stage) return;
    this.stage++;
    B.hp = Math.min(B.hp, B.max * (4 - this.stage) / 3);
    B.stun = 2.4;
    B.fury = 1;
    this.slT = 4;
    this.slams.length = 0;
    B.ky += 3;
    const n = 2 + Math.floor(this.d / 4), h = this.h, near = this.f.start;
    for (const u of this.units) if (u.side && !u.boss && hyp(u.x - B.x, u.y - B.y) < 5) { u.stun = Math.max(u.stun, 1.2); }
    for (let i = 0; i < n; i++) this.crew((h.dead > 0 ? near.x * CELL : h.x) + this.r.r(-1.4, 1.4), (h.dead > 0 ? near.y * CELL : h.y) + this.r.r(-1.4, 1.4), this.d > 7 ? 2 : 1);
    this.ev.push({ e: 'stage', n: this.stage, x: B.x, y: B.y, crew: n }); this.cap.stage?.(this, B, this.stage);
  }

  // ---------- the end ----------
  par() { return GOAL[this.twist]?.[1] || 40 + this.d * 5; }
  left() { return this.units.reduce((s, u) => s + (u.side || u.dead ? 0 : people(u)), 0); }
  lossGoal() { return Math.max(2, Math.round(this.n0 * (GOAL[this.twist]?.[0] || .5))); }
  result() {
    const win = this.over > 0, left = this.left(), most = this.lossGoal(), par = this.par(), a = this.st.lost <= most, b = this.t <= par, L = this.st, sec = Math.round(this.t);
    const facts = [{ k: 'land', t: 'Land taken', v: L.flips }, { k: 'charge', t: 'Best Charge', v: L.best }];
    // the star for losing few was missed: what took most of them, and what would have helped
    const [why, n] = Object.entries(L.by).sort((a, b) => b[1] - a[1])[0] || [], tip = this.over && !a && BLAME[why] ? `<br><small class="why">${BLAME[why].replace('#', n)}</small>` : '';
    if (win) facts.unshift({ k: 'time', t: 'Time', v: sec, s: sec + ' s', low: true });
    return { win, left, crew0: this.n0, stars: win ? 1 + (a ? 1 : 0) + (b ? 1 : 0) : 0, crit: [['Take their flag', win], [`Lose ${most} people or fewer (${this.st.lost})${tip}`, a], [`Under ${par} seconds (${sec})`, b]], pops: L.pops, coins: 10 + this.o.theirs.length * 3, bonus: Math.min(25, Math.round(L.earned + L.sea * .5 + Math.max(0, L.best - 4))), facts };
  }
}
