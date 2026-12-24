// The Dark House, balance. Every real place with its real tier, seed and twist, plus the finale and the house of the day.
// node sim_house.mjs [N=16] [filter: t0 | t2 | t5 | t7 | t10 | finale | day2 ...] [un: all | none | both | rung+rung] [tool | nothing]
import { HouseSim, houseBot, TOOLS } from '../js/sim/house.js';
const [, , N = 16, only = '', un = 'both', tool] = process.argv;
const PLACES = [['t0', 0, 104, 'none', 'Abandoned Starter Home'], ['t2', 2, 113, 'lodgers', 'Sublet, Dark'], ['t5', 5, 122, 'flicker', 'Fixer-Upper'], ['t7', 7, 131, 'landlord', 'Tenancy Agreement'], ['t10', 10, 142, 'mimic', 'Model Home'], ['finale', 9, 920, 'none', 'In his ear'], ['day2', 2, 40, 'none', 'House of the day'], ['day5', 5, 41, 'none', 'House of the day'], ['day8', 8, 42, 'none', 'House of the day'], ['day9', 9, 43, 'none', 'House of the day']];
const SEED = { t0: 1028, t2: 1121, t5: 1221, t7: 1314, t10: 1421, finale: 9201 };
// What a normal island brings along by then.
const gear = (id, d) => ({ hearts: (d >= 5 ? 4 : 3) + (id === 'finale' ? 1 : 0), battery: 1 / (1 + d * .03), quiet: d > 6 ? .8 : 1 });
export function play(o, skill, cap = 900) {
  const s = new HouseSim(o); let tripAt = 0;
  if (o.tool) { s.offer = null; s.tools = o.tool === 'nothing' ? [] : [{ id: o.tool, n: TOOLS[o.tool].n }]; } // forced, whatever the porch had
  s.used = 0;
  while (!s.over && s.t < cap) {
    houseBot(s, skill); s.update(1 / 30);
    for (const e of s.ev) { if (e.e === 'trip') tripAt = s.t; if (e.e === 'tool') s.used++; if (e.e === 'siege') s.knocked = 1; if (e.e === 'burst' && s.siege?.D === e.D) s.gotIn = 1; }
    s.ev.length = 0;
    if (!Number.isFinite(s.h.x + s.h.y)) throw Error('lost the player');
    if (s._b.n % 300 === 0) { const F = s.flow(s.h.x, s.h.y); for (const q of [...s.rooms.map(q => ({ x: q.fx.x + .6, y: q.fx.y + .6 })), ...s.lodgers.filter(l => l.st === 'hid').map(l => ({ x: s.front(l.f)[0], y: s.front(l.f)[1] })), ...s.boxes]) if (s.at(F, q.x, q.y) < 0 && !s.isSolid(q.x, q.y)) throw Error('cannot reach ' + JSON.stringify(q)); }
  }
  return { s, r: s.result(), tripAt, fin: tripAt ? s.t - tripAt : 0 };
}
const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0, pc = (a, b) => String(Math.round(a / (b || 1) * 100)).padStart(3) + '%';
if (process.argv[1].endsWith('sim_house.mjs')) for (const [id, tier, , twist, name] of PLACES) {
  if (only && !only.split(',').includes(id)) continue;
  for (const U of un === 'both' ? ['none', 'all'] : [un]) for (const sk of (process.env.SK || '0,1,2').split(',').map(Number)) {
    let w = 0, st = 0, three = 0, g2 = 0, ph = 0, hits = 0, stuck = 0, saved = 0, scares = 0, few = 0, used = 0, calm = 0, knocked = 0, gotIn = 0, whole = 0, inFin = 0, helped = 0; const T = [], FT = [], M = [], why = {}, len = [], seed0 = SEED[id];
    for (let i = 0; i < +N; i++) {
      const o = { tier, twist: twist === 'none' ? undefined : twist, seed: seed0 ? seed0 + i * (id === 'finale' ? 13 : 31) : (20400 + i * 7) * 17, un: U === 'none' ? [] : U === 'all' ? undefined : U.split('+'), tool, ...gear(id, tier) }, { s, r, tripAt, fin } = play(o, sk);
      hits += s.hits; saved += s.saved; used += s.used; knocked += s.knocked || 0; gotIn += s.gotIn || 0; whole += !s.hits; scares += s.scares; calm += r.win && !s.scares; few += r.win && s.hits < 3; helped += s.helped || 0; if (tripAt) { inFin++; len.push(s.runLen); }
      if (r.win) { w++; st += r.stars; three += r.stars === 3; g2 += r.crit[1][1]; ph += s.photo; T.push(s.t); FT.push(fin); M.push(s.margin); } else if (!s.over) stuck++; else { const k = (tripAt ? 'run:' : '') + s.why; why[k] = (why[k] || 0) + 1; }
    }
    console.log(`${id.padEnd(6)} ${U.padEnd(4)} sk${sk} win ${pc(w, N)} | of wins: 3 stars ${pc(three, w)} own ${pc(g2, w)} photo ${pc(ph, w)} | time ${Math.round(med(T))}s finish ${Math.round(med(FT))}s run ${med(len)} he was ${med(M)} | hits ${(hits / N).toFixed(1)} saved ${(saved / N).toFixed(1)} scared ${(scares / N).toFixed(1)} calm ${pc(calm, w)} hits<3 ${pc(few, w)} helped ${helped} tools used ${(used / N).toFixed(1)} stuck ${stuck}${tier ? '' : ` scare ${pc(knocked, N)} got in ${pc(gotIn, N)} never hurt ${pc(whole, N)}`} ${JSON.stringify(why)}`);
  }
}
