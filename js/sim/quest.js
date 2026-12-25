// The Quest: a hero worth 3, a road up the hill, and somebody enormous at the top of it. The game itself.
// Rules are in quest_rules.js, exact answers in quest_solve.js, map making in quest_map.js, players in quest_bot.js.
import { CHEW, fresh, tapWay, napping, pick, fall, clear, open, near, hunting, him, bossNow, value, wanted, yields, clock, useful, cards, LUNCH, GEAR, HAVE, chased } from './quest_rules.js';
import { Search, Miss, solve, walk, PICK, CATCH } from './quest_solve.js';
import { reason } from './quest_proof.js';
import { mapOf, bankMap, LAYOUTS } from './quest_map.js';
import { Rng } from '../core/rng.js';
export * from './quest_rules.js';
export { Search, Miss, solve, replay, walk, brute, PICK, CATCH } from './quest_solve.js';
export { story, fair, trap, lit, reason } from './quest_proof.js';
export { mapOf, makeMap, bankMap, bankSize, CHOSEN, LAYOUTS } from './quest_map.js';
export { QuestBot, playStep } from './quest_bot.js';

export const FALLS = 3, FREE = 3, SMALL = .05; // falls on the endless road · undos on one map that cost nothing · what nobody should have to walk back for
const QUICK = 8000, EXACT = 40000; // so many states are looked at before a fall is given up as a way out: first in a hurry, then thoroughly
/* o: a place { tier, seed, twist, un, forgive }, the map of the day { day }, or the endless road { endless, seed }:
   map after map until the third fall, with one thing to take along from each. */
