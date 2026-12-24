// Patching: look for a new build at launch, whenever the app comes back to the front, and every few minutes.
// The new files download in the background; the swap waits until you are not mid-level, then reloads once.
import { save } from './save.js';
export const patch = { version: '', state: 'idle', done: 0, total: 0, safe: () => true, onChange: () => { }, news: null };
let reg, last = 0, reloading = false; const G = 'asadv.reloaded';
const set = (s, o = {}) => { Object.assign(patch, { state: s }, o); patch.onChange(patch); };
export async function initUpdates() {
  try { const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json(); patch.live = v.version; } catch { }
  if (!('serviceWorker' in navigator) || (location.hostname === 'localhost' && !location.search.includes('sw'))) { patch.version = patch.live || 'dev'; patch.onChange(patch); return; }
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('message', e => { const m = e.data || {}; if (m.type === 'version') { patch.version = m.version; patch.onChange(patch); } if (m.type === 'patch-progress' && had) set('downloading', { done: m.done, total: m.total, next: m.version }); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had && !patch.forced) { ask(); return; } if (reloading) return; reloading = true; save(true); try { sessionStorage.setItem(G, String(Date.now())); } catch { } location.reload(); });
  try { reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch (e) { patch.version = patch.live || '?'; patch.onChange(patch); return; }
  ask(); watch(reg.installing); if (reg.waiting && had) ready(); reg.addEventListener('updatefound', () => watch(reg.installing));
  navigator.serviceWorker.ready.then(r => { r.active?.postMessage({ type: 'warm' }); ask(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); addEventListener('pageshow', () => check()); addEventListener('online', () => check()); setInterval(() => check(), 4 * 60e3); check(true);
}
function ask() { (navigator.serviceWorker.controller || reg?.active)?.postMessage({ type: 'version' }); }
function watch(w) { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(); if (w.state === 'redundant' && patch.state === 'downloading') set('idle'); }); }
export async function check(force) { if (!reg || document.hidden) return; const t = Date.now(); if (!force && t - last < 45e3) return; last = t; try { await reg.update(); } catch { } if (reg.waiting) ready(); }
export async function checkNow() { if (!reg) return 'Patches only work in the installed app.'; last = 0; try { const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json(); await reg.update(); if (reg.waiting) { ready(); return 'Patch ' + v.version + ' is ready.'; } if (reg.installing) return 'Downloading ' + v.version + '…'; return v.version === patch.version ? 'You have the latest version.' : 'Patch ' + v.version + ' is on its way.'; } catch { return 'Could not reach the server. Are you offline?'; } }
function ready() { if (patch.state === 'ready') return; set('ready'); apply(); }
export function apply(force) { if (!reg?.waiting || reloading) return false; if (!force && !patch.safe()) return false; let g = 0; try { g = +sessionStorage.getItem(G) || 0; } catch { } if (!force && Date.now() - g < 20e3) { setTimeout(() => apply(), 21e3); return false; } patch.forced = true; reg.waiting.postMessage({ type: 'swap' }); return true; }
