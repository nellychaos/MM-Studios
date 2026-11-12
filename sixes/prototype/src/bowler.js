// Rabbit bowler: authored key-pose timeline (run-up -> gather/bound -> back-foot coil -> front-foot plant -> release -> follow-through)
// for PACE and SPIN, driven purely off the sim's release tick (tr = seconds relative to release) so it syncs for every delivery.
// At release the bowling hand is blended onto the sim's release point (x 0.6, y releaseY, z releaseZ). Visual only.
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { buildFielder, applyFielderPose, handWorld, makePose, mixPose, locoPoseExport as locoPose, setKit } from './fielders.js';
import { toonGradient, charToon } from './scout.js';
import { castItemOn, hasClip, clipLen, rigMeta, setRabbitLook } from './rig.js'; import { bowlerLook } from './looks.js'; // v27.3 the bowlers' signature items
import { ballInPaw } from './dress.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const rel0 = (C, S) => (C.bowlers && S.d && C.bowlers[S.d.bowler] ? C.bowlers[S.d.bowler].releaseZ : 2.1); // the bowler's own release height
// bowling arm (upperArmR x) rotates MONOTONICALLY positive: hang 0 -> pendulum back +1 -> behind-up +PI -> release PI+0.25 -> follow 2PI-0.6
// timing table (s relative to release) + speeds; pace bounds high & lands side-on, spin is a skip & front-on pivot
export const PLANS = {
  pace: { start: -1.3, runV: 7.2, gather: -0.42, coil: -0.2, plant: -0.07, follow: 0.7, settle: 1.6, boundV: 4.5, lift: 0.32, releaseArm: Math.PI + 0.22, side: -1.05, followV: 5.0 },
  spin: { start: -1.3, runV: 3.0, gather: -0.34, coil: -0.17, plant: -0.06, follow: 0.55, settle: 1.4, boundV: 2.4, lift: 0.12, releaseArm: Math.PI + 0.05, side: -0.75, followV: 1.6 }
};
function keyPoses(kind) {
  const P = makePose, pace = kind === 'pace';
  const gather = P({ hips: [0, -0.3, 0], spine: [0.15, 0, 0], chest: [0.05, -0.2, 0], neck: [-0.15, 0.3, 0], thighL: [-1.25, 0, 0.1], shinL: [1.5, 0, 0], footL: [-0.3, 0, 0], thighR: [0.35, 0, -0.08], shinR: [0.9, 0, 0], footR: [0.4, 0, 0],
    upperArmL: [-2.2, 0, 0.15], lowerArmL: [-1.1, 0, 0], upperArmR: [-1.9, 0, -0.1], lowerArmR: [-1.4, 0, 0], handR: [0.3, 0, 0], look: 0.3 });
  const coil = P({ hips: [0, pace ? -1.15 : -0.7, 0], spine: [-0.18, 0, -0.18], chest: [0, -0.3, 0], neck: [0, pace ? 1.25 : 0.85, 0], thighL: [-1.15, 0, 0.25], shinL: [1.1, 0, 0], footL: [-0.1, 0, 0], thighR: [0.05, 0, -0.2], shinR: [0.55, 0, 0], footR: [0.2, 0, 0],
    upperArmL: [-2.9, 0, 0.35], lowerArmL: [-0.15, 0, 0], upperArmR: [2.1, 0, -0.25], lowerArmR: [-0.2, 0, 0], look: 0.15 });
  const plant = P({ hips: [0, pace ? -0.6 : -0.35, 0], spine: [-0.05, 0, -0.08], chest: [0, -0.1, 0], neck: [0, pace ? 0.7 : 0.4, 0], thighL: [-0.75, 0, 0.18], shinL: [0.12, 0, 0], footL: [0.05, 0, 0], thighR: [0.25, 0, -0.22], shinR: [0.65, 0, 0], footR: [0.35, 0, 0],
    upperArmL: [-2.1, 0, 0.55], lowerArmL: [-0.4, 0, 0], upperArmR: [2.75, 0, -0.12], lowerArmR: [-0.08, 0, 0], look: 0.1 });
  const release = P({ hips: [0, 0.25, 0], spine: [0.45, 0, 0.1], chest: [0.2, pace ? 0.3 : 0.45, 0], neck: [-0.3, -0.2, 0], thighL: [-0.85, 0, 0.18], shinL: [0.25, 0, 0], footL: [0.1, 0, 0], thighR: [0.45, 0, -0.18], shinR: [1.0, 0, 0], footR: [0.5, 0, 0],
    upperArmL: [-0.45, 0, 0.75], lowerArmL: [-1.0, 0, 0], upperArmR: [-0.1, 0, pace ? -0.12 : -0.22], lowerArmR: [-0.05, 0, 0], handR: [pace ? -0.5 : 0.2, pace ? 0 : 0.9, 0], look: 0 });
  const follow = P({ hips: [0, pace ? 0.55 : 0.9, 0], spine: [pace ? 0.85 : 0.55, 0, 0.15], chest: [0.22, 0.3, 0], neck: [-0.55, -0.3, 0], thighL: [-0.95, 0, 0.2], shinL: [0.6, 0, 0], thighR: [0.4, 0, -0.1], shinR: [1.2, 0, 0], footR: [0.6, 0, 0],
    upperArmL: [0.4, 0, 0.4], lowerArmL: [-0.7, 0, 0], upperArmR: [-0.6, 0, 0.85], lowerArmR: [-0.4, 0, 0], look: 0 });
  return { gather, coil, plant, release, follow };
}
const KP = { pace: keyPoses('pace'), spin: keyPoses('spin') };
// upperArmR at release: express it so mix from plant (2.75-TAU ~ -3.53) -> release passes over the top (decreasing = forward/up)
for (const k of ['pace', 'spin']) KP[k].release.upperArmR[0] = PLANS[k].releaseArm; // just past vertical toward the batter; pendulum path gather(-1.9)->down(0)->behind(+1.57)->up(+PI)

