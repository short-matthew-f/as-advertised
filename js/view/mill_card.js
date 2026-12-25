// The next two waves as pictures over the cards: who comes, and what your floor does to each sort of them every second.
import { root, el } from '../ui/ui.js';
import { view } from '../core/engine.js';
import { cellsOf } from '../sim/mill_floor.js';
import { MACHINES, arrow } from '../sim/mill_data.js';
import { outlook, preview } from '../sim/mill_waves.js';
import { ruins } from '../sim/mill_reach.js';
import { shown, grade } from '../sim/mill_data.js';
import { TURNS } from '../sim/mill_turns.js';
import { turnOf } from '../sim/mill_flow.js';
import { COLOUR } from './mill_models.js';

const eyes = '<circle cx="9.200" cy="10.500" r="1.900" fill="#2b1626"/><circle cx="14.800" cy="10.500" r="1.900" fill="#2b1626"/>', cloth = c => `<path d="M4 23c0-7 3-20 8-20s8 13 8 20z" fill="${c}"/>`;
const pic = {
  grunt: cloth('#a8477a') + eyes,
  runner: '<path d="M13 0l4 8H8z" fill="#c25a83"/>' + cloth('#c25a83') + eyes,
  shield: cloth('#7a55a6') + eyes + '<rect x="5" y="13.500" width="14" height="9.500" rx="1.500" fill="#b07a48" stroke="#2b1626" stroke-width="1.200"/>',
  brute: '<path d="M6 6L4 1l5 3zM18 6l2-5-5 3z" fill="#fff1d6"/><path d="M1 23C1 12 6 3 12 3s11 9 11 20z" fill="#8a3463"/>' + eyes,
  tin: cloth('#a8477a') + '<path d="M6.500 3h11l1.500 11H5z" fill="#d3dce2" stroke="#2b1626" stroke-width="1.300" stroke-linejoin="round"/><path d="M8 8.500h8" stroke="#2b1626" stroke-width="2.600"/><rect x="6" y="16.500" width="12" height="6.500" rx="1" fill="#d3dce2" stroke="#2b1626" stroke-width="1.200"/>',
  paper: '<path d="M8.600 11.500L2 12.500v3l5.500-.8L5 23h14l-2.500-8.300 5.500.8v-3l-6.600-1z" fill="#ffdbe5" stroke="#8a3463" stroke-width="1.100" stroke-linejoin="round"/><circle cx="12" cy="7" r="5.600" fill="#ffdbe5" stroke="#8a3463" stroke-width="1.100"/><path d="M9.800 5.400v2.600M14.200 5.400v2.600" stroke="#2b1626" stroke-width="1.900"/>',
  boss: '<path d="M5 7L4 0l4.500 3L12 0l3.500 3L20 0l-1 7z" fill="#ffc23d"/><path d="M1 23C1 13 6 5 12 5s11 8 11 18z" fill="#6b2447"/>' + eyes.replace(/#2b1626/g, '#ffcf4d'),
};
// What a turned wave has on top (js/sim/mill_turns.js): a cloud with a drop, a balloon, or somebody to hold hands with.
const over = {
  wet: '<path d="M12.500 8.500a3 3 0 0 1 .6-5.900 4 4 0 0 1 7.200-.3 3.200 3.200 0 0 1 .7 6.200z" fill="#e8f4ff" stroke="#1d5f9f" stroke-width="1.300"/><path d="M17 9.500c2.500 3.300 2.600 5.500 0 5.500s-2.500-2.200 0-5.500z" fill="#4fb4ff" stroke="#1d5f9f" stroke-width="1"/>',
  pop: '<path d="M18.500 10.500c-1 4 1.500 6-1 11" stroke="#fff4e0" stroke-width="1.300" fill="none"/><ellipse cx="18.500" cy="5.300" rx="4.700" ry="5.200" fill="#ff4f86" stroke="#2b1626" stroke-width="1.300"/>',
};
const pair = '<path d="M7 15h11" stroke="#c2185b" stroke-width="3.500"/>';
export const who = (k, size = 24, turn = '') => `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${turn === 'row' && k !== 'boss' ? `<g transform="translate(-2.500 3.500) scale(.78)">${pic[k]}</g><g transform="translate(8 3.500) scale(.78)">${pic[k]}</g>${pair}` : (pic[k] || pic.grunt) + (k === 'boss' && turn !== 'wet' ? '' : over[turn] || '')}</svg>`;
// How sure it is, as a class, a sign and a word (grade() in js/sim/mill_data.js): not by colour alone.
export const SIGN = { weak: ['low', '✗'], close: ['mid', '≈'], green: ['ok', '✓'] };
const moon = size => `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="M15 2.500a9.700 9.700 0 1 0 6.500 14A8.300 8.300 0 0 1 15 2.500z" fill="#ffe9a8" stroke="#2b1626" stroke-width="1.300" stroke-linejoin="round"/></svg>`;
// With the boss there it is an "if": mostly he falls before, and then the wave is over and nothing slides. A promise that is not kept is worse than none.
// It stands with his wave only when that is the next one: beside another wave there is no room for the sentence.
const slid = (w, a, b) => (w.slides ? `<p class="${a}"><i${b}>↓</i><span>floor slides${w.late ? ` if he lasts ${w.late} s` : w.slides > 1 ? ' twice' : ''}</span></p>` : '');
const WORD = { grunt: 'plain', runner: 'quick', shield: 'shields', brute: 'big', tin: 'armour', paper: 'paper', boss: 'boss' };
const num = shown;
// The order in which they come, where a sort comes back later: whoever takes a machine away too early finds out here.
const row = (L, size, turn) => (L && L.length > new Set(L).size ? `<p class="ord">${L.map(k => who(k, size, turn)).join('<i>›</i>')}</p>` : '');
// Its name and four words, on the card two waves ahead.
const turnLine = w => (w.turn ? `<p class="turn"><b>${TURNS[w.turn].n}</b>${TURNS[w.turn].t}</p>` : '');
// One column for each wave. A row: who, how many, and what you hit of what they need, with a bar. It says ✓ or it does not: not by colour alone.
export function columns(look) {
  const col = (w, i) => `<div class="mw"><h4>${i ? 'After that' : 'Next'}</h4>${w.sorts.map(t => {
    return `<p class="${SIGN[t.state][0]}">${who(t.k, 24, t.turn)}<span><b>${WORD[t.k] || ''}${t.n > 1 ? `<small>×${t.n}</small>` : ''}</b><s><u style="width:${Math.min(100, Math.round(t.has / w.need * 100))}%"></u></s></span><em><i>hit</i> ${num(t.has)}<small>need ${num(w.need)}</small></em></p>`;
  }).join('')}${w.night ? `<p class="${SIGN[w.night.state][0]}">${moon(24)}<span><b>night</b><s><u style="width:${Math.min(100, Math.round(w.night.has / w.night.need * 100))}%"></u></s></span><em><i>hit</i> ${num(w.night.has)}<small>need ${num(w.night.need)}</small></em></p>${i ? '' : '<p class="turn"><b>At night he takes three machines.</b> Fill the floor again</p>'}` : ''}${turnLine(w)}${row(w.order, 17, w.turn)}${i && w.late ? '' : slid(w, 'gift', ' class="sl"')}${w.gift ? `<p class="gift"><i style="background:#${COLOUR[w.gift].toString(16).padStart(6, '0')}">➜</i>${MACHINES[w.gift].n} arrives</p>` : ''}</div>`;
  return `<h5>Your floor against theirs, each second ▴</h5>${look.map(col).join('')}`;
}

// What stands over the cards: the sort that this floor is weakest against, in words, and nothing but pictures for the rest. A tap opens the whole table.
// night: the last wave before he takes three machines.
const mark = (pic, state) => `<i class="${SIGN[state][0]}">${pic}<b>${SIGN[state][1]}</b></i>`;
const marks = w => w.sorts.map(t => mark(who(t.k, 21, t.turn), t.state)).join('') + (w.night ? mark(moon(19), w.night.state) : '');
export function brief(look, night) {
  const [w, then] = look, t = [...w.sorts].sort((a, b) => a.has - b.has)[0]; if (!t) return ''; const N = w.night, dark = N && N.has / N.need < t.has / w.need, q = dark ? N : { has: t.has, need: w.need, state: t.state };
  const notes = look.flatMap((w, i) => [w.turn && `${who(w.sorts.at(-1).k, 17, w.turn)}<b>${TURNS[w.turn].n}:</b> ${TURNS[w.turn].t}`, w.slides && !(i && w.late) && `<b class="sl">↓</b> The floor slides${w.late ? ` if he lasts ${w.late} s` : w.slides > 1 ? ' twice' : ''}${i ? ', the wave after' : ''}`,
    w.gift && `<b style="background:#${COLOUR[w.gift].toString(16).padStart(6, '0')}">➜</b> ${MACHINES[w.gift].n} arrives`]).concat(night && '<b>At night he takes three machines.</b> Fill the floor again').filter(Boolean);
  return `<h5 class="${SIGN[q.state][0]}">${dark ? moon(22) : who(t.k, 24, t.turn)}<span>${dark ? 'at night' : WORD[t.k]}: you hit <b>${num(q.has)}</b>, need ${num(q.need)}${q.state === 'close' ? '. Close!' : ''}</span></h5><p class="two"><span>Next ${marks(w)}</span>${then ? `<span>Then ${marks(then)}</span>` : ''}<em>▾</em></p>${notes.map(n => `<p class="note${/^<b>At night/.test(n) ? ' dusk' : ''}">${n}</p>`).join('')}`;
}

// What a card is worth, for its foot (js/sim/mill_reach.js): one line, for the sort that this floor is weakest against. A second one only
// if another sort comes off worse. r: undefined as long as it is being worked out.
export function doing(o, r) {
  if (o.do.grow) return ''; if (!r) return '<i class="no">…</i>';
  const acts = r.acts > 1 && !r.dud ? `<i class="mv">in ${r.acts} moves</i>` : '', line = (a, b, t) => `<i class="${num(b) < num(a) ? 'less' : ''}">${t ? who(t.k, 18, t.turn) : ''}${num(a)} ➜ <b>${num(b)}</b></i>`;
  if (r.need) return `<i>need ${num(r.need[0])} ➜ <b>${num(r.need[1])}</b></i>`; if (r.dud) return '<i class="no">not this wave</i>';
  if (!r.sorts.length) return line(r.was, r.v) + acts;
  const L = [...r.sorts].sort((a, b) => a.from - b.from), up = t => num(t.to) - num(t.from), most = [...L].sort((a, b) => up(b) - up(a))[0], first = up(L[0]) > 0 ? L[0] : most, worse = L.filter(t => t !== first && up(t) < 0).sort((a, b) => up(a) - up(b))[0];
  // It ends at the number that will stand at the top. If that is then another sort, no picture: it is what the floor does to whoever it finds hardest.
  const least = [...r.sorts].sort((a, b) => a.to - b.to)[0], top = first === L[0]; return line(first.from, top ? least.to : first.to, top && least !== first ? null : first) + (worse ? line(worse.from, worse.to, worse) : '') + acts;
}

// The same, folded small, for as long as time stands still: it counts along with everything that is moved, also with what is in the hand.
export class Fold {
  constructor(v) { this.v = v; }
  show(fc) {
    const s = this.v.s, on = s.phase === 'plan' && !s.over; if (!on) { this.e?.remove(); this.e = null; this.key = ''; return; }
    const key = s.edits + '/' + (fc ? this.v.fcKey : ''); if (key === this.key) return; this.key = key;
    if (!this.e) { this.e = el('div', 'mfold live'); root.append(this.e); }
    const line = (pic, name, t, need) => `<p class="${SIGN[t.state][0]}">${pic}<span>${name}</span><b>${t.state === 'weak' ? '' : SIGN[t.state][1] + ' '}${num(t.has)}</b><small>/ ${num(need)}</small></p>`;
    this.e.innerHTML = s.L.lines ? outlook(s, fc).map((w, i) => i ? `<div class="then"><h4>After that</h4><p class="two"><span>${marks(w)}</span></p>${turnLine(w)}${w.late ? '' : slid(w, 'sl', '')}</div>` : `<div><h4>Wave ${s.wave + 1}<i>hit / need</i></h4>${w.sorts.map(t => {
      return line(who(t.k, 20, t.turn), WORD[t.k], t, w.need);
    }).join('')}${w.night ? line(moon(18), 'night', w.night, w.night.need) : ''}${turnLine(w)}${row(w.order, 15, w.turn)}${slid(w, 'sl', '')}</div>`).join('') : `<div><h4>Wave ${s.wave + 1}</h4><p><span>${preview(s).split('<br>')[0].replace('Next: ', '')}</span></p></div>`;
  }
}

// What a drop would change, one number for each sort that is still to come in this wave or in the next, with its picture. One number for
// all of them would hide the choice. Pink only if the floor would then be too weak for that sort; less than before but still enough is grey.
export class Drop {
  constructor(v) { this.v = v; }
  show(fc) {
    // from and to in full for a join, and for every drop that makes the floor clearly weaker where it is weakest
    const H = this.v.hand, bad = fc && this.v.s.L.lines && ruins(this.v.s, this.v.wasThen, fc), join = bad || (fc && H.plan?.type === 'merge'), L = !fc ? [] : bad ? [{ ...bad, d: -1, short: true }] : join ? this.joined(fc) : this.sorts(fc); if (!L.length) { this.e?.remove(); this.e = null; this.text = ''; return; }
    const text = L.map(q => `<span class="${q.d > 0 ? 'up' : q.short ? 'low' : 'less'}">${who(q.k, 22, q.turn)}${join ? `${num(q.from)} ➜ ${num(q.to)}` : (q.d > 0 ? '+' : '−') + num(Math.abs(q.d))}</span>`).join('');
    if (!this.e) { this.e = el('div', 'dropn live'); root.append(this.e); }
    if (text !== this.text) { this.e.innerHTML = this.text = text; this.w = this.e.offsetWidth; }
    const [x, y] = this.place(fc.floor, H.plan.type === 'merge' ? H.plan.into.id : H.p.id); this.e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
  }
  // Two that become one: what the number at the top was and what it would be, because a bigger machine is not always more.
  joined(fc) {
    const s = this.v.s, was = this.v.wasThen, ask = s.phase === 'wave' ? s.left || [] : s.census([], s.next || []); if (!was?.goods || !ask.length) return [];
    const t = ask.map(t => ({ t, to: s.does([t], fc) })).sort((a, b) => a.to - b.to)[0], from = Math.min(...ask.map(t => s.does([t], was))), d = num(t.to) - num(from);
    return [{ k: t.t.k, turn: turnOf(t.t), from, to: t.to, d, short: d < 0 }];
  }
  sorts(fc) {
    const { v } = this, s = v.s, was = v.liftWas ? v.wasThen : null, on = s.phase === 'wave', now = s.census(s.foes, on ? s.queue : []), then = s.census([], s.next || []), N = s.need(), M = s.next ? s.need(s.next, []) : 0;
    const all = [...now, ...then.filter(t => !now.some(q => q.k === t.k))].filter(t => t.k !== 'boss');
    return all.map(t => {
      const has = s.does([t], fc), must = Math.max(now.some(q => q.k === t.k) ? N : 0, then.some(q => q.k === t.k) ? M : 0);
      return { k: t.k, turn: turnOf(t), d: has - (was?.goods ? s.does([t], was) : 0), short: has < must, n: t.all };
    }).filter(q => Math.abs(q.d) >= .05).sort((a, b) => b.n - a.n).slice(0, 2);
  }
  // Clear of all the machines: over the outline if nothing lies there, else beside it, else up on the edge of the belt.
  place(f, id) {
    const v = this.v, p = f.get(id), c = cellsOf(p), m = f.map(), a = v.toPx(p.x, p.y, .5), b = v.toPx(p.x + c.w, p.y + c.h, .5), w = (this.w || 90) / 2, W = view.w;
    const out = arrow(p.k) ? [p.x + c.head[0] + c.dir[0], p.y + c.head[1] + c.dir[1]] : null; // what comes out is shown there
    const fits = ([x, y]) => x - w > 4 && x + w < W - 4 && [-1, -.5, 0, .5, 1].every(u => [-9, 9].every(h => {
      const g = v.toGrid(x + u * w, y + h, .5), X = Math.floor(g[0]), Y = Math.floor(g[1]); return !(X >= 0 && Y >= 0 && X < f.w && Y < f.h && m[Y * f.w + X]) && !(out && X === out[0] && Y === out[1]) && Y < f.h + 1;
    }));
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    return [[x, a.y - 18], [b.x + w + 8, y], [a.x - w - 8, y], [x, b.y + 16]].find(fits) || [Math.max(w + 4, Math.min(W - w - 4, x)), v.px.wall + 2];
  }
}
