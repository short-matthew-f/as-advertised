// How hard the Pour really is.
//   node game/tools/sim_pour.mjs [runs] [skills] [part of]     TIER=1  only that level    UN=all : everything unlocked too    UN=steps : every rung of the ladder
//   MODE=picks : win rate for always taking one piece when it is offered (none may be a trap)
//   hit / below half: in how many wins the fence was bitten at all, and in how many it was ever down to less than half
//   MODE=run   : one run, line by line       EFF=1 : wave by wave    LOST=1 : for somebody who has lost here once
//   MODE=sizes : how many come in each wave, and what each half of him takes, over all bots and seeds; and whether as many come as he says. The same level must bring exactly the same ones at every try, whoever plays
import { PourSim, pourBot, PIECES, FENCE } from '../js/sim/pour.js';
const [N = 40, skills = '0,1,2', part = 0, of = 1] = process.argv.slice(2), E = process.env;
const ALL = ['hot', 'spare', 'funnel', 'quick', 'pull', 'start', 'x5', 'barrel']; // a full mastery ladder
export const places = [['plain', 1], ['pins', 3], ['halves', 6], ['belt', 9], ['divide', 12]].map(([twist, tier], region) => ({ twist, tier, region, seed: 1000 + region * 100 }));
export function run(o, skill, max = 420) {
  const s = new PourSim({ un: [], lost: +E.LOST || 0, ...o }), log = { live: 0, first: null, waves: [], hurt: 0, gate: 0, dry: 0, fight: 0 }; let f = 0, front = 9, w0 = s.fence.hp, at = 0; log.low = 1;
  while (!s.over && f++ < max * 60) {
    pourBot(s, skill); s.update(1 / 60); log.low = Math.min(log.low, s.fence.hp / s.fence.max); log.live = Math.max(log.live, s.f.live);
    if (!s.busy && s.foes.length) { log.fight++; if (s.stock < 1) log.dry++; if (s.state === 'wave' && s.foes.some(q => q.at)) { log.gate++; if (s.pouring) log.both = 1; } for (const q of s.foes) if (!q.boss) front = Math.min(front, q.x); }
    for (const e of s.ev) {
      if (e.e === 'gnaw') log.hurt += e.k;
      if (e.e === 'star') log.star = s.t; if (e.e === 'offer') log.offer ??= s.t; if (e.e === 'catch' && e.n >= 1000 && log.first == null) log.first = s.t;
      if (e.e === 'wave') { log.waves.push({ t: s.t, sup: s.supply, value: s.value, made: s.makes }); front = 9; w0 = s.fence.hp; at = s.t; }
      if (e.e === 'drop' && e.refused) log.refused = (log.refused || 0) + 1;
      if (e.e === 'catch') { const w = log.waves.at(-1); if (w && s.state === 'wave') w.got = (w.got || 0) + e.v; if (s.flood > 0) log.fl = (log.fl || 0) + e.v; }
      if (e.e === 'clear') Object.assign(log.waves.at(-1), { sec: s.t - at, front, hurt: w0 - s.fence.hp, left: s.stock });
      if (e.e === 'boss') log.boss = s.t; if (e.e === 'flood') log.flood ||= s.t; if (e.e === 'bossdead') log.dead = s.t;
    }
    s.ev.length = 0;
  }
  return { s, r: s.result(), t: s.t, stuck: !s.over, log };
}
const pc = (a, n) => String(Math.round(100 * a / Math.max(1, n))).padStart(3) + '%', med = a => { a = a.filter(x => x != null).sort((x, y) => x - y); return a[a.length >> 1] ?? 0; };
export function table(label, opts, skill) {
  const R = opts.map(o => run(o, skill)), W = R.filter(q => q.r.win), n = R.length, why = {}; for (const q of R) if (!q.r.win) { const k = (q.s.because || 'time').replace(/[\d,]+/g, 'N') + (q.log.flood ? ' (barrel)' : q.log.boss ? ' (him)' : ' (wave ' + q.s.wave + ')'); why[k] = (why[k] || 0) + 1; }
  const big = q => Math.max(q.s.best, q.r.facts[1].v || 0) >= 1000;
  console.log(`${label.padEnd(20)} s${skill} win ${pc(W.length, n)} | half ${pc(W.filter(q => q.r.crit[1][1]).length, W.length)} rich ${pc(W.filter(q => q.r.crit[2][1]).length, W.length)} all ${pc(W.filter(q => q.r.stars === 3).length, W.length)} | hit ${pc(W.filter(q => q.log.hurt > 2).length, W.length)} below half ${pc(W.filter(q => q.log.low < .5).length, W.length)} | ${med(W.map(q => q.t)).toFixed(0)}s, first choice ${med(R.map(q => q.log.offer)).toFixed(0)}s, fence ${med(W.map(q => q.s.fence.hp)).toFixed(0)} hurt ${med(R.map(q => q.log.hurt)).toFixed(0)} at the fence ${med(R.map(q => q.log.gate / 60)).toFixed(1)}s, while pouring ${pc(R.filter(q => q.log.both).length, n)} | cup ${med(R.map(q => q.s.best)).toFixed(0)} barrel ${med(R.map(q => q.r.facts[1].v)).toFixed(0)} thousand ${pc(W.filter(big).length, W.length)} worth ${med(R.map(q => q.s.value)).toFixed(0)} balls ${Math.max(...R.map(q => q.log.live))} stuck ${R.filter(q => q.stuck).length} ${JSON.stringify(why)}`);
  if (E.CUPS) { const c = R.map(q => Math.round(q.s.best)).sort((a, b) => a - b); console.log('   best cups, tenths: ' + [.1, .2, .3, .4, .5, .6, .7, .8, .9].map(k => c[Math.floor(k * n)]).join(' ')); const b = R.map(q => Math.round(q.r.facts[1].v || 0)).sort((a, b) => a - b); console.log('   barrels, tenths: ' + [.1, .2, .3, .4, .5, .6, .7, .8, .9].map(k => b[Math.floor(k * n)]).join(' ')); }
  if (E.EFF) { const L = [0, 1, 2, 3, 4].map(i => R.map(q => q.log.waves[i]).filter(q => q?.sec)); console.log('   ' + L.map((a, i) => `w${i + 1} ${med(a.map(q => q.sec)).toFixed(0)}s worth ${med(a.map(q => q.value)).toFixed(1)} share ${med(a.map(q => q.got / q.sec / q.value / q.sup)).toFixed(2)} front ${med(a.map(q => q.front)).toFixed(1)} hurt ${med(a.map(q => q.hurt)).toFixed(0)} left ${med(a.map(q => q.left)).toFixed(0)}`).join(' | ') + ` | him ${med(R.map(q => q.log.flood && q.log.flood - q.log.boss)).toFixed(0)}s barrel ${med(R.map(q => q.log.dead && q.log.dead - q.log.flood)).toFixed(1)}s refused ${med(R.map(q => q.log.refused)).toFixed(0)} flood/worth ${med(R.map(q => q.log.fl / q.s.value / 400)).toFixed(2)} | gear ${med(R.map(q => q.s.gears))} star at ${med(R.map(q => q.log.star)).toFixed(0)}s fence edge ${FENCE}`); }
}
if (process.argv[1].endsWith('sim_pour.mjs')) {
  const list = E.TIER ? places.filter(p => p.tier == E.TIER) : places, seeds = p => Array.from({ length: +N }, (_, k) => ({ ...p, seed: p.seed + k * 31 }));
  if (E.MODE === 'run') { const { s, r, t, log } = run({ ...list[0], seed: +(E.SEED || 1000) }, +skills); console.log(r, t.toFixed(1), log, s.f.sockets.map(q => q.id && q.id + q.n), 'caught', s.caught, 'lost', s.lost, 'poured', s.poured); }
  else if (E.MODE === 'sizes') { let bad = 0; for (const p of list) { const L = []; for (const sk of [0, 1, 2, 3]) for (const o of seeds(p)) { const s = new PourSim({ un: [], ...o }), was = s.group.bind(s); let f = 0, sum = 0, say = 0; s.group = (t, hp, ...r) => { sum += hp; was(t, hp, ...r); }; while (!s.over && !(s.boss?.stage > 1) && f++ < 9e4) { pourBot(s, sk); s.fence.hp = s.fence.max; s.update(1 / 60); for (const e of s.ev) { if (e.e === 'wave') { (L[e.n - 1] ||= []).push(say = e.size); sum = 0; } if (e.e === 'clear' && Math.abs(sum - say) > 1) { bad++; console.log(`t${p.tier} wave ${e.wave}: says ${say}, ${sum.toFixed(0)} came`); } if (e.e === 'boss') (L[5] ||= []).push(Math.round(e.b.max)); if (e.e === 'flood') (L[6] ||= []).push(Math.round(s.boss.max)); } s.ev.length = 0; } }
    console.log(`t${p.tier}`.padEnd(5) + L.map((a, i) => { const lo = Math.min(...a), hi = Math.max(...a); if (hi !== lo) bad++; return `${i > 4 ? 'his half ' + (i - 4) : 'w' + (i + 1)} ${lo}${hi === lo ? '' : ' to ' + hi}`; }).join(' | ')); } console.log(bad ? 'BAD ' + bad : 'SIZES OK'); process.exitCode = bad ? 1 : 0; }
  else if (E.MODE === 'picks') { let i = 0; for (const p of list) for (const id of Object.keys(PIECES)) if (i++ % of == part) for (const sk of skills.split(',')) table(`t${p.tier} likes ${id}`, seeds(p).map(o => ({ ...o, like: id, ...(E.UN === 'all' ? { un: ALL } : {}) })), +sk); }
  else { let i = 0; for (const p of list) for (const [as, un] of E.UN === 'steps' ? [1, 2, 3, 4, 5, 6, 7, 8].map(k => [' rung ' + k, ALL.slice(0, k)]) : E.UN === 'all' ? [['', []], [' +pieces', undefined], [' +all', ALL]] : [['', []]]) for (const sk of skills.split(',')) if (i++ % of == part) table(`t${p.tier} ${p.twist}${as}`, seeds(p).map(o => ({ ...o, un })), +sk); }
}
