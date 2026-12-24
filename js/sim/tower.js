// The Tower: beat anyone smaller, take their number, never touch anyone bigger. The game itself, its endless climb and its bot.
// Rules are in tower_rules.js, exact answers in tower_solve.js, level making in tower_make.js.
import { Rng } from '../core/rng.js';
import { KIND, REL, isFight, fresh, value, barred, step, cleared, won, grab, might, beats, shelter, blast, hidden, nextOf, isDone } from './tower_rules.js';
import { search, totals, Solver } from './tower_solve.js';
import { makeLevel, makeTower, makeDuel, pool, ahead } from './tower_make.js';
export * from './tower_rules.js';
export { search, totals, greedy, survey, pathOf, bestOf, Solver, work } from './tower_solve.js';
export { makeLevel, makeTower, makeDuel, build, play, pool, RUNGS } from './tower_make.js';

// What the cards say. In play the ones that depend on what is ahead also say how much of it there is.
export const RELIC = {
  ladle: ['Ladle', 'Everyone you beat gives a tenth more.'],
  umbrella: ['Umbrella', 'Once: beat someone up to twice your size. Costs you a quarter.'],
  lunch: ['Packed lunch', 'A quarter bigger, right now.'],
  arms: ['Long arms', 'Beat anyone up to a quarter bigger than you.'],
  wrap: ['Gift wrap', 'Every + gives double.'],
  gong: ['Opening gong', 'The first one you beat in each tower gives half as much again.'],
  shoes: ['Big shoes', 'The next × is one bigger.'],
  loupe: ['Loupe', 'See behind every curtain. Whoever is there gives a quarter more.'],
  receipt: ['Receipt', 'When you are halved, you get half of it back.'],
  hourglass: ['Hourglass', 'Nobody grows, shrinks or steals.'],
  skeleton: ['Skeleton key', 'Locks are open.'],
  ladder: ['Rope ladder', 'Start every tower a tenth bigger.'],
  plaster: ['Plaster', 'One fall back.'],
};
const AHEAD = { wrap: ['+', '+'], loupe: ['curtain', 'curtains'], receipt: ['÷', '÷'], hourglass: ['of them', 'of them'], skeleton: ['lock', 'locks'], shoes: ['×', '×'] };
const card = (L, ti, id) => { const n = AHEAD[id] && ahead(L, ti, id), t = AHEAD[id]; return { id, name: RELIC[id][0], text: RELIC[id][1], tag: n ? `${n} ${t[n > 1 ? 1 : 0]} ahead` : undefined }; };
// A win by less than a tenth, or by one, is a photo finish. In a row they pay more.
export const isPhoto = (n, v) => n - v <= 1 || (n - v) * 10 < n;
export const photoPay = chain => Math.min(2 + chain, 6);
const NOTHING = { photos: 0, chain: 0, best: 0, coins: 0, chests: 0, tight: 0 };

// Levels never change while you play, so starting over reuses the last few instead of making them again.
const made = new Map();
export function levelOf(o) {
  const k = JSON.stringify([o.tier, o.seed, o.twist, o.un]);
  if (!made.has(k)) { if (made.size > 40) made.clear(); made.set(k, makeLevel(o)); }
  return made.get(k);
}

