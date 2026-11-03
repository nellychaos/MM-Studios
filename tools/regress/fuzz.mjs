#!/usr/bin/env node
// Physics fuzz for Scout Smash, Scout Sixes and Scout Swing (REGRESSION.md; the Swing lesson: 3,152 random shots found 16 bad ends). Seeded
// random points, balls and holes through the real sims (smash/sim.js, sixes/prototype/sim.js, golf-v3/rules.js), in Node, no browser. Every tick and every end state is
// checked:
//   Smash, each point against each opponent on each court: every number finite; the ball never below the court, never held in the net,
//     never frozen in the air; the players inside the venue; the point moves on (a shot or a change of phase at least every 20 s) and
//     ends (phase 'over') with one result, won by H or O. A rally over 120 s is counted, not failed
//   Sixes, each ball from each kind of bowler on each ground: every number finite; the ball never below the ground; the fielders inside
//     the rope (4 m of slack); the ball dead (phase 'done') within 60 s; the result set once, with whole runs that fit the result (FOUR 4, SIX 6, an out
//     is a dismissal); the ball inside the ground at the end unless the result is a boundary
//   Sixes power cases, a straight full-power lofted drive on each ground with a rope: the tool sees whether the ball touched the ground
//     before it crossed the rope; on the full it must be SIX for 6, after a bounce FOUR for 4, and each ground must give a six
//   Swing, each hole layout (27 holes, at their own pin and at the 4 named daily pins) played to the end: every number finite; the ball
//     never below the surface (one trace point on a landing excepted, and the cup); the flight and the roll never at their time caps; no
//     jitter; water and out of bounds take the rule and the ball never rests in either; the safety net never fires; no rest on a slope
//     its friction cannot hold; every hole ends
// The batting and the play are random: random serves (kind, power, aim, timing), random shots (kind, power, spin, aim, timing, wild swings,
// dives, random footwork), random deliveries (the seed) with random footwork, aim, speed, loft, timing, leaves and running calls.
//   node tools/regress/fuzz.mjs                 quick: 315 points, 558 balls (180 power cases) and 405 Swing holes (the gate)
//   node tools/regress/fuzz.mjs --full          5,400 points, 8,280 balls (1,800 power cases) and 4,050 Swing holes (nightly)
//   --seed <n>   the master seed (default 1)   --game smash|sixes|swing   --replay <case id from a failure line>
//   --fault nan|below|twice   break every 10th case on purpose (a NaN ball, a ball under the ground, the result set twice): the proof
//   --fault six-as-four|four-as-six   score every six as 4, or every four as a SIX: the proof of the rope check
// A failure prints its case id; --replay <id> runs that one case again and prints its trace. The sims are not changed here.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), ROOT = process.env.MMS_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const FULL = argv.includes('--full'), SEED = +(opt('seed') || 1) >>> 0, GAME = opt('game'), REPLAY = opt('replay'), FAULT = opt('fault');
const PER = FULL ? 120 : 7, PER_POWER = FULL ? 40 : 4; // cases for each opponent and court (Smash 9 x 5) or each bowler and ground (Sixes 9 x 6)

