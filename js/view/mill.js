// The Mill on screen: a field at the top, your people on a low wall, and behind them the factory, a tilted tray you can nearly look
// straight down on. Goods go up, trouble comes down. The rules are in sim/mill.js; the thumb is in mill_hand.js.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, damp, look, callout, bossCard, drive } from './base.js';
import { MillSim, millBot, MACHINES, CREW, FOES, BOSSES, FIELD, FULL_TEMPO, DT, RUSH, SLIDE } from '../sim/mill.js';
import { alike, cellsOf, halted, places, turns, ways } from '../sim/mill_floor.js';
import { arrow, makes, called, grade } from '../sim/mill_data.js';
import { EDGE } from '../sim/mill_belt.js';
import { machineGeo, moverGeo, goodsGeo, iceGeo, lockGeo, gunnerGeo, gunGeo, COLOUR, boxOf } from './mill_models.js';
import { Hand, BIN } from './mill_hand.js';
import { husk, bossGeo } from './models.js';
import { scenery, scatter, Rng } from './props.js';
import { bake } from './fort_props.js';
import { COL } from '../core/fx.js';
import { clamp, back, hash } from '../core/rng.js';
import { view } from '../core/engine.js';
import { toyPic } from './thumb.js';
import { root, el } from '../ui/ui.js';
import { Band } from './mill_sound.js';
import { Teach } from './mill_teach.js';
import { lookOf, GROUND } from './mill_looks.js';
import { Turned } from './mill_turned.js';
import { TURNS } from '../sim/mill_turns.js';
import { Night } from './mill_night.js';
import { Lids } from './mill_lids.js';
import { Goods } from './mill_goods.js';
import { Hits } from './mill_hits.js';
import { outlook, preview } from '../sim/mill_waves.js';
import { reach } from '../sim/mill_reach.js';
import { columns, brief, doing, who, Drop, Fold, SIGN } from './mill_card.js';
import { spare, canRise, canScrap } from '../sim/mill_yard.js';
import { arrowGeo, crateGeo, barrelGeo, tinGeo, paperGeo, route } from './mill_arrow_models.js';

const FOV = 34, PITCH = 36 * Math.PI / 180, TILT = 36 * Math.PI / 180, TAN = Math.tan(FOV * Math.PI / 360);
const HUSK = { grunt: 0x8a3463, runner: 0xb0486f, shield: 0x5b3f7a, brute: 0x6b2447, tin: 0x8a3463, paper: 0xffd3df }, RED = 0xff7a9c, GOLD = 0xffcf4d, HOME = 0xe9d3b4;
const BUL = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 11c0-5 3-8 5-9 2 1 5 4 5 9z" fill="#e07a3e"/><path d="M7 11h10v9H7z" fill="#ffc23d"/><path d="M6 19h12v3H6z" fill="#c98413"/></svg>', HSK = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 22c0-7 3-20 8-20s8 13 8 20z" fill="#a8477a"/><circle cx="9.200" cy="10" r="2" fill="#2b1626"/><circle cx="14.800" cy="10" r="2" fill="#2b1626"/></svg>';
// What is special about a level, said once at its start.
const RULE = {
  pairs: ['Two of everything!', 'Drop one on the other: they join'], ab: ['', '', 2], // the line at the foot says it all
  scroll: ['It scrolls!', 'Now and then the floor slides down'], junk: ['They comment!', 'Swipe what they write off your floor'],
};
const PINK = .62; // paper shines by itself, so that it is as pink in the dark as in its picture
const GEO = { boss: f => bossGeo(f.b), tin: tinGeo, paper: paperGeo }, ONE = [[0, 0]], HOT = new T.Color(), HOT2 = new T.Color(0xff8a5c);
const V3 = new T.Vector3(), V4 = new T.Vector3(), RAY = new T.Ray(), INV = new T.Matrix4();

export class MillView extends View {
  constructor(o) {
    super(o, { fov: FOV, near: 27, far: 52, bits: 420, labels: 420 });
    const s = this.s = new MillSim({ ...o, lost: S.seen.mill_lost }); // how often in a row somebody has lost where the rules make allowances for it
    this.LK = lookOf(o.twist); this.look = { focus: .5, band: .5, soft: .3, blur: .25, vig: .22 };
    this.light({ size: 11, hemi: this.LK.hemi ?? this.R.hp }); this.eye = new T.PerspectiveCamera(FOV, 1, .5, 220);
    this.P = new Map(); this.sets = new Map();
    this.band = new Band(s);
    this.build(); this.layout();
    this.hand = new Hand(this); this.teach = new Teach(this);
    if (!s.first) { this.night = new Night(this); this.lids = new Lids(this); } // any of the big ones may turn up in any level after the first, with his line or with his pages
    this.gui();
    this.help = 'Drag machines onto the floor and tap to turn them. They work better when the right ones touch. Hold Rush for double speed, and let go before it bursts.';
  }
  blocked() {
    const s = this.s; // while the cards are up the floor can be looked at and changed, except in the first level
    return this.paused || this.ended || this.dead || !!s.over || (s.first && (this.choosing || !!s.offer)) || (window.__bot != null && window.__bot !== 0);
  }

  // ---------- where everything is on the screen, worked out from the screen itself ----------
  resize() { this.eye && this.layout(); }
  layout() {
    // the line of help sits in the foot, under the tray
    const W = view.w, H = view.h, f = this.s.floor, foot = Math.max(view.safe.b, 28), px = this.px = { foot, tray: H - foot - 104 };
    // a small floor leaves more for the fight. The counters are in the header, above the picture
    const cols = f.w + 2 * EDGE + .46, rows = f.h + 2 * EDGE + .46, sy = Math.sin(PITCH + TILT + .1), top = 6, room = (px.tray - 4 - top) - Math.max(H * (f.h < 5 ? .265 : .235), 170);
    px.cell = Math.min(f.h > 4 ? 54 : 60, (W - 10) / cols, room / rows / sy);
    const high = rows * px.cell * sy, y0 = px.tray - 4 - high;
    px.belt = y0 + .23 * px.cell * sy + 2; px.wall = y0 - 15;
    px.top = top;
    const e = this.eye; e.aspect = W / H;
    e.updateProjectionMatrix();
    const ndc = y => (1 - 2 * y / H) * TAN, unit = W / 6.5, aw = Math.atan(ndc(px.wall)), dep = PITCH - aw, zc = H / (2 * TAN * unit), D = zc / Math.cos(aw);
    e.position.set(0, D * Math.sin(dep), D * Math.cos(dep)); e.rotation.set(-PITCH, 0, 0);
    e.updateMatrixWorld();
    // the factory hangs a little in front of the wall, turned towards you
    const zb = zc * .97, scale = px.cell * zb * 2 * TAN / H, G = this.G;
    G.scale.setScalar(scale); G.rotation.x = TILT;
    V3.set(0, ndc(px.belt) * zb, -zb).applyMatrix4(e.matrixWorld);
    G.position.copy(V3).add(V4.set(0, 0, EDGE * scale).applyAxisAngle(new T.Vector3(1, 0, 0), TILT));
    G.updateMatrixWorld(true);
    this.scaleG = scale;
    px.cellY = Math.abs(this.toPx(0, f.h).y - this.toPx(0, 0).y) / f.h;
    const q = this.toGrid(W / 2, px.tray + 52); px.trayZ = q[1];
    this.shelf();
    px.bottom = this.toPx(0, f.h).y;
    this.camera.position.copy(e.position); this.camera.rotation.copy(e.rotation);
    this.rig.follow(0, 0, -1); this.dressFloor();
    root.style.setProperty('--foot', foot + 'px');
  }
  // The places of the tray. Three; if there have to be more, all of them get narrower, and nothing is out of sight.
  shelf() {
    const px = this.px, W = view.w, n = px.n = this.s.places(), w = px.sw = n > 3 ? 276 / n : 88, a = 8 + w / 2;
    px.slots = Array.from({ length: n }, (_, i) => this.toGrid(S.set.left ? W - a - i * w : a + i * w, px.tray + 50));
  }
  toPx(gx, gy, y = 0) {
    V3.set(gx - this.s.floor.w / 2, y, gy).applyMatrix4(this.G.matrixWorld).project(this.eye);
    return { x: (V3.x + 1) / 2 * view.w, y: (1 - V3.y) / 2 * view.h };
  }
  toGrid(px, py, y = 0) {
    // from a point on the screen to the floor, never through the shaking camera
    V3.set(px / view.w * 2 - 1, 1 - py / view.h * 2, .5).unproject(this.eye).sub(this.eye.position).normalize();
    INV.copy(this.G.matrixWorld).invert(); RAY.origin.copy(this.eye.position);
    RAY.direction.copy(V3); RAY.applyMatrix4(INV);
    const k = (y - RAY.origin.y) / RAY.direction.y;
    return [RAY.origin.x + RAY.direction.x * k + this.s.floor.w / 2, RAY.origin.z + RAY.direction.z * k];
  }
  world(gx, y, gy) { return V4.set(gx - this.s.floor.w / 2, y, gy).applyMatrix4(this.G.matrixWorld); }

