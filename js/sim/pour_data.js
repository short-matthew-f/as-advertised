// The Pour: every number and name that is data rather than behaviour.
// The field is a leaning board. x runs from -HALF to HALF, y from 0 (the tray) up to TOP (the mouth of the cup).
export const HALF = 4.5, TOP = 11.2, TRAY = 2.95, BALL = .17;
export const CUP = 40;        // balls in a full cup
export const FILL = 7;        // how many a second drop into it by themselves
export const FLOW = 15;       // how many a second pour out
export const FLOOD = 10;      // seconds the broken barrel lasts
export const FLOODFLOW = 40;  // and what comes out of it
export const REACH = 4.1;     // how far the cup goes to either side

// The shelf on top. Husks come in on the right and walk to the fence on the left.
export const FENCE = -2.05, DOOR = 6.2, DEEP = 3.2;
export const SIGHT = 2.1; // he waits until he sees the whites of their eyes, and so do you: up to here they run in, from here they walk

// What a ball can be. Bits, because a ball can be hot and golden at once.
export const HOT = 1, COLD = 2, GILT = 4;

// Pieces. kind: how the field treats them. low: only makes sense with something above it. alone: one to a row, two side by side would make a pit.
export const PIECES = {
  x2: { name: 'Two for one', text: 'A wide gate. Every ball becomes two.', short: '×2', kind: 'gate', n: 2, w: 2.7 },
  x3: { name: 'Three for one', text: 'A narrow gate. Every ball becomes three.', short: '×3', kind: 'gate', n: 3, w: 1.75 },
  tramp: { name: 'Trampoline', text: 'Throws balls back up, through your gates again.', short: '', kind: 'tramp', w: 2.5, low: 1 },
  split: { name: 'Swing doors', text: 'One ball in, two out: one left, one right.', short: '×2', kind: 'split', n: 2, w: 2.2 },
  funnel: { name: 'Funnel', text: 'Catches wide, drops narrow. Every tenth ball comes out big.', short: '', kind: 'funnel', w: 3.5, alone: 1 },
  hot: { name: 'Toaster', text: 'Balls come out burning and hit twice as hard.', short: '', kind: 'hot', w: 2.4 },
  cup: { name: 'Bigger cup', text: 'Holds 15 more and fills quicker.', short: '', kind: 'cup' },
};

// Who walks in. hp in plain balls.
export const FOES = {
  grunt: { hp: 3, sp: .47, r: .34, bite: 1, size: 1.35 },
  runner: { hp: 3, sp: 1.2, r: .32, bite: 1, size: 1.25 },
  brute: { hp: 130, sp: .36, r: .8, bite: 6, size: 2.3 },
};
export const ROOM = { grunt: 100, runner: 40, brute: 6 }; // alive at once; the picture draws no more, and an unseen husk that bites would be a cheat

export const BOSSES = [
  { id: 'install', name: 'Mister Install', line: 'He would like to put a sign on that.' },
  { id: 'cooldown', name: 'The Cooldown', line: 'Your balls are ready in 4 hours.' },
  { id: 'pass', name: 'The Battle Pass', line: 'A share of everything. Forever.' },
  { id: 'algorithm', name: 'The Algorithm', line: 'It leans towards what you like.' },
  { id: 'terms', name: 'Terms & Conditions', line: 'Pouring constitutes agreement.' },
];

// One board per sea. rails: gates that slide by themselves. sockets: where the player builds.
export const BOARDS = [
  {
    rails: [{ n: 3, w: 2.3, x: 0, y: 6.3, far: 2.4, beat: 6.4 }],
    sockets: [[-2.3, 8.8], [2.3, 8.8], [-2.55, 3.75], [0, 3.75], [2.55, 3.75]],
    pegs: [],
  },
];
