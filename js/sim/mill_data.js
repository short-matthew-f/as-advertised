// The Mill: what the machines are, who stands on the wall and who walks up to it. Numbers and shapes only.
export const DT = 1 / 60;      // the rules move in steps of this size, whatever the screen does
export const TPS = 24;         // clock ticks a second at normal tempo: 120 beats a minute, 12 ticks to a beat
export const BEAT = 12;
export const FULL_TEMPO = 4 / 3; // a floor without a gap runs faster, and still lands on the sixteenths of the music
export const RUSH_TEMPO = 2;
export const TRAY = 3;         // places for machines that are not on the floor
export const MOST = 5;         // and so many if it has to be, after the first level: there is always room to move, and nothing waits out of sight

// Shapes are lists of [x, y], y pointing at the player. Two alike make the next size, which is always another shape.
const s = t => t.split('/').flatMap((row, y) => [...row].flatMap((c, x) => c === 'X' ? [[x, y]] : []));
export const SHAPE = {
  one: s('X'), two: s('XX'), three: s('XXX'), corner: s('XX/X.'), bar: s('XXXX'), el: s('X./X./XX'), tee: s('XXX/.X.'), ess: s('.XX/XX.'),
  box: s('XX/XX'), pee: s('XX/XX/X.'), you: s('X.X/XXX'), double: s('.X./XXX/.X.'), vee: s('X../X../XXX'), long: s('X.../XXXX'), slab: s('XXX/XXX'),
};
// make: what it turns out. base: ticks for one go. hit: what one of them does to a husk.
// step: how much faster (in whole goes) everything touching it runs. twin: how many more it makes each go.
export const MACHINES = {
  press: { n: 'Press', t: 'Makes bullets', make: 'shot', base: 24, lv: [{ c: SHAPE.corner, hit: 1 }, { c: SHAPE.el, hit: 3 }, { c: SHAPE.pee, hit: 8 }] },
  fletcher: { n: 'Bolt cutter', t: 'Makes bolts. They go right through', make: 'bolt', base: 36, lv: [{ c: SHAPE.three, hit: 1.1 }, { c: SHAPE.ess, hit: 3.2 }, { c: SHAPE.you, hit: 8.5 }] },
  oven: { n: 'Pie oven', t: 'Makes pies. They hit a whole crowd', make: 'pie', base: 48, lv: [{ c: SHAPE.box, hit: 1.5 }, { c: SHAPE.pee, hit: 4 }, { c: SHAPE.slab, hit: 10 }] },
  bellows: { n: 'Bellows', t: 'What touches it runs twice as fast', step: 1, lv: [{ c: SHAPE.two, k: 1 }, { c: SHAPE.corner, k: 2 }, { c: SHAPE.tee, k: 3 }] },
  stamp: { n: 'Stamp', t: 'What touches it makes two at a time', twin: 1, lv: [{ c: SHAPE.tee, k: 1 }, { c: SHAPE.ess, k: 2 }, { c: SHAPE.double, k: 3 }] },
  // Machines with an arrow. They take what the makers at their tail turn out and hand it on at the head. at: tail square,
  // head square, which way it looks. cap: pieces a second. pack: so many go into one. A bigger Packer does not make more of the same bullets, it makes
  // fewer and heavier crates: better against thick armour, worse against a crowd, or everybody would pack everything in the long run. k: what a crate hits more than its pieces would, or a barrel more
  // than its crate. A bigger one has to beat the two that it is made of on many a floor, though never on all (devtools/mill/joinpays.mjs).
  // burn: what every piece that goes through does on top, and armour does not stop fire.
  // roll: turns out barrels, and takes nothing but crates. A barrel rolls on over everybody who falls.
  packer: { n: 'Packer', t: 'Three go in, one crate comes out', arrow: 1, pack: 3, lv: [{ c: SHAPE.two, at: [[0, 0], [1, 0], [1, 0]], cap: 6, pack: 3, k: 1.25 }, { c: SHAPE.corner, at: [[0, 1], [1, 0], [1, 0]], cap: 14, pack: 4, k: 1.25, t: 'Four go in, a heavier crate comes out' }, { c: SHAPE.ess, at: [[0, 1], [2, 0], [1, 0]], cap: 30, pack: 5, k: 1.25, t: 'Five go in, the heaviest crate comes out' }] },
  kiln: { n: 'Furnace', t: 'What goes in comes out burning', arrow: 1, lv: [{ c: SHAPE.three, at: [[0, 0], [2, 0], [1, 0]], cap: 3, burn: 2 }, { c: SHAPE.el, at: [[0, 0], [1, 2], [1, 0]], cap: 7, burn: 6 }, { c: SHAPE.pee, at: [[0, 2], [1, 0], [1, 0]], cap: 16, burn: 16 }] },
  cooper: { n: 'Barrel maker', t: 'Crates go in, barrels roll out', arrow: 1, roll: 1, lv: [{ c: SHAPE.corner, at: [[0, 1], [1, 0], [1, 0]], cap: 3, k: 1 }, { c: SHAPE.three, at: [[0, 0], [2, 0], [1, 0]], cap: 7, k: 1.25 }, { c: SHAPE.pee, at: [[0, 2], [1, 0], [1, 0]], cap: 15, k: 1.5 }] },
  grease: { n: 'Grease', t: 'Speeds up what touches it a little', step: 1, lv: [{ c: SHAPE.one, k: .5 }] },
};
export const tells = p => MACHINES[p.k].lv[p.lv - 1]?.t || MACHINES[p.k].t; // what it does, in one line
export const maxLv = k => MACHINES[k].lv.length;
// How a machine is called in the middle of a sentence. Every one has a name, also one that was cut to a gap.
export const called = p => (p.name ? p.name.replace(/^The /, 'the ') : 'the ' + (MACHINES[p.k]?.n || 'machine'));
export const makes = k => !!MACHINES[k].make;
export const arrow = k => !!MACHINES[k]?.arrow;
export const helps = k => !!(MACHINES[k].step || MACHINES[k].twin);

