// The heist: three boards, a pot of gold on your arm, three alarm bells, and the drop at the end.
//   Before each board: the plain one or the marked one (harder, everything in it counts double).
//   On a board: bring home what the door asks for, then leave, or stay and pull for the rest.
//   A disaster spills a quarter of the pot and rings a bell. When the last bell has rung: caught. Three hang there, in the deepest vaults only two.
//   At the end all of it goes through the pegs. See vault_drop.js.
import { Rng, clamp, hash } from '../core/rng.js';
import { VaultSim } from './vault.js';
import { DropSim, dropBot } from './vault_drop.js';
import { BOARDS } from '../data/boards.js';
export const DT = 1 / 60, BELLS = 3, STAGES = 3;

// ---------- which boards ----------
// b.d is how often a competent player gets it wrong before getting it right, measured by devtools/vault_rate.mjs.
const ORDER = ['gas', 'bombs', 'key', 'slide']; // the order they turn up on the map
const things = L => [L.fill.some(f => f[0] === 'P') && 'gas', L.bombs && 'bombs', L.key && 'key', L.slide && 'slide'].filter(Boolean);
export const POOL = BOARDS.map((L, i) => ({ L, i, d: L.d ?? .5, things: things(L) })), USE = POOL.filter(b => !b.L.skip);
const near = (list, d, r, used) => { // the closest in difficulty that has not been used, with a little variety when there is plenty to choose from
  const free = list.filter(b => !used.has(b.i)).sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d)), b = free[r.i(0, free.length > 12 ? 2 : 0)] || r.pick(list);
  used.add(b.i); return b;
};
// How hard a board should be, for this tier, this stage, plain or marked.
export const wish = (tier, stage, marked) => clamp(.04 + tier * .025 + stage * (.05 + tier * .007) + (marked ? .3 + tier * .03 : 0), 0, 2.2);
// The vaults with something new in them are set by hand, [plain, marked] for each stage: first a clear one, then its uses, then the twist in the tail.
// ask: how many times the gold of a fair mix of cards the third star wants. Tuned with tools/sim_vault.mjs so that a sharp player gets it about every other time.
const SETS = {
  gas: { ask: 2.95, boards: [[49, 50], [51, 47], [19, 48]] }, // the last plain one is an old friend: three lessons in a row are enough
  bombs: { ask: 3.45, boards: [[54, 56], [57, 55], [58, 45]] },
  key: { ask: 2.7, boards: [[64, 72], [36, 24], [74, 16]] },
  slide: { ask: 2.8, boards: [[69, 68], [71, 74], [70, 76]] }, // the last vault has all of it
};
export function plan(o) {
  if (o.boards) return Array.from({ length: STAGES }, (_, k) => ({ plain: o.boards[k % o.boards.length], marked: o.boards[(k + 1) % o.boards.length] })); // tools: exactly these
  if (SETS[o.twist]) return SETS[o.twist].boards.map(([p, m]) => ({ plain: POOL[p], marked: POOL[m] }));
  // Everywhere else: by difficulty. Free play mixes in whatever the player has already met out at sea.
  const r = new Rng((o.seed || 1) * 13 + 5), used = new Set(), tier = o.tier || 0, out = [];
  const met = ORDER.filter((_, i) => (o.region ?? 0) > i + 1);
  let list = USE.filter(b => b.things.every(q => met.includes(q)));
  if (!tier) list = list.filter(b => b.L.pins.length < 5 && !b.things.length); // the very first ones fit in one look
  // the plain ones choose first: the road everybody can take has to fit. Then a meaner one beside each.
  for (let k = 0; k < STAGES; k++) out.push({ plain: near(list, wish(tier, k, false), r, used), marked: null });
  if (tier > 0) for (const [k, q] of out.entries()) { const meaner = list.filter(b => b.d > q.plain.d + .2); q.marked = near(meaner.some(b => !used.has(b.i)) ? meaner : list, wish(tier, k, true), r, used); }
  return out;
}

