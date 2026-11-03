// Fielding visual planner (pure JS, no three). READ-ONLY w.r.t. the sim: it clones the state after contact and runs the
// deterministic sim ahead to learn the outcome (who fields/catches, where, when), so the renderer can start a dive or slide
// *before* the sim's finishing tick. Outcomes are never changed here — sim.js stays the single source of truth.
export function cloneS(S) {
  return { ...S, ball: { ...S.ball }, bat: { ...S.bat }, hit: S.hit && { ...S.hit }, fielders: S.fielders.map(f => ({ ...f })), debug: { ...S.debug }, trail: [], result: S.result,
    bowler: S.bowler && { ...S.bowler }, field: S.field && JSON.parse(JSON.stringify(S.field)), throwPlan: S.throwPlan && { ...S.throwPlan }, // v31: the sim bodies and the live ball's state are the look-ahead's own
    run: S.run && JSON.parse(JSON.stringify(S.run)) }; // the runners move in the look-ahead (a run called): their own copy, never the live one
}
const RETURN_PACE = 0.55; // a return with no run on: this share of the throw speed
// The look ahead in steps (2026-10-31, the phone's long tasks): planJob copies the state, planRun steps the copy at most `budget` steps
// a call (true when it is at the ball's end), planBall makes the plan from it. Spread over frames it is the same plan as in one go: the
// copy is the state at planJob and has nothing of its own in common with the live state (a deep copy, as the sim's own look ahead)
export function planJob(S, fromSwing = false) { let T; const O = { ...S, C: null, trail: [], _gather: undefined };
  try { T = structuredClone(O); } catch (e) { T = cloneS(S); } T.C = S.C; return { T, track: [], ftrack: [], n: 0, cap: fromSwing ? Infinity : null, fp: fromSwing ? {} : null }; }
export function planRun(Sim, J, budget = Infinity, toTick = Infinity) { const T = J.T; let b = 0;
  while (T.phase !== 'done' && J.n < (J.cap ?? 25 * T.C.hz) && T.tick < toTick) { if (b++ >= budget) return false; Sim.step(T); J.n++; if (T.tick % 4 === 0 || T.phase === 'done') { J.track.push([T.tick, T.ball.x, T.ball.y, T.ball.z, T.ball.vx, T.ball.vy, T.ball.vz]); J.ftrack.push([T.tick, T.fielders.map(f => [f.x, f.y])]); }
    if (J.fp && T.hit && T.tick <= T.hit.tick + 64) J.fp[T.tick] = fpOf(T); }
  return T.phase === 'done' || J.n >= (J.cap ?? 25 * T.C.hz); }
// (2026-11-03) the look ahead begun at the swing (planJob(S, true)), stepped over the delivery's frames, so the plan is ready on the frame
// of the hit at no cost there: it is used when its copy has the hit frame's state at the same tick (no input came after the swing), and
// from then on it is the plan a look ahead from the hit frame gives (its samples from that tick on, its 25 s from there)
const fpOf = T => JSON.stringify([T.tick, T.phase, T.ball, T.hit, T.fielders.map(f => [f.x, f.y, f.h, f.spd]), T.run ? [T.run.going, T.run.intent, T.run.completed, T.run.called] : 0]);
export function planAdopt(Sim, J, S) { if (!J || !J.fp) return null; planRun(Sim, J, Infinity, S.tick); if (J.T.tick < S.tick || J.fp[S.tick] !== fpOf(S)) return null;
  J.track = J.track.filter(q => q[0] > S.tick); J.ftrack = J.ftrack.filter(q => q[0] > S.tick); J.n = J.T.tick - S.tick; J.cap = null; J.fp = null; return J; }
