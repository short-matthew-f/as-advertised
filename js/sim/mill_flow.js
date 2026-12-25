// Lines, on paper: where goods go when machines with an arrow lie on the floor, how much gets through, and what it does to whom.
// Floor.stats() asks this file, and mill_lines.js moves the real goods by the same answers.
//
// The rules, all of them:
//   A maker gives to every tail that touches it, in turn. If none does, onto the belt.
//   An arrow gives to the machine in front of its head, if that square is the tail of another arrow machine. Anything else in front of
//   it (the edge, a maker, a helper, another nose) means: onto the belt.
//   The Barrel maker takes crates and nothing else. Whatever else would go in there goes onto the belt.
//   Nothing goes through the same machine twice. So in a ring everything goes round once and then onto the belt.
//   A line waits. Whoever is full or stands still (jam, ice, lock) takes nothing, and what is behind it holds what it has.
import { MACHINES, FOES, arrow, makes } from './mill_data.js';
import { cellsOf, halted, WORTH } from './mill_floor.js';

const at = (f, m, x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h ? m[y * f.w + x] : null;
const level = p => MACHINES[p.k].lv[p.lv - 1];
// The arrow machine whose hole is right in front of p's nose, or null.
function front(f, m, p) {
  const c = cellsOf(p), x = p.x + c.head[0] + c.dir[0], y = p.y + c.head[1] + c.dir[1], q = at(f, m, x, y);
  if (!q || q === p || !arrow(q.k)) return null;
  const t = cellsOf(q).tail; return q.x + t[0] === x && q.y + t[1] === y ? q : null;
}
// The one that p gives to, or null.
export function ahead(f, m, p) { const q = front(f, m, p); return q && (!MACHINES[q.k].roll || boxes(f, m, p)) ? q : null; }
// Do crates come out of p? Out of a Packer always, out of a Furnace if one of those that point into it sends some.
function boxes(f, m, p, seen = []) {
  const M = MACHINES[p.k]; if (M.pack) return true; if (M.roll || seen.includes(p)) return false;
  return f.p.some(b => b.at === 'floor' && b !== p && arrow(b.k) && front(f, m, b) === p && boxes(f, m, b, [...seen, p]));
}
// Would a take q? The rest is up to how much room there is.
export const takes = (a, q) => !MACHINES[a.k].roll || q.crate === 1;
// The makers that touch the tail of p.
export function behind(f, m, p) {
  if (MACHINES[p.k].roll) return []; const t = cellsOf(p).tail, x = p.x + t[0], y = p.y + t[1], L = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => at(f, m, x + a, y + b));
  return [...new Set(L)].filter(q => q && q !== p && makes(q.k));
}
// What gets past armour a: every hit loses the same bite, and something always gets through.
export const LEAST = .25;
const ONE = [1.9, 1.5, 1, 1];
export const bite = (d, a) => a ? Math.max(d - a, d * LEAST) : d;

