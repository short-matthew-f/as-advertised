// Balance of the Mill. node tools/sim_mill.mjs [runs] [tier] [skills]     each tier has the rule of its sea; TWIST=none for none
import { MillSim, millBot, DT } from '../js/sim/mill.js';
const N = +process.argv[2] || 24, tiers = (process.argv[3] || '2').split(',').map(Number), sk = (process.argv[4] || '-1,0,1,2').split(',').map(Number);
const TW = { 4: 'pairs', 7: 'ab', 10: 'scroll', 13: 'junk' };
const med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, pc = (a, b) => Math.round(a / Math.max(1, b) * 100) + '%';
for (const tier of tiers) for (const k of sk) {
  let w = 0, st = 0, three = 0, full = 0, half = 0, golds = 0, jams = 0, wv = 0; const T = [], low = [], best = [], why = {};
  for (let i = 0; i < N; i++) {
    const s = new MillSim({ twist: process.env.TWIST || TW[tier], tier, region: Math.min(4, Math.floor(tier / 3)), seed: +(process.env.SEED0 || 11) + i * 37, un: [], edition: +process.env.ED || 1, endless: !!process.env.ENDLESS }); while (!s.over && s.t < (process.env.ENDLESS ? 1500 : 700)) { millBot(s, k, DT); s.update(DT); s.ev.length = 0; }
    const r = s.result(); if (r.win) { w++; st += r.stars; three += r.stars === 3; T.push(s.t); half += r.crit[1][1]; } else why[s.over ? r.why : 'time'] = (why[s.over ? r.why : 'time'] || 0) + 1; full += s.fulls > 0; low.push(s.low); best.push(s.best); golds += s.golds; jams += s.jams; wv += s.wave;
  }
  console.log(`tier ${tier} bot ${String(k).padStart(2)}  win ${pc(w, N).padStart(4)}  3 stars ${pc(three, w).padStart(4)}  half ${pc(half, w)} full ${pc(full, N)}  ${med(T).toFixed(0)}s  lowest wall ${low.sort((x, y) => x - y) && [.1, .25, .5, .75].map(q => low[Math.floor(low.length * q)].toFixed(0)).join('/')}  floor ${med(best).toFixed(1)}/s  perfect ${(golds / N).toFixed(1)} burst ${(jams / N).toFixed(1)} wave ${(wv / N).toFixed(1)} ${JSON.stringify(why)}`);
}
