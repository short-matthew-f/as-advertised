// How hard the Pour really is.
//   node game/tools/sim_pour.mjs [runs] [skills] [part of]     UN=all : everything unlocked too
//   MODE=picks : win rate for always taking one piece when it is offered (none may be a trap)
//   MODE=run   : one run, line by line
import { PourSim, pourBot, PIECES } from '../js/sim/pour.js';
const [N = 40, skills = '0,1,2', part = 0, of = 1] = process.argv.slice(2), E = process.env;
const places = [{ tier: 1, region: 0, seed: 1000 }, { tier: 3, region: 1, seed: 1100 }, { tier: 6, region: 2, seed: 1200 }, { tier: 9, region: 3, seed: 1300 }, { tier: 12, region: 4, seed: 1400 }];
export function run(o, skill, max = 420) {
  const s = new PourSim({ un: [], ...o }), log = { live: 0, first: null, waves: [] }; let f = 0;
  while (!s.over && f++ < max * 60) {
    pourBot(s, skill); s.update(1 / 60); if (!s.busy && s.foes.length) { log.fight = (log.fight || 0) + 1; if (s.stock < 1) log.dry = (log.dry || 0) + 1; } log.live = Math.max(log.live, s.f.live);
    for (const e of s.ev) {
      if (e.e === 'clear' || e.e === 'flood' || e.e === 'end') { const a = log.at || { c: 0, p: 0, t: 0 }; log.eff ||= []; log.eff.push([(s.caught - a.c) / Math.max(1, s.poured - a.p) / s.value, s.t - a.t, (s.poured - a.p)]); log.at = { c: s.caught, p: s.poured, t: s.t }; } if (e.e === 'clear') (log.left ||= []).push(s.stock); if (e.e === 'gnaw') log.hurt = (log.hurt || 0) + e.k;
      if (e.e === 'poured' && e.p.out >= 1000 && log.first == null) log.first = s.t;
      if (e.e === 'wave') log.waves.push({ n: e.n, t: s.t, value: s.value, hp: s.q.reduce((a, q) => a + q.hp, 0) });
      if (e.e === 'boss') log.boss = s.t; if (e.e === 'flood') log.flood = s.t;
    }
    s.ev.length = 0;
  }
  return { s, r: s.result(), t: s.t, stuck: !s.over, log };
}
const pc = (a, n) => String(Math.round(100 * a / Math.max(1, n))).padStart(3) + '%', med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
export function table(label, opts, skill) {
  let w = 0, half = 0, rich = 0, all = 0, stuck = 0; const T = [], F = [], B = [], C = [], L = [], Fl = [], Live = [], H = [], EF = [], W = [], why = {}, V = [], DR = [], LE = [], FI = [], BE = {}; let TH = 0;
  for (const o of opts) {
    const { s, r, t, stuck: x, log } = run(o, skill); stuck += x; DR.push(log.dry / log.fight); (log.left || []).forEach((e, i) => (LE[i] ||= []).push(e)); if (log.first) FI.push(log.first); if (r.win && Math.max(s.best, r.facts[1].v || 0) >= 1000) TH++; if (!r.win) BE[(s.because || '').replace(/[\d,]+/g, 'N')] = (BE[(s.because || '').replace(/[\d,]+/g, 'N')] || 0) + 1; B.push(s.best); C.push(s.cleanest); Fl.push(r.facts[1].v || 0); Live.push(log.live); V.push(s.value); H.push(log.hurt || 0); log.waves.forEach((e, i) => (W[i] ||= []).push(e.value)); (log.eff || []).forEach((e, i) => (EF[i] ||= []).push(e));
    if (r.win) { w++; T.push(t); F.push(s.fence.hp); half += r.crit[1][1]; rich += r.crit[2][1]; all += r.stars === 3; } else { L.push(t); const k = (r.why || 'time') + (log.flood ? ' in the flood' : log.boss ? ' at him' : ' wave ' + s.wave); why[k] = (why[k] || 0) + 1; }
  }
  const n = opts.length;
  console.log(`${label.padEnd(22)} s${skill} win ${pc(w, n)} | half ${pc(half, w)} rich ${pc(rich, w)} all ${pc(all, w)} | ${med(T).toFixed(0)}s fence ${med(F).toFixed(0)} | best cup ${med(B).toFixed(0)} flood ${med(Fl).toFixed(0)} clean ${med(C)} worth ${med(V).toFixed(1)} balls ${Math.max(...Live)} hurt ${[.25, .5, .75].map(q => H.sort((a, b) => a - b)[Math.floor(H.length * q)].toFixed(0)).join('/')}${stuck ? ' STUCK ' + stuck : ''} ${JSON.stringify(why)}`);
  if (E.EFF) console.log('   dry ' + med(DR).toFixed(2) + ' left ' + LE.map(a => med(a).toFixed(0)).join(' ') + ' first 1000 ' + med(FI).toFixed(0) + 's in ' + FI.length + ' | wins with a thousand in the tray, barrel included: ' + pc(TH, w) + ' ' + JSON.stringify(BE) + '\n   ' + EF.map((a, i) => `part ${i + 1}: ${med(a.map(e => e[0])).toFixed(2)} of worth, ${med(a.map(e => e[1])).toFixed(0)}s, ${med(a.map(e => e[2])).toFixed(0)} balls`).join(' | ') + '\n   worth by wave ' + W.map(a => med(a).toFixed(1)).join(' '));
}
if (process.argv[1].endsWith('sim_pour.mjs')) {
  const list = E.TIER ? places.filter(p => p.tier == E.TIER) : places, seeds = p => Array.from({ length: +N }, (_, k) => ({ ...p, seed: p.seed + k * 31 }));
  if (E.MODE === 'run') { const { s, r, t, log } = run({ ...list[0], seed: +(E.SEED || 1000) }, +skills); console.log(r, t.toFixed(1), log, s.f.sockets.map(q => q.id && q.id + q.n), 'caught', s.caught, 'lost', s.lost, 'poured', s.poured); }
  else if (E.MODE === 'picks') { let i = 0; for (const p of list) for (const id of Object.keys(PIECES)) if (i++ % of == part) for (const sk of skills.split(',')) table(`t${p.tier} likes ${id}`, seeds(p).map(o => ({ ...o, like: id })), +sk); }
  else { let i = 0; for (const p of list) for (const un of E.UN === 'all' ? [[], undefined] : [[]]) for (const sk of skills.split(',')) if (i++ % of == part) table(`t${p.tier} ${un ? 'nothing' : 'everything'}`, seeds(p).map(o => ({ ...o, un })), +sk); }
}
