// The Fort on screen. The rules are in sim/fort.js; this turns them into toys, noise and warnings.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, callout, bossCard, theme, drive, voice } from './base.js';
import { FortSim, PLOTS, BOSSES, THEMES, STREAK, REACH, fortBot } from '../sim/fort.js';
import { CAMP_R } from '../sim/fort_siege.js';
import { doll, husk, bossGeo } from './models.js';
import { building, scenery, scatter, Rng } from './props.js';
import { COL } from '../core/fx.js';
import { back, clamp, fmt, hash } from '../core/rng.js';
import { el } from '../ui/ui.js';
import { bake, fortBuilding, archerY, ruin, fence, cart, stock, chestGeo, watchtower, palisade, theirGate, tent, drumHouse, roller, ramGeo, popupGeo, iceGeo, scarecrow, saleGeo } from './fort_props.js';
import { Marks } from './fort_marks.js';
import { Night } from './fort_night.js';

const FC = { grunt: 0x8a3463, runner: 0xa8476a, shield: 0x5b3f7a, thief: 0x3f5c6b, bomber: 0x3b2a3a, brute: 0x6b2447, roller: 0x7d4e3c };
const GHOST = { hearth: .46, wall: .46, tower: .56, frost: .72, mortar: .7, pack: 1.05, bow: 1.05, boots: 1.1 }; // how big the little copy on a plot is
const RED = 0xff5a7d, ROAD = [0xc99a63, 0xa8683f, 0xb9c6cf, 0x75608f, 0x6d4038];
const CREW = { shields: 0x35b5ab, wild: 0xe8663c };
export const yaw = a => Math.atan2(Math.cos(a), -Math.sin(a));
const word = (x, y) => Math.abs(x) > Math.abs(y) ? (x > 0 ? 'the right' : 'the left') : y > 0 ? 'the top' : 'below';
// A one-time line goes the moment it is no longer true, whatever time it had left.
const fight = s => s.phase === 'wave' || s.phase === 'push';
const HOLDS = {
  horn: s => fight(s) && s.hornC >= s.need(), hornwait: s => fight(s) && s.hornC < s.need(), cart: s => s.owed > 0, bounty: fight,
  over: s => s.h.stack >= s.h.cap, sneak: s => s.foes.some(f => f.sneak), runner: s => !!s.runner, hire: s => s.phase === 'push' && !s.st.hired,
};
const STACK = n => Math.min(.1, 2.7 / Math.max(1, n)); // how thick a coin is on your back: a full pack stays about as tall as you can see past
const poly = n => n > 0 ? '+' + n : '' + n;

export class FortView extends View {
  constructor(o) {
    super(o, { fov: 44, near: 30, far: 60, bits: 340 });
    const s = this.s = new FortSim(o), h = this.hud(); this.light({ size: 15 }); this.addSea({ y: -1.6, far: 75 });
    this.brief(o.name || 'The Fort', o.endless ? 'Hold as long as you can' : `Hold ${s.waves} waves, then take their camp`);
    this.help = s.twist === 'clock' ? 'Move with your thumb. You attack by yourself. Pick up coins, then stop on a marked plot to spend them. Waves come on the clock, ready or not.' : 'Move with your thumb. You attack by yourself. Pick up coins, then stand on a marked plot to spend them. The button calls the next wave early, or sounds the horn once kills have filled it.';
    this.ground(); this.crowds();
    this.cam = { x: s.h.x, z: -s.h.y };
    this.sway = [0, 0];
    this.look = { focus: .5, band: .3, soft: .34, blur: .85 };
    this.zoom = 1; this.pull = 0;
    this.meshes = new Map(); this.party = 0;
    this.fly = []; this.wait1 = [];
    this.marks = new Marks(this.camera); this.mendT = 0;
    if (s.twist === 'night') { this.night = new Night(this.scene); this.rig.sun.intensity *= .8; }
    h.box.classList.add('ft'); h.pill('c', 'coin', s.h.stack); h.pill('w', 'wave', '');
    this.stars = !s.endless && !o.waves; // the endless fort and the last one of all are not marked out of three
    if (this.stars) h.pill('t', 'star', '');
    h.gap(); this.pauseBtn();
    h.bar(1, 'The Hearth'); h.action('Wave 1<br>now', input);
    this.tipT = S.seen.fort ? 99 : 0;
  }

