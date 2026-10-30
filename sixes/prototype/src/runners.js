// Scout Sixes: the batters running between the wickets, drawn from the sim's live runner state (sim.js v31, RUNNING.md 2.4 to 2.5).
// One director for both batters. Each frame it says where he is (the sim's p on his running line), which way he faces, and the clip and
// its time, with the clip's key moment on the sim's tick:
//   run_turn      'ground' (the bat grounded over the line) on the tick the sim puts him in before a turn or a watch;
//   run_slide_bat its toe-down frame (SLIDE_KEY) on that tick when he runs through (the last run) or gets back after a "no";
//   run_dive      'launch' on the sim's dive tick.
// run_turn spins him to his LEFT (the Scout clip's root yaw, +180 degrees). The turn faces the ball, so when the ball is on his right the
// nearest clips stand in until run_turn_R exists: run_slide_bat to the bat over the line, then a turn through the ball's side in his stance.
// Sim seconds throughout (slow motion slows the feet too). Reads S; never writes it.
import { hasClip, clipLen, rigMeta } from './rig.js';

const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const evT = (clip, e, d) => (((rigMeta().clips[clip] || {}).events || {})[e] || { time: d }).time;
const LANE_M = 3; // he eases onto his running line over the first 3 m
const TURN_DRAW_S = 0.55;
const TURN_RATE = 7; // rad/s: the drawn heading outside a turn clip
const SLIDE_HOLD_S = 0.1; // the right-hand stand-in turn: the bat stays over the line this long before he turns
const SLIDE_KEY = 0.36; // run_slide_bat: the bat's toe lowest and 1.16 to 1.24 m ahead of the hips at 0.33 to 0.40 s (measured in the game; its 'over' event at 0.433 s has the toe lifting) // the drawn turn from the bat down to the drive away (the sim stands him for turnS; the clip's hop spans it)

