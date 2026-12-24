// The Quest: ground. One island grown around the roads, higher with every area, in one mesh; roads on top; things in the gaps.
import * as T from 'three';
import { C } from '../core/kit.js';
import { bake } from './fort_props.js';
import { scenery, Rng } from './props.js';
import { hash } from '../core/rng.js';
import { DECO, build, boatGeo, buoyGeo } from './quest_models.js';

export const CU = 2.45, RV = 3.3; // one column to the side, one row up the map
export const px = c => c * CU, pz = r => -r * RV;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
// What stands in the gaps between the roads, for each part of each map.
const DRESS = {
  first: [['crates', 'fence', 'crates'], ['hutA', 'hutB', 'field', 'hutC', 'well', 'hay', 'hutA', 'field'], ['lamp', 'flag', 'lamp']],
  toll: [['crates', 'coins', 'fence'], ['mill', 'hutB', 'coins', 'field', 'mill', 'hutA', 'barrels'], ['lamp', 'coins', 'flag']],
  snow: [['logs', 'fence', 'crates'], ['snowman', 'hutC', 'logs', 'hutB', 'snowman', 'well', 'logs'], ['lamp', 'snowman', 'lamp']],
  wanted: [['barrels', 'board', 'crates'], ['board', 'hutC', 'barrels', 'well', 'board', 'hutB'], ['board', 'lamp', 'flag']],
  pair: [['crates', 'funnel', 'fence'], ['funnel', 'sign', 'hutC', 'funnel', 'sign', 'barrels'], ['sign', 'lamp', 'flag']],
};
const ROAD = [0xe3bd80, 0xb97a48, 0xc9d3da, 0x9a84b0, 0xb9765c], EDGE = [0xb98a55, 0x8f5a35, 0x98a9b8, 0x5f4d75, 0x743f36];

