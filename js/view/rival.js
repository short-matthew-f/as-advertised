// Island battles on screen. The rules are in sim/rival.js; this turns their events into colour, noise and camera.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, callout, bossCard, theme, drive, voice } from './base.js';
import { el, root, g } from '../ui/ui.js';
import { RivalSim, rivalBot, radius, REACH, RAM, CELL } from '../sim/rival.js';
import { FIRST, TACTICS } from '../sim/rival_data.js';
import { Land, Lane } from './rival_land.js';
import { doll, husk, archer, propGeo } from './rival_models.js';
import { bossGeo, captainGeo } from './models.js';
import { yaw, dampAng, bar } from './fort.js';
import { Extras } from './rival_extra.js';
import { COL } from '../core/fx.js';
import { clamp, full, ease } from '../core/rng.js';
import { CAPS } from '../data/world.js';

const PLUM = 0x9a3a70, FOE = { grunt: PLUM, idle: 0x8d6d9a, brute: PLUM, shield: 0xa8447e, archer: 0x7a3f8c, bomber: 0xb0503f, raider: 0x6b3a86 };
const once = (k, v = 1) => { if (S.seen[k]) return false; S.seen[k] = v; return true; };

export class RivalView extends View {
  constructor(o) {
    super(o, { fov: 42, near: 52, far: 100, bits: 360 });
    const s = this.s = new RivalSim(o), sc = this.scene;
    this.light({ size: 17 }); this.addSea({ y: -1.2 });
    this.help = 'Hold the button to gather your crew, let go and they Charge the way you face. Stand on their squares to take them, tents and cannons too. When about half their land is yours, their flag can come down.';
    // a captain gets an entrance: his card while the islands close in. Everybody else gets a title and a crash
    this.intro = s.isCap ? 2.2 : 0; if (!s.isCap) this.brief(o.name || 'Rival island', 'Take their land, then their flag');
    this.land = new Land(sc, s.f, o.region ?? 0, this.R); this.lane = new Lane(sc);
    this.models(sc); this.x = new Extras(this);
    this.cam = { x: s.f.sx * CELL, z: -s.f.sy * CELL, k: 1.75 };
    this.crash = 0;
    this.wave = -1;
    this.notes = [];
    this.late = [];
    this.noteT = 0;
    this.yw = Math.PI;
    this.look = { focus: .5, band: .36, soft: .34, blur: .8 };
    const xs = [...s.f.mine, ...s.f.theirs, ...s.f.wrecks].map(q => q.x * CELL);
    this.bx = [Math.min(...xs) - 2, Math.max(...xs) + 2];
    this.topZ = -Math.max(...s.f.theirs.map(q => q.y)) * CELL + 2.4;
    const h = this.hud(); h.pill('n', 'crew', ''); h.gap(); this.pauseBtn(); this.makeBar(); h.action('Hold:<br>gather', input);
    this.tip();
  }
  models(sc) {
    this.hero = new Crowd(sc, doll('hero', false), 1); this.mine = new Crowd(sc, doll('crew'), 74); this.bigs = new Crowd(sc, doll('big'), 44);
    const small = { cast: true };
    this.en = { grunt: new Crowd(sc, husk('grunt'), 80, small), brute: new Crowd(sc, husk('brute'), 40, small), shield: new Crowd(sc, husk('shield'), 24, small), archer: new Crowd(sc, archer(), 24, small), bomber: new Crowd(sc, husk('bomber'), 16, { cast: false }), raider: new Crowd(sc, husk('thief'), 20, { cast: false }) };
    this.en.idle = this.en.grunt; this.foes = [...new Set(Object.values(this.en))];
    this.arrows = new Crowd(sc, new Kit().box(.08, .08, .8, C.white, { tint: 1, flat: 1 }).geo(), 50, { cast: false, mat: { glow: 1.2 } });
    this.balls = new Crowd(sc, new Kit().ball(.34, C.ink).geo(), 30, { cast: false });
    this.guide = new Crowd(sc, new Kit().cone(.5, 1.3, C.white, { rx: Math.PI / 2, tint: 1, seg: 4 }).geo(), 4, { cast: false, mat: { glow: 1.15 } });
    const o = this.o, s = this.s; this.capG = s.isCap ? captainGeo(s.capI) : bossGeo((o.boss ?? o.region ?? 0) % 5); this.capM = this.bossMesh();
    this.discs = Array.from({ length: 9 }, () => { const m = new T.Mesh(new T.CircleGeometry(1, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff5a7d, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 2; m.visible = false; sc.add(m); return m; });
    this.propM = new Map();
  }
  bossMesh() { const m = new T.Mesh(this.capG, toy()); m.castShadow = true; m.visible = false; this.scene.add(m); return m; }

  // ---------- the one bar: how much of their land is yours, then what is left to break ----------
  makeBar() {
    const s = this.s, e = this.barE = el('div', 'rvbar live');
    e.innerHTML = `<span></span><div class="segs">${s.f.theirs.map((_, i) => `<i${i === s.need - 1 ? ' class="last"' : ''}><b></b></i>`).join('')}</div><div class="bar bad"><i></i><u></u><u></u></div><small></small>`;
    root.append(e);
    this.barL = e.querySelector('span');
    this.segs = [...e.querySelectorAll('.segs i')];
    this.segB = this.segs.map(q => q.firstElementChild);
    this.hp = e.querySelector('.bar i');
    this.sub = e.querySelector('small');
    this.barS = '';
  }
  setBar() {
    const s = this.s, B = s.bossU, left = Math.max(0, s.need - s.taken), name = s.isCap ? CAPS[s.capI][0] : 'the big one';
    let mode = 'land', text = left === 1 ? '1 more square opens their flag' : `${left} more squares open their flag`, k = 0;
    if (s.keeper) text = left ? `Take ${left} more square${left > 1 ? 's' : ''}` : '';
    if (s.isCap && left && B && !B.slp && (s.shook || s.firm())) {
      const n = s.toShake(), him = s.capI === 1 ? 'her' : 'him'; text = s.firm() ? `Take ${n} more square${n > 1 ? 's' : ''} to shake ${him}` : `Now Charge ${him}`;
    }
    if (!s.locked) { mode = 'flag'; text = 'Their flag is open. Bring it down'; k = s.flags[1].hp / s.flags[1].max; } else if (s.keeper && !left && B) {
      mode = 'boss'; text = !s.isCap ? 'Now break ' + name : s.capI === 1 ? 'Now finish her' : 'Now finish him'; k = B.hp / B.max;
    } else if (s.keeper && s.bossDown) text = `${s.isCap ? name : 'He'} is down. ` + text;
    if (s.over) { mode = 'flag'; k = s.over > 0 ? 0 : k; text = s.over > 0 ? 'It is all yours' : 'Your flag is down'; }
    const id = mode + text; if (id !== this.barS) { this.barS = id; this.barL.textContent = text; this.barE.className = 'rvbar live ' + mode; }
    if (mode === 'land') {
      let hot = 0;
      for (const q of s.f.theirs) if (q.side && q.cap > hot) hot = q.cap;
      this.segs.forEach((e, i) => { const v = i < s.taken ? 1 : i === s.taken ? hot : 0; if (e.v !== v) { e.v = v; this.segB[i].style.width = v * 100 + '%'; e.classList.toggle('got', v === 1); } });
    }
    else { const w = (k * 100).toFixed(1) + '%'; if (this.hpW !== w) { this.hpW = w; this.hp.style.width = w; } }
    const own = s.flags[0], a = own.hp / own.max, note = this.x.note?.() || (a < .98 && !s.over ? `Your flag: ${Math.ceil(a * 100)}%` : '');
    if (note !== this.subS) { this.subS = note; this.sub.textContent = note; }
    this.sub.classList.toggle('alarm', own.fl > 0 || a < .4 && !this.x.note?.());
  }
  // one line at a time, only what matters now, and never again once done
  tip() {
    const s = this.s, H = this.h; let t = '';
    if (s.over || this.ended) t = '';
    else if (!S.seen.rvcharge) t = s.t < RAM + .4 ? '' : s.rally >= 1 ? 'Now let go. They Charge the way you face.' : s.asleep ? 'Shh. Hold the button to gather your crew.' : 'Hold the button to gather your crew.';
    else if (!S.seen.rvland) t = 'Stand on their square with more people than them.'; else if (!s.locked && !S.seen.rvflag) t = 'Now the flag.';
    H.hint(t);
  }
  note(title, text) { this.notes.push([title, text]); }

  update(dt) {
    if (this.s.isCap && !this.carded) { this.carded = 1; this.card(); }
    let k = this.tick(dt); const s = this.s, h = s.h; if (this.intro > 0) { this.intro -= k; k = 0; }
    if (k > 0 && !s.over) {
      input.mode = 'stick'; if (window.__bot) rivalBot(s, window.__bot); else { h.mx = input.x; h.my = -input.y; h.held = input.act; } s.update(k);
    }
    for (const e of s.ev) this.event(e); s.ev.length = 0;
    if (k > 0) {
      this.ask(s);
      this.noteT -= k;
      if (this.noteT <= 0 && this.notes.length && s.t > 3 && !s.over) {
        const [a, b] = this.notes.shift(); toast(`<b>${a}.</b> ${b}`, 4200); this.noteT = 4.6;
      }
    }
    for (const q of this.late) if ((q[0] -= k) <= 0 && !q.done) { q.done = 1; q[1](); }
    if (this.late.length) this.late = this.late.filter(q => !q.done);
    this.draw(k > 0 || this.ended ? dt : 0, dt); this.setBar(); this.tip(); this.fx(dt);
  }
  onPick(q) { callout(q.name, q.text, 'prize'); }
  // nobody plays a drum next to the Admiral
  card() {
    const c = CAPS[this.s.capI];
    bossCard({ img: 'por_captain_' + (this.s.capI + 1), name: c[0], line: c[3], ms: 2400 });
    if (this.s.capI) theme('boss');
    else voice('ann_15');
  }

  event(e) {
    const b = this.bits, L = this.labels, s = this.s, x = e.x, z = -e.y; if (this.x.event(e)) return;
    switch (e.e) {
      case 'ram':
        sfx('snap');
        sfx('boss_step');
        sfx('splash', { vol: .7 });
        this.shake.add(.95);
        this.punch(.8);
        this.rings.add(x, z, 6, 0xfff1d6, .6);
        b.burst(x, .3, z, 0xe8d2b0, 34, { v: 9, up: 8 });
        b.burst(x, .1, z, 0xbfe9ee, 20, { v: 7, up: 7 });
        if (e.k > .1) this.note('Your sails', 'They hit harder, and knocked more of them down');
        break;
      case 'gather': sfx('horn', { vol: .35, rate: 1.5, gap: .4 }); break;
      case 'full': sfx('charge', { vol: .6 }); this.rings.add(s.h.x, -s.h.y, REACH, C.gold, .4); break;
      case 'charge':
        sfx('rush');
        this.punch(.35 + e.g * .5);
        this.shake.add(.25 + e.g * .3);
        b.burst(x, .2, z, 0xe8d2b0, 16, { v: 5, up: 3, vx: -Math.cos(e.a) * 4, vz: Math.sin(e.a) * 4 });
        if (once('rvcharge')) this.tip();
        break;
      case 'bowl':
        sfx(e.big ? 'clash' : 'husk_pop', { vol: .65, gap: .03, rate: 1 + Math.min(12, e.n) * .06, vary: 0 });
        b.burst(x, .7, z, 0xfff1d6, e.big ? 10 : 5, { v: 5, glow: .5 });
        this.shake.add(e.big ? .3 : .07);
        if (e.big) this.stop(.05);
        break;
      case 'shield': sfx('shield_break', { gap: .04 }); b.burst(x, .7, z, C.wood, 12, { v: 6 }); break;
      case 'tink': sfx('hit_wood', { vol: .35, gap: .1, rate: 1.5 }); if (Math.random() < .3) b.burst(x, .8, z, 0xfff1d6, 2, { v: 3, s: .6 }); break;
      case 'strike':
        if (e.sea >= 3) { callout('Overboard!', e.sea + ' in the water', 'prize'); sfx('streak', { rate: 1.2 }); } else if (e.n >= 5) { const huge = e.n >= 12; callout(huge ? 'Clean sweep!' : 'Strike!', e.n + ' bowled over', huge ? 'huge' : ''); sfx(huge ? 'jackpot' : 'streak', { rate: 1 + Math.min(e.n, 12) * .03 }); } else if (e.broke >= 2) { callout('Shields down', e.broke + ' broken'); } break;
      case 'splash':
        sfx('splash', { vol: .7, gap: .06, rate: 1.2 });
        b.burst(x, -.6, z, 0xdff6fb, 14, { v: 3.5, up: 8, floor: -1.2 });
        this.rings.add(x, z, 1.6, 0xdff6fb, .7, -.9);
        L.pop('Splash', x, .8, z, COL.prize, .55);
        break;
      case 'pop':
        b.burst(x, .6, z, e.side ? C.plum : C.gold, 5 + e.lv * 4, { v: 3.5 + e.lv, s: .8 + e.lv * .2 });
        sfx('husk_pop', { vol: .5, gap: .05, rate: 1.2 - e.lv * .12 });
        if (e.lv > 2) this.shake.add(.2);
        break;
      case 'merge':
        b.burst(x, .6, z, 0xffe9a8, 12, { v: 4, glow: .7 });
        this.rings.add(x, z, 1.6 + e.lv * .4, C.gold, .35);
        L.pop('Size ' + e.lv, x, 1.6 + e.lv * .4, z, COL.good, .5 + e.lv * .08, { jit: 0 });
        sfx('merge', { rate: .8 + e.lv * .14, vary: 0, gap: .05 });
        break;
      case 'clang': sfx('sword', { vol: .22, gap: .08, vary: .25 }); break;
      case 'shoot': case 'twang': sfx('shot_pea', { vol: .25, gap: .1 }); break;
      case 'cannon': sfx('shot_mortar', { vol: .7, gap: .1 }); b.burst(x, 1, z, 0xe8e2da, 6, { v: 2, g: 2 }); break;
      case 'boom':
        sfx('boom_small', { vol: .8, gap: .06 });
        this.rings.add(x, z, e.r, 0xffb75e, .35);
        b.burst(x, .3, z, 0xffa04d, 14, { v: 5, glow: .6 });
        this.shake.add(.2);
        break;
      case 'fuse': sfx('lava_hiss', { vol: .5, gap: .1 }); break;
      case 'wind':
        sfx('boss_roar', { vol: .6, gap: .5 }); if (once('rv_slam')) toast('Red ground is about to be hit. Walk your people off it.', 4600); break;
      case 'slam':
        sfx('boss_step'); this.shake.add(.5); this.rings.add(x, z, e.r + .6, 0xff5a7d, .4); b.burst(x, .3, z, 0xe8d2b0, 24, { v: 7, up: 6 }); break;
      case 'flag':
        sfx('hit_wood', { vol: .5, gap: .12 });
        if (!e.s && this.time - (this.warned || -9) > 9) { this.warned = this.time; toast('They are at your flag'); sfx('horn', { vol: .7, rate: .8 }); } break;
      case 'clank': sfx('hit_wood', { vol: .4, gap: .25, rate: 1.8 }); break;
      case 'ouch': sfx('hurt', { vol: .5, gap: .2 }); this.shake.add(.12); this.hurtFx = Math.min(.4, this.hurtFx + .12); break;
      case 'herodown': big('You are down', 'Your crew fights on. Back in five'); sfx('die'); break;
      case 'back': this.rings.add(x, z, 2, C.gold, .5); sfx('confirm'); break;
      case 'flip':
        this.land.flip(e.q, e.side);
        this.late.push([.36, () => sfx('flip', { rate: e.side ? .8 : 1 + Math.min(8, s.taken) * .05, vary: 0 })]);
        this.rings.add(x, z, 3, e.side ? 0xb0508a : C.gold, .5);
        b.burst(x, .4, z, e.side ? C.plum : C.gold, 16, { v: 5, up: 6 });
        this.shake.add(.15);
        if (!e.side) {
          once('rvland'); if (e.first) this.gained(e);
        } else if (e.home === 0 || Math.random() < .5) L.pop('Lost', x, 2, z, COL.bad, .7, { life: 1.1 });
        break;
      case 'open':
        callout('Flag open!', s.isCap ? 'Finish it' : 'Bring it down', 'huge');
        sfx('gate_good');
        sfx('horn', { vol: .6, rate: 1.2 });
        this.rings.add(x, z, 5, C.gold, .8);
        this.punch(.5);
        drive(1);
        break;
      case 'lock': toast('Their flag is locked again. Take a square back.'); sfx('gate_bad'); break;
      case 'answer':
        sfx('horn', { vol: .5, rate: .85, gap: 1 });
        if (e.horn && this.time - (this.told || -99) > 30) {
          this.told = this.time; toast(e.n > 1 ? e.n + ' more are coming for you' : 'One more is coming for you');
        }
        L.pop('+' + e.n, x, 2.4, z, COL.bad, 1, { life: 1.3 });
        break;
      case 'help':
        L.pop('+' + (e.n || 1), x, 2.2, z, e.side ? COL.bad : COL.good, .7, { life: 1.1 });
        if (!e.side) sfx('gate_good', { vol: .3, gap: .5, rate: 1.4 });
        break;
      case 'tactic': if (window.__bot) callout(TACTICS[e.id].name, '', 'prize'); sfx('evolve', { vol: .6 }); break;
      case 'land': b.burst(x, .4, z, C.gold, 24, { v: 6, up: 8 }); this.rings.add(x, z, 3, C.gold, .6); sfx('splash'); break;
      case 'decoy': this.rings.add(x, z, 1.6, C.gold, .4); sfx('popup', { vol: .5 }); break;
      case 'firm': // he cannot be hurt further until more of his land is gone
        if (this.time < (this.firmT || 0)) break;
        this.firmT = this.time + 1.1; L.pop('Firm', x, 2, z + .8, COL.white, 1, { life: .9 }); sfx('hit_wood', { vol: .5, rate: .7 });
        if (once('rvfirm')) toast('Captains stand firm on their land. Take squares to shake them.', 4200);
        break;
      case 'shaken':
        callout('Shaken!', e.n > 2 ? 'No land left to stand on' : 'Now a Charge will hurt', 'prize');
        sfx('stagger'); this.shake.add(.35); this.rings.add(x, z, 3.2, C.gold, .6); b.burst(x, .6, z, 0xfff1d6, 16, { v: 6, up: 5 });
        break;
      case 'prop': sfx('hit_wood', { vol: .4, gap: .1 }); break;
      case 'propdown': sfx('snap', { vol: .7 }); b.burst(x, .8, z, C.cream, 18, { v: 5 }); break;
      case 'meet': if (FIRST[e.kind] && once('rv_' + e.kind)) this.note(...FIRST[e.kind]); break;
      case 'awake':
        if (e.left === 0 || e.n > 3) { sfx('husk_groan', { vol: .8 }); L.pop('!', s.bossU?.x ?? s.h.x, 3.6, -(s.bossU?.y ?? s.h.y), COL.bad, 1.5, { life: 1 }); } break;
      case 'bossdown':
        this.slow = .5;
        look.flash = .35;
        this.punch(1);
        this.shake.add(.8);
        b.burst(x, 1, z, C.gold, 50, { v: 9, up: 9 });
        sfx('jar_burst');
        sfx('number_big');
        callout(e.cap ? 'Captain down!' : 'He is down', s.locked ? 'Now their land' : 'Now the flag', e.cap ? 'huge' : '');
        break;
      case 'stage':
        this.stop(.12);
        this.slow = .35;
        this.punch(.8);
        this.shake.add(.7);
        sfx('stagger');
        b.burst(x, 1, z, 0xfff1d6, 30, { v: 8, up: 8 });
        L.pop('+' + e.crew, s.h.x, 2.6, -s.h.y, COL.good, 1.1, { life: 1.4 });
        if (once('rvstage')) toast('That hurt. Some of them change sides. Expect a new trick.', 4200);
        break;
      case 'end':
        if (e.win) { this.wave = 0; this.slow = .5; big('Yours', 'All of it'); sfx('jar_burst'); sfx('number_big'); look.flash = .5; const f = s.flags[1]; b.burst(f.x, 1.5, -f.y, C.gold, 70, { v: 9, up: 9 }); once('rvflag'); } else {
          big('Overrun', s.flags[0].hp <= 0 ? 'Your flag came down' : 'Nobody left standing'); sfx('die');
        }
        drive(0);
        this.finish(s.result(), e.win ? 2.7 : 1.8);
        break;
    }
  }
  // what a square brought with it, said on the spot
  gained(e) {
    const t = { tent: 'Tent: +people', cannon: 'Cannon turned', forge: 'Forge: hit harder' }[e.b];
    if (t) {
      this.labels.pop(t, e.x, 2.7, -e.y, COL.good, .62, { life: 1.6, jit: 0 });
      if (once('rvb_' + e.b)) this.note({ tent: 'You took a tent', cannon: 'You took a cannon', forge: 'You took a forge' }[e.b], { tent: 'It sends you people now', cannon: 'It fires at them now', forge: 'Everyone hits harder while you hold it' }[e.b]);
    }
  }

  draw(dt, real) {
    const s = this.s, L = this.labels, t = this.time, h = s.h, f1 = s.flags[1]; L.begin();
    if (this.wave >= 0) this.wave += real * 7;
    const off = s.t < RAM ? 10 * (1 - (s.t / RAM) ** 2) + Math.max(0, this.intro) * 5 : 0;
    this.off = off;
    this.camera_(real);
    this.land.draw(s, dt, t, this.cam, off, this.wave);
    this.flags(off); this.unitsDraw(off, dt); this.things(dt); this.x.draw(dt); this.land.end();
    const mine = s.left(), en = s.units.reduce((a, u) => a + (u.side ? 1 : 0), 0); this.h.set('n', `${mine} against ${en}`);
    const full1 = s.rally >= 1;
    this.h.act(full1 ? 'Let go:<br>Charge!' : 'Hold:<br>gather', full1 ? 0 : s.rally, h.dead > 0);
    if (this.glow !== full1) { this.glow = full1; this.h.ab.classList.toggle('rvready', full1); }
  }
  // Frame the hero and what is ahead of him, never more sea than the island needs
  camera_(dt) {
    const s = this.s, h = s.h, c = this.cam, cam = this.camera, f1 = s.flags[1];
    let tx, tz, k = 1.24 + Math.min(.12, s.goal * .012) + (s.rally > .3 ? .05 : 0);
    if (this.wave >= 0) { tx = f1.x; tz = -f1.y + 1; k = 1.3; } else if (s.t < RAM + .5) { tx = s.f.sx * CELL; tz = -s.f.sy * CELL; k = 1.55; } else {
      const lo = this.bx[0] + 3.6, hi = this.bx[1] - 3.6;
      tx = lo < hi ? clamp(h.x, lo, hi) : (lo + hi) / 2;
      tx = tx * .75 + h.x * .25;
      tz = -h.y - 2.4;
      // keep the big one in the picture when he is close
      const B = s.bossU, near = B && !B.slp ? clamp(1 - Math.hypot(B.x - h.x, B.y - h.y) / 11, 0, B.lone ? .8 : .5) : 0;
      tx += near ? (B.x - h.x) * near : 0;
      if (tz < this.topZ) tz = this.topZ; // near their far edge, look back over the land and not out to sea
    }
    const sp = s.t < 1.5 ? 2.6 : 3.4; c.x = damp(c.x, tx, sp, dt); c.z = damp(c.z, tz, sp, dt); c.k = damp(c.k, k, 2.4, dt);
    cam.position.set(c.x, 18.4 * c.k, c.z + 12.6 * c.k); cam.lookAt(c.x, 0, c.z - .4); this.rig.follow(c.x, 0, c.z - 2);
  }
  flags(off) {
    const s = this.s, L = this.labels, t = this.time, I = this.land.isle;
    s.flags.forEach((f, i) => {
      if (f.hp <= 0) return; const z = -f.y - (i ? off : 0), q = i ? s.f.f1 : s.f.f0; if (this.land.turn.has(q.i)) return;
      I.build('f' + i, 'flag', i, f.x, 0, z, 1.12 + f.fl * .08, Math.sin(t * 2) * .02);
      if (!i ? f.hp < f.max : !s.locked) bar(L, f.x, 4.4, z, f.hp / f.max, i ? 1 : .9);
    });
    // a lock hangs on theirs until enough land has changed hands
    this.lock ||= this.x.lock();
    this.lock.visible = s.locked && !s.over;
    if (this.lock.visible) {
      this.lock.position.set(f1x(s), 1.35 + Math.sin(t * 2.2) * .08, -s.flags[1].y - off + .5);
      this.lock.rotation.y = Math.sin(t * 1.3) * .5;
      const n = Math.max(0, s.need - s.taken);
      if (n && s.t > RAM) L.text(n, f1x(s), 1.32, -s.flags[1].y + .9, .62, COL.white);
    }
  }
  unitsDraw(off, dt) {
    const s = this.s, L = this.labels, t = this.time, h = s.h, H = this.hero; H.begin();
    if (h.dead <= 0) {
      this.yw = dampAng(this.yw, yaw(h.aimT > 0 && h.ch <= 0 ? h.aim : h.face), 14, dt || .016);
      H.hop(h.x, -h.y, this.yw, 1.4, 0xffc23d, h.walk * .52, h.mv > .05, h.inv > 0 && h.ch <= 0 && Math.sin(t * 30) > 0 ? .5 : h.fl, this.land.hop(s.f.at(h.x, h.y)), h.ch > 0 ? .55 : 0);
      if (h.hp < h.max) bar(L, h.x, 2.3, -h.y, h.hp / h.max);
      L.text(full(S.number), h.x, 2.65, -h.y, S.number > 99999 ? .62 : .8, COL.me);
      if (s.was && Math.floor(t * 3) !== this.rl) { this.rl = Math.floor(t * 3); this.rings.add(h.x, -h.y, REACH, C.gold, .55, .05, .5); }
    } H.end();
    const a = s.was ? s.aimDir() : 0; this.lane.draw(s.was && s.rally > .2, h.x, -h.y, yaw(a), s.chargeLen + .6, s.rally >= 1, dt || .016, t);
    const few = s.units.reduce((n, u) => n + (!u.side && u.lv === 2), 0) < 7; // a number on everybody says nothing
    const M = this.mine, B = this.bigs, E = this.en; M.begin(); B.begin(); for (const c of this.foes) c.begin(); this.capM.visible = false;
    for (const u of s.units) {
      const z = -u.y - (u.side ? off : 0), y0 = this.land.hop(s.f.at(u.x, u.y)), sc = 1.12 * (1 + (u.lv - 1) * .3), y = yaw(u.face), v = Math.hypot(u.kx, u.ky), fly = Math.min(1.5, Math.max(0, v - 2.5) * .2), lean = u.ch > 0 ? .5 : u.stun > 0 ? -.35 + Math.sin(t * 9 + u.id) * .12 : u.lun * .5 + (u.mv ? .08 : 0), fl = Math.max(u.fl * .7, u.born * .8);
      if (!u.side) {
        const big = u.lv > 1;
        (big ? B : M).hop(u.x, z, y, sc, u.lv > 3 ? 0xffe27a : 0xffb92e, u.ph * .5, u.mv, fl, y0 + fly, lean);
        if (big && (u.lv > 2 || few)) L.text(u.lv, u.x, 1.25 * sc + .4 + y0, z, .5, COL.me);
        continue;
      }
      if (u.boss) { this.boss(u, z, y, y0, t, dt, L); continue; }
      const c = E[u.kind] || E.grunt, col = FOE[u.kind] || PLUM, big = u.kind === 'brute' ? .9 : u.kind === 'idle' ? .82 : 1;
      if (u.slp) {
        c.put(u.x, .26 * sc, z, u.id * 1.7, sc * big, col, 0, 1, 0, 1.35);
        if ((u.id * 7 + Math.floor(t * 1.4)) % 9 === 0) L.text('z', u.x + .3, 1 + (t * 1.4 % 1) * .7, z, .55, COL.white, 1 - (t * 1.4 % 1));
        continue;
      }
      if (v > 2.5) c.put(u.x, y0 + fly + .2, z, y, sc * big, col, fl, 1, -1.1 + Math.sin(u.id) * .4, t * 9 + u.id);
      else c.hop(u.x, z, y, sc * big, u.fuse && Math.sin(t * 26) > 0 ? 0xffe27a : col, u.ph * .5, u.mv, u.fuse ? Math.max(fl, .3 + .3 * Math.sin(t * 26)) : fl, y0, lean);
      if (u.lv > 2) L.text(u.lv, u.x, 1.3 * sc + .3, z, .5, COL.bad); if (u.kind === 'raider' && u.tk === 3) L.text('!', u.x, 1.7, z, .7, COL.bad);
    }
    M.end(); B.end(); for (const c of this.foes) c.end();
  }
  boss(u, z, y, y0, t, dt, L) {
    const m = this.x.bossFor(u), s = this.s, k = (s.isCap ? 2.7 : 2.15) * (u.r / (s.isCap ? .95 : .75)) ** .9; if (!m) return; m.visible = true;
    // lying down means on his side, across the screen: from this high up, lying backwards looks like standing
    const lie = u.slp || u.down ? 1.3 : 0, jump = u.air ? Math.sin(Math.min(1, u.air.t / u.air.T) * Math.PI) * 3.4 : 0;
    m.userData.lie = damp(m.userData.lie || 0, lie, 9, dt || .016);
    const l = m.userData.lie;
    m.userData.y = dampAng(m.userData.y ?? y, u.slp ? 0 : y, 8, dt || .016);
    m.position.set(u.x - l * .3 * k, y0 + jump + l * .26 * k + (u.mv && !u.stun ? Math.abs(Math.sin(u.ph)) * .25 : 0), z);
    m.rotation.set(u.stun > 0 && !lie && !u.air ? -.3 + Math.sin(t * 8) * .1 : u.lun * .25, m.userData.y, l);
    m.scale.setScalar(k * (1 + u.fl * .04));
    if (u.slp) m.scale.x *= 1 + Math.sin(t * 1.8) * .04;
    const top = (1.55 - m.userData.lie * .55) * k + jump;
    if (u.stun > 0) L.text('★ ★ ★', u.x + Math.sin(t * 5) * .3, top + .1, z, .6, COL.good);
    if (u.hp < u.max || s.isCap) { bar(L, u.x, top + .55, z, u.hp / u.max, 1.1); }
    if (s.o.req && u.id === s.bossId) L.text(full(s.o.req), u.x, top + 1.3, z, 1, COL.bad); this.x.over(u, top, z, L, t);
  }
  things(dt) {
    const s = this.s, t = this.time, A = this.arrows, Q = this.balls, D = this.discs; let n = 0;
    for (const m of D) m.visible = false;
    const disc = (x, y, r, k, hit, col = 0xff5a7d) => {
      const m = D[n++];
      if (!m) return;
      m.visible = true;
      m.material.color.set(col);
      m.position.set(x, .17 + n * .004, -y);
      m.scale.setScalar(r * (hit ? 1.1 : .35 + .65 * Math.min(1, k * 1.4)));
      m.material.opacity = hit ? .6 : .24 + .32 * k;
    };
    for (const q of s.slams) disc(q.x, q.y, q.r, q.t / q.T, q.hit);
    for (const u of s.units) if (u.fuse > 0) disc(u.x, u.y, 2.3, 1 - u.fuse / 1.15, 0, 0xff8a3c);
    for (const b of s.balls) if (b.side) disc(b.x, b.y, b.r, b.t / b.T, 0);
    A.begin(); for (const a of s.arrows) A.put(a.x, .8, -a.y, yaw(a.dir || 0), 1.1, a.side ? 0xff9dbb : 0xffe27a); A.end();
    Q.begin();
    for (const b of s.balls) {
      const u = b.t / b.T; Q.put(b.x0 + (b.x - b.x0) * u, .9 + Math.sin(u * 3.14) * (b.T > 1 ? 7 : 4), -(b.y0 + (b.y - b.y0) * u), 0, 1, 0xffffff);
    }
    Q.end();
    // props are single meshes: there are never more than a handful
    for (const [id, m] of this.propM) if (!s.props.some(p => p.id === id)) { this.scene.remove(m); this.propM.delete(id); }
    for (const p of s.props) {
      let m = this.propM.get(p.id);
      if (!m) { m = new T.Mesh(this.x.geo(p.k, propGeo), toy()); m.castShadow = true; this.scene.add(m); this.propM.set(p.id, m); }
      this.x.place(p, m, t);
      if (p.max && p.hp < p.max) bar(this.labels, p.x, p.k === 'paper' ? 3.4 : 2.6, -p.y, p.hp / p.max, .8);
    }
    // gold arrow at your feet: the next thing to do, when it is off the screen; red when your own flag needs you
    const G = this.guide, h = s.h; G.begin(); if (!s.over && h.dead <= 0 && s.t > 2) {
      const f0 = s.flags[0], f1 = s.flags[1], own = this.time - (this.warned || -9) < 5;
      let g = null, col = 0xe2557f;
      if (own && Math.hypot(f0.x - h.x, f0.y - h.y) > 7) g = f0;
      else if (!s.locked && Math.hypot(f1.x - h.x, f1.y - h.y) > 7) { g = f1; col = 0xffc23d; }
      if (g) {
        const a = Math.atan2(g.x - h.x, -(g.y - h.y)), d = 2.3 + Math.sin(t * 6) * .25;
        G.put(h.x + Math.sin(a) * d, .7, -h.y + Math.cos(a) * d, a, .8, col);
      }
    } G.end();
  }
}
const f1x = s => s.flags[1].x;