  // ---------- what there is ----------
  build() {
    const sc = this.scene, R = this.R, G = this.G = new T.Group(), K = () => new Kit(), tint = { tint: 1, flat: 1 }, glow = { cast: false, mat: { glow: 1.1 } };
    sc.add(G); this.field();
    this.tiles = new Crowd(G, K().box(.93, .1, .93, C.white, { tint: 1, r: .07 }).geo(), 36, { cast: false, recv: true });
    this.slats = new Crowd(G, K().box(.4, .035, .07, C.white, tint).geo(), 90, { cast: false, recv: true });
    this.edge = new Crowd(G, K().box(1.07, .05, .085, C.white, tint).geo(), 90, glow);
    this.fillC = new Crowd(G, K().box(1, .03, 1, C.white, tint).geo(), 30, { cast: false, mat: { glow: 1, alpha: .4 } });
    this.chev = new Crowd(G, K().box(.2, .05, .075, C.white, { x: .05, z: .055, ry: .75, ...tint }).box(.2, .05, .075, C.white, { x: .05, z: -.055, ry: -.75, ...tint }).geo(), 140, glow);
    // All machines throw their shadows through these plain blocks: one draw call instead of one for each kind and size. Nobody sees the blocks.
    this.turned = new Turned(this); this.shade = new Crowd(G, K().box(.9, .42, .9, C.white, { y: .25, flat: 1 }).geo(), 110); this.shade.m.material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // its own: crowds share theirs
    this.goods = new Goods(this); this.strike = new Hits(this); this.crates = new Crowd(sc, crateGeo(), 40, { cast: false }); this.rolling = new Crowd(sc, barrelGeo(), 24); this.bags = new Crowd(sc, goodsGeo.shot(), 130, { cast: false });
    // people and husks stand on a plain dark disc: real shadows of a hundred of them would cost as much as all the rest
    this.discs = new Crowd(sc, K().add(new T.CircleGeometry(.5, 10), C.white, { rx: -Math.PI / 2, ...tint }).geo(), 220, { cast: false, mat: { glow: 1, alpha: .3 } });
    this.crewC = new Crowd(sc, gunnerGeo(), 16, { cast: false });
    this.guns = new Crowd(sc, gunGeo(), 16, { cast: false });
    this.plank = new Crowd(sc, K().box(.4, .62, .16, C.white, { y: .31, r: .05, tint: 1, shade: .2 }).geo(), 26, { recv: true });
    this.iceC = new Crowd(G, iceGeo(), 40, { cast: false, mat: { glow: .35, alpha: .62 } });
    this.lockC = new Crowd(G, lockGeo(), 8);
    this.lampC = new Crowd(G, K().ball(.085, C.white, { tint: 1, seg: 7, rows: 4 }).geo(), 40, glow);
    this.foes = {};
    this.shotsC = new Crowd(sc, K().box(.1, .1, .62, C.white, tint).geo(), 90, { cast: false, mat: { glow: 1.5 } });
    this.balls = new Crowd(sc, K().ball(.5, C.white, { tint: 1, seg: 14, rows: 10 }).geo(), 4);
  }
  field() {
    const sc = this.scene, R = this.R, k = new Kit(), r = new Rng(hash(this.o.seed + 'm'));
    const [land, road] = GROUND[this.o.region] || [R.land, R.landD];
    k.box(40, .1, 60, land, { y: -.05, z: -29.4, flat: 1 });
    k.box(6.3, .02, 60, road, { y: .005, z: -29.6, flat: 1 });
    for (let i = 0; i < 26; i++) {
      const x = r.r(-2.7, 2.7), z = -r.r(1, 17);
      k.cyl(r.r(.2, .5), r.r(.2, .5), .02, r.n() < .5 ? land : road, { x, z, y: .02, seg: 9 });
    }
    k.box(9, .5, 1.15, C.woodD, { y: -.26, z: .12, r: .04 });
    for (let i = -9; i <= 9; i++) k.box(.44, .06, 1.08, i % 2 ? C.wood : 0xb98250, { x: i * .47, z: .12, flat: 1 });
    const parts = [{ geo: k.geo() }];
    for (let i = 0; i < 3; i++) {
      const g = scenery(this.o.region ?? 0, i);
      for (const q of scatter(r, [16, 10, 20][i], (x, z) => Math.abs(x) > 3.6 && z < -1.2, 17)) parts.push({ geo: g, x: q.x, z: q.z, ry: q.r, s: q.s * [1.2, 1, 1][i] });
    }
    const m = this.land = new T.Mesh(bake(parts), toy());
    m.castShadow = m.receiveShadow = true; sc.add(m);
  }
  dressFloor() {
    // the board, the belt and the shelf: made again when the floor grows
    const f = this.s.floor, key = [f.w, f.h, view.w, view.h, this.px.n].join();
    if (key === this.floorKey) return; this.floorKey = key;
    const old = this.board;
    if (old) { this.G.remove(old); old.geometry.dispose(); }
    const k = new Kit(), K0 = this.LK, w = f.w, h = f.h, z = h / 2, e = EDGE; const D = h + 9;
    k.box(16, .3, D, K0.base, { y: -.42, z: D / 2 - e - .42, flat: 1 });
    k.box(w + 2 * e + .62, .2, h + 2 * e + .62, K0.frame, { y: -.22, z, r: .16 });
    k.box(w + .16, .06, h + .16, K0.in, { y: -.12, z, r: .05 });
    const belt = (W, D, x, zz) => k.box(W, .1, D, K0.belt, { x, y: -.1, z: zz, r: .02 });
    const L = w / 2 + e, b = .44; belt(b, h + 2 * e, -L, z);
    belt(b, h + 2 * e, L, z); belt(w + 2 * e, b, 0, -e);
    belt(w + 2 * e, b, 0, h + e);
    for (const x of [-L, L]) for (const zz of [-e, h + e]) k.cyl(.22, .22, .1, K0.belt, { x, y: -.1, z: zz, seg: 14 });
    for (const q of [-1, 1]) {
      k.box(.05, .1, h + 2 * e + .3, K0.trim, { x: q * (L + .26), y: -.06, z, r: .02 });
      k.box(w + 2 * e + .3, .1, .05, K0.trim, { y: -.06, z: q > 0 ? h + e + .26 : -e - .26, r: .02 });
    }
    for (const q of this.px.slots) {
      const s = (this.px.sw - 4) / this.px.cell, d = 84 / this.px.cell;
      k.box(s, .12, d * .98, K0.slot, { x: q[0] - w / 2, y: -.24, z: q[1], r: .12 });
      k.box(s * .88, .04, d * .86, K0.slotIn, { x: q[0] - w / 2, y: -.17, z: q[1], r: .1 });
    }
    const m = this.board = new T.Mesh(k.geo(), toy()); m.receiveShadow = true;
    this.G.add(m);
  }
  gui() {
    const h = this.hud(), s = this.s;
    h.box.classList.add('ml');
    this.warm = [...new Set(['crew', 'grease', ...s.L.makes, ...s.L.helps, ...(s.L.arrows || []), ...(s.L.grow ? ['grow'] : [])])];
    h.pill('w', 'wave', s.endless ? '1' : '1/' + s.waves.length);
    h.pill('s', 'shield', '100');
    h.p.s.e.insertAdjacentHTML('beforeend', s.endless ? '' : `<em>${s.L.keep || ''}</em>`);
    const d = this.duel = el('div', 'pill duel', `${BUL}<span><b class="you">0</b><small>${s.L.lines ? 'hit' : 'make'}</small></span><i>&lt;</i><span><b class="they">0</b><small>need</small></span>${HSK}`);
    h.box.append(d);
    this.youE = d.querySelector('.you');
    this.theyE = d.querySelector('.they');
    this.ofE = d.querySelector('small');
    this.signE = d.querySelector('i');
    h.gap();
    this.pauseBtn();
    const goals = s.result().crit.slice(1).map(c => '★ ' + c[0]).join('<br>');
    this.brief(this.o.name || 'The Mill', s.endless ? 'It ends when the wall does' : goals);
    if (s.ease < 1) this.teach.once('kind', 'Lighter waves this time. The stars <b>still count</b>', 7);
    const R = RULE[this.o.twist]; if (R && !R[2]) this.after(2.5, () => this.rule()); // what is special here, once the name is gone
  }
  hudNow() {
    const s = this.s, n = v => v < 9.95 ? v.toFixed(1).replace('.0', '') : Math.round(v) + '';
    this.h.set('w', Math.max(1, s.wave) + (s.endless ? '' : '/' + s.waves.length));
    this.h.set('s', String(Math.ceil(s.wall)), s.wall < this.wallWas);
    this.wallWas = s.wall;
    this.h.p.s.e.classList.toggle('lost', s.low < (s.L.keep || 50));
    // what is really fired, not what the floor could make: if the gunners are too few, it says so under the number
    // with lines: against the sort that this floor finds hardest, the same number as on the card
    const has = s.fired(), of = s.L.lines ? 'hit' : has.hands ? 'of ' + n(s.made()) : 'make', L = this.shown;
    // The two numbers and the sign between them are read off together, once a second in a wave and at once when the floor is changed, so
    // that the sign never says anything else than the numbers beside it and still does not flicker.
    // When the last one has fallen they stay as they are until the cards come: the next wave is measured against somebody else.
    if (!L || (s.phase !== 'rest' && (s.phase !== 'wave' || s.edits !== L.edits || this.time - L.at > 1))) this.shown = { at: this.time, edits: s.edits, you: n(s.tops()), they: n(s.need()) };
    const { you, they } = this.shown, sure = s.L.lines ? grade(+you, +they) : '', short = +you < +they, sign = short ? '<' : sure === 'close' ? '≈' : +you > +they ? '>' : '=';
    if (of !== this.ofT) { this.ofE.textContent = this.ofT = of; this.duel.classList.toggle('hands', !!has.hands); }
    // with lines the husk beside it is the one that your floor finds hardest just now
    if (s.L.lines) { const t = s.worst?.k || 'grunt', turn = s.worst?.turn || ''; if (t + turn !== this.sortT && this.shown.at === this.time) { this.sortT = t + turn; this.duel.querySelector('svg:last-child').outerHTML = who(t, 22, turn); this.bump(this.duel.querySelector('svg:last-child')); } }
    if (you !== this.youT) { this.youE.textContent = this.youT = you; this.bump(this.youE); }
    if (they !== this.theyT) this.theyE.textContent = this.theyT = they;
    this.duel.classList.toggle('covered', s.L.lines && s.covered());
    this.coming();
    if (sign !== this.signT) { // the sign between the two says it: too little, or enough
      this.isShort = short; this.signE.textContent = this.signT = sign;
      this.duel.classList.toggle('short', short); this.duel.classList.toggle('close', sure === 'close');
    }
  }
  // In a wave: who comes after those on the street, in their order, and whether the floor is up to them as it lies.
  coming() {
    const s = this.s, L = s.L.lines && s.phase === 'wave' && !s.night && !s.over ? s.later().slice(0, 4) : [], need = +this.shown.they, key = L.map(q => q.k + grade(q.hit, need)).join(); if (key === this.comeKey) return;
    this.comeKey = key; if (!L.length) { this.comeE?.remove(); this.comeE = null; return; } if (!this.comeE) { this.comeE = el('div', 'mcome live'); root.append(this.comeE); }
    this.comeE.innerHTML = '<small>then</small>' + L.map(q => [q, grade(q.hit, need)]).map(([q, g]) => `<i class="${SIGN[g][0]}">${who(q.k, 19, q.turn)}<b>${g === 'green' ? '✓' : g}</b></i>`).join('');
  }
  bump(e) {
    e.classList.remove('hop'); void e.offsetWidth;
    e.classList.add('hop');
  }

  // ---------- machines on the floor ----------
  set(p) {
    // one instanced crowd for each kind, size and shape
    const k = p.k + p.lv + (p.cut ? p.c.join('_') : ''); let q = this.sets.get(k);
    if (!q) {
      if (arrow(p.k)) q = { body: new Crowd(this.G, arrowGeo(p.k, p.lv), 8, { cast: false }) }; // all in one piece: draw calls are dear
      else q = { body: new Crowd(this.G, machineGeo(p.k, p.c, p.lv), 6, { cast: false }), mover: new Crowd(this.G, moverGeo(p.k, p.c, p.lv), 6, { cast: false }) };
      this.sets.set(k, q);
    }
    return q;
  }
  where(p) {
    // where a machine belongs right now, in floor coordinates
    const c = cellsOf(p), H = this.hand;
    if (H?.held === p) {
      const g = this.toGrid(H.cx, H.cy - H.high, .95); return { x: g[0], z: g[1], y: .95, s: .93 };
    }
    const out = H?.held && H.plan?.moves.find(v => v.p === p); // it is about to make room: it lifts and leans that way before you let go
    if (out) {
      const to = out.at === 'floor' ? { x: out.x + c.w / 2, z: out.y + c.h / 2 } : { x: this.px.slots[1][0], z: this.px.slots[1][1] }, k = out.at === 'floor' ? .45 : .22;
      const x = p.x + c.w / 2, z = p.y + c.h / 2;
      return { x: x + (to.x - x) * k, z: z + (to.z - z) * k, y: .7 + .08 * Math.sin(this.time * 14), s: .9 };
    }
    if (p.at === 'tray') {
      const q = this.px.slots[Math.max(0, Math.min(p.slot, this.px.n - 1))], b = Math.max(c.w, c.h);
      return { x: q[0], z: q[1], y: 0, s: Math.min(.6, (this.px.sw - 18) / this.px.cell / c.w, 70 / this.px.cell / b) };
    }
    const u = this.night?.pulled(p) || 0; // on his line: it comes loose, little by little
    return { x: p.x + c.w / 2, z: p.y + c.h / 2 - u * .5, y: u && .12 + u * .7, s: 1 };
  }
  disp(p) {
    let d = this.P.get(p.id);
    if (!d) {
      const w = this.where(p);
      d = { x: w.x, y: 5, z: w.z, s: w.s, r: -p.r * Math.PI / 2, sq: 0, vy: 0, wob: 0, glow: 0, hit: 0 };
      this.P.set(p.id, d);
    }
    return d;
  }
  onScreen(p) { const w = this.where(p); return this.toPx(w.x, w.z, .2); }
  // Where a thumb takes hold of it: on one of its own squares. The middle of a bent one often belongs to its neighbour.
  hold(p) {
    if (p.at !== 'floor') return this.onScreen(p); const c = cellsOf(p); let b = null;
    for (const [x, y] of c) { const d = Math.hypot(x + .5 - c.w / 2, y + .5 - c.h / 2); if (!b || d < b.d) b = { d, x, y }; }
    return this.toPx(p.x + b.x + .5, p.y + b.y + .5, .2);
  }
  under(x, y) {
    // the machine under the thumb, or the nearest one within reach of it
    const g = this.toGrid(x, y, .25), f = this.s.floor; let b = null, bs = .72;
    for (const p of f.p) {
      if (p.at === 'tray') {
        const q = this.px.slots[p.slot], k = this.px.cell;
        if (q && Math.abs(g[0] - q[0]) * k < this.px.sw / 2 && Math.abs(g[1] - q[1]) * k < 48) return p;
        continue;
      }
      if (p.at === 'floor') for (const [a, c] of cellsOf(p)) {
        const d = Math.max(Math.abs(g[0] - p.x - a - .5), Math.abs(g[1] - p.y - c - .5));
        if (d < .5) return p;
        if (d < bs) { bs = d; b = p; }
      }
    }
    return b;
  }
  // On a free square of the place that something has just been moved away from? Not within the outline of the machine itself: that touch is for it.
  overHome(x, y) {
    const h = this.s.home(), g = h && this.toGrid(x, y), a = h && Math.floor(g[0]), b = h && Math.floor(g[1]), f = this.s.floor;
    if (!h) return false; const c = cellsOf(h.p); if (h.p.at === 'floor' && a >= h.p.x && b >= h.p.y && a < h.p.x + c.w && b < h.p.y + c.h) return false;
    return a >= 0 && b >= 0 && a < f.w && b < f.h && h.c.some(([u, v]) => h.x + u === a && h.y + v === b) && !f.map()[b * f.w + a];
  }
  // Its twin right under it, on the floor or in the tray: then they join.
  twin(p, cx, cy) {
    const f = this.s.floor; if (!f.merge) return null;
    let b = null, bs = .7;
    for (const q of f.p) if (q !== p && q.at !== 'hand' && alike(p, q)) {
      const o = this.onScreen(q), d = Math.hypot(o.x - cx, o.y - cy) / this.px.cell * (q.at === 'tray' ? 1.1 : 1);
      if (d < bs) { bs = d; b = q; }
    }
    return b;
  }
  pressed(p) { this.topAt = this.s.tops();
    const d = this.disp(p); this.beforeLift = this.s.st.total; this.wasThen = this.s.st;
    this.teach.touched(p); d.sq = .6;
    d.hit = .5; sfx('tap', { vol: .25, rate: 1.2 });
  }
  released() { this.teach.let(); }
  lifted(p) {
    const d = this.disp(p); d.sq = -.5;
    this.liftWas = this.s.floor.w ? this.beforeLift ?? this.s.st.total : 0;
    sfx('snap', { vol: .35, rate: 1.5 });
  }
  aimed(n, was) { if (n) sfx('tap', { vol: .2, rate: n.type === 'free' ? 1.7 : 1.3, gap: .05 }); }
  tapped(p) { this.s.turn(p.id); }
  // as it is turned now
  fitsNow(p) {
    const m = this.s.floor.map(), c = cellsOf(p);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (this.s.floor.clear(m, c, x, y)) return true;
    return false;
  }
  turnHeld() {
    const p = this.hand.held; if (!p) return;
    p.r = (p.r + 1) % ways(p).length; this.hand.plan = null;
    this.hand.aim(0); sfx('flip', { vol: .4, rate: 1.3 });
  }