export class Land {
  // fixed: buildings with a place of their own [{ geo, x, z, s }]. They go into the same draw call as everything else that never moves.
  constructor(M, R, region, fixed = () => []) {
    this.M = M;
    this.pts = M.spots.map(q => ({ x: px(q.c), z: pz(q.r) }));
    this.steps = M.areas.slice(1).map(a => a.r0 - .5); // where the road climbs to the next area
    this.segs = M.roads.map(([a, b]) => [this.pts[a], this.pts[b]]);
    this.islets = (M.ferry || []).map(([, b]) => this.pts[b]); // only a boat goes there
    this.top = Math.max(...M.spots.map(q => q.r));
    this.group = new T.Group();
    this.ground(R, region);
    this.roads(region);
    this.fixed = fixed(this);
    this.dress(R, region);
  }
  // Height of the ground: a step up between areas, and a last one in front of his gate.
  y(z) {
    const r = -z / RV;
    let y = 0;
    for (const a of this.steps) y += .95 * smooth(a - .27, a + .27, r); // steep and short: the spots on both sides lie flat
    return y + .5 * smooth(this.top - .71, this.top - .39, r);
  }
  // How far it is to the nearest road or spot.
  off(x, z) {
    let d = 1e9;
    for (const [a, b] of this.segs) {
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
    }
    const g = this.pts[this.M.gate]; // his yard behind the gate needs room
    return Math.min(d, Math.max(0, Math.hypot((x - g.x) * .8, z - g.z + 2.4) - 2.2));
  }
  shore(x, z) { // more than 0: land
    let t = 2.75 + (noise(x * .34 + 7, z * .34) - .5) * 1.9 - this.off(x, z);
    for (const p of this.islets) { const d = Math.hypot(x - p.x, z - p.z); t = d < 3.6 ? Math.max(Math.min(t, d - 2.6), 1.9 - d) : t; }
    return t;
  }
  ground(R, region) {
    const S = .5, xs = this.pts.map(p => p.x), x0 = Math.min(...xs) - 5, x1 = Math.max(...xs) + 5, z0 = pz(this.top) - 8, z1 = 5;
    const nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S), P = [], K = [], keep = [], ix = [];
    const c = new T.Color(), a = new T.Color(R.land), b = new T.Color(R.landD).lerp(a, region > 3 ? .55 : 0), sand = new T.Color(region > 1 ? R.landD : C.sand), side = new T.Color(R.side), wet = new T.Color(R.side).multiplyScalar(.7);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * S, z = z0 + j * S, t = this.shore(x, z), y = this.y(z), d = this.off(x, z);
      const hill = smooth(1.3, 2.4, d) * (noise(x * .7, z * .7) * .55 - .08) * smooth(.5, 1.3, t) - .2 * (1 - smooth(.6, 1.05, d)) * smooth(.3, 1, t); // and it dips a little under the roads, which lie on top
      const k = smooth(-.35, .75, t);
      P.push(x, -1.75 + (y + hill + 1.75) * k, z);
      c.copy(a).lerp(b, smooth(.42, .62, noise(x * .5 + 3, z * .5 + 9)) * .75 + (h2(i, j) - .5) * .12);
      c.lerp(sand, 1 - smooth(.55, 1.05, t + (y > .6 ? .45 : 0)));
      if (t < .35) c.copy(y > .5 ? side : sand).lerp(wet, 1 - smooth(-.3, .3, t));
      K.push(c.r, c.g, c.b);
      keep.push(t > -.5);
    }
    const w = nx + 1;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const p = j * w + i, q = [p, p + 1, p + w, p + w + 1];
      if (!q.some(n => keep[n])) continue;
      ix.push(q[0], q[2], q[1], q[1], q[2], q[3]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    g.setAttribute('aTint', new T.Float32BufferAttribute(new Float32Array(P.length / 3), 1));
    g.setIndex(ix);
    g.computeVertexNormals();
    this.geo = g;
  }
  ribbon(a, b, w, color, up) {
    const flat = [.25, .5, .75, 1].every(u => Math.abs(this.y(a.z + (b.z - a.z) * u) - this.y(a.z)) < .004), n = flat ? 2 : 12, P = [], N = [], K = [], ix = [], c = new T.Color(color), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), sx = dz / l * w / 2, sz = -dx / l * w / 2;
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = a.x + dx * u, z = a.z + dz * u;
      for (const s of [1, -1]) { const zz = z + sz * s; P.push(x + sx * s, this.y(zz) + up, zz); N.push(0, 1, 0); K.push(c.r, c.g, c.b); }
      if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    g.setIndex(ix);
    return { geo: g };
  }
  roads(region) {
    this.parts = [];
    for (const [a, b] of this.segs) this.parts.push(this.ribbon(a, b, 1.5, EDGE[region], .035), this.ribbon(a, b, 1.16, ROAD[region], .06));
  }
  // Houses in the village, crates on the beach, lamps in his square; trees and stones along the edge. Never between you and a number.
  dress(R, region) {
    const M = this.M, r = new Rng(hash(M.seed + 'q')), tall = [], low = [], s0 = [0, 1, 2].map(i => scenery(region, i));
    const HUT = { hutA: C.red, hutB: C.teal, hutC: 0xb277d6 }, made = {}, G = name => made[name] ||= build(k => HUT[name] ? DECO.hut(k, HUT[name]) : DECO[name](k));
    const put = (g, x, z, o = {}) => (o.low ? low : tall).push({ geo: g, x, y: this.y(z) - .02, z, ...o });
    const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
    let room = (M.snow ? 9000 : 11000) - this.fixed.reduce((a, o) => a + tris(o.geo), 0); // triangles left for whatever stands about: it casts shadows, so each is drawn twice (and snow heaps come on top)
    const LIST = DRESS[M.layout] || DRESS.first, near = (x, z) => this.fixed.some(o => Math.hypot(o.x - x, (o.z - z) * .8) < 1.9);
    const bag = LIST.map(l => r.shuffle([...l]));
    for (let row = 1; row <= this.top; row++) for (let c = -4; c <= 4; c++) {
      if ((c + row) % 2 === 0) continue; // spots stand on the even ones, so these are the gaps between roads
      const x = px(c), z = pz(row), d = this.off(x, z);
      if (d < 1.5 || this.shore(x, z) < 1.1 || near(x, z)) continue;
      const area = M.areas.filter(a => row >= a.r0 - .4).length - 1, name = bag[area].pop();
      if (!name) { bag[area] = r.shuffle([...LIST[area]]); continue; }
      if ((room -= tris(G(name))) < 0) continue;
      put(G(name), x, z, { ry: r.pick([.785, -.785]) * (name === 'field' || name === 'fence' ? 1 : name === 'mill' || name === 'board' || name === 'sign' ? .3 : .6), s: name.startsWith('hut') ? 1.02 : 1 });
    }
    const booths = M.him.map(q => this.pts[q.from]), clear1 = (x, z) => booths.every(h => Math.hypot(x - h.x, (z - h.z) * .7) > 2.5) && !near(x, z); // his booth must be seen
    for (const o of this.fixed) tall.push({ y: this.y(this.pts[o.i]?.z ?? o.z), ...o });
    const taken = [...tall];
    for (let i = 0; i < 900 && tall.length < 62 && room > 0; i++) {
      const p = r.pick(this.pts), a = r.r(0, 6.283), q = r.r(1.7, 4.4), x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, d = this.off(x, z), k = r.chance(.62) ? 0 : 1;
      if (d < (k ? 1.35 : 1.75) || this.shore(x, z) < .75 || !clear1(x, z) || taken.some(o => Math.hypot(o.x - x, o.z - z) < 1.5)) continue;
      // A tree below a road stands in front of whoever is on it.
      if (!k && [.6, 1.2, 1.8, 2.5, 3.2].some(b => this.off(x, z - b) < .95 - b * .1)) continue;
      const o = { geo: s0[k], x, y: this.y(z) - .03, z, ry: r.r(0, 6.28), s: (k ? .9 : 1.25) * r.r(.8, 1.2) };
      tall.push(o);
      taken.push(o);
      room -= tris(o.geo);
    }
    for (let i = 0, n = 0; i < 500 && n < Math.min(46, 3600 / tris(s0[2])); i++) {
      const p = r.pick(this.pts), a = r.r(0, 6.283), q = r.r(1.2, 4), x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      if (this.off(x, z) < 1.05 || this.shore(x, z) < 1.1) continue;
      put(s0[2], x, z, { low: 1, ry: r.r(0, 6.28), s: r.r(.8, 1.3) });
      n++;
    }
    const s = this.pts[M.start];
    tall.push({ geo: boatGeo(), x: s.x + 1.9, y: -1.02, z: s.z + 3.5, ry: .7, rz: .05, s: 1.05 });
    for (const [a, b] of M.ferry || []) { // the way over the water
      const p = this.pts[a], q = this.pts[b];
      for (let i = 0; i < 4; i++) { const u = .42 + i * .11; low.push({ geo: buoyGeo(), x: p.x + (q.x - p.x) * u, y: -1.2, z: p.z + (q.z - p.z) * u, low: 1 }); }
    }
    this.tall = tall;
    this.low = low;
  }
  // Four draw calls for everything that never moves.
  meshes(mat) {
    const add = (g, cast) => { const m = new T.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; this.group.add(m); };
    add(this.geo, false);
    add(bake(this.parts), false);
    add(bake(this.tall), true);
    if (this.low.length) add(bake(this.low), false);
    return this.group;
  }
}
