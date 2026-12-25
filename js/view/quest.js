// The Quest on screen: a tall tilted island, a hero who walks where you tap, and somebody who follows. All rules live in sim/quest*.js.
// This file: setting up, counters, taps, camera. quest_film.js: what happens, step by step. quest_bell.js: the end. quest_draw.js: every frame.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, toast, damp, look, pick, theme, drive, REGIONS } from './base.js';
import { QuestGame, QuestBot, Miss, fall, chased, clear, done, him, hunting, running, left, bossNow, value, paid, pays, napping, price, wanted, shut, toShut, toPaste, near, between, REWARD, LAYOUTS, LUNCH, GEAR, MATE, SHORT, useful } from '../sim/quest.js';
import { doll, husk, bossGeo } from './models.js';
import { shoot } from './thumb.js';
import { Land, pz } from './quest_land.js';
import { PRIZE, GEARS, build, hunterGeo, signGeo, boothGeo, swordGeo, keyGeo, chestGeo, stallGeo, capGeo, campGeo, barGeo, shopGeo, barsGeo, gateGeo, bellGeo, padGeo, ringGeo, printGeo, flagGeo, mateGeo, gearGeo, heapGeo, warnGeo, posterGeo, boatGeo } from './quest_models.js';
import { Pointers } from './quest_points.js';
import { COL } from '../core/fx.js';
import { clamp, lerp, full } from '../core/rng.js';
import { root, g } from '../ui/ui.js';
import { music } from '../core/audio.js';
import { Words } from './quest_words.js';
import { FILM } from './quest_film.js';
import { BELL } from './quest_bell.js';
import { DRAW } from './quest_draw.js';
import { OK, PINK, CYAN, GREY, TILT, FOV, NEAR, HIM, num, say } from './quest_base.js';

const CLEARLY = 1.2, MOST = 4; // so much bigger is a difference; so many numbers at a time
const PI = Math.PI, FOOD = Object.keys(PRIZE), LOOKS = ['grunt', 'runner'];
const v3 = new T.Vector3();

export class QuestView extends View {
  constructor(o) {
    super(o, { fov: FOV, near: 62, far: 130, bits: 360, labels: 460 });
    this.g = new QuestGame(o);
    this.help = 'Tap somebody smaller than you and take their number. Every step you take, he takes one. Drag to look around, or press the map button for all of it. Three undos a map are free.';
    this.light({ size: 15 });
    this.addSea({ y: -1.28, far: 125, size: 300 });
    this.look = { focus: .5, band: .4, soft: .3, blur: .75 };
    this.points = new Pointers(this.camera, (x, z) => { if (!this.script && !this.ending && !this.choosing) this.goTo(x, z); });
    this.words = new Words(this.labels, this.camera);
    this.load();
  }
  // One map: the ground, everybody on it, the counters. Once for a place, again and again on the endless road.
  load() {
    this.world?.removeFromParent();
    this.world?.traverse(m => m.geometry?.dispose());
    this.world = new T.Group();
    this.scene.add(this.world);
    const M = this.M = this.g.M, end = this.o.endless, region = end ? LAYOUTS.indexOf(M.layout) : this.o.region ?? 0; // on the endless road every map has the ground and the boss of its own sea
    this.land = new Land(M, end ? REGIONS[region] : this.R, region, L => this.fixed(L));
    this.world.add(this.land.meshes(toy()));
    this.at = M.spots.map((q, i) => ({ x: this.land.pts[i].x, z: this.land.pts[i].z, y: this.land.y(this.land.pts[i].z) }));
    this.cast();
    const s = this.now = this.g.st, a = this.at[s.at], G = this.at[M.gate];
    this.H = { x: a.x, y: a.y, z: a.z, r: PI, sq: 1, lean: 0, roll: 0, puff: 0 };
    this.men = M.him.map((q, w) => { const b = this.at[q.from]; return { w, home: b, x: b.x, y: b.y + .16, z: b.z, r: w ? -.3 : .3, sq: 1, lean: 0, roll: 0, puff: 0, sign: true, gone: false, up: 0, num: q.n, shown: q.n }; });
    this.B = { x: G.x, z: G.z - 2.7, r: 0, sq: 1, lean: 0, roll: 0, puff: 0, y: 0, swing: 0 };
    this.num = this.shownN = s.n;
    this.numB = this.shownB = M.boss;
    this.fly = [];
    this.boards = [];
    this.pan = { x: 0, z: 0 };
    this.scare = 0; //  0 calm .. 1 he is right behind you
    this.joy = 0; //    the other way round
    this.gone = this.opened = this.keep = this.target = -1;
    this.gone2 = this.late = this.cam = this.shotAt = this.tip = this.dare1 = this.press = null;
    this.ending = this.won = this.met = this.turned = this.fallen = this.ended = false;
    this.fateWas = this.starWas = 2; // what has been said already: see mark()
    this.dares = this.taps = 0;
    this.cleanWas = undefined;
    this.planFor = { st: this.g.st }; // so that the most there is to get is known from the start
    this.showing = false;
    this.wantHint = this.gone2 = this.come = this.undoAt = null;
    this.todo = [];
    this.again = new Set();
    this.mapOn = this.walking = this.held = false;
    this.head();
    this.ready();
    this.script = this.intro();
  }
  get no() { return this.o.endless ? LAYOUTS.indexOf(this.g.M.layout) : (this.o.boss ?? this.o.region ?? 0) % 5; }
  // The one that matters most just now: whoever hunts you, or else whoever is still about.
  get E() { const s = this.now, on = this.men.filter(e => !e.gone); return on.find(e => { const q = him(s, e.w); return q.on && !q.runs; }) || on[0] || this.men[0]; }

