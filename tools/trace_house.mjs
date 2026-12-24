// One house, told as a story. node trace_house.mjs tier skill seed [twist] [un: all|none] [tool]
import { HouseSim, houseBot } from '../js/sim/house.js';
const [tier, sk, seed] = process.argv.slice(2, 5).map(Number), [twist, un, tool] = process.argv.slice(5);
const s = new HouseSim({ tier, seed, twist: twist && twist !== '-' ? twist : undefined, un: un === 'none' ? [] : undefined, tool }); let n = 0;
const quiet = ['noise', 'step', 'hammer', 'freeze', 'lordstep', 'knock', 'ring', 'lightning'];
while (!s.over && s.t < 600) {
  houseBot(s, sk); s.update(1 / 30);
  for (const e of s.ev) if (!quiet.includes(e.e)) console.log(s.t.toFixed(1).padStart(6), e.e, e.id || e.it || e.q?.type || e.s?.k || '', e.n ?? '', e.hp?.toFixed(2) ?? '', 'hp ' + s.h.hp);
  s.ev.length = 0;
  if (++n % 90 === 0) console.log('       at', s.h.x.toFixed(1), s.h.y.toFixed(1), 'bat', s.h.bat.toFixed(2), 'bulbs', s.bulbs, 'near', s.nb?.k, s._b.goal?.k, 'lit', s.lit, s.safe ? 'safe' : '', s.husks.map(k => k.k[0] + ':' + k.st + (k.frozen ? '*' : '') + Math.hypot(k.x - s.h.x, k.y - s.h.y).toFixed(0)).join(' '), s.lord ? 'LORD ' + s.lord.st + Math.hypot(s.lord.x - s.h.x, s.lord.y - s.h.y).toFixed(0) : '');
}
console.log(s.over, s.t.toFixed(0), JSON.stringify(s.result()));
