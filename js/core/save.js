const KEY = 'asadv.save', BK = 'asadv.save.bak';
export const fresh = () => ({ v: 1, number: 1, coins: 0, crew: 1, region: 0, maxRegion: 0, cells: [{ x: 0, y: 0 }], places: {}, rivals: {}, perks: [], seen: {}, stats: { played: 0, time: 0, pops: 0, coins: 0, fails: 0, merges: 0 }, best: {}, pos: {}, set: { music: .7, sfx: .9, voice: 1, quality: 'auto', shake: 1, left: 0, loud: 0, captions: 1 }, done: false, made: Date.now() });
export let S = fresh();
function valid(o) { return o && typeof o === 'object' && o.v >= 1 && Array.isArray(o.cells) && o.cells.length && Number.isFinite(o.number); }
function adopt(o) { const f = fresh(); S = { ...f, ...o, set: { ...f.set, ...o.set }, stats: { ...f.stats, ...o.stats } }; return S; }
export function load() { for (const k of [KEY, BK]) try { const o = JSON.parse(localStorage.getItem(k)); if (valid(o)) return adopt(o); } catch { } return S; }
let tm = 0; export let noSave = false; export const setNoSave = v => noSave = v;
export function save(now) { if (noSave) return; clearTimeout(tm); const w = () => { try { const p = localStorage.getItem(KEY); if (p && Math.random() < .2) localStorage.setItem(BK, p); localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('save failed', e.message); } }; now ? w() : tm = setTimeout(w, 400); }
export const exportCode = () => btoa(unescape(encodeURIComponent(JSON.stringify(S))));
export function importCode(t) { const o = JSON.parse(decodeURIComponent(escape(atob(t.trim())))); if (!valid(o)) throw new Error('That is not an As Advertised save.'); try { localStorage.setItem(BK, JSON.stringify(S)); } catch { } adopt(o); save(true); }
export function wipe() { const set = S.set; S = fresh(); S.set = set; save(true); }
addEventListener('pagehide', () => save(true)); document.addEventListener('visibilitychange', () => document.hidden && save(true));
navigator.storage?.persist?.().catch(() => { });