  // ---------- everybody and everything ----------
  // Buildings that stay where they are: baked into the ground.
  fixed(land) {
    const M = this.M, L = [], put = (geo, i, dz = 0, s = 1, dx = 0) => L.push({ geo, i, x: land.pts[i].x + dx, z: land.pts[i].z + dz, s });
    put(gateGeo(), M.gate, -.5);
    if (M.hat >= 0) put(stallGeo(), M.hat, -1.25, .95);
    for (const q of M.him) put(boothGeo(), q.from, -.35, 1.1);
    M.spots.forEach((q, i) => {
      if (q.k === 'door') put(shopGeo(q.prize.k === 'sword' ? 0x4f8fb8 : q.prize.k === 'mate' ? 0x6f9a4a : C.red), i, -1.45, 1.05, this.side(land.pts[i]));
      if (q.k === 'camp') put(campGeo(), i, -1.7, .95, -.3);
    });
    return L;
  }
  cast() {
    const sc = this.world, M = this.M, one = (geo, n = 1, o) => new Crowd(sc, geo, n, o), W = C.white, flat = { cast: false }, kinds = k => M.spots.filter(q => q.k === k).length;
    this.hero = one(doll('hero', false));
    this.cap = one(capGeo());
    this.foes = Object.fromEntries([...LOOKS, 'brute'].map(k => [k, one(husk(k, false), 20)]));
    this.hunter = one(hunterGeo(true), 2);
    this.bare = one(hunterGeo(false), 2);
    this.board = one(signGeo(), 2);
    this.boss = one(bossGeo(this.no));
    this.things = Object.fromEntries(FOOD.map(k => [k, one(build(PRIZE[k]), 8)]));
    this.things.sword = one(swordGeo(), 6);
    this.things.key = one(keyGeo(), 5);
    if (kinds('chest')) this.things.chest = one(chestGeo(), 6);
    this.bar = one(barGeo(), 8);
    this.bars = one(barsGeo(), 6);
    this.bell = one(bellGeo());
    this.pad = one(padGeo(), 60, { cast: false, recv: true });
    this.shade = one(ringGeo(), 4, flat); // the dark disc he alone stands on
    this.prints = one(printGeo(), 150, { cast: false, mat: { glow: 1.05, alpha: .9 } });
    this.flags = one(flagGeo(), 40, flat);
    this.hoop = one(new Kit().add(new T.RingGeometry(.84, 1, 40).rotateX(-PI / 2), W, { tint: 1 }).geo(), 40, { cast: false, mat: { glow: 1.15, alpha: .96 } });
    this.hoop.m.renderOrder = 4;
    const K = new Kit(); // the same ring, broken: a dead end
    for (let k = 0; k < 5; k++) K.add(new T.RingGeometry(.8, 1, 7, 1, k * PI * .4, PI * .24).rotateX(-PI / 2), W, { tint: 1 });
    this.snap = one(K.geo(), 16, { cast: false, mat: { glow: 1.05, alpha: .95 } });
    this.snap.m.renderOrder = 4;
    const mate = M.spots.find(q => q.prize?.k === 'mate')?.prize.who;
    this.mate = mate ? { who: mate, c: one(mateGeo(mate)), x: 0, z: 0, r: 0 } : null;
    this.gear = Object.fromEntries(Object.keys(GEARS).map(k => [k, one(gearGeo(k))]));
    this.heap = M.snow ? one(heapGeo(), 40) : null;
    this.warn = M.snow ? one(warnGeo(), 1) : null;
    this.poster = M.posters ? one(posterGeo(), 2) : null;
    this.boat = M.ferry?.length ? one(boatGeo()) : null;
    this.heaps = (M.snow || []).map(([a, b]) => ({ a: this.at[a], b: this.at[b], up: 0 }));
    this.crowds = [this.hero, this.cap, this.hunter, this.bare, this.board, this.boss, this.bar, this.bars, this.bell, this.pad, this.shade, this.prints, this.flags, this.hoop, this.snap, this.heap, this.warn, this.poster, this.boat, this.mate?.c, ...Object.values(this.gear), ...Object.values(this.foes), ...Object.values(this.things)].filter(Boolean);
    // Who stands with his back to which road: the pole goes across the way on.
    this.poles = M.spots.filter(q => q.across).map(q => { const on = M.next[q.id].find(j => M.spots[j].r > q.r), a = this.at[q.id], b = this.at[on]; return { i: q.id, x: lerp(a.x, b.x, .36), z: lerp(a.z, b.z, .36), r: Math.atan2(b.x - a.x, b.z - a.z), up: 1 }; });
    this.face = M.spots.map((q, i) => ({ look: q.across || i === M.foes.reduce((a, b) => (M.spots[b].n > M.spots[a].n ? b : a), M.foes[0]) ? 'brute' : LOOKS[(q.n * 7 + i) % 2], food: FOOD[(q.n + i) % FOOD.length], yaw: (i % 3 - 1) * .25 }));
  }
  side(p) { return Math.sign(p.x) * .55; } // shops stand a little to the outside, so that the road to the gate stays free
  // How big somebody looks, by number, the same for everyone: that is what makes a big one look big.
  size(n) { return 1.32 + 1.15 * clamp(Math.log(Math.max(1, n)) / Math.log(this.M.best), 0, 1.2); }
  tall(i) { return this.size(value(this.M, this.now, i)) + (this.M.spots[i].across ? .28 : 0); }