export class HeistSim {
  constructor(o) {
    this.o = o; this.has = id => !o.un || o.un.includes(id);
    this.t = 0; this.ev = []; this.over = 0; this.tier = o.tier || 0;
    this.easy = this.tier < 1; // the first vault: no cards, no bells, you are simply let out when it is enough
    this.hung = this.tier < 9 ? BELLS : BELLS - 1; // bells over the board
    this.plan = plan(o); this.stage = -1;
    this.pot = 0; this.bells = 0; this.spills = 0; this.falls = 0; this.resets = 0; this.marks = 0; this.cleans = 0; this.bestChain = 0;
    this.looks = this.has('tip') ? 1 : 0; this.tip = -1; this.wait = 0;
    this.par = this.goal(); this.next();
  }
  // What the third star asks for. Taken from the two cards of this very visit: plain boards alone will not do it, all three marked ones are more than enough.
  goal() {
    const g = b => (b.L.take || new VaultSim(b.L).gold) + (this.has('magnet') ? 5 : 0), sum = this.plan.reduce((a, s) => a + (this.easy ? g(s.plain) : (g(s.plain) + 2 * g(s.marked)) / 2), 0);
    // What you have unlocked brings more gold home. The goal grows by about half of that, so it still helps and the star is still earned.
    const more = Object.entries({ handful: 1.33, gold: 1.1, kind: 1.07, wide: 1.05 }).reduce((a, [id, f]) => this.has(id) ? a * f : a, 1);
    return Math.max(20, Math.round(sum * more * (this.easy ? 2.2 : SETS[this.o.twist]?.ask || 2.8) / 5) * 5);
  }

  // ---------- before a board ----------
  next() {
    this.stage++;
    if (this.stage >= STAGES) return this.toDrop();
    const s = this.plan[this.stage];
    if (this.easy) return this.open(s.plain, false);
    this.offerBoards(s.plain, s.marked);
  }
  offerBoards(plain, marked, again) {
    const card = (b, x) => { const v = b.v ||= new VaultSim(b.L); return { id: x ? 'marked' : 'plain', name: x ? 'The marked one' : 'The plain one', text: x ? `${v.gold} gold, counted twice. Meaner` : `${v.gold} gold in it`, tag: x ? 'x2 gold' : '', b, x }; };
    const left = this.hung - this.bells;
    this.offer = { title: again ? 'Again, or swap?' : ['Which one first?', 'Which one next?', 'Last one. Which?'][this.stage], sub: `${this.pot ? this.pot + ' in the pot. ' : ''}${left > 1 ? left + ' bells left' : 'One bell left. Then they come'}`, options: [card(plain, 0), card(marked, 1)] };
    this.phase = 'pick';
  }
  take(i) { const q = this.offer?.options[i]; if (!q) return; this.offer = null; if (q.x) this.marks++; this.ev.push({ e: 'took', marked: q.x }); this.open(q.b, !!q.x); }
  open(b, marked) {
    this.at = b; this.marked = marked; this.b = new VaultSim(b.L); this.b.stay = 1; this.b.need = Math.min(this.b.need, this.b.gold);
    this.phase = 'board'; this.link = null; this.extra = 0; this.chain = 0; this.tip = -1; this.stuck = 0;
    this.ev.push({ e: 'board', stage: this.stage, marked, things: b.things });
  }

