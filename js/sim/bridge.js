// The Bridge: one doll, one lane, three things you want, one place to stand.
import { Rng, clamp } from '../core/rng.js';
export const W = 5; // half width of the deck
export const WEAPONS = {
  pea: { name: 'Pea Shooter', rate: 4, dmg: 1, sp: 46, blurb: 'Honest work.' },
  scatter: { name: 'Scatter', rate: 2.6, dmg: .42, n: 5, fan: .2, sp: 40, range: 24, blurb: 'Wide and short. Clears a crowd.' },
  lance: { name: 'Lance', rate: 1.8, dmg: 1.75, pierce: 7, sp: 70, blurb: 'Goes through a whole line.' },
  mortar: { name: 'Mortar', rate: 1.7, dmg: 2.1, splash: 3, arc: 1, blurb: 'Lands on a whole crowd at once.' },
  frost: { name: 'Frost', rate: 4, dmg: .8, slow: 1.4, sp: 42, blurb: 'Slows whatever it hits.' },
  arc: { name: 'Arc', rate: 2.2, dmg: .95, chain: 3, sp: 60, blurb: 'Jumps to three more.' },
  twin: { name: 'Twin', rate: 4, dmg: .66, twin: 1, sp: 46, blurb: 'Two lanes at once.' },
};
export const FOES = { grunt: { hp: 2, sp: 4.6, r: .42, bite: 1 }, runner: { hp: 1.4, sp: 8.2, r: .38, bite: 1 }, shield: { hp: 7, sp: 4.1, r: .5, bite: 2 }, brute: { hp: 26, sp: 3.5, r: .95, bite: 7 }, bomber: { hp: 3, sp: 5, r: .5, bite: 3, boom: 3 } };
export const BOSSES = [
  { id: 'install', name: 'Mister Install', line: 'He would very much like to be installed.', moves: ['slam', 'add'] },
  { id: 'cooldown', name: 'The Cooldown', line: 'Please wait 4 hours.', moves: ['roll', 'slam'] },
  { id: 'pass', name: 'The Battle Pass', line: 'Tier 1 of 400.', moves: ['add', 'wall', 'slam'] },
  { id: 'algorithm', name: 'The Algorithm', line: 'It thinks you would like this.', moves: ['aim', 'roll', 'add'] },
  { id: 'terms', name: 'Terms & Conditions', line: 'By standing here you agree.', moves: ['aim', 'slam', 'roll', 'wall', 'add'] }];