export class TowerGame {
  constructor(o) {
    this.o = o;
    this.hist = [];
    this.undos = this.hints = this.deaths = this.over = 0;
    this.offer = null;
    this.beaten = false; // the tower is empty and he is bigger: only undo is left
    this.warned = ''; // the last tower where somebody too big was pointed out before it cost anything
    this.tally = NOTHING;
    this.setup();
  }
  settle() { } // the endless climb makes its next tower here, when the picture has time for it
  setup() {
    this.L = levelOf(this.o);
    this.enterTower(0, { n: this.L.start, rel: 0, used: 0 });
  }
  get T() { return this.L.towers[this.ti]; }
  get boss() { return this.L.boss; }
  get atBoss() { return this.ti >= this.L.towers.length; }
  get next() { return this.atBoss || this.beaten || this.offer ? -1 : nextOf(this.T, this.st); }
  enterTower(ti, e) {
    this.ti = ti;
    this.st = this.atBoss ? { ...e, mask: 0, moves: 0, m: 0, his: 0 } : fresh(this.T, e.n, e.rel, e.used);
  }
  /* The first time in each tower, a tap on somebody who is plainly too big gets a warning instead of a fall: a slip of the
     thumb should not cost a star. Behind a drawn curtain nothing is plain, so that is still a gamble, unless you have looked before (seen). */
  slip(i, v, seen) {
    const here = `${this.built || 0}:${this.ti}`;
    if (this.warned === here || !this.atBoss && !seen && this.hides(i)) return null;
    this.warned = here;
    return { r: 'warn', v };
  }
  // Tap room i. Says what happened, so the picture never has to work out a rule again.
  try(i, seen) {
    if (this.over || this.offer || this.beaten) return { r: 'no' };
    if (this.atBoss) return this.top();
    const T = this.T, s = this.st, why = barred(T, s, i);
    if (why) return { r: why === 'gone' ? 'no' : why };
    const r = T.rooms[i], v = value(T, s, i), saved = isFight(r) && shelter(T, s, i, v), s2 = step(T, s, i);
    if (!s2) { const w = this.slip(i, v, seen); if (w) return w; this.fall(); return { r: 'die', v }; }
    this.hist.push({ ti: this.ti, st: s, tally: this.tally, i });
    this.st = s2;
    const res = { r: 'ok', k: r.k, v, d: s2.got - s.n, stolen: s2.got - s2.n, saved, gone: r.k === 'bomb' ? blast(T, s, i) : [], took: s2.took, tookD: s2.m - s.m, coins: 0, photo: 0, after: s2, was: s };
    this.score(r, res, s, v);
    if (cleared(T, s2)) this.finish(res);
    return res;
  }
  score(r, res, s, v) {
    const t = { ...this.tally };
    if (isFight(r)) {
      if (!res.saved && isPhoto(s.n, v)) {
        t.photos++;
        t.chain++;
        t.best = Math.max(t.best, t.chain);
        res.photo = t.chain;
        res.by = s.n - v;
        res.coins = photoPay(t.chain);
      } else t.chain = 0;
    } else if (r.k === 'chest') { t.chests++; res.coins = r.c * (this.T.third && s.moves === 2 ? 2 : 1); }
    t.coins += res.coins;
    this.tally = t;
  }
  finish(res) {
    const s = this.st;
    if (this.T.duel) {
      res.duel = won(this.T, s) ? 'win' : 'lose';
      res.margin = s.n - s.m;
      if (res.duel === 'lose') { this.beaten = true; this.fall(); return; }
      res.photo2 = isPhoto(s.n, s.m);
    }
    if (this.ti === this.L.towers.length - 1 && this.T.duel) { this.over = 1; return; }
    res.next = 1;
    this.arrive(this.ti + 1, s);
  }
  // Walk up to the next tower. If there is a shelf in front of it, choose first.
  arrive(ti, s) {
    const e = { n: s.n, rel: s.rel, used: s.used & 3 }, shelf = this.L.shelves[ti];
    this.enterTower(ti, e);
    if (!shelf) return;
    this.st = { ...this.st, n: e.n }; // the rope ladder counts only once you go in
    this.offer = { title: 'One for the road', sub: 'For the tower ahead.', relic: 1, options: shelf.map(id => card(this.L, ti, id)), from: e };
  }
  take(k) {
    const f = this.offer, q = f?.options[k];
    if (!q) return;
    this.offer = null;
    this.enterTower(this.ti, grab(f.from, q.id, this.L.bargain));
  }
  // The single check at the top of the first two towers in the game.
  top() {
    const win = this.st.n > this.L.boss, by = this.st.n - this.L.boss;
    if (win) this.over = 1;
    else {
      const w = this.slip(0, this.L.boss);
      if (w) return w;
      this.fall();
    }
    return { r: win ? 'win' : 'die', v: this.L.boss, margin: by, photo2: win && isPhoto(this.st.n, this.L.boss) };
  }
  fall() { this.deaths++; }
  // Undo is free. Undoing the first move after a shelf stays in that tower; one more goes back to before the shelf, and it opens again.
  undo() {
    const h = !this.over && !this.offer && this.hist.pop();
    if (!h) return false;
    this.ti = h.ti;
    this.st = h.st;
    this.tally = h.tally;
    this.beaten = false;
    this.undos++;
    return true;
  }
  /* The best number you could still finish with from here. 0 = nothing works any more.
     With an ordinary top this may be less than he has; stuck() knows. */
  plan() {
    if (this.atBoss) return { n: this.st.n, i: -1 };
    if (this.beaten) return { n: 0, i: -1 };
    if (this.offer) { const q = this.L.solver.ahead(this.ti, this.offer.from); return { n: q.n, i: -1, pick: q.pick }; }
    if (this.planned?.st !== this.st) this.planned = { st: this.st, p: this.L.solver.from(this.ti, this.st) };
    return this.planned.p;
  }
  reach() { return this.plan().n; }
  stuck() { return this.reach() <= this.L.boss; }
  hint() {
    if (this.atBoss) return -1;
    const p = this.plan();
    if (!p.n) return -2;
    this.hints++;
    return p.i;
  }
  // The rooms you have carried home from this tower, in order.
  get mine() { return this.hist.filter(h => h.ti === this.ti && this.T.rooms[h.i].k !== 'chest').map(h => h.i); }
  hides(i) { return hidden(this.T, this.st, i); }
  // Nothing left for him in this tower: the race is over, and the rest is yours alone.
  get alone() { return !this.atBoss && !this.beaten && !this.offer && !this.over && isDone(this.T, this.st); }
  /* And when it does not matter any more in which order you take that rest (everybody smaller than you, every order ends on the
     same number), these are the rooms, smallest first. Otherwise null: then there is still something to get right. */
  rest() {
    if (!this.alone) return null;
    if (this.rested?.st === this.st) return this.rested.list;
    const T = this.T, s = this.st, left = T.rooms.map((r, i) => i).filter(i => !(s.mask >> i & 1)), todo = left.filter(i => T.req >> i & 1);
    let list = null;
    if (left.every(i => T.rooms[i].k !== 'chest' && (!isFight(T.rooms[i]) || !this.hides(i) && beats(T, s, i)))) {
      const bombs = left.filter(i => T.rooms[i].k === 'bomb').reduce((a, i) => a | 1 << i, 0); // no use to anybody now
      const ends = new Set(search(T, { ...s, mask: s.mask | bombs }, true).map(q => q.s.n));
      if (ends.size === 1) list = todo.sort((a, b) => value(T, s, a) - value(T, s, b));
    }
    this.rested = { st: this.st, list };
    return list;
  }
  result() {
    const L = this.L, win = this.over > 0, n = this.st.n, t = this.tally, falls = Math.max(0, this.deaths - (this.o.forgive || 0)), clean = falls + this.hints === 0, near = n >= L.goal;
    return {
      win, n, clean, stars: win ? 1 + (clean ? 1 : 0) + (near ? 1 : 0) : 0, bonus: t.coins,
      crit: [['Reach the top', win], ['No falls and no hints', clean], [`${L.boss ? 'Reach the last room' : 'Finish'} with ${L.goal} or more (you ${win ? 'had' : 'have'} ${n}, the most possible is ${L.best})`, near]],
      facts: [{ k: 'photos', t: 'Photo finishes', v: t.photos }, { k: 'number', t: 'Biggest number', v: win ? n : null }],
    };
  }
}