  // ---------- counters, buttons, stars ----------
  head() {
    const h = this.hud(), end = this.o.endless;
    h.box.classList.add('qs');
    h.pill('n', 'number', full(this.now.n));
    h.pill('l', 'heart', String(this.g.lives));
    h.gap();
    this.ub = h.btn('undo', 'Undo', () => this.undo());
    this.ub.append(this.un = document.createElement('em'));
    this.undoLeft = null;
    this.undoCount();
    h.btn('hint', 'Hint', () => this.hint());
    this.mb = h.btn('map', 'Map', () => this.showMap(!this.mapOn));
    this.pauseBtn();
    const box = h.goal('<div class="tgoals"><button class="stargoal on"></button><button class="stargoal on"></button></div><div class="qrule"></div>');
    [this.sg, this.cl] = box.querySelectorAll('.stargoal');
    this.rule = box.querySelector('.qrule');
    this.goals();
    this.sg.onclick = () => { sfx('tap'); this.tell(end ? 'Beat him, take one thing along, and on to the next map.' : `A star for ringing his bell with ${full(this.M.goal)} or more.${this.g.most ? ` ${full(this.g.most)} is the most there is to get here without a fall.` : ''}`, 4600); };
    this.cl.onclick = () => { sfx('tap'); this.tell(end ? 'He may catch you three times on the whole road. Three undos a map are free, after that each one counts as a fall.' : 'A star for no falls, no hints and no more than three undos.', 4600); };
    this.measure();
  }
  goals() {
    const end = this.o.endless;
    this.sg.innerHTML = end ? `${g('map', 18)}<span>Map <b>${this.g.wave + 1}</b></span>` : `${g('star', 18)}<span>Ring with <b>${full(this.M.goal)}</b></span>`;
    this.cl.innerHTML = end ? `${g('heart', 18)}<span>Three falls and out</span>` : `${g('star', 18)}<span>No falls, no hints</span>`;
    this.sg.classList.remove('won', 'lost');
    this.cl.classList.remove('won', 'lost');
    this.cleanWas = undefined;
  }
  // How many undos are still free, on the button itself. After that: what one costs, as long as it costs anything.
  undoCount() {
    const G = this.g, t = G.free ? String(G.free) : this.o.endless ? g('heart', 14) : G.clean ? g('star', 14) : '';
    if (t === this.undoLeft) return;
    this.undoLeft = t;
    this.un.innerHTML = t;
    this.un.style.display = t ? '' : 'none';
  }
  // The second tap of two, if it comes soon enough to belong to the first, and not so soon that it is a slip.
  twice(k) {
    const t = this.time - (this[k] ?? -99);
    if (t > .4 && t < 8) { this[k] = undefined; return true; }
    if (t >= 8) this[k] = this.time;
    return false;
  }
  undoWord() {
    const G = this.g;
    if (G.free) return `Undo is free, ${G.free === 1 ? 'one last time' : G.free === 3 ? 'three times' : 'twice more'}.`;
    return this.o.endless ? 'An undo costs one of your falls now.' : G.clean ? 'An undo costs the no-falls star now.' : 'Undo still works.';
  }
  // The whole map, until you tap it (then you look at that part) or press again.
  showMap(on) {
    if (on && (this.ending || this.ended || this.choosing)) return;
    this.mapOn = on;
    this.mb?.classList.toggle('lit', on);
  }
  // Look at a place, and stay there until the next tap.
  goTo(x, z) {
    sfx('tap');
    this.showMap(false);
    const b = this.base || this.H;
    Object.assign(this.pan, { x: x - b.x, z: z + 1.5 - b.z, go: false });
  }
  // Where the counters end, on this very screen.
  measure() {
    const r = root.getBoundingClientRect(), box = this.h.gl.getBoundingClientRect();
    this.top = box.bottom - r.top;
    this.low = r.height - 76;
    this.points.up = this.top + 30;
    this.points.down = this.low - 26;
    this.words.top = this.top;
    this.mapFit = null;
  }
  // The rule of the place, in numbers, always in sight.
  ruler() {
    const M = this.M, s = this.now, B = x => `<b>${x}</b>`;
    let t = '';
    if (M.toll) t = `You have ${B(s.coins === 1 ? '1 coin' : s.coins + ' coins')} · next bar costs ${B(price(s))}`;
    else if (M.snow) t = shut(M, s) < M.snow.length ? `${B(toShut(s))} more taken, and a road shuts` : 'No more snow';
    else if (M.posters) {
      const i = wanted(M, s), j = wanted(M, s, 1);
      t = `${i >= 0 ? `The ${B(value(M, s, i))} pays` : 'Nobody pays'} ×${REWARD}.${j >= 0 ? ` After ${toPaste(s)} more, the ${B(value(M, s, j))} does.` : ''}`;
    } else if (M.him.length > 1) { // what the two of them are worth, one by one or in one coat
      if (napping(s)) t = running(s) ? `If they meet: ${B(num(s.m + s.m2))}, paid double` : `Catch him, and the ${B(num(s.m2))} wakes up`;
      else if (s.two && (s.hs === 1 || s.hs2 === 1)) t = `Two in one coat: he pays ${B(num(pays(s, s.hs === 1 ? 0 : 1)))}`;
    }
    if (this.ruleWas === t && this.ruleBox === this.rule) return;
    this.ruleWas = t;
    this.ruleBox = this.rule;
    this.rule.innerHTML = t;
    this.rule.style.display = t ? '' : 'none';
    this.measure();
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

  // ---------- taps ----------
  screen(x, y, z) { v3.set(x, y, z).project(this.camera); return [(v3.x + 1) / 2 * root.clientWidth, (1 - v3.y) / 2 * root.clientHeight]; }
  // The nearest thing a finger could have meant. What you can do now wins over what you cannot.
  spotAt(tx, ty) {
    const w = tx * root.clientWidth, h = ty * root.clientHeight, M = this.M, s = this.g.st;
    let best = -1, d0 = 74;
    const test = (i, x, y, z, extra) => { const [a, b] = this.screen(x, y, z), d = Math.hypot((a - w), (b - h) * .92) + extra; if (d < d0) { d0 = d; best = i; } };
    for (let i = 0; i < M.spots.length; i++) {
      if (i === s.at) continue;
      const p = this.at[i], q = this.see[i], open = q.kind === 'go' || q.kind === 'ask' || q.kind === 'risk', man = this.manOn(s, i);
      if (clear(M, s, i) && man < 0) { test(i, p.x, p.y, p.z, s.hs === 1 || s.hs2 === 1 ? 24 : 34); continue; }
      test(i, p.x, p.y + .7, p.z, open ? 0 : 16);
      if (M.spots[i].k === 'door') test(i, p.x + this.side(p), p.y + 1.2, p.z - 1.4, open ? 0 : 16);
      if (i === M.gate) test(i, this.B.x, p.y + 2.4, this.B.z, 0);
    }
    return best;
  }
  manOn(s, i) { return [0, 1].findIndex(w => { const q = him(s, w); return q.on && q.h === i; }); }
  // What is asked about, or what a resting thumb asks for: played ahead, and drawn on the map.
  get ahead() { const d = this.dare1; return this.press?.p || (d?.p?.path && d.s === this.g.st && !this.script ? d.p : null); }
  /* Which of them are dead ends: from there nobody can win any more, not even after a fall. Worked out a few milliseconds at a time, the nearest
     first; a ring stays pale until it is known. If all is lost already there is nothing to warn of.
     only: from there only somebody whom he catches gets through · out: here it pays to be caught · star: the number star is still to be had. */
  scan(ms = 5) {
    const G = this.g, M = this.M, t0 = performance.now();
    while (this.todo.length) {
      const q = this.todo[0], c = q.p?.caught, s = !q.p ? G.st : c ? fall(M, q.p.after, G.pause) : q.p.after, f = G.fate(s, ms, c ? G.lives - 2 : undefined);
      const stars = G.shown === G.st && !G.tells && !this.o.endless && !c && f === 2, k = stars ? G.keeps(s, ms) : 0;
      if (f === undefined || k === undefined) return false;
      this.todo.shift();
      if (!q.p) {
        this.here = f;
        this.hereStar = k;
        if (f === 0) { for (const x of this.todo) x.known = true; this.todo = []; }
        continue;
      }
      q.known = true;
      if (c) q.out = this.here !== 2 && f > 0;
      else {
        q.dead = f === 0;
        q.only = this.here === 2 && f !== 2 && f !== 0;
        q.star = this.hereStar === 2 && k === 2;
      }
      if (this.todo.length && performance.now() - t0 > ms) return false;
    }
    return true;
  }
  // While nothing else is to be worked out: what comes of the taps that look like a triumph, so that the first tap on them can say it at once.
  foresee(ms = 5) {
    if (this.fore?.st !== this.g.st) this.fore = { st: this.g.st, L: this.see.filter(q => q.p?.after && !q.p.caught && !q.p.after.won && this.g.proud(q.p)).map(q => q.p.after) };
    const L = this.fore.L;
    if (L.length && this.g.fate(L[0], ms) !== undefined) L.shift();
  }
  // Everything the verdict on this place needs: whether it can be won, and how. False as long as it is not worked out.
  truth(ms = 5) {
    const G = this.g, p = G.plan();
    if (!p.n) {
      const f = G.fate(G.st, ms);
      if (f === undefined || f === 0 && !G.miss(ms)) return false;
    }
    return this.o.endless || p.n >= this.M.goal || G.keeps(G.st, ms) !== undefined;
  }
  /* What each spot is to you right now: worked out once per state, used for rings, colours and taps.
     tag: what a tap there does to him, which is the whole question while he is about. Nothing here can turn out false: it comes from the tap itself, played ahead. */
  ready() {
    const M = this.M, G = this.g, s = G.st, by = near(M, s, s.at), hunt = hunting(s);
    this.see = M.spots.map((q, i) => {
      if (i === s.at) return { kind: 'here' };
      const free = clear(M, s, i) && this.manOn(s, i) < 0;
      if (free && !(hunt && by.includes(i))) return { kind: 'road' };
      const p = G.look(i);
      if (free) return { kind: p.caught ? 'risk' : 'road', p };
      if (p.why === 'late') return { kind: 'late', p, tag: { t: 'he eats it', c: PINK } };
      if (p.why) return { kind: p.why === 'far' ? 'far' : 'no', p };
      if (p.caught) return { kind: 'risk', p, quiet: p.path.length > 3 };
      return { kind: p.ask || p.round || G.lastKey(i) ? 'ask' : 'go', p, tag: this.tagOf(s, p) };
    });
    this.spare(s);
    if (!G.told) { for (const q of this.see) q.known = true; } // nothing is marked, so nothing waits
    this.todo = !G.told ? [] : this.see.filter(q => q.p?.after && !q.p.after.won && (!q.p.caught || G.shown === G.st && !G.plan().n)).sort((a, b) => a.p.steps - b.p.steps);
    if (this.todo.length) this.todo.unshift({});
    // Where they step next, if that is the same whatever you do.
    const ways = this.see.filter(q => q.p?.path).map(q => q.p.path[1]);
    this.next = [0, 1].map(w => { const h = him(s, w), all = ways.map(x => him(x, w)); return h.on && all.length && all.every(x => x.on && x.h === all[0].h) && all[0].h !== h.h ? all[0].h : -1; });
  }
  /* A number under a ring only where it is worth a thought: where he ends up clearly bigger than on the other ways you could go.
     If that is nearly everywhere, the few ways where he does not get it instead, in green. */
  spare(s) {
    const after = q => Math.max(0, ...[0, 1].map(w => him(q.p.after, w)).filter(h => h.on && !h.runs).map(h => h.m));
    const ways = this.see.filter(q => q.p?.after && !q.p.caught && q.kind !== 'road'), low = Math.min(...ways.map(after));
    const bad = ways.filter(q => q.tag?.he >= low * CLEARLY), good = ways.filter(q => !bad.includes(q));
    const turn = bad.length > 3 && good.length < bad.length && good.every(q => !q.tag || q.tag.he) && !good.some(q => !hunting(q.p.after));
    for (const q of ways) q.full = q.tag; // with a thumb on the place it is said all the same
    for (const q of ways) if (q.tag?.he && (turn || !bad.includes(q))) q.tag = q.tag.short || null;
    if (turn) for (const q of good) q.tag = { t: `he ${num(after(q))}`, c: OK, he: after(q), good: 1 };
    else for (const q of bad.sort((a, b) => b.tag.he - a.tag.he || a.p.path.length - b.p.path.length).slice(MOST)) q.tag = q.tag.short || null; // the worst ones: no number has to mean that he gets less
  }
  tagOf(s, p) {
    const o = p.after, a = [him(s, 0), him(s, 1)], b = [him(o, 0), him(o, 1)];
    if (p.path.slice(1).some(x => x.swal)) return { t: p.round ? `${p.round} steps, they meet` : 'they meet', c: COL.white }; // good or bad: that is the question of this map
    if (p.ask) return { t: p.ask === 'pay' ? `pay ${price(s)}` : 'push', c: COL.coin };
    if (o.nab || !hunting(s)) return null;
    if (!hunting(o)) return { t: this.men.length > 1 && a[0].on && a[1].on ? 'they run' : 'he runs', c: OK };
    const w = [0, 1].filter(w => b[w].on && b[w].m > a[w].m).sort((x, y) => b[y].m - b[x].m)[0];
    const t = w === undefined ? '' : `he ${num(b[w].m)}`;
    const he = w === undefined ? 0 : b[w].m;
    if (p.round) return { t: `${p.round} steps${t && ', ' + t}`, c: PINK, he, short: { t: `${p.round} steps`, c: PINK } };
    return t ? { t, c: PINK, he } : null;
  }
  tap(i) {
    const G = this.g, M = this.M, s = G.st, p = this.at[i], asked = this.dare1?.i === i && this.dare1.s === s ? this.dare1.t : this.time, sure = this.time - asked > .4; // a double tap is one tap
    // The bell is asked for twice: it ends the map.
    if (i === M.gate && this.see[i].kind === 'go' && !sure && !window.__bot) {
      this.dare1 = { i, s, t: asked };
      const more = left(M, s), deep = !G.tells && G.lives > 1, blows = deep ? 'q_blows2' : 'q_blows', news = !S.seen[blows], star = s.n >= M.goal || this.o.endless, rest = M.spots.filter((q, j) => j !== i && ['go', 'ask'].includes(this.see[j].kind)), best = rest.find(q => (q.prize || q).k === 'sword');
      this.lesson(`You <b>${full(s.n)}</b>, him <b>${full(bossNow(M, s))}</b>${more ? ` with the ${full(more)} you left alive` : ''}. ${best ? 'There is still a sword to be had. ' : ''}${news ? `Bigger lets you fight him, but <b>blocking his blows</b> wins it${deep ? '. Two running that land, and you are off the hill' : ''}.${best || star || this.o.endless ? '' : ` The star is at ${full(M.goal)}.`}` : best || this.o.endless ? '' : `The star counts the number you ring with${star ? ', and that is enough' : `: it is at ${full(M.goal)}`}.`} Tap again to ring.`);
      S.seen[blows] = 1;
      sfx('knock');
      say('ann_38', .6);
      return { r: 'ask' };
    }
    // One tap, several steps, and he eats at every one of them: that is said before, with what he has afterwards.
    const w = this.see[i].p, eaten = !sure && !window.__bot && w?.after && !w.caught && !w.ask && hunting(w.after) && !G.warns(w) && !G.lastKey(i) ? w.path.slice(1).flatMap((x, k) => [x.ate, x.ate2].filter(j => j >= 0).map(j => this.nameOf({ i: j, v: value(M, w.path[k], j) }))) : [];
    if (eaten.length > 1) {
      const he = x => Math.max(...[0, 1].map(k => him(x, k)).filter(q => q.on).map(q => q.m));
      this.dare1 = { i, s, t: asked };
      this.words.pop('Sure?', p.x, p.y + 1.7, p.z, CYAN, .8, { life: 1, up: .8 });
      sfx('knock');
      this.lesson(`That is ${w.steps} steps, and he takes as many: he eats <b>${eaten.join('</b>, <b>').replace(/, (?=[^,]*$)/, ' and ')}</b> and has <b>${num(he(w.after))}</b>. Tap again to go anyway.`);
      return { r: 'ask' };
    }
    const knew = this.dare1?.warned, res = G.tap(i, sure);
    this.dare1 = null;
    if (res.r === 'ok') this.knew = knew; // he was told that this closes the map, and wanted it all the same
    this.strolled = res.r === 'ok' && clear(M, s, i) && this.manOn(s, i) < 0;
    if (res.r === 'ok') this.rounds = this.strolled && res.path.length === 2 ? (this.rounds || 0) + 1 : 0; // single steps to nowhere, one after another
    if (this.mapOn) this.showMap(false);
    if (res.r === 'no' || res.r === 'here') { this.H.puff = .3; return res; }
    const pop = (t, c = PINK) => this.words.pop(t, p.x, p.y + 2.5, p.z + .3, c, .72, { life: 1.35, jit: 0, up: .7 });
    if (res.r !== 'ok') {
      this.H.nope = .5;
      sfx('nope');
      this.turnDown(res, i, s, asked, pop);
      if (this.dare1) this.dare1.p = G.look(i); // what is asked about is drawn as well
      return res;
    }
    if (!S.seen.quest) S.seen.quest = 1;
    if (this.taught && this.time - this.taughtAt < 1.2 && !this.again.has(this.taught)) { // nobody can have read that: say it once more
      this.again.add(this.taught);
      delete S.seen['q_' + this.taught];
      if (this.also) delete S.seen['q_' + this.also];
    }
    this.taught = this.also = '';
    this.lesson('');
    this.hush();
    this.pan.go = true;
    this.taps++;
    const last = res.path.at(-1), d = last.got, q = M.spots[i];
    this.target = i;
    this.sum = d > 0 && (q.k === 'foe' || q.k === 'food' || last.nab) ? { a: s.n, d } : null;
    if (last.nab) sfx('rush');
    this.script = this.walk(res);
    return res;
  }
  // No, and why not. What costs something is said before it is paid.
  turnDown(res, i, s, asked, pop) {
    const M = this.M, v = value(M, s, i);
    if (res.r === 'danger') {
      this.dare1 = { i, s, t: asked };
      pop('He gets you');
      const n = res.path.at(-1).n;
      this.lesson(`He would catch you on the way. You lose a quarter (<b>${num(Math.ceil(n / 4))}</b> of ${num(n)}) and start again at the ${s.camp === M.start ? 'boat' : 'camp'}${this.g.clean && !this.o.endless ? ', and the no-falls star is gone' : ''}. Tap again to go anyway.`);
    } else if (res.r === 'dead' || res.r === 'shut' || res.r === 'fall') {
      this.dare1 = { i, s, t: asked, warned: 1 };
      const o = res.path.at(-1), runs = hunting(s) && !hunting(o), then = runs ? 'Now he would run, but' : 'After that';
      pop(res.r === 'dead' ? 'Dead end' : 'Not yet', res.r === 'dead' ? GREY : PINK);
      if (res.r === 'fall') this.lesson(`<b>${then} only a fall ${this.g.fate(o) === 1 ? 'gets you through' : 'could help'}.</b> That means letting him catch you. Tap again to go anyway.`);
      else {
        const m = new Miss(M, o, { limit: 12000 });
        m.run();
        this.lesson(`<b>${res.r === 'dead' ? 'Dead end.' : `${then} the map is lost.`}</b> ${this.odds(o, { ...m.found, full: m.full && !chased(o) }, true)} Tap again to ${M.spots[i].k === 'sword' ? 'take it' : 'go'} anyway.`);
      }
    } else if (res.r === 'round') {
      this.dare1 = { i, s, t: asked };
      const o = res.path.at(-1), men = [0, 1].map(w => him(o, w)).filter(q => q.on), meet = res.path.some(x => x.swal), he = Math.max(0, ...men.filter(q => !q.runs).map(q => q.m));
      this.lesson(`There is no short way: it is <b>${res.path.length - 1} steps</b> round, and he takes as many.${meet ? ' On the way one eats the other.' : ''}${he ? ` Then he has <b>${num(he)}</b>.` : ''} Tap again to go.`);
    } else if (res.r === 'key') {
      this.dare1 = { i, s, t: asked };
      const what = q => { const p = q.prize; return p.k === 'mate' ? `the ${MATE[p.who][0]} (${useful(M, s, p.who) ? SHORT[p.who] : 'no use now'})` : p.k === 'food' ? `+${num(this.meal(p.n))}` : `×${this.by(p)}`; };
      this.lesson(`Your only key. Here it buys <b>${what(M.spots[i])}</b>. Then ${this.g.lastKey(i).map(q => `<b>${what(q)}</b>`).join(' and ')} stay${this.g.lastKey(i).length > 1 ? '' : 's'} shut, unless you find another key. Tap again to open.`);
    } else if (res.r === 'late') {
      const o = res.by, he = Math.max(...[0, 1].map(w => him(o, w)).filter(q => q.on).map(q => q.m));
      pop('He eats it first');
      this.tell(`He gets there before you, and has ${num(he)} then.`, 3600);
    } else if (res.r === 'pay') {
      this.dare1 = { i, s, t: asked };
      this.lesson(`Too big to beat, but he lets you by for <b>${price(s)} of your ${s.coins} ${s.coins === 1 ? 'coin' : 'coins'}</b>. The next bar costs one more, and he stays alive. Tap again to pay.`);
    } else if (res.r === 'push') {
      this.dare1 = { i, s, t: asked };
      this.lesson('Too big to beat. The shield pushes him out of the way, once, and you get nothing for him. Tap again to push.');
    } else if (res.r === 'big' || res.r === 'him') {
      pop(`${num(res.by)} short`);
      if (res.by === 1) this.once('tie', 'A tie is not enough. You have to be bigger, if only by one.');
      else if (M.toll && M.spots[i].across) this.tell(`He has ${num(v)}. You need that and one more, or ${price(s)} ${price(s) === 1 ? 'coin' : 'coins'}.`, 3000);
    } else if (res.r === 'locked') pop('Needs a key', COL.coin);
    else if (res.r === 'short') {
      pop(`${num(res.by)} short`);
      const m = left(M, s);
      if (m) this.lesson(`He has ${full(M.boss)}, and everyone you leave alive joins him when it rings: ${full(m)} more.`);
    } else {
      const j = between(M, s, i);
      pop(j >= 0 ? this.inWay(j) : res.r === 'blocked' ? 'He is in the way' : 'No way there yet', COL.white);
    }
  }
  // Who or what stands in the way, by name.
  inWay(j) { const q = this.M.spots[j]; return q.k === 'foe' ? `First the ${num(value(this.M, this.now, j))}` : q.k === 'door' ? 'A house is in the way' : `First the ${{ food: '+' + num(this.meal(q.n)), sword: 'sword', key: 'key', chest: 'chest', hat: 'hat', camp: 'camp' }[q.k] || 'gate'}`; }
  // Undo works at any moment, in the middle of a step too: then everything simply stops and goes back.
  undo() {
    if (this.ended || this.ending || this.won || this.choosing || this.g.offer || this.script && !this.walking) return;
    if (this.script) this.halt();
    const G = this.g;
    if (!G.hist.length) { this.tell('Nothing to undo.', 2000); return; }
    // What costs something is said before it is paid.
    if (!G.free && (this.o.endless || G.clean) && !this.twice('undoAt')) {
      this.tell(this.o.endless ? (G.lives === 1 ? 'The three free ones are used. This one would be your last fall, and the end of the road. Tap again to undo.' : 'The three free ones are used. This one counts as a fall. Tap again to undo.') : 'The three free ones are used. One more costs the no-falls star. Tap again to undo.', 6000);
      sfx('knock');
      return;
    }
    G.undo();
    const what = this.backTo(G.undone);
    sfx('rewind', { vol: .6 });
    this.hush();
    this.lesson('');
    this.dare1 = null;
    this.settle();
    this.planFor = { st: this.g.st };
    this.clean();
    this.undoCount();
    this.words.pop(what, this.H.x, this.H.y + 3.7, this.H.z, COL.white, .66, { life: 1.8, jit: 0, up: .6 });
    if (G.over) this.finish(G.result(), 1.2);
  }
  // What an undo has just taken back, by name.
  backTo(u) {
    if (u.fall) return 'Before he got you';
    if (u.walk) return 'Back again';
    return `Before ${u.nab ? 'you caught him' : this.nameOf({ i: u.i, v: value(this.M, u.was, u.i) })}`;
  }
  halt() {
    this.script = this.beat = this.shotAt = this.sum = this.come = this.want = null;
    this.walking = this.chasing = this.turning = this.known = this.rowing = false;
    this.target = -1;
    this.slow = 0;
    this.tune = '';
    for (const E of this.men) E.up = 0;
    drive(0);
    root.querySelectorAll('.bossin,.callout').forEach(e => e.remove());
  }
  // Put everyone where the state says they are, at once.
  settle() {
    const s = this.now = this.g.st, a = this.at[s.at];
    Object.assign(this.H, { x: a.x, y: a.y, z: a.z, sq: 1, lean: 0, roll: 0, puff: .4 });
    this.men.forEach((E, w) => {
      const q = him(s, w), p = q.on ? this.at[q.h] : E.home, met = s.hs > 0 && !q.nap; // whoever sleeps sits in his booth as before
      Object.assign(E, { x: p.x, y: p.y + (met ? 0 : .16), z: p.z, sq: 1, lean: 0, roll: 0, gone: met && !q.on, sign: !q.runs, up: 0, num: q.on || q.nap ? q.m : this.M.him[w].n });
      if (E.sign) this.boards = this.boards.filter(b => b.w !== w);
    });
    this.met = s.hs > 0;
    this.num = s.n;
    this.gone = this.opened = this.keep = -1;
    this.gone2 = null;
    this.poleState();
    const tune = hunting(s) ? 'hunted' : running(s) ? 'chase' : 'quest';
    if (tune !== this.tune) { this.tune = tune; if (tune === 'quest') music('quest'); else theme(tune); }
    this.ready();
    this.ruler();
  }
  poleState() { const s = this.g.st; for (const o of this.poles) o.open = done(s, o.i) || paid(this.M, s, o.i); }
  hint() {
    if (this.script || this.ended || this.g.offer || this.g.shown === this.g.st) return;
    const G = this.g, end = this.o.endless;
    if (!G.think(8)) { this.wantHint = G.st; return; } // the answer comes a few frames later
    const out = G.stuck(); // then it costs nothing: the star is lost already, or an undo away
    if (out) {
      const f = G.fate(G.st, 8);
      if (f === undefined) { this.wantHint = G.st; return; }
      if (f < 1) { this.lesson(`${this.step() || (f ? 'No way on without a fall, and perhaps none with one.' : 'No way through from here, not even with a fall.')} ${this.undoWord()}`); return; }
    }
    if (!out && !end && G.clean && !(G.un.includes('whisper') && !G.hints) && !this.twice('warned')) { this.tell(G.tells ? 'A hint costs the star for no hints. Tap again if you want it.' : 'The bulb marks the dead ends for this one step, and costs the star for no hints. Tap again if you want it.', 5200); return; }
    if (G.tells) {
      const i = G.next() ?? -2;
      this.tip = { i, t: 5, out: out && i >= 0 && !!G.look(i).caught };
      if (out) this.lesson(`<b>Only a fall gets you out of this.</b> ${this.tip.out ? 'Let him catch you there.' : 'It is too early for that: first this one.'} ${this.step()}`);
      else G.hints++;
    } else {
      G.show(out);
      if (out) this.lesson(`<b>Only a fall gets you out of this.</b> ${this.step()}`); // at once; where to fall is said with the marks, a moment later on a slow phone
      this.ready();
      this.showing = true;
    }
    this.pan.go = true;
    this.clean();
    sfx('gate_good');
  }
  clean() {
    const ok = this.g.clean || !!this.o.endless;
    if (ok === this.cleanWas) return;
    this.cleanWas = ok;
    this.cl.classList.toggle('lost', !ok);
  }
  after() {
    if (this.ended || this.won || this.g.offer?.go) return;
    const G = this.g, s = this.now = G.st;
    this.gone = this.opened = this.keep = -1;
    this.gone2 = this.come = null;
    this.walking = false;
    this.sum = null;
    this.target = -1;
    this.tune = hunting(s) ? 'hunted' : running(s) ? 'chase' : 'quest';
    this.poleState();
    this.ready();
    this.clean();
    this.ruler();
    if (G.over) { this.finish(G.result(), 1.2); return; }
    if (this.h.ht && this.time - this.taughtAt > 2.5) this.lesson('');
    this.planFor = { st: G.st, aloud: true };
  }
  // At a camp: one of three.
  cards() {
    const G = this.g, o = G.offer;
    if (!o || this.asked === o || this.script || window.__bot || this.ended) return;
    // A card can be a dead end like any ring, and where those are marked it says so too. A few milliseconds at a time: the cards wait until it is known.
    const end = o.next && G.told ? o.options.map((q, i) => G.fate(o.next(i), 6)) : [];
    if (end.includes(undefined)) return;
    this.asked = o;
    this.choosing = true;
    this.lesson('');
    this.hush();
    input.act = input.actHit = false;
    const box = pick({ ...o, options: o.options.map((q, i) => ({ ...q, tag: !end.includes(2) ? q.tag : end[i] === 0 ? 'Dead end' : end[i] !== 2 ? 'Then only a fall helps' : q.tag, pic: GEARS[q.id] ? `<img src="${shoot('quest_' + q.id, () => gearGeo(q.id))}" alt="" draggable="false">` : '' })) }, i => {
      this.choosing = false;
      input.act = input.actHit = false;
      if (!this.dead) this.chose(i);
    });
    box.querySelectorAll('.pcard').forEach((e, i) => e.classList.toggle('nowhere', end.includes(2) && end[i] === 0));
  }
  chose(i) {
    const G = this.g, M = G.M;
    G.take(i);
    sfx('join');
    if (G.M !== M) { this.load(); return; }
    this.H.puff = 1;
    if (G.gave) { // the thing you took makes the rest give up
      this.now = G.gave.from;
      this.ready();
      this.walking = true;
      this.script = this.giveUp(G.gave);
      return;
    }
    this.settle();
    this.planFor = { st: G.st, aloud: true };
  }
  /* The truth about where this is going, once per wrong turn. Worked out a few milliseconds at a time while you look.
     Says whether there was something to say, or nothing to win any more: then no tip may talk over it. */
  mark(aloud) {
    const G = this.g, M = this.M, p = G.plan(), end = this.o.endless, f = p.n ? 2 : G.fate(G.st), k = end || p.n >= M.goal ? 2 : G.keeps(G.st);
    const safe = !end && G.st.n >= M.goal && [0, 1].every(w => { const q = him(G.st, w); return !q.on && !q.nap; }), star = G.falls === 1 && !G.hints && !end ? ' and the no-falls star' : '', out = this.fateWas === 1 || this.fateWas === -1;
    const news = aloud && (this.fallen || k !== 2 && k !== this.starWas);
    this.sg.classList.toggle('lost', k === 0); // struck out only when it is really gone, with every fall counted in
    this.sg.classList.toggle('won', safe); // nobody is left who could take anything away again
    if (aloud && f !== 2 && f !== this.fateWas) {
      if (!this.knew) sfx(f ? 'knock' : 'gate_bad', { vol: .5 });
      this.hush();
      this.lesson(this.verdict(f)); // stays until you do something about it
      if (f >= 0 && !this.knew && !(G.last?.turned && !this.fallen)) // the first tap has said it already, and it may not talk over 'Now he runs'
        this.words.pop(f ? 'Only a fall helps' : 'Dead end', this.H.x, this.H.y + 3.7, this.H.z, f ? PINK : GREY, .7, { life: 1.6, jit: 0, up: .7 });
    } else if (aloud && this.fallen) this.tell(`${out && f === 2 ? 'That was the way out. It' : 'That'} cost a quarter${star}. He stands still for ${G.pause > 3 ? 'six' : 'three'} steps, writing it down.${k === 0 && this.starWas !== 0 ? ` The star at ${full(M.goal)} is out of reach now.` : ''} Undo gives the quarter back.`, 6000);
    else if (aloud && f === 2 && k !== 2 && k !== this.starWas) this.lesson(this.starWord(p.n, k));
    this.fallen = false;
    root.querySelector('.qs [aria-label=Undo]')?.classList.toggle('now', f === 0);
    this.fateWas = f;
    this.starWas = k;
    return news || f !== 2;
  }
  // A star just went out of reach: what was given up for it, by name, so that there is something to learn from it.
  starWord(n, k) {
    const q = this.g.gaveUp(), what = this.better(q), X = full(this.M.goal);
    return `<b>${k === 0 ? `The star at ${X} is out of reach.` : k > 0 ? `Only a fall still leads to the star at ${X}.` : `Without a fall the star at ${X} is out of reach.`}</b> ${what ? `${what} was worth <b>${full(q.d)}</b> more at the bell.` : `The most is ${full(n)}${k === 0 ? '' : ' without one'} now.`} ${this.undoWord()}`;
  }
  // What to do instead of the last tap, by name: 'The ×2 before the 12'. Empty if nothing can be said for certain.
  better(q) {
    const name = x => this.nameOf(x), cap = t => t[0].toUpperCase() + t.slice(1), first = x => x.nab ? 'Catching him' : cap(name(x));
    return !q ? '' : q.meet ? 'Letting the two of them meet' : q.card ? (q.card === 'lunch' ? LUNCH[0] : GEAR[q.card][0]) : q.first ? `${first(q.first)} before ${name(q.then)}` : q.go ? `${first(q.go)} right away` : q.skip ? `Leaving ${name(q.skip)} alone` : '';
  }
  // Where it went wrong, if that was the last thing you took.
  step() {
    const G = this.g, was = G.hist.at(-1), what = this.better(G.gaveUp());
    return what ? `${what} would still have won.` : was && G.M.memo?.get(G.key(was))?.n === 0 ? 'The last thing you took was not the mistake: it lies further back.' : '';
  }
  nameOf(x) {
    const q = this.M.spots[x.i], m = q.prize || q;
    return x.nab ? 'him' : { foe: `${x.pay ? 'paying ' : ''}the ${num(x.v)}`, sword: `the ×${this.by(m)}`, key: 'the key', chest: 'the chest', camp: 'the camp', hat: 'the hat', door: m.k === 'mate' ? `the ${MATE[m.who][0]}` : `the ${m.k === 'sword' ? '×' + this.by(m) : '+' + num(this.meal(m.n))} house`, food: `the +${num(this.meal(m.n || 0))}` }[q.k] || 'that';
  }
  /* How it stands from s on, in numbers that are on the map. m: the nearest miss (Miss); if not everything could be looked at, only what is
     proven is said. then: this is about after a tap, not about now. */
  odds(s, m, then) {
    const he = Math.max(0, ...[0, 1].map(w => him(s, w)).filter(q => q.on && !q.runs).map(q => q.m)), sizes = he ? `${then ? 'By then he' : 'He'} has <b>${num(he)}</b> to your <b>${num(s.n)}</b>` : '';
    const why = { snow: 'the snow has shut the last road', coins: `the next bar costs ${price(s)}, you have ${s.coins}, and there is no other road` }[he ? '' : this.g.why(s)];
    if (!m.full) return he ? `${sizes}, and from there nobody wins any more, not even with a fall.` : why ? `Whatever you do from there, ${why}.` : 'Whatever you do from there, it is not enough for the bell.';
    if (m.as === 'him') return `${sizes}, and whatever you do from there, he stays bigger.`;
    if (m.as === 'road') return `You could make <b>${num(m.n)}</b>, which would do, but ${why || 'nothing opens the road to the bell'}.`;
    return `At best you ring with <b>${num(m.n)}</b>, against <b>${num(m.m)}</b>${m.m > this.M.boss ? ' with everyone still alive' : ''}.`;
  }
  // Why it does not go on without a fall, if one reason can be named.
  behind(s) {
    const he = [0, 1].map(w => him(s, w)).filter(q => q.on && !q.runs).sort((a, b) => b.m - a.m)[0], why = this.g.why(s);
    return why === 'snow' ? 'The snow shuts your way too soon. ' : he && ['fed', 'him'].includes(why) ? `He has <b>${num(he.m)}</b> to your <b>${num(s.n)}</b>, and stands between you and what you need. ` : '';
  }
  // What is wrong here, and what can be done about it. f: 0 lost, 1 only a fall helps, -1 not without a fall.
  verdict(f) {
    const G = this.g, s = G.st, step = this.step() ? ' The bulb says where it went wrong.' : '', head = this.fallen ? 'That cost a quarter. ' : '', end = this.fallen ? ' Undo gives the quarter back.' : ' ' + this.undoWord();
    if (f === 0) return `${head}<b>Dead end.</b> ${this.odds(s, G.miss())}${end}${step}`.replace(/from there/g, 'from here');
    return `${head}<b>${f > 0 ? 'Only a fall gets you out of this.' : 'No way on without a fall, and perhaps none with one.'}</b> ${this.behind(s)}Let him catch you: that takes a quarter, and he stands still for ${G.pause > 3 ? 'six' : 'three'} steps.${end}${step}`;
  }
  // Said once, the first time it matters, and never two at a time.
  teach() {
    const G = this.g, s = this.now, M = this.M, see = this.see, ask = see.findIndex(q => q.kind === 'ask' && q.p.ask === 'pay');
    // The small numbers below the rings are drawn only from the moment they have been explained (quest_draw.js).
    const he = see.filter(q => q.tag?.he).sort((a, b) => a.p.path.length - b.p.path.length)[0], key = he?.tag.good ? 'tagok' : 'tag';
    if (root.querySelector('.toast')) return;
    if (this.h.ht) { // his introduction is still up, and there they are already: one sentence more
      if (!he || S.seen['q_' + key] || !['him', 'woke'].includes(this.taught)) return;
      this.lesson(`${this.h.ht} <b class="${he.tag.good ? 'ok' : 'bad'}">he ${num(he.tag.he)}</b> below a ring: what he will have if you go there.`);
      S.seen['q_' + key] = 1;
      this.also = key;
      return;
    }
    const E = this.E, q = him(s, E.w), last = s.k && G.last, kind = last && !last.nab && M.spots[last.i]?.k, more = M.posters ? wanted(M, s, 1) : M.snow && shut(M, s) < M.snow.length ? 0 : -1;
    if (more >= 0 && kind && !['foe', 'empty'].includes(kind) && this.once('counts', `${{ food: 'A pie', key: 'A key', hat: 'The hat', chest: 'A chest', camp: 'The camp' }[kind] || 'That'} counts as taken, too. ${M.posters ? toPaste(s) : toShut(s)} more, and ${M.posters ? `the <b>${num(value(M, s, more))}</b> is the one who pays three times` : 'a road shuts'}.`)) return;
    if (!G.tells && !this.o.endless && this.once('alone', 'From here on no ring says where the dead ends are. Look at what he will have, and think ahead: <b>three undos</b> are free, and each goes back to before the last thing you took.')) return;
    if (G.tells && see.some(q => q.dead && q.kind !== 'road') && this.once('dead', 'A <b class="dim">broken ring</b> is a dead end: from there nobody can win any more. Tap it and I say why.')) return;
    if (he?.tag.good && this.once('tagok', `<b class="ok">he ${num(he.tag.he)}</b> in green: go there, and he gets no further than ${num(he.tag.he)}. Everywhere else he eats more.`)) return;
    if (he && !he.tag.good && this.once('tag', `<b class="bad">he ${num(he.tag.he)}</b> below a ring: go there, and he eats enough on the way to have ${num(he.tag.he)}. Where there is no number, he gets less.`)) return;
    if (see.some(q => q.kind === 'late') && this.once('late', '<b class="bad">He eats it</b>: he gets there before you do.')) return;
    if (napping(s) && running(s) && this.once('two', `He runs to the one who sleeps. Catch him now for <b>${num(s.m)}</b>, and the other wakes up. Or let them meet: then there is one of <b>${num(s.m + s.m2)}</b>, and he <b>pays double</b>.`)) return;
    if (s.hs === 0 && M.hat >= 0 && see[M.hat].kind === 'go' && this.once('hat', `A hat makes you bigger: <b>+${num(M.spots[M.hat].n)}</b>. But look at one hat, and the <b class="bad">Retargeter</b> follows you about, one step for each of yours.`)) return;
    if (running(s) && !hunting(s) && q.on) { // never told to tap somebody you cannot get at
      const j = see[q.h].kind === 'go' ? -1 : between(M, s, q.h), v = j >= 0 && M.spots[j].k === 'foe' ? value(M, s, j) : 0;
      if (see[q.h].kind === 'go' && this.once('chase', `He has <b>${num(q.m)}</b> and you have <b>${num(s.n)}</b>. Tap him.`)) return;
      if (j >= 0 && !S.seen.q_chase && this.once('wayto', v >= s.n ? `He runs from you now, but the <b>${num(v)}</b> stands in between.` : v ? `He runs from you now. The <b>${num(v)}</b> stands in between: beat him first.` : 'He runs from you now. Clear the road to him first.')) return;
    }
    if (this.rounds > 3 && hunting(s) && this.once('further', 'You need not go disc by disc: tap one further off, and you walk there in one go. If he would get you on the way, I ask first.')) return;
    if (see.some(q => q.kind === 'risk' && !q.quiet) && this.once('risk', 'A <b class="bad">pink ring</b> means he gets you if you go there now. To get round him, step from disc to disc.')) return;
    if (this.strolled && (M.snow || M.posters) && this.once('still', M.snow ? 'Walking shuts no road. Only what you <b>take</b> counts, three things at a time.' : 'Walking does not move the posters on. Only what you <b>take</b> counts, three things at a time.')) return;
    if (ask >= 0 && !see.some((q, i) => q.kind === 'go' && M.spots[i].across) && this.once('pay', `The <b>${num(value(M, s, ask))}</b> is too big to beat, but his bar goes up for <b>${price(s)} ${price(s) === 1 ? 'coin' : 'coins'}</b>.`)) return;
    if (s.keys && M.spots.some((q, i) => q.k === 'door' && see[i].kind !== 'far') && this.once('key', 'A key opens one house. You can see what is in each of them.')) return;
    if (see[M.gate].kind !== 'far' && this.once('bell', left(M, s) ? 'His bell. When you ring it, everyone you left alive walks up and joins him.' : 'His bell. Ring it, and he comes out to you. He comes alone: you have left nobody to join him.')) return;
    const i = M.foes.find(i => M.spots[i].across && see[i].kind === 'no' && value(M, s, i) >= s.n);
    if (i !== undefined && !M.toll && this.once('block', `He stands across the only road. He has <b>${num(value(M, s, i))}</b>.`)) return;
    if (this.taps > 5 && s.hs !== 1) this.once('drag', 'Drag to look around. The map button shows all of it.');
  }

  // ---------- every frame ----------
  update(dt) {
    const k = this.tick(dt), G = this.g;
    this.dt = dt;
    if (!this.ended && !this.ending) this.ruler(); // always the same moment as the picture, in the middle of a walk too
    input.mode = 'tap';
    if (!this.paused && !this.ended && !this.choosing) this.touch(dt);
    if (k > 0 && !this.ended) {
      this.cards();
      if (this.want && !this.script && !G.offer) { const q = this.want; this.want = null; if (this.time - q.t < .8) this.tap(q.i); }
      if (window.__bot && !this.script) this.botTurn(k);
      if (this.wantHint && (this.script || this.wantHint !== G.st)) this.wantHint = null;
      if (this.wantHint && G.think(12) && (G.plan().n || G.fate(G.st, 8) !== undefined)) { this.wantHint = null; this.hint(); }
      if (this.script && this.walking && !G.offer) G.think(3); // whether that was wise is worked out on the way there
      const known = this.script || G.offer || this.scan();
      if (known && this.showing && !this.script) {
        this.showing = false;
        const n = this.see.filter(q => q.dead && ['go', 'ask'].includes(q.kind)).length;
        const falls = this.see.some(q => q.out);
        if (this.here !== 2 && !falls) this.tip = { i: G.next(), t: 5 };
        const dead = this.here !== 2 ? `<b>Only a fall gets you out of this.</b> ${falls ? 'Let him catch you where it says so.' : 'It is too early for that: first this one.'} ${this.step()}` : n ? '<b class="dim">Broken rings</b> are dead ends.' : 'No dead end among these.', keep = this.see.filter(q => q.star).length, X = full(this.M.goal);
        // All alike: then no mark says anything, and the bulb names what it would take next.
        const ways = this.see.filter(q => q.p?.after && !q.p.caught && !q.p.after.won), same = this.here === 2 && !n && ways.every(q => !!q.star === !!ways[0].star), i = same ? G.next() : null;
        if (same) for (const q of this.see) q.star = false;
        if (i >= 0 && i !== null) {
          const what = clear(this.M, G.st, i) ? '' : this.nameOf({ i, v: value(this.M, G.st, i) }), can = keep || this.o.endless || G.tells;
          this.tip = { i, t: 6 };
          this.lesson(`No dead end among these${keep ? `, and each still leads to ${X}` : ''}. Next I would ${what ? `take <b>${what}</b>` : 'go where the arrow is'}.${can ? '' : ` The star at ${X} is out of reach${G.keeps(G.st) === 0 ? '' : ' without a fall'}.`}`);
        } else this.lesson(`${dead} ${G.tells || this.o.endless || this.here !== 2 ? '' : keep ? `Only what is marked <b>star</b> still leads to ${X} without a fall.` : G.keeps(G.st) === 0 ? `The star at ${X} is out of reach whatever you do.` : `Without a fall the star at ${X} is out of reach.`} Marked for this one step.`);
      }
      if (known && this.planFor && !this.script && !G.offer) {
        if (this.planFor.st !== G.st) this.planFor = null;
        else if (G.think(5) && this.truth()) { const q = this.planFor; this.planFor = null; if (!this.mark(q.aloud)) this.teach(); }
      } else if (known && !this.script && !G.offer && !window.__bot) this.foresee();
    }
    this.play(k);
    this.draw(this.paused ? 0 : dt, k);
    this.fx(dt);
  }
  touch(dt) {
    const P = this.pan, held = this.mapOn && !this.ending;
    if (held !== this.held) this.h.box.classList.toggle('qmap', held);
    this.held = held;
    if (input.taps.length) {
      const t = input.taps[0];
      this.skip = true;
      if (this.ending) this.hit = this.time;
      else if (held) this.pickOnMap(t);
      else { const i = this.spotAt(t.x, t.y); if (i >= 0) this.want = { i, t: this.time }; }
    }
    if (input.actHit && this.ending) this.hit = this.time;
    // A thumb that stays down shows what that tap would do, before it is one.
    if (input.down && !this.ending && !this.script && !held) {
      if (!this.thumb) this.thumb = { t: this.time, x: input.px, y: input.py };
      const T1 = this.thumb, still = Math.hypot(input.px - T1.x, input.py - T1.y) < .035;
      if (!still) T1.off = true;
      this.press = null;
      if (!T1.off && this.time - T1.t > .1) { const i = this.spotAt(input.px, input.py), q = this.see[i]; if (i >= 0 && q.p?.path) this.press = { i, p: q.p }; }
    } else this.thumb = this.press = null;
    if (input.down && !this.ending && !held) {
      const w = (this.cam?.d || NEAR) * 2 * Math.tan(FOV * PI / 360) / root.clientHeight; // world units in one pixel
      if (Math.abs(input.dragX) + Math.abs(input.dragY) > 0) { P.x -= input.dragX * w; P.z -= input.dragY * w / Math.sin(TILT); P.go = false; }
      if (this.thumb?.off) S.seen.q_drag = 1;
    }
    if (P.go || this.script) { P.x = damp(P.x, 0, 6, dt); P.z = damp(P.z, 0, 6, dt); }
  }
  // On the whole map a tap means: show me that part.
  pickOnMap(t) {
    const w = t.x * root.clientWidth, h = t.y * root.clientHeight, d = this.at.map(p => { const [a, b] = this.screen(p.x, p.y, p.z); return Math.hypot(a - w, b - h); }), i = d.indexOf(Math.min(...d));
    this.goTo(this.at[i].x, this.at[i].z);
  }
  botTurn(k) {
    if ((this.bt = (this.bt || 0) + k) < .3) return;
    this.bt = 0;
    const G = this.g;
    this.bot ||= new QuestBot(Math.floor(+window.__bot), this.o.seed || 1);
    let a = this.helped ? { do: 'quit' } : this.bot.act(G);
    if (a.do === 'quit') { // in the real game it carries on, with help
      this.helped = true;
      const p = G.plan(), i = G.hint();
      a = G.offer ? { do: 'take', i: p.n && i <= -2 ? -2 - i : 0 } : p.n ? { do: 'tap', i, sure: true } : { do: 'undo' };
    }
    if (a.do === 'take') { this.chose(a.i); return; }
    if (a.do === 'undo') { const n = G.hist.length; this.undo(); this.bot.regret(n - G.hist.length); return; }
    if (a.sure) this.dare1 = { i: a.i, s: G.st, t: -9 };
    const at = this.bot.where(G.st);
    this.bot.note(at, a.i, this.tap(a.i));
  }
  // How far back and where to, so that the whole map fits between the counters and the bottom edge.
  wholeMap() {
    if (this.mapFit) return this.mapFit;
    const cam = this.camera.clone(), H = root.clientHeight, top = this.top + 34, low = H - 20, G = this.at[this.M.gate], S1 = this.at[this.M.start], xs = this.at.map(p => p.x);
    const key = [[G.x, G.y + 5.6, G.z - 2.7], [S1.x, 0, S1.z + 2.2], [Math.min(...xs) - 1.6, 1, G.z + 6], [Math.max(...xs) + 1.6, 1, G.z + 6]];
    const at = (x, z, d) => { cam.position.set(x, 1 + d * Math.sin(TILT), z + d * Math.cos(TILT)); cam.lookAt(x, 1, z); cam.updateMatrixWorld(); return key.map(k => { v3.set(...k).project(cam); return [v3.x, (1 - v3.y) / 2 * H]; }); };
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    let d = 56, z = 0;
    for (; d < 125; d += 2) {
      let a = G.z - 20, b = S1.z + 20; // the bottom edge exactly under the boat
      for (let k = 0; k < 18; k++) { z = (a + b) / 2; if (at(x, z, d)[1][1] > low) a = z; else b = z; }
      const p = at(x, z, d);
      if (p[0][1] >= top && p.every(q => Math.abs(q[0]) < .985)) break;
    }
    return this.mapFit = { x, z, d };
  }
  get wide() { return .536 * this.camera.aspect; } // world units across the screen for each unit of camera distance
  // Look at a place for a moment, whatever else the camera would like to do.
  aim(x, y, z, d, q) { this.shotAt = { x, y, z, d, q }; }
  camera1(dt) {
    const H = this.H, cam = this.camera, P = this.pan, s = this.now, E = this.E;
    let x = H.x * .8, y = H.y + .7, z = H.z - 2.7, d = NEAR;
    if (this.met && !E.gone && him(s, E.w).on && !this.held && !this.shotAt) { // both of you inside the frame, clear of the counters, the words and the button
      const lo = Math.min(H.z, E.z), hi = Math.max(H.z, E.z), a = Math.min(H.x, E.x), b = Math.max(H.x, E.x);
      const need = Math.max(NEAR, (hi - lo) / .3, (b - a + 3) / this.wide);
      if (need < NEAR * 1.42) {
        d = Math.min(need, NEAR * 1.42);
        z = hi - .145 * d > lo + .155 * d ? (lo + hi) / 2 : clamp(z, hi - .145 * d, lo + .155 * d);
        // Whoever stands nearer to us has less room beside him. If only one of the two fits, it is you.
        const room = q => this.wide / 2 * (d - (q.z - z) * Math.cos(TILT)) - 1.5, [l, r] = H.x < E.x ? [H, E] : [E, H], most = l.x + room(l), least = r.x - room(r);
        x = least > most ? clamp((a + b) / 2, H.x - room(H), H.x + room(H)) : clamp(x, least, most);
      }
    }
    if (this.shotAt) ({ x, y, z, d } = this.shotAt);
    else { this.base = { x, z }; x += P.x; z += P.z; }
    z = clamp(z, pz(this.land.top) - 1, 1);
    if (this.held) { ({ x, z, d } = this.wholeMap()); y = 1; }
    const c = this.cam ||= { x, y, z, d }, q = this.shotAt?.q || (this.held || this.shotAt ? 5 : 3.6);
    c.x = damp(c.x, x, q, dt); c.y = damp(c.y, y, q, dt); c.z = damp(c.z, z, q, dt); c.d = damp(c.d, d, q, dt);
    this.scene.fog.near = 62 + Math.max(0, c.d - 50) * 1.7; // the whole map is not in the mist
    this.scene.fog.far = 130 + Math.max(0, c.d - 50) * 2.4;
    cam.position.set(c.x, c.y + c.d * Math.sin(TILT), c.z + c.d * Math.cos(TILT));
    cam.lookAt(c.x, c.y, c.z);
    this.rig.follow(c.x, 0, c.z - 1);
  }
  dispose() {
    this.points.clear();
    look.tint.setRGB(1, 1, 1);
    super.dispose();
  }
}
Object.assign(QuestView.prototype, FILM, BELL, DRAW);
