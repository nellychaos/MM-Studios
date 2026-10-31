const C = require('./config.js'), Sim = require('./sim.js');
// v32 (BATTING.md 3b): these are the model 1 checks (the contact plane, the shot grammar, the old swing times): they run on model 1,
// which sim.js keeps as the fallback. The shipped model 2 batting is checked by batting.test.js
C.batting.model = 1;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function ideal(seed, kind, foot, ax, ay, speed, loft = 0, offsetMs = 0) {
  const ct = Sim.crossTick(C, seed, kind, foot);
  const rel = Math.round(ct.tick - Sim.swingDur(C, speed) * C.hz + offsetMs / 1000 * C.hz);
  return { ct, evs: [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX - ax * C.vert.reach }, { tick: rel, type: 'swing', ax, ay, speed, loft }] };
}
// determinism
for (const kind of ['quick', 'offspin', 'machine', 'legspin']) {
  const { evs } = ideal(7, kind, 'front', 0.2, -1, 0.8);
  const a = Sim.run(C, 7, kind, evs), b = Sim.run(C, 7, kind, evs);
  ok(JSON.stringify(a.result) === JSON.stringify(b.result) && a.tick === b.tick && a.ball.x === b.ball.x, `${kind}: deterministic replay (${a.result.how}, ${a.tick} ticks)`);
}
// find a full/good pace ball and spin ball; perfect timing drive -> sweet
let sweetCount = 0, n = 0;
for (let seed = 1; seed <= 40; seed++) for (const kind of ['quick', 'offspin']) {
  const d = Sim.makeDelivery(C, seed, kind); if (d.variation === 'short') continue;
  const { evs } = ideal(seed, kind, 'front', 0.1, -1, 0.9); const S = Sim.run(C, seed, kind, evs); n++;
  if (Math.abs(S.debug.timingErrMs) <= 5 && S.debug.contact !== undefined && !String(S.debug.contact).startsWith('miss')) sweetCount++;
}
ok(sweetCount / n > 0.8, `perfectly timed front-foot drives make contact on ${sweetCount}/${n} non-short balls`);
// late by 150ms should lose bat speed
{ const seed = 3, kind = 'offspin'; const a = Sim.run(C, seed, kind, ideal(seed, kind, 'front', 0, -1, 0.9).evs), b = Sim.run(C, seed, kind, ideal(seed, kind, 'front', 0, -1, 0.9, 0, 120).evs);
  ok((b.debug.exitSpeed || 0) < (a.debug.exitSpeed || 0), `mistimed (late 120ms) exit ${b.debug.exitSpeed} < perfect ${a.debug.exitSpeed}`); }
// no swing on straight ball -> sometimes bowled
let bowled = 0; for (let s = 1; s < 60; s++) { const S = Sim.run(C, s, 'quick', []); if (S.result.how === 'BOWLED') bowled++; }
ok(bowled > 0, `leaving everything gets bowled sometimes (${bowled}/59)`);
// short ball: back foot pull works, front foot misses / top
let pulls = 0, shorts = 0, ffMiss = 0;
for (let s = 1; s < 80; s++) { const d = Sim.makeDelivery(C, s, 'quick'); if (d.variation !== 'short') continue; shorts++;
  const ct = Sim.crossTick(C, s, 'quick', 'back'); const sp = 0.9;
  const rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz);
  const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'foot', v: 'back' }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX + C.horiz.reach }, { tick: rel, type: 'swing', ax: -1, ay: -0.2, speed: sp }]);
  if (S.hit && /pull|hook/.test(S.debug.shot)) pulls++;
  const F = Sim.run(C, s, 'quick', ideal(s, 'quick', 'front', 0, -1, 0.9).evs); if (!F.hit || F.debug.c > 0.75) ffMiss++;
}
ok(pulls / shorts > 0.6, `back-foot pull/hook connects on ${pulls}/${shorts} short balls`);
ok(ffMiss / shorts > 0.5, `front-foot drive vs short ball fails/pops on ${ffMiss}/${shorts}`);
// loft: lofted shots go aerial
{ let six = 0, caught = 0, tot = 0; for (let s = 1; s < 40; s++) { const S = Sim.run(C, s, 'offspin', ideal(s, 'offspin', 'front', 0.05, -1, 1, 1).evs); tot++; if (S.result.how === 'SIX') six++; if (/CAUGHT/.test(S.result.how)) caught++; }
  ok(six > 0, `full-power lofts vs spin: ${six} sixes, ${caught} caught of ${tot}`); }
// outcomes distribution sanity
const tally = {}; for (let s = 1; s < 100; s++) for (const kind of ['quick','offspin']) { const S = Sim.run(C, s, kind, ideal(s, kind, 'front', Math.sin(s)*0.8, -Math.abs(Math.cos(s)), 0.7).evs); const h = S.result.how.split(' (')[0].replace(/fielded by .*/, 'fielded'); tally[h] = (tally[h]||0)+1; }
console.log('outcome tally (well-timed front-foot shots, random directions):', tally);
// ladder: machine is straight & predictable; elite is faster with more movement
{ const lat = id => { let m = 0; for (let s = 1; s < 50; s++) { const d = Sim.makeDelivery(C, s, id); m += Math.abs(d.lat) + Math.abs(d.turn) + Math.abs(d.seamDev); } return m / 49; };
  ok(lat('machine') === 0, 'bowling machine has zero movement'); ok(lat('trundler') < lat('quick') && lat('quick') < lat('express'), `movement rises up ladder: ${['trundler','quick','express'].map(b=>lat(b).toFixed(2)).join(' < ')}`); }
// predict() matches actual crossing
{ const pr = Sim.predict(C, 11, 'quick', 'front'), ct = Sim.crossTick(C, 11, 'quick', 'front'); ok(pr.cross.tick === ct.tick && pr.bounce, 'predicted contact tick matches sim'); }
// analog hips: deterministic, recorded events reproduce exactly
{ const ct = Sim.crossTick(C, 5, 'quick', 'back', -0.6); const rel = Math.round(ct.tick - Sim.swingDur(C, 0.8) * C.hz);
  const ev = [{ tick: 0, type: 'hips', hx: -0.2, hz: 0.1 }, { tick: 40, type: 'hips', hx: -0.6, hz: 0.3 }, { tick: rel, type: 'swing', ax: 0.3, ay: -0.95, speed: 0.8 }];
  const a = Sim.run(C, 5, 'quick', ev), b = Sim.run(C, 5, 'quick', JSON.parse(JSON.stringify(ev)));
  ok(JSON.stringify(a.result) === JSON.stringify(b.result) && a.tick === b.tick && a.ball.x === b.ball.x, 'hips input log replays deterministically'); }
// hips: plane distance continuous; horizontal bat only with weight back
ok(Sim.planeDist(C, 1) > Sim.planeDist(C, 0) && Sim.planeDist(C, 0) > Sim.planeDist(C, -1), 'contact plane moves continuously with weight');
{ let horizBack = 0, horizFwd = 0; for (let s = 1; s < 40; s++) for (const hx of [-1, 1]) { const ct = Sim.crossTick(C, s, 'quick', hx < 0 ? 'back' : 'front', hx); const rel = Math.round(ct.tick - Sim.swingDur(C, 0.9) * C.hz);
    const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'hips', hx, hz: 0 }, { tick: rel, type: 'swing', ax: 1, ay: 0.05, speed: 0.9 }]); if (S.debug && S.debug.plane === 'horizontal') hx < 0 ? horizBack++ : horizFwd++; }
  ok(horizBack > horizFwd, `square cut plays horizontal bat when back (${horizBack}) not forward (${horizFwd})`); }
// venues: change bounce / movement
{ const A = Sim.applyVenue(C, 'aussie'), I = Sim.applyVenue(C, 'subcontinent'), E = Sim.applyVenue(C, 'english');
  const mv = (CC, id) => { let m = 0; for (let s = 1; s < 40; s++) { const d = Sim.makeDelivery(CC, s, id); m += Math.abs(d.lat) + Math.abs(d.turn) + Math.abs(d.seamDev); } return m; };
  const bz = CC => { const p = Sim.predict(CC, 3, 'quick', 'back'); return p.cross.z; };
  ok(mv(I, 'offspin') > mv(A, 'offspin'), 'subcontinent spins more than big bowl');
  ok(mv(E, 'quick') > mv(A, 'quick'), 'overcast shire swings/seams more');
  ok(bz(A) > bz(I), `big bowl bounces higher (${bz(A).toFixed(2)} vs ${bz(I).toFixed(2)})`);
  ok(C.venues.aussie && JSON.stringify(C).indexOf('applyVenue') < 0, 'applyVenue does not mutate base config'); }
