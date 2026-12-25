// Somebody to play the Mill when nobody is there. Every move costs what a thumb needs: one machine at a time, and it stands still meanwhile.
//   2 sharp: searches for the best floor and rides the rush to the edge · 1 competent: puts things where they help, rushes carefully
//   style 'person', with skill 1: measured against somebody who had never seen it (six tries, six losses on levels 3 and 4 of version 24): slow, one
//   machine at a time to where it does well enough, seldom changes what lies there. Aims for how hard a level is are set with this one
//   below .5 careless: any free place, any choice, lets the rush burst · below 0: has not understood the neighbours or the button at all
import { search, places, cellsOf, turns, ways, alike, solve, joinAll } from './mill_floor.js';
import { makes, helps, arrow, FIELD } from './mill_data.js';
import { against } from './mill_flow.js';
import { sharpen } from './mill_waves.js';
import { Rng } from '../core/rng.js';

const HAND = [1.7, 1.05, .7]; // seconds for one drag
const SLOW = 1.7, THINK = 2.4; // what a person needs, beside the ordinary bot; and between two moves
// style, for levels with lines: how somebody plays who never changes their mind (makers, helpers, packed, rolled, loose), or rebuild: looks at who
// is coming and changes the floor for them, also in the middle of a wave. between: the best floor for each whole wave, and no change inside it. Without one: a normal player of that skill.
// cards: choose cards like somebody of that style, if it is to be another one than for the floor.
export function millBot(s, skill = 1, dt = 1 / 60, style, cards = style) {
  const b = s.bot ||= { r: new Rng((s.o.seed || 1) * 13 + 5), busy: skill > 1 ? .8 : 1.6, todo: [], fail: 0, tries: 0 }, lv = skill < .5 ? 0 : skill < 1.5 ? 1 : 2, r = b.r;
  if (s.over) return;
  if (s.offer) { if (s.hand) s.back(); return s.take(s.L.lines ? pick(s, skill, r, cards) : choose(s, skill, r)); }
  // time stands still: whoever has nothing more to do says Go. A person does not try for ever
  const plan = s.phase === 'plan'; if (!plan) b.tries0 = 0; else if ((b.tries0 = (b.tries0 || 0) + dt) > (style === 'person' ? 30 : 40)) { b.tries0 = 0; b.todo.length = 0; if (s.go()) return; }
  rush(s, skill, b, dt);
  if ((b.busy -= dt) > 0) return;
  if (s.hand) {
    // finish the drag that was started
    const t = b.goal; b.goal = null; if (t?.tray) { s.stow(); b.busy = .2; return; }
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
  if (lv && s.landing()) { s.undo(); b.busy = HAND[lv] * .6; return; } // one tap puts back what has slid off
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
    b.busy = HAND[lv] * (style === 'person' ? SLOW : 1) + (rr !== p.r ? .25 : 0);
  };
  const loose = s.floor.inTray();
  // level two has taught joining, so after that even a careless one sees it now and then
  const sawTwo = lv > 0 || (s.L.lines && skill >= 0 && (skill > .2 || (b.look = (b.look ?? 0) + 1) % 3 === 0));
  if (sawTwo && s.floor.merge) {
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
    if (plan && s.go()) return;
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
    if (p && t.at === 'tray') { b.todo.shift(); if (p.at === 'floor') { s.grab(p.id); b.goal = { tray: 1 }; b.busy = HAND[lv]; } return; }
    if (!p || (p.at === 'floor' && p.x === t.x && p.y === t.y && p.r === t.r)) { b.todo.shift(); return; }
    if (p.at === 'floor' || p.at === 'tray') {
      const T = ways(p), c = T[t.r % T.length], m = s.floor.map(p), hit = s.floor.hits(m, c, t.x, t.y);
      if (hit?.length && b.todo.length > 1 && !b.turned) {
        b.todo.push(b.todo.shift()); b.turned = (b.turned || 0) + 1;
        if (b.turned < b.todo.length) return;
      }
      b.turned = 0; return take(p, t.x, t.y, t.r);
    }
  }
  // anything new: another machine, a lock, or somebody else coming
  const mood = s.L.lines ? feel(s, b, lv, style) : '', locked = s.floor.on().filter(p => p.lock), sig = mood + s.floor.p.map(p => p.id + p.at[0] + p.lv).join() + s.floor.w * s.floor.h + [...s.floor.off].join();
  if (sig === b.sig) { if (plan && s.go()) return; b.busy = .25; return; }
  b.sig = sig; b.busy = lv > 1 ? .3 : style === 'person' ? THINK : .7;
  // anyone who has understood it wants that last gap closed
  if (s.last?.at === 'tray') {
    const w = solve(s.floor, r); b.busy = lv > 1 ? .8 : 2;
    if (w) {
      b.todo = w; b.sig = '';
      return;
    }
  }
  if (s.L.lines) return rethink(s, b, lv, style, r, loose, take);
  if (lv > 1 || locked.length || loose.some(p => !places(s.floor, p).length)) {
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
const open = f => -f.gaps().length;
function rush(s, skill, b, dt) {
  if (skill < 0) return;
  const near = s.foes.some(f => !f.idle && f.y < 10), lv = skill < .5 ? 0 : skill < 1.5 ? 1 : 2;
  if (s.rushing) { if (s.heat >= b.stop) s.rush(false); return; }
  if (!near || s.cool > 0 || s.phase === 'plan' || (b.wait = (b.wait ?? 2) - dt) > 0) return;
  // where it is rare, whoever knows that keeps it until there are enough of them to be worth it, or until somebody is close
  if (s.L.lines && !s.night && lv) {
    let there = 0, close = false; for (const f of s.foes) if (!f.idle && f.y < FIELD.range) { there += f.hp; if (f.y < 3.2) close = true; }
    if (!close && there < s.promise() * (lv > 1 ? .8 : b.keep ??= b.r.r(0, .45))) return;
    b.keep = null;
  }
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
    } else if (o.do.sharp) {
      const f = s.floor.clone(); sharpen(f, o.do.sharp); v = f.rate(); // harder bullets need no more hands
    } else if (o.do.crew) v = Math.min(now * 1.25, hands + (o.do.n || 1) * 1.9); else v = now * (s.st.left < 3 ? 1.35 : 1.05);
    v *= 1 + r.n() * (skill > 1.5 ? .02 : .4);
    if (v > bs) { bs = v; b = i; }
  });
  return b;
}

