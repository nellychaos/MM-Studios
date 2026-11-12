// Non-striker (white rabbit teammate) + Test-match umpires. Visual only; does not touch the sim.
// Avoids editing scout.js face mesh / menu.js — uses fielders' white rabbit build + simple humanoid umpires.
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { castItemOn, rigMeta, hasClip, clipLen, SCOUT_SCALE } from './rig.js';
import { runnerFrame, backUpFrame } from './runners.js';
import { overChat, CHAT } from './overchat.js';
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
  const nRun = { S: null }, nsLast = { S: null, x: 0, y: 0 }, nsMem = {}; // the non-striker's run (speed estimate, turn, heading); where he stood last frame
  const umpT = { S: null, t: 0 }, UMP_AT = { CAUGHT: 0.5, LBW: 0.7, RUN: 0.8, STUMPED: 0.8, FOUR: 0.6, SIX: 0.6, WIDE: 0.6 }; // the umpires' clock and when each signal starts; bowled has none
  const nsBack = { S: null, back: 0, dead: 0 }; // his steps out after a hit with no run called (metres), and the time the ball has been dead
  const NS_LIKELY_M = 20, NS_BACK_RUN = 2.0, NS_JOG = 3.0, NS_WALK = 1.4, NS_BEHIND = 0.3; // NS_BEHIND: a walk back stops this far behind his mark (his feet behind the line) // a run is likely past this; how far he backs up then; his jog and walk back (m/s)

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

    const Rg = ns.rig, cy = C.stumpsY - (C.crease || 1.22);
    let clipPose = null; // a rig clip by name (cast's 'clip' kind) or null
    const Sim = typeof window !== 'undefined' ? window.ScoutSim : null;
    if (!C.nets && S.run && Sim && Sim.backUpAt && (!hit || S.run.n.start == null)) {
      // v31 (RUNNING.md 2.4): he backs up with the bowler (the sim's backUpAt moves him): backing_up_walk at his pace while he walks (the clip
      // steps in place at 1.2 m/s), backing_up_set as he stops, until a run is called
      const bf = backUpFrame(S, C, Sim, S.tick, nsMem); ny = cy - bf.p; nx = B.ns.x;
      if (nsMem.nbS !== S) { // a new ball: he goes on from where he was drawn last (out of his ground when the ball before ended early)
        const tgt = B.ns.y - NS_BEHIND, out = nsLast.S && nsLast.S !== S && S.phase === 'runup' ? nsLast.y - tgt : 0, pr = typeof window !== 'undefined' && HK.__preRoll, preLeft = pr && pr.S === S ? pr.left : 0;
        const gap = Math.max(0, (S.releaseTick - Math.round((C.running.backUp.startS ?? 1) * C.hz) - S.tick) / C.hz), by = preLeft >= 0.6 ? preLeft - 0.3 : preLeft + gap - 0.35; // back before the run-up (the pre-roll), else before the sim backs him up again
        nsMem.cw = out > 0.02 && out < 4 ? { y0: nsLast.y, x0: nsLast.x, tgt, t0: performance.now() / 1000, v: Math.min(NS_JOG, Math.max(NS_WALK, out / Math.max(0.3, by))) } : null; // walk, or jog when the next ball came quickly
        nsMem.nbS = S; nsMem.nbY = null; nsMem.wHd = null; }
      if (nsMem.cw && S.phase !== 'done') { // the walk back into his ground before he backs up: drawn where he is further out, his walk back or the sim's back-up
        const W = nsMem.cw, now = performance.now() / 1000, wy = Math.max(W.tgt, W.y0 - W.v * (now - W.t0)), back = wy > ny + 1e-3;
        nsMem.wHd = nsMem.wHd ?? Math.PI / 2; { const want = back ? Math.PI / 2 : -Math.PI / 2, dh = Math.atan2(Math.sin(want - nsMem.wHd), Math.cos(want - nsMem.wHd)), mx = 7 * Math.max(dt, 1 / 240); nsMem.wHd += Math.max(-mx, Math.min(mx, dh)); }
        if (back) { ny = wy; nx = W.x0 + (B.ns.x - W.x0) * Math.min(1, (W.y0 - wy) / Math.max(1e-3, W.y0 - W.tgt)); heading = nsMem.wHd; phase += W.v * dt / 1.5; pose = locoPose(W.v, phase); }
        else if (Math.abs(nsMem.wHd + Math.PI / 2) > 0.05) heading = nsMem.wHd; else nsMem.cw = null; } // he turns to face the striker, then backs up as the sim does
      if (S.phase === 'done') { // the ball over with no run called (no hit, or a hit he did not run): he walks back behind his line from where he backed up to
        const now = performance.now() / 1000; if (nsMem.nbY == null) { nsMem.nbY = ny; nsMem.nb0 = ny; nsMem.nbT0 = now; nsMem.nbLast = now; } // the wall clock (a bowled ball's slow motion, or slow frames, would leave him out)
        const rd = Math.max(0, now - nsMem.nbLast); nsMem.nbLast = now; const tgt = B.ns.y - NS_BEHIND, d0 = tgt - nsMem.nb0, ny1 = nsMem.nb0 + Math.sign(d0) * Math.min(Math.abs(d0), NS_WALK * (now - nsMem.nbT0)), st = ny1 - nsMem.nbY; nsMem.nbY = ny1; ny = ny1;
        const want = Math.abs(st) > 1e-4 ? Math.PI / 2 : -Math.PI / 2; nsMem.wHd = nsMem.wHd ?? -Math.PI / 2; { const dh = Math.atan2(Math.sin(want - nsMem.wHd), Math.cos(want - nsMem.wHd)), mx = 7 * Math.max(rd, 1 / 240); nsMem.wHd += Math.max(-mx, Math.min(mx, dh)); } heading = nsMem.wHd; // he turns at a real rate
        if (Math.abs(st) > 1e-4) { phase += NS_WALK * rd / 1.5; pose = locoPose(NS_WALK, phase); } else pose = mixPose(POSE.stand, POSE.ready, 0.2); }
      else if (nsMem.cw && pose !== POSE.stand) { /* walking back (above) */ }
      else if (bf.walk && Rg && hasClip(Rg, 'backing_up_walk')) { const cs = (rigMeta().clips.backing_up_walk.speed || 0.825) * SCOUT_SCALE, t0 = 1 / 30, loop = clipLen(Rg, 'backing_up_walk') - t0;
        clipPose = { clip: 'backing_up_walk', t: t0 + ((nsMem.buPh / (cs * loop)) % 1) * loop }; }
      else if (bf.set != null && Rg && hasClip(Rg, 'backing_up_set')) clipPose = { clip: 'backing_up_set', t: bf.set };
      else pose = mixPose(POSE.stand, POSE.ready, 0.2);
    } else if (!hit) {
      // idle: slight weight shift, bat tap-ish lean
      const idle = Math.sin(tSim * 1.4) * 0.5 + 0.5;
      pose = mixPose(POSE.stand, POSE.ready, 0.18 + 0.08 * idle);
      nx += Math.sin(tSim * 0.7) * 0.04;
    } else {
      // v31: the sim's live runner (sim.js stepRunner), drawn by the shared director (runners.js): his own line, the clip's key moment on the
      // sim's tick (the bat over the line, the turn to the ball's side, the dive). After the ball he walks back behind his line
      if (nsMem.pS !== S) { nsMem.pS = S; nsMem.post = 0; } if (S.phase === 'done') nsMem.post += opt.dtReal ?? dt; // his own clock after the ball (the field's post time is not passed in; slow motion would leave him out)
      const t = tSim + post + nsMem.post, f = runnerFrame(nsMem, S, C, 'n', Rg, B.ns.x, t, Math.max(0, t - (nsMem.tPrev ?? t)), S.run.n.end === 1 ? (S.run.L + (C.crease || 1.22) - (B.ns.y + C.stumpsY) + NS_BEHIND) : -0.1 - NS_BEHIND); nsMem.tPrev = t;
      nx = f.x; ny = f.y; heading = f.heading; nsMem.layer = f.layer;
      const since = (S.tick - S.hit.tick) / C.hz;
      if (f.clip) clipPose = { clip: f.clip, t: f.time, loop: f.time == null };
      else if (f.loco) { phase += f.speed * dt / 1.5; pose = locoPose(Math.min(7, f.speed), phase); }
      else pose = mixPose(POSE.ready, POSE.stand, 0.5);
      if (f.fade) pose = Object.assign(pose || {}, { _fade: 1 });
      // no run, the ball behind square: he has the view, so he calls it, a paw up to the striker (app3d.js: the striker calls in front)
      const callT = since - 0.6; if (!clipPose && !S.run.called && Rg && hasClip(Rg, 'call_no') && !f.loco && !C.nets && Math.abs(S.launchAz ?? 0) >= 90 && !/FOUR|SIX/.test((S.result && S.result.how) || '') && callT >= 0 && callT < clipLen(Rg, 'call_no')) clipPose = { clip: 'call_no', t: callT };
    }
    const oc = overChat(S); if (oc) { nx = oc.n.x; ny = oc.n.y; heading = -Math.PI / 2; clipPose = null; // between overs: the word with the striker in the middle (src/overchat.js)
      if (oc.walking) { phase += oc.speed * dt / 1.5; pose = locoPose(oc.speed, phase); }
      else { const tg = oc.tTalk - CHAT.pads; clipPose = Rg && hasClip(Rg, 'tap_pads') && tg >= 0 && tg < clipLen(Rg, 'tap_pads') ? { clip: 'tap_pads', t: tg } : Rg && hasClip(Rg, 'idle') ? { clip: 'idle', t: oc.tTalk % clipLen(Rg, 'idle') } : null; if (!clipPose) pose = POSE.stand; } }
    if (clipPose) pose = Object.assign(mixPose(POSE.ready, POSE.stand, 0.5), { _kind: 'clip', _clip: clipPose.clip, _t: clipPose.t, ...(pose && pose._fade ? { _fade: 1 } : {}) });
    if (pose && nsMem.layer) pose._layer = nsMem.layer; nsMem.layer = null; // the call, an upper-body layer
    nsLast.S = S; nsLast.x = nx; nsLast.y = ny;
    ns.group.visible = live;
    if (nsShadow) nsShadow.visible = live;
    if (live) {
      const wp = t3(nx, ny, 0);
      applyFielderPose(ns, pose, wp, heading, dt, {
        lookAt: hit ? t3(S.ball.x, S.ball.y, Math.max(0.1, S.ball.z)) : oc && !oc.walking ? t3(oc.s.x, oc.s.y, 1.3) : t3(0.3, C.stumpsY, 1.4),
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
