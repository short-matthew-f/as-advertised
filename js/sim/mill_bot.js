// Somebody to play the Mill when nobody is there. Every move costs what a thumb needs: one machine at a time, and it stands still meanwhile.
//   2 sharp: searches for the best floor and rides the rush to the edge · 1 competent: puts things where they help, rushes carefully
//   below .5 careless: any free place, any choice, lets the rush burst · below 0: has not understood the neighbours or the button at all
import { base, search, places, cellsOf, turns, alike, solve } from './mill_floor.js';
import { Rng } from '../core/rng.js';

const HAND = [1.7, 1.05, .7]; // seconds for one drag
export function millBot(s, skill = 1, dt = 1 / 60) {
  const b = s.bot ||= { r: new Rng((s.o.seed || 1) * 13 + 5), busy: skill > 1 ? .8 : 1.6, todo: [], fail: 0, tries: 0 }, lv = skill < .5 ? 0 : skill < 1.5 ? 1 : 2, r = b.r;
  if (s.over) return;
  if (s.offer) { if (s.hand) s.back(); return s.take(choose(s, skill, r)); }
  rush(s, skill, b, dt);
  if ((b.busy -= dt) > 0) return;
  if (s.hand) {
    // finish the drag that was started
    const t = b.goal; b.goal = null;
    const p = s.hand; if (t && t.turn != null) p.r = t.r;
    const into = t?.merge && s.floor.get(t.merge), q = into ? s.joins(into) : t && s.plan(t.x, t.y, t, true); b.busy = lv > 1 ? .12 : .35;
    if (q && (into || (q.x === t.x && q.y === t.y && q.type !== 'merge'))) s.put(q); else {
      s.back(); b.fail++;
      b.todo.length = 0;
    }
    return;
  }
  // something lies on the floor: swipe it off. Not everybody sees that at once
  const lid = s.floor.lids.find(q => q.on);
  if (lid) {
    if (b.lid !== lid.id) { b.lid = lid.id; b.busy = skill < 0 ? 5 : [2.6, .8, .3][lv]; return; }
    b.busy = [.6, .35, .25][lv]; s.toss(lid.id); return;
  }
  // he pulls at a machine: put a thumb on it and hold
  const line = s.boss?.line;
  if (line && skill >= 0) {
    if (b.line !== line.id) { b.line = line.id; b.busy = [2.8, 1.2, .5][lv]; return; }
    if (!s.floor.get(line.id)) return;
    s.holding = line.id; b.busy = .1; return;
  }
  if (b.line) { b.line = 0; s.holding = null; }
  if (b.slid !== s.slides) { b.slid = s.slides; b.todo.length = 0; b.sig = ''; } // everything lies somewhere else now
  const iced = s.floor.on().find(p => p.ice > 0);
  if (iced) {
    // see it first, then tap until it breaks
    if (b.iced !== iced.id) { b.iced = iced.id; b.busy = skill < 0 ? 4 : [2.6, 1, .45][lv]; return; }
    b.busy = [.6, .3, .2][lv]; s.turn(iced.id);
    if (!iced.ice) b.iced = 0; return;
  }
  const jam = s.floor.p.find(p => p.jam > 0);
  if (jam) {
    b.jam = (b.jam || 0) + 1; b.busy = [2.6, .9, .35][lv];
    if (b.jam > 1) { b.jam = 0; s.turn(jam.id); }
    return;
  }
  const take = (p, x, y, rr, o = {}) => {
    s.grab(p.id); b.goal = { x, y, r: rr, turn: 1, ...o };
    b.busy = HAND[lv] + (rr !== p.r ? .25 : 0);
  };
  const loose = s.floor.inTray();
  if (lv > 0 && s.floor.merge) {
    // two alike belong together, wherever they are
    const all = [...loose, ...s.floor.on()];
    for (const p of all) {
      const q = all.find(q => q !== p && q.at === 'floor' && alike(p, q));
      if (q) {
        const c = cellsOf(p), e = cellsOf(q), f = s.floor;
        const x = Math.max(0, Math.min(f.w - c.w, Math.round(q.x + e.w / 2 - c.w / 2))), y = Math.max(0, Math.min(f.h - c.h, Math.round(q.y + e.h / 2 - c.h / 2)));
        return take(p, x, y, p.r, { merge: q.id });
      }
    }
    for (const p of loose) {
      const q = loose.find(q => q !== p && alike(p, q)); if (!q) continue;
      return take(p, 0, 0, p.r, { merge: q.id });
    }
  }
  if (lv === 0) {
    const stuck = skill >= 0 && s.floor.on().find(p => p.lock), L = stuck && places(s.floor, stuck);
    if (L?.length) { const q = r.pick(L); return take(stuck, q.x, q.y, q.r); }
    // anywhere there is room
    for (const p of loose) {
      const L = places(s.floor, p);
      if (L.length) { const q = r.pick(L); return take(p, q.x, q.y, q.r); }
    }
    if (loose.length && (b.tries++ % 4) === 3) {
      const p = loose[0], on = s.floor.on();
      if (on.length) {
        const q = r.pick(on); s.grab(q.id);
        const L = places(s.floor, q); const t = L.length ? r.pick(L) : null;
        b.goal = t && { ...t, turn: 1 }; b.busy = HAND[0];
        return;
      }
    }
    b.busy = 1.2; return;
  }
  // spare parts: whoever looks may see which hole one was cut for, or may not
  const sees = b.sees ||= {}, spare = loose.find(p => p.home && (sees[p.id] ??= r.n() < [0, .7, .86][lv]));
  if (spare && !b.todo.length) {
    const h = spare.home, T = turns(spare.c);
    if (h.x + T[0].w <= s.floor.w && s.floor.clear(s.floor.map(spare), T[0], h.x, h.y)) {
      if (b.saw !== spare.id) { b.saw = spare.id; b.busy = [0, 1.1, .5][lv]; return; }
      return take(spare, h.x, h.y, 0);
    }
  }
  // The rest: is there a plan to carry out?
  if (b.todo.length) {
    const t = b.todo[0], p = s.floor.get(t.id);
    if (!p || (p.at === 'floor' && p.x === t.x && p.y === t.y && p.r === t.r)) { b.todo.shift(); return; }
    if (p.at === 'floor' || p.at === 'tray') {
      const T = turns(p.c), c = T[t.r % T.length], m = s.floor.map(p), hit = s.floor.hits(m, c, t.x, t.y);
      if (hit?.length && b.todo.length > 1 && !b.turned) {
        b.todo.push(b.todo.shift()); b.turned = (b.turned || 0) + 1;
        if (b.turned < b.todo.length) return;
      }
      b.turned = 0; return take(p, t.x, t.y, t.r);
    }
  }
  // anything new: another machine, a lock, or the horde leaning the other way
  const locked = s.floor.on().filter(p => p.lock), sig = s.floor.p.map(p => p.id + p.at[0] + p.lv).join() + s.floor.w * s.floor.h + [...s.floor.off].join() + (s.floor.halves ? Math.round(s.floor.lean[0] * 4) : '');
  if (sig === b.sig) { b.busy = .25; return; }
  b.sig = sig; b.busy = lv > 1 ? .3 : .7;
  // anyone who has understood it wants that last gap closed
  if (s.last?.at === 'tray') {
    const w = solve(s.floor, r); b.busy = lv > 1 ? .8 : 2;
    if (w) {
      b.todo = w; b.sig = '';
      return;
    }
  }
  const poor = s.floor.halves && s.st.total < s.st.base * .6;
  if (lv > 1 || locked.length || poor || loose.some(p => !places(s.floor, p).length)) {
    // look for a better floor altogether
    const now = s.st.total, F = s.floor.clone(), hit = search(F, r, lv > 1 ? { runs: 6, steps: 350 } : { runs: 3, steps: 120 }), out = hit.at.filter(q => q.at !== 'floor').length;
    if (hit.rate > now * 1.08 + .2 || out < loose.length) {
      b.todo = hit.at.filter(q => {
        const p = s.floor.get(q.id);
        return q.at === 'floor' && (p.at !== 'floor' || p.x !== q.x || p.y !== q.y || p.r !== q.r);
      });
      b.sig = hit.at.map(q => q.id).join(); return;
    }
  }
  for (const p of loose) {
    // one at a time, where it does the most good
    let g = null; const f = s.floor.clone(), c = f.get(p.id);
    for (const q of places(f, c)) {
      Object.assign(c, { at: 'floor', ...q });
      const v = f.rate() + open(f) * .02 + r.n() * (lv > 1 ? 0 : .3);
      if (!g || v > g.v) g = { v, ...q };
    }
    if (g) return take(p, g.x, g.y, g.r);
  }
}
// What would be left if everything alike were joined.
function joinAll(f) {
  for (let again = true; again;) {
    again = false;
    for (const p of f.p) {
      const q = f.p.find(q => q !== p && alike(p, q)); if (!q) continue;
      f.p.splice(f.p.indexOf(p), 1); q.lv++;
      q.c = base(q.k, q.lv); q.at = 'tray';
      again = true; break;
    }
  }
}
const open = f => -f.gaps().length;
function rush(s, skill, b, dt) {
  if (skill < 0) return;
  const near = s.foes.some(f => !f.idle && f.y < 10), lv = skill < .5 ? 0 : skill < 1.5 ? 1 : 2;
  if (s.rushing) { if (s.heat >= b.stop) s.rush(false); return; }
  if (!near || s.cool > 0 || (b.wait = (b.wait ?? 2) - dt) > 0) return;
  b.wait = [6, 2.4, .25][lv];
  b.stop = lv > 1 ? .97 + b.r.r(0, .1) : lv ? b.r.r(.55, 1.05) : b.r.r(.2, 1.4);
  s.rush(true);
}
function choose(s, skill, r) {
  const L = s.offer.options; if (skill < .5) return Math.floor(r.n() * L.length);
  const hands = s.hands() * 1.3, now = s.st.total;
  let b = 0, bs = -1;
  L.forEach((o, i) => {
    let v;
    if (o.do.machine) {
      const f = s.floor.clone(); for (let i = 0; i < (o.do.n || 1); i++) f.p.push(s.machine(o.do.machine));
      if (f.merge) joinAll(f); const q = search(f, r, { runs: 3, steps: skill > 1.5 ? 200 : 60 });
      v = Math.min(q.rate, hands + (o.do.crew ? 2 : 0));
    } else if (o.do.crew) v = Math.min(now * 1.25, hands + (o.do.n || 1) * 1.9); else v = now * (s.st.left < 3 ? 1.35 : 1.05);
    v *= 1 + r.n() * (skill > 1.5 ? .02 : .4);
    if (v > bs) { bs = v; b = i; }
  });
  return b;
}
