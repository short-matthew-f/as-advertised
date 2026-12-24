// Bots on the real towers and beyond. node tools/sim_tower.mjs [places | seeds | relics | climb | speed] [runs]   (TIER=5,7 only those, SKILL=1 only that bot)
globalThis.localStorage ??= { getItem: () => null, setItem() { }, removeItem() { } };
import { newTower, TowerBot, playStep, makeLevel, levelOf, RELIC } from '../js/sim/tower.js';
globalThis.addEventListener ??= () => { };
globalThis.document ??= { addEventListener() { } };
const { PLACES } = await import('../js/data/world.js');
const [, , what = 'places', arg] = process.argv, N = +(arg || (what === 'tower' ? 10 : 60)); // 'tower': called from the bench that runs every game, so be quick
const real = [...PLACES.filter(p => p.kind === 'tower').map(p => ({ name: p.name, tier: p.tier, seed: p.seed, twist: p.twist, region: p.r })), { name: 'The crown (finale)', tier: 10, seed: 9301, region: 4, boss: 4, forgive: 9 }];
export function run(o, skill, seed, force) {
  const g = newTower(o), b = new TowerBot(skill, seed);
  b.force = force;
  let acts = 0;
  while (!g.over && acts < 900 && playStep(g, b)) acts++;
  return { g, r: g.result(), acts };
}
const skills = process.env.SKILL ? process.env.SKILL.split(',').map(Number) : [0, 1, 2], wanted = t => !process.env.TIER || process.env.TIER.split(',').includes(String(t));
// What the game really passes: the rungs earned so far. Nothing, half way, everything (then there are four cards).
const { MASTERY } = await import('../js/data/mastery.js'), ALL = MASTERY.tower.map(m => m[0]), HALF = ALL.slice(0, 4), UNS = [[], HALF, ALL];
const pc = (a, b) => (b ? Math.round(a / b * 100) : 0).toString().padStart(3) + '%';
function row(o, skill, seeds) {
  let w = 0, st = [0, 0, 0, 0], star = 0, clean = 0, acts = 0, ph = 0, co = 0, chain = 0, un = 0;
  for (let i = 0; i < N; i++) {
    const { g, r, acts: a } = run({ ...o, seed: seeds ? o.seed + i * 137 : o.seed }, skill, i + 1);
    if (!r.win) continue;
    w++; st[r.stars]++; star += r.crit[2][1]; clean += r.crit[1][1]; acts += a; un += g.undos; ph += g.tally.photos; co += r.bonus; chain = Math.max(chain, g.tally.best);
  }
  return `skill ${skill}: win ${pc(w, N)}  number star ${pc(star, w)}  no falls ${pc(clean, w)}  all three ${pc(st[3], w)}  taps ${(acts / (w || 1)).toFixed(0).padStart(2)}, undos ${(un / (w || 1)).toFixed(0)}  photos ${(ph / (w || 1)).toFixed(1)} (chain ${chain})  coins ${(co / (w || 1)).toFixed(0)}`;
}
if (what === 'places' || what === 'tower') for (const p of real) for (const un of UNS) {
  if (!wanted(p.tier)) continue;
  const t0 = performance.now(), L = makeLevel({ ...p, un }), ms = performance.now() - t0;
  console.log(`\nt${p.tier} ${p.name} [${p.twist || 'no rule'}] ${un.length} rungs earned: ${ms.toFixed(0)} ms, rooms ${L.towers.map(T => T.rooms.length + (T.duel ? '+him' : '')).join(' ')}, start ${L.start}, goal ${L.goal}, best ${L.best}, relics ${L.ends[0].n}-${L.ends.at(-1).n}, shelves ${L.shelves.filter(Boolean).map(s => s.join('/')).join(' | ')}${L.towers.some(T => T.fallback) ? ' FALLBACK' : ''}`);
  for (const k of skills) console.log('   ' + row({ ...p, un }, k));
}
// The same tiers and rules with many other seeds: is it the seed or the design?
if (what === 'seeds') for (const [tier, twist] of [[0], [1, 'chests'], [2, 'thief'], [3, 'three'], [5, 'shrink'], [7, 'veil'], [9, 'doorman'], [10], [11], [11, 'funnel'], [13, 'duel']]) { if (!wanted(tier)) continue; console.log(`t${tier} ${twist || 'no rule'}`); for (const k of skills) console.log('   ' + row({ tier, twist, seed: 5000, un: HALF }, k, true)); }
// No relic may be a trap: what happens to a bot that always takes the first, second or third card, and to each relic by name.
if (what === 'relics') {
  const by = {};
  for (const [tier, twist] of [[1, 'chests'], [2, 'thief'], [3, 'three'], [5, 'shrink'], [7, 'veil'], [9, 'doorman'], [10], [11, 'funnel'], [13, 'duel']]) for (let i = 0; i < N; i++) for (const f of [0, 1, 2, 3]) {
    const o = { tier, twist, seed: 7000 + i * 131, un: UNS[i % 3] }, L = levelOf(o), { r } = run(o, 1, i + 3, f);
    for (const s of L.shelves) if (s && s[f]) { const q = by[s[f]] ||= { n: 0, w: 0, s: 0, open: 0 }; q.n++; q.w += r.win; q.s += r.win && r.crit[2][1]; }
    for (const e of L.ends) if (e.n < L.goal) by.closed = (by.closed || 0) + 1;
  }
  console.log('choices of relics that put the star out of reach:', by.closed || 0);
  for (const [k, q] of Object.entries(by)) if (q.n) console.log(RELIC[k][0].padEnd(14), 'taken', String(q.n).padStart(4), ' win', pc(q.w, q.n), ' star when won', pc(q.s, q.w));
}
if (what === 'climb') for (const k of [0, 1, 2]) { const w = []; let acts = 0; for (let i = 0; i < N; i++) { const { g, acts: a } = run({ endless: true, seed: 300 + i * 17, tier: 0, un: UNS[i % 3] }, k, i + 1); w.push(g.wave); acts += a; } w.sort((a, b) => a - b); console.log(`skill ${k}: towers climbed, middle ${w[N >> 1]}, from ${w[0]} to ${w.at(-1)}, taps ${(acts / N).toFixed(0)}`); }
// How long a level takes to make: thirty days of the tower of the day at every tier it can have, then every rule, with the shelves of a fully earned ladder.
if (what === 'speed') for (const [tier, twist, day] of [[2, , 1], [5, , 1], [8, , 1], [11, , 1], [0], [1, 'chests'], [2, 'thief'], [3, 'three'], [5, 'shrink'], [7, 'veil'], [9, 'doorman'], [10], [11, 'funnel'], [13, 'duel']]) {
  if (!wanted(tier)) continue;
  const ms = [];
  let fb = 0, none = 0, big = 0;
  for (let i = 0; i < N; i++) {
    const t0 = process.cpuUsage().user, L = makeLevel({ tier, twist, seed: day ? (20800 + i) * 13 : 100 + i * 13, un: ALL });
    ms.push((process.cpuUsage().user - t0) / 1000); // time worked, so a busy computer counts less
    if (!L) { none++; continue; }
    fb += L.towers.filter(T => T.fallback).length;
    big = Math.max(big, L.best);
  }
  ms.sort((a, b) => a - b);
  console.log(`t${tier} ${day ? 'daily' : twist || '-'}: middle ${ms[N >> 1].toFixed(0)} ms, worst ${ms.at(-1).toFixed(0)} ms, over 700: ${ms.filter(x => x > 700).length} of ${N}, plain towers ${fb}, no level ${none}, biggest number ${big}`);
}
