// Numbers and names for the island battles. No rules here.
export const E = [0, 1, 2.4, 5.5, 12, 26]; // what a building of each level is worth, same table as world.js
// Every kind of foe. hp and dmg multiply a plain one, sp is speed, r is reach for those who shoot.
export const FOE = {
  grunt: { hp: 1, dmg: 1, sp: 2.7 },
  idle: { hp: .5, dmg: .55, sp: 2.7 },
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
  soap: { name: 'Soap', text: 'People you bowl over slide much further. Mind the edge.' },
  shields: { name: 'Shield wall', text: 'Charges hit harder, and nobody is hurt while charging.', need: 1 },
  bombard: { name: 'Bombard', text: 'Shells fall on their biggest one, again and again.', need: 1 },
  ambush: { name: 'Ambush', text: 'Six of you land behind them.', need: 1 },
  banner: { name: 'The banner', text: 'Land flips twice as fast near you.', need: 1 },
};
export const CAPTAIN = { snooze: 0, coupon: 1, clock: 2, lawyer: 3, reviewer: 4 }; // twist id -> which captain
// How hard each tier is. A real campaign brings about 7 + 3.2 per tier people, each hitting for more every sea.
export const HARD = {
  hp: d => 20 * (1 + .24 * d), dmg: d => 4 * (1 + .17 * d),        // one plain foe
  push: d => 64 + 25 * d,                                           // what a good crowd deals each second, used to size flags and captains
  answer: d => d < 1 ? 1 : 2 + .6 * d,                           // people who come running when you take a square of theirs
  wave: d => 1.5 + .5 * d,                                          // and those who set out for your side every twenty seconds or so
};
// How many people start on the other side.
export function foeCount(tier, twist, cap) {
  if (twist === 'one') return 1;
  const n = 6 + tier * 1.9;
  if (twist === 'elite') return Math.round(n * .34);
  if (twist === 'idle') return 44;
  return Math.min(32, Math.round(n * (cap ? 1.05 : 1)));
}
