// Non-striker (white rabbit teammate) + Test-match umpires. Visual only; does not touch the sim.
// Avoids editing scout.js face mesh / menu.js — uses fielders' white rabbit build + simple humanoid umpires.
import * as THREE from 'three';
import { castItemOn, rigMeta, hasClip, clipLen } from './rig.js';
import { umpireDress } from './dress.js';
import { buildFielder, applyFielderPose, POSE, mixPose, locoPoseExport as locoPose, makePose, divePoseExport as divePose } from './fielders.js';
import { toonGradient, outlineMaterial, buildBat, charToon, toonOutline, TOK } from './scout.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function makeBat() { return buildBat(0.93, 'greynibbles'); } // partner carries a different parody bat so the two batters read apart

/** Second ORANGE rabbit batter at the non-striker's end: same family as Scout (same mesh + puffy pads + gloves) but subtly
 *  different — fielder rig scale (a touch shorter/slighter than Scout's), cream/blue bat sticker vs Scout's dark/orange, blue glove cuffs. */
export function buildNonStriker() {
  const f = buildFielder({ batter: true, cuff: 0x2f5fd8, sticker: { bg: 0xf2ebe8, fg: 0x2f5fd8 } });
  const bat = makeBat({ bg: 0xf2ebe8, fg: 0x2f5fd8 });
  f.bones.handR.add(bat);
  bat.position.set(0.02, -0.05, 0.02);
  bat.rotation.set(0.15, 0.4, 0.35);
  f.bat = bat;
  f.role = 'nonstriker';
  return f;
}

/** Umpire: oat-grey rabbit (never confusable with white fielders / orange batters) in format dress:
 *  Test = long white coat + black trousers; white-ball = dark shirt + black trousers. Signals posed on the rig. */
const OAT = TOK.oat; // #BFB3A7 (decided)
export function buildUmpire(opts = {}) {
  const f = buildFielder({ fur: OAT, furKind: 'oat', outline: TOK.oatLine, vest: false });
  const toon = (c, o = {}) => charToon(c, Object.assign({ unique: true }, o));
  // cloth reads as cloth: matte, cool shade on the white coat, blacks lifted to charcoal so the ramp still shows form
  const coatMat = toon(0xf4f1ea, { shade: 0xc9ccd2 }), trouserMat = toon(0x26262a, { shade: 0x121215, spec: 0.12 }), sleeveMat = toon(0xf4f1ea, { shade: 0xc9ccd2 }), ol = toonOutline(0x55524c, 0.005);
  const B = f.bones, put = (bone, geo, mat, pos, scl) => { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); if (scl) m.scale.set(...scl); const o = new THREE.Mesh(geo, ol); m.add(o); B[bone].add(m); return m; };
  // coat: long flared shell from chest to mid-thigh (on hips so it swings with the pelvis) + upper shell on chest
  const coatLow = new THREE.LatheGeometry([[0.2, -0.2], [0.2, -0.08], [0.185, 0.04], [0.17, 0.16]].map(([r, y]) => new THREE.Vector2(r, y)), 20); coatLow.scale(1, 1, 0.9);
  const coatUp = new THREE.LatheGeometry([[0.172, -0.04], [0.155, 0.08], [0.125, 0.18], [0.085, 0.24]].map(([r, y]) => new THREE.Vector2(r, y)), 20); coatUp.scale(1, 1, 0.9);
  const lo = put('hips', coatLow, coatMat, [0, 0.06, 0.01]), up = put('spine', coatUp, coatMat, [0, 0.1, 0.01]);
  for (const s of ['L', 'R']) { put('upperArm' + s, new THREE.CylinderGeometry(0.06, 0.052, 0.22, 10), sleeveMat, [0, -0.1, 0]);
    put('thigh' + s, new THREE.CylinderGeometry(0.078, 0.07, 0.25, 10), trouserMat, [0, -0.11, 0]); put('shin' + s, new THREE.CylinderGeometry(0.066, 0.06, 0.23, 10), trouserMat, [0, -0.1, 0]);
    put('foot' + s, new THREE.SphereGeometry(0.06, 8, 6), trouserMat, [0, -0.01, 0.05], [0.8, 0.5, 1.6]); }
  f.dress = { coat: [lo.material, up.material], sleeve: sleeveMat };
  if (f.rig) f.rigDress = umpireDress(f.rig); // the same dress on the rig (the old rabbit's meshes are hidden)
  f.kind = opts.kind || 'bowlers';
  f.group.userData.kind = f.kind; f.group.userData.signal = 'none';
  return f;
}
export function dressUmpire(u, fmt) { if (!fmt) return; for (const m of u.dress.coat) m.color.setHex(fmt.umpire.coat); u.dress.sleeve.color.setHex(fmt.umpire.sleeves);
  if (u.rigDress) u.rigDress.set({ coat: fmt.umpire.coat, sleeve: fmt.umpire.sleeves, trouser: fmt.umpire.trousers }); }
