// One message at a time. A shout is about this very second: it goes first and sends advice back to the queue.
// Advice comes at its moment or not at all: it waits two seconds for a gap, and what nobody got to see may come again at the
// next such moment. While either is up, the hint and the small words in the world stay away.
import { big, toast, callout, S } from './base.js';
import { root } from '../ui/ui.js';

export class Say {
  constructor(first = 0) { this.t = 0; this.q = []; this.cut = {}; this.on = first ? { p: 9, from: 0, till: first } : null; this.wordT = 0; }
  // p: how much it matters. The same or less has to wait its turn, and by then it is old news, so it is dropped
  shout(title, sub = '', cls = '', p = cls === 'bad' || cls === 'huge' ? 2 : 1, wide = 0) {
    const a = this.on;
    if (a && !a.line && (p < a.p || p === a.p && this.t < a.from + .9)) return false;
    if (a?.line && this.t < a.from + .8) this.again(a.line);
    root.querySelectorAll('.toast').forEach(e => e.remove());
    if (this.last) this.last.life = 0;
    this.on = { p, from: this.t, till: this.t + (wide ? 1.9 : 1.5), wide };
    if (wide) big(title, sub); else callout(title, sub, cls);
    return true;
  }
  // key: S.seen, set once it has really been on the screen. wait: how long it is still about something
  tell(key, html, wait = 2, ms = 4000) { if (!S.seen[key] && !this.q.some(l => l.key === key)) this.q.push({ key, html, ms, till: this.t + wait }); }
  // something you are looking at this second and have never seen: other advice makes room for it, a shout does not
  now(key, html) {
    if (this.q[0]?.key === key) return; this.still(); this.q = [{ key, html, ms: 4000, till: this.t + 3 }]; this.rest = 0;
  }
  // cut off before anybody could read it: it may come once more
  again(l) { if (!this.cut[l.key]) { this.cut[l.key] = 1; delete S.seen[l.key]; } }
  // a choice is opening: nothing is said over the cards
  still() { const a = this.on; if (!a?.line) return; if (this.t < a.from + .8) this.again(a.line); root.querySelectorAll('.toast').forEach(e => e.remove()); this.on = null; }
  get free() { return !this.on && !this.q.length && this.t >= (this.rest || 0); }
  // a short word somewhere in the world: only when nobody is talking, and not two together
  word(L, text, x, y, z, col, size, o) {
    if (this.on || this.t < this.wordT) return;
    this.wordT = this.t + .9;
    L.pop(text, x, y, z, col, size, o);
    this.last = L.pops[L.pops.length - 1];
  }
  tick(dt, quiet) {
    this.t += dt; if (this.on && this.t >= this.on.till) { this.on = null; this.rest = this.t + .5; }
    if (this.q.length) this.q = this.q.filter(l => this.t <= l.till); // too late to be of use
    if (this.on || quiet || !this.q.length || this.t < (this.rest || 0) || root.querySelector('.callout,.big')) return;
    const l = this.q.shift(); S.seen[l.key] = 1;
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
