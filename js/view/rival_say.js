// One message at a time. A shout is about this very second: it goes first and sends advice back to the queue.
// Advice waits for a quiet moment. While either is up, the hint and the small words in the world stay away.
import { big, toast, callout } from './base.js';
import { root } from '../ui/ui.js';

export class Say {
  constructor(first = 0) { this.t = 0; this.q = []; this.on = first ? { p: 9, from: 0, till: first } : null; this.wordT = 0; }
  // p: how much it matters. The same or less has to wait its turn, and by then it is old news, so it is dropped
  shout(title, sub = '', cls = '', p = cls === 'bad' || cls === 'huge' ? 2 : 1, wide = 0) {
    const a = this.on;
    if (a && !a.line && (p < a.p || p === a.p && this.t < a.from + .9)) return false;
    if (a?.line && this.t < a.from + 1.6 && !a.line.cut) { a.line.cut = 1; this.q.unshift(a.line); } // cut short: say it again later, once
    root.querySelectorAll('.toast').forEach(e => e.remove());
    if (this.last) this.last.life = 0;
    this.on = { p, from: this.t, till: this.t + (wide ? 1.9 : 1.5), wide };
    if (wide) big(title, sub); else callout(title, sub, cls);
    return true;
  }
  tell(html, ms = 4000) { if (this.q.length < 4) this.q.push({ html, ms, at: this.t }); }
  // a short word somewhere in the world: only when nobody is talking, and not two together
  word(L, text, x, y, z, col, size, o) {
    if (this.on || this.t < this.wordT) return;
    this.wordT = this.t + .9;
    L.pop(text, x, y, z, col, size, o);
    this.last = L.pops[L.pops.length - 1];
  }
  tick(dt, quiet) {
    this.t += dt; if (this.on && this.t >= this.on.till) { this.on = null; this.rest = this.t + .5; }
    if (this.on || quiet || !this.q.length || this.t < (this.rest || 0) || root.querySelector('.callout,.big')) return;
    let l; do l = this.q.shift(); while (l && this.t - l.at > 25); if (!l) return; // too late to be of use
    if (this.last) this.last.life = 0;
    toast(l.html, l.ms); this.on = { p: 0, from: this.t, till: this.t + l.ms / 1000, line: l };
  }
  get busy() { return !!this.on; }
  get loud() { return !!this.on && !this.on.line; }
  // how far down the screen a shout is written, measured once it stands there (it pops up from nothing), with some air round it
  get band() {
    const a = this.on; if (a.band) return a.band; const e = this.t > a.from + .35 && root.querySelector('.callout,.big');
    if (!e) return a.wide ? [.31, .46] : [.2, .42]; const G = document.getElementById('gl').getBoundingClientRect(), q = e.getBoundingClientRect(), r = { top: q.top - G.top, bottom: q.bottom - G.top }, H = G.height;
    return a.band = [r.top / H - .02, r.bottom / H + .02];
  }
}
