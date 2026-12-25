// The heist: three boards, a pot of gold on your arm, three alarm bells, and the drop at the end.
//   Before each board: the plain one or the marked one (harder, everything in it counts double).
//   On a board: bring home what the door asks for. If there is more to get and a way to die getting it, then it is your choice: leave, or stay.
//   Only you ever pull a pin. When there is nothing left to get he goes by himself: nobody has to watch gold dribble.
//   A disaster spills a quarter of the pot and rings a bell. When the last bell has rung: caught. Three hang there, from the second island on only two.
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
export const POOL = BOARDS.map((L, i) => ({ L, i, d: L.d ?? .5, things: things(L) })), USE = POOL.filter(b => !b.L.skip && b.i !== 6 && b.d < 3); // 6 is for the very first vault only: the first idea wins there
// One of the `among` boards closest in difficulty that have not been used. Always the very closest would bring the same few boards again and again.
const near = (list, d, r, used, among) => {
  const free = list.filter(b => !used.has(b.i)).sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d));
  const b = free.length ? free[r.i(0, Math.min(among, free.length) - 1)] : r.pick(list);
  used.add(b.i); return b;
};
// How hard a board should be, for this tier, this stage, plain or marked.
export const wish = (tier, stage, marked) => clamp(.03 + tier * .011 + stage * (.04 + tier * .003) + (marked ? .4 + tier * .035 : 0), 0, 2.2);
// What a board is worth to a fair player with this much in the pot already: the gold in it, less what the disasters on the way cost.
// A bell has a price too: every one that rings brings "caught" nearer, and caught is everything.
const BELL = 15, NEAR = 5;
const STRAY = 8; // so many coins come along by themselves with the Magnet
const FEW = 5;   // less than this is not worth a question: he goes by himself
export const worth = (b, x, pot) => (b.L.take || 32) * x - b.d * (BELL + pot / 4);
const PLAIN = 12, MARKED = 8; // so many boards to choose from
const FIRM = .5;
const POT = [0, 40, 85]; // about what somebody has by then
// The pair is a choice when the marked one is worth something like the plain one, a little more for those who dare. Not when it is four times as much.
const fair = (plain, marked, stage) => { const w = worth(marked, 2, POT[stage]) / Math.max(8, worth(plain, 1, POT[stage])); return w > .78 && w < 1.8; };
// The first vault of all: one that cannot go wrong, one with lava, and one where something comes walking.
const FIRST = [17, 36, 126];
// The vaults with something new in them are set by hand, [plain, marked] for each stage. Every pair passes pair() below. On the marked ones looking one pull ahead is not enough. The third pair holds the most gold.
// ask: how many times the gold of a fair mix of cards the third star wants. Tuned with tools/sim_vault.mjs so that a sharp player gets it about every other time.
export const SETS = {
  gas: { ask: 2.95, boards: [[47, 130], [121, 29], [51, 48]] },
  bombs: { ask: 2.8, boards: [[53, 128], [22, 141], [118, 132]] },
  key: { ask: 2.85, boards: [[61, 141], [110, 7], [36, 48]] },
  slide: { ask: 2.85, boards: [[123, 135], [19, 67], [66, 132]] }, // the last vault has all of it
};
export function plan(o) {
  if (o.boards) return Array.from({ length: STAGES }, (_, k) => ({ plain: o.boards[k % o.boards.length], marked: o.boards[(k + 1) % o.boards.length] })); // tools: exactly these
  if (SETS[o.twist]) return SETS[o.twist].boards.map(([p, m]) => ({ plain: POOL[p], marked: POOL[m] }));
  // Everywhere else: by difficulty. Free play mixes in whatever the player has already met out at sea.
  const r = new Rng((o.seed || 1) * 13 + 5), used = new Set(), tier = o.tier || 0, out = [];
  if (!tier) return FIRST.map(i => ({ plain: POOL[i], marked: null }));
  const met = ORDER.filter((_, i) => (o.region ?? 0) > i + 1);
  const list = USE.filter(b => !b.L.stay && b.things.every(q => met.includes(q)));
  // The road everybody can take has to be worth it, so the plain one is always a solid one.
  const solid = list.filter(b => worth(b, 1, POT[1]) >= 15), left = q => q.filter(b => !used.has(b.i));
  // The marked one is chosen first: few boards are mean enough, and one of those would fit beside nearly every plain one and come every time.
  // The boards with the most gold are mostly the safe ones, so the further out, the more often the plain one has to be about as hard as the place asks for (least).
  const couple = (k, rule, least = 0) => {
    const mates = b => left(solid).filter(q => q !== b && q.d >= least && rule(q, b, k)), mean = left(list).filter(b => mates(b).length);
    return { mates, mean };
  };
  const choose = (k, { mates, mean }) => {
    const m = near(mean, wish(tier, k, true), r, used, MARKED), p = near(mates(m), wish(tier, k, false), r, used, PLAIN);
    return { plain: p, marked: m };
  };
  // Three proper pairs, or none: a mean board that a later pair cannot do without is put back.
  const lay = k => {
    if (k === STAGES) return true;
    const firm = r.n() < (tier - 4) / 11;
    for (const least of firm ? [wish(tier, k, false) * FIRM, 0] : [0]) {
      const c = couple(k, pair, least);
      while (c.mean.length) {
        const got = out[k] = choose(k, c);
        if (lay(k + 1)) return true;
        used.delete(got.plain.i); used.delete(got.marked.i);
        c.mean = c.mean.filter(b => b !== got.marked);
      }
    }
    return false;
  };
  if (lay(0)) return out;
  // Not enough boards for that: the best that can be had, one after the other.
  out.length = 0;
  for (let k = 0; k < STAGES; k++) {
    const c = [pair, beats].map(rule => couple(k, rule)).find(q => q.mean.length);
    if (c) { out.push(choose(k, c)); continue; }
    const p = near(solid, wish(tier, k, false), r, used, PLAIN), off = b => Math.abs(worth(b, 2, POT[k]) / Math.max(8, worth(p, 1, POT[k])) - 1.2);
    const q = left(list).filter(b => b.d > p.d), looks = q.filter(b => meaner(b.L, p.L).length && (b.L.odds ?? .5) <= (p.L.odds ?? .5));
    const m = (looks.length ? looks : q).sort((a, b) => off(a) - off(b))[0] || near(list, 2, r, used, 1); used.add(m.i); // rather one that looks the part
    out.push({ plain: p, marked: m });
  }
  return out;
}

