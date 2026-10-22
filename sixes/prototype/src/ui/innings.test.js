// v25: bowler figures must equal the batting card (runs, balls, overs). Regression for the result card that showed
// 0-43 off 2.1 against 39/0 off 2.0: the card backfilled the final ball from G.log before the HUD observed it, then the HUD added it again.
import { createInnings, overs } from './innings.js';
globalThis.window = globalThis.window || {};
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const C = { bowlers: { trundler: { name: 'Trundler' }, quick: { name: 'Quick' } }, nets: false, wickets: 3 };
const BL = ['trundler', 'quick'];
const runsSeq = [1, 4, 4, 4, 4, 1, 4, 4, 4, 4, 1, 4]; // the smoke-test innings: 39/0 off 12 balls
function play(seq, { cardBeforeLast = false, skip = [] } = {}) {
  const I = createInnings(), G = { ball: 0, runs: 0, wkts: 0, log: '', onStrike: 0 };
  seq.forEach((v, n) => {
    const out = v === 'W', runs = out ? 0 : v, S = { phase: 'runup', d: { bowler: BL[n % BL.length] }, C };
    I.observe(G, S, 'aussie');                                   // new delivery seen by the HUD
    S.phase = 'done'; S.result = { runs, out, how: out ? 'BOWLED' : '' };
    G.ball++; G.runs += runs; if (out) G.wkts++; G.log += out ? 'W' : runs === 0 ? '·' : String(runs);   // main.js score()
    const last = n === seq.length - 1;
    if (last && cardBeforeLast) I.backfill(G.log, i => BL[i % BL.length]);     // endOfInningsCard -> menu render, same frame, before draw
    if (!skip.includes(n)) { I.observe(G, S, 'aussie'); I.observe(G, S, 'aussie'); } // drawHUD on the next frames
    if (last) I.backfill(G.log, i => BL[i % BL.length]);         // the 80 ms re-render
  });
  return { I, G };
}
function check(tag, { I, G }) {
  const bw = I.bowlers(C, 'aussie'), bt = I.batters(C, 'aussie');
  const bR = bw.reduce((a, b) => a + b.r, 0), bB = bw.reduce((a, b) => a + b.b, 0), bW = bw.reduce((a, b) => a + b.w, 0);
  const tR = bt.reduce((a, b) => a + b.r, 0), tB = bt.reduce((a, b) => a + b.b, 0);
  ok(I.balls.length === G.ball && bB === G.ball && overs(bB) === overs(G.ball), `${tag}: bowler balls ${bB} (${overs(bB)} ov) = innings ${G.ball} (${overs(G.ball)} ov)`);
  ok(bR === G.runs && tR === G.runs, `${tag}: bowler runs ${bR} = batting card ${tR} = total ${G.runs} (no extras in the sim: every run is off the bat)`);
  ok(bW === G.wkts, `${tag}: bowler wickets ${bW} = ${G.wkts}`);
  return bw;
}
check('all observed', play(runsSeq));
const bw = check('result card opens before the HUD sees the last ball', play(runsSeq, { cardBeforeLast: true }));
ok(bw.find(b => b.id === 'quick').r === 4 + 1 + 4 + 4 + 4 + 4 && bw.find(b => b.id === 'trundler').r === 1 + 4 + 4 + 4 + 4 + 1, 'per-bowler split matches the rotation (no ball moved between bowlers)');
check('wicket on the last ball, card first', play([1, 4, 'W', 0, 2, 'W', 6, 1, 0, 4, 1, 'W'], { cardBeforeLast: true }));
check('last delivery never observed by the HUD is backfilled once from the log', play(runsSeq, { skip: [11], cardBeforeLast: true }));
console.log(fails ? `${fails} INNINGS QA FAILED` : 'INNINGS QA ALL PASS'); process.exit(fails ? 1 : 0);
