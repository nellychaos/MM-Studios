// Scout Sixes: the batters running between the wickets, drawn from the sim's live runner state (sim.js v31, RUNNING.md 2.4 to 2.9).
// One director for both batters. Each frame it says where he is (the sim's p on his running line), which way he faces, and the clip and
// its time, with the clip's key event on the sim's tick (the Scout clips-feel batch, 2026-10-30):
//   run_start_bat  'push' on the tick he sets off from a stand (the striker after his stroke, the non-striker from his set);
//   run_turn_L/_R  'over' (the bat slid over the line) on the tick the sim puts him in before a turn; 'pushoff' as the sim's turn ends;
//   turn_watch_L/_R 'over' on that tick when he turns and watches, then 'set' and the watch loop;
//   run_in_finish  'over' on that tick when he runs through (the last run) or gets back after a "no";
//   sent_back_L/_R 'plant' on the tick the sim stops him mid pitch after a "no"; 'pushoff' as its turn ends;
//   dive_bat       'launch' on the sim's dive tick (its 'over', 0.27 s later, is where the sim's reach reaches 1.80 m).
// The turns face the ball: _L when the ball is on his left (root yaw +180), _R on his right. The run is sprint_bat / run_bat for the speed
// (rig.js runCycle). Sim seconds throughout (slow motion slows the feet too). Reads S; never writes it.
import { hasClip, clipLen, rigMeta } from './rig.js';

const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const evT = (clip, e, d) => (((rigMeta().clips[clip] || {}).events || {})[e] || { time: d }).time;
const LANE_M = 3; // he eases onto his running line over the first 3 m
// the frame each arrival clip has the bat's toe lowest and over the line (measured in the game, 2026-10-30): the turns and the watch at
// frames 9 to 10 (their bat_down), run_in_finish at 8 to 11; the sim puts him in on that frame's tick
const TOE_KEY = { run_turn_L: 0.317, run_turn_R: 0.317, turn_watch_L: 0.317, turn_watch_R: 0.317, run_in_finish: 0.3 };
const TURN_RATE = 7; // rad/s: the drawn heading outside a clip that turns him
const CALL_W = 3; // the call layer's weight over the run (three slerps it in at 3 / 4 on the upper body)
const TURN_YAW = { run_turn_L: 1, run_turn_R: -1, turn_watch_L: 1, turn_watch_R: -1, sent_back_L: 1, sent_back_R: -1, run_turn: 1 }; // the clip's own spin, half turns

