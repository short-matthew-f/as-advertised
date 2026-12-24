// The Tower on screen: two towers side by side, yours growing out of theirs. All rules live in sim/tower*.js.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, callout, bossCard, theme, drive, voice } from './base.js';
import { newTower, TowerBot, RELIC, RELICS, REL, isFight, value, sign, might, beats, shelter, barred, doubles, nextOf, hidden, isPhoto, spent } from '../sim/tower.js';
import { doll, husk, bossGeo, toyItem } from './models.js';
import { RW, D, PAPERS, roomGeo, hallGeo, trophyGeo, frameGeo, THINGS, chainGeo, curtainGeo, railGeo, doormanGeo, ropeGeo, tagGeo } from './tower_models.js';
import { toyPic } from './thumb.js';
import { COL } from '../core/fx.js';
import { clamp, lerp, full, ease, back } from '../core/rng.js';
import { el, root, g } from '../ui/ui.js';
import { scenery } from './props.js';
import { TWISTS } from '../data/world.js';

const MX = -2.35, TX = 2.0; // where your tower and theirs stand
const LOOKS = ['grunt', 'runner', 'shield', 'brute', 'tall', 'thief'], PI = Math.PI;
const GOLD = 0xffd23d, HIS = 0xff5fa8, OK = 0xd4ffb0;
const HIM = [['Mister Install', 'He took the lift. He is still counting it as stairs.'], ['The Cooldown', 'He can wait. You will find that out.'], ['The Battle Pass', 'Every room he takes is a reward. For him.'], ['The Algorithm', 'He has already seen which room you want.'], ['Terms & Conditions', 'By taking a room you agree that he takes one too.']];
// Said once each, the first time the thing turns up. (The thief's comes when he first helps himself.)
const TEACH = {
  duel: 'You take one, he takes one: whatever makes him biggest. "His next" marks it.',
  third: 'The third room you enter in each tower counts double.',
  bomb: 'Boom clears the room above it and the room below. Keep it for somebody too big for you.',
  sale: 'Everyone in here shrinks with every move.',
  door: 'The doorman lets you in only while you are smaller than his number.',
  chest: 'A chest holds coins, and costs you a little of your number. You can leave it.',
  mul: 'A sword multiplies you. It is worth more when you are big.',
  div: 'Spikes halve you. They cost least while you are small.',
  grow: 'The green one grows every time you move.',
  lock: 'A locked room opens once you have the key.',
  veil: 'Behind a curtain: clear a room next to it to see the number.',
  twin: 'Twins. When one of them goes, the other doubles.',
};
const ROBBED = g => `Every move, the thief takes ${g} and grows by ${g}. Beat him to get it all back.`;
const PHOTO = 'A photo finish: you only just beat that one. It pays coins for your island.';
const said = new Set(); // announcer lines, one each per visit
const say = (id, p = 1) => { if (!said.has(id) && Math.random() < p) { said.add(id); voice(id); } };
// Exact numbers up to a million: this is a game about sums.
const num = n => { n = Math.round(n); return n < 1e6 ? String(n) : (Math.floor(n / 1e4) / 100).toFixed(2) + 'M'; };
const fit = s => [1, 1, 1, 1, .88, .76, .66, .6][Math.min(7, String(s).length)]; // longer numbers are written smaller

