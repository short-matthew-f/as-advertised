// The Quest: a hero worth 3, a road up the hill, and somebody enormous at the top of it. The game itself.
// Rules are in quest_rules.js, exact answers in quest_solve.js, map making in quest_map.js, players in quest_bot.js.
import { fresh, peek, fall, clear, running, bossNow } from './quest_rules.js';
import { Search } from './quest_solve.js';
import { mapOf } from './quest_map.js';
export * from './quest_rules.js';
export { Search, solve, replay } from './quest_solve.js';
export { mapOf, makeMap, CHOSEN } from './quest_map.js';
export { QuestBot, playStep } from './quest_bot.js';

export const FALLS = 3;
export class QuestGame {
  constructor(o) {
    this.o = o;
    this.M = o.map || mapOf(o);
    this.st = fresh(this.M);
    this.hist = [];
    this.falls = this.hints = this.undos = this.over = 0;
    this.offer = null;
  }
  get lives() { return FALLS + (this.o.forgive || 0) - this.falls; }
  look(i) { return peek(this.M, this.st, i); }
  /* Tap spot i. r says what happened: 'ok', or why not ('big', 'locked', 'short', 'him', 'far', 'blocked', 'here').
     'danger': he would catch you on the way. Nothing has happened yet; only a second tap (sure) goes through with it. */
  tap(i, sure) {
    if (this.over || this.offer) return { r: 'no' };
    const p = this.look(i), was = this.st;
    if (p.why) return { r: p.why, by: p.by };
    if (p.caught && !sure) return { r: 'danger', path: p.path };
    // A stroll with nobody about changes nothing, so there is nothing to undo.
    if (p.after.hs === 1 || p.after.got || p.after.a !== was.a || p.after.b !== was.b || p.after.won) this.hist.push(was);
    this.st = p.after;
    if (p.caught) {
      this.falls++;
      this.st = fall(this.M, p.after);
      if (this.lives <= 0) this.over = -1;
    }
    if (p.after.won) this.over = 1;
    return { r: 'ok', path: p.path, was, after: this.st, caught: !!p.caught, won: !!p.after.won };
  }
  // Undo is free. A fall stays counted, everything else comes back.
  undo() {
    if (this.over || this.offer || !this.hist.length) return false;
    this.st = this.hist.pop();
    this.undos++;
    return true;
  }
  // The best way on from here: { n: what you would ring with, 0 if nothing works any more; route: the taps }.
  plan() {
    if (this.planned?.st !== this.st) {
      const q = new Search(this.M, this.st);
      q.run();
      this.planned = { st: this.st, n: q.best, route: q.route(), work: q.count };
    }
    return this.planned;
  }
  stuck() { return !this.over && !this.plan().n; }
  hint() {
    const p = this.plan();
    if (!p.n) return -2;
    this.hints++;
    // Several plain steps in a row are one tap, as long as one tap would really walk them.
    const k = p.route.findIndex(i => !clear(this.M, this.st, i) || i === this.st.h && running(this.st)), q = this.look(p.route[k]);
    return q.after && !q.caught && q.steps === k + 1 ? p.route[k] : p.route[0];
  }
  get clean() { return this.falls <= (this.o.forgive || 0) && !this.hints; }
  result() {
    const M = this.M, s = this.st, win = this.over > 0, near = s.n >= M.goal, clean = this.clean;
    return {
      win, n: s.n, clean, stars: win ? 1 + (clean ? 1 : 0) + (near ? 1 : 0) : 0, bonus: s.coins,
      crit: [['Beat him', win], ['No falls and no hints', clean], [`Ring with ${M.goal.toLocaleString('en')} or more (you ${win ? 'had' : 'have'} ${s.n.toLocaleString('en')}, best possible ${M.best.toLocaleString('en')})`, near]],
      facts: [{ k: 'number', t: 'Biggest number', v: win ? s.n + bossNow(M, s) : null }, { k: 'catch', t: 'Biggest catch', v: s.cat || null }],
    };
  }
}
