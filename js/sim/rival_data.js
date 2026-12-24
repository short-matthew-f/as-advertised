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
  drum: { name: 'War drum', text: 'The button fills a third faster, and Charges go further.' },
  lunch: { name: 'Packed lunch', text: 'All of you have a third more health.' },
  boats: { name: 'Word gets round', text: 'Every new square you take brings three more people.' },
  crowbar: { name: 'Crowbar', text: 'Their flag opens sooner. Both flags break faster, yours too.' },
  decoy: { name: 'Cardboard Nobody', text: 'A cut-out of you at the front. They fight it first, and it follows your Charges.' },
  soap: { name: 'Soap', text: 'People you bowl over slide further and get up slower.' },
  shields: { name: 'Shield wall', text: 'Charges hit harder, and nobody is hurt while charging.', need: 1 },
  bombard: { name: 'Bombard', text: 'Shells fall on their biggest one, again and again.', need: 1 },
  ambush: { name: 'Ambush', text: 'Six of you land behind them.', need: 1 },
  banner: { name: 'The banner', text: 'Near you, land turns faster and hits hurt less.', need: 1 },
};
// The line under a missed "lose this many or fewer": what took most of them (#), and the answer to it
export const BLAME = {
  cannon: 'Their cannon took #. Take its square first, then it fires for you.',
  shore: 'The guns on the shore took #. Do not stand still for long.',
  slam: 'Stomps took #. Hold the button and walk out of the red ring.',
  big: 'The big one took #. Charge him again and again: he never gets up.',
  captain: 'The captain took #. Keep your distance until the bar tells you to Charge.',
  arrow: 'Archers took #. Charge them before anybody else.',
  bomb: 'Bombers took #. Charge them back before the fuse runs out.',
  fight: 'Fighting toe to toe took #. Charge first, then step on their square.',
};
export const CAPTAIN = { snooze: 0, coupon: 1, clock: 2, lawyer: 3, reviewer: 4 }; // twist id -> which captain
// Star goals for each place: people lost (as a share of the crew you came with) and seconds. Fitted to what a sharp player
// manages about three times in four with devtools/bench_rival.sh fit=1, so both at once is about half.
export const GOAL = {
  asleep: [.4, 30], snooze: [.42, 43], idle: [.14, 29], sale: [.28, 31], coupon: [.36, 50], afk: [.14, 36], one: [1.3, 84],
  clock: [.6, 68], review: [.45, 50], terms: [.62, 47], lawyer: [1, 66], loot: [.47, 48], elite: [.44, 49], reviewer: [1.7, 95],
};
export const EASE = [.9, .95, .86, .88, .93]; // each captain's island, against a plain one of its tier: their powers do the rest
// the ordinary islands of the last two seas, on top of what their tier gives
export const LATE = { sale: 1.2, afk: 1.3, one: .95, review: 1.4, terms: 1.26, loot: 1.28, elite: 1.26 };
// How hard each tier is. A real campaign brings about 7 + 3.2 per tier people, each hitting for more every sea.
export const HARD = {
  hp: d => K.hp * (d < 1 ? 20 : 29) * (1 + .24 * d), dmg: d => K.dmg * (d < 1 ? 4 : 4.7) * (1 + .18 * d),        // one plain foe
  push: d => 64 + 25 * d,                                           // what a good crowd deals each second, used to size flags and captains
  answer: d => d < 1 ? 1 : 2 + .6 * d,                           // people who come running when you take a square of theirs
  wave: d => K.wave * (2 + .65 * d),                                          // and those who set out for your side every twenty seconds or so
};
// They send what they think they need. Your strength is your people, and those your tents and dojos will add, times what
// each can give and take; USUAL is about what a typical campaign brings to each tier. Below that they come with fewer
// people and a little less in each arm. Both shrink more slowly than you do, so being small never pays.
const USUAL = [13, 15, 32, 35, 38, 56, 58, 59, 99, 101, 106, 128, 136, 154];
// how strongly numbers, strength (more so in the last seas, but less in the loot battle, where
// a tiny crew then won more often than a small one) and the health of the big ones follow
export const FEWER = { n: .55, foe: (d, twist) => d < 10 ? .33 : twist === 'loot' ? .37 : .43, big: .5 };
export function helpers(cells) { // what your buildings add in people: veterans at the start, tents every quarter of a minute
  const k = t => Math.sqrt(cells.reduce((s, c) => s + (c.b?.t === t ? E[c.b.l || 1] : 0), 0));
  return { vets: Math.min(5, Math.round(k('dojo') * 1.5)), tents: Math.min(3, Math.ceil(k('tent') * .45)) };
}
export function odds({ tier, crew = 4, power = 1, crewHp = 1, mine = [] }) {
  if (tier < 1) return 1;
  const h = helpers(mine), people = Math.min(60, crew) + h.vets + h.tents * (tier > 7 ? 6 : 3);
  return Math.max(.3, Math.min(1, people * power ** .6 * crewHp ** .5 / USUAL[Math.min(13, Math.round(tier))]));
}
// How many people start on the other side.
export function foeCount(tier, twist, cap, w = 1) {
  if (twist === 'one') return 1;
  const n = (tier < 1 ? 9 : 7.5 + tier * 2.3) * K.n * w ** FEWER.n;
  if (twist === 'elite') return Math.round(n * .25);
  if (twist === 'idle') return Math.round(44 * w ** FEWER.n);
  return Math.round(Math.min(34 * w ** FEWER.n, n * (cap ? .85 : 1)));
}
// What the offer card promises: the same sum the battle does, from the same options.
export const facing = o => foeCount(o.tier, o.twist, o.cap, odds(o));
export const K = { hp: 1, dmg: 1, ch: 1, boss: 1, cap: 1, n: 1, flag: 1, wave: 1 }; // tuning, benches only
