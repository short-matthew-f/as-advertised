// The next two waves as pictures over the cards: who comes, and what your floor does to each sort of them every second.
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
export const who = (k, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${pic[k] || pic.grunt}</svg>`;
export const WORD = { grunt: 'plain', runner: 'quick', shield: 'shields', brute: 'big', tin: 'armour', paper: 'paper', boss: 'boss' };
const num = v => v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v);
// One column for each wave. A row: who, how many, and "14 of 40" with a bar. It says ✓ or it does not: not by colour alone.
export function waves(look) {
  const col = (w, i) => `<div class="mw"><h4>${i ? 'After that' : 'Next'}</h4>${w.sorts.map(t => {
    const ok = num(t.has) >= num(w.need);
    return `<p class="${ok ? 'ok' : 'low'}">${who(t.k)}<span><b>${WORD[t.k] || ''}${t.n > 1 ? ' ×' + t.n : ''}</b><s><u style="width:${Math.min(100, Math.round(t.has / w.need * 100))}%"></u></s></span><em>${num(t.has)}<small>of ${num(w.need)}</small></em></p>`;
  }).join('')}${w.gift ? `<p class="gift"><i style="background:#${COLOUR[w.gift].toString(16).padStart(6, '0')}">➜</i>${w.gift === 'kiln' ? 'Furnace' : 'Packer'} on its way</p>` : ''}</div>`;
  return `<div class="mws"><h5>Each second: what you do, of what they need</h5>${look.map(col).join('')}</div>`;
}
