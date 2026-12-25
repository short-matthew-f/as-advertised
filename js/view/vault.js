// The Vault: a heist down a shaft. Three boards slide in from below, the pot of gold rides along on the lift,
// bells hang over it all, and at the bottom everything you kept goes through the pegs (vault_drop.js).
import { View, T, Kit, C, Crowd, input, S, sfx, toast, damp, look, callout, theme, drive, voice } from './base.js';
import { HeistSim, vaultBot, POOL, DT, BELLS, STAGES } from '../sim/vault_run.js';
import { COOK } from '../sim/vault.js';
import { doll, husk, coinGeo } from './models.js';
import { boardMesh, bombGeo, keyGeo, bellGeo, bellSpots, flameGeo, potMesh, shaftMesh, liftMesh, boardPic, ringRow, note, TINT } from './vault_parts.js';
import { DropView } from './vault_drop.js';
import { COL } from '../core/fx.js';
import { clamp, ease } from '../core/rng.js';
import { root, g, el } from '../ui/ui.js';

const LIFT = 46, RIDE = .5; // how far one board is from the next, and how long the ride takes
const UP = 32;               // a new board starts just under the edge of the screen: nobody has to look at an empty wall
const POTY = -10.2;         // where the pot stands under a board
// Why it went wrong, with the numbers of this very board.
const WHY = {
  lava: 'Lava. Always the lava.', cook: 'Lava right over your head. Cooked.', husk: 'The husk got to you.', fall: 'Mind the hole.',
  gas: 'The gas burnt too close to you.', boom: 'The bomb went off too close to you.', key: 'The key melted. That pin stays shut.', dropped: 'The key fell out. That pin stays shut.', nostop: 'Nothing left to stop the husk with.', again: 'From the top, then.',
  still: b => `${b.hero.gold} gold is enough, but the husk is still standing.`, empty: b => b.hero.gold ? `Only ${b.hero.gold} of ${b.need} gold made it to you.` : 'None of the gold made it to you.',
  burnt: b => `Too much gold burnt. ${b.left()} left, you need ${b.need}.`, fell: b => `Too much gold fell past you. ${b.left()} left, you need ${b.need}.`,
};
const TEACH = {
  gas: 'Green gas rises, lava lights it. The fire takes whoever has a flame over his head.',
  bombs: 'Lava sets a bomb off. It takes whoever has a flame over his head, and cracked walls.',
  key: 'The padlock opens when the key touches that pin. Lava melts keys.',
  slide: 'Violet pins slide. Tap to send one across, tap again to bring it back.',
};
// A white lamp in the shaft, whatever the sky is doing outside: gold has to look like gold, and nothing like lava.
const tint = (c, k) => k > 0 ? new T.Color(c).lerp(new T.Color(0xff2a08), k * .9).getHex() : c;
const white = (c, k) => new T.Color(c).lerp(new T.Color(0xfff6e6), k).getHex();

export class VaultView extends View {
  constructor(o) {
    super(o, { fov: 32, near: 110, far: 190, labels: 320, bits: 420 });
    this.light({ size: 20, dir: [-7, 9, 14] , sun: white(this.R.sun, .7), sky: white(this.R.hemi, .5) }); this.rig.follow(10, 8, 0);
    const dark = new T.Color(this.R.sea).lerp(new T.Color(0x07080d), .86); this.scene.fog.color.copy(dark); this.scene.background = dark;
    this.look = { focus: .5, band: .46, soft: .3, blur: .5, bloom: .8, vig: .5 };
    this.help = 'Tap a ring to pull its pin. Enough gold opens the door, and where the rest is a risk you choose: leave, or stay. A disaster spills a quarter of the pot' + (o.tier ? ' and rings a bell.' : '.');
    const one = new URLSearchParams(location.search).get('board'); // ?board=12 shows exactly that board
    const brief = (S.seen.vcards || 0) < 2; // on the first two visits the cards say only what matters most
    const s = this.s = new HeistSim(one ? { ...o, brief, boards: one.split(',').map(i => POOL[+i]) } : { ...o, brief });
    this.acc = 0; this.fly = []; this.lost = []; this.gone = 0; this.held = null; this.shown = 0; this.bump = 0; this.tilt = 0; this.ring = [0, 0, 0]; this.oy = 0; this.depth = 0; this.px = 10; this.py = POTY; this.pinShake = {};
    this.build(); this.gui();
    if (s.easy) this.brief(o.name || 'The Vault', 'Three boards, one pot'); // what the stars are for: see words(), and the first pair of cards elsewhere
    if (Math.random() < .3) setTimeout(() => !this.dead && !this.paused && voice('ann_27'), 2600);
  }

