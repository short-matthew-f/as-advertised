// Everything that shows a gather: the lesson at the button for somebody who does not Charge yet, the ring that fills on
// the button and round your feet, and you yourself when a crowd or a captain stands in front of you.
import { T, S } from './base.js';
import { el, root } from '../ui/ui.js';
import { REACH } from '../sim/rival.js';

const GOLD = 0xffc23d;
const FACE = { kevin: 'Face Kevin', flag: 'Face their flag', foe: 'Face them' };

// the hero's shape with his colour already in it: the plain material knows nothing about dyed clothes
function dyed(from) {
  const g = new T.BufferGeometry(), c = from.attributes.color.clone(), dye = from.attributes.aTint, gold = new T.Color(GOLD).multiplyScalar(1.4);
  for (let i = 0; i < c.count; i++) if (dye.getX(i)) c.setXYZ(i, c.getX(i) * gold.r, c.getY(i) * gold.g, c.getZ(i) * gold.b);
  g.setAttribute('position', from.attributes.position); g.setAttribute('color', c); g.setIndex(from.index); return g;
}

export class Coach {
  constructor(scene, button, hero) {
    this.b = button; button.classList.add('rv');
    this.e = el('div', 'rvcoach live' + (S.set.left ? ' left' : '')); this.e.hidden = true; root.append(this.e); this.key = '';
    const N = this.N = 72, g = new T.RingGeometry(REACH - .3, REACH, N, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2);
    this.ring = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: .9, depthWrite: false, side: T.DoubleSide }));
    this.ring.renderOrder = 2; this.ring.visible = false; this.ring.frustumCulled = false; scene.add(this.ring);
    // drawn before you and only where something is nearer than you are: you show through it, in your own colours
    hero.m.renderOrder = 6;
    this.ghost = new T.Mesh(dyed(hero.m.geometry), new T.MeshBasicMaterial({ color: 0xd8d4cc, vertexColors: true, depthFunc: T.GreaterDepth, depthWrite: false }));
    this.ghost.renderOrder = 5; this.ghost.frustumCulled = false; this.ghost.matrixAutoUpdate = false; this.ghost.visible = false; scene.add(this.ghost);
    this.hero = hero;
  }
  // step and why come from the rules (lesson() in sim/rival.js)
  tell(step, why) {
    const key = step && step + why; if (key === this.key) return; this.key = key; this.e.hidden = !key; if (!key) return;
    const at = { hold: 0, keep: 0, face: 1, go: 2 }[step], L = why === 'call' ? ['Hold until it is full', 'More people come'] : ['Hold until it is full', FACE[why], 'Let go'];
    this.e.innerHTML = L.map((t, i) => `<span class="${i === at ? 'on' : i < at ? 'done' : ''}"><i>${i < at ? '✓' : i + 1}</i>${t}</span>`).join('');
  }
  draw(k, x, z, t) {
    if (this.m !== k) { this.m = k; this.b.style.setProperty('--m', k.toFixed(3)); }
    const r = this.ring; r.visible = k > 0;
    if (r.visible) {
      const full = k >= 1; r.position.set(x, .15, z); r.geometry.setDrawRange(0, Math.round(this.N * k) * 6);
      r.material.color.set(full ? 0xfff1a8 : 0xffc23d); r.material.opacity = full ? .75 + .25 * Math.sin(t * 14) : .85; r.scale.setScalar(full ? 1.04 : 1);
    }
    const G = this.ghost, H = this.hero; G.visible = H.n > 0; if (G.visible) { G.matrix.fromArray(H.a, 0); G.matrixWorld.copy(G.matrix); }
  }
}