const rng = s => { s >>>= 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = (...a) => { let h = 2166136261 ^ SEED; for (const c of a.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length], uni = (r, a, b) => a + (b - a) * r(), gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const fin = (...v) => v.every(x => typeof x === 'number' && Number.isFinite(x));
// --fault: the known kinds of bad end, put into every 10th case one second into it
const fault = (S, B, t, hz, caseSeed) => { if (!FAULT || caseSeed % 10 || t !== hz) return; if (FAULT === 'nan') B.vx = NaN; else if (FAULT === 'below') B.z = -1; };
const faultEnd = (S, caseSeed) => { const R = S.result; if (FAULT === 'twice' && !(caseSeed % 10) && R) S.result = { ...R };
  if (FAULT === 'six-as-four' && R && R.how === 'SIX') R.runs = 4; if (FAULT === 'four-as-six' && R && R.how === 'FOUR') { R.how = 'SIX'; R.runs = 6; } }; // every boundary, changed in place
// count every write of a field (S.result: set once)
const countWrites = (S, key) => { let v = S[key], n = 0; Object.defineProperty(S, key, { get: () => v, set: x => { v = x; if (x != null) n++; }, configurable: true }); return () => n; };

// ---------- Scout Smash ----------
function smashCase(Sim, C, opp, surface, caseSeed, trace) {
  const r = rng(caseSeed), bad = [], say = m => { if (!bad.includes(m)) bad.push(m); };
  const setup = { seed: caseSeed, opp, surface, server: r() < 0.5 ? 'H' : 'O', side: r() < 0.5 ? 'deuce' : 'ad', serveNo: r() < 0.3 ? 2 : 1 };
  if (opp === 'machine' && r() < 0.6) setup.drill = pick(r, Object.keys(C.drills));
  const S = Sim.create(C, setup), results = countWrites(S, 'result'), hz = C.hz, K = C.court;
  // half the points: a skilled Scout (the bot's own read, small errors), so long rallies happen; the other half: random shots and serves
  const skilled = r() < 0.5, bo = skilled ? { rand: rng(caseSeed ^ 0x9e3779b9), noiseMs: uni(r, 0, 25), read: true }
    : { rand: rng(caseSeed ^ 0x9e3779b9), noiseMs: uni(r, 0, 140), errMs: gauss(r) * 60, read: r() < 0.5, servePower: uni(r, 0, 1), serveFoot: pick(r, [null, 'flat', 'kick', 'slice']) };
  const kinds = ['drive', 'slice', 'lob', 'drop', 'block', 'volley', 'smash'];
  // a skilled Scout can rally for minutes against the best opponents: that is play, not a fault. The point fails when nothing happens
  // for 20 s (no shot, no change of phase), or at the 10-minute cap
  let still = 0, inNet = 0, netAt = null, last = null, lastEvent = 0, netLong = [], lastPhase = S.phase, lastShot = -1;
  for (let t = 0; S.phase !== 'over' && t < 600 * hz; t++) {
    if (S.phase !== lastPhase || S.lastHitTick !== lastShot) { lastPhase = S.phase; lastShot = S.lastHitTick; lastEvent = t; } else if (t - lastEvent > 20 * hz) { say(`nothing happened for 20 s (phase ${S.phase}, tick ${S.tick})`); break; }
    if (!skilled && S.lastHitTick !== last) { last = S.lastHitTick; Object.assign(bo, { power: uni(r, 0, 1), kind: pick(r, kinds), spin: uni(r, 0, 1) }); } // a new shot plan for each ball
    for (const e of Sim.bot(S, bo)) Sim.input(S, e);
    const u = skilled ? 1 : r();
    if (u < 0.004) Sim.input(S, { type: 'keys', w: r() < 0.3, a: r() < 0.3, s: r() < 0.3, d: r() < 0.3 }); // random footwork
    else if (u < 0.005) Sim.input(S, { type: 'dive', dir: pick(r, ['a', 'd', 'w', 's']) });
    else if (u < 0.006) Sim.input(S, { type: 'swing', ax: uni(r, -1, 1), power: uni(r, 0, 1), spin: uni(r, 0, 1), kind: pick(r, kinds) }); // a wild swing
    else if (u < 0.007) Sim.input(S, { type: 'toss' });
    Sim.step(S);
    const B = S.ball; if (B) fault(S, B, t, hz, caseSeed);
    for (const P of Object.values(S.pl)) { if (!fin(P.x, P.y)) say(`${P.who} position not finite`); else if (Math.abs(P.x) > 25 || Math.abs(P.y) > 40) say(`${P.who} outside the venue at ${P.x.toFixed(1)}, ${P.y.toFixed(1)}`); }
    if (B) {
      if (!fin(B.x, B.y, B.z, B.vx, B.vy, B.vz)) { say(`ball not finite in ${S.phase} at tick ${S.tick}`); break; }
      if (B.z < -0.05) say(`ball ${(-B.z).toFixed(2)} m below the court in ${S.phase} at tick ${S.tick}`);
      const live = S.phase === 'play' || S.phase === 'dead' || S.phase === 'between';
      // held in the net: the centre closer to the net plane than the ball's radius (inside the mesh), below the tape, inside the posts, for more than 1 s
      const nIn = live && Math.abs(B.y) < (C.ball.r || 0.033) * 0.8 && B.z < 1.07 && Math.abs(B.x) < (K.WD || 5.5) + 0.9;
      if (nIn) { if (!inNet++) netAt = { tick: S.tick, phase: S.phase, x: B.x, z: B.z }; if (inNet === hz + 1) netLong.push(netAt); netAt.n = inNet; } else inNet = 0;
      // frozen in the air: no movement for 1 s while above the court
      still = live && B.z > (C.ball.r || 0.033) + 0.02 && Math.hypot(B.vx, B.vy, B.vz) < 1e-6 ? still + 1 : 0; if (still === hz + 1) say(`ball frozen ${B.z.toFixed(2)} m above the court in ${S.phase} from tick ${S.tick - hz}`);
    }
    if (trace && t % 24 === 0) console.log(`  t ${(t / hz).toFixed(2)} ${S.phase} ball ${B ? [B.x, B.y, B.z].map(v => v.toFixed(2)).join(',') : '-'} H ${S.pl.H.x.toFixed(1)},${S.pl.H.y.toFixed(1)} O ${S.pl.O.x.toFixed(1)},${S.pl.O.y.toFixed(1)}`);
  }
  for (const a of netLong) say(`ball held in the net for ${(a.n / hz).toFixed(1)} s from tick ${a.tick} (${a.phase}) at x ${a.x.toFixed(2)}, ${a.z.toFixed(2)} m up`);
  faultEnd(S, caseSeed);
  if (S.phase !== 'over' && !bad.length) say(`the point never ended: ${S.shots || 0} shots, still in ${S.phase} after 10 minutes`);
  else if (results() !== 1) say(`the result was set ${results()} times`);
  else if (!S.result || !/^[HO]$/.test(S.result.winner)) say(`no winner (${JSON.stringify(S.result)})`);
  return { bad, how: S.result ? `${S.result.winner} ${S.result.how}` : S.phase, secs: S.tick / hz, shots: S.shots || 0 };
}

// ---------- Scout Sixes ----------
// power: a straight, full-power lofted drive timed on the ball (test.js makes its sixes this way), so balls clear the rope on the full
function sixesCase(Sim, C0, venue, bowler, caseSeed, trace, power) {
  const r = rng(caseSeed), bad = [], say = m => { if (!bad.includes(m)) bad.push(m); }, C = Sim.applyVenue(C0, venue), hz = C.hz;
  const evs = [], foot = power ? (r() < 0.75 ? 'front' : 'back') : r() < 0.5 ? 'front' : 'back', style = r(), err = r() < 0.5 ? 0.02 : 0.08; // half the balls: a well-timed stroke, so fours and sixes happen
  if (power) { const ax = uni(r, -0.25, 0.25), ct = Sim.crossTick(C, caseSeed, bowler, foot);
    if (ct) evs.push({ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX - ax * C.vert.reach + gauss(r) * 0.01 },
      { tick: Math.max(1, Math.round(ct.tick - Sim.swingDur(C, 1) * hz + gauss(r) * 0.006 * hz)), type: 'swing', ax, ay: -1, speed: 1, loft: 1 }); }
  else if (style < 0.15) evs.push({ tick: Math.round(uni(r, 0, C.runupS + 0.4) * hz), type: 'leave' });
  else if (style < 0.9) { // a swing timed on the ball, with random aim, speed, loft and error
    const ax = uni(r, -1, 1), ay = uni(r, -1, 0.3), speed = uni(r, 0.2, 1), loft = r() < 0.3 ? 1 : 0, ct = Sim.crossTick(C, caseSeed, bowler, foot);
    const rel = ct ? Math.round(ct.tick - Sim.swingDur(C, speed) * hz + gauss(r) * err * hz) : Math.round(uni(r, C.runupS, C.runupS + 1) * hz);
    evs.push({ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct ? ct.ball.x - C.batX - ax * C.vert.reach + gauss(r) * err * 2 : uni(r, -0.5, 0.5) });
    if (r() < 0.4) evs.push({ tick: 0, type: 'hips', hx: uni(r, -1, 1), hz: uni(r, -1, 1), open: uni(r, -1, 1) });
    evs.push({ tick: Math.max(1, rel), type: 'swing', ax, ay, speed, loft });
  } // else: no stroke at all
  const S = Sim.create(C, caseSeed, bowler), results = countWrites(S, 'result');
  evs.sort((a, b) => a.tick - b.tick); let k = 0, hitAt = null, touched = false, rope = null; const outside = new Map();
  // v32 batting (BATTING.md 3b): the planned stroke is played as a player plays it there: the plan (intent) once the batter has read
  // the ball, and the swing at the sim's ideal tick plus the case's timing error (the model 1 crossTick timing is not v32's)
  const sw2 = S.b2 ? evs.find(e => e.type === 'swing') : null; let ideal2 = null, sent2 = false; if (sw2) { sw2.tick = Infinity; evs.sort((a, b) => a.tick - b.tick); }
  for (let t = 0; S.phase !== 'done' && t < 60 * hz; t++) {
    if (sw2 && !sent2 && S.b2.read) { sent2 = true; Sim.input(S, { type: 'intent', dir: Math.atan2(sw2.ax, -sw2.ay) * 180 / Math.PI, mode: sw2.loft ? 'loft' : sw2.speed < 0.3 ? 'block' : 'attack', loft: sw2.loft ? 1 : 0 }); }
    if (sw2 && sent2 && ideal2 == null) { const ic = Sim.idealCommit(S); if (ic != null) ideal2 = Math.max(S.tick, ic + Math.round(gauss(r) * (power ? 0.006 : err) * hz)); }
    if (sw2 && ideal2 != null && S.tick >= ideal2 && !S.b2.sw && !S.bat.leave && !S.hit) Sim.input(S, { ...sw2, keep: true });
    while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]);
    if (S.hit && hitAt == null) hitAt = S.tick;
    if (hitAt != null && !power && r() < 0.01) Sim.input(S, { type: 'run', call: pick(r, ['go', 'go', 'no', 'wait']) }); // random calls while the ball is live
    Sim.step(S);
    const B = S.ball; fault(S, B, t, hz, caseSeed);
    if (!fin(B.x, B.y, B.z, B.vx, B.vy, B.vz)) { say(`ball not finite in ${S.phase} at tick ${S.tick}`); break; }
    if (B.z < -0.05) say(`ball ${(-B.z).toFixed(2)} m below the ground in ${S.phase} at tick ${S.tick}`);
    for (const F of S.fielders || []) { if (!fin(F.x, F.y)) { say(`fielder ${F.n} position not finite`); continue; } const d = Math.hypot(F.x, F.y); // more than 4 m past the rope
      if (d > C.boundaryR + 4) { const o = outside.get(F.n) || { tick: S.tick, ballIn: Math.hypot(B.x, B.y) <= C.boundaryR, phase: S.phase, max: 0 }; o.max = Math.max(o.max, d); outside.set(F.n, o); } }
    if (S.run && !fin(S.run.s.p, S.run.n.p)) say('runner position not finite');
    // the rope, seen by the tool itself: did the hit ball touch the ground before it first crossed the rope?
    if (hitAt != null && S.tick > hitAt + 2 && !C.nets) { if (B.z <= (C.ballR || 0.036) + 0.03) touched = true; if (!rope && Math.hypot(B.x, B.y) > C.boundaryR) rope = { full: !touched, tick: S.tick, z: B.z }; }
    if (trace && t % 24 === 0) console.log(`  t ${(t / hz).toFixed(2)} ${S.phase} ball ${[B.x, B.y, B.z].map(v => v.toFixed(2)).join(',')}`);
  }
  for (const [n, o] of outside) say(`fielder ${n} ${(o.max - C.boundaryR).toFixed(1)} m past the rope (${C.boundaryR} m) from tick ${o.tick}, in ${o.phase}, with the ball ${o.ballIn ? 'still inside the rope' : 'over it'}`);
  faultEnd(S, caseSeed); const R = S.result, B = S.ball;
  if (S.phase !== 'done') say(`the ball never became dead (phase ${S.phase} after 60 s)`);
  else if (results() !== 1) say(`the result was set ${results()} times`);
  else if (!R) say('done with no result');
  else {
    const how = String(R.how || '');
    if (!Number.isInteger(R.runs) || R.runs < 0 || R.runs > 10) say(`runs ${R.runs} (${how})`);
    if (how === 'FOUR' && R.runs !== 4) say(`FOUR scored ${R.runs}`); if (how === 'SIX' && R.runs !== 6) say(`SIX scored ${R.runs}`);
    if (R.out && !/BOWLED|CAUGHT|LBW|RUN OUT|STUMPED/.test(how)) say(`out with no dismissal (${how})`);
    if (!R.out && /^(BOWLED|CAUGHT|LBW|RUN OUT|STUMPED)/.test(how)) say(`not out, but ${how}`);
    if (!/FOUR|SIX|OVERTHROW|NETS/.test(how) && Math.hypot(B.x, B.y) > C.boundaryR + 1) say(`ball over the rope (${Math.hypot(B.x, B.y).toFixed(1)} m) with ${how}`);
    if (rope && rope.full && !(how === 'SIX' && R.runs === 6)) say(`the ball cleared the rope on the full (${rope.z.toFixed(1)} m up) but scored ${R.runs} (${how})`);
    if (rope && !rope.full && how === 'SIX') say(`the ball bounced before the rope but scored a SIX`);
    if (rope && !rope.full && how === 'FOUR' && R.runs !== 4) say(`the ball bounced before the rope and scored ${R.runs}`);
    if (!rope && /^(FOUR|SIX)$/.test(how)) say(`${how} but the ball never crossed the rope`);
  }
  return { bad, how: R ? `${R.runs}${R.out ? 'W' : ''} ${R.how}` : S.phase, secs: S.tick / hz, shots: S.hit ? 1 : 0, rope: rope ? (rope.full ? 'full' : 'bounced') : null, venue };
}

