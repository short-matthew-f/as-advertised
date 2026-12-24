// The Quest on screen: a tall tilted island, a hero who walks where you tap, and somebody who follows. All rules live in sim/quest*.js.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, callout, bossCard, theme, drive, voice } from './base.js';
import { QuestGame, QuestBot, clear, done, hunting, running, left, bossNow, his1, value, FALLS } from '../sim/quest.js';
import { doll, husk, bossGeo } from './models.js';
import { Land, px, pz } from './quest_land.js';
import { PRIZE, build, hunterGeo, signGeo, boothGeo, swordGeo, keyGeo, stallGeo, barGeo, shopGeo, barsGeo, gateGeo, bellGeo, padGeo, printGeo, flagGeo, THEIRS, MINE } from './quest_models.js';
import { Pointers } from './quest_points.js';
import { COL } from '../core/fx.js';
import { clamp, lerp, ease, back, full, angDiff } from '../core/rng.js';
import { root, g } from '../ui/ui.js';
import { music } from '../core/audio.js';
import { Words } from './quest_words.js';

const PI = Math.PI, OK = 0xd4ffb0, GOLD = 0xffd23d, PINK = 0xff9cc4, CYAN = 0x9ff5ec;
const TILT = .8, FOV = 30, NEAR = 39, FOOD = Object.keys(PRIZE), LOOKS = ['grunt', 'runner', 'shield', 'grunt'];
const HIM = ['Mister Install', 'The Cooldown', 'The Battle Pass', 'The Algorithm', 'Terms & Conditions'];
const num = n => { n = Math.round(n); return n < 1e6 ? String(n) : (Math.floor(n / 1e4) / 100).toFixed(2) + 'M'; };
const fit = s => [1, 1, 1, 1, .9, .78, .68, .6][Math.min(7, String(s).length)]; // longer numbers are written smaller
const said = new Set(); // announcer lines, one each per visit
const say = (id, p = 1) => { if (!said.has(id) && Math.random() < p) { said.add(id); voice(id); } };
const v3 = new T.Vector3();

export class QuestView extends View {
  constructor(o) {
    super(o, { fov: FOV, near: 62, far: 130, bits: 360, labels: 420 });
    this.g = new QuestGame(o);
    this.M = this.g.M;
    this.help = 'Tap somebody smaller than you and take their number. Every step you take, he takes one. Undo is free.';
    this.light({ size: 15 });
    this.addSea({ y: -1.28, far: 125, size: 300 });
    this.look = { focus: .5, band: .4, soft: .3, blur: .75 };
    this.land = new Land(this.M, this.R, o.region ?? 0);
    this.scene.add(this.land.meshes(toy()));
    this.at = this.M.spots.map((q, i) => ({ x: this.land.pts[i].x, z: this.land.pts[i].z, y: this.land.y(this.land.pts[i].z) }));
    this.cast();
    const s = this.now = this.g.st, a = this.at[s.at], b = this.at[this.M.him.from];
    this.H = { x: a.x, y: a.y, z: a.z, r: PI, sq: 1, lean: 0, roll: 0, puff: 0 };
    this.E = { x: b.x, y: b.y + .16, z: b.z, r: .3, sq: 1, lean: 0, roll: 0, puff: 0, sign: true, gone: false, up: 0 };
    this.B = { x: this.at[this.M.gate].x, z: this.at[this.M.gate].z - 2.7, r: 0, sq: 1, lean: 0, roll: 0, puff: 0, y: 0, swing: 0 };
    this.num = this.shownN = s.n;
    this.numE = this.shownE = this.M.him.n;
    this.numB = this.shownB = this.M.boss;
    this.fly = [];
    this.pan = { x: 0, z: 0 };
    this.zoom = 0;
    this.scare = 0; //  0 calm .. 1 he is right behind you
    this.joy = 0; //    the other way round
    this.points = new Pointers(this.camera);
    this.words = new Words(this.labels, this.camera);
    this.head();
    this.ready();
    this.script = this.intro();
  }
  get no() { return (this.o.boss ?? this.o.region ?? 0) % 5; }

  // ---------- everybody and everything ----------
  cast() {
    const sc = this.scene, M = this.M, one = (geo, n = 1, o) => new Crowd(sc, geo, n, o), W = C.white;
    this.hero = one(doll('hero', false));
    this.foes = Object.fromEntries([...new Set(LOOKS), 'brute'].map(k => [k, one(husk(k, false), 14)]));
    this.hunter = one(hunterGeo(true));
    this.bare = one(hunterGeo(false));
    this.board = one(signGeo());
    this.boss = one(bossGeo(this.no));
    this.things = Object.fromEntries(FOOD.map(k => [k, one(build(PRIZE[k]), 8)]));
    this.things.sword = one(swordGeo(), 6);
    this.things.key = one(keyGeo(), 4);
    this.bar = one(barGeo(), 6);
    this.bars = one(barsGeo(), 6);
    this.bell = one(bellGeo());
    this.pad = one(padGeo(), 60, { cast: false, recv: true });
    this.prints = one(printGeo(), 40, { cast: false, mat: { glow: 1.05, alpha: .9 } });
    this.flags = one(flagGeo(), 40, { cast: false });
    this.hoop = one(new Kit().add(new T.RingGeometry(.84, 1, 40).rotateX(-PI / 2), W, { tint: 1 }).geo(), 40, { cast: false, mat: { glow: 1.15, alpha: .96 } });
    this.hoop.m.renderOrder = 4;
    this.crowds = [this.hero, this.hunter, this.bare, this.board, this.boss, this.bar, this.bars, this.bell, this.pad, this.prints, this.flags, this.hoop, ...Object.values(this.foes), ...Object.values(this.things)];
    // Buildings that stay where they are.
    const fixed = (geo, i, dz = 0, s = 1) => { const m = new T.Mesh(geo, toy()); m.position.set(this.at[i].x, this.at[i].y, this.at[i].z + dz); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; sc.add(m); return m; };
    fixed(gateGeo(), M.gate, -.5);
    if (M.hat >= 0) fixed(stallGeo(), M.hat, -1.25, .95);
    fixed(boothGeo(), M.him.from, -.35, 1.1);
    M.spots.forEach((q, i) => { if (q.k === 'door') fixed(shopGeo(q.prize.k === 'sword' ? 0x4f8fb8 : C.red), i, -1.45, 1.05).position.x += this.side(i); });
    // Who stands with his back to which road: the pole goes across the way on.
    this.poles = M.spots.filter(q => q.across).map(q => { const on = M.next[q.id].find(j => M.spots[j].r > q.r), a = this.at[q.id], b = this.at[on]; return { i: q.id, x: lerp(a.x, b.x, .36), z: lerp(a.z, b.z, .36), r: Math.atan2(b.x - a.x, b.z - a.z), up: 1 }; });
    this.face = M.spots.map((q, i) => ({ look: q.across || i === M.foes.reduce((a, b) => (M.spots[b].n > M.spots[a].n ? b : a), M.foes[0]) ? 'brute' : LOOKS[(q.n * 7 + i) % 4], food: FOOD[(q.n + i) % FOOD.length], yaw: (i % 3 - 1) * .25 }));
  }
  side(i) { return Math.sign(this.at[i].x) * .55; } // shops stand a little to the outside, so that the road to the gate stays free
  // How big somebody looks, by number, the same for everyone: that is what makes a big one look big.
  size(n) { return 1.32 + 1.15 * clamp(Math.log(Math.max(1, n)) / Math.log(this.M.best), 0, 1.2); }
  tall(i) { return this.size(value(this.M, this.now, i)) + (this.M.spots[i].across ? .28 : 0); }

