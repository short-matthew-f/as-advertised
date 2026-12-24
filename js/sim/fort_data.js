// The Fort: every number and every word the rules need. No behaviour in here.
export const FK = { // the people who want your hearth
  grunt: { hp: 7, sp: 1.75, dps: 3, r: .42, coin: 1, horn: 1 },
  runner: { hp: 5, sp: 3.1, dps: 3, r: .38, coin: 1, horn: 1 },
  shield: { hp: 20, sp: 1.5, dps: 4, r: .5, coin: 2, horn: 2 },
  thief: { hp: 9, sp: 3.3, dps: 0, r: .42, coin: 3, horn: 1 },
  bomber: { hp: 9, sp: 2.1, dps: 0, r: .5, coin: 2, horn: 1, boom: 26 },
  brute: { hp: 60, sp: 1.25, dps: 13, r: .85, coin: 7, horn: 4 },
  roller: { hp: 88, sp: .82, dps: 0, r: 1.25, coin: 13, horn: 5 },
  boss: { hp: 300, sp: .95, dps: 18, r: 1.4, coin: 30, horn: 9 },
};
export const PLOTS = {
  tower: { name: 'Archer tower', costs: [8, 22, 36], blurb: 'Shoots by itself', fork: [['longbow', 'Longbow', 'Far. Goes right through'], ['firepot', 'Firepot', 'Burning splash']] },
  wall: { name: 'Gate', costs: [6, 18, 30], blurb: 'Holds the road', fork: [['spikes', 'Spikes', 'Hurts whoever hits it'], ['stone', 'Stone', 'Very hard to break']] },
  barracks: { name: 'Barracks', costs: [20, 38, 48], blurb: 'Crew who fight', fork: [['shields', 'Shields', 'Hard to move. Stand at the gate'], ['wild', 'Wild ones', 'Fast, fierce, run out to meet them']] },
  porter: { name: 'Porter', costs: [16, 40], blurb: 'Picks up coins for you' },
  mill: { name: 'Coin mill', costs: [18, 44, 90], blurb: 'Coins while you fight' },
  pack: { name: 'Bigger pack', costs: [12, 28, 60], blurb: 'Carry more' },
  bow: { name: 'Better bow', costs: [15, 40, 85], blurb: 'You hit harder' },
  boots: { name: 'Boots', costs: [13, 36], blurb: 'You run faster' },
  mortar: { name: 'Mortar', costs: [38, 85], blurb: 'Splash damage' },
  frost: { name: 'Frost lamp', costs: [32, 75], blurb: 'Slows the road' },
  brazier: { name: 'Brazier', costs: [7, 20], blurb: 'Light. You can only shoot what is lit' },
  hearth: { name: 'The Hearth', costs: [26, 62], blurb: 'Bigger camp, more plots' },
  watch: { name: 'Their watchtower', costs: [15], blurb: 'They work for whoever pays' },
  ram: { name: 'Battering ram', costs: [24], blurb: 'Opens their gate in one go' },
  hire: { name: 'Hire three of theirs', costs: [12], blurb: 'They were not being paid either' },
};
export const WALLHP = [0, 90, 210, 420], STONEHP = 1050;
// What the next wave is made of. Posted on the road while it is quiet, so what you buy can depend on it.
export const THEMES = {
  crowd: { name: 'A crowd', main: 'grunt', n: 1.15, share: .85, tip: 'Splash and fire love a crowd' },
  runners: { name: 'Runners', main: 'runner', n: .95, share: .8, tip: 'A gate stops them dead' },
  shields: { name: 'Shields', main: 'shield', n: .62, share: .72, tip: 'Splash, crew and the horn get past shields', d: 1 },
  brutes: { name: 'Big ones', main: 'grunt', n: .55, share: 1, big: 2, tip: 'Slow them down and hit hard' },
  bombers: { name: 'Bombers', main: 'bomber', n: .6, share: .6, tip: 'Shoot them early. They set each other off', d: 2 },
  thieves: { name: 'Thieves', main: 'thief', n: .7, share: .42, tip: 'They want the coins on the ground. Be quicker', d: 2 },
  boss: { name: 'Something big', main: 'grunt', n: .9, share: .7, tip: 'The last one brings a friend' },
};
export const BOSSES = [
  { id: 'install', name: 'Mister Install', line: 'He puts popups on your buildings. Shoot them off.', short: 'popups block your buildings' },
  { id: 'cooldown', name: 'The Cooldown', line: 'He freezes your best tower. Run over to thaw it.', short: 'thaw your towers by touching them' },
  { id: 'pass', name: 'The Battle Pass', line: 'Every quarter he unlocks more guards. Guards first.', short: 'guards first, then him' },
  { id: 'algorithm', name: 'The Algorithm', line: 'He always knows your best building, and goes for it.', short: 'he goes for your best building' },
  { id: 'terms', name: 'Terms & Conditions', line: 'He ties a rope to your gate. Run through it to cut it.', short: 'run through the rope to cut it' },
];
// Road directions in degrees. 90 is straight up the screen.
export const PATHS = [[90], [62, 128], [40, 140], [90, 205], [68, 112, 270], [20, 90, 160], [50, 130, 250, 310]];
// The tier at which each new thing first turns up. One at a time, so nobody meets everything at once.
export const FROM = { peddler: 0, streak: 1, watch: 1, fork: 3, ram: 5, runner: 5 };
