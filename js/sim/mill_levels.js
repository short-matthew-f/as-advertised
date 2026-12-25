// The five levels of the Mill. Each has one rule of its own (the twist) and switches on only what belongs to it, so that new things
// arrive one at a time. Everything after the first level is fixed: the same waves whatever you build, so that a good floor is worth having.
//   merge: two alike join into the next size · pairs: cards bring two of everything · grow: a bigger floor may be on offer · swell: after these waves it grows by itself
//   makes, helps, team: what may be on the cards · finale: how much health he has left when the last machine comes
//   gauge: how much of the horde's strength, and of the boss's, the guns themselves have to deal with (see needs() in mill.js)
// The first wave is a short one: there is little to decide yet, and something comes down the hook early in it.
// A wave: h is what one small husk takes, L says who comes: [kind, how many, from second, how they walk].
// flow: so many a second for so long. The rows get wider as there are more of them.
const flow = (k, rate, secs, at = 0, o = {}) => {
  const cols = Math.max(3, Math.min(7, Math.round(rate * 2)));
  return [k, Math.round(rate * secs), at, { cols, gap: cols / rate, wide: Math.min(.92, 5.2 / cols), ...o }];
};
const G = (rate, secs, at, o) => flow('grunt', rate, secs, at, o), R = (rate, secs, at, o) => flow('runner', rate, secs, at, o), S = (rate, secs, at, o) => flow('shield', rate, secs, at, o);
const T = (rate, secs, at, o) => flow('tin', rate, secs, at, o), P = (rate, secs, at, o) => flow('paper', rate, secs, at, o); // armour, paper crowds
const B = (n, at, gap = 4, o) => ['brute', n, at, { cols: n > 3 ? 2 : 1, gap, wide: 2.4, ...o }], BOSS = (hp, a) => ['boss', 1, 0, { hp, a }];