// Who picks up what. every: ticks between two shots. bag: how many one of them can hold. With a nearly full bag they fire twice as fast,
// so more goods on the belt always means more in the air.
export const CREW = {
  gunner: { n: 'Gunner', wants: 'shot', every: 16, bag: 8, quick: 6 },
  archer: { n: 'Archer', wants: 'bolt', every: 24, bag: 5, quick: 4 },
  baker: { n: 'Pie thrower', wants: 'pie', every: 32, bag: 4, quick: 3 },
  drummer: { n: 'Drummer', wants: null, every: 0, bag: 0 },
};
// Husks. hp and speed are for the first sea; hit is what one knock does to the wall.
export const FOES = {
  grunt: { hp: 2, sp: .82, hit: 1.6, r: .3, s: .92 },
  runner: { hp: 1.4, sp: 1.35, hit: 1.2, r: .28, s: .82 },
  shield: { hp: 5, sp: .7, hit: 2, r: .32, s: 1 },
  brute: { hp: 22, sp: .56, hit: 5, r: .5, s: 1.3, num: 1 },
  boss: { hp: 300, sp: .32, hit: 5, r: .85, s: 1.75, num: 1 },
  // a: wears armour (how much is up to the wave). Paper comes in crowds and is hardly worth a shot.
  tin: { hp: 6, sp: .7, hit: 2, r: .32, s: 1, a: 1 },
  paper: { hp: .7, sp: 1.05, hit: .8, r: .25, s: .74 },
};
export const ROLL = 10; // a barrel knocks over so many at most
// How many one bolt, one pie, one barrel that knocks them over really gets out of them, measured in real waves (devtools/mill/reach.mjs).
const NEAR = { grunt: [1.9, 1.5, 4], runner: [1.9, 1.5, 4], shield: [1.9, 1.6, 2.5], brute: [2.4, 1.6, 1.3], boss: [1.5, 1.05, 1], tin: [2.6, 1.7, 1.6], paper: [1.9, 1.4, 6] };
for (const k in NEAR) FOES[k].near = NEAR[k];
export const BOSSES = [
  { n: 'Mister Install', line: 'Your belt will restart in 3, 2, 2.', does: 'stomp' },
  { n: 'The Cooldown', line: 'One machine is resting. He insists.', does: 'freeze' },
  { n: 'The Battle Pass', line: 'Five tiers of armour. Tier six is armour.', does: 'tiers' },
  { n: 'The Algorithm', line: 'He has seen your best machine. He wants it.', does: 'pull' },
  { n: 'Terms & Conditions', line: 'By having a floor you agree to less of it.', does: 'pages' },
];
export const FIELD = { len: 11.5, half: 2.75, wall: .95, range: 6.9 }; // from the wall to where they come from; half the width they use
export const shown = v => (v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v)); // the way a number is written everywhere
// Is a floor up to them? weak: it does less than they need. close: it does, by the numbers, but a padlock, a theft or a slow hand is enough to lose it.
// green: with so much to spare that it held in at least nineteen of twenty games (devtools/mill/green.mjs). By the numbers as they are written.
export const SURE = 1.25;
export const grade = (has, need) => (shown(has) < shown(need) ? 'weak' : shown(has) < shown(need) * SURE ? 'close' : 'green');
