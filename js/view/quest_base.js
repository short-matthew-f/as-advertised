// The Quest: what its view files share. Colours, sizes, names and how a number is written.
import { voice } from './base.js';
export const OK = 0xd4ffb0, GOLD = 0xffd23d, PINK = 0xff9cc4, CYAN = 0x9ff5ec, GREY = 0xcfc3d8, TILT = .8, FOV = 30, NEAR = 39;
export const TWO = ['', '2']; // the second one's part of a state has a 2 behind every name
export const HIM = ['Mister Install', 'The Cooldown', 'The Battle Pass', 'The Algorithm', 'Terms & Conditions'];
export const num = n => { n = Math.round(n); return n < 1e6 ? String(n) : (Math.floor(n / 1e4) / 100).toFixed(2) + 'M'; };
export const fit = s => [1, 1, 1, 1, .9, .78, .68, .6][Math.min(7, String(s).length)]; // longer numbers are written smaller
const said = new Set(); // announcer lines, one each per visit
export const say = (id, p = 1) => { if (!said.has(id) && Math.random() < p) { said.add(id); voice(id); } };