  // ---------- on a board ----------
  pull(i) {
    const b = this.b; if (this.phase !== 'board' || !b.pull(i)) return false;
    this.link = { did: new Set(), gold: b.hero.gold, hiss: 0, n: 0 }; this.tip = -1; this.stuck = 0; return true;
  }
  // "Leave": only once the door is open.
  leave() { if (this.phase === 'board' && this.b.open) this.b.leave(); }
  // Start this board again. Costs a quarter, like a disaster, but rings no bell.
  again() {
    if (this.phase !== 'board' || !this.b.pulls) return false;
    this.resets++; this.spill('again'); this.retry(); return true;
  }
  look() { // Tip-off: the right first pin, once per visit
    if (this.phase !== 'board' || !this.looks || this.b.pulls) return false;
    this.looks--; this.tip = +String(this.at.L.sol)[0]; return true;
  }
  spill(why) {
    const safe = why !== 'again' && !this.falls && this.has('insure'), n = safe ? 0 : Math.ceil(this.pot / 4);
    this.pot -= n; this.spills += n; this.ev.push({ e: 'spill', n, why, safe }); return n;
  }
  retry() { this.b = new VaultSim(this.at.L); this.b.stay = 1; this.phase = 'board'; this.link = null; this.extra = 0; this.chain = 0; this.tip = -1; this.stuck = 0; this.ev.push({ e: 'retry' }); }
  // Two or more different things from one pull is a chain, and pays.
  linked(what) {
    const l = this.link; if (!l || l.did.has(what)) return;
    l.did.add(what); const n = l.did.size; if (n < 2) return;
    const pay = Math.max(3, Math.round(this.b.gold * .1)) * (n - 1); this.extra += pay; this.chain = Math.max(this.chain, n); this.bestChain = Math.max(this.bestChain, n);
    this.ev.push({ e: 'chain', n, pay, x: this.b.hero.x, y: this.b.hero.y });
  }
  board() {
    const b = this.b; b.update();
    for (const e of b.ev) {
      if (e.e !== 'end') this.ev.push(e);
      if (e.e === 'pop') this.linked('husk');
      if (e.e === 'boom' || e.e === 'burn') this.linked('blast');
      if (e.e === 'unlock') this.linked('lock');
      if (e.e === 'crack') this.linked('crack');
      if (e.e === 'hiss' && this.link && ++this.link.hiss === 6) this.linked('stone');
      if (e.e === 'end') this.end(e);
    }
    b.ev.length = 0;
    if (this.link && this.phase === 'board' && b.hero.gold - this.link.gold >= b.need * .3) this.linked('gold');
    if (this.phase !== 'board') return;
    const more = b.left() > b.hero.gold, still = b.idle > .3;
    if (b.open && still && (this.easy || !more)) b.leave(), this.end({ win: 1 });
    // Too much of it burnt: there is no way to win this one any more, so say so now rather than let them find out.
    else if (!b.open && still && b.left() < b.need) { b.lose('burnt'); this.end({ win: 0, why: 'burnt' }); }
    b.ev.length = 0;
    if (still && b.pulls && !b.open) this.stuck += DT;
  }
  end(e) {
    if (this.phase !== 'board') return;
    const b = this.b;
    if (e.win) {
      if (this.has('magnet')) { let n = 0; for (const p of b.g) if (p.t === 'G' && !p.got && n < 8) { p.got = 1; p.fly = 1; n++; } b.hero.gold += n; this.drawn = n; if (n) this.ev.push({ e: 'magnet', n }); }
      const got = b.hero.gold, clean = got >= b.gold * .95; if (clean) this.cleans++;
      const over = Math.max(0, got - b.need), tidy = clean ? Math.round(b.gold * .2) : 0, x = this.marked ? 2 : 1, sum = (got + this.extra + tidy) * x;
      this.gain = { got, over, clean, tidy, close: b.close, chain: this.extra, x, sum }; this.pot += sum; this.phase = 'won'; this.wait = 1.9;
      this.ev.push({ e: 'won', ...this.gain, stage: this.stage });
      return;
    }
    this.falls++; this.why = e.why; this.spill(e.why);
    if (!this.easy) { this.bells++; this.ev.push({ e: 'bell', n: this.bells }); }
    if (!this.easy && this.bells >= this.hung) { this.phase = 'caught'; this.wait = 2; this.ev.push({ e: 'caught', why: e.why }); } else { this.phase = 'oops'; this.wait = 1.5; }
  }

  // ---------- the drop ----------
  toDrop() { this.phase = 'drop'; this.carried = this.pot; this.d = new DropSim({ gold: this.pot, tier: this.tier, seed: (this.o.seed || 1) + this.pot, has: this.has }); this.ev.push({ e: 'drop', gold: this.pot }); }

  update() {
    if (this.over || this.offer) return;
    this.t += DT;
    if (this.phase === 'board') return this.board();
    if (this.phase === 'drop') {
      this.d.update(); for (const e of this.d.ev) this.ev.push(e); this.d.ev.length = 0;
      if (this.d.over) { this.total = this.d.total; this.phase = 'done'; this.over = 1; }
      return;
    }
    // between things: whatever is still falling keeps falling
    if (this.phase !== 'done') { this.b.update(); this.b.ev.length = 0; }
    if ((this.wait -= DT) > 0) return;
    if (this.phase === 'won') this.next();
    else if (this.phase === 'caught') this.over = -1;
    // Stuck on a marked one? You may always walk away from it.
    else if (this.phase === 'oops') { if (this.marked) this.offerBoards(this.plan[this.stage].plain, this.plan[this.stage].marked, 1); else this.retry(); }
  }

  result() {
    const win = this.over > 0, n = this.total || 0, calm = this.falls + this.resets === 0, rich = win && n >= this.par;
    return {
      win, n, why: win ? undefined : this.why, stars: win ? 1 + (calm ? 1 : 0) + (rich ? 1 : 0) : 0, coins: 0,
      crit: [['Open all three', win], [this.easy ? 'No disasters, no starting over' : 'No bells, no starting over', calm], [`Take home ${this.par} gold${win ? ` (you took ${n})` : ''}`, rich]],
      bonus: win ? clamp(Math.round(9 * n / this.par), 2, 25) : 0,
      facts: win ? [{ k: 'drop', t: 'The drop', v: n }, { k: 'earned', t: 'Carried in', v: this.carried }] : [],
    };
  }
}