// mem: this batter's own memory (one object per batter, kept by the caller). who: 's' or 'n'. x0: his own spot across the pitch before the
// run. tSim: sim seconds of the drawn frame. markP: after the ball, where he walks back to (p), or null. Returns { x, y (sim), heading (three
// yaw: +PI/2 runs to the bowler's end), clip, time, fade, speed, loco, accel, stand, layer, clipYaw } or null before the striker sets off.
export function runnerFrame(mem, S, C, who, rig, x0, tSim, dt, markP = null) {
  const R = S.run, r = who === 's' ? R.s : R.n, K = C.running, cy = C.stumpsY - (C.crease || 1.22), L = R.L;
  if (mem.S !== S) Object.assign(mem, { S, p0: r.p, laneK: 0, clip: null, kind: null, ct: 0, heading: who === 's' ? Math.PI / 2 : -Math.PI / 2, hd: null, lastP: r.p, lastT: tSim, body: Math.abs(r.v || 0),
    endV: 0, endT: null, endP: null, wp: null, keyHit: false, keyT: 0, go: false, cut: false, started: false, watch: false, calls: 0, call: null });
  if (r.start == null && who === 's') return null;
  const done = S.phase === 'done', d = r.goal === 1 ? 1 : -1, line = r.goal === 1 ? L : 0, st = r.state;
  // where: the sim's p, carried on with the last speed (decaying) after a boundary or a run-out ends the ball mid-run
  let p = r.p; if (done) { if (mem.endT == null) { mem.endT = tSim; mem.endP = r.p; mem.endV = r.v; } const te = Math.min(tSim - mem.endT, Math.abs(mem.endV) / K.throughDecel || 0); p = mem.endP + Math.sign(mem.endV) * (Math.abs(mem.endV) * te - 0.5 * K.throughDecel * te * te); }
  if (!(done && !R.going && markP != null)) mem.laneK = Math.max(mem.laneK, r.start == null ? 0 : smooth(Math.abs(p - mem.p0) / LANE_M));
  const lane = who === 's' ? K.laneS : K.laneN, x = x0 + (lane - x0) * mem.laneK, y = cy - p;
  if (tSim > mem.lastT) { const raw = Math.abs(p - mem.lastP) / (tSim - mem.lastT); mem.body += (raw - mem.body) * Math.min(1, (tSim - mem.lastT) / 0.08); mem.lastT = tSim; mem.lastP = p; }
  const v = done ? 0 : r.v, out = { x, y, heading: mem.heading, clip: null, time: null, fade: undefined, speed: mem.body, loco: false, stand: false, layer: callLayer(mem, S, who, tSim) };
  const has = n => hasClip(rig, n), ev = evT;
  const ballLeft = () => { const bx = S.ball ? S.ball.x : 0, by = S.ball ? S.ball.y : 0, hx = Math.cos(mem.heading), hy = Math.sin(mem.heading), dx = bx - x, dy = -(by - y); return hx * dy - hy * dx >= 0; }; // the ball on his left (three: z up)
  const play = (clip, t) => { out.clip = clip; out.time = Math.min(t, clipLen(rig, clip) - 0.01); const yw = TURN_YAW[clip];
    if (yw) { const a = ev(clip, 'turn', ev(clip, 'plant', 0.45)), b = ev(clip, 'pushoff', ev(clip, 'set', 0.75)); out.clipYaw = yw * Math.PI * smooth((out.time - a) / Math.max(0.05, b - a)); } // the clip's own spin so far
    mem.hd = mem.heading; if (mem.cut && !mem.clip0) { out.fade = 1; mem.cut = false; } mem.clip0 = false; return out; }; // right after a turn clip: a cut (a blend would sweep the hips through its 180 degrees)
  const endClip = flip => { mem.clip = null; if (flip) { mem.heading = -mem.heading; mem.hd = mem.heading; out.heading = mem.heading; mem.cut = true; } }; // a turn clip's last frame faces the other way
  // 1) a clip under way plays on its own clock, its key event pinned to the sim's tick
  if (mem.clip) { const c = mem.clip, kind = mem.kind;
    if (kind === 'in') { // turn, watch or run in: 'over' on the tick the sim puts him in
      const key = TOE_KEY[c] ?? ev(c, 'over', 0.4), arrived = (mem.inEnd === -1 ? r.safe === r.goal : r.end !== mem.inEnd) || mem.keyHit;
      if (!arrived && !done) { const reach = /^run_in/.test(c) ? (K.throughReach ?? K.groundReach) : K.groundReach, tIn = Math.max(dt, ((line - d * reach - p) * d) / Math.max(0.8, Math.abs(v))); mem.ct += dt * Math.max(0.5, Math.min(2.5, (key - mem.ct) / tIn)); mem.ct = Math.min(mem.ct, key - 1e-3); }
      else { if (!mem.keyHit) { mem.keyHit = true; mem.ct = Math.max(mem.ct, key); mem.keyT = tSim; }
        if (/^run_turn/.test(c)) { const push = ev(c, 'pushoff', 0.767); mem.ct += dt * (mem.ct < push ? (push - key) / Math.max(0.1, K.turnS) : 1); if (mem.ct >= clipLen(rig, c) - 0.01) endClip(true); }
        else if (/^turn_watch/.test(c)) { mem.ct += dt; if (mem.ct >= clipLen(rig, c) - 0.01) { endClip(true); mem.watch = true; } }
        else { mem.ct += dt; if (mem.ct >= clipLen(rig, c) - 0.01 || (mem.body < 0.6 && mem.ct > key + 0.4)) endClip(false); } } }
    else if (kind === 'back') { // sent back: 'plant' on the tick the sim stops him, then the hop-turn over the sim's turn
      const plant = ev(c, 'plant', 0.3), push = ev(c, 'pushoff', 0.633);
      if (!mem.keyHit && Math.abs(v) > 0.05 && st === 'brake') { const tStop = Math.max(dt, Math.abs(v) / K.brake); mem.ct += dt * Math.max(0.5, Math.min(2.5, (plant - mem.ct) / tStop)); mem.ct = Math.min(mem.ct, plant - 1e-3); }
      else { mem.keyHit = true; mem.ct += dt * (mem.ct < push ? (push - plant) / Math.max(0.1, K.turnS) : 1); if (mem.ct >= Math.min(clipLen(rig, c) - 0.01, push + 0.15)) endClip(true); } } // ends just after its push-off (the run home and its run-in clip follow)
    else { mem.ct += dt; if (mem.ct >= clipLen(rig, c) - 0.01 || (kind === 'start' && st !== 'accel' && st !== 'run')) endClip(false); } // the start, the dive
    if (mem.clip) { mem.clip0 = true; return play(mem.clip, mem.ct); }
  }
  // 2) a new event
  if (st === 'dive' && has('dive_bat')) { mem.clip = 'dive_bat'; mem.kind = 'dive'; mem.ct = ev('dive_bat', 'launch', 0.267) + Math.max(0, (S.tick - (r.dive || S.tick)) / C.hz); return play(mem.clip, mem.ct); }
  if (!done && st === 'brake' && v * d < -0.3 && has('sent_back_L')) { mem.clip = ballLeft() ? 'sent_back_L' : 'sent_back_R'; mem.kind = 'back'; mem.keyHit = false; mem.ct = ev(mem.clip, 'brake', 0.167); return play(mem.clip, mem.ct); } // "no": he stops and turns facing the ball
  if (!done && !mem.started && r.start != null && st === 'accel' && mem.body < 1.5 && has('run_start_bat')) { mem.started = true; mem.clip = 'run_start_bat'; mem.kind = 'start'; mem.ct = ev('run_start_bat', 'push', 0.133); return play(mem.clip, mem.ct); }
  if (r.start != null && st !== 'accel') mem.started = true;
  const movingIn = !done && (line - d * K.groundReach - p) * d > 0 && v * d > 0.8 && (st === 'run' || st === 'accel' || st === 'brake'); // running in to a line he has not made (a sent-back batter's own end too)
  const facing = mem.hd == null || Math.abs(Math.atan2(Math.sin((v > 0 ? Math.PI / 2 : -Math.PI / 2) - mem.hd), Math.cos((v > 0 ? Math.PI / 2 : -Math.PI / 2) - mem.hd))) < 0.3;
  if (movingIn && r.plan && facing) { const left = ballLeft(), clip = r.plan === 'turn' ? (left ? 'run_turn_L' : 'run_turn_R') : r.plan === 'watch' ? (left ? 'turn_watch_L' : 'turn_watch_R') : 'run_in_finish';
    const reach = r.plan === 'turn' || r.plan === 'watch' ? K.groundReach : (K.throughReach ?? K.groundReach), key = TOE_KEY[clip] ?? ev(clip, 'over', 0.4), tIn = ((line - d * reach - p) * d) / Math.max(0.8, Math.abs(v));
    if (has(clip) && tIn > 0 && tIn <= key) { mem.clip = clip; mem.kind = 'in'; mem.inEnd = r.end === r.goal ? -1 : r.end; mem.keyHit = false; mem.ct = Math.max(0, key - tIn); return play(clip, mem.ct); } }
  // 3) on the move: the gait for the speed, facing the way he runs; stopped: set and watching (the watch loop), or a front-on stand. The
  // drawn heading turns at up to TURN_RATE
  if (Math.abs(v) > 0.3) { mem.heading = v > 0 ? Math.PI / 2 : -Math.PI / 2; mem.watch = false; }
  if (done && !R.going && markP != null) { // after the ball: he walks back behind his line
    mem.wp = mem.wp == null ? p : mem.wp; const dp = markP - mem.wp, stp = Math.sign(dp) * Math.min(Math.abs(dp), K.walkV * dt); mem.wp += stp; mem.watch = false;
    mem.laneK = Math.max(0, mem.laneK - dt / 1.2); out.x = x0 + (lane - x0) * mem.laneK; // and back across to his own line (no slide at the next ball)
    out.y = cy - mem.wp; if (Math.abs(stp) > 1e-4 || mem.laneK > 0) { mem.heading = stp > 0 ? Math.PI / 2 : -Math.PI / 2; mem.body = K.walkV; } else { mem.body = 0; mem.heading = r.end === 0 ? Math.PI / 2 : -Math.PI / 2; } }
  mem.hd = mem.hd == null ? mem.heading : mem.hd; { const dh = Math.atan2(Math.sin(mem.heading - mem.hd), Math.cos(mem.heading - mem.hd)), mx = TURN_RATE * Math.max(dt, 1 / 240); mem.hd += Math.max(-mx, Math.min(mx, dh)); }
  out.heading = mem.hd;
  const simGo = !done && (Math.abs(v) > 0.3 || st === 'accel') && /accel|run|brake|walk/.test(st); // the sim has him moving: the gait from its speed at once
  mem.go = simGo || (mem.go ? mem.body > 0.3 : mem.body > 0.6); if (simGo) out.speed = Math.max(mem.body, Math.abs(v)); out.accel = simGo && st === 'accel';
  if (mem.go) { out.loco = true; out.walk = st === 'walk'; if (mem.cut) { out.fade = 1; mem.cut = false; } return out; }
  if (mem.watch && has('watch') && !done) { out.clip = 'watch'; out.time = null; if (mem.cut) { out.fade = 1; mem.cut = false; } return out; }
  out.stand = true; if (mem.cut) { out.fade = 1; mem.cut = false; } return out;
}