// How many of its pins lose the board when they go first, out of how many. The cards say it, and the marked one never has fewer.
export const loose = L => L.pins.length - (L.locks || []).length;
// And how many orders work out, in words. The deadly first pulls alone would make the rest look safe.
const odds = (p = .5) => p > .85 ? 'Nearly any order works' : p > .58 ? '2 orders in 3 work' : p > .4 ? '1 order in 2 works' : `1 order in ${Math.min(50, Math.round(1 / Math.max(.02, p)))} works`;
// What is meaner about one board than about the one beside it, as somebody sees it standing in front of both. The worst two, and only things that are there to be seen.
export function meaner(L, than) {
  const [q, p] = [L, than].map(B => {
    const over = (x, y, list) => list.some(f => f[1] < x + 1 && f[3] > x - 1 && f[2] < y), lava = B.fill.filter(f => f[0] === 'L');
    return {
      bombs: (B.bombs || []).length, above: (B.bombs || []).filter(b => over(b[0], b[1], B.fill.filter(f => f[0] === 'G'))).length, husks: (B.husks || []).length,
      gas: B.fill.some(f => f[0] === 'P') ? 1 : 0, lock: B.key ? 1 : 0, slide: Object.keys(B.slide || {}).length, pins: B.pins.length,
      top: lava.some(f => B.fill.some(g => g[0] === 'G' && g[1] < f[3] - 1 && g[3] > f[1] + 1 && g[2] < f[2])) ? 1 : 0,
      head: lava.some(f => f[1] < B.hero[0] && f[3] > B.hero[0]) ? 1 : 0, lava: lava.reduce((a, f) => a + (f[3] - f[1]) * (f[4] - f[2]), 0),
    };
  });
  const more = (k, one, again) => q[k] > p[k] && (p[k] ? again : one), n = q.pins - p.pins;
  return [
    more('husks', q.husks > 1 ? 'two husks' : 'a husk', 'one more husk'), more('above', 'a bomb over the gold', 'one more bomb') || more('bombs', 'a bomb', 'one more bomb'), more('gas', 'gas'),
    more('head', 'lava over your head'), more('top', 'lava over the gold'), more('lock', 'a padlock'), more('slide', 'a sliding pin', 'one more sliding pin'),
    q.lava > p.lava * 1.25 && 'more lava', n > 0 && (n > 1 ? 'more pins' : 'one pin more'),
  ].filter(Boolean).slice(0, 2);
}
const figures = L => (L.husks || []).length + (L.bombs || []).length;
// May these two stand side by side? The marked one has to look meaner and be meaner, and what it is worth has to make it a choice.
const beats = (p, m, k) => m.d > p.d + .2 && (m.L.odds ?? .5) < (p.L.odds ?? .5) * .9 && (m.L.trap || 0) >= (p.L.trap || 0) && figures(m.L) >= figures(p.L) && meaner(m.L, p.L).length > 0 && fair(p, m, k);
// And in play, not only in the count: "just never touch the lava" must not get you through the marked one, and the plain one holds about as much gold or more.
export const pair = (p, m, k) => beats(p, m, k) && (m.L.shy ?? 1) <= .35 && p.L.take >= m.L.take * .9;

