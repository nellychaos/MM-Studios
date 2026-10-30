// v18 core test matrix: grammar cells × line × length × timing on the real sim (same custom-delivery method as shotlab.html).
// node qa_core.js [--json]  → prints per-cell table; exit 1 on any failing expectation. Required cells must pass for test.js.
const C0 = require('./config.js'), Sim = require('./sim.js');
const LEN = { yorker: 1.0, full: 3.0, good: 5.5, short: 8.5, bouncer: 11.0 }, LINE = { leg: -0.12, middle: 0.0, off: 0.12, wide: 0.45 }; // bouncer 10.5 -> 11.0 m (2026-10-23): with air drag on the delivery a 135 km/h ball pitched 10.5 m out reaches the batter at chest height
function labCfg(pace, bat) { const C = JSON.parse(JSON.stringify(C0)); if (bat) C.batId = bat; C.bowlers.lab = { name: 'Lab', kind: 'pace', speed: pace / 3.6, releaseZ: 2.15, bounceE: 0.6, bounceFric: 0.07, swingAccel: 0, seamDev: 0, lineSpread: 0, lengths: { good: [5, 5], full: [5, 5], short: [5, 5] }, mix: { straight: 1 }, tellS: 1 }; return C; }
function mkState(C, line, len) { C.bowlers.lab.lengths = { good: [C.stumpsY - len, C.stumpsY - len], full: [C.stumpsY - len, C.stumpsY - len], short: [C.stumpsY - len, C.stumpsY - len] };
  const S = Sim.create(C, 4242, 'lab'), d = S.d, P = C.bowlers.lab, t1 = (d.bounceY - d.y0) / d.vy0, t2 = t1 + (C.stumpsY - d.bounceY) / (d.vy0 * (1 - P.bounceFric)); d.vx0 = (line - d.x0) / t2; d.xT = line; return S; }
function cross(C, line, len, hx) { const S = mkState(C, line, len); S.bat.hx = hx; const planeY = C.stumpsY - Sim.planeDist(C, hx); while (S.tick < 10 * C.hz) { const py = S.ball.y; Sim.step(S); if (py < planeY && S.ball.y >= planeY) return { tick: S.tick, ball: { ...S.ball } }; if (S.phase === 'done') break; } return null; }
function play(shot, line, len, ms, pace = 135, autoLine = true, bat, assist) {
  const C = labCfg(pace, bat); if (assist != null) C.assistLevel = assist; const { hx, open = 0, aim, spd, loft = 0 } = shot, ax = Math.sin(aim * Math.PI / 180), ay = -Math.cos(aim * Math.PI / 180);
  const fz = shot.fz ?? 0, op = shot.fz != null ? fz : open; // v26: fz = the A/D shuffle (hips follow it); legacy open-only shots keep the old late twist
  const ct = cross(C, line, len, hx), gram = Sim.grammar(C, hx, op, ax, ay, spd, loft, fz), BP = Sim.batPlane(C, hx, ax, ay, gram);
  const FF = Sim.footFit(C, { shift: fz * C.shiftMax, open: op }, { ax, ay, open: op, hz: fz }, gram, { level: 0 }, BP.horiz), rel = Math.round(C.runupS * C.hz);
  const guard = autoLine && !shot.noGuard && ct ? ct.ball.x - FF.line : 0; // the ideal batter takes guard so this stroke's bat line meets the ball
  const dur = Sim.swingDur(C, spd, Sim.batKit(C)), evs = [{ tick: 0, type: 'hips', hx, hz: fz, open: shot.fz != null ? op : 0 }, { tick: 0, type: 'guard', v: guard }];
  if (open && shot.fz == null) evs.push({ tick: rel + 1, type: 'hips', hx, hz: fz, open });
  evs.push({ tick: Math.max(rel + 1, Math.round((ct ? ct.tick : rel + 150) - dur * C.hz + ms / 1000 * C.hz)), type: 'swing', ax, ay, speed: spd, loft });
  const S = Sim.create(C, 4242, 'lab'); const M = mkState(C, line, len); S.d = M.d; S.ball = M.ball; let k = 0, maxZ = 0;
  while (S.phase !== 'done' && S.tick < 30 * C.hz) { while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]); Sim.step(S); if (S.hit && !S.field) maxZ = Math.max(maxZ, S.ball.z); } // the hit's own flight: not the throw after the gather (v31 live ball)
  const D = S.debug; return { S, D, R: S.result, hit: !!S.hit, dir: D.exitAngleDeg, launch: D.launchDeg, v: D.exitSpeed, maxZ, contact: D.contact, gram };
}
const SH = {
  fdef: { hx: 1, aim: 170, spd: 0.12 }, bdef: { hx: -1, aim: 0, spd: 0.2 },
  straight: { hx: 1, aim: 3, spd: 0.85 }, cover: { hx: 1, fz: -0.4, aim: 50, spd: 0.85 }, ondrive: { hx: 1, fz: 0.4, aim: -25, spd: 0.8 }, flick: { hx: 0.7, fz: 0.4, aim: -75, spd: 0.7 },
  bpunch: { hx: -0.8, aim: 30, spd: 0.7 }, cut: { hx: -0.7, fz: -0.4, aim: 95, spd: 0.85 }, latecut: { hx: -0.6, fz: -0.4, aim: 128, spd: 0.65 }, fcut: { hx: 0.6, fz: -0.4, aim: 90, spd: 0.8 },
  pull: { hx: -1, fz: 0.4, aim: -100, spd: 0.9 }, hook: { hx: -1, fz: 0.4, aim: -125, spd: 0.9 }, loftdrive: { hx: 1, aim: 5, spd: 1, loft: 1 },
  glance: { hx: 1, fz: 1, aim: -140, spd: 0.6 }, slog: { hx: 0.6, fz: -1, aim: 55, spd: 1, loft: 1 } }; // v26 footwork per Nelson's table (fz: + = D across, - = A away)
