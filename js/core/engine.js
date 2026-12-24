import * as T from 'three';
import { clamp } from './rng.js';
const canvas = document.getElementById('gl');
export const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace; // the finishing pass converts
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.info.autoReset = true;
export const view = { w: 1, h: 1, aspect: 1, t: 0, dt: 0, q: 1, auto: true, fps: 60, safe: { t: 0, b: 0 } };
const TIERS = [{ dpr: 1.25, msaa: 0, shadow: 512, blur: true }, { dpr: 1.75, msaa: 2, shadow: 1024, blur: true }, { dpr: 2.25, msaa: 4, shadow: 2048, blur: true }];
export const tier = () => TIERS[view.q];
let rt, ba, bb;
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mk = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
const blurM = mk('varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(min(c,vec3(4.)),1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
export const look = { focus: .47, band: .3, soft: .3, blur: 1, bloom: .55, vig: .28, sat: 1.08, tint: new T.Color(1, 1, 1), flash: 0, dark: 0, hurt: 0 };
const outM = mk(`varying vec2 v;uniform sampler2D t,b;uniform float focus,band,soft,blur,bloom,vig,sat,flash,dark,hurt,seed;uniform vec3 tint;
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
void main(){vec3 s=texture2D(t,v).rgb,g=texture2D(b,v).rgb;
 float k=smoothstep(band,band+soft,abs(v.y-focus))*blur;vec3 c=mix(s,g,k);
 vec3 h=max(g-.72,0.);c+=h*bloom;
 c*=tint;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);
 c=c/(1.+max(c-.8,0.)*.55);
 vec2 q=v-.5;c*=1.-vig*dot(q,q)*2.;c=mix(c,vec3(.62,.03,.12),hurt*smoothstep(.12,.5,dot(q,q)*1.6+.08));c=mix(c,vec3(1.,.96,.86),flash);c*=1.-dark;
 c=srgb(c);float n=fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.9898,78.233)))*43758.5453);
 gl_FragColor=vec4(c+(n-.5)/160.,1.);}`,
  { t: { value: null }, b: { value: null }, seed: { value: 0 }, ...Object.fromEntries(Object.keys(look).map(k => [k, { value: look[k] }])) });

function targets() {
  const w = Math.max(2, Math.round(view.w * view.dpr)), h = Math.max(2, Math.round(view.h * view.dpr));
  rt?.dispose(); ba?.dispose(); bb?.dispose();
  rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: tier().msaa, depthBuffer: true });
  const o = { type: T.HalfFloatType, depthBuffer: false }; const s = 4;
  ba = new T.WebGLRenderTarget(Math.ceil(w / s), Math.ceil(h / s), o); bb = new T.WebGLRenderTarget(Math.ceil(w / s), Math.ceil(h / s), o);
}
let current = null; const sizeSubs = new Set(); export const onSize = f => (sizeSubs.add(f), f());
const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.append(probe);
export function resize() { window.__fit?.();
  const r = document.getElementById('app').getBoundingClientRect(); const w = Math.round(r.width), h = Math.round(r.height); if (!w || !h) return;
  const cs = getComputedStyle(probe); view.safe.t = parseFloat(cs.paddingTop) || 0; view.safe.b = window.__short ? 0 : Math.min(40, parseFloat(cs.paddingBottom) || 0);
  const dpr = Math.min(devicePixelRatio || 1, tier().dpr);
  if (w === view.w && h === view.h && dpr === view.dpr && rt) return;
  view.w = w; view.h = h; view.aspect = w / h; view.dpr = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); targets();
  if (current?.camera) { current.camera.aspect = view.aspect; current.camera.updateProjectionMatrix(); current.resize?.(); }
  sizeSubs.forEach(f => f());
}
// iOS grows a home-screen app to full height up to a second after launch, so keep checking for a while.
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
window.visualViewport?.addEventListener('resize', resize); for (const t of [60, 250, 600, 1100, 2000, 3500, 6000]) setTimeout(resize, t); document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const t of [50, 500, 1500]) setTimeout(resize, t); });
export function setQuality(q) { if (q === 'auto') { view.auto = true; return; } view.auto = false; applyTier(q); }
function applyTier(q) { q = clamp(q, 0, 2); if (q === view.q && rt) return; view.q = q; view.dpr = 0; resize(); current?.scene?.traverse(o => { if (o.isLight && o.castShadow && o.shadow?.map && !o.userData.fixedShadow) { o.shadow.mapSize.set(tier().shadow, tier().shadow); o.shadow.map.dispose(); o.shadow.map = null; } }); }
export function setScene(s) { const old = current; current = s; if (s) { s.camera.aspect = view.aspect; s.camera.updateProjectionMatrix(); Object.assign(look, { focus: .47, band: .3, soft: .3, blur: 1, bloom: .55, vig: .28, sat: 1.08, flash: 0, dark: 0, hurt: 0 }, s.look || {}); look.tint = s.tint || new T.Color(1, 1, 1); s.enter?.(); } return old; }
export const scene = () => current;
export function disposeScene(s) { s?.scene?.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) if (!m.userData.keep) m.dispose(); if (o.isLight) o.shadow?.map?.dispose(); }); s?.dispose?.(); }
function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qs, qc); }
// The bar behind the iPhone clock (#cap in app.css) takes the colour of the picture just under it: twice a second, without waiting for the GPU.
const root = document.documentElement; let peek = null, peekAt = 0, peekOf = null, capC = [0, 0, 0]; const peekPx = new Uint8Array(32);
function tintCap() {
  const now = performance.now(); if (peekOf !== current) peekAt = Math.min(peekAt, 0); if (now < peekAt || !root.classList.contains('app')) return; peekAt = now + 5000; const of = peekOf = current;
  peek ??= new T.WebGLRenderTarget(8, 64, { depthBuffer: false }); pass(outM, peek); renderer.setRenderTarget(null);
  const row = clamp(Math.floor(64 * (1 - (Math.max(view.safe.t, 14) + 6) / view.h)), 0, 63);
  renderer.readRenderTargetPixelsAsync(peek, 0, row, 8, 1, peekPx).then(() => { if (of !== current) return; // the scene changed meanwhile: that colour is old
    const px = [...Array(8)].map((_, i) => [...peekPx.subarray(i * 4, i * 4 + 3)]), gap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const far = a => px.reduce((s, b) => s + gap(a, b), 0), c = px.reduce((a, b) => far(b) < far(a) ? b : a); // the most typical colour, never a mix of sea and island
    if (gap(c, capC) > 6) { capC = c; root.style.setProperty('--cap', `rgb(${c})`); }
    peekAt = performance.now() + 500;
  }, () => { });
}
export function draw() {
  if (!current || !rt) return;
  renderer.setRenderTarget(rt); renderer.render(current.scene, current.camera);
  const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  const d = blurM.uniforms; d.t.value = rt.texture; d.d.value.set(1.3 / ba.width, 0); pass(blurM, ba);
  d.t.value = ba.texture; d.d.value.set(0, 1.3 / ba.height); pass(blurM, bb);
  d.t.value = bb.texture; d.d.value.set(2 / ba.width, 0); pass(blurM, ba); d.t.value = ba.texture; d.d.value.set(0, 2 / ba.height); pass(blurM, bb);
  const u = outM.uniforms; for (const k in look) if (u[k]) u[k].value = look[k]; u.t.value = rt.texture; u.b.value = bb.texture; u.seed.value = view.t % 7; pass(outM, null); tintCap();
  renderer.shadowMap.autoUpdate = au;
}
let last = 0, slow = 0, fast = 0, acc = 0, cnt = 0, warm = 0; export const loop = { paused: false, speed: 1, hooks: new Set(), manual: false };
export function step(dt) { view.dt = dt; view.t += dt; for (const h of loop.hooks) h(dt); if (current && !loop.paused) current.update(dt * loop.speed); loop.after?.(); }
function frame(now) {
  requestAnimationFrame(frame); if (loop.manual) return;
  const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, .05); if (raw <= 0) return;
  step(dt); draw();
  if (raw < .25) { acc += raw; cnt++; warm += raw; if (acc > 1) { view.fps = cnt / acc; acc = cnt = 0; if (view.auto && warm > 4) { slow = view.fps < 50 ? slow + 1 : 0; fast = view.fps > 58 ? fast + 1 : 0; if (slow >= 4 && view.q === 0 && view.fps > 26 && view.fps < 34 && !view.capped) { view.capped = true; view.auto = false; applyTier(1); /* iPhone Low Power Mode holds every page at 30: not our fault, so keep the picture */ } else if (slow >= 3 && view.q > 0) { applyTier(view.q - 1); slow = fast = 0; warm = 0; view.cap = view.q; } else if (fast >= 12 && view.q < (view.cap ?? 2)) { applyTier(view.q + 1); fast = 0; warm = 0; } } } }
}
export function start() { resize(); requestAnimationFrame(t => { last = t; frame(t); }); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); }); canvas.addEventListener('webglcontextrestored', () => location.reload());
