// The Pour on screen. The rules are in sim/pour*.js, the models in pour_models.js, the picture itself in pour_draw.js.
import { View, T, S, input, sfx, look, callout, bossCard, theme, drive, voice } from './base.js';
import { PourSim, pourBot, PIECES, BOSSES, FENCE, HOT } from '../sim/pour.js';
import { bossBar } from '../sim/pour_boss.js';
import { COL } from '../core/fx.js';
import { clamp, damp, fmt, full } from '../core/rng.js';
import { view } from '../core/engine.js';
import { el, root, button } from '../ui/ui.js';
import { LIP } from './pour_models.js';
import * as D from './pour_draw.js';

export const LEAN = 28 * Math.PI / 180; // the board leans back this much, and the camera looks straight at it
const CS = Math.cos(LEAN), SN = Math.sin(LEAN), FOV = 28, HALFW = 5.4, NUM = [16.55, .53], FOOT = [-1.12, .94]; // the ammunition number and the foot of the tray, as height on the board and distance in front of it
// The counts of the tray climb this ladder: the more there is, the higher it rings. F, G, A and C are recorded, the rest is speed.
// Small noises share two budgets, one for the field and one for the shelf, so that a thousand balls sound like many and not like static,
// and his gun is heard over them. The tray never has to queue: its rising note is the point.
const spent = [0, 0]; let beat = 0; const small = (name, o, ch = 0) => { const n = Math.floor(performance.now() / 60); if (n !== beat) { beat = n; spent.fill(0); } if (spent[ch] > 1) return; spent[ch]++; sfx(name, o); };
const shelf = (name, o) => small(name, o, 1);
const PEGS = [['peg_1', 1], ['peg_2', 1], ['peg_3', 1], ['peg_4', 1], ['peg_4', 2 ** (2 / 12)]];
const ring = (step, vol, gap, tray) => { const [n, r] = PEGS[((step % 5) + 5) % 5]; (tray ? sfx : small)(n, { rate: r * 2 ** (Math.floor(step / 5) - 1), vary: 0, vol, gap }); };
const STEPS = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
const WORDS = { 500: 'Five hundred!', 1000: 'A thousand!', 2500: '2,500!', 5000: 'Five thousand!', 10000: 'Ten thousand!', 25000: 'Too many!' };
const said = new Set(); const sayOnce = (id, p = 1) => { if (said.has(id) || Math.random() > p) return; said.add(id); voice(id); };

// ---------- one line at a time. The first that fits is shown ----------
const HINTS = [
  [(s, v) => v.first && s.poured < 14, 'Hold to pour. Slide to aim.', 99],
  [(s, v) => s.flood > 0, 'Slide! All of it, all at once.'],
  [(s, v) => s.f.signs.length, 'His sign blocks your gate. Pour on it!'],
  [(s, v) => s.stock < 1 && s.foes.some(f => f.x < 2.4), 'He is out of balls. Pour!', 20],
  [(s, v) => s.t - s.fence.hit < 1.2 && s.fence.hp < 85, 'They bite the fence. If it falls, you lose.'],
  [(s, v) => v.first && s.wave < 5 && s.poured > 30 && v.need > s.stock * 1.2 && s.stock > 0, (s, v) => `He has ${fmt(s.stock)}. They need ${fmt(Math.ceil(v.need))}.`],
  [(s, v) => v.first && s.poured < 60 && v.gated > 0, 'Every ball through the ×3 becomes three.'],
  [(s, v) => v.first && s.wave < 3 && v.time - v.lostT < 2.5, 'Plum chutes eat balls. Aim for the tray.', 5],
  [(s, v) => v.first && s.wave > 2 && !s.boss && s.best < s.goal && s.cup.n > s.cup.max * .8, 'Pour a whole cup in one go for the star.', 5],
  [(s, v) => v.first && s.wave < 3 && s.cup.n < 3 && v.flow, 'The cup fills itself. Let go for a moment.', 4],
];