// ---------- the bot ----------
// skill 0 pulls anything. skill 1 looks one pull ahead and remembers what went wrong. skill 2 has worked it out, and slips now and then.
const settle = s => { const t0 = s.t; while (!s.over && !s.open && s.t - t0 < 7 && !(s.idle > .35 && s.t - t0 > .5)) { s.update(); s.ev.length = 0; } return s; };
export function vaultBot(s, skill = 1) {
  const m = s.mem ||= { r: new Rng(hash(`${s.o.bot || 0}:${s.o.seed || 1}:${skill}`)), t: 0, bad: {} }, r = m.r;
  if (s.over) return;
  if (s.offer) { // the marked one is for those who are sure of themselves and have bells to spare
    const like = s.o.like ?? (skill > 1 ? (s.bells === 0 ? .8 : s.bells === 1 ? .35 : 0) : skill > 0 ? (s.bells ? .1 : .35) : .5);
    return s.take(r.chance(like) ? 1 : 0);
  }
  if (s.phase === 'drop') return dropBot(s.d, skill, () => r.n());
  if (s.phase !== 'board') { if (m.path && s.phase !== 'won') (m.bad[s.at.i] ||= new Set()).add(m.path); m.path = ''; return; }
  const b = s.b; if (b !== m.b) { m.b = b; m.path = ''; m.next = b.t + .4; }
  if (b.over || b.t < m.next || (b.idle < .35 && b.t - (b.tp || 0) < 6) || (b.idle < .35 && b.t - (b.tg || -9) < 1.5)) return; // nobody pulls while gold is still coming in
  const id = s.at.i, bad = m.bad[id] ||= new Set(), can = b.pins.filter(p => p.on && !p.lock).map(p => p.i);
  m.next = b.t + (skill > 1 ? .5 : .8);
  if (b.open) return stayOrGo(s, b, can, skill, r, m.path);
  if (!can.length) return;
  let i = r.pick(can);
  if (skill > 1 && m.path === String(s.at.L.sol) && b.t - Math.max(b.tp, b.tg || 0) < 5) return; // it is all on its way, wait for it
  if (skill > 1) { const sol = String(s.at.L.sol); if (sol.startsWith(m.path) && m.path.length < sol.length) { if (!r.chance(.035)) i = +sol[m.path.length]; } else i = ahead(s, b, can, bad, m.path, r, 1); }
  else if (skill > 0 && !r.chance(.06)) i = ahead(s, b, can, bad, m.path, r, .88);
  if (i < 0 || m.path.length > b.pins.length + 5) { // it knows it has gone wrong, or in circles: start over, or hope
    if ((skill > 1 || r.chance(.4)) && s.again()) return;
    i = r.pick(can);
  }
  s.pull(i); m.path += i;
}
// What one more pull does. The benches (o.quick) remember it per board and path, the real game always looks.
const KNOWN = new Map();
function peek(s, b, i, path) {
  const key = s.o.quick ? s.at.i + ':' + path + '>' + i + (b.open ? 'o' : '') : '';
  if (key && KNOWN.has(key)) return KNOWN.get(key);
  const c = b.clone(); c.pull(i);
  if (b.open) { c.open = 0; const t0 = c.t; while (!c.over && c.t - t0 < 5 && !(c.idle > .35 && c.t - t0 > .5)) { c.update(); c.ev.length = 0; } } else settle(c);
  const w = { dead: c.over < 0, short: c.left() < c.need, won: !!c.open || c.over > 0, gold: c.hero.gold, popped: c.husks.filter(k => k.dead).length, ways: c.broken.length + c.pins.filter(p => !p.lock).length };
  if (key) KNOWN.set(key, w);
  return w;
}
// One pull ahead: nothing that kills at once (if it is noticed: eye), nothing already known to end badly, then whatever brings most.
function ahead(s, b, can, bad, path, r, eye) {
  const here = b.broken.length + b.pins.filter(p => !p.lock).length; // a wall blown open or a lock undone is plainly progress
  let best = -1, bv = -1e9;
  for (const i of can) {
    if (bad.has(path + i)) continue;
    const w = peek(s, b, i, path); if ((w.dead || w.short) && r.chance(eye)) { bad.add(path + i); continue; }
    const slides = [...path].filter(q => +q === i).length, v = (w.won ? 1e3 : 0) + Math.min(w.gold, b.need) + w.popped * 12 + (w.ways - here) * 14 - slides * 9 + r.n() * 6; if (v > bv) { bv = v; best = i; }
  }
  if (best < 0) bad.add(path);
  return best;
}
// The door is open. A sharp player takes what is safe to take, the others go.
function stayOrGo(s, b, can, skill, r, path) {
  if (skill < 1 ? r.chance(.5) : skill < 2 && r.chance(.6)) return s.leave();
  let best = -1, more = 3;
  for (const i of can) { const w = peek(s, b, i, path); if (w.dead) continue; const g = w.gold - b.hero.gold; if (g > more) { more = g; best = i; } }
  if (best < 0 || r.chance(.03)) return s.leave();
  s.pull(best); s.mem.path += best;
}