const GOOD = ['husk', 'gold', 'lock', 'crack'];

export class HeistSim {
  constructor(o) {
    this.o = o; this.has = id => !o.un || o.un.includes(id);
    this.t = 0; this.ev = []; this.over = 0; this.tier = o.tier || 0;
    this.easy = this.tier < 1; // the first vault: no cards, no bells, you are simply let out when it is enough
    this.hung = this.tier < 6 ? BELLS : BELLS - 1; // bells over the board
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
    return Math.max(20, Math.round(sum * more * (this.easy ? 2.85 : SETS[this.o.twist]?.ask || 2.8) / 5) * 5);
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
    // the number the bar is going to ask for, and the gold that can really be had
    const card = (b, x) => {
      const s = new VaultSim(b.L), holds = Math.min(s.gold, (b.L.get || s.gold) + (this.has('magnet') ? STRAY : 0)), bad = b.L.trap || 0, worse = x ? meaner(b.L, plain.L) : [];
      // deadly now, not for ever: what kills you as the first pull is often the right one later
      const short = [`Needs ${s.need} of ${holds} gold`, b.L.kill && 'Stop the husk', odds(b.L.odds)]; // the first two visits: what it takes, and how hard it is
      const text = (this.o.brief ? short : [`Asks for ${s.need} gold${b.L.kill ? ' and no husk' : ''}, holds ${holds}`, `${bad || 'None'} of ${loose(b.L)} deadly as the first pull`, odds(b.L.odds), worse.length && `Meaner: ${worse.join(', ')}`]).filter(Boolean).join('<br>');
      return { id: x ? 'marked' : 'plain', name: x ? 'The marked one' : 'The plain one', text, tag: x ? 'x2 gold' : '', b, x };
    };
    const left = this.hung - this.bells, bells = left > 1 ? `${left} bells left` : 'One bell left, then you are caught';
    this.offer = {
      again, title: again ? 'Again, or swap?' : ['Pick one of two', 'Which one next?', 'Last one. Which?'][this.stage],
      // what a disaster costs is said before the first one, and then in numbers: with more in the pot there is more to lose
      sub: this.o.brief && !again && !this.stage ? `${left > 2 ? 'Three' : 'Two'} disasters and you are caught` : this.pot ? `A disaster now spills ${this.price} of your ${this.pot} gold and rings a bell. ${bells}` : `A disaster spills a quarter of the pot and rings a bell. ${this.bells || left < 2 ? bells : `After ${left} bells you are caught`}`,
      options: [card(plain, 0), card(marked, 1)],
    };
    this.phase = 'pick';
  }
  take(i) { const q = this.offer?.options[i]; if (!q) return; this.offer = null; if (q.x) this.marks++; this.ev.push({ e: 'took', marked: q.x }); this.open(q.b, !!q.x); }
  open(b, marked) {
    this.at = b; this.marked = marked; this.b = new VaultSim(b.L); this.b.stay = 1; this.b.need = Math.min(this.b.need, this.b.gold);
    this.fresh();
    this.ev.push({ e: 'board', stage: this.stage, marked, things: b.things });
  }

