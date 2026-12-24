// Toy workshop: every model is built from rounded blocks and merged into one vertex-coloured mesh.
import * as T from 'three';
export const C = { gold: 0xffb92e, goldD: 0xd98e14, teal: 0x1fa6a0, tealD: 0x12716d, plum: 0x8a3463, plumD: 0x5b2044, ink: 0x2b1626, skin: 0xf3cb98, wood: 0xc98f55, woodD: 0x8f5c33, woodL: 0xe0b27a, cream: 0xfff1d6, white: 0xfaf4e8, stone: 0x9aa0a0, stoneD: 0x6d7478, grass: 0x86b84f, grassD: 0x5f9440, sand: 0xe6c88e, snow: 0xeaf3f4, prize: 0x4be0d2, red: 0xd2503f, leaf: 0x4f8f46, brass: 0xd8a23f, dark: 0x33262c, glass: 0xbfe9ee, lilac: 0xb79ad6, pink: 0xe88fa6 };
const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s1 = new T.Vector3(), col = new T.Color();
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.ix = []; }
  add(g, color, o = {}) {
    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, tint = 0, shade = 0 } = o;
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s1.set(sx, sy, sz)); const nm = new T.Matrix3().getNormalMatrix(m4);
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3; col.set(color); g.computeBoundingBox(); const bb = g.boundingBox, hh = Math.max(1e-4, bb.max.y - bb.min.y);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 - shade * (1 - (v.y - bb.min.y) / hh); v.applyMatrix4(m4); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(col.r * k, col.g * k, col.b * k); this.t.push(tint); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(base + i);
    g.dispose(); return this;
  }
  // Rounded block: the main building material.
  box(w, h, d, color, o = {}) { const r = Math.min(o.r ?? .08, w / 2.01, h / 2.01, d / 2.01); if (r < .015 || o.flat) return this.add(new T.BoxGeometry(w, h, d), color, o); return this.add(round(w, h, d, r), color, o); }
  cyl(rt, rb, h, color, o = {}) { return this.add(new T.CylinderGeometry(rt, rb, h, o.seg || 14, 1, !!o.open), color, o); }
  cone(r, h, color, o = {}) { return this.add(new T.ConeGeometry(r, h, o.seg || 12), color, o); }
  ball(r, color, o = {}) { return this.add(new T.SphereGeometry(r, o.seg || 12, o.rows || 8), color, o); }
  tor(r, t, color, o = {}) { return this.add(new T.TorusGeometry(r, t, o.tseg || 6, o.seg || 14, o.arc || Math.PI * 2), color, o); }
  lathe(pts, color, o = {}) { return this.add(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), o.seg || 12), color, o); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('aTint', new T.Float32BufferAttribute(this.t, 1)); g.setIndex(this.ix); g.computeBoundingSphere(); return g; }
  mesh(mat = toy(), o = {}) { const m = new T.Mesh(this.geo(), mat); m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true; return m; }
}
function round(w, h, d, r) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2];
  for (let i = 0; i < P.count; i++) { const a = [P.getX(i), P.getY(i), P.getZ(i)], inn = [], n = []; for (let k = 0; k < 3; k++) { const x = a[k], S = Math.sign(x), outer = Math.abs(x) > .4; inn[k] = S * (H[k] - r); n[k] = outer ? S : 0; } const l = Math.hypot(...n) || 1; P.setXYZ(i, inn[0] + n[0] / l * r, inn[1] + n[1] / l * r, inn[2] + n[2] / l * r); N.setXYZ(i, n[0] / l, n[1] / l, n[2] / l); }
  return g;
}
// ---------- material: soft vinyl with a warm rim; per-instance tint + flash; optional lit rooms ----------
export const rim = { value: new T.Color(.42, .36, .26) };
const mats = new Map();
export function toy(opt = {}) {
  const key = JSON.stringify(opt); if (mats.has(key)) return mats.get(key);
  const m = new T.MeshLambertMaterial({ vertexColors: true, transparent: !!opt.alpha, opacity: opt.alpha || 1, side: opt.double ? T.DoubleSide : T.FrontSide, depthWrite: !opt.alpha }); m.userData.keep = true; if (opt.nofog) m.fog = false;
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = rim; sh.uniforms.uRooms = rooms.rect; sh.uniforms.uLit = rooms.lit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aTint;${opt.inst ? 'attribute vec3 iTint;attribute float iFlash;' : ''}varying float vFl;varying vec3 vWp;varying vec3 vVn;`)
      .replace('#include <color_vertex>', opt.inst ? 'vColor=vec4(mix(color.rgb,color.rgb*iTint*1.6,aTint),1.);vFl=iFlash;' : 'vColor=vec4(color.rgb,1.);vFl=0.;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>\nvec4 wp4=vec4(transformed,1.);${opt.inst ? 'wp4=instanceMatrix*wp4;' : ''}wp4=modelMatrix*wp4;vWp=wp4.xyz;vVn=normalize(transformedNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim;varying float vFl;varying vec3 vWp;varying vec3 vVn;${opt.rooms ? 'uniform vec4 uRooms[14];uniform float uLit[14];' : ''}`)
      .replace('#include <opaque_fragment>', `float rm=pow(1.-clamp(normalize(vVn).z,0.,1.),3.);outgoingLight+=uRim*rm*diffuseColor.rgb*(.4+.6*smoothstep(-.2,.6,normalize(vVn).y));
      ${opt.rooms ? 'for(int i=0;i<14;i++){vec4 r=uRooms[i];vec2 d=abs(vWp.xz-r.xy)-r.zw;float in1=1.-smoothstep(-.12,.12,max(d.x,d.y));float fall=1.-.45*length((vWp.xz-r.xy)/(r.zw+1.));outgoingLight+=diffuseColor.rgb*vec3(1.25,.93,.58)*in1*uLit[i]*fall*(.72+.28*normalize(vVn).y);}' : ''}
      ${opt.glow ? `outgoingLight=diffuseColor.rgb*${opt.glow.toFixed(2)};` : ''}
      outgoingLight=mix(outgoingLight,vec3(1.6,1.5,1.35),vFl);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; mats.set(key, m); return m;
}
export const rooms = { rect: { value: Array.from({ length: 14 }, () => new T.Vector4(1e4, 1e4, .1, .1)) }, lit: { value: new Array(14).fill(0) }, clear() { this.rect.value.forEach(r => r.set(1e4, 1e4, .1, .1)); this.lit.value.fill(0); } };
// ---------- lighting rig ----------
export function lights(scene, o = {}) {
  const h = new T.HemisphereLight(o.sky ?? 0xcfeaf0, o.ground ?? 0x9b7458, o.hemi ?? 1.35); scene.add(h);
  const d = new T.DirectionalLight(o.sun ?? 0xffe2b0, o.power ?? 2.5); const dir = new T.Vector3(...(o.dir || [-6, 13, 7])); const S = o.size || 16; d.castShadow = o.shadow ?? true;
  Object.assign(d.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 70 }); d.shadow.mapSize.set(o.map || 1024, o.map || 1024); d.shadow.bias = -.0012; d.shadow.normalBias = .035; d.shadow.radius = 2.2; scene.add(d, d.target);
  let sz = S, far = 2; return { hemi: h, sun: d, resize(n) { sz = n; far = 2 * Math.max(1, n / S); Object.assign(d.shadow.camera, { left: -n, right: n, top: n, bottom: -n, far: 70 * far / 2 + n }); d.shadow.camera.updateProjectionMatrix(); }, follow(x, y, z) { const step = sz * 2 / (o.map || 1024) * 4; x = Math.round(x / step) * step; z = Math.round(z / step) * step; d.target.position.set(x, y, z); d.position.set(x, y, z).addScaledVector(dir, far); } };
}
// ---------- characters ----------
export const rank = { n: 0, hat: null }; // how grand Nobody looks: 0 bare, 1 paper hat, 2 brass pot, 3 crown and cape, 4 the works
const bodyProfile = [[0, 0], [.27, .01], [.3, .06], [.285, .2], [.2, .5], [.13, .6], [0, .62]];
export function doll(kind = 'crew', lo = true) {
  const k = new Kit(), seg = lo ? 10 : 20, rows = lo ? 7 : 14, wood = 0xf0cfa0, hero = kind === 'hero'; k.lathe(hero ? [[0, 0], [.27, .01], [.31, .08], [.31, .2], [.24, .44], [.15, .6], [0, .62]] : bodyProfile, 0xd9d9d9, { seg, tint: 1 }); k.ball(.25, hero ? wood : C.white, { y: .8, seg, rows, tint: hero ? 0 : 1 });
  const eye = (r = .034, y = .82) => { for (const s of [-1, 1]) k.ball(r, C.ink, { x: s * .085, y, z: .225, seg: 7, rows: 5, sy: 1.25 }); }; eye();
  if (hero) { for (const s of [-1, 1]) k.box(.1, .034, .03, C.ink, { x: s * .09, y: .895, z: .222, rz: s * .34, flat: 1 }); k.tor(.075, .013, C.ink, { y: .69, z: .222, arc: Math.PI, seg: 8, tseg: 4 }); k.tor(.17, .062, C.teal, { y: .57, rx: Math.PI / 2, seg: 16, tseg: 7 }); k.box(.1, .28, .055, C.teal, { x: .12, y: .43, z: .25, rz: .25, rx: -.12, r: .02 }); k.box(.09, .2, .055, C.tealD, { x: .02, y: .46, z: .26, rz: -.3, rx: -.12, r: .02 }); }
  if (hero && rank.hat) rank.hat(k); if (hero) { const r = rank.hat ? 0 : rank.n; if (r === 1) { k.add(new T.ConeGeometry(.3, .34, 4), 0xfaf1dc, { y: 1.1, ry: .785, sz: .5, sx: 1.05 }); k.box(.5, .09, .3, 0xeadcbb, { y: .985, r: .02 }); k.box(.14, .02, .01, 0x9a8a78, { y: 1.07, z: .115, rx: -.35, flat: 1 }); } if (r === 2) { k.lathe([[.275, 0], [.285, .05], [.25, .17], [.12, .26], [0, .27]], C.brass, { y: .92, seg }); k.cyl(.33, .33, .03, C.goldD, { y: .935, seg }); k.box(.26, .05, .07, C.dark, { y: .99, z: -.38, r: .02 }); } if (r >= 3) { const h = r > 3 ? .27 : .19; k.cyl(.235, .25, .1, C.gold, { y: 1.0, seg }); for (let i = 0; i < 6; i++) { const a = i * 1.047; k.cone(.075, h, C.gold, { x: Math.cos(a) * .19, z: Math.sin(a) * .19, y: 1.05 + h / 2, seg: 5 }); k.ball(.034, r > 3 ? C.prize : C.red, { x: Math.cos(a) * .19, z: Math.sin(a) * .19, y: 1.06 + h, seg: 6, rows: 4 }); } k.lathe([[.4, 0], [.36, .2], [.2, .52], [.17, .55]], r > 3 ? C.plum : C.teal, { y: .03, z: -.075, seg: 14, sz: .9 }); if (r > 3) k.tor(.39, .035, C.cream, { y: .05, z: -.075, rx: Math.PI / 2, seg: 16, sy: .9 }); } }
  if (kind === 'crew') { k.tor(.165, .045, C.teal, { y: .585, rx: Math.PI / 2, seg: 9, tseg: 5 }); k.cyl(.045, .045, .5, C.woodD, { x: .31, y: .42, z: .1, rx: .5, seg: 6 }); }
  if (kind === 'archer') { k.cone(.27, .32, C.tealD, { y: 1.08, seg }); k.tor(.24, .025, C.woodD, { x: .3, y: .45, z: .12, arc: Math.PI, rz: -Math.PI / 2, ry: Math.PI / 2, tseg: 4, seg: 8 }); }
  if (kind === 'big') { k.lathe([[.28, 0], [.275, .1], [.16, .22], [0, .24]], C.brass, { y: .86, seg }); k.box(.38, .42, .08, C.teal, { y: .36, z: .29, r: .03 }); k.cyl(.045, .045, .9, C.woodD, { x: .34, y: .5, seg: 6 }); k.box(.3, .2, .2, C.stoneD, { x: .34, y: .95, r: .04 }); }
  return k.geo();
}
export function husk(kind = 'grunt', lo = true) {
  const k = new Kit(), seg = lo ? 8 : 14, rows = lo ? 6 : 10, H = 0xcbb5ae;
  k.lathe(bodyProfile, 0xcfcfcf, { seg, tint: 1, shade: .35 }); k.ball(.235, C.white, { y: .76, seg, rows, tint: 1 }); const hole = (r = .062) => { k.ball(r, C.ink, { x: .092, y: .775, z: .185, seg: 6, rows: 4 }); k.ball(r * .82, C.ink, { x: -.092, y: .775, z: .185, seg: 6, rows: 4 }); };
  hole(); k.box(.022, .26, .02, C.ink, { x: .05, y: .93, z: .14, rz: .4, rx: -.8, flat: 1 }); k.box(.02, .2, .02, C.ink, { x: -.08, y: .32, z: .262, rz: -.3, rx: -.18, flat: 1 });
  if (kind === 'grunt') k.box(.09, .02, .03, C.ink, { y: .665, z: .215, flat: 1 });
  if (kind === 'runner') { k.cone(.2, .34, C.white, { y: 1.02, rx: -.5, z: -.08, seg, tint: 1 }); }
  if (kind === 'shield') { k.box(.56, .62, .09, C.woodD, { y: .4, z: .36, r: .03 }); k.box(.2, .2, .1, C.white, { y: .4, z: .38, r: .03, tint: 1 }); }
  if (kind === 'thief') { k.box(.44, .1, .44, C.dark, { y: .81, r: .02 }); k.ball(.2, C.wood, { y: .5, z: -.3, seg, rows }); }
  if (kind === 'bomber') { k.ball(.27, C.ink, { y: 1.12, seg, rows }); k.cyl(.02, .02, .16, C.cream, { y: 1.42, seg: 5 }); k.ball(.05, C.red, { y: 1.5, seg: 5, rows: 4 }); }
  if (kind === 'brute') { k.ball(.36, C.white, { y: .42, seg, rows, tint: 1, shade: .3 }); k.cyl(.09, .13, .5, C.white, { tint: 1, x: .4, y: .42, rz: .5, seg: 7 }); k.cyl(.09, .13, .5, C.white, { tint: 1, x: -.4, y: .42, rz: -.5, seg: 7 }); k.cone(.07, .22, C.cream, { x: .14, y: 1, rz: -.4, seg: 6 }); k.cone(.07, .22, C.cream, { x: -.14, y: 1, rz: .4, seg: 6 }); }
  if (kind === 'tall') { k.cyl(.12, .16, .6, C.white, { y: .5, seg, tint: 1 }); k.cyl(.21, .25, .3, C.ink, { y: 1.05, seg }); k.cyl(.33, .33, .04, C.ink, { y: .92, seg }); }
  return k.geo();
}
