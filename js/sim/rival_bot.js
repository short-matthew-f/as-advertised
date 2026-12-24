// Plays an island battle. skill 0 drifts about, .5 is new to it (.25: and nobody tells him), 1 is competent, 2 is sharp.
import { CELL } from './rival_field.js';
import { noviceBot } from './rival_novice.js';
const hyp = Math.hypot;
// which cards each kind of player likes; anything else is taken in the order it was dealt
const LIKE = ['shields', 'soap', 'banner', 'boats', 'drum', 'ambush', 'lunch', 'bombard', 'decoy', 'crowbar'];

export function rivalBot(s, skill = 1) {
  if (skill > 0 && skill < 1) return noviceBot(s, skill < .5);
  const h = s.h, B = s.bs ||= { t: 0, wait: 1.2, a: 0, hold: 0 };
  if (s.offer) {
    const o = s.offer.options; let i = 0;
    if (s.pickId) i = Math.max(0, o.findIndex(q => q.id === s.pickId)); // benches force a card
    else if (skill === 0) i = s.r.i(0, o.length - 1);
    else i = o.map((q, k) => [LIKE.indexOf(q.id), k]).sort((a, b) => a[0] - b[0])[skill === 1 ? s.r.i(0, 1) : 0][1];
    s.take(i); return;
  }
  const dt = Math.max(0, s.t - B.t); B.t = s.t;
  if (h.dead > 0) { h.held = false; h.mx = h.my = 0; B.hold = 0; return; }
  if (skill === 0) { // a thumb resting on the glass
    h.held = false;
    B.a -= dt;
    if (B.a <= 0) { B.a = 1.6; const a = s.r.r(0, 6.283); B.x = Math.cos(a) * .7; B.y = Math.sin(a) * .7 + .15; }
    h.mx = B.x;
    h.my = B.y;
    return;
  }
  const go = (x, y, k = 1) => {
    const F = s.f;
    let gx = x, gy = y;
    if (!F.clear(h.x, h.y, x, y)) {
      const a = F.at(h.x, h.y), b = F.at(x, y), n = a && b && a !== b ? F.next(a, b) : null; if (n) { gx = n.x * CELL; gy = n.y * CELL; }
    }
    const l = hyp(gx - h.x, gy - h.y) || 1;
    h.mx = (gx - h.x) / l * k;
    h.my = (gy - h.y) / l * k;
  };
  h.mx = h.my = 0;
  const foes = s.units.filter(u => u.side && !u.dead), crew = s.units.filter(u => !u.side && !u.dead);
  // 1. get out of red rings (and take the crew along)
  const danger = s.slams.find(q => !q.hit && hyp(q.x - h.x, q.y - h.y) < q.r + .8 && q.T - q.t < (skill > 1 ? 1.4 : .8));
  if (danger) {
    const l = hyp(h.x - danger.x, h.y - danger.y) || 1;
    let ax = (h.x - danger.x) / l || .7, ay = (h.y - danger.y) / l || .7;
    if (!s.f.at(h.x + ax * 2.6, h.y + ay * 2.6)) { ax = -ay; ay = ax; }
    h.mx = ax;
    h.my = ay;
    // holding pulls the crew off the red ground too
    if (skill > 1 && s.d < 9 && !h.held && crew.filter(u => hyp(u.x - danger.x, u.y - danger.y) < danger.r).length > crew.length * .4) { h.held = true; B.hold = 0; }
    return;
  }
  // the rules of the place may have something better to do
  // a sharp player answers every trick, a competent one misses some of them
  const trick = s.cs?.cast > 0 || s.cs?.phase === 2;
  if (trick && !B.trick) B.miss = skill < 2 && s.r.n() < .4;
  B.trick = trick;
  const extra = trick && B.miss ? 0 : s.rule.bot?.(s, skill, go) || s.cap?.bot?.(s, skill, go);
  // 2. holding: wait for a full gather, then point at the thickest crowd and let go
  if (h.held) {
    B.hold += dt; const L = s.chargeLen + 1; let best = null, bv = 0; const N = skill > 1 ? 16 : 8;
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.283 + .1, c = Math.cos(a), d = Math.sin(a); let v = 0;
      for (const u of foes) {
        const x = u.x - h.x, y = u.y - h.y, f = x * c + y * d, w = Math.abs(x * -d + y * c);
        if (f < -.5 || f > L || w > 1.7) continue;
        v += u.boss ? (skill > 1 && (u.open || u.cast) ? 9 : s.firm() ? .5 : 3) : u.slp ? .8 : 1 + (u.sh ? .7 : 0) + (u.fuse ? 1 : 0);
        if (skill > 1 && !u.boss && !s.f.at(u.x + c * 4.5, u.y + d * 4.5)) v += .6;
      }
      for (const p of s.props) if (p.foe) {
        const x = p.x - h.x, y = p.y - h.y, f = x * c + y * d, w = Math.abs(x * -d + y * c); if (f > 0 && f < L && w < 1.6) v += 3;
      }
      if (!s.f.at(h.x + c * 2, h.y + d * 2)) v *= .4;
      if (v > bv) { bv = v; best = [c, d]; }
    }
    const pairs = s.full < (skill > 1 ? .5 : .28); // stay a moment longer: that is when people pair up
    if (s.rally >= 1 && !pairs && (bv >= (skill > 1 ? 2.5 : 1.5) || B.hold > 3.2)) {
      if (best) { h.mx = best[0]; h.my = best[1]; } h.held = false; B.hold = 0; B.wait = skill > 1 ? 1.6 : 3.4; if (!best) B.wait = .6; return;
    }
    if (best && bv >= 1.5) { h.mx = best[0] * .25; h.my = best[1] * .25; return; }
    if (B.hold > 3.4) { h.held = false; B.hold = 0; B.wait = 1; return; }
  } else B.wait -= dt;
  const near = foes.filter(u => hyp(u.x - h.x, u.y - h.y) < 8.5 && !(u.id === s.bossId && s.firm())), mates = crew.filter(u => hyp(u.x - h.x, u.y - h.y) < 8).length;
  if (!h.held && B.wait <= 0 && mates > 2 && (near.length >= (skill > 1 ? 2 : 1) || near.some(u => u.boss && !s.firm())) && s.t > .8) { h.held = true; B.hold = 0; }
  // hardly anybody left: go home and call, a few more will come
  if (s.left() < Math.max(2, s.n0 * .15) && s.callable()) { const f = s.flags[0]; if (hyp(f.x - h.x, f.y - h.y) > 3) go(f.x, f.y); h.held = true; return; }
  if (extra) return;
  // 3. somebody is at your own flag
  const f0 = s.flags[0], thief = foes.find(u => hyp(u.x - f0.x, u.y - f0.y) < 4);
  if (thief && f0.hp < f0.max * (skill > 1 ? .75 : .5)) { go(thief.x, thief.y); return; }
  // 4. otherwise walk to the next job: their flag, or the nearest square that is still theirs
  let gx, gy; const f1 = s.flags[1], boss = s.bossU;
  if (!s.locked) { gx = f1.x; gy = f1.y; } else if (s.keeper && s.taken >= s.need && boss) { gx = boss.x; gy = boss.y; } else {
    let b = null, bs = 1e9;
    for (const q of s.squares) if (q.side) {
      const v = hyp(q.x * CELL - h.x, q.y * CELL - h.y) + (q.p1 || 0) * .3 - (skill > 1 && q.b ? 3 : 0) + (q === s.f.f1 ? 4 : 0) - (q.cap > 0 ? 3 : 0);
      if (v < bs) { bs = v; b = q; }
    }
    if (b) { gx = b.x * CELL; gy = b.y * CELL; } else { gx = f1.x; gy = f1.y; }
  }
  const d = hyp(gx - h.x, gy - h.y), awake = near.filter(u => !u.slp), close = awake.reduce((m, u) => Math.min(m, hyp(u.x - h.x, u.y - h.y)), 9);
  if (h.held) { if (d > 2) go(gx, gy, .6); return; }
  if (close < 2 && skill > 0) {
    const u = awake.reduce((a, b) => hyp(a.x - h.x, a.y - h.y) < hyp(b.x - h.x, b.y - h.y) ? a : b), l = hyp(h.x - u.x, h.y - u.y) || 1;
    h.mx = (h.x - u.x) / l;
    h.my = (h.y - u.y) / l;
    return;
  }
  if (d > (s.locked ? 1.4 : 3.2) && (mates > 1 || crew.length < 3)) go(gx, gy);
  else if (mates < 2 && crew.length) { const c = crew[0]; go(c.x, c.y); }
}