  // ---------- counters, buttons, stars ----------
  head() {
    const h = this.hud();
    h.box.classList.add('qs');
    h.pill('n', 'number', full(this.now.n));
    h.pill('l', 'heart', String(this.g.lives));
    h.gap();
    h.btn('undo', 'Undo', () => this.undo());
    h.btn('hint', 'Hint', () => this.hint());
    this.pauseBtn();
    const box = h.goal('<div class="tgoals"><button class="stargoal on"></button><button class="stargoal on"></button></div>');
    [this.sg, this.cl] = box.querySelectorAll('.stargoal');
    this.sg.innerHTML = `${g('star', 18)}<span>Ring with <b>${full(this.M.goal)}</b></span>`;
    this.cl.innerHTML = `${g('star', 18)}<span>No falls, no hints</span>`;
    this.sg.onclick = () => { sfx('tap'); this.tell(`Ring his bell with ${full(this.M.goal)} or more for a star. The most possible here is ${full(this.M.best)}.`, 4600); };
    this.cl.onclick = () => { sfx('tap'); this.tell('A star for no falls and no hints. Undo is free and costs nothing.', 4600); };
    h.action('Hold:<br>map', input);
  }
  // One voice at a time: a lesson stays until you move on, a remark goes by itself, and either one pushes out the other.
  tell(text, ms = 4200) { this.lesson(''); toast(text, ms); }
  hush() { root.querySelectorAll('.toast').forEach(e => e.remove()); }
  lesson(text) {
    if (window.__bot) return;
    if (text) this.hush();
    this.h.hint(text);
    if (text) this.h.he.className = 'hint live lesson';
    this.taughtAt = this.time;
  }
  once(key, text) { // said the first time it matters
    if (window.__bot || S.seen['q_' + key]) return false;
    S.seen['q_' + key] = 1;
    this.lesson(text);
    this.taught = key;
    return true;
  }

