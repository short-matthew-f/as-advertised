// The Mill: who comes, and what you may choose from in between.
import { MACHINES, CREW, SHAPE, makes, helps, maxLv, TRAY } from './mill_data.js';
import { base, pack, turns, alike } from './mill_floor.js';

// A block of husks walking in rows: n of them, cols wide.
function block(r, k, n, at, o = {}) {
  const c = o.cols ?? 5, gap = o.gap ?? .78, L = []; for (let i = 0; i < n; i++) { const row = Math.floor(i / c), left = Math.min(c, n - row * c), x = ((i % c) - (left - 1) / 2) * (o.wide ?? .92) + r.r(-.16, .16) + (o.x || 0); L.push({ k, x: Math.max(-2.7, Math.min(2.7, x)), at: at + row * gap + r.r(0, .22), w: r.n(), sp: o.sp, hp: o.hp }); } return L;
}
export function planWaves(s) {
  const r = s.rng, d = s.d;
  if (s.first) return [ // many small ones: a horde that melts is the point
    block(r, 'grunt', 15, 0, { cols: 5, gap: 2.8, hp: 1 }),
    [...block(r, 'grunt', 48, 0, { cols: 6, gap: 3.3, hp: 1 }), ...block(r, 'runner', 6, 12, { cols: 3, gap: 8, hp: 1 })],
    [...block(r, 'grunt', 60, 0, { cols: 6, gap: 3.1, hp: 1 }), { k: 'brute', x: -.6, at: 9, w: .5, hp: 14 }, ...block(r, 'runner', 6, 14, { cols: 3, gap: 7, hp: 1 })],
    [{ k: 'boss', x: 0, at: 0, w: .5, hp: 240 }, ...block(r, 'grunt', 24, .6, { cols: 6, gap: 2.8, hp: 1 }), ...block(r, 'grunt', 36, 14, { cols: 6, gap: 4, hp: 1 })],
  ];
  const n = s.endless ? 60 : d < 8 ? 5 : 6, W = [];
  for (let i = 0; i < n; i++) {
    const k = 1 + i * .45, last = i === n - 1 && !s.endless, L = [...block(r, 'grunt', Math.round(12 * k), 0, { cols: 6, gap: 1.2 })];
    if (i > 0) L.push(...block(r, 'runner', Math.round(5 * k), 6, { cols: 5, gap: 1 })); if (i > 1 && d > 5) L.push(...block(r, 'shield', Math.round(3 * k), 4, { cols: 5, gap: 1.3 })); for (let j = 0; j < Math.floor(i * .7 + (d > 8 ? 1 : 0)); j++) L.push({ k: 'brute', x: r.r(-2, 2), at: 3 + j * 4, w: r.n() });
    if (last) L.push({ k: 'boss', x: 0, at: 1, w: .5, hp: 240 }); W.push(L.sort((a, b) => a.at - b.at));
  }
  return W;
}