export class PourView extends View {
  constructor(o) {
    super(o, { fov: FOV, near: 58, far: 150, labels: 500, bits: 300 });
    const s = this.s = new PourSim(o); this.first = !S.seen.pour && !o.endless;
    this.help = 'Hold to pour, slide to aim. What lands in the tray is what he shoots. After each wave you add a piece to the field.';
    this.light({ size: 15, map: 1024, dir: [-5, 14, 7] }); this.rig.follow(0, -3, 3); this.addSea({ y: -15, size: 300, far: 190 });
    this.look = { focus: .5, band: .46, soft: .2, blur: .5, vig: .24 };
    this.C2 = { x: 0, y: 0, d: 0 }; D.build(this);
    // what the thumb is doing, and what the screen is still showing
    this.was = false; this.held = 0; this.still = 0; this.flow = false; this.show = 0; this.count = 0; this.bump = 0; this.mark = 0; this.gated = 0; this.lostT = -9;
    this.recoil = 0; this.cheer = 0; this.tilt = 0; this.fly = []; this.spill = []; this.toss = []; this.pulse = 0; this.told = 0; this.fix = 0;
    this.resize(); if (o.demo) return;
    const h = this.hud(); h.box.classList.add('pr'); h.pill('f', 'shield', '100'); h.pill('b', 'star', '0'); h.gap(); this.pauseBtn(); h.bar(0, '');
    h.p.b.e.classList.add('prgoal'); this.brief(o.name || 'The Pour', 'They want in. You have a cup.');
  }
  // Straight at the board, and just far enough back: the numbers over their heads stay clear of the bar at the top,
  // the tray clear of the words at the bottom, whatever the phone and its notch.
  resize() {
    const t = Math.tan(FOV / 2 * Math.PI / 180), w = view.w, h = view.h; this.sk = view.safe.t + view.safe.b * 99; this.camera.aspect = view.aspect;
    const top = view.safe.t + 68 + 32, low = Math.max(9, view.safe.b - 6) + 42, px = (v, d) => (v - this.cy) / ((this.dist - d) * t) * h / 2; // pixels above the middle
    let s = w / (2 * HALFW); this.cy = 0; for (let i = 0; i < 4; i++) { this.dist = h / (2 * s) / t; const span = px(NUM[0], NUM[1]) - px(FOOT[0], FOOT[1]); s *= Math.min(1, (h - top - low) / span); }
    this.dist = h / (2 * s) / t; this.half = h / (2 * s); this.cy += (px(FOOT[0], FOOT[1]) + h / 2 - low) / (h / 2) * (this.dist - FOOT[1]) * t; this.low = this.cy - this.half; this.place();
  }
  place() {
    const c = this.C2, q = this.at(-.22 + c.x, this.cy + c.y, this.dist - c.d); this.camera.position.set(q[0], q[1], q[2]); this.camera.rotation.set(-LEAN, 0, 0);
  }
  // From the field (x, height, how far in front of the board) to the world.
  at(x, y, d = 0) { return [x, (y - LIP) * CS + d * SN, -(y - LIP) * SN + d * CS]; }
  get unit() { return view.w / (2 * this.half * view.aspect); } // pixels in one step of the field

  update(dt) {
    if (!this.o.demo) this.ask(this.s); const k = this.tick(dt), s = this.s;
    if (window.__bot && !s.over) pourBot(s, window.__bot); else if (!this.paused && !this.choosing) this.control(dt);
    if (k > 0 && !s.over) s.update(k);
    for (const e of s.ev) ON[e.e]?.call(this, e, s); s.ev.length = 0;
    if (s.place && !this.panel) this.placing(); if (!s.place && this.panel) this.placed();
    this.lens(dt); D.draw(this, dt, this.choosing || this.paused ? 0 : k || (this.freeze > 0 ? 0 : dt * (s.place ? 1 : 0))); if (!this.o.demo) this.words(dt); this.place(); this.fx(dt);
  }

