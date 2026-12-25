// The Pour on screen. The rules are in sim/pour*.js, the models in pour_models.js, the picture itself in pour_draw.js.
import { View, T, S, input, sfx, look, callout, bossCard, theme, drive, voice } from './base.js';
import { warm, hum } from '../core/audio.js';
import { PourSim, pourBot, PIECES, BOSSES, FENCE, HOT, MOST, OVER } from '../sim/pour.js';
import { bossBar } from '../sim/pour_boss.js';
import { COL } from '../core/fx.js';
import { clamp, damp, fmt, full } from '../core/rng.js';
import { view } from '../core/engine.js';
import { el, root, button } from '../ui/ui.js';
import { LIP } from './pour_models.js';
import * as D from './pour_draw.js';

export const LEAN = 28 * Math.PI / 180; // the board leans back this much, and the camera looks straight at it
const CS = Math.cos(LEAN), SN = Math.sin(LEAN), FOV = 28, HALFW = 5.4, NUM = [16.55, .53], FOOT = [-1.12, .94]; // the ammunition number and the foot of the tray, as height on the board and distance in front of it
// The gates ring higher the more this cup has made: D E G A B D, in the key of the tune.
// Small noises share two budgets, one for the field and one for the shelf, so that a thousand balls sound like many and not like static,
// and his gun is heard over them.
const spent = [0, 0]; let beat = 0; const small = (name, o, ch = 0) => { const n = Math.floor(performance.now() / 60); if (n !== beat) { beat = n; spent.fill(0); } if (spent[ch] > 1) return; spent[ch]++; sfx(name, o); };
const shelf = (name, o) => small(name, o, 1);
const TUNE = [1, 1.122, 1.335, 1.498, 1.682], note = i => TUNE[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);
const STEPS = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
const WORDS = { 500: 'Five hundred!', 1000: 'A thousand!', 2500: '2,500!', 5000: 'Five thousand!', 10000: 'Ten thousand!', 25000: 'Too many!' };
const near = n => { const k = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / k) * k; }; // two figures are enough to remember
const said = new Set(); const sayOnce = (id, p = 1) => { if (said.has(id) || Math.random() > p) return; said.add(id); voice(id); };

// ---------- one line at a time. The first that fits is shown ----------
const HINTS = [
  [(s, v) => v.never && s.poured < 5, 'Hold to pour. Slide to aim.', 99],
  [s => s.jam, 'Keep pouring! The pressure shoots him out.', 9],
  [s => s.cup.lock > 0, 'Tap, tap, tap! Every tap skips an hour.', 14],
  [s => s.f.still, 'Tear a hole over the slider. It waits for you.', 14],
  [s => s.f.sheet, 'Pour on one spot until the small print tears.', 12],
  [s => s.toll, 'Pour beside his booth: that side feeds the gun.', 14],
  [s => s.tilt, 'He tips the board. Aim against it.', 10],
  [s => s.f.signs.length, 'His sign blocks your gate. Pour on it!', 12],
  [s => s.flood > 0 && !s.starred && s.floodFor - s.flood > 1.5, (s, v) => `A barrel worth ${full(s.keg)} is a star too.`, 3],
  [s => s.boss?.stage === 2 && s.flood > 0, 'He walks to the fence now. Pour through your best gates!'],
  [s => s.flood > 0 && s.state !== 'won', 'Pour where the dotted line meets most gates.'],
  [s => s.boss?.stage === 1 && s.boss.st === 'fight', 'The faster you get him to half, the further he flies.', 4],
  [s => s.boss?.stage === 1 && s.boss.st === 'fight', s => s.starred ? 'Get him down to half: the barrel breaks.' : `At half the barrel breaks. ${full(s.keg)} out of it is a star.`, 7],
  [(s, v) => s.state === 'won' && !s.starred && s.landing?.flood && s.landing.out > s.keg * .4, s => `Let them land. ${full(s.keg)} is a star.`, 9],
  [(s, v) => v.newRule === 'belt' && s.wave && !s.boss && s.f.sockets.some(q => q.far && q.id), 'Your lower pieces ride to and fro. Aim ahead.', 9],
  [(s, v) => s.undo && !s.busy && s.state === 'wave' && !S.seen.pourmove, 'Wrong place? Move it, until the cup is empty.', 6],
  [(s, v) => v.first && v.cold > .3, 'The slider cools without balls. Pour on it.', 5],
  [s => s.stock < 1 && !s.pouring && s.foes.some(f => f.x < 2.4), 'He is out of balls. Pour!', 20],
  [s => s.foes.some(f => f.type === 'wreck'), 'Stop the Wrecker before he reaches the fence.', 6],
  [(s, v) => (v.first || v.newRule) && !s.endless && s.wave > 1 && s.fence.low < .97 && s.fence.low >= .5, 'Never let the fence below half: that is a star.', 6],
  [s => s.foes.some(f => f.at) && s.fence.hp < s.fence.max * .97, 'They bite the fence. If it falls, you lose.'],
  [(s, v) => v.dryT > 0 && (v.first || !S.seen.pourdry || s.wave < 3), 'That gate is dry. Leave it alone and it slowly fills up.', 12],
  [(s, v) => s.plan?.kind === 'wreck' && s.state === 'wave' && s.plan.i < s.plan.n && s.f.gates.some(g => g.full) && !S.seen.pourwreck, 'The Wrecker comes last. Keep a full gate for him.', 6],
  [s => s.board.halves && s.fence.hp >= s.fence.max * OVER - 2, 'The fence can take no more. Now he shoots the blue half too.', 7],
  [(s, v) => v.newRule === 'pins' && s.wave < 3, 'Hit all nine pins: every ball in the air doubles.', 12],
  [(s, v) => v.newRule === 'halves' && s.wave < 3, 'Gold half: he shoots it. Blue half: it mends the fence.', 12],
  [(s, v) => v.newRule === 'belt' && s.wave < 2, 'The belt at the bottom moves whatever you build on it.', 9],
  [(s, v) => v.newRule === 'divide' && s.wave < 3, 'The plum gate halves your balls. Pour past it.', 12],
  [(s, v) => v.first && s.wave < 2, 'When ring 1 lights up, pour there at once: balls need a second to fall.', 9],
  [(s, v) => v.first && s.wave < 2 && v.gated > 0, s => { const n = s.f.gates[0].n; return `Every ball through the ×${n} becomes ${['three', 'four', 'five', 'six'][n - 3]}.`; }, 3],
  [(s, v) => v.first && s.wave < 3 && v.time - v.lostT < 2, 'The mouths at the sides eat your balls.', 4],
  [(s, v) => v.first && !s.boss && s.f.balls.some(b => b.v >= 10), 'A gold ball is worth ten.', 4],
  [(s, v) => v.first && s.wave > 1 && !s.boss && !s.starred, (s, v) => `One cup worth ${full(s.goal)} is a star.`, 6],
];
// what is new on this board, the first time a ball falls on it
const RULE = { pins: ['Nine pins', 'Hit all: every ball doubles'], halves: ['Two halves', 'Gold shoots, blue mends'], belt: ['The belt', 'It moves what you build'], divide: ['The plum gate', 'It halves. Pour past it'] };
const LINES = { plain: 'Turn one cup of 40 into 2,500.', pins: 'Nine pins. Light them all.', halves: 'One half shoots. One half mends.', belt: 'What you build will not stand still.', divide: 'One of these gates is not yours.' };

