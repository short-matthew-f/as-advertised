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
    this.deco = this.isle.deco; for (const d of this.deco) d.m.castShadow = false; // grass and pebbles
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
  // the square a flag stands on only changes colour: the pole would go round with it
  flip(i, side) { if (i !== this.F.f1.i && i !== this.F.f0.i) this.turn.set(i, { t: 0, side }); this.edges(); }
  // how high something standing here is thrown while the square turns over
  hop(q) { const f = q && this.turn.get(q.i); return f ? Math.sin(Math.min(1, f.t / FLIP) * Math.PI) ** .7 * 3.4 : 0; } // clear of the square while it turns under them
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
      else if (q.p) I.build(q.i, '@' + q.p, 1, x, y, z, .9).castShadow = false; // small things: not worth a second draw call each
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

// Where the Charge will go: the ring on the ground is where you will stop, and the gold runs up to it while you hold.
export class Lane {
  constructor(scene) {
    const N = this.N = 28, n = 4 + 1 + N * 3, g = this.g = new T.BufferGeometry(), I = [0, 2, 1, 1, 2, 3], ring = (a, b) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; I.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
    for (let i = 0; i < N; i++) I.push(4, 5 + i, 5 + (i + 1) % N); // the floor of the ring, then its rim
    ring(5 + N, 5 + N * 2);
    this.p = new T.BufferAttribute(new Float32Array(n * 3), 3); this.a = new T.BufferAttribute(new Float32Array(n * 2), 2); g.setIndex(I);
    g.setAttribute('position', this.p.setUsage(T.DynamicDrawUsage)); g.setAttribute('a', this.a.setUsage(T.DynamicDrawUsage));
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color(0xffc23d) }, o: { value: 0 }, t: { value: 0 } }, vertexShader: 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform vec3 c;uniform float o,t;void main(){float s=v.y<0.?1.:.6+.4*step(.5,fract(v.y*.6-t*2.4));gl_FragColor=vec4(c*1.15,v.x*o*s);}' });
    this.m = new T.Mesh(g, this.mat); this.m.renderOrder = 2; this.m.visible = false; this.m.frustumCulled = false; scene.add(this.m); this.k = 0;
  }
  // to: where the Charge ends (from the rules), m: how full the gather is, ready: letting go would do something
  draw(to, x, y, m, ready, dt, time) {
    this.k += ((to ? 1 : 0) - this.k) * Math.min(1, dt * 14); this.m.visible = this.k > .02; if (!this.m.visible) return;
    if (to) {
      const P = this.p.array, A = this.a.array, N = this.N, Y = .17, dx = to.x - x, dy = to.y - y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, R = 1.15, w = .95, end = Math.max(0, l - R) * m;
      const put = (i, px, py, a, s) => { P.set([px, Y, -py], i * 3); A.set([a, s], i * 2); };
      put(0, x - uy * w, y + ux * w, .12, 0); put(1, x + uy * w, y - ux * w, .12, 0);
      put(2, x + ux * end - uy * w, y + uy * end + ux * w, .75, end); put(3, x + ux * end + uy * w, y + uy * end - ux * w, .75, end);
      put(4, to.x, to.y, ready ? .5 : .16, -1);
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        put(5 + i, to.x + c * R, to.y + s * R, ready ? .5 : .16, -1); put(5 + N + i, to.x + c * R, to.y + s * R, 1, -1); put(5 + N * 2 + i, to.x + c * (R + .2), to.y + s * (R + .2), 1, -1);
      }
      this.p.needsUpdate = this.a.needsUpdate = true;
    }
    this.mat.uniforms.o.value = this.k * (ready ? .85 : .6); this.mat.uniforms.t.value = time; this.mat.uniforms.c.value.set(ready ? 0xffd95a : 0xfff1d6);
  }
}

// Where something is about to land: a red outline, and a ring in it that closes until it does. Drawn over the people, because
// it is under a crowd that it matters. All of them in one draw call.
export class Spots {
  constructor(scene, max = 24) {
    const g = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), A = n => new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); this.max = max;
    g.setAttribute('ic', this.col = A(3)); g.setAttribute('ik', this.k = A(2));
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      vertexShader: 'attribute vec3 ic;attribute vec2 ik;varying vec3 c;varying vec2 k,p;void main(){c=ic;k=ik;p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      // k.x: how far the ring has closed, k.y: it has just hit. A dark edge on both sides, so that it reads on any ground
      fragmentShader: `varying vec3 c;varying vec2 k,p;
float band(float r,float at,float w){return 1.-smoothstep(w*.7,w,abs(r-at));}
void main(){float r=length(p);if(r>1.)discard;
float rim=band(r,.93,.06),ring=band(r,max(.02,.9*(1.-k.x)),.05),dark=max(band(r,.93,.09),band(r,max(.02,.9*(1.-k.x)),.075));
float a=max(max(rim,ring)*.95,max(dark*.5,.1+.5*k.y));
gl_FragColor=vec4(mix(c*.25,c,max(max(rim,ring),step(dark,.01))),a);
#include <colorspace_fragment>
}` });
    this.m = new T.InstancedMesh(g, mat, max); this.m.renderOrder = 7; this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); this.tmp = new T.Color(); this.n = 0;
  }
  begin() { this.n = 0; }
  put(x, z, r, color, k, hit) {
    const i = this.n; if (i >= this.max) return; this.n++; const a = this.m.instanceMatrix.array, o = i * 16, c = this.tmp.set(color);
    a.fill(0, o, o + 16); a[o] = a[o + 10] = r; a[o + 5] = a[o + 15] = 1; a[o + 12] = x; a[o + 13] = .2; a[o + 14] = z;
    this.col.array.set([c.r, c.g, c.b], i * 3); this.k.array.set([k, hit ? 1 : 0], i * 2);
  }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.needsUpdate = this.col.needsUpdate = this.k.needsUpdate = true; }
}
