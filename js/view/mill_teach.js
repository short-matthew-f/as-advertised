// What the Mill tells you, and when. One line at the foot of the screen, one drawn hand, one outline: never two at a time,
// and never about something that is already done. Whatever you touch says its name and what it does.
import { S, sfx, callout } from './base.js';
import { MACHINES, helps, makes, arrow, called, tells, shown } from '../sim/mill_data.js';
import { gainOf } from '../sim/mill_waves.js';
import { RUSH } from '../sim/mill.js';
import { alike, cellsOf, ways, halted, solve, places } from '../sim/mill_floor.js';
import { lies, reach, lesson, ruins, taps } from '../sim/mill_reach.js';
import { Rng } from '../core/rng.js';
import { root, el } from '../ui/ui.js';

const HAND = '<svg viewBox="0 0 74 74" width="74" height="74"><path d="M27 8c4 0 6 3 6 7v18l18 4c6 1 9 5 8 11l-3 17H31L15 46c-3-4 1-9 6-7l1 1V15c0-4 1-7 5-7z" fill="#fff" stroke="#2b1626" stroke-width="3" stroke-linejoin="round"/></svg>';

const LINE = { packer: ['Three in, one out!', 'a crate goes through armour'], kiln: ['Fire!', 'armour does not stop it'], cooper: ['Crates in, barrels out!', 'they roll over a whole crowd'] };
export class Teach {
  constructor(v) {
    this.v = v;
    this.s = v.s;
    this.t = 0;
    this.idle = 0;
    this.line = this.what = this.goal = null;
    this.first = this.s.first;
    this.bot = window.__bot != null && window.__bot !== 0; // bots are told nothing; film.cjs switches this off to see what a person would
  }
  // ---------- what needs saying ----------
  arrived(p) {
    this.new = p; this.idle = 0;
    this.goal = null;
  }
  touched(p) { this.what = p; this.idle = 0; }
  let() {
    this.what = null; this.idle = 0;
    this.goal = null;
  }
  placed(e) {
    const p = e.p, v = this.v, M = MACHINES[p.k]; this.goal = null;
    // the red numbers of a drop are gone with the thumb, and a quick one never sees them: so it is said once more, as long as it can be taken back
    const bad = this.s.L.lines && ruins(this.s, v.wasThen, this.s.st); this.harm = bad ? { ...bad, t: 9, lies: lies(this.s.floor) } : null; // not s.edits: that also counts up when nobody touches anything
    if (this.new === p) this.new = null;
    // it has something to do: say what comes of it, once for each sort
    for (const a of this.s.floor.on()) if (arrow(a.k) && !S.seen['mill_' + a.k] && this.s.st.per.get(a.id)?.by && !this.worsened()) { S.seen['mill_' + a.k] = 1; callout(...LINE[a.k], 'prize'); }
    if (e.links > 0) {
      const a = v.centre(p, 1.2);
      if (!S.seen.mill_touch || this.first) {
        if (!this.told) {
          this.told = 1;
          callout(p.k === 'stamp' ? 'Two at a time!' : p.k === 'grease' ? 'Half as fast again!' : 'Twice as fast!', 'because they touch', 'prize');
        }
      }
      S.seen.mill_touch = 1; this.gain(e.p);
    }
    if (this.first && this.s.wave === 2 && this.fill == null) this.fill = 5; // the third star, said while there is time to go for it
  }
  // What it brought, where it was put: only when it helped, and never on top of the big moment.
  gain(p) {
    const v = this.v, now = this.s.st.total, was = v.liftWas ?? now;
    if (this.s.st.full || now - was < .05) return;
    const a = v.centre(p, .9); v.gained = { x: a.x, y: a.y, z: a.z, t: v.time };
    v.labels.pop('+' + (Math.round((now - was) * 10) / 10), a.x, a.y, a.z, 0xffcf4d, .7, { life: 1, up: .6 });
  }
  full() { this.helping = false; }
  empty() { }
  stomped(e) {
    if (e.first) this.helping = false; // everybody gets a fair go at the last one before the hand shows it
    this.idle = 0;
    if (!e.first) this.refill = 6; // seconds in which "hold Rush" is worth saying, as soon as it can be held
  }
  // After every early release it says what was missing; after the first good one, what it was good for.
  rushed(e) {
    if (e.gold) {
      if (!S.seen.mill_gold) this.once('gold', 'A <b>full belt</b> makes a bigger shot', 4);
      S.seen.mill_gold = 1; S.seen.mill_rush = 1; return;
    }
    if (this.early = (this.early || 0) + 1, this.early < 4) this.once('early', 'Too early. Next time hold until it is <b>gold</b>', 4);
  }
  // The lesson is over when it lies the way the outline shows, or when somebody has clearly got the idea.
  turned(p) {
    this.idle = .6; this.goal = null; this.taps = (this.taps || 0) + 1;
    if (this.turnTo && p === this.new && p.r !== this.turnTo.r && this.taps < 4) return;
    this.hasTurned = 1; S.seen.mill_turn = 1;
  }
  once(key, text, sec = 5) { if (!text || this.bot) return; this.line = { key, text, t: sec }; }

