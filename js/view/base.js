import * as T from 'three';
import { Bits, Rings, Labels, Shake, sea, sky } from '../core/fx.js'; import { Kit, C, lights, toy } from '../core/kit.js'; import { Crowd } from '../core/crowd.js'; import { input } from '../core/input.js'; import { S } from '../core/save.js'; import { Hud, sheet, closeSheets, big, toast, clear, g, pick, callout, bossCard } from '../ui/ui.js'; import { sfx, theme, drive, voice } from '../core/audio.js'; import { toyPic } from './thumb.js'; import { look } from '../core/engine.js'; import { damp } from '../core/rng.js';
// Five seas, five moods.
export const REGIONS = [
  { name: 'Skippable Shallows', top: 0x5fb9cf, bot: 0xfbe3b4, sea: 0x137c8b, sea2: 0x3dbdb6, fog: 0xbfe3d6, sun: 0xffe2ae, hemi: 0xcfeaf0, ground: 0x9b7458, land: C.grass, landD: C.grassD, side: C.wood, power: 2.5, hp: 1.35, dir: [-6, 13, 7] },
  { name: 'The Midroll', top: 0xe08a5a, bot: 0xffd9a0, sea: 0x23616d, sea2: 0x63a79a, fog: 0xffcf9a, sun: 0xffc98a, hemi: 0xffe3c4, ground: 0x8f5c48, land: C.sand, landD: 0xcfa866, side: 0xb8703f, power: 2.6, hp: 1.2, dir: [-9, 9, 5] },
  { name: 'Limited Time', top: 0x86a9c8, bot: 0xeef4f5, sea: 0x3a6f92, sea2: 0x9cc9da, fog: 0xdfecee, sun: 0xfff3dc, hemi: 0xe6f2fa, ground: 0x8b8fa2, land: C.snow, landD: 0xc9dbe2, side: 0x8f7a78, power: 2.15, hp: 1.5, dir: [5, 13, 7] },
  { name: 'Terms & Conditions', top: 0x4c3d6e, bot: 0xd98aa0, sea: 0x3d3566, sea2: 0x8f6aa6, fog: 0xc58aa6, sun: 0xffb8a0, hemi: 0xc9b4e6, ground: 0x5c4468, land: 0x9c86b8, landD: 0x77629a, side: 0x6d4f6c, power: 2.2, hp: 1.25, dir: [8, 9, 4] },
  { name: 'The Sponsor', top: 0x1d1a33, bot: 0xb8452f, sea: 0x231a2c, sea2: 0x74302f, fog: 0x7d3530, sun: 0xffa566, hemi: 0x9c88b4, ground: 0x4a2430, land: 0x5b4a56, landD: 0x40323f, side: 0x35242f, power: 2.4, hp: 1.05, dir: [-4, 8, -8] }];
