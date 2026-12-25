// The five levels of the Mill. Each has one rule of its own (the twist) and switches on only what belongs to it, so that new things
// arrive one at a time. Everything after the first level is fixed: the same waves whatever you build, so that a good floor is worth having.
//   merge: two alike join into the next size · pairs: cards bring two of everything · grow: a bigger floor may be on offer · swell: after these waves it grows by itself
//   makes, helps, team: what may be on the cards · finale: how much health he has left when the last machine comes
//   lines: machines with an arrow, armour, crowds, and a forecast that counts what is really done to who is coming. arrows: which of them
//   night, gun, dusk: see mill_night.js. deep: how much tougher the ones of the night are than those of the day. dim: how much of the need by day it really takes at night, when the belt feeds the gun and the floor is filled again (devtools/mill/green.mjs) · kind: after a loss everybody there takes so much less, and so does their armour, up to three times over
//   soft: how hard they knock from wave three on, all but the boss. Where some get through in every other wave, it must not be the end
//   expects: what a floor does to the boss each second, by the time the last cards are dealt. If yours does more he is bigger, but only by the
//   0.45th power of it (see girth() in mill.js): he does not melt so soon, and a better floor is through with him clearly sooner (devtools/mill/pays.mjs)
//   mop: the last few of a wave run, so that nobody has to wait for them
//   gauge: how much of the horde's strength, and of the boss's, the guns themselves have to deal with (see need() in mill.js)
// The first wave is a short one: there is little to decide yet, and something comes down the hook early in it.
// A machine with an arrow comes after a second Press: with only one it would take in all that there is, and the floor would do less than before.
// A wave: h is what one small husk takes, a the bite that armour takes out of every hit, L says who comes: [kind, how many, from second,
// how they walk]. until: the first ones in armour wait for this machine to have something to do.
// flow: so many a second for so long. The rows get wider as there are more of them.
const flow = (k, rate, secs, at = 0, o = {}) => {
  const cols = Math.max(3, Math.min(7, Math.round(rate * 2)));
  return [k, Math.round(rate * secs), at, { cols, gap: cols / rate, wide: Math.min(.92, 5.2 / cols), ...o }];
};
const G = (rate, secs, at, o) => flow('grunt', rate, secs, at, o), R = (rate, secs, at, o) => flow('runner', rate, secs, at, o), S = (rate, secs, at, o) => flow('shield', rate, secs, at, o);
const T = (rate, secs, at, o) => flow('tin', rate, secs, at, o), P = (rate, secs, at, o) => flow('paper', rate, secs, at, o); // armour, paper crowds
// A handful in armour that runs. They are the ones to keep a Rush for: in most wins some of them get as far as the wall.
const Q = (n, at, sp = 1.8) => ['tin', n, at, { cols: 3, gap: .9, wide: .5, sp }];
// One scare: a handful that runs for the wall, as strong as it takes to get close to it, whatever the floor is worth (dash() in mill.js).
const D = (n, at) => ['runner', n, at, { cols: n, wide: 1.1, neat: 1, sp: 2.2, dash: n }];
const B = (n, at, gap = 4, o) => ['brute', n, at, { cols: n > 3 ? 2 : 1, gap, wide: 2.4, ...o }], BOSS = (hp, a) => ['boss', 1, 0, { hp, a }];

