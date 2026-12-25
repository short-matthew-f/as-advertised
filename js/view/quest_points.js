// Who is off the edge of the screen, how big he is, and which way: a face, a number and an arrow.
import * as T from 'three';
import { root, el } from '../ui/ui.js';
const I = {
  boss: '<path d="M4 9l2-6 4 4h4l4-4 2 6v6l-4 6H8l-4-6z" fill="#fff1d6"/><circle cx="9" cy="12" r="1.9" fill="#2b1626"/><circle cx="15" cy="12" r="1.9" fill="#2b1626"/>',
  him: '<circle cx="12" cy="11" r="9" fill="#fff1d6"/><circle cx="8" cy="11" r="3.4" fill="none" stroke="#2b1626" stroke-width="1.8"/><circle cx="16" cy="11" r="3.4" fill="none" stroke="#2b1626" stroke-width="1.8"/><path d="M11.400 11h1.200" stroke="#2b1626" stroke-width="1.8"/>',
  prize: '<path d="M12 2l3 6.500 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21.100l1.400-7L2 9.300l7-.8z" fill="#2b1626"/>',
  block: '<path d="M2 9h20v6H2z" fill="#fff1d6"/><path d="M5 9l-2 6M11 9l-3 6M17 9l-3 6M22 10l-2 5" stroke="#c23b77" stroke-width="2.6"/><path d="M4 15v6M20 15v6" stroke="#fff1d6" stroke-width="2.6"/>',
};
const v = new T.Vector3();
export class Pointers {
  // up, down: how high and how low a badge may sit, clear of the counters and the button (measured by the view)
  // go(x, z): a badge was tapped, show that place
  constructor(cam, go) { this.cam = cam; this.go = go; this.m = new Map(); this.up = 112; this.down = 600; }
  begin() { for (const e of this.m.values()) e.want = 0; this.w = root.clientWidth; this.h = root.clientHeight; this.row = []; }
  // col: 'bad' bigger than you, 'good' smaller.
  put(id, icon, x, y, z, n, col) {
    v.set(x, y, z).project(this.cam);
    const sx = (v.x + 1) / 2 * this.w, sy = (1 - v.y) / 2 * this.h, up = this.up, down = this.down;
    if (sx > -14 && sx < this.w + 14 && sy > up - 14 && sy < down + 80) return;
    let e = this.m.get(id);
    if (!e) {
      const b = el('div', 'qmark live', `<i></i><svg viewBox="0 0 24 24">${I[icon]}</svg><b></b>`);
      root.append(b);
      const q = e = { b, a: b.firstChild, t: b.lastChild };
      b.addEventListener('pointerdown', x => { x.preventDefault(); x.stopPropagation(); this.go?.(...q.at); });
      this.m.set(id, e);
    }
    let X = Math.max(50, Math.min(this.w - 50, sx)), Y = Math.max(up, Math.min(down, sy));
    // Side by side or one below the other, never on top of each other: the nearest free place.
    const free = (x, y) => x >= 50 && x <= this.w - 50 && y >= up && y <= down && !this.row.some(q => Math.abs(q[0] - x) < 98 && Math.abs(q[1] - y) < 42);
    const spot = [[0, 0], [98, 0], [-98, 0], [0, 42], [0, -42], [98, 42], [-98, 42], [196, 0], [-196, 0]].map(([a, b]) => [X + a, Y + b]).find(q => free(...q));
    if (!spot) return;
    [X, Y] = spot;
    this.row.push([X, Y]);
    e.want = 1;
    e.at = [x, z];
    e.b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    const a = Math.atan2(sy - Y, sx - X || .01), edge = Math.min(46 / Math.abs(Math.cos(a) || .01), 18 / Math.abs(Math.sin(a) || .01)); // the arrow sticks out of the badge, whichever way it points
    e.a.style.transform = `rotate(${a.toFixed(2)}rad) translateX(${(edge - 18).toFixed(1)}px)`;
    if (e.n !== n) { e.t.textContent = e.n = n; e.b.classList.toggle('long', n.length > 5); }
    if (e.c !== col) { e.c = col; e.b.classList.toggle('good', col === 'good'); e.b.classList.toggle('mine', col === 'mine'); }
    if (e.off) { e.off = 0; e.b.style.display = ''; }
  }
  end() { for (const e of this.m.values()) if (!e.want && !e.off) { e.off = 1; e.b.style.display = 'none'; } }
  clear() { for (const e of this.m.values()) e.b.remove(); this.m.clear(); }
}
