// What stands over the world without being part of it: the signs that say how many of theirs are coming and where, and the
// line under the bar and counters that nothing in the world may cross.
import { T } from './base.js';
import { el, root } from '../ui/ui.js';

// one of theirs, small, in their own purple
const DOLL = '<svg viewBox="0 0 20 26" width="17" height="22" aria-hidden="true"><path d="M10 1c4 0 6 3 6 6.500 0 2-.8 3.200-1.800 4.500C17 14 19 17 19 20.500 19 24 15 25 10 25S1 24 1 20.500C1 17 3 14 5.800 12 4.800 10.700 4 9.500 4 7.500 4 4 6 1 10 1z" fill="#e07ab4"/><circle cx="7.800" cy="7.500" r="1.500" fill="#2b1626"/><circle cx="12.200" cy="7.500" r="1.500" fill="#2b1626"/></svg>';

export class Signs {
  constructor(bar) { this.bar = bar; this.gl = document.getElementById('gl'); this.pool = []; this.p = new T.Vector3(); this.top = 0; this.next = 0; }
  // how far down the picture the bar and its counters reach, in pixels. Asked of the page now and then. The picture starts
  // below a header, so everything is measured from its own top, never from the top of the screen
  floor(t) {
    if (t >= this.next) { this.next = t + .5; const r = this.gl.getBoundingClientRect(); this.y0 = r.top; this.w = r.width; this.h = r.height; this.top = this.bar.getBoundingClientRect().bottom - r.top + 4; }
    return this.top;
  }
  // list: [x, z, n]. A sign whose place is off the picture stands at the edge of it, on that side
  draw(list, camera, t, quiet) {
    const low = this.floor(t), W = this.w, H = this.h, note = list.length && root.querySelector('.toast'), top = Math.max(low, note ? note.getBoundingClientRect().bottom - this.y0 : 0) + 24;
    while (this.pool.length < list.length) { const e = el('div', 'rvcome live', DOLL + '<b></b>'); root.append(e); this.pool.push({ e, b: e.lastElementChild, n: 0 }); }
    this.pool.forEach((s, i) => {
      const w = list[i], on = !!w && !quiet; if (s.on !== on) { s.on = on; s.e.hidden = !on; } if (!on) return;
      if (s.n !== w[2]) { s.n = w[2]; s.b.textContent = w[2]; }
      this.p.set(w[0], 3.2, w[1] - 1.7).project(camera);
      const x = Math.max(40, Math.min(W - 40, (this.p.x + 1) / 2 * W)), y = Math.max(top, Math.min(H - 190, (1 - this.p.y) / 2 * H));
      s.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(1 + Math.sin(t * 9) * .05).toFixed(3)})`;
    });
  }
}
