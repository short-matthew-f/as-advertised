// The factory is the band. Every kind of machine has its own instrument and plays when it really makes something, so the music is
// exactly as good as the floor: one press is a lonely thump, a full floor is a whole rhythm section over the recorded tune.
// Recorded sounds are used where there are any; without them a few oscillators stand in.
import { instrument, sfx, voice } from '../core/audio.js';
import { TPS } from '../sim/mill_data.js';

const AHEAD = .04; // seconds between a tick and its sound, so that frames of uneven length do not make the beat limp
const SONG = .5, BEAT = 12; // a beat of the song in seconds, and of the factory in ticks: the same thing at normal speed
const VOICES = 14; // more than this at once is mush. Shots give way first, then helpers, then machines
const A = 220, S = n => A * 2 ** (n / 12); // A minor pentatonic, like the tune: whatever plays together sounds meant
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
// what is recorded for each machine: the note it was played at, how loud, how long, and the order in which several of a kind go up
const REC = {
  press: { hz: 255, v: .62, d: .2, up: [3, 0, 7, 5, -2, 10] },
  fletcher: { as: 'bolt', hz: 1770, v: .8, d: .2, up: [33, 36, 31, 38] },
  oven: { hz: 890, v: .55, d: .35, up: [24, 27, 22, 29] },
  stamp: { hz: 590, v: .5, d: .18, up: [17, 15, 19, 22] },
  bellows: { hz: 2800, v: .6, d: .3, up: [44, 46, 43, 48] },
  packer: { as: 'stamp', hz: 590, v: .42, d: .18, up: [3, 5, 0, 7] }, // lower than the Stamp: a lid going on
  cooper: { as: 'stamp', hz: 590, v: .45, d: .3, up: [-5, -2, 0, -7] }, // lower still: wood on wood
  kiln: { as: 'furnace', hz: 520, v: .4, d: .4, up: [15, 12, 17, 19] },
};
let noise = null, bus = null; // bus: the whole band a little down, so that the loud end still has somewhere to go

export class Band {
  constructor(s) {
    this.s = s; this.beat = 0;
    this.last = {}; this.on = []; this.slot = new Map();
  }
  // When does the sound of tick i belong? A little later than the tick, on the audio clock, and exactly on the song's grid if it is close.
  at(i) {
    const X = instrument(); if (!X) return null;
    if (bus?.context !== X.ac) { bus = X.ac.createGain(); bus.gain.value = .6; bus.connect(X.out); }
    const s = this.s, late = i == null ? 0 : (s.clock - i) / (TPS * s.tempo());
    let t = X.ac.currentTime + Math.max(.002, AHEAD - late);
    if (i != null && X.song === 'mill') {
      const g = SONG / 8, off = this.off(t - X.beat0 - .25, g);
      if (Math.abs(off) < .022 && t - off > X.ac.currentTime) t -= off;
    }
    return { ...X, out: bus, t };
  }
  off(t, g) { return t - Math.round(t / g) * g; } // how far from the nearest line of a grid

  // The factory keeps time with the song: until their beats fall together it runs a few percent faster or slower. How much, as a factor
  // for the time that passes. Without music, 1.
  lock() {
    const X = instrument(), s = this.s; if (!X || X.song !== 'mill') return 1;
    const k = s.tempo(), t = X.ac.currentTime + AHEAD + (BEAT - s.clock % BEAT) / (TPS * k);
    const g = Math.abs(k - 1) < .01 ? SONG : Math.abs(k - 2) < .01 ? SONG / 2 : SONG / 4;
    return 1 + Math.max(-.05, Math.min(.05, this.off(t - X.beat0 - .25, g) * 1.5));
  }