  // ---------- what there is ----------
  build() {
    const sc = this.scene, ball = (r, o) => new Kit().ball(r, C.white, { seg: 8, rows: 6, tint: 1, ...o }).geo();
    this.shaft = shaftMesh(this.R); this.shaft.position.z = -9; sc.add(this.shaft);
    this.gr = new Crowd(sc, ball(.4), 240); this.hot = new Crowd(sc, ball(.41), 240, { cast: false, mat: { glow: 1.7 } });
    this.gasC = new Crowd(sc, ball(.62), 150, { cast: false, mat: { alpha: .5 } }); this.gasC.m.renderOrder = 2;
    this.gd = new Crowd(sc, new Kit().ball(.39, C.gold, { seg: 8, rows: 6 }).geo(), 240);
    this.coin = new Crowd(sc, coinGeo(), 420); this.hero = new Crowd(sc, doll('hero', false), 1); this.hk = new Crowd(sc, husk('grunt', false), 5);
    this.bomb = new Crowd(sc, bombGeo(), 4); this.keyC = new Crowd(sc, keyGeo(), 2); this.bell = new Crowd(sc, bellGeo(), BELLS); this.flameC = new Crowd(sc, flameGeo(), 8, { cast: false, mat: { glow: 1 } });
    this.lift = liftMesh(); this.pot = potMesh(); sc.add(this.lift, this.pot);
    this.heap = Array.from({ length: 60 }, (_, i) => { const l = Math.floor(i / 16), a = i * 2.4, q = Math.sqrt((i % 16 + .6) / 16) * (1.75 - l * .38); return [Math.cos(a) * q, 2.85 + l * .3 + (i % 3) * .05, Math.sin(a) * q, a]; });
  }
  gui() {
    const h = this.hud(), s = this.s; h.box.classList.add('vt'); h.pill('b', 'jar', `1/${STAGES}`); h.pill('goal', 'star', `Goal ${s.par}`); h.p.goal.e.classList.add('vgoal'); h.gap(); // the third star, in sight from the first second to the last
    if (s.looks) this.tipBtn = h.btn('hint', 'Show the first pin', () => { if (s.look()) { this.tipBtn.remove(); sfx('confirm'); } });
    this.againBtn = h.btn('again', 'Start this board again', () => this.restart());
    this.pauseBtn(); h.bar(0, 'Gold');
    // Until the first pull: how, and in the first vault (it has no cards that could say it) what the stars are for. It waits for you, it does not run out.
    const how = !S.seen.vault && 'Tap a gold ring to pull its pin.';
    const goal = s.easy && ['Open all three', 'No disasters', `${s.par} gold (cups pay x0 to x5)`].map(q => `<span>${g('star', 18)} ${q}</span>`).join(' ');
    if (!this.demo && (how || goal)) { this.opening = 1; h.hint([how, goal].filter(Boolean).join('<br>')); h.he.classList.add('low', 'vlt', 'stars3'); }
  }
  cost() { const s = this.s; return [s.pot && `${s.price} gold`, !s.falls && !s.resets && 'the star for a clean run'].filter(Boolean).join(' and '); }
  // A line at the bottom of the screen that stays until something else is said.
  say(text) { this.h.hint(text); this.h.he?.classList.add('low', 'vlt'); }
  // Starting over has a price. The first tap names it, the second one pays it.
  restart() {
    const s = this.s; if (this.choosing || s.phase !== 'board' || !s.b.pulls) return sfx('back');
    const cost = this.cost();
    if (cost && !(this.sure > this.time)) { this.sure = this.time + 3; toast(`Start over? That costs ${cost}. Tap again.`, 3000); return; }
    this.sure = 0; s.again();
  }
  // One line, once, at the moment it matters.
  teach(key, text, sec = 7) { if (S.seen[key] || window.__bot) return; S.seen[key] = 1; this.h.hint(text); this.h.he.classList.add('low'); this.h.he.classList.add('vlt'); this.hintT = sec; }

  // ---------- a board comes up ----------
  newBoard(slide) {
    this.drop1(this.old); this.leave(slide);
    const s = this.s, bd = this.bd = boardMesh(s.at.L, s.marked); this.bs = s.b; this.scene.add(bd.G); this.pinShake = {}; this.held = null; this.gone = 0;
    this.ride = slide ? RIDE : 0; if (slide) { this.oy = -UP; sfx('door_creak', { vol: .4 }); } this.hang(bd);
    this.empty(); this.tally = null; this.since = this.time; this.fear = 0; this.dread = -1;
  }
  // The bar of the last board does not run back to nothing under the name of the new one.
  empty() { this.h.bar(0, 'Gold'); const i = this.h.br.querySelector('i'); i.style.transition = 'none'; void i.offsetWidth; i.style.transition = ''; }
  // The board you are done with goes up and away at once, also while the cards are up. Nothing old stands about when you have chosen.
  leave(slide = true) {
    if (!this.bd) return;
    if (slide) { this.drop1(this.old); this.old = { ...this.bd, sim: this.bs, y: this.oy, t: 0 }; } else this.drop1(this.bd);
    this.last = this.bd; this.bd = null; this.bs = null;
  }
  drop1(b) { if (!b) return; this.scene.remove(b.G); b.G.traverse(o => o.geometry?.dispose()); if (b === this.old) this.old = null; }