// ---------- Scout Swing ----------
// One case plays one hole layout to the end through rules.stroke (the real sim and the game's rules: water drops, out of bounds, the
// pick-up at par + 4, the safety net). Half the cases aim at the pin with the suggested club and small errors; the other half play any
// club at any power, strike and pace, with the new swing controls on some strokes
const SWING_PER = FULL ? 30 : 3; // cases for each hole layout (27 holes, each at its own pin and at the 4 named daily pins)
function swingCase(G, layout, caseSeed, trace) {
  const { RU, HO, SIM, SW } = G, r = rng(caseSeed), bad = [], say = m => { if (!bad.includes(m)) bad.push(m); };
  const key = 'fuzz:' + caseSeed, R = { key, mode: 'daily', sky: RU.skyFor(key), holes: [layout] }, H = HO.hole(layout), DT = 1 / 120, RC = .054;
  const skilled = r() < .5, ids = SIM.CLUBS.map(c => c.id); let st = RU.start(layout), k = 0, holed = false;
  for (; !st.done && k < 30; k++) {
    const b = st.ball, d = Math.hypot(H.cup[0] - b[0], H.cup[1] - b[1]), lie = H.surf(b[0], b[1]), toPin = Math.atan2(H.cup[0] - b[0], H.cup[1] - b[1]) * 180 / Math.PI;
    const club = skilled || r() < .5 ? SIM.suggest(d, lie) : pick(r, ids), putt = club === 'P';
    const p = putt ? Math.min(1, Math.sqrt(d / RU.puttMax(d)) * (1 + gauss(r) * (skilled ? .08 : .3))) : skilled ? uni(r, .7, 1) : uni(r, .05, 1);
    const e = { hole: 1, a: Math.round((toPin + gauss(r) * (skilled ? 2 : 15)) * 100), p: Math.max(0, Math.round(p * 1000)), sx: Math.round(uni(r, -10, 10) * (skilled ? .2 : 1)),
      sy: Math.round(uni(r, -10, 10) * (skilled ? .2 : 1)), club, ms: Math.round(uni(r, 60, 700)) };
    if (r() < .3) Object.assign(e, { c: SW.kindFor(club), path: Math.round(gauss(r) * (skilled ? 3 : 12)), wob: Math.round(uni(r, 0, skilled ? 15 : 80)) });
    const n = RU.stroke(R, layout, st, e), res = n.last || {}, T = res.trace || [], at = `stroke ${k + 1} (${res.club || club} from ${lie})`;
    if (!T.every(q => fin(q[0], q[1], q[2], q[3]))) say(`${at}: a trace point is not finite`);
    if (!fin(n.ball[0], n.ball[1])) say(`${at}: the ball is not finite`);
    // never below the drawn surface. A landing may show one trace point below, by the ball's fall and the ground's rise since the last
    // point (the bounce is found on the step after), so that much is allowed; a rising ball inside the ground is always a fault (before v5e
    // the sim looked for the ground only while the ball fell, so a ball climbing into a steeper face went through it). Not inside the cup
    for (let i = 1; i < T.length; i++) { const [x, y, z] = T[i]; if (Math.hypot(x - H.cup[0], y - H.cup[1]) < RC + .05) continue;
      const g = H.h(x, y), g0 = H.h(T[i - 1][0], T[i - 1][1]), up = z > T[i - 1][2], slack = .03 + Math.abs(z - T[i - 1][2]) + Math.abs(g - g0);
      if (z < g - (up ? .03 : slack)) { say(`${at}: ${(g - z).toFixed(2)} m below the surface${up ? ' while rising (through a face)' : ''} at ${x.toFixed(1)}, ${y.toFixed(1)}`); break; } }
    // stuck or jittering: the flight loop stops at 20 s and the roll at 40 s; a stroke that reaches a cap never came to rest on its own
    const last = T.length ? T[T.length - 1][3] : 0, flightEnd = res.flightT || 0;
    if (!res.landings || (!res.landings.length && !res.ob && !res.water && res.club !== 'P' && last >= 19.9)) say(`${at}: the flight ran to its 20 s cap`);
    else if (last - flightEnd >= 39.9) say(`${at}: the roll ran to its 40 s cap (a stuck or jittering ball) at ${n.ball.map(v => v.toFixed(1)).join(', ')}`);
    let flips = 0; for (let i = Math.max(2, T.length - 120); i < T.length; i++) { const ax = T[i][0] - T[i - 1][0], ay = T[i][1] - T[i - 1][1], bx = T[i - 1][0] - T[i - 2][0], by = T[i - 1][1] - T[i - 2][1];
      if (ax * bx + ay * by < 0 && Math.hypot(ax, ay) < .01) flips++; } if (flips > 10) say(`${at}: the ball jitters (${flips} reversals at the end of the roll)`);
    // water and out of bounds take the rule; the ball never rests in either; the safety net (pen 'reset') never fires
    if (n.pen === 'reset') say(`${at}: the safety net reset the ball (the sim ended it ${res.water ? 'in water' : res.ob ? 'out of bounds' : 'off the hole or not finite'})`);
    if (res.water && n.pen !== 'water') say(`${at}: in the water with no penalty (${n.pen || 'none'})`);
    if (res.ob && n.pen !== 'ob' && n.pen !== 'reset') say(`${at}: out of bounds with no penalty`);
    const s = H.surf(n.ball[0], n.ball[1]); if (s === 'water' || s === 'ob' || !H.inBounds(n.ball[0], n.ball[1])) say(`${at}: the ball rests ${s === 'water' ? 'in the water' : 'out of bounds'} at ${n.ball.map(v => v.toFixed(1)).join(', ')}`);
    // no rest on a slope steeper than its friction holds (the roll's own stop rule: 0.9 g slope against 1.2 mu g)
    if (!res.holed && !res.water && !res.ob && res.end) { const se = H.surf(res.end[0], res.end[1]), mu = se === 'green' ? SIM.greenMu(H) : (SIM.SURF[se] || {}).mu, gr = H.grad(res.end[0], res.end[1]), sl = Math.hypot(gr[0], gr[1]);
      if (mu != null && sl * .9 > mu * 1.2 + .02 && Math.hypot(res.end[0] - H.cup[0], res.end[1] - H.cup[1]) > RC) say(`${at}: rests on ${se} with a slope of ${(sl * 100).toFixed(0)}% that its friction cannot hold`); }
    if (trace) console.log(`  ${at}: ${res.holed ? 'holed' : res.water ? 'water' : res.ob ? 'out of bounds' : 'to ' + n.ball.map(v => v.toFixed(1)).join(', ') + ' (' + s + ')'}${n.pen ? ', pen ' + n.pen : ''}`);
    if (trace && +process.env.FUZZ_DUMP === k + 1) for (let i = 0; i < T.length; i += Math.max(1, Math.round(T.length / 40))) { const q = T[i]; console.log(`      t ${q[3].toFixed(2)} at ${q[0].toFixed(1)}, ${q[1].toFixed(1)} height ${(q[2] - H.h(q[0], q[1])).toFixed(2)} m (${H.surf(q[0], q[1])})`); } // a replay: FUZZ_DUMP=<stroke> prints its trace
    if (res.holed) holed = true; st = n; }
  if (!st.done) say(`the hole never ended (${k} strokes)`);
  return { bad, how: st.done ? (holed ? `holed in ${st.strokes}` : st.picked ? 'picked up' : 'done') : 'not done', secs: k, shots: k };
}

