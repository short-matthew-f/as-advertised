// What only the last two levels have on screen: the line with which the Algorithm reels a machine in, and the night shift, when the
// wall is gone, the lights go out and three machines become one big gun.
import { T, Kit, C, toy, Crowd, sfx, callout, damp, look } from './base.js';
import { MACHINES } from '../sim/mill.js';
import { REEL } from '../sim/mill_boss.js';
import { clamp, back } from '../core/rng.js';
import { cannonGeo } from './mill_models.js';

const V = new T.Vector3(), W = new T.Vector3(), DARK = new T.Color(0x0c1430);
export class Night {
  constructor(v) {
    this.v = v; this.k = 0; this.kick = 0; this.heat = 0;
    this.rope = new Crowd(v.scene, new Kit().ball(.09, C.white, { tint: 1, seg: 7, rows: 5 }).geo(), 40, { cast: false, mat: { glow: .9 } });
    this.gun = new T.Mesh(cannonGeo(), toy());
    this.gun.castShadow = true; this.gun.visible = false;
    v.scene.add(this.gun);
  }
  // ---------- the line ----------
  hook(e) {
    this.v.disp(e.p).wob = 1; sfx('drawbridge', { vol: .7, rate: 1.4 });
    if (!this.told) { this.told = 1; callout('He wants it!', 'hold your thumb on it', 'bad'); }
  }
  snap(e) {
    sfx('snap', { vol: 1, rate: .6 }); sfx('gate_good', { vol: .5 });
    const d = this.v.disp(e.p); d.sq = 1.3;
    this.v.shake.add(.4); this.v.punch(.4);
    if (!this.won) { this.won = 1; callout('You kept it!', 'the line snapped', 'prize'); }
  }
  stolen(e) {
    sfx('gate_bad', { vol: .8 }); this.v.shake.add(.4);
    callout('He has your ' + MACHINES[e.p.k].n + '!', 'hurt him and he drops it', 'bad');
  }
  dropped(e) {
    // it falls from where he held it
    const d = this.v.disp(e.p), a = this.held(e.f); d.x = a.x + this.v.s.floor.w / 2; d.z = a.z; d.y = a.y; d.vy = 0;
    sfx('gate_good', { vol: .7 }); callout('He dropped it!', '', 'prize');
  }
  // Where he carries it, in the coordinates of the factory.
  held(f) { return this.v.G.worldToLocal(V.set(f.x, f.s * 1.25, -f.y + f.s * .5)).clone(); }
  line(dt) {
    const v = this.v, f = v.s.boss, l = f?.line, R = this.rope; R.begin();
    const p = l && v.s.floor.get(l.id);
    if (p) {
      const a = v.centre(p, .75).clone(), b = W.set(f.x, f.s * .62, -f.y + f.s * .4), n = 38, tug = l.held ? .1 : .02, arch = l.held ? 2.1 : 2.6; // over the wall, not through it
      for (let i = 0; i <= n; i++) {
        const u = i / n, w = Math.sin(u * Math.PI);
        R.put(a.x + (b.x - a.x) * u + Math.sin(v.time * 47 + i) * tug * w, a.y + (b.y - a.y) * u + arch * w, a.z + (b.z - a.z) * u, 0, l.held ? 1.5 : 1.2, l.held ? 0xffcf4d : 0xff7a9c);
      }
      const c = v.centre(p, 1.25);
      v.labels.text(l.held ? 'HOLD ON' : 'HOLD', c.x, c.y + Math.sin(v.time * 9) * .07, c.z, l.held ? .5 : .56, l.held ? 0xffcf4d : 0xff7a9c);
      if (l.held && (this.creak = (this.creak || 0) - dt) <= 0) { this.creak = .22; sfx('tap', { vol: .35, rate: 1.9 - l.t * .15 }); }
    }
    R.end();
  }
  // How far he has pulled it off its place: 0 to 1.
  pulled(p) { const l = this.v.s.boss?.line; return l?.id === p.id ? clamp(l.t / REEL, 0, 1) : 0; }

