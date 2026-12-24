// Plays the Dark House. skill 0 wanders and hopes, 1 is competent, 2 is sharp.
// It does not know what is in a drawer until it has opened it, unless the house has told it.
import { angDiff } from '../core/rng.js';
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function houseBot(s, skill = 1) {
  const h = s.h, B = s._b ||= { n: 0, goal: null, mv: null, shy: 0 };
  if (s.offer) { const want = s.o.tool, i = s.offer.options.findIndex(q => q.id === want); s.take(i >= 0 ? i : (s.o.seed || 0) % s.offer.options.length); return; }
  h.held = false; h.mx = h.my = 0;
  if (B.n++ % 2 && B.mv) { [h.mx, h.my, h.held] = B.mv; return; } // thinks every other frame
  const out = () => { B.mv = [h.mx, h.my, h.held]; };
  const N = s.near();
  // Head for a spot. Returns false when already there.
  const go = (D, sp = 1) => { const n = s.next(h.x | 0, h.y | 0, D); if (!n) return false; const tx = n.x + .5, ty = n.y + .5, l = Math.hypot(tx - h.x, ty - h.y) || 1; h.mx = (tx - h.x) / l * sp; h.my = (ty - h.y) / l * sp; return true; };
  const face = q => { const a = Math.atan2(q.y - h.y, q.x - h.x), off = Math.abs(angDiff(h.a, a)); if (off > .25) { h.mx = Math.cos(a) * .12; h.my = Math.sin(a) * .12; } return off < .5; };
  const tool = s.tools[0]?.id, use = () => { h.tool = true; };
  const L = s.lord, up = s.husks.filter(k => k.st !== 'sleep' && k.st !== 'down' && s.see(k.x, k.y, h.x, h.y)).sort((a, b) => far(a, h) - far(b, h));

  // ---------- the run for the fuse box ----------
  if (s.phase === 'run') {
    const close = up.filter(k => !k.frozen && far(k, h) < (skill > 1 ? 2.8 : 2.2)), lordNear = L && L.stun <= 0 && far(L, h) < 4 && s.see(L.x, L.y, h.x, h.y);
    if (skill && N?.k === 'shut' && s.at(s.toHero2 || s.toBox, L.x, L.y) < 26 && s.at(s.toBox, h.x, h.y) >= 0) { // only once the doorway is behind us, or as good as
      const D = N.D, sure = skill > 1 || (D.n * 7 + (s.o.seed || 0)) % 10 < 7, past = Math.min(...[...s.husks, L].filter(q => !q.frozen).map(q => far(q, h)));
      if (sure && past > .9 && past < 9) { if (tool === 'wedge') use(); else h.hit = true; return out(); }
    }
    if (skill && tool && (skill > 1 || h.hp < 2)) {
      if (tool === 'camera' && (lordNear || close.length > 1)) { if (face(lordNear ? L : close[0])) use(); return out(); }
      if (tool === 'flare' && N?.k === 'switch' && (lordNear || close.length) && !s.glows.length) use();
      if (tool === 'night' && N?.k === 'switch' && close.length && !s.glows.length) use();
      if (tool === 'radio' && !s.radio && (lordNear || close.length > 1)) use();
    }
    if (skill && !(L && far(L, h) < 5) && close.length === 1 && h.torch && far(close[0], h) > .7 && close[0].k !== 'listener') { face(close[0]); return out(); }
    if (N?.k === 'switch') { h.held = true; return out(); }
    if (!go(s.toBox)) { const l = far(s.box, h) || 1; h.mx = (s.box.x - h.x) / l; h.my = (s.box.y - h.y) / l; }
    return out();
  }
  if (s.phase !== 'search') return out();

  // ---------- trouble ----------
  for (const k of s.husks) if (k.k === 'mimic' && k.st === 'still' && k.fool == null && far(k, h) < 5 && s.see(k.x, k.y, h.x, h.y)) k.fool = (k.x * 13 + k.y * 7 + (s.o.seed || 0)) % 10 < (skill > 1 ? 2 : skill ? 5 : 9); // looks like a drawer to me
  const F = s.followers(), more = skill > 1 && s.chain < s.line && F.length < s.line && h.hp > 1 && s.lodgers.some(l => l.st === 'hid'); // one more, while we are at it
  const hot = up.filter(k => far(k, h) < 5 && (k.st === 'chase' || k.st === 'hunt' || (k.st === 'still' && k.creep && !k.fool && far(k, h) < (skill > 1 ? 4.5 : 2.6)))), big = L && L.stun <= 0 && ((far(L, h) < 5.5 && s.see(L.x, L.y, h.x, h.y)) || (L.st === 'chase' && far(L, h) < 9)) ? L : null;
  const dodge = p => { const D = more && F.length ? s.flow(...p, true) : null; return D && s.at(D, h.x, h.y) >= 0 ? D : s.flow(...p); }; // with a lodger in tow and another to fetch, stay out of the light
  const nearest = ok => { const D = s.flow(h.x, h.y); let b = null, bv = 1e9; for (const q of s.rooms) if (ok(q)) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) { const v = D[y * s.W + x]; if (v >= 0 && v < bv) { bv = v; b = [x + .5, y + .5]; } } return b; };
  // Getting nowhere for a while: go and stand by the nearest lamp until they lose interest, then make a run for it.
  const mark = s.lit * 100 + s.stuff.filter(f => f.open).length + s.bulbs; if (mark !== B.mark) { B.mark = mark; B.since = B.n; }
  const idle = (B.n - B.since) % 2400, brave = B.n - B.since > 2400 && idle < 500;
  if (skill && idle > 1700) { const b = nearest(q => q.on); if (b && !go(s.flow(...b)) && hot[0]) face(hot[0]); return out(); }
  if (skill && !brave && !h.safe && (hot.length || big)) {
    const k = hot[0], solo = k && !big && k.k !== 'listener' && h.torch && hot.length < (skill > 1 ? 3 : 2);
    if (tool && (big ? far(big, h) < 3.4 : hot.length > 1 && far(k, h) < 3) && (skill > 1 || h.hp < 2)) {
      if (tool === 'camera') { if (face(big || k)) use(); return out(); }
      if (tool === 'wedge') { if (N?.k === 'shut') { use(); return out(); } } else if (!s.glows.length && !s.radio) use();
    }
    if (N?.k === 'shut' && !solo) { h.hit = true; B.rest = skill > 1 ? 45 : 28; return out(); }
    if (solo) { face(k); return out(); }
    const b = nearest(q => q.on);
    if (b) { go(s.flow(...b)); return out(); }
  }
  if (h.safe && skill && !brave) { B.shy++; if (B.shy < 400 && (h.bat < .7 || big || hot.length)) { const k = hot.find(k => k.k !== 'listener'); if (k && h.bat > .15) face(k); return out(); } } else B.shy = 0;

  if (B.rest > 0 && h.safe) { B.rest--; return out(); } // let whatever is behind the door lose interest
  B.rest = 0;

  // ---------- errands ----------
  const left = s.rooms.filter(q => !q.done);
  if (F.length && skill && !more && !(s.bulbs && !h.safe && !s.rooms[s.room(h.x, h.y)]?.done && s.husks.every(k => far(k, h) > 5))) { const b = nearest(q => q.on); if (b && go(s.flow(...b))) return out(); }
  const rest = s.stuff.filter(f => f.k === 'drawer' && !f.open), short = left.reduce((a, q) => a + q.need - q.put, 0), last = left.length === 1 && s.bulbs >= short;
  const photo = skill > 1 && !s.photo && h.hp > 1 && rest.length, crowd = skill && s.lodgers.some(l => l.st === 'hid' && l.f.heard) && h.hp > (skill > 1 ? 1 : 2);
  const ok = g => g && (g.k === 'fix' ? !g.q.done && s.bulbs > 0 && !(last && (photo || (skill > 1 && crowd))) : g.k === 'ward' ? !g.f.open && g.f.lodger != null && F.length < (more ? 4 : 2) : g.k === 'ring' ? g.f.ring : !g.f.open || (g.f.item === 'bulb' && s.bulbs < s.cap));
  if (!ok(B.goal) || B.n % 90 === 0) {
    const D = s.flow(h.x, h.y), len = q => s.at(D, ...s.front(q)); let bv = 1e9; B.goal = null;
    const say = (g, v) => { if (ok(g) && v < bv) { bv = v; B.goal = g; } };
    for (const q of left) say({ k: 'fix', q }, s.at(D, q.fx.x, q.fx.y + 1) - 7 - (skill > 1 && s.twist === 'flicker' && q.type === 'boiler' ? 12 : 0));
    if (s.bulbs < Math.min(s.cap, short) || photo) for (const f of rest) say({ k: 'drawer', f }, len(f) - (f.tip || (s.known && f.item === 'bulb') ? 6 : 0));
    for (const f of s.stuff) { if (f.k === 'drawer' && f.open && f.item === 'bulb' && s.bulbs < s.cap) say({ k: 'drawer', f }, len(f)); if ((crowd && f.heard || more && F.length) && f.k === 'wardrobe') say({ k: 'ward', f }, len(f) - (more && F.length ? 60 : skill > 1 ? 4 : 0)); if (skill > 1 && f.ring) say({ k: 'ring', f }, len(f) - 3); }
  }
  const trap = s.husks.find(k => k.fool && k.st === 'still' && far(k, h) < 4);
  if (trap && N?.ref === trap) { h.held = true; return out(); }
  if (trap && s.room(trap.x, trap.y) === s.room(h.x, h.y) && s.bulbs < s.cap && go(s.flow(trap.x + Math.cos(trap.a), trap.y + Math.sin(trap.a)))) return out();
  const g = B.goal;
  if (!g) return out();
  if (N?.hold && (g.k === 'fix' ? N.k === 'fix' : N.ref === g.f)) { h.held = true; return out(); }
  if (N?.k === 'take' && N.ref === g.f) { h.hit = true; return out(); }
  const p = g.q ? [g.q.fx.x + .6, g.q.fx.y + .6] : s.front(g.f), aim = g.q ? g.q.fx : g.f, hush = skill > 1 && s.husks.some(k => (k.k === 'listener' && k.st !== 'down' || k.st === 'sleep') && far(k, h) < 7);
  if (!go(dodge(p), hush ? .5 : 1)) { const l = far(aim, h) || 1; h.mx = (aim.x - h.x) / l * .5; h.my = (aim.y - h.y) / l * .5; }
  out();
}
