// What a real campaign looks like when it reaches each of the 14 island battles.
// Plays the campaign on paper (like sim_campaign.mjs) but grows a real, blob-shaped island,
// and returns the same options game.js ram() would pass to the rules.
globalThis.document ??= { addEventListener() { }, hidden: false };
globalThis.addEventListener ??= () => { };
globalThis.localStorage ??= { getItem: () => null, setItem() { }, removeItem() { } };
try { Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true }); } catch { }
const { S } = await import('../js/core/save.js');
const W = await import('../js/data/world.js');
const M = await import('../js/data/mastery.js');
const { Rng } = await import('../js/core/rng.js');
const { growIsland, dock } = await import('../js/sim/rival.js');
const { PLACES, RIVALS, fx, price, powerR, foeR, FULL } = W;

// same rule as rivalCells() in view/sea.js, which cannot be loaded without a browser
export function rivalCells(p) {
  const R = new Rng(p.seed), cells = growIsland(R, p.cells);
  cells.forEach((c, i) => {
    if (!i) return;
    const q = R.n();
    if (p.tier > 1 && q < .2) c.b = { t: 'cannon', l: p.tier > 9 ? 2 : 1 };
    else if (q < .5) c.b = { t: 'tent', l: 1 };
    else if (q < .62) c.b = { t: 'forge', l: 1 };
  });
  return cells;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const WANT = ['tent', 'dojo', 'forge', 'mess', 'mint', 'cannon', 'mason', 'lanternworks', 'tent', 'forge', 'library', 'sail', 'magnet', 'lighthouse'];

function buy() {
  for (let g = 0; g < 60; g++) {
    const c = {};
    for (const q of S.cells) if (q.b) { const k = q.b.t + q.b.l; if (c[k] && q.b.l < 5) { c[k].b.l++; delete q.b; break; } c[k] = q; }
  }
  const free = S.cells.filter(q => !q.b && !q.p && (q.x || q.y));
  let i = S.stats.bought || 0;
  while (free.length) {
    const t = fx().beds - S.crew < 4 ? 'tent' : WANT[i % WANT.length], p = price(t);
    if (S.coins < p) break;
    S.coins -= p; S.stats.bought = (S.stats.bought || 0) + 1; free.pop().b = { t, l: 1 }; i++;
  }
}
function grow(r, extra = {}) { // one more square on the shore, compact like the real thing
  const have = new Set(S.cells.map(c => c.x + ',' + c.y));
  for (let k = 0; k < 400; k++) {
    const b = r.pick(S.cells), [dx, dy] = r.pick(DIRS), x = b.x + dx, y = b.y + dy;
    if (have.has(x + ',' + y)) continue;
    const nb = DIRS.filter(([a, d]) => have.has((x + a) + ',' + (y + d))).length;
    if (nb < 2 && r.chance(.5)) continue;
    S.cells.push({ x, y, ...extra }); return;
  }
}
export function ramOptions(p, r, un) {
  const f = fx(), mine = S.cells.map(c => ({ ...c, ...(c.b ? { b: { ...c.b } } : {}) }));
  const theirs = dock(mine, rivalCells(p), r.pick(DIRS));
  return { id: p.id, twist: p.twist, un, tier: p.tier, region: p.r, boss: p.r, seed: p.seed, name: p.name, mine, theirs, crew: S.crew,
    power: powerR(p.req) * f.dmg, crewHp: f.hp, crewDmg: 1, foe: foeR(p.req), req: p.req, captain: true, cap: !!p.cap };
}
// The modest player, as devtools/soak.cjs builds him for every battle: a number 1.4 times what the card asks,
// one of each building, no perks, nothing unlocked. Nobody who was told 'go ahead' has less than this.
const FEW = ['tent', 'dojo', 'forge', 'mess', 'cannon', 'mason', 'lanternworks', 'mint'];
function modest(seed) {
  const r = new Rng(seed * 97), out = [];
  Object.assign(S, { coins: 0, perks: [], places: {}, rivals: {}, mastery: {}, stats: { ...S.stats, bought: 0 } });
  for (const p of [...RIVALS].sort((a, b) => a.r - b.r || a.req - b.req)) {
    S.number = Math.round(p.req * 1.4) + 1;
    S.crew = Math.min(46, 6 + Math.round(p.tier * 2.6));
    S.cells = growIsland(new Rng(p.tier + 3 + (seed - 1) * 31), 5 + p.tier * 3);
    S.cells.forEach((c, i) => { if (i && i % 3 === 1) c.b = { t: FEW[i % 8], l: 1 + Math.floor(p.tier / 5) }; });
    out.push(ramOptions(p, r, M.unlocked('rival')));
  }
  return out;
}
// st = stars per place (0 the modest player above, 1 careful but weak, 2 typical, 3 excellent)
export function states(st = 2, seed = 1) {
  if (!st) return modest(seed);
  Object.assign(S, { cells: [{ x: 0, y: 0 }], coins: 0, crew: 1, number: 1, perks: [], places: {}, rivals: {}, mastery: {}, stats: { ...S.stats, bought: 0 } });
  const F = [0, .7, .85, 1], r = new Rng(seed * 97 + st), out = [];
  for (let reg = 0; reg < 5; reg++) {
    for (let k = 0; k < 7; k++) grow(r);
    const list = [...PLACES.filter(p => p.r === reg), ...RIVALS.filter(p => p.r === reg)].sort((a, b) => a.req - b.req);
    for (const p of list) {
      const isR = !p.kind;
      if (isR) out.push(ramOptions(p, r, M.unlocked('rival')));
      S.number = Math.min(FULL - 1, S.number + Math.round(p.num * F[st]));
      if (isR) {
        S.rivals[p.id] = { stars: st };
        for (const c of out.at(-1).theirs) S.cells.push({ x: c.x, y: c.y, ...(c.b ? { b: { t: c.b.t, l: 1 } } : {}) });
        M.earn('rival', { win: true, stars: st }, p.tier);
      } else { S.places[p.id] = { stars: st }; grow(r, { p: p.kind, pid: p.id }); }
      const f = fx(), base = (p.kind === 'fort' ? 34 : p.kind === 'vault' ? 30 : isR ? 26 : 16) * (1 + p.tier * .42) + 20;
      S.coins += Math.round(base * (1 + st * .2) * f.coins) + 12 * (1 + reg);
      const more = p.kind === 'bridge' ? 1 + st : isR ? 1 + (p.cap ? 1 : 0) : 0;
      S.crew += Math.min(more, Math.max(0, f.beds - S.crew));
      buy();
    }
  }
  return out;
}
