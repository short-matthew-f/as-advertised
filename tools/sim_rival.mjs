// The 14 island battles of the campaign, with the crew, buildings and power a real campaign brings.
//   node tools/sim_rival.mjs [key=value ...]
//   n=12 runs each | sk=0,1,2 | st=2 (0 modest, 1 weak, 2 typical, 3 strong player) | un=real|none|all | only=r0v7,r0c
//   twist=0 plain battles | pick=lunch forces a card | part=0 of=2 | crew=.8 pow=.8 hp=1 weaken the player | one=1 a one-square island
import { states } from './rival_states.mjs';
import { RivalSim, rivalBot } from '../js/sim/rival.js';
import { K } from '../js/sim/rival_data.js';
const A = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
for (const k in K) if (A['K' + k]) K[k] = +A['K' + k];
const N = +(A.n || 12), SK = (A.sk || '0,1,2').split(',').map(Number), ST = (A.st || '2').split(',').map(Number);
const med = a => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, pc = v => String(Math.round(v * 100)).padStart(3) + '%';

function options(base, i) {
  const o = { ...base, seed: base.seed + i * 17 };
  if (A.un === 'none') o.un = [];
  if (A.un === 'all') o.un = undefined;
  if (A.un?.includes('+')) o.un = A.un.split('+').filter(Boolean); // un=+titan or un=fast+medic: exactly these
  if (A.twist === '0') o.twist = undefined;
  if (A.crew) o.crew = Math.max(1, Math.round(o.crew * +A.crew));
  if (A.pow) o.power *= +A.pow;
  if (A.hp) o.crewHp = +A.hp;
  if (A.one) o.mine = o.mine.filter(c => o.theirs.some(q => Math.abs(q.x - c.x) + Math.abs(q.y - c.y) === 1)).slice(0, 1).map(c => ({ x: c.x, y: c.y }));
  return o;
}
for (const st of ST) {
  const sets = Array.from({ length: Math.min(6, N) }, (_, i) => states(st, i + 1)); // six differently shaped islands
  for (let k = 0; k < sets[0].length; k++) {
    const P = sets[0][k];
    if (A.only && !A.only.split(',').includes(P.id)) continue;
    if (A.of && k % +A.of !== +(A.part || 0)) continue;
    let line = `${P.id.padEnd(5)}t${String(P.tier).padEnd(2)} ${(P.twist || '').padEnd(8)} st${st}`;
    const FT = [], FL = [], FF = [];
    for (const sk of SK) {
      const LL = [], c = { w: 0, stars: 0, three: 0, left: 0, keep: 0, par: 0, flips: 0, best: 0, sea: 0, down: 0, bonus: 0, close: 0 }, T = []; let par = 0;
      for (let i = 0; i < N; i++) {
        const s = new RivalSim(options(sets[i % sets.length][k], i)); let f = 0;
        let forced = !A.pick; // pick=: the first card is this one, whatever was dealt
        while (!s.over && f++ < 30 * 400) { if (!forced && s.offer) { forced = true; s.offer = null; if (A.pick !== 'none') s.learn(A.pick); } rivalBot(s, sk); s.update(1 / 30); s.ev.length = 0; }
        const r = s.result(); T.push(s.t); par = s.par(); c.down += s.st.down; c.flips += s.st.flips; c.best += s.st.best; c.sea += s.st.sea;
        if (!r.win) continue;
        FT.push(s.t); FL.push(s.st.lost / s.n0); FF.push(s.flags[0].hp / s.flags[0].max); c.w++; LL.push(s.st.lost / s.n0); c.stars += r.stars; c.three += r.stars === 3; c.left += r.left / r.crew0; c.keep += r.crit[1][1]; c.par += r.crit[2][1]; c.bonus += r.bonus;
        if (s.flags[0].hp < s.flags[0].max * .5 || r.left < r.crew0 * .35) c.close++;
      }
      const q = c.w || 1;
      line += ` | sk${sk} ${pc(c.w / N)} *${(c.stars / q).toFixed(1)} 3*${pc(c.three / q)} ${med(T).toFixed(0).padStart(3)}s/${par} keep${pc(c.keep / q)} par${pc(c.par / q)} left ${(c.left / q).toFixed(2)} lost ${med(LL).toFixed(2)} ch ${(c.best / N).toFixed(0)} sea ${(c.sea / N).toFixed(0)} dn ${(c.down / N).toFixed(1)} cl${c.close}`;
    }
    if (A.fit) { const p = (a, k) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0; line = `${(P.twist || 'plain').padEnd(9)} ${FT.length}/${N} time p60 ${p(FT, .6).toFixed(0)} p75 ${p(FT, .75).toFixed(0)}  lost p60 ${p(FL, .6).toFixed(2)} p75 ${p(FL, .75).toFixed(2)}  flag p30 ${p(FF, .3).toFixed(2)} p50 ${p(FF, .5).toFixed(2)}`; }
    console.log(line);
  }
}
