// Balance bench for the Bridge. No graphics. One process per part, so parts can run side by side.
//   places [real|none|all] [N] [skills] [from-to]   every real bridge with its own tier, seed and twist, at the strength a campaign player has there
//   dps                      what every gun and upgrade really does, next to what the rules believe
//   picks   [N] [tier]       win rate and crew with each upgrade forced on: no option may be a trap
//   guns    [N] [tier] [twist] the same for each weapon, plain and evolved
//   endless [N]              waves reached
//   rush    [N]              does using Rush ever hurt?
//   red                      seconds of steady fire before a red gate reaches zero. The rule: about 1.7, for every gun and any crew
globalThis.localStorage ??= { getItem: () => null, setItem() { }, removeItem() { } };
globalThis.document ??= { addEventListener() { }, hidden: false }; globalThis.addEventListener ??= () => { };
const { BridgeSim, bridgeBot, WEAPONS, EVO, UPS } = await import('../js/sim/bridge.js');
const { MASTERY } = await import('../js/data/mastery.js');
const src = (await import('node:fs')).readFileSync(new URL('../js/data/world.js', import.meta.url), 'utf8');
const P = eval(src.slice(src.indexOf('\nconst P = [') + 11, src.indexOf(';\nconst RV')));
// power, extra start and mastery rung a two-star player brings (from tools/sim_campaign.mjs)
const ME = [[1, 1, 0], [1.2, 2, 1], [1.15, 3, 1], [1.47, 3, 2], [1.4, 4, 2], [1.6, 4, 3], [1.41, 6, 4], [1.7, 6, 4], [1.53, 6, 5], [1.9, 7, 6]];
export const PLACES = P.flatMap((l, r) => l.map(([kind, tier, name, twist], i) => ({ kind, tier, name, twist, r, seed: 1000 + r * 100 + i * 7 }))).filter(p => p.kind === 'bridge').map((p, i) => ({ ...p, power: ME[i][0], start: ME[i][1], rung: ME[i][2] }));
const MAX = 330;
export function play(o, sk, hook) {
  const s = new BridgeSim(o), st = { foes: 0, shots: 0, bad: 0, rushT: 0, evo: 0, bossT: 0, maxType: {} };
  while (!s.over && s.t < MAX) {
    hook?.(s); bridgeBot(s, sk);
    s.update(1 / 60); st.foes = Math.max(st.foes, s.foes.length);
    st.shots = Math.max(st.shots, s.shots.length); if (s.rushT > 0) st.rushT += 1 / 60;
    if (s.boss && !s.boss.visit) st.bossT += 1 / 60;
    for (const e of s.ev) { if (e.e === 'gate' && !e.small && e.d < 0) st.bad++; if (e.e === 'evolve') st.evo++; } s.ev.length = 0;
  }
  return { ...s.result(), t: s.t, s, ...st };
}
const opt = (p, i, un) => ({ tier: p.tier, region: p.r, boss: p.r, twist: p.twist, seed: p.seed + i * 31, power: p.power, start: p.start, un: un === 'none' ? [] : un === 'all' ? undefined : MASTERY.bridge.slice(0, p.rung).map(m => m[0]) });
const pc = (a, b) => (b ? Math.round(a / b * 100) : 0) + '%';
const [, , mode = 'places', A, B, C, D] = process.argv, avg = L => L.reduce((a, b) => a + b, 0) / (L.length || 1);