// signal poses on the rabbit rig (arm up = -x; R arm across body = +z... see fielders.js conventions)
function umpPose(how, t) {
  const base = mixPose(POSE.stand, POSE.ready, 0.12); if (!how) return base;
  const k = sm(0.1, 0.5, t), p = makePose({}); Object.assign(p, JSON.parse(JSON.stringify(base)));
  if (how === 'SIX') { p.upperArmL = [-3.0 * k, 0, -0.15 * k]; p.upperArmR = [-3.0 * k, 0, 0.15 * k]; }
  else if (how === 'FOUR') { const w = Math.sin(t * 7) * 0.5 * k; p.upperArmR = [-1.5 * k, 0, 0.3 * k + w]; p.lowerArmR = [-0.1, 0, 0]; }
  else if (/OUT|CAUGHT|BOWLED|LBW|RUN|STUMP/.test(how)) { p.upperArmR = [-2.95 * k, 0, 0]; p.lowerArmR = [-0.1 * k, 0, 0]; }
  else if (/WIDE/.test(how)) { p.upperArmL = [-0.15, 0, 1.5 * k]; p.upperArmR = [-0.15, 0, -1.5 * k]; }
  return p;
}

/**
 * Place + animate cast. t3: sim -> three.
 * Non-striker: bowling-end crease, slightly leg (-x) for RHB; backs up a few metres after a hit toward the striker.
 * Umpires: bowler's end behind bowling stumps; square leg off the pitch at striker's end.
 */
