// Island battles on screen. The rules are in sim/rival.js; this turns their events into colour, noise and camera.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, damp, look, bossCard, theme, drive, voice } from './base.js';
import { el, root, g } from '../ui/ui.js';
import { RivalSim, rivalBot, radius, REACH, RAM, CELL } from '../sim/rival.js';
import { FIRST, TACTICS } from '../sim/rival_data.js';
import { Land, Lane, Spots } from './rival_land.js';
import { Signs } from './rival_signs.js';
import { doll, husk, archer, propGeo } from './rival_models.js';
import { bossGeo, captainGeo } from './models.js';
import { yaw, dampAng, bar } from './fort.js';
import { Extras } from './rival_extra.js';
import { Say } from './rival_say.js';
import { Coach } from './rival_coach.js';
import { COL } from '../core/fx.js';
import { clamp, full, ease } from '../core/rng.js';
import { CAPS } from '../data/world.js';

const PLUM = 0x9a3a70, FOE = { grunt: PLUM, idle: 0x8d6d9a, brute: PLUM, shield: 0xa8447e, archer: 0x7a3f8c, bomber: 0xb0503f, raider: 0x6b3a86 };
const once = (k, v = 1) => { if (S.seen[k]) return false; S.seen[k] = v; return true; };

const FLAG = '<path d="M5 2h3v20H5z" fill="#8a5a34"/><path d="M8 3h12l-4 5 4 5H8z" fill="#ffb92e"/>';

