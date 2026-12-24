// The factory is the band. Every kind of machine has its own instrument and plays when it really makes something, so the music
// is exactly as good as the floor: one press is a lonely thump, a floor without a gap has a bass line. All of it is made here
// from a few oscillators and a little noise, as stand-ins until recorded ones exist (they still have to be wired in then).
import { instrument, sfx } from '../core/audio.js';
import { TPS } from '../sim/mill_data.js';

const AHEAD = .04; // seconds between a tick and its sound, so that frames of uneven length do not make the beat limp
const A = 220, S = n => A * 2 ** (n / 12); // a friendly pentatonic: whatever plays together sounds meant
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22], BASS = [0, 0, 3, 5, 0, 0, 7, 5];
let noise = null, bus = null; // bus: the whole band a little down, so that the loud end still has somewhere to go

export class Band {
  constructor(s) {
    this.s = s; this.beat = 0;
    this.last = {}; this.vol = 1;
  }
  // when did tick i really happen? A little later than that, on the audio clock
  at(i) {
    const X = instrument(); if (!X) return null;
    if (bus?.context !== X.ac) { bus = X.ac.createGain(); bus.gain.value = .6; bus.connect(X.out); }
    const s = this.s, late = i == null ? 0 : (s.clock - i) / (TPS * s.tempo());
    return { ac: X.ac, out: bus, t: X.ac.currentTime + Math.max(.002, AHEAD - late) };
  }
  tone(X, f, d, type, v, o = {}) {
    const { ac, out, t } = X, q = ac.createOscillator(), g = ac.createGain();
    q.type = type; q.frequency.setValueAtTime(f, t);
    if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? d));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.a ?? .003));
    g.gain.exponentialRampToValueAtTime(.0008, t + d); q.connect(g).connect(out);
    q.start(t); q.stop(t + d + .02);
  }
  hiss(X, d, f, v, o = {}) {
    const { ac, out, t } = X;
    if (!noise || noise.sampleRate !== ac.sampleRate) {
      noise = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate);
      const a = noise.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    const q = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    q.buffer = noise; q.loop = true;
    b.type = o.type || 'bandpass'; b.Q.value = o.q ?? 1.2;
    b.frequency.setValueAtTime(f, t);
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.a ?? .004));
    g.gain.exponentialRampToValueAtTime(.0008, t + d);
    q.connect(b).connect(g).connect(out); q.start(t, Math.random() * .4);
    q.stop(t + d + .02);
  }
  gap(k, sec) {
    const now = performance.now();
    if (now - (this.last[k] || 0) < sec * 1000) return false; this.last[k] = now;
    return true;
  }

  // ---------- machines, on the beat ----------
  make(p, i, nth, hot) {
    // a thump with a note in it, higher for every further machine
    const X = this.at(i); if (!X || !this.gap('m' + p.id, .05)) return;
    const n = PENTA[(nth * 2) % 6], big = p.lv > 1 ? .5 : 1, v = Math.min(1, .5 + .5 / Math.sqrt(1 + nth)) * (hot ? .8 : 1);
    if (p.k === 'press') {
      this.tone(X, 170 * big, .16, 'sine', .55 * v, { to: 52 * big, glide: .09 });
      this.tone(X, S(n - 12) * (big < 1 ? .5 : 1), .2, 'triangle', .2 * v);
      this.hiss(X, .035, 3200, .1 * v);
    }
      else if (p.k === 'fletcher') {
      this.hiss(X, .09, 5200, .16 * v, { to: 2200 });
      this.tone(X, S(n + 12), .12, 'triangle', .16 * v);
    }
      else {
      this.tone(X, 95, .22, 'sine', .4 * v, { to: 60 }); this.hiss(X, .2, 700, .12 * v);
    }
  }
  help(k, i) {
    const X = this.at(i); if (!X || !this.gap('h' + k, .07)) return;
    if (k === 'bellows') this.hiss(X, .17, 620, .2, { to: 1500, a: .05, q: .8 }); else if (k === 'stamp') {
      this.tone(X, 640, .05, 'square', .07, { to: 210 });
      this.hiss(X, .05, 1900, .16, { q: 2 });
    } else if (k === 'furnace') this.hiss(X, .26, 260, .22, { to: 520, a: .04 }); else this.tone(X, S(24), .06, 'sine', .05);
  }
  shot(i, big, n) {
    const X = this.at(i); if (!X || !this.gap('s', .028)) return;
    const v = Math.min(1, 2.4 / Math.sqrt(3 + n));
    this.hiss(X, big ? .12 : .07, big ? 900 : 1700, .3 * v, { to: 300, q: .7 });
    this.tone(X, big ? 210 : 420, .07, 'square', .06 * v, { to: 90 });
  }
  pick(n) {
    const X = this.at(); if (!X || !this.gap('p', .05)) return;
    this.tone(X, S(PENTA[4 + (n % 6)] + 12), .05, 'triangle', .07);
  }
  // Called every frame: whatever belongs to the floor as a whole.
  update() {
    const s = this.s, b = Math.floor(s.clock / 12); if (b === this.beat) return;
    this.beat = b; if (s.over || !s.foes.length || s.phase === 'wait') return;
    const X = this.at(b * 12); if (!X) return;
    // his drum, in our time
    if (s.boss?.hp > 0) {
      this.tone(X, b % 4 === 3 ? 98 : 73, .3, 'sine', .4, { to: 48 });
      if (b % 2) this.tone(X, S(b % 8 < 4 ? -24 : -23), .42, 'sawtooth', .07);
    }
    else if (b % 2 === 0) this.tone(X, 62, .2, 'sine', .22, { to: 44 }); // a quiet floor to stand on, until there is a recorded bed
    if (!s.st.full) return;
    const n = BASS[b % 8]; this.tone(X, S(n - 24), .34, 'triangle', .42);
    this.tone(X, S(n - 12), .2, 'sawtooth', .05);
    this.hiss({ ...X, t: X.t + .25 / s.tempo() }, .04, 7800, .09, { type: 'highpass' });
    if (b % 2) this.hiss(X, .1, 1800, .13);
    if (s.fury > 0 || b % 4 === 0) [0, 7, 12].forEach(q => this.tone(X, S(n + q), .3, 'triangle', .06));
  }

  // ---------- the big ones ----------
  full() {
    const X = this.at(); if (!X) return;
    [0, 3, 7, 10, 12, 15, 19, 24].forEach((n, i) => {
      const Y = { ...X, t: X.t + i * .055 };
      this.tone(Y, S(n), .5 - i * .02, 'triangle', .16);
      this.tone(Y, S(n + 12), .22, 'sine', .07);
    });
    this.tone(X, 65, .9, 'sine', .6, { to: 44 });
    this.hiss(X, 1.1, 300, .16, { to: 4200, a: .8 });
  }
  loadUp(k) {
    const X = this.at(); if (!X) return;
    this.hiss(X, .05, 2600, .2, { q: 3 });
    this.tone(X, S(PENTA[Math.min(9, k)] + 12), .09, 'square', .05);
  }
  volley() {
    const X = this.at(); if (!X) return;
    this.hiss(X, .5, 1400, .8, { to: 180, q: .5 });
    this.tone(X, 120, .55, 'sine', .9, { to: 36 });
    for (let i = 0; i < 6; i++) this.hiss({ ...X, t: X.t + .02 + i * .022 }, .09, 1200 + i * 260, .3, { to: 300 });
    [0, 7, 12, 16].forEach(n => this.tone(X, S(n), .8, 'triangle', .12));
  }
  boom(gold) {
    const X = this.at(); if (!X) return;
    this.tone(X, gold ? 130 : 160, gold ? .7 : .4, 'sine', gold ? .9 : .6, { to: 34 });
    this.hiss(X, gold ? .5 : .25, 700, gold ? .5 : .3, { to: 120, q: .5 });
    if (gold) [12, 16, 19, 24].forEach((n, i) => this.tone({ ...X, t: X.t + i * .05 }, S(n), .35, 'triangle', .12));
  }
  kettle(h) {
    const X = this.at(); if (!X || !this.gap('k', .09)) return;
    const f = 900 + 1500 * h;
    this.tone(X, f, .13, 'sine', .015 + .05 * Math.max(0, h - .55) * 2, { to: f * 1.05, a: .02 });
  }
  put(n) {
    const X = this.at(); if (!X) return;
    this.tone(X, 200, .12, 'sine', .5, { to: 70 }); this.hiss(X, .05, 1500, .25);
    for (let i = 0; i < Math.min(3, n); i++) this.tone({ ...X, t: X.t + .07 + i * .07 }, S(PENTA[4 + i * 2]), .18, 'triangle', .2);
  }
}