export class TowerView extends View {
  constructor(o) {
    super(o, { fov: 34, near: 50, far: 120 });
    this.g = newTower(o);
    this.help = o.endless ? 'Beat anyone with a smaller number and take it. Leave each tower with what it asks for. Undo is free, three falls and you are out.' : 'Tap a room to go in. You beat anyone with a smaller number and take it. Order matters, and undo is free.';
    this.light({ size: 13, dir: [-6, 9, 13] });
    this.rig.follow(0, 7, 0);
    this.addSea({ y: -3.4, far: 120 });
    this.look = { focus: .46, band: .42, soft: .3, blur: .7 };
    this.ground();
    this.cast();
    this.rooms = [];
    this.trophies = [];
    this.fly = [];
    this.H = { x: MX, y: 0, z: .3, r: .5, sq: 1, lean: 0, roll: 0, puff: 0 };
    this.E = { on: false, x: TX, y: 0, z: .1, r: -.45, sq: 1, roll: 0, vy: 0, puff: 0 };
    this.shownN = this.num = this.g.st.n;
    this.shownE = this.numE = 0;
    this.camY = 6;
    this.peeked = new Set(); // curtains stay open once you have looked, undo or not
    this.tapped = null;
    this.head();
    this.raise(true);
    this.warm = o.endless ? ['hourglass', 'ladder', 'lunch'] : [...new Set(this.L.shelves.filter(Boolean).flat())];
    this.intro();
  }
  get L() { return this.g.L; }
  // ---------- the set ----------
  ground() {
    const R = this.R, gr = new Kit();
    gr.lathe([[8, -2.6], [10.6, -.9], [10.8, -.4], [10.3, 0], [0, 0]], R.land, { seg: 34 });
    gr.lathe([[7.4, -3.6], [8.4, -2.2]], R.side, { seg: 34 });
    this.scene.add(gr.mesh(toy(), { cast: false }));
    for (const [x, z, i, s] of [[-6.5, -4, 0, 2.2], [6.8, -3.5, 0, 1.8], [-5.2, 3.6, 1, 1.4], [5.6, 4, 2, 1.8], [-1, 5, 2, 1.6]]) {
      const m = new T.Mesh(scenery(this.o.region ?? 0, i), toy());
      m.position.set(x, 0, z);
      m.scale.setScalar(s);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
    }
  }
  cast() {
    const sc = this.scene, thing = f => { const k = new Kit(); f(k); return new Crowd(sc, k.geo(), 10); }, one = (geo, n = 10) => new Crowd(sc, geo, n);
    this.hero = one(doll('hero', false), 1);
    this.foes = Object.fromEntries(LOOKS.map(k => [k, one(husk(k, false), 14)]));
    this.boss = one(bossGeo((this.o.boss ?? this.o.region ?? 0) % 5), 1);
    this.things = Object.fromEntries(Object.entries(THINGS).map(([k, f]) => [k, thing(f)]));
    this.dress = { chain: one(chainGeo()), curtain: one(curtainGeo(), 20), rail: one(railGeo()), doorman: one(doormanGeo()), rope: one(ropeGeo()), tag: one(tagGeo()), frame: new Crowd(sc, frameGeo(), 14, { cast: false, mat: { glow: 1.15 } }), umbrella: one(toyItem('umbrella'), 1) };
    this.crowds = [this.hero, this.boss, ...Object.values(this.foes), ...Object.values(this.things), ...Object.values(this.dress)];
  }
  // ---------- counters, buttons and the line about the star ----------
  head() {
    const h = this.hud(), end = this.o.endless;
    h.box.classList.add('tw');
    h.pill('n', 'number', '');
    if (end) h.pill('l', 'heart', '');
    h.pill('t', 'tower', '');
    h.gap();
    h.btn('undo', 'Undo', () => this.undo());
    if (end) h.btn('bolt', 'Back stairs', () => this.stairs()); else h.btn('hint', 'Hint', () => this.hint());
    this.pauseBtn();
    const box = h.goal('<div class="tgoals"><button class="stargoal on"></button><button class="stargoal clean on"></button></div><div class="versus"><i></i><b></b><u></u></div><div class="room3"></div>');
    [this.sg, this.cl] = box.querySelectorAll('.stargoal');
    [, this.vs, this.r3] = box.children;
    this.sg.onclick = () => { sfx('tap'); toast(this.goalText(), 4600); };
    // The very first tower keeps to one star at a time. After that both are on show from the start.
    this.cl.hidden = end || !this.L.tier;
    this.cl.innerHTML = `${g('star', 18)}<span>No falls, no hints</span>`;
    this.cl.onclick = () => { sfx('tap'); toast('A star for no falls and no hints. Undo is free and costs nothing.', 4600); };
    this.shelf = el('div', 'trelics live');
    root.append(this.shelf);
  }
  goalText() {
    const G = this.g, L = this.L;
    if (this.o.endless) return G.T.toll ? `This tower lets you out with ${full(G.T.toll)}. The most it can give you is ${full(L.best)}.` : 'End up with more than he has.';
    return `${L.boss ? 'Reach the last room' : 'Finish'} with ${full(L.goal)} or more for a star. The most possible here is ${full(L.best)}.`;
  }
  goalLine() {
    const G = this.g, L = this.L, t = this.o.endless ? (G.T.toll ? `Leave with <b>${full(G.T.toll)}</b>` : 'Leave <b>bigger than him</b>') : `${L.boss ? 'Reach the top' : 'Finish'} with <b>${full(L.goal)}</b>`;
    if (this.goalWas !== t) { this.goalWas = t; this.sg.innerHTML = `${g(this.o.endless ? 'tower' : 'star', 18)}<span>${t}</span>`; }
  }
  // The star for a clean climb: struck through the moment it is gone, and said out loud once.
  clean(aloud) {
    const ok = this.o.endless || this.g.result().clean;
    if (ok === this.cleanWas) return;
    if (!ok && aloud) this.calm(() => { this.unlesson(); toast('That fall costs the star for no falls. Nothing else is lost.', 4200); });
    this.cleanWas = ok;
    this.cl.classList.toggle('lost', !ok);
  }
  relics() {
    const s = this.g.st, key = s.rel + ':' + s.used;
    if (this.relicsWere === key) return;
    this.relicsWere = key;
    this.shelf.innerHTML = '';
    for (const id of RELICS) if (s.rel & REL[id]) {
      const b = el('button', 'on' + (spent(s, id) && id !== 'gong' ? ' spent' : ''), toyPic(id));
      b.setAttribute('aria-label', RELIC[id][0]);
      b.onclick = () => { sfx('tap'); toast(`<b>${RELIC[id][0]}.</b> ${RELIC[id][1]}${spent(s, id) && id !== 'gong' ? ' Used.' : ''}`, 3600); };
      this.shelf.append(b);
    }
  }
  intro() {
    const o = this.o, L = this.L;
    if (o.endless) this.brief('Endless climb', 'Three falls and you are out');
    else if (this.T.duel) this.enterHim(1.4);
    else this.brief(o.name || 'The Tower', L.boss ? `${this.him} has ${full(L.boss)}` : `${this.him} is in the last one`);
    if (!S.seen.tower) { this.h.hint('Tap a room. Only fight numbers smaller than yours.'); this.h.he.classList.add('low'); }
  }
  get him() { return HIM[(this.o.boss ?? this.o.region ?? 0) % 5][0]; }
  enterHim(wait = 0) {
    if (this.met) return;
    this.met = true;
    this.metAt = this.time + wait;
    const i = (this.o.boss ?? this.o.region ?? 0) % 5, [name, line] = HIM[i];
    theme('duel');
    setTimeout(() => { if (this.dead) return; if (!window.__bot) bossCard({ img: 'por_boss_' + (i + 1), name, line, ms: 2500 }); sfx('boss_roar'); setTimeout(() => !this.dead && say('ann_32'), 1500); }, wait * 1000);
  }
  // ---------- building what the rules say is there ----------
  get at() { return (this.g.built || 0) + ':' + this.g.ti; }
  raise(drop) {
    const G = this.g;
    this.clearRooms();
    this.stood = this.at;
    this.T = G.atBoss ? null : G.T;
    this.s = undefined;
    this.st = G.st;
    this.E.on = G.atBoss || !!this.T.duel;
    this.E.gone = false;
    this.rest = this.alone = null;
    if (this.E.on) Object.assign(this.E, { x: TX, z: .1, r: -.45, roll: 0, sq: 1, vy: 0 });
    this.numE = this.shownE = G.atBoss ? this.L.boss : G.st.m;
    if (G.atBoss) {
      this.hall = new T.Mesh(hallGeo(), toy());
      this.hall.position.set(TX, drop ? 12 : 0, 0);
      this.hall.castShadow = this.hall.receiveShadow = true;
      this.scene.add(this.hall);
      this.rh = 2.3;
      this.E.y = drop ? 12.6 : .6;
    } else {
      const n = this.T.rooms.length;
      this.rh = clamp(14.6 / Math.max(n, 5), 1.72, 2.35);
      this.T.rooms.forEach((r, i) => {
        const o = { i, r, paper: PAPERS[(i * 3 + G.ti * 2 + (G.wave || 0)) % 8], look: this.lookOf(r, i), where: 'there', x: TX, y: i * this.rh, vy: 0, t: 1, open: 0 };
        if (drop) o.y += 3.5 + i * 1.6;
        o.m = this.addRoom(roomGeo(o.paper, 0, i + G.ti));
        this.rooms.push(o);
      });
      if (drop) this.E.y = n * this.rh + 14;
    }
    this.place(!drop);
    this.fit();
  }
  lookOf(r, i) { return { thief: 'thief', grow: 'tall', twin: 'runner' }[r.k] || ['grunt', 'brute', 'shield', 'grunt'][(r.n * 7 + i) % 4]; }
  addRoom(geo) {
    const m = new T.Mesh(geo, toy());
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }
  clearRooms() {
    for (const r of this.rooms) for (const m of [r.m, r.gm]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    this.rooms = [];
    if (this.hall) { this.scene.remove(this.hall); this.hall.geometry.dispose(); this.hall = null; }
  }
  // Put every room where the state says it is: theirs, yours, or gone. now = without flying there.
  place(now) {
    if (this.g.atBoss) return;
    const mine = this.g.mine;
    for (const r of this.rooms) {
      const k = mine.indexOf(r.i), w = k >= 0 ? 'mine' : this.g.st.mask >> r.i & 1 ? 'gone' : 'there';
      r.k = k;
      if (r.where !== w) this.move(r, w, now);
    }
    this.fit();
  }
  move(r, w, now) {
    if (r.where === 'gone') { r.x = TX; r.pop = now ? 1 : 0; }
    else if (!now && w !== 'gone') { r.t = 0; r.x0 = r.x; r.y0 = r.y; }
    r.where = w;
    r.out = false;
    r.vy = 0;
    if (w === 'mine' && !r.gm) r.gm = this.addRoom(roomGeo(r.paper, 1, r.i + this.g.ti));
    if (now) r.t = 1;
  }
  get there() { return this.rooms.filter(r => r.where === 'there'); }
  get mineN() { return this.rooms.reduce((a, r) => a + (r.where === 'mine'), 0); }
  // Where you stand when nothing is happening: on top of your own tower.
  stand() { return this.mineN * this.rh + .02; }
  fit() {
    const left = this.there.length * this.rh + (this.E.on && !this.hall ? 2.2 + 1.6 * this.tall(this.numE) : .4), mine = this.stand() + 1.3 + 1.5 * this.tall(this.num), h = Math.max(left, mine, this.hall ? 10.5 : 8);
    this.wantD = clamp(h / .45, 31, 47); // never so close that a tower is cut off at the side
    this.wantY = h * .5 - this.wantD * .035; // a little high in the picture: the ground below is where the words go
  }
  // ---------- taps ----------
  roomAt(px, py) {
    const v = new T.Vector3(), at = (x, y) => { v.set(x, y, D / 2).project(this.camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; };
    if (this.g.atBoss) { const a = at(TX - RW / 2 - .4, 5.4), b = at(TX + RW / 2 + .6, -.4); return px > a[0] && px < b[0] && py > a[1] && py < b[1] ? { hall: 1 } : null; }
    let best = null, d0 = 1e9;
    for (const r of this.there) {
      const a = at(TX - RW / 2, r.y + this.rh), b = at(TX + RW / 2, r.y), h = b[1] - a[1];
      if (px < a[0] - .12 || px > b[0] + .08 || py < a[1] - h * .35 || py > b[1] + h * .15) continue;
      const d = Math.abs(py - (a[1] + b[1]) / 2);
      if (d < d0) { d0 = d; best = r; }
    }
    return best;
  }
  tap(r) {
    if (this.rest) {
      const list = this.rest;
      this.rest = null;
      this.h.hint('');
      this.script = this.sweep(list);
      return;
    }
    const G = this.g, res = G.try(r.hall ? 0 : r.i, this.peeked.has(this.at + ':' + r.i));
    this.hint1 = null;
    if (this.lessonAt && (!this.lessonK || this.time - this.lessonAt > 1.6)) this.unlesson();
    if (res.r === 'no') return;
    if (res.r === 'warn') return this.warn(r, res.v);
    const T1 = { locked: 'Locked. The key is in this tower.', toobig: 'You are too big for the doorman. He wanted you under ' + full(r.r?.lim || 0) + '.', heavy: 'You cannot spare that much yet.' }[res.r];
    if (T1) { toast(T1); sfx('jar_crack'); this.shake.add(.1); r.no = .4; return; }
    if (!S.seen.tower) { S.seen.tower = 1; this.h.hint(''); }
    this.script = r.hall ? this.last(res) : this.go(r, res);
  }
  // A first tap on somebody too big: he shakes his head, his number swells, and nothing is lost.
  warn(r, v) {
    const n = this.g.st.n, cost = this.o.endless ? 'A fall costs one of your three.' : this.L.tier && this.g.result().clean ? 'A fall costs a star.' : 'You would fall.';
    if (r.hall) this.E.no = .7; else r.no = r.big = .7;
    sfx('jar_crack');
    this.shake.add(.15);
    this.tell(v === n ? `Both ${full(n)}: a tie is no win.<br>${cost}` : `${full(v)} is too big for your ${full(n)}.<br>${cost}`);
  }
  // Somebody tapped him. He has an answer.
  poke() {
    this.E.no = .5;
    sfx('boss_step', { vol: .5 });
    this.tell(this.g.st.n > this.g.st.m ? 'Not yet. You are bigger, but he only fights once the rooms are gone.' : 'Not yet. He fights once the rooms are gone. Be bigger by then.');
  }
  onHim(px, py) {
    const E = this.E;
    if (!E.on || E.gone || this.g.atBoss || !this.T?.duel) return false;
    const v = new T.Vector3(), at = (x, y) => { v.set(x, y, E.z).project(this.camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; }, a = at(E.x - 1.3, E.y + 1.5 * this.tall(this.numE) + 1.2), b = at(E.x + 1.3, E.y + .25);
    return px > a[0] && px < b[0] && py > a[1] && py < b[1];
  }
  // Nobody left to race and nothing left to get wrong: one tap brings home all the rest.
  *sweep(list) {
    this.rush = 2.2;
    for (const i of list) {
      const res = this.g.try(i);
      if (res.r !== 'ok') break;
      yield* this.go(this.rooms[i], res);
    }
    this.rush = 0;
  }
  // Say so when he has nothing left to take, and then do not make anybody wait.
  free() {
    const G = this.g, was = this.alone;
    this.alone = G.alone && !G.stuck();
    this.rest = this.alone ? G.rest() : null;
    if (this.rest) {
      this.unlesson();
      this.h.hint('Nothing left for him.<br>Tap to take the rest');
      this.h.he.className = 'hint live low strike rest';
    } else if (this.alone && !was) this.tell('Nothing left that he can take. The rest is yours alone.');
  }
  undo() {
    if (this.script || this.ended || this.g.offer) return;
    if (!this.g.undo()) { toast(this.g.deaths && !this.o.endless ? 'Nothing to undo. A fall takes nothing but the star.' : 'Nothing to undo.'); return; }
    if (this.rest || this.lessonAt && !this.lessonK) { this.lessonAt = 0; this.h.hint(''); }
    sfx('rewind', { vol: .6 });
    this.hush();
    this.stuckShown = false;
    this.st = this.g.st;
    this.num = this.g.st.n;
    if (this.stood !== this.at) { // back into the tower below, so its keepsake goes too
      const m = this.trophies.pop();
      if (m) { this.scene.remove(m); m.geometry.dispose(); }
      this.raise(false);
    } else this.place(false);
    this.numE = this.g.atBoss ? this.L.boss : this.g.st.m;
    Object.assign(this.H, { roll: 0, x: MX, z: .3, sq: 1, r: .5, flat: 0 });
    Object.assign(this.E, { x: TX, z: .1, r: -.45, roll: 0, gone: false, sq: 1, laugh: 0 });
    this.mark();
    this.free();
  }
  hint() {
    if (this.script || this.ended || this.g.offer) return;
    if (!this.warned && this.g.result().clean && !this.g.atBoss && !this.g.stuck()) { // it costs something, so say so before, not after
      this.warned = true;
      toast('A hint costs the star for no hints. Tap again if you want it.', 4200);
      return;
    }
    const i = this.g.hint();
    if (i === -1) { toast(this.g.atBoss ? 'Just you and him. Tap him.' : 'Undo first.'); return; }
    if (i === -2) { toast('Stuck from here. Undo a step or two.'); return; }
    this.hint1 = i;
    this.hintT = 3;
    this.clean();
    sfx('gate_good');
  }
  // Big words use the same open ground as a line of explanation. So the line goes when they come, and a new one waits for them.
  get loud() { return !!root.querySelector('.callout,.big'); }
  calm(f) { if (this.loud) this.later = f; else f(); }
  shout(...a) { this.unlesson(); callout(...a); }
  hush() { root.querySelectorAll('.toast').forEach(e => e.remove()); } // advice about a moment that has passed
  stairs() { if (!this.script && !this.ended && !this.g.offer) { this.g.stairs(); this.asked = null; } }
  // ---------- what happens, told as a little film ----------
  /* A script is a generator that yields [seconds, u => ...] steps, u running from 0 to 1. Leftover time goes into the next step,
     so nothing here depends on the frame rate. */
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
  *hop(x, y, z, d = .26, up = 1.2) {
    const H = this.H, x0 = H.x, y0 = H.y, z0 = H.z;
    yield [.08, u => { H.sq = 1 - .22 * u; }];
    yield [d, u => { const e = ease(u); H.x = lerp(x0, x, e); H.y = lerp(y0, y, e) + Math.sin(u * PI) * up; H.z = lerp(z0, z, e); H.sq = 1 + .16 * Math.sin(u * PI); H.lean = .3 * Math.sin(u * PI); }];
    H.sq = 1;
    H.lean = 0;
  }
  *go(r, res) {
    const H = this.H, y = r.y + .1, th = res.stolen > 0 && this.rooms.find(q => q.r.k === 'thief' && q.where === 'there' && q !== r);
    this.bag = th ? { i: th.i, v: value(this.T, res.was, th.i) } : null; // what the thief shows until your coins get to him
    sfx('tap');
    this.busy = r;
    H.r = .9;
    yield* this.hop(TX - .95, y, .75, .25, 1.2 + Math.abs(y - H.y) * .1);
    if (res.r === 'die') { yield* this.tooBig(r, res); return; }
    if (isFight(r.r)) yield* this.fight(r, res); else yield* this.use(r, res);
    this.st = res.after;
    r.out = true;
    yield [.13];
    // The room comes home with you.
    if (r.r.k !== 'chest') {
      this.move(r, 'mine');
      r.k = this.mineN - 1;
      sfx('snap', { vol: .8 });
    } else this.crumble(r, C.gold);
    for (const j of res.gone) this.crumble(this.rooms[j], C.wood);
    this.fit();
    this.busy = null;
    const x0 = H.x, y0 = H.y, z0 = H.z, y1 = this.stand();
    yield [.32, u => { const e = ease(u); H.x = lerp(x0, MX, e); H.y = lerp(y0, y1, e) + Math.sin(u * PI) * .9; H.z = lerp(z0, .3, e); H.r = lerp(.9, .5, e); }];
    if (res.stolen > 0) yield* this.steal(res);
    if (this.photoed && this.L.tier) this.lesson('photo', PHOTO);
    this.photoed = false;
    if (res.took >= 0) yield* this.his(res);
    if (res.duel) { this.rush = 0; yield* this.duel(res); }
    if (res.next) yield* this.onward(res);
    if (this.g.over && !res.duel) this.leave();
  }
  *fight(r, res) {
    const H = this.H, b = this.bits, X = TX + .35, Y = r.y + this.rh * .4, n0 = res.was.n;
    if (res.saved) { this.brolly = 1; sfx('popup'); say('ann_30'); yield [.22]; }
    if (res.photo && !this.rush) { // so close that it needs a second look
      this.slow = .5;
      this.punch(.8);
      this.close = { r, a: n0, b: res.v, u: 0 };
      sfx('clash');
      yield [.2, u => { H.x = TX - .95 + Math.sin(u * 40) * .03 + u * .25; this.close.u = u; this.shake.add(.012); }];
      this.close = null;
      sfx('photo');
      look.flash = .55;
    }
    if (!this.rush) this.stop(res.photo ? .09 : .05);
    sfx('sword', { vol: .9 });
    sfx('husk_pop');
    b.burst(X, Y, .6, r.r.k === 'grow' ? 0x5d8f3c : C.plum, 20, { v: 5, floor: r.y + .1 });
    this.shake.add(res.photo ? .5 : .25);
    this.punch(.25);
    // Out he goes, off the side of the tower.
    this.fly.push({ kind: r.look, c: this.dye(r), x: X, y: r.y + .2, z: .4, vx: 5.5, vy: 7, vz: 4, r: -.7, roll: 0, s: this.foeSize(r), t: 0 });
    r.out = true;
    this.gain(res);
    if (res.photo) {
      const more = res.photo > 1;
      this.shout(more ? `Photo finish ×${res.photo}` : 'Photo finish', `${res.by > 0 ? 'by ' + full(res.by) : 'and you were smaller'} · +${res.coins} coins`, 'prize');
      if (more) sfx('streak', { rate: 1 + res.photo * .1 });
      b.burst(H.x, H.y + 1, 1, C.gold, 8 + res.photo * 4, { v: 4, up: 7 });
      sfx('coin');
      say('ann_22', .6);
      this.photoed = true; // explained once you have landed
    } else if (res.saved) this.shout('Umbrella', 'You were supposed to lose that one', 'prize');
    yield [.1, u => { H.x = TX - .95 + .3 * Math.sin(u * PI); }];
    this.brolly = 0;
  }
  *use(r, res) {
    const b = this.bits, X = TX + .45, Y = r.y + this.rh * .4, k = r.r.k;
    r.out = true;
    if (k === 'div') { sfx('gate_bad'); this.shake.add(.35); this.hurtFx = .6; b.burst(X, Y, .5, C.stone, 14, { v: 4 }); }
    else if (k === 'bomb') { sfx('shot_mortar'); sfx('boom_small'); b.burst(X, Y, .5, 0xffa04d, 50, { v: 9, glow: .7 }); this.shake.add(.8); this.punch(.7); look.flash = .35; }
    else if (k === 'chest') { sfx('jar_burst'); sfx('coin'); b.burst(X, Y, .8, C.gold, 34, { v: 5, up: 8, glow: .3 }); this.shout(`+${res.coins} coins`, 'and none of it is a number', 'prize'); }
    else if (k === 'key') { sfx('confirm'); b.burst(X, Y, .5, C.gold, 14, { v: 4 }); }
    else { sfx(k === 'mul' || k === 'door' ? 'sword' : 'gate_good', { vol: .8 }); b.burst(X, Y, .5, k === 'add' ? 0x5fd1a8 : C.glass, 22, { v: 5, glow: .4 }); if (k !== 'add') { look.flash = .18; this.punch(.35); } }
    if (k === 'door') { this.fly.push({ kind: 'doorman', c: 0xffffff, x: X, y: r.y + .1, z: .4, vx: 3, vy: 5, vz: 3, r: -.6, roll: 0, s: 1.15 * this.rh / 2.2, t: 0 }); if (r.r.lim - res.was.n <= Math.max(1, r.r.lim / 10)) this.shout('Just in time', `${full(r.r.lim - res.was.n)} under`, 'prize'); }
    this.gain(res);
    yield [.1];
  }
  // Your number changes, and so do you.
  gain(res) {
    const d = res.d, H = this.H;
    this.num = res.was.n + d;
    if (!d) return;
    this.labels.pop((d > 0 ? '+' : '') + num(d), H.x + 1.1, H.y + this.rh * .8, 1.4, d > 0 ? COL.good : COL.bad, 1.05 * fit(d), { life: 1.1, jit: 0 });
    if (doubles(this.T, res.was)) this.shout('Room 3', 'counts double', 'prize');
    H.puff = d > 0 ? Math.min(1, .35 + d / Math.max(1, res.was.n) * .5) : -.5;
    sfx(d > res.was.n * .8 ? 'number_big' : 'number_up', { rate: .9 + Math.min(.6, this.mineN * .08), vary: 0 });
  }
  *tooBig(r, res) {
    const H = this.H, x0 = H.x, y0 = H.y, y1 = this.stand();
    sfx('boss_step');
    sfx('hurt');
    this.shake.add(.6);
    this.hurtFx = 1;
    look.flash = .2;
    this.stop(.06);
    r.smug = 1;
    this.bits.burst(H.x, r.y + this.rh * .4, .8, C.gold, 22, { v: 6, floor: r.y + .1 });
    this.labels.pop('Too big', TX, r.y + this.rh, 1, COL.bad, .8, { life: 1.3, jit: 0 });
    yield [.6, u => { H.x = lerp(x0, MX, u); H.y = lerp(y0, y1, u) + Math.sin(u * PI) * 2.2; H.z = lerp(.75, .3, u); H.roll = u * PI * 4; }];
    H.roll = 0;
    r.smug = 0;
    this.busy = null;
    H.sq = .6;
    yield [.18, u => { H.sq = .6 + .4 * u; }];
    if (this.o.endless) this.shout(this.g.lives > 0 ? `${this.g.lives} left` : 'That was three', '', 'bad'); else this.clean(true);
    if (this.g.over) this.leave();
  }
  crumble(r, c) {
    if (!r || r.where !== 'there') return;
    r.where = 'gone';
    this.bits.burst(TX, r.y + 1, .5, c, 26, { v: 7 });
    if (isFight(r.r) && !r.out) this.fly.push({ kind: r.look, c: this.dye(r), x: TX + .4, y: r.y + .2, z: .4, vx: 4, vy: 8, vz: 4, r: 0, roll: 0, s: this.foeSize(r), t: 0 });
    r.out = true;
  }
  // The thief helps himself: the number leaves yours, crosses over with a few coins, and is added to his.
  *steal(res) {
    const i = this.bag?.i, th = this.rooms[i];
    if (!th || th.where !== 'there') { this.bag = null; this.num = res.after.n; return; }
    const H = this.H, x0 = H.x + .3, y0 = H.y + 1.36 * this.tall(this.num) + .5;
    sfx('coin_spend', { vol: .6 });
    this.num = res.after.n;
    H.puff = -.35;
    yield [.5, u => { const v = ease(u), y1 = th.y + this.rh * .62; this.loot = [0, .07, .14, .21].map((q, k) => { const w = clamp(v * 1.21 - q, 0, 1); return [lerp(x0, TX - .7, w), lerp(y0, y1, w) + Math.sin(w * PI) * 1.5 - (k ? .35 : 0), 1.6]; }); this.loot.n = res.stolen; }];
    this.loot = this.bag = null;
    th.puff = 1.6;
    sfx('coin', { rate: .7 });
    this.labels.pop('+' + num(th.r.g), TX - .1, th.y + this.rh * .8, 1.6, COL.bad, .9, { life: 1, jit: 0 });
    this.lesson('robbed', ROBBED(num(th.r.g)));
  }
  // His move: off the roof, through the front of the room he told you about, and back up.
  *his(res) {
    const E = this.E, r = this.rooms[res.took], x0 = E.x, y0 = E.y;
    yield [.08, u => { E.sq = 1 - .25 * u; }];
    yield [.2, u => { const e = ease(u); E.x = lerp(x0, TX + .5, e); E.y = lerp(y0, r.y + .1, e) + Math.sin(u * PI) * .8; E.z = .1 + Math.sin(u * PI * .5) * 1.5; E.sq = 1 + .12 * Math.sin(u * PI); }];
    sfx('boss_step');
    sfx('hit_wood');
    this.shake.add(.42);
    this.stop(.04);
    this.bits.burst(TX, r.y + 1, .9, HIS, 22, { v: 7 });
    this.labels.pop('+' + num(res.tookD), TX + .3, r.y + this.rh * .7, 1.8, HIS, 1 * fit(res.tookD), { life: 1, jit: 0 });
    this.numE = res.after.m;
    E.puff = .8;
    this.crumble(r, 0x7a2e57);
    this.fit();
    const y1 = this.there.length * this.rh;
    yield [.22, u => { const e = ease(u); E.x = lerp(TX + .5, TX, e); E.y = lerp(r.y + .1, y1, e) + Math.sin(u * PI) * 1; E.z = lerp(1.6, .1, e); }];
    E.vy = 0;
  }
  // ---------- you and him ----------
  *square() { // both come down to the ground
    const E = this.E, H = this.H, ex = E.x, ey = E.y;
    for (const r of this.there) this.crumble(r, C.wood);
    this.wantD = 28;
    this.wantY = 4.6;
    this.hush();
    root.querySelectorAll('.big,.callout').forEach(e => e.remove());
    drive(1);
    H.r = 1.35;
    E.r = -1.35;
    const x0 = H.x, y0 = H.y;
    yield [.42, u => { const e = ease(u); H.x = lerp(x0, -2.4, e); H.z = lerp(.3, 1.9, e); H.y = lerp(y0, 0, e) + Math.sin(u * PI) * 1.1; E.x = lerp(ex, 2.1, e); E.y = lerp(ey, 0, e) + Math.sin(u * PI) * .8; E.z = lerp(.1, 1.9, e); }];
    sfx('boss_step');
    this.shake.add(.4);
    E.y = H.y = 0;
    this.face = true;
    yield [.4, u => { H.sq = E.sq = 1 - .16 * u; }];
  }
  /* The last blow is yours to start. Nothing is decided here any more, the numbers are what they are, so it does not pretend to
     be: one tap, whenever you are ready. It gets louder and closer while you wait, and goes by itself in the end.
     ready = no tap to wait for: you have just tapped him, or he is the bigger one and it is his blow. */
  *dare(ready) {
    const H = this.H, E = this.E, x0 = H.x, e0 = E.x;
    this.struck = !!window.__bot;
    this.daring = this.time;
    this.unlesson();
    if (!window.__bot && !ready) { this.h.hint('Tap to strike'); this.h.he.className = 'hint live low strike'; }
    for (let t = 0, beat = 0; !this.struck && t < (ready ? 1.1 : 9); t += .04) {
      yield [.04];
      const p = t / .62 % 1, pull = Math.min(1, t / 1.2);
      if (t / .62 >= beat) { beat++; sfx('boss_step', { vol: .25 + Math.min(.45, t * .12) }); this.shake.add(.05 + Math.min(.12, t * .02)); }
      H.sq = 1 - .1 * Math.exp(-p * 5) - .06 * pull;
      E.sq = 1 - .1 * Math.exp(-p * 5) - .06 * pull;
      H.x = x0 - .25 * pull;
      E.x = e0 + .25 * pull;
      H.lean = E.lean = -.16 * pull;
      this.wantD = 28 - Math.min(2.5, t);
    }
    this.h.hint('');
    this.daring = 0;
    this.wantD = 25.5;
    sfx('popup');
    const x1 = H.x, e1 = E.x;
    yield [.24, u => { const e = ease(u); H.x = x1 - .5 * e; E.x = e1 + .3 * e; H.lean = E.lean = -.16 - .3 * e; H.sq = E.sq = .9 - .16 * e; }];
  }
  *clash(win, margin, tight) {
    const E = this.E, H = this.H, lean = clamp(margin / Math.max(1, this.num), -.5, .5);
    for (let i = 0; i < 3; i++) {
      const a = H.x, b = E.x, m = i * lean * .9;
      yield [.15, u => { H.x = lerp(a, m - .75, u * u); E.x = lerp(b, m + .85, u * u); H.lean = E.lean = .35 * u; H.sq = E.sq = 1.08; }];
      sfx('clash', { rate: 1 + i * .16, vary: 0 });
      this.stop(.07 + i * .02);
      this.shake.add(.35 + i * .12);
      this.punch(.4);
      this.bits.burst(m, 1.3, 2, i % 2 ? HIS : C.gold, 16, { v: 7, up: 5, glow: .5 });
      if (i < 2) yield [.16, u => { H.x = lerp(m - .75, m - 1.7, ease(u)); E.x = lerp(m + .85, m + 1.8, ease(u)); H.lean = E.lean = .35 - .55 * u; }];
      else { this.slow = tight ? 1.1 : .5; yield [tight ? .34 : .16, u => { H.x = m - .75 + Math.sin(u * 60) * .05; E.x = m + .85 + Math.sin(u * 60 + 1) * .05; }]; }
    }
    H.lean = E.lean = 0;
  }
  *beatHim(res) {
    const E = this.E, H = this.H;
    sfx('sword');
    sfx('husk_pop');
    sfx('jar_burst');
    sfx('boom_small');
    look.flash = .8;
    this.stop(.2);
    this.punch(1);
    this.shake.add(1.3);
    this.rings.add(E.x, E.z, 5, 0xffffff, .6, .05);
    this.bits.burst(E.x, 1.4, 1.6, HIS, 80, { v: 11, up: 9 });
    this.slow = .45;
    if (res.photo2) { sfx('photo'); this.shout('Photo finish', `by ${full(res.margin)}`, 'huge'); say('ann_22'); }
    const x0 = E.x;
    H.puff = 1.4;
    yield [.75, u => { E.x = lerp(x0, 8.5, u); E.z = lerp(1.9, -7, u); E.y = Math.sin(Math.min(1, u * 1.1) * PI) * 6 - u * 3.4; E.roll = -u * PI * 5; }];
    E.gone = true;
    sfx('splash');
    this.bits.burst(8.5, -3, -7, 0xdff8ff, 40, { v: 5, up: 12, floor: -3.4 });
    this.rings.add(8.5, -7, 3, 0xffffff, 1, -3.3);
  }
  *losesTo(res) {
    const H = this.H, E = this.E, x0 = H.x;
    sfx('hurt');
    sfx('boss_roar');
    this.shake.add(.9);
    this.hurtFx = 1;
    this.bits.burst(H.x, 1, 1.9, C.gold, 40, { v: 8, up: 6 });
    yield [.55, u => { H.x = lerp(x0, -2.6, u); H.y = Math.sin(u * PI) * 2.4; H.roll = u * PI * 2.5; }];
    H.roll = PI * .5;
    H.y = .3;
    E.laugh = 1;
    this.face = false;
    yield [.2];
  }
  *duel(res) {
    const last = this.g.over > 0, G = this.g;
    if (!last && res.duel === 'win') { // not the top yet: a nod, and he is off up the next one
      const E = this.E, H = this.H, y0 = E.y;
      this.shout('Bigger', `${full(this.num)} against ${full(this.numE)}`, res.photo2 ? 'prize' : '');
      sfx('confirm');
      yield [.5, u => { E.y = y0 + u * u * 16; E.sq = 1 + .3 * u; H.sq = 1 + Math.abs(Math.sin(u * PI * 2)) * .1; }];
      E.gone = true;
      return;
    }
    yield* this.square();
    yield* this.dare(res.duel !== 'win');
    yield* this.clash(res.duel === 'win', res.margin, res.photo2);
    if (res.duel === 'win') { yield* this.beatHim(res); this.triumph(res); return; }
    yield* this.losesTo(res);
    this.shout(res.margin ? `Short by ${full(1 - res.margin)}` : 'A tie is his', 'Undo is free', 'bad');
    this.clean(true);
    if (G.over) this.leave();
  }
  // The single check at the top of the first two towers.
  *last(res) {
    this.busy = null;
    yield* this.square();
    yield* this.dare(true);
    yield* this.clash(res.r === 'win', res.margin, res.photo2);
    if (res.r === 'win') { yield* this.beatHim(res); this.triumph(res); return; }
    yield* this.losesTo(res);
    const H = this.H, E = this.E, hx = H.x, ex = E.x;
    toast(`He has ${full(this.L.boss)}. Undo, and leave a tower with more.`, 4600);
    yield [.5];
    E.laugh = 0;
    yield [.35, u => { const e = ease(u); H.roll = PI * .5 * (1 - e); H.x = lerp(hx, MX, e); H.y = .3 * (1 - e); H.z = lerp(1.9, .3, e); E.x = lerp(ex, TX, e); E.z = lerp(1.9, .1, e); E.y = .6 * e; }];
    H.r = .5;
    E.r = -.45;
    this.fit();
  }
  triumph(res) {
    const G = this.g, n = this.num, star = !this.o.endless && G.result().crit[2][1];
    this.won = true;
    this.face = false;
    this.H.r = .3;
    big('Bigger', star ? `${full(n)} · star` : full(n));
    sfx('jar_burst');
    for (let i = 0; i < 4; i++) this.bits.burst(-2 + i * 1.4, 4.5, 2, [C.gold, C.teal, C.red, C.lilac][i], 18, { v: 4, up: 5, life: 1.4 });
    if (star) sfx('star');
    this.finish(G.result(), 2.4);
  }
  leave() { if (!this.ended) { this.finish(this.g.result(), 1.3); } }
  // ---------- on to the next one ----------
  *onward(res) {
    const G = this.g, H = this.H, papers = this.rooms.filter(r => r.where === 'mine').sort((a, b) => a.k - b.k).map(r => r.paper), y0 = H.y;
    G.settle();
    this.hush();
    sfx('confirm');
    this.bits.burst(MX, 1, .6, C.gold, 30, { v: 6 });
    if (G.wave) this.shout(`${G.wave} up`, '', 'prize');
    // What you built shrinks into a keepsake at the back of the island.
    const n = this.trophies.length % 4, tx = [-6.4, -4.4, -2.2, 0][n], tz = -6.4;
    yield [.3, u => { const e = u * u; for (const r of this.rooms) if (r.where === 'mine') { r.squash = 1 - .8 * e; r.shift = e; } H.y = y0 * (1 - e) + Math.sin(u * PI) * .8; }];
    if (papers.length) {
      const m = new T.Mesh(trophyGeo(papers), toy());
      m.position.set(tx, 0, tz);
      m.castShadow = true;
      this.scene.add(m);
      this.trophies.push(m);
      while (this.trophies.length > 4) { const q = this.trophies.shift(); this.scene.remove(q); q.geometry.dispose(); }
      sfx('snap');
    }
    H.y = 0;
    if (this.o.endless && G.offer) { this.clearRooms(); this.E.on = false; yield [.5]; return; } // the next one is built once you have chosen
    this.num = G.st.n;
    this.raise(true);
    if (!G.offer) this.name(G); // otherwise once the cards are out of the way
    yield [G.offer ? 1.3 : .75];
  }
  // Say which tower this is.
  name(G) {
    if (this.o.endless) this.shownN = this.num;
    if (G.atBoss) { big('The top floor', 'He has ' + full(this.L.boss)); sfx('boss_roar'); theme('duel'); }
    else if (this.T.duel && !this.o.endless && G.ti === this.L.towers.length - 1) this.enterHim(.5);
    else if (this.o.endless) { const t = this.T.twist && TWISTS.tower[this.T.twist]; big(this.T.duel ? 'He is here' : `Tower ${G.wave + 1}`, t ? t[0] : this.T.duel ? 'Be bigger at the end' : ''); if (this.T.duel) theme('duel'); }
    else big('Next tower', `${G.ti + 1} of ${this.L.towers.length}`);
  }
  after() {
    const G = this.g;
    if (this.ended || this.won) return;
    if (G.offer) return;
    this.st = G.st;
    this.num = G.st.n;
    this.numE = G.atBoss ? this.L.boss : G.st.m;
    this.mark(true);
    this.free();
    drive(this.T?.duel ? .4 + .6 * clamp(1 - Math.abs(Math.log(Math.max(1, G.st.n) / Math.max(1, G.st.m)))) : clamp(G.ti / this.L.towers.length) * .5);
  }
  // Tell the truth about where this is going, once per wrong turn.
  mark(aloud) {
    const G = this.g, L = this.L, rc = G.reach(), end = this.o.endless;
    this.goalLine();
    const lost = end ? G.stuck() : rc < L.goal;
    this.sg.classList.toggle('lost', lost);
    if (aloud && (G.stuck() ? !this.stuckShown && !G.beaten : lost && !this.starLost && !end)) this.unlesson();
    if (G.stuck()) {
      if (aloud && !this.stuckShown && !G.beaten) {
        this.stuckShown = true;
        sfx('gate_bad', { vol: .5 });
        toast(end ? (rc ? `The most you could leave with now is ${full(rc)}. Undo is free.` : 'No way through from here. Undo is free.') : G.atBoss ? 'He is bigger than you. Undo, and leave a tower with more.' : this.T?.duel || L.towers.at(-1).duel ? (this.T?.duel ? 'He ends up bigger whichever way you go now. Undo is free.' : 'No way to beat him from here. Undo is free.') : rc ? `The most you could reach from here is ${full(rc)}. He has ${full(L.boss)}. Undo is free.` : 'No way up from here. Undo is free.', 5200);
      }
    } else {
      this.stuckShown = false;
      if (aloud && lost && !this.starLost && !end) toast(`That costs a star: ${full(rc)} is the most you can reach from here. Undo is free.`, 5200);
    }
    this.starLost = lost;
  }
  // One new thing at a time, in one line, the first time you meet it. Never on top of another line.
  teach() {
    if (window.__bot || !S.seen.tower || !this.L.tier && !this.o.endless || !this.T || root.querySelector('.toast,.big,.callout')) return;
    const R = this.there.map(r => r.r), on = k => k === 'duel' ? this.T.duel : k === 'third' ? this.T.third : k === 'sale' ? R.some(r => r.g < 0) : R.some(r => r.k === k);
    const list = this.taught === this.at ? ['bomb'] : Object.keys(TEACH), k = list.find(k => on(k) && !S.seen['t_' + k]); // one line per tower, but nobody should have to guess at a bomb
    if (this.T.duel && this.met && this.time - this.metAt < 1.2) return; // he is on his way in
    if (!k || this.lesson(k, TEACH[k])) this.taught = this.at;
  }
  // It stays until you move on: no clock, somebody may be reading.
  lesson(k, text) {
    if (window.__bot || S.seen['t_' + k] || this.rest || this.lessonAt && (k !== 'duel' || !this.lessonK)) return false;
    if (this.loud) { this.calm(() => this.lesson(k, text)); return false; }
    S.seen['t_' + k] = 1;
    this.tell(text, k);
    return true;
  }
  tell(text, k) {
    if (window.__bot) return;
    this.hush();
    this.h.hint(text);
    this.h.he.className = 'hint live low lesson';
    this.lessonAt = this.time;
    this.lessonK = k;
  }
  // Cut short by something more urgent, it counts as not said, and comes back.
  unlesson() {
    if (!this.lessonAt) return;
    if (this.lessonK && this.time - this.lessonAt < 1.6) { delete S.seen['t_' + this.lessonK]; this.taught = null; }
    this.lessonAt = 0;
    this.h.hint('');
  }
  /* The cards cover the tower they are for, so it is drawn above them: your number, and every room from the ground up,
     green where you could walk in right now. */
  cards(G) {
    const f = G.offer;
    if (f?.relic && this.asked !== f && !window.__bot) {
      if (f.from) f.sub = this.ahead(G.T, f.from.n);
      say('ann_17', .5); // "Choose one", and there they are
    }
    this.ask(G);
  }
  ahead(T0, n) {
    const s = this.g.st, chip = (t, c) => `<i class="${c}">${t}</i>`, one = (r, i) => {
      if (hidden(T0, s, i)) return chip('?', 'q');
      if (isFight(r)) { const v = value(T0, s, i); const g1 = s.rel & REL.hourglass ? 0 : r.g; return chip(num(v) + (g1 ? `<small>${g1 > 0 ? '+' : ''}${num(g1)}</small>` : ''), n > v ? 'can' : 'not'); }
      return { add: chip('+' + num(r.n), 'gift'), mul: chip('×' + r.n, 'gift'), door: chip('×' + r.n, 'gift'), div: chip('÷' + r.n, 'not'), bomb: chip('Boom', 'gift'), key: chip('Key', 'gift'), chest: chip(g('coin', 15), 'q') }[r.k];
    };
    const all = T0.rooms.map(one), long = T0.rooms.reduce((a, r) => a + 2.4 + String(r.n || 'Key').length + (r.g ? String(r.g).length : 0), 0) > 32, half = Math.ceil(all.length / 2);
    if (long) all.splice(half, 0, '<u></u>'); // two even rows rather than one and a bit
    return `<span class="tahead">You have <b>${full(n)}</b>. ${T0.duel ? `${this.him} has <b>${full(T0.duel)}</b>, and shares this tower with you:` : 'The next tower, from the ground up:'}<span>${all.join('')}</span></span>`;
  }
  onPick(q, offer) {
    const G = this.g;
    root.querySelectorAll('.say').forEach(e => e.remove()); // what was said about the cards has no business in the next tower
    if (offer.back) {
      if (this.stood !== this.at) { this.num = G.st.n; this.raise(true); this.shownN = this.num; if (!G.over) this.shout('Back stairs', `${G.lives} left`, 'bad'); }
      else { this.place(false); this.st = G.st; this.num = G.st.n; }
      if (G.over) this.leave(); else this.after();
      return;
    }
    const moved = this.stood !== this.at;
    if (moved) { this.num = G.st.n; this.raise(true); }
    this.name(G);
    this.st = G.st;
    const d = G.st.n - this.num;
    this.num = G.st.n;
    this.H.puff = 1;
    sfx('evolve', { vol: .7 });
    this.present = { m: this.addRoom(toyItem(q.id)), t: 0 };
    this.bits.burst(this.H.x, this.H.y + 1.6, .8, C.gold, 26, { v: 4, up: 7, glow: .3 });
    if (d > 0) this.labels.pop('+' + num(d), this.H.x, this.H.y + 2.4, 1.2, COL.good, .9, { life: 1.2, jit: 0 });
    this.after();
  }
  // ---------- every frame ----------
  update(dt) {
    const k = this.tick(dt), G = this.g;
    input.mode = 'tap';
    if (input.taps.length && !this.ended && !this.paused && !this.choosing) { // also during a hit-stop: a tap waits its turn
      if (this.daring && this.time - this.daring > .25) this.struck = true;
      const { x, y } = input.taps[0], quiet = !this.script && !this.daring && !G.offer, r = !this.daring && this.roomAt(x, y);
      if (quiet && this.rest) this.tapped = { r: this.rooms[this.rest[0]], t: this.time };
      else if (quiet && !G.beaten && this.onHim(x, y)) this.poke(); // before the room under his feet, which reaches up a little
      else if (r) this.tapped = { r, t: this.time };
    }
    if (k > 0 && !this.ended) {
      if (this.tapped && !this.script) { const q = this.tapped; this.tapped = null; if (this.time - q.t < .7 && !G.offer && (q.r.hall || q.r.where === 'there')) this.tap(q.r); }
      if (window.__bot && !this.script) this.botTurn(k);
      if (this.later && !this.loud) { const f = this.later; this.later = null; f(); }
      if (!this.script) { this.cards(G); if (!G.offer && this.time > 2.6) this.teach(); }
    }
    // Portraits for the relic cards are drawn ahead, one at a time, so that nothing stutters when the cards come up.
    if (this.warm.length && this.time > .5 && this.time > (this.warmT || 0)) { this.warmT = this.time + .35; toyPic(this.warm.pop()); }
    this.play(k * (this.rush || 1));
    this.move1(this.paused || this.choosing ? 0 : dt, k);
    this.draw(dt);
    this.fx(dt);
  }
  botTurn(k) {
    if ((this.bt = (this.bt || 0) + k) < .45) return;
    this.bt = 0;
    const G = this.g;
    this.bot ||= new TowerBot(+window.__bot, this.o.seed || 1);
    let a = this.helped ? { do: 'quit' } : this.bot.act(G);
    if (a.do === 'quit') { this.helped = !this.o.endless; const p = G.plan(); a = G.offer ? { do: 'take', i: Math.max(0, p.pick ?? 0) } : G.atBoss ? { do: 'tap', i: 0 } : p.i >= 0 ? { do: 'tap', i: p.i } : { do: 'undo' }; } // in the real game it carries on, with help
    if (a.do === 'take') { const f = G.offer; G.take(a.i); this.onPick(f.options[a.i], f); }
    else if (a.do === 'stairs') this.stairs();
    else if (a.do === 'undo') this.undo();
    else { this.bot.last = { at: this.bot.where(G), i: a.i }; const r = G.atBoss ? { hall: 1 } : this.rooms[a.i]; this.tap(r); }
  }
  // Rooms fall, slide home and come back; people who lost keep flying.
  move1(dt) {
    let slot = 0;
    const rh = this.rh;
    if (this.hall) { if (this.hall.position.y > 0) { this.hallV = (this.hallV || 0) + 46 * dt; this.hall.position.y -= this.hallV * dt; if (this.hall.position.y <= 0) { this.hall.position.y = 0; this.hallV = 0; sfx('boss_step'); this.shake.add(.5); } if (!this.script || !this.face) this.E.y = this.hall.position.y + .6; } }
    for (const r of this.rooms) {
      const home = r.where === 'mine', wx = home ? MX : TX, wy = home ? r.k * rh : r.where === 'there' ? slot++ * rh : r.y;
      r.pop = Math.min(1, (r.pop ?? 1) + dt * 5);
      r.no = Math.max(0, (r.no || 0) - dt);
      r.big = Math.max(0, (r.big || 0) - dt);
      r.puff = Math.max(0, (r.puff || 0) - dt * 2.5);
      if (r.t < 1) { r.t = Math.min(1, r.t + dt / .32); const e = ease(r.t); r.x = lerp(r.x0, wx, e); r.y = lerp(r.y0, wy, e) + Math.sin(r.t * PI) * .4; }
      else {
        r.x = wx;
        if (r.y > wy + .002) {
          r.vy += 46 * dt;
          let y = r.y - r.vy * dt;
          if (y <= wy) { y = wy; if (r.vy > 5) { sfx('snap', { vol: Math.min(.8, r.vy / 24), gap: .05 }); this.shake.add(Math.min(.16, r.vy / 110)); } r.vy = r.vy > 9 ? -r.vy * .16 : 0; }
          r.y = y;
        } else { r.vy = 0; r.y = Math.abs(wy - r.y) < .01 ? wy : damp(r.y, wy, 18, dt); }
      }
      r.m.visible = r.where === 'there' || (home && r.t < .5);
      if (r.gm) r.gm.visible = home && r.t >= .5;
      const m = home && r.t >= .5 ? r.gm : r.m, q = r.squash ?? 1, p = back(r.pop);
      m.position.set(r.x + (r.shift ? (-4 - r.x) * r.shift * .5 : 0) + Math.sin(r.no * 60) * r.no * .25, r.y * q, r.shift ? -5 * r.shift : 0);
      m.scale.set(p * q, rh * q * p, p * q);
    }
    const E = this.E;
    if (E.on && !this.script && !this.hall && !this.g.beaten) { const w = this.there.length * rh; if (E.y > w + .002) { E.vy += 40 * dt; E.y -= E.vy * dt; if (E.y <= w) { E.y = w; if (E.vy > 6) { sfx('boss_step', { vol: .6 }); this.shake.add(.3); E.sq = .75; } E.vy = 0; } } else { E.y = damp(E.y, w, 16, dt); E.vy = 0; } }
    if (!this.script) { E.sq = damp(E.sq, 1, 12, dt); this.H.sq = damp(this.H.sq, 1, 12, dt); }
    E.puff = damp(E.puff, 0, 5, dt);
    E.no = Math.max(0, (E.no || 0) - dt);
    this.H.puff = damp(this.H.puff, 0, 5, dt);
    if (!this.script && !this.won && !this.g.beaten) this.H.y = damp(this.H.y, this.stand(), 14, dt);
    let j = 0;
    for (const f of this.fly) {
      f.t += dt;
      f.vy -= 26 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.roll -= 13 * dt;
      if (f.y < -3.4) { sfx('splash', { vol: .35, gap: .2 }); this.rings.add(f.x, f.z, 1.1, 0xffffff, .7, -3.3); continue; }
      if (f.t < 2.5) this.fly[j++] = f;
    }
    this.fly.length = j;
    if (this.present) { const p = this.present; p.t += dt; const u = p.t / 1.25; if (u >= 1) { this.scene.remove(p.m); p.m.geometry.dispose(); this.present = null; } else { const s = back(Math.min(1, u * 3)) * (u > .75 ? (1 - u) * 4 : 1) * 1.1; p.m.position.set(this.H.x, this.H.y + 2.9 - (u > .75 ? (u - .75) * 7 : 0), 1); p.m.rotation.y = u * 7; p.m.scale.setScalar(Math.max(.001, s)); } }
  }
  // How big somebody looks, by number: you start small in the first tower and end up filling the room.
  size(n) { const a = this.L.start, b = Math.max(a * 4, this.L.best); return clamp(Math.log(Math.max(1, n) / a) / Math.log(b / a), 0, 1.15); }
  tall(n) { return (.95 + 1.1 * this.size(n)) * clamp(this.rh / 2.2, .88, 1.05); }
  foeSize(r) { return 1.42 * this.rh / 2.2 * (r.look === 'brute' ? .82 : 1); }
  dye(r) { return { grow: 0x4f7a3c, twin: 0x2a8f98, thief: 0x5d5470, veil: 0x5b3f7a }[r.r.k] || 0x8a3463; }
  draw(dt) {
    this.dt = dt;
    const L = this.labels, t = this.time, cam = this.camera;
    L.begin();
    for (const c of this.crowds) c.begin();
    const near = (a, b) => Math.abs(a - b) < .6 ? b : damp(a, b, 10, dt);
    this.shownN = near(this.shownN, this.num);
    this.shownE = near(this.shownE, this.numE);
    this.camD = damp(this.camD || this.wantD, this.wantD, 3.4, dt);
    this.camY = damp(this.camY, this.wantY, 3.4, dt);
    cam.position.set(-.15 + Math.sin(t * .25) * .5, this.camY + this.camD * .09, this.camD);
    cam.lookAt(-.15, this.camY + this.camD * .018, 0);
    this.hintT = Math.max(0, (this.hintT || 0) - dt);
    if (this.T) this.drawRooms(L, t);
    this.drawPeople(L, t);
    for (const c of this.crowds) c.end();
    this.drawHead(L, t);
  }
  drawRooms(L, t) {
    const T0 = this.T, s = this.st, k2 = this.rh / 2.2, idle = !this.script, him = idle && !this.g.offer ? this.g.next : -1, third = doubles(T0, s);
    for (const r of this.rooms) {
      if (r.where !== 'there' || r.out) continue;
      const R = r.r, x = TX + .5, y = r.y + .1, z = .15, ty = r.y + this.rh * .62, LX = TX - .95, i = r.i;
      const busy = this.busy === r, txt = (str, c, size = .95, dy = 0, dx = 0) => L.text(str, LX + dx, ty + dy, 1.25, size * fit(str) * Math.max(.84, k2), c);
      let shut = false;
      if (R.k === 'veil') { const id = this.at + ':' + i; if (!hidden(T0, s, i) || busy) this.peeked.add(id); shut = !this.peeked.has(id); r.open = damp(r.open, shut ? 0 : 1, 7, this.dt); }
      if (third && idle && !['chest', 'key', 'bomb'].includes(R.k)) this.frame(r, 0, GOLD); // only where doubling means something
      if (isFight(R)) this.drawFoe(r, L, t, { x, y, z, txt, shut, third, k2, busy });
      else this.drawThing(r, L, t, { x, y, z, txt, k2, busy });
      if (R.k === 'lock' && !(s.rel & REL.skeleton) && !(s.mask >> T0.key & 1)) this.dress.chain.put(TX, r.y, D / 2 - .1, 0, 1, 0xffffff, 0, k2);
      if (R.k === 'veil' && r.open < .98) {
        const w = 1 - r.open * .8;
        this.dress.rail.put(TX, r.y, .5, 0, 1, 0xffffff, 0, k2);
        this.half(TX - RW / 2, r.y, .5, w, k2); this.half(TX + RW / 2 - 1.75 * w, r.y, .5, w, k2);
      }
      if (i === him) { // the one he is after
        const p = .5 + .5 * Math.sin(t * 6);
        this.frame(r, .03 + p * .05, HIS);
        L.text('his next', TX + .68, r.y + this.rh * .86, 1.5, .48, HIS);
      }
      if (this.hint1 === i && this.hintT > 0) { this.frame(r, .06, OK); L.text('!', TX + 1.45, ty + Math.sin(t * 9) * .12, 1.3, 1.1, COL.coin); }
    }
  }
  // The crowd keeps volume when it stretches (taller means thinner). These two numbers cancel that: one wide, rh high.
  frame(r, z, c) { this.dress.frame.put(TX, r.y, z, 0, Math.cbrt(this.rh), c, 0, this.rh / Math.cbrt(this.rh)); }
  half(x, y, z, w, k2) { // a curtain half, squeezed sideways: the crowd only scales evenly, so stretch it by hand
    const c = this.dress.curtain, o = c.n * 16;
    c.put(x, y, z, 0, 1, 0xffffff, 0, k2);
    if (c.a[o + 15]) { c.a[o] = w; c.a[o + 10] = 1; }
  }
  drawFoe(r, L, t, { x, y, z, txt, shut, third, k2, busy }) {
    const T0 = this.T, s = this.st, R = r.r, i = r.i, v = this.bag?.i === i ? this.bag.v : value(T0, s, i), can = might(s) > v, saved = !can && shelter(T0, s, i, v), close = can && isPhoto(s.n, v), old = value(T0, { ...s, moves: 0, mask: 0 }, i);
    if (shut) { txt('?', COL.white, 1.1); return; }
    // The ones you can beat shiver. The ones you cannot stand there and enjoy it.
    const shake = can && !this.script ? Math.sin(t * 38 + i * 9) * .025 : 0, up = can ? 0 : Math.abs(Math.sin(t * 2.2 + i)) * .07, smug = r.smug ? .3 : 0;
    const swell = R.k === 'grow' ? 1 + Math.min(.3, (v / Math.max(1, old) - 1) * .12) : R.g < 0 ? clamp(.62 + .38 * v / Math.max(1, old), .62, 1) : R.tw >= 0 && s.mask >> R.tw & 1 ? 1.2 : 1;
    this.foes[r.look].put(x + shake, y + up + smug * .3, z, -.7 + (busy ? -.3 : 0), this.foeSize(r) * swell * (1 + r.puff * .15 + smug * .4), this.dye(r), r.puff * .4, 1 + up);
    const c = close ? GOLD : can ? OK : saved ? COL.prize : COL.bad;
    if (this.close?.r !== r) txt(num(v), c, 1 + (r.big || 0) * .7 + (close && !this.script ? Math.sin(t * 7) * .04 : 0));
    const sub = (str, c) => this.close?.r !== r && txt(str, c, .5, -.62 * Math.max(.84, k2));
    if (third) sub('counts ×2', GOLD);
    else if (R.g && !(s.rel & REL.hourglass)) sub((R.k === 'thief' ? 'takes ' : R.g > 0 ? '+' : '') + num(R.g), R.k === 'grow' ? 0xb6f08a : COL.bad);
    else if (R.k === 'twin') sub(s.mask >> R.tw & 1 ? 'angry' : 'twin', 0x9fe8ee);
    if (R.g < 0) this.dress.tag.put(TX + 1.2, r.y + this.rh * .78, .85, -.1 + Math.sin(t * 2 + i) * .15, 1.15, 0xffffff, 0, 1, 0, .2);
  }
  drawThing(r, L, t, { x, y, z, txt, k2, busy }) {
    const s = this.st, R = r.r, k = R.k, v = k === 'bomb' || k === 'key' || k === 'chest' ? 0 : sign(this.T, s, r.i), bob = Math.sin(t * 2 + r.i) * .06;
    if (k === 'door') {
      const full1 = s.n >= R.lim, near = !full1 && (R.lim - s.n) * 10 <= R.lim;
      this.dress.doorman.put(x + .35, y, z, -.55 + (r.no ? Math.sin(t * 40) * .2 : 0), 1.18 * k2, 0xffffff);
      this.dress.rope.put(TX, y, .75, 0, .92, 0xffffff, 0, k2);
      txt('×' + v, full1 ? 0x9a8f9a : COL.prize, .95, .12);
      txt('under ' + num(R.lim), full1 ? COL.bad : near ? GOLD : OK, .62, -.52 * Math.max(.84, k2));
      return;
    }
    const chest = k === 'chest';
    this.things[k].put(x, y + (k === 'div' || chest ? 0 : bob), z, k === 'div' ? 0 : chest ? -.4 : t * .8, (chest ? 1.05 : 1.15) * k2, 0xffffff);
    if (chest) { txt('-' + num(R.n), s.n > R.n ? COL.bad : 0x9a8f9a, .8); txt(`${R.c} coins`, COL.coin, .5, -.55 * Math.max(.84, k2)); return; }
    const third = doubles(this.T, s) && v, write = n => (k === 'add' ? '+' : k === 'mul' ? '×' : '÷') + num(n);
    // With him in the tower the big number is what is in the room, true for both. What it is worth to you alone goes below it.
    const both = this.T.duel && v, only = both && v !== R.n;
    txt(v ? write(both ? R.n : v) : k === 'bomb' ? 'Boom' : 'Key', third && !both ? GOLD : k === 'div' ? COL.bad : COL.prize, k === 'bomb' || k === 'key' ? .64 : 1);
    if (only) txt('you ' + write(v), GOLD, .64, -.62 * Math.max(.84, k2));
    else if (third) txt('counts ×2', GOLD, .5, -.62 * Math.max(.84, k2));
  }
  // Face to face, where the two numbers go: over their owners, but never across each other and never out of the picture.
  pair(a, b) {
    const half = n => .31 * String(num(n)).length * fit(num(n)) + .12, wa = half(this.shownN), wb = half(this.shownE), c = -.15;
    const edge = Math.tan(this.camera.fov * PI / 360) * (this.camD - 3.2) * this.camera.aspect - .32, mid = (a + b) / 2;
    if (!this.face) return [Math.max(a, c - edge + wa), Math.min(b, c + edge - wb)];
    b = Math.min(Math.max(b, mid + wb), c + edge - wb);
    a = Math.max(Math.min(a, b - wa - wb), c - edge + wa);
    return [a, Math.max(b, a + wa + wb)];
  }
  drawPeople(L, t) {
    const H = this.H, E = this.E, quiet = !this.script;
    const s0 = this.tall(this.shownN) * (1 + H.puff * .28), bob = quiet && !this.g.beaten ? Math.abs(Math.sin(t * 2.4)) * .05 : 0;
    this.hero.put(H.x, H.y + bob, H.z, H.r, s0, 0xffc23d, 0, H.sq, H.lean, H.roll);
    if (this.brolly) this.dress.umbrella.put(H.x + .1, H.y + 1.75 * s0, H.z, t * 6, 1.15, 0xffffff);
    const [nx, ex] = this.pair(H.x, E.x);
    if (!this.close) L.text(num(this.shownN), nx, H.y + 1.36 * s0 + .5, 1.2 + H.z, 1.12 * fit(num(this.shownN)), COL.me);
    if (E.on && !E.gone) {
      const ahead = this.shownE >= this.shownN, s = (this.hall ? 1.9 : .25 + this.tall(this.shownE)) * (1 + E.puff * .2), lift = E.laugh || E.no ? Math.abs(Math.sin(t * 9)) * .35 : quiet ? Math.abs(Math.sin(t * 2)) * .08 : 0;
      this.boss.put(E.x, E.y + lift, E.z, E.r, s, 0xffffff, E.puff * .3, E.sq, E.lean || 0, E.roll);
      if (E.roll === 0) L.text(num(this.shownE), ex, E.y + lift + 1.5 * s + .5, 1.2 + E.z, 1.12 * fit(num(this.shownE)), this.hall ? ahead ? COL.bad : OK : HIS);
      if (this.alone && quiet) L.text('done', ex, E.y + lift + 1.5 * s - .12, 1.2 + E.z, .5, 0xcdbfcd);
    }
    for (const f of this.fly) (this.foes[f.kind] || this.dress[f.kind]).put(f.x, f.y, f.z, f.r, f.s, f.c, 0, 1, 0, f.roll);
    if (this.loot) this.loot.forEach(([x, y, z], k) => { if (k) this.bits.c.put(x, y, z, t * 8, 1.4, C.gold); else L.text('-' + num(this.loot.n), x, y, z + .4, 1, COL.bad); });
    if (this.close) { // the two numbers, nose to nose
      const c = this.close, y = c.r.y + this.rh * .72, j = Math.sin(t * 60) * .03, w = .55 + .28 * String(c.b).length * fit(c.b);
      L.text(num(c.a), TX - w + c.u * .12 + j, y, 2, 1.35 * fit(c.a), COL.me);
      L.text(num(c.b), TX + w - c.u * .12 - j, y, 2, 1.35 * fit(c.b), COL.bad);
    }
  }
  drawHead(L, t) {
    const G = this.g, h = this.h, n = Math.round(this.shownN);
    h.set('n', full(n));
    if (this.o.endless) { h.set('l', String(Math.max(0, G.lives))); h.set('t', String(G.wave + 1)); }
    else h.set('t', G.atBoss ? 'Top' : `${G.ti + 1} of ${this.L.towers.length}`);
    this.goalLine();
    this.relics();
    const duel = !!this.T?.duel && !this.won, m = Math.max(1, this.shownE);
    if (this.vsOn !== duel) { this.vsOn = duel; this.vs.classList.toggle('on', duel); }
    if (duel) { const p = Math.round(clamp(50 + Math.log(Math.max(1, this.shownN) / m) * 34, 6, 94)); if (this.vsP !== p) { this.vsP = p; this.vs.children[0].style.width = p + '%'; } }
    const step = this.T?.third && !this.won ? Math.min(3, this.st.moves) : -1;
    if (this.r3was !== step) { this.r3was = step; this.r3.className = 'room3' + (step >= 0 ? ' on' : '') + (step === 2 ? ' now' : ''); this.r3.innerHTML = step < 0 ? '' : [0, 1, 2].map(i => `<i class="${i < step ? 'done' : ''}">${i + 1}</i>`).join('') + `<span>${step < 2 ? 'Room 3 counts double' : step === 2 ? 'This one counts double' : 'Room 3 is taken'}</span>`; }
  }
  dispose() {
    this.clearRooms();
    for (const m of this.trophies) m.geometry.dispose();
    this.shelf.remove();
    super.dispose();
  }
}