export class RivalView extends View {
  constructor(o) {
    super(o, { fov: 42, near: 52, far: 100, bits: 360 });
    const s = this.s = new RivalSim(o), sc = this.scene;
    this.light({ size: 17 }); this.addSea({ y: -1.2 });
    this.help = 'Hold the button until your crew has gathered. Let go facing the enemy and they Charge. Stand on their squares to take them, tents and cannons too. When enough of their land is yours, Charge their flag down. You lose only if your own flag falls.';
    // a captain gets an entrance: his card while the islands close in. Everybody else gets a title and a crash
    this.intro = s.isCap ? 2.2 : 0; if (!s.isCap) this.brief(o.name || 'Rival island', 'Take their land, then their flag');
    this.say = new Say(s.isCap ? 2.4 : 2.1);
    this.land = new Land(sc, s.f, o.region ?? 0, this.R); this.lane = new Lane(sc);
    this.models(sc); this.x = new Extras(this);
    this.cam = { x: s.f.sx * CELL, z: -s.f.sy * CELL, k: 1.75 };
    this.crash = 0;
    this.wave = -1;
    this.late = [];
    this.yw = Math.PI;
    this.look = { focus: .5, band: .36, soft: .34, blur: .8 };
    const xs = [...s.f.mine, ...s.f.theirs, ...s.f.wrecks].map(q => q.x * CELL);
    this.bx = [Math.min(...xs) - 2, Math.max(...xs) + 2];
    this.topZ = -Math.max(...s.f.theirs.map(q => q.y)) * CELL + 2.4;
    const h = this.hud(); h.pill('n', 'crew', '').pill('f', 'land', ''); this.flagP = h.p.f.e; this.flagP.querySelector('svg').innerHTML = FLAG; this.crewP = h.p.n.e; h.gap(); this.pauseBtn(); this.makeBar(); h.action('Hold', input);
    s.learnt = S.seen.rvch || 0; this.coach = new Coach(sc, h.ab, this.hero); this.hush();
    this.tip();
  }
  models(sc) {
    this.hero = new Crowd(sc, doll('hero', false), 1); this.mine = new Crowd(sc, doll('crew'), 74); this.bigs = new Crowd(sc, doll('big'), 44);
    const small = { cast: true };
    this.en = { grunt: new Crowd(sc, husk('grunt'), 80, small), brute: new Crowd(sc, husk('brute'), 40, small), shield: new Crowd(sc, husk('shield'), 24, small), archer: new Crowd(sc, archer(), 24, { cast: false }), bomber: new Crowd(sc, husk('bomber'), 16, { cast: false }), raider: new Crowd(sc, husk('thief'), 20, { cast: false }) };
    this.en.idle = this.en.grunt; this.foes = [...new Set(Object.values(this.en))];
    this.arrows = new Crowd(sc, new Kit().box(.08, .08, .8, C.white, { tint: 1, flat: 1 }).geo(), 50, { cast: false, mat: { glow: 1.2 } });
    this.balls = new Crowd(sc, new Kit().ball(.34, C.white, { tint: 1 }).geo(), 30, { cast: false });
    this.guide = new Crowd(sc, new Kit().cone(.5, 1.3, C.white, { rx: Math.PI / 2, tint: 1, seg: 4 }).geo(), 16, { cast: false, mat: { glow: 1.15 } });
    const o = this.o, s = this.s; this.capG = s.isCap ? captainGeo(s.capI) : bossGeo((o.boss ?? o.region ?? 0) % 5); this.capM = this.bossMesh();
    // each ring that spreads over the ground costs a draw call: at most three at a time (two where a captain brings things of his own), and the one that is nearly gone makes room
    const R = this.rings, add = R.add.bind(R);
    R.add = (...a) => { const on = R.m.filter(o => o.m.visible); if (on.length > (s.isCap ? 1 : 2)) on.reduce((x, y) => y.t > x.t ? y : x).m.visible = false; add(...a); };
    this.spots = new Spots(sc); this.threats = []; this.souls = [];
    this.propM = new Map(); this.slips = null; this.in = { x: 0, y: 0 };
    this.mark = this.arrow(); sc.add(this.mark);
  }
  // a small gold arrow over your own head. It is drawn over everything, so you never lose yourself behind a captain
  arrow() {
    const g = new T.BufferGeometry(), P = [], col = [], tri = (w, h, y, c) => { P.push(-w, y, 0, 0, y - h, 0, w, y, 0); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b); };
    tri(.42, .56, .09, new T.Color(0x2b1626)); tri(.27, .36, 0, new T.Color(0xffc23d));
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, side: T.DoubleSide, forceSinglePass: true }));
    m.renderOrder = 8; m.rotation.x = -.95; m.visible = false; return m;
  }
  // while a shout is up, nothing in the world is written underneath it
  hush() {
    const L = this.labels, text = L.text.bind(L), p = new T.Vector3();
    L.text = (str, x, y, z, size, color, alpha = 1) => {
      p.set(x, y, z).project(this.camera); const top = (1 - p.y) / 2;
      if (this.say.loud) { const [a, b] = this.say.band; if (top > a && top < b) return; }
      // and nothing ever slides under the bar: it stops right below it, or is left out when what it belongs to is off the picture
      const low = (this.signs.floor(this.time) + 9) / this.signs.h; if (top < low) { if (top < low - .1) return; p.y = 1 - low * 2; p.unproject(this.camera); x = p.x; y = p.y; z = p.z; }
      text(str, x, y, z, size, color, alpha);
    };
  }
  bossMesh() { const m = new T.Mesh(this.capG, toy()); m.castShadow = true; m.visible = false; this.scene.add(m); return m; }

  // ---------- the one bar: how much of their land is yours, then what is left to break ----------
  makeBar() {
    const s = this.s, e = this.barE = el('div', 'rvbar live');
    e.innerHTML = `<span></span><div class="segs">${s.f.theirs.map((_, i) => `<i${i === s.need - 1 ? ' class="last"' : ''}><b></b></i>`).join('')}</div><div class="bar bad"><i></i><u></u><u></u></div><div class="rvgoals"><b></b><b></b><b class="t"></b></div><small></small>`;
    this.goalE = [...e.querySelectorAll('.rvgoals b')]; this.goalS = [];
    root.append(e);
    this.barL = e.querySelector('span');
    this.segs = [...e.querySelectorAll('.segs i')];
    this.segB = this.segs.map(q => q.firstElementChild);
    this.hp = e.querySelector('.bar i');
    this.sub = e.querySelector('small');
    this.barS = ''; this.signs = new Signs(e);
  }
  setBar() {
    const s = this.s, B = s.bossU, left = Math.max(0, s.need - s.taken), name = s.isCap ? CAPS[s.capI][0] : 'the big one';
    let mode = 'land', text = left === 1 ? '1 more square opens their flag' : `${left} more squares open their flag`, k = 0;
    if (s.keeper) text = left ? `Take ${left} more square${left > 1 ? 's' : ''}` : '';
    if (s.isCap && left && B && !B.slp && (s.shook || s.firm())) {
      const n = s.toShake(), him = s.capI === 1 ? 'her' : 'him'; text = s.firm() ? `Take ${n} more square${n > 1 ? 's' : ''} to shake ${him}` : `Now Charge ${him}`;
    }
    if (s.isCap && B?.cast > 0) text = s.capI === 1 ? 'Charge her now!' : 'Charge him now!';
    if (!s.locked) { mode = 'flag'; text = s.bossU?.ball ? s.byKevin ? 'Once more, with Kevin' : 'Charge Kevin into their flag' : 'Charge their flag down'; k = s.flags[1].hp / s.flags[1].max; } else if (s.keeper && !left && B) {
      mode = 'boss'; text = !s.isCap ? 'Now break ' + name : s.capI === 1 ? 'Now finish her' : 'Now finish him'; k = B.hp / B.max;
    } else if (s.keeper && s.bossDown) text = `${s.isCap ? name : 'He'} is down. ` + text;
    if (s.over) { mode = 'flag'; k = s.over > 0 ? 0 : k; text = s.over > 0 ? 'It is all yours' : 'Your flag is down'; }
    const id = mode + text; if (id !== this.barS) { this.barS = id; this.barL.textContent = text; this.barE.className = 'rvbar live ' + mode; }
    if (this.needS !== s.need) { this.needS = s.need; this.segs.forEach((e, i) => e.classList.toggle('last', i === s.need - 1)); } // the Crowbar moves the post
    if (mode === 'land') {
      let hot = 0;
      for (const q of s.f.theirs) if (q.side && q.cap > hot) hot = q.cap;
      this.segs.forEach((e, i) => { const v = i < s.taken ? 1 : i === s.taken ? hot : 0; if (e.v !== v) { e.v = v; this.segB[i].style.width = v * 100 + '%'; e.classList.toggle('got', v === 1); } });
    }
    else { const w = (k * 100).toFixed(1) + '%'; if (this.hpW !== w) { this.hpW = w; this.hp.style.width = w; } }
    const note = this.say.busy ? '' : this.x.note();
    if (note !== this.subS) { this.subS = note; this.sub.textContent = note; }
    // the two star goals from the first second on, and a clock when somebody is on his way back
    const lost = s.st.lost, most = s.lossGoal(), par = s.par(), sec = Math.floor(s.t), clock = s.over ? '' : this.x.clock();
    [`★ Lost ${lost} of ${most}`, `★ ${sec} of ${par} s`, clock].forEach((t, i) => {
      const e = this.goalE[i], off = i === 0 ? lost > most : i === 1 && s.t > par; if (this.goalS[i] === t + off) return;
      this.goalS[i] = t + off; e.textContent = t; e.hidden = !t; if (i < 2) e.className = off ? 'off' : '';
    });
    // what you can lose: your flag, always in sight
    const own = s.flags[0], a = Math.ceil(own.hp / own.max * 100);
    this.h.set('f', a + '%');
    this.flagP.classList.toggle('alarm', own.fl > 0 || a < 35 || !!s.bossU?.ball && (s.bossU.stir > 0 || s.bossU.bound === 0));
  }
  // one line at a time, only what matters now, and never again once done
  tip() {
    const s = this.s, H = this.h; let t = '';
    const step = this.ended || s.t < 1.6 || window.__bot === 2 ? '' : s.lesson(); this.coach.tell(step, s.why);
    if (!s.over && !this.ended && !this.say.busy && !step && s.good && !S.seen.rvland && s.locked) t = 'Stand on their square with more people than them.';
    H.hint(t);
  }
  note(key, title, text, wait) { this.say.tell(key, `<b>${title}.</b> ${text}`, wait); }
  // new kinds of people and slipping squares are explained while you are looking at them
  // the moment a Charge stops: how many went down
  struck() {
    const s = this.s, on = s.h.ch > 0, n = s.last?.n || 0; if (on === this.rush) return; this.rush = on; if (on || n < 5) return;
    const huge = n >= 12;
    this.say.shout(huge ? 'Clean sweep!' : 'Strike!', n + ' bowled over', huge ? 'huge' : '');
    sfx(huge ? 'jackpot' : 'streak', { rate: 1 + Math.min(n, 12) * .03 });
  }
  explain() {
    const s = this.s, h = s.h; if (this.time < (this.expT || 0)) return; this.expT = this.time + .25;
    let slip = false; for (const q of s.f.theirs) { if (q.side && q.cap > .3 && q.cap < (q.capS || 0) - .01) slip = true; q.capS = q.cap; }
    // the first time any are on their way: now, whatever else was being said
    if (s.due?.length && !S.seen.rvhorn && s.t > 2) this.say.now('rvhorn', '<b>More of them are coming.</b> The purple sign shows how many, and where');
    if (!this.say.free || s.t < 2.5 || h.dead > 0) return;
    const calm = !s.was && h.ch <= 0; // with the button down there is something more important to look at, and a shout is about to follow
    for (const u of s.units) {
      if (!u.side || u.dead || u.slp || !FIRST[u.kind] || S.seen['rv_' + u.kind]) continue;
      if (u.kind === 'raider' ? u.tk === 3 : calm && Math.hypot(u.x - h.x, u.y - h.y) < 7) return this.note('rv_' + u.kind, ...FIRST[u.kind]);
    }
    if (!calm) return;
    if (this.paired && s.d < 3) return this.note('rvmerge', 'They pair up', 'A big one counts for two. When it is more, he wears the number');
    if (slip && s.locked) this.note('rvslip', 'It slips back', 'Stay until the whole square is gold');
  }

  update(dt) {
    if (this.s.isCap && !this.carded) { this.carded = 1; this.card(); }
    let k = this.tick(dt); const s = this.s, h = s.h; if (this.intro > 0) { this.intro -= k; k = 0; }
    if (k > 0 && !s.over) {
      input.mode = 'stick'; if (window.__bot) rivalBot(s, window.__bot); else { h.mx = input.x; h.my = -input.y; h.held = input.act; } s.update(k);
    }
    for (const e of s.ev) this.event(e); s.ev.length = 0;
    if (s.offer) this.say.still();
    if (k > 0) this.ask(s);
    if (k > 0 && !s.over) { this.struck(); this.explain(); }
    if (!this.paused && !this.choosing) this.say.tick(dt, s.t < 2.5 || s.over);
    for (const q of this.late) if ((q[0] -= k) <= 0 && !q.done) { q.done = 1; q[1](); }
    if (this.late.length) this.late = this.late.filter(q => !q.done);
    this.draw(k > 0 || this.ended ? dt : 0, dt); this.setBar(); this.tip(); this.fx(dt);
  }
  onPick(q) { this.say.shout(q.name, q.text, 'prize', 2); }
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
        if (e.k > .1) this.note('rvsails', 'Your sails', 'They hit harder, and knocked more of them down', 3);
        break;
      case 'gather': sfx('horn', { vol: .35, rate: 1.5, gap: .4 }); break;
      case 'full': sfx('charge', { vol: .7 }); sfx('confirm', { vol: .5, rate: 1.3 }); this.rings.add(s.h.x, -s.h.y, REACH + .6, 0xfff1a8, .35); break;
      case 'charge':
        sfx('rush');
        this.punch(.35 + e.g * .5);
        this.shake.add(.25 + e.g * .3);
        b.burst(x, .2, z, 0xe8d2b0, 16, { v: 5, up: 3, vx: -Math.cos(e.a) * 4, vz: Math.sin(e.a) * 4 });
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
        if (e.any) S.seen.rvch = Math.min(9, (S.seen.rvch || 0) + 1);
        if (e.sea >= 3 && e.n < 12) { this.say.shout('Overboard!', e.sea + ' in the water', 'prize'); sfx('streak', { rate: 1.2 }); }
        else if (e.n < 5 && e.broke >= 2) this.say.shout('Shields down', e.broke + ' broken');
        break;
      case 'splash':
        sfx('splash', { vol: .7, gap: .06, rate: 1.2 });
        b.burst(x, -.6, z, 0xdff6fb, 14, { v: 3.5, up: 8, floor: -1.2 });
        this.rings.add(x, z, 1.6, 0xdff6fb, .7, -.9);
        break;
      case 'pop':
        b.burst(x, .6, z, e.side ? C.plum : C.gold, 5 + e.lv * 4, { v: 3.5 + e.lv, s: .8 + e.lv * .2 });
        sfx('husk_pop', { vol: .5, gap: .05, rate: 1.2 - e.lv * .12 });
        if (!e.side) { this.souls.push({ x, z, t: 0, s: 1 + (e.lv - 1) * .3 }); this.goalE[0].classList.remove('hit'); void this.goalE[0].offsetWidth; this.goalE[0].classList.add('hit'); }
        if (e.lv > 2) this.shake.add(.2);
        break;
      case 'merge':
        b.burst(x, .6, z, 0xffe9a8, 12, { v: 4, glow: .7 });
        this.rings.add(x, z, 1.6 + e.lv * .4, C.gold, .35);
        this.paired = 1; sfx('merge', { rate: .8 + e.lv * .14, vary: 0, gap: .05 });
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
        sfx('boss_roar', { vol: .6, gap: .5 }); this.note('rv_slam', 'Red ring', 'When it closes, everybody in it is hurt. Hold the button and walk out: your people come with you'); break;
      case 'slam':
        sfx('boss_step'); this.shake.add(.5); this.rings.add(x, z, e.r + .6, 0xff5a7d, .4); b.burst(x, .3, z, 0xe8d2b0, 24, { v: 7, up: 6 }); break;
      case 'flag':
        sfx('hit_wood', { vol: .5, gap: .12 });
        if (!e.s && this.time - (this.warned || -9) > 9) {
          // a scratch is a horn and a red arrow. The words are for when it can really go wrong
          const h = s.h, f = s.flags[0], bad = f.hp / f.max < .7; this.warned = this.time; sfx('horn', { vol: bad ? .7 : .35, rate: .8 });
          if (!bad) break;
          const what = h.dead > 0 ? 'Your crew has to hold them off' : Math.hypot(f.x - h.x, f.y - h.y) > 8 ? 'Go back and save it' : 'Get them away from it';
          if (!s.doomed) this.say.shout('Your flag!', (once('rvlose') ? 'If it falls, you lose. ' : '') + what, 'bad', 3);
        } break;
      case 'clank': sfx('hit_wood', { vol: .4, gap: .25, rate: 1.8 }); break;
      case 'ouch': sfx('hurt', { vol: .5, gap: .2 }); this.shake.add(.12); this.hurtFx = Math.min(.4, this.hurtFx + .12); break;
      case 'herodown':
        sfx('die'); if (!s.doomed) this.say.shout('You are down', s.left() ? 'Your crew fights on. Back in five' : 'Back in five. Your flag has to hold', 'bad', 3);
        break;
      case 'back': this.rings.add(x, z, 2, C.gold, .5); sfx('confirm'); break;
      case 'flip':
        this.land.flip(e.q, e.side);
        this.late.push([.36, () => sfx('flip', { rate: e.side ? .8 : 1 + Math.min(8, s.taken) * .05, vary: 0 })]);
        this.rings.add(x, z, 3, e.side ? 0xb0508a : C.gold, .5);
        b.burst(x, .4, z, e.side ? C.plum : C.gold, 16, { v: 5, up: 6 });
        this.shake.add(.15);
        if (!e.side) {
          once('rvland'); if (e.first) this.gained(e);
        } else this.say.word(L, 'Lost', x, 2, z, COL.bad, .8, { life: 1.1 });
        break;
      case 'open':
        this.say.shout('Flag open!', s.bossU?.ball ? 'Charge Kevin into it' : 'Charge it down. They all run home to save it', 'huge', 3);
        sfx('gate_good');
        sfx('horn', { vol: .6, rate: 1.2 });
        this.rings.add(x, z, 5, C.gold, .8);
        this.punch(.5);
        drive(1);
        break;
      case 'lock': this.say.shout('Locked again', 'They took a square back', 'bad', 2); sfx('gate_bad'); break;
      case 'coming': // they are not there yet: a horn, and a purple sign over the place where they will turn up
        sfx('horn', { vol: e.horn ? .6 : .35, rate: .8, gap: .8 });
        break;
      case 'arrive': b.burst(x, .4, z, C.plum, 7, { v: 3, up: 4 }); sfx('husk_groan', { vol: .35, gap: .4, rate: 1.2 }); break;
      case 'stand':
        this.say.shout('Last stand!', `The last ${e.n} come running. After them, nobody`, 'huge', 4);
        sfx('horn', { vol: .8, rate: 1.3 }); sfx('gate_good'); drive(1);
        this.rings.add(x, z, 9, C.gold, .9); this.shake.add(.4); b.burst(x, .5, z, C.gold, 30, { v: 7, up: 8 });
        break;
      case 'closed': this.say.shout('The tents are empty', 'Theirs and yours. Finish it', '', 2); sfx('horn', { vol: .6, rate: .7 }); break;
      case 'doomed': this.say.shout('It is lost', 'They are all at your flag', 'bad', 5); sfx('boss_roar', { vol: .7 }); break;
      case 'join': b.burst(x, .7, z, C.gold, 16, { v: 5, up: 7, glow: .6 }); this.rings.add(x, z, 1.8, C.gold, .5); sfx('gate_good', { vol: .4, gap: .08, rate: 1.3 }); break;
      case 'crack':
        sfx('snap', { vol: .8 }); sfx('hit_wood', { rate: .7 }); this.stop(.07); this.shake.add(.5); this.punch(.5);
        b.burst(x, 1.2, z, C.wood, 22, { v: 7, up: 6 }); this.rings.add(x, z, 2.6, C.gold, .4);
        break;
      // Kevin
      case 'roll':
        sfx('boss_step', { vol: .7 }); this.shake.add(.35); this.kev = { n: 0, t: 1.1 }; b.burst(x, .3, z, 0xe8d2b0, 14, { v: 5 });
        if (s.locked) this.say.shout('He rolls!', 'And he is still asleep', 'prize'); break;
      case 'bounce':
        sfx('snap'); sfx('boss_step'); this.stop(.1); this.shake.add(.8); this.punch(.8); b.burst(x, 1.2, z, C.wood, 24, { v: 8, up: 7 });
        this.say.shout('He bounced!', 'Now he rolls at your flag. Send him back', 'bad', 4); this.warned = this.time; break;
      case 'over': sfx('boss_roar', { vol: .5, rate: .7 }); if (e.self) this.say.shout('Kevin turns over', 'All by himself', 'prize', 3); break;
      case 'sent': this.say.shout('Sent back!', 'He did not notice', 'prize', 4); break;
      case 'flat': b.burst(x, .3, z, 0xe8d2b0, 8, { v: 4 }); sfx('husk_pop', { vol: .5, gap: .04, rate: .7 }); break;
      case 'thump':
        this.warned = this.time; sfx('hit_wood', { rate: .6 }); sfx('boss_step'); this.shake.add(.8); b.burst(x, 1, z, C.wood, 20, { v: 7, up: 6 });
        this.say.shout('Your flag!', once('rvlose') ? 'If it ever falls, you lose. Roll him back' : 'Roll him back', 'bad', 4); break;
      case 'settled': this.rings.add(x, z, 2.4, 0xe8d2b0, .5); break;
      case 'skittle': if (this.kev) this.kev.n = e.n; sfx('husk_pop', { vol: .7, rate: 1 + e.n * .1, vary: 0 }); b.burst(x, .7, z, 0xfff1d6, 8, { v: 6 }); this.shake.add(.12); break;
      case 'timber2': sfx('snap'); sfx('clash'); this.stop(.14); this.shake.add(1); this.punch(1); b.burst(x, 1.2, z, C.wood, 34, { v: 9, up: 8 }); break;
      case 'help':
        if (e.call) this.note('rvcall', 'They heard you', 'A full gather calls people from home, three times a battle');
        if (e.side) { b.burst(x, .4, z, C.plum, 7, { v: 3, up: 4 }); break; } // a plus is good news, so theirs never get one
        L.pop('+' + (e.n || 1), x, 2.2, z, COL.good, e.n > 1 ? .9 : .6, { life: 1.1 });
        sfx('gate_good', { vol: .3, gap: .5, rate: 1.4 });
        break;
      case 'tactic': {
        sfx('evolve', { vol: .6 }); if (window.__bot) this.onPick(TACTICS[e.id]); if (e.id !== 'crowbar') break;
        // you see it bite: both poles crack, and the post on the bar moves up
        for (const f of s.flags) { f.fl = 1; b.burst(f.x, 1.5, -f.y, C.wood, 26, { v: 7, up: 7 }); this.rings.add(f.x, -f.y, 3, f === s.flags[1] ? C.gold : 0xff5a7d, .6); }
        sfx('snap'); this.shake.add(.5); this.barE.classList.remove('jolt'); void this.barE.offsetWidth; this.barE.classList.add('jolt'); break;
      }
      case 'land': b.burst(x, .4, z, C.gold, 24, { v: 6, up: 8 }); this.rings.add(x, z, 3, C.gold, .6); sfx('splash'); break;
      case 'decoy': this.rings.add(x, z, 1.6, C.gold, .4); sfx('popup', { vol: .5 }); break;
      case 'firm': // he cannot be hurt further until more of his land is gone
        if (this.time < (this.firmT || 0) || s.bossDown || !s.locked) break;
        this.firmT = this.time + 5; sfx('hit_wood', { vol: .7, rate: .6 });
        this.say.shout(`Take ${s.capI === 1 ? 'her' : 'his'} land first`, `${s.toShake()} more square${s.toShake() > 1 ? 's' : ''}, then it will hurt`, 'bad', 2);
        break;
      case 'shaken':
        this.say.shout('Shaken!', e.n > 2 ? 'No land left to stand on' : 'Now a Charge will hurt', 'prize', 2);
        sfx('stagger'); sfx('shield_break'); b.burst(x, 1.6, z, 0xbfe6ff, 26, { v: 7, up: 5 }); this.shake.add(.35); this.rings.add(x, z, 3.2, C.gold, .6); b.burst(x, .6, z, 0xfff1d6, 16, { v: 6, up: 5 });
        break;
      case 'prop': sfx('hit_wood', { vol: .4, gap: .1 }); break;
      case 'propdown': sfx('snap', { vol: .7 }); b.burst(x, .8, z, C.cream, 18, { v: 5 }); break;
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
        this.say.shout(e.cap ? 'Captain down!' : 'The big one is down', e.n ? `${e.n > 1 ? e.n + ' of them join' : 'One of them joins'} you. The rest drop everything` : 'Their flag cracks', 'huge', 4);
        this.late.push([.5, () => { const f = s.flags[1]; sfx('snap'); b.burst(f.x, 1.4, -f.y, C.wood, 24, { v: 7, up: 6 }); this.rings.add(f.x, -f.y, 3, C.gold, .6); }]);
        break;
      case 'stage':
        this.stop(.12);
        this.slow = .35;
        this.punch(.8);
        this.shake.add(.7);
        sfx('stagger');
        b.burst(x, 1, z, 0xfff1d6, 30, { v: 8, up: 8 });
        L.pop('+' + e.crew, s.h.x, 2.6, -s.h.y, COL.good, 1.1, { life: 1.4 });
        this.note('rvstage', 'That hurt', 'Some of them change sides. Expect a new trick');
        break;
      case 'end':
        if (e.win) { this.wave = 0; this.slow = .5; this.say.shout('Yours', s.byKevin ? 'Kevin slept through it' : 'All of it', '', 9, 1); sfx('jar_burst'); sfx('number_big'); look.flash = .5; const f = s.flags[1]; b.burst(f.x, 1.5, -f.y, C.gold, 70, { v: 9, up: 9 }); once('rvflag'); } else {
          this.say.shout('Overrun', 'Your flag came down', '', 9, 1); sfx('die');
        }
        drive(0);
        this.finish(s.result(), s.byKevin ? 3.6 : e.win ? 2.7 : 1.8);
        break;
    }
  }
  // what a square brought with it, said on the spot
  gained(e) {
    const t = { tent: 'Tent: +people', cannon: 'Cannon turned', forge: 'Forge: hit harder' }[e.b];
    if (t) {
      // a cannon is no news when there is nobody left to shoot at
      if ((e.b !== 'cannon' || this.s.units.some(u => u.side && !u.slp && !u.dead)) && !S.seen['rvb_' + e.b]) this.note('rvb_' + e.b, { tent: 'You took a tent', cannon: 'You took a cannon', forge: 'You took a forge' }[e.b], { tent: 'It sends you people now', cannon: 'It fires at them now', forge: 'Everyone hits harder while you hold it' }[e.b]);
      else this.say.word(this.labels, t, e.x, 2.7, -e.y, COL.good, .62, { life: 1.6, jit: 0 });
    }
  }

  draw(dt, real) {
    const s = this.s, L = this.labels, t = this.time, h = s.h, f1 = s.flags[1]; L.begin();
    if (this.wave >= 0) this.wave += real * 7;
    const off = s.t < RAM ? 10 * (1 - (s.t / RAM) ** 2) + Math.max(0, this.intro) * 5 : 0;
    this.off = off; this.lastDt = real;
    this.aim = s.was && h.dead <= 0 && s.ahead(); // is there anything in front to Charge?
    this.camera_(real);
    this.land.draw(s, dt, t, this.cam, off, this.wave);
    this.flags(off); this.unitsDraw(off, dt); this.things(dt); this.x.draw(dt); this.land.end();
    const mine = s.left(), en = s.units.reduce((a, u) => a + (u.side && !u.ball ? 1 : 0), 0);
    this.h.set('n', `${mine} against ${en}`);
    this.crewP.classList.toggle('alarm', mine < 3 && s.t > RAM && !s.over);
    // the button says what letting go would do right now
    const full1 = s.rally >= 1, go = full1 && this.aim, foe = full1 && !go && this.nearest(12);
    this.h.act(s.over ? 'Hold' : go ? 'Let go!' : foe ? this.turn(foe) : full1 ? 'All<br>here' : s.was ? 'Keep<br>holding' : 'Hold', 0, h.dead > 0);
    this.coach.draw(h.dead > 0 || s.over ? 0 : s.rally, h.x, -h.y, t, this.covered(s, h));
    if (this.glow !== go) { this.glow = go; this.h.ab.classList.toggle('rvready', go); }
  }
  // full, but nobody that way: the button itself points to where they are
  turn(foe) {
    const h = this.s.h, dx = foe.x - h.x, dy = foe.y - h.y; if (Math.hypot(dx, dy) > this.s.chargeLen + 2) return 'Too<br>far';
    const a = Math.round(Math.atan2(dx, dy) / Math.PI * 4) * 45; // eight directions, so that the label is not rewritten every frame
    return `<svg viewBox="0 0 24 24" width="40" height="40" style="display:block;margin:0 auto -4px;transform:rotate(${a}deg)"><path d="M12 2l8.500 10H15v9H9v-9H3.500z" fill="currentColor"/></svg>Turn`;
  }
  nearest(R) { // whom you would face
    const s = this.s, h = s.h, B = s.bossU; if (B?.ball && !s.locked) return B; let b = !s.locked && Math.hypot(s.flags[1].x - h.x, s.flags[1].y - h.y) < R ? s.flags[1] : null, bd = R;
    for (const u of s.units) if (u.side && !u.dead && !s.stone(u) && !(u.limp > s.t)) { const d = Math.hypot(u.x - h.x, u.y - h.y); if (d < bd) { bd = d; b = u; } }
    return b;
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
      tz -= this.headroom(dt);
    }
    const sp = s.t < 1.5 ? 2.6 : 3.4; c.x = damp(c.x, tx, sp, dt); c.z = damp(c.z, tz, sp, dt); c.k = damp(c.k, k, 2.4, dt);
    if (this.wave < 0 && s.t > 2 && h.dead <= 0) { // whatever else there is to see, you never leave the picture
      const side = 2.9 * c.k;
      c.x = clamp(c.x, h.x - side, h.x + side);
      c.z = clamp(c.z, -h.y - 5.2 * c.k, -h.y + 5.2 * c.k);
    }
    cam.position.set(c.x, 18.4 * c.k, c.z + 12.6 * c.k); cam.lookAt(c.x, 0, c.z - .4); this.rig.follow(c.x, 0, c.z - 2);
  }
  // the big one and their flag have to stand below the bar, not under it: look a little further up when they are close
  headroom(dt) {
    const s = this.s, h = s.h, p = this.hp3 ||= new T.Vector3(), low = this.signs.floor(this.time) + 14, H = this.signs.h, px = H / 34; let need = -9;
    const see = (x, y, top) => {
      if (Math.abs(x - h.x) > 8 || y - h.y < 0 || y - h.y > 9.5) return;
      p.set(x, top, -y).project(this.camera); need = Math.max(need, (low - (1 - p.y) / 2 * H) / px);
    };
    const B = s.bossU, f = s.flags[1]; if (B && !B.slp && !B.ball) see(B.x, B.y, (this.bossTop || 3.3) + .9); see(f.x, f.y, 3.6);
    return this.lift = damp(this.lift || 0, clamp((this.lift || 0) + need, 0, 4.5), 3, dt);
  }
  flags(off) {
    const s = this.s, L = this.labels, t = this.time, I = this.land.isle;
    s.flags.forEach((f, i) => {
      const z = -f.y - (i ? off : 0);
      let tilt = Math.sin(t * 2) * .02;
      if (f.hp <= 0) { // down it comes, slowly at first
        const k = this.fell = (this.fell || 0) + (this.lastDt || 0); if (k > 1.1) return;
        tilt = Math.min(1.5, k * k * 2.2);
      } else if (f.hp < f.max) tilt = .22 * (1 - f.hp / f.max) + f.fl * .07 * Math.sin(t * 40);
      I.build('f' + i, 'flag', i, f.x, 0, z, 1.12 + f.fl * .08, tilt);
      if (f.hp <= 0) return;
      if (!i && f.hp < f.max) bar(L, f.x, 4.4, z, f.hp / f.max, .9); // theirs is the bar at the top
    });
    // a lock hangs on theirs until enough land has changed hands. How much is on the bar, not here
    this.lock ||= this.x.lock();
    this.lock.visible = s.locked && !s.over;
    if (this.lock.visible) {
      this.lock.position.set(s.flags[1].x, 1.35 + Math.sin(t * 2.2) * .08, -s.flags[1].y - off + .5);
      this.lock.rotation.y = Math.sin(t * 1.3) * .5;
    }
  }
  unitsDraw(off, dt) {
    const s = this.s, L = this.labels, t = this.time, h = s.h, H = this.hero; H.begin();
    if (h.dead <= 0) {
      this.yw = dampAng(this.yw, yaw(h.aimT > 0 && h.ch <= 0 ? h.aim : h.face), 14, dt || .016);
      const at = this.inside(h, .35); H.hop(at.x, -at.y, this.yw, 1.4, 0xffc23d, h.walk * .52, h.mv > .05, h.inv > 0 && h.ch <= 0 && Math.sin(t * 30) > 0 ? .5 : h.fl, this.land.hop(s.f.at(h.x, h.y)), h.ch > 0 ? .55 : 0);
      if (h.hp < h.max) bar(L, h.x, 2.3, -h.y, h.hp / h.max);
      // two numbers side by side mean something, one on its own does not
      const B = s.bossU, duel = this.o.req && S.number > 9 && B && !B.slp && Math.hypot(B.x - h.x, B.y - h.y) < 8;
      this.duelT = duel ? (this.duelT || 0) + (this.lastDt || 0) : 0; // a look at each other when they meet, then room for the fight
      if (duel && this.duelT < 3.5) L.text(full(S.number), h.x, 3.1, -h.y, S.number > 99999 ? .62 : .8, COL.me);
      this.duel = duel && this.duelT < 3.5;
    } H.end();
    this.mark.visible = h.dead <= 0 && this.intro <= 0;
    if (this.mark.visible) { const at = this.inside(h, .35); this.mark.position.set(at.x, 2.75 + Math.sin(t * 4) * .1, -at.y); }
    const to = s.was && h.dead <= 0 && !s.over ? s.landing() : null; if (to) s.f.keep(to, CELL / 2 - .77);
    this.lane.draw(to, h.x, h.y, s.rally, s.rally >= 1 && this.aim, dt || .016, t);
    const M = this.mine, B = this.bigs, E = this.en, shirts = []; M.begin(); B.begin(); for (const c of this.foes) c.begin(); this.capM.visible = false;
    for (const u of s.units) {
      const z = -u.y - (u.side ? off : 0), y0 = this.land.hop(s.f.at(u.x, u.y)), sc = 1.12 * (1 + (u.lv - 1) * .3), y = yaw(u.face), v = Math.hypot(u.kx, u.ky), fly = Math.min(1.5, Math.max(0, v - 2.5) * .2), party = s.over > 0 && !u.side ? Math.abs(Math.sin(t * 8 + u.id)) * .6 : 0, lean = u.ch > 0 ? .5 : u.stun > 0 ? -.35 + Math.sin(t * 9 + u.id) * .12 : u.lun * .5 + (u.mv ? .08 : 0), fl = Math.max(u.fl * .7, u.born * .8);
      if (!u.side) {
        const big = u.lv > 1, at = this.inside(u, .2 + .14 * (u.lv - 1), v), K = big ? B : M, gold = u.lv > 3 ? 0xffe27a : 0xffb92e;
        if (!party && u.ch <= 0 && this.scared(u)) K.put(at.x + Math.sin(t * 60 + u.id) * .05, y0 + fly, -at.y, y, sc, gold, Math.max(fl, .25), .68, -.3); // they see it coming, and duck
        else K.hop(at.x, -at.y, y, sc, gold, u.ph * .5, u.mv, fl, y0 + fly + party, party ? 0 : lean);
        if (u.lv > 2) shirts.push([u.lv, at.x, .52 * sc + y0 + fly + party, -at.y, .3 * sc]);
        continue;
      }
      if (u.boss) { this.boss(u, z, y, y0, t, dt, L); continue; }
      const c = E[u.kind] || E.grunt, col = FOE[u.kind] || PLUM, big = u.kind === 'brute' ? .9 : u.kind === 'idle' ? .82 : 1;
      if (u.slp) {
        c.put(u.x, .26 * sc, z, u.id * 1.7, sc * big, col, 0, 1, 0, 1.35);
        if ((u.id * 7 + Math.floor(t * 1.4)) % 9 === 0) L.text('z', u.x + .3, 1 + (t * 1.4 % 1) * .7, z, .55, COL.white, 1 - (t * 1.4 % 1));
        continue;
      }
      if (u.limp > s.t && v < 2.5) { c.put(u.x, y0, z, y, sc * big, 0xd9a8c4, fl, .8, -.2 + Math.sin(t * 7 + u.id) * .1); continue; } // empty-handed
      if (v > 2.5) c.put(u.x, y0 + fly + .2, z, y, sc * big, col, fl, 1, -1.1 + Math.sin(u.id) * .4, t * 9 + u.id);
      else c.hop(u.x, z, y, sc * big, u.fuse && Math.sin(t * 26) > 0 ? 0xffe27a : col, u.ph * .5, u.mv, u.fuse ? Math.max(fl, .3 + .3 * Math.sin(t * 26)) : fl, y0, lean);
      if (u.kind === 'raider' && u.tk === 3) L.text('!', u.x, 1.7, z, .7, COL.bad);
    }
    // whoever you lose goes up, so that nobody just vanishes
    for (const q of this.souls) { q.t += dt; const k = q.t / .9; if (k < 1) M.put(q.x, .6 + k * 3.2, q.z, q.t * 9, 1.1 * q.s * (1 - k * .7), 0xfff6dd, .75); }
    if (this.souls.length) this.souls = this.souls.filter(q => q.t < .9);
    M.end(); B.end(); for (const c of this.foes) c.end();
    this.shirts(shirts, h, s.flags[1]);
  }
  // could something big stand between you and the camera?
  covered(s, h) {
    const near = (x, y, w) => Math.abs(x - h.x) < w && h.y - y > -.6 && h.y - y < 4.6;
    return s.units.some(u => !u.dead && near(u.x, u.y, u.boss ? u.r + 1.4 : 1.3)) || s.f.sq.some(q => q.b && near(q.x * CELL, q.y * CELL, 2.4)) || s.flags.some(f => near(f.x, f.y, 1.6)) || s.props.some(p => near(p.x, p.y, 2.4));
  }
  // where somebody is drawn: a little further in than he stands, so that nobody seems to walk on the water
  inside(u, far, v = 0) {
    const at = this.in; at.x = u.x; at.y = u.y; if (v < 3.4) this.s.f.keep(at, CELL / 2 - .42 - far * (1 - v / 3.4)); return at;
  }
  scared(u) { const D = this.threats; for (let i = 0; i < D.length; i += 3) if (Math.hypot(u.x - D[i], u.y - D[i + 1]) < D[i + 2]) return true; return false; }
  // how many people a big one counts for, on his shirt, where it hides nobody's face. The biggest first, one to a group,
  // none in front of you and none at their flag: that square has its own number
  shirts(all, h, f) {
    const on = []; all.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [lv, x, y, z, k] of all) {
      if (Math.hypot(x - f.x, z + f.y) < 3 || Math.abs(x - h.x) < 1 && z + h.y > -.8 && z + h.y < 1.8) continue;
      if (on.some(o => Math.abs(o[0] - x) < 1.8 && Math.abs(o[1] - z) < 2.2)) continue;
      on.push([x, z]); this.labels.text(2 ** (lv - 1), x, y, z, k, 0x5a2a10);
    }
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
    if (u.id === s.bossId) this.bossTop = top - jump; // as tall as he is drawn: headroom() asks
    if (u.stun > 0) L.text('★ ★ ★', u.x + Math.sin(t * 5) * .3, top + .1, z, .6, COL.good);
    if (u.ball) return this.kevin(u, m, k, z, t, dt, L);
    const stone = u.id === s.bossId && s.stone(u);
    if (!stone && (u.hp < u.max || s.isCap)) bar(L, u.x, top + .55, z, u.hp / u.max, 1.1);
    if (this.duel && u.id === s.bossId) L.text(full(s.o.req), u.x, top + 1.5, z, .9, COL.bad);
    if (u.id === s.bossId && s.isCap) this.x.glass(u, top, z, L, t);
    this.x.over(u, top, z, L, t);
  }
  // Kevin sleeps through all of it. Hit him and he rolls, still asleep, round his own long axis
  kevin(u, m, k, z, t, dt, L) {
    const won = this.s.over > 0 && (this.up = (this.up || 0) + (this.lastDt || 0)) > 1.3, v = Math.hypot(u.kx, u.ky);
    if (v > .5) m.userData.dir = yaw(Math.atan2(u.ky, u.kx));
    if (won) { // at last
      m.position.set(u.x, Math.abs(Math.sin(this.up * 9)) * .3 * Math.max(0, 2 - this.up), z);
      m.rotation.set(0, 0, 0);
      L.text('?', u.x, 2 * k, z, 1.5, COL.white);
      return;
    }
    this.kq ||= [new T.Quaternion(), new T.Euler(), new T.Vector3(0, 1, 0)];
    const [q, e, up] = this.kq;
    m.position.set(u.x, .3 * k, z);
    m.quaternion.setFromEuler(e.set(0, m.userData.dir || 0, 1.5)).multiply(q.setFromAxisAngle(up, -(u.ph0 ??= u.ph) + u.ph));
    if (v < 1) { m.scale.x *= 1 + Math.sin(t * 1.8) * .04; if (t % 2 < 1.3) L.text('Zz', u.x + .7, 1.7 + (t % 2) * .5, z, .8, COL.white, 1 - (t % 2) * .6); }
    if (this.kev && (this.kev.t -= this.lastDt || 0) < 0) {
      if (this.kev.n > 1 && this.s.locked) this.say.shout('Strike!', `Kevin got ${this.kev.n} of them in his sleep`, 'huge');
      this.kev = null;
    }
  }
  things(dt) {
    const s = this.s, t = this.time, A = this.arrows, Q = this.balls, D = this.spots; D.begin();
    const T0 = this.threats; T0.length = 0;
    const disc = (x, y, r, k, hit, left, col = 0xff3a3f) => { D.put(x, -y, r, col, hit ? 1 : Math.min(1, k), hit); if (!hit && left < .55) T0.push(x, y, r); };
    for (const q of s.slams) disc(q.x, q.y, q.r, q.t / q.T, q.hit, q.T - q.t);
    for (const u of s.units) if (u.fuse > 0) disc(u.x, u.y, 2.3, 1 - u.fuse / 1.15, 0, u.fuse);
    for (const b of s.balls) if (b.side) disc(b.x, b.y, b.r, b.t / b.T, 0, b.T - b.t);
    D.end();
    A.begin(); for (const a of s.arrows) A.put(a.x, .8, -a.y, yaw(a.dir || 0), 1.1, a.side ? 0xff9dbb : 0xffe27a); A.end();
    Q.begin();
    for (const b of s.balls) {
      const u = b.t / b.T; Q.put(b.x0 + (b.x - b.x0) * u, .9 + Math.sin(u * 3.14) * (b.T > 1 ? 7 : 4), -(b.y0 + (b.y - b.y0) * u), 0, 1, b.side ? 0xc8325c : 0xffc23d); // whose it is
    }
    Q.end();
    // props are single meshes: there are never more than a handful
    for (const [id, m] of this.propM) if (!s.props.some(p => p.id === id)) { this.scene.remove(m); this.propM.delete(id); }
    this.slips?.begin();
    for (const p of s.props) {
      if (p.k === 'ticket') { // there can be a dozen of these: one draw call for the lot
        if (!this.slips) { this.slips = new Crowd(this.scene, this.x.geo(p.k, propGeo), 40, { cast: false }); this.slips.begin(); }
        this.slips.put(p.x, .16 + Math.sin(t * 3 + p.id) * .08, -p.y, t + p.id, 1.15, 0xffffff); continue;
      }
      let m = this.propM.get(p.id);
      if (!m) { m = new T.Mesh(this.x.geo(p.k, propGeo), toy()); m.castShadow = p.k === 'decoy'; this.scene.add(m); this.propM.set(p.id, m); }
      this.x.place(p, m, t);
      if (p.max && p.hp < p.max) bar(this.labels, p.x, p.k === 'paper' ? 3.4 : 2.6, -p.y, p.hp / p.max, .8);
    }
    this.slips?.end();
    // gold arrow at your feet: the next thing to do, when it is off the screen; red when your own flag needs you
    const G = this.guide, h = s.h; G.begin(); if (!s.over && h.dead <= 0 && s.t > 2) {
      const f0 = s.flags[0], f1 = s.flags[1], own = this.time - (this.warned || -9) < 5;
      let g = null, col = 0xe2557f; const T1 = s.rally >= 1 && !this.aim && this.nearest(12);
      if (T1) { g = T1; col = 0xffc23d; } // full, and looking the wrong way
      else if (own && Math.hypot(f0.x - h.x, f0.y - h.y) > 7) g = f0;
      else if (!s.locked && Math.hypot(f1.x - h.x, f1.y - h.y) > 7) { g = f1; col = 0xffc23d; }
      if (g) {
        const a = Math.atan2(g.x - h.x, -(g.y - h.y)), d = 2.3 + Math.sin(t * 6) * .25;
        G.put(h.x + Math.sin(a) * d, .7, -h.y + Math.cos(a) * d, a, .8, col);
      }
    }
    if (!s.over) this.path(s, G, t);
    this.soon(s, t);
    G.end();
  }
  // whichever way you hit Kevin, also when he is on his way to yours, he ends up at their flag: arrows on the ground show how he gets there
  path(s, G, t) {
    const B = s.bossU, f = s.flags[1]; if (!B?.ball || s.locked || B.bound === 1) return;
    let x = B.x, y = B.y; const step = 1.5, go = (t * 1.6 % 1) * step;
    for (let i = 0; i < 9; i++) {
      const [a, b] = s.rule.way(s, x, y, f), k = i ? step : B.r + .6 + go; x += a * k; y += b * k;
      if (Math.hypot(f.x - x, f.y - y) < 1) return;
      G.put(x, .3, -y, yaw(Math.atan2(b, a)), .62, 0xffc23d);
    }
  }
  // more of them are on the way: a sign in their colour with how many, over the place where they will turn up
  soon(s, t) {
    const at = new Map(), list = []; // two lots for one square are one sign
    if (!s.over) for (const w of s.due || []) { const q = s.f.sq[w.i].side ? s.f.sq[w.i] : s.f.f1; at.set(q, (at.get(q) || 0) + w.n); }
    for (const [q, n] of at) list.push([q.x * CELL, -q.y * CELL, n]);
    this.signs.draw(list, this.camera, t, this.say.loud || this.choosing || this.paused);
  }
}
