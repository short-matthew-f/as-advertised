// Who is off the edge of the screen, how big he is, and which way: a face, a number and an arrow.
import * as T from 'three';
import { root, el } from '../ui/ui.js';
const I = {
  boss: '<path d="M4 9l2-6 4 4h4l4-4 2 6v6l-4 6H8l-4-6z" fill="#fff1d6"/><circle cx="9" cy="12" r="1.9" fill="#2b1626"/><circle cx="15" cy="12" r="1.9" fill="#2b1626"/>',
  him: '<circle cx="12" cy="11" r="9" fill="#fff1d6"/><circle cx="8" cy="11" r="3.4" fill="none" stroke="#2b1626" stroke-width="1.8"/><circle cx="16" cy="11" r="3.4" fill="none" stroke="#2b1626" stroke-width="1.8"/><path d="M11.400 11h1.200" stroke="#2b1626" stroke-width="1.8"/>',
  block: '<path d="M2 9h20v6H2z" fill="#fff1d6"/><path d="M5 9l-2 6M11 9l-3 6M17 9l-3 6M22 10l-2 5" stroke="#c23b77" stroke-width="2.6"/><path d="M4 15v6M20 15v6" stroke="#fff1d6" stroke-width="2.6"/>',
};
const v = new T.Vector3();
export class Pointers {
  constructor(cam) { this.cam = cam; this.m = new Map(); }
  begin() { for (const e of this.m.values()) e.want = 0; this.w = root.clientWidth; this.h = root.clientHeight; this.row = []; }
  // col: 'bad' bigger than you, 'good' smaller.
  put(id, icon, x, y, z, n, col) {
    v.set(x, y, z).project(this.cam);
    const sx = (v.x + 1) / 2 * this.w, sy = (1 - v.y) / 2 * this.h, up = 112, down = this.h - 150;
    if (sx > -14 && sx < this.w + 14 && sy > up - 14 && sy < down + 80) return;
    let e = this.m.get(id);
    if (!e) {
      const b = el('div', 'qmark live', `<i></i><svg viewBox="0 0 24 24">${I[icon]}</svg><b></b>`);
      root.append(b);
      e = { b, a: b.firstChild, t: b.lastChild };
      this.m.set(id, e);
    }
    let X = Math.max(50, Math.min(this.w - 50, sx)), Y = Math.max(up, Math.min(down, sy));
    for (const q of this.row) if (Math.abs(q[0] - X) < 100 && Math.abs(q[1] - Y) < 44) X = q[0] + (X >= q[0] ? 104 : -104); // side by side, never on top of each other
    X = Math.max(50, Math.min(this.w - 50, X));
    this.row.push([X, Y]);
    e.want = 1;
    e.b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    e.a.style.transform = `rotate(${Math.atan2(sy - Y, sx - X || .01).toFixed(2)}rad)`;
    if (e.n !== n) e.t.textContent = e.n = n;
    if (e.c !== col) { e.c = col; e.b.classList.toggle('good', col === 'good'); }
    if (e.off) { e.off = 0; e.b.style.display = ''; }
  }
  end() { for (const e of this.m.values()) if (!e.want && !e.off) { e.off = 1; e.b.style.display = 'none'; } }
  clear() { for (const e of this.m.values()) e.b.remove(); this.m.clear(); }
}
