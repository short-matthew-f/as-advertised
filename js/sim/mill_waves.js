// The Mill: who comes, and what you may choose from in between.
import { FIELD, MACHINES, CREW, FOES, BOSSES, FULL_TEMPO, TPS, makes, helps, arrow, TRAY } from './mill_data.js';
import { drawn } from './mill_levels.js';
import { base, pack, places, turns, joinAll, alike, search } from './mill_floor.js';
import { Rng } from '../core/rng.js';
import { against, turnOf } from './mill_flow.js';
import { roomFor } from './mill_yard.js';

// A block of husks walking in rows: n of them, cols wide.
function block(r, k, n, at, o = {}) {
  const c = o.cols ?? 5, gap = o.gap ?? .78, L = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / c), left = Math.min(c, n - row * c), loose = o.neat ? 0 : 1, x = ((i % c) - (left - 1) / 2) * (o.wide ?? .92) + r.r(-.16, .16) * loose + (o.x || 0);
    L.push({ k, x: Math.max(-2.7, Math.min(2.7, x)), at: at + row * gap + r.r(0, .22) * loose, w: o.neat ? (r.n(), .5) : r.n(), sp: o.sp, hp: o.hp, a: o.a, ...(o.mark || {}) });
  }
  return L;
}
// A steady stream of small ones, a little more than the floor can deal with as it stood when the last wave ended.
// So the new machine is what tips it, for everybody, and a better floor gets a bigger horde to melt (and more coins).
function stream(s, k, least, secs, more) {
  const rate = Math.min(6, Math.max(least, k * Math.min(s.st.total, s.hands()))), cols = Math.max(4, Math.min(8, Math.round(rate * 2.4))), gap = cols / rate;
  return [...block(s.rng, 'grunt', cols * Math.round(secs / gap), 0, { cols, gap, hp: 1, wide: Math.min(.92, 5.2 / cols) }), ...more];
}
// What makes the turned ones different (see mill_turns.js): wet, so many balloons, hand in hand.
const mark = (o, hp) => (o.wet ? { wet: 1 } : o.pop ? { pop: hp / o.pop, big: o.big } : o.row ? { row: 1, near: ROW, big: o.big } : null);
export const ROW = [1.9, 1.4, 8]; // how many of a long row a bolt, a pie and a barrel get (devtools/mill/reach.mjs)
// A wave out of the table. The others take as much more than a small one as they always do.
export function written(s, w) {
  const L = [], h = w.h * s.ease;
  for (const [k, n, at, o] of w.L) {
    const from = L.length; if (k === 'boss') L.push({ k, x: 0, at, w: .5, hp: o.hp * h, b: w.boss, a: (o.a || 0) * s.ease, ...(o.wet ? { wet: 1 } : {}) });
    else { const hp = h * FOES[k].hp / FOES.grunt.hp * (o.much || 1); L.push(...block(o.dice || s.rng, k, n, at, { ...o, hp, a: (o.a ?? (FOES[k].a ? w.a : 0)) * s.ease, mark: mark(o, hp) })); }
    if (L[from]) L[from].lead = 1; // the first of a group: that is how the cards know the order
  }
  return L.sort((a, b) => a.at - b.at);
}
export function planWaves(s) {
  const r = s.rng, d = s.d;
  if (s.L.waves) return s.L.waves.map(w => written(s, w));
  if (s.first) return [
    block(r, 'grunt', 15, 0, { cols: 5, gap: 2.8, hp: 1 }),
    () => stream(s, 1.2, 1.9, 24, [...block(r, 'runner', 6, 12, { cols: 3, gap: 8, hp: 1 })]),
    () => stream(s, 1.2, 2.4, 25, [{ k: 'brute', x: -.6, at: 9, w: .5, hp: 14 }, ...block(r, 'runner', 6, 14, { cols: 3, gap: 7, hp: 1 })]),
    () => {
      const make = Math.min(s.st.total, s.hands()), k = Math.max(.55, Math.min(1.1, make / 5.5)), hp = Math.round(Math.max(13, Math.min(64, make * 4.4))) * 10; // he is as big as the floor deserves
      return [{ k: 'boss', x: 0, at: 0, w: .5, hp }, ...block(r, 'grunt', 24, .6, { cols: 6, gap: 2.8, hp: 1 }), ...block(r, 'grunt', Math.round(6 * k) * 6, 14, { cols: 6, gap: 4 / k, hp: 1 })];
    },
  ];
  // endless and the daily one: made up as it goes, from the seed
  const n = s.endless ? 80 : 6, k = s.endless ? 1 : .85 + d * .04;
  s.plain = []; return Array.from({ length: n }, (_, i) => written(s, s.plain[i] = drawn(r, i, { n, k, endless: s.endless, boss: s.o.boss })));
}

