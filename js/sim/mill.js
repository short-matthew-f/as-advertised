// The Mill: a small floor, awkward machines, and an army upstairs with empty hands.
// Rules only. What happened goes into s.ev; the view turns that into noise and sparks.
import { Rng, clamp } from '../core/rng.js';
import { DT, TPS, BEAT, ROLL, FULL_TEMPO, RUSH_TEMPO, TRAY, MOST, MACHINES, CREW, FOES, BOSSES, FIELD, makes, helps, arrow, shown } from './mill_data.js';
import { Floor, alike, base, cellsOf, turns, ways, halted, lastPiece, solve, places } from './mill_floor.js';
import { Belt, SPEED, EDGE } from './mill_belt.js';
import { planWaves, makeOffer, dealing, applyOption, growFloor, flood, untaught, anyGift } from './mill_waves.js';
import { turnAhead } from './mill_turns.js';
import { LEVELS, OPEN } from './mill_levels.js';
import { bite, against, sortOf, turnOf } from './mill_flow.js';
import { send, work, spill, pour } from './mill_lines.js';
import { TRICKS, creep, thaw } from './mill_boss.js';
import { nightfall, nightStep } from './mill_night.js';
import { lidStep, toss } from './mill_lids.js';
import { useful, rise, scrap, unscrap, picture, slideAt, cameIn } from './mill_yard.js';
export { DT, TPS, FULL_TEMPO, MACHINES, CREW, FOES, BOSSES, FIELD } from './mill_data.js';
export { millBot } from './mill_bot.js';

const BACK = 6; // seconds in which a move can be taken back
export const SLIDE = 6; // seconds before the floor slides in which it says so
// Where there are lines the Rush is a rare thing and a big one, so that it matters whom it is kept for: a golden ball is worth so many
// seconds of what the floor makes and everything it takes from the belt, up to a limit. It is there at the start of every wave, and then
// again after RARE seconds (after LESS, if it was let go too early).
const BALL = 3, FULL = 6, RARE = 14, LESS = 8, ONE = .45, REST = .3; // a ball takes this share of a big one in full, and of what goes beyond it only a part: he never goes in one blow, and a better floor always does more to him
const GROWS = .45; // the big one for a better floor: see girth()
const AID = 5; // seconds of the floor that people really get out of one, measured with devtools/mill/sign.mjs: what is needed counts them in
// seconds to full heat, where the gold begins, when it bursts, rest afterwards
const DEAL = 64; // floors looked at in one step, about a thousandth of a second
const SCARE = 2.2; // so near to the wall come the quick ones of level two
export const RUSH = { up: 2.3, gold: .64, blow: 1.2, cool: 3.4, quick: 2.2 };
const LET = .75; // where people let go: soon after it has turned gold
const ROW = .75; // so far in front of or behind the first one is still the same row
const rolls = q => q.crate === 2 && q.k === 'shot';
const worth = q => (q.d + (q.fire || 0)) * q.n; // of one thing on the belt
const PHASE = [0, .5, .25, .75, .125, .625, .375, .875]; // so that machines take turns instead of all going at once

// seconds until it is at the wall
// First level: something comes down the hook in the middle of every wave, so that the hands are never idle for long. [seconds, machine]
const GIFTS = { 1: [2.4, 'bellows'], 2: [9, 'grease'], 3: [8, s => s.floor.p.filter(p => makes(p.k)).length < 2 ? 'press' : 'bellows'] };
const far = (y, sp) => Math.max(0, y - FIELD.range) / (sp * 1.9) + Math.max(0, Math.min(y, FIELD.range) - FIELD.wall) / sp;

export class MillSim {
  constructor(o) {
    this.o = o; const d = this.d = o.tier ?? 0;
    this.rng = new Rng((o.seed ?? 1) + 7); this.power = o.power ?? 1;
    this.twist = o.twist; this.un = o.un;
    this.endless = !!o.endless;
    this.first = d < 3 && !this.endless && !LEVELS[o.twist];
    const L = this.L = this.first ? LEVELS.first : LEVELS[o.twist] || OPEN;
    Object.assign(this, { ev: [], t: 0, acc: 0, clock: 0, over: 0, ids: 1, wave: 0, wt: 0, phase: 'wait', rest: 0, wall: 100, low: 100, pops: 0, offer: null, hand: null, tale: [], harm: [], foes: [], shots: [], balls: [], crew: [], queue: [], parcels: [], known: new Set() });
    Object.assign(this, { rushing: false, heat: 0, cool: 0, surge: 0, surgeAt: 0, volley: 0, fury: 0, fulls: 0, shifts: 0, jams: 0, golds: 0, best: 0, boss: null });
    this.pace = 1; // how much faster the thumb's time runs than ours: the picture may be in slow motion, a held thumb is not
    this.seen = { idle: 0, packed: 0, fight: 0, loose: 0, alone: 0, ice: 0, lock: 0 }; // what really went wrong, second by second
    this.ease = L.kind ? L.kind ** Math.min(3, o.lost || 0) : 1; // whoever has just lost here meets fewer hit points. Same husks, same stars
    const f = this.floor = new Floor(L.w, L.h); f.merge = !!L.merge;
    f.tray = this.first ? TRAY : MOST; this.belt = new Belt(L.w, L.h); if (L.lines) f.ask = [];
    for (const k in L.crew) this.hire(k, L.crew[k]);
    this.waves = planWaves(this); this.next = this.waves[0]; if (L.lines) this.asks(); this.changed();
    for (const k of L.start) this.deliver(k); if (this.has('hands')) this.hire('gunner');
    if (this.has('stock')) for (let i = 0; i < this.belt.n; i += 3) this.belt.slots[i] = { k: 'shot', d: 1, n: 1, air: 0 }; // every third place: enough to begin with
    this.line(); if (!this.first) this.planning();
    this.sent = [0, 0]; // the wave that got something down the hook last, and how many times
    this.ev.length = 0; this.ev.push({ e: 'deliver', p: f.p[0] });
  }

  // One of the eight rungs of this game's mastery (data/mastery.js): earned, or not in there.
  has(k) { return !!this.un?.includes(k); }
  bagOf(c) { return CREW[c.k].bag + (this.has('bags') ? 2 : 0); }

  // ---------- machines ----------
  machine(k, lv = 1, c) {
    return { id: this.ids++, k, lv, c: c || base(k, lv), cut: !!c, r: 0, x: 0, y: 0, at: 'tray', slot: -1, jam: 0, n: 0, phase: 0, held: null, born: this.t };
  }
  probe(k, lv = 1) { const p = this.machine(k, lv); this.ids--; p.id = -1; return p; } // one to try out, that nobody ever sees
  deliver(k, lv, o = {}) {
    const p = this.machine(k, lv, o.c); if (o.hit) p.hit = o.hit;
    if (o.r) p.r = o.r % ways(p).length; if (o.name) p.name = o.name;
    this.known.add(k); this.parcels.push(p); this.unpack();
    return p;
  }
  unpack() {
    // parcels wait on their hook until there is a place for them
    while (this.parcels.length) {
      const slot = this.freeSlot(); if (slot < 0) return;
      const p = this.parcels.shift(); p.slot = slot;
      p.at = 'tray'; p.born = this.t;
      this.floor.p.push(p); this.changed();
      this.ev.push({ e: 'deliver', p });
    }
  }
  freeSlot(skip) {
    for (let i = 0; i < this.floor.tray; i++) if (!this.floor.p.some(p => p !== skip && p.slot === i && (p.at === 'tray' || (p.at === 'hand' && p.from.at === 'tray')))) return i;
    return -1;
  }
  // How many places the tray shows. Whoever stands in an extra one moves up as soon as there is room.
  places() { return Math.max(TRAY, ...this.floor.p.map(p => (p.at === 'tray' ? p.slot : p.at === 'hand' && p.from.at === 'tray' ? p.from.slot : -1) + 1)); }
  close() { for (const p of this.floor.p) if (p.at === 'tray' && p.slot >= TRAY) { const i = this.freeSlot(p); if (i >= 0 && i < p.slot) p.slot = i; } }
  // Anything about the floor has changed: work out again who helps whom and what comes of it.
  // lid: only a comment came or went. The machines lie as they did, and what a card is worth stays the same (laid).
  changed(lid) {
    this.edits = (this.edits || 0) + 1; if (!lid) this.laid = (this.laid || 0) + 1; this.close(); const was = this.st, f = this.floor, st = this.st = f.stats(), mul = this.surge > 0 ? 3 : 1, kinds = {};
    for (const p of f.p) {
      if (p.at !== 'tray') p.slot = -1; else if (p.slot < 0) p.slot = this.freeSlot(p);
      if (p.at === 'floor' && arrow(p.k)) {
        const q = st.per.get(p.id); p.to = q.to; p.rate = q.cap * mul / TPS; p.out = this.belt.outlet(p);
      }
      if (p.at !== 'floor' || !makes(p.k)) continue;
      const q = st.per.get(p.id), i = kinds[p.k] = (kinds[p.k] ?? -1) + 1;
      p.rate = q.speed * mul / MACHINES[p.k].base; p.phase = PHASE[i % 8];
      p.twin = q.n; p.to = q.to;
      p.n = Math.floor(this.clock * p.rate + p.phase); p.out = this.belt.outlet(p);
    }
    if (this.L.lines && this.phase === 'plan') this.asks(); else if (this.left) this.weigh(); // time may stand still, the numbers do not
    this.best = Math.max(this.best, st.total);
    if (st.full && !was?.full) {
      this.fullAt = this.phase === 'wave' ? this.wt : 0;
      this.fulls++, this.night && (this.night.full = 1); const go = this.t >= this.surgeAt && !this.quiet;
      this.ev.push({ e: 'full', first: this.fulls === 1, surge: go });
      if (go && this.last && !this.flooded) this.sendFlood(44);
      if (go) {
        this.surgeAt = this.t + 20; this.surge = this.has('overtime') ? 4.5 : 3;
        for (const p of f.on()) if (p.rate && arrow(p.k)) p.rate *= 3; else if (p.rate) { p.rate *= 3; p.n = Math.floor(this.clock * p.rate + p.phase); }
        if (this.night) this.night.blast = 1.1; else if (this.foes.some(q => !q.idle)) this.volley = 2.6;
      }
    } else if (was?.full && !st.full) this.ev.push({ e: 'unfull' });
  }
  tempo() {
    return (this.st.full ? FULL_TEMPO : 1) * (this.rushing ? RUSH_TEMPO : 1) * this.beat();
  }
  beat() { return 1 + .15 * this.crew.filter(c => c.k === 'drummer').length; } // everything runs to it, and so do the numbers
  make(p) {
    const M = MACHINES[p.k], q = { k: M.make, d: this.floor.hit(p), n: Math.floor(p.twin + (p.twin % 1 ? (p.odd = !p.odd) : 0)), from: p.id };
    this.ev.push({ e: 'make', p, q, i: this.now }); this.unload(p, q);
  }
  unload(p, q) {
    const ok = this.L.lines ? send(this, p, q) : this.belt.put(p.out, q);
    if (ok) {
      q.sx = p.id; p.held = null;
    } else if (p.held !== q) {
      p.held = q; this.ev.push({ e: 'block', p });
    }
  }