// ---------- run ----------
const smash = () => { const Sim = require(path.join(ROOT, 'smash/sim.js')), C = require(path.join(ROOT, 'smash/config.js'));
  const cases = []; for (const opp of Object.keys(C.opponents)) for (const sf of Object.keys(C.surfaces)) for (let i = 0; i < PER; i++) cases.push({ id: `smash:${opp}:${sf}:${hash('smash', opp, sf, i)}`, run: tr => smashCase(Sim, C, opp, sf, hash('smash', opp, sf, i), tr) });
  return cases; };
const sixes = () => { const Sim = require(path.join(ROOT, 'sixes/prototype/sim.js')), C = require(path.join(ROOT, 'sixes/prototype/config.js'));
  const cases = []; for (const v of Object.keys(C.venues)) for (const bw of Object.keys(C.bowlers)) for (let i = 0; i < PER; i++) cases.push({ id: `sixes:${v}:${bw}:${hash('sixes', v, bw, i)}`, run: tr => sixesCase(Sim, C, v, bw, hash('sixes', v, bw, i), tr) });
  // the power cases: lofted full-power drives on every ground with a rope, so the SIX rule is played (the random batting almost never clears it)
  for (const v of Object.keys(C.venues).filter(v => !C.venues[v].nets)) for (const bw of Object.keys(C.bowlers)) for (let i = 0; i < PER_POWER; i++) cases.push({ id: `sixes-power:${v}:${bw}:${hash('power', v, bw, i)}`, power: v, run: tr => sixesCase(Sim, C, v, bw, hash('power', v, bw, i), tr, true) });
  return cases; };

