// The Bridge on screen. The rules are in sim/bridge*.js, the models in bridge_models.js, each part of the picture in bridge_draw.js.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, look, callout, bossCard, theme, drive, voice } from './base.js';
import { BridgeSim, WEAPONS, EVO, FOES, UPS, BOSSES, W, STEPS, bridgeBot } from '../sim/bridge.js';
import { usesJar } from '../sim/bridge_beats.js';
import { jarParts, toyItem, doll, husk, bossGeo } from './models.js';
import * as M from './bridge_models.js';
import * as D from './bridge_draw.js';
import { COL } from '../core/fx.js'; import { clamp, fmt } from '../core/rng.js';
import { view } from '../core/engine.js'; import { img, hasMedia, el, root } from '../ui/ui.js';
import { toyPic } from './thumb.js';

export const FC = { grunt: 0x8a3463, runner: 0xa8476a, shield: 0x5b3f7a, brute: 0x6b2447, bomber: 0x3b2a3a, hauler: 0x2f6f7c };
const said = new Set(); // announcer lines already used
// One line when he changes, so the player knows what is new before it hits them.
const TRICK = {
  install: ['', 'He brought friends', 'Two stamps now'], cooldown: ['', 'The cold lingers', 'He stamps as well'], pass: ['', 'New season', 'No armour. No patience.'],
  algorithm: ['', 'It copies your weapon', 'It aims twice'], terms: ['', 'The gap moves', 'Do not agree to anything'],
};

// ---------- hints. The first that fits is shown ----------
const near = (list, y = 34) => { for (const q of list) if (q.y < y) return true; return false; };
const RUSH_TIP = 'Rush is full. Press it: five seconds where nobody can touch you.';
const FIRST = [
  [s => s.rushT > 0, 'Run them over! And every plus counts double.'],
  [s => s.foes.some(f => f.big && f.y < 40), 'A big one! Keep your crew in front of him.'],
  [s => s.meter >= 1 && !s.rushes, RUSH_TIP],
  [s => s.boss && s.zones.length, 'Get off the striped ground'],
  [s => s.boss?.inst > .35, 'Hurt him before that bar fills'],
  [s => s.boss, 'Keep him in front of you'],
  [s => near(s.jars, 22), 'Stand in front of the jar to shoot it open. The number is what is left.'],
  [s => near(s.gates) && near(s.foes), 'Plus gates add people. Anyone in front of you gets shot.'],
  [s => near(s.gates), 'Walk through a plus to add that many people'],
  [s => near(s.foes), 'Stand in front of them. Your crew fires by itself.'],
  [s => s.t < 7 && !S.seen.slide, 'Slide your thumb anywhere to move'],
];
// After that, one line the first time each new thing turns up.
const TIPS = [
  ['rush', s => s.meter >= 1, RUSH_TIP],
  ['double', s => s.rushT > 0 && s.gates.some(q => q.val > 0 && q.op === '+' && q.y > 5 && q.y < 34), 'While you run, every plus counts double.'],
  ['toll', s => s.tolls.length, 'Three booths. Walk through the one you want.'],
  ['popup', s => s.boards.length, 'Shoot the little X to close the advert.'],
  ['cage', s => near(s.cages, 24), 'They have your people. Shoot whoever is carrying the cage.'],
  ['redgate', s => s.gates.some(q => !q.wrap && (q.val < 0 || q.op === '-') && q.y < 36), 'Red gates take people. Shoot them and the number climbs.'],
  ['jar', s => near(s.jars, 20), 'Stand in front of a jar to shoot it open. The number is what is left.'],
  ['wrap', s => s.gates.some(q => q.wrap), 'One is a gift, one is a bill. Look before you walk.'],
  ['frost', s => s.frost.length, 'Frost puts your guns on cooldown. Find the warm planks.'],
  ['aim', s => s.zones.some(z => z.aim), 'It aims where you are heading. Change your mind.'],
  ['decline', s => s.walls.length, 'Go through the gap marked Decline.'],
  ['installb', s => s.boss?.inst > .3, 'Hurt him before that bar fills.'],
  ['tw_fine', s => s.twist === 'fine' && s.gates.some(q => q.pair && q.y < 32), 'These two gates are about to swap.'],
  ['tw_sale', s => s.twist === 'sale' && near(s.jars, 20), 'This jar gets cheaper while you wait.'],
  ['tw_renew', s => s.foes.some(f => f.down > 0), 'They get up once. Rush or fire finishes them.'],
  ['tw_edge', s => s.edgeT > 7.8, 'The edges are about to fall. Get to the middle.'],
  ['tw_ice', s => s.twist === 'ice' && s.t > 2, 'You slide. Stop early.'],
  ['slide', s => !S.seen.bridge && s.t > 1 && s.t < 7, 'Slide your thumb anywhere to move'], // only for someone who skipped the first bridge
];