  // ---------- the hand: every one of these is one thing a thumb can do ----------
  grab(id) {
    const p = this.floor.get(id); if (!p || this.hand || this.over || p.ice > 0) return null; // ice holds it to the floor
    p.from = { at: p.at, x: p.x, y: p.y, r: p.r, slot: p.slot }; p.at = 'hand';
    if (this.L.lines) spill(this, p); else p.held = null;
    this.hand = p;
    this.changed(); this.ev.push({ e: 'lift', p });
    return p;
  }
  // deep: the thumb has stayed there on purpose, so what lies there may have to move
  plan(fx, fy, keep, deep) { return this.hand ? this.floor.plan(this.hand, fx, fy, { keep, deep, fight: this.phase === 'wave' }) : null; }
  // Dropped right onto its twin, on the floor or in the tray.
  joins(q) {
    const p = this.hand, f = this.floor; if (!p || !q || q === p || !f.merge || !alike(p, q)) return null;
    const lay = q.at === 'floor' ? f.grown(p, q) : { at: 'tray', c: base(q.k, q.lv + 1), r: 0 };
    if (this.phase === 'wave' && q.at === 'floor' && lay.at === 'tray') return null; // the bigger one has no room anywhere, and this is no time to lose it
    return { type: 'merge', into: q, moves: [], x: q.x, y: q.y, r: q.r, lay };
  }
  guess(q) {
    // what the floor would make if it were dropped like this
    if (!q) return this.st;
    const f = this.floor.clone(), p = f.get(this.hand.id), m = { ...q, into: q.into && f.get(q.into.id), moves: (q.moves || []).map(v => ({ ...v, p: f.get(v.p.id) })) };
    f.put(p, m); return Object.assign(f.stats(), { floor: f });
  }
  put(q) {
    const p = this.hand; if (!p || !q) return this.back();
    const was = this.st.links.length, f = p.from, on = q.into?.at === 'floor'; this.hand = null;
    if (f.at === 'floor' && !q.into) this.keep(p, f, q.moves); else this.was = null;
    const shot = q.into && this.phase === 'plan' ? picture(this, p) : null; // a join can be taken back until Go
    if (this.L.lines && q.into) { spill(this, q.into); pour(p, q.into); }
    const o = this.floor.put(p, q); if (o.at === 'tray') o.slot = -1;
    const same = q.type === 'free' && f.at === 'floor' && f.x === p.x && f.y === p.y && f.r === p.r;
    if (f.at === 'floor' && !same) this.shifts++; this.changed();
    this.unpack(); if (shot) this.binned = { p: o, join: shot };
    this.ev.push({ e: q.type === 'merge' ? 'merge' : 'place', p: o, same, out: on && o.at === 'tray', moves: q.moves, links: this.st.links.length - was, new: f.at === 'tray' });
    if (!this.began && this.first) this.start(); return o;
  }
  back() {
    const p = this.hand; if (!p) return null;
    this.hand = null;
    if (p.from.at === 'gone') { this.lose(p); this.give(p); this.ev.push({ e: 'back', p }); return p; } // its place has slid off the floor
    Object.assign(p, p.from);
    if (p.at === 'tray') p.slot = p.from.slot; this.changed();
    this.ev.push({ e: 'back', p }); return p;
  }
  stow() {
    // let go over the tray
    const p = this.hand; if (!p || p.from.at === 'tray') return this.back();
    const i = this.freeSlot();
    if (i < 0) return this.back();
    this.hand = null;
    p.at = 'tray'; p.slot = i;
    this.changed(); this.ev.push({ e: 'stow', p });
    return p;
  }
  // Where p and whoever made room for it lay before. Moving the same one on and on still leads back to where that began.
  keep(p, home, moves) {
    this.offs = null; // whoever moves something else has another idea
    const w = this.was; if (w && w.id === p.id && !moves.length && this.t - w.t < BACK) { w.t = this.t; return; }
    const at = (q, o) => ({ id: q.id, lv: q.lv, x: o.x, y: o.y, r: o.r });
    this.was = { t: this.t, id: p.id, w: this.floor.w, h: this.floor.h, slides: this.slides, L: [at(p, home), ...moves.map(v => at(v.p, v.p))] };
  }
  // The squares where it lay, as long as everything can still go back there. null: nothing to take back.
  home() {
    const l = !this.hand && this.landing(); if (l) return l;
    const w = this.was, f = this.floor; if (!w || this.t - w.t > BACK || this.hand || w.w !== f.w || w.h !== f.h || w.slides !== this.slides) return null;
    const mine = w.L.map(o => f.get(o.id)); if (mine.some((p, i) => !p || p.lv !== w.L[i].lv || p.ice > 0)) return null;
    const m = f.map(); for (let i = 0; i < m.length; i++) if (mine.includes(m[i])) m[i] = null;
    const ok = w.L.every((o, i) => f.clear(m, cellsOf({ ...mine[i], r: o.r }), o.x, o.y)), p = f.get(w.id), o = w.L[0];
    return ok && (p.x !== o.x || p.y !== o.y || p.r !== o.r) ? { p, c: cellsOf({ ...p, r: o.r }), x: o.x, y: o.y } : null;
  }
  undo() {
    const l = !this.hand && this.landing();
    if (l) { Object.assign(l.p, { at: 'floor', x: l.x, y: l.y, r: l.r }); this.changed(); this.unpack(); this.ev.push({ e: 'undo', p: l.p }); return true; }
    if (!this.home()) return false; const w = this.was; this.was = null;
    for (const o of w.L) Object.assign(this.floor.get(o.id), { at: 'floor', x: o.x, y: o.y, r: o.r });
    this.changed(); this.unpack(); this.ev.push({ e: 'undo', p: this.floor.get(w.id) }); return true;
  }
  rise() { return rise(this); }
  unscrap() { return unscrap(this); }
  scrap(id) { return scrap(this, this.floor.get(id) || this.hand); }
  toss(id) { return this.over ? null : toss(this, id); }
  turn(id) {
    // a tap. On a machine that has stopped, it means "get on with it"
    const p = this.floor.get(id); if (!p) return false;
    if (p.ice > 0) {
      p.ice--; p.creep = 0; this.ev.push({ e: p.ice ? 'chip' : 'thaw', p });
      if (!p.ice) this.changed(); return true;
    }
    if (p.jam > 0) {
      p.jam = 0; this.changed();
      this.ev.push({ e: 'fixed', p }); return true;
    }
    if (p.at === 'floor') {
      const q = this.floor.turned(p);
      if (!q) { this.ev.push({ e: ways(p).length < 2 ? 'round' : 'stuck', p }); return false; }
      this.keep(p, { x: p.x, y: p.y, r: p.r }, []);
      Object.assign(p, { x: q.x, y: q.y, r: q.r, pin: q.pin }); this.changed();
    } else p.r = (p.r + 1) % ways(p).length;
    this.turned = true; this.ev.push({ e: 'turn', p }); return true;
  }
  // The one button: hold to run everything at double speed, let go before it bursts.
  rush(on) {
    if (on === this.rushing || this.over) return;
    if (on) {
      if (this.cool > 0 || this.phase === 'wait' || this.phase === 'plan' || !this.rushOn()) return;
      this.rushing = true; this.before = this.st.goods; this.ev.push({ e: 'rush' });
      return;
    }
    this.rushing = false; const h = this.heat;
    this.heat = 0; if (h < .2) { this.before = null; return this.ev.push({ e: 'puff' }); }
    const gold = h >= RUSH.gold, rare = this.L.lines && !this.night, wind = this.has('wind') ? .6 : 1;
    this.cool = rare ? (gold ? RARE : LESS) * wind : (gold ? RUSH.quick * wind : RUSH.cool) * (this.night ? .4 : 1); this.coolOf = rare ? this.cool : RUSH.cool;
    if (gold) { this.golds++; this.boss && thaw(this); }
    const load = this.volley > 0 && !this.L.lines ? 0 : this.swallow(gold ? 1 : .4), b = this.ball(h, gold, load); this.balls.push(b); this.before = null;
    this.ev.push({ e: 'big', gold, h, load, pow: this.L.lines ? this.strike(b) : b.pow, poor: this.L.lines && this.covered() && this.shot(1, b.goods) < .6 * this.shot(1, this.bare().goods) });
  }
  // The ball that would go if the button were let go at heat h with so much on the belt.
  ball(h, gold, load) {
    const b = { x: this.thick(), y: .3, r: .7 + .4 * h + Math.min(gold ? .9 : .4, load * .022), gold, load, pow: this.blow(h, gold, load) * this.power * (gold && this.has('plate') ? 1.4 : 1), hit: new Set() }; if (!this.L.lines) return b;
    // while the big one is within reach it is thrown at him, and most of it goes through everybody else to get to him
    const him = this.boss?.hp > 0 && !this.boss.idle && this.boss.y < FIELD.range && this.boss; if (him) b.x = him.x;
    // a comment that lands while the button is held takes nothing away: it could not be seen coming
    const now = this.st.goods, was = this.before; b.goods = was && this.shot(1, was) > this.shot(1, now) ? was : now;
    b.left = this.secs(h, gold, load); b.his = him ? b.left * .6 : 0; return b;
  }
  // What this ball would take from those who are there, all of them together: the same rules as in ballStep(). It is what the button says.
  // soon: seconds until it goes. By then they are nearer, and the floor has shot some of them.
  strike(b, soon = 0) {
    const q = { ...b }, hp = new Map(), T = soon + FIELD.len / 9, near = f => !f.idle && f.y - f.sp * T < FIELD.range; let sum = 0, shot = soon ? this.does(this.floor.ask || []) * this.power * soon * RUSH_TEMPO : 0;
    if (soon) for (const f of [...this.foes].sort((a, b) => a.y - b.y)) if (f.k !== 'boss' && !f.idle && f.y - f.sp * soon < FIELD.range && shot > 0) { hp.set(f, Math.max(0, f.hp - shot)); shot -= f.hp; }
    const give = f => { const has = hp.get(f) ?? f.hp - (f.k === 'boss' ? 0 : (f.inc || 0) + (f.burn || 0)); // what is in the air already gets there first
      if (!(q.left > 0) || !(has > 0)) return; const [secs, d] = this.share(q, f, has); q.left -= secs; hp.set(f, has - d); sum += d; };
    // whoever comes into sight while it is still rolling walks right into it
    const late = this.queue.filter(g => g.at - this.wt < T).map(g => { const F = FOES[g.k], hp = this.girth(g) ?? F.hp * this.hard(); return { ...g, y: FIELD.len, hp, max: hp, a: g.a || 0, r: F.r, sp: F.sp * (g.sp || 1) }; });
    for (const f of [...this.foes, ...late].filter(f => !f.idle && Math.abs(f.x - q.x) < q.r + f.r).sort((a, b) => a.y - b.y)) { if (f.k === 'boss') q.his = 0; give(f); }
    for (const f of this.foes) if (near(f)) give(f);
    return sum;
  }
  // Where there are lines: how many seconds of the floor's work one ball is worth, and what that does to those who are there.
  secs(h, gold, load) { return h * (gold ? 1 : .55) * (gold && this.has('plate') ? 1.4 : 1) * BALL + Math.min(FULL, load / Math.max(3, this.st.base)); }
  shot(secs, goods = this.st.goods) { return Math.max(10, against(goods, this.floor.ask || [])) * this.power * secs; }
  // Does a comment or a page lie on the floor? And what the floor does without it: a number that jumps to nothing and back says less than one that stays.
  covered() { return this.floor.lids.some(q => q.on); }
  bare() {
    if (!this.covered()) return this.st; const B = this.bareSt;
    if (B?.edits !== this.edits) { const f = this.floor.clone(); f.can = this.floor.can; f.ask = this.floor.ask; this.bareSt = { edits: this.edits, st: f.stats() }; }
    return this.bareSt.st;
  }
  blow(h, gold, load) { return Math.max(3, this.st.base) * (gold ? 1 : .55) * h + load * .35; }
  // What it would take from them if it were held into the gold now: that is the reason to wait for a full belt. While it is held: if it were let go now.
  promise() {
    const held = this.rushing, gold = !held || this.heat >= RUSH.gold, load = this.volley > 0 && !this.L.lines ? 0 : this.loaded(gold ? 1 : .4).reduce((a, i) => a + worth(this.belt.slots[i]), 0);
    const b = this.ball(held ? this.heat : LET, gold, load); return this.L.lines ? this.strike(b, held ? 0 : RUSH.up * LET) : b.pow;
  }
  // How strong it is, whoever may be there.
  might() { return this.L.lines ? this.shot(this.secs(1, true, this.loaded(1).reduce((a, i) => a + worth(this.belt.slots[i]), 0))) : this.promise(); }
  loaded(share) { const L = []; this.belt.slots.forEach((q, i) => { if (q && !(q.air > 0)) L.push(i); }); return L.slice(0, Math.round(L.length * share)); }
  // The big shot is made of what lies on the belt just then, so nothing that was made too much is made for nothing.
  swallow(share) {
    let sum = 0;
    for (const i of this.loaded(share)) {
      const q = this.belt.slots[i]; sum += worth(q);
      this.belt.slots[i] = null; this.ev.push({ e: 'load', i, q });
    }
    return sum;
  }
  // In the first level it comes when the bellows have been running for a moment, so that the first wave has something to hold on to.
  rushOn() { return !this.first || this.wave > 1 || (this.wave === 1 && this.wt > 7); }
  burst() {
    this.rushing = false; this.heat = 0; this.before = null;
    this.cool = 2.5; this.jams++;
    const L = this.floor.on().filter(p => makes(p.k) && !halted(p));
    const p = L.length ? this.rng.pick(L) : null;
    if (p) {
      p.jam = 1; p.held = null;
      this.changed();
    }
    this.ev.push({ e: 'burst', p });
  }
  thick() {
    let b = 0, bs = -1;
    for (const f of this.foes) {
      if (f.idle || f.y > FIELD.range) continue; let n = 0;
      for (const g of this.foes) if (Math.abs(g.x - f.x) < 1.1 && g.y < FIELD.range) n += Math.min(20, g.hp) / (1 + g.y * .12);
      if (n > bs) { bs = n; b = f.x; }
    }
    return b;
  }