const inR = (a, lo, hi) => a != null && a >= lo && a <= hi;
const bad = r => !r.hit || r.R.out || /EDGE/.test(r.contact || '') || (r.v || 0) < 12 || r.launch > 25;
// [name, shot, line, length, ms, expectation fn, plain-words expectation]
const CASES = [
  ['forward block, good, middle', 'fdef', 'middle', 'good', 0, r => r.hit && !r.R.out && r.v < 6 && r.maxZ < 0.6, 'bat on ball, dead (<6 m/s), stays down'],
  ['forward block, full, off, 40ms late', 'fdef', 'off', 'full', 40, r => r.hit && !r.R.out && r.v < 6, 'still blocked (forgiving)'],
  ['back defence, short, middle', 'bdef', 'middle', 'short', 0, r => r.hit && !r.R.out && r.v < 6, 'dead bat'],
  ['forward block vs bouncer', 'fdef', 'middle', 'bouncer', 0, r => !r.hit || r.contact === 'EDGE' || r.R.out, 'front-foot block can\'t cover a bouncer'],
  ['straight drive, full, middle', 'straight', 'middle', 'full', 0, r => r.hit && inR(r.dir, -10, 12) && r.launch <= 8 && r.v > 24, 'past the bowler, along the ground, >24 m/s'],
  ['cover drive, full, off', 'cover', 'off', 'full', 0, r => r.hit && inR(r.dir, 35, 75) && r.launch <= 8 && r.v > 22, 'through cover (35–75°), grounded'],
  ['cover drive, full, outside off', 'cover', 'wide', 'full', 0, r => r.hit && inR(r.dir, 35, 80) && r.launch <= 8, 'through cover'],
  ['cover drive 30ms early', 'cover', 'off', 'full', -30, r => r.hit && r.dir < 50, 'squarer→straighter (face closing): toward mid-off'],
  ['cover drive 30ms late', 'cover', 'off', 'full', 30, r => r.hit && r.dir > 50, 'later→finer: toward point'],
  ['cover drive 70ms late', 'cover', 'off', 'full', 70, r => bad(r), 'badly late: edge / weak / miss'],
  ['on drive, full, middle', 'ondrive', 'middle', 'full', 0, r => r.hit && inR(r.dir, -40, -8) && r.launch <= 8, 'mid-on side, grounded'],
  ['flick, good, leg', 'flick', 'leg', 'good', 0, r => r.hit && inR(r.dir, -100, -45) && r.launch <= 10, 'midwicket/square leg'],
  ['cover drive to leg-stump ball (across line)', 'cover', 'leg', 'full', 0, r => r.S.debug.acrossLine > 0 && (bad(r) || r.dir < 45 || r.v < 26), 'across the line: narrower middle, aim pulled back, less pace'],
  ['back-foot punch, short of good, off', 'bpunch', 'off', 'short', 0, r => r.hit && inR(r.dir, 5, 60) && r.launch <= 10, 'off side in front of square'],
  ['back cut, short, wide', 'cut', 'wide', 'short', 0, r => r.hit && inR(r.dir, 70, 115) && r.launch <= 12 && r.v > 18, 'square of the wicket (point), fierce'],
  ['late cut, short, wide', 'latecut', 'wide', 'short', 0, r => r.hit && inR(r.dir, 105, 160) && r.launch <= 12, 'fine of point (third man region)'],
  ['late cut 30ms late', 'latecut', 'wide', 'short', 30, r => r.hit && r.dir > 120, 'later = finer'],
  ['forward cut, good, wide', 'fcut', 'wide', 'good', 0, r => r.hit && inR(r.dir, 60, 110) && r.launch <= 12, 'square/backward point'],
  ['pull, short, middle', 'pull', 'middle', 'short', 0, r => r.hit && inR(r.dir, -135, -65) && r.v > 20 && !r.R.out, 'square or behind square on the leg side'],
  ['pull 30ms early', 'pull', 'middle', 'short', -30, r => r.hit && r.dir < -100, 'early = bat further round = finer/behind square'],
  ['pull 30ms late', 'pull', 'middle', 'short', 30, r => r.hit && r.dir > -100, 'late = in front of square'],
  ['hook, bouncer, middle', 'hook', 'middle', 'bouncer', 0, r => r.hit && inR(r.dir, -160, -80) && r.launch > 5, 'behind square, in the air'],
  ['lofted drive, full, middle', 'loftdrive', 'middle', 'full', 0, r => r.hit && r.launch >= 20 && r.maxZ > 6, 'up and over'],
  ['leg glance, full, leg (right across)', 'glance', 'leg', 'full', 0, r => r.hit && r.gram === 'glance' && inR(r.dir, -175, -110) && !r.R.out, 'fine leg, off the face'],
  ['off-side slog, full, middle (backed away)', 'slog', 'middle', 'full', 0, r => r.hit && r.gram === 'slog' && inR(r.dir, 15, 100) && r.launch >= 15, 'lofted through the off side'],
  ['✗ shuffle across, miss a straight full ball', { hx: 1, fz: 0.5, aim: -60, spd: 0.8 }, 'middle', 'yorker', 250, r => r.R.out && /LBW|BOWLED/.test(r.R.how), 'pads in line: LBW (or bowled)'],
  ['✗ back away, ball follows you (cramped)', { hx: -0.8, fz: -0.9, aim: 70, spd: 0.85, noGuard: true }, -0.45, 'short', 0, r => !r.hit || /EDGE|CRAMPED/.test(r.contact || '') || r.R.out || r.v < 14, 'cramped: no room, inside edge'],
  // mismatches
  ['✗ front-foot pull, short', { hx: 1, aim: -100, spd: 0.9 }, 'middle', 'short', 0, r => !r.hit || r.contact === 'TOP EDGE' || r.R.out || r.launch >= 30, 'top edge / skied / miss'],
  ['✗ front-foot pull, bouncer', { hx: 1, aim: -100, spd: 0.9 }, 'middle', 'bouncer', 0, r => !r.hit || r.contact === 'TOP EDGE' || r.R.out, 'top edge or beaten'],
  ['✗ back-foot drive, full', { hx: -1, aim: 5, spd: 0.85 }, 'middle', 'full', 0, r => !r.hit || r.R.out || /EDGE/.test(r.contact) || r.v < 10, 'squeezed: bottom edge / played on / bowled'],
  ['✗ back-foot drive, yorker', { hx: -1, aim: 5, spd: 0.85 }, 'middle', 'yorker', 0, r => !r.hit || r.R.out || /EDGE/.test(r.contact) || r.v < 10, 'yorked'],
  ['✗ drive a bouncer', 'straight', 'middle', 'bouncer', 0, r => !r.hit || r.launch > 20 || r.R.out, 'beaten over the bat / pops up'],
  ['✗ cut a full straight ball', 'cut', 'middle', 'full', 0, r => !r.hit || r.R.out || bad(r), 'cramped / under the bat'],
  ['✗ pull a full ball', 'pull', 'middle', 'full', 0, r => !r.hit || r.R.out || bad(r), 'under the bat: bowled / LBW / mishit'],
  ['✗ late cut without the hip (A)', { hx: -0.6, aim: 128, spd: 0.65 }, 'wide', 'short', 0, r => r.gram == null, 'not labelled late cut (legacy square cut / edge)'],
];
function runMatrix(quiet, assist) { const rows = []; let fail = 0;
  for (const [name, sh, line, len, ms, exp, words] of CASES) { const shot = typeof sh === 'string' ? SH[sh] : sh, r = play(shot, (LINE[line] ?? line), LEN[len], ms, 135, true, undefined, assist);
    const pass = !!exp(r); if (!pass) fail++;
    rows.push({ pass, name, words, gram: r.gram || '-', contact: r.contact || (r.R.how), dir: r.dir, launch: r.launch, v: r.v, maxZ: +r.maxZ.toFixed(1), how: r.R.how }); }
  if (!quiet) for (const x of rows) console.log(`${x.pass ? 'PASS' : 'FAIL'} ${x.name.padEnd(42)} ${String(x.contact).padEnd(16)} dir ${String(x.dir ?? '-').padStart(5)}° launch ${String(x.launch ?? '-').padStart(4)}° v ${String(x.v ?? '-').padStart(5)} top ${String(x.maxZ).padStart(4)}m  ${x.how}  — expect: ${x.words}`);
  return { rows, fail }; }