// ---------- one of three ----------
// Who comes next, in words, and whether the floor is up to it.
export function preview(s) {
  const L = s.next; if (!L || s.L.lines) return ''; // with lines there are pictures instead: outlook()
  const n = { brute: 0, shield: 0 }; let few = 0, boss = 0;
  for (const g of L) if (g.k === 'boss') boss = 1; else if (g.k in n) n[g.k]++; else few++;
  const who = boss ? BOSSES[L.find(g => g.k === 'boss').b ?? s.o.boss ?? s.o.region ?? 0].n : [few && few + ' of them', n.shield && n.shield + ' with shields', n.brute && n.brute + (n.brute > 1 ? ' big ones' : ' big one')].filter(Boolean).join(', ');
  const f = v => v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v);
  const has = s.fired();
  return `Next: ${who}<br>You ${has.hands ? 'can fire' : 'make'} ${f(has.total)}. They need ${f(s.need(L, []))}`;
}
// The groups of a wave in the order in which they come. Two of the same sort one after the other are one.
export const order = w => w.filter(g => g.lead).map(g => g.k).filter((k, i, L) => k !== L[i - 1]);
// The next two waves, sort by sort in the order in which they come: how many, and what this floor does to them every second.
// need is one number for the whole wave, the same that the bar shows: if the floor is up to every sort, it is up to the wave.
// st: another floor than the one that is there, for the drop that is being thought about.
export function outlook(s, st) {
  if (!st) s.asks(); const g = [s.L.gifts?.[s.wave + 1] || s.sends?.[s.wave + 1] || []].flat(2).filter(arrow).find(k => !s.floor.p.some(p => p.k === k));
  return [s.next, s.waves[s.wave + 1]].filter(Array.isArray).map((w, i) => ({
    need: s.need(w, []), turn: w.turn, order: order(w), gift: i ? null : g, slides: s.L.scroll?.[s.wave + i]?.length || 0,
    sorts: s.census([], w).map(t => ({ k: t.k, n: t.n, turn: turnOf(t), has: s.does([t], st || s.st), name: t.k === 'boss' ? BOSSES[w.find(q => q.k === 'boss').b ?? s.o.boss ?? s.o.region ?? 0].n : '' })),
  }));
}
// What a card would do to this floor as it lies, against each sort of the next wave (before the levels with lines: what the floor makes).
// A new machine goes where it does the most without anything else being moved, or onto its twin if the bigger one has room there.
// room: whether it has a place at all. null: a card that cannot be told in numbers.
export function effect(s, o) {
  const d = o.do; if (d.grow || (!s.L.lines && d.crew && !d.machine)) return null;
  const T = s.L.lines ? s.census([], s.next || []) : [null], can = { ...s.cans() }, f = s.floor.clone(), all = T[0] && T; if (T[0]) f.ask = T;
  const does = (st, t, c) => (t ? against(st.goods, [t], c) * (st.full ? FULL_TEMPO : 1) : st.total), sum = st => (all ? against(st.goods, all, can) * (st.full ? FULL_TEMPO : 1) : st.total);
  const bare = f.stats(), was = T.map(t => does(bare, t, s.cans())), r = { room: true, joins: false };
  if (d.crew) { const w = CREW[d.crew].wants; if (w) can[w] += 2 * TPS / CREW[d.crew].every * (d.n || 1); else return null; f.can = can; }
  if (d.sharp) sharpen(f, d.sharp);
  for (let i = 0; i < (d.machine ? d.n || 1 : 0); i++) {
    const p = s.machine(d.machine); s.ids--; p.id = -1 - i; f.p.push(p); let b = null;
    for (const q of places(f, p)) { Object.assign(p, { at: 'floor', ...q }); const v = sum(f.stats()); if (!b || v > b.v) b = { v, q }; }
    p.at = 'tray'; const mate = f.merge && f.p.filter(q => q !== p && q.at === 'floor' && alike(p, q)).map(q => ({ q, lay: f.grown(p, q) })).filter(m => m.lay.at === 'floor');
    for (const m of mate || []) { const g = f.clone(), v = (g.put(g.get(p.id), { type: 'merge', into: g.get(m.q.id), lay: m.lay }), sum(g.stats())); if (!b || v > b.v) b = { v, m }; }
    if (!b) { r.room = false; break; }
    if (b.m) { f.put(p, { type: 'merge', into: b.m.q, lay: b.m.lay }); r.joins = true; } else Object.assign(p, { at: 'floor', ...b.q });
  }
  const st = f.stats(); r.sorts = T.map((t, i) => ({ k: t?.k, turn: t ? turnOf(t) : '', n: t?.n || 0, from: was[i], to: does(st, t, can) * (d.power || 1) })); return r;
}
// The same question for a machine that does nothing as the floor lies, or has no room: what could it do if things were moved? The best floor
// that can be laid with it against the best one without it, looked for a little at a time, one call for each, because it costs a phone some work.
// deep.at(i): undefined as long as nobody has looked, null if it is no better than without, else the sorts as in effect().
export class Deep {
  constructor(s, options, need) {
    this.s = s; this.edits = s.edits; this.ask = s.census([], s.next || []); this.can = s.cans(); this.out = {}; this.r = new Rng(s.wave * 7 + 1);
    this.todo = options.map((o, i) => [o, i]).filter(([o, i]) => o.do.machine && need(i)); if (this.todo.length) this.todo.unshift(null);
  }
  at(i) { return this.out[i]; }
  best(f) {
    f.can = this.can; f.ask = this.ask; for (const p of f.p) p.ice = p.jam = 0;
    const pay = f => { const st = f.stats(); return against(st.goods, this.ask, this.can) * (st.full ? FULL_TEMPO : 1); }, q = search(f, this.r, { runs: 2, steps: 90, worth: pay });
    for (const p of q.at) Object.assign(f.get(p.id), p); return { v: q.rate, st: f.stats() };
  }
  // one look. True if there was something to do
  step() {
    if (!this.todo.length) return false; const q = this.todo.shift(), s = this.s, f = s.floor.clone();
    if (!q) { this.bare = this.best(f).v; return true; }
    const [o, i] = q; for (let j = 0; j < (o.do.n || 1); j++) { const p = s.machine(o.do.machine); s.ids--; p.id = -1 - j; p.at = 'tray'; f.p.push(p); } if (f.merge) joinAll(f);
    const { v, st } = this.best(f), does = (t, st) => against(st.goods, [t], this.can) * (st.full ? FULL_TEMPO : 1), now = s.floor.clone().stats();
    this.out[i] = v > this.bare * 1.04 ? this.ask.map(t => ({ k: t.k, turn: turnOf(t), n: t.n, from: does(t, now), to: does(t, st) })) : null; return true;
  }
}
const MANY = { press: 'Presses', fletcher: 'Bolt cutters', oven: 'Pie ovens', bellows: 'Bellows', stamp: 'Stamps', kiln: 'Furnaces', packer: 'Packers', cooper: 'Barrel makers', grease: 'cans of Grease' };
// A new sort of machine comes down the hook first. After that it may be on the cards.
// One that takes nothing but crates only where there are crates.
const met = s => (s.L.arrows || []).filter(k => (!s.L.waves || s.known.has(k)) && (!MACHINES[k].roll || s.floor.p.some(p => p.k === 'packer')));
const card = {
  machine: (s, k, tag, n = 1) => ({ id: k, name: n > 1 ? 'Two ' + MANY[k] : MACHINES[k].n, text: MACHINES[k].t, toy: 'mill_' + k, tag, do: { machine: k, n } }),
  hire: (k, n, tag) => ({ id: 'crew_' + k, name: n > 1 ? 'Two ' + CREW[k].n.toLowerCase() + 's' : CREW[k].n, text: k === 'drummer' ? 'Wants nothing. Everything runs faster to the beat' : 'Two more to shoot. Their bags are full', toy: 'mill_crew', tag, do: { crew: k, n } }),
  team: k => {
    const m = { archer: 'fletcher', baker: 'oven' }[k];
    return { id: 'team_' + k, name: CREW[k].n, text: `Brings a ${MACHINES[m].n.toLowerCase()}. ${MACHINES[m].t.split('. ')[1]}`, toy: 'mill_' + m, do: { crew: k, machine: m } };
  },
  polish: () => ({ id: 'polish', name: 'Polish', text: 'Everything you make hits a fifth harder', toy: 'mill_grease', do: { power: 1.2 } }),
  sharp: p => ({ id: 'sharp', name: 'Sharper ' + MACHINES[p.k].n, text: 'Your best one hits a quarter harder. Takes no room', toy: 'mill_' + p.k, do: { sharp: p.id } }),
  grow: () => ({ id: 'grow', name: 'A bigger floor', text: 'One more row of squares', toy: 'mill_grow', do: { grow: 1 } }),
};
// Would it fit if you were willing to move things? The offer never holds only things that cannot.
export function canFit(s, k, lv = 1) {
  const f = s.floor, mine = f.p;
  return !!pack(f, [...mine, { c: base(k, lv), k, lv }], 6000);
}
// The same, when everything alike is joined first: on a floor without a gap that is how a new machine still finds a place.
function fitsJoined(s, k, n) {
  const g = s.floor.clone(); for (let i = 0; i < n; i++) g.p.push({ id: -1 - i, k, lv: 1, c: base(k), r: 0, at: 'tray' });
  joinAll(g); return !!pack(g, g.p, 6000);
}
// The machine that makes the most is made to hit harder.
export function sharpen(f, id) { const p = f.get(id); if (p) p.sharp = (p.sharp || 1) * 1.25; }
// Something that comes down the hook in a wave that was not written by hand: whatever fits or joins.
export function anyGift(s) {
  if (s.sends?.[s.wave] && !s.floor.p.some(p => p.k === s.sends[s.wave])) return s.sends[s.wave]; // the one that the next wave but one asks for
  // the two with an arrow come early, so that there is something to turn round
  const first = { 1: 'packer', 3: 'kiln' }[s.wave]; if (s.L.arrows?.includes(first) && canFit(s, first)) return first;
  const has = k => s.floor.p.some(p => p.k === k && p.lv === 1 && !p.cut), L = ['press', 'press', 'bellows', 'bellows', 'stamp', ...met(s).filter(k => !MACHINES[k].roll)].filter(k => canFit(s, k) || has(k));
  return L.length ? s.rng.pick(L) : 'grease';
}
const cells = s => s.floor.p.reduce((a, p) => a + p.c.length, 0);
// Is somebody in armour among the next two waves?
const armoured = s => [s.next, s.waves[s.wave + 1]].some(w => Array.isArray(w) && w.some(g => g.a > 0));
export function makeOffer(s) {
  const r = s.rng, f = s.floor, crowded = s.st.made > s.hands() * .8, title = 'One of these is yours', out = [];
  const add = o => { if (o && !out.some(q => q.id === o.id)) out.push(o); };
  if (s.first) {
    // lone: one Press with two helpers already; a third helper would be a trap, so it is not offered
    // leave a gap for the last machine: that is what this level is about
    const room = s.floor.w * s.floor.h - cells(s) - [0, 3, 5, 3][s.wave], has = k => f.p.some(p => p.k === k), lone = f.p.filter(p => makes(p.k)).length < 2 && f.p.filter(p => helps(p.k)).length > 1;
    const pool = (s.wave === 1 ? ['press', 'stamp'] : has('stamp') ? ['press', 'bellows'] : ['stamp', 'press', 'bellows']).filter(k => base(k).length <= room && canFit(s, k) && !(lone && helps(k)));
    for (const k of pool) add(card.machine(s, k));
    const busy = s.st.total > s.hands() * .75; // more hands are only a fair offer when there is something for them to take
    if (busy) add(card.hire('gunner', 2, crowded ? 'your belt is full' : ''));
    if (out.length < 3 && room > 1 && !lone && canFit(s, 'bellows')) add(card.machine(s, 'bellows'));
    if (out.length < 3 && canFit(s, 'grease')) add(card.machine(s, 'grease'));
    if (out.length < 3) add(card.hire('gunner', 2));
    return { title, sub: 'Machines go on the floor. Shapes matter', options: r.shuffle(out.slice(0, 3)) };
  }
  const L = s.L, kinds = new Set(s.crew.map(c => c.k)), used = { fletcher: 'archer', oven: 'baker' }, mate = k => f.p.find(p => p.k === k && !p.cut && (p.lv === 1 || (L.pairs && p.lv === 2))), tray = f.inTray().length < TRAY; // more only when it has to be
  const pool = [], n = L.pairs ? 2 : 1;
  const want = (w, o) => { if (o) pool.push([w, o]); };
  // it fits as it is, or once it has joined what it can join. The two of a pair may join each other first, and then your bigger one
  // On a floor that is nearly full nobody takes it all apart for one more: there it has to fit as it lies, or join what is there
  const free = s.sends?.[s.wave + 1], ok = k => k !== free && (L.lines && s.st.left < 4 ? roomFor(f, s.probe(k)) : canFit(s, k) || (L.merge && k !== 'grease' && fitsJoined(s, k, n)));
  const join = k => { const p = L.merge && k !== 'grease' && mate(k); return p ? 'joins ' + MACHINES[k].n + ' ' + p.lv : ''; };
  if (tray) {
    for (const k of L.makes) if ((!used[k] || kinds.has(used[k])) && ok(k)) want(3, card.machine(s, k, join(k), n));
    for (const k of L.helps) if (ok(k)) want(k === 'grease' ? 1 : 2, card.machine(s, k, join(k), n));
    for (const k of met(s)) if (ok(k)) want(MACHINES[k].roll ? 2.5 : f.p.some(p => p.k === k) ? 2.5 : 4, card.machine(s, k, join(k), n));
    if (s.crew.length < 14) for (const k of L.team || []) if (!kinds.has(k) && canFit(s, { archer: 'fletcher', baker: 'oven' }[k])) want(2, card.team(k));
  }
  if (L.grow && (f.w < 6 || f.h < 6)) want(s.st.left < 3 ? 4 : 1.5, card.grow());
  const tight = s.st.left < 3 && f.p.length > 2;
  if (s.crew.length < 14 && (!tight || s.fired().hands === 'shot')) want(crowded ? 4 : 1, card.hire('gunner', 2, tight ? 'your belt is full' : ''));
  if (!kinds.has('drummer') && (L.drum || s.has('drummer'))) want(1, card.hire('drummer', 1));
  if (s.endless && s.wave > 4) want(1.5, card.polish()); // a full floor still has something to win
  // nobody may meet armour with nothing that gets through it: if there is no such machine yet, one is on offer
  if (L.arrows && armoured(s) && !f.p.some(p => arrow(p.k))) { const q = pool.filter(q => arrow(q[1].do.machine) && !MACHINES[q[1].do.machine].roll); if (q.length) { const c = r.pick(q); pool.splice(pool.indexOf(c), 1); add(c[1]); } }
  // one that makes something and one that helps, if there are such, so that no run is decided by the cards alone; the third is luck
  for (const kind of [makes, k => helps(k) || (arrow(k) && !MACHINES[k].roll)]) {
    if (out.length > 2) break;
    const L = pool.filter(q => q[1].do.machine && q[1].do.machine !== 'grease' && kind(q[1].do.machine)); if (!L.length) continue;
    const q = r.pick(L); pool.splice(pool.indexOf(q), 1); add(q[1]);
  }
  while (out.length < 3 && pool.length) {
    let t = pool.reduce((a, q) => a + q[0], 0) * r.n(), i = 0;
    while (i < pool.length - 1 && (t -= pool[i][0]) > 0) i++;
    add(pool.splice(i, 1)[0][1]);
  }
  // a floor with no room left still has something to choose between: one machine that hits harder, or everything a little faster
  const best = f.on().filter(p => makes(p.k)).sort((a, b) => (s.st.per.get(b.id)?.rate || 0) - (s.st.per.get(a.id)?.rate || 0))[0];
  if (out.length < 3 && best) add(card.sharp(best));
  if (out.length < 3 && !kinds.has('drummer')) add(card.hire('drummer', 1));
  if (out.length < 3 && s.crew.length < 14) add(card.hire('gunner', 2));
  return { title, sub: preview(s), look: L.lines ? outlook(s) : null, options: r.shuffle(out) };
}
export function growFloor(s) {
  const f = s.floor; if (f.w <= f.h && f.w < 6) f.w++; else f.h++;
  s.belt.size(f.w, f.h); s.changed();
  s.ev.push({ e: 'grow' });
}
export function applyOption(s, o) {
  const d = o.do; if (d.crew) s.hire(d.crew, d.n || 1, true);
  if (d.grow) growFloor(s); if (d.power) s.power *= d.power;
  if (d.sharp) { sharpen(s.floor, d.sharp); s.changed(); s.ev.push({ e: 'sharp', p: s.floor.get(d.sharp) }); }
  if (d.machine) for (let i = 0; i < (d.n || 1); i++) s.deliver(d.machine, 1, { r: untaught(s, d.machine) });
}
// Everybody he has left, all at once. They are paper: one hit each. They are there to be melted.
export const flood = (s, n) => block(s.rng, 'runner', n, 0, { cols: 6, gap: .3, hp: 1, sp: 1.15 });

// In the first level, until somebody has turned one, machines arrive lying the least useful way round: then turning is worth something.
export function untaught(s, k) {
  if (!s.first || s.wave < 1 || s.turned || (s.askew = (s.askew || 0) + 1) > 2) return 0; // twice is enough for somebody who never does
  const g = s.floor.clone(), q = s.machine(k), n = turns(q.c).length; s.ids--; g.p.push(q);
  let r = 0, low = 1e9;
  for (let i = 0; i < n; i++) { const v = gainOf(g, q, i); if (v < low - .01) { low = v; r = i; } }
  return r;
}
// The most that the floor can make with q laid the i-th way round somewhere free. 0 if it does not go in like that.
export function gainOf(g, q, i) {
  let best = 0;
  for (const c of places(g, q)) if (c.r === i) { Object.assign(q, { at: 'floor', ...c }); best = Math.max(best, g.rate()); }
  q.at = 'tray'; return best;
}