// How it settles down when everything has been running for a while.
// goods: what arrives on the belt every second: [{ k, d, n, fire, crate, last }], last: the machine with an arrow that it comes out of. In per: to (who takes it), cap, load and pass (1: keeps up).
export function flow(f, m, per) {
  const line = f.p.filter(p => p.at === 'floor' && arrow(p.k)), goods = [], S = [], pass = new Map(), load = new Map();
  for (const a of line) {
    const q = per.get(a.id), n = ahead(f, m, a);
    q.to = n ? [n] : []; q.cap = level(a).cap * q.speed * q.n; q.out = 0; // helpers help it to keep up. A line makes nothing out of nothing
    pass.set(a, halted(a) ? 0 : 1);
  }
  for (const p of f.p) if (p.at === 'floor' && makes(p.k)) per.get(p.id).to = [];
  for (const a of line) for (const p of behind(f, m, a)) { per.get(p.id).to.push(a); per.get(a.id).by++; }
  for (const a of line) if (per.get(a.id).to[0]) per.get(per.get(a.id).to[0].id).by++;
  for (const p of f.p) {
    if (p.at !== 'floor' || !makes(p.k) || halted(p)) continue;
    const q = per.get(p.id), g = { p, k: MACHINES[p.k].make, d: f.hit(p), n: q.goes * q.n, fire: 0, crate: 0 }; q.rate = 0;
    if (!q.to.length) goods.push(g);
    for (const a of q.to) {
      const way = []; let crate = 0; // 1: a crate, 2: a barrel
      for (let b = a; b && !way.includes(b) && takes(b, { crate }); b = per.get(b.id).to[0]) { const M = MACHINES[b.k]; way.push(b); crate = M.roll ? 2 : M.pack ? 1 : crate; }
      S.push({ ...g, share: 1 / q.to.length, way });
    }
  }
  const through = (s, seen) => {
    let n = s.n * s.share;
    for (const a of s.way) { seen?.(a, n); n *= pass.get(a) / (MACHINES[a.k].pack || 1); }
    return n;
  };
  if (S.length) for (let i = 0; i < 12; i++) {
    load.clear(); for (const s of S) through(s, (a, n) => load.set(a, (load.get(a) || 0) + n));
    for (const [a, n] of load) pass.set(a, halted(a) ? 0 : Math.min(1, per.get(a.id).cap / Math.max(1e-9, n)));
    // a maker with two tails to give to gives more to the one that keeps up
    const sum = new Map();
    for (const s of S) if (per.get(s.p.id).to.length > 1) { s.v = s.share * Math.max(1e-6, s.way.reduce((k, a) => k * pass.get(a), 1)); sum.set(s.p, (sum.get(s.p) || 0) + s.v); }
    for (const s of S) if (sum.has(s.p)) s.share = s.v / sum.get(s.p);
  }
  for (const s of S) {
    const g = { p: s.p, k: s.k, d: s.d, n: through(s), fire: 0, crate: 0, last: s.way.at(-1).id };
    for (const a of s.way) {
      const M = MACHINES[a.k], L = level(a);
      if (M.pack) { g.d *= M.pack * L.k; g.fire *= M.pack; g.crate = 1; } else if (M.roll) { g.d *= L.k; g.fire *= L.k; g.crate = 2; } else g.fire += L.burn;
    }
    if (g.n > 1e-6) goods.push(g);
    for (const a of s.way) per.get(a.id).out += g.n * (g.d + g.fire) * WORTH[g.k];
  }
  for (const a of line) { const q = per.get(a.id); q.load = load.get(a) || 0; q.pass = pass.get(a); q.rate = q.out / 2; }
  for (const g of goods) per.get(g.p.id).rate += g.n * (g.d + g.fire) * WORTH[g.k];
  return { goods };
}

export const turnOf = t => (t.wet ? 'wet' : t.pop ? 'pop' : t.row ? 'row' : '');
// One of them, as the forecast counts them. power: what the island's help adds to every hit.
export const sortOf = (f, power, hp = f.max ?? f.hp) => ({ k: f.k, hp: hp / power, a: (f.a || 0) / power, all: 1, wet: f.wet, pop: f.pop && f.pop / power, near: f.near, row: f.row });
// What one piece takes off somebody of this sort, all in all. t: { k, hp, a }.
// A loose shot that has something left over goes on to the next one, a crate bursts on the one it hits, a barrel rolls on as long as they fall. Bolts and pies reach several.
// The turned ones (see mill_turns.js): wet: fire does nothing. pop: so much for every hit, however hard. near: their own reach.
export function does(g, t) {
  if (t.wet && g.fire) return does({ ...g, fire: 0 }, t);
  if (t.pop) return t.pop * (t.near || ONE)[g.k === 'bolt' ? 0 : g.k === 'pie' ? 1 : g.crate === 2 ? 2 : 3];
  const near = t.near || FOES[t.k].near, hit = bite(g.d, t.a) + g.fire; if (g.k === 'shot' && !g.crate && !g.fire) return hit;
  if (g.k === 'shot' && g.crate === 2) return hit < t.hp ? hit : t.hp * near[2];
  const each = t.hp / Math.ceil(t.hp / hit - 1e-6); // so many hits it takes, and the last one is rarely needed whole
  return g.k === 'shot' ? each : each * near[g.k === 'bolt' ? 0 : 1];
}
// What is really done every second to this horde by people who can fire only so many of each kind. ask: [{ k, hp, a, all }],
// all: what they have together. They are dealt with one after the other, so the slowest sort counts for as long as it takes.
export function against(goods, ask, can) {
  if (!goods.some(g => g.n > 0)) return 0;
  const sum = {}; for (const g of goods) sum[g.k] = (sum[g.k] || 0) + g.n;
  let all = 0, secs = 0;
  for (const t of ask) {
    let v = 0; for (const g of goods) v += g.n * Math.min(1, (can?.[g.k] ?? 1e9) / Math.max(1e-9, sum[g.k])) * does(g, t);
    all += t.all; secs += t.all / Math.max(.02, v);
  }
  return secs ? all / secs : goods.reduce((a, g) => a + g.n * (g.d + g.fire), 0);
}