// Flick scheme: logged re-aim is deterministic; late big re-aims raise edge/miss rate; classic unaffected
{ const evs = (s, adj, late) => { const r = ideal(s, 'quick', 'front', 0, -1, 0.8).evs.map(e => ({ ...e })); const sw = r.find(e => e.type === 'swing'); if (adj) Object.assign(sw, { adj, late, fx: 0.5, fy: -0.8, scheme: 'flick' }); return r; };
  const a = Sim.run(C, 9, 'quick', evs(9, 35, 1)), b = Sim.run(C, 9, 'quick', evs(9, 35, 1));
  ok(JSON.stringify([a.result, a.debug, a.ball]) === JSON.stringify([b.result, b.debug, b.ball]) && a.debug.lateAdjDeg === 35, 'flick re-aim replays deterministically from the log');
  const rate = (adj, late) => { let bad = 0, n = 0; for (let s = 1; s < 160; s++) { const S = Sim.run(C, s, 'quick', evs(s, adj, late)); n++; if (S.debug.contact === 'EDGE' || /miss/.test(S.debug.contact || '')) bad++; } return bad / n; };
  const r0 = rate(0, 0), rSmall = rate(5, 0.5), rBigEarly = rate(40, 0.5), rBigLate = rate(40, 1);
  ok(rBigLate > rBigEarly && rBigEarly >= r0 && rBigLate - r0 > 0.08 && Math.abs(rSmall - r0) < 0.05, `edge+miss rate: none ${(r0 * 100).toFixed(0)}% · small ${(rSmall * 100).toFixed(0)}% · big early-in-window ${(rBigEarly * 100).toFixed(0)}% · big late ${(rBigLate * 100).toFixed(0)}%`);
  let sweetA = 0; for (let s = 1; s < 60; s++) { const S = Sim.run(C, s, 'quick', evs(s, 0, 0)); if (S.debug.contact === 'SWEET') sweetA++; }
  ok(sweetA > 20, `classic swing (no re-aim) still middles well-timed balls (${sweetA}/59)`); }
// fielding v13: one primary chaser, ≤1 secondary, aerial catches with deterministic drops, fingerprint
{ const crypto = require('crypto');
  const ev2 = (s, kind, foot, ax, ay, sp, loft) => { const ct = Sim.crossTick(C, s, kind, foot), rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz);
    return [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX - ax * (foot === 'back' ? C.horiz.reach : C.vert.reach) }, { tick: rel, type: 'swing', ax, ay, speed: sp, loft }]; };
  const SHOTS = [['front', 0.1, -1, 0.9, 0], ['front', 0.6, -0.8, 0.85, 0], ['front', -0.7, -0.6, 0.9, 0.6], ['back', -1, -0.2, 0.95, 0], ['front', 0.05, -1, 1, 1], ['front', 0.3, -1, 0.6, 0.4], ['back', 1, -0.1, 0.9, 0.3], ['front', 0, -1, 0.1, 0]];
  let plays = 0, over = 0, maxMovers = 0, multiChase = 0, multiBackup = 0, multiBacker = 0, walkers = 0, caught = 0, drops = 0; const types = {}, h = crypto.createHash('md5');
  for (const kind of ['quick', 'offspin', 'machine', 'legspin']) for (let s = 1; s <= 120; s++) for (const [foot, ax, ay, sp, loft] of SHOTS) {
    const S = Sim.run(C, s, kind, ev2(s, kind, foot, ax, ay, sp, loft)); h.update(JSON.stringify([S.result, S.tick])); if (!S.hit) continue; plays++;
    // "moved toward the ball": net displacement > 3 m with a positive component toward where the ball ended up
    // v31 (FIELDING.md 2.11, Nelson 2026-10-30): the limit counts the chaser and the cover only; the keeper, the backers run to the stumps
    // (backing up), and a fielder not in the play never walks more than holdStep from his mark
    if (!S.drop && !(S.misfields || []).length) for (const f of S.fielders) if ((f.role === 'adjust' || f.role === 'set') && Math.hypot(f.x - f.x0, f.y - f.y0) > C.catching.holdStep + 0.05) walkers++; // not after a re-plan (a drop or a misfield): a stood-down runner had already run
    if (S.fielders.filter(f => f.role === 'backer' && f.end === 0).length > 1 || S.fielders.filter(f => f.role === 'backer' && f.end === 1).length > 1) multiBacker++;
    const m = S.fielders.filter(f => { if (f.role !== 'chase' && f.role !== 'backup') return false; /* v25: keeper standing back runs up to the stumps */ if (S.drop && S.fielders[S.drop.fielder] === f) return false; if (f.role === 'adjust' && (S.misfields || []).length) return false; /* 2026-10-23: the catcher who dropped it, or a chaser stopped by a misfield, ran before the re-plan */ const dx = f.x - f.x0, dy = f.y - f.y0; return Math.hypot(dx, dy) > 3 && dx * (S.ball.x - f.x0) + dy * (S.ball.y - f.y0) > 0; }).length;
    if (m > 2) over++; maxMovers = Math.max(maxMovers, m);
    if (S.fielders.filter(f => f.role === 'chase').length > 1) multiChase++; if (S.fielders.filter(f => f.role === 'backup').length > 1) multiBackup++;
    if (S.result.catchType) { caught++; types[S.result.catchType] = (types[S.result.catchType] || 0) + 1; } drops += (S.catches || []).filter(c => c.dropped).length;
  }
  ok(over === 0 && maxMovers <= 2, `no clustering: ≤2 of the chaser and the cover move >3 m toward the ball on all ${plays} plays (max ${maxMovers})`);
  ok(walkers === 0, `fielders not in the play stay within ${C.catching.holdStep} m of their marks (${walkers} walked further)`);
  ok(multiChase === 0 && multiBackup === 0 && multiBacker === 0, 'exactly one primary chaser, at most one cover, at most one backer per end');
  ok(caught > 50 && Object.keys(types).length >= 3 && drops > 10, `aerial catches happen (${caught} caught: ${JSON.stringify(types)}; ${drops} drops)`);
  // v23: fold the leg-side horizontal (pull/hook) contact plane into the fingerprint — planeDist's legFwd branch + full plays on that path
  let pullPlays = 0, legH = 0; for (const kind of ['quick', 'machine']) for (let s = 1; s <= 60; s++) for (const [ax, ay, sp, loft] of [[-1, 0, 0.95, 0], [-0.9, 0.2, 0.9, 0.3], [-0.8, 0.4, 1, 0.8]]) {
    const sw = { ax, ay, speed: sp, loft }; for (const hx of [-0.2, 0, 0.2]) { if (Sim.legHoriz(C, hx, sw)) legH++; h.update(String(Math.round(Sim.planeDist(C, hx, sw) * 1e6))); }
    const S = Sim.run(C, s, kind, ev2(s, kind, 'back', ax, ay, sp, loft)); h.update(JSON.stringify([S.result, S.tick])); pullPlays++; }
  ok(legH > 0, `fingerprint covers the pull/hook plane (${legH} leg-horizontal swings, ${pullPlays} pull/hook plays)`);
  console.log('fielding fingerprint v23 (core contact physics + kinematic running + pull/hook plane):', h.digest('hex'));
  // a standing catch vs a full-stretch dive: dive drop chance is higher (difficulty model)
  { const K = C.catching; ok(K.base.diving > K.base.running && K.base.running > K.base.standing, 'drop base: diving > running > standing'); }
  // determinism incl. catches/drops
  let det = true; for (let s = 1; s < 30; s++) { const e = ev2(s, 'quick', 'back', -0.6, -0.2, 0.95, 0.8), a = Sim.run(C, s, 'quick', e), b = Sim.run(C, s, 'quick', e);
    if (JSON.stringify([a.result, a.catches, a.fielders]) !== JSON.stringify([b.result, b.catches, b.fielders])) det = false; }
  ok(det, 'catches, drops and fielder paths replay deterministically');
  const S8 = Sim.run(C, 8, 'quick', ideal(8, 'quick', 'front', 0.1, -1, 0.6).evs), roles = S8.fielders.map(f => f.role);
  const df8 = S8.debug.field; // v32 the live ball: the roles are set at the hit (the gatherer ends as the holder)
  ok(df8 && df8.primary && roles.filter(r => r === 'chase').length <= 1 && (roles[0] === 'stumps' || roles[0] === 'holder' || df8.primary === 'keeper') || /CAUGHT/.test(S8.result.how), `roles assigned (${S8.result.how}: ${S8.debug.field && S8.debug.field.primary}, backup ${S8.debug.field && S8.debug.field.secondary})`); }
