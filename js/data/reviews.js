// Achievements, in the only format this world understands: five stars and one line.
import { S } from '../core/save.js'; import { PLACES, RIVALS, starsOf, maxStars, totalStars } from './world.js';
const kind = k => PLACES.filter(p => p.kind === k), won = k => kind(k).filter(p => starsOf(p.id)).length, lv = l => S.cells.some(c => c.b?.l >= l), rv = () => RIVALS.filter(p => S.rivals[p.id]?.stars).length;
// c = what just happened: { k: kind, r: result, p: place } or {}
export const REVIEWS = [
  ['real', 'Win your first bridge', 'Kevin', 'It was real. I have told everyone. Nobody replies.', () => won('bridge') >= 1],
  ['crowd', 'Finish a bridge with 150 or more', 'A Plus Sign', 'Finally, someone who walks through me on purpose.', c => c.k === 'bridge' && c.r.win && c.r.n >= 150],
  ['jars', 'Open every jar on a late bridge', 'Glass Enthusiast', 'Smashed all of them. Would be smashed again.', c => c.k === 'bridge' && c.r.win && c.p?.tier >= 5 && c.r.jars >= c.r.jarsAll && c.r.jarsAll > 1],
  ['bridges', 'Win every bridge', 'Toll Collector', 'They never once paid.', () => won('bridge') === kind('bridge').length],
  ['fort', 'Win your first fort', 'The Hearth', 'Warm. A little on fire. As described.', () => won('fort') >= 1],
  ['clean', 'Win a fort with the hearth untouched', 'Gate, Level 3', 'Nothing got past me. I would like that in writing.', c => c.k === 'fort' && c.r.win && c.r.low >= .999],
  ['forts', 'Win every fort', 'Porter', 'I carried this entire game. Literally. In my arms.', () => won('fort') === kind('fort').length],
  ['light', 'Light your first dark house', 'Lamp in the Hall', 'I had been waiting for a fuse since the tutorial.', () => won('house') >= 1],
  ['ghost', 'Win a dark house of 6 rooms or more without being touched', 'Husk, Asleep', 'Did not notice anything. Five stars.', c => c.k === 'house' && c.r.win && c.r.hits === 0 && c.r.rooms >= 6],
  ['photos', 'Find the photograph in three houses', 'Someone in the Photo', 'We were all smiling. Then we saw the subscription.', () => (S.stats.photos || 0) >= 3],
  ['houses', 'Light every dark house', 'The Landlord', 'Tenant left all the lights on. Withholding deposit.', () => won('house') === kind('house').length],
  ['tower', 'Win your first tower', 'Number 7', 'Beaten by an 8. No complaints. That is how it works.', () => won('tower') >= 1],
  ['sums', 'Win a late tower with no falls and no hints', 'Retired Accountant', 'At last, a game with an audit trail.', c => c.k === 'tower' && c.r.win && c.p?.tier >= 5 && c.r.stars >= 2 && c.r.clean],
  ['towers', 'Win every tower', 'The Fourth Floor', 'You do not visit any more. You ARE the fourth floor.', () => won('tower') === kind('tower').length],
  ['pin', 'Open a vault with no resets', 'Brass Pin', 'Pulled once, confidently. I felt seen.', c => c.k === 'vault' && c.r.win && c.r.stars === 3],
  ['vaults', 'Open every vault', 'Lava', 'Mixed feelings.', () => won('vault') === kind('vault').length],
  ['ram', 'Take your first island', 'Admiral Snooze', 'Woke me up. One star. Fine, five.', () => rv() >= 1],
  ['caps', 'Beat all five captains', 'The Coupon Queen', 'I would have accepted a voucher.', () => RIVALS.filter(p => p.cap).every(p => S.rivals[p.id]?.stars)],
  ['intact', 'Beat a captain and keep your whole crew', 'Crew Member 14', 'Nobody lost anybody. Get it. Nobody.', c => c.k === 'rival' && c.r.win && c.p?.cap && c.r.left >= c.r.crew0],
  ['merge', 'Merge 10 buildings', 'Two Small Tents', 'We are very happy together.', () => S.stats.merges >= 10],
  ['five', 'Own a level 5 building', 'Sixteen Small Tents', 'Please stop. We are a cathedral now.', () => lv(5)],
  ['land', 'Grow to 40 squares of land', 'Cartographer', 'I have run out of paper and patience.', () => S.cells.length >= 40],
  ['close', 'Close 50 popup adverts', 'Popup', 'You did not even read me.', () => S.stats.pops >= 50],
  ['bottles', 'Find 8 bottles', 'Message in a Bottle', 'You are the first person to write back. You did not write back.', () => Object.keys(S.seen).filter(k => /^b\d+$/.test(k)).length >= 8],
  ['endless', 'Reach wave 15 on an endless bridge', 'The Other Side', 'There isn\'t one. Lovely walk though.', () => (S.best.bridge || 0) >= 15],
  ['siege', 'Reach wave 12 in an endless fort', 'Horn', 'BWAAAAAMP. Would recommend.', () => (S.best.fort || 0) >= 12],
  ['fall', 'Lose 25 times', 'The Announcer', 'I said "you could do better" and I stand by it.', () => S.stats.fails >= 25],
  ['end', 'Close the ad', 'The Sponsor', 'My button was very small. You were very patient.', () => S.done],
  ['all', 'Earn every star', 'Nobody', 'Exactly as advertised.', () => totalStars() >= maxStars],
];
export const reviewCoins = () => 20 + (S.maxRegion || 0) * 20;
export function newReviews(c = {}) { S.reviews ||= []; const out = []; REVIEWS.forEach((q, i) => { if (S.reviews.includes(q[0])) return; let ok = false; try { ok = !!q[4](c.r ? c : { k: '', r: {} }); } catch { } if (ok) { S.reviews.push(q[0]); S.coins += reviewCoins(i); out.push({ q, coins: reviewCoins(i) }); } }); return out; }
