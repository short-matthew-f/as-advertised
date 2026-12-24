// The battlefield: squares in two colours, the edge between them, the way a square turns over when it changes hands,
// and the buildings that turn with it. One draw call per kind of thing.
import { T, Kit, C, toy, Crowd } from './base.js';
import { Isles, cellSeed } from './isle.js';
import { ease } from '../core/rng.js';
const CELL = 4, FLIP = .55;
export const MINE = 0xffc23d, THEIRS = 0xa8407c, SAND = 0xd8bd8a;

// tinted parts are drawn 1.6 times brighter
const mix = (a, b, k, dark = 1) => { const c = new T.Color(a).lerp(new T.Color(b), k); c.multiplyScalar(dark / 1.6); return c.getHex(); };

export class Land {
  constructor(scene, field, region, R) {
    this.F = field; this.isle = new Isles(scene, region, 1, R); this.R = R;
    const tile = new Kit();
    tile.box(4.02, 1.15, 4.02, R.side, { y: -.66, r: .16, shade: .3 });
    tile.box(4.03, .26, 4.03, C.white, { y: -.05, r: .05, tint: 1 });
    tile.box(3.34, .05, 3.34, C.white, { y: .07, flat: 1, tint: 1 });
    this.tiles = new Crowd(scene, tile.geo(), 150, { recv: true, cast: false });
    const raft = new Kit(); // wreckage thrown up by the crash: sand with planks across it
    raft.box(3.9, .9, 3.9, 0xcfae78, { y: -.72, r: .3, shade: .3 });
    raft.box(3.5, .1, .5, C.wood, { y: -.2, z: -.9, ry: .16, r: .04 });
    raft.box(3.2, .1, .46, C.woodL, { y: -.2, z: .3, ry: -.2, r: .04 });
    raft.box(2.2, .1, .42, C.woodD, { x: .4, y: -.2, z: 1.3, ry: .4, r: .04 });
    this.rafts = new Crowd(scene, raft.geo(), 14, { recv: true, cast: false });
    this.edge = new Crowd(scene, new Kit().box(4.3, .34, .3, C.white, { y: 0, z: 1.98, r: .1, tint: 1 }).geo(), 260, { recv: true, cast: false });
    this.fill = new Crowd(scene, new Kit().box(1, .02, 1, C.white, { flat: 1, tint: 1 }).geo(), 40, { cast: false, mat: { glow: 1 } });
    this.flag = new Crowd(scene, new Kit().cyl(.045, .055, 1.5, C.woodD, { y: .75, seg: 5 }).box(.62, .38, .05, C.white, { x: .33, y: 1.28, tint: 1, flat: 1 }).geo(), 40, { cast: false });
    this.deco = this.isle.deco;
    // their squares are stained so that you can tell them apart in every sea, even the plum-coloured one
    const g = R.land, dim = R.land === 0x5b4a56 || R.land === 0x40323f;
    this.col = [[mix(g, 0xffd25e, dim ? .5 : .16, 1.02), mix(g, 0xffd25e, dim ? .36 : .06)], [mix(g, 0x8e2f6a, .62, .92), mix(g, 0x7a2558, .74, .86)]];
    this.back = mix(g, R.landD, .5, .86);
    this.turn = new Map(); this.edges(); this.y = 0;
  }
  // which borders need a strip: water, or a neighbour of another colour
  edges() {
    const F = this.F;
    for (const q of F.sq) {
      let m = 0;
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b], i) => { const n = F.cell(q.x + a, q.y + b); if (!n || n.side !== q.side || (n.zone === 'back') !== (q.zone === 'back')) m |= 1 << i; });
      q.em = m;
    }
  }
  flip(i, side) { this.turn.set(i, { t: 0, side }); this.edges(); }
  // how high something standing here is thrown while the square turns over
  hop(q) { const f = q && this.turn.get(q.i); return f ? Math.sin(Math.min(1, f.t / FLIP) * Math.PI) * 1.5 : 0; }
  // cam: where we look, so that squares a long way off are never sent; off: how far their island still is from ours
  draw(s, dt, time, cam, off, wave) {
    const lk = Math.min(1.25, cam.k), F = this.F, I = this.isle, { tiles, edge, fill, rafts, flag, deco } = this;
    I.begin(); for (const c of [tiles, edge, fill, rafts, flag]) c.begin();
    for (const [i, f] of this.turn) { f.t += dt; if (f.t > FLIP) this.turn.delete(i); }
    for (const q of F.sq) {
      const x = q.x * CELL, z0 = -q.y * CELL;
      if (Math.abs(x - cam.x) > 13 * cam.k / 1.24 || z0 - cam.z > 13 * cam.k / 1.24 || z0 - cam.z < -27) continue;
      if (q.home === 2) {
        if (off < .02) rafts.put(x, .02 - (s.t < 1.2 ? (1.2 - s.t) * 1.2 : 0) + Math.sin(time * 1.3 + q.x) * .03, z0, (q.x * 7 + q.y * 3) % 4 * 1.5708, 1, 0xffffff);
        continue;
      }
      const z = z0 - (q.home ? off : 0), f = this.turn.get(q.i), k = f ? ease(f.t / FLIP) : 0, roll = f ? k * Math.PI * 2 * (q.i % 2 ? 1 : -1) : 0;
      let side = q.side;
      if (f && k < .5) side = 1 - f.side;
      let y = Math.sin(time * 1.1 + q.x) * .03 + (f ? Math.sin(k * Math.PI) * 1.9 : 0), glow = f ? Math.sin(k * Math.PI) * .16 : 0;
      if (wave >= 0 && q.home) {
        const d = Math.hypot(q.x - F.f1.x, q.y - F.f1.y) * 1.3;
        if (d < wave) { const u = Math.max(0, 1 - (wave - d) / 2.4); side = 0; y += u * .7; glow = Math.max(glow, u * .3); } // what the wave has not reached stays as it was
      }
      const back = q.zone === 'back', tone = cellSeed(q) & 1; tiles.put(x, y, z, 0, 1, back ? this.back : this.col[side][tone], glow, 1, 0, roll);
      const rim = side ? THEIRS : back ? 0xb98d2f : MINE;
      for (let i = 0; i < 4; i++) if (q.em >> i & 1 && !f) edge.put(x, y + (back ? -.06 : 0), z, i * 1.5708, 1, rim, glow + (q.cap > 0 && !back ? .25 * Math.max(0, Math.sin(time * 9)) : 0));
      if (q.cap > .02 && !f && wave < 0) {
        const w = 3.34 * Math.sqrt(Math.min(1, q.cap)); fill.put(x, y + .115, z, 0, w, side ? 0xd9962c : 0x9c3a74);
      }
      if (q.done) fill.put(x, y + .112, z + 1.45, 0, .4, 0xfff1d6);
      const fresh = q.b || q.p;
      const lit = !back && Math.abs(x - cam.x) < 3.4 * lk + 1.5 && Math.abs(z - cam.z) < 6.8 * lk + 1.5; // a shadow nobody can see still costs a draw call
      if (q.b) {
        const m = I.build(q.i, q.b.t, Math.min(5, q.b.l), x, y, z, back ? .95 : 1, 0, { ry: q.b.t === 'cannon' ? q.aim : 0 });
        m.rotation.z = roll;
        m.castShadow = lit;
        if (!back && (q.b.t === 'tent' || q.b.t === 'cannon' || q.b.t === 'forge')) flag.put(x - 1.5, y + .05, z - 1.35, Math.sin(time * 3 + q.i) * .16, 1, side ? 0x9c3a72 : 0xffb92e, 0, 1, 0, roll);
      }
      else if (q.p) I.build(q.i, '@' + q.p, 1, x, y, z, .9).castShadow = lit;
      if (!fresh) {
        const h = (cellSeed(q) * 2654435761 >>> 0) % 7;
        if (h < 4 && q !== F.f1 && q !== F.f0 && !f) {
          const i = h < 2 ? 2 : h < 3 ? 1 : 0, a = h * 1.7 + q.i;
          if (back || i) deco[i].put(x + Math.cos(a) * 1.35, y + .06, z - Math.abs(Math.sin(a)) * 1.3, a, .7, 0xffffff);
        }
      }
    }
    for (const c of [tiles, edge, fill, rafts, flag]) c.end();
  }
  end() { this.isle.end(); }
}