// mem: this batter's own memory (one object per batter, kept by the caller). who: 's' or 'n'. x0: his own spot across the pitch before the run.
// tSim: sim seconds of the drawn frame. Returns { x, y (sim), heading (three yaw: +PI/2 runs to the bowler's end), clip, time, fade, speed,
// loco (true: a gait for speed), stand (true: his stance) } or null when the sim has not set him off yet.
export function runnerFrame(mem, S, C, who, rig, x0, tSim, dt, markP = null) {
  const R = S.run, r = who === 's' ? R.s : R.n, K = C.running, cy = C.stumpsY - (C.crease || 1.22), L = R.L;
  if (mem.S !== S) Object.assign(mem, { S, p0: r.p, laneK: 0, clip: null, ct: 0, heading: who === 's' ? Math.PI / 2 : -Math.PI / 2, lastP: r.p, lastT: tSim, body: Math.abs(r.v || 0), inEnd: r.end, hd: null, wp: null, turnDir: 0, yawT: 0, cut: false, endV: 0, endT: null, endP: null, backY: null, tPrev: undefined, keyHit: false, go: false, watchCut: false });
  if (r.start == null && who === 's') return null;
  const done = S.phase === 'done', d = r.goal === 1 ? 1 : -1, line = r.goal === 1 ? L : 0;
  // where: the sim's p, carried on with the last speed (decaying) after a boundary or a run-out ends the ball mid-run
  let p = r.p; if (done) { mem.endV = mem.endT == null ? r.v : mem.endV; if (mem.endT == null) { mem.endT = tSim; mem.endP = r.p; } const te = Math.min(tSim - mem.endT, Math.abs(mem.endV) / K.throughDecel || 0); p = mem.endP + Math.sign(mem.endV) * (Math.abs(mem.endV) * te - 0.5 * K.throughDecel * te * te); }
  mem.laneK = Math.max(mem.laneK, r.start == null ? 0 : smooth(Math.abs(p - mem.p0) / LANE_M));
  const lane = who === 's' ? K.laneS : K.laneN, x = x0 + (lane - x0) * mem.laneK, y = cy - p;
  // the drawn body's own speed, smoothed over 0.08 s (the clip rate follows it)
  if (tSim > mem.lastT) { const raw = Math.abs(p - mem.lastP) / (tSim - mem.lastT); mem.body += (raw - mem.body) * Math.min(1, (tSim - mem.lastT) / 0.08); mem.lastT = tSim; mem.lastP = p; }
  const v = done ? 0 : r.v, st = r.state, out = { x, y, heading: mem.heading, clip: null, time: null, fade: undefined, speed: mem.body, loco: false, stand: false };
  const ev = (c, e, def) => evT(c, e, def), turnLeftOK = hasClip(rig, 'run_turn');
  const ballSide = () => { const bx = S.ball ? S.ball.x : 0, by = S.ball ? S.ball.y : 0, hx = Math.cos(mem.heading), hy = Math.sin(mem.heading), dx = bx - x, dy = -(by - y); return hx * dy - hy * dx >= 0 ? 1 : -1; }; // +1: the ball on his left (three: z up)
  // 1) a clip under way keeps playing on its own clock, its key event pinned to the sim's tick
  if (mem.clip === 'run_turn' || mem.clip === 'turnR' || mem.clip === 'run_slide_bat') {
    const key = mem.clip === 'run_slide_bat' || mem.clip === 'turnR' ? SLIDE_KEY : ev('run_turn', 'ground', 0.333), arrived = (mem.inEnd === -1 ? r.safe === r.goal : r.end !== mem.inEnd) || mem.keyHit;
    if (!arrived && !done) { const tIn = Math.max(dt, ((line - d * K.groundReach - p) * d) / Math.max(0.8, Math.abs(v))); mem.ct += dt * Math.max(0.5, Math.min(2.5, (key - mem.ct) / tIn)); mem.ct = Math.min(mem.ct, key - 1e-3); }
    else { if (!mem.keyHit) { mem.keyHit = true; mem.ct = Math.max(mem.ct, key); mem.keyT = tSim; }
      if (mem.clip === 'run_turn') { const push = ev('run_turn', 'pushoff', 0.767), rate = (push - key) / Math.max(0.1, K.turnS + 0.12); mem.ct += dt * (mem.ct < push ? rate : 1);
        if (r.state === 'watch' && mem.ct >= clipLen(rig, 'run_turn') - 0.01) { mem.clip = null; mem.heading = -mem.heading; out.heading = mem.heading; mem.hd = mem.heading; mem.watchCut = true; } // the hop-turn done, he stands facing the ball
        else if (mem.ct >= clipLen(rig, 'run_turn') - 0.01) { mem.clip = null; mem.heading = -mem.heading; out.heading = mem.heading; mem.hd = mem.heading; mem.cut = true; } } // its last frame is run_bat frame 0 the other way
      else if (mem.clip === 'turnR' && tSim - mem.keyT < SLIDE_HOLD_S) { mem.ct += dt; out.clip = 'run_slide_bat'; out.time = mem.ct; return out; } // the bat over the line first
      else if (mem.clip === 'turnR') { const te = tSim - mem.keyT - SLIDE_HOLD_S, u = smooth(te / Math.max(0.2, K.turnS - SLIDE_HOLD_S + 0.05)); mem.yawT = u; out.heading = mem.heading - Math.PI * u * mem.turnDir; // through the ball's side, in his stance
        if (u >= 1) { mem.clip = null; mem.heading = -mem.heading; out.heading = mem.heading; mem.hd = mem.heading; mem.cut = true; }
        else { mem.ct += dt; out.clip = 'run_slide_bat'; out.time = Math.min(mem.ct, clipLen(rig, 'run_slide_bat') - 0.01); mem.hd = out.heading; return out; } } // the slide's lift and steps on while he turns (no standing clip on a moving body)
      else { mem.ct += dt; if (mem.ct >= clipLen(rig, 'run_slide_bat') - 0.01 || (Math.abs(v) < 0.5 && mem.ct > ev('run_slide_bat', 'lift', 0.567))) mem.clip = null; } }
    if (mem.clip) { out.clip = mem.clip === 'turnR' ? 'run_slide_bat' : mem.clip; out.time = Math.min(mem.ct, clipLen(rig, out.clip) - 0.01); mem.hd = out.heading;
      if (out.clip === 'run_turn') { const a = ev('run_turn', 'turn', 0.467), b = ev('run_turn', 'pushoff', 0.767); out.clipYaw = Math.PI * smooth((out.time - a) / (b - a)); } // the clip's own spin so far (to his left)
      return out; }
  }
  if (mem.clip === 'run_dive') { mem.ct += dt; if (mem.ct < clipLen(rig, 'run_dive') - 0.01) { out.clip = 'run_dive'; out.time = mem.ct; return out; } mem.clip = null; }
  // 2) a new event: the dive; the last strides into a line (turn, watch, run through, get back)
  if (st === 'dive' && mem.clip !== 'run_dive' && hasClip(rig, 'run_dive')) { mem.clip = 'run_dive'; mem.ct = ev('run_dive', 'launch', 0.267); out.clip = 'run_dive'; out.time = mem.ct; return out; }
  const movingIn = !done && (line - d * K.groundReach - p) * d > 0 && v * d > 0.8 && (st === 'run' || st === 'accel' || st === 'brake'); // running in to a line he has not made (a sent-back batter's own end too)
  const facing = mem.hd == null || Math.abs(Math.atan2(Math.sin((v > 0 ? Math.PI / 2 : -Math.PI / 2) - mem.hd), Math.cos((v > 0 ? Math.PI / 2 : -Math.PI / 2) - mem.hd))) < 0.3; // turned to the run first (a sent-back batter)
  if (movingIn && r.plan && facing) { const tIn = ((line - d * K.groundReach - p) * d) / Math.max(0.8, Math.abs(v));
    const turning = r.plan === 'turn' || r.plan === 'watch', clip = turning ? 'run_turn' : 'run_slide_bat', key = turning ? ev('run_turn', 'ground', 0.333) : SLIDE_KEY;
    if (tIn > 0 && tIn <= key && hasClip(rig, clip)) { mem.inEnd = r.end === r.goal ? -1 : r.end; mem.keyHit = false; mem.ct = Math.max(0, key - tIn);
      if (turning) { const side = ballSide(); if (side > 0 && turnLeftOK) mem.clip = 'run_turn'; else { mem.clip = 'turnR'; mem.turnDir = side > 0 ? -1 : 1; } } else mem.clip = clip;
      out.clip = mem.clip === 'turnR' ? 'run_slide_bat' : mem.clip; out.time = mem.ct; return out; } }
  // 3) on the move: the gait for the drawn speed, facing the way he runs; stopped: a front-on stand. The drawn heading turns at up to
  // TURN_RATE (a heading flip outside a turn clip was a one-frame snap)
  if (Math.abs(v) > 0.3) mem.heading = v > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (done && !R.going && markP != null && mem.wp !== false) { // after the ball: he walks back behind his line
    mem.wp = mem.wp == null ? p : mem.wp; const dp = markP - mem.wp, st = Math.sign(dp) * Math.min(Math.abs(dp), K.walkV * dt); mem.wp += st;
    out.y = cy - mem.wp; if (Math.abs(st) > 1e-4) { mem.heading = st > 0 ? Math.PI / 2 : -Math.PI / 2; mem.body = K.walkV; } else { mem.body = 0; mem.heading = r.end === 0 ? Math.PI / 2 : -Math.PI / 2; } }
  mem.hd = mem.hd == null ? mem.heading : mem.hd; { const dh = Math.atan2(Math.sin(mem.heading - mem.hd), Math.cos(mem.heading - mem.hd)), mx = TURN_RATE * Math.max(dt, 1 / 240); mem.hd += Math.max(-mx, Math.min(mx, dh)); }
  out.heading = mem.hd;
  const simGo = !done && (Math.abs(v) > 0.3 || st === 'accel') && /accel|run|brake|walk/.test(st); // the sim has him moving: the gait from its speed at once (no standing frames at a start)
  mem.go = simGo || (mem.go ? mem.body > 0.3 : mem.body > 0.6); if (simGo) out.speed = Math.max(mem.body, Math.abs(v)); out.accel = simGo && st === 'accel';
  if (mem.go) { out.loco = true; out.walk = st === 'walk'; if (mem.cut) { out.fade = 1; mem.cut = false; } return out; }
  out.stand = true; if (mem.watchCut) { out.fade = 1; mem.watchCut = false; } return out;
}

// the non-striker before the run: backing up with the bowler (the sim's backUpAt), the backing_up clip spread over his walk
export function backUpFrame(S, C, Sim, tick) { const B = C.running.backUp, t0 = S.releaseTick - Math.round(B.startS * C.hz), walk = (B.startS + B.holdS + B.v / B.decel) * C.hz, b = Sim.backUpAt(S, tick);
  return { p: b.p, v: b.v, clipT: 0.2 + Math.max(0, Math.min(1, (tick - t0) / walk)) * 1.0 }; }
