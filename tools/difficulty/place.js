// Difficulty harness (DIFFICULTY.md, "The bowlers by tier"): place a bowler on the ladder. A median batter (the bot of sixes.js) faces each
// bowler at each helper on the default ground; the table shows runs per ball and out per ball, and each tier's band (its bowlers' range at
// the tier's own helper). A bowler belongs in the tier whose band holds its numbers at that tier's helper.
//   node tools/difficulty/place.js                   every bowler of every tier, plus the bowlers in no tier
//   node tools/difficulty/place.js --only swingbowler,tearaway --k 2 --skill good
const SX = require('./sixes.js'), L = require('./lib.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const K = +arg('k', 1), skill = arg('skill', 'median'), venue = arg('venue', 'aussie'), C = SX.C0, HS = Object.keys(SX.HELPERS);
const tierOf = b => Object.keys(C.tiers).find(t => C.tiers[t].bowlers.includes(b)) || null;
const helperOf = t => HS.find(h => SX.HELPERS[h] === t);
const all = Object.keys(C.bowlers).filter(b => b !== 'machine'), only = arg('only', null), list = only ? only.split(',') : all;
const R = {}; for (const b of new Set(all.concat(list))) { R[b] = {}; for (const h of HS) R[b][h] = SX.balls({ skill, players: 3 * K, balls: 30, helper: h, bowler: b, venue }); }
const pc = L.pc, n2 = x => x.toFixed(2);
console.log(`A ${L.SKILLS[skill].label.toLowerCase()} batter at ${venue}: runs per ball, out per ball (${3 * K} players x 30 balls)\n`);
console.log(`| Bowler | Tier | ${HS.join(' | ')} |`); console.log(`|---|---|${HS.map(() => '---').join('|')}|`);
for (const b of Object.keys(R)) console.log(`| ${C.bowlers[b].name} (\`${b}\`) | ${tierOf(b) ? C.tiers[tierOf(b)].label : '-'} | ${HS.map(h => `${n2(R[b][h].rpb)}, ${pc(R[b][h].out)}`).join(' | ')} |`);
console.log('\nEach tier at its own helper (the band of its bowlers, without the one being placed):\n');
for (const t of Object.keys(C.tiers)) { const h = helperOf(t), bs = C.tiers[t].bowlers.filter(b => R[b] && !list.includes(b) || !only && R[b]);
  if (!bs.length) continue; const o = bs.map(b => R[b][h].out), r = bs.map(b => R[b][h].rpb);
  console.log(`- ${C.tiers[t].label} (${h}): out ${pc(Math.min(...o))} to ${pc(Math.max(...o))}, runs ${n2(Math.min(...r))} to ${n2(Math.max(...r))}`); }
if (only) { console.log(''); for (const b of list) console.log(`- ${C.bowlers[b].name}: ${HS.map(h => `${h} out ${pc(R[b][h].out)}, ${n2(R[b][h].rpb)} runs`).join('; ')}`); }
