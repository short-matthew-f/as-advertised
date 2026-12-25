import * as T from 'three';
import { Crowd } from './crowd.js'; import { Kit, C } from './kit.js'; import { clamp } from './rng.js';
// ---------- confetti-like wooden bits, coins, rings ----------
export class Bits {
  constructor(scene, max = 320) { this.c = new Crowd(scene, new Kit().box(.2, .2, .2, C.white, { tint: 1, flat: 1 }).geo(), max, { cast: false }); this.p = []; this.max = max; }
  burst(x, y, z, color, n = 8, o = {}) { const { v = 4, up = 4, s = 1, life = .7 } = o; for (let i = 0; i < n && this.p.length < this.max; i++) { const a = Math.random() * 6.283, k = v * (.35 + Math.random() * .65); this.p.push({ x, y, z, vx: Math.cos(a) * k + (o.vx || 0), vy: up * (.5 + Math.random() * .7), vz: Math.sin(a) * k + (o.vz || 0), r: a, w: (Math.random() - .5) * 16, s: s * (.5 + Math.random() * .8), t: 0, life: life * (.7 + Math.random() * .6), color, g: o.g ?? 14, fl: o.glow || 0, floor: o.floor ?? .06 }); } }
  update(dt) { const c = this.c; c.begin(); let j = 0; for (const p of this.p) { p.t += dt; if (p.t >= p.life) continue; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor && p.vy < 0) { p.y = p.floor; p.vy *= -.4; p.vx *= .6; p.vz *= .6; } p.r += p.w * dt; const k = 1 - p.t / p.life; c.put(p.x, p.y, p.z, p.r, p.s * Math.min(1, k * 3), p.color, p.fl * k, 1, p.r, p.r * .7); this.p[j++] = p; } this.p.length = j; c.end(); }
}
export class Rings { // expanding ground rings
  constructor(scene, max = 24) { const g = new T.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2); this.m = []; for (let i = 0; i < max; i++) { const m = new T.Mesh(g, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 })); m.userData.a = .9; m.visible = false; m.renderOrder = 3; scene.add(m); this.m.push({ m, t: 1, d: 1, r: 1 }); } this.i = 0; }
  add(x, z, r, color, d = .5, y = .05, a = .9) { const o = this.m[this.i++ % this.m.length]; o.t = 0; o.d = d; o.r = r; o.m.material.color.set(color); o.m.position.set(x, y, z); o.m.visible = true; o.a = a; }
  update(dt) { for (const o of this.m) if (o.m.visible) { o.t += dt / o.d; if (o.t >= 1) { o.m.visible = false; continue; } const k = 1 - (1 - o.t) ** 3; o.m.scale.setScalar(.2 + o.r * k); o.m.material.opacity = (1 - o.t) * o.a; } }
}
// ---------- floating numbers: one draw call, painted digits ----------
const GL = '0123456789+-×÷.,%?!/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ♥★\'&:=>'; const COLS = 10, CELL = 96; let atlas;
function makeAtlas() {
  const rows = Math.ceil(GL.length / COLS), cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = rows * CELL; const x = cv.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = `900 70px ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Nunito,system-ui,sans-serif`;
  const w = {}; [...GL].forEach((ch, i) => { const cx = (i % COLS + .5) * CELL, cy = (Math.floor(i / COLS) + .53) * CELL; x.lineWidth = 16; x.strokeStyle = '#ff0000'; x.strokeText(ch, cx, cy); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#ffff00'; x.fillText(ch, cx, cy); w[ch] = { i, w: ch === ' ' ? .3 : Math.min(.95, x.measureText(ch).width / 70) }; });
  const t = new T.CanvasTexture(cv); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.colorSpace = T.NoColorSpace; return { t, w, rows };
}
export class Labels {
  constructor(scene, max = 700) {
    atlas ||= makeAtlas(); this.max = max; const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.pos = A('iPos', 3); this.off = A('iOff', 4); this.colr = A('iCol', 4); this.g = g;
    this.mat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: atlas.t }, rows: { value: atlas.rows } },
      vertexShader: `attribute vec3 iPos;attribute vec4 iOff;attribute vec4 iCol;varying vec2 v;varying vec4 c;uniform float rows;void main(){vec4 p=modelViewMatrix*vec4(iPos,1.);p.xy+=(vec2(iOff.x,0.)+position.xy)*iOff.y;p.z+=.4;gl_Position=projectionMatrix*p;float i=floor(iOff.z+.5);v=(vec2(mod(i,${COLS}.),floor(i/${COLS}.))+vec2(position.x+.5,.5-position.y))/vec2(${COLS}.,rows);c=iCol;}`,
      fragmentShader: `varying vec2 v;varying vec4 c;uniform sampler2D t;void main(){vec4 k=texture2D(t,v);if(k.a<.02)discard;vec3 fill=pow(c.rgb,vec3(2.2));gl_FragColor=vec4(mix(vec3(.025,.012,.025),fill,k.g),k.a*c.a);}` });
    this.m = new T.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 20; scene.add(this.m); this.n = 0; this.pops = [];
  }
  begin() { this.n = 0; }
  wide(str) { let w = 0; for (const c of String(str)) w += (atlas.w[c] || atlas.w['?']).w; return w; } // how wide it is, for each unit of size
  text(str, x, y, z, size, color, alpha = 1) {
    str = String(str); let w = 0; for (const ch of str) w += (atlas.w[ch] || atlas.w['?']).w; let cx = -w / 2; const r = (color >> 16 & 255) / 255, g = (color >> 8 & 255) / 255, b = (color & 255) / 255;
    for (const ch of str) { const a = atlas.w[ch] || atlas.w['?'], i = this.n; if (i >= this.max) return; if (ch !== ' ') { this.n++; this.pos.array.set([x, y, z], i * 3); this.off.array.set([(cx + a.w / 2) / 1, size * 1.37, a.i, 0], i * 4); this.off.array[i * 4] = (cx + a.w / 2) / 1.37; this.colr.array.set([r, g, b, alpha], i * 4); } cx += a.w; }
  }
  pop(str, x, y, z, color, size = .7, o = {}) { if (this.pops.length > 60) this.pops.shift(); this.pops.push({ str, x: x + (Math.random() - .5) * (o.jit ?? .4), y, z, color, size, t: 0, life: o.life || .8, up: o.up ?? 1.6 }); }
  end(dt) { let j = 0; for (const p of this.pops) { p.t += dt; if (p.t > p.life) continue; const k = p.t / p.life, s = k < .15 ? .5 + k / .15 * .75 : 1.25 - Math.min(.25, (k - .15) * 1.6); this.text(p.str, p.x, p.y + p.up * (1 - (1 - k) ** 2), p.z, p.size * s, p.color, clamp((1 - k) * 3, 0, 1)); this.pops[j++] = p; } this.pops.length = j;
    this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const [a, s] of [[this.pos, 3], [this.off, 4], [this.colr, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * s); a.needsUpdate = true; } }
}
export const COL = { good: 0xffe9a8, me: 0xfff4d8, bad: 0xff9dbb, prize: 0x9ff5ec, coin: 0xffcf4d, white: 0xffffff };
// ---------- camera shake + trauma ----------
export class Shake { constructor() { this.t = 0; this.time = 0; this.scale = 1; } add(a) { this.t = Math.min(1, this.t + a * this.scale); } apply(cam, dt) { this.time += dt; this.t = Math.max(0, this.t - dt * 1.7); const k = this.t * this.t; if (k > 0) { cam.position.x += Math.sin(this.time * 47) * k * .5; cam.position.y += Math.sin(this.time * 61 + 1) * k * .4; cam.rotation.z += Math.sin(this.time * 39 + 2) * k * .03; } } }
// ---------- resin sea and sky ----------
export function sea(o = {}) {
  const m = new T.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: new T.Color(o.a ?? 0x137c8b) }, b: { value: new T.Color(o.b ?? 0x35b3b0) }, f: { value: new T.Color(o.fog ?? 0x9fd6d2) }, far: { value: o.far ?? 70 }, sun: { value: new T.Color(o.sun ?? 0xffe9b8) }, wake: { value: new T.Vector4(0, 0, 0, 0) } },
    vertexShader: `varying vec3 w;uniform float t;void main(){vec4 p=modelMatrix*vec4(position,1.);p.y+=sin(p.x*.35+t*.9)*.09+sin(p.z*.42-t*.7)*.09;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w;uniform float t,far;uniform vec3 a,b,f,sun;uniform vec4 wake;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),q.x),q.y);}
    void main(){vec2 p=w.xz;float k=n(p*.35+vec2(t*.12,t*.05))+.5*n(p*.8-vec2(t*.1,t*.16));float c=smoothstep(.60,.67,k)-smoothstep(.68,.80,k);
    vec3 col=mix(a,b,.22+smoothstep(.1,1.4,k)*.5);col+=b*c*.15;float sp=smoothstep(.93,.97,n(p*2.3+t*.35));col+=sun*sp*.35;
    float d=length(w-cameraPosition);col=mix(col,f,smoothstep(far*.35,far,d));gl_FragColor=vec4(col,1.);}` });
  const g = new T.PlaneGeometry(o.size || 240, o.size || 240, 60, 60).rotateX(-Math.PI / 2); const mesh = new T.Mesh(g, m); mesh.position.y = o.y ?? -.35; return mesh;
}
export function sky(top, bot, o = {}) { const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color(top) }, b: { value: new T.Color(bot) }, g: { value: new T.Color(o.glow ?? 0xfff0c4) }, s: { value: new T.Vector3(...(o.sun || [-.5, .25, -1])).normalize() } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.9999;}', fragmentShader: 'varying vec3 d;uniform vec3 a,b,g,s;void main(){vec3 n=normalize(d);float k=smoothstep(-.05,.65,n.y);vec3 c=mix(b,a,k);float q=max(dot(n,s),0.);c+=g*(pow(q,60.)*.7+pow(q,6.)*.16);gl_FragColor=vec4(c,1.);}' }); const q = new T.Mesh(new T.SphereGeometry(50, 24, 16), m); q.frustumCulled = false; q.renderOrder = -10; return q; }