  // Something a little later, in the time of the picture, so that a pause holds it back too.
  after(sec, f) { (this.later ||= []).push([sec, f]); }
  soon(dt) {
    const L = this.later;
    if (L) for (const q of L.slice()) if ((q[0] -= dt) <= 0) { L.splice(L.indexOf(q), 1); q[1](); }
  }

  // ---------- every frame ----------
  update(dt) {
    const s = this.s, k = this.tick(dt), bot = window.__bot != null && window.__bot !== 0;
    input.mode = 'tap';
    this.hand.update(!this.paused && (s.offer || s.phase === 'plan' || this.time < this.stillT) ? dt : k); // the thumb goes on while time stands still
    if (this.ended && this.h.ab) { this.h.ab.remove(); this.h.ab = null; input.act = false; }
    if (k > 0 && !this.ended) {
      if (bot) millBot(s, window.__bot, k, window.__style);
      this.button(bot);
      s.pace = Math.min(4, dt / k); // the picture may run slowly, a held thumb does not
      s.update(k * this.band.lock());
    }
    if (s.places() !== this.px.n) { this.shelf(); this.dressFloor(); } // before anything is told about a machine in a new place
    if (s.ev.length) {
      const ev = s.ev.slice(); s.ev.length = 0;
      for (const e of ev) this.event(e);
    }
    // the pictures on the cards are taken once: one at a time in the first seconds, and not all three when the cards fly in
    if (this.warm.length && !this.paused && this.time > .5 && this.time > (this.warmT || 0)) { this.warmT = this.time + .35; toyPic('mill_' + this.warm.pop()); }
    this.soon(this.paused ? 0 : dt);
    this.offerCards(); this.addUp(k); this.risers();
    this.teach.update(dt);
    this.band.update();
    if ((this.hudT = (this.hudT || 0) - dt) <= 0) {
      this.hudT = .12; this.hudNow();
      this.shouting = !!root.querySelector('.callout,.bossin');
    }
    this.camera.position.copy(this.eye.position);
    this.camera.rotation.copy(this.eye.rotation);
    this.draw(dt, k);
    this.fx(dt);
  }
  // The one button. It is not there until it means something.
  button(bot) {
    const s = this.s, plan = s.phase === 'plan' && !s.over, on = s.offer ? false : plan ? s.ready() : s.rushOn() && s.phase !== 'wait' && !s.over;
    if (on && !this.h.ab) {
      const b = this.h.action(plan ? 'Go' : 'Rush', input);
      b.classList.add('mrush', 'arrive');
      input.act = false;
      sfx('charge', { vol: .4 });
    }
    if (!on && this.h.ab) { this.h.ab.remove(); this.h.ab = null; }
    if (!on) return;
    const b = this.h.ab, hot = s.heat >= RUSH.gold, fresh = input.actHit || (input.act && !this.actWas); this.actWas = input.act; // a quick tap may be over before the next picture
    if (fresh && !plan && s.cool > .3 && !bot) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); sfx('snap', { vol: .5, rate: .6 }); } // not yet: it shakes its head
    b.classList.toggle('go', plan); if (!plan) b.classList.remove('bin');
    if (plan) {
      // the same button says Go while time stands still. Only a new press counts, and that press does not go on as a Rush
      // While a machine is held it is the place for scrap. Otherwise it says what is still open: only machines that do have a place, or
      // that this floor is too weak
      if (this.edSpare !== s.edits) { this.edSpare = s.edits; this.nSpare = spare(s).length; this.sure = s.L.lines ? outlook(s)[0] : null; }
      const p = this.hand.held, bin = p && canScrap(s, p), left = this.nSpare; b.classList.toggle('bin', !!p);
      this.h.act(p ? (bin ? 'Scrap<small>hold here</small>' : 'Keep<small>your only one</small>') : `Go<small>${left ? left + ' not placed' : this.sure && this.sure.state !== 'green' ? verdict(this.sure) : 'wave ' + (s.wave + 1)}</small>`);
      b.classList.remove('going', 'hot', 'rest', 'brim'); b.style.setProperty('--m', bin ? Math.min(1, this.hand.bin / BIN) : 0); b.style.setProperty('--b', 0);
      if (fresh && !bot && s.go()) { this.pressed0 = true; sfx('horn', { vol: .5 }); } return;
    }
    if (!input.act) this.pressed0 = false;
    if (!bot) s.rush(!!input.act && !this.pressed0);
    b.style.setProperty('--m', s.rushing ? Math.min(1, s.heat / RUSH.blow) : s.cool > 0 ? 1 - s.cool / (s.coolOf || RUSH.cool) : 0);
    b.classList.toggle('going', s.rushing);
    b.classList.toggle('hot', s.rushing && hot);
    b.classList.toggle('rest', !s.rushing && s.cool > 0);
    // it fills up like the belt does, and says how hard it would hit now: a full belt is worth waiting for
    const full = s.belt.count() / s.belt.n;
    // calm enough to read; while it is held it counts along, because what stands there when it is let go is what lands
    if (this.time > (this.hitT || 0) || this.hits == null) { const h = s.rushing; this.hitT = this.time + (h ? 0 : .3); const hit = s.promise(); if (this.hits == null || Math.abs(hit - this.hits) > this.hits * (h ? .03 : .07) + .4) this.hits = hit; }
    const n = round(this.hits), says = n ? 'hits ' + n : 'nobody near';
    b.style.setProperty('--b', full.toFixed(2)); b.classList.toggle('brim', !s.rushing && !s.cool && full > .8);
    // a comment on a machine that matters: the Rush is worth little as long as it lies there, and the button is the place to say so
    const poor = s.L.lines && !s.night && s.covered() && s.shot(1) < .6 * s.shot(1, s.bare().goods); b.classList.toggle('poor', !!poor && !s.rushing && !s.cool);
    this.h.act(s.rushing ? `${hot ? 'Let go!' : 'Hold'}<small>${says}</small>` : s.cool > 0 ? `Rush<small>in ${Math.ceil(s.cool)}</small>` : `Rush<small>${poor ? says.replace('hits', 'only') : says}</small>`);
    if (s.rushing) this.band.hold(s.heat, RUSH); else if (this.band.bell || this.band.pot) this.band.letGo();
  }
  // The cards stand at the top, so that the floor they are meant for stays in sight. Each shows its shape in squares.
  offerCards() {
    const s = this.s, o = s.offer;
    this.ask(s);
    this.veil?.classList.toggle('held', !!this.hand.held);
    if (o && this.h.ab) { this.h.ab.remove(); this.h.ab = null; input.act = false; } // nothing to press but the cards
    if (o && this.veil?.isConnected && s.edits !== this.looked) { // the floor was changed under the cards: they count along
      this.looked = s.edits; if (o.look) this.above(o); else { const w = this.veil.querySelector('.psub'); if (w) w.innerHTML = preview(s); }
      this.promise(o);
    }
    else if (o && this.work?.length && this.veil?.isConnected && !this.hand.held) this.think(o);
    const v = o && root.querySelector('.veil.pick:not(.ml)');
    if (!v) return;
    this.looked = s.edits; this.veil = v; if (!s.first) this.promise(o); v.classList.add('ml'); if (!s.first) this.peek(v); if (o.look) this.above(o);
    v.querySelectorAll('.pcard').forEach((b, i) => {
      // The choice counts at once, while the cards are still closing: whoever reaches for the new machine straight away gets it.
      b.addEventListener('click', () => {
        if (!b.classList.contains('taken') || s.offer !== o) return;
        v.style.pointerEvents = 'none'; v.querySelectorAll('*').forEach(q => q.style.pointerEvents = 'none');
        this.choosing = false; s.take(i);
      });
      const k = o.options[i].do?.machine, n = o.options[i].do?.n || 1;
      if (k) b.querySelector('span').insertAdjacentHTML('beforebegin', '<div class="shps">' + shapePic(k, n > 1 ? .7 : 1).repeat(n) + '</div>');
    });
  }

  // What stands over the cards. It opens and closes with a tap, and stays the way it was left.
  above(o) {
    const s = this.s, look = outlook(s), night = !!look[0]?.night; let e = this.veil.querySelector('.mws');
    if (!e) { e = el('div', 'mws on'); this.veil.querySelector('h2').after(e); e.onclick = () => { sfx('tap'); this.table = !this.table; this.above(o); }; }
    e.classList.toggle('brief', !this.table); e.innerHTML = this.table ? columns(look) : brief(look, night);
  }
  // What each card is worth with a few moves. The deal has worked it out already; if the floor was changed under the cards it is done
  // again, a few milliseconds in every picture. The mark that it joins something stays only where that is the best use of it.
  promise(o) {
    const s = this.s; this.work = o.options.filter(q => q.reach?.laid !== s.laid).map(q => [q, reach(s, q)]); this.tell(o);
  }
  think(o) {
    const t = performance.now(); while (this.work.length && performance.now() - t < 4) { const [q, g] = this.work[0], r = g.next(); if (r.done) { q.reach = r.value; this.work.shift(); } }
    if (!this.work.length) this.tell(o);
  }
  tell(o) {
    this.veil.querySelectorAll('.pcard').forEach((b, i) => {
      const c = o.options[i], t = doing(c, c.reach); let q = b.querySelector('.does'); if (!q) b.append(q = el('div', this.s.L.lines ? 'does both' : 'does')); // room for all that may come to stand there
      if (q.innerHTML !== t) q.innerHTML = t; b.classList.toggle('tagged', !!c.tag && (!c.do.machine || !!c.reach?.joins));
    });
  }
  on_took(e) { this.teach.follow(e.o.reach); }
  // The floor under the cards can be used. Where they lie over it, one tap folds them away, another one brings them back.
  peek(v) {
    v.classList.add('open'); const b = el('button', 'peek on', 'Floor'); v.querySelector('.picks').append(b);
    b.onclick = () => { sfx('tap'); b.textContent = v.classList.toggle('away') ? 'Cards' : 'Floor'; };
  }
  on_plan(e) {
    if (e.w > 1) this.teach.once('plan', 'Time stands still until you press <b>Go</b>', 6);
  }

  // ---------- what just happened ----------
  event(e) { const f = this['on_' + e.e]; if (f) f.call(this, e); }
  on_deliver(e) {
    const d = this.disp(e.p), a = this.lone; this.teach.arrived(e.p);
    sfx('door_shut', { vol: .5, rate: 1.4 });
    if (!this.s.L.pairs) return;
    // two of everything: the second one of a pair comes down a moment after the first, and the two greet each other
    this.lone = a && a.k === e.p.k && this.s.t - a.born < .1 ? null : e.p;
    if (!this.lone) { d.y = 9; this.twins = { a, b: e.p, t: 1.6 }; }
  }
  // Both hop, and a word over them. The first time it is a real announcement.
  greet(dt) {
    const w = this.twins, f = this.s.floor; if (!w) return;
    if (!f.p.includes(w.a) || !f.p.includes(w.b)) return this.twins = null;
    const both = w.a.at === 'tray' && w.b.at === 'tray';
    if (w.t === 1.6) {
      if (both && this.disp(w.b).y > .1) return; // still falling
      this.disp(w.a).sq = this.disp(w.b).sq = 1.3; sfx('merge', { vol: .35, rate: 1.4 });
      if (alike(w.a, w.b) && !S.seen.mill_twins && this.s.phase !== 'wait') { S.seen.mill_twins = 1; callout('And its twin!', 'Join them, or keep them apart', 'prize'); }
    }
    if ((w.t -= dt) <= 0) return this.twins = null;
    if (!both) return;
    const a = this.onScreen(w.a), b = this.onScreen(w.b), g = this.toGrid((a.x + b.x) / 2, this.px.tray + 84, .3), at = this.world(g[0], .3, g[1]);
    this.labels.text('a pair', at.x, at.y, at.z, .4, GOLD, Math.min(1, w.t * 3));
  }
  on_place(e) {
    const p = e.p, d = this.disp(p), at = this.centre(p, .3);
    d.sq = 1;
    this.band.put(e.links > 0 ? 1 + e.links : 0);
    this.bits.burst(at.x, at.y, at.z, 0xd8b48a, 10, { v: 2.6, up: 2.2, s: .6, life: .45, floor: -99 });
    for (const m of e.moves || []) this.disp(m.p).sq = -.4;
    if (!e.same) this.teach.placed(e);
  }
  on_merge(e) {
    const at = this.centre(e.p, .5);
    this.disp(e.p).sq = 1.4;
    sfx('merge');
    this.punch(.3);
    this.bits.burst(at.x, at.y, at.z, C.gold, 26, { glow: .8, floor: -99 });
    const name = MACHINES[e.p.k].n + ' ' + e.p.lv;
    const busy = !!root.querySelector('.bossin'); // the boss is being announced: then a line at the foot has to do
    if (e.out && busy) this.teach.once('miss', `<b>${name}</b> is another shape. Make room for it`, 3); else if (e.out) callout(name + '!', 'Another shape. Make room for it', 'bad'); else if (this.teach.joined || busy) this.labels.pop(name, at.x, at.y + .5, at.z, GOLD, .5, { life: 1, up: .5 }); else callout(name + '!', 'two became one, and stronger', 'prize');
    this.teach.merged(e);
  }
  on_undo(e) { this.disp(e.p).sq = .9; sfx('flip', { vol: .5, rate: .7 }); }
  on_back() { sfx('back', { vol: .5 }); }
  overBin(x, y) {
    if (this.s.phase !== 'plan' || !this.h.ab) return false; const r = this.h.ab.getBoundingClientRect(), g = this.hand.cv.getBoundingClientRect();
    return Math.hypot(x + g.left - r.left - r.width / 2, y + g.top - r.top - r.height / 2) < r.width / 2 + 8;
  }
  whyKeep(p) { return canScrap(this.s, p) ? 'Hold it there a moment longer: then it is <b>scrap</b>' : `Your only one. <b>Keep it</b>`; }
  on_scrap(e) { sfx('mill_burst', { vol: .4, rate: 1.3 }); this.teach.once('scrap', 'Its scrap lies <b>on the belt</b>: a bigger Rush', 4); }
  on_rise() { sfx('flip', { vol: .5, rate: 1.2 }); }
  // One tap, and everything goes up a row: before a floor that slides.
  // The same place offers to get back what was scrapped, for as long as time stands still.
  risers() {
    const s = this.s, bin = s.phase === 'plan' && !this.hand.held ? s.binned : null; if (!bin || this.binB?.of !== bin) { this.binB?.remove(); this.binB = null; }
    if (bin && !this.binB) { const b = this.binB = this.small(bin.join ? 'BACK' : 'get it back', () => s.unscrap()); b.of = bin; b.classList.add('back'); }
    // the number of the card that was taken, or that this floor is too weak: a tap, and the hand shows how
    const how = bin || this.hand.held || this.paused || this.ended || this.veil?.isConnected ? '' : this.teach.how(); if (how !== this.howT) { this.howT = how; this.howB?.remove(); this.howB = how ? this.small(how, () => this.teach.call()) : null; }
    const on = !bin && !!s.L.scroll && !this.ended && !this.veil?.isConnected && (s.phase === 'plan' ? s.L.scroll[s.wave] : s.slideT < 12) && !this.hand.held && canRise(s); if (!on) { this.upB?.remove(); this.upB = null; return; }
    this.upB ||= this.small('▲ all up', () => s.rise()); this.upB.style[S.set.left ? 'left' : 'right'] = this.howB ? this.howB.offsetWidth + 18 + 'px' : ''; // both may be wanted at once
  }
  small(text, f) {
    const b = el('button', 'mup on live', text); root.append(b); b.style.top = this.px.tray - 44 + 'px'; if (S.set.left) b.classList.add('left');
    b.onclick = () => { f(); this.teach.touched(null); }; return b;
  }
  // The one of its kind that p hovers over, its twin before any other.
  kin(p, over) {
    const f = this.s.floor, m = f.map(p), on = cellsOf(p).map(([a, b]) => m[(over[1] + b) * f.w + over[0] + a]).filter(q => q?.k === p.k);
    return on.find(q => alike(p, q)) || on[0];
  }
  // What p and its twin q would become, lying where it comes closest to having a place.
  bigger(p, q) {
    const f = this.s.floor; if (!q || !f.merge || !alike(p, q)) return null; const b = f.nearly(p, q);
    return b && { t: 4, k: q.k, lv: q.lv + 1, c: b.c, x: b.x, y: b.y, r: b.r, id: q.id };
  }
  // Why not? There are four answers, and each has words of its own: beside the floor, two that do not join, the bigger one has no room,
  // or simply no room.
  whyNot(p, over) {
    this.wish = null; if (!over) return 'Missed. Let go <b>over the floor</b>';
    const f = this.s.floor, n = q => MACHINES[q.k].n + ' ' + q.lv, q = this.kin(p, over), same = q && f.merge && q.k !== 'grease';
    if (q?.k === 'grease') return '<b>Grease</b> does not join. It wants a square of its own';
    if (this.wish = this.bigger(p, q)) return `<b>${n(this.wish)}</b> needs all of the red squares`;
    if (this.s.plan(over[0], over[1], null, true)?.type === 'swap') return '<b>Hold it there</b> a moment: the others move over';
    if (same && q.lv === p.lv) return `<b>${n(q)}</b> does not get any bigger`;
    if (same) return `<b>${n(p)}</b> and <b>${n(q)}</b> do not join. Only two alike`;
    return ways(p).length > 1 ? '<b>No room there.</b> Tap it to turn it' : '<b>No room there.</b> Try another place';
  }
  // It was let go where it cannot lie: it shakes its head where it belongs, and one line says why.
  missed(p, why) {
    this.ghost = this.wish; this.wish = null; // what it wanted to become stays drawn for a moment
    this.disp(p).wob = 1.4; sfx('snap', { vol: .5, rate: .6 });
    this.teach.once('miss', why, 2.6);
  }
  on_sharp(e) {
    if (!e.p) return; const a = this.centre(e.p, .7); this.disp(e.p).sq = 1.2; sfx('merge', { rate: 1.2 });
    this.bits.burst(a.x, a.y, a.z, C.gold, 22, { glow: .8, floor: -99 }); this.labels.pop('Sharper', a.x, a.y + .4, a.z, GOLD, .5, { life: 1.1, up: .5 });
  }
  on_stow() { sfx('snap', { vol: .5, rate: .8 }); }
  on_into(e) { this.goods.into(e); if (arrow(e.p.k)) this.disp(e.p).kick = 1; }
  on_pass(e) { this.disp(e.p).kick = 1; this.band.help(e.p.k, this.s.now); }
  on_turn(e) {
    if (e.p.at === 'floor' && (arrow(e.p.k) || makes(e.p.k))) this.turnShow = { p: e.p, t: 1.8 };
    this.teach.turned(e.p); this.disp(e.p).sq = .5; sfx('flip', { vol: .5 }); }
  on_stuck(e) {
    this.disp(e.p).wob = 1; sfx('snap', { vol: .4, rate: .7 });
    this.teach.once('stuck', 'No room to turn it there. Lift it first', 3);
  }
  on_round(e) { this.disp(e.p).wob = .6; }
  on_make(e) {
    const s = this.s, p = e.p, d = this.disp(p), same = s.floor.on().filter(q => q.k === p.k);
    d.kick = 1;
    this.band.make(p, e.i, same.indexOf(p), s.surge > 0);
    for (const l of s.st.links) if (l.to === p) {
      this.disp(l.from).kick = 1; this.band.help(l.from.k, e.i);
    }
  }
  on_pick(e) { e.c.nod = 1; this.band.pick(e.c.bag.length); }
  on_empty(e) { e.c.shrug = 1; this.teach.empty(); }
  on_armed(e) {
    e.c.jump = 1;
    if (this.s.volley > 0) this.band.loadUp(this.loaded = (this.loaded || 0) + 1);
  }
  on_shot(e) {
    const c = e.c, n = this.s.crew.length;
    c.kick = 1;
    this.band.shot(e.i, e.big, n);
    this.bits.burst(c.x - .1, .62, this.crewZ(c) - .75, 0xffe08a, 2, { v: 1.2, up: .6, s: .7, life: .13, glow: 1, g: 0 });
  }
  on_tick(e) { this.strike.tick(e); }
  // One big hit has a number of its own. Everything small, and what burns, is added up: one number for the boss and one for the group,
  // once a second, in the middle of them.
  on_hit(e) {
    const f = e.f, him = f.k === 'boss';
    if (e.big || e.d > f.max * .3) return this.labels.pop('-' + Math.max(1, Math.round(e.d)), f.x, f.s * 1.05 + .4, -f.y, COL.good, him ? .6 : .42, { up: .8, life: .6, jit: 1 });
    if (!him && this.s.boss?.hp > 0) return; // while he is there every small number is his: his own must not seem to stand still
    const q = (this.sums ||= {})[him ? 'him' : 'all'] ||= { d: 0, x: 0, y: 0, z: 0, t: 1 };
    q.d += e.d; q.x += f.x * e.d; q.y += f.y * e.d; q.z = f.s;
  }
  addUp(dt) {
    for (const k in this.sums) {
      const q = this.sums[k]; if ((q.t -= dt) > 0) continue;
      if (q.d >= .5) this.labels.pop('-' + Math.round(q.d), q.x / q.d, q.z * 1.05 + .5, -q.y / q.d, COL.good, k === 'him' ? .56 : .5, { up: .7, life: .9 }); delete this.sums[k];
    }
  }
  on_pop(e) {
    const big = e.k === 'boss' ? 8 : e.k === 'brute' ? 18 : 7;
    this.bits.burst(e.x, .5, -e.y, HUSK[e.k] || C.plum, big, { v: e.k === 'boss' ? 8 : 3.2, up: 4.4, s: e.k === 'boss' ? 1.6 : .85 });
    sfx('husk_pop', { vol: e.last ? .25 : .5, gap: .035, vary: .2, rate: 1 + Math.min(.6, (this.run = (this.run || 0) + 1) * .012) });
    if (e.k === 'brute') this.shake.add(.18);
    if (e.k === 'boss') {
      this.dying = { x: e.x, y: e.y, s: e.f.s, t: 0, k: 'boss' + e.f.b }; this.slow = 1.1;
      this.shake.add(.5); sfx('boss_roar', { rate: .7 });
    }
  }
  on_knock(e) {
    this.shake.add(e.d > 4 ? .3 : .1);
    sfx('door_bang', { vol: e.d > 4 ? .8 : .35, gap: .12 });
    // many small knocks are one number, and none of them is a nought
    if ((this.knocks = (this.knocks || 0) + e.d) >= .6 && this.time > (this.knockT || 0)) { this.labels.pop('-' + Math.max(1, Math.round(this.knocks)), e.f.x, 1.1, -.7, COL.bad, .5, { life: .6 }); this.knocks = 0; this.knockT = this.time + .12; }
    this.bits.burst(e.f.x, .5, -.8, C.wood, 3, { v: 2, up: 2.5, s: .6 });
    this.jolt = 1; this.joltX = e.f.x;
    this.hurtFx = Math.min(.45, this.hurtFx + .06);
  }
  rule() { const [a, b] = RULE[this.o.twist]; if (this.ended) return; if (a) callout(a, b, 'prize rule'); if (this.o.twist === 'ab') this.teach.once('ab', 'Big shots for <b>armour</b>, small ones for <b>paper</b>', 7); } // the shout is short, so the foot says what it means
  on_wave(e) {
    if (this.teach.line?.key === 'plan') this.teach.line = null; // time does not stand still any more
    this.run = 0; if (RULE[this.o.twist]?.[2] === e.w) this.after(1.5, () => this.rule()); // some rules are only about somebody who is not there yet
    const turn = TURNS[this.s.waves[e.w - 1]?.turn], say = turn && `${turn.n}: ${turn.t}`;
    if (e.w > 1 && !e.last && !e.boss) { big('Wave ' + e.w, say || (this.s.endless ? '' : 'of ' + e.of)); sfx('horn', { vol: .6 }); }
    else if (turn) this.after(3.4, () => callout(turn.n, turn.t));
  }
  on_clear(e) {
    if (!e.grow && !root.querySelector('.bossin')) callout('Clear!', '', 'prize'); sfx('confirm');
  }

  // ---------- the button ----------
  on_rush() { sfx('charge', { rate: 1.3, vol: .6 }); }
  on_puff() { sfx('back', { vol: .3, rate: .7 }); }
  on_big(e) {
    if (this.hits && Math.abs(e.pow - this.hits) < this.hits * .1) e.pow = this.hits; // the number that stood on the button a moment ago, as long as it is true
    this.band.boom(e.gold, e.load);
    this.shake.add(e.gold ? .5 : .25);
    this.punch(e.gold ? .5 : .2);
    this.bits.burst(0, .8, -1.1, e.gold ? C.gold : 0xd9cfc0, e.gold ? 26 : 12, { v: 3, up: 2, glow: e.gold ? 1 : 0, s: 1.1, vz: -4 });
    this.byRush(e.poor ? 'Covered: only ' + round(e.pow) : e.gold ? (round(e.pow) ? 'Perfect! ' + round(e.pow) : 'Nobody there') : e.h < RUSH.gold * .6 ? 'Too early' : 'Almost', e.gold && !e.poor);
    this.size = e.load;
    this.teach.rushed(e);
  }
  // A word right by the button, where the eye is, so that the ball stays in sight.
  byRush(text, good = true) {
    const half = this.labels.wide(text) * .34 * this.px.cell / 2 + 116, g = this.toGrid(S.set.left ? half : view.w - half, this.px.tray - 14, .4), a = this.world(g[0], .4, g[1]); // it ends where the button begins
    this.labels.pop(text, a.x, a.y, a.z, good ? GOLD : COL.me, .34, { life: .9, up: .4, jit: 0 });
  }
  on_burst(e) {
    this.band.burst(); this.shake.add(.5);
    this.hurtFx = .1;
    if (e.p) {
      const a = this.centre(e.p, .6);
      this.bits.burst(a.x, a.y, a.z, 0x574a50, 22, { v: 3, up: 4, s: 1.2, floor: -99 });
    }
    callout('Too long!', 'one machine stopped. Tap it', 'bad');
  }
  on_fixed(e) { this.disp(e.p).sq = 1; sfx('breaker_on', { vol: .5 }); }

  // ---------- the big one, and the last machine ----------
  on_boss(e) {
    root.querySelectorAll('.callout,.big').forEach(q => q.remove()); // one voice at a time
    bossCard({ img: 'por_boss_' + (e.f.b + 1), name: e.f.B.n, line: e.f.B.line, ms: 2100, cls: 'ml' });
    sfx('boss_roar', { vol: .8 });
  }
  on_windup(e) {
    e.f.wind = 1; sfx('stagger', { rate: .7 });
    if (e.cells) { this.warned = e.cells; this.warnT = 1.1; }
    if (e.aim) this.aim = { ids: e.aim.map(p => p.id), t: 1 }; // he looks at the one he means
  }
  // ---------- padlocks ----------
  on_locks(e) {
    this.lockT = 0; this.shake.add(.35);
    sfx('door_shut', { vol: .8, rate: .8 }); sfx('door_bang', { vol: .4, rate: 1.3 });
    const hit = this.s.floor.on().filter(p => p.lock);
    for (const p of hit) this.disp(p).wob = 1;
    if (!this.locked) { this.locked = 1; callout('Locked!', hit.length ? 'move the machine off it' : 'nothing fits there now', 'bad'); }
  }
  on_opened() { sfx('unlock', { vol: .6 }); }
  on_tier(e) {
    sfx('unlock'); sfx('jackpot', { vol: .5 });
    this.shake.add(.5); this.punch(.6);
    this.bits.burst(e.f.x, 1.2, -e.f.y, 0x9d7fd0, 30, { v: 6, up: 5, s: 1.4 });
    callout('Tier ' + (e.tier - 1) + ' broken!', this.tiered ? '' : 'the locks are off', 'prize'); this.tiered = 1;
  }
  // ---------- the floor that slides, the line, the night ----------
  on_slidesoon() { sfx('gate_bell', { vol: .35, rate: 1.3 }); }
  on_slide(e) {
    this.slip = 1; sfx('pour_tray', { vol: .5, rate: 1.4 }); sfx('flip', { vol: .4, rate: .7 });
    this.shake.add(.12);
    for (const p of e.out) this.disp(p).sq = -.5;
    if (e.out.length && !this.slid) { this.slid = 1; callout('Swiped!', 'what stuck out is in your tray', 'bad'); }
  }
  on_thrown(e) { this.lids.thrown(e); }
  on_landed(e) { this.lids.landed(e); }
  on_tossed(e) { this.lids.tossed(e); }
  on_hook(e) { this.night.hook(e); }
  on_snap(e) { this.night.snap(e); }
  on_stolen(e) { this.night.stolen(e); }
  on_dropped(e) { this.night.dropped(e); this.teach.fell = e.p; }
  on_theirs(e) {
    sfx('shot_mortar', { vol: .45 });
    this.bits.burst(e.f.x, e.f.s * .8, -e.f.y + 1, 0xff7a9c, 8, { v: 2, up: 1, vz: 9, glow: 1, s: .9, life: .4 });
  }
  // He takes three machines: time stands still for a moment, and the thumb does not have to wait for it.
  on_night(e) { this.night.fall(e); this.stop(3); this.stillT = this.time + 3; }
  on_gunshot(e) { this.night.shot(e); }
  on_feed(e) { this.night.feed(e); }
  // ---------- ice ----------
  on_ice(e) {
    const a = this.centre(e.p, .5); this.disp(e.p).hit = 1;
    sfx('ice', { vol: .7 }); this.shake.add(.25);
    this.bits.burst(a.x, a.y, a.z, 0xcdf1ff, 22, { v: 3, up: 4, glow: .5, s: .9, floor: -99 });
    if (!this.froze) { this.froze = 1; callout('Frozen!', 'three taps break it', 'bad'); }
  }
  on_chip(e) { this.shards(e.p, 8); sfx('jar_crack', { vol: .5, rate: 1.5 }); }
  on_thaw(e) {
    this.shards(e.p, 24); sfx('jar_crack', { vol: .9 }); sfx('ice', { vol: .4, rate: 1.4 });
    if (e.all && !this.melted) { this.melted = 1; callout('All of it melted!', 'a golden Rush does that', 'prize'); }
  }
  shards(p, n) {
    const a = this.centre(p, .5), d = this.disp(p); d.hit = 1; d.sq = .6;
    this.bits.burst(a.x, a.y, a.z, 0xcdf1ff, n, { v: 3.4, up: 5, glow: .5, s: 1, floor: -99 });
  }
  on_spill(e) {
    const [x, y] = this.s.belt.at(this.s.belt.u(e.i)), a = this.world(x, .2, y);
    this.bits.burst(a.x, a.y, a.z, C.gold, 2, { v: 3, up: 6, s: .9, life: .9, floor: -99 });
  }
  on_stomp(e) {
    this.shake.add(1); this.punch(.7);
    this.stop(.07);
    this.rings.add(e.f.x, -e.f.y, 6, RED, .7); this.rings.add(e.f.x, -e.f.y, 10, RED, 1);
    this.band.stomp(e.first);
    for (const c of this.s.crew) c.jump = 1.4;
    callout(e.first ? 'Belt emptied!' : 'Empty again!', '', 'bad');
    this.teach.stomped(e);
  }
  on_volunteers(e) {
    sfx('gate_good', { vol: .4 });
    root.querySelectorAll('.callout').forEach(q => q.remove());
    const big = this.s.L.lines && this.s.last; // where there is more than one thing in the tray, it says what has to fit
    callout(e.n + ' volunteers!', big ? `put ${called(big)} on the floor` : 'with empty hands', 'prize');
    if (this.s.last && !this.s.over) this.band.say('ann_44');
  }
  // What the big shot swallows flies to it off the belt.
  on_load(e) {
    const [x, y] = this.s.belt.at(this.s.belt.u(e.i)), a = this.world(x, .2, y);
    (this.sucks ||= []).push({ x: a.x, y: a.y, z: a.z, t: -Math.random() * .08 });
  }
  on_full(e) {
    this.fullAt = this.time; this.loaded = 0;
    if (!e.surge) return this.band.put(3); // closed again after a move: a nod, not the whole fanfare
    this.band.full();
    look.flash = .4; this.punch(.8);
    this.shake.add(.35);
    this.unless(() => callout('Full floor!', 'everything runs faster', 'huge'));
    for (const p of this.s.floor.on()) {
      const a = this.centre(p, .6);
      this.disp(p).sq = 1.2;
      this.bits.burst(a.x, a.y, a.z, C.gold, 12, { v: 3, up: 5, glow: 1, s: .8, floor: -99 });
    }
    this.teach.full();
  }
  // Not over the name of the big one: it waits until he has been announced.
  unless(say, n = 14) { if (n && root.querySelector('.bossin')) this.after(.25, () => this.unless(say, n - 1)); else if (!this.ended) say(); }
  on_unfull() { this.fullAt = 0; }
  on_volley() {
    this.band.volley(); this.shake.add(.9);
    this.punch(1.3); look.flash = .45;
    this.slow = .35;
    for (const c of this.s.crew) {
      c.kick = 1.6;
      this.bits.burst(c.x, .65, this.crewZ(c) - .8, 0xffe9a8, 6, { v: 2.6, up: 1.2, glow: 1, s: 1, life: .25, g: 2 });
    }
    this.rings.add(0, -1.4, 2.6, C.gold, .6);
  }
  on_grow() {
    this.layout(); sfx('build');
    if (!root.querySelector('.bossin')) callout('Bigger floor!', '', 'prize');
  }
  on_win() {
    drive(0); this.party = 1;
    this.h.hint('');
    this.after(.75, () => {
      big('The wall holds', '');
      for (let i = 0; i < 6; i++) this.after(i * .13, () => this.bits.burst((i - 2.5) * 1.1, 1.2, -1.5 - i % 2, [C.gold, C.teal, C.grass][i % 3], 26, { v: 3.4, up: 8, life: 1.5, g: 9 }));
    });
    if (this.s.L.kind) S.seen.mill_lost = 0;
    this.finish(this.s.result(), 3);
  }
  on_breach() {
    const r = this.s.result(); if (this.s.L.kind) S.seen.mill_lost = (S.seen.mill_lost || 0) + 1;
    drive(0); sfx('door_burst');
    sfx('die'); this.shake.add(1);
    this.hurtFx = 1; this.wallGone = 1;
    this.h.hint('');
    for (let i = -4; i <= 4; i++) this.bits.burst(i * .7, .5, -.8, C.wood, 7, { v: 4, up: 6, s: 1.3, vz: 3 });
    const [what, then] = r.how ? told(r.how, this.s) : [WHY[r.why] || '', ''];
    const did = this.s.L.night ? this.s.night?.full : this.s.fulls > 0; if (did && !this.s.endless) r.crit[2] = [`${r.crit[2][0]}<br><small>You did. It counts only with a win</small>`, false];
    big('They are in', what + (then ? '<br>' + then : '')); if (r.how) r.crit[0] = [`${r.crit[0][0]}<br><small>${what}${then ? '. ' + then : ''}</small>`, false]; // it stays to be read on the sheet
    this.finish(r, 3);
  }

  // ---------- drawing ----------
  centre(p, y) { const c = cellsOf(p), d = this.disp(p); return this.world(d.x, y, d.z); }
  // Numbers over the big ones stay below the pills, even when the head is up there.
  number(f, y, size) {
    if (f.y > 8.5 || this.shouting) return; // not in the picture yet, or somebody is shouting there
    const z = -f.y, px = h => {
      V3.set(f.x, h, z).project(this.eye); return (1 - V3.y) / 2 * view.h;
    }, least = this.px.top + 2 + size * 14;
    const now = px(y), per = (px(y - 1) - now) || 1;
    this.labels.text(Math.ceil(f.hp), f.x, now < least ? y - (least - now) / per : y, z + f.s * .6, size, COL.bad);
  }
  crewZ(c) { return -c.row * .46 + .05; }
  // The forecast for the drop that would happen now. Worked out again only when the outline moves.
  forecast() {
    const H = this.hand, q = H.held && H.plan;
    if (!q) return this.fcKey = this.fc = null;
    const key = [q.type, q.x, q.y, q.r, H.p.id].join();
    if (key !== this.fcKey) { this.fcKey = key; this.fc = this.s.guess(q); }
    return this.fc;
  }
  draw(dt, k) {
    this.dt = dt;
    this.labels.begin();
    const own = [this.goods, this.edge, this.fillC, this.chev]; for (const q of own) q.begin();
    this.lamps(dt); this.goods.belt();
    this.machines(dt); this.goods.under(dt); this.goods.waiting();
    this.outlines(); this.helpers();
    for (const q of own) q.end(); this.greet(dt); this.people(dt);
    this.trouble(dt); this.wallNow(dt);
  }
  // One lamp on the frame for every square in use. All of them lit is the thing to aim for.
  lamps(dt) {
    const s = this.s, f = s.floor, L = this.lampC, H = this.hand, T1 = this.tiles, m = f.map(H.held), n = f.w * f.h, used = n - f.free(m), full = s.st.full, t = this.time, K0 = this.LK;
    const col = (x, y, i) => m[i] ? (full ? 0xffc23d : K0.used) : ((K0.two ? x >> 1 : x) + y) & 1 ? K0.b : K0.a;
    // a floor that slides: the squares come down with what stands on them, a new row grows at the top and the old one goes under the belt
    const slip = this.slip = damp(this.slip || 0, 0, 9, dt), odd = s.slides || 0;
    T1.begin();
    if (slip > .02) for (let x = 0; x < f.w; x++) T1.put(x + .5 - f.w / 2, -.05, f.h + .5 - slip, 0, slip, col(x, f.h - odd, -1), 0);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) T1.put(x + .5 - f.w / 2, -.05, y + .5 - slip, 0, y ? 1 : 1 - slip, col(x, y - odd, y * f.w + x), full ? .25 + .2 * Math.sin(t * 8) : 0);
    T1.end();
    L.begin();
    const w = f.w + .5, h = f.h + .5, len = 2 * (w + h);
    for (let i = 0; i < n; i++) {
      let u = (i + .5) / n * len, x, y;
      if (u < w) {
        x = u - .25; y = f.h + .25;
      } else if ((u -= w) < h) {
        x = f.w + .25; y = f.h + .25 - u;
      } else if ((u -= h) < w) {
        x = f.w + .25 - u; y = -.25;
      } else {
        u -= w; x = -.25;
        y = u - .25;
      }
      const on = i < used, chase = full && (i + Math.floor(s.clock / 6)) % 3 === 0;
      L.put(x - f.w / 2, .0, y, 0, on ? (chase ? 1.5 : 1.1) : .8, on ? (chase ? 0xffffff : 0xffd45e) : 0x3a2c2c);
    }
    L.end();
    if (used !== this.usedWas) { this.usedT = .5; this.usedWas = used; }
    this.usedT = Math.max(0, (this.usedT || 0) - dt);
  }
  machines(dt) {
    const s = this.s, f = s.floor, H = this.hand, t = this.time, half = f.w / 2, rush = s.rushing ? s.heat : 0;
    for (const q of this.sets.values()) { q.body.begin(); q.mover?.begin(); }
    this.shade.begin(); this.iceC.begin(); if (this.aim) this.aim.t -= dt;
    this.warnT = (this.warnT || 0) - dt;
    for (const p of f.p) {
      const w = this.where(p), d = this.disp(p), held = H.held === p, q = this.set(p), sp = held ? 40 : this.slip > .02 ? 9 : 22, on = p.at === 'floor';
      d.x = damp(d.x, w.x, sp, dt); d.z = damp(d.z, w.z, sp, dt);
      d.s = damp(d.s, w.s, 16, dt);
      if (d.y > w.y + .02 && !held) {
        // falls, and lands with a squash
        d.vy += dt * 60; d.y = Math.max(w.y, d.y - d.vy * dt);
        if (d.y === w.y) { d.vy = 0; d.sq = 1; }
      } else {
        d.vy = 0; d.y = damp(d.y, w.y, 22, dt);
      }
      const all = ways(p).length * Math.PI / 2, off = ((-p.r * Math.PI / 2 - d.r) % all + all * 1.5) % all - all / 2;
      d.r += off * (1 - Math.exp(-20 * dt));
      d.sq = damp(d.sq, 0, 9, dt); d.kick = damp(d.kick || 0, 0, 11, dt);
      d.wob = Math.max(0, d.wob - dt * 3); d.hit = Math.max(0, d.hit - dt * 4);
      const jam = halted(p), sq = 1 - .22 * d.sq * Math.cos(d.sq * 5) - (on ? .07 * d.kick : 0), shiver = d.wob * .06 + (rush > .5 && on && !jam ? (rush - .5) * .05 : 0);
      // red-hot, not pale
      const x = d.x - half + Math.sin(t * 50 + p.id) * shiver, plain = p.sharp ? 0xffe27a : 0xffffff, tint = jam ? 0x8a7a80 : on && rush > .3 ? HOT.setHex(plain).lerp(HOT2, Math.min(1, (rush - .3) * 1.3)).getHex() : plain, hot = 0;
      q.body.put(x, d.y, d.z, d.r, d.s, tint, d.hit * .04 + hot + (held ? .012 : 0), sq); // no flash with every stroke: where it is dark that makes them pale, as if they were switched off
      const B = boxOf(p.c), cr = Math.cos(d.r) * d.s, sr = Math.sin(d.r) * d.s;
      for (const [a, b] of p.c) {
        const u = a + .5 - B.w / 2, v = b + .5 - B.h / 2;
        this.shade.put(x + u * cr + v * sr, d.y, d.z - u * sr + v * cr, d.r, d.s, 0xffffff);
      }
      let lift = 0, st = 1; // how its moving part stands just now
      const beat = on && p.rate && !jam && !p.held ? (s.clock * p.rate + p.phase) % 1 : -1, b = beat < 0 ? .5 : beat;
      if (p.k === 'press' || p.k === 'fletcher') lift = beat < 0 ? .06 : b < .55 ? b / .55 * .26 : b > .86 ? .26 * (1 - ((b - .86) / .14) ** 2) : .26;
        else if (p.k === 'stamp') lift = .24 * (1 - d.kick);
        else if (p.k === 'bellows') st = on && this.s.st.per.get(p.id)?.by ? .62 + .5 * d.kick : .55 + .1 * Math.sin(t * 2);
        else st = 1 + d.kick * .15;
      q.mover?.put(x, d.y + (.44 + lift) * d.s * sq, d.z, d.r, d.s, tint, hot, st);
      if (p.ice > 0) {
        for (const [a, b] of cellsOf(p)) this.iceC.put(p.x + a + .5 - half, .02, p.y + b + .5, ((p.id + a * 2 + b) % 4) * Math.PI / 2, 1 + d.hit * .06, 0xbfeaff, d.hit * .5, .5 + .17 * p.ice);
        const c = this.centre(p, 1.15); this.labels.text('TAP ' + p.ice, c.x, c.y + Math.sin(t * 8) * .06, c.z, .44, 0xdff6ff);
        continue;
      }
      if (this.aim?.t > 0 && this.aim.ids.includes(p.id)) {
        const c = this.centre(p, 1.2); this.labels.text('!', c.x, c.y + Math.abs(Math.sin(t * 9)) * .15, c.z, .8, RED);
      }
      if (jam && Math.random() < dt * 14) {
        const a = this.centre(p, .8);
        this.bits.burst(a.x, a.y, a.z, 0x6b5f66, 1, { v: .6, up: 3, g: -2, s: 1.1, life: .9, floor: -99 });
      }
      if (p.jam > 0) {
        const a = this.centre(p, 1.1);
        this.labels.text('TAP', a.x, a.y + Math.sin(t * 8) * .06, a.z, .42, RED);
      }
      if (p.lock && on && !s.floor.lids.length) {
        const a = this.centre(p, 1.2); this.labels.text(this.teach.movable(p) ? 'MOVE' : 'LOCKED', a.x, a.y + Math.sin(t * 8) * .06, a.z, .42, RED);
        if (s.boss?.open > 0 && s.floor.off.size) this.labels.text('opens in ' + Math.ceil(s.boss.open), a.x, a.y - .42, a.z, .28, COL.me);
      } else if (p.held && on && !p.to?.length) {
        const a = this.centre(p, 1);
        this.labels.text('FULL', a.x, a.y, a.z, .26, COL.me, .8);
      }
    }
    const mine = s.boss?.mine;
    if (mine) {
      const a = this.night.held(s.boss), q = this.set(mine), y = a.y + Math.sin(t * 4) * .1;
      q.body.put(a.x, y, a.z, t * .8, 1.1, 0xffffff, 0, 1); q.mover?.put(a.x, y + .5, a.z, t * .8, 1.1, 0xffffff, 0, 1);
    }
    for (const q of this.sets.values()) { q.body.end(); q.mover?.end(); }
    this.shade.end(); this.iceC.end(); this.locks(dt); this.night?.update(dt);
  }
  // His padlocks: a shadow first, then they drop on the square, and they fly off when the tier breaks.
  locks(dt) {
    const f = this.s.floor, L = this.lockC, half = f.w / 2, at = i => [i % f.w + .5 - half, Math.floor(i / f.w) + .5];
    L.begin(); this.lockT = Math.min(1, (this.lockT ?? 1) + dt * 4.5);
    for (const i of f.off) {
      const [x, z] = at(i), y = (1 - this.lockT) ** 2 * 3;
      L.put(x, .02 + y + (this.s.floor.map()[i] ? .5 : 0), z, Math.sin(this.time * 3 + i) * .06, 1 + (1 - this.lockT) * .3, 0xffffff);
    }
    L.end();
  }
  outlines() {
    const H = this.hand, plan = H.plan, tip = !H.held && this.teach.spot();
    if (this.warnT > 0) for (const i of this.warned) this.outline(ONE, i % this.s.floor.w, Math.floor(i / this.s.floor.w), RED, this.time % .3 < .15);
    const left = this.s.slideT;
    if (left < SLIDE && this.s.phase === 'wave' && !this.s.night) {
      for (const p of this.s.sliding()) this.outline(cellsOf(p), p.x, p.y, 0xffa24a, this.time % .5 < .25);
      const a = this.world(this.s.floor.w / 2, .5, this.s.floor.h - .5); this.labels.text('slides in ' + Math.max(1, Math.ceil(left)), a.x, a.y, a.z, .42, 0xffa24a);
    }
    if (this.aim?.t > 0) for (const p of this.s.floor.on()) if (this.aim.ids.includes(p.id)) this.outline(cellsOf(p), p.x, p.y, RED, this.time % .3 < .15);
    if (H.held && plan?.type === 'merge') {
      // the next size is another shape: this is how it will lie, or how it would, if there were room
      const l = plan.lay, into = plan.into, name = MACHINES[into.k].n + ' ' + (into.lv + 1), g = this.toGrid(H.cx, H.cy + cellsOf(H.p).h / 2 * this.px.cellY + 12, 1), a = this.world(g[0], 1, g[1]);
      if (l.at === 'floor') this.outline(ways({ k: into.k, lv: into.lv + 1, c: l.c })[l.r], l.x, l.y, 0x7df3e6, 1);
      const out = l.at !== 'floor' && into.at === 'floor'; this.labels.text(out ? name + ' goes to the tray' : name, out ? clamp(a.x, -1.1, 1.1) : a.x, a.y, a.z, out ? .34 : .4, out ? 0xffc04d : 0x7df3e6);
    } else if (H.held && plan) {
      this.outline(cellsOf(H.p), plan.x, plan.y, 0xfff2b0, 1);
      for (const v of plan.moves) if (v.at === 'floor') {
        this.outline(cellsOf({ ...v.p, r: v.r }), v.x, v.y, 0x5fe0c8, 0);
      }
    } else if (H.held && H.over && !this.bigger(H.held, this.kin(H.held, H.over))) {
      this.outline(cellsOf(H.p), H.over[0], H.over[1], RED, 1, .62); // over the floor, but not like this
    }
    this.wanted(H);
    this.homes();
    if (tip) this.outline(tip.c, tip.x, tip.y, 0xffd45e, this.time % 1 < .6);
    this.lids?.draw(this.paused || this.choosing ? 0 : this.dt);
  }
  // Two were let go on each other and the bigger one had no room: for a moment it stays drawn where it would lie, and what is in its way blinks.
  wanted(H) {
    const s = this.s, now = H.held && H.over && this.bigger(H.held, this.kin(H.held, H.over)), g = now || this.ghost; if (!g) return;
    if (!now) { g.edits ??= s.edits; if ((g.t -= this.dt) <= 0 || H.held || g.edits !== s.edits || !s.floor.get(g.id)) { this.ghost = null; return; } }
    const t = ways(g)[g.r], m = s.floor.map(), a = this.world(clamp(g.x + t.w / 2, 2, s.floor.w - 2), 1, g.y + t.h / 2); this.outline(t, g.x, g.y, RED, 1, .62);
    for (const q of new Set(t.map(([u, v]) => m[(g.y + v) * s.floor.w + g.x + u]))) if (q && q.id !== g.id && this.time % .5 < .3) this.outline(cellsOf(q), q.x, q.y, 0xffa24a, 0, .62);
    this.labels.text('no room for ' + MACHINES[g.k].n + ' ' + g.lv, a.x, a.y, a.z, .34, RED);
  }
  // Where the one in your hand came from, and, for a while after a move, where it was: tap it there and it goes back.
  homes() {
    const H = this.hand, p = H.held, s = this.s;
    if (p) { if (p.from.at === 'floor') this.outline(cellsOf({ ...p, r: p.from.r }), p.from.x, p.from.y, HOME, 0); return; }
    const h = s.home(); if (!h || s.over) return;
    const m = s.floor.map(), free = h.c.filter(([a, b]) => !m[(h.y + b) * s.floor.w + h.x + a]); if (!free.length) return;
    this.outline(h.c, h.x, h.y, HOME, 0); this.outline(free, h.x, h.y, HOME, this.time % 1.2 < .8);
    const [a, b] = free.reduce((q, c) => [q[0] + c[0] / free.length, q[1] + c[1] / free.length], [0, 0]), w = this.world(h.x + a + .5, .3, h.y + b + .5);
    this.labels.text('BACK', w.x, w.y, w.z, .3, COL.me);
  }
  outline(c, x, y, color, fill, high = 0) { // high: above the machines, for what would lie on top of them
    const f = this.s.floor, E = this.edge, F = this.fillC, on = (a, b) => c.some(q => q[0] === a && q[1] === b), up = high + .08 + .015 * Math.sin(this.time * 9);
    for (const [a, b] of c) {
      const X = x + a + .5 - f.w / 2, Z = y + b + .5;
      if (fill) F.put(X, high + .03, Z, 0, 1, color);
      if (!on(a, b - 1)) E.put(X, up, Z - .5, 0, 1, color);
      if (!on(a, b + 1)) E.put(X, up, Z + .5, 0, 1, color);
      if (!on(a - 1, b)) E.put(X - .5, up, Z, Math.PI / 2, 1, color);
      if (!on(a + 1, b)) E.put(X + .5, up, Z, Math.PI / 2, 1, color);
    }
  }
  // Lines: what is there anyway, or, for whatever is in the hand or has just been turned, what would come of it.
  lines(fc) {
    const s = this.s, H = this.hand, T1 = this.turnShow;
    if (fc) { const f = fc.floor, plan = H.plan, p = f.get(plan.type === 'merge' ? plan.into.id : H.p.id); return this.goods.links(fc, f, p, 1.42); }
    if (T1 && (T1.t -= this.dt) > 0 && T1.p.at === 'floor' && !H.held) return this.goods.links(s.st, s.floor, T1.p, .8);
    this.goods.links(s.st, s.floor, null);
  }
  // Who helps whom: little arrows across the shared edge, and how much more it comes to. Shown for the drop you are about to make, too.
  helpers() {
    const s = this.s, fc = this.forecast(), st = fc || s.st, f = s.floor, Ch = this.chev, half = f.w / 2, t = this.time;
    for (const l of st.links) {
      const [x, y] = l.at, side = Number.isInteger(x), c = cellsOf(l.to), cx = l.to.x + c.w / 2, cy = l.to.y + c.h / 2, near = c.map(([a, b]) => [l.to.x + a + .5, l.to.y + b + .5]).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0] || [cx, cy];
      const dx = side ? Math.sign(near[0] - x) : 0, dz = side ? 0 : Math.sign(near[1] - y), col = l.from.k === 'bellows' || l.from.k === 'grease' ? 0xaffff4 : 0xe4ff9a;
      for (let j = 0; j < 3; j++) {
        const u = ((t * 1.6 + j / 3) % 1), q = u - .5;
        Ch.put(x - half + dx * q * .8, .66, y + dz * q * .8, side ? (dx > 0 ? 0 : Math.PI) : (dz > 0 ? -Math.PI / 2 : Math.PI / 2), 1.5 * Math.min(1, 4 * u, 4 * (1 - u)), col);
      }
    }
    this.lines(fc); if (s.L.lines) (this.drop ||= new Drop(this)).show(fc); (this.fold ||= new Fold(this)).show(fc);
    if (fc) {
      // the only number that matters while you hold something
      const d = fc.total - (this.liftWas ?? 0), H = this.hand, g = this.toGrid(H.cx, H.cy - cellsOf(H.p).h / 2 * this.px.cellY - 20, 1), a = this.world(g[0], 1, g[1]);
      if (!s.L.lines && Math.abs(d) >= .05) this.labels.text((d > 0 ? '+' : '-') + fmt1(Math.abs(d)), a.x, a.y, a.z, .52, d > 0 ? GOLD : RED);
    }
    for (const p of f.p) if (p.at === 'floor' && MACHINES[p.k].make && !halted(p) && s.boss?.line?.id !== p.id && !this.goods.idle.has(p)) {
      const q = st.per.get(p.id); if (!q) continue;
      const k = q.speed * q.n * (1 + q.fire) * (p.sharp || 1);
      if (k > 1.01) {
        const a = this.centre(p, .8), g = this.gained;
        if (g && this.time - g.t < .95 && Math.abs(a.x - g.x) < 1.2 && Math.abs(a.y - g.y) + Math.abs(a.z - g.z) < 1) continue; // "+4" is being said right here
        this.labels.text('×' + fmt1(k), a.x, a.y, a.z, .4, k > 3.9 ? GOLD : COL.me);
      }
    }
    const px = this.toPx(-.1, f.h + EDGE).x, in0 = Math.max(48, px), at = this.toGrid(S.set.left ? view.w - in0 : in0, this.toPx(0, f.h + EDGE).y, .1);
    const m = this.world(at[0], .1, f.h + EDGE + .02), used = this.usedWas ?? 0; // never closer to the edge than the number is wide
    this.labels.text('★' + used + '/' + f.w * f.h, m.x, m.y, m.z, .3 + this.usedT * .25, s.st.full ? GOLD : COL.me, .95);
    if (s.parcels.length && !s.first) { const [x, z] = this.px.slots.at(-1), a = this.world(x - .1, .5, z - .5); this.labels.text('+' + s.parcels.length, a.x, a.y, a.z, .4, GOLD); } // even five places can be too few: then it says how many wait
  }
  people(dt) {
    const s = this.s, Cw = this.crewC, G = this.guns, Bg = this.bags, t = this.time;
    Cw.begin(); G.begin(); this.discs.begin();
    Bg.begin();
    const half = s.crew.length / 2;
    s.crew.forEach((c, i) => {
      if (s.night) c.x = damp(c.x, (i < half ? -1 : 1) * (1.15 + ((i < half ? i : i - half) + .5) / half * 1.6), 5, dt); // room for the big gun
      const empty = !s.night && c.empty > (c.had ? 3.4 : .4) && !this.party, z = this.crewZ(c), born = c.climb = Math.min(1, (c.climb ?? (s.t < 1 ? 1 : 0)) + dt * 2.2);
      for (const k of ['kick', 'nod', 'jump']) c[k] = damp(c[k] || 0, 0, k === 'jump' ? 5 : 12, dt);
      c.rot = damp(c.rot ?? 0, empty || this.party ? 0 : Math.PI, 11, dt);
      const f = s.foes.length && !empty ? s.aim(c) : null, turn = f ? clamp(Math.atan2(f.x - c.x, f.y), -.5, .5) : 0;
      c.aimT = damp(c.aimT || 0, turn, 8, dt);
      const y = -1.2 * (1 - back(born)) + Math.max(0, Math.sin((c.jump || 0) * 3)) * .4 + (this.party ? Math.abs(Math.sin(t * 7 + c.id)) * .35 : empty ? Math.abs(Math.sin(t * 3 + c.id)) * .04 : 0), r = c.rot - c.aimT, back1 = (c.kick || 0) * .12;
      this.discs.put(c.x + .07, .05, z - .04, 0, .72 * born, 0x2a1408);
      Cw.put(c.x, y, z + back1, r, .95, C.gold, 0, 1 - (c.nod || 0) * .1, empty ? .06 : 0, empty ? Math.sin(t * 3 + c.id) * .07 : 0);
      const gx = Math.cos(r), gz = -Math.sin(r), fx = Math.sin(r), fz = Math.cos(r); // right hand and forwards
      G.put(c.x + gx * -.26 + fx * .12, y + (empty ? .3 : .5), z + gz * -.26 + fz * .12 + back1 * 1.6, r, 1.05, 0xffffff, 0, 1, empty ? .9 : -.05);
      if (!empty) for (let j = 0; j < Math.min(6, c.bag.length); j++) Bg.put(c.x - fx * .36 + (j % 2 ? .08 : -.08) * gx, y + .3 + (j >> 1) * .14, z - fz * .36 + back1, r + Math.PI / 2, .85, 0xffffff);
      if (empty && born > .9) this.labels.text('?', c.x, y + 1.42 + Math.sin(t * 5 + c.id) * .05, z, .55, COL.bad);
    });
    Cw.end(); G.end();
    Bg.end();
  }
  wallNow(dt) {
    // planks go missing as it wears down; the one that was hit jumps
    const s = this.s, P = this.plank, gone = this.wallGone ? 1 : 1 - s.wall / 100, n = 21;
    this.jolt = Math.max(0, (this.jolt || 0) - dt * 5);
    P.begin();
    for (let i = 0; i < n; i++) {
      const x = (i - 10) * .4, order = ((i * 13) % n) / n, down = clamp((gone - order * .9 - .05) * 9, 0, 1), j = this.jolt * Math.max(0, 1 - Math.abs(x - (this.joltX || 0)) * 1.2);
      P.put(x, .02 - down * .1, -.8 + j * .12, order * .1, 1, down > .5 ? 0x8a6a4a : this.LK.wall[i % 2], j * .1, (1 + ((i * 7) % 3) * .06) * (1 - down * .72), -down * .5, down * (order - .5));
    }
    P.end();
    const S2 = this.shotsC, Bl = this.balls;
    S2.begin(); Bl.begin(); this.crates.begin(); this.rolling.begin(); this.strike.draw(this.paused || this.choosing ? 0 : dt, S2.put.bind(S2));
    for (const q of s.shots) {
      const u = q.t / q.T, a = Math.atan2(q.f.x - q.x0, q.f.y - q.y0);
      if (q.crate === 2 && q.k === 'shot') { // thrown to the first of them, and from there it rolls
        const y = q.y ?? 0, y0 = q.y0 ?? 0, air = q.n ? 0 : 1 - u;
        this.rolling.put(q.x, .4 + air * .4 + (q.n ? 0 : Math.sin(u * Math.PI) * .9), -y - .5 * air, Math.atan2(q.f.x - q.x0, y0 - q.f.y), 1.7, q.fire ? 0xffb07a : 0xffffff, 0, 1, this.time * 14); continue;
      }
      if (q.crate) { this.crates.put(q.x, .55 + Math.sin(u * Math.PI) * .5, -(q.y ?? 0) - .5 * (1 - u), u * 7, 1.15, q.fire ? 0xff9a4a : 0xffd27a, 0, 1, u * 5); continue; }
      S2.put(q.x, .62 + (q.k === 'pie' ? Math.sin(u * Math.PI) * 2 : 0), -(q.y ?? 0) - .5 * (1 - u), Math.PI - a, q.k === 'gun' ? 1.5 + Math.min(1.8, q.d / 30) : q.d > 2 ? 1.6 : 1, q.fire ? 0xff9a4a : 0xffe58a);
    }
    const big = s.balls[s.balls.length - 1];
    if (this.sucks) this.sucks = this.sucks.filter(q => {
      q.t += dt * 5; const k = clamp(q.t, 0, 1), tx = q.tx ?? big?.x ?? 0, tz = q.tz ?? -(big?.y || 1);
      if (k < 1) S2.put(q.x + (tx - q.x) * k, q.y + ((q.ty ?? .8) - q.y) * k + Math.sin(k * Math.PI) * .8, q.z + (tz - q.z) * k * k, Math.atan2(tx - q.x, tz - q.z), 1.1, 0xffc23d);
      return k < 1;
    });
    for (const b of s.balls) {
      if (b.junk) continue; // comments fly back as themselves
      Bl.put(b.x, b.r * .8, -b.y, 0, b.r * 1.7, b.gold ? 0xffc23d : 0x8b9296, b.gold ? .15 : 0, 1, -b.y * 1.4);
      if (b.gold) this.bits.burst(b.x, .2, -b.y + .4, C.gold, 1, { v: 1, up: 2, glow: 1, life: .4 });
    }
    S2.end(); Bl.end(); this.crates.end(); this.rolling.end();
  }
  // He swells up, goes white, and then there is confetti where he was.
  lastOf(dt) {
    const d = this.dying; if (!d) return;
    d.t += dt;
    if (d.t < .55) return this.foes[d.k]?.put(d.x, 0, -d.y, 0, d.s * (1 + d.t * .5), 0xffffff, d.t * .9, 1 + Math.sin(d.t * 40) * .05);
    this.dying = null;
    this.shake.add(1); this.punch(1.4);
    look.flash = .55;
    this.rings.add(d.x, -d.y, 3.5, C.gold, .9); this.rings.add(d.x, -d.y, 6, C.gold, 1.3); // they stay on the field
    sfx('door_burst'); sfx('jackpot');
    for (const col of [HUSK.brute, C.gold, C.grassD, 0x7d6a9a]) this.bits.burst(d.x, 1.4, -d.y, col, 24, { v: 7, up: 7, s: 1.6, life: 1.3 });
  }
  trouble(dt) {
    const s = this.s, live = this.paused || this.choosing ? 0 : dt;
    for (const q of Object.values(this.foes)) q.begin(); this.turned.begin();
    this.lastOf(dt);
    for (const f of s.foes) {
      if (f.hp <= 0) continue;
      const q = this.foes[f.k === 'boss' ? 'boss' + f.b : f.k] ||= fresh(new Crowd(this.scene, GEO[f.k]?.(f) || husk(f.k), { boss: 1, grunt: 90, paper: 130 }[f.k] || 40, f.k === 'paper' ? { cast: false, mat: { glow: PINK } } : { cast: f.k === 'boss' || f.k === 'brute' })), bang = f.at0 && f.at > .85 ? .25 : 0;
      f.walk = (f.walk ?? f.w * 9) + live * (f.mv || f.idle ? f.sp * 2.4 : 1);
      if (f.k === 'boss') {
        const jump = f.B.does === 'stomp', w = f.act > 0 ? 1.5 - f.act : 0, up = jump && w > 0 && w < .95 ? Math.sin(w / .95 * Math.PI) * 1.5 : 0, sq = !jump && f.act > 0 ? 1 + .16 * Math.sin(Math.min(1, w) * Math.PI / 2) * (w < 1 ? 1 : 2 - w * 1.2) : f.act > 0 && w > .95 ? 1 - .35 * Math.max(0, 1 - (w - .95) * 4) : 1;
        q.put(f.x, up + Math.abs(Math.sin(f.walk * 1.2)) * .12, -f.y, 0, f.s, 0xffffff, f.fl * .3, sq, 0, Math.sin(f.walk * 1.2) * .06);
        this.turned.draw(f, up); this.number(f, f.s * .5 + up + Math.max(0, 1 - f.y / 3.4) * f.s * .95, .8); // at the wall it moves up to his forehead, so that it never hides the gunners
        if (f.tier) this.labels.text('tier ' + f.tier, f.x, f.s * .5 + up + .62, -f.y, .42, COL.me);
        continue;
      }
      if (f.k !== 'brute') this.discs.put(f.x + .07, .04, -f.y + bang - .05, 0, f.s * (f.wet ? 1.15 : .78), this.turned.puddle(f) || 0x101a10); this.turned.draw(f);
      q.hop(f.x, -f.y + bang, 0, f.s, HUSK[f.k], f.walk, f.mv || f.idle, f.fl * (f.clang ? .12 : .6), // what bounces off does not light him up
        0, bang * 1.6);
      if (f.k === 'brute') this.number(f, f.s * 1.3 + .2, .55);
    }
    for (const q of Object.values(this.foes)) q.end(); this.turned.end();
    this.discs.end();
  }
  dispose() { this.hand.dispose(); super.dispose(); }
}
const fresh = c => { c.begin(); return c; };
// What stands under Go as long as it is not sure. By night it says so, because the numbers at the top are those of the day.
const verdict = w => (w.night && w.night.state === w.state && !w.sorts.some(t => t.state === w.state) ? w.state + ' at night' : w.state === 'weak' ? 'too weak yet' : 'close');
const fmt1 = v => (Math.round(v * 10) / 10).toString();
// Why it went wrong, in words, from what the rules counted. Never a guess.
export const WHY = { jam: 'A machine stood still. Tap it to start it again', loose: 'A machine was left off the floor', alone: 'A helper was touching nothing', packed: 'The belt was packed. You needed more people', rush: 'You never let the Rush go in the gold', slow: 'The floor did not make enough',
  ice: 'The ice was left on. Three taps break it', lock: 'A machine stood on a padlock. Move it off', lid: 'You left their comments lying on the floor. Swipe them off', stolen: 'He had your best machine. Hold on to it next time' };