// velocity profile -> distance from the release spot (negative before release)
function travel(pl, tr) { // integrate v(t) from 0 to tr
  const v = t => t < pl.gather ? pl.runV : t < pl.plant ? pl.boundV : t < 0 ? pl.boundV * 0.6 : pl.followV * Math.max(0, 1 - t / pl.follow);
  const n = 40, a = Math.min(0, tr), b = Math.max(0, tr); let s = 0; const h = (b - a) / n; for (let i = 0; i < n; i++) s += v(a + (i + 0.5) * h) * h; return tr < 0 ? -s : s;
}
export function bowlerFrame(kind, tr) {
  const pl = PLANS[kind] || PLANS.pace, K = KP[kind] || KP.pace; let pose, lift = 0, phase;
  if (tr < pl.gather) { const sp = sm(pl.start, pl.start + 0.25, tr) * pl.runV + 1; pose = locoPose(sp, (tr - pl.start) * (kind === 'pace' ? 11 : 8.5)); phase = 'run-up';
    if (tr > pl.gather - 0.1) pose = mixPose(pose, K.gather, sm(pl.gather - 0.1, pl.gather, tr)); }
  else if (tr < pl.coil) { const u = (tr - pl.gather) / (pl.coil - pl.gather); pose = mixPose(K.gather, K.coil, sm(0.15, 1, u)); lift = pl.lift * Math.sin(Math.PI * u); phase = 'gather / bound'; }
  else if (tr < pl.plant) { pose = mixPose(K.coil, K.plant, sm(pl.coil, pl.plant, tr)); phase = 'back-foot coil'; }
  else if (tr < 0) { pose = mixPose(K.plant, K.release, sm(pl.plant, 0, tr)); phase = 'front-foot plant'; }
  else if (tr < pl.follow) { const r = K.release, f = K.follow; const p2 = mixPose(r, f, sm(0, pl.follow, tr)); p2.upperArmR[0] = pl.releaseArm + ((TAU - 0.6) - pl.releaseArm) * sm(0, pl.follow * 0.8, tr); pose = p2; phase = tr < 0.04 ? 'release' : 'follow-through'; }
  else { pose = mixPose(K.follow, locoPose(1.2, tr * 6), sm(pl.follow, pl.settle, tr)); pose.upperArmR = pose.upperArmR.slice(); phase = 'walk back'; }
  // veer off the pitch after release (follow-through runs to the off side of the danger area)
  const along = travel(pl, tr), veer = tr > 0 ? 1.4 * sm(0, pl.follow + 0.4, tr) : 0;
  return { pose, lift, along, veer, phase, ballInHand: tr < 0 };
}