export class PourView extends View {
  constructor(o) {
    super(o, { fov: FOV, near: 58, far: 150, labels: 500, bits: 300 });
    const s = this.s = new PourSim(o); this.never = !S.seen.pour && !o.endless; this.first = this.never && s.d <= 1; this.newRule = S.seen['pour_' + s.twist] ? '' : s.twist;
    this.help = 'Hold to pour, slide to aim. What lands in the tray is what he shoots. Stay on the slider and it climbs from ×3 to ×6. Leave it and it falls back. The gates you build run dry while you pour on them, and slowly fill up when you leave them: keep a full one for the Wrecker. A piece you have just put down can be moved until the cup is empty.';
    this.light({ size: 15, map: 1024, dir: [-5, 14, 7] }); this.rig.follow(0, -3, 3); this.addSea({ y: -15, size: 300, far: 190 });
    this.look = { focus: .5, band: .46, soft: .2, blur: .5, vig: .24 };
    this.C2 = { x: 0, y: 0, d: 0 }; D.build(this);
    // what the thumb is doing, and what the screen is still showing
    this.was = false; this.held = 0; this.still = 0; this.flow = false; this.show = 0; this.count = 0; this.bump = 0; this.mark = 0; this.pid = 0; this.gated = 0; this.lostT = -9; this.meals = 0; this.roll = 0;
    this.recoil = 0; this.cheer = 0; this.tilt = 0; this.fly = []; this.spill = []; this.toss = []; this.pulse = 0; this.told = 0; this.fix = 0;
    this.resize(); if (o.demo) return;
    const h = this.hud(); h.box.classList.add('pr'); h.pill('f', 'shield', 'Fence 100'); h.pill('b', 'star', ''); h.p.b.e.style.display = 'none'; h.gap(); // the star is on the tray; up here only once you have it
    this.pauseBtn(); h.bar(0, '');
    this.brief(o.name || 'The Pour', o.endless ? 'It does not end. You might.' : LINES[s.twist]);
  }
  // Straight at the board, and just far enough back: the numbers over their heads stay clear of the bar at the top (the counters are in the page's header, above the picture),
  // the tray clear of the words at the bottom, whatever the phone.
  resize() {
    const t = Math.tan(FOV / 2 * Math.PI / 180), w = view.w, h = view.h; this.sk = view.safe.b; this.camera.aspect = view.aspect;
    const top = 20 + 32, low = Math.max(9, view.safe.b - 6) + 42, px = (v, d) => (v - this.cy) / ((this.dist - d) * t) * h / 2; // pixels above the middle
    let s = w / (2 * HALFW); this.cy = 0; for (let i = 0; i < 4; i++) { this.dist = h / (2 * s) / t; const span = px(NUM[0], NUM[1]) - px(FOOT[0], FOOT[1]); s *= Math.min(1, (h - top - low) / span); }
    this.dist = h / (2 * s) / t; this.half = h / (2 * s); this.cy += (px(FOOT[0], FOOT[1]) + h / 2 - low) / (h / 2) * (this.dist - FOOT[1]) * t; this.low = this.cy - this.half; this.place();
  }
  place() {
    const c = this.C2, q = this.at(-.22 + c.x, this.cy + c.y, this.dist - c.d); this.camera.position.set(q[0], q[1], q[2]); this.camera.rotation.set(-LEAN, 0, 0); this.camera.rotateZ(this.roll);
  }
  // From the field (x, height, how far in front of the board) to the world.
  at(x, y, d = 0) { return [x, (y - LIP) * CS + d * SN, -(y - LIP) * SN + d * CS]; }
  get unit() { return view.w / (2 * this.half * view.aspect); } // pixels in one step of the field

  update(dt) {
    if (!this.o.demo) this.ask(this.s); const k = this.tick(dt), s = this.s;
    if (window.__bot && !s.over) pourBot(s, window.__bot); else if (!this.paused && !this.choosing) this.control(dt);
    if (k > 0 && !s.over) s.update(k);
    for (const e of s.ev) ON[e.e]?.call(this, e, s); s.ev.length = 0; if (this.later > 0 && (this.later -= dt) <= 0) this.bursts(s);
    if (s.place && !this.panel) this.placing(); if (!s.place && this.panel) this.placed();
    this.mover(s); this.lens(dt); D.draw(this, dt, this.choosing || this.paused ? 0 : k || (this.freeze > 0 ? 0 : dt * (s.place ? 1 : 0))); if ((this.bye > 0) !== !!this.byeOn) { this.byeOn = this.bye > 0; if (this.byeOn && s.state === 'wave') small('peg', { vol: .14, rate: 1.6 }); } if (!this.o.demo) this.words(dt); this.place(); this.fx(dt);
  }

