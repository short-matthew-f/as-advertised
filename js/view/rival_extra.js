// The parts of the picture that belong to one place or one captain: marks in the world, a line under the bar,
// and what is said when something of theirs happens.
import { T, Kit, C, toy, S, sfx, look, voice, damp, theme, drive } from './base.js';
import { COL } from '../core/fx.js';
import { CELL } from '../sim/rival.js';
const once = k => { if (S.seen[k]) return false; S.seen[k] = 1; return true; };
const clock = t => { const n = Math.max(0, Math.ceil(t)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };

export class Extras {
  constructor(v) {
    this.v = v; this.s = v.s; this.G = new Map(); this.id = v.s.o.twist; this.sat = look.sat;
    if (this.s.capI === 3) this.ropes();
    if (this.s.capI === 2) this.dial();
  }
  geo(k, make) { let g = this.G.get(k); if (!g) this.G.set(k, g = make(k)); return g; }
  mesh(geo) { const m = new T.Mesh(geo, toy()); m.visible = false; this.v.scene.add(m); return m; }
  lock() {
    const k = new Kit(); k.box(1.15, .95, .42, C.brass, { r: .12 }); k.tor(.36, .1, C.stoneD, { y: .5, arc: Math.PI, seg: 14, tseg: 6 });
    return this.mesh(k.geo());
  }
  // The Lawyer's circles: a ribbon of paper standing on the ground
  ropes() {
    const g = new T.CylinderGeometry(1, 1, 1, 48, 1, true), mat = () => new T.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: .5, side: T.DoubleSide, depthWrite: false });
    this.zone = [0, 1].map(() => { const m = new T.Mesh(g, mat()); m.visible = false; m.renderOrder = 3; this.v.scene.add(m); return m; });
  }
  // The Clockmaker's dial, flat on the ground under his feet
  dial() {
    const k = new Kit(); k.tor(1, .05, C.brass, { rx: Math.PI / 2, seg: 40, tseg: 5 });
    for (let i = 0; i < 12; i++) k.box(.05, .03, i % 3 ? .12 : .24, C.cream, { x: Math.sin(i * .5236) * .84, z: Math.cos(i * .5236) * .84, ry: i * .5236, flat: 1 });
    this.face = this.mesh(k.geo()); this.hand = this.mesh(new Kit().box(.09, .05, .8, C.cream, { z: .38, flat: 1 }).geo());
  }
  bossFor(u) {
    if (u.id === this.s.bossId) return this.v.capM;
    this.twin ||= this.v.bossMesh(); return this.twin; // the Coupon Queen's cut-price copy
  }
  place(p, m, t) {
    const k = p.k, y = .06; m.position.set(p.x, y + (k === 'ticket' ? .1 + Math.sin(t * 3 + p.id) * .08 : k === 'chest' && p.by ? 1.1 : 0), -p.y);
    m.rotation.set(0, k === 'ticket' ? t + p.id : 0, Math.sin(t * 30) * .05 * (p.fl || 0));
    m.scale.setScalar(k === 'chest' ? 1.05 + (p.open || 0) * .3 : k === 'ticket' ? 1.15 : 1);
    if (k === 'chair') this.v.labels.text(clock(this.s.gone), p.x, 2.7, -p.y, .95, COL.bad);
  }
  // over the big one's head: how loud it is, or how long until he finishes what he is doing
  over(u, top, z, L, t) {
    const s = this.s, c = s.cs, m = (k, col) => {
      const n = 9, f = Math.round(Math.max(0, Math.min(1, k)) * n);
      for (let i = 0; i < n; i++) L.text('-', u.x + (i - (n - 1) / 2) * .3, top + 1.25, z, .62, i < f ? col : 0x4a3a44);
    };
    if (s.capI === 0 && u.slp) {
      m(c.noise, c.noise > .66 ? COL.bad : COL.prize);
      if (Math.floor(t) % 2) L.text('Zz', u.x + .9, top + .8 + (t % 1) * .6, z, .9, COL.white, 1 - (t % 1));
    }
    if (u.cast > 0) m(1 - u.cast, COL.bad);
    if (u.guard) L.text('★★★★★', u.x, top + 1.25, z, .8, COL.good);
    if (u.fake) L.text('-50%', u.x, top + 1.25, z, .8, COL.good);
  }
  // one short line under the bar: only what you would otherwise have to remember
  note() {
    const s = this.s, c = s.cs, B = s.bossU; if (s.over) return '';
    switch (this.id) {
      case 'idle': return s.asleep ? `${s.asleep} still idle` : '';
      case 'sale': return s.st.earned ? `Earned here: ${s.st.earned} coins` : '';
      case 'afk': return s.gone > 0 ? `Owner back in ${clock(s.gone)}` : '';
      case 'terms':
        { const [a, b] = s.rule.tally(s); return `Help for the leader in ${clock(s.termT)}: ${a} to ${b}`; }
      case 'one': return B && s.angry ? 'He is losing his temper. Charge him over!' : B && s.taken < s.need ? 'He shrinks with every square' : '';
      case 'snooze': return B?.slp ? (c.noise > .66 ? 'He is stirring' : 'Shh') : B && c.mad > 0 ? 'He is awake. Keep away from him' : '';
      case 'clock':
        return c.phase === 1 && B ? `Marked. He winds back in ${clock(c.t)}` : '';
      case 'lawyer': return c.zones.some(q => q.on) ? 'Tear down the paper to get out' : '';
      case 'reviewer': return B?.guard ? 'Break his five stars first' : '';
    }
    return '';
  }
  say(id, title, text) { if (once('rv_' + id)) this.v.note(title, text); }
  // a captain who cannot be hurt yet stands under glass, with a lock and the number of squares that opens it
  glass(u, top, z, L, t) {
    const s = this.s, stone = s.stone(u), on = stone || !!u.guard, m = this.dome ||= this.bell(), lock = this.lock2 ||= this.lock();
    m.k = damp(m.k || 0, on ? 1 : 0, 9, .016);
    m.visible = m.k > .03;
    lock.visible = stone;
    if (m.visible) {
      const r = (u.r + 1.05) * (1 + (1 - m.k) * .5 + u.fl * .06);
      m.position.set(u.x, .1, z);
      m.scale.set(r, r * 1.75, r);
      m.material.opacity = m.k * (.26 + .05 * Math.sin(t * 3) + u.fl * .3);
      m.material.color.set(stone ? 0xbfe6ff : 0xffe27a);
    }
    if (!stone) return;
    lock.position.set(u.x, top + .55 + Math.sin(t * 2.2) * .06, z);
    lock.rotation.y = Math.sin(t * 1.3) * .4;
    L.text(s.toShake(), u.x, top + .5, z + .4, .62, COL.white);
  }
  bell() {
    const m = new T.Mesh(new T.SphereGeometry(1, 22, 9, 0, 6.283, 0, 1.571), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    m.renderOrder = 4;
    m.visible = false;
    this.v.scene.add(m);
    return m;
  }
  event(e) {
    const v = this.v, L = v.labels, b = v.bits, s = this.s, x = e.x, z = -e.y;
    switch (e.e) {
      case 'rouse': sfx('husk_groan', { vol: .6, gap: .3, rate: 1.2 }); L.pop('?', x, 2.4, z, COL.white, 1.3); break;
      case 'noticed':
        v.say.shout('They noticed', e.n + ' of them, all at once', 'bad');
        v.shake.add(.5); break;
      case 'paid':
        L.pop('+' + e.n, x, 2.6, z, COL.coin, 1.2, { life: 1.2, jit: 0 });
        sfx('coin', { rate: 1 + s.taken * .06, vary: 0 });
        b.burst(x, .6, z, C.gold, 12, { v: 5, up: 8 });
        break;
      case 'isback':
        v.say.shout('He is back', 'And he brought friends', 'bad'); sfx('boss_roar'); v.shake.add(.6); b.burst(x, 1, z, C.plum, 30, { v: 7 }); break;
      case 'resize': if (!e.up) { v.say.word(L, 'Smaller', x, 3.4, z, COL.good, .9, { life: 1.1 }); sfx('stagger', { vol: .6, gap: .1, rate: 1.4 }); } break;
      case 'angry': L.pop('!', x, 4.4, z, COL.bad, 1.6, { life: 1.2 }); sfx('boss_roar', { vol: .7, gap: .5 }); v.shake.add(.3); break;
      case 'timber':
        v.say.shout('Timber!', 'He is down. Hit him now', 'huge');
        sfx('boss_step');
        sfx('clash');
        v.shake.add(.9);
        v.punch(.8);
        v.stop(.09);
        b.burst(x, .3, z, 0xe8d2b0, 34, { v: 9, up: 7 });
        v.rings.add(x, z, 4.5, C.gold, .6);
        this.say('timber', 'Big things fall', 'Enough people in one Charge will knock him over');
        break;
      case 'stamp':
        v.say.word(L, 'Closed', x, 2.2, z, COL.good, .8, { life: 1.2, jit: 0 });
        sfx('confirm', { vol: .6 });
        this.say('stamp', 'Closed for good', 'Nobody can take that square back');
        return true;
      case 'terms':
        if (e.side === 2) { v.say.shout('A draw', 'Nobody gets help'); break; }
        v.say.shout(e.side ? 'They hold more of it' : 'You hold more of it', `${e.n} more for ${e.side ? 'them' : 'you'}`, e.side ? 'bad' : 'prize');
        sfx(e.side ? 'gate_bad' : 'gate_good');
        v.rings.add(x, z, 4, e.side ? 0xb0508a : C.gold, .7);
        break;
      case 'chest':
        sfx('popup'); v.rings.add(x, z, 2.4, C.gold, .6); this.say('chest', 'A chest', 'Stand on it before a raider carries it home'); break;
      case 'grab': sfx('husk_groan', { vol: .7, rate: 1.5 }); L.pop('Hey!', x, 2, z, COL.bad, .9, { life: 1 }); break;
      case 'looted': v.say.shout('They got a chest', 'It was full of people', 'bad'); break;
      case 'opened':
        {
          const t = { crew: ['+3', COL.good], coins: ['+5', COL.coin], heal: ['Patched up', COL.good] }[e.what];
          L.pop(t[0], x, 2, z, t[1], 1.1, { life: 1.3 });
          sfx('jar_burst', { vol: .6 });
          b.burst(x, .6, z, C.gold, 22, { v: 6, up: 8 });
          break;
        }
      case 'snooze':
        if (e.on) { sfx('husk_groan', { vol: .5, rate: .7 }); L.pop('Yawn', x, 4.2, z, COL.prize, 1.2, { life: 1.4 }); }
        else { v.say.shout('He is awake', 'And he is furious', 'bad'); voice('ann_16'); sfx('boss_roar'); v.shake.add(.7); theme('boss'); this.say('snooze', 'Quiet pays', 'Land taken quietly is land taken while he sleeps'); } break;
      case 'yawn': L.pop('...', x, 4, z, COL.white, 1.2, { life: 1.4 }); break;
      case 'tear':
        sfx('snap', { vol: .35, gap: .05, rate: 1.6 }); b.burst(x, .4, z, 0xffd0dc, 8, { v: 4 }); break;
      case 'casting':
        v.say.shout('Two for one!', 'Charge her before she cashes them in', 'bad');
        sfx('charge', { rate: .8 });
        this.say('coupon', 'Coupons', 'Walk over them and she has less to cash in');
        break;
      case 'cashed': v.say.shout('Cashed in', `${e.n} of them came back`, 'bad'); sfx('husk_groan'); v.shake.add(.3); break;
      case 'spoiled': v.say.shout('Offer void', e.n ? `${e.n} coupons torn up` : '', 'prize', 2); sfx('shield_break'); v.stop(.08); v.shake.add(.4); break;
      case 'double': v.say.shout('Cut-price copy', 'Same queen, half the quality', 'bad'); sfx('popup'); b.burst(x, 1, z, 0xffd0dc, 26, { v: 6 }); break;
      case 'mark':
        sfx('confirm', { rate: .6 });
        v.rings.add(x, z, 5, 0x9ff5ec, .9);
        this.say('mark', 'He marked the time', 'Soon he will wind everything back to this moment');
        break;
      case 'winding': v.say.shout('He is winding back', 'Charge him!', 'bad'); sfx('charge', { rate: .6 }); drive(1); break;
      case 'jammed':
        v.say.shout('Jammed!', 'Time goes on', 'prize', 2);
        sfx('shield_break');
        v.stop(.08);
        v.shake.add(.5);
        b.burst(x, 1.6, z, C.brass, 26, { v: 7, up: 7 });
        break;
      case 'rewind':
        v.say.shout('Rewind', `${e.sec} seconds, gone`, 'huge');
        sfx('rewind');
        look.flash = .25;
        this.rew = 1.2;
        for (const i of e.sq) v.land.flip(i, s.f.sq[i].side);
        break;
      case 'contract':
        sfx('toll', { vol: .6 }); this.say('contract', 'Read before you stand', 'Nobody leaves his circle until the paper is torn down'); break;
      case 'bound': sfx('gate_bad', { vol: .6 }); v.rings.add(x, z, e.r, 0xfff1d6, .5); break;
      case 'five': v.say.shout('Five stars', 'Break his guard first', 'bad'); sfx('star', { vol: .7 }); v.rings.add(x, z, 3.4, 0xffe27a, .7); break;
      case 'bare': v.say.shout('No stars left', 'Now he can be hurt', 'prize'); sfx('shield_break'); break;
      case 'panned': v.say.shout('One star', 'He took a square back', 'bad'); break;
      default: return false;
    }
    return true;
  }
  draw(dt) {
    const v = this.v, s = this.s, L = v.labels, t = v.time, B = s.bossU, c = s.cs;
    if (this.twin && !s.units.some(u => u.fake)) this.twin.visible = false;
    if (this.rew > 0) {
      this.rew -= dt; look.sat = .25;
    } else if (look.sat !== this.sat) look.sat = Math.abs(look.sat - this.sat) < .02 ? this.sat : damp(look.sat, this.sat, 6, dt || .016);
    // price tags, and squares that are closed for good
    if (this.id === 'sale') {
      for (const q of s.f.theirs) if (q.side && !q.paid) L.text(q.pay, q.x * CELL + 1.1, 1.1 + Math.sin(t * 2 + q.i) * .1, -q.y * CELL + 1.1, .8, COL.coin);
    }
    if (this.zone) this.zone.forEach((m, i) => { const q = c.zones[i]; m.visible = !!q; if (!q) return; const k = Math.min(1, q.t / .9), h = q.on ? 1.15 : .25; m.position.set(q.x, .1 + h / 2, -q.y); m.scale.set(q.r * (.3 + .7 * k), h, q.r * (.3 + .7 * k)); m.material.opacity = q.on ? .6 + .12 * Math.sin(t * 6) : .7; });
    if (this.face) {
      const on = B && c.phase > 0; this.face.visible = this.hand.visible = !!on; if (!on) return;
      const r = c.phase === 2 ? 2.7 : 2.1, a = c.phase === 1 ? -c.t / 8 * 6.283 : c.t / 3.2 * 12.57;
      this.face.position.set(B.x, .2, -B.y);
      this.face.scale.setScalar(r);
      this.hand.position.set(B.x, .24, -B.y);
      this.hand.scale.setScalar(r);
      this.hand.rotation.y = a;
    }
  }
}