  // ---------- every frame ----------
  update(dt) {
    const k = this.tick(dt), s = this.s, live = k > 0 && !this.ended;
    input.mode = 'tap'; this.ask(s); if (this.choosing) { this.dress(); if (this.bd) this.empty(); this.leave(); }
    if (live && !window.__bot) s.phase === 'drop' ? this.dv?.control(input) : this.control();
    // the door is open and nothing can go wrong: no need to watch every coin roll
    const quick = s.phase === 'board' && s.b.open && !s.choice && !s.job; this.acc += k * (quick ? 2 : 1); let n = 0; const most = s.job ? 2 : quick ? 8 : 4; // looking ahead costs time, a slow phone must not fall behind over it
    while (this.acc >= DT && n++ < most) { this.acc -= DT; if (window.__bot) vaultBot(s, window.__bot); s.update(); }
    if (n >= most) this.acc = 0;
    if (s.ev.length) { const ev = s.ev.slice(); s.ev.length = 0; for (const e of ev) this.event(e); }
    if (this.hintT && (this.hintT -= k) <= 0) { this.hintT = 0; this.h.hint(''); }
    if (s.phase === 'board' && s.b !== this.bs) this.newBoard(false);
    if (this.held && !this.ride) { const t = this.held; this.held = null; this.tapAt(t); }
    this.button(s);
    if (s.over && !this.ended) this.finish(s.result(), s.over > 0 ? 1.9 : .2);
    this.count(k); this.danger(s, k); this.draw(dt, k); this.fx(dt);
  }
  // A husk is walking up to him, lava is coming down at him or lies over him: the heart beats, faster the closer it is, he shakes, and the last bit goes slowly.
  // Only when it is true. Nothing here changes what happens.
  danger(s, k) {
    if (!s.b) return; // the cards come before the first board
    const b = s.b, H = b.hero, on = s.phase === 'board' && !b.over; let d = on && H.warm > .1 ? .6 * (1 - H.warm / COOK) : 9;
    if (on) for (const q of b.husks) if (!q.dead && q.dir) d = Math.min(d, Math.abs(q.x - H.x) / 7);
    if (on && b.pulls) for (const p of b.g) {
      if (p.t !== 'L' || Math.abs(p.x - H.x) > 3.4 || p.y < H.y - .5 || p.y > H.y + 5 || Math.abs(p.x - p.px) + Math.abs(p.y - p.py) < .03) continue;
      const far = Math.hypot(p.x - H.x, Math.max(0, p.y - H.y - 1.7)) / 5; if (far < d && !b.shut(b.segs(), H.x, H.y + .8, p.x, p.y)) d = far;
    }
    this.fear = damp(this.fear || 0, d < 1.4 ? 1 - d * .6 : 0, 9, k);
    if (d > 1.4) { this.beat = 0; return; }
    if ((this.beat = (this.beat || 0) - k) <= 0) { this.beat = .42 + .45 * clamp(d, 0, 1); sfx('heartbeat', { vol: .9, gap: .1, rate: 1.35 - .3 * clamp(d, 0, 1) }); }
    if (d < .5 && this.dread !== b.pulls) { this.dread = b.pulls; this.slow = Math.max(this.slow, .55); this.punch(.5); } // once for each pull
  }
  // The cards show the real boards, side by side. Under the first pair: what the three stars are for.
  dress() {
    const v = root.querySelector('.veil.pick:not(.vault)'), s = this.s, q = s.offer; if (!v || !q) return; v.classList.add('vault');
    v.querySelectorAll('.pcard').forEach((b, i) => {
      const o = q.options[i], L = o.b.L, n = L.pins.filter((_, k) => !(L.locks || []).includes(k)).length;
      b.insertAdjacentHTML('afterbegin', boardPic(L, o.x)); b.querySelector('b').insertAdjacentHTML('afterend', s.o.brief ? '' : ringRow(n, L.trap || 0));
    });
    if (q.again) { // what went wrong stands with the cards, not on top of them
      root.querySelectorAll('.toast, .callout').forEach(e => e.remove());
      const sub = v.querySelector('.psub'); if (sub) sub.innerHTML = `<b>${this.why(s.why)}</b><br>${sub.innerHTML}`;
    }
    if (this.goals) return;
    this.goals = 1; S.seen.vcards = (S.seen.vcards || 0) + 1; const star = (q, i) => `${g('star', i)}<span>${q}</span>`; let more = '';
    if (s.o.brief) more = `<p class="vnote vshort">${['Open all three', 'No bells', `${s.par} gold (cups pay x0 to x5)`].map(q => `<span>${star(q, 18)}</span>`).join(' ')}</p>`;
    else {
      if (!S.seen.vorder) { S.seen.vorder = 1; more = '<p class="vnote">Order matters: a pin that is deadly first can be the right one later.</p>'; }
      more += `<ul class="crit">${s.result().crit.map(c => `<li>${star(c[0], 20)}</li>`).join('')}</ul>`;
    }
    v.querySelector('.picks').insertAdjacentHTML('beforeend', more);
  }
  button(s) { // "Leave" while there is something to decide, "Start over" when no order wins any more
    const want = s.phase !== 'board' ? '' : s.choice ? 'Leave' : s.stuck ? 'Start over' : '';
    if (this.h.ab && this.h.al !== want) { this.h.ab.remove(); this.h.ab = null; this.h.al = ''; }
    if (!want) return;
    if (!this.h.ab) {
      this.h.action(want, input); input.actHit = false; sfx('room_lit', { vol: .6 });
      if (s.choice) this.teach('vopen', 'The door is open. Pull for the rest, or leave. A disaster still costs you.', 7);
    }
    if (input.actHit) { input.actHit = false; s.choice ? s.leave() : s.again(); }
  }

  control() {
    if (this.s.phase !== 'board' || !input.taps.length) return;
    const t = { x: input.taps[0].x, y: input.taps[0].y };
    if (this.ride) this.held = t; else this.tapAt(t); // too early is not wrong: the tap waits until the board stands still
  }
  tapAt(tap) {
    const s = this.s; if (s.phase !== 'board' || !this.bd) return;
    const v = new T.Vector3(); let best = -1, bd = .013;
    const try1 = (i, x, y, w) => { v.set(x, y + this.oy, .3).project(this.camera); const dx = (v.x + 1) / 2 - tap.x, dy = ((1 - v.y) / 2 - tap.y) / this.camera.aspect, d = (dx * dx + dy * dy) * w; if (d < bd) { bd = d; best = i; } };
    this.bd.pins.forEach((m, i) => {
      const p = s.b.pins[i], u = m.userData; if (!p.on) return;
      if (u.slide) { for (const [q, w] of [[.5, 1], [.2, 1.5], [.8, 1.5]]) { try1(i, p.a[0] + (p.b[0] - p.a[0]) * q, p.a[1] + (p.b[1] - p.a[1]) * q, w); const o = p.to ? p.home : p.alt; try1(i, o[0] + (o[2] - o[0]) * q, o[1], w * 1.8); } return; }
      try1(i, u.rx, u.ry, 1); try1(i, (u.bx + u.rx) / 2, (u.by + u.ry) / 2, 1.6); for (const q of [.2, .8]) try1(i, u.bx + u.dx * u.l * q, u.by + u.dy * u.l * q, 1.8);
    });
    if (best >= 0) { s.pull(best); if (s.b.ev.length) { const ev = s.b.ev.splice(0); for (const e of ev) this.event(e); } }
  }

