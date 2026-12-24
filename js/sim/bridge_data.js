// The Bridge: every number and name that is data rather than behaviour.
export const W = 5; // half width of the deck
export const LANE = 3.35; // centre of the outer lanes

// The crowd number is what floods are sized from, so a narrow weapon is rated for a wide flood, not for a tidy line.
// solid = damage per second one person does to a single big thing (jar, gate, boss).
// crowd = the same against a flood. Both are MEASURED with tools/sim_bridge.mjs dps, not guessed: change a weapon, measure again.
// tag = the short name on the counter. does = four words when a jar hands it to you.
export const WEAPONS = {
  pea: { name: 'Pea Shooter', tag: 'Pea', does: 'small, straight, honest', rate: 4, dmg: 1, sp: 46, solid: 4, crowd: 4, evo: 'heavy', blurb: 'Honest work.' },
  scatter: { name: 'Scatter', tag: 'Scatter', does: 'wide and short', rate: 2.6, dmg: .56, n: 5, fan: .2, sp: 40, range: 26, solid: 4, crowd: 8, evo: 'split', blurb: 'Wide and short. Clears a crowd.' },
  lance: { name: 'Lance', tag: 'Lance', does: 'goes through a line', rate: 1.8, dmg: 2.1, pierce: 5, sp: 70, solid: 3.8, crowd: 9.5, evo: 'bounce', blurb: 'Goes through a whole line.' },
  mortar: { name: 'Mortar', tag: 'Mortar', does: 'lands on a crowd', rate: 1.7, dmg: 2.3, splash: 3, arc: 1, solid: 3.9, crowd: 13, evo: 'burn', blurb: 'Lands on a whole crowd at once.' },
  frost: { name: 'Frost', tag: 'Frost', does: 'slows what it hits', rate: 4, dmg: 1.05, pierce: 3, slow: 1.8, sp: 42, solid: 3.7, crowd: 6, evo: 'chill', blurb: 'Slows whatever it hits.' },
  arc: { name: 'Arc', tag: 'Arc', does: 'jumps to three more', rate: 2.4, dmg: 1.75, chain: 3, sp: 60, solid: 3.8, crowd: 8, evo: 'quick', blurb: 'Jumps to three more.' },
  twin: { name: 'Twin', tag: 'Twin', does: 'fires down two lanes', rate: 4, dmg: .76, twin: 1, sp: 46, solid: 3.8, crowd: 8, evo: 'recruiter', blurb: 'Two lanes at once.' },
};
// What a weapon becomes when you hold its upgrade. Silly, huge, and always better than what it was.
export const EVO = {
  pea: { name: 'Pea Cannon', tag: 'Cannon', rate: 2.2, dmg: 2.7, ball: 1, r: .55, sp: 38, blast: 2, solid: 5.9, crowd: 25, blurb: 'Same pea. Much bigger pea.' },
  scatter: { name: 'Confetti', tag: 'Confetti', rate: 3, dmg: .62, n: 9, fan: .42, sp: 40, range: 30, paper: 1, solid: 6, crowd: 25, blurb: 'Congratulations, everyone.' },
  lance: { name: 'Telegraph Pole', tag: 'Pole', rate: 1.15, dmg: 5.2, pole: 1, pierce: 60, sp: 34, solid: 6, crowd: 25, blurb: 'Sideways. Through everybody.' },
  mortar: { name: 'Volcano', tag: 'Volcano', rate: 1.6, dmg: 2.5, splash: 3.2, lava: 1, solid: 6, crowd: 25, blurb: 'The floor joins in.' },
  frost: { name: 'Blizzard', tag: 'Blizzard', rate: 7, dmg: 1.1, slow: 2.4, sp: 40, storm: 1, blast: 1.1, solid: 6, crowd: 25, blurb: 'Everyone in front of you slows down.' },
  arc: { name: 'Static Cling', tag: 'Cling', rate: 2.6, dmg: 2.45, chain: 9, solid: 6, crowd: 25, blurb: 'It jumps, and jumps, and jumps.' },
  twin: { name: 'The Choir', tag: 'Choir', rate: 2.4, dmg: .9, choir: 1, pierce: 5, sp: 30, solid: 6, crowd: 25, blurb: 'Three voices, one very loud note.' },
};

export const FOES = {
  grunt: { hp: 2, sp: 4.6, r: .42, bite: 1 },
  runner: { hp: 1.4, sp: 8.2, r: .38, bite: 1 },
  shield: { hp: 7, sp: 4.1, r: .5, bite: 2 },
  brute: { hp: 26, sp: 3.5, r: .95, bite: 7 },
  bomber: { hp: 3, sp: 5, r: .5, bite: 3 },
  hauler: { hp: 4, sp: 0, r: .5, bite: 0 }, // carries the cage and never comes at you
};
// How many of each may be alive at once. The picture draws no more than this, and an unseen husk that bites would be a cheat.
export const ROOM = { grunt: 300, runner: 88, shield: 88, brute: 20, bomber: 20, hauler: 12 };
export const MAXSHOT = 300;

// Toll booths. Two words on the sign; `text` is the longer line used on cards and the pause page.
export const UPS = {
  quick: { name: 'Quick', text: 'fires faster', kind: 'gun' },
  heavy: { name: 'Heavy', text: 'hits harder', kind: 'gun' },
  split: { name: 'Split', text: 'forks on hit', kind: 'gun' },
  bounce: { name: 'Bounce', text: 'shots skip on', kind: 'gun' },
  burn: { name: 'Burn', text: 'sets fire', kind: 'gun' },
  chill: { name: 'Chill', text: 'slows them', kind: 'gun' },
  ally: { name: 'Field gun', text: 'fires itself', kind: 'gun' },
  recruiter: { name: 'Recruiter', text: 'pops add crew', kind: 'crew' },
  medic: { name: 'Medic', text: 'fewer losses', kind: 'crew' },
  greeter: { name: 'Greeter', text: 'pluses +50%', kind: 'crew' },
  drum: { name: 'Drum', text: 'more Rush', kind: 'tool' },
  locksmith: { name: 'Locksmith', text: 'easier jars', kind: 'tool' },
};

export const BOSSES = [
  { id: 'install', name: 'Mister Install', line: 'He would very much like to be installed.' },
  { id: 'cooldown', name: 'The Cooldown', line: 'Please wait 4 hours.' },
  { id: 'pass', name: 'The Battle Pass', line: 'Tier 1 of 400.' },
  { id: 'algorithm', name: 'The Algorithm', line: 'It thinks you would like this.' },
  { id: 'terms', name: 'Terms & Conditions', line: 'By standing here you agree.' },
];
export const RUSH = 5; // seconds
export const STEPS = 20; // stairs at the end: every fifth step is a whole multiplier, x1 at the bottom, x5 at the top