// ---------- Endless climb ----------
/* A new building every time, a small number every time, relics for keeps. Each tower asks for more of what it can give.
   Three falls and you are out. Falling costs one, and so does leaving by the back stairs when you have had enough. */
const FLOORS = [undefined, 'chests', 'thief', undefined, 'shrink', 'three', 'veil', undefined, 'doorman', 'funnel'];
export class Climb extends TowerGame {
  setup() {
    this.rng = new Rng(this.o.seed);
    this.wave = 0;
    this.lives = 3;
    this.kept = { rel: 0, used: 0 };
    this.floor();
  }
  floor() {
    this.built = (this.built || 0) + 1; // the back stairs lead to a new tower at the same height
    const w = this.wave, r = this.rng, tier = Math.min(13, 1 + Math.floor(w * .75)), duel = w % 4 === 3;
    const twist = duel ? undefined : w < 2 ? undefined : FLOORS[(w + (this.o.seed % 7)) % FLOORS.length], n = r.i(8, 14) + w, size = Math.min(8, 4 + Math.floor(w / 3) + (duel ? 1 : 0));
    let T, all;
    for (let k = 0; k < 6 && !all?.length; k++) {
      T = duel ? makeDuel(r, n, Math.max(6, size), tier, {}) : makeTower(r, n, size, tier, { twist, tier });
      T.twist = twist;
      all = search(T, fresh(T, n, this.kept.rel, this.kept.used), true, true).map(q => q.s.n).sort((a, b) => b - a);
    }
    // How far down the list of possible totals still counts: anything at first, only the best few later on.
    const ask = Math.max(0, .85 - w * .07);
    T.toll = duel ? 0 : all[Math.floor((all.length - 1) * ask)];
    this.L = { towers: [T], shelves: [], start: n, boss: 0, goal: 0, best: all[0], twist, tier };
    this.L.solver = new Solver(this.L);
    this.hist = [];
    this.enterTower(0, { n, ...this.kept });
  }
  stuck() { return !this.beaten && !this.offer && this.reach() < Math.max(1, this.T.toll); }
  fall() { this.deaths++; if (--this.lives <= 0) this.over = -1; }
  finish(res) {
    const s = this.st, T = this.T;
    if (T.duel) {
      res.duel = won(T, s) ? 'win' : 'lose';
      res.margin = s.n - s.m;
      if (res.duel === 'lose') { this.beaten = true; this.fall(); return; }
      res.photo2 = isPhoto(s.n, s.m);
    } else if (s.n < T.toll) { this.short = T.toll - s.n; res.short = this.short; return this.stairs(`${this.short} short`, `This one lets you out with ${T.toll}.`); }
    res.next = 1;
    this.kept = { rel: s.rel, used: s.used & 3 };
    this.wait = true;
  }
  settle() { if (this.wait) { this.wait = false; this.onwards(); } }
  get next() { return this.wait ? -1 : super.next; }
  try(i, seen) { return this.wait ? { r: 'no' } : super.try(i, seen); }
  undo() { return !this.wait && super.undo(); }
  onwards() {
    this.wave++;
    const w = this.wave;
    if (w % 2) return this.floor();
    const r = this.rng, free = pool(this.o.un).filter(id => !['lunch', 'wrap', 'loupe', 'receipt', 'hourglass', 'skeleton'].includes(id) || w > 3).filter(id => id !== 'lunch' && (!(this.kept.rel & REL[id]) || (id === 'umbrella' && this.kept.used & 1) || (id === 'shoes' && this.kept.used & 2)));
    const ids = r.shuffle(free).slice(0, this.lives < 3 ? 2 : 3);
    if (this.lives < 3) ids.push('plaster');
    if (!ids.length) return this.floor();
    this.offer = { title: `${w} towers up`, sub: 'Relics are for keeps.', options: ids.map(id => ({ id, name: RELIC[id][0], text: RELIC[id][1], tag: id === 'plaster' ? `${this.lives} left` : undefined })), relic: 1 };
  }
  // Out by the back: when you come up short, or have simply had enough of this one.
  stairs(title = 'Had enough?', sub = 'Undo is still free.') {
    this.offer = { title, sub, back: 1, options: [{ id: 'think', name: 'Think again', text: this.short ? 'One step back. Costs nothing.' : 'Costs nothing.', toy: 'hourglass' }, { id: 'back', name: 'Back stairs', text: 'On to the next tower. Costs a fall.', tag: `${this.lives} left`, toy: 'ladder' }, { id: 'home', name: 'Go home', text: `With ${this.wave} ${this.wave === 1 ? 'tower' : 'towers'} climbed.`, toy: 'lunch' }] };
  }
  take(k) {
    const f = this.offer, q = f?.options[k];
    if (!q) return;
    this.offer = null;
    if (f.back) {
      const short = this.short;
      this.short = 0;
      if (q.id === 'home') this.over = -1;
      else if (q.id === 'think') { if (short) this.undo(); }
      else { this.fall(); if (!this.over) this.floor(); }
      return;
    }
    if (q.id === 'plaster') this.lives++;
    else {
      const once = q.id === 'umbrella' ? 1 : q.id === 'shoes' ? 2 : 0;
      this.kept = { rel: this.kept.rel | REL[q.id], used: this.kept.used & ~once };
    }
    this.floor();
  }
  result() {
    const t = this.tally;
    return { win: false, wave: this.wave, n: this.st.n, clean: !this.deaths, stars: 0, bonus: t.coins, crit: [], facts: [{ k: 'wave', t: 'Towers climbed', v: this.wave }, { k: 'photos', t: 'Photo finishes', v: t.photos }] };
  }
}
export const newTower = o => o.endless ? new Climb(o) : new TowerGame(o);