  // ---------- what just happened ----------
  event(e) {
    const f = this[`on_${e.e}`]; if (f) f.call(this, e); else if (this.dv) this.dv.event(e);
  }
  on_board(e) {
    root.querySelectorAll('.vtally').forEach(q => q.remove()); if (!this.opening) this.h.hint(''); // nothing said about the last board stays for this one
    this.newBoard(true); this.h.set('b', e.stage + 1 + '/' + STAGES, 1); this.shake.add(.1);
    for (const t of e.things) this.teach('v_' + t, TEACH[t], 9);
    if (e.marked && Math.random() < .25) voice('ann_26');
  }
  on_retry() { this.h.hint(''); this.newBoard(false); }
  on_stuck() {
    const cost = this.cost(); this.hintT = 0; sfx('back');
    this.say(`No order of these pins looks right any more. Starting over costs ${cost || 'nothing'}${this.s.easy ? '' : ' and rings no bell'}.`);
  }
  why(w) { const q = WHY[w]; return typeof q === 'function' ? q(this.s.b) : q || 'That was not it.'; }
  on_got(e) { sfx('coin', { gap: .05, vol: .22, rate: 1.1 }); }
  on_pull(e) { root.querySelectorAll('.toast').forEach(q => q.remove()); // why the last one went wrong has been read by now
    if (this.h.al === 'Start over') this.h.hint(''); sfx('pin_pull'); if (this.s.b.g.some(p => p.t === 'P')) sfx('gas', { vol: .35 }); this.shake.add(.08); S.seen.vault = 1; if (this.opening) { this.opening = 0; this.h.hint(''); }
    if (this.bd?.lips.some(l => l.pin === e.i)) this.teach('vlip', 'A pin takes its raised end along.', 5);
  }
  on_slide() { sfx('pin_pull', { rate: .7 }); sfx('snap', { vol: .3 }); }
  on_locked(e) { this.pinShake[e.i] = .4; sfx('snap', { rate: 1.6, vol: .5 }); if (!this.toldLock) { this.toldLock = 1; toast('That one needs the key.'); } }
  on_hiss(e) { sfx('lava_hiss', { gap: .12, vol: .7 }); if (Math.random() < .5) this.puff(e.x, e.y, 0xf4f0ea); }
  puff(x, y, c, n = 2) { this.bits.burst(x, y + this.oy, .8, c, n, { v: 1, up: 2, g: -2, floor: -99, life: .8 }); }
  on_pop(e) { this.bits.burst(e.x, e.y + this.oy, .5, C.plum, 26, { v: 5, floor: -99 }); sfx('husk_pop'); this.shake.add(.3); this.slow = 0; }
  on_near(e) { callout('Close one!', `the husk was on its way: +${e.pay} gold`, 'prize'); this.punch(.5); }
  on_burn(e) { sfx('fire', { gap: .06, rate: 1.2, vol: .8 }); if (e.n > 5) sfx('boom_small', { gap: .12, rate: 1.3, vol: .7 }); this.shake.add(.1 + e.n * .015); this.bits.burst(e.x, e.y + this.oy, .8, 0xffd36a, 3 + e.n, { v: 5, up: 3, g: 4, floor: -99, glow: 1, life: .5 }); look.flash = Math.max(look.flash, .12); }
  on_boom(e) { sfx('boom_small'); sfx('jar_burst', { rate: .5, vol: .5 }); this.shake.add(.8); this.stop(.07); this.punch(.6); look.flash = .4; this.bits.burst(e.x, e.y + this.oy, .8, 0xffb03a, 40, { v: 11, up: 8, floor: -99, glow: 1, s: 1.4 }); this.bits.burst(e.x, e.y + this.oy, .8, 0x2c2833, 16, { v: 8, up: 9, floor: -99, s: 1.3 }); }
  // The fire is out and did nothing: grey smoke, and whoever was meant is told to be out of its reach. Otherwise people think it is broken.
  on_spent(e) {
    if (e.hit || this.s.phase !== 'board') return;
    this.bits.burst(e.x, e.y + this.oy, 1.2, 0x6a6470, 14, { v: 2, up: 3, g: -2, floor: -99, s: 1.5, life: 1.1 });
    if (this.s.b.husks.some(h => !h.dead)) { this.far = 2; sfx('back'); callout('Missed', 'too far from the husk'); }
  }
  on_crack(e) { sfx('door_burst', { vol: .7 }); const w = this.s.at.L.walls[e.i], m = this.bd.cracks[e.i]; if (m) m.visible = false; for (let q = .1; q < 1; q += .2) this.bits.burst(w[0] + (w[2] - w[0]) * q, w[1] + (w[3] - w[1]) * q + this.oy, .6, 0xe9dcc0, 7, { v: 5, up: 4, floor: -99, s: 1.5 }); }
  on_unlock(e) { sfx('room_lit'); sfx('snap'); callout('Unlocked', '', 'prize'); this.bits.burst(e.x, e.y + this.oy, .8, C.prize, 26, { v: 6, up: 5, floor: -99, glow: .6 }); }
  on_melt(e) { sfx('lava_hiss'); this.bits.burst(e.x, e.y + this.oy, .8, C.prize, 20, { v: 3, up: 5, floor: -99 }); }
  on_open() { sfx('gate_good'); const H = this.s.b.hero; this.bits.burst(H.x, H.y + 1.5 + this.oy, .8, C.gold, 14, { v: 4, up: 6, floor: -99 }); }
  on_chain(e) {
    const first = !S.seen.vchain; S.seen.vchain = 1; sfx('streak', { rate: 1 + e.n * .15 }); this.punch(.35);
    callout(`Chain x${e.n}`, first ? `one pull did ${e.n > 2 ? 'three' : 'two'} things: +${e.pay} gold` : `+${e.pay} gold`, 'prize');
  }
  // One line of the count at a time, on game time.
  count(k) {
    const q = this.tally; if (!q) return; q.t += k;
    while (q.n < q.row.length && q.t > q.n * .3) { const [a, b] = q.row[q.n], last = q.n === q.row.length - 1; q.el.append(el('span', last ? 'sum' : '', `<b>${a}</b>${b ? `<small>${b}</small>` : ''}`)); sfx(last && q.n ? 'merge' : 'number_up', { rate: note(q.n + 2) * .8, vary: 0, vol: .5 }); q.n++; }
    if (q.t > q.row.length * .3 + 1.5 || this.s.phase !== 'won') { q.el.classList.add('out'); this.tally = null; const e = q.el; setTimeout(() => e.remove(), 300); }
  }
  on_magnet(e) { sfx('merge', { vol: .5 }); }
  on_won(e) {
    this.h.hint(''); // the door is behind him
    const H = this.s.b.hero, n = Math.min(44, e.sum); look.flash = .22; sfx('jar_burst', { vol: .6 }); this.punch(.4);
    const mine = this.s.b.g.filter(p => p.got); this.gone = .001; // they fly from where they lie
    for (let i = 0; i < n; i++) { const p = mine[Math.floor(i / n * mine.length)] || H; this.fly.push({ x: p.x, y: p.y + this.oy, t: -.1 - i * .018, w: (Math.random() - .5) * 5, v: e.sum / n, last: i === n - 1 }); }
    // counted up line by line, so that everybody sees what paid: the gold, what the extras brought, and the double
    const row = [[`${e.got - e.drawn} gold`]]; if (e.drawn) row.push([`+${e.drawn}`, 'magnet']); if (e.chain) row.push([`+${e.chain}`, 'two at once']); if (e.near) row.push([`+${e.near}`, 'close one']); if (e.tidy) row.push([`+${e.tidy}`, 'nothing left behind']); if (e.x > 1) row.push(['x2', 'marked']); if (row.length > 1) row.push([`+${e.sum} gold`, 'into the pot']);
    root.querySelectorAll('.vtally').forEach(q => q.remove()); this.tally = { row, n: 0, t: 0, el: el('div', 'vtally live') }; root.append(this.tally.el);
  }
  on_spill(e) {
    if (e.why !== 'again') { this.shake.add(.6); sfx('die'); const H = this.s.b.hero; if (H.dead) this.bits.burst(H.x, H.y + .8 + this.oy, .8, C.gold, 24, { v: 5, floor: -99 }); }
    this.h.hint(''); this.hintT = 0; root.querySelectorAll('.vtally').forEach(q => q.remove()); this.tally = null;
    const last = !this.s.easy && this.s.bells >= this.s.hung; // caught says it all, and once: see on_caught
    if (!last) toast(this.why(e.why), e.why === 'again' ? 1500 : 3200);
    if (e.safe) { callout('Insured', 'nothing spilled this time', 'prize'); return; }
    if (!e.n) { this.shown = this.s.pot; return; }
    this.tilt = 1; sfx('spill'); this.shown = this.s.pot; if (!last) this.labels.pop('-' + e.n, this.px - 6.2, this.py + .6, 3, COL.bad, 2.4, { life: 1.8, up: 1.6, jit: 0 }); // the coins go out on the other side
    for (let i = 0; i < Math.min(26, 6 + e.n); i++) this.lost.push({ x: this.px + 1.6, y: this.py + 3.4, z: 1 + Math.random() * 1.6, vx: 2 + Math.random() * 6, vy: 3 + Math.random() * 7, r: Math.random() * 6 });
    if (this.s.easy) this.teach('vspill', 'A disaster spills a quarter of the pot. Have another go.', 6);
  }
  on_bell(e) { this.ring[e.n - 1] = 1.6; setTimeout(() => !this.dead && sfx('toll', { rate: .8 + e.n * .1 }), 350); drive(e.n / this.s.hung); }
  on_caught(e) { root.querySelectorAll('.toast, .callout').forEach(q => q.remove()); callout('Caught', `${this.why(e.why)} That was the last bell.`, 'bad'); this.ring = [2.4, 2.4, 2.4]; for (const t of [500, 800, 1100]) setTimeout(() => !this.dead && sfx('toll', { rate: 1.1 }), t); sfx('door_bang'); this.hurtFx = 1; drive(1); }
  on_drop(e) { this.h.box.classList.replace('vt', 'vd'); this.h.bar(null); root.querySelectorAll('.vtally').forEach(q => q.remove()); this.againBtn.remove(); this.tipBtn?.remove(); this.shown = e.gold; this.leave(); this.dv = new DropView(this, this.s.d); this.oy = -LIFT; this.flames = null; this.ride = RIDE * 1.4; sfx('door_creak', { vol: .5 }); theme('drop'); }