// the caller's shout, an upper-body layer: "yes" on each Run (call_yes), "wait" when a hit has had no call 0.35 s after contact (call_wait).
// The batter with the view calls: the striker for a ball in front of square, the non-striker behind it (S.launchAz, main.js)
function callLayer(mem, S, who, tSim) {
  if (!S.hit || S.C.nets) return null; const caller = Math.abs(S.launchAz ?? 0) < 90 ? 's' : 'n'; if (caller !== who) return null;
  const R = S.run, hz = S.C.hz, calls = (R.calls || []).filter(c => c[1] === 'go' || c[1] === 'yes');
  if (calls.length > mem.calls) { mem.calls = calls.length; mem.call = { clip: 'call_yes', t0: calls[calls.length - 1][0] / hz }; }
  else if (!mem.call && !mem.waited && !R.called && !/FOUR|SIX|CAUGHT/.test((S.result && S.result.how) || '') && S.tick - S.hit.tick > 0.35 * hz) { mem.waited = true; mem.call = { clip: 'call_wait', t0: S.hit.tick / hz + 0.35 }; }
  if (!mem.call) return null; const t = tSim - mem.call.t0, len = 1.0;
  if (t < 0) return null; if (t > len) { mem.call = null; return null; }
  return { clip: mem.call.clip, time: t, weight: CALL_W * Math.min(1, t / 0.1, (len - t) / 0.15) };
}

// the non-striker before the run: backing up with the bowler (the sim's backUpAt): backing_up_walk at his walking pace while he walks,
// backing_up_set as he stops; standing in his ground before the walk
export function backUpFrame(S, C, Sim, tick, mem) { const b = Sim.backUpAt(S, tick), sp = Math.abs(b.v);
  if (mem.buS !== S) Object.assign(mem, { buS: S, buPh: 0, buSet: null, buT: tick });
  const dt = Math.max(0, (tick - mem.buT) / C.hz); mem.buT = tick;
  if (sp > 0.6) { mem.buPh += dt * sp; mem.buSet = null; return { p: b.p, v: b.v, walk: true, speed: sp }; }
  if (b.v === 0 && b.p >= S.run.L) return { p: b.p, v: 0, idle: true };
  if (mem.buSet == null) mem.buSet = tick; return { p: b.p, v: b.v, set: (tick - mem.buSet) / C.hz }; }