const DAWN = { name: 'Open water', top: 0x7fc4dc, bot: 0xffe6b0, sea: 0x1b8a8c, sea2: 0x7fd6c0, fog: 0xffe9c4, sun: 0xffe0a0, hemi: 0xe6f4f0, ground: 0xa88a68, land: 0x8fbf5a, landD: 0x6fa04a, side: 0xb8864f, power: 2.7, hp: 1.5, dir: [-7, 10, 7] }; // the last sea, once nobody owns it
export class View {
  constructor(o, cam = {}) {
    this.o = o; this.R = o.region === 4 && S.done && !o.endless ? DAWN : REGIONS[o.region ?? 0]; this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(cam.fov || 50, .46, .5, 220); this.scene.fog = new T.Fog(cam.fog ?? this.R.fog, cam.near ?? 34, cam.far ?? 95); this.scene.background = new T.Color(this.R.fog); this.bits = new Bits(this.scene, cam.bits || 320); this.rings = new Rings(this.scene); this.labels = new Labels(this.scene, cam.labels || 700); this.shake = new Shake(); this.shake.scale = S.set.shake; this.time = 0; this.ended = false; this.input = input; input.mode = 'stick'; this.freeze = 0; this.slow = 0; this.hurtFx = 0; this.kick = 0;
  }
  light(o = {}) { const R = this.R; return this.rig = lights(this.scene, { sky: R.hemi, ground: R.ground, hemi: R.hp, sun: R.sun, power: R.power, dir: R.dir, ...o }); }
  addSea(o = {}) { const R = this.R; this.sea = sea({ a: R.sea, b: R.sea2, fog: R.fog, sun: R.sun, ...o }); this.scene.add(this.sea); this.sky = sky(R.top, R.bot, { glow: R.sun, sun: [R.dir[0] * -.08, .16, -1] }); this.scene.add(this.sky); this.scene.background = null; }
  hud() { clear(); return this.h = new Hud(); }
  pauseBtn() { this.h.btn('pause', 'Pause', () => this.pause()); }
  pause() { if (this.paused || this.ended) return; this.paused = true; const cr = !this.o.endless && (this.s || this.g)?.result?.().crit; const v = sheet(`<h2>Paused</h2><p>${this.help || ''}</p>${cr?.length ? `<ul class="crit">${cr.map(c => `<li>${g('star', 20)}<span>${c[0]}</span></li>`).join('')}</ul>` : ''}`, [['Keep playing', '', () => this.paused = false], ['Start over', 'alt', () => this.o.onRetry?.()], ['Leave', 'alt', () => this.o.onLeave?.()]], { mid: 1, stack: 1, dismiss: () => this.paused = false }); this.pv = v; }
  // The rules can ask for a choice: sim.offer = { title, sub?, options: [{ id, name, text, tag?, toy? }] }, answered with sim.take(i).
  // Time stands still while the cards are up. Bots answer inside their own bot function.
  ask(s) { if (!s.offer || this.asked === s.offer || window.__bot || this.demo || this.ended) return; const o = this.asked = s.offer; this.choosing = true; input.act = input.actHit = false; pick({ ...o, options: o.options.map(q => ({ ...q, pic: toyPic(q.toy || q.id) })) }, i => { this.choosing = false; input.act = input.actHit = false; if (!this.dead) { s.take(i); this.onPick?.(o.options[i], o); } }); }
  punch(k = 1) { this.kick = Math.min(1.6, this.kick + k * (S.set.shake ? 1 : .3)); } // camera leans in for a moment
  stop(sec) { this.freeze = Math.max(this.freeze, sec); }
  tick(dt) { // shared per-frame bookkeeping; returns the time step for the rules
    this.time += dt; if (this.sea) { this.sea.material.uniforms.t.value = this.time; } let k = dt; if (this.paused || this.choosing) return 0; if (this.freeze > 0) { this.freeze -= dt; k = 0; } else if (this.slow > 0) { this.slow -= dt; k = dt * .35; } this.hurtFx = Math.max(0, this.hurtFx - dt * 1.3); look.hurt = Math.min(1, this.hurtFx * 1.2); look.flash = Math.max(0, look.flash - dt * 3); return k; }
  fx(dt) { const d = this.paused || this.choosing ? 0 : dt; this.fov0 ??= this.camera.fov; if (this.kick > .002 || this.camera.fov !== this.fov0) { this.kick = Math.max(0, this.kick - dt * (1.6 + this.kick * 4)); this.camera.fov = this.fov0 * (1 - .13 * this.kick); this.camera.updateProjectionMatrix(); } this.bits.update(d); this.rings.update(d); this.labels.end(d); if (d) this.shake.apply(this.camera, d); }
  brief(title, goal) { if (!this.demo) setTimeout(() => !this.dead && !this.ended && big(title, goal), 350); }
  finish(r, wait = 1.4) { if (this.ended) return; this.ended = true; input.act = false; setTimeout(() => { if (!this.dead) this.o.onEnd?.(r); }, wait * 1000); }
  dispose() { this.dead = true; drive(0); this.labels.mat.dispose(); }
}
export { T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, sheet, closeSheets, pick, callout, bossCard, theme, drive, voice };