// Where the Charge will go: a gold lane on the ground that grows while you hold.
export class Lane {
  constructor(scene) {
    const g = new T.BufferGeometry(), P = [-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1, -1.5, 0, 1, 1.5, 0, 1, 0, 0, 1.24], A = [.05, .05, .6, .6, .75, .75, .9];
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('a', new T.Float32BufferAttribute(A, 1));
    g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5]);
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color(0xffc23d) }, o: { value: 0 }, t: { value: 0 } }, vertexShader: 'attribute float a;varying float v,z;void main(){v=a;z=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v,z;uniform vec3 c;uniform float o,t;void main(){float s=.65+.35*step(.5,fract(z*5.-t*2.4));gl_FragColor=vec4(c*1.15,v*o*(z>1.?1.:s));}' });
    this.m = new T.Mesh(g, this.mat); this.m.renderOrder = 2; this.m.visible = false; this.m.frustumCulled = false; scene.add(this.m); this.k = 0;
  }
  draw(on, x, z, yaw, len, full, dt, time) {
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 12); this.m.visible = this.k > .02; if (!this.m.visible) return;
    if (on) { this.m.position.set(x, .16, z); this.m.rotation.y = yaw; this.m.scale.set(1.25, 1, len); }
    this.mat.uniforms.o.value = this.k * (full ? .8 : .45);
    this.mat.uniforms.t.value = time;
    this.mat.uniforms.c.value.set(full ? 0xffd95a : 0xfff1d6);
  }
}