// broad sweep: every attacking cell vs every line/length/timing — physical sanity (no NaN, exit ≤ 45 m/s, direction ∈ ±180)
function sweep() { let n = 0, insane = 0; const tally = {};
  for (const k in SH) for (const line in LINE) for (const len in LEN) for (const ms of [-60, -30, 0, 30, 60]) { const r = play(SH[k], LINE[line], LEN[len], ms); n++;
    if (r.hit && !r.R.playedOn && (!(r.v >= 0 && r.v <= 45) || Number.isNaN(r.dir))) insane++; const key = k + ':' + (r.R.out ? 'out' : !r.hit ? 'miss' : /EDGE/.test(r.contact) ? 'edge' : 'hit'); tally[key] = (tally[key] || 0) + 1; }
  return { n, insane, tally }; }
if (require.main === module) { const m = runMatrix(false), s = sweep(); console.log(`\nmatrix: ${m.rows.length - m.fail}/${m.rows.length} pass · sweep ${s.n} plays, ${s.insane} physically invalid`);
  if (process.argv.includes('--json')) require('fs').writeFileSync('QA_CORE.json', JSON.stringify({ matrix: m.rows, sweep: s }, null, 1)); process.exit(m.fail ? 1 : 0); }
module.exports = { play, runMatrix, sweep, SH, LINE, LEN };