  // ---------- film: generators that yield [seconds, u => ...] ----------
  play(dt) {
    while (this.script && dt > 0) {
      if (!this.beat) {
        const n = this.script.next();
        if (n.done) { this.script = null; this.after(); return; }
        this.beat = { d: n.value[0], f: n.value[1], t: 0 };
      }
      const b = this.beat, use = Math.min(dt, b.d - b.t);
      b.t += use;
      dt -= use;
      if (b.f) b.f(b.d ? b.t / b.d : 1);
      if (b.t >= b.d - 1e-6) this.beat = null;
    }
  }
  get wide() { return .536 * this.camera.aspect; } // world units across the screen for each unit of camera distance
  // Look at a place for a moment, whatever else the camera would like to do.
  aim(x, y, z, d, q) { this.shotAt = { x, y, z, d, q }; }
  *intro() {
    // The whole promise first: him at the top, then all the way down to you.
    const top = this.at[this.M.gate], H = this.H, y0 = top.y;
    this.cam = { x: top.x, y: y0 + 1.6, z: top.z + .4, d: 27 };
    this.aim(top.x, y0 + 1.6, top.z + .4, 27);
    if (this.demo) { this.shotAt = null; return; }
    this.skip = false;
    big(HIM[this.no], `He has ${full(this.M.boss)}. You have ${full(this.now.n)}.`);
    sfx('boss_roar', { vol: .6 });
    for (let t = 0; t < 1.55 && !this.skip; t += .05) yield [.05, () => { this.B.sq = 1 + Math.sin(this.time * 9) * .03; }];
    root.querySelectorAll('.big').forEach(e => e.remove());
    const n = 46;
    for (let k = 1; k <= n && !this.skip; k++) yield [.048, () => { const u = ease(k / n); this.aim(lerp(top.x, H.x, u) + Math.sin(u * PI * 2) * 1.2, lerp(y0 + 1.6, H.y + .6, u), lerp(top.z + .4, H.z - 2.6, u), 27 + 12 * u); }];
    this.shotAt = null;
    H.puff = .8;
    sfx('number_up');
    yield [.5];
    if (!S.seen.quest) this.lesson('Tap somebody smaller. Beat them and their number is yours.');
  }
  // One plain step: you and him at the same time.
  *stride(a, b, d) {
    const H = this.H, p = this.at[a.at], q = this.at[b.at];
    const mine = this.path(H, p, q, .34), his = this.hisPath(a, b);
    sfx('step_road', { vol: .5, rate: .95 + (b.t % 2) * .12, vary: .04 });
    yield [d, u => { mine(u); his(u); }];
    this.now = b;
    this.bits.burst(H.x, H.y + .1, H.z + .2, 0xe8d3a6, 3, { v: 1.4, up: 1.6, s: .5, life: .35 });
    yield* this.bite(a, b);
  }
  path(P, p, q, up) {
    const x0 = P.x, z0 = P.z, r0 = P.r, r1 = r0 + angDiff(r0, Math.atan2(q.x - x0, q.z - z0));
    return u => { P.x = lerp(x0, q.x, u); P.z = lerp(z0, q.z, u); P.y = this.land.y(P.z) + Math.abs(Math.sin(u * PI)) * up; P.r = lerp(r0, r1, Math.min(1, u * 3)); P.lean = .12 * Math.sin(u * PI); P.sq = 1 + .1 * Math.sin(u * PI); };
  }
  hisPath(a, b) {
    const E = this.E;
    if (a.hs !== 1 || b.hs !== 1) return () => { };
    if (b.h !== a.h) { const go = this.path(E, this.at[a.h], this.at[b.h], running(b) ? .5 : .16); return u => go(u); }
    if (b.trip) { const r = E.r; return u => { E.lean = Math.sin(Math.min(1, u * 1.4) * PI) * 1.25; E.y = this.land.y(E.z) + .05; E.r = r + Math.sin(u * 30) * .1; if (u > .3 && this.fell !== b) { this.fell = b; sfx('hit_wood', { vol: .5 }); this.bits.burst(E.x, E.y + .3, E.z, 0xfff4dc, 7, { v: 3, up: 4 }); } }; }
    return () => { };
  }
  // He eats what he passes, and you see the number go up.
  *bite(a, b) {
    if (b.ate < 0) return;
    const E = this.E, p = this.at[b.ate], first = !this.fedOnce;
    this.fedOnce = true;
    sfx('munch');
    this.bits.burst(p.x, p.y + .7, p.z, THEIRS, 18, { v: 4, up: 5 });
    this.numE = b.m;
    E.puff = 1.3;
    this.words.pop('+' + num(b.bite), p.x, p.y + 2.2 * this.size(b.m) * .8, p.z, THEIRS, .95, { life: 1.2, jit: 0 });
    this.shake.add(.12);
    if (first) { this.slow = .35; yield [.32]; }
    if (this.M.spots[b.ate].k === 'sword') { callout('He took the sword', `×${this.M.spots[b.ate].n} for him`, 'bad'); sfx('gate_bad'); yield [.4]; }
  }
  *walk(res) {
    const P = res.path, chase = running(P[0]) && P.at(-1).nab, n = P.length - 1;
    if (chase) { this.chasing = true; drive(1); if (!window.__bot && !(this.time - this.cheered < 2.4)) say('ann_36'); }
    for (let k = 1; k <= n; k++) {
      const a = P[k - 1], b = P[k];
      if (b.nab) yield* this.nab(a, b, n);
      else if (b.a !== a.a || b.b !== a.b || b.won) {
        const j = b.at, fresh1 = !clear(this.M, a, j);
        if (b.won) { yield* this.bellRing(a, b); return; }
        if (fresh1) yield* this.deal(a, b); else yield* this.stride(a, b, hunting(a) ? .3 : .2);
      } else yield* this.stride(a, b, chase ? Math.max(.13, .2 - k * .008) : hunting(a) ? .3 : a.hs === 1 ? .22 : Math.max(.1, .17 - n * .006));
    }
    this.chasing = false;
    if (res.caught) yield* this.grabbed(P.at(-1), res.after);
  }
  // Somebody or something stands on the spot: up to it, deal with it, then onto its place, and only then does he move.
  *deal(a, b) {
    const H = this.H, q = this.M.spots[b.at], p = this.at[b.at], x0 = H.x, z0 = H.z, near = q.k === 'foe' ? .62 : .72, half = { x: lerp(x0, p.x, near), z: lerp(z0, p.z, near) };
    const mid = { ...b, h: a.h, m: a.m, hs: b.met ? 0 : b.hs, a: b.a, b: b.b };
    this.keep = b.ate; // still there until he gets to it
    this.turning = b.turned > 0; // his number stays pink until he has worked it out
    const go = this.path(H, null, half, .3);
    sfx('step_road', { vol: .5 });
    yield [.17, go];
    H.y = this.land.y(H.z);
    H.sq = 1;
    if (q.k === 'foe') yield* this.fight(a, b, q, p); else yield* this.use(a, b, q, p);
    this.now = mid;
    if (b.turned > 0) yield* this.turn(a, b);
    if (b.turned < 0) this.sour(b);
    const mine = this.path(H, null, p, .2), his = this.hisPath(a, b), slow = b.hs === 1 && !b.met && b.h !== a.h;
    yield [slow ? .28 : .13, u => { mine(Math.min(1, u * (slow ? 1.6 : 1))); his(u); }];
    H.y = this.land.y(H.z);
    H.sq = 1;
    H.lean = 0;
    this.keep = -1;
    this.now = b;
    yield* this.bite(a, b);
    if (b.met) yield* this.meet(b);
  }
  *fight(a, b, q, p) {
    const H = this.H, big1 = q.across, x0 = H.x, z0 = H.z, dx = p.x - x0, dz = p.z - z0;
    yield [.08, u => { H.sq = 1 - .18 * u; H.x = x0 - dx * .12 * u; H.z = z0 - dz * .12 * u; }];
    yield [.07, u => { H.sq = 1 + .14 * u; H.lean = .4 * u; H.x = x0 + dx * .45 * u; H.z = z0 + dz * .45 * u; }];
    const w = q.n / Math.max(1, a.n), s = this.tall(q.id);
    this.stop(big1 ? .11 : .05);
    this.punch(big1 ? .5 : .14);
    this.shake.add(big1 ? .55 : .2 + w * .15);
    sfx('sword', { vol: .8 });
    sfx(big1 ? 'boom_small' : 'husk_pop');
    this.bits.burst(p.x, p.y + .8, p.z, C.plum, big1 ? 34 : 16, { v: big1 ? 7 : 4.5, up: big1 ? 7 : 5 });
    this.gone = q.id;
    const l = Math.hypot(dx, dz) || 1, v = big1 ? 8 : 6;
    this.fly.push({ k: this.face[q.id].look, x: p.x, y: p.y + .3, z: p.z, vx: dx / l * v + (dx > 0 ? 2 : -2), vy: 9, vz: dz / l * v * .5, r: 0, roll: 0, s, t: 0 });
    if (big1) { const o = this.poles.find(o => o.i === q.id); if (o) o.open = 1; sfx('drawbridge', { vol: .5 }); this.rings.add(p.x, p.z, 3.4, MINE, .6, p.y + .12); if (!(b.turned > 0)) callout('Road open', '', 'prize'); }
    this.gain(b, a, p);
    yield [.1, u => { H.lean = .4 * (1 - u); H.sq = 1; }];
  }
  *use(a, b, q, p) {
    const H = this.H, B = this.bits, k = q.k === 'door' ? q.prize.k : q.k;
    H.lean = 0;
    if (q.k === 'door') {
      sfx('unlock');
      this.opened = q.id;
      B.burst(p.x + this.side(q.id), p.y + 1, p.z - .7, C.stone, 16, { v: 4 });
      this.shake.add(.2);
      yield [.28];
    }
    this.gone = q.id;
    if (k === 'key') { sfx('confirm'); B.burst(p.x, p.y + .8, p.z, C.gold, 14, { v: 3 }); this.words.pop('Key', H.x, H.y + 2.4 * this.size(a.n) * .8, H.z, COL.coin, .8, { life: 1.1, jit: 0 }); yield [.08]; return; }
    if (k === 'hat') { sfx('flip'); yield* this.hats(b); return; }
    if (k === 'sword') {
      sfx('evolve');
      look.flash = .25;
      this.punch(.7);
      this.stop(.08);
      this.slow = .3;
      B.burst(p.x, p.y + 1, p.z, C.glass, 36, { v: 6, up: 7, glow: .5 });
      this.rings.add(H.x, H.z, 3.6, CYAN, .7, H.y + .1);
      callout(`×${q.k === 'door' ? q.prize.n : q.n}`, `${full(a.n)} becomes ${full(b.n)}`, 'huge');
    } else { sfx('gate_good', { vol: .8 }); sfx('munch', { vol: .4 }); B.burst(p.x, p.y + .6, p.z, 0xffc98a, 14, { v: 3.5 }); }
    this.gain(b, a, p);
    yield [.1];
  }
  // Your number goes up, and so do you.
  gain(b, a, p) {
    const d = b.n - a.n - (b.nab ? 0 : 0), H = this.H;
    if (!d) return;
    this.num = b.n;
    this.sum = null;
    H.puff = clamp(.45 + d / Math.max(1, a.n) * .7, .45, 1.7);
    this.words.pop('+' + num(d), p.x, p.y + 1.5, p.z, COL.good, clamp(.85 + d / a.n * .3, .85, 1.35) * fit(d), { life: 1.05, jit: 0, up: 2 });
    sfx(d > a.n * .8 ? 'number_big' : 'number_up', { rate: .85 + Math.min(.7, b.t * .012), vary: 0 });
  }
  // ---------- him ----------
  *hats(b) {
    const H = this.H, r0 = H.r;
    this.words.pop('Nice hat', H.x, H.y + 3.4, H.z, COL.white, .62, { life: 1.3, jit: 0 });
    yield [.55, u => { H.r = r0 + Math.sin(u * PI * 2) * .5; H.sq = 1 + Math.sin(u * PI * 3) * .06; }];
    H.r = r0;
  }
  // He has seen you. Over to his booth, one look, his card, and back.
  *meet(b) {
    const E = this.E, p = this.at[this.M.him.from], H = this.H;
    sfx('spotted');
    music(null);
    yield [.12];
    this.aim(p.x, p.y + 1.1, p.z + .4, 25);
    yield [.55];
    E.up = 1;
    E.puff = 1;
    sfx('spotted', { rate: 1.25 });
    const r0 = E.r, r1 = r0 + angDiff(r0, Math.atan2(H.x - E.x, H.z - E.z));
    this.words.pop('!', E.x, E.y + 3.4, E.z, PINK, 1.6, { life: 1.1, jit: 0, up: .5 });
    yield [.22, u => { E.r = lerp(r0, r1, ease(u)); E.sq = 1 + Math.sin(u * PI) * .22; }];
    theme('hunted');
    this.met = true;
    if (!window.__bot) { bossCard({ img: 'por_hunter', name: 'The Retargeter', line: 'He takes a step for every step of yours.', ms: 2200 }); say('ann_35'); }
    this.skip = false;
    for (let t = 0; t < (window.__bot ? .3 : 2) && !this.skip; t += .1) yield [.1];
    root.querySelectorAll('.bossin').forEach(e => e.classList.add('out'));
    E.up = 0;
    this.shotAt = null;
    this.once('him', `He has <b>${num(b.m)}</b>, you <b>${num(b.n)}</b>, and he eats what he passes. Get bigger than him.`);
    yield [.25];
  }
  // The heart of it: you have just become bigger than the man who follows you. You, then him, then both.
  *turn(a, b) {
    const E = this.E, H = this.H, m = a.m, dx = E.x - H.x, dz = E.z - H.z, W = this.words;
    this.lesson('');
    this.hush();
    this.turning = true;
    music(null); // his tune stops dead, and yours comes in when the sign is down
    sfx('turned');
    this.stop(.12);
    look.flash = .22;
    this.shake.add(.3);
    H.puff = 2.3;
    this.joy = 1;
    this.scare = 0;
    this.bits.burst(H.x, H.y + 1, H.z, C.gold, 48, { v: 6, up: 9, glow: .5 });
    this.aim(H.x * .94, H.y + 2.1, H.z, 25, 9);
    const h0 = H.r, h1 = h0 + angDiff(h0, Math.atan2(dx, dz)), e0 = E.r, e1 = e0 + angDiff(e0, Math.atan2(-dx, -dz)), front = e1 + angDiff(e1, Math.sign(-dx || 1) * .5);
    let ring = 0;
    yield [.62, u => { if (u > ring * .3 && ring < 3) { this.rings.add(H.x, H.z, 2.6 + ring * 1.4, MINE, .6 + ring * .12, H.y + .12); ring++; } H.r = lerp(h0, h1, ease(Math.min(1, u * 1.6))); H.sq = 1 + Math.sin(u * PI) * .34; H.y = this.land.y(H.z) + Math.sin(u * PI) * .35; }];
    // Him. He has just worked it out.
    this.aim(E.x * .94, E.y + 2.5, E.z, 24, 11);
    yield [.26, u => { E.r = lerp(e0, front, ease(u)); }];
    this.known = true;
    E.puff = 1;
    W.pop('!', E.x + 1.5, E.y + 1.1 * this.size(m), E.z, COL.white, 1.8, { life: .9, up: .5 });
    yield [.34, u => { E.sq = 1 + Math.sin(u * PI) * .2; E.x += Math.sin(this.time * 70) * .014; }];
    // Down goes the sign.
    E.sign = false;
    this.sign = { x: E.x + Math.sin(E.r) * .5, y: E.y + .5, z: E.z + Math.cos(E.r) * .5, vy: 6, rx: 0, r: E.r, on: 1 };
    sfx('sign_drop');
    yield [.3, u => { E.lean = -.3 * ease(u); }];
    this.shake.add(.35);
    this.bits.burst(E.x, E.y + .2, E.z + .7, 0xe8d3a6, 18, { v: 5, up: 3 });
    theme('chase');
    callout('Now he runs', `${num(b.n)} against ${num(m)}`, 'huge');
    if (!window.__bot) { say('ann_40'); this.cheered = this.time; }
    const r1 = E.r, r2 = e1 + PI;
    this.shotAt = null;
    yield [.42, u => { E.lean = -.3 * (1 - u); E.r = r1 + angDiff(r1, r2) * ease(u); E.y = this.land.y(E.z) + Math.abs(Math.sin(u * PI * 2)) * .35; H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 2)) * .4; }];
    this.turning = this.known = false;
    this.turned = true;
  }
  sour() { theme('hunted'); this.E.sign = true; this.sign = null; }
  // Caught him. The biggest prize on the map, so it is allowed to take a second.
  *nab(a, b, n) {
    const H = this.H, E = this.E, p = { x: E.x, y: E.y, z: E.z };
    this.aim(p.x, p.y + 1, p.z, 25);
    const x0 = H.x, z0 = H.z, y0 = H.y;
    this.slow = .4;
    yield [.26, u => { H.x = lerp(x0, p.x, u * .86); H.z = lerp(z0, p.z, u * .86); H.y = lerp(y0, p.y, u) + Math.sin(u * PI) * 1.7; H.r = Math.atan2(p.x - x0, p.z - z0); H.lean = .5 * u; E.sq = 1 - .25 * u; }];
    this.stop(.16);
    look.flash = .28;
    this.punch(1);
    this.shake.add(.9);
    sfx('sword');
    sfx('husk_pop');
    sfx('jackpot');
    this.bits.burst(p.x, p.y + .8, p.z, C.gold, 60, { v: 8, up: 10, glow: .4 });
    this.bits.burst(p.x, p.y + 1, p.z, 0xfff4dc, 26, { v: 6, up: 8 });
    this.rings.add(p.x, p.z, 5, 0xffffff, .7, p.y + .12);
    E.gone = true;
    const dx = p.x - x0 || .5, l = Math.hypot(dx, p.z - z0) || 1;
    this.fly.push({ k: 'bare', x: p.x, y: p.y + .4, z: p.z, vx: dx / l * 7, vy: 13, vz: (p.z - z0) / l * 5, r: E.r, roll: 0, s: this.size(a.m), t: 0 });
    this.now = b;
    this.chasing = false;
    callout('Got him', `+${full(b.cat)}`, 'huge');
    this.gain(b, a, p);
    H.puff = 1.8;
    yield [.2, u => { H.lean = .5 * (1 - u); }];
    yield [.5];
    H.x = p.x;
    H.z = p.z;
    H.y = this.land.y(H.z);
    this.shotAt = null;
    music('quest');
    drive(.45);
  }
  // Caught you: a tap on the shoulder, a note, and you are back at the boat, a quarter lighter.
  *grabbed(b, s2) {
    const H = this.H, E = this.E, lost = b.n - s2.n, p = this.at[s2.at];
    sfx('hurt');
    sfx('boss_step');
    this.hurtFx = 1;
    this.shake.add(.7);
    this.stop(.08);
    callout('He got you', `-${num(lost)}, and back to the start`, 'bad');
    this.bits.burst(H.x, H.y + 1, H.z, C.gold, 30, { v: 6, up: 7 });
    this.num = s2.n;
    H.puff = -.5;
    E.up = 1;
    const x0 = H.x, z0 = H.z;
    yield [.3, u => { E.sq = 1 + Math.sin(u * PI) * .12; H.roll = u * .6; }];
    yield [.8, u => { const e = ease(u); H.x = lerp(x0, p.x, e); H.z = lerp(z0, p.z, e); H.y = this.land.y(H.z) + Math.sin(u * PI) * 6; H.roll = u * PI * 4; }];
    H.roll = 0;
    H.y = p.y;
    sfx('splash', { vol: .4 });
    this.now = s2;
    this.shake.add(.3);
    E.up = 0;
    this.fallen = true;
  }

  // ---------- the bell ----------
  *bellRing(a, b) {
    const M = this.M, H = this.H, B = this.B, G = this.at[M.gate], late = M.foes.filter(i => !done(a, i)), v = [0, 1.7, 1.2];
    this.ending = true;
    this.lesson('');
    this.hush();
    this.h.ab.lastChild.textContent = 'Strike';
    this.h.box.classList.add('qend');
    yield [.22, this.path(H, null, { x: G.x, z: G.z + .5 }, .3)];
    H.r = PI;
    this.aim(G.x, G.y + 1.8, G.z + .6, 28);
    yield [.12, u => { H.sq = 1 - .2 * u; }];
    yield [.16, u => { H.y = G.y + Math.sin(u * PI * .5) * 1.1; H.sq = 1.1; }];
    sfx('gate_bell');
    this.shake.add(.3);
    B.swing = 1;
    yield [.16, u => { H.y = G.y + Math.sin(PI * .5 + u * PI * .5) * 1.1; }];
    H.y = G.y;
    H.sq = 1;
    yield [.45];
    if (late.length || a.hs === 1) { // here they come
      this.aim(G.x, G.y + .6, G.z + 6, 40);
      callout('They heard that', `+${full(left(M, a))} for him`, 'bad');
      sfx('horn', { vol: .5 });
      const run = late.map((i, k) => ({ i, x: this.at[i].x, z: this.at[i].z, k }));
      this.late = run;
      for (const o of run) this.gone2 = (this.gone2 || new Set()).add(o.i);
      yield [1.25, u => { for (const o of run) { const w = clamp(u * 1.25 - (o.k % 5) * .05, 0, 1); o.px = lerp(o.x, G.x + (o.k % 3 - 1) * .8, w); o.pz = lerp(o.z, G.z - 1.8, w); o.hop = this.time * 5 + o.k; } }];
      this.late = null;
      this.numB = bossNow(M, a);
      B.puff = 1.4;
      this.words.pop('+' + num(left(M, a)), B.x, G.y + 5.4, B.z, THEIRS, 1.2, { life: 1.3, jit: 0 });
      sfx('merge');
      this.shake.add(.4);
      this.aim(G.x, G.y + 1.8, G.z + .6, 28);
      yield [.5];
    }
    theme('duel');
    if (!window.__bot) { bossCard({ img: 'por_boss_' + (this.no + 1), name: HIM[this.no], line: 'You rang?', ms: 2100 }); }
    sfx('boss_roar');
    // Out through his gate, down onto the square of road in front of it.
    const bz = B.z;
    yield [window.__bot ? .5 : 1.7, u => { const e = ease(clamp(u * 2.4, 0, 1)); B.z = lerp(bz, G.z - .5, e); B.y = Math.abs(Math.sin(e * PI * 2)) * .4; H.z = lerp(G.z + .5, G.z + 2.1, e); H.y = this.land.y(H.z); }];
    this.aim(G.x, G.y + 1.5, G.z + 1.1, 22);
    // Three exchanges, and each of them is yours to start.
    const all = this.numB;
    for (let i = 0; i < 3; i++) {
      this.struck = !!window.__bot;
      this.daring = this.time;
      if (!window.__bot) { this.h.hint(['Tap to strike', 'Again', 'Finish him'][i]); this.h.he.className = 'hint live strike'; }
      const h0 = H.z, b0 = B.z;
      for (let t = 0; !this.struck && t < 5; t += .04) yield [.04, () => { const q = Math.min(1, t / .8); H.z = h0 + .3 * q; B.z = b0 - .22 * q; H.lean = -.16 * q; H.sq = 1 - .08 * q - .03 * Math.sin(t * 14); B.sq = 1 - .05 * q + .02 * Math.sin(t * 10); }];
      this.daring = 0;
      this.h.hint('');
      const h1 = H.z, b1 = B.z;
      yield [.12, u => { H.z = lerp(h1, G.z + 1.15, u * u); B.z = lerp(b1, G.z - .25, u * u); H.lean = .4 * u; H.sq = 1.1; H.y = this.land.y(H.z) + Math.sin(u * PI) * .5; }];
      sfx('clash', { rate: 1 + i * .16, vary: 0 });
      this.stop(.08 + i * .03);
      this.shake.add(.45 + i * .15);
      this.punch(.4 + i * .1);
      this.bits.burst(G.x, G.y + 1.4, G.z + .6, i % 2 ? THEIRS : C.gold, 26, { v: 8, up: 6, glow: .5 });
      this.numB = i < 2 ? Math.round(all * (2 - i) / 3) : 0;
      B.puff = -.6;
      if (i < 2) yield [.22, u => { H.z = lerp(G.z + 1.15, G.z + 2.1, ease(u)); B.z = lerp(G.z - .25, G.z - .5, ease(u)); H.lean = .4 * (1 - u); H.y = this.land.y(H.z); }];
    }
    sfx('jar_burst');
    sfx('boom_small');
    look.flash = .4;
    this.stop(.2);
    this.slow = .5;
    this.shake.add(1.2);
    this.rings.add(G.x, G.z, 7, 0xffffff, .8, G.y + .12);
    this.bits.burst(B.x, G.y + 2, B.z, THEIRS, 90, { v: 11, up: 10 });
    this.num = b.n + bossNow(M, a);
    H.puff = 2;
    H.lean = 0;
    this.words.pop('+' + num(bossNow(M, a)), G.x, G.y + 3, G.z + 1, COL.good, 1.3 * fit(num(bossNow(M, a))), { life: 1.3, jit: 0 });
    const bx = B.x, b2 = B.z;
    yield [.8, u => { B.x = lerp(bx, bx + 9, u); B.z = lerp(b2, b2 - 8, u); B.y = Math.sin(Math.min(1, u * 1.1) * PI) * 7 - u * 3; B.roll = -u * PI * 5; }];
    B.gone = true;
    sfx('splash');
    const r = this.g.result();
    big('The hill is yours', r.crit[2][1] ? `Rang with ${full(b.n)} · star` : `Rang with ${full(b.n)}`);
    if (r.crit[2][1]) sfx('star');
    for (let i = 0; i < 5; i++) this.bits.burst(G.x - 3 + i * 1.5, G.y + 5, G.z + 1, [C.gold, C.teal, C.red, C.lilac, C.gold][i], 18, { v: 4, up: 5, life: 1.5 });
    this.won = true;
    this.finish(r, 2.4);
    yield [1.6, u => { H.y = this.land.y(H.z) + Math.abs(Math.sin(u * PI * 5)) * .6; H.r = PI + ease(Math.min(1, u * 2)) * PI; }];
  }

  // ---------- taps ----------
  screen(x, y, z) { v3.set(x, y, z).project(this.camera); return [(v3.x + 1) / 2 * root.clientWidth, (1 - v3.y) / 2 * root.clientHeight]; }
  // The nearest thing a finger could have meant. What you can do now wins over what you cannot.
  spotAt(tx, ty) {
    const w = tx * root.clientWidth, h = ty * root.clientHeight, M = this.M, s = this.g.st;
    let best = -1, d0 = 74;
    const test = (i, x, y, z, extra) => { const [a, b] = this.screen(x, y, z), d = Math.hypot((a - w), (b - h) * .92) + extra; if (d < d0) { d0 = d; best = i; } };
    for (let i = 0; i < M.spots.length; i++) {
      if (i === s.at) continue;
      const p = this.at[i], q = this.see[i], open = q.kind === 'go' || q.kind === 'risk';
      if (clear(M, s, i) && !(s.hs === 1 && i === s.h)) { test(i, p.x, p.y, p.z, s.hs === 1 ? 24 : 34); continue; }
      test(i, p.x, p.y + .7, p.z, open ? 0 : 16);
      if (M.spots[i].k === 'door') test(i, p.x + this.side(i), p.y + 1.2, p.z - 1.4, open ? 0 : 16);
      if (i === M.gate) test(i, this.B.x, p.y + 2.4, this.B.z, 0);
    }
    return best;
  }
  // What each spot is to you right now: worked out once per state, used for rings, colours and taps.
  ready() {
    const M = this.M, G = this.g, s = G.st;
    this.seeFor = s;
    this.see = M.spots.map((q, i) => {
      if (i === s.at) return { kind: 'here' };
      const him = s.hs === 1 && i === s.h;
      if (!him && clear(M, s, i)) return { kind: 'road' };
      const p = G.look(i);
      return { kind: p.why ? (p.why === 'far' ? 'far' : 'no') : p.caught ? 'risk' : 'go', p };
    });
    this.nextH = s.hs === 1 ? his1(M, s) : -1;
  }
  tap(i) {
    const G = this.g, M = this.M, s = G.st, p = this.at[i], asked = this.dare1?.i === i && this.dare1.s === s ? this.dare1.t : this.time, sure = this.time - asked > .4; // a double tap is one tap
    // The bell is asked for twice: it ends the map.
    if (i === M.gate && this.see[i].kind === 'go' && !sure && !window.__bot) {
      this.dare1 = { i, s, t: asked };
      const more = left(M, s), star = s.n >= M.goal;
      this.lesson(`You <b>${full(s.n)}</b>, him <b>${full(bossNow(M, s))}</b>${more ? `, with the ${full(more)} you left alive` : ''}. ${star ? 'That is a star.' : `The star is at ${full(M.goal)}.`} Tap again to ring.`);
      sfx('knock');
      say('ann_38', .6);
      return { r: 'ask' };
    }
    const res = G.tap(i, sure);
    this.dare1 = null;
    if (res.r === 'no' || res.r === 'here') { this.H.puff = .3; return res; }
    const pop = (t, c = PINK) => this.words.pop(t, p.x, p.y + 2.5, p.z + .3, c, .72, { life: 1.35, jit: 0, up: .7 });
    if (res.r !== 'ok') {
      this.H.nope = .5;
      sfx('nope');
      if (res.r === 'danger') {
        this.dare1 = { i, s, t: asked };
        pop('He gets you');
        this.lesson(`He would catch you: <b>-${num(Math.ceil(res.path.at(-1).n / 4))}</b>, back to the boat${G.clean ? ', and the no-falls star is gone' : ''}. Tap again to go anyway.`);
      } else if (res.r === 'big' || res.r === 'him') pop(`${num(res.by)} short`);
      else if (res.r === 'locked') pop('Needs a key', COL.coin);
      else if (res.r === 'short') { pop(`${num(res.by)} short`); const m = left(M, s); if (m) this.lesson(`He has ${full(M.boss)}, and everyone you leave alive joins him: ${full(m)} more.`); }
      else pop(res.r === 'blocked' ? 'He is in the way' : 'No way there yet', COL.white);
      return res;
    }
    if (!S.seen.quest) S.seen.quest = 1;
    if (this.taught && this.time - this.taughtAt < 1.2) delete S.seen['q_' + this.taught]; // nobody can have read that: say it again some time
    this.taught = '';
    this.lesson('');
    this.hush();
    this.pan.go = true;
    const last = res.path.at(-1), d = last.got, q = M.spots[i];
    this.target = i;
    this.sum = d > 0 && (q.k === 'foe' || q.k === 'food' || last.nab) ? { a: s.n, d } : null;
    if (last.nab) sfx('rush');
    this.script = this.walk(res);
    return res;
  }
  undo() {
    if (this.script || this.ended) return;
    if (!this.g.undo()) { this.tell('Nothing to undo.', 2000); return; }
    sfx('rewind', { vol: .6 });
    this.hush();
    this.lesson('');
    this.dare1 = null;
    this.stuckShown = false;
    this.settle();
    this.mark();
  }
  // Put everyone where the state says they are, at once.
  settle() {
    const s = this.now = this.g.st, a = this.at[s.at], him = this.at[s.hs === 1 ? s.h : this.M.him.from], E = this.E;
    Object.assign(this.H, { x: a.x, y: a.y, z: a.z, sq: 1, lean: 0, roll: 0, puff: .4 });
    const back1 = s.hs === 1 && s.n <= s.m;
    Object.assign(E, { x: him.x, y: him.y + (s.hs ? 0 : .16), z: him.z, sq: 1, lean: 0, roll: 0, gone: s.hs === 2, sign: s.hs === 0 || back1, up: 0 });
    if (E.sign) this.sign = null;
    this.num = s.n;
    this.numE = s.hs === 1 ? s.m : this.M.him.n;
    this.gone = this.opened = this.keep = -1;
    for (const o of this.poles) { o.open = done(s, o.i); o.up = o.open ? 0 : 1; }
    const tune = back1 ? 'hunted' : s.hs === 1 ? 'chase' : 'quest';
    if (tune !== this.tune) { this.tune = tune; if (tune === 'quest') music('quest'); else theme(tune); }
    this.ready();
  }
  hint() {
    if (this.script || this.ended) return;
    const G = this.g;
    if (G.stuck()) { this.tell('No way through from here. Undo a step or two: it is free.'); return; }
    if (G.clean && !(this.time - this.warned > .6)) { this.warned ??= this.time; this.tell('A hint costs the star for no hints. Tap again if you want it.'); return; }
    this.tip = { i: G.hint(), t: 4 };
    this.pan.go = true;
    this.clean();
    sfx('gate_good');
  }
  clean() {
    const ok = this.g.clean;
    if (ok === this.cleanWas) return;
    this.cleanWas = ok;
    this.cl.classList.toggle('lost', !ok);
  }
  after() {
    if (this.ended || this.won) return;
    const G = this.g, s = this.now = G.st;
    this.gone = this.opened = this.keep = -1;
    this.sum = null;
    this.target = -1;
    this.tune = hunting(s) ? 'hunted' : running(s) ? 'chase' : 'quest';
    this.ready();
    this.clean();
    if (G.over) { this.finish(G.result(), 1.2); return; }
    if (this.h.ht && this.time - this.taughtAt > 2.5) this.lesson('');
    this.mark(true);
    if (!this.h.ht) this.teach();
  }
  // The truth about where this is going, once per wrong turn.
  mark(aloud) {
    const G = this.g, M = this.M, p = G.plan(), lost = p.n < M.goal;
    this.sg.classList.toggle('lost', lost);
    if (aloud && !p.n && !this.stuckShown) {
      this.stuckShown = true;
      sfx('gate_bad', { vol: .5 });
      this.tell(this.fallen ? `That cost a quarter${this.g.falls === 1 && !this.g.hints ? ' and the no-falls star' : ''}, and now he is too big for you. Undo is free and gives the quarter back.` : hunting(G.st) ? 'He has eaten too much: nothing left here makes you bigger than him. Undo is free.' : 'No way past him from here. Undo is free.', 5600);
    } else if (aloud && p.n && lost && !this.starLost) this.tell(`That costs a star: ${full(p.n)} is the most you can ring with now. Undo is free.`, 5200);
    else if (aloud && this.fallen) this.tell(`That cost a quarter${this.g.falls === 1 && !this.g.hints ? ' and the no-falls star' : ''}. He stands still for three steps, writing it down. Undo is free and gives the quarter back.`, 6000);
    this.fallen = false;
    if (p.n) this.stuckShown = false;
    root.querySelector('.qs [aria-label=Undo]')?.classList.toggle('now', !p.n);
    this.starLost = lost;
  }
  teach() {
    const s = this.now, M = this.M;
    if (root.querySelector('.toast')) return;
    if (running(s)) this.once('chase', `He has <b>${num(s.m)}</b> and you have <b>${num(s.n)}</b>. Tap him.`);
    else if (s.keys && !this.keyed) { this.keyed = true; this.once('key', 'One key, two doors. Both prizes are in the window.'); }
    else if (this.see[M.gate].kind !== 'far') this.once('bell', 'His bell. Ring it, and everyone you left alive walks up and joins him.');
    else if (s.t === 0) return;
    else { const i = M.foes.find(i => M.spots[i].across && this.see[i].kind === 'no'); if (i !== undefined) this.once('block', `He stands across the only road. He has <b>${num(M.spots[i].n)}</b>.`); }
  }

  // ---------- every frame ----------
  update(dt) {
    const k = this.tick(dt), G = this.g;
    this.dt = dt;
    input.mode = 'tap';
    if (!this.paused && !this.ended) this.touch(dt);
    if (k > 0 && !this.ended) {
      if (this.want && !this.script) { const q = this.want; this.want = null; if (this.time - q.t < .8) this.tap(q.i); }
      if (window.__bot && !this.script) this.botTurn(k);
    }
    this.play(k);
    this.draw(this.paused ? 0 : dt, k);
    this.fx(dt);
  }
  touch(dt) {
    const P = this.pan, held = input.act && !this.script?.film;
    this.held = held;
    if (input.taps.length) {
      const t = input.taps[0];
      this.skip = true;
      if (this.daring && this.time - this.daring > .15) this.struck = true;
      else if (!this.daring && !this.ending) { const i = this.spotAt(t.x, t.y); if (i >= 0) this.want = { i, t: this.time }; }
    }
    if (input.actHit && this.daring) this.struck = true;
    if (input.down && !this.ending) {
      const w = (this.cam?.d || NEAR) * 2 * Math.tan(FOV * PI / 360) / root.clientHeight; // world units in one pixel
      if (Math.abs(input.dragX) + Math.abs(input.dragY) > 0) { P.x -= input.dragX * w; P.z -= input.dragY * w / Math.sin(TILT); P.go = false; }
      P.touch = this.time;
    }
    if (P.go || this.script) { P.x = damp(P.x, 0, 6, dt); P.z = damp(P.z, 0, 6, dt); }
  }
  botTurn(k) {
    if ((this.bt = (this.bt || 0) + k) < .3) return;
    this.bt = 0;
    const G = this.g;
    this.bot ||= new QuestBot(Math.floor(+window.__bot), this.o.seed || 1);
    let a = this.helped ? { do: 'quit' } : this.bot.act(G);
    if (a.do === 'quit') { this.helped = true; const p = G.plan(); a = p.n ? { do: 'tap', i: p.route[0] } : { do: 'undo' }; } // in the real game it carries on, with help
    if (a.do === 'undo') { this.undo(); this.bot.regret(); return; }
    if (a.sure) this.dare1 = { i: a.i, s: G.st, t: -9 };
    const at = this.bot.where(G.st);
    this.bot.note(at, a.i, this.tap(a.i));
  }
  camera1(dt) {
    const H = this.H, E = this.E, cam = this.camera, P = this.pan, him = this.met && !E.gone && this.now.hs === 1;
    let x = H.x * .8, y = H.y + .7, z = H.z - 2.7, d = NEAR;
    if (him && !this.held && !this.shotAt) { // both of you inside the frame, clear of the counters, the words and the button
      const lo = Math.min(H.z, E.z), hi = Math.max(H.z, E.z), a = Math.min(H.x, E.x), b = Math.max(H.x, E.x);
      const need = Math.max(NEAR, (hi - lo) / .3, (b - a + 3) / this.wide);
      if (need < NEAR * 1.42) {
        d = Math.min(need, NEAR * 1.32);
        const side = this.wide * d / 2 - 1.5;
        x = b - side > a + side ? (a + b) / 2 : clamp(x, b - side, a + side);
        z = hi - .145 * d > lo + .155 * d ? (lo + hi) / 2 : clamp(z, hi - .145 * d, lo + .155 * d);
      }
    }
    if (this.shotAt) ({ x, y, z, d } = this.shotAt);
    else { x += P.x; z += P.z; }
    const top = pz(this.land.top) - 1;
    z = clamp(z, top, 1);
    if (this.held && !this.ending) { x = 0; z = (top + 2.5) / 2 + .8; y = 1; d = 78; }
    const c = this.cam ||= { x, y, z, d }, q = this.shotAt?.q || (this.held || this.shotAt ? 5 : 3.6);
    c.x = damp(c.x, x, q, dt); c.y = damp(c.y, y, q, dt); c.z = damp(c.z, z, q, dt); c.d = damp(c.d, d, q, dt);
    this.scene.fog.near = 62 + Math.max(0, c.d - 50) * 1.7; // the whole map is not in the mist
    this.scene.fog.far = 130 + Math.max(0, c.d - 50) * 2.4;
    cam.position.set(c.x, c.y + c.d * Math.sin(TILT), c.z + c.d * Math.cos(TILT));
    cam.lookAt(c.x, c.y, c.z);
    this.rig.follow(c.x, 0, c.z - 1);
  }
  draw(dt, k) {
    const L = this.words, t = this.time, M = this.M, s = this.now;
    this.labels.begin();
    L.begin(dt);
    for (const c of this.crowds) c.begin();
    const near = (a, b) => Math.abs(a - b) < .6 ? b : damp(a, b, 11, dt);
    this.shownN = near(this.shownN, this.num);
    this.shownE = near(this.shownE, this.numE);
    this.shownB = near(this.shownB, this.numB);
    for (const o of [this.H, this.E, this.B]) o.puff = damp(o.puff, 0, 4, dt);
    this.camera1(dt);
    this.mood(dt);
    this.people(L, t, dt);
    this.spots(L, t);
    if (this.tip) { this.tip.t -= dt; if (this.tip.t <= 0 || this.script) this.tip = null; }
    this.points.begin();
    if (!this.ending && !this.shotAt && !this.held) {
      const g1 = this.at[M.gate], E = this.E;
      this.points.put('boss', 'boss', this.B.x, g1.y + 2.2, this.B.z, num(this.shownB), bossNow(M, s) >= s.n ? 'bad' : 'good');
      if (this.met && !E.gone) this.points.put('him', 'him', E.x, E.y + 1, E.z, num(this.shownE), running(s) ? 'good' : 'bad');
      const i = M.foes.find(i => M.spots[i].across && !done(s, i));
      if (i !== undefined) this.points.put('block', 'block', this.at[i].x, this.at[i].y + 1, this.at[i].z, num(value(M, s, i)), value(M, s, i) >= this.shownN ? 'bad' : 'good');
    }
    this.points.end();
    L.end(this.points.row, this.cam.d / NEAR);
    for (const c of this.crowds) c.end();
    this.drawHead();
  }
  // Colder and tighter while he is close, golden for a while once it has turned.
  mood(dt) {
    const s = this.now, E = this.E, H = this.H, near = hunting(s) && this.met ? clamp(1.25 - Math.hypot(E.x - H.x, E.z - H.z) / 13, .15, 1) : 0;
    this.scare = damp(this.scare, near, 2.4, dt);
    this.joy = running(s) || this.chasing ? damp(this.joy, .55, 1.5, dt) : damp(this.joy, 0, .8, dt);
    look.vig = .28 + .5 * this.scare;
    look.sat = 1.08 - .2 * this.scare + .02 * this.joy;
    look.tint.setRGB(1 + .07 * this.joy - .05 * this.scare, 1 + .02 * this.joy - .08 * this.scare, 1 - .06 * this.joy + .03 * this.scare);
    if (hunting(s) && !this.script && this.met) { const b = .85 - .4 * this.scare; if ((this.pulse = (this.pulse || 0) + dt) > b) { this.pulse = 0; sfx('heartbeat', { vol: .15 + .4 * this.scare }); } }
  }
  has(i) { // still standing there, in the picture
    if (i === this.gone || this.gone2?.has(i)) return false;
    return !clear(this.M, this.now, i) || i === this.keep;
  }
  spots(L, t) {
    const M = this.M, s = this.now, idle = !this.script && !this.ended, n = this.shownN, H = this.H;
    M.spots.forEach((q, i) => {
      const p = this.at[i], here = this.has(i), F = this.face[i], see = this.see[i], mine = !here && q.k !== 'empty' && i !== this.gone, go = idle && see.kind === 'go', risk = idle && see.kind === 'risk';
      const far = Math.hypot(p.x - H.x, p.z - H.z), fade = this.held ? 1 : clamp(1.35 - far / 24, .5, 1);
      this.pad.put(p.x, p.y, p.z, 0, q.k === 'gate' ? 1.25 : .98, mine ? 0xf2bd4e : 0xe2cfa4);
      if (mine && q.k !== 'hat' && i !== s.at && q.k !== 'door') this.flags.put(p.x + .62, p.y + .05, p.z - .35, Math.sin(t * 2 + i) * .15, 1.05, 0xffffff);
      if (go || risk) { const z = 1.12 + Math.sin(t * 5 + i) * .05; this.hoop.put(p.x, p.y + .13, p.z, 0, z, risk ? THEIRS : GOLD); if (risk) this.hoop.put(p.x, p.y + .13, p.z, 0, z * .74, THEIRS); }
      if (this.tip?.i === i) { this.hoop.put(p.x, p.y + .15, p.z, 0, 1.45 + Math.sin(t * 9) * .1, OK); L.text('This one', p.x, p.y + 3.3 + Math.sin(t * 6) * .1, p.z, .62, OK, 1, 5); }
      const text = (str, y, size, c) => i === this.target || this.ending || L.text(str, p.x, p.y + y, p.z + .25, size * fit(str) * (go || risk ? 1 : .86), c, fade, go || risk ? 2 : 1);
      if (q.k === 'foe' && here) {
        const v = value(M, s, i), can = n > v, z = this.tall(i), shy = can && idle ? Math.sin(t * 34 + i * 9) * .02 : 0, up = can ? 0 : Math.abs(Math.sin(t * 2.2 + i)) * .06;
        this.foes[F.look].put(p.x + shy, p.y + .08 + up, p.z, F.yaw, z * (F.look === 'brute' ? .92 : 1), q.across ? 0x7c2750 : 0x8a3463, 0, 1 + up);
        text(num(v), 1.18 * z + .42, .98, can ? OK : PINK);
        if (risk) L.text('!', p.x + .3 * String(v).length + .45, p.y + 1.18 * z + .5, p.z + .25, 1, THEIRS, 1, 1.5);
      } else if (q.k === 'food' && here) {
        this.things[F.food].put(p.x, p.y + .1 + Math.sin(t * 2.4 + i) * .05, p.z, .4, 1.25, 0xffffff);
        text('+' + num(q.n), 1.45, .92, CYAN);
      } else if (q.k === 'sword' && here) {
        this.things.sword.put(p.x, p.y + .08, p.z, .35 + Math.sin(t * .9) * .2, 1.25, 0xffffff);
        text('×' + q.n, 2.75, 1.08, CYAN);
      } else if (q.k === 'key' && here) {
        this.things.key.put(p.x, p.y + .12 + Math.sin(t * 2.2) * .08, p.z, t * 1.4, 1.2, 0xffffff);
        text('Key', 1.95, .66, COL.coin);
      } else if (q.k === 'door' && here) {
        if (this.opened !== i) this.bars.put(p.x + this.side(i), p.y, p.z - 1.45, 0, 1.05, 0xffffff);
        const pr = q.prize, food = pr.k === 'food';
        this.things[food ? FOOD[i % FOOD.length] : 'sword'].put(p.x + this.side(i), p.y + .42, p.z - 1.35, food ? .4 : t * .9, food ? 1.15 : .72, 0xffffff);
        if (!this.ending) L.text((food ? '+' : '×') + num(pr.n), p.x + this.side(i), p.y + 2.5, p.z - .6, 1.02 * fit(num(pr.n)) * (go || risk ? 1.08 : .9), CYAN, fade, 2);
      }
      if (risk && q.k !== 'foe') L.text('!', p.x + 1, p.y + 1.6, p.z + .25, 1, THEIRS);
    });
    for (const o of this.poles) { o.up = damp(o.up, o.open ? 0 : 1, 7, this.dt); if (o.up > .02) { const y = this.land.y(o.z); this.bar.put(o.x, y - (1 - o.up) * 1.1, o.z, o.r, .92, 0xffffff); } }
    // Where he goes next.
    if (idle && s.hs === 1 && this.nextH !== s.h && this.nextH >= 0) {
      const a = this.at[s.h], b = this.at[this.nextH], r = Math.atan2(b.x - a.x, b.z - a.z);
      for (let j = 0; j < 4; j++) { const u = .3 + j * .18, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u), w = .5 + .5 * Math.sin(t * 6 - j * 1.1); this.prints.put(x, this.land.y(z) + .1, z, r, 1.05 + w * .25, running(s) ? OK : THEIRS); }
    }
  }
  people(L, t, dt) {
    const H = this.H, E = this.E, B = this.B, s = this.now, idle = !this.script, G = this.at[this.M.gate];
    H.nope = Math.max(0, (H.nope || 0) - dt);
    const hs = this.size(this.shownN) * 1.08 * (1 + H.puff * .2), bob = idle ? Math.abs(Math.sin(t * 2.4)) * .05 : 0;
    this.hero.put(H.x, H.y + .08 + bob, H.z, H.r + (H.nope ? Math.sin(H.nope * 38) * .45 : 0) + (idle ? this.turnTo(dt) : 0), hs, 0xffc23d, 0, H.sq, H.lean, H.roll);
    const top = H.y + 1.25 * hs + .58, sum = this.sum;
    if (!this.ending || this.numB || this.won) {
      if (this.ending) L.text(num(this.shownN), H.x, H.y + .1, H.z + 1.9, (1.1 + H.puff * .2) * fit(num(this.shownN)), COL.me, 1, 9);
      else if (sum && !this.chasing) L.text(`${num(sum.a)} + ${num(sum.d)}`, H.x, top, H.z + .3, .98 * fit(num(sum.a)), COL.me, 1, 9);
      else L.text(num(this.shownN), H.x, top, H.z + .3, (1.16 + H.puff * .22) * fit(num(this.shownN)), COL.me, 1, 9);
    }
    if (s.keys && !this.ending) this.things.key.put(H.x - .75 * hs * .6, H.y + .75 * hs, H.z - .1, t * 2, .5, 0xffffff);
    if (!E.gone) {
      const z = this.size(this.shownE) * (1 + E.puff * .22), run = running(s) && this.met, y = E.y + (run && idle ? Math.abs(Math.sin(t * 13)) * .09 : 0);
      const c = this.turning && !this.known ? PINK : run || this.shownE < this.shownN ? OK : PINK, seated = s.hs === 0;
      (E.sign ? this.hunter : this.bare).put(E.x + (run && idle ? Math.sin(t * 44) * .025 : 0), y, E.z, E.r, z * (seated ? .92 : 1), 0xffffff, 0, E.sq, E.lean, E.roll);
      if (!run && this.met) { this.hoop.put(E.x, E.y + .13, E.z, 0, 1.05 + Math.sin(t * 4) * .06, THEIRS); this.hoop.put(E.x, E.y + .13, E.z, 0, .8 + Math.sin(t * 4) * .06, THEIRS); }
      if (run && idle) this.hoop.put(E.x, E.y + .13, E.z, 0, 1.2 + Math.sin(t * 8) * .1, GOLD);
      L.text(num(this.shownE), E.x, y + (seated ? 3.6 : 1.62 * z + .55), E.z + .1, 1.06 * (1 + E.puff * .15) * fit(num(this.shownE)), c, 1, seated && !E.up ? 2 : 8);
    }
    if (this.sign) { // the board he dropped lies where it fell
      const q = this.sign, floor = this.land.y(q.z) + .1;
      q.vy -= 26 * dt;
      q.y += q.vy * dt;
      if (q.y < floor) { q.y = floor; if (q.vy < -4) sfx('hit_wood', { vol: .5 }); q.vy *= -.28; }
      q.rx = Math.min(PI / 2, q.rx + dt * 4.5);
      this.board.put(q.x, q.y, q.z, q.r, 1.7, 0xffffff, 0, 1, q.rx);
    }
    if (!B.gone) {
      const z = 3.1 * (1 + B.puff * .1), y = G.y + B.y + (idle ? Math.abs(Math.sin(t * 1.6)) * .06 : 0), more = left(this.M, s);
      this.boss.put(B.x, y, B.z, B.r + (B.roll ? 0 : Math.sin(t * .8) * .12), z, 0xffffff, 0, B.sq, B.lean, B.roll);
      if (!B.roll && this.shownB > 0) {
        const close = this.at[s.at].z < G.z + 8 || this.held;
        L.text(num(this.shownB), B.x, y + 1.32 * z + .7, B.z, 1.5 * fit(num(this.shownB)), !this.ending && bossNow(this.M, s) >= s.n ? PINK : OK, 1, this.ending ? 8 : 6.8);
        if (more && close && !this.ending && !this.shotAt) L.text(`+${num(more)} coming`, B.x, y + 1.32 * z - .35, B.z + .3, .66, THEIRS, 1, 6);
      }
    }
    B.swing = damp(B.swing, 0, .7, dt);
    this.bell.put(G.x, G.y + 2.86, G.z - .5, 0, 1, 0xffffff, 0, 1, 0, Math.sin(t * 9) * .5 * B.swing);
    if (this.late) for (const o of this.late) if (o.px !== undefined) { const f = this.face[o.i]; this.foes[f.look].hop(o.px, o.pz, PI, this.tall(o.i), 0x8a3463, o.hop, true, 0, this.land.y(o.pz)); }
    let j = 0;
    for (const f of this.fly) {
      f.t += dt;
      f.vy -= 24 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.roll -= 12 * dt;
      if (f.y < -1.3) { sfx('splash', { vol: .35, gap: .2 }); this.rings.add(f.x, f.z, 1.3, 0xffffff, .7, -1.2); continue; }
      (this.foes[f.k] || this[f.k]).put(f.x, f.y, f.z, f.r, f.s, f.k === 'bare' ? 0xffffff : 0x8a3463, 0, 1, 0, f.roll);
      if (f.t < 2.4) this.fly[j++] = f;
    }
    this.fly.length = j;
  }
  // Standing still, the hero turns to face the camera, or him.
  turnTo(dt) {
    const H = this.H, E = this.E, want = hunting(this.now) && this.met ? Math.atan2(E.x - H.x, E.z - H.z) * .5 : .25;
    H.r += angDiff(H.r, want) * (1 - Math.exp(-5 * dt));
    return 0;
  }
  drawHead() {
    const h = this.h, G = this.g;
    h.set('n', full(Math.round(this.shownN)));
    h.set('l', String(Math.max(0, G.lives)));
  }
  dispose() {
    this.points.clear();
    look.tint.setRGB(1, 1, 1);
    super.dispose();
  }
}