  // ---------- people ----------
  hire(k, n = 1, full = false) {
    const own = { k: CREW[k].wants, d: 1, n: 1 }; // hired from a card, they bring a full bag; volunteers come with nothing
    for (let i = 0; i < n; i++) this.crew.push({ id: this.ids++, k, bag: full && own.k ? Array(CREW[k].bag).fill(own) : [], off: 0, empty: 0, wait: 0, u: 0, x: 0, row: 0, born: this.t });
    const c = this.crew, m = c.length; if (this.L.lines) this.floor.can = this.cans();
    // shoulder to shoulder, every second one a step back
    c.forEach((q, i) => {
      const u = q.u = (i + .5) / m; q.x = (u - .5) * 2 * 2.75;
      q.row = m > 6 ? i % 2 : 0; q.off = (i * 5) % 16;
    });
  }
  // Too weak for who is coming? By the numbers as they are written: 25 against 25 is enough.
  short() { return shown(this.tops()) < shown(this.need()); }
  // The number at the top.
  tops() { return this.L.lines && this.worst && !this.night ? this.worst.hit : this.fired().total; }
  // What really leaves the wall each second. A floor can make more than its gunners can fire; the rest rides round on the belt.
  // hands: what they are too few for, if they are.
  fired() {
    const st = this.st; let hands = '', worst = 1.05;
    if (this.night) return { total: this.bare().total + this.night.rate, hands }; // the big gun takes everything
    if (this.L.lines) {
      const n = {}, can = this.cans(); for (const g of st.goods) n[g.k] = (n[g.k] || 0) + g.n;
      for (const k in n) if (n[k] > can[k] * worst) { hands = k; worst = n[k] / Math.max(.1, can[k]); }
      return { total: st.total, hands }; // it counts the hands already
    }
    const F = this.fires(this.floor, st, this.cans()); return { total: F.total * (st.full ? FULL_TEMPO : 1) * this.beat(), hands: F.hands };
  }
  fires(f, st, can) {
    const kinds = {}; let hands = '', worst = 1.05, total = 0;
    for (const p of f.p) {
      const q = st.per.get(p.id); if (!q?.rate) continue;
      const k = kinds[MACHINES[p.k].make] ||= { n: 0, d: 0 }; k.n += q.goes * q.n; k.d += q.rate;
    }
    for (const m in kinds) {
      const c = can[m], { n, d } = kinds[m]; if (n > c * worst) { hands = m; worst = n / Math.max(.1, c); }
      total += n ? d * Math.min(1, c / n) : 0;
    }
    return { total, hands };
  }
  // The most that these people could fire in a second, bags full.
  hands(k = 'shot') { return this.crew.reduce((a, c) => a + (CREW[c.k].wants === k ? 2 * TPS / CREW[c.k].every : 0), 0); }
  cans() { return { shot: this.hands('shot'), bolt: this.hands('bolt'), pie: this.hands('pie') }; }
  // Where there are lines: who the floor is measured against. In a wave everybody in sight and whoever comes in the next seconds, in between
  // the whole next wave. So the same floor is worth more or less, depending on who walks up to it.
  asks(soon = 8) {
    const on = this.phase === 'wave', L = (on ? this.queue : this.next?.slice(this.shown || 0)) || [];
    this.floor.ask = this.census(this.foes, on ? L.filter(g => g.at - this.wt < soon) : L); this.floor.can = this.cans();
    if (!this.st?.goods) return;
    this.left = this.census(this.foes, L); this.weigh();
    this.st.total = this.does(this.floor.ask); if (on && this.foes.length) this.note();
  }
  // Whose number stands at the top. Before a wave the sort that this floor finds hardest, out of the whole wave: a floor is as good as that.
  // In a wave the one that is most dangerous now, which is the one that takes this floor longest: not the last knight, but the forty behind him.
  // It only changes places with one that is clearly worse. Who comes after them stands below it (see later()).
  weigh() {
    const st = this.bare(), on = this.phase === 'wave', L = this.floor.ask.map(t => ({ k: t.k, turn: turnOf(t), hit: this.does([t], st), all: t.all }));
    for (const q of L) q.long = q.all / Math.max(.1, q.hit) * (on && q.k === this.worst?.k ? 1.25 : 1);
    this.worst = L.sort((a, b) => (on ? b.long - a.long : a.hit - b.hit))[0] || null;
  }
  // The groups of this wave that are still to come, in their order, and what the floor does to each of them.
  later() {
    const all = this.census([], this.queue), st = this.bare(); let was = null;
    return this.queue.filter(g => g.lead).map(g => g.k).filter(k => { const n = k !== was; was = k; return n; }).map(k => ({ k, t: all.find(t => t.k === k) })).map(({ k, t }) => ({ k, turn: turnOf(t), hit: this.does([t], st) }));
  }
  // Every half second: what the floor does to each sort in sight, what it would do if nothing stood still, and how many gunners have nothing to
  // shoot. The last twenty seconds of this are the reason for a loss, with the same numbers that stood at the top.
  note() {
    const gun = this.night?.rate || 0, need = this.need(), T = this.census(this.foes, []), mine = this.boss?.mine, idle = this.floor.on().filter(halted); let st = null;
    if (idle.length) { const g = this.floor.clone(); g.off = new Set(); for (const p of g.p) p.ice = p.jam = 0; st = g.stats(); }
    const hits = {}, free = {}; for (const t of T) { hits[t.k] = this.does([t]) + gun; free[t.k] = st ? this.does([t], st) + gun : mine ? Math.max(hits[t.k], this.boss.was || 0) : hits[t.k]; }
    const slow = this.floor.on().find(p => arrow(p.k) && this.st.per.get(p.id)?.pass < .75), p = idle[0], C = this.crew.filter(c => CREW[c.k].wants);
    const stop = mine ? 'stolen' : !p ? '' : p.ice > 0 ? 'ice' : p.jam > 0 ? 'jam' : this.floor.off.size ? 'lock' : 'lid';
    this.tale.push({ t: this.t, need, hits, free, n: mine ? 1 : idle.length, stop, slow: slow?.k, empty: gun ? 0 : C.filter(c => !c.bag.length).length / Math.max(1, C.length) });
    if (this.tale.length > 60) this.tale.shift();
    // and for the whole wave: how long something stood still, and what the floor did meanwhile to those it finds hardest, instead of what it could have done
    const low = Object.keys(hits).sort((a, b) => hits[a] - hits[b])[0]; if (stop && low) { const q = this.toll[stop] ||= { secs: 0, hit: 0, free: 0, n: 1 }; q.secs += .5; q.hit += hits[low] / 2; q.free += free[low] / 2; q.n = Math.max(q.n, idle.length); }
  }
  // Those in sight and those still to come, sort by sort: how many, what one of them takes on average, and what they have together.
  // Counted in what our machines do without the island's help. The boss counts half: he walks behind the others.
  census(foes, queue) {
    const T = {}, add = (g, hp, max, a = 0) => {
      const k = g.k, t = T[k] ||= { k, hp: 0, a, all: 0, n: 0 }; t.hp += max; t.n++; t.all += hp * (k === 'boss' ? .5 : 1); t.a = Math.max(t.a, a);
      if (g.wet) t.wet = 1; if (g.pop) t.pop = g.pop / this.power; if (g.row) { t.row = 1; t.near = g.near; }
    };
    for (const f of foes) if (f.hp > 0) add(f, f.hp, f.max, f.a);
    for (const g of queue) { const hp = this.girth(g); add(g, hp, hp, g.a); }
    const L = Object.values(T); for (const t of L) { t.hp /= t.n * this.power; t.all /= this.power; t.a /= this.power; }
    return L;
  }
  // What this floor (or the one of a forecast) and these people really do to those sorts every second.
  does(ask, st = this.st) { return against(st.goods, ask, this.cans()) * (st.full ? FULL_TEMPO : 1) * this.beat(); }
  // The same for any floor and any people, without the drummer. Where there are no lines: what they can fire of it.
  worth(f, st, ask, can) {
    if (ask) return against(st.goods, ask, can) * (st.full ? FULL_TEMPO : 1);
    return this.fires(f, st, can).total * (st.full ? FULL_TEMPO : 1);
  }
  // What a shot really takes off f.
  gets(q, f) { return q.k === 'gun' ? q.d : f.pop ? f.pop : bite(q.d, f.a) + (f.wet ? 0 : q.fire || 0); }
  reach(c, dt) {
    // take what you can use as it goes past
    const w = CREW[c.k]; if (!w.wants || this.night || (c.wait -= dt) > 0) return; // at night the belt feeds the big gun
    if (this.crew.some(q => q.k === c.k && q.bag.length < c.bag.length - 1)) return; // after you: nobody stands there empty while a neighbour hoards
    const B = this.belt, i = B.index(B.H + c.u * B.W);
    for (const k of [0, -1, 1]) {
      const j = (i + k + B.n) % B.n, q = B.slots[j];
      if (!q || q.air > 0 || q.k !== w.wants || c.bag.length + q.n > this.bagOf(c) + 1) continue;
      B.slots[j] = null; for (let a = 0; a < q.n; a++) c.bag.push(q);
      if (c.empty > .5) this.ev.push({ e: 'armed', c }); c.empty = 0; c.had = 1;
      c.wait = .11; this.ev.push({ e: 'pick', c, q, j });
      return;
    }
  }
  aim(c) {
    let b = null, bs = 1e9;
    for (const f of this.foes) {
      if (f.idle || f.y > FIELD.range || f.hp - f.inc - f.burn <= .01) continue;
      const v = f.y + Math.abs(f.x - c.x) * .4 - (f.k === 'boss' ? -2 : 0);
      if (v < bs) { bs = v; b = f; }
    }
    return b;
  }
  // A barrel goes for the fullest row in sight, for the end of it that is nearer to x, and from there to the other: [who is first, which way].
  row(x) {
    const L = this.foes.filter(g => !g.idle && g.y < FIELD.range && g.hp - g.inc - g.burn > .01); let R = [];
    for (const f of L) { const r = L.filter(g => Math.abs(g.y - f.y) < ROW); if (r.length > R.length) R = r; }
    R.sort((a, b) => a.x - b.x); const way = R[0].x + R.at(-1).x > 2 * x ? 1 : -1; return [way > 0 ? R[0] : R.at(-1), way];
  }
  shoot(c) {
    let f = this.aim(c), way = 0; if (!f) return false;
    const q = c.bag.shift(), d = q.d * this.power; if (rolls(q)) [f, way] = this.row(c.x);
    const dist = Math.hypot(f.x - c.x, f.y);
    const o = { k: q.k, x: c.x, y: 0, x0: c.x, y0: 0, f, d, fire: q.fire * this.power || 0, crate: q.crate, way };
    f.inc += o.inc = this.gets(o, f); c.fl = 1;
    this.shots.push({ ...o, t: 0, T: dist / (q.k === 'pie' ? 12 : 21), by: c });
    this.ev.push({ e: 'shot', c, k: q.k, big: q.d > 2, i: this.now, f }); return true;
  }

