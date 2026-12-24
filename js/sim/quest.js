// The Quest: a hero worth 3, a road up the hill, and somebody enormous at the top of it. The game itself.
// Rules are in quest_rules.js, exact answers in quest_solve.js, map making in quest_map.js, players in quest_bot.js.
import { CHEW, fresh, peek, pick, fall, clear, him, bossNow, GEAR, HAVE } from './quest_rules.js';
import { Search, PICK, CATCH } from './quest_solve.js';
import { reason } from './quest_proof.js';
import { mapOf, bankMap, LAYOUTS } from './quest_map.js';
import { Rng } from '../core/rng.js';
export * from './quest_rules.js';
export { Search, solve, replay, walk, brute, PICK, CATCH } from './quest_solve.js';
export { story, fair, trap, lit, reason } from './quest_proof.js';
export { mapOf, makeMap, bankMap, bankSize, CHOSEN, LAYOUTS } from './quest_map.js';
export { QuestBot, playStep } from './quest_bot.js';

export const FALLS = 3;
/* o: a place { tier, seed, twist, un, forgive }, the map of the day { day }, or the endless road { endless, seed }:
   map after map until the third fall, with one thing to take along from each. */
export class QuestGame {
  constructor(o) {
    this.o = o;
    this.falls = this.hints = this.undos = this.over = this.wave = this.bonus = 0;
    this.rng = new Rng((o.seed || 1) * 7 + 3);
    this.un = o.un || [];
    this.start(o.map || (o.endless ? this.road() : o.day !== undefined ? bankMap(LAYOUTS[o.day % 5], Math.floor(o.day / 5)) : mapOf(o)));
  }
  start(M, have = 0) {
    // What practice has earned (data/mastery.js). It only ever helps, so every proof about the map still holds.
    const U = k => this.un.includes(k);
    if (this.un.length) M = { ...M, memo: null, purse: U('purse') ? 2 : 0, shy: U('shy') ? 1 : 0, spots: U('four') ? M.spots.map(q => q.gear ? { ...q, gear: Object.keys(GEAR) } : q) : M.spots };
    if (!this.wave) have |= (U('shield') ? HAVE.shield : 0) | (U('two') ? HAVE.two : 0);
    if (this.o.endless) M = { ...M, memo: null }; // what is remembered there is any way that wins, not the best one
    this.M = M;
    this.st = this.first = fresh(M, have);
    this.more = !!(have || this.un.length);
    this.hist = [];
    this.offer = this.planned = null;
  }
  // The next map of the endless road: the five kinds in turn, and he gets a little bigger every time.
  road() { return bankMap(LAYOUTS[this.wave % 5], this.rng.i(0, 999), Math.min(.6, .02 * this.wave + .004 * this.wave ** 2)); }
  // One more map done: what do you take along? What you still carry comes too.
  onward() {
    const left = Object.keys(GEAR).filter(k => !(this.st.g & HAVE[k])), ids = this.rng.shuffle(left).slice(0, 3), bag = Object.keys(GEAR).reduce((a, k) => a | this.st.g & HAVE[k], 0);
    this.over = 0;
    this.wave++;
    const go = i => this.start(this.road(), bag | (ids[i] ? HAVE[ids[i]] : 0));
    if (!ids.length) { go(0); return; }
    this.offer = { title: 'Something for the road', options: ids.map(id => ({ id, name: GEAR[id][0], text: GEAR[id][1] })), go };
  }
  get lives() { return FALLS + (this.o.forgive || 0) - this.falls; }
  look(i) { return peek(this.M, this.st, i); }
  /* Tap spot i. r says what happened: 'ok', or why not ('big', 'locked', 'short', 'him', 'far', 'blocked', 'here').
     'danger': he would catch you on the way; 'pay', 'push': it costs coins, or the shield. Nothing has happened yet, only a second tap (sure) goes through with it. */
  tap(i, sure) {
    if (this.over || this.offer) return { r: 'no' };
    const p = this.look(i), was = this.st;
    if (p.why) return { r: p.why, by: p.by };
    if (p.caught && !sure) return { r: 'danger', path: p.path };
    if (p.ask && !sure) return { r: p.ask, path: p.path };
    // A stroll with nobody about changes nothing, so there is nothing to undo.
    if (him(p.after, 0).on || him(p.after, 1).on || p.after.got || p.after.p !== was.p || p.after.a !== was.a || p.after.b !== was.b || p.after.won) this.hist.push(was);
    this.st = p.after;
    if (p.caught) {
      this.falls++;
      this.st = fall(this.M, p.after, CHEW * (this.un.includes('slow') ? 2 : 1));
      if (this.lives <= 0) this.over = -1;
    }
    if (p.after.won) this.over = 1;
    this.camp();
    return { r: 'ok', path: p.path, was, after: this.st, caught: !!p.caught, won: !!p.after.won };
  }
  // At a camp: one of three, and then on. Answered with take(i).
  camp() {
    const s = this.st;
    this.offer = s.pend < 0 ? null : { title: 'Take one along', options: this.M.spots[s.pend].gear.map(id => ({ id, name: GEAR[id][0], text: GEAR[id][1] })), next: i => pick(this.M, s, i) };
  }
  take(i) {
    const o = this.offer;
    if (!o) return;
    this.offer = null;
    if (o.go) o.go(i); else this.st = o.next(i);
  }
  // Undo is free. A fall stays counted, everything else comes back.
  undo() {
    if (this.over || this.offer || !this.hist.length) return false;
    this.st = this.hist.pop();
    this.undos++;
    return true;
  }
  // On the endless road there is no star, so there any way that wins is good enough.
  searchFrom() { return new Search(this.M, this.st, this.o.endless ? { enough: 1 } : {}); }
  // The best way on from here: { n: what you would ring with, 0 if nothing works any more; route: the taps }.
  plan() {
    if (this.planned?.st !== this.st && !this.known()) {
      const q = this.searchFrom();
      q.run();
      this.keep(q);
    }
    return this.planned;
  }
  // The same, a few milliseconds at a time, so that the picture never waits. Returns null until it is worked out.
  think(ms = 5) {
    if (this.planned?.st === this.st || this.known()) return this.planned;
    if (this.search?.st !== this.st) this.search = { st: this.st, q: this.searchFrom() };
    const q = this.search.q, t0 = performance.now();
    while (!q.run(12)) if (performance.now() - t0 > ms) return null;
    return this.keep(q);
  }
  // What was worked out about a map once is kept with the map: after an undo the answer is there at once.
  key(s) { return [s.n, s.at, s.a, s.b, s.keys, s.coins, s.g, s.p, s.pend, s.camp, s.hs, s.h, s.m, s.hk, s.hs2, s.h2, s.m2, s.hk2, s.hold, s.c].join(); }
  known() { const p = this.M.memo?.get(this.key(this.st)); return p ? this.planned = { ...p, st: this.st } : null; }
  keep(q) {
    this.planned = { st: this.st, n: q.best, route: q.route(), work: q.count };
    (this.M.memo ||= new Map()).set(this.key(this.st), this.planned);
    return this.planned;
  }
  // The most anybody can ring with here. With things from practice, or brought along, it is more than the map says: 0 until that is worked out.
  get most() { return !this.more ? Math.max(this.M.best, this.st.n) : this.o.endless ? 0 : this.M.memo?.get(this.key(this.first))?.n || 0; }
  stuck() { return !this.over && !this.plan().n; }
  why() { return reason(this.M, this.st); }
  hint() {
    const p = this.plan();
    if (!p.n) return -2;
    this.hints++;
    // Several plain steps in a row are one tap, as long as one tap would really walk them.
    const s = this.st, w = CATCH(0) - p.route[0];
    if (w === 0 || w === 1) return him(s, w).h;
    if (p.route[0] <= PICK(0)) return p.route[0]; // at a camp: which of the three
    const k = p.route.findIndex(i => i < 0 || !clear(this.M, s, i)), q = k < 0 || p.route[k] < 0 ? {} : this.look(p.route[k]);
    return q.after && !q.caught && q.steps === k + 1 ? p.route[k] : p.route[0];
  }
  get clean() { return this.falls <= (this.o.forgive || 0) && this.hints <= (this.un.includes('tip') ? 1 : 0); }
  result() {
    const M = this.M, s = this.st, win = this.over > 0, near = s.n >= M.goal, clean = this.clean;
    if (this.o.endless) return { wave: this.wave, win: false, stars: 0, bonus: 0, facts: [{ k: 'maps', t: 'Maps in a row', v: this.wave }] };
    return {
      win, n: s.n, clean, stars: win ? 1 + (clean ? 1 : 0) + (near ? 1 : 0) : 0, bonus: s.coins + (this.bonus || 0),
      crit: [['Beat him', win], ['No falls and no hints', clean], [`Get to ${M.goal.toLocaleString('en')} or more (you ${win ? 'had' : 'have'} ${s.n.toLocaleString('en')}${this.most ? ', best possible ' + this.most.toLocaleString('en') : ''})`, near]],
      facts: [{ k: 'number', t: 'Biggest number', v: win ? s.n + bossNow(M, s) : null }, { k: 'catch', t: 'Biggest catch', v: Math.max(s.cat, win ? bossNow(M, s) : 0) || null }],
    };
  }
}