const swingG = () => ({ RU: require(path.join(ROOT, 'golf-v3/rules.js')), HO: require(path.join(ROOT, 'golf-v3/holes.js')), SIM: require(path.join(ROOT, 'golf-v3/sim.js')), SW: require(path.join(ROOT, 'golf-v3/swing.js')) });
const swing = () => { const G = swingG(), cases = [];
  for (const sp of G.HO.SPECS) for (const pin of ['', ...(G.HO.PIN_KEYS || [])]) { const layout = sp.id + (pin ? '@' + pin : ''); for (let i = 0; i < SWING_PER; i++) { const seed = hash('swing', layout, i); cases.push({ id: `swing:${layout}:${seed}`, run: tr => swingCase(G, layout, seed, tr) }); } }
  return cases; };
if (REPLAY) { // one case again, with its trace: smash:<opp>:<court>:<seed> or sixes:<ground>:<bowler>:<seed> or swing:<hole@pin>:<seed>
  const [g, a, b, s] = REPLAY.split(':'), seed = +s >>> 0, power = g === 'sixes-power';
  if (g === 'swing') { const out = swingCase(swingG(), a, +b >>> 0, true); console.log(`${out.bad.length ? 'FAIL' : 'ok  '}  ${REPLAY}: ${out.how}${out.bad.length ? ': ' + out.bad.join('; ') : ''}`); process.exit(out.bad.length ? 1 : 0); }
  const out = g === 'smash' ? smashCase(require(path.join(ROOT, 'smash/sim.js')), require(path.join(ROOT, 'smash/config.js')), a, b, seed, true)
    : sixesCase(require(path.join(ROOT, 'sixes/prototype/sim.js')), require(path.join(ROOT, 'sixes/prototype/config.js')), a, b, seed, true, power);
  console.log(`${out.bad.length ? 'FAIL' : 'ok  '}  ${REPLAY}: ${out.how}, ${out.secs.toFixed(1)} s${out.bad.length ? ': ' + out.bad.join('; ') : ''}`); process.exit(out.bad.length ? 1 : 0);
}
let fails = 0;
for (const [game, make] of [['smash', smash], ['sixes', sixes], ['swing', swing]]) {
  if (GAME && GAME !== game) continue;
  const cases = make(), t0 = Date.now(), ends = new Map(), grounds = new Map(); let bad = 0, shots = 0, longest = 0, long = 0;
  for (const c of cases) { let out; try { out = c.run(false); } catch (e) { out = { bad: ['the sim threw: ' + String(e && e.message || e).split('\n')[0]], how: 'threw', secs: 0 }; }
    const key = out.how.replace(/\(.*\)/, '').trim(); ends.set(key, (ends.get(key) || 0) + 1); shots += out.shots || 0; longest = Math.max(longest, out.shots || 0); if (out.secs > 120) long++;
    if (c.power) { const g = grounds.get(c.power) || { n: 0, six: 0, four: 0 }; g.n++; if (out.rope === 'full' && /^6 SIX/.test(out.how)) g.six++; if (out.rope === 'bounced' && /^4 FOUR/.test(out.how)) g.four++; grounds.set(c.power, g); }
    if (out.bad.length) { bad++; console.log(`FAIL  ${c.id}: ${out.bad.slice(0, 3).join('; ')} (end: ${out.how})`); } }
  // the SIX rule must be played: every ground with a rope gets at least one six on the full from its power cases
  for (const [g, v] of grounds) { if (!v.six) { bad++; console.log(`FAIL  sixes-power ${g}: no ball cleared the rope on the full in ${v.n} lofted full-power drives`); } }
  if (grounds.size) console.log(`      power cases: ${[...grounds].map(([g, v]) => `${g} ${v.six} sixes, ${v.four} fours of ${v.n}`).join('; ')}`);
  fails += bad;
  console.log(`${bad ? 'FAIL' : 'ok  '}  ${game}: ${cases.length - bad} of ${cases.length} ${game === 'smash' ? 'points' : game === 'swing' ? 'holes' : 'balls'} end in a valid state (master seed ${SEED}, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  console.log(`      ${game === 'smash' ? `${shots} shots, the longest rally ${longest} shots, ${long} points over 120 s` : game === 'swing' ? `${shots} strokes, the longest hole ${longest} strokes` : `${shots} balls hit`}; ends: ${[...ends].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
console.log(fails ? `${fails} failed (replay one: node tools/regress/fuzz.mjs --replay <id>)` : 'all passed'); process.exit(fails ? 1 : 0);