  // ---------- the thumb ----------
  // Slide moves the cup by as much as the thumb moves, from wherever it is. Resting it anywhere pours; a flick only aims.
  control(dt) {
    const s = this.s; input.mode = 'drag'; const px = input.dragX;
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
    for (const i of p.spots) { const q = this.s.f.sockets[i]; v.set(...this.at(q.x, q.y, .4)).project(this.camera); const d = Math.hypot((v.x / 2 + .5 - t.x) * view.aspect, .5 - v.y / 2 - t.y); if (d < m) { m = d; b = i; } }
    if (b >= 0 && b !== p.at) { this.s.spot(b); this.fresh(); sfx('snap', { vol: .6 }); }
  }

  // ---------- choosing a place: the piece already stands there, and a trickle of ghosts shows what it does ----------
  placing() {
    const s = this.s, p = PIECES[s.place.id]; this.ghost = s.f.twin(); this.gt = 0; this.gn = 0; this.halo = 1; this.h.hint('');
    this.panel = el('div', 'prput live', `<b>${p.name}</b><span>${s.place.spots.length > 1 ? 'Tap a lit ring to move it. Slide to try the cup.' : 'This is the only place for it.'}</span>`);
    this.go = button('Put it here', '', () => { if (this.s.place) this.s.put(); }); this.go.classList.add('prgo', 'live'); root.append(this.panel, this.go); sfx('snap');
  }
  fresh() { this.ghost = this.s.f.twin(); this.gt = 0; }
  placed() { this.panel.remove(); this.go.remove(); this.panel = this.ghost = null; }

  // ---------- camera: still while you aim, a lean towards whatever is worth looking at ----------
  lens(dt) {
    if (this.sk !== view.safe.t + view.safe.b * 99) this.resize(); const s = this.s, c = this.C2, hot = clamp((s.stock - 250) / 900, 0, 1), fl = s.flood > 0 ? 1 : 0;
    const d = s.place ? 1.4 : fl ? .5 : hot * .8 + this.cheer * 2.6, y = s.place ? -.5 : this.cheer * .5;
    c.d = damp(c.d, d, 2.2, dt); c.y = damp(c.y, y, 2.2, dt); c.x = damp(c.x, this.cheer * -.7, 2.2, dt);
  }

  // ---------- counters and words ----------
  words(dt) {
    const s = this.s, h = this.h, w = s.fence; h.set('f', String(Math.ceil(w.hp))); h.p.f.e.classList.toggle('bad', w.hp < w.max / 2);
    const b = Math.max(s.best, s.pour && !s.pour.flood ? s.pour.out : 0), won = b >= s.goal; h.set('b', won ? fmt(b) : `${fmt(b)} / ${full(s.goal)}`, won && !this.won); if (won && !this.won) { this.won = 1; h.p.b.e.classList.add('got'); }
    if (s.boss) h.bar(bossBar(s.boss), s.boss.name, 1);
    else if (s.state === 'won' || s.over > 0) h.bar(0, BOSSES[s.o.boss ?? s.o.region ?? 0].name, 1);
    else { // how much of this wave is still coming
      let left = 0; for (const f of s.foes) left += f.hp; for (const q of s.q) left += q.hp; if (this.wn !== s.wave) { this.wn = s.wave; this.wt = Math.max(1, left); }
      h.bar(s.state === 'wave' ? 1 - left / this.wt : s.wave ? 1 : 0, s.endless ? 'Wave ' + Math.max(1, s.wave) : `Wave ${Math.max(1, s.wave)} of ${s.waves}`);
    }
    const dr = s.flood > 0 ? 1 : s.boss ? .7 : s.stock > 400 ? .6 : s.foes.length > 40 ? .4 : 0; if (dr !== this.dr) { this.dr = dr; drive(dr); }
    if (this.first && !window.__bot) { const on = s.poured < 14 && !input.down && s.t > .6 && !s.over; if (on !== !!this.teach) { this.teach?.remove(); this.teach = on ? root.appendChild(el('div', 'prthumb', '<i></i><i></i>')) : null; } }
    if (this.panel || s.over) return h.hint(''); let t = '';
    this.hinted ||= HINTS.map(() => 0); // nobody needs to be told the same thing for longer than it takes to read it three times
    for (const [i, [on, text, max = 8]] of HINTS.entries()) if (this.hinted[i] < max && on(s, this)) { this.hinted[i] += dt; t = text; break; }
    if (typeof t === 'function') t = t(s, this);
    // a line stays long enough to be read, and does not flicker
    if (t !== this.line && (this.time - (this.lineT || -9) > (t ? .9 : 1.6))) { this.line = t; this.lineT = this.time; h.hint(t); h.he?.classList.add('low'); }
  }
  shout(t, sub, cls = '', rank = 1) { if (this.o.demo || (this.time - (this.shT ?? -9) < 1.2 && rank < this.shR)) return; this.shT = this.time; this.shR = rank; callout(t, sub, cls); }
  // The count in the tray passes a round number.
  stepUp(n, flood) {
    const L = this.labels, big = n >= 500, p = this.at(0, 1.5, 1.2); this.bump = big ? 1.6 : 1;
    sfx(n >= 1000 ? 'jackpot' : n >= 500 ? 'popup_big' : 'streak', { vol: n >= 1000 ? .9 : .6, rate: 1 + STEPS.indexOf(n) * .05, vary: 0 });
    this.bits.burst(p[0], p[1], p[2], C_GOLD, big ? 34 : 14, { v: 6, up: 8, s: 1.1, floor: -99, life: .9, glow: .4 });
    if (big) { this.punch(n >= 1000 ? .8 : .45); this.shake.add(n >= 1000 ? .3 : .15); look.flash = n >= 1000 ? .22 : .1; }
    if (WORDS[n] && !(this.shouted >= n)) { this.shouted = n; this.shout(WORDS[n], flood ? 'and still coming' : 'out of one cup', n >= 1000 ? 'huge' : 'prize', 3); }
  }
}
const C_GOLD = 0xffb92e;

