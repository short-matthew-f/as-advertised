// What each level's factory is made of. The machines stay the same everywhere, so that nobody has to learn them twice;
// board, squares, belt and lamps change, and so do the things that stand about.
export const LOOKS = {
  // the first one, and anything without a rule: a wooden workbench
  none: { frame: 0x7b5238, in: 0x3b2723, base: 0x4a3330, trim: 0xe0a83a, belt: 0x2f2529, slat: 0x57474c, a: 0x987d6c, b: 0x8c7263, used: 0x5b443c, slot: 0x6b4632, slotIn: 0x3b2723, wall: [0xc9935c, 0xb98250] },
  // Two for One: a shop counter, white tiles in pairs under an awning
  pairs: { frame: 0xc8503f, in: 0x5a3a34, base: 0x6b3a30, trim: 0xfff0d4, belt: 0x3a2d30, slat: 0x6d5c5e, a: 0xe9dcc4, b: 0xcdb89a, used: 0x9a8064, slot: 0xa8493a, slotIn: 0x5a302a, wall: [0xf3e2c4, 0xd9604c], two: 1 },
};
export const lookOf = t => LOOKS[t] || LOOKS.none;