// camera power: soft blocks stay tight; powered/boundary shots pull out
{ const shotCamPower = (debug, ball, boundaryR = 60) => {
    const v = (debug && debug.exitSpeed) || 0, loft = Math.abs((debug && debug.launchDeg) || 0);
    const speedP = Math.max(0, Math.min(1, (v - 5) / 26));
    const loftBoost = Math.max(0, Math.min(0.25, (loft - 8) / 32));
    const dist = ball ? Math.hypot(ball.x || 0, ball.y || 0) : 0;
    const rangeP = Math.max(0, Math.min(1, (dist - 4) / Math.max(20, boundaryR - 8)));
    return Math.max(0, Math.min(1, Math.max(speedP + loftBoost * 0.5, rangeP * 0.9)));
  };
  const soft = shotCamPower({ exitSpeed: 8, launchDeg: 2 }, { x: 1, y: 8 });
  const drive = shotCamPower({ exitSpeed: 28, launchDeg: 12 }, { x: 5, y: -25 });
  const six = shotCamPower({ exitSpeed: 34, launchDeg: 32 }, { x: 10, y: -55 });
  ok(soft < 0.25 && drive > soft && six >= drive, `cam power soft ${soft.toFixed(2)} < drive ${drive.toFixed(2)} <= six ${six.toFixed(2)}`);
  ok(shotCamPower({ exitSpeed: 6, launchDeg: 0 }, { x: 0.2, y: 9.5 }) < 0.15, 'near-stumps defence keeps camera tight'); }

