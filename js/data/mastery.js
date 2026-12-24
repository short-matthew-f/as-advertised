// Every game has its own ladder. Playing it earns points; each rung puts something new into that game's pool.
import { S } from '../core/save.js';
// need[i] = points for rung i+1, scaled so the whole campaign with every star reaches about rung 6 of 8.
const STEP = [.07, .17, .3, .45, .62, .82, 1.1, 1.45], FULLXP = { bridge: 400, fort: 240, house: 200, tower: 360, vault: 200, mill: 200, rival: 560 };
export const MASTERY = { // id: what the game's own rules call it. Until it is earned, that thing is simply not offered.
  bridge: [['bounce', 'Bounce', 'Shots skip on to a second target.'], ['arc', 'Arc', 'A new weapon in the jars.'], ['locksmith', 'Locksmith', 'Jars open faster and wait longer.'], ['toy', 'The big toy', 'A giant doll can come out of a jar and walk in front.'], ['twin', 'Twin', 'A new weapon in the jars.'], ['recruiter', 'Recruiter', 'People join as you win fights.'], ['pickgun', 'Pick your weapon', 'Choose what to start each bridge with.'], ['third', 'A third toll', 'One more set of booths on every bridge.']],
  fort: [['thorns', 'Thorns', 'Gates bite back.'], ['secondbow', 'Second bow', 'A helper who shoots with you.'], ['tar', 'Tar', 'The roads slow them down.'], ['interest', 'Interest', 'Your pack earns a little after each wave.'], ['volley', 'Volley', 'Towers sometimes fire twice.'], ['lucky', 'Lucky chest', 'One good now, one later.'], ['scarecrow', 'Scarecrow', 'They go for it first.'], ['head', 'Head start', 'Pick one good before the first wave.']],
  house: [['wedge', 'Door wedge', 'On the porch: a door that holds three times as long.'], ['night', 'Night light', 'On the porch: a small safe circle, for good.'], ['pockets', 'Deeper pockets', 'One more use of whatever you bring.'], ['slippers', 'Slippers', 'Quieter steps, in every house.'], ['bell', 'Bell on his collar', 'The Landlord is always on your map.'], ['bulbs', 'Packed lunch', 'Start with a bulb in hand and one more heart.'], ['hinges', 'Better hinges', 'Every door lasts a third longer.'], ['two', 'Two things', 'Bring two tools instead of one.']],
  tower: [['shoes', 'Big shoes', 'A relic: your next × is one bigger.'], ['loupe', 'Loupe', 'A relic: see behind every curtain.'], ['receipt', 'Receipt', 'A relic: when ÷ cuts you down, half of it comes back.'], ['hourglass', 'Hourglass', 'A relic: nobody grows, shrinks or steals.'], ['skeleton', 'Skeleton key', 'A relic: every lock is open.'], ['bargain', 'Bargain bin', 'Every relic also makes you a tenth bigger.'], ['ladder', 'Rope ladder', 'A relic: start every tower a tenth bigger.'], ['four', 'A longer shelf', 'Up to four relics to choose from.']],
  vault: [
    ['handful', 'One on the house', 'A fourth handful at the end. It costs you nothing.'], ['kind', 'Kinder cups', 'An empty cup beside the five becomes a two.'],
    ['net', 'Net', 'Coins in an empty cup still pay half.'], ['insure', 'Insurance', 'Your first disaster spills nothing.'],
    ['wide', 'A wider five', 'The best cup is easier to hit.'], ['tip', 'Tip-off', 'Once a visit, the bulb shows the right first pin.'],
    ['magnet', 'Magnet', 'Eight stray coins come along from every board.'], ['gold', 'Gilded pegs', 'Eight pegs pay when they are hit.']],
  mill: [
    ['hands', 'One more pair of hands', 'Every floor starts with another gunner.'], ['bags', 'Bigger bags', 'Everyone carries two more.'],
    ['drummer', 'Drummer', 'A card: he fires nothing, and everything runs faster.'], ['planks', 'Thicker planks', 'A knock takes a quarter less off the wall.'],
    ['stock', 'Stock room', 'The belt has something on it before you begin.'], ['wind', 'Second wind', 'After a golden Rush the next one is ready sooner.'],
    ['overtime', 'Overtime', 'Filling the floor pays off for longer.'], ['plate', 'Gold plate', 'A golden Rush hits much harder.']],
  rival: [['shields', 'Shield wall', 'A tactic: charges hit harder and hurt less.'], ['bombard', 'Bombard', 'A tactic: shells fall on their biggest one.'], ['fast', 'Fast hands', 'Gathering takes less time.'], ['ambush', 'Ambush', 'A tactic: some of you land behind them.'], ['medic', 'Medics', 'Crew mend on your own land.'], ['veterans', 'Veterans', 'Two of your crew start bigger.'], ['banner', 'The banner', 'A tactic: near you, land turns faster and hits hurt less.'], ['titan', 'Titans', 'Crew can pair up once more, into one worth 16.']] };
// Games whose new rules are in. The others keep earning quietly, but promise nothing they cannot do yet.
export const READY = new Set(['tower', 'fort', 'house', 'rival', 'bridge', 'vault', 'mill']);
export const need = (k, i) => Math.round(STEP[i] * FULLXP[k] / 5) * 5; export const LEVELS = 8;
export const xpOf = k => S.mastery?.[k] || 0; export const levelOf = (k, x = xpOf(k)) => { let n = 0; while (n < LEVELS && x >= need(k, n)) n++; return n; };
export const unlocked = k => MASTERY[k].slice(0, levelOf(k)).map(m => m[0]);
export function progress(k, x = xpOf(k)) { const n = levelOf(k, x), a = n ? need(k, n - 1) : 0; return n >= LEVELS ? 1 : (x - a) / (need(k, n) - a); }
// Returns the rungs just reached, to be shown on the results sheet.
export function earn(k, r, tier = 0) { if (!MASTERY[k]) return null; S.mastery ||= {}; const b = levelOf(k), x0 = xpOf(k), g = Math.round((r.xp ?? (r.win ? 10 + 10 * (r.stars || 0) : 5)) * (1 + tier * .02)); S.mastery[k] = x0 + g; const n = levelOf(k); if (!READY.has(k)) return null; return { k, got: g, from: progress(k, x0), to: progress(k), level: n, up: MASTERY[k].slice(b, n) }; }
// Saves from before mastery existed get credit for what they already won.
export function backfill(places, rivals) { if (S.mastery) return; S.mastery = {}; for (const p of places) { const s = S.places[p.id]?.stars; if (s) S.mastery[p.kind] = (S.mastery[p.kind] || 0) + 10 + 10 * s; } for (const p of rivals) { const s = S.rivals[p.id]?.stars; if (s) S.mastery.rival = (S.mastery.rival || 0) + 10 + 10 * s; } }
// Personal records: facts = [{ k, t, v, s?, low? }]
export function record(kind, facts = []) { S.rec ||= {}; return facts.map(f => { const id = kind + ':' + f.k, o = S.rec[id], best = o == null || (f.low ? f.v < o : f.v > o); if (best && f.v != null) S.rec[id] = f.v; return { ...f, rec: best && o != null, old: o }; }); }