  // ---------- the thumb ----------
  // Slide moves the cup by as much as the thumb moves, from wherever it is. Resting it anywhere pours; a flick only aims.
  control(dt) {
    const s = this.s; input.mode = 'drag'; const px = input.dragX;
    if (s.cup.lock > 0) { s.hold = false; this.was = input.down; this.flow = false; for (let i = input.taps.length + (input.actHit ? 1 : 0); i > 0 && s.cup.lock > 0; i--) s.skip(1); input.actHit = false; if (px) s.aim(s.cup.tx + px / this.unit * 1.15); return; }
    if (px) s.aim(s.cup.tx + px / this.unit * 1.15);
    if (!input.down && input.mag > 0) s.aim(s.cup.tx + input.x * 9 * dt);
    if (input.down && !s.place) {
      if (!this.was) { this.held = this.still = 0; this.flow = false; }
      this.held += dt; this.still = Math.abs(px) < 100 * dt ? this.still + dt : 0;
      if (this.held > .07 && this.still > .06) this.flow = true;
    } else this.flow = false;
    this.was = input.down; s.hold = !s.place && (this.flow || input.act);
    if (s.place) for (const t of input.taps) this.tapSpot(t);
  }
  tapSpot(t) {
    const p = this.s.place, v = new T.Vector3(); let b = -1, m = .16;
    for (const i of p.spots) { const f = this.ghost || this.s.f, q = f.sockets[i]; v.set(...this.at(f.gx(q), q.y, .4)).project(this.camera); const d = Math.hypot((v.x / 2 + .5 - t.x) * view.aspect, .5 - v.y / 2 - t.y); if (d < m) { m = d; b = i; } }
    if (b >= 0 && b !== p.at) { this.s.spot(b); this.fresh(); sfx('snap', { vol: .6 }); }
  }

  // ---------- choosing a place: the piece already stands there, and a trickle of ghosts shows what it does ----------
  placing() {
    const s = this.s, p = PIECES[s.place.id]; this.ghost = s.f.twin(); this.gt = 0; this.gn = 0; this.halo = 1; this.h.hint('');
    const on = s.place.spots.some(i => s.f.sockets[i].id && i !== s.place.at), q = s.f.sockets[s.place.at], belt = this.newRule === 'belt' && s.f.sockets[s.place.at].far, text = on ? `Tap a lit ring to move it. On another gate they add up${p.n ? `: ×${p.n} on ×${p.n} is ×${2 * p.n}` : ''}.` : belt ? 'This row rides to and fro. Tap a lit ring to move it.' : s.place.spots.length > 1 ? 'Tap a lit ring to move it. Slide to try the cup.' : s.place.was[0] ? `It goes on top: now ×${q.n}.` : 'This is the only place for it.';
    root.querySelectorAll('.callout').forEach(e => e.remove()); this.panel = el('div', 'prput live', `<b>${p.name}</b><span>${text}</span>`);
    this.go = button('Put it here', '', () => { if (this.s.place) this.s.put(); }); this.go.classList.add('prgo', 'live'); root.append(this.panel, this.go); sfx('snap');
  }
  // a piece can be moved until the cup is empty: only the balls show whether it stands well
  mover(s) {
    const on = !!s.undo && !s.busy && !s.over && !(s.flood > 0) && !this.o.demo; if (on === !!this.mv) return; if (!on) { this.mv.remove(); this.mv = null; return; }
    this.mv = button('Move it', 'prmove', () => { if (!this.paused && !this.choosing) { S.seen.pourmove = 1; this.s.back(); } }); this.h.box.insertBefore(this.mv, this.h.box.lastChild);
  }
  fresh() { this.ghost = this.s.f.twin(); this.gt = 0; }
  placed() { this.panel.remove(); this.go.remove(); this.panel = this.ghost = null; }

  // ---------- camera: still while you aim, a lean towards whatever is worth looking at ----------
  lens(dt) {
    if (this.sk !== view.safe.b) this.resize(); const s = this.s, c = this.C2, hot = clamp((s.stock - 250) / 900, 0, 1), fl = s.flood > 0 ? 1 : 0;
    this.roll = damp(this.roll, s.f.lean * .017, 7, dt); const d = s.place ? .9 : (fl ? .4 : hot * .4 + this.cheer * .4) - Math.abs(this.roll) * 34, y = s.place ? -.5 : this.cheer * .3;
    c.d = damp(c.d, d, 2.2, dt); c.y = damp(c.y, y, 2.2, dt);
  }

  // The numbers sit at the very edges here, so a punch is a nudge.
  punch(k = 1) { this.kick = Math.max(this.kick, Math.min(.16, k * .16 * (S.set.shake ? 1 : .3))); }

