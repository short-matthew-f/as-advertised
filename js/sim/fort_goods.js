// The peddler's cart. Each good helps by itself, can be taken twice, and most have a partner that makes both better.
export const GOODS = {
  ricochet: { name: 'Ricochet', text: 'Your arrows hop on to one more.', two: 'And one more after that.' },
  fire: { name: 'Fire arrows', text: 'Whoever you hit burns for a while.', two: 'They burn much hotter.' },
  coinshot: { name: 'Coin shot', text: 'Every 10 coins you pick up looses a volley.', two: 'Every 6 coins now.' },
  loudhorn: { name: 'Loud horn', text: 'The horn reaches further and stuns.', two: 'It fills a third faster.' },
  pockets: { name: 'Deep pockets', text: 'Carry 20 more. Coins fly to you. Nothing spills.', two: '20 more, from even further.' },
  ironcrew: { name: 'Iron crew', text: 'Two veterans join. Crew take half damage.', two: 'Two more veterans.' },
  repair: { name: 'Repair crew', text: 'A free gate level now. Gates mend themselves.', two: 'Another free level. They mend twice as fast.' },
  bounty: { name: 'Bounty', text: 'Three of them wear a gold tag in every wave. Each tag is 9 coins.', two: 'Five tags in every wave.' },
  sprint: { name: 'Sprint', text: 'You run faster and knock small ones over.', two: 'Faster still, and it hurts more.' },
  thorns: { name: 'Thorns', text: 'Your gates and hearth bite back.', two: 'They bite twice as hard.' },
  secondbow: { name: 'Second bow', text: 'A helper follows you and shoots.', two: 'A better bow for the helper.' },
  tar: { name: 'Tar', text: 'The road outside your gates slows them.', two: 'Stickier tar.' },
  interest: { name: 'Interest', text: '12 coins now, and your pack grows a fifth after each wave.', two: '12 more, and twice the interest.', early: 1 },
  volley: { name: 'Volley', text: 'Every third shot from a tower is two.', two: 'Every second shot.', tower: 1 },
  lucky: { name: 'Lucky chest', text: 'Something at random now, and again after the next wave.', early: 1, once: 1 },
  scarecrow: { name: 'Scarecrow', text: 'Stands on the road. They go for it first.', two: 'Sturdier, and it goes off with a bang.' },
};
export const LOCKED = ['thorns', 'secondbow', 'tar', 'interest', 'volley', 'lucky', 'scarecrow']; // offered once their mastery rung is reached
export const PAIRS = [
  { id: 'wildfire', a: 'ricochet', b: 'fire', name: 'Wildfire', text: 'Fire jumps when one falls' },
  { id: 'change', a: 'coinshot', b: 'pockets', name: 'Loose change', text: 'Volleys are twice as big' },
  { id: 'band', a: 'loudhorn', b: 'ironcrew', name: 'Marching band', text: 'The horn makes crew untouchable' },
  { id: 'hunter', a: 'bounty', b: 'sprint', name: 'Bounty hunter', text: 'Marked ones fill the horn' },
  { id: 'union', a: 'repair', b: 'ironcrew', name: 'Union rules', text: 'Your crew mend too' },
  { id: 'hedge', a: 'thorns', b: 'repair', name: 'Hedge', text: 'Broken gates grow back' },
  { id: 'flambe', a: 'tar', b: 'fire', name: 'Flambé', text: 'The tar burns' },
  { id: 'duet', a: 'secondbow', b: 'ricochet', name: 'Duet', text: 'The helper shoots twice as fast' },
  { id: 'drill', a: 'volley', b: 'fire', name: 'Fire drill', text: 'Towers set them alight' },
  { id: 'compound', a: 'interest', b: 'pockets', name: 'Compound interest', text: 'Interest doubles' },
  { id: 'cactus', a: 'scarecrow', b: 'thorns', name: 'Cactus', text: 'The scarecrow bites' },
];
// When the shelf is bare. Plain, repeatable, always useful.
const FILL = {
  sack: { name: 'Sack of coins', text: '25 coins, right now.' },
  whet: { name: 'Whetstone', text: 'You hit a tenth harder.' },
  log: { name: 'Dry firewood', text: 'The hearth burns full, and holds 25 more.' },
};
const card = (s, id) => {
  const g = GOODS[id] || FILL[id], lv = s.good(id), P = GOODS[id] && lv === 0 && PAIRS.find(p => (p.a === id && s.good(p.b)) || (p.b === id && s.good(p.a)));
  const o = { id, name: g.name + (lv ? ' 2' : ''), text: lv ? g.two : g.text };
  if (P) {
    const other = P.a === id ? P.b : P.a; o.pair = P.id;
    o.text = `${g.text} With your ${GOODS[other].name}: ${P.text[0].toLowerCase()}${P.text.slice(1)}.`;
    o.tag = P.name;
  }
  return o;
};
export function pool(s) {
  const left = s.endless ? 9 : s.waves - s.wave;
  return Object.keys(GOODS).filter(id => {
    const g = GOODS[id], lv = s.good(id);
    if (lv >= (g.once ? 1 : 2)) return false;
    if (LOCKED.includes(id) && s.un && !s.un.includes(id)) return false;
    if (g.early && left < 2) return false; // pays out later, so not on the last days
    if (g.tower && !s.plots.some(p => p.type === 'tower' && p.lv)) return false;
    return true;
  });
}
export const makeOffer = (s, title, sub, ids) => ({ title, sub, options: restock(s, ids).map(id => card(s, id)) });
// Three things for the cart. Handed the goods already on it, keeps those that still make sense and tops up the rest.
export function restock(s, ids = []) {
  const r = s.rng, ok = pool(s), pick = ids.filter(id => ok.includes(id) || FILL[id]), all = r.shuffle(ok), add = id => { if (id && !pick.includes(id)) pick.push(id); };
  if (pick.length === 3) return pick;
  // Lean towards something that goes with what you carry, so a plan can come together.
  const fits = all.filter(id => !s.good(id) && PAIRS.some(p => (p.a === id && s.good(p.b)) || (p.b === id && s.good(p.a))));
  if (fits.length && r.chance(.7)) add(fits[0]);
  for (const id of all) { if (pick.length >= 3) break; if (s.good(id) && pick.some(q => s.good(q))) continue; add(id); } // at most one "take it again"
  for (const id of all) if (pick.length < 3) add(id);
  for (const id of r.shuffle(Object.keys(FILL))) if (pick.length < 3) add(id);
  return r.shuffle(pick);
}
export function apply(s, id) {
  const h = s.h, had = s.good(id);
  if (GOODS[id]) s.goods[id] = had + 1;
  if (id === 'pockets') h.cap += 20;
  if (id === 'sprint') h.sp *= had ? 1.1 : 1.18;
  if (id === 'ironcrew') for (let i = 0; i < 2; i++) s.crew.push(s.soldier(h.x + i - .5, h.y - 1, -2, 2));
  if (id === 'repair') { const w = freeGate(s); if (w) s.build(w); }
  if (id === 'interest') s.drop(h.x, h.y, 12);
  if (id === 'lucky') { s.luck = 1; luck(s); }
  if (id === 'sack') s.drop(h.x, h.y, 25);
  if (id === 'whet') h.dmg *= 1.1;
  if (id === 'log') { const H = s.hearth; H.max += 25; H.hp = H.max; }
  if (id === 'scarecrow') s.plant();
  if (GOODS[id] && !had) for (const p of PAIRS) if ((p.a === id && s.good(p.b)) || (p.b === id && s.good(p.a))) { s.pairs[p.id] = 1; s.ev.push({ e: 'pair', p }); }
}
export function luck(s) { // the lucky chest never contains another lucky chest
  const q = pool(s).filter(id => id !== 'lucky' && id !== 'interest'), id = q.length ? s.rng.pick(q) : 'sack';
  s.ev.push({ e: 'lucky', id, name: (GOODS[id] || FILL[id]).name });
  apply(s, id);
}
function freeGate(s) { // the weakest gate on the road that matters most; stops short of a fork, which is yours to choose
  const W = s.plots.filter(p => p.type === 'wall' && p.lv < 2 && !p.popup);
  return W.sort((a, b) => a.lv - b.lv || a.need - b.need || a.lane - b.lane)[0];
}