  // ---------- husks ----------
  // the first ones stand there from the beginning, so you know what this is about
  line() {
    for (const g of this.next.slice(0, 12)) this.spawn(g, true);
    this.shown = Math.min(12, this.next.length);
  }
  spawn(g, idle) {
    const F = FOES[g.k], hp = g.hp ?? F.hp * this.hard();
    const f = { id: this.ids++, k: g.k, x: g.x, y: idle ? 6.7 + (g.at || 0) * .5 : FIELD.len + (g.y || 0), hp, max: hp, inc: 0, sp: F.sp * (g.sp || 1), hit: F.hit * (g.k === 'boss' || this.wave < 3 ? 1 : this.L.soft || 1), r: F.r, s: F.s, w: g.w ?? this.rng.n(), idle: !!idle, at: .6, fl: 0, burn: 0, back: 0, a: g.a || 0 };
    if (g.wet || g.pop || g.row) Object.assign(f, { wet: g.wet, pop: g.pop, row: g.row, near: g.near, s: F.s * (g.big || 1) });
    if (g.dash) { f.dash = g.dash; f.hit = .8; }
    this.foes.push(f); if (g.k === 'tin') cameIn(this);
    if (g.k === 'boss') {
      f.b = g.b ?? this.o.boss ?? this.o.region ?? 0;
      this.boss = f; f.B = BOSSES[f.b];
      f.did = 0; f.act = 0;
      this.ev.push({ e: 'boss', f });
    }
    return f;
  }
  hard() { return this.d < 3 ? 1 : 1 + (this.d - 2) * .16; } // for waves that are made up as we go
  // Before every wave but those of the first level time stands still, until somebody says Go: nothing runs, nothing is used up, and
  // everything can be moved, turned, joined and put away. The forecast is for the wave that waits.
  planning() {
    this.phase = 'plan'; if (this.L.lines) this.asks();
    this.changed(); this.ev.push({ e: 'plan', w: this.wave + 1 });
  }
  // Not with an empty floor at the very beginning: that would only be a slip of the thumb.
  ready() { return this.phase === 'plan' && !this.over && (this.began || this.floor.on().some(p => makes(p.k))); }
  go() {
    if (!this.ready()) return false; if (this.hand) this.back();
    this.ev.push({ e: 'go' }); if (this.began) this.beginWave(); else this.start(); return true;
  }
  start() {
    this.began = true; this.beginWave();
    for (const f of this.foes) f.idle = false;
  }
  beginWave() {
    this.wave++; this.toll = {}; this.binned = null; this.wt = this.slid = 0; this.slideT = 99; if (this.L.lines) this.cool = 0; this.fullAt = this.st?.full ? 0 : null; this.tinAt = this.tinWas = null;
    this.phase = 'wave'; const L = this.next; this.askT = 0; if (this.L.lines) this.must = this.need(L, []);
    this.queue = L.slice(this.shown || 0).map(g => ({ ...g })).sort((a, b) => a.at - b.at);
    this.shown = 0; this.next = this.ahead();
    this.script = this.wave === this.waves.length ? 'end' : '';
    this.ev.push({ e: 'wave', w: this.wave, of: this.waves.length, last: this.wave === this.waves.length, boss: L.some(g => g.k === 'boss') }); // a boss brings his own card
  }
  ahead() { const w = this.waves[this.wave]; return typeof w === 'function' ? w() : w || null; } // some waves are only decided when it is their turn
  // Seconds in which he has to fall, from this far away: he comes in fast, then walks slowly, and half the wall may go. The night shift
  // sends him back once, which is worth another half minute.
  leftFor(y, dark = !!this.night) {
    const F = FOES.boss, slow = this.first ? .58 : .4, far = Math.max(0, y - 5.6) / F.sp / 2.3 + Math.min(y, 5.6) / F.sp / slow;
    if (this.first) return Math.max(8, far);
    return Math.max(8, far + this.wall / 2 / F.hit * 2.2 + (this.L.night && !dark ? 30 : 0));
  }
  // What goes out every second: the floor, and at night the big gun as well.
  made() { return this.st.total + (this.night?.rate || 0); }
  // What has to leave the wall every second so that nobody in this wave gets to it. The cards and the bar both show exactly this.
  // First everything they have, divided by the time there is, and a Rush now and then counts as time won; then L.gauge brings that down to what it really takes, because the Rush
  // and the thrown comments do a part of it: [of the horde, of the boss], measured with devtools/mill/fit.mjs.
  need(L = this.phase === 'wave' ? this.queue : this.next || [], foes = this.phase === 'plan' ? [] : this.foes, dark) {
    const wt = this.phase === 'wave' ? this.wt : 0, A = [], [few, him] = this.L.gauge; let sum = 0, n = 0;
    for (const f of foes) if (f.k !== 'boss') A.push([far(f.y, f.sp), f.hp]);
    for (const g of L) if (g.k !== 'boss') A.push([g.at - wt + far(FIELD.len, FOES[g.k].sp * (g.sp || 1)), g.hp ?? FOES[g.k].hp * this.hard()]);
    A.sort((a, b) => a[0] - b[0]);
    const c = this.phase === 'wave' ? this.cool : 0, aid = this.L.lines ? t => (t < c ? 0 : 1 + Math.floor((t - c) / (RARE + 2))) * AID : () => 0;
    for (const [t, hp] of A) { sum += hp / this.power * few; n = Math.max(n, sum / (Math.max(5, t) + aid(t))); }
    const coming = L.find(g => g.k === 'boss'), b = dark || (this.boss?.hp > 0 ? this.boss : coming && { hp: this.girth(coming), y: FIELD.len });
    return (b ? Math.max(n, n / 2 + b.hp / this.power / this.leftFor(b.y, !!dark) * him) : n) * (dark || this.night ? this.L.dim || 1 : 1);
  }
  hurt(f, d, o = {}) {
    if (f.hp <= 0) return 0;
    if (f.a && o.t != null && o.k !== 'gun') d = bite(d, f.a); // a shot: armour takes its bite. Fire gets past it, and so does the big gun
    if (f.pop && o.t != null && o.k !== 'gun') d = f.pop; // a balloon, whatever it was
    if (f.dash && f.y > SCARE && !this.rushing && !(this.fury > 0)) d = Math.min(d, f.hp - .5); // too quick for plain shooting until they are close: a Rush gets them sooner
    const got = Math.min(f.hp, d);
    f.hp -= d; f.fl = 1;
    if (!f.wet && !f.pop) f.burn += o.fire || 0;
    if (f.k === 'boss' || f.max > 10) this.ev.push({ e: 'hit', f, d: got, big: o.big });
    if (f.hp <= .001) {
      f.hp = 0; this.pops++;
      this.ev.push({ e: 'pop', f, x: f.x, y: f.y, k: f.k, big: o.big });
      if (f.k === 'boss') this.fallen(f);
    }
    return got;
  }
  // He takes everything of his with him: ice, padlocks, pages, and what he stole.
  fallen(f) {
    if (this.over) return; const F = this.floor; F.off.clear(); this.duel = this.t - (f.met ?? this.t);
    F.lids = F.lids.filter(q => q.kind !== 'page'); F.cover();
    thaw(this); this.changed();
    if (f.mine) { this.give(f.mine); f.mine = null; }
    if (this.endless) this.boss = null; this.won();
  }
  land(q) {
    const f = q.f;
    if (q.k === 'pie') {
      f.inc -= q.inc ?? q.d; let n = 0;
      for (const g of this.foes) if (g.hp > 0 && Math.hypot(g.x - q.x, g.y - q.y) < 1.15 && n++ < 6) this.hurt(g, q.d, q);
      this.ev.push({ e: 'splat', x: q.x, y: q.y }); return;
    }
    f.inc -= q.inc ?? q.d; let left = q.d; const barrel = rolls(q);
    if (f.hp > 0) {
      this.ev.push({ e: 'tick', x: f.x, y: f.y, f, q, lost: f.a ? 1 - this.gets(q, f) / (q.d + (q.fire || 0)) : 0, spare: q.crate === 1 ? q.d / Math.max(.01, f.hp) : 0 }); // lost: what armour kept out. spare: how much too big a crate was
      left = barrel ? (this.gets(q, f) >= f.hp ? q.d : 0) : q.k === 'bolt' ? q.d : q.crate || f.pop ? 0 : q.d - f.hp - (f.a || 0); this.hurt(f, q.d, q);
    }
    q.n = (q.n || 0) + 1;
    if (left < .05 || (q.k === 'bolt' && q.n > 2) || (barrel && q.n >= ROLL)) return; // what is left over goes on to the next one behind. A barrel does so as long as they fall
    let b = null, bs = 1e9;
    for (const g of this.foes) {
      if (g === f || g.hp - g.inc <= 0 || g.y < f.y - 1 || g.y > FIELD.range + 1 || (barrel && Math.hypot(g.x - q.x, g.y - q.y) > 2.2)) continue;
      const v = Math.hypot((g.x - q.x) * 1.4, g.y - q.y);
      if (v < bs && v < 4.5) { bs = v; b = g; }
    }
    if (b) {
      const inc = this.gets({ ...q, d: left }, b); b.inc += inc;
      Object.assign(q, { f: b, d: left, inc, x0: q.x, y0: q.y, t: 0, T: Math.max(.03, bs / (barrel ? 9 : 21)) });
      this.shots.push(q);
    }
  }
  won() {
    if (this.over || this.endless) return; this.over = 1;
    for (const f of this.foes) if (f.hp > 0) {
      f.hp = 0; this.pops++;
      this.ev.push({ e: 'pop', f, x: f.x, y: f.y, k: f.k, last: 1 });
    }
    this.queue.length = 0; this.rushing = false;
    this.ev.push({ e: 'win' });
  }

