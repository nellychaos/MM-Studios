// React QA: a reaction-limited batter. Unlike qa_tiers.js (an oracle that knows the length and line before the ball is bowled), this
// bot may only use what a human could have seen REACT_MS (200 ms) before it had to commit. The ball is read from the hand and the
// first part of the flight: the length and the line become clearer the longer it is watched (sigma falls with watching time), and
// it is exact once the bounce has been seen. The bot then chooses the stroke a good player would (short and high on the body: hook
// or pull; short and wide: cut; up to the bat: a drive by line) and starts the swing so it meets the ball, with timing noise.
// Policies (how late the shot must be fixed, and how long the swing takes):
//   drag    today's Flick drag: the shot is fixed ~150 ms before the release of the finger, and the swing takes swingDur(power)
//   react1  the React flick as a plain swing (step 1, the sim before v28): fixed ~30 ms before the swing, the drag's swing time
//   react   the React flick in sim v28: the swing carries its footwork and takes C.react.swingDur
//   react@D the same with a swing of D seconds
// node qa_react.js [--n 400] [--bowlers express,quick,trundler,offspin,legspin] [--policies drag,react1,react] [--line] [--press]
//   --line: the batter also lines up on the line it read (a good player's feet, or an auto line-up assist); default off
//   --press: the batter holds a forward press (front foot, the pad) until the flick, so a back-foot shot is a late switch (sim v28 cost)
const C0 = require('./config.js'), Sm = require('./sim.js');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const N = +opt('n', 400), BOWLERS = opt('bowlers', 'express,quick,trundler,offspin,legspin').split(','), POLS = opt('policies', 'drag,react1,react').split(','), LINE = argv.includes('--line'), PRESS = argv.includes('--press');
const REACT_MS = +opt('react', 200), SIG_MS = +opt('sig', 24);
const hh = (s, k) => { let x = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const gs = (s, k) => Math.sqrt(-2 * Math.log(Math.max(1e-6, hh(s, k)))) * Math.cos(6.2832 * hh(s, k + 0.5));
const policy = p => { const [name, d] = p.split('@'); return { name: p, lead: name === 'drag' ? 0.15 : 0.03, react: name === 'react', dur: d ? +d : null }; };
function cfgFor(P) { if (P.dur == null) return C0; const C = JSON.parse(JSON.stringify(C0)); C.react.swingDur = P.dur; return C; }
// the stroke a good player picks for what they read: [aim deg, front foot?]
function choose(est) { if (est.short) { if (est.z > 1.05 && est.x < 0.25) return [est.z > 1.35 ? -135 : -90, false]; if (est.x > 0.45) return [90, false]; if (est.z > 0.95) return [-90, false]; return [30, false]; }
  return [est.x > 0.25 ? 40 : est.x < -0.15 ? -35 : 0, true]; }
function play(b, s, P, C) {
  const S = Sm.create(C, s * 7919, b), hz = C.hz, rel = S.releaseTick / hz, d = S.d, bounceDist = C.stumpsY - d.bounceY;
  // what the batter has seen by the time the shot must be fixed; first a guess of when that is (the stock ball's crossing)
  const front = Sm.predict(C, S.seed, b, 'front', 0.6), back = Sm.predict(C, S.seed, b, 'back', -0.7);
  const speed = 0.85, dur = P.react ? Sm.swingTime(C, { react: true }) : Sm.swingDur(C, speed), tCross = (front.cross ? front.cross.tick : S.releaseTick + 0.5 * hz) / hz;
  const tSwing = tCross - dur, tInfo = tSwing - P.lead - REACT_MS / 1000 - rel; // seconds of flight seen before the decision
  const tBounce = d.bounceY != null ? (d.bounceY - C.releaseY) / (C.bowlers[b].speed || 30) : 9;
  const w = Math.max(0, tInfo), seenBounce = tInfo >= tBounce + 0.02;
  const sigL = seenBounce ? 0.15 : tInfo <= 0 ? 99 : 3.5 * Math.exp(-w / 0.09) + 0.3, sigZ = 0.6 * Math.exp(-w / 0.12) + 0.06, sigX = 0.35 * Math.exp(-w / 0.12) + 0.05;
  const cr = (front.cross || back.cross || { x: 0, z: 0.8 }), crB = back.cross || cr;
  const lenEst = sigL > 50 ? 4.5 /* nothing seen: the stock length */ : bounceDist + gs(s, 3) * sigL, short = lenEst >= 8;
  const truth = short ? crB : cr, est = { short, z: truth.z + gs(s, 4) * sigZ, x: truth.x - (C.batX || 0) + gs(s, 5) * sigX };
  const [aim, fr] = choose(est), r = aim * Math.PI / 180, ax = Math.sin(r), ay = -Math.cos(r), hx = fr ? 0.6 : -0.7;
  const need = Sm.needHips(aim)[0]; let open = need; for (const op of [need, 0, -0.6, 0.6, -1, 1]) { const g = Sm.grammar(C, hx, op, ax, ay, speed, 0, 0); if (g && g !== 'fdef' && g !== 'bdef') { open = op; break; } }
  Sm.input(S, { type: 'hips', hx: PRESS ? 0.8 : 0, hz: 0, open: 0 }); // the game starts each ball balanced (main.js newBall); --press: a forward press held while the ball comes
  if (!P.react) Sm.input(S, { type: 'hips', hx, hz: 0, open });
  const gram = Sm.grammar(C, hx, open, ax, ay, speed, 0, 0);
  if (LINE) { const BP = Sm.batPlane(C, hx, ax, ay, gram), FF = Sm.footFit(C, { shift: 0, open }, { ax, ay, open, hz: 0 }, gram, { level: 0 }, BP.horiz); Sm.input(S, { type: 'guard', v: Math.max(-1.2, Math.min(1.2, est.x + (C.batX || 0) - FF.line)) }); }
  // when to swing: the crossing of the chosen stroke's own plane, as read (its error grows when little was seen), plus timing noise
  const P2 = Sm.predict(C, S.seed, b, fr ? 'front' : 'back', hx, { ax, ay, gram }), ct = P2.cross ? P2.cross.tick : Math.round(tCross * hz);
  const tErr = (SIG_MS / 1000) * gs(s, 7) + (seenBounce ? 0 : Math.min(0.05, 0.02 * sigL) * gs(s, 8));
  const t = Math.round(ct - dur * hz + tErr * hz);
  while (S.phase !== 'done' && S.tick < 30 * hz) { if (S.tick === t) Sm.input(S, P.react ? { type: 'swing', ax, ay, speed, loft: 0, scheme: 'react', hx, hz: 0, open } : { type: 'swing', ax, ay, speed, loft: 0 }); Sm.step(S); }
  const res = S.result || {}, D = S.debug || {};
  return { sw: (S.bat.swing || {}).switchK || 0, runs: res.runs || 0, out: !!res.out, middled: /SWEET|middle/i.test(D.contact || ''), contact: !!S.hit, short: bounceDist >= 8, readShort: short, gram, tInfo, seenBounce, hook: gram === 'hook' || gram === 'pull' };
}
const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
console.log(`qa_react: ${N} balls per bowler, reaction ${REACT_MS} ms, timing sigma ${SIG_MS} ms${LINE ? ', lines up on the read' : ', no line-up'}${PRESS ? ', forward press held' : ''}; React swing ${C0.react.swingDur} s`);
console.log('bowler    policy        seen(ms) RPB   out%  contact middled | short balls: read short, hook/pull, RPB');
for (const b of BOWLERS) for (const p of POLS) { const P = policy(p), C = cfgFor(P); let runs = 0, outs = 0, con = 0, mid = 0, seen = 0, sh = 0, shRead = 0, shHook = 0, shRuns = 0;
  for (let s = 1; s <= N; s++) { const r = play(b, s, P, C); runs += r.runs; outs += r.out; con += r.contact; mid += r.middled; seen += r.tInfo; if (r.short) { sh++; shRead += r.readShort; shHook += r.hook; shRuns += r.runs; } }
  console.log(`${b.padEnd(9)} ${p.padEnd(12)} ${String(Math.round(seen / N * 1000)).padStart(6)}   ${(runs / N).toFixed(2)}  ${pct(outs, N).padStart(4)}  ${pct(con, N).padStart(5)}  ${pct(mid, N).padStart(5)}  | ${sh ? `${pct(shRead, sh)} of ${sh}, ${pct(shHook, sh)}, ${(shRuns / sh).toFixed(2)}` : '-'}`); }