  merged() { this.joined = 1; S.seen.mill_merge = 1; this.goal = null; this.idle = 0; }
  // Two alike lying about, for whoever has not joined any yet.
  pair() {
    const f = this.s.floor; if (!f.merge || this.joined || S.seen.mill_merge) return null;
    for (const p of f.inTray()) for (const q of f.p) if (q !== p && q.at === 'floor' && alike(p, q)) return { p, q };
    return null;
  }
  // ---------- which line is true right now ----------
  now() {
    const s = this.s, f = s.floor, loose = f.inTray(), H = this.v.hand;
    if (this.bot || s.over || s.offer) return '';
    const p = this.what;
    if (p && arrow(p.k) && H.held === p && H.plan && !this.v.forecast()?.per.get(p.id)?.by) return MACHINES[p.k].roll ? 'It takes only crates: put its hole at a <b>Packer’s nose</b>' : 'Nothing goes in: its <b>hole</b> wants a Press';
    if (p) return `<b>${p.name || MACHINES[p.k].n}</b> ${tells(p)}.`;
    if (s.rushing && !S.seen.mill_gold) return s.heat < RUSH.gold ? 'Keep holding: everything runs double' : '<b>Now let go</b>';
    if (this.worse) return `<b>Too weak now:</b> hit ${this.worse[0]} became ${this.worse[1]}${s.home() || s.binned?.join ? '. Tap BACK' : ''}`;
    if (this.harm) return `<b>${{ tin: 'Armour', paper: 'Paper', boss: 'The boss' }[this.harm.k] || 'They'}:</b> hit ${shown(this.harm.from)} became ${shown(this.harm.to)}${s.home() || s.binned?.join ? '. Tap BACK' : ''}`;
    if (this.goal?.way) return this.goal.turn ? '<b>Tap</b> it: it turns' : `${this.goal.push ? 'Right on top: the others move over' : `This way you hit <b>${shown(this.best)}</b>`}${this.goal.left > 1 ? `, in ${this.goal.left} moves` : ''}`;
    if (this.line) return this.line.text;
    if (s.L.scroll && !s.slides && (s.phase === 'plan' ? !s.wave && this.t > 5 : s.slideT < 7)) return 'The floor will slide down. Start <b>at the top</b>';
    if (s.phase === 'wait') return this.t > 1.7 ? 'Drag the <b>Press</b> onto the floor' : '';
    if (f.p.some(q => q.ice > 0)) return '<b>Tap the ice.</b> A golden Rush melts all of it';
    if (f.lids.some(q => q.on)) return '<b>Swipe it off.</b> ' + (s.boss ? 'It flies back at him' : 'It flies back at them');
    const shut = f.on().find(q => q.lock); if (shut) return this.movable(shut) ? '<b>Move it</b> off the padlock. It opens by itself, too' : `No room to move it. It opens <b>by itself</b>${s.boss?.B.does === 'tiers' ? ', or when he loses a tier' : ''}`;
    if (s.boss?.line) return s.boss.line.held ? '<b>Hold on.</b> The line is about to snap' : '<b>Put your thumb on it</b> and hold it back';
    if (s.boss?.mine) return 'He shoots with it. <b>Hurt him</b> and he drops it';
    if (s.phase === 'wave' && !s.cool && !s.boss && !S.seen.mill_run && s.foes.some(q => ((q.k === 'tin' && q.sp > 1) || q.dash) && q.y < 9)) { this.ran = (this.ran || 0) + this.dt; if (this.ran > 5) S.seen.mill_run = 1; return 'Some of them run. That is what the <b>Rush</b> is for'; }
    // what he took and dropped comes before everything else that lies about
    if (this.fell?.at === 'tray' && !s.night) return `He dropped <b>${called(this.fell)}</b>. ${this.v.fitsNow(this.fell) ? 'Put it back' : places(f, this.fell).length ? 'Tap it: it turns' : 'Make room for it'}`;
    if (s.night && loose.length) return 'Fill the floor again: <b>the belt feeds the gun</b>';
    const jam = f.p.find(q => q.jam > 0); if (jam) return 'Tap the machine that stopped';
    if (s.landing()) return 'It slid off. <b>Tap BACK</b> or put it elsewhere';
    if (this.pair()) return 'Drop it <b>onto the other one</b>: they join';
    if (this.goal?.line) return this.goal.turn ? '<b>Tap</b> it: it turns' : `Put its <b>hole</b> ${MACHINES[this.goal.p.k].roll ? 'at the Packer’s nose' : 'next to a Press'}`;
    if (this.goal?.lesson) return '<b>Tap</b> it: it turns';
    if (s.last && s.last.at === 'tray') return ways(s.last).length > 1 && f.fits(s.last.c) && !this.v.fitsNow(s.last) ? 'His last gift is in your tray: <b>tap it</b> to turn it' : (this.v.fitsNow(s.last) ? `Put <b>${called(s.last)}</b> on the floor` : `Make room for <b>${called(s.last)}</b>`);
    if (loose.length) {
      const q = loose[loose.length - 1], M = MACHINES[q.k], P = M.roll && f.on().filter(p => p.k === 'packer');
      if (this.notYet === q.id) return `<b>${M.n}.</b> ${M.pack && !this.tin() ? 'Nobody wears armour yet. <b>Keep it</b>' : 'No place where it helps yet. <b>Keep it</b>'}`;
      // it can only stand at the nose of a Packer that has something to pack: say what is missing
      if (P?.length && !P.some(p => s.st.per.get(p.id)?.by)) return `<b>${M.n}.</b> First feed the <b>Packer</b>`;
      if (P?.length && this.noSpot === q.id) return `<b>${M.n}.</b> Make room at the <b>Packer’s nose</b>`;
      return `<b>${M.n}.</b> ${tells(q)}`;
    }
    const dry = f.on().find(q => arrow(q.k) && !halted(q) && !s.st.per.get(q.id)?.by); if (dry && this.t % 12 < 7) return `The <b>${MACHINES[dry.k].n}</b> gets nothing. ${MACHINES[dry.k].roll ? 'It wants crates' : this.place(dry).best ? 'Put its hole by a Press' : 'It helps nowhere yet: leave it'}`;
    const late = f.on().find(q => arrow(q.k) && !halted(q) && s.st.per.get(q.id)?.pass < .8); if (late && this.t % 14 < 5) return `Too slow: put Bellows beside the <b>${MACHINES[late.k].n}</b>`;
    const alone = this.first && !s.boss && !s.st.full && f.on().find(q => helps(q.k) && !s.st.per.get(q.id)?.by);
    if (alone && f.on().some(q => makes(q.k))) return `Put the <b>${MACHINES[alone.k].n}</b> right next to a Press`;
    if (this.first && s.wave === 1 && s.t < 14 && f.on().length === 1 && this.isShort()) return `You make <b>${s.st.total}</b> a second. They need more`;
    if (s.phase === 'wave' && s.rushOn() && !s.cool && !s.rushing && s.st.total) {
      if (!S.seen.mill_rush && s.foes.some(q => q.y < 9)) return 'Hold <b>Rush</b>. When it turns gold, let go';
      if (this.refill > 0) return 'Hold <b>Rush</b> to fill the belt again';
    }
    if (s.fired().hands === 'shot' && s.phase === 'wave' && !s.night && !(this.few > 7)) { this.few = (this.few || 0) + this.dt; return 'Too few gunners: the rest waits <b>for the Rush</b>'; }
    if (this.fill > 0) return 'Fill <b>every square</b>: that is a star';
    return '';
  }
  // Before Go: did the last move make the floor too weak for the next wave, when it was not? Then it says so, until it is right again.
  weigh() {
    const s = this.s, n = shown; if (s.phase !== 'plan' || !s.L.lines) { this.worse = this.ed = null; return; }
    if (this.ed === s.edits || this.v.hand.held) return; const t = s.tops(), low = n(t) < n(s.need());
    if (this.ed != null && low && !this.lowWas) this.worse = [n(this.topWas), n(t)]; else if (this.worse) this.worse = low ? [this.worse[0], n(t)] : null;
    if (!low) this.topWas = t; this.lowWas = low; this.ed = s.edits;
  }
  // Did this move make the floor too weak for those who are coming? Then there is nothing to cheer about.
  worsened() { const s = this.s; return s.L.lines && s.short() && s.tops() < (this.v.topAt ?? 0) - .05; }
  isShort() { return this.s.short(); }
  // Is there a free place for a machine that stands on a padlock?
  movable(p) { const f = this.s.floor, sig = p.id + '/' + this.s.edits; if (sig !== this.msig) { this.msig = sig; this.mcan = places(f, p).length > 0; } return this.mcan; }
  // Where the drawn hand points: the first machine, the first neighbour, and the last piece if it takes long.
  find() {
    const s = this.s, f = s.floor;
    if (this.bot || s.over || this.v.hand.id !== null) return null;
    // time to think first; whoever has waited for the hand once gets the next step sooner
    const on = this.next(); if (on && this.idle > (this.led ? 1.2 : 5)) { this.led = 1; return on; } if (on && this.led) return null;
    const two = this.pair(); if (two && this.idle > .8) return { p: two.p, c: cellsOf(two.q), x: two.q.x, y: two.q.y, r: two.q.r, join: 1 };
    const arr = this.arrowLesson(); if (arr) return arr;
    if (!this.first) return null;
    if (s.phase === 'wait') {
      const p = f.inTray()[0];
      return p && this.t > 1.7 && { p, c: cellsOf(p), x: 1, y: 1, r: p.r };
    }
    if (f.inTray().length && this.idle > (this.helping ? .8 : s.last ? 6 : 8)) {
      // stuck: show the first move of the shortest way to get it in
      const sig = f.p.map(p => [p.id, p.at, p.x, p.y].join()).join(';');
      if (sig !== this.sig) { this.sig = sig; this.way = solve(f, new Rng(7)); }
      const q = this.way?.[0], p = q && f.get(q.id);
      this.helping = true; // whoever has waited once does not have to wait again for the next step
      if (p) return { p, c: ways(p)[q.r], x: q.x, y: q.y, r: q.r, turn: q.r !== p.r };
    }
    // The first time that turning is worth something: the hand taps, and the outline shows how it would lie.
    const n = this.new;
    if (!this.hasTurned && !s.last && s.wave > 1 && n?.at === 'tray' && this.idle > .6 && ways(n).length > 1) {
      const sig = 't' + n.id + f.on().map(p => [p.id, p.x, p.y].join()).join(';');
      if (sig !== this.tsig) { this.tsig = sig; this.turnTo = this.better(n); }
      if (this.turnTo && this.turnTo.r !== n.r) return { p: n, ...this.turnTo, turn: true, lesson: true };
    }
    if (this.hasTurned && this.turnTo && n?.at === 'tray' && n.r === this.turnTo.r && s.wave > 1) return { p: n, ...this.turnTo }; // and now over there
    if (this.told || s.wave > 1) return null;
    const p = f.p.find(q => q.k === 'bellows' && (q.at === 'tray' || !s.st.per.get(q.id)?.by)), m = f.on().find(q => makes(q.k));
    if (!p || !m || this.idle < 1.2) return null;
    let b = null; const g = f.clone(), c = g.get(p.id);
    for (const q of places(g, c)) {
      if (q.r !== p.r) continue; Object.assign(c, { at: 'floor', ...q });
      const v = g.stats().links.length + g.gaps().length * -.1;
      if (v > .3 && (!b || v > b.v)) b = { v, ...q };
    }
    return b && { p, c: ways(p)[b.r], x: b.x, y: b.y, r: b.r };
  }
  // The first machine of each sort with an arrow: where it would have something to do, and which way round. Only where it does
  // some good and no harm (lesson() in js/sim/mill_reach.js); if there is no such place yet, it says so and points nowhere.
  arrowLesson() {
    const s = this.s, f = s.floor, again = (S.seen.mill_lost || 0) > 1, p = s.L.lines && f.p.find(q => arrow(q.k) && (!S.seen['mill_' + q.k] || (again && q.k === 'packer')) && (q.at === 'tray' || !s.st.per.get(q.id)?.by)); if (!p || this.idle < 1.1) return null;
    const { best: b, some } = this.place(p); this.notYet = some && !b ? p.id : null; this.noSpot = b ? null : p.id;
    return b && { p, c: ways(p)[b.r], x: b.x, y: b.y, r: b.r, turn: b.r !== p.r, line: 1 };
  }
  // Where p, a machine with an arrow, does some good and no harm: { best, some }, found out once for every floor.
  place(p) {
    const s = this.s, f = s.floor, slip = s.slideT < 12, sig = p.id + '.' + p.r + slip + s.phase + s.wave + (s.foes.some(q => q.a) ? 'a' : '') + f.on().map(q => [q.id, q.x, q.y, q.r].join()).join(';');
    const known = (this.spots ||= new Map()).get(p.id); if (known?.sig === sig) return known.at;
    // those of this wave, or, when nobody is here who makes it worth while, those of the next
    const at = lesson(s, p, [f.ask, s.phase === 'wave' && s.next && s.census([], s.next)].filter(Boolean)); this.spots.set(p.id, { sig, at }); return at;
  }
  // Would another way round do more? Then where, and how it lies there.
  better(p) {
    const g = this.s.floor.clone(), q = g.get(p.id), now = gainOf(g, q, p.r);
    let b = null, bs = now + .4;
    for (const c of places(g, q)) {
      if (c.r === p.r) continue;
      Object.assign(q, { at: 'floor', ...c }); const v = g.rate();
      q.at = 'tray'; if (v > bs) { bs = v; b = { c: ways(p)[c.r], ...c }; }
    }
    return b;
  }
  spot() { return this.goal; }
  // Is anybody in armour here, on the way or in the next wave?
  tin() { const s = this.s; return [...s.foes, ...(s.phase === 'wave' ? s.queue : []), ...(s.next || [])].some(q => q.k === 'tin'); }
  // What the small button says: the number that the card promised, as long as the floor is on the way there, or that more can be done.
  how() {
    const s = this.s; if (this.bot || this.first || s.phase !== 'plan' || s.over || s.offer || this.seek) return '';
    const on = this.next(); if (on) return !this.led && s.tops() < this.best * .97 ? `How to hit ${shown(this.best)}${on.left > 1 ? `<small> in ${on.left} moves</small>` : ''}` : '';
    return s.L.lines && (s.short() || (this.way && !this.there() && s.tops() < this.best * .9)) && this.none !== s.laid ? 'How to hit more' : '';
  }
  // A tap on it: the hand comes at once. Whoever has gone another way gets a new one from where the floor is now, found bit by bit.
  call() { if (this.next()) this.v.after(0, () => this.lead()); else this.seek = reach(this.s, { do: { any: 1 } }); }
  lead() { this.led = 1; this.idle = 9; this.ft = 0; }
  look() {
    const t = performance.now(), s = this.s; let q; if (s.phase !== 'plan') { this.seek = null; return; }
    do q = this.seek.next(); while (!q.done && performance.now() - t < 4); if (!q.done) return;
    const r = q.value; this.seek = null; if (r.laid !== s.laid) { this.seek = reach(s, { do: { any: 1 } }); return; } // the floor was changed in the meantime
    if (r.way.length && Math.min(...r.sorts.map(t => t.to)) > s.tops() * 1.03) { this.follow(r); this.lead(); } else { this.none = s.laid; this.way = null; if (!this.lost) this.once('how', 'No better way in four moves', 4); } this.lost = 0;
  }
  // The way that the number on the card came from (js/sim/mill_reach.js). Whoever knows better goes another way, and then it is forgotten.
  follow(r) {
    const falls = r?.sorts.length && Math.min(...r.sorts.map(t => t.to)) < .97 * Math.min(...r.sorts.map(t => t.from)); // better for the wave, but the number at the top would go down: nobody would follow a hand there
    this.way = r?.way.length && !falls ? r.way : null; this.start = lies(this.s.floor); this.best = r && (r.sorts.length ? Math.min(...r.sorts.map(t => t.to)) : r.v); this.led = 0;
  }
  // Is the floor where the way ends?
  there() { return lies(this.s.floor) === this.way.at(-1).lies; }
  // The hand was called, and then something went somewhere else: it finds a new way from there, so that it still ends at the number it names.
  again() {
    if (!this.led || !this.way || this.seek || this.s.phase !== 'plan' || this.v.hand.held || this.next() || this.there()) return;
    this.lost = 1; this.led = 0; this.seek = reach(this.s, { do: { any: 1 } });
  }
  next() {
    const s = this.s, W = this.way; if (!W || s.phase !== 'plan') return null; const now = lies(s.floor), i = now === this.start ? 0 : W.findIndex(w => w.lies === now) + 1; if ((!i && now !== this.start) || i >= W.length) return null;
    const w = W[i], p = s.floor.p.find(p => p.k === w.k && p.lv === w.lv && (w.from.at === 'tray' ? p.at === 'tray' : p.at === 'floor' && p.x === w.from.x && p.y === w.from.y));
    if (!p) return null; const twin = w.join && s.floor.p.find(q => q !== p && q.at === 'floor' && q.x === w.x && q.y === w.y), c = twin ? cellsOf(twin) : ways(p)[w.r]; // onto the twin itself, however that one lies
    return { p, c, x: w.x, y: w.y, r: w.r, turn: p.r !== w.r, way: 1, join: w.join, push: w.push, left: W.slice(i).reduce((a, q, j) => a + 1 + (j ? q.taps : w.join ? 0 : taps(p, w.r)), 0) };
  }

