// Numbers and names for the island battles. No rules here.
export const E = [0, 1, 2.4, 5.5, 12, 26]; // what a building of each level is worth, same table as world.js
// Every kind of foe. hp and dmg multiply a plain one, sp is speed, r is reach for those who shoot.
export const FOE = {
  grunt: { hp: 1, dmg: 1, sp: 2.7 },
  idle: { hp: .9, dmg: 1.7, sp: 2.7 },
  brute: { hp: 1, dmg: 1, sp: 2.4 }, // size does the rest
  shield: { hp: 1.25, dmg: .9, sp: 2.4, shield: 1 },
  archer: { hp: .75, dmg: .8, sp: 2.6, r: 7 },
  bomber: { hp: .9, dmg: 0, sp: 3.1 },
  raider: { hp: .8, dmg: .9, sp: 4 },
  boss: { hp: 1, dmg: 1, sp: 2.3 },
};
// The first tier at which each kind turns up, and how common it is after that.
export const FROM = { brute: 1, shield: 3, archer: 4, raider: 5, bomber: 7 };
export const SHARE = { brute: .16, shield: .2, archer: .16, raider: .1, bomber: .08 };
export const FIRST = { // one line, the first time each is met
  shield: ['Shield bearers', 'Hits bounce off. A Charge breaks them.'],
  archer: ['Archers', 'They keep their distance. Charge them.'],
  raider: ['Raiders', 'They run for your flag. Cut them off.'],
  bomber: ['Bombers', 'Bowl them back before the fuse runs out.'],
};
// Tactics: pick one of three. `need` is the mastery rung that adds it to the pool.
export const TACTICS = {
  drum: { name: 'War drum', text: 'Gathering is a third faster and Charges go further.' },
  lunch: { name: 'Packed lunch', text: 'All of you have a third more health.' },
  boats: { name: 'Word gets round', text: 'Every new square you take brings two more people.' },
  crowbar: { name: 'Crowbar', text: 'Their flag opens one square sooner and breaks faster.' },
  decoy: { name: 'Cardboard Nobody', text: 'A cut-out of you at the front. They fight it first.' },
  soap: { name: 'Soap', text: 'People you bowl over slide further and get up slower.' },
  shields: { name: 'Shield wall', text: 'Charges hit harder, and nobody is hurt while charging.', need: 1 },
  bombard: { name: 'Bombard', text: 'Shells fall on their biggest one, again and again.', need: 1 },
  ambush: { name: 'Ambush', text: 'Six of you land behind them.', need: 1 },
  banner: { name: 'The banner', text: 'Near you, land turns faster and hits hurt less.', need: 1 },
};
export const CAPTAIN = { snooze: 0, coupon: 1, clock: 2, lawyer: 3, reviewer: 4 }; // twist id -> which captain
// Star goals for each place: people lost (as a share of the crew you came with) and seconds. Fitted to what a sharp player
// manages about three times in four with devtools/bench_rival.sh fit=1, so both at once is about half.
export const GOAL = {
  asleep: [.4, 30], snooze: [.4, 40], idle: [.2, 40], sale: [.25, 48], coupon: [.42, 61], afk: [.15, 54], one: [1, 78],
  clock: [.8, 81], review: [.56, 72], terms: [.64, 62], lawyer: [1.2, 72], loot: [.74, 80], elite: [.38, 70], reviewer: [1.9, 140],
};
export const EASE = [.9, .9, .98, .9, .89]; // each captain's island, against a plain one of its tier: their powers do the rest
// the ordinary islands of the last two seas, on top of what their tier gives
export const LATE = { sale: 1.1, afk: 1.15, one: 1.08, review: 1.36, terms: 1.4, loot: 1.38, elite: 1.12 };
// How hard each tier is. A real campaign brings about 7 + 3.2 per tier people, each hitting for more every sea.
export const HARD = {
  hp: d => K.hp * (d < 1 ? 20 : 29) * (1 + .24 * d), dmg: d => K.dmg * (d < 1 ? 4 : 4.7) * (1 + .18 * d),        // one plain foe
  push: d => 64 + 25 * d,                                           // what a good crowd deals each second, used to size flags and captains
  answer: d => d < 1 ? 1 : 2 + .6 * d,                           // people who come running when you take a square of theirs
  wave: d => K.wave * (2 + .65 * d),                                          // and those who set out for your side every twenty seconds or so
};
// They send what they think they need. A crew's strength is its people times what each can give and take; USUAL is about
// what a typical campaign brings to each tier. Below that they come with fewer people and a little less in each arm.
// Both together shrink more slowly than you do (.88 against 1), so a smaller crew never has the better odds.
const USUAL = [8, 9.5, 21, 23, 25, 37, 39, 42, 58, 61, 66, 84, 90, 102];
export const FEWER = { n: .65, foe: .45, big: .7 }; // how strongly numbers, strength and the health of the big ones follow
export function odds(tier, crew, power = 1, hp = 1) {
  const usual = USUAL[Math.max(0, Math.min(13, Math.round(tier)))];
  return tier < 1 ? 1 : Math.max(.4, Math.min(1, Math.min(60, crew) * power ** .6 * hp ** .5 / usual));
}
// How many people start on the other side.
export function foeCount(tier, twist, cap, w = 1) {
  if (twist === 'one') return 1;
  const n = (tier < 1 ? 6 : 7.5 + tier * 2.3) * K.n * w ** FEWER.n;
  if (twist === 'elite') return Math.round(n * .25);
  if (twist === 'idle') return Math.round(44 * w ** FEWER.n);
  return Math.round(Math.min(34 * w ** FEWER.n, n * (cap ? .85 : 1)));
}
export const K = { hp: 1, dmg: 1, ch: 1, boss: 1, cap: 1, n: 1, flag: 1, wave: 1 }; // tuning, benches only