  // ---------- playing ----------
  // room for one more? rank: 0 shots, 1 helpers, 2 machines, 3 whatever matters
  room(X, d, rank) {
    this.on = this.on.filter(q => q > X.ac.currentTime);
    if (this.on.length >= VOICES - (3 - rank) * 3 && rank < 3) return false;
    this.on.push(X.t + d); return true;
  }
  // a recording at a given height, or false if there is none
  rec(X, name, v, rate = 1, d = 1) {
    const b = X.sound(name); if (!b) return false;
    const q = X.ac.createBufferSource(), g = X.ac.createGain();
    q.buffer = b; q.playbackRate.value = rate; g.gain.value = v;
    q.connect(g).connect(X.out); q.start(X.t);
    this.lastRec = { q, g }; return true;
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
  // One hit of a machine. Several of a kind on the same tick are a chord of at most two, not a pile of the same recording.
  hit(X, k, i, nth, v, big) {
    const R = REC[k], key = k + i, n = this.slot.get(key) || 0; if (n >= 2) return true;
    if (this.slot.size > 40) this.slot.clear();
    this.slot.set(key, n + 1);
    if (!this.room(X, R.d, k === 'press' || k === 'fletcher' || k === 'oven' ? 2 : 1)) return true;
    const note = S(R.up[nth % R.up.length]) / R.hz * (big ? .667 : 1), wob = 1 + (Math.random() - .5) * .012;
    return this.rec(X, 'mill_' + (R.as || k), R.v * v * (n ? .6 : 1) * (.86 + Math.random() * .28), note * wob, R.d);
  }
  make(p, i, nth, hot) {
    // higher for every further machine of its kind
    const X = this.at(i); if (!X || !this.gap('m' + p.id, .05)) return;
    const n = PENTA[(nth * 2) % 6], big = p.lv > 1, v = Math.min(1, .5 + .5 / Math.sqrt(1 + nth)) * (hot ? .75 : 1);
    if (this.hit(X, p.k, i, nth, v, big)) return;
    if (p.k === 'press') {
      this.tone(X, big ? 85 : 170, .16, 'sine', .55 * v, { to: big ? 26 : 52, glide: .09 });
      this.tone(X, S(n - 12) * (big ? .5 : 1), .2, 'triangle', .2 * v);
    } else if (p.k === 'fletcher') this.tone(X, S(n + 12), .12, 'triangle', .16 * v);
    else this.tone(X, 95, .22, 'sine', .4 * v, { to: 60 });
  }
  help(k, i) {
    const X = this.at(i); if (!X || !this.gap('h' + k, .07)) return;
    if (k === 'grease') { if (this.room(X, .06, 0)) this.tone(X, S(24), .06, 'sine', .05); return; }
    if (REC[k] && this.hit(X, k, i, 0, .8)) return;
    this.hiss(X, .15, k === 'kiln' ? 260 : k === 'cooper' ? 380 : k === 'bellows' ? 620 : 1900, .18, { a: .02 });
  }
  shot(i, big, n) {
    const X = this.at(i); if (!X || !this.gap('s', .034) || !this.room(X, .08, 0)) return;
    const v = Math.min(1, 2.2 / Math.sqrt(3 + n)) * (.85 + Math.random() * .3);
    this.hiss(X, big ? .12 : .06, (big ? 900 : 1700) * (.92 + Math.random() * .16), .26 * v, { to: 300, q: .7 });
    this.tone(X, big ? 210 : 420, .06, 'square', .045 * v, { to: 90 });
  }
  pick(n) {
    const X = this.at(); if (!X || !this.gap('p', .07) || !this.room(X, .05, 0)) return;
    this.tone(X, S(PENTA[4 + (n % 6)] + 12), .05, 'triangle', .05);
  }
  // Somebody speaks: the band steps back for as long as that takes.
  say(name, d = 1.1) {
    voice(name); const X = this.at(); if (!X) return;
    const g = bus.gain, t = X.ac.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(.32, t, .03);
    g.setTargetAtTime(.6, t + d, .15);
  }
  // Called every frame: whatever belongs to the floor as a whole.
  update() {
    const s = this.s, b = Math.floor(s.clock / BEAT); if (b === this.beat) return;
    this.beat = b; if (s.over || !s.foes.length || s.phase === 'wait' || s.phase === 'plan') return;
    const X = this.at(b * BEAT); if (!X) return;
    if (s.boss?.hp > 0) this.tone(X, b % 4 === 3 ? 98 : 73, .3, 'sine', .4, { to: 48 }); // his drum, in our time
    else if (X.song !== 'mill' && b % 2 === 0) this.tone(X, 62, .2, 'sine', .22, { to: 44 });
    if (!s.st.full) return;
    // a full floor brings the drum kit that the tune leaves out
    if (b % 2 === 0) this.tone(X, 110, .16, 'sine', .42, { to: 46, glide: .07 });
    else this.hiss(X, .1, 1800, .15);
    this.hiss({ ...X, t: X.t + .25 / s.tempo() }, .04, 7800, .09, { type: 'highpass' });
    if (s.fury > 0 && b % 2 === 0) [12, 19, 24].forEach(q => this.tone(X, S(q), .3, 'triangle', .05));
  }

  // ---------- the big ones ----------
  // The recording clicks like a lock and opens into a chord exactly one second later, just as the volley goes at the earliest.
  // It waits for the next sixteenth of the song, so that the clicks and the chord fall on the beat.
  full() {
    const X = this.at(); if (!X) return;
    this.say('ann_45', .9);
    const Y = X.song === 'mill' ? { ...X, t: X.beat0 + .25 + Math.ceil((X.t - X.beat0 - .25) / (SONG / 4)) * SONG / 4 } : X;
    if (this.rec(Y, 'mill_full', .8)) return;
    [0, 3, 7, 10, 12, 15, 19, 24].forEach((n, i) => this.tone({ ...X, t: X.t + i * .055 }, S(n), .5 - i * .02, 'triangle', .16));
    this.tone(X, 65, .9, 'sine', .6, { to: 44 });
  }
  loadUp(k) {
    const X = this.at(); if (!X) return;
    this.hiss(X, .05, 2600, .16, { q: 3 });
    this.tone(X, S(PENTA[Math.min(9, k)] + 12), .09, 'square', .04);
  }
  volley() {
    const X = this.at(); if (!X) return;
    this.tone(X, 120, .55, 'sine', .5, { to: 36 });
    if (this.rec(X, 'mill_volley', .85)) return;
    this.hiss(X, .5, 1400, .8, { to: 180, q: .5 });
    [0, 7, 12, 16].forEach(n => this.tone(X, S(n), .8, 'triangle', .12));
  }
  boom(gold, load = 0) {
    const X = this.at(); if (!X) return;
    this.tone(X, gold ? 130 : 160, gold ? .7 : .4, 'sine', gold ? .8 : .6, { to: 34 });
    if (!gold || !this.rec(X, 'mill_volley', .5 + Math.min(.4, load * .01), .8)) this.hiss(X, gold ? .5 : .25, 700, gold ? .5 : .3, { to: 120, q: .5 });
    if (gold) [12, 15, 19, 24].forEach((n, i) => this.tone({ ...X, t: X.t + i * .05 }, S(n), .35, 'triangle', .1));
  }
  // The button is held. A bell when the gold begins, and the kettle for the last second or so: it stops dead just as the thing bursts.
  hold(heat, R) {
    const X = this.at(); if (!X) return;
    if (heat >= R.gold && !this.bell) { this.bell = true; [24, 31].forEach((n, i) => this.tone({ ...X, t: X.t + i * .06 }, S(n), .4, 'triangle', .16)); }
    const left = (R.blow - heat) * R.up;
    if (left < 1.2 && !this.pot) { this.rec(X, 'mill_kettle', .55); this.pot = this.lastRec; this.lastRec = null; }
  }
  letGo() {
    this.bell = false; const p = this.pot, X = instrument(); this.pot = null;
    if (p && X) { p.g.gain.setTargetAtTime(0, X.ac.currentTime, .02); p.q.stop(X.ac.currentTime + .12); }
  }
  burst() { this.big('mill_burst', 1, 'door_burst'); }
  stomp(first) {
    this.big('mill_stomp', .9, 'drum_big'); sfx('spill', { vol: .6 });
    if (first) this.say('ann_46', 1.3);
  }
  big(name, v, or) { const X = this.at(); if (X && !this.rec(X, name, v)) sfx(or); }
  put(n) {
    const X = this.at(); if (!X) return;
    this.tone(X, 200, .12, 'sine', .5, { to: 70 }); this.hiss(X, .05, 1500, .25);
    for (let i = 0; i < Math.min(3, n); i++) this.tone({ ...X, t: X.t + .07 + i * .07 }, S(PENTA[4 + i * 2]), .18, 'triangle', .2);
  }
}