  // ---------- counters and words ----------
  words(dt) {
    const s = this.s, h = this.h, w = s.fence; const whole = !s.endless && w.low >= .5; h.set('f', 'Fence ' + Math.ceil(w.hp - .01) + (s.board.halves && w.hp >= w.max * OVER - 1 && !s.starred && !this.mv ? ' max' : '') + (whole ? ' ★' : '')); if (!s.endless && !whole && !this.halved && !(s.over < 0)) { this.halved = 1; this.shout('Fence below half', 'That star is gone', 'bad', 5); } this.dryT = Math.max(0, (this.dryT || 0) - dt); h.p.f.e.classList.toggle('bad', w.hp < w.max / 2);
    if (s.starred && !this.won) { this.won = 1; h.p.b.e.style.display = ''; h.p.b.e.classList.add('got'); h.set('b', (s.flood > 0 && s.best < s.goal ? s.keg : s.goal) / 1000 + 'K!', true); }
    if (h.br) { h.br.classList.toggle('prhalf', !!s.boss && s.boss.stage === 1); }
    if (s.boss) h.bar(bossBar(s.boss), s.boss.name, 1);
    else if (s.state === 'won' || s.over > 0) h.bar(0, BOSSES[s.o.boss ?? s.o.region ?? 0].name, 1);
    else { // how much of this wave is still coming
      const p = s.plan, k = s.state === 'wave' ? clamp((p.i - (p.crowd ? Math.min(1, s.left / p.crowd) : 0)) / p.n, 0, 1) : s.wave ? 1 : 0;
      h.bar(k, !s.endless && s.wave >= s.waves && s.state !== 'wave' ? 'Now: ' + BOSSES[s.o.boss ?? s.o.region ?? 0].name : (s.endless ? 'Wave ' + Math.max(1, s.wave) : `Wave ${Math.max(1, s.wave)} of ${s.waves}`) + (s.state !== 'wave' || !p.kind ? '' : p.kind === 'wreck' ? ', then the Wrecker' : ', then runners')); // who comes last is no secret
    }
    hum('pour_hose', !this.paused && !this.choosing && s.shots.length && s.stock > 90 ? clamp(Math.log10(s.stock / 60) * .22, .06, .42) : 0, .9 + clamp(s.stock / 4000, 0, .35)); const dr = s.flood > 0 ? 0 : s.boss ? .7 : s.stock > 400 ? .6 : s.foes.length > 40 ? .4 : 0; if (dr !== this.dr) { this.dr = dr; drive(dr); }
    if (this.never && !window.__bot) { const on = s.poured < 14 && !input.down && s.t > .6 && !s.over; if (on !== !!this.teach) { this.teach?.remove(); this.teach = on ? root.appendChild(el('div', 'prthumb', '<i></i><i></i>')) : null; } }
    if (this.panel || s.over) return h.hint(''); let t = ''; if (this.tell && this.time - (this.shT ?? -9) >= 1.2) { this.shout(...this.tell); this.tell = null; } // the numbers of a wave wait for their turn
    this.hinted ||= HINTS.map(() => 0); // nobody needs to be told the same thing for longer than it takes to read it three times
    for (const [i, [on, text, max = 8]] of HINTS.entries()) if (this.hinted[i] < max && on(s, this)) { this.hinted[i] += dt; t = text; break; }
    if (typeof t === 'function') t = t(s, this);
    // a line stays long enough to be read, and does not flicker
    if (t !== this.line && (this.time - (this.lineT || -9) > (t ? .9 : 1.6))) { this.line = t; this.lineT = this.time; h.hint(t); h.he?.classList.add('low'); }
  }
  shout(t, sub, cls = '', rank = 1) { if (this.o.demo || (this.time - (this.shT ?? -9) < 1.2 && rank < this.shR)) return; this.shT = this.time; this.shR = rank; callout(t, sub, cls); }
  // The count in the tray passes a round number.
  stepUp(n, flood) {
    const big = n >= 500, p = this.at(0, 1.5, 1.2); this.bump = big ? 1.6 : 1;
    sfx(n >= 1000 ? 'jackpot' : n >= 500 ? 'popup_big' : 'streak', { vol: n >= 1000 ? .8 : .5, rate: 1 + STEPS.indexOf(n) * .05, vary: 0 });
    this.bits.burst(p[0], p[1], p[2], C_GOLD, big ? 34 : 14, { v: 6, up: 8, s: 1.1, floor: -99, life: .9, glow: .4 });
    if (big) { this.punch(n >= 1000 ? .7 : .4); this.shake.add(n >= 1000 ? .25 : .12); }
    if (WORDS[n] && n !== (flood ? this.s.keg : this.s.goal) && !(this.shouted >= n)) { this.shouted = n; this.shout(WORDS[n], flood ? this.s.flood > 0 || this.s.f.balls.length > 20 ? 'and still coming' : 'out of the barrel' : 'out of one cup', n >= 1000 ? 'huge' : 'prize', 3); }
  }
  // The barrel has creaked long enough.
  bursts(s) {
    if (this.o.demo) return; S.seen.pourflood = 1; theme('pour_flood', { cut: 1 }); this.punch(1.2); this.shake.add(.9); look.flash = .45; this.burst = 1;
    const q = s.boss?.quick; if (q > .6) this.shout('Fast work!', q > .8 ? 'He flies: twice as far to walk' : 'He flies: further to walk', 'huge', 5); else this.shout('Half way!', s.starred ? 'The barrel breaks' : `${full(s.keg)} out of the barrel is a star`, 'huge', 5); this.bits.burst(-4.3, 1.6, -2.7, 0xe0b27a, 40, { v: 8, up: 9, s: 1.7 }); this.bits.burst(-4.3, 1.8, -2.7, 0xffffff, 40, { v: 7, up: 11, s: 1 }); this.rings.add(-4.3, -2.7, 5, C_GOLD, .6);
    sayOnce('ann_06');
  }
  dispose() { hum('pour_hose', 0); super.dispose(); }
}
const C_GOLD = 0xffb92e, ICE = 0x9fd6ff;