  // ---------- the island ----------
  ground() {
    const s = this.s, R = this.R, sc = this.scene, road = ROAD[this.o.region ?? 0], out = s.lanes[s.out], P = out.pts[0], RAD = 24, g = new Kit(), r = new Rng(hash(this.o.seed + 'f'));
    g.lathe([[RAD - .5, -.9], [RAD, -.6], [RAD, -.25], [RAD - .6, 0], [0, 0]], R.land, { seg: 48 }).lathe([[RAD - 1.4, -2.4], [RAD - .4, -.8]], R.side, { seg: 48 });
    if (!s.endless) g.lathe([[9.2, -.9], [9.6, -.5], [9.2, 0], [0, 0]], R.landD, { seg: 32, x: P.x, z: -P.y, y: -.01 }).lathe([[8.4, -2.4], [9.2, -.8]], R.side, { seg: 32, x: P.x, z: -P.y });
    g.cyl(6.9, 6.9, .04, road, { y: .005, seg: 40 }).cyl(6.2, 6.2, .04, R.land, { y: .02, seg: 40 }).cyl(2.4, 2.4, .04, road, { y: .035, seg: 26 });
    const parts = [{ geo: g.geo() }];
    for (const l of s.lanes) parts.push({ geo: ribbonGeo(l === out && !s.endless ? l.pts : l.pts.filter(p => Math.hypot(p.x, p.y) < 24.2), 1.95, road, .021) });
    const land = this.land = new T.Mesh(bake(parts), toy({ double: 1 })); land.receiveShadow = true; sc.add(land);
    const clear = (x, z) => {
      if (Math.hypot(x, z) < 9.8) return false;
      for (const l of s.lanes) for (let i = 0; i < l.pts.length; i += 2) if (Math.hypot(l.pts[i].x - x, -l.pts[i].y - z) < (l === out ? 4.7 : 2.9)) return false;
      return s.plots.every(p => Math.hypot(p.x - x, -p.y - z) > 1.6);
    };
    const tall = [], low = [];
    for (let i = 0; i < 3; i++) {
      const geo = scenery(this.o.region ?? 0, i);
      for (const q of scatter(r, [38, 20, 44][i], clear, RAD - 1.2)) (i < 2 ? tall : low).push({ geo, x: q.x, z: q.z, ry: q.r, s: q.s * [1.35, 1.1, 1][i] });
    }
    const a = new T.Mesh(bake(tall), toy()), b = new T.Mesh(bake(low), toy()); a.castShadow = a.receiveShadow = b.receiveShadow = true; sc.add(a, b);
    this.setFence(1);
  }
  setFence(lv) {
    const old = this.fence;
    if (old) { this.scene.remove(old); old.geometry.dispose(); }
    const m = this.fence = new T.Mesh(fence(lv, this.s.lanes.map(l => l.gate)), toy());
    m.castShadow = m.receiveShadow = true; this.scene.add(m);
  }
  crowds() {
    const sc = this.scene, K = () => new Kit(), glow = { cast: false, mat: { glow: 1.1 } }, W = C.white, tint = { tint: 1, flat: 1 };
    this.hero = new Crowd(sc, doll('hero', false), 1); this.crew = new Crowd(sc, doll('big'), 40);
    this.arch = new Crowd(sc, doll('archer'), 20, { cast: false });
    this.port = new Crowd(sc, doll('crew'), 18, { cast: false });
    this.foes = {}; for (const k of Object.keys(FC)) if (k !== 'roller') this.foes[k] = new Crowd(sc, husk(k), 90, { cast: k !== 'thief' && k !== 'bomber' });
    this.coins = new Crowd(sc, K().cyl(.2, .2, .075, C.gold, { seg: 9 }).cyl(.12, .12, .09, C.goldD, { seg: 6 }).geo(), 400, { cast: false });
    this.arrows = new Crowd(sc, K().box(.07, .07, .7, W, tint).geo(), 120, { cast: false, mat: { glow: 1.2 } });
    this.balls = new Crowd(sc, K().ball(.3, W, { tint: 1, seg: 8, rows: 6 }).geo(), 26, { cast: false });
    const pg = K();
    for (const [x, z, w, d] of [[-.62, -.95, .55, .12], [.62, -.95, .55, .12], [-.62, .95, .55, .12], [.62, .95, .55, .12], [-.95, -.62, .12, .55], [-.95, .62, .12, .55], [.95, -.62, .12, .55], [.95, .62, .12, .55], [-.95, 0, .12, .3], [.95, 0, .12, .3], [0, -.95, .3, .12], [0, .95, .3, .12]]) pg.box(w, .05, d, W, { x, z, ...tint });
    this.pads = new Crowd(sc, pg.geo(), 48, { cast: false, mat: { glow: 1 } });
    this.fill = new Crowd(sc, K().box(1.8, .04, 1.8, W, tint).geo(), 60, { cast: false, mat: { alpha: .55 } });
    this.disc = new Crowd(sc, K().add(new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2), W, { tint: 1 }).geo(), 30, { cast: false, mat: { glow: 1, alpha: .42 } });
    this.hoop = new Crowd(sc, K().add(new T.RingGeometry(.9, 1, 36).rotateX(-Math.PI / 2), W, { tint: 1 }).geo(), 40, { cast: false, mat: { glow: 1.1, alpha: .95 } });
    this.disc.m.renderOrder = 14; this.hoop.m.renderOrder = 15;
    this.chev = new Crowd(sc, K().box(.9, .05, .26, W, { x: -.34, ry: .62, ...tint }).box(.9, .05, .26, W, { x: .34, ry: -.62, ...tint }).geo(), 24, glow);
    this.hearth = new T.Mesh(building('hearth', 1), toy()); this.hearth.castShadow = this.hearth.receiveShadow = true; sc.add(this.hearth);
  }
  lazy(k, make) { return this['_' + k] ||= make(); } // crowds only some forts need are made the first time they are needed
  solo(k, geo) {
    let m = this['$' + k];
    if (!m) { m = this['$' + k] = new T.Mesh(geo(), toy()); m.castShadow = true; this.scene.add(m); }
    m.visible = true;
    return m;
  }

  // ---------- buildings: finished ones share one mesh, gates and anything still bouncing have their own ----------
  town(dt) {
    const s = this.s; let key = s.camp ? 1 : 0, live = 0;
    const mine = p => p.type === 'wall' || p.pop > 0 || p.type === 'watch' || p.type === 'ram' || p.type === 'hearth';
    for (const p of s.plots) {
      if (p.type === 'hearth') continue;
      if (p.lv && !mine(p)) key = (key * 31 + p.id * 17 + p.lv * 5 + (p.fork ? 3 : 0)) % 1e9;
      if (p.ruin) key = (key * 31 + p.id * 13 + 7) % 1e9;
    }
    if (key !== this.townKey) {
      this.townKey = key; const parts = [];
      for (const p of s.plots) {
        if (p.lv && !mine(p)) parts.push({ geo: this.geoOf(p), x: p.x, z: -p.y });
        if (p.ruin) for (const q of ruin(p)) parts.push({ ...q, x: p.x, z: -p.y, ry: (q.ry || 0) + (p.type === 'wall' ? yaw(s.lanes[p.lane].a) : 0) });
      }
      if (this.townM) { this.scene.remove(this.townM); this.townM.geometry.dispose(); this.townM = null; }
      if (parts.length) { const m = this.townM = new T.Mesh(bake(parts), toy()); m.castShadow = m.receiveShadow = true; this.scene.add(m); }
    }
    for (const p of s.plots) {
      const want = p.lv && mine(p) && p.type !== 'hearth' && p.type !== 'watch' && p.type !== 'ram', id = p.id;
      let m = this.meshes.get(id); const k = p.lv + (p.fork || '');
      if (m && (!want || m.userData.k !== k)) { this.scene.remove(m); this.meshes.delete(id); m = null; } if (!want) continue;
      if (!m) {
        m = new T.Mesh(this.geoOf(p), toy()); m.castShadow = m.receiveShadow = true;
        m.position.set(p.x, 0, -p.y); m.rotation.y = p.type === 'wall' ? yaw(s.lanes[p.lane].a) : 0;
        m.userData.k = k; this.scene.add(m);
        this.meshes.set(id, m);
      }
      const q = 1 - p.pop; m.scale.set(1, p.pop > 0 ? back(q) : 1 + p.fl * .06, 1);
      m.position.x = p.x + (p.type === 'wall' && p.fl > .1 ? Math.sin(this.time * 60) * .035 : 0); live++;
    }
  }
  geoOf(p) {
    const G = this.geos ||= new Map(), k = p.type + p.lv + (p.fork || '');
    if (!G.has(k)) { const g = fortBuilding(p); g.userData.keep = true; G.set(k, g); }
    return G.get(k);
  }

  // ---------- every frame ----------
  update(dt) {
    const s = this.s, h = s.h, k = this.tick(dt);
    if (k > 0 && !s.over) {
      input.mode = 'stick'; h.mx = input.x;
      h.my = -input.y;
      if (window.__bot != null && window.__bot !== 0) fortBot(s, window.__bot, k);
      else if (input.actHit) {
        if (s.hornC < s.need() && (s.phase === 'wave' || s.phase === 'push')) this.tip('hornwait', 'Kills fill the horn. Then it throws them back', 3.5, 1);
        s.action();
      }
      s.update(k);
    }
    if (this.stars && s.began && !this.told) { this.told = 1; this.tip('stars', 'Two more stars: beat the clock, and keep the hearth above the black mark', 7); }
    for (const e of s.ev) this.event(e); s.ev.length = 0; this.ask(s); this.draw(dt); this.fx(dt);
  }
  // One line, once ever. It only counts as told after it has really been on screen, and it does not wait for ever for its turn.
  // Two at the same moment take turns; something urgent (always) goes first.
  tip(key, text, sec = 6, always) {
    if (!always && (S.seen['f_' + key] || this.say1?.key === key || this.wait1.some(q => q.key === key))) return;
    const q = { text, t: sec, key, up: 0, till: this.time + sec + 14, always };
    if (this.say1 && !always) this.wait1.push(q); else this.say1 = q;
  }
  hornTip() { this.tip('horn', 'The horn is full. Tap it: it throws back everyone near you', 8); }
  say(line) { // two lines in a run at most, and one already heard comes back only now and then
    const n = this.said ||= new Set(); if (n.has(line) || n.size > 1 || (S.seen['v_' + line] && Math.random() < .7)) return;
    n.add(line); S.seen['v_' + line] = 1;
    setTimeout(() => !this.dead && !this.ended && voice(line), 700);
  }

  event(e) {
    const b = this.bits, L = this.labels, s = this.s, p = e.p, R = this.rings, at = (x, y) => [x, .5, -y];
    switch (e.e) {
      case 'pop': {
        const n = s.streak.n, m = e.m || 1;
        b.burst(...at(e.x, e.y), FC[e.k] || C.plum, e.k === 'boss' ? 50 : e.k === 'brute' || e.k === 'roller' ? 20 : 6, { v: e.k === 'boss' ? 8 : 3.4, s: e.k === 'grunt' ? .8 : 1.4 });
        if (m > 1) b.burst(...at(e.x, e.y), C.gold, m * 2, { v: 4.5, up: 6, glow: .7 });
        sfx('husk_pop', { vol: .5, gap: .04, rate: 1 + Math.min(.7, n * .022), vary: .12 });
        if (e.k === 'brute') this.shake.add(.15);
        if (e.mark) { sfx('coin', { vol: .7, rate: 1.4 }); L.pop('+9', e.x, 1.8, -e.y, COL.coin, 1); }
        if (e.k === 'roller') { this.shake.add(.5); this.punch(.6); sfx('door_burst'); callout('Timber', 'and everyone inside it', 'prize'); }
        if (e.k === 'boss') {
          this.shake.add(.9); this.slow = .9;
          this.punch(1.2); look.flash = .5;
          R.add(e.x, -e.y, 9, C.gold, .9);
          sfx('boss_roar', { rate: .7 });
          drive(.3);
        }
        break;
      }
      case 'coin':
        if (e.over) this.tip('over', 'Pack full. Whatever else you pick up goes home with you', 5);
        sfx('coin', { vol: .32, gap: .028, rate: .85 + Math.min(1, e.n / 40) * .7, vary: .03 }); this.cb = 1; break;
      case 'pay': sfx('coin_spend', { vol: .35, gap: .025, rate: .8 + e.k * .9, vary: 0 }); this.flyCoin(p, e.side); break;
      case 'build': this.built(e); break;
      case 'tier': this.tierUp(e); break;
      case 'wave':
        if (e.w === s.waves || e.theme === 'boss') { big('Wave ' + e.w, 'Something big is coming'); drive(.6); } else {
          big('Wave ' + e.w, s.d > 0 || s.endless ? THEMES[e.theme].name : 'of ' + s.waves); drive(Math.min(.5, e.w * .08));
        }
        sfx('horn');
        if (s.hornC >= s.need()) this.hornTip();
        if (s.good('bounty')) this.tip('bounty', 'Shoot the ones with a gold tag. Each tag is 9 coins', 6);
        break;
      case 'clear':
        sfx('confirm'); drive(0);
        if (!s.owed) toast('Clear. Coins by the hearth.');
        break;
      case 'sneak':
        callout('Behind you', 'they came over the back fence', 'bad');
        sfx('door_bang'); this.shake.add(.35);
        this.tip('sneak', 'Run back. They are after the hearth', 5, 1);
        break;
      case 'streak':
        callout(e.m > 2 ? 'Triple coins' : 'Double coins', e.m > 2 ? 'Do not get hit' : e.n + ' in a row', e.m > 2 ? 'huge' : 'prize');
        sfx('streak', { rate: e.m > 2 ? 1.3 : 1, vary: 0 });
        this.punch(e.m > 2 ? 1 : .55); drive(e.m > 2 ? .9 : .6);
        this.tip('streak', 'Kills close together pay double, then triple. Getting hit ends it', 7); break;
      case 'streakend':
        L.pop(e.n + ' IN A ROW', s.h.x, 3, -s.h.y, e.why === 'hit' ? COL.bad : COL.white, .75, { life: 1.3, jit: 0 });
        if (e.why === 'hit') sfx('hurt', { vol: .5 });
        drive(.2); break;
      case 'early':
        L.pop('+' + e.n, s.h.x, 2.4, -s.h.y, COL.coin, 1.1);
        sfx('horn', { vol: .7 });
        if (e.kept >= STREAK.x2) callout('Still going', 'your streak carries on', 'prize');
        break;
      case 'horn':
        R.add(e.x, -e.y, e.r + .4, C.gold, .5);
        R.add(e.x, -e.y, e.r * .75, C.cream, .7); sfx('horn');
        this.shake.add(.4); this.punch(.7);
        this.stop(.05); break;
      case 'hornfull': sfx('charge', { vol: .5 }); this.hornTip(); break;
      case 'spill': L.pop('-' + e.n, s.h.x, 2.4, -s.h.y, COL.bad, 1); sfx('spill'); this.shake.add(.25); this.hurtFx = 1; break;
      case 'herodown':
        b.burst(...at(e.x, e.y), C.gold, 24, { v: 6 });
        sfx('die');
        big('You are down', s.camp ? 'Back in a moment' : 'Back in a moment. Your coins are where you fell.');
        break;
      case 'hearth':
        sfx('hit_wood', { gap: .2 });
        this.shake.add(.1); this.hh = 1;
        this.hearthT = 2;
        if (s.hearth.hp < s.hearth.max * .4 && !this.warn) { this.warn = 1; toast('The hearth is failing. Get back to it.'); }
        break;
      case 'broke':
        b.burst(p.x, .7, -p.y, C.wood, 34, { v: 6, up: 6, s: 1.5 });
        sfx('door_burst'); this.shake.add(.5);
        toast(e.big ? 'The boulder went through the gate' : p.type !== 'wall' ? `The ${PLOTS[p.type].name.toLowerCase()} lost a level` : p.lv ? 'A gate gave way. It is weaker now' : 'A gate is down. Buy it again');
        break;
      case 'boom':
        if (e.foe || e.r > 2) R.add(e.x, -e.y, e.r, e.foe ? RED : 0xffb75e, .35);
        b.burst(...at(e.x, e.y), 0xffa04d, e.foe ? 12 : 8, { v: 5, glow: .6 });
        sfx('boom_small', { gap: .08, vol: .5 });
        this.shake.add(e.foe ? .16 : .06); break;
      case 'boulder': callout('Boulder', 'shoot the ones pushing it', 'bad'); sfx('boss_roar'); break;
      case 'rollback': callout('Down it goes', '', 'prize'); sfx('gate_good'); break;
      case 'smash':
        callout('Stone beats rock', '', 'prize');
        b.burst(e.x, 1, -e.y, C.stone, 40, { v: 7, s: 1.7 });
        sfx('door_burst'); this.shake.add(.7);
        break;
      case 'rockhit': b.burst(0, 1, 0, C.stone, 50, { v: 8, s: 2 }); sfx('boss_step'); this.shake.add(1); this.hearthT = 2; break;
      case 'shoot':
        sfx('shot_pea', { vol: e.me ? .3 : .12, gap: .07 });
        break;
      case 'mortar':
        case 'lob': sfx('shot_mortar', { vol: .42, gap: .1 });
        break;
      case 'clang':
        sfx('sword', { vol: .22, gap: .1 });
        break;
      case 'volley': // its name once; after that the sound is enough, and the road stays clear
        sfx('shot_scatter', { vol: .55 }); if (!this.named1) { this.named1 = 1; L.pop('VOLLEY', s.h.x, 2.8, -s.h.y, COL.coin, .6, { jit: 0 }); } break;
      case 'bump':
        sfx('hit_wood', { vol: .5, rate: 1.3 });
        b.burst(...at(e.x, e.y), C.cream, 4, { v: 4 });
        break;
      case 'ignite':
        sfx('fire', { vol: .5 });
        break;
      case 'stolen':
        toast('A thief got away with ' + e.n + ' coins');
        break;
      case 'crewdown':
        b.burst(...at(e.x, e.y), C.gold, 6);
        break;
      case 'recruit':
        sfx('tap', { vol: .4 });
        break;
        // the peddler
      case 'cart':
        if (e.first) { this.cartIn = 1; sfx('toll', { vol: .6 }); this.stockIds = null; }
        this.tip('cart', 'A peddler. Walk over to his cart and take one thing', 9);
        if (e.first) this.say('ann_17');
        break;
      case 'cartgo':
        this.cartIn = 0; this.wait1 = this.wait1.filter(q => q.key !== 'cart');
        if (this.say1?.key === 'cart') this.say1 = null;
        break;
      case 'take':
        sfx('evolve', { vol: .5 });
        this.shout(e.name, s.h.x, 3.2, -s.h.y, COL.prize, .7);
        R.add(s.h.x, -s.h.y, 2.6, C.prize, .5); break;
      case 'pair':
        setTimeout(() => this.dead || callout(p.name, p.text, 'huge'), 350);
        sfx('evolve'); this.punch(1);
        look.flash = .35;
        b.burst(s.h.x, 1, -s.h.y, C.prize, 26, { v: 6, up: 7, glow: .7 });
        break;
      case 'lucky':
        toast('In the lucky chest: ' + e.name);
        sfx('gate_good'); break;
      case 'interest':
        L.pop('INTEREST +' + e.n, s.h.x, 2.9, -s.h.y, COL.coin, .7, { life: 1.5, jit: 0 });
        break;
      case 'straw': b.burst(...at(e.x, e.y), 0xe6c06a, 26, { v: 5, up: 6 }); sfx('snap'); break;
      // the chest runner
      case 'runner':
        callout('Stop that chest', 'he is crossing the yard', 'prize');
        sfx('popup_big'); this.tip('runner', 'Drop him before he gets away and the chest is yours', 6);
        break;
      case 'caught':
        b.burst(...at(e.x, e.y), C.gold, 30, { v: 6, up: 7, glow: .5 });
        R.add(e.x, -e.y, 3, C.gold, .5); sfx('jar_burst');
        this.punch(.7); this.stop(.06);
        callout('Got him', 'pick up the chest', 'prize'); break;
      case 'gone': toast('He got away with the chest'); break;
      // bosses
      case 'boss': {
        const q = BOSSES[e.id];
        bossCard({ img: 'por_boss_' + (e.id + 1), name: q.name, line: q.line, ms: 2600 });
        sfx('boss_roar'); this.shake.add(.5);
        theme('boss'); this.bossTip = 14;
        this.slow = 1.1;
        if (e.id === 0) this.say('ann_19');
        break;
      }
      case 'stagger':
        this.shake.add(.5);
        this.stop(.08); this.punch(.8);
        sfx('stagger');
        b.burst(e.x, 2, -e.y, C.gold, 24, { v: 6, up: 6 });
        if (e.id === 2) callout('Tier ' + (e.stage + 1), 'more guards. Guards first', 'bad');
        else callout('He staggers', 'and he is not happy', ''); break;
      case 'wind': // someone heavy is about to come down inside the red
        sfx('charge', { vol: .4, gap: .25, rate: e.k === 'boss' ? .6 : .8 });
        if (e.jump) this.tip('leap', 'Big ones jump at you. Step out of the red circle', 4);
        break;
      case 'slam':
        R.add(e.x, -e.y, e.r, e.hero ? RED : C.cream, .4);
        b.burst(...at(e.x, e.y), 0xb99a72, e.big ? 26 : 16, { v: e.big ? 6 : 4.5, up: 3, s: 1.2 });
        sfx('boss_step', { vol: e.big ? .8 : .6, gap: .1 }); this.shake.add(e.big ? .4 : .28); break;
      case 'popup':
        sfx('popup_big'); this.popN = (this.popN || 0) + 1;
        if (this.popN < 3) callout(p.lv ? PLOTS[p.type].name + ' off' : 'Popup', 'shoot the popup. It bills you', 'bad');
        R.add(p.x, -p.y, 2.4, 0x3f7fd0, .4); break;
      case 'bill':
        sfx('coin_spend', { vol: .4, rate: .6 }); L.pop('-1', s.h.x, 2.6, -s.h.y, COL.bad, .85);
        this.fly.push({ x0: s.h.x, y0: 1.3, z0: -s.h.y, x: e.x, z: -e.y, t: 0 }); break;
      case 'popx':
        if (p?.lv) L.pop('BACK ON', e.x, 3, -e.y, COL.good, .6, { jit: 0 });
        sfx('close');
        b.burst(e.x, 1.4, -e.y, C.white, 20, { v: 5 });
        R.add(e.x, -e.y, 2, C.white, .3); break;
      case 'freeze':
        sfx('freeze');
        b.burst(p.x, 1.4, -p.y, 0xbfeaff, 22, { v: 4 });
        R.add(p.x, -p.y, 2.6, 0xbfeaff, .5); break;
      case 'thaw':
        sfx('ice');
        b.burst(p.x, 1.4, -p.y, 0xbfeaff, 26, { v: 6 });
        callout('Thawed', '', 'prize'); break;
      case 'target':
        sfx('charge', { vol: .6 });
        R.add(p.x, -p.y, 3, RED, .6); break;
      case 'rope':
        sfx('snap');
        callout('Rope', 'run through it', 'bad'); break;
      case 'cut':
        sfx('snap', { rate: 1.4 });
        sfx('gate_good'); this.punch(.7);
        this.stop(.06);
        b.burst(...at(e.x, e.y), C.cream, 18, { v: 5 });
        callout('Cut', '', 'prize'); break;
        // twists
      case 'dock':
        callout('Over the wall', 'bring that tower down', 'bad');
        sfx('door_bang'); this.shake.add(.4);
        break;
      case 'over':
        b.burst(...at(e.x, e.y), C.cream, 4);
        break;
      case 'sale': this.saleT = 12; if (s.t > .5) toast('Half price: ' + PLOTS[p.type].name + (p.lv ? ' ' + (p.lv + 1) : '')); this.say('ann_29'); break;
      // their camp
      case 'march': sfx('drum_big'); break;
      case 'push':
        this.cartK = 0; this.tip('hire', 'Coins left over? Outside their gate you can hire some of theirs', 7);
        big('Take theirs', s.has('watch') ? 'Pay their watchtowers and they shoot for you' : 'Break the gate. Stay off the red.');
        sfx('horn'); theme('siege');
        this.say('ann_28'); break;
      case 'taken':
        R.add(p.x, -p.y, 5, C.gold, .7);
        b.burst(p.x, 2.6, -p.y, C.gold, 30, { v: 6, up: 6 });
        callout('Yours now', 'and it shoots', 'prize'); this.punch(.7);
        sfx('gate_good'); break;
      case 'ram': this.ramT = 0; sfx('charge'); break;
      case 'hired':
        callout('Hired', 'three fewer for him', 'prize'); sfx('gate_good');
        R.add(p.x, -p.y, 3, C.gold, .5); b.burst(p.x, 1, -p.y, C.gold, 24, { v: 5, up: 6 }); break;
      case 'tgate':
        b.burst(e.x, 1, -e.y, 0x7a4a68, 50, { v: 8, up: 7, s: 1.7 });
        sfx('door_burst'); this.shake.add(.8);
        this.punch(1); this.stop(.08);
        callout('Their gate is down', 'take out both tents', 'prize'); break;
      case 'tent': b.burst(e.x, 1, -e.y, 0x8d4a72, 36, { v: 6, up: 6, s: 1.4 }); R.add(e.x, -e.y, 3.4, C.gold, .5); sfx('jar_burst'); this.shake.add(.4); break;
      case 'stage2':
        b.burst(e.x, 2.4, -e.y, 0x6b2447, 60, { v: 9, up: 9, s: 1.8 });
        sfx('drum_big'); sfx('boss_roar');
        this.shake.add(1); this.punch(1.2);
        this.slow = .5; big('That is a big drum', 'Read the red. Then hit it.');
        drive(1); break;
      case 'end': this.over(e); break;
    }
  }
  built(e) {
    const p = e.p, b = this.bits, name = p.fork && PLOTS[p.type].fork ? PLOTS[p.type].fork.find(f => f[0] === p.fork)[1] : PLOTS[p.type].name;
    b.burst(p.x, .4, -p.y, C.woodL, 20, { v: 5, up: 5 });
    this.rings.add(p.x, -p.y, 3, C.gold, .5); sfx('build');
    sfx('gate_good', { vol: .5 });
    this.shake.add(.15);
    if (p.type === 'watch' || p.type === 'ram') return;
    if (e.fork) {
      callout(name, PLOTS[p.type].fork.find(f => f[0] === p.fork)[2].toLowerCase(), 'prize'); this.punch(.8); sfx('evolve');
    } else this.shout(name + (p.lv > 1 ? ' ' + p.lv : ''), p.x, 2.6, -p.y, COL.good, .62);
    if (p.type === 'brazier') { sfx('fire'); b.burst(p.x, 1.2, -p.y, 0xff8a3c, 26, { v: 4, up: 6, glow: 1 }); }
  }
  // The camp goes up a size: time slows, the camera steps back, the fence is replaced post by post, and people come out to see.
  tierUp(e) {
    const b = this.bits;
    big(e.lv > 2 ? 'Stronghold' : 'Village', e.n ? e.n + ' new plots. Everything mended.' : 'Everything mended');
    this.slow = 1.1; this.pull = 2.6;
    this.party = 5.5; look.flash = .6;
    this.shake.add(.6); sfx('number_big');
    sfx('drum_big');
    setTimeout(() => this.dead || sfx('horn', { rate: 1.2 }), 420);
    for (const [r, d, c] of [[13, 1.2, C.gold], [9, .9, C.cream], [5, .7, C.gold]]) this.rings.add(0, 0, r, c, d);
    this.hearth.geometry.dispose(); this.hearth.geometry = building('hearth', e.lv);
    this.hp = 1;
    b.burst(0, 1.5, 0, C.gold, 60, { v: 10, up: 9 });
    b.burst(0, 1.5, 0, e.lv > 2 ? C.gold : C.teal, 40, { v: 7, up: 10 });
    this.setFence(e.lv); this.fenceT = 0;
    this.names = 1;
    if (e.lv === 2 && this.s.has('fork')) this.tip('fork', 'Third levels come in two kinds. Stand on the one you want', 8);
  }
  over(e) {
    const s = this.s, b = this.bits; if (!e.win) { big('The fire went out'); sfx('die'); this.finish(s.result(), 1.8); return; }
    const c = s.camp; this.won = 1;
    this.party = 9; big('Yours now');
    sfx('jar_burst'); sfx('number_big');
    this.shake.add(1); this.slow = 1;
    this.punch(1.4); look.flash = .7;
    for (let i = 0; i < 3; i++) b.burst(c.x, 1.5, -c.y, [C.gold, C.teal, 0xe2557f][i], 40, { v: 10, up: 9 + i * 2, s: 1.6 });
    this.rings.add(c.x, -c.y, 11, C.gold, 1.1); this.rings.add(c.x, -c.y, 7, C.cream, .8);
    this.finish(s.result(), 2.8);
  }
  flyCoin(p, side) {
    const h = this.s.h, q = this.s.pads(p)[side || 0] || p;
    if (this.fly.length < 30) this.fly.push({ x0: h.x, y0: .7 + h.stack * STACK(h.stack), z0: -h.y, x: q.x, z: -q.y, t: 0 });
  }

  draw(dt) {
    const s = this.s, h = s.h; this.labels.begin(); this.camera_(dt); this.town(dt); this.disc.begin(); this.hoop.begin(); this.chev.begin();
    this.drawPlots(); this.ghosts(); this.drawEdge(); this.drawHearth(dt);
    this.drawPeople(dt); this.drawFoes();
    this.drawShots();
    if (s.camp) this.drawCamp(dt);
    this.drawSigns(dt); this.drawTwist(dt);
    this.disc.end(); this.hoop.end();
    this.chev.end(); this.drawMarks();
    this.drawHud(dt);
    if (this.party > 0) this.party -= dt;
  }
  camera_(dt) {
    const s = this.s, h = s.h, C0 = this.cam, cam = this.camera, ld = .9;
    let tx = h.x + (h.mv ? Math.cos(h.face) : 0) * ld, tz = -h.y - (h.mv ? Math.sin(h.face) : 0) * ld, z = 1;
    if (h.dead > 0) { const q = s.rally(); tx = q.x; tz = -q.y; }
    if (this.won) { tx = s.camp.x; tz = -s.camp.y; }
    this.pull = Math.max(0, this.pull - dt);
    if (this.pull > 0) { z = 1.42; tx *= .4; tz *= .4; }
    else if (s.camp) z = s.camp.stage > 1 ? 1.16 : 1.08;
    else if (this.bossOn) z = 1.08;
    this.zoom = damp(this.zoom, z, 3, dt); C0.x = damp(C0.x, tx, 4, dt);
    C0.z = damp(C0.z, tz, 4, dt);
    cam.position.set(C0.x, 20.5 * this.zoom, C0.z + 14.4 * this.zoom); cam.lookAt(C0.x, 0, C0.z - .6); this.rig.follow(C0.x, 0, C0.z - 1);
  }

  // ---------- plots ----------
  drawPlots() {
    const s = this.s, h = s.h, P = this.pads, F = this.fill, L = this.labels, t = this.time; P.begin();
    F.begin(); this.nearPlot = null;
    this.forkAt = this.nearestFork(); let bestD = 2.3;
    const Pre = this.previews ||= {};
    for (const k in Pre) Pre[k].begin();
    for (const p of s.plots) {
      if (p.type === 'wall' && p.lv && p.hp < p.max) bar(L, p.x, 2.2, -p.y, p.hp / p.max);
      if (!s.open(p) || (p.type === 'watch' && !s.camp)) continue;
      const age = s.t - p.born;
      if (age < 0) continue;
      const c = s.cost(p), pads = s.pads(p), up = p.lv > 0 && p.type !== 'hearth', F2 = pads.length > 1, can = h.stack >= c - p.paid, drop = age < .35 && p.born > 0 ? (1 - age / .35) ** 2 * 4 : 0;
      for (const q of pads) {
        const near = Math.hypot(q.x - h.x, q.y - h.y);
        if (up && near > 7.5) continue;
        const on = !s.lock && s.on?.p === p && s.on.side === q.side, x = q.x, z = -q.y, sc = (up ? .74 : 1) * (1 + (on ? .08 : 0) + Math.sin(t * 3 + p.id) * .015), sale = s.sale === p;
        P.put(x, .05 + drop, z, 0, sc, on ? 0xffd45e : sale ? 0xff7a8f : can ? 0xfff1d6 : 0xcdbfa8);
        F.put(x, .04 + drop, z, 0, sc, on ? C.goldD : 0x4a3a32);
        if (p.paid > 0) { F.put(x, .06 + drop, z + (1 - p.paid / c) * .9 * sc, 0, sc, C.gold); F.a[(F.n - 1) * 16 + 10] *= p.paid / c; }
        L.text(c - p.paid, x, .2, z + (F2 ? .25 : up ? 0 : p.ruin ? .1 : .46), up ? .62 : .82, can ? COL.coin : COL.white);
        if (p.type === 'hire') L.text('HIRE 3', x, .9, z - 1, .5, COL.prize);
        if (F2 && p === this.forkAt) this.preview(p, q.side, x, z);
        if (near < bestD) { bestD = near; this.nearPlot = { p, side: q.side }; }
        if (sale) {
          const G = this.lazy('sale', () => new Crowd(this.scene, saleGeo(), 3, { cast: false }));
          this.saleOn = 1; G.begin();
          G.put(x + .95, 1.3 + Math.sin(t * 4) * .08, z - .8, 0, 1.15 + Math.sin(t * 6) * .05, 0xffffff, 0, 1, .6);
          G.end(); L.text('-50%', x + .95, 1.42 + Math.sin(t * 4) * .08, z - .74, .62, COL.white);
        }
      }
    }
    if (this._sale && !this.saleOn) { this._sale.begin(); this._sale.end(); } this.saleOn = 0; for (const k in Pre) Pre[k].end(); P.end(); F.end();
  }
  // Every plot not bought yet carries a small copy of what it will be, so nobody has to walk up to it to find out.
  ghosts() {
    const s = this.s, list = s.plots.filter(p => (!p.lv || p.type === 'hearth') && !p.ruin && p.px == null && s.open(p) && s.t - p.born > .3), key = list.map(p => p.id * 4 + p.lv).join();
    if (key !== this.ghostKey) {
      this.ghostKey = key; const old = this.ghostM;
      if (old) { this.scene.remove(old); old.geometry.dispose(); this.ghostM = null; }
      if (list.length) {
        const m = this.ghostM = new T.Mesh(bake(list.map(p => ({ geo: p.type === 'hearth' ? building('hearth', p.lv + 1) : fortBuilding({ type: p.type, lv: 1 }), x: p.x, z: -p.y - .42, y: .06, s: GHOST[p.type] || .66, ry: p.type === 'wall' ? 0 : .35 }))), toy());
        this.scene.add(m);
      }
      // after the camp has grown they also say their names, once
      if (this.names) for (const p of list) if (s.t - p.born < .6 && p.type !== 'hearth' && !p.named) { p.named = 1; this.labels.pop(PLOTS[p.type].name, p.x, 1.6, -p.y - .5, COL.prize, .56, { life: 2.6, jit: 0, up: .5 }); }
    }
    if (this.ghostM) this.ghostM.position.y = Math.sin(this.time * 2.4) * .04;
  }
  // The end of your side: a painted line that shows itself as you come near it.
  drawEdge() {
    const s = this.s, h = s.h, r = Math.hypot(h.x, h.y), k = s.camp ? 0 : clamp((r - REACH + 4.5) / 2.5, 0, 1);
    if (!k && !this._edge) return;
    const E = this.lazy('edge', () => new Crowd(this.scene, new Kit().box(1.05, .06, .3, C.white, { tint: 1, flat: 1 }).geo(), 16, { cast: false, mat: { glow: 1.05 } })), R = REACH + .9, st = 1.55 / R, a0 = Math.round(Math.atan2(h.y, h.x) / st);
    E.begin();
    if (k) for (let i = -6; i <= 6; i++) {
      const a = (a0 + i) * st, n = k * (1 - Math.abs(i) / 9);
      E.put(Math.cos(a) * R, .06, -Math.sin(a) * R, a + Math.PI / 2, n * (r > REACH - .15 ? 1.1 + Math.sin(this.time * 14) * .08 : 1), (a0 + i) & 1 ? RED : 0xfff1d6);
    }
    E.end();
    const o = s.at(s.lanes[s.out], s.lanes[s.out].gs - (R - 8.2));
    const room = !s.foes.some(f => Math.hypot(f.x - o.x, f.y - o.y) < 9); // never written across somebody who is coming
    if (k > .3 && room && !s.endless && Math.hypot(o.x - h.x, o.y - h.y) < 6) this.labels.text('THEIR SIDE. NOT YET', o.x, .5, -o.y - .9, .6, COL.bad, k);
  }
  nearestFork() {
    const h = this.s.h; let b = null, bd = 4.6;
    for (const p of this.s.plots) if (this.s.forked(p) && this.s.open(p)) for (const q of this.s.pads(p)) {
      const d = Math.hypot(q.x - h.x, q.y - h.y);
      if (d < bd) { bd = d; b = p; }
    }
    return b;
  }
  preview(p, side, x, z) { // what each side of a fork turns into, small, above its pad
    const f = PLOTS[p.type].fork[side], C2 = this.previews[f[0]] ||= new Crowd(this.scene, fortBuilding({ type: p.type, lv: 3, fork: f[0] }), 6, { cast: false });
    if (C2.n === 0 && !C2.on) { C2.begin(); }
    C2.put(x, .75 + Math.sin(this.time * 2.4 + side * 2) * .07, z - .42, Math.sin(this.time * .9 + side) * .5 + (p.type === 'wall' ? .2 : 0), p.type === 'wall' ? .34 : .5, 0xffffff);
    this.labels.text(f[1].toUpperCase(), x + (side ? .35 : -.35), 2.5 + side * .5, z - .5, .46, COL.prize);
  }
  drawHearth(dt) {
    const s = this.s, m = this.hearth; this.hh = Math.max(0, (this.hh || 0) - dt * 5);
    this.hp = Math.max(0, (this.hp || 0) - dt * 1.1);
    m.scale.set(1 + this.hh * .03, this.hp > 0 ? back(1 - this.hp) : 1 - this.hh * .04, 1 + this.hh * .03);
    if (Math.random() < dt * 5) this.bits.burst(.5, 2.6, -.2, 0xd8d2cc, 1, { v: .3, up: 1.2, g: -1, s: .9, life: 1.4 });
    if (this.fenceT != null) {
      this.fenceT += dt * 1.5; this.fence.scale.y = this.fenceT < 1 ? Math.max(.01, back(this.fenceT)) : 1; if (this.fenceT >= 1) this.fenceT = null;
    }
    if (this.hearthT > 0) this.hearthT -= dt;
  }

  // ---------- people ----------
  drawPeople(dt) {
    const s = this.s, h = s.h, t = this.time, L = this.labels, H = this.hero, C1 = this.coins, K = this.crew, A = this.arch, Q = this.port; H.begin();
    if (h.dead <= 0) {
      const face = h.aimT > 0 ? yaw(h.aim) : yaw(h.face), blink = h.inv > 0 && Math.sin(t * 30) > 0, jump = Math.max(0, 1 - Math.abs(Math.hypot(h.x, h.y) - 8.2) / .8), gate = s.lanes.some(l => Math.hypot(h.x - l.gate.x, h.y - l.gate.y) < 1.9);
      H.hop(h.x, -h.y, this.yw = dampAng(this.yw || 0, face, 14, dt), 1.2, 0xffc23d, h.walk * .52, h.mv > .05, blink ? .5 : h.fl, gate ? 0 : jump * 1.1, h.mv * .1);
      if (h.hp < h.max) bar(L, h.x, 2.1, -h.y, h.hp / h.max);
      this.streakRing(h, t);
    }
    H.end(); C1.begin();
    for (const w of s.porters) for (let i = 0; i < Math.min(9, Math.ceil(w.n / 2)); i++) C1.put(w.x - Math.sin(yaw(w.face || 0)) * .34, .6 + i * .1, -w.y - Math.cos(yaw(w.face || 0)) * .34, i, 1, 0xffffff);
    for (const c of s.coins) C1.put(c.x, .07 + c.z, -c.y, c.t * 5, c.v > 1 ? 1.85 : 1.15, 0xffffff, 0, 1, c.z > .05 ? c.t * 9 : 0);
    // the stack on your back, bending with momentum
    const vx = h.mv ? Math.cos(h.face) * h.mv : 0, vz = h.mv ? -Math.sin(h.face) * h.mv : 0;
    this.sway[0] = damp(this.sway[0], vx, 3.2, dt); this.sway[1] = damp(this.sway[1], vz, 3.2, dt);
    if (h.dead <= 0) {
      // It never stands between you and the camera: when your back is turned to us it rides on the shoulder instead.
      const n = Math.min(70, h.stack), a = this.yw, away = Math.max(0, -Math.cos(a)), want = Math.abs(Math.sin(a)) > .12 ? -Math.sign(Math.sin(a)) : Math.sign(this.sideK || 1);
      this.sideK = damp(this.sideK || 1, want, 9, dt);
      const bx = h.x - Math.sin(a) * .42 * (1 - away) + this.sideK * .66 * away, bz = -h.y - Math.max(-.1, Math.cos(a)) * .42 - away * .06, step = STACK(n), hop = h.mv > .05 ? Math.abs(Math.sin(h.walk * .52 * Math.PI)) * .26 : 0;
      for (let i = 0; i < n; i++) {
        const q = i / 40, w = q * q * 1.5, wob = Math.sin(t * 9 - i * .16) * .05 * q * (.3 + h.mv);
        C1.put(bx - this.sway[0] * w + wob, .62 + hop * (1 - q * .5) + i * step + (this.cb || 0) * .05 * q, bz - this.sway[1] * w, i, 1.15, 0xffffff);
      }
    }
    this.cb = Math.max(0, (this.cb || 0) - dt * 6);
    for (const f of this.fly) {
      f.t += dt * 4.5; const u = f.t;
      C1.put(f.x0 + (f.x - f.x0) * u, f.y0 * (1 - u) + Math.sin(u * 3.14) * 1.2, f.z0 + (f.z - f.z0) * u, u * 9, 1.15, 0xffffff, 0, 1, u * 8);
    }
    this.fly = this.fly.filter(f => f.t < 1); C1.end();
    K.begin();
    for (const c of s.crew) {
      K.hop(c.x, -c.y, yaw(c.face), 1.05 + Math.min(2, c.lv) * .07 + (c.fork === 'shields' ? .16 : c.fork ? -.06 : 0), c.rage ? 0xffdf6e : CREW[c.fork] || (c.home === -2 ? 0xb9c2c6 : 0xffb92e), c.ph + t * (c.mv ? 2.4 : 0), c.mv, c.fl * .7, c.thrown > .5 ? Math.sin((c.thrown - .5) * 7.8) * .9 : 0, c.thrown > 0 ? -.7 : (c.lun || 0) * .5 + (c.fork === 'wild' && c.mv ? .25 : 0));
      if (c.hp < c.max) bar(L, c.x, 1.7, -c.y, c.hp / c.max, .5);
    }
    K.end();
    A.begin();
    for (const p of s.plots) if ((p.type === 'tower' || p.type === 'watch') && p.lv && !p.pop && p.fork !== 'firepot') A.put(p.x, archerY(p), -p.y, yaw(p.aim ?? s.lanes[p.lane].a), p.fork ? 1.12 : .95, p.popup || p.ice ? 0x9a948e : p.fork ? 0x35b5ab : 0xffb92e);
    if (s.helper && h.dead <= 0) A.hop(s.helper.x, -s.helper.y, yaw(s.helper.face), 1, 0x35b5ab, t * 2.6, s.helper.mv);
    A.end();
    Q.begin();
    for (const w of s.porters) { Q.hop(w.x, -w.y, yaw(w.face || 0), .85, 0xe0a24a, w.ph, w.mv); }
    if (this.party > 0) {
      const c = this.won ? s.camp : { x: 0, y: 0 }, n = this.won ? 10 : 8, k = Math.min(1, this.party);
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + .4, r = (this.won ? 3.4 : 3) + (i % 2) * .5;
        Q.hop(c.x + Math.cos(a) * r, -(c.y + Math.sin(a) * r), Math.atan2(-Math.cos(a), Math.sin(a)) + Math.PI, .95 * k, [0xffb92e, 0x35b5ab, 0xe2557f, 0xb277d6][i % 4], t * 2.2 + i * .37, 1);
      }
    }
    Q.end();
  }
  streakRing(h, t) { // the ring round your feet is the time left; the number is what a coin is worth
    const s = this.s, n = s.streak.n;
    if (n < 3) return;
    const m = s.mult(), k = Math.max(0, s.streak.t / STREAK.hold), quiet = s.phase === 'calm' || s.phase === 'muster', c = m > 2 ? 0x9ff5ec : m > 1 ? 0xffd45e : 0xfff1d6;
    this.hoop.put(h.x, .08, -h.y, 0, .55 + (quiet ? 1 : k) * .75, c);
    if (m > 1) this.hoop.put(h.x, .07, -h.y, 0, 1.36, c);
    const L = this.labels, y = h.hp < h.max ? 2.65 : 2.35;
    if (m > 1) {
      L.text('×' + m, h.x + .1, y, -h.y, 1.15 + Math.sin(t * 9) * .05, m > 2 ? COL.prize : COL.coin);
      if (!this.nearPlot) L.text(n, h.x + 1.4, y + .1, -h.y, .5, COL.white);
    } else if (!this.nearPlot) L.text(n + ' IN A ROW', h.x, y, -h.y, .5, COL.white, .9); // a bare number would read as part of a price
    if (m > 2 && Math.random() < .3) this.bits.burst(h.x, .6, -h.y, C.gold, 1, { v: 1.5, up: 3, glow: .8 });
  }
  drawFoes() {
    const s = this.s, t = this.time, L = this.labels, X = this.foes, dark = s.lights;
    const thick = this.thick = s.foes.length > (this.thick ? 38 : 48); // a really big crowd goes without shadows; nobody can see the ground anyway
    for (const q in X) { X[q].begin(); X[q].m.castShadow = !thick && q !== 'thief' && q !== 'bomber'; }
    let B = null, Ro = null;
    const E = dark ? this.lazy('eyes', () => {
      const c = new Crowd(this.scene, new Kit().box(.1, .13, .04, C.white, { x: .1, tint: 1, flat: 1 }).box(.1, .13, .04, C.white, { x: -.1, tint: 1, flat: 1 }).geo(), 90, { cast: false, mat: { glow: 1.5, alpha: .99 } });
      c.m.renderOrder = 13;
      return c;
    }) : null;
    E?.begin();
    for (const f of s.foes) {
      if (f.k === 'boss') { B = f; continue; }
      if (f.k === 'roller') {
        Ro ||= this.lazy('roller', () => new Crowd(this.scene, roller(), 4));
        if (!Ro.open) { Ro.begin(); Ro.open = 1; }
        const sway = f.dock ? 0 : Math.sin(t * 5) * .02;
        Ro.put(f.x, Math.abs(Math.sin(t * 5)) * .05, -f.y, yaw(f.face), 1.12, 0xffffff, f.fl * .5, 1, 0, sway);
        L.text(Math.ceil(f.hp), f.x, 4.5, -f.y, 1, COL.bad);
        if (f.burn > 0 && Math.random() < .4) this.bits.burst(f.x, 2.4, -f.y, 0xff8a3c, 1, { v: 1, up: 3, glow: 1 });
        continue;
      }
      const J = f.leap, duck = J && J.t < J.T - .62 ? Math.min(1, J.t * 4) : 0; // down on his heels before he jumps
      const sc = f.k === 'brute' ? 1.75 * (1 - duck * .15) : f.st === 'guard' ? 1.12 : 1.02, col = f.burn > 0 ? 0xe8623a : f.slow > 0 ? 0x7da7c9 : f.stun > 0 ? 0xc9b8c4 : FC[f.k];
      X[f.k].hop(f.x, -f.y, yaw(f.face), sc, col, f.ph * .55, f.mv, f.fl * .8, f.sneak ? Math.max(0, 1 - Math.abs(Math.hypot(f.x, f.y) - 8.2)) * 1.3 : f.z || 0, J ? duck * .4 : f.mv ? .1 : .1 + Math.sin(t * 12 + f.ph) * .2);
      if (f.mark) {
        const m = this.lazyMark ||= new Crowd(this.scene, new Kit().cyl(.3, .3, .08, C.gold, { rx: Math.PI / 2, seg: 12 }).cyl(.18, .18, .11, C.goldD, { rx: Math.PI / 2, seg: 8 }).geo(), 8, { cast: false, mat: { glow: 1.1 } });
        if (!m.open) { m.begin(); m.open = 1; }
        m.put(f.x, 1.85 + Math.sin(t * 5 + f.ph) * .08, -f.y, Math.sin(t * 3 + f.ph) * .8, 1.2, 0xffffff);
      }
      if (f.burn > 0 && Math.random() < .12) this.bits.burst(f.x, .9, -f.y, 0xff8a3c, 1, { v: .8, up: 2.4, glow: .3, g: 2 });
      if (f.k === 'brute' && f.hp < f.max) bar(L, f.x, 2.4, -f.y, f.hp / f.max);
      if (E && f.burn <= 0 && !s.lit(f.x, f.y)) {
        const a = yaw(f.face), z = f.k === 'brute' ? 1.45 : .84; E.put(f.x + Math.sin(a) * .3 * sc, z, -f.y + Math.cos(a) * .3 * sc, 0, sc, 0xffd96a);
      }
    }
    E?.end();
    if (this.lazyMark) { if (!this.lazyMark.open) this.lazyMark.begin(); this.lazyMark.end(); this.lazyMark.open = 0; }
    if (this._roller) { if (!Ro) this._roller.begin(); this._roller.end(); this._roller.open = 0; }
    const r = s.runner;
    if (r) {
      X.thief.hop(r.x, -r.y, yaw(r.face), 1.35, 0x2f9e6b, r.ph * .55, 1, r.fl * .7, 0, .25);
      L.text(Math.ceil(r.hp), r.x, 2.9, -r.y, .7, COL.prize);
      this.hoop.put(r.x, .08, -r.y, 0, 1.1 + Math.sin(t * 8) * .1, 0x9ff5ec);
    }
    for (const q in X) X[q].end(); this.drawChest(r, t); this.drawBoss(B); this.drawRock();
  }
  drawChest(r, t) {
    const c = this.s.chest;
    if (!r && !c) { if (this.$chest) this.$chest.visible = false; return; }
    const m = this.solo('chest', chestGeo);
    if (r) {
      m.position.set(r.x, 1.25 + Math.abs(Math.sin(r.ph * 1.7)) * .2, -r.y); m.rotation.y = yaw(r.face); m.scale.setScalar(1);
    } else {
      m.position.set(c.x, .1 + Math.abs(Math.sin(t * 3)) * .25, -c.y); m.rotation.y = t;
      m.scale.setScalar(1.25); this.hoop.put(c.x, .08, -c.y, 0, 1.3 + Math.sin(t * 5) * .12, 0x9ff5ec);
    }
  }
  drawBoss(B) {
    const s = this.s, t = this.time, L = this.labels; this.bossOn = !!B; if (!B) { if (this.boss) this.boss.visible = false; } else {
      if (!this.boss || this.boss.userData.i !== B.boss) {
        if (this.boss) { this.scene.remove(this.boss); this.boss.geometry.dispose(); }
        this.boss = new T.Mesh(bossGeo(B.boss), toy()); this.boss.userData.i = B.boss;
        this.boss.castShadow = true; this.scene.add(this.boss);
      }
      const m = this.boss, st = B.stun > 0;
      // Standing still he is hitting somebody: he throws himself into it, and you see it land.
      const J = B.leap, duck = J && J.t < J.T - .62 ? Math.min(1, J.t * 3) : 0, busy = !st && !J && !B.mv && !s.rope, sw = busy ? Math.max(0, Math.sin(t * 6)) ** 2 : 0;
      if (busy && sw > .9 && !this.swung) { this.shake.add(.1); sfx('hit_wood', { vol: .5, rate: .7, gap: .3 }); this.bits.burst(B.x + Math.cos(B.face) * 1.7, .5, -B.y - Math.sin(B.face) * 1.7, 0xd8c29a, 7, { v: 3.4, up: 2.5 }); }
      this.swung = sw > .5;
      m.visible = true; m.position.set(B.x, st ? 0 : J ? B.z || 0 : busy ? 0 : Math.abs(Math.sin(t * 3)) * .3, -B.y);
      m.rotation.order = 'YXZ'; m.rotation.set(sw * .3 - duck * .12 - (s.rope ? .14 : 0), yaw(B.face), st ? Math.sin(t * 22) * .07 : 0);
      const big1 = 2.9 * (1 + B.fl * .03); m.scale.set(big1, big1 * (1 - duck * .14), big1);
      const at = this.fit(fmt(Math.ceil(B.hp)), 1.2, B.x, 4.8, -B.y, 170); // his number stays below the counters
      if (at) L.text(fmt(Math.ceil(B.hp)), at.x, at.y, at.z, 1.2, B.guard ? 0xb9c2c6 : COL.bad);
      if (B.guard) {
        this.hoop.put(B.x, .09, -B.y, 0, 2.2 + Math.sin(t * 6) * .06, 0xb9c2c6);
        const g = this.fit('GUARDS FIRST', .5, B.x, 5.8, -B.y, 170); if (g) L.text('GUARDS FIRST', g.x, g.y, g.z, .5, COL.white);
      }
      if (B.tgt?.lv && B.boss === 3) {
        const p = B.tgt;
        for (const k of [0, .5]) this.hoop.put(p.x, .09, -p.y, 0, 2.2 - (t * .7 + k) % 1 * 1.1, RED);
        L.text('HIS TARGET', p.x, 3.4, -p.y, .5, COL.bad);
        if (B.smash > 0) bar(L, p.x, 3, -p.y, 1 - B.smash / 5);
      }
    }
    const G = s.popups.length || this._pop ? this.lazy('pop', () => new Crowd(this.scene, popupGeo(), 4)) : null;
    if (G) {
      G.begin();
      for (const q of s.popups) {
        q.fl = Math.max(0, q.fl - .1);
        G.put(q.x, Math.sin(t * 3 + q.x) * .06, -q.y, Math.sin(t * 2) * .05, 1 + q.fl * .08, 0xffffff, q.fl * .5);
        bar(L, q.x, 3.3, -q.y, q.hp / q.max);
        const str = q.p.lv ? 'SWITCHED OFF' : 'NOT FOR SALE', at = this.fit(str, .5, q.x, 3.9, -q.y); if (at) L.text(str, at.x, at.y, at.z, .46, COL.bad);
      }
      G.end();
    }
    const ice = s.plots.some(p => p.ice);
    if (ice || this._ice) {
      const I = this.lazy('ice', () => new Crowd(this.scene, iceGeo(), 4, { cast: false, mat: { alpha: .62 } }));
      I.begin();
      for (const p of s.plots) if (p.ice) {
        I.put(p.x, 0, -p.y, 0, 1.05 + Math.sin(t * 4) * .015, 0xffffff); L.text('FROZEN', p.x, 3.2, -p.y, .55, 0xbfeaff);
      }
      I.end();
    }
    const O = s.rope;
    if (O || this._rope) {
      const W = this.lazy('rope', () => new Crowd(this.scene, new Kit().box(.2, .2, 1, C.white, { tint: 1, flat: 1 }).geo(), 16, { cast: false, mat: { glow: 1.05 } }));
      W.begin();
      if (O) {
        const dx = O.p.x - O.x, dy = O.p.y - O.y, l = Math.hypot(dx, dy), n = 14, a = yaw(Math.atan2(dy, dx));
        for (let i = 0; i < n; i++) {
          const u = (i + .5) / n;
          W.put(O.x + dx * u, 1.2 - Math.sin(u * 3.14) * .45 + Math.sin(t * 40 + i) * .03, -(O.y + dy * u), a, l / n, i % 2 ? 0xff6a7d : 0xfff1d6, 0, 1);
        }
        const u = .5;
        L.text('RUN THROUGH', O.x + dx * u, 2.1, -(O.y + dy * u), .52 + Math.sin(t * 9) * .04, COL.white);
        bar(L, O.p.x, 2.7, -O.p.y, 1 - O.t / O.T);
      }
      W.end();
    }
  }
  drawRock() {
    const s = this.s, R = s.boulder, t = this.time;
    if (!R || R.x == null) { if (this.$rock) this.$rock.visible = false; if (this._push) { this._push.begin(); this._push.end(); } return; }
    const m = this.solo('rock', () => new Kit().ball(1.55, C.stone, { seg: 11, rows: 8 }).ball(.6, C.stoneD, { x: .9, y: .6, z: .5, seg: 7, rows: 5 }).ball(.5, C.stoneD, { x: -.8, y: -.5, z: .7, seg: 7, rows: 5 }).geo()), G = this.lazy('push', () => new Crowd(this.scene, husk('brute', false), 3));
    G.begin(); m.position.set(R.x, 1.5, -R.y);
    const ax = this.ax ||= new T.Vector3(); ax.set(-Math.sin(R.a), 0, -Math.cos(R.a));
    m.quaternion.setFromAxisAngle(ax, R.roll / 1.5);
    if (!R.back) {
      let n = 0;
      for (const p of R.push) if (p.hp > 0) {
        const q = s.at(s.lanes[R.lane], Math.max(0, R.s - 2 - n * 1.3));
        G.hop(q.x, -q.y, yaw(q.a), 1.9, 0x6b2447, t * 1.6 + n, true, p.fl, 0, .4);
        this.labels.text(Math.ceil(p.hp), q.x, 2.9, -q.y, .95, COL.white); n++;
      }
    }
    G.end();
  }
  drawShots() {
    const s = this.s, A = this.arrows, B = this.balls, D = this.disc, H = this.hoop, fire = s.good('fire');
    A.begin();
    for (const a of s.arrows) A.put(a.x, a.z ?? .8, -a.y, yaw(a.dir || 0), a.me ? 1.15 : a.thru ? 1.5 : .9, a.coin ? 0xffc23d : (a.me && fire) || a.fire ? 0xff8a3c : a.thru ? 0x9ff5ec : a.me ? 0xffe27a : 0xfff4d8);
    A.end();
    for (const l of s.lobs) { const u = l.t / l.T; D.put(l.x, .07, -l.y, 0, l.r * (.25 + .75 * u), RED); H.put(l.x, .08, -l.y, 0, l.r, RED); }
    for (const p of s.patches) D.put(p.x, .06, -p.y, 0, p.r * Math.min(1, p.t * 2), 0xff8a3c);
    B.begin();
    for (const b of s.lobs) {
      if (b.by) continue; // that is somebody jumping, not a stone
      const u = b.t / b.T; B.put(b.x0 + (b.x - b.x0) * u, 2 + Math.sin(u * 3.14) * 7 - 2 * u, -(b.y0 + (b.y - b.y0) * u), 0, 1.6, 0x3b2a3a);
    }
    for (const b of s.shells) {
      const u = b.t / b.T;
      B.put(b.x0 + (b.x - b.x0) * u, 1.4 + Math.sin(u * 3.14) * 4, -(b.y0 + (b.y - b.y0) * u), 0, b.fire ? 1 : 1.3, b.fire ? 0xff8a3c : 0x3b2a3a);
    }
    B.end();
  }

  // ---------- their camp ----------
  drawCamp(dt) {
    const s = this.s, c = s.camp, G = s.tgate, L = this.labels, t = this.time, key = [this.won || 0, G.hp > 0, c.stage, ...s.tents.map(q => q.hp > 0), ...s.watch.map(w => w.lv)].join();
    if (key !== this.campKey) { this.campKey = key; const P = [{ geo: palisade({ x: c.x, z: -c.y }, CAMP_R, G.x, -G.y) }], face = yaw(s.at(s.lanes[s.out], .5).a); if (G.hp > 0) P.push({ geo: theirGate(), x: G.x, z: -G.y, ry: yaw(G.a) }); for (const q of s.tents) if (q.hp > 0) P.push({ geo: tent(), x: q.x, z: -q.y, ry: face }); P.push({ geo: this.won ? building('hearth', 2) : drumHouse(c.stage > 1), x: c.x, z: -c.y, ry: this.won ? 0 : c.stage > 1 ? 0 : face }); for (const w of s.watch) P.push({ geo: watchtower(!!w.lv), x: w.x, z: -w.y });
      if (this.campM) { this.scene.remove(this.campM); this.campM.geometry.dispose(); }
      const m = this.campM = new T.Mesh(bake(P), toy()); m.castShadow = m.receiveShadow = true;
      this.scene.add(m); }
    if (this.won) return;
    const T0 = G.hp > 0 ? [G] : c.stage === 1 ? s.tents.filter(q => q.hp > 0) : [c];
    for (const q of T0) {
      const held = q === c && c.held; // his number waits for the red circles: grey, and it says why
      L.text(fmt(Math.ceil(q.hp)), q.x, q === c ? 3.6 : 3.2, -q.y, q === c ? 1.4 : 1, held ? 0xb9c2c6 : COL.bad);
      if (held) L.text('READ THE RED', q.x, 4.7, -q.y, .5, COL.white);
      if (q.fl > .8) this.bits.burst(q.x + (Math.random() - .5) * 1.6, 1.2, -q.y + 1, q === c ? C.gold : 0x7a4a68, 2, { v: 3, up: 4 });
      this.hoop.put(q.x, .09, -q.y, 0, (q === c ? 2.7 : 2) + Math.sin(t * 5) * .1, 0xffd45e);
    }
    for (const w of s.watch) if (!w.lv) L.text('PAY THEM', w.px, .9, -w.py - 1, .42, COL.prize);
    const r = s.plots.find(p => p.type === 'ram');
    if (r) {
      const show = !r.lv || r.roll > 0, m = this.solo('ram', ramGeo); m.visible = show && G.hp > 0;
      if (m.visible) {
        const u = r.roll > 0 ? (1 - r.roll / .55) ** 2 : 0, a = Math.atan2(G.y - r.y, G.x - r.x);
        m.position.set(r.x + (G.x - r.x) * u * .8, .02, -(r.y + (G.y - r.y) * u * .8) - (u ? 0 : .3));
        m.rotation.y = yaw(a);
        if (!r.lv) L.text('RAM', r.x, .9, -r.y - 1, .5, COL.prize);
      }
    }
  }

  // ---------- signs, cart, scarecrow ----------
  drawSigns(dt) {
    const s = this.s, t = this.time, L = this.labels, h = s.h;
    if (s.phase === 'calm' || (s.twist === 'clock' && s.phase === 'wave' && s.tm < 9 && s.wave < s.waves)) for (const i of s.next.lanes) { // who is coming, and by which road
      const l = s.lanes[i], main = i === s.next.main, col = main ? RED : 0xc77a9a;
      for (let k = 0; k < (main ? 4 : 2); k++) {
        const u = (t * .9 + k * .5) % 2, q = s.at(l, l.gs - 6 + (k + u * .5) * 1.15);
        this.chev.put(q.x, .07, -q.y, yaw(q.a) + Math.PI, main ? 1 : .7, col);
      }
      if (main && s.next.id !== 'boss' && this.pull <= 0 && s.t > 2.6) {
        const q = s.at(l, l.gs - 3.4);
        const str = s.next.id === 'crowd' ? s.d > 0 || s.endless ? 'CROWD OF ' + s.next.n : 'A CROWD' : s.next.n + ' ' + THEMES[s.next.id].name.toUpperCase(), at = this.fit(str, .74, q.x, 1.6, -q.y);
        if (at) L.text(str, at.x, at.y, at.z, .74, COL.bad);
      }
    }
    const near = Math.hypot(h.x - s.cartAt.x, h.y - s.cartAt.y);
    this.cartK = damp(this.cartK || 0, this.cartIn ? 1 : 0, this.cartIn ? 3.4 : 5, dt);
    const show = this.cartK > .02;
    if (show) { const m = this.solo('cart', cart), a = Math.atan2(s.cartAt.y, s.cartAt.x), off = (1 - this.cartK) * 6, bob = Math.abs(Math.sin(t * (off > .3 ? 11 : 2.4))) * (off > .3 ? .12 : .03), x = s.cartAt.x + Math.cos(a) * off, z = -s.cartAt.y - Math.sin(a) * off; m.position.set(x, bob, z); m.scale.setScalar(Math.min(1, this.cartK * 1.6)); if (s.stock && this.stockIds !== s.stock) { this.stockIds = s.stock; if (this.stockM) { this.scene.remove(this.stockM); this.stockM.geometry.dispose(); } this.stockM = new T.Mesh(stock(s.stock), toy()); this.scene.add(this.stockM); }
      if (this.stockM) {
        this.stockM.visible = !!s.stock; this.stockM.position.set(x, bob + Math.sin(t * 3) * .05, z); this.stockM.scale.setScalar(m.scale.x);
      }
      if (s.owed && off < .5) {
        this.hoop.put(x, .08, z, 0, 1.75 + Math.sin(t * 5) * .1, 0x9ff5ec);
        const str = s.owed > 1 ? 'TAKE ' + s.owed : 'TAKE ONE', at = this.fit(str, .62, x, 3.1, z);
        if (at) L.text(str, at.x, at.y, at.z, .62, COL.prize);
      }
      } else { if (this.$cart) this.$cart.visible = false;
      if (this.stockM) this.stockM.visible = false;
      }
    const D = s.decoy;
    if (D) {
      const m = this.solo('straw', scarecrow); D.fl = Math.max(0, D.fl - dt * 6);
      m.position.set(D.x, 0, -D.y);
      m.rotation.set(0, yaw(s.lanes[D.lane].a), Math.sin(t * (D.fl ? 30 : 2)) * (.03 + D.fl * .06));
      if (D.hp < D.max) bar(L, D.x, 2.7, -D.y, D.hp / D.max);
    } else if (this.$straw) this.$straw.visible = false;
    if (s.good('tar')) {
      const T2 = this.lazy('tar', () => new Crowd(this.scene, new Kit().cyl(1, 1, .02, 0x4a3038, { seg: 14 }).cyl(.45, .45, .02, 0x4a3038, { x: .9, z: .5, seg: 9 }).cyl(.3, .3, .02, 0x4a3038, { x: -.95, z: -.4, seg: 8 }).cyl(.34, .2, .02, 0x7d5a66, { x: -.25, z: -.3, y: .012, seg: 8 }).geo(), 32, { cast: false, mat: { alpha: .72 } }));
      T2.begin();
      for (const l of s.lanes) for (let i = 0; i < 6; i++) {
        const q = s.at(l, l.gs - 7.4 + i * 1.2, ((i * 7) % 3 - 1) * .55);
        T2.put(q.x, .035, -q.y, i * 2.3, .46 + (i % 3) * .12, 0xffffff);
        if (s.pairs.flambe && Math.random() < .03) this.bits.burst(q.x, .2, -q.y, 0xff8a3c, 1, { v: .6, up: 3, glow: .3, g: 2 });
      }
      T2.end();
    }
  }
  // ---------- the one rule this fort has ----------
  drawTwist(dt) {
    const s = this.s, t = this.time, L = this.labels;
    if (this.saleT > 0) this.saleT -= dt;
    if (s.twist === 'clock' && s.wave && s.wave < s.waves && s.phase === 'wave') { // the yard is the clock face
      const G = this.lazy('tick', () => new Crowd(this.scene, new Kit().box(.22, .1, .62, C.white, { tint: 1, flat: 1 }).geo(), 32, { cast: false, mat: { glow: 1.05 } })), k = s.tm / s.every, hot = s.tm < 6;
      G.begin();
      for (let i = 0; i < 30; i++) {
        const a = i / 30 * 6.283, on = i / 30 < k;
        G.put(Math.sin(a) * 5.4, .09, -Math.cos(a) * 5.4, -a + Math.PI, on ? (hot ? 1.2 + Math.sin(t * 12) * .15 : 1) : .6, on ? hot ? RED : 0xffd45e : 0x5b4a42);
      }
      G.end(); L.text(Math.max(0, Math.ceil(s.tm)), 0, 3.9, 0, hot ? 1.7 : 1.25, hot ? COL.bad : COL.coin);
      const n = Math.ceil(s.tm);
      if (hot && n !== this.tk) { this.tk = n; sfx('torch_click', { vol: .8 }); }
      } else if (this._tick) { this._tick.begin();
      this._tick.end(); }
    if (this.night && s.lights) {
      this.night.update(s.lights, t);
      for (const p of s.plots) if (p.type === 'brazier' && p.lv && Math.random() < .22) this.bits.burst(p.x, 1.3, -p.y, Math.random() < .5 ? 0xffb84a : 0xff7a2c, 1, { v: .5, up: 2.6, glow: .25, g: 1, s: 1.1 });
    }
  }

  shout(str, x, y, z, color, size) { const at = this.fit(str, size * 1.2, x, y, z) || { x, y, z }; this.labels.pop(str, at.x, at.y, at.z, color, size, { life: 1.6, jit: 0 }); }
  // Slides a label so that all of it is on screen and clear of the counters. If it would have to go far, the badge on the edge says it instead.
  fit(str, size, x, y, z, slack = 95) {
    const cam = this.camera, W = this.marks.w || 393, H = this.marks.h || 852, v = (this.v3 ||= new T.Vector3()).set(x, y, z), far = v.distanceTo(cam.position), px = H / (2 * Math.tan(cam.fov * Math.PI / 360) * far) * size;
    v.project(cam);
    const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H, half = str.length * .33 * px + 10, nx = clamp(sx, half, W - half), ny = clamp(sy, 112 + px, H - 150);
    if (v.z > 1 || Math.hypot(nx - sx, ny - sy) > slack) return null;
    return v.set(nx / W * 2 - 1, 1 - ny / H * 2, v.z).unproject(cam);
  }

  // ---------- badges for what you cannot see ----------
  drawMarks() {
    const s = this.s, M = this.marks, h = s.h; M.begin(); if (!s.over && !this.demo) {
      if (this.hearthT > 0) M.put('hearth', 'heart', 0, 0, 'bad');
      if (this.cartIn && s.owed && (s.phase === 'calm' || s.phase === 'muster')) M.put('cart', 'cart', s.cartAt.x, -s.cartAt.y, 'good');
      if (s.sale && this.saleT > 0) M.put('sale', 'sale', s.sale.x, -s.sale.y, 'good');
      if (s.chest) M.put('chest', 'chest', s.chest.x, -s.chest.y, 'good');
      else if (s.runner) M.put('chest', 'chest', s.runner.x, -s.runner.y, 'good');
      if (s.boulder?.x != null && !s.boulder.back) M.put('rock', 'rock', s.boulder.x, -s.boulder.y, 'bad');
      if (s.rope) M.put('rope', 'rope', (s.rope.x + s.rope.p.x) / 2, -(s.rope.y + s.rope.p.y) / 2, 'bad');
      for (const p of s.plots) {
        if (p.ice) M.put('ice' + p.id, 'ice', p.x, -p.y, 'bad');
        if (p.popup) M.put('pop' + p.id, 'popup', p.x, -p.y, 'bad');
        if (p.type === 'wall' && p.hit > s.t - 1) M.put('gate' + p.id, 'gate', p.x, -p.y, p.hp < p.max * .5 ? 'bad' : 'info');
      }
      if (s.phase === 'calm') { const l = s.lanes[s.next.main].gate; M.put('next', 'foes', l.x, -l.y, 'bad'); }
      s.lanes.forEach((l, i) => {
        let b = null, n = 0;
        for (const f of s.foes) if (f.lane === i && s.seen(f) && f.k !== 'boss' && f.k !== 'roller' && f.st !== 'guard' && !f.sneak && (!s.camp || f.s > l.gs - 6)) { n++; if (!b || f.s > b.s) b = f; }
        if (b && !(s.camp && i === s.out)) M.put('lane' + i, 'foes', b.x, -b.y, b.s > l.gs - 3 ? 'bad' : 'info', n);
      });
      const back = s.foes.filter(f => f.sneak);
      if (back.length) M.put('sneak', 'foes', back[0].x, -back[0].y, 'bad', back.length);
      for (const f of s.foes) {
        if (f.k === 'boss') {
          M.put('boss', 'boss', f.x, -f.y, 'bad'); if (f.boss === 3 && f.tgt?.lv) M.put('tgt', 'target', f.tgt.x, -f.tgt.y, 'bad');
        }
        if (f.k === 'roller') M.put('roller', 'roller', f.x, -f.y, 'bad');
      }
      if (s.camp) { const q = s.tgate.hp > 0 ? s.tgate : s.camp; M.put('camp', 'camp', q.x, -q.y, 'good'); }
    } M.end();
  }
  drawHud(dt) {
    const s = this.s, U = this.h, h = s.h; U.set('c', h.stack + '/' + h.cap);
    const last = s.twist === 'clock' && s.phase === 'wave' && s.wave < s.waves ? ` · ${Math.max(0, Math.ceil(s.tm))}s` : '';
    U.set('w', s.phase === 'push' ? 'Attack' : (s.wave || 1) + (s.endless ? '' : '/' + s.waves) + last);
    U.bar(s.hearth.hp / s.hearth.max, 'The Hearth', s.hearth.hp < s.hearth.max * .4);
    const full1 = s.hornC >= s.need();
    if (s.phase === 'calm') U.act('Wave ' + (s.wave + 1) + '<br>now', Math.max(0, 1 - s.tm / (s.wave ? 9 : 12)));
    else if (s.phase === 'muster') U.act('March<br>out', 0);
    else U.act('Horn', 1 - s.hornC / s.need(), !full1);
    if (U.ab) U.ab.classList.toggle('ready', full1 && s.phase !== 'calm' && s.phase !== 'muster');
    this.drawGoals(U);
    const under = U.ab && s.plots.some(p => s.open(p) && s.pads(p).some(q => this.under(q.x, -q.y)));
    U.ab?.classList.toggle('thin', !!under && !(full1 && s.phase !== 'calm' && s.phase !== 'muster'));
    U.hint(this.ended ? '' : this.hintText(dt)); U.he?.classList.add('fdark');
    // a price behind the line of text shows through it
    U.he?.classList.toggle('thin', s.plots.some(p => s.open(p) && s.pads(p).some(q => this.under(q.x, -q.y, 1))));
  }
  under(x, z, line) { // is this spot of ground behind the round button, or behind the line of text next to it?
    const v = (this.v3 ||= new T.Vector3()).set(x, .2, z).project(this.camera), W = this.marks.w, H = this.marks.h, left = S.set.left;
    const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H;
    if (line) return Y > H - 125 && Y < H - 15 && (left ? X > 120 : X < W - 120);
    return Math.hypot(X - (left ? 64 : W - 64), Y - (H - 78)) < 82;
  }
  drawGoals(U) { // the other two stars, kept in sight: the time left for one, a mark on the hearth's bar for the other
    const s = this.s; if (!this.stars) return;
    const left = s.par() - s.t, t = Math.floor(Math.max(0, left > 0 ? Math.ceil(left) : s.t));
    U.set('t', Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'));
    if (!this.notch) { U.p.t.e.classList.add('ftime'); this.notch = el('u', 'fnotch'); U.br.querySelector('.bar').append(this.notch); }
    const tell = this.say1?.key === 'stars' && this.say1.up > 0; U.p.t.e.classList.toggle('tell', tell); this.notch.classList.toggle('tell', tell); // while the line about them is up
    U.p.t.e.classList.toggle('gone', left <= 0); U.p.t.e.classList.toggle('soon', left > 0 && left < 20);
    this.notch.classList.toggle('gone', s.low < .75);
  }
  hintText(dt) { // one line at a time, the most useful one
    const s = this.s, h = s.h, N = this.nearPlot;
    if (this.bossTip > 0) this.bossTip -= dt;
    // a new thing is said once and comes first, unless you are standing on a plot and paying
    const stale = q => HOLDS[q.key] && !HOLDS[q.key](s);
    if (this.say1 && stale(this.say1)) this.say1 = null;
    while (!this.say1 && this.wait1.length) { const q = this.wait1.shift(); if (!stale(q)) { this.say1 = q; q.till = this.time + q.t + 14; } }
    const Q = this.say1; if (Q && this.time > Q.till && !Q.up) this.say1 = null;
    if (Q && this.say1 && !(s.on && !s.lock && h.stack > 0)) {
      Q.t -= dt; Q.up += dt; if (Q.up > 1.5 && !Q.always) S.seen['f_' + Q.key] = 1;
      if (Q.t <= 0) this.say1 = null;
      return Q.text;
    }
    if (s.lock && s.on && h.stack > 0) return 'Bought. Step off and on again<br>to pay for the next one';
    if (N && s.open(N.p)) {
      const p = N.p, P = PLOTS[p.type];
      if (s.forked(p)) { const f = P.fork[N.side]; return `<b>${f[1]}</b><br>${f[2]}`; }
      return `<b>${p.ruin ? 'Repair: ' : ''}${P.name}${p.lv ? ' ' + (p.lv + 1) : p.good ? ' 2' : ''}</b><br>${p.good && p.ruin ? 'This one only needs a door' : P.blurb}`;
    }
    if (this.bossOn && this.bossTip > 0) return BOSSES[s.bossId()].line;
    if (this.tipT < 99) {
      if (!s.began) return 'Drag to walk. Stop on a plot to buy it';
      if (s.wave < 2 && s.coins.some(c => c.t > 1.5) && s.phase === 'wave') return 'Walk over the coins to pick them up';
      if (!s.wave || (s.wave === 1 && s.phase === 'wave')) return 'You shoot by yourself. Husks drop coins';
      if (s.wave > 1) { S.seen.fort = 1; this.tipT = 99; }
    }
    if (s.phase === 'push' && Math.hypot(h.x, h.y) < 11 && h.dead <= 0) return 'Take the road towards ' + word(s.lanes[s.out].gate.x, s.lanes[s.out].gate.y);
    const buy = s.plots.some(p => s.open(p));
    if (s.phase === 'muster') return s.owed ? 'One more from the cart, then march out' : buy && h.stack > 5 ? 'Spend what you have, then march out' : 'March out when you are ready';
    if (h.stack >= h.cap && buy) return s.camp ? 'Pack full. Pay someone.' : 'Pack full. Spend it.';
    if (s.phase === 'calm' && s.d > 0 && s.wave) {
      const T1 = THEMES[s.next.id], g = s.lanes[s.next.main].gate; return `Next, from ${word(g.x, g.y)}: <b>${T1.name}</b><br>${T1.tip}`;
    }
    if (s.phase === 'calm' && s.streak.n >= STREAK.x2) return 'Call the wave now to keep your streak';
    return '';
  }
  dispose() { this.marks.clear(); for (const g of this.geos?.values() || []) g.dispose(); super.dispose(); }
}
export function dampAng(a, b, k, dt) {
  let d = (b - a) % 6.28318;
  if (d > 3.14159) d -= 6.28318;
  if (d < -3.14159) d += 6.28318;
  return a + d * (1 - Math.exp(-k * dt));
}
export function bar(L, x, y, z, k, s = .7) {
  const n = 7, f = Math.round(Math.max(0, Math.min(1, k)) * n); L.text('-'.repeat(f), x, y, z, s, k > .5 ? 0xaee68a : k > .25 ? 0xffd45e : 0xff7a9a);
}
function ribbonGeo(pts, w, color, y = .02) {
  const n = pts.length, p = [], ix = [], g = new T.BufferGeometry();
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
    p.push(pts[i].x + nx, y, -(pts[i].y + ny), pts[i].x - nx, y, -(pts[i].y - ny));
    if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  g.computeVertexNormals(); const N = g.attributes.normal;
  for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
  const c = new T.Color(color), K = new Float32Array(n * 6);
  for (let i = 0; i < n * 2; i++) K.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(K, 3));
  g.setAttribute('aTint', new T.BufferAttribute(new Float32Array(n * 2), 1));
  return g;
}
export function ribbon(pts, w, color, y = .02) { const m = new T.Mesh(ribbonGeo(pts, w, color, y), toy({ double: 1 })); m.receiveShadow = true; return m; }