  // ---------- on a board ----------
  pull(i) {
    const b = this.b; if (this.phase !== 'board' || !b.pull(i)) return false;
    this.cheer(); this.link = { did: new Set(), gold: b.hero.gold, lost: b.burnt + b.fell, hiss: 0, paid: 1, due: 0 }; this.tip = -1; this.stuck = 0; this.path += i; return true;
  }
  // "Leave": only once the door is open.
  leave() { if (this.phase === 'board' && this.b.open) this.b.leave(); }
  // Start this board again. Costs a quarter, like a disaster, but rings no bell.
  get price() { return Math.ceil(this.pot / 4); }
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
  retry() { this.b = new VaultSim(this.at.L); this.b.stay = 1; this.fresh(); this.ev.push({ e: 'retry' }); }
  fresh() { this.phase = 'board'; this.link = null; this.extra = 0; this.near = 0; this.chain = 0; this.tip = -1; this.stuck = 0; this.beyond = 0; this.path = ''; this.seen = this.asked = -1; this.job = this.sight = this.way = null; this.choice = 0; }
  // A husk stopped when he was already on his way, and nearly there. That takes nerve, and pays.
  close(e) { if (!(e.close > 0 && e.close < 5.2)) return; this.near += NEAR; this.ev.push({ e: 'near', pay: NEAR, x: e.x, y: e.y }); }
  // Two or more different things from one pull is a chain, and pays. At least one of them has to be what he came for.
  linked(what) {
    const l = this.link; if (!l || l.did.has(what)) return;
    l.did.add(what); if (l.did.size > 1 && GOOD.some(q => l.did.has(q))) l.due ||= this.t + .4; // a blast and a hiss alone have done nothing for him
  }
  // A moment later, when it is plain whether it was a good pull. One that burnt his gold or lost him the board gets no applause.
  cheer(over) {
    const l = this.link, b = this.b; if (!l?.due) return;
    l.due = 0; const n = l.did.size; if (n <= l.paid || b.burnt + b.fell - l.lost > 3 || b.over < 0 || (!over && !b.open && b.hopeless())) return;
    let pay = 0; for (let k = l.paid; k < n; k++) pay += Math.max(3, Math.round(b.gold * .1)) * k;
    l.paid = n; this.extra += pay; this.chain = Math.max(this.chain, n); this.bestChain = Math.max(this.bestChain, n);
    this.ev.push({ e: 'chain', n, pay, x: b.hero.x, y: b.hero.y });
  }
  board() {
    const b = this.b; b.update();
    for (const e of b.ev) {
      if (e.e !== 'end') this.ev.push(e);
      if (e.e === 'pop') { this.linked('husk'); this.close(e); }
      if (e.e === 'boom' || e.e === 'burn') this.linked('blast');
      if (e.e === 'unlock') this.linked('lock');
      if (e.e === 'crack') this.linked('crack');
      if (e.e === 'hiss' && this.link && ++this.link.hiss === 6) this.linked('stone');
      if (e.e === 'end') this.end(e);
    }
    b.ev.length = 0;
    if (this.link && this.phase === 'board' && b.hero.gold - this.link.gold >= b.need * .3) this.linked('gold');
    if (this.phase !== 'board') return;
    if (this.link?.due && this.t >= this.link.due) this.cheer();
    const more = b.left() > b.hero.gold, still = b.idle > .3;
    if (b.open) this.after(b, more, still);
    // There is no way to win this one any more: say so now, and say why, rather than let them find out.
    else if (still && b.pulls && !b.hold && b.t - (b.tg || 0) > .6 && b.hopeless()) { const why = b.reason(); b.lose(why); this.end({ win: 0, why }); }
    else if (still && b.pulls && !b.hold && b.t - (b.tg || 0) > .6 && this.phase === 'board') this.anyWay(b);
    b.ev.length = 0;
  }
  // Everything lies still and few pins are left: is there any order that still wins? If not, say so and offer to start over, before the last pin kills him.
  anyWay(b) {
    if (this.stuck || this.o.quick) return; // the benches do not need to be told
    const at = b.pulls * 1e4 + b.hero.gold, pins = pinsOf(b);
    if (this.asked !== at) { this.asked = at; this.way = pins.length && pins.length < 4 && !b.pins.some(p => p.alt) ? hope(b) : null; }
    for (let i = 0; this.way && i < LOOK; i++) {
      const q = this.way.next(); if (!q.done) continue;
      this.way = null; if (!q.value) { this.stuck = 1; this.ev.push({ e: 'stuck' }); }
    }
  }
  // The door is open. When everything lies still, try every pin on a copy (see foresee) and act on it.
  after(b, more, still) {
    const calm = (still && b.t - (b.tg || 0) > .75) || (b.t - b.tp > 6 && b.t - (b.tg || 0) > 1), at = b.pulls * 1e4 + b.hero.gold; // a pull or one more coin, and what was seen is old
    if (this.seen !== at) {
      this.choice = 0; this.job = this.sight = null; if (!calm && more) return;
      this.seen = at; if (more) this.job = foresee(b, String(this.at.L.sol), this.o.quick ? `${this.at.i}:${this.path}` : ''); else this.sight = { gain: 0 };
    }
    for (let i = 0; this.job && i < LOOK; i++) { const q = this.job.next(); if (q.done) { this.sight = q.value; this.job = null; } }
    const v = this.sight; if (!v || this.choice) return;
    // What the Magnet picks up in passing it picks up either way.
    const rest = b.left() - b.hero.gold, pull = n => this.has('magnet') ? Math.min(STRAY, n) : 0; v.now = b.hero.gold + pull(rest); v.then = b.hero.gold + v.gain + pull(v.rest ?? rest);
    if (v.then - v.now < FEW) { this.beyond = rest - pull(rest); b.leave(); this.end({ win: 1 }); } // nothing left worth a risk
    else { this.choice = 1; this.ev.push({ e: 'choice', gain: v.gain, harm: v.harm }); }
  }
  end(e) {
    if (this.phase !== 'board') return;
    const b = this.b;
    if (e.win) {
      this.drawn = 0; this.cheer(1);
      if (this.has('magnet')) { let n = 0; for (const p of b.g) if (p.t === 'G' && !p.got && n < STRAY) { p.got = 1; p.fly = 1; n++; } b.hero.gold += n; this.drawn = n; if (n) this.ev.push({ e: 'magnet', n }); }
      const got = b.hero.gold, clean = got >= b.gold * .95; if (clean) this.cleans++;
      const over = Math.max(0, got - b.need), tidy = clean ? Math.round(b.gold * .2) : 0, x = this.marked ? 2 : 1, sum = (got + this.extra + this.near + tidy) * x;
      this.gain = { got, drawn: this.drawn, over, clean, tidy, close: b.close, chain: this.extra, near: this.near, x, sum }; this.pot += sum; this.phase = 'won'; this.wait = 1.9;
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
      crit: [['Open all three', win], [this.easy ? 'No disasters, no starting over' : 'No bells, no starting over', calm], [`Take home ${this.par} gold${win ? ` (you took ${n})` : '. The cups at the end pay x0 to x5'}`, rich]],
      bonus: win ? clamp(Math.round(9 * n / this.par), 2, 25) : 0,
      facts: win ? [{ k: 'drop', t: 'The drop', v: n }, { k: 'earned', t: 'Carried in', v: this.carried }] : [],
    };
  }
}