export function createCastDirector(scene, C0, t3, blobFn) {
  const ns = buildNonStriker();
  scene.add(ns.group);
  const nsShadow = blobFn ? blobFn(0.42, 0.33) : null;
  if (nsShadow) scene.add(nsShadow);

  const umpBowl = buildUmpire({ kind: 'bowlers' });
  const umpSq = buildUmpire({ kind: 'squareleg' });
  for (const u of [umpBowl, umpSq]) if (u.rig && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) castItemOn(u.rig, (C0.castField || {}).umpire, THREE); // v27.3 the umpires' white sun hats
  scene.add(umpBowl.group, umpSq.group);
  const umpShadows = [blobFn && blobFn(0.4, 0.3), blobFn && blobFn(0.4, 0.3)].filter(Boolean);
  umpShadows.forEach(s => scene.add(s));

  let curS = null, phase = 0;
  const nRun = { S: null }, nsLast = { S: null, x: 0, y: 0 }; // the non-striker's run (speed estimate, turn, heading); where he stood last frame
  const umpT = { S: null, t: 0 }, UMP_AT = { CAUGHT: 0.5, LBW: 0.7, RUN: 0.8, STUMPED: 0.8, FOUR: 0.6, SIX: 0.6, WIDE: 0.6 }; // the umpires' clock and when each signal starts; bowled has none
  const nsBack = { S: null, back: 0, dead: 0 }; // his steps out after a hit with no run called (metres), and the time the ball has been dead
  const NS_LIKELY_M = 20, NS_BACK_RUN = 2.0, NS_JOG = 3.0, NS_WALK = 1.4; // a run is likely past this; how far he backs up then; his jog and walk back (m/s)

  // Fixed sim positions (RHB)
  function basePos(C) {
    const sy = C.stumpsY;
    return {
      // non-striker: just inside bowling crease, leg side of pitch, facing striker (+y in sim = toward batter)
      ns: { x: -2.05, y: -sy + 1.15 },
      // bowler's-end umpire: behind the stumps, offset to the leg side (-x), away from the right-arm-over path
      // (bowler body runs at x ~0.25..0.85+veer on the off side), a little further back so the run-up never clips him
      umpB: { x: -0.55, y: -sy - 3.0 },
      // square-leg umpire: striker's end, leg side ~15–18 m out
      umpS: { x: -17.5, y: sy - 0.8 }
    };
  }

  function update(S, C, dt, opt = {}) {
    if (S !== curS) { curS = S; phase = 0; ns.first = true; }
    const live = opt.live !== false;
    const B = basePos(C);
    const tSim = S.tick / C.hz;
    const hit = !!S.hit;
    const post = S.phase === 'done' ? (opt.post || 0) : 0;

    // ---- non-striker ----
    let nx = B.ns.x, ny = B.ns.y;
    let pose = POSE.stand;
    let heading = Math.atan2(-(C.stumpsY - ny), 0 - nx); // face toward striker end generally
    // face along the pitch toward the striker (+y sim)
    heading = Math.atan2(-(C.stumpsY - ny), (0.2) - nx) * 0.15 + Math.atan2(-1, 0); // prefer facing +sim-y = -three-y
    // In three-space heading: atan2(-simDy, simDx) where direction of facing
    // Facing toward striker: sim direction (0, +1) → three heading atan2(-1, 0) = -PI/2
    heading = -Math.PI / 2;

    if (!hit) {
      // idle: slight weight shift, bat tap-ish lean
      const idle = Math.sin(tSim * 1.4) * 0.5 + 0.5;
      pose = mixPose(POSE.stand, POSE.ready, 0.18 + 0.08 * idle);
      // tiny rock on the crease
      nx += Math.sin(tSim * 0.7) * 0.04;
    } else if (opt.run) {
      // v18: sim-driven non-striker (Sim.runnerAt): same kinematics + timing as the run-out decision; backs up, runs, plants, dives
      // the same rules as the striker (app3d.js runBatter): the run's speed from the track (R.nv is 0 at its live end, so a smoothed
      // finite difference), run_turn timed so its 180-degree turn ends as the run goes back (the heading flips at its last frame, which is
      // run_bat frame 0 the other way), run_dive on the sim's dive. Sim seconds, so slow motion slows the feet too
      const R = opt.run, cy = C.stumpsY - (C.crease || 1.22), t = tSim + post, Rg = ns.rig; ny = cy - R.n; nx = -1.0;
      if (nRun.S !== S) Object.assign(nRun, { S, t, p: R.n, v: R.nv, turn: null, turnOf: null, state: null, t0: t, heading: -Math.PI / 2, off: nsLast.S === S ? { x: nsLast.x - nx, y: nsLast.y - ny } : null, offT: t }); // the run starts where he stood (0.3 s ease, no jump)
      if (t > nRun.t + 1e-6) { const vv = (R.n - nRun.p) / (t - nRun.t); nRun.v += (vv - nRun.v) * Math.min(1, (t - nRun.t) / 0.06); nRun.t = t; nRun.p = R.n; }
      if (R.nState !== nRun.state) { nRun.state = R.nState; nRun.t0 = t; }
      const v = Math.abs(R.nv) > 0.05 ? R.nv : nRun.v, spd = Math.abs(v), moving = spd > 0.3, want = nRun.heading < 0 ? -1 : 1; // facing -PI/2 = running with v < 0 (toward the striker)
      const ev = n => ((rigMeta().clips[n] || {}).events || {});
      if (R.nState === 'dive') nRun.turn = null; // a dive wins over a turn still playing
      if (Rg && nRun.turn == null && hasClip(Rg, 'run_turn') && ((R.nState === 'turn' && nRun.turnOf !== nRun.t0) || (moving && Math.sign(v) !== want))) { nRun.turn = t; nRun.turnOf = nRun.t0; }
      pose = null;
      if (nRun.turn != null) { const t0 = (ev('run_turn').ground || { time: 0.333 }).time - 0.08, len = clipLen(Rg, 'run_turn') - 0.01, ct = t0 + (t - nRun.turn) * (len - t0) / 0.55;
        if (ct < len) pose = Object.assign(mixPose(POSE.ready, POSE.stand, 0.5), { _kind: 'runTurn', _t: ct });
        else { nRun.turn = null; nRun.heading = -nRun.heading; Rg.runT = 0; nRun.cut = true; } }
      if (!pose && R.nState === 'dive' && Rg && hasClip(Rg, 'run_slide_bat')) pose = Object.assign(divePose(1, 0.2), { _kind: 'runSlide', _t: (ev('run_slide_bat').bat_down || { time: 0.333 }).time + t - nRun.t0 }); // the bat slid over the line (bat_down on the sim's dive)
      else if (!pose && R.nState === 'dive' && Rg && hasClip(Rg, 'run_dive')) pose = Object.assign(divePose(1, 0.2), { _kind: 'runDive', _t: (ev('run_dive').launch || { time: 0.27 }).time + t - nRun.t0 }); // no dive clip on this rig: he keeps running (the idle clip slid)
      const bodyRaw = nsLast.S === S && dt > 0 ? Math.hypot(nx - nsLast.x, (cy - R.n) - nsLast.y) / dt : 0; nRun.body = (nRun.body || 0) + (bodyRaw - (nRun.body || 0)) * Math.min(1, dt / 0.08); const body = nRun.body; // his drawn speed, smoothed
      // the clip and its rate follow the drawn body; the sim's speed gives the direction and the turns
      if (!pose) { if (moving) nRun.heading = v < 0 ? -Math.PI / 2 : Math.PI / 2; nRun.go = nRun.go ? body > 0.3 : body > 0.6; phase += body * dt / 1.5; pose = nRun.go ? locoPose(Math.min(7, body), phase) : mixPose(POSE.ready, POSE.stand, 0.5); }
      if (nRun.cut) { pose._fade = 1; nRun.cut = false; } // a cut at the turn's end (its last frame is run_bat frame 0 the other way)
      heading = nRun.heading; if (nRun.off) { const u = Math.min(1, (t - nRun.offT) / 0.3), k = 1 - u * u * (3 - 2 * u); nx += nRun.off.x * k; ny += nRun.off.y * k; if (u >= 1) nRun.off = null; }
    } else {
      // after the hit with no run called (Nelson 2026-10-24: "the non-striker batsmen moves out of his crease each shot"; he went 4.5 m out
      // on every hit and stayed there): he leaves his ground only when a run is likely (the ball live past the inner ring), at most
      // NS_BACK_RUN; otherwise he holds where the backing-up clip left him, in his ground. When the ball is dead he walks back behind his
      // line, on his own clock (the field's post time is not passed in here)
      const since = (S.tick - S.hit.tick) / C.hz;
      if (nsBack.S !== S) Object.assign(nsBack, { S, back: 0, dead: 0 });
      if (S.phase === 'done') { nsBack.dead += dt; nsBack.back = Math.max(0, nsBack.back - NS_WALK * dt); }
      else if (Math.hypot(S.ball.x, S.ball.y - C.stumpsY) > NS_LIKELY_M) nsBack.back = Math.min(NS_BACK_RUN, nsBack.back + NS_JOG * dt);
      ny = B.ns.y + nsBack.back;
      const speed = nsLast.S === S && dt > 0 ? Math.abs(ny - nsLast.y) / dt : 0; // his real speed (a fixed jog speed left him jogging on the spot once he stopped)
      phase += speed * dt / 0.55;
      pose = speed > 0.4 ? locoPose(speed, phase) : mixPose(POSE.ready, POSE.stand, sm(0.2, 1.0, since));
      // no run, the ball behind square: he has the view, so he calls it, a paw up to the striker (app3d.js: the striker calls in front)
      const Rg = ns.rig, callT = since - 0.6; if (Rg && hasClip(Rg, 'call_no') && speed <= 0.4 && !C.nets && Math.abs(S.launchAz ?? 0) >= 90 && !/FOUR|SIX/.test((S.result && S.result.how) || '') && callT >= 0 && callT < clipLen(Rg, 'call_no') && (S.phase !== 'done' || nsBack.dead < 0.4)) pose = Object.assign(mixPose(POSE.ready, POSE.stand, 1), { _kind: 'callNo', _t: callT });
      heading = -Math.PI / 2; // still facing up the pitch
    }

    nsLast.S = S; nsLast.x = nx; nsLast.y = ny;
    ns.group.visible = live;
    if (nsShadow) nsShadow.visible = live;
    if (live) {
      const wp = t3(nx, ny, 0);
      applyFielderPose(ns, pose, wp, heading, dt, {
        lookAt: hit ? t3(S.ball.x, S.ball.y, Math.max(0.1, S.ball.z)) : t3(0.3, C.stumpsY, 1.4),
        time: tSim, backingUp: !hit && S.phase !== 'done' ? (S.tick - S.releaseTick) / C.hz : null // the rig's backing-up clip on the bowler's release
      });
      if (nsShadow) {
        nsShadow.position.set(ns.group.position.x, ns.group.position.y, 0.02);
      }
    }

    // ---- umpires (rabbits; signals on the rig) ----
    // the signal on its own clock from the moment the ball is dead (the post time passed in is never set, so the clip stood at its first
    // frame); out is a raised finger for caught, LBW, run out and stumped (Nelson 2026-10-26: no spoken "out": "the umpire raising their
    // finger"); bowled needs no signal. The clip's finger is up 0.37 s after it starts.
    // UMP_AT: seconds from the dead ball to the start of the clip. audio.js fingerAt() plays the crowd on the raised finger (these + 0.37 s):
    // change both together
    if (umpT.S !== S) Object.assign(umpT, { S, t: 0 }); if (S.phase === 'done') umpT.t += dt;
    const how = S.result && S.result.how, sig = S.phase === 'done' && how ? how.split(' ')[0] : null, at = sig ? UMP_AT[sig] ?? null : null;
    const bowlSig = at != null && umpT.t >= at ? sig : null, sqSig = sig && /FOUR|SIX/.test(sig) && at != null && umpT.t >= at ? sig : null, sigT = bowlSig ? umpT.t - at : null;
    const lookS = t3(0.3, C.stumpsY, 1.0);
    for (const [u, b, h, sg] of [[umpBowl, B.umpB, -Math.PI / 2, bowlSig], [umpSq, B.umpS, 0, sqSig]]) {
      u.group.visible = live; u.group.userData.signal = sg || 'none';
      if (live) applyFielderPose(u, Object.assign({}, umpPose(sg, sigT ?? 0), { _kind: sg ? 'signal_' + sg.toLowerCase() : 'stand', _t: sg ? sigT : null }), t3(b.x, b.y, 0), h, dt, { lookAt: lookS, time: tSim + (u === umpSq ? 1.7 : 0) }); // signal clips: signal_four, signal_six, signal_out, signal_wide
    }
    if (umpShadows[0]) { umpShadows[0].visible = live; umpShadows[0].position.set(umpBowl.group.position.x, umpBowl.group.position.y, 0.02); }
    if (umpShadows[1]) { umpShadows[1].visible = live; umpShadows[1].position.set(umpSq.group.position.x, umpSq.group.position.y, 0.02); }

    if (opt && opt.nets) { ns.group.visible = false; umpSq.group.visible = false; if (nsShadow) nsShadow.visible = false; if (umpShadows[1]) umpShadows[1].visible = false; if (!opt.umpire) { umpBowl.group.visible = false; if (umpShadows[0]) umpShadows[0].visible = false; } }
    return { ns, umpBowl, umpSq };
  }

  function setFormat(fmt) { dressUmpire(umpBowl, fmt); dressUmpire(umpSq, fmt); }
  return { update, setFormat, ns, umpBowl, umpSq };
}

/** Pure helper: 0 = soft block (stay tight), 1 = boundary power. Used by camera. */
export function shotCamPower(debug, ball, boundaryR = 60) {
  const v = (debug && debug.exitSpeed) || 0;
  const loft = Math.abs((debug && debug.launchDeg) || 0);
  const speedP = clamp((v - 5) / 26, 0, 1);
  const loftBoost = clamp((loft - 8) / 32, 0, 0.25);
  let rangeP = 0;
  if (ball) {
    const d = Math.hypot(ball.x || 0, ball.y || 0);
    rangeP = clamp((d - 4) / Math.max(20, boundaryR - 8), 0, 1);
  }
  return clamp(Math.max(speedP + loftBoost * 0.5, rangeP * 0.9), 0, 1);
}