export class BridgeView extends View {
  constructor(o) {
    super(o, { fov: 46, near: 46, far: 88, labels: 900, bits: 380 }); this.s = new BridgeSim(o);
    this.demo = o.demo; const sc = this.scene, R = this.R, r = this.reg = o.region ?? 0;
    this.light({ size: 13, map: 1024, dir: [R.dir[0], 14, 5] }); this.rig.follow(0, 0, -7);
    this.addSea({ y: -9, size: 260, far: 80 }); this.sea.position.z = -60;
    this.help = 'Slide to move. Your crew fires by itself: shoot jars open, walk through plus gates, stay off striped ground. When Rush is full, press it and run over everything for five seconds.';
    const crowd = (geo, max, opt) => new Crowd(sc, geo, max, opt), flat = { cast: false, recv: true };
    // the deck
    this.deck = M.DECKS[r]; this.ice = this.s.twist === 'ice'; this.narrow = this.s.twist === 'narrow'; this.edgeY = 0;
    const plank = w => new Kit().box(w, .3, 1.42, C.white, { y: -.16, r: .06, tint: 1 }).geo();
    this.planks = crowd(plank(this.narrow ? 7.1 : W * 2 + 1.1), 48, flat);
    if (this.narrow) this.edges = crowd(new Kit().box(1.96, .3, 1.42, C.white, { y: -.16, tint: 1, flat: 1 }).geo(), 96, flat);
    this.paint = crowd(new Kit().box(.34, .03, 2.1, C.white, { y: .012, tint: 1, flat: 1 }).geo(), 60, flat);
    this.sideA = crowd(M.sideA(r), 8, { cast: false }); this.sideB = crowd(M.sideB(r), 8, { cast: false });
    this.posts = crowd(M.postGeo(r), 40, { cast: false });
    const rl = new Kit(), rc = [C.woodL, 0xe0a860, 0xdde8ee, 0xa58fc0, 0x5b4a56][r], rd = [C.woodD, 0x9c6a3c, 0x7c8b9c, 0x5c4468, 0x2c2028][r];
    for (const x of [-1, 1]) {
      rl.box(.2, .2, 90, rc, { x: x * (W + .62), y: .74, z: -36, r: .05 });
      rl.box(1.1, .5, 90, rd, { x: x * (W - 1), y: -.6, z: -36, r: .1 });
    }
    sc.add(this.rails = rl.mesh());
    this.piers = crowd(new Kit().cyl(.9, 1.1, 9, C.stoneD, { y: -5, seg: 10, shade: .5 }).geo(), 12, { cast: false });
    if (this.deck.air) this.motes = crowd(new Kit().box(.12, .12, .12, C.white, { tint: 1, flat: 1 }).geo(), 40, { cast: false, mat: { glow: 1.1 } });
    // people
    this.crew = crowd(M.crewGeo(), 96, { cast: false }); this.hero = crowd(doll('hero', false), 1); this.foes = {};
    for (const k of ['grunt', 'runner', 'shield']) this.foes[k] = crowd(M.huskGeo(k), k === 'grunt' ? 340 : 90, { cast: false });
    for (const k of ['brute', 'bomber']) this.foes[k] = crowd(husk(k), 20);
    // seen only by the sun
    this.shade = crowd(M.shadeGeo(), 460);
    this.shade.m.material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.big = crowd(M.dollGeo(), 1);
    // things in the air. Yours glow gold; the wide ones are see-through, so a gap ahead is never hidden by your own shot
    this.shots = crowd(M.cometGeo(), 320, { cast: false, mat: { glow: 1.3 } });
    this.balls = crowd(new Kit().ball(.3, C.white, { seg: 10, tint: 1 }).geo(), 90, { mat: { glow: 1.2 } });
    this.harm = crowd(M.harmGeo(), 40, { cast: false, mat: { glow: 1.15 } });
    this.poles = crowd(M.poleGeo(), 6, { cast: false, mat: { glow: 1.3, alpha: .7 } });
    this.arms = crowd(M.poleArmGeo(), 12, { cast: false, mat: { glow: 1.25, alpha: .7 } });
    this.notes = crowd(M.noteGeo(), 30, { cast: false, mat: { glow: 1.2, alpha: .75 } });
    this.flakes = crowd(M.flakeGeo(), 60, { cast: false, mat: { glow: 1.2 } });
    this.lava = crowd(M.discGeo(), 24, { cast: false, mat: { glow: 1.1, alpha: .55 } });
    // gates, jars, logs, booths, adverts, cages
    this.gp = crowd(new Kit().box(.17, 2.15, .17, C.white, { y: 1.02, tint: 1, r: .06 }).geo(), 90);
    this.gpan = crowd(new Kit().box(1, 1.6, .06, C.white, { y: 1.15, tint: 1, flat: 1 }).geo(), 46, { cast: false, mat: { alpha: .62, glow: 1.1 } });
    const J = jarParts(); this.jl = crowd(J.lid, 6); this.jg = crowd(J.glass, 6, { cast: false, mat: { alpha: .34, double: 1 } }); this.toys = {};
    const lg = new Kit(); lg.cyl(.55, .55, 1, C.wood, { rz: Math.PI / 2, seg: 14, tint: 1 });
    lg.cyl(.5, .5, 1.02, C.woodL, { rz: Math.PI / 2, seg: 14, tint: 1 }); this.logs = crowd(lg.geo(), 16);
    this.booth = crowd(M.boothGeo(), 6); this.cages = crowd(M.cageGeo(), 2);
    this.coins = crowd(M.coinGeo(), 8, { mat: { glow: 1.1 } });
    this.frames = crowd(M.boardGeo(), 4);
    this.exes = crowd(new Kit().cyl(.5, .5, .14, 0xd2403f, { rx: Math.PI / 2, seg: 20 }).tor(.5, .07, C.white, { z: .07, seg: 22 }).geo(), 4);
    this.faces = []; this.falling = [];
    // his things
    this.stamps = crowd(M.stampGeo(), 5); this.plates = crowd(M.plateGeo(), 5, { cast: false });
    this.paper = crowd(M.paperGeo(), 48); this.shards = crowd(M.shardGeo(), 40, { cast: false });
    this.barB = crowd(new Kit().box(1, .5, .2, C.dark, { r: .02 }).geo(), 2, { cast: false });
    this.barF = crowd(new Kit().box(1, .32, .24, C.white, { tint: 1, flat: 1 }).geo(), 2, { cast: false, mat: { glow: 1.15 } });
    // marked ground: a pool of flat planes, two per mark
    const pg = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tex = M.stripes(); this.PLAIN = 14;
    this.marks = Array.from({ length: 24 }, (_, i) => {
      const m = new T.Mesh(pg, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: i < this.PLAIN ? tex : null }));
      m.visible = false; m.renderOrder = 2; sc.add(m);
      return m;
    });
    this.UPS = UPS;
    // only built when somebody gets that far
    this.make = {
      steps: () => crowd(M.stepGeo(), 26, flat),
      drum: () => { const m = new T.Mesh(M.bigDrumGeo(), toy()); sc.add(m); return m; },
      flag: () => { const m = new T.Mesh(M.flagGeo(), toy()); sc.add(m); return m; },
      face: () => {
        const m = new T.Mesh(new T.PlaneGeometry(4.9, 3).translate(0, 1.88, .04), new T.MeshBasicMaterial({ toneMapped: false }));
        sc.add(m); return m;
      },
    };
    this.zaps = [];
    this.form = Array.from({ length: 96 }, (_, i) => { const a = i * 2.39996, q = Math.sqrt(i); return { x: Math.cos(a) * q, z: Math.sin(a) * q, px: 0, pz: 0, ph: Math.random() * 9 }; });
    this.show = 1; this.scroll = 0;
    this.camX = 0; this.pulse = 0;
    this.tilt = 0; this.runners = [];
    this.climbed = 0; this.rushK = 0;
    this.look = { focus: .36, band: .3, soft: .4, blur: .9 };
    this.wordT = this.wordR = 0; this.gunId = this.s.w.id;
    // the two star goals, in sight from the first second
    this.goalN = o.endless ? 0 : this.s.goal(); this.goalJ = this.s.plan.filter(usesJar).length;
    if (this.demo) return;
    const h = this.hud(); h.pill('n', 'crew', this.s.n);
    h.pill('j', 'jar', '0'); h.pill('w', 'bolt', ''); h.p.w.e.classList.add('gun');
    h.gap(); this.pauseBtn();
    h.bar(0, o.endless ? 'Wave 1' : '');
    this.rb = h.action('Rush', input); this.rb.classList.add('rush');
    this.rb.style.setProperty('--m', 0); this.newRush = !S.seen.rush;
    if (this.newRush) this.rb.style.display = 'none'; this.ups = el('div', 'ups live');
    root.append(this.ups);
    if (!this.s.offer) this.onPick();
  }
  onPick() {
    const j = this.goalJ, jars = j === 2 ? 'both jars' : 'all ' + j + ' jars';
    this.brief(this.o.name || 'The Bridge', this.goalN ? `★ Reach the stairs with ${this.goalN}<br>★ Open ${jars}` : 'As far as you can');
  }

  update(dt) {
    if (!this.demo) this.ask(this.s); const k = this.tick(dt), s = this.s;
    if (k > 0 && !s.over) {
      if (this.demo) this.demo(s, k);
      else {
        const by = input.kb ? input.x * 13 * k : input.dragX / view.w * 15.5;
        input.mode = 'drag'; s.tx = clamp(s.tx + by, -W, W);
        if (!S.seen.slide && (this.slid = (this.slid || 0) + Math.abs(by)) > 5) S.seen.slide = 1; // taught, for good
        if (input.actHit && !s.startRush() && s.rushT <= 0) { this.rb.classList.remove('no'); void this.rb.offsetWidth; this.rb.classList.add('no'); }
      }
      if (window.__bot) bridgeBot(s, window.__bot); s.update(k); if (!s.stairs) this.scroll += s.v * k;
    }
    for (const e of s.ev) ON[e.e]?.call(this, e, s); s.ev.length = 0;
    D.drawAll(this, dt, k); if (!this.demo) { this.words(); this.teach(dt); this.panel(); } this.fx(dt);
  }
  // Only one voice at a time: a callout, then the announcer, then the hint. A small callout never talks over a big one,
  // but what you have just been given is never lost: it waits its turn.
  shout(t, sub, cls = '', rank = 1) {
    if (this.demo) return;
    if (this.busy && rank < this.wordR) { if (cls === 'prize') this.held = [t, sub, cls, rank]; return; }
    this.wordT = this.time + 1.3; this.wordR = rank; callout(t, sub, cls);
  }
  get busy() { return this.time < this.wordT; }
  words() {
    if (this.busy || this.paused || this.choosing) return;
    if (this.held) { const h = this.held; this.held = null; this.shout(...h); } else if (this.line) { voice(this.line); this.line = null; }
  }
  joke(id, p = 1) { // a line from the announcer, once a visit, when nobody else is talking
    if (this.demo || said.has(id) || Math.random() > p) return;
    said.add(id); this.line = id;
  }

  // ---------- counters and the button ----------
  panel() {
    const s = this.s, h = this.h, jars = Math.max(s.jarsAll, s.jarsOpen, this.goalJ), met = !!this.goalN && (s.foot ?? s.n) >= this.goalN;
    h.set('n', fmt(s.n) + (this.goalN && !s.stairs ? met ? ' ★' : '/' + this.goalN : '')); h.set('j', s.jarsOpen + '/' + jars);
    if (this.met !== met) { this.met = met; h.p.n.e.classList.toggle('met', met); }
    if (s.jarsOpen >= jars && jars && !this.metJ) { this.metJ = 1; h.p.j.e.classList.add('met'); }
    const wk = s.w.id + s.w.lv + s.gun.evolved;
    if (this.wk !== wk) {
      this.wk = wk; const e = h.p.w.e;
      if (hasMedia('ico_' + s.w.id)) { const o = e.querySelector('img,svg'); if (o) o.outerHTML = img('ico_' + s.w.id); }
      e.classList.toggle('evo', s.gun.evolved);
      h.set('w', (s.gun.evolved ? EVO : WEAPONS)[s.w.id].tag + (s.w.lv > 1 ? ' ' + s.w.lv : ''), 1);
    }
    this.gunId = s.w.id;
    if (this.gotN !== s.got.length) {
      this.gotN = s.got.length; const c = {};
      for (const u of s.got) c[u] = (c[u] || 0) + 1;
      this.ups.innerHTML = Object.keys(c).slice(-7).map(u => `<span>${toyPic(u)}${c[u] > 1 ? `<b>${c[u]}</b>` : ''}</span>`).join('');
    }
    // the button turns up the first time it can do something
    if (this.newRush && (s.meter >= 1 || s.rushT > 0)) {
      this.newRush = false; this.rb.style.display = ''; this.rb.classList.add('arrive');
    }
    const m = s.rushT > 0 ? s.rushT / (s.rushL || 5) : s.meter, full = s.meter >= 1 && s.rushT <= 0;
    this.rb.style.setProperty('--m', m.toFixed(3));
    if (this.rf !== full) { this.rf = full; this.rb.classList.toggle('full', full); } const on = s.rushT > 0;
    if (this.ro !== on) { this.ro = on; this.rb.classList.toggle('going', on); }
    if (s.stairs) h.bar(s.stairs.i / STEPS, 'Coins ×' + s.mult.toFixed(1));
    else if (s.boss && !s.boss.visit) h.bar(s.boss.hp / s.boss.max, s.boss.name, 1);
    else if (s.endless) h.bar((s.wave % 7) / 7, 'Wave ' + Math.max(1, s.wave));
    else h.bar(clamp((s.beat + (s.t > 1.2 ? 1 - Math.max(0, s.next - s.t) / 11 : 0)) / Math.max(1, s.total - 1), 0, 1), this.o.name || 'The Bridge');
    const seg = !!s.boss && !s.boss.visit ? (s.boss.id === 'pass' ? 's5' : 's3') : '';
    if (this.seg !== seg) { this.seg = seg; h.br.classList.remove('s3', 's5'); if (seg) h.br.classList.add(seg); }
    const dr = s.rushT > 0 ? 1 : s.boss ? .7 : ['flood', 'elite', 'rush', 'signature', 'bombs', 'squeeze'].includes(s.beatId) ? .5 : 0;
    if (dr !== this.dr) { this.dr = dr; drive(dr); }
  }

  // ---------- one line at the moment it matters, once ----------
  teach(dt) {
    const s = this.s; if (s.over || s.stairs) return this.say('');
    if (this.busy || root.querySelector('.say')) return this.say(''); // somebody else is talking; the tip keeps its time
    if (!S.seen.bridge && s.d < 1 && !s.endless) { // the first level talks the whole way through
      for (const [on, text] of FIRST) if (on(s)) return this.say(text);
      return this.say('');
    }
    if (this.tip && (this.tipT -= dt) > 0) return this.say(this.tipS);
    if (this.tip) { S.seen[this.tip] = 1; this.tip = null; this.say(''); }
    for (const [id, on, text] of TIPS) {
      if (S.seen[id] || !on(s)) continue;
      this.tip = id; this.tipT = 4.2; this.say(this.tipS = text); break;
    }
  }
  felled(e) { // the giant goes down
    this.bits.burst(e.x, 1.5, -e.y, C.plum, 40, { v: 8, up: 8, s: 2 }); this.bits.burst(e.x, 2, -e.y, C.gold, 26, { v: 7, up: 9 });
    this.rings.add(e.x, -e.y, 6, C.gold, .6); sfx('jar_burst', { rate: .7 }); sfx('husk_pop', { rate: .5 });
    this.stop(.1); this.slow = .35; this.punch(.9); this.shake.add(.6);
    this.shout(e.y < 9 ? 'Close one!' : 'Down!', '', 'prize', 2);
  }
  say(t) { this.h.hint(t); this.h.he?.classList.add('low'); }
  // floating words go up beside the crew, on the side with room, never through the crew number
  beside(text, y, col, size) {
    const s = this.s, off = s.radius + .5 + String(text).length * size * .36;
    this.labels.pop(text, s.x + (s.x > .2 ? -off : off), y, .2, col, size, { jit: .2 });
  }
}