  // ---------- drawing ----------
  draw(dt, k) {
    const s = this.s, L = this.labels, t = this.time, bd = this.bd; L.begin();
    // the ride down
    if (this.ride > 0) { const d0 = this.ride; this.ride = Math.max(0, this.ride - (k || (this.choosing ? 0 : dt))); const u = this.dv ? 1 - ease(1 - this.ride / (RIDE * 1.4)) : (this.ride / RIDE) ** 2, y = -(this.dv ? LIFT : UP) * u; this.depth += y - this.oy; this.oy = y; if (!this.ride) { if (d0) { sfx('door_shut', { vol: .5 }); this.shake.add(.18); } } }
    if (this.old) { const o = this.old, was = o.at || 0; o.t += dt / RIDE; o.at = LIFT * ease(Math.min(1, o.t)); if (this.choosing) this.depth += o.at - was; if (o.t >= 1) this.drop1(o); }
    this.shaft.position.y = -56 + ((this.depth % 24) + 24) % 24; // four courses of plates, then the same again
    // the camera takes in the board, the bells above it and the pot below it
    const cam = this.camera, at = bd || this.last, F = this.dv ? this.dv.frame() : { cx: at?.cx ?? 10, w: (at?.w ?? 14) + 6.3, top: (at?.y1 ?? 16) + 5.6, low: POTY - 2 }, tan = Math.tan(16 * Math.PI / 180);
    const d = Math.max(F.w / 2 / (tan * cam.aspect), (F.top - F.low) / 2 / tan) * (F.zoom || 1), my = F.my ?? (F.top + F.low) / 2, q = F.k || 4;
    this.cd = this.cd ? damp(this.cd, d, q, dt) : d; this.cx = damp(this.cx ?? F.cx, F.cx, q, dt); this.cy = damp(this.cy ?? my, my, q, dt); this.ctop = damp(this.ctop ?? F.top, F.top, 4, dt);
    cam.position.set(this.cx + Math.sin(t * .3) * .8, this.cy + 3, this.cd); cam.lookAt(this.cx, this.cy, 0);
    const all = [this.gr, this.hot, this.gd, this.gasC, this.hero, this.hk, this.bomb, this.keyC, this.coin, this.bell, this.flameC]; for (const c of all) c.begin();
    if (this.old) { const y = this.old.y + this.old.at; this.old.G.position.y = y; this.sim(this.old.sim, y, false); }
    if (bd) { bd.G.position.y = this.oy; this.pins(bd, s.b, dt); this.sim(this.bs, this.oy, true); this.burnable(s, dt); }
    if (this.dv) this.dv.draw(dt, k); else this.bells(dt);
    this.gap();
    this.potDraw(dt, k); for (const c of all) c.end();
    if (bd && !this.dv) this.words(s, bd, L, t);
  }
  pins(bd, b, dt) {
    bd.pins.forEach((m, i) => {
      const p = b.pins[i], u = m.userData; const sh = this.pinShake[i] ? (this.pinShake[i] = Math.max(0, this.pinShake[i] - dt)) : 0, wob = Math.sin(this.time * 60) * sh * .5;
      if (u.slide) { m.position.x = (p.a[0] + p.b[0]) / 2; m.position.y = (p.a[1] + p.b[1]) / 2; return; }
      const o = p.on ? wob : p.out * p.out * 26; m.position.set(u.bx + u.dx * o, u.by + u.dy * o, .25 + (p.on ? 0 : p.out * 2)); m.visible = p.out < 1;
      m.scale.setScalar(p.on && this.s.tip === i ? 1 + Math.sin(this.time * 9) * .05 : 1);
    });
  }
  // Grains, figures, bombs and the key of one board, y up or down with the lift.
  sim(s, y, cur) {
    const t = this.time;
    for (const p of s.g) {
      const z = (p.c - .5) * .7, py = p.y + y;
      if (p.t === 'G') { // his own gold stays where it lies, brighter than the rest, and hops when he takes it
        if (p.got && (cur ? this.gone && p.c < this.gone : s.over > 0)) continue; // on their way to the pot, or in it
        const u = p.got ? Math.min(1, (t - (p.at ??= t)) * 3.5) : 1;
        this.gd.put(p.x, py + Math.sin(u * Math.PI) * .7, z + (u < 1 ? .4 : 0), p.c * 6, 1, p.got ? 0xfff6d8 : 0xe2d3ba, p.got ? .03 + (1 - u) * .3 : Math.sin(t * 3 + p.c * 40) > .99 ? .35 : 0);
      }
      else if (p.t === 'L') this.hot.put(p.x, py, z, 0, 1.06, p.c > .5 ? 0xf2360c : 0xff6a14);
      else if (p.t === 'W') this.gr.put(p.x, py, z, 0, 1.08, p.c > .5 ? 0x2f86f0 : 0x5fb0ff);
      else if (p.t === 'P') this.gasC.put(p.x + Math.sin(t * 1.4 + p.c * 20) * .1, py + Math.cos(t * 1.7 + p.c * 30) * .08, z + .3, 0, 1 + Math.sin(t * 2 + p.c * 30) * .12, p.lit != null ? 0xffc040 : p.c > .5 ? TINT.P : 0xb8e04a);
      else if (p.t === 'F') this.hot.put(p.x, py, z + .4, 0, 1.2 + Math.max(0, (p.end - s.t) / .3) * 1.5, (p.end - s.t) > .15 ? 0xfff0a0 : 0xffa02a);
      else this.gr.put(p.x, py, z, p.c * 6, 1, p.burnt ? 0x4a3a34 : 0x77787c);
    }
    const q = s.hero, won = this.s.phase === 'won' && cur;
    const hot = b => Math.min(1, (b.warm || 0) / COOK), shiver = b => Math.sin(t * 50) * .09 * Math.max(hot(b), b === s.hero && cur ? this.fear || 0 : 0); // lava overhead: you see it coming
    if (!q.dead) this.hero.put(q.x + shiver(q), q.y + y + (won ? Math.abs(Math.sin(t * 7)) * .9 : s.open && cur ? Math.abs(Math.sin(t * 5)) * .35 : 0), .95, won ? t * 5 : 0, 1.55, tint(0xffc23d, hot(q)), 0, 1 + Math.sin(t * 2.4) * .02);
    for (const k of s.husks) if (!k.dead) this.hk.hop(k.x + shiver(k), .95, k.dir ? k.dir * 1.57 : 0, 1.5, tint(0x8a3463, hot(k)), k.ph || t * .4, !!k.dir, 0, k.y + y);
    for (const b of s.things) {
      b.roll = (b.roll || 0) - (b.x - (b.lx ?? b.x)) / b.r; b.lx = b.x;
      if (b.k === 'bomb') this.bomb.put(b.x, b.y + y, .15, 0, 1 + Math.max(0, Math.sin(t * 5)) * .02, 0xffffff, 0, 1, 0, b.roll);
      else this.keyC.put(b.x, b.y + y, .4, 0, 1.05, 0xffffff, Math.max(0, Math.sin(t * 3.4) - .7) * .5, 1, 0, b.roll);
    }
  }
  // A small flame over whoever the gas or the bombs would take if they went off now. Asked eight times a second, and always true.
  burnable(s, dt) {
    const b = s.b, t = this.time; this.far = Math.max(0, (this.far || 0) - dt);
    if (b.over || s.phase !== 'board' || !(b.gas || b.things.length)) { this.flames = null; return; }
    if ((this.askIn = (this.askIn || 0) - dt) <= 0 || !this.flames) { this.askIn = .12; this.flames = b.reach(); }
    const f = this.flames, put = (x, y, i) => this.flameC.put(x, y + this.oy, 1.1, Math.sin(t * 5 + i) * .3, 1.5 + Math.sin(t * 11 + i * 2) * .12, 0xffffff, 0, 1 + Math.sin(t * 9 + i) * .14, 0, Math.sin(t * 6 + i) * .1);
    if (f.hero) put(b.hero.x - (b.hero.gold ? 1.5 : 0), b.hero.y + 2.5, 0); // beside the count of his gold, not on it
    b.husks.forEach((h, i) => { if (f.husks[i] && !h.dead) put(h.x, h.y + 2.4, i + 1); });
    (b.L.cracks || []).forEach((c, i) => { const w = b.walls[c]; if (f.cracks[i] && !b.broken.includes(c)) put((w[0] + w[2]) / 2, (w[1] + w[3]) / 2 - .4, i + 3); });
  }
  // Pop-ups go between the board and the pot, in the drop between the belt and the chest: where nothing has to be read. Not over the bells, not over the pegs.
  gap() {
    const v = this.v3 ||= new T.Vector3(); v.set(this.cx, this.dv ? -3 : -2.1, 1).project(this.camera);
    const y = Math.round((1 - v.y) / 2 * root.clientHeight); if (Math.abs(y - (this.gy || 0)) > 2) { this.gy = y; root.style.setProperty('--vgap', y + 'px'); }
  }
  // Where the bells hang over this board: in the middle, but never behind the ring of a pin that sticks out of the top.
  hang(bd) { if (!this.s.easy) this.bellAt = bellSpots(bd, this.s.hung, this.s.marked); }
  bells(dt) {
    const s = this.s; if (s.easy) return;
    for (let i = 0; i < s.hung; i++) { const r = this.ring[i] = Math.max(0, this.ring[i] - dt), rung = i < s.bells; const x = this.bellAt?.[i] ?? this.cx + (i - (s.hung - 1) / 2) * 2.5; this.bellX ||= []; this.bellX[i] = damp(this.bellX[i] ?? x, x, 9, dt); this.bell.put(this.bellX[i], this.ctop - 3.6, .4, 0, 1.05, rung ? 0xf0402c : 0xffc23d, r > 0 ? .25 + Math.sin(this.time * 30) * .25 : 0, 1, 0, Math.sin(this.time * 22) * Math.min(.5, r * .5)); }
  }
  potDraw(dt, k) {
    const s = this.s, L = this.labels, dv = this.dv, tx = dv ? dv.potX() : this.cx, ty = dv ? dv.potY() : POTY; this.px = dv && !this.ride ? tx : damp(this.px, tx, 7, dt); this.py = damp(this.py, ty, 5, dt);
    this.tilt = Math.max(0, this.tilt - dt * 1.4); const tl = (dv ? dv.tip() : 0) - Math.sin(this.tilt * Math.PI) * .5; this.pot.position.set(this.px, this.py, 1); this.pot.rotation.z = tl; this.pot.scale.setScalar(dv ? dv.size() : 1 + this.bump * .06); this.bump = Math.max(0, (this.bump || 0) - dt * 5);
    this.lift.position.set(this.cx, (dv ? this.oy + POTY + LIFT : POTY), 1); this.lift.visible = !dv || this.ride > 0;
    const left = dv ? dv.inPot() : this.shown, n = left > 0 ? Math.max(3, Math.round(60 * (1 - Math.exp(-left / 90)))) : 0, sc = this.pot.scale.x, c0 = Math.cos(tl), s0 = Math.sin(tl);
    for (let i = 0; i < Math.min(60, n); i++) { const [x, y, z, a] = this.heap[i]; this.coin.put(this.px + (x * c0 - y * s0) * sc, this.py + (x * s0 + y * c0) * sc, 1 + z * sc, a, 2.1 * sc, 0xffffff, 0, 1, .5 + (i % 5) * .22, a); }
    // coins on their way from him to the pot
    let j = 0;
    for (const f of this.fly) {
      f.t += (k || 0) / .62; if (f.t < 0) { this.fly[j++] = f; continue; }
      if (f.t >= 1) { this.shown = f.last ? s.pot : Math.min(s.pot, this.shown + f.v); this.bump = 1; sfx('coin', { gap: .03, rate: note(4 + 7 * Math.min(1, j / 30)) * .8, vary: 0, vol: .5 }); continue; }
      const e = f.t * f.t; this.coin.put(f.x + (this.px - f.x) * e + Math.sin(f.t * 3.14) * f.w, f.y + (this.py + 3.6 - f.y) * f.t + Math.sin(f.t * 3.14) * 6, 2.5, f.t * 14, 2.3, 0xffffff, 0, 1, 1.4); this.fly[j++] = f;
    }
    this.fly.length = j; j = 0; if (this.gone) this.gone = Math.min(2, this.gone + (k || 0) * 1.3);
    for (const c of this.lost) { c.vy -= 30 * k; c.x += c.vx * k; c.y += c.vy * k; c.r += k * 9; if (c.y < -40) continue; this.coin.put(c.x, c.y, c.z, c.r, 2.2, 0xffffff, 0, 1, c.r * .7); this.lost[j++] = c; } this.lost.length = j;
    if (!dv) L.text(Math.round(this.shown), this.px, this.py + 1.55, 4, 2.1 + this.bump * .4, COL.coin);
  }
  words(s, bd, L, t) {
    const b = s.b, q = b.hero, full = q.gold >= b.need, hk = s.at.L.kill && b.husks.some(k => !k.dead), y = this.oy;
    this.h.bar(b.over < 0 ? 0 : q.gold / Math.max(1, b.need), this.task(s, b, full, hk));
    if (s.marked) { L.text('×2', bd.x0 + .4, bd.y1 + 1.9 + y, 1, 2.3, 0xffd23d); L.text('×2', bd.x1 - .4, bd.y1 + 1.9 + y, 1, 2.3, 0xffd23d); }
    if (!q.dead && s.phase === 'board' && q.gold > 0) L.text(q.gold, q.x, q.y + 2.7 + y, 1, 1.1, full ? COL.prize : COL.coin);
    if ((q.warm > .15 || this.fear > .35) && !b.over && s.phase === 'board') L.text('!', q.x + 1.5, q.y + 3.1 + y + Math.sin(t * 14) * .2, 2, 1.9, 0xff5a3c);
    if (full && hk) for (const k of b.husks) if (!k.dead) L.text('!', k.x, k.y + 3.1 + y + Math.sin(t * 6) * .2, 1, 1.6, COL.bad);
    this.names(s, bd, L, t);
    if (s.tip >= 0) { const u = bd.pins[s.tip].userData, p = b.pins[s.tip], x = u.slide ? (p.a[0] + p.b[0]) / 2 : u.rx, py = u.slide ? p.a[1] : u.ry; L.text('This', x + (u.slide ? 0 : clamp(bd.cx - x, -1.2, 1.2)), py + 1.7 + y + Math.sin(t * 7) * .2, 2, 1.1, COL.prize); }
  }
  // The line under the bar: everything the door wants, from the first moment on, and at the end what you would walk out with.
  task(s, b, full, hk) {
    const gold = b.hero.gold, husk = b.husks.length > 1 ? 'husks' : 'husk';
    if (b.over < 0) return s.phase === 'caught' ? 'Caught' : 'Gone';
    if (s.stuck) return 'Looks stuck: no order left that works';
    if (hk) return full ? `Gold done. Now stop the ${husk}` : `Gold ${gold} of ${b.need}, and stop the ${husk}`;
    if (!full) return `${s.at.L.kill ? `${b.husks.length > 1 ? 'Husks' : 'Husk'} gone. ` : ''}Gold ${gold} of ${b.need}`;
    if (s.choice && s.phase === 'won') return `You left with ${gold}`;
    if (s.choice) return `Leave with ${s.sight.now}, or go for ${s.sight.then}`;
    return `${gold} gold. ${s.phase === 'won' && s.beyond > 7 ? 'The rest is out of reach' : 'That is enough'}`;
  }
  // Who is who, and what lava and the husk do to him, each the first time it matters: a name and a few words, one after the other, until the first pin goes.
  names(s, bd, L, t) {
    const b = s.b, y = this.oy;
    const wait = 1.9;
    if (this.ride || b.over || s.phase !== 'board' || t - this.since < wait) return; // the title, or what the last board was worth, goes first
    const lava = s.at.L.fill.filter(f => f[0] === 'L').sort((p, q) => Math.abs((p[1] + p[3]) / 2 - b.hero.x) - Math.abs((q[1] + q[3]) / 2 - b.hero.x))[0];
    const all = [
      ['vnobody', b.hero, 'You', 'bring all the gold down here'],
      s.stage + s.tier > 0 && lava && ['vlava', { x: (lava[1] + lava[3]) / 2, y: lava[4] - 1.2 }, 'Lava', 'kills you, burns gold and husks'],
      b.husks[0] && !b.husks[0].dead && ['vhusk', b.husks[0], 'Husk', 'no wall between: it gets you'],
    ].filter(q => q && !S.seen[q[0]]);
    if (b.pulls) { for (const k of this.met || []) S.seen[k] = 1; this.met = null; return; }
    if (!all.length || window.__bot) return;
    const i = Math.floor((t - this.since - wait) / 2.6) % all.length, [key, f, name, line] = all[i]; (this.met ||= new Set()).add(key);
    const x = clamp(f.x, bd.x0 + line.length * .235, Math.max(bd.x0 + line.length * .235, bd.x1 - line.length * .235));
    const low = f.y < 3, at = low ? -2 : f.y + 3.75; // whoever stands on the ground gets his name under the board: over his head it would cover rings
    L.text(name, x, at + y, 2, 1.15, key === 'vnobody' ? COL.prize : COL.white); L.text(line, x, at - 1.05 + y, 2, .85, COL.white);
  }
}
