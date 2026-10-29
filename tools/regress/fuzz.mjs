#!/usr/bin/env node
// Physics fuzz for Scout Smash and Scout Sixes (REGRESSION.md; the Scout Swing lesson: 3,152 random shots found 16 bad ends). Seeded random
// points and balls through the real sims (smash/sim.js, sixes/prototype/sim.js), in Node, no browser. Every tick and every end state is
// checked:
//   Smash, each point against each opponent on each court: every number finite; the ball never below the court, never held in the net,
//     never frozen in the air; the players inside the venue; the point moves on (a shot or a change of phase at least every 20 s) and
//     ends (phase 'over') with one result, won by H or O. A rally over 120 s is counted, not failed
//   Sixes, each ball from each kind of bowler on each ground: every number finite; the ball never below the ground; the fielders inside
//     the rope; the ball dead (phase 'done') within 60 s; the result set once, with whole runs that fit the result (FOUR 4, SIX 6, an out
//     is a dismissal); the ball inside the ground at the end unless the result is a boundary
// The batting and the play are random: random serves (kind, power, aim, timing), random shots (kind, power, spin, aim, timing, wild swings,
// dives, random footwork), random deliveries (the seed) with random footwork, aim, speed, loft, timing, leaves and running calls.
//   node tools/regress/fuzz.mjs                 quick: 315 points and 378 balls (the gate)
//   node tools/regress/fuzz.mjs --full          5,400 points and 6,480 balls (nightly)
//   --seed <n>   the master seed (default 1)   --game smash|sixes   --replay <case id from a failure line>
//   --fault nan|below|twice   break every 10th case on purpose (a NaN ball, a ball under the ground, the result set twice): the proof
// A failure prints its case id; --replay <id> runs that one case again and prints its trace. The sims are not changed here.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), ROOT = process.env.MMS_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const FULL = argv.includes('--full'), SEED = +(opt('seed') || 1) >>> 0, GAME = opt('game'), REPLAY = opt('replay'), FAULT = opt('fault');
const PER = FULL ? 120 : 7; // cases for each opponent and court (Smash 9 x 5) or each bowler and ground (Sixes 9 x 6)

const rng = s => { s >>>= 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = (...a) => { let h = 2166136261 ^ SEED; for (const c of a.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length], uni = (r, a, b) => a + (b - a) * r(), gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const fin = (...v) => v.every(x => typeof x === 'number' && Number.isFinite(x));
// --fault: the known kinds of bad end, put into every 10th case one second into it
const fault = (S, B, t, hz, caseSeed) => { if (!FAULT || caseSeed % 10 || t !== hz) return; if (FAULT === 'nan') B.vx = NaN; else if (FAULT === 'below') B.z = -1; };
const faultEnd = (S, caseSeed) => { if (FAULT === 'twice' && !(caseSeed % 10) && S.result) S.result = { ...S.result }; };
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
function sixesCase(Sim, C0, venue, bowler, caseSeed, trace) {
  const r = rng(caseSeed), bad = [], say = m => { if (!bad.includes(m)) bad.push(m); }, C = Sim.applyVenue(C0, venue), hz = C.hz;
  const evs = [], foot = r() < 0.5 ? 'front' : 'back', style = r(), err = r() < 0.5 ? 0.02 : 0.08; // half the balls: a well-timed stroke, so fours and sixes happen
  if (style < 0.15) evs.push({ tick: Math.round(uni(r, 0, C.runupS + 0.4) * hz), type: 'leave' });
  else if (style < 0.9) { // a swing timed on the ball, with random aim, speed, loft and error
    const ax = uni(r, -1, 1), ay = uni(r, -1, 0.3), speed = uni(r, 0.2, 1), loft = r() < 0.3 ? 1 : 0, ct = Sim.crossTick(C, caseSeed, bowler, foot);
    const rel = ct ? Math.round(ct.tick - Sim.swingDur(C, speed) * hz + gauss(r) * err * hz) : Math.round(uni(r, C.runupS, C.runupS + 1) * hz);
    evs.push({ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct ? ct.ball.x - C.batX - ax * C.vert.reach + gauss(r) * err * 2 : uni(r, -0.5, 0.5) });
    if (r() < 0.4) evs.push({ tick: 0, type: 'hips', hx: uni(r, -1, 1), hz: uni(r, -1, 1), open: uni(r, -1, 1) });
    evs.push({ tick: Math.max(1, rel), type: 'swing', ax, ay, speed, loft });
  } // else: no stroke at all
  const S = Sim.create(C, caseSeed, bowler), results = countWrites(S, 'result');
  evs.sort((a, b) => a.tick - b.tick); let k = 0, hitAt = null;
  for (let t = 0; S.phase !== 'done' && t < 60 * hz; t++) {
    while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]);
    if (S.hit && hitAt == null) hitAt = S.tick;
    if (hitAt != null && r() < 0.01) Sim.input(S, { type: 'run', call: pick(r, ['go', 'go', 'no', 'wait']) }); // random calls while the ball is live
    Sim.step(S);
    const B = S.ball; fault(S, B, t, hz, caseSeed);
    if (!fin(B.x, B.y, B.z, B.vx, B.vy, B.vz)) { say(`ball not finite in ${S.phase} at tick ${S.tick}`); break; }
    if (B.z < -0.05) say(`ball ${(-B.z).toFixed(2)} m below the ground in ${S.phase} at tick ${S.tick}`);
    for (const F of S.fielders || []) { if (!fin(F.x, F.y)) say(`fielder ${F.n} position not finite`); else if (Math.hypot(F.x, F.y) > C.boundaryR + 4) say(`fielder ${F.n} outside the rope (${Math.hypot(F.x, F.y).toFixed(1)} m, rope ${C.boundaryR} m)`); }
    if (S.run && !fin(S.run.s.p, S.run.n.p)) say('runner position not finite');
    if (trace && t % 24 === 0) console.log(`  t ${(t / hz).toFixed(2)} ${S.phase} ball ${[B.x, B.y, B.z].map(v => v.toFixed(2)).join(',')}`);
  }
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
  }
  return { bad, how: R ? `${R.runs}${R.out ? 'W' : ''} ${R.how}` : S.phase, secs: S.tick / hz, shots: S.hit ? 1 : 0 };
}

