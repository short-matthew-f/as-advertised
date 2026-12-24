// The Dark House on screen. The rules are in sim/house.js; this turns what happens there into light, noise and dread.
import { View, T, Kit, C, toy, Crowd, input, S, sfx, big, toast, damp, look, callout, bossCard, theme, drive, voice } from './base.js';
import { HouseSim, ROOMS, TOOLS, houseBot, FACE } from '../sim/house.js';
import { doll, husk } from './models.js';
import { HM, yawOf, pieceGeo, bulbGeo, lampGeo, leafGeo, wedgeGeo, torchGeo, boxGeo, leverGeo, listenerGeo, landlordGeo, shell } from './house_parts.js';
import { HouseHud } from './house_hud.js';
import { toyItem } from './models.js';
import { COL } from '../core/fx.js';
import { rooms, rim } from '../core/kit.js';
import { img, hasMedia, g as glyph } from '../ui/ui.js';
import { clamp, angDiff, ease } from '../core/rng.js';
import { blend } from '../core/audio.js';
import { tier } from '../core/engine.js';

const PI = Math.PI, DIST = 18.7, ZOOM = 1.14, OPEN = 1.7;
const turn = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
const HELP = 'Find bulbs in the drawers and put them in the lamps: a lit room is safe. They cannot move in your torchlight, and doors you shut have to be beaten down. When the last lamp is lit, be ready to run.';
const TIP = {
  walker: ['A husk', 'It cannot move in your light. Nudge the stick to turn on the spot.'],
  sleeper: ['Asleep', 'A gentle push on the stick is a quiet step.'],
  listener: ['No eyes', 'Your torch does nothing. It hears you. Lure it into a lit room.'],
  mimic: ['Not a drawer', 'Hold your light on it until it bursts.']
};

