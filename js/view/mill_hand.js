// The thumb on the floor of the Mill. Press a machine and it answers at once; pull and it floats clear above the thumb;
// let go and it lands where the bright outline is, or goes back. A tap turns it. It cannot be lost: every way of losing touch puts it back.
// Its own listeners, not input.js: that one reports a cancelled touch the same way as a finger lifted on purpose.
import { cellsOf } from '../sim/mill_floor.js';
import { view } from '../core/engine.js';

// px before a press is a drag; seconds after which holding still lifts it; a tap may wander this far and last this long
const PULL = 9, SLOW = .26, TAP = 14, TAPT = .45;
const DEEP = .38; // seconds over one spot before a machine that lies there makes room
const AGAIN = 1.2, NEAR = 30; // so soon after a tap, and so close to it, another one means the same machine, wherever the turn has put it
const CLEAR = 42; // px between the thumb and the lowest edge of what it holds
export const BIN = .6; // seconds over the button, before Go, until a machine is scrap

export class Hand {
  constructor(v) {
    this.v = v; this.id = null;
    this.p = this.lid = null; this.up = false;
    this.x = this.y = this.high = 0; this.cv = document.getElementById('gl');
    this.off = [];
    const on = (t, k, f) => { t.addEventListener(k, f); this.off.push(() => t.removeEventListener(k, f)); };
    on(this.cv, 'pointerdown', e => this.down(e));
    on(this.cv, 'pointermove', e => this.move(e));
    on(this.cv, 'pointerup', e => this.lift(e));
    for (const k of ['pointercancel', 'lostpointercapture']) on(this.cv, k, e => e.pointerId === this.id && this.drop());
    on(window, 'blur', () => this.drop());
    on(document, 'visibilitychange', () => document.hidden && this.drop());
  }
  dispose() { for (const f of this.off) f(); }
  shape() { return cellsOf(this.p); }
  get held() { return this.up ? this.p : null; }
  pos(e) {
    const r = this.cv.getBoundingClientRect(); this.x = e.clientX - r.left;
    this.y = e.clientY - r.top;
  }
  down(e) {
    const v = this.v; if (v.blocked()) return;
    if (this.id !== null) { if (this.up) v.turnHeld(); return; } // a second finger anywhere turns what the first one holds
    this.pos(e);
    const lid = v.lids?.under(this.x, this.y); // something lies on top: that is what the thumb gets
    if (lid) { this.id = e.pointerId; this.lid = lid; this.x0 = this.x; this.y0 = this.y; return; }
    const l = this.last, again = l && l.p.at !== 'hand' && v.s.floor.p.includes(l.p) && v.time - l.t < AGAIN && Math.hypot(this.x - l.x, this.y - l.y) < NEAR;
    if (!again && v.overHome(this.x, this.y)) { this.id = e.pointerId; this.home = true; this.x0 = this.x; this.y0 = this.y; return; } // the place it came from: a tap takes the move back
    const p = again ? l.p : v.under(this.x, this.y);
    if (!p) return; this.id = e.pointerId;
    this.p = p; this.up = this.tug = false;
    this.x0 = this.x; this.y0 = this.y;
    this.t = 0; this.far = 0;
    const q = v.onScreen(p); this.gx = q.x - this.x;
    this.gy = q.y - this.y; this.plan = null;
    const g = v.teach.goal; this.meant = g?.push && g.p === p && !g.turn ? [g.x, g.y] : null; // the hand points on top of others: there they make room at once
    v.pressed(p); v.s.holding = p.id; // a thumb on a machine holds it back from the Algorithm
  }
  move(e) {
    if (e.pointerId !== this.id) return; this.pos(e);
    if (this.home) return;
    if (this.lid) { if (this.v.lids.pull(this.lid, this.x - this.x0, this.y - this.y0)) { this.v.s.toss(this.lid.id); this.clear(); } return; }
    this.far = Math.max(this.far, Math.hypot(this.x - this.x0, this.y - this.y0));
    if (!this.up && this.far > (this.tug ? 30 : PULL)) this.take(); if (this.up) this.aim(0);
  }
  take() {
    if (this.up || !this.p) return; this.own = this.p.at === 'floor'; this.bin = 0;
    if (this.v.s.grab(this.p.id)) {
      this.up = true; this.ease = 0;
      this.spot = null; this.stay = 0;
      this.v.lifted(this.p);
    } else this.clear();
  }
  lift(e) {
    if (e.pointerId !== this.id) return; this.pos(e);
    if (this.lid) { this.v.lids.nudge(this.lid); return this.clear(); }
    if (this.home) { this.clear(); if (Math.hypot(this.x - this.x0, this.y - this.y0) < TAP * 2) this.v.s.undo(); return; }
    const v = this.v, p = this.p, quick = this.far < TAP && this.t < TAPT;
    if (!this.up) {
      this.clear(); if (quick) this.tapped(p);
      return;
    }
    // lifted a hair by accident: that was a tap
    if (quick) {
      v.s.back(); this.clear();
      this.tapped(p); return;
    }
    this.aim(0); const q = this.plan, tray = this.overTray(), bin = this.bin, why = v.whyNot(p, this.over);
    this.clear();
    if (bin > 0) { if (bin >= BIN && v.s.scrap(p.id)) return; v.s.back(); return v.missed(p, v.whyKeep(p)); }
    if (tray) return v.s.stow(); if (q) return v.s.put(q);
    v.s.back(); v.missed(p, why);
  }
  tapped(p) { this.last = { p, x: this.x, y: this.y, t: this.v.time }; this.v.tapped(p); }
  drop() {
    if (this.id === null) return; if (this.up) this.v.s.back();
    this.clear();
  }
  clear() {
    if (this.lid) { this.v.lids.let(this.lid); this.lid = null; }
    this.id = null; this.p = null;
    this.up = this.home = false; this.plan = null;
    this.v.s.holding = null; this.v.released();
  }
  overTray() { return !this.plan && this.cy > this.v.px.tray - 30; }
  // Called every frame and on every move: where the machine floats and where it would land.
  update(dt) {
    if (this.id === null) return; if (this.v.blocked()) return this.drop();
    if (this.lid || this.home) return;
    this.t += dt;
    // the Algorithm pulls at it: this thumb is there to hold it down, not to lift it
    if (this.v.s.boss?.line?.id === this.p.id && !this.up) this.tug = true;
    if (!this.up) { if (this.t > SLOW && !this.tug) this.take(); return; }
    this.aim(dt);
  }
  aim(dt) {
    const v = this.v, P = v.px, c = cellsOf(this.p);
    this.ease = Math.min(1, this.ease + dt / .13); const e = 1 - (1 - this.ease) ** 3;
    // near the bottom edge the machine comes down to the thumb, so that the tray can be reached
    const hh = c.h / 2 * P.cellY, hw = Math.max(0, (c.w - 1) / 2 * P.cell), low = Math.min(1, Math.max(0, (this.y - P.tray - 24) / 38));
    // One from the tray floats clear above the thumb. One that lies on the floor already goes exactly as far as the thumb does, so that
    // one row up is one row up
    const wantY = this.own ? this.gy : -(hh + CLEAR) * (1 - low * .9), wantX = this.own ? this.gx : Math.max(-hw, Math.min(hw, this.gx));
    this.cx = this.x + this.gx + (wantX - this.gx) * e;
    this.cy = this.y + this.gy + (wantY - this.gy) * e;
    this.cx = Math.max(16, Math.min(view.w - 16, this.cx));
    const q = v.toGrid(this.cx, this.cy), f = v.s.floor;
    // It floats well above the thumb. With the thumb on the top row it is already past the edge, but the thumb is what people aim with:
    // as long as that is over the floor, so is the machine.
    const at = v.toGrid(this.x, this.y), X = Math.max(c.w / 2, Math.min(f.w - c.w / 2, q[0])), Y = Math.max(c.h / 2, Math.min(f.h - c.h / 2, q[1])), on = at[0] > -.4 && at[0] < f.w + .4 && at[1] > -.3 && at[1] < f.h + .6;
    if (on) { q[0] = X; q[1] = Math.max(q[1], c.h / 2); }
    this.gridX = q[0]; this.gridY = q[1];
    // drawn a little higher than where it would land, so that the thumb does not cover it: a single square more than the big ones
    this.high = this.own ? (c.h > 1 ? 20 : 36) * e : 0;
    if (v.overBin(this.x, this.y)) { this.bin += dt; this.plan = this.over = null; return; } this.bin = 0;
    // staying in one place means it: only then does what lies there move over
    if (!this.spot || Math.hypot(q[0] - this.spot[0], q[1] - this.spot[1]) > .55) { this.spot = q; this.stay = 0; }
    this.stay += dt;
    const was = this.plan, twin = v.twin(this.p, this.cx, this.cy), n = twin ? v.s.joins(twin) : v.s.plan(q[0] - c.w / 2, q[1] - c.h / 2, was, this.stay > DEEP || !!this.meant && Math.hypot(q[0] - c.w / 2 - this.meant[0], q[1] - c.h / 2 - this.meant[1]) < .8);
    this.plan = n; this.over = !n && on ? [Math.round(X - c.w / 2), Math.round(Y - c.h / 2)] : null; // where it would lie, if it could
    if (n && (!was || was.x !== n.x || was.y !== n.y || was.type !== n.type || was.r !== n.r)) v.aimed(n, was); else if (!n && was) v.aimed(null, was);
  }
}