// ---------- lines and armour ----------
const TIN = a => [{ k: 'tin', hp: 4 * a, a, all: 1 }], CROWD = h => [{ k: 'paper', hp: h, a: 0, all: 1 }];
// What a floor is worth to somebody of this style. Whoever never changes their mind judges it by the same thing in every wave.
function taste(s, style) {
  const w = s.waves[Math.max(0, s.wave - 1)], L = Array.isArray(w) ? w : [], a = Math.max(1.5, ...L.map(g => g.k === 'boss' ? 0 : g.a || 0)), h = Math.max(.5, ...L.filter(g => g.k === 'paper').map(g => g.hp)), can = s.cans();
  const pay = (st, ask) => against(st.goods, ask, can) * (st.full ? 4 / 3 : 1);
  if (style === 'packed') return f => { const st = f.stats(), k = st.goods.reduce((v, g) => v + (g.crate ? g.n * 3 : 0), 0) / Math.max(.01, st.goods.reduce((v, g) => v + g.n * (g.crate ? 3 : 1), 0)); return pay(st, TIN(a)) * (.2 + .8 * k); };
  if (style === 'rolled') return f => { const st = f.stats(), k = st.goods.reduce((v, g) => v + (g.crate === 2 ? g.n * 6 : 0), 0) / Math.max(.01, st.goods.reduce((v, g) => v + g.n * [1, 3, 6][g.crate], 0)); return pay(st, CROWD(h)) * (.2 + .8 * k); };
  if (style === 'burning') return f => { const st = f.stats(), k = st.goods.reduce((v, g) => v + (g.fire ? g.n * (g.crate ? 3 : 1) : 0), 0) / Math.max(.01, st.made); return pay(st, TIN(a)) * (.2 + .8 * Math.min(1, k)); };
  if (style === 'loose') return f => { const st = f.stats(), k = st.goods.reduce((v, g) => v + (g.crate || g.fire ? g.n * (g.crate ? 3 : 1) : 0), 0) / Math.max(.01, st.made); return pay(st, CROWD(h)) * (1 - .8 * Math.min(1, k)); };
  if (style === 'makers' || style === 'helpers') return f => { const st = f.stats(); return pay(st, [TIN(a)[0], CROWD(h)[0]]); };
  if (style === 'between') { const ask = sorts(s, L.map(g => ({ ...g, hp: g.hp / s.power, a: (g.a || 0) / s.power }))); return f => { const st = f.stats(); return pay(st, ask); }; }
  return f => f.rate();
}
// Has the horde changed so much that the floor is worth another look?
function feel(s, b, lv, style) {
  if (style === 'between') return 'w' + s.wave;
  if (style && style !== 'rebuild' && style !== 'person') return '';
  const now = () => { const L = s.floor.ask || [], all = L.reduce((a, t) => a + t.all, 0) || 1; return L.filter(t => t.all / all > .3).map(t => t.a ? 'a' : t.k === 'paper' ? 'p' : 'n').sort().join('') + s.wave; };
  if (style === 'rebuild' || lv > 1) return now();
  const at = s.wave + s.phase; if (b.felt !== at) { b.felt = at; if (s.phase === 'plan' || b.r.n() < (style === 'person' ? .35 : .6)) b.mood = now(); } // now and then somebody forgets
  return b.mood || '';
}
// Is another floor worth the time it takes to lay it? A few moves from here, looked at one after the other, or everything new.
function rethink(s, b, lv, style, r, loose, take) {
  // a machine in the tray is a machine for nothing, and a floor without a gap is a star as long as that one has not been earned
  const like = taste(s, style), star = s.night ? !s.night.full : !s.fulls && (s.last || s.wave > 2), worth = f => like(f) * (1 - .06 * f.inTray().length) * (star && !f.free() ? 1.3 : 1);
  const F = s.floor.clone(), one = style === 'person', hand = s.phase === 'plan' ? .1 : HAND[lv] * (one ? SLOW : 1) + .15, // while they wait for you, a move costs nothing
    stays = style && style !== 'rebuild' && style !== 'between' && !one, T = stays ? 40 : style === 'between' ? 30 : 13, tray = 3;
  const key = f => f.p.map(p => p.at[0] + p.x + p.y + p.r).join(), at = f => f.p.map(q => ({ id: q.id, at: q.at, x: q.x, y: q.y, r: q.r }));
  const now = worth(F), gain = (v, n) => v * (T - n * hand) + now * n * hand * .5; // while things move about, half of it stands still
  let best = { g: gain(now, 0) * 1.03, n: 0 }, front = [{ f: F, v: now, L: [] }]; const seen = new Set([key(F)]);
  for (let n = 1; n <= (one ? 1 : 3); n++) {
    const next = [];
    for (const { f, L } of front) for (const p of f.p) {
      if (p.at !== 'floor' && p.at !== 'tray') continue; const was = { at: p.at, x: p.x, y: p.y, r: p.r };
      if (L.some(q => q.id === p.id)) continue;
      const spots = places(f, p).map(q => ({ at: 'floor', ...q })); if (was.at === 'floor' && arrow(p.k) && f.inTray().length < tray) spots.push({ at: 'tray' });
      for (const q of spots) {
        Object.assign(p, q); const k = key(f); if (seen.has(k)) continue; seen.add(k);
        const v = worth(f) * (one ? .75 + .5 * r.n() : 1) + (was.at === 'tray' ? .02 : 0), way = [...L, { id: p.id, ...q }]; next.push({ v, L: way, k: f }); const g = gain(v, n) + (loose.length - f.inTray().length) * .5;
        if (g > best.g) best = { g, n, L: way };
      }
      Object.assign(p, was);
    }
    next.sort((a, b) => b.v - a.v); front = next.slice(0, lv > 1 ? 5 : 2).map(({ v, L, k }) => { const f = k.clone(); for (const q of L.slice(-1)) Object.assign(f.get(q.id), q); return { f, v, L }; });
  }
  if (one && (best.L || s.st.goods?.length)) { if (best.L) b.todo = best.L; return; } // with nothing at all being made anybody starts moving everything about
  const hit = search(F, r, { worth, ...(lv > 1 ? { runs: 4, steps: 240 } : { runs: 2, steps: 110 }) }), L = hit.at.filter(q => { const p = s.floor.get(q.id); return q.at === 'floor' && (p.at !== 'floor' || p.x !== q.x || p.y !== q.y || p.r !== q.r); });
  const g = gain(hit.rate, L.length) + (loose.length - hit.at.filter(q => q.at !== 'floor').length) * .5; if (g > best.g) best = { g, n: L.length, L };
  if (best.L) b.todo = best.L;
}
function pick(s, skill, r, style) {
  const L = s.offer.options; if (style === 'person') style = undefined; if (skill < .5) return Math.floor(r.n() * L.length);
  const first = { makers: k => makes(k), helpers: k => helps(k), packed: k => arrow(k), rolled: k => arrow(k), burning: k => k === 'kiln' }[style], want = first && L.findIndex(o => o.do.machine && first(o.do.machine));
  if (want >= 0 && want != null) return want;
  // otherwise: what is best against the next wave, and the one after it
  const asks = [s.next, s.waves[s.wave + 1]].filter(Array.isArray).map(w => sorts(s, w)), worth = style && style !== 'rebuild' ? taste(s, style) : null;
  let b = 0, bs = -1;
  L.forEach((o, i) => {
    if (style === 'loose' && arrow(o.do.machine || '')) return;
    const f = s.floor.clone(), can = s.cans(); let v = 0, k = 1;
    if (o.do.crew) { const w = { gunner: 'shot', archer: 'bolt', baker: 'pie' }[o.do.crew], n = o.do.hands || o.do.n || 1; if (w) can[w] += { shot: 3, bolt: 2, pie: 1.5 }[w] * n; else k = 1.12; }
    if (o.do.sharp) sharpen(f, o.do.sharp);
    if (o.do.machine) { for (let j = 0; j < (o.do.n || 1); j++) f.p.push(s.machine(o.do.machine)); if (f.merge) joinAll(f); }
    if (o.do.power) k = o.do.power; if (o.do.grow) k = s.st.left < 3 ? 1.35 : 1.05;
    f.can = can;
    for (const ask of worth ? [null] : asks) {
      f.ask = ask || f.ask; const q = search(f, r, { worth: worth || undefined, runs: skill > 1.5 ? 3 : 2, steps: skill > 1.5 ? 260 : 60 }); v += q.rate;
    }
    v *= k * (1 + r.n() * (skill > 1.5 ? .02 : .4)); if (v > bs) { bs = v; b = i; }
  });
  return b;
}
function sorts(s, w) {
  const T = {}; for (const g of w) { const t = T[g.k] ||= { k: g.k, hp: 0, a: 0, all: 0, n: 0 }; t.hp += g.hp; t.n++; t.all += g.hp * (g.k === 'boss' ? .5 : 1); t.a = Math.max(t.a, g.a || 0); if (g.wet) t.wet = 1; if (g.pop) t.pop = g.pop; if (g.row) t.near = g.near; }
  return Object.values(T).map(t => ({ ...t, hp: t.hp / t.n }));
}