// Run ahead from a post-contact state. Returns the plan used by the fielder animator (from a finished planJob, or in one go).
export function planBall(Sim, S, J = null) {
  if (!J) { J = { T: cloneS(S), track: [], ftrack: [], n: 0 }; planRun(Sim, J); }
  const C = S.C, T = J.T, track = J.track, ftrack = J.ftrack;
  const r = T.result || { how: 'dead', runs: 0 }, B = T.ball;
  const m = /CAUGHT \((.+)\)|fielded by (.+)|overthrow.*\((.+)\)|RUN OUT \((.+)\)/i.exec(r.how); const name = m && (m[1] || m[2] || m[3] || m[4]); // a run-out names the thrower too
  let actor = name ? T.fielders.findIndex(f => f.n === name) : -1;
  const plan = { finishTick: T.run && T.run.gatherTick != null ? T.run.gatherTick : T.tick /* v31: the gather (the ball stays live after it) */, hitTick: S.hit ? S.hit.tick : T.tick, result: r, actor, kind: 'none', side: 1, ball: [B.x, B.y, B.z], ballV: [B.vx, B.vy, B.vz], track, ftrack, chasers: T.fielders.map(f => f.chase), roles: T.fielders.map(f => f.role), drop: T.drop || null };
  // v19: misfields (sim-decided) and the throw's backer-up / deeper helper / overthrow, for the animator
  // v29 an edge (Nelson 2026-10-25): its thickness and side, and each close fielder or the keeper it passes in the air within 3 m and not
  // caught by him (he flinches, then hands on his head: fielders.js); the events 'edge' and 'edgePast' (schedule) cue the sound and the camera
  if (S.debug && S.debug.contact === 'EDGE') { const near = [], hz = C.hz, caughtIt = /CAUGHT/.test(r.how); // a caught nick: the others celebrate, nobody groans
    T.fielders.forEach((f, i) => { if (!(i === 0 || f.close) || i === actor) return; let best = null; // not the one who takes it
      for (const q of track) { if (q[3] < 0.1) continue; const d = Math.hypot(q[1] - f.x0, q[2] - f.y0); if (!best || d < best.d) best = { d, t: q[0] / hz }; }
      if (best && best.d < 3 && !caughtIt) near.push({ i, t: best.t, d: +best.d.toFixed(2) }); });
    plan.edge = { thin: S.debug.edgeThin ?? 0, side: S.debug.edgeSide || null, near }; }
  plan.misfields = T.misfields || []; if (r.runPlan) { plan.backer = r.runPlan.backer || null; plan.helper = r.runPlan.helper || null; plan.throwErr = r.runPlan.throwErr || null; } plan.overthrow = r.overthrow || null;
  // v32 the live ball (FIELDING.md 2.6): the gatherer acts at the gather (not at the ball's end); the throw, the take and the wicket are
  // the sim's own ticks; the drawn ball is the sim's ball once it is thrown
  const RP = r.runPlan; if (RP && RP.live) { plan.live = true; plan.gatherTick = RP.gatherTick; plan.released = RP.throws > 0; Object.assign(plan, { releaseTick: RP.releaseTick, arriveTick: RP.arriveTick, takeTick: RP.takeTick, breakTick: RP.breakTick, collector: RP.collector, heldBy: RP.heldBy, wicketDown: RP.wicketDown || null });
    const g = T.fielders.findIndex(f => f.n === RP.fielder); if (g >= 0) actor = plan.actor = g; if (RP.from) plan.ball = [RP.from[0], RP.from[1], 0.1]; }
  const F = actor >= 0 ? T.fielders[actor] : null;
  // fielder's run direction just before the finish (for "lateral" = across the run)
  const runDir = i => { const a = ftrack[Math.max(0, ftrack.length - 8)][1][i], b = ftrack[ftrack.length - 1][1][i]; let dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 0.05) { dx = B.x - b[0]; dy = B.y - b[1]; l = Math.hypot(dx, dy) || 1; } return [dx / l, dy / l]; };
  const vh = Math.hypot(B.vx, B.vy), Fp = F && plan.live && RP.from ? { x: RP.from[0], y: RP.from[1] } : F, dist0 = F ? Math.hypot(Fp.x, Fp.y) : 0;
  if (F) {
    const [ux, uy] = runDir(actor), ox = (plan.live ? plan.ball[0] : B.x) - Fp.x, oy = (plan.live ? plan.ball[1] : B.y) - Fp.y, lat = ox * uy - oy * ux; // + = ball to the fielder's right (sim coords, z up)
    plan.side = lat >= 0 ? 1 : -1; plan.lat = lat; plan.off = Math.hypot(ox, oy); plan.face = [ux, uy];
    const caught = /CAUGHT/.test(r.how);
    // v13: the sim decides the catch type (standing / running / diving / high / boundary / keeper)
    const CT = { keeper: 'keeperCatch', diving: 'diveCatch', running: 'runCatch', high: 'highCatch', boundary: 'boundaryCatch', standing: 'catch' };
    if (caught) plan.kind = r.catchType ? CT[r.catchType] || 'catch' : (Math.abs(lat) > 0.75 || B.z < 0.45) && actor > 1 ? 'diveCatch' : (actor === 0 ? 'keeperCatch' : 'catch');
    else if (r.gather) { // v31 the sim picks the gather (FIELDING.md 2.4) and its release time; the drawn clip keeps to that time
      const g = r.gather.kind; plan.gather = g; plan.releaseS = r.gather.releaseS;
      plan.kind = g === 'dive' ? 'diveStop' : g === 'slide' ? 'slideStop' : g === 'keeper' && !(r.runPlan && r.runPlan.throwEnd === 1) ? 'keeperTake' : 'pickup'; }
    else if (dist0 > C.boundaryR - 9) plan.kind = 'slideStop';
    else if ((vh > 9 && Math.abs(lat) > 0.45) || (vh > 14 && Math.abs(lat) > 0.3)) plan.kind = 'diveStop';
    else plan.kind = actor === 0 && !(r.runPlan && r.runPlan.throwEnd === 1) ? 'keeperTake' : 'pickup'; // the keeper throws when the chance is at the bowler's end
    const toKeeper = Math.hypot(Fp.x, Fp.y - C.stumpsY) <= Math.hypot(Fp.x, Fp.y + C.stumpsY) + 6; // throw to the striker's end unless much closer to the bowler's
    plan.throwTo = (r.runPlan ? r.runPlan.throwEnd === 0 : toKeeper) ? [0, C.stumpsY - 0.4] : [0, -C.stumpsY + 0.4]; // v18: the sim picks the end in most danger
    // a shy at the stumps only on the sim's run-out chance (its throwErr.target 'stumps', a run-out, an overthrow); otherwise a return to
    // the keeper's or the bowler's gloves (Nelson 2026-10-24: "not every fielding action needs to throw at the stumps, only ones where
    // there might be a run"). With the batters running the return keeps the sim's throw speed (its timing); with no run on it is a calm lob
    plan.shy = !caught && !!((r.runPlan && r.runPlan.throwErr && r.runPlan.throwErr.target === 'stumps') || /^RUN OUT/.test(r.how) || r.overthrow);
    if (!plan.shy) plan.throwTo = plan.throwTo[1] > 0 ? [0.35, C.stumpsY + 0.7] : [0.35, -C.stumpsY - 0.7];
    else { // a shy goes to the stumps line where the sim passes it (its throw error), at the stumps for a run-out (a direct hit), and on
      // past them (Nelson 2026-10-24: "the ball should either hit the wickets, or go past it ... right now it stops at the wicket")
      const endY = plan.throwTo[1] > 0 ? C.stumpsY : -C.stumpsY, dx = 0.1 - Fp.x, dy = endY - Fp.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      plan.hit = plan.live ? !!(plan.wicketDown && plan.wicketDown.how === 'direct') : /^RUN OUT/.test(r.how); /* v32: a direct hit only */ const off = plan.hit ? 0 : ((plan.throwErr && plan.throwErr.off) || 0);
      plan.throwTo = [0.1 - uy * off, endY + ux * off]; plan.shyZ = plan.hit ? 0.4 : 0.75; }
    plan.throwSpeed = plan.shy || r.runPlan ? C.throwSpeed : C.throwSpeed * RETURN_PACE;
  } else if (/FOUR/.test(r.how)) {
    // closest fielder to where the ball crossed the rope: chase + desperate slide that just misses
    let best = -1, bd = 1e9; T.fielders.forEach((f, i) => { const d = Math.hypot(f.x - B.x, f.y - B.y); if (d < bd) { bd = d; best = i; } });
    if (bd < 14) { plan.kind = 'slideMiss'; plan.actor = best; const f = T.fielders[best]; const [ux, uy] = runDir(best); const lat = (B.x - f.x) * uy - (B.y - f.y) * ux; plan.side = lat >= 0 ? 1 : -1; plan.lat = lat; }
  } else if (/SIX/.test(r.how)) plan.kind = 'six';
  return plan;
}
// visual "backing up" targets for non-chasing fielders (sim coords). Keeper to the stumps, the nearest ring fielder backs up the
// keeper, a straight fielder covers the bowler's stumps, the rest walk in a few steps toward the ball and watch.
export function supportTargets(C, S, plan) {
  // v13: the sim owns every post-contact position (keeper to stumps, small ring adjustments, one backup); the renderer just follows them
  if (!S.hit) return S.fielders.map(() => null);
  return S.fielders.map(f => (f.chase ? null : f.role === 'stumps' && S.phase === 'done' ? [f.tx, f.ty] : [f.x, f.y])); // the keeper goes on to his stumps after the gather (the sim stops at it), so a throw has him there
}
