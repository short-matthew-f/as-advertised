// How hard the vaults really are. Every vault on the map with its own seed and twist, played by the bots.
//   node game/tools/sim_vault.mjs [visits] [skill,skill] [part of]     nothing unlocked, and everything unlocked
//   MODE=picks : always the plain board against always the marked one (no option may be a trap)
//   ONLY=6,9 : just these tiers. UN=nothing : skip the runs with everything unlocked
//   MODE=free  : the three random vaults of free play
//   FROM=100 : other visitors. A rate only counts when two separate ranges agree.
import { HeistSim, vaultBot, POOL } from '../js/sim/vault_run.js';
import { readFileSync } from 'node:fs';
const [visits = 40, skills = '0,1,2', part = 0, of = 1] = process.argv.slice(2);
const src = readFileSync(new URL('../js/data/world.js', import.meta.url), 'utf8'), P = eval(src.slice(src.indexOf('\nconst P = [') + 11, src.indexOf(';\nconst RV')));
const vaults = P.flatMap((l, r) => l.map(([kind, tier, name, twist], i) => ({ kind, tier, name, twist, region: r, seed: 1000 + r * 100 + i * 7 }))).filter(p => p.kind === 'vault');

export function visit(o, skill) {
  const s = new HeistSim({ ...o, quick: 1 }); let g = 0;
  while (!s.over && g++ < 60 * 900) { vaultBot(s, skill); s.update(); s.ev.length = 0; }
  const r = s.result(); return { s, win: r.win, stars: r.crit.map(c => c[1]), n: r.n, par: s.par, t: s.t, bonus: r.bonus, stuck: !s.over };
}
const pct = (a, n) => String(Math.round(100 * a / Math.max(1, n))).padStart(3) + '%';
export function table(label, opts, skill) {
  let w = 0, s2 = 0, s3 = 0, all = 0, t = 0, falls = 0, resets = 0, carried = 0, n = 0, marks = 0, bonus = 0, stuck = 0, x = 0; const why = {};
  for (const o of opts) {
    const r = visit(o, skill); stuck += r.stuck; falls += r.s.falls; resets += r.s.resets; marks += r.s.marks;
    if (!r.win) { why[r.s.why] = (why[r.s.why] || 0) + 1; continue; }
    w++; t += r.t; s2 += r.stars[1]; s3 += r.stars[2]; all += r.stars[1] && r.stars[2]; carried += r.s.carried; n += r.n; bonus += r.bonus; x += r.n / r.par;
  }
  const m = opts.length, W = Math.max(1, w);
  console.log(`${label.padEnd(26)} s${skill} win ${pct(w, m)} | calm ${pct(s2, w)} rich ${pct(s3, w)} all ${pct(all, w)} | spills ${(falls / m).toFixed(1)} restarts ${(resets / m).toFixed(1)} marked ${(marks / m).toFixed(1)} | carried ${(carried / W).toFixed(0)} home ${(n / W).toFixed(0)} = ${(x / W).toFixed(2)} of par | ${(t / W).toFixed(0)}s | bonus ${(bonus / W).toFixed(0)}${stuck ? ' STUCK ' + stuck : ''} ${JSON.stringify(why)}`);
}
if (process.argv[1].endsWith('sim_vault.mjs')) {
  const N = +visits, mode = process.env.MODE, each = f => Array.from({ length: N }, (_, k) => f(k + (+process.env.FROM || 0)));
  if (mode === 'free') { for (let tier = 1; tier < 14; tier += 4) if (!process.env.ONLY || process.env.ONLY.split(',').includes(String(tier))) for (const sk of skills) if (sk !== ',') table(`free tier ${tier}`, each(k => ({ tier, region: Math.min(4, Math.ceil(tier / 3)), seed: 1 + k * 37, bot: k })), +sk); }
  else for (const [i, p] of vaults.entries()) if (i % of == part && (!process.env.ONLY || process.env.ONLY.split(',').includes(String(p.tier)))) for (const sk of skills.split(',')) {
    if (mode === 'picks') { for (const like of [0, 1]) table(`t${p.tier} ${p.twist || 'plain'} ${like ? 'always marked' : 'always plain'}`, each(k => ({ ...p, un: [], bot: k, like })), +sk); continue; }
    for (const un of process.env.UN === 'nothing' ? [[]] : [[], undefined]) table(`t${p.tier} ${p.twist || 'plain'} ${un ? 'nothing' : 'everything'}`, each(k => ({ ...p, un, bot: k })), +sk);
  }
  if (part == 0 && !mode) console.log(`${POOL.length} boards: ` + Object.entries(POOL.reduce((a, b) => { const k = b.things.length > 1 ? 'mixed' : b.things[0] || 'old'; a[k] = (a[k] || 0) + 1; return a; }, {})).map(q => q.join(' ')).join(', '));
}
