// What each level's factory is made of. The machines stay the same everywhere, so that nobody has to learn them twice;
// board, squares, belt and lamps change, and so do the things that stand about.
// hemi: more light from the sky where the sun of that sea stands behind the factory
export const LOOKS = {
  // the first one, and anything without a rule: a wooden workbench
  none: { frame: 0x7b5238, in: 0x3b2723, base: 0x4a3330, trim: 0xe0a83a, belt: 0x2f2529, slat: 0x57474c, a: 0x987d6c, b: 0x8c7263, used: 0x5b443c, slot: 0x6b4632, slotIn: 0x3b2723, wall: [0xc9935c, 0xb98250] },
  // Two for One: a shop counter, white tiles in pairs under an awning
  pairs: { frame: 0xc8503f, in: 0x5a3a34, base: 0x6b3a30, trim: 0xfff0d4, belt: 0x3a2d30, slat: 0x6d5c5e, a: 0xe9dcc4, b: 0xcdb89a, used: 0x9a8064, slot: 0xa8493a, slotIn: 0x5a302a, wall: [0xf3e2c4, 0xd9604c], two: 1 },
  // A/B Test: a laboratory in the snow, one half gold, one half teal, and everything that belongs to a half has its colour
  ab: { frame: 0x8fa9b8, in: 0x3c4a58, base: 0x55687a, trim: 0xf4f8fa, belt: 0x323b46, slat: 0x66757f, a: 0xf0d9a0, b: 0xe2c684, used: 0x8a7a5a, a2: 0xa9dcd4, b2: 0x8fccc4, used2: 0x4f807c, slot: 0x71889a, slotIn: 0x3c4a58, wall: [0xf3d48a, 0xe9c26a], wall2: [0x9fded4, 0x7fcabf] },
  // Infinite Scroll: the floor is a telephone, dark glass with a lit rim, and it is being swiped
  scroll: { frame: 0x1c2138, in: 0x0c0f1d, base: 0x262c48, trim: 0x8fa2ff, belt: 0x171b2d, slat: 0x434d78, a: 0x4a5488, b: 0x3f4877, used: 0x242a4c, slot: 0x323a60, slotIn: 0x161a2e, wall: [0x9aa6de, 0x7f8dca] },
  // Comments Section: a pin board of old news, pale, so that what they throw on it stands out
  junk: { hemi: 1.75, frame: 0xb9a58c, in: 0x6b6158, base: 0x565049, trim: 0xfff4dc, belt: 0x38332f, slat: 0x756b60, a: 0xe6dfd0, b: 0xd5ccb9, used: 0x9a8f7c, slot: 0x8d7c67, slotIn: 0x4a443d, wall: [0xf0e6cf, 0xd8cbb0] },
};
// The two sides of an A/B floor: people, goods and letters.
export const SIDE = [{ n: 'A', c: 0xffc23d, goods: 0xffffff, crew: 0xffb52e }, { n: 'B', c: 0x4fe0cf, goods: 0x7af0e0, crew: 0x35c2b4 }];
export const lookOf = t => LOOKS[t] || LOOKS.none;
