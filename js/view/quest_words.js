// Every number on the map goes through here, so that no two ever sit on each other: the important one stays, the other moves up or steps back.
import * as T from 'three';
import { root } from '../ui/ui.js';
import { clamp } from '../core/rng.js';
const v = new T.Vector3(), TALL = 1.05, UP = Math.cos(.8); // height of a line for each unit of size; how much of a step up is seen from this angle
export class Words {
  constructor(labels, cam) { this.L = labels; this.cam = cam; this.list = []; this.pops = []; this.n = 0; this.top = 82; } // top: where the counters end
  begin(dt) {
    this.n = 0;
    let j = 0;
    for (const p of this.pops) {
      p.t += dt;
      if (p.t > p.life) continue;
      const k = p.t / p.life, s = k < .15 ? .5 + k / .15 * .75 : 1.25 - Math.min(.25, (k - .15) * 1.6);
      this.text(p.str, p.x, p.y + p.up * (1 - (1 - k) ** 2), p.z, p.size * s, p.color, clamp((1 - k) * 3, 0, 1), 8.5);
      this.pops[j++] = p;
    }
    this.pops.length = j;
  }
  // rank: higher ones are placed first and never move out of the way of lower ones.
  text(str, x, y, z, size, color, alpha = 1, rank = 1) {
    const q = this.list[this.n] ||= {};
    q.str = String(str); q.x = x; q.y = y; q.z = z; q.size = size; q.color = color; q.alpha = alpha; q.rank = rank; q.i = this.n++;
  }
  pop(str, x, y, z, color, size = .7, o = {}) { this.pops.push({ str, x, y, z, color, size, t: 0, life: o.life || .8, up: o.up ?? 1.4 }); }
  // The caption, what is being said and the button, where they are now. Counted from the moment they start to fade in; not while the map view or his entrance hides them.
  boxes() {
    const R = root.getBoundingClientRect(), out = [], map = root.querySelector('.hud.qmap'), film = root.querySelector('.bossin');
    for (const e of root.querySelectorAll('.lesson,.toast,.say,.act')) {
      const b = e.getBoundingClientRect(), act = e.classList.contains('act');
      if (b.width && !(act ? film : map) && getComputedStyle(e).visibility !== 'hidden') out.push({ l: b.left - R.left, r: b.right - R.left, t: b.top - R.top, b: b.bottom - R.top });
    }
    return out;
  }
  // `taken`: badges already on the screen [x, y]. `far`: camera distance against the usual one, so that numbers stay readable from further away.
  end(taken, far) {
    const W = root.clientWidth, H = root.clientHeight, list = this.list.slice(0, this.n).sort((a, b) => b.rank - a.rank || a.i - b.i), put = this.put = [], grow = far > 1 ? far ** .8 : 1;
    const hush = !!root.querySelector('.callout'); // while something is shouted, the numbers behind it step back
    for (const [x, y] of taken) put.push({ x, y, w: 47, h: 18 });
    const boxes = this.boxes();
    this.hid = [];
    for (const q of list) {
      v.set(q.x, q.y, q.z).applyMatrix4(this.cam.matrixWorldInverse);
      v.z += .4; // letters stand that much nearer than what they belong to (core/fx.js), which counts at the bell
      const px = H / (2 * Math.tan(this.cam.fov * Math.PI / 360) * -v.z), size = q.size * grow; // pixels in one unit out there
      v.applyMatrix4(this.cam.projectionMatrix);
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, a = q.alpha;
      const w = this.L.wide(q.str) * size * px / 2 + 2, h = TALL * size * px / 2, x0 = x, y0 = y;
      if (q.rank < 7) a *= clamp((y - h * .7 - this.top) / 22, 0, 1) * (hush && y > this.top + 10 && y < this.top + 170 ? .12 : 1);
      const lost = q.rank > 1 ? 14 : w; // whoever is off the edge has a badge there instead
      if (x < -lost || x > W + lost || y < -40 || y > H + 40) continue;
      const edge = w + 9 + size * px * .1; // with the outline
      if (q.rank > 1 && w * 2 < W) x = clamp(x, Math.min(edge, W / 2), Math.max(W - edge, W / 2));
      if (q.rank >= 8) y = Math.max(y, this.top + 28 + h);
      if (q.rank >= 8 && hush && y > this.top + 40 && y - h < this.top + 118) y = this.top + 118 + h; // the two that matter step down instead
      for (const b of boxes) { // out from under the caption and the button: a little up, or left of the button. What would have to go far steps back
        if (x + w * .92 < b.l || x - w * .92 > b.r || y + h * .62 < b.t || y - h * .62 > b.b) continue;
        const up = y + h * .62 - b.t + 2, left = b.l > W / 2 ? x + w * .92 - b.l + 2 : 1e4;
        if (left < up && left < w + 16) x -= left;
        else if (q.rank >= 8 || up < h * 2.4) y -= up;
        else { a *= .12; this.hid.push(q.str); }
      }
      let down = false;
      for (let k = 0; k < 4; k++) { // up, just above whatever is in the way
        const near = q.rank < 3 ? .98 : .86, o = put.find(o => Math.abs(o.x - x) < o.w + w - 2 && Math.abs(o.y - y) < (o.h + h) * near); // a mere name keeps well clear of a number
        if (!o) break;
        if (q.rank < 1) { a *= .12; break; } // the least of them steps back at once
        let to = o.y - (o.h + h) * (near + .02);
        down ||= q.rank >= 8 && to - h < this.top + 8; // no room above it: then below, and below the next one too, never behind it
        if (down) to = o.y + (o.h + h) * .92;
        if (q.rank < 8 && y0 - to > h * 2.4) { a *= .12; break; }
        y = to;
      }
      if (a > .2) put.push({ x, y, w, h, str: q.str });
      this.L.text(q.str, q.x + (x - x0) / px, q.y + (y0 - y) / px / UP, q.z, size, q.color, a);
    }
  }
}