if (mode === 'none') { }
if (mode === 'places') {
  const un = A || 'real', N = +B || 24, SK = (C || '0,1,2').split(',').map(Number), [f, t] = (D || '0-9').split('-').map(Number);
  for (const p of PLACES.slice(f, t + 1)) for (const sk of SK) {
    const R = Array.from({ length: N }, (_, i) => play(opt(p, i, un), sk)), W = R.filter(r => r.win), why = {};
    for (const r of R) if (!r.win) why[r.why || 'time'] = (why[r.why || 'time'] || 0) + 1;
    console.log(`t${String(p.tier).padEnd(2)} ${(p.twist || '-').padEnd(7)} sk${sk} win ${pc(W.length, N).padStart(4)} | stars ${avg(W.map(r => r.stars)).toFixed(1)} jars ${pc(W.filter(r => r.crit[1][1]).length, W.length)} crew ${pc(W.filter(r => r.crit[2][1]).length, W.length)} all3 ${pc(W.filter(r => r.stars === 3).length, W.length)} | n ${avg(W.map(r => r.n)).toFixed(0)} of ${R[0].s.goal()} | ${avg(W.map(r => r.t)).toFixed(0)}s boss ${avg(W.map(r => r.bossT)).toFixed(0)}s | rush ${avg(R.map(r => r.rushes)).toFixed(1)} evo ${pc(R.filter(r => r.evo).length, N)} close ${avg(R.map(r => r.s.closes)).toFixed(1)} step ${avg(W.map(r => r.s.stairs?.i || 0)).toFixed(0)} badgate ${avg(R.map(r => r.bad)).toFixed(1)} | foes ${Math.max(...R.map(r => r.foes))} shots ${Math.max(...R.map(r => r.shots))} ${JSON.stringify(why).replace(/"/g, '')}`);
  }
}
if (mode === 'red') {
  for (const op of ['±', '-']) for (const w in WEAPONS) for (const evo of [0, 1]) {
    const row = [[6, 5], [30, 12], [150, 40]].map(([n, val]) => {
      const s = new BridgeSim({ tier: 8, seed: 5, region: 3 });
      s.offer = null; s.n = n; s.w = { id: w, lv: 1 }; if (evo) s.up[WEAPONS[w].evo] = 1; s.arm();
      s.next = 1e9; s.gate(-2.5, 4.8, op, op === '-' ? val : -val, 0, { grow: 1 });
      let first = 0, start = null;
      for (let i = 0; i < 600; i++) {
        s.tx = -2.5; s.update(1 / 60); s.ev.length = 0; const g = s.gates[0]; if (!g) continue;
        start ??= g.val; if (!first && g.val !== start) first = s.t;
        if (first && g.op !== '-' && g.val >= 0) return s.t - first;
      }
      return 99;
    });
    console.log(op, (evo ? EVO[w].name : WEAPONS[w].name).padEnd(15), row.map(x => x.toFixed(2)).join('  '), Math.max(...row) > 1.9 ? 'TOO SLOW' : 'ok');
  }
}
if (mode === 'dps') { // a crew of 40 against one big thing, and against an endless even flood
  const run = (w, evo, up) => {
    const mk = () => {
      const s = new BridgeSim({ tier: 5, seed: 3, start: 40, power: 1, un: undefined, plan: ['none'], demo: 0 });
      s.offer = null; s.next = 1e9;
      s.w = { id: w, lv: 1 }; if (evo) s.up[WEAPONS[w].evo] = 1;
      if (up) { s.up[up] = (s.up[up] || 0) + 1; if (up === 'ally') s.ally = 1; } s.arm();
      s.lose = () => { }; return s;
    };
    const a = mk(); a.jars.push({ x: 0, y: 13, hp: 1e9, max: 1e9, tm: 1e9, fl: 0, prize: {} });
    for (let i = 0; i < 1200; i++) { a.update(1 / 60); a.ev.length = 0; } const solid = (1e9 - a.jars[0].hp) / 20 / 40;
    const b = mk(); let dealt = 0, k = 0; const hp = 60; for (let i = 0; i < 1800; i++) { // 9 wide rows, 0.6 apart, as thick as a real flood
      if (i % 9 === 0)
        for (let c = 0; c < 7; c++)
          b.foes.push({ off: 0, type: 'grunt', x: -2.7 + c * .9 + Math.sin(i + c) * .1, y: 30, hp, max: hp, r: .42, sp: 4.6, slow: 0, burn: 0, fl: 0, ph: 0 });
      const h0 = b.foes.map(f => [f, f.hp]); b.update(1 / 60); b.ev.length = 0; b.n = 40; b.recruits = 0; if (i > 600) { k++; for (const [f, h] of h0) dealt += Math.max(0, h - Math.max(0, f.hp)) * (f.y < 1.6 && f.hp > 0 && f.dead ? 0 : 1); } }
    return [solid, dealt / (k / 60) / 40, a.solid / 40, b.dps / 40];
  };
  for (const w in WEAPONS) if (!process.env.ONLY || process.env.ONLY.split(',').includes(w)) for (const evo of [0, 1]) {
    const [s, c, bs, bc] = run(w, evo);
    console.log(`${(evo ? EVO[w].name : WEAPONS[w].name).padEnd(15)} solid ${s.toFixed(1)} (rules ${bs.toFixed(1)})   crowd ${c.toFixed(1)} (rules ${bc.toFixed(1)})`);
  }
  for (const u of Object.keys(UPS).filter(u => UPS[u].kind === 'gun')) {
    const g = u === 'bounce' ? 'pea' : 'lance', [s, c, bs, bc] = run(g, 0, u), l = run(g, 0);
    console.log(`${g} + ${u.padEnd(8)} solid x${(s / l[0]).toFixed(2)} (rules x${(bs / l[2]).toFixed(2)})  crowd x${(c / l[1]).toFixed(2)} (rules x${(bc / l[3]).toFixed(2)})`);
  }
}
if (mode === 'picks' || mode === 'guns') {
  const N = +A || 24, tier = +B || 8, p = { tier, r: Math.min(4, Math.floor(tier / 3)), seed: 700, power: 1.1 + tier * .055, start: 1 + Math.floor(tier / 2.3), twist: C || undefined };
  const line = (name, hook) => {
    const R = [1, 2].map(sk => Array.from({ length: N }, (_, i) => play(opt(p, i, 'all'), sk, hook)));
    console.log(name.padEnd(18), R.map((r, i) => `sk${i + 1} win ${pc(r.filter(q => q.win).length, N).padStart(4)} n ${avg(r.map(q => q.n)).toFixed(0).padStart(4)} jars ${pc(r.reduce((a, q) => a + q.jars, 0), r.reduce((a, q) => a + q.jarsAll, 0))} bad ${avg(r.map(q => q.bad)).toFixed(1)}`).join('   '));
  };
  // Every booth offers the same thing after the first is taken, so only the forced upgrade differs.
  if (mode === 'picks') {
    line('nothing', s => { for (const t of s.tolls) if (t.y < 1) t.used ||= 'x'; });
    for (const u in UPS) if (!process.env.ONLY || process.env.ONLY.split(',').includes(u))
      line(u, s => { if (!s.forced && s.tolls.length) { s.forced = 1; s.giveUp(u); } for (const t of s.tolls) if (t.y < 1) t.used ||= 'x'; });
  }
  else for (const w in WEAPONS) if (!process.env.ONLY || process.env.ONLY.split(',').includes(w)) for (const evo of [0, 1]) line(evo ? EVO[w].name : WEAPONS[w].name, s => { if (s.t < 18) return; for (const j of s.jars) if (j.prize.t === 'weapon') j.prize = { t: 'level' }; for (const t of s.tolls) if (t.y < 1) t.used ||= 'x'; if (s.w.id !== w || !!s.up[WEAPONS[w].evo] !== !!evo) { s.up = evo ? { [WEAPONS[w].evo]: 1 } : {}; s.w = { id: w, lv: s.w.lv }; s.arm(); } });
}
if (mode === 'endless') for (const un of (B || '0,1,2,4').split(',').map(Number)) for (const sk of [0, 1, 2]) {
  const w = [];
  for (let i = 0; i < (+A || 8); i++) {
    const s = new BridgeSim({ tier: un * 1.6, region: un, seed: 500 + i * 97, start: 1 + un * 2, endless: true, boss: i % 5, un: MASTERY.bridge.slice(0, un * 2).map(m => m[0]) }); while (!s.over && s.t < 700) {
      bridgeBot(s, sk); s.update(1 / 60);
      s.ev.length = 0;
    } w.push(s.wave + (s.over ? '' : '+'));
  }
  console.log('sea', un, 'sk', sk, 'waves', w.sort((a, b) => parseInt(a) - parseInt(b)).join(' '));
}
if (mode === 'rush') for (const p of PLACES) for (const sk of [1, 2]) {
  const N = +A || 20, w = [0, 0];
  for (let i = 0; i < N; i++) for (const on of [0, 1]) w[on] += play(opt(p, i, 'real'), sk, s => { if (!on) s.meter = 0; }).win;
  console.log(`t${p.tier} ${p.twist || '-'} sk${sk} wins without Rush ${w[0]}/${N}, with ${w[1]}/${N}`);
}
// beats [N] [tier] : every beat on its own, met early, in the middle and late by a typical crew. Prints the share of the crew it costs, jars opened, and time in Rush is excluded.
if (mode === 'beats') {
  const N = +A || 16, tier = +B || 8, guns = Object.keys(WEAPONS).filter(w => w !== 'pea'), only = C ? C.split(',') : ['gates', 'logs', 'stream', 'jar', 'shootgate', 'cage', 'popup', 'signature', 'flood', 'elite', 'bombs', 'rush', 'squeeze', 'boss'];
  for (const b of only) { let out = b.padEnd(10); for (const sk of [1, 2]) for (const p of [.18, .5, .85]) { let loss = 0, die = 0, jar = 0, all = 0, T = 0; for (let i = 0; i < N; i++) {
    const s = new BridgeSim({ tier, region: i % 5, boss: i % 5, seed: 900 + i * 13, start: 1, power: 1 + .055 * tier, un: ['bounce', 'arc', 'twin', 'recruiter'], plan: Array.from({ length: 16 }, () => 'gates') }), w = p < .3 ? (i % 2 ? 'pea' : guns[i % guns.length]) : guns[i % guns.length];
    s.plan = [...s.o.plan]; s.o.plan = null;
    s.beat = Math.round(p * 16) - 2; s.plan[s.beat + 1] = b;
    s.plan[s.beat + 2] = 'none'; s.n = Math.round(s.crewAt((s.beat + 2) / 16));
    const n0 = s.n; s.w = { id: w, lv: p > .7 ? 2 : 1 };
    if (p > .4) s.up[['quick', 'split', 'burn', 'heavy'][i % 4]] = 1;
    if (p > .7) { s.up[WEAPONS[w].evo] = 1; } s.arm();
    s.next = .5;
    const end = b === 'boss' ? 90 : 22; while (!s.over && s.t < end && !s.stairs) { s.meter = b === 'boss' ? s.meter : 0; bridgeBot(s, sk); s.update(1 / 60); s.ev.length = 0; if (s.beat >= Math.round(p * 16)) s.next = 1e9; } loss += Math.min(1, s.lost / n0); if (s.over < 0) die++; jar += s.jarsOpen; all += s.jarsAll; T += s.t; }
    out += `| ${sk}@${p} loss ${pc(loss, N).padStart(4)} die ${String(die).padStart(2)}${all ? ' jar ' + pc(jar, all) : ''}${b === 'boss' ? ' t' + (T / N).toFixed(0) : ''} `; } console.log(out); }
}