export class QuestGame {
  constructor(o) {
    this.o = o;
    this.falls = this.hints = this.undos = this.over = this.wave = this.bonus = this.tumbles = 0; // tumbles: how often he threw you off the hill
    this.rng = new Rng((o.seed || 1) * 7 + 3);
    this.un = o.un || [];
    this.start(o.map || (o.endless ? this.road() : o.day !== undefined ? bankMap(LAYOUTS[o.day % 5], Math.floor(o.day / 5)) : mapOf(o)));
  }
  start(M, have = 0) {
    // What practice has earned (data/mastery.js). It only ever helps, so every proof about the map still holds.
    const U = k => this.un.includes(k);
    if (this.un.length) M = { ...M, memo: null, purse: U('purse') ? 2 : 0, shy: U('shy') ? 1 : 0, spots: U('deep') ? M.spots.map(q => q.gear ? { ...q, gear: Object.keys(GEAR) } : q) : M.spots };
    if (!this.wave) have |= (U('shield') ? HAVE.shield : 0) | (U('long') ? HAVE.two : 0);
    if (this.o.endless) M = { ...M, memo: null }; // what is remembered there is any way that wins, not the best one
    this.M = M;
    this.st = this.first = fresh(M, have);
    this.more = !!(have || this.un.length);
    this.hist = [];
    this.ends = new Map();
    this.asking = null;
    this.offer = this.planned = this.shown = null;
    this.undos = 0;
  }
  // The next map of the endless road: the five kinds in turn, and he gets a little bigger every time.
  road() { return bankMap(LAYOUTS[this.wave % 5], this.rng.i(0, 999), Math.min(.6, .02 * this.wave + .004 * this.wave ** 2)); }
  // One more map done: what do you take along? What you still carry comes too.
  onward() {
    const left = Object.keys(GEAR).filter(k => !(this.st.g & HAVE[k])), ids = this.rng.shuffle(left).slice(0, 3), bag = Object.keys(GEAR).reduce((a, k) => a | this.st.g & HAVE[k], 0);
    this.over = 0;
    this.wave++;
    this.tumbles = 0;
    const go = i => this.start(this.road(), bag | (ids[i] ? HAVE[ids[i]] : 0));
    if (!ids.length) { go(0); return; }
    this.offer = { title: 'Something for the road', options: ids.map(id => ({ id, name: GEAR[id][0], text: GEAR[id][1] })), go };
  }
  /* Dead ends are marked beforehand only on the first map, where they teach. Everywhere else you find out by going there, and are told why;
     or you ask for a hint, which marks them for one step (shown). */
  get tells() { return !this.M.twist && !this.o.endless && this.o.day === undefined; }
  get told() { return this.tells || !!this.shown && (this.shown === this.st || this.shown === this.hist.at(-1) && !!this.offer); }
  // Undos that still cost nothing. After those one costs the star for no falls and no hints; on the endless road, where there is no star, one of the three falls.
  get free() { return Math.max(0, FREE - this.undos); }
  get lives() { return FALLS + (this.o.forgive || 0) - this.falls; }
  get pause() { return CHEW * (this.un.includes('slow') ? 2 : 1); } // how long he stands still after he has got you
  look(i) { return tapWay(this.M, this.st, i); }
  /* Tap spot i. r says what happened: 'ok', or why not ('big', 'locked', 'short', 'him', 'far', 'blocked', 'here').
     'danger': he would catch you on the way; 'pay', 'push': it costs coins, or the shield; 'round': there is no short way; 'key': your last key, and more than one house.
     Nothing has happened yet, only a second tap (sure) goes through with it. A tap always ends where you tapped, or where he gets you. */
  tap(i, sure) {
    if (this.over || this.offer) return { r: 'no' };
    const p = this.look(i), was = this.st, way = this.rescue;
    if (p.why) return { r: p.why, by: p.by };
    if (p.caught && !sure) return { r: 'danger', path: p.path };
    const end = sure ? 0 : this.warns(p);
    if (end) return { r: end, path: p.path, ask: p.ask };
    if (p.ask && !sure) return { r: p.ask, path: p.path };
    if (p.round && !sure) return { r: 'round', path: p.path };
    if (this.lastKey(i) && !sure) return { r: 'key', path: p.path };
    // A stroll with nobody about changes nothing, so there is nothing to undo.
    if (him(p.after, 0).on || him(p.after, 1).on || p.after.got || p.after.p !== was.p || p.after.a !== was.a || p.after.b !== was.b || p.after.won) this.hist.push(was);
    this.last = { was, i: p.after.at, nab: p.after.nab, turned: hunting(was) && !hunting(p.after) };
    this.asking = null;
    this.st = p.after;
    if (p.caught) {
      this.falls++;
      this.st = fall(this.M, p.after, this.pause);
      if (this.lives <= 0) this.over = -1;
    }
    if (p.after.won) this.over = 1;
    this.follow(way, p.path.slice(1).map(x => x.at));
    this.given = this.gave = null;
    this.camp();
    this.rest();
    return { r: 'ok', path: p.path, was, after: this.st, caught: !!p.caught, won: !!p.after.won };
  }
  // The houses that will stay shut if this one takes your last key. None: nothing to think about.
  lastKey(i) {
    const M = this.M, s = this.st, rest = M.spots[i].k === 'door' && !clear(M, s, i) && s.keys === 1 ? M.spots.filter((q, j) => q.k === 'door' && j !== i && !clear(M, s, j) && (q.prize.k !== 'mate' || useful(M, s, q.prize.who))) : []; // nobody mourns a friend who is of no use any more
    return rest.length ? rest : null;
  }
  // At a camp: one of three, and then on. Answered with take(i).
  camp() {
    const s = this.st, M = this.M;
    this.offer = null;
    if (s.pend < 0) return;
    const all = cards(M, s).map((id, k) => id === 'lunch' ? { id, k, name: LUNCH[0], text: LUNCH[1](M.spots[s.pend].lunch) } : { id, k, name: GEAR[id][0], text: GEAR[id][1] }), use = all.filter(q => useful(M, s, q.id));
    if (use.length > 1) { this.offer = { title: 'Take one along', options: use, next: i => pick(M, s, use[i].k) }; return; }
    this.st = pick(M, s, use[0]?.k ?? 0); // one thing is no choice: it is simply yours. Nothing at all, and nothing is said
    this.given = use[0] || null;
  }
  /* Once nobody follows you any more, the rest give up by themselves, wherever that costs you nothing: that is worked out, not guessed.
     While snow or posters are still to come the order is yours to choose, unless all that is left is small change. */
  rest() {
    const M = this.M, s = this.st;
    if (this.over || this.offer || s.hs !== 2 || s.hs2 === 1) return;
    const most = x => { const q = solve(M, x, { limit: 4000 }); return q.full ? q.n : -1; };
    let top;
    if (clock(M, s) && (top = most(s)) > s.n * (1 + SMALL)) return;
    for (const kinds of [['foe', 'key', 'chest', 'food'], ['foe', 'key', 'chest'], ['key', 'chest', 'food'], ['key']]) {
      const g = yields(M, s, kinds);
      if (!g) return;
      top ??= most(s);
      if (top < 0 || most(g.s) < top) continue;
      this.gave = { ...g, from: s };
      this.st = g.s;
      return;
    }
  }
  take(i) {
    const o = this.offer;
    if (!o) return;
    this.offer = null;
    this.given = this.gave = null;
    if (o.go) { o.go(i); return; }
    const way = this.rescue;
    this.last.card = o.options[i].k;
    this.st = o.next(i);
    this.follow(way, [PICK(this.last.card)]);
    this.rest();
  }
  // Two of his blows in a row at the bell: that is a fall. You stand where you stood before you rang, with everything you had.
  thrown() {
    this.st = this.hist.pop();
    this.over = 0;
    this.falls++;
    this.tumbles++;
    this.given = this.gave = null;
  }
  /* Back to before the last thing you took, however much you have walked about since: that is where the mistake was. A fall stays counted,
     everything else comes back. Returns how many taps that were; undone: what it was that you took. */
  undo() {
    if (this.over || this.offer || !this.hist.length) return 0;
    let taps = 0, was, now;
    do { now = was || this.st; was = this.hist.pop(); taps++; } while (this.hist.length && was.k === now.k && was.n === now.n && was.p === now.p);
    this.undone = { was, now, i: now.at, nab: was.k === now.k && now.n > was.n, fall: now.n < was.n, walk: was.k === now.k && was.n === now.n && was.p === now.p };
    this.st = was;
    this.undos++;
    if (this.o.endless && this.undos > FREE) {
      this.falls++;
      if (this.lives <= 0) this.over = -1;
    }
    return taps;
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
  /* Can so much (over) still be rung with from state s, if he may get you so many times (falls)? 2: yes, without a fall · 1: only with one ·
     0: no, and that is proven with every fall there is · -1: not without a fall, and with one that would take too long to find out.
     Kept, because the rings are drawn anew after every undo. Undefined as long as it is not worked out: that takes a few milliseconds,
     and the picture never waits (ms: how long it may think now). */
  reach(s, over = 1, ms = Infinity, falls = this.lives - 1) {
    const k = `${over},${this.key(s)}`, kf = `${falls},${k}`, memo = this.M.memo?.get(this.key(s));
    let dry = this.ends.get(k) ?? (memo ? memo.n >= over : undefined);
    const t0 = performance.now();
    if (dry === undefined) {
      const q = this.ask(k, s, { enough: over, over }, ms, t0);
      if (!q) return undefined;
      this.ends.set(k, dry = !!q.end);
      this.asking.delete(k);
    }
    if (dry) return 2;
    if (falls <= 0 || !chased(s)) return 0;
    if (this.ends.has(kf)) return this.ends.get(kf).v;
    const o = { enough: over, over, falls, hold: this.pause };
    let q = this.ask('quick' + kf, s, { ...o, rough: 1, limit: QUICK }, ms, t0);
    if (q && !q.end) q = this.ask('exact' + kf, s, { ...o, limit: EXACT }, ms, t0);
    if (!q) return undefined;
    this.ends.set(kf, { v: q.end ? 1 : q.full ? 0 : -1, route: q.end ? q.route() : [] });
    this.asking.delete('quick' + kf);
    this.asking.delete('exact' + kf);
    return this.ends.get(kf).v;
  }
  // One question worked on until its time is up. Several can be open at once, because the rings and the verdict ask in turns.
  ask(k, s, o, ms, t0) {
    this.asking ||= new Map();
    const q = this.asking.get(k) || new Search(this.M, s, o);
    this.asking.set(k, q);
    while (!q.over && !q.run(ms === Infinity ? ms : 12)) if (performance.now() - t0 > ms) return null;
    return q;
  }
  fate(s, ms, falls) { return this.reach(s, 1, ms, falls); }
  // The same for the number star.
  keeps(s, ms, falls) { return this.reach(s, this.M.goal, ms, falls); }
  /* What a tap throws away, to be said before it is done: 'dead' from there nobody can win any more, 'fall' only somebody whom he catches.
     Everywhere but on the first map this is only told of the taps that look like a triumph: a sword, and whatever makes him run. */
  warns(p) {
    if (!p.after || p.caught || p.after.won || !this.told && !this.proud(p)) return '';
    const now = this.fate(this.st, 300), f = now === 0 ? 0 : this.fate(p.after, 300);
    if (now === 0 || f === undefined) return ''; // nothing left to throw away, or nothing certain to say
    return f === 0 ? this.told && !this.proud(p) ? 'dead' : 'shut' : f !== 2 && now === 2 ? 'fall' : '';
  }
  proud(p) { const q = this.M.spots[p.after.at], turns = hunting(this.st) && !hunting(p.after); return turns || (q.k === 'sword' || q.prize?.k === 'sword') && !clear(this.M, this.st, p.after.at); }
  // Whoever has begun to walk that way keeps it, even where a new search from there would find nothing in time.
  follow(way, went) {
    if (way.length > went.length && went.every((at, k) => way[k] === at || way[k] <= CATCH(0) && k === went.length - 1)) this.ends.set(`${this.lives - 1},1,${this.key(this.st)}`, { v: 1, route: way.slice(went.length) });
  }
  // The way out that leads over a fall: the taps, as in a plan. Empty if there is none, or none is known.
  get rescue() { return this.ends.get(`${this.lives - 1},1,${this.key(this.st)}`)?.route || []; }
  // What was worked out about a map once is kept with the map: after an undo the answer is there at once.
  key(s) { return [s.n, s.at, s.a, s.b, s.keys, s.coins, s.g, s.p, s.pend, s.camp, s.hs, s.h, s.m, s.hk, s.hs2, s.h2, s.m2, s.hk2, s.hold, s.c, s.k, s.two].join(); }
  known() { const p = this.M.memo?.get(this.key(this.st)); return p ? this.planned = { ...p, st: this.st } : null; }
  keep(q) {
    this.planned = { st: this.st, n: q.best, route: q.route(), work: q.count };
    (this.M.memo ||= new Map()).set(this.key(this.st), this.planned);
    return this.planned;
  }
  // The most anybody can ring with here. With things from practice, or brought along, it is more than the map says: 0 until that is worked out.
  get most() { return !this.more ? Math.max(this.M.best, this.st.n) : this.o.endless ? 0 : this.M.memo?.get(this.key(this.first))?.n || 0; }
  stuck() { return !this.over && !this.plan().n; }
  /* What the last tap gave up: the best way there was before it, against the best there is now. Both are worked out, so every number in it is true.
     Null if nothing was lost, or if the way before was never worked out. d: how much more at the bell. And one of these:
     card: what to choose at the camp instead · first, then: the one had to come before the other · skip: better left alone · go: where to go instead of strolling. */
  gaveUp() {
    const M = this.M, was = this.hist.at(-1), now = this.planned, old = was && M.memo?.get(this.key(was)), tapped = this.last;
    if (!old?.n || !now || now.st !== this.st || old.n <= now.n || tapped?.was !== was) return null;
    const d = old.n - now.n, line = [], thing = (s, i, nab, pay) => ({ i, nab, pay, k: M.spots[i].k, wanted: wanted(M, s) === i, v: M.spots[i].k === 'foe' ? value(M, s, i) : 0 });
    let meet = 0; // on the better way the two of them met, and now they cannot any more
    walk(M, old.route, (p, s) => { meet ||= p.path.some(x => x.swal); if (p.after.nab || !clear(M, s, p.after.at)) line.push(thing(s, p.after.at, p.after.nab, p.ask === 'pay')); }, was);
    if (meet && tapped.nab && napping(was)) return { d, meet };
    const at = line.findIndex(q => tapped.nab ? q.nab === tapped.nab : !q.nab && q.i === tapped.i), card = old.route.find(r => r <= PICK(0) && r > CATCH(0));
    if (at === 0 && tapped.card !== undefined && PICK(0) - card !== tapped.card) return { d, card: M.spots[tapped.i].gear[PICK(0) - card] };
    /* Of all that came before it, the one that mattered most: a poster, then a sword, then a house or him. Otherwise the next thing on
       the better way. Either is only named if going there at once would really have left more than there is now. */
    const weight = q => q.wanted ? 3 : (M.spots[q.i].prize || q).k === 'sword' && !q.nab ? 2 : q.nab || q.k === 'door' || q.k === 'camp' ? 1 : 0;
    const holds = q => { const p = tapWay(M, was, q.nab ? him(was, q.nab - 1).h : q.i); return !!p?.after && !p.caught && solve(M, p.after, { enough: now.n + 1, limit: 1500 }).n > now.n; };
    const main = list => list.length && [...list.filter(weight).sort((a, b) => weight(b) - weight(a)).slice(0, 2), list[0]].find(holds);
    if (at < 0 && line.length && !(clear(M, was, tapped.i) && !tapped.nab)) return { d, skip: thing(was, tapped.i, tapped.nab) };
    const name = main(line.slice(0, at < 0 ? 3 : at));
    return !name ? { d } : at > 0 ? { d, first: name, then: line[at] } : { d, go: name };
  }
  why(s = this.st) { return reason(this.M, s); }
  // The nearest miss from here, with every fall there is left, a few milliseconds at a time. Null until it is worked out; full: false when there was too much to look at.
  miss(ms = Infinity) {
    if (this.missed?.st !== this.st) this.missed = { st: this.st, q: new Miss(this.M, this.st, { limit: 9000, falls: this.lives - 1, hold: this.pause }) };
    const q = this.missed.q, t0 = performance.now();
    while (!q.run(ms === Infinity ? ms : 12)) if (performance.now() - t0 > ms) return null;
    return { ...q.found, full: q.full };
  }
  // What the bulb does, except on the first map: it marks the dead ends for this one step. free: whoever is stuck already pays nothing for it.
  show(free) {
    if (this.shown === this.st) return;
    this.shown = this.st;
    if (!free) this.hints++;
  }
  hint() {
    const i = this.next();
    if (i !== null) this.hints++;
    return i ?? -2;
  }
  // The next tap on the best way, or on the one that leads over a fall. Null: there is none.
  next() {
    const dry = this.plan(), p = dry.n ? dry : { route: this.rescue };
    if (!p.route.length) return null;
    if (!dry.n && p.route[0] >= 0) return p.route[0]; // the way over a fall is shown step by step
    // Several plain steps in a row are one tap, as long as one tap would really walk them.
    const s = this.st, w = CATCH(0) - p.route[0];
    if (w === 0 || w === 1) return him(s, w).h;
    if (p.route[0] <= PICK(0)) return -2 - Math.max(0, this.offer?.options.findIndex(q => q.k === PICK(0) - p.route[0]) ?? 0); // at a camp: which of the cards
    const k = p.route.findIndex(i => i < 0 || !clear(this.M, s, i)), q = k < 0 || p.route[k] < 0 ? {} : this.look(p.route[k]);
    return q.after && !q.caught && !q.round && this.key(q.after) === this.key(walk(this.M, p.route.slice(0, k + 1), undefined, s)) ? p.route[k] : p.route[0];
  }
  get clean() { return this.falls <= (this.o.forgive || 0) && this.hints <= (this.un.includes('whisper') ? 1 : 0) && (!!this.o.endless || this.undos <= FREE); }
  result() {
    const M = this.M, s = this.st, win = this.over > 0, near = s.n >= M.goal, clean = this.clean;
    if (this.o.endless) return { wave: this.wave, win: false, stars: 0, bonus: 0, facts: [{ k: 'maps', t: 'Maps in a row', v: this.wave }] };
    return {
      win, n: s.n, clean, stars: win ? 1 + (clean ? 1 : 0) + (near ? 1 : 0) : 0, bonus: s.coins + (this.bonus || 0),
      crit: [['Beat him', win], ['No falls, no hints, no more than three undos', clean], [`Ring with ${M.goal.toLocaleString('en')} or more (you ${win ? 'had' : 'have'} ${s.n.toLocaleString('en')}${this.most ? ', best possible ' + this.most.toLocaleString('en') : ''})`, near]],
      facts: [{ k: 'number', t: 'Biggest number', v: win ? s.n + bossNow(M, s) : null }, { k: 'catch', t: 'Biggest catch', v: Math.max(s.cat, win ? bossNow(M, s) : 0) || null }],
    };
  }
}