export const LEVELS = {
  first: { w: 4, h: 4, gauge: [1, 1], start: ['press'], crew: { gunner: 3 }, makes: ['press'], helps: ['bellows', 'stamp', 'grease'] },
  // Two for One: a floor that never grows, and two of everything. Whoever does not join them runs out of squares.
  pairs: {
    w: 4, h: 4, merge: 1, pairs: 1, start: ['press', 'press'], crew: { gunner: 4 },
    makes: ['press'], helps: ['bellows', 'stamp', 'grease'], finale: .45, keep: 90, mop: 8, gauge: [.5, 1.2],
    gifts: { 1: [6, 'grease'], 4: [9, 'grease'] },
    waves: [
      { h: 1.6, L: [G(2.4, 15)] },
      { h: 3.2, L: [G(2.4, 29), R(1.2, 12, 12)] },
      { h: 6, L: [G(2.6, 30), B(3, 5, 7), D(4, 24)] },
      { h: 11, L: [R(4, 26), G(1.6, 24, 6)] },
      { h: 14, L: [G(3, 30), B(5, 4, 5), R(3, 8, 20)] },
      { h: 14, L: [BOSS(345), G(2.7, 66, 1), R(2.2, 9, 9), R(3, 9, 22), R(3, 9, 36)] },
    ],
  },
  // A/B Test: two versions of the same horde. A wears armour, B is a crowd of paper. The Packer comes down the hook before the first A.
  ab: {
    w: 6, h: 4, merge: 1, lines: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'fletcher'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer'], team: ['archer'], finale: .45, expects: 20, keep: 80, soft: .4, gauge: [.9, 1.2], kind: .85,
    gifts: { 1: [5, 'bellows'], 2: [[4, 'press'], [17, 'packer']], 3: [[8, 'grease'], [20, 'press']], 4: [[8, 'bellows'], [20, 'grease']], 5: [[6, 'stamp'], [18, 'grease']] },
    waves: [
      { h: 2.6, L: [G(2.2, 16)] },
      { h: 3.2, a: .5, until: 'packer', L: [P(6, 20), T(.6, 6, 21)] },
      { h: 15.5, a: .6, L: [T(1.2, 26)] }, // the test on the way: tougher than the next one, but in thin armour. In half of all games somebody gets to the wall
      { h: 12.5, a: 4, L: [P(7, 19), T(1.1, 17, 21), Q(4, 34)] },
      { h: 13, a: 5, L: [T(1.2, 17), Q(5, 8), P(7, 18, 19), T(1.2, 9, 38), Q(5, 46)] },
      { h: 11.2, a: 6, L: [BOSS(77, 3), T(1, 18, 2), P(6.5, 18, 22), T(1, 18, 42), P(6.5, 18, 62), Q(5, 14), Q(6, 40), Q(6, 60)] },
    ],
  },
  // Infinite Scroll: now and then the whole floor slides down one row. What sticks out at the bottom lands in the tray, and one tap
  // puts it back where it still fits. And the Furnace. scroll: at which seconds of each wave. At most twice in one, and never within
  // ten seconds of the moment when armour comes: two things at once was one too many.
  scroll: {
    w: 5, h: 5, merge: 1, lines: 1, scroll: [[10], [27], [7, 32], [32], [7], [30, 76]], start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
    makes: ['press', 'fletcher'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln'], team: ['archer'], finale: .6, expects: 18, keep: 80, soft: .3, gauge: [.9, 1.2], kind: .85,
    gifts: { 1: [5, 'stamp'], 2: [[4, 'press'], [17, 'kiln']], 3: [[5, 'grease'], [19, 'packer']], 4: [[9, 'press'], [20, 'bellows']], 5: [[17, 'press'], [28, 'grease']] },
    waves: [
      { h: 2.6, L: [G(2.2, 17)] },
      { h: 2.8, a: .5, until: 'kiln', L: [P(6, 14), T(.6, 10, 15), P(6, 10, 27)] },
      { h: 24, a: .7, L: [P(6, 17), T(1, 16, 19)] }, // the test on the way
      { h: 7.2, a: 4, L: [T(1.1, 17), Q(6, 12, 2.1), P(7, 17, 20)] },
      { h: 7, a: 5.2, L: [P(7, 16), T(1.2, 16, 18), Q(5, 20, 3), Q(5, 34, 3)] },
      { h: 8.5, a: 5, L: [BOSS(108, 3), T(1, 20, 2), P(6, 20, 24), T(1, 20, 46), P(6, 20, 68), Q(6, 14, 3)] },
    ],
  },
  // Comments Section: they write, and what they write lands on your floor. Swipe it off and it goes back to them. Everything is on.
  junk: {
    w: 5, h: 4, merge: 1, lines: 1, start: ['press', 'press', 'bellows'], crew: { gunner: 4 }, junk: { every: [13, 11, 9, 8, 7, 9], most: 3 }, swell: [2, 4],
    makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln', 'cooper'], team: ['archer', 'baker'], night: .6, gun: .65, dim: .6, deep: 2, dusk: 80, keep: 80, soft: .4, dark: [P(6, 30), T(1, 30, 3), B(4, 5, 7)], gauge: [.6, .9], kind: .85,
    gifts: { 1: [5, 'grease'], 2: [[4, 'press'], [15, 'packer']], 3: [[7, 'kiln'], [18, 'press']], 4: [[7, 'cooper'], [18, 'press']], 5: [[7, 'stamp'], [18, 'press']] },
    waves: [
      { h: 4.2, L: [G(2.2, 17)] },
      { h: 3.2, a: 1.5, L: [P(6, 17), T(.9, 16, 19)] },
      { h: 6.3, a: 2.5, L: [T(1.1, 17), P(6, 16, 20)] },
      { h: 19, a: 4, L: [P(7, 17), T(1.1, 16, 19), Q(6, 30), B(2, 37, 4)] },
      { h: 31, a: 5.5, L: [T(1.2, 17), Q(6, 10, 3), P(7.5, 17, 20), Q(6, 34, 3)] },
      { h: 25, a: 6, L: [BOSS(170, 3), P(6, 20, 2), T(1, 20, 22), Q(6, 14, 3), P(6, 20, 44), T(1, 20, 66)] },
    ],
  },
};
// Without a twist and past the first sea (endless, daily, the finale): everything is on, and the waves are drawn, not written.
export const OPEN = {
  all: 1, w: 4, h: 4, merge: 1, grow: 1, drum: 1, lines: 1, keep: 90, gauge: [.9, 1.4], start: ['press', 'press', 'bellows'], crew: { gunner: 4 },
  makes: ['press', 'fletcher', 'oven'], helps: ['bellows', 'stamp', 'grease'], arrows: ['packer', 'kiln', 'cooper'], team: ['archer', 'baker'],
};
// Drawn waves: armour, crowds, or one after the other, and never the same sort twice running.
const FORM = {
  a: [() => [T(1.2, 28)], () => [T(1, 28), B(2, 8, 9)], () => [T(1.5, 14), G(1.6, 12, 16)]],
  p: [() => [P(6, 28)], () => [P(7, 15), S(.8, 14, 14)], () => [P(4, 28), R(1.6, 20, 6)]],
  ap: [() => [T(1.2, 16), P(7, 15, 18)]], pa: [() => [P(7, 16), T(1.2, 15, 18)]],
};
// How much a small husk takes in wave i. Gently at first (whoever does not know the machines yet has to get to know them), then faster: an endless run ends when the floor
// is full and joined up and they still get tougher.
const tough = i => 2 * 1.24 ** Math.min(i, 5) * 1.42 ** Math.max(0, i - 5);
const form = (r, i) => {
  // which sort it opens with goes back and forth, and every other wave or so it turns round in the middle
  const k = i & 1 ? 'a' : 'p'; return r.pick(FORM[r.n() < .6 ? (k === 'a' ? 'ap' : 'pa') : k])();
};
export function drawn(r, i, o) {
  const h = tough(i) * o.k * (o.endless ? .93 : .74), a = 6 * (1 - .85 ** i) * 1.22 ** Math.max(0, i - 5); // sharper machines must not outgrow it
  if (!i) return { h, L: [G(2.2, 17)] };
  const boss = o.endless ? i % 5 === 4 : i === o.n - 1;
  return { h: h * (boss ? .8 : 1), a, boss: boss && o.endless ? ((o.boss ?? 0) + (i - 4) / 5) % 5 : undefined, L: boss ? [BOSS(105, a / 2), T(1, 18, 2), P(6, 16, 22), T(1, 18, 42), P(6, 16, 64)] : form(r, i) };
}