export const LEVELS = {
  first: { w: 4, h: 4, gauge: [1, 1], start: ['press'], crew: { gunner: 3 }, makes: ['press'], helps: ['bellows', 'stamp', 'grease'] },
  // Two for One: a floor that never grows, and two of everything. Whoever does not join them runs out of squares.
  pairs: {
    w: 4, h: 4, merge: 1, pairs: 1, start: ['press', 'press'], crew: { gunner: 4 },
    makes: ['press'], helps: ['bellows', 'stamp', 'grease'], finale: .45, keep: 90, gauge: [.5, 1.2],
    gifts: { 1: [6, 'grease'], 4: [9, 'grease'] },
    waves: [
      { h: 1.6, L: [G(2.4, 15)] },
      { h: 3.2, L: [G(2.4, 29), R(1.2, 12, 12)] },
      { h: 6, L: [G(2.6, 30), B(3, 5, 7)] },
      { h: 11, L: [R(4, 26), G(1.6, 24, 6)] },
      { h: 14, L: [G(3, 30), B(5, 4, 5), R(3, 8, 20)] },
      { h: 14, L: [BOSS(345), G(2.7, 66, 1), R(2.2, 9, 9), R(3, 9, 22), R(3, 9, 36)] },
    ],
  },
  // A/B Test: the left half of the floor arms the left end of the wall, the right half the right, and they do not come evenly.
  ab: {
    w: 6, h: 4, merge: 1, halves: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'fletcher'], helps: ['bellows', 'stamp', 'grease'], team: ['archer'], finale: .45, keep: 90, gauge: [.5, 1],
    gifts: { 1: [5, 'bellows'], 2: [[6, 'press'], [18, 'grease']], 3: [[6, 'grease'], [18, 'press']], 4: [[6, 'bellows'], [18, 'grease']], 5: [[6, 'stamp'], [18, 'grease']] },
    waves: [
      { h: 2.6, L: [G(2.2, 16)] },
      { h: 4.5, L: [G(2, 28, 0, { side: -1, cols: 3, gap: 1.5 }), G(.6, 28, 0, { side: 1, cols: 1, gap: 1.8 })] },
      { h: 6.5, L: [G(1.8, 28, 0, { side: 1, cols: 3, gap: 1.6 }), S(.6, 20, 4, { side: 1, cols: 2, gap: 3 }), G(.5, 28, 0, { side: -1, cols: 1, gap: 2 })] },
      { h: 9, L: [R(3, 14, 0, { side: -1, cols: 3, gap: 1 }), R(3, 14, 15, { side: 1, cols: 3, gap: 1 }), G(1, 28)] },
      { h: 8.7, L: [G(2.4, 30), B(3, 4, 6, { side: 1 }), B(2, 14, 6, { side: -1 }), S(.6, 14, 10)] },
      { h: 8.1, L: [BOSS(240), G(1.2, 60, 1), R(2.4, 14, 8, { side: 1, cols: 3, gap: 1.2 }), R(2.4, 14, 26, { side: -1, cols: 3, gap: 1.2 }), R(2.4, 14, 44, { side: 1, cols: 3, gap: 1.2 })] },
    ],
  },
  // Infinite Scroll: every so often the whole floor slides down one row. What sticks out at the bottom lands in the tray.
  scroll: {
    w: 5, h: 5, merge: 1, scroll: 15, start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'oven'], helps: ['bellows', 'stamp', 'grease'], team: ['baker'], night: .55, keep: 90, dark: [R(5, 40), S(2, 36, 3), B(6, 5, 6)], gauge: [.4, .5],
    gifts: { 1: [5, 'bellows'], 2: [9, 'press'], 3: [9, 'stamp'], 4: [9, 'grease'], 5: [9, 'press'] },
    waves: [
      { h: 3.4, L: [G(2.2, 17)] },
      { h: 6.5, L: [G(2, 30), R(1.4, 18, 8)] },
      { h: 9.5, L: [G(2.2, 30), S(.8, 20, 6)] },
      { h: 14.4, L: [R(4, 28), G(1.4, 30), B(3, 6, 8)] },
      { h: 19.8, L: [G(2.8, 32), S(1.1, 22, 5), B(5, 5, 5)] },
      { h: 20, L: [BOSS(480), G(2.2, 100, 1), R(2.4, 80, 14)] },
    ],
  },
  // Comments Section: they write, and what they write lands on your floor. Swipe it off and it goes back to them.
  junk: {
    w: 5, h: 4, merge: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 }, junk: { every: [13, 11, 9, 8, 7, 9], most: 3 }, swell: [2, 4],
    makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'furnace', 'grease'], team: ['archer', 'baker'], night: .5, keep: 90, dark: [R(5, 40), S(2, 36, 3), B(6, 5, 6)], gauge: [.25, .1],
    gifts: { 1: [5, 'bellows'], 2: [9, 'press'], 3: [[7, 'press'], [18, 'bellows']], 4: [[7, 'stamp'], [18, 'grease']], 5: [[7, 'press'], [18, 'grease']] },
    waves: [
      { h: 4.2, L: [G(2.2, 17)] },
      { h: 9.6, L: [G(1.8, 30), S(.8, 18, 8)] },
      { h: 20, L: [G(2, 30), R(2, 20, 6)] },
      { h: 32.5, L: [G(1.6, 30), S(1, 20, 4), B(4, 5, 6)] },
      { h: 48, L: [R(4.5, 30), G(1.4, 32), B(4, 6, 5)] },
      { h: 36.5, L: [BOSS(480), G(2.2, 100, 1), S(1.2, 60, 14), R(2, 60, 30)] },
    ],
  },
};
// Without a twist and past the first sea (endless, daily, the finale): everything is on, and the waves are drawn, not written.
export const OPEN = {
  all: 1, w: 4, h: 4, merge: 1, grow: 1, drum: 1, keep: 90, gauge: [.5, 1], start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
  makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'furnace', 'grease'], team: ['archer', 'baker'],
};
// ---------- the second edition: lines and armour ----------
// lines: machines with an arrow, armour, crowds, and a forecast that counts what is really done to who is coming. Levels one and two
// stay as they are. a: the bite that armour takes out of every hit in that wave.
// kind: after a loss everybody there takes so much less, and so does their armour, up to three times over.
// until: the first ones in armour wait for this machine to have something to do.
export const SECOND = {
  // A/B Test: two versions of the same horde. A wears armour, B is a crowd of paper. The Packer comes down the hook before the first A.
  ab: {
    w: 6, h: 4, merge: 1, lines: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'fletcher'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer'], team: ['archer'], finale: .45, keep: 90, gauge: [.9, 1.6], kind: .85,
    gifts: { 1: [5, 'bellows'], 2: [[4, 'press'], [11, 'packer']], 3: [[8, 'grease'], [20, 'press']], 4: [[8, 'bellows'], [20, 'grease']], 5: [[6, 'stamp'], [18, 'grease']] },
    waves: [
      { h: 2.6, L: [G(2.2, 16)] },
      { h: 3.2, a: 1.5, until: 'packer', L: [P(6, 20), T(.6, 6, 21)] },
      { h: 5.5, a: 2, L: [T(1.2, 26)] },
      { h: 16.2, a: 4, L: [P(7, 19), T(1.1, 17, 21)] },
      { h: 25.7, a: 5, L: [T(1.2, 17), P(7, 18, 19), T(1.2, 9, 38)] },
      { h: 14.8, a: 6, L: [BOSS(68, 3), T(1, 18, 2), P(6.5, 18, 22), T(1, 18, 42), P(6.5, 18, 62)] },
    ],
  },
  scroll: {
    w: 5, h: 5, merge: 1, lines: 1, scroll: 15, start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'oven'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln'], team: ['baker'], night: .87, gun: .4, dusk: 24, keep: 90, dark: [P(6, 30), T(1, 30, 3), B(5, 5, 6)], gauge: [.7, .9],
    gifts: { 1: [5, 'packer'], 2: [[5, 'kiln'], [18, 'press']], 3: [9, 'stamp'], 4: [9, 'press'], 5: [9, 'press'] },
    waves: [
      { h: 3.4, L: [G(2.2, 17)] },
      { h: 2.8, a: 1.5, until: 'kiln', L: [P(6, 14), T(.6, 10, 15), P(6, 10, 27)] },
      { h: 7.2, a: 2.5, L: [P(6, 17), T(1, 16, 19)] },
      { h: 13, a: 4, L: [T(1.1, 17), P(7, 17, 20)] },
      { h: 13, a: 5.5, L: [P(7, 16), T(1.2, 16, 18), B(3, 36, 3)] },
      { h: 12.8, a: 6, L: [BOSS(220, 3), T(1, 20, 2), P(6, 20, 24), T(1, 20, 46), P(6, 20, 68)] },
    ],
  },
  junk: {
    w: 5, h: 4, merge: 1, lines: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 }, junk: { every: [13, 11, 9, 8, 7, 9], most: 3 }, swell: [2, 4],
    makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln'], team: ['archer', 'baker'], night: .78, gun: .4, dusk: 24, keep: 90, dark: [P(6, 30), T(1, 30, 3), B(5, 5, 6)], gauge: [.5, .4],
    gifts: { 1: [5, 'packer'], 2: [9, 'press'], 3: [[7, 'kiln'], [18, 'press']], 4: [[7, 'stamp'], [18, 'press']], 5: [[7, 'press'], [18, 'grease']] },
    waves: [
      { h: 4.2, L: [G(2.2, 17)] },
      { h: 3.2, a: 1.5, L: [P(6, 17), T(.9, 16, 19)] },
      { h: 6.3, a: 2.5, L: [T(1.1, 17), P(6, 16, 20)] },
      { h: 18.9, a: 4, L: [P(7, 17), T(1.1, 16, 19), B(2, 37, 4)] },
      { h: 35, a: 5.5, L: [T(1.2, 17), P(7.5, 17, 20)] },
      { h: 26, a: 6, L: [BOSS(130, 3), P(6, 20, 2), T(1, 20, 24), P(6, 20, 46), T(1, 20, 68)] },
    ],
  },
};
export const OPEN2 = {
  all: 1, w: 4, h: 4, merge: 1, grow: 1, drum: 1, lines: 1, keep: 90, gauge: [.8, 1.3], start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
  makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln'], team: ['archer', 'baker'],
};
// Drawn waves of the second edition: armour, crowds, or one after the other, and never the same sort twice running.
const FORM2 = {
  a: [() => [T(1.2, 28)], () => [T(1, 28), B(2, 8, 9)], () => [T(1.5, 14), G(1.6, 12, 16)]],
  p: [() => [P(6, 28)], () => [P(7, 15), S(.8, 14, 14)], () => [P(4, 28), R(1.6, 20, 6)]],
  ap: [() => [T(1.2, 16), P(7, 15, 18)]], pa: [() => [P(7, 16), T(1.2, 15, 18)]],
};
const FORM = [
  () => [G(2, 28), R(1.4, 16, 8)], () => [G(2, 28), S(.8, 18, 6)], () => [R(3.6, 26), G(1.2, 28)], () => [G(1.6, 28), B(3, 6, 7)],
  () => [S(1.5, 24), R(1.8, 18, 6)], () => [G(2.6, 30), B(4, 5, 5)], () => [R(2.6, 26), S(1, 20, 5), B(2, 8, 9)],
];
// How much a small husk takes in wave i. Quickly at first, as the floor fills up, then steadily: an endless run ends when the floor
// is full and joined up and they still get tougher.
const tough = i => 2.2 * 1.4 ** Math.min(i, 5) * 1.33 ** Math.max(0, i - 5);
const form = (r, i) => {
  // which sort it opens with goes back and forth, and every other wave or so it turns round in the middle
  const k = i & 1 ? 'a' : 'p'; return r.pick(FORM2[r.n() < .6 ? (k === 'a' ? 'ap' : 'pa') : k])();
};
export function drawn2(r, i, o) {
  const h = tough(i) * o.k * (o.endless ? 1 : .8), a = 9 * (1 - .76 ** i) * 1.14 ** Math.max(0, i - 5); // sharper machines must not outgrow it
  if (!i) return { h, L: [G(2.2, 17)] };
  const boss = o.endless ? i % 5 === 4 : i === o.n - 1;
  return { h: h * (boss ? .8 : 1), a, boss: boss && o.endless ? ((o.boss ?? 0) + (i - 4) / 5) % 5 : undefined, L: boss ? [BOSS(105, a / 2), T(1, 18, 2), P(6, 16, 22), T(1, 18, 42), P(6, 16, 64)] : form(r, i) };
}
export function drawn(r, i, o) {
  if (!i) return { h: tough(0) * o.k, L: [G(2.2, 17)] };
  // endless: one of the five every fifth wave. A day: he comes last
  const boss = o.endless ? i % 5 === 4 : i === o.n - 1;
  return { h: tough(i) * o.k * (boss ? .8 : 1), boss: boss && o.endless ? ((o.boss ?? 0) + (i - 4) / 5) % 5 : undefined, L: boss ? [BOSS(300), G(1.8, 70, 1), R(1.8, 40, 14)] : r.pick(FORM)() };
}