export class BridgeSim {
  constructor(o) {
    this.o = o; const d = this.d = o.tier; this.rng = new Rng(o.seed); this.power = o.power ?? 1; this.t = 0; this.x = 0; this.tx = 0; this.n = Math.max(1, o.start || 1); this.peak = this.n; this.w = { id: 'pea', lv: o.wlv || 1 }; this.shield = o.shield || 0; this.ally = 0; this.v = 7;
    this.foes = []; this.gates = []; this.jars = []; this.logs = []; this.shots = []; this.shells = []; this.zones = []; this.ev = []; this.ft = 0; this.at = 0; this.over = 0; this.boss = null; this.jarsOpen = 0; this.jarsAll = 0; this.pops = 0; this.coins = 0; this.lost = 0; this.beat = -1; this.q = []; this.endless = !!o.endless; this.dist = 0; this.wave = 0;
    this.plan = this.endless ? [] : o.plan || this.makePlan(); this.next = 1.2; this.total = this.plan.length; this.bossAt = null;
  }
  get dps() { const w = WEAPONS[this.w.id]; return this.n * w.rate * w.dmg * (w.n ? w.n * .62 : 1) * (w.twin ? 2 : 1) * (w.pierce ? 1.35 : 1) * (w.splash ? 1.1 : 1) * (w.chain ? 1.6 : 1) * this.lvMul * this.power; }
  get lvMul() { return 1 + .32 * (this.w.lv - 1); }
  hpk() { return (1 + this.d * .11) * (this.endless ? 1 + this.wave * .09 : 1); }
  makePlan() {
    const r = this.rng, d = this.d, L = []; const pool = ['stream', 'jar', 'gates', 'signature']; if (d >= 1) pool.push('elite', 'shootgate'); if (d >= 2) pool.push('logs', 'bombs'); if (d >= 4) pool.push('rush', 'signature'); if (d >= 6) pool.push('squeeze', 'signature');
    L.push('gates', d === 0 ? 'stream' : 'signature'); const n = 6 + Math.min(4, Math.floor(d / 2)); let last = ''; while (L.length < n) { const b = r.pick(pool); if (b === last) continue; L.push(b); last = b; }
    if (!L.includes('jar') && !L.includes('signature')) L[2] = 'signature'; L.push('gates', 'boss'); return L;
  }
  lanes() { return this.rng.shuffle([-3.35, 0, 3.35]); }
  // Everything the horde brings is sized against how strong you are now AND how strong you ought to be by now.
  load(k) { const p = this.endless ? Math.min(1, this.wave / 14) : (this.beat + 1) / Math.max(1, this.total); const exp = (3.6 + this.d * .42) * Math.exp(p * (2.4 + this.d * .012)) * 4 * (this.endless ? 1 + this.wave * .05 : 1); const m = this.endless ? .5 : Math.min(.5, .12 + this.o.tier * .13); return (exp * m + this.dps / this.power * (1 - m)) * k; } // early levels lean on who you are, later ones on who you should be
  horde(x, wd, sec, type = 'grunt', delay = 0) {
    if (!this.o.tier && !this.endless) sec *= this.beat < 1 ? .4 : this.beat < 3 ? .65 : .9; const f = FOES[type], hp = f.hp * this.hpk(); let cnt = Math.round(this.load(sec) / hp); cnt = clamp(cnt, 3, type === 'brute' ? 5 : 130); const real = this.load(sec) / cnt, per = clamp(real, hp * .7, hp * 9); const rows = Math.max(1, Math.floor(wd / (f.r * 2.05))), T = Math.ceil(cnt / rows);
    for (let i = 0; i < cnt; i++) { const row = Math.floor(i / rows), c = i % rows; this.q.push({ at: this.t + delay + row * .17 * (f.r / .42), k: 'foe', type, x: clamp(x + (c - (rows - 1) / 2) * f.r * 2.05 + this.rng.r(-.12, .12), -W + .3, W - .3), hp: per }); } return T * .17;
  }
  gate(x, w, op, val, delay = 0, o = {}) { this.q.push({ at: this.t + delay, k: 'gate', x, w, op, val, ...o }); }
  jar(x, sec, delay = 0, prize) { this.jarsAll++; this.q.push({ at: this.t + delay, k: 'jar', x, sec, prize: prize || this.prize() }); }
  prize() { const r = this.rng, ids = Object.keys(WEAPONS).filter(i => i !== 'pea' && (this.d > 1 || !['arc', 'twin'].includes(i))); const p = r.n(); if (p < .62) return { t: 'weapon', id: r.pick(ids) }; if (p < .8) return { t: 'crew', n: Math.max(5, Math.round(this.n * .5 + 3)) }; if (p < .92) return { t: 'ally' }; return { t: 'shield', n: Math.max(8, Math.round(this.n * .4)) }; }
  runBeat(b) {
    const r = this.rng, d = this.d, [a, m, c] = this.lanes(), side = r.chance(.5) ? 1 : -1, n = Math.max(this.n, 2), hard = 1 + d * .017; let len = 9; this.ev.push({ e: 'beat', b });
    if (b === 'gates') { const g = Math.max(3, Math.round(n * r.r(.35, .6))); const x2 = d > 0 && r.chance(.4); this.gate(-2.5, 4.8, '+', side > 0 ? g : Math.max(1, Math.round(g * .4))); this.gate(2.5, 4.8, side > 0 && x2 ? '-' : '+', side > 0 ? Math.max(1, Math.round(g * .4)) : g); this.horde(0, 6, 1.6 * hard, 'grunt', 1.6); len = 5; }
    if (b === 'stream') { const s = side * 3.35, k = Math.max(1, Math.round(n / 22)); for (let i = 0; i < 13; i++) this.gate(s, 2.9, '+', k, .3 + i * .55, { small: 1 }); this.horde(-side * 1.7, 6, 3.4 * hard, 'grunt', .6); this.horde(-side * 1.7, 6, 1.7 * hard, 'grunt', 4.6); len = 9.5; }
    if (b === 'jar') { this.jar(side * 3.35, 3.4 * hard); this.horde(-side * 2, 5, 3.6 * hard, 'grunt', 1); if (d > 2) this.horde(-side * 3, 3, .8, 'runner', 5); len = 10; }
    if (b === 'signature') { const k = Math.max(1, Math.round(n / 20)); for (let i = 0; i < 14; i++) this.gate(side * 3.5, 2.6, '+', k, .3 + i * .6, { small: 1 }); this.jar(-side * 3.5, 3.1 * hard); this.horde(0, 3.6, 3.3 * hard, 'grunt', 1.2); if (d >= 1) this.horde(0, 3.2, 1.1 * hard, 'brute', 5.5); len = 11.5; }
    if (b === 'shootgate') { const v = Math.max(1, Math.round(n * .55 + 1)); /* never two bad gates: one small sure thing, one that pays if you stand there and shoot */ this.gate(side * 2.5, 4.8, '±', -v, 0, { grow: 1 }); this.gate(-side * 2.5, 4.8, '+', Math.max(1, Math.round(n * .08))); len = 6; this.horde(0, 5, 1.4, 'grunt', 3.4); }
    if (b === 'elite') { this.horde(0, 8, 3.6 * hard, 'brute', .3); this.horde(0, 8, 1.4 * hard, 'grunt', 2.6); this.gate(side * 3.4, 2.8, '+', Math.max(3, Math.round(n * .3)), 3.4); len = 9; }
    if (b === 'bombs') { this.horde(0, 8, 3.2 * hard, 'grunt', .2); this.horde(0, 7, .5, 'bomber', 1); this.jar(side * 3.35, 2.6, 3); len = 9.5; }
    if (b === 'logs') { const cnt = 2 + Math.min(3, Math.floor(d / 3)); for (let i = 0; i < cnt; i++) this.q.push({ at: this.t + .4 + i * 2.1, k: 'log', gap: r.r(-3.2, 3.2), gw: 3.6 - Math.min(.9, d * .07) }); this.gate(r.pick([-3.3, 3.3]), 2.8, '+', Math.max(3, Math.round(n * .35)), 1.4 + cnt * 1.05); len = 3.5 + cnt * 2.1; }
    if (b === 'rush') { this.horde(0, 9, 2.6 * hard, 'runner', .3); this.horde(0, 9, 1.9 * hard, 'runner', 3); this.gate(side * 3.4, 2.8, '+', Math.max(3, Math.round(n * .35)), 2); len = 7.5; }
    if (b === 'squeeze') { this.gate(-3.4, 3.2, '×', 2, 0); this.gate(1.7, 6.2, '-', Math.round(n * .3) + 1, 0); this.horde(-3.3, 3, 2.6 * hard, 'shield', .4); this.horde(1.5, 6, 2.2 * hard, 'grunt', 2.5); len = 8.5; }
    if (b === 'boss') { this.startBoss(); len = 1e9; }
    return len;
  }
  startBoss(k = 1) { const b = BOSSES[(this.o.boss ?? this.o.region ?? 0) % 5]; const hp = this.load(this.o.tier ? 11 + this.d * .25 : 9) * k; this.boss = { ...b, x: 0, y: 48, hp, max: hp, st: 'walk', tm: 0, i: 0, fl: 0, seen: 0 }; this.ev.push({ e: 'boss', b: this.boss }); }
  lose(k, why) { if (this.over || k <= 0) return; k = Math.min(this.n, Math.ceil(k)); if (this.shield > 0) { const s = Math.min(this.shield, k); this.shield -= s; k -= s; this.ev.push({ e: 'block', n: s }); if (!k) return; } this.n -= k; this.lost += k; this.ev.push({ e: 'lose', n: k, why }); if (this.n <= 0) { this.n = 0; this.over = -1; this.why = why; this.ev.push({ e: 'end', win: 0 }); } }
  gain(k) { this.n = Math.min(999, this.n + k); this.peak = Math.max(this.peak, this.n); }
  hurt(f, dmg, i) { f.hp -= dmg; f.fl = 1; if (f.hp > 0) return false; f.dead = 1; this.pops++; this.ev.push({ e: 'pop', x: f.x, y: f.y, type: f.type }); if (this.rng.chance(.07)) this.coins++; if (f.type === 'bomber') this.boom(f.x, f.y, 3, 14 * this.hpk() + this.dps * .3); return true; }
  boom(x, y, r, dmg) { this.ev.push({ e: 'boom', x, y, r }); for (const f of this.foes) if (!f.dead && (f.x - x) ** 2 + (f.y - y) ** 2 < r * r) this.hurt(f, dmg); if (this.boss && (this.boss.x - x) ** 2 + (this.boss.y - y) ** 2 < (r + 1) ** 2) this.hitBoss(dmg * .5); for (const j of this.jars) if ((j.x - x) ** 2 + (j.y - y) ** 2 < (r + 1) ** 2) this.hitJar(j, dmg * .5); if (y < 3 && Math.abs(x - this.x) < r) this.lose(3 + this.n * .05, 'bomb'); }
  hitBoss(d) { const b = this.boss; if (!b || b.hp <= 0) return; b.hp -= d; b.fl = 1; if (b.hp <= 0) { b.hp = 0; this.ev.push({ e: 'bossdead', x: b.x, y: b.y }); this.foes.forEach(f => { f.dead = 1; this.ev.push({ e: 'pop', x: f.x, y: f.y, type: f.type }); }); if (this.endless) { this.boss = null; this.next = this.t + 2; this.coins += 10; } else { this.over = 1; this.ev.push({ e: 'end', win: 1 }); } } }
  hitJar(j, d) { if (j.dead) return; j.hp -= d; j.fl = 1; if (j.hp > 0) { if (this.rng.chance(.08)) this.ev.push({ e: 'crack', j }); return; } j.dead = 1; this.jarsOpen++; this.ev.push({ e: 'jar', j }); const p = j.prize; if (p.t === 'weapon') { if (this.w.id === p.id) this.w.lv++; else this.w = { id: p.id, lv: this.w.lv }; } if (p.t === 'crew') this.gain(p.n); if (p.t === 'ally') this.ally++; if (p.t === 'shield') this.shield += p.n; }
  hitGate(g, d) { if (g.op === '×') return false; if (!g.grow && !(g.op === '-')) return false; g.acc = (g.acc || 0) + d; const need = Math.max(.05, Math.min(this.dps * .085, g.v0 < 0 ? this.dps * 1.7 / -g.v0 : 1e9)); /* any red gate reaches zero in about 1.7 seconds of steady fire, however big the crew */ g.top ??= Math.max(12, Math.round(this.n * .55)); while (g.acc >= need && g.val < g.top) { g.acc -= need; g.val++; g.fl = 1; if (g.op === '-') { g.val -= 2; if (g.val <= 0) { g.op = '+'; g.val = 1; g.grow = 1; } } } return true; }
  get radius() { return Math.min(1.9, .3 + .19 * Math.sqrt(Math.min(this.n, 90))); }
  spawn(s) {
    if (s.k === 'foe') this.foes.push({ type: s.type, x: s.x, y: 46, hp: s.hp, max: s.hp, r: FOES[s.type].r, sp: FOES[s.type].sp, slow: 0, fl: 0, ph: this.rng.r(0, 9) });
    if (s.k === 'gate') { if (s.small) s.val = Math.max(s.val, Math.round(this.n / 24)); this.gates.push({ x: s.x, w: s.w, op: s.op, val: s.val, y: 46, small: s.small, grow: s.grow, v0: s.op === '-' ? -s.val : s.val, sp: this.v, fl: 0 }); }
    if (s.k === 'jar') { const hp = Math.max(6, this.load(s.sec * .42) + this.dps / this.power * s.sec * .42); this.jars.push({ x: s.x, y: 46, hp, max: hp, prize: s.prize, tm: 11, fl: 0 }); }
    if (s.k === 'log') this.logs.push({ y: 46, gap: s.gap, gw: s.gw });
  }
  fire(dt) {
    const w = WEAPONS[this.w.id]; this.ft -= dt; if (this.ft <= 0) { this.ft += 1 / w.rate; const B = Math.min(this.n, w.n ? 4 : w.pierce ? 5 : 9), dm = this.n / B * w.dmg * this.lvMul * this.power, R = this.radius; if (w.arc) { this.mortar(dm * B, w.splash); } else { for (let i = 0; i < B; i++) { const ox = B === 1 ? 0 : ((i + .5) / B - .5) * 2 * R * .92, x = this.x + ox + this.rng.r(-.08, .08); const one = (dx, a, m) => this.shots.push({ x: x + dx, y: this.rng.r(0, .8), vx: Math.sin(a) * w.sp, vy: Math.cos(a) * w.sp, d: m, p: w.pierce || 1, hit: null, w: this.w.id, end: w.range || 44 }); if (w.n) for (let k = 0; k < w.n; k++) one(0, (k / (w.n - 1) - .5) * 2 * w.fan, dm); else if (w.twin) { one(-w.twin, 0, dm); one(w.twin, 0, dm); } else one(0, 0, dm); } this.ev.push({ e: 'fire', w: this.w.id }); } }
    if (this.ally) { this.at -= dt; if (this.at <= 0) { this.at = 1.5 / this.ally; this.mortar(this.dps * .2, 2.2, true); } }
  }
  mortar(d, r, ally) { let best = null, bd = 1e9; const see = (o, y, k = 1) => { const dx = Math.abs(o.x - this.x); if (y < (ally ? 3 : 1) || y > 34 || dx > (ally ? 9 : this.radius + 1.3)) return; const s = y + dx * 2; if (s * k < bd) { bd = s * k; best = o; } }; for (const f of this.foes) if (!f.dead) see(f, f.y); for (const j of this.jars) if (!j.dead) see(j, j.y, .9); if (this.boss) see(this.boss, this.boss.y); if (!ally) for (const g of this.gates) if ((g.op === '-' || (g.grow && g.val < (g.top ?? 1e9))) && g.y > 2 && g.y < 34 && Math.abs(g.x - this.x) < g.w / 2) { const s = g.y * .8; if (s < bd && !(best && best.y < 7)) { bd = s; best = g; } } if (!best) { if (ally) return; best = { x: this.x, y: 24, sp: 0 }; } const fl = .3 + best.y * .009; this.shells.push({ ally, x0: this.x, x: best.w ? this.x : best.x, y: Math.max(1, best.y - (best.sp || 0) * fl), t: 0, T: fl, d, r }); this.ev.push({ e: 'fire', w: 'mortar' }); }
  update(dt) {
    if (this.over) return; this.t += dt; const R = this.radius; this.x += clamp(clamp(this.tx, -W + R * .55, W - R * .55) - this.x, -15 * dt, 15 * dt); this.dist += this.v * dt;
    if (this.t >= this.next && !this.boss) { this.beat++; let b; if (this.endless) { this.wave++; b = this.wave % 7 === 0 ? 'boss' : this.rng.pick(['stream', 'jar', 'gates', 'signature', 'elite', 'shootgate', 'logs', 'bombs', 'rush', 'squeeze', 'signature']); this.d = this.o.tier + this.wave * .22; } else b = this.plan[this.beat]; if (b) { const l = this.runBeat(b); if (l < 1e8) this.next = this.t + l; } }
    for (let i = 0; i < this.q.length;) { if (this.q[i].at <= this.t) { const s = this.q[i]; this.q[i] = this.q[this.q.length - 1]; this.q.pop(); this.spawn(s); } else i++; }
    this.fire(dt);
    // gates
    for (const g of this.gates) { g.fl = Math.max(0, g.fl - dt * 6); const py = g.y; g.y -= this.v * dt; if (py > 0 && g.y <= 0 && Math.abs(this.x - g.x) < g.w / 2 + .15) { g.used = 1; const b = this.n; if (g.op === '×') this.gain(this.n * (g.val - 1)); else if (g.op === '-' || g.val < 0) this.lose(Math.min(Math.abs(g.val), this.n - 1), 'gate'); /* a gate can gut you but never finish you: you cannot always go round */ else this.gain(g.val); this.ev.push({ e: 'gate', x: g.x, good: this.n >= b, d: this.n - b, small: g.small }); } }
    this.gates = this.gates.filter(g => g.y > -6 && !g.used);
    // jars park just out of reach, then slide away
    for (const j of this.jars) { j.fl = Math.max(0, j.fl - dt * 8); if (j.y > 13) j.y = Math.max(13, j.y - this.v * 1.5 * dt); else if ((j.tm -= dt) < 0) { j.y -= this.v * dt; if (j.y < 1.2 && Math.abs(j.x - this.x) < R + .9 && !j.bump) { j.bump = 1; this.lose(2 + this.n * .12, 'jar'); } } }
    this.jars = this.jars.filter(j => { if (j.y < -5) this.ev.push({ e: 'missed', j }); return !j.dead && j.y > -5; });
    for (const l of this.logs) { const p = l.y; l.y -= 9.5 * dt; if (p > 0 && l.y <= 0) { const miss = Math.max(0, Math.abs(this.x - l.gap) + R * .75 - l.gw / 2) / (R * 1.5); if (miss > 0) this.lose(Math.max(1, this.n * clamp(miss, .05, 1) * .5), 'log'); else this.ev.push({ e: 'dodge' }); } } this.logs = this.logs.filter(l => l.y > -8);
    // foes
    const fx = R * .8; for (const f of this.foes) { f.fl = Math.max(0, f.fl - dt * 8); if (f.slow > 0) f.slow -= dt; const s = f.sp * (f.slow > 0 ? .5 : 1); f.y -= s * dt; if (f.y < 17) f.x += clamp(this.x - f.x, -1, 1) * (f.type === 'runner' ? 3.2 : 1.9) * dt; if (f.y < fx + f.r && f.y > -fx - .5 && Math.abs(f.x - this.x) < R + f.r) { f.dead = 1; this.ev.push({ e: 'clash', x: f.x, y: Math.max(.2, f.y), type: f.type }); if (f.type === 'bomber') { this.lose(3 + this.n * .06, 'bomb'); } else this.lose(FOES[f.type].bite * (f.type === 'brute' ? Math.max(1, f.hp / f.max) : 1) * (1 + this.d * .03) * (1 + this.n / 110), f.type); if (this.over) return; } }
    // shots
    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; if (s.y > s.end || Math.abs(s.x) > W + 1.2) { s.dead = 1; continue; }
      const back = s.y - s.vy * dt - .3; for (const f of this.foes) { if (f.dead || f.y > s.y + f.r || f.y < back - f.r || Math.abs(f.x - s.x) > f.r + .16 || s.hit?.has(f)) continue; const W2 = WEAPONS[s.w]; if (W2.slow) f.slow = W2.slow; this.hurt(f, s.d); if (W2.chain) this.chain(f, s.d * .6, W2.chain); if (--s.p <= 0) { s.dead = 1; break; } (s.hit ||= new Set()).add(f); }
      if (s.dead) continue; for (const j of this.jars) if (!j.dead && s.y > j.y - .9 && back < j.y + .9 && Math.abs(s.x - j.x) < 1.25) { this.hitJar(j, s.d); s.dead = 1; break; } if (s.dead) continue;
      const b = this.boss; if (b && s.y > b.y - 1 && back < b.y + 1.2 && Math.abs(s.x - b.x) < 1.9) { this.hitBoss(s.d * (WEAPONS[s.w].pierce ? 1.5 : 1)); s.dead = 1; if (this.over) return; continue; }
      for (const g of this.gates) if (s.y > g.y - .2 && back < g.y + .2 && Math.abs(s.x - g.x) < g.w / 2 && this.hitGate(g, s.d)) { s.dead = 1; break; } }
    this.shots = this.shots.filter(s => !s.dead); for (const s of this.shells) { s.t += dt; if (s.t >= s.T) { s.dead = 1; const b = this.boss; this.ev.push({ e: 'boom', x: s.x, y: s.y, r: s.r, small: 1 }); for (const f of this.foes) if (!f.dead && (f.x - s.x) ** 2 + (f.y - s.y) ** 2 < s.r * s.r) this.hurt(f, s.d * (s.ally ? .42 : .55)); if (!s.ally) for (const g of this.gates) if (Math.abs(g.y - s.y) < s.r && Math.abs(g.x - s.x) < g.w / 2 + .3) this.hitGate(g, s.d); for (const j of this.jars) if (!j.dead && Math.abs(j.x - s.x) < s.r && Math.abs(j.y - s.y) < s.r) this.hitJar(j, s.d); if (b && Math.abs(b.x - s.x) < s.r + 1 && Math.abs(b.y - s.y) < s.r + 1) this.hitBoss(s.d); if (this.over) return; } } this.shells = this.shells.filter(s => !s.dead);
    if (this.boss) this.bossAI(dt); this.foes = this.foes.filter(f => !f.dead && f.y > -7);
    for (const z of this.zones) { z.t += dt; if (z.t >= z.T && !z.hit) { z.hit = 1; this.ev.push({ e: 'slam', z }); if (Math.abs(this.x - z.x) < z.w / 2 + R * .55) this.lose(Math.max(2, this.n * (z.k || .3)), 'slam'); } } this.zones = this.zones.filter(z => z.t < z.T + .25);
  }
  chain(f, d, n) { let from = f; const seen = new Set([f]); for (let k = 0; k < n; k++) { let b = null, bd = 9; for (const o of this.foes) { if (o.dead || seen.has(o)) continue; const q = (o.x - from.x) ** 2 + (o.y - from.y) ** 2; if (q < bd) { bd = q; b = o; } } if (!b) break; seen.add(b); this.ev.push({ e: 'zap', a: { x: from.x, y: from.y }, b: { x: b.x, y: b.y } }); this.hurt(b, d); from = b; } }
  bossAI(dt) {
    const b = this.boss; b.fl = Math.max(0, b.fl - dt * 8); b.tm += dt; b.seen += dt; const hold = Math.max(3.2, 15 - Math.max(0, b.seen - 22) * .75); if (b.y > hold + .05) b.y -= (b.y > 20 ? 9 : 3.2) * dt; b.x += clamp(Math.sin(b.seen * .7) * 2.6 - b.x, -1.6 * dt, 1.6 * dt); if (b.y > 20) return; if (b.y < 3.4) { b.bt = (b.bt || 0) + dt; if (b.bt > .5) { b.bt = 0; this.lose(2 + this.n * .12, 'boss'); } }
    const rate = Math.max(2.1, 3.7 - this.d * .09); if (b.tm > rate) { b.tm = 0; const m = b.moves[b.i++ % b.moves.length], k = .24 + Math.min(.2, this.d * .012), T = Math.max(.85, 1.35 - this.d * .03); this.ev.push({ e: 'bossmove', m });
      if (m === 'slam') { const x = clamp(this.x, -3.3, 3.3); this.zones.push({ x, w: 3.6, t: 0, T, k }); if (this.d > 5) this.zones.push({ x: x > 0 ? x - 4.4 : x + 4.4, w: 2.6, t: -.55, T, k }); }
      if (m === 'aim') for (let i = 0; i < 3; i++) this.zones.push({ x: clamp(this.x + (i - 1) * 3.1 + this.rng.r(-.6, .6), -4, 4), w: 2.3, t: -i * .45, T, k: k * .8 });
      if (m === 'roll') this.logs.push({ y: b.y, gap: this.rng.r(-3.2, 3.2), gw: 3.5 });
      if (m === 'wall') { this.horde(this.rng.pick([-2.5, 2.5]), 5, 1.2, 'shield'); } if (m === 'add') this.horde(0, 7, 1.1, 'grunt'); }
  }
  result() { const surv = this.n, goal = this.goal(); return { win: this.over > 0, n: surv, peak: this.peak, jars: this.jarsOpen, jarsAll: this.jarsAll, stars: this.over > 0 ? 1 + (this.jarsOpen >= this.jarsAll ? 1 : 0) + (surv >= goal ? 1 : 0) : 0, crit: [['Reach the far side', this.over > 0], ['Open every jar (' + this.jarsOpen + ' of ' + this.jarsAll + ')', this.jarsOpen >= this.jarsAll], ['Finish with ' + goal + ' or more (' + surv + ')', surv >= goal]], pops: this.pops, coins: this.coins, why: this.why, wave: this.wave, dist: Math.round(this.dist) }; }
  goal() { return Math.round((30 + this.o.tier * 9) / 5) * 5; }
}
// ---------- bots ----------
export function bridgeBot(s, skill = 1) { // skill 0 = drifts, 1 = competent, 2 = sharp
  s._bt = (s._bt || 0) - 1; if (s._bt > 0) return; s._bt = skill >= 2 ? 3 : skill >= 1 ? 9 : 24; const R = s.radius; let best = 0, bs = -1e9; for (let x = -4.4; x <= 4.4; x += .55) { let v = -Math.abs(x - s.x) * .12;
    for (const g of s.gates) if (g.y < 24 && g.y > -.5 && Math.abs(x - g.x) < g.w / 2) { const t = g.y / s.v; if (Math.abs(x - s.x) / 13 > t) continue; const val = g.op === '×' ? s.n : g.op === '-' || g.val < 0 ? g.val < 0 ? (g.grow && g.y > 8 ? 6 : g.val * 1.5) : -g.val * 1.5 : g.val; v += val / Math.max(3, s.n) * 40 / (1 + t * .5); }
    for (const j of s.jars) if (Math.abs(x - j.x) < R + .8) v += (skill >= 1 ? 11 : 5) * (j.hp < s.dps * j.tm ? 1.3 : .2); let front = 0; for (const f of s.foes) if (f.y < 26 && Math.abs(f.x - x) < R + f.r + .2) { front += (f.y < 9 ? 3 : 1) * (f.type === 'brute' ? 5 : 1); } v += Math.min(24, front * (skill >= 1 ? 1.1 : .7)); if (s.boss && Math.abs(s.boss.x - x) < R + 1.4) v += 12;
    if (skill >= 1) { for (const z of s.zones) if (!z.hit && Math.abs(x - z.x) < z.w / 2 + R * .6) v -= 60; for (const l of s.logs) if (l.y > 0 && l.y < 15) v -= Math.max(0, Math.abs(x - l.gap) + R * .75 - l.gw / 2) * 60; } if (v > bs) { bs = v; best = x; } } s.tx = best; }
