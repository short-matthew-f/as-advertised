// The belt of the Mill: a closed loop round the floor, like the one in a sushi bar. It is the only store of ammunition there is.
// u is the distance along it: up the left side, across the top under the wall, down the right side, back along the bottom.
import { cellsOf } from './mill_floor.js';
export const EDGE = .5, STEP = .42, SPEED = 3.3; // how far it runs outside the floor, squares between two places, squares a second

export class Belt {
  constructor(w, h) { this.shift = 0; this.size(w, h); }
  size(w, h) {
    const old = this.slots?.filter(Boolean) || []; this.w = w;
    this.h = h; this.W = w + 2 * EDGE;
    this.H = h + 2 * EDGE; this.len = 2 * (this.W + this.H);
    this.n = Math.round(this.len / STEP); this.gap = this.len / this.n;
    this.slots = new Array(this.n).fill(null);
    old.slice(0, this.n).forEach((q, i) => this.slots[i] = q); this.shift %= this.len;
  }
  move(d) { this.shift = (this.shift + d) % this.len; }
  u(i) { return (i * this.gap + this.shift) % this.len; }
  at(u) {
    // the square coordinates of a point on the loop; 0, 0 is the top left corner of the floor
    u = ((u % this.len) + this.len) % this.len; const { W, H } = this;
    if (u < H) return [-EDGE, this.h + EDGE - u]; u -= H;
    if (u < W) return [u - EDGE, -EDGE]; u -= W;
    if (u < H) return [this.w + EDGE, u - EDGE];
    return [this.w + EDGE - (u - H), this.h + EDGE];
  }
  index(u) { return ((Math.round((u - this.shift) / this.gap) % this.n) + this.n) % this.n; }
  count() {
    let n = 0; for (const q of this.slots) if (q) n++;
    return n;
  }
  // Where a machine throws its goods: the nearest side, and of two equally near the one that gets to the wall sooner.
  outlet(p) {
    const c = cellsOf(p), x = p.x + c.w / 2, y = p.y + c.h / 2, H = this.H, W = this.W;
    return [[p.x, H - (y + EDGE)], [p.y + .1, H + x + EDGE], [this.w - p.x - c.w + .6, H + W + y + EDGE], [this.h - p.y - c.h + .4, 2 * H + W + (this.w + EDGE - x)]].sort((a, b) => a[0] - b[0])[0][1];
  }
  put(u, item) {
    // onto the first open place near u; false if it is packed there
    const i = this.index(u);
    for (let k = 0; k < 9; k++) {
      const j = (i + (k & 1 ? (k + 1) >> 1 : -(k >> 1)) + this.n) % this.n;
      if (!this.slots[j]) {
        item.air = .3; this.slots[j] = item;
        return j + 1;
      }
    }
    return 0;
  }
}