  // ---------- one step ----------
  update(dt = DT) {
    this.acc += dt;
    while (this.acc >= DT - 1e-9) {
      this.acc -= DT; this.step();
      if (this.offer || this.phase === 'plan') { this.acc = 0; break; }
    }
  }
  step() {
    if (this.offer || this.phase === 'plan') return; this.t += DT;
    const dt = DT, B = this.belt;
    if (this.over) { this.balls.length = 0; return; }
    if (this.surge > 0 && (this.surge -= dt) <= 0) { this.surge = 0; this.changed(); }
    if (this.fury > 0) this.fury -= dt;
    if (this.cool > 0 && !this.rushing) this.cool = Math.max(0, this.cool - dt);
    if (this.rushing) { this.heat += dt * this.pace / RUSH.up; if (this.heat >= RUSH.blow) this.burst(); }
    const k = this.tempo(), c0 = Math.floor(this.clock); this.clock += TPS * k * dt;
    for (let i = c0 + 1; i <= Math.floor(this.clock); i++) this.tick(i);
    B.move(SPEED * k * dt); for (const q of B.slots) if (q && q.air > 0) q.air -= dt;
    let idle = 0, want = 0;
    for (const c of this.crew) {
      this.reach(c, dt); if (!CREW[c.k].wants) continue;
      want++;
      if (!c.bag.length) {
        c.empty += dt; idle++;
        if (c.empty >= .5 && c.empty - dt < .5) this.ev.push({ e: 'empty', c });
      }
    }
    if (this.soon > 0 && (this.soon -= dt) <= 0) this.finale();
    if (this.volley > 0) {
      this.volley -= dt;
      if (this.volley <= 0 || (this.volley < 1.45 && this.crew.every(c => c.bag.length >= 2 || !CREW[c.k].wants))) {
        this.volley = 0; this.fury = 3;
        this.loose = 1; this.ev.push({ e: 'volley' });
      }
    }
    if (this.L.lines && (this.askT = (this.askT || 0) - dt) <= 0) { this.askT = .5; this.asks(); }
    if (this.boss) creep(this, dt); if (this.night) nightStep(this, dt);
    if (this.L.junk || this.floor.lids.length) lidStep(this, dt);
    if (this.L.scroll && this.phase === 'wave' && !this.night) {
      // at the seconds that the level has set for this wave, and said a good while before
      const at = slideAt(this), was = this.slideT; this.slideT = at ? at - this.wt : 99;
      if (was > SLIDE && this.slideT <= SLIDE) this.ev.push({ e: 'slidesoon' });
      if (this.slideT <= 0) { this.slid++; this.slide(); }
    }
    this.fight(dt, idle / Math.max(1, want)); this.fly(dt);
    this.waveStep(dt);
  }
  tick(i) {
    this.now = i;
    for (const p of this.floor.p) {
      if (p.at !== 'floor' || !p.rate || halted(p) || arrow(p.k)) continue;
      if (p.held) {
        this.unload(p, p.held);
        if (p.held) { p.n = Math.floor(i * p.rate + p.phase); continue; }
      }
      const n = Math.floor(i * p.rate + p.phase + 1e-6);
      if (n > p.n) { p.n = n; this.make(p); }
    }
    if (this.L.lines) for (const p of this.floor.p) if (p.at === 'floor' && arrow(p.k) && !halted(p)) work(this, p, i);
    if (this.volley > 0) return; const all = this.loose;
    this.loose = 0;
    for (const c of this.crew) {
      const w = CREW[c.k]; if (!w.wants || !c.bag.length) continue;
      const e = this.fury > 0 || c.bag.length >= w.quick ? w.every / 2 : w.every;
      if (all || (i + c.off) % e === 0) this.shoot(c);
    }
  }
  fight(dt, idle) {
    const L = this.foes; let near = 0;
    L.sort((a, b) => a.y - b.y);
    for (let i = 0; i < L.length; i++) {
      const f = L[i]; f.fl = Math.max(0, f.fl - dt * 5);
      if (f.idle) continue;
      if (f.burn > 0) {
        const d = Math.min(f.burn, dt * Math.max(4, f.burn * 2.5)); f.burn -= d;
        this.hurt(f, d); if (f.hp <= 0) continue;
      }
      if (f.back > 0) {
        f.back -= dt; f.y = Math.min(FIELD.len, f.y + dt * 3.2);
        continue;
      }
      if (f.k === 'boss' && this.bossStep(f, dt)) continue;
      const stop = FIELD.wall + (f.k === 'boss' ? .7 : f.k === 'brute' ? .3 : 0);
      let sp = f.sp;
      if (f.y > FIELD.range && f.k !== 'boss') sp *= 1.9; // no strolling before they can be hit
      else if (f.dash > 0) this.dash(f);
      if (this.L.mop && !this.queue.length && L.length <= this.L.mop && f.k !== 'boss' && !f.dash) sp *= 1.9;
      if (f.k === 'boss') sp *= !f.did ? 2.3 : this.first ? .58 : .4; // he comes in fast, so that he can be seen, and takes his time after that
      for (let j = i - 1; j >= 0 && j > i - 14; j--) {
        const g = L[j];
        if (g.k !== 'boss' && Math.abs(g.x - f.x) < (g.r + f.r) * .8 && f.y - g.y < g.r + f.r && f.y - g.y >= 0) {
          if (g.at0) sp = 0; else f.x += Math.sign(f.x - g.x || f.w - .5) * dt * .5;
          break;
        }
      }
      f.x = clamp(f.x, -FIELD.half, FIELD.half);
      if (f.y > stop) {
        f.y = Math.max(stop, f.y - sp * dt); f.at0 = false;
        f.mv = sp > 0;
      } else {
        f.at0 = true; f.mv = false;
        near++;
        if ((f.at -= dt) <= 0) {
          f.at = f.k === 'boss' ? 2.2 : 1.15;
          if (this.knock(f, f.hit)) return;
        }
      }
    }
    this.foes = L.filter(f => f.hp > 0); if (!this.foes.length) return;
    const S = this.seen; S.fight += dt;
    S.idle += dt * idle; if (this.belt.count() > this.belt.n * .9) S.packed += dt;
    if (this.floor.inTray().length) S.loose += dt;
    if (this.floor.on().some(p => p.ice > 0)) S.ice += dt; if (this.floor.on().some(p => p.lock)) S.lock += dt;
    if (this.floor.on().some(p => helps(p.k) && !this.st.per.get(p.id)?.by)) S.alone += dt;
  }
  // Something hits the wall (or, in the night shift, the door). True if that was the end of it.
  knock(f, d) {
    if (this.has('planks')) d *= .75;
    this.wall = Math.max(0, this.wall - d); this.low = Math.min(this.low, this.wall);
    this.ev.push({ e: 'knock', f, d }); this.harm.push([this.t, f.k, d]); if (this.harm.length > 200) this.harm.shift();
    if (this.wall > 0 || this.god) return false;
    this.over = -1; this.ev.push({ e: 'breach' }); return true;
  }
  // A machine leaves the floor for a while, or comes back by way of the tray.
  lose(p) {
    if (this.hand === p) this.hand = null;
    this.floor.p.splice(this.floor.p.indexOf(p), 1); if (this.L.lines) spill(this, p); else p.held = null;
    this.changed(); this.unpack();
  }
  give(p) { p.at = 'tray'; p.slot = -1; p.r = 0; this.parcels.push(p); this.unpack(); }
  // Infinite Scroll: one row down. Whatever sticks out at the bottom goes into the tray, or waits on the hook if that is full.
  slide() {
    const f = this.floor, out = [];
    for (const p of f.on()) if (++p.y + cellsOf(p).h > f.h) out.push(p);
    const h = this.hand; // a machine in the hand would go back to where its place is now
    if (h?.from.at === 'floor' && ++h.from.y + ways(h)[h.from.r % ways(h).length].h > f.h) h.from = { ...h.from, at: 'gone' };
    for (const p of out) { f.p.splice(f.p.indexOf(p), 1); this.parcels.push(p); }
    this.slides = (this.slides || 0) + 1; this.changed();
    this.ev.push({ e: 'slide', out }); this.unpack(); this.offs = { t: this.t, L: out.sort((a, b) => b.c.length - a.c.length).map(p => p.id) };
  }
  // What has slid off can go straight back: the best place where it fits just now, for one tap.
  landing() {
    const F = this.offs; if (!F || this.t - F.t > 10) return null;
    if (F.edits === this.edits) return F.spot;
    F.edits = this.edits; F.spot = null; let b = -1;
    for (const id of F.L) {
      const p = this.floor.get(id); if (p?.at !== 'tray') continue; const g = this.floor.clone(), c = g.get(id);
      for (const q of places(g, c)) {
        Object.assign(c, { at: 'floor', ...q }); const v = this.does(g.ask, g.stats()) + (q.r === p.r ? .01 : 0);
        if (v > b) { b = v; F.spot = { p, c: cellsOf({ ...p, r: q.r }), x: q.x, y: q.y, r: q.r }; }
      }
      if (F.spot) break;
    }
    return F.spot;
  }
  // Who would fall next time.
  sliding() { return this.floor.on().filter(p => p.y + cellsOf(p).h >= this.floor.h); }
  // How much the big one takes. The level says it, and what a floor is expected to do to him by then. Floors differ by far more than that: for a
  // better one he is bigger, but much more slowly (GROWS), so that he does not melt and a better floor is still worth it.
  girth(g) {
    const E = this.L.expects; if (g.k !== 'boss' || !E || g.sure) return g.hp;
    const now = this.does([{ k: 'boss', hp: g.hp / this.power, a: (g.a || 0) / this.power, all: 1, n: 1 }], this.bare()) / this.beat(); // a drummer is yours, and does not make him stronger
    return g.hp * Math.max(1, (now / E) ** GROWS);
  }
  // Settled when the wave before him is over: the number on the last cards is his real one, and all that is built from then on counts in full.
  settle() { const g = Array.isArray(this.next) && this.next.find(g => g.k === 'boss'); if (g && !g.sure) { g.hp = this.girth(g); g.sure = 1; } }
  // Together they last about as long as they need to the wall, and never less than until they are close to it.
  dash(f) { f.hp = f.max = Math.max(f.hp, this.fired().total * this.power * (FIELD.range - FIELD.wall) / f.sp * .8 / f.dash); f.dash = -1; }
  bossStep(f, dt) {
    if (f.y < FIELD.range) f.met ??= this.t; // from here on the clock runs that the result shows
    if (this.L.night && !this.night && f.hp < f.max * this.L.night && !(f.act > 0)) nightfall(this, f);
    if (this.L.finale && !this.soon && !this.last && f.hp < f.max * this.L.finale && f.did) this.soon = .8;
    return TRICKS[f.B.does]?.(this, f, dt);
  }
  stomp(f) {
    let n = 0;
    this.belt.slots.forEach((q, i) => {
      if (q) { n++; this.ev.push({ e: 'spill', i, q }); }
    });
    this.belt.slots.fill(null); for (const p of this.floor.p) p.held = null; // the only one who may take goods away, and he does it for all to see
    for (const c of this.crew) { c.bag.length = 0; c.empty = 9; }
    this.ev.push({ e: 'stomp', f, n, first: f.did === 1 });
    if (f.did === 1 && this.first) this.soon = 1.4;
  }
  // He has just emptied the belt. Now people come up the ladder with nothing in their hands, and the last machine comes down the hook.
  finale() {
    const n = this.crew.length < 6 ? 5 : 4; this.hire('gunner', n);
    this.ev.push({ e: 'volunteers', n }); this.lastOne();
  }
  sendFlood(n) {
    this.flooded = 1;
    for (const g of flood(this, n)) this.queue.push({ ...g, at: this.wt + g.at });
    this.queue.sort((a, b) => a.at - b.at); this.ev.push({ e: 'flood', n });
  }
  // Whatever has been built, what comes now closes the floor for good: one machine cut to the gap if a move or two will do,
  // otherwise one for every gap. Machines still waiting in the tray are counted as if they were laid the easiest way.
  lastOne() {
    const f = this.floor.clone(); // one that is being held just now counts as lying where it came from
    if (this.hand) Object.assign(f.get(this.hand.id), this.hand.from);
    const q = lastPiece(f, this.rng);
    if (q && q.moves < 4) return this.bigPress(q.c, q.moves);
    const g = f.clone(), loose = g.inTray(); let stay = 0;
    if (loose.length) {
      const way = solve(g, this.rng);
      if (!way && loose.length >= f.tray) { this.last = this.floor.get(loose[0].id); return this.last; } // nowhere to put another one
      // If there is no room for what lies in the tray, it may stay there: the gaps are closed without it, so the star is never out of reach.
      if (way) for (const w of way) Object.assign(g.get(w.id), { at: 'floor', x: w.x, y: w.y, r: w.r }); else stay = 1;
    }
    const gaps = g.gaps().sort((a, b) => a.length - b.length);
    if (!gaps.length) { this.last = this.floor.get(loose[0]?.id); return this.last; }
    gaps.forEach((c, i) => {
      const end = i === gaps.length - 1;
      if (c.length < 3) this.last = this.deliver(c.length > 1 ? 'bellows' : 'grease');
      else if (end) this.bigPress(c, stay ? 0 : loose.length);
      else this.last = this.deliver('press', 1, { c });
    });
  }
  bigPress(c, moves) {
    // it never lies the right way round already: turning it is half the fun
    const T = turns(c), n = T[0].length, was = this.floor.clone();
    if (this.hand) Object.assign(was.get(this.hand.id), this.hand.from);
    this.last = this.deliver('press', 2, { c: T[0], hit: Math.max(1, Math.min(6, n - 1), ...this.floor.p.filter(p => p.k === 'press').map(p => this.floor.hit(p))), name: 'The Big Press' });
    const m = was.map(), lies = r => {
      const t = turns(this.last.c)[r];
      for (let y = 0; y + t.h <= was.h; y++) for (let x = 0; x + t.w <= was.w; x++) if (was.clear(m, t, x, y)) return true;
      return false;
    };
    if (!moves) for (let r = 0; r < T.length; r++) if (!lies(r)) { this.last.r = r; break; }
    this.last.moves = moves; return this.last;
  }
  fly(dt) {
    const S = this.shots;
    if (S.length) {
      this.shots = [];
      for (const q of S) {
        q.t += dt; const f = q.f, tx = f.x, ty = f.y, k = Math.min(1, q.t / q.T);
        q.x = q.x0 + (tx - q.x0) * k; q.y = q.y0 + (ty - q.y0) * k;
        if (k >= 1) this.land(q); else this.shots.push(q);
      }
    }
    const L = this.balls;
    for (const b of L) {
      b.y += dt * (b.junk ? 11 : 9);
      for (const f of this.foes) if (f.hp > 0 && !f.idle && !b.hit.has(f.id) && Math.hypot(f.x - b.x, f.y - b.y) < b.r + f.r) {
        b.hit.add(f.id); const big = f.k === 'boss';
        if (b.left != null) {
          // it is made of what the floor makes, so armour and crowds treat it as they treat the pieces, and everybody it hits uses it up
          if (big) b.his = 0; if (b.left <= 0) break; this.wear(b, f);
        } else this.hurt(f, b.pow * (big ? 2.2 : 1), { big: 1 });
        if (f.hp > 0 && !big) f.back = .28;
      }
    }
    // what it had left when it was through goes to whoever stands nearest to the wall
    if (this.L.lines) for (const b of L) if (b.left > .05 && b.y > FIELD.range) for (const f of this.foes) if (b.left > 0 && f.hp > 0 && !f.idle && f.y < FIELD.range) this.wear(b, f);
    this.balls = L.filter(b => b.y < FIELD.len + 1);
  }
  // b: a ball that is worth b.left seconds of the floor. f takes as many of them as it needs.
  wear(b, f) { const [secs, d] = this.share(b, f, f.hp); if (secs > 0) { this.hurt(f, d + .01, { big: 1 }); b.got = (b.got || 0) + d; } b.left -= secs; }
  // How many seconds of it go into f, who has hp left, and what they do to him. b.raw: what the big one had of this ball already.
  share(b, f, hp) {
    const v = (b.does ??= {})[f.k + f.max + '/' + f.a + (f.pop || '') + (f.wet || '')] ??= Math.max(10, against(b.goods, [sortOf(f, this.power)])) * this.power, own = Math.max(0, b.left - b.his); if (f.k !== 'boss') { const secs = Math.min(own, hp / v); return [secs, secs * v]; }
    const full = (f.from || f.max) * ONE, sum = x => Math.min(x, full) + Math.max(0, x - full) * REST, was = b.raw || 0, d = sum(was + own * v) - sum(was); b.raw = was + own * v;
    return d > hp ? [own * hp / d, hp] : [own, d];
  }
  waveStep(dt) {
    if (this.phase === 'wave') {
      this.wt += dt; this.lesson(dt);
      while (this.queue.length && this.queue[0].at <= this.wt) this.spawn(this.queue.shift());
      // something comes down the hook in the middle of a wave: [seconds, machine], or several of them
      const gifts = [this.L.all ? [9, anyGift] : (this.first ? GIFTS : this.L.gifts)?.[this.wave] || []].flat(2), g = this.sent[0] === this.wave ? this.sent[1] : 0;
      if (gifts.length > g * 2 && this.wt > gifts[g * 2] && !this.hand) {
        this.sent = [this.wave, g + 1]; const w = gifts[g * 2 + 1], k = typeof w === 'function' ? w(this) : w;
        const got = this.first ? k : useful(this, k); if (got) this.deliver(got, 1, { r: untaught(this, got) });
      }
      if (this.last && !this.flooded && this.t - this.last.born > 17) this.sendFlood(22); // he does not wait for ever
      if (!this.queue.length && !this.foes.length) {
        this.phase = 'rest'; this.rest = 1.1; if (this.wave < this.waves.length) this.wall = Math.min(100, this.wall + 15); // before the cards are found: what is needed against the big one hangs on it
        this.turning = turnAhead(this); this.deal = null; this.next = this.ahead();
        const grow = this.first ? this.wave === 2 : !!this.L.swell?.includes(this.wave); // the floor gets bigger, and there is room to breathe again
        this.ev.push({ e: 'clear', w: this.wave, grow });
        if (grow) growFloor(this); this.settle();
      }
    } else if (this.phase === 'rest' && (this.dealOn(), !this.hand) && (this.rest -= dt) <= 0) {
      if (this.wave >= this.waves.length) return this.won();
      this.phase = 'offer';
      while (this.turning) this.dealOn(); // hardly ever
      const D = this.deal; if (D?.got && D.laid === this.laid) { this.rng.s = D.got.dice; this.offer = D.got.offer; } else this.offer = makeOffer(this, true);
      this.deal = null; if (!this.offer) this.then();
    }
  }
  // The first ones in armour do not come before the machine that is meant for them has something to do, or has been there for a while.
  lesson(dt) {
    const k = this.L.waves?.[this.wave - 1]?.until; if (!k || this.learnt) return;
    const mine = [...this.floor.p, ...this.parcels].filter(p => p.k === k); if (mine.length) this.had = (this.had || 0) + dt;
    if (this.had > 16 || this.wt > 60 || mine.some(p => p.at === 'floor' && this.st.per.get(p.id)?.by)) { this.learnt = 1; return; }
    const i = this.queue.findIndex(g => g.a); if (i >= 0 && this.queue[i].at - this.wt < 1) for (const g of this.queue.slice(i)) g.at += dt;
  }
  // The next cards are found while everybody catches his breath: so many floors looked at in every step of the rules, counted and not timed,
  // so that the same play gets the same cards on every phone. If the floor is changed meanwhile it begins again; if that was too late, the
  // cards come all the same, and their numbers a moment afterwards (think() in js/view/mill.js).
  dealOn() {
    let n = DEAL; const some = g => { while (n > 0) { const q = g.next(); if (q.done) return q; n -= q.value; } };
    if (this.turning && some(this.turning)) this.turning = null;
    if (this.turning || this.hand || this.wave >= this.waves.length) return;
    if (this.deal?.laid !== this.laid) this.deal = { laid: this.laid, g: dealing(this), got: null };
    const D = this.deal; if (!D.got) D.got = some(D.g)?.value || null;
  }
  take(i) {
    const o = this.offer?.options[i]; if (!o) return;
    this.offer = null; applyOption(this, o);
    this.ev.push({ e: 'took', o }); this.then();
  }
  then() { if (this.first) this.beginWave(); else this.planning(); }

