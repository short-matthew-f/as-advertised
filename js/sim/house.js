// The Dark House. Find bulbs, light rooms, shut doors behind you. When the last lamp is lit the breaker trips.
// A room is `done` once its lamp has a bulb (progress), and `on` while that lamp is burning (safety). They are not the
// same thing: bad wiring and the blackout both turn `on` off again.
import { Rng, clamp, angDiff } from '../core/rng.js';
import { HouseMap, FACE } from './house_map.js';
export { FACE }; export { houseBot } from './house_bot.js';

export const ROOMS = {
  hall: { name: 'Hall' },
  kitchen: { name: 'Kitchen', perk: 'Something hot. A heart back.' },
  bedroom: { name: 'Bedroom', perk: 'Bigger pockets. Carry one more bulb.' },
  bath: { name: 'Bathroom', perk: 'Clean socks. Quieter steps.' },
  workshop: { name: 'Workshop', perk: 'Better batteries. The torch lasts longer.' },
  study: { name: 'Study', perk: 'A floor plan. Bulbs are on your map.' },
  greenhouse: { name: 'Greenhouse', perk: 'Fresh air. One more heart.' },
  nursery: { name: 'Nursery', perk: 'A lullaby. They all slow down.' },
  boiler: { name: 'Boiler room', perk: 'Heat. You fix things faster.' },
  pantry: { name: 'Pantry', perk: 'Biscuits. A heart back.' },
  music: { name: 'Music room', perk: 'A loud radio. They hear less.' }
};
// One thing from the porch. Every one of them is an answer to being chased, and to the last forty seconds.
export const TOOLS = {
  flare: { name: 'Flare', text: 'A circle of light. They cannot cross it.', n: 2, verb: 'Flare' },
  radio: { name: 'Wind-up radio', text: 'Leave it somewhere. They all go to listen.', n: 2, verb: 'Radio' },
  camera: { name: 'Camera', text: 'One flash drops everything in front of you.', n: 3, verb: 'Flash' },
  wedge: { name: 'Door wedge', text: 'In a doorway: a door that holds three times as long.', n: 3, verb: 'Wedge' },
  night: { name: 'Night light', text: 'Plug it in. A small safe circle, for good.', n: 3, verb: 'Plug in' }
};
const BASIC = ['flare', 'radio', 'camera'], DECO = ['shelf', 'plant', 'chair', 'crate'];
const HR = .32, SEARCH = .8, SWITCH = 1.05, REACH = 1.55;
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class HouseSim extends HouseMap {
  constructor(o) {
    super();
    this.o = o;
    const d = this.d = o.tier || 0, r = this.rng = new Rng(o.seed);
    const has = this.has = id => d > 0 && (!o.un || o.un.includes(id)); // the first house is always the plain one
    this.twist = o.twist; this.t = 0; this.ev = []; this.over = 0; this.phase = 'search'; this.pt = 0;
    this.W = 14 + Math.min(4, Math.floor(d / 3) * 2); this.H = 20 + Math.min(8, Math.floor(d / 2) * 2);
    this.nRooms = Math.min(10, d < 1 ? 6 : 8 + Math.floor(d / 5));
    this.nLodgers = d < 1 ? 0 : o.twist === 'lodgers' ? 4 : 2;
    for (let k = 0; k < 400; k++) { this.layout(r, this.names(r)); this.furnish(r); this.stock(r); if (this.sound()) break; }

    const hall = this.rooms[0], hearts = (o.hearts || 3) + (has('bulbs') ? 1 : 0); // a bulb in hand means fewer drawers, so fewer bandages: the heart makes up for it
    this.h = { x: hall.x + hall.w / 2, y: this.H - 1.2, a: -Math.PI / 2, hp: hearts, max: hearts, inv: 0, bat: 1, torch: true, walk: 0, mv: 0, sp: 3.7 * (o.walk || 1), mx: 0, my: 0 };
    this.bulbs = has('bulbs') ? 1 : 0; this.cap = 2; // what is in your hands
    this.quiet = (o.quiet || 1) * (has('slippers') ? .75 : 1);
    this.tough = has('hinges') ? 1.35 : 1;
    this.burnT = 2 + Math.min(1, d * .07); this.drain = (.075 + Math.min(.05, d * .004)) * (o.battery || 1);
    this.fix = 1; this.slow = 1; this.deaf = 1; this.known = false;
    this.hits = 0; this.scares = 0; this.chain = 0; this.lordHits = 0; this.bites = 0; this.outs = 0; this.saved = 0; this.pops = 0; this.crowd = 0; this.photo = false; this.coinsGot = 0; this.dry = 0;
    this.doing = null; this.prog = 0; this.noises = []; this.glows = []; this.radio = null; this.trail = []; this.calm = 0; this.fear = 0; this.held = 0; this.fieldT = 0;
    this.lit = 1; this.toLight = this.rooms.length - 1;
    // Half the doors start shut, so there is something to open. In the first house you always begin by opening one.
    for (const D of this.doors) { D.tough = this.tough; D.st = (d < 1 && (D.i === 0 || D.j === 0)) || r.chance(.5) ? 1 : 0; }

    this.husks = [];
    const away = this.rooms.filter(q => q.i > 0), n = this.pack = d < 1 ? 1 : 2 + Math.floor(d * .34) + (d >= 7 ? 1 : 0);
    for (let i = 0; i < n; i++) this.addHusk(d >= 7 && i % 4 === 2 ? 'listener' : d >= 2 && i % 3 === 2 ? 'sleeper' : 'walker', away[(away.length * 2 - 1 - i * 2) % away.length]);
    if (this.twist === 'mimic') this.addMimics(r, 4);

    this.lord = null; this.lordT = this.twist === 'landlord' ? 9 : d >= 8 ? 75 : 1e9;
    this.flashT = r.r(9, 15); this.phone = this.stuff.find(s => s.k === 'phone') || null; this.phoneT = r.r(32, 48);
    this.upT = d < 1 ? 1e9 : r.r(55, 80);
    this.tools = []; this.offer = null; this.porch();
  }
  names(r) {
    const n = r.shuffle(Object.keys(ROOMS).filter(k => k !== 'hall'));
    if (this.twist === 'flicker') { n.splice(n.indexOf('boiler'), 1); n.splice(this.nRooms - 2, 0, 'boiler'); } // always there, always at the far end
    return n;
  }
  // What is in the drawers. One bulb per lamp, a third more than needed, and never three empty hands in a row (see `open`).
  stock(r) {
    const { d } = this, D = r.shuffle(this.stuff.filter(s => s.k === 'drawer')), spare = ok => this.stuff.find(s => DECO.includes(s.k) && ok(s) && !this.isSolid(...this.front(s)));
    // Later on the biggest rooms take two bulbs.
    const big = this.rooms.filter(q => q.i && !(this.twist === 'flicker' && q.type === 'boiler')).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, Math.min(4, Math.floor((d + 1) / 2.6)));
    for (const q of this.rooms) if (q.i) q.need = big.includes(q) ? 2 : 1;
    const bulbs = Math.ceil(this.rooms.reduce((a, q) => a + q.need, 0) * 1.22);
    while (D.length < bulbs + 3) { const s = spare(() => true); if (!s) break; s.k = 'drawer'; D.push(s); }
    if (d < 1) D.sort((a, b) => a.room - b.room);
    const rest = D.slice(bulbs);
    D.slice(0, bulbs).forEach(s => s.item = 'bulb');
    (rest.find(s => s.room >= this.rooms.length / 2) || rest[0]).item = 'photo';
    for (const s of rest) s.item ||= r.chance(.36 - Math.min(.32, d * .046)) ? 'bandage' : r.chance(.3) ? 'battery' : r.chance(.6) ? 'coins' : null;
    // Lodgers sit in wardrobes. Make more wardrobes if there are not enough to go round.
    const wards = () => this.stuff.filter(s => s.k === 'wardrobe');
    while (wards().length < this.nLodgers + 1) { const s = spare(s => s.room); if (!s) break; s.k = 'wardrobe'; }
    this.lodgers = r.shuffle(wards()).sort((a, b) => (b.room > 1) - (a.room > 1)).slice(0, this.nLodgers).map((f, i) => { f.lodger = i; return { n: i, st: 'hid', f, x: f.x, y: f.y, a: 0, mv: 0, ph: i * .37, knock: 2 + i * 1.7 }; });
    this.nLodgers = this.lodgers.length;
    for (const s of wards()) if (s.lodger == null) s.item = r.chance(.5) ? 'coins' : null;
    if (d >= 4) { const s = r.shuffle(this.stuff.filter(s => s.room > 1 && DECO.includes(s.k) && !this.isSolid(...this.front(s))))[0]; if (s) s.k = 'phone'; }
  }

  // ---------- the porch ----------
  porch() {
    if (this.d < 1) return;
    const extra = this.has('pockets') ? 1 : 0, times = this.has('two') ? 2 : 1;
    const pool = this.rng.shuffle([...BASIC, ...['wedge', 'night'].filter(this.has)]);
    const ask = () => {
      const more = this.tools.length > 0, left = pool.filter(id => !this.tools.some(q => q.id === id)).slice(0, 3);
      this.offer = { title: more ? 'And one more' : 'Take one thing in', sub: more ? 'It waits in your other pocket.' : 'Left on the porch. It is free.', options: left.map(id => ({ id, name: TOOLS[id].name, text: TOOLS[id].text, tag: 'x' + (TOOLS[id].n + extra) })) };
    };
    this.take = i => { const id = this.offer.options[i].id; this.tools.push({ id, n: TOOLS[id].n + extra, full: TOOLS[id].n + extra }); this.kit ||= id; this.offer = null; if (this.tools.length < times) ask(); };
    ask();
  }
  inView(q) { const h = this.h, dx = q.x - h.x, dy = q.y - h.y, l = Math.hypot(dx, dy); return l < 7.5 && (l < 1.4 || Math.abs(angDiff(h.a, Math.atan2(dy, dx))) < .95) && this.see(h.x, h.y, q.x, q.y); }
  use() {
    const h = this.h, Q = this.tools[0];
    if (!Q || (this.phase !== 'search' && this.phase !== 'run')) return;
    if (Q.id === 'flare') this.glows.push({ k: 'flare', x: h.x, y: h.y, r: 2.5, t: 9 });
    if (Q.id === 'night') this.glows.push({ k: 'night', x: h.x, y: h.y, r: 2.1, t: 1e9 });
    if (Q.id === 'radio') this.radio = { x: h.x, y: h.y, t: 10, path: this.flow(h.x, h.y) };
    if (Q.id === 'wedge') {
      const D = this.doorway(h.x, h.y, 1.2);
      if (!D || D.st === 2 || D.wedge) { this.ev.push({ e: 'nodoor' }); return; }
      D.tough = this.tough * 3; D.wedge = 1; if (D.st === 0) this.shut(D, this.sides(D).side);
    }
    if (Q.id === 'camera') {
      for (const k of this.husks) if (this.inView(k)) this.topple(k);
      if (this.lord && this.inView(this.lord)) { this.lord.stun = 2.6; this.ev.push({ e: 'lordstun', x: this.lord.x, y: this.lord.y }); }
    }
    Q.n--; this.ev.push({ e: 'tool', id: Q.id, x: h.x, y: h.y });
    if (Q.n <= 0) this.tools.shift();
  }

  // ---------- the button ----------
  near() { // what the button would do here
    const h = this.h, here = this.room(h.x, h.y), q = this.rooms[here];
    if (this.phase === 'run' && here === this.box.room && far(this.box, h) < 1.45) return { k: 'switch', ref: this.box, hold: 1 };
    if (this.phase !== 'run' && this.phase !== 'search') return null;
    const D = this.doorway(h.x, h.y);
    let shut = D && D.st === 0 ? { k: 'shut', D, ...this.sides(D) } : null;
    if (shut?.from && shut.side === shut.from) shut = null; // it is on this side already: a shut door would keep you in with it
    if (this.phase === 'run' || (shut && this.hunted)) return shut;
    let b = null, bd = REACH, full = null;
    if (q && (!q.on || q.bad)) { // the lamp of the room you are in. Whatever is nearest wins, with a little in the lamp's favour.
      const l = far(q.fx, h), k = q.on ? 'steady' : q.done ? 'relight' : this.bulbs ? 'fix' : 'nobulb';
      if (l < (k === 'nobulb' ? 1.4 : 2.05)) { b = { k, ref: q, hold: k !== 'nobulb' }; bd = Math.min(REACH, Math.max(.8, l - .35)); }
    }
    for (const s of this.stuff) {
      if (s.room !== here || s.big || DECO.includes(s.k)) continue;
      const l = far(s, h);
      if (l >= bd) continue;
      if (s.k === 'phone') b = s.ring ? { k: 'answer', ref: s, hold: 1 } : b;
      else if (!s.open) b = { k: 'search', ref: s, hold: 1 };
      else if (s.item === 'bulb' && this.bulbs < this.cap) b = { k: 'take', ref: s };
      else if (s.item === 'bulb') full = { k: 'full', ref: s }; // only worth saying if there is nothing else to do here
      if (b?.ref === s) bd = l;
    }
    for (const k of this.husks) if (k.k === 'mimic' && k.st === 'still' && far(k, h) < Math.min(bd, 1.35)) { bd = far(k, h); b = { k: 'search', ref: k, mimic: 1, hold: 1 }; }
    return b || shut || full;
  }
  press(N) {
    if (N?.k === 'shut') this.shut(N.D, N.side);
    if (N?.k === 'take') this.grab(N.ref);
    if (N?.k === 'nobulb') this.ev.push({ e: 'nobulb', q: N.ref });
  }
  finish(N) { // a held action has run its course
    const h = this.h, q = N.ref;
    if (N.k === 'fix') { this.bulbs--; q.put++; this.ev.push({ e: 'put', q }); if (q.put >= q.need) this.light(q); }
    if (N.k === 'relight') { q.on = true; this.fuse(q); this.ev.push({ e: 'relit', q }); }
    if (N.k === 'steady') { this.fuse(q); this.ev.push({ e: 'held', q }); } // caught in time: good for a while
    if (N.k === 'answer') this.answer(q);
    if (N.k === 'search') { if (N.mimic) return this.bite(q); this.noise(h.x, h.y, 2.6, 'drawer'); this.open(q); }
  }
  // Which side of a door you will be on when it shuts, and which side the trouble comes from (on foot, not as the crow flies).
  // If you are clearly on one side you stay there. Only on the very threshold do you step away from what is after you.
  sides(D) {
    const h = this.h, off = (D.v ? h.x : h.y) - D.c, face = D.v ? Math.cos(h.a) : Math.sin(h.a), Q = this.chaser(9), m = clamp(Math.floor(D.v ? h.y : h.x), D.a, D.b - 1);
    const lower = F => { const a = D.v ? this.at(F, D.c - 1, m) : this.at(F, m, D.c - 1), b = D.v ? this.at(F, D.c, m) : this.at(F, m, D.c); return a < 0 ? 1 : b < 0 || a < b ? -1 : 1; };
    const from = Q ? lower(this.flow(Q.x, Q.y)) : 0;
    const side = Math.abs(off) > .3 ? Math.sign(off) : from ? -from : Math.abs(face) > .3 ? Math.sign(face) : Math.sign(off) || 1;
    return { side, from, behind: this.phase === 'run' && !!from && side === lower(this.toBox) }; // behind: between him and you, and not between you and the fuse box
  }
  // Shut the door you are standing in. Your lodgers end up on your side of it.
  shut(D, side) {
    const h = this.h, ax = D.v ? 'x' : 'y', al = D.v ? 'y' : 'x', Q = this.chaser(9), off = h[ax] - D.c;
    D.st = 1; D.lock = .7; D.push = 0;
    h[ax] = D.c + side * Math.max(.62, off * side); h[al] = clamp(h[al], D.a + .4, D.b - .4);
    this.collide(h, HR);
    const F = this.followers();
    if (F.length) { this.trail = []; for (let i = 8; i >= 0; i--) this.trail.push({ x: h.x + (D.v ? side * i * .16 : 0), y: h.y + (D.v ? 0 : side * i * .16) }); for (const l of F) l.slip = .5; }
    let slam = 0; // a face in the way gets the door in it
    for (const k of this.husks) if ((k.st === 'down' || k.st === 'sleep') && Math.abs(k[ax] - D.c) < .95 && k[al] > D.a - .5 && k[al] < D.b + .5) { k[ax] = D.c + (Math.sign(k[ax] - D.c) || -side) * .95; k.a = D.v ? Math.PI / 2 : 0; } // whoever is lying there gets rolled clear
    for (const k of [...this.husks.filter(k => k.st !== 'down' && k.st !== 'sleep'), ...(this.lord ? [this.lord] : [])]) { if (Math.abs(k[ax] - D.c) > .55 || k[al] < D.a - .2 || k[al] > D.b + .2) continue; k[ax] = D.c - side * .6; k.stun = Math.max(k.stun, 1.1); slam++; }
    this.ev.push({ e: 'shut', D, x: D.v ? D.c : h.x, y: D.v ? h.y : D.c, slam, chased: !!Q });
  }
  // Whoever is closest behind you, however they got there.
  chaser(R) {
    const h = this.h, L = this.lord; let b = null, bd = R;
    for (const k of this.husks) if (k.st === 'chase' && !k.frozen && far(k, h) < bd) { bd = far(k, h); b = k; }
    return L?.st === 'chase' && far(L, h) < bd + 3 ? L : b;
  }

  // ---------- one step ----------
  update(dt) {
    if (this.over || this.offer) return;
    this.t += dt;
    const h = this.h, P = this.phase;
    for (const D of this.doors) { D.lock = Math.max(0, D.lock - dt); D.by = 0; }
    for (const q of this.rooms) q.glow += ((q.on ? 1 : 0) - q.glow) * Math.min(1, dt * (q.on ? 4 : 9));
    if (P === 'dawn') return this.dawn(dt);
    if (P === 'glow' || P === 'dark') { // the two breaths before the run
      h.mv = 0; h.hit = h.tool = false; this.follow(dt);
      if (P === 'glow') this.sweep();
      if ((this.pt -= dt) <= 0) P === 'glow' ? this.trip() : this.release();
      return;
    }
    h.inv = Math.max(0, h.inv - dt);
    for (const n of this.noises) n.t += dt;
    this.noises = this.noises.filter(n => n.t < 1);
    this.hunted = !!this.chaser(8);
    const N = this.nb = this.near();
    if (h.tool) { h.tool = false; this.use(); }
    if (h.hit) { h.hit = false; this.press(N); }
    this.act(N, dt);
    if (this.phase !== P) return;
    this.walkOn(dt);

    const rm = this.rooms[this.room(h.x, h.y)];
    if (rm && !rm.seen) { rm.seen = true; this.ev.push({ e: 'enter', q: rm }); }
    h.safe = !!rm?.on;
    if (this.held > 0) { h.bat -= this.drain * dt; if (h.bat <= 0) { h.bat = 0; h.torch = false; this.ev.push({ e: 'flat' }); } } else h.bat = Math.min(1, h.bat + dt * (h.safe ? .35 : .06));
    if (!h.torch && h.bat > .3) { h.torch = true; this.ev.push({ e: 'torch' }); }
    this.held = 0;
    for (const g of this.glows) { g.t -= dt; if (g.t <= 0) this.ev.push({ e: 'glowout', x: g.x, y: g.y }); }
    this.glows = this.glows.filter(g => g.t > 0);
    if (this.radio && (this.radio.t -= dt) <= 0) { this.ev.push({ e: 'radioout', x: this.radio.x, y: this.radio.y }); this.radio = null; }

    this.fieldT -= dt;
    if (this.fieldT <= 0) { this.fieldT = .2; this.toHero = this.flow(h.x, h.y, true); this.toHero2 = this.flow(h.x, h.y); }
    let near = 99;
    for (const k of this.husks) { this.husk(k, dt); if (!k.dead && k.st !== 'down' && k.st !== 'still') near = Math.min(near, far(k, h)); }
    this.husks = this.husks.filter(k => !k.dead);
    this.lordAI(dt);
    if (this.lord) near = Math.min(near, far(this.lord, h) * .7);
    this.fear += (clamp(1 - (near - 1.5) / 6, 0, 1) - this.fear) * Math.min(1, dt * 3);
    this.follow(dt);
    if (P === 'search') this.wiring(dt); else this.swarm(dt);
    this.events(dt);
  }
  act(N, dt) {
    const h = this.h;
    this.busy = !!(h.held && N?.hold);
    if (!this.busy) { this.doing = null; this.prog = 0; return; }
    if (this.doing?.ref !== N.ref) { const p = N.ref.fx || N.ref; this.doing = { ref: N.ref, k: N.k, x: p.x, y: p.y }; this.prog = N.ref.part || 0; this.nt = 0; } // let go and what you have done so far is kept
    if (N.k === 'switch') return this.pull(dt);
    this.prog += dt / (N.k === 'fix' ? 2.1 / this.fix : N.k === 'relight' || N.k === 'steady' || N.k === 'answer' ? .9 : SEARCH);
    if (N.k === 'fix' && (this.nt -= dt) <= 0) { this.nt = .55; this.noise(h.x, h.y, 6.5, 'fix'); this.ev.push({ e: 'hammer' }); }
    N.ref.part = this.prog;
    if (this.prog >= 1) { N.ref.part = this.prog = 0; this.doing = null; this.finish(N); }
  }
  walkOn(dt) {
    const h = this.h, m = Math.min(1, Math.hypot(h.mx || 0, h.my || 0));
    h.mv = this.busy ? 0 : m;
    if (this.busy || m <= .08) return;
    if (m < .36) { h.mv = 0; h.a += angDiff(h.a, Math.atan2(h.my, h.mx)) * Math.min(1, dt * 11); return; } // a nudge turns you where you stand
    const n = this.followers().length, sp = h.sp * (m < .62 ? .48 : 1) * (n ? .95 : 1), ux = h.mx / m, uy = h.my / m;
    h.x += ux * sp * dt; h.y += uy * sp * dt; h.a += angDiff(h.a, Math.atan2(h.my, h.mx)) * Math.min(1, dt * 11); h.walk += sp * dt;
    const ex = h.x, ey = h.y;
    for (const k of this.husks) if (k.frozen) { const l = far(h, k) || .01; if (l < .85) { h.x = k.x + (h.x - k.x) / l * .85; h.y = k.y + (h.y - k.y) / l * .85; } } // you cannot walk into one that your own light is holding
    this.collide(h, HR);
    this.doorHelp(h, ex, ey, sp, dt, HR);
    const q = this.rooms[this.room(h.x, h.y)]; // the lamp is in the way, a little: you slide round it
    if (q && far(h, q.fx) < .42) { const a = Math.atan2(h.y - q.fx.y, h.x - q.fx.x) + .35; h.x = q.fx.x + Math.cos(a) * .42; h.y = q.fx.y + Math.sin(a) * .42; }
    // Lean on a shut door and it opens. A door you have only just shut stays shut for a moment, so your thumb cannot undo it.
    const D = this.doorway(h.x, h.y, .62);
    if (D?.st === 1) { const to = (D.c - (D.v ? h.x : h.y)) * (D.v ? ux : uy); if (to > 0 && D.lock <= 0) { D.push += dt; if (D.push > .13) this.openDoor(D, 1); } else D.push = 0; }
    if (m >= .62) { h.st = (h.st || 0) + sp * dt; if (h.st > 1.9) { h.st = 0; this.noise(h.x, h.y, 3.7 + n * .4, 'step'); this.ev.push({ e: 'step' }); } }
    const Q = this.trail, L = Q[Q.length - 1];
    if (!L || far(L, h) > .16) { Q.push({ x: h.x, y: h.y }); if (Q.length > 60) Q.shift(); }
  }
  openDoor(D, me) {
    D.st = 0; D.push = 0;
    if (D.wedge) { D.wedge = 0; D.tough = this.tough; }
    this.ev.push({ e: 'door', D, x: D.v ? D.c : (D.a + D.b) / 2, y: D.v ? (D.a + D.b) / 2 : D.c, me });
    if (me) this.noise(this.h.x, this.h.y, 2.8, 'door');
  }

  // ---------- drawers, wardrobes, lamps ----------
  open(s) {
    s.open = 1; this.ev.push({ e: 'open', s });
    if (s.lodger != null) return this.wake(this.lodgers[s.lodger]);
    if (s.k === 'drawer' && s.item === 'bulb') this.dry = 0;
    else if (s.k === 'drawer' && s.item !== 'photo' && ++this.dry > (this.d < 1 ? 1 : 2)) { // bad luck runs out
      const q = this.stuff.find(q => q.k === 'drawer' && !q.open && q.item === 'bulb' && !q.tip);
      if (q) { [q.item, s.item] = [s.item, q.item]; this.dry = 0; }
    }
    this.grab(s);
  }
  grab(s) {
    const h = this.h, it = s.item;
    if (!it) { this.ev.push({ e: 'empty', s }); return; }
    if (it === 'bulb') { if (this.bulbs >= this.cap) { this.ev.push({ e: 'full', s }); return; } this.bulbs++; }
    let got = it;
    if (it === 'bandage') got = this.mend();
    if (it === 'battery') { if (h.bat < .85) h.bat = 1; else got = this.gift(); }
    if (it === 'coins') this.coinsGot += 5;
    if (it === 'photo') this.photo = true;
    s.item = null; this.ev.push({ e: it === 'photo' ? 'photo' : 'item', it: got, s });
  }
  // Nothing you find is ever wasted: a heart if you are hurt, otherwise something else that is.
  mend() { const h = this.h; if (h.hp >= h.max) return this.gift(); h.hp++; return 'heart'; }
  gift() { // a use of your tool, if you have spent any. Coins if not.
    const T = this.tools[0];
    if (T && T.n < T.full) { T.n++; return 'use'; }
    if (!T && this.kit) { this.tools.push({ id: this.kit, n: 1, full: TOOLS[this.kit].n }); return 'use'; }
    this.coinsGot += 5; return 'coins';
  }
  light(q) { // happens once per room, so its comfort does too
    const h = this.h, k = q.type;
    q.done = q.on = true; this.lit++; this.fuse(q);
    this.ev.push({ e: 'lit', q, perk: this.perk(k) });
    if (k === 'boiler') { if (this.twist === 'flicker') { this.steady = true; for (const p of this.rooms) if (p.done) { p.on = true; p.fail = 1e9; p.bad = 0; } this.ev.push({ e: 'steady' }); } }
    if (this.rooms.every(p => p.done)) {
      for (const p of this.rooms) { p.on = true; p.bad = 0; }
      if (this.lord) { this.lord = null; this.ev.push({ e: 'lordgone', x: h.x, y: h.y, lit: 1 }); }
      this.phase = 'glow'; this.pt = 1.6; this.doing = null; this.bring(); this.ev.push({ e: 'allon' });
      return;
    }
    // Somebody always comes to see who that was.
    const dark = this.rooms.filter(p => !p.on && p.i !== this.room(h.x, h.y)).sort((a, b) => far(a.fx, h) - far(b.fx, h));
    if (!dark.length || this.husks.filter(k => k.k !== 'mimic').length > this.pack) return;
    const n = this.addHusk(this.d >= 7 && this.rng.chance(.3) ? 'listener' : 'walker', dark[Math.min(dark.length - 1, 1)]);
    if (this.d >= 1 || (this.siege && this.lit % 2)) this.send(n, 7); // in the first house the one at the door is the first you meet
  }
  // The comfort of a room, and what to say about it. One that can no longer matter is swapped for something that does.
  perk(k) {
    const h = this.h, last = this.rooms.every(p => p.done), need = this.rooms.reduce((a, p) => a + (p.done ? 0 : p.need - p.put), 0), say = ROOMS[k].perk;
    const swap = first => { const g = this.mend(); return `${first} ${g === 'heart' ? 'A heart back.' : g === 'use' ? `One more use of the ${TOOLS[this.tools[0].id].name.toLowerCase()}.` : 'Five coins in a jar.'}`; };
    if (k === 'kitchen') return swap('Something hot.');
    if (k === 'pantry') return swap('Biscuits.');
    if (k === 'greenhouse') { h.max++; h.hp++; return say; }
    if (k === 'nursery') { this.slow = .82; return say; }
    if (k === 'boiler') { this.fix = 1.6; return say; }
    if (k === 'bedroom' && need - this.bulbs > this.cap) { this.cap++; return say; }
    if (k === 'study' && need > this.bulbs) { this.known = true; return say; }
    if (k === 'bath' && !last) { this.quiet *= .65; return say; }
    if (k === 'workshop' && !last) { this.drain *= .6; return say; }
    if (k === 'music' && !last) { this.deaf = .7; return say; }
    return swap('Something in a drawer.');
  }
  // ---------- bad wiring ----------
  fuse(q) { if (this.twist === 'flicker' && !this.steady && q.i) { q.bad = 0; q.fail = Math.max(30, 44 - this.d * 2) + this.rng.r(0, 10); } }
  wiring(dt) { // one lamp at a time, and always six seconds of warning
    if (this.twist !== 'flicker' || this.steady) return;
    for (const q of this.rooms) {
      if (!q.on || q.fail > 1e8) continue;
      q.fail -= dt;
      if (q.fail < 6 && !q.bad) { if (this.rooms.some(p => p.bad)) { q.fail = 12; continue; } q.bad = 1; this.ev.push({ e: 'buzz', q }); }
      if (q.fail <= 0) { q.on = false; q.bad = 0; q.fail = 1e9; this.outs++; this.ev.push({ e: 'out', q }); }
    }
  }
  // ---------- the house does things ----------
  events(dt) {
    const h = this.h, r = this.rng, P = this.phone;
    if ((this.flashT -= dt) <= 0) { this.flashT = this.phase === 'run' ? r.r(3.5, 6) : r.r(17, 30); this.ev.push({ e: 'lightning' }); }
    if (this.phase !== 'search') return;
    if (this.d < 1 && !this.siege && this.lit >= 2 && this.t > 14) this.knockKnock(dt);
    if (P && !P.done && P.ring) {
      P.ringT -= dt; P.left -= dt;
      if (P.ringT <= 0) { P.ringT = 2.6; this.ev.push({ e: 'ring', x: P.x, y: P.y }); this.noise(P.x, P.y, 7, 'phone'); }
      if (P.left <= 0) { P.ring = 0; this.phoneT = 24; }
    } else if (P && !P.done && (this.phoneT -= dt) <= 0 && this.room(h.x, h.y) !== P.room) { P.ring = 1; P.left = 45; P.ringT = 0; this.ev.push({ e: 'phone', x: P.x, y: P.y }); }
    if ((this.upT -= dt) <= 0) { this.upT = r.r(60, 90); this.ev.push({ e: 'upstairs', x0: r.r(2, this.W - 2), y0: r.r(2, this.H / 2), x1: h.x, y1: h.y }); }
    // Nothing has bothered you for a while. Something will.
    if (this.hunted || this.husks.some(k => k.st === 'hunt')) this.calm = 0; else this.calm += dt;
    if (this.calm < Math.max(12, (this.d < 1 ? 26 : 20) - this.d * .8) || this.t < 14) return;
    const k = this.husks.filter(k => k.st === 'patrol' && k.k !== 'mimic').sort((a, b) => far(a, h) - far(b, h))[0];
    this.calm = 0; if (k && far(k, h) > 4) this.send(k, 9);
  }
  // The one scare of the first house. Half way through, in a dark room, lightning shows somebody behind a shut door.
  // It beats on it for two seconds before it gets in, usually just as you start on a lamp: let go and point the torch (what you
  // have done so far is kept), or stay and race it. The finish works the same way.
  knockKnock(dt) {
    const h = this.h, q = this.rooms[this.room(h.x, h.y)];
    // Not with a lamp nearly lit, or nothing would come of it. Not with somebody else at your heels either: one thing at a time.
    const busy = this.hunted || (this.doing?.k === 'fix' && this.prog > .25) || this.husks.some(k => k.st === 'chase' && far(k, h) < 5);
    this.wait = q && !q.on && !busy ? (this.wait || 0) + dt : 0;
    if (this.wait < .35) return;
    let b = null, bd = 9;
    for (const D of this.doors) {
      if (D.st === 2 || (D.i !== q.i && D.j !== q.i)) continue;
      const o = this.rooms[D.i === q.i ? D.j : D.i], m = (D.a + D.b) / 2, x = D.v ? D.c : m, y = D.v ? m : D.c, l = Math.hypot(x - h.x, y - h.y);
      if (o.on || l < 2.3 || l >= bd) continue;
      const side = (D.v ? o.fx.x : o.fx.y) > D.c ? 1 : -1; bd = l; b = { D, x: D.v ? x + side * .75 : x, y: D.v ? y : y + side * .75 };
    }
    if (!b) return;
    b.D.st = 1; b.D.hp = 1; b.D.tough = .38; b.D.push = 0;
    const k = this.putHusk('walker', b.x, b.y); k.st = 'chase'; k.tm = 9; k.stun = .5; k.told = this.t + 9;
    this.siege = { D: b.D, k }; this.calm = 0; this.flashT = 14;
    this.ev.push({ e: 'siege', D: b.D, x: b.D.v ? b.D.c : b.x, y: b.D.v ? b.y : b.D.c });
  }
  send(k, tm) { k.st = 'hunt'; k.tx = this.h.x; k.ty = this.h.y; k.tm = tm; k.path = null; this.ev.push({ e: 'comes', x: k.x, y: k.y }); }
  answer(P) { // somebody knows where things are: the photograph first, and the two nearest bulbs. All of it gets marked.
    const h = this.h, F = this.flow(h.x, h.y), len = s => this.at(F, ...this.front(s));
    const b = this.stuff.filter(s => s.k === 'drawer' && s.item === 'bulb' && !s.open).sort((a, c) => len(a) - len(c)).slice(0, 2);
    const ph = this.stuff.find(s => s.item === 'photo'); if (ph) ph.hint = 1;
    P.ring = 0; P.done = 1; b.forEach(s => s.tip = 1);
    if (!b.length && !ph) h.hp = Math.min(h.max, h.hp + 1);
    this.ev.push({ e: 'answer', x: P.x, y: P.y, room: b[0] ? this.rooms[b[0].room].type : null, n: b.length, photo: ph ? this.rooms[ph.room].type : null });
  }

  // ---------- noise ----------
  noise(x, y, r, why) {
    r *= this.quiet;
    this.noises.push({ x, y, r, t: 0 });
    if (r > 2.2) this.ev.push({ e: 'noise', x, y, r, why });
    const here = this.room(x, y), go = (k, tm) => { k.st = 'hunt'; k.tx = x; k.ty = y; k.tm = tm; k.path = null; };
    for (const k of this.husks) {
      if (k.st === 'down' || k.k === 'mimic') continue;
      const l = Math.hypot(k.x - x, k.y - y) * (this.room(k.x, k.y) === here ? .8 : 1.15), R = r * (k.k === 'listener' ? 1.4 : 1) * this.deaf;
      if (l >= R) continue;
      if (k.st === 'sleep') { k.wake = (k.wake || 0) + (1 - l / R) * .9 + .25; if (k.wake > 1) { go(k, 5); this.ev.push({ e: 'wake', x: k.x, y: k.y }); } } else if (k.st !== 'chase') go(k, 6); else if (k.k === 'listener') { k.tx = x; k.ty = y; k.tm = 4; k.path = null; }
    }
  }

  // ---------- husks ----------
  addHusk(k, q) { const r = this.rng; let x, y, g = 0; do { x = r.r(q.x + .8, q.x + q.w - .8); y = r.r(q.y + .8, q.y + q.h - .8); } while (this.isSolid(x, y) && g++ < 40); return this.putHusk(k, x, y); }
  putHusk(k, x, y) { const q = { k, x, y, a: this.rng.r(0, 6), st: k === 'sleeper' ? 'sleep' : 'patrol', tm: 0, tx: x, ty: y, frozen: 0, burn: 0, stun: 0, ph: this.rng.r(0, 9), mv: 0, path: null }; this.husks.push(q); return q; }
  // Furniture that is not furniture. It stands against a wall like the rest, breathes, and creeps up when your light is elsewhere.
  addMimics(r, n) {
    const { W, H } = this, D = this.flow(this.h.x, this.h.y), spots = [], used = new Set();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) for (let f = 0; f < 4; f++) { if (this.res[y * W + x] || D[y * W + x] < 6 || this.room(x - FACE[f][0], y - FACE[f][1]) === this.room(x, y)) continue; spots.push([x, y, f]); }
    for (const [x, y, f] of r.shuffle(spots)) { const q = this.room(x, y); if (used.has(q) || n <= 0) continue; used.add(q); n--; const k = this.putHusk('mimic', x + .5, y + .5); k.st = 'still'; k.a = Math.atan2(FACE[f][1], FACE[f][0]); }
  }
  bite(k) { const h = this.h; k.st = 'chase'; k.seen = 1; k.stun = 1.6; k.tm = 9; this.bites++; this.ev.push({ e: 'bite', x: k.x, y: k.y }); this.hurt(1, k); }
  topple(k) {
    if (k.st === 'down') return;
    k.burn = 0; k.frozen = 0;
    if (k.k === 'mimic') { k.dead = 1; this.pops++; this.coinsGot += 3; this.ev.push({ e: 'pop', x: k.x, y: k.y, k: 'mimic' }); return; }
    const D = this.doorway(k.x, k.y, .9); if (D) k.a = D.v ? Math.PI / 2 : 0; // falls along a door, not through it
    k.st = 'down'; k.tm = Math.max(9, 17 - this.d * .5); this.ev.push({ e: 'topple', x: k.x, y: k.y });
  }
  sweep() { for (const k of this.husks) if (this.lightAt(k.x, k.y)) { k.dead = 1; this.pops++; this.ev.push({ e: 'pop', x: k.x, y: k.y, k: k.k }); } this.husks = this.husks.filter(k => !k.dead); }
  lightOn(k) { const h = this.h; if (!h.torch) return false; const dx = k.x - h.x, dy = k.y - h.y, l = Math.hypot(dx, dy); return l < 7.2 && Math.abs(angDiff(h.a, Math.atan2(dy, dx))) < .5 + .18 / Math.max(.6, l) && this.see(h.x, h.y, k.x, k.y); }
  // One step along a distance field. Returns the shut door that is in the way, true if it moved, false if there is nowhere to go.
  step(e, D, sp, dt) {
    const n = this.next(e.x | 0, e.y | 0, D), C = n?.door;
    if (!n) return false;
    if (C?.st !== 1) { this.move(e, n.x + .5, n.y + .5, sp, dt); return true; }
    const px = C.v ? C.c + Math.sign(e.x - C.c || 1) * .48 : clamp(e.x, C.a + .4, C.b - .4), py = C.v ? clamp(e.y, C.a + .4, C.b - .4) : C.c + Math.sign(e.y - C.c || 1) * .48;
    if (Math.hypot(px - e.x, py - e.y) > .12) this.move(e, px, py, sp, dt); else e.a = C.v ? (C.c > e.x ? 0 : Math.PI) : (C.c > e.y ? 1 : -1) * Math.PI / 2;
    return C;
  }
  move(e, x, y, sp, dt) { const dx = x - e.x, dy = y - e.y, l = Math.hypot(dx, dy) || 1e-4, s = Math.min(l, sp * dt); e.x += dx / l * s; e.y += dy / l * s; e.a += angDiff(e.a, Math.atan2(dy, dx)) * Math.min(1, dt * 9); e.mv = 1; e.ph += s * 1.6; }
  // Beating a door down. `secs` is how long it takes one of them alone; the others only help a little.
  beat(e, D, secs, dt, heavy) {
    if (Math.abs((D.v ? e.x : e.y) - D.c) > .75) return;
    D.hp -= dt / (secs * D.tough) * (D.by++ ? .3 : 1); e.bang = 1;
    e.bt = (e.bt ?? .3) - dt;
    if (e.bt <= 0) { e.bt = heavy ? .8 : .62; this.ev.push({ e: 'bang', D, x: e.x, y: e.y, heavy, hp: D.hp }); }
    if (D.hp > 0) return;
    D.st = 2; D.wedge = 0; this.ev.push({ e: 'burst', D, x: D.v ? D.c : e.x, y: D.v ? e.y : D.c, heavy });
  }
  husk(k, dt) {
    const h = this.h, fin = this.phase === 'run', sp = this.slow, d = far(k, h);
    k.mv = 0; k.bang = 0; k.stun = Math.max(0, k.stun - dt);
    if (this.lightAt(k.x, k.y)) { k.dead = 1; this.pops++; this.ev.push({ e: 'pop', x: k.x, y: k.y, k: k.k }); return; }
    if (this.lightOn(k) && k.k !== 'listener' && k.st !== 'down') {
      if (!k.frozen) this.ev.push({ e: 'freeze', x: k.x, y: k.y });
      k.frozen = 1; this.held++; k.seen = 1;
      if (k.st !== 'sleep' && k.st !== 'still') { k.st = 'chase'; k.tm = 3.5; }
      k.burn += dt / (k.k === 'mimic' ? this.burnT * .8 : this.burnT);
      if (k.burn >= 1) this.topple(k);
      return;
    }
    k.frozen = 0; k.burn = Math.max(0, k.burn - dt * .5);
    if (k.st === 'down') { if ((k.tm -= dt) <= 0) { k.st = 'patrol'; k.path = null; } return; }
    if (k.st === 'sleep') { k.wake = Math.max(0, (k.wake || 0) - dt * .12); return; }
    if (k.stun > 0) return this.clear(k, dt);
    if (k.st === 'still') { // a mimic, being furniture
      k.creep = Math.max(0, (k.creep || 0) - dt);
      if (d < 6 && d > .8 && !h.safe && this.see(k.x, k.y, h.x, h.y)) { this.move(k, h.x, h.y, 1.15, dt); this.collide(k, .3); k.creep = .4; }
      this.clear(k, dt);
      if (d < .75 && h.inv <= 0 && !h.safe) this.bite(k);
      return;
    }
    const tune = this.radio && k.k !== 'mimic' ? this.at(this.radio.path, k.x, k.y) : -1;
    if (tune >= 0 && tune < 22) { // everybody likes a tune
      k.st = 'hunt'; k.tx = this.radio.x; k.ty = this.radio.y; k.tm = 1; k.path = null;
      if (far(k, this.radio) > 1.1) { const w = this.step(k, this.radio.path, 2.7 * sp, dt); if (w?.st === 1) this.beat(k, w, 5, dt); } else k.a += dt * 3;
      return this.touch(k, d, dt);
    }
    const sees = k.k !== 'listener' && !h.safe && d < 6.4 && (d < 1.6 || Math.abs(angDiff(k.a, Math.atan2(h.y - k.y, h.x - k.x))) < 1.15) && this.see(k.x, k.y, h.x, h.y);
    if (sees && k.st !== 'chase' && this.t > (k.told || 0)) { k.told = this.t + 3; this.ev.push({ e: 'spot', x: k.x, y: k.y }); }
    if (sees || fin) { k.st = 'chase'; k.tm = 3.5; }
    if (k.st === 'chase') {
      const run = (k.k === 'listener' ? 3.1 : k.k === 'mimic' ? 2.6 : (this.d < 1 ? 2.45 : 2.9) + Math.min(.6, this.d * .06)) * sp;
      k.tm -= dt;
      if ((h.safe && k.k !== 'listener') || k.tm <= 0) { k.st = 'hunt'; k.tx = h.x; k.ty = h.y; k.tm = 2.5; k.path = null; return; }
      let w = true;
      if (k.k === 'listener' && !fin && d > 1.4) { k.path ||= this.flow(k.tx, k.ty); w = this.step(k, k.path, run, dt); if (!w) k.tm = Math.min(k.tm, .8); } else if (this.tail(k, d)) { const l = this.tail(k, d); this.move(k, l.x, l.y, run, dt); } else if (d < 1.7 && this.see(k.x, k.y, h.x, h.y)) this.move(k, h.x, h.y, run, dt);
      else w = this.step(k, fin ? this.toHero2 : this.toHero, run, dt);
      if (w?.st === 1) { if (d < 11) k.tm = Math.max(k.tm, 3); this.beat(k, w, this.d < 1 ? 6 : 5, dt); }
    } else if (k.st === 'hunt') {
      k.tm -= dt; k.path ||= this.flow(k.tx, k.ty, k.k !== 'listener');
      const w = this.step(k, k.path, (k.k === 'listener' ? 2.5 : 2.2) * sp, dt);
      if (w?.st === 1) this.beat(k, w, 9, dt); // only curious: it knocks, and usually gives up
      if (!w) { k.a += Math.sin(this.t * 2.2 + k.ph) * dt * 1.6; k.tm -= dt; }
      if (k.k === 'listener' && d < 1.3 && h.mv > .1) { k.st = 'chase'; k.tx = h.x; k.ty = h.y; k.path = null; k.tm = 2; }
      if (k.tm <= 0) { k.st = 'patrol'; k.path = null; }
    } else { // wandering. A shut door turns it round.
      if (!k.path || k.tm <= 0) { const dark = this.rooms.filter(q => !q.on); if (!dark.length) return; const q = this.rng.pick(dark); k.path = this.flow(q.x + this.rng.r(1, q.w - 1), q.y + this.rng.r(1, q.h - 1), true, true); k.tm = 13; }
      k.tm -= dt; if (!this.step(k, k.path, 1.35 * sp, dt)) k.tm -= dt * 4;
    }
    this.touch(k, d, dt);
  }
  // The end of the line is easier to reach than you are. It goes for whoever is closest: turn round and light it.
  tail(k, d) { let b = null, bd = Math.min(4.5, d + .8); if (this.phase === 'search' && !this.h.safe) for (const l of this.lodgers) if (l.st === 'follow' && !l.slip && far(l, k) < bd && this.see(k.x, k.y, l.x, l.y)) { bd = far(l, k); b = l; } return b; }
  // Bodies: walls, circles of light, your lodgers, you.
  touch(k, d, dt) {
    const h = this.h;
    this.collide(k, .28); this.clear(k, dt);
    for (const l of this.lodgers) if (l.st === 'follow' && !l.slip && far(l, k) < .62) { this.scare(l); k.stun = 1.2; return; }
    if (d < .72 && h.inv <= 0 && !h.safe) { this.hurt(1, k); k.stun = this.d < 1 ? 4 : 1.8; }
  }
  clear(k, dt) { for (const g of this.glows) { const dx = k.x - g.x, dy = k.y - g.y, l = Math.hypot(dx, dy) || .01, R = g.r + .25; if (l < R) { const s = Math.min(R - l, dt * 7); k.x += dx / l * s; k.y += dy / l * s; this.collide(k, .28); } } }
  hurt(n, by) {
    const h = this.h, L = this.lord;
    if (h.inv > 0) return;
    h.hp -= n; h.inv = this.d >= 7 ? 1.5 : 2; this.hits++; if (this.doing) this.doing.ref.part = 0; this.busy = false; // letting go keeps your progress, being grabbed does not
    this.doing = null; this.prog = 0;
    const l = far(h, by) || 1, ux = (h.x - by.x) / l, uy = (h.y - by.y) / l, p = by === L ? 1.5 : .5;
    for (let i = 0; i < 5; i++) { h.x += ux * p / 5; h.y += uy * p / 5; this.collide(h, HR); } // knocked away in small steps, never through a wall
    this.ev.push({ e: 'hurt', x: by.x, y: by.y, lord: by === L });
    if (h.hp > 0) return;
    if (this.phase === 'run' && this.saved && !this.helped) { // someone you brought to the light comes back for you. Once.
      this.helped = 1; h.hp = 1; h.inv = 4;
      for (const k of this.husks) if (far(k, h) < 5) this.topple(k);
      L.stun = 3.5; this.ev.push({ e: 'helped', x: h.x, y: h.y });
      return;
    }
    this.over = -1; this.why = by === L ? 'lord' : by.k; this.ev.push({ e: 'end', win: 0, why: this.why, fin: this.phase === 'run' });
  }

  // ---------- lodgers ----------
  followers() { return this.lodgers.filter(l => l.st === 'follow'); }
  wake(l) { const [x, y] = this.front(l.f); l.st = 'follow'; l.f.lodger = null; l.x = x; l.y = y; l.slip = .6; this.ev.push({ e: 'lodger', x, y, n: this.followers().length }); this.noise(x, y, 4, 'lodger'); }
  scare(first) { // it got hold of one: that one and everybody behind lets go, and hides again somewhere else
    this.scares++;
    const F = this.followers();
    F.slice(F.indexOf(first)).forEach((l, i) => this.flee(l, i));
  }
  flee(l, i) {
    const F = r => this.stuff.filter(s => s.k === 'wardrobe' && s.lodger == null && !this.rooms[s.room].on && far(s, l) > r);
    const f = F(5).length ? this.rng.pick(F(5)) : F(0)[0] || l.f;
    f.lodger = l.n; f.open = 0; f.item = null; l.f = f; l.st = 'flee'; l.path = this.flow(...this.front(f)); l.tm = 14; f.heard = 1; this.ev.push({ e: 'scared', x: l.x, y: l.y, i, room: f.room }); // you saw where they ran: it is on your map
  }
  bring() { // everyone holding on to you is home
    const h = this.h, r = this.rng, q = this.rooms[this.room(h.x, h.y)], F = this.followers();
    this.chain = Math.max(this.chain, F.length); // the longest line you have led in at once
    const fed = F.length && h.hp >= h.max ? this.gift() : 'heart'; // nobody to bandage: they had something else on them
    for (const l of F) {
      let g = 0; do { l.tx = r.r(q.x + .7, q.x + q.w - .7); l.ty = r.r(q.y + .7, q.y + q.h - .7); } while ((this.isSolid(l.tx, l.ty) || Math.hypot(l.tx - q.fx.x, l.ty - q.fx.y) < .7) && g++ < 30);
      if (h.hp < h.max) h.hp++;
      l.st = 'home'; l.slip = 0; this.saved++; this.ev.push({ e: 'saved', x: l.x, y: l.y, n: this.saved, of: this.nLodgers, all: F.length, fed, last: l === F[F.length - 1] });
    }
  }
  follow(dt) {
    const h = this.h, Q = this.trail; let i = 0;
    for (const l of this.lodgers) {
      l.mv = 0;
      if (l.st === 'hid') { l.x = l.f.x; l.y = l.f.y; if ((l.knock -= dt) <= 0) { l.knock = this.rng.r(3.2, 5.5); if (far(l, h) < 10) { l.f.heard = 1; this.ev.push({ e: 'knock', x: l.x, y: l.y, f: l.f }); } } }
      if (l.st === 'follow') { i++; const p = Q[Math.max(0, Q.length - 1 - Math.round(i * .72 / .16))] || h; l.slip = Math.max(0, l.slip - dt); if (far(p, l) > .08) this.move(l, p.x, p.y, 5.5, dt); else l.a += angDiff(l.a, Math.atan2(h.y - l.y, h.x - l.x)) * Math.min(1, dt * 6); }
      if (l.st === 'flee') { const n = this.next(l.x | 0, l.y | 0, l.path); l.tm -= dt; if (n && l.tm > 0) this.move(l, n.x + .5, n.y + .5, 4.6, dt); else { l.st = 'hid'; l.knock = 2; } }
      if (l.st === 'home' && Math.hypot(l.tx - l.x, l.ty - l.y) > .1) this.move(l, l.tx, l.ty, 2, dt);
    }
    // Nobody lets go until everybody is there. Then any lit room is home.
    if (this.phase === 'search' && h.safe && i && !this.lodgers.some(l => l.st === 'hid' || l.st === 'flee')) this.bring();
  }

  // ---------- the Landlord ----------
  enter(x, y) { return this.lord = { x, y, a: Math.PI / 2, ph: 0, mv: 0, st: 'walk', stun: 0, tm: this.twist === 'landlord' ? 42 : 30, route: 3, path: null, step: 0, key: 0 }; }
  arrive(dt) { // footsteps overhead first, always, from you to where he will come down
    const h = this.h;
    this.lordT -= dt;
    if (this.lordT < 6 && !this.warned) {
      const dark = this.rooms.filter(q => !q.on && this.room(h.x, h.y) !== q.i);
      if (!dark.length) { this.lordT = 15; return; }
      const q = this.lordRoom = dark.reduce((a, b) => far(a.fx, h) > far(b.fx, h) ? a : b);
      this.warned = 1; this.ev.push({ e: 'lordwarn', x0: h.x, y0: h.y, x1: q.fx.x, y1: q.fx.y });
    }
    if (this.lordT > 0) return;
    const q = this.lordRoom; this.warned = 0;
    if (q.on) { this.lordT = 12; return; }
    this.enter(q.fx.x, q.fx.y + 1); if (this.rooms.filter(p => !p.on).length < 2) this.lord.tm = 9; this.ev.push({ e: 'lord', x: q.fx.x, y: q.fx.y });
  }
  lordAI(dt) {
    const h = this.h, L = this.lord, fin = this.phase === 'run', stay = this.twist === 'landlord';
    if (!L) return this.arrive(dt);
    const d = far(L, h), leave = (t, lit) => { this.lord = null; this.lordT = t; this.ev.push({ e: 'lordgone', x: L.x, y: L.y, lit }); };
    L.mv = 0; L.bang = 0; L.tm -= dt; L.stun = Math.max(0, L.stun - dt);
    if (this.lightAt(L.x, L.y)) return leave(stay ? 16 : 50, 1);
    if (L.stun > 0) return;
    let slow = 1; // a flare slows him down, a night light he unplugs. Nothing stops him.
    for (const g of this.glows) { if (far(L, g) > g.r + .3) continue; if (g.k === 'flare') slow = .35; else { g.t = 0; L.stun = 1.8; this.ev.push({ e: 'unplug', x: g.x, y: g.y }); } }
    // In the finish he takes longer strides the further behind he is: he is always at that door while you hold the switch.
    const gap = fin && this.toHero2 ? this.at(this.toHero2, L.x, L.y) : 0, hurry = this.d < 1 ? .25 : .5;
    const run = (fin ? (this.d < 1 ? 2.75 : 3.05 + Math.min(.35, this.d * .03)) * (1 + clamp((gap - 5) / 10, 0, 1) * hurry) : stay ? 3.5 : 3.2) * slow; // in his own house he knows the way
    const sees = !h.safe && d < (stay ? 8 : 6.5) && Math.abs(angDiff(L.a, Math.atan2(h.y - L.y, h.x - L.x))) < 1 && this.see(L.x, L.y, h.x, h.y);
    if (sees && L.st !== 'chase' && this.t > (L.told || 0)) { L.told = this.t + 5; this.ev.push({ e: 'lordsee', x: L.x, y: L.y }); }
    if (sees || fin) { L.st = 'chase'; L.ct = 3; }
    if (this.radio && this.at(this.radio.path, L.x, L.y) >= 0) { // he hates that song
      if (far(L, this.radio) < .9) { this.radio.t = Math.min(this.radio.t, .9); L.stun = 1; } else { const w = this.step(L, this.radio.path, run, dt); if (w?.st === 1) this.beat(L, w, 3, dt, 1); }
    } else if (L.st === 'chase') {
      L.ct -= dt;
      if (!fin && (h.safe || L.ct <= 0)) { L.st = 'walk'; L.path = null; } else if (d < 1.7 && this.see(L.x, L.y, h.x, h.y)) this.move(L, h.x, h.y, run, dt);
      else { const w = this.step(L, fin ? this.toHero2 : this.toHero, run, dt); if (w?.st === 1) { if (d < 9) L.ct = Math.max(L.ct, 2); this.beat(L, w, this.d < 1 ? 4 : 3.2, dt, 1); } }
    } else {
      if (!L.path) {
        // He only walks where it is dark, so lit rooms fence him in. With nowhere left to go he looks about, then goes away for a bit: that is your chance.
        const R = this.flow(L.x, L.y, true), dark = this.rooms.filter(q => !q.on && q.i !== this.room(L.x, L.y) && this.at(R, q.fx.x, q.fx.y + 1) >= 0);
        if (L.tm <= 0 || (!stay && (!dark.length || L.route-- <= 0))) return leave(stay ? 15 : Math.max(34, 60 - this.d));
        if (!dark.length) { L.tm = Math.min(L.tm, 7); L.a += Math.sin(this.t * 1.7) * dt; return; }
        const q = this.rng.pick(dark); L.path = this.flow(q.fx.x, q.fx.y + 1, true);
      }
      const w = this.step(L, L.path, stay ? 2.2 : 1.8, dt);
      if (!w) L.path = null;
      if (w?.st === 1 && (L.key += dt) > .9) { L.key = 0; this.openDoor(w); } // he has keys to every door in the place
    }
    L.step += L.mv * dt;
    if (L.step > (L.st === 'chase' ? .42 : .62)) { L.step = 0; this.ev.push({ e: 'lordstep', d, x: L.x, y: L.y }); }
    this.collide(L, .36); for (const w of this.walls) this.wall(L, w, .62); // he is wide: keep his coat out of the walls
    for (const l of this.lodgers) if (l.st === 'follow' && !l.slip && far(l, L) < .8) this.scare(l);
    if (!h.safe && d < .95 && h.inv <= 0) { this.lordHits++; L.stun = 2.3; this.hurt(1, L); }
  }

  // ---------- the finish: the breaker ----------
  trip() { // pick the fuse box for a proper run: far away, in a dead end if there is one, and him behind you
    const { W, H, h } = this, D = this.flow(h.x, h.y), hall = this.rooms[0];
    const val = b => { const l = this.at(D, b.x, b.y), n = this.rooms[b.room].links.length; return Math.min(l, 32) - Math.max(0, l - 34) + (n === 1 ? 5 : n === 2 ? 2 : 0) + (b.f === 0 ? 2 : 0) - (b.room ? 0 : 4); };
    this.box = this.boxes.reduce((a, b) => val(b) > val(a) ? b : a); this.runLen = this.at(D, this.box.x, this.box.y);
    const B = this.toBox = this.flow(this.box.x, this.box.y), mine = this.at(B, h.x, h.y);
    // Through the front door if that is behind you. Otherwise he makes his own way in.
    let best = null, bv = -1e9;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, front = y === H - 1 && Math.abs(x + .5 - (hall.x + hall.w / 2)) < 1;
      if (this.solid[i] || !(x === 0 || y === 0 || x === W - 1 || front)) continue;
      // Room to stand, and nothing tall between him and the camera (which looks from below, y growing): you have to see his face.
      let tight = 0; for (let b = -1; b <= 2; b++) for (let a = -1; a <= 1; a++) { const p = x + a, q = y + b; if (p < 0 || q < 0 || p >= W || q >= H) continue; if (this.solid[q * W + p] || this.roomAt[q * W + p] !== this.roomAt[i]) tight += b > 0 ? 3 : 2; }
      const v = -Math.abs(D[i] - 11) - Math.max(0, mine + 5 - B[i]) * 1.5 - (D[i] < 7 ? 30 : 0) + (front ? 5 : 0) - tight;
      if (v > bv) { bv = v; best = { x: clamp(x + .5, .95, W - .95), y: clamp(y + .5, .95, H - .75), front }; }
    }
    this.entry = best;
    for (const q of this.rooms) q.on = false;
    this.swN = this.d < 1 ? 3 : this.d < 7 ? 4 : 5; this.sw = 0; this.swP = 0;
    h.hp = this.d < 1 ? h.max : Math.min(h.max, h.hp + 1); h.bat = 1; h.torch = true; h.safe = false; this.doing = null; this.husks = []; this.trail = []; this.hunted = false;
    this.phase = 'dark'; this.pt = 3.5; this.ev.push({ e: 'trip', box: this.box, entry: best });
  }
  // The way to the fuse box from where you are, and round him if he is standing in it. No `D`: there is no way but past him.
  way() {
    const h = this.h, L = this.lord, D = this.toBox; let c = { x: h.x | 0, y: h.y | 0 }, met = false;
    if (!L) return { D };
    const near = far(h, L) - .2;
    for (let i = 0; i < 14 && !met; i++) { const p = this.next(c.x, c.y, D); if (!p) break; c = p; const l = Math.hypot(p.x + .5 - L.x, p.y + .5 - L.y); met = l < 1.8 && l < near; } // towards him, not away from right beside him
    if (!met) return { D };
    for (const wide of [6, 4.5, 3, 1.8]) { // as wide a berth as the house allows: another door first, the same room only if it must be
      const R = this.flow(this.box.x, this.box.y, false, false, { x: L.x, y: L.y, r: Math.min(wide, Math.max(.8, near - .7)) });
      if (this.at(R, h.x, h.y) >= 0) return { met, D: R };
    }
    return { met, D: null };
  }
  release() {
    const { h, d } = this, L = this.enter(this.entry.x, this.entry.y), mine = this.at(this.toBox, h.x, h.y);
    L.st = 'chase'; L.ct = 9; L.stun = .7;
    this.phase = 'run'; this.runT = 0; this.swarmT = 4; this.fieldT = 0; this.flashT = 1.2;
    this.spawn((d < 1 ? 1 : 2) + Math.floor(d * .45), (n, b) => n >= 7 && n <= 20 && b > mine + 1); // behind you
    this.spawn(d < 1 ? 0 : d < 6 ? 1 : 2, (n, b) => n >= 8 && n <= 18 && b > 7 && b < mine - 6); // and in the way: that is what the torch is for
    this.ev.push({ e: 'run', x: L.x, y: L.y, front: this.entry.front });
  }
  spawn(n, ok) {
    const { W, H, h } = this, D = this.flow(h.x, h.y), B = this.toBox, spots = [];
    for (let i = 0; i < W * H; i++) if (D[i] > 0 && B[i] >= 0 && ok(D[i], B[i])) spots.push([i % W + .5, (i / W | 0) + .5]);
    for (const [x, y] of this.rng.shuffle(spots).slice(0, n)) { const k = this.putHusk('walker', x, y); k.st = 'chase'; k.tm = 3; k.stun = .8; this.ev.push({ e: 'rise', x, y }); }
  }
  swarm(dt) { this.runT += dt; if ((this.swarmT -= dt) > 0 || this.husks.length >= 5 + this.d * .9) return; this.swarmT = this.d < 1 ? 5 : 2.6; this.spawn(1, (n, b) => n >= 9 && b >= 9); }
  pull(dt) { // each switch you throw stays thrown
    this.swP += dt / SWITCH * (this.fix > 1 ? 1.25 : 1);
    if (this.swP < 1) return;
    this.swP = 0; this.sw++; this.ev.push({ e: 'switch', n: this.sw, of: this.swN });
    if (this.sw < this.swN) return;
    const h = this.h, L = this.lord, lr = this.room(L.x, L.y), own = lr === this.box.room, len = q => this.at(this.toBox, q.fx.x, q.fx.y + 1);
    this.margin = Math.max(0, this.at(this.flow(h.x, h.y), L.x, L.y));
    // The light goes out from the box, room by room, and keeps his room for last.
    this.wave = [...this.rooms].sort((a, b) => (own ? 0 : (a.i === lr) - (b.i === lr)) || (b.i === this.box.room) - (a.i === this.box.room) || len(a) - len(b));
    this.phase = 'dawn'; this.pt = .45; this.dawnN = 0; this.crowd = this.husks.length; this.doing = null; this.busy = false;
    for (const k of this.husks) { k.st = 'cower'; k.mv = 0; k.bang = 0; }
    L.mv = 0; L.bang = 0;
    this.ev.push({ e: 'power' });
  }
  dawn(dt) {
    const h = this.h; h.mv = 0; h.safe = true; h.inv = 0; h.hit = h.tool = false; this.nb = null; this.fear = Math.max(0, this.fear - dt); this.follow(dt);
    if ((this.pt -= dt) > 0) return;
    if (this.wave.length) {
      const q = this.wave.shift(), n0 = this.husks.length; q.on = true; this.dawnN++; this.sweep();
      this.ev.push({ e: 'dawn', q, n: this.dawnN, of: this.rooms.length, got: n0 - this.husks.length });
      this.pt = this.wave.length ? Math.max(.2, 2.6 / this.rooms.length) : .8;
      return;
    }
    if (this.lord) { this.ev.push({ e: 'lordpop', x: this.lord.x, y: this.lord.y }); this.lord = null; this.pops++; this.pt = 1; return; }
    this.over = 1; this.ev.push({ e: 'end', win: 1 });
  }

  // ---------- the score ----------
  // Three goals that fit this very house: finish it, its own special one, and the photograph.
  goal() { const g = this.star(); return [g.text + (g.count ? ` (${g.count})` : ''), g.ok]; }
  star() { // text for the card, `now` for the little strip under the map, `lost` once it can no longer be had
    const n = this.nLodgers, T = this.twist, on = Math.max(this.chain, this.followers().length);
    if (T === 'flicker') return { icon: 'lamp', text: 'Let no more than 1 lamp go out', now: `${this.outs} out`, count: this.over ? `${this.outs || 'none'} did` : `${this.outs} so far`, ok: this.outs <= 1, lost: this.outs > 1 };
    if (T === 'landlord') return { icon: 'heart', text: 'The Landlord never touches you', now: this.lordHits ? 'touched' : 'so far', ok: !this.lordHits, lost: this.lordHits > 0 };
    if (T === 'mimic') return { icon: 'heart', text: 'Never get bitten by the furniture', now: this.bites ? 'bitten' : 'so far', ok: !this.bites, lost: this.bites > 0 };
    if (n) return { icon: 'crew', text: n > 1 ? `Bring ${n > 2 ? 'all ' + n : 'both'} lodgers in together` : 'Bring the lodger into the light', now: `${on}/${n}`, count: `${on} of ${n}`, ok: this.chain >= n, lost: this.phase !== 'search' && this.chain < n };
    return { icon: 'heart', text: 'Finish with 2 hearts or more', now: this.h.hp >= 2 ? '2+' : 'only 1', ok: this.h.hp >= 2 };
  }
  result() {
    const win = this.over > 0, g = this.goal(), steps = this.margin ?? 0, late = this.phase !== 'search', sec = Math.round(this.t);
    const facts = win ? [{ k: 'time', t: 'Time', v: sec, s: Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), low: 1 }, { k: 'close', t: 'He was', v: steps, s: steps + (steps === 1 ? ' step away' : ' steps away'), low: 1 }] : [];
    if (win && this.nLodgers) facts.push({ k: 'lodgers', t: 'Lodgers', v: this.saved });
    return {
      win, stars: win ? 1 + (g[1] ? 1 : 0) + (this.photo ? 1 : 0) : 0,
      crit: [[late && !win ? `Turn the lights back on (${this.sw || 0} of ${this.swN || 3} switches)` : `Light every room (${this.lit} of ${this.toLight + 1})`, win], g, ['Find the photograph', this.photo]],
      coins: 12 + this.toLight * 4 + this.coinsGot, bonus: win ? 4 + this.saved * 4 + (this.hits ? 0 : 5) : 0, crew: win ? Math.min(2, Math.ceil(this.saved / 2)) : 0,
      facts, pops: this.pops, hits: this.hits, rooms: this.toLight, photo: this.photo, why: this.why
    };
  }
}