// ---------- run ----------
const smash = () => { const Sim = require(path.join(ROOT, 'smash/sim.js')), C = require(path.join(ROOT, 'smash/config.js'));
  const cases = []; for (const opp of Object.keys(C.opponents)) for (const sf of Object.keys(C.surfaces)) for (let i = 0; i < PER; i++) cases.push({ id: `smash:${opp}:${sf}:${hash('smash', opp, sf, i)}`, run: tr => smashCase(Sim, C, opp, sf, hash('smash', opp, sf, i), tr) });
  return cases; };
const sixes = () => { const Sim = require(path.join(ROOT, 'sixes/prototype/sim.js')), C = require(path.join(ROOT, 'sixes/prototype/config.js'));
  const cases = []; for (const v of Object.keys(C.venues)) for (const bw of Object.keys(C.bowlers)) for (let i = 0; i < PER; i++) cases.push({ id: `sixes:${v}:${bw}:${hash('sixes', v, bw, i)}`, run: tr => sixesCase(Sim, C, v, bw, hash('sixes', v, bw, i), tr) });
  return cases; };

if (REPLAY) { // one case again, with its trace: smash:<opp>:<court>:<seed> or sixes:<ground>:<bowler>:<seed>
  const [g, a, b, s] = REPLAY.split(':'), seed = +s >>> 0;
  const out = g === 'smash' ? smashCase(require(path.join(ROOT, 'smash/sim.js')), require(path.join(ROOT, 'smash/config.js')), a, b, seed, true)
    : sixesCase(require(path.join(ROOT, 'sixes/prototype/sim.js')), require(path.join(ROOT, 'sixes/prototype/config.js')), a, b, seed, true);
  console.log(`${out.bad.length ? 'FAIL' : 'ok  '}  ${REPLAY}: ${out.how}, ${out.secs.toFixed(1)} s${out.bad.length ? ': ' + out.bad.join('; ') : ''}`); process.exit(out.bad.length ? 1 : 0);
}
let fails = 0;
for (const [game, make] of [['smash', smash], ['sixes', sixes]]) {
  if (GAME && GAME !== game) continue;
  const cases = make(), t0 = Date.now(), ends = new Map(); let bad = 0, shots = 0, longest = 0, long = 0;
  for (const c of cases) { let out; try { out = c.run(false); } catch (e) { out = { bad: ['the sim threw: ' + String(e && e.message || e).split('\n')[0]], how: 'threw', secs: 0 }; }
    const key = out.how.replace(/\(.*\)/, '').trim(); ends.set(key, (ends.get(key) || 0) + 1); shots += out.shots || 0; longest = Math.max(longest, out.shots || 0); if (out.secs > 120) long++;
    if (out.bad.length) { bad++; console.log(`FAIL  ${c.id}: ${out.bad.slice(0, 3).join('; ')} (end: ${out.how})`); } }
  fails += bad;
  console.log(`${bad ? 'FAIL' : 'ok  '}  ${game}: ${cases.length - bad} of ${cases.length} ${game === 'smash' ? 'points' : 'balls'} end in a valid state (master seed ${SEED}, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  console.log(`      ${game === 'smash' ? `${shots} shots, the longest rally ${longest} shots, ${long} points over 120 s` : `${shots} balls hit`}; ends: ${[...ends].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
console.log(fails ? `${fails} failed (replay one: node tools/regress/fuzz.mjs --replay <id>)` : 'all passed'); process.exit(fails ? 1 : 0);
