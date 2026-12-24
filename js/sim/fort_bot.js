// Plays the fort so it can be measured. skill 0 drifts, 1 is competent, 2 is sharp.
// plan: { order: ['tower', ...] } forces a fixed shopping list, { good: id } always takes that good first, { fork: 0 | 1 } always the same side.
import { targets } from './fort_siege.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const LIKE = { tower: 7, wall: 6.4, hearth: 6.8, barracks: 5.4, bow: 6, porter: 4.6, mill: 4.6, pack: 3.4, boots: 2.4, mortar: 5.2, frost: 4, brazier: 6.2, watch: 9, ram: 7 };
const GOOD = { ricochet: 7, fire: 7, secondbow: 7, coinshot: 6, loudhorn: 5.5, ironcrew: 6, tar: 6, volley: 6, scarecrow: 5.5, bounty: 5, interest: 5, thorns: 5, repair: 5, sprint: 4.5, pockets: 4.5, lucky: 5, whet: 4, sack: 4, log: 3 };

export function fortBot(s, skill = 1, dt = 1 / 60, plan = {}) {
  const h = s.h; if (s.over) return;
  if (s.offer) { s.take(pickGood(s, skill, plan)); return; }
  if (h.dead > 0) { h.mx = h.my = 0; return; }
  const close = s.foes.filter(f => D(f, h) < 2.3 + f.r * .5).length, foe = threat(s);
  const go = goal(s, skill, plan, close, foe); let { x, y, stop = .3 } = go;
  if (skill) { const safe = dodge(s, x, y, stop, skill); if (safe) { x = safe.x; y = safe.y; stop = .15; } }
  const dx = x - h.x, dy = y - h.y, q = Math.hypot(dx, dy); if (q > stop) { h.mx = dx / q; h.my = dy / q; } else h.mx = h.my = 0;
  button(s, skill, close, go);
}
function button(s, skill, close, go) {
  const h = s.h; if (s.phase === 'muster') { if (go.idle) s.action(); return; }
  if (s.phase === 'calm') { // calling early keeps a streak and pays, but only a sharp player reads the moment
    if (skill >= 2 && s.twist !== 'clock' && !go.busy && !s.owed && s.tm < (s.mult() > 1 ? 7.5 : 6) && s.hearth.hp > s.hearth.max * .55) s.action(); return;
  }
  if (s.hornC < s.need()) return;
  const R = s.good('loudhorn') ? 8 : 5, n = s.foes.filter(f => D(f, h) < R).length, big = s.foes.some(f => (f.k === 'boss' || f.k === 'brute') && D(f, h) < 4);
  if (close > (skill ? 2 : 5) || (skill && (n >= 6 || (big && n > 2) || (h.hp < h.max * .5 && n > 1)))) s.action();
}
// The foe most worth standing near: furthest along, not too far from here.
function threat(s) {
  const h = s.h; let b = null, bd = 1e9;
  for (const f of s.foes) {
    if (!s.camp && Math.hypot(f.x, f.y) > (s.lights ? 16 : 14.5)) continue;
    const v = D(f, h) - f.s * .16 - (f.k === 'roller' ? 3 : 0) - (f.k === 'boss' ? 1 : 0);
    if (v < bd) { bd = v; b = f; }
  }
  return b;
}
function shop(s, skill, plan) { // what to walk to with this many coins. Coins put in stay in, so big things are paid for in trips
  const h = s.h; let best = null, bs = -1e9;
  if (s.on && s.payN && !s.lock && h.stack > 0) return { x: s.on.x, y: s.on.y, p: s.on.p, stop: .5, busy: 1 }; // started paying: stay until it is bought or the pack is empty
  if (h.stack < 3) return null; const next = s.phase === 'wave' ? s.cur : s.next, theme = next?.id;
  for (const p of s.plots) {
    if (!s.open(p)) continue; const c = s.cost(p), rem = c - p.paid, pads = s.pads(p), side = s.forked(p) ? fork(s, p, plan) : 0, at = pads[side] || pads[0];
    if (h.stack < Math.min(rem, Math.max(10, h.cap * .35))) continue;
    let v = (plan.order ? 12 - plan.order.indexOf(p.type) * 1.2 : LIKE[p.type] || 1) * (p.lv ? p.type === 'hearth' ? 1 : .74 : 1);
    if (!plan.order && skill) {
      if (p.type === 'tower' || p.type === 'wall' || p.type === 'brazier') v += next?.main === p.lane ? 1.6 : next?.lanes.includes(p.lane) ? .3 : -1.6;
      if (theme === 'runners' && p.type === 'wall') v += 1.5;
      if (theme === 'bombers' && p.type === 'wall') v -= 1.5;
      if (theme === 'shields' && (p.type === 'barracks' || p.type === 'mortar')) v += 1.5;
      if (theme === 'crowd' && p.type === 'mortar') v += 1;
      if (theme === 'brutes' && (p.type === 'frost' || p.type === 'bow')) v += 1.4;
      if (theme === 'thieves' && (p.type === 'porter' || p.type === 'pack')) v += 1;
      if ((p.type === 'mill' || p.type === 'porter') && s.waves - s.wave < 3) v -= 3;
      if (p.type === 'mill' && s.wave < 2) v += 1;
      if (s.sale === p) v += 2.4;
      if (p.ruin && p.good) v += 2;
      if (p.type === 'hearth' && s.hearth.hp < s.hearth.max * .5) v += 2; v -= c * .012;
    }
    v += (p.paid ? 1.5 : 0) - Math.hypot(at.x - h.x, at.y - h.y) * .12; if (v > bs) { bs = v; best = { x: at.x, y: at.y, p, stop: .3, busy: 1 }; }
  }
  return best && stepOff(s, best);
}
// The box you just paid at takes nothing until you have been out of it, so walk out and come back.
function stepOff(s, t) {
  const K = s.lock; if (!K || K.p !== t.p) return t;
  const a = Math.atan2(s.home.y - K.y, s.home.x - K.x); return { ...t, x: K.x + Math.cos(a) * 1.7, y: K.y + Math.sin(a) * 1.7, stop: .1 };
}
function fork(s, p, plan) {
  if (plan.fork != null) return plan.fork; const t = s.next?.id;
  if (p.type === 'tower') return s.plots.some(q => q.fork === 'longbow') || t === 'crowd' || t === 'shields' ? 1 : 0;
  if (p.type === 'wall') return s.boulder || t === 'bombers' || t === 'boss' ? 1 : 0; return s.crew.length > 5 ? 1 : 0;
}
function goal(s, skill, plan, close, foe) {
  const h = s.h, away = f => ({ x: h.x - (f.x - h.x) * 3, y: h.y - (f.y - h.y) * 3, stop: 0 }), quiet = close < 2, near = foe ? D(foe, h) : 99;
  if (s.phase === 'push') return siege(s, skill, plan, close, foe, away);
  if (h.hp < h.max * (skill ? .42 : .2)) return { ...s.home };
  if (close > (skill ? 2 : 6) && foe) return away(foe);
  if (skill) {
    if (s.rope && s.rope.p.lv) { const R = s.rope, k = .55, mx = R.x + (R.p.x - R.x) * k, my = R.y + (R.p.y - R.y) * k; return { x: mx, y: my, stop: .1 }; }
    const ice = s.plots.find(p => p.ice); if (ice && quiet) return { x: ice.x, y: ice.y - 1.4, stop: .4 };
    if (s.chest) return { x: s.chest.x, y: s.chest.y, stop: .2 };
    if (s.runner && (skill > 1 || D(s.runner, h) < 13) && s.hearth.hp > s.hearth.max * .5 && Math.hypot(s.runner.x, s.runner.y) < 17) {
      const r = s.runner, k = D(r, h) > 6 ? 1.6 : .5, a = Math.atan2(r.ty - r.y, r.tx - r.x);
      return { x: r.x + Math.cos(a) * 2.9 * k, y: r.y + Math.sin(a) * 2.9 * k, stop: 4 };
    }
    if (s.popups.length && quiet) { const q = s.popups.reduce((a, b) => D(a, h) < D(b, h) ? a : b); if (near > 4) return { x: q.x, y: q.y, stop: 4.5 }; }
  }
  if (skill && s.boulder && !s.boulder.back && s.boulder.x != null && quiet) return { x: s.boulder.x * .85, y: s.boulder.y * .85, stop: 5 };
  if (s.owed > 0 && (s.phase !== 'wave' || (quiet && near > 6) || !foe || (s.twist === 'clock' && near > 4))) return { x: s.cartAt.x, y: s.cartAt.y, stop: .6, busy: 1 };
  const buy = (skill || s.phase !== 'wave') && (quiet || !foe) ? shop(s, skill, plan) : null; if (buy) return buy;
  const coin = coins(s, skill); if (coin) return coin;
  if (foe) return { x: foe.x, y: foe.y, stop: 4.6 };
  if (s.phase === 'muster') return { x: h.x, y: h.y, idle: 1 };
  if (s.phase === 'wave') { const g = s.lanes[s.cur.main].gate; return { x: g.x * .85, y: g.y * .85, stop: 1 }; }
  const g = s.lanes[s.next.main].gate; return skill ? { x: g.x * .75, y: g.y * .75, stop: 1 } : { ...s.home };
}
function coins(s, skill) {
  const h = s.h;
  if (h.stack >= h.cap) return null;
  let b = null, bd = skill ? 200 : 40;
  for (const c of s.coins) {
    if (c.t < .4) continue;
    const q = ((c.x - h.x) ** 2 + (c.y - h.y) ** 2) / (c.v > 1 ? 2 : 1);
    if (q < bd && (!s.camp || Math.hypot(c.x - s.camp.x, c.y - s.camp.y) > 3)) { bd = q; b = c; }
  }
  return b && { x: b.x, y: b.y, busy: bd < 60 ? 1 : 0 };
}
function siege(s, skill, plan, close, foe, away) {
  const h = s.h, G = s.tgate, c = s.camp, back = s.rally(); if (skill && h.hp < h.max * .35) return { x: back.x, y: back.y, stop: .5 };
  if (close > (skill ? 2 : 5) && foe) return away(foe);
  const w = skill && close < 2 ? s.plots.filter(p => (p.type === 'watch' || p.type === 'ram' || (p.type === 'hire' && D(p, h) < 9)) && s.open(p) && s.cost(p) - p.paid <= h.stack && (p.type !== 'ram' || G.hp > G.max * .4)).sort((a, b) => D({ x: a.px, y: a.py }, h) - D({ x: b.px, y: b.py }, h))[0] : null;
  if (w) return stepOff(s, { x: w.px, y: w.py, p: w, stop: .3 });
  const coin = skill && close < 2 ? coins(s, skill) : null; if (coin && D(coin, h) < 5) return coin;
  if (foe && D(foe, h) < 5) return { x: h.x, y: h.y };
  const t = targets(s).sort((a, b) => D(a, h) - D(b, h))[0] || c; return { x: t.x, y: t.y, stop: 5.4 };
}
function dodge(s, tx, ty, stop, skill) { // would I be standing in it when it lands?
  const h = s.h, L = s.lobs.filter(l => l.T - l.t < (skill > 1 ? 1.1 : .75) && Math.hypot(l.x - h.x, l.y - h.y) < 7);
  if (!L.length) return null;
  const bad = (x, y, m) => L.some(l => Math.hypot(l.x - x, l.y - y) < l.r + m);
  const q = Math.hypot(tx - h.x, ty - h.y) || 1, st = q > stop ? Math.min(q, 1.6) : 0, nx = h.x + (tx - h.x) / q * st, ny = h.y + (ty - h.y) / q * st;
  if (!bad(nx, ny, .25) && !bad(h.x, h.y, .1)) return null;
  let b = null, bs = 1e9;
  for (const r of [0, 1.2, 2.2, 3.4]) for (let i = 0; i < (r ? 10 : 1); i++) {
    const a = i * .628, x = h.x + Math.cos(a) * r, y = h.y + Math.sin(a) * r;
    if (bad(x, y, .3)) continue;
    const v = r * 1.4 + Math.hypot(tx - x, ty - y) * .25 + s.foes.filter(f => Math.hypot(f.x - x, f.y - y) < 1.6).length;
    if (v < bs) { bs = v; b = { x, y }; }
  }
  return b;
}
function pickGood(s, skill, plan) {
  const O = s.offer.options;
  if (plan.good) { const i = O.findIndex(o => o.id === plan.good); if (i >= 0) return i; }
  if (!skill) return 0;
  if (plan.pairs) { const i = O.findIndex(o => !!o.pair === plan.pairs > 0); if (i >= 0) return i; }
  if (plan.any) return Math.floor(s.t * 7) % O.length;
  let b = 0, bs = -1;
  O.forEach((o, i) => {
    const lv = s.good(o.id), v = (GOOD[o.id] || 1) - lv * (o.id === 'secondbow' || o.id === 'fire' ? .6 : 1.6) + (o.pair && skill > 1 ? 2 : o.pair ? .8 : 0) + (o.id === 'interest' ? (s.waves - s.wave > 3 ? 1 : -1.5) : 0) + (o.id === 'repair' && s.plots.some(p => p.type === 'wall' && !p.lv && s.open(p)) ? 1 : 0);
    if (v > bs) { bs = v; b = i; }
  });
  return b;
}
