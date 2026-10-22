// Rabbit bowler: authored key-pose timeline (run-up -> gather/bound -> back-foot coil -> front-foot plant -> release -> follow-through)
// for PACE and SPIN, driven purely off the sim's release tick (tr = seconds relative to release) so it syncs for every delivery.
// At release the bowling hand is blended onto the sim's release point (x 0.6, y releaseY, z releaseZ). Visual only.
import * as THREE from 'three';
import { buildFielder, applyFielderPose, handWorld, makePose, mixPose, locoPoseExport as locoPose, setKit } from './fielders.js';
import { toonGradient, charToon } from './scout.js';
import { buildCastItem } from './cast3d.js'; import { castMaterials, rigTouch } from './rig.js'; // v27.3 the bowlers' signature items
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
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

export function createBowler(scene, t3, blobFn) {
  const f = buildFielder({}); f.group.scale.setScalar(f.rig ? 1 : 1.18); scene.add(f.group); // the rig's leaping delivery reaches 2.0-2.1 m at 1.45x (art/scout bfa59c7); the old rabbit needed 1.18x
  const sh = blobFn ? blobFn(0.45, 0.35) : null; if (sh) scene.add(sh);
  const grad = toonGradient(), handBall = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), charToon(0xc8102e, { spec: 1.0, shade: 0x7d0a1d, unique: true }));
  f.bones.handR.add(handBall); handBall.position.set(0, -0.06, 0.03); handBall.scale.setScalar(1 / 1.3 / 1.18 * 1.1);
  let curS = null;
  function setFormat(fmt) { setKit(f.group, fmt.kit.fielder); handBall.material.color.setHex(fmt.ball); }
  // v27.3 the bowler's item (C.cast[bowler].item) on the rig body; built when the bowler changes. Phones: the low LOD and no outline (1 call)
  let castId = null, castItem = null, reactS = null, reactT0 = null, reactPos = null;
  function setCast(C, id) {
    castId = id; if (castItem) { castItem.userData.dispose(); castItem = null; }
    const spec = C.cast && C.cast[id]; if (!f.rig || !spec || !spec.item) return;
    let body = null; f.rig.root.traverse(o => { if (!body && o.isSkinnedMesh && o.name.startsWith('Scout_Body')) body = o; }); if (!body) return;
    const M = castMaterials(), phone = rigTouch(); castItem = buildCastItem(THREE, spec.item, body, { toon: M.toon, hull: phone ? null : M.hull, lod: phone ? 'lo' : 'hi' });
    if (castItem) body.parent.add(castItem);
  }
  function update(S, C, dt, live, kindOverride, trOverride) {
    if (S !== curS) { curS = S; f.first = true; }
    const bid = S.d && S.d.bowler; if (f.rig && bid !== castId) setCast(C, bid);
    f.group.visible = live; if (sh) sh.visible = live; if (!live) return null;
    const kind = kindOverride || (S.d && S.d.kind === 'spin' ? 'spin' : 'pace');
    const tr = trOverride !== undefined ? trOverride : (S.tick - S.releaseTick) / C.hz;
    const fr = bowlerFrame(kind, tr), rel = (S.d && S.d.releaseZ) || (C.bowlers && S.d && C.bowlers[S.d.bowler] ? C.bowlers[S.d.bowler].releaseZ : 2.1);
    const baseY = C.releaseY - 0.55 + (f.rig ? 0.39 : 0), baseX = 0.85; // the rig's leap releases 0.15 m ahead of the body: stand 0.39 m nearer, so the paw meets the release point
    // the shared rig: one delivery clip from the run-up to the settle (bowl_pace / bowl_spin), its release event on tr = 0, the bowling paw
    // pulled onto the release point; after the settle the old walk back (a walk or jog cycle)
    const tagged = f.rig ? (tr < 1.6 ? Object.assign({}, fr.pose, { _kind: 'bowl', _variant: kind, _t: tr, _speed: null }) : fr.pose)
      : fr.phase === 'run-up' || fr.phase === 'walk back' ? fr.pose : Object.assign({}, fr.pose, { _kind: 'bowl', _variant: kind, _t: tr, _speed: null });
    // v27.3 a reaction after the ball (C.cast): a wicket or a six off them, once the delivery has settled, standing where the bowler is
    let pose = tagged, pos = t3(baseX + fr.veer, baseY + fr.along, 0); const cs = C.cast && C.cast[bid], res = S.phase === 'done' && S.result;
    const pick = f.rig && cs && res ? (res.out ? cs.wicket : res.runs >= 6 ? cs.six : null) : null;
    if (reactS !== S) { reactS = S; reactT0 = null; reactPos = null; }
    if (pick && pick.clip) { if (reactT0 == null) { reactT0 = Math.max(tr, 1.7); reactPos = null; } const rt = tr - reactT0;
      if (rt >= 0 && rt < 2.6) { if (!reactPos) reactPos = pos.clone(); pos = reactPos; pose = Object.assign({}, fr.pose, { _kind: pick.clip, _t: rt, _speed: null }); } }
    applyFielderPose(f, pose, pos, -Math.PI / 2, dt, { lift: f.rig ? 0 : fr.lift, lookAt: t3(0, C.stumpsY, 0.8), time: tr, release: t3(0.6, C.releaseY, rel) });
    // release alignment: pull the bowling hand onto the sim's release point around tr = 0 (bell, +-0.18 s)
    const w = Math.exp(-Math.pow(tr / 0.14, 2));
    if (w > 0.01 && !f.rig) { const hw = handWorld(f, 'R'), tgt = t3(0.6, C.releaseY, rel), d = tgt.sub(hw); d.z = clamp(d.z, -0.3, 0.3); d.x = clamp(d.x, -0.6, 0.6); d.y = clamp(d.y, -0.8, 0.8); f.group.position.addScaledVector(d, w); f.group.updateMatrixWorld(true); }
    handBall.visible = fr.ballInHand && !f.rig; // the rig has no ball in the paw; the sim's ball shows from the release
    if (sh) sh.position.set(f.group.position.x, f.group.position.y, 0.02);
    return fr;
  }
  return { f, update, setFormat };
}