// The shared rig's delivery clip runs in place and the game moves the root. For the feet not to slide, the root must travel at the clip's
// own ground speed: sampled once from the clip (a grounded toe's speed, the toe within 1 cm of its lowest height; airborne gaps carry the
// speed across), integrated to the distance from the clip's start. D(t) in metres at the drawn size, t in clip seconds.
function groundTravel(R, clip, air) { // air: the forward speed while no foot is on the ground (the leap), m/s
  const g = R.holder, pos0 = g.position.clone(), dur = clipLen(R, clip), dt = 1 / 120, t0 = 1 / 30, V3 = () => new THREE.Vector3(), w0 = { ...R.w };
  for (const [n, a] of Object.entries(R.acts)) a.setEffectiveWeight(n === clip ? 1 : 0);
  const S = []; for (let t = t0; t <= dur + 1e-6; t += dt) { R.acts[clip].time = t; R.mixer.update(0); R.root.updateMatrixWorld(true); S.push([t, R.bones.toeL.getWorldPosition(V3()), R.bones.toeR.getWorldPosition(V3())]); }
  for (const [n, a] of Object.entries(R.acts)) a.setEffectiveWeight(w0[n] || 0); g.position.copy(pos0);
  const up = new THREE.Vector3(0, 0, 1), h = v => v.clone().sub(up.clone().multiplyScalar(v.dot(up))), min = Math.min(...S.map(r => Math.min(r[1].dot(up), r[2].dot(up))));
  const sp = S.map((r, i) => { if (!i) return null; const q = S[i - 1], v = []; for (const k of [1, 2]) if (r[k].dot(up) < min + 0.0145 && q[k].dot(up) < min + 0.0145) v.push(h(r[k].clone().sub(q[k])).length() / dt); return v.length ? Math.max(...v) : null; });
  const grounded = sp.filter(v => v != null).length / sp.length; // a valid sample has feet on the ground most of the time (a rig not ready yet gives none)
  for (let i = 1; i < sp.length; i++) if (sp[i] == null) sp[i] = air; // airborne (the leap): the bound's own speed, the clip has none to give
  const D = [0]; for (let i = 1; i < S.length; i++) D.push(D[i - 1] + (sp[i] || 0) * dt);
  const fn = t => { const k = Math.max(0, Math.min(S.length - 1, (t - t0) / dt)), i = Math.floor(k), f = k - i; return D[i] + ((D[Math.min(D.length - 1, i + 1)] ?? D[i]) - D[i]) * f; };
  fn.ok = grounded > 0.2 && grounded < 0.95; return fn;
}
// after the delivery clip: hold its last frame, turn round and jog back to the mark (between balls), then the next run-up eases on from
// where he got to. Seconds after the clip's end
const AFTER = { hold: 0.25, turn: 0.5, jog: 2.5 }; // jog: on the run cycle (the sprint starts above 2.6 m/s)
export function createBowler(scene, t3, blobFn) {
  const f = buildFielder({}); f.group.scale.setScalar(f.rig ? 1 : 1.18); scene.add(f.group); // the rig's leaping delivery reaches 2.0-2.1 m at 1.45x (art/scout bfa59c7); the old rabbit needed 1.18x
  const sh = blobFn ? blobFn(0.45, 0.35) : null; if (sh) scene.add(sh);
  const grad = toonGradient(), handBall = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), charToon(0xc8102e, { spec: 1.0, shade: 0x7d0a1d, unique: true }));
  f.bones.handR.add(handBall); handBall.position.set(0, -0.06, 0.03); handBall.scale.setScalar(1 / 1.3 / 1.18 * 1.1);
  let curS = null; const rigBall = f.rig ? ballInPaw(f.rig, 0xc8102e) : null; // the Grok rule: the ball shows in the bowling paw until the release
  // DEPTH.md section 6 (sixes-cast): the wrist on the rig, after the clip (handMod keeps the clip's own turn, put back next frame).
  // whirl: at the mark and on the way in, the wrist rolls the ball round (Rashid Kale, before each ball). read 'seam': the wrist cocked the way the
  // ball will swing, from tellS before the release (Pat Cummquat; a straight one comes out upright). read 'wrist': the googly comes out of the back
  // of the hand (the hand turned over, the back of it to the batter), the leg-break off the side of it, from tellS before the release
  const handMod = { b: null, q: new THREE.Quaternion() }, _ax = new THREE.Vector3(), _qq = new THREE.Quaternion();
  function wristTell(R, act, S, tc, rate) {
    const hb = R.bones.handR, d = S.d; if (!hb || !d) return; let roll = 0, tilt = 0;
    const tell = (d.tellS || 0.5) * rate, on = sm(-tell - 0.12, -tell, tc) * (1 - sm(0.08, 0.3, tc));
    if (act.whirl && tc < -tell - 0.15) { const ph = tc * 2 * Math.PI * 2.4, env = 1 - sm(-tell - 0.5, -tell - 0.15, tc); roll += 1.1 * Math.sin(ph) * env; tilt += 0.45 * Math.cos(ph) * env; }
    if (act.read === 'seam' && d.tell) roll += on * 0.55 * clamp((d.tell.seamTilt || 0) / 30, -1.2, 1.2);
    if (act.read === 'wrist' && d.tell) roll += on * (d.tell.wrist === 2 ? 1.9 : d.tell.wrist === 1 ? -0.5 : 0);
    if (!roll && !tilt) return;
    handMod.b = hb; handMod.q.copy(hb.quaternion);
    hb.quaternion.multiply(_qq.setFromAxisAngle(_ax.set(0, 1, 0), roll)).multiply(_qq.setFromAxisAngle(_ax.set(1, 0, 0), tilt));
  }
  function setFormat(fmt) { setKit(f.group, fmt.kit.fielder); handBall.material.color.setHex(fmt.ball); if (rigBall) rigBall.material.color.setHex(fmt.ball); }
  // v27.3 the bowler's item (C.cast[bowler].item) on the rig body; built when the bowler changes. Phones: the low LOD and no outline (1 call)
  let castId = null, castItem = null, reactS = null, reactT0 = null, reactPos = null;
  const simB = { S: null, k: 0 }; // v32 the sim's bowler after the hit
  const travelOf = {}, travelTry = {}, prev = { pos: null, S: null }, back = { S: null }, reactH = { S: null }, vclock = { S: null, t: 0 }; // the clip's own travel per clip; where he was last frame; the walk back
  HK.__bowlerTravel = clip => travelOf[clip] ? Array.from({ length: 30 }, (_, i) => +travelOf[clip](i * 0.1).toFixed(3)) : null; // the mechanics bench
  function setCast(C, id) {
    castId = id; const spec = C.cast && C.cast[id]; if (!f.rig) return; castItem = castItemOn(f.rig, spec && spec.item, THREE); setRabbitLook(f.rig, bowlerLook(id)); // the bowler's own fur tone and build (src/looks.js)
  }
  function update(S, C, dt, live, kindOverride, trOverride) {
    if (S !== curS) { curS = S; f.first = true; }
    const bid = S.d && S.d.bowler; if (f.rig && bid !== castId) setCast(C, bid);
    f.group.visible = live; if (sh) sh.visible = live; if (!live) return null;
    // DEPTH.md section 6 (sixes-cast): a bowler's own action (config cast[id].action): the delivery clip, its speed (rate) and the tells drawn on the
    // rig. tc is the clip's clock: the clip plays rate times as fast, its release still on the sim's release (tc = 0 at tr = 0)
    const act = (!kindOverride && C.cast && C.cast[bid] && C.cast[bid].action) || null, rate = (act && act.rate) || 1;
    const kind = kindOverride || (act && act.clip) || (S.d && S.d.kind === 'spin' ? 'spin' : 'pace');
    const pre = HK.__preRoll, preLeft = trOverride === undefined && pre && pre.S === S && S.phase === 'runup' ? pre.left : 0; // the run-up pre-roll (main.js PRE_ROLL): the sim holds at tick 0
    const tr = (trOverride !== undefined ? trOverride : (S.tick - S.releaseTick) / C.hz) - preLeft, tc = tr * rate; // so the run-up plays from earlier
    // a visual clock: the sim's while the ball is live; after the ball (the sim clock stops) it runs on with the frame time, so the walk
    // back and a reaction keep moving
    if (vclock.S !== S) { vclock.S = S; vclock.t = tr; } else vclock.t = S.phase === 'done' ? vclock.t + dt : tr; const vt = Math.max(tr, vclock.t);
    const fr = bowlerFrame(kind, tr), rel = (S.d && S.d.releaseZ) || rel0(C, S);
    const baseY = C.releaseY - 0.55 + (f.rig ? 0.39 : 0), baseX = 0.85; // the rig's leap releases 0.15 m ahead of the body: stand 0.39 m nearer, so the paw meets the release point
    // the shared rig: one delivery clip from the run-up to the settle (bowl_pace / bowl_spin), its release event on tr = 0, the bowling paw
    // pulled onto the release point; after the settle the old walk back (a walk or jog cycle)
    let tagged = f.rig ? null : fr.phase === 'run-up' || fr.phase === 'walk back' ? fr.pose : Object.assign({}, fr.pose, { _kind: 'bowl', _variant: kind, _t: tr, _speed: null });
    let along = fr.along, heading = -Math.PI / 2, xEase = 0;
    if (f.rig) { // the delivery clip, the root on the clip's own travel; then the walk back to the mark
      const clip = hasClip(f.rig, 'bowl_' + kind) ? 'bowl_' + kind : 'bowl_pace', rel = ((rigMeta().clips[clip] || {}).events || {}).release, relT = rel ? rel.time : 1.333;
      // the clip's travel, sampled once the delivery clip has played a few frames (a rig not ready gives no feet); one try per ball,
      // and the old procedural travel until then
      if (!travelOf[clip] && tc > -1.0 && travelTry[clip] !== S) { travelTry[clip] = S; const d = groundTravel(f.rig, clip, PLANS[kind].boundV); if (d.ok) travelOf[clip] = d; }
      if (back.S !== S) back.D = travelOf[clip] || null; // chosen at the ball's start, kept for the whole ball (a switch mid-ball would jump)
      const D = back.D || ((pl => t => travel(pl, t - relT) + 100)(PLANS[kind] || PLANS.pace)); // (+100: only differences are used)
      const tEnd = clipLen(f.rig, clip) - 0.002 - relT, mark = D(1 / 30) - D(relT); // tr at the clip's last frame; the mark (the run-up start), along
      // pacing: a run-in before the clip (its run-up is its last strides only). The clip's entry speed vE; he walks back to a mark A behind
      // the clip's start and runs in from wherever he got to, on a rise to vE as the clip starts. After a camera cut (main.js newBall) he
      // stands at that mark facing the batter: the walk back happened off screen
      const vE = Math.max(1, (D(1 / 30 + 0.1) - D(1 / 30)) / 0.1), markExt = mark - (pre && pre.dur ? 0.5 * vE * pre.dur : 0), cut = HK.__cutS === S; // from a stand: half of what vE covers in the pre-roll
      // a new ball: he runs in from wherever the last ball left him. Short of his mark, he waits there and joins the clip where its run-up
      // has the same distance to go (a shorter run-up); never a jump or a slide. Sideways and his facing ease back over the wait
      if (back.S !== S && cut) { prev.pos = null; prev.heading = -Math.PI / 2; } // placed at the top of his mark in the cut
      if (back.S !== S) { back.S = S; back.walk = 0; back.lastTr = tr; back.tr0 = tc;
        const ap = prev.pos ? -prev.pos.y - baseY : markExt; back.startAlong = ap != null && ap > mark + 0.05 && ap < -0.5 ? ap : mark;
        const P0 = 1 / 30 - relT - tc, turn = back.h0 != null && Math.abs(Math.atan2(Math.sin(back.h0 + Math.PI / 2), Math.cos(back.h0 + Math.PI / 2))) > 1 ? 0.45 : 0, P = P0 - turn; back.app = null;
        if (ap < mark - 0.05 && P > 0.2) { const d = mark - ap; let v0 = Math.min(vE, 2 * d / P - vE), w = 0; if (v0 < 0) { v0 = 0; w = P - 2 * d / vE; } // from a stand after a wait when the way is short
          back.app = { from: ap, d, v0, t0: tc + turn + w, T: P - w }; }
        let tS = 1 / 30; while (tS < relT && D(tS) - D(relT) < back.startAlong) tS += 1 / 120; back.tStart = back.startAlong > mark ? tS : 1 / 30;
        back.x0 = prev.pos ? prev.pos.x : null; back.h0 = prev.heading; }
      const clipT = relT + Math.min(tc, tEnd), waiting = clipT < back.tStart;
      along = waiting ? back.startAlong : D(clipT) - D(relT); // 0 at the release, as the paw meets the sim's release point
      tagged = waiting ? Object.assign({}, fr.pose, { _kind: 'stand' }) : Object.assign({}, fr.pose, { _kind: 'bowl', _variant: kind, _t: Math.min(tc, tEnd), _speed: null });
      const A = back.app; if (A && clipT < 1 / 30) { const t = Math.max(0, Math.min(A.T, tc - A.t0)), v = tc < A.t0 ? 0 : A.v0 + (vE - A.v0) * t / A.T; // the run-in before the clip (clip seconds; the real pace is v x rate)
        along = A.from + Math.min(A.d, A.v0 * t + (vE - A.v0) * t * t / (2 * A.T)); tagged = Object.assign({}, fr.pose, v > 0.3 ? { _kind: 'run', _speed: v * rate } : { _kind: 'stand' }); }
      // sideways back to the run-up line during the run-in (a slight diagonal), the facing during the wait
      const ex = Math.min(1, Math.max(0, (clipT - back.tStart) / 0.6)), ekx = 1 - ex * ex * (3 - 2 * ex), ease = Math.min(1, (tc - back.tr0) / Math.max(0.5, back.tStart - 1 / 30)), ek = 1 - ease * ease * (3 - 2 * ease);
      if (back.x0 != null && ekx > 0) xEase = (back.x0 - (baseX + fr.veer)) * ekx;
      if (back.h0 != null && ek > 0) { let dh = back.h0 + Math.PI / 2; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); heading = -Math.PI / 2 + dh * ek; }
      // after the clip: hold, then the walk back on its own clock, paused while a cast reaction plays (a wicket or a six off him)
      const cs0 = C.cast && C.cast[bid], res0 = S.phase === 'done' && S.result, pick0 = cs0 && res0 ? (res0.out ? cs0.wicket : res0.runs >= 6 ? cs0.six : null) : null;
      const dtr = Math.max(0, vt - back.lastTr), reacting = !!(pick0 && pick0.clip) && !(reactS === S && reactT0 != null && vt - reactT0 >= 2.6); back.lastTr = vt;
      if (vt > tEnd / rate + AFTER.hold && !reacting) back.walk += dtr;
      const after = back.walk;
      if (after > 0) { // turn round (heading -PI/2, facing the batter, to +PI/2) and jog back toward the mark
        const k = Math.min(1, after / AFTER.turn), sp = AFTER.jog * k, d = after < AFTER.turn ? AFTER.jog * after * after / (2 * AFTER.turn) : AFTER.jog * (after - AFTER.turn / 2); // d = the integral of sp
        const along0 = along; heading = -Math.PI / 2 + Math.PI * k * k * (3 - 2 * k); along = Math.max(markExt, along - d);
        xEase -= fr.veer * Math.min(1, (along0 - along) / Math.max(0.5, along0 - markExt)); // back across to the run-up line as he goes
        tagged = along > markExt + 0.05 ? Object.assign({}, fr.pose, { _kind: 'run', _speed: sp }) : Object.assign({}, fr.pose, { _kind: 'stand' }); }
    }
    // v27.3 a reaction after the ball (C.cast): a wicket or a six off them, once the delivery has settled, standing where the bowler is
    let pose = tagged, pos = t3(baseX + fr.veer + xEase, baseY + along, 0); const cs = C.cast && C.cast[bid], res = S.phase === 'done' && S.result;
    const pick = f.rig && cs && res ? (res.out ? cs.wicket : res.runs >= 6 ? cs.six : null) : null;
    if (reactS !== S) { reactS = S; reactT0 = null; reactPos = null; }
    if (pick && pick.clip) { if (reactT0 == null) { reactT0 = Math.max(vt, 1.7); reactPos = null; } const rt = vt - reactT0;
      if (rt >= 0 && rt < 2.6) { if (!reactPos) reactPos = pos.clone(); pos = reactPos; pose = Object.assign({}, fr.pose, { _kind: pick.clip, _t: rt, _speed: null }); } }
    if (pose && pose._kind && pose._kind !== 'bowl' && pose._kind !== 'run' && pose._kind !== 'stand') { // a reaction turns to face the batter (0.35 s, from where he faced)
      if (reactH.S !== S) { reactH.S = S; reactH.h0 = prev.heading ?? -Math.PI / 2; reactH.t0 = vt; }
      const u = Math.min(1, (vt - reactH.t0) / 0.35); let dh = reactH.h0 + Math.PI / 2; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); heading = -Math.PI / 2 + dh * (1 - u * u * (3 - 2 * u)); }
    if (handMod.b) { handMod.b.quaternion.copy(handMod.q); handMod.b = null; } // last frame's wrist tell, undone before the clip sets the frame
    const leap = f.rig && S.d && S.d.releaseZ != null && S.d.releaseZ > rel0(C, S) ? (S.d.releaseZ - rel0(C, S)) * Math.sin(Math.PI * clamp((tc + 0.3) / 0.6, 0, 1)) : 0; // the tearaway's short ball: a higher leap, takeoff to plant
    // v32 the sim's bowler body after the hit (FIELDING.md 2.5): when the sim sends him to his stumps he is drawn there, at the sim's
    // speed and heading, and he takes the throw there; blended in over 0.4 s from where the follow-through left him
    if (S.hit && S.bowler && (S.bowler.role === 'stumps' || (simB.S === S && simB.k > 0))) { if (simB.S !== S) { simB.S = S; simB.k = 0; }
      simB.k = Math.min(1, simB.k + dt / 0.4); const B = S.bowler, sp = B.spd || 0, P = t3(B.x, B.y, 0); pos = pos.clone().lerp(P, simB.k);
      if (simB.k > 0.5) { heading = sp > 0.3 ? -B.h : -Math.PI / 2; pose = Object.assign({}, fr.pose, sp > 0.3 ? { _kind: 'run', _speed: sp } : { _kind: 'stand' }); }
      // v33 he takes a throw at his stumps and breaks the wicket (bowler_take_break, its take event 0.3 s on the sim's take tick)
      const TP = S.throwPlan; if (TP && TP.collector === 'bowler' && TP.takeTick != null && S.tick >= TP.takeTick - Math.round(0.3 * C.hz)) { if (simB.take !== TP.takeTick) { simB.take = TP.takeTick; simB.takeVt = vt - (S.tick - TP.takeTick) / C.hz; }
        const tt = 0.3 + (vt - simB.takeVt); if (tt < 1.2) pose = Object.assign({}, fr.pose, { _kind: 'bowlerTakeBreak', _t: tt, _side: (TP.takeAt ? TP.takeAt[0] : 0) >= B.x ? -1 : 1 }); } }
    applyFielderPose(f, pose, pos, heading, dt, { lift: f.rig ? leap : fr.lift, lookAt: t3(0, C.stumpsY, 0.8), time: tr, release: t3(0.6, C.releaseY, rel) });
    if (f.rig && act) wristTell(f.rig, act, S, tc, rate);
    // release alignment: pull the bowling hand onto the sim's release point around tr = 0 (bell, +-0.18 s)
    const w = Math.exp(-Math.pow(tr / 0.14, 2));
    if (w > 0.01 && !f.rig) { const hw = handWorld(f, 'R'), tgt = t3(0.6, C.releaseY, rel), d = tgt.sub(hw); d.z = clamp(d.z, -0.3, 0.3); d.x = clamp(d.x, -0.6, 0.6); d.y = clamp(d.y, -0.8, 0.8); f.group.position.addScaledVector(d, w); f.group.updateMatrixWorld(true); }
    handBall.visible = fr.ballInHand && !f.rig; if (rigBall) rigBall.visible = !!fr.ballInHand && tr < 0; // the rig's own paw holds the ball until the release; the sim's ball shows from it
    if (sh) sh.position.set(f.group.position.x, f.group.position.y, 0.02);
    prev.pos = pos.clone(); prev.heading = heading;
    return fr;
  }
  return { f, update, setFormat };
}
