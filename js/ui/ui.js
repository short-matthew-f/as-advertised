import { sfx } from '../core/audio.js'; import { fmt, full } from '../core/rng.js'; import { S } from '../core/save.js';
export const root = document.getElementById('ui'); const fade = document.getElementById('fade');
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const G = { // drawn icons for the things on screen all the time
  coin: '<circle cx="12" cy="12" r="10" fill="#d98e14"/><circle cx="12" cy="11" r="9" fill="#ffc23d"/><circle cx="12" cy="11" r="5.6" fill="none" stroke="#d98e14" stroke-width="2"/>',
  crew: '<path d="M5 22c0-6 3-9 7-9s7 3 7 9z" fill="#ffb92e"/><circle cx="12" cy="8" r="6" fill="#f6d3a4"/><circle cx="9.8" cy="8.4" r="1" fill="#2b1626"/><circle cx="14.2" cy="8.4" r="1" fill="#2b1626"/>',
  land: '<path d="M2 8l10-5 10 5-10 5z" fill="#9ccb5f"/><path d="M2 8v7l10 5v-7z" fill="#a5703f"/><path d="M22 8v7l-10 5v-7z" fill="#c98f55"/>',
  number: '<path d="M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5z" fill="#ffc23d" stroke="#d98e14" stroke-width="1.4" stroke-linejoin="round"/>',
  jar: '<path d="M6 7h12v11a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z" fill="#9fe6ee" opacity=".9"/><rect x="5" y="3" width="14" height="5" rx="2" fill="#d8a23f"/><path d="M9 18l6-7" stroke="#ffc23d" stroke-width="2.400" stroke-linecap="round"/>',
  lamp: '<path d="M7 3h10l3 9H4z" fill="#ffd98a" stroke="#c98413" stroke-width="1.300" stroke-linejoin="round"/><path d="M12 12v7M8 21h8" stroke="#d8a23f" stroke-width="2.400" stroke-linecap="round"/>',
  quest: '<path d="M7 22c6-1 9-4 4-7S7 9 14 7" fill="none" stroke="#8f5c33" stroke-width="4.600" stroke-linecap="round"/><path d="M7 22c6-1 9-4 4-7S7 9 14 7" fill="none" stroke="#f3d9a4" stroke-width="2.600" stroke-linecap="round"/><path d="M15 9V2l6 2.400L15 7" fill="#e0457a" stroke="#8f2f55" stroke-width="1.100" stroke-linejoin="round"/>',
  tower: '<path d="M6 22V6h2V3h2v3h4V3h2v3h2v16z" fill="#e9c98f" stroke="#8f5c33" stroke-width="1.300" stroke-linejoin="round"/><path d="M6 11h12M6 16.500h12" stroke="#8f5c33" stroke-width="1.300"/>',
  star: '<path d="M12 2.2l3 6.3 6.8.9-5 4.8 1.3 6.9L12 17.7 5.900 21.100l1.300-6.900-5-4.800 6.800-.9z" fill="#ffc23d" stroke="#c98413" stroke-width="1.3" stroke-linejoin="round"/>',
  nostar: '<path d="M12 2.2l3 6.3 6.8.9-5 4.8 1.3 6.9L12 17.7 5.900 21.100l1.300-6.900-5-4.800 6.800-.9z" fill="#0000001f" stroke="#00000030" stroke-width="1.3" stroke-linejoin="round"/>',
  pause: '<rect x="6" y="5" width="4.500" height="14" rx="2" fill="#fff1d6"/><rect x="13.500" y="5" width="4.500" height="14" rx="2" fill="#fff1d6"/>', yes: '<circle cx="12" cy="12" r="10" fill="#2f9e6b"/><path d="M7 12.500l3.500 3.500L17 9" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>', no: '<circle cx="12" cy="12" r="10" fill="#0000002e"/><path d="M8.500 8.500l7 7m0-7l-7 7" stroke="#fff1d6" stroke-width="2.400" stroke-linecap="round"/>',
  wave: '<path d="M4 21V4l14 4-14 5" fill="#b94a78" stroke="#fff1d6" stroke-width="1.600" stroke-linejoin="round"/>', heart: '<path d="M12 21S3 14.500 3 8.500A4.800 4.800 0 0 1 12 6.300 4.800 4.800 0 0 1 21 8.500C21 14.500 12 21 12 21z" fill="#e2557f"/>', noheart: '<path d="M12 21S3 14.500 3 8.500A4.800 4.800 0 0 1 12 6.300 4.800 4.800 0 0 1 21 8.500C21 14.500 12 21 12 21z" fill="#0006"/>', undo: '<path d="M9 5L4 10l5 5M4 10h10a5.500 5.500 0 0 1 0 11h-3" fill="none" stroke="#fff1d6" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>', hint: '<path d="M12 3a6.500 6.500 0 0 0-3.500 12v2.500h7V15A6.500 6.500 0 0 0 12 3zM9.500 20h5" fill="#ffc23d" stroke="#fff1d6" stroke-width="1.400" stroke-linecap="round"/>', again: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 3v5h-5" fill="none" stroke="#fff1d6" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>', build: '<path d="M4 20l8-8M10 6l3-3 8 8-3 3z" fill="#c98f55" stroke="#fff1d6" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/>', map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" fill="#1fa6a0" stroke="#fff1d6" stroke-width="1.600" stroke-linejoin="round"/>', shield: '<path d="M12 2l8 3v6c0 5.500-3.500 9-8 11-4.500-2-8-5.500-8-11V5z" fill="#4be0d2" stroke="#fff1d6" stroke-width="1.500"/>', bolt: '<path d="M13 2L5 13.500h6L10 22l9-12.500h-6.500z" fill="#ffc23d" stroke="#fff1d6" stroke-width="1.200" stroke-linejoin="round"/>',
};
export const g = (n, s = 24) => `<svg class="g" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${G[n] || ''}</svg>`;
let have = {}; export const setMedia = m => have = m; export const hasMedia = n => !!have[n];
export const img = (n, cls = '') => have[n] ? `<img class="${cls}" src="media/${have[n]}" alt="" draggable="false">` : `<span class="ph ${cls}"></span>`;
export const stars = (n, of = 3) => `<div class="stars" role="img" aria-label="${n} of ${of} stars">${Array.from({ length: of }, (_, i) => `<span class="${i < n ? 'got' : ''}" style="animation-delay:${.25 + i * .22}s">${g(i < n ? 'star' : 'nostar')}</span>`).join('')}</div>`;
export function clear() { clearTimeout(next); free = 0; root.querySelectorAll('.hud,.act,.goal,.hint,.title,.big,.toast,.adbar,.adx,.hand,.mapbox,.live').forEach(e => e.remove()); }
export function closeSheets() { root.querySelectorAll('.veil').forEach(e => e.remove()); }
export const sheetOpen = () => !!root.querySelector('.veil');
export function button(label, cls, fn) { const b = el('button', 'btn on ' + (cls || ''), label); b.onclick = () => { sfx('tap'); fn?.(b); }; return b; }
export function sheet(html, buttons = [], o = {}) { const v = el('div', 'veil on ' + (o.mid ? 'mid' : '')), s = el('div', 'sheet ' + (o.cls || ''), html); v.append(s); if (buttons.length) { const r = el('div', 'row'); if (o.stack) r.style.display = 'grid'; buttons.forEach(([l, c, f, keep]) => r.append(button(l, c, () => { if (!keep) v.remove(); f?.(v); }))); s.append(r); } if (o.dismiss) v.addEventListener('click', e => { if (e.target === v) { v.remove(); sfx('back'); o.dismiss(); } }); root.append(v); return v; }
export const confirm = (t, p, yes, fn) => sheet(`<h2>${t}</h2><p>${p}</p>`, [['Cancel', 'alt'], [yes, 'bad', fn]], { mid: 1 });
export function toast(t, ms) { root.querySelectorAll('.toast').forEach(e => e.remove()); const e = el('div', 'toast live', t); root.append(e); setTimeout(() => e.remove(), ms || 3200); return e; }
// big() and callout() share the middle of the screen. Each keeps it for a moment, and one that arrives too early waits
// its turn, so nothing is written on top of anything else. If several arrive at once, only the newest waits.
let free = 0, next = 0;
function takeTurn(hold, show) {
  clearTimeout(next);
  const now = performance.now(), wait = free - now;
  const go = () => { root.querySelectorAll('.big,.callout').forEach(e => e.remove()); free = performance.now() + hold; show(); };
  if (wait > 0) next = setTimeout(go, wait); else go();
}
function shout(cls, html, ms) { const e = el('div', cls + ' live', html); root.append(e); setTimeout(() => e.remove(), ms); }
export function big(t, sub) { takeTurn(900, () => shout('big', t + (sub ? `<small>${sub}</small>` : ''), 1750)); }
// Pick one of three. Used by every game for the choices that build up a run. options: [{ id, name, text, tag, pic }]
export function pick(o, done) {
  root.querySelectorAll('.veil.pick').forEach(e => e.remove()); const v = el('div', 'veil on mid pick'), s = el('div', 'picks', `<h2>${o.title}</h2>${o.sub ? `<p class="psub">${o.sub}</p>` : ''}`); let gone = false;
  o.options.forEach((q, i) => { const b = el('button', 'pcard on' + (q.tag ? ' tagged' : ''), `${q.pic || ''}<span><b>${q.name}</b><small>${q.text}</small></span>${q.tag ? `<em>${q.tag}</em>` : ''}`); b.style.animationDelay = .06 + i * .09 + 's'; setTimeout(() => !gone && v.isConnected && sfx('card', { rate: 1 + i * .08 }), 60 + i * 90); const at = performance.now(); b.onclick = () => { if (gone || performance.now() - at < 420) return; gone = true; sfx('pick'); b.classList.add('taken'); s.classList.add('chosen'); setTimeout(() => { v.remove(); done(i, q); }, 260); }; s.append(b); });
  v.append(s); root.append(v); return v;
}
// A short shout for something good you just did. Never blocks play.
export function callout(t, sub, cls = '') { takeTurn(800, () => shout('callout ' + cls, `<b>${t}</b>${sub ? `<small>${sub}</small>` : ''}`, 1300)); }
// The big one walks in: letterbox, face, name, one dry line.
export function bossCard(o) { root.querySelectorAll('.bossin').forEach(e => e.remove()); const e = el('div', 'bossin live ' + (o.cls || ''), `<i></i><div>${o.img && have[o.img] ? img(o.img) : ''}<span><b>${o.name}</b><small>${o.line || ''}</small></span></div><i></i>`); root.append(e); setTimeout(() => e.classList.add('out'), (o.ms || 2300) - 350); setTimeout(() => e.remove(), o.ms || 2300); return e; }
export async function fadeTo(fn) { fade.classList.add('show'); await new Promise(r => setTimeout(r, 290)); try { await fn(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); } finally { fade.classList.remove('show'); } }
addEventListener('aa-say', e => { root.querySelectorAll('.say').forEach(q => q.remove()); const b = el('div', 'say' + (e.detail.big ? ' huge' : ''), esc(e.detail.text)); root.append(b); setTimeout(() => b.remove(), 1500 + e.detail.text.length * 62); });
export class Hud { // live counters along the top, one action button
  constructor() { this.box = el('div', 'hud live'); root.append(this.box); this.p = {}; }
  pill(id, icon, v = '') { const e = el('div', 'pill', g(icon) + `<b>${v}</b>`); this.box.append(e); this.p[id] = { e, b: e.querySelector('b'), v }; return this; }
  gap() { this.box.append(el('div', 'sp')); return this; }
  btn(icon, label, fn) { const b = el('button', 'rbtn on', g(icon, 26)); b.setAttribute('aria-label', label); b.onclick = () => { sfx('tap'); fn(); }; this.box.append(b); return b; }
  set(id, v, bump) { const p = this.p[id]; if (!p || p.v === v) return; p.v = v; p.b.textContent = v; if (bump) { p.e.classList.remove('bump'); void p.e.offsetWidth; p.e.classList.add('bump'); } }
  goal(html) { if (!this.gl) { this.gl = el('div', 'goal live'); root.append(this.gl); } if (this.gt !== html) { this.gt = html; this.gl.innerHTML = html; } return this.gl; }
  bar(k, label, bad) { if (!this.br) { const G2 = this.goal(''); this.br = el('div'); this.br.innerHTML = '<span></span><div class="bar"><i></i></div>'; G2.append(this.br); } this.br.style.display = k == null ? 'none' : ''; if (k == null) return; this.br.querySelector('span').textContent = label || ''; this.br.querySelector('.bar').className = 'bar' + (bad ? ' bad' : ''); this.br.querySelector('i').style.width = Math.max(0, Math.min(1, k)) * 100 + '%'; }
  action(label, input, o = {}) { const b = el('button', 'act on live' + (S.set.left ? ' left' : ''), `<i class="cd"></i><span>${label}</span>`); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); input.act = true; input.actHit = true; try { b.setPointerCapture(e.pointerId); } catch { } }); const up = () => input.act = false; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); root.append(b); this.ab = b; this.al = label; return b; }
  act(label, cd = 0, dim = false) { if (!this.ab) return; if (this.al !== label) { this.al = label; this.ab.querySelector('span').innerHTML = label; } this.ab.querySelector('.cd').style.height = cd * 100 + '%'; this.ab.classList.toggle('dim', dim); }
  hint(t) { if (this.ht === t) return; this.ht = t; if (!t) { this.he?.remove(); this.he = null; return; } if (!this.he) { this.he = el('div', 'hint live'); root.append(this.he); } this.he.innerHTML = t; }
}
export { fmt, full };
