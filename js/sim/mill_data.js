// The Mill: what the machines are, who stands on the wall and who walks up to it. Numbers and shapes only.
export const DT = 1 / 60;      // the rules move in steps of this size, whatever the screen does
export const TPS = 24;         // clock ticks a second at normal tempo: 120 beats a minute, 12 ticks to a beat
export const BEAT = 12;
export const FULL_TEMPO = 4 / 3; // a floor without a gap runs faster, and still lands on the sixteenths of the music
export const RUSH_TEMPO = 2;
export const TRAY = 3;         // places for machines that are not on the floor

// Shapes are lists of [x, y], y pointing at the player. Two alike make the next size, which is always another shape.
const s = t => t.split('/').flatMap((row, y) => [...row].flatMap((c, x) => c === 'X' ? [[x, y]] : []));
export const SHAPE = {
  one: s('X'), two: s('XX'), three: s('XXX'), corner: s('XX/X.'), bar: s('XXXX'), el: s('X./X./XX'), tee: s('XXX/.X.'), ess: s('.XX/XX.'),
  box: s('XX/XX'), pee: s('XX/XX/X.'), you: s('X.X/XXX'), double: s('.X./XXX/.X.'), vee: s('X../X../XXX'), long: s('X.../XXXX'), slab: s('XXX/XXX'),
};
// make: what it turns out. base: ticks for one go. hit: what one of them does to a husk.
// step: how much faster (in whole goes) everything touching it runs. twin: how many more it makes each go. fire: burns on.
export const MACHINES = {
  press: { n: 'Press', t: 'Makes bullets', make: 'shot', base: 24, lv: [{ c: SHAPE.corner, hit: 1 }, { c: SHAPE.el, hit: 3 }, { c: SHAPE.pee, hit: 8 }] },
  fletcher: { n: 'Bolt cutter', t: 'Makes bolts. They go right through', make: 'bolt', base: 36, lv: [{ c: SHAPE.three, hit: 1.1 }, { c: SHAPE.ess, hit: 3.2 }, { c: SHAPE.you, hit: 8.5 }] },
  oven: { n: 'Pie oven', t: 'Makes pies. They hit a whole crowd', make: 'pie', base: 48, lv: [{ c: SHAPE.box, hit: 1.5 }, { c: SHAPE.pee, hit: 4 }, { c: SHAPE.slab, hit: 10 }] },
  bellows: { n: 'Bellows', t: 'What touches it runs twice as fast', step: 1, lv: [{ c: SHAPE.two, k: 1 }, { c: SHAPE.corner, k: 2 }, { c: SHAPE.tee, k: 3 }] },
  stamp: { n: 'Stamp', t: 'What touches it makes two at a time', twin: 1, lv: [{ c: SHAPE.tee, k: 1 }, { c: SHAPE.ess, k: 2 }, { c: SHAPE.double, k: 3 }] },
  furnace: { n: 'Furnace', t: 'What touches it comes out burning', fire: 1, lv: [{ c: SHAPE.box, k: .5 }, { c: SHAPE.el, k: 1 }, { c: SHAPE.pee, k: 1.5 }] },
  grease: { n: 'Grease', t: 'Speeds up what touches it a little', step: 1, lv: [{ c: SHAPE.one, k: .5 }] },
  junk: { n: 'Junk', t: 'Drag it off. It flies back at them', junk: 1, lv: [{ c: SHAPE.two }] },
};
export const maxLv = k => MACHINES[k].lv.length;
export const makes = k => !!MACHINES[k].make;
export const helps = k => !!(MACHINES[k].step || MACHINES[k].twin || MACHINES[k].fire);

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
};
export const BOSSES = [
  { n: 'Mister Install', line: 'Your belt will restart in 3, 2, 2.', does: 'stomp' },
  { n: 'The Cooldown', line: 'One machine is resting. He insists.', does: 'freeze' },
  { n: 'The Battle Pass', line: 'Five tiers of armour. Tier six is armour.', does: 'tiers' },
  { n: 'The Algorithm', line: 'He has seen your best machine. He wants it.', does: 'pull' },
  { n: 'Terms & Conditions', line: 'By having a floor you agree to less of it.', does: 'pages' },
];
export const FIELD = { len: 11.5, half: 2.75, wall: .95, range: 6.9 }; // from the wall to where they come from; half the width they use