  update(dt) {
    const v = this.v, s = this.s; if (v.paused || v.choosing) dt = 0;
    this.t += dt; this.idle += dt; this.dt = dt;
    if (this.line && (this.line.t -= dt) <= 0) this.line = null;
    if (this.harm && ((this.harm.t -= dt) <= 0 || this.harm.lies !== lies(s.floor))) this.harm = null;
    if (this.refill > 0) this.refill -= dt;
    if (this.fill > 0 && !this.line) this.fill -= dt;
    if (this.seek) this.look(); else this.again(); this.weigh(); const text = this.now();
    if (text !== this.text) {
      this.text = text; v.h.hint(text); const e = v.h.he;
      if (e) { // one line, whatever the width of the phone
        e.classList.add('ml'); e.style.fontSize = ''; const k = e.clientWidth / e.scrollWidth;
        if (text && k < 1) e.style.fontSize = Math.floor(138 * k) / 10 + 'px';
      }
    }
    if ((this.ft = (this.ft || 0) - dt) <= 0) { this.ft = .3; this.goal = this.find(); }
    const g = this.goal, show = g && v.hand.id === null && !v.choosing && !v.paused && !s.over;
    if (!show) {
      if (this.he) { this.he.remove(); this.he = null; }
      return;
    }
    if (!this.he) {
      this.he = el('div', 'hand live', HAND); root.append(this.he);
      this.ht = 0;
    }
    this.ht += dt;
    const m = v.onScreen(g.p), a = v.hold(g.p), k = this.ht % 2.1, u = g.turn ? 0 : Math.min(1, Math.max(0, (k - .45) / .85)), e = u * u * (3 - 2 * u), t = v.toPx(g.x + g.c.w / 2, g.y + g.c.h / 2, .2), b = { x: t.x + a.x - m.x, y: t.y + a.y - m.y }, press = g.turn ? (k % .7 < .2 ? .84 : 1) : k > .3 && k < 1.6 ? .88 : 1;
    this.he.style.transform = `translate(${a.x + (b.x - a.x) * e}px,${a.y + (b.y - a.y) * e}px) scale(${press})`;
    this.he.style.opacity = k > 1.9 ? 0 : 1;
  }
}