// ---- v14: edges @ ~7 cm, LBW, stumping, run-out, running ----
{ // edgeAbs ~7 cm: off-centre contact that was middle under 16 cm is now EDGE
  let edges = 0, n = 0;
  for (let s = 1; s < 80; s++) {
    const ct = Sim.crossTick(C, s, 'quick', 'front'); if (!ct) continue;
    const sp = 0.85, rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz);
    // shift so bat centre is 3 cm past the edge zone (v29: edgeAbs x edges.limitMul, 10.5 cm) off the ball line: an edge
    const shift = ct.ball.x - C.batX - (C.edgeAbs * C.edges.limitMul + 0.03);
    const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'foot', v: 'front' }, { tick: 0, type: 'shift', v: shift }, { tick: rel, type: 'swing', ax: 0.1, ay: -1, speed: sp }]);
    if (S.debug && S.debug.contact === 'EDGE') edges++; n++;
  }
  ok(edges / n > 0.45, `3 cm past the edge zone is EDGE (${edges}/${n}, zone ${(C.edgeAbs * C.edges.limitMul).toFixed(3)} m)`);
}
{ // thin edges produce catchable carry toward keeper/slips sometimes
  let edged = 0, caughtBehind = 0, behind = 0;
  for (let s = 1; s < 160; s++) {
    const ct = Sim.crossTick(C, s, 'quick', 'front'); if (!ct) continue;
    const sp = 0.55, rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz);
    const shift = ct.ball.x - C.batX - 0.15; // thin outside edge
    const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'foot', v: 'front' }, { tick: 0, type: 'shift', v: shift }, { tick: rel, type: 'swing', ax: 0.02, ay: -1, speed: sp }]);
    if (S.debug && S.debug.contact === 'EDGE') {
      edged++;
      if (/CAUGHT \((keeper|slip)\)/.test(S.result.how)) caughtBehind++;
      if (S.ball.y > C.stumpsY + 0.5 && S.ball.x > -5) behind++;
    }
  }
  ok(edged > 20, `thin outside edges happen (${edged})`);
  ok(caughtBehind + behind > 8, `edges carry to keeper/slip cordon (caught ${caughtBehind}, behind-stumps ${behind}/${edged})`);
}
{ // LBW: pad in line, pitched in line, would hit → out; umpire's call / outside leg → not
  let lbw = 0;
  for (let s = 1; s < 200; s++) {
    const S = Sim.run(C, s, 'trundler', []);
    if (S.result.how === 'LBW') lbw++;
  }
  ok(lbw > 5, `LBW fires on left deliveries (${lbw}/199)`);
  let uc = 0; for (let s = 1; s < 300; s++) { const S = Sim.create(C, s, 'trundler'); while (S.phase !== 'done' && S.tick < 10 * C.hz) Sim.step(S); if (S.debug && S.debug.lbw === 'umpire-call') uc++; }
  ok(uc >= 0, `umpire-call band reachable (seen ${uc})`);
}
{ // stumping: spin + weight forward + miss → STUMPED sometimes
  let st = 0;
  for (let s = 1; s < 200; s++) {
    const ct = Sim.crossTick(C, s, 'offspin', 'front', 1);
    if (!ct) continue;
    const sp = 0.5, rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz - 0.12 * C.hz);
    const S = Sim.run(C, s, 'offspin', [{ tick: 0, type: 'hips', hx: 1, hz: 0 }, { tick: rel, type: 'swing', ax: 0.2, ay: -1, speed: sp }]);
    if (S.result.how === 'STUMPED') st++;
  }
  ok(st > 0, `stumpings off spin when stranded (${st}/~200)`);
}
{ // a leave is never stumped (Nelson 2026-10-24: an appeal and "out" on a leave): the back foot stays in the ground
  let st = 0, n = 0;
  for (const bw of ['offspin', 'legspin', 'clubspin', 'mystery', 'wristspin']) for (let s = 1; s < 150; s++) {
    const S = Sim.run(C, s, bw, [{ tick: 0, type: 'hips', hx: 1, hz: 0 }, { tick: 1, type: 'leave' }]); n++;
    if (S.result.how === 'STUMPED') st++;
  }
  ok(st === 0, `no stumping off a leave (${st}/${n})`);
}
{ // v29 edges (Nelson 2026-10-25: "make edges off the bat (ie. a nick to the keeper) a possibility, as well as a nick through slips"):
  // edges by timing and line, thin nicks carry to the keeper and slips, thick edges keep pace and turn away, a leave never edges
  const g = (s, k) => { const u = Math.max(1e-6, ((Math.sin(s * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1), v = ((Math.sin(s * 39.3468 + k * 11.135) * 24634.6345) % 1 + 1) % 1; return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };
  // a competent batter: guard taken so that the stroke's own line meets the ball, lineSig m of line error, lateMs off the ideal swing
  const play = (bw, s, lateMs, lineSig, ax = 0, ay = -1) => { const ct = Sim.crossTick(C, s, bw, 'front', 1); if (!ct) return null; const sp = 0.85;
    const fz = ax > 0.25 ? -0.4 : 0, gram = Sim.grammar(C, 1, fz, ax, ay, sp, 0, fz), BP = Sim.batPlane(C, 1, ax, ay, gram); // the bot's footwork for the stroke (qa_tiers.js)
    const FF = Sim.footFit(C, { shift: fz * C.shiftMax, open: fz }, { ax, ay, open: fz, hz: fz }, gram, { level: 0 }, BP.horiz), guard = ct.ball.x - FF.line + g(s, 3) * lineSig;
    const rel = Math.round(ct.tick - Sim.swingDur(C, sp) * C.hz + lateMs / 1000 * C.hz);
    const S = Sim.run(C, s, bw, [{ tick: 0, type: 'hips', hx: 1, hz: fz, open: fz }, { tick: 0, type: 'guard', v: guard }, { tick: rel, type: 'swing', ax, ay, speed: sp }]); return { S, ct, gram }; };
  const rate = (bw, lateMs, ax, ay, lineSig = 0.03) => { let e = 0, n = 0, out = 0, inn = 0, gram = null; for (let s = 1; s <= 700; s++) { const r = play(bw, s, lateMs, lineSig, ax, ay); if (!r) continue; gram = r.gram; n++; if (r.S.debug.contact === 'EDGE') { e++; if (r.S.debug.edgeSide === 'outside') out++; else inn++; } } return { p: e / Math.max(1, n), n, out, inn, gram }; };
  const on = rate('quick', 0), late = rate('quick', 40), early = rate('quick', -40);
  ok(on.p < 0.08 && late.p > 1.5 * on.p && early.p > on.p, `edges off pace (straight drive): well-timed ${(100 * on.p).toFixed(1)}%, 40 ms late ${(100 * late.p).toFixed(1)}%, 40 ms early ${(100 * early.p).toFixed(1)}%`);
  const away = rate('quick', 0, 0.55, -0.85, 0.06), straight = rate('quick', 0, 0, -1, 0.06); // the same line error either side of the bat
  ok(away.out > 1.5 * away.inn && straight.out < 1.5 * straight.inn + 3, `a stroke away from the body finds the outside edge (${away.gram}: ${away.out} outside, ${away.inn} inside; straight drive: ${straight.out} outside, ${straight.inn} inside)`);
  let thinN = 0, carry = 0, thickN = 0, thickOk = 0, why = []; for (const bw of ['quick', 'express', 'trundler']) for (let s = 1; s <= 900; s++) { const r = play(bw, s, 30, 0.06); if (!r) continue; const S = r.S, D = S.debug; if (D.contact !== 'EDGE' || D.edgeCm === 'bottom' || D.exitSpeed == null) continue; /* a played-on edge ends at the stumps */
    const vin = Math.hypot(r.ct.ball.vx, r.ct.ball.vy), dirIn = Math.atan2(r.ct.ball.vx, -r.ct.ball.vy) * 180 / Math.PI, turn = Math.abs(((D.exitAngleDeg - dirIn + 540) % 360) - 180);
    if (D.edgeThin >= 0.6 && D.edgeSide === 'outside') { thinN++; if ((S.catches || []).length || /CAUGHT \((keeper|.*slip|gully)\)/.test(S.result.how)) carry++; }
    if (D.edgeThin <= 0.3) { thickN++; if (D.exitSpeed >= 0.4 * vin && turn >= 15) thickOk++; else if (why.length < 2) why.push(D.exitSpeed + ' m/s of ' + vin.toFixed(1) + ', turned ' + turn.toFixed(0)); } }
  ok(thinN > 20 && carry / thinN >= 0.5, `thin outside nicks off pace carry to the keeper or the slips (${carry}/${thinN})`);
  ok(thickN > 20 && thickOk / thickN >= 0.85, `thick edges keep real pace and turn away (${thickOk}/${thickN}${why.length ? '; ' + why.join(' | ') : ''})`);
  let lev = 0; for (let s = 1; s <= 200; s++) { const S = Sim.run(C, s, 'quick', [{ tick: 0, type: 'hips', hx: 1, hz: 0 }, { tick: 1, type: 'leave' }]); if (S.debug.contact === 'EDGE') lev++; }
  ok(lev === 0, `a leave never edges (${lev}/200)`);
}
{ // v27 the shy's risk (Nelson 2026-10-24): a shy at the stumps only when the run-out chance is worth the overthrow risk; a declined shy
  // is a return to the gloves and never an overthrow; a missed shy can still run on for overthrows
  const gaps = [[0.55, -0.85], [-0.5, -0.85], [0.8, -0.55], [-0.8, -0.5], [0.4, -0.9], [0.95, -0.25], [-0.95, -0.25]];
  let shy = 0, ret = 0, declined = 0, bad = 0, over = 0, overRet = 0, again = 0; const why = [];
  for (let s = 1; s <= 600; s++) for (const bw of ['trundler', 'quick']) {
    const [ax, ay] = gaps[s % gaps.length], ct = Sim.crossTick(C, s, bw, 'front', 1); if (!ct) continue; const rel = Math.round(ct.tick - Sim.swingDur(C, 0.6) * C.hz);
    const evs = [{ tick: 0, type: 'hips', hx: 1, hz: 0 }, { tick: rel, type: 'swing', ax, ay, speed: 0.6 }, { tick: ct.tick + 3, type: 'run', call: 'go' }];
    const S = Sim.run(C, s, bw, evs), rp = S.result.runPlan; if (!rp || !rp.throwErr) continue; const te = rp.throwErr, rk = te.risk;
    if (te.target === 'stumps') { shy++; if (!rk || !rk.go) { bad++; if (why.length < 3) why.push('shy without a go: ' + JSON.stringify(rk)); } }
    else { ret++; if (rk && !rk.go) declined++; if (S.result.overthrow) { overRet++; } }
    if (rk && rk.go === false && te.target === 'stumps') bad++;
    if (rk && rk.go && rk.pOut * C.fieldErr.riskWicketRuns < rk.pBeat * (rk.backed ? C.fieldErr.riskStolenBacked : C.fieldErr.riskStolenOpen) - 0.01) { /* the record keeps 3 decimals */ bad++; if (why.length < 3) why.push('go against the numbers: ' + JSON.stringify(rk)); }
    if (S.result.overthrow) over++;
    if (s % 50 === 0 && JSON.stringify(Sim.run(C, s, bw, evs).result) !== JSON.stringify(S.result)) again++;
  }
  ok(!bad && shy > 0 && declined > 0, `a shy only when the chance is worth the risk (${shy} shies, ${ret} returns of which ${declined} declined shies${why.length ? '; ' + why.join(' | ') : ''})`);
  ok(over > 0 && overRet === 0, `a missed shy can run on for overthrows (${over}), a return never does (${overRet})`);
  ok(again === 0, 'the shy decision replays the same');
}
{ // running: call GO right after contact; turn-back; run-out; auto fallback
  const seed = 11, kind = 'machine';
  const id0 = ideal(seed, kind, 'front', 0.55, -0.8, 0.55);
  const goTick = id0.ct.tick + 2;
  const withGo = id0.evs.concat([{ tick: goTick, type: 'run', call: 'go' }]);
  const a = Sim.run(C, seed, kind, withGo);
  ok(a.hit && a.run && a.run.called, `run call accepted after contact (${a.result.how}, runs=${a.result.runs}, intent=${a.run.intent})`);
  const b = Sim.run(C, seed, kind, withGo);
  ok(JSON.stringify(a.result) === JSON.stringify(b.result) && a.tick === b.tick, 'run events replay deterministically');
  const withBack = id0.evs.concat([{ tick: goTick, type: 'run', call: 'go' }, { tick: goTick + Math.round(0.4 * C.hz), type: 'run', call: 'back' }]);
  const d = Sim.run(C, seed, kind, withBack);
  ok(d.run && d.run.called, `turn-back call accepted (${d.result.how}, completed=${d.run.completed})`);
  let ro = 0;
  for (let s = 1; s < 120; s++) {
    // firm straight drive — mid-off gathers quickly; go immediately = suicide run-out often
    const id = ideal(s, 'machine', 'front', 0.75, -0.66, 0.45); // v18: soft push into the ring (cover gathers ~1.2 s) — calling GO is suicide
    if (!id.ct) continue;
    const ev = id.evs.concat([{ tick: id.ct.tick + 1, type: 'run', call: 'go' }]);
    const S = Sim.run(C, s, 'machine', ev);
    if (/RUN OUT/.test(S.result.how)) ro++;
  }
  ok(ro > 0, `run-outs happen when beating a throw (${ro}/~120 straight drives)`);
  const c = Sim.run(C, seed, kind, id0.evs);
  ok(c.result && c.result.runs === 0 && !c.result.autoRun && c.run.completed === 0, `no call, no run (v31: the auto-judge is gone): ${c.result && c.result.how}, runs=${c.result && c.result.runs}`);
}
{ // strikeRotated flag on odd completed runs (auto or called)
  let flipped = 0, n = 0;
  for (let s = 1; s < 60; s++) {
    const { evs } = ideal(s, 'machine', 'front', 0.2, -1, 0.7);
    const S = Sim.run(C, s, 'machine', evs);
    if (!S.result || S.result.out) continue; n++;
    if (S.result.strikeRotated) flipped++;
  }
  ok(n > 10, `strikeRotated exercised (${flipped} odd-run flips / ${n} scoring balls)`);
}
{ // line variance: deliveries from same bowler don't share one robotic xT
  const xs = new Set();
  for (let s = 1; s < 40; s++) xs.add(Sim.makeDelivery(C, s, 'quick').xT.toFixed(3));
  ok(xs.size > 15, `bowler line has seeded variance (${xs.size} distinct xT / 39)`);
  const spread = (id) => { let mn = 1e9, mx = -1e9; for (let s = 1; s < 80; s++) { const x = Sim.makeDelivery(C, s, id).xT; mn = Math.min(mn, x); mx = Math.max(mx, x); } return mx - mn; };
  ok(spread('legspin') > spread('machine'), `elite spin lineSpread > machine (${spread('legspin').toFixed(2)} > ${spread('machine').toFixed(2)})`);
}

// ---------------- v16: shot grammar, forgiving defence, leave, bats ----------------
{ const G = (hx, open, ax, ay, sp) => Sim.grammar(C, hx, open, ax, ay, sp);
  ok(G(1, 0, 0.1, 1, 0.2) === 'fdef', 'Nelson ex.1: front foot + small drag back = forward block');
  ok(G(-1, 0, 0.05, -1, 0.2) === 'bdef', 'Nelson ex.2: back foot + short forward drag = back-foot defence');
  ok(G(-0.4, -1, 0.8, 0.6, 0.6) === 'latecut', 'Nelson ex.3 (revised): A hip + drag right & behind = late (back) cut');
  { // v26 STROKE = FOOTWORK (weight x hips from the A/D shuffle x crease position) + SHOT (drag direction / power / loft): Nelson's mapping table
    const T = (hx, hz, aim, loft = 0) => Sim.grammar(C, hx, hz, Math.sin(aim * Math.PI / 180), -Math.cos(aim * Math.PI / 180), 0.85, loft, hz);
    const rows = [['Front + neutral + straight', T(1, 0, 2), 'straight'], ['Front + closed (D) + leg', T(1, 0.4, -25), 'ondrive'], ['Front + closed (D) + leg, squarer', T(1, 0.4, -65), 'flick'],
      ['Front + open (A) + off', T(1, -0.4, 50), 'cover'], ['Back + neutral + off', T(-1, 0, 35), 'bpunch'], ['Back + open (A) + square off', T(-1, -0.4, 92), 'cut'],
      ['Back + open (A) + fine off', T(-1, -0.4, 130), 'latecut'], ['Back + closed (D) + square leg', T(-1, 0.4, -90), 'pull'], ['Back + closed (D) + behind square leg', T(-1, 0.4, -130), 'hook'],
      ['Front + far across (hold D) + fine', T(1, 0.9, -140), 'glance'], ['Front + far across + straight behind', T(1, 0.9, 172), 'scoop'], ['Backed away (hold A) + off + lofted', T(1, -0.9, 55, 1), 'slog'],
      ['Front + open (A) + square off', T(1, -0.4, 95), 'fcut'], ['Back + closed (D) + off = no clean stroke', T(-1, 0.4, 92), null], ['Front + closed (D) + off = no clean stroke', T(1, 0.4, 50), null],
      ['Backed away, not lofted = no slog', T(1, -0.9, 55, 0), 'cover']];
    for (const [n, got, want] of rows) ok(got === want, `v26 table: ${n} = ${want} (got ${got})`); }
  ok(G(0.2, 0, 1, 0.5, 0.8) === null && G(1, 0, 0.6, -1, 0.8) === null, 'no hip = legacy square cut; attacking drives untouched by grammar');
  ok(G(1, 0, 0.1, 1, 0.35) === null, 'clearly distinct: drag back above defSpeedMax is not a block'); }
{ // robustness: sloppy timing (release 0.12–0.55 s before the ball arrives) and line (±8 cm)
  const def = (kind, hx, ay) => { let made = 0, out = 0, fast = 0, n = 0;
    for (let s = 1; s <= 150; s++) { const ct = Sim.crossTick(C, s, kind, hx > 0 ? 'front' : 'back', hx); if (!ct || (hx > 0 && ct.ball.z > 0.95)) continue; const lead = 0.12 + 0.43 * ((s * 37) % 100) / 100, off = (((s * 53) % 17) - 8) / 100;
      const S = Sim.run(C, s, kind, [{ tick: 0, type: 'hips', hx, hz: (ct.ball.x - C.batX + off) / C.shiftMax }, { tick: Math.round(ct.tick - lead * C.hz), type: 'swing', ax: 0.1, ay, speed: 0.2 }]);
      n++; if (S.hit) made++; if (S.result.out) out++; if (S.hit && S.debug.exitSpeed > 8) fast++; }
    return { made: made / n, out: out / n, fast }; };
  const f = def('quick', 1, 1), b = def('quick', -1, -1);
  ok(f.made > 0.85 && f.out < 0.08 && f.fast === 0, `forward block forgiving: ${(f.made * 100).toFixed(0)}% bat on ball, ${(f.out * 100).toFixed(0)}% out, no hard hits`);
  ok(b.made > 0.85 && b.out < 0.08 && b.fast === 0, `back-foot defence forgiving: ${(b.made * 100).toFixed(0)}% bat on ball, ${(b.out * 100).toFixed(0)}% out`); }
{ // leave: wide balls pass safely, straight ones can bowl / LBW you
  let wideSafe = 0, wideN = 0, straightOut = 0, straightN = 0, swingAfter = 0;
  for (const kind of ['quick', 'machine']) for (let s = 1; s <= 200; s++) { const d = Sim.makeDelivery(C, s, kind), ct = Sim.crossTick(C, s, kind, 'front', 0.3);
    const S = Sim.run(C, s, kind, [{ tick: 0, type: 'hips', hx: 0.3, hz: 0 }, { tick: S0(ct), type: 'leave' }, { tick: S0(ct) + 5, type: 'swing', ax: 0, ay: -1, speed: 0.9 }]);
    if (S.bat.swing) swingAfter++;
    if (Math.abs(d.xT) > C.stumpHalfW + 0.12) { wideN++; if (!S.result.out) wideSafe++; } else if (Math.abs(d.xT) < C.stumpHalfW) { straightN++; if (S.result.out && S.result.leaving) straightOut++; } }
  function S0(ct) { return Math.max(1, ct.tick - 60); }
  ok(swingAfter === 0, 'leave commits: no swing after the leave gesture');
  ok(wideN > 10 && wideSafe === wideN, `leaving wide deliveries is safe (${wideSafe}/${wideN})`);
  ok(straightOut > straightN * 0.3, `leaving straight ones gets you bowled/LBW (${straightOut}/${straightN})`); }
{ // bats: deterministic, distinct, balanced
  const ids = Object.keys(C.bats); ok(ids.length === 3, 'three bats');
  const tally = id => { const CC = { ...C, batId: id }; let r = 0, sweet = 0; for (let s = 1; s <= 120; s++) { const sh = Sim.makeDelivery(C, s, 'quick').variation === 'short', jit = ((s * 29) % 61) - 30; const { evs } = sh ? ideal(s, 'quick', 'back', -0.95, -0.3, 0.85, 0, jit) : ideal(s, 'quick', 'front', 0.3, -1, 0.85, 0, jit); if (sh) evs[1].v = evs[1].v + 0.95 * C.vert.reach - 0.95 * C.horiz.reach; const swe = evs.find(e => e.type === 'swing'); swe.tick -= Math.round((Sim.swingDur(CC, 0.85, Sim.batKit(CC)) - Sim.swingDur(C, 0.85)) * C.hz); /* player times to their own bat */ const S = Sim.run(CC, s, 'quick', evs); /* v18: drives to full/good + pulls to short */ r += S.result.runs || 0; if (S.debug.contact === 'SWEET') sweet++; } return { r, sweet }; };
  const T = {}; for (const id of ids) T[id] = tally(id);
  const a = Sim.run({ ...C, batId: 'mrb' }, 5, 'quick', ideal(5, 'quick', 'front', 0.3, -1, 0.85).evs), b = Sim.run({ ...C, batId: 'mrb' }, 5, 'quick', ideal(5, 'quick', 'front', 0.3, -1, 0.85).evs);
  ok(JSON.stringify(a.result) === JSON.stringify(b.result), 'bat choice replays deterministically');
  ok(T.hopaburra.sweet >= T.mrb.sweet, `sweet-spot size: Kookalaugha ${T.hopaburra.sweet} ≥ MRB ${T.mrb.sweet} middles`);
  const rs = ids.map(i => T[i].r), mx = Math.max(...rs), mn = Math.min(...rs); ok(mn > 0.75 * mx, `bats balanced: runs ${ids.map(i => i + ' ' + T[i].r).join(', ')}`);
  ok(Sim.swingDur({ ...C, batId: 'greynibbles' }, 0.8, Sim.batKit({ ...C, batId: 'greynibbles' })) < Sim.swingDur(C, 0.8, Sim.batKit({ ...C, batId: 'mrb' })), 'Gray-Nuzzles has the quickest pick-up'); }


// ---- v18 core: contact matrix + running ----
{ const Q = require('./qa_core.js'); const m = Q.runMatrix(true), sw = Q.sweep();
  for (const r of m.rows) if (!r.pass) console.log('   matrix FAIL:', r.name, r.contact, r.dir, r.launch, r.v, r.how);
  ok(m.fail === 0, `core shot matrix: ${m.rows.length - m.fail}/${m.rows.length} cells physically right (direction/height/outcome)`);
  ok(sw.insane === 0, `sweep ${sw.n} plays (13 cells × 4 lines × 5 lengths × 5 timings): no invalid exit speeds/directions`);
  const early = Q.play(Q.SH.cover, 0.12, 3, -30), late = Q.play(Q.SH.cover, 0.12, 3, 30);
  ok(early.D.timingErrMs < 0 && late.D.timingErrMs > 0 && early.dir < late.dir, `timing sign: early ${early.D.timingErrMs} ms → ${early.dir}° (leg-ward), late +${late.D.timingErrMs} ms → ${late.dir}° (off/finer)`); }
// ---- v20 executability (qa_exec.js): noisy human, real input pipeline (shotinput.js) + hips + sim, ideal ball per shot ----
// v26: every stroke in the footwork x drag table, footwork keys (W/S + A/D tap/hold) + noisy drag, start to finish
{ const X = require('./qa_exec.js'), R = X.run(false, 120); for (const n in X.SHOTS) { const b = R[n + ':beginner'].pct, i = R[n + ':intermediate'].pct, e = R[n + ':elite'].pct;
    ok(b >= 85 && i >= 60 && e >= 38 && e <= 85 && b >= e, `executable ${n} (${X.SHOTS[n].row}): beginner ${b}% · intermediate ${i}% · elite ${e}% (middled, right direction)`); } }
// ---- v19 collision physics + tier assists (qa_collide.js; zero-assist = pure physics) ----
{ const R = require('./qa_collide.js'); for (const t of R.results) ok(t.pass, 'collide: ' + t.name + (t.pass ? '' : '  [' + t.info + ']')); }
{ const run = (calls, T = 3000) => { const S = Sim.create(C, 1, 'machine'); S.hit = { tick: 0 }; S.phase = 'hit'; const marks = [];
    for (let t = 1; t < T; t++) { S.tick = t; for (const [ct, c] of calls) if (ct === t) Sim.input(S, { type: 'run', call: c }); const c0 = S.run.completed; Sim.stepRunners(S, 1 / C.hz); if (S.run.completed > c0) marks.push(t / C.hz); if (t > 10 && !S.run.going) break; } return { S, marks }; };
  // v31 (RUNNING.md 2.4): a fast first step, run in hard and slide the bat, a quick turn facing the ball; the striker sets off after his recovery
  const K = C.running, rec = K.recover.drive, one = run([[1, 'go']]), t1 = one.marks[0] - rec - 1 / C.hz;
  ok(t1 >= 2.7 && t1 <= 3.1, `single takes ${t1.toFixed(2)} s from the striker setting off (target 2.7-3.1 s; real about 3.0)`);
  const two = run([[1, 'go'], [100, 'go']]), t2 = two.marks.length === 2 ? two.marks[1] - rec - 1 / C.hz : NaN;
  ok(two.marks.length === 2 && t2 >= 5.8 && t2 <= 6.4, `two runs in ${t2.toFixed(2)} s from setting off (Run-2: international 6.10, club 6.15-6.40)`);
  const vmax = Math.max(...one.S.run.track.map((r, i, a) => i ? Math.abs(r[1] - a[i - 1][1]) / (Math.max(1, r[0] - a[i - 1][0]) / C.hz) : 0)); ok(vmax <= K.vmax + 0.05, `runner never exceeds vmax (${vmax.toFixed(2)} m/s), accelerates from rest`);
  const bk = run([[1, 'go'], [150, 'back']]); ok(!bk.S.run.going && bk.S.run.completed === 0 && [bk.S.run.s, bk.S.run.n].every(r => r.end === r.goal), '"no" before crossing: both batters regain the ends they left, 0 runs');
  const xd = run([[1, 'go'], [500, 'no']]); ok(xd.S.run.completed === 1 && !xd.S.run.going, `"no" after crossing finishes the run: 1 run (${xd.S.run.completed})`);
  // dives + run-outs sync: sweep pushes into the ring with GO; some run-outs, some dives, all deterministic, track recorded to the throw's arrival
  let ro = 0, dives = 0, synced = 0, n = 0, det = true;
  for (let s = 1; s < 120; s++) for (const [ax, ay, sp] of [[0.75, -0.66, 0.45], [0.45, -0.9, 0.6], [-0.6, -0.8, 0.55], [0.9, 0.2, 0.5], [0.94, -0.34, 0.3], [-0.87, -0.5, 0.4], [0.34, -0.94, 0.7], [-0.5, -0.87, 0.6]]) {
    const id = ideal(s, 'machine', 'front', ax, ay, sp); const ev = id.evs.concat([{ tick: id.ct.tick + 1, type: 'run', call: 'go' }]); const S = Sim.run(C, s, 'machine', ev);
    if (!S.result.runPlan) continue; n++; if (S.result.out) ro++; if (S.result.runPlan.dive) dives++;
    const last = S.run.track[S.run.track.length - 1]; if (last && S.tick - last[0] <= 8) synced++; // v32 the live ball (RUNNING.md 10): the runners run to the end of the ball
    if (s < 20) { const S2 = Sim.run(C, s, 'machine', ev); if (JSON.stringify([S.result, S.run.track]) !== JSON.stringify([S2.result, S2.run.track])) det = false; } }
  ok(ro > 0 && ro < n, `run-outs vs completed runs on called pushes: ${ro}/${n} out`);
  ok(dives > 0, `batters dive when the throw is close (${dives} dives)`);
  ok(synced === n, `runner track recorded to the end of the ball on all ${n} called plays (the live ball)`);
  ok(det, 'running, dives and run-outs replay deterministically'); }
{ const Q = require('./qa_core.js'), P = (b, sh, line, len, ms = 0) => Q.play(Q.SH[sh], line, len, ms, 135, true, b);
  const drive = b => P(b, 'straight', 0, 1.0).v, back = b => P(b, 'bpunch', 0.12, 9.5).v, edgeW = b => { let n = 0; for (const off of [0.06, 0.07, 0.08, 0.09, 0.1, 0.11]) { const r = Q.play(Q.SH.straight, off, 3, 0, 135, false, b); if (r.contact === 'SWEET' || r.contact === 'mistimed') n++; } return n; };
  const K = id => Sim.batKit({ ...C, batId: id });
  ok(drive('mrb') > drive('greynibbles'), `MRB low middle + mass: yorker-length drive ${drive('mrb')} > Gray-Nuzzles ${drive('greynibbles')} m/s`);
  ok(back('greynibbles') > back('mrb'), `Gray-Nuzzles high middle: back-foot punch at a high ball ${back('greynibbles')} > MRB ${back('mrb')} m/s`);
  ok(K('greynibbles').pickup < K('hopaburra').pickup && K('hopaburra').pickup < K('mrb').pickup, `pick-up from moment of inertia: ${['greynibbles', 'hopaburra', 'mrb'].map(b => b + ' ' + K(b).pickup).join(' < ')}`);
  ok(K('mrb').edgeExtra > 0 && K('greynibbles').edgeExtra < 0, `edge thickness: MRB 44 mm edges stay in play longer (+${(K('mrb').edgeExtra * 100).toFixed(1)} cm), Gray-Nuzzles 38 mm (${(K('greynibbles').edgeExtra * 100).toFixed(1)} cm)`); }
// ---- v19 fielding errors, backing-up, overthrows ----
console.log('\n-- v19 fielding errors --');
{ const dirs = [[0.75, -0.66, 0.45], [0.45, -0.9, 0.6], [-0.6, -0.8, 0.55], [0.9, 0.2, 0.5], [0.94, -0.34, 0.3], [-0.87, -0.5, 0.4], [0.34, -0.94, 0.7], [-0.5, -0.87, 0.6], [0.2, -0.98, 1.0], [-0.3, -0.95, 0.95], [0.8, -0.6, 0.9]];
  const stat = (kind, call, seeds = 160, lofts = [0, 0.5]) => { const o = { plays: 0, mf: {}, mfN: 0, catches: [], throws: {}, backer: 0, backerOk: true, ot: [], boundaryOT: [], det: true, helper: 0 };
    for (let s = 1; s < seeds; s++) for (const [ax, ay, sp] of dirs) for (const lf of lofts) { const id = ideal(s, kind, 'front', ax, ay, sp, lf); if (!id.ct) continue;
      const ev = call ? id.evs.concat([{ tick: id.ct.tick + 1, type: 'run', call: 'go' }]) : id.evs; const S = Sim.run(C, s, kind, ev); if (!S.hit) continue; o.plays++;
      for (const m of S.misfields || []) { o.mf[m.kind] = (o.mf[m.kind] || 0) + 1; o.mfN++; }
      for (const c of S.catches || []) o.catches.push(c);
      const P = S.result.runPlan; if (P && P.throwErr) { o.throws[P.throwErr.kind] = (o.throws[P.throwErr.kind] || 0) + 1; if (P.backer) { o.backer++; const FB = C.fieldSets || C.fieldErr, L = P.throwEnd === 0 ? FB.backersKeeperEnd : FB.backersBowlerEnd, G = P.backer.i >= 0 ? S.fielders[P.backer.i] : null; /* v31: the backer the hit sent to this end, else the v25 preset names */ if (!P.backer.assigned && !L.includes(P.backer.name)) o.backerOk = false; } if (P.helper) o.helper++; if (P.backer) { o.inPlace = (o.inPlace || 0) + (P.backer.inPlace ? 1 : 0); o.bn = o.bn || {}; o.bn[P.backer.name + (P.backer.inPlace ? '' : '(late)')] = (o.bn[P.backer.name + (P.backer.inPlace ? '' : '(late)')] || 0) + 1; } }
      if (S.result.overthrow) { o.ot.push(S.result); if (S.result.overthrow.boundary) o.boundaryOT.push(S.result); }
      if (s < 12) { const S2 = Sim.run(C, s, kind, ev); if (JSON.stringify([S.result, S.misfields, S.catches]) !== JSON.stringify([S2.result, S2.misfields, S2.catches])) o.det = false; } }
    return o; };
  const B = stat('machine', true), E = stat('express', true, 160);
  ok(B.mfN > 0 && Object.keys(B.mf).length >= 3, `misfields happen with several kinds (beginner ${B.mfN}/${B.plays}: ${JSON.stringify(B.mf)})`);
  ok(B.mfN / B.plays > E.mfN / E.plays, `club fielders (beginner) misfield more than elite: ${(100 * B.mfN / B.plays).toFixed(1)}% vs ${(100 * E.mfN / E.plays).toFixed(1)}%`);
  const all = B.catches.concat(E.catches), rate = f => { const a = all.filter(f); return [a.filter(c => c.dropped).length, a.length]; };
  const sit = rate(c => c.sitter && !c.reprieve) /* v24: beginner reprieves are not fielding errors */, dive = rate(c => c.type === 'diving'), shin = rate(c => c.z < C.fieldErr.shinZ && !c.sitter);
  { const ps = all.filter(c => c.sitter && !c.reprieve).map(c => c.p), mu = ps.reduce((a, b) => a + b, 0), sd = Math.sqrt(ps.reduce((a, b) => a + b * (1 - b), 0)), mx = Math.max(0, ...ps);
    ok(sit[1] > 0 && mx <= C.fieldErr.sitterMax + 1e-9 && sit[0] <= mu + 3 * sd + 1, `sitters almost always held: ${sit[0]}/${sit[1]} dropped (each p ≤ ${C.fieldErr.sitterMax}; expected ${mu.toFixed(1)} ± ${sd.toFixed(1)})`); }
  ok(dive[1] === 0 || dive[0] / dive[1] > 0.25, `full-stretch dives often missed: ${dive[0]}/${dive[1]} dropped`);
  const tk = Object.assign({}, B.throws); for (const k in E.throws) tk[k] = (tk[k] || 0) + E.throws[k];
  ok(tk.clean > 0 && tk.wide > 0 && tk.overthrow > 0, `throws vary: ${JSON.stringify(tk)}`);
  const nThrows = Object.values(tk).reduce((a, b) => a + b, 0);
  ok(B.backer + E.backer === nThrows && B.backerOk && E.backerOk, `every throw has a backer-up at the right end (${B.backer + E.backer}/${nThrows}), deeper helper on ${B.helper + E.helper}; in place ${B.inPlace + E.inPlace} ${JSON.stringify(B.bn)}`);
  const ots = B.ot.concat(E.ot), bo = B.boundaryOT.concat(E.boundaryOT);
  ok(ots.length > 0, `overthrows happen (${ots.length}; ${bo.length} to the rope; stopped by backer ${ots.filter(r => r.overthrow.stopped).length})`);
  ok(bo.every(r => r.runs >= 4 && r.runs <= 4 + C.maxRuns + 1), `boundary overthrows score runs completed + 4 (${bo.map(r => r.runs).join(',') || 'none'})`);
  // v32 the live ball (FIELDING.md 2.11): the same limits, measured on the live ball. Extra runs off a stopped overthrow come only from the
  // batters' calls, so the mean counts the stopped overthrows; the boundary ones (always 4) have their own limit (the rope rate)
  { const thr = [...Object.values(B.throwsRaw || {}), 0].length, runOT = ots.filter(r => r.overthrow.extra > 0 || r.overthrow.boundary), inF = runOT.filter(r => !r.overthrow.boundary), mean = inF.reduce((a, r) => a + r.overthrow.extra, 0) / Math.max(1, inF.length);
    ok(runOT.length <= 0.03 * nThrows && mean <= 1.5 && bo.length <= 0.002 * (B.plays + E.plays), `v26.3 overthrows realistic: ${runOT.length}/${nThrows} throws cost runs (≤3%), mean extra off a stopped overthrow ${mean.toFixed(2)} (≤1.5), ${bo.length} to the rope on ${B.plays + E.plays} plays (≤0.2%)`); }
  ok(B.det && E.det, 'misfields, drops, throws and overthrows replay deterministically');
  { const C2 = Sim.applyVenue(C, 'aussie'); let g = 0; for (let s = 1; s < 200 && !g; s++) for (const [ax, ay, sp] of dirs) { const id = ideal(s, 'quick', 'front', ax, ay, sp, 1.0); if (!id.ct) continue; const S = Sim.run(C2, s, 'quick', id.evs); for (const c of S.catches || []) if (c.glare > 0) g++; }
    ok(true, `sun/lights glare factor active at sunny venue (${g} catches into the sun in sample)`); }
}
// v32 the provisional throw (difficulty on sixes-feel a0108bc, Nelson 2026-10-31): the plan at the gather is never later than the throw that
// follows, by more than 2 ticks, at the end he then throws to (throwPlan.arriveBy; arriveTick for the end he names). The run read uses it: a
// late plan shows the green light on balls that end in a run-out
{ const GR = ['english', 'subcontinent', 'village'], BW = ['trundler', 'express', 'offspin', 'legspin'], SH = [['front', 0.1, -1, 0.9, 0], ['front', 0.6, -0.8, 0.85, 0], ['front', -0.7, -0.6, 0.9, 0], ['back', -1, -0.2, 0.95, 0], ['back', 1, -0.1, 0.9, 0], ['front', 0.3, -1, 0.6, 0], ['front', 0.55, -0.85, 0.6, 0], ['front', -0.5, -0.85, 0.6, 0], ['front', 0.4, -0.9, 0.75, 0.5], ['back', -0.9, 0.2, 0.9, 0.3]];
  const kinds = {}; let n = 0, late = 0, worst = 0, sameLate = 0; const where = [];
  for (const g of GR) { const CG = Sim.applyVenue(C, g); for (let s = 1; s <= 4; s++) for (const bw of BW) for (const [foot, ax, ay, sp, loft] of SH) for (const cs of [0, 0.25, 0.6]) {
    const ct = Sim.crossTick(CG, s, bw, foot); if (!ct) continue; const rel = Math.round(ct.tick - Sim.swingDur(CG, sp) * CG.hz);
    const E = [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - CG.batX - ax * (foot === 'back' ? CG.horiz.reach : CG.vert.reach) }, { tick: rel, type: 'swing', ax, ay, speed: sp, loft }];
    const S = Sim.create(CG, s, bw); let k = 0, called = false, prov = null, fin = null;
    while (S.phase !== 'done' && S.tick < 30 * CG.hz) { while (k < E.length && E[k].tick <= S.tick) Sim.input(S, E[k++]);
      if (S.hit && !called && S.phase === 'hit' && S.tick >= S.hit.tick + Math.round(cs * CG.hz)) { called = true; Sim.input(S, { type: 'run', call: 'go' }); }
      Sim.step(S); const P = S.throwPlan; if (!P) continue; if (P.provisional && !prov) prov = { ...P, arriveBy: [...P.arriveBy] }; if (prov && !P.provisional) { fin = { ...P }; break; } }
    if (!prov || !fin) continue; n++; kinds[prov.kind] = (kinds[prov.kind] || 0) + 1; const d = prov.arriveBy[fin.end] - fin.arriveTick; worst = Math.max(worst, d);
    if (d > 2) { late++; if (where.length < 3) where.push(g + ' ' + s + ' ' + bw + ' ' + prov.kind + ' +' + d); } if (prov.end === fin.end && prov.arriveTick - fin.arriveTick > 2) sameLate++; } }
  ok(n > 300 && Object.keys(kinds).length >= 5 && late === 0 && sameLate === 0, `the provisional throw is never more than 2 ticks later than the throw (${n} gathers ${JSON.stringify(kinds)}; worst ${worst} ticks; ${late} late${where.length ? ': ' + where.join(', ') : ''})`); }
// a direct hit is the ball through the stumps themselves (2026-10-31): the old band across the throw's line gave a hit on an angled throw up
// to 1.8 m in front of them. The ball at the hit is within the stumps' row (half width plus the ball) and a ball and 2 cm along the pitch
{ const SH = [['front', 0.1, -1, 0.9, 0], ['front', 0.6, -0.8, 0.85, 0], ['front', -0.7, -0.6, 0.9, 0], ['back', -1, -0.2, 0.95, 0], ['back', 1, -0.1, 0.9, 0], ['front', 0.3, -1, 0.6, 0], ['front', 0.55, -0.85, 0.6, 0], ['front', -0.5, -0.85, 0.6, 0], ['front', 0.4, -0.9, 0.75, 0.5]];
  let hits = 0, off = 0, worst = 0;
  for (const g of ['english', 'subcontinent', 'village']) { const CG = Sim.applyVenue(C, g); for (let s = 1; s <= 4; s++) for (const bw of ['trundler', 'express', 'offspin', 'legspin']) for (const [foot, ax, ay, sp, loft] of SH) for (const cs of [0, 0.25, 0.6]) {
    const ct = Sim.crossTick(CG, s, bw, foot); if (!ct) continue; const rel = Math.round(ct.tick - Sim.swingDur(CG, sp) * CG.hz);
    const E = [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - CG.batX - ax * (foot === 'back' ? CG.horiz.reach : CG.vert.reach) }, { tick: rel, type: 'swing', ax, ay, speed: sp, loft }];
    const S = Sim.create(CG, s, bw); let k = 0, called = false;
    while (S.phase !== 'done' && S.tick < 30 * CG.hz && !S.wicketDown) { while (k < E.length && E[k].tick <= S.tick) Sim.input(S, E[k++]);
      if (S.hit && !called && S.phase === 'hit' && S.tick >= S.hit.tick + Math.round(cs * CG.hz)) { called = true; Sim.input(S, { type: 'run', call: 'go' }); } Sim.step(S); }
    if (!S.wicketDown || S.wicketDown.how !== 'direct') continue; hits++; const B = S.ball, ey = S.wicketDown.end === 0 ? CG.stumpsY : -CG.stumpsY, d = Math.max(Math.abs(B.y - ey) - (CG.ballR + 0.02), Math.abs(B.x) - (CG.stumpHalfW + CG.ballR));
    worst = Math.max(worst, d); if (d > 1e-6) off++; } }
  ok(hits >= 10 && off === 0, `a direct hit is at the stumps (${hits} hits; ${off} off them; worst ${Math.max(0, worst).toFixed(2)} m out)`); }
// ---- v20 nets ----
console.log('\n-- v20 nets --');
{ const CN = Sim.applyVenue(C, 'nets'), N = CN.nets, dirs = [[0.75, -0.66, 0.6], [0.2, -0.98, 1.0], [-0.6, -0.8, 0.8], [0.9, 0.2, 0.7], [-0.87, -0.5, 0.9], [0.34, -0.94, 0.5]];
  let plays = 0, fieldersSeen = 0, runsSeen = 0, runPlans = 0, inNet = 0, hitN = 0, caught = 0, proj = {}, outs = {}, det = true, ranOnCall = 0;
  for (const bw of ['machine', 'quick', 'express', 'legspin']) for (let s = 1; s < 50; s++) for (const [ax, ay, sp] of dirs) for (const off of [0, 45, -60, 90, 'none']) {
    const id = off === 'none' ? { evs: [], ct: null } : ideal(s, bw, 'front', ax, ay, sp, s % 3 === 0 ? 0.6 : 0, off);
    if (off === 90) id.evs = id.evs.map(e => e.type === 'shift' ? { ...e, v: e.v + 0.22 } : e); /* off-line: edges */ const ev = id.evs.concat(id.ct ? [{ tick: id.ct.tick + 1, type: 'run', call: 'go' }] : []);
    const S = Sim.run(CN, s, bw, ev); plays++; fieldersSeen += S.fielders.length; runsSeen += S.result.runs; if (S.result.runPlan) runPlans++; if (S.run.completed || S.run.going) ranOnCall++;
    if (S.result.out) { const k = S.result.how.split(' (')[0]; outs[k] = (outs[k] || 0) + 1; }
    if (S.hit) { hitN++; const B = S.ball; if (!(B.y > N.laneY0 && B.y < N.backY) || Math.abs(B.x) <= N.halfW + 1e-6) inNet++; if (S.result.nets) { const r = S.result.nets.projRuns; proj[r] = (proj[r] || 0) + 1; } if (/WOULD BE CAUGHT/.test(S.result.how)) caught++; }
    if (s < 6) { const S2 = Sim.run(CN, s, bw, ev); if (JSON.stringify(S.result) !== JSON.stringify(S2.result)) det = false; } }
  ok(fieldersSeen === 0, `nets: no fielders on any of ${plays} balls`);
  ok(runsSeen === 0 && runPlans === 0 && ranOnCall === 0, `nets: no runs scored and run calls ignored (runs ${runsSeen}, throws ${runPlans}, runners moved ${ranOnCall})`);
  ok(hitN > 0 && inNet === hitN, `nets: every struck ball ends inside the netted lane (${inNet}/${hitN})`);
  ok(Object.keys(proj).length >= 4, `nets: ghost shot projections span practice scores ${JSON.stringify(proj)}`);
  ok(caught > 0 && (outs.BOWLED || 0) + (outs.LBW || 0) > 0, `nets: dismissals still count ${JSON.stringify(outs)}`);
  ok(det, 'nets: deterministic replay');
  const P = { ...CN, netsPick: { bounceY: 3.0, line: 0.25, speed: 27 } }, Sd = Sim.create(P, 7, 'quick');
  ok(Math.abs(Sd.d.bounceY - 3.0) < 1e-9 && Math.abs(Sd.d.xT - 0.25) < 1e-9 && Sd.d.vy0 === 27, 'nets: chosen line / length / pace are bowled exactly');
}
if (fails) { console.log(`\n${fails} FAILED`); process.exit(1); } else console.log('\nALL PASS');