export class HouseView extends View {
  constructor(o) {
    super(o, { fov: 42, fog: 0x141c38, near: 26, far: 48, bits: 280 });
    this.s = new HouseSim({ ...o });
    const s = this.s, sc = this.scene, d = s.d;
    this.mat = toy(HM); this.help = HELP; this.queue = []; this.words = []; this.tags = [];
    rooms.clear(); s.rooms.forEach((q, i) => { rooms.rect.value[i].set(q.x + q.w / 2, q.y + q.h / 2, q.w / 2 - .02, q.h / 2 - .02); rooms.lit.value[i] = q.glow; });
    this.rim0 = rim.value.clone(); rim.value.setRGB(.1, .13, .24); sc.background = new T.Color(0x0e1530);
    this.look = { focus: .5, band: .36, soft: .34, blur: .7, bloom: .8, vig: .5, sat: 1.05 };

    // ---------- light: enough moon to read the rooms by, a torch, a glow around you, one for flares, one for his lantern ----------
    this.amb = new T.HemisphereLight(0x7a92e0, 0x2c2a4c, 1.05); sc.add(this.amb);
    this.moon = new T.DirectionalLight(0x8ea6f4, .8); this.moon.position.set(-6, 12, -4); sc.add(this.moon);
    const sp = this.spot = new T.SpotLight(0xffe6b0, 52, 11, .52, .5, 1.05);
    sp.castShadow = true; sp.userData.fixedShadow = 1; sp.shadow.mapSize.set(tier().shadow, tier().shadow); sp.shadow.bias = -.002; sp.shadow.normalBias = .02; sp.shadow.camera.near = .12; sp.shadow.camera.far = 12; sc.add(sp, sp.target);
    this.pool = new T.PointLight(0xffcf90, 4, 3.4, 1.6); this.flare = new T.PointLight(0xffa05a, 0, 8, 1.3); this.lamp = new T.PointLight(0xff9a3c, 0, 6.5, 1.3); sc.add(this.pool, this.flare, this.lamp);

    // ---------- things ----------
    for (const m of shell(s, this.mat)) sc.add(m);
    const many = (geo, n, o = {}) => new Crowd(sc, geo, n, { mat: HM, ...o });
    this.C = {
      drawer: many(pieceGeo('drawer'), 44), open: many(pieceGeo('open'), 44), ward: many(pieceGeo('wardrobe'), 14), wardopen: many(pieceGeo('wardopen'), 14), lamp: many(lampGeo(), 14), bulb: many(bulbGeo(), 40),
      head: new Crowd(sc, new Kit().ball(.16, C.white, { tint: 1, seg: 10 }).geo(), 14, { cast: false, mat: { glow: 1.1 } }),
      leaf: many(leafGeo(), 40), split: many(leafGeo(1), 40), hero: many(doll('hero', false), 1), walker: many(husk('grunt', false), 26), bed: many(doll('crew'), 8),
      guide: new Crowd(sc, new Kit().cone(.24, .62, C.white, { rx: PI / 2, tint: 1, seg: 4 }).geo(), 10, { cast: false, mat: { glow: 1.1 } })
    };
    if (d >= 7) this.C.listener = many(listenerGeo(), 14);
    if (s.twist === 'mimic') this.C.mimic = many(pieceGeo('mimic'), 6);
    if (s.phone) { this.phone = new T.Mesh(pieceGeo('phone'), this.mat); this.phone.position.set(s.phone.x, 0, s.phone.y); this.phone.rotation.y = yawOf(s.phone.f); this.phone.castShadow = true; sc.add(this.phone); }
    if (d) { this.C.flare = many(toyItem('flare'), 3, { cast: false }); this.C.radio = many(toyItem('radio'), 1); this.C.night = many(toyItem('night'), 3, { cast: false }); this.C.wedge = many(wedgeGeo(), 4); }
    const n = 11, bg = new T.BufferGeometry(), idx = []; for (let i = 1; i < n; i++) idx.push(0, i, i + 1);
    for (const a of ['position', 'color']) bg.setAttribute(a, new T.BufferAttribute(new Float32Array((n + 1) * 3), 3).setUsage(T.DynamicDrawUsage)); bg.setIndex(idx);
    this.beam = { n, m: new T.Mesh(bg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false })), torch: new T.Mesh(torchGeo(), this.mat) };
    this.beam.m.frustumCulled = false; this.beam.m.renderOrder = 3; sc.add(this.beam.m, this.beam.torch);
    this.lord = new T.Mesh(landlordGeo(), this.mat); this.lord.castShadow = true; this.lord.visible = false; sc.add(this.lord);
    this.box = new T.Mesh(boxGeo(), this.mat); this.box.visible = false; sc.add(this.box); this.C.lever = new Crowd(sc, leverGeo(), 6, { cast: false, mat: { glow: 1 } });
    // round pools of light on the floor: safe circles, the fuse box, his lantern
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 63); gr.addColorStop(0, '#fff'); gr.addColorStop(.86, '#666'); gr.addColorStop(.9, '#ddd'); gr.addColorStop(.97, '#aaa'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const tx = this.glowTex = new T.CanvasTexture(cv), pg = new T.PlaneGeometry(2, 2).rotateX(-PI / 2);
    this.pools = Array.from({ length: 5 }, () => { const m = new T.Mesh(pg, new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.visible = false; m.renderOrder = 2; sc.add(m); return m; });
    this.dv = s.doors.map(D => ({ a: D.st ? 0 : OPEN, side: 1, sh: 0 })); // how far each door hangs open
    this.rap = new Map();

    this.cam = { x: s.h.x, z: s.H - 4.6 }; this.zoom = ZOOM; this.flash = 0; this.beat = 0; this.mt = 0; this.yaw = PI;
    // ---------- on the glass ----------
    const h = this.hud(); h.pill('l', 'lamp', '0'); this.hearts = document.createElement('div'); this.hearts.className = 'hearts hzhearts'; h.box.append(this.hearts); h.gap(); this.pauseBtn(); h.action('', input);
    this.hz = new HouseHud(s, () => { s.h.tool = true; });
    if (!s.offer) this.title();
  }
  title() { this.brief(this.o.name || 'The Dark House', `One lamp is lit. Light the other ${this.s.toLight}. Something lives here.`); if (!this.demo) this.later(2.4, () => this.tell(`${glyph('star', 18)} ${this.s.star().text}${this.s.twist === 'flicker' ? '. Lighting the boiler room stops them failing' : ''}<br>${glyph('star', 18)} Find the photograph`, 5200)); }
  onPick() { if (!this.s.offer) this.title(); }
  later(sec, f) { this.queue.push({ t: sec, f }); }
  first(k) { if (S.seen['hz_' + k]) return false; S.seen['hz_' + k] = 1; return true; } // things worth saying exactly once, ever

  update(dt) {
    const s = this.s, h = s.h;
    if (window.__bot && s.offer) houseBot(s, window.__bot);
    this.ask(s);
    const k = this.tick(dt);
    if (k > 0 && !s.over) {
      input.mode = 'stick'; h.mx = input.x; h.my = input.y; h.held = input.act;
      if (input.actHit) h.hit = true;
      if (input.keys.KeyE && !this.ke) h.tool = true; this.ke = input.keys.KeyE;
      if (window.__bot) houseBot(s, window.__bot);
      s.update(k);
    }
    for (const q of this.queue) if ((q.t -= k) <= 0) q.f();
    this.queue = this.queue.filter(q => q.t > 0);
    for (const e of s.ev) this.event(e);
    s.ev.length = 0;
    this.draw(k ? dt : Math.min(dt, .02), k);
    this.fx(dt);
  }

  // ---------- words in the world ----------
  // Where a label may go: inside the glass, below the counters, and not over the hero. `loose` ones belong to a thing: they are
  // only pulled in while part of them still shows, not pinned to the edge when the thing itself is far away.
  place(str, x, y, z, size, { clear = true, loose = false } = {}) {
    const cam = this.camera, P = cam.projectionMatrix.elements, h = this.s.h, v = (this.v1 ||= new T.Vector3()).set(x, y, z).applyMatrix4(cam.matrixWorldInverse), q = (this.v2 ||= new T.Vector3()).set(h.x, .6, h.y).applyMatrix4(cam.matrixWorldInverse);
    const hw = -v.z / P[0], hh = -v.z / P[5], w = String(str).length * .34 * size + .28;
    if (!loose || Math.abs(v.x) < hw + w) v.x = clamp(v.x, Math.min(0, w - hw), Math.max(0, hw - w));
    if (!loose) v.y = clamp(v.y, -hh * (v.x + w > hw * .4 ? .48 : .6), hh * (v.x + w > hw * .4 ? .32 : .58)); // the map hangs lower than the rest
    if (clear && Math.abs(v.x - q.x) < w + .3 && Math.abs(v.y - q.y) < .8 + size * .5) v.y = q.y + 1 + size * .5;
    return v.applyMatrix4(cam.matrixWorld);
  }
  // Labels are collected while the scene is drawn and written at the end, the ones that matter first (`pri`). One that would
  // land on another, or on a message, is left out for that frame.
  tag(str, x, y, z, size, color, alpha = 1, o = {}) { this.tags.push({ str, x, y, z, size, color, alpha, o, pri: o.pri ?? 1 }); }
  bar(n, x, y, z, size, color) { this.tag('-'.repeat(n), x, y, z, size, color, 1, { clear: false, loose: true, pri: 3 }); }
  settle() {
    const cam = this.camera, P = cam.projectionMatrix.elements, G = document.getElementById('gl').getBoundingClientRect(), taken = [], v = this.v3 ||= new T.Vector3();
    for (const e of document.querySelectorAll('.callout b,.callout small,.toast')) { const q = e.getBoundingClientRect(); taken.push([(q.left + q.right - 2 * G.left) / G.width - 1, 1 - (q.top + q.bottom - 2 * G.top) / G.height, q.width / G.width, q.height / G.height]); }
    for (const q of this.tags.sort((a, b) => b.pri - a.pri)) {
      const p = this.place(q.str, q.x, q.y, q.z, q.size, q.o); v.copy(p).applyMatrix4(cam.matrixWorldInverse);
      const box = [v.x * P[0] / -v.z, v.y * P[5] / -v.z, q.str.length * .3 * q.size * P[0] / -v.z, (q.str[0] === '-' && q.str[1] !== '1' ? .16 : .42) * q.size * P[5] / -v.z];
      if (q.pri < 3 && taken.some(k => Math.abs(k[0] - box[0]) < k[2] + box[2] && Math.abs(k[1] - box[1]) < k[3] + box[3])) continue;
      taken.push(box); this.labels.text(q.str, p.x, p.y, p.z, q.size, q.color, q.alpha);
    }
    this.tags.length = 0;
  }
  // Words that jump up and fade. Kept here and placed again every frame, because the camera moves on while they are up.
  pop(str, x, y, z, color, size = .7, o = {}) {
    const p = this.place(str, x, y, z, size), life = o.life || .8;
    if (this.words.length > 40) this.words.shift();
    this.words.push({ str, x: p.x + (Math.random() - .5) * (o.jit ?? .4), y: p.y, z: p.z, color, size, life, t: 0, up: Math.min(o.up ?? 1.6, 1), pri: o.pri ?? 1 });
  }
  popped(dt) {
    for (const p of this.words) {
      const k = (p.t += dt) / p.life; if (k >= 1) continue;
      const swell = k < .15 ? .5 + k * 5 : 1.25 - Math.min(.25, (k - .15) * 1.6);
      this.tag(p.str, p.x, p.y + p.up * (1 - (1 - k) ** 2), p.z, p.size * swell, p.color, clamp((1 - k) * 3, 0, 1), { clear: false, pri: p.pri });
    }
    this.words = this.words.filter(p => p.t < p.life);
  }
  // A message goes to the end of the screen you are not walking about in.
  tell(html, ms = 3200) {
    const e = toast(html, ms);
    e.classList.toggle('up', this.s.h.y > this.s.H - 7.5);
    e.style.animationDuration = ms + 'ms'; // the fade is 3.2 s unless told otherwise, and a longer message would be gone before its time
  }

  // ---------- what just happened ----------
  event(e) {
    const { bits: b, s, rings: R } = this, h = s.h, once = k => this.first(k);
    const l = e.x != null ? Math.hypot(e.x - h.x, e.y - h.y) : 0, pan = e.x != null ? clamp((e.x - h.x) / 8, -1, 1) : 0, vol = clamp(1.1 - l / 14, .06, 1);
    const snd = (n, v = 1, o = {}) => sfx(n, { vol: v * vol, pan, ...o }), note = (ico, name, text) => this.tell(`${hasMedia(ico) ? img(ico, 'hzico') : ''}<b>${name}</b> ${text}`, 4200);
    switch (e.e) {
      // walking about
      case 'step': sfx('floorboard', { vol: .3, vary: .2 }); break;
      case 'noise': if (e.r > 3.4) R.add(e.x, e.y, e.r * .5, 0x9fb4ff, .7, .05, .2); break;
      case 'door': this.dv[e.D.n].side = e.me ? Math.sign(e.D.v ? h.mx : h.my) || 1 : e.D.v ? Math.sign(e.x - (s.lord?.x ?? 0)) || 1 : Math.sign(e.y - (s.lord?.y ?? 0)) || 1; snd('door_creak', .8, { rate: e.me ? 1 : .7 }); break;
      case 'shut': this.dv[e.D.n].slam = 1; sfx('door_shut', { vol: 1 }); this.shake.add(.22); b.burst(e.x, .5, e.y, 0xe8dcc0, 7, { v: 2.2, up: 2 }); if (e.chased) this.punch(.35); if (e.slam) { this.pop('SLAM', e.x, 1.8, e.y, COL.prize, 1.1, { jit: 0, life: 1 }); sfx('husk_groan', { vol: .8, rate: 1.4 }); this.stop(.06); } break;
      case 'bang': { const v = this.dv[e.D.n]; v.sh = 1; snd('door_bang', e.heavy ? 1.2 : .8, { rate: e.heavy ? .75 : 1.1, gap: .05 }); this.shake.add((e.heavy ? .26 : .12) * vol); b.burst(e.D.v ? e.D.c : e.x, .6, e.D.v ? e.y : e.D.c, C.woodL, e.heavy ? 6 : 3, { v: 2.4, up: 2.5 }); if (e.hp < .4) snd('hit_wood', .6, { rate: 1.5 }); break; }
      case 'burst': snd('door_burst', 1.2); this.shake.add(.5 * vol + .1); b.burst(e.x, .6, e.y, C.wood, 22, { v: 5, up: 5, s: 1.3 }); b.burst(e.x, .5, e.y, C.woodD, 10, { v: 4 }); if (l < 8) this.punch(.4); break;
      case 'nodoor': this.tell('The wedge needs a doorway. Stand in one.'); sfx('back'); break;
      case 'flat': this.tell('Battery flat. It comes back by itself, faster in a lit room.'); sfx('gate_bad', { vol: .5 }); break;
      case 'torch': sfx('torch_click'); break;
      // drawers and lamps
      case 'open': sfx('door_creak', { vol: .5, rate: 1.3 }); break;
      case 'empty': this.pop('empty', e.s.x, 1.5, e.s.y, COL.white, .55, { jit: 0 }); break;
      case 'full': this.pop('hands full', e.s.x, 1.6, e.s.y, COL.white, .55, { jit: 0, life: 1.2 }); break;
      case 'nobulb': this.pop('no bulb', h.x, 1.9, h.y, COL.white, .6, { jit: 0, life: 1 }); sfx('back'); break;
      case 'item': { const it = e.it; sfx(it === 'bulb' ? 'confirm' : it === 'coins' ? 'coin' : 'gate_good', { vol: .8 }); this.pop({ bulb: 'Bulb', heart: '+1 ♥', use: '+1 ' + (TOOLS[s.tools[0]?.id]?.name.split(' ').pop() || ''), battery: 'Battery', coins: '+5' }[it], e.s.x, 1.6, e.s.y, it === 'coins' ? COL.coin : COL.good, .7, { jit: 0, life: 1.1, pri: it === 'heart' || it === 'use' ? 2 : 1.2 }); if (it === 'bulb') { b.burst(e.s.x, .9, e.s.y, 0xffe9a8, 9, { v: 2.4, glow: 1 }); R.add(e.s.x, e.s.y, 1.5, 0xffe27a, .5); } break; }
      case 'photo': callout('The photograph', 'Everyone in it is smiling', 'prize'); sfx('star'); b.burst(e.s.x, 1, e.s.y, 0x9ff5ec, 16, { v: 3, glow: 1 }); break;
      case 'hammer': sfx('hit_wood', { vol: .8 }); b.burst(s.doing ? s.doing.x : h.x, .9, s.doing ? s.doing.y : h.y, 0xffd98a, 4, { v: 2, glow: 1 }); break;
      case 'put': if (e.q.put < e.q.need) { sfx('gate_good'); this.pop('1 more bulb', e.q.fx.x, 2.1, e.q.fx.y, COL.good, .6, { jit: 0, life: 1.6, pri: 2 }); } break;
      case 'siege': S.seen.hz_walker = 1; this.flash = 1; this.later(.12, () => { this.flash = 1; }); this.later(.3, () => sfx('thunder', { vol: .8 })); snd('husk_groan', 1.1); this.slow = 1; this.punch(.5); if (once('siege')) this.tell('<b>A husk.</b> It cannot move in your light. Nudge the stick to turn on the spot.', 5000); break;
      case 'lit': this.litUp(e.q, 1); if (e.q.type !== 'boiler' || s.twist !== 'flicker') note('ico_' + e.q.type, ROOMS[e.q.type].name + '.', e.perk); break;
      case 'relit': this.litUp(e.q, .6); break;
      // bad wiring
      case 'buzz': sfx('popup', { vol: .5, rate: .5 }); if (!this.wired) { this.wired = 1; this.tell(`The <b>${ROOMS[e.q.type].name.toLowerCase()}</b> lamp is failing. Hold the button beside it, or light the <b>boiler room</b> (!).`, 6000); } break;
      case 'held': sfx('gate_good'); this.litUp(e.q, .4); this.pop('Saved', e.q.fx.x, 2.1, e.q.fx.y, COL.good, .8, { jit: 0, life: 1.2, pri: 2 }); break;
      case 'out': sfx('breaker_trip', { vol: .6 }); this.tell(`The ${ROOMS[e.q.type].name.toLowerCase()} went dark. Relight it by its lamp, no bulb needed.${s.outs === 1 ? ' Lose one more and the star goes too.' : ''}`, 4800); break;
      case 'steady': callout('Heat', 'The wiring holds now', 'huge'); sfx('breaker_on', { vol: .8 }); this.shake.add(.3); break;
      // the house does things
      case 'lightning': this.flash = 1; this.hz.reveal = 1.6; this.later(.12, () => { this.flash = 1; }); this.later(.45 + Math.random() * .4, () => { sfx('thunder', { vol: .8 }); this.shake.add(.16); }); break;
      case 'phone': if (once('phone')) this.tell('<b>The phone.</b> It rings, and they come to listen, until you answer it.', 5000); break;
      case 'ring': snd('phone', 1); this.ringT = .9; this.pop('Ring', e.x, 1.7, e.y, COL.bad, .8, { life: 1, jit: 0, pri: 1.4 }); break;
      case 'answer': sfx('confirm'); this.tell(e.photo ? `“Your photograph is in the <b>${ROOMS[e.photo].name.toLowerCase()}</b>,” says somebody. “I put a star on the drawer.”` : e.n ? `“Bulbs in the <b>${ROOMS[e.room].name.toLowerCase()}</b>,” says somebody. “I marked them for you.”` : '“You are doing very well,” says somebody. It helps.', 5500); break;
      case 'upstairs': this.above(e, 9, .42); if (once('up')) this.tell('Somebody is walking about upstairs.'); break;
      case 'knock': { this.rap.set(e.f, .6); snd('knock', 1.1); this.later(.16, () => snd('knock', 1)); if (l < 7 && once('knock')) { voice('ann_34'); this.tell('Somebody is hiding in the wardrobe marked <b>Help!</b> They are blue on your map.', 4500); } break; }
      case 'lodger': sfx('gate_good'); { const more = s.lodgers.filter(l => l.st === 'hid' || l.st === 'flee').length; callout(s.nLodgers > 1 ? `${e.n} of ${s.nLodgers}` : 'A lodger', more ? `${more} more ${more > 1 ? 'are' : 'is'} hiding. Bring them in together` : h.safe ? 'That is everybody' : 'That is everybody. Find a lit room', 'prize'); } b.burst(e.x, .8, e.y, 0xffb92e, 10, { v: 2.6 }); break;
      case 'scared': snd('hurt', .7, { rate: 1.5 }); this.pop('eek', e.x, 1.6, e.y, COL.bad, .9, { life: 1.1 }); if (once('scared')) this.tell('It grabbed for the end of the line. They hid again: look for <b>Help!</b>'); break;
      case 'saved': sfx('star', { rate: 1 + e.n * .08 }); sfx('coin'); this.pop('+4', e.x, 1.7, e.y, COL.coin, .8); b.burst(e.x, .8, e.y, 0xffd98a, 12, { v: 3, glow: 1 }); if (e.last) this.later(.1, () => callout(e.all < e.of ? `${e.n} of ${e.of} are in` : e.of > 2 ? `All ${e.of} together` : e.of > 1 ? 'Both together' : 'Safe inside', `${e.all < e.of ? '' : 'That is a star. '}${{ heart: 'They bandage you up', use: `They had one more ${TOOLS[s.tools[0]?.id]?.name.toLowerCase()}`, coins: 'They pay you five coins' }[e.fed]}`, 'prize')); break;
      // them
      case 'comes': snd('husk_groan', .9, { rate: .75 }); if (s.d < 2 && once('comes')) this.tell('Something heard that.'); break;
      case 'freeze': snd('jar_crack', .3, { gap: .3 }); break;
      case 'topple': snd('hit_wood', 1, { rate: .6 }); b.burst(e.x, .4, e.y, 0x8a3463, 9, { v: 2 }); this.pop('Down', e.x, 1.6, e.y, COL.prize, .7, { life: 1.2, jit: 0 }); break;
      case 'spot': snd('husk_groan', .9); this.pop('!', e.x, 1.9, e.y, COL.bad, 1.4, { jit: 0 }); break;
      case 'wake': snd('husk_groan', .8, { rate: 1.2 }); this.pop('?', e.x, 1.7, e.y, COL.bad, 1, { jit: 0 }); break;
      case 'pop': b.burst(e.x, .6, e.y, e.k === 'mimic' ? C.wood : 0x8a3463, e.chain ? 12 : 18, { v: 5 }); sfx('husk_pop', { pan, gap: .04, rate: e.chain ? 1.2 : 1 }); if (e.k === 'mimic') { this.pop('+3', e.x, 1.6, e.y, COL.coin, .8); snd('coin', 1); } break;
      case 'bite': callout('Not a drawer', 'If it breathes, do not open it', 'bad'); S.seen.hz_mimic = 1; sfx('gate_bad'); break;
      case 'hurt': this.pop('-1', h.x, 1.9, h.y, COL.bad, 1.2, { life: 1, jit: 0, pri: 3 }); sfx('hurt'); sfx('boss_step', { vol: .8 }); this.shake.add(e.lord ? 1 : .7); this.hurtFx = 1; look.flash = .15; this.stop(e.lord ? .12 : .07); if (!e.lord && s.phase === 'search' && once('hurt')) this.tell('One of them touched you. Nudge the stick to turn, and hold your light on it.', 5000); break;
      case 'helped': callout('Get up!', 'A lodger pulls you to your feet', 'huge'); sfx('star'); sfx('rush'); this.slow = .7; b.burst(e.x, 1, e.y, 0xffe27a, 30, { v: 6, glow: 1 }); R.add(e.x, e.y, 5, 0xffe27a, .8); break;
      // tools
      case 'tool': this.toolFx(e); break;
      case 'glowout': case 'radioout': snd('spill', .4); b.burst(e.x, .3, e.y, 0x9a9a9a, 8, { v: 1.4 }); break;
      case 'unplug': snd('torch_click', 1); this.pop('click', e.x, 1.4, e.y, COL.bad, .8, { life: 1.2 }); if (once('unplug')) this.tell('He unplugged it. He pays for that electricity.'); break;
      case 'lordstun': snd('stagger', 1); this.pop('!?', e.x, 3, e.y, COL.prize, 1.2, { life: 1.4 }); break;
      // him
      case 'lordwarn': this.above(e, 12, .5); if (once('warn')) this.tell('Heavy steps overhead. They stop where he will come down.', 4600); break;
      case 'lord': snd('boss_roar', .8); if (once('lord')) bossCard({ img: 'por_landlord', cls: 'dim', name: 'The Landlord', line: 'He does not mind your torch. He cannot stand a lit room.', ms: 2900 }); else callout('The Landlord', 'Steps mark him on your map', 'bad'); break;
      case 'lordstep': { const v = clamp(1.2 - e.d / 16, .08, 1); sfx('boss_step', { vol: v, pan, gap: .1 }); this.shake.add(v * (s.phase === 'run' ? .2 : .14)); if (e.d < 16) this.hz.step(e.x, e.y); R.add(e.x, e.y, 1.2, 0xff5a6a, .5, .06, .5 * v); break; }
      case 'lordsee': sfx('boss_roar'); callout('He sees you', s.lodgers.length ? '' : 'Run', 'bad'); this.punch(.5); break;
      case 'lordgone': if (s.phase === 'search') this.tell(e.lit ? 'He will not stand in a lit room. The steps go away.' : 'The steps go quiet. He has gone back up.'); break;
      // the finish
      case 'allon': this.phase('glow'); break;
      case 'trip': this.phase('dark', e); break;
      case 'run': this.phase('run', e); break;
      case 'rise': b.burst(e.x, .2, e.y, 0x3b1d44, 10, { v: 2, up: 5 }); snd('husk_groan', .7, { rate: .8 }); break;
      case 'switch': sfx('stair_' + Math.min(5, e.n)); sfx('door_bang', { vol: .7, rate: 1.4 }); this.shake.add(.3); this.punch(.3); b.burst(s.box.x, 1.2, s.box.y, 0xffe27a, 16, { v: 4, glow: 1 }); this.pop(e.n + '/' + e.of, s.box.x, 2.4, s.box.y, COL.prize, 1.2, { jit: 0, life: .9, pri: 3 }); break;
      case 'power': sfx('breaker_on'); this.stop(.1); this.shake.add(.6); this.punch(.9); look.flash = .35; b.burst(s.box.x, 1.1, s.box.y, 0xffe27a, 40, { v: 7, glow: 1 }); this.crowdN = 0; break;
      case 'dawn': this.litUp(e.q, .8); sfx('stair_' + Math.min(5, 1 + Math.floor(e.n / e.of * 5)), { gap: .02 }); this.shake.add(.12 + e.got * .06); this.crowdN = (this.crowdN || 0) + e.got; if (e.got) this.pop('x' + this.crowdN, e.q.fx.x, 3, e.q.fx.y, COL.prize, 2.6, { jit: 0, life: 1 }); break;
      case 'lordpop': this.slow = 1; this.stop(.14); this.shake.add(1); this.punch(.8); sfx('boss_roar', { rate: 1.5 }); sfx('boom_small'); sfx('jackpot'); b.burst(e.x, 1.4, e.y, C.cream, 46, { v: 8, up: 8, s: 1.6, life: 1.3 }); b.burst(e.x, 1.2, e.y, C.gold, 34, { v: 6, up: 9, life: 1.3 }); R.add(e.x, e.y, 9, 0xffe27a, 1.1); callout('Evicted', 'and every light is on', 'huge'); break;
      case 'end':
        if (e.win) { this.won = 1; sfx('number_big'); this.later(.3, () => big('Home', s.saved ? `${s.saved} ${s.saved > 1 ? 'lodgers are' : 'lodger is'} coming with you` : 'Nobody is afraid of the dark any more')); S.seen.house = (S.seen.house || 0) + 1; } else { big('Lights out', { lord: 'The Landlord got you', mimic: 'The furniture got you', listener: 'It heard you' }[e.why] || (e.fin ? 'So close to the switch' : 'They got you in the dark')); sfx('die'); }
        this.finish(s.result(), e.win ? 3.4 : 2); break;
    }
  }
  litUp(q, k) { sfx('lamp_on', { vol: k }); this.later(.16, () => sfx('room_lit', { vol: k })); this.shake.add(.15 * k); this.rings.add(q.fx.x, q.fx.y, Math.max(q.w, q.h) * .7, 0xffd98a, .8); this.bits.burst(q.fx.x, 1, q.fx.y, 0xffe9a8, Math.round(24 * k), { v: 5, glow: 1 }); }
  toolFx(e) {
    const b = this.bits;
    if (e.id === 'flare') { sfx('flare'); this.rings.add(e.x, e.y, 2.5, 0xffa05a, .6); b.burst(e.x, .6, e.y, 0xffc24d, 26, { v: 4, glow: 1 }); }
    if (e.id === 'radio') { sfx('horn', { vol: .4, rate: 1.6 }); toast('They have all gone to listen.', 2400); }
    if (e.id === 'camera') { sfx('photo'); look.flash = .8; this.punch(.5); this.shake.add(.3); this.rings.add(e.x, e.y, 6, 0xffffff, .5); }
    if (e.id === 'wedge') { sfx('hit_wood', { rate: .8 }); this.rings.add(e.x, e.y, 1.2, 0xffc23d, .5); }
    if (e.id === 'night') { sfx('lamp_on'); this.rings.add(e.x, e.y, 1.9, 0xffe9a0, .7); }
  }
  // Footsteps overhead: dust comes down where they fall, from one place to another. The last one is where to look.
  above(e, n, gap) { for (let i = 0; i < n; i++) this.later(i * gap, () => { const k = i / (n - 1), x = e.x0 + (e.x1 - e.x0) * k, y = e.y0 + (e.y1 - e.y0) * k, l = Math.hypot(x - this.s.h.x, y - this.s.h.y), v = clamp(1.1 - l / 16, .12, .8); sfx('boss_step', { vol: v * .7, pan: clamp((x - this.s.h.x) / 8, -1, 1), rate: 1.25 }); this.shake.add(.09 * v); this.bits.burst(x + (i % 2 - .5) * .5, 2.6, y, 0xcfc6b4, 7, { v: .7, up: .4, g: 6, life: 1 }); this.rings.add(x, y, .8, 0xcfc6b4, .6, .05, .5); this.hz.step(x, y); }); }

  // ---------- the finish ----------
  phase(p, e) {
    const s = this.s, first = (S.seen.house || 0) < 2;
    if (p === 'glow') { callout('Every light is on', '', 'huge'); sfx('jackpot', { vol: .7 }); this.later(.9, () => { sfx('popup', { vol: .5, rate: .4 }); this.sag = 1; }); }
    if (p === 'dark') {
      document.querySelectorAll('.toast').forEach(e => e.remove());
      this.cine = { t: 0, box: e.box, entry: e.entry }; this.sag = 0; sfx('breaker_trip'); look.flash = .5; this.shake.add(.6); this.stop(.08);
      this.box.position.set(e.box.x, 0, e.box.y); this.box.rotation.y = yawOf(e.box.f); this.box.position.x -= FACE[e.box.f][0] * .02; this.box.visible = true;
      this.later(.35, () => voice('ann_23'));
      this.later(1.95, () => { sfx('door_burst'); sfx('boss_roar', { vol: .9 }); this.shake.add(.8); this.flash = 1; this.bits.burst(e.entry.x, .7, e.entry.y, C.wood, 30, { v: 6, up: 6 }); bossCard({ img: 'por_landlord', cls: 'dim', name: 'The Landlord', line: 'He has come about the electricity.', ms: 1700 }); });
    }
    if (p === 'run') { this.cine = null; theme('chase'); drive(1); sfx('rush'); callout('Run', `${s.swN} switches at the fuse box`, 'huge'); this.later(4, () => { if (s.phase === 'run') voice('ann_24'); }); }
  }
  shot() { // where the camera should be looking during the two seconds that nobody is in control
    const q = this.cine, h = this.s.h; if (!q) return null;
    if (q.t < .55) return [h.x, h.y, ZOOM * .92]; if (q.t < 1.75) return [q.box.x, q.box.y + 1, .8]; if (q.t < 3.05) return [q.entry.x, q.entry.y + 1.5, .8, 1]; // his face above the name card return [h.x, h.y, ZOOM];
  }

  // ---------- drawing ----------
  draw(dt, k) {
    const { s, labels: L, C: M } = this, h = s.h, t = this.time;
    L.begin(); for (const q in M) M[q].begin();
    this.hz.tick(dt); if (this.cine) this.cine.t += k;
    this.camera3(dt); this.lights(dt); this.furniture(dt); this.doors(dt); this.people(dt); this.finale(dt); this.guide(dt); this.popped(k ? dt : 0); this.settle();
    for (const q in M) M[q].end();
    // the pulse
    const F = s.phase === 'run' ? Math.max(.45, s.fear) : s.fear;
    this.beat -= dt * (1 + F * 1.5); if (F > .22 && this.beat <= 0 && !this.won && s.phase !== 'dawn') { this.beat = 1; sfx('heartbeat', { vol: F, vary: 0 }); }
    look.vig = damp(look.vig, s.phase === 'dawn' || this.won ? .25 : .5 + F * .7 + this.hurtFx * .8, 6, dt); look.sat = 1.05 - F * .25; look.blur = s.phase === 'dawn' || this.won ? 0 : .7;
    blend(s.phase === 'run' || s.phase === 'dark' ? 0 : clamp((s.lit - 1) / s.toLight, 0, 1) ** 1.3 * .9);
    if (s.phase === 'search') drive(clamp(F * 1.2 - .3, 0, .7));
    // the glass
    const U = this.h, end = s.phase === 'dawn' || this.won || s.over, key = h.hp + '|' + h.max;
    const ico = s.phase === 'run' ? 'bolt' : 'lamp'; // lamps that burn right now, or switches while you are at them
    if (this.ico !== ico) { this.ico = ico; U.p.l.e.firstElementChild.outerHTML = glyph(ico); }
    U.set('l', ico === 'bolt' ? s.sw + '/' + s.swN : s.rooms.filter(q => q.on).length + '/' + s.rooms.length, 1);
    if (this.gk !== key) { this.gk = key; this.hearts.innerHTML = Array.from({ length: h.max }, (_, i) => glyph(i < h.hp ? 'heart' : 'noheart', 22)).join(''); }
    const N = end || s.phase === 'dark' || s.phase === 'glow' ? null : s.nb, lab = { search: 'Hold:<br>search', take: 'Take', full: 'Hands<br>full', fix: 'Hold:<br>light it', relight: 'Hold:<br>relight', steady: 'Hold:<br>save it', shut: 'Shut<br>door', answer: 'Hold:<br>answer', nobulb: 'Needs<br>a bulb', switch: 'Hold<br>on!' }[N?.k] || '';
    U.act(lab, N?.k === 'switch' ? s.swP : s.doing ? s.prog : 0, !lab || N?.k === 'nobulb' || N?.k === 'full'); U.ab.style.opacity = lab ? 1 : 0; U.ab.style.pointerEvents = lab ? 'auto' : 'none'; U.ab.classList.toggle('hot', N?.k === 'switch' || (N?.k === 'shut' && (s.phase === 'run' ? N.behind : !!s.hunted)));
    this.hz.update(end || !!this.cine); this.speak(dt);
    if ((this.mt -= dt) <= 0) { this.mt = .1; this.hz.draw(t); }
  }
  camera3(dt) {
    const s = this.s, h = s.h, cam = this.camera, out = s.phase === 'dawn' || this.won, c = this.shot(), P = this.cam;
    let low = 0, x = h.x + Math.cos(h.a) * 1.1, z = h.y + Math.sin(h.a) * 1.1, zoom = s.phase === 'glow' ? ZOOM * 1.35 : s.phase === 'run' ? ZOOM * 1.06 : ZOOM, k = 3.6;
    if (!c) { x = clamp(x, 2.6, s.W - 2.6); z = clamp(z, s.phase === 'run' ? 2.4 : 5, s.H - 4.6); } // no point in looking at the garden
    if (c) { [x, z, zoom, low = 0] = c; k = 5.5; }
    if (out) { const w = Math.tan(21 * PI / 180); x = s.W / 2; z = s.H / 2 + .4; zoom = Math.max((s.W + 1.6) / (2 * w * cam.aspect), (s.H + 5) * .88 / (2 * w)) / DIST; k = 1.7; }
    if (s.doing?.k === 'switch') zoom *= .86;
    P.x = damp(P.x, x, k, dt); P.z = damp(P.z, z, k, dt); this.zoom = damp(this.zoom, zoom, out ? 1.5 : c ? 5 : 3, dt);
    const q = this.zoom, w = this.low = damp(this.low || 0, low, 6, dt); // `low`: from knee height, so you see his face under the hat
    cam.position.set(P.x, (16.4 - 9.6 * w) * q, P.z + (9 + 3.4 * w) * q); cam.lookAt(P.x, w * 1.1, P.z + .2); cam.updateMatrixWorld();
    this.scene.fog.near = 26 * q; this.scene.fog.far = 48 * q;
  }
  lights(dt) {
    const s = this.s, h = s.h, t = this.time, out = s.phase === 'dawn' || this.won;
    s.rooms.forEach((q, i) => { rooms.lit.value[i] = q.glow * (q.bad ? .35 + .65 * (Math.sin(t * 31 + i) * Math.sin(t * 7) > -.2) : this.sag ? .55 + .45 * Math.abs(Math.sin(t * 17)) : .97 + .03 * Math.sin(t * 9 + i * 3)); });
    this.flash = Math.max(0, this.flash - dt * 2.6); const fl = this.flash ** 2;
    // The blackout really is black for a moment. Then your eyes get used to it, or nobody could play.
    this.eyes = damp(this.eyes ?? 1, s.phase === 'dark' ? .22 : 1, s.phase === 'dark' ? 14 : 2.2, dt);
    this.amb.intensity = 1.05 * this.eyes + fl * 4 + (out ? .35 : 0) + (s.phase === 'run' ? .12 : 0); this.moon.intensity = .8 * this.eyes + fl * 4;
    const on = h.torch && !out && !this.won && s.phase !== 'glow', weak = h.bat < .2 ? (Math.sin(t * 40) * Math.sin(t * 13) > .3 ? .25 : 1) : 1, sp = this.spot, ca = Math.cos(h.a), sa = Math.sin(h.a);
    sp.intensity = damp(sp.intensity, on ? 56 * weak * (h.safe ? .7 : 1) : 0, 22, dt); sp.position.set(h.x + ca * .58, .62, h.y + sa * .58); sp.target.position.set(h.x + ca * 5, -.35, h.y + sa * 5); sp.castShadow = sp.intensity > 1; this.beamOut(sp.intensity / 56);
    this.pool.position.set(h.x - ca * .5, 2.1, h.y - sa * .5 + .4); this.pool.intensity = 3.8;
    let n = 0; const put = (x, y, r, color, a) => { const m = this.pools[n++]; if (!m) return; m.visible = true; m.position.set(x, .07 + n * .004, y); m.scale.setScalar(r); m.material.color.set(color); m.material.opacity = a; };
    let F = null;
    for (const g of s.glows) { const k = g.k === 'flare' ? Math.min(1, g.t) * (.85 + .15 * Math.sin(t * 23)) : 1; put(g.x, g.y, g.r, g.k === 'flare' ? 0xff8a3c : 0xffe08a, .5 * k); if (!F || g.k === 'flare') F = { x: g.x, y: g.y, i: (g.k === 'flare' ? 16 : 8) * k }; if (g.k === 'flare') { this.C.flare?.put(g.x, .3, g.y, 0, .5, 0xffffff, .5); if (Math.random() < dt * 26) this.bits.burst(g.x, .5, g.y, 0xffc24d, 1, { v: 1.6, up: 4, glow: 1, life: .5 }); } else this.C.night?.put(g.x, .3, g.y, 0, .5, 0xffffff, .35); }
    if (s.radio) { const j = Math.abs(Math.sin(t * 9)) * .12; this.C.radio?.put(s.radio.x, .32 + j, s.radio.y, Math.sin(t * 7) * .2, .7, 0xffffff, .1); if (Math.random() < dt * 3) this.labels.pop('♥', s.radio.x, 1.1, s.radio.y, COL.bad, .6, { life: 1.1 }); }
    if (this.box.visible && !out) { const k = .5 + .5 * Math.sin(t * 7); put(s.box.x, s.box.y, 1.9 + k * .3, 0xff4a2e, .35 + k * .3); F ||= { x: s.box.x, y: s.box.y + .3, i: 5 + k * 7 }; }
    const l = this.flare; l.intensity = F ? F.i : 0; if (F) l.position.set(F.x, 1.2, F.y);
    const Q = s.lord || (this.cine?.t > 1.85 ? this.cine.entry : null); this.lamp.intensity = Q && !out ? 11 + Math.sin(t * 11) : 0; if (Q) { this.lamp.position.set(Q.x, 1.5, Q.y + .5); if (!out) put(Q.x, Q.y, 1.5, 0xff7a2a, .34); }
    while (n < this.pools.length) this.pools[n++].visible = false;
  }
  // The beam itself, from the torch in the hero's hand to whatever it lands on, so the light on the floor is plainly theirs.
  beamOut(k) {
    const { s, beam: B } = this, h = s.h, n = B.n, P = B.m.geometry.attributes.position, Q = B.m.geometry.attributes.color, x = h.x + Math.cos(h.a) * .5 - Math.sin(h.a) * .16, y = h.y + Math.sin(h.a) * .5 + Math.cos(h.a) * .16;
    B.torch.visible = !this.won; B.torch.position.set(x, .56, y); B.torch.rotation.y = -h.a; B.m.visible = k > .05; if (!B.m.visible) return;
    P.setXYZ(0, x, .56, y); Q.setXYZ(0, .5 * k, .42 * k, .24 * k);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) * 2 - 1, a = h.a + u * .42, L = this.reach(x, y, a, 5.2), c = (1 - L / 5.4) * (1 - u * u) * .34 * k;
      P.setXYZ(i + 1, x + Math.cos(a) * L, .3, y + Math.sin(a) * L); Q.setXYZ(i + 1, c, c * .84, c * .5);
    }
    P.needsUpdate = Q.needsUpdate = true;
  }
  reach(x, y, a, far) { // how far a ray gets before a wall or a shut door
    const c = Math.cos(a), q = Math.sin(a), s = this.s;
    const hit = w => { const u = w.v ? c : q, l = (w.c - (w.v ? x : y)) / u; if (!(l > 0) || l >= far) return; const at = w.v ? y + q * l : x + c * l; if (at > w.a && at < w.b) far = l; };
    s.walls.forEach(hit); for (const D of s.doors) if (D.st === 1) hit(D);
    return far;
  }
  furniture(dt) {
    const { s, labels: L, C: M } = this, h = s.h, t = this.time, here = s.room(h.x, h.y), busy = s.phase === 'search';
    if (this.here !== here) { this.here = here; this.hereT = t; }
    for (const f of s.stuff) {
      const near = f.room === here && Math.hypot(f.x - h.x, f.y - h.y);
      if (f.k === 'drawer') { (f.open ? M.open : M.drawer).put(f.x, 0, f.y, yawOf(f.f), 1, 0xffffff, 0); if (f.open && f.item === 'bulb') M.bulb.put(f.x, .72, f.y, t, .9, 0xffffff, .3); if (busy && !f.open) { if (f.tip || (s.known && f.item === 'bulb')) M.bulb.put(f.x, 1.35 + Math.sin(t * 3) * .1, f.y, t, .7, 0xffffff, .3); else if (near && near < 5 && !f.hint) this.tag('?', f.x, 1.35 + Math.sin(t * 3 + f.x) * .06, f.y, .7, COL.prize, clamp(1.6 - near / 4, .35, 1), { clear: false, loose: true, pri: .5 }); if (f.hint && Math.hypot(f.x - h.x, f.y - h.y) < 10) this.tag('★', f.x, 1.7 + Math.sin(t * 4) * .1, f.y, 1.1, COL.coin, 1, { clear: false, pri: 2 }); } }
      if (f.k === 'wardrobe') { const r = this.rap.get(f) || 0; if (r > 0) this.rap.set(f, r - dt); (f.open ? M.wardopen : M.ward).put(f.x, 0, f.y, yawOf(f.f), 1, 0xffffff, 0, 1, 0, r > 0 ? Math.sin(r * 60) * .05 : 0); if (busy && !f.open && !(f.heard && f.lodger != null) && near && near < 5) this.tag('?', f.x, 1.95 + Math.sin(t * 3 + f.x) * .06, f.y, .7, COL.prize, clamp(1.6 - near / 4, .35, 1), { clear: false, loose: true, pri: .5 }); if (busy && f.lodger != null && f.heard && s.doing?.ref !== f && Math.hypot(f.x - h.x, f.y - h.y) < 9) this.tag('Help!', f.x, 2.3 + Math.sin(t * 5) * .08, f.y, .66, COL.prize, 1, { pri: 1.5 }); }
    }
    if (this.phone) { this.ringT = Math.max(0, (this.ringT || 0) - dt); this.phone.rotation.z = this.ringT > 0 ? Math.sin(t * 55) * .07 : 0; }
    for (const q of s.rooms) {
      M.lamp.put(q.fx.x, 0, q.fx.y, 0, 1, 0xffffff, q.glow * .15); if (q.glow > .3) M.head.put(q.fx.x, 1.2, q.fx.y, 0, 1, 0xffe9a8, 0);
      if (q.done || !busy) { if (busy && q.done && (!q.on || q.bad)) this.tag(q.on ? 'bzzt' : '!', q.fx.x, 2.1 + Math.sin(t * 5) * .1, q.fx.y, q.on ? .7 : 1, COL.coin, q.on ? .6 + .4 * Math.sin(t * 14) : 1, { pri: 1.6 }); if (q.part && s.doing?.ref !== q) this.bar(Math.ceil(q.part * 8), q.fx.x, 1.7, q.fx.y, .7, COL.coin); continue; }
      const l = Math.hypot(q.fx.x - h.x, q.fx.y - h.y); if (l > 9) continue; // a ghost of every bulb it still wants
      for (let i = q.put; i < q.need; i++) M.bulb.put(q.fx.x + (i - (q.need - 1) / 2) * .7, 1.62 + Math.sin(t * 2.4 + i) * .07, q.fx.y, t * .8, l < 5 ? 1.1 : .9, 0xffffff, s.bulbs ? .3 + Math.sin(t * 8) * .3 : 0);
      if (q.i === here && this.hereT > t - 2.6 && s.doing?.ref !== q && !q.part) this.tag(q.need > 1 ? `${ROOMS[q.type].name} ${q.put}/${q.need}` : ROOMS[q.type].name, q.fx.x, 2.5, q.fx.y, .5, COL.white, .85, { pri: .2 }); // what this room is, once, as you come in
      if (q.i === here && q.need > 1 && l < 5 && this.first('two')) this.tell(`A big room. Its lamp takes <b>${q.need} bulbs</b>.`, 4200);
      if (q.part && s.doing?.ref !== q) this.bar(Math.ceil(q.part * 8), q.fx.x, 2.05, q.fx.y, .7, COL.coin); // how far you got last time
    }
    for (let i = 0; i < s.bulbs && busy; i++) M.bulb.put(h.x + (i - (s.bulbs - 1) / 2) * .42, 1.5 + Math.sin(t * 3 + i) * .04, h.y, t * .8, .72, 0xffffff, .2);
    if (s.doing && s.doing.k !== 'switch' && s.prog > 0) this.tag('-'.repeat(Math.ceil(s.prog * 8)), s.doing.x, 2.35, s.doing.y, .8, COL.good, 1, { pri: 4 });
  }
  doors(dt) {
    const { s, C: M } = this, t = this.time;
    for (const D of s.doors) {
      const v = this.dv[D.n], hurt = D.hp < .62, P = hurt || D.st === 2 ? M.split : M.leaf; v.sh = Math.max(0, v.sh - dt * 3.4);
      v.a = damp(v.a, D.st === 1 ? 0 : OPEN, D.st === 1 ? 26 : 9, dt);
      const j = v.sh > 0 ? Math.sin(t * 70) * .06 * v.sh : 0, a = (v.a + j) * v.side, e = .13, fl = v.sh * .3;
      const one = (x, z, r) => D.st === 2 ? P.put(x + (D.v ? .35 : .1), .09, z + (D.v ? .1 : .35), r + .5, .95, 0xffffff, 0, 1, 1.5) : P.put(x, .02, z, r, 1, 0xffffff, fl);
      if (D.v) { one(D.c, D.a + e, -PI / 2 + a); one(D.c, D.b - e, PI / 2 - a); } else { one(D.a + e, D.c, -a); one(D.b - e, D.c, PI + a); }
      if (D.wedge) M.wedge?.put(D.v ? D.c + .2 : (D.a + D.b) / 2, .03, D.v ? (D.a + D.b) / 2 : D.c + .2, D.v ? 0 : PI / 2, 1, 0xffffff, .1);
      if (D.st === 1 && D.by) this.bar(Math.max(1, Math.ceil(D.hp * 7)), D.v ? D.c : (D.a + D.b) / 2, 1.5, D.v ? (D.a + D.b) / 2 : D.c, .8, D.hp < .35 ? COL.bad : COL.coin);
    }
  }
  people(dt) {
    const { s, labels: L, C: M } = this, h = s.h, t = this.time, dawn = s.phase === 'dawn' || this.won;
    M.hero.hop(h.x, h.y, this.yaw = turn(this.yaw, PI / 2 - h.a, 18, dt), 1.05, 0xffc23d, this.won ? t * 3 : h.walk * .6, h.mv > .08 || !!this.won, h.inv > 0 && Math.sin(t * 30) > 0 ? .5 : 0);
    for (const l of s.lodgers) if (l.st !== 'hid') M.bed.hop(l.x, l.y, PI / 2 - l.a, .8, [0xffb92e, 0x7fd6c0, 0xe88fa6, 0xb79ad6][l.n % 4], l.ph + (dawn ? t * 3 : 0), l.mv || dawn, l.slip ? .15 : 0, 0, l.st === 'follow' ? .14 : 0);
    for (const k of s.husks) {
      const l = Math.hypot(k.x - h.x, k.y - h.y), y = PI / 2 - k.a, sight = l < 9 && s.see(h.x, h.y, k.x, k.y);
      if (k.k === 'mimic') { // breathing furniture, until it has teeth
        if (k.st === 'still' && !k.frozen) { const br = 1 + Math.sin(t * 3.2 + k.ph) * .05; M.drawer.put(k.x, 0, k.y, y, 1, 0xffffff, 0, br * br, 0, k.creep ? Math.sin(t * 16) * .06 : 0); if (l < 5) this.tag('?', k.x, 1.35, k.y, .7, COL.prize, clamp(1.6 - l / 4, .35, 1), { clear: false, loose: true, pri: .5 }); if (sight && l < 6) for (const q of [-.13, .13]) L.text('.', k.x + q, 1.02, k.y, .8, COL.bad, .5 + .5 * Math.sin(t * 2 + k.ph)); } else { M.mimic?.put(k.x + (k.frozen ? Math.sin(t * 70) * .05 : 0), k.frozen ? 0 : Math.abs(Math.sin(k.ph * 2)) * .2, k.y, y, 1.05, 0xffffff, k.burn * .5, 1, k.frozen ? 0 : .15); if (k.frozen) this.bar(Math.ceil(k.burn * 6), k.x, 1.8, k.y, .7, COL.prize); }
        continue;
      }
      const seen = dawn || k.frozen || l < 3.4 || this.flash > .15 || (h.safe && l < 6), col = seen ? (k.frozen ? 0xd9c7f0 : 0x9a3a70) : 0x4b3a72, P = k.k === 'listener' ? M.listener || M.walker : M.walker;
      if (k.st === 'down' || k.st === 'sleep') P.put(k.x, .16, k.y, y, 1.05, col, 0, 1, k.st === 'down' ? 1.45 : -1.45);
      else if (k.st === 'cower') P.put(k.x + Math.sin(t * 60 + k.ph) * .04, 0, k.y, y, 1.05, col, .1, .8, -.2);
      else if (k.frozen) P.put(k.x + Math.sin(t * 70) * .025 * k.burn, 0, k.y, y, 1.05, col, k.burn * .55, 1, .16);
      else P.hop(k.x, k.y, y, 1.05, col, k.bang ? t * 3 : k.ph * .5, k.mv || k.bang, 0, 0, k.bang ? .4 * Math.abs(Math.sin(t * 9)) : k.st === 'chase' ? .32 : .08);
      if (k.st === 'down' && k.tm < 4 && l < 8) this.tag('!', k.x, .9 + (4 - k.tm) * .1, k.y, .7, COL.bad, .5 + .5 * Math.sin(t * 12), { clear: false, loose: true }); // about to get up again
      if (k.frozen && k.burn > .05) this.bar(Math.ceil(k.burn * 6), k.x, 1.7, k.y, .7, COL.prize);
      if (k.st === 'sleep' && l < 7 && sight) L.text('Z', k.x + .3, .9 + (t * .5 + k.ph) % 1 * .6, k.y, .5, COL.white, 1 - (t * .5 + k.ph) % 1);
      if (!seen && sight && k.st !== 'sleep' && k.st !== 'down' && k.k !== 'listener') for (const q of [-.1, .1]) L.text('.', k.x + q, 1.02, k.y, .8, COL.bad, .95); // eyes
    }
    const Q = s.lord, E = !Q && this.cine?.t > 1.9 ? this.cine.entry : null, m = this.lord; m.visible = !!(Q || E);
    if (Q) { m.position.set(Q.x + (dawn ? Math.sin(t * 60) * .06 : 0), Math.abs(Math.sin(Q.ph * 1.4)) * .12, Q.y); m.rotation.set(Q.bang ? .35 * Math.abs(Math.sin(t * 7)) : dawn ? -.25 : 0, this.lyaw = turn(this.lyaw || 0, PI / 2 - Q.a, 7, dt), 0); m.scale.setScalar(1.7 * (dawn ? .94 + Math.sin(t * 30) * .04 : 1)); if (Q.stun > 0 && s.phase !== 'dawn') this.tag('Dazed', Q.x, 3, Q.y, .7, COL.prize, 1, { loose: true, pri: 2 }); else if (Q.st === 'chase' && !dawn) L.text('!', Q.x, 3.1, Q.y, 1.4, COL.bad); }
    if (E) { const p = ease(clamp((this.cine.t - 1.9) * 3, 0, 1)); m.position.set(E.x, (1 - p) * 1.2, E.y); m.rotation.set(-.2 * (1 - p), 0, 0); m.scale.setScalar(1.7 * (.7 + .3 * p)); this.lyaw = 0; }
  }
  finale(dt) {
    const { s, labels: L, C: M } = this, t = this.time; if (!this.box.visible) return;
    const r = this.box.rotation.y, n = s.swN, c = Math.cos(r), q = Math.sin(r), bx = this.box.position.x, bz = this.box.position.z;
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (.95 / n), up = i < s.sw ? 1 : i === s.sw ? s.swP : 0, on = i < s.sw; M.lever.put(bx + u * c + -.06 * q, .72, bz - u * q + -.06 * c, r, 1, on ? 0x5fe08a : Math.sin(t * 7) > 0 ? 0xff5a3c : 0xa03020, 0, 1, 1.9 - up * 2.1); }
    if (s.phase === 'dawn' || this.won) return;
    const at = this.cine ? this.cine.t > .7 && this.cine.t < 1.7 : s.phase === 'run'; // while the camera is on it, and all through the chase
    if (at) this.tag('Fuse box', bx, 2.15 + Math.sin(t * 4) * .06, bz, .62, COL.coin, 1, { pri: 2 });
    if (s.doing?.k === 'switch') this.tag('-'.repeat(Math.ceil(s.swP * 8)), bx, 1.7, bz, .9, COL.good, 1, { pri: 4 });
  }

  // ---------- where to go, and what is behind you ----------
  guide(dt) {
    const s = this.s, h = s.h, t = this.time, G = this.C.guide, run = s.phase === 'run'; if ((!run && s.phase !== 'search') || s.over) return;
    let go = null, bd = 1e9; const D = !run && ((this.gt = (this.gt || 0) - dt) <= 0) ? s.flow(h.x, h.y) : null; if (D) this.gt = .3;
    const W = run ? this.wayT > t ? this.wayNow : (this.wayT = t + .2, this.wayNow = s.way()) : null;
    if (run) go = W.D ? s.box : null; else if (!D) go = this.go;
    else { const say = (x, y, c, v) => { if (v >= 0 && v < bd) { bd = v; go = { x, y, c }; } }, at = (x, y) => s.at(D, x, y), F = s.followers();
      const lost = s.lodgers.filter(l => l.st === 'hid' || l.st === 'flee');
      if (F.length && !lost.length) for (const q of s.rooms) { if (q.on) say(q.fx.x, q.fx.y, 0xffd98a, at(q.fx.x, q.fx.y)); }
      else if (s.bulbs) for (const q of s.rooms) { if (!q.done) say(q.fx.x, q.fx.y, 0xffd98a, at(q.fx.x, q.fx.y)); }
      else {
        for (const f of s.stuff) if (f.k === 'drawer' && ((!f.open && (f.tip || s.known) && f.item === 'bulb') || (f.open && f.item === 'bulb') || (s.d < 2 && !f.open && f.item === 'bulb'))) say(f.x, f.y, 0x9ff5ec, at(...s.front(f)));
        for (const l of lost) if (l.f.heard) say(l.f.x, l.f.y, 0x7df3e6, at(...s.front(l.f)));
      }
      this.go = go; }
    if (go && Math.hypot(go.x - h.x, go.y - h.y) > 2) {
      const key = go.x + ',' + go.y; if (this.gkey !== key || (this.gp = (this.gp || 0) - dt) <= 0) { this.gkey = key; this.gp = .2; const P = run ? W.D : s.flow(go.x + (s.isSolid(go.x, go.y) ? 0 : .01), go.y); this.gq = this.ahead(P) || go; }
      const q = this.gq, far = Math.hypot(q.x - h.x, q.y - h.y), a = this.ga = turn(this.ga ?? 0, Math.atan2(q.x - h.x, q.y - h.y), 9, dt), c = run ? 0xffe27a : go.c;
      for (let i = 0; i < (run ? 3 : 1); i++) { if (i && 1.25 + i * .62 > far + .3) break; const e = 1.25 + i * .62 + Math.sin(t * (run ? 9 : 5) - i) * .1; G.put(h.x + Math.sin(a) * e, .3, h.y + Math.cos(a) * e, a, run ? 1.15 - i * .15 : 1, c, 0); }
    }
    // Whatever is after you and off the screen gets a mark at your feet, on the side it is coming from.
    const warn = (q, size, c) => { const dx = q.x - h.x, dy = q.y - h.y, l = Math.hypot(dx, dy); if (l < 3.4 || l > 13) return; const a = Math.atan2(dx, dy), e = 1.7; G.put(h.x + Math.sin(a) * e, .22, h.y + Math.cos(a) * e, a, size * (1 + Math.sin(t * 12) * .12), c, 0); };
    for (const k of s.husks) if (k.st === 'chase' && !k.frozen) warn(k, .62, 0xff5f86);
    if (s.lord?.st === 'chase') warn(s.lord, 1, 0xff2f4a);
  }
  // A spot to walk straight at: the middle of the next doorway, or as far along the way as you can see from here.
  ahead(P) {
    const s = this.s, h = s.h; let q = { x: h.x | 0, y: h.y | 0 }, best = null;
    for (let n = 0; n < 6; n++) {
      const p = s.next(q.x, q.y, P), D = p?.door; if (!p) break;
      if (D) { const m = (D.a + D.b) / 2, x = D.v ? D.c : m, y = D.v ? m : D.c; if (Math.hypot(x - h.x, y - h.y) > .9) return { x, y }; }
      const c = { x: p.x + .5, y: p.y + .5 }; if (best && !s.see(h.x, h.y, c.x, c.y)) break;
      best = c; q = p;
    }
    return best;
  }
  // The one line at the top: the next thing to do, and in the first houses how. Everything that is true right now goes on
  // the list, most urgent first. A line stays up long enough to be read for as long as it is still true.
  speak(dt) {
    const s = this.s, h = s.h, H = this.hz, N = s.nb, novice = (S.seen.house || 0) < 2, F = s.followers().length, lines = [], say = (...l) => lines.push(l);
    if (s.over || s.phase === 'dawn' || this.won || s.phase === 'glow' || this.cine) return H.say('', 'lamp');
    if (s.phase === 'run') {
      const W = this.wayNow, T1 = { camera: 'Flash him first', flare: 'Drop a flare first', radio: 'Leave him the radio' }[s.tools[0]?.id];
      if (W?.met && N?.k !== 'switch') this.blockT = this.time + .8; // he shifts about: do not change the line with every step
      if (N?.k === 'switch') return H.say('Hold on until every switch is up', 'bolt', 'huge');
      if (this.blockT > this.time && W?.D) return H.say('He is in the way.<br>Follow the arrows', 'bolt', 'bad');
      if (this.blockT > this.time) return H.say(T1 ? 'No way round.<br>' + T1 : 'Let him come closer,<br>then slip past him', 'bolt', 'bad');
      return H.say(novice ? 'Run to the fuse box.<br>Shut the doors on him' : 'Run to the fuse box', 'bolt', 'huge');
    }
    this.meet();
    if ((this.hush = Math.max(0, (this.hush || 0) - dt)) > 0) return H.say('', 'lamp'); // somebody new is being introduced
    const near = s.husks.filter(k => k.st === 'chase' && Math.hypot(k.x - h.x, k.y - h.y) < 6.5).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    if (!h.safe) {
      const Q = s.siege; if (Q && Q.D.st === 1 && Q.k.st === 'chase') say('It is at the door. Point your light there', 'bolt', 'bad');
      if (s.lord?.st === 'chase') { if (N?.k === 'shut') say('Shut the door on him', 'bolt', 'bad'); say('Get to a lit room', 'bolt', 'bad'); }
      else if (near?.k === 'listener') { if (N?.k === 'shut') say('Shut the door on it', 'bolt', 'bad'); say('It hears you. Get to a lit room', 'bolt', 'bad'); }
      else if (near && (novice || near.k !== 'walker')) say('Keep your light on it until it falls over', 'bolt', 'bad');
    }
    const out = s.lodgers.filter(l => l.st === 'hid' || l.st === 'flee'), known = out.filter(l => l.f.heard).length, last = s.toLight - s.lit + 1 === 1;
    if (F && !out.length && !h.safe) say(F > 1 ? `Lead all ${F} to a lit room` : 'Lead the lodger to a lit room', 'crew');
    const bad = s.rooms[s.room(h.x, h.y)]; if (bad?.bad) say('This lamp is going out. Hold the button beside it', 'lamp', 'bad');
    if (s.bulbs) {
      const q = s.rooms[s.room(h.x, h.y)];
      if (last && out.length && !s.star().lost && s.nLodgers) say(out.length > 1 ? `Fetch the last ${out.length} lodgers first` : 'Fetch the last lodger first', 'crew');
      say(last ? 'Last lamp. Light it' : q && !q.done && novice ? 'Stand by the lamp and hold the button' : s.twist === 'flicker' && !s.steady ? 'Light a room. The boiler, if you can' : 'Put the bulb in a dark lamp', 'lamp');
    } else if (known) say('Find a bulb, or whoever is calling', 'ico_bulb');
    say(novice ? 'Find a bulb. Try the drawers' : 'Find a bulb', 'ico_bulb');
    const now = lines.find(l => l[0] === this.line), top = lines[0], stay = now && now !== top && this.time - this.lineT < 1.8 && !(top[2] && !now[2]), go = stay ? now : top;
    if (go[0] !== this.line) { this.line = go[0]; this.lineT = this.time; }
    H.say(...go);
  }
  meet() { // the first time you ever see each kind
    const s = this.s, h = s.h; if (h.safe) return;
    for (const k of s.husks) { if (S.seen['hz_' + k.k] || (k.k === 'mimic' && !k.frozen && !k.creep)) continue; const l = Math.hypot(k.x - h.x, k.y - h.y); if (l > (k.k === 'mimic' ? 4.5 : 5.6) || !s.see(h.x, h.y, k.x, k.y)) continue; S.seen['hz_' + k.k] = 1; this.tell(`<b>${TIP[k.k][0]}.</b> ${TIP[k.k][1]}`, 4500); this.hush = 1.2; this.slow = 1.5; this.punch(.6); sfx('husk_groan', { vol: .8 }); return; }
  }
  dispose() { super.dispose(); rooms.clear(); rim.value.copy(this.rim0); this.glowTex.dispose(); }
}