// ---------- what the rules report, as noise, sparks and words ----------
const ON = {
  pour(e, s) { sfx('pour_tip', { vol: .5, gap: .3 }); if (this.first && !this.toldRings) { this.toldRings = 1; this.shout('Follow the slider', 'It goes to ring 1, then ring 2', 'prize', 3); } else if (this.newRule && RULE[this.newRule] && !this.toldRule) { this.toldRule = 1; this.shout(...RULE[this.newRule], 'prize', 3); } },
  drop() { },
  swap() { this.swapT = 1; },
  cup() { sfx('cup', { vol: .25, rate: .9 }); },
  gate(e, s) {
    this.gated++; e.g.hot = 1; const p = s.landing, up = Math.floor(Math.log2(1 + (p?.out || 0)) * .8);
    if (e.g.bad) { small('gate_bad', { vol: .22, gap: .14, rate: 1.2 }); return; }
    small('pour_gate', { vol: e.g.heats ? .8 : .6, gap: .04, vary: 0, rate: note(clamp(up + (e.g.y > 7 ? 0 : e.g.heats ? 1 + (e.g.n - 3) * 2 : 2) - 2, 0, 9)) });
    if (e.g.kind === 'big' && e.n > 1) { small('cup', { vol: .45, rate: .8, gap: .22 }); this.bits.burst(...this.at(e.x, e.y, .8), C_GOLD, 5, { v: 2.5, up: 2.5, floor: -99, life: .5 }); }
    if (e.g.kind === 'hot') small('fire', { vol: .16, gap: .3 });
  },
  // the slider climbs, or cools
  gear(e, s) {
    const g = s.f.gates[e.g.i] || e.g, p = this.at(s.f.gx(g), g.y - .95, 1.1);
    if (e.d < 0) { // one step colder
      sfx('peg', { vol: .4, rate: .6 + .06 * e.n }); const L = this.labels; L.pops = L.pops.filter(q => !q.gear); L.pop('×' + e.n, p[0], p[1], p[2], ICE, .62, { jit: 0, life: .7, up: -.15 }); L.pops.at(-1).gear = 1; if (!this.toldCool && this.first && !s.flood) { this.toldCool = 1; this.shout('The slider cools', `No balls on it: ×${e.n} now`, 'bad', 3); } return;
    }
    sfx('streak', { vol: .7, rate: e.n > 4 ? 1.5 : 1.25, vary: 0 }); this.bits.burst(p[0], p[1], p[2], C_GOLD, 16 + e.n * 4, { v: 4, up: 6, floor: -99, life: .7, glow: .4 }); this.punch(.16); this.gearT = 1;
    if (!this.toldGear && this.first && this.time - (this.shT ?? -9) > (this.toldCool ? 1.5 : 3.6)) { this.toldGear = 1; this.shout('The slider: ×' + e.n + '!', 'Stay with it', 'prize', 3); } else if (e.n >= g.base + 3 && !this.toldTop) { this.toldTop = 1; this.shout('Slider at ×' + e.n + '!', 'That is all it has', 'prize', 3); } else { const L = this.labels; L.pops = L.pops.filter(q => !q.gear); L.pop('×' + e.n + '!', p[0], p[1], p[2], COL.coin, .95, { jit: 0, life: .9, up: -.35 }); L.pops.at(-1).gear = 1; } // one at a time, never a pile
  },
  // a gate you built counts down while you pour on it, and up again when you do not
  dryer(e, s) {
    const g = e.g; if (g.fresh && g.rich && e.d > 0) { // it has rested all the way
      const p = this.at(s.f.gx(g), g.y + .3, .9); sfx('coin', { vol: .5, rate: 1.4 }); this.bits.burst(...p, C_GOLD, 14, { v: 4, up: 4, floor: -99, life: .6, glow: .4 }); if (!this.toldRich && s.state !== 'won') { this.toldRich = 1; this.shout(`Rested: ×${g.n}!`, 'Pour on it while it lasts', 'prize', 2); } return;
    }
    if (e.d > 0) { if (g.n === g.full) small('peg_2', { vol: .3, rate: 1.5, gap: .2 }); return; }
    small('peg', { vol: .22, rate: .6 + .5 * g.n / g.full, gap: .1 }); // the first time it says so at once, not when the gate is empty
    if (!this.toldDry && !S.seen.pourdry) { this.toldDry = 1; this.shout(`×${g.n - e.d} is now ×${g.n}`, 'Your gates run dry. Rest them', 'bad', 4); }
    if (g.n > 1) return; this.dryT = 2.5; sfx('pour_chute', { vol: .2, rate: 1.6, gap: .5 });
  },
  // a mouth has had enough for a while
  stuffed(e) { const L = this.labels, k = e.side > 0 ? 'r' : 'l'; L.pops = L.pops.filter(q => q.eat !== k); sfx('pour_chute', { vol: .6, rate: .7 }); sfx('door_shut', { vol: .4 }); const X = e.side * 3.72; this.bits.burst(...this.at(X, .8, 1), 0x6b2447, 10, { v: 3, up: 4, floor: -99, life: .5 }); if (!this.toldFull) { this.toldFull = 1; this.shout('Mouth stuffed', 'It spits balls back, for 4 seconds', 'prize', 2); } },
  spit() { small('pour_boing', { vol: .2, gap: .12, rate: 1.4 }); },
  pin(e) { sfx('pour_gate', { vol: .8, rate: note(e.n), vary: 0, gap: .02 }); this.bits.burst(...this.at(e.p.x, e.p.y, .6), C_GOLD, 4, { v: 2.5, up: 2.5, floor: -99, life: .4, glow: .4 }); },
  pins(e, s) { if (!e.n) { sfx('peg', { vol: .4 }); return; } sfx('jackpot', { vol: .8 }); sfx('popup_big'); this.punch(.7); this.shake.add(.25); look.flash = .16; this.stop(.09); this.pinT = 1; for (const p of s.f.pins) this.bits.burst(...this.at(p.x, p.y, .6), C_GOLD, 7, { v: 4, up: 5, floor: -99, life: .7, glow: .4 }); this.shout('All nine!', 'Every ball doubles', 'prize', 3); },
  spring(e) { e.s.hot = 1; small('pour_boing', { vol: .5, gap: .09 }); },
  knock() { small('hit_wood', { vol: .12, gap: .08, rate: 1.7 }); },
  catch(e, s) {
    this.jolt = 1; small('pour_tray', { vol: .34 + Math.min(.3, e.v * .03), gap: .07, vary: .12 }); if (e.mend) { this.mendT = 1; small('peg_2', { vol: .16, gap: .16, rate: .8 }); }
    if (s.stock > 260 && s.state !== 'won' && this.spill.length < 40 && Math.random() < .35) this.spill.push({ x: e.x, y: .7, d: .5, vx: (Math.random() - .5) * 3, vy: 5 + Math.random() * 4, vd: 3 + Math.random() * 2, big: e.v > 1 });
  },
  star(e, s) { sfx('star'); sfx('jackpot'); this.punch(.9); this.shake.add(.35); look.flash = .2; this.bump = 2; this.starT = 1; const p = this.at(0, 1.5, 1.2); this.bits.burst(p[0], p[1], p[2], C_GOLD, 60, { v: 7, up: 11, s: 1.4, floor: -99, life: 1.1, glow: .5 }); const n = e.flood ? s.keg : s.goal; this.shouted = Math.max(this.shouted || 0, n); this.shout(full(n) + '!', `Out of ${e.flood ? 'the barrel' : 'one cup'}. That is a star.`, 'huge', 5); },
  lost(e) {
    this.lostT = this.time; sfx('pour_chute', { vol: .34, gap: .2, vary: .16 }); this.chew = e.x > 0 ? 1 : -1; this.chewT = .25;
    const k = e.x > 0 ? 'r' : 'l'; (this.eaten ||= { l: 0, r: 0 })[k] += e.v; if (this.time - (this['lp' + k] || 0) > (this.meals < 6 ? 1.1 : .6)) { this['lp' + k] = this.time; const long = this.meals < 5 && !this.s.board.halves && !this.s.toll, X = long ? 3.1 : 3.75, p = this.at(e.x > 0 ? X : -X, 1, 1); this.meals++; this.labels.pop(long ? fmt(this.eaten[k]) + ' eaten' : '-' + fmt(this.eaten[k]), p[0], p[1], p[2], COL.bad, this.meals < 6 ? .5 : .62, { up: 1, life: this.meals < 6 ? 1 : .6, jit: 0 }); this.labels.pops.at(-1).eat = k; this.eaten[k] = 0; }
  },
  // a cup is down: this is what it came to
  poured(e, s) {
    const p = e.p; if (p.flood || p.out < 1) return; const best = p.out >= (this.top || 1), hi = s.toll || s.board.halves, q = this.at(-.9, hi ? 2.26 : 1.5, 1.6); this.top = Math.max(this.top || 1, p.out);
    this.labels.pops = this.labels.pops.filter(q => !q.cup); this.labels.pop(fmt(p.out), q[0], q[1], q[2], best ? COL.coin : COL.white, hi ? best ? .82 : .7 : best ? 1.1 : .8, { jit: 0, life: best ? 1.6 : .9, up: hi ? .05 : best ? .25 : 1.1 }); this.labels.pops.at(-1).cup = 1; if (best && p.out > 60) sfx('coin', { vol: .5, rate: .8 });
    const how = best && p.out >= 150 && s.recipe(p); if (how) { const L = this.labels, r = this.at(-.3, hi ? 3 : 2.5, 1.6); L.pops = L.pops.filter(q => !q.how); L.pop('Best cup: ' + how, r[0], r[1], r[2], COL.coin, hi ? .44 : .5, { jit: 0, life: 2.4, up: hi ? .02 : .2 }); L.pops.at(-1).how = 1; }
  },
  // upstairs
  fire(e, s) {
    this.recoil = 1; const k = clamp((s.rate || 9) / 300, 0, 1); shelf('shot_pea', { vol: .2 + k * .12, gap: .055 - k * .02, rate: .8 + k * .5, vary: .12 });
    if (k > .4) shelf('shot_scatter', { vol: .2 * k, gap: .1, rate: 1.1 });
    if (e.k & HOT) shelf('fire', { vol: .12, gap: .16 });
  },
  hat() { sfx('sword', { vol: .4 }); this.hatT = .6; if (this.s.wave > 1) sayOnce('ann_43', .6); },
  pop(e, s) {
    const f = e.f, br = f.type === 'brute' || f.type === 'wreck', x = f.x, z = f.z; this.bits.burst(x, .7, z, D.FC[f.type] || 0x8a3463, br ? 20 : 4, { v: 3.6, up: 4, s: br ? 1.6 : .85, glow: e.k & HOT ? .5 : 0 });
    shelf('husk_pop', { vol: br ? .7 : .38, gap: .045, vary: .3 }); if (this.fly.length < 46) this.fly.push({ x, y: .4, z, vx: 2.5 + Math.random() * 5, vy: 5 + Math.random() * 5, vz: -1.5 + Math.random() * 3.5, r: 0, w: (Math.random() - .5) * 18, t: 0, type: f.type, s: f.size, ph: f.ph });
    if (br) { this.shake.add(.25); this.stop(.05); this.rings.add(x, z, 2.6, C_GOLD, .4); }
    if (f.type === 'wreck') { sfx('jackpot', { vol: .7 }); sfx('jar_burst', { rate: .8 }); this.punch(.7); this.shake.add(.4); look.flash = .16; this.bits.burst(x, 1.5, z, C_GOLD, 34, { v: 7, up: 8, s: 1.4 }); this.shout('Wrecker stopped!', '', 'prize', 3); S.seen.pourwreck = 1; }
  },
  gnaw(e) { this.bitten = (this.bitten || 0) + e.k; if (this.bitten >= 1 && this.time - (this.biteT ?? -9) > .8) { this.biteT = this.time; this.labels.pop('-' + Math.round(this.bitten), FENCE + .3, 1.75, -.9, COL.bad, this.bitten > 9 ? 1 : .66, { jit: 0, life: 1, up: .7 }); this.bitten = 0; } sfx('hit_wood', { vol: .5, gap: .22, rate: .8 }); if (this.time - (this.gn2 || 0) > .5) { this.gn2 = this.time; this.hurtFx = Math.max(this.hurtFx, .35); this.shake.add(.08); this.bits.burst(FENCE, .8, -1.5, 0xe0b27a, 3, { v: 2, up: 3 }); } },
  // the run
  wave(e, s) {
    if (this.wasBoss) { this.wasBoss = 0; theme('pour'); } const light = e.n < 2 && s.ease < 1; // how many, and what you make: both numbers, so that a loss is no riddle
    if (e.n > 1 || !this.first || light) this.tell = [light ? 'Lighter this time' : e.last ? 'Last wave' : 'Wave ' + e.n, light ? Math.round(100 - 100 * s.ease) + '% fewer. The stars still count' : full(e.size) + ' coming' + (e.makes ? `. You make ${full(near(e.makes))} a second` : ''), e.last ? 'bad' : '', 1]; if (e.n > 1) sfx('horn', { vol: .4 });
  },
  // the moment of the wave: runners, or him with the ram
  rush(e, s) {
    sfx('horn', { vol: .55, rate: .8 }); this.shake.add(.12); if (!e.kind) return; const k = 'told_' + e.kind, w = e.kind === 'wreck'; if (w) { sfx('boss_step', { vol: .7 }); this.shake.add(.2); }
    this.shout(w ? 'The Wrecker!' : 'Runners!', w ? `${full(s.plan.rush.wreck)} balls stop him` : this[k] ? '' : 'Five seconds to the fence', 'bad', 3); this[k] = 1;
  },
  // once, on the first level: a husk comes up the pipe and gets stuck in the gun, just when the runners come
  jam(e, s) { sfx('horn', { vol: .55, rate: .8 }); sfx('pour_chute', { vol: .7, rate: .6 }); sfx('jar_crack', { vol: .5 }); this.punch(.5); this.shake.add(.35); this.shout('Stuck in the gun!', 'Pour: pressure shoots him out', 'bad', 6); },
  unjam(e, s) {
    sfx('jar_burst', { rate: .8 }); sfx('popup_big'); sfx('jackpot', { vol: .6 }); this.punch(1); this.shake.add(.6); look.flash = .25; this.stop(.07); this.bits.burst(-1.4, 1.3, -1.35, C_GOLD, 40, { v: 9, up: 5, vx: 7, s: 1.3 });
    this.fly.push({ x: -1.2, y: 1.2, z: -1.4, vx: 11, vy: 7, vz: 0, r: -1.3, w: -16, t: 0, type: 'runner', s: 1.5, ph: 0 }); this.shout('Out he flies!', `${full(Math.round(e.stock))} balls behind him`, 'huge', 6);
  },
  // it is over, and he sells what he did not need
  sell(e) { sfx('jackpot', { vol: .7 }); this.shout(`${full(e.n)} left over`, 'He sells them for coins', 'prize', 7); },
  smash(e, s) {
    sfx('door_bang'); sfx('boss_step', { vol: .9 }); this.shake.add(.6); this.hurtFx = .5; this.stop(.06); this.bits.burst(FENCE, .8, -1.5, 0xe0b27a, 26, { v: 6, up: 7 });
    this.shout('He hit the fence', this.toldSmash ? '' : 'He will come back', 'bad', 4); this.toldSmash = 1;
  },
  crash(e) { shelf('door_bang', { vol: .3, gap: .09, rate: 1.4, vary: .2 }); this.bits.burst(FENCE, .7, e.f.z, 0xe0b27a, 5, { v: 4, up: 4 }); this.shake.add(.05); },
  patch(e) { this.fix = 1; sfx('build', { vol: .6 }); this.labels.pop('+' + Math.round(e.k), FENCE + .2, 1.9, -1.5, COL.good, .8, { jit: 0, life: 1.1, up: .8 }); },
  clear(e, s) { if (this.first && e.wave === 1) sayOnce('ann_41'); sfx('confirm'); this.fix = 1; if (!s.endless && e.wave >= s.waves) this.shout('Now the boss', BOSSES[s.o.boss ?? s.o.region ?? 0].name, 'bad', 2); else this.shout('Clear!', '', 'prize', 1); for (const q of e.grew) { this.newest = q.i; this.newT = 1; const p = this.at(s.f.gx(q), q.y + .75, 1); this.labels.pop('Now ×' + q.n, p[0], p[1], p[2], COL.coin, .7, { jit: 0, life: 1.4, up: .4 }); this.bits.burst(...this.at(s.f.gx(q), q.y, .6), C_GOLD, 16, { v: 4, up: 5, floor: -99, life: .7, glow: .3 }); } },
  offer() { sfx('toll', { vol: .5 }); sayOnce('ann_17', .5); },
  built(e, s) {
    if (e.again) { sfx('snap'); this.newest = e.at; this.newT = 1; return; }
    if (e.id === 'cup') { sfx('evolve', { vol: .6 }); this.shout('Bigger cup', `Now ${s.cup.max} balls`, 'prize', 2); this.cupT = 1; return; }
    if (e.id === 'planks') { sfx('build'); sfx('evolve', { vol: .5 }); this.shout('Good as new', `The fence holds ${s.fence.max}`, 'prize', 2); this.fix = 1; return; }
    const q = s.f.sockets[e.at], p = this.at(q.x, q.y, .6); sfx('build'); sfx('snap'); this.punch(.35); this.bits.burst(...p, C_GOLD, 22, { v: 4, up: 5, floor: -99, life: .7, glow: .3 }); this.newest = e.at; this.newT = 1;
    if (e.stacked) this.shout('×' + q.n, 'Two gates in one', 'prize', 2);
  },
  // him
  boss(e, s) {
    theme('boss'); this.wasBoss = 1; sfx('boss_roar'); sfx('horn', { vol: .5 }); this.shake.add(.35); bossCard({ img: 'por_boss_' + (e.b.n + 1), name: e.b.name, line: e.b.line, ms: 2000 }); this.slow = 1.5;
  },
  late(e, s) { sfx('boss_roar'); this.roarT = .7; this.shake.add(.3); this.shout('He is coming', 'He has waited long enough', 'bad', 7); },
  roar(e, s) { sfx('boss_roar', { vol: .7, gap: .5 }); this.roarT = .7; this.shake.add(.25); warm('pour_flood'); },
  sign(e, s) { const g = s.f.gates[e.s.g], p = this.at(s.f.gx(g), g.y, .8); sfx('popup_big'); sfx('pour_sign'); this.shake.add(.3); this.bits.burst(...p, 0x8a3463, 16, { v: 4, up: 4, floor: -99 }); sayOnce('ann_20', .5); },
  signhit(e) { sfx('jar_crack', { vol: .3, gap: .07, vary: .2 }); },
  unsign(e, s) { const g = s.f.gates[e.s.g]; if (!g) return; const p = this.at(s.f.gx(g), g.y + .3, .9); sfx('close'); sfx('shield_break', { vol: .6 }); this.bits.burst(...p, 0xffe3ec, 24, { v: 5, up: 6, floor: -99 }); this.toss.push({ x: s.f.gx(g), y: g.y + .4, d: .8, vx: 2, vy: 4, r: 0, w: 5, sx: g.w }); if (!s.flood) this.shout('Sign gone', '', 'prize', 2); },
  lock(e, s) { sfx('popup_big'); sfx('door_shut'); this.shake.add(.3); this.lockT = 1; this.shout('Cup locked', 'Tap! Each tap skips an hour', 'bad', 4); },
  skip(e, s) { sfx(e.tap ? 'coin' : 'peg', { vol: .6, rate: 1.3 - e.left * .08 }); this.lockT = 1; const p = this.at(s.cup.x, 12.1, 1.6); this.labels.pop('-1 hour', p[0], p[1], p[2], COL.good, .6, { jit: .2, life: .6, up: 1 }); },
  unlock(e, s) { sfx('close'); sfx('confirm'); if (!s.flood) this.shout('Open!', '', 'prize', 2); this.cupT = 1; },
  booth(e) { sfx('popup_big'); sfx('toll'); const w = e.side > 0 ? 'left' : 'right'; this.shout(this.toldToll ? 'He swaps sides' : 'Toll booth', this.toldToll ? `Now pour ${w}` : `He keeps the ${e.side > 0 ? 'right' : 'left'}: pour ${w}`, 'bad', 3); this.toldToll = 1; },
  boothdown() { sfx('door_shut'); this.shake.add(.25); },
  toll() { small('coin', { vol: .26, gap: .1, rate: .6 }); }, // (the booth itself says whose they are)
  lean(e) { sfx('door_bang'); sfx('rush', { vol: .5 }); this.shake.add(.3); this.shout('He tips the board', e.side > 0 ? 'Everything slides right' : 'Everything slides left', 'bad', 3); },
  unroll() { sfx('card'); sfx('popup_big'); this.shake.add(.25); this.shout('Small print', 'Pour on one spot until it tears', 'bad', 3); },
  read(e) { small('card', { vol: .3, gap: .08, vary: .3 }); },
  torn(e, s) { const x = -3.6 + e.p.i * 1.8, y = s.f.sheet?.y ?? 7; sfx('close'); sfx('shield_break', { vol: .6 }); this.bits.burst(...this.at(x, y, .7), 0xfff1d6, 26, { v: 5, up: 5, floor: -99 }); this.toss.push({ x, y, d: .6, vx: (Math.random() - .5) * 3, vy: 3, r: 0, w: 6, paper: 1 }); this.labels.pop('Torn!', ...this.at(x, y + .6, 1), COL.good, .8, { jit: 0, life: .8, up: 1 }); },
  // half way: he falls into the barrel. It creaks first, then it goes
  flood(e, s) { this.stop(.38); this.later = .36; sfx('pour_barrel'); this.creak = 1; if (s.boss?.quick) sfx('rush', { vol: .7 }); },
  thud(e) { const b = e.b; sfx('boss_step', { vol: 1, rate: .8 }); this.shake.add(.3 + .5 * b.quick); this.bits.burst(b.x, .5, b.z + .6, 0xe0c090, 30, { v: 6, up: 5, s: 1.7 }); this.rings.add(b.x, b.z, 2 + 2 * b.quick, 0xffffff, .4); },
  dry(e, s) { const b = s.boss; if (!b) return; let on = s.stock; for (const q of s.f.balls) on += q.v; if (b.hp > b.max * .25 && b.hp > on) this.shout('Barrel empty', 'Finish him with the cup', 'bad', 3); }, // (not when what is on its way will do it)
  slam() { if (!this.toldSlam) { this.toldSlam = 1; this.shout('He is at the fence', 'Finish him!', 'bad', 5); } sfx('boss_step', { vol: 1 }); this.shake.add(.55); this.hurtFx = 1; this.bits.burst(FENCE, .6, -1.5, 0xe0b27a, 16, { v: 5, up: 6 }); },
  bossdead(e, s) {
    this.bits.burst(e.x, 2, e.z, 0x8a3463, 70, { v: 9, up: 9, s: 2.2 }); this.bits.burst(e.x, 2, e.z, C_GOLD, 60, { v: 8, up: 11, s: 1.4 }); this.rings.add(e.x, e.z, 7, C_GOLD, .8);
    sfx('die'); sfx('jar_burst', { rate: .7 }); sfx('jackpot'); this.stop(.12); this.slow = 1.1; this.punch(1.3); this.shake.add(1); look.flash = .55; this.cheer = 1; for (let i = 0; i < 60; i++) this.spill.push({ x: (Math.random() - .5) * 5.4, y: .5, d: .4, vx: (Math.random() - .5) * 7, vy: 9 + Math.random() * 12, vd: 2 + Math.random() * 4, big: Math.random() < .25 }); this.shout('Gone!', `${full(Math.round(s.caught))} balls in all`, 'huge', 6);
  },
  end(e, s) {
    hum('pour_hose', 0); if (this.toldDry) S.seen.pourdry = 1; if (e.win) { S.seen.pour = 1; S.seen['pour_' + s.twist] = 1; this.cheer = 1; } else { sfx('die'); sfx('door_burst'); this.shake.add(.8); this.hurtFx = 1; this.shout('The fence fell', s.because, 'bad', 6); }
    this.h.hint(''); this.finish(s.result(), e.win ? .7 : 1.9);
  },
};