// Where there are lines the reason has numbers, the ones that stood at the top, and one thing to do about it.
const round = v => (v < 20 ? Math.round(v) : Math.round(v / 5) * 5); // what a ball takes, on the button and when it goes
const NAME = { grunt: 'The crowd', runner: 'The quick ones', shield: 'The shields', brute: 'The big ones', tin: 'Armour', paper: 'Paper' }, STOP = { ice: 'under ice', lock: 'locked', lid: 'under their comments', jam: 'at a standstill', stolen: 'on his line' };
const TURNED = { wet: ['The wet ones', 'Rain puts fire out. Crates and plain hits work'], pop: ['The balloons', 'A crate pops one. Three bullets pop three'], row: ['The long row', 'A barrel rolls all of them over'] };
const WHO = { ...NAME, tin: 'The armoured ones', paper: 'The paper ones', boss: 'The big one' };
const told = (q, s) => {
  const n = v => v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v), many = ['', 'One machine was ', 'Two machines were ', 'Three machines were '], him = q.k === 'boss';
  if (STOP[q.why]) return [`${many[Math.min(3, q.n)] || many[1]}${STOP[q.why]}${q.secs ? ` for ${q.secs} s` : ''}`, `You hit ${n(q.hit)}, not ${n(q.free)}`];
  const M = k => MACHINES[k].n, tip = { loose: q.p && `The ${M(q.p.k)} in your tray would have made it ${n(q.with)}`, armour: q.turn === 'wet' ? 'Pack the bullets. Rain puts fire out' : 'Pack the bullets, or burn them', crowd: 'Small shots do more here than crates', bags: 'Empty bags: make more bullets', wait: q.slow && `The ${M(q.slow)} was too slow. Bellows beside it`, turn: TURNED[q.turn]?.[1], slow: q.packed ? 'The belt was full: too few gunners' : !q.golds ? 'Hold Rush into the gold, then let go' : '' }[q.why];
  if (q.why === 'empty') return [`${WHO[q.k] || 'They'} got in`, 'The gunners’ bags were empty'];
  if (q.why === 'held') return [`${WHO[q.by] || 'They'} slipped past`, `You hit ${{ tin: 'armour', paper: 'paper' }[q.k] || (q.k === 'boss' ? 'the big one' : 'the others')} ${n(q.hit)}, not ${n(q.need)}`];
  return [`${him ? s.boss?.B?.n || 'The big one' : TURNED[q.turn]?.[0] || NAME[q.k] || 'They'}: you hit ${n(q.hit)}, ${him ? 'he' : 'they'} needed ${n(q.need)}`, tip || ''];
};
// Its shape in squares. One with an arrow shows its hole and its nose here too: that is where people meet them first.
const shapePic = (kind, s = 1) => {
  const c = ways({ k: kind, lv: 1, c: MACHINES[kind].lv[0].c })[0], { w, h } = boxOf(c), n = Math.max(w, h, 2), k = 60 / Math.max(3, n) * s, at = ([x, y]) => [(x + .5) * k + 1, (y + .5) * k + 1];
  let on = '', wide = 0;
  if (arrow(kind)) {
    const L = route(c).map(at), [tx, ty] = L[0], [hx, hy] = L[L.length - 1], a = Math.atan2(c.dir[1], c.dir[0]) * 180 / Math.PI; wide = k * .2;
    on = `<path d="M${L.map(q => q.join()).join('L')}" stroke="#2b1626" stroke-width="${k * .4}"/><path d="M${L.map(q => q.join()).join('L')}" stroke="#fff1d6" stroke-width="${k * .24}"/><circle cx="${tx}" cy="${ty}" r="${k * .3}" fill="#140b12" stroke="#e9b13c" stroke-width="2.500"/><path transform="translate(${hx} ${hy}) rotate(${a})" d="M${-k * .16} ${-k * .42}L${k * .62} 0L${-k * .16} ${k * .42}z" fill="#fff1d6" stroke="#2b1626" stroke-width="2.500" stroke-linejoin="round"/>`;
  }
  return `<svg class="shp" viewBox="0 0 ${w * k + 2 + wide} ${h * k + 2}" width="${w * k + 2 + wide}" height="${h * k + 2}">${c.map(([x, y]) => `<rect x="${x * k + 1.5}" y="${y * k + 1.5}" width="${k - 1}" height="${k - 1}" rx="4" fill="#${COLOUR[kind].toString(16).padStart(6, '0')}" stroke="#2b1626" stroke-width="2"/>`).join('')}${on}</svg>`;
};
