// One rule for each rival island. setup / step / flip / think / popped / bot are all optional.
//   answer: how many come running when you take a square (1 = as usual), nowaves: nobody sets out for your side
//   flipT: squares take this many times longer, wave: size of their waves, lv: how big a newcomer is, keeper: beat him to open the flag
import { CELL } from './rival_field.js';
import { HARD } from './rival_data.js';
const hyp = Math.hypot;
const middle = q => [q.x * CELL, q.y * CELL];

export const TWIST = {
  // Kevin and friends: all asleep until one of them is hit. All but Kevin: nothing wakes him, but he does roll
  asleep: {
    answer: 0, nowaves: 1,
    setup(s) {
      for (const u of s.units) if (u.side) u.slp = 1;
      const B = s.bossU; if (B) B.ball = 1;
      s.asleep = s.units.filter(u => u.slp && !u.ball).length;
    },
    step(s, dt) {
      const B = s.bossU; if (s.asleep && s.t > 45) s.wake(null, 0); // somebody has to be first
      if (!B || s.locked) return;
      B.open0 ??= s.t;
      if (B.stir && (B.stir -= dt) <= 0) { B.stir = 0; B.bound = 0; B.far = 0; s.ev.push({ e: 'over', x: B.x, y: B.y }); }
      if (B.bound == null && !B.stir && s.t > B.open0 + (s.byKevin ? 25 : 45)) { B.bound = 1; s.ev.push({ e: 'over', x: B.x, y: B.y, self: 1 }); } // nobody Charges him: then he does it himself
    },
    // red ground along the way he is going to come, so that there is time to walk off it
    stir(s, B) {
      B.stir = 2.2; let x = B.x, y = B.y;
      for (let i = 0; i < 4; i++) {
        const [a, b] = this.way(s, x, y, s.flags[0]); x += a * 2.7; y += b * 2.7;
        s.slams.push({ x, y, r: 1.7, t: -.1 * i, T: 2.2 + .1 * i, d: 0, kind: 'kevin', soft: 1 });
      }
      s.ev.push({ e: 'stir', x: B.x, y: B.y });
    },
    way(s, x, y, f) { // which way to roll: straight there if there is land, else square by square
      let gx = f.x, gy = f.y;
      if (!s.f.clear(x, y, gx, gy)) { const a = s.f.at(x, y), b = s.f.at(gx, gy), n = a && b && a !== b ? s.f.next(a, b) : null; if (n) [gx, gy] = middle(n); }
      const l = hyp(gx - x, gy - y) || 1; return [(gx - x) / l, (gy - y) / l];
    },
    // a Charge sends him off like a ball, and once the flag is open there is only one place he can go
    kick(s, B, u, g) {
      if (B.kid === u.cid) return; B.kid = u.cid; B.n = B.hitf = 0;
      if (s.locked) { const a = Math.atan2(u.cy, u.cx), v = 8 + 5 * g; B.kx = Math.cos(a) * v; B.ky = Math.sin(a) * v; }
      else { if (B.bound === 0 || B.stir) s.ev.push({ e: 'sent', x: B.x, y: B.y }); B.bound = 1; B.stir = 0; s.slams = s.slams.filter(q => q.kind !== 'kevin'); }
      s.ev.push({ e: 'roll', x: B.x, y: B.y });
    },
    roll(s, B, dt) {
      const to = B.bound == null ? null : s.flags[B.bound], F = s.f;
      if (to) {
        const [a, b] = this.way(s, B.x, B.y, to), v = B.bound ? 13 : 8.5; B.kx += (a * v - B.kx) * Math.min(1, dt * 14); B.ky += (b * v - B.ky) * Math.min(1, dt * 14);
      }
      const v = hyp(B.kx, B.ky), f = s.flags[1]; if (v < .4) { B.kx = B.ky = 0; return; }
      const x = B.x + B.kx * dt, y = B.y + B.ky * dt, k = to ? 1 : Math.exp(-1.3 * dt); B.ph += v * dt;
      // the edge of the island turns him back
      if (F.at(x, B.y)) B.x = x; else B.kx *= -.7;
      if (F.at(B.x, y)) B.y = y; else B.ky *= -.7;
      B.kx *= k; B.ky *= k;
      if (v < 2.5) return;
      if (B.bound === 0) return this.flatten(s, B, v * dt);
      for (const e of s.units) if (e.side && !e.dead && !e.ball && hyp(e.x - B.x, e.y - B.y) < B.r + .5) {
        const a = Math.atan2(e.y - B.y, e.x - B.x); e.slp = 0; e.kx = Math.cos(a) * v; e.ky = Math.sin(a) * v;
        s.ev.push({ e: 'skittle', n: ++B.n, x: e.x, y: e.y }); s.hit(e, e.max * .7);
      }
      s.asleep = s.units.filter(u => u.slp && !u.dead && !u.ball).length;
      if (hyp(f.x - B.x, f.y - B.y) > B.r + .5) return;
      if (s.locked) { if (!B.hitf) s.ev.push({ e: 'clank', x: f.x, y: f.y }); B.hitf = 1; return; }
      if (B.bound !== 1) return; // only when somebody sent him, not while he is coming off it
      B.bound = null; B.kx *= -.2; B.ky *= -.2; s.byKevin = 1;
      if (f.hp < f.max * .7) { s.ev.push({ e: 'timber2', x: f.x, y: f.y }); s.hitFlag(1, f.max); return; }
      // the first time it only bends, and he comes back off it like a ball: at you
      f.hp = f.max * .5; f.fl = 1; B.open0 = s.t; s.ev.push({ e: 'bounce', x: f.x, y: f.y }); this.stir(s, B);
    },
    // over your people, who get up again, and against your flag, which only wobbles. A fright, no more: this is the first island
    flatten(s, B, d) {
      const own = s.flags[0], h = s.h; B.far += d;
      for (const u of s.units) if (!u.side && !u.dead && !(u.flat > s.t) && hyp(u.x - B.x, u.y - B.y) < B.r + .45) {
        u.flat = s.t + 2; u.stun = 1.5; u.hp = Math.max(u.max * .3, u.hp - u.max * .25); u.fl = 1; s.ev.push({ e: 'flat', x: u.x, y: u.y });
      }
      if (h.dead <= 0 && h.inv <= 0 && hyp(h.x - B.x, h.y - B.y) < B.r + .4) { h.hp = Math.max(h.max * .3, h.hp - h.max * .3); h.fl = .7; h.inv = 1; s.ev.push({ e: 'ouch' }); }
      const there = hyp(own.x - B.x, own.y - B.y) < B.r + .7;
      if (there) { own.hp = Math.max(own.max * .3, own.hp - own.max * .35); own.fl = 1; s.ev.push({ e: 'thump', x: own.x, y: own.y }); }
      if (there || B.far > 13) { B.bound = null; B.kx *= -.3; B.ky *= -.3; s.ev.push({ e: 'settled', x: B.x, y: B.y }); }
    },
    bot(s, skill, go) { // the flag is open: line him up and let go
      const B = s.bossU, h = s.h; if (s.locked || !B || B.bound === 1) return false;
      const d = hyp(B.x - h.x, B.y - h.y) || 1;
      if (d < 5 && !h.held) { h.held = true; s.bs.hold = 0; }
      if (h.held && s.rally >= 1 && d < s.chargeLen) { h.mx = (B.x - h.x) / d; h.my = (B.y - h.y) / d; h.held = false; s.bs.wait = 2; return true; }
      go(B.x, B.y); return true;
    },
  },
  // Dozens of them, standing about. Step on a square and everyone on it wakes up
  idle: {
    answer: .8, nowaves: 1,
    setup(s) { for (const u of s.units) if (u.side) { u.slp = 2; u.push = 0; } s.asleep = s.units.filter(u => u.slp).length; },
    step(s) {
      if (s.n % 6 || !s.asleep) return;
      if ((s.opened && s.asleep > 4) || s.alone) { // the flag is open, or your side has gone quiet: at last the rest look up
        s.ev.push({ e: 'noticed', n: s.asleep });
        for (const e of s.units) if (e.side) e.push = 1;
        this.look(s, () => true); return;
      }
      // whoever gets bumped looks up. His neighbour does not, and round the flag nobody does: they think they are safe there
      const h = s.h, us = s.units.filter(u => !u.side && !u.dead);
      this.look(s, e => e.post !== s.f.f1.i && ((h.dead <= 0 && hyp(e.x - h.x, e.y - h.y) < 1.1) || us.some(u => hyp(e.x - u.x, e.y - u.y) < .75)));
    },
    rouse(s, u) { this.look(s, e => hyp(e.x - u.x, e.y - u.y) < 1.2); },
    flip(s, q, side) { if (!side) this.look(s, e => s.f.at(e.x, e.y) === q); },
    look(s, who) {
      let n = 0, first = null;
      for (const e of s.units) {
        if (!e.slp || e.dead || !who(e)) continue;
        e.slp = 0; e.stun = s.r.r(.1, .7); e.push = s.r.chance(.5) ? 1 : 0; n++; first ??= e;
      }
      if (n) { s.asleep = s.units.filter(e => e.slp && !e.dead).length; s.ev.push({ e: 'rouse', n, x: first.x, y: first.y }); }
    },
  },
  // Every square pays when you take it, and they want it back just as badly
  sale: {
    answer: 1.1,
    setup(s) { for (const q of s.f.theirs) q.pay = 5; },
    flip(s, q, side) {
      if (side || !q.pay) return; s.st.earned += q.pay; s.ev.push({ e: 'paid', n: q.pay, x: q.x * CELL, y: q.y * CELL }); q.pay = 1;
    },
  },
  // Nobody is in charge for the first while. Then somebody is
  afk: {
    setup(s) {
      const B = s.bossU;
      if (B) { s.drop(B); s.units = s.units.filter(u => u !== B); }
      s.gone = 35;
      const f = s.flags[1];
      const p = { id: s.nid++, k: 'chair', x: f.x + 1, y: f.y - .6, r: .5 };
      s.f.keep(p);
      s.props.push(p);
      s.chair = p.id;
    },
    step(s, dt) {
      if (!(s.gone > 0)) return; s.gone -= dt; if (s.gone > 0) return;
      const f = s.flags[1], B = s.boss(f.x, f.y - 1);
      B.fury = 1.35;
      B.loose = 1;
      B.hp *= 1.15;
      B.max *= 1.15;
      s.slT = 2;
      for (let i = 0; i < 4; i++) { const u = s.enemy('brute', 2, f.x + s.r.r(-1.2, 1.2), f.y + s.r.r(-1.2, 1.2)); u.push = 1; }
      const p = s.props.find(p => p.id === s.chair);
      if (p) p.dead = 1;
      s.ev.push({ e: 'isback', x: f.x, y: f.y });
    },
  },
  // One enormous member. The land is what makes him enormous: every square you take makes him smaller
  one: {
    keeper: 1,
    answer: 0, nowaves: 1,
    setup(s) {
      const B = s.bossU;
      B.hp = B.max = HARD.push(s.d) * 20 * s.foe * s.big;
      B.push = 1;
      B.lone = 1;
      B.slam = 0;
      s.flopT = 5;
      for (const q of s.f.theirs) if (q.b?.t === 'tent') q.b.t = 'forge';
      s.f.theirs.forEach(q => { q.at = 3; });
      this.size(s);
    },
    size(s) {
      const B = s.bossU;
      if (!B) return;
      const k = 1 - s.taken / s.goal;
      B.r = .8 + 1.15 * k;
      B.dmg = HARD.dmg(s.d) * (1.65 + 1 * k) * s.foe * s.few * (s.temper || 1);
      B.sp = 3.4 - 1.1 * k;
      B.soft = (B.down ? 1 : .5) / (1 + 2.6 * k); // on his feet he hardly feels it: topple him first
    },
    flip(s, q, side) { this.size(s); const B = s.bossU; if (B) s.ev.push({ e: 'resize', x: B.x, y: B.y, up: side }); },
    // enough people hitting him in one Charge and over he goes. The smaller he is, the fewer it takes
    tip(s, B, u, L) {
      L.tip = (L.tip || 0) + (u.id < 0 ? 1.5 : 2 ** (Math.min(u.lv, 5) - 1)) * L.g; if (B.air || B.down || s.t < (B.up || 0)) return;
      if (L.tip < s.n0 * (.14 + .16 * (B.r - .8))) return;
      this.fall(s, B);
    },
    fall(s, B) {
      B.stun = 2.6;
      B.open = 2.2;
      B.up = s.t + 9;
      B.down = 1;
      s.temper = Math.max(1, (s.t / 80) ** 2); // the longer it lasts, the less it calms him
      this.size(s);
      s.slT = Math.max(s.slT, 4);
      s.ev.push({ e: 'timber', x: B.x, y: B.y });
    },
    // his one move: up in the air, down on the thickest crowd. Then he has to get up again
    step(s, dt) {
      const B = s.bossU; if (!B) return;
      if (B.down && B.stun <= 0) { B.down = 0; B.open = 0; this.size(s); }
      // leave him on his feet for too long and he loses his temper: harder and harder, until somebody topples him
      const angry = !B.down && s.t > (B.up || 9) + 7;
      if (angry && !s.angry) s.ev.push({ e: 'angry', x: B.x, y: B.y });
      s.angry = angry;
      if (angry) { s.temper = Math.min(6, (s.temper || 1) + dt * .14); this.size(s); }
      if (B.air) {
        const q = B.air, k = Math.min(1, q.t / q.T);
        B.x = B.ax + (q.x - B.ax) * k;
        B.y = B.ay + (q.y - B.ay) * k;
        B.kx = B.ky = 0;
        B.stun = Math.max(B.stun, .1);
        if (q.hit) { B.air = null; B.stun = 1.7; B.open = 1; B.down = 1; this.size(s); } // getting up by himself, he leaves less of an opening than when you topple him
        return;
      }
      if (B.stun > 0) return;
      s.flopT -= dt; if (s.flopT > 0) return;
      let b = null, bn = 0;
      for (const u of s.units) if (!u.side && !u.dead && hyp(u.x - B.x, u.y - B.y) < 8) {
        let n = 0; for (const e of s.units) if (!e.side && hyp(e.x - u.x, e.y - u.y) < 2.4) n++; if (n > bn) { bn = n; b = u; }
      }
      if (!b && s.h.dead <= 0 && hyp(s.h.x - B.x, s.h.y - B.y) < 8) b = s.h;
      if (!b) { s.flopT = .5; return; }
      s.flopT = 4.6 + 1.5 * s.taken / s.goal;
      s.slam(b.x, b.y, 1.5 + B.r * .8, 1.45, .55, 'flop');
      B.air = s.slams[s.slams.length - 1];
      B.ax = B.x;
      B.ay = B.y;
    },
    think(s, u) { // he goes after whoever is standing on his land, or walks to what he has lost
      if (!u.boss || s.alone) return false;
      if (s.angry) { u.tk = 3; u.tid = 0; return true; } // that is what his temper is for: your flag
      const F = s.f;
      let b = null, bs = 1e9;
      for (const e of s.units) if (!e.side && !e.dead) {
        const q = F.at(e.x, e.y), d = hyp(e.x - u.x, e.y - u.y) + (q?.home === 1 ? 0 : 3); if (d < bs && d < 9) { bs = d; b = e; }
      }
      if (s.h.dead <= 0 && hyp(s.h.x - u.x, s.h.y - u.y) * 1.2 < bs) { u.tk = 2; return true; }
      let c = null, cs = 1e9;
      for (const q of F.theirs) if (!q.side) { const d = hyp(q.x * CELL - u.x, q.y * CELL - u.y); if (d < cs) { cs = d; c = q; } }
      if (b && (bs < 4 || !c)) { u.tk = 1; u.tid = b.id; return true; } if (c) { u.tk = 4; u.tid = c.i; return true; } return false;
    },
  },
  // Squares take longer, and then the matter is closed
  review: { flipT: 1.5, flip(s, q) { q.done = 1; s.ev.push({ e: 'stamp', x: q.x * CELL, y: q.y * CELL }); } },
  // Every half minute whoever holds more land gets help
  terms: {
    setup(s) { s.termT = 45; }, nowaves: 1, // at the start it is all theirs, so the first count waits a little
    tally(s) { let b = 0; for (const q of s.f.theirs) if (q.side) b++; return [s.f.theirs.length - b, b]; }, // counted on their island only, or yours would settle it
    step(s, dt) {
      s.termT -= dt; if (s.termT > 0) return; s.termT = 30; const [a, b] = this.tally(s), w = a - b, n = 3 + Math.floor(s.d / 3);
      if (w > 0) {
        const [x, y] = middle(s.f.f0);
        for (let i = 0; i < n; i++) s.crew(x + s.r.r(-1.3, 1.3), y + s.r.r(-1.3, 1.3), 2);
        s.ev.push({ e: 'terms', side: 0, n, x, y });
      }
      else if (w < 0) {
        const [x, y] = middle(s.f.f1);
        const m = Math.max(2, Math.min(Math.round((n + 1) * s.few), s.room() + 4)); // more than the job needs would be a flood
        for (let i = 0; i < m; i++) {
          const u = s.enemy(i % 3 ? 'grunt' : 'brute', i % 3 ? 1 : 2, x + s.r.r(-1.3, 1.3), y + s.r.r(-1.3, 1.3)); u.push = 1;
        }
        s.ev.push({ e: 'terms', side: 1, n: m, x, y });
      } else s.ev.push({ e: 'terms', side: 2 });
    },
  },
  // Chests. Yours if you stand on them, theirs if a raider gets one home
  loot: {
    setup(s) { s.lootT = 4; s.lootN = 0; },
    step(s, dt) {
      const C = s.props.filter(p => p.k === 'chest'); s.lootT -= dt;
      if (s.lootT <= 0 && C.length < 2 && s.lootN < 7) {
        s.lootT = 11;
        const A = s.f.wrecks.length ? [...s.f.wrecks, ...s.f.theirs.filter(q => q !== s.f.f1)] : s.f.theirs, q = s.r.pick(A), p = { id: s.nid++, k: 'chest', x: q.x * CELL + s.r.r(-1, 1), y: q.y * CELL + s.r.r(-1, 1), r: .5, open: 0, by: 0, fl: 0 };
        s.lootN++;
        s.props.push(p);
        s.ev.push({ e: 'chest', x: p.x, y: p.y });
        if (!s.units.some(u => u.kind === 'raider' && !u.dead)) { const [x, y] = middle(s.f.f1); s.enemy('raider', 1, x, y).push = 1; }
      }
      for (const p of C) {
        const by = p.by && s.by.get(p.by);
        if (by) {
          p.x = by.x;
          p.y = by.y;
          if (hyp(p.x - s.flags[1].x, p.y - s.flags[1].y) < 1.8) {
            p.dead = 1; const n = Math.max(1, Math.min(4, s.room() + 1));
            for (let i = 0; i < n; i++) s.enemy(i ? 'grunt' : 'brute', i ? 1 : 2, p.x + s.r.r(-1, 1), p.y + s.r.r(-1, 1)).push = 1; s.ev.push({ e: 'looted', x: p.x, y: p.y });
          }
          continue;
        }
        p.by = 0;
        const h = s.h, near = (h.dead <= 0 && hyp(h.x - p.x, h.y - p.y) < 1.4) || s.units.some(u => !u.side && !u.dead && u.ch <= 0 && hyp(u.x - p.x, u.y - p.y) < 1);
        if (near) { p.open += dt; if (p.open > .5) this.open(s, p); continue; }
        const r = s.units.find(u => u.kind === 'raider' && !u.dead && !u.stun && hyp(u.x - p.x, u.y - p.y) < 1);
        if (r) { p.by = r.id; s.ev.push({ e: 'grab', x: p.x, y: p.y }); }
      }
    },
    open(s, p) {
      p.dead = 1; const k = s.r.n(), h = s.h; let what;
      if (k < .4) { what = 'crew'; for (let i = 0; i < 3; i++) s.crew(p.x + s.r.r(-1, 1), p.y + s.r.r(-1, 1), 2); } else if (k < .7) { what = 'coins'; s.st.earned += 5; } else {
        what = 'heal'; for (const u of s.units) if (!u.side) u.hp = Math.min(u.max, u.hp + u.max * .5); h.hp = h.max;
      }
      s.ev.push({ e: 'opened', what, x: p.x, y: p.y });
    },
    think(s, u) {
      if (u.kind !== 'raider') return false;
      const mine = s.props.find(p => p.k === 'chest' && p.by === u.id);
      if (mine) { u.tk = 4; u.tid = s.f.f1.i; return true; }
      let b = null, bd = 1e9;
      for (const p of s.props) if (p.k === 'chest' && !p.by && !p.dead) { const d = hyp(p.x - u.x, p.y - u.y); if (d < bd) { bd = d; b = p; } }
      if (!b) return false;
      u.tk = 5;
      u.tid = b.id;
      return true;
    },
    bot(s, skill, go) {
      const h = s.h, p = s.props.filter(p => p.k === 'chest' && !p.dead).sort((a, b) => hyp(a.x - h.x, a.y - h.y) - hyp(b.x - h.x, b.y - h.y))[0];
      if (!p || hyp(p.x - h.x, p.y - h.y) > (skill > 1 ? 13 : 7)) return false;
      go(p.x, p.y);
      return true;
    },
  },
  // A few of them, all big
  elite: { answer: .42, wave: .4, lv: (s, kind) => kind === 'brute' ? (s.r.chance(.35) ? 4 : 3) : 2 + (s.r.chance(.3) ? 1 : 0) },
};