// ---------- looking ahead ----------
// What could still happen once the door is open. Tries each pin on a copy, then what is left of the stored answer, then two pins in a row.
//   gain: the most that can still be had, best: which pin starts it, harm: whether any of them ends badly.
// A generator, so that the game can do it in small bites. LOOK is how many steps of a copy fit beside one step of the real thing.
const LOOK = 24, SEEN = new Map();
const pinsOf = b => b.pins.filter(p => p.on && !p.lock).map(p => p.i);
function* foresee(b, sol, key) {
  if (key && SEEN.has(key)) return SEEN.get(key); // only the benches keep it
  const g0 = b.hero.gold, out = { gain: 0, best: -1, harm: 0, rest: b.left() - g0 }; // rest: what still lies there afterwards, for the Magnet
  const better = (c, i) => { const g = c.over < 0 ? 0 : c.hero.gold - g0; if (g > out.gain) { out.gain = g; out.best = i; out.rest = c.left() - c.hero.gold; } };
  const go = function* (from, i) {
    const c = from.clone(); c.pull(i); const t0 = c.t;
    while (!c.over && c.t - t0 < 7 && !(c.idle > .5 && c.t - t0 > .6 && c.t - (c.tg || 0) > .4)) { c.update(); c.ev.length = 0; yield; }
    if (c.over < 0) out.harm = 1;
    return c;
  };
  const later = [];
  for (const i of pinsOf(b)) {
    const c = yield* go(b, i); better(c, i);
    if (!c.over) later.push([i, c]);
  }
  // The way to a second pocket can be three pulls long. The stored answer knows it.
  const rest = [...sol].map(Number).filter(i => b.pins[i].on && !b.pins[i].alt); let c = b;
  if (rest.length > 1) {
    for (const i of rest) { if (c.over || !c.pins[i].on || c.pins[i].lock) break; const h = out.harm; c = yield* go(c, i); if (c.over < 0) out.harm = h; }
    better(c, rest[0]);
  }
  for (const [i, c] of later) for (const j of pinsOf(c)) {
    better(yield* go(c, j), i);
    if (c.hero.gold + 1 >= c.left()) break; // that was all of it
  }
  if (key) SEEN.set(key, out);
  return out;
}

