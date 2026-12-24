// Balance of the Quest: every place with its real tier, seed and twist, three kinds of player, many times over.
// node tools/sim_quest.mjs [runs] [tier]
const { QuestGame, QuestBot, playStep, mapOf, replay, solve, fresh } = await import('../js/sim/quest.js');
const N = +(process.argv[2] || 200), only = process.argv[3];
const PLACES = [{ tier: 1, seed: 1035, region: 0, name: 'My Grandma Passed This' }];
const pc = x => (x * 100).toFixed(0).padStart(3) + '%', med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
for (const p of PLACES) {
  if (only && +only !== p.tier) continue;
  const M = mapOf(p), r = replay(M, M.route);
  console.log(`t${p.tier} ${p.name}: ${M.spots.length} spots, boss ${M.boss}, him ${M.him.n}, best ${M.best} (replayed ${r?.won ? r.n : 'FAILED'}), goal ${M.goal}, ${M.work} states`);
  for (const skill of [0, 1, 2]) {
    let win = 0, three = 0, falls = 0, undos = 0;
    const taps = [], steps = [], ends = [], hunted = [], close = [], turnAt = [], tight = [];
    for (let i = 0; i < N; i++) {
      const g = new QuestGame({ ...p, un: [] }), b = new QuestBot(skill, i + 1);
      let k = 0, h = 0;
      while (!g.over && k < 400) {
        const was = g.st;
        if (!playStep(g, b)) break;
        k++;
        if (g.st.hs === 1 && g.st.n <= g.st.m) h++;
        if (was.hs === 1 && was.n <= was.m && (g.st.hs === 2 || g.st.n > g.st.m)) turnAt.push(k);
      }
      const q = g.result();
      if (q.win) { win++; ends.push(q.n); taps.push(k); steps.push(g.st.t); hunted.push(h); tight.push(q.n / M.best); }
      if (q.stars === 3) three++;
      falls += g.falls;
      undos += g.undos;
    }
    console.log(`  skill ${skill}: wins ${pc(win / N)}  three stars ${pc(three / Math.max(1, win))} of wins  ends with ${med(ends)} (${pc(med(tight))} of best)  taps ${med(taps)}  steps ${med(steps)}  hunted for ${med(hunted)} taps, turned at tap ${med(turnAt)}  falls ${(falls / N).toFixed(2)}  undos ${(undos / N).toFixed(1)}`);
  }
}