// ---------- what the rules report, as noise, sparks and words ----------
const ON = {
  fire(e) { sfx('shot_' + (e.w === 'twin' ? 'pea' : e.w), { vol: .38, gap: .09, vary: .16 }); },
  pop(e) {
    const br = e.type === 'brute'; if (e.big) return this.felled(e);
    this.bits.burst(e.x, .5, -e.y, e.fire ? 0xff8a3c : FC[e.type], br ? 16 : 4, { v: 3.4, s: br ? 1.5 : .8, glow: e.fire ? .5 : 0 });
    sfx('husk_pop', { vol: .42, gap: .05, vary: .3, pan: e.x / 7 }); if (br) this.shake.add(.12);
  },
  down(e) { this.bits.burst(e.x, .3, -e.y, 0xb79ad6, 2, { v: 2 }); }, getup(e) { this.rings.add(e.x, -e.y, .9, 0xb79ad6, .3); },
  clash(e) { this.bits.burst(e.x, .6, -e.y, C.gold, 5, { v: 3, vz: 2 }); sfx('hit_wood', { vol: .6, gap: .06 }); },
  trample(e) {
    this.bits.burst(e.x, .7, -e.y, 0xffe27a, 4, { v: 6, up: 7, glow: .7 }); sfx('husk_pop', { vol: .5, gap: .04, rate: 1.3 }); this.shake.add(.05);
  },
  lose(e, s) {
    if (e.why === 'giant') { this.shout('He got through', 'He took ' + e.n, 'bad', 3); this.stop(.08); }
    if (e.why !== 'grunt' && e.why !== 'runner') {
      this.beside('-' + e.n, 2.4, COL.bad, 1.2); this.shake.add(.35);
      this.hurtFx = 1;
    } else this.lossT = (this.lossT || 0) + e.n;
    sfx('hurt', { vol: .5, gap: .12 });
  },
  shrug(e, s) {
    if (this.time - (this.shr || 0) > .3) { this.shr = this.time; this.rings.add(s.x, 0, 3, 0xffe27a, .3); sfx('hit_wood', { vol: .5 }); }
  },
  gate(e, s) {
    const c = e.good ? COL.good : COL.bad;
    this.beside((e.d >= 0 ? '+' : '') + e.d, e.small ? 2 : 2.8, e.twice ? 0xffcf4d : c, (e.small ? .75 : 1.35) * (e.twice ? 1.25 : 1));
    this.rings.add(s.x, 0, e.small ? 1.8 : 3.4, e.good ? C.gold : C.plum, .4);
    this.chain = e.small && this.time - (this.ct || 0) < 1 ? (this.chain || 0) + 1 : 0; this.ct = this.time;
    sfx(e.good ? 'gate_good' : 'gate_bad', { vol: e.small ? .4 : .8, rate: e.small ? 1 + Math.min(.8, this.chain * .06) : 1 });
    if (!e.good) this.shake.add(.3); else if (!e.small) this.bits.burst(s.x, .4, 0, C.gold, 14, { v: 5 });
  },
  swap() { sfx('flip'); this.shout('Swapped', '', 'bad', 0); },
  close(e, s) {
    this.labels.pop('Close! ' + e.cm + ' cm', clamp(s.x, -1.7, 1.7), Math.max(5.6, (this.numY || 0) + 1.9), 0, 0xffe27a, .85, { jit: 0, life: 1.1 });
    this.rings.add(s.x, 0, 2.6, 0xffe27a, .35); sfx('streak', { vol: .6, rate: 1.1 });
    this.stop(.05);
  },
  dodge() { sfx('coin', { vol: .3 }); },
  ready() { sfx('charge'); },
  rush(e, s) {
    S.seen.rush = 1; this.shout('Rush!', s.stairs ? 'Five steps, free' : S.seen.double ? '' : 'Pluses count double', 'huge', 3);
    sfx('rush'); this.punch(1);
    this.shake.add(.3); look.flash = .22;
    this.bits.burst(s.x, .5, 0, C.gold, 26, { v: 7, up: 5, glow: .6 }); this.rings.add(s.x, 0, 5, C.gold, .5);
    this.joke('ann_24', .25);
  },
  calm() { sfx('back', { vol: .5 }); },
  // jars, booths, weapons
  crack() { sfx('jar_crack', { vol: .45, gap: .09, vary: .2 }); },
  jar(e, s) {
    const p = e.j.prize, x = e.j.x, z = -e.j.y;
    this.bits.burst(x, 1.3, z, 0xbff5f0, 26, { v: 6, up: 6, glow: .5 });
    this.bits.burst(x, 1.3, z, C.brass, 10, { v: 5 }); this.rings.add(x, z, 4, C.prize, .6);
    sfx('jar_burst'); this.stop(.07);
    this.shake.add(.3); this.pulse = 1;
    look.flash = .25; if (this.demo) return;
    // a name and about four words, for every new thing. The rules have already put it in your hands
    const g = s.gun, fresh = this.gunId !== s.w.id; if (fresh && g.evolved) return; // `evolve` says it, louder
    const gun = fresh ? ['New gun: ' + g.name, WEAPONS[g.id].does] : [g.name + ' ' + s.w.lv, 'hits a third harder'];
    const T2 = {
      crew: ['+' + p.n + ' crew', 'They were in there'], ally: ['Field gun', 'It fires itself'],
      shield: ['Shield ' + p.n, 'Takes the next hits'], toy: ['The big toy', 'She takes hits first'],
    }[p.t] || gun;
    this.shout(T2[0], T2[1], 'prize', 2);
  },
  missed(e) { if (!this.demo) this.labels.pop('Jar missed', e.j.x * .7, 2, 0, COL.bad, .85, { jit: 0, life: 1.2 }); sfx('back'); },
  toll() { sfx('toll', { vol: .5 }); this.joke('ann_17', .6); },
  up(e, s) {
    const u = UPS[e.id]; sfx('toll');
    sfx('pick'); this.pulse = 1;
    this.punch(.5); this.rings.add(s.x, 0, 4.5, C.teal, .6);
    this.bits.burst(s.x, .6, 0, C.teal, 18, { v: 5, up: 6 }); this.shout(u.name, u.text, 'prize', 2);
  },
  evolve(e, s) {
    const g = EVO[e.w]; this.held = null;
    this.shout(g.name, WEAPONS[e.w].name + ' evolved. ' + g.blurb, 'huge', 4); sfx('evolve');
    this.punch(1.3); this.stop(.14);
    this.shake.add(.5); look.flash = .5;
    this.pulse = 1;
    for (let i = 0; i < 3; i++) this.rings.add(s.x, 0, 4 + i * 2, [C.gold, C.prize, C.white][i], .5 + i * .15);
    this.bits.burst(s.x, 1, 0, C.gold, 40, { v: 8, up: 9, glow: .5 });
    if (this.o.un?.length !== 0) this.joke('ann_18', .7);
  },
  trial(e, s) { this.shout(s.gun.name, 'Trial started', s.gun.evolved ? 'huge' : 'prize', 3); sfx('flip'); this.pulse = 1; },
  recruit(e, s) {
    this.labels.pop('+1', e.x, 1.6, -e.y, COL.good, .7); sfx('number_up', { vol: .4 }); this.runners.push({ x: e.x, z: -e.y, t: .6, T: .6 });
  },
  toydead(e, s) {
    this.bits.burst(s.x, 2, -3.5, C.teal, 26, { v: 6, up: 8, s: 1.6 }); this.bits.burst(s.x, 3, -3.5, C.red, 14, { v: 5, up: 8, s: 1.4 });
    sfx('shield_break'); this.shake.add(.3);
  },
  block(e, s) {
    this.beside('blocked', 2.4, COL.prize, .8); sfx('hit_wood');
  },
  boom(e) {
    this.rings.add(e.x, -e.y, e.r, 0xffb75e, .35);
    this.bits.burst(e.x, .4, -e.y, 0xffa04d, e.small ? 6 : 16, { v: 5, glow: .6 });
    sfx('shot_mortar', { vol: e.small ? .4 : .9, gap: .07 }); this.shake.add(e.small ? .05 : .3);
  },
  zap(e) { if (this.zaps.length < 45) this.zaps.push({ ...e, t: .13 }); },
  flood() { this.shout('Flood!', 'All of them. All at once.', 'bad', 2); sfx('horn', { vol: .55 }); },
  big() { this.shout('A big one!', '', 'bad', 3); sfx('boss_roar', { vol: .8 }); sfx('horn', { vol: .5 }); this.shake.add(.3); },
  trail() { sfx('coin', { vol: .25, rate: .8 }); },
  coin(e) {
    sfx('coin', { vol: .45, rate: 1 + e.i * .09, vary: 0 }); this.bits.burst(e.x, .8, -e.y, C.gold, 5, { v: 3, up: 4, glow: .5 });
  },
  swept(e) { this.bits.burst(e.x, 1.1, -e.y, 0x7df0dd, 14, { v: 4, up: 4, glow: .4 }); }, // a gate nobody can reach any more
  // adverts and cages
  popup() { sfx('popup_big'); this.shake.add(.25); this.joke('ann_20', .5); }, adhit(e) {
    if (e.on) this.bits.burst(e.x, 2.4, -e.y + .2, C.red, 1, { v: 2 });
  },
  adclosed(e) {
    this.falling.push({ b: e.b, t: 0, won: 1 }); sfx('close');
    this.bits.burst(e.b.xx, 2.6, -e.b.y, C.gold, 18, { v: 5, up: 6 }); this.shout('Ad closed', '', '', 1);
  }, adgone(e) {
    this.falling.push({ b: e.b, t: 0 });
  },
  freed(e) {
    this.bits.burst(e.x, 1.4, -e.y, C.brass, 24, { v: 6, up: 6 }); this.rings.add(e.x, -e.y, 4, C.gold, .5);
    sfx('jar_burst', { rate: 1.2 }); this.stop(.05);
    for (let i = 0; i < Math.min(9, e.n); i++)
      this.runners.push({ x: e.x + (Math.random() - .5) * 2, z: -e.y + (Math.random() - .5) * 2, t: .9, T: .9 });
    this.shout('Freed!', '+' + e.n + ' crew', 'prize', 2);
  },
  joined(e, s) {
    this.beside('+' + e.n, 2.5, COL.good, 1.3); sfx('gate_good');
  }, taken() {
    this.shout('Taken', 'They got away with them', 'bad', 1);
  },
  edgewarn() { sfx('door_creak', { vol: .9 }); this.edgeV = 0; }, edge() { sfx('door_burst', { vol: .8 }); this.shake.add(.5); },
  // him
  boss(e, s) {
    this.bossN = BOSSES.findIndex(b => b.id === e.b.id); const g = this.scene, old = this.bm;
    if (old) { g.remove(old.m); old.m.geometry.dispose(); old.m.dispose(); } this.bm = new Crowd(g, bossGeo(this.bossN), 1);
    sfx('boss_roar'); sfx('horn', { vol: .5 });
    this.shake.add(.3); if (this.demo) return;
    if (!e.visit) theme('boss');
    if (e.visit) {
      if (e.again) this.shout('Him again', '', 'bad', 2); else bossCard({ img: 'por_boss_' + (this.bossN + 1), name: e.b.name, line: 'He came early.', ms: 2100 });
    } else bossCard({ img: 'por_boss_' + (this.bossN + 1), name: e.b.name, line: e.again && s.twist === 'early' ? 'Where were we.' : e.b.line, ms: 2300 });
    if (!(e.visit && e.again)) { this.wordT = this.time + 2.2; this.wordR = 9; } // his card has the stage to itself
  },
  bossleft() { this.shout('He wanders off', 'He will be back', '', 2); },
  bossmove(e) { sfx('boss_roar', { vol: .4, gap: 1 }); this.bl = 1; }, copy(e, s) {
    this.labels.pop('Inspired by you', s.boss?.x || 0, 1.2, -(s.boss?.y || 14) + 2.6, 0x9ff5ec, .8, { jit: 0, life: 1.2 }); this.bl = 1;
  },
  stagger(e, s) {
    sfx('stagger'); sfx('hit_wood');
    this.stop(.12); this.punch(.8);
    this.shake.add(.6); this.bits.burst(e.x, 3, -e.y, C.gold, 30, { v: 8, up: 9 });
    this.rings.add(e.x, -e.y, 6, C.gold, .6);
    if (e.pass) {
      sfx('shield_break');
      this.shout('Tier ' + (e.mark + 1) + '!', 'One is free. One is not.', 'prize', 3);
    } else this.shout('Stage ' + e.stage, s.d < 1 && e.stage === 3 ? 'Faster now' : TRICK[s.boss?.id]?.[e.stage - 1], 'bad', 3);
    if (e.stage === 2) this.joke('ann_19', .7);
  },
  cancel(e) { this.shout('Install cancelled', '', 'prize', 2); sfx('close'); this.bits.burst(e.x, 1, -e.y + 2, 0x2f9e6b, 20, { v: 5 }); }, installed() {
    this.shout('Installed', 'Get off his half', 'bad', 3); sfx('popup_big'); this.shake.add(.3);
  },
  freeze(e, s) {
    sfx('freeze'); this.bits.burst(s.x, .8, 0, 0xcdf4ff, 16, { v: 4 });
  }, bolted(e) {
    this.bits.burst(e.x, .7, -.3, 0xff5a7d, 10, { v: 4 });
  }, declined(e, s) {
    this.labels.pop('Declined', s.x, 2.8, 0, COL.prize, .9, { jit: 0 }); sfx('coin', { vol: .5 });
  }, agreed() {
    this.shout('You agreed', 'to all of it', 'bad', 2);
  },
  slam(e) {
    const z = e.z; this.bits.burst(z.x, .2, -.4, 0xff8fa3, 14, { v: 6 });
    this.rings.add(z.x, -.4, z.w * .8, 0xff5a7d, .4); sfx('boss_step', { vol: 1 });
    this.shake.add(z.big ? .7 : .45);
  },
  bossdead(e, s) {
    this.bits.burst(e.x, 2, -e.y, C.plum, 60, { v: 9, up: 9, s: 2.4 });
    this.bits.burst(e.x, 2, -e.y, C.gold, 40, { v: 8, up: 10, s: 1.4 });
    this.rings.add(e.x, -e.y, 9, C.gold, .9); sfx('die');
    sfx('jar_burst', { rate: .7 }); this.shake.add(1);
    this.slow = .9; this.punch(1.2);
    look.flash = .6; if (s.endless || !s.stairs) theme('bridge');
    if (!s.endless && !s.stairs) this.shout('One down', 'There were two of them', 'bad', 3);
  },
  // the way out
  stairs(e, s) {
    if (this.demo) return; this.say('');
    this.best = S.rec?.['bridge:stairs'] || 0; this.held = this.line = null;
    this.shout('Up!', 'Every step costs people', 'huge', 4);
    sfx('horn', { vol: .6 });
  },
  stair(e, s) {
    sfx('stair_' + Math.min(5, 1 + Math.floor((e.i - 1) / 4)), { vol: .75, rate: 1 + ((e.i - 1) % 4) * .06, vary: 0, gap: .02 });
    if (e.whole) {
      this.labels.pop('×' + (1 + e.i * .2).toFixed(0), 0, 5.4, -1, C.gold, 2.2, { jit: 0, life: 1 });
      this.punch(.35); this.bits.burst(0, 1, -1, C.gold, 16, { v: 6, up: 7 });
    }
    if (this.best && e.i === this.best + 1) {
      this.newBest = 1; this.bits.burst(2, 1, -1, C.teal, 20, { v: 5, up: 7 });
    }
  },
  top(e) {
    if (this.rb) this.rb.style.display = 'none'; sfx('drum_big');
    if (e.i >= STEPS) sfx('jackpot'); this.shake.add(.6);
    this.cheer = 1; look.flash = .3;
    this.shout('×' + e.mult.toFixed(1), e.i >= STEPS ? 'All the way up' : this.newBest ? 'Best step yet' : 'coins', 'huge', 5);
    this.joke('ann_21', .25);
  },
  end(e, s) {
    if (this.demo) { this.over?.(e.win); return; } if (e.win) S.seen.bridge = S.seen.jar = 1; this.say(''); this.rb.style.display = 'none';
    this.held = this.line = null;
    if (e.win) this.cheer = 1; else { sfx('die'); big('Fell in', 'The number was the point.'); } this.finish(s.result(), e.win ? .5 : 1.7);
  },
};