  // ---------- how it went ----------
  // Where there are lines: who came through, what the floor did to them, what it would have taken, and the one thing that would have
  // helped most. A machine in the tray is only a reason if it really had a place where it did something.
  // What it would have taken is what the card said before the wave: later the number at the top grows with everybody who is still there.
  reason() {
    const L = this.tale.filter(e => e.t > this.t - 20), D = {}; for (const [t, k, d] of this.harm) if (t > this.t - 20) D[k] = (D[k] || 0) + d;
    const k = Object.keys(D).sort((x, y) => D[y] - D[x])[0], M = L.filter(e => k in e.hits); if (!M.length) return null; // whoever did the damage, and not whoever the floor was weakest against
    const avg = (f, Q = M) => Q.reduce((a, e) => a + f(e), 0) / Q.length, r = { k, hit: avg(e => e.hits[k]), need: this.must || 0, free: avg(e => e.free[k]), empty: avg(e => e.empty) }, top = a => a.sort((x, y) => M.filter(e => e.stop === y).length - M.filter(e => e.stop === x).length)[0];
    if (r.free - r.hit > (r.need - r.hit) * .4 && r.free > r.hit * 1.3) return { ...r, why: top([...new Set(M.map(e => e.stop).filter(Boolean))]), n: Math.max(...M.map(e => e.n)) };
    // or earlier in this wave, and for so long that it decided it: without it the floor would have been enough, and with it it was not
    for (const [why, q] of Object.entries(this.toll || {})) { const hit = q.hit / q.secs, free = q.free / q.secs; if (q.secs >= 8 && hit < r.need * .95 && free >= r.need) return { ...r, why, hit, free, n: q.n, secs: Math.round(q.secs) }; }
    if (r.hit > r.need * .95) r.need = avg(e => e.need); // it had been enough, until too many got through
    if (r.hit > r.need * .95) {
      // by the numbers it was enough for them. Then others stood before them for too long, or nothing came out of the guns
      const E = {}; for (const e of L) for (const j in e.hits) if (j !== k && e.hits[j] < e.need * .95) (E[j] ||= []).push(e); const j = Object.keys(E).sort((x, y) => E[y].length - E[x].length)[0];
      return j ? { ...r, why: 'held', by: k, k: j, hit: avg(e => e.hits[j], E[j]), need: avg(e => e.need, E[j]) } : { ...r, why: 'empty' };
    }
    const g = this.floor.clone(), ask = [{ k, hp: 1, a: 0, all: 1, n: 1, ...this.census(this.foes, []).find(t => t.k === k) }]; let best = r.hit * 1.25 + .5;
    for (const p of this.floor.inTray()) {
      const c = g.get(p.id); for (const q of places(g, c)) { Object.assign(c, { at: 'floor', ...q }); const v = this.does(ask, g.stats()); if (v > best) { best = v; r.with = v; r.p = p; } } c.at = 'tray';
    }
    const has = k => this.floor.on().some(p => p.k === k && this.st.per.get(p.id)?.by);
    // one of the waves that turn the floor round, and the floor was still laid for the others
    r.turn = turnOf(ask[0]); const off = r.turn === 'wet' ? has('kiln') : r.turn === 'pop' ? has('packer') || has('cooper') : r.turn === 'row' && !has('cooper');
    r.why = r.p ? 'loose' : off ? 'turn' : k === 'tin' && !has('packer') && !has('kiln') ? 'armour' : k === 'paper' && has('packer') ? 'crowd' : M.filter(e => e.slow).length > M.length / 2 ? 'wait' : r.empty > .6 ? 'bags' : 'slow'; r.slow = M.find(e => e.slow)?.slow;
    r.packed = this.seen.packed / Math.max(1, this.seen.fight) > .35; r.golds = this.golds;
    return r;
  }
  why() {
    // the one thing that cost the most, from what was counted during the fights
    const S = this.seen, n = Math.max(1, S.fight), P = this.floor.p;
    if (P.some(p => p.ice > 0) || S.ice / n > .2) return 'ice'; if (S.lock / n > .2) return this.L.junk ? 'lid' : 'lock';
    if (this.boss?.mine) return 'stolen'; if (P.some(p => p.jam > 0)) return 'jam'; if (S.loose / n > .3) return 'loose';
    if (S.alone / n > .3) return 'alone'; if (S.packed / n > .35) return 'packed';
    if (!this.golds && this.rushOn()) return 'rush'; return 'slow';
  }
  result() {
    if (this.over < 0 && this.L.lines) this.how ||= this.reason();
    const win = this.over > 0, a = win && this.low >= (this.L.keep || 50), b = win && (this.L.night ? !!this.night?.full : this.fulls > 0), keep = this.L.keep || 50;
    return { win, stars: win ? 1 + a + b : 0, crit: [['Hold the wall', win], [keep > 50 ? 'Keep the wall above ' + keep : 'Keep the wall above half', a], [this.L.night ? 'Fill the floor again at night' : 'Fill every square', b]], why: win ? '' : this.how?.why || this.why(), how: win ? null : this.how, pops: this.pops, coins: Math.round(this.pops * .16 + this.wave * 4), bonus: win ? 4 + this.golds + (b ? 5 : 0) : 0, wave: this.wave, facts: [{ k: 'floor', t: 'Best floor', v: Math.round(this.best * 10) / 10, s: this.best.toFixed(1) + ' a second' }, { k: 'golds', t: 'Perfect rushes', v: this.golds }, ...(win && this.duel && Object.values(LEVELS).includes(this.L) ? [{ k: 'boss' + (1 + Object.values(LEVELS).indexOf(this.L)), // a record for each level: they are not the same size
      t: 'The boss', v: Math.round(this.duel), s: Math.round(this.duel) + ' s', low: 1 }] : [])] };
  }
}
