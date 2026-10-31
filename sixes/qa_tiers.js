const C=require('./prototype/config.js'),Sm=require('./prototype/sim.js');
// Good-player bot: oracle length, aims at gaps with bat lined up, gaussian timing/line noise.
// Running: auto-judge (careful singles). Matches design tier targets.
const GAPS = {
  front: [[0.55,-0.85],[ -0.5,-0.85],[0.1,-1],[0.8,-0.55],[-0.8,-0.5],[0.4,-0.9],[0.25,-0.95]],
  back:  [[-0.95,-0.25],[0.95,-0.2],[-0.8,-0.45],[0.8,-0.4],[-0.65,-0.55]]
};
// v19 human bot: hash noise (deterministic). H = { sig ms timing σ, misjudge p (wrong foot), impatient p (lofted slog), lineSig m }
const hh = (s, k) => { let x = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const gs = (s, k) => Math.sqrt(-2 * Math.log(Math.max(1e-6, hh(s, k)))) * Math.cos(6.2832 * hh(s, k + 0.5));
// ball count: `node qa_tiers.js --rollup 2000`, `--n=2000` / `--balls=2000`, or N=2000 env (default 400 per bowler)
const NARG = (() => { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { const m = a[i].match(/^--(?:n|balls)=(\d+)$/); if (m) return +m[1]; if (/^--(n|balls)$/.test(a[i]) && /^\d+$/.test(a[i + 1] || '')) return +a[i + 1]; if (/^\d+$/.test(a[i])) return +a[i]; } return +process.env.N || 400; })();
if (process.argv.includes('--rollup')) console.log('qa_tiers rollup: ' + NARG + ' balls per bowler');
const HUMAN = { sig: +(process.env.SIG || 24), misjudge: +(process.env.MJ || 0.04), impatient: +(process.env.IMP || 0.06), lineSig: 0.06, fooledSlower: 0.45, fooledJaffa: 0.75 };
const REAL = { hitNotOut: 0, badText: 0, over: 0, past: 0 };
function ball(b, s, jit, LE, H) {
  const S = Sm.create(C, s * 7919, b);
  let foot = S.d.variation === 'short' ? 'back' : 'front';
  if (H && hh(s, 3) < H.misjudge) foot = foot === 'back' ? 'front' : 'back';
  const slog = H && hh(s, 4) < H.impatient;
  const hx = foot === 'front' ? 0.55 : -0.7; // good player rarely fully past the crease
  const gaps = GAPS[foot], g = gaps[s % gaps.length];
  const sp = foot === 'back' ? 0.9 : 0.88, ax = g[0], ay = g[1];
  const P = Sm.predict(C, S.seed, b, foot, hx, { ax, ay, speed: sp }); // v22: times the shot's own contact plane (pull/hook in front)
  const reach = foot === 'back' ? C.horiz.reach : C.vert.reach;
  // spin read error: good player sometimes plays for stock and misses the wrong-un (arm/googly)
  let crossX = P.cross ? P.cross.x : 0;
  if (S.d.kind === 'spin') {
    const stock = b === 'legspin' ? 'leg' : 'off';
    const misread = S.d.variation !== stock && ((s * 13) % 10) < (S.d.subtle ? 5 : 4);
    if (misread) crossX -= Math.sign(S.d.turn || 1) * Math.min(0.42, Math.abs(S.d.turn) * 0.1);
  }
  const u = ((((s * 53) % 21) / 10 - 1) + (((s * 91) % 21) / 10 - 1) + (((s * 17) % 21) / 10 - 1)) / 3;
  if (H && S.d.jaffa && hh(s, 13) < H.fooledJaffa) crossX -= (S.d.kind === 'pace' ? S.d.seamDev * 0.9 : (S.d.turn || 0) * 0.08); // played the line it pitched on
  // v26: the player picks the footwork that suits the shot (Nelson's table): off side = A (back away, hips open), leg side = D (across,
  // hips closed), straight / back-foot punch = square on; one step (tap). Then takes guard so that stroke's bat line meets the ball.
  const aimD = Math.atan2(ax, -ay) * 180 / Math.PI, fw = C.footwork || {}, st = fw.stepHz ?? 0.4;
  const fwMiss = H && hh(s, 17) < +(process.env.FWMISS ?? 0.4); // a real player often forgets the shuffle and plays square on (legacy line, mismatch face / quality cost)
  const fz = fwMiss ? 0 : foot === 'front' ? (aimD > 15 ? -st : aimD < -8 ? st : 0) : (aimD > 55 ? -st : aimD < -8 ? st : 0);
  const gram = Sm.grammar(C, hx, fz, ax, ay, slog ? 1 : sp, slog ? 0.7 : 0, fz), BP = Sm.batPlane(C, hx, ax, ay, gram);
  const FF = Sm.footFit(C, { shift: fz * C.shiftMax, open: fz }, { ax, ay, open: fz, hz: fz }, gram, { level: 0 }, BP.horiz);
  const guard = (crossX - FF.line) + (H ? gs(s, 5) * H.lineSig : u * LE * 1.6);
  Sm.input(S, { type: 'hips', hx, hz: fz, open: fz });
  Sm.input(S, { type: 'guard', v: guard });
  const e = H ? Math.round(gs(s, 7) * H.sig / 1000 * C.hz) : Math.round((((s * 37) % 41) / 20 - 1) * jit / 1000 * C.hz);
  let eD = 0; if (H && S.d.slower && hh(s, 11) < H.fooledSlower) eD = -Math.round((P.cross ? P.cross.tick / C.hz : 0.6) * C.bowlers[b].paceVar.cut * C.hz * 0.6); // plays for the stock pace: early
  const t = P.cross ? Math.round(P.cross.tick - Sm.swingDur(C, sp) * C.hz) + e + eD : -1;
  while (S.phase !== 'done' && S.tick < 30 * C.hz) {
    if (S.tick === t) Sm.input(S, { type: 'swing', ax, ay, speed: slog ? 1 : sp, loft: slog ? 0.7 : 0 });
    const py = S.ball.y; Sm.step(S);
    // v26.2 realism gate: a ball that reaches the stumps must break the wicket (no 'bails stayed on' let-off)
    if (py < C.stumpsY && S.ball.y >= C.stumpsY && Math.abs(S.ball.x) < C.stumpHalfW + C.ballR && S.ball.z < C.stumpH && !(S.result && S.result.out)) { REAL.hitNotOut++; if (process.env.RDBG) console.log('HNO', b, s, S.phase, !!S.hit, S.debug.dodge, S.debug.contact, S.debug.shot, S.ball.z.toFixed(2), S.ball.x.toFixed(3), S.hit && S.tick - S.hit.tick); }
  }
  if (S.result && /BAILS|LUCKY|ESCAPE/i.test(S.result.how || '')) REAL.badText++;
  if (S.debug && S.debug.dodge) REAL[S.debug.dodge]++;
  return S;
}
if (!process.argv.includes('--rollup')) for (const b of Object.keys(C.bowlers)) for (const [jit, LE] of [[20,0],[20,0.1],[40,0.1]]) {
  const o = {}; let runs = 0, outs = 0, N = 300;
  for (let s = 1; s <= N; s++) {
    const S = ball(b, s, jit, LE);
    const key = /^RUN OUT/.test(S.result.how) ? 'RUN OUT' : /^CAUGHT/.test(S.result.how) ? 'CAUGHT' : /^fielded/.test(S.result.how) ? 'fielded' : (S.result.how || 'none');
    o[key] = (o[key] || 0) + 1; runs += S.result.runs; outs += S.result.out ? 1 : 0;
  }
  console.log(b.padEnd(9), '±' + jit + 'ms line±' + LE, 'RPB', (runs / N).toFixed(2), 'out%', (100 * outs / N).toFixed(1), JSON.stringify(o));
}
// v31/v32 (2026-10-31, DIFFICULTY.md): the rollup plays the shipped model through the difficulty harness's batter (tools/difficulty/sixes.js:
// the v32 batting, and runs only from calls on the partner's read, as there are no auto-runs). Each tier's bowlers at the tier's own help
// (C.assist.tier: Coach for the Beginner bowlers, Hints for the Intermediate, and so on), with a median player of the harness (timing spread 40 ms, calls on green and amber).
// The per-bowler sweep above still plays model 1 inputs (its subject is the old contact plane).
const DX = require('../tools/difficulty/sixes.js'), DL = require('../tools/difficulty/lib.js'), HELPER_OF = { beginner: 'Coach', intermediate: 'Hints', advanced: 'Light', elite: 'Off' };
console.log('\n--- tier rollup (the difficulty harness: a median player, v32 batting, runs only from calls on the read) ---');
const targets = { beginner: [1.5, 1], intermediate: [1.1, 6], advanced: [0.7, 12], elite: [0.3, 20] }; // RPB at least, out% at most: set 2026-10-31 from the measured 1.78/0.3, 1.38/3.8, 0.87/9.0, 0.41/16.0 (DIFFICULTY.md, the tier bot)
for (const tid of Object.keys(C.tiers)) {
  const bowlers = C.tiers[tid].bowlers; let runs = 0, outs = 0, N = 0; const how = {};
  const CT = JSON.parse(JSON.stringify(C)); CT.assistLevel = C.assist.tier[tid]; CT.helperName = HELPER_OF[tid]; // the tier's own helper (its batting band: sim bandOf)
  for (const b of bowlers) for (let s = 1; s <= NARG; s++) {
    const P = DL.player('median', 21000 + (s % 20) * 13); CT.netsPick = null; CT.fieldOver = 1;
    const S = Sm.create(CT, (s + tid.length * 1000) * 7919 >>> 0, b);
    const x = DX.bat(S, P, { onStep: (T, py) => { if (py < C.stumpsY && T.ball.y >= C.stumpsY && Math.abs(T.ball.x) < C.stumpHalfW + C.ballR && T.ball.z < C.stumpH && !(T.result && T.result.out) && !T.hit) REAL.hitNotOut++; } });
    if (S.result && /BAILS|LUCKY|ESCAPE/i.test(S.result.how || '')) REAL.badText++;
    runs += x.runs; outs += x.out ? 1 : 0; N++;
    const k = x.out ? (x.how.split(' ')[0]) : (x.runs >= 4 ? String(x.runs) : x.runs ? '1-3' : 'dot');
    how[k] = (how[k] || 0) + 1; if (process.env.BY) { const kb = b + ':' + k; how[kb] = (how[kb] || 0) + 1; }
  }
  const rpb = runs / N, op = 100 * outs / N, [tr, to] = targets[tid];
  console.log(tid.padEnd(14), 'RPB', rpb.toFixed(2), '(target', tr + ')', 'out%', op.toFixed(1), '(target', to + '%)', JSON.stringify(how));
}
if (process.argv.includes('--rollup')) { console.log(`let-offs (beginner assist): ${REAL.over} nudged just over, ${REAL.past} just past · hit the stumps but not out: ${REAL.hitNotOut} · unrealistic result text: ${REAL.badText}`); if (REAL.hitNotOut || REAL.badText) { console.log('FAIL realism: a ball hit the stumps without a dismissal'); process.exitCode = 1; } }