// ---------- one of three ----------
const card = {
  machine: (s, k, tag) => ({ id: k, name: MACHINES[k].n, text: MACHINES[k].t, toy: 'mill_' + k, tag, do: { machine: k } }),
  hire: (k, n, tag) => ({ id: 'crew_' + k, name: n > 1 ? 'Two ' + CREW[k].n.toLowerCase() + 's' : CREW[k].n, text: k === 'drummer' ? 'Wants nothing. Everything runs faster to the beat' : 'More hands for a packed belt', toy: 'mill_crew', tag, do: { crew: k, n } }),
  team: k => { const m = { archer: 'fletcher', baker: 'oven' }[k]; return { id: 'team_' + k, name: CREW[k].n, text: `Brings a ${MACHINES[m].n.toLowerCase()}. ${MACHINES[m].t.split('. ')[1]}`, toy: 'mill_' + m, do: { crew: k, n: 1, machine: m } }; },
  grow: () => ({ id: 'grow', name: 'A bigger floor', text: 'One more row of squares', toy: 'mill_grow', do: { grow: 1 } }),
};
// Would it fit if you were willing to move things? The offer never holds only things that cannot.
export function canFit(s, k) { const f = s.floor, mine = f.p.filter(p => !p.junk); return !!pack(f, [...mine, { c: base(k), k, lv: 1 }], 6000); }
const cells = s => s.floor.p.reduce((a, p) => a + (p.junk ? 0 : p.c.length), 0);
export function makeOffer(s) {
  const r = s.rng, f = s.floor, crowded = s.st.made > s.hands() * .7, title = 'One of these is yours', out = []; const add = o => { if (o && !out.some(q => q.id === o.id)) out.push(o); };
  if (s.first) {
    const room = 13 - cells(s), has = k => f.p.some(p => p.k === k); // leave a gap for the last machine: that is what this level is about
    const pool = (s.wave === 1 ? ['press', 'stamp'] : has('stamp') ? ['press', 'bellows'] : ['stamp', 'press', 'bellows']).filter(k => base(k).length <= room && canFit(s, k)); for (const k of pool) add(card.machine(s, k));
    if ((s.wave === 2 || (s.wave > 2 && cells(s) > 9)) || out.length < 2) add(card.hire('gunner', 2, crowded ? 'your belt is full' : '')); if (out.length < 3 && canFit(s, 'grease')) add(card.machine(s, 'grease')); if (out.length < 3 && room > 1 && canFit(s, 'bellows')) add(card.machine(s, 'bellows'));
    return { title, sub: 'Machines go on the floor. Shapes matter', options: r.shuffle(out.slice(0, 3)) };
  }
  const kinds = new Set(s.crew.map(c => c.k)), prod = ['press', ...(kinds.has('archer') ? ['fletcher'] : []), ...(kinds.has('baker') ? ['oven'] : [])], twin = k => f.p.some(p => p.k === k && p.lv === 1), tray = f.inTray().length < TRAY;
  const pool = []; const want = (w, o) => { if (o) pool.push([w, o]); };
  if (tray) { for (const k of prod) if (canFit(s, k) || twin(k)) want(3, card.machine(s, k, twin(k) ? 'joins your ' + MACHINES[k].n : '')); for (const k of ['bellows', 'stamp', 'furnace', 'grease']) if ((k !== 'furnace' || s.d > 5) && (canFit(s, k) || twin(k))) want(k === 'grease' ? 1 : 2, card.machine(s, k, twin(k) && k !== 'grease' ? 'joins your ' + MACHINES[k].n : '')); if (s.crew.length < 14) for (const k of ['archer', 'baker']) if (!kinds.has(k) && (k !== 'baker' || s.d > 5) && canFit(s, { archer: 'fletcher', baker: 'oven' }[k])) want(2, card.team(k)); }
  if (f.w < 6 || f.h < 6) want(s.st.left < 3 ? 4 : 1.5, card.grow()); if (s.crew.length < 14) want(crowded ? 4 : 1, card.hire('gunner', 2, crowded ? 'your belt is full' : '')); if (!kinds.has('drummer') && s.d > 5) want(1, card.hire('drummer', 1));
  while (out.length < 3 && pool.length) { let t = pool.reduce((a, q) => a + q[0], 0) * r.n(), i = 0; while (i < pool.length - 1 && (t -= pool[i][0]) > 0) i++; add(pool.splice(i, 1)[0][1]); }
  return { title, options: out };
}
export function applyOption(s, o) {
  const d = o.do; if (d.crew) s.hire(d.crew, d.n || 1);
  if (d.grow) { const f = s.floor; if (f.w <= f.h && f.w < 6) f.w++; else f.h++; s.belt.size(f.w, f.h); s.changed(); s.ev.push({ e: 'grow' }); }
  if (d.machine) s.deliver(d.machine);
}
// Everybody he has left, all at once. They are paper: one hit each. They are there to be melted.
export const flood = (s, n) => block(s.rng, 'runner', n, 0, { cols: 6, gap: .3, hp: 1, sp: 1.15 });
