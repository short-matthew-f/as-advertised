import * as T from 'three';
import { toy } from './kit.js';
// Many copies of one model in a single draw call. begin() / put() / end() every frame.
export class Crowd {
  constructor(scene, geo, max, o = {}) {
    this.max = max; const g = geo; this.tint = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.fl = new T.InstancedBufferAttribute(new Float32Array(max), 1);
    this.tint.setUsage(T.DynamicDrawUsage); this.fl.setUsage(T.DynamicDrawUsage); g.setAttribute('iTint', this.tint); g.setAttribute('iFlash', this.fl);
    this.m = new T.InstancedMesh(g, toy({ inst: 1, ...(o.mat || {}) }), max); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.frustumCulled = false; this.m.castShadow = o.cast ?? true; this.m.receiveShadow = o.recv ?? false; this.m.count = 0; scene.add(this.m); this.n = 0; this.a = this.m.instanceMatrix.array;
  }
  begin() { this.n = 0; }
  // yaw r, uniform scale s, vertical stretch sy, lean forward lx (radians), colour hex, flash 0..1
  put(x, y, z, r, s, color, flash = 0, sy = 1, lean = 0, roll = 0) {
    const i = this.n; if (i >= this.max) return; this.n++; const a = this.a, o = i * 16, c = Math.cos(r), n = Math.sin(r), h = s * sy, w = s / Math.sqrt(sy);
    const cl = Math.cos(lean), sl = Math.sin(lean), cr = Math.cos(roll), sr = Math.sin(roll);
    // R = Ry * Rx(lean) * Rz(roll)
    a[o] = (c * cr + n * sl * sr) * w; a[o + 1] = cl * sr * w; a[o + 2] = (-n * cr + c * sl * sr) * w; a[o + 3] = 0;
    a[o + 4] = (-c * sr + n * sl * cr) * h; a[o + 5] = cl * cr * h; a[o + 6] = (n * sr + c * sl * cr) * h; a[o + 7] = 0;
    a[o + 8] = n * cl * w; a[o + 9] = -sl * w; a[o + 10] = c * cl * w; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    const t = this.tint.array, j = i * 3; t[j] = lin((color >> 16) & 255); t[j + 1] = lin((color >> 8) & 255); t[j + 2] = lin(color & 255); this.fl.array[i] = flash;
  }
  // toy hop: dolls bounce like someone is moving them by hand
  hop(x, z, r, s, color, phase, moving, flash = 0, y = 0, lean = 0) { const p = phase * Math.PI, j = moving ? Math.abs(Math.sin(p)) : 0; this.put(x, y + j * .26 * s, z, r, s, color, flash, moving ? .92 + j * .16 : 1 + Math.sin(phase * 2.2) * .015, lean, moving ? Math.sin(p) * .1 : 0); }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; if (!this.n) return; up(this.m.instanceMatrix, this.n * 16); up(this.tint, this.n * 3); up(this.fl, this.n); }
}
function up(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }
const L = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; L[i] = c < .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; } const lin = i => L[i];
