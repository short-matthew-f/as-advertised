// The five captains. Each has one power that everything else hangs on, and a new trick at two thirds and one third.
// Their own state lives in s.cs, outside the Clockmaker's snapshots.
import { CELL } from './rival_field.js';
const hyp = Math.hypot, people = u => 2 ** (Math.min(u.lv, 5) - 1);
// the thickest bunch of your people within reach of him (or you)
function thick(s, B, R = 12) {
  let b = null, bn = 0;
  for (const u of s.units) if (!u.side && !u.dead && hyp(u.x - B.x, u.y - B.y) < R) {
    let n = 0; for (const e of s.units) if (!e.side && hyp(e.x - u.x, e.y - u.y) < 2.6) n += people(e); if (n > bn) { bn = n; b = u; }
  }
  return b || (s.h.dead <= 0 ? s.h : null);
}

export const CAPT = [
  { // Admiral Snooze: asleep until there is noise, then furious. Nods off again after every stage.
    setup(s) { s.cs = { noise: 0, nap: 1e9 }; const B = s.bossU; B.slp = 1; },
    noise(s, k) { const B = s.bossU; if (B?.slp) s.cs.noise += k; },
    struck(s, u, d, charge) { if (u.boss && u.slp) s.cs.noise += charge ? .16 : .022; },
    popped(s, u) { if (u.side) this.noise(s, .035); },
    step(s, dt) {
      const c = s.cs, B = s.bossU; if (!B) return;
      if (B.slp) { c.noise = Math.max(0, c.noise - dt * .015); c.nap -= dt; B.open = 1.5; if (c.noise >= 1 || c.nap <= 0) { B.slp = 0; B.open = 0; B.fury = 1.6; B.loose = 1; c.mad = 8; s.slT = 1.2; s.ev.push({ e: 'snooze', on: 0, x: B.x, y: B.y }); } } else if (c.mad > 0) {
        c.mad -= dt; if (c.mad <= 0) { B.fury = 1; B.loose = 0; B.tired = 1; s.ev.push({ e: 'yawn', x: B.x, y: B.y }); }
      }
      else if (B.tired && !B.stun && hyp(B.x - s.flags[1].x, B.y - s.flags[1].y) < 2.4) {
        c.tuck = (c.tuck || 0) + dt; if (c.tuck > 1.5) { c.tuck = 0; this.bed(s, B, .25); }
      }
    },
    bed(s, B, noise) {
      s.cs.noise = noise;
      s.cs.nap = noise ? 1e9 : 8;
      s.cs.mad = 0;
      B.slp = 1;
      B.stun = 0;
      B.tired = 0;
      B.loose = 0;
      B.fury = 1;
      s.ev.push({ e: 'snooze', on: 1, x: B.x, y: B.y });
    },
    stage(s, B) { this.bed(s, B, 0); },
  },
  { // The Coupon Queen: her people leave coupons; she cashes them in, two for one, unless she is hit first.
    setup(s) { s.cs = { next: 11, cast: 0 }; },
    popped(s, u) {
      if (!u.side || u.boss || u.used || s.props.filter(p => p.k === 'ticket').length > 11) return;
      const p = { id: s.nid++, k: 'ticket', x: u.x, y: u.y, r: .4, fl: 0 };
      s.f.keep(p);
      s.props.push(p);
    },
    T(s) { return 3.6 - (s.stage || 1) * .3; },
    step(s, dt) {
      const c = s.cs, B = s.bossU, h = s.h, T = s.props.filter(p => p.k === 'ticket' && !p.dead); if (!B) { for (const p of T) p.dead = 1; return; }
      if (h.dead <= 0) for (const p of T) if (hyp(p.x - h.x, p.y - h.y) < 1.25) {
        p.dead = 1; s.st.torn = (s.st.torn || 0) + 1; s.ev.push({ e: 'tear', x: p.x, y: p.y });
      }
      if (B.stun > 0) { if (c.cast) this.fail(s, B); return; }
      if (c.cast > 0) {
        c.cast -= dt;
        B.cast = c.cast / this.T(s);
        if (c.cast <= 0) {
          B.cast = 0;
          let n = 0; const most = Math.min(10 + s.d, Math.max(4, s.room() + 8));
          for (const p of T) {
            p.dead = 1;
            for (let i = 0; i < 2 && n < most; i++) {
              const k = s.stage > 1 && i === 0 ? 'shield' : 'grunt', u = s.enemy(k, 1, p.x + (i ? .4 : -.4), p.y); u.used = 1; u.push = 1; n++;
            }
          }
          c.next = 12;
          s.ev.push({ e: 'cashed', n, x: B.x, y: B.y });
        }
        return;
      }
      c.next -= dt;
      if (c.next <= 0) {
        if (T.length < 3) { c.next = 2; return; } c.cast = this.T(s); c.hurt = 0; s.ev.push({ e: 'casting', x: B.x, y: B.y, n: T.length });
      }
    },
    fail(s, B) {
      const c = s.cs;
      c.cast = 0;
      B.cast = 0;
      c.next = 13;
      let n = 0;
      for (const p of s.props) if (p.k === 'ticket') { p.dead = 1; n++; }
      B.stun = Math.max(B.stun, 1.8);
      s.ev.push({ e: 'spoiled', n, x: B.x, y: B.y });
    },
    struck(s, u, d, charge) {
      const c = s.cs;
      if (!u.boss || u.id !== s.bossId || !(c.cast > 0)) return;
      c.hurt += d * (charge ? 3 : 1);
      if (c.hurt > u.max * .05) this.fail(s, u);
    },
    stage(s, B, n) {
      s.cs.next = 6;
      s.cs.cast = 0;
      B.cast = 0;
      if (n < 3) return;
      const u = s.enemy('boss', 3, B.x + 2, B.y);
      u.boss = 1;
      u.fake = 1;
      u.r = B.r;
      u.hp = u.max = B.max * .16;
      u.dmg = B.dmg * .5;
      u.post = B.post;
      u.stun = 1;
      s.ev.push({ e: 'double', x: u.x, y: u.y });
    },
    bot(s, skill, go) { // hit her when she casts, pick up coupons when it is safe
      const B = s.bossU, h = s.h;
      if (!B) return false;
      if (s.cs.cast > 0) {
        const d = hyp(B.x - h.x, B.y - h.y);
        if (d < 7 && !h.held && s.bs.wait < 1.4) { h.held = true; s.bs.hold = 0; }
        if (h.held && d < s.chargeLen && s.rally >= 1) {
          h.mx = (B.x - h.x) / d; h.my = (B.y - h.y) / d; h.held = false; s.bs.wait = 1.6; return true;
        }
        go(B.x, B.y);
        return true;
      }
      if (skill < 2 || h.held) return false;
      const p = s.props.filter(p => p.k === 'ticket' && hyp(p.x - h.x, p.y - h.y) < 4.5)[0];
      if (!p) return false;
      go(p.x, p.y);
      return true;
    },
  },
  { // The Clockmaker: marks the time, and a little later winds everything back to it. Once in each stage.
    setup(s) { s.cs = { phase: 0, t: 5, used: 0 }; },
    step(s, dt) {
      const c = s.cs, B = s.bossU; if (!B || c.used >= (s.stage || 1)) return;
      c.t -= dt;
      if (c.phase === 0 && c.t <= 0) { c.phase = 1; c.t = 8; c.snap = this.snap(s); s.ev.push({ e: 'mark', x: B.x, y: B.y }); }
      else if (c.phase === 1 && c.t <= 0) { c.phase = 2; c.t = 3.2; c.hurt = 0; s.ev.push({ e: 'winding', x: B.x, y: B.y }); }
      else if (c.phase === 2) { B.cast = c.t / 3.2; B.open = 1.5; if (c.t <= 0) this.rewind(s); }
    },
    stop(s) { const c = s.cs, B = s.bossU; c.phase = 0; c.snap = null; c.used = s.stage || 1; c.t = 6; if (B) { B.cast = 0; B.open = 0; } },
    struck(s, u, d, charge) {
      const c = s.cs;
      if (!u.boss || c.phase !== 2) return;
      c.hurt += d * (charge ? 2.2 : 1);
      if (c.hurt > u.max * .075) { this.stop(s); u.stun = 2; s.ev.push({ e: 'jammed', x: u.x, y: u.y }); }
    },
    stage(s) { const n = s.stage; this.stop(s); s.cs.used = n - 1; s.cs.t = 3.5; },
    // a snapshot is a flat copy: people, squares, flags. Cheap, and there is never more than one
    snap(s) {
      return { t: s.t, units: s.units.filter(u => !u.dead).map(u => ({ ...u })), sq: s.f.sq.map(q => [q.side, q.cap, q.paid || 0, q.done]), flags: s.flags.map(f => f.hp), lost: s.st.lost, opened: s.opened };
    },
    rewind(s) {
      const c = s.cs, S = c.snap, now = new Map(s.units.map(u => [u.id, u])), was = new Set(S.units.map(u => u.id)); const changed = [];
      const back = S.units.map(u => { const o = now.get(u.id); return { ...u, tx: u.x, ty: u.y, fx: o ? o.x : u.x, fy: o ? o.y : u.y, born: o ? 0 : 1, kx: 0, ky: 0, ch: 0, stun: 0 }; });
      s.gone1 = s.units.filter(u => !was.has(u.id)).length;
      s.units = back;
      s.by = new Map(back.map(u => [u.id, u]));
      s.f.sq.forEach((q, i) => { const [side, cap, paid, done] = S.sq[i]; if (q.side !== side) changed.push(q.i); q.side = side; q.cap = cap; q.paid = paid; q.done = done; });
      s.flags.forEach((f, i) => { f.hp = S.flags[i]; });
      s.balls = [];
      s.arrows = [];
      s.slams = [];
      s.due = [];
      s.last = null;
      s.h.ch = 0;
      s.count();
      s.locked = !(s.taken >= s.need && s.bossDown);
      s.st.lost = S.lost; // whoever comes back was not lost
      s.rally = 0;
      s.was = false;
      const B = s.bossU;
      this.stop(s);
      s.rew = { t: 0, T: 1.1 };
      s.ev.push({ e: 'rewind', sq: changed, x: B?.x, y: B?.y, sec: Math.round(s.t - S.t) });
    },
    rewinding(s, dt) {
      const R = s.rew;
      R.t += dt;
      const k = Math.min(1, R.t / R.T), e = k * k * (3 - 2 * k);
      for (const u of s.units) {
        u.x = u.fx + (u.tx - u.fx) * e; u.y = u.fy + (u.ty - u.fy) * e; u.mv = 1; u.ph -= dt * 12; u.born = Math.max(0, u.born - dt * 2);
      }
      if (k >= 1) { s.rew = null; for (const u of s.units) { u.x = u.tx; u.y = u.ty; u.mv = 0; } }
    },
    bot(s, skill, go) { // while he winds, get to him and hit him
      const B = s.bossU, h = s.h, c = s.cs;
      if (!B || c.phase !== 2) return false;
      const d = hyp(B.x - h.x, B.y - h.y) || 1;
      if (d < 8 && !h.held && s.bs.wait < 1.5) { h.held = true; s.bs.hold = 0; }
      if (h.held && d < s.chargeLen + 1 && s.rally >= 1) {
        h.mx = (B.x - h.x) / d; h.my = (B.y - h.y) / d; h.held = false; s.bs.wait = 1.4; return true;
      }
      go(B.x, B.y);
      return true;
    },
  },
  { // The Lawyer: circles nobody may leave until the paper in the middle is torn down.
    setup(s) { s.cs = { next: 7, zones: [] }; },
    step(s, dt) {
      const c = s.cs, B = s.bossU;
      for (const z of c.zones) {
        z.t += dt;
        if (z.shrink && z.t > 1.5) z.r = Math.max(2.4, z.r - dt * .22);
        if (z.t < .9) continue;
        if (!z.on) { z.on = 1; s.ev.push({ e: 'bound', x: z.x, y: z.y, r: z.r }); }
        for (const u of s.units) if (!u.dead) this.tie(u, z);
        if (s.h.dead <= 0) this.tie(s.h, z);
      }
      // a contract with nobody of yours in it is waste paper, or his own people would be stuck there for good
      for (const z of c.zones) {
        const near = q => hyp(q.x - z.x, q.y - z.y) < z.r + 1;
        z.idle = s.units.some(u => !u.side && near(u)) || s.h.dead <= 0 && near(s.h) ? 0 : (z.idle || 0) + dt;
        if (z.idle > 3) for (const p of s.props) if (p.id === z.pid) p.dead = 1;
      }
      c.zones = c.zones.filter(z => s.props.some(p => p.id === z.pid && !p.dead));
      if (!B) { for (const p of s.props) if (p.k === 'paper') p.dead = 1; c.zones = []; return; }
      if (B.stun > 0 || c.zones.length) return; c.next -= dt; if (c.next > 0) return; c.next = 9;
      const a = thick(s, B, 16);
      if (a) this.draw(s, a.x, a.y);
      if ((s.stage || 1) > 1) {
        const h = s.h, o = hyp(h.x - a?.x, h.y - a?.y) > 6 ? h : { x: B.x, y: B.y }; if (hyp(o.x - a?.x, o.y - a?.y) > 5) this.draw(s, o.x, o.y);
      }
    },
    draw(s, x, y) {
      const p = { id: s.nid++, k: 'paper', foe: 1, x, y: y + .6, r: .55, fl: 0 };
      p.hp = p.max = (95 + s.d * 85) * s.big;
      s.f.keep(p);
      s.props.push(p);
      s.cs.zones.push({ x, y, r: 4.4, t: 0, pid: p.id, shrink: (s.stage || 1) > 2, on: 0 });
      s.slT = Math.min(s.slT, 1.6);
      s.ev.push({ e: 'contract', x, y });
    },
    // whoever is inside when the ink dries stays inside; those outside may walk in, but not back out
    tie(u, z) {
      const dx = u.x - z.x, dy = u.y - z.y, d = hyp(dx, dy), id = z.pid;
      if (d < z.r - .1) { u.zn = id; return; }
      if (u.zn !== id) return;
      u.x = z.x + dx / d * (z.r - .12);
      u.y = z.y + dy / d * (z.r - .12);
    },
    stage(s) { s.cs.next = 4; for (const p of s.props) if (p.k === 'paper') p.dead = 1; s.cs.zones = []; },
    bot(s, skill, go) {
      const h = s.h, z = s.cs.zones.find(z => z.on && hyp(h.x - z.x, h.y - z.y) < z.r + .5);
      if (!z || h.held) return false;
      const p = s.props.find(p => p.id === z.pid);
      if (!p) return false;
      const d = hyp(p.x - h.x, p.y - h.y);
      if (d > 3) go(p.x, p.y, .8);
      return d > 3;
    },
  },
  { // The Reviewer: one star is a bomb, five stars is his guard, and while they stand nothing touches him.
    setup(s) { s.cs = { next: 6, guard: 15, left: 0 }; const B = s.bossU; if (B) B.hp = B.max *= 1.3; }, // the last of them takes a little longer
    step(s, dt) {
      const c = s.cs, B = s.bossU;
      if (!B) return;
      const st = s.stage || 1, G = s.units.filter(u => u.guardOf && !u.dead).length;
      if (B.guard && !G) { B.guard = 0; B.stun = Math.max(B.stun, 1.6); s.ev.push({ e: 'bare', x: B.x, y: B.y }); }
      if (B.stun > 0) return;
      c.next -= dt; c.guard -= dt;
      if (c.guard <= 0 && !G && !s.firm()) { // while he stands firm he needs no guard
        c.guard = 27 - st * 2; this.five(s, B);
      }
      if (c.next <= 0) { c.next = 7.5 - st; c.left = st; c.gap = 0; if (st > 2 && (c.pans = (c.pans || 0) + 1) % 3 === 1 && c.pans < 6) this.pan(s); }
      if (c.left > 0) {
        c.gap -= dt;
        if (c.gap <= 0) {
          c.gap = .65;
          c.left--;
          const a = c.left % 2 && s.h.dead <= 0 ? s.h : thick(s, B, 14);
          if (a) s.slam(a.x + (a.mx || 0) * 1.6, a.y + (a.my || 0) * 1.6, 2.6, 1.6, .27, 'star');
        }
      }
    },
    five(s, B) {
      const n = Math.max(2, Math.round(4 * s.few));
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283, u = s.enemy('brute', 2, B.x + Math.cos(a) * 1.8, B.y + Math.sin(a) * 1.8); u.guardOf = 1; u.post = B.post;
      }
      B.guard = 1;
      s.ev.push({ e: 'five', x: B.x, y: B.y });
    },
    // stage three: one star for a square of yours, and it is his again
    pan(s) {
      const A = s.f.theirs.filter(q => !q.side && !q.done && s.units.filter(u => !u.side && s.f.at(u.x, u.y) === q).length < 3);
      if (!A.length || s.taken < 2) return;
      const q = s.r.pick(A);
      s.flip(q, 1);
      s.ev.push({ e: 'panned', x: q.x * CELL, y: q.y * CELL });
    },
    stage(s, B) { s.cs.guard = 2.5; s.cs.next = 5; B.guard = 0; for (const u of s.units) u.guardOf = 0; },
  },
];