  // ---------- the night ----------
  fall(e) {
    const v = this.v; this.on = true; this.t = 0;
    this.parts = e.parts.map((p, i) => ({ p, d: { ...v.disp(p) }, i }));
    v.wallGone = 1; v.shake.add(1); v.punch(.8); v.stop(.08); look.flash = .3;
    sfx('door_burst'); sfx('breaker_trip', { vol: .9 }); sfx('boss_roar', { vol: .7, rate: .8 });
    for (let i = -5; i <= 5; i++) v.bits.burst(i * .6, .5, -.8, C.wood, 7, { v: 4, up: 6, s: 1.3, vz: 3 });
    for (const c of v.s.crew) c.jump = 1.4;
    v.unless(() => callout('Night shift!', 'he takes three machines', 'huge'));
  }
  shot(e) {
    const v = this.v; this.kick = 1;
    if (e.d > 20) v.shake.add(Math.min(.25, e.d / 400));
    v.band.shot(e.i, e.d > 40, 3);
    v.bits.burst(0, 1.35, -1.5, 0xffe08a, e.d > 30 ? 4 : 2, { v: 1.6, up: .8, s: .9, life: .14, glow: 1, g: 0 });
  }
  feed(e) {
    const v = this.v, [x, y] = v.s.belt.at(v.s.belt.u(e.j)), a = v.world(x, .2, y);
    (v.sucks ||= []).push({ x: a.x, y: a.y, z: a.z, t: 0, tx: 0, ty: 1.1, tz: -.2 });
    this.heat = Math.min(1, this.heat + .08);
  }
  update(dt) {
    this.line(dt); if (!this.on) return;
    const v = this.v; this.t += dt; this.k = Math.min(1, this.k + dt * 1.3);
    // out go the lights: what still shines is the lamps, the shots and the gun
    const R = v.rig, k = this.k; this.day ??= [R.hemi.intensity, R.sun.intensity, R.sun.color.clone(), R.hemi.color.clone()];
    // as dark as it can be with every machine still told apart, on every sea
    R.hemi.intensity = this.day[0] + (.92 - this.day[0]) * k; R.sun.intensity = this.day[1] + (.75 - this.day[1]) * k;
    R.sun.color.copy(this.day[2]).lerp(DARK.clone().setHex(0xa9baff), k); R.hemi.color.copy(this.day[3]).lerp(DARK.clone().setHex(0xb4c2ff), k);
    look.vig = .22 + .3 * k;
    // the three machines fly up and into each other
    const fly = clamp(this.t / 1.1, 0, 1), e = fly * fly * (3 - 2 * fly), g = v.G.worldToLocal(V.set(0, .9, 0)).clone();
    if (fly < 1) for (const q of this.parts) {
      const c = v.set(q.p), half = v.s.floor.w / 2, x = q.d.x - half + (g.x - q.d.x + half) * e, y = q.d.y + (g.y - q.d.y) * e + Math.sin(fly * Math.PI) * 1.4, z = q.d.z + (g.z - q.d.z) * e;
      c.body.begin(); c.mover?.begin(); // these kinds may have nothing else on the floor
      c.body.put(x, y, z, q.d.r + fly * 5 + q.i, 1 - .55 * e, 0xffffff, fly * .4, 1); c.body.end(); c.mover?.end();
    }
    if (fly >= 1 && !this.gun.visible) {
      this.gun.visible = true; this.born = 0;
      sfx('merge'); sfx('build', { vol: .7 }); v.punch(.6);
      v.bits.burst(0, 1, 0, C.gold, 34, { v: 5, up: 6, glow: 1, s: 1.2 });
    }
    if (!this.gun.visible) return;
    this.born = Math.min(1, this.born + dt * 2.6); this.kick = damp(this.kick, 0, 13, dt); this.heat = damp(this.heat, 0, 1.6, dt);
    const f = v.s.aim({ x: 0 }), turn = f ? clamp(Math.atan2(-f.x, f.y), -.45, .45) : 0;
    this.gun.rotation.y = damp(this.gun.rotation.y, turn, 9, dt);
    this.gun.position.set(0, .02, .1 + this.kick * .16);
    this.gun.scale.setScalar(1.75 * back(this.born) * (1 + this.kick * .05));
  }
}
