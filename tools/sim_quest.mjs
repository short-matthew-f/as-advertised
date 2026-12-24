// Balance of the Quest: every place with its real tier, seed and twist, three kinds of player, many times over.
// First the proof is done again: what is stored about a map must be what the search still finds.
// node tools/sim_quest.mjs [runs] [tier] · BLIND=1: players who are not told where a dead end is, to compare maps by · BANK=1 also proves every map of the endless road and the map of the day
const { QuestGame, QuestBot, playStep, mapOf, makeMap, solve, replay, story, reason, trap, bossNow, bankSize, bankMap, LAYOUTS } = await import('../js/sim/quest.js');
const N = +(process.argv[2] || 200), only = process.argv[3];
const PLACES = [
  { tier: 1, seed: 1035, region: 0, twist: '', name: 'My Grandma Passed This' },
  { tier: 3, seed: 1142, region: 1, twist: 'toll', name: '99% Take the Wrong Road' },
  { tier: 5, seed: 1214, region: 2, twist: 'snow', name: 'Roads Closing Soon' },
  { tier: 9, seed: 1335, region: 3, twist: 'wanted', name: 'Wanted, Conditions Apply' },
  { tier: 11, seed: 1414, region: 4, twist: 'pair', name: 'The Conversion Funnel' },
];
const pc = x => (x * 100).toFixed(0).padStart(3) + '%', med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
let bad = 0;
const prove = (M, name) => {
  const s = solve({ ...M }), r = s.route && replay(M, s.route), ok = s.n === M.best && r?.won && r.n === M.best && M.best > M.goal && M.goal > M.boss;
  if (!ok) bad++;
  return `${ok ? 'proved' : 'NOT PROVED'} ${name}: best ${M.best}${ok ? '' : ` (found ${s.n}, replayed ${r?.n})`}, star ${M.goal}, boss ${M.boss}, him ${M.him.map(h => h.n).join(' and ')}, ${s.states ?? '?'} states`;
};
for (const p of PLACES) {
  if (only && +only !== p.tier) continue;
  const M = mapOf(p);
  console.log(prove(M, `t${p.tier} ${p.name}`));
  for (const skill of [0, 1, 2]) {
    let win = 0, three = 0, falls = 0, undos = 0;
    const taps = [], ends = [], hunted = [], tight = [];
    for (let i = 0; i < N; i++) {
      const g = new QuestGame({ ...p, un: [] });
      if (process.env.BLIND) g.dead = () => false;
      const b = new QuestBot(skill, i + 1);
      let k = 0, h = 0;
      while (!g.over && k++ < 400 && playStep(g, b)) if (g.st.hs === 1) h++;
      const q = g.result();
      if (q.win && q.n > M.best && !g.falls) { bad++; console.log(`  ENDS WITH ${q.n}, MORE THAN THE BEST`); } // a fall can throw you ahead now and then; nothing else may
      if (q.win) { win++; ends.push(q.n / M.best); taps.push(k); hunted.push(h); tight.push(q.n / bossNow(M, g.st)); }
      if (q.stars === 3) three++;
      falls += g.falls;
      undos += g.undos;
    }
    console.log(`  skill ${skill}: wins ${pc(win / N)}  three stars ${pc(three / Math.max(1, win))} of wins  ends at ${pc(med(ends))} of best, ${med(tight).toFixed(2)} times him  taps ${med(taps)}, hunted for ${med(hunted)}  falls ${(falls / N).toFixed(2)}  undos ${(undos / N).toFixed(1)}`);
  }
}
if (process.env.BANK) for (const name of LAYOUTS) for (let k = 0; k < bankSize(name); k++) console.log(prove(bankMap(name, k, 0), `${name} ${k}`));
console.log(bad ? `${bad} NOT PROVED` : 'every map proved');
process.exit(bad ? 1 : 0);