// ---------- what the rules report, as noise, sparks and words ----------
const ON = {
  pour(e, s) { this.count = 0; this.mark = 0; this.gone = 0; sfx('spill', { vol: .3, rate: 1.5 }); },
  drop(e) { ring(1, .16, .05); if (e.big) sfx('cup', { vol: .5, rate: .7 }); },
  gate(e, s) {
    this.gated++; e.g.hot = 1; const up = Math.floor(Math.log2(1 + this.count));
    ring(clamp(up + (e.g.y > 7 ? 0 : e.g.y > 5 ? 2 : 4), 0, 14), .26, .045);
    if (e.g.kind === 'big' && e.n > 1) { small('cup', { vol: .45, rate: .8, gap: .22 }); const p = this.at(e.x, e.y, .8); this.bits.burst(...p, C_GOLD, 5, { v: 2.5, up: 2.5, floor: -99, life: .5 }); }
    if (e.g.kind === 'hot') small('fire', { vol: .16, gap: .3 });
  },
  spring(e) { e.s.hot = 1; small('snap', { vol: .35, gap: .08, rate: 1.5 }); },
  knock() { small('hit_wood', { vol: .12, gap: .08, rate: 1.7 }); },
  catch(e) {
    this.count = Math.max(this.count, e.n); this.jolt = 1; const n = STEPS[this.mark]; if (n && e.n >= n) { this.mark++; this.stepUp(n, this.s.flood > 0); }
    ring(clamp(Math.floor(Math.log2(1 + e.n) * 1.5), 0, 16), .32, .05, 1); if (e.v > 1) small('coin', { vol: .3, gap: .07, rate: .8 });
    if (this.s.stock > 260 && this.spill.length < 40 && Math.random() < .35) this.spill.push({ x: e.x, y: .7, d: .5, vx: (Math.random() - .5) * 3, vy: 5 + Math.random() * 4, vd: 3 + Math.random() * 2, big: e.v > 1 });
  },
  lost(e) {
    this.gone = (this.gone || 0) + e.v; this.lostT = this.time; sfx('gate_bad', { vol: .14, gap: .16, rate: 1.4 }); this.chew = e.x > 0 ? 1 : -1; this.chewT = .25;
    const k = e.x > 0 ? 'r' : 'l'; (this.eaten ||= { l: 0, r: 0 })[k] += e.v; if (this.time - (this['lp' + k] || 0) > .45) { this['lp' + k] = this.time; const p = this.at(e.x > 0 ? 3.75 : -3.75, 1, 1); this.labels.pop('-' + fmt(this.eaten[k]), p[0], p[1], p[2], COL.bad, .62, { up: 1, life: .6, jit: 0 }); this.eaten[k] = 0; }
  },
  poured(e, s) {
    const p = e.p; if (p.flood || p.n < 12) return; const q = this.at(0, 1.9, 1.4);
    if (p.clean) { this.cupT = 1; sfx('streak', { vol: .5 }); if (!this.toldClean && !s.boss) { this.toldClean = 1; this.shout('Clean cup!', 'Big balls in the next one', 'prize', 1); } else this.labels.pop('Clean cup!', ...q, COL.good, .8, { jit: 0, life: 1.1, up: .8 }); }
    else if (e.best && s.best > 60) this.labels.pop('Best cup', ...q, COL.coin, .8, { jit: 0, life: 1.2, up: .8 });
  },
  // upstairs
  fire(e, s) {
    this.recoil = 1; const k = clamp((s.rate || 9) / 300, 0, 1); shelf('shot_pea', { vol: .2 + k * .12, gap: .055 - k * .02, rate: .8 + k * .5, vary: .12 });
    if (k > .4) shelf('shot_scatter', { vol: .2 * k, gap: .1, rate: 1.1 });
    if (e.k & HOT) shelf('fire', { vol: .12, gap: .16 });
  },
  hat() { sfx('sword', { vol: .4 }); this.hatT = .6; },
  pop(e, s) {
    const f = e.f, br = f.type === 'brute', x = f.x, z = f.z; this.bits.burst(x, .7, z, D.FC[f.type] || 0x8a3463, br ? 20 : 4, { v: 3.6, up: 4, s: br ? 1.6 : .85, glow: e.k & HOT ? .5 : 0 });
    shelf('husk_pop', { vol: br ? .7 : .38, gap: .045, vary: .3 }); if (this.fly.length < 46) this.fly.push({ x, y: .4, z, vx: 2.5 + Math.random() * 5, vy: 5 + Math.random() * 5, vz: -1.5 + Math.random() * 3.5, r: 0, w: (Math.random() - .5) * 18, t: 0, type: f.type, s: f.size, ph: f.ph });
    if (br) { this.shake.add(.25); this.stop(.05); this.rings.add(x, z, 2.6, C_GOLD, .4); }
  },
  gnaw(e) { sfx('hit_wood', { vol: .5, gap: .22, rate: .8 }); if (this.time - (this.gn2 || 0) > .5) { this.gn2 = this.time; this.hurtFx = Math.max(this.hurtFx, .35); this.shake.add(.08); this.bits.burst(FENCE, .8, -1.5, 0xe0b27a, 3, { v: 2, up: 3 }); } },
  // the run
  wave(e, s) {
    if (e.n > 1 || !this.first) this.shout(e.last ? 'Last wave' : 'Wave ' + e.n, e.last ? 'Then him' : '', e.last ? 'bad' : '', 1); if (e.n > 1) sfx('horn', { vol: .4 });
  },
  clear(e, s) { sfx('confirm'); this.shout('Clear!', '', 'prize', 1); this.fix = 1; },
  offer() { sfx('toll', { vol: .5 }); sayOnce('ann_17', .5); },
  built(e, s) {
    if (e.id === 'cup') { sfx('evolve', { vol: .6 }); this.shout('Bigger cup', `Now ${s.cup.max} balls`, 'prize', 2); this.cupT = 1; return; }
    const q = s.f.sockets[e.at], p = this.at(q.x, q.y, .6); sfx('build'); sfx('snap'); this.punch(.35); this.bits.burst(...p, C_GOLD, 22, { v: 4, up: 5, floor: -99, life: .7, glow: .3 }); this.newest = e.at; this.newT = 1;
    if (e.stacked) this.shout('×' + q.n, 'Two gates in one', 'prize', 2);
  },
  // him
  boss(e, s) {
    theme('boss'); sfx('boss_roar'); sfx('horn', { vol: .5 }); this.shake.add(.35); bossCard({ img: 'por_boss_' + (e.b.n + 1), name: e.b.name, line: e.b.line, ms: 2000 }); this.slow = 1.9;
  },
  roar() { sfx('boss_roar', { vol: .7, gap: .5 }); this.roarT = .7; this.shake.add(.25); },
  sign(e, s) { const g = s.f.gates[e.s.g], p = this.at(s.f.gx(g), g.y, .8); sfx('popup_big'); sfx('hit_wood', { rate: .6 }); this.shake.add(.3); this.bits.burst(...p, 0x8a3463, 16, { v: 4, up: 4, floor: -99 }); sayOnce('ann_20', .5); },
  signhit(e) { sfx('jar_crack', { vol: .3, gap: .07, vary: .2 }); },
  unsign(e, s) { const g = s.f.gates[e.s.g]; if (!g) return; const p = this.at(s.f.gx(g), g.y + .3, .9); sfx('close'); sfx('shield_break', { vol: .6 }); this.bits.burst(...p, 0xffe3ec, 24, { v: 5, up: 6, floor: -99 }); this.toss.push({ x: s.f.gx(g), y: g.y + .4, d: .8, vx: 2, vy: 4, r: 0, w: 5, sx: g.w }); if (!s.flood) this.shout('Ad closed', '', 'prize', 2); },
  flood(e, s) {
    S.seen.pourflood = 1; this.stop(.16); this.punch(1.2); this.shake.add(.9); look.flash = .5; sfx('jar_burst', { rate: .7 }); sfx('drum_big'); sfx('rush'); this.burst = 1;
    this.shout('The barrel!', 'Ten seconds of everything', 'huge', 5); this.bits.burst(-4.3, 1.6, -2.7, 0xe0b27a, 40, { v: 8, up: 9, s: 1.7 }); this.bits.burst(-4.3, 1.8, -2.7, 0xffffff, 40, { v: 7, up: 11, s: 1 }); this.rings.add(-4.3, -2.7, 5, C_GOLD, .6);
    sayOnce('ann_33', .6);
  },
  dry(e, s) { if (s.boss) this.shout('Dry', 'Finish him with the cup', 'bad', 3); },
  slam() { sfx('boss_step', { vol: 1 }); this.shake.add(.55); this.hurtFx = 1; this.bits.burst(FENCE, .6, -1.5, 0xe0b27a, 16, { v: 5, up: 6 }); },
  bossdead(e, s) {
    this.bits.burst(e.x, 2, e.z, 0x8a3463, 70, { v: 9, up: 9, s: 2.2 }); this.bits.burst(e.x, 2, e.z, C_GOLD, 60, { v: 8, up: 11, s: 1.4 }); this.rings.add(e.x, e.z, 7, C_GOLD, .8);
    sfx('die'); sfx('jar_burst', { rate: .7 }); sfx('jackpot'); this.stop(.12); this.slow = 1.1; this.punch(1.3); this.shake.add(1); look.flash = .55; this.cheer = 1; for (let i = 0; i < 60; i++) this.spill.push({ x: (Math.random() - .5) * 5.4, y: .5, d: .4, vx: (Math.random() - .5) * 7, vy: 9 + Math.random() * 12, vd: 2 + Math.random() * 4, big: Math.random() < .25 }); this.shout('Gone!', `${full(Math.round(s.caught))} balls. One cup.`, 'huge', 6);
  },
  end(e, s) {
    if (e.win) { S.seen.pour = 1; this.cheer = 1; } else { sfx('die'); sfx('door_burst'); this.shake.add(.8); this.hurtFx = 1; this.shout('The fence fell', s.because, 'bad', 6); }
    this.h.hint(''); this.finish(s.result(), e.win ? .7 : 1.9);
  },
};