// Does any order of the pins that are left still win? Tried by somebody who waits until all is still (0), by a quick one and by a slow one.
function* hope(b) { for (const pace of pinsOf(b).length > 1 ? [0, 2.5, 5, 10] : [0]) if (yield* tries(b, pace)) return true; return false; }
function* tries(b, pace) {
  for (const i of pinsOf(b)) {
    const c = b.clone(); c.pull(i); const t0 = c.t, last = !pinsOf(c).length;
    const done = () => pace && !last ? c.t - t0 > pace : c.t - t0 > 9 || (c.idle > .5 && c.t - t0 > .6 && c.t - (c.tg || 0) > .8);
    while (!c.over && !c.open && c.t - t0 < 15 && (c.hold || !done())) { c.update(); c.ev.length = 0; yield; }
    if (c.open || c.over > 0 || (!c.over && !last && (yield* tries(c, pace)))) return true;
  }
  return false;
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
  if (b.open) return s.choice ? stayOrGo(s, b, can, skill, r, m.path) : undefined; // without a choice it all goes by itself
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
  if (skill < 1 ? r.chance(.5) : skill < 2 && s.sight?.harm && r.chance(.6)) return s.leave(); // with nothing dangerous left everybody takes the rest
  let best = -1, more = 3;
  for (const i of can) { const w = peek(s, b, i, path); if (w.dead) continue; const g = w.gold - b.hero.gold; if (g > more) { more = g; best = i; } }
  if (best < 0 || r.chance(.03)) return s.leave();
  s.pull(best); s.mem.path += best;
}
