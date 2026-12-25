// The Pour: every number and name that is data rather than behaviour.
// The field is a leaning board. x runs from -HALF to HALF, y from 0 (the tray) up to TOP (the mouth of the cup).
export const HALF = 4.5, TOP = 11.2, TRAY = 2.95, BALL = .17;
export const CUP = 40;        // balls in a cup
export const FLOW = 15;       // how many a second pour out
export const SWAP = .8;       // an empty cup goes away and a full one comes: this long
export const FLOOD = 10;      // seconds the broken barrel lasts
export const FLOODFLOW = 40;  // and what comes out of it every second
export const REACH = 4.1;     // how far the cup goes to either side

// The shelf on top. Husks come in on the right and walk to the fence on the left.
export const FENCE = -2.05, DOOR = 6.2, DEEP = 3.2;
export const SIGHT = 2.6; // he waits until he sees the whites of their eyes, and so do you: up to here they run in, from here they walk

// What a ball can be. Bits, because a ball can be hot and golden at once.
export const HOT = 1, COLD = 2, GILT = 4;
export const MOST = 9; // the best a stacked gate can be

// Pieces. kind: how the field treats them. lasts: how much longer it takes to run dry than others. low: only makes sense with something above it. alone: one to a row, two side by side would make a pit.
// still: cannot ride on a belt.
export const PIECES = {
  x2: { name: 'Two for one', text: 'Wide, and slow to run dry. Every ball becomes two.', short: '×2', kind: 'gate', n: 2, w: 3, lasts: 3 },
  x3: { name: 'Three for one', text: 'Narrow, and soon dry. Every ball becomes three.', short: '×3', kind: 'gate', n: 3, w: 1.75 },
  tramp: { name: 'Trampoline', text: 'Throws balls back up, through your gates again.', short: '', kind: 'tramp', w: 2.5, low: 1 },
  split: { name: 'Swing doors', text: 'One ball in, four out: two left, two right. Never dry.', short: '×4', kind: 'split', n: 2, w: 2.2 },
  cup: { name: 'Bigger cup', text: 'Holds 15 more and pours faster.', short: '', kind: 'cup' },
  planks: { name: 'New planks', text: 'Mends the whole fence and makes it 25 stronger.', short: '', kind: 'planks' },
  funnel: { name: 'Funnel', text: 'Catches wide, drops narrow. Every tenth ball comes out worth ten.', short: '', kind: 'funnel', w: 3.5, alone: 1, still: 1 },
  hot: { name: 'Toaster', text: 'Balls come out burning and hit twice as hard.', short: '', kind: 'hot', w: 2.4 },
  x5: { name: 'Five for one', text: 'Barely wider than a ball or two. Every ball becomes five.', short: '×5', kind: 'gate', n: 5, w: 1.15 },
  pull: { name: 'Magnet', text: 'Bends every ball that comes near towards itself.', short: '', kind: 'pull', w: 1.2 },
};

// Who walks in. hp in plain balls.
export const FOES = {
  grunt: { hp: 3, sp: .47, r: .34, bite: 1, size: 1.35 },
  runner: { hp: 3, sp: 1.2, r: .32, bite: 0, crash: 2, size: 1.25 }, // throws himself at the fence, once, and that was him
  brute: { hp: 130, sp: .36, r: .8, bite: 5, size: 2.3 },
  wreck: { hp: 400, sp: .5, r: .95, bite: 0, size: 3 }, // the Wrecker: walks in front of everybody, swings, stumbles back and comes again
};
export const SWING = 1.2, SMASH = 15, BACK = 1.6, CRASH = .3; // how long he takes for one, what it does to the fence, and how far it throws him back; and how long a runner takes for his
export const OVER = 1.1, MEND = 7; // how much of it one good cup mends; where one half of the tray mends it, the fence can be built up to this
export const ROOM = { grunt: 110, runner: 40, brute: 6, wreck: 1 }; // alive at once; the picture draws no more, and an unseen husk that bites would be a cheat

export const BOSSES = [
  { id: 'install', name: 'Mister Install', line: 'He would like to put a sign on that.' },
  { id: 'cooldown', name: 'The Cooldown', line: 'Your balls are ready in 4 hours.' },
  { id: 'pass', name: 'The Battle Pass', line: 'A share of everything. Forever.' },
  { id: 'algorithm', name: 'The Algorithm', line: 'It leans towards what you like.' },
  { id: 'terms', name: 'Terms & Conditions', line: 'Pouring constitutes agreement.' },
];

// The slider stops, waits, shows where it goes next, and goes there. Everything else that moves swings evenly.
const SLIDER = { n: 3, w: 2.3, y: 6.3, stops: [-2.35, 0, 2.35], stay: 2.2, move: .7, heats: 1 };
const ROWS = [[-2.3, 8.8], [2.3, 8.8], [-2.55, 3.75], [0, 3.75], [2.55, 3.75]];
// One board for each rule. goal: what one cup has to come to for the star (the first level asks for less), keg: or the barrel. rails: gates that move by themselves. sockets: where the player builds.
export const BOARDS = {
  plain: { goal: 9000, keg: 45000, rails: [SLIDER], sockets: ROWS },
  // a pin lights when it is hit; when all are lit, everything in the air doubles
  pins: { goal: 10000, keg: 50000, rails: [{ ...SLIDER, stay: 2.1 }], sockets: ROWS, pins: [[-2.75, 7.5], [-.95, 7.5], [.95, 7.5], [2.75, 7.5], [-3.55, 5.1], [-1.75, 5.1], [0, 5.1], [1.75, 5.1], [3.55, 5.1]], part: 1.1 },
  // (part: how much of what lands feeds the gun) the right half of the tray builds the fence, and feeds the gun only once the fence is full
  halves: { goal: 8000, keg: 50000, rails: [{ ...SLIDER, stay: 2 }], sockets: ROWS, halves: 1, part: 1.3 },
  // the lower row rides to and fro (part above one: a gate that keeps leaving the stream fills up in between, so this board makes more than it looks)
  belt: { goal: 10000, keg: 100000, rails: [{ ...SLIDER, stay: 2 }], sockets: ROWS.map((s, i) => i > 1 ? [s[0] * .9, s[1], { far: .95, beat: 7 }] : s), part: 1.4 },
  // somebody else's gate, between the cup and yours
  divide: { goal: 7000, keg: 40000, rails: [{ ...SLIDER, stay: 2 }, { n: .5, w: 2.5, x: 0, y: 7.55, far: 2.9, beat: 8.2, bad: 1 }], sockets: ROWS, part: 1.22 },
};
