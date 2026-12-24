// The Dark House, what is written on the glass: one line that says what to do, a map, your hands and the second button.
import { S } from './base.js';
import { el, root, img, hasMedia, g as glyph } from '../ui/ui.js';
import { toyPic } from './thumb.js';
import { TOOLS } from '../sim/house.js';

const K = 12; // map pixels per tile
const pic = n => hasMedia(n) ? img(n) : '';
export class HouseHud {
  constructor(s, onTool) {
    this.s = s; const side = S.set.left ? ' right' : '';
    this.goal = el('div', 'hz live'); this.goal.innerHTML = '<i></i><span></span>';
    this.bat = el('div', 'hzbat live', '<small>Torch</small><div class="bar"><i></i></div>');
    this.hands = el('div', 'hzhands live' + side);
    this.tool = el('button', 'hztool on live' + side); this.tool.style.display = 'none';
    this.tool.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); onTool(); });
    const W = 98, H = Math.round(W * s.H / s.W);
    this.map = el('canvas', 'mapbox hzmap live'); this.map.width = s.W * K + 8; this.map.height = s.H * K + 8; this.map.style.cssText = `width:${W}px;height:${H}px`;
    // the two stars you can still win on the way, right under the map
    this.stars = el('div', 'hzstars live'); this.stars.style.top = `calc(var(--st) + ${70 + H}px)`;
    root.append(this.goal, this.bat, this.hands, this.map, this.stars, this.tool);
    this.reveal = 0; this.steps = [];
  }
  // One instruction at a time. `mood`: '', 'bad' when something is after you, 'huge' in the finish.
  say(text, icon, mood = '') {
    const key = text + icon + mood; if (this.key === key) return; this.key = key;
    this.goal.className = 'hz live ' + mood + (text ? '' : ' none');
    this.goal.firstChild.innerHTML = icon.startsWith('ico_') ? pic(icon) : glyph(icon, 24);
    this.goal.lastChild.innerHTML = text;
    this.goal.style.animation = 'none'; void this.goal.offsetWidth; this.goal.style.animation = '';
  }
  update(hide) {
    const s = this.s, h = s.h, T = s.tools[0], b = Math.round(h.bat * 24);
    if (this.b !== b) { this.b = b; this.bat.style.opacity = b > 22 ? 0 : 1; this.bat.classList.toggle('low', h.bat < .3); this.bat.querySelector('i').style.width = h.bat * 100 + '%'; }
    const hk = s.bulbs + '/' + s.cap + hide;
    if (this.hk !== hk) { this.hk = hk; this.hands.style.display = hide ? 'none' : ''; this.hands.innerHTML = Array.from({ length: s.cap }, (_, i) => `<span class="${i < s.bulbs ? 'full' : ''}">${pic('ico_bulb')}</span>`).join(''); }
    const tk = T && !hide ? T.id + T.n : '';
    if (this.tk !== tk) { this.tk = tk; this.tool.style.display = tk ? '' : 'none'; if (tk) this.tool.innerHTML = `${toyPic(T.id)}<b>${TOOLS[T.id].verb}</b><em>${T.n}</em>`; }
    this.map.style.opacity = this.stars.style.opacity = hide ? 0 : 1;
    const S2 = s.star(), sk = S2.now + S2.ok + !!S2.lost + s.photo;
    if (this.sk !== sk) {
      const row = (ok, lost, what) => `<span class="${lost ? 'lost' : ok ? 'ok' : ''}">${glyph('star', 17)}${what}</span>`;
      if (this.sk) { this.stars.classList.remove('bump'); void this.stars.offsetWidth; this.stars.classList.add('bump'); }
      this.sk = sk; this.stars.innerHTML = row(S2.ok, S2.lost, `${glyph(S2.icon, 17)}${S2.now}`) + row(s.photo, false, s.photo ? 'Photo' : 'Photo ?');
    }
  }
  draw(t) {
    const c = this.map.getContext('2d'), s = this.s, h = s.h, blink = t * 2.4 % 1 < .5;
    const dot = (x, y, r, fill, line) => { c.beginPath(); c.arc(x * K, y * K, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.stroke(); } };
    const star = (x, y) => { c.font = '900 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 6; c.strokeStyle = '#2b1626'; c.strokeText('★', x * K, y * K); c.fillStyle = '#ffc23d'; c.fillText('★', x * K, y * K); c.lineWidth = 3; c.textBaseline = 'alphabetic'; };
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 9999, 9999); c.translate(4, 4); c.lineWidth = 3;
    for (const q of s.rooms) {
      c.fillStyle = q.on ? (q.bad && blink ? '#8a5a2a' : '#ffcf6b') : q.done ? '#7a5636' : q.seen ? '#41528f' : '#222a4e';
      c.fillRect(q.x * K + 1.5, q.y * K + 1.5, q.w * K - 3, q.h * K - 3);
      if (!q.done && (q.seen || s.known) && s.phase === 'search') for (let i = q.put; i < q.need; i++) dot(q.fx.x + (i - (q.need - 1) / 2) * 1.5, q.fx.y, 6, null, s.bulbs && blink ? '#ffe27a' : '#e8ecff');
      if (!q.done && s.twist === 'flicker' && q.type === 'boiler') { c.fillStyle = '#ff9f5a'; c.font = '900 26px sans-serif'; c.textAlign = 'center'; c.fillText('!', q.fx.x * K, (q.y + q.h) * K - 8); }
    }
    for (const D of s.doors) { c.fillStyle = D.st === 1 ? '#fff1d6' : D.st === 2 ? '#ff7a8a' : '#0c1226'; const w = D.st === 1 ? 6 : 5, a = D.a * K + 4, L = (D.b - D.a) * K - 8; D.v ? c.fillRect(D.c * K - w / 2, a, w, L) : c.fillRect(a, D.c * K - w / 2, L, w); }
    if (s.phase === 'search') {
      for (const f of s.stuff) { if (f.k === 'drawer' && f.item === 'bulb' && (f.tip || s.known || f.open)) dot(f.x, f.y, 6, '#b6ff6a', '#2b1626'); if (f.hint && f.item) star(f.x, f.y); if (f.lodger != null && f.heard) dot(f.x, f.y, blink ? 7 : 5, '#7df3e6', '#0c1226'); if (f.ring) { dot(f.x, f.y, 7, '#ff8f9f', '#fff'); dot(f.x, f.y, 8 + t * 22 % 18, null, '#ff8f9f'); } }
    } else if (s.box) { const q = s.box; dot(q.x, q.y, blink ? 13 : 9, '#ffe27a', '#2b1626'); dot(q.x, q.y, 12 + t * 26 % 26, null, '#ffe27a'); }
    if (this.reveal > 0) { c.globalAlpha = Math.min(1, this.reveal); for (const k of s.husks) if (k.st !== 'still') dot(k.x, k.y, 6, '#ff5f86'); c.globalAlpha = 1; }
    for (const p of this.steps) { c.globalAlpha = Math.max(0, 1 - p.t); dot(p.x, p.y, 6 + p.t * 16, null, '#ff4d6d'); } c.globalAlpha = 1;
    if (s.lord && (s.phase === 'run' || s.twist === 'landlord' || (s.has('bell') && s.d))) dot(s.lord.x, s.lord.y, blink ? 10 : 8, '#ff2f55', '#fff');
    c.save(); c.translate(h.x * K, h.y * K); c.rotate(h.a); c.beginPath(); c.moveTo(12, 0); c.lineTo(-8, 8); c.lineTo(-4, 0); c.lineTo(-8, -8); c.closePath(); c.fillStyle = '#ffc23d'; c.fill(); c.strokeStyle = '#2b1626'; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  step(x, y) { this.steps.push({ x, y, t: 0 }); if (this.steps.length > 5) this.steps.shift(); }
  tick(dt) { this.reveal = Math.max(0, this.reveal - dt * .8); for (const p of this.steps) p.t += dt * 1.1; this.steps = this.steps.filter(p => p.t < 1); }
}
