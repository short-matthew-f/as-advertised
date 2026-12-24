// Balance of the Quest: every place with its real tier, seed and twist, three kinds of player, many times over.
// node tools/sim_quest.mjs [runs] [tier]
const { QuestGame, QuestBot, playStep, mapOf, replay, clear } = await import('../js/sim/quest.js');
const N = +(process.argv[2] || 200), only = process.argv[3];
const PLACES = [{ tier: 1, seed: 1035, region: 0, name: 'My Grandma Passed This' }];
const pc = x => (x * 100).toFixed(0).padStart(3) + '%', med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
for (const p of PLACES) {
  if (only && +only !== p.tier) continue;
  const M = mapOf(p), r = replay(M, M.route);
  console.log(`t${p.tier} ${p.name}: ${M.spots.length} spots, boss ${M.boss}, him ${M.him.n}, best ${M.best} (replayed ${r?.won ? r.n : 'FAILED'}), goal ${M.goal}, ${M.work} states`);
  // The obvious way to play: always the biggest number to be had without being caught, and the bell when nothing else is left.
  for (const [name, ring] of [['greedy', false], ['greedy, rings as soon as it wins', true]]) {
    const g = new QuestGame({ ...p, un: [] });
    for (let k = 0; k < 80 && !g.over; k++) {
      const all = M.spots.map((q, i) => ({ i, p: g.look(i) })).filter(q => !q.p.why && !q.p.caught && q.i !== g.st.at), bell = all.find(q => q.i === M.gate);
      const best = all.filter(q => q.i !== M.gate && q.p.got > 0).sort((a, b) => b.p.after - a.p.after || a.p.k - b.p.k)[0] || all.filter(q => q.i !== M.gate && !clear(M, g.st, q.i)).sort((a, b) => a.p.k - b.p.k)[0];
      const go = (ring && bell) || best || bell;
      if (!go || g.tap(go.i).r !== 'ok') break;
    }
    console.log(`  ${name}: ${g.over > 0 ? `rings with ${g.st.n} (${pc(g.st.n / M.best)} of best)` : `stuck at ${g.st.n}, him ${g.st.m || M.him.n}, spots left ${M.spots.filter((q, i) => !['empty', 'gate'].includes(q.k) && !g.look(i).path && i !== g.st.at).length}`}`);
  }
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
