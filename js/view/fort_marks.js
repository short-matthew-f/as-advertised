// Badges on the edge of the screen for things worth knowing about that the camera cannot see.
import * as T from 'three';
import { root, el } from '../ui/ui.js';
const I = {
  heart: '<path d="M12 21S3 14.500 3 8.500A4.800 4.800 0 0 1 12 6.300 4.800 4.800 0 0 1 21 8.500C21 14.500 12 21 12 21z" fill="#fff1d6"/>',
  gate: '<path d="M4 21V8l2.500-3L9 8v13zM9.500 21V8L12 5l2.500 3v13zM15 21V8l2.500-3L20 8v13z" fill="#fff1d6"/>',
  boss: '<path d="M4 9l2-6 4 4h4l4-4 2 6v6l-4 6H8l-4-6z" fill="#fff1d6"/><circle cx="9" cy="12" r="1.900" fill="#2b1626"/><circle cx="15" cy="12" r="1.900" fill="#2b1626"/>',
  chest: '<path d="M3 10a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v9H3z" fill="#c98f55"/><path d="M3 11h18v2.500H3zM10.500 10h3v5h-3z" fill="#ffc23d"/>',
  cart: '<path d="M3 9l2-5h14l2 5z" fill="#b277d6"/><path d="M4 9h16v6H4z" fill="#e0b27a"/><circle cx="8" cy="18" r="3" fill="#8f5c33"/><circle cx="16" cy="18" r="3" fill="#8f5c33"/>',
  ice: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  popup: '<rect x="3" y="5" width="18" height="14" rx="2" fill="#fff"/><rect x="3" y="5" width="18" height="4.500" fill="#3f7fd0"/><path d="M9.500 12l5 5m0-5l-5 5" stroke="#d2503f" stroke-width="2.400" stroke-linecap="round"/>',
  roller: '<path d="M6 3h12v15H6z" fill="#e0b27a"/><path d="M6 8h12M6 13h12" stroke="#8f5c33" stroke-width="2"/><circle cx="8" cy="20" r="2.600" fill="#2b1626"/><circle cx="16" cy="20" r="2.600" fill="#2b1626"/>',
  rock: '<path d="M12 3l7 4 2 7-5 7H8l-5-6 2-8z" fill="#c9cfcf"/>',
  rope: '<path d="M3 12c4-6 7 6 11 0 2-3 5-3 7 0" stroke="#fff1d6" stroke-width="3.200" fill="none" stroke-linecap="round"/>',
  camp: '<path d="M12 3l9 17H3z" fill="#fff1d6"/><path d="M12 11l4 9H8z" fill="#6b2447"/>',
  foes: '<path d="M4 21V4l14 4-14 5" fill="#fff1d6" stroke="#fff1d6" stroke-width="2" stroke-linejoin="round"/>',
  sale: '<path d="M18 5L6 19" stroke="#fff1d6" stroke-width="3" stroke-linecap="round"/><circle cx="7" cy="7" r="3" fill="none" stroke="#fff1d6" stroke-width="2.600"/><circle cx="17" cy="17" r="3" fill="none" stroke="#fff1d6" stroke-width="2.600"/>',
  target: '<circle cx="12" cy="12" r="8" fill="none" stroke="#fff1d6" stroke-width="3"/><circle cx="12" cy="12" r="2.600" fill="#fff1d6"/>',
};
const v = new T.Vector3();
export class Marks {
  constructor(cam) { this.cam = cam; this.m = new Map(); }
  begin() { for (const e of this.m.values()) e.want = 0; this.w = root.clientWidth; this.h = root.clientHeight; }
  // id: one badge each. col: 'bad' trouble, 'good' something for you, '' information. n: small number under the icon.
  put(id, icon, x, z, col = 'bad', n = '') {
    v.set(x, .8, z).project(this.cam); const behind = v.z > 1;
    let sx = (v.x + 1) / 2 * this.w, sy = (1 - v.y) / 2 * this.h;
    if (behind) { sx = this.w - sx; sy = this.h * 2; }
    // already in sight
    const L = 30, R = this.w - 30, U = 128, D = this.h - 158;
    if (!behind && sx > 6 && sx < this.w - 6 && sy > U - 34 && sy < D + 90) return;
    let e = this.m.get(id);
    if (!e) {
      const b = el('div', 'fmark live ' + col, `<i></i><svg viewBox="0 0 24 24">${I[icon]}</svg><b></b>`);
      root.append(b);
      e = { b, a: b.firstChild, t: b.lastChild, n: '' };
      this.m.set(id, e);
    }
    const cx = this.w / 2, cy = this.h * .46, a = Math.atan2(sy - cy, sx - cx), px = Math.max(L, Math.min(R, sx)), py = Math.max(U, Math.min(D, sy));
    e.want = 1;
    e.b.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
    e.a.style.transform = `rotate(${a.toFixed(2)}rad)`;
    if (e.n !== n) e.t.textContent = e.n = n;
    if (e.off) { e.off = 0; e.b.style.display = ''; }
  }
  end() { for (const e of this.m.values()) if (!e.want && !e.off) { e.off = 1; e.b.style.display = 'none'; } }
  clear() { for (const e of this.m.values()) e.b.remove(); this.m.clear(); }
}