// ---------- the bot ----------
/* It plays with the same taps as you, and with only so much patience: undo is free, but nobody undoes for ever.
   Out of patience means it puts the phone down, which is what losing a tower is.
   0 drifts: takes whatever looks beatable. 1 competent: sensible habits, listens when told it is stuck.
   2 sharp: usually sees the best line and minds the star. */
export const PATIENCE = [3, 8, 30], STUBBORN = 3; // and this many more undos for the sake of a star
export class TowerBot {
  constructor(skill, seed = 1) {
    this.skill = Math.max(0, Math.min(2, Math.round(skill)));
    this.r = new Rng(seed * 101 + skill);
    this.left = PATIENCE[this.skill];
    this.star = STUBBORN;
    this.bad = new Map(); // rooms already tried and regretted, per situation
  }
  where(g) { return `${g.built || 0}:${g.ti}:${g.st.mask}:${g.st.n}:${g.st.m}:${g.st.rel}`; }
  // Returns { do: 'tap' | 'take' | 'undo' | 'quit', i }
  act(g) {
    if (g.offer) return { do: 'take', i: this.choose(g) };
    if (g.atBoss) return g.st.n > g.L.boss ? { do: 'tap', i: 0 } : this.back(g);
    if (g.beaten) return this.back(g);
    const dead = g.stuck(), sad = this.skill === 2 && !g.o.endless && !dead && g.reach() < g.L.goal && g.hist.length && this.star > 0;
    if (sad) this.star--;
    if (this.skill > 0 && (dead || sad)) return this.back(g);
    this.sight = 0;
    const T = g.T, s = g.st, no = this.bad.get(this.where(g)) || [], can = [];
    for (let i = 0; i < T.rooms.length; i++) {
      if (barred(T, s, i) || no.includes(i)) continue;
      const ok = !isFight(T.rooms[i]) || beats(T, s, i) || shelter(T, s, i), q = ok && step(T, s, i), blind = g.hides(i);
      if (blind ? this.skill === 0 && this.r.chance(.5) : ok) can.push({ i, w: blind || !q ? 0 : this.like(T, s, i, q) });
    }
    if (!can.length) return this.back(g);
    if (this.skill === 0) return { do: 'tap', i: this.r.pick(can).i };
    if (this.skill === 2) for (const q of can) q.w += 3 * this.dream(T, step(T, s, q.i), g) - 3;
    can.sort((a, b) => b.w - a.w);
    return { do: 'tap', i: can[0].i };
  }
  // Habits: get rid of ÷ while small, fight before multiplying, stop the thief early, do not lose the doorman.
  like(T, s, i, q) {
    const r = T.rooms[i], n = s.n, noise = this.r.r(0, this.skill > 1 ? .4 : .8);
    if (r.k === 'div') return 1.2 - Math.log10(n) * .3 + noise;
    if (r.k === 'key') return 1.4 + noise;
    if (r.k === 'chest') return (r.n < n * .12 ? 1.1 : -.5) + noise;
    if (r.k === 'bomb') return blast(T, s, i).some(j => isFight(T.rooms[j]) && value(T, s, j) > n) ? 1 + noise : noise * .5;
    if (r.k === 'door') return n > r.lim * .6 ? 2 + noise : .3 + noise;
    if (r.k === 'mul') return .5 + noise;
    if (r.k === 'thief') return 1.8 + noise;
    let w = r.k === 'add' ? 1 + noise : .9 + value(T, s, i) / n * .5 + noise;
    if (T.duel && nextOf(T, s) === i) w += .7;
    return w;
  }
  // Sharp players run the rest of the tower in their head, by their own habits, and compare where that ends.
  dream(T, s, g) {
    let k = 0;
    while (s && !cleared(T, s) && k++ < 10) {
      let b = null, bw = -1e9;
      for (let i = 0; i < T.rooms.length; i++) {
        const q = hidden(T, s, i) ? null : step(T, s, i);
        if (!q) continue;
        const w = this.like(T, s, i, q);
        if (w > bw) { bw = w; b = q; }
      }
      s = b;
    }
    if (!s || !won(T, s)) return 0;
    return Math.min(1, s.n / Math.max(1, this.sight ||= s.n));
  }
  choose(g) {
    const f = g.offer;
    if (f.back) return g.short && this.left > 0 ? 0 : 1;
    if (this.force != null) return Math.min(this.force, f.options.length - 1);
    const p = f.options.findIndex(q => q.id === 'plaster');
    return p >= 0 && g.lives < 2 ? p : this.r.i(0, f.options.length - 1);
  }
  // One step back, and not the same way again.
  back(g) {
    if (this.left-- <= 0 || !g.hist.length) {
      if (g.o.endless && !g.beaten) { this.left = Math.ceil(PATIENCE[this.skill] / 2); return { do: 'stairs' }; }
      if (!g.hist.length || !g.o.endless) return { do: 'quit' };
    }
    return { do: 'undo' };
  }
  learned(g, i) { const k = this.where(g); this.bad.set(k, [...(this.bad.get(k) || []), i]); }
}
// Do what the bot says, without any picture. Returns false when it has given up.
export function playStep(g, b) {
  g.settle();
  const a = b.act(g);
  if (a.do === 'quit') return false;
  if (a.do === 'take') g.take(a.i);
  else if (a.do === 'stairs') g.stairs();
  else if (a.do === 'tap') { const at = b.where(g); b.last = { at, i: a.i, up: b.last }; const r = g.try(a.i); if (r.r === 'die' || r.r === 'warn') b.learned(g, a.i); }
  else { g.undo(); if (b.last) { b.bad.set(b.last.at, [...(b.bad.get(b.last.at) || []), b.last.i]); b.last = b.last.up; } }
  return true;
}
